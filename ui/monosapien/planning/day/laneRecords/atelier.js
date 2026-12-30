// Alternative room studies, only constructed by the concept build.
import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {galleryMaterials,reflection} from './careerMaterials.js'
import {surface} from './surfaces.js'
import {wellness} from './wellness.js'
import {makeDesk} from './desk.js'
import {notice} from './architecture.js'
import {vista} from './veranda.js'

const {PI,cos,sin,hypot}=Math, tau=2*PI
const vector=(...xyz)=>new T.Vector3(...xyz)
const solid=(color,roughness=.44,metalness=.08)=>new T.MeshStandardMaterial({color,roughness,metalness})
export function privateRooms(scene,key,garden,valley){
 if(!document.documentElement.hasAttribute('data-concept'))return
 const targets=[],blocks=[],clear=[],ticks=[],batch=new Map()
 const {dark,metal,walnut,tread,glass,glow,trim,plaster,slate}=galleryMaterials()
 const isClub=key==='health',isClock=key==='time'
 function mesh(geometry,material,x=0,y=0,z=0,action){
   const item=new T.Mesh(geometry,material)
   item.position.set(x,y,z)
   if(action){item.userData.action=action;targets.push(item)}
   scene.add(item);return item
 }
 function add(geometry,material,x,y,z,rx=0,ry=0,rz=0){
   geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
   if(!batch.has(material))batch.set(material,[])
   batch.get(material).push(geometry.index?geometry.toNonIndexed():geometry)
 }
 const box=(mat,x,y,z,w,h,d,ry=0,rz=0)=>add(new T.BoxGeometry(w,h,d),mat,x,y,z,0,ry,rz)
 const disc=(mat,x,y,z,r,h)=>add(new T.CylinderGeometry(r,r,h,72),mat,x,y,z)
 const loop=(mat,x,y,z,r,g,rx=0,ry=0)=>add(new T.TorusGeometry(r,g,8,112),mat,x,y,z,rx,ry)
 const ball=(mat,x,y,z,r)=>add(new T.SphereGeometry(r,40,26),mat,x,y,z)
 const hit=(action,x,y,z,w,h,d)=>mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({visible:false}),x,y,z,action)
 const lamp=(x,y,z,power,d=6,color=0xffc086)=>{
   const lit=new T.PointLight(color,power,d,2);lit.position.set(x,y,z);scene.add(lit)
 }
 const wallX=isClub?5.75:5.25,backZ=6,frontZ=isClub?-12:-5.8
 const entry=isClub?{x:-1.53,z:4.4,yaw:.18,pitch:-.082}:isClock?{x:0,z:4.9,yaw:0,pitch:.101}:{x:.86,z:4.38,yaw:-.14,pitch:.024}
 const hemi=new T.HemisphereLight(isClock?0xb9d3ff:isClub?0xdaf1ff:0xfff0dd,isClub?0x789e9c:0xa78060,isClock?1.05:1.47)
 const sun=new T.DirectionalLight(isClock?0xeacfb1:0xffedcf,isClock?1.36:2.38)
 sun.position.set(isClub?6:-5,6,-4.4);sun.castShadow=true
 Object.assign(sun.shadow.camera,{left:-10,right:10,bottom:-10,top:10,near:.15,far:34})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.setScalar(1024);sun.shadow.bias=-.00029;sun.shadow.normalBias=.014
 scene.add(hemi,sun)
 if(isClub)ticks.push(t=>{sun.intensity=2.38+.066*sin(t*.39)+.028*cos(t*.67)})
 const tools={scene,mesh,hit,blocks,clear,ticks,add,box,disc,loop,ball,lamp,dark,metal,walnut,tread,glass,glow,trim,plaster,slate,targets}
 if(isClub)club(tools,garden,valley)
 else if(isClock)observatory(tools)
 else fitting(tools)
 // The doors open to Memory Lane and the journal on the desk opens the
 // original record. All review, filtering and editing stays in the host.
 box(walnut,0,2.5,6.14,wallX*2,5.3,.28)
 box(dark,0,1.72,5.94,2.55,3.46,.14)
 for(const s of [-1,1]){
   box(walnut,s*.605,1.68,5.82,1.196,3.36,.12)
   box(metal,s*1.26,1.73,5.79,.09,3.46,.21)
   box(metal,s*.17,1.22,5.72,.036,.84,.10)
   box(trim,s*1.19,1.73,5.746,.013,3.46,.01)
 }
 const label=mesh(new T.PlaneGeometry(1.74,.435),notice('Memory Lane'),0,2.1,5.735)
 label.rotation.y=PI
 hit('exit',0,1.72,5.62,2.53,3.4,.13)
 const desk=makeDesk(isClub?'Health':isClock?'Time':'Identity')
 const [x,z,angle]=isClub?[-4.4,-6.3,1.36]:isClock?[3.1,.61,-1.14]:[3.85,2.65,-1.45]
 desk.group.position.set(x,0,z);desk.group.rotation.y=angle
 scene.add(desk.group);targets.push(...desk.targets)
 for(const d of [-.75,0,.75])blocks.push([x+d*cos(angle),z-d*sin(angle),.87])
 for(const [mat,geos] of batch){
   const result=mesh(mergeGeometries(geos),mat)
   result.castShadow=result.receiveShadow=mat.isMeshStandardMaterial
   for(const g of geos)g.dispose()
 }
 batch.clear()
 function walk(p,dx,dz){
   let x=p.x+dx,z=p.z+dz
   if(z>5.38&&Math.abs(x)<1)return true
   if(isClub){
     // Do not step onto the water. Slide around the coping from either side.
     if(x>-.57&&x<4.09&&z<1.86){
       if(p.z>=1.86)z=1.86
       else x=p.x<0?-.57:4.09
     }
   }
   for(const [cx,cz,r] of blocks){
     const distance=hypot(x-cx,z-cz)||.001
     if(distance<r){x=cx+(x-cx)*r/distance;z=cz+(z-cz)*r/distance}
   }
   p.x=T.MathUtils.clamp(x,-wallX+.55,wallX-.55)
   p.z=T.MathUtils.clamp(z,frontZ+.58,5.39)
 }
 return {entry,walk,targets,show:desk.show,update(dt,t){for(const tick of ticks)tick(t)},dispose(){
   for(const fn of clear)fn()
   const materials=new Set(),geos=new Set()
   scene.traverse(node=>{if(node.geometry)geos.add(node.geometry);if(node.material)materials.add(node.material)})
   for(const m of materials){m.map?.dispose();m.dispose()}
   for(const g of geos)g.dispose()
   sun.shadow.dispose();scene.clear()
 }}
}

