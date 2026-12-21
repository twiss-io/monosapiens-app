import {chapterOrder,invitation,nextChapter} from './chapterGuide';
import {names,icon} from './craft';
import {engraving} from './pillarMotion';
import {setupReminders,pulse} from './feedback';
import {localDates} from './dailyInsight';
import styles from './setupNudge.css?inline';

type Summary={id:string,answered:number,total:number,placeholders?:number};
const snoozeKey='ms.interaction.setupDay';

function statsFor(pillars:Summary[]){
 return names.map((_,i)=>{
  const id=String(i+1).padStart(2,'0');
  const p=pillars.find(p=>p?.id===id);
  if(!p||!Number.isSafeInteger(p.total)||!Number.isSafeInteger(p.answered)||p.total<1||p.answered<0)return;
  // The questionnaire treats any populated answer as filled, even a draft
  // marked inferred. Mirror that count here rather than using profile %.
  const count=p.answered+(p.placeholders||0);
  if(!Number.isSafeInteger(count)||count<0||count>p.total)return;
  return {count,total:p.total,complete:count===p.total}
 })
}

export function setupNudge(host:HTMLElement,wide:MediaQueryList,zone:()=>string|undefined,resume:()=>void){
 const css=document.createElement('style');css.textContent=styles;document.head.append(css);
 const card=document.createElement('section');
 card.id='setupNudge';card.hidden=true;
 const horizon=(window as any).pictures?.horizon;
 if(horizon)card.style.setProperty('--snLandscape','url("'+horizon+'")');
 card.setAttribute('aria-label','Getting to know you');
 const mount=()=>{
  if(wide.matches)host.querySelector('.dcLeft')!.append(card);
  else host.querySelector('#cmPeek')!.before(card)
 };
 mount();wide.addEventListener('change',mount);
 const today=()=>localDates(zone())(new Date());
 let last='',deferred='';
 const readDay=()=>{try{deferred=localStorage.getItem(snoozeKey)||''}catch{}};
 readDay();
 function clear(){
  if(!last)return;
  last='';card.hidden=true;card.replaceChildren()
 }
 function later(){
  deferred=today();
  try{localStorage.setItem(snoozeKey,deferred)}catch{}
  clear();pulse('step')
 }
 function paint(pillars:Summary[],first:string){
  if(!setupReminders()||deferred===today())return clear();
  const stats=statsFor(pillars),n=nextChapter(stats);
  if(n<0)return clear();
  const done=stats.filter(s=>s?.complete).length;
  const started=stats.some(s=>s?.count);
  const key=JSON.stringify([stats,first]);
  if(last===key)return;
  last=key;
  card.classList.toggle('firstChoice',!started);
  if(!started){
   card.innerHTML='<div class="snFirst"><span class="snMeta">Start here</span>'+
    '<strong>What would you make time for?</strong>'+
    '<div class="snChoices">'+[[2,'Walk'],[3,'Focus'],[4,'Family']].map(([n,label])=>
     '<button type="button" data-act="first-'+n+'">'+engraving(Number(n))+'<span>'+label+'</span></button>').join('')+'</div>'+
    '<button type="button" data-act="first-help">Help me choose '+icon('next',15)+'</button>'+
    '<button type="button" data-setup="later" aria-label="Remind me tomorrow">Tomorrow</button></div>';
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
  const segments=chapterOrder.map(i=>{
   const s=stats[i],progress=s?Math.round(100*s.count/s.total):0;
   return '<i style="--share:'+progress+'%"'+(i===n?' class="here"':'')+'></i>'
  }).join('');
  const count=done?done+' of 12 pillars':current.count+' of '+current.total+' saved';
  card.innerHTML='<button type="button" data-setup="continue">'+
    '<span class="snArt" aria-hidden="true">'+engraving(n)+'</span>'+
    '<span class="snMeta">'+count+'</span><strong></strong>'+
    '<span class="snWhy">'+invitation[n]+'</span>'+
    '<span class="snProgress" aria-hidden="true">'+segments+'</span>'+
    '<span class="snStart">Continue · '+label+icon('next',16)+'</span></button>'+
    '<button type="button" data-setup="later" aria-label="Remind me tomorrow">Tomorrow</button>';
  card.querySelector('strong')!.textContent=line;
  const start=card.querySelector<HTMLButtonElement>('[data-setup=continue]')!;
  start.setAttribute('aria-label',hint+'. '+count+(done?' complete':'')+'. Continue with '+label+'. '+invitation[n]);
  start.onclick=resume;
  card.querySelector<HTMLButtonElement>('[data-setup=later]')!.onclick=()=>{
   later();host.querySelector<HTMLButtonElement>('.cmSwitch')?.focus({preventScroll:true})
  };
  card.hidden=false
 }
 return {paint,clear,later,readDay}
}
