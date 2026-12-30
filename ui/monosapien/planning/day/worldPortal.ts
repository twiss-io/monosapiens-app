import * as T from 'three';
import {icon,mark,names} from './craft';
import {buildStudio} from './studios';
import {buildRetreat} from './retreats';
import {buildPrivateRoom} from './privateRooms';
import {worldGuide} from './worldGuide';
import {sanctuary} from './sanctuary';
import style from './worldPortal.css?inline';

export const rooms=['Sanctuary','Portrait gallery','Wellness observatory','Planning studio','Private salon','Library','Executive study','Creative studio','Boardroom','Wealth office','Travel lounge','Archive'];
const tools=['Reflect','My identity','Check in','Day planner','Your circle','My collection','Career plan','My ideas','Projects','My finances','Travel plans','My letters'];
export function installRooms(){
 if(document.getElementById('worldStyle'))return;
 const tag=document.createElement('style');tag.id='worldStyle';tag.textContent=style;document.head.append(tag)
}
type Action='primary'|'secondary'|'talk';
type RoomData={title:string;subtitle:string;lines:string[]};
function interior(host:HTMLElement,n:number,data:RoomData,doAction:(a:Action)=>void,back:()=>void){
 host.className='msInterior';
 host.innerHTML='<canvas class="msLens" tabindex="0" aria-label="Drag to look around. Arrow keys to turn, W and S to move."></canvas>'+
  '<header><button aria-label="Back to '+names[n]+'">'+icon('left',16)+names[n]+'</button><span>'+rooms[n]+'</span><button aria-label="Talk it through">'+icon('chat',16)+'Talk</button></header>'+
  '<footer><div class="msHint">Drag to look around · Select an object</div><button class="msRead">My briefing</button><button class="msTool">'+tools[n]+icon('next',16)+'</button></footer>';
 const canvas=host.querySelector('canvas')!,hint=host.querySelector<HTMLElement>('.msHint')!;
 const buttons=host.querySelectorAll('button');
 buttons[0].onclick=back;buttons[1].onclick=()=>doAction('talk');buttons[2].onclick=()=>doAction('primary');buttons[3].onclick=()=>doAction('secondary');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.045,48);
 const targets=new Map<T.Object3D,Action>(),bin=new Set<{dispose:()=>void}>();
 let disposed=false,renderer:T.WebGLRenderer|undefined,frame=0,watch:ResizeObserver|undefined;
 function cleanup(){
  if(disposed)return;
  disposed=true;watch?.disconnect();cancelAnimationFrame(frame);
  scene.traverse(o=>{if(o instanceof T.Mesh){bin.add(o.geometry);for(const m of [o.material].flat())bin.add(m)}});
  bin.forEach(o=>o.dispose());bin.clear();scene.clear();targets.clear();
  renderer?.dispose();renderer?.forceContextLoss()
 }
 function fallback(){
  if(disposed)return;
  cleanup();canvas.remove();
  hint.textContent='3D is unavailable. Your briefing and tools are still here.';
  host.style.background='radial-gradient(ellipse at 50% 120%,#75644d,#121314 75%)';
  buttons[2].focus({preventScroll:true})
 }
 try{
  renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));
  scene.background=new T.Color(0x948677);
  const sun=new T.DirectionalLight(0xffecd3,2);sun.position.set(-3,6,4);
  scene.add(sun,new T.HemisphereLight(0xfff7ee,0xb3a28e,1.8));
  const build=n===3||n===8?buildStudio:[2,4,10,11].includes(n)?buildRetreat:buildPrivateRoom;
  build(scene,n,(o,a)=>targets.set(o,a),v=>{bin.add(v);return v},data);
  let yaw=0,pitch=-.027,zoom=1,z=3.6,x=0;
  const ray=new T.Raycaster();
  const limit=(v:number,max:number)=>Math.min(max,Math.max(-max,v));
  function invalidate(){
   if(frame||disposed)return;
   frame=requestAnimationFrame(()=>{
    frame=0;if(disposed)return;
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    const aspect=w/h;
    renderer!.setSize(w,h,false);camera.aspect=aspect;camera.fov=aspect<.78?79:60;camera.zoom=zoom;
    camera.position.set(x,1.55,z);camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateProjectionMatrix();
    renderer!.render(scene,camera)
   })
  }
  function hit(e:PointerEvent){
   const r=canvas.getBoundingClientRect();
   ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),camera);
   for(const h of ray.intersectObjects(Array.from(targets.keys()),true)){
    let o:T.Object3D|null=h.object;
    while(o){const a=targets.get(o);if(a)return a;o=o.parent}
   }
  }
  let drag:{id:number;x:number;y:number;yaw:number;pitch:number;moved:boolean}|undefined;
  canvas.onpointerdown=e=>{
   if(drag||e.button!==0)return;
   canvas.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false}
  };
  canvas.onpointermove=e=>{
   if(!drag){if(e.pointerType==='mouse')canvas.style.cursor=hit(e)?'pointer':'grab';return}
   if(drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<5)return;
   drag.moved=true;canvas.style.cursor='grabbing';
   yaw=drag.yaw+dx*3.6/Math.max(320,canvas.clientWidth);pitch=limit(drag.pitch+dy*1.9/canvas.clientHeight,.75);
   invalidate()
  };
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=undefined};
  canvas.onpointerup=e=>{
   if(drag?.id!==e.pointerId)return;
   const moved=drag.moved;drag=undefined;canvas.style.cursor='grab';
   if(!moved){const a=hit(e);if(a)doAction(a)}
  };
  canvas.onwheel=e=>{e.preventDefault();zoom=Math.min(1.9,Math.max(.8,zoom-e.deltaY*.001));invalidate()};
  canvas.onkeydown=e=>{
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   switch(e.key.toLowerCase()){
    case 'arrowleft':yaw+=.28;break;
    case 'arrowright':yaw-=.28;break;
    case 'arrowup':pitch=limit(pitch+.16,.75);break;
    case 'arrowdown':pitch=limit(pitch-.16,.75);break;
    case 'w':case 's':{
     const d=e.key.toLowerCase()==='w'?.35:-.35;
     x=limit(x-Math.sin(yaw)*d,2.8);z=Math.min(4.15,Math.max(1.7,z-Math.cos(yaw)*d));break
    }
    case 'home':yaw=x=0;pitch=-.027;zoom=1;z=3.6;break;
    case 'enter':doAction('primary');break;
    default:return
   }
   e.preventDefault();e.stopPropagation();invalidate()
  };
  canvas.addEventListener('webglcontextlost',fallback,{once:true});
  watch=new ResizeObserver(invalidate);watch.observe(host);invalidate();canvas.focus({preventScroll:true})
 }catch{fallback()}
 return cleanup
}

