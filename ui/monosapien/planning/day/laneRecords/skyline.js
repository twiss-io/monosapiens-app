import * as T from 'three'
import {surface} from './surfaces.js'

// Distant atmosphere and the curtain walls share the same sun direction.
// The disc sits in a break between towers, slightly left of the long table.
const air=`
const vec3 sunDir=vec3(-.337,.113,-.935);
const vec3 amber=vec3(1.,.59,.275);
vec3 dusk(vec3 dir){
 float h=smoothstep(-.05,.52,dir.y);
 float d=length(dir-normalize(sunDir));
 vec3 horizon=mix(vec3(.49,.44,.395),vec3(.95,.65,.41),fall(d*2.15));
 return mix(horizon,vec3(.112,.19,.27),h)+amber*(.28*fall(d*4.)+.4*fall(d*10.));
}
`
const sky=`
 vec3 dir=-V;
 vec3 col=dusk(dir);
 float d=length(dir-normalize(sunDir));
 vec2 p=dir.xz/(.12+max(dir.y,0.));
 float clockWind=clock*.008;
 float vapor=fb(p*vec2(2.,5.)+vec2(clockWind,4.));
 float filaments=fb(p*vec2(5.,19.)+vec2(clockWind*1.4,vapor));
 float clouds=smoothstep(.4,.73,vapor*.72+filaments*.28)*smoothstep(.01,.19,dir.y);
 col=mix(col,vec3(.54,.49,.45)+amber*.38*fall(d*2.),clouds*.69);
 col+=amber*(1.-clouds*.51)*(.68*fall(d*12.)+2.8*fall(d*41.)+6.*(1.-smoothstep(.010,.0119,d)));
 gl_FragColor=vec4(col,1.);
`
const facade=`
 varying vec4 spec;
 float lineMask(float x,float halfWidth){
   float pixel=max(.0001,fwidth(x));
   float line=abs(fract(x+.5)-.5);
   return (1.-smoothstep(halfWidth-.5*pixel,halfWidth+.5*pixel,line))*(1.-smoothstep(.36,1.2,pixel));
 }
`
const walls=`
 vec3 normal=normalize(cross(dFdx(P),dFdy(P)));
 float key=spec.x,style=spec.y;
 float tier=spec.z;
 vec2 cells=UV*vec2(spec.w,1.);
 vec2 pixels=fwidth(cells);
 vec2 index=floor(cells);
 float panel=N(index+vec2(key,19.)+.5);
 float stripe=N(vec2(index.x,key)+.5);
 float storey=N(vec2(key,index.y)+.5);
 float side=max(.0,dot(normal,normalize(sunDir)));
 vec3 reflected=reflect(-V,normal);
 float specular=fall(length(reflected-normalize(sunDir))*8.);
 float facing=abs(dot(normal,V));
 float edge=pow(clamp(1.-facing,0.,1.),3.);
 float glint=pow(max(0.,dot(normal,normalize(V+normalize(sunDir)))),75.);
 float r=length(cameraPosition-P);
 float distanceFade=1.-smoothstep(.56,1.6,max(pixels.x,pixels.y));
 float mullion=lineMask(cells.x,.037);
 float sill=lineMask(cells.y,.085);
 float belt=lineMask(cells.y/8.,.019);
 float fins=lineMask(cells.x*.25,.038);
 float vent=lineMask(cells.y*3.,.23);
 float perimeter=1.-smoothstep(.024,.066,abs(tier-P.y));
 float id=N(vec2(71.,key)+.5);
 float tint=N(vec2(8.,key)+.5);
 vec3 stone=mix(vec3(.055,.055,.057),vec3(.19,.171,.146),id);
 vec3 steel=stone*(.45+side*1.32)+amber*glint*.6;
 vec3 glass=mix(vec3(.021,.052,.074),vec3(.096,.09,.09),tint);
 glass*=.54+.53*id;
 glass+=dusk(reflected)*(.042+.078*side+.19*edge);
 glass*=.86+.23*smoothstep(-.2,.2,reflected.y);
 // Vertical lines of reflected neighbours, individual lowered shades
 // and a few occupied offices, never an illuminated checkerboard.
 float silhouette=N(vec2(floor(cells.x*.23),key+45.)+.5);
 glass*=1.-.35*smoothstep(-.08,.015,silhouette*.18-reflected.y-.078);
 glass*=1.+distanceFade*((stripe-.5)*.63+(storey-.5)*.22+(panel-.5)*.24);
 glass+=amber*(1.45*glint+specular*.33)*(.36+.93*stripe);
 float lit=smoothstep(.88,.966,panel*.73+storey*.27);
 float office=smoothstep(.89,.99,N(vec2(floor(cells.x/4.),key+index.y)+.5));
 float shade=1.-.43*smoothstep(.55,.83,fract(cells.y));
 glass+=mix(amber,white,panel*.41)*(.83*lit+.28*office)*shade*distanceFade;
 vec3 color=mix(glass,steel*.79,max(mullion,sill));
 if(style<.5)color=mix(color,steel*1.36,fins);
 else if(style<1.5)color=mix(color,steel*.8,belt);
 else if(style<2.5)color=mix(color,steel*1.27,max(fins*.85,belt));
 else if(style<3.5)color=mix(color,steel*(.57+.23*vent),.92);
 else color=steel*(.55+.1*N(floor(P.xz*7.)+.5));
 color+=amber*(.07+.16*side)*perimeter;
 color*=.63+.37*smoothstep(min(-5.,tier-1.),tier,P.y);
 float haze=1.-exp(-max(0.,r-12.)*.018-max(0.,-P.y-1.)*.061);
 vec3 mist=dusk(-V)*.8;
 color=mix(color,mist,haze*haze*.82);
 color+=amber*fall(length(-V-normalize(sunDir))*6.)*(.04+.35*haze);
 gl_FragColor=vec4(color,1.);
`

