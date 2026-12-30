import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Only dates go on the cover. Journal text stays private until the reader
// opens the book. A reused canvas holds the woven cloth and stamped foil.
function cover(){
 const cloth=document.createElement('canvas')
 cloth.width=768;cloth.height=1024
 const c=cloth.getContext('2d')
 c.fillStyle='#293e36';c.fillRect(0,0,768,1024)
 let seed=410
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 for(let n=0;n<1024;n++){
   c.fillStyle=n%2?'#071e1660':'#fdf2c721'
   c.fillRect(0,n,768,random())
   c.fillRect(n,0,random(),1024)
 }
 const light=c.createLinearGradient(0,0,750,0)
 for(const [x,tint] of [[0,'#fff1cc40'],[.06,'#201f1817'],[.073,'#00000099'],[.09,'#ffebc538'],[.28,'#fff8e212'],[1,'#101b1590']])light.addColorStop(x,tint)
 c.fillStyle=light;c.fillRect(0,0,768,1024)
 const stock=c.getImageData(0,0,768,1024)
 const tex=new T.CanvasTexture(cloth)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 const foil=c.createLinearGradient(12,48,738,916)
 for(const [x,tint] of [[0,'#ceaa6e'],[.41,'#ffefc9'],[.56,'#e9c17c'],[1,'#fff1bc']])foil.addColorStop(x,tint)
 c.strokeStyle=foil;c.fillStyle=foil;c.textAlign='center'
 function print(latest,n){
   c.putImageData(stock,0,0)
   c.lineWidth=3.2;c.strokeRect(96,46,626,932)
   c.lineWidth=1;c.strokeRect(106,56,606,912)
   c.save();c.translate(409,243)
   c.lineWidth=2.7
   for(let j=0;j<12;j++){
     c.rotate(Math.PI/12);c.beginPath();c.ellipse(0,0,65,103,0,0,2*Math.PI);c.stroke()
   }
   c.restore()
   c.font='300 111px Fraunces, Georgia'
   c.fillText('Journal',409,507)
   c.font='300 136px Fraunces, Georgia'
   c.fillText(latest?.slice(0,4) || String(new Date().getFullYear()),409,676)
   c.fillRect(351,741,116,3)
   c.font='47px Inter, sans-serif'
   if(latest){
     const day=new Date(latest+'T12:00:00')
     c.fillText('Last entry   '+day.toLocaleDateString('en-GB',{day:'numeric',month:'short'}),409,838)
     c.fillText(n===1?'1 day saved':n+' days saved',409,907)
   }else c.fillText('Begin here',409,868)
   tex.needsUpdate=true
 }
 return {tex,print}
}