function facts(n:number,snap:any,local:any):RoomData{
 const info=worldGuide(snap,n);
 const compact=(s:unknown)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,100);
 const eligible=(v:any)=>v&&!v.hidden&&!v.private&&!v.unconfirmed&&!v.deleted&&v.visibility!=='private';
 const rows=(a:any)=>Array.isArray(a)?a.filter(eligible):[];
 const lines:string[]=[];
 if(typeof local.goal==='string'&&!/https?:|\S+@\S+|[<>]|\b(?:private|password|secret|passcode)\b/i.test(local.goal))lines.push(compact(local.goal));
 if(n===3)for(const event of rows(snap.events).filter(v=>!v.done&&!v.cancelled).slice(0,3)){
  const title=compact(event.title||event.summary);
  if(title)lines.push((event.all_day?'All day':snap.timeFor(event))+'  '+title)
 }
 if(n===8)for(const project of rows(local.projects).slice(0,3))lines.push(compact(project.title||project.name));
 if(n===4)for(const person of rows(snap.people).slice(0,32)){
  try{
   const link=JSON.parse(person.connection||'{}');
   if(link.archived)continue;
   lines.push(compact(person.name)+(person.circle?' · '+compact(person.circle):''))
  }catch{continue}
  if(lines.length>=3)break
 }
 for(const row of [...rows(local.notes).slice(0,3),...rows(local.entries).slice(0,3)])lines.push(compact(row.title||row.name));
 const heading=info.headline.replace(/…$/,'').replace(/[.?!]$/,'').toLowerCase();
 const items=[...new Set(lines.filter(v=>v&&!v.toLowerCase().startsWith(heading)))].slice(0,3);
 return {title:rooms[n],subtitle:info.headline.length<=38?info.headline:'Your focus',lines:info.headline.length>38?[info.headline,...items].slice(0,3):items.length?items:[info.line]}
}

