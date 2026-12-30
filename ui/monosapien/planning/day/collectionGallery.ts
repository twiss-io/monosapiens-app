import * as T from 'three';
import {icon} from './craft';
import {buildHall} from './collectionHall';
import {drawSeal} from './collectionSeal';

type Exhibit={title:string;kind:string;date:string;empty:boolean};
const gold='#ddc59c';
function dimensions(kind:string){
 return kind==='Photo'?[314,246]:kind==='Certificate'?[286,352]:[237,315]
}
function lettering(g:CanvasRenderingContext2D,title:string,width:number,y:number){
 let size=41;
 do{g.font=size+'px Georgia, serif';size--}while(size>27&&g.measureText(title).width>width);
 const lines=[''];
 for(const word of title.split(/\s+/)){
  const last=lines.length-1,full=(lines[last]+' '+word).trim();
  if(lines[last]&&g.measureText(full).width>width)lines.push(word);
  else lines[last]=full
 }
 lines.slice(0,2).forEach((line,i)=>{
  if(lines.length>2&&i===1)line+='…';
  g.fillText(line,300,y+(lines.length>1?i*41-18:0),width)
 })
}
// The same engraved front is usable without GPU acceleration. Labels remain
// native buttons above the scene for keyboard navigation and reliable touch.
export function cover(piece:Exhibit,img?:HTMLImageElement){
 const {kind,title,empty,date}=piece,cert=kind==='Certificate',photo=kind==='Photo';
 const [w,h]=dimensions(kind);
 const surface=document.createElement('canvas');surface.width=600;surface.height=Math.round(h/w*600);
 const g=surface.getContext('2d')!,H=surface.height;
 const parchment=cert&&!empty;
 const shade=g.createLinearGradient(35,0,580,H);
 const colors=parchment?['#fbf7ec','#e7deca','#f8f4e8']:photo?['#333437','#17191b','#303132']:['#303237','#17181b','#27272b'];
 colors.forEach((v,i)=>shade.addColorStop(i/2,v));
 g.fillStyle=shade;g.fillRect(0,0,600,H);
 const metal=g.createLinearGradient(0,0,600,H);
 ['#a18765','#fff1cf','#b79c77','#f6e7c8','#b6a286'].forEach((c,i)=>metal.addColorStop(i/4,c));
 g.strokeStyle=metal;
 for(const edge of [11,20,44]){
  g.lineWidth=edge===11?4:1.6;g.strokeRect(edge,edge,600-2*edge,H-2*edge)
 }
 g.textAlign='center';g.textBaseline='middle';
 if(img){
  const m=photo?20:47,spaceX=600-2*m,spaceY=H-2*m;
  const k=Math.min(spaceX/img.naturalWidth,spaceY/img.naturalHeight);
  const width=img.naturalWidth*k,height=img.naturalHeight*k;
  g.drawImage(img,(600-width)/2,(H-height)/2,width,height)
 }else{
  if(!cert&&!photo){
   for(let i=0;i<34;i++){
    g.beginPath();g.moveTo(50,H*.8+i*3);g.bezierCurveTo(205,H*.75+i*5,401,H*.94-i*.2,550,H*.76+i*3);
    g.strokeStyle='rgba(219,211,192,.21)';g.lineWidth=1.2;g.stroke()
   }
  }
  if(parchment){
   g.save();g.fillStyle='#303032';g.beginPath();g.arc(300,H*.326,130,0,2*Math.PI);g.fill();g.strokeStyle=metal;g.lineWidth=5;g.stroke();g.restore()
  }
  drawSeal(g,kind,300,photo?H*.39:H*.326,photo?105:cert?113:136);
  g.fillStyle=parchment?'#423830':'#f3e9d5';
  if(!photo){
   g.font='500 19px Manrope, sans-serif';g.fillText(kind.toUpperCase().split('').join('  '),300,H*.566,460);
   g.fillStyle=parchment?'#8c734e':gold;g.fillRect(246,H*.614,108,2)
  }
  g.fillStyle=parchment?'#382e26':'#f9f2e6';
  if(empty){
   g.font='300 42px Georgia,serif';g.fillText('＋',300,H*.723)
  }else{
   lettering(g,title,454,H*.707);
   if(date){g.font='24px Georgia,serif';g.fillText(date.slice(0,4).split('').join(' '),300,H*.87)}
  }
 }
 const reflection=g.createLinearGradient(20,0,520,H);
 reflection.addColorStop(0,'#fffaec29');reflection.addColorStop(.32,'#fffaec00');reflection.addColorStop(.7,'#fff0');reflection.addColorStop(1,'#fff1');
 g.fillStyle=reflection;g.fillRect(0,0,600,H);return surface
}


