import {icon} from './craft';
import {release} from './release';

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
  guidedSetup:()=>boolean
  hasPlan:()=>boolean
  main?:unknown
  handle?:unknown
};
type Tool=[action:string,title:string,glyph:string,hint:string,keywords?:string];
type Group=[title:string,glyph:string,items:Tool[]];

// A tool has one route and one plain-language explanation. The search index
// covers shortcuts as well as things a person would say before learning the names.
const invite:Tool=['meet','Make my first plan','rise','Pick one thing. I’ll help you find time for it.','plan day week start here begin onboarding get started guide set goal'];
const coach:Tool=['coach','Review my plan','rise','See what’s next or choose another step.','season this week coach plan my day focus goal progress start get started first begin'];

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

// Keep search and descriptions together so a device only advertises actions
// that actually work there. Never index personal data or persist a search.
export function makeTools({show,escape,btn,isTrial,isNative,isRemote,windowsSettings,guidedSetup,hasPlan}:ToolsOptions){
 // Back to All tools should return to the item that opened the sheet.
 // Only keep a position during this dialog, never across close or sign-in.
 let position:{action:string,query:string,group:number}|undefined;
 const dialog=document.getElementById('dialog')!;
 const forget=new MutationObserver(()=>{
  if(dialog.hidden||dialog.querySelector('.sessionSheet')){
   position=undefined;forget.disconnect()
  }
 });
 function directory(){
  const previous=dialog.hidden?undefined:position;
  position=undefined;forget.disconnect();
  const trial=isTrial(),native=isNative(),remote=isRemote(),local=windowsSettings();
  const canAdmin=!trial&&(!native||local)&&!remote;
  const guided=guidedSetup(),returning=guided&&hasPlan();
  const lead=returning?coach:invite;
  const everyday:Tool[]=[
   ['calendar','Check my calendar','calendar',native?remote?'View events. Make changes on your PC.':'See or add events in Monosapiens.':'See what’s coming up.','schedule appointment book event meeting today'],
   ['rec-tasks','Review my tasks','check','Add a priority or tick one off.','follow up reminder to do list new task priorities'],
   ['rec-journal','Write in my journal','pen','Save a reflection or revisit a day.','daily log check in diary today entry feeling gratitude reflect']
  ];
  const personal:Tool[]=[
   ['personal','Profile','people','Adjust how we interact on this device.','onboarding reminders preferences haptics vibration voice replies refresh motion replay your space'],
   ['tools-settings','Settings','sliders','Manage your account and connections.','setup access health usage appearance preferences reading size permissions microphone voice notifications account sign in sign out logout']
  ];
  const planning:Tool[]=[
   ['guide-resume','Get to know me','star','Explore one life area at a time.','continue setup onboarding pillars questions course progress start'],
   ['pillars','Twelve pillars','sun','Look at one part of your life in detail.','12 areas health career work faith learning skills finance identity people goals progress'],
   ['guide-north-star','Long-term goals','rise','Write down what you want in a few years.','north star purpose vision direction ambition'],
   ['guide-measures','Review my week','time','See logged hours and catch-ups due.','measures time budget money overdue confirm review'],
   ['tools-chronicle','Activity history','history','Look back at recent activity and check-ins.','chronicle milestones level streak xp check ins recent days']
  ];
  if(guided){
   planning.unshift(['strategy','Review priorities','rise','See what needs attention or make a 90-day plan.','challenge me strategy 90 day plan trade off priorities decisions']);
   if(returning)planning.unshift(['goal','Set another goal','rise','Choose one change and make a plan.','new add create start day']);
   // The raw current-season editor contains machine-readable plan fields.
   // Open saved plans through the planner instead.
  }else planning.unshift(['guide-current-season','This season','rise','Describe what matters most right now.','current focus priorities plans']);
  if(release)planning.push(['timeline','Timeline','time','Pick a date to see your day.','schedule activity today events calendar']);
  if(local&&guided)planning.push(['focus','Focus insights','time','Opt in to compare your focus sessions.','screen time activity tracking monitor distractions windows blocks concentration']);
  const groups:Group[]=[
   ['People & meetings','group',[
    ['rec-people','Follow up with someone','people','Add or open a contact, then tap Follow up.','people new phone number address book contacts connect message'],
    ['rec-scan','Scan a business card','camera','Take a photo and check the details before saving.','name card new contact picture camera'],
    ['meeting','Save a meeting note','mic','Record audio, paste notes or import a transcript.','summary minutes recording voice']
   ]],
   ['Chats, notes & files','folder',[
    ['tools-chat','Continue a chat','chat','Pick a day or topic, or start a new chat.','all chats conversation recent history search messages find'],
    ['rec-notes','Find or write a note','note','Save a thought or edit one you kept.','take notes add capture idea jot down new'],
    ['capture','Add a photo or file','camera','Review a picture or document before saving.','attach upload camera image pdf certificate'],
    ['rec-files','Browse files','folder','Open a folder to see saved documents.','uploads attachments find library'],
    ['rec-inbox','Inbox','mail','Review meeting notes and other saved items.','transcripts notes'],
    ['recall-history','Conversation history','history','Revisit your words and my replies.','chat records transcripts saved notes conversations voice messages recordings'],
    ['rec-memory','What I remember','star','Check or change personal details I use.','memory personal facts remember preferences forget remove delete'],
    ['rec-knowledge','Library overview','cube','See your records and connected sources.','knowledge inventory library index']
   ]],
   ['Goals & progress','rise',planning],
   ['Projects & business','case',[
    ['tools-projects','Track a project','folder','Group related tasks and follow progress.','projects new add work milestones'],
    ['tools-business','Manage a business','case','Organise ventures, brands and business units.','company companies work'],
    ['tools-automations','Automations','time',native?'Review schedules. Changes are off here.':trial?'Prepare a draft for a recurring task.':'Set up a recurring task.','recurring schedule drafts jobs']
   ]]
  ];
  // These secondary shortcuts are available in Settings, Profile and
  // the library. Don't duplicate those menus or the legacy dashboard here.
  const more:Tool[]=[
   ['guide-profile','My profile','people','Change your name, time zone or interests.','personal alias timezone preference focus onboarding'],
   ['guide','Replay welcome','reset','Watch the introduction again.','tour onboarding introduction start again'],
   ['widgets',release?'Browser shortcuts':'Widgets & shortcuts','open','Save a link to your favourite view.','apple iphone android mac island widgets bookmark link home screen phone'],
   ['rec-sources','Sources','reset','Check which services are connected.','connections status'],
   ['rec-inventory','Inventory','check','See how many records you’ve saved.','records vault count'],
   ['tools-plugins',native?'Available tools':'Plugins','cube',native&&!local?'See what works on this device.':'Browse enabled skills and services.','plugins connectors mcp skills'],
   ['tools-guild',native?'Hermes':'Agent Guild','group',native?'Check if chat is connected.':'Browse active agents.','agent status skills'],
   local?['cc-connections','AI models','star','Choose models for chat, voice and filing.','provider account chatgpt keys background connections change switch plan subscription']:
    ['cc-connections',native?'Connection status':'Connections','open',native?'Check chat, voice and calendar access.':'Review connected services.',native?'voice vault calendar status hermes connections':'models providers accounts']
  ];
  if(local)more.push(['devices','Paired devices','shield','Pair a phone or remove access.','mobile phone pair qr code link connect iphone android']);
  if(!trial&&!remote)more.push(['queue','Approvals','shield','Review requests before allowing an action.','requests permissions']);
  if(canAdmin)more.push(['cc-admin','Advanced settings','open','Open management pages in the classic dashboard.','keys service restart security backups updates admin']);
  const all=[...(guided?[lead]:[]),...everyday,...groups.flatMap(([, ,items])=>items),...personal,...more];
  function tile([action,title,glyph,hint]:Tool,detail=true){
   return btn(action,mark(glyph)+'<span>'+escape(title)+(detail?'<small>'+escape(hint)+'</small>':'')+'</span>'+(detail?icon('chev',15):''),'ltTile')
  }
  const sections=groups.map(([name,glyph,items])=>'<details class="ltSection" name="tools-group"><summary>'+mark(glyph)+
   '<span>'+name+'</span>'+icon('down',15)+'</summary><div class="ltGrid">'+items.map(item=>tile(item)).join('')+'</div></details>').join('');
  const feature=guided?btn(lead[0],horizon+'<span><strong>'+lead[1]+'</strong><small>'+lead[3]+'</small></span>'+icon('next',18),'ltTile ltCoach'):'';
  show('What can I help with?','<div class="ltCatalog"><label class="ltSearch">'+
   '<svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/></svg>'+
   '<input type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Try “follow up” or “notes”" aria-label="Find a tool" aria-controls="ltResults"></label>'+
   '<div class="ltBrowse">'+feature+'<div class="ltEveryday" role="group" aria-label="Everyday tools">'+everyday.map(item=>tile(item)).join('')+'</div>'+
   sections+'<div class="ltPersonal">'+personal.map(item=>tile(item,false)).join('')+'</div></div>'+
   '<div class="ltResults" id="ltResults" hidden></div><p class="ltCount" role="status" aria-live="polite"></p>'+
   '<button class="ltClear" type="button" hidden>Show all tools</button></div>',
   'All tools','liveTools');
  const root=document.querySelector<HTMLElement>('#dialog .ltCatalog')!;
  const input=root.querySelector<HTMLInputElement>('input')!;
  const browse=root.querySelector<HTMLElement>('.ltBrowse')!;
  const results=root.querySelector<HTMLElement>('#ltResults')!;
  const count=root.querySelector<HTMLElement>('.ltCount')!;
  const clear=root.querySelector<HTMLButtonElement>('.ltClear')!;
  const groupsInView=Array.from(root.querySelectorAll('details'));
  groupsInView.forEach(group=>group.addEventListener('toggle',()=>{
   if(group.open&&group.isConnected){
    root.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(g=>{if(g!==group)g.open=false});
    group.scrollIntoView({block:'nearest'})
   }
  }));
  const index=all.map(item=>({item,name:normalize(item[1]),terms:normalize([item[1],item[3],item[4]].join(' ')).split(' ')}));
  function search(){
   const term=normalize(input.value);
   results.hidden=!term;
   clear.hidden=!term;
   if(!term){results.replaceChildren();if(!browse.isConnected)results.before(browse);count.textContent='';return}
   // Keep expanded sections intact without duplicating route buttons in the dialog.
   browse.remove();
   const words=term.split(' ').filter(w=>!['i','me','a','an','to','my','the','how','do','can','want','need','please','where','is','in','with'].includes(w));
   const score=(name:string)=>name===term?0:name.startsWith(term)?1:name.includes(term)?2:words.every(word=>name.includes(word))?3:4;
   const found=index.filter(t=>(words.length?words:[term]).every(word=>t.terms.some(w=>w.startsWith(word)))).sort((a,b)=>score(a.name)-score(b.name));
   results.innerHTML=found.map(t=>tile(t.item)).join('');
   count.textContent=found.length?found.length+(found.length===1?' result':' results'):'No matching tools. Try “calendar” or “journal”.';
  }
  input.addEventListener('input',search);
  clear.onclick=()=>{input.value='';search();input.focus()};
  if(previous){
   const group=groupsInView[previous.group];
   if(group)group.open=true;
   input.value=previous.query;search();
   const item=Array.from(root.querySelectorAll<HTMLButtonElement>('.ltTile')).find(b=>b.dataset.act===previous.action);
   (item||input).focus()
  }else if(matchMedia('(pointer:fine) and (min-width:981px)').matches)input.focus({preventScroll:true});
  root.addEventListener('click',ev=>{
   const action=(ev.target as Element).closest<HTMLButtonElement>('button.ltTile')?.dataset.act;
   if(!action||ev.defaultPrevented)return;
   position={action,query:input.value,group:groupsInView.findIndex(g=>g.open)};
   forget.observe(dialog,{attributes:true,attributeFilter:['hidden'],childList:true})
  });
  root.addEventListener('keydown',e=>{
   if(e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
   if(e.key==='Escape'&&input.value){
    e.preventDefault();clear.click();return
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
