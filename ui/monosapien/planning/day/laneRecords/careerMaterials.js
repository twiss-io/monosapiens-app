import * as T from 'three'
import {surface,time,noise} from './surfaces.js'
import {Reflector} from 'three/addons/objects/Reflector.js'

// Integrated bronze edges, travertine veining and light spill are evaluated
// in world metres so the grain keeps its scale as the camera climbs.
export function galleryMaterials(){
 // Spills line up with the four existing picture lights. A narrow penumbra
 // below each bronze frame seats the print against its walnut or stone wall.
 const pictureLight=`
   vec3 pictureLight(vec3 p,vec3 base){
     vec3 lamp=p.x<-10.?vec3(-14.55,2.996,2.19):p.x<0.?vec3(-6.14,5.039,2.68):
               p.x<8.?vec3(3.38,7.49,2.62):vec3(11.92,9.727,1.94);
     float d=lamp.y-p.y;
     float x=abs(p.x-lamp.x);
     float wall=1.-smoothstep(.04,.20,abs(p.z+1.375));
     float spill=gauss(x/(.35*lamp.z+.35*max(d,0.)))*fall(d*1.23)*smoothstep(-.11,.1,d);
     vec2 edge=vec2(x-.5*lamp.z-.058,abs(d-.23-.313*lamp.z)-.313*lamp.z-.057);
     float contact=gauss(length(max(edge,vec2(0.)))*11.);
     return base*(1.-.59*contact*wall)+warm*(.17*spill*wall);
   }
 `
 const metal=surface(`
   vec3 n=normalize(cross(dFdx(P),dFdy(P)));
   vec3 r=reflect(-V,n);
   float v=.07+.28*fall((r.y-.14)*5.)+.39*gauss((r.x+.4)*12.)+.09*gauss((r.y-.8)*5.);
   v+=.18*N((P.xy+P.z)*vec2(112.,27.));
   float rim=fall((r.y-.105)*28.)*smoothstep(.08,.5,-r.z);
   gl_FragColor=vec4(v*vec3(.79,.52,.245)+white*.19*fres(dot(n,V))+cool*rim*.37,1.);
 `)
 const dark=surface(`
   vec3 n=normalize(cross(dFdx(P),dFdy(P)));
   float v=fb((P.xy+P.z)*vec2(3.,.8));
   gl_FragColor=vec4(vec3(.014,.012,.013)*(.45+v)+white*.041*fres(dot(n,V)),1.);
 `)
 const walnut=surface(`
   vec2 q=vec2(P.x+P.z,P.y);
   float u=q.x+fb(q*vec2(.52,.18))*.1;
   float v=fb(vec2(u*53.,q.y*1.14));
   float m=fb(vec2(u*127.,q.y*2.75));
   float line=1.-.37*gauss((fract(q.x*2.5)-.49)*133.);
   float glow=fall((P.y-.08)*6.)+fall((P.y-3.76)*4.)*.23;
   vec3 wood=mix(vec3(.024,.012,.008),vec3(.129,.053,.024),v*v+.33*m);
   float lights=fract((P.x+1.2)/1.96)-.5;
   float up=gauss(lights*5./(.57+P.y)) * fall((P.y-.04)*3.4) * step(-1.,P.y);
   float valance=gauss((P.y-1.94)*4.)*step(.5,P.z)*step(-12.,P.x)*step(P.x,-4.2);
   vec3 color=wood*(line*(.60+.4*fb(q*4.)+glow))+warm*(up*.24+valance*.044);
   gl_FragColor=vec4(pictureLight(P,color),1.);
 `,{},{},pictureLight)
 const stone=(r,g,b,spill)=>surface(`
   vec3 n=normalize(cross(dFdx(P),dFdy(P)));
   vec2 uv=vec2(P.x+P.z,P.y);
   float grain=fb(uv*vec2(.6,4.1));
   float vein=fb(uv*vec2(1.2,21.)+grain*2.4);
   float speckle=N(uv*182.);
   vec3 m=vec3(`+[r,g,b].join(',')+`)*(.53+.45*grain+.25*vein+.24*speckle);
   m*=.62+.43*abs(n.z)+.23*abs(n.y);
   float edge=min(UV.x,1.-UV.x);
   float cut=abs(fract((P.y+.78)*.65)-.5);
   m*=1.-.26*gauss(cut*190.);
   m*=1.-.42*exp(-edge*33.);
   float bounce=gauss(edge*6.)*gauss((P.y-3.)*.4);
   float portal=fall((P.x-13.1)*2.)+fall((P.x-16.32)*2.);
   float foot=fall((P.y-.25)*3.);
   vec3 color=m*(.92+.21*fb(uv*.52))+warm*(.026*bounce+.14*foot+.11*portal)*`+spill+`;
   gl_FragColor=vec4(pictureLight(P,color),1.);
 `,{},{},pictureLight)
 const tread=surface(`
   vec3 n=normalize(cross(dFdx(P),dFdy(P)));
   vec2 uv=vec2(P.x+.12*P.z,P.y+.8*P.z);
   float grain=fb(uv*vec2(.62,7.)+fb(uv));
   float spots=fb(uv*vec2(3.,43.));
   vec3 rgb=mix(vec3(.054,.042,.038),vec3(.154,.122,.097),.68*grain+.32*spots);
   float highlight=fall((P.z+1.)*2.);
   rgb*=.51+.34*abs(n.y)+.16*highlight+.21*N(uv*123.);
   float bench=min(abs(P.x+6.14),abs(P.x-11.92));
   float occlusion=gauss(max(.0,bench-.75)*3.)*gauss((P.z+.72)*2.37);
   rgb+=warm*(.21*fall((P.z+1.28)*4.)+.082*fall((P.z-2.42)*5.));
   float treadLight=pow(clamp(UV.y,0.,1.),8.)*.19;
   rgb+=vec3(1.,.58,.21)*abs(n.x)*(treadLight+.021);
   float strip=pow(clamp(1.-abs(dot(n,V)),0.,1.),3.);
   rgb+=vec3(.27,.14,.04)*strip*abs(n.y);
   // Twilight through the rear glazing, divided by the mullions. Only
   // cloud cover drifts. Reflected threshold strips track the eye instead.
   float pane=abs(fract((P.x+.34*(P.z+6.))/2.165+.5)-.5);
   float sky=smoothstep(.02,.12,pane)*(.86+.14*wave(P.xz*.73+clock*.059));
   rgb+=vec3(.042,.065,.103)*sky*abs(n.y)*smoothstep(-1.35,1.7,P.z);
   vec3 reflected=reflect(-V,n);
   vec3 hit=P+reflected*max(P.z+.90,0.)/max(.015,-reflected.z);
   float doorway=fall((abs(hit.x-14.93)-1.375+(spots-.5)*.12)*10.);
   doorway*=smoothstep(.08,.32,-reflected.z)*smoothstep(7.28,7.6,hit.y)*(1.-smoothstep(13.2,13.9,hit.y));
   rgb+=warm*doorway*abs(n.y)*(.095+.37*strip)*(.54+grain);
   float caseFoot=gauss(max(0.,abs(P.x+14.55)-1.19)*8.)*gauss((P.z+.45)*6.);
   float rail=gauss((P.z-2.45)*14.);
   rgb*=1.-max(.8*occlusion,max(.64*caseFoot,.49*rail));
   float cut=abs(fract((P.z+.29)*.83)-.5);
   rgb*=1.-.47*gauss(cut*205.);
   gl_FragColor=vec4(rgb,1.);
 `)
 const glass=surface(`
   vec3 n=normalize(cross(dFdx(P),dFdy(P)));
   vec3 r=reflect(-V,n);
   float v=abs(dot(n,V));
   float ray=.65*fall((r.y-.3)*10.)+.38*gauss((r.x+.34)*14.);
   float f=pow(clamp(1.-v,0.,1.),3.);
   vec3 col=mix(vec3(.023,.031,.036),vec3(.32,.291,.243),f+.33*ray);
   float edge=max(.0,1.-min(min(UV.x,1.-UV.x),min(UV.y,1.-UV.y))*211.);
   float horizon=fall((r.y-.072)*34.)*smoothstep(.12,.6,abs(r.z));
   gl_FragColor=vec4(col+edge*.25+cool*(.38*horizon),.093+.19*ray+.32*f+.22*edge);
 `,{},{transparent:true,depthWrite:false})
 const glow=new T.MeshBasicMaterial({color:new T.Color(3.16,2.06,1.13)})
 const trim=new T.MeshBasicMaterial({color:new T.Color(1.25,.76,.36)})
 const satin=new T.MeshStandardMaterial({color:0xc19551,roughness:.21,metalness:.74})
 const leather=new T.MeshStandardMaterial({color:0x7d4329,roughness:.48})
 const plaster=stone(.158,.13,.112,'0.33')
 const slate=stone(.041,.037,.039,'1.')
 return {dark,metal,walnut,tread,glass,glow,trim,satin,leather,plaster,slate}
}

