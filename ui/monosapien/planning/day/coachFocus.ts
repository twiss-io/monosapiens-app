type Mode='idle'|'running'|'paused'|'ended';
const clock=(seconds:number)=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
const duration=(s:number)=>[s>=60?Math.floor(s/60)+' min':'',s%60||!s?s%60+' sec':''].filter(Boolean).join(' ');

type Activity={ready:()=>boolean,start:(seconds:number)=>void,stop:()=>void,dispose:()=>void};
// Tab visibility stays in this draft. Optional Windows app timing runs
// independently and only after opt-in and an explicit timer gesture.
export function mountFocus(root:HTMLElement,minutes:number,onReview:(note:string)=>void,
 connect?:(host:HTMLElement,notify:()=>void)=>Activity):()=>void{
 const length=Number.isInteger(minutes)&&minutes>0&&minutes<=120?minutes:25;
 const target=length*60_000;
 root.innerHTML='<details class="sc-focus">'+
  '<summary><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">'+
  '<circle cx="12" cy="14" r="8.5"/><path d="M10 2h4m-2 0v3m6 2 2-2m-8 9 3-4"/></svg>'+
  'Focus timer<span class="sc-focusSummary"></span><i aria-hidden="true"></i></summary>'+
  '<div class="sc-focusPanel">'+
   '<div class="sc-focusTop"><span class="sc-focusClock" role="timer"></span><span class="sc-focusStatus" role="status"></span></div>'+
   '<div class="sc-focusTrack" aria-hidden="true"><i></i><i></i></div>'+
   '<div class="sc-focusStats"><div>Tab visible<b></b></div><div>Tab hidden<b></b></div></div>'+
   '<p class="sc-focusHint"></p>'+
  '<div class="sc-focusConsent"></div>'+
  '<div class="sc-focusActions"><button class="sc-focusPrimary" type="button"></button>'+
   '<button class="sc-focusEnd" type="button" hidden></button></div>'+
  '</div></details>';
 const get=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
 const panel=get<HTMLDetailsElement>('.sc-focus'),summary=get('.sc-focusSummary'),timer=get('.sc-focusClock');
 const status=get('.sc-focusStatus'),hint=get('.sc-focusHint');
 const primary=get<HTMLButtonElement>('.sc-focusPrimary'),end=get<HTMLButtonElement>('.sc-focusEnd');
 const values=panel.querySelectorAll('b'),bars=panel.querySelectorAll<HTMLElement>('.sc-focusTrack i');
 let mode:Mode='idle',disposed=false,handle:number|undefined,last=0,hidden=false;
 let elapsed=0,away=0;
 let activity:Activity|undefined;
 function report(){
  const seconds=Math.floor(elapsed/1000);
  const hiddenSeconds=Math.min(seconds,Math.round(away/1000));
  return {seconds,visible:seconds-hiddenSeconds,hiddenSeconds}
 }
 function renderTime(){
  const {seconds,visible,hiddenSeconds}=report(),ended=mode==='ended';
  const readout=clock(ended?seconds:target/1000-seconds);
  summary.textContent=mode==='idle'?length+' min':ended?'Ended':mode==='paused'?'Paused':readout;
  timer.textContent=readout;
  timer.setAttribute('aria-label',(ended?'Elapsed ':'Remaining ')+duration(ended?seconds:target/1000-seconds));
  values[0].textContent=clock(visible);
  values[1].textContent=clock(hiddenSeconds);
  bars[0].style.width=((elapsed-away)*100/target)+'%';
  bars[1].style.width=(away*100/target)+'%'
 }
 function render(){
  const idle=mode==='idle',running=mode==='running',ended=mode==='ended';
  panel.toggleAttribute('data-session',!idle);
  status.textContent=idle?'Ready':running?'Remaining':ended?'Elapsed':'Paused';
  const withApp=activity?.ready()&&target-elapsed>=60_000;
  primary.textContent=running?'Pause':ended?'Review':(idle?'Start timer':'Resume')+(withApp?' + app timing':'');
  end.hidden=idle;
  end.textContent=ended?'Discard':'End';
  hint.textContent=idle?'Counts time this tab is visible or hidden. No screen content is read.':
   ended?'Review or discard your timer note. App timing is managed separately.':
   'Pauses don’t count. Leaving the coach clears this timer.';
  renderTime()
 }
 function stop(){
  window.clearTimeout(handle);handle=undefined;
  document.removeEventListener('visibilitychange',tick);
  activity?.stop()
 }
 function finish(){
  stop();mode='ended';render()
 }
 // Reconcile with the monotonic clock on every transition. Do not schedule
 // callbacks in a hidden tab. On return, credit at most the remaining time.
 function tick(){
  if(disposed||mode!=='running')return;
  if(!panel.isConnected){dispose();return}
  window.clearTimeout(handle);handle=undefined;
  const now=performance.now(),delta=Math.max(0,Math.min(target-elapsed,now-last));
  elapsed+=delta;
  if(hidden)away+=delta;
  last=now;hidden=document.hidden;
  if(elapsed>=target){finish();return}
  if(!hidden){
   renderTime();
   handle=window.setTimeout(tick,Math.ceil(1000-elapsed%1000))
  }
 }
 function pause(){
  if(disposed||mode!=='running')return;
  tick();if(elapsed>=target||disposed)return;
  stop();mode='paused';render()
 }
 panel.ontoggle=()=>{
  if(!panel.open){pause();return}
  if(connect&&!activity)activity=connect(get('.sc-focusConsent'),render)
 };
 window.addEventListener('pagehide',pause);
 primary.onclick=()=>{
  if(disposed)return;
  if(mode==='ended'){
   const {seconds,visible,hiddenSeconds}=report();
   const note=seconds?'Focus session of '+duration(seconds)+'. Tab visible for '+duration(visible)+', hidden for '+duration(hiddenSeconds)+'.':
    'A focus session of less than a second.';
   onReview(note);return
  }
  if(mode==='running'){pause();return}
  mode='running';last=performance.now();hidden=document.hidden;
  activity?.start((target-elapsed)/1000);
  document.addEventListener('visibilitychange',tick);
  render();tick()
 };
 end.onclick=()=>{
  if(disposed||mode==='idle')return;
  if(mode==='ended'){
   elapsed=away=0;mode='idle';render()
  }else{
   tick();finish()
  }
  primary.focus({preventScroll:true})
 };
 function dispose(){
  if(disposed)return;
  disposed=true;window.removeEventListener('pagehide',pause);
  panel.ontoggle=null;activity?.dispose();activity=undefined;stop();
  primary.onclick=end.onclick=null;panel.remove()
 }
 render();return dispose
}
