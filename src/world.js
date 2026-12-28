// The road and everything beside it. All static geometry is merged into one mesh,
// then sampled into one point cloud: the cloud is what the LiDAR "sees" at a
// distance, and the solid mesh takes over inside the reveal radius.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const GAP = 52, LEAD = 24, STOPS = 11
export const stopS = i => LEAD + i * GAP
const LENGTH = stopS(STOPS - 1) + 60

let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const pts = []
for (let i = 0; i <= 16; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.95) * 15, 0, (-i * LENGTH) / 15.2))
const curve = new THREE.CatmullRomCurve3(pts)
curve.arcLengthDivisions = 1500
const total = curve.getLength()
const UP = new THREE.Vector3(0, 1, 0)
export function frame(s) {
  const u = Math.min(1, Math.max(0, s / total))
  const p = curve.getPointAt(u), t = curve.getTangentAt(u)
  return { p, t, r: new THREE.Vector3().crossVectors(t, UP).normalize() }
}
function matrixAt(s) {
  const { p, t, r } = frame(s)
  return new THREE.Matrix4().makeBasis(r, UP, t.clone().negate()).setPosition(p)
}

export const uniforms = {
  uCar: { value: new THREE.Vector3() }, uReveal: { value: 0 }, uAngle: { value: 0 },
  uInk: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uPx: { value: 1 },
  uNoise: { value: 0 }, uQuiet: { value: 0 }, uTime: { value: 0 },
}

const parts = []
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(1, 1, 1)
function put(base, geo, color, x, y, z, rx = 0, ry = 0, rz = 0) {
  let g = geo.index ? geo.toNonIndexed() : geo
  g.deleteAttribute('uv')
  M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V1)
  g.applyMatrix4(M).applyMatrix4(base)
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  g.computeVertexNormals()
  parts.push(g)
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const rbox = (w, h, d, r = 0.3) => new RoundedBoxGeometry(w, h, d, 2, r)
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n)
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d)

const C = { cream: '#ece6d4', white: '#f5f8f1', teal: '#1b7a6c', ink: '#1c2a28', steel: '#9aa8a5', yellow: '#ffc629', coral: '#e8593c', blue: '#2f7fc1', leaf: '#3f8f5a', leaf2: '#2c7350', wood: '#8b6a4a', silver: '#d6dcd9', sign: '#0b5a43' }

function tree(b, x, z, k) {
  if (k < 0.45) { // oil palm
    const h = 3 + rnd() * 3
    put(b, cyl(0.16, 0.26, h, 6), C.wood, x, h / 2, z)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283
      put(b, new THREE.ConeGeometry(0.3, 2.6, 3), i % 2 ? C.leaf : C.leaf2, x + Math.cos(a) * 1.1, h - 0.1, z + Math.sin(a) * 1.1, 0, -a, -1.95)
    }
  } else { // rain tree
    const h = 2 + rnd() * 1.6
    put(b, cyl(0.14, 0.24, h, 5), C.wood, x, h / 2, z)
    put(b, ball(1.3 + rnd() * 0.7), k < 0.75 ? C.leaf : C.leaf2, x, h + 0.7, z, rnd() * 3)
    put(b, ball(0.9 + rnd() * 0.4), C.leaf, x + 1.1, h + 0.3, z + 0.4, rnd() * 3)
  }
}

