type Ctx=CanvasRenderingContext2D;
type P=[number,number];
const {cos,sin,PI,abs,pow,exp}=Math;
const tau=PI*2;
const ease=(v:number)=>{v=Math.max(0,Math.min(1,v));return v*v*(3-2*v)};
const gold=(a:number)=>'rgba(255,210,145,'+a+')';
const silk=(a:number)=>'rgba(255,249,235,'+a+')';
function stroke(c:Ctx,a:P,b:P,color:string,width:number){
 c.beginPath(); c.moveTo(...a); c.lineTo(...b);
 c.lineWidth=width; c.strokeStyle=color; c.stroke()
}
function glint(c:Ctx,x:number,y:number,r:number,power:number){
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,silk(power));g.addColorStop(.16,gold(.6*power));g.addColorStop(1,gold(0));
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}

// Each band is in front for just one of the two crossings.
function people(c:Ctx,t:number,detail:boolean){
 const count=detail?24:14;
 for(const side of [-1,1]){
  const x=300+side*60,y=138+side*12;
  const phase=side<0?t*.88-1.26:3.77-t*.88;
  const point=(angle:number):P=>[x+94*cos(angle),y+81*sin(angle)];
  const visibility=([a,b]:P)=>{
   if((b-138)*side>0)return 1;
   const other=Math.hypot((a-300+side*60)/94,(b-138+side*12)/81);
   return ease((abs(other-1)-.105)*15)
  };
  const head=point(phase);
  c.lineCap='round';
  for(let i=count;i>0;i--){
   const p=phase+side*i*1.55/count;
   const a=point(p),b=point(p-side*1.55/count);
   const k=visibility(a)*pow(1-(i-1)/count,1.6);
   if(k<.01)continue;
   stroke(c,a,b,gold(k*.44),8);
   stroke(c,a,b,side<0?gold(k):silk(k),1.1+2*k)
  }
  c.globalAlpha=visibility(head);
  const [u,v]=head;
  glint(c,u,v,24,.96);
  const bead=c.createRadialGradient(u-1.3,v-1.9,.3,u,v,5);
  bead.addColorStop(0,'#fff');bead.addColorStop(.43,side<0?'#ffe8ba':'#fff9ed');
  bead.addColorStop(.84,side<0?'#c09859':'#8a8681');bead.addColorStop(1,'#f3e4ce');
  c.fillStyle=bead;c.beginPath();c.arc(u,v,5,0,tau);c.fill();
  stroke(c,[u-9,v-1],[u+9,v-1],silk(.66),.75);
  c.globalAlpha=1
 }
}

// Integrate tangent angles from the binding outwards. Distant and near
// corners lag by different amounts, leaving a curl as a leaf turns over.
function learning(c:Ctx,t:number,detail:boolean){
 const count=detail?24:14;
 for(let j=1;j>=0;j--){
  const phase=(t*.23+.22+.81*j)%1;
  const a=ease(phase/.87),angle=.74+(PI-1.48)*a;
  c.globalAlpha=(j?.44:.93)*ease(phase/.14)*ease((.96-phase)/.17);
  if(c.globalAlpha<.01)continue;
  let far:P=[300,134],near:P=[300,190];
  const twist=sin(PI*a);
  for(let i=0;i<count;i++){
   const u=(i+.5)/count;
   const bend=angle+.96*(.5-u)*cos(PI*a)+twist*(.3-.7*u);
   const f=bend-.12*twist,b=bend+.21*twist;
   const nf:P=[far[0]+128*cos(f)/count,far[1]-(102*sin(f)+20)/count];
   const nn:P=[near[0]+149*cos(b)/count,near[1]-123*sin(b)/count];
   const tone=65+85*abs(cos(bend))+83*exp(-pow((u-.52+.42*cos(PI*a))*5,2));
   const silver=(v:number)=>'rgb('+v+','+v+','+(v-2)+')';
   const g=c.createLinearGradient(...nf,...nn);
   g.addColorStop(0,silver(tone*.54));g.addColorStop(.39,silver(tone+.16*(250-tone)));
   g.addColorStop(.8,silver(tone*.8));g.addColorStop(1,silver(tone*.55));
   c.beginPath();c.moveTo(...far);c.lineTo(...nf);c.lineTo(...nn);c.lineTo(...near);c.closePath();
   c.fillStyle=c.strokeStyle=g;c.lineWidth=.6;c.fill();c.stroke();
   stroke(c,far,nf,silk(.8),.8);stroke(c,near,nn,silk(.92),1.15);
   if(detail&&i%3===2)stroke(c,nf,nn,silk(.18),.42);
   far=nf;near=nn
  }
  stroke(c,near,far,gold(.68),1.1);glint(c,...far,12,.83)
 }
 c.globalAlpha=1
}

