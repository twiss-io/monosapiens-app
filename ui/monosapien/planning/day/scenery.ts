// Perspective projection of a cloth surface. Each strand is one section at
// a constant depth. The viewpoint travels much less than the rolling folds.
export function mountScenery(host:HTMLElement):void {
 const stage=document.createElement('div');
 stage.className='scenery';
 stage.setAttribute('aria-hidden','true');
 const surface=document.createElement('canvas');
 stage.append(surface);
 host.prepend(stage);
 const c=surface.getContext('2d');
 if(!c)return;
 const phone=host.parentElement!;
 let sound=0,volume=0,direction=0,phase=0,previousTime=0;
 host.addEventListener('voicelevel',(ev:CustomEvent<number>)=>{sound=Math.max(sound,Math.min(1,ev.detail))});
 const still=matchMedia('(prefers-reduced-motion: reduce)');
 let width=0,height=0,frame=0,last=0,elapsed=0;
 let lookX=0,lookY=0,targetX=0,targetY=0;
 function draw(c:CanvasRenderingContext2D,t:number){
  c.clearRect(0,0,width,height);
  const {sin,cos}=Math;
  const compact=width<980;
  const voice=phone.dataset.voice;
  const target=voice==='listen'?-1:voice==='speak'?1:0;
  direction+=(target-direction)*.14;
  phase+=direction*3*Math.min(.13,t-previousTime);previousTime=t;
  volume+=(Math.sqrt(sound)-volume)*(volume<sound?.48:.22);
  const speaking=Math.abs(direction);
  sound*=.35;
  const rows=compact?56:76,steps=Math.min(224,Math.max(92,Math.ceil(width/8)));
  const eyeX=.013*sin(t*.21)+.009*lookX;
  const eyeY=.009*cos(t*.26)+.008*lookY;
  const drift=.024*sin(.21*t);
  function projectY(x:number,z:number){
   const u=x*(compact?.65:1);
   const lift=.185*cos(6.3*u+2.8*z+.19*t)
      +.088*sin(11.8*u-3.45*z-.23*t)
      +.039*cos(18.6*u+4*z+.18*t);
   // The wavefront gathers at the shoulders on input and travels outward
   // during playback. Interpolate through quiet rather than flipping phase.
   const flank=Math.sqrt(.025+u*u);
   const ripple=speaking*(.023+volume*.185)*cos(17*flank+2.55*z-phase);
   return height*(.12+(.97+eyeY-lift*.9+ripple)/z);
  }
  // Reflected light follows the surface rather than the edges of the screen.
  const flare=c.createRadialGradient(0,0,0,0,0,1);
  flare.addColorStop(0,'#d2d9e022');
  flare.addColorStop(.24,'#b3bac112');
  flare.addColorStop(1,'#92979d00');
  c.fillStyle=flare;
  c.globalAlpha=1;
  for(const side of [-1,1]){
   c.save();
   const z=1.72,x=side*(compact?.42:.21)*z;
   c.translate(width*(.5+(x-eyeX)/z),projectY(x,z));
   c.rotate(.14*side*cos(t*.17));
   c.scale(width*.21,height*.25);
   c.fillRect(-1,-1,2,2);
   c.restore();
  }
  // Keep the text rails in shadow. A narrow glint moves over the flanks.
  const light=c.createLinearGradient(0,0,width,0);
  light.addColorStop(0,'#d1d8df');
  light.addColorStop(.087+drift,compact?'#c2c4c7cc':'#c2c4c740');
  light.addColorStop(.225+drift,compact?'#d8dbdd9c':'#d8dbdd35');
  light.addColorStop(.302+drift,'#f0f6fc');
  light.addColorStop(.5,'#bfc6cd75');
  light.addColorStop(.67+drift,'#d1d8df');
  light.addColorStop(.8+drift,compact?'#d6d9ddac':'#d6d9dd30');
  light.addColorStop(.92+drift,compact?'#d6dde4ce':'#d6dde444');
  light.addColorStop(1,'#e8eef4');
  c.strokeStyle=light;
  for(let j=0;j<=rows;j++){
   const f=j/rows,z=2.65-1.63*f;
   const glint=Math.pow(.5+.5*cos(11*f-.33*t),6);
   c.globalAlpha=(.173+.24*glint+speaking*(.07+.26*volume))*(.29+.71*sin(Math.PI*f))*(1-.72*f*f);
   c.lineWidth=.58+.24*f;
   c.beginPath();
   for(let k=0;k<=steps;k++){
    const x=(k/steps-.5)*1.06*z;
    c.lineTo(width*(.5+(x-eyeX)/z),projectY(x,z));
   }
   c.stroke();
  }
 }
 const paused=()=>document.hidden||host.inert||phone.classList.contains('inArrival');
 function tick(now:number){
  frame=0;
  if(!host.isConnected||paused())return;
  if(!last||now-last>=46){
   const dt=last?Math.min((now-last)/1000,.125):0;
   elapsed+=dt;last=now;
   const ease=1-Math.exp(-2.1*dt);
   lookX+=(targetX-lookX)*ease;
   lookY+=(targetY-lookY)*ease;
   draw(c!,elapsed);
  }
  if(!still.matches)frame=requestAnimationFrame(tick);
 }
 function sync(){
  cancelAnimationFrame(frame);
  last=frame=0;
  if(!paused()&&width&&height)frame=requestAnimationFrame(tick);
 }
 new ResizeObserver(([box])=>{
  width=box.contentRect.width;
  height=box.contentRect.height;
  const scale=Math.min(2,devicePixelRatio||1,Math.sqrt(950000/(width*height)));
  surface.width=Math.round(width*scale);
  surface.height=Math.round(height*scale);
  c.setTransform(scale,0,0,scale,0,0);
  sync();
 }).observe(stage);
 const observer=new MutationObserver(sync);
 observer.observe(host,{attributes:true,attributeFilter:['inert']});
 observer.observe(phone,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync);
 still.addEventListener('change',sync);
 host.addEventListener('pointermove',ev=>{
  if(still.matches||ev.pointerType!=='mouse')return;
  targetX=2*ev.clientX/innerWidth-1;
  targetY=2*ev.clientY/innerHeight-1;
 },{passive:true});
 host.addEventListener('pointerleave',()=>{targetX=targetY=0});
}
