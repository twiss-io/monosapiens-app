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
const lines=[
 [5.31,8.19,'We’ve been talking all your life.'],
 [8.45,12.49,'In those quiet moments, when you talk to yourself.'],
 [13.4,16.07,'It’s good to finally meet you.']
] as const;

export function awakening(home:HTMLElement,output:(level:number)=>void){
 const stage=document.getElementById('dcStage')!,silk=document.getElementById('silk')!;
 const fallback=document.getElementById('fallback')!;
 const art=(window as any).pictures;
 let stop:((land:boolean)=>void)|undefined,playing=false;
 let context:AudioContext|null=null,analyser:AnalyserNode|undefined;
 let sound=spokenReplies();
 try{if(localStorage.getItem(muteKey)==='off')sound=false}catch{}
 let player:GuidePlayer|undefined,voiceTimer=0;
 function quiet(){
  clearTimeout(voiceTimer);player?.cancel();player=undefined;
  const c=context;context=null;analyser=undefined;output(0);
  if(c)void c.close().catch(()=>{})
 }
 function score(origin:number,resume=false){
  if(!sound||!window.AudioContext||document.hidden||!art.encounter)return;
  try{
   quiet();
   const c=context=new AudioContext();
   const bytes=Uint8Array.from(atob(art.encounter),v=>v.charCodeAt(0));
   Promise.all([c.decodeAudioData(bytes.buffer),c.resume()]).then(([buffer])=>{
    if(context!==c)return;
    const delay=(performance.now()-origin)/1000;
    if((!resume&&delay>.9)||delay>=buffer.duration||document.hidden){quiet();return}
    const src=c.createBufferSource();
    src.buffer=buffer;analyser=c.createAnalyser();analyser.fftSize=256;
    src.connect(analyser);analyser.connect(c.destination);
    // Preserve the opening score, then use the same installed voice as Chat.
    // If the device has no usable speaker the full recorded track still works.
    if(!hasGuideVoice()){
     src.onended=()=>{if(c===context)quiet()};src.start(0,delay);return
    }
    if(delay<5.25)src.start(0,delay,5.25-delay);
    const schedule=(n:number)=>{
     if(context!==c||n>=lines.length)return;
     const [from,,text]=lines[n];
     const fallback=()=>{
      if(context!==c||document.hidden)return;
      const track=c.createBufferSource();track.buffer=buffer;track.connect(analyser!);
      track.start(0,from)
     };
     voiceTimer=window.setTimeout(()=>{
      if(context!==c||document.hidden)return;
      player=guideVoice(text,{failed:fallback,end:()=>schedule(n+1)});
      if(!player)fallback()
     },Math.max(0,from*1000-(performance.now()-origin)))
    };
    const next=lines.findIndex(([,to])=>to>delay);
    if(next>=0)schedule(next);
   }).catch(()=>{if(c===context)quiet()})
  }catch{quiet()}
 }
 let begin:((point:MouseEvent)=>void)|undefined,unmute:(()=>void)|undefined;
 function prepare(arrive:()=>void){
  stop?.(false);
  if(!motionAllowed())return;
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');if(!ctx)return;
  const c=ctx,controller=new AbortController(),{signal}=controller;
  const caption=document.getElementById('arrivalCaption')!,title=document.getElementById('arrivalTitle')!;
  const logo=document.getElementById('wakeWordmark')!,seal=document.getElementById('wakeSeal')!;
  const resume=document.getElementById('wakeResume')!;
  let pausedAt=0;
  const next=document.getElementById('arrivalNext') as HTMLButtonElement,step=document.getElementById('arrivalSteps')!;
  const wire=new Image();wire.className='wakeContour';wire.alt='';wire.decoding='async';wire.src=art.wire;
  void wire.decode().catch(()=>{});
  canvas.id='wakeThread';canvas.setAttribute('aria-hidden','true');
  home.append(canvas);
  let w=0,h=0,unit=0,raf=0,last=0,watch=0,origin=0,idleTime=0,startedAt=performance.now();
  let anchorX=0,anchorY=0,sx=0,sy=0,dx=0,dy=0,px=0,py=0;
  let previous='',short=false,locked=false,unveiled=false,ended=false;
  const samples=new Float32Array(256);
  const ro=new ResizeObserver(resize);
  function resize(){
   if(ended)return;
   const r=home.getBoundingClientRect();
   if(!r.width||!r.height)return;
   w=r.width;h=r.height;unit=Math.min(w,h);
   const d=Math.min(2,devicePixelRatio||1,Math.sqrt(1700000/w/h));
   canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);c.setTransform(d,0,0,d,0,0);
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
   ended=true;playing=false;stop=begin=unmute=undefined;quiet();
   controller.abort();cancelAnimationFrame(raf);clearTimeout(watch);ro.disconnect();
   canvas.remove();wire.remove();stage.style.transform='';stage.style.transformOrigin='';
   home.classList.remove('wakePaused','wordMoment');home.style.removeProperty('--focus');home.style.removeProperty('--letters');home.style.removeProperty('--seal');
   resume.hidden=true;
   home.style.removeProperty('--birth');home.style.removeProperty('--tracing');
   home.classList.remove('wakeActive','wakeWaiting','wakeName');
   if(land)arrive()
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
    for(let j=0;j<49;j++){
     const f=j/48-.5,a=f*PI*1.3+side*.4+t*.44;
     c.globalAlpha=fade*(j===25?.84:.07+.27*peak(f*4+.74*sin(a)));
     c.lineWidth=j===25?1.15:.53;c.beginPath();
     for(let k=0;k<=69;k++){
      const v=k/69,u=v*(.75+.2*f),z=1/(1-.32*v*cos(a+u*4));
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
    return [cx+radius*(cos(b)*1.26+.32*sin(3*d)),cy+radius*(sin(b)+.16*cos(4*d))];
   };
   for(let j=0;j<112;j++){
    const a=j*2*PI/112;
    c.beginPath();c.strokeStyle=j%7===0?'#c1dcf3':j%3===0?'#fff4df':'#d9c3ae';
    c.globalAlpha=visible*(.1+.36*peak(2.5*sin(a*2-t*2.2)));
    c.lineWidth=j%8===0?1.23:.56;
    for(let k=0;k<=56;k++){
     const [x,y]=path(a,.012+k*k*.00171);c.lineTo(x,y)
    }c.stroke()
   }
   for(let j=0;j<60;j++){
    const v=(j/14+5.3-sweep)%(60/14);
    c.strokeStyle='#ebdac8';c.lineWidth=.56;
    c.globalAlpha=visible*(.04+.18*peak((v-.29)*3))*(1-ramp(v,1.38,2.81));
    c.beginPath();
    for(let k=0;k<=72;k++){
     const [x,y]=path(k*PI/36,v);c.lineTo(x,y)
    }c.stroke()
   }
   const strike=peak((t-2.1)/.138);
   glint(cx,cy,unit*(.33+strike*.58),.94,visible*(.35+strike*.59));
   glint(cx,cy,w*.68,.013,visible*(.45+strike*.45),true)
  }
  function draw(now:number){
   if(ended||document.hidden||pausedAt)return;
   const dt=Math.max(0,now-origin)/1000;
   let t=playing?dt:0;
   if(playing&&short&&t>5)t=5+(t-5)*1.58;
   if(playing&&(t>=18.5||!motionAllowed())){finish(true);return}
   if(playing&&t>4.52&&canvas.style.visibility!=='hidden'){canvas.style.visibility='hidden';wire.remove()}
   if(t<=4.52){
    if(!playing&&last&&now-last<30){raf=requestAnimationFrame(draw);return}
    px+=(dx-px)*.09;py+=(dy-py)*.09;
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
    if(t>=2.1&&!locked){locked=true;pulse('ready')}
    if(t>=4.5&&stage.style.transform){stage.style.transform='';home.style.setProperty('--birth','1')}
    // Restore the original rack focus. The letters are the only sharp
    // feature during the breath between “yourself” and “finally meet you”.
    if(t>=11.48&&t<=13.89){
     const blur=ramp(t,11.48,12.34)*(1-ramp(t,13.19,13.89));
     const opening=ramp(t,11.91,12.46),leaving=ramp(t,13.13,13.70);
     home.classList.add('wordMoment');
     home.style.setProperty('--focus',blur.toFixed(3));
     home.style.setProperty('--letters',(opening*(1-leaving)).toFixed(3));
     logo.style.transform='translate(-50%,-50%) scale('+(.958+.068*ramp(t,11.64,13.85))+')'
    }else if(home.classList.contains('wordMoment')){
     home.classList.remove('wordMoment');home.style.removeProperty('--focus');home.style.removeProperty('--letters')
    }
    const row=lines.find(([a,b])=>t>=a&&t<=b);
    const text=row?.[2]||'';
    if(text!==previous){previous=text;caption.textContent=text}
    let level=0;
    if(row){
     const fade=ramp(t,row[0],row[0]+.43)*(1-ramp(t,row[1]-.37,row[1]));
     caption.style.opacity=String(fade);caption.style.transform='translateY('+(1-fade)*9+'px)';
     if(analyser){
      analyser.getFloatTimeDomainData(samples);
      let power=0;for(const x of samples)power+=x*x;
      level=clamp(Math.sqrt(power/samples.length)*5.8);
     }else level=.17*fade*(1+sin(t*9))
    }
    output(level);
    if(t>15.85&&!unveiled){
     unveiled=true;home.classList.add('wakeName');
     title.hidden=false;title.innerHTML='Meet your<br><em>digital alter ego.</em>';
     title.focus({preventScroll:true});pulse('step')
    }
    step.style.setProperty('--elapsed',String(t/18.5))
   }
   last=now;raf=requestAnimationFrame(draw)
  }
  begin=point=>{
   if(playing)return;
   if(!motionAllowed()||document.hidden){finish(true);return}
   playing=true;origin=performance.now();idleTime=(origin-startedAt)/1000;
   short=!sound;canvas.id='wakeFilm';
   const r=home.getBoundingClientRect();
   sx=point.detail?point.clientX-r.left:w*.5;sy=point.detail?point.clientY-r.top:h*.438;
   home.classList.replace('wakeWaiting','wakeActive');
   title.hidden=true;next.disabled=true;silk.append(wire);
   resize();score(origin);pulse('open');
   unmute=()=>{
    if(pausedAt)return;
    if(short){
     const elapsed=performance.now()-origin;short=false;
     if(elapsed>5000)origin-=(elapsed-5000)*.58;
    }
    score(origin,true)
   };
   const forward=document.getElementById('arrivalForward')!;
   forward.hidden=false;forward.focus({preventScroll:true});
   watch=window.setTimeout(()=>finish(true),21000);
  };
  home.classList.add('wakeWaiting');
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
   watch=window.setTimeout(()=>finish(true),Math.max(1800,21000-(performance.now()-origin)))
  },{signal});
  ro.observe(home);resize();raf=requestAnimationFrame(draw)
 }
 return {prepare,play:(event:MouseEvent,arrive:()=>void)=>{if(begin)begin(event);else arrive()},
  advance:()=>stop?.(true),cancel:()=>stop?.(false),quiet,active:()=>playing,enabled:()=>sound,toggle(){
   sound=!sound;if(!sound)quiet();else unmute?.();
   try{localStorage.setItem(muteKey,sound?'on':'off')}catch{}
  }}
}
