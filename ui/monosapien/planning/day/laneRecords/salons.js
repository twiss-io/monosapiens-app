// Opt-in interior studies. Every object remains in world space, including
// the records. The room's original dashboard and storage stay in charge.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {notice} from './architecture.js'
import {makeInscription} from './inscriptions.js'
import {makeDesk} from './desk.js'
import {vista} from './veranda.js'
import {skyline} from './skyline.js'
import {bicycle} from './bicycle.js'
import {leisure} from './seating.js'
import {dining,studio,library,terrace} from './salonInteriors.js'
import {pavilion,familyPrint} from './familyArchive.js'
import {surface} from './surfaces.js'

const {PI,sin,cos,hypot}=Math
const interiors={People:dining,Brand:studio,Finance:library,Lifestyle:terrace,Legacy:pavilion}
// Skylight, indirect bounce from the floor, key and practical emitter.
const temperatures={
 People:[0xc4cfee,0xbb795d,0xffdfb7,[3.2,1.65,.68]],
 Brand:[0xc6d3ed,0x944b39,0xffe7c2,[3.1,1.88,1.02]],
 Finance:[0xcbddee,0xb89069,0xffecd3,[2.4,1.48,.79]],
 Lifestyle:[0xd6e8ff,0xe2ac86,0xffdfb7,[4,2.44,1.11]],
 Legacy:[0xe0ecf7,0xb79574,0xffe6be,[2.33,1.55,.88]]
}
export function salons(scene,name,garden,valley){
 if(!Object.hasOwn(interiors,name))return
 const outdoor=name==='Lifestyle',legacy=name==='Legacy',dinner=name==='People',broadcast=name==='Brand'
 const {planting,mirror}=vista(scene,garden,valley,{
   angle:0,extent:2.5,water:legacy||outdoor,sun:legacy?.148:.26,
   tree:legacy?[3.97,-12.1,1.07,1.8]:dinner?[-3.25,-10,.85,1.35]:null,
   hue:legacy?[1.12,1.1,.98]:dinner?[.48,.32,.31]:outdoor?'ocean':null
 })
 if(name==='Finance')skyline(scene)
 const mats=new Set(),parts=new Map(),targets=[],cards=[],obstacles=[],updates=[]
 let seed=12
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const mat=(color,roughness=.56,metalness=.04,props={})=>{
   const m=new T.MeshStandardMaterial({color,roughness,metalness,...props})
   mats.add(m);return m
 }
 const gold=mat(0xd3a16c,.27,.79),black=mat(0x211f1f,.39,.44),stone=mat(0xbdb09d,.77),paper=mat(0xeee1c9,.72)
 const [skyTint,bounce,keyTint,emitter]=temperatures[name]
 // The glass bends a proxy of the window mullions and reflects the coves.
 // The actual scene behind the glass still comes through by alpha blending.
 const glass=new T.ShaderMaterial({
   transparent:true,depthWrite:false,side:T.FrontSide,
   vertexShader:`
     varying vec3 paneNormal,world;
     void main(){
       world=(modelMatrix*vec4(position,1.)).xyz;
       paneNormal=mat3(modelMatrix)*normal;
       gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
     }`,
   fragmentShader:`
     varying vec3 paneNormal,world;
     void main(){
       vec3 n=normalize(paneNormal),v=normalize(cameraPosition-world);
       vec3 r=reflect(-v,n),t=refract(-v,n,1./1.50);
       float f=pow(1.-clamp(dot(n,v),0.,1.),4.);
       float rail=exp(-30.*abs(r.y-.21));
       float window=exp(-22.*abs(fract(2.8*t.x+.095*world.x)-.5));
       vec3 c=vec3(.14,.20,.23)+vec3(.49,.54,.63)*f+vec3(1.,.72,.44)*rail+vec3(.46,.49,.51)*window;
       gl_FragColor=vec4(c,.072+.46*f+.22*rail+.12*window);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`
 })
 mats.add(glass)
 const glow=new T.MeshBasicMaterial({color:new T.Color(...emitter),side:T.DoubleSide})
 const wood=mat(dinner?0x6b311f:legacy||outdoor?0xb78451:0x75503b,.44)
 wood.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 grainP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ngrainP=position;')
   s.fragmentShader='varying vec3 grainP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec3 p=grainP;
     float u=(p.z+.04*p.x+p.y*.31)*162.+1.5*sin(2.6*p.x+1.25*p.z)+.56*sin(9.*p.x+p.z);
     diffuseColor.rgb*=.95+.11*sin(u)+.045*sin(u*3.6)+.06*sin(u*.14);
   `)
 }
 function put(geo,m,x,y,z,ry=0,rx=0,rz=0){
   geo.rotateX(rx);geo.rotateZ(rz);geo.rotateY(ry);geo.translate(x,y,z)
   if(!parts.has(m))parts.set(m,[])
   parts.get(m).push(geo.index?geo.toNonIndexed():geo)
 }
 const box=(m,w,h,d,x,y,z,a=0,r=0)=>put(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z,a)
 const disc=(m,r,h,x,y,z,t=r)=>put(new T.CylinderGeometry(t,r,h,32),m,x,y,z)
 const ball=(m,r,x,y,z,h=r,d=r)=>put(new T.SphereGeometry(r,18,12).scale(1,h/r,d/r),m,x,y,z)
 const ring=(m,r,w,x,y,z,rx=0,ry=0)=>put(new T.TorusGeometry(r,w,8,68),m,x,y,z,ry,rx)
 function rod(m,r,start,end){
   const a=new T.Vector3(...start),b=new T.Vector3(...end),v=b.clone().sub(a),mid=a.lerp(b,.5)
   const g=new T.CylinderGeometry(r,r,v.length(),10)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()))
   put(g,m,mid.x,mid.y,mid.z)
 }
 function hit(action,w,h,d,x,y,z,a=0){
   const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({visible:false}))
   mesh.position.set(x,y,z);mesh.rotation.y=a;mesh.userData.action=action;targets.push(mesh);scene.add(mesh)
 }
 const block=(x,z,r)=>obstacles.push([x,z,r])
 // Batch the soft contact footprints and lamp spill with other room meshes.
 // These masks also work over the custom planar reflector, which cannot
 // receive the directional shadow map.
 const shadow=surface(`
   vec2 q=UV*2.-1.;
   float a=max(0.,1.-dot(q,q));
   gl_FragColor=vec4(.008,.005,.004,.52*a*a);`,{},{transparent:true,depthWrite:false,side:T.FrontSide})
 const spill=surface(`
   vec2 q=UV*2.-1.;
   float a=max(0.,1.-dot(q,q));
   gl_FragColor=vec4(1.,.53,.22,.32*a*a/(1.+5.*dot(q,q)));`,{},{transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide})
 const contact=(x,z,w,d,y=.004,a=0)=>put(new T.PlaneGeometry(w,d),shadow,x,y,z,a,-PI/2)
 const wash=(x,y,z,w,h,angle=0)=>put(new T.PlaneGeometry(w,h),spill,x,y,z,angle)
 const light=(x,y,z,power,color=0xffbd7a,distance=6)=>{
   const source=new T.PointLight(color,power,distance,2)
   source.position.set(x,y,z);scene.add(source)
 }
 function frame(x,y,z,a,scale,lean=0){
   const item=legacy?familyPrint(cards.length,valley.image):makeInscription(name,cards.length)
   const root=new T.Group()
   root.position.set(x,y,z);root.rotation.order='YXZ';root.rotation.y=a;root.rotation.x=lean
   const surface=new T.Mesh(new T.BoxGeometry(1.51,1.83,.05),gold)
   surface.position.z=-.035
   root.add(surface,item.plane);root.scale.setScalar(scale);scene.add(root)
   if(item.mount)root.add(item.mount)
   cards.push(item);targets.push(item.plane)
 }
 function fixture(obj){
   targets.push(...obj.targets)
   obstacles.push(...obj.obstacles)
   if(obj.show)updates.push(obj.show)
 }
 function desk(x,z,yaw=0){
   const table=makeDesk(name)
   table.group.position.set(x,0,z);table.group.rotation.y=yaw;scene.add(table.group)
   for(const i of [-.75,0,.75])block(x+cos(yaw)*i,z-sin(yaw)*i,.83)
   updates.push(table.show);targets.push(...table.targets)
 }
 function label(text,x,y,z,a=0,w=1.6){
   const mesh=new T.Mesh(new T.PlaneGeometry(w,w*.25),notice(text))
   mesh.rotation.y=a;mesh.position.set(x,y,z);scene.add(mesh)
 }
 const back=5.68
 box(black,12,.07,12,0,-.043,0)
 box(wood,11.9,4.65,.19,0,2.325,back+.09)
 box(black,2.74,3.91,.16,0,1.955,back-.05)
 for(const side of [-1,1]){
   box(wood,1.19,3.72,.06,.619*side,1.86,back-.16)
   box(gold,.026,.78,.082,.119*side,1.1,back-.22)
   box(glow,.016,3.76,.014,1.25*side,1.88,back-.15)
 }
 hit('exit',2.5,3.7,.1,0,1.85,back-.29)
 label('The Atrium',0,2.1,back-.21,PI,1.8)
 const layout=interiors[name]({mat,put,box,disc,ring,ball,rod,light,hit,block,contact,wash,frame,desk,label,random,wood,stone,gold,black,glow,glass,paper,valley})
 if(outdoor){fixture(leisure(scene,name));fixture(bicycle(scene))}
 for(const [m,geos] of parts){
   const mesh=new T.Mesh(mergeGeometries(geos),m)
   mesh.castShadow=mesh.receiveShadow=m!==glow&&!m.transparent
   scene.add(mesh);geos.forEach(g=>g.dispose())
 }
 parts.clear()
 const sun=new T.DirectionalLight(keyTint,broadcast?.53:dinner?1.25:2.5)
 sun.position.set(-3.42,6.6,-4.9);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-8,right:8,bottom:-8,top:8,near:.1,far:25})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.setScalar(1024);sun.shadow.bias=-.00044;sun.shadow.normalBias=.012
 const fill=new T.HemisphereLight(skyTint,bounce,broadcast?.55:dinner?.95:1.68)
 scene.add(sun,fill)
 function show(rows=[],focus=-1){
   updates.forEach(f=>f(rows))
   cards.forEach((c,i)=>{
     c.plane.userData=rows[i]?{action:'archive',index:i}:{action:'add'}
     c.paint(rows[i],i===focus)
   })
 }
 show()
 function walk(p,dx,dz){
   p.x+=dx;p.z+=dz
   if(p.z>5.04&&Math.abs(p.x)<.95)return true
   for(const [x,z,r] of obstacles){
     const d=hypot(p.x-x,p.z-z)||.0001
     if(d<r){p.x=x+(p.x-x)*r/d;p.z=z+(p.z-z)*r/d}
   }
   p.x=T.MathUtils.clamp(p.x,-layout.width,layout.width)
   p.z=T.MathUtils.clamp(p.z,-layout.depth,5.05)
 }
 function dispose(){
   scene.remove(planting,mirror)
   scene.traverse(o=>{
     if(o.geometry)o.geometry.dispose()
     if(o.material)for(const m of [].concat(o.material))mats.add(m)
   })
   for(const m of mats){m.map?.dispose();m.dispose()}
   mirror.geometry.dispose();mirror.dispose();sun.shadow.dispose();scene.clear()
 }
 return {targets,obstacles,show,walk,dispose,entry:layout.entry,floor:layout.floor,
   plaque:i=>cards[i]?.plane.getWorldPosition(new T.Vector3()),
   update(dt,t){
     // Vary the intensity only. The static shadow map can stay cached.
     if(outdoor||legacy)sun.intensity=2.5+.083*sin(.37*t)+.035*sin(.71*t)
     cards.forEach(c=>c.update(dt))
   }}
}
