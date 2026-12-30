import * as T from 'three'
import {surface} from './surfaces.js'

function panel(scene,w,h,pixelWidth,alpha=false){
 const canvas=document.createElement('canvas')
 canvas.width=pixelWidth
 canvas.height=Math.round(pixelWidth*h/w)
 const texture=new T.CanvasTexture(canvas)
 texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4
 const mat=new T.MeshBasicMaterial({map:texture,transparent:alpha,depthWrite:!alpha})
 const plane=new T.Mesh(new T.PlaneGeometry(w,h),mat)
 scene.add(plane)
 return {plane,ctx:canvas.getContext('2d'),texture}
}

function line(ctx,value,x,y,limit){
 const a=Array.from(value)
 const count=a.length
 while(a.length&&ctx.measureText(a.join('')).width>limit)a.pop()
 if(a.length<count)a.splice(-2,2,'…')
 ctx.fillText(a.join(''),x,y)
}
function caption(row){
 const text=String(row.title||row.fields?.company||'').trim()
 const city=String(row.fields?.location||'').trim()
 if(city){
   const suffix=' in '+city
   if(text.toLowerCase().endsWith(suffix.toLowerCase()))return text.slice(0,-suffix.length)
 }
 return text
}
function galleryPrint(ctx,i,row){
 const {width:w,height:h}=ctx.canvas
 const f=row?.fields||{}
 const bg=ctx.createLinearGradient(0,0,w,h)
 bg.addColorStop(0,'#e7d2b7');bg.addColorStop(.6,'#bda588');bg.addColorStop(1,'#736056')
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h)
 ctx.save()
 ctx.translate(w*.05,h*.063)
 ctx.scale(w*.90/800,h*.85/500)
 ctx.beginPath();ctx.rect(0,0,800,500);ctx.clip()
 const grad=ctx.createLinearGradient(0,0,0,500)
 grad.addColorStop(0,'#897f72');grad.addColorStop(.5,'#f3dec1');grad.addColorStop(1,'#4a3c31')
 ctx.fillStyle=grad;ctx.fillRect(0,0,800,500)
 let seed=(i+2)*21
 const random=()=>(seed=seed*16807%2147483647)/2147483647
 // A series of architectural studies until a personal photograph is added.
 for(let k=0;k<3;k++)for(let x=-6;x<800;){
   const width=12+random()*54
   const height=26+random()*(70+k*14)+55*Math.sin(x*.021+i*4)
   const y=365+30*k-height
   ctx.fillStyle=['#a5958466','#665a4c75','#312e2980'][k]
   ctx.fillRect(x,y,width,height)
   ctx.fillStyle='#fff3d743'
   for(let u=2;u<width;u+=5)for(let v=3;v<height;v+=6)if(random()>.52)ctx.fillRect(x+u,y+v,2,2)
   x+=width+1
 }
 ctx.fillStyle='#26221f'
 if(i===0){
   // A pavilion echoed by the scale model in the display case.
   ctx.fillRect(108,161,584,15)
   ctx.fillRect(135,145,384,18)
   for(let j=0;j<7;j++)ctx.fillRect(132+j*86,180,6,199)
   ctx.fillRect(88,350,618,29)
   ctx.fillRect(58,373,682,12)
 }else if(i===1){
   // A boardroom with a view across the city.
   for(let j=0;j<7;j++)ctx.fillRect(j*131,49,9,410)
   ctx.fillRect(0,0,800,54)
   for(let j=0;j<3;j++){
     ctx.fillRect(210+j*190,40,3,123)
     ctx.fillRect(174+j*190,163,76,9)
   }
   ctx.beginPath();ctx.ellipse(400,351,314,46,0,0,2*Math.PI);ctx.fill()
   for(let j=0;j<5;j++){
     ctx.beginPath();ctx.roundRect(131+j*115,249,74,85,16);ctx.fill()
   }
 }else if(i===2){
   // A series of arches receding towards a tower.
   for(let j=0;j<4;j++){
     ctx.lineWidth=58-j*11
     ctx.beginPath();ctx.arc(186+j* -16,406,479-59*j,Math.PI,0);ctx.strokeStyle='#463426e8';ctx.stroke()
   }
   ctx.fillRect(132,61,104,337);ctx.fillRect(148,23,71,56)
 }else{
   ctx.fillRect(0,355,800,28)
   ctx.lineWidth=14;ctx.strokeStyle='#2d2824'
   for(const x of [96,697])ctx.fillRect(x,135,18,246)
   ctx.beginPath();ctx.moveTo(0,187);ctx.lineTo(105,136);ctx.quadraticCurveTo(411,438,706,136);ctx.lineTo(800,180);ctx.stroke()
   for(let j=0;j<19;j++)ctx.fillRect(106+j*33,136+598*j/18*(1-j/18),3,227-598*j/18*(1-j/18))
 }
 ctx.fillStyle='#231c18cc';ctx.fillRect(0,377,800,123)
 if(row){
   ctx.fillStyle='#fff2d2';ctx.font='300 49px Fraunces,Georgia,serif'
   line(ctx,caption(row),36,434,715)
   ctx.font='25px Inter,sans-serif'
   line(ctx,[f.year,f.location].filter(Boolean).join('   ·   '),38,477,716)
 }
 ctx.restore()
}