// A planar mirror in front of the section, with shallow, animated ripples.
export function reflection(scene){
 const mirror=new Reflector(new T.PlaneGeometry(48,37),{
  textureWidth:910,textureHeight:512,multisample:0,clipBias:.001,
  shader:{
   uniforms:Reflector.ReflectorShader.uniforms,
   vertexShader:`
    varying vec4 vUv;varying vec3 P;
    uniform mat4 textureMatrix;
    void main(){
     P=(modelMatrix*vec4(position,1.)).xyz;
     vUv=textureMatrix*vec4(position,1.);
     gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    }`,
   fragmentShader:`
    varying vec4 vUv;varying vec3 P;
    uniform sampler2D tDiffuse;
    uniform sampler2D flow;
    uniform float clock;
    void main(){
     vec2 p=P.xz;
     vec2 u=vUv.xy/vUv.w;
     vec2 d=texture2D(flow,(p*vec2(1.2,8.)+vec2(clock*.22,-clock*.44))/256.).yz-.5;
     d+=.63*(texture2D(flow,(p*vec2(3.,29.)+clock*.19)/256.).xy-.5);
     d.y+=.16*sin(P.z*29.+clock);
     vec3 v=normalize(cameraPosition-P);
     vec2 st=clamp(u+d*vec2(.006,.032),.001,.999);
     vec3 rgb=texture2D(tDiffuse,st).rgb;
     rgb+=texture2D(tDiffuse,st+vec2(.00058,.0012)).rgb*.34;
     rgb+=texture2D(tDiffuse,st-vec2(.00058,.0012)).rgb*.34;
     float fresnel=pow(1.-abs(v.y),3.);
     float edge=clamp((P.z-2.82)*2.,0.,1.);
     vec3 color=vec3(.004,.012,.017)+min(rgb,vec3(4.))*(.13+.38*fresnel)*(.64+.36*edge);
     if(P.z<2.82){
       vec2 seams=abs(fract(p*.52)-.5);
       float grain=texture2D(flow,p*vec2(24.,65.)/256.).x;
       vec3 echo=texture2D(tDiffuse,u+d*.008).rgb;
       color=vec3(.018,.016,.015)*(.72+.43*grain)+echo*(.13+.23*fresnel);
       color+=vec3(.33,.19,.089)/(1.+pow(abs(P.z-2.74)*11.,2.));
       color*=.45+.55*smoothstep(.001,.008,min(seams.x,seams.y));
     }
     gl_FragColor=vec4(color,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }
   `
  }
 })
 mirror.material.uniforms.flow={value:noise}
 mirror.material.uniforms.clock=time
 mirror.position.set(0,-.048,12.3);mirror.rotation.x=-Math.PI*.5
 scene.add(mirror)
 return mirror
}
