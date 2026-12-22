// Mac pairing is same-origin and cookie-based. No device credential is exposed
// to the page, copied to storage, or added to a WebSocket URL.
type PairAction='status'|'request'|'forget';
export async function macPair(action:PairAction,body?:{code:string,label:string}){
 const res=await window.fetch('/api/pairing/'+action,{method:'POST',mode:'same-origin',redirect:'error',
  cache:'no-store',credentials:'same-origin',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(body??{}),signal:AbortSignal.timeout(12000)});
 const data=await res.json().catch(()=>null);
 if(!res.ok||data?.ok!==true||!data.status)throw Error(data?.detail||'Check that your Mac is awake and that this is its latest pairing link.');
 return data
}

let watching=false,leaving=false;
export function leaveMacPhone(){
 if(leaving)return;
 leaving=true;
 // Clear the workspace immediately, even while navigation is waiting on the network.
 document.body.hidden=true;
 location.replace('/hud/cockpit/?open=pair')
}
export function watchMacPhone(){
 if(watching)return;
 watching=true;
 let busy=false;
 async function check(){
  if(busy||leaving||document.hidden)return;
  busy=true;
  try{
   if((await macPair('status')).status!=='paired')leaveMacPhone()
  }catch{
   // A sleeping Mac is not a sign-out. A 401 on any workspace call still locks.
  }finally{busy=false}
 }
 window.addEventListener('pageshow',check);
 document.addEventListener('visibilitychange',check);
 window.setInterval(check,10000)
}

// User-started sound check. The server renders a fixed phrase locally on the Mac.
export function soundCheck(button:HTMLButtonElement){
 const message=button.querySelector('small')!;
 const hint=message.textContent;
 let cancel:(()=>void)|undefined;
 button.onclick=async()=>{
  if(cancel){cancel();return}
  const stop=new AbortController();
  let context:AudioContext|undefined;
  const observe=new MutationObserver(()=>{if(!button.isConnected)finish()});
  function finish(problem=false){
   if(stop.signal.aborted)return;
   stop.abort();cancel=undefined;observe.disconnect();
   if(context)void context.close().catch(()=>{});
   button.setAttribute('aria-pressed','false');
   message.textContent=problem?'Couldn’t play audio. Check the Mac connection and media volume, then tap to retry.':hint
  }
  cancel=()=>finish();
  observe.observe(document.getElementById('dialog')!,{childList:true,subtree:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()},{signal:stop.signal});
  window.addEventListener('pagehide',()=>finish(),{signal:stop.signal});
  const timer=window.setTimeout(()=>finish(true),20000);
  stop.signal.addEventListener('abort',()=>clearTimeout(timer));
  button.setAttribute('aria-pressed','true');message.textContent='Preparing sound… Tap to stop.';
  try{
   context=new AudioContext();
   await context.resume();
   const r=await window.fetch('/api/voice/sample',{method:'POST',mode:'same-origin',credentials:'same-origin',
    redirect:'error',cache:'no-store',signal:stop.signal});
   if(!r.ok)throw Error();
   const audio=await context.decodeAudioData(await r.arrayBuffer());
   if(stop.signal.aborted)return;
   const source=context.createBufferSource();
   source.buffer=audio;source.connect(context.destination);source.onended=()=>finish();
   message.textContent='Playing the built-in Mac voice here. Tap to stop.';source.start()
  }catch{finish(true)}
 }
}
