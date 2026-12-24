import {cadenceState} from './cadence';
import {preferences,installed,guideSpeaker,setGuideProvider,hasGuideVoice} from './voiceOptions';
export {guideSpeaker,setGuideProvider,hasGuideVoice};

export function deviceReply(text:string,output=preferences().output,voice=installed(output)){
 const synth=window.speechSynthesis;
 if(!voice||!synth||synth.speaking||synth.pending||synth.paused)return;
 const line=new SpeechSynthesisUtterance(text.replace(/[*_#`]/g,''));
 line.voice=voice;line.lang=voice.lang;line.rate=cadenceState().rate;
 return {synth,line}
}

type Events={start?:()=>void,end?:()=>void,failed:()=>void,boundary?:(offset:number)=>void};
export type GuidePlayer={cancel:()=>void,pause:()=>void,resume:()=>void};
// A missing voice returns undefined before taking ownership. A stalled queue
// falls back via failed(). Cancellation is silent and never advances the tour.
export function guideVoice(text:string,events:Events,rate=cadenceState().rate):GuidePlayer|undefined{
 if(document.hidden||!text.trim())return;
 let request:ReturnType<typeof deviceReply>;
 try{
  const output=preferences().output,voice=guideSpeaker(output);
  if(!voice)return;
  request=deviceReply(text,output,voice)
 }catch{return}
 if(!request)return;
 const {line,synth}=request;
 let stopped=false,started=false,paused=false,submitted=false,timeout=0;
 line.rate=rate;
 function cancel(){
  if(stopped)return;
  stopped=true;clearTimeout(timeout);
  line.onstart=line.onboundary=line.onerror=line.onend=null;
  window.removeEventListener('pagehide',cancel);
  if(submitted)try{synth.cancel()}catch{}
  // The utterance can finish during pause, leaving the global queue
  // paused even though this clip no longer needs cancellation.
  if(paused&&synth.paused)try{synth.resume()}catch{}
 }
 function fail(){
  if(stopped)return;
  cancel();events.failed()
 }
 function arm(){
  clearTimeout(timeout);
  timeout=window.setTimeout(fail,started?Math.min(90000,4500+text.length*155):1600)
 }
 function speak(){
  if(stopped||paused)return;
  if(document.hidden||synth.speaking||synth.pending){fail();return}
  submitted=true;arm();
  try{synth.speak(line)}catch{fail()}
 }
 line.onstart=()=>{
  if(stopped||started)return;
  started=true;
  if(!paused)arm();
  events.start?.()
 };
 line.onboundary=e=>{if(!stopped&&!paused)events.boundary?.(e.charIndex)};
 line.onend=()=>{
  if(stopped)return;
  submitted=false;
  if(!started){fail();return}
  cancel();events.end?.()
 };
 line.onerror=fail;
 function pause(){
  if(stopped||paused)return;
  paused=true;clearTimeout(timeout);
  if(submitted)try{synth.pause()}catch{fail()}
 }
 function resume(){
  if(stopped||!paused)return;
  paused=false;
  if(!submitted){speak();return}
  arm();try{synth.resume()}catch{fail()}
 }
 window.addEventListener('pagehide',cancel,{once:true});
 queueMicrotask(speak);
 return {cancel,pause,resume}
}
