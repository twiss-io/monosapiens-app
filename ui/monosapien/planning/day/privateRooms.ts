import * as T from 'three';

// Room coordinates in metres. Glass, murals and pools of reflected light
// are painted once when entering the room, without any render passes.
export function buildPrivateRoom(scene:T.Scene,n:number,focus:(obj:T.Object3D,action:'primary'|'secondary'|'talk')=>void,own:<A extends {dispose:()=>void}>(v:A)=>A,data:{title:string;subtitle:string;lines:string[]}):void{
 const portrait=n===1,study=n===6,studio=n===7,wealth=n===9;
 const {PI,sin,cos}=Math,H=4.45;
 const root=new T.Group();scene.add(root);root.name=data.title;
 let seed=277+n;
 const roll=()=>((seed=seed*16807%2147483647)/2147483647);
 const box=own(new T.BoxGeometry()),flat=own(new T.PlaneGeometry()),round=own(new T.CylinderGeometry(1,1,1,48)),orb=own(new T.SphereGeometry(1,32,20));
 const brass='#c89d60',ebony='#251e1a',iron='#28272a',oak='#815235',paper='#e9ddc9';
 type C=CanvasRenderingContext2D;
 function paint(w:number,h:number,fn:(c:C)=>void,noise=5){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d')!;fn(c);
  if(noise){
   const pixels=c.getImageData(0,0,w,h),v=pixels.data;
   for(let i=0;i<v.length;i+=4){
    const d=(roll()-.5)*noise;
    v[i]+=d;v[i+1]+=d;v[i+2]+=d
   }
   c.putImageData(pixels,0,0)
  }
  const map=own(new T.CanvasTexture(canvas));map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return own(new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide}))
 }
 function wash(c:C,w:number,h:number,...cols:string[]){
  const g=c.createLinearGradient(0,0,0,h);cols.forEach((color,i)=>g.addColorStop(i/(cols.length-1),color));
  c.fillStyle=g;c.fillRect(0,0,w,h)
 }
 function pool(c:C,x:number,y:number,w:number,h:number,color:string){
  c.save();c.translate(x,y);c.scale(w,h);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 }
 function disk(c:C,x:number,y:number,r:number,color:string,line=0){
  c.beginPath();c.arc(x,y,r,0,2*PI);
  if(line){c.lineWidth=line;c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
 }
 function put(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w=1,h=1,d=1,ry=0,rx=0,rz=0){
  const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.rotation.set(rx,ry,rz,'YXZ');root.add(mesh);return mesh
 }
 // Batch non-interactive joinery, books, hardware and trim.
 const fittings=own(new T.MeshStandardMaterial({roughness:.56,metalness:.15}));
 const fixtures=new Map<T.BufferGeometry,Array<[T.Matrix4,string]>>();
 function fit(g:T.BufferGeometry,col:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rx=0,rz=0){
  const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
  if(!fixtures.has(g))fixtures.set(g,[]);
  fixtures.get(g)!.push([new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d)),col])
 }
 function beam(col:string,x:number,y:number,z:number,w:number,h:number,d:number,ry=0,rx=0,rz=0){
  fit(box,col,x,y,z,w,h,d,ry,rx,rz)
 }
 function cyl(col:string,x:number,y:number,z:number,r:number,h:number,rx=0){
  fit(round,col,x,y,z,r,h,r,0,rx)
 }
 const lit=own(new T.MeshBasicMaterial({color:0xffefbe,toneMapped:false}));
 const gold=own(new T.MeshStandardMaterial({color:0xe4bb76,metalness:.4,roughness:.32}));
 function halo(x:number,y:number,z:number,r:number,width:number,material:T.Material,horizontal=false){
  return put(own(new T.TorusGeometry(r,width,8,80)),material,x,y,z,1,1,1,0,horizontal?PI/2:0)
 }
 function lamp(x:number,y:number,z:number,length:number){
  cyl(ebony,x,y+.022,z,.215,.044);
  cyl(brass,x,y+length/2,z,.024,length);
  cyl(brass,x,y+length-.14,z,.093,.09);
  const bulb=put(orb,lit,x,y+length,z,.185,.185,.185);focus(bulb,'talk');
  halo(x,y+length,z,.25,.009,gold)
 }
 function type(c:C,text:string,y:number,size:number,max:number,color:string,serif=false){
  c.font=size+(serif?'px Georgia,serif':'px Arial,sans-serif');c.fillStyle=color;c.textAlign='center';
  let value=String(text||'').trim().slice(0,130);
  while(value.length>2&&c.measureText(value).width>max)value=value.slice(0,-2).trimEnd()+'…';
  c.fillText(value,c.canvas.width/2,y,max)
 }
 const ink=studio?'#342a26':portrait?'#fff3d8':'#fbebc9';
 const brief=paint(960,540,c=>{
  if(studio)wash(c,960,540,'#fff9e8','#ddd1b8');
  else wash(c,960,540,...(study?['#243d37','#11211c']:wealth?['#263440','#0e1724']:['#533b36','#302324']));
  if(wealth)for(let i=0;i<42;i++){
   c.beginPath();c.moveTo(0,430+i*4);c.bezierCurveTo(360,240+i*9,450,710+i*3,970,220+i*6);
   c.strokeStyle='#eac78723';c.stroke()
  }
  c.strokeStyle=ink+'55';c.lineWidth=2;c.strokeRect(20,20,920,500);
  type(c,data.title.toUpperCase(),96,33,850,ink);
  type(c,data.subtitle,202,59,844,ink,true);
  c.fillStyle=studio?'#b65536':brass;c.fillRect(426,248,108,3);
  data.lines.slice(0,3).forEach((line,i)=>type(c,line,326+i*65,36,846,ink))
 });
 const ground=paint(1024,1024,c=>{
  const base=portrait?'#967968':study?'#442c20':studio?'#b9937e':'#55555a';
  c.fillStyle=base;c.fillRect(0,0,1024,1024);
  const w=study?25:128;
  for(let i=0;i<1024;i+=w)for(let j=study?-Math.floor(roll()*256):0;j<1024;j+=study?256:w){
   c.fillStyle='rgba(255,231,198,'+roll()*.13+')';c.fillRect(i,j,w-1,study?255:w-1);
   c.strokeStyle='#27161256';c.strokeRect(i,j,w,study?256:w)
  }
  if(portrait){
   for(const r of [160,163,303,309,432,435])disk(c,512,512,r,'#f8d5a1',2);
   pool(c,512,512,410,400,'#fff7d5b0')
  }else if(studio||wealth){
   c.save();c.transform(1,0,-.56,1,0,0);
   for(let j=0;j<6;j++)for(let i=0;i<7;i++){
    c.fillStyle=studio?'#fff6cf5e':'#eedcbb2e';c.fillRect(50+i*168,j*90,164,85)
   }
   c.restore()
  }
  pool(c,512,470,405,201,'#150c09ce');
  const g=c.createRadialGradient(512,512,350,512,512,630);g.addColorStop(0,'#0000');g.addColorStop(1,'#100e10a8');
  c.fillStyle=g;c.fillRect(0,0,1024,1024)
 },14);
 put(flat,ground,0,0,0,10,10,1,0,-PI/2);
 const walls=paint(1024,512,c=>{
  wash(c,1024,512,...(portrait?['#a89581','#ead9be','#d1b79e','#876d58']:study?['#181710','#35443b','#26332b','#151710']:studio?['#ad9e88','#f8f1df','#eaddc7','#ae947c']:['#23252a','#554e46','#443d39','#1a1d24']));
  for(let x=128;x<1024;x+=256){
   pool(c,x,170,141,320,'#fff1c452');
   pool(c,x,16,95,210,'#ffefbb58')
  }
  if(study||wealth){
   for(let i=1;i<20;i++){c.fillStyle='#130e0d5c';c.fillRect(i*51.2,0,1,512)}
  }
 },13);
 if(portrait){
  walls.map!.wrapS=T.RepeatWrapping;walls.map!.repeat.x=3;
  put(own(new T.CylinderGeometry(4.88,4.88,H,120,1,true)),walls,0,H/2,0);
  halo(0,.09,0,4.84,.065,gold,true);
  halo(0,H-.15,0,4.71,.11,lit,true);
  halo(0,H-.21,0,2.79,.08,gold,true);
  put(round,lit,0,H-.1,0,2.78,.1,2.78);
  const face=paint(640,896,c=>{
   wash(c,640,896,'#3e2929','#241b22','#16161c');
   pool(c,310,330,390,540,'#cb724458');
   disk(c,299,336,242,'#ca9457');
   for(let r=248;r<292;r+=8)disk(c,299,336,r,'#ecc28193',1.3);
   // Cut-paper profile over an engraved gilt disc.
   const shape=new Path2D('M32 920 Q30 779 203 696 Q254 665 226 559 C217 505 118 458 120 337 Q119 158 304 144 C447 138 510 230 489 339 L484 368 L536 456 Q542 463 494 471 L500 490 L481 503 L496 518 Q478 536 486 565 Q493 604 438 602 L395 599 Q364 655 433 686 Q621 752 647 917Z');
   c.fillStyle='#281f26';c.fill(shape);c.strokeStyle='#ffeecc';c.lineWidth=3;c.stroke(shape);
   c.clip(shape);
   for(let i=-16;i<58;i++){
    c.beginPath();c.moveTo(530+i*15,58);c.bezierCurveTo(-160+i*10,455,615+i*8,365,59+i*15,933);c.lineWidth=2.1;c.strokeStyle=i%4?'#ebc69793':'#f7daaa';c.stroke()
   }
  });
  for(let i=-2;i<=2;i++){
   const a=i*.711,r=4.47,x=-sin(a)*r,z=-cos(a)*r;
   beam('#392927',x,2.22,z,2.18,3.04,.13,a);
   beam(brass,x+.07*sin(a),2.22,z+.07*cos(a),2.13,2.99,.032,a);
   const art=put(flat,face,x+.09*sin(a),2.22,z+.09*cos(a),2.05,2.89,1,a);
   if(i%2)art.scale.x*=-1;
   focus(art,i?'secondary':'primary')
  }
  beam(ebony,0,.52,-.88,.11,1,.14);
  beam(brass,0,.045,-.88,.82,.065,.6);
  beam(brass,0,1.03,-.88,1.54,.88,.07,0,-.47);
  focus(put(flat,brief,0,1.052,-.84,1.47,.82,1,0,-.47),'primary');
  lamp(1.36,0,-1.48,1.34)
 }else{
  const view=paint(1536,640,c=>{
   wash(c,1536,640,...(study?['#212938','#6b6471','#eab37c','#494050']:studio?['#a7c3c5','#fff6de','#e6dbc0','#a8a58d']:['#354855','#b19c8e','#f9cb9f','#857c77']));
   pool(c,990,311,468,295,'#fff0c296');disk(c,990,310,44,'#fff0cd');
   for(let layer=0;layer<4;layer++){
    let x=-5;
    while(x<1536){
     const w=15+roll()*58,y=260+layer*55+roll()*148;
     c.fillStyle=['#958b84','#736e6e','#4c5256','#2b343a'][layer];c.fillRect(x,y,w,640-y);
     c.fillStyle='#ffffff22';c.fillRect(x,y,w*.2,640-y);
     for(let j=y+6;j<640;j+=9)for(let i=x+3;i<x+w-4;i+=6)if(roll()>.62){
      c.fillStyle=study?'#ffdb99bb':'#efe2cb49';c.fillRect(i,j,3,5)
     }
     x+=w-2
    }
   }
   if(studio)wash(c,1536,640,'#fffbef36','#f5f1dbce')
  });
  for(let i=0;i<4;i++){
   const a=i*PI/2,glass=wealth?i!==2:studio?i===1:i===3;
   put(flat,glass?view:walls,-4.98*sin(a),H/2,-4.98*cos(a),10,H,1,a);
   beam(glass?iron:ebony,-4.9*sin(a),.13,-4.9*cos(a),10,.26,.13,a);
   if(glass){
    for(let j=-3;j<=3;j++){
     const x=(j+.5)*1.45;
     beam(iron,x*cos(a)-4.9*sin(a),H/2,-x*sin(a)-4.9*cos(a),.059,H,.12,a)
    }
    for(const y of [1.01,3.95])beam(iron,-4.87*sin(a),y,-4.87*cos(a),10,.056,.1,a)
   }
  }
 }
 beam(portrait||studio?paper:ebony,0,H+.05,0,10,.1,10);
 if(study){
  for(const side of [-1,1]){
   const x=side*3.09;
   beam('#281911',x,2.08,-4.65,3.36,4.14,.53);
   for(let i=0;i<6;i++){
    const y=.79+i*.553;
    beam(oak,x,y,-4.31,3.35,.064,.62);
    put(box,lit,x,y-.035,-4.16,3.12,.012,.012);
    for(let j=0;j<22;j++){
     const h=.27+roll()*.195,pos=x-1.45+j*.138;
     beam(['#613324','#36372f','#9e7147','#2b2220','#60553d'][Math.floor(roll()*5)],pos,y+.03+h/2,-4.19,.13,h,.305);
     beam(brass,pos,y+.1,-4.033,.097,.011,.01)
    }
   }
   for(let i=-1;i<=1;i++)beam(oak,x+i*1.613,2.04,-4.034,.084,4.02,.13)
  }
  beam(brass,0,2.5,-4.85,2.58,1.51,.09);
  focus(put(flat,brief,0,2.5,-4.795,2.49,1.42),'primary');
  // Tobacco leather wing chair and writing desk.
  fit(orb,'#5a3224',0,1.19,-.98,.575,.723,.165);
  beam('#5a3224',0,.49,-.65,1,.16,.89);
  for(const s of [-1,1]){
   beam('#41291b',s*1.42,.384,.12,.69,.758,1.15);
   beam(brass,s*1.42,.08,.12,.7,.025,1.17);
   beam(oak,s*.51,.78,-.74,.07,.074,.7)
  }
  beam('#38251c',0,.5,.42,2.65,.62,.12);
  beam(oak,0,.83,.12,3.87,.165,1.47);
  beam(brass,0,.78,.12,3.88,.017,1.48);
  beam('#2b3833',0,.918,.23,1.53,.018,.98);
  beam(ebony,0,1.242,.07,1.15,.69,.052,0,-.16);
  focus(put(flat,brief,0,1.25,.102,1.096,.621,1,0,-.16),'primary');
  beam(iron,0,.94,.386,1.15,.03,.61);
  lamp(1.19,.923,.22,.636)
 }
 if(studio){
  for(let i=-2;i<=2;i++){
   beam('#8c6144',0,4.13,i*2,10,.22,.195);
   beam(paper,0,4.22,i*2,10,.05,.23)
  }
  const poster=paint(736,948,c=>{
   wash(c,736,948,'#f9e7ca','#ecd6b9');
   disk(c,412,325,234,'#cf5732');
   c.fillStyle='#233f40';c.fill(new Path2D('M0 770Q320 667 356 429T736 92L736 953H0Z'));
   c.fillStyle='#db9d44';c.fill(new Path2D('M0 330Q382 414 421 953L0 953Z'));
   c.fillStyle='#edd8b7';c.save();c.translate(521,731);c.rotate(-.28);
   for(let i=0;i<8;i++){
    c.beginPath();c.ellipse(0,-120,44,150,0,0,2*PI);c.fill();c.rotate(PI/4)
   }
   c.restore();disk(c,521,731,55,'#8f3423')
  },18);
  for(const s of [-1,1])beam(oak,s*.52,1.41,-1.13,.104,2.91,.125,0,0,s*.178);
  beam(oak,0,1.74,-1.17,.125,3.48,.17);
  beam(oak,0,.78,-.95,2.08,.135,.4);
  beam(paper,0,1.973,-.943,1.796,2.28,.115);
  focus(put(flat,poster,0,1.973,-.88,1.78,2.255),'primary');
  beam('#b99571',0,2.31,-4.77,7.85,2.91,.085);
  for(let i=-4;i<=4;i++)for(let j=0;j<2;j++){
   const x=i*.82,y=1.674+j*1.29;
   if(i%3===0&&j)put(flat,poster,x,y,-4.69,.73,1.1,1,0,0,i*.016);
   else beam([paper,'#9e4830','#32504c','#e2a045'][Math.floor(roll()*4)],x,y,-4.69,.743,1.078,.02,0,0,roll()*.12-.06);
   cyl(iron,x,y+.45,-4.65,.019,.026,PI/2)
  }
  beam(oak,1.99,.88,.25,1.76,.085,.89);
  for(const x of [1.32,2.64])beam(iron,x,.43,.24,.07,.86,.77);
  lamp(1.35,.928,.22,.683);
  for(let i=0;i<4;i++)cyl(['#cf5732',paper,'#db9d44','#233f40'][i],1.84+i*.257,1.04,.45,.102,.23);
  beam(oak,-1.68,.54,-.65,.09,1.08,.074);
  beam(iron,-1.68,1.31,-.65,1.248,.728,.062,.36);
  focus(put(flat,brief,-1.66,1.31,-.61,1.19,.673,1,.36),'secondary');
  focus(put(flat,brief,2.65,2.295,-4.6,2.46,1.39),'primary')
 }
 if(wealth){
  // Suspended brass ellipse, travertine table and vault with spun metal door.
  for(const x of [-1.27,1.27])cyl(iron,x,3.89,-.64,.009,1.15);
  halo(0,3.33,-.64,1.27,.053,gold,true);
  halo(0,3.284,-.64,1.27,.024,lit,true);
  fit(round,'#282a2b',0,.4,-.67,1.04,.788,.56);
  fit(round,brass,0,.753,-.67,2.14,.035,1.12);
  fit(round,'#bba88c',0,.835,-.67,2.16,.14,1.14);
  const stone=paint(768,768,c=>{
   wash(c,768,768,'#c9bca7','#e5ddd0','#b2a598');
   for(let j=0;j<41;j++){
    c.beginPath();let y=roll()*950;
    c.moveTo(0,y);
    for(let i=1;i<84;i++){y+=roll()*16-11;c.lineTo(i*10,y)}
    c.strokeStyle=j%2?'#72584239':'#fff6e458';c.lineWidth=roll()*4;c.stroke()
   }
  },22);
  put(own(new T.CircleGeometry(1,64)),stone,0,.907,-.67,2.16,1.14,1,0,-PI/2);
  beam(iron,0,1.39,-.6,1.62,.93,.059,0,-.28);
  focus(put(flat,brief,0,1.4,-.559,1.56,.878,1,0,-.28),'primary');
  lamp(1.3,.91,-.67,.599);
  const x=-2.84;
  beam('#25282d',x,1.81,-3.79,3.16,3.625,.77);
  cyl('#18191c',x,1.87,-3.26,1.407,.36,PI/2);
  cyl('#474142',x,1.87,-3.036,1.286,.168,PI/2);
  for(const r of [.394,1.11,1.25])halo(x,1.87,-2.932,r,.028,gold);
  for(let i=0;i<20;i++){
   const a=i*PI/10;
   cyl(brass,x+cos(a)*1.18,1.87+sin(a)*1.18,-2.914,.034,.055,PI/2)
  }
  cyl('#70543c',x,1.87,-2.87,.33,.18,PI/2);
  focus(put(round,gold,x,1.87,-2.712,.22,.165,.22,0,PI/2),'secondary');
  halo(x,1.87,-2.72,.52,.038,gold);
  for(let i=0;i<3;i++)beam(brass,x,1.87,-2.72,1.04,.044,.069,0,0,i*PI/3);
 }
 if(wealth||study){
  // Closed leather activity journal and ribbon bookmark.
  const z=wealth?-.11:.44,x=wealth?-1.12:-1.107;
  beam(paper,x,.98,z,.506,.106,.617,.18);
  const cover=put(box,own(new T.MeshStandardMaterial({color:wealth?'#183e3d':'#7d3620'})),x,1.044,z,.54,.029,.65,.18);
  focus(cover,'secondary');
  beam(brass,x+.129,1.063,z-.023,.014,.009,.64,.18);
  beam('#bd643d',x,1.014,z+.303,.037,.014,.178,.18)
 }
 for(const [geometry,items] of fixtures){
  const mesh=own(new T.InstancedMesh(geometry,fittings,items.length));
  items.forEach(([matrix,col],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,new T.Color(col))});
  root.add(mesh)
 }
}