const builders = [
  b => { // toll plaza
    for (const x of [-5.2, 5.2]) { put(b, box(1.6, 3, 3), C.cream, x, 1.5, 0); put(b, box(1.3, 1, 2.2), C.teal, x * 0.97, 2.1, 0) }
    put(b, box(16, 0.5, 6), C.sign, 0, 5.2, 0); put(b, box(16, 0.2, 6.2), C.yellow, 0, 4.85, 0)
    for (const x of [-7, 7]) put(b, cyl(0.2, 0.2, 5, 8), C.steel, x, 2.5, 0)
  },
  b => { // campus
    put(b, box(8, 0.6, 14), C.steel, 13, 0.3, 0); put(b, box(6, 5, 12), C.cream, 13.5, 3, 0)
    for (let i = -3; i <= 3; i++) { put(b, cyl(0.25, 0.25, 5, 10), C.white, 9.6, 3, i * 1.9); put(b, box(0.2, 1.8, 1.1), C.teal, 10.45, 3.4, i * 1.7) }
    put(b, box(8, 0.6, 14), C.teal, 12.8, 5.8, 0)
    put(b, box(2.4, 7, 2.4), C.cream, 14, 8.5, 0); put(b, new THREE.ConeGeometry(2.2, 2.4, 4), C.yellow, 14, 13.2, 0, 0, 0.785)
    put(b, cyl(0.8, 0.8, 0.2, 20), C.white, 12.75, 10.4, 0, 0, 0, 1.571)
  },
  b => { // chip under inspection
    put(b, box(9, 0.6, 13), C.ink, 12.5, 0.3, 0)
    put(b, rbox(0.9, 8, 8, 0.2), C.sign, 12.5, 5, 0); put(b, rbox(0.7, 5, 5, 0.15), C.ink, 13.2, 5, 0)
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) put(b, ball(0.32), i === 2 && j === 5 ? C.coral : C.silver, 11.95, 1.85 + i * 0.9, -3.15 + j * 0.9)
    for (const z of [-5.6, 5.6]) put(b, box(0.6, 11, 0.6), C.steel, 9.6, 5.5, z)
    put(b, box(0.8, 0.8, 12), C.steel, 9.6, 10.6, 0)
    put(b, box(1.4, 1.6, 1.4), C.yellow, 9.6, 9.6, 2.4); put(b, cyl(0.4, 0.55, 0.9), C.ink, 10.4, 9, 2.4, 0, 0, 0.9)
  },
  b => { // autonomous vehicle lab
    put(b, box(9, 0.4, 12), C.steel, 13, 0.2, 0); put(b, box(8, 0.5, 11), C.teal, 13.5, 5.6, 0, 0, 0, -0.1)
    put(b, box(0.4, 5, 11), C.cream, 17, 2.9, 0)
    for (const z of [-5.2, 5.2]) put(b, box(7, 5, 0.4), C.cream, 13.8, 2.7, z)
    put(b, rbox(3.4, 1.3, 2.2), C.silver, 12, 1.5, 0); put(b, rbox(2, 1, 1.9), C.ink, 12.2, 2.4, 0); put(b, cyl(0.35, 0.35, 0.5), C.yellow, 12.2, 3.1, 0)
    for (const x of [10.9, 13.1]) for (const z of [-1.1, 1.1]) put(b, cyl(0.5, 0.5, 0.3), C.ink, x, 0.9, z, 1.571)
    put(b, cyl(0.12, 0.25, 9, 8), C.steel, 9, 4.5, 7); put(b, cyl(0.7, 0.7, 1), C.yellow, 9, 9.4, 7)
    for (let i = 0; i < 6; i++) put(b, box(0.5, 0.4, 1.4), i % 2 ? C.white : C.ink, 7.4, 0.2, -4 + i * 1.6)
  },
  b => { // umbrella over a sensor, beside a rain gauge
    put(b, cyl(3, 3.2, 0.5, 24), C.steel, 12.5, 0.25, 0); put(b, cyl(0.16, 0.16, 9, 8), C.ink, 12.5, 4.7, 0)
    for (let i = 0; i < 10; i++) {
      const g = new THREE.SphereGeometry(5, 4, 5, (i / 10) * 6.2832, 0.6283, 0, 1.15); g.scale(1, 0.7, 1)
      put(b, g, i % 2 ? C.yellow : C.white, 12.5, 5.9, 0)
      const g2 = new THREE.SphereGeometry(4.95, 4, 5, (i / 10) * 6.2832, 0.6283, 0, 1.15); g2.scale(1, 0.7, 1)
      g2.setIndex([...g2.index.array].reverse()); put(b, g2, i % 2 ? '#c4921a' : C.steel, 12.5, 5.9, 0)
    }
    put(b, cyl(0.9, 0.9, 1.3, 20), C.ink, 11, 1.2, 0); put(b, cyl(0.95, 0.95, 0.3, 20), C.yellow, 11, 1.95, 0)
    put(b, cyl(1, 1, 6, 16), C.silver, 11, 3, 7.5); put(b, cyl(1.03, 1.03, 3.6, 16), C.blue, 11, 1.8, 7.5); put(b, cyl(1.6, 1, 1, 16), C.ink, 11, 6.5, 7.5)
    for (let i = 0; i < 6; i++) put(b, box(0.1, 0.1, 0.8), C.ink, 9.94, 1 + i * 0.85, 7.5)
  },
  b => { // karaoke stage
    put(b, cyl(6, 6.4, 0.9, 32), C.ink, 13, 0.45, 0); put(b, cyl(5.4, 5.4, 0.2, 32), C.coral, 13, 1, 0)
    const mic = b.clone().multiply(new THREE.Matrix4().makeTranslation(13, 1, 0)).multiply(new THREE.Matrix4().makeRotationX(0.32))
    put(mic, cyl(0.95, 0.6, 6, 20), C.ink, 0, 3.4, 0); put(mic, cyl(1.35, 1.05, 0.7, 20), C.yellow, 0, 6.6, 0); put(mic, ball(1.75, 2), C.silver, 0, 8, 0)
    for (const z of [-7, 7]) { put(b, box(2.4, 5.4, 2.4), C.ink, 13, 2.7, z); for (const [y, r] of [[1.7, 0.95], [3.9, 0.6]]) { put(b, cyl(r, r, 0.2, 20), C.silver, 11.75, y, z, 0, 0, 1.571); put(b, cyl(r * 0.5, r * 0.5, 0.25, 16), C.coral, 11.7, y, z, 0, 0, 1.571) } }
  },
  b => { // contract and pen
    put(b, box(8, 0.6, 12), C.wood, 13, 0.3, 0); put(b, box(0.3, 9, 6.6), C.white, 13, 5, -1, 0, 0, -0.12)
    for (let i = 0; i < 6; i++) put(b, box(0.12, 0.28, i === 5 ? 2.2 : i === 0 ? 3 : 5), i ? C.steel : C.teal, 12.35 + i * -0.105 + 0.95 - 0.1, 8.3 - i * 0.95, i === 5 ? -2.4 : i === 0 ? -2 : -1, 0, 0, -0.12)
    put(b, box(0.12, 0.12, 2.6), C.ink, 12.35, 2.2, 0.6, 0.12, 0, -0.12)
    put(b, cyl(0.42, 0.42, 6, 12), C.sign, 10.8, 4.6, 3.6, 0.42); put(b, new THREE.ConeGeometry(0.42, 1.2, 12), C.yellow, 10.8, 1.3, 2.15, 3.56)
    for (let i = 0; i < 5; i++) put(b, box(3, 0.25, 2.4), i % 2 ? C.cream : C.coral, 11.5, 0.75 + i * 0.26, -5.5, 0, i * 0.12)
  },
  b => { // kindergarten
    put(b, box(6, 4, 7), C.cream, 14.5, 2, -1); put(b, cyl(3.4, 3.4, 8, 3), C.coral, 14.5, 5, -1, 1.571, 0, 0)
    put(b, box(0.2, 2.6, 1.6), C.blue, 11.45, 1.3, -1); for (const z of [-3.2, 1.2]) put(b, box(0.2, 1.3, 1.3), C.teal, 11.45, 2.3, z)
    const col = [C.coral, C.yellow, C.blue, C.leaf]
    ;[[9.6, 0.9, 4.6], [9.8, 0.9, 6.6], [9.7, 2.7, 5.6], [10, 0.9, -6.4]].forEach((p, i) => put(b, rbox(1.75, 1.75, 1.75, 0.2), col[i], ...p, 0, i * 0.3))
    put(b, rbox(0.8, 2.6, 5, 0.38), C.leaf, 10.5, 9.4, 0.5); put(b, new THREE.ConeGeometry(0.5, 1.4, 4), C.leaf, 10.5, 7.8, -1.2, 3.5)
    for (const z of [-0.8, 0.5, 1.8]) put(b, ball(0.32), C.white, 10.05, 9.4, z)
    put(b, rbox(0.8, 2, 3.6, 0.38), C.white, 11.5, 12.2, -2.4); put(b, new THREE.ConeGeometry(0.4, 1.1, 4), C.white, 11.5, 11, -3.4, 2.8)
  },
  b => { // the game's castle and princess tower, and a bench for two
    for (const z of [-7.5, -1.5]) { put(b, cyl(1.5, 1.8, 6.5, 12), C.steel, 13.5, 3.25, z); for (let i = 0; i < 6; i++) put(b, box(0.7, 0.8, 0.7), C.steel, 13.5 + Math.cos(i * 1.047) * 1.3, 6.8, z + Math.sin(i * 1.047) * 1.3, 0, -i * 1.047) }
    put(b, box(1.6, 5, 5), C.silver, 13.7, 2.5, -4.5); put(b, box(0.3, 3.4, 2.4), C.wood, 12.85, 1.7, -4.5)
    put(b, cyl(1.3, 1.5, 11, 12), C.cream, 17, 5.5, -4.5); put(b, new THREE.ConeGeometry(2.3, 3, 4), C.coral, 17, 12.4, -4.5, 0, 0.785); put(b, ball(0.4), C.yellow, 17, 14.2, -4.5)
    put(b, box(0.1, 1.2, 2), C.yellow, 13.5, 9.2, -6.5); put(b, cyl(0.07, 0.07, 3, 6), C.wood, 13.5, 8.3, -7.5)
    put(b, box(1.3, 0.25, 4.4), C.wood, 11, 1.1, 5); put(b, box(0.25, 1.3, 4.4), C.wood, 11.65, 2, 5); for (const z of [3.3, 6.7]) put(b, box(1.1, 1.1, 0.3), C.ink, 11, 0.55, z)
    for (const [z, c, hair] of [[4.2, C.teal, C.silver], [5.8, C.coral, C.ink]]) { put(b, rbox(0.9, 1.5, 1, 0.3), c, 11.1, 2, z); put(b, ball(0.5, 2), '#c98f68', 11, 3.2, z); put(b, ball(0.52, 2), hair, 11.12, 3.32, z); put(b, box(1, 0.4, 0.8), C.ink, 10.5, 1.4, z); put(b, box(0.4, 1.3, 0.8), C.ink, 10.1, 0.75, z) }
    put(b, cyl(0.07, 0.07, 2, 6), C.wood, 9.7, 1, 3.6)
  },
  b => { // three papers
    const books = [[C.teal, 2, 8], [C.coral, 1.7, 7.2], [C.yellow, 1.5, 6.4]]; let y = 0
    books.forEach(([c, h, w], i) => { const r = i * 0.22 - 0.2; put(b, box(6, h * 0.76, w - 0.3), C.white, 13, y + h / 2, 0, 0, r); for (const k of [0.06, 0.94]) put(b, box(6.4, h * 0.13, w), c, 13, y + h * k, 0, 0, r); y += h })
    put(b, cyl(0.3, 0.3, 4.4, 8), C.steel, 13, y + 2.2, 0); put(b, cyl(1, 1, 1.1, 20), C.ink, 13, y + 4.6, 0); put(b, cyl(1.04, 1.04, 0.3, 20), C.yellow, 13, y + 4.7, 0)
  },
  b => { // mailbox
    put(b, box(1, 5, 1), C.wood, 12, 2.5, 0); put(b, box(3.4, 2.4, 5), C.yellow, 12, 6, 0)
    put(b, new THREE.CylinderGeometry(1.7, 1.7, 5, 20, 1, false, 0, 3.1416), C.yellow, 12, 7.2, 0, 1.571, 0, 1.571)
    put(b, box(0.1, 2, 2.8), C.white, 9.9, 6.2, 0.4, 0, 0, 0.12); put(b, box(0.2, 2.6, 0.3), C.coral, 10.2, 8.4, 2); put(b, box(0.2, 0.9, 1.3), C.coral, 10.2, 9.3, 1.5)
  },
]

