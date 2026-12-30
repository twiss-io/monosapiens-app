import * as T from 'three'
import {surface} from './surfaces.js'

const yachts=[[3.65,-21,1,.09],[-18,-21,.63,-.62],[-9,-42,.47,-.19],[-22,2.7,.76,-1.62],[15,-28,.45,.56]]
const sun='const vec3 daylight=vec3(-.39,.194,-.9);\n'
const atmosphere=`
 vec3 ray=-V;
 float h=max(0.,ray.y),disk=length(ray-normalize(daylight));
 vec3 sky=mix(vec3(.675,.827,.883),vec3(.055,.36,.727),smoothstep(-.066,.43,h));
 sky=mix(sky,vec3(.018,.144,.432),smoothstep(.35,.95,h));
 vec2 p=ray.xz/(.16+h)*vec2(2.3,3.7)+vec2(clock*.003,0.);
 float bulk=fb(p+fb(p*.45));
 float wisps=fb(p*vec2(3.1,6.2)+bulk*2.);
 float clouds=smoothstep(.52,.656,bulk*.75+wisps*.25);
 vec3 milk=mix(vec3(.585,.697,.818),white*1.45,smoothstep(.39,.7,wisps+.21*bulk));
 sky=mix(sky,milk,clouds*.81*smoothstep(.01,.12,h));
 sky+=vec3(1.,.85,.586)*(.48*fall(disk*4.)+1.2*fall(disk*14.)+5.*(1.-smoothstep(.012,.014,disk)));
 gl_FragColor=vec4(sky,1.);
`
// Project the reflected ray onto each sail's vertical plane.
const waterLib=sun+`
 float sail(vec3 ray,vec2 hull,float size){
    vec2 p=hull-P.xz;
    float t=dot(p,ray.xz);
    vec2 d=p-t*ray.xz;
    float h=t*ray.y/(size*3.6);
    return step(0.,t)*step(0.,h)*(1.-smoothstep(.8,1.,h))*
      (1.-smoothstep(.16,1.08,length(d)/size+h*.75));
 }
`
const water=`
 vec2 p=P.xz;
 float t=clock*.21,r=length(cameraPosition-P);
 vec2 swell=vec2(sin(.9*p.x+.52*p.y+t),sin(.3*p.x-1.4*p.y+t*1.35));
 vec2 drift=p+vec2(t*.55,-t*.36);
 vec2 detail=texture2D(noiseMap,(drift*vec2(2.6,6.)+swell*.44)/256.).rg-.5;
 vec2 bends=texture2D(noiseMap,(p*vec2(6.,15.)+detail*.85+vec2(-t*1.92,t*.46))/256.).gb-.5;
 vec2 fine=texture2D(noiseMap,(p*vec2(14.,26.)+bends+vec2(t*.4,t*.23))/256.).rb-.5;
 vec2 slope=swell*.012+detail*.115+bends*.12+fine*.061;
 vec3 normal=normalize(vec3(slope.x,1.,slope.y));
 vec3 ray=reflect(-V,normal);
 float sea=fb(p*.24);
 float depth=smoothstep(7.,36.,length(p)+8.*(sea-.49));
 vec3 blue=mix(vec3(.009,.427,.461),vec3(.004,.133,.305),depth);
 blue*=.7+.44*sea+.19*wave(.8*p+detail);
 float fresnel=.09+.31*pow(clamp(1.-dot(V,normal),0.,1.),4.);
 vec3 sky=mix(vec3(.37,.624,.75),vec3(.098,.373,.612),smoothstep(.035,.21,ray.y));
 vec3 color=mix(blue,sky,fresnel);
 color+=vec3(.083,.245,.27)*gauss((ray.y-.042)*19.)*(.27+.42*sea);
 color+=vec3(.02,.215,.201)*(1.-depth)*gauss(11.*(sin(p.y*4.+p.x+t)+detail.x))*sea;
 color=mix(color,vec3(.123,.342,.522),smoothstep(39.,83.,r)*.52);
 float sails=${yachts.map(([x,z,s])=>'sail(ray,vec2('+x.toFixed(2)+','+z.toFixed(2)+'),'+s.toFixed(2)+')').join('+')};
 color=mix(color,white,.64*clamp(sails,0.,1.));
 float delta=length(ray-normalize(daylight));
 float fleck=gauss(delta*38.)*4.+gauss(delta*103.)*10.;
 color+=vec3(1.,.88,.645)*(fleck+.34*fall(delta*11.));
 gl_FragColor=vec4(color,1.);
`
const island=`
 vec3 normal=normalize(cross(dFdx(P),dFdy(P)));
 float shade=.46+.63*max(0.,dot(normal,normalize(daylight)));
 vec2 coord=P.xz+P.y*vec2(.11,.42);
 float detail=fb(coord*vec2(4.,2.7));
 float beds=sin(P.y*13.+detail*3.+P.x*.32);
 vec3 rock=mix(vec3(.27,.2,.142),vec3(.72,.565,.41),detail+.13*beds);
 vec3 brush=mix(vec3(.014,.045,.022),vec3(.147,.202,.064),detail);
 float growth=smoothstep(.18,.46,normal.y+.38*(detail-.6))*smoothstep(-1.,-.32,P.y);
 vec3 color=mix(rock,brush,growth)*shade;
 vec2 town=vec2(dot(P.xz,vec2(.8,.58)),P.y)*vec2(2.7,4.1);
 float village=smoothstep(.59,.71,fb(coord*.34+9.))*(1.-smoothstep(.6,3.5,P.y));
 float villa=smoothstep(.63,.77,N(floor(town)+.5))*(1.-step(.71,fract(town.x)))*(1.-step(.7,fract(town.y)));
 color=mix(color,white*(.7+.44*shade),villa*growth*village);
 color+=vec3(.19,.4,.39)*(1.-smoothstep(-1.,-.8,P.y));
 color=mix(color,vec3(.447,.651,.754),.16+.7*smoothstep(31.,86.,length(P-cameraPosition)));
 gl_FragColor=vec4(color,1.);
`

