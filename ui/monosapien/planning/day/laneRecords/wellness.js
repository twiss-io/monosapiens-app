import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A small ink study of the thorax on warm paper. The mounted print has no
// private figures or health claims. Its frame opens the member's actual data.
function plate(){
 const canvas=document.createElement('canvas')
 canvas.width=768;canvas.height=1024
 const c=canvas.getContext('2d')
 const stock=c.createRadialGradient(394,510,40,394,510,647)
 stock.addColorStop(0,'#ede7d5');stock.addColorStop(.91,'#d6c6a8');stock.addColorStop(1,'#b8a78d')
 c.fillStyle=stock;c.fillRect(0,0,768,1024)
 c.strokeStyle='#876441';c.lineWidth=1.5;c.strokeRect(36,36,696,952)
 c.textAlign='center';c.fillStyle='#5f482f'
 c.font='20px Inter,sans-serif';c.fillText('A N A T O M I C A',384,100)
 c.font='300 52px Fraunces, Georgia';c.fillText('The thorax',384,170)
 c.font='24px Inter,sans-serif';c.fillText('I     ·     Anterior view',384,933)
 c.translate(384,242);c.lineJoin='round';c.lineCap='round'
 function ink(path,w=2.6,color='#504435',fill=''){
   const p=new Path2D(path)
   if(fill){c.fillStyle=fill;c.fill(p)}
   c.lineWidth=w;c.strokeStyle=color;c.stroke(p)
 }
 for(let k=0;k<19;k++){
   c.save();c.translate(0,k*30)
   const r=23+k*.43
   ink('M-'+r+' 0 Q0 6 '+r+' 0 L'+(r+4)+' 24 Q0 30 -'+(r+4)+' 24 Z',2,'#5e5140','#c8b99b')
   for(let j=1;j<=6;j++)ink('M-'+r+' '+(3*j)+' l'+(.66*r)+' 6',1,'#786543')
   c.restore()
 }
 for(const side of [-1,1]){
   c.save();c.scale(side,1)
   ink('M30 92 C70 67 117 79 166 101 Q221 102 254 127 Q241 147 215 143 L190 209 Q182 273 132 348 Q96 320 74 234 Z',2,'#6c5943','#d1c2a2')
   ink('M222 147 C240 116 277 125 282 164 Q288 176 269 209 Q266 339 290 441 L253 443 Q235 231 218 198 C183 173 208 156 222 147Z',3,'#51432e','#dfcfaf')
   ink('M232 151 Q248 124 274 160 M231 168 Q217 190 251 239 L271 438 M257 209 L259 258',2)
   for(let j=0;j<12;j++)ink('M'+(214+j*2)+' '+(166+j)+'q-4 16 7 28',1.2)
   for(let j=0;j<12;j++){
     const curve=Math.sin(.12+.173*j),x=72+129*curve, y=77+j*28
     const dy=61+23*curve
     const end=j<7?27:28+(j-6)*24
     const bottom=y+dy+15+j*9
     const d='M19 '+y+' C'+(x*.73)+' '+(y-24)+' '+(x+32)+' '+(y+22)+' '+x+' '+(y+dy)+
       ' C'+(x-21)+' '+(bottom-12)+' '+(end+26)+' '+bottom+' '+end+' '+(j<7?y+61+7*j:399+(j-6)*20)
     ink(d,21,'#594735');ink(d,17,'#d0bf9d');ink(d,7,'#f5ead2')
     for(let q=0;q<6;q++){
       const u=q/6
       ink('M'+(x-2+u*9)+' '+(y+dy-u*22)+'l6 7',1.25,'#715f49')
     }
   }
   const collar='M18 126 Q48 129 75 117 Q119 99 180 109 Q205 84 238 106'
   ink(collar,24);ink(collar,19,'#cebd9e');ink(collar,9,'#ecdfc3')
   ink('M112 335 L235 269 H303 M140 469 L213 509 H291 M132 102 L191 52 H266',1,'#94764f')
   c.restore()
 }
 ink('M-34 119 Q0 138 34 119 L27 173 L17 200 L22 362 L0 417 L-22 362 L-17 200 L-27 173 Z',2,'#574932','#d7c6a4')
 for(let i=0;i<5;i++)ink('M-18 '+(208+i*36)+' h36',1.2)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshBasicMaterial({map})
}

