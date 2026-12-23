import {release} from './release';
import {soundCheck} from './macPhone';
import {speedPanel} from './replySpeed';
import {mountVoiceOptions,voiceOptionsHTML} from './voiceOptions';
import {syncMotionOption} from './visualMotion';

// Per-device interaction preferences only. Never persist a name, prompt or turn.
const canVibrate=typeof navigator.vibrate==='function';
const key=(id:string)=>'ms.interaction.'+id;
function value(id:string,base=false){
 try{return (localStorage.getItem(key(id))??(base?'on':'off'))==='on'}catch{return base}
}
export const spokenReplies=()=>value('speak',true);
export const setupReminders=()=>value('setup',true);
export const directMic=()=>value('quick',true);
export function rememberQuick(){try{localStorage.setItem(key('quick'),'on');return true}catch{return false}}
export const tactile=()=>canVibrate&&value('haptics',!matchMedia('(prefers-reduced-motion: reduce)').matches);
let last=-Infinity;
export function pulse(what:'step'|'open'|'ready'|'sent'|'saved'){
 if(document.hidden||!tactile())return;
 if(performance.now()-last<(what==='step'?130:70))return;
 last=performance.now();
 try{navigator.vibrate(({step:7,open:12,ready:15,sent:10,saved:[10,46,13]})[what])}catch{}
}

// Retain only the originating control, never form values or account data.
let profileReturn='',fromTools=false;
export function personalSpace({show,item,btn,escape,icon,life,native,remote,devices=false,macAudio=false,macOwner=false,controlMac=false,voiceApi=undefined,assistantLabel='',setupChanged=undefined}){
 const returning=!!document.querySelector('#dialog .ccBar [data-act="personal"]')&&
  !document.activeElement?.matches('.ccBody [data-act="personal"]');
 const voiceSettings=!returning&&!!document.querySelector('#dialog .ccBody [data-act="personal"]');
 if(!returning)fromTools=!!document.querySelector('#dialog .ltCatalog');
 const alias=String(life.person?.alias||'').trim();
 const completed=(life.pillars||[]).reduce((a,p)=>a+(Number(p.answered)||0),0);
 const switcher=(id:string,label:string,on:boolean,hint:string)=>'<button type="button" role="switch" aria-checked="'+on+'" data-option="'+id+'" class="personalSwitch"><span><b>'+label+'</b><small>'+hint+'</small></span><i></i></button>';
 show('Profile',
 (fromTools?btn('tools-all',icon('left',16)+'All tools','link'):'')+'<div class="personalList">'+
 item('guide-profile','Edit my profile',escape([alias,life.person?.timezone].filter(Boolean).join(' · ')||'Name, time zone and interests'),'chev',icon('pen',18))+
 (release?item('tools-settings','Settings',remote?'Access, connections and privacy':'Accounts, preferences and privacy','chev',icon('shield',18)):'')+
 (controlMac?item('mac-access','Mac control','App permissions and a first command','chev',icon('shield',18)):'')+
 (devices?item('devices','Paired devices','Pair your phone or remove browser access','chev',icon('shield',18)):'')+
 '</div>'+
 (release?'<div class="personalList">'+
 item('tour-start','Show me around','Take the 12-pillar tour and set up your assistant','chev',icon('play',17))+
 (assistantLabel?item('assistant-name','Assistant name',escape(assistantLabel),'chev',icon('pen',17)):'')+'</div>':'')+
 (release?'<div class="personalActions">'+btn('refresh',icon('reset',16)+'Refresh overview','profileAction')+btn('guide',icon('play',14)+'Replay welcome','profileAction')+'</div>':'')+
 '<h3>On this device</h3><div class="personalList">'+
 (release?'<button hidden type="button" role="switch" aria-checked="false" data-motion class="personalSwitch"><span><b>Animate the sculpture and pillars</b><small>Reduced motion is on. Allow movement in this tab until you reload.</small></span><i></i></button>':'')+
 (setupChanged?switcher('setup','Onboarding reminders',setupReminders(),'Show an invitation on Overview while I’m getting started.'):'')+
 (native?item('voice-personal','Voice & rhythm','Hear the voice and choose how it adapts','chev',icon('sound',18)):'')+
 switcher('speak','Spoken replies',spokenReplies(),'Tap the waveform or press Ctrl / ⌘ + Shift + Space to talk. Tap Back to chat to stop listening.')+
 (macAudio?voiceOptionsHTML:'')+
 (release&&!native?speedPanel():'')+
 (macAudio?'<button type="button" class="personalSwitch" data-sound-test aria-pressed="false"><span><b>Test speaker</b><small aria-live="polite">Play a sample from your Mac on this device.</small></span>'+icon('sound',18)+'</button>':'')+
 switcher('quick','Hands-free voice chat',directMic(),'Pause to send and listen again after spoken replies. Turn off to send manually. The waveform starts the mic in either mode.')+
 (canVibrate?switcher('haptics','Gentle vibrations',tactile(),'For voice, gallery steps and confirmed saves.'):'')+
 item('cc-appearance','Reading size','Adjust the text in panels','chev',icon('open',18))+
 '</div><h3>Personal details</h3><div class="personalList">'+
 item('guide-resume','Get to know me',completed?completed+' answers saved · Continue at your pace':'Explore the twelve pillars at your own pace','chev',icon('star',19))+
 item('rec-memory','What I remember','Review and edit personal details and preferences','chev',icon('note',18))+
 item('recall-history','Our conversations','Revisit your words and my replies','chev',icon('time',18))+
 '</div><h3>Shortcuts</h3><div class="personalList">'+
 (release?item('brief-today','Show my day','Your priorities, schedule and recent activity','chev',icon('rise',18)):'')+
 (release?item('chat-main','Main chat','Your messages and spoken conversations','chev',icon('mic',18)):'')+
 item('widgets',release?'Browser shortcuts':'Widgets & shortcuts',release?'Save a direct link to a favorite view':'iPhone, Android and Mac','chev',icon('open',18))+
 '</div><p id="optionStatus" role="status"></p>'+
 (!release&&native?btn('tour-open','View sample day'+icon('chev',15),'link'):''),
 'Monosapiens','personalSpace');
 syncMotionOption();
 const root=document.querySelector<HTMLElement>('#dialog .personalSpace')!;
 const sample=root.querySelector<HTMLButtonElement>('[data-sound-test]');
 if(sample)soundCheck(sample);
 if(macAudio)mountVoiceOptions(root,macOwner,voiceApi);
 const focusAction=returning?profileReturn:voiceSettings?'voice-personal':'';
 if(focusAction)root.querySelector<HTMLButtonElement>('[data-act="'+focusAction+'"]')?.focus();
 profileReturn='';
 root.addEventListener('click',ev=>{
  const action=(ev.target as Element).closest<HTMLButtonElement>('button')?.dataset.act;
  if(action==='tools-settings'||action==='cc-appearance')profileReturn=action
 });
 const status=document.querySelector<HTMLElement>('#optionStatus')!;
 for(const b of document.querySelectorAll<HTMLButtonElement>('.personalSwitch[data-option]')){
  b.onclick=()=>{
   const enabled=b.getAttribute('aria-checked')!=='true';
   try{
    localStorage.setItem(key(b.dataset.option!),enabled?'on':'off');
    if(b.dataset.option==='setup'){
     if(enabled)localStorage.removeItem(key('setupDay'));
     setupChanged?.()
    }
    b.setAttribute('aria-checked',String(enabled));
    if(enabled)pulse('ready');
    status.textContent='';
   }catch{status.textContent='This browser did not save the change.'}
  }
 }
}
