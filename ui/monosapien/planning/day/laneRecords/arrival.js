import {FAITH,faithPoint} from './navigation.js'

const ease=t=>t*t*(3-2*t)
const mix=(a,b,t)=>a+(b-a)*t
const ramp=(at,start,end)=>ease(Math.max(0,Math.min(1,(at-start)/(end-start))))

// Sample in metres, independent of frame rate. The camera follows the dry
// path, so the visitor can take the controls at any point in the reveal.
export function arrivalPose(key,end,progress){
 const t=ease(progress),left=1-t,arc=4*t*left
 if(key==='lane'){
   // One continuous shot. Skim the sill, clear the bronze jambs before
   // travelling sideways, then crane over the dry rim to reveal the pool.
   // Aim at the tree in world space so the canopy stays framed on phones.
   const gate=ramp(progress,0,.45),sweep=ramp(progress,.145,1)
   const settle=ramp(progress,.41,1),finish=ramp(progress,.6,1)
   const radius=mix(mix(11.35,7.73,gate),Math.hypot(end.x,end.z),settle)
   const angle=Math.atan2(end.x,-end.z)
   const azimuth=angle*sweep
   const x=radius*Math.sin(azimuth),z=-radius*Math.cos(azimuth)
   const y=mix(mix(.82,2.96,ramp(progress,.025,.54)),end.y,ramp(progress,.54,1))
   const yaw=Math.PI+azimuth+(end.yaw-Math.PI-angle)*settle
   const pitch=mix(Math.atan2(2.23-y,radius),end.pitch,finish)
   const fov=end.fov-12*left+8*arc
   return {x,y,z,yaw,pitch,fov}
 }
 if(key==='return'){
   const scale=Math.min(1+.08*left,9.15/Math.hypot(end.x,end.z))
   return {...end,x:end.x*scale,z:end.z*scale,y:end.y+.52*left,pitch:end.pitch-.054*left}
 }
 const from=key==='faith'?{...faithPoint(0,10.78),yaw:FAITH}
   :key==='learning'?{x:0,z:-10.78,yaw:0}
   :key==='career'?{x:1.26,z:37,y:7.22,yaw:-.034}
   :{x:end.x-.4,z:key==='work'?5.43:5.77,yaw:end.yaw+.085}
 return {
   x:mix(from.x,end.x,t),y:mix(from.y||1.94,end.y,t)+.11*arc,z:mix(from.z,end.z,t),
   yaw:mix(from.yaw,end.yaw,t),pitch:mix(-.036,end.pitch,t),fov:end.fov+3*arc
 }
}

// A second, high view of the actual courtyard. Never replace the user's
// saved walking coordinates, even when the map was opened inside a room.
export function directoryPose(from,aspect,progress){
 const t=ease(progress)
 const radius=Math.hypot(from.x,from.z)
 const azimuth=Math.atan2(-from.x,from.z)
 const spin=azimuth*(1-t)
 const distance=mix(radius,.54,t)
 // Rise above the canopy before crossing the island, and stay inside the
 // opening in the ceiling. End with Learning to the north, as in the model.
 const height=mix(from.y,12.1,ramp(progress,0,.92))
 const bearing=spin+(1-t)*Math.atan2(Math.sin(from.yaw-azimuth),Math.cos(from.yaw-azimuth))
 const fov=Math.min(127,360/Math.PI*Math.atan(10.94/(12.1*Math.min(aspect,1))))
 return {x:-distance*Math.sin(spin),z:distance*Math.cos(spin),y:height,
   yaw:bearing,pitch:mix(from.pitch,-Math.PI/2+.048,t),fov:mix(from.fov,fov,t)}
}
