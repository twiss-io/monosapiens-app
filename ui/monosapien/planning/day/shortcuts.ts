import {portraitImage} from './laneRecords/portraitImage.js'
import {icon} from './craft';
import {pulse} from './feedback';
import {release} from './release';

const choices={
 voice:['Speak','mic','Talk to Monosapiens'],
 write:['Write','pen','Start typing'],
 chat:['Chat','note','Main chat'],
 chats:['All chats','chat','Recent days and topics'],
 tools:['All tools','star','All tools'],
 coach:['Plan my day','rise','Your season'],
 focus:['Focus insights','time','Focus insights'],
 meet:['Onboarding','star','Guided onboarding'],
 goal:['Set a goal','rise','Plan a new goal'],
 reply:['Last reply','note','Read the last reply'],
 settings:['Settings','shield','Settings'],
 devices:['Devices','shield','Paired devices'],
 models:['Models','star','AI models'],
 providers:['Providers','star','AI providers'],
 capture:['Add','plus','Add a thought or file'],
 history:['History','time','Our conversations'],
 today:['Your day','rise','Today’s highlights'],
 gallery:['Pillars','star','All twelve pillars'],
 welcome:['Meet yourself','play','Replay the welcome'],
 widgets:release?['Shortcuts','open','Browser shortcuts']:['Widgets','open','Open widgets']
};
export type Destination=keyof typeof choices;
export const destination=()=>{
 const query=new URLSearchParams(location.search).get('open')||'';
 if(release&&!query&&location.hash==='#/chat/main')return 'chat';
 return Object.hasOwn(choices,query)?query as Destination:null
};
const platforms=['iPhone','Android','MacBook','Mac island'];
export function makeShortcuts({show,btn,escape,launch,assets,remote,windowsSettings}){
 let index=matchMedia('(min-width:981px)').matches?2:0;
 let initial:Destination='voice';
 const launchBtn=(act:Destination,primary=false,compact=false)=>{
  const [label,g,title]=choices[act];
  return btn('quick-'+act,icon(g,compact?21:17)+(compact?'':'<span>'+label+'</span>'),primary?'widgetPrimary':'widgetLink',title)
 };
 function open(){
  show(release?'Choose where to start':'Keep me close.', '<div id="widgetContents"></div>',release?'Browser shortcuts':'Widgets & shortcuts','widgetSheet');
  const content=document.querySelector<HTMLElement>('#widgetContents')!;
  const isRemote=remote();
  function render(){
   const island=index===3;
   const label=platforms[index];
   const rootURL=new URL(location.pathname,location.origin);
   const link=(action:string)=>{rootURL.search='?open='+action;return rootURL.href};
   const modes=(Object.keys(choices) as Destination[]).filter(k=>k!=='widgets'&&(release||!['meet','goal'].includes(k))&&
    (!['focus','models','providers','settings','devices'].includes(k)||windowsSettings()));
   const introduction=release?
    '<p class="widgetLead">Copy a link to the part of Monosapiens you use most. Open it in your browser and save it as a bookmark.</p>':
    '<div class="deviceTabs" role="group" aria-label="Preview a device">'+platforms.map((name,n)=>'<button type="button" data-device="'+n+'" aria-pressed="'+(n===index)+'">'+name+'</button>').join('')+'</div>'+
    '<div class="widgetSpace" data-device-kind="'+index+'">'+
     '<div class="wPlate'+(island?' wIsland':'')+'">'+
     '<div class="wTop"><button type="button" class="wSculpt" data-act="quick-welcome" aria-label="Replay welcome"><img alt=""></button>'+
      (island?'':'<button type="button" data-act="quick-today"><small>Monosapiens</small><b>Your day</b></button>'+launchBtn('gallery'))+
     '</div><div class="wRow">'+(['voice','write','capture','history'] as const).map((a,n)=>launchBtn(a,!n,island)).join('')+'</div></div>'+
     '<span>Interactive preview · '+label+'</span></div>'+
     '<p class="widgetLead">'+(island?'A floating control strip for your Mac, just below the menu bar.':index===2?'A desktop widget with shortcuts to your private workspace.':'Four shortcuts on your home screen. Your messages stay inside the app.')+' Try a button in the preview.</p>'+
     '<details class="widgetGuide"><summary>Set up on '+(island?'your Mac':label)+'</summary>'+
      '<p>'+(index===1?'Install the Android test app. Touch and hold a free spot on your home screen, then choose Widgets and Monosapiens.':index===3?'Open the Mac companion and enable its floating capsule from the menu bar.':index===2?'Build the Mac companion in Xcode. Open it once, then choose Monosapiens in Edit Widgets on your desktop.':'Build and install the iPhone companion in Xcode. Open it once, then add Monosapiens in your Home Screen’s widget gallery.')+'</p>'+
      '<p>The companion is a separate test app. A browser shortcut works without it.</p></details>';
   content.innerHTML=introduction+
     '<div class="widgetBookmark"><label>'+(release?'Open directly to':'Browser shortcut')+'<select id="widgetTarget">'+modes.map(a=>'<option value="'+a+'" '+(a===initial?'selected':'')+'>'+choices[a][2]+'</option>').join('')+'</select></label>'+
     '<div class="wActions">'+btn('quick-'+initial,(release?'Open now ':'Try it ')+icon('next',16),'wTry')+
     '<button type="button" id="wCopy">Copy link</button></div>'+
     '<input aria-label="Shortcut link" id="wUrl" readonly hidden><small id="wStatus" role="status"></small></div>'+
     '<p class="wHint">'+(isRemote?'The PC must be awake and the private session active. Open your link in a signed-in browser.':'This link works on this PC. For another device, copy a shortcut from your private remote session.')+'</p>';
   if(!release){
    portraitImage(content.querySelector<HTMLImageElement>('.wSculpt img')!).src=assets['F-home.png'];
    content.querySelectorAll<HTMLButtonElement>('[data-device]').forEach((node,n)=>node.onclick=()=>{
     if(n===index)return;
     pulse('step');index=n;render();content.querySelector<HTMLButtonElement>('[data-device="'+n+'"]')!.focus({preventScroll:true});
    });
   }
   const select=content.querySelector<HTMLSelectElement>('#widgetTarget')!,status=content.querySelector('#wStatus')!,url=content.querySelector<HTMLInputElement>('#wUrl')!;
   select.onchange=()=>{
    initial=select.value as Destination;content.querySelector<HTMLElement>('.wTry')!.dataset.act='quick-'+initial;status.textContent='';url.hidden=true
   };
   content.querySelector<HTMLButtonElement>('#wCopy')!.onclick=async()=>{
    const address=link(initial);
    try{await navigator.clipboard.writeText(address);status.textContent='Link copied. Save it as a bookmark or Home Screen shortcut.'}
    catch{url.hidden=false;url.value=address;url.focus();url.select();status.textContent='Select and copy the shortcut link.'}
   };
  }
  render()
 }
 function action(key:string){
  if(key==='widgets'){open();return true}
  if(!key.startsWith('quick-'))return false;
  const requested=key.slice(6);
  if(Object.hasOwn(choices,requested))launch(requested);
  return true
 }
 return {open,action}
}
