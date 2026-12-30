import * as T from 'three'

// The reverse view gives us the faint mirror image. A separate copy of the
// forward lighting pass supplies local colour and direction for the bevel.
// Sample on arrival and after a turn or walk, never on every frame of idle drift.
export function roomReflection(renderer,camera){
 if(typeof renderer.readRenderTargetPixelsAsync!=='function')return ()=>{}
 const width=192,height=108
 const preferences=matchMedia('(prefers-reduced-transparency:reduce),(prefers-contrast:more)')
 const reverse=new T.PerspectiveCamera(97,width/height,.05,camera.far)
 const target=new T.WebGLRenderTarget(width,height,{depthBuffer:true})
 const lightMap=new T.WebGLRenderTarget(48,27,{depthBuffer:false})
 const origin=new T.Vector3(),facing=new T.Quaternion()
 let last='',generation=0
 const layer=document.documentElement.style
 // Sample six areas of the scene in linear light. Practical lights contribute
 // more than unlit walls. The thin silver coating keeps its cool white core.
 const zones=['west','centre','east','sw','south','se']
 function lighting(data){
   zones.forEach((zone,i)=>{
     const start=i<3?13:0,end=i<3?27:13,left=i%3*16
     let r=0,g=0,b=0,energy=0,moment=0
     for(let y=start;y<end;y++)for(let x=left;x<left+16;x++){
       const n=(y*48+x)*4
       const light=(.213*data[n]+.715*data[n+1]+.072*data[n+2])/255
       const w=light*(light+.15)
       r+=data[n]*w;g+=data[n+1]*w;b+=data[n+2]*w
       energy+=w;moment+=w*((x-left+.5)/16-.5)
     }
     const peak=Math.max(1,r,g,b)
     const colour=[r,g,b].map((v,j)=>Math.round([173,207,255][j]*.64+92*Math.sqrt(v/peak)))
     const shift=Math.round(40*moment/Math.max(.01,energy))
     layer.setProperty('--'+zone+'-light',colour.join(' '))
     layer.setProperty('--'+zone+'-offset',shift+'px')
     layer.setProperty('--'+zone+'-shine',String(Math.min(.98,.63+.065*Math.sqrt(energy))))
   })
 }
 function publish(pixels,light){
   const canvas=document.createElement('canvas')
   canvas.width=width;canvas.height=height
   const ctx=canvas.getContext('2d')
   if(!ctx)return
   const map=ctx.createImageData(width,height)
   for(let i=0;i<pixels.length;i+=4){
     // Looking over the other shoulder reverses x, WebGL storage reverses y.
     const j=pixels.length-i-4
     const r=pixels[j]/255,g=pixels[j+1]/255,b=pixels[j+2]/255
     const light=.2126*r+.7152*g+.0722*b
     // Leave the unlit walls clear. Only the bright parts of the room
     // register strongly on the polished surface.
     map.data[i]=116+139*Math.sqrt(r)
     map.data[i+1]=132+123*Math.sqrt(g)
     map.data[i+2]=154+101*Math.sqrt(b)
     map.data[i+3]=Math.round(51*1.36*light/(light+.36))
   }
   ctx.putImageData(map,0,0)
   const soft=document.createElement('canvas')
   soft.width=width;soft.height=height
   const blur=soft.getContext('2d')
   if(!blur)return
   blur.filter='blur(1.35px)'
   blur.drawImage(canvas,-3,-3,width+6,height+6)
   lighting(light)
   layer.setProperty('--reflected-room','url("'+soft.toDataURL()+'")')
 }
 return function reflect(key,room,moving,post,screen){
   if(preferences.matches)key=''
   if(last&&last!==key){
     last='';generation++;layer.removeProperty('--reflected-room')
     for(const zone of zones)for(const name of ['light','offset','shine'])layer.removeProperty('--'+zone+'-'+name)
   }
   if(!key||moving)return
   if(last===key&&origin.distanceToSquared(camera.position)<.36&&
       Math.abs(facing.dot(camera.quaternion))>.995)return
   last=key
   origin.copy(camera.position)
   facing.copy(camera.quaternion)
   const token=++generation
   reverse.position.copy(camera.position)
   reverse.quaternion.copy(camera.quaternion)
   reverse.rotateY(Math.PI)
   reverse.rotateX(.14)
   const pixels=new Uint8Array(width*height*4)
   const previous=renderer.getRenderTarget()
   try{
     renderer.setRenderTarget(lightMap)
     renderer.render(post,screen)
     const light=new Uint8Array(48*27*4)
     const illumination=renderer.readRenderTargetPixelsAsync(lightMap,0,0,48,27,light)
     renderer.setRenderTarget(target)
     renderer.render(room,reverse)
     const ready=renderer.readRenderTargetPixelsAsync(target,0,0,width,height,pixels)
     Promise.all([ready,illumination]).then(()=>{if(token===generation&&!preferences.matches)publish(pixels,light)})
       .catch(()=>{/* A context loss leaves the CSS highlights intact. */})
   }finally{
     renderer.setRenderTarget(previous)
   }
 }
}
