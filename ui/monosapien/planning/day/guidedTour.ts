import {icon} from './craft';
import {lifeWorld} from './lifeWorld';
import {motionAllowed} from './visualMotion';
import styles from './guidedTour.css?inline';

// Use the signed-in overview and its gallery. This tour has no write, chat
// or computer-use API. Voice can start only at handoff after an explicit opt-in.
export function guidedTour({phone,host,fig,brief,dialog,close,day,land,valid,voiceAvailable}){
 const style=document.createElement('style');style.textContent=styles;document.head.append(style);
 const simple=['hello','day','pillars','health'],journey=['hello','memory','day','pillars','walk','health'];
 const lines={hello:'Let me show you around.',memory:'It all has a place here.',day:'I’ll start with your day.',pillars:'Twelve pillars. Let’s look at Health.',walk:'“I’d love to walk more.”',health:'Tell me a goal. I’ll help you find time for it.'};
 const duration={hello:3950,memory:5670,day:4420,pillars:4690,walk:4860,health:4750};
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
 function start(automatic:boolean,aloud:boolean){
  if(active)return;
  if(!valid()||document.hidden){release();return}
  if(aloud)prepare();else release();
  clearTimeout(preflight);
  const controller=active=new AbortController(),{signal}=controller;
  const screen=document.createElement('section');
  screen.id='glide';screen.role='dialog';screen.tabIndex=-1;
  screen.setAttribute('aria-modal','true');screen.setAttribute('aria-label','Guided tour');
  screen.innerHTML='<div class="glTools">'+
   '<button id="glideSound" aria-label="Mute tour"></button><button id="glidePause" aria-label="Pause tour"></button>'+
   '<button id="glideSkip">Skip intro '+icon('next',14)+'</button></div>'+
   '<div class="glDay" aria-hidden="true"><div></div><span></span><strong></strong></div>'+
   '<div class="glNarration"><p role="status" aria-live="polite"></p><div class="glProgress" aria-hidden="true">'+
   '<i></i>'.repeat(4)+'</div></div>'+
   '<button id="glideVoice" aria-pressed="false">'+icon('mic',16)+'<span>Answer by voice after tour</span></button>';
  const find=(id:string)=>screen.querySelector<HTMLElement>(id)!;
  const sound=find('#glideSound'),pause=find('#glidePause'),voice=find('#glideVoice');
  screen.insertAdjacentHTML('beforeend','<div class="memoryWords" aria-hidden="true"><span>Your plans.</span><span>Your people.</span><span>Your memories.</span></div>');
  let world:ReturnType<typeof lifeWorld>,elapsed=0;
  let route=simple,clips:string[]=[],dots:Element[]=[];
  let scene=-1,paused=false,muted=!aloud,listen=false,clock=0,prev=performance.now(),until=0;
  let frame=0,token=0,moved=false,opened=false;
  let node:AudioBufferSourceNode|undefined,meter:AnalyserNode|undefined;
  const samples=new Float32Array(256);
  const audio=new Map<string,AudioBuffer>();
  function decode(){
   const ctx=context;
   if(ctx)for(const id of clips){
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
   sound.innerHTML=icon('sound',17);sound.classList.toggle('isQuiet',muted);sound.setAttribute('aria-label',muted?'Hear tour':'Mute tour');
   voice.setAttribute('aria-pressed',String(listen));
   voice.querySelector('span')!.textContent=listen?'Mic starts after the question':'Answer by voice after tour';
   screen.classList.toggle('glPaused',paused)
  }
  function speak(){
   silence();
   if(muted||paused||scene<0)return;
   const a=audio.get(clips[scene]),ctx=context;
   if(!a||!ctx||ctx.state!=='running'){muted=true;controls();return}
   const current=token;
   node=ctx.createBufferSource();node.buffer=a;
   meter=ctx.createAnalyser();meter.fftSize=256;
   node.connect(meter);meter.connect(ctx.destination);
   node.onended=()=>{if(current===token)silence()};
   until=Math.max(until,clock+a.duration*1000+500);
   node.start();fig.speak(a.duration,find('p').textContent||'')
  }
  function leaveGallery(){
   if(brief.inPanel()&&dialog.querySelector('.brDetailSheet[data-pillar="2"]'))close();
   else if(brief.active())brief.end(false);
   brief.restoreTour()
  }
  function finish(continueTour=true,skip=false){
   if(signal.aborted)return;
   controller.abort();active=undefined;cancelAnimationFrame(frame);
   silence();release();leaveGallery();
   world?.dispose();screen.remove();delete phone.dataset.glide;
   fig.react('idle');
   if(continueTour&&valid()&&!document.hidden)land(automatic,!skip&&!muted,!skip&&listen)
  }
  dispose=()=>finish(false);
  function view(n:number){
   if(n>=route.length){finish();return}
   const name=route[n];
   scene=n;clock=0;until=duration[name];
   if(name==='day'){
    const info=day();
    find('.glDay span').textContent=info.label;
    find('.glDay strong').textContent=info.detail
   }
   if(name==='pillars'&&!brief.tourGallery()){finish();return}
   if(name==='health'){
    opened=brief.tourHealth();
    if(!opened){finish();return}
   }
   phone.dataset.glide=name;
   const line=find('p');
   line.textContent=lines[name];
   dots.forEach((dot,i)=>dot.classList.toggle('glSeen',i<=n));
   if(motionAllowed())line.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:650,easing:'ease-out'});
   if(n===0)fig.react('confirm');
   if(name==='day')fig.react('listen');
   if(n===0)until+=380;
   else speak()
  }
  let intro=false;
  function tick(now:number){
   if(signal.aborted)return;
   if(!valid()||(!dialog.hidden&&(!opened||!dialog.querySelector('.brDetailSheet[data-pillar="2"]')))){finish(false);return}
   if(!paused){
    // The first RAF stamp may predate WebGL setup, especially on cold Macs.
    const dt=Math.max(0,Math.min(600,now-prev));clock+=dt;elapsed+=dt;
    if(!intro&&clock>380){intro=true;speak()}
    if(route[scene]==='pillars'&&!moved&&clock>1850)moved=brief.tourFocus();
    if(world){
     try{
      if(world.lost()||!motionAllowed())throw Error('Use the quiet tour');
      world.draw(scene,Math.min(1,clock/until),elapsed/1000)
     }catch{
      world.dispose();world=undefined
     }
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
   paused=value;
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
   if(e.key==='Tab'){
    e.preventDefault();
    const buttons=Array.from(screen.querySelectorAll('button:not([hidden])'));
    const k=buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(k+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
   }
  },{signal,capture:true});
  document.addEventListener('focusin',ev=>{if(!screen.contains(ev.target as Node))screen.focus({preventScroll:true})},{signal,capture:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){listen=false;setPaused(true)}},{signal});
  window.addEventListener('pagehide',dispose,{signal});
  phone.append(screen);controls();screen.focus({preventScroll:true});
  if(motionAllowed()){
   try{world=lifeWorld(screen)}catch{world=undefined}
  }
  route=world?journey:simple;
  clips=route.map(s=>'glide'+s[0].toUpperCase()+s.slice(1));
  find('.glProgress').innerHTML='<i></i>'.repeat(route.length);dots=Array.from(screen.querySelectorAll('.glProgress i'));
  decode();prev=performance.now();view(0);frame=requestAnimationFrame(tick)
 }
 return {start,prepare,active:()=>!!active,stop:()=>{dispose();release()}}
}
