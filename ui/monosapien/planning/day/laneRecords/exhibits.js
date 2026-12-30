import * as T from 'three'

// A continuous mitred section, from the rear backing through the cut crystal to the brass lip.
// Each row is [inset, depth, corner cut, reflected tint].
const section = [
  [.057, -.151, .046, '#40362c'], [.057, -.112, .046, '#937454'],
  [.015, -.112, .064, '#d5b997'], [0, -.095, .071, '#f8e8d3'],
  [0, .019, .071, '#675d52'], [.004, .025, .069, '#fff4dc'],
  [.009, .030, .064, '#fbebcd'], [.043, .055, .044, '#776b5d'],
  [.047, .058, .039, '#fff6e6'], [.051, .058, .037, '#a09687'],
  [.069, .051, .024, '#483e34'], [.075, .045, .021, '#ffebc6'],
  [.080, .044, .017, '#83613f'], [.086, .048, .012, '#e6bc81'],
  [.091, .049, .009, '#f9daa6'], [.101, .049, .003, '#b18656'],
  [.107, .044, .002, '#67472f'], [.107, -.001, .002, '#b8996b']
]

export function moulding(w, h, material) {
  const vertices = [], tones = [], index = []
  section.forEach(([inset, z, cut, tint], n) => {
    const x = w / 2 - inset, y = h / 2 - inset
    const a = x - cut, b = y - cut
    const tone = new T.Color(tint)
    const ring = [[a,y],[-a,y],[-x,b],[-x,-b],[-a,-y],[a,-y],[x,-b],[x,b]]
    ring.forEach(([px, py], j) => {
      vertices.push(px, py, z)
      tones.push(tone.r, tone.g, tone.b)
      if (n === 0) return
      const u = 8 * (n - 1) + j, v = 8 * (n - 1) + (j + 1) % 8
      index.push(u, v, u + 8, v, v + 8, u + 8)
    })
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('tint', new T.Float32BufferAttribute(tones, 3))
  geo.setIndex(index)
  return new T.Mesh(geo, material)
}

export function crystalMaterial() {
  // The facets pick up moving reflections of the overhead light and the warm gallery floor.
  return new T.ShaderMaterial({
    toneMapped: false,
    vertexShader: `
      attribute vec3 tint;
      varying vec3 pigment, p, eye;
      void main(){
        pigment=tint;
        p=position;
        eye=(vec4(-modelViewMatrix[3].xyz,0.)*modelViewMatrix).xyz-position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 pigment, p, eye;
      float bloom(float d, float width){ return exp(-abs(d)/width); }
      void main(){
        vec3 N=normalize(cross(dFdx(p),dFdy(p)));
        vec3 V=normalize(eye);
        vec3 R=reflect(-V,N);
        float side=smoothstep(.08,.39,abs(N.x)-abs(N.y));
        float path=mix(p.x+.26*V.x,p.y+.33*V.y,side);
        float corner=smoothstep(.03,.2,abs(N.x*N.y));
        float band=bloom(path,.16)+.75*bloom(path,.033);
        float streak=bloom(R.y-.24*R.x-.41,.048)+.42*bloom(R.y-.18*R.x+.37,.076);
        float reflectivity=.57+.21*R.y+.27*abs(R.z)+.32*corner;
        vec3 color=pigment*reflectivity+vec3(1.,.72,.43)*(band*.64+.37*streak+.19*corner);
        color+=vec3(.16,.13,.105)*pow(1.-max(dot(V,N),0.),4.);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  })
}

export function contactShadow(w, h) {
  // Follow the actual wall curvature so the soft footprint holds up at glancing angles.
  const plane = new T.PlaneGeometry(w + 1.24, h + 1.24, 32, 1)
  const pos = plane.attributes.position, r = 6.385
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    pos.setZ(i, 6.11 - Math.sqrt(r*r - x*x))
  }
  return new T.Mesh(plane, new T.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { halfSize: { value: new T.Vector2(w / 2, h / 2) }, contact: {value:1} },
    vertexShader: `
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform vec2 halfSize;
      uniform float contact;
      varying vec2 p;
      float shade(float drop, float spread){
        vec2 q=abs(p+vec2(0.,drop))-halfSize+.084;
        float d=length(max(q,vec2(0.)))+min(max(q.x,q.y),0.)-.084;
        return 1.-smoothstep(-spread,spread,d);
      }
      void main(){
        gl_FragColor=vec4(.018,.012,.007,contact*(.46*shade(.175,.3)+.37*shade(.044,.12)));
        #include <colorspace_fragment>
      }`
  }))
}


// A slot suggests a starting point. Any piece can hang in any slot.
const positions = [
  [0, 2.12, 2.42, 'certificate'],
  [-.64, 1.89, 2.24, 'book'], [.64, 2.42, 1.99, 'course'],
  [-1.28, 2.40, 1.94, 'practice'], [1.28, 2.02, 2.28, 'certificate'],
  [-1.92, 2.1, 2.33, 'certificate'], [1.92, 1.93, 2.27, 'book'],
  [-2.56, 2.22, 2.02, 'course'], [2.56, 2.22, 2.02, 'practice']
]
const captions = {
  certificate: 'Add a certificate', book: 'Add a book',
  course: 'Add a course', practice: 'Add a practice'
}

function emblem(c, kind, size, colour) {
  c.save()
  c.scale(size, size)
  c.strokeStyle = colour
  c.lineCap = 'round'
  c.lineJoin = 'round'
  function draw(d, w = 4) {
    c.lineWidth = w
    c.stroke(new Path2D(d))
  }
  if (kind === 'book') {
    for (const side of [-1, 1]) {
      c.save()
      c.scale(side, 1)
      for (let i = 0; i < 6; i++) {
        c.save()
        c.rotate(i * .052)
        draw('M0 79 Q30 22 131 24 L126 -86 Q53 -90 0 -35 Z', i ? 1.5 : 4)
        c.restore()
      }
      draw('M0 88 Q28 68 153 83 L140 -33', 5)
      c.restore()
    }
  } else if (kind === 'course') {
    draw('M-165 -29 L0 -109 165 -29 0 49 Z M-101 7 V56 Q0 137 101 56 V7 M132 -14 V79 L122 104 H142 L132 79')
    draw('M-137 -29 L0 -94 137 -29 0 33 Z', 1.5)
  } else if (kind === 'practice') {
    for (let i = 0; i < 9; i++) {
      c.rotate(Math.PI / 9)
      c.beginPath()
      c.ellipse(0, 0, 66, 125, 0, 0, Math.PI * 2)
      c.lineWidth = 2
      c.stroke()
    }
    draw('M0 -46 Q0 0 46 0 Q0 0 0 46 Q0 0 -46 0 Q0 0 0 -46')
  } else {
    draw('M10 80 H-135 V-96 H135 V43 M-4 61 H-117 V-78 H117 V20')
    draw('M-45 -41 H45 M-74 -7 H74 M-56 16 H1', 3)
    c.translate(65, 69)
    draw('M-33 30 L-42 84 -2 56 37 84 28 30')
    for (let i = 0; i < 9; i++) {
      c.rotate(Math.PI / 9)
      c.beginPath()
      c.ellipse(0, 0, 33, 45, 0, 0, Math.PI * 2)
      c.lineWidth = 2
      c.stroke()
    }
  }
  c.restore()
}

function printTexture(slot, record, image) {
  const { aspect, kind } = slot
  const paper = document.createElement('canvas')
  paper.width = record ? 1024 : 640
  paper.height = Math.round(paper.width / aspect)
  const width = 1000, height = width / aspect
  const c = paper.getContext('2d')
  c.scale(paper.width / width, paper.height / height)
  const ink = !!record && record.kind === 'certificate' && !image
  const grad = (x, y, X, Y, colors) => {
    const g = c.createLinearGradient(x,y,X,Y)
    colors.forEach((v,i) => g.addColorStop(i/(colors.length-1),v))
    return g
  }
  const foil = grad(335,0,665,0,ink ? ['#a67447','#714020','#aa7141'] : ['#bd9367','#fff0cc','#cb9d66'])
  const tone = ink ? '#674726' : '#dec39e'
  const bright = ink ? '#463322' : '#f6e5cc'
  const leather = {
    book: ['#3f4942','#182723','#14221e'],
    practice: ['#4b3631','#291e1c','#251817'],
    course: ['#343f4c','#1b232d','#161e29']
  }
  const material = !record ? ['#3c3834','#232120','#201d1b'] :
    ink ? ['#f7eede','#e9dac6','#e9d5bd'] :
    leather[record.kind] || ['#36322c','#201d1a','#25201e']
  c.fillStyle = grad(0,0,width*.56,height,material)
  c.fillRect(0,0,width,height)
  // Fine pressed grain on the mounts. Do this once when the print changes.
  const tile = document.createElement('canvas')
  tile.width = tile.height = 128
  const grain = tile.getContext('2d')
  const bits = grain.createImageData(128,128)
  let seed = 35
  for (let i=0;i<bits.data.length;i+=4) {
    const value = (seed = seed*16807%2147483647)/2147483647
    bits.data[i] = bits.data[i+1] = bits.data[i+2] = value>.5 ? 255 : 0
    bits.data[i+3] = Math.abs(value-.5)*22
  }
  grain.putImageData(bits,0,0)
  c.fillStyle = c.createPattern(tile,'repeat')
  c.fillRect(0,0,width,height)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function text(value,y,sz,color,serif=false,maxWidth=838) {
    value = String(value ?? '').slice(0,160).trim()
    const family = serif ? 'Fraunces,Georgia,serif' : 'Inter,sans-serif'
    c.font = '300 '+sz+'px '+family
    while (c.measureText(value).width>maxWidth && sz>33) c.font = '300 '+(--sz)+'px '+family
    if (c.measureText(value).width>maxWidth) {
      const letters = Array.from(value)
      while (letters.length && c.measureText(letters.join('')+'…').width>maxWidth) letters.pop()
      value = letters.join('')+'…'
    }
    c.fillStyle = color
    c.fillText(value,500,y)
  }
  for (const b of [32,43]) {
    c.strokeStyle = tone
    c.lineWidth = b===32 ? 2.1 : 1.2
    c.globalAlpha = b===32 ? .5 : .23
    c.strokeRect(b,b,width-2*b,height-2*b)
  }
  c.globalAlpha = 1
  if (image) {
    // Contain the whole uploaded document, including its border and issuer.
    const scale = Math.min(862/image.width,(height*.72-55)/image.height)
    const w = image.width*scale, h = image.height*scale
    c.save()
    c.shadowColor='#080706b8'
    c.shadowBlur=24
    c.shadowOffsetY=14
    c.drawImage(image,500-w/2,height*.396-h/2,w,h)
    c.restore()
    text(record.title,height*.803,Math.min(62,.061*height),bright,true)
  } else {
    c.save()
    c.translate(500,(record ? .35 : .326)*height)
    if(record) {
      c.strokeStyle = foil
      c.globalAlpha=.26
      c.lineWidth=1.6
      for(let k=0;k<24;k++) {
        c.rotate(Math.PI/24)
        c.beginPath()
        c.ellipse(0,0,height*.136,height*.2,0,0,Math.PI*2)
        c.stroke()
      }
      c.globalAlpha=1
    }
    emblem(c, record?.kind || kind, height*.00077, foil)
    c.restore()
    if (record) {
      text(record.kind.toUpperCase().split('').join(' '),height*.61,29,tone)
      text(record.title,height*.725,Math.min(height*.083,86),bright,true)
      text(record.issuer || record.skill || '',height*.822,35,tone)
    } else {
      text(captions[kind],height*.54,Math.min(72,height*.077),bright,true)
      c.strokeStyle = foil
      const r=height*.065,y=height*.757
      c.lineWidth=2.6
      c.beginPath()
      c.arc(500,y,r,0,Math.PI*2)
      c.stroke()
      c.lineWidth=5
      c.beginPath()
      c.moveTo(500-r*.41,y); c.lineTo(500+r*.41,y)
      c.moveTo(500,y-r*.41); c.lineTo(500,y+r*.41)
      c.stroke()
    }
  }
  if(record) text(String(record.date || '').slice(0,4).split('').join('  '),height*.903,30,tone)
  const texture = new T.CanvasTexture(paper)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function mountedPrint(w,h) {
  // The pickable plane spans the full frame, even at the 10 cm glass rim.
  return new T.Mesh(new T.PlaneGeometry(w,h),new T.ShaderMaterial({
    toneMapped:false,
    uniforms:{
      printMap:{value:null},
      inner:{value:new T.Vector2(w/(w-.213),h/(h-.213))},
      progress:{value:1}
    },
    vertexShader:`
      varying vec2 at;
      varying vec3 eye;
      uniform vec2 inner;
      void main() {
        at=(uv-.5)*inner+.5;
        eye=(vec4(-modelViewMatrix[3].xyz,0.)*modelViewMatrix).xyz-position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 at;
      varying vec3 eye;
      uniform sampler2D printMap;
      uniform float progress;
      void main() {
        if(any(lessThan(at,vec2(0.))) || any(greaterThan(at,vec2(1.)))) discard;
        vec3 view=normalize(eye);
        vec2 b=min(at,1.-at);
        float edge=1.-smoothstep(.0,.026,min(b.x,b.y));
        // Bend the image only under the bevel. Keep the centre true to the scan.
        vec3 ray=refract(-view,vec3(0.,0.,1.),1./1.51);
        vec2 offset=.004*edge*ray.xy/max(.5,-ray.z);
        vec3 c=texture2D(printMap,clamp(at+offset,.001,.999)).rgb;
        c*=1.-.21*edge;
        // A soft pool from the light above the mount and a thin reflection
        // of the circular skylight that travels across the pane as you pass.
        float depth=1.65-at.y;
        float fan=(at.x-.5)/(.19+.29*depth);
        c*=vec3(.89,.89,.90)+vec3(.31,.27,.21)*exp(-fan*fan)/(1.+depth*depth);
        vec3 reflected=reflect(-view,vec3(0.,0.,1.));
        float ring=length(vec2(0.,6.1)-reflected.xz*2.9/max(.08,reflected.y))-2.38;
        float glint=exp(-ring*ring*8.)*smoothstep(.08,.3,reflected.y);
        c+=vec3(1.,.804,.575)*(.063*glint+.045*edge*at.y);
        c+=vec3(.05,.062,.085)*pow(clamp(1.-view.z,0.,1.),3.);
        if(progress<1.){
          float light=progress*1.82-.31-at.y-(at.x-.5)*.28;
          c=mix(vec3(.027,.021,.018),c,smoothstep(-.16,.15,light));
          c+=vec3(1.,.73,.41)*(.51*exp(-abs(light)*13.)+.54*exp(-abs(light)*100.));
        }
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }
    `
  }))
}

async function printImage(src) {
  if(!src || !/^data:image\/(?:jpeg|jpg|png|webp|avif|gif);base64,/i.test(src))return null
  const img=new Image()
  img.src=src
  try{
    await img.decode()
    if(img.width && img.height) return img
  }catch{
    // A damaged scan should not make the title or the rest of the wall vanish.
  }
  return null
}

export function addExhibits(scene) {
  const crystal=crystalMaterial()
  const slots=positions.map(([angle,w,h,kind],index)=>{
    const mount=new T.Group(), frame=new T.Group()
    mount.position.set(6.11*Math.sin(angle),1.94,-17.8-6.11*Math.cos(angle))
    mount.rotation.y=-angle
    const page=mountedPrint(w,h)
    page.userData={angle,index,kind}
    page.name=captions[kind]
    page.position.z=.012
    const shade=contactShadow(w,h)
    frame.add(moulding(w,h,crystal),page)
    mount.add(shade,frame)
    scene.add(mount)
    const slot={frame,page,shade,kind,aspect:(w-.213)/(h-.213),record:null}
    page.material.uniforms.printMap.value=printTexture(slot,null)
    return slot
  })
  const pages=slots.map(s=>s.page)
  let generation=0,ritual=null

  function apply(slot,record,image) {
    const print=slot.page.material.uniforms.printMap
    const texture=printTexture(slot,record,image)
    print.value.dispose()
    print.value=texture
    slot.record=record
    slot.page.name=record?.title || captions[slot.kind]
  }

  async function display(records=[]) {
    const current=++generation
    finish()
    // Clear superseded work immediately. Decode one scan at a time to cap
    // peak memory when paging through years of large phone photographs.
    const queue=[]
    slots.forEach((slot,i)=>{
      const record=records[i] || null
      if(!record && !slot.record)return
      if(record && slot.record &&
        ['id','kind','title','date','issuer','skill','image'].every(k=>slot.record[k]===record[k]))return
      if(record?.image) {
        if(slot.record)apply(slot,null)
        queue.push([slot,{...record}])
      }else apply(slot,record && {...record})
    })
    for(const [slot,record] of queue){
      const image=await printImage(record.image)
      if(generation!==current)return
      apply(slot,record,image)
    }
  }

  function finish() {
    if(!ritual)return
    const {slot,resolve}=ritual
    ritual=null
    slot.frame.position.set(0,0,0)
    slot.frame.rotation.set(0,0,0)
    slot.page.material.uniforms.progress.value=1
    slot.shade.material.uniforms.contact.value=1
    resolve()
  }

  function update(dt) {
    if(!ritual)return false
    const {slot}=ritual
    ritual.age+=dt
    const t=Math.min(1,ritual.age/2.25)
    const lift=T.MathUtils.smoothstep(t,0,.53)
    const settle=T.MathUtils.smoothstep(t,.32,.91)
    const distance=1-settle
    // Lift into the light, meet the hook, then settle against the wall.
    slot.frame.position.set(-.07*distance,(-.32+.405*lift)*distance,.54*distance)
    slot.frame.rotation.set(-.115*distance,.12*distance,
      .054*Math.cos(t*Math.PI*3)*distance+.012*Math.sin(20*t)*(1-t))
    slot.shade.material.uniforms.contact.value=.22+.78*settle
    slot.page.material.uniforms.progress.value=T.MathUtils.smoothstep(t,0,.84)
    if(t===1)finish()
    return true
  }

  function hang(index,reduced=false) {
    finish()
    const slot=slots[index]
    if(reduced || !slot?.record)return Promise.resolve()
    return new Promise(resolve=>{
      ritual={slot,age:0,resolve}
      update(0)
    })
  }
  return {pages,display,hang,update}
}
