import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const pi=Math.PI
function upholstery(tone){
 const m=new T.MeshStandardMaterial({color:tone,roughness:.86})
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 seatP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nseatP=position;')
  s.fragmentShader='varying vec3 seatP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 q=floor(seatP*480.);
   float stitch=fract(3937.*sin(dot(q,vec3(7.28,15.15,23.9))));
   diffuseColor.rgb*=.915+.14*stitch+.022*cos(420.*seatP.y);
  `)
 }
 return m
}
function walnut(){
 const m=new T.MeshStandardMaterial({color:0x865938,roughness:.45})
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 tableP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntableP=position;')
  s.fragmentShader='varying vec3 tableP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec3 p=tableP;
   float z=p.z+.014*sin(3.4*p.x+2.1*p.z)+.003*sin(p.x*7.+p.z*19.)+.006*sin(p.z*33.)+.13*p.y;
   float wave=z*137.+.75*sin(6.1*p.x+z*97.);
   float fibre=.85+.093*sin(z*48.)+.065*cos(wave)+.063*sin(4.1*wave);
   fibre+=.038*sin(8.7*wave)*(1.-smoothstep(.1,.8,fwidth(wave)));
   diffuseColor.rgb*=vec3(fibre+.04,fibre,fibre-.02);
  `)
 }
 return m
}
function sheet(w,h){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 return [canvas.getContext('2d'),tex]
}
function printCover(board){
 const [c,map]=sheet(768,672)
 function write(row){
  c.fillStyle=board?'#303933':'#643c31';c.fillRect(0,0,768,672)
  c.fillStyle='#14111055';c.fillRect(35,0,12,672)
  c.fillStyle='#eed4a2';c.strokeStyle='#dcb779';c.textAlign='center'
  c.lineWidth=2;c.strokeRect(78,30,662,612)
  for(let i=0;i<12;i++){
   c.beginPath();c.ellipse(409,152,56,39,i*pi/12,0,2*pi);c.stroke()
  }
  c.font='86px Georgia,serif';c.fillText(board?'Decisions':'Address book',409,337,583)
  c.fillRect(362,389,94,2)
  const title=Array.from(String(row?.title||'Begin here').trim().replace(/\s+/g,' '))
  c.font='italic 52px Georgia,serif'
  c.fillText(title.slice(0,23).join('')+(title.length>23?'…':''),409,488,583)
  c.font='29px sans-serif';c.fillText(row?.date||'MONOSAPIENS',409,576)
  map.needsUpdate=true
 }
 return {map,write}
}

