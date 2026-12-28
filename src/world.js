// The road and everything beside it. Static geometry is merged into one mesh and
// sampled into one point cloud: the cloud is what the LiDAR sees far away, and each
// object springs up as a solid once the car is within the reveal radius.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const GAP = 52, LEAD = 24, STOPS = 12, REVEAL = 40
export const stopS = i => LEAD + i * GAP
const LENGTH = stopS(STOPS - 1) + 60

let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }

const pts = []
for (let i = 0; i <= 17; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.95) * 15, 0, (-i * LENGTH) / 16.2))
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
const beside = (s, off) => { const f = frame(s); return f.p.addScaledVector(f.r, off) }

// ---- land ----
const line = []; for (let s = 0; s <= total; s += 3) { const f = frame(s); line.push([f.p.x, f.p.z, f.r.x, f.r.z, s]) }
const lakes = [[0.5, 34, 19], [1.5, -33, 20], [3.5, -36, 22], [5.5, 36, 19], [7.5, -34, 21], [8.5, 37, 20], [9.5, -34, 19]].map(([g, off, r]) => { const p = beside(LEAD + g * GAP, off); return [p.x, p.z, r] })
const wave = (x, z) => Math.sin(x * 0.047 + 1.3) * Math.cos(z * 0.041) + 0.55 * Math.sin(x * 0.11 + z * 0.083) + 0.3 * Math.sin(x * 0.23 - z * 0.19)
function height(x, z) {
  let m = 1e9, k; for (const l of line) { const d = (l[0] - x) ** 2 + (l[1] - z) ** 2; if (d < m) { m = d; k = l } }
  const d = Math.sqrt(m), right = (x - k[0]) * k[2] + (z - k[1]) * k[3] > 0, near = Math.abs(((k[4] - LEAD + GAP / 2 + GAP) % GAP) - GAP / 2)
  const flat = right && near < 16 ? 24 : 12, w = wave(x, z)
  let h = sm(flat, flat + 14, d) * (0.9 + w * 1.1) + Math.pow(sm(flat + 22, 135, d), 1.4) * (30 + w * 17)
  for (const [lx, lz, r] of lakes) h += (-2.6 - h) * (1 - sm(0.5, 1, Math.hypot(x - lx, z - lz) / r)) * sm(9, 16, d)
  return d < flat ? -0.03 : h - 0.03
}

export const uniforms = {
  uCar: { value: new THREE.Vector3() }, uReveal: { value: 0 }, uAngle: { value: 0 },
  uInk: { value: new THREE.Color() }, uPx: { value: 1 }, uNoise: { value: 0 }, uQuiet: { value: 0 }, uTime: { value: 0 },
}
const POP = 'uniform vec3 uCar;uniform float uReveal,uTime;float pop(float d){float u=clamp((uReveal-d)/11.,0.,1.)-1.;return 1.+2.7*u*u*u+1.7*u*u;}\n'
export const popAt = d => { const u = Math.min(1, Math.max(0, (uniforms.uReveal.value - d) / 11)) - 1; return Math.max(0.0001, 1 + 2.7 * u ** 3 + 1.7 * u * u) }
const inject = (mat, code, decl = '') => { mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, uniforms); sh.vertexShader = decl + POP + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + code) }; mat.customProgramCacheKey = () => code; return mat }

// ---- modelling kit ----
let parts = [], anchor = new THREE.Vector3(), always = false
export const lives = []
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(1, 1, 1), col = new THREE.Color()
function put(base, geo, color, x, y, z, rx = 0, ry = 0, rz = 0, topColor) {
  const g = geo.index ? geo.toNonIndexed() : geo
  g.deleteAttribute('uv')
  M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V1)
  g.applyMatrix4(M).applyMatrix4(base)
  const P = g.attributes.position.array, n = P.length / 3, a = new Float32Array(n * 3), an = new Float32Array(n * 4), delay = always ? -999 : rnd() * 5
  g.computeBoundingBox(); const y0 = g.boundingBox.min.y, yh = g.boundingBox.max.y - y0 || 1, c0 = new THREE.Color(color), c1 = topColor && new THREE.Color(topColor)
  for (let i = 0; i < n; i++) {
    if (i % 3 === 0) { // one shade per facet, darker near the ground
      const y = (P[i * 3 + 1] + P[i * 3 + 4] + P[i * 3 + 7]) / 3
      col.copy(c0); if (c1) col.lerp(c1, (y - y0) / yh)
      col.multiplyScalar((0.95 + rnd() * 0.1) * (0.74 + 0.26 * sm(-0.1, 2.4, y - anchor.y)))
    }
    a.set([col.r, col.g, col.b], i * 3); an.set([anchor.x, anchor.y, anchor.z, delay], i * 4)
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('aA', new THREE.BufferAttribute(an, 4))
  g.computeVertexNormals()
  parts.push(g)
}
// a part of a landmark that moves by itself
function live(base, x, y, z, build, update, glow = 0, opacity = 1) {
  const keep = [parts, anchor]; parts = []; anchor = new THREE.Vector3(0, -9, 0)
  build(new THREE.Matrix4()); const geo = mergeGeometries(parts); [parts, anchor] = keep; geo.deleteAttribute('aA')
  const mat = glow ? new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(glow, glow, glow), transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ vertexColors: true })
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = !glow; mesh.position.set(x, y, z)
  const g = new THREE.Group(); base.decompose(g.position, g.quaternion, g.scale); g.add(mesh); lives.push({ g, mesh, update, at: anchor.clone() })
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const rbox = (w, h, d, r = 0.3) => new RoundedBoxGeometry(w, h, d, 2, r)
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n)
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d)
function blob(r, d = 1, squash = 0.8) { // rough boulder, bush or crown
  const g = ball(r, d), p = g.attributes.position, k = rnd() * 9
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 1 + 0.16 * Math.sin(x * 4 / r + k) * Math.cos(z * 3.4 / r + k) + 0.1 * Math.sin(y * 5 / r + k); p.setXYZ(i, x * s, y * s * squash, z * s) }
  return g
}

const C = { cream: '#efe6cf', white: '#f7f8f2', teal: '#119c94', ink: '#1b2a49', steel: '#9fb0c3', yellow: '#ffc629', coral: '#f45b45', blue: '#2b7fe0', leaf: '#3fb56a', leaf2: '#1f8a5f', lime: '#a5d84e', wood: '#9a6b42', silver: '#dfe7f0', sign: '#1d4e9e', rock: '#8c9bb0', pink: '#ff8fb8' }

