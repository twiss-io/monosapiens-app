import * as T from 'three'
import { time } from './surfaces.js'

// A spray branches from a real olive shoot. Its four-lobed corollas are
// individually folded around pollen-coloured centres, even at arm's length.
function flowerSprays(shoots) {
  let seed=31047, first=0
  const boundaries=[]
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  const {sin,cos,PI}=Math
  const up=new T.Vector3(0,1,0)
  const leaf=new T.Color(0x889244),pollen=new T.Color(0xf4b243)
  const ivory=new T.Color(0xfff6df),honey=new T.Color(0xffcb7d)
  const coords=[],colours=[],centres=[],indices=[]
  let stage
  function point(p,colour,origin,delay) {
    coords.push(p.x,p.y,p.z)
    colours.push(colour.r,colour.g,colour.b)
    centres.push(origin.x,origin.y,origin.z,stage*2+delay)
    return coords.length/3-1
  }
  function stem(a,b) {
    const side=up.clone().cross(b.clone().sub(a)).setLength(.0031)
    const i=point(a.clone().sub(side),leaf,a,-.1)
    point(a.clone().add(side),leaf,a,-.1)
    point(b,leaf,b,-.1)
    indices.push(i,i+1,i+2)
  }
  function blossom(p,normal,radius,delay) {
    const radial=normal.clone().cross(up).normalize()
    const lateral=normal.clone().cross(radial)
    const cant=.26+.44*random()
    const phase=random()*PI
    const throat=p.clone().addScaledVector(normal,.23*radius)
    for(let j=0;j<4;j++){
      const phi=phase+j*PI/2
      const axis=radial.clone().multiplyScalar(cos(phi)).addScaledVector(lateral,sin(phi))
      const cross=axis.clone().cross(normal)
      const petal=ivory.clone().lerp(honey,.28*random())
      const len=radius*(.85+.26*random())
      const base=point(p,pollen,p,delay)
      const mid=point(throat,honey,p,delay)
      const fold=cant+.16*random()
      for(let k=0;k<=7;k++){
        const theta=k*PI*2/7
        const x=.56+.47*cos(theta),z=.42*sin(theta)
        const lift=.14+x*fold+z*z*.68-.27*x*x*x
        const tip=p.clone().addScaledVector(axis,x*len).addScaledVector(cross,z*len).addScaledVector(normal,lift*len)
        const n=point(tip,petal.clone().multiplyScalar(.54+.52*x),p,delay)
        if(k)indices.push(mid,n,n-1)
        if(k===3)indices.push(base,n,n-1)
      }
    }
  }
  // Use a separate random stream so the original tree, light gaps and
  // ground cover are identical whether a milestone is active or not.
  const chosen=shoots.filter(()=>random()<.35)
  for(stage=0;stage<2;stage++){
    for(let i=0;i<chosen.length;i++){
      if((i%3===0)!==(stage===0))continue
      const {tip,growth,shade}=chosen[i]
      const outward=new T.Vector3(tip.x,random()*1.8-1.35,tip.z).normalize()
      const axis=growth.clone().lerp(outward,.54).normalize()
      const side=axis.clone().cross(up).normalize(),across=side.clone().cross(axis)
      const head=tip.clone().addScaledVector(axis,.118+.092*random())
      const count=4+Math.floor(random()*4)
      const radius=.036+.016*random()+.006*shade
      const delay=.28*random()+.52*(tip.y-1.9)/3.4
      let joint=tip
      for(let k=0;k<count;k++){
        const t=k/(count-1)
        const phi=k*2.4+.34*random()
        const fan=side.clone().multiplyScalar(cos(phi)).addScaledVector(across,sin(phi))
        const root=tip.clone().lerp(head,.58+.42*t)
        const centre=root.clone().addScaledVector(fan,.073*(1.-t*t))
        const dir=axis.clone().lerp(fan,.72*(1.-t*t)).normalize()
        stem(joint,root)
        if(k<count-1)stem(root,centre)
        blossom(centre,dir,radius*(.81+.31*random()),delay+.13*t)
        joint=root
      }
      if(stage===0)boundaries.push(indices.length)
    }
    if(stage===0)first=indices.length
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geometry.setAttribute('flower',new T.Float32BufferAttribute(centres,4))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return {geometry,first,boundaries}
}

// Create the blossom buffer only on the first occasion. Both densities
// share the same draw and the tree's wind field in the shadow and colour passes.
export function oliveBloom(tree,shoots,sway) {
  let mesh,first,boundaries,level=0
  const starts={value:new T.Vector2(-10,-10)}
  function create(){
    const sprays=flowerSprays(shoots)
    first=sprays.first
    boundaries=sprays.boundaries
    mesh=new T.Mesh(sprays.geometry,new T.MeshStandardMaterial({
      vertexColors:true,side:T.DoubleSide,roughness:.78
    }))
    mesh.name='Olive blossom'
    mesh.raycast=()=>{}
    mesh.receiveShadow=true
    mesh.castShadow=true
    sway(mesh,false,false)
    for(const mat of [mesh.material,mesh.customDepthMaterial]){
      const breeze=mat.onBeforeCompile
      mat.customProgramCacheKey=()=>'olive-petals'
      mat.onBeforeCompile=shader=>{
        breeze(shader)
        shader.uniforms.bloomStart=starts
        shader.vertexShader='attribute vec4 flower; uniform vec2 bloomStart;\n'+shader.vertexShader.replace(
          '#include <begin_vertex>',`
            #include <begin_vertex>
            float season=flower.w<1.5?bloomStart.x:bloomStart.y;
            float offset=flower.w-(flower.w<1.5?0.:2.);
            float progress=smoothstep(0.,1.08,treeTime-season-offset);
            transformed=mix(flower.xyz,position,progress);
          `)
        if(mat===mesh.material)shader.fragmentShader=shader.fragmentShader.replace(
          '#include <opaque_fragment>',`
            outgoingLight=outgoingLight*.64+diffuseColor.rgb*vec3(.69,.57,.39);
            #include <opaque_fragment>
          `)
      }
    }
    tree.add(mesh)
  }
  return (next,reduced=false)=>{
    if(next>0&&!mesh)create()
    if(!mesh)return
    mesh.visible=next>0
    const end=next>0&&next<1?boundaries[Math.ceil(next*boundaries.length)-1]:first
    mesh.geometry.setDrawRange(0,next<=1?end||0:mesh.geometry.index.count)
    if(reduced)starts.value.set(-10,-10)
    else {
      if(!level&&next)starts.value.x=time.value
      if(level<2&&next===2)starts.value.y=time.value+.23
    }
    level=next
  }
}
