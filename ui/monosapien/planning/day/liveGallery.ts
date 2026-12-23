import {threadWorld} from './lifeWorld';
import {motionAllowed} from './visualMotion';
import styles from './liveGallery.css?inline';

// Keep the original glass cards and wave backdrop intact at rest. The
// camera moves only during a turn or a visit. Records stay in the DOM.
export function liveGallery(root:HTMLElement,plates:HTMLButtonElement[],initial:number,onLoss:()=>void){
 if(!motionAllowed()||plates.length!==12)return;
 const world=threadWorld(root);
 if(!world)return;
 const {room,canvas}=world;
 const style=document.createElement('style');style.textContent=styles;room.append(style);
 let dead=false,frame=0,settled=false,inside=false,depth=0;
 let pos=initial,destination=initial,turn=0,from=0,travel=0,start=0,entry=0;
 let drawer=0,top=0,w=0,h=0,sheet:HTMLElement|undefined;
 const clamp=(x:number)=>Math.max(0,Math.min(1,x));
 const ease=(x:number)=>{x=clamp(x);return x*x*(3-2*x)};
 const resize=new ResizeObserver(()=>{measure();wake()});
 function measure(){
  w=root.clientWidth;h=root.clientHeight;
  const mobile=matchMedia('(max-width:980px)').matches;
  drawer=mobile?0:sheet?.offsetWidth||Math.min(648,Math.max(480,w*.39));
  top=mobile?Math.max(0,h-(sheet?.offsetHeight||h*.7)):0
 }
 function draw(now:number){
  if(!w||!h)return;
  if(!entry)entry=now;
  const intro=ease((now-entry)/850),t=travel?ease((now-start)/travel):1;
  depth=from+((inside?1:0)-from)*t;
  const travelX=turn*Math.sin(t*Math.PI);
  const angle=(inside?destination:pos)*Math.PI/6;
  const wave=1.1*Math.sin(angle);
  const reveal=ease((depth-.2)/.8);
  world.draw(now/1000,wave+travelX,.85+.3*reveal,9.4-2*intro-5.2*depth,-wave*.5-travelX,angle);
  // At rest the original overview's fine strands show through.
  room.style.opacity=String(Math.max(depth,1-intro)*.93);
  if(inside&&sheet?.isConnected){
   const heroWidth=drawer?Math.min((w-drawer)*.86,h*.81):Math.min(w*.92,top*1.94);
   const st=sheet.style;
   st.setProperty('--artX',((w-drawer*reveal)/2+travelX*32)+'px');
   st.setProperty('--artY',((drawer?h*.46:top/2)*reveal+h*.44*(1-reveal))+'px');
   st.setProperty('--artW',heroWidth*(.74+.26*reveal)+'px');
   st.setProperty('--artIn',String(ease((depth-.34)/.66)));
   st.setProperty('--roomIn',String(ease((depth-.25)/.75)))
  }
  if(t===1&&intro===1){
   settled=true;
   if(inside)root.classList.add('brWorldInside');
   else root.classList.remove('brWorldReturning')
  }
 }
 function tick(now:number){
  frame=0;if(dead||document.hidden)return;
  try{draw(now)}catch{lost();return}
  if(!settled)wake()
 }
 function wake(){
  settled=false;
  if(!frame&&!dead&&!document.hidden)frame=requestAnimationFrame(tick)
 }
 function aim(n:number){
  pos=n;
  if(!inside&&(!settled||depth>0))wake()
 }
 function enter(n:number,panel:HTMLElement){
  if(dead)return;
  if(sheet)resize.unobserve(sheet);
  sheet=panel;measure();resize.observe(panel);
  const swap=inside&&n!==destination;
  const diff=n-(inside?destination:pos);
  turn=Math.sign(diff-Math.round(diff/12)*12)*.72;
  destination=n;start=performance.now();from=swap?.85:depth;travel=swap?430:Math.max(330,930*(1-depth));
  inside=true;
  root.classList.remove('brWorldInside','brWorldReturning');
  root.classList.add('brWorldEntering');panel.classList.add('roomSheet');
  wake()
 }
 function back(){
  if(sheet)resize.unobserve(sheet);
  sheet=undefined;pos=destination;start=performance.now();from=depth;turn=0;
  travel=Math.max(220,630*depth);inside=false;
  root.classList.remove('brWorldEntering','brWorldInside');root.classList.add('brWorldReturning');
  wake()
 }
 function lost(){if(!dead){dispose();onLoss()}}
 function dispose(){
  if(dead)return;
  dead=true;cancelAnimationFrame(frame);resize.disconnect();
  document.removeEventListener('visibilitychange',wake);
  canvas.removeEventListener('webglcontextlost',lost);
  root.classList.remove('brWorld','brWorldEntering','brWorldInside','brWorldReturning');
  world.dispose()
 }
 try{
  root.classList.add('brWorld');measure();resize.observe(root);
  canvas.addEventListener('webglcontextlost',lost);
  document.addEventListener('visibilitychange',wake);
  draw(performance.now());wake()
 }catch(error){dispose();throw error}
 return {aim,enter,back,dispose}
}
