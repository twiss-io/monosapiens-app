import * as T from 'three'
import {surface} from './surfaces.js'
const {PI,sin,cos}=Math

function vase({mat,disc,ball,rod,random,put},x,y,z,scale,tint){
 const foliage=mat(0x627549,.67),bloom=mat(tint),clay=mat(0xd4bd9e,.3)
 disc(clay,.135*scale,.33*scale,x,y+.165*scale,z,.099*scale)
 for(let i=0;i<19;i++){
   const a=i*2.401,r=scale*(.13+random()*.25)
   const h=y+scale*(.55+random()*.3),u=x+r*sin(a),v=z+r*cos(a)
   rod(foliage,.005*scale,[x,y+.23*scale,z],[u,h,v])
   for(let j=0;j<3;j++){
     const m=a+2.09*j,b=.14*scale
     put(new T.SphereGeometry(b,9,6).scale(.21,.041,.621),foliage,u+.44*b*sin(m),h-.054*scale,v+.44*b*cos(m),m,-.47)
   }
   if(i%3===0)for(let j=0;j<9;j++){
     const m=j*2.399,r=.013*scale*Math.sqrt(j)
     ball(bloom,.021*scale,u+r*sin(m),h+.034*scale,v+r*cos(m),.019*scale,.027*scale)
   }
 }
}
function folds({mat,put},color,left,right,z,h){
 const fabric=mat(color,.9,0,{side:T.DoubleSide})
 const drape=new T.PlaneGeometry(right-left,h,144,12)
 const attr=drape.attributes.position
 for(let i=0;i<attr.count;i++){
   const x=attr.getX(i),y=attr.getY(i)
   attr.setZ(i,.078*cos(16*x+.063*y)+.026*cos(x*32+.087*y)+.035*sin(5*x+.22*y))
 }
 drape.computeVertexNormals()
 put(drape,fabric,(left+right)/2,h/2,z)
}

