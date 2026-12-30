import {icon,names} from './craft';
import {guideMic} from './guideMic';
import {mountThoughtBoard} from './thoughtBoard';
import {rooms,installRooms} from './worldPortal';

export function boardWords(raw:string):string|undefined{
 const match=raw.trim().match(/^(?:(?:can you|please) )?(?:(?:open|show|draw|start|use|map (?:this|it) (?:on|to)) (?:me )?(?:(?:my|a|the) )?)?(?:(?:thought|conversation|miro|white|mind)[ -]?)?board(?:[.,:!\s-]+(.*))?$/is);
 if(match&&!/^(?:(?:please|can you) )?(?:(?:open|show|draw|start|use) (?:me )?(?:(?:my|a|the) )?)?board\s+\w/i.test(raw.trim()))return match[1]?.trim()||'';
 // A clear statement with several contact details is worth previewing. No
 // writes until the person and the destination have both been reviewed.
 if(!raw.includes('?')&&/^[A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’-]+){0,2} is my (?:friend|sister|brother|mentor|colleague|client|partner)\b/u.test(raw.trim())&&/\b(?:birthday|introduced me to|favou?rite dish)\b/i.test(raw))return raw.trim();
 const thought=raw.trim().match(/^(?:please )?(?:map this out|map this|put this on (?:my |the )?board|draw a mind ?map (?:of|for))\b[.,:!\s-]*(.*)$/is);
 if(thought)return thought[1].trim()
}
export function worldWords(raw:string){
 const q=raw.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/^(?:can you |please )/,'');
 if(/^(?:(?:open|show|visit|enter|explore|switch to) (?:me )?(?:(?:my|the) )?)?(?:immersive(?: mode| world)?|3d (?:gallery|world)|my (?:realm|world)s?|all (?:the )?realms)$/.test(q))return -1;
 const match=q.match(/^(?:take me (?:to|into)|bring me (?:to|into)|enter|visit|explore|open|show me) (?:my |the )?(.+)$/);
 if(!match)return;
 if(/^(?:business (?:room|realm|in 3d)|board room)$/.test(match[1]))return 8;
 const n=rooms.findIndex((room,n)=>[room.toLowerCase(),names[n].toLowerCase()+' realm',names[n].toLowerCase()+' in 3d',names[n].toLowerCase()+' room'].includes(match[1]));
 return n>=0?n:undefined
}
export function deskBoard(ctx:any,initial:string,consumed=false){
 installRooms();
 const dialog=document.createElement('dialog');dialog.className='stOverlay boardDesk';dialog.setAttribute('aria-label','Conversation board');
 dialog.innerHTML='<header><h2>Conversation board</h2><button class="boardSpeak" aria-label="Speak to the board">'+icon('mic',18)+'Speak</button><button class="boardClose" aria-label="Close board">'+icon('close',20)+'</button></header><div class="boardState" role="status"></div><div class="boardMount"></div>';
 document.body.append(dialog);
 const get=(s:string)=>dialog.querySelector<HTMLElement>(s)!;
 const body=get('.boardMount'),hint=get('.boardState'),mic=get('.boardSpeak') as HTMLButtonElement;
 let busy=false,recording=false;
 const dispose=mountThoughtBoard(body,{...ctx,openSavedNote:(id:string)=>{leave(true);ctx.openSavedNote(id)}},initial);
 const source=body.querySelector<HTMLTextAreaElement>('.tbSource')!;
 const recorder=guideMic({api:ctx.api,native:ctx.native,level:()=>{},phase(state){
  busy=state!=='idle';recording=state==='recording';mic.disabled=busy&&!recording;
  mic.innerHTML=recording?icon('tick',17)+'Finish':icon('mic',18)+'Speak';
  hint.textContent=state==='recording'?'Listening. Pause to add your words.':state==='processing'?'Transcribing…':state==='opening'?'Opening microphone…':'';
  body.inert=busy
 },result(line){
  if(!dialog.open||source.readOnly||!line.trim())return;
  source.value=[source.value.trim(),line.trim()].filter(Boolean).join('\n');
  source.dispatchEvent(new Event('input',{bubbles:true}))
 },error(message){if(dialog.open)hint.textContent=message}});
 mic.onclick=()=>{
  if(recording){recorder.finish();return}
  if(!busy&&!source.readOnly){ctx.speech.stop();recorder.start()}
 };
 const refresh=()=>{mic.hidden=source.readOnly||!navigator.mediaDevices?.getUserMedia};
 const observer=new MutationObserver(refresh);observer.observe(source,{attributes:true,attributeFilter:['readonly']});refresh();
 function leave(force=false){
  if(!force&&body.dataset.saving==='1'){hint.textContent='Finishing the save…';return}
  if(!force&&body.dataset.dirty==='1'&&!confirm('Leave this board? Unsaved edits will be discarded.'))return;
  recorder.cancel();observer.disconnect();dispose();dialog.close();dialog.remove();
  if(consumed&&body.dataset.dirty==='0'&&/^(Saved|Open index)$/.test(body.querySelector('[data-tb=save]')?.textContent||''))ctx.clearSource()
 }
 get('.boardClose').onclick=()=>leave();
 dialog.oncancel=e=>{e.preventDefault();leave()};
 dialog.showModal();
 if(!matchMedia('(pointer:coarse)').matches)source.focus({preventScroll:true});
 return ()=>leave(true)
}
