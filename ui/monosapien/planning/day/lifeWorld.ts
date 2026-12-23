import * as T from 'three';

const mix=(a:number,b:number,k:number)=>a+(b-a)*k;
const ease=(a:number,b:number,t:number)=>{
 const k=Math.max(0,Math.min(1,(t-a)/(b-a)));return k*k*(3-2*k)
};

// A continuous field of woven lines in world space. The normal gallery
// keeps its original backdrop. During a move, parallax carries the viewer
// through the same layers of silk as the narrated introduction.
export function threadWorld(root:HTMLElement,maxPixels=1050000){
 const canvas=document.createElement('canvas');
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
 if(!gl)return;
 const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
 renderer.setClearColor(0,0);
 const room=document.createElement('div');room.className='lifeWorld';room.setAttribute('aria-hidden','true');
 room.append(canvas);
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(48,1,.09,90);
 const points:number[]=[],index:number[]=[],segments=150;
 for(let band=0;band<3;band++){
  for(let i=0;i<40;i++)for(let j=0;j<=segments;j++){
   const n=points.length/3;
   points.push(28*(j/segments-.5),i/39,band);
   if(j)index.push(n-1,n)
  }
 }
 const mesh=new T.BufferGeometry();
 mesh.setAttribute('position',new T.Float32BufferAttribute(points,3));mesh.setIndex(index);
 const silk=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  uniforms:{time:{value:0},tilt:{value:0}},
  vertexShader:`uniform float time,tilt;
   varying float opacity;varying float glint;
   void main(){
    float v=position.y;float band=position.z;
    float x=position.x;float t=time*.31+tilt;
    float a=.69*x+t+band*1.75;
    float z=-3.2*band-v*1.85+.54*sin(a*.82+v*2.);
    float y=-1.24-band*.48+(v-.5)*.84+
      sin(a+v*1.8)*.33+sin(x*.45-t*.69+v*2.4+band)*.52+
      sin(x*1.25+t+v*1.3)*.1;
    vec4 p=modelViewMatrix*vec4(x,y,z,1.);
    glint=pow(max(0.,cos(a*.5-v*.54)),12.);
    opacity=(.055+.12*glint)*(.23+.77*sin(v*3.14159))*
      (1.-smoothstep(8.,14.,abs(x)))*smoothstep(.6,4.8,-p.z);
    gl_Position=projectionMatrix*p;
   }`,
  fragmentShader:`varying float opacity;varying float glint;
   void main(){gl_FragColor=vec4(mix(vec3(.78,.76,.74),vec3(1.,.78,.5),glint),opacity);}`
 });
 const lines=new T.LineSegments(mesh,silk);lines.frustumCulled=false;scene.add(lines);
 const sparks:number[]=[];
 let seed=51;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(let i=0;i<260;i++)sparks.push((random()-.5)*21,(random()-.5)*5-1,-random()*10+3);
 const dust=new T.BufferGeometry();dust.setAttribute('position',new T.Float32BufferAttribute(sparks,3));
 const pearl=new T.PointsMaterial({size:.014,color:0xffdfaf,opacity:.32,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 scene.add(new T.Points(dust,pearl));
 let w=0,h=0,dead=false;
 function draw(time:number,x:number,y:number,z:number,heading:number,tilt:number){
  const width=root.clientWidth,height=root.clientHeight;
  if(dead||!width||!height)return;
  if(w!==width||h!==height){
   w=width;h=height;
   cam.aspect=w/h;cam.fov=w<h?55:45;cam.updateProjectionMatrix();
   renderer.setPixelRatio(Math.min(1.55,devicePixelRatio||1,Math.sqrt(maxPixels/(w*h))));
   renderer.setSize(w,h,false)
  }
  cam.position.set(x,y,z);cam.lookAt(x+heading,y-.24,z-7.5);
  silk.uniforms.time.value=time;silk.uniforms.tilt.value=tilt;
  renderer.render(scene,cam)
 }
 function dispose(){
  if(dead)return;
  dead=true;room.remove();mesh.dispose();silk.dispose();dust.dispose();pearl.dispose();
  renderer.dispose();renderer.forceContextLoss()
 }
 root.prepend(room);
 return {draw,dispose,room,canvas,lost:()=>gl.isContextLost()}
}

export function lifeWorld(root:HTMLElement){
 // Keep the same framing when the original figure falls back to its CPU
 // renderer. Never allocate a second GPU context just to show a still image.
 const silk=document.getElementById('silk')!,parent=silk.parentNode!,next=silk.nextSibling;
 const software=silk.querySelector('[data-renderer=software]');
 const world=software?undefined:threadWorld(root,760000);
 const room=world?.room||document.createElement('div');
 if(!world){
  room.className='lifeWorld';room.setAttribute('aria-hidden','true');
  root.prepend(room)
 }
 const portrait=document.createElement('div'),shade=document.createElement('div');
 portrait.className='lifePortrait';shade.className='lifePortrait lifeShade';room.append(shade,portrait);
 const words=root.querySelectorAll<HTMLElement>('.memoryWords span');
 const start=[0,.155,.33],finish=[.16,.31,.49];
 let previous=-100,ambient=-100,glow=0,dead=false,lastScene=-1;
 function draw(n:number,t:number,sec:number,pose?:{size:number,y:number},refit=false){
  if(dead||(!refit&&n===lastScene&&sec-previous<.029))return;
  const w=root.clientWidth,h=root.clientHeight;
  if(!w||!h)return;
  previous=sec;
  const phase=n+t,home=ease(15,15.65,phase),leave=ease(1,1.43,phase);
  const focus=ease(2.48,3.48,phase);
  const visiting=n>=3&&n<15;
  const inside=visiting?ease(.143,.299,t)*(1-ease(.887,.989,t)):0;
  const sway=Math.sin(phase*.86);
  // The figure renders at its own cadence. Cap background work while the
  // guide speaks and avoid invalidating a full-screen gradient every frame.
  if(refit||n!==lastScene||sec-ambient>=.041){
   const depth=8.7-2.8*leave-2.85*focus+.38*Math.cos(2*Math.PI*phase)*focus+4.9*home-1.75*inside;
   world?.draw(sec,1.3*sway,1.32-.64*focus-.18*inside,depth,-sway*.72,phase*.42);
   ambient=sec;
   const nextGlow=Math.round(50+sway*10);
   if(glow!==nextGlow){glow=nextGlow;room.style.setProperty('--glowX',glow+'%')}
  }
  lastScene=n;
  const upright=w<=680&&w<=h;
  const interview=root.dataset.interview;
  const atStop=visiting&&interview==='pillar'?1:inside;
  // Step beside the words, turn towards the collection, then come back
  // to centre. Reserve the lower third for live answers on first arrival.
  const side=interview==='intro'?0:leave*(1-home);
  const hero=Math.min(h*.61,w*1.035);
  const beside=upright?Math.min(w*.55,h*.29):Math.min(w*.39,h*.61);
  const guideSize=pose?.size??(upright?Math.min(w*.6,h*.23):Math.min(w*.44,h*.63));
  const size=visiting?guideSize*mix(.84,1,atStop):mix(hero*mix(.94,1,ease(0,.56,phase)),beside,side);
  const x=w*(visiting?upright ? .5 : mix(.178,w<=900 ? .208 : .238,atStop):mix(.5,upright ? .50 : .769,side));
  const y=pose?.y??h*(visiting?(upright ? .19 : .414):mix(.357,upright ? .231 : .409,side));
  const opacity=visiting?atStop:n===15?home:1-ease(2.7,3,phase);
  portrait.style.transform='translate3d('+x+'px,'+y+'px,0) scale('+size/650+')';
  shade.style.transform=portrait.style.transform;
  shade.style.opacity=portrait.style.opacity=String(opacity);
  if(n===1){
   words.forEach((p,i)=>{
    const v=ease(start[i],finish[i],t);
    p.style.opacity=String(v*(1-ease(.75,1,t)));
    p.style.transform='translateY('+((1-v)*12)+'px)'
   })
  }
 }
 function dispose(){
  if(dead)return;
  dead=true;parent.insertBefore(silk,next?.parentNode===parent?next:null);
  delete root.dataset.space;
  if(world)world.dispose();else room.remove()
 }
 try{portrait.append(silk);root.dataset.space=world?'on':'cpu';draw(0,0,0)}catch(err){dispose();throw err}
 return {draw,dispose,lost:()=>!!world?.lost()}
}
