// Floor coordinates are in metres. Keep the viewpoint clear of glass, water,
// artwork and the edges of the connecting passage.
const {abs,hypot,sin,cos,PI,atan2,min,max,sqrt}=Math
// Physical edges shared by the stonework, water shader and picking. Leave
// room on the walkable side for the coping and the visitor's feet.
export const poolInside=3.16,poolOutside=6.72,bridgeHalf=.86,poolDepth=.19
export function overPool(x,z){
 const r=hypot(x,z)
 return abs(x)>bridgeHalf&&r>poolInside&&r<poolOutside
}
const bridgeLimit=bridgeHalf-.15,treeLimit=poolInside-.17,pathLimit=poolOutside+.18
export const FAITH=7*PI/6
const C=cos(FAITH),S=sin(FAITH)
export const faithPoint=(x,d)=>({x:C*x+S*d,z:S*x-C*d})
export const faithLocal=(x,z)=>({x:C*x+S*z,d:S*x-C*z})

// Each bridge overlaps its landing. The walkable surface is inset by 20 cm.
const decks=[
 [-1.33,1.33,8,12.4],
 [-6.1,6.1,11.85,14.30],
 [-1.15,1.15,14.2,17.82],
 [4.075,5.625,14.2,20.75],
 [1.2,4.85,17.25,18.45]
]
const terraces=[[0,17.82,2.04],[4.85,20.75,1.48]]
const clamp=(x,a,b)=>max(a,min(b,x))
function faithOpen(x,d){
 if(d<8||d>22.23||x< -6.1||x>6.33)return false
 for(const [left,right,base,top] of decks){
  if(x>=left&&x<=right&&d>=base&&d<=top)return true
 }
 for(const [cx,cd,r] of terraces){
  if((x-cx)**2+(d-cd)**2<=r*r)return true
 }
 return false
}
export function open(x,z){
 const r=hypot(x,z)
 return (r<9.21&&(r>pathLimit||r>2.39&&r<treeLimit||abs(x)<bridgeLimit&&r>2.39))
  || (abs(x)<1.33&&z< -8&&z> -13)
  || hypot(x,z+17.8)<5.61
  || faithOpen(C*x+S*z,S*x-C*z)
}
function stride(p,dx,dz){
 if(open(p.x+dx,p.z+dz)){p.x+=dx;p.z+=dz;return}
 const local=faithLocal(p.x,p.z)
 if(local.d>9.1&&faithOpen(local.x,local.d)){
  // A bridge's long edges are angled in world space. Resolve against its
  // own axes so forward motion continues even when the camera is turned.
  const delta=faithLocal(dx,dz)
  for(const [cx,cd,r] of terraces){
   const x=local.x-cx,d=local.d-cd,len=hypot(x,d)
   if(len<r-.1||len>r+.001)continue
   const a=atan2(x,d)+(delta.x*d-delta.d*x)/(len*len)
   const next=faithPoint(cx+len*sin(a),cd+len*cos(a))
   if(open(next.x,next.z)){Object.assign(p,next);return}
  }
  if(faithOpen(local.x+delta.x,local.d))local.x+=delta.x
  if(faithOpen(local.x,local.d+delta.d))local.d+=delta.d
  const next=faithPoint(local.x,local.d)
  if(open(next.x,next.z))Object.assign(p,next)
  return
 }
 // Along a straight bridge edge, preserve forward motion on the bridge.
 const rNext=hypot(p.x+dx,p.z+dz)
 if(abs(p.x)<bridgeLimit&&abs(p.x+dx)>=bridgeLimit&&rNext>=treeLimit&&rNext<=pathLimit){
  p.z+=dz
  return
 }
 // Slide along curved walls instead of sticking to the first point of contact.
 if(Math.abs(p.x)>1.35||p.z> -8){
  const oz=p.z< -11.8?-17.8:0
  const a=atan2(p.x,p.z-oz),r=hypot(p.x,p.z-oz)
  const delta=(dx*cos(a)-dz*sin(a))/r
  const x=r*sin(a+delta),z=oz+r*cos(a+delta)
  if(abs(delta)>.00001&&open(x,z)){p.x=x;p.z=z;return}
 }
 if(open(p.x+dx,p.z))p.x+=dx
 if(open(p.x,p.z+dz))p.z+=dz
}
export function move(p,dx,dz){
 // At low frame rates, holding Shift can produce a half-metre step.
 const steps=max(1,Math.ceil(hypot(dx,dz)/.065))
 for(let i=0;i<steps;i++)stride(p,dx/steps,dz/steps)
}
const points=[]
const add=(x,z)=>points.push({x,z})
for(let i=0;i<40;i++){
 const a=i*PI/20
 for(let r of [7.38,8.56,2.68])add(sin(a)*r,cos(a)*r)
}
for(let z of [-8.94,-10.53,-12.59,-14.8,-17.8])add(0,z)
for(const [x,d] of [
 [0,8.4],[0,9],[0,10.5],[0,12.35],[0,14.25],[0,15.35],
 [0,17.82],[1.8,17.82],[4.85,14.25],[4.85,17.82],[4.85,20.75]
])points.push(faithPoint(x,d))
const length=(a,b)=>hypot(b.x-a.x,b.z-a.z)
// A sampled ray can jump over a corner where two bridge edges meet. Split at
// each boundary, then check the intervening spans whose membership is constant.
function line(a,b){
 const dx=b.x-a.x,dz=b.z-a.z,sq=dx*dx+dz*dz
 if(!sq)return true
 const cuts=[0,1]
 const cut=t=>{if(t>0&&t<1)cuts.push(t)}
 const circle=(x,z,r)=>{
  const k=x*dx+z*dz
  const disc=k*k-sq*(x*x+z*z-r*r)
  if(disc<0)return
  const h=sqrt(disc)
  cut((-k-h)/sq);cut((-k+h)/sq)
 }
 const edges=(p,v,left,right)=>{
  if(!v)return
  cut((left-p)/v);cut((right-p)/v)
 }
 for(const r of [9.21,pathLimit,treeLimit,2.39])circle(a.x,a.z,r)
 edges(a.x,dx,-bridgeLimit,bridgeLimit)
 if(min(a.z,b.z)< -8){
  circle(a.x,a.z+17.8,5.61)
  edges(a.x,dx,-1.33,1.33)
  edges(a.z,dz,-13,-8)
 }
 const A=faithLocal(a.x,a.z),B=faithLocal(b.x,b.z)
 if(max(A.d,B.d)>8){
  for(const [l,r,s,t] of decks){
   edges(A.x,B.x-A.x,l,r)
   edges(A.d,B.d-A.d,s,t)
  }
  for(const [x,d,r] of terraces){
   const center=faithPoint(x,d)
   circle(a.x-center.x,a.z-center.z,r)
  }
 }
 cuts.sort((x,y)=>x-y)
 for(let i=1;i<cuts.length;i++){
  const t=.5*(cuts[i-1]+cuts[i])
  if(!open(a.x+t*dx,a.z+t*dz))return false
 }
 return true
}
let graph
export function route(start,end){
 if(!open(end.x,end.z))return []
 if(line(start,end))return [end]
 if(!graph)graph=points.map(a=>points.map(b=>line(a,b)?length(a,b):Infinity))
 const v=[start,...points,end],n=v.length,d=v.map(()=>Infinity),seen=new Set(),parent=[]
 d[0]=0
 while(true){
  let j=-1
  for(let i=0;i<n;i++)if(!seen.has(i)&&d[i]<(j<0?Infinity:d[j]))j=i
  if(j<0)return []
  if(j===n-1)break
  seen.add(j)
  for(let k=1;k<n;k++){
   if(seen.has(k))continue
   const step=j===0||k===n-1?(line(v[j],v[k])?length(v[j],v[k]):Infinity):graph[j-1][k-1]
   if(d[j]+step<d[k]){parent[k]=j;d[k]=d[j]+step}
  }
 }
 const path=[]
 for(let k=n-1;k>0;k=parent[k])path.unshift(v[k])
 return path
}
export function nearest(x,z){
 if(open(x,z))return {x,z}
 const local=faithLocal(x,z)
 if(local.d>9.21&&abs(local.x)<8.5){
  // Select the nearest actual strip or circular landing, never a water point.
  let distance=Infinity,chosen
  const offer=(u,v)=>{
   const d=(local.x-u)**2+(local.d-v)**2
   if(d<distance){distance=d;chosen=faithPoint(u,v)}
  }
  for(const [left,right,base,top] of decks){
   offer(clamp(local.x,left+.02,right-.02),clamp(local.d,base+.02,top-.02))
  }
  for(const [cx,cd,r] of terraces){
   const k=(r-.02)/hypot(local.x-cx,local.d-cd)
   offer(cx+(local.x-cx)*k,cd+(local.d-cd)*k)
  }
  return chosen
 }
 const r=hypot(x,z)
 if(!r)return {x:0,z:2.72}
 if(r>=treeLimit&&r<=pathLimit){
   // A click on the trim belongs to the nearest tread or landing. In
   // particular, don't snap the whole bridge to its centre line.
   const side=clamp(x,-bridgeLimit+.01,bridgeLimit-.01)
   const bank=r<(treeLimit+pathLimit)/2?treeLimit-.01:pathLimit+.01
   if(abs(x-side)<abs(bank-r))return {x:side,z}
   return {x:x*bank/r,z:z*bank/r}
 }
 if(z< -11.7){
  const scale=5.25/hypot(x,z+17.8);return {x:x*scale,z:(z+17.8)*scale-17.8}
 }
 const d=(r<4?2.72:r<7?7.36:8.64)/(r||1)
 return {x:x*d,z:z*d}
}

