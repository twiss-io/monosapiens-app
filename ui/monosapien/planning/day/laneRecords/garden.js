import * as T from 'three'
import { time } from './surfaces.js'

// Two batches for the whole garden, in local metres measured from the surface of the pool.
export function plantGarden(parent) {
  const garden = new T.Group()
  garden.name = 'Sanctuary garden'
  const { sin, cos, PI, max, min, floor, pow } = Math
  let seed = 584917
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const between = (a,b) => a + (b-a)*random()
  const TAU = 2*PI
  const V = (x,y,z) => new T.Vector3(x,y,z)
  const shift = (p,a,r,h) => V(p.x+r*cos(a),p.y+h,p.z+r*sin(a))
  const tone = (a,b,t) => new T.Color(a).lerp(new T.Color(b),t)

  function batch() {
    const pos=[], color=[], data=[], index=[]
    return {
      point(p,c,f=0,g=0) {
        pos.push(p.x,p.y,p.z)
        color.push(c.r,c.g,c.b)
        data.push(f,g)
        return pos.length / 3 - 1
      },
      triangle(a,b,c) { index.push(a,b,c) },
      join(a,b,c,d) { index.push(a,b,c, b,d,c) },
      build(name,material) {
        const geo = new T.BufferGeometry()
        geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
        geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
        geo.setAttribute('uv',new T.Float32BufferAttribute(data,2))
        geo.setIndex(index)
        geo.computeVertexNormals()
        const m = new T.Mesh(geo,material)
        m.name = name
        m.receiveShadow = true
        garden.add(m)
      }
    }
  }
  const ground = batch(), foliage = batch()
  const stones = []

  // Weathered granite. Each slab is cut on a different bias and chipped along its edges.
  function stone(x,z,w,d,h,y=-.12) {
    const base = tone('#424239','#847c6e',random())
    const lean = between(-.3,.3), phase = between(0,TAU)
    const sides = w>.5 ? 19 : 13
    const edge=.68+.105*cos(phase)
    const rings = [[0,.79],[.28,1],[.49,.94],[edge,.91],[edge+.1,.79],[.95,.61],[.98,.26]]
    const cap = between(.27,.69)
    stones.push({x,z,w,d})
    let prev
    for (const [t,size] of rings) {
      let start
      for (let j=0;j<sides;j++) {
        const a=TAU*j/sides+phase
        const squareness=pow(cos(a-phase)**4+sin(a-phase)**4,-.225)
        const r=size*squareness*(.93+.11*sin(3*a+phase)+.09*sin(5*a)+between(-.081,.082))
        const p=V(x+w*(cos(a)*r+lean*t),y+h*(t+size*(.19*cos(a+phase)+between(-.055,.055))),z+d*sin(a)*r)
        const c=base.clone().multiplyScalar(.28+.8*t+between(-.13,.12))
        const v=ground.point(p,c,cap*t*t+.065*cos(a*4),1)
        if(!j) start=v
        if(prev!==undefined) {
          const n=(j+1)%sides
          ground.join(prev+j,start+j,prev+n,start+n)
        }
      }
      prev=start
    }
    const peak=ground.point(V(x+lean*w,y+h,z),base,cap,1)
    for(let j=0;j<sides;j++) ground.triangle(prev+j,peak,prev+(j+1)%sides)
  }

  function grass(root,scale) {
    const age=random()
    for(let j=0;j<20;j++) {
      const a=j*2.4+random(), reach=between(.13,.49)*scale
      const height=between(.2,.52)*scale-.23*reach
      const width=between(.008,.021)*scale
      const base=shift(root,a,.23*reach,0)
      const color=tone('#476c36','#bfc966',.62*age+.38*random())
      let last
      for(let k=0;k<=4;k++) {
        const f=k/4
        const p=shift(base,a,reach*f*f,height*(1.75*f-.75*f*f)-.55*reach*f*f*f)
        const c=color.clone().multiplyScalar(.16+.98*f)
        if(k===4) {
          foliage.triangle(last,last+1,foliage.point(p,c,height))
        } else {
          const w=width*(1-f*f)
          const v=foliage.point(shift(p,a+PI/2,w,0),c,height*f*f)
          foliage.point(shift(p,a-PI/2,w,0),c.clone().multiplyScalar(.58),height*f*f)
          if(k) foliage.join(last,last+1,v,v+1)
          last=v
        }
      }
    }
  }

  function fern(root,scale) {
    const phase=random()*TAU
    for(let j=0;j<6;j++) {
      const a=phase+j*2.4, length=between(.42,.75)*scale
      const height=between(.25,.58)*scale
      const stem=t=>shift(root,a,length*t,height*(2*t-1.42*t*t))
      const green=tone('#40662b','#a8c856',random())
      let prev
      for(let n=0;n<=12;n++) {
        const t=n/12, p=stem(t)
        const color=green.clone().multiplyScalar(.48+.77*t)
        const v=foliage.point(shift(p,a+PI/2,.004,0),color,t*height)
        foliage.point(shift(p,a-PI/2,.004,0),color,t*height)
        if(n) foliage.join(prev,prev+1,v,v+1)
        prev=v
        if(n<2) continue
        const w=length*(.035+.212*sin(PI*t))
        for(const side of [-1,1]) {
          const dir=a+side*(1.41-.58*t)
          const mid=shift(p,dir,w*.59,w*.19)
          const tip=shift(p,dir,w,w*.055)
          const u=foliage.point(shift(mid,a,.21*w,0),color,t*height)
          foliage.point(shift(mid,a,-.21*w,-.12*w),color.clone().multiplyScalar(.54),t*height)
          foliage.point(tip,color.clone().multiplyScalar(1.3),t*height)
          foliage.join(v,u,u+1,u+2)
        }
      }
    }
  }

  function bloom(root,scale) {
    const stem = new T.Color('#899450')
    for(let k=0;k<5;k++) {
      const a=TAU*random(), h=between(.2,.43)*scale, p=shift(root,a,between(.03,.19),h)
      const u=foliage.point(root,stem)
      foliage.point(shift(root,a+PI/2,.004,0),stem)
      foliage.point(p,stem,h)
      foliage.point(shift(p,a+PI/2,.004,0),stem,h)
      foliage.join(u,u+1,u+2,u+3)
      const hub=foliage.point(p,new T.Color('#ffda85'),h)
      for(let j=0;j<5;j++) {
        const dir=a+j*TAU/5, c=tone('#e9e4ce','#fffef4',random())
        const l=foliage.point(shift(p,dir-.56,.014,.006),c,h)
        foliage.point(shift(p,dir+.56,.014,.006),c,h)
        foliage.point(shift(p,dir,.022,.013),c,h)
        foliage.join(hub,l,l+1,l+2)
      }
    }
  }

  // The planting samples the same surface function as the mesh, including its irregular rim.
  function mound(x,z,w,d,h,count,main=false) {
    const phase=random()*TAU
    const sides=main?52:26, rows=main?11:6
    const point=(a,t)=>{
      const r=t*(1+.064*sin(a*5+phase)+.045*sin(3*a)+.026*cos(9*a))
      const y=h-(h+.11)*pow(t,3.3)+t*(.071*sin(a*4+phase)+.038*cos(a*7+12*t)+.045*sin(a*11-17*t))
      return V(x+w*cos(a)*r,y,z+d*sin(a)*r)
    }
    const center=ground.point(V(x,h,z),new T.Color('#546834'),1)
    let prev
    for(let k=1;k<=rows;k++) {
      let start
      for(let j=0;j<sides;j++) {
        const t=k/rows, p=point(TAU*j/sides,t)
        const color=tone('#475b2a','#a2b454',random()).multiplyScalar(.58+.49*sin(PI*t))
        const v=ground.point(p,color,1)
        if(!j) start=v
        const n=(j+1)%sides
        if(k>1) ground.join(prev+j,prev+n,v,start+n)
        else ground.triangle(center,start+n,v)
      }
      prev=start
    }
    for(let j=0;j<count;j++) {
      const p=point(random()*TAU,between(main ? .27 : .1,.86))
      if(stones.some(s=>((p.x-s.x)/s.w)**2+((p.z-s.z)/s.d)**2<.70)) continue
      p.y-=.047
      const size=between(.68,1.31)
      if(j%5===1) fern(p,size)
      else if(j%8===0) bloom(p,size)
      else grass(p,size*(j%3 ? .78 : .51))
    }
    // Small, uneven tufts catch the grazing light around the roots and water's edge.
    const previousSeed=seed
    for(let j=0;j<(main?228:14);j++) {
      const a=random()*TAU, r=between(.23,.9)
      const height=between(.058,.127)
      const shade=tone('#809738','#d9d873',random())
      for(let k=0;k<10;k++){
        const p=point(a+between(-.046,.046),r+between(-.034,.034))
        p.y-=.034
        const dir=TAU*random()
        const u=foliage.point(p,new T.Color('#384321'))
        foliage.point(shift(p,dir+.9,.021,0),shade.clone().multiplyScalar(.31))
        foliage.point(shift(p,dir,.036,height*between(.69,1.31)),shade,.038)
        foliage.triangle(u,u+1,u+2)
      }
    }
    seed=previousSeed
  }

  stone(-4.85,-19.57,.58,.53,1.04)
  stone(-4.26,-18.98,.49,.39,.51)
  stone(-2.28,-19.63,.46,.55,.72)
  stone(-2.07,-20.25,.38,.38,.44)
  stone(-3.55,-18.73,.36,.32,.35)
  stone(-4.19,-21.96,.71,.43,.73)
  for(let j=0;j<12;j++){
    const a=j*TAU/12
    stone(-3.63+2.05*cos(a),-20.45+1.8*sin(a),between(.14,.31),between(.16,.32),between(.21,.36))
  }
  mound(-3.63,-20.45,2.12,1.86,.43,127,true)
  for(const side of [-1,1]) {
    for(let j=0;j<12;j++)
      stone(side*between(6.47,7.35),-13.5-j*1.11,between(.32,.67),between(.36,.81),between(.32,1.14))
    for(let j=0;j<6;j++)
      mound(7.45*side,-14.3-j*2.18,between(.86,1.06),1.62,between(.24,.52),21)
    const x=side<0?-4.95:5.55
    for(let j=0;j<5;j++)
      stone(x+between(-.84,.84),-24.1-j*.57,between(.27,.54),between(.34,.73),between(.37,.86))
    mound(x,-25.31,1.18,1.52,.36,26)
  }

  // Layered irregular mineral grain, lichen and the darker capillary band at the waterline.
  const noise=new T.DataTexture(Uint8Array.from({length:256*256},()=>floor(random()*256)),256,256,T.RedFormat)
  noise.wrapS=noise.wrapT=T.RepeatWrapping
  noise.magFilter=T.LinearFilter
  noise.minFilter=T.LinearFilter
  noise.needsUpdate=true
  const rock=new T.MeshStandardMaterial({vertexColors:true,roughness:.93})
  rock.onBeforeCompile=shader=>{
    shader.uniforms.gardenGrain={value:noise}
    shader.vertexShader='varying vec3 gardenP; varying vec2 gardenInfo;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n gardenP=position; gardenInfo=uv;')
    shader.fragmentShader=`
      varying vec3 gardenP;
      varying vec2 gardenInfo;
      uniform sampler2D gardenGrain;
      float grain(vec3 p){
        vec2 uv=(p.xy+vec2(37.,71.)*floor(p.z)+.5)/256.;
        return mix(texture2D(gardenGrain,uv).r,texture2D(gardenGrain,uv+vec2(37.,71.)/256.).r,fract(p.z));
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 q=gardenP;
      float grit=grain(q*126.);
      float coarse=grain(q*31.);
      float patches=.39*grain(q*5.)+.25*grain(q*15.)+.22*coarse+.14*grit;
      float seams=grain(vec3(q.x,q.y*3.7+q.z*.39,q.z)*10.+patches*1.7);
      float velvet=smoothstep(.72,.84,patches+gardenInfo.x+.11*coarse);
      float fissure=smoothstep(.43,.51,seams)*(1.-smoothstep(.51,.54,seams));
      vec3 lichen=mix(vec3(.021,.041,.007),vec3(.34,.42,.078),smoothstep(.3,.74,patches));
      vec3 mineral=diffuseColor.rgb*(.65+.62*seams-.43*fissure)+.065*smoothstep(.74,.87,coarse);
      diffuseColor.rgb=mix(mineral,mix(diffuseColor.rgb*1.1,lichen,.54+.46*gardenInfo.y),velvet);
      diffuseColor.rgb*=clamp(-.45+1.05*patches+.89*grit+.99*coarse,.14,1.9);
      diffuseColor.rgb*=.27+.73*smoothstep(.015,.29,q.y+patches*.075);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 gradX=dFdx(-vViewPosition), gradY=dFdy(-vViewPosition);
      vec3 facet=normalize(cross(gradX,gradY));
      normal=normalize(mix(normal,facet,.32*gardenInfo.y*(1.-velvet)));
      float relief=.006*grit+.015*coarse+.008*patches-.007*fissure*(1.-velvet);
      vec3 bx=cross(gradY,normal), by=cross(normal,gradX);
      vec3 slope=(dFdx(relief)*bx+dFdy(relief)*by)/max(.000001,dot(gradX,bx));
      normal=normalize(normal-clamp(slope,vec3(-.56),vec3(.56)));
    `)
  }
  const leaf=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  leaf.onBeforeCompile=shader=>{
    shader.uniforms.gardenClock=time
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*.23;
      #include <opaque_fragment>
    `)
    shader.vertexShader='uniform float gardenClock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float breeze=sin(gardenClock*1.4+position.z*1.7+position.x);
      transformed.x+=uv.x*(.035*breeze+.012*sin(gardenClock*2.8+position.x*3.));
      transformed.z+=uv.x*.017*breeze;
    `)
  }
  ground.build('Moss and river stones',rock)
  foliage.build('Sedges, ferns and pearl flowers',leaf)
  parent.add(garden)
  return garden
}
