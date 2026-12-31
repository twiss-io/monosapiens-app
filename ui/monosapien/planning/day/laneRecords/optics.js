import * as T from 'three'
import {roomReflection} from './roomReflection.js'
import {surface,time} from './surfaces.js'

export function illumination(scene,renderer,low){
 const sun=new T.DirectionalLight(0xfff1dc,4.15)
 sun.position.set(-6,10,-5)
 sun.castShadow=true
 Object.assign(sun.shadow.camera,{near:.2,far:25,left:-5,right:5,top:6,bottom:-6})
 sun.shadow.camera.updateProjectionMatrix()
 sun.shadow.mapSize.setScalar(low?1024:2048)
 sun.shadow.bias=-.0003;sun.shadow.normalBias=.009;sun.shadow.radius=2.7
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=false
 renderer.shadowMap.needsUpdate=true
 const rim=new T.DirectionalLight(0xffdfbb,.69)
 rim.position.set(5,3,1)
 const fill=new T.HemisphereLight(0xfffbff,0xb9ab9f,.97)
 scene.add(sun,rim,fill,sun.target)
 // A coherent field of sun shafts crosses the oculus. Integrate the
 // attenuation across each ray through the room, with geometry depth.
 const sky=new T.Scene()
 const shell=new T.Mesh(new T.SphereGeometry(12,32,24),surface(`
  vec3 d=normalize(P);
  float beam=pow(max(dot(d,normalize(vec3(-6.,10.,-5.))),0.),32.);
  vec3 c=mix(vec3(.32,.245,.17),vec3(.77,.8,.83),smoothstep(.08,.8,d.y));
  gl_FragColor=vec4(c+white*beam*2.8,1.);
 `))
 sky.add(shell)
 const pmrem=new T.PMREMGenerator(renderer)
 scene.environment=pmrem.fromScene(sky,0,.1,50).texture
 scene.environmentIntensity=.18
 pmrem.dispose();shell.geometry.dispose();shell.material.dispose()
 let last=-10,prev=-1,minute=-1
 const noon=new T.Color(0xfff1dc),evening=new T.Color(0xffce97),night=new T.Color(0xbacff6)
 const skyDay=new T.Color(0xfffbff),skyNight=new T.Color(0xb9c6ee)
 let daylight=1,amber=0
 return (d,t)=>{
   // Use the visitor's local clock. Keep the gallery's art lighting stable.
   const now=Math.floor(Date.now()/60000)
   if(now!==minute){
    minute=now
    const date=new Date(),hour=date.getHours()+date.getMinutes()/60
    daylight=T.MathUtils.smoothstep(hour,5,9)*(1-T.MathUtils.smoothstep(hour,17,21))
    amber=4*daylight*(1-daylight)
   }
   const a=T.MathUtils.smoothstep(d,7.4,11.5)
   sun.color.copy(noon).lerp(night,(1-daylight)*(1-a)).lerp(evening,amber*(1-a))
   fill.color.copy(skyDay).lerp(skyNight,.65*(1-daylight)*(1-a))
   const wind=.049*Math.sin(.32*t)+.025*Math.sin(.64*t+.5)
   sun.intensity=(4.15+a*.78)*(1+wind)*(1-.24*(1-daylight)*(1-a))
   rim.intensity=.69+.20*(1-daylight)*(1-a)+.16*a+.056*Math.sin(.48*t+.7)
   fill.intensity=.97-.11*a+.028*Math.sin(.47*t+.6)
   if(t-last>(low?.155:.076)||Math.abs(prev-a)>.005){
     last=t;prev=a
     // Keep the high resolution part of the shadow map on the active canopy.
     sun.target.position.set(-8.22*a,1.2*a,18.1*a)
     sun.position.copy(sun.target.position).add(new T.Vector3(-6+5.42*a+.115*Math.sin(.24*t),10,-5+14.3*a+.073*Math.sin(.36*t)))
     const r=5+3.22*a
     Object.assign(sun.shadow.camera,{left:-r,right:r,top:r+1,bottom:-r-1})
     sun.shadow.camera.updateProjectionMatrix()
     renderer.shadowMap.needsUpdate=true
   }
 }
}

