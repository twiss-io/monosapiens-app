import {makeDictation} from './dictate';
import {openVoiceSocket} from './liveVoice';

type Phase = 'opening'|'recording'|'processing'|'idle';
type Hooks = {
 native:boolean;
 api:Parameters<typeof makeDictation>[0]['api'];
 phase:(state:Phase)=>void;
 level:(amount:number)=>void;
 result:(text:string)=>void;
 error:(message:string)=>void;
};

// Only the signed-in app origin can receive the clip. Older servers treat a
// normal stop as a chat submission, so wait for a positive acknowledgement
// of transcription-only mode before sending a single sample.
async function transcribe(clip:Blob,signal?:AbortSignal):Promise<{text:string}>{
 // Materialize the bytes once. This keeps the binary packet ahead of the
 // final stop command even with a WebSocket adapter that reads Blobs lazily.
 const pcm=await clip.arrayBuffer();
 return new Promise<{text:string}>((resolve,reject)=>{
  if(signal?.aborted||document.hidden){reject();return}
  const ws=openVoiceSocket();
  let closed=false,ack=false,text:string|undefined;
  let timer=window.setTimeout(cancel,12000);
  function close(){
   closed=true;clearTimeout(timer);
   signal?.removeEventListener('abort',cancel);
   ws.onopen=ws.onclose=ws.onerror=ws.onmessage=null;
   ws.close()
  }
  function cancel(){if(!closed){close();reject()}}
  signal?.addEventListener('abort',cancel,{once:true});
  ws.onclose=ws.onerror=cancel;
  ws.onopen=()=>{
   try{ws.send(JSON.stringify({type:'start',dictation:true,sample_rate:16000,format:'pcm_s16le',channels:1}))}
   catch{cancel()}
  };
  ws.onmessage=({data})=>{
   if(closed||signal?.aborted||document.hidden||typeof data!=='string'){cancel();return}
   try{
    const event=JSON.parse(data);
    if(event.type==='error'){cancel();return}
    if(!ack){
     if(event.type!=='status'||event.dictation!==true)return;
     ack=true;clearTimeout(timer);timer=window.setTimeout(cancel,60000);
     ws.send(pcm);
     ws.send(JSON.stringify({type:'stop',speak:false}));
     return
    }
    if(event.type==='transcript'&&typeof event.text==='string')text=event.text;
    if(event.type==='done'){
     if(event.dictation!==true||text===undefined){cancel();return}
     close();resolve({text})
    }
   }catch{cancel()}
  }
 })
}

export function guideMic({api,native,level,phase,result,error}:Hooks){
 let navigation:AbortController|undefined;
 // MonoPCM emits 40 ms packets while listening. Count audio time rather than
 // wall time so a busy tab or a stalled microphone cannot end an answer.
 let speech=0,quiet=0,elapsed=0,floor=.014,listening=false;
 function meter(value:number){
  level(Math.min(1,Math.max(0,value)));
  if(!listening||!navigation||navigation.signal.aborted)return;
  elapsed+=40;
  if(value>Math.max(.038,Math.min(.23,2.8*floor))){
   speech+=40;quiet=0
  }else{
   floor=.97*floor+.03*value;
   quiet+=40;
   if(quiet>260&&speech<200)speech=0
  }
  const finished=speech>=200&&quiet>=1100;
  if(!finished&&(speech||elapsed<30000))return;
  // Let the packet handler finish, including any recording clock update.
  const token=navigation;
  queueMicrotask(()=>{
   if(!listening||token!==navigation||token.signal.aborted||!recorder.active())return;
   if(finished)recorder.finish();
   else {recorder.cancel();error('I didn’t catch that. Tap the microphone or type your answer.')}
  })
 }
 // makeDictation owns the microphone only after start(), stops tracks before
 // transcription and cancels on pagehide and visibility changes.
 const recorder=makeDictation({
  api:native===true?api:(_path,_method,clip,signal)=>transcribe(clip,signal),
  level:meter,result,error,
  state:state=>{
   listening=state==='listening';
   if(state==='idle'){navigation?.abort();navigation=undefined}
   phase(state==='listening'?'recording':state)
  }
 });
 return {
  start(){
   if(recorder.active()||document.hidden)return;
   speech=quiet=elapsed=0;floor=.014;
   navigation=new AbortController();
   for(const event of ['popstate','hashchange'])window.addEventListener(event,recorder.cancel,{signal:navigation.signal});
   void recorder.start()
  },
  finish:recorder.finish,
  cancel:recorder.cancel
 }
}
