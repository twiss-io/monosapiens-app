import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {surface} from './surfaces.js'
import {atelier,centerpiece} from './realmArt.js'

const {sin,cos,PI}=Math,tau=2*PI
// Enamel colour, wall lining, clerestory divisions, ceiling, relief motif.
const finishes={
 Identity:[0x738085,0x403c40,28,4.8,0],
 Health:[0x498577,0x1c4544,32,5.1,1],
 Time:[0x536870,0x2c394b,60,5.4,2],
 People:[0xa06748,0x543633,20,4.6,0],
 Career:[0x597880,0x354552,26,5.65,3],
 Brand:[0x824a3d,0x4e2926,44,4.85,1],
 Business:[0x456578,0x2c3b4a,30,5.5,3],
 Finance:[0x36574d,0x1f3832,24,4.6,2],
 Lifestyle:[0x356b80,0x23455c,22,5.1,4],
 Legacy:[0x9c8540,0x3d4029,18,5.4,4]
}
function materials(enamel){
 function finish(color,metalness,roughness){
   const m=new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})
   // Reflect a bank of soft boxes and the overhead light strips. These
   // highlights track the actual eye vector around the entire sculpture.
   m.onBeforeCompile=s=>{
     s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
       vec3 d=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
       float a=atan(d.z,d.x), h=d.y;
       float skylight=pow(max(0.,d.y),5.);
       float strip=exp(-pow(abs(10.*(h-.45)),2.))+.45*exp(-pow(abs(19.*(h+.47)),2.));
       float pane=pow(.5+.5*cos(7.*a-.8),18.)*smoothstep(-.36,.18,h);
       float reflected=.07+.13*pow(.5+.5*cos(6.*a+7.*h),3.)+.63*skylight+strip+1.15*pane;
       outgoingLight+=reflected*(metalness*diffuseColor.rgb+vec3(.026)*(1.-roughness));
       #include <opaque_fragment>`)
   }
   return m
 }
 return {gold:finish(0xdeb887,.85,.288),silver:finish(0xd8dfdd,.81,.28),
 bronze:finish(0xa38464,.73,.34),ink:finish(0x363536,.34,.56),
 silk:finish(0xfff5d9,.07,.59),stone:finish(0xbcaa8d,.18,.45),
 accent:finish(enamel,.65,.26),
 light:new T.MeshBasicMaterial({color:new T.Color(3.4,2.36,1.22),side:T.DoubleSide}),
 dim:new T.MeshBasicMaterial({color:new T.Color(1.31,.814,.414),side:T.DoubleSide})}
}

