// Render the original pillar etchings once. No runtime drawing, network, or artwork dependencies.
// node planning/day/engrave.mjs
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {mkdirSync,writeFileSync} from 'node:fs';
const out=new URL('./signatures/',import.meta.url);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const page=await browser.newPage();
for(const index of process.argv.length>2?process.argv.slice(2).map(Number):Array.from({length:12},(_,n)=>n)){
const data=await page.evaluate(function draw(n){
 const c=document.createElement('canvas');
 const W=600,H=280,S=2;
 c.width=W*S;c.height=H*S;
 const g=c.getContext('2d',{alpha:false,willReadFrequently:true});
 g.scale(S,S);
 let seed=83+n;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const {sin,cos,PI,sqrt,abs,pow,exp,atan2}=Math,TAU=PI*2;
 const clamp=x=>Math.max(0,Math.min(1,x));
 const seq=(m,f)=>Array.from({length:m},(_,i)=>f(i/Math.max(1,m-1),i));
 const ink=(v,a=1)=>'rgba('+(v*1.025|0)+','+(v*1.008|0)+','+(v*.992+4|0)+','+clamp(a)+')';
 const warm=(a=1)=>'rgba(255,216,163,'+clamp(a)+')';
 function stops(z,items){
  items.forEach((x,i)=>Array.isArray(x)?z.addColorStop(x[0],x[1]):z.addColorStop(i/(items.length-1),typeof x==='number'?ink(x):x));return z
 }
 const grad=(x,y,x1,y1,...items)=>stops(g.createLinearGradient(x,y,x1,y1),items);
 const ellipse=(x,y,rx,ry,color,line=0,angle=0)=>{
  g.beginPath();g.ellipse(x,y,rx,ry,angle,0,TAU);
  if(line){g.lineWidth=line;g.strokeStyle=color;g.stroke()}else {g.fillStyle=color;g.fill()}
 };
 const dot=(x,y,r,color)=>ellipse(x,y,r,r,color);
 function path(p,color,w=1,fill=false){
  g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  if(fill){g.closePath();g.fillStyle=color;g.fill()}else{g.lineWidth=w;g.strokeStyle=color;g.stroke()}
 }
 const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
 const stroke=(x,y,u,v,color,w=.5)=>path([[x,y],[u,v]],color,w);
 function glow(x,y,a,b,color){
  g.save();g.translate(x,y);g.scale(a,b);
  g.globalCompositeOperation='lighter';
  const l=g.createRadialGradient(0,0,0,0,0,1);l.addColorStop(0,color);l.addColorStop(1,'rgba(0,0,0,0)');
  rect(-1,-1,2,2,l);g.restore()
 }
 function star(x,y,r=8){
  glow(x,y,1.6*r,1.6*r,warm(.14));glow(x,y,r*.25,r*.25,warm(.7));dot(x,y,r*.053,'#fff');
  path([[x-r,y],[x-.45,y-.4],[x,y-r*.85],[x+.45,y-.4],[x+r,y],[x+.4,y+.45],[x,y+r*.85],[x-.45,y+.4]],ink(255,.81),0,true)
 }
 const sheen=(x,y,u,v)=>grad(x,y,u,v,22,180,68,51,199,254,122,30,45,155,30);
 function orb(x,y,r){
  dot(x,y,r,stops(g.createRadialGradient(x-r*.38,y-r*.62,0,x,y,r),[255,210,110,59,21,28,64,167]));
  glow(x-r*.4,y-r*.69,r*.45,r*.14,ink(255,.55))
 }
 rect(0,0,W,H,'#08090b');
 glow(308,144,304,206,ink(21));glow(202,55,243,200,ink(9));
 seq(460,()=>{const x=rand()*W,y=rand()*H;dot(x,y,rand()**5*.85+.22,ink(242,rand()*.43))});
 g.lineCap='round';g.lineJoin='round';
 function horizon(){
  glow(300,144,227,173,warm(.12));glow(300,139,106,116,warm(.32));
  for(let r=61;r<=140;r+=24)ellipse(300,144,r,r,ink(240,.32),.48);
  for(let i=0;i<181;i++){
   const t=i*PI/180,d=i%10===0?129:i%5===0?107:89;
   stroke(300+cos(t)*46,144-sin(t)*46,300+cos(t)*d,144-sin(t)*d,ink(255,.17),.42)
  }
  dot(300,144,50,grad(294,93,300,166,'#fffdf3','#fff1d5','#ba9568'));
  for(let i=0;i<3;i++)star(300,35+24*i,3+i);
  for(let k=0;k<6;k++){
   const ridge=seq(651,(u,i)=>{
    const x=u*600,d=abs(x-300);
    return [x,152+6*k-Math.pow(d/304,1.08)*(69+9*sin(k*9))+(12*sin(x*.031+k*8)+7*sin(x*.079+k*4)+4*cos(x*.156-k*33)+3*sin(x*.26+2*k)+rand()*3)*(.55+d/400)]
   });
   const v=108-k*18;
   path([...ridge,[600,240],[0,240]],grad(0,92+8*k,0,195,v*.5,v,12),0,true);
   path(ridge,ink(241,.36),.45);
   for(const [x,y] of ridge)stroke(x,y,x+Math.sign(300-x)*23,y+18,ink(213,rand()*.065),.5);
  }
  const water=194;
  rect(0,water,600,100,grad(0,water,0,280,49,24,11));
  for(let i=0;i<1400;i++){
   const y=water+rand()**1.5*86,x=i%2?300+(rand()-.5)*(36+(y-water)*1.7):rand()*600;
   stroke(x,y,x+rand()*20,y,warm(.5*rand()*(1-(y-water)/90)*(.15+exp(-(((x-300)/38)**2)))),rand()*1+.15)
  }
  glow(300,196,173,4,warm(.25));glow(300,191,79,40,warm(.12));
 }
 function identity(){
  // A single arch print. Streamlines converge on the core with an oblique whorl.
  g.save();g.translate(300,142);g.rotate(.32);
  const illuminate=(x,y)=>60+185*exp(-(((y+.52*x+47)/44)**2))+132*exp(-(((y-.11*x-58)/32)**2));
  for(let i=0;i<36000;i++){
   const t=i/255,r=2+.629*t;
   const x=r*cos(t)*(1-.19*sin(t)),y=r*1.28*sin(t)-15*exp(-(((x-10)/24)**2))+.07*x;
   const d=Math.max(0,1-(x/99)**2-(y/120)**2);
   if(d>0)dot(x,y,(.72+.25*sqrt(d))*Math.min(1,d*9),ink(illuminate(x,y),.84));
  }
  g.restore();
  for(const r of [109,126,128])ellipse(300,142,r,r,ink(212,.24),.46);
  seq(120,(u,i)=>{const a=TAU*i/120;stroke(300+cos(a)*116,142+sin(a)*116,300+cos(a)*(i%10?119:124),142+sin(a)*(i%10?119:124),ink(220,.4),.7)});
  glow(282,95,92,47,warm(.08));star(207,86,10);star(400,214,6)
 }
 function health(){
  const curve=(x,t)=>[x,140-0.115*(x-300)+sin(x*.022+t)*56,cos(x*.022+t)];
  const light=(z,x)=>(.55+.45*z)*(.62+.38*cos(x*.052));
  for(const z of [-1,1]){
   for(let i=0;i<1200;i++){
    const x=rand()*600,[,y]=curve(x,z===1?PI:0);
    dot(x,y+(rand()-.5)*59,.22+rand()*.64,ink(247,.25*rand()))
   }
  }
  const bits=[];
  for(let x=-10;x<610;x+=9){
   const [a,b,z]=curve(x,0),[c,d]=curve(x,PI);
   bits.push({z:0,run:()=>{
    const highlight=grad(a,b,c,d+.01,80,215,73,46,180);
    stroke(a,b,c,d,highlight,2.7);stroke(a-.86,b,c-.86,d,ink(226,.74),.55);
    for(let j=0;j<8;j++)dot(x,b+(d-b)*(j+.5)/8,1.1,ink(240,.68))
   }})
  }
  for(let x=-1;x<602;x+=2.5)for(const t of [0,PI]){
   const [a,b,z]=curve(x,t);
   bits.push({z,run:()=>{
    const rr=5+z*1.85;
    g.globalAlpha=.76+z*.2;
    orb(a,b,rr);
    g.globalAlpha=1;
    for(const q of [-1,1]){
     dot(a,b+rr*1.9*q,1.05,ink(182+66*z));
     dot(a,b+rr*2.55*q,.53,ink(160+74*z))
    }
   }})
  }
  bits.sort((a,b)=>a.z-b.z).forEach(b=>b.run());
  for(let x=0;x<600;x+=1.25){
   const y=curve(x,0)[1];
   if(curve(x,0)[2]>.1)dot(x,y-3,1.28,warm(.8))
  }
  star(271,121,9)
 }
 function clock(){
  const cx=300,cy=143;
  g.save();g.translate(cx,cy);
  for(let x of [-144,144]){
   const r=52;
   ellipse(x,0,r,r,ink(173,.18),.5);
   ellipse(x,0,r-15,r-15,ink(174,.23),.45);
   for(let i=0;i<36;i++){
    const a=TAU*i/36;
    stroke(x+34*cos(a),34*sin(a),x+49*cos(a),49*sin(a),ink(218,.19),i%3?1:3)
   }
  }
  dot(0,0,126,sheen(-119,-60,112,48));
  dot(0,0,123,'#101115');dot(0,0,120,sheen(105,-55,-96,74));dot(0,0,117,grad(-60,-100,28,80,50,15,10,23));
  for(const r of [116,112,108,87,82,77,49,47,44])ellipse(0,0,r,r,ink(210,.5),r===82?1:.45);
  for(let i=0;i<240;i++){
   g.rotate(PI/120);
   const h=i%20===0?18:i%4===0?8:3;
   stroke(0,-108,0,-108+h,ink(233,h===3?.34:.92),h===18?2.3:.82);
   stroke(0,-76,0,-50,ink(200,.19),.55);
   if(i%20===0)dot(0,-85,1.65,warm(.95))
  }
  for(const [x,y,r] of [[32,27,16],[-13,10,23],[29,-29,20],[-28,-31,13]]){
   ellipse(x,y,r,r,sheen(x-r,y-r,x+r,y+r),2.8);ellipse(x,y,r*.37,r*.37,ink(80),3.3);
   for(let i=0;i<18;i++){const a=i*TAU/18;stroke(x+(r-2)*cos(a),y+(r-2)*sin(a),x+(r+3)*cos(a),y+(r+3)*sin(a),ink(152),1.5)}
  }
  g.restore();star(207,62,8)
 }

 function people(){
  // Draw crossing segments by depth so both rings physically interlock.
  const bands=[];
  for(const side of [-1,1]){
   const x0=300+side*60;
   const project=(t,r)=>[x0+r*cos(t),138+r*.91*sin(t)+side*12,side*r*sin(t)*.4];
   for(let i=0;i<1040;i++){
    const a=TAU*i/1040;
    const [x,y,z]=project(a,92);
    bands.push({z,run(){
     const [u,v]=project(a,77),[w,h]=project(a,109);
     const col=ink(124+98*cos(a*3-.4));
     const color=grad(u,v,w,h,10,32,177,col,58,22,145,240,col,64,39,18,118,25);
     stroke(u,v,w,h,color,1.36);
     if(i%5===0)stroke(u,v,w,h,ink(255,.45),.51);
    }})
   }
   for(let i=0;i<6;i++)ellipse(x0,138+side*12,116+3*i,106+i*3,ink(210,.24),.47)
  }
  bands.sort((a,b)=>a.z-b.z).forEach(b=>b.run());
  glow(273,57,100,35,warm(.08));star(206,39,8);star(426,218,9)
 }
 function book(){
  glow(300,171,145,97,warm(.11));
  for(const side of [-1,1]){
   g.save();g.translate(300,0);g.scale(side,1);
   for(let j=0;j<58;j++){
    const f=j/57;
    const edge=seq(61,t=>{
     const x=184*t*(1-f**6*.54),y=215-25*f-50*(t**.59)-80*f**4*t+16*t*t-44*sin(PI*t)*(.3+f*.66);
     return [x,y]
    });
    const back=edge.slice().reverse().map(([x,y])=>[x-28,y-29]);
    path([...edge,...back],grad(0,200,164,40,42,85+150*f,23,74+122*f,60),0,true);
    path(edge,grad(0,200,184,75,65,237,78,229,113),.95);
    path([edge.at(-1),back[0]],ink(250,.62),.6);
    if(j===0)path(edge,ink(180),3);
   }
   for(let i=0;i<125;i++){
    const a=rand(),b=rand(),x=19+128*a,y=35+91*b-28*sin(a*3);
    dot(x,y,.28+.76*rand(),warm(.5*b+.23))
   }
   for(let j=0;j<4;j++){
    const q=j/3;
    const page=seq(43,t=>[t*(95-q*59),190-(126-q*30)*t-22*sin(t*PI)]);
    path([...page,...page.slice().reverse().map(([x,y])=>[x+14*side,y-16])],grad(2,178,32,44,35,143,220,80),0,true);
    path(page,ink(243,.9),.83)
   }
   g.restore()
  }
  glow(296,145,31,68,warm(.31));glow(300,223,201,14,ink(225,.12));
 }
 function career(){
  const cx=335;
  glow(cx,95,135,148,warm(.16));
  for(let i=0;i<4;i++){
   const w=44+i*36,h=13+i*6;
   stroke(cx-w,h,cx-w,246,ink(202,.29));stroke(cx+w,h,cx+w,246,ink(202,.29));
   stroke(cx-w,h,cx+w,h,ink(206,.36))
  }
  rect(cx-29,30,58,90,grad(cx,30,cx,113,'#968372','#fff9e1','#ffe9bb'));
  path([[cx-29,30],[cx+20,38],[cx+20,104],[cx-29,107]],grad(cx-30,30,cx+22,80,20,69,20,9),0,true);
  stroke(cx+20,38,cx+20,103,ink(250),.9);
  for(let j=0;j<16;j++){
   const x=cx+9-Math.pow(j,1.65)*1.89,y=101+j*6.65+j*j*.27,w=84+j*6;
   const left=x-w*.58;
   const dx=13+j*1.7;
   path([[left,y],[left+w,y],[left+w-dx,y+5],[left-dx,y+5]],grad(left-dx,y,left+w,y,42,189,233,132),0,true);
   path([[left-dx,y+5],[left+w-dx,y+5],[left+w-dx,y+70],[left-dx,y+70]],grad(left,y,left,y+22,57,31,15,9),0,true);
   path([[left+w,y],[left+w-dx,y+5],[left+w-dx,280],[left+w,280]],grad(left+w-dx,0,left+w,0,14,47,19),0,true);
   stroke(left-dx,y+5,left+w-dx,y+5,ink(228,.93),.88);
   stroke(left+w,y,left+w-dx,y+5,ink(223,.9),.68);
  }
  glow(cx+21,99,69,85,warm(.27));glow(cx,100,160,4,warm(.36));star(cx+21,100,11);
 }
 function brand(){
  // A fluted, four-point platinum star with a cut crystal centre.
  g.save();g.translate(300,138);g.rotate(-.12);
  for(let j=0;j<3;j++)ellipse(0,0,91+j*13,91+j*13,ink(185,.2),.51);
  for(let j=0;j<360;j++){
   const t=j*PI/180,u=cos(t),v=sin(t),r=(68+rand()**3*138);
   stroke(u*61,v*61,u*r,v*r,ink(206,rand()*.26),rand()*.75)
  }
  for(let i=0;i<8;i++){
   const a=(i-2)*PI/4,r=i%2===0?130:77;
   for(const d of [-1,1]){
    const b=a+d*PI/4,m=i%2===0?77:130;
    for(let k=0;k<28;k++){
     const t=k/28;
     const x=r*cos(a)*(1-t),y=r*sin(a)*(1-t);
     const u=m*cos(b)*t,v=m*sin(b)*t;
     const l=117+85*sin(a*5+t*6)+48*d*cos(a*4);
     stroke(x,y,u,v,ink(l,.65),1.78);
     stroke(x+.4,y+.4,u+.4,v+.4,ink(238,.42),.32)
    }
   }
   path([[0,0],[cos(a-.65)*26,sin(a-.65)*26],[r*cos(a),r*sin(a)]],grad(0,0,r*cos(a),r*sin(a),199,58,99,234),0,true);
   path([[0,0],[cos(a+.65)*26,sin(a+.65)*26],[r*cos(a),r*sin(a)]],grad(0,0,r*cos(a),r*sin(a),17,52,209,245),0,true)
  }
  g.restore();star(300,138,49);glow(300,138,221,1.7,warm(.37));glow(300,138,52,45,warm(.46))
 }

 function work(){
  // Orthographic technical drawing, seam-lit brushed alloy plates.
  const p=(a,b,c)=>[300+(a-b)*.84,142+(a+b)*.38-c];
  for(let i=-280;i<=280;i+=28){
   for(let j=0;j<2;j++)path(j?[p(-280,i,0),p(280,i,0)]:[p(i,-280,0),p(i,280,0)],ink(216,.13),.44)
  }
  for(const a of [-69,69])for(const b of [-69,69])path([p(a,b,-157),p(a,b,157)],ink(244,.35),.58);
  for(let h=-75;h<=75;h+=25){
   const s=69,top=h+13,f=h===0;
   const q=[[s,s],[s,-s],[-s,-s],[-s,s],[s,s]].map(([a,b])=>p(a,b,top));
   path(q,grad(188,136-h,391,102-h,35,73,175,84,46),0,true);
   for(let j=0;j<9;j++){
    const w=63-j*6;
    path([[w,w],[w,-w],[-w,-w],[-w,w],[w,w]].map(([a,b])=>p(a,b,top)),ink(224,.39),.42)
   }
   for(const side of [-1,1]){
    const a=t=>side===1?p(t,s,h):p(s,t,h);
    const [x,y]=a(-s),[u,v]=a(s);
    path([[x,y],[u,v],[u,v-13],[x,y-13]],side===1?grad(x,y,u,v,39,70,167,87,119):grad(x,y,u,v,86,41,26,59),0,true);
    for(let j=-68;j<s;j+=2){
     const [tx,ty]=a(j);stroke(tx,ty,tx,ty-12,ink(16,.67),.76)
    }
    stroke(x,y,u,v,f?warm(1):ink(170,.47),f?1.72:.72)
   }
   path(q,ink(252,.83),.92);
   if(f){glow(300,194,87,16,warm(.18));star(300,194,9)}
  }
  star(309,45,8)
 }
 function finance(){
  glow(300,210,189,42,warm(.08));
  for(const [x,count] of [[379,18],[229,9],[293,14]]){
   for(let i=0;i<count;i++){
    const y=208+(x===293?22:0)-i*8;
    const c=grad(x-58,0,x+58,0,43,126,230,72,119,35,55,32,16,122,234,101,49);
    const rim=seq(84,t=>[x+cos(PI*t)*56,y+sin(t*PI)*18]);
    path([...rim,...rim.slice().reverse().map(([x,y])=>[x,y-7.5])],c,0,true);
    rim.forEach(([x,y])=>stroke(x,y,x,y-7,ink(2,.8),.72));
    path(rim,ink(179,.51),.48);
    ellipse(x,y-7,56,18,grad(x-56,0,x+56,0,64,233,186,118,73));
    ellipse(x,y-7,56,18,ink(246,.88),.61);
    if(i===count-1){
     for(let j=0;j<13;j++)ellipse(x,y-7,10+j*3.4,3+j*1.09,ink(j%2?97:242,.74),.75);
     for(let j=0;j<80;j++){
      const a=TAU*j/80;
      stroke(x+48*cos(a),y-7+15*sin(a),x+53*cos(a),y-7+16.5*sin(a),ink(64),.77)
     }
    }
   }
  }
  for(let i=0;i<4;i++){
   const x=173+i*52;
   stroke(x,32,x,124-i*12,ink(237,.23),.58);
   dot(x,124-i*12,1.3,warm(.94))
  }
  star(355,56,13);star(192,115,7)
 }
 function lifestyle(){
  // A late sail across a field of tightly spaced contour waves.
  glow(345,110,157,116,ink(44));
  dot(361,80,35,grad(341,46,379,105,248,167,63));
  dot(347,70,35,'#28282b');
  for(let i=0;i<66;i++){
   const t=i/65;
   const water=seq(291,u=>{
    const x=600*u,amp=.34+sin(t*PI)*.81;
    return [x,152+t*129+amp*(18*cos(x*.017+t*7.4)+19*sin(x*.013-t*4)+9*sin(x*.024+t*13))-48*t*(1-u)]
   });
   path([...water,[600,290],[0,290]],grad(0,159,0,280,27,11,8),0,true);
   path(water,grad(0,0,600,0,40,62,199-t*69,65,130,210-t*114,39),.72);
  }
  const x=296,y=156;
  stroke(x,y+14,x,y-108,ink(238),1.25);
  path([[x-5,y-101],[x-5,y-5],[x-78,y-5],[x-59,y-19],[x-38,y-42],[x-14,y-82]],grad(x-80,y,x,y,69,199,255,135),0,true);
  for(let j=0;j<34;j++){
   const t=j/34;
   path([[x-5,y-101],[x-5-38*t,y-41],[x-5-t*74,y-5]],ink(56,.38),.48)
  }
  path([[x+5,y-84],[x+5,y-3],[x+59,y-5]],grad(x,y,x+55,y,152,82,223),0,true);
  path([[209,y],[366,y],[348,y+17],[232,y+16]],grad(0,y,0,y+17,253,151,29),0,true);
  glow(300,174,109,2,warm(.28));star(x,y-106,8)
 }
 function legacy(){
  glow(300,100,145,127,ink(21));
  for(let i=0;i<3;i++)ellipse(300,123,103+13*i,103+13*i,ink(215,.22),.48);
  function branch(x,y,r,a,w,level,root){
   const k=(rand()-.5)*.55;
   for(let i=0;i<6;i++){
    a+=k/6;
    const dx=x+cos(a)*r/6,dy=y+sin(a)*r/6;
    stroke(x,y,dx,dy,ink(75+rand()*36+level*9),w);
    stroke(x-w*.33,y,dx-w*.33,dy,ink(240,.86),w*.18+.15);
    x=dx;y=dy;
   }
   if(!level){
    if(!root){
     for(let j=0;j<4;j++)ellipse(x+(rand()-.5)*12,y+(rand()-.5)*7,.5+rand(),1.32+rand()*2,ink(130+rand()*125,.8),0,rand()*PI);
     if(rand()>.988)star(x,y,rand()*6+2)
    }
    return
   }
   for(const side of [-1,1]){
    let angle=a+side*(.21+rand()*.52);
    angle=angle*.88+(root?1:-1)*.12*PI/2;
    branch(x,y,r*(.65+rand()*.23),angle,w*.68,level-1,root)
   }
  }
  g.save();g.translate(300,201);g.scale(1.23,.93);
  for(let i=0;i<4;i++)branch(0,1,37+rand()*3,-PI/2+(i-1.5)*.26,7,8,false);
  g.restore();
  g.save();g.translate(300,201);g.scale(1.6,.45);g.globalAlpha=.52;
  for(let j=0;j<7;j++)branch(0,0,25,.2+j*.43,6,5,true);
  g.restore();glow(300,201,198,2.5,warm(.45));stroke(106,201,498,201,ink(199,.68),.72)
 }
 ;[horizon,identity,health,clock,people,book,career,brand,work,finance,lifestyle,legacy][n]();
 // A shared silver finish and tiny deterministic grain keep highlights tactile at phone size.
 const image=g.getImageData(0,0,W*S,H*S),px=image.data;
 for(let y=0;y<H*S;y++)for(let x=0;x<W*S;x++){
  const k=(x+y*W*S)*4;
  const dx=x/W/S*2-1,dy=y/H/S*2-1,vig=clamp(1.05-.99*dx**4-.51*dy**6);
  const noise=(rand()-.5)*(6+sqrt(px[k])*.38);
  for(let j=0;j<3;j++)px[k+j]=7+(px[k+j]-7)*vig+noise
 }
 g.putImageData(image,0,0);
 return c.toDataURL('image/webp',.86).split(',')[1]
},index);
writeFileSync(new URL(String(index+1).padStart(2,'0')+'.webp',out),Buffer.from(data,'base64'));
}
}finally{await browser.close()}
