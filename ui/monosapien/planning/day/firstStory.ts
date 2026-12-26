import {icon} from './craft';
import css from './firstStory.css?inline';

// This is a rehearsal. No account data in, no calendar or vault calls out.
// Both transitions are driven by the tour clock, including pause and replay.
export function firstStory(screen:HTMLElement,caption:HTMLElement){
 const style=document.createElement('style');style.textContent=css;screen.append(style);
 const root=document.createElement('div');root.className='fsStory';root.hidden=true;
 const art=(window as any).pictures.signatures;
 const seal=(index:number)=>'<img src="'+art[index]+'" alt="">';
 const nav=(index:number,text:string)=>'<span>'+seal(index)+text+'</span>';
 root.innerHTML='<div class="fsRoute">'+nav(4,'People')+'<i></i>'+nav(8,'Work')+'<i></i>'+nav(3,'Time')+'</div>'+
 '<div class="fsStage">'+
 '<div class="fsThought"><small>Imagine you said</small><q>I promised <em>Maya</em> a <em>proposal</em> by <em>Friday.</em></q></div>'+
 '<div class="fsPage fsWork"><small>Work · Next action</small><strong>Write the proposal</strong>'+
 '<div class="fsLine"><i>M</i><b>Maya</b><span>'+icon('time',15)+' Due Friday</span></div>'+
 '<div class="fsStep">'+icon('pen',16)+' Draft the first page <b>45 min</b></div></div>'+
 '<div class="fsPage fsCalendar"><small>Time · Thursday morning</small>'+
 '<div class="fsSlot"><time>09:00</time><span>Team meeting</span></div>'+
 '<div class="fsSlot fsOpen"><time>10:00</time><div><span>45 minutes free</span><b>Write Maya’s proposal<small>10:00 – 10:45 · Proposed</small></b></div></div>'+
 '<div class="fsSlot"><time>11:00</time><span>Client call</span></div></div>'+
 '</div><div class="fsProof">'+icon('shield',13)+' Guided example · Nothing saved</div>';
 root.setAttribute('aria-hidden','true');screen.append(root);
 const slider=root.querySelectorAll<HTMLElement>('.fsStage>div');
 const tags=root.querySelectorAll<HTMLElement>('.fsThought em');
 const markers=root.querySelectorAll<HTMLElement>('.fsRoute span');
 const proposed=root.querySelector<HTMLElement>('.fsOpen b')!;
 const gap=root.querySelector<HTMLElement>('.fsOpen span')!;
 let last='';
 function draw(n:number,t:number,motion:boolean){
  if(n!==1&&n!==2){if(!root.hidden){root.hidden=true;last=''}return}
  root.hidden=false;
  const p=n-1+t;
  const ramp=(a:number,b:number)=>{const v=Math.max(0,Math.min(1,(p-a)/(b-a)));return motion?v*v*(3-2*v):Number(v>=.5)};
  const first=ramp(.50,.65),second=ramp(.94,1.09),fill=ramp(1.43,1.59);
  const text=p<.5?'Say you promised Maya a proposal by Friday.':p<1?'I’ll pick out the person, the task, and the deadline.':
    p<1.5?'Now, watch your calendar. There’s a gap at ten.':'Forty-five minutes to write. You decide if it goes in.';
  if(last!==text){caption.textContent=last=text}
  root.style.opacity=String(ramp(.07,.22));
  tags.forEach((tag,i)=>tag.classList.toggle('lit',p>=[.245,.33,.43][i]));
  const travel=first+second;
  const current=p<.2?-1:travel<.5?0:travel<1.5?1:2;
  markers.forEach((tag,i)=>{tag.classList.toggle('lit',i===current);tag.classList.toggle('done',i<current)});
  slider.forEach((card,i)=>{
   const delta=i-travel;
   // A single reading plane. Hide outgoing text completely before the
   // next layer arrives, including when paused between two keyframes.
   const alpha=Math.max(0,1-2*Math.abs(delta));
   card.style.visibility=alpha?'visible':'hidden';
   card.style.opacity=String(alpha);
   card.style.transform=motion?'translateY('+delta*16+'px) scale('+(1-.04*Math.abs(delta))+')':'none'
  });
  proposed.style.opacity=String(Math.max(0,2*fill-1));gap.style.opacity=String(Math.max(0,1-2*fill));
  proposed.style.visibility=fill>.5?'visible':'hidden';gap.style.visibility=fill<=.5?'visible':'hidden'
 }
 return {draw}
}