// Two draws regardless of the number of buildings. Facades use local
// dimensions so office floors line up across bevels and setbacks.
export function skyline(scene){
 const skyMesh=new T.Mesh(new T.SphereGeometry(81,48,28),surface(sky,{},{
   side:T.BackSide,depthWrite:false
 },air))
 skyMesh.renderOrder=4
 scene.add(skyMesh)
 const material=surface(walls,{},{
   side:T.FrontSide,
   vertexShader:`
     attribute vec4 building;
     varying vec4 spec;
     varying vec3 P;
     varying vec2 UV;
     void main(){
       P=(modelMatrix*vec4(position,1.)).xyz;
       spec=building;UV=uv;
       gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
     }`
 },air+facade)
 const position=[],uv=[],building=[],indices=[]
 let seed=84131,count=0
 const random=()=>(seed=seed*16807%2147483647)/2147483647
 const range=(lo,hi)=>lo+random()*(hi-lo)
 const {cos,sin,PI}=Math
 function prism(x,z,w,d,base,top,angle=0,style=0,round=0,taper=1,slope=0){
   const a=cos(angle),b=sin(angle),id=++count
   const frequency=range(8,12),levels=range(4.1,5.1)
   const ring=round?Array.from({length:round},(_,i)=>[cos(i*PI*2/round),sin(i*PI*2/round)]):
     [[1,.82],[.82,1],[-.82,1],[-1,.82],[-1,-.82],[-.82,-1],[.82,-1],[1,-.82]]
   const points=ring.map(([u,v])=>{
     const dx=(a*u*w-b*v*d)*.5,dz=(b*u*w+a*v*d)*.5
     return [[x+dx,base,z+dz],[x+dx*taper,top+u*slope,z+dz*taper]]
   })
   function vertex(p,s,v,kind){
     position.push(...p);uv.push(s,v);building.push(id,kind,top,frequency)
   }
   let s=0
   for(let i=0;i<points.length;i++){
     const [A,C]=points[i],[B,D]=points[(i+1)%points.length]
     const next=s+Math.hypot(B[0]-A[0],B[2]-A[2]),j=position.length/3
     vertex(A,s,0,style);vertex(B,next,0,style)
     vertex(C,s,(C[1]-base)*levels,style);vertex(D,next,(D[1]-base)*levels,style)
     indices.push(j,j+2,j+1,j+1,j+2,j+3)
     s=next
   }
   const j=position.length/3
   for(const [,p] of points)vertex(p,0,0,4)
   for(let i=1;i+1<points.length;i++)indices.push(j,j+i+1,j+i)
 }
 // Leave a corridor below the sun. Vary the roof line in clusters,
 // keeping the closest buildings low enough to see over from the room.
 for(const [radius,spacing,min,max] of [[14,3,-4,-.8],[22,3,-3,2.4],[33,3.8,-1,5.1],[48,3.9,0,7.3],[59,3.7,0,6.4],[72,3.2,0,5.4]]){
   for(let t=-2.4+random()*.09;t<1.35;t+=spacing/radius){
     const r=radius+range(-1.5,1.5)
     const x=sin(t)*r,z=-cos(t)*r
     const height=range(min,max)*(1+.26*sin(t*8))
     const h=Math.abs(t+.37)<.18?Math.min(height,r*.036):height
     const w=range(.36,.82)*spacing,d=w*range(.7,1.35)
     const angle=range(-.56,.45),type=Math.floor(random()*3)
     const round=random()<.16?20:0
     prism(x,z,w,d,-21,h,angle,type,round)
     const cap=random()
     if(cap>.34){
       const height=range(.11,.5)
       if(cap<.8)prism(x,z,w*cap,d*.54,h,h+height,angle,3,round)
     }
     if(random()>.83)prism(x,z,.044,.044,h,h+range(.6,1.4),angle,4)
   }
 }
 // Sculpted towers, a pair of setback crowns, and a raised sky garden.
 prism(4.95,-19,3.35,3.15,-21,5.6,-.38,0,28,.82,.81)
 prism(9.85,-25,3.1,3.9,-21,4.85,.36,2)
 prism(9.85,-25,2.54,2.9,4.84,5.38,.36,3)
 prism(-16,-20,3.9,3.7,-21,5.8,.18,1,0,.8)
 prism(-16,-20,2.72,2.74,5.8,6.64,.18,2)
 prism(-16,-20,2.1,2.1,6.64,7.2,.18,3)
 prism(-16,-20,.08,.08,7.2,8.32,0,4)
 prism(-4.8,-32,2.9,3,-21,5.78,.35,1,0,.92,1.22)
 for(let i=-1;i<=1;i++)prism(-35+2.35*i,-17-3.8*i,2.18,3.4,-21,5.2,.54,0,0,.85)
 prism(-35,-17,2.8,15,5.18,5.6,.554,3,32)
 prism(-35,-17,2.42,14.34,5.6,5.74,.554,1,32)
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geometry.setAttribute('building',new T.Float32BufferAttribute(building,4))
 geometry.setIndex(indices)
 const city=new T.Mesh(geometry,material)
 scene.add(city)
}
