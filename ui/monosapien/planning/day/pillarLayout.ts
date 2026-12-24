import {names} from './craft';

const labels={default:'Overview',goals:'Goals first',activity:'Activity first'} as const;
type Mode=keyof typeof labels;
const modes=Object.keys(labels) as Mode[];
const valid=(index:number)=>Number.isInteger(index)&&index>=0&&index<names.length;
const isMode=(mode:unknown):mode is Mode=>modes.includes(mode as Mode);
const pillar=new RegExp('\\b('+names.join('|')+')\\b','gi');

// Only literal display commands should rearrange an actual dashboard. A
// mention of a goal in a reflection or asking for a list is not an edit.
export function layoutIntent(text:string,current?:number):{index:number,mode:Mode}|null {
 let index=current,mentions=0;
 let phrase=text.toLowerCase().trim().replace(/[.,?!:;–—-]/g,' ')
  .replace(/\b(?:the|my|this|please|your)\b/g,' ')
  .replace(/\s+/g,' ').trim().replace(/^(?:can|could|would|will) you /,'')
  .replace(pillar,match=>{mentions++;index=names.findIndex(n=>n.toLowerCase()===match);return '@'});
 if(index==null||!valid(index)||mentions>1)return null;
 phrase=phrase.replace(/@(?:’s|'s)?(?: pillar)?(?: dashboard)?/g,'@')
  .replace(/(?:layout|view) (?:of|for|in|on) @/g,'@ layout')
  .replace(/^(?:(?:in|on|for) )?@ /,'')
  .replace(/ (?:in|on|for|under) @(?: layout)?$/,'')
  .replace(/ @ /g,' ').replace(/ @$/,'')
  .replace(/\b(?:dashboard|view|pillar)\b/g,'layout')
  .replace(/\b(?:at|to) (?:the )?top$/,'first');
 if(/^(?:restore|reset) layout(?: to default)?$/.test(phrase))return {index,mode:'default'};
 const parts=phrase.match(/^(?:(?:put|show|place|bring|move|display|make|set|switch|change|update) (?:layout )?(?:to )?|layout (?:to )?)?(goals? first|activity first|notes first|default(?: layout)?)(?: layout)?$/);
 if(!parts)return null;
 return {index,mode:parts[1].startsWith('goal')?'goals':parts[1].startsWith('default')?'default':'activity'};
}

let scope='';
const memory=new Map<number,Mode>();
const active=new WeakMap<HTMLElement,(mode:Mode)=>void>();
export function configurePillarLayouts(profile:{id?:string;alias?:string}|null) {
 // Keep raw profile details, goals and record names out of localStorage.
 const identity=String(profile?.id||profile?.alias||'').trim();
 let key=2166136261;
 for(const c of identity)key=Math.imul(key^c.charCodeAt(0),16777619);
 const next=identity?'ms.pillarLayout.v1.'+(key>>>0).toString(36)+'.':'';
 if(scope!==next||!profile)memory.clear();
 scope=next;
}
function saved(index:number):Mode {
 if(memory.has(index))return memory.get(index)!;
 if(scope)try{
  const mode=localStorage.getItem(scope+index);
  if(isMode(mode))return mode;
 }catch{/* Restricted webviews still support the current session. */}
 return 'default';
}
export function setPillarLayout(index:number,mode:string):void {
 if(!valid(index)||!isMode(mode))return;
 memory.set(index,mode);
 if(scope)try{
  if(mode==='default')localStorage.removeItem(scope+index);
  else localStorage.setItem(scope+index,mode);
 }catch{/* Keep this session's preference. */}
 if(typeof document!=='undefined')document.querySelectorAll<HTMLElement>('.psSheet[data-pillar="'+index+'"] .psView').forEach(view=>active.get(view)?.(mode));
}

// Move the live panels in reading order. Keep instrument state, expanded
// notes and their event listeners intact when switching by voice or tap.
export function mountPillarLayout(root:HTMLElement,index:number) {
 const find=(key:string)=>root.querySelector<HTMLElement>(':scope > .'+key+', :scope > .psAside > .'+key);
 const focus=find('psFocus'),goal=find('psGoal'),activity=find('psActivity'),actions=find('psActions');
 if(!focus||!goal||!activity||!actions||find('psLayouts'))return;
 const hidden=goal.hidden;
 const slots=[goal,activity,actions].map(section=>{
  const anchor=document.createComment(section.className);
  section.before(anchor);
  return {section,anchor};
 });
 const group=document.createElement('div');
 group.className='psLayouts';
 group.setAttribute('role','group');
 group.setAttribute('aria-label',names[index]+' dashboard layout');
 const buttons=modes.map(mode=>{
  const button=document.createElement('button');
  button.type='button';
  button.textContent=labels[mode];
  button.dataset.layoutMode=mode;
  button.onclick=()=>setPillarLayout(index,mode);
  group.append(button);
  return button;
 });
 focus.before(group);
 const apply=(mode:Mode)=>{
  if(root.dataset.layout!==mode||!group.querySelector('[aria-pressed]')){
   slots.forEach(({section,anchor})=>anchor.after(section));
   goal.hidden=mode==='goals'?false:hidden;
   if(mode!=='default')focus.before(mode==='goals'?goal:activity,actions);
   root.dataset.layout=mode;
   buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layoutMode===mode)));
  }
 };
 active.set(root,apply);
 apply(saved(index));
}
