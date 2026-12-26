import {analyse,collect,skills,stages,type Source} from './growthEvidence';
import {readMilestones} from './growthMilestones';
import {growthTree,stageMeter,treeName} from './growthTree';
import {treeStyle} from './growthDemo';
import {mountGrowthWeb} from './growthWeb';
import {names} from './craft';
import webCss from './growthWeb.css?inline';
import css from './growthStory.css?inline';

// A fictional week. Real replies use the same filtering as the Growth view,
// but never inherit days, goals or achievements from the example.
const today='2026-12-18';
const life={today,person:{timezone:'Asia/Singapore'}};
const sample:Source[]=[
 ['14','I learned about delegation.'],
 ['15','I rehearsed a handoff with Mei.'],
 ['17','I handed off Maya’s proposal to Mei.'],
 ['18','I delegated another proposal to Mei.']
].map(([d,text])=>({source:'Example',kind:'chat',text,day:'2026-12-'+d}));
const other:Source[]=[
 'I learned about leadership.', 'I practised negotiation.', 'I studied our business strategy.',
 'I made a sales pitch.', 'I practised a product launch.'
].map(text=>({source:'Example',kind:'chat',text,day:'2026-12-14'}));
const questions=[
 'What if you didn’t have to write it yourself?',
 'You practised handing it over. Now try it with a real client.',
 'Your first handoff counts. Can you do it again on another day?',
 'Two days, two handoffs. What did you try this week?'
];
export const growthLine='What if you learned to delegate? Watch your growth chart. First, you practise a handoff. You tell me you handed Maya’s proposal to Mei. Do it on two different days, and your tree blooms. What did you try this week?';
const prefs={goals:{0:4},quiet:[],omitted:[]};
export function growthStory(screen:HTMLElement,caption:HTMLElement){
 treeStyle();
 const style=document.createElement('style');style.textContent=webCss+css;screen.append(style);
 const root=document.createElement('section');root.className='gsStory';root.hidden=true;
 root.innerHTML='<div class="gsVisual"></div><div class="gsRecord"><small></small><q></q><div class="gsStage"></div><div class="gsFoot"></div></div>';
 screen.append(root);
 const visual=root.querySelector<HTMLElement>('.gsVisual')!;
 const quote=root.querySelector('q')!,tag=root.querySelector('small')!;
 const meter=root.querySelector<HTMLElement>('.gsStage')!,foot=root.querySelector<HTMLElement>('.gsFoot')!;
 let current=-1,personal=false;
 function show(n:number,i:number,rows:Source[],phrase:string,example:boolean){
  const axes=analyse(n,rows,today,7,example?prefs:{...prefs,goals:{}});
  const m=readMilestones(life,n,axes,-1)[i];
  const web=example&&current===0;
  root.dataset.phase=example?String(current):'reply';
  visual.dataset.art=web?'web':'tree';
  if(web){
   // This small preview is a figure, not six links into the real account.
   mountGrowthWeb(visual,axes,i,()=>{});
   visual.querySelectorAll('button').forEach(button=>{
    const label=document.createElement('span');
    label.className=button.className;label.dataset.axis=button.dataset.axis;
    label.append(...button.childNodes);button.replaceWith(label)
   });
  }else visual.innerHTML='<div class="gtCanvas" data-earned="'+m.earned+'">'+growthTree(m.level,m.earned,true)+'</div>';
  tag.textContent=(example?'Example':'Practice only')+' · '+names[n]+' / '+axes[i].label;
  quote.textContent=phrase;
  meter.innerHTML=stageMeter(m.level,m.goal);
  foot.textContent=example?(m.earned?'Goal reached · In bloom':'Goal · Delegate on two days')+' · Nothing saved':
   (m.level?treeName(m.level)+' · '+stages[m.level-1]:'No step yet')+' · Nothing saved';
  root.dataset.earned=String(m.earned);
  return m.level
 }
 function begin(on:boolean){
  personal=false;current=-1;root.hidden=!on;
  if(!on){visual.replaceChildren();quote.textContent='';return}
  draw(0)
 }
 function draw(t:number){
  if(personal||root.hidden)return;
  // Cue the recording at 5.48, 9.02 and 13.16 seconds. Leave a beat to answer.
  const step=t<5480?0:t<9020?1:t<13160?2:3;
  if(current===step)return;
  current=step;
  show(6,0,[...other,...sample.slice(0,step+1)],sample[step].text,true);
  caption.textContent=questions[step]
 }
 function answer(text:string,spoken:boolean){
  personal=true;
  const rows=collect(life,0,[{role:'user',content:text,ts:today+'T09:00:00+08:00',via:spoken?'voice':'typed'}],[]);
  const matches=Object.keys(skills).flatMap(key=>{
   const n=Number(key);
   return analyse(n,rows,today,7,{...prefs,goals:{}}).map((a,i)=>({n,i,a}))
  }).filter(({a})=>a.rows.length).sort((a,b)=>(b.a.now||0)-(a.a.now||0)||Number(b.n===6)-Number(a.n===6));
  let line:string;
  if(!matches.length){
   root.dataset.phase='reply';root.dataset.earned='false';
   tag.textContent='Practice only';quote.textContent=text;
   visual.dataset.art='tree';visual.innerHTML=growthTree(0,false,false);meter.replaceChildren();
   foot.textContent='No step counted · Nothing saved';
   line='What did you actually do? Try “I delegated a review” or “I walked for 20 minutes.”'
  }else{
   const {n,i,a}=matches[0];
   const level=show(n,i,rows,text,false);
   line=level===1?'You learned about '+a.label.toLowerCase()+'. Where could you try it?':
    level===2?'That’s practice. What would applying it look like?':
    level===3?'That counts as one day of '+a.label.toLowerCase()+'. Another day would bring flowers.':
    'That sounds like a hurdle. What made it difficult?'
  }
  caption.textContent=line;return line
 }
 return {begin,draw,answer,personal:()=>personal}
}
