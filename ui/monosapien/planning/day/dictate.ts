import {loadRecorder} from './liveVoice';

type State='opening'|'listening'|'processing'|'idle';
type Hooks = {
 api:(path:string,method:string,body:Blob,signal?:AbortSignal)=>Promise<{text?:string}>;
 level:(amplitude:number)=>void;
 state:(state:State,elapsedSeconds:number,part?:number,total?:number)=>void;
 result:(text:string)=>void;
 error:(message:string)=>void;
};

// Only the local recording gets longer. Each request to the PC is still
// at most one minute of mono PCM16 at 16 kHz (1,920,000 bytes).
export const DICTATION_SECONDS=5*60;
const rate=32000,clipBytes=60*rate;
const interrupted='Recording stopped. Check the microphone and try again.';
const empty='I didn’t catch that. Try speaking again or keep typing.';
const clock=(sec:number)=>Math.floor(sec/60)+':'+String(Math.floor(sec%60)).padStart(2,'0');

export function dictationStatus(state:State,elapsedSeconds:number,part=1,total=1){
 if(state==='idle')return '';
 if(state==='opening')return 'Opening microphone…';
 if(state==='processing')return total>1?'Transcribing · '+part+' of '+total:'Transcribing…';
 if(elapsedSeconds>=DICTATION_SECONDS)return '5:00 · Tap ✓ to transcribe';
 return 'Dictating · '+clock(elapsedSeconds)+' / '+clock(DICTATION_SECONDS)
}