const HIDE = /* glsl */ `
  float h_ = fract(sin(dot(floor(vW*3.0), vec3(12.9898,78.233,37.719)))*43758.5453);
  if (distance(vW.xz, uCar.xz) > uReveal + h_*7.0 - 3.5) discard;`

export function buildWorld(scene, small) {
  builders.forEach((f, i) => f(matrixAt(stopS(i))))
  // planting, kept clear of the road and the stops
  const line = []; for (let s = 0; s < total; s += 4) line.push(frame(s).p)
  const id = new THREE.Matrix4(), v = new THREE.Vector3()
  for (let i = 0, n = 0; i < 1400 && n < (small ? 190 : 300); i++) {
    const s = rnd() * total, side = rnd() < 0.5 ? -1 : 1, off = 8 + Math.pow(rnd(), 1.6) * 42
    const near = Math.abs(((s - LEAD + GAP / 2) % GAP) - GAP / 2)
    if ((side > 0 && near < 13 && off < 26) || (side < 0 && near < 17 && off < 24)) continue
    const f = frame(s); v.copy(f.p).addScaledVector(f.r, side * off)
    if (line.some(p => p.distanceToSquared(v) < 49)) continue
    tree(id, v.x, v.z, rnd()); n++
  }
  // Petronas Towers, on the skyline by the web years
  { const f = frame(stopS(6) + 20), c = f.p.clone().addScaledVector(f.r, 62)
    for (const z of [-7, 7]) { let y = 0; [[5, 22], [4.3, 8], [3.4, 6], [2.3, 5], [1.2, 3]].forEach(([r, h]) => { put(id, cyl(r * 0.94, r, h, 16), C.silver, c.x, y + h / 2, c.z + z); y += h }); put(id, cyl(0.1, 0.35, 9, 6), C.silver, c.x, y + 4.5, c.z + z) }
    put(id, box(1.6, 1.4, 9), C.steel, c.x, 19, c.z) }
  // hills
  for (let i = 0; i < 34; i++) {
    const f = frame(rnd() * total), side = i % 2 ? 1 : -1, h = 14 + rnd() * 26
    v.copy(f.p).addScaledVector(f.r, side * (85 + rnd() * 50)); put(id, new THREE.ConeGeometry(h * 1.5, h, 9, 3), C.leaf2, v.x, h / 2 - 1, v.z, 0, rnd() * 6)
  }

  const geo = mergeGeometries(parts); parts.length = 0
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = 'varying vec3 vW;uniform vec3 uCar;uniform float uReveal;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + HIDE)
  }
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh)
  scene.add(cloud(geo, small ? 90000 : 240000))
  scene.add(ground(), ...road())

  // toll barrier
  const arm = new THREE.Group(); const bar = new THREE.Mesh(box(5.6, 0.22, 0.22), new THREE.MeshLambertMaterial({ color: C.coral })); bar.position.x = 2.8; arm.add(bar)
  const g = new THREE.Group(); g.applyMatrix4(matrixAt(stopS(0) + 2.5)); arm.position.set(-4.4, 1.3, 0); g.add(arm); scene.add(g)
  return { arm }
}