export function zenBook(room){
 const desk=new T.Group()
 desk.name='Journal desk'
 desk.position.set(-.16,0,-20.37)
 desk.rotation.y=.13
 room.add(desk)
 const parts=new Map()
 function finish(color,roughness=.6,metalness=0){
   return new T.MeshStandardMaterial({color,roughness,metalness})
 }
 const ink=finish(0x1b1917,.32),linen=finish(0x253a33),paper=finish(0xf2dfba)
 const gold=finish(0xe4bc73,.29,.65),oak=finish(0x6c4026,.43)
 const stone=finish(0xb4a48a)
 oak.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 deskP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n deskP=position;')
   shader.fragmentShader='varying vec3 deskP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float fibre=deskP.z+deskP.y+.012*sin(deskP.x*4.)+.014*sin(deskP.z*13.);
    fibre+=.011*sin(deskP.z*17.+deskP.x*7.)+.002*sin(deskP.z*71.+deskP.x*14.);
    float grain=.81+.115*sin(fibre*63.)+.09*sin(fibre*284.+sin(49.*fibre));
    grain+=.057*sin(787.*fibre+4.*sin(122.*fibre));
    diffuseColor.rgb*=grain;
   `).replace('#include <aomap_fragment>',`
    #include <aomap_fragment>
    vec2 ledge=max(abs(deskP.xz-vec2(-.142,.188))-vec2(.257,.033),0.);
    float well=max(0.,distance(deskP.xz,vec2(.421,.072))-.127);
    float shadow=.82*exp(-well*29.)+.71*exp(-length(ledge)*22.);
    float contact=1.-shadow*(1.-smoothstep(.637,.69,deskP.y));
    reflectedLight.directDiffuse*=contact;
    reflectedLight.indirectDiffuse*=contact;
    reflectedLight.indirectSpecular*=contact;
   `)
 }
 function add(g,m,x,y,z,tilt=0){
   g.rotateZ(tilt);g.translate(x,y,z)
   if(!parts.has(m))parts.set(m,[])
   parts.get(m).push(g.index?g.toNonIndexed():g)
 }
 function box(m,w,h,d,r,x,y,z,a=0){
   add(new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z,a)
 }
 // The stone extension sits just below the round terrace. Both feet are
 // beyond its walking limit, so the route around the water stays clear.
 box(ink,1.63,.20,1.05,.046,0,.01,0)
 box(gold,1.635,.012,1.052,.005,0,.059,0)
 box(stone,1.67,.069,1.08,.023,0,.103,0)
 for(const s of [-1,1]){
   box(ink,.095,.386,.492,.012,s*.525,.333,0,s*.11)
   box(gold,.104,.016,.502,.004,s*.543,.166,0,s*.11)
 }
 box(ink,1.34,.092,.655,.014,0,.52,0)
 box(gold,1.39,.009,.674,.004,0,.56,0)
 box(oak,1.47,.069,.71,.022,0,.599,0)
 // A folding reading stand supports the folio and a brass retaining ledge.
 const bx=-.142,by=1.015,bz=.01,angle=-.61
 const prop=new T.Group()
 prop.rotation.x=angle;prop.position.set(bx,by,bz)
 prop.updateMatrix()
 function page(m,w,h,d,r,x,y,z){
   add(new RoundedBoxGeometry(w,h,d,2,r).translate(x,y,z).applyMatrix4(prop.matrix),m,0,0,0)
 }
 const brace=new RoundedBoxGeometry(.195,.428,.028,2,.006)
 add(brace.rotateX(.43),ink,bx,.82,-.183)
 box(ink,.514,.048,.069,.005,bx,.657,.205)
 page(oak,.456,.62,.032,.009,0,-.08,-.087)
 page(gold,.618,.019,.205,.004,0,-.392,-.009)
 page(linen,.578,.766,.019,.008,0,0,-.058)
 page(paper,.547,.734,.094,.008,0,0,0)
 page(linen,.578,.766,.019,.008,0,0,.058)
 page(linen,.034,.766,.132,.015,-.276,0,0)
 for(const y of [-.324,-.284,.284,.324])page(gold,.035,.011,.133,.004,-.276,y,0)
 const {tex,print}=cover()
 const face=new T.Mesh(new T.PlaneGeometry(.562,.75),new T.MeshBasicMaterial({map:tex}))
 face.position.z=.068
 prop.add(face);desk.add(prop)
 const ribbon=new T.Mesh(new T.BoxGeometry(.036,.0016,.163),finish(0x9f4330))
 ribbon.position.set(.022,.634,.273)
 ribbon.rotation.y=.24
 desk.add(ribbon)
 // A lacquered fountain pen rests in an inkstone. Its nib, clip, banding
 // and cap are turned surfaces, visible from the side of the terrace.
 const penX=.421
 add(new T.CylinderGeometry(.10,.134,.166,48),ink,penX,.718,.072)
 add(new T.CylinderGeometry(.106,.106,.016,48),gold,penX,.798,.072)
 add(new T.CylinderGeometry(.088,.088,.009,48),ink,penX,.809,.072)
 function pen(m,top,bottom,h,offset){
   add(new T.CylinderGeometry(top,bottom,h,24),m,penX+.19*offset,.812+.982*offset,.072,-.191)
 }
 pen(ink,.023,.021,.33,.153)
 pen(gold,.024,.024,.024,.062)
 pen(gold,.024,.024,.011,.29)
 pen(gold,.006,.021,.069,.353)
 box(gold,.007,.092,.009,.003,penX+.018,.989,.094,-.19)
 for(const [mat,geos] of parts){
   const piece=new T.Mesh(mergeGeometries(geos),mat)
   piece.receiveShadow=true;piece.castShadow=true;desk.add(piece)
 }
 // Include the edges of the table in the hit area on small screens.
 const target=new T.Mesh(new T.BoxGeometry(1.49,.88,.74),new T.MeshBasicMaterial({visible:false}))
 target.position.y=.956
 target.name='Journal'
 desk.add(target)
 let previous
 function display(rows=[]){
   const dates=new Set()
   let last=''
   for(const {date,kind} of rows){
     if((kind&&kind!=='reflection')||!/^\d{4}-\d\d-\d\d$/.test(date))continue
     dates.add(date)
     if(date>last)last=date
   }
   const key=last+'/'+dates.size
   if(previous===key)return
   ribbon.visible=dates.size>0
   print(last,dates.size)
   previous=key
 }
 display()
 return {targets:[target],display}
}
