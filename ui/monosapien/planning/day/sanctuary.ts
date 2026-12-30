import * as T from 'three';
import {addBonsai} from './realmObjects';
import {icon} from './craft';
import vista from './faithSanctuary.png';
import style from './sanctuary.css?inline';

type Actions={back:()=>void;reflect:()=>void;journal:()=>void;talk:()=>void};
const pi=Math.PI,turn=2*pi;
export function sanctuary(host:HTMLElement,actions:Actions):()=>void{
 const root=document.createElement('div');root.className='snSpace';
 const css=document.createElement('style');css.textContent=style;
 root.innerHTML='<header><button type="button" class="snBack">'+icon('left',15)+'Faith</button><span>Sanctuary</span>'+
  '<button type="button" class="snTalk">'+icon('mic',16)+'Talk</button></header>'+
  '<footer><div class="snHint">Drag or use arrow keys to look around</div>'+
  '<div class="snChoices"><button type="button" class="snReflect">Reflect'+icon('next',16)+'</button>'+
  '<button type="button" class="snJournal">Open journal</button></div></footer>';
 root.prepend(css);host.append(root);
 const buttons=root.querySelectorAll('button');
 [actions.back,actions.talk,actions.reflect,actions.journal].forEach((fn,i)=>buttons[i].onclick=()=>fn());
 const hint=root.querySelector<HTMLElement>('.snHint')!;
 const canvas=document.createElement('canvas');canvas.className='snView';canvas.tabIndex=0;
 canvas.setAttribute('aria-label','Sanctuary. Arrow keys turn and move. Enter to reflect, J for journal.');
 const controller=new AbortController();
 let clear=()=>{};
 function fallback(){
  clear();clear=()=>{};canvas.remove();
  root.style.backgroundImage='url("'+vista+'")';
  hint.textContent='What would you like to reflect on?';
  buttons[2].focus({preventScroll:true})
 }
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});
 if(gl){
  root.prepend(canvas);
  try{
   const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:true});
   clear=build(renderer,actions);
   canvas.addEventListener('webglcontextlost',fallback,{once:true,signal:controller.signal});
   canvas.focus({preventScroll:true});
   if(matchMedia('(pointer:coarse)').matches)hint.textContent='Swipe to look around · Tap the water'
  }catch{fallback()}
 }else fallback();
 return ()=>{controller.abort();clear();root.remove()}
}