function cloud(geo, count) {
  const p = geo.attributes.position.array, col = geo.attributes.color.array, tris = p.length / 9, cum = new Float32Array(tris)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let sum = 0
  for (let i = 0; i < tris; i++) {
    a.fromArray(p, i * 9); b.fromArray(p, i * 9 + 3).sub(a); c.fromArray(p, i * 9 + 6).sub(a)
    sum += Math.pow(b.cross(c).length(), 0.62); cum[i] = sum // damp big faces so small details keep points
  }
  const pos = new Float32Array(count * 3), cs = new Float32Array(count * 3)
  for (let k = 0; k < count; k++) {
    const r = rnd() * sum; let lo = 0, hi = tris - 1
    while (lo < hi) { const m = (lo + hi) >> 1; cum[m] < r ? (lo = m + 1) : (hi = m) }
    let u = rnd(), w = rnd(); if (u + w > 1) { u = 1 - u; w = 1 - w }
    for (let j = 0; j < 3; j++) { const o = lo * 9 + j; pos[k * 3 + j] = p[o] + (p[o + 3] - p[o]) * u + (p[o + 6] - p[o]) * w; cs[k * 3 + j] = col[lo * 9 + j] }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cs, 3))
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 color; uniform vec3 uCar,uInk,uSky; uniform float uReveal,uAngle,uPx,uNoise,uTime,uQuiet; varying vec4 vC;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
      void main(){ vec3 p=position; float n=h(position);
        p+=(vec3(h(p.yzx+floor(uTime*8.)),h(p.zxy),h(p.xzy+floor(uTime*8.)))-.5)*uNoise*1.6*step(.45,n);
        vec2 d=p.xz-uCar.xz; float r=length(d);
        float sweep=1.-fract((atan(d.y,d.x)-uAngle)/6.28318); sweep=pow(sweep,7.);
        float a=smoothstep(uReveal-7.,uReveal+4.,r)*(1.-smoothstep(105.,170.,r));
        vC=vec4(mix(mix(uInk,color,.32),vec3(1.,.57,.02),sweep*.85*(1.-smoothstep(40.,95.,r))),a*(.8+.2*sweep));
        vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; vC.a*=1.-uQuiet*(1.-smoothstep(-.25,.0,gl_Position.x/gl_Position.w)); gl_PointSize=a<.01?0.:uPx*clamp((120.+60.*sweep)/-mv.z,2.3,6.); }`,
    fragmentShader: `varying vec4 vC; void main(){ if(length(gl_PointCoord-.5)>.5) discard; gl_FragColor=vC;
      #include <colorspace_fragment>
    }`,
  })
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o
}

export const groundMat = new THREE.MeshLambertMaterial({ color: '#b9cdb9' })
function ground() {
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = 'varying vec3 vW;uniform vec3 uCar,uInk;uniform float uAngle;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      vec2 d_=vW.xz-uCar.xz; float r_=length(d_); float k_=pow(r_,.62)*3.1; float w_=fwidth(k_);
      float ring_=1.-smoothstep(w_*.6,w_*1.7,abs(fract(k_)-.5)); float s_=pow(1.-fract((atan(d_.y,d_.x)-uAngle)/6.28318),5.);
      ring_*=smoothstep(3.,6.,r_)*(1.-smoothstep(22.,58.,r_));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uInk,vec3(1.,.57,.02),s_),ring_*(.16+.6*s_));`)
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1600), groundMat); m.rotation.x = -Math.PI / 2; m.position.set(0, -0.03, -LENGTH / 2); m.receiveShadow = true; return m
}

