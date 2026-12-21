// A folded surface surrounds the actual woven portrait. Project two sheets
// through a moving perspective camera. Threads converge towards the shoulders.
export function encounter(canvas:HTMLCanvasElement,still:boolean){
 const c=canvas.getContext('2d',{alpha:true});
 let width=0,height=0,frame=0,last=0,started=0,voice=0,level=0,destroyed=false,progress=0;
 const {sin,cos,exp,PI}=Math;
 function paint(ms:number){
  if(!c||destroyed||!width||!height)return;
  if(!started)started=ms;
  const t=still?5.6:(ms-started)/1000;
  level+=(voice-level)*.26;voice*=.48;
  const f=Math.min(1,t/2.85),arrive=1-(1-f)**3;
  progress+=(arrive-progress)*(still?1:.24);
  const tall=height>width;
  const w=width,h=height;
  const centre=tall?.485:.49;
  c.clearRect(0,0,w,h);
  c.globalCompositeOperation='source-over';
  for(const side of [-1,1]){
   const a=side*.41+t*.17;
   const rows=tall?62:89,steps=tall?75:120;
   const glow=c.createLinearGradient(w/2,0,side<0?0:w,0);
   glow.addColorStop(0,'#a6988b00');glow.addColorStop(.22,'#edd4bba3');
   glow.addColorStop(.38+.055*sin(a),'#fff3e5');glow.addColorStop(.68,'#c8bcadbb');
   glow.addColorStop(.85+.065*cos(a),'#e3d4c7');glow.addColorStop(1,'#b3aca1a3');
   c.strokeStyle=glow;
   for(let j=0;j<=rows;j++){
    const depth=j/rows,phase=depth*PI;
    const crest=.5+.5*cos(phase*3.4-t*.62+side*.83);
    const flare=exp(-((depth-(.9-.76*progress))**2)/.0018);
    c.globalAlpha=(.075+.28*crest**3+.1*level+.21*flare)*(.14+.86*sin(phase))*(.27+.73*progress);
    c.lineWidth=(.56+depth*.32)*(tall?.86:1);
    c.beginPath();
    for(let k=0;k<=steps;k++){
     const u=k/steps;
     const z=1.24-depth*.42+.14*sin(5.4*u+a+phase);
     const x=side*(u*1.49+.055*sin(3*u+a)*depth)/z;
     const taper=1-exp(-x*x*4);
     const drape=.079*sin(u*7.1+.43*side+.6*sin(.38*t)-depth*2.6)
        +.087*sin(3.9*u+depth*4.2-.24*t+.45*side)+.045*cos(12*u-2.5*depth+.27*t)
        +.012*sin(u*16-3*t)*level;
     const rise=(.56-depth)*(.44+.14*cos(4*u+.25*t));
     const y=centre+.026+(taper*(rise+drape-.075*(1-progress))+.013*sin(4*u+phase*2+a))/z;
     c.lineTo(w*(.5+.51*x),h*y);
    }
    c.stroke()
   }
  }
  c.globalAlpha=1;
 }
 function tick(t:number){
  frame=0;
  if(document.hidden||destroyed)return;
  if(!last||t-last>31){last=t;paint(t)}
  if(!still)frame=requestAnimationFrame(tick)
 }
 function resume(){if(!frame&&!destroyed){last=0;frame=requestAnimationFrame(tick)}}
 const ro=new ResizeObserver(([elem])=>{
  width=elem.contentRect.width;height=elem.contentRect.height;
  const d=Math.min(2,devicePixelRatio||1,Math.sqrt(1500000/Math.max(1,width*height)));
  canvas.width=Math.round(width*d);canvas.height=Math.round(height*d);c?.setTransform(d,0,0,d,0,0);resume()
 });
 ro.observe(canvas);document.addEventListener('visibilitychange',resume);
 return {feed:(v:number)=>voice=v,stop:()=>{destroyed=true;cancelAnimationFrame(frame);ro.disconnect();document.removeEventListener('visibilitychange',resume)}}
}
