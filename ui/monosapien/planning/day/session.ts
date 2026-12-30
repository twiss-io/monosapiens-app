import {hudUrl} from './adminRoutes';
import {macPair} from './macPhone';

// The installed Windows host owns its session. The Mac HUD accepts the same
// browser cookie at /hud/ and /hud/cockpit/. Never copy it between hosts.
export function sessions({show,main,small,tone,escape:e,native,remote,retry,canLeave,lock,macPhone=()=>false,pairAvailable=()=>false}){
 const secure=window.isSecureContext;
 let code='',attempted=false,localLogout=false;
 let workspace='',expiresAt=0,expireTimer=0,discardTimer=0;
 // Only a non-sensitive sign-out timestamp crosses tabs. A draft stays
 // in this page's memory until reconnect, explicit sign-out or ten minutes.
 const endKey='ms.session.signedOut';
 const lastSignOut=()=>{try{return localStorage.getItem(endKey)||''}catch{return ''}};
 let last=lastSignOut();
 const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('ms-session'):null;
 type Draft={workspace:string;message:string;journal?:()=>void;until:number};
 let held:Draft|null=null;
 function discard(){
  clearTimeout(discardTimer);held=null
 }
 function pause(signingOut:boolean,message:string,journal?:()=>void){
  clearTimeout(expireTimer);expiresAt=0;
  if(signingOut){
   discard();
   try{sessionStorage.removeItem('ms.checkin.current')}catch{}
  }else if(workspace&&(message.trim()||journal)){
   held={workspace,message,journal,until:Date.now()+600000};
   discardTimer=window.setTimeout(()=>{
    discard();document.getElementById('recoveryHint')?.remove()
   },600000)
  }
  workspace='';localLogout=false
 }
 function restore(){
  const draft=held;
  discard();
  return draft&&draft.until>Date.now()&&draft.workspace===workspace?draft:null
 }
 function signedOut(stamp:string){
  if(!stamp||stamp===last)return;
  last=stamp;
  lock(true)
 }
 function checkTime(){
  signedOut(lastSignOut());
  if(held&&held.until<=Date.now()){discard();document.getElementById('recoveryHint')?.remove()}
  if(expiresAt&&Date.now()>=expiresAt)lock(false)
 }
 window.addEventListener('storage',ev=>{if(ev.key===endKey)signedOut(ev.newValue||'')});
 if(channel)channel.onmessage=ev=>{if(typeof ev.data==='string')signedOut(ev.data)};
 window.addEventListener('pageshow',checkTime);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkTime()});
 if(location.hash.startsWith('#code=')){
  const fragment=location.hash.slice(6).split('&')[0];
  history.replaceState(null,'',location.pathname+location.search);
  if(secure&&!remote())try{code=decodeURIComponent(fragment)}catch{}
 }
 const cookie=(value:string)=>'jarvis_token='+encodeURIComponent(value)+'; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')+(value?'':'; Max-Age=0');
 const reconnect=()=>main('refresh','Try again','reset');
 function gate(){
  const title='Private workspace';
  const notice=held?'<div id="recoveryHint">'+tone('Keep this tab open. Reconnect to the same workspace within ten minutes to recover your draft.')+'</div>':'';
  if(native()||remote()){
   code='';
   const hint=remote()?'Open a fresh private link while your computer is running. If you’ve already reconnected, try again here.':
    'Open the Monosapiens launcher on this PC to sign in. If you’ve already opened it in this browser, try again here.';
   show('Reconnect your workspace',tone(hint)+notice+reconnect(),title,'sessionSheet');return
  }
  if(!secure){
   code='';
   show('Open a secure connection',tone('Use the private HTTPS address from your Mac to sign in.')+reconnect(),title,'sessionSheet');return
  }
  const pending=!!code;
  const form='<form id="sessionForm">'+(pending?tone('Continue with the private link you opened.'):
    '<label>Access code<input required type="password" id="sessionCode" autocomplete="current-password" maxlength="512" autocapitalize="none" spellcheck="false"></label>')+
   '<p id="sessionError" role="alert">'+(attempted?'That code wasn’t accepted. Check it and try again.':'')+'</p>'+
   '<button type="submit" class="metal">Sign in</button></form>';
  show('Sign in to Monosapiens',(pairAvailable()?'<a class="fullHud" href="/hud/cockpit/?open=pair">Pair with your Mac</a>':'')+tone('Use the access code from your Mac. Your session is shared with this browser’s dashboard.')+notice+form+
   '<a href="'+e(hudUrl())+'" class="fullHud" rel="noopener noreferrer" target="_blank">Open the sign-in dashboard</a>'+
   small('refresh','I’ve signed in. Reconnect','reset'),title,'sessionSheet');
  const el=document.querySelector<HTMLFormElement>('#sessionForm')!;
  if(matchMedia('(pointer:fine)').matches)el.querySelector<HTMLElement>('input,button')?.focus({preventScroll:true});
  el.onsubmit=event=>{
   event.preventDefault();
   const field=el.querySelector('input');
   const value=(field?.value||code).trim();
   if(!value||value.length>512){
    el.querySelector('#sessionError')!.textContent='Enter your access code.';code='';return
   }
   try{
    if(field)field.value='';
    code='';attempted=true;
    document.cookie=cookie(value);
    retry()
   }catch{el.querySelector('#sessionError')!.textContent='Allow cookies on this site and try again.'}
  }
 }
 function connected(headers:Headers){
  if(attempted)attempted=false;
  code='';localLogout=native()&&!remote()&&headers.get('X-Monosapien-Session')==='local';
  // A Mac workspace marker is for same-tab recovery only. Keep phone,
  // anonymous and remote clients out, and never grant PC sign-out rights.
  const id=headers.get('X-Monosapien-Workspace')||'';
  const macOwner=!native()&&!remote()&&!macPhone()&&secure&&location.protocol==='http:'&&
   ['localhost','127.0.0.1','[::1]'].includes(location.hostname)&&
   headers.get('X-Monosapiens-Pairing')==='desktop'&&/^mac-v1-[0-9a-f]{64}$/.test(id);
  const marker=localLogout&&id?'pc:'+id:macOwner?id:'';
  if(held&&held.workspace!==marker)discard();
  workspace=marker;
  clearTimeout(expireTimer);
  expiresAt=localLogout?Number(headers.get('X-Monosapien-Expires'))||0:0;
  if(expiresAt)expireTimer=window.setTimeout(checkTime,Math.max(0,expiresAt-Date.now()+20))
 }
 function account(name:string){
  const info=macPhone()?'This browser is paired with your Mac. Signing out removes its access. To reconnect, make a new code on your Mac.':remote()?'You’re using a private link to your Windows PC. Closing this tab leaves your PC running. The link expires separately.':
   native()?'Your session was opened by the Windows launcher. Open the launcher again if your session expires.':
   'This browser shares sign-in with the dashboard on your Mac.';
  show('Your session',tone(name?'Signed in as '+e(name)+'.':'Your workspace is connected.')+tone(info)+
   (remote()||native()&&!localLogout?'':main('account-confirm','Sign out of this browser'))+
   small('tools-settings','Settings','left')+small('personal','Profile','left'),'Monosapiens','sessionSheet')
 }
 async function signOut(){
  const error=document.querySelector<HTMLElement>('#logoutError');
  if(!error||!canLeave()||remote())return;
  const button=document.querySelector<HTMLButtonElement>('[data-act="account-end"]')!;
  button.disabled=true;
  try{
   if(macPhone()){
    if((await macPair('forget')).status!=='unpaired')throw Error()
   }else if(native()){
    if(!localLogout||!(await window.fetch('/_signout',{method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store'})).ok)throw Error()
   }else{
    document.cookie=cookie('');
    if((await window.fetch('/api/life',{mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store'})).status!==401)throw Error()
   }
   const stamp=String(Date.now());
   try{localStorage.setItem(endKey,stamp)}catch{}
   channel?.postMessage(stamp);
   signedOut(stamp)
  }catch{
   error.textContent='Sign-out couldn’t be confirmed. Reconnect and check this browser’s session.';
   button.disabled=false
  }
 }
 function action(key:string,name:string){
  if(key==='account-session')account(name);
  else if(key==='account-confirm')show('Sign out?',tone('This signs out this browser and clears drafts in all open Monosapiens tabs. Save your work first.')+
   '<p id="logoutError" role="alert"></p>'+main('account-end','Sign out')+small('account-session','Stay signed in','left'),'Monosapiens','sessionSheet');
  else if(key==='account-end')void signOut();
  else return false;
  return true
 }
 return {gate,action,connected,pause,restore,hasDraft:()=>!!held,workspace:()=>workspace}
}
