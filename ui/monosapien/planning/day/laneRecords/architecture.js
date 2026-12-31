import * as T from 'three'
import {FAITH,bridgeHalf,poolInside,poolOutside,poolDepth} from './navigation.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {surface,plaster,ribbed} from './surfaces.js'
const {sin,cos,asin,PI}=Math, full=2*PI, dz=-17.8
export const pillars=['Learning','Career','Brand','Work','Finance','Lifestyle','Legacy','Faith','Identity','Health','Time','People']
export function notice(title,caption=''){
 const paper=document.createElement('canvas');paper.width=1024;paper.height=256
 const g=paper.getContext('2d')
 g.textAlign='center';g.textBaseline='middle'
 g.fillStyle='#ffeed6';g.font='106px Fraunces, Georgia'
 g.fillText(title,512,caption?100:128)
 if(caption){g.font='36px Inter, sans-serif';g.fillStyle='#f3cd99';g.fillText(caption,512,200)}
 const tex=new T.CanvasTexture(paper);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 return new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,color:new T.Color(1.2,1.2,1.2)})
}
export function architecture(scene,marks){
 const groups=new Map(),doors=[],gates=[],signs=[]
 const metal=surface(`
  vec3 norm=normalize(cross(dFdx(P),dFdy(P)));
  if(abs(norm.y)<.01){
   vec3 rad=normalize(vec3(P.x,0.,P.z+(P.z< -11.58?17.8:0.)));
   if(abs(dot(rad,norm))>.996 && (abs(P.x)>1.9||P.z> -9.47||P.z< -11.9))norm=rad;
  }
  vec3 D=reflect(-V,norm);
  float glint=gauss((D.y-.54)*8.)+gauss((D.y+.26)*12.)*.65+gauss((sin(D.x*9.+D.z*5.)-.88)*15.)*.74;
  float satin=.25+.14*sin(12.*D.y)+.09*sin(25.*D.y+3.*D.x)+.16*N(P.xy*110.);
  gl_FragColor=vec4(vec3(.38,.295,.209)*(satin+.26*fres(dot(norm,V)))+white*glint*.28,1.);
 `)
 const lamp=new T.MeshBasicMaterial({color:new T.Color(4.1,2.63,1.3)})
 const subtle=new T.MeshBasicMaterial({color:new T.Color(1.45,.9,.53)})
 const velvet=surface(`
 float fade=fall(P.y*1.19)+.47*fall((P.y-4.12)*1.3);
 vec3 c=vec3(.009,.010,.013)*(.56+.74*fb(P.xy*4.))+warm*fade*.029;
 gl_FragColor=vec4(c,1.);
 `)
 const stone=surface(`
 vec2 u=vec2(P.x+P.z,P.y);
 float light=fall(P.y*2.)+.52*fall((P.y-3.74)*3.)+.64*fall((abs(P.z)-10.5)*1.6);
 vec3 c=vec3(.013,.015,.019)*(.44+light)*(.79+.32*fb(u*2.)+.09*N(u*114.));
 float rib=sin(143.*P.z);
 c+=white*(.004+.007*light)*(1.+rib);
 c+=warm*.046*(fall(P.y*5.)+.48*fall((P.y-4.)*6.)+.52*fall((abs(P.z)-10.55)*7.));
 float fold=P.y-1.47-.145*sin(3.2*P.z+clock*.24);
 c+=white*gauss(fold*7.)*(.013+.025*pow(.5+.5*cos(227.*fold),3.));
 gl_FragColor=vec4(c,1.);
 `)
 const dark=surface(`
 float d=length(P.xz);
 float b=length(P.xz+vec2(0.,17.8));
 float falloff=fall((d-9.53)*4.)+fall((d-7.)*2.)+fall((b-6.12)*2.);
 gl_FragColor=vec4(vec3(.006,.007,.01)+warm*falloff*.023+white*(fb(P.xz*4.)*.009),1.);
 `)
 const panes=ribbed(), pearl=plaster()
 function push(geo,mat,x,y,z,a=0){
  geo.rotateY(a);geo.translate(x,y,z)
  if(!groups.has(mat))groups.set(mat,[])
  groups.get(mat).push(geo.index?geo.toNonIndexed():geo)
 }
 function box(w,h,d,mat,x,y,z,a=0){push(new T.BoxGeometry(w,h,d),mat,x,y,z,a)}
 function arc(r,h,mat,y,z=0,a=0,delta=full){
  const g=new T.CylinderGeometry(r,r,h,Math.max(12,Math.ceil(256*delta/full)),1,true,PI-a-delta,delta)
  push(g,mat,0,y,z)
 }
 function ring(r,R,mat,y,z=0){
  push(new T.RingGeometry(r,R,224).rotateX(-PI/2),mat,0,y,z)
 }
 function at(a,r,y,z=0){return [r*sin(a),y,z-r*cos(a),-a]}
 // Card art is silver ink on near black. Separate the ink from its background
 // in the shader, so the fluted glass and its light stay visible between strokes.
 function engraving(i,a){
   const n=(i+5)%12, tex=marks[n], closed=i!==0&&i!==7
   tex.anisotropy=4
   const w=[1.85,2.57,1.66,2.38,2.32,1.72,2.12,2.45,2.31,2.22,2.03,2.05][n]*(closed?.82:1)
   const mesh=new T.Mesh(new T.PlaneGeometry(Math.min(1.53,w),w*7/15),surface(`
    vec2 q=vec2((UV.x-.5)*width+.5,UV.y);
    float ink=pow(max(0.,texture2D(art,q).r-.036),1.43);
    float taper=(1.-smoothstep(.38,.50,abs(UV.x-.5)))*(1.-smoothstep(.445,.5,abs(UV.y-.5)));
    float gloss=.18*gauss(8.*(q.x-.5+.44*V.x));
    gl_FragColor=vec4(vec3(1.,.899,.768)*taper*ink*(1.04+gloss),1.);
   `,{art:{value:tex},width:{value:Math.min(1,1.53/w)}},{transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.FrontSide},'uniform sampler2D art; uniform float width;'))
   mesh.name=pillars[i]+' engraving'
   signs.push(mesh)
   mesh.position.set(...at(a,closed?9.675:9.33,closed?2.46:4.981).slice(0,3))
   mesh.rotation.y=-a
   scene.add(mesh)
 }
 const half=asin(1.67/9.65)
 const gap=asin(1.67/6.4)
 // Recessed doors slide into the jambs as the viewer approaches. Crop each
 // leaf along the pocket so it cannot appear in the neighbouring alcove.
 const panel=surface(`
   float edge=min(UV.x,1.-UV.x);
   float grain=fb(vec2(P.x+P.z,P.y)*vec2(77.,1.2));
   float rib=.5+.5*cos((P.x-P.z)*136.);
   float glow=.41*fall((P.y-.1)*2.8)+.36*fall((P.y-4.12)*1.7);
   vec3 c=mix(vec3(.012,.012,.014),vec3(.048,.038,.026),grain*grain);
   c+=warm*(glow*(.45+rib*.33)+.031*fall((edge-.064)*68.));
   c+=warm*(.086+glow)*fall(edge*42.)+white*.44*gauss(edge*270.);
   gl_FragColor=vec4(c,1.);
 `)
 const beyond=surface(`
   float shaft=gauss((UV.x-.46)*2.45);
   vec3 c=vec3(.06,.046,.04)+warm*shaft*(.092+.68*fall(P.y*1.72)+.55*fall((P.y-4.25)*1.8));
   gl_FragColor=vec4(c,1.);
 `)
 function slidingGate(angle,portal){
   const half=portal?1.56:.866,h=portal?4.06:5.29,r=portal?9.53:9.704
   if(!portal)push(new T.PlaneGeometry(2*half,h),beyond,...at(angle,9.724,h/2))
   const pair=new T.Group()
   pair.position.set(...at(angle,r,h/2).slice(0,3));pair.rotation.y=-angle
   const leaf=new T.PlaneGeometry(half,h)
   for(const side of [-1,1]){
     const door=new T.Mesh(leaf,panel)
     door.position.x=side*half/2
     pair.add(door)
   }
   scene.add(pair)
   gates.push({pair,half,portal})
 }
 const transom=new T.BoxGeometry(1.35,.032,.032)
 const brass=new T.MeshBasicMaterial({color:0xffdda5,toneMapped:false})
 const recentMarks=new Map()
 doors.recent=names=>{
   for(const [name,mark] of recentMarks)mark.visible=names.has(name)
 }
 doors.update=eye=>{
   // In the overhead view the glass links replace the foreshortened signs.
   for(const sign of signs)sign.visible=eye.y<6.5
   for(const {pair,half,portal} of gates){
     const d=Math.hypot(eye.x-pair.position.x,eye.z-pair.position.z)
     const open=1-T.MathUtils.smoothstep(d,portal?1.73:.86,portal?3.61:2.8)
     pair.visible=open<.999
     if(!pair.visible)continue
     pair.children.forEach((door,i)=>{
       door.scale.x=1-open
       door.position.x=(i-.5)*half*(1+open)
     })
   }
 }
 for(let i=0;i<12;i++){
  const a=i*PI/6,step=PI/6,portal=i===0||i===7,nextPortal=i===6||i===11,opening=portal?half:.09,right=nextPortal?half:.09
  // Warm transom over recently updated rooms. One shared geometry and
  // material across all entrances. Invisible when the room is quiet.
  const glow=new T.Mesh(transom,brass)
  glow.position.set(...at(a,9.44,4.36).slice(0,3));glow.rotation.y=-a
  glow.visible=false;scene.add(glow);recentMarks.set(pillars[i],glow)
  engraving(i,a)
  slidingGate(a,portal)
  arc(9.65,5.43,panes,2.715,0,a+opening,step-opening-right)
  for(let sign of [-1,1]){
   const b=a+sign*opening
   box(.125,5.42,.24,metal,...at(b,9.63,2.71))
   box(.019,5.26,.028,subtle,...at(b-sign*.0065,9.497,2.7))
   box(.042,5.43,.12,metal,...at(b+sign*.012,9.56,2.715))
  }
  if(!portal){
   box(1.82,5.38,.18,velvet,...at(a,9.82,2.69))
   const tag=new T.Mesh(new T.PlaneGeometry(2.16,.54),notice(pillars[i]))
   tag.position.set(...at(a,9.667,1.79).slice(0,3));tag.rotation.y=-a
   scene.add(tag);signs.push(tag)
   box(.24,.015,.035,metal,...at(a,9.66,1.53))
   const door=new T.Mesh(new T.PlaneGeometry(1.69,4.5),new T.MeshBasicMaterial({visible:false}))
   door.position.set(...at(a,9.54,2.25).slice(0,3));door.rotation.y=-a
   door.name=pillars[i];scene.add(door);doors.push(door)
  }
  // Luminous bronze horizon just above the pool
  for(let [h,H,m,r] of [[.081,.16,metal,9.46],[.176,.023,lamp,9.48],[.232,.07,metal,9.54]])
   arc(r,H,m,h,0,a+(portal?half:0),step-(portal||nextPortal?half:0))
 }
 arc(9.59,2.65,dark,6.68)
 for(let [y,h,m] of [[5.31,.036,lamp],[5.38,.09,metal],[5.51,.045,metal],[5.73,.03,metal],[7.63,.09,metal]])arc(9.48,h,m,y)
 ring(6.78,9.76,dark,7.89)
 arc(6.8,.18,metal,7.84)
 arc(6.78,.045,lamp,7.77)
 for(let k=0;k<3;k++)ring(6.84+k*.12,6.867+k*.12,metal,7.875)
 // The opening and the short passage are physically shared between both rooms.
 for(const angle of [0,FAITH]){
 const portalBox=(w,h,d,mat,x,y,z)=>box(w,h,d,mat,x*cos(angle)-z*sin(angle),y,x*sin(angle)+z*cos(angle),-angle)
 const start=-9.49,end=-11.62,mid=(start+end)/2
 for(let s of [-1,1]){
  portalBox(.16,4.34,2.26,stone,s*1.735,2.17,mid)
  for(let z of [start,end,mid]){
   portalBox(.11,4.22,.13,metal,s*1.62,2.11,z)
   portalBox(.012,4.18,.021,subtle,s*1.553,2.09,z)
  }
  for(let y of [.104,.15,4.04])portalBox(.045,.022,2.2,y===.15?subtle:metal,s*1.63,y,mid)
  portalBox(.036,.013,2.29,subtle,s*1.38,.008,mid)
 }
 portalBox(3.44,.14,2.25,dark,0,4.2,mid)
 portalBox(3.47,1.4,.21,velvet,0,4.78,start)
 portalBox(3.52,.046,.045,metal,0,5.371,-9.31)
 for(let z of [start,mid,end]){
  portalBox(3.27,.094,.14,metal,0,4.12,z)
  portalBox(3.14,.012,.019,subtle,0,4.069,z)
 }
 const sign=new T.Mesh(new T.PlaneGeometry(3.12,.78),notice(angle?'Faith':'Learning'))
 sign.position.set(...at(angle,9.35,4.414).slice(0,3));sign.rotation.y=-angle;scene.add(sign);signs.push(sign)
 const exit=new T.Mesh(new T.PlaneGeometry(2.83,.708),notice('The Atrium'))
 exit.position.set(...at(angle,11.84,4.48).slice(0,3));exit.rotation.y=PI-angle;scene.add(exit)
 }
 for(const [r,y,h,m] of [[2.135,.132,.264,metal],[2.148,.248,.02,lamp],[2.175,.136,.138,velvet]]){
  arc(r,h,m,y)
 }
 ring(2.065,2.147,metal,.265)
 poolEdges(scene)
 for(const r of [2.24,9.39]){
  ring(r-.013,r+.013,metal,.008)
 }
 for(let i=0;i<12;i++){
  const a=i*PI/6
  for(const s of [-1,1]){
   const b=a+s*.089
   box(.092,.021,.19,metal,...at(b,7.08,.01))
   box(.048,.022,.109,subtle,...at(b,7.08,.016))
  }
 }
 // Exhibition cove
 const a0=PI+gap,da=full-2*gap
 const soffit=surface(`
   float r=length(P.xz+vec2(0.,17.8));
   float shade=1.-.63*fall((r-6.39)*8.);
   float aperture=fall((r-2.37)*2.8);
   float bounce=fall((r-5.72)*4.5);
   float haze=.92+.08*fb(P.xz*1.72+clock*.009);
   vec3 c=vec3(.012,.012,.016)*(.92+.12*N(P.xz*93.));
   c+=warm*(.125*aperture+.051*bounce);
   c+=cool*.025*fall((r-2.37)*.87)*haze;
   gl_FragColor=vec4(c*shade,1.);
 `)
 arc(6.4,4.93,pearl,2.465,dz,a0,da)
 box(3.61,.87,.15,velvet,0,4.53,-11.65)
 for(const [r,h,y,m] of [[6.354,.105,.054,metal],[6.336,.024,.116,lamp],[6.38,.023,.154,metal],[6.30,.051,3.89,metal],[6.304,.018,3.934,subtle],[6.322,.13,4.023,metal]]){
  arc(r,h,m,y,dz,a0,da)
 }
 ring(5.72,6.45,soffit,3.986,dz)
 arc(5.73,.12,metal,4.031,dz)
 arc(5.724,.024,subtle,4.098,dz)
 ring(2.38,6.48,soffit,4.908,dz)
 for(const r of [2.48,2.56,5.59])ring(r,r+.013,metal,4.904,dz)
 for(let [r,h,y,m] of [[2.38,.08,4.86,metal],[2.37,.035,4.806,lamp]])arc(r,h,m,y,dz)
 // Recessed gallery lights. The falloff continues onto the plaster in the
 // existing wall shader. Only the short section of air above the art glows.
 const wash=surface(`
   vec2 axis=normalize(P.xz+vec2(0.,17.8));
   vec2 radial=vec2(sin(UV.x*6.2831853),cos(UV.x*6.2831853));
   vec2 sight=vec2(dot(V.xz,vec2(-axis.y,axis.x)),-dot(V.xz,axis));
   float incidence=max(0.,dot(radial,sight));
   float feather=incidence*incidence*incidence;
   float travel=3.91-P.y;
   float haze=fall(3.65*travel)*smoothstep(0.,.46,UV.y);
   gl_FragColor=vec4(vec3(1.,.765,.499),.16*feather*haze);
 `,{},{transparent:true,depthWrite:false,side:T.FrontSide,blending:T.AdditiveBlending})
 for(let i=-4;i<=4;i++){
   const a=i*.64
   push(new T.CylinderGeometry(.055,.47,1.26,24,1,true),wash,...at(a,6.043,3.275,dz))
   for(let [r,h,y,mat] of [[.112,.053,3.965,metal],[.088,.028,3.933,velvet],[.068,.015,3.913,lamp]]){
     push(new T.CylinderGeometry(r,r,h,24),mat,...at(a,6.043,y,dz))
   }
 }
 for(const [mat,items] of groups){
  const m=new T.Mesh(mergeGeometries(items),mat);scene.add(m)
 }
 // Skylights are real openings. A bright dome is visible through them.
 const sky=surface(`
  vec3 ray=normalize(P-cameraPosition);
  float sun=pow(max(0.,dot(ray,normalize(vec3(-6.,10.,-5.)))),17.);
  vec2 q=ray.xz/(.35+max(.0,ray.y));
  float haze=fb(q*vec2(3.,7.)+vec2(.005*clock,0.));
  float skyGlow=smoothstep(.08,.98,ray.y)*(.5+haze);
  vec3 twilight=mix(vec3(.013,.017,.026),vec3(.127,.147,.178),skyGlow);
  gl_FragColor=vec4(twilight+white*sun*(.36+1.18*haze),1.);
 `)
 scene.add(new T.Mesh(new T.SphereGeometry(54,48,24),sky))
 return doors
}

