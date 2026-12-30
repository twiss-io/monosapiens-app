import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

type Action='primary'|'secondary'|'talk';
type Data={title:string;subtitle:string;lines:string[]};
const pi=Math.PI,tau=pi*2;

// These are separate rooms. Nothing in the scene owns the renderer, the
// user's data or navigation. The host registers each actual object for picking.
export function buildStudio(
 scene:T.Scene,n:number,focus:(obj:T.Object3D,action:Action)=>void,
 own:<A extends {dispose:()=>void}>(v:A)=>A,data:Data
):void{
 const work=n===8;
 const room=new T.Group();room.name=work?'Boardroom':'Planning studio';scene.add(room);
 let seed=work?76:81;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const cube=own(new T.BoxGeometry());
 const round=own(new RoundedBoxGeometry(1,1,1,2,.09));
 const tile=own(new T.PlaneGeometry(1,1));
 const barrel=own(new T.CylinderGeometry(1,1,1,48));
 const globe=own(new T.SphereGeometry(1,22,14));
 const materials=new Map<number,T.Material>();
 function paint(color:number){
  if(!materials.has(color))materials.set(color,own(new T.MeshPhongMaterial({color,specular:0x34312d,shininess:20})));
  return materials.get(color)!
 }
 function canvas(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const el=document.createElement('canvas');el.width=w;el.height=h;
  draw(el.getContext('2d')!);
  const t=own(new T.CanvasTexture(el));t.anisotropy=4;t.colorSpace=T.SRGBColorSpace;return t
 }
 const glow=(color:number)=>own(new T.MeshBasicMaterial({color}));
 const brass=own(new T.MeshPhongMaterial({color:0xc79c5e,specular:0xffebc0,shininess:38}));
 const dusk=paint(0x24221f),warm=glow(0xffe5ac),paper=paint(0xf4e6c9),night=paint(0x14191a);
 const timber=own(new T.MeshPhongMaterial({map:canvas(1024,256,c=>{
  c.fillStyle=work?'#593725':'#845535';c.fillRect(0,0,1024,256);
  for(let j=0;j<1340;j++){
   const y=random()*256;c.beginPath();c.moveTo(0,y);
   c.bezierCurveTo(400,y+random()*20,763,y-10+random()*10,1024,y);
   c.strokeStyle=j%4?'#3a1f0c26':'#dbaf7740';c.lineWidth=random()*1.6;c.stroke()
  }
 }),specular:0x725442,shininess:46}));
 const plaster=own(new T.MeshLambertMaterial({map:canvas(512,512,c=>{
  const grad=c.createLinearGradient(0,0,0,512);
  ['#ac9279','#ebd9be','#f5e9d6','#c1ac95'].forEach((color,i)=>grad.addColorStop(i/3,color));
  c.fillStyle=grad;c.fillRect(0,0,512,512);
  for(let i=0;i<12000;i++){
   c.fillStyle=i%3?'#36231112':'#fffcdf37';c.fillRect(random()*512,random()*512,random()*16,random()*2.3)
  }
 })}));
 const shade=own(new T.MeshBasicMaterial({
  map:canvas(128,128,c=>{
   const fade=c.createRadialGradient(64,64,0,64,64,64);
   fade.addColorStop(0,'#1b0f07ea');fade.addColorStop(.46,'#140d04ae');fade.addColorStop(1,'#12090400');
   c.fillStyle=fade;c.fillRect(0,0,128,128)
  }),transparent:true,depthWrite:false
 }));
 // Keep the selectable objects in independent groups. Repeated elements
 // (wall battens, chair frames, leaves) are packed into instances per group.
 function group(parent:T.Object3D,x=0,y=0,z=0,ry=0){
  const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;parent.add(g);return g
 }
 function part(p:T.Object3D,g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w=1,h=1,d=1){
  const v=new T.Mesh(g,m);v.position.set(x,y,z);v.scale.set(w,h,d);p.add(v);return v
 }
 const box=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=false)=>
  part(p,r?round:cube,m,x,y,z,w,h,d);
 const drum=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number,h:number)=>
  part(p,barrel,m,x,y,z,r,h,r);
 const disc=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number,d:number)=>{
  const a=drum(p,m,x,y,z,r,d);a.rotation.x=pi/2;return a
 };
 const halo=(p:T.Object3D,m:T.Material,x:number,y:number,z:number,r:number,t:number)=>
  part(p,own(new T.TorusGeometry(r,t,8,96)),m,x,y,z);
 function shadow(p:T.Object3D,x:number,y:number,z:number,w:number,d:number){
  const plane=part(p,tile,shade,x,y,z,w,d);plane.rotation.x=-pi/2;plane.raycast=()=>{}
 }
 const actions=new Map<T.Object3D,Action>();
 function pick(g:T.Group,label:string,action:Action){
  g.name=label;actions.set(g,action)
 }
 // Air and distance outside the windows. Three independent views behind
 // the glazing give the skyline parallax against the near window reveals.
 function vista(side:number){
  const map=canvas(1536,660,c=>{
   const sky=c.createLinearGradient(0,0,0,660);
   (work?['#6293ac','#b9d3dc','#fff3db','#748897']:['#92b8b8','#e3e4cd','#fff0c8','#92aa8b']).forEach((tone,i)=>sky.addColorStop(i/3,tone));
   c.fillStyle=sky;c.fillRect(0,0,1536,660);
   const sun=c.createRadialGradient(982,249,6,982,249,325);
   sun.addColorStop(0,'#fffef7');sun.addColorStop(.06,'#fff8d9b5');sun.addColorStop(1,'#fffaca00');
   c.fillStyle=sun;c.fillRect(0,0,1536,660);
   if(work){
    for(let layer=0;layer<3;layer++){
     const base=340+layer*82;
     for(let x=-44;x<1536;){
      const w=21+random()*74,h=(34+random()*167)*(1+layer*.2);
      const roof=base-h+35;
      const grad=c.createLinearGradient(x,roof,x,base);
      grad.addColorStop(0,['#97b0b7','#6e858e','#52666c'][layer]);grad.addColorStop(1,'#b3bab6');
      c.fillStyle=grad;c.fillRect(x,roof,w,665-roof);
      c.fillStyle='#31414d38';c.fillRect(x,roof,w*.19,665-roof);
      c.fillStyle='#f5e8ce66';c.fillRect(x+w*.95,roof,w*.05,665-roof);
      if(random()>.5)c.fillRect(x+w*.43,roof-24,1,24);
      for(let j=roof+4;j<660;j+=5){
       c.fillStyle=j%3>1?'#e5f9fc54':'#25344836';c.fillRect(x+1,j,w-3,1.6)
      }
      for(let j=x+3;j<x+w-2;j+=6){
       c.fillStyle='#dfedf331';c.fillRect(j,roof,1,660-roof)
      }
      x+=w*(.84+random()*.59)
     }
    }
   }else{
    for(let j=0;j<6;j++){
     const tone=['#a3babc','#98aeaa','#6d928b','#527469','#34594b','#31463c'][j];
     const y=260+j*50,offset=side*121+j*36;
     const grad=c.createLinearGradient(0,y-46,0,y+98);grad.addColorStop(0,tone);grad.addColorStop(1,'#e6dfba');
     c.fillStyle=grad;c.beginPath();c.moveTo(0,660);
     for(let i=0;i<=1536;i+=2)
      c.lineTo(i,y+51*Math.sin(i*.015+offset)+12*Math.sin(i/34-offset)+8*Math.cos(i/17+side)-random()*(5+j*2));
     c.lineTo(1536,660);c.fill()
    }
   }
   const wash=c.createLinearGradient(0,0,1536,0);wash.addColorStop(0,'#fff1da72');wash.addColorStop(.67,'#fff5db1a');wash.addColorStop(1,'#fffaea72');
   c.fillStyle=wash;c.fillRect(0,0,1536,660)
  });
  const wall=group(room,0,0,0,side*pi/2);
  part(wall,tile,own(new T.MeshBasicMaterial({map})),0,2,-8.2,17.1,7.35)
 }
 // Dappled sunlight, laid stones and floor joints are baked once per room.
 const floor=canvas(1024,1024,c=>{
  c.fillStyle=work?'#706659':'#d7c3aa';c.fillRect(0,0,1024,1024);
  for(let x=0;x<1024;x+=128)for(let y=0;y<1024;y+=128){
   c.fillStyle=random()>.5?'#321e1210':'#f2dcbd0f';c.fillRect(x,y,128,128);
   c.strokeStyle='#1b140e31';c.strokeRect(x,y,128,128)
  }
  const lit=c.createLinearGradient(0,0,990,405);lit.addColorStop(0,'#ffedb881');lit.addColorStop(1,'#ffefc802');
  c.save();c.transform(1,.43,0,1,0,-80);c.fillStyle=lit;
  for(let i=0;i<8;i++)c.fillRect(0,i*138,760,121);
  c.restore();
  const v=c.createRadialGradient(512,512,300,512,512,633);
  v.addColorStop(0,'#170e0500');v.addColorStop(1,'#241607a8');
  c.fillStyle=v;c.fillRect(0,0,1024,1024)
 });
 const H=work?3.85:4.12;
 box(room,own(new T.MeshBasicMaterial({map:floor})),0,-.04,0,10.02,.08,10.02);
 box(room,work?timber:plaster,0,H+.045,0,10.02,.09,10.02);
 const panels=work?paint(0x2a3535):plaster;
 for(let i=0;i<4;i++){
  const wall=group(room,0,0,0,i*pi/2);
  if(i!==2)vista(i);
  if(i===2){
   box(wall,panels,0,H/2,-5,10,H,.15);
   for(let k=-4;k<=4;k++)box(wall,work?timber:brass,k,H/2,-4.909,.017,H,.022)
  }else{
   box(wall,night,0,.16,-5,10,.32,.16);
   box(wall,work?timber:plaster,0,H-.2,-5,10,.41,.32);
   box(wall,brass,0,.34,-4.94,10,.032,.1);
   for(let j=-4;j<=4;j++)box(wall,work?night:timber,j*1.24,H/2,-5,j%2?.04:.085,H,.14)
  }
  box(wall,work?night:timber,0,H-.23,-4.76,10,.48,.16);
  box(wall,warm,0,H-.456,-4.657,10,.023,.072);
  box(wall,work?night:timber,0,.06,-4.85,10,.12,.14)
 }
 // A slightly darkened area below the furniture keeps it grounded.
 shadow(room,0,.007,work?-.53:.58,work?8:5.4,work?9:3.3);

 const leaf=own(new T.PlaneGeometry(1,1,4,12));
 const coords=leaf.attributes.position;
 for(let i=0;i<coords.count;i++){
  const x=coords.getX(i),t=coords.getY(i)+.5;
  coords.setXYZ(i,x*(.016+.98*Math.sin(pi*t)),t,Math.pow(t,2)*.58+Math.abs(x)*.12)
 }
 leaf.computeVertexNormals();
 const greens=[0x183d29,0x2a5939,0x537441,0x79914a].map(c=>own(new T.MeshLambertMaterial({color:c,side:T.DoubleSide})));
 const pot=own(new T.CylinderGeometry(.31,.227,.57,36));
 function plant(x:number,z:number,scale=1,y=0){
  const g=group(room,x,y,z);g.scale.setScalar(scale);
  shadow(g,0,.007,0,1.37,1.05);
  part(g,pot,work?dusk:paper,0,.297,0);drum(g,brass,0,.562,0,.317,.033);
  drum(g,dusk,0,.586,0,.293,.008);
  for(let j=0;j<32;j++){
   const theta=j*2.39,a=.15+.79*j/32;
   const blade=part(g,leaf,greens[j%4],.12*Math.sin(theta),.57,.12*Math.cos(theta),.13+random()*.13,(1.85-j*.037)*(.8+random()*.24),.82);
   blade.rotation.order='YXZ';blade.rotation.set(a-.25,theta,random()*.22-.11)
  }
 }
 plant(-3.58,-3.38,.96);plant(3.68,-3.58,.74);plant(4.1,3.91,.92);plant(-4.18,3.39,.65);
 // The readable labels come only from the current view supplied by the app.
 function board(p:T.Object3D,w:number,h:number,agenda:boolean){
  const map=canvas(1536,Math.round(1536*h/w),c=>{
   const H=c.canvas.height,dark=work&&agenda;
   const bg=c.createLinearGradient(0,H,1536,0);
   bg.addColorStop(0,dark?'#141b20':'#ddd3bf');bg.addColorStop(1,dark?'#2d3d3d':'#fff8e9');
   c.fillStyle=bg;c.fillRect(0,0,1536,H);
   const ink=dark?'#fff6e7':'#1e2828',gold=dark?'#dfbd88':'#82512f';
   if(!agenda){
    c.save();c.translate(768,H*.408);
    for(let i=0;i<38;i++){
     c.rotate(tau/38);c.beginPath();c.ellipse(68,0,126,68,0,0,tau);
     c.lineWidth=6;c.strokeStyle=i%2?'#846033':'#1c3535';c.stroke()
    }
    c.restore();c.fillStyle=ink;c.font='132px Georgia,serif';c.textAlign='center';
    c.fillText('Open workspace',768,H*.838);return
   }
   const rows=data.lines.map(s=>s.trim()).filter(Boolean).slice(0,3);
   const fit=(s:string,x:number,y:number,limit:number,size:number,family:string)=>{
    let label=s.trim().slice(0,240);
    c.font=size+'px '+family;
    while(c.measureText(label).width>limit&&size>38)c.font=--size+'px '+family;
    if(c.measureText(label).width>limit){
     while(c.measureText(label+'…').width>limit)label=label.slice(0,-1);
     label+='…'
    }
    c.fillText(label,x,y,limit)
   };
   c.textBaseline='middle';c.fillStyle=gold;
   fit(data.title.toUpperCase().split('').join(' '),87,H*.134,1270,51,'Manrope, sans-serif');
   c.fillStyle=ink;fit(data.subtitle||data.title,85,H*.324,1360,98,'Georgia,serif');
   const h=(H*.48)/Math.max(3,rows.length);
   rows.forEach((s,i)=>{
    const y=H*.462+i*h;
    c.fillStyle=dark?'#f8e4bd44':'#3329182b';c.fillRect(85,y,1360,2);
    c.fillStyle=gold;c.beginPath();c.arc(109,y+h*.52,9,0,tau);c.fill();
    c.fillStyle=ink;fit(s,155,y+h*.53,1284,65,'Manrope,sans-serif')
   });
   if(!rows.length){
    c.strokeStyle=gold;c.globalAlpha=.59;c.lineWidth=2;
    for(let j=0;j<26;j++){
     const y=H*.63+j*6;c.beginPath();c.moveTo(0,y);c.bezierCurveTo(720,y-400+j*8,1010,y+285-j*5,1536,y-50);c.stroke()
    }
   }
  });
  box(p,night,0,0,-.037,w+.073,h+.073,.07,true);
  part(p,tile,own(new T.MeshBasicMaterial({map})),0,0,.002,w,h)
 }

 function microphone(x:number,y:number,z:number){
  const g=group(room,x,y,z);
  shadow(g,0,.002,0,.47,.31);
  drum(g,night,0,.018,0,.115,.032);drum(g,brass,0,.037,0,.103,.008);
  drum(g,brass,0,.12,0,.015,.16);
  drum(g,dusk,0,.281,0,.072,.149);
  part(g,globe,dusk,0,.28,0,.071,.133,.071);
  for(let i=-3;i<=3;i++)drum(g,brass,0,.284+i*.022,0,.074,.006);
  box(g,brass,0,.286,.072,.012,.162,.008);drum(g,warm,0,.06,0,.02,.014);
  pick(g,'Talk', 'talk')
 }
 const leather=paint(work?0x56423a:0x5c3923);
 function chair(x:number,z:number,a:number){
  const g=group(room,x,0,z,a);shadow(g,0,.009,0,1.46,1.4);
  drum(g,night,0,.044,0,.292,.066);
  drum(g,brass,0,.078,0,.268,.01);drum(g,night,0,.268,0,.061,.41);
  box(g,leather,0,.48,0,.674,.137,.594,true);
  const back=group(g,0,.876,-.289);back.rotation.x=-.129;
  box(back,leather,0,0,0,.708,.948,.135,true);
  box(back,work?dusk:timber,0,-.02,-.045,.729,.908,.094,true);
  for(let i=-2;i<=2;i++)box(back,leather,0,i*.14,.063,.649,.147,.045,true);
  for(const s of [-1,1]){
   box(g,brass,s*.345,.593,.148,.026,.307,.024);
   box(g,leather,s*.345,.747,-.019,.066,.061,.465,true)
  }
 }
 function light(x:number,z:number,h:number){
  const g=group(room,x,0,z);
  drum(g,night,0,(H+h)/2,0,.009,H-h);
  drum(g,brass,0,h+.096,0,.041,.214);
  part(g,globe,warm,0,h,0,.172,.18,.172)
 }
 // A wall-mounted timepiece set to this device's clock at entry. No timer
 // or extra render loop is required in a room that might be off screen.
 function clock(){
  const g=group(room,0,2.968,-4.41);g.scale.setScalar(.81);
  disc(g,timber,0,0,-.091,1.056,.176);disc(g,brass,0,0,.003,1.027,.032);
  disc(g,night,0,0,.022,.998,.032);halo(g,brass,0,0,.051,.971,.019);
  halo(g,brass,0,0,.047,.764,.006);halo(g,brass,0,0,.049,.742,.003);
  for(let j=0;j<60;j++){
   const a=j*tau/60,r=j%5?.916:.871;
   box(g,j%5?brass:paper,Math.sin(a)*r,Math.cos(a)*r,.057,j%5?.01:.036,j%5?.034:.125,.019).rotation.z=-a
  }
  const now=new Date(),minutes=now.getMinutes();
  for(const [phase,length,width,z,m] of [
   [(now.getHours()+minutes/60)/12,.556,.047,.094,brass],
   [minutes/60,.774,.023,.118,paper]
  ] as const){
   const angle=phase*tau;
   const hand=box(g,m,Math.sin(angle)*length*.424,Math.cos(angle)*length*.424,z,width,length,.017);
   hand.rotation.z=-angle
  }
  disc(g,brass,0,0,.141,.067,.046);disc(g,paper,0,0,.167,.031,.012);
  pick(g,'Clock','secondary')
 }
 function planning(){
  // The clock hangs inside a rounded walnut niche between two garden views.
  box(room,plaster,0,H/2,-4.79,3.61,H,.35);
  box(room,timber,0,1.207,-4.588,2.88,2.42,.091);
  disc(room,timber,0,2.4,-4.586,1.44,.093);
  const arch=own(new T.TorusGeometry(1.451,.016,6,70,pi));
  part(room,arch,brass,0,2.4,-4.537);
  for(const s of [-1,1]){
   box(room,brass,s*1.451,1.2,-4.536,.033,2.4,.034);
   for(let j=0;j<8;j++)box(room,timber,s*(1.838+.067*j),H/2,-4.574,.04,H,.081);
   light(2.53*s,-3.73,2.63);light(2.91*s,-3.78,3.05)
  }
  clock();
  for(let j=-29;j<=29;j++){
   const x=j*.172;box(room,timber,x,H-.037,0,.083,.074,9.65)
  }
  // Writing desk with two rounded legs, fine brass shadow line and desk pad.
  const d=group(room,0,0,.525);
  for(const x of [-1.22,1.22]){
   box(d,timber,x,.389,0,.14,.778,.92,true);
   box(d,brass,x,.027,0,.154,.051,.933,true);
   shadow(d,x,.004,0,.96,1.9)
  }
  box(d,timber,0,.779,0,3.42,.14,1.25,true);
  box(d,brass,0,.766,0,3.423,.009,1.254,true);
  box(d,paint(0x22433b),0,.853,.119,1.85,.011,.92,true);
  const screen=group(d,0,1.365,-.106);
  box(screen,dusk,0,-.452,-.079,.135,.213,.068);
  box(screen,dusk,0,-.497,-.052,.53,.024,.302,true);
  board(screen,1.45,.777,true);pick(screen,'Today','primary');
  const book=group(d,-.43,.87,.382,-.13);
  shadow(book,0,-.007,0,.65,.55);
  box(book,leather,0,0,0,.4,.018,.304,true);
  box(book,paper,0,.021,0,.391,.031,.298,true);
  box(book,leather,0,.046,0,.4,.017,.304,true);
  box(book,brass,.145,.03,0,.013,.052,.308);
  halo(book,brass,0,.056,0,.053,.003).rotation.x=pi/2;
  box(book,night,.25,.009,0,.016,.017,.258,true);
  box(book,brass,.25,.009,-.076,.017,.018,.033);
  pick(book,'Planning notebook','secondary');
  microphone(.838,.86,.914);
  plant(-1.253,.343,.327,.85);
  const lamp=group(d,1.293,.85,-.084);
  drum(lamp,dusk,0,.016,0,.154,.032);drum(lamp,brass,0,.037,0,.143,.011);
  drum(lamp,brass,0,.41,0,.014,.785);
  box(lamp,brass,-.118,.795,0,.266,.028,.028);
  const shade=own(new T.CylinderGeometry(.074,.151,.16,40));
  part(lamp,shade,dusk,-.216,.727,0);
  drum(lamp,warm,-.216,.648,0,.146,.014);
  chair(-.18,-.594,.09)
 }
 function business(){
  // A long board table, leather chairs and a suspended ribbon of light.
  box(room,night,0,H/2,-4.84,6.25,H,.33);
  for(let i=-37;i<=37;i++){
   const x=i*.096;
   box(room,timber,x,H/2,-4.609,.073,H,.145);
   if(i%6===0)box(room,brass,x+.038,H/2,-4.52,.006,H,.018)
  }
  box(room,night,0,1.999,-4.466,4.72,2.635,.102);
  box(room,brass,0,1.999,-4.402,4.61,2.531,.035);
  const agenda=group(room,0,1.999,-4.29);
  board(agenda,4.448,2.395,true);pick(agenda,'Briefing','primary');
  const desk=group(room,0,0,-.45);
  for(const z of [-1.95,1.95]){
   box(desk,dusk,0,.413,z,1.42,.816,.244,true);
   box(desk,brass,0,.062,z,1.431,.022,.258,true)
  }
  box(desk,timber,0,.799,0,2.29,.129,5.326,true);
  box(desk,brass,0,.753,0,2.296,.011,5.328,true);
  box(desk,paint(0x273833),0,.866,0,.608,.008,5.01,true);
  for(const x of [-.304,.304])box(desk,brass,x,.87,0,.008,.003,4.986);
  for(let i=0;i<4;i++)for(const s of [-1,1]){
   const z=-2.27+i*1.134;
   chair(s*1.502,z,-s*pi/2);
   box(desk,night,s*.805,.865,z+.45,.483,.008,.716,true);
   box(desk,paper,s*.789,.877,z+.423,.29,.013,.382,true);
   box(desk,brass,s*.96,.879,z+.43,.013,.013,.317);
   shadow(desk,s*.617,.876,z+.72,.256,.225);
   drum(desk,paper,s*.617,.938,z+.72,.067,.129);drum(desk,dusk,s*.617,1.003,z+.72,.058,.002)
  }
  pick(desk,'Conference table','primary');
  const laptop=group(room,.124,.88,1.62,-.05);
  shadow(laptop,0,-.009,0,1.26,.737);
  box(laptop,dusk,0,.018,0,.776,.034,.457,true);
  box(laptop,paint(0x484e50),0,.037,.14,.245,.006,.119,true);
  for(let j=0;j<5;j++)for(let i=-6;i<=6;i++)box(laptop,night,i*.047,.04,-.152+j*.042,.043,.008,.037,true);
  const screen=group(laptop,0,.26,-.24);screen.rotation.x=-.186;
  board(screen,.716,.417,false);
  pick(laptop,'Business workspace','secondary');
  microphone(-.496,.878,1.53);
  for(const x of [-1.65,1.65]){
   for(const z of [-2.64,.95])drum(room,night,x,3.497,z,.008,.706);
   box(room,brass,x,3.127,-.845,.082,.073,3.722);
   box(room,warm,x,3.085,-.845,.079,.012,3.716)
  }
  box(room,night,0,H-.008,0,5.7,.11,8.85);
  for(let i=-24;i<=24;i++)box(room,timber,i*.113,H-.071,0,.067,.083,8.8);
  for(const s of [-1,1]){
   box(room,warm,s*2.9,H-.052,0,.047,.046,8.78);
   light(s*3.93,-3.29,2.58)
  }
 }
 if(work)business();else planning();

 // Pack repeats across the entire room, but keep each interactive group
 // independently pickable. Collect before making any changes to the tree.
 room.updateMatrixWorld(true);
 function batch(parent:T.Object3D){
  const pools=new Map<string,T.Mesh[]>();
  function collect(object:T.Object3D){
   if(object!==parent&&actions.has(object))return;
   if(object instanceof T.Mesh&&!Array.isArray(object.material)&&!object.material.transparent){
    const key=object.geometry.uuid+object.material.uuid;
    let pool=pools.get(key);if(!pool){pool=[];pools.set(key,pool)}pool.push(object)
   }
   for(const child of object.children)collect(child)
  }
  collect(parent);
  const local=parent.matrixWorld.clone().invert(),matrix=new T.Matrix4();
  for(const pool of pools.values()){
   if(pool.length<3)continue;
   const instances=own(new T.InstancedMesh(pool[0].geometry,pool[0].material,pool.length));
   pool.forEach((part,i)=>{
    instances.setMatrixAt(i,matrix.multiplyMatrices(local,part.matrixWorld));part.removeFromParent()
   });
   parent.add(instances)
  }
 }
 batch(room);
 for(const [object,action] of actions){batch(object);focus(object,action)}
}