export function dining(k){
 const {box,put,disc,ball,ring,mat,hit,block,light,frame,gold,black,wood,paper,glow,glass}=k
 const velvet=mat(0x8d4639,.94,0,{side:T.DoubleSide}),cream=mat(0xf1ddc1,.33),nut=mat(0x422421),wine=mat(0x451a24,.21)
 box(wood,11.8,.2,12,0,4.68,0)
 for(const side of [-1,1]){
   box(nut,.22,4.64,11.7,5.22*side,2.32,0)
   for(let i=0;i<60;i++)box(wood,.12,4.45,.046,5.08*side,2.23,-5.5+i*.186)
   box(glow,.05,.019,11.4,5.01*side,4.22,0)
   for(const d of [-3.6,-1,1.6,4.2]){
     box(gold,.1,1.04,.07,5.03*side,2.1,d)
     ball(glow,.112,4.92*side,2.1,d,.335)
     k.wash(5.012*side,2.1,d,1.75,3.23,-side*PI/2)
   }
   folds(k,0x693627,side===-1?-5.19:3.84,side===-1?-3.84:5.19,-5.58,4.62)
   for(const d of [1.65,3.52])box(gold,.051,4.6,.075,d*side,2.3,-5.8)
 }
 box(wood,11.2,.81,.32,0,.4,-5.75)
 box(wood,10.4,.14,.42,0,.85,-5.74)
 const oval=(m,r,h,y)=>put(new T.CylinderGeometry(r,r,h,72).scale(1,1,.53),m,0,y,-.79)
 oval(mat(0x664538),3.6,.015,.009)
 k.contact(0,-.79,5.7,3.05,.019)
 oval(nut,1.18,.71,.389);oval(gold,1.21,.052,.078)
 for(let i=0;i<84;i++)disc(wood,.036,.66,1.166*sin(i*PI/42),.39,-.79+.63*cos(i*PI/42))
 oval(gold,2.21,.027,.731);oval(wood,2.23,.075,.78)
 box(mat(0xdfbf9f),4.24,.006,.45,0,.821,-.79)
 for(const x of [-1.54,-.77,0,.77,1.54])block(x,-.79,1.34)
 hit('archive',3.96,.15,1.85,0,.758,-.79)
 // Each place is a record. Leave the two front chairs slightly apart.
 for(let i=0;i<8;i++){
   const a=i*PI/4+PI/8,b=Math.atan2(.61*sin(a),cos(a))
   const u=2.48*sin(a),v=-.79+1.54*cos(a)
   block(u,v,.65)
   k.contact(u,v,1.47,1.37,.021)
   for(const x of [-1,1])for(const z of [-1,1])
     disc(gold,.021,.47,u+.235*(x*cos(b)+z*sin(b)),.24,v+.235*(z*cos(b)-x*sin(b)))
   disc(velvet,.367,.145,u,.49,v)
   put(new T.CylinderGeometry(.399,.356,.48,28,1,true,-1.79,3.58),velvet,u,.726,v,b)
   put(new T.TorusGeometry(.399,.013,8,42,3.58),gold,u,.966,v,b+.22,PI/2)
   const x=1.855*sin(a),z=-.79+.872*cos(a)
   disc(gold,.201,.008,x,.83,z);disc(cream,.175,.019,x,.847,z,.185)
   box(paper,.091,.027,.217,x,.869,z,b,.009)
   for(const d of [-1,1])box(gold,.019,.008,.23,x+d*.248*cos(b),.831,z-d*.248*sin(b),b)
   const tx=x-.3*sin(b)+.18*cos(b),tz=z-.3*cos(b)-.18*sin(b)
   disc(glass,.049,.014,tx,.832,tz);disc(glass,.006,.13,tx,.9,tz)
   ball(glass,.064,tx,1,tz,.093);ball(wine,.05,tx,.981,tz,.047)
 }
 for(const [i,x] of [-1.5,-.7,.7,1.5].entries())frame(x,1.051,-.583,0,.227,-.21)
 vase(k,0,.825,-.9,1.1,0xe4a485)
 // Layered amber glass pendant drops follow the long axis of the table.
 for(let i=0;i<42;i++){
   const x=1.94*sin(i*2.4)*Math.sqrt(i/42),z=-.79+.59*cos(i*2.4)*Math.sqrt(i/42)
   const y=2.15+.78*Math.abs(x)+.23*cos(i*4.83)
   disc(gold,.005,4.6-y,x,(4.6+y)/2,z)
   disc(gold,.04,.087,x,y,z)
   ball(glow,.029,x,y-.08,z,.109);ball(glass,.117,x,y-.09,z,.197)
 }
 for(const x of [-1.45,1.45])light(x,2.48,-.67,8.8,0xffbb72)
 light(0,3.9,2.61,9,0xffc48c)
 return {width:4.69,depth:5.14,entry:{x:.7,z:4.32,yaw:-.102,pitch:.005}}
}