// Each half of the pool has a continuous profile, including the two long
// faces of the bridges. Mitre each corner where a straight meets an arc.
function poolEdges(scene){
 const vertices=[],indices=[]
 const profile=[
   [-.144,-.002],[-.134,.012],[-.113,.018],[-.099,.018],
   [-.089,.022],[-.016,.022],[0,.006],[0,-.056],
   [-.009,-.065],[-.034,-.065],[-.034,-.104],[-.021,-.114],
   [-.021,-poolDepth-.035]
 ]
 for(const side of [-1,1]){
  let prev
  for(const [inset,y] of profile){
   const first=vertices.length/3
   for(const [radius,sign] of [[poolOutside-inset,1],[poolInside+inset,-1]]){
    const angle=Math.acos((bridgeHalf+inset)/radius)
    for(let i=0;i<=160;i++){
     const a=sign*(i/80-1)*angle
     vertices.push(side*radius*cos(a),y,radius*sin(a))
    }
   }
   const count=vertices.length/3-first
   if(prev!==undefined)for(let i=0;i<count;i++){
    const j=(i+1)%count
    indices.push(prev+i,prev+j,first+i,first+i,prev+j,first+j)
   }
   prev=first
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 geo.setIndex(indices)
 const mat=surface(`
   float r=length(P.xz);
   float lip=max(max(r-${poolOutside},${poolInside}-r),${bridgeHalf}-abs(P.x));
   float y=P.y;
   float mineral=fb(P.xz*9.+y*2.)+.22*N(P.xz*137.);
   vec3 edge=vec3(.13,.116,.094)*(.71+.49*mineral);
   float top=smoothstep(-.004,.017,y);
   edge*=.47+.53*top;
   float gold=1.-smoothstep(.004,.009,abs(lip-.106));
   edge=mix(edge,vec3(.54,.339,.153)*(.7+.46*mineral),gold*top);
   edge+=warm*.115*gauss((y-.011)*126.);
   // Hidden light beneath the overhang washes down a dark, wet reveal.
   if(y<-.056){
     edge=vec3(.012,.013,.015)*(.7+mineral);
     edge+=warm*(.16*fall((y+.092)*23.)+.85*gauss((y+.092)*110.));
     edge*=1.-.54*gauss((y+${poolDepth})*50.);
   }
   gl_FragColor=vec4(edge,1.);
 `)
 const edge=new T.Mesh(geo,mat)
 edge.name='Pool coping and bridge edges'
 scene.add(edge)
}