function floorMirror(){
 const s=Reflector.ReflectorShader
 const mirror=new Reflector(new T.CircleGeometry(6.04,128),{
   textureWidth:640,textureHeight:448,clipBias:.0002,multisample:0,
   shader:{uniforms:s.uniforms,
     vertexShader:`uniform mat4 textureMatrix;varying vec4 coord;varying vec3 p;
      void main(){
       p=(modelMatrix*vec4(position,1.)).xyz;
       coord=textureMatrix*vec4(position,1.);
       gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
     fragmentShader:`uniform sampler2D tDiffuse;varying vec4 coord;varying vec3 p;
      float rand(vec2 pt){return fract(52.982*fract(dot(pt,vec2(.06711,.005837))));}
      void main(){
        vec2 uv=coord.xy/coord.w;
        float r=length(p.xz), d=length(p.xz+vec2(.6,.65));
        float grain=rand(floor(p.xz*270.))-.5;
        float gloss=pow(1.-abs(normalize(cameraPosition-p).y),2.);
        vec2 l=vec2(.002,.004)*(.4+gloss)*(1.+.57*grain);
        vec3 c=texture2D(tDiffuse,uv).rgb;
        c+=texture2D(tDiffuse,uv+l).rgb+texture2D(tDiffuse,uv-l).rgb;
        l.x*=-1.;
        c+=texture2D(tDiffuse,uv+l).rgb+texture2D(tDiffuse,uv-l).rgb;
        vec3 slate=vec3(.022,.021,.023)*(.9+.3*grain+.05*cos(p.z*137.));
        float seams=min(abs(fract(r/.95)-.5),abs(fract(atan(p.x,p.z)*2.54648)-.5)*r);
        vec3 tint=slate+min(c*.2,vec3(1.12))*(.049+gloss*.38+.013*grain);
        tint+=vec3(.093,.064,.04)/(1.+48.*(d-1.29)*(d-1.29));
        tint+=vec3(.069,.045,.028)/(1.+16.*(r-5.91)*(r-5.91));
        tint*=smoothstep(1.21,1.36,d)*(.57+.43*smoothstep(.0,.009,seams));
        gl_FragColor=vec4(tint,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
   }
 })
 mirror.rotation.x=-PI/2
 return mirror
}

function lining(tint,height,kind){
 return surface(`
    float a=atan(P.x,-P.z),y=P.y,h=wallHeight-y;
    vec2 p=vec2(a*6.,y);
    float grain=fb(p*vec2(44.,.32));
    float fluting=pow(.5+.5*cos(a*762.),4.)*(1.-smoothstep(.36,1.,fwidth(a)*122.));
    float fan=sin(a*5.)*1.97;
    float light=fall(y*3.)+.56*fall((h-.28)*5.)+.43*fall(h*.64)*gauss(fan/(.09+.42*h));
    vec3 col=vec3(.012,.011,.013)+tint*(.14+.29*grain+.16*fluting);
    col+=warm*light*(.13+.29*fluting);
    float window=1.-smoothstep(.49,.61,abs(a));
    float x=p.x;
    float shelf=P.y-2.47;
    float relief=${[
      'length(vec2(x*.73,shelf))+.09*sin(x*4.+shelf*3.)',
      'shelf-.46*sin(x*1.51+.66*shelf)-.164*cos(x*2.09)',
      'length(vec2(x,shelf))',
      'shelf-.55*floor(x*2.7)/2.7',
      'shelf-.18*wave(vec2(x*1.25,shelf))-.57*fb(vec2(x*.84,.38*shelf))'
    ][kind]};
    float silk=pow(.5+.5*cos(relief*64.),4.);
    float glow=gauss(relief*1.76);
    vec3 carved=tint*(.29+.57*glow)+warm*(.014+.043*glow)*silk;
    carved+=warm*(.026*grain+.057*glow+.126*gauss((relief-.17)*19.));
    vec3 backdrop=mix(col,carved,window*smoothstep(.12,.73,y)*smoothstep(.17,.91,h));
    vec2 o=vec2(x+.83,y-2.58);
    backdrop+=white*(.061+.132*gauss(o.x*.66))*gauss(o.y*.61)*gauss(o.x*.38);
    gl_FragColor=vec4(backdrop,1.);
 `,{tint:{value:new T.Color(tint)},wallHeight:{value:height}},{},'uniform vec3 tint;uniform float wallHeight;')
}

function label(width,height){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=Math.round(640*height/width)
 const g=canvas.getContext('2d'),tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
 const plane=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}))
 function write(lines,pattern){
   g.clearRect(0,0,640,canvas.height)
   if(pattern!=null){
     const material=g.createRadialGradient(320,-70,24,320,-70,912)
     material.addColorStop(0,'#7a6552');material.addColorStop(.47,'#332f2b');material.addColorStop(1,'#18181a')
     g.fillStyle=material;g.fillRect(0,0,640,canvas.height)
     g.strokeStyle='#ebc69533';g.lineWidth=1
     for(let i=0;i<26;i++){
       g.beginPath()
       for(let x=0;x<=640;x+=4){
         const y=620+2.8*i+(25+.55*i)*sin(x*.009+pattern*.57+i*.038)+11*cos(x*.021+pattern)
         g.lineTo(x,y)
       }
       g.stroke()
     }
     g.fillStyle='#f3dcb9';g.fillRect(285,232,70,2)
   }
   g.textBaseline='middle';g.textAlign='center'
   for(const [title,y,size,serif=false] of lines){
     g.fillStyle=serif?'#fff3d8':'#dfbc8a'
     g.font=size+(serif?'px Fraunces,Georgia':'px Inter,sans-serif')
     g.fillText(title,320,y,560)
   }
   tex.needsUpdate=true
 }
 return {plane,write}
}

