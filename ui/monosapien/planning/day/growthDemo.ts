import {growthTree,stageMeter,treeName} from './growthTree';
import {analyse,type Source} from './growthEvidence';
import {readMilestones} from './growthMilestones';
import {icon} from './craft';
import style from './growthTree.css?inline';

export function treeStyle(){
 if(document.getElementById('growthTreeStyle'))return;
 const el=document.createElement('style');el.id='growthTreeStyle';el.textContent=style;document.head.append(el)
}

// A local, fictional story. It runs through the same evidence rules as a
// real review, with no profile, persistence, chat requests or calendar writes.
export function showGrowthDemo(onClose?:()=>void){
 if(document.getElementById('growthDemo'))return;
 treeStyle();
 const dialog=document.createElement('dialog');
 dialog.id='growthDemo';dialog.setAttribute('aria-label','Try Growth with a sample story');
 const rows:Source[]=[
  ['Mon','I learned about delegation in a founder workshop.'],
  ['Tue','I rehearsed a handoff with my team lead.'],
  ['Wed','I delegated the first client review to Mei.'],
  ['Fri','I delegated the next client review to Mei.']
 ].map(([,text],i)=>({text,source:'Sample',kind:'chat',day:'2026-12-'+[14,15,16,18][i]}));
 const days=['Monday','Tuesday','Wednesday','Friday'];
 const headings=['Let your team lead.','You rehearsed the handoff.','The first handoff.','Two reviews handed over.'];
 const reason=[
  'The next client review is coming up. How could Mei take the lead?',
  'Practice gave the tree branches. Now there’s a real decision to hand over.',
  'The canopy opens with the first real handoff. What happens on the next call?',
  'You handed off two reviews on separate days. What would you like to do with the time you got back?'
 ];
 const steps=['Rehearse the handoff','Let Mei lead a review','Hand off a second review'];
 let step=0,goal=4;
 const draw=()=>{
  const story=rows.slice(0,step+1);
  const axes=analyse(6,story,'2026-12-18',7,{goals:{0:goal},quiet:[],omitted:[]});
  const m=readMilestones({today:'2026-12-18'},6,axes,-1)[0];
  dialog.dataset.level=String(m.level);
  dialog.innerHTML='<header><span>'+icon('rise',18)+' Growth demo</span><button type="button" data-demo="done">Close '+icon('close',16)+'</button></header>'+
   '<div class="gtDemoMain"><section class="gtCanvas" data-earned="'+m.earned+'">'+growthTree(m.level,m.earned,true)+
    '<div class="gtLegend">'+(m.earned?'✦ &nbsp; Goal reached · ':'')+treeName(m.level)+'</div></section>'+
   '<section class="gtCopy"><small>Career &nbsp; / &nbsp; Delegation</small><div aria-live="polite"><h2>'+headings[step]+'</h2>'+
    '<div class="gtSample"><span>'+days[step]+' · Sample voice note</span>“'+story[step].text+'”</div>'+
    stageMeter(m.level,m.goal)+'<p>'+reason[step]+'</p></div>'+
    (step===0?'<div class="gtChoose">My goal <div role="group" aria-label="Sample target">'+[3,4].map(g=>'<button type="button" data-goal="'+g+'" aria-pressed="'+(g===goal)+'">'+(g===3?'Try once':'Two days')+'</button>').join('')+'</div></div>':'')+
    '<div class="gtNav">'+(step>0?'<button type="button" data-demo="'+(step===3?'again':'back')+'">'+(step===3?'Replay':'Back')+'</button>':'')+
    '<button type="button" class="gtNext" data-demo="'+(step===3?'done':'next')+'">'+(steps[step]||'Done')+icon('next',16)+'</button></div>'+
    '<footer>Sample only · Nothing is saved</footer></section></div>';
 };
 const previous=document.activeElement as HTMLElement|null;
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 dialog.addEventListener('close',()=>{
  dialog.remove();
  if(previous?.isConnected)previous.focus({preventScroll:true});
  onClose?.()
 },{once:true});
 dialog.onclick=e=>{
  const b=(e.target as Element).closest<HTMLButtonElement>('button');
  if(!b)return;
  const action=b.dataset.demo;
  if(action==='done'){dialog.close();return}
  if(b.dataset.goal)goal=Number(b.dataset.goal);
  else step=action==='again'?0:action==='back'?step-1:step+1;
  draw();
  dialog.querySelector<HTMLButtonElement>(b.dataset.goal?'[aria-pressed=true]':'.gtNext')?.focus({preventScroll:true});
  dialog.scrollTop=0
 };
 draw();document.body.append(dialog);dialog.showModal()
}
