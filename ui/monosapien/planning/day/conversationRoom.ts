import {assistant} from './assistantIdentity';
import {icon,mark,names} from './craft';
import {engraving} from './pillarMotion';
import {makeDictation,dictationStatus} from './dictate';
import {pulse} from './feedback';
import type {CoachApi} from './seasonPlan';
import styles from './conversation.css?inline';

export type RoomOptions={
 api:CoachApi,show:(title:string,html:string,tag:string,cls:string)=>void,escape:(s:string)=>string,
 fig:{react:(s:'confirm'|'think'|'listen'|'idle')=>void,speak:(t:number,line:string)=>void,typing:()=>void,presence:(v:number)=>void},
 speech:{stop:()=>void,read:(button:HTMLElement,text:string)=>Promise<void>,clear:()=>void},
 spoken:()=>boolean,voiceAvailable?:()=>boolean
};
export type Turn={
 key:string,prompt:string,emphasis?:string,kicker?:string,pillar?:string,intro?:string,content?:string,
 answer?:(value:string)=>void,actions?:Record<string,()=>void>,back?:()=>void,skip?:()=>void,
 placeholder?:string,prefill?:string,progress?:number,limit?:number,group?:string,respond?:string
};
// Chapter identity comes from the original animated engravings.
export const colour=(_n:number)=>'#e4c497';
export const control=(id:string,label:string,kind='jrLink',glyph='')=>'<button type="button" class="'+kind+'" data-j="'+id+'">'+(glyph?icon(glyph,17):'')+'<span>'+label+'</span></button>';
export const card=(n:number,label=names[n],id='area-'+n)=>'<button type="button" class="jrArea" data-j="'+id+'" style="--swatch:'+colour(n)+'">'+engraving(n)+'<span>'+label+'</span></button>';

function silk(){
 return '<svg class="jrTide" viewBox="0 0 700 216" preserveAspectRatio="none" aria-hidden="true">'+Array.from({length:32},(_,i)=>
  '<path fill="none" stroke="currentColor" opacity="'+(.18+.34*Math.sin(Math.PI*i/32))+'" stroke-width=".64" d="M-70 '+(37+3.5*i)+'C 58 '+(5+2*i)+' 127 '+(216-4*i)+' 372 '+(139+.5*i)+' S 640 '+(-61+i*7)+' 793 '+(36+3*i)+'"/>').join('')+'</svg>'
}

