import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Materials and action groups are batched independently. The landscape and
// light falling across the floor are baked once, even on a mobile device.
type Act='primary'|'secondary'|'talk';
type Brush=CanvasRenderingContext2D;
const pi=Math.PI;
export function buildRetreat(scene:T.Scene,n:number,focus:(obj:T.Object3D,action:Act)=>void,own:<A extends {dispose:()=>void}>(v:A)=>A,data:{title:string;subtitle:string;lines:string[]}):void{
 const spa=n===2,salon=n===4,sea=n===10,archive=n===11;
 const gold=spa?0xb0bbad:0xc5955d,wood=spa?0x866d50:sea?0x906041:0x492919;
 const wall=spa?0x586660:salon?0x361d25:sea?0x72584a:0x35231a;
 const fabric=spa?0xb9cabe:salon?0x693039:sea?0xd7bd96:0x4b5743;
 const H=4.6;
 let seed=1703+n;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 const batches=new Map<string,{v:number[],normal:number[],color:number[],action?:Act,lit:boolean}>();
 let action:Act|undefined;
 function add(g:T.BufferGeometry,c:number,x:number,y:number,z:number,ry=0,rx=0,rz=0,lit=false){
  const key=(action||'room')+(lit?'glow':'matte');
  if(!batches.has(key))batches.set(key,{v:[],normal:[],color:[],action,lit});
  const b=batches.get(key)!,rgb=new T.Color(c);
  g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z);
  const p=g.getAttribute('position'),a=g.getAttribute('normal');
  for(let j=0;j<(g.index?.count??p.count);j++){
   const k=g.index?.getX(j)??j;
   b.v.push(p.getX(k),p.getY(k),p.getZ(k));b.normal.push(a.getX(k),a.getY(k),a.getZ(k));
   b.color.push(rgb.r,rgb.g,rgb.b)
  }
  g.dispose()
 }
 function box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,ry=0,r=0,lit=false){
  add(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z,ry,0,0,lit)
 }
 function drum(x:number,y:number,z:number,r:number,h:number,c:number,top=r,lit=false){
  add(new T.CylinderGeometry(top,r,h,36),c,x,y,z,0,0,0,lit)
 }
 function picture(w:number,h:number,paint:(c:Brush)=>void){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d')!);
  const map=own(new T.CanvasTexture(canvas));map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
 }
 function plane(map:T.Texture,x:number,y:number,z:number,w:number,h:number,flat=false,transparent=false){
  const mesh=new T.Mesh(own(new T.PlaneGeometry(w,h)),own(new T.MeshBasicMaterial({map,toneMapped:false,transparent,depthWrite:!transparent})));
  mesh.position.set(x,y,z);if(flat)mesh.rotation.x=-pi/2;scene.add(mesh);
  if(action)focus(mesh,action)
 }
 function wash(c:Brush,colors:string[]){
  const g=c.createLinearGradient(0,0,0,c.canvas.height);
  colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));c.fillStyle=g;c.fillRect(0,0,c.canvas.width,c.canvas.height)
 }
 function pool(c:Brush,x:number,y:number,w:number,h:number,color:string){
  c.save();c.translate(x,y);c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 const shadow=picture(96,96,c=>pool(c,48,48,48,48,'#030201e8'));
 const halo=picture(128,128,c=>pool(c,64,64,64,64,'#ffc57767'));
 function shade(x:number,z:number,w:number,d:number,y=.012){plane(shadow,x,y,z,w,d,true,true)}
 const outside=picture(1664,768,c=>{
  const city=salon||archive,W=1664;
  wash(c,city?['#080d22','#303958','#ae7362','#10182a']:sea?['#293450','#bd6e6b','#ffc080','#3a5559']:['#233d50','#87b1b5','#e0e4cd','#365d68']);
  const sun=spa?1050:sea?555:1220;
  pool(c,sun,337,340,240,city?'#ffd99d63':'#fff0bba8');
  c.fillStyle=city?'#ffefd8':'#fff0ca';c.beginPath();c.arc(sun,342,city?17:37,0,2*pi);c.fill();
  for(let i=0;i<145;i++)pool(c,rand()*W,rand()*402,rand()*218+20,rand()*7+1,'#fff6dc16');
  for(let j=0;j<4;j++){
   c.fillStyle=(spa?['#6d8c9699','#476b7688','#365b64ba','#244a55']:['#69526370','#58455596','#39384ca0','#252d3d'])[j];
   c.beginPath();c.moveTo(0,500);
   for(let x=0;x<=W;x+=2){
    const v=x*.003+j*8;
    const hill=Math.sin(v)+.52*Math.sin(3*v+.8)+.15*Math.cos(9*v)+.055*Math.sin(24*v);
    c.lineTo(x,427+j*27+(spa?85:37)*hill+rand()*4-(spa?68:0))
   }
   c.lineTo(W,600);c.lineTo(0,600);c.fill()
  }
  if(city){
   for(let j=0;j<2;j++)for(let x=0;x<W;){
    const w=13+rand()*45,y=351+rand()*120+40*j;
    c.fillStyle=j?'#141721':'#252538';c.fillRect(x,y,w,560-y);
    for(let a=4;a<w-3;a+=6)for(let b=y+6;b<545;b+=7)if(rand()<.4){
     c.fillStyle=rand()<.6?'#ebba7bcb':'#b1d0e584';c.fillRect(x+a,b,3,3)
    }
    x+=w+2
   }
  }
  const y=city?550:482;
  const water=c.createLinearGradient(0,y,0,768);
  water.addColorStop(0,spa?'#96abb0':sea?'#e7a782':'#464052');water.addColorStop(1,spa?'#1b4854':sea?'#163e4c':'#0c1421');
  c.fillStyle=water;c.fillRect(0,y,W,768-y);
  for(let i=0;i<5200;i++){
   const x=rand()*W,b=rand()*(768-y);
   c.fillStyle=Math.abs(x-sun)<rand()*100?'#fff5bda1':rand()<.52?'#fff6cd29':'#00081f22';
   c.fillRect(x,b+y,3+rand()*23,.3+rand()*1.5)
  }
 });
 plane(outside,0,H/2,-5,10,H);
 const floor=picture(1024,1024,c=>{
  wash(c,spa?['#728c8b','#2c4245','#172829']:sea?['#bb815b','#5b3829','#211716']:['#654030','#35231d','#130f10']);
  pool(c,510,219,380,420,spa?'#b2f3e64e':'#ffd58b48');
  for(let j=0;j<1024;j+=spa?128:44){
   c.fillStyle='#11090384';c.fillRect(j,0,1,1024);
   for(let h=spa?0:rand()*320;h<1024;h+=spa?128:320)c.fillRect(j,h,spa?128:44,1);
   for(let k=0;k<325;k++){c.fillStyle=rand()>.5?'#ffffe30a':'#0b080610';c.fillRect(j+rand()*(spa?128:44),rand()*1024,1,3+rand()*(spa?8:148))}
  }
  for(const i of [0,1])pool(c,1024*i,512,140,840,'#080401be')
 });
 plane(floor,0,0,0,10,10,true);
 box(0,H+.08,0,10,.16,10,wall);box(0,2.3,5.07,10,H,.14,wall);
 box(0,.19,-4.9,10,.38,.18,wood);box(0,4.34,-4.91,10,.5,.16,wood);
 for(const s of [-1,1]){
  box(s*5.06,2.3,0,.12,H,10,wall);
  box(s*4.96,.17,0,.13,.34,10,wood);
  for(let k=-4;k<=4;k++){
   box(s*4.91,2.3,k,.1,4.5,.064,wood);
   if(k%2===0)box(s*4.85,1.98,k,.04,1.63,.024,0xf5cf99,0,0,true)
  }
  for(const x of [1.79,3.54,4.88])box(s*x,2.3,-4.84,.085,H,.18,wood);
  box(s*4.86,4.38,0,.04,.04,10,0xffd69f,0,0,true)
 }
 for(let k=-5;k<=5;k++){
  if(!salon)box(0,4.48,k*.94,10,.17,.19,wood);
  if(archive||sea)box(k*.94,4.45,0,.12,.14,10,wood)
 }
 if(salon){
  const z=-1.94;
  drum(0,4.08,z,.019,1.15,gold);
  for(let i=0;i<2;i++){
   const r=.48+i*.31,h=3.46+i*.29;
   add(new T.TorusGeometry(r,.024,6,48),gold,0,h,z,0,pi/2);
   for(let j=0;j<26;j++){
    const a=j*pi/13;
    drum(r*Math.cos(a),h-.122,z+r*Math.sin(a),.018,.19+rand()*.14,0xffdc9d,.028,true)
   }
  }
 }
 function lamp(x:number,y:number,z:number,r:number){
  action='talk';
  const base=archive?1:0;drum(x,(y+base)/2,z,.022,y-base,gold);drum(x,base+.047,z,r*.76,.09,gold);
  drum(x,y,z,r,.47,0xffdfaa,r*.72,true);drum(x,y-.233,z,r+.01,.025,gold);
  const glow=new T.PointLight(spa?0xffe9bb:0xffb965,2.4,3.35,2);
  glow.position.set(x,y-.18,z+.07);scene.add(glow);
  action=undefined;plane(halo,x,y,z+.05,r*5,r*5,false,true);shade(x,z,1.1,.72)
 }
 function plant(x:number,z:number){
  shade(x,z,1.32,1.15);drum(x,.32,z,.24,.64,wood,.36);
  drum(x,.632,z,.365,.026,gold);
  for(let j=0;j<19;j++){
   const a=j*2.4,r=.12+rand()*.35,h=.44+rand()*.67;
   add(new T.SphereGeometry(1,9,6).scale(.11,h,.04),j%2?0x405a38:0x233e2e,x+r*Math.cos(a),.52+h,z-r*Math.sin(a),a,0,-r)
  }
 }
 function seat(x:number,z:number,angle:number){
  shade(x,z,2.5,1.86,salon?.052:.012);
  for(const s of [-1,1])for(const t of [-1,1]){
   const xx=x+s*.48*Math.cos(angle)+t*.41*Math.sin(angle),zz=z+t*.41*Math.cos(angle)-s*.48*Math.sin(angle);
   drum(xx,.15,zz,.04,.3,wood,.057);drum(xx,.058,zz,.045,.112,gold)
  }
  box(x,.34,z,1.27,.29,1.12,wood,angle,.07);
  box(x,.53,z,1.24,.27,1.09,fabric,angle,.12);
  box(x-.47*Math.sin(angle),.92,z-.47*Math.cos(angle),1.32,.94,.31,fabric,angle,.14);
  for(const side of [-1,1])box(x+side*.617*Math.cos(angle),.65,z-side*.617*Math.sin(angle),.2,.55,1.11,fabric,angle,.094)
 }
 // Each room has a different focal object and sightline.
 let px=0,py=1.85,pz=-2.84,pw=2.38;
 if(spa){
  py=2.06;pz=-3.34;pw=2.62;
  for(const s of [-1,1]){
   for(let j=0;j<10;j++)box(s*(3.07+j*.19),2.3,-4.52,.065,H,.26,wood,-s*.26);
   plant(s*2.26,-2.96);
   box(s*1.14,3.58,pz,.017,2.03,.015,gold)
  }
  // Suspended instrument in a curved brushed-steel frame.
  add(new T.TorusGeometry(1.75,.035,8,84),gold,0,2.06,pz-.11);
  lamp(-1.18,1.19,-1.32,.258);
  action='secondary';
  box(0,.038,-.34,1.32,.052,2.23,0x4e7975,0,.021);
  for(const x of [-.587,.587])box(x,.066,-.34,.008,.005,2.18,0xd6c7a6);
  for(let j=0;j<3;j++){
   const x=j===2?0:(j-.5)*.35,y=j===2?.508:.231;
   add(new T.CylinderGeometry(.16,.16,.78,26),j===2?0xc1cec1:0xeee4cb,x,y,-1.08,0,pi/2);
   // The inner roll of each towel catches a little less light.
   for(let k=1;k<6;k++)add(new T.TorusGeometry(.025*k,.0035,5,30),0xada791,x,y,-.688);
  }
  action=undefined;shade(0,-1.12,1.23,1.45,.07)
 }else if(salon){
  pz=-3.28;py=2.08;pw=2.45;
  box(0,2.3,-3.67,3.18,H,.62,0x3c2930);
  for(let i=-8;i<=8;i++)box(i*.18,2.33,-3.348,.09,4.51,.034,wood);
  box(0,1.096,-3.17,3.24,.116,.72,0x846650);
  box(0,.51,-3.28,2.82,.96,.34,0x120d0d);
  plane(picture(512,154,c=>{
   wash(c,['#100d0e','#361913','#ce6221']);
   for(let j=0;j<107;j++)pool(c,rand()*512,149,9+rand()*14,25+rand()*135,'#ffb75c6a')
  }),0,.51,-3.103,2.47,.72);
  for(const s of [-1,1]){
   seat(s*1.37,-.83,-s*.79);plant(s*3.27,-3.11);
   for(let j=0;j<13;j++)drum(s*(3.81+j*.092),2.26,-4.18+.13*Math.sin(j*2),.105,4.49,0x572939)
  }
  lamp(.95,1.53,-2.27,.286);
  drum(0,.02,-.42,2.15,.034,0x5d3631);drum(0,.039,-.42,1.95,.008,0x503234);
  shade(0,-.35,2.32,1.77,.05);action='secondary';
  drum(0,.31,-.35,.38,.55,wood,.23);drum(0,.62,-.35,.73,.105,wood);drum(0,.666,-.35,.731,.018,gold);
  for(const s of [-1,1]){
   const x=s*.37;
   drum(x,.698,-.22,.145,.033,0xe4d4ba);drum(x,.795,-.22,.079,.17,0xebdec4,.106);
   drum(x,.883,-.22,.093,.005,0x421f10);
   add(new T.TorusGeometry(.061,.014,7,17),0xe8d3b3,x+s*.11,.795,-.22)
  }
  add(new T.SphereGeometry(.181,22,14),0x63807a,0,.819,-.51);
  drum(0,.999,-.51,.079,.044,gold,.046);
  add(new T.TorusGeometry(.111,.018,7,21),gold,.15,.86,-.51);
  add(new T.CylinderGeometry(.04,.079,.193,13),0x63807a,-.168,.876,-.51,0,0,1.02);
  action=undefined
 }else if(sea){
  px=.49;py=1.76;pz=-3.43;pw=2.19;
  box(.49,2.24,-3.65,2.62,4.48,.3,0x583f33);
  for(const x of [-.724,1.704])box(x,2.25,-3.494,.021,4.5,.014,gold);
  // A nautical compass rose inlaid in the teak, above the travel journal.
  add(new T.TorusGeometry(.415,.012,6,48),gold,.49,3.245,-3.484);
  for(let i=0;i<32;i++){
   const a=i*pi/16,l=i%8===0?.66:i%4===0?.42:.062;
   add(new T.BoxGeometry(i%4?.009:.025,l,.014),gold,.49+(.37-l*.5)*Math.sin(a),3.245+(.37-l*.5)*Math.cos(a),-3.478,0,0,-a)
  }
  for(const s of [-1,1]){
   plant(s*3.86,-3.82);
   for(let k=0;k<7;k++)box(s*(2.58+k*.14),2.25,-3.94,.16,4.5,.21,0xe7cfb2,k%2?.57:-.57);
   box(s*3.45,.845,-4.12,3.02,.065,.09,gold)
  }
  seat(-1.16,-1.27,.43);lamp(-1.12,1.91,-2.89,.29);
  shade(.32,-.29,2.4,1.66);action='secondary';
  for(let k=0;k<2;k++){
   const x=.35+k*.051,y=.31+k*.466,z=-.32,w=1.36-k*.27;
   box(x,y,z,w,.445,.78,k?0x8a5033:0x513324,0,.067);
   for(const s of [-1,1]){
    box(x+w*.292*s,y,z,.068,.453,.79,0x36221a,0,.018);
    box(x+w*.291*s,y+.057,z+.4,.087,.113,.042,gold);
    box(x+s*.133,y-.037,z+.431,.028,.049,.07,gold)
   }
   box(x,y-.036,z+.471,.292,.046,.049,0xbe9059,0,.02)
  }
  action=undefined
 }else{
  py=1.84;pz=-2.36;pw=2.14;
  for(const s of [-1,1]){
   const x=s*2.89;
   box(x,2.24,-4.02,3.88,4.48,.6,wood);
   for(let i=0;i<=3;i++)box(s*(.96+i*1.28),2.25,-3.53,.092,4.5,.52,wood);
   for(let i=0;i<8;i++){
    const y=.22+i*.544;
    box(x,y,-3.52,3.88,.066,.51,wood);
    box(x,y-.035,-3.29,3.84,.01,.017,0xffc679,0,0,true);
    for(let k=0;k<3;k++)for(let j=0;j<10;j++){
     const a=s*(1.09+k*1.28+j*.113),h=.228+rand()*.236;
     box(a,y+h/2+.032,-3.53,.103,h,.267,[0x663831,0x4e5346,0x282634,0x886244,0x73453a][Math.floor(rand()*5)]);
     box(a,y+h*.82,-3.392,.086,.011,.009,gold)
    }
   }
   box(s*.88,2.26,-3.5,.055,H,.092,gold);
   box(s*.985,1.19,-2.41,.058,.75,.08,wood)
  }
  shade(0,-1.8,4.43,2.61);action='secondary';
  for(const s of [-1,1])for(const t of [-1,1])drum(s*1.41,.45,-1.77+t*.59,.083,.9,wood,.122);
  box(0,.921,-1.77,3.28,.151,1.49,wood,0,.042);
  box(0,1.002,-1.59,1.76,.018,.921,0x284138);
  for(const s of [-1,1]){
   add(new T.BoxGeometry(.52,.058,.65),0xf7deae,s*.264,1.065,-1.57,0,0,s*.094);
   for(let k=0;k<9;k++)add(new T.BoxGeometry(.323,.004,.009),0x89644a,s*.265,1.098,-1.81+k*.054,0,0,s*.094)
  }
  add(new T.CylinderGeometry(.018,.016,.43,12),gold,.65,1.034,-1.46,.35,pi/2);
  action=undefined;
  lamp(-1.22,1.53,-1.93,.274)
 }
 const ph=pw*.602;
 action='primary';
 box(px,py,pz,pw+.072,ph+.072,.071,gold);
 box(px,py,pz+.035,pw+.04,ph+.04,.025,0x211c19);
 const face=picture(1152,694,c=>{
  wash(c,spa?['#1a383b','#0c1c21']:salon?['#3a2228','#191217']:sea?['#332b2a','#201819']:['#31271c','#15100e']);
  pool(c,160,0,750,600,'#ffdda313');
  c.strokeStyle='#eec38170';c.lineWidth=2;c.strokeRect(21,21,1110,652);
  c.textAlign='center';c.textBaseline='middle';
  function line(text:string,y:number,size:number,font:string,color:string){
   c.fillStyle=color;
   do{c.font=size--+'px '+font}while(c.measureText(text).width>998&&size>22);
   c.fillText(text,576,y,1000)
  }
  line(data.title.toUpperCase(),108,37,'Manrope, sans-serif','#eccfa0');
  line(data.subtitle,220,69,'Georgia, serif','#fff4df');
  c.fillStyle='#d1a36b';c.fillRect(458,304,236,2);
  const rows=data.lines.slice(0,3);
  rows.forEach((v,i)=>line(v,458+(i-(rows.length-1)/2)*82,48,'Manrope, sans-serif','#f3ebdf'));
  c.beginPath();c.moveTo(545,598);c.lineTo(607,598);c.lineTo(589,581);c.stroke()
 });
 plane(face,px,py,pz+.052,pw,ph);
 for(const b of batches.values()){
  const g=own(new T.BufferGeometry());
  for(const [key,values] of [['position',b.v],['normal',b.normal],['color',b.color]] as const)g.setAttribute(key,new T.Float32BufferAttribute(values,3));
  const mat=own(b.lit?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
  const mesh=new T.Mesh(g,mat);scene.add(mesh);
  if(b.action)focus(mesh,b.action)
 }
}