export function studio(k){
 const {box,put,disc,ball,ring,mat,rod,hit,block,light,frame,gold,black,wood,glow,label}=k
 const red=mat(0x74222a,.85),felt=mat(0x272228,.92),foil=mat(0xa79789,.26,.84)
 box(black,12,1,12,0,5,0)
 box(black,12,5,.2,0,2.5,-5.86)
 for(const side of [-1,1]){
   box(felt,.2,4.7,12,5.08*side,2.35,0)
   for(let i=0;i<45;i++){
     const z=-5.57+i*.247
     box(i%6?felt:wood,.331,4.34,.19,4.88*side,2.17,z,side*(.18+.52*sin(i)))
     if(i%9===0)box(glow,.017,3.8,.02,4.648*side,2.22,z)
   }
   folds(k,0x741e25,side<0?-4.92:2.9,side<0?-2.9:4.92,-4.85,4.5)
   for(let i=0;i<4;i++){
     const u=side*(.69+i*.932)
     rod(black,.041,[u,4.22,-4.76],[u,4.22,5.46])
     for(const z of [-2.74,1.04]){
       disc(black,.178,.38,u,4.04,z,.144)
       disc(glow,.146,.021,u,3.845,z)
     }
   }
 }
 for(const z of [-3,0,3])rod(foil,.028,[-4.9,4.36,z],[4.9,4.36,z])
 const panel=mat(0x161419,.61)
 box(panel,6.7,4.7,.3,0,2.35,-5.51)
 k.wash(0,2.42,-5.355,6.42,3.1)
 const warm=new T.MeshBasicMaterial({color:new T.Color(2.73,.7,.32)})
 for(let i=-62;i<=62;i++){
   const h=.016+Math.exp(-i*i*.00098)*(.20+1.4*Math.abs(sin(.41*i+.62))+.63*cos(.15*i)**2)
   box(i%5===0?glow:warm,.017,h,.023,.046*i,2.4,-5.34)
 }
 label('On air',0,3.88,-5.308,0,1.59)
 hit('add',5.8,2.6,.12,0,2.44,-5.31)
 for(const [m,r,h,y] of [[red,2.91,.178,.088],[gold,2.921,.026,.145],[wood,2.919,.06,.203]])disc(m,r,h,0,y,-1.85)
 k.contact(0,-1.85,7.8,7.8)
 k.contact(.69,-1.75,1.08,.85,.236)
 k.contact(-.74,-2.28,1.32,1.18,.236)
 const mic=(x,z,h)=>{
   disc(black,.279,.037,x,.25,z)
   disc(foil,.016,h-.23,x,(h+.23)/2,z)
   const cx=x*.52
   rod(black,.034,[x,h-.08,z],[cx,h+.082,z])
   disc(black,.088,.16,cx,h+.155,z)
   ball(foil,.094,cx,h+.289,z,.133)
   for(let j=0;j<10;j++)ring(black,.09,.003,cx,h+.242+j*.011,z,PI/2)
   disc(gold,.087,.016,cx,h+.158,z)
   hit('add',.55,.86,.51,cx,h+.12,z)
   block(x,z,.46)
 }
 mic(.69,-1.75,1.43)
 disc(black,.058,.704,-.74,.594,-2.28);disc(black,.298,.042,-.74,.24,-2.28)
 disc(red,.364,.14,-.74,1.03,-2.28);block(-.74,-2.28,.61)
 ring(gold,.229,.019,-.74,.48,-2.28,PI/2)
 for(const side of [-1,1]){
   const x=side*3.22
   box(black,.79,2.45,.56,x,1.24,-2.51,0,.048)
   for(const [y,r] of [[.59,.31],[1.41,.274],[2.04,.138]]){
     put(new T.CylinderGeometry(r,r,.044,36),panel,x,y,-2.219,0,PI/2)
     ring(foil,r,.009,x,y,-2.17);ball(black,r*.37,x,y,-2.178)
   }
   block(x,-2.5,.77)
   k.contact(x,-2.51,1.86,1.41)
   k.contact(x,.16,3.13,1.62,.004,-side*.36)
   box(black,1.71,.13,.79,x,.97,.16,side*-.36,.027)
   for(const dx of [-.66,.66])box(black,.08,.97,.48,x+dx,.485,.16+side*dx*.36,side*-.36)
   for(const j of [-1,1])frame(x+j*.389,1.53,.112+side*j*.14,-side*.36,.49,-.171)
   block(x,.16,1.19)
   light(x,2.1,-3.73,11,0xff6638)
 }
 light(-1.84,3.2,-1.11,16,0xffc590);light(1.69,3.43,-.5,18,0xb4caff)
 light(0,3.9,2.27,8,0xffdeaf)
 return {width:4.2,depth:4.22,entry:{x:0,z:4.72,yaw:0,pitch:.036},
   floor:(x,z)=>.232*(1-T.MathUtils.smoothstep(Math.hypot(x,z+1.85),2.58,3.23))}
}