function strip(from, to, l, r, y, color) {
  const v = [], ix = []; let n = 0
  for (let s = from; ; s = Math.min(to, s + 1.5)) {
    const f = frame(s); for (const o of [l, r]) v.push(f.p.x + f.r.x * o, y, f.p.z + f.r.z * o)
    if (n) ix.push(n * 2 - 2, n * 2 - 1, n * 2, n * 2 - 1, n * 2 + 1, n * 2); n++
    if (s >= to) break
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals()
  return color ? new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color })) : g
}
function road() {
  const end = total - 1, a = strip(0, end, -3.8, 3.8, 0.01, '#46524f'); a.receiveShadow = true
  const lines = [strip(0, end, -3.5, -3.36, 0.03), strip(0, end, 3.36, 3.5, 0.03)]
  for (let s = 2; s < end - 4; s += 6) lines.push(strip(s, s + 2.6, -0.08, 0.08, 0.03))
  const w = new THREE.Mesh(mergeGeometries(lines), new THREE.MeshLambertMaterial({ color: '#f5f8f1' })); w.receiveShadow = true
  return [a, w]
}

export function buildCar() {
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body)
  const mk = (g, c, x, y, z, o = {}) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c, ...o })); m.position.set(x, y, z); m.castShadow = true; body.add(m); return m }
  mk(rbox(1.7, 0.75, 3.1, 0.25), C.yellow, 0, 0.78, 0); mk(rbox(1.5, 0.8, 1.75, 0.22), C.ink, 0, 1.42, 0.15); mk(rbox(1.56, 0.16, 1.85, 0.07), C.yellow, 0, 1.87, 0.15)
  mk(box(1.72, 0.12, 3.12), C.ink, 0, 0.52, 0)
  for (const x of [-0.55, 0.55]) { mk(cyl(0.15, 0.15, 0.1), '#fff7d6', x, 0.85, -1.53, { emissive: '#fff0b0' }).rotation.x = 1.571; mk(box(0.32, 0.12, 0.06), C.coral, x, 0.85, 1.54, { emissive: '#a02010' }) }
  mk(cyl(0.05, 0.05, 0.45), C.steel, 0, 2.1, 0.15)
  const puck = mk(cyl(0.3, 0.3, 0.36, 20), C.silver, 0, 2.45, 0.15); const eye = new THREE.Mesh(box(0.14, 0.2, 0.1), new THREE.MeshBasicMaterial({ color: C.ink })); eye.position.z = -0.29; puck.add(eye)
  const wheels = []
  for (const x of [-0.85, 0.85]) for (const z of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.42, z); const w = new THREE.Mesh(cyl(0.42, 0.42, 0.28, 16).rotateZ(1.571), new THREE.MeshLambertMaterial({ color: C.ink })); w.castShadow = true
    const hub = new THREE.Mesh(box(0.3, 0.42, 0.14), new THREE.MeshLambertMaterial({ color: C.silver })); w.add(hub); pivot.add(w); car.add(pivot); wheels.push({ pivot, w, front: z < 0 })
  }
  return { car, body, puck, wheels }
}

