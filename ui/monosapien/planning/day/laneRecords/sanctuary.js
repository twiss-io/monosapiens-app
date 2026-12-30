import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {time,surface} from './surfaces.js'
import {plantGarden} from './garden.js'
import {plantMaple} from './maple.js'
import {FAITH} from './navigation.js'

const tau=Math.PI*2
const local=`
 vec2 q=mat2(-.8660254,-.5,-.5,.8660254)*P.xz;
 float y=P.y;
 vec3 norm=normalize(cross(dFdx(P),dFdy(P)));
 float t=clock*.22;
`
// Fine pores in honed travertine. Use the scene light, including its moving
// shadow map, to shade the stone instead of baking the canopy into a texture.
function travertine(){
 const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:.64})
 mat.onBeforeCompile=s=>{
   s.uniforms.lightClock=time
   s.vertexShader='varying vec3 masonry;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n masonry=position;')
   s.fragmentShader='uniform float lightClock; varying vec3 masonry;\n'+`
   float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float grain(vec2 v){
     vec2 i=floor(v), f=fract(v);f=f*f*(3.-2.*f);
     return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
   }
   `+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     vec2 uv=masonry.xz;
     float t=lightClock*.24;
     float strata=grain(uv*vec2(2.,.31));
     float grainy=grain(uv*vec2(5.,48.)+strata*2.);
     float speckle=grain(uv*285.);
     float grainMix=.48+.24*strata+.18*grainy+.19*speckle-.28*smoothstep(.72,.96,grain(uv*vec2(112.,252.)));
     float cover=grain(uv*2.7+vec2(sin(t*1.5),cos(t))*.17)+.48*grain(uv*9.+.17*sin(t*3.))+.27*grain(uv*18.+.3*sin(2.5*t));
     float sunlit=smoothstep(.74,1.,cover);
     float dapple=exp(-.096*pow(abs(uv.x+1.8+.21*(uv.y+15.)),2.));
     float brightness=.32+.85*dapple*(.22+.78*sunlit)+.16*smoothstep(14.,18.,abs(uv.y));
     diffuseColor.rgb=vec3(.615,.515,.385)*grainMix*brightness;
     // The two lights at the threshold and the two beside the reading deck.
     // Only these lanterns sit close enough to cast light across the stone.
     vec2 entry=vec2(abs(uv.x)-1.62,uv.y+15.03);
     vec2 reading=uv-vec2(2.94,-21.94);
     vec2 sideLamp=uv-vec2(6.25,-18.39);
     float spill=.046/(.105+dot(entry,entry))+.034/(.088+dot(reading,reading))+.036/(.092+dot(sideLamp,sideLamp));
     float threshold=1.-.56*exp(-abs(uv.y+11.68)*6.);
     diffuseColor.rgb=diffuseColor.rgb*threshold;
     totalEmissiveRadiance+=vec3(1.,.58,.26)*spill*grainMix;
   `)
 }
 return mat
}
export function sanctuary(scene,valley){
 const room=new T.Group()
 room.name='Faith · Sanctuary'
 room.rotation.y=-FAITH;scene.add(room)
 const sets=new Map()
 function place(geo,mat,x,y,d,rotation=0){
   geo.rotateY(rotation);geo.translate(x,y,-d)
   if(!sets.has(mat))sets.set(mat,[])
   sets.get(mat).push(geo.index?geo.toNonIndexed():geo)
 }
 function box(w,h,depth,mat,x,y,d,bevel=0){
   place(bevel?new RoundedBoxGeometry(w,h,depth,2,bevel):new T.BoxGeometry(w,h,depth),mat,x,y,d)
 }
 function disc(r,h,mat,x,y,d){place(new T.CylinderGeometry(r,r,h,128),mat,x,y,d)}
 function ring(r,w,mat,x,y,d){place(new T.RingGeometry(r-w,r,160).rotateX(-Math.PI/2),mat,x,y,d)}
 const brass=surface(local+`
   vec3 D=reflect(-V,norm);
   float spec=.53*gauss(7.*(D.y-.48))+.52*gauss(11.*(D.y+.29))+.34*gauss((D.x+.38)*8.);
   float glint=.4*gauss((D.z+.1)*24.)+.21*gauss((D.x-.58)*11.);
   vec3 c=vec3(.49,.333,.188)*(.22+.23*fres(dot(V,norm))+.07*N(q*213.)+spec)+white*glint;
   gl_FragColor=vec4(c,1.);
 `)
 const glow=new T.MeshBasicMaterial({color:new T.Color(3.9,2.42,1.04)})
 const diffuser=surface(local+`
   // Etched amber sleeves, with the brighter core visible through the centre.
   float edge=abs(dot(V,norm));
   float core=smoothstep(.38,.98,edge);
   float diffusion=.95+.07*N(vec2(UV.x*128.,UV.y*17.));
   float shade=smoothstep(0.,.28,min(UV.y,1.-UV.y));
   vec3 c=mix(vec3(.82,.34,.105),vec3(4.32,2.66,1.13),core);
   gl_FragColor=vec4(c*diffusion*(.51+.49*shade),1.);
 `)
 const pearl=new T.MeshBasicMaterial({color:new T.Color(1.16,.881,.542)})
 const black=surface(local+`
   float stone=fb(vec2(4.*(q.x+q.y),y*11.));
   float sheen=gauss((y-.28)*8.)*.11+gauss((y-4.32)*5.)*.035;
   gl_FragColor=vec4(vec3(.014,.013,.014)*(.45+stone+fres(dot(V,norm)))+warm*sheen,1.);
 `)
 const slate=surface(local+`
   vec2 u=vec2(q.x+q.y,y);
   float sandstone=fb(u*vec2(1.12,4.4));
   float lines=fb(u*vec2(2.8,32.8)+sandstone*1.2);
   float vein=gauss((lines-.37)*75.);
   float pores=N(u*190.);
   float striation=.65+.32*sandstone+.24*lines+.23*(pores-.5)+.07*vein;
   vec2 tiles=abs(fract(u/vec2(2.52,.859))-.5);
   float seam=gauss(min(tiles.x,tiles.y)*410.);
   float ripples=fb(u*1.22+vec2(sin(t),cos(t))*.13)+.32*fb(u*7.4+sin(1.72*t)*.28);
   float dapple=smoothstep(.53,.84,ripples)*gauss((y+.21*q.x-2.1)*.61);
   float sconce=gauss((abs(q.x)-3.54)*1.12)*(.12+.36*fall(1.65*(y-1.92)));
   float bounce=fall((y-4.82)*3.)*.062+fall((y-.29)*2.5)*.17;
   vec3 c=vec3(.39,.321,.246)*(.17+sconce+.47*dapple+bounce)*striation*(1.-.44*seam);
   gl_FragColor=vec4(c,1.);
 `)
 const wood=surface(local+`
   vec2 u=vec2(q.x+.133*q.y,y+q.y);
   float fiber=fb(u*vec2(64.,1.4)+fb(u*vec2(6.,.6))*.96);
   float grain=fb(u*vec2(6.,1.));
   vec3 c=mix(vec3(.018,.013,.011),vec3(.109,.062,.027),grain)*(.56+.77*fiber);
   float slot=pow(.5+.5*cos(56.*q.x),6.);
   float rim=fall((length(q-vec2(-2.65,20.45))-4.43)*4.);
   float light=fall((q.y-26.94)*1.1);
   c*=(.55+.42*light+1.08*rim)*(1.-.83*slot*(1.-smoothstep(.012,.074,fwidth(q.x))));
   gl_FragColor=vec4(c+warm*.073*rim,1.);
 `)
 // Continuous, distant cylindrical valley. No foreground objects are part of it.
 const distant=surface(local+`
   if(y>7.8 && dot(cameraPosition.xz,vec2(-.5,.8660254))<9.5 && V.y<-.001 && length((P+V*((7.89-y)/V.y)).xz)<6.91)discard;
   float angle=atan(q.x,q.y-17.);
   vec2 uv=vec2(.50+angle/4.45,.529+(y-1.66)/20.);
   vec3 sky=texture2D(viewMap,clamp(uv,.001,.999)).rgb;
   float veil=gauss((uv.y-.53)*9.)*(.047+.024*sin(t+.41*q.x));
   float warmth=.5+.5*sin(t*.72);
   float sunDistance=length(vec2(angle+.033,(y-4.16)/20.5));
   float sunDisc=1.-smoothstep(.020,.023,sunDistance);
   float mistGlow=(.88+.092*warmth)*fall(sunDistance*18.)+.11*gauss(sunDistance*5.4);
   sky=pow(sky,vec3(1.17))*1.01+(.009+veil*.37)*vec3(.94,.889,.81);
   sky+=vec3(1.,.771,.436)*(mistGlow+sunDisc*3.3)*smoothstep(.58,.63,uv.y);
   sky=mix(sky,vec3(1.56,1.53,1.52),smoothstep(.83,.99,uv.y));
   gl_FragColor=vec4(sky,1.);
 `,{viewMap:{value:valley}},{},'uniform sampler2D viewMap;')
 place(new T.CylinderGeometry(20.5,20.5,44,156,1,true,Math.PI-2.18,4.36),distant,0,2,17)
 const sky=surface(local+`
   if(dot(cameraPosition.xz,vec2(-.5,.8660254))<9.5 && V.y<-.001 && length((P+V*((7.89-y)/V.y)).xz)<6.91)discard;
   float s=gauss(length(q-vec2(-5.4,23.8))*.18);
   float cloud=fb(q*vec2(.28,.56)+.02*clock);
   float rim=smoothstep(6.5,10.2,length(q-vec2(0.,17.)));
   gl_FragColor=vec4(mix(mix(vec3(.84,.978,1.13),vec3(1.56,1.53,1.52),cloud)+white*s*1.6,vec3(1.56,1.53,1.52),rim),1.);
 `)
 box(42,.12,42,sky,0,12.25,17.)
 // Open pavilion, ebonised slatted soffit, skylight over the maple.
 const outline=new T.Shape()
 outline.moveTo(-8.4,11.54);outline.lineTo(-8.4,27.77);outline.lineTo(8.4,27.77);outline.lineTo(8.4,11.54);outline.closePath()
 const aperture=new T.Path()
 aperture.absarc(-2.65,20.45,4.49,0,tau,false)
 outline.holes.push(aperture)
 place(new T.ShapeGeometry(outline,96).rotateX(-Math.PI/2),wood,0,5.36,0)
 place(new T.CylinderGeometry(4.49,4.49,.34,192,1,true),brass,-2.65,5.53,20.45)
 ring(4.56,.09,brass,-2.65,5.358,20.45)
 ring(4.50,.016,pearl,-2.65,5.351,20.45)
 for(const side of [-1,1]){
   box(6.62,5.49,.24,slate,side*4.98,2.718,11.57)
   box(.14,5.35,.16,brass,side*1.686,2.675,11.68)
   box(.018,4.04,.023,pearl,side*1.611,2.02,11.76)
   box(.25,5.42,5.58,slate,side*8.1,2.69,14.23)
   box(.09,.18,15.82,brass,side*7.99,5.248,19.56)
   box(.094,.018,15.91,pearl,side*7.96,5.14,19.56)
   box(6.52,.13,.18,brass,side*4.935,.172,11.71)
   // Bronze sconces, repeated at each side of the passage.
   for(const [w,h,m,d] of [[.14,2.14,brass,11.77],[.06,1.91,glow,11.83]]){
      box(w,h,.09,m,side*3.54,1.92,d,.023)
   }
   for(const d of [17.02,22.38,27.14]){
     const x=side*7.91
     box(.37,5.41,.34,black,x,2.685,d,.035)
     box(.072,5.28,.35,brass,x-side*.151,2.64,d)
     box(.018,4.98,.016,pearl,x-side*.196,2.655,d+.143)
   }
   for(let j=0;j<10;j++){
      box(.085,5.36,.071,wood,side*7.91,2.68,17.35+j*.202)
   }
 }
 box(3.51,1.29,.27,black,0,4.72,11.64)
 box(3.41,.055,.21,brass,0,4.07,11.74)
 box(15.95,.18,.23,black,0,5.26,27.22)
 box(15.95,.025,.24,brass,0,5.151,27.22)
 for(let side of [-1,1])box(.10,.117,15.55,black,side*7.98,-.034,19.48)
 box(16,.1,.12,black,0,-.018,27.29)
 box(16,.012,.121,brass,0,.037,27.29)
 // Balustrade-free terraces stand above the water. Inset bronze follows the edge.
 const stone=travertine()
 function deck(x,d,w,len,h){
    box(w,.2,len,black,x,h-.154,d,.034)
    box(w-.02,.019,len-.02,brass,x,h-.092,d,.008)
    box(w,.088,len,stone,x,h-.044,d,.025)
 }
 const h=.142
 deck(0,13.03,12.6,2.94,h)
 for(let i=0;i<4;i++)deck(0,14.94+i*.836,2.70,.828,h-.001)
 for(let i=0;i<8;i++)deck(4.85,14.906+i*.792,1.95,.783,h-.002)
 for(let i=0;i<5;i++)deck(1.344+i*.77,17.85,.764,1.60,h-.003)
 for(const [x,d,r] of [[0,17.82,2.24],[4.85,20.75,1.68]]){
   disc(r,.195,black,x,.037,d)
   disc(r+.004,.024,brass,x,.071,d)
   disc(r,.066,stone,x,.116,d)
   ring(r-.069,.016,brass,x,.151,d)
   ring(r-.103,.006,brass,x,.151,d)
 }
 for(const side of [-1,1])box(.013,.003,2.66,brass,side*1.249,.144,13.07)
 // Warm, shielded lanterns just off the walkable edge.
 for(const [x,d,s] of [[-1.62,15.03,1],[1.62,15.03,1],[-5.84,15.55,.95],[6.25,18.39,.88],[2.94,21.94,.84],[-5.99,22.83,.73],[-2.86,24.1,.59],[5.27,24.63,.75]]){
   disc(.174*s,.19*s,black,x,.075*s,d)
   disc(.158*s,.026*s,brass,x,.175*s,d)
   disc(.102*s,.282*s,diffuser,x,.323*s,d)
   for(let j=0;j<12;j++){
     const a=tau*j/12
     box(.013*s,.292*s,.013*s,brass,x+.132*s*Math.cos(a),.324*s,d+.132*s*Math.sin(a))
   }
   disc(.16*s,.045*s,brass,x,.477*s,d)
   disc(.119*s,.025*s,black,x,.511*s,d)
 }
 for(const [material,geos] of sets){
   const mesh=new T.Mesh(mergeGeometries(geos),material)
   mesh.receiveShadow=material===stone
   room.add(mesh)
 }
 // The high end of each shaft is clipped by the oculus. Estimate the light
 // along the visible chord of each soft column without a full-screen ray march.
 const sunbeams=surface(`
  vec3 view=vec3(dot(V.xz,vec2(-.8660254,-.5)),V.y,dot(V.xz,vec2(-.5,.8660254)));
  vec2 slope=vec2(-.39,.49);
  vec2 delta=view.xz-view.y*slope;
  vec2 radial=vec2(sin(6.2831853*UV.x),-cos(6.2831853*UV.x));
  float chord=max(0.,dot(radial,normalize(delta+vec2(.00001))));
  float feather=chord*chord*chord;
  float drift=.91+.09*sin(clock*.27+6.*UV.y);
  float taper=smoothstep(0.,.38,UV.y)*(1.-smoothstep(.84,1.,UV.y));
  float nearFade=smoothstep(.12,1.35,distance(cameraPosition,P));
  float density=feather*taper*drift*(.38+.62*max(0.,-view.y))*nearFade;
  gl_FragColor=vec4(vec3(1.,.843,.59),density*.117);
 `,{},{transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.FrontSide})
 const columns=[]
 for(const [x,d,r] of [[-2.9,21.04,.75],[-1.74,20.89,.31],[-1.09,21.19,.17]]){
    const g=new T.CylinderGeometry(r,r*1.5,5.22,36,1,true)
    const pos=g.attributes.position
    for(let i=0;i<pos.count;i++){
       const drop=2.61-pos.getY(i)
       pos.setXYZ(i,x+pos.getX(i)+.39*drop,5.32-drop,-d+pos.getZ(i)+.49*drop)
    }
    columns.push(g)
 }
 room.add(new T.Mesh(mergeGeometries(columns),sunbeams))
 // A few grains of pollen only catch light beneath the skylight.
 const specks=new Float32Array(3*238)
 let seed=2567
 const rand=()=>((seed=16807*seed%2147483647)/2147483647)
 for(let n=0;n<specks.length;n+=3){
   specks[n]=rand()*9.2-6.2;specks[n+1]=.37+4.2*rand();specks[n+2]=-16.1-rand()*7.8
 }
 const pollen=new T.BufferGeometry()
 pollen.setAttribute('position',new T.BufferAttribute(specks,3))
 const veil=new T.Points(pollen,new T.ShaderMaterial({
   uniforms:{clock:time},transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   vertexShader:`uniform float clock;varying float amp;
   void main(){
     vec3 p=position;
     float seed=dot(p,vec3(1.65,3.,-1.));
     p.x+=.25*sin(.36*clock+seed);
     p.y+=.14*cos(.45*clock+seed*3.)+.11*sin(.19*clock+seed);
     vec4 v=modelViewMatrix*vec4(p,1.);
     amp=.07+1.55*pow(.5+.5*sin(.58*clock+seed),6.);
     gl_PointSize=clamp((29.+10.*sin(seed))/-v.z,1.,6.);
     gl_Position=projectionMatrix*v;
   }`,
   fragmentShader:`varying float amp;void main(){
    float r=length(gl_PointCoord-.5);
    float a=.66*exp(-r*r*92.)+.34*exp(-r*r*18.);
    gl_FragColor=vec4(vec3(2.9,1.68,.54),a*amp);
   }`
 }))
 room.add(veil)
 const maple=plantMaple(room)
 maple.position.set(-3.63,.43,-20.45)
 const garden=plantGarden(room)
 return {room,maple,garden}
}
