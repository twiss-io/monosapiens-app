import {weave,W,H} from './silkMotion';
import {expressions} from './expressions';
import {guideMovement} from './guideMovement';
import {motionAllowed,motionControl,onVisualMotion} from './visualMotion';
type State='idle'|'rest'|'listen'|'think'|'confirm';
const vertex=`#version 300 es
precision highp float;
out vec2 uv;
uniform vec4 framing;
void main(){
 vec2 a=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(a*2.-1.,0.,1.);
 uv=(vec2(a.x,1.-a.y)-framing.xy)/framing.zw;
}`;
const fragment=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 pixel;
uniform sampler2D original;
uniform sampler2D field;
uniform float opening;
void main(){
 vec3 values=texture(field,uv).rgb;
 vec2 pull=values.xy/vec2(1086.,1448.);
 vec3 ink=texture(original,uv-pull).rgb;
 float lum=dot(ink,vec3(.299,.587,.114));
 float seam=(1.-uv.y-.17*(uv.x-.46))-opening*1.55+.26;
 float reveal=.47+.53*opening+.16*exp(-seam*seam*31.)*(1.-opening);
 float light=values.z;
 light*=light>0.?1.-smoothstep(.68,1.,lum):1.;
 pixel=vec4(ink*reveal*(1.+light),1.);
}`;

// Same field on machines without WebGL. Sample a prefiltered copy at
// presentation resolution, using bilinear interpolation in both directions.
function software(art:HTMLImageElement,parent:HTMLElement){
 const surface=document.createElement('canvas');
 surface.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
 const ctx=surface.getContext('2d',{alpha:false,willReadFrequently:true});
 if(!ctx)throw Error('Missing 2D canvas');
 parent.append(surface);
 let frame:ImageData,src:Uint8ClampedArray;
 return (field:Float32Array,f:number[],opener:number)=>{
  const w=Math.round(Math.min(560,Math.max(180,parent.clientWidth*f[2]*1.4))),h=Math.round(w*4/3);
  if(!frame||surface.width!==w){
   surface.width=w;surface.height=h;
   ctx.drawImage(art,0,0,w,h);src=ctx.getImageData(0,0,w,h).data;frame=ctx.createImageData(w,h);
  }
  surface.style.cssText='position:absolute;left:'+f[0]*100+'%;top:'+f[1]*100+'%;width:'+f[2]*100+'%;height:'+f[3]*100+'%;pointer-events:none';
  const dst=frame.data,s=w/1086,rise=.47+.53*opener;
  for(let y=0;y<h;y++){
   const gy=Math.max(0,Math.min(H-1.001,(y+.5)*H/h-.5)),iy=gy|0,q=gy-iy;
   for(let x=0;x<w;x++){
    const gx=Math.max(0,Math.min(W-1.001,(x+.5)*W/w-.5)),ix=gx|0,r=gx-ix;
    const a=(iy*W+ix)*4,b=a+4,c=a+4*W,d=c+4;
    const k0=(1-r)*(1-q),k1=r*(1-q),k2=(1-r)*q,k3=r*q;
    const xx=Math.min(w-1.001,Math.max(0,x-s*(field[a]*k0+field[b]*k1+field[c]*k2+field[d]*k3)));
    const yy=Math.min(h-1.001,Math.max(0,y-s*(field[a+1]*k0+field[b+1]*k1+field[c+1]*k2+field[d+1]*k3)));
    const e=4*((yy|0)*w+(xx|0)),u=xx-(xx|0),v=yy-(yy|0);
    let light=field[a+2]*k0+field[b+2]*k1+field[c+2]*k2+field[d+2]*k3;
    if(light>0)light*=Math.min(1,(255-src[e+1])/76);
    const gain=rise*(1+light),j=(y*w+x)*4,low=e+w*4;
    for(let ch=0;ch<3;ch++)dst[j+ch]=gain*((src[e+ch]*(1-u)+src[e+4+ch]*u)*(1-v)+(src[low+ch]*(1-u)+src[low+4+ch]*u)*v);
    dst[j+3]=255;
   }
  }
  ctx.putImageData(frame,0,0);
 }
}
const clamp=(v:number)=>Number.isFinite(v)?Math.min(1,Math.max(0,v)):0;
// The original right shoulder fades into a few fine threads. At full
// displacement the inverse sampler can pull black through those last folds,
// especially as their lighting dips. Ease just this fringe toward the
// original pose, with a soft fill. Both renderers use the same field.
function shoulderFringe(){
 const ease=(t:number)=>{const u=clamp(t);return u*u*(3-2*u)};
 const cells:number[]=[],weights:number[]=[];
 for(let row=0;row<H;row++){
  const y=(row+.5)/H;
  const vertical=ease((y-.52)/.1)*ease((.86-y)/.1);
  if(!vertical)continue;
  for(let col=0;col<W;col++){
   const w=vertical*ease(((col+.5)/W-.67)/.19);
   if(w){cells.push(4*(row*W+col));weights.push(w)}
  }
 }
 return (field:Float32Array)=>{
  for(let k=0;k<cells.length;k++){
   const i=cells[k],w=weights[k],light=field[i+2];
   // Unused texels are all zero and are never refreshed by weave().
   if(!field[i]&&!field[i+1]&&!light)continue;
   field[i]*=1-.55*w;
   field[i+1]*=1-.55*w;
   field[i+2]=light+w*(.19-(light<0?.82:.32)*light)
  }
  return field
 }
}
export function mountFigure(canvas:HTMLCanvasElement,assets:Record<string,string>){

 let state:State='idle',clock=0,opening=0,since=0,frame=0,last=0,paused=false;
 let input=0,output=0,atIn=-1,atOut=-1,voiceEnd=0;
 let lean=0,heard=0,speech=0,think=0;
 const gesture=expressions(),guide=guideMovement(),settle=shoulderFringe();
 // Treat a run of keys or syllables as one gesture. Only timings and
 // levels drive the pose. No text, samples or key identities are retained.
 let keyAt=-10,keyStart=-10,phraseAt=-10,phraseStart=-10,syllableAt=-10;
 let dipAt=-10,dipSize=0,nextDip=0,delivery=0;
 function acknowledge(strength:number,delay=0){
  if(clock<nextDip)return;
  dipAt=clock+delay;dipSize=strength;
  nextDip=dipAt+2.65
 }
 let render:(()=>void)|undefined;
 let elapsedFrame=0;
 const schedule=()=>{if(!frame&&render&&!paused&&!document.hidden)frame=requestAnimationFrame(tick)};
 function tick(now:number){
  frame=0;
  if(document.hidden||paused||!render)return;
  if(last&&now-last<(backend==='software'?46:29)){schedule();return}
  const dt=last?Math.min(.12,Math.max(0,(now-last)/1000)):0;
  last=now;clock+=dt;elapsedFrame=dt;
  function follow(value:number,goal:number,speed:number){
   return value+(goal-value)*(1-Math.exp(-dt/speed))
  }
  const writing=state==='idle'&&clock-keyAt<1.36;
  const listening=state==='listen';
  lean=follow(lean,listening?1:writing?.68:0,listening?.26:writing?.32:.51);
  heard=follow(heard,clock-atIn<.22?input:0,.115);
  think=follow(think,state==='think'?1:0,.22);
  const expected=voiceEnd>clock?.51+.22*Math.sin(7.7*clock)+.11*Math.sin(15.3*clock):0;
  speech=follow(speech,clock-atOut<.23?Math.sqrt(output):expected,.113);
  // Pause to acknowledge a phrase, never bounce to every keystroke or
  // syllable. The much faster envelope still illuminates the weave.
  if(writing&&keyAt-keyStart>.32&&clock-keyAt>.37){
   acknowledge(.72);keyStart=keyAt
  }
  if(listening&&phraseAt-phraseStart>.29&&clock-phraseAt>.245){
   acknowledge(1);phraseStart=phraseAt
  }
  const speaking=voiceEnd>clock||clock-syllableAt<.35;
  delivery=follow(delivery,speaking?1:0,speaking?.23:.36);
  if(state==='confirm'&&clock-since>1.22)state='idle';
  // Only a regular open gallery covers the figure. In the tour the live
  // canvas has moved into the scene and must continue rendering there.
  const row=document.getElementById('briefRow');
  if(!row||row.hidden||row.classList.contains('brCeremony')||row.classList.contains('brArriving')||!canvas.dataset.ready)render();
  if(motionAllowed())schedule()
 }
 const controller={
  typing(){
   if(!render||paused||document.hidden||state!=='idle')return;
   if(clock-keyAt>.65)keyStart=clock;
   keyAt=clock;schedule()
  },
  cue(text:string){gesture.cue(clock,text)},
  react(next:State){
   if(next==='listen'&&state!=='listen'){
    gesture.listen(clock);
    // A reply nod from the previous turn mustn't suppress the next acknowledgement.
    nextDip=Math.min(nextDip,Math.max(clock+.45,dipAt+.98))
   }
   if(next==='think'&&state!=='think'){
    gesture.consider(clock);
    if(state==='listen'&&phraseAt-phraseStart>.2)acknowledge(.84)
   }
   state=next;since=clock;voiceEnd=0;output=0;keyAt=syllableAt=-10;
   if(next!=='listen'){input=0;phraseAt=phraseStart=-10}
   schedule()
  },
  speak(sec:number,text=''){
   state='idle';keyAt=-10;voiceEnd=clock+sec;
   gesture.cue(clock,text);gesture.speak(clock);
   // A silent reply lifts the head, then settles after its opening clause.
   const clause=text.slice(0,60).search(/[,!?.…]/);
   acknowledge(.76,Math.min(sec*.45,clause<0?.34:.19+clause*.012));
   schedule()
  },
  presence(level:number){
   input=clamp(level);atIn=clock;
   if(state==='listen'&&input>.035){
    if(clock-phraseAt>.36){phraseStart=clock;gesture.hear(clock)}
    phraseAt=clock
   }
  },
  output(level:number){
   output=clamp(level);atOut=clock;
   if(output>.01){
    voiceEnd=0;state='idle';
    if(clock-syllableAt>.34){gesture.speak(clock);acknowledge(.4,.31)}
    syllableAt=clock
   }
  },
  pause(next:boolean){paused=next;last=0;if(next){cancelAnimationFrame(frame);frame=0}else schedule()},
  replay(){opening=clock;last=0;schedule()},
  stop(){
   state='idle';input=output=voiceEnd=nextDip=0;gesture.reset();
   keyAt=phraseAt=phraseStart=syllableAt=dipAt=-10;schedule()
  }
 };
 const fallback=canvas.nextElementSibling as HTMLElement;
 const art=new Image();
 art.src=assets['F-home.png'];
 let framing=[0,0,1,1];
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  // Original cockpit/src/cockpit/figimg.ts home framing and aspect ratio.
  const H=Math.min(h*.91,w*.86),top=(h-H)*.5+h*.041;
  const ih=H/(.9-.115),iw=ih*(1086/1448),x=w*.5-iw*.46,y=top-ih*.115;
  framing=[x/w,y/h,iw/w,ih/h];
  fallback.style.backgroundSize=iw+'px '+ih+'px';
  fallback.style.backgroundPosition=x+'px '+y+'px';
  const dpr=Math.min(devicePixelRatio||1,2,Math.sqrt(850000/(w*h)));
  const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
  if(cw!==canvas.width||ch!==canvas.height){
   canvas.width=cw;canvas.height=ch;
   // Changing the backing dimensions clears WebGL. Paint the new crop
   // before this frame is presented, including during the welcome handoff.
   if(render&&!paused&&!document.hidden)render()
  }
  schedule()
 }
 new ResizeObserver(resize).observe(canvas);resize();
 let backend:'gpu'|'software'|'still'='still';
 let compute:ReturnType<typeof weave>|undefined,serial=0;
 let cpu:ReturnType<typeof software>|undefined;
 const show=(next:typeof backend)=>{
  backend=next;canvas.dataset.renderer=next;
  canvas.style.visibility=next==='gpu'?'visible':'hidden';
  canvas.parentElement!.classList.toggle('noSurface',next!=='gpu');
  if(fallback.firstElementChild)(fallback.firstElementChild as HTMLElement).hidden=next!=='software';
 };
 function draw(submit:(field:Float32Array,f:number[],opener:number)=>void,kind:'gpu'|'software'){
  render=()=>{
   const opener=clamp(.32+(clock-opening)/1.24);
   const action=state==='confirm'?Math.sin(Math.PI*clamp((clock-since)/1.22)):0;
   const elapsed=clock-dipAt;
   // Let the chin settle briefly at the bottom, then lift more slowly.
   const phase=clamp(elapsed<.34?elapsed/.34:1-(elapsed-.455)/.55);
   const nod=dipSize*phase*phase*(3-2*phase);
   const base=gesture.step(clock,elapsedFrame,state==='listen'?lean:0,heard,think,speech,delivery,action);
   const pose=guide(base,clock,elapsedFrame,state==='listen',state==='idle'&&clock-keyAt<1.36,
    state==='think',speech,delivery,action,nod);
   elapsedFrame=0; // Resizing may redraw the same frame.
   const field=compute!(clock,lean,heard,speech,think,action,opener,nod,delivery,pose);
   submit(settle(field),framing,opener);
   if(backend!==kind)show(kind);
   if(!canvas.dataset.ready)canvas.dataset.ready='true'
  };
  last=0;schedule()
 }
 function useCPU(){
  if(!compute||!motionAllowed())return;
  try{cpu??=software(art,fallback);draw(cpu,'software')}
  catch{render=undefined;show('still')}
 }
 async function start(){
  const version=++serial;
  if(!motionAllowed()){cancelAnimationFrame(frame);frame=0;render=undefined;show('still');return}
  await art.decode();
  if(version!==serial)return;
  compute??=weave(art);
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'low-power'});
  if(!gl||gl.isContextLost()){useCPU();return}
  if(gpu){draw(gpu,'gpu');return}
  const program=gl.createProgram()!;
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
   const shader=gl.createShader(type)!;
   gl.shaderSource(shader,source);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)||'Shader unavailable');
  gl.useProgram(program);
  for(const [unit,key] of ['original','field'].entries()){
   gl.activeTexture(gl.TEXTURE0+unit);
   gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.uniform1i(gl.getUniformLocation(program,key),unit);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,unit?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   // Half-float displacement allows a full bow without clipping the
   // silhouette at the old ±58-pixel limit. The original art stays RGBA8.
   if(unit)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,W,H,0,gl.RGBA,gl.FLOAT,null);
   else{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);gl.generateMipmap(gl.TEXTURE_2D)}
  }
  const rect=gl.getUniformLocation(program,'framing'),progress=gl.getUniformLocation(program,'opening');
  gpu=(field,f,opener)=>{
   gl.viewport(0,0,canvas.width,canvas.height);
   gl.uniform4fv(rect,f);gl.uniform1f(progress,opener);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,W,H,gl.RGBA,gl.FLOAT,field);
   gl.drawArrays(gl.TRIANGLES,0,3)
  };
  draw(gpu,'gpu')
 }
 let gpu:ReturnType<typeof software>|undefined;
 const boot=()=>{start().catch(error=>{console.warn('Using software motion',error);useCPU()})};
 canvas.addEventListener('webglcontextlost',ev=>{ev.preventDefault();++serial;gpu=undefined;useCPU()});
 canvas.addEventListener('webglcontextrestored',boot);
 document.addEventListener('visibilitychange',()=>{last=0;schedule()});
 onVisualMotion(boot);
 show('still');motionControl();
 return controller
}
