import type {firstSteps} from './firstSteps';
import {chapterOrder,invitation,nextChapter} from './chapterGuide';
import {names,icon} from './craft';
import {engraving} from './pillarMotion';
import {setupReminders,pulse} from './feedback';
import {localDates} from './dailyInsight';
import styles from './setupNudge.css?inline';

type Summary={id:string,answered?:number,total?:number,placeholders?:number,onboarded?:boolean,parts?:{card?:number}};
const snoozeKey='ms.interaction.setupDay';

function statsFor(pillars:Summary[]){
 return names.map((_,i)=>{
  const id=String(i+1).padStart(2,'0');
  const p=pillars.find(p=>p?.id===id);
  if(!p)return;
  const {total,answered,placeholders=0}=p;
  // Older vaults may have no onboarding.md. pillarCourse then asks for
  // goals, why and current_state. life.py reports their exact weighted
  // score, round(25 * filled / 3), independently of the overall percentage.
  if(total===0&&answered===0&&placeholders===0&&typeof p.parts?.card==='number'){
   const count=[0,8,17,25].indexOf(p.parts.card);
   if(count>=0)return {count,total:3,complete:count===3}
  }
  if(typeof total!=='number'||typeof answered!=='number'||!Number.isSafeInteger(total)||
     !Number.isSafeInteger(answered)||total<1||answered<0||!Number.isSafeInteger(placeholders)||placeholders<0)return;
  // The questionnaire treats any populated answer as filled, even a draft
  // marked inferred. Mirror that count here rather than using profile %.
  const count=answered+placeholders;
  if(count>total)return;
  return {count,total,complete:count===total}
 })
}

