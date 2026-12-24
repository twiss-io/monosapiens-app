import {guideVoice,hasGuideVoice,type GuidePlayer} from './guideVoice';
// One short, local introduction when a new profile lands on Overview.
// Reuse the existing choice card. Never cover the composer or open a mic.
export function firstDayGuide(host:HTMLElement,phone:HTMLElement,icon:(id:string,w:number)=>string,output:(level:number)=>void,asset='firstDay'){
 let stopAudio:(()=>void)|undefined;
 let button:HTMLButtonElement|undefined;
 let offset=0;
 let finished:(()=>void)|undefined;
 let prepared:Promise<AudioBuffer|null>|undefined;
 let start:((clip:AudioBuffer)=>void)|undefined;
 const stop=()=>stopAudio?.();
 const source=()=>(window as any).pictures?.[asset];
 function label(active:boolean,retry=false){
  if(!button)return;
  button.title=asset==='firstDay'?(active?'Stop welcome':retry?'Tap to hear the welcome':'Replay welcome'):(active?'Stop guidance':'Hear this question');
  button.setAttribute('aria-label',button.title);
  button.innerHTML=icon(active?'stop':'sound',17);
  button.classList.toggle('playing',active)
 }
 function ready(){
  const mode=phone.dataset.voice;
  return button?.isConnected&&!document.hidden&&!host.inert&&(!mode||mode==='idle')&&
   !phone.matches('.inArrival,.dcRecording,.dcWriting')&&!!button.getClientRects().length
 }
 // Unlock audio on the actual Save gesture. Wait for the profile to save
 // before starting, and retire blocked contexts instead of playing later.
 function prepare(){
  stop();
  if(!source()||!window.AudioContext||document.hidden)return;
  let ctx:AudioContext;
  try{ctx=new AudioContext()}catch{return}
  const lifetime=new AbortController(),{signal}=lifetime;
  let player:GuidePlayer|undefined;
  let frame=0,node:AudioBufferSourceNode|undefined;
  let timeout=window.setTimeout(()=>close(true),10000);
  function close(retry=false){
   if(signal.aborted)return;
   lifetime.abort();player?.cancel();clearTimeout(timeout);cancelAnimationFrame(frame);
   stopAudio=start=prepared=undefined;finished=undefined;
   if(node){node.onended=null;try{node.stop()}catch{}}
   void ctx.close().catch(()=>{});output(0);label(false,retry)
  }
  stopAudio=()=>close();
  function interrupt(e:Event){
   if(button&&e.composedPath().includes(button))return;
   close()
  }
  for(const type of ['pointerdown','keydown','click','input'])document.addEventListener(type,interrupt,{signal,capture:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)close()},{signal});
  window.addEventListener('pagehide',stopAudio,{signal});
  try{
   const bytes=Uint8Array.from(atob(source()),c=>c.charCodeAt(0));
   prepared=Promise.all([ctx.resume(),ctx.decodeAudioData(bytes.buffer)]).then(([,clip])=>clip).catch(()=>null)
  }catch{close(true);return}
  start=clip=>{
   if(!ready()){close(true);return}
   const spoken=asset==='tourName'?'What would you like to call me? Say, I’ll call you, or type a name.':
    asset==='tourMac'?'Try saying, open Calculator. You’ll see what happens before you approve.':
    asset==='tourAsk'?'What shall we open? Say, show my day, or choose a place to start.':
    'What would you like to make room for this week?';
   if(hasGuideVoice()){
    player=guideVoice(spoken,{
     failed:()=>{if(!signal.aborted)recording(clip)},
     start:()=>{label(true);clearTimeout(timeout);timeout=window.setTimeout(()=>close(),24000)},
     boundary:()=>output(.35),end:()=>{const next=finished;close();next?.()}
    });
    if(player)return
   }
   recording(clip)
  };
  function recording(clip:AudioBuffer){
   if(!ready()||ctx.state!=='running'){close(true);return}
   clearTimeout(timeout);
   timeout=window.setTimeout(()=>close(),(clip.duration+1)*1000);
   const meter=ctx.createAnalyser();meter.fftSize=256;
   node=ctx.createBufferSource();node.buffer=clip;node.connect(meter);meter.connect(ctx.destination);
   node.onended=()=>{const next=finished;finished=undefined;close();next?.()};node.start(0,offset);label(true);
   const samples=new Float32Array(256);
   function follow(){
    if(signal.aborted)return;
    if(!ready()||ctx.state!=='running'){close();return}
    meter.getFloatTimeDomainData(samples);
    let power=0;for(const x of samples)power+=x*x;
    output(Math.min(1,Math.sqrt(power/samples.length)*5.8));
    frame=requestAnimationFrame(follow)
   }
   follow()
  }
 }
 async function play(){
  const pending=prepared,begin=start;
  if(!pending||!begin)return;
  label(true);
  const clip=await pending;
  if(begin!==start)return;
  if(!clip){stop();label(false,true);return}
  try{begin(clip)}catch{stop();label(false,true)}
 }
 function show(voice:boolean,after?:()=>void){
  const card=host.querySelector<HTMLElement>('#setupNudge.firstChoice:not([hidden]) .snFirst');
  if(!card){stop();return}
  const title=card.querySelector('strong'),meta=card.querySelector('.snMeta'),hint=card.querySelector('.snHint');
  if(!title||!meta||!hint){stop();return}
  meta.textContent='Your first day';offset=0;
  title.textContent='What would you like to make room for this week?';
  hint.textContent='Say it, type it or choose below.';
  if(!voice||!source()||!window.AudioContext){stop();return}
  button=document.createElement('button');
  button.type='button';button.id='firstDayVoice';card.classList.add('withFirstDayVoice');card.append(button);
  button.onclick=()=>{
   if(stopAudio){stop();return}
   prepare();void play()
  };
  prepare();finished=after;label(false,true);void play()
 }
 function handoff(target:HTMLButtonElement,startAt=0){
  offset=startAt;
  button=target;label(false);button.onclick=()=>{if(stopAudio)stop();else{prepare();void play()}};
  prepare();void play()
 }
 return {prepare,show,stop,handoff}
}
