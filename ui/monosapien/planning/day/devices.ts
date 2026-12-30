/// <reference path="../../cockpit/node_modules/vite/client.d.ts" />
import styles from './devices.css?inline';
import {icon,mark} from './craft';

type Device={id:string,label:string,paired:number,lastSeen:number};
type Status={
 online:boolean,origin:string,until:number,required:boolean,
 invite:null|{url:string,code:string,expires:number,qr:string[]},
 pending:null|{id:string,label:string,match:string,expires:number},
 devices:Device[],
 network?:string,
 remote?:{installed:boolean,signed_in:boolean,https?:boolean}
};
type Setup='get'|'signin'|'enable';
type Action='start'|'approve'|'deny'|'revoke'|'cancel';
type Confirm={action:'deny'|'revoke',id:string};
const endpoint='/api/connections/devices';
const escape=(s:unknown)=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const date=(seconds:number)=>new Date(seconds*1000).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const now=()=>Math.floor(Date.now()/1000);

// Draw the supplied modules verbatim, including the quiet zone. Never send
// a pairing link to a QR service or put the invitation URL into a DOM link.
function qrImage(rows:string[]){
 const n=Array.isArray(rows)?rows.length:0;
 if(!n||n>256||!rows.every(r=>typeof r==='string'&&r.length===n&&/^[01]+$/.test(r)))return '';
 const d=rows.map((row,y)=>Array.from(row.matchAll(/1+/g),run=>{
  const length=run[0].length;
  return 'M'+run.index+' '+y+'h'+length+'v1h-'+length+'z'
 }).join('')).join('');
 return '<svg id="deviceQR" role="img" aria-label="Scan this QR code with your phone camera" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges">'+
  '<rect width="'+n+'" height="'+n+'" fill="#fff"/><path fill="#000" d="'+d+'"/></svg>'
}
const button=(action:string,label:string,id='',cls='')=>'<button type="button" class="'+cls+'" data-device-action="'+action+'" data-id="'+escape(id)+'">'+label+'</button>';
const expiry='<span class="dpExpiry">'+icon('time',15)+'<span id="deviceExpires" role="timer"></span></span>';

// Remote setup is opt-in. Opening the panel only reads status.
function setupStep(remote:Status['remote']):Setup|'refresh'{
 if(!remote||typeof remote.installed!=='boolean')return 'refresh';
 if(!remote.installed)return 'get';
 return remote.signed_in?'enable':'signin'
}
function setupCard(remote:Status['remote'],restarting:boolean){
 const action=setupStep(remote);
 const [title,copy,label]={
  refresh:['Check your private connection','Keep this Mac awake and check your connection.','Check again'],
  get:['Connect your Mac and phone','Install Tailscale on this Mac and your phone. It creates a private network between your devices.','Get Tailscale for Mac'],
  signin:['Sign in to Tailscale','Open Tailscale from the menu bar on your Mac. Sign in and switch it on. Use the same network on your phone.','Open Tailscale'],
  enable:['Turn on private access','Your Monosapiens dashboard will be available to your Tailscale network while this Mac is awake. Monosapiens will restart briefly.','Turn on private access']
 }[action];
 if(restarting)return '<div class="dpCard dpSetup"><h3>Connecting your Mac…</h3><p>Keep this window open. If Tailscale asks you to enable HTTPS, choose Enable on the page that opens.</p></div>';
 const rail=action==='refresh'?'':'<ol class="dpSteps">'+(['get','signin','enable'] as const).map((step,i)=>{
  const current=step===action;
  const completed=i<['get','signin','enable'].indexOf(action);
  return '<li'+(current?' aria-current="step"':completed?' class="dpDone"':'')+'><span>'+(completed?icon('tick',14):i+1)+'</span>'+['Install','Sign in','Connect'][i]+'</li>'
 }).join('')+'</ol>';
 return '<div class="dpCard dpSetup">'+rail+'<h3>'+title+'</h3><p>'+copy+'</p>'+
  (action==='enable'&&!remote?.https?'<p>If a Tailscale page opens, choose Enable for HTTPS and return here.</p>':'')+
  button(action,label+icon(action==='refresh'?'reset':'next',17),'','dpPrimary')+'</div>'
}

