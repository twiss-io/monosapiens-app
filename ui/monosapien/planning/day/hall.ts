import * as THREE from 'three';

// Six bays. Nothing here lights the other rooms or covers the centre of the walk.
// The stone backing, all the metalwork and the motes each take one draw call.
export function hall(scene:THREE.Scene){
 const spring=3.6,radius=4.8,end=-14,start=13,edge=.22;
 const first=end+edge,span=(start-end-2*edge)/6;
 const structure=new THREE.Group();
 structure.name='Gallery · vaulted passage';
 scene.add(structure);

 // Each station is a unit radial direction and the height of its centre.
 // Straight piers continue into the barrel without a seam at the spring line.
 const stations:number[][]=[];
 const heights=[0,.19,.48,1.16,1.85,2.55,3.18,3.43,spring];
 for(const h of heights)stations.push([-1,0,h]);
 for(let i=1;i<=44;i++){
  const a=Math.PI*i/44;
  stations.push([-Math.cos(a),Math.sin(a),spring])
 }
 for(const h of heights.slice(0,-1).reverse())stations.push([1,0,h]);

 // Sweep a series of cross-sections into a single indexed mesh.
 const xyz:number[]=[],col:number[]=[],ix:number[]=[];
 const colour=new THREE.Color();
 function vertex(x:number,y:number,z:number,light:number,gold=0){
  const l=light/255;
  colour.setRGB(l*(.99+.01*gold),l*(.988-.155*gold),l*(1-.38*gold),THREE.SRGBColorSpace);
  xyz.push(x,y,z);col.push(colour.r,colour.g,colour.b)
 }
 function connect(base:number,rows:number,cols:number){
  for(let i=0;i<rows-1;i++)for(let k=0;k<cols-1;k++){
   const n=base+i*cols+k;
   ix.push(n,n+1,n+cols,n+1,n+1+cols,n+cols)
  }
 }
 function geometry(){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setIndex(ix.slice());
  xyz.length=col.length=ix.length=0;
  return g
 }
 for(const z of [end,start])for(const [x,y,h] of stations)vertex(radius*x,h+radius*y,z,0);
 connect(0,2,stations.length);
 const stone=new THREE.Mesh(geometry(),new THREE.ShaderMaterial({
  side:THREE.DoubleSide,fog:true,
  uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),origin:{value:first},bay:{value:span}},
  vertexShader:/* glsl */`
  varying vec3 p;
  #include <fog_pars_vertex>
  void main(){
   p=position;
   vec4 mvPosition=modelViewMatrix*vec4(position,1.);
   gl_Position=projectionMatrix*mvPosition;
   #include <fog_vertex>
  }
  `,
  fragmentShader:/* glsl */`
   varying vec3 p;
   uniform float origin, bay;
   #include <fog_pars_fragment>
   void main(){
    vec3 pearl=vec3(.965,.968,1.), amber=vec3(1.,.808,.593);
    float y=p.y;
    float centre=abs(mod(p.z-origin,bay)-.5*bay);
    float pier=max(.5*bay-centre,0.);
    float ceiling=smoothstep(3.45,3.74,y);
    // The finer grooves fade out under minification. The large ribs
    // have their own geometry, including real shadows in the reveals.
    float cycles=centre*(36./bay);
    float relief=1.-smoothstep(.22,.70,fwidth(p.z)*(36./bay));
    float groove=.5+.5*cos(cycles*6.2831853);
    float veins=mix(.58,.12+.74*groove+.24*pow(groove,5.),relief);
    float h=max(abs(y-2.14)-.69,0.);
    float lamp=length(vec2(centre,h*.74));
    float crown=abs(p.x);
    float vault=exp(-1.4*abs(y-6.82));
    float ground=exp(-2.67*abs(y-.15));
    float cove=exp(-2.8*abs(y-3.50));
    float patina=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
    vec3 c=vec3(.064,.063,.067)+pearl*(.040*veins+.013*ceiling);
    c+=amber*(.185*exp(-2.1*lamp)+.34*exp(-8.*lamp))*(.44+.75*veins);
    c+=amber*(.109*ground+.068*cove)*(1.+veins);
    c+=pearl*(.095*vault+.035*exp(-1.5*crown))*(.58+veins);
    c+=amber*ceiling*.060*exp(-2.7*centre);
    c*=.33+.67*smoothstep(.095,.39,pier);
    float joints=abs(mod(p.z-origin+bay/12.,bay/6.)-bay/12.);
    c*=1.-.44*exp(-28.*joints);
    c+=patina*.013;
    gl_FragColor=sRGBTransferEOTF(vec4(max(c,vec3(0.)),1.));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }
 `
 }));
 stone.name='Fluted basalt · recessed light';
 structure.add(stone);

 // Profiles run rear to front: axial offset, depth, brightness, champagne tint.
 // A narrow polished arris catches light on the face of each projecting rib.
 const arch=[
  [-.214,0,17],[-.19,.07,42],[-.155,.09,108],[-.128,.09,45],
  [-.116,.073,15],[-.084,.175,47],[-.067,.218,64],[-.04,.232,39],
  [.042,.232,61],[.059,.229,104],[.068,.221,148],[.082,.178,51],
  [.125,.099,24],[.141,.084,100],[.155,.084,160,.76],[.166,.084,145,.76],
  [.177,.064,42],[.187,.062,21],[.213,0,12]
 ];
 const fin=[[-.034,0,16],[-.018,.047,37],[.006,.054,43],[.014,.053,90],[.035,0,21]];
 function rib(z:number,profile:number[][]){
  const base=xyz.length/3;
  for(const [dz,depth,intensity,tint=0] of profile){
   for(const [x,y,h] of stations){
    const r=radius-depth;
    // Baked glints at the cove, the feet and the two shoulders of the arch.
    const lit=.40+.28*y+.50*Math.exp(-((h+r*y-3.46)**2)/.26)
     +.52*Math.exp(-((y-.70)**2)/.022)+.45*Math.exp(-((h-.2)**2)/.11)
     +.21*Math.exp(-((h-2.1)**2)/.85);
    vertex(r*x,h+r*y,z+dz,lit*intensity,tint)
   }
  }
  connect(base,profile.length,stations.length)
 }
 for(let j=0;j<=6;j++){
  const z=first+span*j;
  rib(z,arch);
  if(j<6)for(const k of [1,2,4,5])rib(z+span*k/6,fin)
 }

 for(const sign of [-1,1]){
  // Recessed low wall wash and a fine bevel where the vault springs.
  for(const profile of [
   [[0,.085,14],[.12,.085,28],[.13,.055,87],[.15,.055,181],[.176,.05,200],
    [.18,.102,61],[.255,.102,32],[.274,.087,86],[.28,0,28]],
   [[3.39,0,20],[3.425,.06,60],[3.455,.082,29],[3.484,.082,96],
    [3.49,.02,155],[3.51,.02,120],[3.53,0,20]]
  ]){
   const base=xyz.length/3;
   for(const z of [end,start])for(const [h,d,i] of profile)vertex(sign*(radius-d),h,z,i,i>100?.9:.1);
   connect(base,2,profile.length)
  }

  // Bronze reveals around a slim frosted light. The wall wash behind it
  // is part of the shell shader, so it remains correctly occluded.
  for(let j=0;j<6;j++){
   const z=first+(j+.5)*span,base=xyz.length/3;
   const shape=[[-.108,0,33],[-.09,.043,119],[-.086,.058,53],[-.04,.058,34],
    [-.025,.083,186],[-.012,.093,248],[.012,.093,248],[.025,.083,186],
    [.04,.058,29],[.086,.058,50],[.09,.043,144],[.108,0,28]];
   const levels=[[1.24,0,.18],[1.28,1,.3],[1.4,1,.45],[1.42,1,.88],
    [2.14,1,1],[2.86,1,.9],[2.88,1,.43],[3.0,1,.32],[3.04,0,.2]];
   for(const [h,scale,f] of levels)for(const [dz,d,i] of shape)
    vertex(sign*(radius-scale*d),h,z+dz,i*f,.84);
   connect(base,levels.length,shape.length)
  }
 }
 const metal=new THREE.Mesh(geometry(),new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
 metal.name='Platinum ribs · gallery sconces';
 structure.add(metal);

 // A few motes only in the light, beyond the camera's walking space.
 let seed=5358;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const dust=new THREE.BufferGeometry(),positions:number[]=[],phases:number[]=[];
 for(let i=0;i<126;i++){
  const side=random()<.5?-1:1;
  const high=i%4===0;
  positions.push(high?(random()-.5)*6.5:side*(4.04+random()*.39),
   high?4.72+random()*1.95:.56+random()*3.65,
   first+(Math.floor(random()*6)+.5)*span+(random()-.5)*2.4);
  phases.push(random()*6.28)
 }
 dust.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 dust.setAttribute('phase',new THREE.Float32BufferAttribute(phases,1));
 const time={value:0};
 const motes=new THREE.Points(dust,new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{time},
  vertexShader:/* glsl */`
   attribute float phase;
   uniform float time;
   varying float power;
   void main(){
    float a=phase+time*.34;
    vec3 at=position+vec3(.044*sin(a),.13*cos(a*.72),.07*sin(a*1.2));
    vec4 mv=modelViewMatrix*vec4(at,1.);
    power=(.17+.15*sin(a))*(1.-smoothstep(8.,22.,-mv.z));
    gl_Position=projectionMatrix*mv;
    gl_PointSize=clamp(20./max(1.,-mv.z),1.75,4.);
   }
  `,
  fragmentShader:/* glsl */`
   varying float power;
   void main(){
    vec2 q=gl_PointCoord-.5;
    gl_FragColor=vec4(1.,.86,.65,power*exp(-14.*dot(q,q)));
   }
  `
 }));
 motes.name='Dust in the light';
 structure.add(motes);
 return (elapsedSec:number)=>{time.value=elapsedSec}
}
