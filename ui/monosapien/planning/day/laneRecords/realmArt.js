import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const {sin,cos,PI,pow}=Math, tau=PI*2
const vec=(...a)=>new T.Vector3(...a)

// Join the static components of a maquette into one draw per finish.
export function atelier(parent){
 const parts=new Map()
 function add(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){
   if(!parts.has(m))parts.set(m,[])
   g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
   parts.get(m).push(g.index?g.toNonIndexed():g)
 }
 function box(m,w,h,d,x,y,z,rx=0,ry=0,rz=0,r=0){
   add(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z,rx,ry,rz)
 }
 function rod(m,a,b,r,s=r,n=10){
   const v=vec(...b).sub(vec(...a)),mid=vec(...a).addScaledVector(v,.5)
   const g=new T.CylinderGeometry(s,r,v.length(),n)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0,1,0),v.normalize()))
   add(g,m,...mid.toArray())
 }
 function disc(m,r,h,y,x=0,z=0,r2=r,n=80){
   add(new T.CylinderGeometry(r2,r,h,n),m,x,y,z)
 }
 function hoop(m,r,b,x,y,z,rx=0,ry=0,rz=0){
   add(new T.TorusGeometry(r,b,b>.06?24:9,112),m,x,y,z,rx,ry,rz)
 }
 function orb(m,r,x,y,z,height=r,depth=r,n=20){
   add(new T.SphereGeometry(1,n,Math.ceil(n*.7)).scale(r,height,depth),m,x,y,z)
 }
 function stroke(m,r,points,n=40,loop=false,sides=8){
   add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>vec(...p)),loop),n,r,sides,loop),m)
 }
 function finish(shade=true){
   for(const [mat,batch] of parts){
     const mesh=new T.Mesh(mergeGeometries(batch),mat)
     mesh.castShadow=mesh.receiveShadow=shade
     parent.add(mesh)
   }
   parts.clear()
 }
 return {add,box,disc,hoop,orb,stroke,rod,finish}
}

