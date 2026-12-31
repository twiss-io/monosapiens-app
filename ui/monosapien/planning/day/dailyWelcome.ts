import {dailyInsight,type DailyInsight} from './dailyInsight';
import {icon,names,$} from './craft';
import {motionAllowed} from './visualMotion';
import {pulse} from './feedback';
import {hasGuideVoice} from './guideVoice';

const reviewable=(key:string)=>/^(?:event-\d+|rec-task-\d+|queue)$/.test(key);
type Reply=[label:string,response:string,draft:string];
function replies(question:string,period:string):Reply[]{
 if(question==='How did you sleep?')return [
  ['Well','What would you like to do with that energy?','I slept well. Today I’d love to '],
  ['So-so','What’s the one thing worth doing today?','My sleep was a bit uneven. Help me choose one priority for today.'],
  ['Still tired','Let’s take it gently. What can wait?','I’m still tired. Can we find one thing I could move to another day?']
 ];
 if(/make time|worthwhile|do next|most today/.test(question))return [
  ['Time for me','Where could you take a moment for yourself?','Help me make some time for myself today.'],
  ['Someone I love','Who would you like to spend time with?','I’d like to make time for '],
  ['A priority','What would you be proud to finish?','Help me protect time for my most important task.']
 ];
 if(question.startsWith('How was your time with ')){
  const name=question.slice('How was your time with '.length,-1).trim();
  return [
   ['Lovely','What do you want to remember?', 'One thing I want to remember about seeing '+name+' today is '],
   ['A lot to think about','What’s still on your mind?', 'After seeing '+name+' today, I keep thinking about '],
   ['Follow up','What would you like to say?', 'Help me draft a message to '+name+' after meeting today. ']
  ]
 }
 if(period==='night'||period==='evening')return [
  ['A good moment','What made it feel special?','One moment I want to remember is '],
  ['Something hard','Take your time. What happened?','Something I’m still thinking about is '],
  ['Tomorrow','What would make tomorrow easier?','Help me make tomorrow a little easier.']
 ];
 return [
  ['Feeling good','What’s been going well?','I’m feeling good today. '],
  ['Somewhere in between','What’s taking up most of your attention?','Today feels a little mixed. '],
  ['A little heavy','What would help you feel a little lighter?','I feel a little weighed down. Help me simplify my day.']
 ]
}

