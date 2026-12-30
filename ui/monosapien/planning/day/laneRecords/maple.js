import * as T from 'three'
import { treeWorkshop } from './olive.js'

// A garden-grown Acer palmatum. Older branches rise, then turn out into
// shallow fans. Their tips dip under the weight of the youngest wood.
export function plantMaple(parent) {
  const tree = new T.Group()
  tree.name = 'Sanctuary maple'
  const { v, up, rand, range, offset, polar, mix, tau, tint, surface, batch, limb, wood } = treeWorkshop(tree, true)
  const { sin, cos, abs, PI, max, min } = Math
  const lobes = [-2.11, -1.34, -0.68, 0, 0.65, 1.32, 2.14].map((angle, i) => ({
    x: sin(angle), y: cos(angle), length: [0.312, 0.464, 0.57, 0.69, 0.583, 0.47, 0.33][i]
  }))
  const leafMap = surface(128, 128, (u, w) => {
    const x = u - 0.5, y = w - 0.272
    let value = 0
    if (y < 0 && abs(x) < 0.011) value = 152
    for (const l of lobes) {
      const t = (x * l.x + y * l.y) / l.length
      if (t <= 0 || t >= 1) continue
      const d = abs(x * l.y - y * l.x)
      const width = (0.043 + l.length * 0.118) * sin(PI * t) ** 0.8 * (1.33 - 0.84 * t)
      const vein = max(0, 1 - d * 80)
      const ribs = sin(48 * (t - d * 1.47))
      if (d < width * (1 + 0.09 * ribs)) {
        value = max(value, 136 + 47 * t + 63 * (d / width) ** 3 + 79 * vein + 14 * ribs + rand() * 16)
      }
    }
    // Pad transparent texels with warm light to avoid a black fringe in the mip chain.
    return value ? [value, value, value, 255] : [231, 219, 164, 0]
  })
  leafMap.wrapS = leafMap.wrapT = T.ClampToEdgeWrapping
  const leaves = batch('Japanese maple foliage', {
    map: leafMap, alphaTest: 0.34, side: T.DoubleSide, roughness: 0.76
  })
  const trunk = [
    v(0, -0.07, 0), v(-0.17, 0.38, 0.01), v(-0.32, 0.86, 0.19),
    v(-0.24, 1.27, 0.22), v(-0.02, 1.67, 0.12), v(0.04, 2.03, -0.085),
    v(-0.26, 2.48, -0.22), v(-0.53, 2.93, -0.2), v(-0.46, 3.57, -0.03)
  ]
  limb(trunk, [0.44, 0.287, 0.246, 0.215, 0.198, 0.171, 0.147, 0.106, 0.052], 39, 58, 0.098, 0.8)
  for (let i = 0; i < 9; i++) {
    const a = (i + rand() * 0.58) * tau / 9
    limb([offset(trunk[2], a + 0.41, 0.134, 0), offset(trunk[1], a + 0.18, 0.243, 0),
      polar(a, range(0.45, 0.64), 0.102), polar(a - 0.17, range(0.88, 1.33), -0.065)],
    [0.045, 0.111, 0.092, 0.012], 8, 9, 0.051, 0.47)
  }
  // The extended eastern bough counterbalances the lean of the trunk.
  const east = [trunk[3], v(0.47, 1.95, 0.24), v(1.19, 2.30, 0.06), v(1.89, 2.49, 0.26), v(2.65, 2.41, 0.46)]
  limb(east, [0.155, 0.129, 0.096, 0.06, 0.028], 14, 17, 0.065, 0.66)
  const paths = [
    [trunk[3], [-0.74,1.67,0.46], [-1.18,1.96,0.84], [-1.66,2.07,1.23], [-1.95,2.08,1.66]],
    [trunk[4], [-0.42,2.03,-0.23], [-0.48,2.33,-1.06], [-0.9,2.43,-1.72], [-1.06,2.49,-2.23]],
    [east[2], [1.51,2.57,-0.58], [1.93,2.68,-1.11], [2.23,2.73,-1.72]],
    [east[1], [0.87,2.42,0.72], [0.98,2.66,1.42], [1.31,2.71,2.16]],
    [trunk[5], [0.31,2.68,-0.73], [0.68,2.95,-1.06], [0.76,3.08,-1.99]],
    [trunk[6], [-0.98,2.77,-0.16], [-1.58,2.93,-0.44], [-2.27,2.82,-0.34]],
    [trunk[6], [-0.73,2.83,0.43], [-0.96,3.21,1.09], [-0.76,3.34,1.87]],
    [trunk[5], [0.49,2.6,0.03], [0.99,3.16,-0.26], [1.63,3.38,-0.07], [2.27,3.34,0.05]],
    [trunk[7], [-0.98,3.58,-0.48], [-1.33,3.84,-0.99], [-1.88,3.78,-1.49]],
    [trunk[7], [-0.49,3.56,0.28], [-1.01,3.97,0.52], [-1.48,3.95,0.69]],
    [trunk[7], [0.02,3.64,0.26], [0.54,3.97,0.72], [1.23,4.09,0.97]],
    [trunk[8], [-0.04,4.11,-0.37], [0.64,4.24,-0.74], [1.23,4.21,-1.18]],
    [trunk[8], [-0.58,4.04,-0.36], [-0.37,4.48,-0.5], [0.09,4.64,-0.32]]
  ]
  function leaf(p, angle, length, pitch, shade) {
    const axis = polar(angle, cos(pitch), sin(pitch))
    const side = axis.clone().cross(up).normalize().applyAxisAngle(axis, range(-0.79, 0.79))
    const n = side.clone().cross(axis)
    side.multiplyScalar(length * 0.52)
    const end = p.clone().addScaledVector(axis, length)
    const c = tint(0x173a28, 0x85a347, shade)
    if (shade > 0.65) c.lerp(new T.Color(0xc6cb63), min(1, (shade - 0.65) * 1.43))
    const tip = c.clone().multiplyScalar(1.42)
    const k = leaves.vertex(p.clone().sub(side), c, 0, 0, n)
    leaves.vertex(p.clone().add(side), c, 1, 0, n)
    leaves.vertex(end.clone().add(side), tip, 1, 1, n)
    leaves.vertex(end.clone().sub(side), tip, 0, 1, n)
    leaves.quad(k, k + 1, k + 2, k + 3)
  }
  function fan(p, angle, light) {
    const q = offset(p, angle, range(0.24, 0.43), range(-0.29, 0.12))
    limb([p, q], [0.006, 0.001], 3, 1)
    const pitch = range(-0.66, 0.11)
    for (let i = 0; i < 11; i++) {
      const t = (i + rand()) / 11
      const node = mix(p, q, t)
      for (const sign of [-1, 1]) {
        leaf(node, angle + sign * range(0.29, 1.81), range(0.081, 0.144),
          pitch + range(-0.52, 0.49), light + range(-0.3, 0.3) - t * 0.12)
      }
    }
  }
  function layer(points) {
    const end = points.at(-1), start = points.at(-2), phase = rand() * tau
    // Secondary growth along older wood. Short twig forks break up the bare
    // stretches under the canopy, with some tips deliberately left exposed.
    for (let j = 0; j < 3; j++) {
      const foot = points[1 + j % (points.length - 2)]
      const a = phase + (j + rand() * 0.51) * tau / 3
      const fork = offset(foot, a, range(0.29, 0.53), range(0.04, 0.31))
      const joint = offset(mix(foot, fork, 0.46), a + PI / 2, 0.08, range(-0.04, 0.09))
      limb([foot, joint, fork], [0.034, 0.021, 0.011], 5, 4, 0.055, 0.37)
      for (const sign of [-1, 1]) {
        const b = a + sign * range(0.39, 1.23)
        const spur = offset(fork, b, range(0.18, 0.39), range(-0.07, 0.18))
        const knot = offset(mix(fork, spur, 0.58), b - 1.24, 0.043, 0.05)
        limb([fork, knot, spur], [0.013, 0.007, 0.003], 4, 2)
        const shade = range(0.19, 0.52) + 0.083 * (spur.y - 2.6)
        fan(spur, b - 0.57, shade)
        if (rand() > 0.28) fan(spur, b + 0.63, shade + 0.093)
        limb([knot, offset(knot, b + 1.11, 0.18, range(0.02, 0.12))], [0.005, 0.001], 3, 1)
      }
    }
    for (let j = 0; j < 6; j++) {
      const a = phase + (j + 0.45 * rand()) * tau / 6
      const from = j < 2 ? start : end
      const bud = offset(j === 0 ? start : end, a, range(0.43, 0.76), range(-0.07, 0.23))
      const high = offset(mix(from, bud, 0.59), a + PI / 2, range(-0.15, 0.15), 0.109)
      limb([from, high, bud], [0.033, 0.017, 0.008], 6, 4)
      for (let m = 0; m < 5; m++) {
        const b = a + (m + 0.75 * rand()) * tau / 5
        const inner = m === 0 ? high : bud
        const tip = offset(inner, b, range(0.265, 0.458), range(-0.14, 0.17))
        const elbow = offset(mix(inner, tip, 0.51), b + PI / 2, 0.047, 0.054)
        limb([inner, elbow, tip], [0.012, 0.008, 0.004], 4, 2)
        const light = 0.54 + 0.13 * (tip.y - 3.3) - 0.043 * (tip.x + tip.z) + range(-0.21, 0.19)
        fan(elbow, b + range(1.5, 2.7), light - 0.1)
        fan(tip, b + range(0.33, 0.98), light)
        fan(tip, b - range(0.31, 0.96), light)
      }
    }
  }
  layer(east)
  for (const [base, ...knots] of paths) {
    const points = [base, ...knots.map(xyz => v(...xyz))]
    const r = base === trunk[8] ? 0.059 : 0.105
    limb(points, points.map((_, i) => r + (0.018 - r) * i / knots.length), 9, 12, 0.053, 0.62)
    layer(points)
  }
  wood.finish()
  leaves.finish()
  parent.add(tree)
  return tree
}
