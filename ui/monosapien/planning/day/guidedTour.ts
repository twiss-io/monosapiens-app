import {guideVoice,hasGuideVoice,type GuidePlayer} from './guideVoice';
import {pillarVisit,visitSeconds} from './pillarVisit';
import {icon,names} from './craft';
import {galleryWalk,lifeWorld} from './lifeWorld';
import {motionAllowed} from './visualMotion';
import styles from './guidedTour.css?inline';

import {firstStory} from './firstStory';
import {showGrowthDemo} from './growthDemo';
import {growthStory,growthLine} from './growthStory';
import {openTourVoice} from './tourVoice';

// The guide leads until the visitor types, speaks, pauses or opens a live panel.
export function guidedTour({phone,host,fig,brief,dialog,tryTime,land,valid,connect,respond,first,year}){
 const style=document.createElement('style');style.textContent=styles;document.head.append(style);
 const route=['hello','memory','day','growth',...names.map(n=>n.toLowerCase()),'return'];
 const galleryStart=route.indexOf('growth')+1;
 const lines:Record<string,string>={hello:'Come with me.',memory:'Say you promised Maya a proposal by Friday.',day:'Now, watch your calendar. There’s a gap at ten.',return:'Now let’s make this yours. You can start with one sentence.'};
 const duration:Record<string,number>={hello:6250,memory:8620,day:8590,growth:25400,return:4950};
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
 function start(automatic:boolean,aloud:boolean,replay=false,begin=0){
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
   '<div class="glNarration"><p role="status" aria-live="polite"></p><div class="glProgress" aria-hidden="true">'+
   '</div><div class="glRoute"><button id="glidePrev" aria-label="Previous stop">'+icon('left',17)+'</button><button id="glideOpen" hidden></button><button id="glideNext" aria-label="Next stop">'+icon('chev',17)+'</button></div></div>'+
   '<div class="glAsk"><span class="glWelcome"></span><h2 id="glQuestion"></h2><div class="glInput"></div>'+
   '<div class="glChoices"><button id="glExplore"></button><button id="glCareer"></button>'+
   '<button id="glGrowth" aria-haspopup="dialog" hidden>Try a sample</button></div></div>';
  const find=(id:string)=>screen.querySelector<HTMLElement>(id)!;
  const sound=find('#glideSound'),pause=find('#glidePause');
  const demo=find('#glGrowth'),skipButton=find('#glideSkip');
  let demoOpen=false;
  let world:ReturnType<typeof lifeWorld>,elapsed=0;
  const clips=['glideInvite','glideMemory','glideDay','glideGrowth',...names.map(()=>'glideVisits'),'glideHealth'];
  let dots:Element[]=[];
  let scene=-1,paused=false,muted=!aloud,clock=0,prev=performance.now(),until=0;
  let frame=0,token=0,inGallery=false;
  let node:AudioBufferSourceNode|undefined,meter:AnalyserNode|undefined;
  const samples=new Float32Array(256);
  const audio=new Map<string,AudioBuffer>();
  const decoding=new Map<string,Promise<void>>();
  function decode(){
   const ctx=context;
   if(ctx)for(const id of new Set(clips)){
    if(!assets[id]||audio.has(id)||decoding.has(id))continue;
    try{
     const data=Uint8Array.from(atob(assets[id]),c=>c.charCodeAt(0));
     decoding.set(id,ctx.decodeAudioData(data.buffer).then(buffer=>{if(!signal.aborted)audio.set(id,buffer)})
      .catch(()=>{}).finally(()=>decoding.delete(id)))
    }catch{}
   }
  }
  let speaker:GuidePlayer|undefined;
  function silence(){
   token++;
   speaker?.cancel();speaker=undefined;
   if(node){try{node.stop();node.disconnect()}catch{}}
   meter?.disconnect();meter=node=undefined;fig.output(0)
  }
  function controls(){
   pause.innerHTML=icon(paused?'play':'pause',17);pause.setAttribute('aria-label',paused?'Resume tour':'Pause tour');
   sound.innerHTML=icon('sound',17)+'<span>'+(muted?'Hear tour':'Voice')+'</span>';sound.classList.toggle('isQuiet',muted);sound.setAttribute('aria-label',muted?'Hear tour':'Choose voice or mute tour');
   sound.title='Preview, choose or mute the tour voice';sound.setAttribute('aria-haspopup','dialog');
   pause.hidden=screen.dataset.interview==='pillar';
   sound.hidden=screen.dataset.interview==='pillar';
   screen.classList.toggle('glPaused',paused)
  }
  function speak(recorded=false){
   silence();
   if(muted||paused||scene<0||screen.dataset.interview==='pillar'||document.activeElement?.matches('.glInput input')||screen.querySelector('.glInput form:not([data-phase=idle])'))return;
   if(!recorded&&hasGuideVoice()){
    const spoken=scene===0?'Come with me. I’ll show you what I can do with just one sentence.':
     scene===1?lines.memory+' I’ll pick out the person, the task, and the deadline.':
     scene===2?lines.day+' Forty-five minutes to write. You decide if it goes in.':
     scene===3?(growth.personal()?caption.textContent!:growthLine):
     scene===route.length-1?lines.return:visit.speech(scene-galleryStart);
    const id=token;
    speaker=guideVoice(spoken,{
     start:()=>{if(id===token)fig.speak(until/1000,spoken)},
     boundary:()=>{if(id===token)fig.output(.38)},
     end:()=>{if(id===token){speaker=undefined;fig.output(0)}},
     failed:()=>{if(id===token){speaker=undefined;speak(true)}}
    });
    if(speaker){
     if(inGallery&&clock>100)visit.begin(scene-galleryStart);
     if(scene!==3||!growth.personal())clock=scene===0?380:0;
     return
    }
   }
   // The interactive example can contain the visitor's own words. Never
   // send those to a narrator or read an unrelated gallery recording.
   if(scene===3&&growth.personal())return;
   const a=audio.get(clips[scene]),ctx=context;
   const waiting=decoding.get(clips[scene]);
   if(!a&&waiting){
    const pending=token;
    void waiting.then(()=>{if(pending===token&&!signal.aborted&&!document.hidden)speak()});
    return
   }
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
   if(collection&&clock>100)visit.begin(scene-galleryStart);
   // Keep cues in sync when a visitor enables sound partway through a stop.
   clock=scene===0?380:0;
   until=collection?length*1000:Math.max(duration[route[scene]],clock+length*1000+300);
   node.start(0,collection?(scene-galleryStart)*visitSeconds:0,length);
   fig.speak(length,collection?visit.speech(scene-galleryStart):find('p').textContent||'')
  }
  function leaveGallery(){
   if(inGallery&&brief.active())brief.end(false);
   brief.restoreTour()
  }
  function finish(continueTour=true,skip=false){
   if(signal.aborted)return;
   controller.abort();active=undefined;cancelAnimationFrame(frame);
   if(demoOpen)document.querySelector<HTMLDialogElement>('#growthDemo[open]')?.close();
   silence();release();leaveGallery();
   quietPortrait(false);fig.pause(false);world?.dispose();screen.remove();delete phone.dataset.glide;
   fig.react('idle');
   if(continueTour&&valid()&&!document.hidden){
    if(!replay)land(automatic,!skip&&!muted,false);
    else document.getElementById('dcSpeak')?.focus({preventScroll:true})
   }
  }
  dispose=()=>finish(false);
  let intro=false;
  const prevStop=find('#glidePrev'),nextStop=find('#glideNext'),openStop=find('#glideOpen');
  const caption=find('.glNarration p');
  const story=firstStory(screen,caption);
  const growth=growthStory(screen,caption);
  const visit=pillarVisit(screen,caption,fig,()=>{if(!screen.dataset.interview)openStop.click()});
  const ask=find('.glAsk'),career=find('#glCareer'),explore=find('#glExplore');
  // The engravings share Overview’s artwork. They are scenery here, so
  // there aren't twelve extra controls or a second set of live renderers.
  const orbit=document.createElement('div');
  orbit.className='glOrbit';orbit.setAttribute('aria-hidden','true');
  const marks=names.map((_,i)=>{
   const art=new Image();art.alt='';art.src=assets.signatures[i];orbit.append(art);
   return art
  });
  screen.append(orbit);
  function turn(seconds:number){
   const theta=.24+(motionAllowed()?seconds*2*Math.PI/118:0);
   marks.forEach((mark,i)=>{
    const a=(i-3)*2*Math.PI/marks.length+theta;
    const y=Math.sin(a);
    mark.style.left=(50+50*Math.cos(a))+'%';
    mark.style.top=(50+50*y)+'%';
    mark.style.opacity=String(.79+.17*y)
   })
  }
  const composer=find('.glInput');
  const engaging=()=>input===document.activeElement||!!input.value.trim()||!!composer.querySelector('form:not([data-phase=idle])');
  const currentPillar=()=>inGallery?scene-galleryStart:scene===1?8:scene===2?3:-1;
  const questions=['What would you like to make time for in your practice?','What kind of person do you want to become?',
   'What would you like to change about your health?','What deserves more of your time?',
   'Who would you like to stay closer to?','What would you love to learn?',
   'What would you like to make happen at work?','What do you want to be known for?',
   'What would you like to finish?','What are you saving for?','What would make your day feel better?',
   'What do you want to pass on?'];
  const entry=connect(find('.glInput'),(text,spoken)=>{
   if(!valid()||signal.aborted)return;
   if(/^(?:please )?(?:show me (?:around|(?:all )?(?:12|twelve)(?: pillars)?)|(?:start|continue|resume)(?: the)?(?: tour)?|(?:tour|explore|visit)(?: all)?(?: the)? (?:(?:12|twelve) )?pillars|(?:enter|open|show me)(?: the)? gallery|take (?:me on )?(?:the )?tour)[.! ]*$/i.test(text)){explore.click();return}
   const index=currentPillar();
   if(scene===3){
    silence();growth.answer(text,spoken);fig.react('confirm');
    input.placeholder='Try another example…';
    nextStop.innerHTML='Continue tour'+icon('chev',15);
    if(spoken&&!muted)speak();
    return
   }
   finish(false);respond(text,spoken,index,scene+1,replay,!muted)
  },()=>{intro=true;silence();if(paused)setPaused(false)});
  const input=find('.glInput input') as HTMLInputElement;
  function interview(on:boolean){
   (find('.glInput input') as HTMLInputElement).value='';entry.cancel();
   if(on){
    silence();
    const index=currentPillar();
    screen.dataset.interview=index>=0?'pillar':'intro';
    const name=first();
    find('.glWelcome').textContent=index>=0?names[index]:name?'Come with me, '+name+'.':'Come with me.';
    find('#glQuestion').textContent=index>=0?questions[index]:'Let me show you what one sentence can do.';
    input.placeholder=scene===2?'Block 45 minutes for…':index>=0?'Ask about your '+names[index]+'…':'Or tell me what’s on your mind…';
    career.textContent='Plan my career';career.hidden=index!==6;
    demo.hidden=index!==5;
    if(index<0){
     pause.after(explore);
     explore.setAttribute('aria-label','Next stop');
     explore.innerHTML=icon('chev',17)
    }else{
     career.before(explore);
     explore.removeAttribute('aria-label');
     explore.innerHTML='Continue tour'+icon('chev',14)
    }
    if(index>=0){clock=until*.8;fig.react('listen')}
   }else{
    delete screen.dataset.interview;
    career.before(explore);
    demo.hidden=true
   }
   ask.hidden=!on;controls()
  }
  career.onclick=()=>{if(valid()){finish(false);respond('Plan my career for '+year(),false,-1,scene+1,replay,!muted)}};
  explore.onclick=()=>{if(!signal.aborted)step(1)};
  const tryIt=document.createElement('button');tryIt.id='glTry';tryIt.textContent='Try this';openStop.after(tryIt);
  tryIt.onclick=()=>{if(currentPillar()<0)return;if(paused)setPaused(false);interview(true);find('.glInput input').focus({preventScroll:true})};
  signal.addEventListener('abort',()=>entry.stop(),{once:true});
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
   const name=route[n],pillar=n-galleryStart;
   scene=n;clock=0;until=duration[name]||visitSeconds*1000;
   const showing=n===1||n===2;
   screen.classList.toggle('inStory',showing);
   screen.classList.toggle('growing',n===3);
   screen.classList.remove('walkIn');
   growth.begin(n===3);
   if(n===3)find('.glRoute').before(composer);
   else find('.glChoices').before(composer);
   nextStop.innerHTML=n===3?'Continue tour'+icon('chev',15):icon('chev',17);
   story.draw(n,0,motionAllowed());
   const visiting=pillar>=0&&pillar<12;
   if(visiting&&!inGallery){
    inGallery=brief.tourGallery();
    if(!inGallery){finish();return}
   }else if(!visiting&&inGallery){leaveGallery();inGallery=false}
   phone.dataset.glide=name;
   screen.classList.toggle('visiting',visiting);
   orbit.hidden=n!==0;
   if(n===0)turn(elapsed/1000);
   skipButton.innerHTML=n===0?'Skip tour':'End tour '+icon('next',14);
   interview(n===0);
   if(n===3)input.placeholder='Try saying what you did…';
   openStop.hidden=tryIt.hidden=!visiting&&!showing;
   if(showing)openStop.textContent=n===1?'Open my work':'Find 45 min';
   tryIt.textContent=showing?'Your turn':'Try this';
   prevStop.toggleAttribute('disabled',n===0);
   nextStop.setAttribute('aria-label',n===3?'Continue tour':n===route.length-1?'Finish tour':'Next stop');
   const number=find('.glNumber');number.hidden=!visiting;
   if(visiting){
    number.textContent=String(pillar+1).padStart(2,'0')+' / '+names.length;
    openStop.textContent='Open '+names[pillar]
   }
   const line=caption;
   visit.begin(visiting?pillar:-1);
   if(!visiting){if(n!==3)line.textContent=lines[name];quietPortrait(!world)}
   dots.forEach((dot,i)=>{
    dot.classList.toggle('glSeen',i<=n);
    dot.toggleAttribute('hidden',visiting&&(i<galleryStart||i>=galleryStart+names.length))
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
   const n=currentPillar();
   if(n<0||!valid())return;
   finish(false);
   if(scene===2){tryTime(scene+1,replay,!muted);return}
   respond('Open '+names[n],false,inGallery?n:-1,scene+1,replay,!muted)
  };
  function frameWorld(phase:number,walk:number,refit=false){
   if(!world)return;
   const camera=scene>=galleryStart?scene-1:scene===3?2:scene;
   const progress=scene===3 ? .43+.57*walk : scene===2 ? phase*.43 : phase;
   try{
    if(world.lost()||!motionAllowed())throw Error('Use the quiet tour');
    world.draw(camera,progress,elapsed/1000,inGallery?visit.guide():undefined,refit)
   }catch{world.dispose();world=undefined;aisle.mount();quietPortrait(true)}
  }
  function tick(now:number){
   if(signal.aborted)return;
   if(!valid()||!dialog.hidden){finish(false);return}
   if(!paused){
    const dt=Math.max(0,Math.min(600,now-prev));
    const waiting=scene===0&&engaging()||scene===3&&(engaging()||growth.personal());
    if(!waiting&&(!screen.dataset.interview||scene===0))clock+=dt;
    elapsed+=dt;
    if(!intro&&clock>380){intro=true;if(!document.hidden)speak()}
    const phase=Math.min(1,clock/until);
    if(scene===0){
     screen.style.setProperty('--intro',String(phase));
     if(motionAllowed())turn(elapsed/1000)
    }
    if(scene===1||scene===2)story.draw(scene,phase,motionAllowed());
    const crossing=scene===3&&!waiting&&phase>=.89;
    if(scene===3){
     growth.draw(clock);
     screen.classList.toggle('walkIn',crossing);
     if(crossing)caption.textContent='Let’s explore your twelve pillars.'
    }
    if(inGallery){
     const motion=motionAllowed();
     brief.tourFrame(scene-galleryStart,phase);
     visit.frame(phase,motion);
     if(!world)quietPortrait(phase>.18&&phase<.98)
    }
    const walk=crossing?(phase-.89)/.11:0;
    aisle.draw(crossing?1:0,walk,elapsed/1000,motionAllowed());
    frameWorld(phase,walk);
    if(meter){
     meter.getFloatTimeDomainData(samples);let sum=0;
     for(const v of samples)sum+=v*v;
     fig.output(Math.min(1,Math.sqrt(sum/samples.length)*5.8))
    }
    if(!speaker&&!waiting&&(!screen.dataset.interview||scene===0)&&clock>=until)view(scene+1)
   }
   prev=now;
   if(!signal.aborted)frame=requestAnimationFrame(tick)
  }
  let restartVoice=false;
  function setPaused(value:boolean){
   paused=value;fig.pause(value);
   if(paused){speaker?.pause();void context?.suspend().catch(()=>{});fig.output(0)}
   else{
    speaker?.resume();void context?.resume().catch(()=>{});prev=performance.now();
    if(restartVoice){restartVoice=false;if(!muted&&!engaging())speak()}
   }
   controls()
  }
  pause.onclick=()=>setPaused(!paused);
  sound.onclick=()=>{
   if(demoOpen||signal.aborted||composer.querySelector('form:not([data-phase=idle])'))return;
   const playing=!paused;
   demoOpen=true;silence();setPaused(true);
   openTourVoice({muted,signal,onDone:(next,changed)=>{
    demoOpen=false;
    const enabling=muted&&!next;
    muted=next;controls();
    if(signal.aborted)return;
    if(!muted&&!context){prepare();clearTimeout(preflight);decode()}
    restartVoice=!muted;intro=true;
    if(!document.hidden&&(playing||changed||enabling))setPaused(false)
   }})
  };
  skipButton.onclick=()=>finish(true,true);
  // The sample borrows the screen, never the user's records. Keep the
  // narration and the gallery clock together, including a pre-existing pause.
  demo.onclick=()=>{
   if(signal.aborted||demoOpen||demo.hidden||ask.querySelector('form:not([data-phase=idle])'))return;
   const playing=!paused;
   demoOpen=true;
   if(playing)setPaused(true);
   const back=()=>{
    if(!demoOpen)return;
    demoOpen=false;
    if(signal.aborted)return;
    demo.focus({preventScroll:true});
    if(playing&&!document.hidden)setPaused(false)
   };
   try{showGrowthDemo(back)}catch(error){back();throw error}
  };
  document.addEventListener('keydown',e=>{
   if(demoOpen)return;
   e.stopImmediatePropagation();
   if(e.key==='Escape'){e.preventDefault();finish(true,true)}
   if(e.key!=='Tab'&&(screen.dataset.interview==='pillar'||e.target instanceof HTMLInputElement))return;
   if(e.key===' '&&e.target===screen){e.preventDefault();setPaused(!paused)}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1);return}
   if(e.key==='Tab'){
    e.preventDefault();
    const buttons=Array.from(screen.querySelectorAll<HTMLElement>('input,button:not([hidden],[disabled])')).filter(b=>b.getClientRects().length);
    const k=buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(k+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
   }
  },{signal,capture:true});
  document.addEventListener('focusin',ev=>{if(!demoOpen&&!screen.contains(ev.target as Node))screen.focus({preventScroll:true})},{signal,capture:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(screen.dataset.interview==='pillar')silence();else setPaused(true)}},{signal});
  // Pausing freezes narration, not the viewport. Refit the original figure
  // if the phone rotates or the user resizes a paused walkthrough.
  const refit=new ResizeObserver(()=>{
   if(!paused||signal.aborted||!world)return;
   const phase=Math.min(1,clock/until);
   frameWorld(phase,screen.classList.contains('walkIn')?(phase-.89)/.11:0,true)
  });
  refit.observe(screen);
  signal.addEventListener('abort',()=>refit.disconnect(),{once:true});
  window.addEventListener('pagehide',dispose,{signal});
  phone.append(screen);controls();screen.focus({preventScroll:true});
  if(motionAllowed()){
   try{world=lifeWorld(screen)}catch{world=undefined}
  }
  const aisle=galleryWalk(screen,names);
  find('.glProgress').innerHTML='<i></i>'.repeat(route.length);dots=Array.from(screen.querySelectorAll('.glProgress i'));
  decode();prev=performance.now();view(begin);frame=requestAnimationFrame(tick)
 }
 return {start,prepare,active:()=>!!active,stop:()=>{dispose();release()}}
}