function build(renderer:T.WebGLRenderer,actions:Actions){
 const canvas=renderer.domElement;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1,4,5200);
 const reflected=new T.PerspectiveCamera();
 const mirror=new T.WebGLRenderTarget(512,384,{depthBuffer:true});
 const media=matchMedia('(prefers-reduced-motion:reduce)');
 let alive=true,frame=0,dirty=true,last=0;
 const resources=new Set<{dispose:()=>void}>();
 function own<A extends {dispose:()=>void}>(a:A){resources.add(a);return a}
 function mesh(g:T.BufferGeometry,m:T.Material,x=0,y=0,z=0,parent:T.Object3D=scene){
  const o=new T.Mesh(own(g),own(m));o.position.set(x,y,z);parent.add(o);return o
 }
 const cube=own(new T.BoxGeometry());
 function box(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material,parent:T.Object3D=scene){
  const b=mesh(cube,m,x,y,z,parent);b.scale.set(w,h,d);return b
 }
 function drum(r:number,h:number,m:T.Material,x:number,y:number,z:number,parent:T.Object3D=scene){
  return mesh(new T.CylinderGeometry(r,r,h,48),m,x,y,z,parent)
 }
 const brass=own(new T.MeshPhongMaterial({color:0xcc9e60,specular:0xffefcf,shininess:31}));
 const dark=own(new T.MeshPhongMaterial({color:0x27201a,specular:0x524132}));
 const cream=own(new T.MeshLambertMaterial({color:0xf5ebd5}));
 let seed=1241;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 // Travertine and walnut grain. Occlusion, seams and dappled light are baked
 // in room space, so the pattern stays on the stone as the eye travels.
 function surface(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const el=document.createElement('canvas');el.width=w;el.height=h;
  draw(el.getContext('2d')!);
  const t=own(new T.CanvasTexture(el));t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
 }
 const stone=surface(1536,1536,c=>{
  c.fillStyle='#b79b7d';c.fillRect(0,0,1536,1536);
  for(let i=0;i<8700;i++){
   c.fillStyle=i%2?'#23170614':'#ffeace23';
   c.fillRect(rand()*1536,rand()*1536,rand()*32,rand()*2)
  }
  for(let x=0;x<1536;x+=192)for(let y=0;y<1536;y+=192){
   c.strokeStyle='#37221162';c.strokeRect(x,y,192,192);
   c.fillStyle=rand()<.5?'#71543815':'#fff6e215';c.fillRect(x,y,192,192)
  }
  const shade=c.createRadialGradient(768,768,150,768,768,800);
  shade.addColorStop(0,'#ffedc8');shade.addColorStop(.53,'#ffdeaa4d');shade.addColorStop(1,'#2b190bc2');
  c.fillStyle=shade;c.fillRect(0,0,1536,1536);
  const glint=c.createRadialGradient(0,0,0,0,0,1);
  glint.addColorStop(0,'#fff5c869');glint.addColorStop(1,'#fff3c500');c.fillStyle=glint;
  for(let j=0;j<48;j++){
   const x=rand()*1536,y=rand()*1536;
   for(let i=0;i<16;i++){
    c.save();c.translate(x+rand()*120,y+rand()*70);c.rotate(-.5);
    c.scale(8+rand()*30,6+rand()*13);c.fillRect(-1,-1,2,2);c.restore()
   }
  }
 });
 const wood=surface(512,512,c=>{
  c.fillStyle='#633c26';c.fillRect(0,0,512,512);
  for(let i=0;i<740;i++){
   const y=rand()*512;c.beginPath();c.moveTo(0,y);
   c.bezierCurveTo(170,y+rand()*15,365,y-rand()*8,512,y);
   c.lineWidth=.3+rand()*2;c.strokeStyle=i%2?'#d5a26e39':'#1c0f0938';c.stroke()
  }
 });
 const walnut=own(new T.MeshPhongMaterial({map:wood,specular:0x8a7056,shininess:28}));
 const tile=own(new T.MeshLambertMaterial({map:stone}));
 const white=own(new T.MeshBasicMaterial({color:0xffecba}));
 scene.background=new T.Color(0xf9eed7);
 scene.fog=new T.FogExp2(0xfff2d2,.00029);
 scene.add(new T.HemisphereLight(0xfff8ee,0xf2c68f,1.48));
 const sun=new T.DirectionalLight(0xffedd0,2.13);sun.position.set(3,6,1);scene.add(sun);
 const rim=new T.DirectionalLight(0xfff8bb,2.1);rim.position.set(-3,4,-4);scene.add(rim);

 // Three-dimensional colonnade around the oculus, with a narrow strip of
 // mountain scenery beyond the mullions, kept fixed in the landscape.
 const horizon=mesh(new T.CylinderGeometry(1550,1550,1270,96,1,true),
  new T.MeshBasicMaterial({color:0xe7e3d0,side:T.BackSide}),0,240,0);
 const img=new Image();
 img.onload=()=>{
  if(!alive)return;
  const view=own(new T.Texture(img));view.colorSpace=T.SRGBColorSpace;
  view.repeat.y=.212;view.offset.y=.428;
  // Use the same outer valley in each vista. Mirror repeat applies before
  // atlas coordinates, keeping interior architecture outside the aperture.
  const uv=horizon.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++){
   const u=uv.getX(i)*6+.57;
   uv.setX(i,.785+.21*(1-Math.abs((u%2)-1)))
  }
  view.needsUpdate=true;
  const m=horizon.material as T.MeshBasicMaterial;m.map=view;m.color.setHex(0xfffce6);m.needsUpdate=true;
  dirty=true;wake()
 };
 img.src=vista;
 // Ring disks in the ceiling and paving round the water.
 function band(inner:number,outer:number,y:number,m:T.Material){
  const ring=mesh(new T.RingGeometry(inner,outer,128),m,0,y,0);
  ring.rotation.x=y>300?pi/2:-pi/2;return ring
 }
 function wall(r:number,h:number,y:number,material:T.Material,arc=turn,from=0){
  material.side=T.DoubleSide;
  return mesh(new T.CylinderGeometry(r,r,h,128,1,true,from,arc),material,0,y,0)
 }
 const floor=new T.Group();scene.add(floor);
 for(const [i,o,h,m] of [[453,1080,6,tile],[450,454,6.5,brass],[457,462,6.5,dark],[768,774,6.5,brass]] as const)
  floor.add(band(i,o,h,m));
 floor.add(wall(451,13,0,dark));
 wall(939,490,247,tile,pi*.93,-pi*.46);
 wall(937,28,19,dark);wall(937,4,35,brass);
 wall(936,39,471,walnut);wall(933,5,450,brass);
 band(330,977,490,dark);wall(330,39,502,brass);wall(329,6,482,white);
 // Radial slats and slender window bars share their geometry and draw calls.
 function repeat(count:number,r:number,y:number,w:number,h:number,d:number,m:T.Material){
  const batch=new T.InstancedMesh(cube,m,count);
  const item=new T.Object3D();
  for(let i=0;i<count;i++){
   const a=i*turn/count;
   item.position.set(r*Math.sin(a),y,r*Math.cos(a));item.rotation.y=a;
   item.scale.set(w,h,d);item.updateMatrix();batch.setMatrixAt(i,item.matrix)
  }
  scene.add(own(batch))
 }
 repeat(212,642,481,10,17,605,walnut);
 repeat(22,908,241,6,470,13,dark);
 repeat(11,895,241,27,470,38,walnut);
 repeat(11,874,241,3,470,4,brass);
 // The original bonsai grows from a moss island. Only the upper canopy
 // moves in the breeze. Its trunk and base remain rooted on the rocks.
 const tree=new T.Group();scene.add(tree);const releaseTree=addBonsai(tree);
 tree.position.set(0,-122,-22);tree.scale.set(1.31,1.38,1.42);
 tree.traverse(obj=>{
  if(!(obj instanceof T.Mesh))return;
  const m=obj.material as T.MeshPhongMaterial;
  m.onBeforeCompile=shader=>{
   shader.uniforms.snBreeze=breeze;
   shader.vertexShader='uniform float snBreeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n transformed.x += smoothstep(180.,400.,position.y)*sin(snBreeze+position.z*.018+position.x*.015)*3.8;')
  }
 });
 const breeze={value:0};
 const rocks=new T.InstancedMesh(own(new T.DodecahedronGeometry(1,0)),own(new T.MeshLambertMaterial({flatShading:true})),94);
 const item=new T.Object3D();
 for(let i=0;i<rocks.count;i++){
  const a=turn*i/rocks.count,r=.55+rand()*.44;
  item.position.set(231*r*Math.sin(a),rand()*21-4,168*r*Math.cos(a)-8);
  item.rotation.set(rand()*.3,a,rand()*.6);
  item.scale.set(27+rand()*53,14+rand()*32,30+rand()*30);item.updateMatrix();
  rocks.setMatrixAt(i,item.matrix);rocks.setColorAt(i,new T.Color([0x444333,0x605946,0x676832,0x304631,0x465833][i%5]))
 }
 scene.add(own(rocks));
 const moss=mesh(new T.SphereGeometry(1,48,18),new T.MeshLambertMaterial({color:0x465535}),0,-6,-12);
 moss.scale.set(235,32,155);
 const blades=own(new T.InstancedMesh(own(new T.OctahedronGeometry(1)),own(new T.MeshLambertMaterial({flatShading:true})),972));
 for(let i=0;i<blades.count;i++){
  const a=turn*Math.floor(i/18)/54;
  const bend=i%18*(turn/18),height=15+rand()*31;
  item.position.set(170*Math.sin(a)+14*Math.cos(bend),25+rand()*14,126*Math.cos(a)+12*Math.sin(bend)-6);
  item.rotation.order='YXZ';item.rotation.set(.3+rand()*.96,pi*.5-bend,0);
  item.scale.set(3+rand()*4,height,1.4);item.updateMatrix();
  blades.setMatrixAt(i,item.matrix);blades.setColorAt(i,new T.Color([0x40593a,0x829337,0x8e9940,0x274331,0x52662e][i%5]))
 }
 scene.add(blades);

 // Joinery, lamp, linen and a leather notebook on the reading bench.
 const seat=new T.Group();scene.add(seat);seat.position.set(-456,7,383);seat.rotation.y=.69;
 box(0,34,0,294,13,100,walnut,seat);box(0,27,0,293,2,99,brass,seat);
 for(const x of [-126,126])box(x,14,0,14,28,89,walnut,seat);
 box(-32,70,-42,170,63,11,walnut,seat).rotation.x=-.13;
 const cushion=mesh(new T.SphereGeometry(1,32,16),cream,-37,66,-17,seat);
 cushion.scale.set(56,34,17);cushion.rotation.set(-.21,.06,-.15);
 drum(17,3,brass,-124,42,6,seat);drum(1.7,114,brass,-124,100,6,seat);
 box(-105,156,6,40,3,3,brass,seat);drum(11,13,brass,-85,151,6,seat);drum(10,2,white,-85,144,6,seat);
 const lamp=new T.PointLight(0xffce88,5400,190,2);lamp.position.set(-85,137,6);seat.add(lamp);
 const journal=new T.Group();seat.add(journal);journal.position.set(73,42,10);journal.rotation.y=-.14;
 box(0,0,0,58,2,71,dark,journal);box(0,5,0,55,9,68,cream,journal);box(0,10,0,58,2,71,dark,journal);
 box(-28,5,0,3,11,71,dark,journal);box(19,6,0,3,12,72,brass,journal);
 const seal=mesh(new T.TorusGeometry(9,1,6,32),brass,-3,11,0,journal);seal.rotation.x=pi/2;
 const shadow=surface(128,128,g=>{
  const fade=g.createRadialGradient(64,64,0,64,64,64);
  fade.addColorStop(0,'#231209df');fade.addColorStop(.52,'#321e0fa5');fade.addColorStop(1,'#21130500');
  g.fillStyle=fade;g.fillRect(0,0,128,128)
 });
 const cast=mesh(new T.PlaneGeometry(502,190),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}) ,-456,7,383,floor);
 cast.rotation.order='YXZ';cast.rotation.set(-pi/2,.69,0);

 // A mirrored camera captures the *real* room only when the view changes.
 // Ripples perturb the lookup at the surface, not the scenery or the camera.
 const size=new T.Vector2(),drop=new T.Vector3(300,136,-10);
 const water=mesh(new T.CircleGeometry(452,128),new T.ShaderMaterial({
  uniforms:{pond:{value:mirror.texture},clock:breeze,res:{value:size},drop:{value:drop}},
  vertexShader:`
   varying vec2 p;
   void main(){
    vec4 world=modelMatrix*vec4(position,1.);
    p=world.xz;
    gl_Position=projectionMatrix*viewMatrix*world;
   }`,
  fragmentShader:`
   uniform sampler2D pond;
   uniform vec2 res;
   uniform float clock;
   uniform vec3 drop;
   varying vec2 p;
   vec2 wave(vec2 d,float t){
    float r=length(d);
    float crest=r-80.*t;
    return d/(r+1.)*sin(crest*.32)*exp(-abs(crest)*.035)*smoothstep(0.,.16,t)*(1.-smoothstep(1.,3.5,t));
   }
   void main(){
    vec2 uv=gl_FragCoord.xy/res;
    uv.y=1.-uv.y;
    float a=sin(p.x*.024+p.y*.101+clock)*sin(p.y*.12+clock*.71);
    float b=sin(p.x*.064-p.y*.143+clock*1.24)*cos(p.y*.068+clock);
    vec2 flow=vec2(a*.0017,b*.005)+wave(p-drop.xy,clock-drop.z)*.025;
    vec3 reflection=texture2D(pond,clamp(uv+flow,.001,.999)).rgb;
    vec3 col=mix(reflection,vec3(.034,.075,.065),.31)+vec3(.28,.24,.16)*pow(max(0.,a*b),4.);
    gl_FragColor=vec4(col*(1.-.63*smoothstep(420.,455.,length(p))),1.);
    #include <colorspace_fragment>
   }`
 }));water.rotation.x=-pi/2;

 let yaw=-.24,targetYaw=-.24,dist=874,targetDist=874,tilt=0,targetTilt=0;
 const clamp=T.MathUtils.clamp;
 function draw(ms:number){
  frame=0;if(!alive||document.hidden||!canvas.clientWidth)return;
  const reduced=media.matches;
  const moving=Math.abs(yaw-targetYaw)+Math.abs(tilt-targetTilt)+Math.abs(dist-targetDist)/300>.0004;
  if(!dirty&&!moving&&ms-last<40){wake();return}
  const dt=Math.min(60,Math.max(0,ms-last));last=ms;
  const factor=reduced||held?1:1-Math.exp(-dt/140);
  yaw+=(targetYaw-yaw)*factor;tilt+=(targetTilt-tilt)*factor;dist+=(targetDist-dist)*factor;
  if(!reduced)breeze.value+=dt/1000;
  if(dirty||moving){
   dirty=false;
   // An arc around the pond combined with a head turn keeps the tree in
   // view while revealing the notebook on the left or water on the right.
   const a=yaw*.51;
   const x=Math.sin(a)*dist,z=Math.cos(a)*dist;
   const y=205+(874-dist)*.11;
   const aim=new T.Vector3(380*Math.sin(yaw)-32,145+tilt+Math.min(0,yaw)*86,-34);
   camera.position.set(x,y,z);camera.lookAt(aim);
   reflected.position.set(x,-y,z);reflected.lookAt(aim.x,-aim.y,aim.z);
   water.visible=floor.visible=false;
   renderer.setRenderTarget(mirror);renderer.render(scene,reflected);
   renderer.setRenderTarget(null);
   water.visible=floor.visible=true
  }
  renderer.render(scene,camera);
  if(!reduced)wake()
 }
 function wake(){if(alive&&!frame&&!document.hidden)frame=requestAnimationFrame(draw)}
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(devicePixelRatio,1.5,1760/Math.max(w,h));
  renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false);
  renderer.getDrawingBufferSize(size);mirror.setSize(Math.round(size.x*.62),Math.round(size.y*.62));
  camera.aspect=w/h;camera.fov=clamp(62-12*camera.aspect,43,59);camera.updateProjectionMatrix();
  reflected.copy(camera);dirty=true;wake()
 }
 const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(canvas);
 const controls=new AbortController(),signal=controls.signal;
 document.addEventListener('visibilitychange',wake,{signal});
 media.addEventListener('change',wake,{signal});
 let held=false,pointer=0,startX=0,startY=0,startYaw=0,startTilt=0,moved=false;
 const ray=new T.Raycaster();
 function hit(e:PointerEvent){
  const b=canvas.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);
  return ray.intersectObjects([seat,tree,water],true)[0]
 }
 canvas.onpointerdown=e=>{
  if(held||e.button!==0)return;
  held=true;moved=false;pointer=e.pointerId;canvas.setPointerCapture(pointer);
  startX=e.clientX;startY=e.clientY;startYaw=yaw;startTilt=tilt
 };
 canvas.onpointermove=e=>{
  if(!held||pointer!==e.pointerId)return;
  const dx=e.clientX-startX,dy=e.clientY-startY;
  if(!moved&&Math.hypot(dx,dy)<5)return;
  moved=true;targetYaw=clamp(startYaw-dx*1.5/canvas.clientWidth,-1.24,1.18);
  targetTilt=clamp(startTilt+dy*340/canvas.clientHeight,-164,139);dirty=true;wake()
 };
 canvas.onlostpointercapture=canvas.onpointercancel=()=>{held=false};
 canvas.onpointerup=e=>{
  if(!held||e.pointerId!==pointer)return;held=false;
  if(moved)return;
  const h=hit(e);if(!h)return;
  if(h.object===water){
   if(!media.matches){drop.set(h.point.x,h.point.z,breeze.value);wake()}
   return
  }
  if(seat.getObjectById(h.object.id))actions.journal();else actions.reflect()
 };
 canvas.onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  switch(e.key.toLowerCase()){
   case 'arrowleft':targetYaw=clamp(targetYaw-.31,-1.24,1.18);break;
   case 'arrowright':targetYaw=clamp(targetYaw+.31,-1.24,1.18);break;
   case 'arrowup':targetDist=clamp(targetDist-88,651,885);break;
   case 'arrowdown':targetDist=clamp(targetDist+88,651,885);break;
   case 'home':targetYaw=targetTilt=0;targetDist=874;break;
   case 'enter':actions.reflect();break;
   case 'j':actions.journal();break;
   default:return
  }
  e.preventDefault();e.stopPropagation();dirty=true;wake()
 };
 resize();
 return ()=>{
  if(!alive)return;
  alive=false;controls.abort();cancelAnimationFrame(frame);resizeObserver.disconnect();img.onload=null;
  canvas.onpointerdown=canvas.onpointermove=canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=canvas.onkeydown=null;
  releaseTree();scene.clear();resources.forEach(r=>r.dispose());mirror.dispose();renderer.dispose();renderer.forceContextLoss()
 }
}
