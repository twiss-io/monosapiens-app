// One explicit microphone turn on the same origin as Johannsen's /hud/.
// The server authenticates the browser cookie at the WebSocket handshake.
import {cadenceState,makeCadenceMeter} from './cadence';
type VoiceHooks = {
  phase:(state:'listen'|'think'|'speak'|'idle')=>void
  level:(amplitude:number)=>void
  output:(amplitude:number)=>void
  progress?:(ratio:number)=>void
  recording?:(elapsedSeconds:number,limitSeconds:number,full:boolean)=>void
  transcript:(text:string,final:boolean)=>void
  reply:(text:string)=>void
  error:(message:string)=>void
  refresh:()=>void
  openView?:(meta:{view:'pillar',id:string})=>void
  approval?:(description:string,decide:(allow:boolean)=>void)=>void
  approvalClosed?:()=>void
  conversation?:string
};

// A browser may run at 44.1 or 48 kHz even when a 16 kHz input is requested.
// Retain the fractional clock across render quanta. Flush any partial packet
// before stop so a quick tap at the end of a word doesn't cut that word off.
const recorder = `
class MonoPCM extends AudioWorkletProcessor {
  constructor(){
    super();
    this.clock=0; this.sum=0; this.count=0;
    this.bytes=new DataView(new ArrayBuffer(1280));
    this.pos=0; this.energy=0; this.ended=false;
    this.port.onmessage=()=>{
      this.ended=true;
      this.flush();
      this.port.postMessage(null);
    };
  }
  flush(){
    if(!this.pos)return;
    const audio=this.bytes.buffer.slice(0,this.pos);
    this.port.postMessage({audio,level:Math.min(1,Math.sqrt(this.energy*2/this.pos)*6)},[audio]);
    this.pos=0; this.energy=0;
  }
  process(inputs){
    if(this.ended)return false;
    const channel=inputs[0][0];
    if(channel)for(let i=0;i<channel.length;i++){
      this.sum+=channel[i]; this.count++; this.clock+=16000;
      if(this.clock<sampleRate)continue;
      const v=Math.max(-1,Math.min(1,this.sum/this.count));
      this.sum=0; this.count=0;
      // Low-bandwidth headsets may run below 16 kHz. Repeat the sample
      // when needed so speech duration and the recording clock stay true.
      while(this.clock>=sampleRate){
        this.clock-=sampleRate;
        this.bytes.setInt16(this.pos,v*32767,true);
        this.energy+=v*v; this.pos+=2;
        if(this.pos===this.bytes.byteLength)this.flush();
      }
    }
    return true;
  }
}
registerProcessor('mono-pcm',MonoPCM);`;

export async function loadRecorder(ctx:AudioContext){
  const src=URL.createObjectURL(new Blob([recorder],{type:'application/javascript'}));
  try {await ctx.audioWorklet.addModule(src)}
  finally {URL.revokeObjectURL(src)}
}

