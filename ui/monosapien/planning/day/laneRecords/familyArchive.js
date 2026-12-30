// The family reading room. Four framed prints open the actual Legacy
// records. A landscape print stands in when a story has no photograph.
import * as T from 'three'
import {legacyLibrary} from './legacyLibrary.js'
import {surface,time,noise} from './surfaces.js'
import {moulding,crystalMaterial} from './exhibits.js'
const {sin,cos,PI}=Math

export function familyPrint(index,landscape){
 const sheet=document.createElement('canvas')
 sheet.width=640;sheet.height=786
 const pen=sheet.getContext('2d')
 const map=new T.CanvasTexture(sheet)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const mount=moulding(1.61,1.93,crystalMaterial())
 const plane=new T.Mesh(new T.PlaneGeometry(1.4,1.72),new T.MeshBasicMaterial({map,toneMapped:false}))
 let generation=0
 function print(img,placeholder){
   const w=518,h=485,s=Math.max(w/img.width,h/img.height)*(placeholder?2.2:1)
   pen.save()
   pen.beginPath();pen.rect(61,64,w,h);pen.clip()
   if(placeholder)pen.filter='grayscale(75%) sepia(24%) contrast(128%)'
   pen.drawImage(img,61-(img.width*s-w)*(placeholder?.13+.24*index:.5),64-(img.height*s-h)*.5,img.width*s,img.height*s)
   pen.restore()
   pen.strokeStyle='#28180c99';pen.strokeRect(61,64,w,h)
   map.needsUpdate=true
 }
 function paint(row){
   const token=++generation
   const paper=pen.createLinearGradient(0,0,640,786)
   paper.addColorStop(0,'#eee7d9');paper.addColorStop(.65,'#f8f0df');paper.addColorStop(1,'#dacdbb')
   pen.fillStyle=paper;pen.fillRect(0,0,640,786)
   print(landscape,true)
   if(row?.photo){
     const img=new Image()
     img.onload=()=>{
       if(token!==generation||map.userData.retired)return
       print(img,false);window.dispatchEvent(new Event('resize'))
     }
     img.src=row.photo
   }
   pen.textAlign='center';pen.fillStyle='#30251b';pen.font='39px Fraunces,Georgia,serif'
   const text=Array.from(row?.title||'Keep a story').slice(0,100)
   for(let line=0;line<2&&text.length;line++){
     let s=''
     while(text.length&&pen.measureText(s+text[0]).width<497)s+=text.shift()
     const cut=s.lastIndexOf(' ')
     if(!line&&text.length&&cut>0&&text[0]!==' '){
       text.unshift(...Array.from(s.slice(cut+1)))
       s=s.slice(0,cut)
     }
     pen.fillText(s.trim()+(line&&text.length?'…':''),320,622+line*44,518)
   }
   pen.fillStyle='#705b41';pen.font='23px Inter,sans-serif'
   pen.fillText([row?.fields?.kind,row?.date?.slice(0,4)].filter(Boolean).join('   /   ')||'Family garden',320,726,518)
   map.needsUpdate=true
 }
 map.addEventListener('dispose',()=>map.userData.retired=true)
 return {plane,mount,paint,update:()=>false}
}

// Use real scene shadows on timber and woven fabrics, including the rounded
// edges. Directional grain is in metres and stays continuous over the joinery.
function finish(mat,tint,grain){
 const m=mat(tint,grain? .46:.94,0)
 m.customProgramCacheKey=()=>grain?'archive-veneer':'archive-linen'
 m.onBeforeCompile=s=>{
   s.uniforms.archiveNoise={value:noise}
   s.vertexShader='varying vec3 timber;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntimber=position;')
   s.fragmentShader='uniform sampler2D archiveNoise; varying vec3 timber;\n'+s.fragmentShader.replace('#include <color_fragment>',grain?`
     #include <color_fragment>
     vec2 a=vec2(timber.x+timber.z*.47,timber.y+timber.z*.49);
     a.y+=.004*sin(a.x*5.7+a.y)+.013*sin(a.x*1.4+4.1*a.y);
     vec3 grain=texture2D(archiveNoise,a*vec2(.042,.68)).xyz;
     diffuseColor.rgb*=.64+grain.r*.27+grain.g*.14+.31*texture2D(archiveNoise,a*vec2(.004,.073)).r;
   `:`
     #include <color_fragment>
     vec2 a=timber.xz+timber.y*vec2(-.03,1.);
     float weave=sin(850.*a.y)*sin(829.*a.x);
     float strength=1.-smoothstep(.001,.006,length(fwidth(a)));
     diffuseColor.rgb*=.80+.34*texture2D(archiveNoise,a*1.42).r+strength*.13*weave;
   `)
 }
 return m
}

