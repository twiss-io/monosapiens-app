import * as T from 'three'
import { plantOlive } from './olive.js'
import {mindOverview} from './mindOverview.js'
import { hangSilk } from './silk.js'
import { addExhibits } from './exhibits.js'
import { pillars, architecture } from './architecture.js'
import { optics, illumination } from './optics.js'
import { time, reflectingFloor, ripple, courtRipple } from './surfaces.js'
import { sanctuary } from './sanctuary.js'
import { zenBook } from './zen-book.js'
import { createLane, embedded, connectHost } from './lane.js'
import {catalog,names} from './roomData.js'
import {makeCareer} from './career.js'
import {makeWork} from './work.js'
import {makeRealm} from './estate.js'
import {arrivalPose,directoryPose} from './arrival.js'
import { FAITH, faithPoint, faithLocal, move, nearest, route, overPool, poolDepth,roomDestination } from './navigation.js'
const $=id=>document.getElementById(id)
const {sin,cos,PI,hypot,atan2,min,max,abs,exp}=Math
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const difference=(a,b)=>atan2(sin(a-b),cos(a-b))
const canvas=$('space')
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)')
const reduced=motionPreference.matches
$('seal').innerHTML=Array.from({length:12},(_,i)=>'<ellipse rx="13" ry="20" transform="rotate('+i*15+')"/>').join('')
const loadingMark=$('seal').cloneNode(true)
loadingMark.removeAttribute('id')
loadingMark.setAttribute('aria-hidden','true')
$('loading').prepend(loadingMark)
async function main(){
 const host=connectHost()
 await Promise.all([document.fonts.load('300 16px Fraunces'),document.fonts.load('14px Inter')])
 const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:false})
 const context=renderer.getContext(),info=context.getExtension('WEBGL_debug_renderer_info')
 const low=matchMedia('(pointer:coarse)').matches||/swiftshader|llvmpipe/i.test(info&&context.getParameter(info.UNMASKED_RENDERER_WEBGL))
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(64,1,.037,90)
 camera.rotation.order='YXZ'
 let baseFov=60,sectional=false,fly=null,arrival=null,interrupted=false
 let stageW,stageH,directory=null
 const newSize=()=>{
   // The unobstructed part of the room is still the viewfinder. Extend the
   // projection under the glass without moving the objects or their hit areas.
   const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight)
   const docked=!directory&&document.body.matches('.dashboard:not(.spatial)')
   const panel=docked?$('compass')?.getBoundingClientRect():null
   const below=panel&&panel.width>w*.78
   stageW=panel&&!below?Math.max(1,Math.round(panel.left)):w
   stageH=below?Math.max(1,Math.round(panel.top)):h
   const aspect=stageW/stageH
   baseFov=camera.fov=docked?clamp(54+35*(1.4-aspect),52,86):clamp(61+24*(1.58-aspect),57,81)
   camera.setViewOffset(stageW,stageH,0,0,w,h)
 }
 newSize()
 renderer.toneMapping=T.NeutralToneMapping
 const loader=new T.TextureLoader()
 const [valley,...marks]=await Promise.all([$('valley').content.textContent,...JSON.parse($('marks').content.textContent)].map(src=>loader.loadAsync(src)))
 valley.colorSpace=T.SRGBColorSpace
 const light=illumination(scene,renderer,low)
 const floor=reflectingFloor(scene,low)
 const doors=architecture(scene,marks)
 const concept=document.documentElement.hasAttribute('data-concept')
 const olive=plantOlive(scene)
 const overview=concept?mindOverview({go:jump,ask:()=>lane?.chat(),emit:()=>emit()}):null
 hangSilk(scene)
 const wall=addExhibits(scene),art=wall.pages
 const render=optics(renderer,camera,scene,low)
 const garden=sanctuary(scene,valley)
 const book=zenBook(garden.room)
 // Direct room requests skip the walk. The paths still connect both rooms.
 const target=location.hash.split('?')[0].replace(/^#business$/,'#work')
 const startInGallery=target==='#learning',startInFaith=target==='#faith'||target==='#meditation'
 // Back up on narrow screens so the dry path and the bridge are both visible.
 const portrait=innerWidth<innerHeight
 const [x0,z0]=portrait?[-7.66,4.8]:[-6.2,5.62]
 const galleryEntrance={x:0,z:-16.05},sanctuaryEntrance=faithPoint(.64,13.69)
 const faithView=()=>[FAITH-(innerWidth<innerHeight?.35:.298),.101]
 const p=startInGallery?{...galleryEntrance}:startInFaith?{...sanctuaryEntrance}:faithPoint(x0,-z0)
 let [yaw,pitch]=startInGallery?[0,.036]:startInFaith?faithView():[FAITH+(portrait?.52:.438),portrait?-.081:.018]
 let pan=null,auto=null,steps=0,held=new Set(),targetAngle=null
 let active=true,dirty=true,details=false,moving=false,previous=0,drawn=-1,idle=0,lane
 const joystick={x:0,y:0}
 const ray=new T.Raycaster()
 const cue='<span class="keys">Drag to turn &nbsp; · &nbsp; Click to walk or select a door</span><span class="swipe">Swipe to turn · Tap to walk</span>'
 canvas.setAttribute('aria-label','Memory Lane. Drag to turn. Select a door or click the path to walk.')
 let bloomReason='',extra=null,firstLook=!target||target==='#lane'
 function courtHint(){
   if(firstLook)$('hint').textContent='I can guide you through all 12 rooms. Choose Guided tour or pick a door.'
   else if(bloomReason)$('hint').textContent=bloomReason
   else $('hint').innerHTML=cue
 }
 const inHall=()=>!extra&&p.z< -11.7
 const local=()=>faithLocal(p.x,p.z)
 const inFaith=()=>!extra&&local().d>=11.65
 const passage=()=>local().d>9.42||p.z< -9.42
 let seated=false,sit=0,looking=false,requesting=false,relative=false
 let lastInput=-100,lastMouseX=null,lastMouseY=null
 const feedLook=(dx,dy)=>{
   if(!dx&&!dy)return
   if(!Number.isFinite(dx+dy)||abs(dx)>innerWidth||abs(dy)>innerHeight)return
   if(auto||targetAngle)interrupt()
   const sensitivity=.00252
   yaw+=dx*sensitivity;pitch=clamp(pitch-dy*sensitivity,-1.47,1.47)
   lastInput=performance.now();emit()
 }
 function setLook(on,fallback=false){
   requesting=false;looking=on;relative=fallback
   lastMouseX=lastMouseY=null;pan=null
   document.body.classList.toggle('looking',on)
   $('space').setAttribute('aria-label',on?'Mouse look active. Press Escape to release.':'Memory Lane. Drag to turn. Select a door or click the path to walk.')
   if(!on)clear()
   hud();emit()
 }
 function release(){
   if(document.pointerLockElement===canvas)document.exitPointerLock()
   if(looking||requesting)setLook(false)
 }
 function capture(){
   if(sectional){view(false);return}
   if(document.body.classList.contains('hasWindows'))lane?.touch('workspace')
   if(looking||requesting||details)return
   lane?.hideGuide()
   if(!canvas.requestPointerLock){setLook(true,true);return}
   requesting=true
   try{
     const pending=canvas.requestPointerLock()
     pending?.catch(()=>{if(requesting)setLook(true,true)})
   }catch{setLook(true,true)}
 }
 document.addEventListener('pointerlockerror',()=>{if(requesting)setLook(true,true)})
 document.addEventListener('pointerlockchange',()=>{
   if(document.pointerLockElement===canvas){
     if(requesting&&!details)setLook(true)
     else if(!looking)document.exitPointerLock()
   }else if(looking||requesting)setLook(false)
 })
 document.addEventListener('mousemove',e=>{
   if(!looking)return
   let dx=e.movementX,dy=e.movementY
   if(relative){
     dx=lastMouseX==null?0:e.clientX-lastMouseX
     dy=lastMouseY==null?0:e.clientY-lastMouseY
     lastMouseX=e.clientX;lastMouseY=e.clientY
   }
   feedLook(dx,dy)
 })
 function useCentre(){
   if(auto){interrupt();return}
   pointAt({clientX:stageW*.5,clientY:stageH*.5})
 }
 const lookAt=(x,z,y=1.63)=>[atan2(x-p.x,p.z-z),atan2(y-1.63-(extra?.floor?.(p.x,p.z)||0),hypot(x-p.x,z-p.z))]
 const emit=()=>{dirty=true;idle=performance.now()}
 const clear=()=>{held.clear();pan=null;joystick.x=joystick.y=0;$('thumb').style.transform=''}
 function dismiss(){
   details=false;$('note').hidden=true;document.body.classList.remove('details')
   emit()
 }
 function hud(){
   if(extra){
     const {name,action}=catalog[extra.key]
     $('where').textContent=name
     $('caption').textContent='Memory Lane'
     $('walk').querySelector('svg').style.display=''
     $('turn').hidden=$('faith').hidden=false
     $('faith').querySelector('span').textContent=action
     $('dawn').src=marks[names.indexOf(name)].image.src
     const hints={health:'Reformer · Training     /     Bench · Recovery',lifestyle:'Choose the bike, a snack or the globe',people:'Open the album to revisit a connection',work:'Select a pin to explore a location',career:sectional?'Select a milestone or enter the gallery':'Walk up the stairs to your next chapter',legacy:'Select the album to open a family memory',time:'Select the clock to see your plans'}
     if(concept)Object.assign(hints,{
       identity:'Choose the jacket for a new value, or the mirror to revisit one',
       people:'Select a place card for a connection, or the table for everyone',
       brand:'Select the microphone to capture an idea',
       finance:'Select the globe for your goals, or the desk to begin',
       lifestyle:'Choose the bike, movie screen or fruit bowl',
       legacy:'Open a hanging frame or write a story at the round table'
     })
     const mic=extra.key==='career'||extra.key==='work'?'V to speak   ·   ':''
     $('hint').textContent=looking?'W A S D to walk   ·   E to interact   ·   '+mic+'Esc for controls':cos(yaw)<-.68?'Select the door to return':hints[extra.key]||'Select a frame or the desk to explore'
     document.body.classList.remove('resting')
     lane?.room(extra.key,false)
     return
   }
   const inside=inFaith(), reading=inHall()
   $('where').textContent=inside?'Faith':reading?'Learning':passage()?'Passage':'Memory Lane'
   const goal=seated?'Stand up':inside||reading?'All rooms':'Walk to Faith'
   $('caption').textContent=auto?'Stop here':goal
   $('turn').hidden=!!auto||seated
   $('walk').querySelector('svg').style.display=auto||seated?'none':''
   $('faith').hidden=!!auto
   $('faith').querySelector('span').textContent=seated?'Reflect':inside?'Sit by the water':reading?'Add learning':'Learning'
   $('dawn').src=marks[inside?0:5].image.src
   document.body.classList.toggle('resting',seated)
   lane?.room(inside?'faith':reading?'learning':'lane',!!auto)
   if(looking)$('hint').textContent=auto?'Click to stop   ·   Esc for controls':'W A S D to walk   ·   E to interact   ·   T to chat   ·   Esc for controls'
   else if(auto)$('hint').textContent=auto.message
   else if(inside)$('hint').textContent=cos(yaw-FAITH)<-.5?'Select the doorway to return':'Select the journal by the water to revisit a day.'
   else if(reading)$('hint').textContent=cos(yaw)<-.48?'Select the doorway to return':'Choose a frame to keep a book, a skill or a certificate.'
   else courtHint()
 }
 function interrupt(){
   stopArrival()
   auto=null;targetAngle=null;seated=false;dismiss();hud();emit()
 }
 function arrive(key,done){
   interrupted=false
   const duration=key==='lane'?3250:key==='learning'||key==='faith'?1350:key==='return'?680:920
   if(!reduced||done)arrival={key,done,duration:reduced?0:duration}
   emit()
 }
 function stopArrival(){
   if(!arrival)return
   interrupted=true
   // Keep the live heading and ground position on handover. The short
   // in-room moves begin beyond the walkable area, so land those at entry.
   if(arrival.key==='lane'&&arrival.pose){
     const pose=arrival.pose
     p.x=pose.x;p.z=pose.z;yaw=pose.yaw;pitch=pose.pitch
   }
   arrival=null;hud();emit()
 }
 function takeControl(event){
   if(!arrival||event.target.closest?.('#tourControls,#roomTour'))return
   stopArrival()
 }
 for(const event of ['pointerdown','keydown','wheel'])window.addEventListener(event,takeControl,{capture:true,passive:true})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopArrival()})
 function note(tag,title,copy,action,fn){
   release();clear();interrupt();details=true;document.body.classList.add('details')
   $('label').textContent=tag;$('title').textContent=title;$('copy').textContent=copy
   $('next').textContent=action
   $('next').onclick=()=>{dismiss();fn?.()}
   $('note').hidden=false;emit()
 }
 $('close').onclick=dismiss
 $('help').onclick=()=>note('MONOSAPIENS','Explore at your pace','Drag to turn. Click the floor to walk, or choose a door or object to explore. Select All rooms to see the courtyard from above.\n\nOn a touchscreen, swipe to turn and tap to walk or interact.\n\nYou can also walk with W A S D or the arrow keys. Press F for hands-free mouse look and Esc to release the cursor.','Continue')
 $('full').hidden=!document.fullscreenEnabled
 $('full').onclick=async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 document.addEventListener('fullscreenchange',()=>{$('full').title=document.fullscreenElement?'Exit full screen':'Full screen';$('full').setAttribute('aria-label',$('full').title)})
 function walk(end,message,face,onArrive){
   clear();interrupt()
   const path=route(p,end)
   if(!path.length)return
   auto={path,message,face,onArrive};hud()
 }
 function approach(i,done,ritual=false){
   if(extra)jump('learning')
   const a=art[i].userData.angle,wide=innerWidth>760
   const r=wide?clamp(2.48-2.55*max(0,1.39-camera.aspect),.96,2.48):.48
   const point=art[i].getWorldPosition(new T.Vector3())
   const place={x:r*sin(a),z:-17.8-r*cos(a)}
   walk(place,ritual?'Hanging your piece…':'Approaching the frame',()=>{const [h,v]=lookAt(point.x,point.z,1.94);return [h+(wide&&!ritual?.31:0),v]},done)
 }
 function enter(done){
   if(extra){jump('learning');done?.();return}
   release()
   walk(galleryEntrance,'Walking to the Learning gallery',()=>[0,.036],done)
 }
 function goFaith(done){
   if(extra){jump('faith');done?.();return}
   release()
   walk(sanctuaryEntrance,'Walking to the sanctuary',faithView,done)
 }
 function rest(done){
   if(extra)jump('faith')
   walk(faithPoint(.86,17.42),'Walking to the water',()=>[FAITH-.594,.06],()=>{seated=true;hud();emit();done?.()})
 }
 function leave(){
   if(extra){jump('lane');return}
   const garden=inFaith()
   walk(garden?faithPoint(0,8.08):{x:0,z:-8.13},'Returning to the olive tree',()=>[garden?FAITH+PI:PI,.086])
 }
 // One renderer and one active room. Swapping a room never reloads the
 // page or drops a draft or the guide's conversation.
 function view(section,at=-1){
   if(!extra?.entry)return
   if(!extra.section&&section)return
   if(!navFree()) return
   stopArrival()
   const spot=(at>=0?extra.approach?.(at):null)??extra.viewMap?.()
   if(spot){p.x=spot.x;p.z=spot.z;yaw=spot.yaw??yaw;pitch=spot.pitch??pitch}
   fly=reduced?null:{start:performance.now(),position:camera.position.clone(),yaw:-camera.rotation.y,pitch:camera.rotation.x,fov:camera.fov}
   sectional=!!section
   document.body.classList.toggle('sectional',sectional)
   hud();emit()
 }
 function navFree(){
   if($('page').open)return false
   release();clear();targetAngle=null;pan=null;return true
 }
 function jump(key,done){
   if(key==='business')key='work'
   if(key==='lane'&&!extra&&!inFaith()&&!inHall()){stopArrival();done?.();return}
   if(!['lane','learning','faith'].includes(key)&&!Object.hasOwn(catalog,key))return
   arrival=null
   sectional=false;fly=null
   const from=extra?.key
   release();clear();lane?.hideGuide();auto=targetAngle=null;seated=false;sit=0;dismiss()
   if(extra){extra.dispose();extra=null}
   renderer.shadowMap.needsUpdate=true
   if(key==='faith'){
     Object.assign(p,sanctuaryEntrance);[yaw,pitch]=faithView()
   }else if(key==='learning'){
     Object.assign(p,galleryEntrance);yaw=0;pitch=.036
   }else if(key==='lane'){
     if(from){
       const a=pillars.indexOf(catalog[from].name)*PI/6
       p.x=sin(a)*8.05;p.z=-cos(a)*8.05;yaw=a+PI;pitch=.065
     }else{
       Object.assign(p,faithPoint(x0,-z0));yaw=FAITH+(portrait?.52:.438);pitch=portrait?-.081:.018
     }
   }else{
     const {name}=catalog[key],room=new T.Scene()
     room.userData.invalidate=emit;room.environment=scene.environment;room.environmentIntensity=.18
     const factory=key==='career'?makeCareer:key==='work'?makeWork:null
     extra={key,scene:room,...(factory?factory(room,garden,valley):makeRealm(room,name,garden,valley)),elapsed:0}
     const start=extra.entry||{x:0,z:4.2,yaw:['people','health','legacy','time'].includes(key)?-.14:0,pitch:-.043}
     p.x=start.x;p.z=start.z;yaw=start.yaw||0;pitch=start.pitch||0
     sectional=!!extra.section
   }
   document.body.classList.toggle('sectional',sectional)
   document.body.classList.toggle('realm',!!extra)
   if(!reduced)canvas.animate([{opacity:.24},{opacity:1}],{duration:360,easing:'ease-out'})
   hud();arrive(key==='lane'?'return':key,done)
 }
 function openOverview(){
   release();clear();interrupt()
   overview.show()
 }
 function showDirectory(body){
   const page=$('page')
   const here=!extra&&!inFaith()&&!inHall()&&!passage()&&hypot(p.x,p.z)>6.9
   const from=here?{x:p.x,y:camera.position.y,z:p.z,yaw,pitch,fov:baseFov}
     :{x:0,y:2.31,z:8.1,yaw:0,pitch:-.067,fov:61}
   const state=directory={from,duration:reduced||motionPreference.matches?0:1120}
   fly=null
   body.classList.add('courtDirectory')
   for(const tile of body.querySelectorAll('.roomLink')){
     const i=pillars.findIndex(name=>name.toLowerCase()===tile.dataset.room)
     const a=i*PI/6
     tile.style.setProperty('--east',(50+50*sin(a)).toFixed(3)+'%')
     tile.style.setProperty('--south',(50-50*cos(a)).toFixed(3)+'%')
     // A narrow view needs the top and bottom pairs either side of the
     // centre line so all twelve hit areas still fit around the tree.
     const offset=a+PI/12
     tile.style.setProperty('--mobile-x',(50+Math.sign(sin(offset))*(22+28*abs(sin(offset)))).toFixed(3)+'%')
     tile.style.setProperty('--mobile-y',(50-50*cos(offset)).toFixed(3)+'%')
     tile.style.order=i
   }
   document.body.classList.add('courtMode')
   renderer.shadowMap.needsUpdate=true
   newSize();emit()
   // The shared dialog can replace its contents without closing. Restore
   // the old room on either kind of dismissal, including Escape and Back.
   const watch=new MutationObserver(()=>{
     if(page.open&&page.contains(body))return
     watch.disconnect()
     if(state!==directory)return
     directory=null
     document.body.classList.remove('courtMode')
     renderer.shadowMap.needsUpdate=true
     newSize();emit()
     if(state.duration&&here&&!arrival&&!extra&&!inHall()&&!inFaith()){
       fly={start:performance.now(),position:camera.position.clone(),yaw:-camera.rotation.y,pitch:camera.rotation.x,fov:camera.fov}
     }
   })
   watch.observe(page,{attributes:true,attributeFilter:['open'],childList:true})
 }
 function pick(e){
   ray.setFromCamera(new T.Vector2(2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight),camera)
   if(extra){
     const hit=ray.intersectObjects(extra.targets,false)[0]
     if(!hit)return false
     const {action,index}=hit.object.userData
     release()
     if(action==='exit')leave()
     else if(action==='work'||action==='career')jump(action)
     else lane?.touch(action,index)
     return true
   }
   if(inHall()||inFaith())return selectFrame(e)
   const door=ray.intersectObjects(doors,false)[0]
   const tree=ray.intersectObject(olive,true)[0]
   if(tree&&(!door||tree.distance<door.distance)){
     if(overview)openOverview()
     return !!overview
   }
   if(!door||passage())return false
   jump(door.object.name.toLowerCase());return true
 }
 function strideRoom(p,dx,dz){
   if(extra.walk){if(extra.walk(p,dx,dz)===true)leave();return}
   p.x+=dx;p.z+=dz
   const r=hypot(p.x,p.z)
   if(r>5.25){
     if(p.z>5.15&&abs(p.x)<.85){leave();return}
     p.x*=5.25/r;p.z*=5.25/r
   }
   for(const [cx,cz,r] of extra.obstacles){
     const x=p.x-cx,z=p.z-cz,near=hypot(x,z)||.001
     if(near<r){p.x=x*r/near+cx;p.z=z*r/near+cz}
   }
 }
 $('faith').onclick=()=>extra?lane?.touch('add'):seated?lane?.reflect():inFaith()?rest():inHall()?lane?.add():enter()
 $('walk').onclick=()=>auto||seated?interrupt():extra?leave():inHall()||inFaith()?lane.directory():goFaith()
 $('turn').onclick=()=>{interrupt();targetAngle=[yaw+PI,0]}
 function selectFrame(e){
   if(!inHall()&&!inFaith())return false
   ray.setFromCamera(new T.Vector2(2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight),camera)
   if(inFaith()){
     if(!ray.intersectObjects(book.targets,false).length)return false
     release();lane?.journal();return true
   }
   const hit=ray.intersectObjects(art,false)[0]
   if(!hit)return false
   release()
   lane?.select(hit.object.userData.index)
   return true
 }
 function pointAt(e){
   if(extra){
     if(pick(e))return
     if(sectional){view(false);return}
     const dest=roomDestination(ray.ray,extra)
     if(dest&&hypot(dest.x-p.x,dest.z-p.z)>.08){
       clear()
       auto={path:[dest],room:extra,message:'Walking'}
       emit()
     }
     return
   }
   ray.setFromCamera(new T.Vector2(2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight),camera)
   const here=local(), direction=faithLocal(ray.ray.direction.x,ray.ray.direction.z)
   const threshold=(x,d,dx,dd,target)=>{
     if(abs(dd)<.00001)return false
     const t=(target-d)/dd,y=ray.ray.origin.y+ray.ray.direction.y*t
     return t>0&&abs(x+dx*t)<1.66&&y>0&&y<(target<10?5.4:4.88)
   }
   const gate=d=>threshold(here.x,here.d,direction.x,direction.d,d)
   const gallery=d=>threshold(p.x,-p.z,ray.ray.direction.x,-ray.ray.direction.z,d)
   if(inFaith()&&gate(11.65)||inHall()&&gallery(11.65)){leave();return}
   if(!inFaith()&&!inHall()){
     if(ray.intersectObject(olive,true).length){
       if(overview)openOverview()
       else if(!$('collection').hidden)$('collection').click()
       return
     }
     if(here.d<9.5&&gate(9.5)){goFaith();return}
     if(p.z> -9.5&&gallery(9.5)){enter();return}
   }
   if(inFaith()){
     if(selectFrame(e))return
     const base=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.142),new T.Vector3())
     if(!base)return
     const q=faithLocal(base.x,base.z)
     if(q.d>11.65&&q.d<27.3&&abs(q.x)<8){
       const land=nearest(base.x,base.z)
       if(hypot(land.x-base.x,land.z-base.z)<.28&&faithLocal(land.x,land.z).d>=11.65){if(!seated)walk(land,'Walking',null)}
       else if(!reduced){
         const foot=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())
         if(foot){
           const water=faithLocal(foot.x,foot.z)
           ripple.value.set(water.x,water.d,time.value);emit()
         }
       }
       return
     }
     if(q.d<11.65&&abs(q.x)>1.42)return
   }
   if(p.z< -11.65){
     if(selectFrame(e))return
   }else{
     const hit=here.d<9.5&&p.z> -9.5&&ray.intersectObjects(doors,false)[0]
     if(hit){
       jump(hit.object.name.toLowerCase())
       return
     }
   }
   const hit=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())
   if(hit){
     if(overPool(hit.x,hit.z)){
       // Intersect the lowered surface only after clearing the upper lip.
       // A click on water must never become a walk to the other bank.
       if(!reduced){
         const surface=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),poolDepth),new T.Vector3())
         if(surface&&overPool(surface.x,surface.z)){
           courtRipple.value.set(surface.x,surface.z,time.value);emit()
         }
       }
       return
     }
     const dest=faithLocal(hit.x,hit.z)
     if(dest.d>11.65&&!inFaith()&&here.d<11.65){
       if(here.d>9.42&&abs(dest.x)<1.52)goFaith()
       return
     }
     for(const z of [-9.49,-11.62]){
       if((hit.z-z)*(p.z-z)<0){
         const t=(z-p.z)/(hit.z-p.z)
         if(abs(p.x+(hit.x-p.x)*t)>1.54)return
       }
     }
   }
   if(hit&&(hypot(hit.x,hit.z)<9.65||hypot(hit.x,hit.z+17.8)<6.38||abs(hit.x)<1.6&&hit.z<0&&hit.z> -13)){
     walk(nearest(hit.x,hit.z),'Walking',null)
   }
 }
 canvas.addEventListener('pointerdown',e=>{
   if(pan||e.button!==0)return
   if(!$('guide').hidden){lane?.hideGuide();return}
   if(e.pointerType==='mouse'&&looking){useCentre();return}
   const wasBusy=!!auto||details
   if(wasBusy||targetAngle)interrupt()
   fly=null
   pan={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,dragged:false,cancel:wasBusy}
   canvas.setPointerCapture(e.pointerId)
 })
 canvas.addEventListener('pointermove',e=>{
   if(e.pointerId!==pan?.id)return
   const dx=e.clientX-pan.x,dy=e.clientY-pan.y
   if(hypot(dx,dy)>(e.pointerType==='touch'?9:5))pan.dragged=true
   if(!pan.dragged)return
   if(sectional){
     const activePan=pan
     view(false)
     pan=activePan
     if(sectional)return
     pan.x=e.clientX;pan.y=e.clientY;pan.yaw=yaw;pan.pitch=pitch
     return
   }
   yaw=pan.yaw-dx*PI/max(540,innerWidth*.81)
   pitch=clamp(pan.pitch+dy*2.2/innerHeight,-1.39,1.39)
   emit()
 })
 canvas.addEventListener('pointerup',e=>{
   if(pan?.id!==e.pointerId)return
   const hit=!pan.dragged&&!pan.cancel;pan=null;if(hit)pointAt(e)
 })
 for(const type of ['lostpointercapture','pointercancel']){
   canvas.addEventListener(type,e=>{if(pan?.id===e.pointerId)pan=null})
 }
 const stick=$('stick')
 const steer=e=>{
   if(!stick.hasPointerCapture(e.pointerId))return
   const r=stick.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2
   const len=max(hypot(x,y),r.width*.32)
   joystick.x=x/len;joystick.y=y/len
   $('thumb').style.transform='translate('+joystick.x*r.width*.26+'px,'+joystick.y*r.width*.26+'px)';emit()
 }
 stick.onpointerdown=e=>{if(sectional)view(false);interrupt();stick.setPointerCapture(e.pointerId);steer(e)}
 stick.onpointermove=steer
 stick.onlostpointercapture=()=>{joystick.x=joystick.y=0;$('thumb').style.transform=''}
 window.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented)return
   if($('page').open||overview?.open||$('roomWorkspace')?.open||$('ideaBoard')?.open)return
   if(e.target.closest?.('textarea,input,select,[contenteditable]')){
     if(e.key==='Escape'){e.target.blur();lane?.hideGuide()}
     return
   }
   if(e.key==='Escape'&&!looking&&$('guide').hidden&&document.body.classList.contains('hasWindows')){lane?.touch('workspace');return}
   if(!$('guide').hidden){
     if(e.key==='Escape')lane.hideGuide()
     return
   }
   if(!details&&overview&&!extra&&!inFaith()&&!inHall()&&e.code==='KeyM'&&!e.repeat){e.preventDefault();openOverview();return}
   if(!details&&e.code==='KeyT'&&!e.repeat){e.preventDefault();lane?.chat();return}
   if(!details&&!e.repeat&&e.code==='KeyV'&&document.body.classList.contains('portfolio')){
     e.preventDefault();$('quickMic').click();return
   }
   if(e.key==='Escape'&&!details&&!seated&&!auto&&!looking&&!requesting&&(embedded||lane?.fromOverview)){lane?.exit();return}
   if(e.key==='Escape'){if(looking||requesting)release();else interrupt();return}
   if(e.code==='KeyF'&&!e.repeat){e.preventDefault();if(looking||requesting)release();else capture();return}
   if(looking&&e.code==='KeyE'&&!e.repeat){e.preventDefault();useCentre();return}
   if(!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(e.code))return
   e.preventDefault()
   if(!held.has(e.code)){if(sectional)view(false);interrupt();held.add(e.code)}
 })
 window.addEventListener('keyup',e=>held.delete(e.code))
 window.addEventListener('blur',()=>{clear();release()})
 document.addEventListener('visibilitychange',()=>{active=!document.hidden;previous=0;clear();emit()})
 window.addEventListener('resize',()=>{newSize();emit()})
 new ResizeObserver(()=>{newSize();emit()}).observe(canvas)
 let docked=document.body.matches('.dashboard:not(.spatial)')
 new MutationObserver(()=>{
   if(docked===document.body.matches('.dashboard:not(.spatial)'))return
   docked=!docked;newSize();emit()
 }).observe(document.body,{attributeFilter:['class']})
 const key=k=>held.has(k)?1:0
 function rotate(target,dt){
   const dx=difference(target[0],yaw),dy=target[1]-pitch
   const rate=1-exp(-dt*6.5)
   yaw+=clamp(dx*rate,-2.65*dt,2.65*dt);pitch+=dy*rate
   if(abs(dx)+abs(dy)<.005){yaw=target[0];pitch=target[1];return true}
 }
 function update(dt){
   const forward=key('KeyW')+key('ArrowUp')-key('KeyS')-key('ArrowDown')-joystick.y
   const side=key('KeyD')-key('KeyA')+joystick.x,rotation=key('ArrowRight')-key('ArrowLeft')
   if(forward||side||rotation){
     yaw+=rotation*dt*1.92
     const factor=dt*((key('ShiftLeft')||key('ShiftRight'))?4.8:2.74)/max(1,hypot(forward,side))
     const stride=extra?strideRoom:move
     stride(p,(forward*sin(yaw)+side*cos(yaw))*factor,(-forward*cos(yaw)+side*sin(yaw))*factor)
     if(!extra&&!passage()&&hypot(p.x,p.z)>9.12&&(forward||side)){
       const i=(Math.round(atan2(p.x,-p.z)*6/PI)+12)%12,a=i*PI/6
       if(i!==0&&i!==7&&abs(p.x*cos(a)+p.z*sin(a))<.73&&
          forward*cos(yaw-a)-side*sin(yaw-a)>.15)jump(pillars[i].toLowerCase())
     }
     return true
   }
   if(targetAngle){
     if(rotate(targetAngle,dt))targetAngle=null
     return true
   }
   if(!auto)return false
   const t=auto.path[0]
   if(!t){
     if(!auto.face||rotate(auto.face(),dt)){
       // Resolve the arrival (including a seated pose) before notifying the
       // room. A transient standing state otherwise cancels the audio session.
       const done=auto.onArrive;auto=null;done?.();hud()
     }
     return true
   }
   const dx=t.x-p.x,dz=t.z-p.z,len=hypot(dx,dz)
   if(auto.room){
     // Keep the chosen viewing angle while walking. Use the same collision
     // boundary as WASD, and stop if a piece of furniture blocks the path.
     if(auto.room!==extra||len<.035){auto=null;return true}
     const scale=min(1,min(3.15,len*4+.21)*dt/len)
     strideRoom(p,dx*scale,dz*scale)
     if(auto&&hypot(t.x-p.x,t.z-p.z)>=len-.0002)auto=null
     return true
   }
   if(len<.015){p.x=t.x;p.z=t.z;auto.path.shift();return true}
   let bearing=atan2(dx,-dz)
   const next=auto.path[1]
   if(next&&len<1.27)bearing+=.63*(1-len/1.27)*difference(atan2(next.x-t.x,t.z-next.z),bearing)
   if(!next&&auto.face&&len<2)bearing+=difference(auto.face()[0],bearing)*(1-len/2)
   rotate([bearing,.01],dt)
   const pace=clamp(1.35-abs(difference(bearing,yaw)),.02,1)*min(3.52,next?3.52:len*2.65+.14)
   const factor=min(1,pace*dt/len)
   p.x+=dx*factor;p.z+=dz*factor
   return true
 }
 lane=createLane({
   overview:overview?()=>{if(extra||inFaith()||inHall())jump('lane');openOverview()}:null,
   host,wall,book,reduced,emit,view,enter,goFaith,leave,rest,approach,jump,directory:showDirectory,
   onArrival(action){
     if(interrupted)return
     if(!arrival){action();return}
     const done=arrival.done
     arrival.done=()=>{done?.();action()}
   },
   mark:name=>marks[names.indexOf(name)].image.src,
   show(key,rows,focus=-1){
     if(extra?.key!==key)return
     extra.show(rows,focus)
     const point=focus>=0&&!extra.entry&&extra.plaque(focus)
     if(point){
       const gaze=lookAt(point.x,point.z,point.y)
       if(reduced)[yaw,pitch]=gaze
       else targetAngle=gaze
     }
     emit()
   },
   bloom({level,reason},records,today){
     if(!embedded&&target==='#bloom'){level=2;reason='Memory Lane  ·  Bloom preview'}
     olive.userData.bloom(level,reduced)
     overview?.update(records,today)
     bloomReason=reason||''
     if(!extra&&!auto&&!looking&&!details&&!inHall()&&!inFaith())courtHint()
     emit()
   },
   faceFrame(i){
     if(looking||pan||held.size||auto||targetAngle||!inHall())return
     const angle=art[i].userData.angle
     p.x=1.05*sin(angle);p.z=-17.8-1.05*cos(angle);yaw=angle;pitch=.065;emit()
   },
   free(){stopArrival();release();clear();if(details)dismiss()},
   ripple(){if(!reduced){ripple.value.set(.29,20.16,time.value);emit()}},
   stop(){stopArrival();if(auto)interrupt()},
   get place(){return extra?.key||(inFaith()?'faith':inHall()?'learning':'lane')}
 })
 if(Object.hasOwn(catalog,target.slice(1)))jump(target.slice(1))
 else{hud();arrive(startInGallery?'learning':startInFaith?'faith':'lane')}
 // The dashboard sees a slow sideways camera move. Navigation keeps its own
 // position and angles, so returning to a room never accumulates offsets.
 const pointer=new T.Vector2()
 let phase=0,weight=0,aiming=false,probe=false,holdUntil=0
 canvas.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||looking||requesting||reduced)return
   pointer.set(2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight)
   probe=true
   holdUntil=performance.now()+320
 },{passive:true})
 canvas.addEventListener('pointerleave',()=>{aiming=probe=false})
 function roomDrift(now,busy){
   const tap=pan&&!pan.dragged
   if(reduced||motionPreference.matches||looking||requesting||held.size||seated||auto||fly||arrival||
      (busy&&!tap)||overview?.open||(!extra&&!inHall()&&!inFaith())||
      document.body.matches('.tourPaused,.touring,.noCards,.hasWindows,.writing,.talking,.details,.resting,.meditating')||
      !document.querySelector('.roomScene')?.offsetWidth){
     phase=weight=0
     aiming=probe=false
     return
   }
   // Use the last displayed camera matrix and the same targets as pick().
   // Hold the exact pose while aiming or between touch-down and a tap.
   if(probe){
     probe=false
     ray.setFromCamera(pointer,camera)
     aiming=ray.intersectObjects(extra?.targets||(inHall()?art:book.targets),false).length>0
   }
   if(!tap&&!aiming&&now>=holdUntil){
     const reading=document.querySelector(':is(.sPanel,.sHealthLog,#reading):is(:hover,:focus-within)')
     // Use elapsed render time, not RAF time, on throttled GPUs.
     const elapsed=clamp((now-drawn)*.001,0,.12)
     if(reading){
       weight*=exp(-elapsed*2.2)
       if(weight<.001)weight=0
     }else{
       phase+=elapsed
       weight+=(1-weight)*(1-exp(-elapsed*1.35))
     }
   }
   if(!weight)return
   const scale=weight*(sectional?1.9:1)
   camera.translateX(scale*(.105*sin(.35*phase)+.024*sin(.63*phase)))
   camera.translateY(scale*.024*sin(.46*phase))
   camera.translateZ(-scale*.062*sin(.24*phase))
 }
 let area=''
 function frame(now){
   requestAnimationFrame(frame)
   if(!active)return
   const dt=previous?min(.105,(now-previous)*.001):.016;previous=now
   if(relative&&lastMouseX!=null&&!auto){
     // Embedded readers can block pointer lock. Continue to turn at the
     // edge so a complete rotation remains possible without dragging.
     const edge=(v,w)=>clamp((v-12)/12,-1,0)+clamp((v-w+12)/12,0,1)
     feedLook(edge(lastMouseX,canvas.clientWidth)*dt*706,edge(lastMouseY,canvas.clientHeight)*dt*458)
   }
   const walking=update(dt)
   const hanging=wall.update(dt)
   const settling=Math.abs(sit-Number(seated))>.001
   sit=settling&&!reduced?sit+(Number(seated)-sit)*(1-exp(-dt*4.2)):Number(seated)
   const zooming=!!directory?.duration&&(directory.start==null||now-directory.start<directory.duration)
   const activeMotion=zooming||!!arrival?.duration||!!fly||walking||!!pan||settling||hanging||now-lastInput<100
   if(!activeMotion&&!dirty&&!moving&&(reduced||now-drawn<(low?69:33)))return
   const d=local().d
   const place=extra?extra.key+(cos(yaw)<-.68?'Return':''):inFaith()?'faith':inHall()?'gallery':passage()?'corridor':'court'
   const orientation=(place==='gallery'&&cos(yaw)<-.48||place==='faith'&&cos(yaw-FAITH)<-.5)?place+'Return':place
   if(orientation!==area){area=orientation;hud()}
   time.value= reduced?0:now*.001
   if(directory){
     floor.position.y=-poolDepth
     light(0,time.value)
   }else if(extra){
     extra.elapsed+=dt
     extra.update(dt,reduced?0:extra.elapsed)
   }else{
     floor.position.y=-poolDepth*(1-T.MathUtils.smoothstep(max(d,-p.z),9.48,11.58))
     light(d,time.value)
   }
   if(walking&&!reduced)steps+=dt*8
   const section=sectional?extra.section(camera.aspect):null
   const terrain=extra?(extra.floor?.(p.x,p.z)||0):.142*T.MathUtils.smoothstep(d,11.36,11.69)
   if(section)camera.position.set(section.x,section.y,section.z)
   else camera.position.set(p.x,1.63+terrain-.61*sit+(!reduced&&walking&&!pan&&!targetAngle?sin(steps)*.012:0),p.z)
   let heading=section?.yaw??yaw,tilt=section?.pitch??pitch,fov=section?.fov||baseFov
   let landed
   if(arrival){
     const progress=arrival.duration?clamp((now-(arrival.start??now))/arrival.duration,0,1):1
     if(progress===1){
       landed=arrival.done;arrival=null
     }else{
       const {x,y,z}=camera.position
       const pose=arrival.pose=arrivalPose(arrival.key,{x,y,z,yaw:heading,pitch:tilt,fov},progress)
       camera.position.set(pose.x,pose.y,pose.z)
       heading=pose.yaw;tilt=pose.pitch;fov=pose.fov
     }
   }
   if(fly){
     const k=1-T.MathUtils.smootherstep(now-fly.start,0,850)
     camera.position.lerp(fly.position,k)
     heading+=difference(fly.yaw,heading)*k;tilt+=(fly.pitch-tilt)*k;fov+=(fly.fov-fov)*k
     if(!k)fly=null
   }
   if(overview?.open){
     // Frame the olive tree inside the map without moving the visitor.
     heading=atan2(-p.x,p.z);tilt=0
     camera.position.set(-9*sin(heading),2.56,9*cos(heading))
     fov=clamp(2*atan2(.30,min(.40,camera.aspect*.34))*180/PI,57,113)
   }
   if(directory){
     const progress=zooming?clamp((now-(directory.start??now))/directory.duration,0,1):1
     const pose=directoryPose(directory.from,camera.aspect,progress)
     camera.position.set(pose.x,pose.y,pose.z)
     heading=pose.yaw;tilt=pose.pitch;fov=pose.fov
   }
   if(Math.abs(fov-camera.fov)>.00001){camera.fov=fov;camera.updateProjectionMatrix()}
   camera.rotation.set(tilt,-heading,0,'YXZ')
   roomDrift(now,activeMotion)
   const roomKey=directory?'':extra?.key||(inHall()?'learning':inFaith()?'faith':'')
   if(!extra||directory)doors.update(camera.position)
   render(roomKey,activeMotion,directory?scene:extra?.scene,!directory&&sectional)
   drawn=now;moving=activeMotion;dirty=false
   if($('loading').style.opacity!=='0'){
     const loading=$('loading')
     loading.style.opacity='0';loading.style.pointerEvents='none'
     loading.inert=true
     setTimeout(()=>loading.hidden=true,reduced?0:460)
     if(firstLook)setTimeout(()=>{
       firstLook=false
       if(!extra&&!auto&&!looking&&!details&&!inHall()&&!inFaith())courtHint()
     },reduced?5400:8300)
   }
   // Shader compilation and asset loading must not consume the flight.
   if(arrival&&arrival.start==null)arrival.start=performance.now()
   if(directory&&directory.start==null)directory.start=performance.now()
   landed?.()
 }
 requestAnimationFrame(frame)
}
main().catch(e=>{
 console.error(e);$('loading').querySelector('p').textContent='This walk needs WebGL 2. Open it in a browser with graphics acceleration enabled.'
 if(embedded){const back=document.createElement('button');back.textContent='Return to Overview';back.onclick=()=>parent.postMessage({type:'ms-lane:close'},location.origin);$('loading').append(back)}
})