function club({scene,box,add,hit,lamp,blocks,targets,clear,metal,walnut,dark,plaster,tread,glow,trim},garden,valley){
 const {planting,mirror}=vista(scene,garden,valley,{angle:0,extent:2.5,tree:[-3.67,-14.52,1.36,.9],water:true,sun:.12,hue:[1.06,1.14,1.22]})
 scene.remove(mirror);mirror.geometry.dispose();mirror.dispose()
 const maple=garden.maple.clone();maple.position.set(9.1,.23,-8);maple.rotation.y=-1.72;maple.scale.setScalar(1.51);planting.add(maple)
 const bank=garden.garden.clone()
 bank.scale.setScalar(1.13);bank.position.set(9.1+3.63*1.13,-.23,-8+20.45*1.13);planting.add(bank)
 const moss=surface(`
  vec2 q=P.xz+P.y;
  float n=fb(q*4.)+.21*N(q*102.);
  gl_FragColor=vec4(mix(vec3(.014,.012,.005),vec3(.10,.16,.041),n*n),1.);`)
 add(new T.SphereGeometry(1,44,24).scale(4,3,19),moss,9.43,-2.93,-4)
 clear.push(()=>scene.remove(planting))
 const stone=surface(`
   vec2 p=P.xz;
   float m=fb(p*vec2(.8,6.)+fb(p*.4));
   float bars=sin((p.y-.37*p.x)*4.75+.04*sin(clock*.26));
   vec2 seams=abs(fract(p/vec2(1.59,1.28))-.5);
   float veil=.54+.5*smoothstep(-.56,-.12,bars)*smoothstep(-4.,.5,p.x);
   float v=(.74+.31*m+.21*N(p*146.))*(.48+.52*smoothstep(.0,.002,min(seams.x,seams.y)));
   vec3 c=vec3(.28,.242,.19)*v*veil;
   // The two wet edges pick up animated blue-green pool bounce and a
   // soft window reflection that gets stronger at grazing view angles.
   float edge=abs(abs(p.x-1.775)-2.);
   float wet=exp(-edge*2.7)*(1.-smoothstep(1.3,1.9,p.y));
   float caustic=wave(p*vec2(5.,8.)+vec2(.31,-.36)*clock);
   float dapple=gauss((caustic+sin(4.*p.y+clock*.23)*.52)*6.);
   c+=vec3(.032,.081,.087)*wet*(.73+.69*dapple);
   c+=vec3(.21,.26,.27)*fres(V.y)*(.35+.85*wet)*veil;
   float shade=gauss((p.x+3.5)*.62)*gauss((p.y+1.)*1.76);
   shade+=gauss((p.x+4.48)*1.44)*gauss((p.y+6.23)*.73);
   shade+=gauss((p.x+3.37)*.62)*gauss((p.y+9.31)*.72);
   c*=1.-.66*shade;
   gl_FragColor=vec4(c,1.);`)
 box(stone,-3,-.114,-3,5.6,.217,18)
 box(stone,4.75,-.114,-3,2,.217,18)
 box(stone,1.775,-.114,3.75,3.96,.217,4.5)
 const pool=reflection(scene)
 pool.geometry.dispose();pool.geometry=new T.PlaneGeometry(4,13.54)
 pool.position.set(1.775,-.084,-5.235)
 pool.material.fragmentShader=pool.material.fragmentShader.replace('if(P.z<2.82){','if(false){')
   .replace('vec3 color=vec3(.004,.012,.017)',`
     // Refract a submerged tile bed through the moving surface. The
     // existing reflector supplies the real pavilion above the water.
     vec3 waveNormal=normalize(vec3(.091*d.x,1.,.075*d.y));
     vec3 ray=refract(-v,waveNormal,.75);
     vec2 bed=p+ray.xz*(1.15/max(.1,-ray.y));
     vec2 grout=abs(fract(bed*4.)-.5);
     float tile=smoothstep(.0,.028+min(.11,fwidth(bed.x)),min(grout.x,grout.y));
     float edgeLight=clamp((1.93-abs(p.x-1.775))*1.7,0.,1.);
     float lace=exp(-7.*abs(d.x*1.6+.41*sin(bed.x*8.+bed.y*3.)));
     vec3 color=vec3(.011,.084,.097)*(.73+.27*tile)*(.55+.45*edgeLight)
       +vec3(.043,.107,.102)*lace*(1.-fresnel)`)
   .replace('(.13+.38*fresnel)*(.64+.36*edge)','(.18+.52*fresnel)')
 clear.push(()=>pool.dispose())
 for(const x of [-.225,3.775]){
   box(tread,x,-.136,-5.25,.21,.36,13.5)
   box(trim,x,-.046,-5.25,.236,.018,13.5)
 }
 box(tread,1.775,-.119,1.49,4.25,.34,.22)
 box(dark,1.775,.002,1.71,4.2,.015,.047)
 hit('recovery',1.775,-.1,-5.25,3.86,.05,13.45)
 const steel=solid(0xc1b4a0,.21,.83)
 for(const x of [.11,.82]){
   add(new T.TubeGeometry(new T.CatmullRomCurve3([[x,0,1.96],[x,.49,1.95],[x,.64,1.7],[x,.58,1.19],[x,.35,1.08],[x,-.23,1.08]].map(p=>vector(...p))),30,.023,10),steel,0,0,0)
 }
 // Open-bay post and beam pavilion with clerestory slots.
 box(walnut,-5.84,2.4,-3,.21,5.2,18)
 for(let i=0;i<15;i++){
   const z=5.78-i*1.28
   box(walnut,0,4.02,z,11.84,.42,.211)
   box(metal,0,3.807,z,11.84,.024,.212)
   if(i%2===0){
     box(plaster,5.59,1.92,z,.39,3.84,.41)
     box(walnut,-5.47,1.92,z,.36,3.84,.41)
     box(glow,-5.282,1.92,z,.02,3.78,.028)
   }
   if(i<14)box(dark,-.77,4.39,z-.64,10.02,.12,1.275)
 }
 for(let i=0;i<24;i++)box(walnut,-5.14+i*.38,4.23,-3,.1,.16,18)
 for(const x of [-4.48,-.16,3.85])box(glow,x,4.03,-3,.032,.034,18)
 for(let i=0;i<7;i++){
   const z=4.51-i*2.56
   box(plaster,-5.672,1.93,z,.18,3.85,2.4)
   box(walnut,-5.365,.245,z,.49,.49,2.52)
 }
 const area=new T.Group();scene.add(area)
 const gym=wellness(area)
 area.position.set(-1.42,0,.16)
 for(const [x,z,r] of gym.obstacles)blocks.push([x-1.42,z+.16,r])
 targets.push(...gym.targets)
 lamp(-4.6,2.64,-1.81,5)
 for(const x of [-4.09,-2.51]){
   box(walnut,x,.25,-9.18,1,.22,2.53)
   box(dark,x,.12,-9.18,.79,.24,2.23)
   const textile=solid(0xd7cbb7,.86)
   box(textile,x,.424,-9.18,.985,.16,2.44)
   box(textile,x,.587,-9.95,.85,.18,.49)
   hit('recovery',x,.46,-9.18,1,.16,2.5)
   blocks.push([x,-9,.94],[x,-9.86,.9])
 }
}