function textile(color,kind){
 const mat=new T.MeshStandardMaterial({color,roughness:kind==='leather'?.47:.84})
 mat.customProgramCacheKey=()=>kind
 mat.onBeforeCompile=s=>{
   s.vertexShader='varying vec3 grainP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n grainP=position;')
   s.fragmentShader='varying vec3 grainP;\n'+s.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float grit=fract(52.98*fract(dot(floor((grainP.xz+grainP.y)*616.),vec2(.06711,.005837))));
    diffuseColor.rgb*=.925+.15*grit;
    ${kind==='walnut'?`
      float f=grainP.y+grainP.z+.0017*sin(grainP.x*17.)+.0022*sin(grainP.z*62.);
      diffuseColor.rgb*=.89+.12*sin(f*169.)+.097*sin(352.*f+sin(42.*grainP.x))+.066*cos(f*1320.);
    `:kind==='rib'?`
      float y=grainP.y*390.;
      diffuseColor.rgb*=.96-.13*pow(.5+.5*sin(y),5.)*(1.-smoothstep(1.,3.,fwidth(y)));
    `:''}
   `)
 }
 return mat
}

export function wellness(scene){
 const targets=[],obstacles=[]
 const solid=(color,roughness=.37,metalness=.16)=>new T.MeshStandardMaterial({color,roughness,metalness})
 const walnut=textile(0x7c482d,'walnut'),leather=textile(0x29282a,'leather')
 const iron=solid(0x353433),felt=textile(0x434743,'felt'),cotton=textile(0xe5ded1,'linen')
 const pewter=solid(0xa69b88,.29,.51),brass=solid(0xb5976c,.32,.48),mat=textile(0x536257,'felt')
 const shade=new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 v;void main(){float d=dot(v,v);gl_FragColor=vec4(.008,.005,.003,.58*pow(max(0.,1.-d),2.35));}'
 })
 const buf=new Map(),up=new T.Vector3(0,1,0),PI=Math.PI
 function add(material,geometry,x=0,y=0,z=0,rx=0,ry=0,rz=0){
   geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
   if(!buf.has(material))buf.set(material,[])
   buf.get(material).push(geometry.index?geometry.toNonIndexed():geometry)
 }
 function block(m,w,h,d,x,y,z,r=0,tilt=0){
   const g=r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d)
   add(m,g,x,y,z,0,0,tilt)
 }
 function rod(m,a,b,r,n=16){
   const p=new T.Vector3(...a),v=new T.Vector3(...b).sub(p)
   const geo=new T.CylinderGeometry(r,r,v.length(),n)
   geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,v.clone().normalize()))
   add(m,geo,...p.addScaledVector(v,.5).toArray())
 }
 function cord(m,points,r){
   add(m,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),32,r,8,false))
 }
 function shadow(x,z,w,d,y=.004){
   add(shade,new T.PlaneGeometry(w,d),x,y,z,-PI/2)
 }
 function mount(title,action,x,z,rotation,blocks){
   const group=new T.Group();group.name=title
   group.position.set(x,0,z);group.rotation.y=rotation
   for(const [material,geos] of buf){
     const item=new T.Mesh(mergeGeometries(geos),material)
     if(material!==shade){
       item.userData.action=action;targets.push(item)
       item.castShadow=item.receiveShadow=true
     }
     group.add(item)
   }
   scene.add(group)
   for(const [dx,dz,r] of blocks){
     const p=group.localToWorld(new T.Vector3(dx,0,dz))
     obstacles.push([p.x,p.z,r])
   }
   buf.clear()
 }
 // Rail and spring carriage. The shoulder rests, pulley cords and foot bar
 // share a single walnut underframe with recessed adjustment holes.
 shadow(0,0,3.45,1.287)
 for(const side of [-1,1]){
   const z=.353*side
   block(walnut,2.31,.191,.073,0,.284,z,.011)
   block(pewter,2.153,.021,.032,0,.375,z*.87,.005)
   block(iron,2.13,.011,.018,0,.39,z*.87)
   block(walnut,.086,.175,.65,1.1*side,.282,0,.012)
   for(const end of [-1,1]){
     const x=end*1.022
     block(walnut,.139,.318,.105,x,.17,z*.921,.011)
     block(iron,.14,.023,.107,x,.012,z*.921,.007)
     shadow(x,z*.921,.52,.46)
     rod(brass,[x,.293,z],[x,.293,side*.398],.017)
   }
   for(let i=0;i<6;i++){
     const x=.577+i*.071
     rod(iron,[x,.29,z],[x,.29,side*.393],.011)
   }
   rod(iron,[.87,.278,z],[1.107,.864,z],.026)
   rod(pewter,[.65,.29,z],[.976,.537,z],.014)
   rod(brass,[.87,.28,z],[.87,.28,.391*side],.027)
   rod(pewter,[-1.087,.367,z],[-1.093,.865,z],.017)
   rod(iron,[-1.093,.843,side*.317],[-1.093,.843,z],.041)
   const guide=.329*side
   cord(pewter,[[-.308,.382,guide],[-1.08,.795,guide],[-1.119,.841,guide],[-1.092,.882,guide],[-.76,.71,guide],[-.492,.644,.234*side]],.006)
   cord(iron,[[-.49,.647,.235*side],[-.43,.632,.147*side],[-.34,.612,.166*side],[-.36,.571,.292*side],[-.46,.594,.309*side],[-.49,.647,.235*side]],.013)
   block(iron,.068,.133,.124,-.493,.528,.215*side,.012)
   block(leather,.107,.163,.133,-.458,.579,.215*side,.046)
 }
 rod(iron,[1.107,.864,-.355],[1.107,.864,.355],.028)
 rod(leather,[1.107,.864,-.326],[1.107,.864,.326],.045,28)
 block(iron,1.042,.04,.647,-.046,.41,0,.011)
 block(leather,1.01,.087,.631,-.046,.469,0,.036)
 block(felt,.975,.005,.631,-.046,.483,0,.002)
 block(walnut,.317,.031,.246,-.698,.437,0,.012,.0)
 block(leather,.326,.083,.26,-.698,.482,0,.031,-.074)
 block(walnut,.191,.073,.629,.961,.396,0,.012)
 block(iron,.165,.018,.592,.961,.439,0,.008)
 for(let i=-2;i<=2;i++){
   const z=i*.077
   rod(iron,[.463,.295,z],[.938,.295,z],.012)
   rod(pewter,[.514,.295,z],[.849,.295,z],.018)
   for(let k=0;k<16;k++)rod(iron,[.521+k*.02,.295,z],[.525+k*.02,.295,z],.0188,10)
 }
 mount('Walnut reformer','training',-2.187,-1.208,.142,[[-.92,0,.71],[-.31,0,.71],[.31,0,.71],[.92,0,.71]])

 const rubber=textile(0x868478,'rib')
 add(rubber,new T.SphereGeometry(.422,64,42),0,.423,0)
 shadow(0,0,1.42,1.28)
 shadow(0,0,.49,.482,.005)
 mount('Balance ball','training',-1.304,-2.19,0,[[0,0,.697]])

 // A three-legged atelier easel. Printed paper sits behind a narrow wood lip.
 for(const s of [-1,1]){
   block(walnut,.046,1.798,.059,s*.2,.895,.02,.005,s*.123)
   shadow(s*.305,.017,.34,.28)
 }
 rod(walnut,[0,.028,-.397],[0,1.523,.018],.027)
 shadow(0,-.397,.28,.243)
 block(walnut,.891,.042,.158,0,.78,.086,.008)
 block(walnut,.841,1.109,.058,0,1.356,.078,.011)
 block(brass,.788,1.056,.01,0,1.356,.109)
 add(plate(),new T.PlaneGeometry(.774,1.033),0,1.356,.115)
 shadow(0,0,1.296,.761)
 mount('Anatomical study','metrics',-2.441,-2.141,.36,[[-.159,0,.544],[.159,0,.544]])

 // Towels and a rolled mat on a low bench.
 for(const side of [-1,1]){
   block(walnut,.532,.395,.061,0,.208,.288*side,.017)
   shadow(0,.288*side,.92,.39)
 }
 block(walnut,.638,.067,.774,0,.425,0,.015)
 shadow(0,0,1.144,1.346)
 const band=solid(0xb4a285,.87,0)
 for(let i=0;i<3;i++){
   const y=.498+i*.075,w=.454-i*.009
   block(cotton,w,.079,.334,.005*i,y,.155,.039)
   for(const side of [-1,1])block(band,.008,.08,.335,side*.162+i*.005,y,.155,.003)
 }
 rod(mat,[-.312,.555,-.171],[.312,.555,-.171],.096,48)
 for(const side of [-1,1]){
   rod(felt,[side*.164,.555,-.171],[side*.186,.555,-.171],.098,44)
   for(let j=1;j<=8;j++)add(iron,new T.TorusGeometry(j*.011,.0011,5,32),side*.312,.555,-.171,0,PI/2)
 }
 mount('Recovery bench','recovery',-.564,-1.16,-.206,[[0,0,.714]])
 return {targets,obstacles}
}