export function library(k){
 const {box,put,disc,ball,ring,mat,rod,hit,block,light,frame,gold,black,wood,glow,glass,paper,desk,random}=k
 const oak=mat(0xb88f5d),stone=mat(0xd4c6af),felt=mat(0x294541),bindings=[0x4e261e,0x213635,0x76513c,0x6d543e,0xceba97,0xdcd2bc,0x303438].map(c=>mat(c))
 // A single analytical strip source per shelf, with a dark contact edge
 // at the base of each spine. All bindings share the same shader program.
 for(const m of bindings)m.onBeforeCompile=s=>{
   s.vertexShader='varying float shelfY;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nshelfY=position.y;')
   s.fragmentShader='varying float shelfY;\n'+s.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     float lift=mod(shelfY-.245,.514);
     diffuseColor.rgb*=.6+.4*smoothstep(.0,.08,lift);
     totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.32)*(.05+.92*exp(-7.*abs(.435-lift)));
   `)
 }
 box(stone,11,.36,12,0,5.58,0)
 for(let i=-12;i<=12;i++){
   box(oak,.133,.29,11.8,i*.433,5.3,0)
   if(i%5===0)box(glow,.022,.018,11.8,i*.433,5.14,0)
 }
 for(let i=0;i<9;i++)box(black,.06,5.37,.108,-5.37+.95*i,2.66,-5.62)
 for(let i=0;i<10;i++)box(black,.1,5.44,.071,-5.26,2.66,-5.63+i*1.25)
 for(const y of [.34,3.87])box(black,9,.048,.12,-1.52,y,-5.61)
 box(stone,3.37,5.35,.32,3.86,2.66,-5.6)
 box(wood,.28,5.39,11.6,5.34,2.67,0)
 // Two-storey oak stacks and a suspended bronze rail.
 for(let bay=0;bay<7;bay++){
   const z=-4.54+1.49*bay
   box(oak,.65,5.33,.085,4.95,2.665,z-.744)
   for(let row=0;row<10;row++){
     const y=.21+row*.514
     box(oak,.67,.07,1.5,4.95,y,z)
     box(glow,.045,.014,1.32,4.71,y-.045,z)
     for(let j=0;j<15;j++){
       const h=.29+random()*.149
       const p=z-.61+j*.087
       const x=4.944+random()*.032
       box(bindings[Math.floor(random()*bindings.length)],.38,h,.081,x,y+.035+h/2,p)
       if(j%3)box(gold,.009,.023,.071,x-.19,y+.094,p)
     }
   }
 }
 box(wood,1.11,.135,11.35,4.20,2.826,0)
 box(gold,.082,.053,11.31,3.66,2.812,0)
 box(glass,.04,.86,11.28,3.73,3.29,0)
 box(gold,.052,.053,11.26,3.73,3.75,0)
 for(let z=-5.33;z<5.6;z+=1.38)box(gold,.045,.94,.048,3.73,3.31,z)
 // Armillary over a travertine plinth, also the link into the goal archive.
 const x=-2.93,z=-2.76
 disc(stone,.57,1.01,x,.505,z,.52);disc(gold,.52,.052,x,1.035,z)
 for(let i=0;i<7;i++)ring(gold,.883-i*.048,.014,x,1.962,z,PI*i/7,PI*i/4)
 ball(felt,.398,x,1.962,z)
 rod(gold,.019,[x-.58,1.127,z],[x+.58,2.8,z])
 hit('archive',1.44,2.74,1.27,x,1.37,z)
 block(x,z,1.09)
 k.contact(x,z,2.42,2.42)
 k.contact(.32,-.93,3.69,2.28,.004,-.185)
 k.contact(4.91,0,2.6,17)
 desk(.32,-.93,-.185)
 box(felt,.87,.91,.16,.32,.67,-1.64,0,.07);block(.32,-1.61,.74)
 for(let i=0;i<4;i++){
   const x=2.66+i*.633
   box(wood,.61,1.19,.19,x,1.71,-5.32)
   frame(x,1.71,-5.217,0,.363)
 }
 light(3.08,2.21,-3.91,8);light(-1,3.64,1.35,12)
 return {width:4.16,depth:4.94,entry:{x:-.8,z:3.63,yaw:.169,pitch:.09}}
}

export function terrace(k){
 const {scene,box,put,disc,mat,rod,ball,hit,block,light,frame,gold,black,wood,glow,glass,paper,random}=k
 const teak=mat(0xd29d69,.41),canvas=mat(0xf5e9ce,.84,0,{side:T.DoubleSide,emissive:0xffdbad,emissiveIntensity:.14}),coral=mat(0xdf774c)
 for(let i=0;i<49;i++)box(i%8?teak:wood,10.88,.056,.221,0,-.002,-5.4+i*.229)
 for(const side of [-1,1]){
   box(glass,.029,1.06,11.4,side*5.34,.568,0)
   box(wood,.096,.07,11.4,side*5.34,1.112,0)
   for(let i=0;i<=6;i++)box(gold,.04,1.13,.04,side*5.34,.562,-5.55+1.84*i)
 }
 box(glass,10.78,1.08,.024,0,.562,-5.47)
 box(wood,10.78,.06,.08,0,1.12,-5.47)
 // Sailcloth under tension, with alternating high and low corners.
 const sail=new T.PlaneGeometry(1,1,28,24),pos=sail.attributes.position
 for(let i=0;i<pos.count;i++){
   const x=pos.getX(i)*2,z=pos.getY(i)*2
   pos.setXYZ(i,4.8*x,3.47+.69*x*z+.371*(x*x+z*z),-.12+4.99*z)
 }
 sail.computeVertexNormals();put(sail,canvas,0,0,0)
 for(const x of [-1,1])for(const z of [-1,1])disc(wood,.069,4.33+.69*x*z,x*4.8,2.165+.345*x*z,-.12+z*4.99)
 for(let j=0;j<20;j++){
   const p=n=>[-4.8+.48*n,3.5-.776*sin(n*PI/20),-3.81]
   rod(black,.009,p(j),p(j+1))
   const [x,y,z]=p(j)
   disc(black,.025,.11,x,y-.04,z);ball(glow,.049,x,y-.126,z,.07)
 }
 // Retractable outdoor cinema screen displaying a dusk title card.
 const art=document.createElement('canvas');art.width=768;art.height=432
 const c=art.getContext('2d'),sky=c.createLinearGradient(0,0,0,432)
 sky.addColorStop(0,'#275565');sky.addColorStop(.61,'#ea8b53');sky.addColorStop(1,'#154c5e')
 c.fillStyle=sky;c.fillRect(0,0,768,432)
 c.fillStyle='#ffdaa1';c.beginPath();c.arc(526,220,72,0,2*PI);c.fill()
 for(let i=0;i<650;i++){
   c.fillStyle=random()<.42?'#14596644':'#ffeda133';c.fillRect(random()*768,271+random()*162,random()*73,2)
 }
 c.fillStyle='#fff1d5';c.font='italic 58px Georgia';c.fillText('Movie night',47,211)
 const map=new T.CanvasTexture(art);map.colorSpace=T.SRGBColorSpace
 const film=new T.MeshBasicMaterial({map})
 const a=-.64,x=3.56,z=-1.98
 box(black,3.2,1.84,.081,x,1.93,z,a)
 put(new T.PlaneGeometry(3.045,1.718),film,x+.05*sin(a),1.93,z+.05*cos(a),a)
 for(const d of [-1,1]){
   const tx=x+d*1.36*cos(a),tz=z-d*1.36*sin(a)
   disc(black,.027,1.26,tx,.63,tz)
   block(tx,tz,.47)
 }
 hit('film',3.19,1.83,.1,x,1.93,z,a);block(x,z,1.071)
 k.contact(x,z,4.42,1.32,.029,a)
 for(const side of [-1,1]){
   const x=4.075*side
   disc(coral,.312,.668,x,.343,1.39,.44)
   vase(k,x,.655,1.39,1.48,0xff995a)
   block(x,1.39,.75)
   k.contact(x,1.39,1.62,1.62,.029)
 }
 box(wood,.74,.96,3.23,-4.81,.52,-1.01)
 k.contact(-4.81,-1.01,1.74,5.22,.029)
 for(let i=0;i<4;i++)frame(-4.38,1.35,-2.02+.687*i,PI/2,.375,-.264)
 hit('dining',.8,.922,3.22,-4.81,.522,-1.01)
 light(-3,3,1.45,6);light(3.11,3.34,-2.7,6)
 return {width:4.03,depth:4.91,entry:{x:.23,z:4.16,yaw:-.083,pitch:-.039}}
}

export function pavilion(k){
 const {box,put,disc,mat,rod,ball,ring,hit,block,light,frame,gold,stone,wood,glow,paper,random}=k
 // Dappled sunlight from the garden passes between the pavilion rafters.
 const limestone=surface(`
   vec2 p=P.xz;
   vec2 leaf=p*1.55+vec2(.086*sin(clock*.37+p.y),.054*cos(clock*.51+p.x));
   float light=smoothstep(.32,.69,fb(leaf)+.07*sin(4.8*p.y-1.7*p.x));
   float seam=min(min(UV.x,1.-UV.x),min(UV.y,1.-UV.y));
   float dapple=light*gauss((p.x-.53*p.y+.85)*.52);
   vec3 c=vec3(.225,.193,.159)*(.92+.19*N(p*189.)+.14*N(p*3.));
   c+=vec3(.39,.264,.127)*dapple+warm*.041*fres(V.y);
   c*=.56+.44*smoothstep(.0,.008,seam);
   gl_FragColor=vec4(c,1.);`,{},{side:T.FrontSide})
 const rattan=mat(0xbd8757),peach=mat(0xc66745),sage=mat(0x819266)
 for(let i=0;i<11;i++)for(let j=0;j<11;j++)box(limestone,.996,.06,.996,i-5,0,j-5)
 for(const s of [-1,1]){
   for(let j=0;j<5;j++){
     const z=-5.25+2.64*j
     box(wood,.24,3.46,.26,4.75*s,1.76,z)
     box(stone,.41,.56,.43,4.75*s,.31,z)
     rod(wood,.086,[0,5.52,z],[s*5.29,3.09,z])
     rod(wood,.069,[s*4.75,2.42,z],[s*3.04,4.108,z])
   }
   for(let i=0;i<22;i++)box(rattan,.157,.12,11.54,s*(i+.6)*.252,5.55-.116*(i+.6),0)
   box(wood,.33,.29,11.23,s*4.75,3.28,0)
   for(const j of [-3.62,-.92,1.72]){
     box(stone,.91,.354,2.41,4.056*s,.206,j)
     k.contact(4.056*s,j,2.35,4.1,.034)
     for(let i=0;i<5;i++){
       const x=s*(3.862+.32*random()),z=j-.92+.464*i
       for(let i=0;i<18;i++){
         const a=i*2.399
         put(new T.SphereGeometry(.31,9,6).scale(.188,.05,1.13),sage,x+.18*sin(a),.502,z+.18*cos(a),a,-random()*.84)
       }
       for(let t=0;t<8;t++){
         const u=x+.26*(random()-.5),v=z+.39*(random()-.5),y=.614+random()*.34
         rod(sage,.004,[x,.414,z],[u,y,v])
         for(let j=0;j<6;j++){
           const a=j*PI/3
           put(new T.SphereGeometry(.031,7,5).scale(.64,.33,1),t%4?paper:peach,u+.025*sin(a),y,v+.025*cos(a),a,-.44)
         }
         ball(gold,.014,u,y,v)
       }
     }
   }
 }
 box(wood,.25,.3,11.63,0,5.52,0)
 // Family photographs hang from a free-standing brass picture rail.
 for(const d of [-1,1])disc(gold,.029,2.82,-2.18+d*1.32,1.43,-3.1)
 box(wood,2.91,.14,.096,-2.18,2.79,-3.1)
 for(let i=0;i<4;i++){
   const x=-3.11+i*.62,y=1.75+.162*sin(i*2)
   disc(gold,.006,2.8-y,x,(2.8+y)/2,-3.1)
   frame(x,y,-3.04,.07,.371)
 }
 box(wood,2.868,.17,1.02,-2.18,.803,-3.02,0,.026)
 k.contact(-2.18,-3.02,4.9,2.31,.034)
 for(const x of [-3.31,-1.05])box(wood,.13,.78,.853,x,.413,-3.02)
 hit('archive',2.88,.22,1.03,-2.18,.82,-3.02)
 for(const x of [-3,-2.18,-1.35])block(x,-3,.82)
 for(const [x,z] of [[1.64,-1.53],[-1.43,.166]]){
   k.contact(x,z,3.54,1.79,.034)
   for(const d of [-1,1])box(wood,.128,.45,.63,x+d*.8,.253,z)
   box(wood,2.13,.136,.76,x,.45,z,0,.031)
   box(paper,2.03,.093,.704,x,.558,z,0,.043)
   for(const d of [-1,0,1])block(x+d*.68,z,.769)
 }
 disc(wood,.381,.67,.306,.362,.18,.207)
 k.contact(.306,.18,1.72,1.72,.034)
 disc(wood,.622,.076,.306,.736,.18)
 vase(k,.206,.777,.097,.852,0xf38a5a)
 box(paper,.246,.024,.165,.49,.784,.457,.17)
 hit('add',1.25,.974,1.26,.306,.557,.18);block(.306,.18,.94)
 for(const [x,y,z] of [[-.3,3.5,-2.12],[.414,3.164,-.792],[.366,4.014,-3.24]]){
   disc(gold,.009,5.54-y,x,(5.54+y)/2,z)
   ball(glow,.242,x,y,z,.361)
   for(let i=-7;i<=7;i++)ring(rattan,.249*Math.sqrt(1-i*i/64),.007,x,y+i*.044,z,PI/2)
 }
 light(-1.5,3.32,-2.35,7)
 return {width:3.09,depth:4.97,entry:{x:.83,z:3.72,yaw:-.173,pitch:.038}}
}