// Celestial pavilion. The outer chapter ring keeps real time. The armillary
// planes drift independently, behind the rotating hands.
function observatory({scene,box,add,mesh,loop,ball,disc,hit,lamp,blocks,clear,ticks,metal,slate,dark,glow,trim}){
 const sky=surface(`
  vec3 p=normalize(P);
  float lift=exp(-abs(p.y)*4.);
  vec2 n=vec2(atan(p.x,-p.z),p.y);
  float cloud=fb(n*vec2(3.,9.)+clock*.004);
  vec3 base=mix(vec3(.004,.009,.025),vec3(.075,.139,.243),lift);
  base+=vec3(.53,.21,.089)*fall((p.y+.036)*15.);
  float dust=gauss((p.y+.44*p.x-.47)*4.);
  base+=vec3(.058,.072,.125)*dust*cloud*cloud;
  gl_FragColor=vec4(base+cloud*cloud*lift*vec3(.12,.066,.08),1.);`)
 mesh(new T.SphereGeometry(41,80,40),sky)
 let seed=49
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let i=0;i<1250;i++){
   const a=random()*tau,h=random()*.99,r=36*Math.sqrt(1-h*h)
   add(new T.OctahedronGeometry(.027+.056*random()**4),i%4?glow:trim,r*cos(a),36*h,r*sin(a))
 }
 const floor=reflection(scene)
 floor.geometry.dispose();floor.geometry=new T.PlaneGeometry(14,14)
 floor.position.set(0,0,0)
 floor.material.fragmentShader=floor.material.fragmentShader.replace('if(P.z<2.82){','if(true){')
   .replace(/color\+=vec3\(\.33,.*?;/,`
       float radius=length(p-vec2(0.,-1.85));
       float rim=abs(radius-1.75);
       color*=.42+.58*smoothstep(.0,.26,rim);
       color+=vec3(.182,.083,.029)*exp(-3.4*rim);
       color+=vec3(.012,.022,.039)*fresnel;`)
 clear.push(()=>floor.dispose())
 const z=-1.85,y=2.45
 for(let i=0;i<24;i++){
   const a=i*tau/24,rad=7.76
   const x=sin(a)*rad,zz=cos(a)*rad
   box(slate,x,.58,zz,2.12,1.23,.36,a)
   box(trim,x,1.17,zz,2.12,.035,.42,a)
   box(metal,x,1.255,zz,2.12,.105,.46,a)
   box(dark,x,2.44,zz,.106,4.86,.168,a)
   if(i%2===0){
     add(new T.TorusGeometry(rad,.088,10,54,PI*.5).rotateY(a+PI*.5),metal,0,4.86,0)
     add(new T.TorusGeometry(rad-.18,.017,8,54,PI*.5).rotateY(a+PI*.5),trim,0,4.86,0)
   }
 }
 for(const [r,h] of [[7.72,4.86],[7.72,4.59],[7.72,4.49],[6.87,8.42],[4.92,10.7]])loop(metal,0,h,0,r,.065,PI/2)
 for(const r of [2.17,2.27,2.32,3.84,3.89,5.1])loop(metal,0,.008,z,r,.014,PI/2)
 for(let i=0;i<120;i++){
   const a=i*tau/120
   box(i%5?metal:trim,3.69*sin(a),.006,z+3.69*cos(a),.016,.009,i%5?.14:.37,a)
 }
 for(const [radius,h,mat] of [[1.75,.2,slate],[1.59,.24,glow],[1.53,.33,dark],[1.16,.39,metal],[.95,.53,slate]])disc(mat,0,h/2,z,radius,h)
 for(const side of [-1,1]){
   box(metal,side*.46,.67,z,.108,.74,.21)
   ball(metal,side*1.97,y,z,.106)
 }
 for(const [r,g,m] of [[2.06,.045,metal],[2.018,.007,glow],[1.97,.023,metal],[1.922,.013,trim],[1.74,.016,metal],[1.696,.005,glow]])loop(m,0,y,z,r,g)
 for(let i=0;i<120;i++){
   const a=tau*i/120
   box(i%10===0?glow:metal,sin(a)*1.84,y+cos(a)*1.84,z,.018,i%10===0?.185:i%2?.045:.09,.028,0,-a)
 }
 for(let i=0;i<3;i++){
   const ring=mesh(new T.TorusGeometry(1.65-.134*i,.025-i*.005,10,128),metal,0,y,z)
   ring.rotation.set(.4+i*.78,1.12+i*.3,.33)
   ticks.push(t=>ring.rotation.z=.33+i*.62+t*.041*(i%2?-1:1))
 }
 for(const [r,g] of [[1.44,.027],[1.27,.006],[.94,.008],[.81,.006],[.49,.012]])loop(metal,0,y,z+.54,r,g,1.04,.26)
 const earth=surface(`
   vec3 n=normalize(P-vec3(0.,2.45,-1.85));
   float l=.11+.86*max(0.,dot(n,normalize(vec3(-.55,.67,.61))));
   vec2 point=vec2(atan(n.x,n.z)+.012*clock,n.y)*vec2(5.,8.);
   float a=fb(point+fb(point*2.1)*2.)+.06*fb(point*11.);float edge=fres(dot(n,V));
   vec3 stone=mix(vec3(.008,.032,.063),vec3(.083,.191,.204),smoothstep(.41,.6,a));
   float clouds=fb(point*vec2(.92,2.)+fb(point*.9)*3.);
   stone+=white*.42*smoothstep(.51,.72,clouds);
   vec3 reflected=reflect(-V,n);
   float crescent=pow(max(.0,dot(reflected,normalize(vec3(-.55,.67,.61)))),62.);
   vec3 horizon=vec3(.27,.49,.71)*edge*(.46+1.27*l);
   gl_FragColor=vec4(stone*l+horizon+warm*(.18*gauss((a-.56)*48.)+.58*crescent),1.);`)
 ball(earth,0,y,z,.637)
 for(let i=0;i<4;i++){
   const orbit=mesh(new T.SphereGeometry(.046+.022*i,24,16),i===2?glow:metal)
   ticks.push(t=>{
     const phase=t*.09+i*1.67
     orbit.position.set((1.42-i*.18)*cos(phase),y+.47*sin(phase),z+.52+.63*sin(phase))
   })
 }
 for(const [idx,l] of [1.14,1.64,1.82].entries()){
   const w=[.06,.032,.009][idx]
   const hand=mesh(new T.BoxGeometry(w,l+.23,w).translate(0,l*.5-.115,0),idx===2?trim:glow,0,y,z+1.29+idx*.05)
   ticks.push(()=>{
     const d=new Date()
     hand.rotation.z=-tau*[d.getHours()/12+d.getMinutes()/720,d.getMinutes()/60+d.getSeconds()/3600,d.getSeconds()/60][idx]
   })
 }
 ball(metal,0,y,z+1.44,.11)
 hit('archive',0,y,z,4,4,.25)
 lamp(0,.68,z+1.57,13,6)
 blocks.push([0,z,2.1])
}

