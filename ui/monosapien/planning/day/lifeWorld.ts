import * as T from 'three';
import {hall} from './hall';
import {names} from './craft';
import {inner} from './motionInner';

// Distances in metres. The camera follows the thread into a circular archive.
// All instances and textures are local to one visit. No user content is drawn
// on a GPU surface. The live portrait keeps its existing renderer and gestures.
const tau=Math.PI*2,{cos,sin,PI}=Math;
const V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const smooth=(x:number)=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
const ease=(x:number,a:number,b:number)=>smooth((x-a)/(b-a));
function canvasTexture(w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d')!;paint(c);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;return tex
}
export function lifeWorld(root:HTMLElement){
 const canvas=document.createElement('canvas');
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power'});
 if(!gl)return;
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:true});
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(48,1,.09,64);
 const tint=0x0b0b0e;
 scene.background=new T.Color(tint);scene.fog=new T.FogExp2(tint,.046);
 const room=document.createElement('div');
 room.className='lifeWorld';room.append(canvas);
 const silk=document.getElementById('silk')!,parent=silk.parentNode!,next=silk.nextSibling;
 const portrait=document.createElement('div');portrait.className='lifePortrait';const shade=document.createElement('div');shade.className='lifePortrait lifeShade';room.append(shade,portrait);
 const mats=new Set<T.Material>(),geos=new Set<T.BufferGeometry>(),textures=new Set<T.Texture>();
 const add=(o:T.Object3D)=>{scene.add(o);return o};
 const light=(color:number,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1});
 const geo=(g:T.BufferGeometry,m:T.Material)=>new T.Mesh(g,m);
 const glow=canvasTexture(128,128,c=>{
  const grad=c.createRadialGradient(64,64,0,64,64,64);
  for(const [p,v] of [[0,1],[.05,.85],[.17,.36],[.4,.1],[.68,.025],[1,0]])grad.addColorStop(p,'rgba(255,255,255,'+v+')');
  c.fillStyle=grad;c.fillRect(0,0,128,128)
 });
 function bloom(x:number,y:number,z:number,w:number,h:number,opacity:number,color=0xffd7a0){
  const p=new T.Sprite(new T.SpriteMaterial({map:glow,opacity,color,depthWrite:false,blending:T.AdditiveBlending}));
  p.position.set(x,y,z);p.scale.set(w,h,1);scene.add(p);return p
 }
 const hallTick=hall(scene);
 // Polished dark floor with subtle grain, seams and long, broken reflections
 // of the portico lights. The two pools of light are fixed in world space.
 const floorMat=new T.ShaderMaterial({uniforms:{uTime:{value:0},fire:{value:new T.Vector3()}},
  vertexShader:`varying vec3 P;
   void main(){vec4 world=modelMatrix*vec4(position,1.);P=world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`,
  fragmentShader:`varying vec3 P;
   uniform float uTime;uniform vec3 fire;
   float hash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
   float shine(float x,float w){return w*w/(w*w+x*x);}
   void main(){
    vec2 p=P.xz;vec3 ray=normalize(P-cameraPosition);
    float grit=hash(floor(p*vec2(68.,175.)));
    float ripple=(hash(floor(p*vec2(4.,80.)))-.5)*.1+(grit-.5)*.12;
    vec2 q=p+ray.xz*min(6.,1.2/max(.07,-ray.y));
    float walls=shine(abs(q.x)-4.65+ripple,.25)*(.38+.62*cos(q.y*1.94)*cos(q.y*1.94));
    float echo=shine(q.x-.25+ripple,.22)*shine(q.y-4.2,1.2);
    vec2 r=q-vec2(0.,-19.);float a=atan(r.x,-r.y);
    float ring=shine(length(r)-6.6+ripple,.76)*(.08+.82*pow(abs(cos((a+.2244)*7.)),14.));
    float gold=shine(p.x-fire.x+ripple,.12)*shine(p.y-fire.z-1.0,1.6);
    float falloff=exp(-.063*length(cameraPosition-P));
    vec2 cell=abs(fract(.5+p/2.4)-.5);float edge=min(cell.x,cell.y);
    float tile=1.-smoothstep(.0,max(.0015,fwidth(edge)),edge);
    float path=shine(abs(p.x)-1.97,.007)*smoothstep(-16.,-12.,p.y);
    vec3 base=vec3(.005,.0053,.0061)*(.55+grit*.53);
    vec3 warm=vec3(1.,.73,.47)*(.14*walls+.1*ring+.32*gold+.13*path);
    vec3 c=base+(warm+vec3(.18,.167,.143)*echo)*(.29+grit*.67)*falloff;
    c*=1.-tile*.52;
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
   }`});
 const floor=geo(new T.PlaneGeometry(54,76),floorMat);floor.position.z=-9;floor.rotation.x=-PI/2;add(floor);
 const champagne=light(0x988265),stone=light(0x16161a);
 function disc(r:number,h:number,y:number,m:T.Material,z=4.2){
  const o=geo(new T.CylinderGeometry(r,r,h,96),m);o.position.set(0,y,z);scene.add(o)
 }
 disc(1.48,.14,.07,stone);disc(1.42,.013,.146,champagne);disc(1.29,.1,.2,light(0x232121));
 disc(1.275,.017,.25,light(0xdcc6a6));disc(1.22,.07,.29,light(0x19181a));
 bloom(0,.36,4.2,3.9,.62,.47);bloom(0,2.5,3.55,6.5,7.3,.15,0xffe2bc);
 // Twelve engraved alcoves arranged around the viewer with a two-bay
 // entrance. Ribbed wall and cornices are instanced rather than cloned.
 // The entrance parts just before the camera crosses the threshold.
 const fold=canvasTexture(768,512,c=>{
  const surface=c.createLinearGradient(0,0,768,0);
  for(const [k,color] of [[0,'#0e0e11'],[.28,'#262529'],[.7,'#101014'],[1,'#252221']] as const)surface.addColorStop(k,color);
  c.fillStyle=surface;c.fillRect(0,0,768,512);
  for(let i=0;i<768;i+=12){
   c.fillStyle='#05050890';c.fillRect(i,0,6,512);
   c.fillStyle='#dfcdaa22';c.fillRect(i+7,0,1,512)
  }
  for(const x of [6,32,740,765]){
   c.fillStyle=x===765?'#ffdeae':'#9e8765';c.fillRect(x,0,2,512)
  }
 });
 const wing=new T.PlaneGeometry(4.87,8.6);
 const doors=[-1,1].map(sign=>{
  const panel=geo(wing,new T.MeshBasicMaterial({map:fold,side:T.DoubleSide}));
  panel.position.set(2.43*sign,4.3,-13.7);panel.scale.x=-sign;scene.add(panel);return panel
 });
 const seam=bloom(0,2.75,-13.63,.25,11,.23);
 const N=14,d=tau/N,centre=-19;
 const arch=new T.Group();arch.position.z=centre;scene.add(arch);
 const wall=geo(new T.CylinderGeometry(7.55,7.55,11,100,1,true,PI+d*2,tau-4*d),
 new T.MeshBasicMaterial({color:0x111013,side:T.DoubleSide}));
 wall.rotation.y=PI;wall.position.y=5.49;arch.add(wall);
 const flutes=new T.InstancedMesh(new T.BoxGeometry(.032,9,.12),new T.MeshBasicMaterial(),528);
 const pose=new T.Object3D();
 for(let i=0;i<528;i++){
  const a=(i/44-6)*d,frac=(i%44)/44;
  const k=.06+.24*Math.pow(Math.abs(frac-.5)*2,6)+.02*cos(i*1.72);
  pose.position.set(7.32*sin(a),4.5,-7.32*cos(a));pose.rotation.y=-a;pose.updateMatrix();flutes.setMatrixAt(i,pose.matrix);
  flutes.setColorAt(i,new T.Color(k*k,.88*k*k,.73*k*k))
 }
 arch.add(flutes);
 const ceiling=geo(new T.CylinderGeometry(5.1,7.55,2.6,96,1,true),
 new T.MeshBasicMaterial({color:0x272422,side:T.BackSide}));ceiling.position.y=8.7;arch.add(ceiling);
 const hoops=[.11,.22,5.94,6,7.1,7.16,7.2,7.28,7.36,7.45,7.56,7.7,7.9,8.1,8.38,8.7];
 const ribbons=new T.InstancedMesh(new T.TorusGeometry(1,.002,4,100,tau-2*d).rotateZ(PI/2+d),champagne,hoops.length);
 hoops.forEach((y,i)=>{
  const r=7.28-Math.max(0,y-7.12)*.8;pose.position.set(0,y,0);pose.rotation.set(PI/2,0,0);pose.scale.set(r,r,r);pose.updateMatrix();ribbons.setMatrixAt(i,pose.matrix)
 });
 arch.add(ribbons);
 const panels=new T.Group();panels.position.z=centre;scene.add(panels);
 const door=new T.Shape();door.moveTo(-1.38,0);door.lineTo(1.38,0);door.lineTo(1.38,3.6);
 door.absarc(0,3.6,1.38,0,PI,false);door.closePath();
 const doorGeo=new T.ExtrudeGeometry(door,{depth:.15,bevelEnabled:false,curveSegments:22});
 const trim=new T.BufferGeometry().setFromPoints(door.getPoints(30).map(p=>V(p.x,p.y,.16)));
 const panelMat=light(0x171619),edges=new T.LineBasicMaterial({color:0x9b8464});
 const portalTexture=canvasTexture(320,520,c=>{
  const g=c.createRadialGradient(154,244,5,160,245,268);
  g.addColorStop(0,'#353333');g.addColorStop(.65,'#141417');g.addColorStop(1,'#060609');
  c.fillStyle=g;c.fillRect(0,0,320,520);
  for(let n=0;n<80;n++){c.fillStyle='rgba(255,235,208,'+(.013+.008*sin(n*.45))+')';c.fillRect(n*4,0,1,520)}
 });
 const doorFront=new T.ShapeGeometry(door,30),pos=doorFront.getAttribute('position');
 for(let i=0;i<pos.count;i++)doorFront.getAttribute('uv').setXY(i,(pos.getX(i)+1.38)/2.76,pos.getY(i)/5);
 const faceMat=new T.MeshBasicMaterial({map:portalTexture});
 const artworks=(window as any).pictures.signatures;
 const artShape=new T.PlaneGeometry(2.49,1.164),letterShape=new T.PlaneGeometry(2.4,.8);
 const healthImage=new Image();healthImage.src=artworks[2];
 const health=canvasTexture(600,280,()=>{}),ctx=health.image.getContext('2d')!;
 let lastPaint=-1;
 const sockets:T.Sprite[]=[];
 for(let i=0;i<12;i++){
  const angle=(i-1.5+(i>=8?2:0))*d,gate=new T.Group();gate.rotation.y=-angle;
  gate.position.set(6.88*sin(angle),.16,-6.88*cos(angle));panels.add(gate);
  gate.add(geo(doorGeo,panelMat));const face=geo(doorFront,faceMat);face.position.z=.153;gate.add(face);
  gate.add(new T.Line(trim,edges));const inset=new T.Line(trim,edges);inset.scale.set(.95,.97,1);gate.add(inset);
  const ink=canvasTexture(768,256,c=>{
   c.textAlign='center';c.fillStyle='#f5dec0';c.font='38px Manrope, sans-serif';
   c.fillText(String(i+1).padStart(2,'0'),384,58);c.fillStyle='#fff7e9';
   c.font='95px Georgia, serif';c.fillText(names[i],384,194,714)
  });
  const label=geo(letterShape,new T.MeshBasicMaterial({map:ink,transparent:true,depthWrite:false}));
  label.position.set(0,1.59,.19);gate.add(label);
  const map=i===2?health:new T.TextureLoader().load(artworks[i]);
  map.colorSpace=T.SRGBColorSpace;
  const art=geo(artShape,new T.MeshBasicMaterial({map,blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  // Feather the edge so each engraving reads as light on stone.
  art.material.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    '#include <map_fragment>\n diffuseColor.a *= 1.0 - smoothstep(.66,.998,max(abs(vMapUv.x-.5),abs(vMapUv.y-.5))*2.0);')
  };
  art.position.set(0,2.83,.205);gate.add(art);
  const socket=bloom(6.53*sin(angle),3.96,centre-6.53*cos(angle),1,1,.45);sockets.push(socket);
  const pin=geo(new T.OctahedronGeometry(.045),light(0xffdfb5));pin.position.set(0,3.8,.34);gate.add(pin)
 }
 const focus=V(6.53*sin(.5*d),3.96,centre-6.53*cos(.5*d));
 const star=bloom(0,0,0,1.35,1.35,1),spark=geo(new T.OctahedronGeometry(.049),light(0xfff6d5));
 scene.add(spark);
 const flare=bloom(0,0,0,2.9,.11,.89);
 const track=new T.CatmullRomCurve3([V(.15,1.6,4.1),V(1.58,1.25,3.15),V(1.32,1.08,1.7),V(-.58,1.4,-1.4),
 V(-.86,1.75,-4.05),V(.94,1.47,-7.7),V(.55,.98,-10.8),V(-.65,1.36,-14.65),V(-1.9,1.92,-17.9),V(-1.28,2.46,-20.7),V(1,2.42,-22.5),V(1.9,2.6,-23.85),focus]);
 const trailCount=430,filaments:T.Line[]=[];
 for(let k=0;k<7;k++){
  const pts:T.Vector3[]=[];
  for(let i=0;i<=trailCount;i++){
   const t=i/trailCount,p=track.getPointAt(t),a=33*t+k*tau/6,r=k===0?0:(.04+.12*Math.pow(sin(t*PI*6),2))*sin(PI*t);
   p.x+=r*cos(a);p.y+=r*sin(a);pts.push(p)
  }
  const trail=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:k?0xd4ab75:0xffdfab,transparent:true,blending:T.AdditiveBlending,opacity:k?.28:.85,depthWrite:false}));
  scene.add(trail);filaments.push(trail)
 }
 // A single continuous path. Tangents through the waypoints keep the
 // viewer moving between phrases instead of stopping at each caption.
 const keys=(p:number[][])=>new T.CatmullRomCurve3(p.map(v=>V(v[0],v[1],v[2])),false,'catmullrom',.45);
 const camera=keys([
  [-.4,1.75,11.8],[.05,1.96,10.52],[.72,1.96,9.22],
  [1.72,1.83,6.65],[1.55,1.66,2.15],
  [.22,1.68,-.87],[-.59,1.8,-4.85],
  [-.97,1.68,-11.4],[-1.45,1.57,-17.2],
  [.1,1.87,-20.18],[1.11,2.07,-21.42],
  [1.2,2,-21.12],[1.11,2,-20.92]]);
 const target=keys([
  [0,1.85,4.2],[0,1.86,4.2],[0,1.96,4.2],
  [.32,1.95,.1],[-.45,1.9,-4.4],
  [.1,1.82,-7.7],[.15,1.8,-12],
  [-2.85,2.05,-20.3],[.1,1.96,-24.5],
  [1.3,2.17,-25.8],[1.46,2.34,-25.7],
  [1.48,2.34,-25.6],[1.45,2.34,-25.5]]);
 const progress=[0,.003,.035,.107,.211,.305,.452,.65,.81,.925,1,1,1];
 const from=V(0,0,0),to=V(0,0,0),project=V(0,0,0),starPos=V(0,0,0);
 let w=0,h=0,level=.4,last=0,frame=0,alive=true,px=0,py=0,cx=0,cy=0,aspect=1;
 function resize(){
  w=root.clientWidth;h=root.clientHeight;aspect=w/h;
  if(w<=0||h<=0)return;
  cam.aspect=aspect;cam.fov=aspect<.7?67:aspect<1?54:48;
  cam.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65,Math.sqrt(1550000*level/(w*h))));
  renderer.setSize(w,h,false)
 }
 function move(e:PointerEvent){
  if(e.pointerType!=='mouse')return;
  px=(e.clientX/innerWidth-.5)*.24;py=(e.clientY/innerHeight-.5)*.13
 }
 function draw(n:number,t:number,sec:number){
  const now=performance.now();
  if(now-last<21&&t>.01)return;
  // Start small, then spend more pixels only on devices with frame time to spare.
  if(frame===5||frame===18||frame===45){
   const next=now-last>68?Math.max(.135,level*.52):now-last<40?Math.min(1,level*1.65):level;
   if(next!==level){level=next;resize()}
  }
  last=now;frame++;
  const s=Math.max(0,Math.min(11.999,2*(n+Math.min(t,1)))),k=Math.floor(s),frac=s-k;
  camera.getPoint(s/12,from);target.getPoint(s/12,to);
  const small=aspect<.8;
  cx+=(px-cx)*.035;cy+=(py-cy)*.035;
  from.x+=cx;from.y+=cy;to.x-=cx*.26;
  from.z+=small?(1.16*ease(s,6,9)):0;
  cam.position.copy(from);cam.lookAt(to);cam.updateMatrixWorld();
  const u=progress[k]+(progress[k+1]-progress[k])*frac;
  track.getPointAt(u,starPos);
  const shine=ease(s,.65,1.95)*(1-ease(s,9.94,10.24));
  const open=ease(s,5.35,6.86);
  for(const [i,door] of doors.entries())door.position.x=(i===0?-1:1)*(2.43+open*4.92);
  seam.material.opacity=(.14+.5*ease(s,4.9,5.45))*(1-ease(s,5.4,6.1));
  for(const o of [spark,star,flare]){o.position.copy(starPos);o.visible=shine>.005}
  spark.rotation.y=sec;star.material.opacity=shine*.95;flare.material.opacity=shine*(.5+sin(sec*3)*.18);
  sockets[2].material.opacity=.3+ease(s,9.4,10)*1.05;
  sockets[2].scale.setScalar(1.15+ease(s,9.55,10)*(2+sin(s*6)*.5));
  for(const [i,line] of filaments.entries()){
   const a=Math.max(0,Math.floor(u*trailCount)-113);
   line.geometry.setDrawRange(a,Math.max(0,Math.floor(u*trailCount)-a+1));
   (line.material as T.LineBasicMaterial).opacity=shine*(i?.21:.84)
  }
  floorMat.uniforms.fire.value.copy(starPos);floorMat.uniforms.uTime.value=sec;
  if(typeof hallTick==='function')hallTick(sec);
  if(n>=3&&sec-lastPaint>.065&&healthImage.naturalWidth){
   ctx.save();ctx.clearRect(0,0,600,280);inner(ctx,2,sec,healthImage,true);ctx.restore();health.needsUpdate=true;lastPaint=sec
  }
  const end=ease(s,10.1,11.48);
  const intro=1-ease(s,1.86,2.65);
  if(intro>0){
   project.set(0,2.38,4.2).project(cam);
   const z=cam.position.distanceTo(V(0,2.38,4.2));
   const height=Math.min(h*.91,w*1.18,3.26*h/(z*2*Math.tan(cam.fov*PI/360)));
   portrait.style.transform='translate3d('+((project.x+1)*.5*w)+'px,'+((1-project.y)*.5*h)+'px,0) scale('+height/650+')';
  }else if(end>0){
   const height=Math.min(h*.68,w*1.04);
   portrait.style.transform='translate3d('+w*.5+'px,'+h*.409+'px,0) scale('+(height*(.84+end*.16)/650)+')'
  }
  shade.style.transform=portrait.style.transform;
  shade.style.opacity=portrait.style.opacity=String(Math.max(intro,end));
  canvas.style.opacity=String(1-end*.97);
  if(n===1){
   const parts=root.querySelectorAll('.memoryWords span');
   parts.forEach((p:HTMLElement,i)=>{
    const v=ease(t,[0,.155,.33][i],[.16,.31,.49][i]);
    p.style.opacity=String(v*(1-ease(t,.75,1)));
    p.style.transform='translateY('+((1-v)*12)+'px)'
   })
  }
  renderer.render(scene,cam)
 }
 function dispose(){
  if(!alive)return;
  alive=false;
  window.removeEventListener('resize',resize);window.removeEventListener('pointermove',move);
  parent.insertBefore(silk,next?.parentNode===parent?next:null);room.remove();delete root.dataset.space;
  scene.traverse((object:any)=>{
   if(object.geometry)geos.add(object.geometry);
   for(const mat of [object.material||[]].flat()){mats.add(mat);if(mat.map)textures.add(mat.map)}
   if(object.isInstancedMesh)object.dispose()
  });
  for(const v of [...mats,...geos,...textures])v.dispose();
  renderer.dispose();renderer.forceContextLoss()
 }
 try{
  root.prepend(room);portrait.append(silk);root.dataset.space='on';
  resize();window.addEventListener('resize',resize);window.addEventListener('pointermove',move);
  draw(0,0,0)
 }catch(err){dispose();throw err}
 return {draw,dispose,lost:()=>gl.isContextLost()}
}
