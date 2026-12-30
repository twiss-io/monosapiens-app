import * as T from 'three';

// A shared shell for every view of the collection. The lighting on the stone
// is baked once, so orbiting the room needs no reflection pass or shadow maps.
export function buildHall(scene:T.Scene,bays:number,radius:number):()=>void{
 const floor=-585,roof=700,step=Math.PI*2/bays;

 const shell=new T.Group();
 shell.name='Collection · rotunda';
 scene.add(shell);
 const pieces:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[]=[];
 function surface(geom:T.BufferGeometry,w:number,h:number,paint:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d')!);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const piece=new T.Mesh(geom,new T.MeshBasicMaterial({map,toneMapped:false}));
  shell.add(piece);pieces.push(piece);
  return piece
 }
 function fill(c:CanvasRenderingContext2D,w:number,h:number,colors:string[],across=false){
  const g=c.createLinearGradient(0,0,across?w:0,across?0:h);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  c.fillStyle=g;c.fillRect(0,0,w,h)
 }
 function light(c:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string,power:number){
  c.save();c.translate(x,y);c.scale(rx,ry);
  const g=c.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,color);g.addColorStop(.46,color+'62');g.addColorStop(1,color+'00');
  c.fillStyle=g;c.globalAlpha=power;c.fillRect(-1,-1,2,2);c.restore()
 }
 function ring(c:CanvasRenderingContext2D,r:number,width:number,ink:string){
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.lineWidth=width;c.strokeStyle=ink;c.stroke()
 }
 // Texture-space grain stays attached to the stone when the camera moves.
 let seed=177;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647);
 function grain(c:CanvasRenderingContext2D,power:number){
  const pixels=c.getImageData(0,0,c.canvas.width,c.canvas.height),v=pixels.data;
  for(let i=0;i<v.length;i+=4){
   const amount=Math.round((rand()-.5)*power);
   v[i]+=amount;v[i+1]+=amount;v[i+2]+=amount
  }
  c.putImageData(pixels,0,0)
 }
 // A single wrap, with the edge split between two halves of a spot.
 const H=roof-floor;
 const wall=surface(new T.CylinderGeometry(radius,radius,H,240,1,true),4096,512,c=>{
  const w=4096,h=512,pitch=w/bays;
  fill(c,w,h,['#8f897d','#cdc6b8','#d7d1c7','#ddd7cd','#d4cdc1','#c9c0b3','#b4a99a','#857b6e']);
  for(let i=0;i<=bays;i++){
   const x=pitch*i;
   light(c,x,160,pitch*.61,324,'#fff9e9',.65);
   light(c,x,88,pitch*.32,192,'#fffdf4',.51);
   light(c,x,436,pitch*.54,130,'#ffebcf',.34)
  }
  // Raking daylight. The curved edge and slender mullions of the roof
  // project across the cylindrical wall in one continuous sweep.
  c.save();
  c.beginPath();
  const daylight=(x:number)=>205+175*Math.cos((x-w*.47)*Math.PI*4/w);
  for(let x=0;x<=w;x+=4)c.lineTo(x,daylight(x));
  c.lineTo(w,0);c.lineTo(0,0);c.closePath();c.clip();
  fill(c,w,h,['#ffffffff','#fffef657','#fff5d639','#fff9e100']);
  c.strokeStyle='#65584925';c.lineWidth=12;
  c.beginPath();
  for(let x=0;x<=w;x+=4)c.lineTo(x,daylight(x)-31);
  for(let j=-2;j<26;j++){
   const x=j*w/24;
   c.moveTo(x,0);c.quadraticCurveTo(x+62,210,x+241,512)
  }
  c.stroke();c.lineWidth=17;c.strokeStyle='#65584912';c.stroke();
  c.restore();
  const ceilingShade=c.createLinearGradient(0,0,0,125);
  ceilingShade.addColorStop(0,'#352e24bb');ceilingShade.addColorStop(.32,'#655c4c35');ceilingShade.addColorStop(1,'#655c4c00');
  c.fillStyle=ceilingShade;c.fillRect(0,0,w,125);
  grain(c,8);
  c.fillStyle='#3e372f';c.fillRect(0,h-18*h/H,w,18*h/H);
  c.fillStyle='#cbb184';c.fillRect(0,h-18*h/H,w,1.3);
  c.fillStyle='#4e483f';c.fillRect(0,0,w,5);
  c.fillStyle='#ffedc9';c.fillRect(0,6,w,2)
 });
 wall.material.side=T.BackSide;wall.position.y=(roof+floor)/2;
 const plane=2*(radius+5);
 function disk(size:number,c:CanvasRenderingContext2D){
  c.translate(size/2,size/2);c.scale(size/plane,size/plane)
 }
 function tracery(c:CanvasRenderingContext2D,r:number,ink:string,weight=7){
  for(let i=0;i<24;i++){
   c.rotate(Math.PI/12);
   c.beginPath();c.moveTo(0,r*.22);c.lineTo(0,r);
   c.strokeStyle=ink;c.lineWidth=weight;c.stroke()
  }
  for(const f of [.22,.63,.985])ring(c,r*f,weight*1.5,ink)
 }
 const stone=surface(new T.PlaneGeometry(plane,plane),2048,2048,c=>{
  disk(2048,c);
  c.fillStyle='#81776c';c.fillRect(-plane/2,-plane/2,plane,plane);
  for(let i=0;i<300;i++){
   light(c,(rand()-.5)*plane,(rand()-.5)*plane,110+rand()*500,65+rand()*140,i%2?'#4f4033':'#dfcfb3',.09)
  }
  // Tall pools of the illuminated walls, interrupted at each exhibit.
  for(let i=0;i<bays;i++){
   c.save();c.rotate(i*step);
   light(c,0,-radius+130,660,1250,'#f6ead6',.47);
   light(c,0,-radius+330,240,860,'#fff3de',.32);
   light(c,0,-radius+26,208,528,'#44372c',.26);
   light(c,0,-radius+220,75,620,'#f9f1e2',.14);
   c.restore()
  }
  // Direct light falls obliquely. The oculus seen in reflection remains
  // centred, at the viewer's projected distance behind the floor plane.
  c.save();c.translate(605,-856);c.rotate(.38);
  light(c,0,0,1560,1410,'#fff4d9',.48);
  c.fillStyle='#fff5df32';c.beginPath();c.arc(0,0,1250,0,2*Math.PI);c.fill();
  tracery(c,1250,'#5d534029',27);c.restore();
  const reflection=radius*.69*655/(655+H);
  light(c,0,0,reflection*1.44,reflection*1.44,'#fffcf5',.74);
  ring(c,reflection,22,'#f9edd48c');tracery(c,reflection,'#64584835',5);
  c.save();c.rotate(-.31);
  for(let i=-4;i<4;i++)for(let j=-4;j<4;j++){
   const x=i*620+120,y=j*620-140;
   c.fillStyle=i%2===j%2?'#201b1708':'#fff9e109';c.fillRect(x,y,620,620);
   c.strokeStyle='#372f2450';c.lineWidth=1.2;c.strokeRect(x,y,620,620)
  }
  c.restore();
  grain(c,8);
  for(const r of [.78,.797]){
   ring(c,radius*r,5,'#473725a6');ring(c,radius*r,2.6,'#e4c898')
  }
  ring(c,radius-7,14,'#302c2450')
 });
 stone.rotation.x=-Math.PI/2;stone.position.y=floor;
 const opening=radius*.69;
 const ceiling=surface(new T.PlaneGeometry(plane,plane),1024,1024,c=>{
  disk(1024,c);
  c.fillStyle='#a19888';c.fillRect(-plane/2,-plane/2,plane,plane);
  light(c,0,0,radius*1.15,radius*1.15,'#fff8ea',1);
  c.fillStyle='#f5f6f2';c.beginPath();c.arc(0,0,opening,0,2*Math.PI);c.fill();
  light(c,305,442,1490,1380,'#fffdf4',1);
  c.rotate(Math.PI/24);tracery(c,opening,'#aaa99f',8);
  for(const n of [.74,.94])ring(c,radius*n,4,'#837869');
  ring(c,radius*.745,10,'#fff7de');
  ring(c,opening,18,'#625b50')
 });
 ceiling.rotation.x=Math.PI/2;ceiling.position.y=roof;
 const lip=surface(new T.CylinderGeometry(opening,opening+52,111,160,1,true),4,128,c=>{
  fill(c,4,128,['#999389','#faf9f4','#f1ede2','#e3dbce','#9b9284','#615441','#fff1d2'])
 });
 lip.material.side=T.DoubleSide;lip.position.y=roof-55;
 const soffit=surface(new T.RingGeometry(opening+50,opening+115,160),8,8,c=>{
  c.fillStyle='#ece6d9';c.fillRect(0,0,8,8)
 });
 soffit.rotation.x=Math.PI/2;soffit.position.y=roof-110;
 return ()=>{
  scene.remove(shell);
  for(const p of pieces){p.material.map?.dispose();p.material.dispose();p.geometry.dispose()}
  shell.clear();pieces.length=0
 }
}