function cliffs(){
 const vertices=[],indices=[]
 let seed=9217
 const random=()=>(seed=seed*16807%2147483647)/2147483647
 function ridge(direction,r,width,depth,height,rough){
   const {sin,cos}=Math,a=sin(direction),b=-cos(direction)
   const across=150,along=26,start=vertices.length/3
   for(let i=0;i<=across;i++){
     const u=i/across*2-1
     const coast=sin(11*u)*.12+sin(24*u+.7)*.06+sin(3*u)*.21
     const peak=.69+.18*sin(u*8.)+.11*sin(17*u+.42)+.047*cos(29*u)+.021*cos(71*u)
     for(let j=0;j<=along;j++){
       const v=j/along*2-1
       const x=u*width+random()*.12,z=r+v*depth
       const h=Math.pow(Math.max(0,1-u*u-(v+coast*(1-v*v))**2),.62)*height*peak-2.15
       vertices.push(a*z-b*x,h+rough*(random()-.5),b*z+a*x)
       if(i&&j){
         const n=start+i*(along+1)+j
         indices.push(n,n-1,n-along-2,n,n-along-2,n-along-1)
       }
     }
   }
 }
 ridge(.856,48,26,9,10,.49)
 ridge(.636,68,32,7.5,9,.34)
 ridge(-1.34,58,30,7,7.4,.41)
 ridge(-1.9,41,18,7,6.8,.355)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
 g.setIndex(indices)
 return new T.Mesh(g,surface(island,{}, {},sun))
}

// Single draw for the hulls, masts, pennants and billowed cloth.
function boats(){
 const xyz=[],uv=[],index=[]
 for(const [cx,cz,s,heading] of yachts){
   const a=Math.cos(heading),b=Math.sin(heading)
   function strip(rows,kind){
     let prev
     for(const [p,q] of rows){
       const n=xyz.length/3
       for(const [x,y,z] of [p,q]){
         xyz.push(cx+(x*a-z*b)*s,-1+y*s,cz+(x*b+z*a)*s)
         uv.push(kind,y)
       }
       if(prev!==undefined)index.push(prev,prev+1,n,n,n+1,prev+1)
       prev=n
     }
   }
   for(const [lo,hi,kind] of [[-.043,.155,0],[.155,.205,1],[.205,.246,2]]){
     const hull=[]
     for(let i=-12;i<=12;i++){
       const u=i/12
       hull.push([lo,hi].map(y=>[u*(1.34+y),y+.067*u*u,.33*(1-u*u)]))
     }
     strip(hull,kind)
   }
   strip([[[-.73,.18,.1],[.47,.18,.1]],[[-.51,.358,.1],[.27,.358,.1]]],0)
   strip([[[-.06,.21,0],[-.027,.21,0]],[[-.06,3.46,0],[-.027,3.46,0]]],1)
   for(const side of [-1,1]){
     const rows=[]
     for(let i=0;i<=20;i++){
       const h=i/20,y=.37+h*(side>0?2.54:3.)
       const inner=.094*side
       const edge=side*(.095+1.28*(1-h)+.143*Math.sin(h*Math.PI))
       rows.push([[inner,y,0],[edge,y,.15*Math.sin(h*Math.PI)]])
     }
     strip(rows,side>0?3:4)
   }
   strip([[[-.053,3.46,0],[-.053,3.31,0]],[[-.43,3.345,0],[-.43,3.345,0]]],5)
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(index)
 const material=surface(`
  vec3 n=normalize(cross(dFdx(P),dFdy(P)));
  vec3 c=vec3(.77,.76,.702);
  if(UV.x>.5)c=vec3(.013,.038,.072);
  if(UV.x>1.5)c=vec3(.37,.178,.062);
  if(UV.x>2.5){
    float stitch=.089*gauss(sin(UV.y*7.)*4.);
    float fold=.8+.139*cos(UV.y*2.4)+.14*dot(n,vec3(-.83,.1,.3));
    c=white*((UV.x>3.5?1.38:.74)*fold-stitch);
  }
  if(UV.x>4.5)c=vec3(.76,.083,.029);
  c=mix(c,vec3(.415,.674,.776),.3*smoothstep(17.,49.,length(cameraPosition-P)));
  gl_FragColor=vec4(c,1.);
 `,{},{
   vertexShader:`
     varying vec3 P;varying vec2 UV;uniform float clock;
     void main(){
       P=position;
       P.y+=.031*sin(clock*.82+P.x*.33);
       UV=uv;
       gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
     }`
 })
 return new T.Mesh(g,material)
}

export function coast(scene){
 const sky=new T.Mesh(new T.SphereGeometry(81,48,32),surface(atmosphere,{},{side:T.BackSide,depthWrite:false},sun))
 sky.renderOrder=4
 const sea=new T.Mesh(new T.RingGeometry(6.36,78,180),surface(water,{},{side:T.FrontSide},waterLib))
 sea.rotation.x=-Math.PI/2
 sea.position.y=-1
 scene.add(sky,sea,cliffs(),boats())
}