// Coordinates below are local to the table. A chair faces local +Z.
export function seating(scene,name){
 const board=name==='Business',originX=-.8,originZ=-1.1
 const room=new T.Group(),targets=[],obstacles=[],latest=[],batches=new Map()
 room.name=name+(board?' · boardroom':' · salon')
 room.position.set(originX,0,originZ);scene.add(room)
 const mat=(color,roughness=.65,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
 const wood=walnut(),dark=mat(0x38261e,.56),metal=mat(0xb29465,.42,.43),ink=mat(0x25221f,.41)
 const cloth=upholstery(board?0x73513f:0xe8d9bf),seam=mat(board?0x55392e:0xc3af92)
 const paper=mat(0xf1e4cb),cover=mat(board?0x303933:0x643c31),felt=mat(0x45332b,.81)
 let placement=new T.Matrix4()
 function local(x=0,z=0,a=0){
  placement=new T.Matrix4().makeRotationY(a).setPosition(x,0,z)
 }
 function put(g,m,x,y,z,key='',rx=0,ry=0,rz=0){
  g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z);g.applyMatrix4(placement)
  if(!batches.has(m))batches.set(m,new Map())
  const sets=batches.get(m)
  if(!sets.has(key))sets.set(key,[])
  sets.get(key).push(g.index?g.toNonIndexed():g)
 }
 function box(m,w,h,d,x,y,z,r=.008,key='',tilt=0,yaw=0){
  put(new RoundedBoxGeometry(w,h,d,r<.02?1:3,r),m,x,y,z,key,tilt,yaw)
 }
 function disc(m,r,h,x,y,z,rt=r,key=''){
  put(new T.CylinderGeometry(rt,r,h,40),m,x,y,z,key)
 }
 const [ctx,map]=sheet(128,128)
 const fade=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [r,v] of [[0,.89],[.42,.73],[.7,.29],[1,0]])fade.addColorStop(r,'rgba(0,0,0,'+v+')')
 ctx.fillStyle=fade;ctx.fillRect(0,0,128,128)
 const shade=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.74})
 function shadow(w,d,x=0,z=0,y=.006){
  put(new T.PlaneGeometry(w,d),shade,x,y,z,'',-pi/2)
 }
 // Wrap the back cushion into the armrests without faceting the silhouette.
 function shell(m,radius,height,thickness,sweep,y){
  const verts=[]
  const pt=(ang,v)=>{
   const u=ang/sweep
   const rise=.27
   const top=height/2-rise*Math.pow(Math.abs(u),2.25)
   const bottom=-height/2
   const r=radius+thickness*.5*Math.cos(v)
   const h=(top+bottom)/2+(top-bottom-thickness)*.5*Math.sign(Math.sin(v))+thickness*.5*Math.sin(v)
   return [r*Math.sin(ang),h,-r*Math.cos(ang)]
  }
  const angles=[]
  for(let i=0;i<=6;i++)angles.push(.001+(pi-.002)*i/6)
  for(let i=0;i<=6;i++)angles.push(pi+.001+(pi-.002)*i/6)
  const sides=angles.length,steps=56,index=[]
  for(let i=0;i<=steps;i++){
   const t=sweep*(i/steps*2-1)
   for(let j=0;j<sides;j++){
    verts.push(...pt(t,angles[j]))
    if(i===steps)continue
    const q=i*sides+j,n=i*sides+(j+1)%sides
    index.push(q,n,q+sides,n,n+sides,q+sides)
   }
  }
  for(let j=1;j<sides-1;j++){
   const last=steps*sides
   index.push(0,j+1,j,last,last+j,last+j+1)
  }
  const body=new T.BufferGeometry()
  body.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  body.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(verts.length/3*2),2))
  body.setIndex(index);body.computeVertexNormals()
  put(body,m,0,y,0)
 }
 function chair(x,z,a){
  local(x,z,a);obstacles.push([originX+x,originZ+z,board?.62:.83])
  if(board){
   shadow(1.14,1.06)
   disc(ink,.062,.269,0,.225,0,.041)
   disc(metal,.064,.028,0,.225,0)
   for(let i=0;i<5;i++){
    const ang=i*pi*.4,dx=Math.sin(ang),dz=Math.cos(ang)
    box(ink,.05,.037,.347,dx*.152,.086,dz*.152,.013,'',0,ang)
    put(new T.CylinderGeometry(.041,.041,.06,14),ink,dx*.3,.042,dz*.3,'',0,ang,pi/2)
    shadow(.18,.18,dx*.3,dz*.3)
   }
   box(dark,.598,.072,.536,0,.362,0,.034)
   box(cloth,.605,.133,.544,0,.45,.032,.063)
   box(dark,.613,.576,.077,0,.731,-.243,.038,'',-.13)
   box(cloth,.59,.588,.112,0,.75,-.192,.054,'',-.13)
   for(const s of [-1,1]){
    box(dark,.037,.281,.05,.312*s,.514,.109,.017)
    box(cloth,.067,.063,.403,.309*s,.661,-.009,.03)
   }
  }else{
   shadow(1.67,1.48)
   disc(dark,.419,.126,0,.086,0,.469)
   disc(metal,.461,.014,0,.147,0)
   disc(cloth,.474,.127,0,.208,0,.502)
   shell(cloth,.463,.734,.154,1.924,.512)
   disc(seam,.403,.018,0,.292,.055)
   const seat=new T.SphereGeometry(1,36,16)
   seat.scale(.44,.124,.402)
   put(seat,cloth,0,.342,.079)
   box(cloth,.617,.445,.206,0,.59,-.208,.099,'',-.26)
   box(upholstery(0xae8a64),.445,.207,.162,.024,.497,-.034,.077,'',-.22,.06)
  }
 }
 if(board){
  for(const x of [-1.27,0,1.27])chair(x,-1.086,-x*.11)
  chair(-2.376,0,pi*.5);chair(2.376,0,-pi*.5)
  chair(-1.158,1.105,pi-.143);chair(1.286,1.116,pi+.17)
 }else{
  chair(-1.466,-.063,1.202);chair(1.499,-.111,-1.187);chair(-.167,-1.327,.16)
 }
 local()
 const top=board?.769:.494
 // Rounded edge profile, softened oval plan and recessed shadow line.
 function oval(m,w,d,y,h,key=''){
  const points=[[0,0],[.973,0],[.994,.17],[1,.48],[.998,.8],[.988,.98],[.979,1],[0,1]]
  const g=new T.LatheGeometry(points.map(([r,v])=>new T.Vector2(r,h*v)),96)
  const p=g.attributes.position
  const edge=v=>Math.sign(v)*Math.pow(Math.abs(v),board?.61:.87)
  for(let i=0;i<p.count;i++){
   const r=Math.hypot(p.getX(i),p.getZ(i))||1
   p.setXYZ(i,w*r*edge(p.getX(i)/r),p.getY(i),d*r*edge(p.getZ(i)/r))
  }
  g.computeVertexNormals();put(g,m,0,y,0,key)
 }
 const w=board?2.055:.839,d=board?.766:.624
 shadow(2.7*w,3.1*d)
 for(const x of board?[-1.11,1.11]:[0]){
  local(x,0)
  shadow(1.45,1.39)
  disc(dark,.398,.043,0,.022,0)
  disc(metal,.386,.012,0,.05,0)
  disc(dark,.371,top-.135,0,(top-.135)/2+.056,0,.328)
  for(let i=0;i<32;i++){
   const a=pi*i/16
   box(wood,.058,top-.149,.033,.345*Math.sin(a),top/2-.011,.345*Math.cos(a),.011,'',0,a)
  }
 }
 local()
 if(board)for(const x of [-1.31,0,1.31])obstacles.push([originX+x,originZ,1.08])
 else obstacles.push([originX,originZ,1.012])
 oval(dark,w-.073,d-.041,top-.103,.058)
 oval(metal,w-.046,d-.032,top-.068,.008)
 oval(wood,w,d,top-.061,.061,'archive')
 const book=printCover(board)
 local(.064,board?.272:.071,.08)
 shadow(.87,.727,0,0,top+.001)
 const h=board?.029:.065
 box(cover,.55,.015,.482,0,top+.008,0,.007,'latest')
 box(paper,.528,h,.466,0,top+.015+h/2,0,.004,'latest')
 box(cover,.55,.015,.482,0,top+.021+h,0,.007,'latest')
 box(cover,.026,h+.025,.48,-.266,top+.015+h/2,0,.01,'latest')
 put(new T.PlaneGeometry(.538,.471),new T.MeshStandardMaterial({map:book.map,roughness:.81}),0,top+.029+h,0,'latest',-pi/2)
 if(!board)for(let i=0;i<4;i++)box(i%2?metal:paper,.033,.006,.072,.268,top+.048,-.156+.097*i,.003,'archive')
 for(const [x,z,a] of board?[[-1.13,.29,.064],[1.18,.28,-.068],[-1.02,-.371,pi],[.29,-.35,pi-.09]]:[[-.473,.014,.17]]){
  local(x,z,a)
  if(board)box(felt,.641,.009,.407,0,top+.005,0,.004,'archive')
  box(paper,.242,.009,.304,-.022,top+.015,0,.004,'add')
  for(let i=0;i<5;i++)box(seam,.166,.0008,.0015,-.029,top+.0198,-.077+i*.025,.0002,'add')
  box(metal,.062,.001,.006,-.078,top+.02,-.115,.0004,'add')
  put(new T.CylinderGeometry(.009,.009,.212,12),ink,.068,top+.03,.014,'add',pi/2,-.23)
  put(new T.CylinderGeometry(.001,.009,.033,12),metal,.04,top+.03,.133,'add',pi/2,-.23)
 }
 local(board?1.524:.485,-.057)
 shadow(.36,.34,0,0,top+.002)
 disc(dark,.129,.013,0,top+.007,0,.128,'archive')
 disc(paper,.08,.146,0,top+.088,0,.096,'archive')
 disc(felt,.087,.003,0,top+.162,0,.087,'archive')
 put(new T.TorusGeometry(.056,.011,9,24),paper,.102,top+.087,0,'archive')
 for(const [material,sets] of batches)for(const [key,geos] of sets){
  const mesh=new T.Mesh(geos.length===1?geos[0]:mergeGeometries(geos),material)
  mesh.name=name+' · '+(key||'seating')
  mesh.castShadow=mesh.receiveShadow=!material.transparent
  if(key){
   targets.push(mesh)
   if(key==='latest')latest.push(mesh)
   else mesh.userData.action=key
  }
  room.add(mesh)
 }
 function show(rows=[]){
  book.write(rows[0])
  for(const mesh of latest){
   mesh.userData.action=rows[0]?'archive':'add'
   if(rows[0])mesh.userData.index=0
   else delete mesh.userData.index
  }
 }
 show()
 return {targets,obstacles,show}
}


