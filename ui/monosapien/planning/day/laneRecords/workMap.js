import * as T from 'three'
import {surface} from './surfaces.js'
import {atlas} from './workAtlasData.js'
import {locateWork} from './workLocations.js'

const W=5.54,H=3.38,X=-1.47,Y=2.147,Z=-2.51
const clamp=T.MathUtils.clamp
const regional=[-29,-44,189,118],world=[-182,-66,364,152]

// The same affine lon/lat transform drives vertex displacement, shadows,
// raked-light terrain relief and the pins. Texture v=0 is the south pole.
const sample=String.raw`
uniform sampler2D castMap;
uniform vec4 bounds;
vec2 project(vec2 pos){return (bounds.xy+pos*bounds.zw)/vec2(360.,180.)+.5;}
`
const vertex=sample+`
varying vec3 P;
varying vec2 UV;
void main(){
 UV=uv;
 vec4 land=texture2D(castMap,project(uv));
 vec3 pos=position;
 pos.z+=land.a*(.024+.021*(land.r-.5));
 P=(modelMatrix*vec4(pos,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}
`
const relief=`
 vec2 uv=project(UV);
 vec4 height=texture2D(castMap,uv);
 vec2 pixel=max(fwidth(uv)*.72,vec2(1./4096.,1./2048.));
 vec4 e=texture2D(castMap,uv+vec2(pixel.x,0.));
 vec4 w=texture2D(castMap,uv-vec2(pixel.x,0.));
 vec4 n=texture2D(castMap,uv+vec2(0.,pixel.y));
 vec4 s=texture2D(castMap,uv-vec2(0.,pixel.y));
 float stamp=smoothstep(.24,.84,height.a);
 vec2 plane=4.*vec2(w.a-e.a,s.a-n.a);
 vec3 normal=normalize(vec3(plane+2.6*vec2(w.r-e.r,s.r-n.r),1.));
 vec3 key=normalize(vec3(-.43,.72,.57));
 float rim=length(plane)*.16;
 float grain=N(P.xy*337.)-.5;
 float ore=N(P.xy*52.);
 vec3 R=reflect(-V,normal);
 float hot=.56*fall((R.y-.4)*6.)+.2*fall((R.x+.3)*4.);
 float spec=max(0.,dot(normal,normalize(key+V)));
 float diffuse=dot(normal,key);
 float lane=abs(fract(UV.x*4.5-.23)-.5)*5.54/4.5;
 float drop=3.38*(1.-UV.y);
 float beam=fall(lane/(.085+.32*drop))*fall(drop*1.7);
 float spill=.31*fall(7.*(UV.x-.24))+.46*fall(8.*(UV.x-.8))+beam*1.2;
 float shine=.47*fall((UV.y-.74+.08*R.x)*9.)*fall(lane*3.6)+.39*fall((UV.y-.27-.08*R.x)*5.)*fall((UV.x-.37)*7.);
 vec2 edge=min(UV,1.-UV)*vec2(5.54,3.38);
 float cove=fall(min(edge.x,edge.y)*20.);
 float rimCasting=smoothstep(.02,.4,min(edge.x,edge.y));
 float strike=pow(spec,24.);
 float intensity=.033+hot*.34+.24*diffuse+.079*height.r+1.26*(height.r-.5)+.16*grain+.087*ore+shine*.83;
 vec3 copper=mix(vec3(.37,.166,.048),vec3(.98,.553,.211),smoothstep(.07,.71,intensity+spill*.26));
 vec3 brass=copper*max(.13,intensity)*(.8+1.32*spill)+vec3(.96,.754,.499)*(.32*strike+rim*max(.0,diffuse)+.21*fres(dot(V,normal)));
 float salt=fb(P.xy*vec2(7.,21.))+.28*grain;
 vec3 sea=vec3(.013,.011,.010)*(1.+.36*salt)+vec3(.086,.061,.043)*spill*(.64+.25*salt)+vec3(.34,.193,.082)*beam*(.74+.42*salt);
 vec2 offset=vec2(-.003,.009)*bounds.zw/vec2(360.,180.);
 float shadow=texture2D(castMap,uv+offset,2.).a*.63+texture2D(castMap,uv+offset*.55,1.).a*.37;
 vec3 colour=mix(sea*(1.-shadow*.85),brass,stamp);
 colour*=.72+.28*rimCasting;
 colour+=vec3(1.,.48,.19)*cove*(.047+.18*stamp);
 gl_FragColor=vec4(colour,1.);
`
function labelMap(a,b){
 const canvas=document.createElement('canvas')
 const ctx=canvas.getContext('2d')
 const trim=(s,max)=>Array.from(s).length>max?Array.from(s).slice(0,max-1).join('')+'…':s
 a=trim(a,20);b=trim(b,22)
 const heading='300 59px Fraunces, Georgia, serif',body='400 41px Inter, sans-serif'
 ctx.font=heading
 const first=ctx.measureText(a).width
 ctx.font=body
 const width=Math.ceil(Math.max(first,ctx.measureText(b).width,68))
 canvas.width=width+84;canvas.height=b?187:133
 const cx=canvas.width/2,cy=canvas.height/2
 const shade=ctx.createLinearGradient(0,0,0,canvas.height)
 shade.addColorStop(0,'rgba(24,15,7,0)');shade.addColorStop(.26,'rgba(14,9,6,.87)')
 shade.addColorStop(.7,'rgba(14,9,6,.87)');shade.addColorStop(1,'rgba(24,15,7,0)')
 ctx.fillStyle=shade;ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.globalCompositeOperation='destination-in'
 const edge=ctx.createLinearGradient(0,0,canvas.width,0)
 edge.addColorStop(0,'#0000');edge.addColorStop(39/canvas.width,'#000')
 edge.addColorStop(1-39/canvas.width,'#000');edge.addColorStop(1,'#0000')
 ctx.fillStyle=edge;ctx.fillRect(0,0,canvas.width,canvas.height)
 ctx.globalCompositeOperation='source-over'
 ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.shadowColor='#100904';ctx.shadowBlur=12;ctx.shadowOffsetY=1
 ctx.font=heading;ctx.strokeStyle='#210e008a';ctx.lineWidth=4;ctx.strokeText(a,cx,b?cy-23:cy);ctx.fillStyle='#fffaf0';ctx.fillText(a,cx,b?cy-23:cy)
 ctx.font=body;ctx.strokeText(b,cx,cy+33);ctx.fillStyle='#ffecd0';ctx.fillText(b,cx,cy+33)
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const mobile=innerWidth<600
 const w=clamp(canvas.width*(mobile?.0047:.00303),.33,mobile?1.78:1.45)
 return {map,w,h:w*canvas.height/canvas.width}
}
const intersects=(a,b)=>Math.abs(a.x-b.x)*2<a.w+b.w&&Math.abs(a.y-b.y)*2<a.h+b.h
function captionSpace(x,y,w,h,occupied){
 for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
   const rect={x:x+dx*(.094+w/2),y:y+dy*(.085+h/2),w,h}
   if(Math.abs(rect.x)+w/2>W/2||Math.abs(rect.y)+h/2>H/2||occupied.some(test=>intersects(rect,test)))continue
   occupied.push(rect)
   return rect
 }
 return null
}
export function bronzeAtlas(scene,targets){
 const bounds=new T.Vector4(...regional)
 let closed=false
 const texture=new T.TextureLoader().load(atlas,()=>{
   if(!closed)scene.userData.invalidate?.()
 })
 texture.anisotropy=4
 const reliefMesh=new T.Mesh(new T.PlaneGeometry(W,H,320,186),
   surface(relief,{castMap:{value:texture},bounds:{value:bounds}},{vertexShader:vertex,side:T.FrontSide},sample))
 reliefMesh.position.set(X,Y,Z)
 scene.add(reliefMesh)
 const entries=new T.Group()
 entries.position.set(X,Y,Z+.072)
 scene.add(entries)
 const positions=new Map()
 const recycle=()=>{
   const removed=new Set(entries.children)
   for(let i=targets.length-1;i>=0;i--)if(removed.has(targets[i]))targets.splice(i,1)
   for(const child of entries.children){
     child.material.map?.dispose();child.material.dispose();child.geometry.dispose()
   }
   entries.clear();positions.clear()
 }
 const show=(rows,focus)=>{
   recycle()
   const points=new Map()
   for(const [i,row] of rows.entries()){
     const location=String(row.fields?.location||'').trim()
     const coord=locateWork(location)
     if(!coord)continue
     const id=coord.join(',')
     if(!points.has(id))points.set(id,{location,coord,ids:[],firms:new Set(),selected:i})
     const point=points.get(id)
     const firm=row.fields?.company
     if(firm)point.firms.add(firm)
     if(i===focus)point.selected=i
     point.ids.push(i)
   }
   const visible=Array.from(points.values()).sort((a,b)=>Number(b.selected===focus)-Number(a.selected===focus)).slice(0,24)
   const [left,bottom,dx,dy]=visible.some(({coord:[lng,lat]})=>lng< -21||lng>151||lat< -40||lat>69)?world:regional
   bounds.set(left,bottom,dx,dy)
   const areas=[]
   for(const point of visible){
     const [lng,lat]=point.coord
     const x=((lng-left)/dx-.5)*W,y=((lat-bottom)/dy-.5)*H
     Object.assign(point,{x,y})
     areas.push({x,y,w:.145,h:.145})
   }
   const placed=[]
   for(const {location,x,y,ids,firms,selected:index} of visible){
     const place=new T.Vector3(X+x,Y+y,Z+.08)
     ids.forEach(id=>positions.set(id,place))
     const pick=(mesh,px,py,pz)=>{
       mesh.position.set(px,py,pz);entries.add(mesh)
       mesh.userData={action:'archive',index}
       targets.push(mesh)
     }
     const tint=new T.Color(rows[index].tint||'#efd097')
     const hot=index===focus
     const pin=new T.Mesh(new T.SphereGeometry(hot?.061:.052,24,18),
       new T.MeshStandardMaterial({color:tint,roughness:.27,metalness:.46,emissive:tint,emissiveIntensity:hot?1.86:.78}))
     pick(pin,x,y,0)
     const rim=new T.Mesh(new T.CircleGeometry(.089,36),new T.MeshBasicMaterial({color:0x241814}))
     pick(rim,x,y,-.023)
     const halo=new T.Mesh(new T.RingGeometry(.062,.073,36),new T.MeshBasicMaterial({color:tint.multiplyScalar(hot?1.6:1)}))
     pick(halo,x,y,-.015)
     if(placed.length>=11)continue
     const subtitle=Array.from(firms)[0]||''
     const {map,w,h}=labelMap(location,subtitle+(firms.size>1?' +'+(firms.size-1):''))
     const spot=captionSpace(x,y,w,h,areas)
     if(!spot){map.dispose();continue}
     placed.push(spot)
     const caption=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
     pick(caption,spot.x,spot.y,.028)
   }
 }
 return {texture,bounds,show,plaque:i=>positions.get(i),dispose(){closed=true;recycle();texture.dispose()}}
}