// Front lip, tread depth and vanishing point measured from the staircase.
const stairs:[number,number,number][]=[
 [40,213,267],[62,230,252],[84,246,238],[106,262,225],[126,277,212],
 [146,290,200],[164,303,188],[182,315,177],[199,325,166],[214,335,156],
 [229,344,146],[243,351,137],[255,357,129],[266,362,121],[275,365,113],[282,367,106]
];
function career(c:Ctx,t:number,detail:boolean){
 const q=(t*.14+.28)%1;
 const climb=24*q-1.5;
 const open=ease((q-.58)/.21)*ease((1-q)/.16);
 for(const [i,[l,r,y]] of stairs.entries()){
  const k=exp(-pow((i-climb)/1.48,2)),w=r-l;
  const d=w*.15,h=i===15?5:5.4;
  c.beginPath();c.moveTo(l,y);c.lineTo(r,y);c.lineTo(r+d,y-h);c.lineTo(l+d,y-h);c.closePath();
  c.fillStyle='rgba(10,10,14,'+(.23-.23*k)+')';c.fill();
  if(k<.01)continue;
  c.fillStyle=gold(.72*k);c.fill();
  const x=l+w*(.55+.21*sin((i-climb)*1.8));
  const ray=c.createLinearGradient(l,y,r,y);
  ray.addColorStop(0,gold(0));ray.addColorStop((x-l)/w,silk(k));ray.addColorStop(1,gold(.15*k));
  c.fillStyle=ray;c.fillRect(l,y-.85,w,2.4);
  glint(c,x,y,detail?22:16,.85*k)
 }
 const x=355-24*open,y=38+5*open;
 const light=c.createLinearGradient(0,30,0,101);
 light.addColorStop(0,'#ae9681');light.addColorStop(.55,'#fff4d4');light.addColorStop(1,'#fff');
 c.fillStyle=light;c.fillRect(306,30,58,71);
 const door=c.createLinearGradient(306,30,x,101);
 door.addColorStop(0,'#18171b');door.addColorStop(.25,'#414044');door.addColorStop(.55,'#19191d');door.addColorStop(1,'#443a2d');
 c.fillStyle=door;c.beginPath();c.moveTo(306,30);c.lineTo(x,y);c.lineTo(x,101);c.lineTo(306,101);c.closePath();c.fill();
 stroke(c,[x,y],[x,101],silk(.8),1);
 glint(c,359,101,16+54*open,.33+.6*open)
}

// A folded compass rose. Fixed bearings stay still while the eight metal
// points precess in perspective and each facet catches the same sidelight.
function brand(c:Ctx,t:number,detail:boolean){
 c.translate(300,139);
 const field=c.createRadialGradient(0,0,20,0,0,166);
 field.addColorStop(0,'#18191e');field.addColorStop(.78,'#0e0f13');field.addColorStop(.87,'#0c0d10');field.addColorStop(1,'rgba(11,12,15,0)');
 c.fillStyle=field;c.fillRect(-166,-140,332,282);
 for(const r of [91,104,117]){
  c.beginPath();c.arc(0,0,r,0,tau);c.strokeStyle=silk(.13);c.lineWidth=.6;c.stroke()
 }
 for(let i=0;i<96;i+=detail?1:2){
  const a=tau*i/96,axis=i%12===0;
  const r=axis?31:77+11*cos(i*11);
  stroke(c,[r*cos(a),r*sin(a)],[(axis?145:112)*cos(a),(axis?145:112)*sin(a)],silk(axis?.25:.105),axis?.75:.45)
 }
 const rx=.24*sin(.52*t),ry=.26*cos(.47*t);
 const project=(x:number,y:number,z:number):P=>{
  const h=y*cos(rx)-z*sin(rx),v=y*sin(rx)+z*cos(rx);
  const f=650/(650+x*sin(ry)-v*cos(ry));
  return [(x*cos(ry)+v*sin(ry))*f,h*f]
 };
 const hub=project(0,0,24);
 const angle=-.12+.145*t+.08*sin(.75*t);
 const tip=(i:number):P=>{
  const a=angle+i*PI/4,r=i%2?78:130;
  return project(cos(a)*r,sin(a)*r,0)
 };
 const m=detail?15:8;
 for(let i=0;i<8;i++){
  const a=angle+i*PI/4,A=tip(i),B=tip(i+1);
  const point=(u:number):P=>{
   const v=1-u;
   return [A[0]*v*v+B[0]*u*u,A[1]*v*v+B[1]*u*u]
  };
  const ridge=point(.5);
  for(let half=0;half<2;half++){
   const p=half?B:A;
   const shade=cos(a+(half?1.9:-1.1)+rx+ry*.8);
   const light=c.createLinearGradient(...hub,...p);
   const value=109+shade*62+76*pow(cos(a+ry-.1),12);
   const metal=(v:number)=>'rgb('+(v+5)+','+(v+2)+','+v+')';
   light.addColorStop(0,metal(221+22*shade));
   light.addColorStop(.38,metal(value));light.addColorStop(.78,metal(value*.7));light.addColorStop(1,metal(223));
   c.fillStyle=light;c.beginPath();c.moveTo(...hub);c.lineTo(...p);
   for(let k=1;k<=m;k++)c.lineTo(...point(half?1-k/(2*m):k/(2*m)));
   c.closePath();c.fill();
  }
  // Tangents of the quadratic edge form a fine woven fan, with the
  // reflected light travelling along the raised ridge as it rotates.
  for(let k=1;k<m;k++){
   const u=k/m,lit=pow(cos(a+u*.9-ry),8);
   const x:P=[A[0]*(1-u),A[1]*(1-u)],y:P=[B[0]*u,B[1]*u];
   const tangent=point(u);
   stroke(c,i%2?x:y,tangent,silk(.28+.44*lit),.63);
   stroke(c,i%2?y:x,tangent,'rgba(24,22,24,.19)',.51)
  }
  stroke(c,hub,A,silk(.45),.85);stroke(c,hub,ridge,gold(.24),.6);
  const f=pow(Math.max(0,cos(a+.92-ry)),16);
  if(f>.07){
   glint(c,...A,12,f*.7);
   stroke(c,[A[0]-7,A[1]],[A[0]+7,A[1]],silk(f*.85),.8)
  }
 }
 glint(c,...hub,28,.94)
}

export function growth(c:CanvasRenderingContext2D,n:number,t:number,art:HTMLImageElement,detail:boolean){
 c.drawImage(art,0,0,600,280);
 if(n===4)people(c,t,detail);
 if(n===5)learning(c,t,detail);
 if(n===6)career(c,t,detail);
 if(n===7)brand(c,t,detail)
}
