// The opening travels through projected threads and lands on the same, live
// portrait that stays with the person through setup and into conversation.
import {guideVoice,hasGuideVoice,type GuidePlayer} from './guideVoice';
import {motionAllowed} from './visualMotion';
import {pulse,spokenReplies} from './feedback';

const {sin,cos,exp,PI}=Math;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
function ramp(t:number,a:number,b:number){const f=clamp((t-a)/(b-a));return f*f*(3-2*f)}
const peak=(v:number)=>exp(-v*v);
const muteKey='ms.introduction.sound';
// The closing sentence works on its own, without the 13-second preamble.
const greeting='It’s good to finally meet you.';
const offset=13.32,length=2.95;
const revealSeconds=3.32;

export function awakening(home:HTMLElement,output:(level:number)=>void,pause:(paused:boolean)=>void){
 const stage=document.getElementById('dcStage')!,silk=document.getElementById('silk')!;
 const fallback=document.getElementById('fallback')!;
 const art=(window as any).pictures;
 let stop:((land:boolean)=>void)|undefined,playing=false;
 let context:AudioContext|null=null,analyser:AnalyserNode|undefined;
 let sound=spokenReplies();
 try{if(localStorage.getItem(muteKey)==='off')sound=false}catch{}
 let player:GuidePlayer|undefined,epoch=0,voicing=false;
 let encoded:ArrayBuffer|undefined;
 function quiet(){
  epoch++;voicing=false;player?.cancel();player=undefined;
  const c=context;context=null;analyser=undefined;output(0);
  if(c)void c.close().catch(()=>{})
 }
 // Use an explicit or enhanced local voice when available. On Macs with
 // basic speech only, play the same recorded narrator as the tour.
 function score(seconds=0){
  quiet();
  if(!sound||document.hidden||seconds>=length)return;
  const token=epoch;
  let decoded:Promise<AudioBuffer>|undefined;
  try{
   if(encoded&&window.AudioContext){
    const c=context=new AudioContext();
    decoded=Promise.all([c.resume(),c.decodeAudioData(encoded.slice(0))]).then(([,buffer])=>buffer);
    void decoded.catch(()=>{})
   }
  }catch{/* Browser audio can be blocked independently of local speech. */}
  function recorded(){
   if(token!==epoch)return;
   const c=context;
   if(!c||!decoded){quiet();return}
   voicing=true;
   void decoded.then(buffer=>{
    if(token!==epoch||document.hidden||context!==c)return;
    const source=c.createBufferSource();
    source.buffer=buffer;analyser=c.createAnalyser();analyser.fftSize=256;
    source.connect(analyser);analyser.connect(c.destination);
    source.onended=()=>{if(token===epoch)quiet()};
    source.start(0,offset+seconds,length-seconds)
   }).catch(()=>{if(token===epoch)quiet()})
  }
  if(hasGuideVoice()){
   voicing=true;
   player=guideVoice(greeting,{
    failed:recorded,
    end:()=>{if(token===epoch)quiet()}
   });
   if(player)return
  }
  recorded()
 }
 let begin:((point:MouseEvent)=>void)|undefined,unmute:(()=>void)|undefined;
 function prepare(arrive:(from?:DOMRect)=>void){
  stop?.(false);
  if(!motionAllowed())return;
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const c=ctx,controller=new AbortController(),{signal}=controller;
  const caption=document.getElementById('arrivalCaption')!,title=document.getElementById('arrivalTitle')!;
  const seal=document.getElementById('wakeSeal')!;
  const resume=document.getElementById('wakeResume')!;
  let pausedAt=0;
  const next=document.getElementById('arrivalNext') as HTMLButtonElement,step=document.getElementById('arrivalSteps')!;
  // Keep audio unlock in the tap, and base64 conversion outside its frame.
  if(!encoded&&art.encounter)try{
   const raw=atob(art.encounter),bytes=new Uint8Array(raw.length);
   for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   encoded=bytes.buffer
  }catch{/* The visual introduction is always usable. */}
  const wire=new Image();wire.className='wakeContour';wire.alt='';wire.decoding='async';wire.src=art.wire;
  void wire.decode().catch(()=>{});
  canvas.id='wakeThread';canvas.setAttribute('aria-hidden','true');
  home.append(canvas);
  let w=0,h=0,unit=0,raf=0,last=0,watch=0,origin=0,idleTime=0,startedAt=performance.now();
  let anchorX=0,anchorY=0,sx=0,sy=0,dx=0,dy=0,px=0,py=0;
  let locked=false,unveiled=false,ended=false;
  const samples=new Float32Array(256);
  const ro=new ResizeObserver(resize);
  function resize(){
   if(ended)return;
   const r=home.getBoundingClientRect();
   if(!r.width||!r.height)return;
   w=r.width;h=r.height;unit=Math.min(w,h);
   const d=Math.min(2,devicePixelRatio||1,Math.sqrt(900000/w/h));
   if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0)
   }
   if(playing&&!unveiled){
    stage.style.transform='';
    const [iw,ih]=fallback.style.backgroundSize.split(' ').map(parseFloat);
    const [ox,oy]=fallback.style.backgroundPosition.split(' ').map(parseFloat);
    const box=stage.getBoundingClientRect();
    const vis=silk.getBoundingClientRect();
    if(iw&&ih)wire.style.cssText='width:'+iw+'px;height:'+ih+'px;left:'+ox+'px;top:'+oy+'px';
    anchorX=vis.left-r.left+(ox+iw*.48||vis.width*.5);
    anchorY=vis.top-r.top+(oy+ih*.63||vis.height*.63);
    stage.style.transformOrigin=(anchorX+r.left-box.left)+'px '+(anchorY+r.top-box.top)+'px';
   }
  }
  function finish(land:boolean){
   if(ended)return;
   const from=land&&playing?document.getElementById('visual')?.getBoundingClientRect():undefined;
   ended=true;playing=false;stop=begin=unmute=undefined;quiet();
   controller.abort();cancelAnimationFrame(raf);clearTimeout(watch);ro.disconnect();
   canvas.remove();wire.remove();stage.style.transform='';stage.style.transformOrigin='';
   home.classList.remove('wakePaused');home.style.removeProperty('--seal');
   resume.hidden=true;
   home.style.removeProperty('--birth');home.style.removeProperty('--tracing');
   home.classList.remove('wakeActive','wakeWaiting');pause(false);
   if(land)arrive(from)
  }
  stop=finish;
  function glint(x:number,y:number,size:number,flat:number,power:number,blue=false){
   if(power<.002||!size)return;
   const g=c.createRadialGradient(0,0,0,0,0,size);
   g.addColorStop(0,'#fffffa');g.addColorStop(.065,blue?'#daf3ffed':'#fff3ddec');
   g.addColorStop(.23,blue?'#a9cde8a0':'#fccd92a1');g.addColorStop(.54,blue?'#98aabb28':'#e6a86d30');g.addColorStop(1,'#efe2cc00');
   c.save();c.globalAlpha=clamp(power);c.translate(x,y);c.scale(1,flat);c.fillStyle=g;c.fillRect(-size,-size,2*size,2*size);c.restore()
  }
  // Two families of filaments share one focal point. The slope is driven by
  // the pointer, while the crest travels independently along each strand.
  function filament(t:number,p:number){
   const fade=1-ramp(p,.38,1.29);if(!fade)return;
   const zoom=1+2.7*ramp(p,0,1.25);
   const x=w*.5+unit*.057*px,y=h*.438+unit*.046*py;
   seal.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+(1-.87*ramp(p,0,.58))+')';
   home.style.setProperty('--seal',String(1-ramp(p,.03,.48)));
   const beat=.65+.19*sin(t*2.14)+.8*peak((p-.12)/.09);
   for(let side=-1;side<2;side+=2){
    const gradient=c.createLinearGradient(x,y,x+side*w*.53,y);
    gradient.addColorStop(0,'#fff3d8');gradient.addColorStop(.19,'#eed6b2');
    gradient.addColorStop(.48,'#c4c8cd');gradient.addColorStop(.79,'#8a8889a4');gradient.addColorStop(1,'#61697300');
    c.strokeStyle=gradient;
    for(let j=0;j<35;j++){
     const f=j/34-.5,a=f*PI*1.3+side*.4+t*.44;
     c.globalAlpha=fade*(j===18?.84:.07+.27*peak(f*4+.74*sin(a)));
     c.lineWidth=j===18?1.15:.53;c.beginPath();
     for(let k=0;k<=46;k++){
      const v=k/46,u=v*(.75+.2*f),z=1/(1-.32*v*cos(a+u*4));
      const wave=(.21*sin(5*u+a+side*.49)+f*.52*cos(4*u-t*.43)+.074*cos(10*u-t*.45+f*2.8))*u;
      const Y=unit*(wave+u*(side*py*.14-.039))*z*zoom;
      c.lineTo(x+side*v*w*.685*z*zoom,y+Y);
     }
     c.stroke()
    }
   }
   glint(x,y,unit*.29,1,fade*(.14+.04*beat));glint(x,y,unit*.112,.92,fade*beat);
   glint(x,y,unit*.41,.009,fade*beat,true);glint(x,y,unit*.027,1,fade*1.3);
   c.globalAlpha=fade;c.fillStyle='#fffcf1';c.beginPath();c.arc(x,y,Math.max(2.35,unit*.005)*zoom,0,PI*2);c.fill();
   if(p>0&&p<.64){
    const v=ramp(p,0,.51),xx=sx+(x-sx)*v,yy=sy+(y-sy)*v;
    c.beginPath();c.lineWidth=.72;c.strokeStyle='#fff0d0';c.globalAlpha=(1-v)*.57;
    c.moveTo(sx,sy);c.quadraticCurveTo(xx+sin(v*PI)*29,yy,xx,yy);c.stroke();glint(xx,yy,48,1,1-ramp(p,.41,.63))
   }
  }
  // A forward-moving camera inside a twisted textile. The warp and the
  // short transverse stitches use the same perspective projection.
  function weave(t:number){
   const visible=ramp(t,.16,.93)*(1-ramp(t,2.78,4.03));if(!visible)return;
   const push=ramp(t,.15,2.41),open=ramp(t,1.94,3.87);
   const cx=w*(.5+.057*sin(t*2)*push*(1-open)),cy=h*(.438+.048*sin(t*2.7)*push);
   const sweep=push*2.44+t*.28;
   const path=(a:number,v:number)=>{
    const d=v+sweep,b=a+1.03*sin(d*1.16)+d*.31;
    const fold=.81+.19*sin(a*3-d*2)+.066*cos(a*7+d);
    const radius=unit*((.44/(v+.21))+.74*open)*fold;
    c.lineTo(cx+radius*(cos(b)*1.26+.32*sin(3*d)),cy+radius*(sin(b)+.16*cos(4*d)));
   };
   for(let j=0;j<76;j++){
    const a=j*2*PI/76;
    c.beginPath();c.strokeStyle=j%7===0?'#c1dcf3':j%3===0?'#fff4df':'#d9c3ae';
    c.globalAlpha=visible*(.1+.36*peak(2.5*sin(a*2-t*2.2)));
    c.lineWidth=j%8===0?1.23:.56;
    for(let k=0;k<=38;k++)path(a,.012+k*k*.00372);
    c.stroke()
   }
   for(let j=0;j<36;j++){
    const v=(j/8.4+5.3-sweep)%(36/8.4);
    if(v>=2.81)continue;
    c.strokeStyle='#ebdac8';c.lineWidth=.56;
    c.globalAlpha=visible*(.04+.18*peak((v-.29)*3))*(1-ramp(v,1.38,2.81));
    c.beginPath();
    for(let k=0;k<=48;k++)path(k*PI/24,v);
    c.stroke()
   }
   const strike=peak((t-2.1)/.138);
   glint(cx,cy,unit*(.33+strike*.58),.94,visible*(.35+strike*.59));
   glint(cx,cy,w*.68,.013,visible*(.45+strike*.45),true)
  }
  function draw(now:number){
   if(ended||document.hidden||pausedAt)return;
   const dt=Math.max(0,now-origin)/1000;
   const t=playing?dt*1.5:0;
   if(playing&&(!motionAllowed()||dt>=revealSeconds&&(!voicing||dt>=5.4))){finish(true);return}
   if(playing&&t>4.52&&!unveiled){
    unveiled=true;canvas.style.visibility='hidden';wire.remove();
    stage.style.transform='';home.style.setProperty('--birth','1')
   }
   if(t<=4.52){
    const follow=last?1-Math.exp(-Math.max(0,now-last)/125):1;
    px+=(dx-px)*follow;py+=(dy-py)*follow;
    c.clearRect(0,0,w,h);c.globalCompositeOperation='lighter';
    filament(playing?idleTime+t:(now-startedAt)/1000,t);weave(t);
    if(playing){
     const enter=ramp(t,1.94,3.96);
     const scale=1+1.87*(1-ramp(t,2,4.37));
     stage.style.transform='translate3d('+((w*.5-anchorX)*(scale-1)*.53)+'px,'+((h*.46-anchorY)*(scale-1)*.53)+'px,0) scale('+scale+')';
     home.style.setProperty('--birth',String(enter));
     home.style.setProperty('--tracing',String(ramp(t,1.72,2.51)*(1-ramp(t,2.68,3.93))));
     const spark=peak((t-3.67)/.224);
     glint(anchorX,anchorY,w*.52,.009,spark*.78,true);
     glint(anchorX,anchorY,unit*.43,.9,spark*.3)
    }
   }
   if(playing){
    if(t>=1.68&&!locked){locked=true;pause(false);pulse('ready')}
    const fade=ramp(dt,0,.28);
    caption.style.opacity=String(fade);
    let level=0;
    if(analyser){
     analyser.getFloatTimeDomainData(samples);
     let power=0;for(const x of samples)power+=x*x;
     level=clamp(Math.sqrt(power/samples.length)*5.8)
    }else if(voicing)level=.17*fade*(1+sin(t*9));
    output(level);
    step.style.setProperty('--elapsed',String(clamp(dt/revealSeconds)))
   }
   last=now;raf=requestAnimationFrame(draw)
  }
  begin=point=>{
   if(playing)return;
   if(!motionAllowed()||document.hidden){finish(true);return}
   playing=true;origin=performance.now();idleTime=(origin-startedAt)/1000;
   canvas.id='wakeFilm';
   const r=home.getBoundingClientRect();
   sx=point.detail?point.clientX-r.left:w*.5;sy=point.detail?point.clientY-r.top:h*.438;
   home.classList.replace('wakeWaiting','wakeActive');
   title.hidden=true;next.disabled=true;silk.append(wire);
   caption.textContent=greeting;
   resize();score();pulse('open');
   unmute=()=>{if(!pausedAt)score((performance.now()-origin)/1000)};
   const forward=document.getElementById('arrivalForward')!;
   forward.hidden=false;forward.focus({preventScroll:true});
   watch=window.setTimeout(()=>finish(true),6000);
  };
  home.classList.add('wakeWaiting');pause(true);
  home.addEventListener('pointermove',ev=>{
   if(!playing){const r=home.getBoundingClientRect();dx=clamp((ev.clientX-r.left)/w)*2-1;dy=clamp((ev.clientY-r.top)/h)*2-1}
  },{signal});
  home.addEventListener('pointerleave',()=>{dx=dy=0},{signal});
  home.addEventListener('click',ev=>{
   if(ev.composedPath().some(n=>n instanceof Element&&n.matches('button,[data-act]')))return;
   if(!playing)begin?.(ev)
  },{signal});
  document.addEventListener('visibilitychange',()=>{
   cancelAnimationFrame(raf);
   if(playing&&document.hidden&&!pausedAt){
    pausedAt=performance.now();quiet();clearTimeout(watch);home.classList.add('wakePaused');resume.hidden=false;
   }else if(!document.hidden&&!pausedAt)raf=requestAnimationFrame(draw)
  },{signal});
  resume.addEventListener('click',()=>{
   if(!pausedAt||ended)return;
   origin+=performance.now()-pausedAt;pausedAt=0;
   resume.hidden=true;home.classList.remove('wakePaused');resize();
   if(sound)unmute?.();raf=requestAnimationFrame(draw);
   watch=window.setTimeout(()=>finish(true),Math.max(900,6000-(performance.now()-origin)))
  },{signal});
  ro.observe(home);resize();raf=requestAnimationFrame(draw)
 }
 return {prepare,play:(event:MouseEvent,arrive:()=>void)=>{if(begin)begin(event);else arrive()},
  advance:()=>stop?.(true),cancel:()=>stop?.(false),quiet,active:()=>playing,enabled:()=>sound,toggle(){
   sound=!sound;if(!sound)quiet();else unmute?.();
   try{localStorage.setItem(muteKey,sound?'on':'off')}catch{}
  }}
}
