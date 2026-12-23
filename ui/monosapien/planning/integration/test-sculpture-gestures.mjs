// Offline checks against the original artwork and the real renderer. Move
// both clocks in lockstep to subtract the pre-existing idle weave.
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const file=name=>fileURLToPath(new URL(name,import.meta.url));
const art='data:image/png;base64,'+readFileSync(file('../../cockpit/public/figure/F-home.png')).toString('base64');
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',
 root:file('../day/'),resolve:{alias:{three:file('../../cockpit/node_modules/three').replaceAll('\\','/')}},
 build:{write:false,lib:{name:'Art',entry:file('../day/originalSculpture.ts'),formats:['iife']}}});
const js=[bundle].flat()[0].output.find(o=>o.type==='chunk').code;
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']});
try{
 for(const mode of ['gpu','software','reduce']){
  const page=await browser.newPage({offline:true,reducedMotion:mode==='reduce'?'reduce':'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.text().startsWith('Using software motion'))console.log(e.text().slice(0,200))});
  await page.setContent('<style>canvas{width:200px;height:240px}div{width:200px;position:relative}</style>'+
   '<header id="desktop"><nav class="dcTools"></nav></header>'+'<canvas></canvas><div></div>'.repeat(2));
  await page.addScriptTag({content:js});
  const result=await page.evaluate(async({mode,art})=>{
   const get=HTMLCanvasElement.prototype.getContext;
   if(mode==='software')HTMLCanvasElement.prototype.getContext=function(k,...args){
    return k==='webgl2'?null:get.call(this,k,...args)
   };
   let now=1000,id=0;
   const frames=new Map();
   window.requestAnimationFrame=fn=>{frames.set(++id,fn);return id};
   window.cancelAnimationFrame=id=>frames.delete(id);
   const canvas=[...document.querySelectorAll('canvas')];
   const [idle,active]=canvas.map(c=>window.Art.mountFigure(c,{'F-home.png':art}));
   for(let i=0;i<150&&frames.size<2&&mode!=='reduce';i++)
    await new Promise(resolve=>setTimeout(resolve,20));
   const advance=n=>{
    for(let i=0;i<n;i++){
     const batch=[...frames.values()];frames.clear();now+=50;
     for(const fn of batch)fn(now)
    }
   };
   advance(21);
   if(mode==='reduce'){
    active.typing();active.react('listen');active.presence(.75);active.cue('Welcome!');active.speak(1.15,'Hi');
    advance(4);
    return [canvas[1].dataset.renderer,frames.size]
   }
   if(!canvas.every(c=>c.dataset.renderer===mode))throw Error('Renderer unavailable: '+mode+' '+canvas.map(c=>[c.dataset.renderer,c.clientWidth,c.clientHeight])+' RAF '+frames.size);
   const pixels=canvas.map(c=>{
    const source=mode==='gpu'?c:c.nextElementSibling.firstElementChild;
    const temp=document.createElement('canvas');
    temp.width=source.width;temp.height=source.height;
    const ctx=temp.getContext('2d',{willReadFrequently:true});
    return ()=>{
     ctx.drawImage(source,0,0);
     return ctx.getImageData(0,0,temp.width,temp.height)
    }
   });
   function difference(){
    const [{data:a,width,height},{data:b}]=pixels.map(read=>read());
    let face=0,base=0;
    for(let i=0;i<a.length;i+=4){
     const y=i/(4*width*height);
     const diff=Math.abs(a[i+1]-b[i+1])/(width*height);
     if(y>.1&&y<.50)face+=diff/.4;
     if(y>.85)base+=diff/.15;
    }
    return {face,base}
   }
   // Measure the actual silhouette under the same artwork. A change to the
   // waveform or sheen alone must never satisfy a lean or a nod.
   function contour(){
    const {width:w,height:h,data}=pixels[1]();
    let top=0,span=0,center=0,rows=0;
    for(let y=0;y<h*.53;y++){
     let left=w,right=0;
     for(let x=0;x<w;x++)if(data[4*(y*w+x)+1]>44){
      left=Math.min(left,x);right=x
     }
     if(!top&&right-left>w*.075)top=y;
     if(top&&y-top>h*.095&&y-top<h*.185){
      span+=right-left;center+=(left+right)/2;rows++
     }
    }
    return {top:top/h,width:span/(rows*w),center:center/(rows*w)}
   }
   const silhouette={rest:contour()};
   const checks={idle:difference()};
   for(let i=0;i<15;i++){if(i%3===0)active.typing();advance(1)}
   checks.typing=difference();
   advance(12);checks.pause=difference();
   advance(60);checks.returned=difference();
   active.react('listen');
   for(let i=0;i<20;i++){active.presence(.58);advance(1)}
   checks.listen=difference();silhouette.lean=contour();
   active.presence(0);advance(12);checks.nod=difference();silhouette.nod=contour();
   advance(2);silhouette.hold=contour();
   active.react('think');advance(15);checks.think=difference();silhouette.up=contour();
   active.react('idle');active.speak(1.15,'I can help with that.');
   advance(7);checks.reply=difference();
   advance(30);
   for(let i=0;i<9;i++){active.output(.75);advance(1)}
   checks.audio=difference();
   active.output(0);advance(72);checks.settled=difference();
   // Same clock, same incoming levels and same preferred side. A greeting
   // should read differently from a question even on a small portrait.
   idle.cue('Welcome!');active.cue('Shall we start?');
   for(let i=0;i<12;i++){idle.output(.64);active.output(.64);advance(1)}
   checks.intonation=difference();
   idle.stop();active.stop();advance(64);
   // One figure is starting a new conversation, the other is one turn in.
   idle.react('listen');active.react('listen');
   for(let i=0;i<15;i++){idle.presence(.22);active.presence(.22);advance(1)}
   checks.turns=difference();
   idle.stop();active.stop();advance(64);checks.restored=difference();
   return {checks,silhouette}
  },{mode,art});
  assert.deepEqual(errors,[]);
  if(mode==='reduce')assert.deepEqual(result,['still',0]);
  else{
   const {checks,silhouette:{rest,lean,nod,hold,up}}=result;
   console.log(mode,result.silhouette);
   console.log(mode,Object.fromEntries(Object.entries(checks).map(([k,v])=>[k,[+v.face.toFixed(2),+v.base.toFixed(2)]])));
   for(const [key,{face,base}] of Object.entries(checks)){
    if(['idle','returned','settled','restored'].includes(key))assert(face<.35,key+' did not settle');
    else assert(face>1.5,key+' lacks a distinct reaction');
    assert(base<.8,key+' moved the base')
   }
   assert(checks.pause.face>checks.typing.face,'Missing acknowledgement on a typing pause');
   assert(lean.width>rest.width*1.06,'The head must visibly approach the user');
   assert(Math.abs(lean.center-rest.center)>.032,'Missing lateral weight shift');
   assert(Math.min(nod.top,hold.top)-lean.top>.035,'Missing a sustained nod after speech');
   assert(nod.top-up.top>.033,'The head should rise again after the nod')
  }
  await page.close();console.log('PASS sculpture gestures',mode)
 }
}finally{await browser.close()}
