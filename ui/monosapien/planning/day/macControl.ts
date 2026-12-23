import {assistant} from './assistantIdentity';
import {icon} from './craft';
import style from './macControl.css?inline';

type Api=(path:string,method?:string,data?:object,signal?:AbortSignal)=>Promise<any>;
type Preview={id:string,title:string,detail:string};
function styles(){
 if(document.getElementById('macControlStyle'))return;
 const css=document.createElement('style');css.id='macControlStyle';css.textContent=style;document.head.append(css)
}

// The browser only receives a one-use ID and a human-readable preview.
// The server retains the approved destination and builds the native command.
export async function reviewMac(api:Api,item:Preview){
 if(!item?.id||typeof item.title!=='string'||typeof item.detail!=='string')throw Error('Missing preview');
 styles();
 const pane=document.createElement('dialog');
 pane.className='macConfirm';pane.setAttribute('aria-labelledby','macTitle');
 pane.innerHTML='<small></small><h2 id="macTitle"></h2><p></p><div><button autofocus>Cancel</button><button class="macYes">Allow once</button></div>';
 pane.querySelector('small')!.textContent=assistant()+' · This Mac';
 pane.querySelector('h2')!.textContent=item.title;
 pane.querySelector('p')!.textContent=item.detail;
 const allow=await new Promise<boolean>(resolve=>{
  let ended=false;
  const timer=window.setTimeout(()=>end(false),85000);
  function hidden(){if(document.hidden)end(false)}
  function end(approved:boolean){
   if(ended)return;
   ended=true;clearTimeout(timer);document.removeEventListener('visibilitychange',hidden);
   if(pane.open)pane.close();
   pane.remove();resolve(approved)
  }
  pane.onkeydown=e=>e.stopPropagation();
  pane.oncancel=e=>{e.preventDefault();end(false)};
  pane.onclose=()=>end(false);
  pane.querySelector('button')!.onclick=()=>end(false);
  pane.querySelector<HTMLButtonElement>('.macYes')!.onclick=()=>end(!document.hidden);
  document.addEventListener('visibilitychange',hidden);
  if(document.hidden){end(false);return}
  document.body.append(pane);pane.showModal()
 });
 try{
  const result=await api('/api/mac/decision','POST',{id:item.id,allow},AbortSignal.timeout(55000));
  return String(result.text)
 }catch{
  return allow?'I couldn’t confirm what happened. Check the Mac before trying again.':'No approval sent.'
 }
}

type Options={api:Api,show:(title:string,html:string,tag:string,cls:string)=>void,
 close:()=>void,trial:()=>void,inside:boolean,advance:()=>void};
export function macSetup({api,show,close,trial,inside,advance}:Options){
 styles();
 show('Let me help on your Mac.',
 '<section id="macSetup"><div class="macArt" aria-hidden="true"><div><i></i><i></i><i></i><span>'+icon('shield',32)+'</span></div></div>'+
 '<h3></h3><p class="macInfo"></p><div class="macFlags"></div><p role="status" aria-live="polite"></p>'+
 '<div class="macChoices"><button class="macYes" data-mac="primary"></button><button data-mac="check">Check again</button>'+
 '<button data-mac="leave">'+(inside?'Continue without access':'Back to overview')+'</button></div></section>',
 'Mac permissions','macSheet');
 const root=document.getElementById('macSetup')!;
 const el=(s:string)=>root.querySelector<HTMLElement>(s)!;
 const status=el('[role=status]'),primary=el('[data-mac=primary]') as HTMLButtonElement,check=el('[data-mac=check]') as HTMLButtonElement;
 let busy=false,which='',ready=false,requested=false;
 const scope=new AbortController();
 const watcher=new MutationObserver(()=>{
  if(!root.isConnected){scope.abort();watcher.disconnect()}
 });
 watcher.observe(document.getElementById('dialog')!,{childList:true,subtree:true});
 function describe(data:any){
  const ax=data.accessibility===true,screen=data.screen_recording===true;
  ready=data.installed===true&&ax&&screen;
  which=data.installed&&ax?'screen-recording':'accessibility';
  const second=which==='screen-recording';
  el('h3').textContent=ready?'Both permissions are on.':second?'Next, let me see the window.':'Let me click and type for you.';
  el('.macInfo').textContent=ready?
   'Try “Open Notes on my Mac.” For help inside an app, describe the task and review each request. You can revoke access in System Settings.':
   (data.installed?'':'I’ll set up the CuaDriver helper first. ')+(second?
    'Screen Recording can reveal private information on your screen. To let me read visible controls, turn on CuaDriver in Screen & System Audio Recording, then return here.':
    'Accessibility lets CuaDriver control apps on this Mac. Turn it on in System Settings, then return here. You can open apps and search without granting this access.');
  el('.macFlags').innerHTML=[['Accessibility',ax],['Screen Recording',screen]].map(([label,on])=>
   '<div><span>'+label+'</span><span class="'+(on?'granted':'')+'">'+(on?'Allowed':'Off')+'</span></div>').join('');
  primary.hidden=false;primary.textContent=ready?'Try opening Calculator':(data.installed?'Open ':'Set up helper & open ')+(second?'Screen Recording':'Accessibility');
  el('[data-mac=leave]').textContent=inside?(ready?'Continue the tour':'Continue without access'):'Back to overview'
 }
 async function refresh(open=false){
  if(busy||!root.isConnected)return;
  busy=primary.disabled=check.disabled=true;
  status.textContent=open?'Opening System Settings…':'Checking access on this Mac…';
  try{
   const data=open?await api('/api/connections/apps','POST',{which},scope.signal):
    await api('/api/mac/permissions','GET',undefined,scope.signal);
   if(!root.isConnected)return;
   const previous=which;
   describe(data);
   status.textContent=ready?'You can change these permissions at any time.':
    open&&previous===which?'If asked, unlock System Settings yourself. I’ll check again when you return.':
    requested&&previous!==which?'That’s on. One more permission to go.':'Optional · You decide what to allow.'
  }catch{
   if(!root.isConnected)return;
   status.textContent='I couldn’t check the helper. Run Monosapiens Setup if it’s missing, then check again.'
  }finally{busy=primary.disabled=check.disabled=false}
 }
 primary.hidden=true;
 primary.onclick=()=>{
  if(ready){close();trial();return}
  requested=true;void refresh(true)
 };
 check.onclick=()=>void refresh();
 el('[data-mac=leave]').onclick=()=>{close();if(inside)advance()};
 const again=()=>{if(!document.hidden&&root.isConnected)void refresh()};
 window.addEventListener('focus',again,{signal:scope.signal});
 document.addEventListener('visibilitychange',again,{signal:scope.signal});
 void refresh()
}