// A room belongs to the mounted dashboard. No alternate picker or global 3D state.
export function attachRoom(sheet:HTMLElement,n:number,ctx:any,local:any){
 const rail=sheet.querySelector<HTMLElement>('.psRail');
 if(!rail||n===5||rail.querySelector('.psVisit'))return;
 installRooms();
 const enter=document.createElement('button');enter.type='button';enter.className='psVisit';
 enter.innerHTML=mark+'View in 3D';enter.setAttribute('aria-label','View in 3D · '+rooms[n]);
 rail.append(enter);
 enter.onclick=()=>{
  if(!sheet.isConnected||document.querySelector('dialog[open]'))return;
  ctx.speech.stop();
  const snap=ctx.roomSnapshot(),info=worldGuide(snap,n),data=facts(n,snap,local);
  const modal=document.createElement('dialog'),stage=document.createElement('section'),panel=document.createElement('dialog');
  modal.className='msWorld stOverlay';modal.dataset.pillar=String(n);modal.setAttribute('aria-label',rooms[n]);
  stage.style.cssText='width:100%;height:100%;position:relative';
  panel.className='worldCard stOverlay';panel.setAttribute('aria-labelledby','realmTitle');
  modal.append(stage,panel);document.body.append(modal);modal.showModal();
  let cleanup:(()=>void)|undefined,closed=false;
  const watch=new MutationObserver(()=>{if(!sheet.isConnected||sheet.closest('[hidden]'))back()});
  watch.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  function back(){
   if(closed)return;closed=true;watch.disconnect();ctx.speech.stop();cleanup?.();
   panel.close();modal.close();modal.remove();if(sheet.isConnected)enter.focus({preventScroll:true})
  }
  function focusTool(){
   back();
   const target=sheet.querySelector<HTMLElement>(n===4?'.peopleRoom':n===3?'.timePlanner':'.paTool');
   if(!target)return;
   sheet.querySelector('.psLayouts')?.dispatchEvent(new Event('growth-close'));
   target.style.scrollMarginTop='84px';target.scrollIntoView({block:'start'});target.tabIndex=-1;target.focus({preventScroll:true})
  }
  function act(a:Action){
   if(a==='secondary'){focusTool();return}
   if(a==='talk'){back();ctx.compose(info.secondary);return}
   if(panel.open)return;
   panel.innerHTML='<div class="wTop"><span>'+names[n]+' · '+rooms[n]+'</span><button class="worldClose" aria-label="Close details">'+icon('close',18)+'</button></div>'+
    '<h2 id="realmTitle"></h2><ul class="msFacts"></ul><div class="wBy">'+mark+'<span></span><button class="wListen" aria-label="Read the question aloud">'+icon('sound',18)+'</button></div>'+
    '<p class="worldLine"></p><button class="worldEnter">'+tools[n]+icon('next',17)+'</button><button class="worldChat">Talk it through</button>';
   const q=(s:string)=>panel.querySelector<HTMLElement>(s)!;
   q('h2').textContent=info.headline;q('.wBy span').textContent=snap.life?.assistantName||'Monosapiens';q('.worldLine').textContent=info.line;
   for(const t of data.lines)if(t!==info.line&&t!==info.headline){const line=document.createElement('li');line.textContent=t;q('ul').append(line)}
   q('.worldClose').onclick=dismiss;q('.wListen').onclick=()=>void ctx.speech.read(q('.wListen'),info.line);
   q('.worldEnter').onclick=focusTool;q('.worldChat').onclick=()=>act('talk');
   panel.showModal()
  }
  function dismiss(){ctx.speech.stop();panel.close()}
  panel.oncancel=e=>{e.preventDefault();e.stopPropagation();dismiss()};
  modal.oncancel=e=>{e.preventDefault();back()};
  cleanup=n===0?sanctuary(stage,{back,reflect:focusTool,journal:()=>{back();ctx.handle('rec-journal')},talk:()=>act('talk')}):interior(stage,n,data,act,back)
 }
}
