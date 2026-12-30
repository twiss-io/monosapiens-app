import * as T from 'three'
import {surface} from './surfaces.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Same evening seen from the gallery and from the boardroom. The sky is at
// infinity. Each tower and the shoreline have real parallax from the landings.
export function dusk(scene,heading=.48){
 const {PI,cos,sin}=Math
 let seed=5421
 const rand=()=>(seed=seed*16807%2147483647)/2147483647
 const range=(a,b)=>a+(b-a)*rand()
 const sky=new T.Mesh(new T.PlaneGeometry(2,2),surface(`
  vec3 d=-V;
  float h=d.y+.048;
  float sun=clamp(.5+.5*dot(d.xz/max(.001,length(d.xz)),normalize(vec2(.29,-1.))),0.,1.);
  float w=clamp(h,0.,1.);
  vec3 peach=mix(vec3(.36,.26,.265),vec3(1.2,.59,.293),sun);
  vec3 cloudBase=mix(vec3(.19,.248,.36),vec3(.061,.119,.264),smoothstep(.0,.42,w));
  vec3 c=mix(peach,cloudBase,smoothstep(.016,.244+.05*sun,w));
  c=mix(c,vec3(.017,.055,.139),smoothstep(.26,.82,w));
  vec2 p=d.xz/(.075+max(-.055,h));
  p.x+=clock*.009;
  float f=fb(p*vec2(.81,1.42)+4.);
  vec2 q=vec2(p.x*1.75,p.y*3.8)-f*2.8;
  float n=.33*f+.45*fb(q+fb(q*.63))+.22*fb(q*vec2(3.,5.)-f);
  float haze=clamp(.84-.18*abs(h),.0,1.);
  float clouds=smoothstep(.33,.72,n);
  float fringe=smoothstep(.46,.65,n)*smoothstep(.018,.1,h);
  vec3 scatter=mix(vec3(.44,.296,.343),vec3(1.,.52,.25),sun);
  vec3 cumulus=mix(scatter,cloudBase*.55,smoothstep(.432,.65,n));
  c=mix(c,cumulus,clouds*haze*(1.-smoothstep(.13,.39,w)));
  c+=scatter*fringe*gauss((w-.17)*15.)*.27;
  c+=vec3(1.,.52,.248)*pow(sun,11.)*gauss((w-.096)*31.)*.32;
  vec2 oblique=vec2(6.*d.x+clock*.009,27.*d.y+1.7*d.x);
  float flecks=fb(oblique+1.4*fb(oblique*.8))+fb(oblique*3.)*.18;
  vec3 rim=mix(vec3(.95,.39,.21),vec3(.59,.411,.392),smoothstep(.03,.156,h));
  vec3 cloud=mix(rim,vec3(.066,.096,.198),smoothstep(.53,.731,flecks));
  c=mix(c,cloud,smoothstep(.469,.744,flecks)*.67*gauss((h-.12)*8.41));
  c=mix(vec3(.103,.143,.199),c,smoothstep(-.036,.047,h));
  gl_FragColor=vec4(c,1.);
 `,{},{
  side:T.FrontSide,depthWrite:false,
  vertexShader:`
   varying vec3 P; varying vec2 UV;
   void main(){
    vec3 ray=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
    P=cameraPosition+ray*mat3(viewMatrix);
    UV=uv;gl_Position=vec4(position.xy,1.,1.);
   }`
 }))
 sky.renderOrder=6;sky.frustumCulled=false
 scene.add(sky)
 const city=new T.Group()
 city.rotation.y=-heading
 scene.add(city)
 const rows=[],glints=[]
 const windowWall=surface(`
  vec3 norm=normalize(cross(dFdx(P),dFdy(P)));
  vec3 reflected=reflect(-V,norm);
  float id=tag.x,style=tag.y;
  vec2 uv=UV*tag.zw;
  vec2 pixel=max(fwidth(uv),vec2(.001));
  vec2 w=floor(uv)+vec2(id,31.);
  float pane=N(w+.5);
  float room=N(vec2(floor(w.x/4.),w.y)+.5);
  float floorTint=N(vec2(w.y,id+44.)+.5);
  float vertical=N(vec2(id,w.x)+.5);
  float lit=smoothstep(.63,.81,pane*.34+room*.38+floorTint*.28);
  vec2 bars=1.-smoothstep(vec2(.275,.235)-pixel*.45,vec2(.32,.27)+pixel*.45,abs(fract(uv)-.5));
  bars=mix(bars,vec2(.65,.54),smoothstep(.45,1.6,pixel));
  vec3 sky=mix(vec3(.009,.017,.044),vec3(.055,.077,.152),smoothstep(-.15,.41,reflected.y));
  vec3 col=sky*(.36+.46*vertical+.28*floorTint+.33*pane);
  col+=vec3(.011,.017,.023)*N(vec2(id,12.));
  float intensity=mix(lit*1.7,.17,smoothstep(.85,2.5,max(pixel.x,pixel.y)));
  vec3 hue=mix(vec3(1.,.696,.343),vec3(.46,.705,1.),smoothstep(.28,.77,vertical*.34+pane*.66));
  col+=hue*(intensity+.037+style*.069)*bars.x*bars.y*(.64+.75*room);
  if(style>.5){
    float lateral=min(UV.x,1.-UV.x);
    col+=vec3(.13,.119,.088)*smoothstep(.0,.13,lateral)*bars.y*.34;
    col+=vec3(.62,.715,.99)*(1.-smoothstep(.054,.082,lateral))*.73;
  }
  // The lower part of the far bank recedes into cool, humid air. Glazing
  // catches a subdued horizon reflection as the eye moves between floors.
  float bank=smoothstep(30.,49.,length(P.xz));
  float low=1.-smoothstep(-4.7,2.1,P.y);
  float haze=.41*smoothstep(37.,83.,length(P-cameraPosition))+.20*bank*low;
  float sheen=gauss((reflected.y-.067)*12.)*bars.x*bars.y;
  col+=vec3(.12,.10,.092)*sheen*(.23+.77*vertical)*(1.-lit);
  gl_FragColor=vec4(mix(col,vec3(.073,.107,.174),haze),1.);
 `,{},{
  vertexShader:`
   attribute vec4 tower;
   varying vec4 tag; varying vec2 UV; varying vec3 P;
   void main(){
    UV=uv;tag=tower;P=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
   }`
 },'varying vec4 tag;')
 function tower(x,z,w,h,d,y,a=0,style=0,taper=1){
   const g=new T.BoxGeometry(w,h,d)
   const tag=[],id=rand()*181
   const pos=g.attributes.position
   for(let j=0;j<pos.count;j++){
     if(pos.getY(j)>0)pos.setX(j,pos.getX(j)*taper)
     tag.push(id,style,w*(style?13:8),h*(style?5:4))
   }
   g.setAttribute('tower',new T.Float32BufferAttribute(tag,4))
   g.rotateY(a);g.translate(x,y,z);rows.push(g)
 }
 const warm=new T.Color(2.5,1.59,.82),cold=new T.Color(1.35,1.95,3.1)
 const glint=(geo,x,y,z,colour=warm)=>{
   const g=geo.translate(x,y,z)
   const colors=[]
   for(let j=0;j<g.attributes.position.count;j++)colors.push(colour.r,colour.g,colour.b)
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   glints.push(g)
 }
 const line=(x,y,z,w,h,d,color)=>glint(new T.BoxGeometry(w,h,d),x,y,z,color)
 const dot=(x,y,z,r,col)=>glint(new T.OctahedronGeometry(r),x,y,z,col)
 for(const [radius,size] of [[40,2.28],[48,1.82]]) {
   for(let a=-PI;a<PI;a+=range(.93,1.42)*size/radius){
     const r=radius+range(-1,1)
     const prominent=a<-.24&&a>-.79
     const x=sin(a)*r,z=-cos(a)*r
     const w=range(.49,1.2)*size,d=range(.51,.94)*size
     const angle=range(-.2,.21)-a
     const top=range(-3,prominent?5.5:3.4)-(a>-.21&&a<.47?4.3:0)
     if(top< -4.51)continue
     const h=top+12
     tower(x,z,w,h,d,top-h/2,angle,0,range(.81,1.04))
     if(rand()<.45){
       tower(x,z,w*.58,.58,d*.62,top+.29,angle)
       dot(x,top+.59,z,.042,cold)
     }
   }
 }
 // Marina Bay silhouette: three tapered towers, ribs and amber sky deck.
 for(let i=-1;i<=1;i++){
   tower(i*2.33,-32,2.02,8.63,1.9,-.96,0,1,.83)
   line(i*2.33,2.7,-30.99,1.84,.038,.038,cold)
 }
 const deck=new T.CylinderGeometry(1,1,.41,48).scale(5.68,1,1.33)
 const boat=deck.attributes.position
 for(let i=0;i<boat.count;i++){
   const k=boat.getX(i)/5.68
   boat.setY(i,boat.getY(i)+.22*k*k)
   if(boat.getY(i)<.1)boat.setX(i,boat.getX(i)*.90)
 }
 const hull=new T.Mesh(deck,new T.MeshBasicMaterial({color:0x3d4248}))
 hull.position.set(-.22,3.51,-32);city.add(hull)
 for(let i=0;i<83;i++){
   const a=PI*i/82
   dot(cos(a)*5.54-.22,3.74+.22*cos(a)**2,-32+1.31*sin(a),range(.023,.059),rand()>.8?cold:warm)
 }
 const wheel=new T.Mesh(new T.TorusGeometry(2.23,.039,5,66),new T.MeshBasicMaterial({color:0xa8c2ed}))
 wheel.position.set(10.72,.02,-36);city.add(wheel)
 for(let i=0;i<28;i++){
   const a=i*PI/14
   dot(10.72+cos(a)*2.23,sin(a)*2.23,-36,.082,cold)
   glint(new T.BoxGeometry(.016,2.22,.016).rotateZ(a-PI/2),10.72+cos(a)*1.11,sin(a)*1.11,-36,new T.Color(.14,.22,.45))
 }
 for(const s of [-1,1])glint(new T.BoxGeometry(.127,4.8,.137).rotateZ(s*.22),10.72+s*.51,-2.26,-36,cold)
 for(let i=0;i<139;i++){
   const x=range(-39,39),z=-29+range(-.6,.6)
   line(x,-4.6+rand()*.38,z,range(.04,.26),.052,.035,rand()>.35?warm:cold)
 }
 function group(geos,m){
   const mesh=new T.Mesh(mergeGeometries(geos.map(g=>g.index?g.toNonIndexed():g)),m)
   city.add(mesh)
   geos.forEach(g=>g.dispose())
 }
 group(rows,windowWall)
 group(glints,new T.MeshBasicMaterial({vertexColors:true}))
 const bay=new T.Mesh(new T.CircleGeometry(72,72).rotateX(-PI/2),surface(`
   vec2 p=P.xz;
   float t=clock*.16;
   float r=N(p*vec2(1.,21.)-t);
   vec2 d=normalize(V.xz);
   float beam=N(vec2(5.,d.x*223.+r*.84));
   float glare=pow(beam,6.)*smoothstep(.08,.78,r);
   vec3 col=vec3(.012,.032,.078)*(.47+r);
   col+=mix(vec3(1.,.583,.23),vec3(.56,.83,1.),smoothstep(.45,.62,beam))*glare*.49;
   col+=vec3(.032,.046,.075)*smoothstep(19.,56.,length(p));
   gl_FragColor=vec4(col,1.);
 `))
 bay.position.y=-4.75
 city.add(bay)
}
