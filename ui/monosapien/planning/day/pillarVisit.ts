import {guidedDashboard} from './signature';
import {icon} from './craft';
import {noteLabels} from './pillarNotes';
import styles from './pillarVisit.css?inline';

export const visitSeconds=7.4;
const words=[
 [
  "Let’s start with Faith.",
  "Add a reflection here. What helped you feel grounded today?"
 ],
 [
  "This is Identity.",
  "Set your North Star here. Describe the person you want to become."
 ],
 [
  "Come into Health.",
  "Add a note about last night’s sleep and how you felt this morning."
 ],
 [
  "Here’s Time.",
  "Open your calendar here and find a quiet hour for your goal."
 ],
 [
  "Just met someone?",
  "In People, scan their business card. I’ll help you keep the details."
 ],
 [
  "Here’s Learning.",
  "Save one lesson here, and where you’d like to try it."
 ],
 [
  "Now, your Career.",
  "Record a milestone. Tell me what changed because of your work."
 ],
 [
  "This is Brand.",
  "Draft a story here. Start with a moment you want people to remember."
 ],
 [
  "Let’s look at Work.",
  "Open Projects to see what’s in progress and what’s left to do."
 ],
 [
  "Here’s Finance.",
  "Compare what comes in and what goes out each month, right here."
 ],
 [
  "Come into Lifestyle.",
  "Got a free weekend? Pick a date for that trip you keep talking about."
 ],
 [
  "And finally, Legacy.",
  "Write a letter here. What would you love someone to remember?"
 ]
];
const targets=['note','guide-north-star','note','calendar','rec-scan','note','note','note','tools-projects','cash','calendar','note'];
const illustrations=[
 'I felt grounded on the walk home. I left my phone in my pocket.',
 'I want to be someone my family can count on.',
 'Seven hours of sleep. I woke up rested and had energy for a walk.',
 'An hour to write',
 'A new contact',
 'Ask one question before giving advice. Try it at our next team meeting.',
 'Led my first launch. The team shipped a week early.',
 'The first customer who said yes changed how I saw my work.',
 'Launch a newsletter',
 'Monthly balance',
 'A weekend by the sea',
 'Dear family, here’s the story behind our Sunday dinners…'
];

function example(n:number){
 const words=illustrations[n];
 const title=(label:string)=>'<span class="psCaption">'+label+'</span>';
 const note=(text:string)=>'<div class="glInk">'+text+'</div>';
 switch(n){
  case 3:case 10:
   return title(n===3?'Thursday · 9–10 am':'Saturday · All day')+'<div class="glSlot">'+icon('time',21)+note(words)+'</div>';
  case 4:
   return '<div class="glCard"><i>JL</i><div>'+title('Name card')+'<b>Jamie Lee</b><small>Design director</small></div></div>';
  case 8:
   return title(words)+'<div class="glTasks"><span>'+icon('check',16)+' Choose a topic</span><span><i></i> Draft the first issue</span></div>';
  case 9:
   return title(words)+'<div class="glMoney">4,500 <em>−</em> 3,050 <em>=</em> <b>1,450</b></div>';
  default:return title(n===1?'My North Star':noteLabels[n])+note(words)
 }
}

