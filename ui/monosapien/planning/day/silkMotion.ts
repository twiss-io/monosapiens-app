import {buildFigMaps} from '../../cockpit/src/cockpit/figmap';
import type {Expression} from './expressions';

// Motion is expressed in the artist's 1086 × 1448 space. Use the handoff's
// structure tensor and relief to keep the strands attached to their own folds.
// A small continuous displacement field serves both WebGL and the CPU renderer.
export const W=96,H=128;
const unit=(x:number)=>Math.min(1,Math.max(0,x));
const smooth=(lo:number,hi:number,v:number)=>{const u=unit((v-lo)/(hi-lo));return u*u*(3-2*u)};
export function weave(art:HTMLImageElement){
 const {map,dir,lut}=buildFigMaps(art);
 const material=map.image.data as Uint8Array, axes=dir.image.data as Uint8Array;
 const field=new Uint8ClampedArray(W*H*4),stride=27;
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
  // Precompute the stationary parts of the moving silk. This keeps the
  // extra lighting and 3-axis projection inside the existing frame budget.
  const one=x*9.7-y*13+Math.sin(x*7+y*5)*1.2;
  const two=13*x+15*y+.5*Math.sin(x*5-y*7);
  const three=y*18-12*x+Math.cos(x*9+y*3);
  const four=10*y+4*x+2.2*z+1.3*Math.sin(6*x-5*y);
  const direction=.63*three-.37*one;
  const seam=y+.16*Math.abs(x-.46)+.041*Math.sin(four)+.06*(1-z);
  v.set([inside*(.98-.6*head),sx,sy,inside*chest*(x-.44)*56,inside*chest*(y-.79)*65,
    inside*core*(.55+.45*z),Math.sin(one),Math.sin(two),Math.sin(three),Math.sin(four),
    m*(.38+.62*z),speck,inside*chest,head,skull,rx,ry,relief,shoulder,
    Math.cos(one),Math.cos(two),Math.cos(three),Math.cos(four),
    Math.cos(direction),Math.sin(direction),seam,inside*(.45+.55*z)],p);
 }
 map.dispose();dir.dispose();lut.dispose();
 return (t:number,listen:number,heard:number,speak:number,think:number,confirm:number,opening:number,dip:number,reply:number,pose:Expression)=>{
  const phase=t*Math.PI*2/5.6;
  const inhale=Math.sin(phase+.23*Math.sin(phase-.6))*.78+.22*Math.sin(phase*2-.35);
  const attention=listen*(.9+.1*heard);
  const yaw=4.2*Math.sin(.57*t)+2.3*Math.sin(1.11*t+.36);
  const nod=2.2*Math.cos(.91*t)-speak*2.1+confirm*7;
  const breath=inhale*.93+attention*.52+speak*.23+pose.breath;
  // Rotate around the upper neck in the artist's shallow 3D relief. The
  // skull turns first and the clavicles follow. Keep the base planted.
  const pitch=.056*attention+.028*think+.098*dip-.055*reply+pose.pitch;
  const roll=-.022*attention+.023*think+.012*reply-.009*dip+pose.tilt;
  const sinY=Math.sin(pose.turn),cosY=Math.cos(pose.turn);
  const sinP=Math.sin(pitch),cosP=Math.cos(pitch),sinR=Math.sin(roll),cosR=Math.cos(roll);
  const reach=.017*attention;
  const offsetX=-7*attention+4*think+4*reply;
  const offsetY=8*attention+2*think-4*reply;
  const s1=Math.sin(.8*t),c1=Math.cos(.8*t),s2=Math.sin(.525*t),c2=Math.cos(.525*t);
  const s3=Math.sin(1.14*t),c3=Math.cos(1.14*t),s4=Math.sin(.52*t),c4=Math.cos(.52*t);
  const s5=Math.sin(.86*t),c5=Math.cos(.86*t),s6=Math.sin(1.44*t),c6=Math.cos(1.44*t);
  const s7=Math.sin(2.8*t),c7=Math.cos(2.8*t),s8=Math.sin(2.2*t),c8=Math.cos(2.2*t);
  const inward=attention*heard*.31,outward=speak*.236;
  const tintX=inward*Math.sin(3.7*t)-outward*Math.sin(4.6*t);
  const tintY=inward*Math.cos(3.7*t)+outward*Math.cos(4.6*t);
  for(let j=0;j<used.length;j++){
   const k=used[j],i=k*4,p=k*stride;
   const sx=v[p+1],sy=v[p+2],flow=v[p],depth=v[p+5];
   const ribbon=s1*v[p+19]-c1*v[p+6],wake=s2*v[p+20]+c2*v[p+7];
   const lift=s3*v[p+21]+c3*v[p+8];
   const ripple=(13.8*ribbon+8.0*wake+4.6*lift)*(1+think*.19+speak*.34-listen*.24);
   const drift=17*(s4*v[p+22]+c4*v[p+9])+6*lift;
   const grain=v[p+11]*(s5*v[p+20]-c5*v[p+7]);
   const skull=v[p+14],rx=v[p+15],ry=v[p+16],shoulder=v[p+18];
   const projectedX=rx*cosY+v[p+17]*sinY;
   const projectedY=ry*cosP+(v[p+17]*cosY-rx*sinY)*sinP;
   const headX=projectedX*cosR-projectedY*sinR+rx*(reach-1)+offsetX;
   const headY=projectedX*sinR+projectedY*cosR+ry*(reach-1)+offsetY;
   const dx=flow*(sx*drift-sy*ripple)+v[p+3]*breath+depth*yaw+grain*5+
     skull*headX+shoulder*(offsetX*.52+pose.turn*58);
   const dy=flow*(sy*drift+sx*ripple)+v[p+4]*breath+depth*nod-grain*3+
     skull*headY+shoulder*(offsetY*.53+rx*roll*.3);
   const h=.5+.5*(c6*v[p+22]-s6*v[p+9]);
   const sheen=(h*h*h-.29)*.28+.058*lift-.05*wake;
   const bright=.5+.5*(s7*v[p+22]+c7*v[p+9]);
   const emphasis=attention*(.045+.10*heard)*v[p+13]+speak*(.06+.19*bright*bright)+
     think*(.02+.103*(c8*v[p+21]+s8*v[p+8]))+confirm*v[p+12]*.29;
   // During listening a highlight travels towards the head. The reply
   // travels the opposite way down the folds, strongest on syllables.
   const glint=tintX*v[p+23]+tintY*v[p+24];
   const dist=v[p+25]-pose.wave;
   const pass=pose.strength*.43*Math.max(0,1-dist*dist*46)**2;
   const turnLight=pose.turn*rx*.005*skull;
   const light=v[p+10]*(sheen+emphasis+glint)+grain*.34+v[p+26]*(pass+turnLight);
   // Subpixel precision at presentation size. Only the pose moves the contour.
   field[i]=128+dx*2.2*opening;field[i+1]=128+dy*2.2*opening;
   field[i+2]=128+light*200*opening;
  }
  return field
 }
}