export type DisplayItem=Exhibit&{open:()=>void,image?:(alive:()=>boolean)=>Promise<HTMLImageElement|null>};
// Twelve positions on the circular wall. As the camera turns, only five nearby pieces
// need live textures, even for a vault containing years of material.
export function mountGallery(stage:HTMLElement,exit:()=>void,back:()=>void){
 const canvas=document.createElement('canvas');canvas.className='stModels';canvas.setAttribute('aria-hidden','true');
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});
 if(!gl)return null;
 let renderer:T.WebGLRenderer;
 try{renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true})}catch{return null}
 stage.innerHTML='<div class="stCeiling"><button type="button" class="stReturn">'+icon('left',15)+'Gallery</button><span>Learning</span><button type="button" class="stDesk">Workspace '+icon('down',16)+'</button></div>'+
  '<div class="stLegend"><div class="stControls"><button type="button" aria-label="Turn left">'+icon('left',20)+'</button>'+
  '<button type="button" class="stInspect"><small></small><strong></strong></button>'+
  '<button type="button" aria-label="Turn right">'+icon('chev',20)+'</button></div>'+
  '<div class="stHint"><span>Drag to look around</span><button type="button" class="stPlay"></button></div></div>';
 stage.prepend(canvas);
 stage.querySelector('.stHint span')!.textContent=matchMedia('(pointer:coarse)').matches?'Swipe to turn · Pinch to zoom':'Drag to turn · ↑ ↓ to move';
 const [goBack,desk,left,inspect,right,tour]=stage.querySelectorAll<HTMLButtonElement>('button');
 goBack.onclick=back;
 const step=Math.PI/6,radius=1900,scene=new T.Scene(),camera=new T.PerspectiveCamera(53,1,5,6000);
 const cleanHall=buildHall(scene,12,radius),fixtures=new Set<{dispose:()=>void}>();
 function own<X extends {dispose:()=>void}>(v:X){fixtures.add(v);return v}
 const key=new T.DirectionalLight(0xfff4e3,2.1);key.position.set(-5,6,4);
 const edge=new T.DirectionalLight(0xffecd3,2.5);edge.position.set(5,2,-2);
 scene.add(new T.AmbientLight(0xfff9f1,1.24),key,edge);
 const brass=own(new T.MeshPhongMaterial({color:0xc4a47a,specular:0xffedd1,shininess:52}));
 const steel=own(new T.MeshPhongMaterial({color:0x958a7c,specular:0xffffff,shininess:48}));
 const graphite=own(new T.MeshPhongMaterial({color:0x232328,specular:0xd2b793,shininess:19}));
 const box=own(new T.BoxGeometry());
 // A soft pool of occlusion follows each frame, including when seen obliquely.
 const shade=document.createElement('canvas');shade.width=shade.height=512;
 const ink=shade.getContext('2d')!;
 ink.shadowColor='rgba(25,17,8,.68)';ink.shadowBlur=26;ink.shadowOffsetX=5;ink.shadowOffsetY=16;
 ink.fillStyle='#241e16';ink.fillRect(73,73,366,366);
 const shadowMaterial=own(new T.MeshBasicMaterial({map:own(new T.CanvasTexture(shade)),transparent:true,depthWrite:false,opacity:.76}));
 let disposed=false,active=false,frame=0,timer=0;
 const bays=Array.from({length:12},(_,i)=>{
  const bay=new T.Group();bay.rotation.y=-i*step;scene.add(bay);
  return bay
 });
 function create(piece:DisplayItem,i:number){
   const bin=new Set<{dispose:()=>void}>();
   function keep<X extends {dispose:()=>void}>(v:X){bin.add(v);return v}
   const [w,h]=dimensions(piece.kind),scale=1.53;
   const node=new T.Group(),mat=keep(new T.MeshBasicMaterial());
   const m=piece.kind==='Certificate'?brass:steel;
   function block(w:number,h:number,d:number,bottom:number,z:number,material:T.Material,x=0){
    const mesh=new T.Mesh(box,material);mesh.scale.set(w,h,d);mesh.position.set(x,bottom+h/2,z);node.add(mesh)
   }
   const cast=keep(new T.PlaneGeometry(w*1.4,h*1.4,18,1)),coords=cast.attributes.position;
   for(let n=0;n<coords.count;n++)coords.setZ(n,coords.getX(n)**2*scale/(2*radius));
   const shadow=new T.Mesh(cast,shadowMaterial);shadow.position.set(0,h/2+12,-30);
   shadow.raycast=()=>{};node.add(shadow);
   block(w, h,26,12,0,m);block(w-5,h-5,3,14.5,14,graphite);
   block(w-15,h-15,1,19.5,16.5,m);
   if(piece.kind!=='Photo'&&piece.kind!=='Certificate'){
    block(7,h-5,30,14,-1,graphite,-w/2);
    for(const y of [38,45,h-32,h-25])block(9,2,31,y,0,brass,-w/2)
   }
   const panel=new T.Mesh(keep(new T.PlaneGeometry(w-19,h-19)),mat);panel.position.set(0,12+h/2,17.5);node.add(panel);

   const face=(img?:HTMLImageElement)=>{
    const texture=keep(new T.CanvasTexture(cover(piece,img)));texture.colorSpace=T.SRGBColorSpace;
    if(mat.map){mat.map.dispose();bin.delete(mat.map)}
    mat.map=texture;mat.needsUpdate=true;invalidate()
   };
   face();
   node.scale.setScalar(scale);node.position.set(0,70-(h/2+12)*scale,-radius+52);
   bays[wrap(i*stride,12)].add(node);
   if(piece.image)void piece.image(()=>!!node.parent&&!disposed).then(img=>{if(img&&node.parent)face(img)}).catch(()=>{});
   return {node,piece,remove(){node.removeFromParent();bin.forEach(v=>v.dispose())}}
 }
 const around=new Map<number,ReturnType<typeof create>>();
 let pieces:DisplayItem[]=[],stride=1,pos=0,target=0,pitch=0,tilt=0,dolly=0,goalDistance=0,focus=NaN;
 let pressed:number|undefined,drag=false,fromX=0,fromY=0,start=0,startTilt=0,touring=false,remaining=0;
 const wrap=(i:number,n:number)=>(i%n+n)%n;
 const lowMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
 const now=()=>pieces[wrap(Math.round(pos),pieces.length)];
 function sync(){
  const centre=Math.round(pos);
  if(focus===centre)return;
  focus=centre;
  for(const [i,v] of around)if(Math.abs(i-centre)>Math.min(2,Math.floor(pieces.length/2))){v.remove();around.delete(i)}
  for(const i of [centre,centre+1,centre-1,centre+2,centre-2]){
   if(Math.abs(i-centre)<=Math.floor(pieces.length/2)&&!around.has(i))around.set(i,create(pieces[wrap(i,pieces.length)],i))
  }
  const p=now();
  inspect.querySelector('small')!.textContent=p.empty?'Add to collection':p.kind+(p.date?'   ·   '+p.date.slice(0,4):'');
  inspect.querySelector('strong')!.textContent=p.title;
  inspect.setAttribute('aria-label',(p.empty?'Add ':'Open ')+p.title);
  stage.dataset.position=String(wrap(centre,pieces.length));
 }
 let last=0;
 function render(ms:number){
  frame=0;
  if(!active||disposed||!stage.isConnected||!pieces.length)return;
  const factor=lowMotion()||pressed!==undefined?1:1-Math.exp(-Math.min(55,ms-last)/110);last=ms;
  pos+=(target-pos)*factor;pitch+=(tilt-pitch)*factor;dolly+=(goalDistance-dolly)*factor;sync();
  const angle=pos*step*stride;
  const distance=(camera.aspect<.8?150:-80)+dolly;
  camera.position.set(Math.sin(angle)*distance,80,-Math.cos(angle)*distance);
  camera.rotation.order='YXZ';camera.rotation.set(pitch-.034,-angle,0);
  renderer.render(scene,camera);
  if(Math.abs(pos-target)>.0002||Math.abs(pitch-tilt)>.0002||Math.abs(goalDistance-dolly)>.2)invalidate()
 }
 function invalidate(){if(active&&!disposed&&!frame)frame=requestAnimationFrame(render)}
 function resize(){
  if(!active||!stage.clientWidth||!stage.clientHeight)return;
  const {clientWidth:w,clientHeight:h}=stage;
  const ratio=Math.min(Math.max(devicePixelRatio,1.32),1.65,1950/Math.max(w,h));
  renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
  camera.aspect=w/h;camera.fov=camera.aspect<.8?55:Math.max(48,Math.min(62,2*Math.atan(.9/camera.aspect)*180/Math.PI));camera.updateProjectionMatrix();invalidate()
 }
 const sizes=new ResizeObserver(resize);sizes.observe(stage);
 const visible=new IntersectionObserver(rows=>{active=!!rows[0]?.isIntersecting;
  if(active)resize();else stop()
 });visible.observe(stage);
 function stop(){
  touring=false;clearTimeout(timer);tour.innerHTML=icon('play',12)+'Tour';tour.setAttribute('aria-pressed','false')
 }
 function rotate(direction:number){
  target=pieces.length===1?0:Math.round(target)+direction;tilt=goalDistance=0;invalidate()
 }
 function advance(){
  if(!touring)return;
  if(!remaining--){stop();return}
  rotate(1);timer=window.setTimeout(advance,3450)
 }
 tour.onclick=()=>{
  if(touring){stop();return}
  touring=true;tour.setAttribute('aria-pressed','true');tour.innerHTML=icon('pause',12)+'Pause';
  remaining=Math.min(pieces.length,12);advance()
 };
 left.onclick=()=>{stop();rotate(-1)};right.onclick=()=>{stop();rotate(1)};
 inspect.onclick=()=>{stop();now()?.open()};
 desk.onclick=()=>{stop();exit()};
 const touchPoints=new Map<number,{x:number,y:number}>();
 let pinch=0,pinchStart=0;
 const span=()=>{const [a,b]=touchPoints.values();return Math.hypot(a.x-b.x,a.y-b.y)};
 const approach=(z:number)=>{goalDistance=Math.max(-540,Math.min(635,z));invalidate()};
 canvas.onpointerdown=ev=>{
  if(ev.button!==0)return;
  if(ev.pointerType==='touch'&&touchPoints.size<2){
   touchPoints.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
   if(touchPoints.size===2){
    canvas.setPointerCapture(ev.pointerId);
    drag=true;pinch=span();pinchStart=dolly;return
   }
  }
  if(pressed!==undefined)return;
  stop();pressed=ev.pointerId;canvas.setPointerCapture(pressed);drag=false;
  start=target=pos;startTilt=pitch;fromX=ev.clientX;fromY=ev.clientY;
 };
 canvas.onpointermove=ev=>{
  if(touchPoints.has(ev.pointerId)){
   touchPoints.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
   if(touchPoints.size===2){approach(pinchStart+(span()-pinch)*4);return}
  }
  if(ev.pointerId!==pressed)return;
  const dx=ev.clientX-fromX,dy=ev.clientY-fromY;
  if(!drag&&Math.hypot(dx,dy)<5)return;
  drag=true;
  target=start-dx/Math.max(160,Math.min(stage.clientWidth*.65,stage.clientHeight*.67))/stride;
  tilt=Math.max(-.49,Math.min(.49,startTilt+dy/stage.clientHeight*1.12));invalidate()
 };
 const picker=new T.Raycaster();
 function up(ev:PointerEvent){
  if(touchPoints.delete(ev.pointerId)&&touchPoints.size===1){
   pressed=undefined;drag=true;invalidate();return
  }
  if(ev.pointerId!==pressed)return;
  pressed=undefined;
  if(drag){
   // Small pans remain free; a deliberate horizontal swipe settles at the next display.
   if(pieces.length>1&&Math.abs(target-start)*stride>.34){
    target=Math.round(target);
    if(target===Math.round(start))target+=Math.sign(fromX-ev.clientX);
   }
   invalidate();return
  }
  if(ev.type!=='pointerup')return;
  const b=canvas.getBoundingClientRect();
  picker.setFromCamera(new T.Vector2((ev.clientX-b.left)/b.width*2-1,1-(ev.clientY-b.top)/b.height*2),camera);
  for(const [n,v] of around)if(picker.intersectObject(v.node,true).length){
   if(n===focus)v.piece.open();else{target=n;tilt=0;invalidate()}
   return
  }
  target=Math.round(pos);tilt=goalDistance=0;invalidate()
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=up;
 stage.onkeydown=e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==='Enter'&&e.target===stage){e.preventDefault();inspect.click();return}
  const k=e.key.toLowerCase();
  if(!['arrowleft','arrowright','a','d','w','s','arrowup','arrowdown'].includes(k))return;
  stop();e.preventDefault();e.stopPropagation();
  if(k==='arrowleft'||k==='a')rotate(-1);
  else if(k==='arrowright'||k==='d')rotate(1);
  else approach(goalDistance+(k==='w'||k==='arrowup'?120:-120))
 };
 const clear=()=>{around.forEach(v=>v.remove());around.clear();focus=NaN};
 stop();
 function cleanup(){
  disposed=true;stop();visible.disconnect();sizes.disconnect();cancelAnimationFrame(frame);
  stage.onkeydown=null;stage.replaceChildren();
  clear();pieces=[];cleanHall();fixtures.forEach(v=>v.dispose());fixtures.clear();renderer.dispose();renderer.forceContextLoss()
 }
 canvas.addEventListener('webglcontextlost',()=>{if(!disposed&&canvas.isConnected)exit()});
 return {stop,cleanup,
  update(next:DisplayItem[],index=0){
  clear();pieces=next;stride=next.length===1?12:next.length<=3?2:1;
  stage.classList.toggle("stSingle",next.length===1);
  tilt=pitch=0;target=pos=index;goalDistance=0;dolly=lowMotion()?0:-240;invalidate()
 }}
}
