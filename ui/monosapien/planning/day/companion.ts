/// <reference path="../../cockpit/node_modules/vite/client.d.ts" />
import styles from './companion.css?inline';
import {icon,mark} from './craft';

type PairState={
 status:'pending'|'paired'|'unpaired'|'revoked'|'denied'|'expired';
 required:boolean;
 match?:string;
 label?:string;
 expires?:number;
};
type PairAPI=(action:'request'|'status',body?:{code:string,label:string})=>Promise<PairState>;

function deviceName(){
 const ua=navigator.userAgent;
 if(/iPhone/i.test(ua))return 'iPhone';
 if(/iPad/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1))return 'iPad';
 if(/Android/i.test(ua))return /Mobile/i.test(ua)?'Android phone':'Android tablet';
 if(/Macintosh/i.test(ua))return 'Mac';
 if(/Windows/i.test(ua))return 'Windows PC';
 return 'My device'
}

let gate:Promise<void>|undefined;
export async function pairCompanion(mac=false):Promise<void>{
 if(!gate)gate=authorize(mac).finally(()=>{gate=undefined});
 return gate
}

async function authorize(mac:boolean){
 const host=mac?'Mac':'PC';
 // Read the QR invitation only once. Remove it before any asynchronous
 // work and never put it in a form, a link, history state or web storage.
 const invited=location.hash.startsWith('#pair=');
 let invitation=invited?location.hash.slice(6):'';
 if(invited)history.replaceState(history.state,'',location.pathname+location.search);
 const explicit=invited||new URLSearchParams(location.search).get('open')==='pair';
 if(!/^[a-zA-Z0-9_-]{43}$/.test(invitation))invitation='';
 // A Mac companion always needs an approved browser, including after revocation.
 let allowLegacy=!mac&&!explicit;
 const style=document.createElement('style');
 style.textContent=styles;document.head.append(style);
 const modal=document.createElement('dialog');
 modal.id='companionGate';
 if(mac)modal.classList.add('pairMac');
 modal.setAttribute('aria-labelledby','companionTitle');
 modal.setAttribute('aria-describedby','companionLead');
 modal.innerHTML='<div class="pairFrame">'+
  '<header>'+mark+'Monosapiens</header>'+
  '<div class="pairBody"><div class="pairPortrait" aria-hidden="true"></div>'+
  '<section><div aria-live="polite"><h1 id="companionTitle" tabindex="-1">Connecting…</h1>'+
  '<p id="companionLead">Checking this device with your '+host+'.</p></div>'+
  '<form autocomplete="off" novalidate hidden>'+
   '<label>Device name<input id="companionName" type="text" maxlength="64" required spellcheck="false"></label>'+
   '<label id="companionManual">Pairing code<input id="companionCode" type="text" inputmode="numeric" placeholder="0000 0000" maxlength="16" autocomplete="one-time-code" spellcheck="false" enterkeyhint="go"></label>'+
   '<button type="submit" id="companionSend">Request pairing'+icon('next',18)+'</button>'+
   '<button type="button" id="companionReplace">Enter a code instead</button>'+
  '</form>'+
  '<div class="pairReview" hidden><span id="companionDevice"></span>'+
   '<strong id="companionMatch" aria-label="Matching code"></strong><p id="companionWait"></p></div>'+
  '<p id="companionError" role="alert"></p>'+
  '<button type="button" id="companionRetry" hidden>Check again'+icon('reset',17)+'</button>'+
  '<p class="pairPrivate">'+icon('shield',17)+'<span>'+(mac?
    'Only pair your own device. This browser can access your personal records, chats and voice on your Mac.':
    'Only pair a device you trust. It will have access to your personal workspace.')+'</span></p>'+
  '</section></div></div>';
 const find=<T extends HTMLElement=HTMLElement>(id:string)=>modal.querySelector<T>('#companion'+id)!;
 const title=find('Title'),lead=find('Lead'),error=find('Error');
 const form=modal.querySelector('form')!,review=modal.querySelector<HTMLElement>('.pairReview')!;
 const label=find<HTMLInputElement>('Name'),code=find<HTMLInputElement>('Code');
 const send=find<HTMLButtonElement>('Send'),retry=find<HTMLButtonElement>('Retry'),replace=find<HTMLButtonElement>('Replace');
 const art=(window as any).pictures?.['F-home.png'];
 if(typeof art==='string'&&art.startsWith('data:image/'))
  modal.querySelector<HTMLElement>('.pairPortrait')!.style.backgroundImage='url("'+art+'")';
 label.value=deviceName();
 modal.oncancel=e=>e.preventDefault();
 modal.onkeydown=e=>e.stopPropagation();
 document.body.append(modal);modal.showModal();
 const done=new AbortController(),{signal}=done;
 let timer=0,busy=false,waiting=false;
 const pair=(window as any).monoPair as PairAPI;
 function manual(){
  invitation='';find('Manual').hidden=false;replace.hidden=true;
  lead.textContent=mac?'On your Mac, open Paired devices and choose Create QR code. Enter the eight digits here.':
   'Open Paired devices on your PC and enter the eight digits shown there.'
 }
 function edit(status:PairState['status']){
  waiting=false;form.hidden=false;review.hidden=retry.hidden=true;
  title.innerHTML=mac?'Pair with <em>your Mac.</em>':'Pair this <em>device.</em>';
  find('Manual').hidden=!!invitation;replace.hidden=!invitation;
  if(invitation)lead.textContent=mac?'Check the name below, then request pairing. Your Mac will show a number to compare.':
   'Choose a name you’ll recognise when the request appears on your PC.';
  else manual();
  const notice={
   revoked:'This device was disconnected. Use a new invitation to reconnect.',
   denied:'Your '+host+' declined the request. You can try again with a new code.',
   expired:'That code has expired. Get a fresh code from your '+host+'.'
  };
  if((!mac||!invitation)&&(status==='revoked'||status==='denied'||status==='expired'))error.textContent=notice[status];
  else if(invited&&!invitation)error.textContent='That invitation is no longer available. You can enter a code below.'
 }
 function pending(state:PairState){
  const first=!waiting;
  waiting=true;invitation='';code.value='';form.hidden=retry.hidden=true;review.hidden=false;
  const match=state.match||'';
  if(first){
   title.innerHTML='Approve on <em>your '+host+'.</em>';
   title.focus({preventScroll:true});modal.scrollTop=0
  }
  find('Device').textContent=state.label||label.value;
  if(find('Match').textContent!==match){
   find('Match').textContent=match;
   lead.textContent='Check that both devices show the same six digits. If they match, choose Approve on your '+host+'.'
  }
  if(!match)lead.textContent='Keep this page open while your '+host+' prepares the confirmation code.';
  const deadline=state.expires?new Date(state.expires*1000):null;
  find('Wait').textContent='Waiting for approval'+(deadline&&Number.isFinite(deadline.valueOf())
    ?' until '+deadline.toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'}):'…');
  timer=window.setTimeout(()=>void check(),2000)
 }
 let complete:()=>void;
 const authorized=new Promise<void>(resolve=>{complete=resolve});
 async function check(body?:{code:string,label:string}){
  if(busy||signal.aborted)return;
  busy=true;clearTimeout(timer);error.textContent='';
  send.disabled=retry.disabled=replace.disabled=code.disabled=label.disabled=true;
  if(body)send.textContent='Requesting…';
  try{
   if(typeof pair!=='function')throw Error('Reopen your private Monosapiens link to connect.');
   const state=body?await pair('request',body):await pair('status');
   if(state.status==='paired'||(allowLegacy&&state.status==='unpaired'&&state.required===false)){
    const url=new URL(location.href);
    if(url.searchParams.get('open')==='pair'){
     url.searchParams.delete('open');history.replaceState(history.state,'',url.pathname+url.search+url.hash)
    }
    done.abort();invitation='';code.value='';modal.close();modal.remove();style.remove();complete();return
   }
   allowLegacy=false;
   if(state.status==='pending'){pending(state);return}
   if(body||waiting){invitation='';code.value=''}
   edit(state.status)
  }catch(e){
   error.textContent=e instanceof Error?e.message:'Couldn’t reach your '+host+'. Make sure it’s awake and connected.';
   if(body){manual();code.value=''}
   if(waiting)timer=window.setTimeout(()=>void check(),2000);
   else if(form.hidden){
    title.innerHTML='Let’s <em>reconnect.</em>';
    lead.textContent='Check the connection on both devices, then try again.'
   }
   retry.hidden=false
  }finally{
   busy=false;send.disabled=retry.disabled=replace.disabled=code.disabled=label.disabled=false;
   if(body)send.innerHTML='Request pairing'+icon('next',18)
  }
 }
 form.onsubmit=e=>{
  e.preventDefault();
  const name=label.value.trim(),digits=code.value.replace(/[\s-]/g,'');
  if(!name||name.length>64||/[\u0000-\u001f\u007f-\u009f]/.test(name)){
   error.textContent='Enter a device name with up to 64 characters.';label.focus();return
  }
  if(!invitation&&!/^\d{8}$/.test(digits)){
   error.textContent='Enter all eight digits from your '+host+'.';code.focus();return
  }
  void check({code:invitation||digits,label:name})
 };
 replace.onclick=()=>{manual();error.textContent='';code.focus()};
 retry.onclick=()=>void check();
 document.addEventListener('visibilitychange',()=>{if(waiting&&!document.hidden)void check()},{signal});
 void check();
 return authorized
}
