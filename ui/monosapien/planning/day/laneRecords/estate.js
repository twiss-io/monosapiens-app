import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {surface,plaster} from './surfaces.js'
import {notice} from './architecture.js'
import {hangSilk} from './silk.js'
import {moulding,crystalMaterial,contactShadow} from './exhibits.js'
import {makeInscription} from './inscriptions.js'
import {makeDesk} from './desk.js'
import {vista} from './veranda.js'
import {wellness} from './wellness.js'
import {skyline} from './skyline.js'
import {bicycle} from './bicycle.js'
import {seating,leisure} from './seating.js'
import {furnish} from './furnish.js'
import {privateRooms} from './atelier.js'
import {salons} from './salons.js'

const {PI,cos,sin}=Math
// Window arc, wall bays in the same spacing as Learning, table, garden.
const plans={
 Identity:[-1.61,-.33,[0,-3,1,2],[-2.54,-2.15,.36],[-1,-9,.87,2],.16,[1,.95,.92]],
 Health:[-1.62,.34,[1,-3,2,3],[2.41,-1.67,-.43],[-2.37,-9.24,1.04,.18],.24,[1.15,1.2,1.21]],
 Time:[-1.65,.31,[-3,1,2,3],[.77,-1.17,-.25],null],
 People:[-1.6,-.31,[0,1,-3,2],null,[-2,-8.45,1.05,2.2],.2,[1,.87,.74]],
 Career:[-2.23,-.96,[-1,0,1,2],[-3.38,-1.68,.72],[-1.8,-9.45,1.11,-1],.015,[.97,.95,1]],
 Brand:[-.96,.31,[-2,1,2,-3],[-1.21,-.28,.15],[2.78,-9.4,.91,3],-.2,[1.32,1.26,1.2]],
 Business:[-1.63,.96,[-3,2,3,-4],null,null],
 Finance:[-1.59,-.32,[0,-3,1,2],[-.86,-.98,.21],null],
 Lifestyle:[-2.22,.95,[2,-4,3,4],null,null,0,'ocean'],
 Legacy:[-1.57,.32,[1,-3,2,-4],null,[1.87,-10.77,1.04,2.2],-.21,[1.39,1.37,1.24]]
}
export function makeRealm(scene,name,original,valley){
 if(document.documentElement.hasAttribute('data-concept')){
   const concept=['Identity','Time','Health'].includes(name)
     ?privateRooms(scene,name.toLowerCase(),original,valley):salons(scene,name,original,valley)
   if(concept)return concept
 }
 const [start,end,bays,table,tree,sun,hue]=plans[name]
 const angle=(start+end)/2,water=['Health','Identity','Lifestyle','Legacy'].includes(name)
 const targets=[],obstacles=[],cards=[]
 const {planting,mirror}=vista(scene,original,valley,{angle,extent:end-start,tree,water,sun,hue})
 if(!tree&&name!=='Lifestyle')skyline(scene)
 const groups=new Map()
 const at=(a,r,h)=>[r*sin(a),h,-r*cos(a),-a]
 const add=(geo,m,x=0,y=0,z=0,a=0)=>{
   geo.rotateY(a);geo.translate(x,y,z)
   if(!groups.has(m))groups.set(m,[])
   groups.get(m).push(geo.index?geo.toNonIndexed():geo)
 }
 const box=(w,h,d,m,x,y,z,a=0)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,a)
 const arc=(r,h,y,m,left=-PI,right=PI)=>{
   if(right>left)add(new T.CylinderGeometry(r,r,h,Math.ceil(48*(right-left)),1,true,PI-right,right-left),m,0,y,0)
 }
 const ring=(low,r,y,m)=>add(new T.RingGeometry(low,r,224).rotateX(-PI/2),m,0,y,0)
 const bronze=surface('vec3 n=normalize(cross(dFdx(P),dFdy(P)));vec3 R=reflect(-V,n);float s=.13+.09*N(P.xy*183.)+.08*sin(R.y*17.)+.24*gauss((R.y-.32)*8.)+.34*gauss((R.x+.55)*13.);gl_FragColor=vec4(vec3(.55,.443,.32)*s+white*.21*fres(dot(V,n)),1.);')
 const dark=surface('float f=fb((P.xz+P.y)*vec2(.67,1.7));gl_FragColor=vec4(vec3(.012,.011,.012)*(.64+1.04*f)+warm*.016*fall((P.y-4.)*4.),1.);')
 const walnut=surface('vec2 uv=vec2(P.x+.35*P.z,P.y+.13*P.z);float v=fb(uv*vec2(53.,1.4)+.64*fb(uv*vec2(3.,1.)));float l=fall((P.y-.15)*5.)+.85*fall((P.y-3.86)*4.);gl_FragColor=vec4(mix(vec3(.014,.008,.006),vec3(.102,.061,.031),v)*(.6+.61*l+.11*N(uv*160.)),1.);')
 const light=new T.MeshBasicMaterial({color:new T.Color(3.3,2.51,1.67)})
 const linen=plaster(0)
 const silken=['Identity','Career','Brand','Time'].includes(name)
 const crystal=crystalMaterial()
 // Deep window reveals. Use Learning's actual plaster, moulding profiles,
 // silhouette and spotlight positions. Leave the centre open for movement.
 for(const [l,r] of [[-2.95,start],[end,2.95]]){
   arc(6.4,4.98,2.48,linen,l,r)
   for(const [rad,h,y,m] of [[6.355,.085,.043,bronze],[6.33,.028,.095,dark],[6.34,.024,.13,bronze],[6.3,.051,3.89,bronze],[6.32,.133,4,dark]])arc(rad,h,y,m,l,r)
   for(let i=-4;i<=4;i++){
     if(i*.64<l||i*.64>r)continue
     for(const [radius,height,y,m] of [[.113,.059,3.95,bronze],[.09,.034,3.924,dark],[.067,.014,3.902,light]])
       add(new T.CylinderGeometry(radius,radius,height,24),m,...at(i*.64,6.04,y))
   }
 }
 const sill=water?.081:.25
 arc(6.35,sill,sill/2,walnut,start,end)
 arc(6.3,.03,sill,bronze,start,end)
 arc(6.35,1.07,4.47,walnut)
 arc(6.34,.055,3.91,bronze,start,end)
 for(const a of [start,end]){
   box(.28,4.42,.42,walnut,...at(a,6.326,2.21))
   box(.027,3.9,.023,bronze,...at(a,6.10,1.95))
 }
 const louvres=name==='Time'?10:name==='Health'?4:silken?2:6
 for(let n=1;n<=louvres;n++){
   for(const [edge,s] of [[start,1],[end,-1]])box(.057,3.9,.212,walnut,...at(edge+s*n*.022,6.338,1.95))
 }
 const count=Math.ceil((end-start)*(water?1.25:2.8))
 for(let i=1;i<count;i++){
   const a=start+(end-start)*i/count
   box(.056,3.95,.135,bronze,...at(a,6.36,1.98))
 }
 ring(5.72,6.63,3.985,dark)
 arc(5.735,.15,4.05,bronze)
 arc(5.73,.019,4.13,light)
 ring(silken?2.36:1.78,6.57,4.89,walnut)
 arc(silken?2.36:1.78,.14,4.82,bronze)
 ring(.001,silken?2.37:1.79,4.878,new T.MeshBasicMaterial({color:new T.Color(.92,.873,.788),side:T.DoubleSide}))
 if(silken)hangSilk(scene,true)
 else{
   const n=180
   for(let i=0;i<n;i++)box(.041,.098,3.92,walnut,...at(i*PI*2/n,3.79,4.83))
 }
 // A real return door, with the same small type and reveal as the court.
 box(2.58,4.97,.12,dark,0,2.485,6.38)
 for(const side of [-1,1]){
   box(1.12,3.86,.06,walnut,side*.58,1.93,6.29)
   box(.067,3.94,.205,bronze,side*1.16,1.97,6.255)
   box(.021,.65,.079,bronze,side*.126,1.18,6.22)
 }
 const exit=new T.Mesh(new T.PlaneGeometry(2.38,3.92),new T.MeshBasicMaterial({visible:false}))
 exit.position.set(0,1.96,6.17);exit.rotation.y=PI;exit.userData.action='exit';scene.add(exit);targets.push(exit)
 const label=new T.Mesh(new T.PlaneGeometry(1.91,.477),notice('Memory Lane'))
 label.position.set(0,2.12,6.226);label.rotation.y=PI;scene.add(label)
 for(const [i,bay] of bays.entries()){
   const a=bay*.64
   const slot=makeInscription(name,i),mount=new T.Group()
   mount.position.set(...at(a,6.11,name==='Career'?1.49+i*.23:1.81).slice(0,3));mount.rotation.y=-a
   mount.add(contactShadow(1.60,1.92),moulding(1.60,1.92,crystal),slot.plane)
   scene.add(mount);targets.push(slot.plane);cards.push(slot)
 }
 for(const [material,geos] of groups){
   const mesh=new T.Mesh(mergeGeometries(geos),material)
   scene.add(mesh);geos.forEach(g=>g.dispose())
 }
 const desk=table?makeDesk(name):['Legacy','Lifestyle'].includes(name)?leisure(scene,name):seating(scene,name)
 if(name==='Lifestyle'){
   const bike=bicycle(scene);targets.push(...bike.targets);obstacles.push(...bike.obstacles)
 }
 if(table){
   let [x,z,a]=table
   desk.group.position.set(x,0,z);desk.group.rotation.y=a;scene.add(desk.group)
   for(const d of [-.72,0,.72])obstacles.push([x+cos(a)*d,z-sin(a)*d,.81])
 }else obstacles.push(...desk.obstacles)
 targets.push(...desk.targets)
 if(name==='Health'){
   const club=wellness(scene)
   targets.push(...club.targets);obstacles.push(...club.obstacles)
 }
 const fittings=furnish(scene,name,{bronze,walnut,dark,light})
 if(fittings.glass){
   // Do not render two planar reflections recursively.
   let reflecting=false
   for(const surface of [mirror,fittings.glass]){
     const reflect=surface.onBeforeRender
     surface.onBeforeRender=function(...args){
       if(reflecting)return
       reflecting=true
       try{reflect.apply(this,args)}finally{reflecting=false}
     }
   }
 }
 targets.push(...fittings.targets);obstacles.push(...fittings.obstacles)
 // In the circular rooms the window moves. Keep the key on its opening and
 // balance the cool sky with the colour returned by the floor and timber.
 const [skyTone,bounce,rim,power]={
   Identity:[0xe3ebff,0xba9178,0xffddb9,2.09],
   Health:[0xd4edff,0x84a5a4,0xffefd4,2.46],
   Time:[0xbcd7ff,0xa38161,0xf8d7ac,1.89],
   People:[0xeddef0,0xc58d72,0xffcd96,1.88],
   Brand:[0xcbd6f5,0xae745b,0xffe6ca,1.96],
   Finance:[0xd8e7ff,0xb69070,0xffecd4,2.22],
   Lifestyle:[0xd9f1ff,0xf1b88f,0xffdfb9,2.5],
   Legacy:[0xe0ecf6,0xd3ac87,0xffe8c3,2.4]
 }[name]||[0xfff5e4,0xae9582,0xffefd6,2.32]
 const sky=new T.HemisphereLight(skyTone,bounce,['Legacy','Lifestyle'].includes(name)?1.64:1.26)
 const key=new T.DirectionalLight(rim,power)
 key.position.set(...at(angle+(sun||0),6.3,5.82).slice(0,3));key.castShadow=true
 Object.assign(key.shadow.camera,{left:-8,right:8,bottom:-8,top:8,near:.2,far:23})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.mapSize.setScalar(1024);key.shadow.bias=-.00038;key.shadow.normalBias=.013
 const fill=new T.DirectionalLight(0xffe5c4,.61)
 fill.position.set(...at(angle+PI*.81,4.6,3.7).slice(0,3))
 scene.add(sky,key,fill)
 function show(rows=[],focus=-1){
   desk.show(rows)
   cards.forEach((card,i)=>{
     const row=rows[i]
     card.plane.userData=row?{index:i,action:'archive'}:{action:'add'}
     card.paint(row,focus===i)
   })
 }
 show()
 function dispose(){
   const geometries=new Set(),materials=new Set([walnut,bronze,dark,light,linen])
   scene.remove(planting,mirror)
   if(fittings.glass){
     fittings.glass.removeFromParent()
     fittings.glass.geometry.dispose()
     fittings.glass.dispose()
   }
   scene.traverse(m=>{
     if(m.geometry)geometries.add(m.geometry)
     if(m.material)for(const item of [].concat(m.material))materials.add(item)
   })
   for(const m of materials){m.map?.dispose();m.dispose()}
   for(const g of geometries)g.dispose()
   mirror.geometry.dispose();mirror.dispose();key.shadow.dispose();scene.clear()
 }
 return {targets,obstacles,show,dispose,plaque:i=>cards[i]?.plane.getWorldPosition(new T.Vector3()),
   update(dt,t){
     key.intensity=power+.061*sin(t*.32)+.018*sin(t*.71)
     cards.forEach(card=>card.update(dt))
     fittings.update?.(t)
   }}
}
