// All coordinates follow the 600 × 280 engraving. Motion is clock-driven,
// including the highlights, so pausing a gallery costs no additional frames.
type C=CanvasRenderingContext2D;
const {sin,cos,PI}=Math;
const tau=2*PI;
function glint(c:C,x:number,y:number,r:number,power:number){
 c.save();
 c.translate(x,y);
 c.globalCompositeOperation='lighter';
 c.globalAlpha=power;
 const beam=c.createRadialGradient(0,0,0,0,0,r);
 beam.addColorStop(0,'#fff9e9');beam.addColorStop(.18,'#ffd89a70');beam.addColorStop(1,'#ffcb7300');
 c.fillStyle=beam;c.fillRect(-r,-r,r*2,r*2);
 c.fillStyle='#ffecd2';c.beginPath();
 for(let i=0;i<4;i++){
  c.rotate(PI/2);c.moveTo(-.8,0);c.lineTo(0,-r*.77);c.lineTo(.8,0)
 }
 c.fill();c.restore()
}

function dawn(c:C,t:number,art:HTMLImageElement,detail:boolean){
 // Water at the horizon reflects the original disc, broken by waves whose
 // apparent pitch increases toward the viewer. Leave both banks still.
 const strips=detail?56:26;
 const dy=74/strips;
 for(let i=0;i<strips;i++){
  const z=i/strips,y=194+i*dy;
  const phase=47*Math.sqrt(z+.05)-t*2.3;
  const offset=(2+8*z)*(sin(phase)+.47*sin(i*3.3+t*1.66));
  const source=y+(.3+z*1.5)*sin(phase*.65-t)*Math.min(1,i);
  c.drawImage(art,(170+offset)*2,source*2,520,2*dy,170,y,260,dy+.35);
  const flash=Math.max(0,cos(phase)*sin(i*8.1+t*.5));
  if(flash>.16){
   c.fillStyle='rgba(255,224,174,'+((1-z)*flash*.76)+')';
   c.fillRect(296+sin(i*133.3)*(19+z*47)-offset,y,5+flash*18,.8+z)
  }
 }
 const path=.5+.5*sin(t*.58);
 for(let i=0;i<4;i++){
  const r=60+24*i,theta=-PI/2+.85*sin(.48*t-i*.61);
  const x=300+r*cos(theta),y=143+r*sin(theta);
  const sheen=c.createRadialGradient(x,y,0,x,y,48);
  sheen.addColorStop(0,'#fff3dfcf');sheen.addColorStop(1,'#edc38200');
  c.strokeStyle=sheen;c.lineWidth=detail?.94:1.4;
  c.beginPath();c.arc(300,143,r,-2.75,-.39);c.stroke();
  glint(c,x,y,8+path*4,.88-.14*i)
 }
 c.save();c.globalCompositeOperation='lighter';
 const rays=c.createRadialGradient(300,139,42,300,139,113);
 rays.addColorStop(0,'#ffd69a2b');rays.addColorStop(1,'#feb86600');
 c.globalAlpha=.22+.78*path;c.fillStyle=rays;c.fillRect(187,26,226,160);
 c.restore()
}

let ridgeLayer:HTMLCanvasElement|undefined;
function ridges(c:C,t:number,art:HTMLImageElement,detail:boolean){
 // Use the original engraving as a luminance mask. The second exposure
 // travels across its ridges, leaving the dark grooves between them dark.
 const layer=ridgeLayer??=document.createElement('canvas');
 const w=detail?480:240;
 if(layer.width!==w)layer.width=layer.height=w;
 const m=layer.getContext('2d');
 if(!m)return;
 m.save();m.setTransform(w/240,0,0,w/240,0,0);
 m.drawImage(art,360,40,480,480,0,0,240,240);
 const y=125+105*sin(.73*t-.58);
 const scan=m.createLinearGradient(120,y-46,142,y+42);
 scan.addColorStop(0,'transparent');scan.addColorStop(.34,'#fff5');
 scan.addColorStop(.56,'#fff');scan.addColorStop(.63,'#fff8');scan.addColorStop(1,'transparent');
 m.globalCompositeOperation='multiply';m.fillStyle='#ffbd72';m.fillRect(0,0,240,240);
 m.globalCompositeOperation='destination-in';m.fillStyle=scan;m.fillRect(0,0,240,240);
 const edge=m.createRadialGradient(120,120,91,120,120,120);
 edge.addColorStop(0,'white');edge.addColorStop(1,'transparent');
 m.fillStyle=edge;m.fillRect(0,0,240,240);m.restore();
 c.save();c.globalCompositeOperation='lighter';c.globalAlpha=.81;
 c.drawImage(layer,180,20,240,240);c.restore();
 for(const angle of [t*.41-2.6,t*.41+.54]){
  c.strokeStyle='#ebce9ea6';c.lineWidth=1.3;
  c.beginPath();c.arc(300,142,124,angle-.51,angle);c.stroke();
  glint(c,300+124*cos(angle),142+124*sin(angle),11,.92)
 }
}

