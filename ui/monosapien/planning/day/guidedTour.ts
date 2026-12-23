import {pillarVisit,visitSeconds} from './pillarVisit';
import {icon,names} from './craft';
import {lifeWorld} from './lifeWorld';
import {motionAllowed} from './visualMotion';
import styles from './guidedTour.css?inline';

// Use the signed-in overview and its gallery. This tour has no write, chat
// or computer-use API. Voice can start only at handoff after an explicit opt-in.
export function guidedTour({phone,host,fig,brief,dialog,close,day,land,valid,voiceAvailable}){
 const style=document.createElement('style');style.textContent=styles;document.head.append(style);
 const route=['hello','memory','day',...names.map(n=>n.toLowerCase()),'return'];
 const lines:Record<string,string>={hello:'Let me show you around.',memory:'It all has a place here.',day:'I’ll start with your day.',return:'Tell me a goal. I’ll help you find time for it.'};
 const duration:Record<string,number>={hello:3950,memory:5670,day:4420,return:4750};
 const assets=(window as any).pictures;
 let context:AudioContext|undefined,preflight=0;
 let active:AbortController|undefined,dispose=()=>{};
 function release(){
  clearTimeout(preflight);
  if(context)void context.close().catch(()=>{});
  context=undefined
 }
 function prepare(){
  if(context||!window.AudioContext||document.hidden)return;
  try{
   const ctx=context=new AudioContext();
   void ctx.resume().catch(()=>{if(context===ctx)release()});
   preflight=window.setTimeout(release,16000)
  }catch{release()}
 }
 function start(automatic:boolean,aloud:boolean,replay=false){
  if(active)return;
  if(!valid()||document.hidden){release();return}
  if(aloud)prepare();else release();
  clearTimeout(preflight);
  const controller=active=new AbortController(),{signal}=controller;
  const screen=document.createElement('section');
  screen.id='glide';screen.role='dialog';screen.tabIndex=-1;
  screen.setAttribute('aria-modal','true');screen.setAttribute('aria-label','Guided tour');
  screen.innerHTML='<span class="glNumber" hidden></span><div class="glTools">'+
   '<button id="glideSound" aria-label="Mute tour"></button><button id="glidePause" aria-label="Pause tour"></button>'+
   '<button id="glideSkip">End tour '+icon('next',14)+'</button></div>'+
   '<div class="glDay" aria-hidden="true"><div></div><span></span><strong></strong></div>'+
   '<div class="glNarration"><p role="status" aria-live="polite"></p><div class="glProgress" aria-hidden="true">'+
   '</div><div class="glRoute"><button id="glidePrev" aria-label="Previous stop">'+icon('left',17)+'</button><button id="glideOpen" hidden></button><button id="glideNext" aria-label="Next stop">'+icon('chev',17)+'</button></div></div>'+
   '<button id="glideVoice" aria-pressed="false">'+icon('mic',16)+'<span>Answer by voice after tour</span></button>';
  const find=(id:string)=>screen.querySelector<HTMLElement>(id)!;
  const sound=find('#glideSound'),pause=find('#glidePause'),voice=find('#glideVoice');
  screen.insertAdjacentHTML('beforeend','<div class="memoryWords" aria-hidden="true"><span>Your plans.</span><span>Your people.</span><span>Your memories.</span></div>');
  let world:ReturnType<typeof lifeWorld>,elapsed=0;
  const clips=['glideHello','glideMemory','glideDay',...names.map(()=>'glideVisits'),'glideHealth'];
  let dots:Element[]=[];
  let scene=-1,paused=false,muted=!aloud,listen=false,clock=0,prev=performance.now(),until=0;
  let frame=0,token=0,inGallery=false;
  let node:AudioBufferSourceNode|undefined,meter:AnalyserNode|undefined;
  const samples=new Float32Array(256);
  const audio=new Map<string,AudioBuffer>();
  function decode(){
   const ctx=context;
   if(ctx)for(const id of new Set(clips)){
    if(!assets[id]||audio.has(id))continue;
    try{
     const data=Uint8Array.from(atob(assets[id]),c=>c.charCodeAt(0));
     void ctx.decodeAudioData(data.buffer).then(buffer=>{if(!signal.aborted)audio.set(id,buffer)}).catch(()=>{})
    }catch{}
   }
  }
  function silence(){
   token++;
   if(node){try{node.stop();node.disconnect()}catch{}}
   meter?.disconnect();meter=node=undefined;fig.output(0)
  }
  function controls(){
   pause.innerHTML=icon(paused?'play':'pause',17);pause.setAttribute('aria-label',paused?'Resume tour':'Pause tour');
   sound.innerHTML=icon('sound',17)+(muted&&replay?'<span>Hear tour</span>':'');sound.classList.toggle('isQuiet',muted);sound.setAttribute('aria-label',muted?'Hear tour':'Mute tour');
   voice.setAttribute('aria-pressed',String(listen));
   voice.querySelector('span')!.textContent=listen?'Mic starts after the question':'Answer by voice after tour';
   screen.classList.toggle('glPaused',paused)
  }
  function speak(){
   silence();
   if(muted||paused||scene<0)return;
   const a=audio.get(clips[scene]),ctx=context;
   if(!a||!ctx||ctx.state==='closed'){muted=true;controls();return}
   if(ctx.state!=='running'){
    const pending=token;
    let retry=true;
    void ctx.resume().then(()=>{if(retry&&pending===token&&!signal.aborted&&ctx.state==='running')speak()}).catch(()=>{});
    setTimeout(()=>{retry=false;if(pending===token&&!signal.aborted&&!paused&&ctx.state!=='running'){muted=true;controls()}},350);
    return
   }
   const current=token;
   node=ctx.createBufferSource();node.buffer=a;
   meter=ctx.createAnalyser();meter.fftSize=256;
   node.connect(meter);meter.connect(ctx.destination);
   node.onended=()=>{if(current===token)silence()};
   // Each reflection has a timed slot in the single recorded
   // guide. Seeking never spills the next sentence into this stop.
   const collection=clips[scene]==='glideVisits',length=collection?visitSeconds:a.duration;
   // Rejoining a stop starts its narration and its example together.
   if(collection){if(clock>100)visit.begin(scene-3);clock=0;until=length*1000}
   else until=Math.max(until,clock+length*1000+500);
   node.start(0,collection?(scene-3)*visitSeconds:0,length);
   fig.speak(length,collection?visit.speech(scene-3):find('p').textContent||'')
  }
  function leaveGallery(){
   if(inGallery&&brief.active())brief.end(false);
   brief.restoreTour()
  }
  function finish(continueTour=true,skip=false){
   if(signal.aborted)return;
   controller.abort();active=undefined;cancelAnimationFrame(frame);
   silence();release();leaveGallery();
   quietPortrait(false);fig.pause(false);world?.dispose();screen.remove();delete phone.dataset.glide;
   fig.react('idle');
   if(continueTour&&valid()&&!document.hidden){
    if(!replay||(!skip&&listen))land(automatic,!skip&&!muted,!skip&&listen);
    else document.getElementById('dcSpeak')?.focus({preventScroll:true})
   }
  }
  dispose=()=>finish(false);
  let intro=false;
  const prevStop=find('#glidePrev'),nextStop=find('#glideNext'),openStop=find('#glideOpen');
  const caption=find('.glNarration p');
  const visit=pillarVisit(screen,caption,fig,()=>openStop.click());
  // Keep the original woven figure on screen when WebGL is unavailable.
  const still=document.createElement('div');still.className='glStill';still.hidden=true;screen.append(still);
  const silk=document.getElementById('silk')!;
  let marker:Comment|undefined;
  function quietPortrait(on:boolean){
   if(on&&!marker){
    marker=document.createComment('portrait');silk.before(marker);still.append(silk);still.hidden=false
   }else if(!on&&marker){
    marker.replaceWith(silk);marker=undefined;still.hidden=true
   }
  }
  function view(n:number){
   if(n>=route.length){finish();return}
   if(n<0||signal.aborted)return;
   const name=route[n],pillar=n-3;
   scene=n;clock=0;until=duration[name]||visitSeconds*1000;
   if(name==='day'){
    const info=day();
    find('.glDay span').textContent=info.label;
    find('.glDay strong').textContent=info.detail
   }
   const visiting=pillar>=0&&pillar<12;
   if(visiting&&!inGallery){
    inGallery=brief.tourGallery();
    if(!inGallery){finish();return}
   }else if(!visiting&&inGallery){leaveGallery();inGallery=false}
   phone.dataset.glide=name;
   screen.classList.toggle('visiting',visiting);
   openStop.hidden=!visiting;
   prevStop.toggleAttribute('disabled',n===0);
   nextStop.setAttribute('aria-label',n===route.length-1?'Finish tour':'Next stop');
   const number=find('.glNumber');number.hidden=!visiting;
   if(visiting){
    number.textContent=String(pillar+1).padStart(2,'0')+' / '+names.length;
    openStop.textContent='Open '+names[pillar]
   }
   const line=caption;
   visit.begin(visiting?pillar:-1);
   if(!visiting){line.textContent=lines[name];quietPortrait(false)}
   dots.forEach((dot,i)=>{
    dot.classList.toggle('glSeen',i<=n);
    dot.toggleAttribute('hidden',visiting&&(i<3||i>=3+names.length))
   });
   if(motionAllowed())line.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:480,easing:'ease-out'});
   if(n===0)fig.react('confirm');
   if(name==='day')fig.react('listen');
   if(n===0&&!intro)until+=380;
   else{intro=true;speak()}
  }
  function step(direction:number){
   if(scene+direction<0)return;
   if(paused)setPaused(false);
   prev=performance.now();view(scene+direction)
  }
  prevStop.onclick=()=>step(-1);
  nextStop.onclick=()=>step(1);
  openStop.onclick=()=>{
   if(!inGallery||!valid())return;
   const n=scene-3;
   finish(false);
   brief.present('Open gallery',[],false,n)
  };
  function tick(now:number){
   if(signal.aborted)return;
   if(!valid()||!dialog.hidden){finish(false);return}
   if(!paused){
    const dt=Math.max(0,Math.min(600,now-prev));clock+=dt;elapsed+=dt;
    if(!intro&&clock>380){intro=true;speak()}
    const phase=Math.min(1,clock/until);
    if(inGallery){
     const motion=motionAllowed();
     brief.tourFrame(scene-3,phase);
     visit.frame(phase,motion);
     if(!world)quietPortrait(phase>.18&&phase<.98)
    }
    if(world){
     try{
      if(world.lost()||!motionAllowed())throw Error('Use the quiet tour');
      world.draw(scene,phase,elapsed/1000,inGallery?visit.guide():undefined)
     }catch{world.dispose();world=undefined}
    }
    if(meter){
     meter.getFloatTimeDomainData(samples);let sum=0;
     for(const v of samples)sum+=v*v;
     fig.output(Math.min(1,Math.sqrt(sum/samples.length)*5.8))
    }
    if(clock>=until)view(scene+1)
   }
   prev=now;
   if(!signal.aborted)frame=requestAnimationFrame(tick)
  }
  function setPaused(value:boolean){
   paused=value;fig.pause(value);
   if(paused){void context?.suspend().catch(()=>{});fig.output(0)}
   else{void context?.resume().catch(()=>{});prev=performance.now()}
   controls()
  }
  pause.onclick=()=>setPaused(!paused);
  sound.onclick=async()=>{
   muted=!muted;controls();
   if(muted){silence();return}
   if(!context){prepare();clearTimeout(preflight);decode()}
   if(paused)setPaused(false);
   const n=scene;
   try{await context?.resume()}catch{}
   setTimeout(()=>{if(!signal.aborted&&scene===n&&!muted)speak()},250)
  };
  voice.hidden=!voiceAvailable();
  voice.onclick=()=>{listen=!listen;controls()};
  find('#glideSkip').onclick=()=>finish(true,true);
  document.addEventListener('keydown',e=>{
   e.stopImmediatePropagation();
   if(e.key==='Escape'){e.preventDefault();finish(true,true)}
   if(e.key===' '&&e.target===screen){e.preventDefault();setPaused(!paused)}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);return}
   if(e.key==='Tab'){
    e.preventDefault();
    const buttons=Array.from(screen.querySelectorAll('button:not([hidden],[disabled])')).filter(b=>b.getClientRects().length);
    const k=buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(k+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
   }
  },{signal,capture:true});
  document.addEventListener('focusin',ev=>{if(!screen.contains(ev.target as Node))screen.focus({preventScroll:true})},{signal,capture:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){listen=false;setPaused(true)}},{signal});
  // Pausing freezes narration, not the viewport. Refit the original figure
  // if the phone rotates or the user resizes a paused walkthrough.
  const refit=new ResizeObserver(()=>{
   if(!paused||signal.aborted||!inGallery)return;
   const pose=visit.guide();
   if(world)world.draw(scene,Math.min(1,clock/until),elapsed/1000,pose,true)
  });
  refit.observe(screen);
  signal.addEventListener('abort',()=>refit.disconnect(),{once:true});
  window.addEventListener('pagehide',dispose,{signal});
  phone.append(screen);controls();screen.focus({preventScroll:true});
  if(motionAllowed()){
   try{world=lifeWorld(screen)}catch{world=undefined}
  }
  find('.glProgress').innerHTML='<i></i>'.repeat(route.length);dots=Array.from(screen.querySelectorAll('.glProgress i'));
  decode();prev=performance.now();view(0);frame=requestAnimationFrame(tick)
 }
 return {start,prepare,active:()=>!!active,stop:()=>{dispose();release()}}
}
