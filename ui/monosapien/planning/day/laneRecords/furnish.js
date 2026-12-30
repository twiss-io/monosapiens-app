import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
const {PI,sin,cos}=Math
export function furnish(scene,name,{bronze,walnut,dark,light}){
 const targets=[],obstacles=[],group=new T.Group(),parts=new Map()
 const paper=new T.MeshStandardMaterial({color:0xe8d9ba,roughness:.78})
 const cloth=new T.MeshStandardMaterial({color:0x394a3b,roughness:.86})
 let update,glass
 function geom(g,m,x,y,z,a=0){
   g.rotateZ(a);g.translate(x,y,z)
   if(!parts.has(m))parts.set(m,[])
   parts.get(m).push(g.index?g.toNonIndexed():g)
 }
 const block=(x,y,z,w,h,d,m,a=0)=>geom(new T.BoxGeometry(w,h,d),m,x,y,z,a)
 const arc=(r,t,y,m,z)=>geom(new T.TorusGeometry(r,t,10,128),m,0,y,z)
 const base=(r,y,h,m)=>geom(new T.CylinderGeometry(r,r,h,64),m,0,y,0)
 function finish(x,z,rotation,r){
   for(const [m,gs] of parts){
     const node=new T.Mesh(mergeGeometries(gs),m);group.add(node)
   }
   group.position.set(x,0,z);group.rotation.y=rotation
   group.traverse(m=>{if(m.isMesh){targets.push(m);m.userData.action='archive'}})
   scene.add(group)
   obstacles.push([x,z,r])
   const shade=new T.Mesh(new T.PlaneGeometry(r*3,r*2.3),new T.ShaderMaterial({
     vertexShader:'varying vec2 xy;void main(){xy=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
     fragmentShader:'varying vec2 xy;void main(){gl_FragColor=vec4(.004,.003,.002,.73*exp(-25.*dot(xy,xy)));}',transparent:true,depthWrite:false
   }))
   shade.rotation.x=-PI/2;shade.position.set(x,.007,z);scene.add(shade)
 }
 if(name==='Time'){
   // An open mechanical dial lets the owner look through to the city.
   const y=1.99
   for(const s of [-1,1])block(s*.39,.46,0,.046,.92,.054,bronze)
   block(0,.134,0,1.53,.268,.64,walnut)
   for(const r of [1.15,1.21,1.28])arc(r,r===1.21?.049:.013,y,bronze,.0)
   for(let i=0;i<60;i++){
     const a=i*PI/30
     block(sin(a)*1.1,y+cos(a)*1.1,0,i%5?.009:.023,i%5?.105:.221,.047,i%5?bronze:paper,-a)
   }
   const hands=[]
   for(const l of [.65,1.03,1.1]){
     const hand=new T.Mesh(new T.BoxGeometry(l===1.1?.009:.034,l,.034).translate(0,l*.4,0),l===1.1?bronze:paper)
     hand.position.set(0,y,.055+hands.length*.041);hands.push(hand);group.add(hand)
   }
   geom(new T.SphereGeometry(.069,24,12),bronze,0,y,.178)
   update=()=>{const d=new Date();hands[0].rotation.z=-(d.getHours()+d.getMinutes()/60)*PI/6;hands[1].rotation.z=-d.getMinutes()*PI/30;hands[2].rotation.z=-d.getSeconds()*PI/30}
   finish(-1.88,-2.99,.18,1.12)
 }else if(name==='Lifestyle'){
   // Inlaid desk globe. The destination index, rather than guessed
   // coordinates, owns the user's places.
   const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512
   const ctx=canvas.getContext('2d')
   ctx.fillStyle='#234043';ctx.fillRect(0,0,1024,512)
   ctx.strokeStyle='#d6bb885c'
   for(let i=0;i<=24;i++){const x=i*1024/24;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,512);ctx.moveTo(0,x);ctx.lineTo(1024,x);ctx.stroke()}
   ctx.fillStyle='#bfab86'
   for(const coast of [
    [[-167,65],[-142,71],[-110,68],[-84,74],[-55,53],[-77,43],[-82,24],[-95,18],[-79,8],[-103,19],[-122,35],[-128,56],[-144,61]],
    [[-81,9],[-66,11],[-50,0],[-34,-7],[-44,-24],[-55,-36],[-68,-56],[-74,-42],[-72,-20],[-81,-5]],
    [[-18,16],[-6,36],[7,36],[18,31],[33,32],[42,12],[52,12],[40,-7],[33,-24],[18,-35],[12,-21],[9,1],[-4,5]],
    [[-10,36],[-6,48],[11,55],[6,62],[28,71],[42,66],[76,73],[119,73],[141,68],[176,65],[164,56],[149,58],[133,42],[119,32],[110,22],[105,10],[98,19],[94,21],[80,8],[70,24],[56,26],[48,15],[40,30],[27,41],[21,34],[12,44],[1,43]],
    [[114,-22],[132,-12],[142,-17],[146,-11],[154,-27],[145,-38],[130,-32],[115,-35]],
    [[-54,60],[-70,77],[-31,83],[-16,74],[-39,62]],[[96,4],[109,-5],[116,7],[119,-4],[136,-6],[151,-9],[105,-8]],
    [[130,32],[144,45],[139,35]],[[166,-46],[178,-36],[172,-44]],[[47,-12],[50,-16],[45,-27]],[[0,51],[-4,59],[-6,51]]
   ]){
     ctx.beginPath();for(const [x,y] of coast)ctx.lineTo((x+180)*1024/360,(90-y)*512/180);ctx.closePath();ctx.fill()
   }
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
   const globe=new T.Mesh(new T.SphereGeometry(.71,96,48),new T.MeshStandardMaterial({map,roughness:.39,metalness:.14}))
   globe.position.y=1.54;globe.rotation.z=-.38;group.add(globe)
   arc(.792,.015,1.54,bronze,0);arc(.822,.009,1.54,bronze,0)
   base(.53,.06,.12,walnut);base(.46,.138,.048,bronze);base(.09,.44,.61,walnut)
   update=t=>globe.rotation.y=-2.98+t*.038
   group.scale.setScalar(.69)
   finish(2.24,-1.54,-.27,.74)
   targets.forEach(m=>m.userData.action='globe')
 }else if(name==='Finance'){
   const vault=name==='Finance'
   block(0,1.37,0,2.68,2.74,.58,walnut)
   for(let j=0;j<6;j++){
     const h=.28+j*.437
     block(0,h,.291,2.53,.391,.04,dark)
     if(vault||j===0||j===2){
       for(const x of [-.835,0,.835]){
         block(x,h,.315,.806,.38,.048,walnut)
         block(x,h,.351,.17,.043,.042,bronze)
       }
     }else for(let i=0;i<26;i++){
       const ht=.21+.153*Math.abs(Math.sin(i*11.2+j*4.2)),x=-1.18+i*.094
       block(x,h-.19+ht/2,.36,.087,ht,.105,[cloth,walnut,paper,dark][(i*i+j+i)%4])
       block(x,h-.12,.417,.079,.009,.011,bronze)
     }
   }
   finish(-4.65,-1.97,1.13,1.17)
 }else if(name==='Identity'){
   // A metallic disk in this scene has no environment map and reads as a
   // black hole. Reflect the actual gallery, including the user's frames.
   glass=new Reflector(new T.CircleGeometry(.86,80).scale(1,1.76,1),{
     color:0x968d81,textureWidth:512,textureHeight:512,clipBias:.003,multisample:0
   })
   glass.position.y=1.61;group.add(glass)
   geom(new T.TorusGeometry(.86,.019,8,128).scale(1,1.76,1),bronze,0,1.61,0)
   block(0,.095,0,1.59,.19,.61,walnut);finish(-4.33,-1.55,1.04,1.06)
 }else if(name==='Brand'){
   // An editorial pinboard in front of the windows.
   for(const x of [-.69,.69])block(x,1.25,0,.06,2.5,.07,walnut)
   block(0,1.74,0,2.15,1.54,.083,walnut)
   block(0,1.74,.052,2.11,1.5,.02,cloth)
   for(let i=0;i<5;i++){
     const x=-.69+(i%3)*.65,h=i<3?2.07:1.4
     block(x,h,.081,.49,.589,.02,paper,.033*sin(i*7))
     block(x,h+.06,.099,.41,.34,.02,[cloth,dark,walnut][i%3])
     for(let j=0;j<3;j++)block(x-.061,h-.15-.031*j,.098,.28,.006,.02,walnut)
   }
   finish(-3.54,-2.12,.66,1.16)
 }
 return {obstacles,targets,update,glass}
}
