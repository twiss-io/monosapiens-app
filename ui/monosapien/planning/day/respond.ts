import {$,icon} from './craft';

// A short rolling sample window. The meter consumes amplitudes, never audio.
export function meter(el:HTMLElement){
 const bars=Array.from({length:37},()=>el.appendChild(document.createElement('i')));
 const values=bars.map(()=>0);
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 return (value:number)=>{
  values.shift();values.push(Math.min(1,Math.max(0,value)));
  if(!still.matches)bars.forEach((bar,n)=>bar.style.height=(3+values[n]*24)+'px');
 }
}

// Confirm actual saves only. In a mobile sheet the same WebGL figure briefly
// accompanies the receipt, then returns to its original stage.
export function acknowledgement(fig,restore:()=>void){
 const phone=$('phone');
 const notice=document.createElement('div');
 notice.id='fileAck';notice.setAttribute('role','status');notice.hidden=true;
 phone.append(notice);
 let timer=0;
 function clear(){
  if(notice.hidden)return;
  clearTimeout(timer);notice.hidden=true;
  if(phone.classList.contains('fileMini')){
   phone.classList.remove('fileMini');restore()
  }
 }
 function filed(label:string){
  clear();
  const mini=!document.body.classList.contains('cockpit')&&(!$('dialog').hidden||!!$('visual').hidden);
  phone.classList.toggle('fileMini',mini);
  if(mini){$('visual').hidden=false;fig.pause(false)}
  notice.innerHTML=icon('check',19)+'<span></span>';
  const [name,where]=label.split(' · ');
  notice.querySelector('span')!.textContent=(/ (completed|reopened)$|^(Confirmed|Removed)$/.test(name)?name:name+' saved')+(where?' · '+where:'');
  notice.hidden=false;
  fig.stop();fig.react('confirm');
  timer=window.setTimeout(clear,2100)
 }
 return {clear,filed}
}

export function previewMotion({fig,halt,silence,orbit,visible,asleep,handle}){
 const phone=$('phone'),visual=$('visual');
 const cue=document.createElement('section');cue.id='micCue';cue.hidden=true;
 cue.setAttribute('aria-label','Voice preview');
 let stream:MediaStream|undefined,ctx:AudioContext|undefined,frame=0,timer=0,generation=0;
 let feed:(v:number)=>void=()=>{};
 function restore(){
  visual.hidden=!visible();orbit(visible()&&!asleep());fig.pause(!visible());
 }
 const receipt=acknowledgement(fig,restore);
 function release(){
  stream?.getTracks().forEach(t=>t.stop());stream=undefined;
  ctx?.close().catch(()=>{});ctx=undefined;
  cancelAnimationFrame(frame);clearTimeout(timer);generation++;
 }
 function stop(){
  if(cue.hidden)return false;
  release();cue.hidden=true;phone.classList.remove('withCue');
  fig.stop();restore();
  if(document.activeElement===document.body)phone.querySelector<HTMLElement>('button[data-act="listen-now"]:not([hidden])')?.focus({preventScroll:true});
  return true
 }
 function paint(head:string,sub:string,action:string,label:string,wave=true){
  cue.innerHTML='<button data-act="listen-end" aria-label="Close voice preview">'+icon('close')+'</button>'+
   '<div><b role="status">'+head+'</b>'+(wave?'<span class="soundBars" aria-hidden="true"></span>':'')+'<small>'+sub+'</small></div>'+
   '<button class="voiceFinish" data-act="'+action+'" aria-label="'+label+'">'+icon(action==='motion-demo'?'play':action==='listen-done'?'stop':'tick',21)+'</button>';
  if(wave)feed=meter(cue.querySelector('.soundBars')!);
  cue.querySelector('button')!.focus({preventScroll:true});
 }
 function begin(){
  receipt.clear();halt();silence();release();fig.stop();fig.pause(false);
  visual.hidden=false;orbit(true);
  const desktop=document.body.classList.contains('cockpit');
  (desktop?document.querySelector('.dcTalk')!:phone).append(cue);
  phone.classList.add('withCue');cue.hidden=false;
  return generation
 }
 function noMic(){
  release();fig.react('idle');
  paint('Microphone unavailable','Play a sample response','motion-demo','Play sample',false)
 }
 async function start(){
  const ticket=begin();
  paint('Allow microphone access','Sound levels only · No recording','motion-demo','Use a sample instead',false);
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext)return noMic();
   const audio=new AudioContext();ctx=audio;
   const resuming=audio.resume().catch(()=>{});
   const input=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
   if(generation!==ticket){input.getTracks().forEach(t=>t.stop());return}
   stream=input;
   await resuming;
   if(generation!==ticket)return;
   if(audio.state!=='running')return noMic();
   const source=audio.createMediaStreamSource(input),meter=audio.createAnalyser();
   source.connect(meter);meter.fftSize=1024;
   const buffer=new Float32Array(meter.fftSize);
   input.getAudioTracks()[0].onended=()=>{if(generation===ticket)noMic()};
   paint('Listening','Sound only · Nothing recorded','listen-done','Stop listening');
   fig.react('listen');
   let last=0;
   function tick(t:number){
    if(ticket!==generation)return;
    frame=requestAnimationFrame(tick);
    if(t-last<31)return;last=t;
    meter.getFloatTimeDomainData(buffer);
    let sq=0;for(const x of buffer)sq+=x*x;
    const level=Math.min(1,Math.max(0,Math.sqrt(sq/buffer.length)-.004)*8);
    fig.presence(level);feed(level)
   }
   frame=requestAnimationFrame(tick);
   timer=window.setTimeout(end,60000);
  }catch{if(ticket===generation)noMic()}
 }
 function end(){
  release();fig.presence(0);fig.react('idle');
  paint('Microphone off','Sound preview · No audio saved','listen-end','Done',false);
  timer=window.setTimeout(stop,1650)
 }
 function demo(){
  const ticket=begin();
  cue.replaceChildren();
  const steps=[
   ['Listening','Sample voice · Microphone off','listen'],
   ['Thinking','Sample response','think'],
   ['Speaking','Sample reply','idle'],
   ['Filing a note','Sample only · Nothing saved','confirm']
  ];
  let since=-1,index=-1,last=-1;
  function animate(t:number){
   if(generation!==ticket)return;
   if(since<0)since=t;
   const u=(t-since)/1000;
   if(u>11.6){stop();return}
   const n=u<4?0:u<5.85?1:u<9.4?2:3;
   if(n!==index){
    index=n;const [heading,sub,state]=steps[n];
    paint(heading,sub,'listen-end','End preview',n===0||n===2);fig.react(state);
   }
   if(t-last>32){
    last=t;
    const k=Math.pow(.5+.5*Math.sin(u*6.3+.85*Math.sin(u*4)),.56)*(.61+.24*Math.sin(u*21)+.13*Math.cos(u*33));
    if(n===0){fig.presence(k);feed(k)}
    if(n===2){fig.output(k);feed(k)}
   }
   frame=requestAnimationFrame(animate)
  }
  frame=requestAnimationFrame(animate)
 }
 function action(k:string){
  if(k==='listen-now'){start();return true}
  if(k==='listen-end'){stop();return true}
  if(k==='listen-done'){end();return true}
  if(k==='motion-demo'){demo();return true}
  stop();receipt.clear();return false
 }
 window.addEventListener('pagehide',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 matchMedia('(min-width:981px)').addEventListener('change',stop);
 return {action,stop,filed:receipt.filed}
}