// A floor pick in an independent room, including Career's inclined steps.
// Trace from the eye to the first tread instead of projecting onto y=0.
// Furniture collision is still resolved by the room's own walking controls.
export function roomDestination({origin:o,direction:v},room){
 const point=t=>({x:o.x+t*v.x,z:o.z+t*v.z})
 let t
 if(room.floor){
   const height=t=>o.y+v.y*t-room.floor(o.x+v.x*t,o.z+v.z*t)
   for(let far=.12;far<35;far+=.12){
     if(height(far)>0)continue
     let lo=far-.12,hi=far
     for(let i=0;i<8;i++){
       const test=(lo+hi)/2
       if(height(test)>0)lo=test
       else hi=test
     }
     t=hi;break
   }
 }else if(v.y<-.001)t=-o.y/v.y
 if(!(t>0))return
 const {x,z}=point(t)
 if(room.key==='career'){
   if(Math.abs(x)>16.6||z<-.1||z>2.34)return
   return {x:clamp(x,-16.22,16.24),z:clamp(z,.12,2.09)}
 }
 if(room.key==='work'){
   if(x< -5.35||x>6.31||z< -2.36||z>5.82)return
   return {x:clamp(x,z>-.65&&z<4.49?-4.3:-5,6),z:clamp(z,-1.96,5.45)}
 }
 const r=hypot(x,z)
 if(r>6.4)return
 const scale=r>5.13?5.13/r:1
 return {x:scale*x,z:scale*z}
}
