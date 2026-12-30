import * as T from 'three'

// Two independently curved ribbons. Local north (-z) is the centre exhibit.
// Keeping the angle periodic makes both the lighting and the surface continuous.
function drapeGeometry(outside, inner) {
  const { sin, cos, PI } = Math
  const around = 192, across = inner ? 19 : 28
  const xyz = [], st = [], triangles = []
  for (let i = 0; i < around; ++i) {
    const angle = i * 2 * PI / around
    for (let j = 0; j <= across; ++j) {
      const v = j / across
      const u = 2 * v - 1
      const a = angle + (outside ? 1.7 : 0)
      const sweep = a + (inner ? -.28 : .24) * u
      const waist = sin(3 * a + .6) * .096 + cos(2 * a + .24) * .108
      const fold = 2 * sweep + sin(sweep - .85) * .39
      const ripple = sin(5 * a - 2.4 * u + .5 * cos(a)) * .045
      let radius, lift
      if (inner) {
        radius = 2.63 + .60 * u + waist + .08 * sin(3 * sweep + u)
        lift = .572 - .195 * cos(fold + 1.36) + .106 * sin(3 * sweep - 2.4 * u)
             + .06 * sin(4 * a + u) + ripple - .075 * u
      } else {
        radius = 3.21 + (.65 + .06 * sin(4 * a)) * u + waist
               + .065 * cos(2 * a - 2.6 * u)
        lift = .382 - .214 * cos(fold + .32) - .087 * cos(3 * a - 2.7 * u)
             + .092 * sin(4 * sweep - .8) + ripple + .132 * u * u
             + .089 * u * cos(2 * a + .85)
      }
      const r = outside ? 5.60 + 1.34 * (radius - 1.75) : radius
      const y = outside ? 5.84 + lift * 1.88 : 3.49 + lift * 1.255
      xyz.push(sin(angle) * r, y, -cos(angle) * r)
      st.push(inner ? .67 : 0, v)
      if (j < across) {
        const k = i * (across + 1) + j
        const l = ((i + 1) % around) * (across + 1) + j
        triangles.push(k, l, k + 1, k + 1, l, l + 1)
      }
    }
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(st, 2))
  geom.setIndex(triangles)
  geom.computeVertexNormals()
  return geom
}

const vert = /* glsl */ `
  varying vec3 location;
  varying vec3 surfaceN;
  varying vec2 cloth;
  void main() {
    // The assemblies are translated only. Use a world-space normal so that
    // grazing reflections also respond correctly to a mirrored floor camera.
    vec4 p = modelMatrix * vec4(position, 1.);
    location = p.xyz;
    surfaceN = mat3(modelMatrix) * normal;
    cloth = uv;
    gl_Position = projectionMatrix * viewMatrix * p;
  }
`

const frag = /* glsl */ `
  varying vec3 location;
  varying vec3 surfaceN;
  varying vec2 cloth;
  uniform vec3 sky;
  uniform float aperture;
  uniform float strength;
  float square(float n) { return n * n; }

  void main() {
    vec3 ray = normalize(location - cameraPosition);
    vec3 n = normalize(surfaceN);
    n = dot(n, ray) < 0. ? n : -n;
    float facing = max(0., -dot(n,ray));
    float rim = pow(1. - facing, 3.5);
    vec3 light = normalize(sky - location);
    vec3 bounced = reflect(ray, n);
    vec3 through = refract(ray, n, 1. / 1.46);

    // Integral of the bright circular opening behind the etched glass.
    vec3 toSource = sky - location;
    float t = toSource.y / max(.001, through.y);
    float radius = length(toSource.xz - through.xz * t) / aperture;
    float shaft = (1. - smoothstep(.72,1.24,radius)) * smoothstep(0.,.09,through.y);
    float reflection = smoothstep(.45,.95,dot(bounced,light));
    float glint = exp(-115. * square(bounced.y - .41));
    float velvet = .5 + .5 * dot(n, normalize(vec3(-.55,.79,-.24)));

    // Subtle striations with a fixed phase on the surface, filtered when distant.
    vec2 a = normalize(toSource.xz);
    float v = cloth.y + .09 * a.x - .052 * a.y + cloth.x;
    float filaments = sin(176. * v + 1.8 * a.y) * .026 + sin(368. * v) * .016;
    filaments *= 1. - smoothstep(.001,.011,fwidth(v));
    float w = max(.001,fwidth(cloth.y));
    float edge = 1. - smoothstep(0., .006 + w * 1.3, min(cloth.y, 1. - cloth.y));
    float gleam = .25 * reflection + .14 * glint + .57 * rim + .56 * edge;
    float luminance = .25 + .31 * velvet + .36 * shaft + gleam + filaments;
    vec3 tint = mix(vec3(.90,.672,.476),vec3(1.,.94,.844),clamp(luminance,0.,1.));
    vec3 radiance = tint * luminance + vec3(1.05,.88,.68) * gleam * .79;
    float veil = (.15 + .085 * velvet + .12 * shaft + .73 * gleam + filaments)
               * strength * (1. - .21 * cloth.x);
    gl_FragColor = vec4(radiance,clamp(veil,.042,.87));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export function hangSilk(scene, galleryOnly=false) {
  const group = new T.Group()
  group.name = 'Folded glass'
  for (const outside of galleryOnly?[false]:[false, true]) {
    const z = outside || galleryOnly ? 0 : -17.8
    const material = new T.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag,
      side: T.DoubleSide, transparent: true, depthWrite: false,
      uniforms: {
        sky: { value: new T.Vector3(0, outside ? 7.9 : 4.86, z) },
        aperture: { value: outside ? 6.8 : 2.38 },
        strength: { value: outside ? .52 : 1.02 }
      }
    })
    material.forceSinglePass = true
    for (const inner of [true,false]) {
      const mesh = new T.Mesh(drapeGeometry(outside,inner),material)
      mesh.name = (outside ? 'Court' : 'Gallery') + (inner ? ' inner silk' : ' outer silk')
      mesh.position.z = z
      mesh.renderOrder = inner ? 2 : 3
      group.add(mesh)
    }
  }
  scene.add(group)
  return group
}