// Focus distance in metres, highlight spread and atmospheric perspective.
// Keep the courtyard's skylight out of the ten independent room scenes.
// Match the gradient of the existing practical lights to the room key.
const roomLight={
 identity:[1,.84,.69],health:[.78,.93,1],time:[.71,.82,1],people:[1,.78,.55],
 career:[1,.81,.61],brand:[1,.68,.51],work:[.89,.91,1],finance:[.91,.85,.72],
 lifestyle:[1,.9,.73],legacy:[1,.82,.63]
}
const lenses={
 faith:[6.8,.26,0],identity:[6,.23,.045],health:[7.2,.21,.07],
 time:[5.8,.22,.04],people:[5.4,.24,.035],learning:[6.1,.22,0],
 career:[5,.27,.035],brand:[5.3,.22,.025],work:[6.5,.225,.04],
 finance:[5.8,.24,.032],lifestyle:[6.4,.20,.068],legacy:[5.2,.25,.045]
}
export function optics(renderer,camera,scene,low){
 const reflect=roomReflection(renderer,camera)
 const hdr=renderer.extensions.has('EXT_color_buffer_float')
 const image=new T.WebGLRenderTarget(1,1,{
  type:hdr?T.HalfFloatType:T.UnsignedByteType,
  samples:low?0:2,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)
 })
 const glow=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:hdr?T.HalfFloatType:T.UnsignedByteType})
 const plane=new T.PlaneGeometry(2,2),screen=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const resolution={value:new T.Vector2()}
 const vertexShader=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`
 const blur=new T.Mesh(plane,new T.ShaderMaterial({
  uniforms:{frame:{value:image.texture},px:resolution},vertexShader,depthTest:false,
  fragmentShader:`varying vec2 v;uniform sampler2D frame;uniform vec2 px;
  void main(){
    vec3 sum=vec3(0.);
    for(int i=0;i<12;i++){
     float a=float(i)*2.399963,r=2.95*sqrt(float(i));
     vec3 c=texture2D(frame,v+vec2(sin(a),cos(a))*px*r).rgb;
     // Weight by luminance to keep the colour of warm fixtures intact.
     float peak=dot(c,vec3(.251,.647,.102));
     sum+=min(c,vec3(6.))*smoothstep(.58,1.85,peak);
    }
    gl_FragColor=vec4(sum/12.,1.);
  }`
 }))
 const post=new T.Mesh(plane,new T.ShaderMaterial({
  uniforms:{clock:time,frame:{value:image.texture},zMap:{value:image.depthTexture},bloom:{value:glow.texture},px:resolution,eye:{value:camera.position},
   daylightTint:{value:new T.Vector3()},sunDir:{value:new T.Vector3()},
   ray:{value:new T.Matrix4()},lens:{value:new T.Vector3()},nearFar:{value:new T.Vector2(camera.near,camera.far)}},
  vertexShader,depthTest:false,
  fragmentShader:`
  varying vec2 v;
  uniform vec2 nearFar,px;
  uniform sampler2D frame,zMap,bloom;
  uniform vec3 eye;
  uniform mat4 ray;
  uniform float clock;
  uniform vec3 lens,daylightTint,sunDir;
  float depthOf(vec2 st){
   float f=nearFar.y,n=nearFar.x;
   return n*f/(f-texture2D(zMap,st).r*(f-n));
  }
  float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
   float depth=depthOf(v);
   vec3 d=(ray*vec4(2.*v-1.,1.,1.)).xyz;
   vec3 c=texture2D(frame,v).rgb;
   // Keep a generous in-focus plane. Let the focus follow a nearby
   // exhibit when the visitor approaches it. DOM text is never blurred.
   float focal=min(lens.x,max(.65,depthOf(vec2(.5))));
   float error=abs(depth-focal)/max(depth,.2);
   float coc=min(3.25,max(0.,error-.33)*1.85)*step(.01,focal);
   float slope=length(vec2(dFdx(depth),dFdy(depth)));
   if(coc>.5){
    for(int j=1;j<=9;j++){
     float a=float(j)*2.39996;
     vec2 offset=vec2(cos(a),sin(a))*px*coc*sqrt(float(j))*.34;
     c+=texture2D(frame,v+offset).rgb;
    }
    c*=.1;
   }
   float rnd=noise(gl_FragCoord.xy);
   vec3 fog=vec3(0.);
   float l=min(depth,21.);
   if(lens.z>0.){
    float haze=lens.z*smoothstep(5.,26.,depth);
    // Integrate distance through the window light. A narrow forward
    // highlight follows the direction of the real key as the visitor turns.
    vec3 eyeRay=normalize(d);
    float cosine=max(0.,dot(eyeRay,sunDir));
    float facing=cosine*cosine;
    vec3 air=mix(vec3(.38,.45,.54),daylightTint,.32+.38*facing);
    float veil=1.-exp(-.092*max(0.,depth-1.2));
    c=mix(c,air,haze);
    c+=daylightTint*(.004+.035*facing*facing)*veil;
    // Localised halation on bright fixtures. Keep deep shadows neutral.
    c+=max(c-1.,vec3(0.))*daylightTint*.018;
   }else for(int i=0;i<12;i++){
    vec3 p=eye+d*((float(i)+rnd)*l/12.);
    vec2 up=p.xz+vec2(-.54,-.39)*(7.92-p.y);
    float r=dot(p.xz,p.xz);
    if(r<82.){
      float w=up.x-.53*up.y+.097*sin(.32*clock+.71*up.x);
      float lines=sin(4.*w)+.38*sin(8.6*w)+.27*sin(21.*w);
      float alpha=.04+smoothstep(-.75,.98,lines)*.96;
      alpha*=exp(-.57*pow(abs(w+1.68),2.))+.41*exp(-.72*pow(abs(w-1.75),2.));
      fog+=vec3(1.,.89,.68)*alpha*(1.-smoothstep(5.,6.5,length(up)));
    }else if(p.z< -11.6){
      vec2 e=p.xz+vec2(0.,17.8)-vec2(.57,.21)*(4.91-p.y);
      float window=1.-smoothstep(1.45,2.4,length(e));
      fog+=vec3(1.,.91,.78)*window*(.46+.31*sin(5.*e.x)+.16*sin(11.*e.x));
    }else{
      vec2 q=mat2(-.8660254,-.5,-.5,.8660254)*p.xz;
      if(q.y>11.67 && q.y<27.32 && abs(q.x)<8. && p.y<5.38){
       vec2 uv=q+vec2(-.46,.87)*(5.36-p.y);
       float dapple=1.-smoothstep(3.5,4.48,length(uv-vec2(-2.65,20.45)));
       float w=uv.x+.34*uv.y+.107*sin(.41*clock+uv.y*.92);
       float gap=.22+.78*smoothstep(.1,.94,sin(3.41*w)+.5*cos(8.7*w)+.26*sin(21.2*w+.36*clock));
       float mist=.21*smoothstep(20.,27.,q.y);
       fog+=vec3(1.,.862,.593)*(.53*gap*dapple+mist);
      }
    }
   }
   c+=fog*(.026*l/12.);
   // Short-range occlusion at creases. Reject grazing planes and widely
   // separated depths so posts don't cast halos across a distant window.
   if(lens.x>0. && depth<14. && slope<.06){
    float occlusion=0.;
    vec2 radius=px*clamp(34./max(1.,depth),3.,12.);
    for(int i=0;i<4;i++){
     float a=1.5707963*float(i)+.42;
     float dz=depth-depthOf(v+radius*vec2(cos(a),sin(a)));
     occlusion+=smoothstep(.012,.08,dz-slope*4.)*(1.-smoothstep(.10,.38,dz));
    }
    c*=1.-.052*occlusion;
   }
   vec3 aura=texture2D(bloom,v).rgb*.36;
   for(int i=0;i<7;i++){
    float t=float(i)*.8976;
    aura+=.091*texture2D(bloom,v+vec2(cos(t),sin(t))*px*(6.+float(i)*1.45)).rgb;
   }
   c+=aura*lens.y;
   float edge=dot(v-.5,v-.5);
   c*=1.025-.7*edge;
   c=c*vec3(.976,.978,1.)+vec3(.0055,.0055,.007);
   gl_FragColor=vec4(c,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   gl_FragColor.rgb+=(rnd-.5)*.009;
  }`
 }))
 let ratio=1
 function resize(moving){
   const w=renderer.domElement.clientWidth,h=renderer.domElement.clientHeight
   const dpr=Math.min(Math.max(low?1:1.26,devicePixelRatio),Math.sqrt((low?1420000:2400000)/(w*h)),1.68)
   ratio=moving?dpr*(low?.65:.87):dpr
   const width=Math.max(1,Math.floor(w*ratio)),height=Math.max(1,Math.floor(h*ratio))
   if(image.width!==width||image.height!==height){
     renderer.setSize(width,height,false);image.setSize(width,height)
     resolution.value.set(1/width,1/height)
     glow.setSize(Math.ceil(width/4),Math.ceil(height/4))
   }
 }
 return (key,moving,room=scene,sectional=false)=>{
   resize(moving)
   renderer.setRenderTarget(image);renderer.render(room,camera)
   renderer.setRenderTarget(glow);renderer.render(blur,screen)
   const u=post.material.uniforms
   const [focus,spread,haze]=lenses[key]||[0,.25,0]
   u.lens.value.set(key==='career'&&sectional?32:focus,spread,haze)
   if(haze){
     const keyLight=room.children.find(obj=>obj.isDirectionalLight)
     u.sunDir.value.copy(keyLight?.position||camera.up).normalize()
     u.daylightTint.value.fromArray(roomLight[key]||[1,.91,.78])
   }
   u.ray.value.extractRotation(camera.matrixWorld).multiply(camera.projectionMatrixInverse)
   renderer.setRenderTarget(null);renderer.render(post,screen)
   reflect(key,room,moving,post,screen)
 }
}