function palm(b, x, y, z) {
  const h = 4 + rnd() * 3.5, lean = (rnd() - 0.5) * 1.8, seg = 5; let px = x, py = y
  for (let i = 0; i < seg; i++) { const nx = x + lean * ((i + 1) / seg) ** 2, ny = y + (h * (i + 1)) / seg; put(b, cyl(0.17 - i * 0.012, 0.23 - i * 0.012, h / seg + 0.08, 6), i % 2 ? C.wood : '#86592f', (px + nx) / 2, (py + ny) / 2, z, 0, 0, -Math.atan2(nx - px, h / seg)); px = nx; py = ny }
  const n = 8, a0 = rnd() * 6
  for (let i = 0; i < n; i++) { // each frond is a folded strip that arcs down
    const L = 2.5 + rnd() * 0.8, v = [], w = [0.1, 0.46, 0.42, 0.02], Y = [0, 0.5, 0.25, -0.75]
    for (let k = 0; k < 3; k++) { const q = (j, side) => [(L * j) / 3, Y[j] - Math.abs(side) * 0.16, side * w[j]]; for (const s of [1, -1]) { const A = q(k, 0), B = q(k, s), D = q(k + 1, 0), F = q(k + 1, s); v.push(...(s > 0 ? [A, B, D, B, F, D] : [A, D, B, B, D, F]).flat(), ...(s > 0 ? [A, D, B, B, D, F] : [A, B, D, B, F, D]).flat()) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(v.length), 3))
    put(b, g, i % 2 ? C.leaf : C.leaf2, px, py, z, 0, a0 + (i / n) * 6.283, 0, C.lime)
  }
  for (let i = 0; i < 3; i++) put(b, ball(0.17, 0), C.wood, px + Math.cos(i * 2.1) * 0.25, py - 0.2, z + Math.sin(i * 2.1) * 0.25)
}
function rainTree(b, x, y, z) {
  const f = rnd(), [lo, mid, hi] = f < 0.16 ? ['#d94f8c', C.pink, '#ffc4d9'] : f < 0.3 ? ['#d9542b', '#ff8a3c', '#ffc65a'] : [C.leaf2, C.leaf, C.lime] // tecoma and flame trees
  const h = 2.2 + rnd() * 1.8, k = 0.85 + rnd() * 0.5, a = rnd() * 6
  put(b, cyl(0.16 * k, 0.34 * k, h, 6), C.wood, x, y + h / 2, z)
  for (let i = 0; i < 3; i++) { const t = a + i * 2.1; put(b, cyl(0.07, 0.13, 1.7, 5), C.wood, x + Math.cos(t) * 0.55, y + h + 0.3, z + Math.sin(t) * 0.55, Math.sin(t) * 0.75, 0, -Math.cos(t) * 0.75); put(b, blob((1.25 + rnd() * 0.45) * k, 1, 0.62), lo, x + Math.cos(t) * 1.3 * k, y + h + 1, z + Math.sin(t) * 1.3 * k, 0, 0, 0, mid) }
  put(b, blob(1.55 * k, 1, 0.7), mid, x, y + h + 1.75, z, 0, 0, 0, hi)
}
function conifer(b, x, y, z) { const k = 0.8 + rnd() * 0.7; put(b, cyl(0.13, 0.2, 1, 5), C.wood, x, y + 0.5, z); for (let i = 0; i < 4; i++) put(b, new THREE.ConeGeometry((1.35 - i * 0.28) * k, 1.5 * k, 7), C.leaf2, x, y + 1.3 + i * 0.85 * k, z, 0, i, 0, C.leaf) }
function banana(b, x, y, z) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(); put(b, blob(0.9, 1, 0.13).scale(1, 1, 0.34).translate(0.85, 0, 0), C.lime, x, y + 0.9, z, 0, a, 0.75 + rnd() * 0.3, C.leaf) } put(b, cyl(0.12, 0.2, 1.1, 6), C.lime, x, y + 0.5, z) }
const at = (x, z, f) => { const y = height(x, z); if (y < -0.4) return false; anchor = new THREE.Vector3(x, y, z); f(new THREE.Matrix4(), x, y, z); return true }
function kampung(b, x, y, z) { // stilt house
  const base = new THREE.Matrix4().makeRotationY(Math.floor(rnd() * 4) * 1.571 + 0.3).setPosition(x, y, z), wall = [C.teal, C.coral, C.blue, C.yellow][Math.floor(rnd() * 4)]
  for (const u of [-2, 0, 2]) for (const v of [-1.5, 1.5]) put(base, cyl(0.12, 0.14, 1.8, 6), C.wood, u, 0.6, v)
  put(base, box(5.2, 0.25, 4), C.wood, 0, 1.45, 0); put(base, box(4.4, 1.9, 3), wall, 0, 2.5, 0.2)
  put(base, new THREE.CylinderGeometry(0.02, 3, 1.9, 4, 1).rotateY(0.785).scale(1.45, 1, 1.05), '#8a4b32', 0, 4.35, 0, 0, 0, 0, '#c0714a')
  put(base, box(0.8, 1.4, 0.1), C.cream, 0, 2.3, -1.35); for (const u of [-1.4, 1.4]) put(base, box(0.8, 0.7, 0.1), C.white, u, 2.6, -1.35)
  for (let i = 0; i < 4; i++) put(base, box(1.2, 0.14, 0.4), C.wood, 0, 0.25 + i * 0.36, -3.3 + i * 0.38)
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
    live(b, 9.6, 9.6, 0, m => { put(m, rbox(1.4, 1.6, 1.4, 0.15), C.yellow, 0, 0, 0); put(m, cyl(0.4, 0.55, 0.9), C.ink, 0.8, -0.6, 0, 0, 0, 0.9) }, (o, t) => (o.position.z = Math.sin(t * 0.9) * 3.6))
    live(b, 11.55, 5, 0, m => put(m, box(0.06, 7.4, 0.12), '#ff5a3c', 0, 0, 0), (o, t) => (o.position.z = Math.sin(t * 0.9) * 3.6), 2.2)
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
    live(b, 12.5, 5.9, 0, m => {
    for (let i = 0; i < 10; i++) {
      const g = new THREE.SphereGeometry(5, 4, 5, (i / 10) * 6.2832, 0.6283, 0, 1.15); g.scale(1, 0.7, 1)
      put(m, g, i % 2 ? C.yellow : C.white, 0, 0, 0)
      const g2 = new THREE.SphereGeometry(4.95, 4, 5, (i / 10) * 6.2832, 0.6283, 0, 1.15); g2.scale(1, 0.7, 1)
      g2.setIndex([...g2.index.array].reverse()); put(m, g2, i % 2 ? '#c4921a' : C.steel, 0, 0, 0)
    }
    }, (o, t) => { o.rotation.y = t * 0.25; o.rotation.z = Math.sin(t * 1.4) * 0.03 })
    put(b, cyl(0.9, 0.9, 1.3, 20), C.ink, 11, 1.2, 0); put(b, cyl(0.95, 0.95, 0.3, 20), C.yellow, 11, 1.95, 0)
    put(b, cyl(1, 1, 6, 16), C.silver, 11, 3, 7.5); put(b, cyl(1.03, 1.03, 3.6, 16), C.blue, 11, 1.8, 7.5); put(b, cyl(1.6, 1, 1, 16), C.ink, 11, 6.5, 7.5)
    for (let i = 0; i < 6; i++) put(b, box(0.1, 0.1, 0.8), C.ink, 9.94, 1 + i * 0.85, 7.5)
  },
  b => { // three papers
    const books = [[C.teal, 2, 8], [C.coral, 1.7, 7.2], [C.yellow, 1.5, 6.4]]; let y = 0
    books.forEach(([c, h, w], i) => { const r = i * 0.22 - 0.2; put(b, box(6, h * 0.76, w - 0.3), C.white, 13, y + h / 2, 0, 0, r); for (const k of [0.06, 0.94]) put(b, box(6.4, h * 0.13, w), c, 13, y + h * k, 0, 0, r); y += h })
    put(b, cyl(0.3, 0.3, 4.4, 8), C.steel, 13, y + 2.2, 0); put(b, cyl(1, 1, 1.1, 20), C.ink, 13, y + 4.6, 0); put(b, cyl(1.04, 1.04, 0.3, 20), C.yellow, 13, y + 4.7, 0)
  },
  b => { // karaoke stage
    put(b, cyl(6, 6.4, 0.9, 32), C.ink, 13, 0.45, 0); put(b, cyl(5.4, 5.4, 0.2, 32), C.coral, 13, 1, 0)
    live(b, 13, 1, 0, m => { put(m, cyl(0.95, 0.6, 6, 20), C.ink, 0, 3.4, 0); put(m, cyl(1.35, 1.05, 0.7, 20), C.yellow, 0, 6.6, 0); put(m, ball(1.75, 2), C.silver, 0, 8, 0) }, (o, t) => { o.rotation.x = 0.2 + Math.sin(t * 2.2) * 0.14; o.rotation.z = Math.cos(t * 1.1) * 0.06 })
    for (const [z, k] of [[-4.6, 0], [4.6, 2]]) live(b, 15.5, 0.9, z, m => put(m, new THREE.ConeGeometry(1.7, 15, 14, 1, true).translate(0, -7.5, 0).rotateX(Math.PI), '#ffd98a', 0, 0, 0), (o, t) => { o.rotation.z = 0.12 + Math.sin(t * 0.8 + k) * 0.22; o.rotation.x = Math.sin(t * 0.6 + k) * 0.35 }, 1, 0.16)
    for (const z of [-7, 7]) { put(b, box(2.4, 5.4, 2.4), C.ink, 13, 2.7, z); for (const [y, r] of [[1.7, 0.95], [3.9, 0.6]]) { put(b, cyl(r, r, 0.2, 20), C.silver, 11.75, y, z, 0, 0, 1.571); put(b, cyl(r * 0.5, r * 0.5, 0.25, 16), C.coral, 11.7, y, z, 0, 0, 1.571) } }
  },
  b => { // contract and pen
    put(b, box(8, 0.6, 12), C.wood, 13, 0.3, 0); put(b, box(0.3, 9, 6.6), C.white, 13, 5, -1, 0, 0, -0.12)
    for (let i = 0; i < 6; i++) put(b, box(0.12, 0.28, i === 5 ? 2.2 : i === 0 ? 3 : 5), i ? C.steel : C.teal, 12.35 + i * -0.105 + 0.95 - 0.1, 8.3 - i * 0.95, i === 5 ? -2.4 : i === 0 ? -2 : -1, 0, 0, -0.12)
    put(b, box(0.12, 0.12, 2.6), C.ink, 12.35, 2.2, 0.6, 0.12, 0, -0.12)
    live(b, 11.1, 2.1, 0.6, m => { put(m, cyl(0.42, 0.42, 6, 12), C.sign, 0, 4.1, 0); put(m, new THREE.ConeGeometry(0.42, 1.2, 12), C.yellow, 0, 0.55, 0, Math.PI) }, (o, t) => { const k = (t * 0.45) % 1; o.rotation.x = 0.42 + Math.sin(t * 9) * 0.03; o.position.z = 1.6 - k * 2.3; o.position.y = 2.1 + Math.sin(t * 14) * 0.08 })
    for (let i = 0; i < 5; i++) put(b, box(3, 0.25, 2.4), i % 2 ? C.cream : C.coral, 11.5, 0.75 + i * 0.26, -5.5, 0, i * 0.12)
  },
  b => { // kindergarten
    put(b, box(6, 4, 7), C.cream, 14.5, 2, -1); put(b, cyl(3.4, 3.4, 8, 3), C.coral, 14.5, 5, -1, 1.571, 0, 0)
    put(b, box(0.2, 2.6, 1.6), C.blue, 11.45, 1.3, -1); for (const z of [-3.2, 1.2]) put(b, box(0.2, 1.3, 1.3), C.teal, 11.45, 2.3, z)
    const col = [C.coral, C.yellow, C.blue, C.leaf]
    ;[[9.6, 0.9, 4.6], [9.8, 0.9, 6.6], [9.7, 2.7, 5.6], [10, 0.9, -6.4]].forEach((p, i) => put(b, rbox(1.75, 1.75, 1.75, 0.2), col[i], ...p, 0, i * 0.3))
  },
  b => { // the game's castle and princess tower, and a bench for two
    for (const z of [-7.5, -1.5]) { put(b, cyl(1.5, 1.8, 6.5, 12), C.steel, 13.5, 3.25, z); for (let i = 0; i < 6; i++) put(b, box(0.7, 0.8, 0.7), C.steel, 13.5 + Math.cos(i * 1.047) * 1.3, 6.8, z + Math.sin(i * 1.047) * 1.3, 0, -i * 1.047) }
    put(b, box(1.6, 5, 5), C.silver, 13.7, 2.5, -4.5); put(b, box(0.3, 3.4, 2.4), C.wood, 12.85, 1.7, -4.5)
    put(b, cyl(1.3, 1.5, 11, 12), C.cream, 17, 5.5, -4.5); put(b, new THREE.ConeGeometry(2.3, 3, 4), C.coral, 17, 12.4, -4.5, 0, 0.785); put(b, ball(0.4), C.yellow, 17, 14.2, -4.5)
    live(b, 13.5, 9.2, -7.4, m => put(m, box(0.1, 1.2, 2.1), C.yellow, 0, 0, 1.05), (o, t) => { o.rotation.y = Math.sin(t * 3) * 0.35; o.rotation.x = Math.sin(t * 4) * 0.06 }); put(b, cyl(0.07, 0.07, 3, 6), C.wood, 13.5, 8.3, -7.5)
    put(b, box(1.3, 0.25, 4.4), C.wood, 11, 1.1, 5); put(b, box(0.25, 1.3, 4.4), C.wood, 11.65, 2, 5); for (const z of [3.3, 6.7]) put(b, box(1.1, 1.1, 0.3), C.ink, 11, 0.55, z)
    for (const [z, c, hair] of [[4.2, C.teal, C.silver], [5.8, C.coral, C.ink]]) { put(b, rbox(0.9, 1.5, 1, 0.3), c, 11.1, 2, z); put(b, ball(0.5, 2), '#c98f68', 11, 3.2, z); put(b, ball(0.52, 2), hair, 11.12, 3.32, z); put(b, box(1, 0.4, 0.8), C.ink, 10.5, 1.4, z); put(b, box(0.4, 1.3, 0.8), C.ink, 10.1, 0.75, z) }
    put(b, cyl(0.07, 0.07, 2, 6), C.wood, 9.7, 1, 3.6)
  },
  b => { // robot running a workflow
    put(b, cyl(4.6, 5, 0.6, 8), C.steel, 13, 0.3, -1.5)
    for (const z of [-2.5, -0.5]) { put(b, rbox(1.3, 1.6, 1.1, 0.25), C.ink, 13, 1.4, z) }
    put(b, rbox(2.6, 3.4, 3.8, 0.55), C.white, 13, 3.9, -1.5); put(b, rbox(0.3, 1.5, 2.2, 0.12), C.teal, 11.65, 4, -1.5); put(b, cyl(0.55, 0.55, 0.6, 10), C.steel, 13, 5.8, -1.5)
    put(b, rbox(0.95, 2.8, 0.95, 0.35), C.teal, 13, 3.8, -4)
    live(b, 13, 7.2, -1.5, m => { put(m, rbox(2.6, 2.2, 3.4, 0.6), C.white, 0, 0, 0); put(m, rbox(0.3, 1.2, 2.7, 0.12), C.ink, -1.25, 0, 0); for (const z of [-0.65, 0.65]) put(m, ball(0.27, 2), C.yellow, -1.42, 0.05, z); put(m, cyl(0.07, 0.07, 1, 6), C.steel, 0, 1.5, 0); put(m, ball(0.28, 1), C.coral, 0, 2.05, 0); for (const z of [-1.8, 1.8]) put(m, cyl(0.45, 0.45, 0.3, 12), C.teal, 0, 0, z, 1.571) }, (o, t) => { o.rotation.y = Math.sin(t * 0.8) * 0.35; o.rotation.x = Math.sin(t * 1.6) * 0.07 })
    live(b, 13, 5.1, 0.9, m => { put(m, rbox(0.95, 3, 0.95, 0.35), C.teal, 0, 1.3, 0); put(m, ball(0.65, 1), C.white, 0, 3.1, 0) }, (o, t) => (o.rotation.x = 0.55 + Math.sin(t * 4.5) * 0.35))
    const N = [[10.5, 1.4, -6.4], [12.5, 4, -8.4], [12.5, 1.4, -10.8], [11, 6.3, -11]], K = [C.coral, C.yellow, C.leaf, C.blue]
    N.forEach((n, i) => { put(b, rbox(0.7, 1.7, 1.9, 0.25), K[i], ...n); put(b, ball(0.3), C.white, n[0] - 0.4, n[1], n[2]) })
    for (const [p, q] of [[0, 1], [0, 2], [1, 3]]) { const A = new THREE.Vector3(...N[p]), D = new THREE.Vector3(...N[q]).sub(A), g = cyl(0.09, 0.09, D.length(), 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, D.clone().normalize())); put(b, g, C.ink, ...A.clone().addScaledVector(D, 0.5).toArray()); live(b, 0, 0, 0, m => put(m, ball(0.26, 1), '#ffd35a', 0, 0, 0), (o, t) => o.position.copy(A).addScaledVector(D, (t * 0.55 + p * 0.5) % 1), 1.8) }
    live(b, 11, 11, 3.4, m => { put(m, rbox(0.8, 2.4, 4.6, 0.38), C.leaf, 0, 0, 0); put(m, new THREE.ConeGeometry(0.5, 1.4, 4), C.leaf, 0, -1.5, -1.6, 3.5); for (const z of [-1.3, 0, 1.3]) put(m, ball(0.34), C.white, -0.45, 0, z) }, (o, t) => { o.position.y = 11 + Math.sin(t * 1.6) * 0.25; o.rotation.x = Math.sin(t * 1.3) * 0.05 })
  },
  b => { // mailbox
    put(b, box(1, 5, 1), C.wood, 12, 2.5, 0); put(b, box(3.4, 2.4, 5), C.yellow, 12, 6, 0)
    put(b, new THREE.CylinderGeometry(1.7, 1.7, 5, 20, 1, false, 0, 3.1416), C.yellow, 12, 7.2, 0, 1.571, 0, 1.571)
    put(b, box(0.1, 2, 2.8), C.white, 9.9, 6.2, 0.4, 0, 0, 0.12); live(b, 10.2, 7.1, 2, m => { put(m, box(0.2, 2.6, 0.3), C.coral, 0, 1.3, 0); put(m, box(0.2, 0.9, 1.3), C.coral, 0, 2.2, -0.5) }, (o, t) => (o.rotation.x = Math.max(0, Math.sin(t * 1.2)) * 1.1))
  },
]