export function makeLiveVoice(ui:VoiceHooks){
  let turn:{finish:()=>void,cancel:()=>void,textOnly:()=>void}|undefined;

  async function start(){
    if(turn)return; // A second tap must not replace a request already in flight.
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||
       !['https:','http:'].includes(location.protocol)||!window.AudioContext||!window.AudioWorkletNode){
      ui.phase('idle');
      ui.error('Open the connected cockpit on HTTPS or localhost in a browser with microphone support.');
      return;
    }
    let ctx:AudioContext;
    try {ctx=new AudioContext()}
    catch {ui.phase('idle');ui.error('Audio is unavailable. You can still type.');return}
    const lifetime=new AbortController();
    const {signal}=lifetime;
    let socket:WebSocket|undefined, stream:MediaStream|undefined;
    let input:MediaStreamAudioSourceNode|undefined, capture:AudioWorkletNode|undefined;
    let meter:AnalyserNode|undefined, frame=0, timer=0, pauseTimer=0, playhead=0, leftover=-1;
    const personal=makeCadenceMeter();
    let tempo=0;
    const playing=new Set<AudioBufferSourceNode>();
    const requestedPillars=new Set<string>();
    let recording=false, full=false, flushing=false, sent=false, done=false, run='', approvalId='';
    let speaking=false, skipAudio=false, audibleAt=0, firstAudibleAt=0;
    const limit=90, bytesPerSecond=16000*2;
    let bytes=0, seconds=0, heardSound=false, lastPacket=0, watch=0;
    const disconnected='Voice disconnected. Check the server and sign in again if needed.';
    const noSpeech='I didn’t hear anything. Check your microphone and try again.';
    const interrupted='Microphone interrupted. Try again or type your message.';
    const timedOut='Voice timed out. Check the conversation before trying again.';
    // The encrypted PC transport can wait up to 180 s for a single turn.
    const replyWait=185000;
    function timeout(ms:number,message:string){
      clearTimeout(timer);
      timer=window.setTimeout(()=>end(message),ms);
    }
    function releaseMic(){
      clearInterval(watch);
      stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});
      stream=undefined;
      input?.disconnect();
      input=undefined;
      if(capture){
        capture.onprocessorerror=null;
        capture.port.onmessage=null;
        if(!flushing)capture.port.postMessage('stop');
        capture.port.close(); capture.disconnect();
        capture=undefined;
      }
    }
    function stopPlayback(){
      clearTimeout(pauseTimer);
      cancelAnimationFrame(frame);
      for(const src of playing){src.onended=null;src.stop();src.disconnect()}
      playing.clear();
      meter?.disconnect();
      meter=undefined;
      speaking=false;
      ui.output(0);
    }
    function end(error=''){
      if(signal.aborted)return;
      lifetime.abort();
      turn=undefined;
      clearTimeout(timer);
      releaseMic();
      if(socket){
        socket.onopen=socket.onmessage=socket.onclose=socket.onerror=null;
        // On a direct connection this also requests that Hermes stop. The PC
        // relay only stops waiting, so a dispatched turn can still complete.
        if(sent&&!done&&socket.readyState===WebSocket.OPEN){
          try{socket.send(JSON.stringify({type:'stop_run'}))}catch{}
        }
        socket.close();
      }
      stopPlayback();
      void ctx.close().catch(()=>{});
      ui.level(0);ui.phase('idle');
      if(error)ui.error(error);
    }
    function send(packet:object|ArrayBuffer){
      if(signal.aborted)return false;
      if(socket?.readyState!==WebSocket.OPEN){end(disconnected);return false}
      if(socket.bufferedAmount>256000){end('Voice stopped because the connection was too slow.');return false}
      try{socket.send(packet instanceof ArrayBuffer?packet:JSON.stringify(packet))}
      catch{end(disconnected);return false}
      return !signal.aborted;
    }
    function submit(){
      if(signal.aborted||sent||!flushing)return;
      releaseMic();
      // A direct server already has the stream and performs its own voice
      // detection. A remote turn is still local, so avoid uploading silence.
      if(!bytes||(!heardSound&&'trialFetch' in window)){end(noSpeech);return}
      sent=true;
      timeout(replyWait,timedOut);
      send({type:'stop'});
    }
    function hold(){
      // At the relay's exact byte limit, retire the microphone but keep the
      // current clip available. Only the user's Send action commits a turn.
      if(!recording)return;
      recording=false;full=true;
      releaseMic();
      ui.level(0);ui.recording?.(limit,limit,true);
    }
    function finish(){
      if(signal.aborted||sent||flushing||(!recording&&!full))return;
      recording=false;flushing=true;
      ui.level(0);ui.phase('think');
      if(full){submit();return}
      clearInterval(watch);
      stream?.getTracks().forEach(t=>t.stop());
      capture?.port.postMessage('flush');
      timeout(3000,'The microphone did not finish. Please try again.');
    }
    turn={finish,cancel:()=>end(),textOnly};
    window.addEventListener('pagehide',turn.cancel,{signal});
    function textOnly(){
      if(skipAudio||signal.aborted)return;
      skipAudio=true;
      if(done){end();return}
      const wasSpeaking=speaking;
      stopPlayback();
      if(wasSpeaking)ui.phase('think');
    }
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden)return;
      if(!sent){end();return}
      // A reply must never begin speaking into a locked or backgrounded
      // phone. Keep the text result and avoid replaying it on return.
      textOnly();
    },{signal});
    ctx.addEventListener('statechange',()=>{
      if(playing.size&&ctx.state!=='running')textOnly();
    },{signal});

    // Measure the *rendered* voice, not the arrival rate of network packets.
    const samples=new Float32Array(512);
    function animate(){
      if(signal.aborted||!meter||!playing.size)return;
      if(ctx.currentTime<audibleAt){frame=requestAnimationFrame(animate);return}
      if(!speaking){speaking=true;ui.phase('speak')}
      // The final duration is unknown until done. Use the audio device clock
      // so captions stay with the voice even if a render frame is delayed.
      if(done&&playhead>firstAudibleAt)
        ui.progress?.(Math.min(1,(ctx.currentTime-firstAudibleAt)/(playhead-firstAudibleAt)));
      meter.getFloatTimeDomainData(samples);
      let power=0;
      for(const sample of samples)power+=sample*sample;
      ui.output(Math.min(1,Math.sqrt(power/samples.length)*5));
      frame=requestAnimationFrame(animate);
    }
    function play(buffer:ArrayBuffer){
      if(skipAudio)return;
      if(document.hidden||ctx.state!=='running'){textOnly();return}
      let bytes=new Uint8Array(buffer);
      if(leftover>=0){
        const joined=new Uint8Array(bytes.length+1);
        joined[0]=leftover; joined.set(bytes,1); bytes=joined;
      }
      leftover=bytes.length%2?bytes[bytes.length-1]:-1;
      const count=bytes.length>>1;
      if(!count)return;
      const pcm=new DataView(bytes.buffer);
      const audio=ctx.createBuffer(1,count,16000);
      const out=audio.getChannelData(0);
      for(let n=0;n<count;n++)out[n]=pcm.getInt16(2*n,true)/32768;
      if(!meter){
        meter=ctx.createAnalyser();meter.fftSize=samples.length;meter.connect(ctx.destination);
      }
      const src=ctx.createBufferSource();
      if(!tempo)tempo=cadenceState().rate;
      src.buffer=audio;src.playbackRate.value=tempo;src.connect(meter);
      src.onended=()=>{
        playing.delete(src);src.disconnect();
        if(!playing.size&&!signal.aborted){
          cancelAnimationFrame(frame);ui.output(0);
          if(done){end();return}
          // Do not flash the thinking cue in natural gaps between sentences.
          pauseTimer=window.setTimeout(()=>{
            if(speaking&&!playing.size&&!signal.aborted){speaking=false;ui.phase('think')}
          },220);
        }
      };
      const at=Math.max(playhead,ctx.currentTime+.045);
      if(!firstAudibleAt)firstAudibleAt=at;
      src.start(at);playhead=at+audio.duration/tempo;
      playing.add(src);
      if(playing.size===1){clearTimeout(pauseTimer);audibleAt=at;animate()}
    }
    function receive(data:unknown){
      if(signal.aborted||done)return;
      if(data instanceof ArrayBuffer){
        if(sent){
          timeout(replyWait,timedOut);
          try{play(data)}catch{textOnly()}
        }
        return;
      }
      if(typeof data!=='string')return;
      const event=JSON.parse(data);
      if(event.type==='life_changed'){ui.refresh();return}
      if(event.source==='chat')return;
      if(sent)timeout(replyWait,timedOut);
      const text=typeof event.text==='string'?event.text:'';
      switch(event.type){
        case 'partial_transcript': if(recording)ui.transcript(text,false);break;
        case 'transcript': if(sent){personal.commit(text);ui.transcript(text,true)}break;
        case 'run_started':if(sent&&typeof event.run_id==='string')run=event.run_id;break;
        case 'open_view':{
          // Accept only read-only pillar references for this turn. Never treat a
          // server-provided string as a URL, DOM action, or approval decision.
          if(!ui.openView||!sent||event.view!=='pillar')break;
          if(event.run_id&&run&&event.run_id!==run)break;
          if(event.conversation&&event.conversation!==(ui.conversation||'monosapiens-main'))break;
          if(typeof event.id!=='string'&&typeof event.id!=='number')break;
          const id=String(event.id);
          if(/^(?:0?[1-9]|1[0-2])$/.test(id))requestedPillars.add(id.padStart(2,'0'));
          break;
        }
        case 'agent_status':
          if(event.state==='stopped'){done=true;end()}
          // "speaking" may precede audio or a text-only reply if TTS isn't set up.
          break;
        case 'approval_request':{
          if(!sent)break;
          const d=event.data||{};
          const id=d.request_id||d.approval_id||d.id||event.approval_id;
          const owner=event.run_id||run;
          if(!ui.approval||!owner||(run&&owner!==run)||!id||approvalId){
            end('This request could not be reviewed here. No approval was sent.');break;
          }
          approvalId=id;run=owner;
          ui.approval(String(d.command||d.description||d.preview||JSON.stringify(d)),allow=>{
            if(signal.aborted||done||approvalId!==id||!sent)return;
            approvalId='';
            send({type:'approval_decision',run_id:owner,approval_id:id,decision:allow===true?'allow':'deny'});
          });
          break;
        }
        case 'approval_closed':
          if(approvalId&&(!event.run_id||event.run_id===run)&&
             (event.approval_id===approvalId||(!event.approval_id&&event.run_id===run))){
            approvalId='';ui.approvalClosed?.();
          }
          break;
        case 'status':
          if(/^Approval sent \((?!2\d\d\))/.test(event.message))end('The server could not apply that decision.');
          break;
        case 'error':
          done=true;
          if(event.message==='No transcript detected.')end(noSpeech);
          else if(event.message==='That action needs review on the signed-in PC dashboard.')
            end('Review this request on your signed-in PC. No approval was sent here.');
          else if(event.message==='Keep the recording under 90 seconds.')
            end('The clip was too long. Try a shorter message.');
          else end('The voice server could not finish this turn. Check the conversation.');
          break;
        case 'done':
          if(!sent)return;
          done=true;clearTimeout(timer);
          // Queue the selection at successful completion only. The UI waits
          // for idle before opening it, since audio may still be playing.
          if(!approvalId&&!event.timing?.interrupted)for(const id of requestedPillars)ui.openView?.({view:'pillar',id});
          if(approvalId){approvalId='';ui.approvalClosed?.()}
          if(typeof event.timing?.response_text==='string')ui.reply(event.timing.response_text);
          ui.refresh();
          // done can arrive several seconds before the scheduled audio ends.
          if(!playing.size)end();
          else{
            socket?.close();
            // Some mobile audio routes can disappear without firing onended.
            // The backend result is final even if the playback device fails.
            timeout(Math.max(0,playhead-ctx.currentTime)*1000+3000,'');
          }
      }
    }
    try{
      // Resume inside the tap, before any asynchronous permission prompt.
      timeout(12000,'Audio didn’t start. Try again or type your message.');
      await Promise.all([ctx.resume(),loadRecorder(ctx)]);
      if(signal.aborted)return;
      const url=new URL('/ws',location.href);
      url.protocol=location.protocol==='https:'?'wss:':'ws:';
      const ws=socket=new WebSocket(url.href);
      ws.binaryType='arraybuffer';
      ws.onmessage=e=>{
        try {receive(e.data)}
        catch {end('The voice response could not be played. Check the conversation.')}
      };
      ws.onerror=ws.onclose=()=>{if(!done)end(disconnected)};
      timeout(12000,disconnected);
      await new Promise<void>(resolve=>{
        ws.onopen=()=>resolve();
        signal.addEventListener('abort',()=>resolve(),{once:true});
      });
      if(signal.aborted)return;
      timeout(60000,'The microphone didn’t open. Check the site’s microphone permission.');
      const mic=await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true
      }});
      if(signal.aborted){mic.getTracks().forEach(t=>t.stop());return}
      clearTimeout(timer);
      stream=mic;
      const track=mic.getAudioTracks()[0];
      if(!track||!track.enabled||track.readyState==='ended'||document.hidden){end(interrupted);return}
      track.onended=()=>{if(recording)end('Microphone disconnected. Please try again.')};
      input=ctx.createMediaStreamSource(mic);
      capture=new AudioWorkletNode(ctx,'mono-pcm',{numberOfOutputs:0,channelCount:1,channelCountMode:'explicit'});
      capture.onprocessorerror=()=>end('Audio capture stopped. Please try again.');
      capture.port.onmessage=({data})=>{
        if(signal.aborted||sent||full)return;
        if(!data){submit();return}
        const remaining=limit*bytesPerSecond-bytes;
        const audio:ArrayBuffer=data.audio;
        if(remaining<=0)return;
        const slice=audio.byteLength>remaining?audio.slice(0,remaining):audio;
        personal.feed(slice);
        if(!send(slice))return;
        lastPacket=performance.now();
        bytes+=Math.min(remaining,audio.byteLength);
        heardSound ||= data.level>0;
        if(!recording)return;
        if(bytes>=limit*bytesPerSecond){hold();return}
        ui.level(data.level);
        const elapsed=Math.floor(bytes/bytesPerSecond);
        if(elapsed!==seconds){seconds=elapsed;ui.recording?.(seconds,limit,false)}
      };
      if(!send({type:'start',sample_rate:16000,format:'pcm_s16le',channels:1,conversation:ui.conversation||'monosapiens-main'}))return;
      recording=true;
      input.connect(capture);
      lastPacket=performance.now();
      watch=window.setInterval(()=>{
        if(recording&&performance.now()-lastPacket>4000)end(interrupted);
      },1000);
      ui.phase('listen');
      ui.recording?.(0,limit,false);
    }catch(err){
      const name=err instanceof DOMException?err.name:'';
      if(name==='NotAllowedError'||name==='SecurityError')
        end('Microphone access is off. Allow it in your browser’s site settings, or type instead.');
      else if(name==='NotFoundError')end('No microphone found. Connect one or type instead.');
      else if(name==='NotReadableError'||name==='AbortError')
        end('The microphone is busy or unavailable. Close other audio apps and try again.');
      else end('Could not start voice. Check your microphone and connection.');
    }
  }
  return {start,finish:()=>turn?.finish(),cancel:()=>turn?.cancel(),textOnly:()=>turn?.textOnly()};
}
