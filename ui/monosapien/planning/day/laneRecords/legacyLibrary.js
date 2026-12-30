import * as T from 'three'
import {surface} from './surfaces.js'
const {sin,cos}=Math

// A single embossed binding atlas. Red holds antique foil, green leather
// grain and blue the recessed bands. All books share one curved spine batch.
function bindings(random){
 const art=document.createElement('canvas')
 art.width=1024;art.height=1024
 const p=art.getContext('2d')
 const pixels=p.createImageData(1024,1024)
 for(let i=0;i<pixels.data.length;i+=4){
   pixels.data[i+1]=148+106*random()
   pixels.data[i+3]=255
 }
 p.putImageData(pixels,0,0)
 const names=['BOTANICA','THE SEA','CORRESPONDENCE','ATLAS','TIDES','AN ANTHOLOGY','FLORA','VOYAGES','THE GARDEN','POEMS','EARTH','AT HOME','SELECTED WORKS','PASSAGES','THE ARCHIVE','ESSAYS']
 for(let i=0;i<16;i++){
   p.save();p.translate(i%8*128,Math.floor(i/8)*512)
   p.fillStyle='#0800d0'
   for(const y of [28,66,352,425,478]){
     p.fillRect(4,y-2,120,8)
     p.fillStyle='#ff8000';p.fillRect(4,y-2,120,2);p.fillStyle='#0800d0'
   }
   p.fillStyle='#ffe100';p.strokeStyle='#ffe100'
   if(i%3!==1){p.strokeRect(18,84,92,248);p.strokeRect(21,87,86,242)}
   p.textAlign='center';p.font='19px Georgia,serif'
   p.fillText(['I','II','III','IV'][i%4],64,461)
   p.font='33px Georgia,serif';p.fillText('✧',64,400)
   p.translate(64,208);p.rotate(Math.PI/2)
   p.font='bold 29px Georgia,serif';p.fillText(names[i],0,8,212)
   p.restore()
 }
 const texture=new T.CanvasTexture(art)
 texture.anisotropy=4
 const spine=surface(`
   vec3 ink=texture2D(binding,UV).rgb;
   float u=fract(UV.x*8.);
   float variant=floor(8.*UV.x)+8.*floor(2.*UV.y);
   vec3 hide=mix(vec3(.079,.025,.013),vec3(.218,.087,.028),fract(variant*.454));
   if(mod(variant,4.)<1.)hide=vec3(.026,.039,.032);
   if(mod(variant,6.)<1.)hide=vec3(.013,.022,.033);
   if(mod(variant,7.)<1.)hide=vec3(.39,.29,.18);
   float side=2.*u-1.;
   float curve=sqrt(max(0.,1.-side*side));
   float shine=gauss((side+.36*V.z-.13)*5.);
   float wash=.24+1.65*pow(fract(UV.y*2.),2.);
   vec3 c=hide*(.57+ink.g*.65)*(.41+.59*curve)*wash;
   c+=vec3(.13,.08,.052)*shine*(.23+ink.g*.31)*wash;
   c=mix(c,vec3(.92,.58,.255)*(.63+shine*.87),ink.r*.9);
   c*=.19+.81*smoothstep(.0,.049,min(u,1.-u));
   c*=1.-.64*ink.b;
   gl_FragColor=vec4(c,1.);`,{binding:{value:texture}},{side:T.DoubleSide},'uniform sampler2D binding;')
 spine.addEventListener('dispose',()=>texture.dispose())
 return spine
}
export function legacyLibrary(k,{walnut,oak,bronze,marble,pile,clock}){
 const {box,disc,rod,ring,glass,put,mat,gold,black,random,contact,light,ball,glow,hit}=k
 const spine=bindings(random)
 const body=mat(0x38251c,.52),clay=mat(0xc5ac89,.32,.08)
 const recess=surface(`
   float h=fract((P.y-.63)/.558),u=fract((P.z+3.51)/2.1);
   float end=smoothstep(.0,.15,min(u,1.-u));
   vec2 uv=P.zy*vec2(18.,1.3);
   float burl=fb(uv+fb(uv*.29)*4.);
   float flutes=cos(P.z*135.);
   vec3 wood=vec3(.104,.048,.017)*(.32+.64*burl)*(.75+.25*flutes);
   wood*=.17+.83*end;
   wood+=vec3(.79,.389,.114)*pow(h,3.)*end*(.58+.29*flutes)*(.6+.66*burl);
   gl_FragColor=vec4(wood,1.);`)
 const niche=surface(`
   vec2 uv=vec2(P.z+.364,P.y-1.74);
   float u=length(uv*vec2(.84,1.)),a=atan(uv.y,uv.x);
   float layer=fb(uv*2.3)+.075*fb(uv*18.);
   float cloud=fb(uv*4.+layer*2.);
   float fold=gauss(32.*(layer-.58))+.7*gauss(56.*(cloud-.467));
   float light=gauss(2.4*u)+gauss(4.1*length(uv-vec2(0.,.38)));
   vec3 onyx=mix(vec3(.049,.028,.015),vec3(.57,.318,.138),cloud*cloud);
   onyx+=vec3(.96,.62,.25)*(.132+.089*fold)*light*(1.+.064*sin(clock*.61));
   onyx*=.72+.28*gauss(u*2.);
   gl_FragColor=vec4(onyx,1.);`,{clock})
 // Hand-spun glass armillary. The facing angle changes the reflected window
 // and the refraction of the gilded threads inside the glass.
 const lens=surface(`
   vec3 normal=normalize(P-vec3(-4.656,1.746,-.364));
   float f=fres(dot(V,normal));
   vec3 t=refract(-V,normal,.69);
   vec3 r=reflect(-V,normal);
   float arch=gauss((r.z-.44)*7.)*smoothstep(-.2,.77,r.y);
   float caustic=gauss((t.y+.08*sin(13.*t.z+clock*.37))*28.);
   vec3 c=vec3(.063,.043,.02)+warm*(.17+2.3*f+1.64*caustic)+white*arch*3.;
   gl_FragColor=vec4(c,.18+.75*f+.46*arch+caustic*.43);`,{clock},{transparent:true,side:T.FrontSide,depthWrite:false})
 function volume(z,h,w,bay){
   const height=.274+random()*.111+(bay%3)*.023,front=-4.565+random()*.047
   const y=h+.029+height*.5
   box(body,.31,height,w,front-.155,y,z)
   const g=new T.PlaneGeometry(w,height,8,1),a=g.attributes.position,uv=g.attributes.uv
   const variant=Math.floor(random()*16)
   for(let j=0;j<a.count;j++){
     const u=uv.getX(j),v=uv.getY(j)
     a.setZ(j,.001+.013*sin(u*Math.PI))
     uv.setXY(j,((variant%8)+.009+.982*u)/8,(Math.floor(variant/8)+.009+.982*v)/2)
   }
   g.computeVertexNormals()
   put(g,spine,front,y,z,Math.PI/2)
 }
 function vessel(z,h,r){
   const shape=[[0,0],[.52,0],[.67,.07],[.9,.48],[1,.85],[.94,1.26],[.78,1.53],[.32,1.9],[.31,2.19],[.37,2.23],[.27,2.23],[.25,1.86]].map(([x,y])=>new T.Vector2(x*r,y*r))
   put(new T.LatheGeometry(shape,40),clay,-4.725,h,z)
   ring(gold,r*.35,.004,-4.725,h+2.23*r,z,Math.PI/2)
   contact(-4.725,z,r*4.1,r*3.6,h+.001)
 }
 box(walnut,.52,.60,8.5,-4.76,.301,.665)
 box(walnut,.54,.98,8.5,-4.76,3.373,.665)
 light(-3.88,2.06,-.53,1.76,0xffd799,3.1)
 const bays=[-2.54,-.44,1.66,3.76]
 for(const [b,z] of bays.entries()){
   const mid=z+.076
   box(recess,.018,2.22,2.044,-5.008,1.747,mid)
   box(oak,.58,3.853,.065,-4.79,1.93,z-.97)
   box(bronze,.045,3.8,.067,-4.491,1.9,z-.97)
   box(gold,.004,3.8,.009,-4.467,1.9,z-.97)
   for(const side of [-1,1]){
     const u=mid+side*.505
     box(walnut,.064,.482,.995,-4.474,.341,u,0,.008)
     box(gold,.036,.026,.26,-4.425,.49,u,0,.004)
   }
   for(let j=0;j<28;j++)box(walnut,.058,.827,.051,-4.482,3.351,mid+(j-13.5)*.072)
   box(gold,.012,.015,2.025,-4.447,2.943,mid)
   box(glow,.021,.011,1.958,-4.47,.087,mid)
   contact(-4.52,mid,1.19,3.5)
   for(let i=0;i<5;i++){
     const h=.63+.558*i
     if(i===2&&b===1)continue
     box(walnut,.54,.055,2.048,-4.759,h,mid)
     box(bronze,.039,.059,2.048,-4.495,h,mid)
     box(gold,.013,.007,2.048,-4.472,h-.013,mid)
     if(i)box(glow,.018,.008,1.944,-4.56,h-.03,mid)
     if(i===4||b===1&&(i===1||i===2))continue
     const left=(b+2*i)%3===0,center=(b+i)%3===1
     const start=mid-.961+(left?.71:0)
     let j=0
     for(let u=start;u<mid+(left?.89:center?.76:.19);j++){
       const w=.037+random()*.058
       if(center&&u>mid-.36&&u<mid+.32)u=mid+.32
       volume(u+w*.5,h,w,i+b)
       u+=w+.0027+random()*.003
     }
     const stock=left?mid-.612:center?mid:mid+.61
     if((b*3+i)%2===0)pile(-4.701,h+.029,stock,2+((i+b)%3))
     else{
       vessel(stock-.118,h+.029,.164)
       vessel(stock+.155,h+.029,.098)
     }
   }
   hit('archive',.62,2.38,2.05,-4.746,1.7,mid)
 }

 const x=-4.656,y=1.746,z=-.364
 box(niche,.032,1.078,2.035,-4.97,y,z)
 box(marble,.5,.057,2.02,-4.729,1.246,z,0,.014)
 disc(black,.185,.058,x,1.303,z)
 disc(gold,.174,.011,x,1.339,z)
 contact(x,z,.79,.76,1.276)
 disc(bronze,.023,.173,x,1.42,z)
 ring(gold,.395,.008,x,y,z,.1,Math.PI*.5)
 ring(bronze,.365,.017,x,y,z,-.29,1.0)
 ring(gold,.352,.005,x,y,z,.78,.87)
 ball(lens,.291,x,y,z)
 ball(glow,.042,x,y,z)
 for(let i=0;i<7;i++){
   const a=i*Math.PI/7
   ring(gold,.19+.008*i,.0024,x,y,z,a,2*a)
   ball(glow,.012,x+.19*cos(a),y+.168*sin(a*4),z+.156*sin(a*3))
 }
 // A pair of translucent vessels and small collections flank the instrument.
 pile(-4.697,1.275,z-.704,3)
 vessel(z+.654,1.275,.16);vessel(z+.866,1.275,.082)
 for(let i=0;i<11;i++){
   const a=i*2.397,b=.1+.21*random()
   const end=[-4.714+.21*sin(a),1.86+b,z+.639+.224*cos(a)]
   rod(bronze,.0035,[-4.725,1.56,z+.654],end)
   for(let j=0;j<4;j++){
     const ratio=1-j*.091
     ball(i%2?clay:gold,.023,-4.725+ratio*(end[0]+4.725),1.56+(end[1]-1.56)*ratio,z+.642+ratio*(end[2]-z-.642),.033)
   }
 }
 light(x+.042,y+.12,z,1.09,0xffcf86,1.22)
 // Thin streaks of sunlight and suspended dust just inside the glazing.
 const sun=surface(`
  vec2 q=UV;
  float u=q.x-.33*q.y+.012*sin(.37*clock);
  float edge=smoothstep(.0,.19,q.x)*smoothstep(.0,.25,1.-q.x);
  float rays=.27+.24*fb(vec2(39.*u,.14*clock))+.3*gauss((u-.51)*20.)+.24*gauss((u-.59)*68.);
  gl_FragColor=vec4(1.,.79,.51,.15*rays*edge*smoothstep(.0,.45,q.y)*smoothstep(.0,.11,1.-q.y));`,
   {clock},{transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 put(new T.PlaneGeometry(5.26,3.91),sun,2.85,2,-3.18)
 const dust=surface(`
   float k=.5+.5*sin(clock*.75+P.x*13.+P.y*20.+P.z*2.8);
   gl_FragColor=vec4(1.,.85,.59,.69*k*gauss(length(UV-.5)*4.));`,
  {clock},{transparent:true,depthWrite:false,blending:T.AdditiveBlending})
 dust.onBeforeCompile=s=>{
   s.vertexShader='uniform float clock;'+s.vertexShader.replace('gl_Position=', 'P.y+=.055*sin(.49*clock+P.x*2.);P.x+=.062*sin(.61*clock+P.z*2.);gl_Position=')
 }
 for(let i=0;i<145;i++){
   const r=.003+.011*random()
   put(new T.PlaneGeometry(r,r),dust,.03+random()*4.81,.7+random()*2.96,-3.32+random()*3.62)
 }
}