export function makeDictation(ui:Hooks,limitSeconds=DICTATION_SECONDS){
 const seconds=Math.min(DICTATION_SECONDS,Math.max(1,Math.floor(limitSeconds)||1));
 const capacity=seconds*rate;
 let current:{finish:()=>void;cancel:()=>void}|undefined;
 async function start(){
  if(current)return;
  if(document.hidden){ui.state('idle',0);return}
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||
     !window.AudioContext||!window.AudioWorkletNode||!['https:','http:'].includes(location.protocol)){
   ui.state('idle',0);
   ui.error('Open the connected cockpit on HTTPS or localhost to dictate.');
   return
  }
  let ctx:AudioContext;
  try{ctx=new AudioContext()}
  catch{ui.state('idle',0);ui.error('Audio is unavailable. You can still type.');return}
  const lifetime=new AbortController(),{signal}=lifetime;
  let source:MediaStreamAudioSourceNode|undefined,stream:MediaStream|undefined;
  let recorder:AudioWorkletNode|undefined,watch=0,timer=0;
  let phase:'opening'|'recording'|'held'|'flushing'|'transcribing'='opening';
  let elapsed=0,bytes=0,heard=false,lastPacket=0,quietBytes=0;
  const parts:ArrayBuffer[]=[];
  const pauses:number[]=[];
  function deadline(ms:number,message:string){
   clearTimeout(timer);
   timer=window.setTimeout(()=>end(message),ms)
  }
  function stopInput(){
   clearInterval(watch);
   stream?.getTracks().forEach(t=>{t.onended=t.onmute=null;t.stop()});
   stream=undefined;
   source?.disconnect();source=undefined;
  }
  function release(){
   stopInput();
   if(recorder){
    recorder.onprocessorerror=null;recorder.port.onmessage=null;
    recorder.port.close();recorder.disconnect();recorder=undefined
   }
   if(ctx.state!=='closed')void ctx.close().catch(()=>{});
  }
  function end(message=''){
   if(signal.aborted)return;
   lifetime.abort();clearTimeout(timer);release();parts.length=pauses.length=0;
   current=undefined;ui.level(0);ui.state('idle',0);
   if(message)ui.error(message)
  }
  function cancel(){end()}
  async function transcribe(){
   if(signal.aborted||phase!=='flushing')return;
   if(document.hidden){cancel();return}
   phase='transcribing';release();
   if(!heard||!bytes){end(empty);return}
   const pcm=new Blob(parts,{type:'application/octet-stream'});
   parts.length=0;
   const total=Math.ceil(bytes/clipBytes),words:string[]=[];
   let from=0;
   function failed(message:string){
    if(signal.aborted||document.hidden){cancel();return}
    if(!words.length){end(message);return}
    // Never silently present the beginning of a journal entry as complete.
    end();ui.result(words.join(' '));
    ui.error('Only the first '+clock(from/rate)+' of '+clock(bytes/rate)+' was transcribed. Review your draft before sending.')
   }
   for(let part=1;part<=total;part++){
    if(signal.aborted||document.hidden){cancel();return}
    // Balance the clips so the last one isn't a tiny fragment. Prefer a
    // natural pause close to the cut, always on a complete 16-bit sample.
    let to=bytes;
    if(part<total){
     const target=from+2*Math.round((bytes-from)/(total-part+1)/2);
     const min=Math.max(target-3*rate,bytes-(total-part)*clipBytes);
     const max=Math.min(target+3*rate,from+clipBytes);
     to=target;let distance=Infinity;
     for(const cut of pauses){
      if(cut>=min&&cut<=max&&Math.abs(cut-target)<distance){to=cut;distance=Math.abs(cut-target)}
     }
    }
    clearTimeout(timer);
    timer=window.setTimeout(()=>failed('Dictation timed out. Please try again.'),185000);
    ui.state('processing',elapsed,part,total);
    if(signal.aborted||document.hidden){cancel();return}
    try{
     const response=await ui.api('/api/trial/transcribe','POST',pcm.slice(from,to,pcm.type),signal);
     if(signal.aborted||document.hidden){cancel();return}
     if(typeof response?.text!=='string')throw Error();
     const text=response.text.trim();
     if(text)words.push(text)
    }catch{
     failed('Couldn’t transcribe that recording. Check your connection or type instead.');return
    }
    from=to
   }
   if(!words.length){end(empty);return}
   end();ui.result(words.join(' '))
  }
  function finish(){
   if(signal.aborted||(phase!=='recording'&&phase!=='held'))return;
   if(document.hidden){cancel();return}
   phase='flushing';stopInput();ui.level(0);ui.state('processing',elapsed);
   if(signal.aborted)return;
   if(!recorder){void transcribe();return}
   // The worklet sends a final partial packet followed by a null marker.
   deadline(3000,interrupted);
   recorder.port.postMessage('flush')
  }
  current={finish,cancel};
  window.addEventListener('pagehide',cancel,{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()},{signal});
  ui.state('opening',0);
  if(signal.aborted)return;
  try{
   deadline(60000,'The microphone didn’t open. Check the browser’s microphone permission.');
   // Begin both permission-sensitive operations within the initiating tap.
   const mic=navigator.mediaDevices.getUserMedia({audio:{
    channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true
   }}).then(value=>{
    if(signal.aborted)value.getTracks().forEach(t=>t.stop());
    else stream=value;
    return value
   });
   const [device]=await Promise.all([mic,ctx.resume(),loadRecorder(ctx)]);
   if(signal.aborted)return;
   clearTimeout(timer);
   const track=device.getAudioTracks()[0];
   if(!track||!track.enabled||track.readyState==='ended'||document.hidden){end(interrupted);return}
   track.onended=track.onmute=()=>{if(phase==='recording')end(interrupted)};
   source=ctx.createMediaStreamSource(device);
   recorder=new AudioWorkletNode(ctx,'mono-pcm',{numberOfOutputs:0,channelCount:1,channelCountMode:'explicit'});
   recorder.onprocessorerror=()=>end(interrupted);
   recorder.port.onmessage=({data})=>{
    if(signal.aborted||(phase!=='recording'&&phase!=='flushing'))return;
    if(document.hidden){cancel();return}
    if(data===null){void transcribe();return}
    const audio:ArrayBuffer=data.audio,remaining=capacity-bytes;
    if(remaining<=0)return;
    const clip=audio.byteLength>remaining?audio.slice(0,remaining):audio;
    parts.push(clip);bytes+=clip.byteLength;
    // Retain the middle of each quiet stretch of at least 160 ms as a
    // possible split, without re-reading or decoding the recording.
    quietBytes=data.level<.05?quietBytes+clip.byteLength:0;
    if(quietBytes>=rate*.16)pauses.push(bytes-rate*.08);
    heard ||= data.level>0;
    lastPacket=performance.now();
    if(phase!=='recording')return;
    if(bytes>=capacity){
     phase='held';elapsed=seconds;release();ui.level(0);
     ui.state('listening',seconds);return
    }
    ui.level(data.level);
    const next=Math.floor(bytes/rate);
    if(next!==elapsed){elapsed=next;ui.state('listening',elapsed)}
   };
   phase='recording';source.connect(recorder);lastPacket=performance.now();
   watch=window.setInterval(()=>{
    if(phase==='recording'&&performance.now()-lastPacket>4000)end(interrupted)
   },1000);
   ui.state('listening',0)
  }catch(error){
   const name=error instanceof DOMException?error.name:'';
   if(name==='NotAllowedError'||name==='SecurityError')end('Microphone access is off. Allow it in your browser or type instead.');
   else if(name==='NotFoundError')end('No microphone found. Connect one or keep typing.');
   else end('Couldn’t open the microphone. Close other audio apps and try again.')
  }
 }
 return {start,finish:()=>current?.finish(),cancel:()=>current?.cancel(),active:()=>!!current}
}
