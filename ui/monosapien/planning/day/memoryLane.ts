// Enter only on an explicit visit. A journal entry, daily check-in or
// assistant message must never bring up the 3D scene on its own.
export {companyCandidate,reviewPortfolio} from './portfolioBridge';
export {createFirstWeek} from './firstWeek';
export {ideaBoard} from './laneRecords/ideaBoard.js';
export {noteRequest} from './laneRecords/boardData.js';
export {openArchive} from './laneRecords/archive.js';
export {openRecords} from './laneRecords/records.js';
export {desktopRequest} from './laneRecords/request.js';
export const lanePillars=['faith','identity','health','time','people','learning','career','brand','work','finance','lifestyle','legacy'] as const
import {roomMapRequest} from './laneRecords/roomData.js'
export {dashboardRequest} from './laneRecords/dashboardRequest.js'
export type LaneRoom='lane'|'tour'|'map'|'meditation'|typeof lanePillars[number]
export function laneRequest(text:string):LaneRoom|undefined{
 const command=text.trim().toLowerCase().replace(/[.?!,]+$/,'').replace(/\s+/g,' ').replace(/^(?:could you |can you )?(?:please )?/,'')
 if(roomMapRequest(command))return 'map'
 if(/^(?:(?:tour|show me around|take me on a tour of) (?:my |the )?(?:atrium|memory lane)|(?:start|open|show me) (?:a |an |the )?(?:guided |12 |twelve )?(?:room|atrium|memory lane) tour|show me around (?:all )?(?:12|twelve) rooms)$/.test(command))return 'tour'
 if(/^(?:i want to |let.s |start |open |take me to )?(?:a )?(?:meditate|meditation|quiet time)(?: mode| session)?$/.test(command))return 'meditation'
 const visit=command.match(/^(open|enter|visit|show(?: me)?|take me (?:in)?to|bring me to|go to|walk (?:me )?(?:down|to|into)) (?:my |the )?(.+?)(?: please)?$/)
 if(!visit)return
 const [,verb,place]=visit
 if(place==='atrium'||place==='memory lane')return 'lane'
 if(place==='sanctuary'||place==='faith sanctuary')return 'faith'
 if(place==='learning gallery'||place==='certificate wall')return 'learning'
 if(/^(?:career gallery|career ladder|career staircase|sky gallery)$/.test(place))return 'career'
 if(/^(?:work boardroom|boardroom|company map|my companies|companies|work map)$/.test(place))return 'work'
 // Opening a pillar or retrieving its records stays in the executive UI.
 if(!place.endsWith(' room')&&/^(?:open|show|go to)/.test(verb))return
 const pillar=place.replace(/ room$/,'')
 return lanePillars.find(key=>key===(pillar==='business'?'work':pillar))
}
type Options={
 valid:()=>boolean
 context:()=>{today:string,goal:string,name:string,workspace:string,folders:Record<string,string>,returnChat?:boolean,focus?:{key:LaneRoom,id:string},dashboard?:{room:string,query:string}}
 resumeVoice?:boolean
 send:(text:string,guidance?:object)=>Promise<string|undefined>
 exit:(changed:boolean,failed:boolean,rooms:string[])=>void
}
export function visitLane(room:LaneRoom,options:Options){
 const holder=document.createElement('dialog'),frame=document.createElement('iframe');
 holder.id='memoryLane';
 holder.setAttribute('aria-label','The Atrium');
 holder.style.cssText='position:fixed;inset:0;margin:0;border:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;background:#0d0c0b;overflow:hidden';
 const base='/hud/cockpit/memory-lane.html';
 frame.title='The Atrium';
 frame.src=base+(room==='lane'?'':'#'+room);
 frame.allow='microphone \'self\'; camera \'self\'; fullscreen \'self\'';
 frame.style.cssText='display:block;border:0;width:100%;height:100%;background:#0d0c0b;color-scheme:dark';
 if(!matchMedia('(prefers-reduced-motion:reduce)').matches)holder.animate(
  [{opacity:0,transform:'scale(.975)'},{opacity:1,transform:'scale(1)'}],
  {duration:370,easing:'cubic-bezier(.23,.78,.32,1)'}
 );
 // A full-screen iframe may report zero for the host phone's cutouts.
 // Pass only lengths, and let each overlay take the larger inset once.
 const probe=document.createElement('div');
 probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;box-sizing:content-box;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
 holder.append(probe);
 function syncInsets(){
  const root=frame.contentDocument?.documentElement;
  if(!root||!holder.isConnected)return;
  const style=getComputedStyle(probe);
  for(const edge of ['top','right','bottom','left']){
   root.style.setProperty('--host-'+edge,style.getPropertyValue('padding-'+edge));
  }
 }
 const insets=new ResizeObserver(syncInsets);
 insets.observe(probe,{box:'border-box'});
 frame.addEventListener('load',syncInsets);
 const origin=location.origin,seen=new Set<string|number>();
 const changes=new Set<string>();
 let ready=false,changed=false,closed=false,sending=false;
 // Only the single frame opened by a completed hands-free turn may
 // continue. A reload, timeout or visibility change cancels the handoff.
 const handoffUntil=performance.now()+18000;
 let handoff=options.resumeVoice===true&&!document.hidden;
 const cancelHandoff=()=>{handoff=false};
 document.addEventListener('visibilitychange',cancelHandoff);
 const timeout=window.setTimeout(()=>finish(true),20000);
 function finish(failed=false){
  if(closed)return;
  closed=true;
  insets.disconnect();frame.removeEventListener('load',syncInsets);
  window.clearTimeout(timeout);
  window.removeEventListener('message',receive);
  document.removeEventListener('visibilitychange',cancelHandoff);
  holder.close();holder.remove();options.exit(changed,failed,[...changes].reverse())
 }
 function active(){
  return !closed&&holder.open&&options.valid()&&frame.contentWindow?.location.pathname===base
 }
 function post(packet:object){
  if(active())frame.contentWindow?.postMessage(packet,origin)
 }
 async function receive(event:MessageEvent){
  if(event.origin!==origin||event.source!==frame.contentWindow||!active())return;
  const {type,id,text}=event.data||{};
  if(type==='ms-lane:close'){finish();return}
  if(type==='ms-lane:ready'){
   window.clearTimeout(timeout);ready=true;
   const resumeVoice=handoff&&!document.hidden&&performance.now()<handoffUntil;
   handoff=false;
   post({type:'ms-lane:context',desktop:true,...options.context(),resumeVoice});
   return
  }
  if(!ready)return;
  if(type==='ms-lane:changed'){
   changed=true;
   const key=event.data.room;
   if(lanePillars.includes(key)){changes.delete(key);changes.add(key)}
   return
  }
  if(type!=='ms-lane:ask'||document.hidden||typeof text!=='string'||!text.trim()||
     !(typeof id==='string'&&id.length<=100||Number.isSafeInteger(id))||seen.has(id))return;
  seen.add(id);
  const warn=(text:string)=>post({type:'ms-lane:reply',id,error:true,text});
  if(sending){warn('Please wait for the previous reply.');return}
  if(text.length>16000){warn('This is too long for one message. Try sending a shorter question.');return}
  sending=true;
  try{
   const g=event.data.guidance;
   // Preserve the original message in shared Chat; observations belong to
   // this one turn. The server independently validates each summary field.
   const guidance=g?.version===1&&['discuss','listen'].includes(g.room?.mode)&&
     (!g.pillar||lanePillars.some(k=>k===String(g.pillar).toLowerCase()))?
     {version:1,pillar:g.pillar,room:g.room,topic:g.topic}:undefined;
   const reply=await options.send(text.trim(),guidance);
   if(reply)post({type:'ms-lane:reply',id,text:reply});
   else warn('No reply came back. Check Chat before sending again.')
  }catch{warn('The conversation is busy. Return to Overview to check your messages.')}
  finally{sending=false}
 }
 holder.oncancel=e=>{e.preventDefault();if(!ready)finish()};
 frame.onerror=()=>finish(true);
 window.addEventListener('message',receive);
 holder.append(frame);document.body.append(holder);holder.showModal();frame.focus();
 return ()=>finish()
}