// Cross-section of a polished bead, cached for both intertwined strands.
let bead:HTMLCanvasElement|undefined;
function pearl(){
 if(bead)return bead;
 const p=document.createElement('canvas');p.width=p.height=40;
 const ctx=p.getContext('2d')!;
 const metal=ctx.createRadialGradient(14,8,0,20,20,20);
 for(const [at,tone] of [[0,'#fff'],[.17,'#eee8dd'],[.4,'#76767c'],[.75,'#242428'],[.91,'#0f0e10'],[1,'#ded5c9']] as const)metal.addColorStop(at,tone);
 ctx.fillStyle=metal;ctx.beginPath();ctx.arc(20,20,20,0,tau);ctx.fill();return bead=p
}
function helix(c:C,t:number,detail:boolean){
 // Rebuild the helix around its original sloping axis so the far strand
 // passes behind the rungs as the cylinder turns.
 const velvet=c.createRadialGradient(298,123,0,298,123,307);
 velvet.addColorStop(0,'#17171b');velvet.addColorStop(.75,'#0f0f12');velvet.addColorStop(1,'#08080a');
 c.fillStyle=velvet;c.fillRect(0,0,600,280);
 const a=t*.65,step=detail?2.6:4.2,b=pearl();
 for(let i=0;i<(detail?240:72);i++){
  c.fillStyle=i%3?'#dad5ca29':'#fff7d547';c.fillRect((i*139.47)%600,(i*i*17.764)%280,.94,.94)
 }
 for(let layer=0;layer<2;layer++){
  if(layer){
   for(let x=2;x<=600;x+=9){
    const p=x*PI/143+a,mid=175-x*.116,len=56*sin(p),z=cos(p);
    const bright=Math.pow(.5+.5*cos(4*p-.6*t),2);
    c.globalAlpha=.45+.43*bright;c.strokeStyle='#e8e5e1';c.lineWidth=1.45;
    c.beginPath();c.moveTo(x,mid-len);c.lineTo(x,mid+len);c.stroke();
    c.globalAlpha=.6;
    c.fillStyle='#f8e6c7';c.fillRect(x-1,mid+len*z-1,2,2);
   }
  }
  for(const sign of [-1,1]){
   for(let x=-6;x<=606;x+=step){
    const p=x*PI/143+a,z=cos(p)*sign;
    if((z>0)!==Boolean(layer))continue;
    const y=175-x*.116+56*sin(p)*sign,r=4.8+1.7*z;
    c.globalAlpha=.74+.26*z;c.drawImage(b,x-r,y-r,r*2,r*2);
    const lit=Math.pow(.5+.5*sin(x*.017-t*1.4),6);
    c.fillStyle=lit>.3?'#ffe1ae':'#f6f1ea';
    const h=detail?1.4:2;
    for(const side of [-1,1])c.fillRect(x,y+side*(r+4),h,h);
    if(lit>.01){
     c.globalAlpha*=lit;c.fillStyle='#ffd795';c.fillRect(x,y-r*.52,step+.1,1.85);
    }
   }
  }
 }
 c.globalAlpha=1;
 const glow=(t*1.4+PI/2)%tau/.017;
 for(let x=glow;x<600;x+=tau/.017){
  const p=x*PI/143+a;glint(c,x,175-x*.116+56*sin(p)-2,12,.53+.38*cos(p))
 }
 const edge=c.createLinearGradient(0,0,600,0);
 edge.addColorStop(0,'#08080a');edge.addColorStop(.08,'transparent');
 edge.addColorStop(.92,'transparent');edge.addColorStop(1,'#08080a');
 c.fillStyle=edge;c.fillRect(0,0,600,280)
}

function watch(c:C,t:number,art:HTMLImageElement,detail:boolean){
 // Each movement uses its own engraved teeth and pivot; the real local
 // time hands are a separate SVG layer above this calibre.
 for(const [x,y,r,speed] of [[272,112,17,-.51],[329,114,24,-.36],[287,153,27,.32],[332,170,20,-.43]]){
  c.save();c.translate(x,y);c.rotate(t*speed);
  c.beginPath();c.arc(0,0,r,0,tau);c.clip();
  c.drawImage(art,2*(x-r),2*(y-r),4*r,4*r,-r,-r,2*r,2*r);
  c.restore();
  const phase=t*speed*2.2;
  glint(c,x+(r-4)*cos(phase),y+(r-4)*sin(phase),detail?6:5,.56)
 }
 for(let i=0;i<2;i++){
  const th=t*.4+PI*i-2.39;
  const x=300+123*cos(th),y=143+123*sin(th);
  const light=c.createRadialGradient(x,y,0,x,y,71);
  light.addColorStop(0,'#f6dcbde8');light.addColorStop(1,'#ffe7bc00');
  c.strokeStyle=light;c.lineWidth=2.7;
  c.beginPath();c.arc(300,143,123,th-.69,th+.69);c.stroke();
  glint(c,x,y,13,.86)
 }
}

export function inner(c:C,n:number,t:number,art:HTMLImageElement,detail:boolean){
 c.drawImage(art,0,0,600,280);
 if(n===0)dawn(c,t,art,detail);
 else if(n===1)ridges(c,t,art,detail);
 else if(n===2)helix(c,t,detail);
 else if(n===3)watch(c,t,art,detail)
}
