import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {dusk} from './careerSky.js'
import {bronzeAtlas} from './workMap.js'
import {surface} from './surfaces.js'
import {notice} from './architecture.js'
import {seating} from './seating.js'

const {PI,abs,hypot,min,max}=Math
const clamp=T.MathUtils.clamp

// Full-scale walkable boardroom, a shared view across the bay and a bronze
// cast on the North wall. The board book and the inlaid map are both live.
export function makeWork(scene){
 const targets=[],obstacles=[]
 const concept=document.documentElement.hasAttribute('data-concept')
 const atlas=bronzeAtlas(scene,targets)
 dusk(scene,concept?.695:.66)
 const batches=new Map()
 const part=(geometry,material,x,y,z,yaw=0)=>{
   geometry.rotateY(yaw);geometry.translate(x,y,z)
   if(!batches.has(material))batches.set(material,[])
   batches.get(material).push(geometry.index?geometry.toNonIndexed():geometry)
 }
 const box=(w,h,d,m,x,y,z,a)=>part(new T.BoxGeometry(w,h,d),m,x,y,z,a)
 const disc=(r,h,m,x,y,z,top=r)=>part(new T.CylinderGeometry(top,r,h,32),m,x,y,z)
 const target=(w,h,x,y,z,action,angle=0)=>{
   const hit=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({visible:false}))
   hit.position.set(x,y,z);hit.rotation.y=angle;hit.userData.action=action
   scene.add(hit);targets.push(hit)
 }
 const bronze=surface(`
  vec3 normal=normalize(cross(dFdx(P),dFdy(P)));
  vec3 r=reflect(-V,normal);
  float u=.28*fall((r.x-.71)*12.)+.34*fall((r.y+.32)*9.);
  float polish=.10+.065*fb(P.xy*vec2(2.,400.))+.044*cos(16.*r.y)+u;
  vec3 edge=vec3(.65,.385,.153)*polish+white*(.21*fres(dot(normal,V))+.7*fall((r.y-.59)*23.)*fall(r.x*3.));
  gl_FragColor=vec4(edge,1.);
 `)
 const oak=surface(`
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  float tall=1.-abs(n.y);
  vec2 p=vec2(P.x+P.z*.93,tall*P.y+(1.-tall)*P.z);
  float bent=.82*fb(p*vec2(1.47,.45));
  float v=fb(p*vec2(117.,1.84)+bent*3.);
  float core=fb(p*vec2(8.,1.2)+bent*2.);
  float shine=.43*fall((P.y-3.94)*6.)+.33*fall((P.y-.17)*6.);
  float edge=min(abs(P.x+4.31),abs(P.x-1.37));
  shine+=.78*fall(edge*9.)*step(P.z,-2.15);
  vec3 wood=mix(vec3(.012,.006,.003),vec3(.112,.049,.019),core*.65+v*.5);
  wood*=.57+shine+.11*N(p*230.)+.16*fres(dot(n,V));
  // The two linen shades throw open cones above and below the sideboard.
  float dz=abs(abs(P.z-1.954)-1.808);
  float dy=abs(P.y-1.377);
  float shade=gauss(dz/(.26+.61*dy))*fall(2.25*dy)*smoothstep(.03,.27,dy);
  shade*=1.-smoothstep(.04,.27,abs(P.x+5.385));
  float shelf=fall((fract((P.y-.74)/.59)-.83)*6.);
  shelf*=smoothstep(5.84,6.21,P.z)*smoothstep(.71,1.,P.y)*(1.-smoothstep(3.59,3.73,P.y));
  shelf*=1.-smoothstep(1.67,1.88,abs(abs(P.x-.31)-3.27));
  vec3 spill=warm*(.24*shade+.054*shelf);
  gl_FragColor=vec4(wood+vec3(.056,.027,.013)*shine+spill,1.);
 `)
 const stone=surface(`
  vec2 uv=P.xz;
  float n=fb(uv*vec2(2.2,9.)+.58*fb(uv*1.81));
  float grade=fb(uv*vec2(1.25,.39)+n*.15);
  vec3 tint=mix(vec3(.012,.010,.01),vec3(.058,.045,.033),.54*grade+.46*n);
  vec2 joint=abs(fract(uv*vec2(.78,1.1))-.5);
  float seam=.68+.32*smoothstep(.0,.004,min(joint.x,joint.y));
  vec3 fill=mix(tint,vec3(.054,.062,.085),smoothstep(1.,6.,P.x));
  float toe=.109*fall((P.z+2.6)*5.)+.087*fall((P.x+5.35)*4.)+.064*fall((P.z-6.19)*5.);
  vec3 r=reflect(-V,vec3(0.,1.,0.));
  vec3 hit=P+r*max(0.,P.z+2.59)/max(.001,-r.z);
  float map=smoothstep(-4.66,-3.67,hit.x)*(1.-smoothstep(.98,1.74,hit.x))*(1.-smoothstep(2.93,4.36,hit.y))*(1.-smoothstep(-.41,-.085,r.z));
  float stripe=fb(uv*vec2(3.,47.));
  float bar=step(.06,abs(fract((hit.x-1.67)/1.49+.02*n)-.5));
  vec3 reflected=mix(vec3(.021,.016,.013),vec3(.45,.235,.097)*stripe,map);
  reflected+=vec3(.21,.22,.36)*bar*stripe*smoothstep(1.4,2.36,hit.x)*(1.-smoothstep(3.12,4.12,hit.y))*(1.-smoothstep(-.52,-.07,r.z));
  vec3 col=fill+warm*toe+reflected*(.035+.48*fres(V.y));
  // The side glazing is five equal bays. Follow a reflected ray to the
  // window and soften the mullion edges with the finish of the stone.
  vec3 east=P+r*max(0.,6.45-P.x)/max(.01,r.x);
  float frame=abs(fract((east.z+2.645)/1.8+.5)-.5);
  float window=smoothstep(.04,.24,r.x)*smoothstep(-2.68,-2.3,east.z)*(1.-smoothstep(5.93,6.32,east.z));
  window*=smoothstep(.09,.29,east.y)*(1.-smoothstep(3.78,4.12,east.y))*smoothstep(.0,.064,frame);
  vec3 bay=mix(vec3(.34,.264,.23),vec3(.091,.163,.309),smoothstep(.27,2.63,east.y));
  col+=bay*window*(.19+.51*fres(V.y))*(.72+.49*stripe);
  float daylight=abs(fract((P.z+.24*(6.45-P.x)+2.645)/1.8+.5)-.5);
  float sky=smoothstep(.01,.12,daylight)*(.85+.15*wave(uv*.82+clock*.071));
  col+=vec3(.021,.035,.056)*sky*smoothstep(.47,5.82,P.x);
  // Tight contact at the cabinet and a broader penumbra under the table.
  vec2 desk=abs(P.xz-vec2(1.56,.87));
  float shadow=gauss(length(max(desk-vec2(1.36,.54),vec2(0.))*vec2(1.23,1.51)));
  float credenza=gauss((P.x+4.69)*6.)*gauss(max(0.,abs(P.z-1.924)-2.27)*6.);
  col*=1.-.48*shadow-.57*credenza;
  gl_FragColor=vec4(seam*col*(.95+N(uv*224.)*.12),1.);
 `)
 const linear=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)})
 const line=linear(2.88,1.99,1.15),thin=linear(.76,.487,.249),dark=linear(.009,.007,.005)
 const graphite=linear(.012,.013,.017)
 if(concept){
   // A single cast-brass pendant traces the footprint of the working table.
   // The lower edge is a recessed light, suspended on four fine cables.
   const contour=(t,drop=0)=>new T.Vector3(
     1.56+1.81*Math.cos(t),3.08+.135*Math.sin(2*t+.55)-drop,.87+.584*Math.sin(t))
   for(const [r,drop,material] of [[.043,0,bronze],[.021,.039,line]]){
     const curve=new T.CatmullRomCurve3(Array.from({length:52},(_,i)=>contour(i*PI/26,drop)),true)
     part(new T.TubeGeometry(curve,120,r,12,true),material,0,0,0)
   }
   for(const a of [.72,PI-.72,PI+.72,-.72]){
     const {x,y,z}=contour(a)
     disc(.006,4.4-y,bronze,x,(4.4+y)/2,z)
     disc(.051,.051,dark,x,4.365,z)
     disc(.021,.094,bronze,x,y+.07,z)
   }
   const pendant=new T.PointLight(0xffdfb3,6,4.5)
   pendant.position.set(1.56,2.99,.87);scene.add(pendant)
   // Fins run towards the corner glazing, catching the last light above
   // the table. Keep the atlas and the sightline to all pins clear.
   for(let i=0;i<18;i++)box(10.84,.06,.044,oak,.77,4.34,-1.77+i*.426)
   box(11.6,.016,.022,line,.54,.047,-2.54)
   box(.024,.016,8.7,thin,6.348,.163,1.89)
 }
 // West wall, return threshold and an open curtain of glass to the bay.
 box(12.3,.12,9.16,stone,.5,-.06,1.845)
 box(12.23,.18,9.17,oak,.5,4.49,1.85)
 box(.17,4.42,9,oak,-5.47,2.2,1.84)
 box(12.16,4.42,.18,oak,.51,2.2,6.36)
 box(7.08,4.48,.24,oak,-1.97,2.2,-2.72)
 for(const [x,z,d,a] of [[4.0,-2.64,5.02,0],[6.45,1.855,9,PI/2]]){
   const offset=t=>[x+Math.cos(a)*t,z-Math.sin(a)*t]
   for(const [width,y,height,m] of [[.14,.06,.12,dark],[.16,4.25,.37,graphite],[.16,4.01,.02,bronze],[.17,.14,.018,bronze]]){
     box(d,height,width,m,x,y,z,a)
   }
   const panels=Math.round(d/1.68)
   for(let j=0;j<=panels;j++){
     const [xx,zz]=offset((j/panels-.5)*d)
     box(.057,4.42,.13,graphite,xx,2.21,zz,a)
     box(.016,4.42,.14,bronze,xx-.018,2.21,zz,a)
   }
 }
 // Recessed cove + gunmetal ribs around a warm, indirect-lit atlas.
 for(const s of [-1,1]){
   for(const [k,w,d,m] of [[0,.15,.11,oak],[.066,.04,.2,bronze],[.096,.014,.218,thin],[.126,.046,.165,dark]]){
     const x=-1.47+s*(2.90-k)
     box(w,3.636-2*k,d,m,x,2.147,-2.57)
     const y=2.147+s*(1.818-k)
     box(5.8-2*k,w,d,m,-1.47,y,-2.57)
   }
 }
 box(5.6,3.45,.062,graphite,-1.47,2.147,-2.549)
 for(let j=0;j<15;j++)box(.027,4.39,.067,oak,-5.31+j*.06,2.195,-2.57)
 for(const [x,z,span,ang] of [[-5.25,1.85,9,PI/2],[.54,6.095,12,0]]){
   box(span,.268,.27,oak,x,4.232,z,ang);box(span,.021,.276,bronze,x,4.074,z,ang)
   box(span,.026,.253,line,x,4.045,z,ang)
 }
 box(7.11,.303,.46,oak,-1.98,4.238,-2.34)
 for(let k=0;k<4;k++){
   const x=-4.24+1.23*(.73+k)
   disc(.088,.02,bronze,x,4.082,-2.173)
   disc(.06,.012,line,x,4.066,-2.173)
 }
 for(const x of [-4.84,-3.24,-1.64,-.04,1.24,3.12,5.28]){
   for(const z of [1.82,5.45]){
     disc(.098,.033,dark,x,4.39,z)
     disc(.072,.016,bronze,x,4.366,z)
     disc(.056,.009,line,x,4.354,z)
   }
 }
 // Two inset reference libraries on either side of the double doors.
 const linen=[0x765742,0x6e564b,0x352b2b,0x7e6f55,0x242121].map(color=>new T.MeshStandardMaterial({color,roughness:.83}))
 let seed=418
 const random=()=>(seed=seed*16807%2147483647)/2147483647
 for(const x of [-2.96,3.58]){
   box(3.76,.71,.42,oak,x,.355,6.056)
   for(const side of [-1,1])box(.077,3.37,.376,oak,x+1.846*side,2.057,6.066)
   for(let j=0;j<=5;j++){
     const h=.74+j*.59
     box(3.73,.069,.42,oak,x,h,6.045)
     box(3.71,.006,.038,thin,x,h-.035,5.927)
     if(j===5)continue
     for(let group=0;group<4;group++){
       const count=4+Math.floor(random()*8)
       const x0=x-1.73+.88*group
       if((j+group)%3===0){
         const size=.66+random()*.46
         const vase=new T.LatheGeometry([[0,0],[.072,0],[.114,.042],[.135,.117],[.055,.21],[.048,.263],[.042,.26],[.042,.172]].map(([a,b])=>new T.Vector2(a*size,b*size)),32)
         part(vase,linen[j%linen.length],x0+.37,h+.037,6.025)
       }else{
         for(let i=0;i<count;i++){
           const ht=.214+random()*.17,dx=x0+i*.06
           box(.057,ht,.247,linen[(j+group+Math.floor(random()*2))%linen.length],dx,h+.037+ht/2,6.013)
           box(.037,.012,.003,bronze,dx,h+.09,5.887)
         }
       }
     }
   }
   target(3.72,3.48,x,1.994,5.816,'workspace',PI)
   obstacles.push([x,6.02,1])
 }
 for(const s of [-1,1]){
   const x=.32+.527*s
   box(1.043,3.12,.18,oak,x,1.56,6.167)
   box(.034,3.12,.096,bronze,x+s*.5,1.56,6.038)
   box(.031,.52,.09,bronze,.32+s*.095,1.19,6.017)
 }
 const sign=new T.Mesh(new T.PlaneGeometry(1.72,.43),notice('Memory Lane'))
 sign.position.set(.32,1.848,6.054);sign.rotation.y=PI;scene.add(sign)
 target(2.18,3.2,.32,1.61,5.949,'exit',PI)
 target(5.55,3.38,-1.47,2.147,-2.54,'workspace')
 for(let i=0;i<8;i++){
   const z=-2.24+i*1.12
   box(.051,3.78,.012,bronze,-5.352,1.96,z)
   box(.052,.036,1.12,bronze,-5.35,.106,z+.56)
 }
 // Serve water and glassware along the wall opposite the windows.
 box(.66,.85,4.54,oak,-5.012,.427,1.924)
 box(.68,.054,4.59,dark,-4.998,.881,1.924)
 box(.018,.021,4.55,bronze,-4.67,.831,1.924)
 for(let i=0;i<6;i++)box(.03,.017,.132,bronze,-4.656,.697,.096+i*.73)
 const glass=surface(`
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  vec3 r=reflect(-V,n);
  float gleam=1.73*fall((r.x-.71)*24.)+.48*fall((r.x-.58)*37.)+.46*fall((r.z-.41)*21.);
  vec3 transmitted=refract(-V,n,.667);
  float side=smoothstep(.12,.56,transmitted.x);
  float rim=fres(clamp(dot(n,V),0.,1.));
  vec3 tint=mix(warm,vec3(.49,.73,1.),side);
  gl_FragColor=vec4(white*gleam+tint*(.063+.31*rim),min(1.,.19+.66*rim+.16*gleam));
 `,{},{transparent:true,depthWrite:false})
 for(const x of [-5.057,-4.89])for(let j=0;j<5;j++){
   disc(.049,.13,glass,x,.976,2.68+j*.146,.054)
   disc(.046,.016,bronze,x,.921,2.68+j*.146)
 }
 const decanter=new T.LatheGeometry([[0,0],[.08,0],[.097,.04],[.094,.2],[.033,.26],[.032,.36],[.039,.38],[.031,.38],[.027,.268]].map(([a,b])=>new T.Vector2(a,b)),40)
 part(decanter,glass,-4.927,.908,2.264)
 disc(.043,.039,bronze,-4.927,1.31,2.264)
 // Crystal tumblers with rolled rims and a faceted foot.
 for(const [x,z] of [[1.965,.746],[.83,1.04]]){
   const tumbler=new T.LatheGeometry([[0,0],[.062,0],[.069,.014],[.072,.156],[.068,.156],[.064,.021],[0,.021]].map(([a,b])=>new T.Vector2(a,b)),40)
   part(tumbler,glass,x,.771,z)
   part(new T.TorusGeometry(.07,.0017,7,40).rotateX(PI/2),thin,x,.927,z)
   for(let i=0;i<18;i++){
     const t=PI*i/9
     part(new T.OctahedronGeometry(.01).scale(.7,3.36,.7),glass,x+.068*Math.sin(t),.818,z+.068*Math.cos(t),t)
   }
 }
 const lamp=surface(`
   vec3 n=normalize(cross(dFdx(P),dFdy(P)));
   float linen=N(vec2((P.x+.73*P.z)*218.,P.y*332.));
   float rim=smoothstep(.076,.098,abs(P.y-1.377));
   float light=1.51+.27*linen-.61*rim-.23*fres(dot(n,V));
   gl_FragColor=vec4(vec3(1.,.74,.48)*light,1.);
 `)
 for(const z of [.146,3.762]){
   disc(.135,.033,bronze,-5,.929,z)
   disc(.017,.4,bronze,-5,1.14,z)
   disc(.201,.196,lamp,-5,1.377,z,.144)
   const glow=new T.PointLight(0xffc788,1.17,2.2,2)
   glow.position.set(-5,1.43,z)
   scene.add(glow)
 }
 for(const [material,geometries] of batches){
   const mesh=new T.Mesh(mergeGeometries(geometries),material)
   scene.add(mesh)
   geometries.forEach(g=>g.dispose())
 }
 const table=new T.Group()
 table.position.set(2.36,0,1.97)
 scene.add(table)
 const desk=seating(table,'Business')
 const shift=table.position
 for(const mesh of table.children[0].children){
   const mat=mesh.material
   if(mat.color?.getHex()===0x73513f){
     mat.roughness=.39
     mat.color.setHex(0x5b3626)
   }
   if(mat.color?.getHex()!==0x865938||!mesh.name.endsWith('archive'))continue
   // Satin in the near field, with elongated reflections of the map and
   // practicals as the user moves among the chairs.
   mesh.material=surface(`
      vec3 n=normalize(cross(dFdx(P),dFdy(P)));
      vec3 r=reflect(-V,n);
      float grain=fb(P.xz*vec2(2.,12.));
      float noise=fb(vec2(P.x*5.,P.z*110.+grain*4.));
      float curl=sin(220.*P.z+7.*sin(3.*P.x+P.z*13.));
      float v=.63+grain*.28+.19*noise+.059*curl;
      vec3 wood=vec3(.107,.04,.019)*v*v*(1.+.16*N(P.xz*180.));
      vec3 hit=P+r*(P.z+2.51)/max(.01,-r.z);
      vec2 uv=vec2((hit.x+4.24)/5.54,(hit.y-.457)/3.38);
      float horizontal=smoothstep(.52,.985,n.y);
      float here=step(r.z,-.12)*step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
      float edge=abs(fract(uv.x*4.5-.23)-.5);
      float lamp=fall(edge*(9.+9.*noise))*fall((hit.y-4.1)*.66)*here;
      float reflection=texture2D(castMap,(bounds.xy+uv*bounds.zw)/vec2(360.,180.)+.5,5.).a*here;
      float glint=.4*fall((r.x-.616)*42.)+.65*fall((r.x-.752)*28.)+.7*fall((r.x+.506)*32.);
      wood+=vec3(.85,.422,.157)*glint*horizontal*.34*grain;
      vec3 skyline=mix(vec3(.531,.246,.13),vec3(.073,.105,.22),smoothstep(.02,.26,r.y));
      float gloss=.4+.14*noise+.87*fres(dot(n,V));
      wood+=gloss*horizontal*(vec3(1.,.48,.141)*(.94*lamp+.062*reflection)+skyline*.57*smoothstep(.05,.54,r.x));
      wood+=vec3(.62,.32,.111)*fres(dot(n,V))*.43;
      // Fine streaks of light on polished walnut below the hanging fixture.
      vec2 fixture=(P.xz+r.xz*(3.04-P.y)/max(.04,r.y)-vec2(1.56,.87))/vec2(1.81,.584);
      float pendant=fall((length(fixture)-1.+(noise-.5)*.09)*19.)*pendantOn;
      wood+=warm*horizontal*pendant*(.19+.31*grain);
      float cup=min(length(P.xz-vec2(1.965,.746)),length(P.xz-vec2(.83,1.04)));
      wood*=1.-.51*gauss(cup*13.)*horizontal;
      gl_FragColor=vec4(wood,1.);
   `,{bounds:{value:atlas.bounds},castMap:{value:atlas.texture},pendantOn:{value:concept?1:0}},{},
      'uniform sampler2D castMap;uniform vec4 bounds;uniform float pendantOn;')
 }
 targets.push(...desk.targets)
 for(const [x,z,r] of desk.obstacles)obstacles.push([x+shift.x,z+shift.z,r])
 const key=new T.DirectionalLight(0xffdeb1,2.54)
 key.position.set(4.86,4.17,-2.48);key.castShadow=true
 Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.25,far:16})
 key.shadow.camera.updateProjectionMatrix();key.shadow.mapSize.setScalar(1024)
 key.shadow.bias=-.00031;key.shadow.normalBias=.01
 const rim=new T.DirectionalLight(0x91c4ff,.82);rim.position.set(-2,1.4,3.44)
 scene.add(key,rim,new T.HemisphereLight(0xfff4dc,0x694a2d,1.01))
 const aspect=()=>innerWidth/Math.max(1,innerHeight)
 const angle=clamp(61+24*(1.58-aspect()),57,81)*PI/360
 const depth=clamp(5.07/(aspect()*Math.tan(angle)),5.19,6.67)
 const entry=aspect()>1.16?{x:clamp(-1.47+depth*aspect()*Math.tan(angle)*.334,-.12,.27),z:depth-2.51,yaw:0,pitch:.02}:{x:-1.43,z:aspect()<.79?5.26:3.21,yaw:0,pitch:.027}
 if(concept&&aspect()>1.18)Object.assign(entry,{x:-2.23,z:4.41,yaw:.184,pitch:-.032})
 const viewMap=()=>({x:-1.47,z:clamp(4.05/aspect(),2.16,5.34),yaw:0,pitch:.035})
 // View the selected city from the unobstructed aisle beside the table.
 // Leave space for a right-hand dossier on wider displays.
 function approach(index){
   const pin=atlas.plaque(index)
   if(!pin)return viewMap()
   const x=-1.87,z=aspect()<.76?3.16:2.14
   const span=hypot(pin.x-x,z-pin.z)
   return {x,z,yaw:Math.atan2(pin.x-x,z-pin.z)+(aspect()>1.18?.31:0),pitch:Math.atan2(pin.y-1.63,span)}
 }
 function walk(p,dx,dz){
   p.x+=dx;p.z+=dz
   if(p.z>5.75&&abs(p.x-.32)<.9)return true
   for(const [x,z,r] of obstacles){
     const a=p.x-x,b=p.z-z,d=hypot(a,b)||.001
     if(d<r){p.x=x+a*r/d;p.z=z+b*r/d}
   }
   p.x=clamp(p.x,p.z>-.65&&p.z<4.49?-4.36:-5.06,6.09)
   p.z=clamp(p.z,-2.02,abs(p.x-.32)<.9?5.82:5.52)
   return false
 }
 function dispose(){
   atlas.dispose()
   const geos=new Set(),materials=new Set(),textures=new Set()
   scene.traverse(m=>{
     if(m.geometry)geos.add(m.geometry)
     if(m.material)for(const mat of [].concat(m.material))materials.add(mat)
   })
   for(const m of materials){if(m.map)textures.add(m.map);m.dispose()}
   for(const g of geos)g.dispose()
   for(const t of textures)t.dispose()
   key.shadow.dispose();scene.clear()
 }
 function show(rows=[],focus=-1){
   atlas.show(rows,focus)
   desk.show(rows.filter(r=>r.pillar==='Work'&&r.fields.kind!=='Company'))
   for(const hit of desk.targets)hit.userData={action:'workspace'}
 }
 show()
 return {targets,obstacles,entry,viewMap,approach,walk,dispose,show,plaque:atlas.plaque,update(dt,time){key.intensity=2.53+.047*Math.sin(time*.35)}}
}