export function pavilion(k){
 const {mat,put,box,disc,ring,rod,ball,light,hit,frame,contact,block,random,gold,black,glass,paper,glow}=k
 const walnut=finish(mat,0x714530,true),oak=finish(mat,0x996846,true),linen=finish(mat,0xe5d9c4),cinnamon=finish(mat,0x9c553d)
 const glaze=mat(0x534430,.23,.32),cream=mat(0xece2cf,.25),bronze=mat(0x553625,.33,.49)
 const marble=surface(`
   vec2 p=P.xz+P.y*.6;
   float vein=fb(p*1.6)+.17*fb(p*18.);
   float streak=gauss(60.*(vein-.61))+.55*gauss(21.*(vein-.57));
   vec3 c=vec3(.55,.41,.30)*(.76+.17*fb(p*56.)+.16*vein-.23*streak);
   c+=white*(.24*fres(V.y)+.14*gauss(V.z*12.));
   gl_FragColor=vec4(c,1.);`)
 const clock=matchMedia('(prefers-reduced-motion:reduce)').matches?{value:0}:time
 // Bronze-edged coffer and deep window reveals frame a continuous view of
 // the water. The layered baffle over the art keeps the prints out of sun.
 box(walnut,10.5,.22,10.16,0,4.21,.75)
 // Boarded perimeter closes the two corners beyond the circular reflector.
 box(walnut,10.26,.086,1.34,0,-.032,5.145)
 box(bronze,10.26,.011,.033,0,.009,4.478)
 for(const x of [-4.99,4.99]){
   box(bronze,.12,.38,9.77,x,3.98,.74)
   box(walnut,1.36,.089,9.92,.91*x,-.032,.79)
   box(bronze,.011,.014,9.12,.774*x,.006,.29)
   for(const z of [-3.92,.25,3.52,5.49])box(walnut,.31,4.18,.38,x,2.09,z)
   box(walnut,.14,.12,9.88,x,.036,.74)
   box(glow,.021,.015,9.77,x*.986,3.83,.74)
 }
 for(const s of [-1,1]){
   box(walnut,3.62,4.15,.14,s*3.102,2.075,5.581)
   for(let i=0;i<18;i++)box(oak,.035,4.15,.054,s*(2.73+i*.126),2.075,5.488)
   const x=s*2.03
   box(bronze,.185,1.05,.1,x,1.795,5.474)
   disc(gold,.028,1.22,x,1.795,5.37)
   ball(glow,.084,x,1.795,5.36,.292)
   k.wash(x,1.795,5.496,1.77,3.1,PI)
 }
 for(const z of [-3.78,4.94]){
   box(walnut,10.2,.31,.53,0,3.93,z)
   box(glow,9.9,.016,.026,0,3.774,z+.234)
 }
 for(let i=0;i<34;i++)box(walnut,.055,.053,9.24,(i-16.5)*.294,4.086,.76)
 const rim=surface(`
   float grain=.93+.06*N(P.xy*225.)+.05*fb(P.xy*3.);
   float v=clamp(3.47-P.y,0.,3.6);
   float u=mod(P.x+1.94,1.13)-.565;
   float spot=gauss(1.6*u/(.19+.29*v))*smoothstep(0.,.18,v);
   float pools=.75*spot*fall(v*.86)+.17*gauss(7.*v);
   vec3 c=vec3(.25,.186,.128)*grain*(.95+.18*P.x);
   c+=vec3(1.,.65,.35)*pools;
   vec2 offset=max(abs(vec2(u,P.y-1.97))-vec2(.483,.574),vec2(0.));
   c*=1.-.56*gauss(length(offset)/.095);
   c+=warm*(.039*gauss((P.y-.98)*4.)+.052*gauss((P.y-3.2)*3.));
   gl_FragColor=vec4(c,1.);`)
 box(walnut,5.84,4.18,.35,-2.28,2.09,-4.145)
 box(rim,4.53,2.77,.046,-1.94,2.13,-3.94)
 for(const s of [-1,1]){
   const x=-1.94+s*2.403
   box(walnut,.286,3.82,.421,x,1.91,-3.84)
   box(gold,.015,3.68,.023,x-s*.127,1.84,-3.61)
 }
 box(walnut,4.81,.41,.57,-1.94,3.647,-3.76)
 box(glow,4.48,.022,.016,-1.94,3.439,-3.855)
 for(let i=0;i<4;i++){
   const x=-1.94+1.13*(i-1.5)
   disc(bronze,.094,.044,x,3.436,-3.58);disc(glow,.069,.01,x,3.411,-3.58)
   for(const s of [-1,1])disc(gold,.004,.92,x+s*.267,2.985,-3.864)
   frame(x,2.02,-3.818,0,.61)
   box(walnut,1.114,.58,.051,x,.465,-3.268,0,.009)
   box(gold,.296,.014,.04,x,.61,-3.226)
   block(x,-3.597,.865)
 }
 box(black,4.61,.705,.636,-1.94,.404,-3.627)
 box(marble,4.69,.067,.795,-1.94,.81,-3.604,0,.014)
 box(glow,4.47,.026,.018,-1.94,.145,-3.285)
 hit('archive',4.58,.828,.822,-1.94,.431,-3.57)
 contact(-1.94,-3.328,7.96,2.33)
 // Built-in library on the west wall and small stacks of photo albums.
 const covers=[0x353e38,0x6c3422,0x826049,0x263141,0xc9af8a,0x9c7451].map(c=>mat(c,.68))
 const pile=(x,y,z,n)=>{
   for(let i=0;i<n;i++){
     const width=.39+i*.021,ry=.2*random()-.1
     box(covers[i%covers.length],width,.058,.292,x,y+.03,z,ry,.009)
     box(paper,width-.014,.036,.29,x,y+.03,z+.006,ry)
     y+=.061
   }
 }
 box(walnut,.16,4.19,9.81,-5.1,2.095,.68)
 legacyLibrary(k,{walnut,oak,bronze,marble,pile,clock})
 pile(-3.37,.845,-3.656,3);pile(-2.9,.845,-3.535,2)
 // Full-height, lightly gathered sheer curtains, drawn away from the view.
 const voile=mat(0xfff1d9,.89,0,{transparent:true,opacity:.58,side:T.DoubleSide,depthWrite:false})
 voile.onBeforeCompile=s=>{
   s.uniforms.curtainTime=clock
   s.vertexShader='uniform float curtainTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float a=clamp(1.-position.y/3.86,0.,1.);
     transformed.z+=a*a*.039*sin(1.13*position.x+.47*curtainTime+position.y);
   `)
 }
 for(const center of [.88,4.54]){
   const geometry=new T.PlaneGeometry(.81,3.725,84,18)
   const attr=geometry.attributes.position
   for(let i=0;i<attr.count;i++){
     const u=attr.getX(i),v=attr.getY(i)
     attr.setXYZ(i,u*(1-.074*v),v,.061*sin(u*45+v*.47)+.036*cos(u*24-.26*v))
   }
   geometry.computeVertexNormals()
   put(geometry,voile,center,1.902,-3.84)
 }
 // A low window seat in oatmeal boucle and hand-sewn terracotta cushions.
 function bench(x,z,w,ry){
   const local=(u,v)=>[x+u*cos(ry)+v*sin(ry),z-u*sin(ry)+v*cos(ry)]
   const pad=(m,a,b,d,y,u=0,v=0,r=.045)=>{const [xx,zz]=local(u,v);box(m,a,b,d,xx,y,zz,ry,r)}
   contact(x,z,w*1.66,2.73,.019,ry)
   pad(bronze,w-.24,.25,.68,.155)
   pad(walnut,w,.128,.89,.306,0,0,.023)
   // Keep baked crevice shading and the raised welts in the same two
   // upholstery batches. put() bakes positions into world coordinates.
   linen.vertexColors=cinnamon.vertexColors=true
   const fabric=(geo,m,shade,u,v,y,yaw=0)=>{
     const [xx,zz]=local(u,v),c=new Float32Array(geo.attributes.position.count*3)
     for(let i=0;i<c.length/3;i++){
       const value=typeof shade==='number'?shade:shade[i]
       c[3*i]=c[3*i+1]=c[3*i+2]=value
     }
     geo.setAttribute('color',new T.BufferAttribute(c,3))
     put(geo,m,xx,y,zz,ry+yaw)
   }
   const welt=(path,r)=>new T.TubeGeometry(new T.CatmullRomCurve3(path,true),path.length,r,6,true)
   const softShadow=t=>Math.exp(-t*t)
   // A separate boxed seat and back cushion per place. Sample the radius
   // more tightly than the flat section to keep the corners round.
   const half=w*.5-.212,throwX=w*.5-.596
   function bolster(side,isBack){
     const u=side*half*.5,v=isBack?-.325:.087,h=isBack?.773:.479
     const a=half*.5-.004,b=isBack?.294:.11,d=isBack?.105:.339,r=.054
     const geo=new T.BoxGeometry(2,2,2,26,isBack?16:10,isBack?10:16)
     const p=geo.attributes.position,n=geo.attributes.normal,shade=[]
     const coord=(q,size)=>Math.sign(q)*(Math.abs(q)<.7?Math.abs(q)/.7*(size-r):size-r+(Math.abs(q)-.7)/.3*r)
     const clamp=(q,s)=>T.MathUtils.clamp(q,r-s,s-r)
     for(let i=0;i<p.count;i++){
       const px=coord(p.getX(i),a),py=coord(p.getY(i),b),pz=coord(p.getZ(i),d)
       const ox=clamp(px,a),oy=clamp(py,b),oz=clamp(pz,d)
       const norm=new T.Vector3(px-ox,py-oy,pz-oz).normalize()
       const s=px/a,t=isBack?py/b:pz/d
       const dip=softShadow((px+u-side*throwX)/.247)*softShadow((t+.39)/.59)
       const loft=.024*(1-s*s)*(1-t*t)-dip*.029
       const scale=r+loft*Math.max(0,isBack?norm.z:norm.y)
       p.setXYZ(i,ox+scale*norm.x,oy+scale*norm.y,oz+scale*norm.z)
       if((isBack?norm.z:norm.y)>.999){
         const dx=.048*s*(1-t*t)/a-.058*dip*(px+u-side*throwX)/(.247*.247)
         const dt=(.048*t*(1-s*s)-.058*dip*(t+.39)/(.59*.59))/(isBack?b:d)
         norm.set(dx,isBack?dt:1,isBack?1:dt).normalize()
       }
       n.setXYZ(i,norm.x,norm.y,norm.z)
       const edge=.32*softShadow((Math.abs(s)-1)*10)
       const join=.43*softShadow((t+(isBack?.67:.97))*4)
       shade.push(Math.max(.19,1-edge-join-.65*dip))
     }
     fabric(geo,linen,shade,u,v,h)
     const trim=[]
     for(let j=0;j<4;j++)for(let i=0;i<8;i++){
       const angle=(j+i/7)*PI/2
       const x0=(j===0||j===3?a-r:r-a)+cos(angle)*r*.76
       const s0=(j<2?1:-1)*((isBack?b:d)-r)+sin(angle)*r*.76
       trim.push(new T.Vector3(x0,isBack?s0:b-.017,isBack?d-.017:s0))
     }
     fabric(welt(trim,.0037),linen,.69,u,v,h)
   }
   for(const side of [-1,1]){
     bolster(side,false);bolster(side,true)
     // Arm bolster, separately bound at the seat edge.
     const arm=new T.CapsuleGeometry(.11,.634,6,22).rotateX(PI/2).scale(1,1.93,1)
     fabric(arm,linen,.92,side*(w*.5-.102),0,.588)
     // Sew the two slightly concave panels to the same traced perimeter.
     // Pinched edges, pleats and an uneven crown avoid the inflated-ball look.
     const cloth=side<0?cinnamon:linen,yaw=-side*.125
     const lean=new T.Matrix4().makeRotationZ(-side*.12).multiply(new T.Matrix4().makeRotationX(-.29))
     const outline=[]
     function knot(a,b,face){
       const edge=(1-a*a)*(1-b*b)
       const crease=.014*sin(15*a+3*b+side)*b**8+.009*cos(17*b-3*a)*a**8
       const depth=Math.max(edge,0)**.58*(.135+crease*2.4)
       const point=new T.Vector3(
         .285*a*(1+.065*b*b-.07*a**8*b**8),
         .251*b*(1+.078*a*a-.084*a**8*b**8)+.012*sin(a*3)*b*b,
         face*depth+crease-.019*a*a).applyMatrix4(lean)
       point.y=Math.max(-.237,point.y)
       return point
     }
     for(const face of [1,-1]){
       const clothPanel=new T.PlaneGeometry(2,2,30,26)
       const p=clothPanel.attributes.position,shade=[]
       for(let i=0;i<p.count;i++){
         const a=face*p.getX(i),b=p.getY(i),pt=knot(a,b,face)
         p.setXYZ(i,pt.x,pt.y,pt.z)
         const edge=1-Math.max(Math.abs(a),Math.abs(b))
         const rib=side>0?.05*cos(31*a)-.4*softShadow((Math.abs(a)-.6667)*24):.047*cos(44*(a+.12*b))
         shade.push((1+rib-.31*softShadow((edge-.046)*21))*(1-.47*softShadow((pt.y+.236)*12)))
       }
       clothPanel.computeVertexNormals()
       fabric(clothPanel,cloth,shade,side*throwX,-.055,.81,yaw)
     }
     for(let i=0;i<24;i++){
       const t=2*i/24-1
       for(const [j,a,b] of [[0,t,-1],[1,1,t],[2,-t,1],[3,-1,-t]]){
         outline[j*24+i]=knot(a,b,0)
       }
     }
     fabric(welt(outline,.004),cloth,.58,side*throwX,-.055,.81,yaw)
   }
   for(const u of [-.34*w,0,.34*w])block(...local(u,0),.775)
 }
 bench(-2.39,1.43,2.61,1.11)
 bench(2.51,-2.25,2.51,-.16)
 // Diffuse opal lenses hung from the central brass fittings.
 const x=.47,z=.05
 const opal=surface(`
   float rim=abs(cos(UV.y*3.14159));
   float diffuse=.42+.86*rim+.035*N(P.xy*161.);
   gl_FragColor=vec4(diffuse*vec3(1.73,1.068,.54),1.);
 `,{},{side:T.FrontSide})
 for(let i=0;i<3;i++){
   const u=x+[.286,-.367,-.962][i],v=z+[-.09,-.61,-.19][i],y=[2.873,3.29,3.088][i],r=[.36,.433,.231][i]
   disc(gold,.008,4.14-y,u,(4.14+y)/2,v)
   disc(bronze,.068,.146,u,y+.259,v)
   ball(opal,r,u,y,v,r*.635)
   ring(gold,r,.006,u,y,v,PI/2)
   ball(glass,r*1.04,u,y+.016,v,r*.738)
 }
 light(x,2.65,z,4.2,0xffcf98,4.72)
 light(-1.82,2.99,-2.79,2.1,0xffdbb9,4.8)
 // Round archive table. Cotton binding, a fountain pen and turned leaves
 // give the writing target a readable purpose before the visitor clicks.
 const rug=surface(`
   vec2 q=UV*2.-1.;
   float r=length(q);
   float l=fb(P.xz*.87);
   vec3 fabric=vec3(.278,.165,.085)*(.68+.32*l+.26*N(P.xz*304.));
   fabric+=vec3(.066,.052,.039)*gauss((r-.927)*140.);
   fabric*=.71+.29*smoothstep(.45,.68,r);
   fabric*=1.-.38*gauss((r-.954)*380.)-.35*gauss((r-.965)*330.);
   float fleck=fb(P.xz*2.1+.073*cos(clock*.31+P.x));
   fabric+=vec3(.23,.148,.073)*smoothstep(.32,.69,fleck)*gauss((P.x+.34*P.z-1.7)*.91);
   gl_FragColor=vec4(fabric,1.);`,{clock})
 put(new T.CircleGeometry(2.38,96),rug,x,.013,z,0,-PI/2)
 contact(x,z,3,3,.015);contact(x,z,1.27,1.27,.017)
 disc(walnut,.452,.702,x,.37,z,.302)
 for(let i=0;i<64;i++){
   const a=PI*i/32
   rod(oak,.017,[x+.45*sin(a),.06,z+.45*cos(a)],[x+.304*sin(a),.696,z+.304*cos(a)])
 }
 disc(bronze,.468,.055,x,.046,z)
 disc(walnut,.79,.058,x,.697,z,.859);disc(gold,.86,.014,x,.73,z)
 disc(marble,.878,.067,x,.769,z)
 block(x,z,1.176)
 hit('add',1.43,.846,1.43,x,.463,z)
 const cover=mat(0x603022,.59)
 box(cover,.752,.028,.429,x+.097,.827,z+.296,-.085,.01)
 const page=surface(`
   float fold=abs(UV.x-.5);
   vec3 c=vec3(.82,.72,.56)*(.93+.11*N(P.xz*155.))*(1.-.38*gauss(fold*27.));
   vec2 b=abs(UV-vec2(.25,.55));
   if(b.x<.177&&b.y<.29){
     c=texture2D(archivalPrint,UV*vec2(.48,.35)+vec2(.49,.29)).rgb;
     c=mix(vec3(dot(c,vec3(.32,.51,.17)))*vec3(1.1,.96,.79),c,.22);
   }
   if(UV.x>.57&&UV.x<.915&&UV.y>.26&&UV.y<.775){
     float v=fract(14.*UV.y+.15*sin(29.*UV.x));
     c*=1.-.63*exp(-160.*pow(abs(v-.52),2.))*step(.35,N(UV*vec2(150.,10.)));
   }
   gl_FragColor=vec4(c,1.);`,{archivalPrint:{value:k.valley}},{side:T.FrontSide},'uniform sampler2D archivalPrint;')
 box(paper,.726,.036,.403,x+.097,.857,z+.296,-.085,.009)
 const spread=new T.PlaneGeometry(.72,.395,60,1)
 for(let i=0;i<spread.attributes.position.count;i++){
   const u=Math.abs(spread.attributes.position.getX(i))
   spread.attributes.position.setZ(i,.034*sin((u/.367)**.67*PI))
 }
 spread.computeVertexNormals()
 put(spread,page,x+.097,.877,z+.296,-.085,-PI/2)
 contact(x+.097,z+.296,1.39,.94,.804)
 rod(black,.009,[x+.536,.816,z+.27],[x+.596,.816,z+.074])
 rod(gold,.006,[x+.571,.825,z+.148],[x+.594,.825,z+.078])
 disc(cream,.146,.014,x-.395,.811,z-.09)
 disc(cream,.06,.112,x-.395,.87,z-.09,.078)
 disc(glaze,.068,.004,x-.395,.927,z-.09)
 ring(cream,.043,.009,x-.32,.881,z-.09)
 // The archive's tuned radio and a handful of olive stems sit within reach.
 function stems(u,y,v,h){
   const pot=new T.LatheGeometry([[0,0],[.134,0],[.16,.032],[.181,.16],[.172,.28],[.104,.38],[.07,.41],[.07,.495],[.059,.495],[.054,.41]].map(([a,b])=>new T.Vector2(a*h,b*h)),48)
   put(pot,glaze,u,y,v)
   contact(u,v,.81*h,.81*h,y+.003)
   const foliage=mat(0x5b6939,.58,0,{side:T.DoubleSide})
   for(let i=0;i<9;i++){
     const az=i*2.399+1.1,r=h*(.31+random()*.354)
     const b=new T.Vector3(u+r*sin(az),y+h*(.86+.69*random()),v+r*cos(az))
     const a=new T.Vector3(u,y+.46*h,v)
     rod(walnut,.005*h,a.toArray(),b.toArray())
     for(let j=0;j<11;j++){
       const {x,y,z}=a.clone().lerp(b,.26+.072*j)
       const size=(.044+.068*random())*h
       put(new T.SphereGeometry(size,7,5).scale(.23,.048,1),foliage,x,y,z,az+j*2.39,-.29-.67*random())
     }
   }
 }
 stems(x+.467,.803,z-.341,.508)
 stems(-.055,.846,-3.54,.46)
 const r=-2.15
 box(walnut,.48,.273,.19,r,.981,-3.438,0,.036)
 box(black,.434,.235,.015,r,.981,-3.336,0,.007)
 for(let j=0;j<21;j++)box(oak,.007,.212,.011,r-.199+j*.012,.981,-3.324)
 box(paper,.118,.045,.004,r+.132,1.037,-3.326)
 for(const dx of [.096,.166]){
   put(new T.CylinderGeometry(.025,.025,.03,18),gold,r+dx,.935,-3.312,0,PI/2)
   ring(black,.028,.004,r+dx,.935,-3.297)
 }
 return {width:3.62,depth:3.21,entry:{x:.83,z:3.83,yaw:innerWidth<innerHeight?-.24:-.161,pitch:.011}}
}
