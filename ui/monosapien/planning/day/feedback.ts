import {release} from './release';

// Per-device interaction preferences only. Never persist a name, prompt or turn.
const canVibrate=typeof navigator.vibrate==='function';
const key=(id:string)=>'ms.interaction.'+id;
function value(id:string,base=false){
 try{return (localStorage.getItem(key(id))??(base?'on':'off'))==='on'}catch{return base}
}
export const spokenReplies=()=>value('speak',true);
export const setupReminders=()=>value('setup',true);
export const directMic=()=>value('quick');
export function rememberQuick(){try{localStorage.setItem(key('quick'),'on');return true}catch{return false}}
export const tactile=()=>canVibrate&&value('haptics',!matchMedia('(prefers-reduced-motion: reduce)').matches);
let last=-Infinity;
export function pulse(what:'step'|'open'|'ready'|'sent'|'saved'){
 if(document.hidden||!tactile())return;
 if(performance.now()-last<(what==='step'?130:70))return;
 last=performance.now();
 try{navigator.vibrate(({step:7,open:12,ready:15,sent:10,saved:[10,46,13]})[what])}catch{}
}

export function personalSpace({show,item,btn,escape,icon,life,native,remote,devices=false,setupChanged=undefined}){
 const alias=String(life.person?.alias||'').trim();
 const completed=(life.pillars||[]).reduce((a,p)=>a+(Number(p.answered)||0),0);
 const switcher=(id:string,label:string,on:boolean,hint:string)=>'<button type="button" role="switch" aria-checked="'+on+'" data-option="'+id+'" class="personalSwitch"><span><b>'+label+'</b><small>'+hint+'</small></span><i></i></button>';
 show(alias?'Your space':'Make it yours',
 '<div class="personalList">'+
 (release?item('brief-today','Show my day','Your priorities, schedule and recent activity','chev',icon('rise',18)):'')+
 (release?item('chat-main','Main chat','Your messages and spoken conversations','chev',icon('mic',18)):'')+
 (devices?item('devices','Paired devices','Pair your phone or remove browser access','chev',icon('shield',18)):'')+
 item('guide-profile',alias?escape(alias):'What should I call you?',escape([life.person?.timezone,'Name, focus and personal context'].filter(Boolean).join(' · ')),'chev',icon('pen',18))+
 item('guide-resume',release&&native?'Guided onboarding':'Get to know me',completed?completed+' answers saved · Continue at your pace':'I’ll guide you through your twelve pillars','chev',icon('star',19))+
 item('rec-memory','What I remember','Review and edit personal details and preferences','chev',icon('note',18))+
 item('widgets',release?'Browser shortcuts':'Widgets & shortcuts',release?'Save a direct link to a favorite view':'iPhone, Android and Mac','chev',icon('open',18))+
 item('recall-history','Our conversations','Revisit your words and my replies','chev',icon('time',18))+
 '</div><h3>On this device</h3><div class="personalList">'+
 (setupChanged?switcher('setup','Onboarding reminders',setupReminders(),'Invite me to continue on Overview until all 12 pillars are complete.'):'')+
 (native?item('voice-personal','Voice & rhythm','Hear the voice and choose how it adapts','chev',icon('sound',18)):'')+
 (native?switcher('speak','Spoken replies',spokenReplies(),'After a voice message, speak and show text. Turn off to read in silence.'):'')+
 (native?switcher('quick','One-tap voice chat',directMic(),'Tap the waveform to start a voice chat. The mic next to it only dictates a draft.'):'')+
 (canVibrate?switcher('haptics','Gentle vibrations',tactile(),'For voice, gallery steps and confirmed saves.'):'')+
 item('cc-appearance','Reading size','Adjust the text in panels','chev',icon('open',18))+
 '</div><p id="optionStatus" role="status"></p>'+
 (!release&&native?btn('tour-open','View sample day'+icon('chev',15),'link'):''),
 'Monosapiens','personalSpace');
 const status=document.querySelector<HTMLElement>('#optionStatus')!;
 for(const b of document.querySelectorAll<HTMLButtonElement>('.personalSwitch')){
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
