import * as T from 'three';

type Point=[number,number,number];
const brass=0xc59350, gilt=0xffdf98, bronze=0x8c522e,
 teal=0x215453, pine=0x18433a, steel=0x879aab;
const tau=2*Math.PI;
const v=(p:Point)=>new T.Vector3(...p);

// Batch the leaves, trunk and planter by finish for fast picking and rendering.
export function addBonsai(parent:T.Group):()=>void{
 const object=new T.Group();
 object.name='Sanctuary · bonsai';
 const metal={p:[] as number[],norm:[] as number[],c:[] as number[],i:[] as number[]};
 const matte:typeof metal={p:[],norm:[],c:[],i:[]};
 const cube=new T.BoxGeometry(),orb=new T.SphereGeometry(1,20,12);
 const bead=new T.SphereGeometry(1,10,6);
 const cache=new Map<number,T.CylinderGeometry>();
 const axis=new T.Vector3(0,1,0);
 const polished=[gilt,brass,bronze,steel];
 const pt=new T.Vector3(),normal=new T.Vector3(),tint=new T.Color();
 function cast(g:T.BufferGeometry,color:number,at:Point=[0,0,0],scale:Point=[1,1,1],rotation:Point|T.Quaternion=[0,0,0]){
  const b=polished.includes(color)?metal:matte;
  const start=b.p.length/3;
  const rot=rotation instanceof T.Quaternion?rotation:new T.Quaternion().setFromEuler(new T.Euler(...rotation));
  const m=new T.Matrix4().compose(v(at),rot,v(scale));
  const nm=new T.Matrix3().getNormalMatrix(m);
  const {position:p,normal:no}=g.attributes;
  tint.setHex(color);
  for(let j=0;j<p.count;j++){
   pt.fromBufferAttribute(p,j).applyMatrix4(m);
   normal.fromBufferAttribute(no,j).applyNormalMatrix(nm);
   b.p.push(pt.x,pt.y,pt.z);b.norm.push(normal.x,normal.y,normal.z);
   b.c.push(tint.r,tint.g,tint.b)
  }
  const index=g.index;
  for(let j=0;j<(index?.count??p.count);j++)b.i.push(start+(index?index.getX(j):j))
 }
 const box=(p:Point,size:Point,c:number,rz=0)=>cast(cube,c,p,size,[0,0,rz]);
 const ball=(p:Point,r:number,c:number,ry=r,rz=r)=>cast(r<=17?bead:orb,c,p,[r,ry,rz]);
 function rod(a:Point,b:Point,r:number,c:number,r2=r,segments=16){
  const dir=v(b).sub(v(a)),h=dir.length();
  if(h<.001)return;
  let g=cache.get(segments);
  if(!g){g=new T.CylinderGeometry(1,1,1,segments);cache.set(segments,g)}
  cast(r===r2?g:new T.CylinderGeometry(r2/r,1,1,segments),c,
   [(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[r,h,r],new T.Quaternion().setFromUnitVectors(axis,dir.normalize()))
 }
 function disk(y:number,r:number,h:number,c:number,x=0,z=0,top=r){
  rod([x,y,z],[x,y+h,z],r,c,top,48)
 }
 function bonsai(){
  let seed=19;
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
  for(const x of [-85,85])box([x,6,0],[48,12,80],bronze);
  disk(12,111,52,teal,0,0,149);disk(62,156,6,brass);disk(68,156,9,pine);disk(77,148,3,gilt);
  ball([0,79,0],137,0x40562f,18,124);
  // Sweep one tapered surface down each branch. Parallel-transport frames
  // keep the grain continuous through the bends and remove all joint seams.
  const barkColor=new T.Color(0x584331);
  function limb(points:Point[],thickness:number,tip=.4){
   const main=thickness>20,twig=thickness<4;
   const steps=main?58:twig?5:14,sides=main?27:twig?4:10;
   const curve=new T.CatmullRomCurve3(points.map(v));
   curve.arcLengthDivisions=steps*2;
   const path=curve.getSpacedPoints(steps),f=curve.computeFrenetFrames(steps,false);
   const base=matte.p.length/3,radial=new T.Vector3();
   const phase=rnd()*tau;
   for(let i=0;i<=steps;i++){
    const t=i/steps;
    const r=tip+(thickness-tip)*Math.pow(1-t,main?1.15:.86)*(1+(main ? .29 : .13)*Math.exp(-t*18));
    for(let j=0;j<sides;j++){
     const a=tau*j/sides,grain=a*5+t*5+phase;
     const ridge=Math.sin(grain)+.63*Math.cos(grain*2-.8*t)+.45*Math.sin(3*a-t*14);
     const radius=r*(1+ridge*.053);
     radial.copy(f.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(f.binormals[i],Math.sin(a));
     pt.copy(path[i]).addScaledVector(radial,radius);
     normal.copy(radial).addScaledVector(f.tangents[i],main ? .083 : .125)
       .addScaledVector(f.binormals[i],-.15*Math.cos(grain)).normalize();
     const tone=.81+.21*ridge+.16*rnd()+.147*Math.sin(11*a+t*6);
     matte.p.push(pt.x,pt.y,pt.z);matte.norm.push(normal.x,normal.y,normal.z);
     matte.c.push(barkColor.r*tone,barkColor.g*tone,barkColor.b*tone);
     if(i<steps){
      const k=base+i*sides+j,h=base+i*sides+(j+1)%sides;
      matte.i.push(k,h,k+sides,h,h+sides,k+sides)
     }
    }
   }
  }
  for(let j=0;j<8;j++){
   const x=109*Math.sin(j*tau/8),z=98*Math.cos(j*tau/8);
   limb([[-20,133+rnd()*17,0],[x*.27-18,104,z*.28],[x*.76,88,z*.68],[x,85,z]],11+rnd()*6)
  }
  limb([[-29,82,0],[-16,133,2],[23,171,-6],[34,203,-9],[7,231,-3],[-30,254,4],[-36,289,10],[-9,324,0],[13,357,-5],[8,397,3]],27,2);
  limb([[19,170,-5],[72,194,-3],[116,192,17],[155,204,26],[177,229,20]],12);
  limb([[32,199,-9],[-35,184,22],[-93,201,27],[-130,209,22],[-159,237,12]],11);
  limb([[-26,251,4],[29,265,3],[75,263,-17],[109,275,-22],[132,309,-10]],9);
  limb([[-35,276,5],[-69,295,-12],[-111,299,-28],[-131,326,-33]],9);
  limb([[-33,290,9],[-20,312,35],[-48,350,65]],6);
  limb([[-37,184,22],[-66,193,40],[-84,218,47]],6);
  limb([[72,194,-3],[94,217,-15],[121,232,-23]],5);
  limb([[-5,330,-2],[24,343,-28],[71,338,-40],[94,363,-35]],6);
  limb([[-39,251,6],[-65,237,-32],[-107,252,-56]],5);

  limb([[81,265,-18],[103,281,-26],[95,298,-13]],4);
  limb([[112,192,16],[134,209,13],[158,227,16]],4);
  limb([[-99,204,26],[-125,212,11],[-151,224,11]],4);
  limb([[-18,147,0],[4,130,28],[22,100,61],[56,86,83]],10);
  limb([[-17,158,-4],[-41,136,18],[-72,103,31],[-96,85,36]],11);

  // Small sprays of cupped leaves rather than solid blocks. Vertex tinting
  // gives the branch interiors a cool shade and the upper tips warm daylight.
  const darkLeaf=new T.Color(0x16372b),green=new T.Color(0x547832);
  const sunlit=new T.Color(0xa3b746),tips=new T.Color(0xb4bb58);
  function leaf(x:number,y:number,z:number,a:number,pitch:number,size:number,sun:number){
   const j=matte.p.length/3;
   const ca=Math.cos(a),sa=Math.sin(a),s=Math.sin(pitch),c=Math.cos(pitch);
   const w=size*(.198+.175*rnd()),gain=.75+.36*rnd();
   if(sun<.56)tint.copy(darkLeaf).lerp(green,sun/.56);
   else tint.copy(green).lerp(sunlit,(sun-.56)/.44);
   tint.multiplyScalar(gain);
   const add=(along:number,side:number,fold:number,value:number)=>{
    matte.p.push(x+along*ca*c-side*sa,y+along*s+fold,z+along*sa*c+side*ca);
    normal.set(-ca*s-side/w*.31*sa,c,-sa*s+side/w*.31*ca).normalize();
    matte.norm.push(normal.x,normal.y,normal.z);
    matte.c.push(tint.r*value,tint.g*value,tint.b*value)
   };
   add(0,0,0,.52);add(.4*size,w,0,.84);add(.49*size,0,w*.38,1.1);
   tint.lerp(tips,sun*.18);add(.47*size,-w,0,.9);add(size,0,-w*.18,1.22);
   matte.i.push(j,j+1,j+2,j+1,j+4,j+2,j+2,j+4,j+3,j+2,j+3,j)
  }
  function crown(x:number,y:number,z:number,w:number){
   const sprays=Math.round(w*.59);
   for(let j=0;j<sprays;j++){
    const a=j*2.39996,s=Math.sqrt((j+.25)/sprays);
    const cx=x+Math.cos(a)*w*s,cy=y+w*(.37-.41*s*s)+rnd()*17-7,cz=z+Math.sin(a)*w*s*.77;
    if(j%4===0)limb([[x,y-7,z],[x+(cx-x)*.67,y-6+(cy-y)*.39,z+(cz-z)*.63],[cx,cy+3,cz]],2.4,.39);
    for(let k=0;k<19;k++){
     const t=k*2.4+a,r=4+rnd()*14,h=13*rnd()-4;
     const light=Math.max(.04,Math.min(1,.26+(cy-y+h)*.017+(rnd()-.5)*.44));
     leaf(cx+Math.cos(t)*r,cy+h,cz+Math.sin(t)*r,t+.38*rnd(),rnd()*1.4-.6,9+rnd()*12,light)
    }
   }
  }
  crown(-151,225,13,64);crown(-77,209,42,42);crown(152,219,18,64);crown(116,225,-24,41);
  crown(93,292,-15,75);crown(-109,305,-24,62);crown(-40,335,47,47);
  crown(-105,252,-56,37);crown(93,358,-35,45);crown(8,384,0,77)
 }
 bonsai();
 const parts=[metal,matte].filter(b=>b.i.length).map(b=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(b.norm,3));
  g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));
  g.setIndex(b.i);
  const m=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,
   specular:b===metal?0xffe4bd:0x4c4943,shininess:b===metal?36:28});
  const part=new T.Mesh(g,m);
  object.add(part);
  return part
 });
 const bounds=new T.Box3().setFromObject(object),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 const k=Math.min(478/size.x,458/size.y);
 object.scale.set(k,k,Math.min(k,248/size.z));
 object.position.set(-center.x*k,-bounds.min.y*k,-center.z*object.scale.z);
 parent.add(object);
 return ()=>{
  object.removeFromParent();
  for(const p of parts){p.geometry.dispose();p.material.dispose()}
  object.clear()
 }
}