export function openDevices(mac=false,onboarding=false){
 if((window as any).trialFetch||document.getElementById('pairedDevices'))return;
 const panel=document.createElement('dialog');
 panel.id='pairedDevices';panel.setAttribute('aria-labelledby','devicesTitle');
 const style=document.createElement('style');
 style.textContent=styles;
 panel.innerHTML='<section><header><span>'+mark+'PRIVATE ACCESS</span><button type="button" id="closeDevices" aria-label="Close paired devices">'+icon('close',19)+'</button></header>'+
  '<h2 id="devicesTitle">Your <em>devices.</em></h2><p id="deviceSession"></p>'+
  '<p id="deviceNotice" role="status" aria-live="polite">Checking your private link…</p>'+
  '<div id="deviceStep"></div><div id="deviceList"></div></section>';
 if(onboarding){
  const next=document.createElement('button');
  next.type='button';next.id='continueOnMac';next.textContent='Continue on Mac';
  next.onclick=()=>dismiss();
  panel.querySelector('section')!.append(next)
 }
 panel.append(style);document.body.append(panel);
 const el=(id:string)=>panel.querySelector<HTMLElement>('#'+id)!;
 const session=el('deviceSession'),notice=el('deviceNotice'),step=el('deviceStep'),list=el('deviceList'),close=el('closeDevices');
 const life=new AbortController(),views=new WeakMap<HTMLElement,string>();
 let data:Status|undefined,confirm:Confirm|undefined,request:AbortController|undefined;
 let busy=false,poll=0,deadline=0,restarting=0;
 function announce(text:string,error=false){
  if(notice.textContent!==text)notice.textContent=text;
  notice.classList.toggle('dpError',error)
 }
 let pairedBefore=false;
 function dismiss(leaving?:Event){
  life.abort();request?.abort();clearTimeout(poll);clearInterval(clock);
  panel.close();panel.remove();data=undefined;
  if(onboarding&&leaving?.type!=='pagehide')location.replace('/hud/cockpit/')
 }
 panel.onkeydown=e=>e.stopPropagation(); // Keep Escape and Tab inside the native modal.
 panel.oncancel=e=>{
  e.preventDefault();
  if(confirm){confirm=undefined;render()}else dismiss()
 };
 close.onclick=dismiss;
 window.addEventListener('pagehide',dismiss,{signal:life.signal});
 // Keep focus, selectable codes and scroll positions stable on an unchanged poll.
 function replace(target:HTMLElement,html:string){
  if(views.get(target)===html)return;
  const ref=target.contains(document.activeElement)?document.activeElement as HTMLElement:null;
  target.innerHTML=html;views.set(target,html);
  if(ref){
   const buttons=Array.from(target.querySelectorAll<HTMLButtonElement>('button'));
   const same=buttons.find(b=>b.dataset.deviceAction===ref.dataset.deviceAction&&b.dataset.id===ref.dataset.id);
   (same||buttons.find(b=>b.dataset.deviceAction==='keep')||close).focus({preventScroll:true})
  }
 }
 function confirmation(which:Confirm,label:string){
  const deny=which.action==='deny';
  return '<div class="dpConfirm"><p>'+(deny?'Deny this request from ':'Revoke access for ')+'<bdi>'+escape(label)+'</bdi>? '+
   (deny?'They’ll need a new code.':'This browser will need to pair again.')+'</p><div class="dpButtons">'+
   button('keep','Go back')+button('confirm',deny?'Confirm denial':'Confirm revocation',which.id,'dpDanger')+'</div></div>'
 }
 function timer(){
  if(!deadline)return;
  const left=deadline-now();
  if(left<=0){render();return}
  const text='Expires in '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  if(el('deviceExpires').textContent!==text)el('deviceExpires').textContent=text
 }
 function render(){
  if(!data||!panel.open)return;
  const {online,until,invite,pending,devices,required}=data;
  const active=online&&(!until||until>now());
  const incoming=active&&pending&&pending.expires>now()?pending:null;
  const code=active&&!pending&&invite&&invite.expires>now()?invite:null;
  if(confirm&&(confirm.action==='deny'?incoming?.id!==confirm.id:!devices.some(d=>d.id===confirm?.id)))confirm=undefined;
  const domain=data.network==='domain';
  const connection=mac?(active?(domain?'Using your own domain. ':'Using Tailscale. ')+'Keep this Mac awake and online.':'Pair your phone with this Mac.'):
   active?'Keep this PC awake and online.'+(until?' Private link active until '+date(until)+'.':''):'Private link offline';
  if(session.textContent!==connection)session.textContent=connection;
  let html='';
  deadline=incoming?.expires||code?.expires||0;
  if(!active){
   html=mac?setupCard(data.remote,restarting>now()):'<div class="dpCard"><h3>Start a private session</h3><p>Bring the private link online from this PC before pairing a browser.</p></div>'
  }else if(incoming){
   html='<div class="dpCard dpRequest">'+expiry+'<h3>Is this your device?</h3><p><bdi>'+escape(incoming.label)+'</bdi> wants access to your Monosapiens.</p>'+
    '<strong id="deviceMatch" dir="ltr">'+escape(incoming.match)+'</strong><p>Only approve if the number on your other screen matches exactly.</p>'+
    (mac?'<p>Use a personal device you trust. This browser can open your records, chat and voice.</p>':'')+
    (confirm?.action==='deny'?confirmation(confirm,incoming.label):'<div class="dpButtons">'+
     button('deny','Deny',incoming.id)+button('approve','Approve',incoming.id,'dpPrimary')+'</div>')+'</div>'
  }else if(code){
   const qr=qrImage(code.qr),address=escape(data.origin.replace(/\/+$/,''))+(mac?'/hud/cockpit/?open=pair':'/?open=pair');
   const instruction=mac?((domain?'':'Turn on Tailscale on your phone. ')+(qr?'Scan, then tap Request pairing.':'Enter the address and code on your phone.')):
    'Sign in with the account that owns the private link. Then compare the numbers on both screens.';
   html='<div class="dpCard '+(qr?'dpScan':'')+'">'+qr+'<div><h3>'+(qr?'Scan with your camera':'Pair with a code')+'</h3>'+
    '<p>'+instruction+'</p>'+
    '<p>'+(qr?'Or open ':'Open ')+'<span class="dpAddress" dir="ltr">'+address+'</span> and enter this code</p>'+
    '<strong id="deviceInviteCode" dir="ltr">'+escape(code.code)+'</strong><div class="dpButtons">'+expiry+button('cancel','Cancel code')+'</div></div></div>'
  }else if(mac){
   const title=pending?'Request expired':invite?'Code expired':devices.length?'Pair another device':'Pair your phone';
   html='<div class="dpCard dpIntro"><h3>'+title+'</h3><p>'+
    (domain?'You can use the secure address you already set up.':
     'On your phone, connect to the same Tailscale network as this Mac.')+
    ' Then scan a QR code with your phone camera.</p>'+
    '<p class="dpWarning">'+icon('shield',19)+'<span>Only pair your own devices. You’ll compare six digits and approve access on this Mac.</span></p>'+
    button('start','Create QR code '+icon('next',18),'','dpPrimary')+'</div>'
  }else{
   html='<div class="dpCard dpIntro"><h3>'+(pending?'Request expired':invite?'Code expired':'Connect another device')+'</h3>'+
    '<p>Use your phone camera or enter a code in another browser. Sign in with the account that owns the private link.</p>'+
    '<p class="dpWarning">'+icon('shield',19)+'<span>'+(required?'Every remote browser needs your approval on this PC.':
     'Creating a code turns on required pairing for every remote browser, including browsers already using the private preview. This desktop stays signed in.')+
    '</span></p>'+button('start','Create QR code '+icon('next',18),'','dpPrimary')+'</div>'
  }
  replace(step,html);timer();
  replace(list,'<h3>Paired browsers <span>'+devices.length+'</span></h3>'+
   (devices.map(d=>'<div class="dpBrowser"><div><bdi>'+escape(d.label)+'</bdi><small>'+
    (d.lastSeen?'Last seen '+date(d.lastSeen):'Paired '+date(d.paired))+'</small></div>'+
    (confirm?.action==='revoke'&&confirm.id===d.id?confirmation(confirm,d.label):button('revoke','Revoke',d.id))+'</div>').join('')||
    '<p>No browsers paired yet.</p>'));
  panel.querySelectorAll<HTMLButtonElement>('[data-device-action]').forEach(b=>b.disabled=busy)
 }
 async function configure(action:Setup){
  if(!mac||!data||data.online||setupStep(data.remote)!==action||busy||!panel.open)return;
  clearTimeout(poll);request?.abort();
  const controller=request=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),34000);
  busy=true;announce('Connecting to Tailscale…');render();
  try{
   const r=await window.fetch('/api/connections/remote',{method:'POST',mode:'same-origin',
    credentials:'same-origin',cache:'no-store',redirect:'error',signal:controller.signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});
   const result=await r.json().catch(()=>null);
   if(!r.ok||!result||result.ok===false){
    announce(result?.detail||result?.message||'Couldn’t start Tailscale. Try again.',true);
    return
   }
   if(action==='enable'){restarting=now()+30;announce('')}
   else announce(action==='get'?'Complete the installation in the App Store, then return here.':
    'Finish signing in from the Tailscale menu, then return here.')
  }catch{
   // The Mac can restart before the enable response arrives. Check status
   // again without ever repeating an action on behalf of the user.
   if(action==='enable'){restarting=now()+30;announce('')}
   else announce('Couldn’t reach your Mac. Check your connection and try again.',true)
  }finally{
   clearTimeout(timeout);
   if(request===controller&&panel.open){busy=false;render();poll=window.setTimeout(()=>void update(),1500)}
  }
 }
 async function update(action?:Action,id?:string){
  if(busy||!panel.open)return;
  clearTimeout(poll);request?.abort();
  const controller=request=new AbortController();
  const timeout=window.setTimeout(()=>controller.abort(),12000);
  if(action){busy=true;confirm=undefined;announce('Updating access…');render()}
  let retry=true;
  try{
   const response=await window.fetch(endpoint,{method:action?'POST':'GET',mode:'same-origin',credentials:'same-origin',
    cache:'no-store',redirect:'error',signal:controller.signal,
    ...(action?{headers:{'Content-Type':'application/json'},body:JSON.stringify(id?{action,id}:{action})}:{})});
   const result=await response.json().catch(()=>null);
   if(request!==controller||!panel.open)return;
   if(!response.ok||!Array.isArray(result?.devices)){
    retry=response.status!==401&&response.status!==403;
    throw new Error(typeof result?.detail==='string'?result.detail:'Couldn’t check your devices.')
   }
   if(action)announce(({start:'',cancel:'Code cancelled.',approve:mac?'Paired. Your phone will open your overview.':'Browser paired.',deny:'Request denied.',revoke:'Access revoked.'})[action]);
   else if(result.pending?.id!==data?.pending?.id||!data)announce(result.pending?'A browser is waiting for your approval.':'');
   else if(mac&&(result.online!==data.online||setupStep(result.remote)!==setupStep(data.remote)))announce('');
   if(restarting&&result.online)restarting=0;
   else if(restarting&&restarting<=now()){
    restarting=0;announce('Still offline. Check that Tailscale is on. If you just enabled HTTPS, try turning on private access again.',true)
   }
   if(onboarding&&!data&&result.devices.length&&!result.pending&&!result.invite){dismiss();return}
   if(onboarding){
    pairedBefore=pairedBefore||!!result.devices.length;
    el('continueOnMac').textContent=pairedBefore?'Open Overview':'Continue on Mac without pairing'
   }
   data=result
  }catch(error){
   if(request!==controller||!panel.open)return;
   if(retry&&restarting>now())return;
   data=undefined;confirm=undefined;deadline=0;
   session.textContent='';replace(step,button('refresh','Check again'));replace(list,'');
   announce(error instanceof Error&&error.name==='Error'?error.message:
    mac?'Couldn’t reach your Mac. Keep it awake and try again.':'Couldn’t reach the PC. Check access before trying again.',true)
  }finally{
   clearTimeout(timeout);
   if(request===controller&&panel.open){
    busy=false;render();
    if(retry)poll=window.setTimeout(()=>void update(),2000)
   }
  }
 }
 panel.onclick=e=>{
  const control=(e.target as Element).closest<HTMLButtonElement>('button[data-device-action]');
  if(!control||busy)return;
  const {deviceAction:action,id=''}=control.dataset;
  if(deadline&&deadline<=now()){render();return}
  if(action==='deny'||action==='revoke'){confirm={action,id};render()}
  else if(action==='keep'){confirm=undefined;render()}
  else if(action==='confirm'&&id&&confirm?.id===id)void update(confirm.action,id);
  else if(action==='approve'&&id===data?.pending?.id)void update(action,id);
  else if(action==='start'||action==='cancel')void update(action);
  else if(action==='get'||action==='signin'||action==='enable')void configure(action);
  else if(action==='refresh')void update()
 };
 const clock=window.setInterval(timer,500);
 panel.showModal();void update()
}
