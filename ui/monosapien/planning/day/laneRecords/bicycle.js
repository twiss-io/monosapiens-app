import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Dimensions in metres. Both rims, the chain line and swept handlebars are
// physical geometry so the bicycle can be admired from either side.
export function bicycle(scene){
 const {sin,cos,PI}=Math,tau=2*PI
 const bike=new T.Group()
 bike.name='Riviera bicycle'
 bike.position.set(-2.6,0,-.7)
 bike.rotation.y=.136
 const vec=p=>new T.Vector3(...p)
 const parts=new Map(),targets=[],obstacles=[]
 const mat=(color,roughness=.41,metalness=.13)=>new T.MeshStandardMaterial({color,roughness,metalness})
 const paint=mat(0xe16f35,.27,.24),rubber=mat(0x252423,.75,0),leather=mat(0x8c4d2d,.55,.025)
 const steel=mat(0xced0c9,.255,.46),linen=mat(0xead7ae,.61,.03),brass=mat(0xd7a95e,.315,.46)
 const wicker=mat(0xc38a51,.62,.01),cane=mat(0xddae74,.61,.01),chain=mat(0x474237,.36,.48)
 function geo(m,g,x=0,y=0,z=0){
   if(!parts.has(m))parts.set(m,[])
   parts.get(m).push((g.index?g.toNonIndexed():g).translate(x,y,z))
 }
 function tube(m,a,b,r,end=r,n=12){
   const v=vec(b).sub(vec(a)),centre=vec(a).lerp(vec(b),.5)
   const g=new T.CylinderGeometry(end,r,v.length(),n)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()))
   geo(m,g,...centre.toArray())
 }
 function wire(m,pts,r,n=24,closed=false,sides=7){
   geo(m,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(vec),closed),n,r,sides,closed))
 }
 function oval(m,x,y,z,w,h=w,d=w,angle=0,n=18){
   geo(m,new T.SphereGeometry(1,n,Math.ceil(n*.66)).scale(w,h,d).rotateZ(angle),x,y,z)
 }
 function ring(m,x,y,z,r,w,n=72,k=9){
   geo(m,new T.TorusGeometry(r,w,k,n),x,y,z)
 }
 function axle(m,x,y,z0,z1,r,n=18){
   tube(m,[x,y,z0],[x,y,z1],r,r,n)
 }
 const R=.348, rear=-.532,front=.562, crank=[-.084,.301,0]
 for(const x of [rear,front]){
   ring(rubber,x,R,0,.325,.023,104,14)
   ring(steel,x,R,0,.3,.011)
   for(const s of [-1,1]){
     ring(linen,x,R,s*.019,.319,.006)
     ring(brass,x,R,s*.012,.304,.0025)
     axle(steel,x,R,s*.079,s*.037,.014)
     axle(steel,x,R,s*.036,s*.027,.028)
     for(let i=0;i<16;i++){
       const a=tau*(i+(s+1)*.25)/16,b=a+(i%2?.77:-.77)
       tube(steel,[x+.022*cos(b),R+.022*sin(b),.032*s],[x+.299*cos(a),R+.299*sin(a),0],.00132,.00132,4)
     }
   }
   axle(steel,x,R,-.045,.045,.021)
   const a=x===rear?-.108:.72,b=x===rear?3.21:3.47
   // Rolled edges catch a thin line of sunlight on each mudguard.
   const hood=new T.CylinderGeometry(.368,.368,.061,70,1,true,PI/2-b,b-a)
   geo(paint,hood.rotateX(-PI/2),x,R,0)
   for(const s of [-1,1]){
     wire(brass,Array.from({length:25},(_,i)=>{
       const t=a+(b-a)*i/24
       return [x+.368*cos(t),R+.368*sin(t),s*.03]
     }),.0028,42)
     for(const v of [a+.27,b-.21])tube(steel,[x,R,s*.052],[x+.365*cos(v),R+.365*sin(v),s*.03],.0032,.0032,6)
   }
 }
 paint.side=T.DoubleSide
 // Step-through frame, turned fork neck and the rear luggage carrier.
 const seat=[-.217,.784,0],head=[.401,.852,0],foot=[.457,.655,0]
 tube(paint,crank,seat,.018)
 tube(paint,head,foot,.026,.024)
 wire(paint,[crank,[.103,.398,0],[.255,.526,0],[.38,.643,0],foot],.023,36,false,16)
 wire(paint,[[-.152,.55,0],[.059,.574,0],[.241,.677,0],[.419,.793,0]],.016)
 wire(linen,[[-.152,.552,.016],[.059,.576,.016],[.241,.679,.016],[.419,.795,.016]],.0022)
 tube(steel,foot,[.48,.606,0],.026)
 for(const s of [-1,1]){
   tube(paint,[rear,R,.056*s],[-.209,.744,.015*s],.011)
   tube(paint,[rear,R,.056*s],[crank[0],crank[1],.034*s],.0125)
   wire(paint,[[.466,.631,.015*s],[.474,.588,.053*s],[.525,.393,.057*s],[front,R,.054*s]],.014)
   tube(steel,[rear,R,.064*s],[-.649,.762,.068*s],.006)
   tube(steel,[-.805,.758,.068*s],[-.269,.758,.068*s],.007)
   tube(steel,[-.269,.758,.068*s],[-.217,.766,.014*s],.006)
 }
 for(let i=0;i<6;i++)axle(steel,-.793+i*.092,.758,-.068,.068,.005)
 tube(brass,[-.215,.768,0],seat,.024)
 tube(steel,seat,[-.235,.85,0],.015)
 for(const s of [-1,1])ring(chain,-.281,.842,s*.061,.022,.006,16)
 oval(leather,-.265,.879,0,.099,.029,.102)
 oval(leather,-.156,.878,0,.092,.021,.047,-.031)
 for(let i=0;i<3;i++)for(const s of [-1,1])oval(brass,-.312+i*.039,.876,s*(i===0?.089:.099),.004)
 // Cottered cranks and a shallow painted chain guard.
 axle(steel,crank[0],crank[1],-.062,.099,.031)
 axle(paint,crank[0],crank[1],.061,.081,.108,56)
 ring(brass,crank[0],crank[1],.082,.086,.0036)
 axle(steel,crank[0],crank[1],.082,.086,.057)
 for(const k of [-1,1]){
   tube(chain,[rear,R+k*.048,.068],[crank[0],crank[1]+k*.096,.068],.005)
   const pedal=[crank[0]+.122*k,crank[1]-.111*k,.099*k]
   tube(steel,[crank[0],crank[1],k*.099],pedal,.014,.01)
   axle(steel,pedal[0],pedal[1],pedal[2],k*.202,.01)
   geo(rubber,new T.BoxGeometry(.082,.026,.094),pedal[0],pedal[1],k*.152)
   geo(brass,new T.BoxGeometry(.084,.009,.08),pedal[0],pedal[1],k*.152)
 }
 ring(chain,rear,R,.067,.046,.005)
 tube(paint,[rear-.008,R+.054,.068],[crank[0],crank[1]+.102,.068],.014,.018)
 tube(chain,[-.302,.304,-.026],[-.419,.009,-.263],.008)
 oval(rubber,-.419,.01,-.263,.022,.009,.014)
 // Brake cables, stitched grips, a polished bell and front lamp.
 tube(steel,head,[.354,1.015,0],.015)
 tube(brass,[.404,.836,0],[.399,.857,0],.029)
 tube(steel,[.354,1.015,0],[.413,1.043,0],.017)
 for(const s of [-1,1]){
   wire(steel,[[.416,1.043,0],[.413,1.051,.132*s],[.347,1.088,.231*s],[.181,1.063,.282*s]],.012)
   const start=[.322,1.085,.24*s],end=[.183,1.063,.282*s]
   tube(leather,start,end,.019,.021)
   for(const t of [.03,.94]){
     const p=vec(start).lerp(vec(end),t)
     tube(brass,p.toArray(),p.add(vec([-.005,-.001,.001*s])).toArray(),.021)
   }
   wire(chain,[[.302,1.08,.238*s],[.292,.988,.192*s],[.496,.87,.154*s],[.476,.652,.029*s]],.0027)
   tube(steel,[.316,1.081,.24*s],[.241,1.038,.197*s],.005)
 }
 oval(brass,.356,1.115,.218,.029,.023,.029)
 tube(steel,[.508,.598,.049],[.713,.678,.079],.007)
 oval(steel,.725,.69,.079,.063,.048,.048)
 oval(linen,.764,.69,.079,.029,.045,.045)
 // Handwoven open basket, with alternating warp and a bound rim.
 for(const s of [-1,1]){
   tube(steel,[front,R,s*.066],[.699,.75,s*.113],.005)
   tube(leather,[.427,1.044,s*.123],[.512,.99,s*.14],.009)
 }
 const sq=x=>Math.sign(x)*Math.pow(Math.abs(x),.64)
 function reed(t,h,offset=0){
   return [.671+(.128+.036*h+offset)*sq(cos(t)),.755+.245*h,(.157+.048*h+offset)*sq(sin(t))]
 }
 for(let k=0;k<32;k++)tube(wicker,reed(k*tau/32,0),reed(k*tau/32,1),.004,.004,6)
 for(let k=0;k<=22;k++){
   const outline=Array.from({length:64},(_,i)=>reed(i*tau/64,k/22,.003*cos(PI*(i/2+k))))
   wire(k%3===0?cane:wicker,outline,k===22||!k?.009:.0058,84,true,6)
 }
 geo(wicker,new T.BoxGeometry(.224,.018,.278),.673,.759,0)
 // Botanical stems are individual, tapered leaves gathered around small
 // cream and peach garden roses with folded petals in successive whorls.
 const sage=mat(0x698043,.78,0),pine=mat(0x365734,.83,0)
 const flowers=[mat(0xffedcd,.79,0),mat(0xf9b799,.73,0),mat(0xe5935d,.77,0)]
 let seed=2197
 const rand=()=>(seed=seed*16807%2147483647)/2147483647
 function leaf(m,p,t,tilt,len,width){
   const g=new T.SphereGeometry(1,8,5)
   g.scale(width,len,.0045).translate(0,len*.79,0).rotateX(tilt).rotateY(t)
   geo(m,g,...p)
 }
 for(let i=0;i<20;i++){
   const a=i*2.39996,r=Math.sqrt((i+.5)/20)
   const b=[.669+.165*r*sin(a),1.202-.175*r*r+.057*rand(),.186*r*cos(a)]
   const root=[.674,.841,0]
   tube(pine,root,b,.0032,.002,5)
   const joint=vec(root).lerp(vec(b),.77).toArray()
   for(let k=0;k<5;k++)leaf(k%2?sage:pine,joint,a+(rand()-.5)*2.63,.48+rand()*1.48,.041+rand()*.036,.012+.016*rand())
   if(i%4===3)continue
   const tint=flowers[i%5<3?0:i%5-2]
   const w=.8+rand()*.36
   for(let j=0;j<12;j++)leaf(tint,b,j*2.39996+a,.26+.103*j,.023*w,.019*w)
   oval(brass,...b,.012,.038,.012,0,9)
 }
 const shade=new T.ShaderMaterial({transparent:true,depthWrite:false,
   vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 v;void main(){gl_FragColor=vec4(.006,.004,.002,.62*pow(max(0.,1.-dot(v,v)),2.));}'
 })
 function shadow(x,z,w,h){geo(shade,new T.PlaneGeometry(w,h).rotateX(-PI/2),x,.003,z)}
 shadow(0,0,2.41,.72)
 for(const x of [rear,front])shadow(x,0,.434,.172)
 shadow(-.419,-.263,.148,.101)
 for(const [material,pieces] of parts){
   const m=new T.Mesh(mergeGeometries(pieces),material)
   if(material!==shade){
     m.castShadow=m.receiveShadow=true
     m.userData.action='cycling';targets.push(m)
   }
   bike.add(m)
 }
 // Wheel interiors are selectable even between the spokes.
 const hit=new T.MeshBasicMaterial({visible:false,side:T.DoubleSide})
 for(const x of [rear,front]){
   const m=new T.Mesh(new T.CircleGeometry(.326,24),hit)
   m.position.set(x,R,0);m.userData.action='cycling'
   bike.add(m);targets.push(m)
 }
 scene.add(bike)
 for(const x of [-.62,-.17,.31,.68]){
   const p=bike.localToWorld(new T.Vector3(x,0,0))
   obstacles.push([p.x,p.z,.446])
 }
 return {targets,obstacles}
}
