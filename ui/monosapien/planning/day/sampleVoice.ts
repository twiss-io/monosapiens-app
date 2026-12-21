// User-initiated, one-shot dictation for the hosted sample. The PCM worklet
// is shared with live voice, but there is no socket, chat or filing path here.
import {loadRecorder} from './liveVoice';

type SampleHooks={
  phase:(state:'prepare'|'listen'|'think'|'idle')=>void
  level:(amplitude:number)=>void
  result:(text:string)=>void
  error:(message:string)=>void
};

export function makeSampleVoice(ui:SampleHooks){
  let turn:{finish:()=>void,cancel:()=>void}|undefined;
  async function start(){
    if(turn)return;
    ui.phase('prepare');
    const send=(window as any).trialFetch as typeof fetch|undefined;
    if(typeof send!=='function'||new URLSearchParams(location.search).get('view')!=='showcase'||
       !window.isSecureContext||!['https:','http:'].includes(location.protocol)||
       !navigator.mediaDevices?.getUserMedia||!window.AudioContext||!window.AudioWorkletNode){
      ui.phase('idle');
      ui.error('Voice is unavailable here. Type your question instead.');
      return;
    }
    let ctx:AudioContext;
    try{ctx=new AudioContext()}
    catch{ui.phase('idle');ui.error('Audio is unavailable. Type your question instead.');return}

    const lifetime=new AbortController(),{signal}=lifetime;
    const parts:ArrayBuffer[]=[];
    let bytes=0,timer=0,flushing=false;
    let stream:MediaStream|undefined,input:MediaStreamAudioSourceNode|undefined,capture:AudioWorkletNode|undefined;
    const tooLong='Keep your question under a minute. Nothing was sent.';
    function timeout(ms:number,message:string){
      clearTimeout(timer);
      timer=window.setTimeout(()=>end(message),ms);
    }
    function release(){
      stream?.getTracks().forEach(track=>track.stop());
      stream=undefined;
      input?.disconnect();
      input=undefined;
      if(capture){
        capture.onprocessorerror=null;
        capture.port.onmessage=null;
        capture.port.close();
        capture.disconnect();
        capture=undefined;
      }
      if(ctx.state!=='closed')void ctx.close().catch(()=>{});
    }
    function end(error='',text=''){
      if(signal.aborted)return;
      lifetime.abort();
      clearTimeout(timer);
      turn=undefined;
      release();
      parts.length=0;
      ui.level(0);
      ui.phase('idle');
      if(error)ui.error(error);
      else if(text)ui.result(text);
    }
    async function transcribe(){
      if(signal.aborted||!flushing||!capture)return;
      release();
      if(!bytes){end('I didn’t hear anything. Try again or type your question.');return}
      timeout(145000,'Transcription timed out. Try typing your question.');
      const body=new Blob(parts,{type:'application/octet-stream'});
      parts.length=0;
      try{
        const response=await send!('/api/trial/transcribe',{method:'POST',body,signal});
        if(!response.ok)throw Error();
        const data=await response.json();
        if(!data?.ok||typeof data.text!=='string')throw Error();
        const text=data.text.trim();
        if(text)end('',text);
        else end('I didn’t hear anything. Try again or type your question.');
      }catch{
        end('The PC couldn’t transcribe your question. You can still type it.');
      }
    }
    function finish(){
      if(signal.aborted||!capture||flushing)return;
      flushing=true;
      stream?.getTracks().forEach(track=>track.stop());
      capture.port.postMessage('flush');
      ui.level(0);
      ui.phase('think');
      timeout(3000,'The microphone didn’t finish. Please try again.');
    }
    turn={finish,cancel:()=>end()};
    window.addEventListener('pagehide',turn.cancel,{signal});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)end()},{signal});
    try{
      await Promise.all([ctx.resume(),loadRecorder(ctx)]);
      if(signal.aborted)return;
      const mic=await navigator.mediaDevices.getUserMedia({audio:{
        channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true
      }});
      if(signal.aborted){mic.getTracks().forEach(track=>track.stop());return}
      stream=mic;
      mic.getAudioTracks()[0].onended=()=>{if(!flushing)end('Microphone disconnected. Please try again.')};
      input=ctx.createMediaStreamSource(mic);
      capture=new AudioWorkletNode(ctx,'mono-pcm',{numberOfOutputs:0,channelCount:1,channelCountMode:'explicit'});
      capture.onprocessorerror=()=>end('Recording stopped. Please try again.');
      capture.port.onmessage=({data})=>{
        if(signal.aborted)return;
        if(!data){void transcribe();return}
        bytes+=data.audio.byteLength;
        if(bytes>60*16000*2){end(tooLong);return}
        parts.push(data.audio);
        if(!flushing)ui.level(data.level);
      };
      input.connect(capture);
      // Never submit automatically. Only Finish flushes the recorder and
      // allows transcribe() to pass the clip to the encrypted PC transport.
      timeout(60000,tooLong);
      ui.phase('listen');
    }catch(err){
      end(err instanceof DOMException&&err.name==='NotAllowedError'?
        'Microphone permission was denied. You can still type.':'Couldn’t start the microphone. You can still type.');
    }
  }
  return {start,finish:()=>turn?.finish(),cancel:()=>turn?.cancel()};
}