export function setupNudge(host:HTMLElement,wide:MediaQueryList,zone:()=>string|undefined,resume:()=>void,onLater:()=>void,trail:ReturnType<typeof firstSteps>){
 const css=document.createElement('style');css.textContent=styles;document.head.append(css);
 const card=document.createElement('section');
 card.id='setupNudge';card.hidden=true;
 // The artwork is decorative. Keep actions above it and out of its hit area.
 const horizon=(window as any).pictures?.horizon;
 if(horizon)card.style.setProperty('--snLandscape','url("'+horizon+'")');
 const laterButton='<button type="button" data-setup="later" aria-label="Remind me tomorrow" title="Remind me tomorrow">'+icon('moon',13)+'<span>Ask tomorrow</span></button>';
 card.setAttribute('aria-label','Getting to know you');
 const mount=()=>{
  const centre=!!trail.step()||!wide.matches;
  if(centre&&card.nextElementSibling!==host.querySelector('#cmPeek'))host.querySelector('#cmPeek')!.before(card);
  else if(!centre&&!card.closest('.dcLeft'))host.querySelector('.dcLeft')!.append(card)
 };
 mount();wide.addEventListener('change',mount);
 const today=()=>localDates(zone())(new Date());
 let last='',deferred='';
 const readDay=()=>{try{deferred=localStorage.getItem(snoozeKey)||''}catch{}};
 readDay();
 function clear(){
  if(!last)return;
  last='';card.hidden=true;card.classList.remove('takingTour');card.replaceChildren();delete host.dataset.tourStep
 }
 function later(){
  const moveFocus=card.contains(document.activeElement);
  deferred=today();
  try{localStorage.setItem(snoozeKey,deferred)}catch{}
  clear();if(trail.step())trail.finish();pulse('step');onLater();
  if(moveFocus)host.querySelector<HTMLButtonElement>('.dayAsk')?.focus({preventScroll:true})
 }
 function paint(pillars:Summary[],first:string,hasPlan=false){
  const step=trail.step();
  if(!trail.manual()&&(!setupReminders()||deferred===today()))return clear();
  mount();
  if(step)host.dataset.tourStep=String(step);
  else {delete host.dataset.tourStep;card.classList.remove('takingTour')}
  const stats=statsFor(pillars),n=nextChapter(stats);
  // Unreported answers cannot establish completion. Open the course
  // without guessing a progress count or the next question in this case.
  if(!step&&n<0&&stats.every((s,i)=>s?.complete||pillars.some(p=>p?.id===String(i+1).padStart(2,'0')&&p.onboarded===true)))return clear();
  const done=stats.filter(s=>s?.complete).length;
  const started=stats.some(s=>s?.count);
  const firstChoice=!!step||!started&&!hasPlan&&!pillars.some(p=>p?.parts?.card||p?.onboarded);
  const key=JSON.stringify(step?['tour',step]:[stats,first,firstChoice]);
  if(last===key)return;
  last=key;
  card.classList.toggle('firstChoice',firstChoice);
  if(firstChoice){
   card.innerHTML='<div class="snFirst"><span class="snMeta">One small step</span>'+
    '<strong>What would you make time for?</strong>'+
    '<span class="snHint">Pick one. I’ll find a time for you to review.</span>'+
    '<div class="snChoices">'+[[2,'Walk'],[3,'Focus'],[4,'Family']].map(([n,label])=>
     '<button type="button" data-act="first-'+n+'">'+engraving(Number(n))+'<span>'+label+'</span></button>').join('')+'</div>'+
    '<button type="button" data-act="first-help">Help me choose '+icon('next',15)+'</button>'+
    laterButton+'</div>';
   card.querySelector<HTMLButtonElement>('[data-setup=later]')!.onclick=later;
   card.hidden=false;trail.render(card);return
  }
  if(!started||stats.some(s=>!s)){
   card.innerHTML='<button type="button" data-setup="continue">'+
    '<span class="snMeta">Getting to know you</span><strong>One question together?</strong>'+
    '<span class="snWhy">Tell me what matters to you so I can plan around it.</span>'+
    '<span class="snStart">'+(started?'Continue setup':'Set up my pillars')+icon('next',16)+'</span></button>'+
    laterButton;
   card.querySelector<HTMLButtonElement>('[data-setup=continue]')!.onclick=resume;
   card.querySelector<HTMLButtonElement>('[data-setup=later]')!.onclick=later;
   card.hidden=false;return
  }
  const label=names[n],current=stats[n]!;
  const remaining=current.total-current.count;
  const who=first&&first.length<=14?', '+first:'';
  const line=done===6?'Halfway there'+who+'.':
   done===11?'One pillar left'+who+'.':remaining===1?'One more for '+label+'?':
    current.count?'Shall we pick up here?':done?'Ready for '+label+'?':'A moment'+who+'?';
  const hint=remaining===1?'One answer to finish '+label:'Getting to know you';
  // Match the scale of the graphic to its label. Before a first chapter
  // is complete, show answered questions within the chapter being resumed.
  const segments=done?chapterOrder.map(i=>{
   const s=stats[i],progress=s?Math.round(100*s.count/s.total):0;
   return '<i style="--share:'+progress+'%"'+(i===n?' class="here"':'')+'></i>'
  }).join(''):'<i style="--share:'+Math.round(100*current.count/current.total)+'%"></i>';
  const count=done?done+' of 12 pillars':current.count+' of '+current.total+' saved';
  card.innerHTML='<button type="button" data-setup="continue">'+
    '<span class="snArt" aria-hidden="true">'+engraving(n)+'</span>'+
    '<span class="snMeta">'+count+'</span><strong></strong>'+
    '<span class="snWhy">'+invitation[n]+'</span>'+
    '<span class="snProgress" aria-hidden="true">'+segments+'</span>'+
    '<span class="snStart"><span>Continue · </span>'+label+icon('next',16)+'</span></button>'+
    laterButton;
  card.querySelector('strong')!.textContent=line;
  const start=card.querySelector<HTMLButtonElement>('[data-setup=continue]')!;
  start.setAttribute('aria-label',hint+'. '+count+(done?' complete':'')+'. Continue with '+label+'. '+invitation[n]);
  start.onclick=resume;
  card.querySelector<HTMLButtonElement>('[data-setup=later]')!.onclick=later;
  card.hidden=false
 }
 return {paint,clear,later,readDay,firstChoice:()=>!card.hidden&&card.classList.contains('firstChoice')}
}
