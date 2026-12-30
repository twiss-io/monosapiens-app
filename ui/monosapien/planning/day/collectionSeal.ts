// Engraved cover marks, in a common 200-unit circle. The large contours
// carry at thumbnail size. Finer cuts appear as the cover approaches.
export function drawSeal(ctx:CanvasRenderingContext2D,kind:string,x:number,y:number,r:number):void{
 if(!(r>0))return;
 ctx.save();
 ctx.translate(x,y);
 ctx.scale(r/100,r/100);
 ctx.lineCap='round';ctx.lineJoin='round';ctx.setLineDash([]);
 type Ink=string|CanvasGradient;
 const ivory='#fff5d9',honey='#f5cc8b',fine='rgba(255,218,160,.68)';
 const {PI,sin,cos}=Math;
 function metal(x1:number,y1:number,x2:number,y2:number,colors:string[]){
  const g=ctx.createLinearGradient(x1,y1,x2,y2);
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g
 }
 const foil=metal(-68,-64,65,50,['#b8864e','#ffdda4','#fffbe9','#deb172','#fff2ce','#c09560','#ffda9f']);
 const wash=metal(0,-38,0,61,['rgba(255,248,218,.4)','rgba(244,209,149,.06)','rgba(202,143,76,.23)']);
 function line(d:string|Path2D,width=2.8,ink:Ink=foil,fill?:Ink){
  const path=typeof d==='string'?new Path2D(d):d;
  if(fill){ctx.fillStyle=fill;ctx.fill(path)}
  if(width){ctx.lineWidth=width;ctx.strokeStyle=ink;ctx.stroke(path)}
 }
 function disc(cx:number,cy:number,radius:number,ink:Ink,width=0){
  const path=new Path2D();path.arc(cx,cy,radius,0,2*PI);
  line(path,width,ink,width?undefined:ink)
 }
 function glow(cx:number,cy:number,radius:number){
  const g=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
  g.addColorStop(0,'rgba(255,248,199,.85)');
  g.addColorStop(.23,'rgba(255,222,156,.32)');
  g.addColorStop(1,'rgba(253,175,85,0)');
  disc(cx,cy,radius,g)
 }
 function sparkle(cx:number,cy:number,radius:number){
  ctx.save();ctx.translate(cx,cy);ctx.scale(radius,radius);
  line('M0 -1Q.085 -.09 .78 0Q.085 .09 0 1Q-.085 .09 -.78 0Q-.085 -.09 0 -1Z',0,ivory,ivory);
  ctx.restore()
 }
 function mirror(draw:()=>void){
  draw();ctx.save();ctx.scale(-1,1);draw();ctx.restore()
 }
 try{
  if(kind==='Certificate'){
   // Satin folds behind the scalloped medallion.
   const silk=metal(8,8,45,20,['#78522f','#c8995e','#f6d093','#b77838','#f1c880']);
   mirror(()=>{
    line('M8 23L37 10L55 75L34 68L20 92Z',2.5,foil,silk);
    line('M16 24L24 77M32 24L45 65',2,'#76451f');
    line('M19 26L26 72M35 23L46 62',1.2,ivory)
   });
   ctx.translate(0,-24);
   // Two intersecting ribbons of guilloché around a brushed central field.
   for(const wave of [1,-1]){
    const edge=new Path2D();
    for(let i=0;i<=360;i++){
     const angle=2*PI*i/360,d=57+wave*5*cos(angle*18);
     if(i)edge.lineTo(d*cos(angle),d*sin(angle));else edge.moveTo(d,0)
    }
    edge.closePath();
    line(edge,wave===1?3.3:1.9,wave===1?foil:honey,wave===1?'#382c20':undefined)
   }
   disc(0,0,51,foil);disc(0,0,47,'#30261f');disc(0,0,44,fine,1);
   mirror(()=>{
    line('M-4 37C25 34 39 15 34 -8',1.9,honey);
    for(let i=0;i<6;i++){
     const a=.27+i*.23;
     ctx.save();ctx.translate(35*sin(a),35*cos(a));ctx.rotate(-a);
     line('M0 0Q3 -10 12 -11Q10 -3 0 0M0 0Q8 1 14 6Q5 8 0 0',0,foil,foil);
     ctx.restore()
    }
   });
   // Five pairs of facets share the engraved star's centre.
   const star=Array.from({length:10},(_,i)=>{
    const angle=i*PI/5,d=i%2?11:24;
    return [sin(angle)*d,-cos(angle)*d-3].join(' ')
   });
   star.forEach((point,i)=>line('M0 -3L'+point+'L'+star[(i+1)%10]+'Z',.55,honey,i%2?ivory:'#d2a066'));
   sparkle(0,-34,6);glow(-30,-39,19);sparkle(-30,-39,9);glow(42,22,11)
  }else if(kind==='Photo'){
   // Arched aperture, rising sun, two engraved ridges and a reflected sky.
   line('M-67 59V-17A67 67 0 0 1 67 -17V59Z',3.8);
   line('M-60 15V-17A60 60 0 0 1 60 -17V19M-60 37V52H60V37',1.3,fine);
   glow(23,-32,34);disc(23,-32,15,foil);disc(23,-32,12,ivory);
   ctx.save();ctx.translate(23,-32);
   for(let i=0;i<12;i++){
    ctx.rotate(PI/6);line(i%2?'M0 -21V-27':'M0 -21V-24',1.65,honey)
   }
   ctx.restore();
   line('M-64 30L-41 4L-36 7L-14 -25L17 15L28 1L51 23L64 13V34H-64Z',0,foil,wash);
   line('M-66 32L-41 4L-36 7L-14 -25L17 15M6 28L28 1L51 23L66 12',3.4);
   line('M-35 6L-14 -25L6 1L-8 -5L-13 3L-18 -6Z M16 16L28 1L44 16L31 11L28 16L24 10Z',0,ivory,ivory);
   for(let i=0;i<6;i++){
    const d=8+i*4;
    line('M'+(-14+d*.32)+' '+(d-8)+'l'+(17-i*2)+' '+(19-i*2),1.2,fine)
   }
   line('M-66 34H66M-52 41H-9M7 41H36M-22 47H12M36 47H50',1.7);
   glow(-41,-70,13);sparkle(-41,-70,8);sparkle(-30,-41,6)
  }else{
   // A curved fore edge, nested leaves, and a fine crease at the spine.
   mirror(()=>{
    line('M0 66Q30 39 82 44L86 -9L77 -6',4);
    line('M0 59Q32 31 75 36L79 -20L70 -18',2.4,honey);
    line('M0 53Q28 23 69 28L73 -32Q25 -36 0 3Z',3.2,foil,wash);
    line('M0 45Q16 19 62 17L65 -41Q28 -42 0 3',2.2,foil,wash);
    for(let i=0;i<4;i++){
     const a=10+i*7;
     line('M10 '+a+'Q26 '+(a-17)+' 53 '+(a-19),1.35,fine)
    }
    line('M14 -13Q19 -23 27 -27M24 -47L36 -52M18 -62L25 -72',1.75);
    sparkle(40,-61,5);disc(12,-77,1.65,ivory)
   });
   line('M0 4V58',2.3,ivory);
   glow(0,-44,39);sparkle(0,-44,29);glow(0,4,25);sparkle(0,3,7)
  }
 }finally{ctx.restore()}
}
