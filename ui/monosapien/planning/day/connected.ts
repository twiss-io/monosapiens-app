import {laneNote,mountLane,panelTyping,progressArea} from './workspaceLane';
import {lanePillars,laneRequest as roomShortcut,dashboardRequest,visitLane,companyCandidate,reviewPortfolio,createFirstWeek,type LaneRoom} from './memoryLane';
import {ideaBoard,openArchive,openRecords,desktopRequest,noteRequest} from './memoryLane';
import {connectionsCommand,openConnections} from './connections';
import type {ReflectionEditor} from './liveRecords';
import {hasGrowth} from './growthEvidence';
import {makeBriefStage} from './briefStage';
import {makeSampleVoice} from './sampleVoice';
import {release} from './release';
import {makeCoach} from './coach';
import {makeConversation} from './conversation';
import {sessions} from './session';
import {hudUrl,forwardHudBookmark} from './adminRoutes';
import {preview,standalone,guided,startAt,now as sceneTime,showcaseData,makeTour} from './showcase';
import {makeWalkthrough} from './walkthrough';
import {commandDeck} from './command';
// Authenticated edition, served as /hud/cockpit/ beside the original HUD.
// Sample data is opt-in and isolated from the API. No hard-coded server address or access token.
import {$,icon as i,mark,gem,names,spin,sky} from './craft';
import {mountFigure} from './originalSculpture';
import {orbitEngraving} from './pillarMotion';
import {composerHTML,makeComposer} from './composer';
import {makeFirstProfile} from './firstProfile';
import {makeRecall} from './recall';
import {uploadPath} from './attachmentPath';
import {destination,makeShortcuts,type Destination} from './shortcuts';
import {arrival,firstVisit} from './arrival';
import {openDevices} from './devices';
import {pairCompanion} from './companion';
import {macPair,leaveMacPhone,watchMacPhone} from './macPhone';
import {makeReplyPanel} from './replyPanel';
import {appendJournal,journalIntent} from './journalCapture';
import {acknowledgement} from './respond';
import {makeRecords,savedNoteAction} from './liveRecords';
import {makeIntake} from './intake';
import {directMic,spokenReplies,pulse,personalSpace,rememberQuick} from './feedback';
import {assistant,applyName,applyLight,restoreLight,addressed,nickname,simpleTurn} from './assistantIdentity';
import {firstSteps} from './firstSteps';
import {setupNudge} from './setupNudge';
import {nextStep,reviewStep} from './nextStep';
import {careerIntent,careerPlan} from './careerPlan';
import {pillarIntent,pillarDraft} from './pillarDraft';
import {layoutIntent,setPillarLayout,configurePillarLayouts} from './pillarLayout';
import {growthIntent,growthInvitation,currentInvitation,type GrowthHint} from './growthView';
import {needsOutcome,requestStrategy,type StrategyRequest} from './strategyRequest';
import {strategyIntent,focusFor} from './strategyReason';
import {strategyPanel} from './strategyPanel';
import {asksForDiscussion} from './laneRecords/dailyMemory.js';
import {actionLabel,automatic,guideThread,proposal,shouldOffer,type Proposal} from './guidance';
import {guideSignals,strategySignals,type Signal} from './strategySignals';
import {readStrategies,type StrategyPlan} from './strategyExecute';
import {circleReminder} from './peopleTree';
import {deskBoard,boardWords,worldWords} from './deskBoard';
import {guideInput} from './guideInput';
import {dailyReflection,firstAction,timedPriority} from './dailyIntent';
import {healthIntent,healthConversation} from './healthConversation';
import {readSeasons,seasonPath,type Season} from './seasonPlan';
import {presence} from './presence';
import {calendarBounds,dailyTasks} from './dayContext';
import {dailyInsight,localDates} from './dailyInsight';
import {guidedTour} from './guidedTour';
import {eventsForDay} from './timeline';
import {dailyWelcome} from './dailyWelcome';
import {narrator} from './narrator';
import {macSetup,reviewMac} from './macControl';
import {makeLiveVoice} from './liveVoice';
import {makeLifeStudio} from './lifeStudio';
import {timeInstruction,timeView,timeRequest,prefillTime,type TimeDraft} from './timePlanner';
import {makeWorkflows} from './workflows';
import {setGuideProvider} from './guideVoice';
import {dayBrief,exampleBrief,renderBrief} from './dayBrief';
import {makeMainChat} from './mainChat';
import {typedSpeed,clearSpeed} from './replySpeed';
import {streamType,typedReply} from './typedReply';
import {modelLabels,planPicker} from './modelPicker';
import {makeControlCenter} from './controlCenter';
import {makeTools} from './liveTools';
import {memo} from './memo';
import {vaultChanges} from './vaultChanges';

const escape=(v:unknown)=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const btn=(k:string,html:string,c='plain',label='',extra='')=>'<button type="button" data-act="'+k+'" class="'+c+'" '+(label?'aria-label="'+escape(label)+'"':'')+' '+extra+'>'+html+'</button>';
const main=(k,t,g='')=>btn(k,'<span>'+t+'</span>'+(g?i(g,17):''),'metal');
const item=(k,t,d='',g='chev',lead='')=>btn(k,lead+'<span><b>'+t+'</b><small>'+d+'</small></span>'+i(g,16),'item');
const small=(k,t,g='chev')=>btn(k,t+i(g,15),'link');
const tone=(s:string)=>'<p class="body">'+s+'</p>';
const initials=(v:string)=>escape(String(v||'M').trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase());
const face=(v:string)=>'<span class="dcFace">'+initials(v)+'</span>';
const toolsIcon='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>';
const toolbar=btn('tools-all',toolsIcon,'dcIcon','All tools');
const phone=$('phone'),visual=$('visual'),dialog=$('dialog');
const viewport=matchMedia('(min-width:981px)');
document.body.classList.add('linked');
function resize(){document.body.classList.toggle('cockpit',viewport.matches)}
resize();viewport.addEventListener('change',resize);
const host=document.createElement('div');host.id='desktop';phone.insertBefore(host,dialog);
phone.setAttribute('aria-label','Monosapiens cockpit');phone.dataset.scene='live';
// Primary navigation covers the workspace. Individual record types live
// in All tools and in the relevant day or pillar.
const destinations=[
 ['home','Overview','rise'],
 ...(release?[['chat-main','Chat','chat']]:[['calendar','Today','calendar'],['rec-tasks','Tasks','check']]),
 // The board is a tool in the attachment menu, including when Atrium
 // is unavailable. Keep the compact navigation at three destinations.
 ['pillars','Pillars','star']
];
const workspaceNav=(mobile:boolean)=>destinations.map(([key,label,glyph])=>
 btn(key,(mobile?i(glyph,19):'')+label,mobile?'liveTab':'dcTab','',key==='home'?'aria-current="page"':'')).join('')+
 (release&&!preview?btn('memory-lane',mobile?'<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="M4 20V10a8 8 0 0 1 16 0v10M8 20V10a4 4 0 0 1 8 0v10M2 21h20M11 17h2"/></svg>'+'Atrium':'Atrium',mobile?'liveTab':'dcTab','Enter the Atrium','hidden'):'');
host.innerHTML='<header class="dcHeader"><div class="dcBrand">'+mark+'<span>Monosapiens</span></div><nav aria-label="Workspace">'+
 workspaceNav(false)+
 '</nav><div class="dcTools">'+(release?'':btn('refresh',i('reset',18),'dcIcon','Refresh'))+toolbar+btn(release?'personal':'guide-profile',face('M'),release?'dcProfile cmSwitch':'dcProfile',release?'Profile and settings':'My profile',release?'aria-haspopup="dialog" title="Profile and settings"':'')+'</div></header>'+
 '<div class="dcGrid"><div class="dcLeft"><div class="dcTime"><div><strong id="clock">–</strong><span id="zone"></span></div><span class="dcDemo" id="status">Connecting</span></div><section id="dcAgenda"><div class="dcHead"><h2>Today</h2><small id="savedSchedule"></small>'+btn('calendar',i('calendar',19),'dcIcon','Open calendar')+'</div><div class="dcDay" id="events"></div></section></div>'+
 '<div class="dcCore"><div class="dcIntro"><div id="date"></div><h1 id="hello">Welcome.</h1></div><div id="dcStage"></div>'+
 '<div id="cmPeek"></div><div class="dcTalk"><div class="dcReply">'+btn('thread',i('note',18)+'<span id="sentence" aria-live="polite">Opening your workspace…</span>','dcLine')+
 btn('changes','Check vault'+i('chev',14),'dcChanges','','id="checkChanges" hidden')+
 btn('return-today',i('close',17),'returnToday','Dismiss reply and return to today')+'</div>'+
 composerHTML(btn)+
 '<section id="micCue" aria-label="Voice" hidden></section></div><div class="liveDock" role="navigation" aria-label="Workspace">'+
 workspaceNav(true)+'</div></div>'+
 '<div class="dcRight"><section id="dcFollow"></section><section id="dcActions"></section></div></div><footer id="dcActivity"></footer>';
$('dcStage').append(visual);host.querySelector('.dcTime')!.append($('sky'));
const assets=(window as any).pictures;
const answer=makeReplyPanel(host,()=>{
 if(dialog.hidden&&!locked&&(!voiceActive||phone.dataset.voice==='think'))fig.react('confirm')
});
$('fallback').style.backgroundImage='url('+assets['F-home.png']+')';
const fig=mountFigure($('sculpture') as HTMLCanvasElement,assets);
// Keep the twelve original engravings, using their light strokes as opacity.
// Both first paint and animated frames lose the dark card background.
visual.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none"><defs>'+
 '<filter id="orbitInk" color-interpolation-filters="sRGB" x="0%" y="0%" width="100%" height="100%">'+
 '<feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 .986  0 0 0 0 .968  .2126 .7152 .0722 0 0"/>'+
 '<feComponentTransfer><feFuncA type="linear" slope="1.75" intercept="-.245"/></feComponentTransfer></filter></defs></svg>');
spin(orbitEngraving);
const deck=commandDeck({host,visual,btn,escape,handle,api,show,small,tone});
const guide=arrival({fig,api,canDictate:()=>!preview&&!fixture&&(native||localTrial),handle,escape,icon:i,host,phone,mark,
 guided:()=>guidedSetup(),
 fullName:()=>String(life?.person?.alias||''),sample:preview,plans:()=>!!life?.chatModels&&native,devices:()=>canPair(),
 async personalize(initial:string,name:string,spoken:boolean){
  await makeFirstProfile({api,initial:()=>initial,localOnly:()=>preview||fixture||localTrial&&!native,
   applied:alias=>{if(life){life.person={...life.person,alias};paint()}}
  }).save(name,spoken)
 }
});
const receipt=acknowledgement(fig,()=>{visual.hidden=false;fig.pause(false)});
const field=$('dcInput') as HTMLTextAreaElement;
restoreLight();
let native=!preview&&(window as any).monosapiensNative===true;
// Only the authenticated Windows app advertises settings. A private link or
// an older PC installation may use the same cockpit without those routes.
let localSettings=false;
const speech=narrator({api,fig,show,btn,escape,first:()=>firstName(),macSpeech:()=>macDesktop||macPhone});
const day=dailyWelcome({host,phone,field,fig,show,btn,compose,escape,preview,native:()=>native,speechPlayer:speech});
const localExample='I met Maya Chen from Bright Studio. Follow up next Friday.';
let life:any=null,people:any[]=[],tasks:any[]=[],approvals:any[]=[],events:any[]=[],activity:any[]=[],calendarState='',peopleState='',taskState='',queueState='';
let fixture=false,localTrial=false,epoch=0,focus:HTMLElement|null=null,typed=false,voiceActive=false,locked=false,reply='',lastQuestion='',poll=0;
const macInvite=release&&!preview&&!native&&!(window as any).trialFetch&&location.protocol==='https:'&&
 (location.hash.startsWith('#pair=')||new URLSearchParams(location.search).get('open')==='pair');
if(macInvite)(window as any).monoPair=macPair;
const companion=typeof (window as any).monoPair==='function';
let macDesktop=false,macPhone=false,pairAvailable=false;
const canPair=()=>windowsSettings()||macDesktop&&!locked&&!preview&&!fixture&&!localTrial;
let authorized=!companion;
const wanted=destination();
const tourKey='ms.pillarTour.v1';
function tourSeen(){try{return localStorage.getItem(tourKey)==='seen'}catch{return false}}
function offerTour(){
 if(!life||!guidedSetup()||firstVisit()||document.getElementById('tourInvite'))return;
 if(release||tourSeen()||life.activity?.length)return;
 $('date').insertAdjacentHTML('beforeend',btn('tour-replay',i('play',12)+'Take the tour','tourInvite',
  'Take the 12-pillar tour','id="tourInvite"'))
}
function rememberTour(){
 try{localStorage.setItem(tourKey,'seen')}catch{}
 document.getElementById('tourInvite')?.remove();
 offerTour()
}
if(wanted==='welcome'||(!wanted&&!preview&&firstVisit()&&!location.search)){
 host.dataset.opening='';host.setAttribute('aria-busy','true');
 host.insertAdjacentHTML('beforeend','<div class="arrWait" role="status" aria-label="Connecting to Monosapiens">'+mark+'Monosapiens</div>');
}
function ready(){
 if(!host.hasAttribute('data-opening'))return;
 delete host.dataset.opening;host.removeAttribute('aria-busy');host.querySelector('.arrWait')?.remove()
}
let launched=false,via:'hud'|'voice'='hud';
const isRemote=()=>!!(window as any).trialFetch;
const nativeRemote=()=>native&&isRemote();
const windowsSettings=()=>native&&localSettings&&!isRemote()&&!localTrial&&!fixture&&!preview;
const plan=planPicker({api,local:windowsSettings,mac:()=>macDesktop,
 enabled:()=>!!life&&(native||macDesktop)&&!locked&&!typed&&!voiceActive&&!composer.active()&&!preview&&!fixture&&!localTrial&&!guide.busy(),
 changed:()=>{if(dialog.querySelector('.ccPlan'))handle('cc-connections');void refresh()}
});
let approveSpeech:((allow:boolean)=>void)|null=null;
const hud=(route='',label='Open dashboard')=>preview||fixture||localTrial||native||macPhone?'':'<a class="fullHud" rel="noopener noreferrer" target="_blank" href="'+escape(hudUrl(route))+'">'+label+i('open',16)+'</a>';
let sessionEpoch=0;
const session=release?sessions({show,main,small,tone,escape,native:()=>native,remote:isRemote,lock:login,macPhone:()=>macPhone,pairAvailable:()=>pairAvailable,
 retry:()=>handle('refresh'),canLeave:()=>!typed&&!voiceActive&&canLeave()&&(!field.value.trim()||confirm('Sign out and discard your unsent message?'))}):null;