export function buildWorld(scene, small) {
  builders.forEach((f, i) => { const b = matrixAt(stopS(i)); anchor = new THREE.Vector3(i ? 12.5 : 0, 0, 0).applyMatrix4(b); f(b) })
  const clear = (s, side, off) => { const near = Math.abs(((s - LEAD + GAP / 2 + GAP) % GAP) - GAP / 2); return !((side > 0 && near < 13 && off < 27) || (side < 0 && near < 27 && off < 23)) }
  const farFromRoad = (x, z, d) => !line.some(l => (l[0] - x) ** 2 + (l[1] - z) ** 2 < d * d)
  // planting in groves, so there are clearings between them
  for (let i = 0, n = 0; i < 700 && n < (small ? 48 : 85); i++) {
    const s = rnd() * total, side = rnd() < 0.5 ? -1 : 1, off = 9 + Math.pow(rnd(), 1.5) * 50; if (!clear(s, side, off)) continue
    const c = beside(s, side * off), kind = rnd(); n++
    for (let j = 0, m = 2 + rnd() * 4; j < m; j++) {
      const x = c.x + (rnd() - 0.5) * 11, z = c.z + (rnd() - 0.5) * 11; if (!farFromRoad(x, z, 6.5)) continue
      at(x, z, kind < 0.36 ? palm : kind < 0.72 ? rainTree : kind < 0.88 ? conifer : banana)
      const bx = x + (rnd() - 0.5) * 5, bz = z + (rnd() - 0.5) * 5
      if (farFromRoad(bx, bz, 5.5)) at(bx, bz, rnd() < 0.6 ? (b, x, y, z) => put(b, blob(0.45 + rnd() * 0.5, 1, 0.75), C.leaf2, x, y + 0.25, z, 0, 0, 0, C.lime) : (b, x, y, z) => put(b, blob(0.4 + rnd() * 0.7, 0, 0.7), C.rock, x, y + 0.15, z, 0, rnd() * 3, 0, C.silver))
    }
  }
  for (const [g, off] of [[0.55, -17], [1.4, 18], [2.5, -18], [2.62, -27], [3.5, 20], [4.5, -18], [6.45, -19], [6.6, 21], [7.5, 19], [8.55, -18], [9.5, 20]]) { const p = beside(LEAD + g * GAP, off); at(p.x, p.z, kampung) }
  // sampans on the lakes
  lakes.forEach(([x, z, r], i) => live(new THREE.Matrix4().makeRotationY(i).setPosition(x, -0.75, z), r * 0.15, 0, 0, m => { put(m, new THREE.CylinderGeometry(0.75, 0.4, 0.6, 4, 1).rotateY(0.785).scale(2.8, 1, 0.95), C.wood, 0, 0.2, 0, 0, 0, 0, C.coral); put(m, new THREE.CylinderGeometry(0.9, 0.9, 1.6, 9, 1, true, 0, Math.PI).rotateZ(1.571).rotateX(-1.571), C.yellow, 0, 0.5, 0) }, (o, t) => { o.rotation.z = Math.sin(t * 1.3 + i) * 0.06; o.position.y = Math.sin(t * 1.1 + i) * 0.08; o.position.x = r * 0.15 + Math.sin(t * 0.15 + i) * 3 }))
  // Kuala Lumpur on the skyline, always solid
  always = true
  { const c = beside(stopS(6) + 34, 92), id = new THREE.Matrix4(); anchor = new THREE.Vector3(c.x, 0, c.z)
    for (const z of [-8, 8]) { let y = 4; [[5, 26], [4.3, 8], [3.4, 6], [2.3, 5], [1.2, 3]].forEach(([r, h]) => { put(id, cyl(r * 0.94, r, h, 12), C.silver, c.x, y + h / 2, c.z + z); y += h }); put(id, cyl(0.1, 0.35, 9, 6), C.silver, c.x, y + 4.5, c.z + z) }
    put(id, box(1.6, 1.4, 10), C.steel, c.x, 25, c.z)
    for (let i = 0; i < 16; i++) { const h = 12 + rnd() * 20, w = 5 + rnd() * 5; put(id, box(w, h, w), [C.silver, C.steel, C.cream][i % 3], c.x + (rnd() - 0.4) * 34, h / 2 + 2, c.z + (i - 8) * 8 + (Math.abs(i - 8) < 2 ? 24 : 0)) } }
  always = false

  const geo = mergeGeometries(parts); parts = []
  const code = 'float k_=pop(distance(aA.xz,uCar.xz)+aA.w); transformed=aA.xyz+(transformed-aA.xyz)*k_;'
  const mesh = new THREE.Mesh(geo, inject(new THREE.MeshLambertMaterial({ vertexColors: true }), code, 'attribute vec4 aA;'))
  mesh.customDepthMaterial = inject(new THREE.MeshDepthMaterial(), code, 'attribute vec4 aA;')
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh)
  scene.add(cloud(geo, small ? 90000 : 240000), terrain(), ...road())
  lives.forEach(l => scene.add(l.g))
  const grass = plants(scene, small, clear), water = lake(); scene.add(water)

  // toll barrier
  const arm = new THREE.Group(), bar = new THREE.Mesh(box(5.6, 0.22, 0.22), new THREE.MeshLambertMaterial({ color: C.coral })); bar.position.x = 2.8; bar.castShadow = true; arm.add(bar)
  for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(box(0.6, 0.24, 0.24), new THREE.MeshLambertMaterial({ color: C.white })); w.position.x = 1 + i * 1.4; arm.add(w) }
  const g = new THREE.Group(); g.applyMatrix4(matrixAt(stopS(0) + 2.5)); arm.position.set(-4.4, 1.3, 0); g.add(arm); scene.add(g)
  return { arm, grass, water, lamps: lampposts(scene), air: air(scene) }
}
function cloud(geo, count) {
  const p = geo.attributes.position.array, col = geo.attributes.color.array, an = geo.attributes.aA.array, tris = p.length / 9, cum = new Float32Array(tris)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let sum = 0
  for (let i = 0; i < tris; i++) {
    a.fromArray(p, i * 9); b.fromArray(p, i * 9 + 3).sub(a); c.fromArray(p, i * 9 + 6).sub(a)
    sum += Math.pow(b.cross(c).length(), 0.62); cum[i] = sum // damp big faces so small details keep points
  }
  const pos = new Float32Array(count * 3), cs = new Float32Array(count * 3), as = new Float32Array(count * 4)
  for (let k = 0; k < count; k++) {
    const r = rnd() * sum; let lo = 0, hi = tris - 1
    while (lo < hi) { const m = (lo + hi) >> 1; cum[m] < r ? (lo = m + 1) : (hi = m) }
    let u = rnd(), w = rnd(); if (u + w > 1) { u = 1 - u; w = 1 - w }
    for (let j = 0; j < 4; j++) as[k * 4 + j] = an[lo * 12 + j]
    for (let j = 0; j < 3; j++) { const o = lo * 9 + j; pos[k * 3 + j] = p[o] + (p[o + 3] - p[o]) * u + (p[o + 6] - p[o]) * w; cs[k * 3 + j] = col[lo * 9 + j] }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); g.setAttribute('aA', new THREE.BufferAttribute(as, 4))
  const m = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 color; attribute vec4 aA; uniform vec3 uCar,uInk; uniform float uReveal,uAngle,uPx,uNoise,uTime,uQuiet; varying vec4 vC;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
      void main(){ vec3 p=position; float n=h(position);
        p+=(vec3(h(p.yzx+floor(uTime*8.)),h(p.zxy),h(p.xzy+floor(uTime*8.)))-.5)*uNoise*1.6*step(.45,n);
        vec2 d=p.xz-uCar.xz; float r=length(d);
        float sweep=1.-fract((atan(d.y,d.x)-uAngle)/6.28318); sweep=pow(sweep,7.);
        float da=distance(aA.xz,uCar.xz)+aA.w; float a=smoothstep(uReveal-9.,uReveal+1.,da)*(1.-smoothstep(110.,170.,r))*step(-500.,aA.w); p.y+=(1.-smoothstep(uReveal-2.,uReveal+8.,da))*n*1.5;
        vC=vec4(mix(mix(uInk,color,.45),vec3(1.,.57,.02),sweep*.85*(1.-smoothstep(40.,95.,r))),a*(.8+.2*sweep));
        vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; vC.a*=1.-uQuiet*(1.-smoothstep(-.25,.0,gl_Position.x/gl_Position.w)); gl_PointSize=a<.01?0.:uPx*clamp((120.+60.*sweep)/-mv.z,2.3,6.); }`,
    fragmentShader: `varying vec4 vC; void main(){ if(length(gl_PointCoord-.5)>.5) discard; gl_FragColor=vC;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const o = new THREE.Points(g, m); o.frustumCulled = false; return o
}


export const groundMat = new THREE.MeshLambertMaterial({ vertexColors: true })
function terrain() {
  const cell = 5, nx = 62, nz = Math.ceil((LENGTH + 190) / cell), H = [], v = [], c = []
  const X = i => (i - nx / 2) * cell, Z = j => 80 - j * cell
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H.push(height(X(i), Z(j)))
  const P = (i, j) => [X(i), H[j * (nx + 1) + i], Z(j)]
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = P(i, j), b = P(i + 1, j), d = P(i, j + 1), e = P(i + 1, j + 1)
    for (const tri of (i + j) % 2 ? [[a, b, d], [b, e, d]] : [[a, b, e], [a, e, d]]) {
      const y = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, steep = Math.max(...tri.map(p => p[1])) - Math.min(...tri.map(p => p[1])), k = 0.96 + rnd() * 0.08
      // multiplied by the weather's ground colour: sand by the water, forest on slopes, rock at the top
      if (y < -0.25) col.setRGB(1.35, 1.12, 0.8); else col.setRGB(1, 1, 1).lerp(new THREE.Color(0.58, 0.84, 0.92), sm(3, 22, y)).lerp(new THREE.Color(0.95, 0.98, 1.5), sm(28, 46, y) * 0.8 + sm(5, 8, steep) * 0.2)
      col.multiplyScalar(k); for (const p of tri) { v.push(...p); c.push(col.r, col.g, col.b) }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals()
  groundMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = 'varying vec3 vW;uniform vec3 uCar,uInk;uniform float uAngle,uReveal;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      vec2 d_=vW.xz-uCar.xz; float r_=length(d_); float k_=pow(r_,.62)*3.1; float w_=fwidth(k_);
      float ring_=1.-smoothstep(w_*.6,w_*1.7,abs(fract(k_)-.5)); float s_=pow(1.-fract((atan(d_.y,d_.x)-uAngle)/6.28318),6.);
      ring_*=smoothstep(3.,6.,r_)*(1.-smoothstep(20.,min(58.,uReveal+16.),r_));
      gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uInk,vec3(1.,.62,.05),s_),ring_*(.06+.62*s_));`)
  }
  const m = new THREE.Mesh(g, groundMat); m.receiveShadow = true; m.frustumCulled = false; return m
}

function lake() {
  const g = new THREE.PlaneGeometry(310, LENGTH + 190, 62, Math.ceil((LENGTH + 190) / 5)).rotateX(-Math.PI / 2); g.translate(0, 0, 80 - (LENGTH + 190) / 2)
  const m = inject(new THREE.MeshPhongMaterial({ flatShading: true, shininess: 70, specular: '#ffffff', transparent: true, opacity: 0.88 }), 'transformed.y+=sin(position.x*.9+uTime*1.1)*.13+cos(position.z*.8-uTime*.9)*.13+sin((position.x+position.z)*.5+uTime*.7)*.08;')
  const w = new THREE.Mesh(g, m); w.position.y = -0.75; w.receiveShadow = true; w.frustumCulled = false; return w
}

function plants(scene, small, clear) {
  const o = new THREE.Object3D(), out = [], keep = parts
  const scatter = (geo, n, color, wind) => {
    const mat = inject(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true }), `vec3 ip_=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; transformed*=pop(distance(ip_.xz,uCar.xz)); transformed.x+=sin(uTime*2.1+ip_.x*.35+ip_.z*.28)*${wind}*position.y;`)
    const m = new THREE.InstancedMesh(geo, mat, n); let k = 0
    for (let i = 0; i < n * 6 && k < n; i++) {
      const s = rnd() * total, side = rnd() < 0.5 ? -1 : 1, off = 4.7 + Math.pow(rnd(), 1.7) * 26, near = Math.abs(((s - LEAD + GAP / 2 + GAP) % GAP) - GAP / 2)
      if (side > 0 && near < 10 && off > 5.6 && off < 21) continue
      const p = beside(s, side * off), y = height(p.x, p.z); if (y < -0.3 || line.some(l => (l[0] - p.x) ** 2 + (l[1] - p.z) ** 2 < 20)) continue
      o.position.set(p.x, y, p.z); o.rotation.y = rnd() * 6; o.scale.setScalar(0.6 + rnd() * 0.8); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, color()); k++
    }
    m.count = k; m.frustumCulled = false; m.receiveShadow = true; scene.add(m); out.push(m); return m
  }
  const id = new THREE.Matrix4(); anchor = new THREE.Vector3(0, -9, 0)
  parts = []; for (let i = 0; i < 6; i++) { const a = i * 1.05, h = 0.5 + rnd() * 0.45; put(id, new THREE.ConeGeometry(0.075, h, 3).translate(0, h / 2, 0), '#d9e0d0', Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35, '#ffffff') }
  const tuft = mergeGeometries(parts); tuft.deleteAttribute('aA')
  scatter(tuft, small ? 2200 : 6500, () => new THREE.Color().setHSL(0.24 + rnd() * 0.08, 0.45, 0.72 + rnd() * 0.2), 0.22)
  const grass = out[0].material
  parts = []; put(id, cyl(0.025, 0.03, 0.6, 4), '#4f9d55', 0, 0.3, 0)
  const stem = parts[0]; stem.deleteAttribute('aA'); parts = []
  for (let i = 0; i < 5; i++) put(id, ball(0.13, 0), '#ffffff', Math.cos(i * 1.257) * 0.15, 0.64, Math.sin(i * 1.257) * 0.15); put(id, ball(0.1, 0), '#ffe08a', 0, 0.7, 0)
  const bloom = mergeGeometries([stem, ...parts.map(p => (p.deleteAttribute('aA'), p))]); parts = keep
  const cs = ['#ff6b5a', '#ffd34d', '#ffffff', '#ff9ec0'].map(c => new THREE.Color(c)); scatter(bloom, small ? 260 : 700, () => cs[Math.floor(rnd() * 4)], 0.12)
  return grass
}

function lampposts(scene) {
  const n = (STOPS - 1) * 2, keep = parts, id = new THREE.Matrix4(); parts = []; anchor = new THREE.Vector3(0, -9, 0)
  put(id, cyl(0.08, 0.13, 5.2, 7), C.ink, 0, 2.6, 0); put(id, box(1.7, 0.1, 0.12), C.ink, 0.8, 5.15, 0); put(id, rbox(0.75, 0.16, 0.36, 0.06), C.ink, 1.55, 5.1, 0)
  const post = mergeGeometries(parts); post.deleteAttribute('aA'); parts = keep
  const code = 'vec3 ip_=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz; transformed*=pop(distance(ip_.xz,uCar.xz));'
  const glow = new THREE.MeshBasicMaterial({ color: '#ffe3a0' }), pool = new THREE.MeshBasicMaterial({ color: '#ffd37a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#666'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); pool.map = new THREE.CanvasTexture(c)
  const sets = [[post, new THREE.MeshLambertMaterial({ vertexColors: true })], [box(0.6, 0.06, 0.28).translate(1.55, 4.99, 0), glow], [new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2).translate(1.9, 0.06, 0), pool]].map(([g, m]) => new THREE.InstancedMesh(g, inject(m, code), n))
  for (let i = 0; i < n; i++) { const s = stopS(i >> 1) + (i % 2 ? 20 : 14), side = i % 2 ? 1 : -1, m = matrixAt(s).multiply(new THREE.Matrix4().makeTranslation(side * 4.7, 0, 0)); if (side > 0) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI)); sets.forEach(o => o.setMatrixAt(i, m)) }
  sets.forEach(o => { o.frustumCulled = false; scene.add(o) }); sets[0].castShadow = true
  return { glow, pool }
}

function air(scene) { // sky dome, clouds, birds
  const u = { uTop: { value: new THREE.Color() }, uLow: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0.62, 0.24, -0.75).normalize() }, uNight: { value: 0 }, uTime: uniforms.uTime }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(290, 32, 20), new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 uTop,uLow,uSun,uDir; uniform float uNight,uTime;
      void main(){ vec3 n=normalize(d); vec3 c=mix(uLow,uTop,pow(clamp(n.y*1.7,0.,1.),.75)); float s=dot(n,uDir);
        c=mix(c,uSun,smoothstep(.9978,.9983,s)*.95+pow(max(s,0.),40.)*.28);
        vec3 g=n*130.; vec3 f=fract(g)-.5; float h=fract(sin(dot(floor(g),vec3(12.98,78.23,37.7)))*43758.5); c+=uNight*step(.988,h)*smoothstep(.28,.0,length(f))*smoothstep(.05,.3,n.y)*(.6+.4*sin(uTime*2.+h*900.));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); dome.renderOrder = -1; dome.frustumCulled = false; scene.add(dome)
  const mat = new THREE.MeshLambertMaterial({ flatShading: true, fog: false }), clouds = []
  for (let i = 0; i < 26; i++) {
    const gs = []; for (let j = 0, n = 3 + (i % 3); j < n; j++) { const g = blob(4 + rnd() * 3.5, 1, 0.55); g.translate(j * 5 - n * 2.5, rnd() * 1.4, rnd() * 4); gs.push(g) }
    const m = new THREE.Mesh(mergeGeometries(gs), mat), p = beside((i / 26) * total * 1.15, (i % 2 ? 1 : -1) * (45 + rnd() * 80)); m.position.set(p.x, 44 + rnd() * 24, p.z - 40); m.userData.x = p.x; m.scale.setScalar(0.7 + rnd() * 0.7); clouds.push(m); scene.add(m)
  }
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, 0, 0, 0.35, 1.5, 0, 0.25], 3))
  const bm = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.DoubleSide }), birds = Array.from({ length: 9 }, (_, i) => { const g = new THREE.Group(), l = new THREE.Mesh(wing, bm), r = new THREE.Mesh(wing, bm); r.scale.x = -1; g.add(l, r); g.userData = { l, r, i }; scene.add(g); return g })
  return { u, dome, mat, clouds, birds, bm }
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
  const end = total - 1, a = strip(0, end, -3.8, 3.8, 0.01, '#46536b'); a.receiveShadow = true
  const edge = strip(0, end, -4.3, 4.3, -0.005, '#ecd9ac'); edge.receiveShadow = true
  const lines = [strip(0, end, -3.5, -3.36, 0.03), strip(0, end, 3.36, 3.5, 0.03)]
  for (let s = 2; s < end - 4; s += 6) lines.push(strip(s, s + 2.6, -0.08, 0.08, 0.03))
  const w = new THREE.Mesh(mergeGeometries(lines), new THREE.MeshLambertMaterial({ color: '#f5f8f1' })); w.receiveShadow = true
  return [edge, a, w]
}

export function buildCar() {
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body)
  const mk = (g, c, x, y, z, o = {}) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c, ...o })); m.position.set(x, y, z); m.castShadow = true; body.add(m); return m }
  mk(rbox(1.7, 0.75, 3.1, 0.25), C.yellow, 0, 0.78, 0); mk(rbox(1.5, 0.8, 1.75, 0.22), C.ink, 0, 1.42, 0.15); mk(rbox(1.56, 0.16, 1.85, 0.07), C.yellow, 0, 1.87, 0.15)
  mk(box(1.72, 0.12, 3.12), C.ink, 0, 0.52, 0); mk(rbox(1.5, 0.2, 0.3, 0.08), C.ink, 0, 0.6, -1.6); mk(rbox(1.5, 0.2, 0.3, 0.08), C.ink, 0, 0.6, 1.6)
  for (const x of [-0.88, 0.88]) { for (const z of [-1, 1]) mk(rbox(0.3, 0.2, 1.1, 0.09), C.ink, x, 0.92, z); mk(rbox(0.12, 0.16, 0.24, 0.05), C.yellow, x * 1.08, 1.35, -0.6); mk(box(0.02, 0.5, 0.02), C.ink, x * 0.97, 0.8, 0.1) }
  for (const z of [-0.45, 0.8]) mk(box(1.3, 0.06, 0.07), C.steel, 0, 2.0, z); mk(rbox(0.7, 0.3, 0.5, 0.07), C.coral, 0.28, 2.14, 0.7); mk(cyl(0.012, 0.012, 1.1, 4), C.ink, -0.65, 2.4, 0.9)
  mk(box(0.5, 0.18, 0.03), C.white, 0, 0.62, 1.77); mk(box(1.2, 0.5, 0.02), '#9fd6dc', 0, 1.45, -0.74)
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

// small pooled shards, for sign bursts and wheel dust
export function particles(scene, geo, n, mat) {
  const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), P = Array.from({ length: n }, () => ({ life: 0 })); let next = 0
  m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color('#fff')); scene.add(m)
  return {
    emit(pos, vel, life, size, color, g = 0) { const p = P[next]; Object.assign(p, { pos: pos.clone(), vel, life, max: life, size, g, rot: Math.random() * 6 }); if (color) { m.setColorAt(next, color); m.instanceColor.needsUpdate = true } next = (next + 1) % n },
    step(dt) { P.forEach((p, i) => { if (p.life > 0) { p.life -= dt; p.vel.y -= p.g * dt; p.pos.addScaledVector(p.vel, dt); if (p.pos.y < 0.06 && p.g) { p.pos.y = 0.06; p.vel.multiplyScalar(0.5); p.vel.y = Math.abs(p.vel.y) } o.position.copy(p.pos); o.rotation.set(p.rot + p.life * 5, p.rot + p.life * 7, 0); o.scale.setScalar(Math.max(0, p.size * Math.sin(Math.min(1, p.life / p.max) * Math.PI * (p.g ? 0.5 : 1)))) } else o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); m.instanceMatrix.needsUpdate = true },
  }
}
// a road sign that carries one skill
const plate = (r, d) => { const s = new THREE.Shape(), k = 0.2; s.moveTo(-r + k, -r); s.lineTo(r - k, -r); s.quadraticCurveTo(r, -r, r, -r + k); s.lineTo(r, r - k); s.quadraticCurveTo(r, r, r - k, r); s.lineTo(-r + k, r); s.quadraticCurveTo(-r, r, -r, r - k); s.lineTo(-r, -r + k); s.quadraticCurveTo(-r, -r, -r + k, -r); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).rotateZ(Math.PI / 4).translate(0, 0, -d / 2) }
let sg
export function skillSign(tex) {
  sg ||= { a: plate(0.86, 0.1), b: plate(0.76, 0.16), f: new THREE.PlaneGeometry(1.9, 1.9), h: new THREE.TorusGeometry(0.85, 0.05, 6, 28).rotateX(Math.PI / 2), am: new THREE.MeshLambertMaterial({ color: C.ink }), bm: new THREE.MeshLambertMaterial({ color: C.yellow, emissive: '#5c3d00' }) }
  const g = new THREE.Group(), face = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ map: tex, transparent: true }); face.add(new THREE.Mesh(sg.a, sg.am), new THREE.Mesh(sg.b, sg.bm))
  for (const s of [1, -1]) { const p = new THREE.Mesh(sg.f, fm); p.position.z = s * 0.135; if (s < 0) p.rotation.y = Math.PI; face.add(p) }
  face.children[0].castShadow = true; const ring = new THREE.Mesh(sg.h, new THREE.MeshBasicMaterial({ color: '#ffc629', transparent: true, opacity: 0.8 })); ring.position.y = 0.08; face.position.y = 1.65; g.add(face, ring); g.userData = { face, ring }; return g
}

// chapter gantries and the parts the car gains at each one
export const CHAPTERS = [[0, 'LiDAR and cars'], [5, 'Backend'], [8, 'Full stack'], [9, 'AI automation']].map(([i, name], n) => ({ n, name, s: stopS(i) + 29 }))
export function buildGates(scene, label) {
  return CHAPTERS.map(c => {
    const g = new THREE.Group(); g.applyMatrix4(matrixAt(c.s)); const mk = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m }
    for (const x of [-5.4, 5.4]) { mk(box(0.4, 7.4, 0.4), C.steel, x, 3.7, 0); mk(box(0.9, 0.5, 0.9), C.ink, x, 0.25, 0) } for (const y of [6.3, 7.2]) mk(box(11.2, 0.22, 0.22), C.steel, 0, y, 0)
    for (let i = 0; i < 9; i++) mk(box(0.1, 1.05, 0.1), C.steel, -4.8 + i * 1.2, 6.75, 0).rotation.z = i % 2 ? 0.7 : -0.7
    mk(rbox(9.4, 2.7, 0.2, 0.1), C.sign, 0, 6.6, 0.3); const f = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 2.5), new THREE.MeshBasicMaterial({ map: label(c.n + 1, c.name), transparent: true })); f.position.set(0, 6.6, 0.42); g.add(f)
    scene.add(g); return { ...c, g, at: g.position }
  })
}
export function buildUpgrades(car) {
  const m = (p, g, c, x, y, z, basic) => { const o = new THREE.Mesh(g, new (basic ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)({ color: c })); o.position.set(x, y, z); o.castShadow = !basic; p.add(o); return o }
  const hitch = new THREE.Group(); hitch.position.z = 1.6; car.add(hitch)
  const rack = new THREE.Group(), screen = new THREE.Group(), bot = new THREE.Group(); hitch.add(rack); rack.add(screen)
  m(rack, box(0.12, 0.1, 0.9), C.ink, 0, 0.5, 0.4); m(rack, rbox(1.6, 0.25, 1.9, 0.08), C.ink, 0, 0.6, 1.75); const wheels = [-0.85, 0.85].map(x => m(rack, cyl(0.38, 0.38, 0.24, 14).rotateZ(1.571), C.ink, x, 0.4, 1.8)), leds = []
  for (let i = 0; i < 3; i++) { m(rack, rbox(1.45, 0.36, 1.6, 0.07), i % 2 ? C.steel : C.silver, 0, 0.94 + i * 0.4, 1.75); for (let j = 0; j < 4; j++) leds.push(m(rack, box(0.1, 0.08, 0.04), '#7dff9a', -0.5 + j * 0.2, 0.94 + i * 0.4, 2.57, true)) }
  screen.position.set(0, 1.98, 1.75); m(screen, box(0.3, 0.3, 0.3), C.ink, 0, 0.1, 0); m(screen, rbox(2, 1.35, 0.16, 0.07), C.ink, 0, 0.9, 0); m(screen, box(1.84, 1.18, 0.02), '#f5f8f1', 0, 0.9, 0.09, true); m(screen, box(1.84, 0.2, 0.03), '#ee5a3a', 0, 1.39, 0.095, true)
  for (const [w, h, x, y, c] of [[0.75, 0.6, -0.42, 0.88, '#2f86cf'], [0.65, 0.12, 0.42, 1.1, '#22312f'], [0.65, 0.12, 0.42, 0.9, '#a3b0ac'], [0.4, 0.16, 0.3, 0.64, '#ffc629']]) m(screen, box(w, h, 0.03), c, x, y, 0.1, true)
  bot.position.set(-0.32, 1.97, -0.35); bot.scale.setScalar(1.25); car.add(bot); m(bot, rbox(0.42, 0.42, 0.34, 0.1), C.white, 0, 0.24, 0); const head = new THREE.Group(); head.position.y = 0.66; bot.add(head); m(head, rbox(0.54, 0.4, 0.42, 0.12), C.white, 0, 0, 0); m(head, rbox(0.42, 0.2, 0.06, 0.03), C.ink, 0, 0, -0.2); m(head, rbox(0.3, 0.12, 0.04, 0.02), C.teal, 0, 0, 0.21); m(head, cyl(0.02, 0.02, 0.24, 5), C.ink, 0, 0.3, 0); m(head, ball(0.07), C.coral, 0, 0.44, 0)
  const arm = new THREE.Group(); arm.position.set(-0.27, 0.36, 0); bot.add(arm); m(arm, rbox(0.12, 0.42, 0.12, 0.05), C.teal, 0, 0.18, 0); m(bot, rbox(0.12, 0.34, 0.12, 0.05), C.teal, 0.28, 0.24, 0)
  return { hitch, wheels, leds, head, arm, list: [null, rack, screen, bot] }
}