export function dailyWelcome({host,phone,field,fig,show,btn,compose,escape:e,preview,native,speechPlayer}){
 const intro=host.querySelector('.dcIntro')!;
 intro.insertAdjacentHTML('beforeend','<div id="dayWelcome">'+btn('day-ask','<span></span>'+icon('chev',14),'dayAsk')+
  btn('day-listen',icon('sound',16),'dayRead','Hear my greeting')+'</div><small role="status" id="daySpeechStatus"></small>');
 const ask=intro.querySelector('.dayAsk span')!,read=intro.querySelector('.dayRead')!;
 const pins=Array.from(document.querySelectorAll<HTMLElement>('#orbit button'));
 const orbit=$('orbit');
 const focusPanel=$('dcFollow');
 // When tabbing from the sculpture to a sector, keep its meter mounted
 // through the brief gap between focusout and focusin.
 const releaseMeter=()=>requestAnimationFrame(()=>{
  if(!orbit.matches(':focus-within')&&!focusPanel.matches(':focus-within'))focusPanel.classList.remove('dayMeter')
 });
 orbit.addEventListener('focusin',()=>focusPanel.classList.add('dayMeter'));
 orbit.addEventListener('focusout',releaseMeter);
 focusPanel.addEventListener('focusout',releaseMeter);
 let current:DailyInsight|undefined,selection:Reply|undefined,last='',hello='',first=true;
 let phrase:SpeechSynthesisUtterance|undefined;
 let storeKey='',memoryKey='';
 const speech='speechSynthesis' in window?window.speechSynthesis:null;
 const localVoice=()=>speech?.getVoices().find(v=>v.localService&&/^en[-_]/i.test(v.lang));
 function voices(){read.hidden=!native()&&!localVoice()}
 voices();speech?.addEventListener('voiceschanged',voices);
 function silence(){
  speechPlayer.stop();
  if(!phrase)return;
  phrase=undefined;speech?.cancel();fig.stop();read.innerHTML=icon('sound',16);read.setAttribute('aria-label','Hear my greeting')
 }
 function listen(){
  if(native()||hasGuideVoice()||read.classList.contains('isReading')){
   void speechPlayer.read(read,hello+' '+ask.textContent);return
  }
  if(phrase){silence();return}
  const voice=localVoice();
  if(!voice||!speech||!current)return;
  const line=hello+' '+ask.textContent;
  const u=phrase=new SpeechSynthesisUtterance(line);
  u.voice=voice;u.rate=.93;u.lang=voice.lang;
  u.onstart=()=>{if(phrase===u)fig.speak(Math.max(2,line.length/14),line)};
  u.onend=u.onerror=()=>{if(phrase===u)silence()};
  read.innerHTML=icon('stop',14);read.setAttribute('aria-label','Stop greeting');
  speech.speak(u)
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()});
 document.getElementById('dcDictate')?.addEventListener('click',silence,true);
 window.addEventListener('pagehide',silence);
 function remember(index:number){
  if(!current)return;
  selection=replies(current.question,current.period)[index];
  try{
   if(selection)sessionStorage.setItem(storeKey,JSON.stringify({key:memoryKey,index}));
   else sessionStorage.removeItem(storeKey)
  }catch{}
  ask.textContent=selection?.[1]||current.question;
 }
 function checkIn(){
  if(!current)return;
  const {question,period}=current,choices=replies(question,period);
  const heading=selection?.[1]||question;
  const options=choices.map(([label],index)=>btn('day-answer-'+index,icon(['rise','sun','moon'][index],20)+'<span>'+label+'</span>','dayChoice')).join('');
  show(e(heading),
   '<div class="dayView"><canvas width="900" height="414" aria-hidden="true"></canvas></div>'+
   (selection?'<p class="dayPicked">'+icon('tick',16)+e(selection[0])+'</p>':'<div class="dayChoices">'+options+'</div>')+
   '<p class="dayPrivacy">Your choice stays in this tab. Only messages you send enter the conversation.</p>'+
   (field.value.trim()?'<p class="draftKept">You already have an unsent draft.</p>'+btn('day-append','Add to my draft'+icon('next',18),'metal')+
     btn('day-return','Return to my draft','link'):btn('day-write',(selection?'Talk it through':'In my own words')+icon('next',18),'metal'))+
   (selection?btn('day-again','Change my answer','link'):''),
   period==='night'?'A quiet moment':'A moment for you','daySheet');
  const canvas=document.querySelector<HTMLCanvasElement>('.dayView canvas');
  if(canvas)canvas.getContext('2d')?.drawImage($('sky') as HTMLCanvasElement,0,0);
 }
 function action(k:string){
  if(k!=='day-listen')silence();
  if(!k.startsWith('day-')||!current)return false;
  if(k==='day-listen')listen();
  else if(k==='day-ask')checkIn();
  else if(k==='day-again'){remember(-1);checkIn()}
  else if(/^day-answer-[012]$/.test(k)){
   remember(Number(k.slice(-1)));checkIn();fig.react('confirm');pulse('saved')
  }else if(k==='day-write'||k==='day-append'||k==='day-return'){
   const lead=selection?.[2]||(/sleep/.test(current.question)?'I slept ':'');
   const appended=field.value.trimEnd()+'\n\n'+(lead||current.question+'\n');
   if(k==='day-append'&&field.maxLength>0&&appended.length>field.maxLength){
    document.querySelector('.draftKept')!.textContent='There isn’t room in this draft. Shorten it first.';return true
   }
   compose(k==='day-append'?appended:k==='day-return'?field.value:field.value||lead);
   field.setSelectionRange(field.value.length,field.value.length)
  }else return false;
  return true
 }
 function clear(){
  current=selection=undefined;silence();ask.textContent='';hello=last=memoryKey='';
  for(const pin of pins)pin.classList.remove('dayFocus');
  focusPanel.classList.remove('dayMeter');delete phone.dataset.period;host.classList.remove('dayReady')
 }
 function paint(snapshot:Parameters<typeof dailyInsight>[0],planQuestion?:string){
  voices();const data=current=dailyInsight(snapshot);
  const {detail,period,question}=data;
  const updates=host.dataset.updatedDay===snapshot.life?.today?(host.dataset.updatedRooms||'').split(',').filter(Boolean):[];
  const recent=updates.map(k=>names.findIndex(n=>n.toLowerCase()===k)).filter(n=>n>=0);
  const pillars=Array.from(new Set([...recent.slice(0,2).map(n=>'pillar-'+n),...data.pillars])).slice(0,4);
  for(const tab of host.querySelectorAll<HTMLElement>('[data-act="memory-lane"]')){
   tab.toggleAttribute('data-updated',!!recent.length);
   tab.title=recent.length?'Updated in the Atrium · '+recent.map(n=>names[n]).join(', '):'Enter the Atrium'
  }
  const alias=String((snapshot.life?.person as any)?.alias||'');
  let hash=0;for(const letter of alias)hash=(Math.imul(hash,31)+letter.charCodeAt(0))|0;
  const day=snapshot.life?.today||$('date').textContent;
  for(const letter of question)hash=(Math.imul(hash,31)+letter.charCodeAt(0))|0;
  const key=day+'-'+period+'-'+hash;
  if(memoryKey!==key){
   selection=undefined;memoryKey=key;storeKey=preview?'ms.checkin.preview':'ms.checkin.current';
   try{
    const stored=JSON.parse(sessionStorage.getItem(storeKey)||'null');
    if(stored?.key===key)selection=replies(question,period)[stored.index];
   }catch{}
  }
  phone.dataset.period=period;hello=$('hello').textContent||'';
  const line=planQuestion||selection?.[1]||question;
  if(ask.textContent!==line)ask.textContent=line;
  // A personalised invitation must lead to the thing being discussed.
  ask.parentElement!.dataset.act=planQuestion&&planQuestion===snapshot.suggestion?'strategy':
   planQuestion?'day-ask':reviewable(data.action)?data.action:'day-ask';
  const signature=pillars.join(',');
  for(const pin of pins)pin.classList.toggle('dayFocus',pillars.includes(pin.dataset.act!));
  if(signature!==last){
   const n=Number(pillars[0]?.slice(7));
   if(Number.isInteger(n)&&!orbit.matches(':hover,:focus-within'))orbit.dispatchEvent(new CustomEvent('bringforward',{detail:n}));
   last=signature
  }
  const side=$('dcFollow'),gauge=side.querySelector('.cmMeterWrap');
  if(gauge){
   const entries=pillars.map(k=>{
    const n=Number(k.slice(7)),src=(window as any).pictures.signatures[n];
    const updated=recent.includes(n);
    return btn(updated?'updated-room-'+n:k,'<img src="'+src+'" alt=""><span>'+names[n]+(updated?'<small>Updated</small>':'')+'</span>','dayPillar')
   }).join('');
   const empty=btn('recall-history',icon('time',21)+'<span>Our conversations</span>'+icon('chev',15),'dayResume');
   gauge.insertAdjacentHTML('beforebegin','<section class="dayNow">'+
    btn('brief-today','<i class="cmBead"></i><span>'+(entries?'Today’s pillars':'Your day')+'</span><small>Briefing</small>'+icon('chev',14),'cmHead')+
    (entries?'<div class="dayPillars">'+entries+'</div>':empty)+'</section>')
  }
  const peek=$('cmPeek');
  if(!preview&&(!peek.querySelector('.cmStep')||!data.action.startsWith('event-')||Number(data.action.slice(6))!==Number(peek.querySelector<HTMLElement>('.cmPeekBtn')?.dataset.act?.slice(6)))){
   peek.innerHTML=btn(data.action,icon(data.action.startsWith('event-')?'calendar':period==='evening'?'moon':'star',16)+'<span>'+e(detail)+'</span>'+icon('chev',14),'cmPeekBtn')
  }
  host.classList.add('dayReady');
  if(first&&!phone.classList.contains('inArrival')){
   first=false;
   if(motionAllowed()&&!phone.classList.contains('dcWriting')&&!host.inert){
    host.classList.add('dayArrive');setTimeout(()=>host.classList.remove('dayArrive'),1600)
   }
  }else first=false;
  return data
 }
 return {paint,action,clear,silence}
}
