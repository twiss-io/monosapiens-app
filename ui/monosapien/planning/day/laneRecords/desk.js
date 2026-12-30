import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const PI=Math.PI
const volumes={
 Identity:['Principles','#534439'], Health:['Wellbeing','#40594d'], Time:['Planner','#33464b'],
 People:['Address book','#633d36'], Career:['Milestones','#3f4751'], Brand:['Sketchbook','#624635'],
 Business:['Decisions','#303c38'], Finance:['Ledger','#39483b'], Lifestyle:['Travel notes','#425865'],
 Legacy:['Letters','#604438']
}
function walnut(){
 const m=new T.MeshStandardMaterial({color:0x825437,roughness:.49})
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 woodP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwoodP=position;')
  s.fragmentShader='varying vec3 woodP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 p=woodP;
   if(p.y<.62)p=p.yxz;
   float u=p.z+p.y+.008*sin(11.*p.x+9.*p.z)+.022*sin(3.*p.x+p.y);
   u+=.003*cos(5.*p.x+33.*u)+.0017*sin(13.*p.x+115.*u);
   float fibre=u*340.+.4*sin(u*81.);
   float v=.84+.07*sin(41.*u)+.08*sin(125.*u)+.063*sin(fibre);
   v+=.045*sin(4.2*fibre+3.*sin(fibre))*(1.-smoothstep(.4,2.,fwidth(fibre)));
   v-=.060*fract(1021.*sin(dot(floor(p.xz*vec2(490.,1330.)),vec2(12.75,67.4))));
   diffuseColor.rgb*=vec3(v+.025,v,v-.018);
  `)
 }
 return m
}

function canvas(w,h){
 const el=document.createElement('canvas')
 el.width=w;el.height=h
 const tex=new T.CanvasTexture(el)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 return [el.getContext('2d'),tex]
}

// Bindings stay in place. Only the printed plate changes with the selected year.
function plate(name,title,color){
 const [c,tex]=canvas(896,768)
 const envelope=name==='Legacy'
 const paper=envelope||name==='Brand'
 const gilt=paper?'#67492d':'#e2c28e'
 c.fillStyle=paper?'#e7d6b5':color;c.fillRect(0,0,896,768)
 let seed=923
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let i=0;i<896;i++){
  c.fillStyle=i%2?'#00000030':'#fff6dc27'
  c.fillRect(0,i,896,rand()*.9)
  c.fillRect(i,0,rand()*.86,768)
 }
 const wash=c.createLinearGradient(0,0,896,0)
 for(const [x,tint] of [[0,'#21170c60'],[.037,'#fffde713'],[.067,'#150e0958'],[.078,'#ffffff19'],[.35,'#ffffff09'],[1,'#31251430']])wash.addColorStop(x,tint)
 if(!envelope){c.fillStyle=wash;c.fillRect(0,0,896,768)}
 c.strokeStyle=gilt;c.fillStyle=gilt;c.textAlign='center'
 if(envelope){
  c.lineWidth=2;c.strokeStyle='#987249aa'
  c.beginPath();c.moveTo(0,0);c.lineTo(448,318);c.lineTo(896,0);c.stroke()
 }else{
  c.lineWidth=2;c.strokeRect(99,40,755,688)
  c.save();c.translate(477,179)
  for(let i=0;i<12;i++){c.rotate(PI/12);c.beginPath();c.ellipse(0,0,43,69,0,0,PI*2);c.stroke()}
  c.restore()
 }
 const center=envelope?448:477
 c.font='94px Georgia, serif'
 c.fillText(title,center,envelope?483:385,696)
 c.fillRect(center-48,envelope?523:449,96,2)
 const stock=c.getImageData(0,0,896,768)
 function update(row){
  c.putImageData(stock,0,0)
  c.font='italic 57px Georgia, serif'
  let line=String(row?.title||'Begin here').trim().replace(/\s+/g,' ')
  const chars=Array.from(line).slice(0,48)
  while(chars.length && c.measureText(chars.join('')+'…').width>643)chars.pop()
  c.fillText(chars.join('')+(chars.join('')===line?'':'…'),center,envelope?622:575)
  c.font='32px sans-serif'
  c.fillText(row?.date||'MONOSAPIENS',center,envelope?701:658)
  tex.needsUpdate=true
 }
 return {tex,update}
}

export function makeDesk(name){
 const [title,color]=volumes[name]||[name,'#394740']
 const group=new T.Group(),targets=[],parts=new Map(),current=[]
 group.name=name+' · writing desk'
 const mat=(color,roughness=.68,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
 const wood=walnut(),brass=mat(0xb08b51,.42,.34),black=mat(0x29241f,.48)
 const binding=mat(color),paper=mat(0xe6d6b7),felt=mat(0x45372d,.91),clay=mat(0xb5a789,.81)
 // Merge by material and interaction. All coordinates are in desk space.
 function put(g,m,x,y,z,key='',rx=0,ry=0,rz=0){
  g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z)
  if(!parts.has(m))parts.set(m,new Map())
  const batch=parts.get(m)
  if(!batch.has(key))batch.set(key,[])
  batch.get(key).push(g.index?g.toNonIndexed():g)
 }
 function box(m,w,h,d,x,y,z,r=.003,key='',yaw=0,tilt=0){
  put(new RoundedBoxGeometry(w,h,d,1,r),m,x,y,z,key,tilt,yaw)
 }
 function disc(m,r,h,x,y,z,key='',rt=r){
  put(new T.CylinderGeometry(rt,r,h,36),m,x,y,z,key)
 }
 const [shade,alpha]=canvas(128,128)
 const radial=shade.createRadialGradient(64,64,0,64,64,64)
 for(const [r,a] of [[0,1],[.44,.8],[.7,.36],[1,0]])radial.addColorStop(r,'rgba(0,0,0,'+a+')')
 shade.fillStyle=radial;shade.fillRect(0,0,128,128)
 const ao=new T.MeshBasicMaterial({map:alpha,transparent:true,opacity:.6,depthWrite:false})
 function shadow(x,y,z,w,d,angle=0){
  put(new T.PlaneGeometry(w,d),ao,x,y,z,'',-PI/2,angle)
 }
 const top=.764
 box(wood,2.2,.064,.94,0,top-.032,0,.019)
 box(black,2.118,.013,.856,0,.696,0)
 box(wood,2.107,.075,.844,0,.657,0,.012)
 for(const side of [-1,1]){
  for(const edge of [-1,1]){
   const x=.969*side,z=.316*edge
   const leg=new RoundedBoxGeometry(.113,.652,.123,2,.011)
   const a=leg.attributes.position
   for(let i=0;i<a.count;i++){
    const f=.78+a.getY(i)*.62
    a.setXYZ(i,a.getX(i)*f,a.getY(i),a.getZ(i)*f)
   }
   leg.computeVertexNormals()
   put(leg,wood,x,.35,z)
   box(brass,.066,.028,.07,x,.014,z,.004)
   shadow(x,.002,z,.33,.33)
  }
  box(wood,.061,.074,.664,side*.97,.574,0,.012)
  box(wood,.932,.057,.011,side*.474,.661,.422,.004)
  box(brass,.129,.009,.024,side*.474,.663,.439,.003,'archive')
 }
 shadow(0,.001,0,2.85,1.46)
 box(felt,1.13,.008,.741,.018,.768,.043,.004)
 box(mat(0x554438,.87),1.117,.002,.729,.018,.773,.043,.001)
 shadow(.042,.775,.06,1.01,.782)
 const envelope=name==='Legacy',height=envelope?.012:name==='People'?.072:.048
 const tilt=envelope?.035:.157,yaw=name==='Brand'?-.128:.045
 const w=.662,d=.566,z=.041,base=.779+Math.sin(tilt)*d/2
 function book(g,m,y,key='current',rx=0){
  put(g,m,.009+Math.sin(yaw)*y*Math.sin(tilt),base+y*Math.cos(tilt),z+Math.cos(yaw)*y*Math.sin(tilt),key,rx+tilt,yaw)
 }
 if(!envelope){
  // A low sloping rest lifts the far edge toward the reader.
  box(wood,.55,.085,.055,0,.816,-.204,.009)
  box(binding,.674,.011,.581,.009,base,.041,.005,'current',yaw,tilt)
 }
 book(new RoundedBoxGeometry(w-.006,height,d-.01,1,.005),paper,height/2)
 book(new RoundedBoxGeometry(w+.008,.012,d+.008,2,.005),envelope?paper:binding,height+.005)
 const print=plate(name,title,color)
 book(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map:print.tex,roughness:.81}),height+.0116,'current',-PI/2)
 if(envelope){
  const wax=mat(0x7e392b,.53)
  disc(wax,.049,.011,.01,.842,-.014,'current')
  put(new T.TorusGeometry(.037,.0028,6,36),wax,.01,.848,-.014,'current',PI/2)
  disc(brass,.012,.002,.01,.85,-.014,'current')
 }else{
  box(binding,.033,height+.012,d+.004,-.316,base+height*.51,.053,.01,'current',yaw,tilt)
  if(name==='People'){
   for(let i=0;i<5;i++)box(i%2?brass:clay,.033,.008,.078,.343,base+height*.45+.032-i*.014,-.16+i*.091,.003,'archive',yaw,tilt)
  }else if(name==='Business'){
   box(felt,.186,.013,.117,.28,base+height+.017,.04,.004,'current',yaw,tilt)
   disc(brass,.017,.008,.238,base+height+.027,.032,'current')
  }else if(name==='Brand'){
   for(let i=0;i<9;i++)put(new T.TorusGeometry(.034,.0033,7,24),brass,-.32+i*.007,base+height*.67+.033-i*.009,-.192+i*.058,'current',0,yaw)
  }else{
   box(mat(0x8f5936),.03,.006,.114,.202,.785,.319,.002,'current',.08)
  }
 }
 // The pen adds a fresh record. It rests across a slim, scooped cradle.
 box(wood,.106,.014,.344,.464,.782,.07,.007,'add',-.09)
 shadow(.455,.791,.08,.077,.42,-.09)
 for(const [offset,radius,len,m,end] of [[0,.012,.218,black],[.13,.012,.044,brass,.001],[-.141,.014,.069,black],[-.106,.014,.009,brass],[-.176,.013,.005,brass]]){
  put(new T.CylinderGeometry(end??radius,radius,len,20),m,.464-.09*offset,.803,.077+offset,'add',PI/2,-.09)
 }
 box(brass,.004,.004,.063,.477,.817,-.052,.002,'add',-.09)

 // Stoneware vessel with asymmetrical olive stems and curled leaves.
 const vx=-.789,vz=-.123
 shadow(vx+.035,top+.001,vz+.025,.53,.419)
 const profile=[[0,0],[.084,0],[.095,.014],[.121,.061],[.126,.117],[.108,.175],[.066,.215],[.046,.239],[.045,.287],[.05,.296],[.05,.302],[.043,.304],[.036,.294],[.036,.236],[.01,.203]]
 put(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),48),clay,vx,top,vz)
 disc(black,.036,.003,vx,top+.239,vz)
 const twig=mat(0x645237),greens=[mat(0x546039),mat(0x758053),mat(0x374a32)]
 greens.forEach(m=>m.side=T.DoubleSide)
 for(const [j,dx,dy,dz] of [[0,-.232,.641,.055],[1,.157,.773,-.037],[2,.254,.51,.145],[3,-.044,.609,-.155]]){
  const path=new T.CatmullRomCurve3([new T.Vector3(0,.203,0),new T.Vector3(dx*.08,.312,dz*.1),new T.Vector3(dx*.57,dy*.78,dz*.48),new T.Vector3(dx,dy,dz)])
  put(new T.TubeGeometry(path,10,.003,5,false),twig,vx,top,vz)
  for(let k=0;k<10;k++){
   const pos=path.getPoint(.48+.057*k),leaf=new T.PlaneGeometry(.044,.119,2,6)
   const p=leaf.attributes.position
   for(let i=0;i<p.count;i++){
    const f=p.getY(i)/.119+.5
    p.setXYZ(i,p.getX(i)*Math.sin(PI*f),f*.119,.017*Math.sin(PI*f)+Math.abs(p.getX(i))*.26)
   }
   leaf.computeVertexNormals()
   put(leaf,greens[(k+j)%3],vx+pos.x,top+pos.y,vz+pos.z,'',.28*Math.cos(k),j*1.93+k*2.56,1.04+.44*Math.sin(k*4.53+j))
  }
 }
 // The second object is the archive. A different physical cue in each room.
 const x=.802
 shadow(x+.017,top+.001,.005,.56,.554)
 if(name==='Health'){
  disc(wood,.132,.012,x,.771,0,'archive')
  const glass=new T.MeshStandardMaterial({color:0xdbe6dc,transparent:true,opacity:.29,roughness:.27,side:T.DoubleSide,depthWrite:false})
  disc(glass,.083,.244,x,.9,0,'archive',.097)
  disc(mat(0x7d9c95,.28),.081,.131,x,.853,0,'archive',.088)
  put(new T.TorusGeometry(.096,.003,7,48),paper,x,1.022,0,'archive',PI/2)
 }else if(name==='Time'||name==='Lifestyle'){
  box(wood,.35,.031,.42,x,.78,0,.015,'archive')
  if(name==='Time')box(felt,.079,.015,.395,x,.802,0,.007,'archive')
  const r=name==='Time'?.099:.131
  disc(brass,r,.031,x,.826,0,'archive')
  disc(paper,r-.01,.005,x,.843,0,'archive')
  for(let i=0;i<12;i++){
   const a=PI*i/6
   box(black,.003,.002,.014,x+Math.sin(a)*(r-.025),.847,Math.cos(a)*(r-.025),.001,'archive',a)
  }
  for(const [i,angle] of (name==='Time'?[.94,-.96]:[.34,.34+PI]).entries()){
   const l=i?.054:.071
   box(i?black:binding,.008,.004,l,x-Math.sin(angle)*l/2,.851,-Math.cos(angle)*l/2,.002,'archive',angle)
  }
  disc(brass,.008,.005,x,.855,0,'archive')
 }else{
  const n=name==='Career'?4:name==='Finance'?3:2
  for(let i=0;i<n;i++){
   const y=top+.028+.057*i,a=i%2?-.104:.045
   box(paper,.324,.043,.399,x,y,0,.005,'archive',a)
   for(const h of [-.024,.024])box(i%2?binding:felt,.339,.008,.415,x,y+h,0,.004,'archive',a)
   box(i%2?binding:felt,.016,.055,.414,x-.164,y,.164*Math.sin(a),.007,'archive',a)
  }
  if(name==='Finance'||name==='Identity'){
   for(let i=0;i<3;i++)disc(i===1?brass:clay,.061,.009,x+.024*i-.046,top+n*.057+.003+i*.009,.012*i,'archive')
  }
 }
 for(const [material,sets] of parts)for(const [key,geos] of sets){
  const mesh=new T.Mesh(geos.length===1?geos[0]:mergeGeometries(geos),material)
  mesh.castShadow=mesh.receiveShadow=!material.transparent
  mesh.name=name+' · '+(key||'desk')
  if(key){
   targets.push(mesh)
   if(key==='current')current.push(mesh)
   else mesh.userData.action=key
  }
  group.add(mesh)
 }
 function show(rows=[]){
  const row=rows[0]
  print.update(row)
  for(const mesh of current){
   delete mesh.userData.action;delete mesh.userData.index
   if(row)mesh.userData.index=0
   else mesh.userData.action='add'
  }
 }
 show()
 return {group,targets,show}
}
