// Projections, sail plan and botanical grammar follow the engravings in engrave.mjs.
type C=CanvasRenderingContext2D;
const {PI,sin,cos}=Math;
const gold='#ffd9a0',clear='#ffd9a000';
function ramp(c:C,x:number,y:number,u:number,v:number,...colors:string[]){
 const g=c.createLinearGradient(x,y,u,v);
 colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
 return g
}
function line(c:C,color:string|CanvasGradient,w:number,...p:number[]){
 c.beginPath();c.moveTo(p[0],p[1]);
 for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
 if(w){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
 else{c.fillStyle=color;c.fill()}
}
function glint(c:C,x:number,y:number,r:number){
 line(c,'#fff2db',0,x-r,y,x-.8,y-.6,x,y-r,x+.8,y-.6,x+r,y,x+.8,y+.6,x,y+r,x-.8,y+.6)
}
function work(c:C,t:number,art:HTMLImageElement){
 // A separate contact shadow on each plane reveals the depth of the rising stack.
 const wide=115.92,deep=52.44;
 line(c,'#101114',0,183,53,300,0,417,53,417,218,300,271,183,218);
 c.translate(300,0);
 for(let i=0;i<7;i++){
  const y=204-24*i+5.5*sin(1.72*t-.83*i)+2*cos(1.4*t-i*.32);
  c.save();c.translate(0,y);
  line(c,ramp(c,-112,7,92,-31,'#28272a','#525155','#c2bdbb','#575557','#2c2b2d'),0,-wide,0,0,-deep,wide,0,0,deep);
  for(let j=1;j<=6;j++){
   const a=wide-j*10.08,b=deep-j*4.56;
   line(c,'#ffffff63',.48,0,b,a,0,0,-b,-a,0,0,b)
  }
  // Reuse the source's milled edges and the full engraved top face.
  c.save();c.beginPath();
  c.moveTo(-wide,0);c.lineTo(0,i===6?-deep:deep);c.lineTo(wide,0);
  c.lineTo(wide,13);c.lineTo(0,deep+13);c.lineTo(-wide,13);c.closePath();c.clip();
  c.drawImage(art,-300,25*i-204,600,280);c.restore();
  const k=sin(t*1.22-i*.45)*112;
  const beam=ramp(c,k-65,0,k+65,0,clear,gold,clear);
  line(c,'#ffffffad',.78,-wide,0,0,deep,wide,0);
  line(c,beam,1.8,-wide,0,0,deep,wide,0);
  glint(c,k,deep*(1-Math.abs(k)/wide),3.7);
  if(i<6)line(c,ramp(c,-wide,0,wide,0,'#100d0b30','#0c0b0aab','#100d0b50'),0,-wide,0,0,deep,wide,0,0,deep-17);
  c.restore()
 }
}
function finance(c:C,t:number,detail:boolean){
 // Grazing reflections travel down each stack, following the elliptical coin rims.
 for(const [x,y,count,phase] of [[379,65,18,0],[229,137,9,1.6],[293,119,14,.8]]){
  c.save();
  if(x!==293){
   c.beginPath();c.rect(0,0,600,280);c.moveTo(237,119);
   c.ellipse(293,119,56,18,0,PI,2*PI);c.lineTo(349,265);c.lineTo(237,265);c.closePath();c.clip('evenodd')
  }
  const time=t*1.54+phase;
  c.globalCompositeOperation='lighter';
  for(let j=0;j<count;j++){
   const cy=y+j*8,angle=PI*.5+1.24*sin(time-j*.065),u=x+56*cos(angle);
   const f=(1+cos(time*1.45-j*.43))/2;
   c.strokeStyle=ramp(c,u-27,0,u+27,0,clear,'#e7ac6277',clear);
   c.lineWidth=6.2;c.beginPath();c.ellipse(x,cy+4,53,18,0,0,PI);c.stroke();
   c.strokeStyle=ramp(c,u-37,0,u+37,0,clear,'#ffddab',clear);
   c.lineWidth=.65+f;c.beginPath();c.ellipse(x,cy,56,18,0,0,PI);c.stroke();
   if(f>.96&&detail)glint(c,u,cy+18*sin(angle),3)
  }
  c.save();c.translate(x,y);c.scale(1,18/56);c.rotate(time*.85);
  for(let i=0;i<2;i++){
   c.rotate(PI);
   c.fillStyle=ramp(c,0,-16,0,16,clear,'#ffddaa66',clear);
   c.beginPath();c.moveTo(0,0);c.arc(0,0,55,-.33,.33);c.fill()
  }
  c.restore();glint(c,x+56*cos(time*.85),y+18*sin(time*.85),7);
  c.restore()
 }
}
function sail(c:C,t:number,detail:boolean){
 // Recut the sails as the wind fills them. Feather the new sky into the star field.
 const sky=c.createRadialGradient(304,126,95,304,126,160);
 sky.addColorStop(0,'#232327');sky.addColorStop(1,'#10101300');
 c.fillStyle=sky;c.fillRect(0,0,600,280);
 c.fillStyle=ramp(c,0,106,0,131,'#0a0b0d00','#0a0b0d');c.fillRect(0,106,600,174);
 const moon=c.createRadialGradient(349,93,10,349,93,152);
 moon.addColorStop(0,'#49494d66');moon.addColorStop(1,'#42424400');
 c.fillStyle=moon;c.fillRect(0,0,600,235);
 c.fillStyle=ramp(c,341,46,379,105,'#f8f6f2','#a4a4ab','#3c3c41');
 c.beginPath();c.arc(361,80,35,0,2*PI);c.fill();
 c.fillStyle='#28282b';c.beginPath();c.arc(347,70,35,0,2*PI);c.fill();
 const sea=ramp(c,0,145,0,280,'#19191b','#0c0c0e','#08090b');
 const x=291+26*sin(t*.46),gust=4*sin(t*1.64);
 const count=detail?62:38;
 const wave=(u:number,v:number)=>152+v*129+(.34+.81*sin(v*PI))*
  (18*cos(u*.017+v*7.4-t*.65)+19*sin(u*.013-v*4+t*.87)+9*sin(u*.024+v*13-t*1.03))-48*v*(1-u/600);
 const silver=ramp(c,0,0,600,0,'#161719','#414145','#cccaca','#535257','#838386','#bdbabc','#1d1d20');
 for(let j=0;j<=count;j++){
  const v=j/count;
  if(j===Math.round(count*.14)){
   c.save();c.translate(x,wave(x,.07)-3);c.rotate((wave(x+44,.07)-wave(x-44,.07))*.0028);
   line(c,'#ebe6de',1.4,0,9,0,-109);
   line(c,ramp(c,-80,0,-4,0,'#49494b','#cfced2','#fffefa','#858588'),0,-5,-101,-5,-5,-78,-5,-59+gust,-19,-38+gust,-42,-14+gust*.5,-82);
   for(let i=0;i<32;i++){
    const f=i/32;
    line(c,'#30303465',.5,-5,-101,-5-f*(38-gust),-41,-5-f*74,-5)
   }
   line(c,ramp(c,5,0,59,0,'#a2a0a6','#525258','#f1eee9'),0,5,-84,5,-4,59,-5,27+gust,-47);
   line(c,ramp(c,0,0,0,17,'#fffdfa','#9a999b','#222226'),0,-87,0,70,0,52,17,-64,16);
   line(c,'#ffe6c3',1,-86,0,70,0);glint(c,0,-106,7);c.restore()
  }
  c.beginPath();c.moveTo(0,wave(0,v));
  for(let u=detail?6:10;u<=600;u+=detail?6:10)c.lineTo(u,wave(u,v));
  c.lineTo(600,295);c.lineTo(0,295);c.fillStyle=sea;c.fill();
  c.lineWidth=.74;c.strokeStyle=silver;c.stroke()
 }
}

// Four separate fork systems use the original deterministic seed. Rasterise the
// fine silver filaments once, then flex each crown about its own anchored trunk.
const crowns:{image:HTMLCanvasElement,leaves:number[][]}[]=[];
function grow(){
 let seed=94;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(let i=0;i<460*4;i++)random();
 for(let i=0;i<4;i++){
  const image=document.createElement('canvas');image.width=800;image.height=406;
  const g=image.getContext('2d')!,leaves:number[][]=[];
  g.translate(400,402);g.scale(2.46,1.86);g.lineCap='round';
  function branch(x:number,y:number,r:number,a:number,w:number,level:number){
   const k=(random()-.5)*.55;
   for(let j=0;j<6;j++){
    a+=k/6;
    const dx=x+cos(a)*r/6,dy=y+sin(a)*r/6;
    const v=75+random()*36+level*9;
    line(g,'rgb('+v+','+v+','+(v+3)+')',w,x,y,dx,dy);
    line(g,'#f7f1efda',w*.18+.15,x-w*.33,y,dx-w*.33,dy);x=dx;y=dy
   }
   if(!level){
    for(let j=0;j<4;j++){
     const u=x+(random()-.5)*12,v=y+(random()-.5)*7,b=.5+random(),h=1.32+random()*2,l=130+random()*125,d=random()*PI;
     if(j===0&&leaves.length<256)leaves.push([u,v,d,h]);
     else{g.fillStyle='rgba('+l+','+l+','+(l+3)+',.82)';g.beginPath();g.ellipse(u,v,b,h,d,0,2*PI);g.fill()}
    }
    if(random()>.988)glint(g,x,y,random()*6+2);
    return
   }
   for(const side of [-1,1]){
    const next=(a+side*(.21+random()*.52))*.88-.12*PI/2;
    branch(x,y,r*(.65+random()*.23),next,w*.68,level-1)
   }
  }
  branch(0,1,37+random()*3,-PI/2+(i-1.5)*.26,7,8);
  crowns.push({image,leaves})
 }
}
function legacy(c:C,t:number,detail:boolean){
 if(!crowns.length)grow();
 const sky=c.createRadialGradient(300,115,10,300,115,290);
 sky.addColorStop(0,'#2d2d31');sky.addColorStop(.52,'#111215');sky.addColorStop(1,'#08090b');
 c.fillStyle=sky;c.fillRect(0,0,600,200);
 for(const r of [103,116,129]){
  c.strokeStyle='#ffffff30';c.lineWidth=.5;c.beginPath();c.arc(300,123,r,-PI,0);c.stroke()
 }
 c.translate(300,201);
 for(const [i,{image,leaves}] of crowns.entries()){
  const wind=sin(t*1.44-i*.48)+.34*sin(t*2.7-i*.85);
  c.save();c.transform(1,wind*.012,-wind*.04,1,0,0);
  c.drawImage(image,-200,-201,400,203);
  c.scale(1.23,.93);
  const foliage=[new Path2D(),new Path2D(),new Path2D()];
  for(let j=0;j<leaves.length;j+=detail?1:2){
   const [x,y,a,h]=leaves[j],f=sin(t*2.8-x*.057+y*.05+i);
   const path=foliage[f>.8?2:f<-.4?0:1];
   path.moveTo(x+1.5*f,y+f);path.ellipse(x+1.5*f,y+f,.8+f*.43,h,a+f*.84,0,2*PI);path.closePath()
  }
  foliage.forEach((p,i)=>{c.fillStyle=['#97979cb0','#e9e7e3da','#ffe0abce'][i];c.fill(p)});
  c.restore()
 }
}
export function outer(c:C,n:number,t:number,art:HTMLImageElement,detail:boolean){
 c.drawImage(art,0,0,600,280);
 if(n===8)work(c,t,art);
 if(n===9)finance(c,t,detail);
 if(n===10)sail(c,t,detail);
 if(n===11)legacy(c,t,detail)
}
