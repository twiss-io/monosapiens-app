import {guidedDashboard} from './signature';
import {icon} from './craft';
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
const caption=(label:string)=>'<span class="psCaption">'+label+'</span>';
const note=(text:string)=>'<div class="glInk">'+text+'</div>';

// Use the same rows on both sides of the dissolve. The proposed hour
// grows into its gap and both existing commitments stay in place.
function dayPreview(proposed:boolean){
 return '<div class="glPlanner">'+caption('Thursday · Morning')+
  '<div><time>08:00</time><span>Project review</span></div>'+
  '<div><time>09:00</time>'+(proposed?
   '<span class="glHour">An hour to write<small>Proposed</small></span>':
   '<span class="glGap" data-point="calendar">'+icon('plus',14)+' 1 hour free</span>')+'</div>'+
  '<div><time>10:00</time><span>Team meeting</span></div></div>'
}

function example(n:number){
 switch(n){
  case 0:
   return '<div class="glSunset">'+icon('dusk',30)+'</div>'+caption('Evening reflection')+
    note('I left my phone in my pocket and walked home in the evening light.');
  case 1:
   return '<div class="glNorth">'+icon('star',38)+'</div>'+caption('My North Star')+
    note('I want to be someone my family can count on.');
  case 2:
   return '<div class="glRest">'+caption('Last night')+'<b>7 h</b></div>'+
    '<div class="glNight">'+icon('moon',17)+'11 pm<i></i>6 am'+icon('rise',19)+'</div>'+
    note('I woke up rested and ready for a walk.');
  case 3:return dayPreview(true);
  case 4:
   return '<div class="glCard"><i>JL</i><div>'+caption('Name card')+'<b>Jamie Lee</b><small>Design director</small></div></div>';
  case 5:
   return '<div class="glLesson"><div>'+caption('A lesson to keep')+note('Ask a question before giving advice.')+
    '</div><small>'+icon('next',15)+' Try it at our next team meeting.</small></div>';
  case 6:
   return '<div class="glLaunch"><div>'+caption('First launch')+note('We shipped a week early.')+'</div>'+
    '<div class="glAhead">7<span>days ahead</span></div></div>';
  case 7:
   return '<div class="glDraft">'+icon('pen',16)+caption('Story draft')+'</div>'+
    note('My first customer said yes. Here’s what changed that day…')+
    '<div class="glLines"></div>';
  case 8:
   return caption('Launch a newsletter')+'<div class="glTasks"><span>'+icon('check',16)+' Choose a topic</span><span><i></i> Draft the first issue</span></div>';
  case 9:
   return caption('Monthly balance')+'<div class="glMoney">4,500 <em>−</em> 3,050 <em>=</em> <b>1,450</b></div>'+
    '<div class="glSplit"><i></i><i></i></div><div class="glLegend">Spent<span>Available</span></div>';
  case 10:
   return '<div class="glTrip"><div>'+caption('Weekend away')+note('Two days by the sea')+'</div>'+
    '<div class="glPass">Sat<i></i>Sun</div></div>';
  case 11:
   return '<div class="glLetter"><span class="psStamp">'+icon('mail',24)+'</span><div>'+
    caption('A letter for the future')+note('Dear family, here’s the story behind our Sunday dinners…')+'</div></div>'
 }
 return ''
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
  if(n===3)focus.innerHTML=dayPreview(false);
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
  const turn=(1-depth)*(t>.89?5:-8);
  body.style.transform=motion?'perspective(1160px) translate3d('+((1-depth)*38)+'px,0,0) rotateY('+turn+'deg) scale('+(.89+.11*depth)+')':'none';
  const point=motion?ease(.28,.455):1,press=motion?ease(.455,.505)*(1-ease(.505,.55)):0;
  const show=motion?ease(.54,.62):Number(t>=.56);
  panel.style.setProperty('--highlight',String((motion?ease(.38,.46):1)*(1-show)));
  cursor.style.opacity=String(motion?ease(.27,.34)*(1-ease(.51,.56)):0);
  cursor.style.transform='translate3d('+((point-1)*Math.min(170,innerWidth*.31))+'px,'+(66*(1-point)-18*Math.sin(point*Math.PI))+'px,0) scale('+(1-.22*press)+')';
  sample.style.opacity=String(show);sample.style.transform=motion&&n!==3?'translateY('+((1-show)*10)+'px)':'none';
  panel.style.setProperty('--base',String(1-show));
  const written=motion?ease(.565,.75):1;
  sample.style.setProperty('--written',String(written));
  ink.forEach((word,i)=>word.style.opacity=String(Math.min(1,Math.max(0,written*ink.length-i))));
  if(n===4)panel.style.setProperty('--scan',String(Math.min(1,(1-written)*6)));
  panel.style.setProperty('--ink',((1-written)*100)+'%')
 }
 return {begin,frame,guide,speech:(i:number)=>words[i].join(' ')}
}
