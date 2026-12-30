import {names} from './craft';
import {hasGrowth} from './growthEvidence';

// A personal progress request may not name a pillar. Prefer the area the
// user was working on, then a measured area. Never imply growth from silence.
export function progressArea(query:string,current?:number,priority?:number){
 const line=query.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/^(?:please |can you |could you )+/,'');
 const plain=line.replace(/^(?:show(?: me)? |check |review )?(?:my |the )?/,'');
 const match=plain.match(/^(?:(?:how (?:am i (?:doing|progressing)|have i been (?:doing|progressing)|have i progressed)|how(?:’s|'s| is) my (?:progress|growth)|(?:progress|growth)(?: report| review)?)(?: (?:in|on|with|for) ([a-z]+))?|([a-z]+) (?:progress|growth))$/);
 if(!match)return -1;
 const named=match[1]||match[2];
 if(named)return names.findIndex((name,n)=>hasGrowth(n)&&name.toLowerCase()===named);
 return current!=null&&hasGrowth(current)?current:priority!=null&&hasGrowth(priority)?priority:6
}

// Keep the one real form inside the dialog's focus trap. CSS places it next
// to the work on large screens and below the work on a narrow display.
type Line={role:'you'|'guide',text:string};
const threads=new WeakMap<HTMLElement,Line[]>();
const laneOf=(node:Element)=>node.closest<HTMLElement>('.spTalk,.psAsk,.reflectionTalk,.pdChat,.cpInput');
function label(sheet:HTMLElement){
 if(sheet.classList.contains('strategyPanel'))return '90-day plan';
 if(sheet.classList.contains('isReflection'))return 'Daily reflection';
 if(sheet.classList.contains('pillarDraft'))return 'Goal draft';
 if(sheet.classList.contains('careerPanel'))return 'Career';
 const name=names[Number(sheet.dataset.pillar)];
 return name==='Time'?'Day planner':name||'Your conversation'
}
// Keep the latest exchange in view without showing the tail of an older
// message. The full thread stays scrollable, including a long last reply.
function fitThread(log:HTMLElement){
 log.style.height='';
 const last=log.lastElementChild as HTMLElement|null;
 if(!last||!log.clientHeight||!matchMedia('(min-width:981px)').matches)return;
 const max=log.clientHeight;
 if(log.scrollHeight>max){
  const end=last.offsetTop+last.offsetHeight;
  let first=last;
  while(first.previousElementSibling){
   const prev=first.previousElementSibling as HTMLElement;
   if(end-prev.offsetTop>max)break;
   first=prev
  }
  log.style.height=Math.min(max,end-first.offsetTop+2)+'px'
 }
 // The reversed flex column pins its bottom edge at zero, including
 // while a resize rewraps text before the observer can refit the rows.
 log.scrollTop=0
}
export function laneNote(node:Element,text:string,who:Line['role']='guide',partial=false){
 const lane=laneOf(node),sheet=lane?.closest<HTMLElement>('.sheet');
 const log=lane?.querySelector<HTMLElement>('.wlLines');
 if(!sheet||!log||!text.trim()||!sheet.isConnected)return;
 const lines=threads.get(sheet)||[];
 const previous=lines.at(-1);
 if(previous?.role===who&&previous.text===text&&!log.dataset.partial&&log.childElementCount)return;
 if(log.dataset.partial&&previous?.role==='guide'&&who==='guide')lines.pop();
 lines.push({role:who,text});
 if(lines.length>8)lines.shift();
 threads.set(sheet,lines);
 if(partial)log.dataset.partial='1';else delete log.dataset.partial;
 log.replaceChildren(...lines.map(({role,text},index)=>{
  const item=document.createElement('p');
  // Keep chronological DOM and reading order, with the latest row last.
  item.style.order=String(-index);
  item.className=role==='guide'?'wlReply':'wlUser';
  item.textContent=text;
  return item
 }));
 fitThread(log)
}
export function mountLane(root:HTMLElement){
 const lane=laneOf(root),sheet=lane?.closest<HTMLElement>('.sheet');
 if(!lane||!sheet||!lane.closest('#dialog')||lane.closest('.psPreview'))return;
 lane.classList.add('workLane');
 lane.querySelector('.wlHistory')?.remove();
 const history=document.createElement('div'),heading=document.createElement('div'),log=document.createElement('div');
 history.className='wlHistory';heading.className='wlLabel';log.className='wlLines';
 heading.textContent=label(sheet);log.setAttribute('role','log');log.setAttribute('aria-label','Current conversation');
 history.append(heading,log);lane.prepend(history);
 let width=0,limit='';
 new ResizeObserver(()=>{
  const max=getComputedStyle(log).maxHeight;
  if(width===log.clientWidth&&limit===max)return;
  width=log.clientWidth;limit=max;
  fitThread(log)
 }).observe(log);
 const lines=threads.get(sheet);
 if(lines?.length){
  const last=lines.pop()!;
  laneNote(root,last.text,last.role)
 }
 // Focus on the input for the next turn without stealing the cursor from
 // a person editing a date, number or note on the right.
 const input=lane.querySelector('input');
 if(input)input.setAttribute('aria-label','Your answer')
}
export function panelTyping(e:KeyboardEvent,dialog:HTMLElement){
 if(dialog.hidden||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.key.length!==1||!e.key.trim())return;
 const focus=document.activeElement;
 if(focus?.closest('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"]'))return;
 const box=dialog.querySelector<HTMLInputElement>('.workLane .guideEntry input');
 if(!box||box.readOnly||box.disabled||!box.getClientRects().length||box.closest('[inert],[hidden]')||window.getSelection()?.toString())return;
 box.focus({preventScroll:true})
}
