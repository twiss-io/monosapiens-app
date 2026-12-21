import {loadRecorder} from './liveVoice';

type Hooks = {
 api:(path:string,method:string,body:Blob)=>Promise<{text?:string}>;
 level:(amplitude:number)=>void;
 state:(state:'opening'|'listening'|'processing'|'idle',elapsedSeconds:number)=>void;
 result:(text:string)=>void;
 error:(message:string)=>void;
};

// The transcription endpoint accepts one minute of mono PCM16 at 16 kHz.
// Until Finish, even a full clip exists only in this browser.
const seconds=60, rate=32000, capacity=seconds*rate;
const interrupted='Recording stopped. Check the microphone and try again.';
const empty='I didn’t catch that. Try speaking again or keep typing.';

export function makeDictation(ui:Hooks){
 let current:{finish:()=>void;cancel:()=>void}|undefined;
 async function start(){
  if(current||document.hidden)return;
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
  let elapsed=0,bytes=0,heard=false,lastPacket=0;
  const parts:ArrayBuffer[]=[];
  function deadline(ms:number,message:string){
   clearTimeout(timer);
   timer=window.setTimeout(()=>end(message),ms)
  }
  function stopInput(){
   clearInterval(watch);
   stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});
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
   lifetime.abort();clearTimeout(timer);release();parts.length=0;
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
   deadline(185000,'Dictation timed out. Please try again.');
   let text='';
   try{
    const response=await ui.api('/api/trial/transcribe','POST',pcm);
    if(typeof response?.text==='string')text=response.text.trim()
   }catch{
    end('Couldn’t transcribe that recording. Check the PC connection or type instead.');return
   }
   if(signal.aborted||document.hidden){cancel();return}
   if(!text){end(empty);return}
   end();ui.result(text)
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
   track.onended=()=>end(interrupted);
   source=ctx.createMediaStreamSource(device);
   recorder=new AudioWorkletNode(ctx,'mono-pcm',{numberOfOutputs:0,channelCount:1,channelCountMode:'explicit'});
   recorder.onprocessorerror=()=>end(interrupted);
   recorder.port.onmessage=({data})=>{
    if(signal.aborted||(phase!=='recording'&&phase!=='flushing'))return;
    if(document.hidden){cancel();return}
    if(data===null){void transcribe();return}
    const audio:ArrayBuffer=data.audio,remaining=capacity-bytes;
    if(remaining<=0)return;
    parts.push(audio.byteLength>remaining?audio.slice(0,remaining):audio);
    bytes+=Math.min(remaining,audio.byteLength);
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
