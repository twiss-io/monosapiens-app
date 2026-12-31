import {visibleInAtrium} from './weeklyDecisions.js'
import * as T from 'three'
import {portraitImage} from './portraitImage.js'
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
// Eye positions and points of interest are in the same metres as the room
// models. Keep these independent of the visitor's private records: an empty
// collection can still be explored. The first view is always the real entry.
function roomItinerary(room,concept,entry){
 const key=room?.key||'faith'
 const spot=(name,description,x,z,tx,ty,tz,zoom=7)=>({name,description,x,z,tx,ty,tz,zoom})
 // Minimum visible width at the subject, plus a safe place to stand back
 // when a phone is too narrow to fit the whole piece in the normal lens.
 const frame=(view,width,portrait)=>({...view,width,portrait})
 const first=(name,description)=>({name,description,...entry,zoom:0})
 if(key==='faith'){
   const garden=(name,description,x,d,tx,ty,td)=>{
     const a=faithPoint(x,d),b=faithPoint(tx,td)
     return spot(name,description,a.x,a.z,b.x,ty,b.z)
   }
   return [
     first('Sanctuary','A quiet place to reflect'),
     garden('Maple island','Pause under the skylight',-.81,15.99,-3.63,2.25,20.45),
     garden('Journal','Revisit a daily reflection',.23,18.73,-.16,.94,20.37),
     garden('Still water','Take a moment by the water',4.84,19.74,-3.5,1.05,20.45)
   ]
 }
 if(key==='career')return [
   {...first('Sky Gallery','Your career across four landings'),section:true},
   ...['First steps','New responsibilities','Turning points','Next chapter'].map((name,i)=>{
     const {x,z}=room.approach(i)
     return frame(spot(name,'Milestones · Landing '+(i+1),x-(i%2?.6:-.46),z,x,room.floor(x)+(i?1.61:1.74),-1.27,[1,4,4,11][i]),[2.7,3.19,3.2,2.52][i],[x,2.08])
   })
 ]
 if(key==='work')return [
   first('Boardroom','Companies, locations and decisions'),
   frame(spot('World map','Explore a location',-1.47,1.79,-1.47,2.12,-2.54,3),6.46,[-1.47,4.01]),
   spot('Decision table','Review open decisions and owners',-.94,2.35,1.73,.94,.87),
   spot('Reference shelves','Revisit your company records',-2.98,3.05,-2.98,1.93,5.86,4)
 ]
 const welcome=first(catalog[key].place,catalog[key].prompt)
 if(!concept){
   // The original circular rooms have a different physical floor plan.
   // Aim at a real inscription on their perimeter instead of an empty bay.
   const {x,y,z}=room.plaque(0)
   const collection=spot('Wall collection','Explore your saved entries',x*.39,z*.39,x,y,z)
   const stops={
     identity:[spot('Mirror','Revisit your principles',-1.72,.19,-4.33,1.61,-1.55),spot('Writing desk','Keep a principle',-1.81,-.41,-2.54,.88,-2.15)],
     health:[spot('Reformer','Log a training session',-2.07,1.22,-2.18,.48,-1.20),spot('Recovery bench','Check in on sleep and energy',.29,.69,-.56,.44,-1.16)],
     time:[spot('Clock','Review your time blocks',-1.42,.59,-1.88,1.99,-2.99),spot('Planning desk','Protect a focus block',.49,.53,.77,.88,-1.17)],
     people:[spot('Conversation table','Who would you like to see?',-1.86,1.33,-.8,.8,-1.1),spot('Album','Revisit a connection',.88,.59,-.8,.79,-1.1)],
     brand:[spot('Editorial board','Develop an idea',-2.49,.37,-3.54,1.74,-2.12),spot('Sketchbook','Review your drafts',-.68,1.47,-1.21,.9,-.28)],
     finance:[spot('Private vault','Review your goals',-2.72,-.17,-4.65,1.37,-1.97),spot('Ledger','Record a goal',-.51,.64,-.86,.9,-.98)],
     lifestyle:[spot('Cycling','Keep a favourite ride',-2.05,1.44,-2.6,.66,-.7),spot('Destinations','Remember a trip',1.19,.37,2.24,1.06,-1.54)],
     legacy:[spot('Reading room','Revisit a family story',.85,1.87,-1.02,.82,-2.08),spot('Album','Keep a memory',-1.34,1.09,-1.02,.56,-.48)]
   }
   return [welcome,...stops[key],collection]
 }
 const interiors={
   identity:[
     spot('The fitting','Keep a principle',-2.36,.24,-2.16,1.48,-2.49),
     frame(spot('The mirror','Reflect on a recent decision',.05,-1.62,0,2.23,-5.25,-17),3.27),
     spot('Wardrobe','Look back at a chapter',1.87,-.18,4.23,1.59,-1.46),
     spot('Writing desk','Record a personal example',1.92,2.84,3.85,.88,2.65)
   ],
   health:[
     spot('Poolside','Review rest and recovery',1.38,3.69,1.86,.24,-3.47),
     frame(spot('Reformer','Log a training session',-3.18,1.45,-3.61,.56,-1.04),2.96,[-3.16,2.51]),
     spot('Recovery bench','Check in on sleep and energy',-1.24,.51,-1.99,.48,-1.0),
     spot('Wellness journal','Compare recent check-ins',-2.44,-5.91,-4.4,.88,-6.3)
   ],
   time:[
     frame(spot('The orrery','Explore the working clock',-3.17,2.46,0,2.29,-1.85,1),4.49),
     frame(spot('Clock face','Review your time blocks',.65,3.28,0,2.29,-1.85,1),4.65),
     spot('Planning desk','Protect a focus block',1.74,1.44,3.1,.88,.61)
   ],
   people:[
     frame(spot('Place cards','Choose a person to revisit',-1.83,1.33,-1.06,1.05,-.58,15),1.54),
     frame(spot('Across the table','Remember a favourite or a promise',.03,1.39,1.07,1.05,-.58,14),1.54),
     spot('The gathering','See everyone at the table',3.67,.77,0,1.17,-.79,3)
   ],
   brand:[
     spot('Microphone','Capture a new idea',.03,.61,.36,1.63,-1.75,13),
     spot('Sound wall','Think about your audience',-1.64,-.91,0,2.46,-5.31,1),
     frame(spot('Editorial shelf','Revisit a draft',-2.37,2.13,-3.22,1.53,.11,9),1.85)
   ],
   finance:[
     spot('Armillary sphere','Review your financial goals',-2.39,.17,-2.93,1.7,-2.76,2),
     spot('Private ledger','Record a goal',.15,.91,.32,.88,-.93,10),
     frame(spot('Reference library','Revisit a saved entry',1.75,-3.01,3.46,1.71,-5.21,7),3.05,[1.38,-2.18])
   ],
   lifestyle:[
     frame(spot('Cycling','Keep a favourite ride',-2.23,1.63,-2.6,.61,-.7,10),2.21,[-2.23,2.12]),
     spot('At the table','Save a place to eat',-.26,1.03,.14,.59,-.42,11),
     frame(spot('Open-air cinema','Remember a film night',1.29,1.03,3.56,1.93,-1.98,3),3.64),
     spot('The terrace','Plan your next trip',1.57,-2.12,-1.3,1.28,-11,1)
   ],
   legacy:[
     frame(spot('Family gallery','Revisit a story or a photograph',-1.8,-.45,-1.88,1.86,-3.85,6),4.96,[-1.12,1.65]),
     spot('Writing table','Keep a letter or recipe',1.35,1.65,.4,.77,.1,10),
     spot('Reading nook','Take a moment in the garden',1.875,.76,2.54,1.015,-4.4,4),
     frame(spot('Library','Browse the family archive',-2.38,-1.34,-4.63,1.664,-.56,4),2.81,[-1.26,-1.2])
   ]
 }
 return [welcome,...interiors[key]]
}
portraitImage($('host').querySelector('img'))
const canvas=$('space')
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)')
const reduced=motionPreference.matches
$('seal').innerHTML=Array.from({length:12},(_,i)=>'<ellipse rx="13" ry="20" transform="rotate('+i*15+')"/>').join('')
const loadingMark=$('seal').cloneNode(true)
loadingMark.removeAttribute('id')
loadingMark.setAttribute('aria-hidden','true')
$('loading').prepend(loadingMark)
const requested=location.hash.slice(1).split('?')[0].toLowerCase()
const destination=names.find(n=>n.toLowerCase()===requested)
if(destination)$('loading').querySelector('p').textContent=destination
async function main(){
 const host=connectHost()
 // Start independent decoding before requesting the graphics context.
 const loader=new T.TextureLoader()
 const assets=Promise.all([
   Promise.all([$('valley').content.textContent,...JSON.parse($('marks').content.textContent)].map(src=>loader.loadAsync(src))),
   document.fonts.load('300 16px Fraunces'),document.fonts.load('14px Inter')
 ])
 const renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',antialias:false})
 const context=renderer.getContext(),info=context.getExtension('WEBGL_debug_renderer_info')
 const low=matchMedia('(pointer:coarse)').matches||/swiftshader|llvmpipe/i.test(info&&context.getParameter(info.UNMASKED_RENDERER_WEBGL))
 const scene=new T.Scene()
 const camera=new T.PerspectiveCamera(64,1,.037,90)
 camera.rotation.order='YXZ'
 let baseFov=60,sectional=false,fly=null,arrival=null,landing=null,interrupted=false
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
 const [[valley,...marks]]=await assets
 valley.colorSpace=T.SRGBColorSpace
 const light=illumination(scene,renderer,low)
 const concept=document.documentElement.hasAttribute('data-concept')
 // A direct record link can spend its entire visit inside one room.
 // Build the courtyard once, only when its camera will actually be used.
 let floor,doors,olive,bloomLevel,recentDoors=new Set()
 function prepareCourt(){
   if(doors)return
   floor=reflectingFloor(scene,low)
   doors=architecture(scene,marks)
   doors.recent(recentDoors)
   olive=plantOlive(scene)
   hangSilk(scene)
   if(bloomLevel!=null)olive.userData.bloom(bloomLevel,reduced)
   renderer.shadowMap.needsUpdate=true
 }
 const overview=concept?mindOverview({go:(key,id)=>id?lane?.followEntry({pillar:key,id}):jump(key),ask:()=>lane?.chat(),emit:()=>emit()}):null
 const gallery=new T.Group()
 scene.add(gallery)
 const wall=addExhibits(gallery),art=wall.pages
 const render=optics(renderer,camera,scene,low)
 const garden=sanctuary(scene,valley)
 const book=zenBook(garden.room)
 // Direct room requests skip the walk. The paths still connect both rooms.
 const target=location.hash.split('?')[0].replace(/^#business$/,'#work')
 const startInGallery=target==='#learning',startInFaith=target==='#faith'||target==='#meditation'
 // Leave the whole olive and its reflection between the header and the dock.
 // On wide displays allow a little extra space on the Faith side.
 const portrait=innerWidth<innerHeight
 const atrium=portrait?faithPoint(-5.97,-6.83):faithPoint(-5.75,-6.73)
 const atriumView=()=>[PI+atan2(atrium.x,-atrium.z)-clamp((stageW/stageH-.79)*.116,0,.103),.078]
 const galleryEntrance={x:0,z:-16.05},sanctuaryEntrance=faithPoint(.64,13.69)
 const faithView=()=>[FAITH-(innerWidth<innerHeight?.35:.298),.101]
 const p=startInGallery?{...galleryEntrance}:startInFaith?{...sanctuaryEntrance}:{...atrium}
 let [yaw,pitch]=startInGallery?[0,.036]:startInFaith?faithView():atriumView()
 let pan=null,auto=null,steps=0,held=new Set(),targetAngle=null
 let active=true,dirty=true,details=false,moving=false,previous=0,drawn=-1,idle=0,lane
 const joystick={x:0,y:0}
 const ray=new T.Raycaster()
 const cue='<span class="keys">Drag to turn &nbsp; · &nbsp; Click to walk or select a door</span><span class="swipe">Swipe to turn · Tap to walk</span>'
 const directions='The Atrium. Drag to turn. Select a door or click the path to walk.'
 canvas.setAttribute('aria-label',directions)
 let bloomReason='',extra=null,firstLook=!target||target==='#lane'
 function courtHint(){
   if(firstLook)$('hint').textContent='Choose a room, or select the tree to review your week.'
   else if(bloomReason)$('hint').textContent=bloomReason
   else $('hint').innerHTML=cue
 }
 const inHall=()=>!extra&&p.z< -11.7
 const local=()=>faithLocal(p.x,p.z)
 const inFaith=()=>!extra&&local().d>=11.65
 const passage=()=>local().d>9.42||p.z< -9.42
 let seated=false,sit=0,looking=false,requesting=false,relative=false
 let itinerary=[],itineraryOwner=null,station=null
 function stops(){
   const owner=extra||(inFaith()?'faith':null)
   if(itineraryOwner!==owner){
     itineraryOwner=owner
     station=null
     const [yaw,pitch]=faithView()
     itinerary=!owner?[]:roomItinerary(extra,concept,extra?.start||{...sanctuaryEntrance,yaw,pitch})
   }
   return itinerary
 }
 function roomStops(){return stops().map(({name,description})=>({name,description}))}
 function stopPosition(stop){
   return stop.portrait&&stageW/stageH<.79?{x:stop.portrait[0],z:stop.portrait[1]}:stop
 }
 function currentStop(){
   const route=stops()
   if(!route.length)return -1
   if(station)return station.index
   if(sectional)return 0
   let best=0,score=Infinity
   for(const [i,stop] of route.entries()){
     if(stop.section)continue
     const {x,z}=stopPosition(stop)
     const angle=stop.yaw??atan2(stop.tx-x,z-stop.tz)
     const rank=hypot(x-p.x,z-p.z)+.72*abs(difference(angle,yaw))
     if(rank<score){best=i;score=rank}
   }
   return best
 }
 function flightFromCamera(duration){
   return {start:performance.now(),duration,position:camera.position.clone(),
     yaw:-camera.rotation.y,pitch:camera.rotation.x,fov:camera.fov}
 }
 // Keep the landing on the same walking surface used by click-to-walk and
 // the keyboard. Manual steering takes over from the last *painted* pose.
 function stopTour(){
   if(!station)return
   station=null
   if(fly?.guided&&!sectional){
     const {x,z}=camera.position
     if(!extra){
       Object.assign(p,nearest(x,z))
     }else if(extra.key!=='career'||z<2.3){
       const position={x,z}
       if(extra.walk)extra.walk(position,0,0)
       else strideRoom(position,0,0)
       Object.assign(p,position)
     }
     yaw=-camera.rotation.y;pitch=camera.rotation.x
   }
   fly=motionPreference.matches?null:flightFromCamera(290)
   emit()
 }
 function viewStop(index){
   const choices=stops()
   if(!choices.length||!Number.isInteger(index)||directory||overview?.open||details||!navFree())return false
   index=(index%choices.length+choices.length)%choices.length
   const stop=choices[index]
   stopArrival()
   auto=null;seated=false;sit=0
   sectional=!!stop.section
   document.body.classList.toggle('sectional',sectional)
   const shot=flightFromCamera(0)
   const {x,z}=stopPosition(stop)
   p.x=x;p.z=z
   if(stop.tx!=null){
     const eye=1.63+(extra?extra.floor?.(p.x,p.z)||0:.142)
     yaw=atan2(stop.tx-p.x,p.z-stop.tz)
     pitch=atan2(stop.ty-eye,hypot(stop.tx-p.x,p.z-stop.tz))
   }else{
     yaw=stop.yaw||0;pitch=stop.pitch||0
   }
   station={index,zoom:stop.zoom,coverage:stop.width?stop.width/(2*hypot(stop.tx-p.x,stop.tz-p.z)):0}
   const target=sectional?extra.section(camera.aspect):p
   const dx=target.x-shot.position.x,dz=target.z-shot.position.z
   const distance=hypot(dx,dz),turn=abs(difference(shot.yaw,target.yaw??yaw))
   shot.duration=clamp(620+distance*111+turn*125,750,sectional?1950:1710)
   shot.guided=true
   // A slight dolly arc gives the fixtures parallax. Follow the walking
   // route around the sanctuary pools, and the actual rise of each stair.
   if(!extra){
     const path=route(nearest(shot.position.x,shot.position.z),p)
     if(path.length>1)shot.track=new T.CatmullRomCurve3([shot.position,...path.map(q=>new T.Vector3(q.x,1.772,q.z))])
   }else if(!sectional&&extra.key==='career'&&shot.position.z<2.3)shot.stairs=true
   else if(!sectional&&extra.key!=='career'&&distance>.5){
     shot.arc=new T.Vector3(-dz,.8,dx).normalize().multiplyScalar(min(.38,distance*.09))
   }
   fly=reduced||motionPreference.matches?null:shot
   hud();emit()
   return true
 }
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
   $('space').setAttribute('aria-label',on?'Mouse look active. Press Escape to release.':directions)
   if(!on)clear()
   hud();emit()
 }
 function release(){
   if(document.pointerLockElement===canvas)document.exitPointerLock()
   if(looking||requesting)setLook(false)
 }
 function capture(){
   stopTour()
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
     $('caption').textContent='The Atrium'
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
       legacy:'Open a family photograph or write a story at the table'
     })
     const mic=extra.key==='career'||extra.key==='work'?'V to speak   ·   ':''
     $('hint').textContent=looking?'W A S D to walk   ·   E to interact   ·   '+mic+'Esc for controls':cos(yaw)<-.68?'Select the door to return':hints[extra.key]||'Select a frame or the desk to explore'
     document.body.classList.remove('resting')
     lane?.room(extra.key,false)
     return
   }
   const inside=inFaith(), reading=inHall()
   $('where').textContent=inside?'Faith':reading?'Learning':passage()?'Passage':'The Atrium'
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
   stopTour()
   stopArrival()
   auto=null;targetAngle=null;seated=false;dismiss();hud();emit()
 }
 function arrive(key,done){
   interrupted=false
   const duration=key==='lane'?2980:key==='learning'||key==='faith'?1350:key==='return'?680:920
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
     // Settle only the lens and eye height. Direction and feet are already
     // under the visitor's control, including a drag begun during the shot.
     landing={start:performance.now(),y:pose.y,fov:pose.fov}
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
   stopTour()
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
   arrival=landing=null
   sectional=false;fly=null;station=null;itineraryOwner=null;itinerary=[]
   const from=extra?.key
   release();clear();lane?.hideGuide();auto=targetAngle=null;seated=false;sit=0;dismiss()
   if(extra){extra.dispose();extra=null}
   renderer.shadowMap.needsUpdate=true
   if(['faith','learning','lane'].includes(key))prepareCourt()
   if(key==='faith'){
     Object.assign(p,sanctuaryEntrance);[yaw,pitch]=faithView()
   }else if(key==='learning'){
     Object.assign(p,galleryEntrance);yaw=0;pitch=.036
   }else if(key==='lane'){
     if(from){
       const a=pillars.indexOf(catalog[from].name)*PI/6
       p.x=sin(a)*8.05;p.z=-cos(a)*8.05;yaw=a+PI;pitch=.065
     }else{
       Object.assign(p,atrium);[yaw,pitch]=atriumView()
     }
   }else{
     const {name}=catalog[key],room=new T.Scene()
     room.userData.invalidate=emit;room.environment=scene.environment;room.environmentIntensity=.18
     const factory=key==='career'?makeCareer:key==='work'?makeWork:null
     extra={key,scene:room,...(factory?factory(room,garden,valley):makeRealm(room,name,garden,valley)),elapsed:0}
     // Ground each room in the same local hour as the courtyard. Changes
     // affect light colour only, preserving cached shadows and art lighting.
     const lights=room.children.filter(o=>o.isDirectionalLight||o.isHemisphereLight||o.isPointLight)
       .map(o=>[o,o.color.clone()])
     const cool=new T.Color(0xb7ceef),warm=new T.Color(0xffcb93)
     let lastMinute=-1
     extra.refreshLight=()=>{
       const minute=Math.floor(Date.now()/60000)
       if(lastMinute===minute)return
       lastMinute=minute
       const clock=new Date(),hour=clock.getHours()+clock.getMinutes()/60
       const sun=T.MathUtils.smoothstep(hour,5,9)*(1-T.MathUtils.smoothstep(hour,17,21))
       for(const [light,base] of lights){
         light.color.copy(base)
         if(light.isPointLight)light.color.lerp(warm,.16*(1-sun))
         else light.color.lerp(cool,(light.isHemisphereLight?.34:.2)*(1-sun)).lerp(warm,.55*sun*(1-sun))
       }
       room.environmentIntensity=.134+.065*sun
     }
     const start=extra.entry||{x:0,z:4.2,yaw:['people','health','legacy','time'].includes(key)?-.14:0,pitch:-.043}
     extra.start=start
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
   overview.show(()=>lane.reviewSnapshot())
 }
 function showDirectory(body){
   prepareCourt()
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
 // Hit feedback uses the same 3D geometry as the click. Only sample on
 // pointer movement, never keep the GPU running to animate a tooltip.
 let hoverFrame=0,over
 const hoverRay=new T.Raycaster()
 function unmark(){
   if(hoverFrame)cancelAnimationFrame(hoverFrame)
   hoverFrame=0
   canvas.style.cursor=''
   over?.classList.remove('atDoor')
   over=null
 }
 canvas.addEventListener('pointerleave',unmark)
 canvas.addEventListener('pointerdown',unmark)
 canvas.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||hoverFrame||pan||looking||requesting)return
   hoverFrame=requestAnimationFrame(()=>{
     unmark()
     if(arrival||auto||pan||fly||looking||directory||details||overview?.open)return
     hoverRay.setFromCamera(new T.Vector2(2*e.clientX/canvas.clientWidth-1,1-2*e.clientY/canvas.clientHeight),camera)
     const inside=extra||inHall()||inFaith()
     const targets=extra?.targets||(inHall()?art:inFaith()?book.targets:doors)
     const hit=hoverRay.intersectObjects(targets,false)[0]
     const tree=!inside&&overview&&hoverRay.intersectObject(olive,true)[0]
     if(tree||hit)canvas.style.cursor='pointer'
     if(!inside&&hit&&(!tree||hit.distance<tree.distance)){
       over=[...$('atriumDock').children].find(b=>b.dataset.door===hit.object.name.toLowerCase())
       over?.classList.add('atDoor')
     }
   })
 },{passive:true})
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
   // A tap on the scene dismisses the compact dashboard without walking
   // to the object behind it. Pan and pinch never reach this branch.
   if(lane?.dismissInsights())return
   if(extra){
     if(pick(e))return
     if(sectional){view(false);return}
     const dest=roomDestination(ray.ray,extra)
     if(dest&&hypot(dest.x-p.x,dest.z-p.z)>.08){
       stopTour()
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
   if(pan){if(pan.id!==e.pointerId)pan.cancel=true;return}
   if(e.button!==0||!e.isPrimary)return
   if(!$('guide').hidden){lane?.hideGuide();return}
   if(e.pointerType==='mouse'&&looking){useCentre();return}
   const wasBusy=!!auto||details||!!fly?.guided
   if(wasBusy||targetAngle)interrupt()
   if(!wasBusy)fly=null
   pan={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,dragged:false,cancel:wasBusy}
   canvas.setPointerCapture(e.pointerId)
 })
 canvas.addEventListener('pointermove',e=>{
   if(e.pointerId!==pan?.id)return
   const dx=e.clientX-pan.x,dy=e.clientY-pan.y
   if(hypot(dx,dy)>(e.pointerType==='touch'?9:5))pan.dragged=true
   if(!pan.dragged)return
   stopTour()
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
   if($('page').open||overview?.open||$('roomWorkspace')?.open||$('ideaBoard')?.open||$('lwFilter')?.open)return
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
   if(!details&&!e.repeat&&e.code==='KeyV'&&document.body.matches('.portfolio,.inAtrium')){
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
   roomStops,viewStop,stopTour,get currentStop(){return currentStop()},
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
       stopTour()
       const gaze=lookAt(point.x,point.z,point.y)
       if(reduced)[yaw,pitch]=gaze
       else targetAngle=gaze
     }
     emit()
   },
   bloom({level,reason},records,today){
     if(!embedded&&target==='#bloom'){level=2;reason='The Atrium  ·  Bloom preview'}
     const editedToday=r=>{
       if(!Number.isSafeInteger(r.updated)||!Number.isFinite(+new Date(r.updated)))return false
       const date=new Date(r.updated)
       return new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,10)===today
     }
     recentDoors=new Set(records.filter(r=>visibleInAtrium(r)&&(r.date===today||editedToday(r))).map(r=>r.pillar||(r.kind==='reflection'?'Faith':'Learning')))
     doors?.recent(recentDoors)
     document.querySelectorAll('#atriumDock [data-door]').forEach(b=>b.toggleAttribute('data-recent',[...recentDoors].some(n=>n.toLowerCase()===b.dataset.door)))
     bloomLevel=level
     olive?.userData.bloom(level,reduced)
     if(!overview?.open)overview?.update(records,today)
     bloomReason=reason||''
     if(!extra&&!auto&&!looking&&!details&&!inHall()&&!inFaith())courtHint()
     emit()
   },
   faceFrame(i){
     if(looking||pan||held.size||auto||targetAngle||!inHall())return
     const angle=art[i].userData.angle
     p.x=1.05*sin(angle);p.z=-17.8-1.05*cos(angle);yaw=angle;pitch=.065;emit()
   },
   // Browse the actual circular wall. Start the interpolation at the last
   // painted pose so a quick reversal never jumps to the previous target.
   frameSlide(i){
     if(!inHall()||looking||auto||!art[i]||!navFree())return
     const a=art[i].userData.angle
     const r=innerWidth<innerHeight?.12:1.02
     fly=reduced?null:{start:performance.now(),duration:520,position:camera.position.clone(),yaw:-camera.rotation.y,pitch:camera.rotation.x,fov:camera.fov}
     p.x=r*sin(a);p.z=-17.8-r*cos(a);yaw=a;pitch=.053
     emit()
   },
   nearestFrame(){
     if(!inHall())return -1
     let best=-1,distance=.43
     for(const page of art){
       const a=page.userData.angle
       const d=abs(difference(atan2(6.11*sin(a)-p.x,p.z+17.8+6.11*cos(a)),yaw))
       if(d<distance){best=page.userData.index;distance=d}
     }
     return best
   },
   free(){stopArrival();release();clear();if(details)dismiss()},
   ripple(){if(!reduced){ripple.value.set(.29,20.16,time.value);emit()}},
   stop(){stopTour();stopArrival();if(auto)interrupt()},
   get place(){return extra?.key||(inFaith()?'faith':inHall()?'learning':'lane')}
 })
 if(Object.hasOwn(catalog,target.slice(1)))jump(target.slice(1))
 else{prepareCourt();hud();arrive(startInGallery?'learning':startInFaith?'faith':'lane')}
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
      document.body.matches('.tourPaused,.touring,.hasWindows,.writing,.talking,.details,.resting,.meditating')||
      (inHall()&&(document.body.classList.contains('noCards')||
        !(document.body.classList.contains('learningWallActive')||document.querySelector('.roomScene')?.offsetWidth)))){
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
   const scale=weight*(sectional?3.2:inHall()?1:1.66)
   camera.translateX(scale*(.105*sin(.35*phase)+.024*sin(.63*phase)))
   camera.translateY(scale*.024*sin(.46*phase))
   camera.translateZ(-scale*.062*sin(.24*phase))
 }
 // The room stays visible through glass. Reuse the settled frame under
 // a full sheet instead of repainting a hidden 3D scene on every tick.
 let area='',covered=false
 function frame(now){
   requestAnimationFrame(frame)
   if(!active)return
   if(!extra&&!doors)prepareCourt()
   const sheet=!directory&&!!document.querySelector('#roomWorkspace[open],#ideaBoard[open],#mindOverview[open]')
   if(covered&&!sheet)emit()
   covered=sheet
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
   const activeMotion=zooming||!!arrival?.duration||!!landing||!!fly||walking||!!pan||settling||hanging||now-lastInput<100
   if(!activeMotion&&!dirty&&!moving&&(covered||reduced||now-drawn<(low?69:33)))return
   const d=local().d
   const place=extra?extra.key+(cos(yaw)<-.68?'Return':''):inFaith()?'faith':inHall()?'gallery':passage()?'corridor':'court'
   const orientation=(place==='gallery'&&cos(yaw)<-.48||place==='faith'&&cos(yaw-FAITH)<-.5)?place+'Return':place
   if(orientation!==area){area=orientation;hud()}
   time.value= reduced?0:now*.001
   if(directory){
     floor.position.y=-poolDepth
     light(0,time.value)
   }else if(extra){
     extra.refreshLight()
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
   if(!extra&&!inHall()&&!inFaith()&&stageW/stageH<.55){
     fov=max(fov,min(98,360/PI*atan2(.419,stageW/stageH)))
   }
   if(landing){
     const t=motionPreference.matches?0:1-T.MathUtils.smoothstep(now-landing.start,0,410)
     camera.position.y+=(landing.y-camera.position.y)*t
     fov+=(landing.fov-fov)*t
     if(!t)landing=null
   }
   if(station&&!section){
     const aspect=stageW/stageH
     fov-=station.zoom*clamp(aspect,.24,1)
     if(station.coverage)fov=max(fov,min(103,360/PI*Math.atan(station.coverage/aspect)))
   }
   let landed
   if(arrival){
     const progress=arrival.duration&&!motionPreference.matches?clamp((now-(arrival.start??now))/arrival.duration,0,1):1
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
     const k=fly.guided&&motionPreference.matches?0:1-T.MathUtils.smootherstep(now-fly.start,0,fly.duration||850)
     if(fly.track)fly.track.getPointAt(1-k,camera.position)
     else camera.position.lerp(fly.position,k)
     if(fly.guided){
       const arc=4*k*(1-k)
       if(fly.arc)camera.position.addScaledVector(fly.arc,arc)
       if(fly.stairs)camera.position.y=1.63+extra.floor(camera.position.x)
       camera.position.y+=arc*(fly.stairs?.19:.086)
     }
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
   if(!extra||directory){
     doors.update(camera.position)
     // Both passages are sealed at this distance. Keep the objects and
     // their state ready, but omit hidden geometry from all render passes.
     const eye=camera.position
     gallery.visible=-eye.z>5.6
     garden.room.visible=faithLocal(eye.x,eye.z).d>5.6
   }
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