function fitting({scene,box,add,mesh,disc,loop,ball,hit,lamp,clear,blocks,walnut,metal,slate,plaster,glow,dark,tread,trim}){
 const cloth=solid(0xd9c5aa,.89),suede=solid(0x684433,.83)
 // Spill follows the exact ellipse of the illuminated mirror surround.
 const halo=surface(`
   float d=abs(length((P.xy-vec2(0.,2.31))*vec2(1.,.666667))-1.374);
   gl_FragColor=vec4(1.,.56,.26,.51*exp(-5.*d));`,{},
   {side:T.FrontSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 mesh(new T.PlaneGeometry(4.1,4.6),halo,0,2.31,-5.79)
 const footprint=surface(`
   float r=length(2.*UV-1.);
   gl_FragColor=vec4(.008,.006,.005,.62*(1.-smoothstep(.42,1.,r)));`,{},
   {side:T.FrontSide,transparent:true,depthWrite:false})
 for(const side of [-1,1])add(new T.PlaneGeometry(2.94,2.94),footprint,side*2.16,.012,-2.49,-PI/2)
 box(tread,0,-.109,0,10.68,.21,12)
 box(walnut,0,4.72,.2,10.6,.26,12)
 box(slate,0,2.32,-5.96,10.7,4.72,.32)
 for(const s of [-1,1]){
   box(walnut,s*5.38,2.35,.12,.27,4.7,12)
   box(walnut,s*3.72,2.32,-5.59,3.28,4.73,.57)
   for(let i=0;i<27;i++)box(walnut,s*(2.12+.118*i),2.32,-5.25,.062,4.64,.193)
   box(glow,s*2.05,2.32,-5.23,.041,4.64,.057)
   box(metal,s*1.96,2.32,-5.37,.098,4.64,.13)
   box(glow,s*4.94,4.51,.08,.042,.07,11.6)
   box(trim,s*5.05,.12,.08,.02,.02,11.5)
 }
 // Gilded elliptical full-height mirror reflecting the actual atelier.
 const brass=new T.MeshStandardMaterial({color:0xce993a,metalness:.72,roughness:.3})
 const mirror=new Reflector(new T.CircleGeometry(1,120),{textureWidth:680,textureHeight:952,multisample:0,clipBias:.002,color:0xbfb2a9})
 mirror.scale.set(1.31,1.97,1);mirror.position.set(0,2.31,-5.28)
 scene.add(mirror);clear.push(()=>mirror.dispose())
 for(const [r,g,mat] of [[1.305,.044,metal],[1.374,.019,glow],[1.415,.026,metal],[1.472,.007,trim]])add(new T.TorusGeometry(r,g,10,112).scale(1,1.5,1),mat,0,2.31,-5.22)
 hit('archive',0,2.27,-5.24,2.57,3.76,.1)
 const drape=surface(`
   float q=P.z+.02*sin(P.y+P.z*2.);
   float v=.51+.36*cos(12.*q)+.13*cos(24.*q+.78);
   float light=.31+.69*smoothstep(.05,.67,P.y)+.11*N(P.yz*263.);
   float silk=.74+.26*gauss((P.y-2.47)*.54);
   float weave=.87+.13*sin(18.*q+.38*sin(clock*.31));
   gl_FragColor=vec4(light*silk*weave*(.35+.66*v)*vec3(1.11,.923,.692),1.);`)
 box(drape,-5.14,2.21,-1.02,.17,4.42,7.28)
 for(const i of [-1,1])box(metal,-4.99,2.24,-1.02+i*3.68,.27,4.48,.13)
 const carpet=surface(`
   float r=length(P.xz+vec2(0.,.4));
   float band=gauss((r-2.19)*180.)+gauss((r-2.27)*114.);
   float shade=smoothstep(.69,1.64,length(P.xz));
   gl_FragColor=vec4((.2+.8*shade)*(.69+.32*N(P.xz*320.))*vec3(.145,.105,.073)+warm*band*.08,1.);`)
 disc(carpet,0,.003,-.4,2.38,.012)
 disc(dark,0,.096,0,1.09,.17)
 disc(metal,0,.173,0,1.12,.029)
 disc(suede,0,.332,0,1.145,.279)
 for(let i=0;i<47;i++){
   const a=tau*i/47
   disc(suede,1.065*cos(a),.34,1.065*sin(a),.084,.294)
 }
 loop(suede,0,.47,0,1.117,.039,PI/2)
 disc(suede,0,.484,0,1.115,.052)
 blocks.push([0,0,1.43])
 // Garments are lofted from non-circular sections at hem, waist, shoulder and neck.
 function jacket(x,y,z,angle,mat){
   const geo=new T.LatheGeometry([[.325,0],[.338,.046],[.305,.32],[.286,.53],[.344,.78],[.348,.95],[.322,.974],[.143,1.048],[.123,1.12],[.004,1.121]].map(p=>new T.Vector2(...p)),44)
   const put=(g,material)=>add(g.rotateY(angle),material,x,y,z)
   put(geo.scale(1,1,.575),mat)
   for(const side of [-1,1]){
     const path=new T.CatmullRomCurve3([[.252,.888],[.346,.881],[.396,.514],[.415,.126]].map(([a,h])=>vector(a*side,h,0)))
     put(new T.TubeGeometry(path,19,.091,16),mat)
     put(new T.BoxGeometry(.086,.013,.049).translate(.415*side,.126,.053),metal)
     const shape=new T.Shape()
     shape.moveTo(side*.11,1.1);shape.lineTo(side*.19,.963);shape.lineTo(side*.108,.918)
     shape.lineTo(side*.201,.93);shape.lineTo(.005,.429);shape.closePath()
     put(new T.ShapeGeometry(shape).translate(0,0,.197),mat===cloth?suede:dark)
   }
   for(let i=0;i<3;i++)put(new T.SphereGeometry(.014,16,12).translate(.011,.408-i*.092,.184),metal)
 }
 const navy=solid(0x24313a,.71)
 for(const s of [-1,1]){
   const x=s*2.16,z=-2.49
   disc(walnut,x,.127,z,.84,.236)
   loop(metal,x,.234,z,.808,.027,PI/2)
   disc(brass,x,.27,z,.363,.045)
   disc(metal,x,.703,z,.036,.864)
   disc(walnut,x,2.202,z,.075,.156)
   ball(metal,x,2.289,z,.078)
   jacket(x,1.059,z,-s*.28,s===1?navy:cloth)
   hit(s===1?'archive':'add',x,1.59,z,.96,1.17,.5)
   blocks.push([x,z,1.11])
   lamp(x,3.19,z+.7,6.5,4.6)
   disc(metal,x,4.42,z,.176,.26)
   disc(glow,x,4.28,z,.14,.028)
 }
 // Backlit wardrobe with hung pieces, brushed brass rail and leather drawers.
 for(const y of [.55,2.92]){
   box(walnut,4.65,y,-1.46,1.26,.16,5.13)
   box(glow,4.14,y-.085,-1.46,.032,.021,5.07)
 }
 box(walnut,4.68,.272,-1.46,1.18,.55,5.1)
 for(const z of [-4.03,1.09])box(walnut,4.64,1.72,z,1.27,2.39,.122)
 box(metal,4.57,2.49,-1.46,.047,.047,5.12)
 for(let i=0;i<11;i++){
   const z=-3.67+i*.425
   jacket(4.55,1.217,z,-1.14,[navy,navy,dark,dark,suede,suede,suede,cloth,cloth,cloth,cloth][i])
   box(metal,4.55,2.397,z,.018,.19,.02)
   blocks.push([4.45,z,.95])
 }
 hit('archive',4.23,1.55,-1.46,.94,2.57,5.12)
 lamp(3.86,2.56,-1.67,2.6)
}
