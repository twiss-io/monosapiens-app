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
type Tool=[action:string,title:string,glyph:string,keywords:string];
type Group=[title:string,glyph:string,items:Tool[]];

const coach:Tool=['coach','Plan my day','rise','season set goals focus coach guided daily plan get started'];
const everyday:Tool[]=[
 ['calendar','Calendar','calendar','event schedule appointment today'],
 ['rec-tasks','Tasks','check','follow up reminder to do priorities'],
 ['rec-journal','Journal','pen','check in diary today reflection write'],
 ['rec-people','People','people','contacts follow up message address book'],
 ['meeting','Meeting','mic','record audio transcript summary minutes'],
 ['tools-chat','All chats','chat','conversations history topics search messages']
];
const personal:Tool[]=[
 ['guide-profile','My profile','people','name time zone preference focus onboarding'],
 ['tools-settings','Settings','sliders','setup access health usage appearance preferences reading size permissions microphone voice notifications account sign in sign out logout']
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

// A small engraved sunrise echoes the overview clock. No external assets.
const horizon='<svg viewBox="0 0 140 70" class="ltHorizon" aria-hidden="true" fill="none">'+
 '<defs><radialGradient id="ltLight"><stop stop-color="#ffe8bd" stop-opacity=".25"/><stop offset="1" stop-color="#e4bb86" stop-opacity="0"/></radialGradient></defs>'+
 '<ellipse cx="72" cy="35" rx="51" ry="35" fill="url(#ltLight)"/>'+
 '<g class="ltDawn"><path d="M56 38a16 16 0 0 1 32 0" fill="#ffe7bd"/>'+
 Array.from({length:30},(_,n)=>'<path stroke="#ffefce" stroke-width=".55" opacity=".67" transform="rotate('+(n*6-87)+' 72 38)" d="M72 20v-'+(2+6*Math.cos((n-15)*.1))+'"/>').join('')+'</g>'+
 '<path d="M0 38H140" stroke="#e9c698" stroke-width=".6"/>'+
 Array.from({length:11},(_,n)=>'<path stroke="#e9c698" stroke-width=".9" opacity="'+(.82-.065*n)+'" d="M'+(54+n+2*Math.sin(n*8))+' '+(40+n*2.2)+'h'+(35-1.6*n+7*Math.cos(n*1.6))+'"/>').join('')+'</svg>';
const normalize=(s:string)=>s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function makeTools({show,escape,btn,isTrial,isNative,isRemote,windowsSettings}:ToolsOptions){
 function directory(){
  const trial=isTrial(),native=isNative(),remote=isRemote();
  const local=windowsSettings(),canAdmin=!trial&&(!native||local)&&!remote;
  const guided=release&&native&&!trial;
  const planning:Tool[]=[
   ['guide-current-season','This season','rise','current focus priorities plans'],
   ['guide-north-star','Long-term goals','star','north star purpose vision direction'],
   ['pillars','Twelve pillars','sun','12 areas of life os questions progress goals'],
   ['guide-measures','Measures','sliders','time budget money overdue confirm review'],
   ['tools-chronicle','Activity history','history','chronicle milestones level streak xp check ins']
  ];
  if(guided)planning.unshift(['meet','Guided onboarding','star','start continue setup pillar questions course progress get to know me']);
  if(release)planning.unshift(['timeline','Timeline','time','day date schedule activity today']);
  const setup:Tool[]=[
   local?['cc-connections','AI models','star','provider account chatgpt keys voice background connections']:
    ['cc-connections',native?'Connection status':'Connections','open',native?'voice vault calendar status hermes':'models providers accounts'],
   release?['widgets','Browser shortcuts','open','widgets bookmark link home screen phone']:['widgets','Widgets & shortcuts','open','apple iphone android mac island widgets'],
   ['guide','Replay welcome','reset','tour onboarding introduction start again']
  ];
  if(local&&guided)planning.push(['focus','Focus insights','time','screen time activity tracking monitor distractions windows blocks concentration']);
  if(local)setup.unshift(['devices','Paired devices','shield','mobile phone pair qr code remove access']);
  if(!trial&&!remote)setup.push(['queue','Approvals','shield','requests permissions']);
  const groups:Group[]=[
   ['Goals & progress','rise',planning],
   ['Work & contacts','case',[
    ['tools-projects','Projects','folder','work progress milestones'],
    ['tools-business','Business','case','venture company companies'],
    ['rec-scan','Scan a card','camera','business name card new contact'],
    ['tools-automations','Automations','time','recurring schedule drafts jobs']
   ]],
   ['Notes & files','folder',[
    ['rec-notes','Notes','note','new note capture'],
    ['rec-files','Files','folder','uploads attachments documents'],
    ['rec-inbox','Inbox','mail','transcripts notes'],
    ['rec-memory','Memory','star','personal facts remember preferences'],
    ['recall-history','Transcripts','history','chat records saved notes conversations history voice messages recordings'],
    ['rec-knowledge','Library index','cube','knowledge inventory library sources']
   ]],
   ['Setup & access','shield',setup]
  ];
  // Deep links already reachable through Settings or Library index are
  // searchable without repeating the entire settings hierarchy on this page.
  const more:Tool[]=[
   ['rec-sources','Sources','reset','connections status'],
   ['rec-inventory','Inventory','check','records vault count'],
   ['tools-plugins',native?'Available tools':'Plugins','cube','plugins connectors mcp skills'],
   ['tools-guild',native?'Hermes':'Agent Guild','group','agent status skills']
  ];
  if(canAdmin)more.push(['cc-admin','Advanced settings','open','keys service restart security backups updates admin classic dashboard']);
  const all=[...(guided?[coach]:[]),...everyday,...groups.flatMap(([, ,items])=>items),...personal,...more];
  function tile([action,title,glyph]:Tool){
   return btn(action,mark(glyph)+'<span>'+escape(title)+'</span>','ltTile')
  }
  const classic=!canAdmin?'':'<details class="ltOriginal"><summary>Classic dashboard'+icon('down',16)+'</summary><div class="ltGrid">'+
   hudPages.map(([route,label])=>'<a class="ltLink" target="_blank" rel="noopener noreferrer" href="'+escape(hudUrl(route))+'">'+escape(label)+icon('open',15)+'</a>').join('')+'</div></details>';
  const sections=groups.map(([name,glyph,items])=>'<details class="ltSection" name="tools-group"><summary>'+mark(glyph)+
   '<span>'+name+'</span>'+icon('down',15)+'</summary><div class="ltGrid">'+items.map(tile).join('')+'</div>'+
   (items===setup?classic:'')+'</details>').join('');
  const feature=guided?btn('coach',horizon+'<span><strong>Plan my day</strong><small>What matters most today?</small></span>'+icon('next',19),'ltTile ltCoach'):'';
  show('All tools','<div class="ltCatalog"><label class="ltSearch">'+
   '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/></svg>'+
   '<input type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Find a tool…" aria-label="Find a tool" aria-controls="ltResults"></label>'+
   '<div class="ltBrowse">'+feature+'<div class="ltEveryday" role="group" aria-label="Everyday tools">'+everyday.map(tile).join('')+'</div>'+
   sections+'<div class="ltPersonal">'+personal.map(tile).join('')+'</div></div>'+
   '<div class="ltResults" id="ltResults" hidden></div><p class="ltCount" role="status" aria-live="polite"></p></div>',
   'Monosapiens','liveTools');
  const root=document.querySelector<HTMLElement>('#dialog .ltCatalog')!;
  const input=root.querySelector<HTMLInputElement>('input')!;
  const browse=root.querySelector<HTMLElement>('.ltBrowse')!;
  const results=root.querySelector<HTMLElement>('#ltResults')!;
  const count=root.querySelector<HTMLElement>('.ltCount')!;
  if(matchMedia('(pointer:fine) and (min-width:981px)').matches)input.focus({preventScroll:true});
  root.querySelectorAll('details').forEach(group=>group.addEventListener('toggle',()=>{
   if(group.open&&group.isConnected)group.scrollIntoView({block:'nearest'})
  }));
  const index=all.map(item=>({item,name:normalize(item[1]),terms:normalize(item[1]+' '+item[3])}));
  function search(){
   const term=normalize(input.value);
   results.hidden=!term;
   if(!term){results.replaceChildren();if(!browse.isConnected)results.before(browse);count.textContent='';return}
   // Keep expanded sections intact without duplicating route buttons in the dialog.
   browse.remove();
   const words=term.split(' ');
   const score=(name:string)=>name===term?0:name.startsWith(term)?1:name.includes(term)?2:3;
   const found=index.filter(t=>words.every(word=>t.terms.includes(word))).sort((a,b)=>score(a.name)-score(b.name));
   results.innerHTML=found.map(t=>tile(t.item)).join('');
   count.textContent=found.length?found.length+(found.length===1?' result':' results'):'No matching tools. Try a shorter search.';
  }
  input.addEventListener('input',search);
  root.addEventListener('keydown',e=>{
   if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
   if(e.key==='Escape'&&input.value){
    e.preventDefault();input.value='';search();input.focus();return
   }
   if(results.hidden)return;
   const matches=Array.from(results.querySelectorAll('button'));
   if(e.key==='Enter'&&e.target===input){e.preventDefault();matches[0]?.click();return}
   if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
   const items=[input,...matches],current=items.indexOf(document.activeElement as HTMLInputElement);
   if(current<0)return;
   e.preventDefault();items[(current+items.length+(e.key==='ArrowDown'?1:-1))%items.length].focus()
  })
 }
 return {action(k:string){if(k!=='tools-all')return false;directory();return true}}
}
