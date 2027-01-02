import {deviceReply,guideSpeaker} from './guideVoice';
import {applyLight} from './assistantIdentity';
import {voiceSpeed} from './replySpeed';
import {preferences,stopOptions,streamListening} from './voiceOptions';
// A voice session has one microphone and a separate authenticated socket for each turn.
// The server authenticates the browser cookie at the WebSocket handshake.
import {cadenceState,makeCadenceMeter} from './cadence';
export function openVoiceSocket(){
 const url=new URL('/ws',location.href);
 url.protocol=location.protocol==='https:'?'wss:':'ws:';
 return new WebSocket(url.href)
}
type VoiceHooks = {
  phase:(state:'listen'|'think'|'speak'|'idle')=>void
  level:(amplitude:number)=>void
  output:(amplitude:number)=>void
  progress?:(ratio:number)=>void
  recording?:(elapsedSeconds:number,limitSeconds:number,full:boolean)=>void
  transcript:(text:string,final:boolean)=>void
  assistantName?:(name:string)=>void
  proposedName?:(name:string)=>void
  planAhead?:(text:string)=>(()=>void)|undefined
  guidance?:()=>unknown
  discardGuide?:()=>void
  tourStep?:()=>number
  reply:(text:string,guidance?:unknown,openPillar?:string)=>void
  canTakeFloor?:()=>void
  preview?:(text:string)=>void
  status?:(message:string)=>void
  error:(message:string)=>void
  refresh:()=>void
  openView?:(meta:{view:'pillar',id:string})=>void
  approval?:(description:string,decide:(allow:boolean)=>void,mac?:boolean)=>void
  approvalClosed?:()=>void
  commit?:()=>void
  resume?:()=>boolean
  unavailable?:()=>void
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

// A caption alone never sends a turn. Keep the full pause for actions and name edits.
function quickQuestion(text:string){
  if(text.length>100)return false;
  const line=text.toLowerCase().trim().replace(/’/g,"'").replace(/\s+/g,' ');
  if(!line||line.includes('...')||line.includes('…'))return false;
  const words=line.replace(/[,.?!。？]+$/u,'').replace(/,? (?:please|ah|lah|leh|lor)$/,'');
  return /^(?:can (?:you |u )?hear me(?: or not)?|are you there|who are you|how are you(?: today)?|what(?:'s| is) (?:your|my) name)$/.test(words)
    || /^(?:what time (?:is it(?: now)?|is it in singapore|now)|what(?:'s| is) the time(?: now)?|what day is (?:it|today)|today what day|what(?:'s| is) (?:today's|the) date)$/.test(words)
    || /^(?:what(?:'s| is) (?:on my (?:calendar|schedule)|next)|how(?:'s| is) my day|what do i have) (?:today|tomorrow|this (?:morning|afternoon|evening))$/.test(words);
}

// A soft voice may stay below the main meter threshold. A fan can also keep
// that meter permanently above it. For a recognised phrase, check for a real
// change from speech to a steady background using the last 47 PCM frames.
// Each frame is 40 ms. No timer, single peak or caption can trigger this.
function quietAfterCaption(levels:number[]){
  if(levels.length<33)return false;
  const split=levels.length-27; // 1.08 seconds of quiet after the phrase
  let high=0,low=1;
  for(let i=split;i<levels.length;i++){
    high=Math.max(high,levels[i]);low=Math.min(low,levels[i])
  }
  if(high>Math.max(.008,low*1.8))return false;
  const threshold=Math.max(.012,high*2.7);
  let voice=0;
  for(let i=0;i<split;i++)if(levels[i]>=threshold)voice++;
  return voice>=6
}

export function makeLiveVoice(ui:VoiceHooks){
  let turn:{finish:()=>void,cancel:()=>void,textOnly:()=>void,back:()=>boolean,takeFloor:()=>void}|undefined;

  type Device={ctx:AudioContext,mic:MediaStream};
  async function start(continuous=false,device?:Device){
    if(turn)return; // Keep a single request in flight.
    if(document.hidden){
      device?.mic.getTracks().forEach(t=>t.stop());
      if(device)void device.ctx.close().catch(()=>{});
      ui.phase('idle');return
    }
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||
       !['https:','http:'].includes(location.protocol)||!window.AudioContext||!window.AudioWorkletNode){
      ui.phase('idle');
      ui.error('Open the connected cockpit on HTTPS or localhost in a browser with microphone support.');
      return;
    }
    let ctx:AudioContext;
    try {ctx=device?.ctx??new AudioContext({latencyHint:"interactive"})}
    catch {ui.phase('idle');ui.error('Audio is unavailable. You can still type.');return}
    // Some browsers populate the installed voice list asynchronously.
    try{window.speechSynthesis?.getVoices()}catch{}
    const pref=preferences();
    // Resolve the same local voice the guide used before requesting audio.
    // Leave streamed service replies alone when no local choice is available.
    let speaker:SpeechSynthesisVoice|undefined;
    const lifetime=new AbortController();
    const {signal}=lifetime;
    let socket:WebSocket|undefined, stream:MediaStream|undefined=device?.mic;
    let speechMs=0, pauseMs=0, floor=.014, resumeTimer=0, connectTimer=0;
    let questionAt=-Infinity,captionAt=-Infinity;
    const recentLevels:number[]=[];
    let playbackFailed=false,hasReply=false, fallback:SpeechSynthesisUtterance|undefined;
    let pending:(ArrayBuffer|object)[]=[],pendingBytes=0;
    let input:MediaStreamAudioSourceNode|undefined, capture:AudioWorkletNode|undefined;
    let meter:AnalyserNode|undefined, frame=0, timer=0, pauseTimer=0, playhead=0, leftover=-1;
    const personal=makeCadenceMeter();
    let tempo=0;
    const playing=new Set<AudioBufferSourceNode>();
    const requestedPillars=new Set<string>();
    let finalText='',stopPlan:(()=>void)|undefined;
    let recording=false, full=false, flushing=false, sent=false, done=false, run='', approvalId='';
    let speaking=false, skipAudio=false, audibleAt=0, firstAudibleAt=0;
    let finishedAt=0,playbackDelay:number|undefined,cueDelay:number|undefined;
    let cueBytes=0,answerAudio=false,readAfterCue='';
    const limit=90, bytesPerSecond=16000*2;
    let bytes=0, seconds=0, heardSound=false, lastPacket=0, watch=0;
    const disconnected='Voice disconnected. Check the server and sign in again if needed.';
    const noSpeech='I didn’t hear anything. Check your microphone and try again.';
    const interrupted='Microphone interrupted. Try again or type your message.';
    const timedOut='Voice timed out. Check the conversation before trying again.';
    // The encrypted PC transport can wait up to 180 s for a single turn.
    const relay='trialFetch' in window;
    const replyWait=relay?185000:65000;
    let progressTimer=0,startedAt=0,stage='',draft='',detached=false,macAction=false,guidedTurn=false;
    let guideEligible=false,requestedGuidance=false;
    // The text can arrive seconds before the audio finishes. Back or a
    // hidden tab cancels a queued handoff even after a successful reply.
    function discardGuide(){
      guideEligible=false;
      if(hasReply)ui.discardGuide?.()
    }
    function update(message:string){
      if(signal.aborted||!sent||done||approvalId||speaking)return;
      if(stage!==message){stage=message;startedAt=performance.now()}
      const elapsed=Math.floor((performance.now()-startedAt)/1000);
      ui.status?.(elapsed>=8?message+' · '+elapsed+'s':message)
    }
    function heartbeat(){
      if(signal.aborted||done){clearInterval(progressTimer);return}
      if(stage)update(stage)
    }
    function timeout(ms:number,message:string){
      clearTimeout(timer);
      timer=window.setTimeout(()=>end(message),ms);
    }
    function releaseMic(retain=false){
      clearInterval(watch);
      stream?.getTracks().forEach(t=>{t.onended=t.onmute=null;if(retain)t.enabled=false;else t.stop()});
      if(!retain)stream=undefined;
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
    function canContinue(){
      return continuous&&!guidedTurn&&!macAction&&hasReply&&!skipAudio&&!document.hidden&&
        stream?.getAudioTracks()[0]?.readyState==='live'&&ctx.state==='running'
    }
    function takeFloor(){
      // Skip only narration whose complete answer is already in Chat. Never
      // cancel a pending task, approval or plan in order to start a new turn.
      if(!done||signal.aborted||!canContinue()||approvalId)return;
      discardGuide();
      end('',true)
    }
    function complete(){
      if(signal.aborted)return;
      if(readAfterCue&&!skipAudio){
        const text=readAfterCue;readAfterCue='';
        if(localReply(text))return;
        end();ui.unavailable?.();return
      }
      if(canContinue()){
        // Leave a brief gap for the speaker tail. There is no live input
        // during the reply. Ending or hiding the session cancels this gap.
        clearTimeout(timer);
        resumeTimer=window.setTimeout(()=>end('',true),230);
      }else end()
    }
    function end(error='',again=false){
      if(signal.aborted)return;
      lifetime.abort();
      turn=undefined;
      clearInterval(progressTimer);clearTimeout(timer);clearTimeout(connectTimer);clearTimeout(resumeTimer);
      const dispatched=sent&&!pending.length;
      pending=[];pendingBytes=0;
      const keep=again&&!document.hidden&&!skipAudio&&stream?.getAudioTracks()[0]?.readyState==='live';
      releaseMic(!!keep);
      if(fallback){fallback.onend=fallback.onerror=null;window.speechSynthesis.cancel();fallback=undefined}
      if(socket){
        socket.onopen=socket.onmessage=socket.onclose=socket.onerror=null;
        // On a direct connection this also requests that Hermes stop. The PC
        // relay only stops waiting, so a dispatched turn can still complete.
        if(dispatched&&!done&&socket.readyState===WebSocket.OPEN){
          try{socket.send(JSON.stringify({type:'stop_run'}))}catch{}
        }
        socket.close();
      }
      stopPlayback();
      ui.level(0);
      // Idle synchronously hands an accepted job to the plan editor. Dispose
      // any unclaimed job on cancellation, navigation or a rejected handoff.
      try{ui.phase('idle')}finally{stopPlan?.();stopPlan=undefined}
      if(keep&&stream&&ui.resume?.()){
        void start(true,{ctx,mic:stream});return
      }
      if(keep)releaseMic();
      void ctx.close().catch(()=>{});
      if(error)ui.error(error);
      else if(playbackFailed&&hasReply&&!document.hidden)ui.unavailable?.();
    }
    function send(packet:object|ArrayBuffer){
      if(signal.aborted)return false;
      if(socket?.readyState===WebSocket.CONNECTING){
        // Capture the first syllable without waiting for the network.
        if(packet instanceof ArrayBuffer)pendingBytes+=packet.byteLength;
        if(pendingBytes>224000){end(disconnected);return false}
        pending.push(packet);return true
      }
      if(socket?.readyState!==WebSocket.OPEN){end(disconnected);return false}
      if(socket.bufferedAmount>256000){end('Voice stopped because the connection was too slow.');return false}
      try{socket.send(packet instanceof ArrayBuffer?packet:JSON.stringify(packet))}
      catch{end(disconnected);return false}
      return !signal.aborted;
    }
    function submit(){
      if(signal.aborted||sent||!flushing)return;
      releaseMic(continuous&&!skipAudio);
      // A direct server already has the stream and performs its own voice
      // detection. A remote turn is still local, so avoid uploading silence.
      if(!bytes||(!heardSound&&'trialFetch' in window)){end(noSpeech);return}
      sent=true;
      update(relay?'Sending voice message':'Transcribing');
      progressTimer=window.setInterval(heartbeat,1000);
      timeout(replyWait,timedOut);
      if(!relay&&!skipAudio)speaker=guideSpeaker(pref.output);
      const output=speaker?'device:'+speaker.voiceURI:pref.output;
      send(relay?{type:'stop'}:{type:'stop',speak:!skipAudio,...stopOptions({...pref,output})});
    }
    function hold(){
      // Retire the microphone but leave the captured clip available to send.
      if(!recording)return;
      recording=false;full=true;
      releaseMic();
      ui.level(0);ui.recording?.(Math.floor(bytes/bytesPerSecond),limit,true);
    }
    function finish(){
      if(signal.aborted||sent||flushing||(!recording&&!full))return;
      finishedAt=performance.now();
      recording=false;flushing=true;ui.commit?.();
      ui.level(0);ui.phase('think');
      if(full){submit();return}
      clearInterval(watch);
      stream?.getTracks().forEach(t=>{if(continuous)t.enabled=false;else t.stop()});
      timeout(3000,'The microphone did not finish. Please try again.');
      capture?.port.postMessage('flush');
    }
    // Switching to text keeps an already submitted turn alive. Never send a
    // partial recording just because the person tapped Back to chat.
    function back(){
      discardGuide();
      if((!sent&&!flushing)||done||approvalId){end();return false}
      detached=true;textOnly();
      // During flush the track is already muted. Let the last PCM packet arrive.
      if(sent)releaseMic();
      return true
    }
    turn={finish,cancel:()=>{discardGuide();end()},textOnly,back,takeFloor};
    window.addEventListener('pagehide',turn.cancel,{signal});
    function textOnly(){
      if(skipAudio||signal.aborted)return;
      skipAudio=true;
      if(done){discardGuide();end();return}
      const wasSpeaking=speaking;
      stopPlayback();
      if(wasSpeaking)ui.phase('think');
    }
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden)return;
      discardGuide();
      if(!sent||approvalId||(continuous&&!detached&&!macAction)){end();return}
      // A reply must never begin speaking into a locked or backgrounded
      // phone. Keep the text result and avoid replaying it on return.
      textOnly();
    },{signal});
    ctx.addEventListener('statechange',()=>{
      if(playing.size&&ctx.state!=='running'){playbackFailed=true;textOnly()}
    },{signal});

    // Measure the *rendered* voice, not the arrival rate of network packets.
    const samples=new Float32Array(512);
    function animate(){
      if(signal.aborted||!meter||!playing.size)return;
      if(ctx.currentTime<audibleAt){frame=requestAnimationFrame(animate);return}
      if(!speaking){speaking=true;ui.phase('speak')}
      // The final duration is unknown until done. Use the audio device clock
      // so captions stay with the voice even if a render frame is delayed.
      if(done&&firstAudibleAt&&ctx.currentTime>=firstAudibleAt&&playhead>firstAudibleAt)
        ui.progress?.(Math.min(1,(ctx.currentTime-firstAudibleAt)/(playhead-firstAudibleAt)));
      meter.getFloatTimeDomainData(samples);
      let power=0;
      for(const sample of samples)power+=sample*sample;
      ui.output(Math.min(1,Math.sqrt(power/samples.length)*5));
      frame=requestAnimationFrame(animate);
    }
    function play(buffer:ArrayBuffer,isCue:boolean){
      if(skipAudio)return;
      if(document.hidden){textOnly();return}
      if(ctx.state!=='running'){playbackFailed=true;textOnly();return}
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
          if(done){complete();return}
          // Do not flash the thinking cue in natural gaps between sentences.
          pauseTimer=window.setTimeout(()=>{
            if(speaking&&!playing.size&&!signal.aborted){speaking=false;ui.phase('think');update('Preparing voice')}
          },220);
        }
      };
      // Use a shorter lead for the first packet. A queued stream keeps
      // its existing playhead, including on slower Bluetooth outputs.
      const at=Math.max(playhead,ctx.currentTime+(firstAudibleAt ? .045 : .022));
      src.start(at);
      const delay=finishedAt?(performance.now()-finishedAt)/1000+at-ctx.currentTime:undefined;
      if(isCue)cueDelay??=delay;
      else if(!answerAudio){
        answerAudio=true;
        firstAudibleAt=at;
        playbackDelay=delay;
      }
      playhead=at+audio.duration/tempo;
      playing.add(src);
      if(playing.size===1){clearTimeout(pauseTimer);audibleAt=at;animate()}
    }
    // When the server has no voice configured, use only an installed
    // on-device voice. Never route the reply through a new cloud service.
    function localReply(text:string){
      if(skipAudio||document.hidden||!text)return false;
      try{
        const local=deviceReply(text,pref.output,speaker);
        if(!local)return false;
        const {synth,line}=local;fallback=line;
        let started=false;
        line.onstart=()=>{if(!signal.aborted&&fallback===line){
          started=true;
          timeout(Math.min(180000,10000+text.length*130),'Voice playback stopped. Your reply is in Chat.');
          speaking=true;ui.phase('speak');ui.output(.18);
          if(canContinue())ui.canTakeFloor?.()
        }};
        line.onboundary=e=>{if(!signal.aborted)ui.progress?.(e.charIndex/text.length)};
        // Some installed voices end without ever starting. Never reopen
        // a live mic on an inaudible, failed or cancelled local reply.
        function settle(played:boolean){
          if(signal.aborted||fallback!==line)return;
          fallback=undefined;
          if(played)complete();
          else{playbackFailed=true;end()}
        }
        line.onend=()=>settle(started);
        line.onerror=()=>settle(false);
        // A device may advertise speech but never dispatch onstart. Keep the
        // finished text answer accessible even if its speech queue stalls.
        clearTimeout(timer);
        timer=window.setTimeout(()=>{if(fallback===line&&!signal.aborted){end();ui.unavailable?.()}},4500);
        synth.speak(line);return true
      }catch{fallback=undefined;return false}
    }
    function receive(data:unknown){
      if(signal.aborted||done)return;
      if(data instanceof ArrayBuffer){
        if(sent){
          timeout(replyWait,timedOut);
          // Cue packets are sent separately and never count as the answer.
          const isCue=cueBytes>0;
          cueBytes=Math.max(0,cueBytes-data.byteLength);
          try{play(data,isCue)}catch{playbackFailed=true;textOnly()}
        }
        return;
      }
      if(typeof data!=='string')return;
      const event=JSON.parse(data);
      if(event.type==='life_changed'){ui.refresh();return}
      if(event.source==='chat')return;
      // Only a meaningful transition on this turn extends the idle deadline.
      // Broadcasts and repeated 'thinking' events cannot mask a hung request.
      if(sent&&['transcript','run_started','approval_request','approval_resolved'].includes(event.type))timeout(replyWait,timedOut);
      const text=typeof event.text==='string'?event.text:'';
      switch(event.type){
        case 'partial_transcript':
          if(recording){
            if(continuous){
              // Local decoding can finish well after the words it described.
              // Measure freshness on the PCM clock, including network lag.
              const now=bytes*1000/bytesPerSecond;
              const at=Number.isFinite(event.audio_ms)?Math.min(now,event.audio_ms):now;
              captionAt=/[\p{L}\p{N}]/u.test(text)&&!/^\s*\[.*\]\s*$/.test(text)?at:-Infinity;
              questionAt=speechMs>=220&&quickQuestion(text)?at:-Infinity
            }
            ui.transcript(text,false)
          }
          break;
        case 'sculpture_light':case 'proposed_name':
          if(sent&&(!event.run_id||!run||run===event.run_id)&&
             (!event.conversation||event.conversation===(ui.conversation||'monosapiens-main'))){
            if(event.type==='sculpture_light')applyLight(event.value);
            else if(typeof event.name==='string')ui.proposedName?.(event.name)
          }
          break;
        case 'assistant_name':
          if(sent&&typeof event.name==='string'&&(!event.run_id||!run||run===event.run_id)&&
             (!event.conversation||event.conversation===(ui.conversation||'monosapiens-main')))ui.assistantName?.(event.name);
          break;
        case 'strategy_plan':
          if(sent&&!relay&&!guidedTurn&&!approvalId&&!macAction&&finalText&&ui.planAhead){
            guidedTurn=true;
            if(!detached&&!document.hidden)stopPlan=ui.planAhead(finalText)
          }
          break;
        case 'pillar_draft':
        case 'career_plan':
        case 'daily_reflection':
        case 'pillar_layout':
          if(sent&&!relay)guidedTurn=true;
          break;
        case 'transcript':
          if(sent&&!finalText){
            finalText=text;
            // Stop capture on the actual final utterance, regardless of how
            // long the acknowledgement takes. A mention or a partial isn't a command.
            // Stopping the mic is a local control, including on paired
            // devices whose relay does not advertise guided navigation.
            const stop=/^(?:please[ ,]+)?(?:stop listening|stop voice chat|end voice chat|turn off (?:the |my )?(?:mic|microphone))(?:[, ]+please)?[.!? ]*$/i.test(text.trim());
            if(stop){
              guidedTurn=true;discardGuide();releaseMic();ui.discardGuide?.()
            }
            personal.commit(text);ui.transcript(text,true);update(stop?'Microphone off':'Getting your reply')
          }
          break;
        case 'reply_delta':
          if(sent&&text&&!approvalId&&(!event.run_id||!run||run===event.run_id)){
            timeout(replyWait,timedOut);
            draft=(draft+' '+text.trim()).trim().slice(0,12000);
            ui.preview?.(draft);update(skipAudio?'Writing':'Preparing voice')
          }
          break;
        case 'run_started':
          if(sent&&typeof event.run_id==='string'){
            if(requestedGuidance&&run!==event.run_id)requestedPillars.clear();
            run=event.run_id
          }
          break;
        case 'open_view':{
          // Accept only read-only pillar references for this turn. Never treat a
          // server-provided string as a URL, DOM action, or approval decision.
          if(!sent||event.view!=='pillar')break;
          // /api/summon also broadcasts to unrelated HUD sessions. A shared
          // conversation name cannot identify the owner of a guided turn.
          // Older clients without guidance still use their legacy view route.
          if(requestedGuidance?(!run||event.run_id!==run):(event.run_id&&run&&event.run_id!==run))break;
          if(event.conversation&&event.conversation!==(ui.conversation||'monosapiens-main'))break;
          if(typeof event.id!=='string'&&typeof event.id!=='number')break;
          const id=String(event.id);
          if(/^(?:0?[1-9]|1[0-2])$/.test(id))requestedPillars.add(id.padStart(2,'0'));
          break;
        }
        case 'agent_status':
          if(event.state==='stopped'){done=true;end()}
          else if(sent){
            if(event.state==='thinking'&&!answerAudio&&Number.isSafeInteger(event.cue_bytes)
              &&event.cue_bytes>0&&event.cue_bytes<=320000)cueBytes=event.cue_bytes;
            const phases:Record<string,string>={transcribing:'Transcribing',thinking:'Getting your reply',tool_use:'Checking details',mac_opening:'Opening on your Mac',speaking:skipAudio?'Writing':'Preparing voice'};
            if(Object.hasOwn(phases,event.state))update(phases[event.state])
          }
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
          approvalId=id;run=owner;guideEligible=false;
          macAction=d.mac===true&&typeof owner==='string'&&owner.startsWith('mac-');
          if(macAction&&(detached||document.hidden)){end();break}
          ui.approval(String(d.command||d.description||d.preview||JSON.stringify(d)),allow=>{
            if(signal.aborted||done||approvalId!==id||!sent)return;
            approvalId='';
            if(macAction)timeout(replyWait,timedOut);
            send({type:'approval_decision',run_id:owner,approval_id:id,decision:allow===true?'allow':'deny'});
          },macAction);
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
          else if(event.message==='Review this request on your Mac.')end('Review this request on your Mac. No approval was sent here.');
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
          const response=typeof event.timing?.response_text==='string'?event.timing.response_text:'';
          hasReply=!!response.trim()&&!event.timing?.interrupted;
          if(hasReply){
            const accepted=guideEligible&&finalText.trim()&&!guidedTurn&&!macAction&&
              !detached&&!document.hidden&&(!event.run_id||!run||event.run_id===run)&&
              (!event.conversation||event.conversation===(ui.conversation||'monosapiens-main'));
            // Overview has a dedicated gallery handler. Chat can use one
            // unambiguous plugin destination instead of a model suggestion.
            const pillar=accepted&&!ui.openView&&requestedPillars.size===1?[...requestedPillars][0]:undefined;
            voiceSpeed({...event.timing,client_cue_play:cueDelay,client_first_play:playbackDelay});ui.reply(response,accepted&&!requestedPillars.size?event.guidance:undefined,pillar)
          }
          ui.refresh();
          if(event.timing?.interrupted){end();return}
          // done can arrive several seconds before the scheduled audio ends.
          if(!answerAudio&&hasReply&&!skipAudio)
            readAfterCue=typeof event.spoken_text==='string'&&event.spoken_text.trim()?event.spoken_text:response;
          if(!playing.size){
            complete()
          }else{
            socket?.close();
            if(answerAudio&&canContinue())ui.canTakeFloor?.();
            // Some mobile audio routes can disappear without firing onended.
            // The backend result is final even if the playback device fails.
            timeout(Math.max(0,playhead-ctx.currentTime)*1000+3000,'');
          }
      }
    }
    try{
      // Resume inside the tap, before any asynchronous permission prompt.
      timeout(60000,'The microphone didn’t open. Check the site’s microphone permission.');
      const ws=socket=openVoiceSocket();
      ws.binaryType='arraybuffer';
      ws.onmessage=e=>{
        try {receive(e.data)}
        catch {end('The voice response could not be played. Check the conversation.')}
      };
      ws.onerror=ws.onclose=()=>{if(!done)end(disconnected)};
      connectTimer=window.setTimeout(()=>end(disconnected),12000);
      ws.onopen=()=>{
        clearTimeout(connectTimer);
        // Visibility can change before visibilitychange reaches this task.
        if(signal.aborted)return;
        if(document.hidden&&pending.length){end();return}
        for(const packet of pending)if(!send(packet))break;
        pending=[];pendingBytes=0
      };
      const opening=device?Promise.resolve(device.mic):navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true
      }});
      const [mic]=await Promise.all([opening.then(value=>{
        if(signal.aborted)value.getTracks().forEach(t=>t.stop());
        else stream=value;
        return value
      }),ctx.resume(),device?undefined:loadRecorder(ctx)]);
      if(signal.aborted)return;
      clearTimeout(timer);
      const track=mic.getAudioTracks()[0];
      if(!track||(!device&&!track.enabled)||track.readyState==='ended'||document.hidden){end(interrupted);return}
      track.enabled=true;
      track.onended=()=>{if(recording)end('Microphone disconnected. Please try again.')};
      // When the OS mutes us, incoming silence is not a deliberate pause.
      // Release capture before onset detection can submit a partial turn.
      track.onmute=()=>{if(recording)end(interrupted)};
      input=ctx.createMediaStreamSource(mic);
      capture=new AudioWorkletNode(ctx,'mono-pcm',{numberOfOutputs:0,channelCount:1,channelCountMode:'explicit'});
      capture.onprocessorerror=()=>end('Audio capture stopped. Please try again.');
      capture.port.onmessage=({data})=>{
        if(signal.aborted||sent||full)return;
        if(document.hidden){end();return}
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
        if(continuous){
          // The processor reports 40 ms PCM packets and 6x RMS. Use
          // audio time, so a busy UI thread cannot manufacture a pause.
          const ms=slice.byteLength*1000/bytesPerSecond;
          const level=Number(data.level)||0;
          recentLevels.push(level);
          if(recentLevels.length>47)recentLevels.shift();
          const loud=level>Math.max(.038,Math.min(.23,2.8*floor));
          if(loud){
            // More speech than a word tail or a resumed phrase invalidates
            // the early endpoint until another complete caption arrives.
            if(pauseMs>=160||bytes*1000/bytesPerSecond-questionAt>200)questionAt=-Infinity;
            speechMs+=ms;pauseMs=0
          }
          else{
            floor=.97*floor+.03*level;
            pauseMs+=ms;
            if(pauseMs>260&&speechMs<220)speechMs=0
          }
          const lastWordMs=bytes*1000/bytesPerSecond-pauseMs;
          const waitMs=lastWordMs-questionAt<=200&&speechMs<=4200?520:1050;
          if(speechMs>=220&&(pauseMs>=waitMs||bytes>=limit*bytesPerSecond)){finish();return}
          if(bytes*1000/bytesPerSecond-captionAt<=4000&&quietAfterCaption(recentLevels)){finish();return}
          if(!speechMs&&bytes>=30*bytesPerSecond){
            if(Number.isFinite(captionAt))hold();else end(noSpeech);
            return
          }
        }
        if(bytes>=limit*bytesPerSecond){hold();return}
        ui.level(data.level);
        const elapsed=Math.floor(bytes/bytesPerSecond);
        if(elapsed!==seconds){seconds=elapsed;ui.recording?.(seconds,limit,false)}
      };
      const tour=ui.tourStep?.();
      const guidance=relay?undefined:ui.guidance?.();
      guideEligible=requestedGuidance=!!guidance;
      if(!send({type:'start',...(guideEligible?{guidance}:{}),...(!relay&&ui.planAhead?{strategy_planning:true}:{}),...(!relay&&!(window as any).monosapiensNative?{career_planning:true}:{}),...(tour?{tour_step:tour}:{}),...(!relay&&streamListening()?{stream_listening:true}:{}),sample_rate:16000,format:'pcm_s16le',channels:1,conversation:ui.conversation||'monosapiens-main'}))return;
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
  return {start,finish:()=>turn?.finish(),cancel:()=>turn?.cancel(),textOnly:()=>turn?.textOnly(),back:()=>turn?.back()??false,takeFloor:()=>turn?.takeFloor()};
}