export function centerpiece(parent,name,palette){
 const {add,box,disc,hoop,orb,stroke,rod,finish}=atelier(parent)
 const {gold,silver,bronze,ink,silk,stone,accent,light,dim}=palette
 const motions=[]
 let seed=4203
 const rand=()=>(seed=seed*16807%2147483647)/2147483647
 const shape=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/(n-1),i))
 const point=(a,r,y)=>[r*sin(a),y,r*cos(a)]
 if(name==='Identity'){
   // A thumbprint translated into a continuous, hand bent wire relief.
   const y=1.81
   hoop(bronze,1.21,.041,0,y,0)
   hoop(dim,1.17,.009,0,y,0)
   for(const x of [-.45,.45])rod(gold,[x,.18,0],[x,.69,0],.027)
   for(let i=0;i<17;i++){
     const r=.08+i*.059
     const a=.31+.73*r+.06*sin(i*.56)
     const b=5.75+.3*cos(i*.4)-.26*r
     const ps=shape(47,t=>{
       const f=a+(b-a)*t
       return [r*.85*sin(f)+.082*sin(4*r*cos(f)+.3),y-r*cos(f)+.033*sin(4*f+r),.34*(1-r*r)+.069*sin(2*f+2*r)]
     })
     stroke(i%6===0?gold:silver,.019,ps,76)
     for(const p of [ps[0],ps[46]])orb(gold,.023,...p)
   }
   for(let i=-3;i<=3;i++)stroke(gold,.017,shape(20,t=>[i*.052*(.6+t)+.06*sin(t*5)-.05,.7+t*(.94-.1*Math.abs(i)),.015+.33*t]),30)
   parent.rotation.y=.19
 }else if(name==='Health'){
   const spiral=(t,j=0)=>point(t*tau*1.43+j*PI+.66,.57,.48+t*2.88)
   for(let i=0;i<2;i++){
     stroke(i?gold:accent,.064,shape(57,t=>spiral(t,i)),126,false,14)
     for(const t of [0,1])orb(i?gold:accent,.077,...spiral(t,i))
     if(!i)hoop(gold,.595,.022,0,.427,0,PI/2)
   }
   for(let i=0;i<=26;i++){
     const a=spiral(i/26),b=spiral(i/26,1),mid=[0,a[1],0]
     rod(i%3?stone:silver,a,mid,.023)
     rod(i%3?silver:stone,b,mid,.023)
     orb(gold,.048,...mid)
     orb(accent,.081,...a);orb(gold,.081,...b)
   }
   disc(ink,.66,.22,.30);disc(gold,.67,.024,.41)
   motions.push(t=>parent.rotation.y=.3*sin(t*.28))
 }else if(name==='Time'){
   const y=1.83
   hoop(gold,1.24,.035,0,y,0)
   hoop(silver,1.173,.015,0,y,0)
   hoop(bronze,1.02,.018,0,y,0)
   hoop(gold,1.185,.014,0,y,0,.18,.88,.36)
   hoop(bronze,1.178,.02,0,y,0,.09,-.76,.34)
   for(let i=0;i<60;i++){
     const a=tau*i/60,b=i%5
     box(b?silver:gold,b?.012:.047,b?.061:.17,.034,1.1*sin(a),y+1.1*cos(a),.012,0,0,-a)
   }
   for(const [x,h,r] of [[-.355,.36,.36],[.34,.24,.304],[.014,-.421,.407]]){
     const g=new T.Group();parent.add(g);g.position.set(x,y+h,-.078)
     const wheel=atelier(g)
     wheel.hoop(gold,r,.022,0,0,0);wheel.hoop(silver,r*.82,.009,0,0,0)
     for(let i=0;i<32;i++){
       const a=i*tau/32
       wheel.box(gold,.026,.055,.043,r*sin(a),r*cos(a),0,0,0,-a)
       if(i%4===0)wheel.rod(bronze,[0,0,0],[r*sin(a),r*cos(a),0],.018)
     }
     wheel.orb(gold,.064,0,0,0);wheel.finish()
     motions.push(t=>g.rotation.z=t*.047*(x<0?-1:1))
   }
   for(let i=0;i<3;i++){
     const w=[.065,.041,.014][i],l=[.66,.92,1.03][i]
     const hand=new T.Mesh(new T.BoxGeometry(w,l,.031).translate(0,l*.38,0),i===2?gold:silk)
     hand.position.set(0,y,.079+i*.047);parent.add(hand)
     const now=new Date(),hour=now.getHours()+now.getMinutes()/60
     const t0=[hour*3600,now.getMinutes()*60+now.getSeconds(),now.getSeconds()][i]
     let first
     motions.push(t=>{first??=t;hand.rotation.z=-tau*((t0+t-first)/[43200,3600,60][i])})
   }
   orb(gold,.082,0,y,.206)
   disc(gold,.34,.43,.394,0,0,.14)
   parent.rotation.y=.23
 }else if(name==='People'){
   for(let i=0;i<3;i++){
     const x=(i-1)*.52,y=1.65+Number(i===1)*.45,angle=[.49,-.77,.49][i]
     const m=[silver,gold,bronze][i]
     hoop(m,.744,.117,x,y,0,0,angle)
     hoop(i===2?gold:bronze,.744,.013,x+.112*sin(angle),y,.112*cos(angle),0,angle)
     for(let k=0;k<55;k++){
       const a=k*tau/55
       orb(m,.014,x+.862*cos(a)*cos(angle),y+.862*sin(a),-.862*cos(a)*sin(angle),.014,.014,8)
     }
     rod(m,[x,.24,0],[x,y-.8,0],.025)
   }
   disc(bronze,.77,.085,.22)
   parent.rotation.y=.22
 }else if(name==='Career'){
   const length=18
   for(let i=0;i<length;i++){
     const a=-1.78+i*.163,h=.27+i*.132
     box(stone,.73,.102,.206,...point(a,.834,h),0,a-PI/2)
     box(gold,.73,.013,.206,...point(a,.834,h-.05),0,a-PI/2)
     const foot=point(a,.838,h-.05)
     rod(bronze,foot,[foot[0],.183,foot[2]],.019)
     const rail=point(a,1.185,h)
     rod(gold,rail,[rail[0],h+.39,rail[2]],.008)
   }
   stroke(gold,.016,shape(length,(t,i)=>point(-1.78+i*.163,1.185,.66+i*.132)),72)
   const a=.991,h=.321+(length-1)*.132
   for(const r of [.564,1.104]){
     const p=point(a,r,h);rod(gold,p,[p[0],h+1,p[2]],.026)
   }
   box(gold,.58,.056,.06,...point(a,.834,h+1),0,a-PI/2)
   box(dim,.51,1,.017,...point(a+.03,.834,h+.5),0,a-PI/2)
   parent.rotation.y=-.34
   parent.scale.y=.926;parent.position.y=.014
 }else if(name==='Brand'){
   disc(ink,.55,.11,.25);disc(gold,.49,.032,.32)
   disc(bronze,.069,.96,.82);disc(gold,.134,.22,.415)
   stroke(gold,.06,[[-.748,2.27,0],[-.729,1.5,0],[-.49,1.308,0],[.49,1.308,0],[.729,1.5,0],[.748,2.27,0]],56)
   box(ink,1.096,1.55,.826,0,2.266,0,0,0,0,.34)
   for(let k=-6;k<=6;k++){
     const t=k/6
     const ring=new T.Shape(),w=.572-.103*pow(t,6),d=.44-.082*pow(t,6),r=.267
     ring.moveTo(w-r,d)
     ring.lineTo(r-w,d);ring.quadraticCurveTo(-w,d,-w,d-r)
     ring.lineTo(-w,r-d);ring.quadraticCurveTo(-w,-d,r-w,-d)
     ring.lineTo(w-r,-d);ring.quadraticCurveTo(w,-d,w,r-d)
     ring.lineTo(w,d-r);ring.quadraticCurveTo(w,d,w-r,d)
     add(new T.ExtrudeGeometry(ring,{depth:.034,bevelSize:.008,bevelThickness:.007,bevelSegments:2,curveSegments:6}),gold,0,2.26+t*.65,0,-PI/2)
   }
   box(gold,.13,1.374,.88,0,2.26,0,0,0,0,.03)
   for(const x of [-1,1]){
     rod(bronze,[x*.53,2.13,0],[x*.826,2.13,0],.135,.135,32)
     orb(gold,.094,x*.818,2.13,0)
     for(let i=1;i<=11;i++){
       const h=.71*(1-.052*i)*(.63+.38*cos(2.13*i))
       rod(gold,[x*(.83+.075*i),2.2-h,-.48],[x*(.83+.075*i),2.2+h,-.48],.012)
     }
   }
   parent.rotation.y=-.24
 }else if(name==='Business'){
   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
     if(i*i+j*j>5)continue
     const r=Math.hypot(i,j)
     const x=i*.419,z=j*.419,h=.39+(.64+.5*rand())*(2.75-.897*r-.27*j)
     const m=rand()>.33?accent:ink
     box(m,.34,h,.34,x,.19+h/2,z)
     box(gold,.35,.027,.35,x,.19+h,z)
     box(bronze,.227,.09,.227,x,.235+h,z)
     for(const side of [-1,1])for(const q of [-1,1]){
       box(gold,.015,h,.015,x+.169*q,.19+h/2,z+.169*side)
     }
     for(let f=.09;f<h-.02;f+=.109)box(rand()>.82?dim:silver,.346,.009,.346,x,.19+f,z)
     if(r<.1)rod(gold,[x,h+.25,z],[x,h+.58,z],.022,.004)
   }
   parent.rotation.y=.61
 }else if(name==='Finance'){
   // A manually geared bank vault with radial locking lugs.
   const y=1.853
   const wheel=(m,r,z,d)=>rod(m,[0,y,z-d*.5],[0,y,z+d*.5],r,r,96)
   wheel(ink,1.205,0,.35);wheel(bronze,1.18,.197,.066)
   wheel(ink,1.032,.247,.06);wheel(accent,.883,.282,.022)
   for(const r of [.24,.829,.92,1.014,1.152])hoop(gold,r,.016,0,y,.289)
   for(let i=0;i<36;i++){
     const a=i*tau/36
     orb(gold,.031,1.084*sin(a),y+1.084*cos(a),.236)
     if(i%6)continue
     box(silver,.135,.41,.1,.71*sin(a),y+.71*cos(a),.351,0,0,-a)
     rod(gold,[0,y,.56],[.62*sin(a),y+.62*cos(a),.56],.028,.038)
     orb(silver,.055,.61*sin(a),y+.61*cos(a),.56)
   }
   wheel(bronze,.16,.437,.33);wheel(gold,.137,.619,.032)
   hoop(gold,.61,.042,0,y,.56)
   for(const x of [-.51,.51])box(ink,.163,.73,.258,x,.499,0)
   parent.rotation.y=-.21
 }else if(name==='Lifestyle'){
   // Sculpted yacht. Each sail is cut and billowed in three dimensions.
   const hull=new T.LatheGeometry([[0,.44],[.5,.49],[.85,.633],[1,.812],[.958,.833],[0,.833]].map(v=>new T.Vector2(...v)),96)
   add(hull.scale(1.34,1,.365),accent)
   stroke(gold,.018,shape(81,t=>[1.333*cos(t*tau),.812,.368*sin(t*tau)]),90)
   rod(gold,[.06,.832,0],[.06,3.284,0],.033,.013)
   rod(gold,[-1.16,.913,0],[.55,.913,0],.018)
   rod(bronze,[-1.28,.812,0],[.06,3.284,0],.006)
   rod(bronze,[1.286,.812,0],[.06,3.284,0],.006)
   for(const side of [-1,1]){
     const sail=(u,v)=>[.06+side*(.046+u*(1-v)*1.158),.982+v*(side<0?2.136:1.807)+.063*u,.335*sin(u*PI)*(1-v)]
     const g=new T.PlaneGeometry(1,1,22,18)
     for(let i=0;i<g.attributes.position.count;i++)g.attributes.position.setXYZ(i,...sail(g.attributes.uv.getX(i),g.attributes.uv.getY(i)))
     g.computeVertexNormals();add(g,side<0?silk:stone)
     for(let i=0;i<6;i++)stroke(bronze,.005,shape(19,t=>sail(t,i/6)),24)
     for(let i=0;i<2;i++)stroke(gold,.012,shape(17,t=>sail(i,t)),22)
   }
   for(const x of [-.46,.46])disc(gold,.033,.37,.359,x)
   motions.push(t=>parent.rotation.y=.37+.055*sin(.39*t))
 }else if(name==='Legacy'){
   // Cast bronze banyan with forks tapering into individual metal leaves.
   const leaves=[gold,accent,bronze]
   function branch(p,dir,n,r){
     const q=vec(...p).add(dir).toArray()
     rod(bronze,p,q,r,.69*r,9)
     if(n){
       for(const s of [-1,1]){
         const a=rand()*tau
         const d=dir.clone().multiplyScalar(.76).add(vec(.23*cos(a)*s,.14*(rand()-.6),.18*sin(a)))
         d.x-=.13*q[0];d.z-=.12*q[2];d.y+=.078
         branch(q,d.normalize().multiplyScalar(.285+.108*rand()),n-1,r*.68)
       }
     }else{
       for(let i=0;i<7;i++){
         const petal=new T.SphereGeometry(1,6,4).scale(.101,.027,.046)
         add(petal,leaves[Math.floor(3*rand())],q[0]+.21*(rand()-.5),q[1]+.19*(rand()-.5),q[2]+.19*(rand()-.5),rand()*2,rand()*tau,rand()-.5)
       }
     }
   }
   for(let i=0;i<11;i++){
     const p=point(i*.57,.216,.38)
     rod(bronze,[.025,.76,0],p,.105,.083)
     rod(bronze,p,point(i*.57,.43+.33*rand(),.187),.088,.007)
   }
   rod(bronze,[0,.284,0],[.06,1.115,0],.209,.137)
   for(let i=0;i<7;i++)branch([.06,1.055,0],vec(...point(i*.86,.37,.398+.33*rand())),4,.087)
 }
 finish()
 return t=>motions.forEach(fn=>fn(t))
}
