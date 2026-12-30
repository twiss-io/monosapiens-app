import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {dusk} from './careerSky.js'
import {galleryMaterials,reflection} from './careerMaterials.js'
import {careerExhibit} from './careerExhibit.js'
import {notice} from './architecture.js'
import {surface} from './surfaces.js'

// Each room view is the same scene. A long lens takes the whole flight in
// from the opposite bank. Walking mode stays between the glass handrails.
const {PI,sin,cos,atan,hypot,min,max}=Math
const clamp=(x,a,b)=>max(a,min(x,b))
const rise=2.45,steps=14,run=4.62
const flights=[-12.64,-4.15,5.81]
const levels=[
 [-16.8,flights[0],-14.55],
 [flights[0]+run,flights[1],-6.14],
 [flights[1]+run,flights[2],3.38],
 [flights[2]+run,16.8,11.92]
]
const floor=x=>flights.reduce((h,start)=>h+rise*clamp((x-start)/run,0,1),0)

export function makeCareer(scene,original){
 const targets=[],exhibits=[],groups=new Map()
 const {metal,dark,slate,plaster,walnut,tread,satin,leather,glass,glow,trim}=galleryMaterials()
 const mirror=reflection(scene)
 dusk(scene,.56)
 function add(m,g,x,y,z,a=0){
   if(!groups.has(m))groups.set(m,[])
   if(a)g.rotateZ(a)
   g.translate(x,y,z)
   groups.get(m).push(g.index?g.toNonIndexed():g)
 }
 const box=(m,x,y,z,w,h,d,a=0)=>add(m,new T.BoxGeometry(w,h,d),x,y,z,a)
 function hit(x,y,z,w,h,action,yaw=0){
   const obj=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({visible:false}))
   obj.position.set(x,y,z);obj.rotation.y=yaw;obj.userData={action}
   targets.push(obj);scene.add(obj)
   const sign=new T.Mesh(new T.PlaneGeometry(1.74,.435),notice(action==='exit'?'Memory Lane':'Work  ↗'))
   sign.position.set(x,action==='exit'?1.91:3*rise+1.54,z)
   sign.rotation.y=yaw;sign.translateZ(.012)
   // Sign text is legible from the landing. In the wide view the
   // global room switcher already identifies the destination.
   sign.onBeforeRender=(_renderer,_scene,camera)=>{
     sign.material.opacity=1-T.MathUtils.smoothstep(camera.position.z,3,8)
   }
   scene.add(sign)
   if(action==='work')box(surface('if(cameraPosition.z>5.)discard;gl_FragColor=vec4(.021,.015,.013,1.);'),x,sign.position.y,z-.018,1.12,.41,.032)
 }
 // Floor plates and clear glass with fine cap rails on both sides.
 function rail(left,width,base,dy,z){
   const h=1.014
   const length=hypot(width,dy),a=atan(dy/width),x=left+width/2,y=base+dy/2
   const count=Math.ceil(width/1.68)
   for(let j=0;j<count;j++){
     const panel=new T.PlaneGeometry(width/count-.01,h)
     const vertex=panel.attributes.position
     for(let i=0;i<4;i++)vertex.setY(i,vertex.getY(i)+vertex.getX(i)*dy/width)
     add(glass,panel,left+width*(j+.5)/count,base+dy*(j+.5)/count+.5*h,z)
     box(metal,left+width*j/count,base+dy*j/count+h/2,z,.012,h,.023)
   }
   box(metal,x,y+h,z,length,.025,.031,a)
   box(metal,x,y+.036,z,length,.046,.044,a)
 }
 for(let i=0;i<levels.length;i++){
   const [lo,hi,target]=levels[i]
   const x=(lo+hi)*.5,w=hi-lo,y=i*rise
   box(tread,x,y-.109,0,w,.218,5.04)
   box(dark,x,y-.307,0,w,.19,5.)
   box(metal,x,y-.394,0,w,.045,5.04)
   box(trim,x,y-.36,2.522,w,.032,.012)
   rail(lo,w,y,0,2.45)
   // Each landing holds a photo, model or award at real viewing height.
   const width=[3.38,3.84,5.21,2.84][i]
   const centre=i===2?3.15:target
   const wallHeight=i===0?15.8:2.98
   box(i===0?walnut:plaster,centre,y+wallHeight/2,-1.58,width,wallHeight,.41)
   box(metal,centre,y+.052,-1.34,width,.104,.076)
   box(trim,centre,y+.129,-1.34,width,.012,.016)
   if(i>0)box(metal,centre,y+wallHeight,-1.58,width+.024,.042,.46)
   if(i===1||i===3){
     const size=i===1?2.13:1.56
     for(const end of [-1,1])box(dark,centre+end*size*.42,y+.094,-.72,.035,.188,.48)
     box(metal,centre,y+.176,-.72,size,.045,.51)
     for(let j=0;j<8;j++)add(leather,new RoundedBoxGeometry(size/8-.005,.23,.52,3,.05),centre+size*((j+.5)/8-.5),y+.312,-.72)
   }
   exhibits.push(careerExhibit(scene,i,target,y,{add,box,targets,metal,trim,dark,glow,satin,glass,walnut}))
   if(i===3)continue
   const length=hypot(run,rise),a=atan(rise/run),cx=hi+run*.5
   box(dark,cx,y+rise*.5-.198,0,length,.35,5.,a)
   box(metal,cx,y+rise*.5-.391,0,length,.032,5.04,a)
   box(trim,cx,y+rise*.5-.36,2.522,length,.032,.012,a)
   const dr=rise/steps,ds=run/steps
   for(let k=0;k<steps;k++){
     const s=hi+k*ds,t=y+(k+1)*dr
     box(tread,s+ds*.5,t-dr*.64,0,ds+.001,dr*1.28,5.04)
     box(metal,s+.009,t-.016,0,.056,.029,5.052)
     box(trim,s-.009,t-.033,0,.023,.018,5.054)
     box(glow,s+ds*.5,t-.035,2.526,ds,.036,.018)
   }
   for(const z of [-2.42,2.45])rail(hi,run,y,rise,z)
 }
 // The low wing is solid joinery. The two upper landings cantilever
 // across the bay view. Small bronze seams catch reflected light.
 box(walnut,-6.08,1,0,3.87,1.98,4.95)
 for(let j=0;j<14;j++) {
   const h=rise*j/14-.18
   if(h>0)box(walnut,flights[0]+run*(j+.5)/14,h/2,0,run/14,h,4.95)
 }
 for(let j=0;j<4;j++)box(trim,-10.89+j*1.96,.019,2.49,.69,.028,.032)
 box(slate,0,-.335,-1.47,46,.452,8.58)
 box(metal,0,-.076,2.818,44,.102,.029)
 box(trim,0,-.125,2.824,44,.019,.018)
 // Rear plane of the building. The narrow mullions and tall stone piers
 // run continuously behind the stairs to make ascent perceptible.
 for(const x of [-18,-12,-7.8,-1.3,5.51,8.85]){
   box(slate,x,8.,-5.76,1.02,16.4,.98)
   box(metal,x+.522,8.,-5.33,.024,16.,.057)
 }
 for(let j=-9;j<=9;j++){
   if(j!==8&&j!==6)box(dark,2.165*j,7.96,-6,.046,16.2,.14)
 }
 for(const y of [2.64,10.89,15.52])box(dark,0,y,-6,44,.042,.1)
 box(dark,0,15.65,-6,43,.6,.67)
 box(walnut,0,15.99,11,43,.24,38)
 box(dark,0,15.42,-5.18,43,.33,1.49)
 box(trim,0,15.36,-4.418,43,.025,.026)
 box(dark,0,15.61,25.63,43,.52,.67)
 box(trim,0,15.41,25.26,43,.026,.034)
 // The near wall cuts away only while the camera is outside the building.
 const mullion=surface('if(cameraPosition.z>24.5)discard;gl_FragColor=vec4(.021,.015,.013,1.);')
 for(let i=-7;i<=7;i++)box(mullion,i*2.42,7.8,25.4,.087,16.1,.13)
 box(mullion,0,.23,25.35,34.29,.49,.26)
 box(mullion,0,.49,25.35,34.29,.048,.33)
 box(mullion,0,7.68,25.35,34.29,.076,.13)
 for(const s of [-1,1]){
   box(slate,17.9*s,7.8,.79,1.91,16.1,4.44)
   for(let k=0;k<9;k++)box(dark,17.1*s,7.8,3.19+k*2.78,.23,16.1,.098)
   for(let k=0;k<2;k++)box(dark,17.1*s,3.17+k*6.63,14.29,.23,.058,22.29)
   box(slate,17.1*s,.23,14.15,.39,.49,22.57)
   box(trim,16.9*s,.48,14.15,.048,.037,22.57)
   box(dark,17.1*s,15.62,14.15,.39,.47,22.57)
   box(trim,16.9*s,15.52,14.15,.048,.037,22.57)
   box(walnut,16.84*s,8,.69,.241,16,4.19)
   for(let j=0;j<16;j++)box(metal,s*16.706,7.95,2.42-j*.143,.016,16,.056)
 }
 // A lit threshold connects daily execution to professional history.
 const top=3*rise
 for(const x of [13.46,16.4]){
   box(slate,x,top+3.37,-1.41,.28,6.9,.74)
   box(metal,x,top+3.18,-1,.214,6.61,.15)
   box(glow,x+(x<15?.095:-.095),top+3.12,-.901,.044,6.262,.051)
 }
 box(metal,14.93,top+6.4,-1.02,3.2,.32,.27)
 box(glow,14.93,top+6.25,-.90,2.8,.038,.051)
 hit(14.93,top+3.16,-.85,2.88,6.32,'work')
 // Ground entrance back to the olive tree.
 box(dark,-16.65,1.93,.71,.15,3.86,2.22)
 for(const z of [-.4,1.82])box(metal,-16.55,1.93,z,.06,3.86,.071)
 for(const z of [.571,.849])box(metal,-16.52,1.25,z,.068,.72,.036)
 box(trim,-16.55,3.85,.71,.039,.031,2.22)
 hit(-16.45,1.91,.71,2.24,3.82,'exit',PI*.5)
 const planting=new T.Group()
 scene.add(planting)
 for(const [x,y,s,a] of [[-11.1,1.32,.72,.68],[-7.5,2.45,.82,-.91],[3.1,4.91,.64,-.06],[10.34,7.35,.99,.23]]){
   if(!original?.maple)break
   const tree=original.maple.clone()
   tree.position.set(x,y+.29,-4.72)
   tree.rotation.y=a
   tree.scale.setScalar(s)
   planting.add(tree)
   box(slate,x,y-.11,-3.96,3.01,.8,3.42)
   box(metal,x,y-.51,-3.96,3.01,.056,3.42)
   box(trim,x,y-.527,-2.24,3.01,.021,.013)
   box(slate,x,y/2,-4.32,.62,y,1.)
 }
 for(const [mat,geos] of groups){
   const mesh=new T.Mesh(mergeGeometries(geos),mat)
   scene.add(mesh);geos.forEach(g=>g.dispose())
 }
 const sun=new T.DirectionalLight(0xffc580,1.16)
 sun.position.set(2,5,-5)
 const fill=new T.DirectionalLight(0xfff1d7,.71)
 fill.position.set(-3,3,4)
 scene.add(sun,fill,new T.HemisphereLight(0x9fbcf1,0xd7a97d,.79))
 const entry={x:-15.28,z:1.08,yaw:PI*.5,pitch:.185}
 function section(aspect=1.78){
   return {x:0,y:5.63,z:32,yaw:0,pitch:0,fov:360/PI*atan(max(9.79,18.08/aspect)/32)}
 }
 function approach(i){
   if(!levels[i])return
   return {x:levels[i][2],z:1.84,yaw:0,pitch:-.02}
 }
 function walk(p,dx,dz){
   const x=clamp(p.x+dx,-16.28,16.31)
   const z=clamp(p.z+dz,.064,2.16)
   if(p.x+dx<-16.33&&z<1.8)return true
   p.x=x;p.z=z
 }
 function show(rows=[],focus=-1){
   exhibits.forEach((item,i)=>item.paint(rows[i],focus===i))
 }
 function dispose(){
   const geos=new Set(),materials=new Set()
   scene.remove(planting,mirror)
   scene.traverse(o=>{
     if(o.geometry&&!o.isSprite)geos.add(o.geometry)
     if(o.material)for(const m of [].concat(o.material))materials.add(m)
   })
   exhibits.forEach(e=>e.dispose())
   for(const m of materials){m.map?.dispose();m.dispose()}
   for(const g of geos)g.dispose()
   mirror.geometry.dispose();mirror.dispose()
   scene.clear()
 }
 show()
 return {targets,obstacles:[],entry,section,approach,walk,show,floor,dispose,
  plaque:i=>exhibits[i]?.position.clone(),
  update(dt,t){
    sun.intensity=1.16+.064*sin(t*.29)
    const labels=document.body.classList.contains('noCards')||!document.querySelector('.roomScene.rich[data-key=career]')?.offsetWidth
    for(const exhibit of exhibits)exhibit.captions(labels)
  }
 }
}