let endPlanning:(()=>void)|undefined;
let restoreGuide:undefined|(()=>void);
function stopPlanning(){
 const stop=endPlanning;endPlanning=undefined;stop?.();
 restoreGuide?.();restoreGuide=undefined
}
function guidePortrait(){
 const target=dialog.querySelector<HTMLElement>('.careerPanel .sheetTop');
 const silk=document.getElementById('silk');
 if(!target||!silk)return;
 const media=matchMedia('(max-width:980px)');
 const portrait=document.createElement('div');
 portrait.className='cpPortrait';portrait.setAttribute('aria-hidden','true');target.append(portrait);
 const marker=document.createComment('overview sculpture');silk.before(marker);
 function place(){if(media.matches)portrait.append(silk!);else marker.after(silk!)}
 media.addEventListener('change',place);place();
 restoreGuide=()=>{media.removeEventListener('change',place);marker.replaceWith(silk);portrait.remove()}
}
// Keep the real header in the modal focus order while the rest of Overview
// stays inert. A non-interactive spacer follows the responsive header grid.
const tabs=host.querySelector<HTMLElement>('.dcHeader nav')!;
let releaseTabs:(()=>void)|undefined;
let backTo:string[]=[];
function drawerTabs(){
 if(!release||locked)return;
 const spacer=tabs.cloneNode(true) as HTMLElement;
 spacer.setAttribute('aria-hidden','true');spacer.style.visibility='hidden';
 spacer.querySelectorAll('button').forEach(el=>{el.removeAttribute('data-act');el.removeAttribute('aria-current')});
 tabs.replaceWith(spacer);tabs.classList.add('workspaceJump');dialog.append(tabs);
 const position=()=>{
  const r=spacer.getBoundingClientRect(),d=dialog.getBoundingClientRect();
  const s=dialog.querySelector('.sheet')?.getBoundingClientRect();
  if(s)phone.style.setProperty('--work-width',s.width+'px');
  tabs.hidden=!r.width||!r.height||phone.classList.contains('inBrief')||!matchMedia('(min-width:981px)').matches||!!s&&s.width>=d.width*.8;
  Object.assign(tabs.style,{left:r.left-d.left+'px',top:r.top-d.top+'px',width:r.width+'px',height:r.height+'px'});
 };
 const current=()=>{
  const page=dialog.querySelector('.mainComposer,.wfLog,[data-chat-list]')?'chat-main':
   dialog.querySelector('.psSheet,.careerPanel,.pillarDraft')?'pillars':backTo.at(-1)==='chat-main'?'chat-main':'';
  tabs.querySelectorAll('button').forEach(el=>{
   if(el.dataset.act===page)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')
  })
 };
 const size=new ResizeObserver(position);[spacer,host,dialog].forEach(n=>size.observe(n));
 const changes=new MutationObserver(current);changes.observe(dialog,{childList:true,subtree:true});
 window.addEventListener('resize',position);position();current();
 releaseTabs=()=>{
  releaseTabs=undefined;size.disconnect();changes.disconnect();window.removeEventListener('resize',position);
  tabs.classList.remove('workspaceJump');tabs.removeAttribute('style');tabs.hidden=false;
  tabs.querySelectorAll('button').forEach(el=>{
   if(el.dataset.act==='home')el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')
  });
  spacer.replaceWith(tabs)
 }
}
// Only keep read destinations. Replaying an arbitrary action could repeat a save.
function sourcePage(){
 const p=dialog.querySelector<HTMLElement>('.psSheet')?.dataset.pillar;
 if(p&&/^([0-9]|1[01])$/.test(p))return 'pillar-'+p;
 if(dialog.querySelector('.mainComposer'))return 'chat-main';
 if(dialog.querySelector('#changeList'))return 'changes';
 if(dialog.querySelector('#timelinePanel'))return 'timeline';
 if(dialog.querySelector('.dayBrief'))return 'daily-brief';
 if(dialog.querySelector('.personalSpace'))return 'personal';
 if(dialog.querySelector('.liveTools'))return 'tools-all';
 return ''
}
function goBack(){
 if(locked||voiceActive)return;
 // A workflow can replace its own content without opening another drawer.
 // Let its local Back action handle the draft prompt and restore that page.
 const child=dialog.querySelector<HTMLButtonElement>('.wfBody[data-subpage]:not(:has(.mainComposer)) .wfBack');
 if(child){child.click();return}
 if(!canLeave())return;
 const parent=backTo.at(-1);
 if(parent==='tools-all'||parent==='personal'){
  // Keep the current dialog alive so the directory can recover the search,
  // group and keyboard position held only for this visit.
  clearPanel();handle(parent);return
 }
 const destination=backTo.pop();
 if(!destination){if(!brief.leavePanel(true))close();return}
 const prior=backTo;
 close();backTo=prior;handle(destination)
}
function clearPanel(){
 if(dialog.querySelector('.chatPortrait'))chat.detach();
 stopPlanning();journey.dispose();
 walkthrough?.silence();
 speech.stop();
 brief.end();
 intake.close();
 recorder.stop();meeting=null;
 if(approveSpeech){const deny=approveSpeech;approveSpeech=null;deny(false)}
 clearSettingKeys()
}
const threadGuide=guideThread();
function dismissOffer(){
 threadGuide.dismiss();
 for(const root of [host,dialog])root.querySelector('.replyGuide,.chatGuide')?.replaceChildren()
}
function close(){
 if(!dialog.hidden)dismissOffer();
 releaseTabs?.();backTo=[];clearPanel();
 dialog.hidden=true;dialog.innerHTML='';host.inert=false;
 if(focus?.isConnected)focus.focus({preventScroll:true});focus=null;
 if(!locked&&life)trail.speak()
}
function clearSettingKeys(){
 // Drop unsaved credentials before replacing the sheet, even if a pending
 // network callback still holds a reference to the previous DOM.
 dialog.querySelectorAll<HTMLInputElement>('.ccPanel input[type=password]').forEach(el=>el.value='')
}
function show(title:string,html:string,tag='Monosapiens',cls=''){
 dismissOffer();
 if(dialog.querySelector('.chatPortrait'))chat.detach();
 stopPlanning();clearSettingKeys();
 releaseTabs?.();
 const source=sourcePage();
 const target=cls==='personalSpace'?'personal':cls==='liveTools'?'tools-all':
  cls==='timelineSheet'?'timeline':cls==='dayBrief'?'daily-brief':html.includes('id="changeList"')?'changes':
  source==='changes'&&cls==='wfSheet'?'chat-main':'';
 const returning=target?backTo.lastIndexOf(target):-1;
 if(dialog.hidden)focus=document.activeElement as HTMLElement;
 else if(locked)backTo=[];
 else if(returning>=0)backTo.length=returning;
 else if(source&&source!==target&&source!==backTo.at(-1)&&!source.startsWith('pillar-')){
  backTo=[...backTo.slice(-7),source]
 }
 const back=backTo.length&&!locked?btn('sheet-back',i('left',16)+'Back','sheetBack','Back'):'';
 host.inert=true;dialog.hidden=false;
 dialog.innerHTML='<div class="scrim" data-act="close"></div><section role="dialog" aria-modal="true" aria-labelledby="sheetTitle" class="sheet '+cls+'"><div class="grip"></div><div class="sheetTop">'+back+'<div class="eyebrow">'+tag+'</div>'+btn('close','Done '+i('close',17),'disc','Close')+'</div><h2 id="sheetTitle">'+title+'</h2>'+html+'</section>';
 drawerTabs();guidePortrait();dialog.querySelector('button')?.focus({preventScroll:true})
}
function login(signingOut=false){
 dismissConnections?.();
 dismissLane?.();
 threadGuide.clear();voiceGuide=undefined;
 backTo=[];clearSpeed();glide.stop();stopPlanning();configurePillarLayouts(null);
 growthHint=null;growthDay='';
 if(macPhone){leaveMacPhone();return}
 macDesktop=false;setGuideProvider(undefined,false);
 document.querySelector<HTMLDialogElement>('dialog.macConfirm')?.close();
 document.getElementById('closeDevices')?.click();
 answer.clear();
 plan.close();modelLabels({});
 localSettings=false;
 session?.pause(signingOut,field.value,signingOut?undefined:records.holdJournal());
 dismissBoard?.();dismissBoard=undefined;
 firstWeek.reset();
 delete host.dataset.updatedRooms;delete host.dataset.updatedDay;
 sessionEpoch++;identityVersion++;applyName('');
 if(locked&&session){session.gate();return}
 ready();guide.interrupt();composer.stop();speech.clear();
 intake.close();
 brief.reset();voiceViews=[];voiceReady=false;
 stopChecking();savedAction='';savedUntil=0;voicePrior=null;tourAcknowledgement=false;
 recorder.stop();meeting=null;epoch++;
 changes.reset();$('checkChanges').hidden=true;entities=[];displayed=[];zone=undefined;loadedDay='';
 launched=false;
 locked=true;voice.cancel();life=null;people=[];events=[];tasks=[];activity=[];approvals=[];reply=lastQuestion=field.value='';
 currentPlans=[];savedStrategies=[];signals=[];pauseUntil=0;stepPause='';planChanged=false;
 paint();status('Sign in');
 if(session){
  say('Sign in to open your workspace.','refresh');
  session.gate();return
 }
 if(native){
  const hint=isRemote()?'Reopen your private link while the Windows server is running.':'Use the Monosapiens launcher on this PC to open a new signed-in window.';
  say(hint,'refresh');
  show('Reconnect your workspace',tone(hint)+main('refresh','Reconnect'),'Private workspace');return
 }
 say('Open the dashboard to sign in.','refresh');
 show('Sign in first',tone('Use your existing Monosapiens sign-in in the dashboard, then return here.')+hud('','Sign in to Monosapiens')+main('refresh','Reconnect'),'Private workspace')
}
async function api(path:string,method='GET',payload?:object,signal?:AbortSignal,previewText?:(draft:string)=>void){
 const stream=!!previewText&&path==='/api/chat'&&!native&&!isRemote()&&!macPhone&&typeof ReadableStream!=='undefined';
 const started=sessionEpoch;
 if(preview)throw Error('This is a read-only sample day.');
 if(!path.startsWith('/api/'))throw Error('Unavailable endpoint.');
 const r=await desktopRequest(path,{method,credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store',
  ...(path==='/api/native/focus-activity'&&method==='POST'&&(payload as any)?.action==='stop'?{keepalive:true}:{}),
  ...(signal?{signal}:method==='GET'?{signal:AbortSignal.timeout(18000)}:path==='/api/chat'?{signal:AbortSignal.timeout(185000)}:{}),
  ...(payload===undefined?{}:payload instanceof Blob?{body:payload}:{headers:{'Content-Type':'application/json',...(stream?{Accept:streamType}:{})},body:JSON.stringify(payload)})}).catch(err=>{
   if(session&&started===sessionEpoch&&isRemote()&&err?.name==='SessionExpired'&&!locked)login();
   throw err
  });
 if(session&&started!==sessionEpoch)throw Error('This session has ended.');
 if(r.headers.get('X-Monosapiens-Native')==='windows')native=true;
 if(release&&!native&&!isRemote()&&!preview&&path==='/api/life'){
  const mode=r.headers.get('X-Monosapiens-Pairing');
  macDesktop=mode==='desktop'&&r.ok;
  pairAvailable=mode==='available';
  if(mode==='phone'&&r.ok){macPhone=true;watchMacPhone()}
 }
 if(r.status===401){if(!locked)login();throw Error('Your session needs attention.')}
 if(release){
  if(r.headers.has('X-Monosapiens-Fixture')||r.headers.has('X-Monosapiens-Windows')||(isRemote()&&!native))
   throw Error('Connect to your personal workspace.');
 }else{
  if(r.headers.get('X-Monosapiens-Fixture'))fixture=true;
  if(r.headers.get('X-Monosapiens-Windows'))localTrial=true;
 }
 const body=path==='/api/learning/say'&&r.ok&&r.headers.get('Content-Type')?.startsWith('audio/wav')
  ?{wav:await r.arrayBuffer()}
  :stream&&r.ok&&r.headers.get('Content-Type')?.split(';')[0].trim()===streamType
  ?await typedReply(r,draft=>{if(sessionEpoch===started&&!locked)previewText!(draft)})
  :await r.json().catch(()=>null);
 if(session&&started!==sessionEpoch)throw Error('This session has ended.');
 if(r.status===409&&!(windowsSettings()&&/^\/api\/(connections|providers|settings)\//.test(path)))
  throw Error('This changed elsewhere. Copy any edits before reopening the record.');
 if(!r.ok||!body||body.ok===false||body.error)throw Error(body?.message||body?.error||('Unavailable ('+r.status+')'));
 if(path==='/api/life'&&Array.isArray(body.pillars))localSettings=r.headers.get('X-Monosapien-Settings')==='local';
 if(path==='/api/connections/models'&&method==='POST')void refresh();
 if(path===seasonPath&&method==='PUT')planChanged=true;
 if(release&&path==='/api/life'){
  if(Array.isArray(body.pillars)){
   const workspace=session.workspace();
   session.connected(r.headers);
   if(workspace!==session.workspace()||!laneAvailable()){
    dismissConnections?.();
    dismissLane?.();dismissBoard?.();dismissBoard=undefined;
    if(dialog.querySelector('.portfolioCapture'))close()
   }
  }
  // Treat the profile's day as canonical for journal, tasks and the overview.
  // Preserve the server date for any history already aggregated by that host.
  body.serverDay=body.today;
  body.today=localDates(body.person?.timezone)(new Date())
 }
 return body
}
function status(s:string){$('status').textContent=s;phone.dataset.source=s}
function say(text:string,key='thread'){
 if(reply&&text===reply&&key==='thread')answer.show(text,lastQuestion);
 else answer.status(text,key,typed)
}
let savedAction='',savedUntil=0;
function filed(label:string,action=''){
 close();pulse('saved');receipt.filed(label);
 if(action){
  savedAction=action;savedUntil=Date.now()+30000;
  say(action.startsWith('rec-person-')?'Open saved contact':'Open saved note',action);
  window.setTimeout(()=>{if(savedAction===action&&Date.now()>=savedUntil&&!locked&&!voiceActive&&!typed)paint()},30100);
 }
 void refresh()
}
const components={api,show,escape,btn,item,main,small,tone,filed,refresh,handle,compose,
 guidedSetup:()=>guidedSetup(),hasPlan:()=>hasPlan(),
 isTrial:()=>localTrial,isRemote,isNative:()=>native,windowsSettings,macDesktop:()=>macDesktop,macPhone:()=>macPhone,profileZone:()=>zone};
const intake=makeIntake({...components,icon:i,field,memoryLane:laneAvailable,
 learning:()=>laneAvailable()&&!locked&&life?{folder:life.pillars?.[5]?.folder||'',day:life.today,workspace:session?.workspace()||''}:undefined});
const coach=makeCoach({api,show,escape,handle,refresh,local:windowsSettings,zone:()=>zone,name:()=>firstName(),fig,
 begin:(n?:number)=>journey.open('goal',n),voiceAvailable:()=>native});
const journey=makeConversation({api,show,escape,refresh,local:windowsSettings,zone:()=>zone,name:()=>firstName(),fig,speech,spoken:spokenReplies,planned:()=>trail.planReady(),
 later:()=>setup?.later(),voiceAvailable:()=>native,link:k=>{close();handle(k)},
 manual:n=>coach.open(n,true),details:n=>studio.action('guide-'+String(n+1).padStart(2,'0')),finish:()=>{close();void refresh()}});
let dismissBoard:(()=>void)|undefined;
function board(initial:string,readDraft=false,speaking=false){
 if(!life||locked||typed||voiceActive||preview||document.querySelector('.boardDesk[open]')||!canLeave())return false;
 const original=field.value;
 guide.end();composer.release();handsFree=false;
 if(!dialog.hidden)close();
 speech.stop();
 if(laneAvailable()&&/^https?:$/.test(location.protocol)){
  const workspace=session?.workspace(),epoch=sessionEpoch;
  const valid=()=>!locked&&epoch===sessionEpoch&&workspace===session?.workspace()&&laneAvailable();
  const context={desktop:true,workspace,folders:Object.fromEntries(lanePillars.map((k,j)=>[k,life.pillars?.[j]?.folder||'']))};
  const today=life.today;
  dismissBoard=ideaBoard({connected:true,today:()=>today,valid,speaking,rooms:openRecords(context),
   get archive(){return openArchive(context)},
   clearSource(){if(original===field.value){field.value='';inputState()}},
   refresh:()=>valid()&&refresh(),
   visit(key:LaneRoom,record:{id:string}){if(valid())enterLane(key,'',{id:record.id,pillar:key})}
  },initial,readDraft);
  return true
 }
 dismissBoard=deskBoard({api,native,speech,life:()=>life,refresh,
  clearSource(){if(original===field.value){field.value='';inputState()}},
  openSavedNote(id:string){
   const key=savedNoteAction(id);
   if(key&&!locked)handle(key)
  }
 },initial,readDraft);
 return true
}
let dismissLane:(()=>void)|undefined;
let dismissConnections:(()=>void)|undefined;
function connections(command='',initial?:string){
 if(!laneAvailable()||!life||locked||typed||voiceActive||document.hidden||dismissLane||composer.active()||
    meeting?.busy||approveSpeech||intake.busy()||document.querySelector('dialog[open]')||!canLeave())return false;
 const epoch=sessionEpoch,workspace=session?.workspace()||'';
 const valid=()=>sessionEpoch===epoch&&!locked&&!!life&&laneAvailable()&&workspace===(session?.workspace()||'');
 const folders=Object.fromEntries(lanePillars.map((key,index)=>[key,life.pillars?.[index]?.folder||'']));
 const context=(macDesktop||native||macPhone)&&/^https?:$/.test(location.protocol)?{desktop:true,workspace,folders}:null;
 handsFree=false;guide.end();composer.release();speech.stop();
 if(command&&field.value.trim()===command.trim()){field.value='';inputState()}
 if(!dialog.hidden)close();
 // Fetch the compact index once for all the rooms, including Learning.
 const controller=new AbortController()
 const projection=context?desktopRequest('/api/vault/notes?view=connections',{
  signal:controller.signal,mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error'
 }).then(async response=>{
  const index=response.ok&&await response.json()
  if(!valid()||!index?.ok||!Array.isArray(index.notes))throw Error('Room index unavailable')
  return index
 }):undefined
 dismissConnections=openConnections({
  keys:lanePillars,valid,initial,
  rooms:async()=> (await openRecords(context)).list(undefined,{projection:await projection}),
  archive:async()=> (await openArchive(context)).list(await projection),
  visit(key,id){if(valid())enterLane(key as LaneRoom,'',id?{id,pillar:key}:undefined,undefined,key)},
  closed(){controller.abort();dismissConnections=undefined}
 });
 return true
}
function laneAvailable(){
 // Partial life responses can still serve Chat. Do not initialise the
 // Atrium archive until its required Learning folder is available.
 return /^06-[a-z0-9-]+$/.test(life?.pillars?.[5]?.folder||'')&&guidedSetup()&&!isRemote()&&
  (macPhone ? authorized&&location.protocol==='https:' : !companion&&(macDesktop||native)&&/^https?:$/.test(location.protocol))
}
// A session-scoped return cue, independent of calendar events and tasks.
function updatedRooms(rooms:string[]){
 if(!life||!rooms.length)return;
 const previous=host.dataset.updatedDay===life.today?(host.dataset.updatedRooms||'').split(','):[];
 const keys=[...new Set([...rooms,...previous])].filter(k=>lanePillars.some(name=>name===k));
 host.dataset.updatedRooms=keys.join(',');host.dataset.updatedDay=life.today
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 if(!keys.length||!visual.isConnected||visual.hidden||!dialog.hidden)return
 const centre=visual.getBoundingClientRect();
 if(centre.width&&centre.height){
  const halo=document.createElement('i')
  halo.className='msReceiptRing';halo.setAttribute('aria-hidden','true')
  halo.style.cssText='left:'+(centre.left+centre.width*.5)+'px;top:'+(centre.top+centre.height*.53)+'px;width:'+Math.min(centre.height*.44,centre.width*.52)+'px'
  document.body.append(halo)
  const glow=halo.animate([{opacity:0,scale:.67},{opacity:.63,scale:.83,offset:.32},{opacity:0,scale:1.19}],{duration:960,easing:'ease-out'})
  glow.finished.then(()=>halo.remove(),()=>halo.remove())
 }
 for(const key of new Set(rooms)){
  const pin=host.querySelector<HTMLElement>('#orbit [data-act="pillar-'+lanePillars.indexOf(key as LaneRoom)+'"]');
  if(!pin||!pin.offsetWidth)continue;
  const b=pin.getBoundingClientRect();
  const mote=document.createElement('i');
  mote.className='msFilingLight';mote.setAttribute('aria-hidden','true');
  const x=centre.x+centre.width/2,y=centre.y+centre.height/2;
  mote.style.left=x+'px';mote.style.top=y+'px';document.body.append(mote);
  const dx=b.x+b.width/2-x,dy=b.y+b.height/2-y;
  const ray=mote.animate([{opacity:0,transform:'scale(.3)'},{opacity:1,transform:'translate('+dx*.52+'px,'+(dy*.52-17)+'px)'},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale(.4)'}],{duration:920,easing:'ease-in-out'});
  ray.onfinish=ray.oncancel=()=>mote.remove();
  pin.animate([{filter:'brightness(1)'},{filter:'brightness(1.8) drop-shadow(0 0 9px #b7bec5)'},{filter:'brightness(1)'}],{duration:950,delay:480});
 }
}
function enterLane(room:LaneRoom,command='',record?:{id:string,pillar:string},dashboard?:{room:string,query:string,review?:string},returnConnections?:string,follow=false){
 if(!laneAvailable()||!life||locked||typed||voiceActive||document.hidden||dismissLane||composer.active()||
    meeting?.busy||approveSpeech||intake.busy()||document.querySelector('dialog[open]')||!canLeave())return false;
 if(approvals.length){queue();return true}
 const returnChat=!!dialog.querySelector('.mainComposer')&&!dialog.hidden;
 const resumeVoice=follow&&handsFree&&!readSilently&&!returnChat&&!returnConnections&&(!dashboard||dashboard.review==='week')&&
   !['tour','map','meditation'].includes(room);
 const epoch=sessionEpoch,workspace=session?.workspace()||'';
 const valid=()=>sessionEpoch===epoch&&!locked&&!!life&&laneAvailable()&&workspace===(session?.workspace()||'');
 handsFree=false;guide.end();composer.release();
 if(command&&field.value.trim()===command.trim()){field.value='';inputState()}
 if(!dialog.hidden)close();
 speech.stop();fig.pause(true);
 dismissLane=visitLane(room,{
  valid,resumeVoice,
  context:()=>({
   workspace,name:assistant(),today:life.today,timezone:life.person?.timezone,returnChat,returnConnections,dashboard,
   focus:record?.id&&record.pillar.toLowerCase()===room?{key:room,id:record.id}:undefined,
   goal:savedStrategies.find(plan=>plan.index===5)?.goal||currentPlans.find(plan=>plan.pillar==='Learning')?.goal||'',
   folders:Object.fromEntries(lanePillars.map((key,index)=>[key,life.pillars?.[index]?.folder||'']))
  }),
  async send(text,guidance){
   if(!valid()||voiceActive||typed||approvals.length||document.hidden)throw Error('Busy');
   return sendText(text,true,undefined,undefined,true,guidance)
  },
  exit(changed,failed,rooms){
   dismissLane=undefined;fig.pause(false);
   if(!valid())return;
   if(returnConnections&&!failed)whenVisibleForIntro(()=>{if(valid())connections('',returnConnections)});
   else if(returnChat&&dialog.hidden&&!typed)handle('chat-main');
   if(failed)say(macPhone?'Check the connection to your Mac and try opening the Atrium again.':'I couldn’t open the Atrium. Check that the latest desktop files are installed.');
   if(changed){
    updatedRooms(rooms);paint();
    if(!typed)queueMicrotask(()=>{if(valid())void refresh()})
   }
  }
 });
 return true
}
// Room titles in the vault are longer than the labels in the Atrium.
function laneRequest(text:string):LaneRoom|undefined{
 const short=roomShortcut(text);
 if(short||!life?.pillars)return short;
 const normal=(s:string)=>s.toLowerCase().replace(/&/g,' and ').replace(/[,?!.-]/g,' ').replace(/\s+/g,' ').trim();
 const full=normal(text).match(/^(?:(?:could|can) you )?(?:please )?(?:visit|enter|take me to|go to|show me|open) (?:my |the )?(.+?) room(?: please)?$/);
 if(!full)return;
 const idx=life.pillars.findIndex(p=>normal(p.title||'')===full[1]);
 return lanePillars[idx]
}
function specialSpace(text:string,voice=false,follow=false){
 if(connectionsCommand(addressed(text)))return connections(voice?'':text);
 const note=life&&laneAvailable()&&!asksForDiscussion(text)?noteRequest(addressed(text),life.today):undefined;
 if(note!==undefined)return board(note,!voice,voice);
 const requested=dashboardRequest(addressed(text));
 if(requested&&laneAvailable())return enterLane(requested.room as LaneRoom,voice?'':text,undefined,requested,undefined,voice&&follow);
 const room=laneRequest(addressed(text));
 if(room&&laneAvailable())return enterLane(room,voice?'':text,undefined,undefined,undefined,voice&&follow);
 const match=boardWords(text);
 if(match!==undefined)return board(match,!voice,voice);
 const area=worldWords(text);
 if(area===undefined||!canLeave()||typed||locked||voiceActive||!life||preview)return false;
 if(!dialog.hidden)close();
 handsFree=false;if(!voice){field.value='';inputState()}
 if(area<0)return brief.present('Open gallery');
 // Enter the actual pillar first. A voice shortcut uses the very same
 // button as a visit from the dashboard, with the same return path.
 const selector='.psSheet[data-pillar="'+area+'"] '+(area===5?'.stEnter':'.psVisit');
 const epoch=sessionEpoch;
 const watch=new MutationObserver(ready);
 const timer=window.setTimeout(stop,10000);
 function stop(){clearTimeout(timer);watch.disconnect()}
 function ready(){
  if(locked||epoch!==sessionEpoch){stop();return}
  const enter=dialog.querySelector<HTMLButtonElement>(selector);
  if(!enter)return;
  stop();if(!dialog.hidden&&!dialog.querySelector('.stWalk'))enter.click()
 }
 watch.observe(dialog,{childList:true,subtree:true});
 handle('pillar-'+area);ready();return true
}
const brief=makeBriefStage({...components,host,phone,dialog,field,fig,close,
 available:()=>!!life&&!locked&&!typed&&!voiceActive&&!meeting&&!approveSpeech&&!phone.classList.contains('inArrival'),
 snapshot:()=>({life,tasks,activity,events,people,fixture,timeFor,clock,signals,strategies:savedStrategies,seasons:currentPlans,calendarState})
});
const tour=preview?makeTour({...components,close,field,life:()=>life,fig}):null;
const walkthrough=guided?makeWalkthrough({...components,close,field,fig,host,assets}):null;
const studio=makeLifeStudio({...components,life:()=>life,hud,tour,brief,speech,
 roomSnapshot:()=>({life,tasks,events,people,timeFor,signals,strategies:savedStrategies,seasons:currentPlans,calendarState}),
 strategyFor:(n:number)=>guidedSetup()?savedStrategies.find(p=>p.index===n):undefined,
 growthTasks:()=>taskState?life?.tasks:tasks,
 canDiscussGrowth:()=>!locked&&!typed&&!voiceActive&&canLeave(),
 readGrowth:(n:number)=>{if(growthHint?.n===n){growthHint=null;paint()}},
 findTime:(request:TimeDraft)=>{if(!locked&&!typed&&!voiceActive&&canLeave())openGuidedPillar(3,false,false,false,request)}
});
let voiceGuide:unknown;
const conversation=makeMainChat({
 hasOffer:()=>!!threadGuide.preview(),dismissOffer,
 planAhead,guidance:guideContext,
 guidedReply:(prompt,response,packet,voice)=>guidedReply(prompt,response,packet,voice,true),
 api:(...args)=>firstWeek.chatApi(...args),field,fig,inputState,refresh,native:()=>native,remote:isRemote,
 busy:()=>typed||locked||voiceActive||!life||composer.active()||brief.active()||firstWeek.busy(),
 send:(text:string,preview:(draft:string)=>void,receive?:(packet:unknown)=>void)=>firstWeek.send(text,()=>sendText(text,true,preview,receive)),assistantName:receivedName,
 guideRequest(text,voice=false,follow=false){
  if(specialSpace(text,voice))return true;
  if(firstWeek.handles(text))return false;
  if(guidedSetup()&&!locked&&!typed&&!voiceActive&&!document.hidden&&!dialog.hidden&&(!field.value.trim()||!voice&&field.value.trim()===text)&&
     planRequest(text,voice,undefined,false,voice,follow))return true;
  const target=guidedSetup()&&tourRoute(text);
  if(!target||locked||typed||voiceActive||document.hidden||dialog.hidden||!canLeave())return false;
  field.value='';inputState();clearForGuide();close();handle(target);return true
 },
 beforeVoice(){
  speech.stop();guide.quiet();
  const baseline=vaultChanges(api);void baseline.begin();
  return ()=>{
   stopChecking();changes=baseline;changes.freeze();savedAction='';
   via='voice';lastQuestion=reply='';checkButton.hidden=true;say('Listening back…')
  }
 },
 interrupted(){if(!locked){reply='Check the conversation before sending again.';say(reply);watchVault()}},
 heard(text){firstWeek.pauseDraft();lastQuestion=text;say('Thinking…');beginReply(text,true)},
 answered(text){reply=text;say(text);watchVault()}
});
const chat={...conversation,mount(...args:Parameters<typeof conversation.mount>){firstWeek.mount(conversation,...args)}};
const workflows=makeWorkflows({...components,api:(...args)=>firstWeek.chatApi(...args),chat}),controls=makeControlCenter(components);
let changes=vaultChanges(api);
const records=makeRecords({...components,onReflectionReady:reflectionReady}),tools=makeTools(components);
const recorder=memo({...components,fig,connected:true});
type Meeting={text:string;source:string;audio?:Blob;path?:string;title?:string;busy?:boolean};
let meeting:Meeting|null=null;
function unsavedMeeting(){
 return !!meeting&&(recorder.unsaved()||!!meeting.title?.trim()||
  (!dialog.querySelector('.memoSheet')&&!!(meeting.audio||meeting.text)))
}
function canLeave(){
 if(dialog.querySelector('.portfolioCapture[aria-busy=true]'))return false;
 if(dialog.querySelector('.strategyPanel[data-saving]'))return false;
 const pending=dialog.querySelector<HTMLInputElement>('.workLane .guideEntry input')?.value.trim();
 if(pending&&!confirm('Leave without sending your answer?'))return false;
 if(dialog.querySelector('.strategyPanel[data-unsaved]')&&!confirm('Leave this plan? Your unsaved draft will be lost.'))return false;
 if(dialog.querySelector('.careerPanel[aria-busy=true]'))return false;
 if(dialog.querySelector('.careerPanel[data-unsaved]')&&!confirm('Leave this draft? Unsaved changes will be lost.'))return false;
 if(dialog.querySelector('.nameEditor[aria-busy=true]'))return false;
 if(dialog.querySelector('.healthPanel [data-health-stage][aria-busy="true"]'))return false;
 if(dialog.querySelector('.nextStep[aria-busy=true]')||!workflows.canLeave()||!studio.canLeave())return false;
 if(meeting?.busy||!intake.canLeave()||!records.canLeave()||!coach.canLeave()||!journey.canLeave())return false;
 if(!unsavedMeeting())return true;
 return window.confirm(meeting?.path
  ?'Discard the unsaved meeting note? The recording has already been uploaded.'
  :'Discard this meeting and any recording? Choose Cancel to keep working.')
}
// Keep private edits in memory. Browsers that support this prompt can warn
// before reload, Back or closing the tab without storing anything on disk.
window.addEventListener('beforeunload',event=>{
 if(preview||!(session?.hasDraft()||!locked&&(field.value.trim()||dialog.querySelector<HTMLInputElement>('.workLane input')?.value.trim()||unsavedMeeting()||intake.unsaved()||records.unsaved()||coach.dirty()||journey.dirty()||workflows.unsaved()||studio.unsaved()||dialog.querySelector('.nextStep[aria-busy=true],.strategyPanel[data-unsaved]'))))return;
 event.preventDefault();event.returnValue=true
});
function openMeeting(draft:Meeting){
 meeting=draft;
 recorder.open({...draft,name:'Meeting note',back:()=>{meeting=null;handle('capture')},onSave:(note:Meeting)=>{
  meeting={...note,title:draft.title};
  const audio=note.audio?'The recording will be uploaded to the vault and linked from your note. ':'';
  show('File this meeting?',tone(audio+'The note will go to your inbox. No message will be sent.')+
   '<label class="recField">Meeting name<input name="subject" maxlength="120" value="'+escape(draft.title||'')+'"></label>'+
   (note.audio?tone('Recording · '+Math.ceil(note.audio.size/1024)+' KB'):'')+
   (note.audio&&(localTrial||native)&&!note.text?small('transcribe-meeting',nativeRemote()?'Transcribe on your Windows PC':'Transcribe on this PC','mic')+tone('Review the English transcript before saving. Transcribing alone won’t file anything.'):'')+
   (note.text?'<pre class="liveDetail">'+escape(note.text)+'</pre>':'')+'<p class="error" role="alert"></p>'+
   main('file-meeting',note.audio?'Save note and recording':'Save note','check')+small('edit-meeting','Edit','edit'),'Meeting · '+(note.source==='processed'?'Summary':'Raw transcript'),'liveRecords')
 }})
}
async function transcribeMeeting(d:Meeting){
 if(!(localTrial||native)||!d.audio||d.text||d.busy)return;
 const status=dialog.querySelector<HTMLElement>('.error')!;
 d.title=dialog.querySelector<HTMLInputElement>('[name=subject]')!.value;
 const controls=dialog.querySelectorAll<HTMLInputElement>('input,button:not([data-act=close])');
 controls.forEach(t=>t.disabled=true);
 status.textContent='Preparing audio…';
 let pending=true;
 try{
  // The decoder resamples to 16 kHz in the browser. Keep each encrypted request below 2 MB.
  const context=new OfflineAudioContext(1,1,16000);
  const sound=await context.decodeAudioData(await d.audio.arrayBuffer());
  const samples=sound.getChannelData(0),parts:string[]=[];
  const size=16000*60;
  for(let i=0;i<samples.length;i+=size){
   if(!status.isConnected||meeting!==d)return;
   status.textContent='Transcribing · '+(i/size+1)+' of '+Math.ceil(samples.length/size);
   const pcm=Int16Array.from(samples.subarray(i,i+size),v=>Math.max(-32768,Math.min(32767,Math.round(v*32767))));
   const data=await api('/api/trial/transcribe','POST',new Blob([pcm],{type:'application/octet-stream'}));
   if(data.text)parts.push(data.text)
  }
  if(!status.isConnected||meeting!==d)return;
  if(!parts.length)throw Error('No speech detected. Edit the recording or enter your own notes.');
  pending=false;openMeeting({...d,text:parts.join(' '),source:'raw'})
 }catch(err){
  status.textContent=err instanceof Error?err.message:'Unable to transcribe. Add your own notes instead.'
 }finally{if(pending)controls.forEach(t=>t.disabled=false)}
}
async function fileMeeting(d:Meeting){
 if(d.busy)return;
 const error=dialog.querySelector<HTMLElement>('.error')!;
 const name=dialog.querySelector<HTMLInputElement>('input[name="subject"]')!;
 const buttons=dialog.querySelectorAll<HTMLButtonElement>('button');
 d.title=name.value.trim();if(!d.title){error.textContent='Enter a meeting name.';name.focus();return}
 d.busy=true;name.disabled=true;buttons.forEach(b=>b.disabled=true);
 error.textContent='Filing…';fig.react('think');
 try{
  if(d.audio&&!d.path){
   if(components.isRemote()&&d.audio.size>2*1024*1024)throw Error('The remote limit is 2 MB. Edit to remove the recording or record a shorter clip.');
   if(d.audio.size>25*1024*1024)throw Error('The recording exceeds 25 MB.');
   const ext=d.audio.type.includes('mp4')?'m4a':d.audio.type.includes('ogg')?'ogg':'webm';
   const saved=await api('/api/vault/upload?name=meeting-'+crypto.randomUUID()+'.'+ext,'POST',d.audio);
   d.path=uploadPath(saved.path);
   if(!d.path)throw Error('The recording path is unavailable. Check your vault before retrying.')
  }
  const body=[d.text?(d.source==='processed'?'Summary':'Transcript')+'\n\n'+d.text:'',d.path?'Recording · '+d.path:''].filter(Boolean).join('\n\n');
  const saved=await api('/api/vault/notes','POST',{title:d.title,body,folder:'inbox'});
  if(error.isConnected)filed('Meeting note',savedNoteAction(saved?.id,'inbox'));else void refresh()
 }catch(e){
  fig.react('idle');d.busy=false;name.disabled=false;
  buttons.forEach(b=>b.disabled=b.dataset.act==='edit-meeting'&&!!d.path);
  error.textContent=(d.path?'Recording saved at '+d.path+'. Retry to save the note. ':'')+e.message
 }
}
let zone:string|undefined,loadedDay='';
const firstName=()=>String(life?.person?.alias||'').trim().split(/\s+/)[0].slice(0,32).replace(/^\p{Ll}/u,c=>c.toLocaleUpperCase());
const guidedSetup=()=>release&&!fixture&&!localTrial&&!preview;
let signals:Signal[]=[],savedStrategies:StrategyPlan[]=[],pauseUntil=0;
const planText=(raw:string)=>addressed(raw).replace(/^(?:(?:okay|ok|hey|so|hi|hello)[ ,.!]+)+/i,'').replace(/\s+/g,' ').trim();
let preparing:StrategyRequest|undefined;
function planAhead(raw:string){
 if(!guidedSetup()||!life||locked||document.hidden||journalIntent(raw))return;
 const goal=threadGuide.planGoal(planText(raw));
 if(!goal||goal.length>350||/[<>]/.test(goal)||healthIntent(goal)||needsOutcome(goal)||strategyIntent(goal)!=='draft')return;
 preparing?.abort();
 const job=preparing=requestStrategy(api,goal,localDates(zone)(new Date()),focusFor(goal),needsOutcome(planText(raw))?threadGuide.planNotes(planText(raw)):[]);
 return ()=>{if(preparing===job){preparing=undefined;job.abort()}}
}
function advise(goal='',index=-1,voice=false,answered=false,fromPillar=false,observations:string[]=[]){
 const early=answered&&preparing?.goal===goal?preparing:undefined;
 if(early)preparing=undefined;
 const today=()=>localDates(zone)(new Date());
 if(!signals.length)signals=strategySignals({life,events,today:today(),book:{version:'',tasks:[]},seasons:currentPlans});
 // Keep requests to leave the plan out of its separate AI conversation.
 // Only an explicit response to the current prompt may discard edits.
 let switchTo:{run:()=>void,until:number,root:HTMLElement}|undefined;
 const intercept=(line:string,spoken:boolean,turn:(text:string)=>void)=>{
  const sheet=dialog.querySelector<HTMLElement>('.strategyPanel');
  const pending=switchTo;switchTo=undefined;
  if(!sheet||sheet.dataset.saving)return false;
  const status=sheet.querySelector<HTMLElement>('.spMessage')!;
  const tell=(s:string)=>{status.textContent=s;const lane=sheet.querySelector('.workLane');if(lane)laneNote(lane,s);if(spoken)turn(s)};
  if(/^(?:please )?discard (?:the |this )?draft[.!]*$/i.test(line)){
   if(pending?.root===sheet&&pending.until>Date.now()&&sheet.hasAttribute('data-unsaved')){
    pending.run()
   }else tell('Your draft is still here. Tell me where you’d like to go.');
   return true
  }
  if(pending&&/^(?:stay(?: here)?|cancel|never mind|no(?: thanks)?)[.!]*$/i.test(line)){
   tell('We’ll stay here. What would you like to change?');return true
  }
  const reflect=dailyReflection(line);
  const calendar=timeView(line)||/^(?:(?:could|can|would) you |please )?(?:open|show(?: me)?) (?:my |the )?calendar[.!?]*$/i.test(line);
  const block=/^(?:(?:could|can|would|will) you |please |help me )*(?:find|block|reserve|schedule|make) (?:me )?(?:some time|time|half an? hours?|(?:\d+|fifteen|twenty|thirty|forty five|sixty|ninety|an?|one|two) (?:mins?|minutes?|hours?))\b/i.test(line);
  if(!sheet.hasAttribute('data-unsaved')&&/^find time[.!]?$/i.test(line))return false;
  const priorStep=sheet.querySelector('.spProof strong')?.textContent?.split(' · ').slice(1).join(' · ');
  const requested=timeRequest(line,today(),sheet.hasAttribute('data-unsaved')?'Focus time':priorStep||'Focus time');
  if(!reflect&&!calendar&&!block&&!requested)return false;
  const run=()=>{
   close();
   if(reflect)startReflection(spoken);
   else if(requested)openGuidedPillar(3,spoken,false,false,requested);
   else if(block)journey.open('quick',3,line);
   else openGuidedPillar(3,spoken,false)
  };
  if(!sheet.hasAttribute('data-unsaved'))run();
  else{
   switchTo={root:sheet,run,until:Date.now()+45000};
   tell('Your plan isn’t saved. Say “Discard draft” to '+(reflect?'reflect on today':'open your calendar')+', or “Stay here”.')
  }
  return true
 };
 endPlanning=strategyPanel({api,life,events,signals,show,escape,today,connect:connectInput,intercept,observations,
  refresh:()=>{planChanged=true;void refresh()},
  later:()=>{pauseUntil=Date.now()+4*3600000;close();paint()},
  open:key=>{close();handle(key)},
  calendar:(request,spoken=false)=>{close();openGuidedPillar(3,spoken,false,false,request)}
 },goal,index,voice,answered&&!early,fromPillar,early);
 dialog.querySelector('.strategyPanel')?.addEventListener('input',()=>{switchTo=undefined})
}
let currentPlans:Season[]=[],stepPause='',planChanged=false;
const hasPlan=()=>currentPlans.length>0||tasks.some(t=>t.tags?.includes('focus')&&t.tags.some(tag=>/^season-/.test(tag)));
const activeStep=()=>guidedSetup()&&life&&life.today!==stepPause?nextStep(currentPlans,tasks,life.today,clock(sceneTime())):undefined;
let identityVersion=0,tourAcknowledgement=false;
const canName=()=>typeof life?.assistantName==='string';
function receivedName(name:string){
 if(locked||!life||typeof name!=='string')return;
 tourAcknowledgement=trail.step()===2&&dialog.hidden&&(voiceActive||typed);
 identityVersion++;life.assistantName=name;applyName(name);inputState();trail.named()
}
async function persist(name:string){
 if(!canName()||locked)throw Error('Update the Mac first.');
 const data=await api('/api/assistant-name','PUT',{name},AbortSignal.timeout(10000));
 if(typeof data.assistantName!=='string')throw Error('Could not confirm name');
 receivedName(data.assistantName);fig.react('confirm')
}
function renameAssistant(){
 show('What would you like to call me?',
  '<form class="nameEditor"><label>Assistant name<input name="nickname" autocomplete="off" maxlength="40" value="'+escape(nickname())+'" placeholder="Monosapiens" required></label>'+
  tone('You can also say “I’ll call you…” in voice chat. Your name and the Monosapiens logo stay the same.')+
  '<div role="status"></div><button type="submit" class="metal">Save name '+i('next',17)+'</button>'+
  (nickname()?'<button type="button" class="link" data-default>Use Monosapiens again</button>':'')+'</form>','Your assistant');
 const form=dialog.querySelector<HTMLFormElement>('.nameEditor')!;
 const input=form.querySelector('input')!;
 async function save(value:string){
  const note=form.querySelector('[role=status]')!;
  note.textContent='Saving…';form.setAttribute('aria-busy','true');
  form.querySelectorAll('button,input').forEach((v:HTMLButtonElement)=>v.disabled=true);
  try{
   await persist(value);
   if(form.isConnected){close();paint()}
  }catch{
   note.textContent='I couldn’t confirm the change. Check your connection and try a short name without numbers.';
   form.querySelectorAll('button,input').forEach((v:HTMLButtonElement)=>v.disabled=false)
  }finally{form.removeAttribute('aria-busy')}
 }
 form.onsubmit=e=>{e.preventDefault();if(input.value.trim())void save(input.value.trim())};
 form.querySelector('[data-default]')?.addEventListener('click',()=>void save(''));
 input.focus();input.select()
}
function clearForGuide(){
 stopChecking();savedAction='';savedUntil=0;checkButton.hidden=true;reply='';lastQuestion='';answer.clear()
}
const canMac=()=>macDesktop&&life?.macControl===true&&!locked;
const trail=firstSteps({host,phone,fig,paint,persist,canName,canMac,handle,resetReply:clearForGuide});
function tryMac(){
 if(canMac()&&!typed&&!voiceActive&&dialog.hidden&&!field.value.trim())void sendText('Open Calculator',false)
 else if(field.value.trim())field.focus()
}
function progressTarget(text:string,current?:number){
 const area=current??threadGuide.focus()?.index;
 const explicit=growthIntent(text,area);
 return explicit>=0?explicit:progressArea(text,area,signals.find(s=>hasGrowth(s.index)&&s.priority>0)?.index)
}
function startReflection(spoken:boolean){
 threadGuide.clear();
 records.handle('rec-journal',true);
 const sheet=dialog.querySelector<HTMLElement>('.isReflection');
 if(sheet&&spoken)sheet.dataset.aloud='1'
}
function reflectionReady(editor:ReflectionEditor){
 if(!editor.active()||locked)return;
 const slot=editor.mount,voice=slot.closest<HTMLElement>('.isReflection')?.dataset.aloud==='1';
 let pending='',busy=false;
 const guide=connectInput(slot,receive);
 function tell(text:string,said:boolean){
  if(!editor.active()||document.hidden)return;
  laneNote(slot,text);
  if(said)guide.read(text);else guide.ready()
 }
 async function receive(line:string,said:boolean){
  if(!editor.active()||busy)return;
  const text=addressed(line).trim().replace(/[.!?]+$/,'');
  if(/^(?:stay here|keep editing|never mind|cancel that)$/i.test(text)){
   pending='';tell('We’ll stay here. What else would you like to add?',said);return
  }
  // Commands can move between tools, but the reflection itself stays
  // local to this editor. Never forward journal contents as chat context.
  const move=/^(?:go back|back|exit|close|go to overview)$/i.test(text)?'back':
   (timeRequest(text,localDates(zone)(new Date()))||timeView(text)||strategyIntent(text)==='draft'||
    progressTarget(text)>=0||names.some(n=>['open ','show me '].some(p=>p+n.toLowerCase()===text.toLowerCase())))?text:'';
  function navigate(destination:string){
   if(destination==='back'){handle('close');return true}
   return planRequest(destination,said)
  }
  if(move){
   if(records.unsaved()){
    pending=move;tell('Your reflection is still a draft. Say “Save this reflection” to save it and move on, or “Stay here”.',said);
   }else if(!navigate(move))tell('Your entry is still here. Try “Open Time” or “Go back”.',said);
   return
  }
  busy=true;
  const form=slot.querySelector('form')!;
  form.inert=true;
  try{
   const result=await editor.submit(line);
   if(!editor.active()||document.hidden||result.status==='closed')return;
   if(result.status==='saved'&&pending){
    const next=pending;pending='';
    if(navigate(next))return
   }
   if(result.status==='draft')pending='';
   form.inert=false;
   tell(result.reply,said)
  }finally{busy=false;form.inert=false}
 }
 endPlanning=()=>guide.stop();
 if(voice){(document.activeElement as HTMLElement)?.blur();guide.read(editor.prompt)}
 else tell(editor.prompt,false)
}
function connectInput(root:HTMLElement,receive:(text:string,voice:boolean)=>void,interrupt?:()=>void){
 const guide=guideInput(root,(line,said)=>{laneNote(root,line,'you');receive(line,said)},{api,fig,native,speech,interrupt,aloud:spokenReplies,
  available:()=>guidedSetup()&&(!isRemote()||native)&&!!navigator.mediaDevices?.getUserMedia})
 mountLane(root);
 return {...guide,read:(text:string)=>{laneNote(root,text);guide.read(text)}}
}
// Typed and spoken answers share the same destinations and review steps.
// No dashboard action follows from arbitrary model output.
let resumeStop=0,resumeReplay=false,resumeAloud=false;
function openGuidedPillar(target:number,voice:boolean,fromTour:boolean,alreadySpoken=false,request?:TimeDraft,growth=false,lead=''){
 if(threadGuide.focus()?.index!==target)threadGuide.remember(target);
 // Let the existing camera enter the real dashboard first. Mount the
 // conversation outside the asynchronous data view so a refresh keeps it.
 const run=sessionEpoch;
 const observer=new MutationObserver(mount);
 const timer=window.setTimeout(stop,8500);
 function stop(){clearTimeout(timer);observer.disconnect()}
 function mount(){
  if(document.hidden||run!==sessionEpoch||locked){stop();return}
  const sheet=dialog.querySelector<HTMLElement>('.psSheet[data-pillar="'+target+'"]');
  if(!sheet){if(!dialog.hidden)stop();return}
  stop();
  if(growth){
   sheet.setAttribute('data-request-growth','');
   sheet.querySelector<HTMLButtonElement>('[data-growth][aria-pressed=false]')?.click()
  }
  if(sheet.querySelector('.psAsk'))return;
  const box=document.createElement('div');box.className='psAsk';
  const notice=document.createElement('div');notice.className='psSpeakHint';notice.role='status';
  const reply=document.createElement('div');box.append(notice,reply);sheet.append(box);
  const chat=connectInput(reply,(line,said)=>{
   const text=addressed(line).replace(/[.!?]+$/,'');
   if(/^(?:go back|back|exit|close|go to overview|done)$/i.test(text)){handle('close');return}
   if(/^(?:continue|resume)(?: the)? tour$/i.test(text)){handle('tour-continue');return}
   if(progressTarget(text,target)===target){
    const toggle=sheet.querySelector<HTMLButtonElement>('[data-growth]');
    if(toggle?.getAttribute('aria-pressed')==='false')toggle.click();
    else if(!toggle)sheet.setAttribute('data-request-growth','');
    sheet.scrollTop=0;say('Here’s your '+names[target]+' growth review.',said);return
   }
   if(target===3&&timeInstruction(sheet,text,say,said))return;
   const layout=layoutIntent(text,target);
   if(layout?.index===target){
    sheet.querySelector('.psLayouts')?.dispatchEvent(new Event('growth-close'));
    setPillarLayout(target,layout.mode);fig.react('confirm');
    say(layout.mode==='default'?'Back to the original layout.':(layout.mode==='goals'?'Goals':'Activity')+' now comes first in '+names[target]+'.',said);
    sheet.scrollTop=0;return
   }
   if(planRequest(line,said,target,fromTour))return;
   if(threadGuide.focus()?.index!==target)threadGuide.remember(target);
   if(journalIntent(line)){
    if(canLeave()){close();field.value=line;inputState();void submit()}
    return
   }
   void askHere(line,said)
  });
  async function askHere(line:string,said:boolean){
   if(typed||voiceActive||field.value.trim()||approvals.length){
    say('Please finish the current message first.',false);return
   }
   const form=reply.querySelector('form')!;
   let packet:unknown,follow=said,away=false;
   const stop=document.createElement('button');
   stop.type='button';stop.className='wlStop';stop.textContent='Stay in text';
   stop.onclick=()=>{follow=false;stop.remove()};
   if(said)box.append(stop);
   const leave=()=>{away=true;follow=false;stop.remove()};
   document.addEventListener('visibilitychange',leave,{once:true});
   const active=()=>box.isConnected&&run===sessionEpoch&&!locked&&!document.hidden;
   function preview(draft:string){
    if(!active())return;
    notice.textContent=draft;
    laneNote(reply,draft,'guide',true)
   }
   form.inert=true;
   try{
    preview('Thinking…');
    const response=await sendText(line,true,preview,item=>{packet=item});
    if(!active())return;
    form.inert=false;
    if(!response){
     if(field.value===line){field.value='';inputState()}
     const input=form.querySelector('input')!;
     if(!input.value){input.value=line;input.dispatchEvent(new Event('input'))}
     say('No reply received. Check your chat before trying again.',false);return
    }
    const item=proposal(packet);
    const editing=sheet.contains(document.activeElement)&&document.activeElement?.matches('input,select,textarea,[contenteditable="true"]');
    // Only an explicit change of view may replace this work. Never move
    // away from a draft because of a late answer or an inferred suggestion.
    if(!away&&!editing&&item&&shouldOffer(line)&&automatic(item,line)&&actionLabel(item)&&
       (item.action!=='open'||item.index!==target)&&!field.value.trim()&&!approvals.length&&
       !studio.unsaved()&&!records.unsaved()&&!brief.active()&&canLeave()){
     close();
     if(openProposal(item,follow,response,line))return
    }
    say(response,follow&&!editing);
    if(!away&&!follow&&!editing)chat.ready()
   }finally{
    form.inert=false;stop.remove();document.removeEventListener('visibilitychange',leave)
   }
  }
  const nextLabel=['Welcome','Maya’s proposal','Time','Growth',...names][resumeStop];
  const cue=nextLabel?'Up next · '+nextLabel:'Last stop.';
  function say(line:string,aloud:boolean){
   notice.textContent='';
   if(!fromTour||line!==cue){
    const message=document.createElement('span');
    message.className='wlMessage';message.textContent=line;
    notice.append(message);laneNote(reply,line)
   }
   if(fromTour){
    const label=document.createElement('span');
    label.className='wlNext';label.textContent=cue;
    notice.append(label);
    const next=document.createElement('button');next.type='button';next.className='psContinue';
    next.textContent=resumeStop>=16?'Finish tour':'Continue tour';
    next.onclick=()=>handle('tour-continue');notice.append(next)
   }
   if(aloud)chat.read(line)
  }
  if(growth){
   const select=document.createElement('select');
   select.className='wlArea';select.setAttribute('aria-label','Growth area');
   names.forEach((name,n)=>{if(hasGrowth(n))select.add(new Option(name+' growth',String(n),false,n===target))});
   select.onchange=()=>{
    if(!canLeave()){select.value=String(target);return}
    const n=Number(select.value);close();openGuidedPillar(n,false,fromTour,false,undefined,true)
   };
   box.insertBefore(select,notice)
  }
  if(!voice&&!request)chat.ready();
  endPlanning=()=>chat.stop();
  if(request){
   notice.textContent='Checking your calendar…';
   laneNote(reply,notice.textContent,'guide',true);
   prefillTime(sheet,request,message=>{if(box.isConnected&&!document.hidden)say(message,voice)});
   return
  }
  say(lead||(growth?'Here’s your '+names[target]+' growth review.':fromTour?cue:target===3?'Try “tomorrow” or “block 45 minutes for writing”.':'Try “activity first”, “open '+names[(target+1)%12]+'” or “go back”.'),false);
  if(voice&&spokenReplies()){
   if(alreadySpoken)chat.listen();
   else chat.read(growth?'Here’s your '+names[target]+' growth review. Which part should we explore?':target===3?'Here’s your day. What would you like to make time for?':'Here’s '+names[target]+'. What would you like to see next?')
  }
 }
 observer.observe(dialog,{childList:true,subtree:true});
 handle('pillar-'+target);mount()
}
// The same signed-in conversation owns typed, spoken and onboarding turns.
// No raw calendar, journal, task or vault text is added to the model request.
function guideContext(){
 if(!guidedSetup()||!life||locked||isRemote())return;
 const sheet=dialog.querySelector<HTMLElement>('.sheet');
 const view=sheet?.classList.contains('strategyPanel')?'plan':sheet?.classList.contains('isReflection')?'reflect':
  sheet?.querySelector('[data-growth][aria-pressed=true]')?'growth':sheet?.dataset.pillar==='3'?'time':
  sheet?.classList.contains('psSheet')?'open':undefined;
 const draftPillar=firstWeek.draftPillar()
 return {...threadGuide.context(Date.now()<pauseUntil?[]:guideSignals(signals)),...(view?{view}:{}),...(draftPillar?{draftPillar}:{})}
}
function openProposal(item:Proposal,spoken:boolean,response:string,accepting=''){
 if(!guidedSetup()||!life||locked||typed||voiceActive||document.hidden||brief.active()||
    (field.value.trim()&&field.value.trim()!==accepting)||approvals.length||approveSpeech||
    (!dialog.hidden&&sourcePage()!=='chat-main')||!canLeave())return false;
 const {action,index,title,why}=item;
 if(!actionLabel(item))return false;
 handsFree=false;field.value='';inputState();clearForGuide();guide.quiet();
 if(action==='reflect'){
  startReflection(spoken);return true
 }
 if(index>=0)threadGuide.remember(index,title);
 if(action==='open'||action==='growth'){
  if(!dialog.hidden){
   const prior=backTo;close();backTo=[...prior,'chat-main']
  }
  const target=index>=0?index:progressTarget('growth');
  openGuidedPillar(target,spoken,false,spoken,undefined,action==='growth',why||response.slice(0,180));
 }else if(action==='time'){
  const draft=timeRequest(accepting,localDates(zone)(new Date()))||timeRequest(title,localDates(zone)(new Date()));
  if(draft){if(!dialog.hidden)close();openGuidedPillar(3,spoken,false,false,draft)}
  else journey.open('quick',index>=0?index:3,title)
 }else if(action==='goal'){
  endPlanning=pillarDraft(index,title,{api,show,refresh,escape,fig,close,spoken:false,connect:connectInput,
   handle:key=>{
    if(!canLeave())return;
    close();
    if(key==='pillar-'+index)openGuidedPillar(index,false,false);else handle(key)
   },
   route:(line,said,n)=>planRequest(line,said,n)});
  const body=dialog.querySelector('.pdBody');
  if(why&&body){
   const explanation=document.createElement('p');
   explanation.className='guideRationale';explanation.textContent=why;
   body.querySelector('.pdLabel')?.before(explanation)
  }
 }else if(action==='plan')advise(title,index,spoken,false);
 return true
}
function guidedReply(prompt:string,response:string,packet:unknown,spoken:boolean,inline=false){
 if(!guidedSetup()||!life||locked||typed||voiceActive||!response.trim()||document.hidden||approvals.length||
    !shouldOffer(prompt)||journalIntent(prompt)||answer.journaling()||brief.active()||field.value.trim()||
    (inline?sourcePage()!=='chat-main':!dialog.hidden))return false;
 const item=proposal(packet);
 if(!item)return false;
 const container=inline?dialog.querySelector<HTMLElement>('.chatGuide'):host.querySelector<HTMLElement>('.answerWrap:not([hidden]) .replyGuide');
 if(!container)return false;
 // Small talk isn't a goal. Keep the last actionable focus until the
 // user changes it, instead of planning around a generic welcome.
 if(item.action!=='discuss'&&item.action!=='growth'&&item.action!=='reflect'&&(item.index>=0||item.title))threadGuide.remember(item.index,item.title,prompt);
 if(!actionLabel(item))return false;
 if(automatic(item,prompt)&&openProposal(item,spoken,response))return true;
 threadGuide.suggest(item);
 const active=()=>container.isConnected&&!document.hidden&&!locked&&threadGuide.pending(item);
 const action=document.createElement('button'),later=document.createElement('button');
 action.type=later.type='button';action.textContent=actionLabel(item);later.textContent='Not now';later.className='guideLater';
 function remove(){if(container.contains(action))container.replaceChildren()}
 later.onclick=()=>{if(active())threadGuide.clear();remove()};
 action.onclick=()=>{
  if(!active()){remove();return}
  if(openProposal(item,false,response))remove()
 };
 container.replaceChildren();
 const detail=[item.title,item.why].filter(v=>v&&!response.includes(v)).join(' · ');
 if(detail){
  const reason=document.createElement('span');reason.className='guideReason';reason.textContent=detail;
  container.append(reason)
 }
 container.append(action,later);
 window.setTimeout(remove,120000);
 // Showing an option should not stop an ongoing hands-free conversation.
 return false
}
function planRequest(raw:string,spoken=false,current?:number,fromTour=false,liveReply=false,follow=false){
 if(!guidedSetup()||!life||locked||typed||voiceActive||document.hidden||journalIntent(raw))return false;
 const text=planText(raw);
 const chosen=threadGuide.accept(addressed(raw));
 if(chosen==='dismiss'){
  dismissOffer();
  if(!spoken){field.value='';inputState()}
  return !spoken
 }
 if(chosen&&(!field.value.trim()||field.value.trim()===raw.trim()))return openProposal(chosen,spoken&&(!liveReply||follow),'',raw.trim());
 if(asksForDiscussion(text)&&strategyIntent(text)!=='review')return false;
 const reflection=dailyReflection(text),health=healthIntent(text),quick=firstAction(text),timed=timedPriority(text);
 if(reflection||health||quick||timed){
  if(!dialog.hidden&&!canLeave())return true;
  if(spoken)handsFree=false;
  field.value='';inputState();clearForGuide();guide.quiet();
  // Replace the sheet in place so Back returns to its real source.
  if(reflection)threadGuide.clear();
  else if(quick!=='first-help')threadGuide.remember(health?2:timed?.index??Number(quick.slice(6)),health?'':text);
  if(reflection)startReflection(spoken&&(!liveReply||follow));
  else if(health)healthConversation(text,{api,show,escape,handle,compose,refresh,voice:spoken&&!liveReply,canDictate:native,canLeave});
  else if(timed)journey.open('quick',timed.index,text);
  else if(quick==='first-help'&&signals[0]?.priority>=3&&Date.now()>=pauseUntil)advise('',signals[0].index);
  else handle(quick);
  return true
 }
 const today=localDates(zone)(new Date());
 const strategy=strategyIntent(text);
 const layout=layoutIntent(text,current);
 const plan=careerIntent(text,today);
 const draft=pillarIntent(text);
 const direct=text.match(/^(?:please )?(?:show(?: me)?|open|go to|take me to|bring up) (?:(?:the|my) )?([a-z]+)(?: pillar)?[.!?]*$/i);
 const index=direct?names.findIndex(name=>name.toLowerCase()===direct[1].toLowerCase()):-1;
 const growth=progressTarget(text,current);
 const slot=timeRequest(text,today);
 const target=growth>=0?growth:layout?.index??(timeView(text)||slot?3:index);
 if(!strategy&&!plan&&!draft&&target<0)return false;
 if(spoken&&dialog.querySelector('.careerPanel[data-unsaved]'))return false;
 if(!dialog.hidden&&!canLeave())return true;
 if(spoken)handsFree=false;
 field.value='';inputState();clearForGuide();
 if(!dialog.hidden){
  const origin=sourcePage(),prior=backTo;
  close();
  if(origin==='chat-main')backTo=[...prior,'chat-main']
 }
 guide.quiet();
 if(strategy){
  const goal=strategy==='draft'?threadGuide.planGoal(text):'';
  const n=focusFor(goal||text),target=n>=0?n:current??(goal!==text?threadGuide.focus()?.index:undefined)??-1;
  const observations=goal!==text&&needsOutcome(text)?threadGuide.planNotes(text):[];
  if(goal&&!needsOutcome(goal))threadGuide.remember(target,goal);
  advise(goal,target,spoken&&(!liveReply||follow),liveReply,false,observations);return true
 }
 if(target>=0){
  if(layout)setPillarLayout(target,layout.mode);
  openGuidedPillar(target,spoken&&(!liveReply||follow),fromTour,liveReply,slot,growth>=0);return true
 }
 const options={api,show,refresh,escape,fig,close,spoken,connect:connectInput,
  handle:(key:string,voice=false)=>{
   if(!canLeave())return;
   if(/^pillar-\d+$/.test(key))openGuidedPillar(Number(key.slice(7)),voice,fromTour);
   else{close();handle(key)}
  },
  route:(line:string,voice:boolean,n?:number)=>planRequest(line,voice,n,fromTour)};
 if(plan){
  threadGuide.remember(6,text);
  endPlanning=careerPlan(plan,{...options,today,zone,local:windowsSettings(),fromTour,liveReply,follow});
 }else if(draft){threadGuide.remember(draft.index,draft.goal);endPlanning=pillarDraft(draft.index,draft.goal,options)}
 return true
}
const glide=guidedTour({phone,host,fig,brief,dialog,connect:connectInput,first:firstName,
 year:()=>{const day=localDates(zone)(new Date());return Number(day.slice(0,4))+Number(day.slice(5,7)>='10')},
 respond(text:string,voice:boolean,n:number,next:number,replay:boolean,aloud:boolean,firstTurn=false){
  resumeStop=next;resumeReplay=replay;resumeAloud=aloud;
  if(firstTurn&&(firstAction(text)||timedPriority(text)))trail.start(true);
  if(planRequest(text,voice,n,!firstTurn))return;
  if(n>=0&&/^(?:i (?:want|hope|plan|aim|would like) to|i[’']d like to|a morning|learn|call|study|start|walk|make time|save|run|finish|practice|lead|become|take|build|read|create|meet|spend|go |develop|grow|earn|cook|pray|exercise|improve)\b/i.test(text)&&!journalIntent(text)&&!healthIntent(text)&&!tourRoute(text)&&!/^(?:show|open|what|when|where|can you|tell me|how|why|help|do |no\b|skip\b|stop\b)/i.test(text)){
   if(planRequest('My '+names[n]+' goal is '+text,voice,n,true))return
  }
  field.value=text;inputState();void submit()
 },
 valid:()=>!!life&&!locked&&!typed&&!voiceActive&&!field.value.trim(),
 tryTime(next:number,replay:boolean,aloud:boolean){
  resumeStop=next;resumeReplay=replay;resumeAloud=aloud;clearForGuide();
  openGuidedPillar(3,false,true,false,{title:'Focus time',minutes:45})
 },
 land(automatic:boolean,aloud:boolean,listen:boolean){
  trail.start(automatic);
  if(!trail.step())return;
  const start=()=>{
   if(!document.hidden&&dialog.hidden&&trail.step()===1&&!locked&&!voiceActive&&!typed&&!field.value.trim()&&life)handle('start-live')
  };
  if(!listen&&!matchMedia('(pointer:coarse)').matches)field.focus({preventScroll:true});
  // An explicit exit from the first prompt must not ask the same question again.
  if(!automatic||aloud||listen)guide.question(aloud,listen?start:undefined);
  if(listen&&!aloud)start()
 }
});
function macResult(text:string){
 if(trail.step()!==4||!dialog.hidden||locked||!canMac())return;
 clearForGuide();paint();trail.result(text)
}
const setup=release?setupNudge(host,viewport,()=>zone,()=>handle('setup-continue'),paint,trail):null;
const knownPillar=()=>life?.pillars.some(p=>p.parts?.card>0||p.answered>0);
const starting=()=>guidedSetup()&&!!life&&!knownPillar()&&!activity.length&&!tasks.length&&!events.length&&!taskState&&!hasPlan();
function readDay(){
 return dayBrief({today:life.today,now:clock(sceneTime()),tasks:dailyTasks(tasks,life.today),events,calendarState,taskState,timeFor})
}
function showDay(sample=false){
 const data=sample?exampleBrief():readDay();
 if(!data.signal){close();paint();return}
 const stamp=sample?'Example  ·  08:30':fmt(sceneTime(),{weekday:'long',day:'numeric',month:'short'})+'  ·  '+data.now;
 show(sample?'A morning brief':escape(data.title),renderBrief(data,sample,{escape,btn,icon:i,listen:native||macDesktop||macPhone,weekly:laneAvailable()&&!field.value.trim()&&!firstWeek.draftPillar()}),
  escape(stamp),'dayBrief');
 const summary=dialog.querySelector<HTMLButtonElement>('.dbListen');
 const source=events;
 // A refresh can reorder index-based events while the sheet is open.
 dialog.querySelector('.dayBrief')!.addEventListener('click',ev=>{
  if(!sample&&source!==events&&(ev.target as Element).closest('.dbBody button')){
   ev.stopPropagation();
   if(life&&!locked)showDay()
  }
 },true);
 if(summary)summary.onclick=ev=>{
  ev.stopPropagation();
  void speech.read(summary,data.spoken)
 };
 const discuss=dialog.querySelector<HTMLButtonElement>('.dbBody [data-act="brief-discuss"]');
 if(discuss)discuss.onclick=ev=>{
  ev.stopPropagation();
  if(!life||locked||typed||voiceActive||!canLeave())return;
  // Show the exact request in the existing conversation editor. The user
  // can amend or speak it. Never submit calendar titles or overwrite a draft.
  if(field.value.trim()){handle('chat-main');return}
  close();field.value=data.prompt;inputState();handle('chat-main')
 }
}
function updateSetup(quiet=false){
 const prior=host.dataset.tourStep;
 if(life&&guidedSetup()&&(!quiet||trail.step()))setup?.paint(life.pillars,firstName(),hasPlan()||!!tasks.length);
 else setup?.clear();
 if(prior!==host.dataset.tourStep)inputState()
}
function reminderChanged(){setup?.readDay();paint()}
window.addEventListener('storage',ev=>{
 if(ev.key==='ms.interaction.setupDay'||ev.key==='ms.interaction.setup')reminderChanged()
});
function fmt(date:Date,options:Intl.DateTimeFormatOptions){
 return new Intl.DateTimeFormat('en-GB',{...options,timeZone:zone}).format(date)
}
const clock=(date:Date)=>fmt(date,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dateText=(date:Date)=>fmt(date,{weekday:'long',day:'numeric',month:'long'});
function updateClock(){
 const now=sceneTime(),time=clock(now),h=+time.slice(0,2),night=h<6||h>=20;
 $('clock').textContent=time;
 $('zone').textContent=zone==='Asia/Singapore'?'SGT':fmt(now,{timeZoneName:'short'}).split(' ').at(-1)!;
 const first=firstName();
 const stamp=i(night?'moon':h<10?'rise':'sun',16)+dateText(now);
 if($('date').dataset.stamp!==stamp){
  $('date').dataset.stamp=stamp;
  $('date').innerHTML=release?btn('timeline',stamp+i('down',12),'dateTimeline','Open timeline · '+dateText(now)):stamp
 }
 offerTour();
 $('hello').innerHTML=(h<5?(first?'Welcome back':'A quiet moment'):h<12?'Good morning':h<18?'Good afternoon':'Good evening')+(first?', <span>'+escape(first)+'</span>':'')+'.';
 sky(night?7:h<10?0:h<14?3:h<18?4:5)
}
function timeFor(ev:any){
 if(ev.all_day)return 'All day';
 const t=String(ev.start||ev.time||'');
 if(/^\d\d:\d\d/.test(t))return t.slice(0,5);
 return isNaN(Date.parse(t))?'–':clock(new Date(t))
}
let growthDay='',growthHint:GrowthHint|null=null;
function checkGrowth(snap:any){
 if(!guidedSetup()||firstVisit()||starting()||growthDay===snap.today||!dialog.hidden||!snap.today||guide.active()||glide.active())return;
 const at=sessionEpoch;
 growthDay=snap.today;growthHint=null;
 void growthInvitation(snap,api,signals).then(hint=>{
  if(!hint||sessionEpoch!==at||life!==snap||locked||typed||voiceActive||field.value.trim()||reply||
     !dialog.hidden||brief.active()||guide.active()||glide.active()||document.hidden||composer.active())return;
  growthHint=hint;paint()
 }).catch(()=>{/* A failed optional review should never hold up the day. */})
}
function paint(){
 updateClock();composer.update();
 const readyForBrief=!!life&&guidedSetup()&&!!calendarState&&!trail.step()&&!guide.active()&&!glide.active();
 const summary=readyForBrief?readDay():null;
 const welcome=readyForBrief&&laneAvailable()&&starting()&&!approvals.length&&!people.length&&!location.search;
 const attention=!!summary?.signal&&!approvals.length&&!activeStep()&&Date.now()>=pauseUntil;
 host.toggleAttribute('data-first-day',welcome);
 updateSetup(welcome||attention&&!hasPlan());
 host.querySelector('.dcProfile')!.innerHTML=face(life?.person?.alias||'M');
 if(!life){deck.clear();day.clear();return}
 const {next,pending,open}=deck.render({life,events,tasks,people,approvals,calendarState,taskState,queueState,peopleState,timeFor,clock,native,zone,refresh});
 const step=pending?undefined:activeStep();
 const labelled=open.map(task=>{
  const plan=currentPlans.find(p=>task.tags?.includes(p.tag));
  const strategy=task.tags?.find((t:string)=>t.startsWith('strategy-'));
  const n=strategy?names.findIndex(name=>strategy.startsWith('strategy-'+name.toLowerCase()+'-')):-1;
  return plan?{...task,n:names.indexOf(plan.pillar)}:n>=0?{...task,n}:task
 });
 const hour=Number(clock(sceneTime()).slice(0,2));
 const insight=guidedSetup()&&!starting()&&hour>=8&&hour<20&&Date.now()>=pauseUntil&&signals[0]?.priority>=3?signals[0]:undefined;
 const introduce=starting()&&setup?.firstChoice()&&!pending;
 const birthday=release&&!preview&&!starting()&&Date.now()>=pauseUntil?circleReminder(people,life.today):'';
 if(location.protocol==='file:'&&laneAvailable())try{
  const recent=sessionStorage.getItem('lane.changed');
  if(recent){updatedRooms(recent.split(','));sessionStorage.removeItem('lane.changed')}
 }catch{}
 const daily=day.paint({life,suggestion:insight?.question,events,open:labelled,people,approvals,calendarState,taskState,queueState,timeFor,clock,now:sceneTime()},step?.question||(!pending&&!birthday&&insight?insight.question:undefined));
 if(welcome||attention){
  const invitation=host.querySelector<HTMLButtonElement>('.dayAsk')!;
  invitation.dataset.act=welcome?'compose':'daily-brief';
  invitation.querySelector('span')!.textContent=welcome?'What’s one thing you’d like off your mind this week?':summary!.signal
 }
 // A single check-in is enough. Keep the preview for unrelated tasks and events.
 $('cmPeek').toggleAttribute('data-same-task',!!step?.task&&daily.action==='rec-task-'+step.task.id);
 if(!typed&&!voiceActive){
  if(savedAction&&savedUntil>Date.now())return;
  if(savedAction){savedAction='';if(reply)say(reply)}
  if(reply)return;
  if(preview)say('Show me today’s highlights','brief-today');
  else if(pending)say('You have a request to review.','queue');
  else if(welcome)say('See an example day','daily-example');
  else if(step)say(step.when+' · '+step.label,'my-step');
  else if(birthday)say(birthday,'pillar-4');
  else if(attention&&summary?.clash.length)say('Review my day','daily-brief');
  else if(insight)say((insight.headline.startsWith(names[insight.index])?'':names[insight.index]+' · ')+insight.headline,'strategy');
  else if(growthHint&&!starting()&&Date.now()>=pauseUntil&&currentInvitation(growthHint,life,signals,Number(clock(sceneTime()).slice(0,2))))say(growthHint.revisit?growthHint.label:'A question about '+growthHint.label.toLowerCase()+' · See why','growth-review');
  else if(attention)say('Review my day','daily-brief');
  else if(guidedSetup()&&hasPlan())say('Review my plan','coach');
  else if(introduce&&!trail.step())say('Choose a goal','goal');
  else if(starting())say('','compose');
  else if(native){
   if(release&&!fixture&&!localTrial)say(tasks.some(t=>!t.done&&t.tags?.includes('focus')&&t.tags.includes('on-'+life.today))?'Review today’s focus':'Plan my day','coach');
   else if(viewport.matches||innerHeight<=725)say(daily.detail,daily.action);
   else say(daily.period==='evening'||daily.period==='night'?'Look back on today':'Show my day','brief-today')
  }
  else if(next>=0||activity.length||tasks.some(t=>!t.done&&t.star))say('Show me today’s highlights','brief-today');
  else say(localTrial?'Tell me who you met today.':'','compose')
 }
}
// Setup can open a background tab. A profile save can also finish while
// hidden. Wait for the same authenticated session to become visible, and
// never take over from another activity or a draft.
function whenVisibleForIntro(run:()=>void){
 const sessionAtStart=sessionEpoch;
 const enter=()=>{
  if(sessionAtStart!==sessionEpoch||locked||!life||typed||voiceActive||!dialog.hidden||
     field.value.trim()||composer.active()||brief.active()||guide.active()||glide.active())return;
  run()
 };
 if(!document.hidden)enter();
 else document.addEventListener('visibilitychange',()=>{if(!document.hidden)enter()},{once:true})
}
async function refresh(){
 if(!authorized)return;
 const n=++epoch;
 if(preview){
  const sample=showcaseData();
  life=sample.life;events=sample.events;activity=life.activity;people=sample.people;tasks=sample.tasks;zone=life.person.timezone;
  field.placeholder='Ask about your day…';
  ready();status('Singapore');paint();
  if(n===1&&wanted==='welcome')guide.start(firstName(),true);
  else if(n===1&&(assets.gallery||new URLSearchParams(location.search).get('gallery')==='all'))handle('brief-gallery');
  else if(n===1&&new URLSearchParams(location.search).get('brief')==='today')window.setTimeout(()=>{if(dialog.hidden&&!brief.active()&&!field.value&&!voiceActive&&!document.hidden)handle('brief-today')},2250);
  else if(n===1&&startAt==='all')handle('pillars');
  else if(n===1&&/^(0?[1-9]|1[0-2])$/.test(startAt))handle('pillar-'+(Number(startAt)-1));
  else if(n===1&&walkthrough&&!new URLSearchParams(location.search).has('explore'))walkthrough.intro();
  return
 }
 try{
  const version=identityVersion,snap=await api('/api/life');
  if(n!==epoch)return;
  if(version!==identityVersion&&life)snap.assistantName=life.assistantName;
  applyName(snap.assistantName||'');
  locked=false;
  if(!Array.isArray(snap.pillars))throw Error('Waiting for your vault.');
  modelLabels(snap.chatModels||{},!native&&!macDesktop);
  setGuideProvider(snap.voice?.eleven,macDesktop);
  zone=snap.person?.timezone||undefined;configurePillarLayouts(snap.person);
  try{clock(new Date())}catch{zone=undefined}
  // Start the welcome as soon as we know the person, without waiting for the
  // calendar or the task and contact indexes to arrive.
  const today=new Date(),dateInProfile=localDates(zone);
  const recovering=session?.hasDraft();
  const tourRequested=!recovering&&!life&&!wanted&&guidedSetup()&&new URLSearchParams(location.search).get('tour')==='all';
  const galleryRequested=!tourRequested&&!recovering&&!life&&(release||native)&&new URLSearchParams(location.search).get('gallery')==='all';
  if(!life){
   life=snap;activity=snap.activity||[];updateClock();ready();
   host.querySelectorAll<HTMLElement>('[data-act="memory-lane"],[data-act="connections"]').forEach(el=>el.hidden=!laneAvailable());
   host.classList.toggle('hasLane',laneAvailable());
   if(laneAvailable())firstWeek.prepare({desktop:true,workspace:session?.workspace()||'',folders:Object.fromEntries(lanePillars.map((k,j)=>[k,life.pillars?.[j]?.folder||'']))});
   const directoryRequested=!tourRequested&&!recovering&&!galleryRequested&&new URLSearchParams(location.search).get('view')==='pillars';
   if(directoryRequested)handle('pillar-directory');
   if(!tourRequested&&!recovering&&!galleryRequested&&!wanted&&laneAvailable()&&new URLSearchParams(location.search).get('view')==='connections'){
    launched=true;
    const pillar=new URLSearchParams(location.search).get('pillar');
    whenVisibleForIntro(()=>connections('',lanePillars.find(key=>key===pillar)))
   }
   else if(tourRequested){
    launched=true;
    whenVisibleForIntro(()=>{
     guide.quiet();glide.start(false,spokenReplies()&&guide.soundEnabled(),true);
     if(glide.active()){
      rememberTour();
      const url=new URL(location.href);url.searchParams.delete('tour');
      try{history.replaceState(history.state,'',url)}catch{}
     }
    })
   }
   else if(recovering)launched=true;
   else if(!companion&&!macPhone&&!galleryRequested&&!directoryRequested&&!fixture&&!wanted&&!preview&&laneAvailable()&&!location.search){
    launched=true;
    void firstWeek.start(firstVisit(),false);
   }
   else if(!companion&&!macPhone&&!galleryRequested&&!directoryRequested&&!fixture&&!wanted&&firstVisit())whenVisibleForIntro(()=>guide.start(firstName()));
   else if(wanted==='welcome'){launched=true;whenVisibleForIntro(()=>guide.start(firstName(),true))}
   else if(wanted&&dialog.hidden&&!field.value.trim()&&!voiceActive&&!typed&&wanted!=='today'&&wanted!=='gallery'){launched=true;launch(wanted)}
  }
  const {start,end}=calendarBounds(today,zone);
  const loadPlans=guidedSetup()&&(planChanged||currentPlans.length||savedStrategies.length||snap.pillars.some(p=>p.parts?.card>0));
  const [t,p,q,c,season]=await Promise.all(['/api/vault/tasks','/api/vault/people',fixture||nativeRemote()?'':'/api/chat/approvals',
   '/api/calendar?'+new URLSearchParams({start:start.toISOString(),end:end.toISOString()}),loadPlans?seasonPath:''].map(path=>path?api(path).catch(()=>null):null));
  if(n!==epoch||locked)return;
  const saved=season||(!loadPlans&&guidedSetup()&&t?.tasks?.some(t=>t.tags?.includes('focus')&&t.tags.some(tag=>/^(?:season|strategy)-/.test(tag)))?await api(seasonPath).catch(()=>null):null);
  if(n!==epoch||locked)return;
  try{currentPlans=saved?readSeasons(saved):[]}catch{currentPlans=[]}
  if(version!==identityVersion&&life)snap.assistantName=life.assistantName;
  life=snap;activity=snap.activity||[];tasks=t?.tasks||[];people=p?.people||[];approvals=q?.approvals||[];
  people.sort((a,b)=>String(b.last_met||b.updated||'').localeCompare(String(a.last_met||a.updated||'')));
  taskState=t?'':'Tasks unavailable';peopleState=p?'':'People unavailable';
  queueState=q||nativeRemote()?'':fixture?'Approvals offline in test':'Cannot check approvals';
  const windowsCalendar=native&&c?.source==='windows-local';
  const live=windowsCalendar||c?.connected===true;
  events=(live?c.events:snap.calendar?.events)||[];
  if(release){
   // Cached time-only events without a trustworthy day must not reappear tomorrow.
   const cachedDay=dateInProfile(String(snap.calendar?.synced||''));
   events=eventsForDay(events,snap.today,zone,live||cachedDay===snap.today);
  }
  calendarState=windowsCalendar?'Monosapiens calendar':live?(events.length?'Calendar':'No events today'):events.length?'Cached schedule':c?'Calendar disconnected':'Calendar unavailable';
  events.sort((a,b)=>timeFor(a).localeCompare(timeFor(b)));
  try{
   savedStrategies=saved?readStrategies(saved):[];
   signals=guidedSetup()?strategySignals({life,events,seasons:currentPlans,strategies:savedStrategies,book:t||{version:'',tasks:[]},today:snap.today}):[]
  }catch{signals=[]}
  loadedDay=dateText(start);
  status(fixture?'Test vault':native?'Windows vault':localTrial?'Local trial':'Vault');paint();
  checkGrowth(snap);
  const draft=session?.restore();
  if(draft){
   field.value=draft.message;inputState();
   if(draft.message)say('Your message has been restored. Review it before sending.','compose');
   draft.journal?.();
   return
  }
  if(!launched&&wanted&&dialog.hidden&&!field.value.trim()&&!voiceActive&&!typed){launched=true;launch(wanted)}
  else if(galleryRequested&&dialog.hidden&&!field.value.trim())handle('brief-gallery');
 }catch{
  if(n!==epoch||locked)return;
  ready();status('Offline');if(!reply&&!voiceActive&&!typed)say(life?'Showing the last snapshot. Retry':'Vault unavailable. Retry','refresh');
 }
}

let entities:any[]=[];
let checkTimer=0,checkId=0;
const checkButton=$('checkChanges');
function stopChecking(){
 checkId++;clearTimeout(checkTimer);
}
function showCount(count=0){
 const caption=count+(count===1?' change':' changes');
 checkButton.innerHTML=count?caption:i('note',17);
 checkButton.title=count?'Review '+caption:'Check for changes since your message';
 checkButton.setAttribute('aria-label',checkButton.title);
 checkButton.classList.toggle('found',!!count)
}
function countRows(rows:any[]){
 const people=new Set(rows.filter(r=>r.kind==='people').map(r=>r.value.id));
 return rows.filter(r=>!(r.kind==='entities'&&r.value.type==='person'&&people.has(r.value.id))).length
}
function watchVault(){
 stopChecking();showCount();checkButton.hidden=false;
 if(preview||fixture||locked||(!native&&!macDesktop&&!macPhone&&!isRemote()))return;
 const source=dialog.hidden?null:dialog.querySelector('.mainComposer');
 const delays=[1050,2700,5000,8500,12000,18000];
 // A reply is not a save. Check the actual indexes a limited number of times.
 const id=checkId;
 const run=async(round:number)=>{
  if(id!==checkId||locked||document.hidden||(!dialog.hidden&&!dialog.querySelector('.mainComposer'))||brief.active())return;
  const result=await changes.compare();
  if(id!==checkId||locked||document.hidden)return;
  const count=countRows(result.rows);
  showCount(count);
  if(count){
   // Another device can also write to these indexes. Show the destination,
   // never attribute an unrelated change to this message.
   const rooms=result.rows.flatMap(({kind,value})=>kind==='people'?['people']:
    kind==='notes'?[String(value.folder||'').slice(3)]:
    kind==='entities'&&!value.unconfirmed?(value.pillars||[]).map((p:string)=>lanePillars[Number(p)-1]):[]);
   updatedRooms(rooms.filter(Boolean));
   if(!answer.journaling()){
    const row=result.rows.find(r=>r.kind==='people')||result.rows[0];
    const key=row.value?.id;
    const target=count>1?['Records','changes']:
     row.kind==='people'?['People',key?'rec-person-'+key:'rec-people']:
     row.kind==='notes'?['Notes',key?'rec-note-'+key:'rec-notes']:
     row.kind==='tasks'?['Tasks','rec-tasks']:['Records','changes'];
    if(dialog.hidden)answer.recent(target[0],target[1]);
    else if(source?.isConnected&&source===dialog.querySelector('.mainComposer')){
     const log=dialog.querySelector<HTMLElement>('.wfLog');
     const article=log?.lastElementChild;
     if(log&&article?.matches('article:not(.wfMe)')&&!article.querySelector('[data-vault-change]')){
      const follow=log.scrollHeight-log.scrollTop-log.clientHeight<48;
      const actions=document.createElement('div'),button=document.createElement('button');
      actions.className='laneActions';button.type='button';button.dataset.vaultChange=target[1];
      button.textContent=count>1?'Review '+count+' vault changes':target[0]+' · '+(row.label==='New'?'New record':'Updated record')+' ↗';
      button.onclick=()=>handle(target[1]);
      actions.append(button);article.append(actions);
      if(follow)log.scrollTop=log.scrollHeight
     }
    }
   }
   void refresh()
  }
  if(round+1<delays.length&&result.missing.length<4&&!count)checkTimer=window.setTimeout(()=>void run(round+1),delays[round+1]);
 };
 checkTimer=window.setTimeout(()=>void run(0),delays[0])
}
async function checkChanges(){
 stopChecking();
 show('Vault changes','<div id="changeList" aria-live="polite">'+tone('Checking your vault…')+'</div>','Since your last message');
 const target=$('changeList');
 const {rows,missing}=await changes.compare();
 if(!target.isConnected||locked)return;
 showCount(countRows(rows));
 entities=[];
 const contacts=new Set(rows.filter(row=>row.kind==='people').map(row=>row.value.id));
 const items=rows.map(({kind,value:v,label})=>{
  if(kind==='entities'){
   const tags=(v.pillars||[]).map(id=>names[Number(id)-1]||id);
   const detail=[label,({org:'Company',person:'Contact',event:'Event'})[v.type]||v.type,...tags,v.unconfirmed?'Needs review':''].filter(Boolean).join(' · ');
   if(v.type==='person'&&contacts.delete(v.id))return item('rec-person-'+escape(v.id),escape(v.name),escape(detail));
   return item('entity-'+(entities.push(v)-1),escape(v.name),escape(detail))
  }
  if(kind==='people')return contacts.has(v.id)?item('rec-person-'+escape(v.id),escape(v.name),label+' · People'):'';
  if(kind==='notes')return item('rec-note-'+escape(v.id),escape(v.title),label+' · '+escape(v.folder==='inbox'?'Inbox':v.folder));
  return item('rec-tasks',escape(v.text),label+' · Tasks')
 }).join('');
 target.innerHTML=(items||tone(missing.length===4?'There’s no saved comparison for this message. Ask me to file something in Chat, then see what changed here.':'No changes visible yet. Filing can continue after a reply.'))+
  (missing.length&&missing.length!==4?tone('Couldn’t compare '+missing.join(', ')+'.'):'')+
  '<div class="changeActions">'+small('changes','Check again','reset')+small('chat-main','Open chat','chat')+'</div>'+
  tone('This checks record summaries. Edits inside a record can be missed, and changes from other devices can appear here.')
}
const recall=makeRecall({...components,icon:i,mark,getDraft:()=>field.value,
 current:()=>({question:lastQuestion,reply,changes:!checkButton.hidden,via,pending:typed,timezone:zone})});
const shortcuts=makeShortcuts({show,btn,escape,launch:key=>key==='voice'?handle('talk'):launch(key),assets,remote:isRemote,windowsSettings});
function thread(){recall.open(lastQuestion?'latest':undefined)}
async function latestReply(){
 const at=sessionEpoch;
 const stillHere=()=>at===sessionEpoch&&!locked&&!typed&&!voiceActive&&!reply&&!field.value&&dialog.hidden;
 try{
  const {messages}=await api('/api/chats/main/messages');
  if(!stillHere())return;
  const latest=Array.isArray(messages)?messages.at(-1):undefined;
  if(latest?.role!=='assistant'||typeof latest.content!=='string'||!latest.content.trim()){handle('chat-main');return}
  const prior=messages.at(-2);
  lastQuestion=prior?.role==='user'?String(prior.content||''):'';
  via=latest.via==='voice'?'voice':'hud';
  // A historical reply has no before/after snapshot. Don't infer any changes.
  reply=latest.content;answer.show(reply,lastQuestion)
 }catch{if(stillHere())say('Open chat to check your last reply.','chat-main')}
}
function launch(key:Destination){
 if(!life||typed||voiceActive||locked||!canLeave())return;
 close();
 switch(key){
  case 'voice':handle('voice-offer');break;
  case 'write':compose();break;
  case 'chat':handle('chat-main');break;
  case 'focus':case 'meet':case 'goal':case 'coach':handle(key);break;
  case 'chats':handle('tools-chat');break;
  case 'tools':handle('tools-all');break;
  case 'reply':void latestReply();break;
  case 'settings':handle('tools-settings');break;
  case 'devices':handle('devices');break;
  case 'models':if(native&&life?.chatModels)void plan.open();else handle(windowsSettings()?'cc-connections':'tools-settings');break;
  case 'providers':handle(windowsSettings()?'cc-providers':'tools-settings');break;
  case 'capture':intake.open();break;
  case 'history':recall.open();break;
  case 'today':handle('brief-today');break;
  case 'gallery':handle('brief-gallery');break;
  case 'welcome':guide.replay(firstName());break;
  case 'widgets':shortcuts.open();break;
 }
}
let displayed:any[]=[],busyDecision=false;
function queue(){
 if(nativeRemote()){
  show('Requests',tone('Review requests in your signed-in cockpit on the Windows PC. Remote approvals are off.'),'Your approval');
  return
 }
 displayed=approvals.slice();
 show('Requests',displayed.map((a,n)=>item('review-'+n,escape(a.text||'Review action'),escape(a.detail||''),'chev',i('shield',20))).join('')||
  tone(escape(queueState||'Nothing is waiting for approval.')), 'Your approval');
}
async function decide(k:string){
 if(busyDecision)return;
 const [verb,index]=k.split('-'),a=displayed[+index];
 if(!a?.id)return;
 if(verb==='review'){
  show('Review this request',tone(escape(a.text))+'<pre class="liveDetail">'+escape(a.detail||'')+'</pre>'+
   main('allow-'+index,'Allow once')+small('deny-'+index,'Deny','close'),'Agent request');
  return
 }
 busyDecision=true;const node=$('sheetTitle');
 try{
  await api('/api/chat/approvals/'+encodeURIComponent(a.id),'POST',{decision:verb==='allow'?'once':'deny'});
  if(node.isConnected)close();
  approvals=approvals.filter(x=>x.id!==a.id);paint();
  if(typed)say('Waiting for a reply…');
 }catch(e){if(node.isConnected)show('Request unavailable',tone(escape(e.message)),'Agent request')}
 finally{busyDecision=false}
}
let turnNumber=0;
async function pollQueue(turn:number,partial:()=>string){
 try{
  const d=await api('/api/chat/approvals');
  if(!typed||locked||turn!==turnNumber)return;
  approvals=d.approvals||[];queueState='';paint();
  chat.approval(approvals.length>0);
  if(approvals.length&&dismissLane){dismissLane();queue()}
  if(approvals.length)say('An action needs your approval.','queue')
  else if(partial())answer.progress(partial(),true)
  else say('Thinking…')
 }catch{if(typed&&!locked&&turn===turnNumber&&!partial())say('Waiting for a reply. Approval checks unavailable.')}
 finally{if(typed&&!locked&&turn===turnNumber)poll=window.setTimeout(()=>pollQueue(turn,partial),1500)}
}
async function submit(){
 const text=field.value.trim();
 if(!text||typed||voiceActive||brief.active()||composer.active()||locked||!life)return;
 guide.end();composer.release();
 if(connectionsCommand(addressed(text))&&connections(text))return;
 if(dashboardRequest(addressed(text))?.review==='week'&&specialSpace(text))return;
 if(firstWeek.handles(text)&&firstWeek.open(text))return;
 if(walkthrough?.question(text))return;
 if(guidedSetup()&&!journalIntent(text)&&showRequest(text,false))return;
 if(guidedSetup()&&/^(?:help me )?plan my (?:day|season)[.!?]?$/i.test(text.trim())){
  field.value='';inputState();handle('coach');return
 }
 if(!journalIntent(text)&&brief.present(addressed(text))){field.value='';inputState();return}
 if(preview){tour.ask();return}
 if(fixture){show('Test vault',tone('The agent is offline in this test. You can file a real record in the temporary vault.')+main('rec-addNote','Create note'),'Conversation');return}
 if(!firstWeek.open(text))await sendText(text,false)
}
// Only newly submitted words can start a write. Never replay this from
// history, partial speech, a cancelled recording or an assistant's response.
function beginReply(text:string,inline=false){
 const token=sessionEpoch,day=localDates(zone)(new Date());
 const intent=!preview&&!fixture&&!localTrial?journalIntent(text):null;
 // Chat and Overview may display the same receipt, even if the user closes
 // Chat during a save. Both must observe one version-checked write.
 let pending:ReturnType<typeof appendJournal>|undefined;
 const entry=intent?{...intent,day,
  save:()=>pending??=appendJournal(api,day,intent.body,()=>token===sessionEpoch&&!locked)
 }:undefined;
 if(!inline||entry?.automatic)answer.begin(text,entry);
 if(inline)chat.journal(entry)
}
// Both composers post to the same main conversation. The inline view stays
// open even when the text would normally launch a gallery on the overview.
async function sendText(text:string,inline:boolean,previewChat?:(draft:string)=>void,receiveGuide?:(packet:unknown)=>void,fromLane=false,roomGuidance?:object){
 threadGuide.dismiss();
 const guidance=text.startsWith('/')?undefined:fromLane&&roomGuidance?roomGuidance:journalIntent(text)?undefined:guideContext();
 let next:unknown;
 const origin=dialog.hidden&&document.visibilityState==='visible';
 const presentAtStart=host.querySelector('.answerWrap');
 const lifetime=new AbortController();
 const leave=()=>lifetime.abort();
 document.addEventListener('visibilitychange',leave,{once:true,signal:lifetime.signal});
 // Do not let a late reply replace the view the user moved to while waiting.
 const watch=new MutationObserver(leave);
 if(!inline)watch.observe(dialog,{attributes:true,attributeFilter:['hidden']});
 const sessionAtStart=sessionEpoch,turn=++turnNumber,sentAt=performance.now();
 let partial='',firstWords:number|undefined;
 const showPartial=(draft:string)=>{
  if(!typed||locked||sessionAtStart!==sessionEpoch||turn!==turnNumber)return;
  partial=draft;
  if(!approvals.length||previewChat)firstWords??=performance.now();
  if(!approvals.length)answer.progress(draft,true);
  previewChat?.(draft)
 };
 const quick=canName()&&simpleTurn(text);
 const submittedFrom=inline?dialog.querySelector('.mainComposer'):null;
 stopChecking();savedAction='';pulse('sent');
 via='hud';lastQuestion=text;reply='';if(!fromLane)field.value='';typed=true;field.disabled=true;inputState();
 $('checkChanges').hidden=true;fig.react('think');
 beginReply(text,inline);
 say('Thinking…');
 const patient=window.setTimeout(()=>{
  if(typed&&!locked&&nativeRemote())say('Still waiting. You can check our conversation here.')
 },13000);
 try{
  // Limit the time spent collecting pre-send evidence. A late source is
  // unavailable for this comparison, never treated as an empty index.
  if(quick)changes.reset();else await changes.begin(isRemote()?250:100);
  if(locked||sessionAtStart!==sessionEpoch)return;
  if(!nativeRemote())poll=window.setTimeout(()=>pollQueue(turn,()=>partial),650);
  const d=await api('/api/chat','POST',{input:text,conversation:'monosapiens-main',guidance},undefined,showPartial);
  if(locked||sessionAtStart!==sessionEpoch)return;
  if(d.text&&!d.macAction)typedSpeed(sentAt,firstWords);
  if(guidance&&!d.macAction&&!d.tools?.length&&!d.assistantName&&!d.sculptureLight&&!approvals.length&&!lifetime.signal.aborted){
   next=d.guidance;
   if(next&&inline)receiveGuide?.(next)
  }
  if(d.macAction&&canMac()){
   clearTimeout(poll);clearTimeout(patient);
   d.text=await reviewMac(api,d.macAction);
   if(locked||sessionAtStart!==sessionEpoch)return;
   if(!inline&&trail.step()===4){fig.react('confirm');macResult(d.text);return d.text}
  }
  if(typeof d.assistantName==='string')receivedName(d.assistantName);
  if(d.sculptureLight)applyLight(d.sculptureLight);
  reply=String(d.text||'No text came back.');say(reply);fig.react('idle');fig.speak(1.15,reply);
  return String(d.text||'')
 }catch{
  if(!locked&&sessionAtStart===sessionEpoch){
   fig.react('idle');reply='No reply received. Check the conversation before resending.';
   // An open chat checks saved history before offering a retry. If that
   // sheet closed, preserve its draft on Overview or in a reopened chat.
   if(!fromLane&&!field.value&&(!inline||!submittedFrom?.isConnected)){
    field.value=text;
    const reopened=dialog.querySelector<HTMLTextAreaElement>('.mainComposer textarea');
    if(reopened&&!reopened.value){reopened.value=text;reopened.dispatchEvent(new Event('input'))}
   }
   say(reply)
  }
 }finally{
  watch.disconnect();
  const current=!lifetime.signal.aborted&&turn===turnNumber;
  leave();
  typed=false;field.disabled=false;inputState();clearTimeout(poll);clearTimeout(patient);
  if(!locked&&sessionAtStart===sessionEpoch){
   chat.approval(false);chat.settled();
   if(tourAcknowledgement&&!inline){tourAcknowledgement=false;clearForGuide();paint()}
   else if(!reply||(!inline&&field.value)){fig.react('idle');showCount();checkButton.hidden=false}
   else if(!quick)watchVault();
   if(!quick)void refresh()
   if(current&&origin&&!inline&&next&&presentAtStart?.isConnected)guidedReply(text,reply,next,false);
   // Sending disables the field and drops focus. Restore it for a follow-up
   // only when the user hasn't moved on to another control or view.
   if(!inline&&dialog.hidden&&!document.hidden&&!voiceActive&&!brief.active()&&
      document.activeElement===document.body&&!matchMedia('(pointer:coarse)').matches)
    field.focus({preventScroll:true})
  }
 }
}
const composer=makeComposer({phone,field,api,fig,guide,submit,
 canDictate:()=>!preview&&!fixture&&(native||localTrial),
 available:()=>!!life&&!locked&&!voiceActive&&!typed&&!brief.active()&&dialog.hidden
});
function inputState(){composer.update()}
field.addEventListener('input',()=>{if(!typed&&!locked&&!voiceActive&&dialog.hidden)fig.typing()});
function acceptFiles(files:FileList){
 if(composer.active()||!files.length||!dialog.hidden||!life||preview||locked||typed||voiceActive||brief.active()||intake.busy())return;
 guide.end();
 if(files.length>1)intake.open('Add one file at a time to review it before saving.');
 else intake.select(files[0])
}
host.addEventListener('dragover',e=>{
 if(e.dataTransfer?.types.includes('Files')){
  e.preventDefault();
  if(life&&!preview&&!voiceActive&&!typed&&!guide.active())host.classList.add('fileOver')
 }
});
host.addEventListener('dragleave',e=>{if(!host.contains(e.relatedTarget as Node|null))host.classList.remove('fileOver')});
host.addEventListener('drop',e=>{
 host.classList.remove('fileOver');
 if(e.dataTransfer?.files.length){e.preventDefault();acceptFiles(e.dataTransfer.files)}
});
field.addEventListener('paste',e=>{if(e.clipboardData?.files.length){e.preventDefault();acceptFiles(e.clipboardData.files)}});
function compose(text=''){
 const draft=field.value.trim();
 if(text&&draft&&text!==field.value&&!text.trimStart().startsWith(draft)&&
    !window.confirm('Replace your unsent draft? Choose Cancel to keep it.'))return;
 close();if(text)field.value=text;inputState();field.focus({preventScroll:true})
}
const stage=presence({host,phone,fig,btn,preview,first:firstName});
let voicePrior:{question:string,reply:string,baseline:typeof changes,hidden:boolean}|null=null;
let handsFree=false,voiceInText=false,macTurn=false;
let voiceViews:number[]=[],voiceReady=false,readSilently=false,voiceAudible=false;
function microphone(state:string){
 voiceActive=state!=='idle';
 if(!voiceInText)stage.mode(state,handsFree,readSilently);
 const offer=state==='listen'&&threadGuide.preview();
 if(offer)stage.offer(actionLabel(offer));
 modelLabels();
 if(state==='think'&&!preview&&readSilently){voice.textOnly();stage.silence()}
 if(!voiceActive){
  if(approveSpeech){approveSpeech=null;close()}
  fig.react('idle');
  if(voiceReady&&reply&&!voiceAudible&&!locked)fig.speak(1.15,reply);
  const follow=voiceAudible&&handsFree&&!readSilently;
  voiceAudible=false;
  // A backgrounded tab or a stopped server run can end a sent turn
  // without a reply or an error. Resolve the pending panel either way.
  if(!preview&&!voicePrior&&!voiceReady&&!locked&&!reply){
   reply='Voice chat ended. Check the conversation before sending again.';
   say(reply)
  }
  if(voicePrior&&!locked){
   lastQuestion=voicePrior.question;reply=voicePrior.reply;changes.reset();changes=voicePrior.baseline;checkButton.hidden=voicePrior.hidden;
   if(reply)say(reply);
  }
  voicePrior=null;
  if(!voiceInText&&!preview&&voiceReady&&!answer.journaling()&&dialog.hidden&&!field.value&&!locked&&!typed&&document.visibilityState==='visible'){
   // Only the gallery owns voiceReveal and removes it on exit. A sheet
   // opened from speech must leave the composer available when it closes.
   const handled=macTurn||tourAcknowledgement||guidedSetup()&&showRequest(lastQuestion,true,follow);
   const candidate=!handled&&voiceGuide&&!voiceViews.length?proposal(voiceGuide):undefined;
   if(candidate)guidedReply(lastQuestion,reply,voiceGuide,follow);
   if(!handled&&!candidate&&brief.present(addressed(lastQuestion),voiceViews))phone.classList.add('voiceReveal')
  }
  if(voiceInText){voiceInText=false;$('dcNotice').hidden=true;$('dcComposer').removeAttribute('aria-busy');inputState()}
  if(tourAcknowledgement){tourAcknowledgement=false;clearForGuide();paint()}
  if(macTurn&&voiceReady)macResult(reply);
  macTurn=false;voiceReady=false;voiceViews=[];voiceGuide=undefined;return
 }
 fig.react(state==='listen'?'listen':state==='think'?'think':'idle')
}
const dictation=!preview?null:makeSampleVoice({
 phase:microphone,level:v=>{fig.presence(v);stage.level(v)},
 result:text=>{
  lastQuestion=text;say('“'+text+'”','brief-today');
  if(!dialog.hidden||document.hidden||field.value.trim())return;
  if(!brief.present(text)){field.value=text;inputState();tour.ask()}
 },
 error:message=>show('Try typing instead',tone(escape(message))+main('brief-ask','Type a question','pen'),'Sample day')
});
function prepareVoice(){
 voiceGuide=undefined;
 $('dcNotice').hidden=true;
 stopChecking();savedAction='';voiceReady=false;voiceViews=[];
 voicePrior={question:lastQuestion,reply,baseline:changes,hidden:!!checkButton.hidden};
 changes=vaultChanges(api);reply=lastQuestion='';checkButton.hidden=true;answer.clear();
 microphone('prepare');
 void changes.begin()
}
const voice=makeLiveVoice({
 planAhead,guidance:guideContext,discardGuide:()=>{voiceGuide=undefined},
 assistantName:receivedName,
 tourStep:()=>Number(host.dataset.tourStep||0),
 proposedName(name){
  if(locked||trail.step()!==2||!dialog.hidden||voiceInText||document.hidden)return;
  handsFree=false;tourAcknowledgement=true;trail.propose(name)
 },
 commit(){voicePrior=null;changes.freeze();pulse('sent')},
 resume(){
  if(!handsFree||dismissLane||!life||locked||typed||document.hidden||!dialog.hidden||field.value.trim()||
     brief.active()||guide.active()||approveSpeech||answer.journaling()||phone.classList.contains('voiceReveal'))return false;
  prepareVoice();return true
 },
 unavailable(){
  if(locked||!dialog.hidden)return;
  const notice=$('dcNotice');
  notice.textContent='Audio unavailable. Your reply is in Chat.';notice.hidden=false;
  window.setTimeout(()=>{if(notice.textContent==='Audio unavailable. Your reply is in Chat.')notice.hidden=true},6500)
 },
 openView:meta=>voiceViews.push(Number(meta.id)-1),
 phase:microphone,level:v=>{fig.presence(v);stage.level(v)},output:v=>{if(v>.01)voiceAudible=true;fig.output(v);stage.level(v)},
 transcript:(text,final)=>{
  if(final&&text.trim()&&!locked&&!voicePrior&&!lastQuestion){
   firstWeek.pauseDraft();lastQuestion=text;via='voice';beginReply(text)
  }
  stage.transcript(text)
 },
 recording:stage.recording,progress:stage.progress,
 status:message=>{stage.status(message);if(lastQuestion&&!reply&&!voicePrior)answer.progress(message)},
 preview:text=>{fig.cue(text);stage.preview(text);if(lastQuestion&&!reply&&!voicePrior)answer.progress(text,true)},
 reply:(text,packet)=>{voiceGuide=packet;fig.cue(text);voiceReady=true;reply=text||'Open conversation';say(reply);stage.reply(text);watchVault()},refresh:()=>void refresh(),
 error:message=>{
  if(locked)return;
  if(lastQuestion&&!reply){reply='No reply received. Check our conversation before resending.';say(reply)}
  show('Voice unavailable',tone(escape(message))+main('compose','Type instead')+small('talk','Try again','mic')+small('thread','Check conversation','note'),'Voice')
 },
 approvalClosed:()=>{if(approveSpeech){approveSpeech=null;close()}},
 approval:(description,answer,mac)=>{
  if(mac){macTurn=true;handsFree=false}
  approveSpeech=answer;
  show(mac?'Allow this on your Mac?':'Review this request','<pre class="liveDetail">'+escape(description)+'</pre>'+main('permit','Allow once')+small('refuse','Deny','close'),'Voice request')
 }
});
function tourRoute(text:string){
 const clean=addressed(text).replace(/[.!?,]+$/,'').replace(/^(?:can you|please) /i,'').replace(/,? (?:please|ah|lah|leh|lor)$/i,'');
 if(/^(?:show me around|(?:start|open|show|play|take|replay) (?:me )?(?:a |the |my )?(?:(?:onboarding|guided|(?:12|twelve)[ -]pillars?) )?tour|give me a tour|walk me through (?:this|the app))$/i.test(clean))return 'tour-start';
 if(/^(?:show|open)(?: me)? (?:my |the )?day$/i.test(clean))return 'brief-today';
 if(/^(?:show|open)(?: me)? (?:my |the )?(?:twelve |12 )?pillars$/i.test(clean))return 'brief-gallery';
 return ''
}
// Only a new Overview submission or the completed user side of a live voice
// turn can offer a review. Never send that transcript to Chat a second time.
function reviewCompanies(text:string,voice:boolean,follow:boolean){
 if(!/^https?:$/.test(location.protocol)||!laneAvailable()||!life||locked||typed||voiceActive||document.hidden||
    dismissLane||composer.active()||meeting?.busy||approveSpeech||approvals.length||intake.busy()||
    !dialog.hidden||brief.active()||guide.active()||trail.step()||document.querySelector('dialog[open]')||
    voice&&(voiceViews.length||journalIntent(text)))return false;
 const line=addressed(text).trim(),day=life.today;
 if(!companyCandidate(line,day))return false;
 const epoch=sessionEpoch,workspace=session?.workspace()||'';
 const valid=()=>epoch===sessionEpoch&&!locked&&!!life&&laneAvailable()&&workspace===(session?.workspace()||'');
 handsFree=false;speech.stop();
 show('Your companies','<div data-company-review></div>','Career &amp; Work','portfolioCapture');
 const sheet=dialog.querySelector<HTMLElement>('.portfolioCapture')!;
 endPlanning=reviewPortfolio(sheet,{
  line,day,voice,follow,valid,api,connect:connectInput,
  career:life.pillars?.[6]?.folder||'',work:life.pillars?.[8]?.folder||'',
  clear:()=>{if(!voice&&field.value.trim()===text){field.value='';inputState()}},
  refresh:()=>{if(valid())void refresh()},
  open:room=>enterLane(room),close
 });
 return true
}
function showRequest(text:string,voice:boolean,follow=false){
 if(!dialog.hidden||brief.active()||!life||locked)return false;
 const clean=addressed(text).replace(/[.!?]+$/,'');
 if(specialSpace(text,voice,follow))return true;
 const take=()=>{if(!voice){field.value='';inputState()}};
 if(/^(?:please )?(?:show(?: me)?|open|bring up) (?:my |the )?(?:daily|morning|today['’]s) brief(?:ing)?$/i.test(clean)&&readDay().signal){
  take();handle('daily-brief');return true
 }
 const target=tourRoute(text);
 if(target){
  if(voice)handsFree=false;
  take();handle(target);return true
 }
 if(canMac()&&/^(?:set up (?:mac|app) control|(?:show|open) (?:my )?(?:mac|app) permissions)$/i.test(clean)){
  if(voice){handsFree=false;clearForGuide();paint()}
  take();handle('mac-access');return true
 }
 if(planRequest(text,voice,undefined,false,voice,follow))return true;
 if(asksForDiscussion(clean))return false;
 if(trail.respond(addressed(text),voice)){
  if(voice){handsFree=false;clearForGuide();paint()}else take();return true
 }
 if(guidedSetup()&&/^(?:please )?(?:help me )?(?:(?:start|resume|continue|open|show me|finish) (?:my |the )?(?:guided setup|onboarding|setup|pillar setup)|set up (?:my |the )?(?:12 |twelve )?pillars)(?: please)?$/i.test(clean)){
  // An explicit request to resume should take the same route as the card.
  take();handle(/\b(?:resume|continue|finish)\b/i.test(clean)?'setup-continue':'guide-resume');return true
 }
 const open=clean.match(/^(?:please )?(?:open|show|show me|pull up|go to|bring up|take me to|let me see) (?:my |the )?(calendar|tasks|to-do list|journal|notes|contacts|people|files|messages|chat|settings|tools|timeline|goals|plan|business card scanner)(?: please)?$/i);
 if(open){
  const routes={calendar:'calendar',tasks:'rec-tasks','to-do list':'rec-tasks',journal:'rec-journal',notes:'rec-notes',contacts:'rec-people',people:'rec-people',files:'rec-files',messages:'chat-main',chat:'chat-main',settings:'tools-settings',tools:'tools-all',timeline:'timeline',goals:'coach',plan:'coach','business card scanner':'rec-scan'};
  take();handle(routes[open[1].toLowerCase()]);return true
 }
 if(/^(?:help me (?:get started|choose)|how do i (?:begin|get started)|i (?:don.t|dont) know (?:where|how) to start|i.m not sure where to start)$/i.test(clean)||
    starting()&&/^where (?:do|should) i start$/i.test(clean)){
  take();handle('first-help');return true
 }
 if(clean.length<=360&&!text.includes('?')&&/^(?:i (?:want|would like) to |help me |can you help me |make time (?:to |for )?|please )?(?:learn|practise|practice|study|walk|go for a walk|make time for family|do deep work)\b/i.test(clean)&&
   /\b(?:today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|minutes?|mins?|hours?|am|pm)\b/i.test(clean)){
  take();journey.open('quick',undefined,addressed(text));return true
 }
 return reviewCompanies(text,voice,follow)
}
function handle(k:string){
 receipt.clear();
 if(session&&locked&&k!=='refresh')return;
 if(k==='brief-week'){
  if(laneAvailable()&&life&&!locked&&!typed&&!voiceActive&&canLeave()){
   close();
   if(field.value.trim()||firstWeek.draftPillar()){handle('chat-main');return}
   field.value='Review my week';inputState();if(!firstWeek.open(field.value))handle('chat-main')
  }
  return
 }
 if(k==='daily-brief'||k==='daily-example'||k==='brief-try'){
  if(life&&guidedSetup()&&!typed&&!voiceActive&&!locked&&canLeave()){
   speech.stop();
   if(k==='brief-try')compose();
   else showDay(k==='daily-example')
  }
  return
 }
 if(k==='thought-board'){board(field.value.trim(),true);return}
 if(k==='connections'){connections();return}
 if(k.startsWith('updated-room-')){
  const key=lanePillars[Number(k.slice('updated-room-'.length))];
  if(key&&laneAvailable())enterLane(key);return
 }
 if(k==='memory-lane'){enterLane('lane');return}
 if(k==='sheet-back'){goBack();return}
 if(k==='strategy'||/^strategy-(?:[0-9]|1[01])$/.test(k)){
  if(guidedSetup()&&!typed&&!voiceActive&&!locked&&life&&canLeave()){
   guide.quiet();if(brief.inPanel())brief.end();
   const target=k==='strategy'?-1:Number(k.slice(9));
   advise('',target,false,false,target>=0)
  }
  return
 }
 if(k==='growth-review'){
  if(!growthHint||typed||voiceActive||locked||!life||!canLeave())return;
  const {n:target,revisit}=growthHint;growthHint=null;paint();
  openGuidedPillar(target,false,false,false,undefined,!revisit,revisit?.lead||'');return
 }
 if(dialog.querySelector(':is(.timePlanner,.paTool)[data-draft]')&&k!=='close'&&!studio.canLeave())return;
 if(k==='plan-career-year'){
  if(!typed&&!voiceActive&&life&&!locked&&canLeave()){
   if(brief.inPanel())brief.end();
   const date=localDates(zone)(new Date());
   const year=Number(date.slice(0,4))+Number(date.slice(5,7)>='10');
   planRequest('Plan my career for '+year)
  }
  return
 }
 if(meeting?.busy||intake.busy()||composer.active()||guide.busy())return;
 if(k==='tour-continue'&&guidedSetup()&&life&&!locked&&!voiceActive&&!typed&&canLeave()){
  close();guide.quiet();clearForGuide();glide.start(false,resumeAloud,resumeReplay,resumeStop);return
 }
 if(k==='tour-prepare'){glide.prepare();return}
 if((k==='tour-arrive'||k==='tour-quiet')&&guidedSetup()){
  whenVisibleForIntro(()=>{glide.start(true,k==='tour-arrive');if(glide.active())rememberTour()});return
 }
 if(k==='tour-replay'&&guidedSetup()&&life&&!locked&&!voiceActive&&!typed&&dialog.hidden&&!brief.active()){
  if(field.value.trim()){field.focus();return}
  guide.quiet();glide.start(false,spokenReplies()&&guide.soundEnabled(),true);if(glide.active())rememberTour();return
 }
 if(k==='tour-start'&&guidedSetup()&&life&&!locked&&!voiceActive&&!typed&&canLeave()){
  close();guide.quiet();if(trail.step())trail.finish();clearForGuide();glide.start(false,spokenReplies());if(glide.active())rememberTour();return
 }
 if(k==='mac-calculator'){tryMac();return}
 if(k==='mac-access'&&canMac()&&!typed&&!voiceActive&&canLeave()){
  macSetup({api,show,close,trial:tryMac,inside:trail.step()===4,advance:trail.advance});return
 }
 if(k==='assistant-name'&&canName()&&!voiceActive&&!typed&&canLeave()){renameAssistant();return}
 if(!typed&&!voiceActive&&!locked&&guidedSetup())trail.action(k);
 // A check-in should open the check-in, even while setup is optional.
 if(guidedSetup()&&/^first-(?:2|3|4|help)$/.test(k)){
  if(!typed&&!voiceActive&&canLeave()){
   const n=Number(k.slice(6)),word={2:'Take a walk',3:'Deep work',4:'Family time'}[n];
   if(word)journey.open('quick',n,word);else journey.open('unsure')
  }
  return
 }
 if(k==='focus'){
  if(!typed&&!voiceActive&&life&&!locked&&canLeave()){
   if(windowsSettings())journey.open('focus');
   else say('Manage focus tracking in Monosapiens on your PC.','coach')
  }
  return
 }
 if(k==='devices'){
  if(canPair())openDevices(macDesktop,macDesktop&&wanted==='devices'&&new URLSearchParams(location.search).get('setup')==='phone');
  else say(native?'Open Monosapiens from the launcher on your PC to pair a phone.':'Open Paired devices on your Mac at localhost:8765. If it’s missing, run Pair a Phone.command on that Mac.');
  return
 }
 if(native&&!typed&&!voiceActive&&!locked&&k!=='day-listen'&&speech.action(k))return;
 if(!voiceActive&&!typed&&(k==='my-step'||k==='day-ask'&&!approvals.length&&activeStep())){
  const step=activeStep();
  if(step&&canLeave()){
   day.silence();reviewStep(step,{api,show,escape,handle,refresh,local:windowsSettings,zone:()=>zone,paused:()=>{stepPause=life.today;paint()}})
  }else if(!step)paint();
  return
 }
 if(!voiceActive&&!typed&&day.action(k))return;
 if(guide.active()&&(k.startsWith('pillar-')||['talk','voice-offer','capture','recall-history','brief-today','brief-gallery','intake-file','coach','meet','goal'].includes(k))){
  guide.end();composer.release()
 }
 if(k==='close'){if(canLeave()&&!brief.leavePanel())close();return}
 // Life Studio's own save and multiple-choice buttons keep their draft.
 // Back links and linked notes replace the drawer without calling close().
 if((k==='tools-all'||k==='personal'||k.startsWith('pillar-')||k.startsWith('rec-note-'))&&!studio.canLeave())return;
 if(guidedSetup()&&(k==='meet'||k==='guide-resume'||k==='setup-continue'||k==='goal'||/^guide-(0[1-9]|1[0-2])$/.test(k))){
  if(!typed&&!voiceActive&&life&&!locked&&canLeave()){
   if(brief.inPanel())brief.end();
   journey.open(k==='goal'?'goal':k==='setup-continue'?'resume':k==='guide-resume'?'chapters':'course',/^guide-\d+$/.test(k)?Number(k.slice(6))-1:undefined)
  }
  return
 }
 if(k==='coach'||/^coach-(?:[0-9]|1[01])$/.test(k)){
  if(!typed&&!voiceActive&&life&&!locked&&canLeave()){
   if(guidedSetup()){
    if(brief.inPanel())brief.end();
    coach.open(k==='coach'?undefined:Number(k.slice(6)))
   }else handle('brief-today')
  }
  return
 }
 if(k==='send'){void submit();return}
 if(walkthrough?.action(k))return;
 if(preview&&k==='brief-record'&&!standalone&&(window as any).trialFetch&&!voiceActive){close();lastQuestion='';void dictation.start();return}
 if(preview&&voiceActive){if(k==='finish')dictation.finish();else if(k==='cancel')dictation.cancel();return}
 if(k==='pillars'&&!brief.active()&&life&&!locked&&!voiceActive&&!typed&&!field.value.trim())k='brief-gallery';
 if(!voiceActive&&brief.action(k))return;
 if(k==='pillar-directory')k='pillars';
 if(!release&&k==='tour-open'&&!standalone){
  const target=location.pathname+'?view=showcase';
  if(voiceActive||typed||field.value.trim())window.open(target,'_blank','noopener,noreferrer');
  else location.assign(target);
  return
 }
 if(preview&&k==='voice-offer')k='talk';
 if(preview&&tour.action(k))return;
 if(k==='return-today'||k==='home'){
  if(typed||voiceActive||locked)return;
  dismissOffer();
  if(reply||!checkButton.hidden){
   // Only clear the temporary overview. Our conversations still holds the turn.
   stopChecking();savedAction='';savedUntil=0;checkButton.hidden=true;reply='';lastQuestion='';answer.clear();
   paint();
   if(k==='return-today')$('sentence').parentElement?.focus({preventScroll:true})
  }
  if(k==='return-today')return
 }
 if(k==='refresh'||k==='home'){if(canLeave()){close();locked=false;status('Connecting');void refresh()}return}
 if(locked){login();return}
 if(k.startsWith('memo-')){if(k!=='memo-back'||canLeave())recorder.handle(k);return}
 if(k==='transcribe-meeting'&&meeting){void transcribeMeeting(meeting);return}
 if(k==='file-meeting'&&meeting){void fileMeeting(meeting);return}
 if(k==='edit-meeting'&&meeting&&!meeting.path){meeting.title=dialog.querySelector<HTMLInputElement>('input[name="subject"]')?.value;openMeeting(meeting);return}
 if(k==='permit'||k==='refuse'){
  const answer=approveSpeech;approveSpeech=null;close();answer?.(k==='permit');return
 }
 if(k==='finish'){
  voice.finish();return
 }
 if(k==='text-only'&&phone.dataset.voice==='think'){readSilently=true;voice.textOnly();stage.silence();return}
 // Reading an answer while it is still streaming must not cancel the run.
 if(k==='read-reply'&&voiceActive&&!voiceReady)k='cancel';
 if(k==='cancel'||k==='read-reply')dismissOffer();
 if(k==='cancel'&&!preview&&voiceActive&&!approveSpeech&&!voiceInText){
  handsFree=false;voiceViews=[];voiceInText=true;stage.mode('idle');
  if(voice.back()){
   fig.react('think');$('dcComposer').setAttribute('aria-busy','true');
   $('dcNotice').textContent='Finishing your reply in text…';$('dcNotice').hidden=false
  }
  if(!locked&&dialog.hidden)compose();
  return
 }
 if(k==='cancel'||k==='read-reply'){
  const sent=!voicePrior&&!voiceReady;
  voiceReady=false;voiceViews=[];voice.cancel();
  if(sent&&!locked){reply='Check our conversation before sending again.';say(reply);watchVault()}
  if(k==='read-reply'&&!locked)thread();
  return
 }
 if(voiceActive)return;
 if(!life){void refresh();return}
 if(session?.action(k,String(life.person?.alias||'')))return;
 if(deck.action(k))return;
 if(k==='chat-main'&&!records.canLeave())return;
 if(localTrial&&k==='try-example'){compose(field.value||localExample);return}
 if(fixture&&k.startsWith('tools-')&&!['tools-all','tools-chronicle','tools-projects','tools-business'].includes(k)){
  show('Available with your agent',tone('This test vault is isolated. Open the cockpit on your Monosapiens server to use this tool.')+small('tools-all','All tools','left'),'Test vault');return
 }
 if(k.startsWith('entity-')){studio.record(entities[+k.slice(7)]);return}
 if(studio.action(k)||workflows.action(k)||controls.action(k))return;
 if(/^(review|allow|deny)-/.test(k)){void decide(k);return}
 if(k.startsWith('event-')){
  const ev=events[+k.slice(6)];
  if(ev)show(escape(ev.title||ev.summary||'Event'),tone(escape(ev.location||calendarState))+tone(escape(ev.description||''))+small('calendar','Open calendar','calendar')+hud('calendar','Calendar dashboard'),escape(timeFor(ev)));
  return
 }
 if(k.startsWith('activity-')){
  const v=activity[+k.slice(9)];
  if(v)show(escape(v.note||v.kind),tone(escape(v.ts))+(v.pillars||[]).filter(id=>names[Number(id)-1]).map(id=>item('pillar-'+(Number(id)-1),names[Number(id)-1],'Open pillar','chev',gem(Number(id)-1))).join(''),escape(v.kind));
  return
 }
 if(shortcuts.action(k)||recall.action(k)||intake.action(k)||records.handle(k)||tools.action(k))return;
 switch(k){
  case 'guide':close();guide.replay(firstName());break;
  case 'personal':personalSpace({show,item,btn,icon:i,escape,life,native,remote:isRemote(),devices:canPair(),macAudio:macDesktop||macPhone,macOwner:macDesktop,controlMac:canMac(),voiceApi:api,assistantLabel:canName()?assistant():'',
   setupChanged:guidedSetup()?reminderChanged:undefined});break;
  case 'voice-offer':case 'talk':
   if(typed)break;
   if(k==='talk'&&!fixture&&!localTrial){handle(directMic()?'start-live':'start');break}
   if(native||macDesktop||macPhone){
    const example=tasks.some(t=>!t.done)?'What needs my attention today?':'Show me the twelve pillars.';
    show('Let’s talk.', '<div class="voiceExample"><small>Try asking</small><p>“'+example+'”</p></div>'+
     tone('Speak for up to 90 seconds. Tap ↑ to send or × to discard. To keep a reflection, start with “Add to my journal…”')+
     '<p class="voicePrivacy">'+i('shield',17)+'<span>'+(!native?'Your microphone streams to the voice service on your Mac.':nativeRemote()?'The audio stays in your browser until you send it to your Windows PC.':'Your microphone streams to the voice service on this PC.')+' Your transcript is saved with the conversation.</span></p>'+
     '<div class="answerMode" role="group" aria-label="Reply to this voice message">'+
     '<span>Reply with</span><label><input type="radio" name="speakMode" value="speak" '+(spokenReplies()?'checked':'')+'>'+i('mic',16)+'Voice & text</label>'+
     '<label><input type="radio" name="speakMode" value="silent" '+(!spokenReplies()?'checked':'')+'>'+i('note',16)+'Text only</label></div>'+
     main('start','Start listening','mic')+
     (native?small('dictate-long','Dictate up to 5 minutes and review','pen'):'')+
     '<label class="vRemember"><input type="checkbox" id="quickNext">Use hands-free voice chat next time</label>'+
     small('compose','Type instead','pen'),'Microphone off','voiceWelcome');break
   }
   if(fixture){show('Voice in the test vault',tone('This vault is isolated. Your microphone and the live agent are off.')+small('rec-addNote','Write a note','pen'),'Voice');break}
   show('Talk to Monosapiens',tone(localTrial?'Speak in English for up to 90 seconds, then tap the arrow. Your transcript and saved records stay in a test vault on this PC. No messages are sent.':'When you start, the microphone streams to your configured voice service for transcription. Tap the arrow to submit your words or close to cancel.')+
    (localTrial?tone('“'+localExample+'”'):'')+main('start','Start listening','mic')+small('compose','Type instead'),localTrial?'Local voice':'Voice');break;
  case 'dictate-long':
   if(!typed&&native){close();composer.dictate()}
   break;
  case 'journal-message':
   if(!typed&&native){
    const existing=field.value;
    if(existing.length+9>field.maxLength){intake.open('Shorten your draft a little before adding it to your journal.');return}
    close();
    if(!/^journal\s*:/i.test(existing))field.value='Journal: '+existing;
    inputState();field.focus({preventScroll:true});field.setSelectionRange(field.value.length,field.value.length)
   }
   break;
  case 'start-live':case 'start':
   if(typed||document.hidden||fixture||locked)break;
   handsFree=k==='start-live';
   readSilently=(dialog.querySelector<HTMLInputElement>('[name=speakMode]:checked')?.value|| (spokenReplies()?'speak':'silent'))==='silent';
   if(dialog.querySelector<HTMLInputElement>('#quickNext')?.checked)rememberQuick();
   close();prepareVoice();void voice.start(handsFree);break;
  case 'changes':void checkChanges();break;
  case 'meeting':openMeeting({text:'',source:'raw'});break;
  case 'thread':if(fixture)show('Test vault',tone('Shared conversation is offline here. Try saving a meeting to the temporary vault.')+main('meeting','Add a meeting'),'Conversation');else thread();break;
  case 'queue':queue();break;
  case 'compose':compose();break;
 }
}
document.addEventListener('click',ev=>{
 const trigger=(ev.target as Element).closest<HTMLButtonElement>('[data-plan]');
 if(trigger&&!trigger.disabled&&!ev.defaultPrevented){void plan.open(trigger.dataset.plan==='subscription');return}
 const b=(ev.target as HTMLElement).closest<HTMLElement>('[data-act]');
 if(!b||ev.defaultPrevented)return;
 const key=b.dataset.act!;
 if(b.closest('.workspaceJump')){
  if(locked||!life||voiceActive||meeting?.busy||approveSpeech)return;
  if(key==='chat-main'&&dialog.querySelector('.mainComposer')){dialog.querySelector<HTMLElement>('.mainComposer textarea')?.focus();return}
  if(key==='memory-lane'){enterLane('lane');return}
  if(!canLeave())return;
  close();
  // Opening a gallery never sends or clears a pending chat draft.
  if(key==='pillars'&&!typed&&!field.value.trim()){handle('brief-gallery');return}
  if(key==='home'&&typed)return
 }
 handle(key)
});
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||dismissLane||dismissConnections||plan.active()||document.querySelector('#growthDemo[open],.stOverlay[open]'))return;
 panelTyping(e,dialog);
 if(dialog.hidden&&!locked&&life&&!typed&&!voiceActive&&!guide.active()&&!glide.active()&&!brief.active()&&
   !composer.active()&&!field.disabled&&field.getClientRects().length&&!document.querySelector('dialog[open]')&&
   !e.defaultPrevented&&!e.isComposing&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&e.key.length===1&&e.key!==' '&&
   !(e.target as Element)?.closest('input,textarea,select,[contenteditable],[role="textbox"],[role="menu"]')){
  field.focus({preventScroll:true})
 }
 if(e.code==='Space'&&(e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&!e.isComposing){
  if(e.repeat){e.preventDefault();return}
  if(locked||!life||document.hidden||guide.active()||brief.active()||typed||composer.active())return;
  const shortcut=document.querySelector<HTMLButtonElement>(!dialog.hidden?'.workLane .geStop:not([hidden]),.workLane .geMic:not([hidden]),.mainComposer .chatRecording:not([hidden]) [data-cancel].toChat:not([hidden]),.mainComposer .chatEntry:not([hidden]) [data-voice]:not([hidden])':voiceActive?'#micCue [data-act=cancel]':'#dcSpeak');
  if(shortcut&&!shortcut.disabled&&shortcut.getClientRects().length){e.preventDefault();shortcut.click()}
  return
 }
 if(session&&locked&&e.key==='Escape'){e.preventDefault();return}
 if(e.key==='Escape'&&dialog.querySelector('.psSpace[data-art-open]')){
  e.preventDefault();dialog.querySelector<HTMLButtonElement>('.psEnlarge')?.click();return
 }
 if(e.key==='Escape'){e.preventDefault();if(!dialog.hidden&&backTo.length&&!brief.inPanel()){goBack();return}if(!canLeave())return;if(!dialog.hidden&&brief.inPanel()&&dialog.querySelector('.psSheet:not(.psEdit)'))handle('brief-back');else if(!dialog.hidden)close();else if(voiceActive)handle('cancel')}
 if(e.key==='Tab'&&!dialog.hidden){
  const items=Array.from(dialog.querySelectorAll<HTMLElement>('button,input,textarea,select,a[href],summary,[tabindex]'))
   .filter(v=>v.offsetWidth&&!v.matches(':disabled,[tabindex="-1"],[inert] *')&&
    (!v.closest('details:not([open])')||v.matches('details:not([open]) > summary')));
  const a=items[0],z=items.at(-1);
  if(e.shiftKey&&document.activeElement===a){e.preventDefault();z?.focus()}
  else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a?.focus()}
 }
});
setInterval(()=>{
 if(document.hidden||!life||preview||brief.active())return;
 if(dialog.hidden&&!typed&&!voiceActive&&$('status').textContent!=='Offline'){
  if(loadedDay&&loadedDay!==dateText(new Date()))void refresh();else paint()
 }else updateClock()
},60000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)dismissOffer();if(!document.hidden&&dialog.hidden&&!typed&&!voiceActive&&!locked&&!brief.active())void refresh()});
async function enter(){
 if(companion){
  await pairCompanion(macInvite);
  authorized=true;
  (window as any).watchCompanion?.()
 }
 if(!release||!forwardHudBookmark())await refresh()
}
const firstWeek=createFirstWeek({host,field,dialog,local:false,inputState,updated:updatedRooms,refresh,enterLane,laneRequest,
 available:()=>!!life&&!locked&&!typed&&!voiceActive&&!dismissLane&&!guide.active()&&!glide.active(),
 say,api,showChat:()=>handle('chat-main'),settled:()=>chat.settled(),
 react:(s:'think'|'confirm'|'idle'='confirm')=>fig.react(s),today:()=>life?.today||localDates(zone)(new Date())
});
void enter();