export function makeRealm(scene,name,mark){
 const [enamel,tint,bays,H,kind]=finishes[name]
 const palette=materials(enamel)
 const {bronze,gold,ink,dim,light}=palette
 const {add,box,hoop,disc,rod,stroke,finish}=atelier(scene)
 const targets=[],cards=[]
 const aim=(m,action)=>{m.userData.action=action;targets.push(m);return m}
 const at=(angle,r,y)=>[sin(angle)*r,y,-cos(angle)*r]
 const wall=lining(tint,H,kind)
 add(new T.CylinderGeometry(6,6,H,192,1,true),wall,0,H/2,0)
 function cove(r,y,h,m){
   add(new T.CylinderGeometry(r,r,h,164,1,true),m,0,y,0)
 }
 for(const [y,h,m] of [[.087,.155,bronze],[.184,.02,light],[H-.16,.18,ink],[H-.28,.027,light],[H-.35,.014,gold]])cove(5.86,y,h,m)
 for(let i=0;i<bays;i++){
   const a=tau*i/bays,b=Math.abs(a>PI?a-tau:a)
   if(b>.58&&b<2.96){
     box(ink,.125,H-.52,.134,...at(a,5.91,H/2-.063),0,-a)
     box(bronze,.049,H-.52,.024,...at(a,5.826,H/2-.063),0,-a)
   }
   const y=H-.043
   if(bays>38&&i%2)continue
   rod(bronze,at(a,2.04,y),at(a,5.89,y),.018,.027,6)
 }
 disc(ink,6,.08,H+.04)
 const silk=surface(`
    float r=length(P.xz);
    float halo=smoothstep(1.73,2.03,r);
    vec3 sky=mix(vec3(.246,.294,.327),vec3(.951,.722,.479),.36+.18*r+.21*sin(P.z));
    gl_FragColor=vec4(sky*(1.+halo)+white*fb(P.xz*.81)*.46,1.);
 `)
 disc(silk,2.02,.07,H-.042)
 for(const [r,y,m] of [[2.09,H-.1,gold],[2.16,H-.1,bronze],[3.81,H-.07,bronze],[5.38,H-.061,light],[5.51,.009,bronze]])hoop(m,r,.018,0,y,0,PI/2)
 for(const sign of [-1,1]){
   for(let k=0;k<[3,2,2,10,4][kind];k++){
     const a=sign*(.56-[.06,.075,.033,.044,.047][kind]*k)
     const high=kind===3?H-.4-k*.28:H-.26
     const support=(m,r,b)=>rod(m,at(a,r,.19),at(a,r,high),b)
     support(bronze,5.79,.037)
     if(k===0||kind===3)support(dim,5.752,.009)
   }
 }
 if(kind===0||kind===2){
   for(const r of [1.942,2.016,2.29]){
     const arc=Array.from({length:81},(_,i)=>{
       const t=(i/80-.5)*PI
       return at(r*sin(t)/5.87,5.82,1.977+r*cos(t))
     })
     stroke(bronze,.023,[at(-r/5.87,5.82,.21),...arc,at(r/5.87,5.82,.21)],113)
   }
 }
 // Return door and the original engraving, carried across the threshold.
 box(ink,2.12,3.58,.16,0,1.79,5.746)
 for(const x of [-1,1]){
   box(bronze,.057,3.59,.224,x*1.08,1.795,5.748)
   box(dim,.015,3.49,.015,x*.968,1.744,5.65)
   box(gold,.034,.8,.05,x*.074,1.27,5.63)
 }
 box(gold,2.2,.049,.19,0,3.609,5.747)
 const back=label(1.8,.65)
 back.write([['Memory Lane',102,73,true],['R E T U R N',191,29]])
 back.plane.rotation.y=PI;back.plane.position.set(0,2.209,5.637);scene.add(back.plane)
 const exit=new T.Mesh(new T.PlaneGeometry(2.15,3.65),new T.MeshBasicMaterial({visible:false}))
 exit.position.set(0,1.8,5.61);exit.rotation.y=PI;scene.add(aim(exit,'exit'))
 if(mark){
   const icon=new T.Mesh(new T.PlaneGeometry(1.48,.696),new T.MeshBasicMaterial({map:mark,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
   icon.rotation.y=PI;icon.position.set(0,2.89,5.635);scene.add(icon)
 }
 for(const [i,a] of [-1.159,-.793,.793,1.159].entries()){
   const r=5.655,y=1.825
   box(ink,1.654,2.229,.121,...at(a,r+.088,y),0,-a)
   box(bronze,1.604,2.174,.075,...at(a,r+.03,y),0,-a)
   box(ink,1.568,2.137,.046,...at(a,r,y),0,-a)
   box(gold,.688,.04,.148,...at(a,r,3.149),0,-a)
   box(bronze,.066,.04,.34,...at(a,r+.15,3.149),0,-a)
   box(dim,.61,.014,.078,...at(a,r-.041,3.126),0,-a)
   const item=label(1.56,2.122)
   item.plane.position.set(...at(a,r-.031,y));item.plane.rotation.y=-a
   cards.push(item);scene.add(aim(item.plane,'add'))
 }
 const x=-.6,z=-.65
 for(const [r,h,y,m] of [[1.29,.06,.031,ink],[1.274,.015,.067,light],[1.218,.084,.115,bronze],[1.203,.039,.175,ink]]){
   disc(m,r,h,y,x,z)
 }
 for(let i=0;i<3;i++)hoop(i?bronze:gold,1.267+i*.133,.008,x,.012,z,PI/2)
 finish(false)
 const piece=new T.Group();piece.position.set(x,0,z);scene.add(piece)
 const animate=centerpiece(piece,name,palette)
 piece.traverse(m=>{if(m.isMesh)aim(m,'archive')})
 // Keep the open centres of wire sculptures selectable. Aiming through
 // the clock hands or between strands should still open the archive.
 const centre=new T.Mesh(new T.SphereGeometry(1,16,14),exit.material)
 centre.position.set(x,1.805,z)
 centre.scale.set(name==='Health'?.685:.982,1.24,name==='Business'?.85:.393)
 scene.add(aim(centre,'archive'))
 const mirror=floorMirror();scene.add(mirror)
 scene.add(new T.HemisphereLight(0xfffff8,0xbda295,.96))
 const key=new T.DirectionalLight(0xffefdb,2.26)
 key.position.set(-3.1,5.58,2.9);key.castShadow=true
 Object.assign(key.shadow.camera,{left:-3,right:3,bottom:-3,top:3,near:.2,far:15})
 key.shadow.camera.updateProjectionMatrix()
 key.shadow.mapSize.setScalar(1024);key.shadow.bias=-.0002;key.shadow.normalBias=.009
 const rim=new T.PointLight(0xffdbb3,25,7)
 rim.position.set(1.04,3.12,-3.17)
 const edge=new T.PointLight(0xd6e4ff,9,5);edge.position.set(1.411,2.81,1.37)
 scene.add(key,rim,edge)
 function show(rows=[]){
   cards.forEach(({plane,write},i)=>{
     const row=rows[i]
     if(row){plane.userData.index=i;plane.userData.action='archive'}
     else{delete plane.userData.index;plane.userData.action='add'}
     const lines=[['0 '+(i+1),132,38]]
     if(row){
       const chars=Array.from(String(row.title||name).trim().replace(/\s+/g,' '))
       const bits=[]
       while(chars.length&&bits.length<4){
         let n=chars.length>17?chars.slice(0,18).lastIndexOf(' '):chars.length
         if(n<7)n=Math.min(chars.length,17)
         bits.push(chars.splice(0,n).join('').trim())
         if(chars[0]===' ')chars.shift()
       }
       if(chars.length)bits[bits.length-1]+='…'
       bits.forEach((t,k)=>lines.push([t,429+(k-(bits.length-1)/2)*74,59,true]))
       lines.push([row.date||'',733,38])
     }else lines.push(['+',441,75,true])
     write(lines,i)
   })
 }
 show()
 function dispose(){
   const geometries=new Set(),materials=new Set(Object.values(palette))
   scene.traverse(m=>{
     if(m.geometry)geometries.add(m.geometry)
     if(m.material)materials.add(m.material)
   })
   materials.delete(mirror.material)
   for(const m of materials){if(m.map&&m.map!==mark)m.map.dispose();m.dispose()}
   for(const g of geometries)g.dispose()
   mirror.dispose();key.shadow.dispose();scene.clear()
 }
 return {targets,show,update(dt,elapsed){animate(elapsed||0)},dispose}
}
