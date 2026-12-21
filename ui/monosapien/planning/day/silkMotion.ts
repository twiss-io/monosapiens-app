import {buildFigMaps} from '../../cockpit/src/cockpit/figmap';

// Motion is expressed in the artist's 1086 × 1448 space. Use the handoff's
// structure tensor and relief to keep the strands attached to their own folds.
// A small continuous displacement field serves both WebGL and the CPU renderer.
export const W=96,H=128;
const unit=(x:number)=>Math.min(1,Math.max(0,x));
const smooth=(lo:number,hi:number,v:number)=>{const u=unit((v-lo)/(hi-lo));return u*u*(3-2*u)};
export function weave(art:HTMLImageElement){
 const {map,dir,lut}=buildFigMaps(art);
 const material=map.image.data as Uint8Array, axes=dir.image.data as Uint8Array;
 const field=new Uint8ClampedArray(W*H*4),stride=19;
 const v=new Float32Array(W*H*stride),used:number[]=[];
 for(let k=0;k<W*H;k++){
  const x=((k%W)+.5)/W,y=(Math.floor(k/W)+.5)/H,p=k*stride;
  const idx=(Math.floor(y*map.image.height)*map.image.width+Math.floor(x*map.image.width))*4;
  const m=material[idx+2]/255,z=material[idx+3]/255;
  const inside=smooth(.55,.98,m);
  const head=1-smooth(.43,.61,y);
  const core=Math.max(0,1-((x-.46)/.18)**2-((y-.315)/.195)**2);
  const chest=Math.exp(-(((x-.44)**2+(y-.625)**2)/.062));
  // Direction encoded at twice the angle avoids sign flips on curved fibers.
  const a=axes[idx+2]/127.5-1,b=axes[idx+3]/127.5-1;
  const len=Math.max(.42,Math.hypot(a,b));
  const tx=(1+a/len)*.5,ty=b/len*.5;
  const sx=tx*.80-ty*.60,sy=ty*.80-(1-tx)*.60;
  field.set([128,128,128,255],k*4);
  const speck=(1-smooth(.04,.37,m))*smooth(.56,.74,x)*(1-smooth(.59,.83,y));
  // A shallow, rounded skull turns around the upper neck, with a soft
  // transition into the clavicles. Carry the silhouette and its outer
  // contour together, including enough black margin for inverse sampling.
  const rx=(x-.465)*1086,ry=(y-.37)*1448;
  const skull=(1-smooth(.445,.606,y))*(1-smooth(302,408,Math.abs(rx)));
  const front=Math.max(0,1-(rx/254)**2-((ry+96)/332)**2);
  const relief=109+101*front;
  const shoulder=smooth(.44,.565,y)*(1-smooth(.565,.788,y))*(1-smooth(180,492,Math.abs(rx)));
  if(!inside&&!speck&&!m&&!skull&&!shoulder)continue;
  used.push(k);
  v.set([inside*(.98-.6*head),sx,sy,inside*chest*(x-.44)*56,inside*chest*(y-.79)*65,
    inside*core*(.55+.45*z),x*9.7-y*13+Math.sin(x*7+y*5)*1.2,
    13*x+15*y+.5*Math.sin(x*5-y*7),y*18-12*x+Math.cos(x*9+y*3),
    10*y+4*x+2.2*z+1.3*Math.sin(6*x-5*y),m*(.38+.62*z),speck,inside*chest,head,
    skull,rx,ry,relief,shoulder],p);
 }
 map.dispose();dir.dispose();lut.dispose();
 return (t:number,listen:number,heard:number,speak:number,think:number,confirm:number,opening:number,dip=0,reply=0)=>{
  const phase=t*Math.PI*2/5.6;
  const inhale=Math.sin(phase+.23*Math.sin(phase-.6))*.78+.22*Math.sin(phase*2-.35);
  const attention=listen*(.9+.1*heard);
  const yaw=4.2*Math.sin(.57*t)+2.3*Math.sin(1.11*t+.36);
  const nod=2.2*Math.cos(.91*t)-speak*2.1+confirm*7;
  const breath=inhale*.93+attention*.52+speak*.23;
  // Project a small pitch and roll about the neck into the common field.
  // The chest and base stay planted as the head inclines towards the user.
  const pitch=.056*attention+.028*think+.098*dip-.055*reply;
  const roll=-.026*attention+.023*think+.012*reply-.009*dip;
  const sinP=Math.sin(pitch),cosP=Math.cos(pitch),sinR=Math.sin(roll),cosR=Math.cos(roll);
  const reach=.017*attention;
  const offsetX=-7*attention+4*think+4*reply;
  const offsetY=8*attention+2*think-4*reply;
  for(let j=0;j<used.length;j++){
   const k=used[j],i=k*4,p=k*stride;
   const sx=v[p+1],sy=v[p+2],flow=v[p],depth=v[p+5];
   const ribbon=Math.sin(t*.80-v[p+6]),wake=Math.sin(t*.525+v[p+7]);
   const lift=Math.sin(t*1.14+v[p+8]);
   const ripple=(13.8*ribbon+8.0*wake+4.6*lift)*(1+think*.19+speak*.34-listen*.24);
   const drift=17*Math.sin(t*.52+v[p+9])+6*lift;
   const grain=v[p+11]*Math.sin(t*.86-v[p+7]);
   const skull=v[p+14],rx=v[p+15],ry=v[p+16],shoulder=v[p+18];
   const projectedY=ry*cosP+v[p+17]*sinP;
   const headX=rx*(cosR-1+reach)-projectedY*sinR+offsetX;
   const headY=rx*sinR+projectedY*cosR+ry*(reach-1)+offsetY;
   const dx=flow*(sx*drift-sy*ripple)+v[p+3]*breath+depth*yaw+grain*5+
     skull*headX+shoulder*offsetX*.52;
   const dy=flow*(sy*drift+sx*ripple)+v[p+4]*breath+depth*nod-grain*3+
     skull*headY+shoulder*(offsetY*.53+rx*roll*.3);
   const h=.5+.5*Math.cos(1.44*t+v[p+9]);
   const sheen=(h*h*h-.29)*.28+.058*lift-.05*wake;
   const emphasis=attention*(.045+.10*heard)*v[p+13]+speak*(.06+.19*Math.pow(.5+.5*Math.sin(2.8*t+v[p+9]),2))+
     think*(.02+.103*Math.cos(2.2*t-v[p+8]))+confirm*v[p+12]*.29;
   // During listening a highlight travels towards the head. The reply
   // travels the opposite way down the folds, strongest on syllables.
   const direction=.63*v[p+8]-.37*v[p+6];
   const glint=attention*heard*.31*Math.sin(direction+t*3.7)+speak*.236*Math.sin(direction-t*4.6);
   const light=v[p+10]*(sheen+emphasis+glint)+grain*.34;
   // Subpixel precision at presentation size. Only the pose moves the contour.
   field[i]=128+dx*2.2*opening;field[i+1]=128+dy*2.2*opening;
   field[i+2]=128+light*200*opening;
  }
  return field
 }
}