export function conversationRoom({api,show,escape:e,fig,speech,spoken,voiceAvailable}:RoomOptions){
 if(!document.getElementById('journeyCSS')){
  const tag=document.createElement('style');tag.id='journeyCSS';tag.textContent=styles;document.head.append(tag)
 }
 const portrait=document.getElementById('silk')!,home=document.getElementById('visual')!;
 const anchor=portrait.nextSibling;
 show('Getting to know you','<div class="jr">'+
  '<header class="jrNav"><div class="jrBrand">'+mark+'<span>MONOSAPIENS</span></div><div class="jrKeys">'+
   '<button type="button" data-j="history" aria-label="Review this conversation" aria-expanded="false">'+icon('time',18)+'</button>'+
   '<button type="button" data-j="sound" aria-pressed="false" aria-label="Read questions aloud">'+icon('quiet',18)+'</button>'+
   '<button type="button" data-act="close" aria-label="Close conversation">'+icon('close',19)+'</button></div></header>'+
  '<div class="jrBody"><div class="jrPresence">'+silk()+'<div class="jrBust"></div><div class="jrVoice"><div class="jrWave">'+
   Array.from({length:23},(_,n)=>'<i style="--k:'+n+';height:'+(4+Math.abs(Math.cos(n*3.62))*16*Math.sin(n/23*Math.PI))+'px"></i>').join('')+
   '</div><span class="jrState"></span></div></div>'+
  '<div class="jrConversation"><div class="jrTop"><button data-j="back" aria-label="Previous question">'+icon('left',19)+'</button><span></span><div class="jrTrack"><i></i></div></div>'+
   '<div class="jrScroll"><article class="jrTurn"></article></div>'+
   '<div class="jrBottom"><div class="jrAlert" role="status"></div><form class="jrComposer">'+
    '<textarea name="answer" rows="1" aria-label="Your answer" enterkeyhint="send" autocomplete="off"></textarea>'+
    '<button type="button" data-j="stop" aria-label="Discard recording" hidden>'+icon('close',17)+'</button>'+
    '<button type="button" data-j="mic" aria-label="Speak your answer">'+icon('mic',22)+'</button>'+
    '<button type="submit" data-j="send" aria-label="Send answer">'+icon('send',21)+'</button></form>'+
    '<div class="jrLinks"></div></div>'+
  '</div></div><section class="jrHistory" hidden></section></div>','Monosapiens','journeySheet');
 const root=document.querySelector<HTMLElement>('#dialog .journeySheet .jr')!;
 const backdrop=(window as any).pictures?.horizon;
 if(backdrop)root.style.setProperty('--horizon','url("'+backdrop+'")');
 const get=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const b=(id:string)=>get<HTMLButtonElement>('[data-j="'+id+'"]');
 const input=get<HTMLTextAreaElement>('textarea');
 const hasVoice=voiceAvailable?.()??true;
 if(!hasVoice){b('mic').hidden=true;b('sound').hidden=true}
 const sheet=root.closest<HTMLElement>('.sheet')!;
 const dialog=document.getElementById('dialog')!;
 let current:Turn|undefined,locked=false,alive=true,speaking=false,dictated=false,dirty=false,liveId=0,recording=false;
 const log:{q:string,a:string,pillar?:string}[]=[];
 let onExit:(()=>void)|undefined;
 function releaseTurn(){onExit?.();onExit=undefined}
 const active=()=>alive&&root.isConnected;
 const notice=(s:string)=>{if(active())get('.jrAlert').textContent=s};
 const state=(s:string)=>{if(active())get('.jrState').textContent=s};
 const issue=(s:string)=>{notice(s);pulse('step')};
 speech.stop();get('.jrBust').append(portrait);
 const onViewport=()=>{
  if(!active())return;
  const v=window.visualViewport;
  const keyboard=v&&v.height<innerHeight-100&&v.scale===1;
  root.classList.toggle('jrTyping',!!keyboard);
  sheet.style.setProperty('--roomH',(keyboard?v!.height:innerHeight)+'px');
  sheet.style.setProperty('--roomY',(keyboard?v!.offsetTop:0)+'px');
  // A landscape keyboard can leave less than 200px. Keep secondary actions
  // reachable in the scrolling question area and reserve space for Send.
  const compact=keyboard&&v.height<320;
  const links=get('.jrLinks'),scroll=get('.jrScroll'),target=compact?scroll:get('.jrBottom');
  if(links.parentElement!==target){
   target.append(links);
   const prompt=scroll.querySelector('h3');
   if(prompt&&compact)scroll.scrollTop+=prompt.getBoundingClientRect().top-scroll.getBoundingClientRect().top;
   else scroll.scrollTop=0
  }
 };
 const voice=()=>{const button=b('sound');button.innerHTML=icon(speaking?'sound':'quiet',18);button.setAttribute('aria-pressed',String(speaking));button.setAttribute('aria-label',speaking?'Turn off spoken questions':'Read questions aloud');button.title=button.getAttribute('aria-label')!};
 function fit(){
  input.style.height='auto';input.style.height=Math.min(input.scrollHeight+1,112)+'px';b('send').disabled=recording||locked||!input.value.trim()
 }
 function read(){
  if(!current||!active()||!speaking||recording||document.hidden||locked)return;
  speech.stop();const line=current.prompt;
  void speech.read(b('play'),line)
 }
 function settled(){
  if(!active())return;
  root.classList.toggle('jrReading',!!root.querySelector('[data-j=play].isReading'));
  if(!locked&&!recording)state(root.classList.contains('jrReading')?'Speaking':input.value.trim()?'Listening':'I’m here')
 }
 const player=new MutationObserver(settled);
 const mic=makeDictation({
  api,level:v=>{if(active()){fig.presence(v);root.style.setProperty('--volume',String(.55+v*2))}},
  state:(s,seconds,part,count)=>{
   if(!active())return;
   recording=s!=='idle';input.readOnly=recording;
   root.classList.toggle('jrRecording',recording);
   b('stop').hidden=!recording;b('mic').disabled=s==='opening'||s==='processing';
   b('mic').innerHTML=icon(recording?'tick':'mic',22);
   b('mic').setAttribute('aria-label',recording?'Finish and transcribe':'Speak your answer');
   b('sound').disabled=recording;b('history').disabled=recording;
   if(b('play'))b('play').disabled=recording;
   fig.react(s==='listening'?'listen':s==='processing'?'think':'idle');
   if(recording){state(s==='listening'?'Listening to you':'One moment…');notice(dictationStatus(s,seconds,part,count))}
   else{notice('');root.style.removeProperty('--volume');settled()}
   fit()
  },
  result:text=>{
   if(!active())return;
   const line=[input.value.trim(),text].filter(Boolean).join(' ');
   input.value=line;dictated=true;fit();dirty=true;
   notice(line.length>input.maxLength?'Shorten your answer before sending.':'Read it over, then tap the arrow to send.');settled()
  },error:issue
 });
 const watcher=new MutationObserver(()=>{if(!root.isConnected)dispose()});
 function dispose(){
  if(!alive)return;
  alive=false;liveId++;releaseTurn();watcher.disconnect();player.disconnect();mic.cancel();speech.clear();fig.react('idle');
  window.visualViewport?.removeEventListener('resize',onViewport);window.visualViewport?.removeEventListener('scroll',onViewport);
  window.removeEventListener('resize',onViewport);document.removeEventListener('visibilitychange',onVisibility);
  if(portrait.parentElement===get('.jrBust'))home.insertBefore(portrait,anchor?.parentNode===home?anchor:null)
 }
 function onVisibility(){if(document.hidden){mic.cancel();speech.stop()}}
 watcher.observe(dialog,{childList:true});
 document.addEventListener('visibilitychange',onVisibility);
 window.visualViewport?.addEventListener('resize',onViewport);window.visualViewport?.addEventListener('scroll',onViewport);
 window.addEventListener('resize',onViewport);onViewport();voice();
 const info=get('.jrHistory');
 function history(on:boolean){
  info.hidden=!on;b('history').setAttribute('aria-expanded',String(on));get('.jrBody').inert=on;
  if(on){
   speech.stop();
   info.innerHTML='<div><h3>Our conversation</h3>'+control('resume','Back','jrLink','left')+'</div>'+
    (log.length?log.map(t=>'<p>'+e(t.q)+'</p><blockquote>'+e(t.a)+'</blockquote>').join(''):'<p>Your answers will appear here as we go.</p>')+
    '<small>This conversation stays here until you close it. Saved answers live in your pillars.</small>';b('resume').focus()
  }else info.innerHTML=''
 }
 function remember(a:string){if(current&&a)log.push({q:current.prompt,a,pillar:current.pillar})}
 function lock(on:boolean,status=''){
  locked=on;root.setAttribute('aria-busy',String(on));get('.jrBody').inert=on;
  if(on){speech.stop();state(status||'Thinking…');notice(status);fig.react('think')}
  else{fig.react('idle');settled();notice('')}
 }
 function ask(t:Turn){
  if(!active())return;
  releaseTurn();const id=++liveId;player.disconnect();speech.stop();current=t;lock(false);history(false);
  const n=names.indexOf(t.pillar||'');
  root.style.setProperty('--accentJ',colour(n));root.dataset.turn=t.key;
  get('.jrTop span').textContent=t.group||'Getting to know you';
  get('.jrTop').hidden=t.group==='';
  b('back').hidden=!t.back;get('.jrTrack').hidden=t.progress===undefined;get('.jrTrack i').style.width=(t.progress||0)+'%';
  // A new chapter should never lead with a private answer from a different
  // pillar. The full conversation is still available on request in History.
  const last=log.at(-1),post=last?.pillar===t.pillar?last:undefined;
  const article=get('.jrTurn');
  article.innerHTML=(post?'<button class="jrLast" type="button" data-j="history"><span>'+e(post.a)+'</span></button>':'')+
   '<div class="jrSpeaker"><div class="jrMiniWave">'+Array.from({length:7},(_,i)=>'<i style="height:'+([4,9,16,11,18,9,4][i])+'px"></i>').join('')+'</div><span>'+e(t.kicker||assistant())+'</span>'+
   '<button data-j="play" aria-label="Listen to this question">'+icon('sound',16)+'</button></div>'+
   (t.intro?'<p class="jrNote">'+e(t.intro)+'</p>':'')+
   '<h3 id="jrQuestion" tabindex="-1" aria-live="polite">'+(t.emphasis&&t.prompt.endsWith(t.emphasis)?
    e(t.prompt.slice(0,-t.emphasis.length))+'<em>'+e(t.emphasis)+'</em>':e(t.prompt))+'</h3>'+(t.content||'');
  b('play').hidden=!hasVoice;
  player.observe(b('play'),{attributes:true,attributeFilter:['class']});
  get('.jrLinks').innerHTML=(t.respond||'')+(t.skip?control('skip','Skip for now'):'');
  get('.jrComposer').hidden=!t.answer;
  input.value=t.prefill||'';input.maxLength=t.limit||360;input.placeholder=hasVoice?(t.placeholder||'Tell me in your own words…'):'Type your answer…';
  fit();get('.jrScroll').scrollTop=0;
  input.setAttribute('aria-describedby','jrQuestion');
  // Saving temporarily makes the form inert. Restore desktop typing without
  // opening a phone keyboard over the next prompt or its suggested answers.
  if(t.key==='goal-pillar')b('confirm-pillar').focus({preventScroll:true});
  else if((t.key==='course-question'||t.key==='goal-start')&&matchMedia('(hover:hover) and (pointer:fine)').matches)input.focus({preventScroll:true});
  else if(!t.answer||document.activeElement!==input)get('h3').focus({preventScroll:true});
  article.getAnimations().forEach(a=>a.cancel());
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)article.animate([{opacity:.1,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.18,.75,.25,1)'});
  state('I’m here');fig.speak(Math.min(2.4,t.prompt.length/32),t.prompt);
  if(dictated&&spoken())speaking=true;
  dictated=false;voice();
  if(speaking)requestAnimationFrame(()=>{if(active()&&liveId===id)read()})
 }
 function send(){
  if(!current?.answer||locked||!active()||recording)return;
  const text=input.value.trim();if(!text)return;
  if(text.length>input.maxLength)return issue('Keep this answer under '+input.maxLength+' characters.');
  speech.stop();pulse('step');current.answer(text)
 }
 input.oninput=()=>{if(!recording){speech.stop();fig.typing();notice('');fit();settled()}};
 input.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing){ev.preventDefault();send()}};
 get<HTMLFormElement>('.jrComposer').onsubmit=ev=>{ev.preventDefault();send()};
 root.onclick=ev=>{
  const button=(ev.target as Element).closest<HTMLButtonElement>('[data-j]');
  if(!button||!active()||button.disabled)return;
  const k=button.dataset.j!;
  if(k==='send')return;
  if(k==='stop'){mic.cancel();return}
  if(k==='mic'){if(recording)mic.finish();else{speech.stop();void mic.start()}return}
  if(recording)return issue('Finish speaking or discard the recording first.');
  if(locked)return;
  if(k==='history'||k==='resume'){history(k==='history'&&!!info.hidden);return}
  if(k==='sound'){speaking=!speaking;voice();if(speaking)read();else speech.stop();return}
  if(!current)return;
  if(k==='play'){void speech.read(button,current.prompt);return}
  speech.stop();
  if(k==='back'){current.back?.();return}
  if(k==='skip'){current.skip?.();return}
  current.actions?.[k]?.()
 };
 function draft(){return active()&&(dirty||recording||!!input.value.trim()&&input.value!==(current?.prefill||''))}
 return {ask,remember,active,dispose,notice,issue,lock,get,dirty:draft,onExit:(fn:()=>void)=>{onExit=fn},
  undo:()=>log.pop(),edit:(edited:boolean)=>{dirty=edited},canLeave:()=>!active()||!locked&&(!draft()||window.confirm('Close this conversation and discard your unsaved answers? Saved changes will stay in your pillars.'))}
}
export type ConversationRoom=ReturnType<typeof conversationRoom>;