export function pillarVisit(screen:HTMLElement,line:HTMLElement,fig:any,open:()=>void){
 const style=document.createElement('style');style.textContent=styles;screen.append(style);
 const panel=document.createElement('section');
 panel.className='glVisit';panel.hidden=true;
 // The visible example has no executable form or vault actions. The one
 // handoff (also available from the keyboard) opens its real dashboard.
 panel.setAttribute('aria-hidden','true');panel.onclick=open;
 screen.append(panel);
 let n=-1,phase='',sample:HTMLElement,target:HTMLElement,body:HTMLElement,cursor:HTMLElement;
 let cue=0,layout='',pose:{y:number,size:number}|undefined;
 // Focus alone does not count as typing. The artist's pose engine uses
 // real input cadence without holding on to the user's words.
 screen.addEventListener('input',ev=>{
  if((ev.target as Element)?.closest('.glInput'))return; // guideInput owns this field.
  if((ev.target as Element)?.matches('textarea,input:not([type]),input[type=text],[contenteditable=true]'))fig.typing()
 });
 let ink:HTMLElement[]=[];
 function guide(){
  // Centre the figure in the actual space between controls and dashboard.
  // This also handles compact phones and landscape rotation while paused.
  const w=screen.clientWidth,h=screen.clientHeight;
  if(n<0||w>680||w>h){layout='';return}
  const key=[w,h,n,body.offsetHeight].join('/');
  if(key!==layout){
   layout=key;
   const tools=screen.querySelector<HTMLElement>('.glTools')!;
   const top=tools.offsetTop+tools.offsetHeight+4;
   const bottom=panel.offsetTop+body.offsetTop-5;
   pose={y:(top+bottom)*.5,size:Math.max(82,Math.min(w*.62,bottom-top+5))};
   screen.style.setProperty('--guide-y',pose.y+'px');
   screen.style.setProperty('--guide-size',pose.size+'px')
  }
  return pose
 }
 function begin(index:number){
  n=index;phase='';cue=0;
  panel.hidden=n<0;panel.style.opacity='0';
  if(n<0){panel.replaceChildren();delete panel.dataset.pillar;delete panel.dataset.phase;return}
  panel.dataset.pillar=String(n);
  panel.dataset.phase='enter';
  panel.innerHTML='<div class="glPanel"><div class="glDemo">Guided example</div>'+guidedDashboard(n)+'</div>';
  body=panel.querySelector('.glPanel')!;
  const stage=panel.querySelector<HTMLElement>('.glLive')!;
  const focus=stage.querySelector<HTMLElement>('.psFocus')!;
  const demo=document.createElement('div');demo.className='glExample';demo.innerHTML=example(n);
  focus.before(demo);sample=demo;
  const phrase=demo.querySelector<HTMLElement>('.glInk');
  ink=[];
  if(phrase){
   ink=(phrase.textContent||'').split(' ').map(word=>{
    const span=document.createElement('span');span.textContent=word+' ';return span
   });
   phrase.replaceChildren(...ink)
  }
  target=(targets[n]==='cash'?focus.querySelector<HTMLElement>('.psCash'):stage.querySelector<HTMLElement>('[data-point="'+targets[n]+'"]'))||focus;
  target.classList.add('glTarget');
  cursor=document.createElement('i');cursor.className='glHand';
  cursor.innerHTML='<svg width="24" height="27" viewBox="0 0 24 27" fill="none"><path d="M3 2L21 16L13 17L10 24Z" fill="#fff1d5" stroke="#352713" stroke-width="1.3" stroke-linejoin="round"/></svg>';
  target.append(cursor);
  line.textContent=words[n][0]
 }
 function frame(t:number,motion:boolean){
  if(n<0)return;
  const ease=(a:number,b:number)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)};
  const depth=motion?ease(.155,.304)*(1-ease(.892,.99)):Number(t>=.185&&t<.98);
  if(depth&&!screen.hasAttribute('data-space'))guide();
  panel.style.opacity=String(depth);
  body.style.pointerEvents=depth>.8?'auto':'none';
  const state=t<.275?'enter':t<.56?'show':t<.91?'example':'leave';
  if(state!==phase){phase=state;panel.dataset.phase=state}
  if(!cue&&t>=.24){cue=1;line.textContent=words[n][1]}
  // The transition to the example cues a nod in guideMovement. Calling
  // react('confirm') here would stop the ongoing narration envelope.
  if(!depth)return;
  body.style.transform=motion?'translate3d('+((1-depth)*38)+'px,0,0) scale('+(.89+.11*depth)+')':'none';
  const point=motion?ease(.28,.455):1,press=motion?ease(.455,.505)*(1-ease(.505,.55)):0;
  const show=motion?ease(.54,.62):Number(t>=.56);
  panel.style.setProperty('--highlight',String((motion?ease(.38,.46):1)*(1-show)));
  cursor.style.opacity=String(motion?ease(.27,.34)*(1-ease(.51,.56)):0);
  cursor.style.transform='translate3d('+((point-1)*Math.min(170,innerWidth*.31))+'px,'+(66*(1-point)-18*Math.sin(point*Math.PI))+'px,0) scale('+(1-.22*press)+')';
  sample.style.opacity=String(show);sample.style.transform=motion?'translateY('+((1-show)*10)+'px)':'none';
  panel.style.setProperty('--base',String(1-show));
  const written=motion?ease(.57,.78):1;
  ink.forEach((word,i)=>word.style.opacity=String(Math.min(1,Math.max(0,written*ink.length-i))));
  if(n===4)panel.style.setProperty('--scan',String(Math.min(1,(1-written)*6)));
  panel.style.setProperty('--ink',((1-written)*100)+'%')
 }
 return {begin,frame,guide,speech:(i:number)=>words[i].join(' ')}
}