export function buildRain(small) {
  const n = small ? 1400 : 3200, p = new Float32Array(n * 6), e = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { const x = rnd() * 60 - 30, y = rnd() * 26, z = rnd() * 60 - 30; p.set([x, y, z, x, y, z], i * 6); e[i * 2] = 0; e[i * 2 + 1] = 1 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1))
  const u = { uTime: uniforms.uTime, uCar: uniforms.uCar, uAmt: { value: 0 } }
  const streaks = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute float e; uniform float uTime,uAmt; uniform vec3 uCar; varying float a; void main(){ vec3 p=position; float k=fract(sin(dot(position.xz,vec2(12.98,78.2)))*43758.5);
      p.y=mod(p.y-uTime*(26.+k*8.),26.)+e*.9; p.xz=mod(p.xz-uCar.xz+30.,60.)-30.+uCar.xz; p.x+=e*.12; a=k<uAmt?.42:0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying float a; void main(){ if(a<.01) discard; gl_FragColor=vec4(.86,.93,.95,a); }` }))
  streaks.frustumCulled = false
  // false returns: what the rain looks like to the sensor
  const m = small ? 1500 : 3000, q = new Float32Array(m * 3)
  for (let i = 0; i < m; i++) { const r = 2.5 + Math.pow(rnd(), 0.8) * 15, t = rnd() * 6.283; q.set([Math.cos(t) * r, 0.3 + rnd() * 7, Math.sin(t) * r], i * 3) }
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(q, 3))
  const u2 = { uTime: uniforms.uTime, uCar: uniforms.uCar, uPx: uniforms.uPx, uAmt: { value: 0 }, uFilter: { value: 0 } }
  const noise = new THREE.Points(g2, new THREE.ShaderMaterial({ uniforms: u2, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime,uAmt,uFilter,uPx; uniform vec3 uCar; varying float a; void main(){ float k=fract(sin(dot(position,vec3(12.98,78.2,37.7)))*43758.5);
      float f=fract(k*7.+uTime*1.7); vec3 p=position+uCar; p.y-=f*1.6; a=k<uAmt*(1.-uFilter)?1.-f*.6:0.; vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=a<.01?0.:uPx*clamp(100./-mv.z,2.5,8.); }`,
    fragmentShader: `varying float a; void main(){ if(a<.01||length(gl_PointCoord-.5)>.5) discard; gl_FragColor=vec4(1.,.42,.26,a); }` }))
  noise.frustumCulled = false
  return { streaks, noise, u, u2 }
}
