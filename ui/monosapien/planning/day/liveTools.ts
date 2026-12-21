import {icon} from './craft';
import {release} from './release';
import {hudPages,hudUrl} from './adminRoutes';

type ToolsOptions = {
  api:(path:string)=>Promise<any>
  show:(title:string,body:string,tag:string,cls:string)=>void
  escape:(text:string)=>string
  btn:(action:string,html:string,cls:string)=>string
  item:(action:string,title:string,detail:string,glyph?:string,lead?:string)=>string
  small:(action:string,title:string,glyph?:string)=>string
  tone:(text:string)=>string
  isTrial:()=>boolean
  isNative:()=>boolean
  isRemote:()=>boolean
  windowsSettings:()=>boolean
  main?:unknown
  handle?:unknown
};
const sections:[string,string[][]][]=[
 ['Plan your day',[
  ['calendar','Calendar','calendar','event schedule appointment today'],
  ...(release?[['timeline','Timeline','time','date day schedule activity']]:[]),
  ['rec-tasks','Tasks','check','follow up reminder to do'],
  ['rec-people','People','people','contacts follow up message'],
  ['meeting','Meeting','mic','record audio transcript summary'],
  ['rec-scan','Scan a card','camera','business name card contact'],
  ['rec-journal','Journal','pen','check in diary today']
 ]],
 ['Your workspace',[
  ['tools-chat','All chats','chat','conversation history topic'],
  ['tools-projects','Projects','folder','progress milestones'],
  ['tools-business','Business','case','ventures companies'],
  ['tools-automations','Automations','time','schedule recurring drafts jobs'],
  ['rec-knowledge','Knowledge','cube','inventory library sources'],
  ['rec-notes','Notes','note','new note']
 ]],
 ['Life OS',[
  ['pillars','Twelve pillars','sun','goals areas questions'],
  ['guide-measures','Measures','sliders','time budget money overdue confirm review'],
  ['tools-chronicle','Chronicle','history','activity milestones level streak xp'],
  ['guide-profile','My profile','people','name preferences focus welcome onboarding'],
  ['guide-north-star','North Star','star','vision priorities'],
  ['guide-current-season','This season','rise','current priorities']
 ]],
 ['Library',[
  ['rec-inbox','Inbox','mail','transcript'],
  ['rec-files','Files','folder','upload attachment documents'],
  ['rec-memory','Memory','star','personal facts'],
  ['rec-sources','Sources','reset','connections'],
  ['rec-inventory','Inventory','check','records vault'],
  ['recall-history','Conversations','history','main chat voice messages transcript history']
 ]],
 ['Manage',[
  ['tools-settings','Settings','sliders','health usage backups preferences voice appearance updates account sign in sign out permissions'],
  ['cc-admin','Advanced settings','open','keys service restart security backups updates models provider admin dashboard'],
  ['tools-plugins','Plugins','cube','connectors mcp skills tools'],
  ['tools-guild','Agent Guild','group','skills agents'],
  ['cc-connections','Connections','open','models providers account'],
  ['queue','Approvals','shield','requests permissions'],
  release?['widgets','Browser shortcuts','open','bookmark link home screen']:['widgets','Widgets & shortcuts','open','apple iphone android mac island widgets'],
  ['guide','Replay welcome','reset','tour onboarding introduction']
 ]]
];
const marks:Record<string,string>={
  people:'M16 21v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M13 7a3.5 3.5 0 1 0-7 0 3.5 3.5 0 1 0 7 0m4-3q5 3.5 0 7m0 3q4 1 4 7',
  history:'M3 4v5h5M3 9a9 9 0 1 1 .5 7M12 7v5l4 2',
  case:'M3 7h18v13H3zM8 7V4h8v3M3 11q9 5 18 0M12 12v4',
  folder:'M3 5h7l2 3h9v12H3zM3 11h18',
  chat:'M3 4h18v13H9l-6 4zM7 9h10M7 13h7',
  group:'M15 8a3 3 0 1 0-6 0 3 3 0 1 0 6 0M6 20v-1a6 6 0 0 1 12 0v1M5 7a2 2 0 0 0 0 4M2 18a4 4 0 0 1 3-4M19 7a2 2 0 0 1 0 4M22 18a4 4 0 0 0-3-4',
  cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M8 5l9 5',
  sliders:'M3 7h4m5 0h9M3 17h10m5 0h3M12 7a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0m6 10a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0'
};
function mark(name:string){
  return marks[name]?'<svg class="ico" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+marks[name]+'"/></svg>':icon(name,19);
}

export function makeTools({show,escape,btn,isTrial,isNative,isRemote,windowsSettings}:ToolsOptions){
 function directory(){
  const trial=isTrial(),native=isNative(),remote=isRemote();
  const local=windowsSettings(),canAdmin=!trial&&(!native||local)&&!remote;
  const groups=sections.map(([label,items])=>'<section class="ltSection"><h3>'+label+'</h3><div class="ltGrid">'+
   items.filter(([action])=>action==='cc-admin'?canAdmin:action!=='queue'||!(trial||remote)).map(([action,title,glyph,extra])=>{
    if(native&&action==='tools-settings')extra=local?extra+' models providers api keys':'profile voice reading size permissions microphone account sign in sign out';
    if(native&&action==='tools-plugins'){title='Available tools';extra='memory meeting card'}
    if(native&&action==='tools-guild'){title='Hermes';extra='chat agent status'}
    if(native&&action==='cc-connections'){
     if(local){title='AI models';extra+=' keys voice background cloud connections'}
     else extra='status voice vault calendar';
    }
    return btn(action,mark(glyph)+'<span>'+title+'</span>','ltTile').replace('<button ','<button data-find="'+escape((title+' '+extra).toLowerCase())+'" ');
   }).join('')+'</div></section>').join('');
  const links=!canAdmin?'':'<details class="ltOriginal"><summary>Classic dashboard'+icon('down',16)+'</summary><div class="ltGrid">'+
   hudPages.map(([route,label])=>'<a class="ltLink" target="_blank" rel="noopener noreferrer" href="'+escape(hudUrl(route))+'">'+label+icon('open',15)+'</a>').join('')+'</div></details>';
  show('All tools','<div class="ltCatalog"><label class="ltSearch">'+
   '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/></svg>'+
   '<input type="search" autocomplete="off" placeholder="Find a tool…" aria-label="Find a tool"></label>'+groups+
   '<p class="body" id="ltNone" hidden>No matches. Try another word.</p>'+links+'</div>',native?'Monosapien · Windows':!release&&trial?'Windows trial':'Monosapien','liveTools');
  const input=document.querySelector<HTMLInputElement>('#dialog .ltSearch input')!;
  input.addEventListener('input',()=>{
   const term=input.value.trim().toLowerCase();
   const root=input.closest('.ltCatalog')!;
   root.querySelectorAll<HTMLElement>('[data-find]').forEach(b=>b.hidden=!b.dataset.find!.includes(term));
   root.querySelectorAll<HTMLElement>('.ltSection').forEach(s=>s.hidden=!s.querySelector('[data-find]:not([hidden])'));
   root.querySelector<HTMLElement>('#ltNone')!.hidden=!!root.querySelector('.ltSection:not([hidden])');
  });
  input.addEventListener('keydown',e=>{
   if(e.key==='Enter')input.closest('.ltCatalog')!.querySelector<HTMLButtonElement>('[data-find]:not([hidden])')?.click()
  })
 }
 return {action(k:string){if(k!=='tools-all')return false;directory();return true}}
}
