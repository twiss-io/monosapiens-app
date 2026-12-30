import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bridgeHalf,poolInside,poolOutside,poolDepth } from './navigation.js'
export const time={value:0}
export const ripple={value:new T.Vector3(0,0,-10)}
export const courtRipple={value:new T.Vector3(0,0,-10)}
const n=256,bytes=new Uint8Array(n*n*4)
let seed=85452
for(let i=0;i<bytes.length;i++)bytes[i]=(seed=seed*16807%2147483647)%256
const noise=new T.DataTexture(bytes,n,n,T.RGBAFormat)
export {noise}
noise.wrapS=noise.wrapT=T.RepeatWrapping
noise.magFilter=noise.minFilter=T.LinearFilter;noise.needsUpdate=true
const lib=`
uniform float clock;
uniform sampler2D noiseMap;
varying vec3 P;
varying vec2 UV;
const vec3 warm=vec3(1.,.773,.535);
const vec3 white=vec3(1.,.927,.827);
const vec3 cool=vec3(.63,.75,.81);
float N(vec2 p){return texture2D(noiseMap,p/256.).x;}
float fb(vec2 p){return .55*N(p)+.262*N(p*2.2)+.13*N(p*4.45)+.058*N(p*9.);}
float fall(float v){return 1./(1.+v*v);}
float gauss(float v){return exp(-v*v);}
float fres(float x){return pow(1.-abs(x),3.);}
float wave(vec2 p){return .45*sin(p.x+p.y*.3)+.26*sin(.83*p.y+p.x*1.73)+.23*cos(p.x*.6-p.y*.7);}
`
const end=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`
export function surface(src,uniforms={},params={},declarations=''){
 return new T.ShaderMaterial({
  uniforms:{clock:time,noiseMap:{value:noise},...uniforms},
  side:T.DoubleSide,
  vertexShader:`varying vec3 P; varying vec2 UV;
  void main(){P=(modelMatrix*vec4(position,1.)).xyz;UV=uv;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
  fragmentShader:lib+declarations+'void main(){vec3 V=normalize(cameraPosition-P);'+src+end,
  ...params
 })
}
export function reflectingFloor(scene,low){
 const v=Reflector.ReflectorShader
 // Reuse one reflection pass. The mirror origin follows the water level of
 // the room we are in, but the two surfaces stay fixed in world space.
 const floor=mergeGeometries([
   new T.PlaneGeometry(48,60),
   new T.CircleGeometry(poolOutside+.08,160).translate(6,3,-poolDepth)
 ])
 const plane=new Reflector(floor,{
 textureWidth:low?600:1152,textureHeight:low?380:712,
 multisample:0,clipBias:.00015,
 shader:{uniforms:v.uniforms,
 vertexShader:`
 varying vec3 P;
 varying vec4 vUv;
 uniform mat4 textureMatrix;
 void main(){
   vec4 pt=vec4(position.xy,position.z-modelMatrix[3].y,1.);
   P=(modelMatrix*pt).xyz;
   vUv=textureMatrix*pt;
   gl_Position=projectionMatrix*modelViewMatrix*pt;
 }`,
 fragmentShader:lib+`
 varying vec4 vUv;
 uniform sampler2D tDiffuse;
 uniform vec3 drop;
 uniform vec3 courtDrop;
 float wavelet(vec2 q,float t){
    float age=t;
    float r=length(q);
    return sin(36.*(r-1.03*age))*gauss((r-.79*age)*3.1)*exp(-max(age,0.)*1.2)*smoothstep(.0,.18,age);
 }
 void main(){
 vec3 V=normalize(cameraPosition-P);
 float r=length(P.xz), wall=length(P.xz+vec2(0.,17.8));
 vec2 p=P.xz,m=vUv.xy/vUv.w;
 vec2 q=mat2(-.8660254,-.5,-.5,.8660254)*p;
 if(q.y>11.63){
   if(q.y>27.29||abs(q.x)>7.98)discard;
   // The single planar reflection across all three spaces keeps foliage,
   // droplets and doorways in register even when the viewer turns around.
   float t=clock*.192;
   vec2 uv=q*vec2(1.2,2.8);
   vec2 wind=vec2(t,t*.41);
   vec2 d=texture2D(noiseMap,(uv+wind)/256.).yz-.5;
   d+=.25*(texture2D(noiseMap,(uv*vec2(4.,6.)-wind*2.7)/256.).xz-.5);
   d.y+=.068*sin(14.*q.y+1.75*q.x+clock);
   vec2 hand=q-drop.xy, pool=q-vec2(1.24,22.65);
   d+=hand/(length(hand)+.001)*wavelet(hand,clock-drop.z)*2.4;
   d+=pool/(length(pool)+.001)*wavelet(pool,mod(clock,7.8))*.91;
   float near=length(cameraPosition-P);
   vec2 st=clamp(m+d*vec2(.009,.028)*clamp(5./near,.5,1.6),.001,.999);
   vec3 echo=texture2D(tDiffuse,st).rgb*.78+.11*(texture2D(tDiffuse,st+.00091).rgb+texture2D(tDiffuse,st-.00091).rgb);
   float density=fb(q*3.+d*.27);
   vec3 bed=mix(vec3(.002,.007,.008),vec3(.028,.063,.045),density);
   float shimmer=pow(max(0.,dot(normalize(vec3(.12*d.x,1.,.12*d.y)),normalize(V+normalize(vec3(-.51,.21,.86))))),240.);
   float shadow=fall((length((q-vec2(-3.63,20.45))*vec2(.89,1.))-1.82)*2.);
   vec3 water=mix(bed,min(echo,vec3(4.)),.28+.47*pow(1.-abs(V.y),2.));
   water+=warm*shimmer*.43;
   vec3 horizon=normalize(vec3(-.512,.19,.849));
   float fleck=pow(max(0.,dot(reflect(-V,normalize(vec3(.056*d.x,1.,.058*d.y))),horizon)),1085.);
   water+=vec3(1.,.773,.481)*fleck*.67;
   water*=1.-.35*gauss((27.29-q.y)*8.);
   water*=1.-.48*shadow;
   gl_FragColor=vec4(water,1.);
 }else{
 float angle=atan(p.x,-p.y+.00001);
 float glass=mod(angle+0.2617994,0.5235988)-.2617994;
 float gate=abs(sin(glass))*r;
 float near=length(cameraPosition-P);
 float bridge=abs(p.x)-${bridgeHalf};
 float edge=min(min(${poolOutside}-r,r-${poolInside}),bridge);
 bool water=P.y<-.1;
 if(!water&&edge>0.)discard;
 if(water&&edge<-.05)discard;
 vec3 c;
 if(water){
   float t=clock*.22;
   vec2 wind=vec2(t,-t*.65);
   vec2 flow=p*vec2(2.7,3.6)+wind;
   vec2 distort=(texture2D(noiseMap,(flow*vec2(1.,2.1)+wave(flow+t)*.38)/256.).rg-.5)*.7;
   distort+=(texture2D(noiseMap,(flow*vec2(2.4,5.4)-wind*3.)/256.).rg-.5)*.28;
   distort+=p/r*sin(r*24.-clock*1.85+wave(p*3.))*.065;
   vec2 tap=p-courtDrop.xy;
   float ring=wavelet(tap,clock-courtDrop.z);
   vec2 spring=p-vec2(sign(p.x)*4.2,-1.38);
   float drops=wavelet(spring,mod(clock+(p.x>0.?3.:0.),7.3));
   distort+=tap/(length(tap)+.001)*ring*2.8+spring/(length(spring)+.001)*drops*1.28;
   // The sheltered water beside the tree is calmer than the outer ledge.
   // Slightly spread the reflected light across each wave, keeping the
   // vertical bronze lines long and the tree reflected in the basin.
   float breeze=.53+.34*smoothstep(3.24,6.54,r);
   vec2 offset=distort*vec2(.021,.036)*clamp(6./near,.45,1.4)*breeze;
   vec2 center=clamp(m+offset,.003,.997),blur=vec2(.00057,.00131)*breeze;
   vec3 echo=texture2D(tDiffuse,center).rgb*.62;
   echo+=.19*(texture2D(tDiffuse,center-blur).rgb+texture2D(tDiffuse,center+blur).rgb);
   // A submerged mineral bed and rippling filaments of light beneath
   // the surface keep the basin legible even when looking straight down.
   vec2 bedUV=p-.34*V.xz+distort*.097;
   float stone=fb(bedUV*5.8);
   vec2 s=bedUV*15.+1.35*sin(bedUV.yx*6.+wind)+wave(bedUV*7.-wind);
   float rays=sin(s.x+t)+cos(s.y-t)+.47*sin(1.25*s.x+.68*s.y-2.*t);
   float caustic=gauss(rays*6.3)*(1.-smoothstep(.24,1.45,fwidth(rays)));
   caustic*=.17+.83*smoothstep(.23,.76,fb(bedUV*2.4+wind*.7));
   float sky=.46+.54*gauss((p.x+2.7)*.36)*gauss(p.y*.27);
   vec3 bed=mix(vec3(.008,.036,.037),vec3(.047,.147,.136),stone)*sky;
   bed+=vec3(.058,.107,.089)*caustic*sky;
   float wash=fall((edge-.15)*3.9);
   bed+=vec3(.048,.125,.096)*wash;
   c=mix(bed,min(echo,vec3(2.5)),.32+.61*fres(V.y));
   c*=1.-.23*fall((r-3.22)*2.3);
   c+=warm*(.048*wash+.22*gauss((edge-.034+distort.x*.035)*38.));
   c+=white*(.11*abs(drops)+.31*abs(ring));
   vec3 norm=normalize(vec3(distort.x*.21,1.,distort.y*.21));
   c+=warm*pow(max(0.,dot(norm,normalize(V+normalize(vec3(-6.,10.,-5.))))),230.)*3.2;
 }else{
   bool crossing=bridge<=0.&&r>${poolInside}&&r<${poolOutside};
   vec2 uv=p;
   float rough=fb(uv*vec2(1.,3.4)+vec2(1.7,2.3));
   vec2 grain=texture2D(noiseMap,(uv*vec2(65.,103.))/256.).rg-.5;
   float vein=gauss(42.*(fb(uv*.84+rough*.15)-.43));
   float halo=fall((r-9.52)*3.1);
   float court=fall((r-6.7)*1.43);
   float bounce=fall((wall-6.4)*1.1);
   float seamLight=fall((r-3.1)*3.);
   float fan=gauss(gate*1.24)*halo;
   if(r<9.5){
     // Honed stone absorbs the light. Long, dry treads carry the eye
     // across the pool, with concentric cut slabs on either bank.
     float a=angle/(2.*3.14159265);
     float cuts=r<${poolInside}?18.:36.;
     float arc=abs(fract(a*cuts+.5)-.5)*r*6.2831853/cuts;
     float course=(r-${poolOutside})/.927;
     float radial=r<${poolInside}?${poolInside}-r:abs(fract(course+.5)-.5)*.927;
     float span=(${poolOutside}-${poolInside})/6.;
     float block=(abs(p.y)-${poolInside})/span;
     float tread=abs(block-clamp(floor(block+.5),1.,5.))*span;
     float joint=crossing?min(tread,min(r-${poolInside},${poolOutside}-r)):min(arc,radial);
     float aa=clamp(fwidth(joint),.001,.046);
     float cut=1.-smoothstep(.003,.008+aa,joint);
     float bevel=gauss((joint-.012)/(.004+aa))*.004/(.004+aa);
     vec2 id=crossing?vec2(floor(max(0.,block)),5.):vec2(floor(a*cuts),r<${poolInside}?-1.:floor(course));
     float slab=N(id+.5)-.5;
     vec3 rock=crossing?vec3(.204,.17,.132):vec3(.067,.061,.055);
     float finish=.98+.16*slab+.49*(rough-.5)+.19*grain.x+.08*vein;
     c=rock*finish;
     c+=warm*(.062*halo+.017*court+.107*fan+.034*seamLight);
     c+=cool*(.023+.017*rough)*fres(V.y);
     c*=1.-.44*cut+.22*bevel;
     c*=1.-.39*gauss((edge+.135)*19.);
     c*=1.-.56*fall((r-2.13)*7.);
   }else{
     float pattern=clamp(1.+(rough-.5)*.6+grain.x*.21+.18*vein,.62,1.46);
     vec2 tile=abs(fract((uv+vec2(1.12,.1))/2.24)-.5)*2.24;
     float seam=gauss(min(tile.x,tile.y)/.0055);
     float fresnel=fres(V.y);
     vec2 blur=vec2(.0025,.010)*(.78+rough);
     vec2 v=m+grain*blur*(.36+.62*(1.-fresnel));
     vec3 echo=texture2D(tDiffuse,v).rgb*.36;
     echo+=.16*(texture2D(tDiffuse,v+blur).rgb+texture2D(tDiffuse,v-blur).rgb+
       texture2D(tDiffuse,v+vec2(blur.x,-blur.y)).rgb+texture2D(tDiffuse,v+vec2(-blur.x,blur.y)).rgb);
     c=vec3(.019,.019,.023)*pattern;
     c+=warm*(.056*halo+.034*court+.106*fan+.12*bounce+.085*seamLight);
     c*=.85-.41*seam;
     c+=min(vec3(3.5),echo)*(.125+.28*fresnel+rough*.048)*(1.-.5*seam);
   }
   if(r<9.53){
     float breeze=sin(.32*clock+.94*p.y)*.07+sin(.53*clock+.65*p.x)*.086;
     float patches=smoothstep(.38,.64,fb(uv*1.56+breeze+vec2(.12,.08)*sin(clock*.32)));
     c+=warm*(.052+.021*sin(clock*.29))*patches*gauss((uv.x+1.-.3*uv.y)*.38);
   }
   if(q.y>8. && abs(q.x)<1.43)c+=white*.6*gauss(q.x*36.)*smoothstep(8.,9.5,q.y);

 }
 // A single set of pearl filaments is inlaid across both thresholds.
 if(!water && (r>7.1||p.y< -7.)){
    vec2 tangent=vec2(abs(p.x)-1.67,p.y+9.48);
    float d=r-7.955;
    float along=(abs(angle)-.174)*7.955;
    if(p.y< -9.48){
       d=p.x;
       along=p.y+9.48-2.34;
    }else if(abs(angle)<.174){
       d=1.67-length(tangent);
       along=1.67*(atan(tangent.y,-tangent.x)-1.397);
    }
    float alpha=smoothstep(-16.2,-12.,p.y)*(1.-smoothstep(14.,21.,along));
    float tip=pow(max(0.,cos(along*.85+clock*1.8)),8.);
    float aa=clamp(fwidth(d),.002,.06);
    float light=0.;
    for(int j=-2;j<=2;j++){
      float id=float(j);
      float delta=d-id*.026*sin(.91*along+.3*id+clock*.38);
      light+=gauss(delta/(aa+.004))*.004/(aa+.004);
    }
    c+=mix(warm,white,.58)*alpha*(light+gauss(d*19.)*.094)*(.85+tip*1.42);
 }
 gl_FragColor=vec4(c,1.);}`+end}
 })
 plane.material.uniforms.drop=ripple;plane.material.uniforms.courtDrop=courtRipple
 plane.material.uniforms.noiseMap={value:noise};plane.material.uniforms.clock=time
 plane.rotation.x=-Math.PI/2;plane.position.set(-6,0,3)
 scene.add(plane)
 return plane
}
export function ribbed(){
 return surface(`
 float a=atan(P.x,-P.z),y=P.y;
 vec3 radial=normalize(vec3(P.x,0.,P.z));
 float x=9.65*mod(a+.2617994,.5235988)-2.5264;
 float side=dot(V,vec3(-radial.z,0.,radial.x));
 float rib=fract(a*1128./6.2831853);
 float theta=6.2831853*rib;
 float detail=1.-smoothstep(.19,.60,fwidth(a)*1128./6.2831853);
 float lens=sin(theta+.52*side)*detail;
 float b=x+side*.22+lens*.036;
 float grain=N(vec2(a*550.,y*.72))-.5;
 float edge=fall((abs(b)-.93)*5.);
 float low=fall((y-.09)*2.85);
 float high=fall((y-5.16)*3.);
 float light=low*(.61+.9*edge)+.08*high+.22*edge*fall(y*.74);
 float f=fres(dot(V,radial));
 float reflection=gauss((side+.3*lens-.38)*7.)+.66*gauss((side-.28*lens+.36)*9.);
 float sheen=mix(.328,.15+.85*pow(.5+.5*cos(theta),7.),detail);
 vec3 fog=mix(vec3(.007,.008,.010),vec3(.022,.022,.026),.52+.44*lens);
 vec3 c=fog*(.6+.16*lens+.23*grain)+warm*light*(.112+.28*sheen);
 c+=white*(sheen*.028+.057*f+.038*reflection)*(1.-.75*smoothstep(3.7,5.4,y));
 c+=cool*.021*gauss((y-3.55+.72*sin(a*2.+.46*side)+lens*.16)*1.2);
 float line=(y-2.6-.45*wave(vec2(a*8.,2.*a+clock*.08))-.052*lens);
 float silk=gauss(line*5.)*(.033+.031*cos(line*172.+12.*a)*(1.-smoothstep(.006,.024,fwidth(line))));
 c+=white*(silk+.057*gauss(line*45.))*(.5+.45*cos(5.*a));
 c*=.78+.09*grain+.06*sin(a*25.);
 gl_FragColor=vec4(c,1.);
 `)
}
export function plaster(origin=17.8){
 return surface(`
  vec2 d=P.xz+vec2(0.,${origin.toFixed(2)});
 float a=atan(d.x,-d.y),y=P.y;
 float stepAngle=(floor(a/.64+.5)*.64);
 float x=6.4*(a-clamp(stepAngle,-2.56,2.56));
 vec2 q=vec2(a*6.4,y);
 float grain=N(q*105.);
 float layers=fb(q*vec2(5.,.24));
 float dapple=fb(q*.8+vec2(1.4,0.));
 float h=max(.01,3.91-y);
 float fan=gauss(x/(.083+.325*h))*.86*fall(h*.58);
 float beam=gauss(x/(.16+.53*h))*.67*fall(h*.42);
 float place=smoothstep(-.08,.03,3.91-y);
 float ambient=fall((y-.075)*2.25)+.44*fall((y-3.96)*3.2);
 float w=sin(a*3.4+.74)*.59+sin(a*6.5+1.)*.11;
 float silk=(y-2.16-w+layers*.046);
 float caustic=gauss(silk*21.)*.36+gauss(silk*5.)*.14+gauss((silk+.31*sin(a*3.))*33.)*.105;
 float salt=pow(.5+.5*cos(19.*a-y*.5),2.);
 vec3 c=vec3(.088,.082,.076)+vec3(.07,.076,.094)*dapple;
 c+=warm*(.26*ambient+place*(fan+beam)*1.26);
 c+=white*(caustic*salt+.113*fall((y-2.15)*.85));
 c+=cool*.095*gauss(2.*(sin(a*2.2)*.5+y-2.3));
 float u=y-.49-.114*sin(a*7.+.55*clock);
 float lines=pow(.5+.5*cos(208.*u+3.6*sin(a*4.+.34*clock)),6.);
 c+=white*gauss(u*6.4)*(.012+.042*lines)*(1.-smoothstep(.012,.052,fwidth(u)));
 c*=.83+.17*layers+.052*(grain-.5)+.12*(dapple-.5);
 c*=1.-.59*smoothstep(2.62,2.91,abs(a));
 gl_FragColor=vec4(c,1.);
 `)
}
