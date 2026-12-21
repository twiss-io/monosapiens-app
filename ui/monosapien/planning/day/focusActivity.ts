import type {CoachApi} from './seasonPlan';
import {aggregateRecommendation} from './focusPatterns';
import type {FocusObservation,FocusRecommendation} from './focusPatterns';

const endpoint='/api/native/focus-activity';
type Context={api:CoachApi,local:()=>boolean,today:()=>string};
type Status={enabled:boolean,active:boolean,sessionId:string,picking:number,remaining:number,records:FocusObservation[],message?:string};
function status(value:any):Status{
 if(!value||value.ok===false||typeof value.enabled!=='boolean'||typeof value.active!=='boolean'||
    !Array.isArray(value.records)||(value.active&&!value.sessionId))throw Error('No activity status');
 return value
}

// The caller checks that this is the local Windows session before reading.
export async function recommendedFocus(api:CoachApi,today:string):Promise<FocusRecommendation|null>{
 try{
  const data=status(await api(endpoint));
  if(!data.enabled)return null;
  const result=aggregateRecommendation(data.records,today);
  return result.window||result.minutes?result:null
 }catch{return null}
}

// The onboarding control has no start callback. Enabling it never reads
// the foreground app. A separate timer gesture starts each session.
export function mountFocusOptIn(root:HTMLElement,ctx:Context):()=>void{
 return mountFocusActivity(root,ctx).dispose
}
export function mountFocusActivity(root:HTMLElement,{api,local,today}:Context,clock?:()=>string,notify?:()=>void){
 const noop=()=>{};
 if(!local())return {ready:()=>false,start:noop,stop:noop,dispose:noop};
 const wrap=document.createElement('div');
 wrap.className='scActivity';
 wrap.innerHTML='<div class="scActivityTitle"><strong>App timing</strong><span></span></div>'+
  '<p class="scActivityInfo">During a focus timer, Windows checks which app is in front every 5 seconds. You have 8 seconds to switch to your work app.</p>'+
  '<p class="scActivityInfo">This PC keeps session times, time in that app, time away and switch counts for 28 days. No screenshots are taken. App names and titles aren’t stored.</p>'+
  '<p class="scActivityState" role="status"></p><p class="scActivityInsight"></p>'+
  '<div class="scActivityButtons"><button type="button" data-focus="consent"></button>'+
  '<button type="button" data-focus="stop" hidden>Stop app timing</button></div>';
 root.append(wrap);
 const get=(s:string)=>wrap.querySelector<HTMLElement>(s)!;
 const label=get('.scActivityTitle span'),message=get('.scActivityState'),insight=get('.scActivityInsight');
 const toggle=wrap.querySelector<HTMLButtonElement>('[data-focus=consent]')!;
 const halt=wrap.querySelector<HTMLButtonElement>('[data-focus=stop]')!;
 const alive=()=>!disposed&&wrap.isConnected&&local();
 let data:Status|undefined,disposed=false,generation=0,busy=false,watch=0,owner='',error='',stoppingId='';
 const ready=()=>alive()&&!!clock&&!!data?.enabled&&!busy&&!owner&&!data.active;
 function render(){
  if(!alive())return;
  const enabled=data?.enabled,active=data?.active;
  wrap.dataset.enabled=String(!!enabled);
  label.textContent=active?'Running':enabled?'On':data?'Off':'This PC';
  toggle.textContent=enabled?'Turn off & erase':data?'Enable on this PC':'Retry';
  toggle.disabled=busy;
  halt.hidden=!owner;halt.disabled=busy&&!owner;
  message.textContent=error||(busy?'Checking this PC…':data?.message?data.message:active?
   !owner?'Another timer is using app timing on this PC.':
   data!.picking>0?'Switch to your work app now.':'Timing this app session. Switching apps or being idle for a minute counts as time away.':
   enabled?'Starts only when you start or resume a focus timer.':'Optional. Use these totals to suggest times for future sessions.');
  insight.textContent='';
  if(enabled&&data?.records.length){
   const last=data.records.at(-1)!;
   const seconds=(v:number)=>Math.round(v*60);
   const time=(v:number)=>seconds(v)<60?seconds(v)+' sec':Math.round(v)+' min';
   insight.textContent='Last session · '+time(last.active)+' in app, '+time(last.away)+' away, '+last.switches+
    (last.switches===1?' switch. ':' switches. ')+aggregateRecommendation(data.records,today()).description
  }
  notify?.()
 }
 // Each command invalidates earlier replies. The session ID is allocated
 // before the POST so closing the timer during start can still stop it.
 async function request(payload?:{action:string,[key:string]:unknown}){
  const turn=++generation;
  window.clearTimeout(watch);
  const stopping=payload?.action==='stop';
  if(!alive()&&!stopping)return;
  busy=true;error='';render();
  try{
   const reply=status(await (payload?api(endpoint,'POST',payload):api(endpoint)));
   if(turn!==generation||!alive())return;
   data=reply;
   if(owner&&(!reply.active||reply.sessionId!==owner))owner='';
   if(payload?.action==='start'&&!owner)error='App timing didn’t start. Your focus timer is still running.';
   if(payload?.action==='disable'&&(reply.enabled||reply.active||reply.records.length))error='I couldn’t verify that app timing was turned off and cleared.';
   if(owner&&reply.active){
    if(stopping)error='Windows is still timing this session. Try stopping again.';
    else watch=window.setTimeout(()=>void request(),1000*Math.max(1,reply.picking||reply.remaining||1)+150)
   }
  }catch{
   if(turn!==generation||!alive())return;
   if(payload?.action==='start'&&owner){
    // A lost response may follow a successful start.
    const sessionId=owner;
    await request({action:'stop',sessionId});
    if(!owner&&alive()){error='App timing couldn’t start. Your timer still works.';render()}
    return
   }
   error=owner?'I couldn’t confirm whether app timing stopped. Try stopping again.':
    payload?'That change wasn’t confirmed. Check the connection and try again.':'App timing is unavailable on this PC.'
  }finally{
   if(turn===generation&&alive()){busy=false;render()}
  }
 }
 function start(seconds:number){
  if(!ready()||!clock)return;
  // The native endpoint accepts whole minutes. Never extend a resumed
  // observation beyond the visible timer's remaining duration.
  const minutes=Math.floor(seconds/60);
  if(minutes<1){error='Less than a minute remains. Only the timer will run.';render();return}
  owner=crypto.randomUUID();
  void request({action:'start',consent:true,sessionId:owner,day:today(),time:clock(),minutes})
 }
 function stop(){
  if(!owner||stoppingId===owner)return;
  const sessionId=stoppingId=owner;
  void request({action:'stop',sessionId}).finally(()=>{if(stoppingId===sessionId)stoppingId=''})
 }
 toggle.onclick=()=>{
  if(!alive()||busy)return;
  if(!data){void request();return}
  if(data.enabled&&!window.confirm('Stop app timing on this PC and erase all saved app timing records? Your tasks and notes will stay.'))return;
  void request({action:data.enabled?'disable':'enable'})
 };
 halt.onclick=stop;
 function dispose(){
  if(disposed)return;
  disposed=true;generation++;window.clearTimeout(watch);
  stop();wrap.remove()
 }
 void request();
 return {ready,start,stop,dispose}
}