// A low linen sofa faces into the room. Its front is clear for the walk
// around the coffee table. The rug stays below every furniture shadow.
export function leisure(scene,name){
 const cinema=name==='Lifestyle',cx=cinema?-.15:-1.02
 const group=new T.Group(),targets=[],latest=[],batches=new Map()
 group.name=name+' · sitting room';group.position.x=cx;scene.add(group)
 const obstacles=[[-.83,-2.08,.79],[0,-2.08,.79],[.83,-2.08,.79],[0,-.48,.894]]
 obstacles.forEach(p=>{p[0]+=cx})
 const mat=(color,roughness=.66,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
 const wood=walnut(),feet=mat(0x503220),gold=mat(0xb89156,.45,.33)
 const ivory=upholstery(0xe4dac3),piping=mat(0xb9aa90)
 const sage=upholstery(cinema?0x3c847a:0x7f8c62),clay=upholstery(cinema?0xc86d46:0xbb8a44)
 const porcelain=mat(0xf5ead5,.36),paper=mat(0xecdabb),ink=mat(0x4a362c)
 function put(g,m,x,y,z,key='',rx=0,ry=0,rz=0){
  g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z)
  if(!batches.has(m))batches.set(m,new Map())
  const batch=batches.get(m)
  if(!batch.has(key))batch.set(key,[])
  batch.get(key).push(g.index?g.toNonIndexed():g)
 }
 function box(m,w,h,d,x,y,z,r=.008,key='',rx=0,ry=0,rz=0){
  put(new RoundedBoxGeometry(w,h,d,r>.06?4:1,r),m,x,y,z,key,rx,ry,rz)
 }
 function lathe(m,profile,x,y,z,key='',ratio=1){
  const g=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),64)
  g.scale(1,1,ratio);put(g,m,x,y,z,key)
 }
 const [a,alpha]=sheet(128,128)
 const fade=a.createRadialGradient(64,64,0,64,64,64)
 for(const [r,f] of [[0,.9],[.5,.72],[.75,.23],[1,0]])fade.addColorStop(r,'rgba(0,0,0,'+f+')')
 a.fillStyle=fade;a.fillRect(0,0,128,128)
 const ao=new T.MeshBasicMaterial({map:alpha,transparent:true,depthWrite:false,opacity:.7})
 function shade(w,d,x,y,z){put(new T.PlaneGeometry(w,d),ao,x,y,z,'',-pi/2)}

 // Striated, yarn-dyed rug with a quiet woven border.
 const [rug,thread]=sheet(1024,1024)
 rug.fillStyle=cinema?'#b59b77':'#c4aa82';rug.fillRect(0,0,1024,1024)
 for(const [edge,color,width] of [[10,'#655440',4],[25,'#eee3c8',2],[43,cinema?'#43645b':'#936643',12],[54,'#594d35',3],[75,'#dcd0b4',2]]){
  rug.strokeStyle=color;rug.lineWidth=width;rug.strokeRect(edge,edge,1024-2*edge,1024-2*edge)
 }
 for(let j=0;j<1024;j++){
  rug.fillStyle=j%3?'#2d1a102a':'#fef6e74f'
  rug.fillRect(0,j,1024,.62+.37*Math.sin(j*47.2))
  rug.fillRect(j,0,.63,1024)
 }
 put(new T.PlaneGeometry(2.88,3.15),new T.MeshStandardMaterial({map:thread,roughness:.96}),0,.012,-1.074,'',-pi/2)
 shade(2.86,1.82,0,.016,-2.01)
 for(const s of [-1,1]){
  for(const z of [-2.437,-1.719])box(feet,.108,.178,.117,s*1.101,.109,z,.011)
  box(ivory,.231,.516,.988,s*1.209,.417,-2.054,.109)
 }
 box(feet,2.472,.075,.876,0,.156,-2.071,.021)
 box(ivory,2.57,.143,.946,0,.252,-2.055,.068)
 box(ivory,2.49,.66,.208,0,.555,-2.426,.104,'',-.115)
 for(const x of [-.547,.547]){
  box(ivory,1.087,.199,.819,x,.421,-1.942,.093)
  box(piping,.966,.005,.006,x,.423,-1.531,.002)
  box(ivory,1.094,.577,.292,x,.706,-2.26,.139,'',-.181)
 }
 // Pillow edges taper and gather while the centre remains slightly plump.
 function pillow(m,w,h,x,y,z,yaw,roll){
  const g=new RoundedBoxGeometry(w,h,.171,7,.073),p=g.attributes.position
  for(let i=0;i<p.count;i++){
   const u=p.getX(i)*2/w,v=p.getY(i)*2/h
   const edge=Math.max(Math.abs(u),Math.abs(v))
   const tuck=.089*Math.cos((u+v)*17)*edge**7
   p.setXYZ(i,p.getX(i)*(.936+.08*v*v),p.getY(i)*(.943+.07*u*u),p.getZ(i)*(1.36-.79*edge**3+tuck))
  }
  g.computeVertexNormals();put(g,m,x,y,z,'',-.24,yaw,roll)
 }
 pillow(sage,.506,.484,-.876,.74,-1.984,.43,.104)
 pillow(clay,.424,.404,-.701,.683,-1.838,.318,-.198)
 pillow(clay,.492,.471,.869,.75,-1.983,-.42,-.153)
 pillow(sage,.586,.267,.702,.628,-1.793,-.209,.092)

 // Turned walnut and a narrow inset ribbon of bronze.
 const cz=-.48,top=.501
 shade(2.009,1.451,0,.016,cz)
 lathe(feet,[[0,.016],[.453,.016],[.484,.034],[.483,.071],[.328,.116],[.299,.317],[.54,.424],[0,.424]],0,0,cz,'',.78)
 lathe(gold,[[.471,.058],[.485,.058],[.485,.068],[.471,.068]],0,0,cz,'',.78)
 lathe(wood,[[0,.407],[.718,.407],[.791,.44],[.803,.474],[.795,.495],[.78,top],[0,top]],0,0,cz,'archive',.70)
 const [c,map]=sheet(1024,612)
 const page=new T.MeshStandardMaterial({map,roughness:.81})
 if(cinema){
  shade(.63,.54,-.325,top+.001,-.587)
  lathe(porcelain,[[0,0],[.093,0],[.147,.041],[.197,.135],[.205,.19],[.198,.193],[.181,.14],[0,.136]],-.325,top,-.587,'film')
  const corn=[mat(0xe7bc72),mat(0xffedbf),mat(0xffdc96)]
  for(let i=0;i<82;i++){
   const t=i*2.4,r=.169*Math.sqrt(i/82),k=.024+.009*Math.sin(i*7.61)
   const g=new T.IcosahedronGeometry(k,1)
   g.scale(1,.85,1.16)
   put(g,corn[i%3],-.325+r*Math.cos(t),top+.269-r*r*2.49+.007*Math.cos(i*13),-.587+r*Math.sin(t),'film',i*.47,t)
  }
  // Letterpress admission ticket on the near side of the bowl.
  c.fillStyle='#f7e4b3';c.fillRect(0,0,1024,612)
  c.fillStyle='#b35137'
  for(let i=0;i<16;i++){
   c.fillRect(i*64,0,34,80);c.fillRect(i*64,532,34,80)
  }
  c.textAlign='center';c.font='129px Georgia,serif';c.fillText('Movie night',512,306)
  c.font='46px sans-serif';c.fillText('A D M I T    O N E',512,423)
  box(paper,.402,.009,.227,-.218,.507,-.239,.004,'film',0,-.115)
  put(new T.PlaneGeometry(.4,.225),page,-.218,.512,-.239,'film',-pi/2,-.115)
  shade(.59,.58,.298,top+.001,-.405)
  lathe(porcelain,[[0,0],[.139,0],[.217,.036],[.217,.044],[.167,.039],[.123,.017],[0,.017]],.298,top,-.405,'dining')
  const orange=mat(0xe7922c,.75),lemon=mat(0xe9be54,.71),leaf=mat(0x51693c)
  for(const [x,y,z,m] of [[.21,.604,-.431,orange],[.353,.597,-.467,lemon],[.312,.616,-.334,orange],[.32,.71,-.41,orange]]){
   put(new T.SphereGeometry(.076,20,14),m,x,y,z,'dining')
   const g=new T.SphereGeometry(1,14,7)
   g.scale(.056,.007,.018)
   put(g,leaf,x+.032,y+.077,z,'dining',0,z*12,.29)
  }
  const teal=mat(0x40776d,.36)
  lathe(teal,[[0,0],[.062,0],[.078,.135],[.072,.135],[.067,.121],[0,.121]],.091,top,-.735,'dining')
  put(new T.CylinderGeometry(.068,.068,.003,30),ink,.091,top+.122,-.735,'dining')
  put(new T.TorusGeometry(.044,.01,8,26),teal,.173,.582,-.735,'dining')
 }else{
  shade(1.08,.728,-.082,top+.001,cz)
  box(feet,.874,.03,.538,-.082,.518,cz,.01,'latest')
  // The bound sketch and a dated dedication share the same paper surface.
  for(const s of [-1,1]){
   box(paper,.419,.044,.513,-.082+s*.211,.558,cz,.011,'latest',0,0,s*.051)
  }
  const album=new T.PlaneGeometry(.832,.504,64,1),p=album.attributes.position
  for(let i=0;i<p.count;i++){
   const f=Math.abs(p.getX(i)/.416)
   p.setZ(i,.019*f+.008*Math.sin(f*pi))
  }
  album.computeVertexNormals()
  put(album,page,-.082,.579,cz,'latest',-pi/2)
  box(mat(0x964831),.028,.003,.133,-.082,.541,-.197,.001,'latest',0,.066)
  lathe(porcelain,[[0,0],[.075,0],[.085,.129],[.077,.129],[.074,.118],[0,.118]],.51,top,-.53,'add')
  put(new T.CylinderGeometry(.076,.076,.002,30),ink,.51,top+.119,-.53,'add')
  put(new T.TorusGeometry(.047,.011,8,28),porcelain,.589,.575,-.53,'add')
 }
 function show(rows=[]){
  if(cinema)return
  const row=rows[0]
  c.fillStyle='#efdfbd';c.fillRect(0,0,1024,612)
  const wash=c.createLinearGradient(414,0,610,0)
  for(const [s,t] of [[0,'#7a583800'],[.49,'#75522c6b'],[.505,'#654524ab'],[1,'#9b734200']])wash.addColorStop(s,t)
  c.fillStyle=wash;c.fillRect(410,0,210,612)
  // Botanical frontispiece. No invented portraits or family information.
  c.strokeStyle='#825b36';c.lineWidth=5;c.beginPath();c.moveTo(136,525)
  c.bezierCurveTo(294,371,180,279,382,105);c.stroke()
  for(let i=0;i<11;i++){
   const f=i/11,s=i%2?1:-1
   c.fillStyle=['#707f56','#af763e','#889165'][i%3]
   c.beginPath();c.ellipse(181+f*86+f**3*106+s*47,442-333*f,63-18*f,19,-s*.64,0,2*pi);c.fill()
  }
  c.fillStyle='#60402e';c.textAlign='center';c.font='61px Georgia,serif'
  c.fillText('Family letters',768,202,413)
  c.fillRect(713,252,110,2)
  const title=Array.from(String(row?.title||'Write a letter').trim().replace(/\s+/g,' '))
  c.font='italic 44px Georgia,serif';c.fillText(title.slice(0,23).join('')+(title.length>23?'…':''),768,343,406)
  c.font='27px sans-serif';c.fillText(row?.date||'MONOSAPIENS',768,427)
  map.needsUpdate=true
  for(const mesh of latest)mesh.userData=row?{index:0,action:'archive'}:{action:'add'}
 }
 for(const [material,sets] of batches)for(const [key,geos] of sets){
  const mesh=new T.Mesh(geos.length===1?geos[0]:mergeGeometries(geos),material)
  mesh.name=name+' · '+(key||'lounge')
  mesh.castShadow=mesh.receiveShadow=!material.transparent
  if(key){
   targets.push(mesh)
   if(key==='latest')latest.push(mesh)
   else mesh.userData.action=key
  }
  group.add(mesh)
 }
 show()
 return {targets,obstacles,show}
}
