import * as T from 'three'
import { time } from './surfaces.js'
import { oliveBloom } from './bloom.js'

// The same displacement runs in the colour and directional shadow passes.
// Wood and foliage share the long wave. Only the leaf tips flutter independently.
function sway(mesh, foliage, maple) {
  const wind = { value: maple ? 1 : 0.58 }
  mesh.userData.wind = wind
  const { map, alphaTest } = mesh.material
  mesh.customDepthMaterial = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking, map: foliage ? map : null, alphaTest
  })
  for (const mat of [mesh.material, mesh.customDepthMaterial]) {
    mat.customProgramCacheKey = () => 'breeze-' + Number(foliage) + Number(maple)
    mat.onBeforeCompile = shader => {
      shader.uniforms.treeTime = time
      shader.uniforms.treeSway = wind
      shader.vertexShader = 'uniform float treeTime,treeSway;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `
        #include <begin_vertex>
        if(treeTime>0.) {
          float t=treeTime;
          float s=treeSway*smoothstep(.55,4.7,position.y+.38*length(position.xz));
          float gust=sin(.86*t+.94*position.z-.6*position.x)+.38*sin(1.33*t+1.2*position.y);
          float ripple=sin(1.95*t-1.69*position.x+2.41*position.z+.71*position.y);
          ${maple ? `float puff=.68+.32*sin(.59*t+.8*position.z);
          float flex=sin(2.4*t+dot(position,vec3(3.,.7,-2.2)));
          s*=puff;
          transformed.y+=.027*s*flex;` : ''}
          transformed+=s*vec3(.048*gust+.013*ripple,.016*ripple,.017*sin(.78*t+position.y));
          ${maple && foliage ? `float twist=sin(5.1*t+dot(normal,vec3(2.3,1.7,-3.8))+2.*position.x);
          transformed+=treeSway*normal*((uv.x-.5)*.027*twist*uv.y*puff);` : ''}
          ${foliage ? `float f=sin(4.02*t+dot(position,vec3(4.,3.,-7.)));
          transformed.y+=treeSway*uv.y*(.013*f+.008*ripple);
          transformed.z+=treeSway*uv.y*.009*f;` : ''}
        }`)
      if (!maple && foliage && mat === mesh.material) {
        // The thin leaf transmits some skylight on its shaded side. Cool
        // grazing highlights on the waxy edge move with the view and wind.
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          vec3 lightDir=normalize(mat3(viewMatrix)*vec3(-6.,10.,-5.));
          vec3 sight=normalize(vViewPosition);
          float through=max(0.,-dot(lightDir,normal));
          float grazing=pow(1.-min(1.,abs(dot(sight,normal))),3.);
          float sunlit=smoothstep(.08,.64,dot(outgoingLight,vec3(.22,.68,.1)));
          outgoingLight*=vec3(.79,.96,1.);
          outgoingLight+=diffuseColor.rgb*vec3(.83,.83,.54)*through*through;
          outgoingLight+=vec3(.48,.54,.42)*grazing*(.036+.18*sunlit);
          #include <opaque_fragment>
        `)
      }
      if (maple && mat === mesh.material) {
        // Soft transmitted light on the underside, even outside the courtyard sun.
        shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
          vec3 sky=normalize(mat3(viewMatrix)*vec3(-.45,.69,-.65));
          float rim=abs(dot(sky,normal));
          ${foliage ? `
          float transmission=pow(max(0.,-dot(sky,normalize(vViewPosition))),3.);
          float edge=1.-smoothstep(.34,.86,diffuseColor.a);
          outgoingLight=outgoingLight*.24+diffuseColor.rgb*
            (vec3(1.04,1.,.84)*(.55+.98*rim)+vec3(1.,.84,.43)*(.46*transmission+.52*edge));`
          : `outgoingLight=outgoingLight*.36+diffuseColor.rgb*(.33+.59*max(0.,dot(normal,sky)));`}
          #include <opaque_fragment>
        `)
      }
    }
  }
}

// All measurements are local metres above the rim of the planting bed.
export function treeWorkshop(tree, maple = false) {
  const { sin, cos, PI, floor, abs, sqrt, hypot, min, max } = Math
  const tau = PI * 2, up = new T.Vector3(0, 1, 0), radius = 2.13
  let seed = maple ? 978112 : 301823
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const range = (a, b) => a + (b - a) * rand()
  const v = (x, y, z) => new T.Vector3(x, y, z)
  const polar = (a, r, h) => v(cos(a) * r, h, sin(a) * r)
  const offset = (p, a, r, h) => p.clone().add(polar(a, r, h))
  const mix = (a, b, t) => a.clone().lerp(b, t)
  const clamp = x => min(1, max(0, x))
  const smooth = x => x * x * (3 - 2 * x)
  const tint = (a, b, t) => new T.Color(a).lerp(new T.Color(b), clamp(t))

  // Periodic value noise keeps the bark and ground continuous across UV seams.
  const noiseTable = Float32Array.from({ length: 65536 }, rand)
  function noise(x, y, w = 256, h = 256) {
    const i = floor(x), j = floor(y)
    const dx = smooth(x - i), dy = smooth(y - j)
    const a = i & (w - 1), b = i + 1 & (w - 1)
    const t = (j & (h - 1)) * 256, u = (j + 1 & (h - 1)) * 256
    return (noiseTable[t + a] * (1 - dx) + noiseTable[t + b] * dx) * (1 - dy)
      + (noiseTable[u + a] * (1 - dx) + noiseTable[u + b] * dx) * dy
  }
  function surface(w, h, pixel) {
    const bytes = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        bytes.set(pixel((x + 0.5) / w, (y + 0.5) / h), 4 * (y * w + x))
      }
    }
    const map = new T.DataTexture(new Uint8Array(bytes.buffer), w, h)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.magFilter = T.LinearFilter
    map.minFilter = T.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    return map
  }
  const bark = surface(512, 512, (x, y) => {
    const s = x + 0.09 * noise(8 * x, 4 * y, 8, 4)
      + 0.025 * noise(16 * x, 16 * y, 16, 16) + 0.007 * noise(64 * x, 32 * y, 64, 32)
    const ridges = noise(s * 32, y * 8, 32, 8)
    const grain = noise(s * 128, y * 32, 128, 32)
    if (maple) {
      // Fractured grey bark with islands of lichen and fine grain across the fibres.
      const n = noise(s * 64, y * 64, 64, 64)
      const pore = noise(x * 256, y * 256)
      const scale = noise(s * 32, y * 16, 32, 16) + (n - 0.5) * 0.39
      const crack = max(0, 1 - abs(scale - 0.52) * 9)
      const moss = smooth(clamp((noise(s * 8, y * 8, 8, 8) + 0.29 * pore + 0.3 * n - 0.93) * 5))
      const lit = 31 + 74 * pore + 49 * n + 38 * grain + 56 * ridges + 26 * rand() - 84 * crack
      return [lit + moss * 8, lit + moss * 46, lit - moss * 53, 255]
    }
    const fissure = max(0, 1 - 9 * abs(ridges - 0.39))
    const lichen = max(0, noise(8 * s, 8 * y, 8, 8) + grain * 0.25 - 0.84)
    const f = 70 + ridges * 88 + grain * 54 + rand() * 40 - 92 * fissure
    return [f + 50 * lichen, f + 115 * lichen, f + 95 * lichen, 255]
  })
  const leafMap = !maple && surface(32, 96, (x, y) => {
    const center = 0.5 + 0.055 * sin(y * tau)
    const dx = abs(x - center)
    const width = 0.465 * sin(PI * y) ** 0.71
    const vein = 43 * max(0, 1 - 32 * dx)
    const green = 160 + 54 * y + vein + rand() * 11 + (x > center ? 18 : 0)
    return [green, green + 6, green - 6, dx < width ? 255 : 0]
  })
  if (leafMap) leafMap.wrapS = leafMap.wrapT = T.ClampToEdgeWrapping
  const mossMap = !maple && surface(256, 256, (x, y) => {
    const f = 40 + noise(16 * x, 16 * y, 16, 16) * 56
      + noise(64 * x, 64 * y, 64, 64) * 95 + rand() * 73
    return [f, f, f, 255]
  })

  // One buffer for each surface type, including the thousands of individual leaves.
  function batch(name, options) {
    const positions = [], colors = [], coords = [], indices = [], normals = []
    function vertex(p, c, u = 0, w = 0, n = null) {
      positions.push(p.x, p.y, p.z)
      colors.push(c.r, c.g, c.b)
      coords.push(u, w)
      if (n) normals.push(n.x, n.y, n.z)
      return positions.length / 3 - 1
    }
    function quad(a, b, c, d) {
      indices.push(a, b, c, a, c, d)
    }
    function finish() {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(coords, 2))
      g.setIndex(indices)
      if (normals.length) g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
      else g.computeVertexNormals()
      const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, ...options }))
      mesh.name = name
      mesh.castShadow = mesh.receiveShadow = true
      if (options.map === bark || options.alphaTest) sway(mesh, Boolean(options.alphaTest), maple)
      tree.add(mesh)
    }
    return { vertex, quad, indices, finish }
  }
  const wood = batch('Silver bark and branches', { map: bark, bumpMap: bark, bumpScale: maple ? 0.068 : 0.035 })
  const leaves = !maple && batch('Olive leaves', {
    map: leafMap, alphaTest: 0.43, side: T.DoubleSide, roughness: 0.67,
    emissive: 0x1b2518, emissiveIntensity: 0.62
  })
  const moss = !maple && batch('Moss cushions', { map: mossMap, bumpMap: mossMap, bumpScale: 0.018 })
  const grass = !maple && batch('Meadow', { side: T.DoubleSide })

  // Transport a cross section along the centreline. Uneven longitudinal folds and
  // a variable twist give the older limbs a broken, deeply fluted silhouette.
  function limb(points, radii, sides, steps, folds = 0, twist = 0) {
    const curve = new T.CatmullRomCurve3(points)
    const base = range(0, tau), shade = range(0.87, 1.11)
    let across, last, distance = rand()
    const repeats = max(1, Math.round((maple ? 10 : 5.8) * radii[0]))
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, center = curve.getPoint(t), dir = curve.getTangent(t)
      if (!across) across = abs(dir.y) < 0.94 ? up.clone() : v(1, 0, 0)
      across.addScaledVector(dir, -across.dot(dir)).normalize()
      const side = dir.clone().cross(across)
      if (last) distance += center.distanceTo(last)
      last = center
      const s = t * (radii.length - 1), j = min(radii.length - 2, floor(s))
      const r = radii[j] + (radii[j + 1] - radii[j]) * (s - j)
      const turn = twist * (t + 0.045 * sin(10 * t + base))
      for (let k = 0; k <= sides; k++) {
        const a = tau * k / sides, b = a + turn
        const ridge = sin(5 * a + base + t * 1.5) + 0.68 * sin(8 * a + base - t * 2.7)
          + 0.35 * sin(13 * a + t * 4) + 0.41 * cos(3 * a + t * 6)
        const flake = maple ? 0.088 * (noise(13 * cos(a) + i, 16 * sin(a)) - 0.5) : 0
        const d = r * (1 + folds * ridge + flake)
        const p = center.clone().addScaledVector(across, d * cos(b)).addScaledVector(side, d * sin(b))
        const c = maple ? tint(0x3f3832, 0x887f73, 0.43 + 0.19 * ridge + 2.8 * flake)
          : tint(0x675344, 0xc1a37d, 0.48 + ridge * folds * 2.5)
        if (maple) {
          const patina = noise(p.x * 5 + p.y, p.z * 5 + p.y * 4)
          c.lerp(new T.Color(0x60662f), clamp((1.13 - p.y) * (0.26 + patina)))
          c.multiplyScalar((0.71 + 0.44 * patina) * (0.74 + 0.26 * smooth(clamp(t * 5))))
        }
        c.multiplyScalar(shade * (0.58 + 0.42 * clamp(p.y * 1.9)))
        const n = wood.vertex(p, c, repeats * k / sides, distance * (maple ? 1.45 : 0.95))
        if (k && i) wood.quad(n - sides - 2, n - sides - 1, n, n - 1)
      }
    }
  }
  return { rand, range, v, polar, offset, mix, clamp, smooth, tint, noise, surface, batch,
    limb, wood, leaves, moss, grass, radius, up, tau }
}

export function plantOlive(scene) {
  const tree = new T.Group()
  tree.name = 'Olive garden'
  tree.position.y = 0.27
  const { sin, PI, sqrt, hypot, floor } = Math
  const { rand, range, v, polar, offset, mix, clamp, smooth, tint, noise, limb, wood, leaves,
    moss, grass, radius, up, tau } = treeWorkshop(tree)
  const trunk = [
    v(0, -0.04, 0), v(-0.09, 0.38, 0.045), v(-0.16, 0.69, 0.14),
    v(-0.11, 1.05, 0.13), v(0.025, 1.34, 0.035), v(-0.02, 1.65, -0.11),
    v(-0.14, 1.93, -0.11), v(-0.19, 2.13, -0.04)
  ]
  const widths = [0.59, 0.45, 0.34, 0.31, 0.32, 0.29, 0.21, 0.09]
  limb(trunk, widths, 44, 36, 0.185, 1.7)
  for (let i = 0; i < 10; i++) {
    const a = (i + range(-0.22, 0.22)) * tau / 10
    const outer = range(0.99, 1.68)
    const root = [
      polar(a - 0.19, outer, 0.025), polar(a - 0.13, outer * 0.82, 0.16),
      polar(a + 0.04, 0.63, range(0.21, 0.35))
    ]
    const sizes = [0.03, 0.068, range(0.11, 0.19)]
    const height = 4 + floor(rand() * 3)
    for (let j = 1; j <= height; j++) {
      root.push(offset(trunk[j], a + j * 0.27, widths[j] * (j === height ? 0.53 : 0.91), 0))
      sizes.push(j === height ? 0.024 : widths[j] * range(0.22, 0.35))
    }
    limb(root, sizes, 10, 19, 0.105, 1.1)
    limb([root[2], polar(a + 0.21, 0.89, 0.19), polar(a + 0.33, outer, 0.04)],
      [0.071, 0.039, 0.011], 6, 5, 0.06)
  }

  // Larger boughs are composed individually to leave windows through the crown.
  const limbs = [
    [trunk[4], [-0.56, 1.71, 0.16], [-1.04, 2.15, 0.29], [-1.71, 2.13, 0.1], [-2.22, 2.39, -0.16]],
    [trunk[4], [0.39, 1.74, 0.37], [0.97, 1.97, 0.53], [1.37, 2.17, 0.92], [1.93, 2.36, 1.02]],
    [trunk[5], [0.46, 2.22, -0.11], [0.94, 2.46, -0.39], [1.62, 2.47, -0.41], [2.21, 2.89, -0.56]],
    [trunk[5], [-0.19, 1.97, -0.75], [-0.69, 2.16, -1.11], [-0.93, 2.58, -1.63], [-1.47, 2.74, -1.85]],
    [trunk[5], [0.31, 1.93, -0.64], [0.65, 2.12, -1.15], [0.49, 2.31, -1.69], [0.96, 2.6, -2.11]],
    [trunk[5], [-0.06, 2.05, 0.43], [-0.54, 2.31, 0.84], [-0.41, 2.54, 1.52], [-0.77, 2.98, 1.97]],
    [trunk[6], [-0.71, 2.48, -0.32], [-0.93, 2.88, -0.16], [-0.86, 3.19, 0.28], [-1.43, 3.6, 0.49]],
    [trunk[5], [0.46, 2.22, -0.11], [1.02, 2.66, -0.33], [1.08, 3.22, -0.12], [1.34, 3.66, 0.32]],
    [trunk[6], [-0.45, 2.51, -0.38], [-0.31, 2.97, -0.63], [-0.12, 3.41, -0.46], [-0.31, 3.92, -0.9]]
  ]
  function blade(base, axis, width, color) {
    const across = axis.clone().cross(up).normalize().applyAxisAngle(axis.clone().normalize(), range(-1.2, 1.2))
    const n = across.clone().cross(axis).normalize()
    across.multiplyScalar(width / 2)
    const end = base.clone().add(axis)
    const tipColor = color.clone().multiplyScalar(1.33)
    const k = leaves.vertex(base.clone().sub(across), color, 0, 0, n)
    leaves.vertex(base.clone().add(across), color, 1, 0, n)
    leaves.vertex(end.clone().add(across), tipColor, 1, 1, n)
    leaves.vertex(end.clone().sub(across), tipColor, 0, 1, n)
    leaves.quad(k, k + 1, k + 2, k + 3)
  }
  const shoots = []
  function shoot(base, a, shade) {
    const tip = offset(base, a, range(0.14, 0.31), range(-0.095, 0.35))
    limb([base, tip], [0.006, 0.001], 3, 1)
    const growth = tip.clone().sub(base).normalize()
    shoots.push({tip, growth, shade})
    for (let i = 0; i < 21; i++) {
      const t = (i + rand()) / 21, angle = a + 2.4 * i + range(-0.36, 0.36)
      const stem = mix(base, tip, t)
      for (let j = 0; j < 2; j++) {
        const len = range(0.108, 0.203) * (1.05 - 0.22 * t)
        const axis = polar(angle + j * PI, 1, range(-0.54, 0.97))
        axis.addScaledVector(growth, 0.28 + 0.71 * t).setLength(len)
        const light = shade + 0.22 * t + range(-0.31, 0.33)
        const c = rand() < 0.15 ? tint(0x647055, 0xd5d4ac, light) : tint(0x374022, 0xb1b75f, light)
        blade(stem, axis, len * range(0.26, 0.41), c)
      }
    }
  }
  for (const [origin, ...knots] of limbs) {
    const points = [origin, ...knots.map(p => v(...p))]
    limb(points, [0.187, 0.135, 0.091, 0.063, 0.026], 13, 17, 0.113, 1.19)
    const phase = tau * rand(), end = points[4]
    for (let i = 0; i < 5; i++) {
      const a = phase + (i + rand() * 0.59) * tau / 5
      const from = i < 2 ? points[3] : end
      const tip = offset(i ? end : from, a, range(0.4, 0.65), range(0.09, 0.51))
      const bend = offset(mix(from, tip, 0.46), a + PI / 2, range(-0.17, 0.17), -0.09)
      limb([from, bend, tip], [0.042, 0.025, 0.011], 6, 5, 0.064, 0.7)
      for (let j = 0; j < 5; j++) {
        const b = a + (j + rand() * 0.74) * tau / 5
        const start = j === 0 ? bend : tip
        const bud = offset(start, b, range(0.19, 0.44), range(0.025, 0.31))
        const mid = offset(mix(start, bud, 0.48), b + PI / 2, 0.055, -0.04)
        limb([start, mid, bud], [0.014, 0.009, 0.004], 4, 2)
        const shade = range(0.17, 0.5) + 0.13 * (bud.y - 3.1) - 0.04 * (bud.x + bud.z)
        shoot(bud, b - range(0.28, 0.92), shade)
        shoot(bud, b + range(0.28, 0.92), shade)
        shoot(mid, b + range(1.1, 2.5), shade - 0.11)
      }
    }
  }

  function ground(x, z) {
    const d = hypot(x, z) / radius
    const crest = 0.055 + 0.14 * noise(3 * x, 3 * z) + 0.067 * noise(8 * x, 8 * z)
      + 0.033 * noise(19 * x, 19 * z)
    return crest * (1 - 0.4 * d) * smooth(clamp((1 - d) * 10))
  }
  function mossColor(x, z) {
    const light = noise(2.3 * x, 2.3 * z) * 0.8 + noise(x * 9, z * 9) * 0.44 - 0.13
    return tint(0x232e1a, 0x899654, light).multiplyScalar(0.33 + 0.59 * clamp(hypot(x, z) - 0.38))
  }
  const slices = 96, rings = 41
  for (let i = 0; i <= rings; i++) {
    for (let j = 0; j <= slices; j++) {
      const p = polar(tau * j / slices, radius * i / rings, 0)
      p.y = ground(p.x, p.z)
      const k = moss.vertex(p, mossColor(p.x, p.z), p.x * 1.9, p.z * 1.9)
      if (i && j) moss.quad(k - slices - 2, k - slices - 1, k, k - 1)
    }
  }
  for (let i = 0; i < 920; i++) {
    const base = polar(rand() * tau, sqrt(range(0.08, 1)) * (radius - 0.085), 0)
    const size = range(0.024, 0.095) * (0.59 + noise(base.x * 2, base.z * 2))
    const hue = mossColor(base.x, base.z).multiplyScalar(range(0.73, 1.19))
    for (let j = 0; j < 7; j++) {
      const a = tau * rand(), root = offset(base, a, rand() * 0.071, 0)
      root.y = ground(root.x, root.z) - 0.012
      const w = polar(a + PI / 2, range(0.003, 0.011), 0)
      const tip = offset(root, a, range(0.014, 0.074), size * range(0.53, 1.34))
      const k = grass.vertex(root.clone().sub(w), hue)
      grass.vertex(root.clone().add(w), hue)
      grass.vertex(tip, hue.clone().multiplyScalar(1.46))
      grass.indices.push(k, k + 1, k + 2)
    }
  }
  // A few fern rosettes break up the finer grass at the feet of the tree.
  for (let i = 0; i < 21; i++) {
    const root = polar(tau * rand(), range(0.74, 1.75), 0)
    root.y = ground(root.x, root.z) - 0.025
    const phase = rand() * tau
    for (let j = 0; j < 5; j++) {
      const angle = phase + (j + 0.4 * rand()) * tau / 5, span = range(0.18, 0.34)
      const hue = tint(0x5b7136, 0xc5c963, rand())
      const stem = t => offset(root, angle, span * t, span * (1.9 * t - 1.43 * t * t))
      const w = polar(angle + PI / 2, 0.003, 0)
      for (let t = 0; t < 1; t += 0.5) {
        const k = grass.vertex(stem(t).sub(w), hue)
        grass.vertex(stem(t).add(w), hue)
        grass.vertex(stem(t + 0.5).add(w), hue)
        grass.vertex(stem(t + 0.5).sub(w), hue)
        grass.quad(k, k + 1, k + 2, k + 3)
      }
      for (let n = 1; n <= 6; n++) {
        const t = n * 0.128 + 0.09
        for (const side of [-1, 1]) {
          const tip = offset(stem(t), angle + side * 0.97, span * (0.37 - 0.17 * t), 0.008)
          const k = grass.vertex(stem(t), hue)
          grass.vertex(stem(t + 0.115), hue)
          grass.vertex(tip, hue.clone().multiplyScalar(1.27))
          grass.indices.push(k, k + 1, k + 2)
        }
      }
    }
  }
  for (const b of [wood, leaves, moss, grass]) b.finish()
  tree.userData.bloom = oliveBloom(tree, shoots, sway)
  scene.add(tree)
  return tree
}