export function careerExhibit(scene,i,x,y,{box,add,targets,metal,trim,dark,glow,satin,glass,walnut}){
 const w=[2.19,2.68,2.62,1.94][i],h=w*.626,cy=y+[2.18,1.62,1.64,1.64][i]
 const print=panel(scene,w,h,896)
 print.plane.position.set(x,cy,-1.212)
 box(metal,x,cy,-1.296,w+.115,h+.114,.101)
 box(dark,x,cy,-1.23,w+.046,h+.045,.012)
 box(metal,x,cy+h/2+.155,-1.161,w*.59,.038,.11)
 box(glow,x,cy+h/2+.13,-1.155,w*.574,.012,.11)
 const wash=surface(`
   float d=1.-UV.y;
   float g=gauss((UV.x-.5)*3.87/(.7+d*.79));
   float v=fall((d-.068)*3.)*g;
   gl_FragColor=vec4(vec3(1.,.65,.32),.36*v+.22*gauss(d*19.)*g);
 `,{},{blending:T.AdditiveBlending,transparent:true,depthWrite:false})
 const light=new T.Mesh(new T.PlaneGeometry(w*1.3,h*1.53),wash)
 light.position.set(x,cy-h*.103,-1.086);scene.add(light)
 if(i===0){
   box(walnut,x,y+.358,-.88,2.38,.716,.94)
   box(metal,x,y+.739,-.88,2.42,.046,.96)
   box(trim,x,y+.77,-.45,2.24,.018,.017)
   box(glass,x,y+1.03,-.88,2.34,.56,.91)
   box(metal,x,y+.805,-.83,1.97,.062,.69)
   for(let k=0;k<10;k++){
     box(metal,x-.725+k*.16,y+.983,-.56,.018,.329,.021)
     box(metal,x-.725+k*.16,y+.983,-1.09,.018,.329,.021)
   }
   box(walnut,x,y+.988,-.884,1.49,.3,.014)
   for(let k=0;k<9;k++)box(k%3?trim:metal,x-.638+k*.16,y+.964,-.86,.123,.202,.015)
   for(let j=0;j<4;j++)box(metal,x+.42,y+.842+j*.015,-.467-j*.024,.29,.015,.095)
   box(glass,x,y+.98,-.562,1.47,.283,.014)
   box(trim,x,y+1.13,-.825,1.51,.014,.55)
   box(metal,x,y+1.16,-.825,1.62,.033,.621)
   box(walnut,x-.42,y+1.20,-.825,.36,.063,.435)
 }
 if(i===2){
   const u=x-1.91
   box(walnut,u,y+.433,-.91,.86,.866,.71)
   box(satin,u,y+.85,-.91,.92,.086,.76)
   box(glass,u,y+1.625,-.91,.89,1.462,.74)
   box(glow,u,y+2.352,-.91,.773,.03,.65)
   for(let j=0;j<5;j++){
     const theta=j*Math.PI*2/5,points=[]
     for(let s=0;s<=16;s++){
       const t=s/16,r=Math.sin(t*Math.PI)*.177
       points.push(new T.Vector3(r*Math.cos(theta+t*2),t*1.075,r*Math.sin(theta+t*2)))
     }
     add(satin,new T.TubeGeometry(new T.CatmullRomCurve3(points),21,.027,7,false),u,y+1.02,-.91)
   }
   add(satin,new T.CylinderGeometry(.105,.213,.129,24),u,y+.96,-.91)
 }
 const area=new T.Mesh(new T.PlaneGeometry(i===2?4.1:w+.18,3.06),new T.MeshBasicMaterial({visible:false}))
 area.position.set(i===2?x-.62:x,y+1.55,-.316)
 scene.add(area);targets.push(area)
 const label=panel(scene,7.13,4.01,996,true)
 const pinX=[-13.51,-6.31,2.71,10.15][i]
 label.plane.position.set(pinX,y+4.88,.29)
 label.plane.renderOrder=15
 // An exhibit's title floats only in section mode. On the floor its name
 // is already printed on the intimate, human-scale wall piece.
 label.plane.onBeforeRender=(_renderer,_scene,camera)=>{
   label.plane.material.opacity=T.MathUtils.smoothstep(camera.position.z,6,15)
 }
 label.plane.raycast=function(raycaster,hits){
   if(!this.visible||raycaster.ray.origin.z<=6)return
   const matches=[]
   T.Mesh.prototype.raycast.call(this,raycaster,matches)
   for(const hit of matches)if(hit.uv.y>.48||Math.abs(hit.uv.x-.5)<.06)hits.push(hit)
 }
 targets.push(label.plane)
 let revision=0,filled=false
 function paint(row,selected){
   const stamp=++revision
   area.userData=label.plane.userData=row?{action:'archive',index:i}:{action:'add'}
   print.plane.material.color.setScalar(selected?1.39:1.02)
   galleryPrint(print.ctx,i,row)
   print.texture.needsUpdate=true
   label.plane.visible=filled=!!row
   if(!row)return
   if(row.photo){
     const img=new Image()
     img.onload=()=>{
       if(stamp!==revision)return
       const ctx=print.ctx,w=ctx.canvas.width,h=ctx.canvas.height
       const ratio=Math.max(w*.92/img.width,h*.86/img.height)
       ctx.save();ctx.beginPath();ctx.rect(w*.04,h*.07,w*.92,h*.86);ctx.clip()
       ctx.drawImage(img,(w-img.width*ratio)/2,(h-img.height*ratio)/2,img.width*ratio,img.height*ratio)
       ctx.restore();print.texture.needsUpdate=true;scene.userData.invalidate?.()
     }
     img.src=row.photo
   }
   const c=label.ctx,f=row.fields||{},tint=row.tint||'#efc389'
   c.clearRect(0,0,c.canvas.width,c.canvas.height)
   const haze=c.createRadialGradient(498,480,166,498,480,493)
   haze.addColorStop(0,'rgba(13,9,7,.81)');haze.addColorStop(.63,'rgba(13,9,7,.55)');haze.addColorStop(1,'rgba(12,8,7,0)')
   c.save();c.scale(1,.39);c.fillStyle=haze;c.fillRect(0,0,996,1000);c.restore()
   c.save();c.fillStyle='#fff8ea';c.textAlign='center'
   c.shadowColor='#000000';c.shadowBlur=12;c.shadowOffsetY=3
   c.font='300 69px Fraunces,Georgia,serif'
   line(c,caption(row),498,175,821)
   c.font='51px Inter,sans-serif';c.fillStyle='#fff2da'
   line(c,[f.year,f.location||f.company].filter(Boolean).join('  ·  '),498,252,750)
   c.restore()
   c.fillStyle=tint;c.fillRect(495,277,5,247)
   c.save();c.shadowColor='#000';c.shadowBlur=9
   c.beginPath();c.arc(498,524,selected?22:16,0,Math.PI*2);c.fill()
   c.restore()
   label.texture.needsUpdate=true
 }
 return {paint,captions:show=>{label.plane.visible=show&&filled},position:print.plane.position,dispose(){revision++}}
}
