import {release} from './release';
import {awakening} from './awaken';
import {firstDayGuide} from './arrivalGuide';
import {encounter} from './encounter';
import {makeDictation} from './dictate';
import {motionAllowed} from './visualMotion';
import {pulse,spokenReplies} from './feedback';
import {setupPlan,modelLabels} from './modelPicker';

const seenKey='monosapiens.arrival.v1';
export function firstVisit(){
 try{return localStorage.getItem(seenKey)!=='seen'}catch{return true}
}
type ArrivalOptions={
 fig:{pause:(paused:boolean)=>void;cue:(text:string)=>void;react:(v:'idle'|'listen'|'confirm')=>void;replay:()=>void;output:(n:number)=>void};
 handle:(action:string)=>void;escape:(s:string)=>string;icon:(id:string,w?:number)=>string;
 host:HTMLElement;phone:HTMLElement;mark:string;sample:boolean;
 canDictate:()=>boolean;api:(path:string,method:string,body:Blob)=>Promise<any>;
 plans:()=>boolean;fullName:()=>string;personalize:(before:string,name:string,spoken:boolean)=>Promise<void>;
 devices?:()=>boolean;guided?:()=>boolean;
};
export function arrival({fig,api,canDictate,handle,escape,icon,host,phone,mark,sample,plans,fullName,personalize,devices,guided}:ArrivalOptions){
 const home=host.querySelector<HTMLElement>('.dcCore')!;
 const firstDay=firstDayGuide(host,phone,icon,n=>fig.output(n));
 const wake=awakening(home,n=>{fig.output(n);surface?.feed(n)},v=>fig.pause(v));
 const field=document.getElementById('dcInput') as HTMLTextAreaElement;
 const root=document.createElement('section');
 root.id='firstMeeting';root.setAttribute('aria-labelledby','arrivalTitle');
 const still=()=>!motionAllowed();
 let active=false,started=false,touched=false,first='',before='',name='',speak=true,step=1,busy=false;
 let surface:ReturnType<typeof encounter>|undefined,previous:HTMLElement|null=null;
 let launchTimer=0;
 const interrupted=new AbortController();
 function note(event:Event){
  // Retrying the initial connection isn't a choice to skip the welcome.
  if(event.target instanceof Element&&event.target.closest('[data-act="refresh"]'))return;
  touched=true;interrupted.abort()
 }
 // The sign-in sheet sits outside the workspace. Focusing it and entering a
 // code must not count as choosing an activity instead of the welcome.
 for(const type of ['pointerdown','keydown','focusin','input'])host.addEventListener(type,note,{capture:true,signal:interrupted.signal});
 const at=(s:string)=>root.querySelector<HTMLElement>(s)!;
 const dictation=makeDictation({
  api,level:n=>{fig.output(n);surface?.feed(n)},
  state:(state,sec)=>{
   const mic=at('#arrivalNameMic');if(!mic)return;
   const recording=state!=='idle';
   mic.hidden=recording;at('#arrivalNameVoice').hidden=!recording;
   (at('#arrivalName') as HTMLInputElement).disabled=recording;
   (at('#arrivalSave') as HTMLButtonElement).disabled=recording;
   const plan=at('#arrivalPlan') as HTMLButtonElement;if(plan)plan.disabled=recording;
   (at('#arrivalNameDone') as HTMLButtonElement).disabled=state!=='listening';
   at('#arrivalNameTimer').textContent=state==='opening'?'Starting…':state==='processing'?'Transcribing…':'Listening · '+sec+'s';
   fig.react(recording?'listen':'idle');
   if(state==='opening')at('#arrivalNameCancel').focus({preventScroll:true})
  },
  result:text=>{
   const input=at('#arrivalName') as HTMLInputElement;
   if(!input)return;
   name=text.replace(/[.!?]+$/,'').trim().slice(0,60);
   input.value=name;at('#arrivalError').textContent='Check your name before continuing.';input.focus({preventScroll:true})
  },
  error:text=>{if(at('#arrivalError'))at('#arrivalError').textContent=text}
 },60);
 function stopOrbit(){
  clearTimeout(launchTimer);phone.classList.remove('arrOrbit');
  home.querySelectorAll('.wakeSign').forEach(key=>key.classList.remove('wakeSign'))
 }
 function rememberVisit(){
  if(!sample)try{localStorage.setItem(seenKey,'seen')}catch{}
 }
 function finish(skip=false,remember=true){
  if(!active)return;
  wake.cancel();dictation.cancel();stopOrbit();active=false;busy=false;
  surface?.stop();surface=undefined;
  const stage=document.getElementById('dcStage')!,r=stage.getBoundingClientRect();
  root.remove();root.replaceChildren();
  phone.classList.remove('inArrival');delete phone.dataset.meeting;
  field.placeholder=sample?'Ask about your day…':'Ask Monosapiens…';
  if(remember)rememberVisit();
  else started=false;
  if(skip){
   const target=previous?.isConnected&&previous!==document.body?previous:document.getElementById('dcSpeak');
   target?.focus({preventScroll:true});
   const d=stage.getBoundingClientRect();
   if(!still()&&d.height>0&&step!==2){
    const dx=r.left+r.width/2-d.left-d.width/2,dy=r.top+r.height/2-d.top-d.height/2;
    stage.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+Math.min(1.45,r.height/d.height)+')'},{transform:'none'}],{duration:800,easing:'cubic-bezier(.19,.77,.19,1)'})
   }
  }
  previous=null
 }
 function page(n:number,portrait?:DOMRect){
  const stage=document.getElementById('dcStage')!,visual=document.getElementById('visual')!;
  const from=phone.dataset.meeting&&!still()?portrait||visual.getBoundingClientRect():null;
  for(const animation of stage.getAnimations())animation.cancel();
  dictation.cancel();stopOrbit();step=n;phone.dataset.meeting=String(n);
  at('#arrivalSound').hidden=n!==1||still();
  at('#arrivalForward').hidden=true;
  const h=Number(document.getElementById('clock')?.textContent?.split(':')[0]);
  const hello=!Number.isFinite(h)||h<5?'Hello':h<12?'Good morning':h<18?'Good afternoon':'Good evening';
  const who=first&&first.length<21?escape(first):'';
  const label=who?hello+', <em>'+who+'.</em>':hello+'.';
  const title=(s:string)=>'<h1 id="arrivalTitle" tabindex="-1" class="arrGreeting">'+s+'</h1>';
  const main=(id:string,s:string)=>'<button type="button" id="'+id+'" class="arrBegin">'+s+icon('next',18)+'</button>';
  const detail=at('#arrivalContent');
  at('#arrivalBack').hidden=n===1;
  at('#arrivalSkip').innerHTML=(n===1&&!sample?'Type instead':n===3?'Overview':'Skip')+icon('next',16);
  const steps=guided?.()?[1,2]:[1,2,3];
  at('#arrivalSteps').innerHTML=steps.map(i=>'<i '+(n===i?'class="active"':'')+'></i>').join('');
  at('#arrivalSteps').setAttribute('aria-label','Step '+n+' of '+steps.length);
  if(n===1){
   // The welcome gesture unlocks narration, never the microphone. Offer
   // continuous speech as a separate choice only on a real first visit.
   const canTalk=guided?.()&&!sample&&firstVisit()&&window.isSecureContext&&
    ['https:','http:'].includes(location.protocol)&&typeof navigator.mediaDevices?.getUserMedia==='function'&&
    !!window.AudioContext&&!!window.AudioWorkletNode;
   const talk=canTalk?'<button type="button" id="arrivalVoice" aria-describedby="arrivalFoot">'+icon('mic',18)+'Start by voice</button>':'';
   const foot='<small id="arrivalFoot">'+(canTalk?'Pause to send. Your transcript is saved and may go to your AI provider.':icon('shield',15)+'Microphone off')+'</small>';
   const gesture=matchMedia('(pointer:fine)').matches?'Click':'Touch';
   detail.innerHTML=title('<button type="button" id="arrivalNext" aria-description="Personalise your greeting and replies">'+gesture+' to <em>awaken.</em></button>')+
    '<div id="arrivalCaption" aria-live="polite"></div>'+talk+foot;
   if(!still())wake.prepare(from=>{if(active&&step===1)page(2,from)});
   else detail.innerHTML=title('What needs your <em>attention?</em>')+
    '<p class="arrLead">Bring me a decision, a deadline or a thought you’d like to keep.</p>'+
    (canTalk?'<div class="arrivalRoutes">'+talk+main('arrivalNext','Set up profile')+'</div>':main('arrivalNext','Get started'))+foot
  }else if(n===2){
   detail.innerHTML=title('What should I <em>call you?</em>')+
    '<form id="arrivalProfile"><div class="arrField"><input id="arrivalName" aria-labelledby="arrivalTitle" maxlength="60" required type="text" autocomplete="given-name" placeholder="Your preferred name" enterkeyhint="done" value="'+escape(name)+'">'+
    (canDictate()?'<button id="arrivalNameMic" type="button" aria-label="Dictate your name">'+icon('mic',20)+'</button>':'')+'</div>'+
    '<div id="arrivalNameVoice" hidden><button id="arrivalNameCancel" type="button" aria-label="Cancel dictation">'+icon('close')+'</button><span id="arrivalNameTimer" role="status"></span><button id="arrivalNameDone" type="button" aria-label="Transcribe name">'+icon('tick')+'</button></div>'+
    '<fieldset><legend>Replies on this device</legend>'+
    '<label><input type="radio" name="voice" value="both" '+(speak?'checked':'')+'>'+icon('sound',17)+'Voice & text</label>'+
    '<label><input type="radio" name="voice" value="text" '+(!speak?'checked':'')+'>'+icon('note',17)+'Text only</label></fieldset>'+
    (plans()?setupPlan:'')+
    '<p class="arrPrivacy">'+icon('shield',18)+'<span>'+(!release&&sample?'This is a sample day.':'Your name is saved to your profile.')+(guided?.()?' Chat and relevant saved details may go to your AI provider.':'')+'</span></p>'+
    '<p id="arrivalError" role="alert"></p><button class="arrBegin" id="arrivalSave" type="submit">Continue'+icon('next',18)+'</button></form>';
   const form=at('form') as HTMLFormElement;
   modelLabels();
   form.oninput=()=>{name=(at('#arrivalName') as HTMLInputElement).value;speak=(at('input:checked') as HTMLInputElement).value==='both'};
   form.onsubmit=async e=>{
    e.preventDefault();if(busy||!active||dictation.active())return;
    name=(at('#arrivalName') as HTMLInputElement).value.trim();
    speak=(at('input:checked') as HTMLInputElement).value==='both';
    const error=at('#arrivalError'),save=at('#arrivalSave');error.textContent='';
    if(!name){error.textContent='Enter a name or choose Skip.';return}
    const introduce=guided?.()&&!sample&&firstVisit();
    const voice=speak&&wake.enabled();
    if(introduce&&voice)handle('tour-prepare');
    busy=true;save.textContent='Saving…';
    const lock=(disabled:boolean)=>root.querySelectorAll<HTMLInputElement|HTMLButtonElement>('input,button').forEach(v=>v.disabled=disabled);
    lock(true);
    try{
     await personalize(before,name,speak);
     if(!active||!form.isConnected)return;
     rememberVisit();before=name;first=name.split(/\s+/)[0];pulse('saved');lock(false);
     if(guided?.()){
      busy=false;finish(true);
      document.querySelector<HTMLElement>('#desktop .dayAsk')?.focus({preventScroll:true});
      if(introduce){
       handle(voice?'tour-arrive':'tour-quiet')
      }
     }else page(3)
    }catch(e){firstDay.stop();if(form.isConnected){lock(false);save.innerHTML='Continue'+icon('next',18);error.textContent=e instanceof Error&&e.message||'Couldn’t save. Try again.'}}
    finally{busy=false}
   }
  }else{
   detail.innerHTML=title(label)+'<p class="arrLead arrInvitation"><span class="arrPromise">Your life, in twelve pillars.</span><span class="arrQuestion">'+(release&&!sample?'I’ll guide you, one question at a time.':'What’s on your mind?')+'</span></p>'+
    '<div class="arrSuggestions">'+(release&&!sample?'<button data-act="meet">'+icon('star',17)+'Let’s onboard you</button>':'<button data-act="brief-today">'+icon('rise',17)+'Show my day</button>')+
    (devices?.()?'<button class="arrPair" data-act="devices"><svg width="14" height="19" viewBox="0 0 14 20" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="1" width="11" height="18" rx="3"/><path d="M5 16h4"/></svg>Pair your phone</button>':'<button data-act="brief-gallery">'+icon('star',16)+'Explore pillars</button>')+'</div>';
   field.placeholder='Type a thought…';
   if(!still()){
    phone.classList.add('arrOrbit');
    const keys=home.querySelectorAll<HTMLElement>('#orbit button');
    keys.forEach(key=>key.classList.add('wakeSign'));
    launchTimer=window.setTimeout(stopOrbit,4450)
   }
  }
  // The opening already has its own canvas. Don’t render a second
  // animated scene behind it or restart the hidden sculpture.
  if(n===1&&!still()){surface?.stop();surface=undefined}
  else surface??=encounter(at('#arrCloth') as HTMLCanvasElement,still());
  at('#arrivalAfter').hidden=n!==3;
  if(!still()){
   if(n!==1&&from&&from.height>0){
    const dest=visual.getBoundingClientRect();
    if(dest.height>0){
     // Match the visible portrait, which fits by width on a narrow stage
     // and by height on a wide stage. The stage itself can change aspect.
     const crop=(r:DOMRect)=>Math.min(r.height*.91,r.width*.86);
     const scale=Math.min(3.5,Math.max(.3,crop(from)/crop(dest)));
     const box=stage.getBoundingClientRect();
     const cx=box.left+box.width*.5,cy=box.top+box.height*.5;
     const dx=from.left+from.width*.5-cx-(dest.left+dest.width*.5-cx)*scale;
     const dy=from.top+from.height*.541-cy-(dest.top+dest.height*.541-cy)*scale;
     stage.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')'},{transform:'none'}],{duration:760,easing:'cubic-bezier(.19,.77,.2,1)'})
    }
   }
   detail.animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:n===1?820:520,delay:n===2&&from?245:0,fill:'backwards',easing:'cubic-bezier(.18,.76,.15,1)'});
  }
  if(n===2){
   const field=at('#arrivalName') as HTMLInputElement;
   field.focus({preventScroll:true});
   if(field.value)field.select()
  }else at('#arrivalTitle').focus({preventScroll:true});
  phone.scrollTop=0
 }
 function begin(){
  if(active||host.inert||phone.classList.contains('withCue'))return;
  firstDay.stop();
  previous=document.activeElement as HTMLElement|null;
  active=true;interrupted.abort();before=name=fullName();speak=spokenReplies();
  root.innerHTML='<canvas id="arrCloth" aria-hidden="true"></canvas><header class="arrTop">'+
    '<button id="arrivalBack" type="button" aria-label="Back">'+icon('left',19)+'</button>'+
    '<div class="dcBrand">'+mark+'<span>Monosapiens</span></div>'+
    '<button type="button" id="arrivalSound"></button>'+
    '<button id="arrivalSkip" type="button"></button></header>'+
    '<div id="wakeSeal" aria-hidden="true">'+mark+'</div>'+
    '<button type="button" id="wakeResume" class="arrBegin" hidden>'+icon('play',16)+'Resume</button>'+
    '<div id="arrivalContent"></div><button type="button" id="arrivalForward" hidden>Go to setup '+icon('next',17)+'</button>'+
    '<button id="arrivalAfter" data-act="recall-history">'+icon('time',15)+'Our conversations</button>'+
    '<div id="arrivalSteps" role="img"></div>';
  phone.classList.add('inArrival');home.prepend(root);
  soundLabel();page(1);
  fig.replay()
 }
 function soundLabel(){
  const key=at('#arrivalSound'),label=wake.enabled()?'Mute introduction':'Enable introduction sound';
  key.innerHTML=icon(wake.enabled()?'sound':'quiet',17);key.setAttribute('aria-pressed',String(wake.enabled()));
  key.setAttribute('aria-label',label);key.title=label
 }
 root.addEventListener('click',e=>{
  if(busy||phone.classList.contains('dcRecording'))return;
  const id=(e.target as Element).closest('button')?.id;
  if(id==='arrivalSound'){wake.toggle();soundLabel();return}
  if(id==='arrivalForward'){wake.advance();return}
  if(wake.active()&&id!=='arrivalSkip')return;
  if(id==='arrivalVoice'&&active&&step===1&&guided?.()&&!sample&&!document.hidden&&!host.inert){
   // Stay in the user's activation so browsers can unlock audio. Leave the
   // profile untouched and honour the current device's reply preference.
   finish(true);handle('start-live');return
  }
  if(id==='arrivalNameMic'){at('#arrivalError').textContent='';void dictation.start();return}
  if(id==='arrivalNameCancel'){dictation.cancel();return}
  if(id==='arrivalNameDone'){dictation.finish();return}
  if(id==='arrivalNext'&&step===1){
   try{wake.play(e,()=>{if(active&&step===1)page(2)})}
   catch{wake.cancel();if(active&&step===1)page(2)}
  }
  if(id==='arrivalBack'){pulse('step');page(Math.max(1,step-1))}
  if(id==='arrivalSkip'){
   const type=step===1&&!sample
   finish(true)
   if(type)field.focus({preventScroll:true})
  }
 });
 document.addEventListener('keydown',e=>{
  if(!active||host.inert||busy||phone.classList.contains('dcRecording')||e.defaultPrevented||e.isComposing||document.querySelector('#modelPicker[open]'))return;
  // A keyboard user can begin a real thought even while the opening is playing.
  // Let the browser deliver the original keystroke to the overview composer.
  if(step===1&&!sample&&!document.hidden&&!field.disabled&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&
    e.key.length===1&&e.key!==' '&&!document.querySelector('dialog[open]')&&
    !(e.target as Element)?.closest?.('input,textarea,select,[contenteditable],[role="textbox"]')){
   finish(true);field.focus({preventScroll:true});return
  }
  if(e.key==='Escape'){e.preventDefault();if(dictation.active())dictation.cancel();else finish(true)}
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden){dictation.cancel();wake.quiet()}});
 window.addEventListener('pagehide',()=>{dictation.cancel();wake.quiet()});
 return {
  start(value:string,force=false){
   if(started&&!force)return;
   if(!force&&(touched||document.hidden||host.inert||field.value||!firstVisit()))return;
   first=value;started=true;interrupted.abort();begin()
  },
  replay:(value='')=>{first=value;begin()},
  soundEnabled:()=>wake.enabled(),question:firstDay.show,end:()=>{firstDay.stop();finish()},interrupt:()=>{firstDay.stop();finish(false,false)},quiet:()=>{firstDay.stop();dictation.cancel();wake.quiet()},active:()=>active,busy:()=>busy
 }
}
