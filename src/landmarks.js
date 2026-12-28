// Everything built by hand beside the road: twelve landmarks, the forest, the fishing village, boats, city and biplane.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { U } from './sky.js'
import { GAP, LEAD, STOPS, stopS, rnd, sm, clamp, frame, matrixAt, beside, nearStop, locate, height } from './land.js'

const UP = new THREE.Vector3(0, 1, 0)
export const popAt = d => { const u = clamp((38 - d) / 12) - 1; return Math.max(0.0001, 1 + 2.7 * u ** 3 + 1.7 * u * u) }
const std = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, ...o })

// ---- modelling kit ----
let parts = []
export const lives = []
const M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(1, 1, 1), col = new THREE.Color()
function put(base, geo, color, x, y, z, rx = 0, ry = 0, rz = 0, topColor) {
  const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv')
  M.compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V1); g.applyMatrix4(M).applyMatrix4(base)
  const P = g.attributes.position.array, n = P.length / 3, a = new Float32Array(n * 3)
  g.computeBoundingBox(); const y0 = g.boundingBox.min.y, yh = g.boundingBox.max.y - y0 || 1, c0 = new THREE.Color(color), c1 = topColor && new THREE.Color(topColor)
  for (let i = 0; i < n; i += 3) { // one shade per facet
    const y = (P[i * 3 + 1] + P[i * 3 + 4] + P[i * 3 + 7]) / 3; col.copy(c0); if (c1) col.lerp(c1, (y - y0) / yh); col.multiplyScalar(0.96 + rnd() * 0.08); for (let j = 0; j < 3; j++) col.toArray(a, (i + j) * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); parts.push(g)
}
const gather = f => { const keep = parts; parts = []; f(new THREE.Matrix4()); const g = mergeGeometries(parts); parts = keep; return g }
function live(base, x, y, z, build, update, glow = 0, opacity = 1) { // a part that moves by itself
  const mat = glow ? new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(glow, glow, glow), transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide }) : std()
  const mesh = new THREE.Mesh(gather(build), mat); mesh.castShadow = mesh.receiveShadow = !glow; mesh.position.set(x, y, z)
  const g = new THREE.Group(); base.decompose(g.position, g.quaternion, g.scale); g.add(mesh); lives.push({ g, mesh, update })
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

// ---- trees: tall faceted crowns, some golden, some in flower ----
const crown = (b, r, h, y, lo, hi, x = 0, z = 0) => { const g = ball(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) * 0.5 + 0.5, w = r * (1.18 - 0.62 * t) * (1 + 0.12 * Math.sin(p.getX(i) * 7 + p.getZ(i) * 5)); p.setXYZ(i, p.getX(i) * w, p.getY(i) * h, p.getZ(i) * w) } put(b, g, lo, x, y + h, z, 0, rnd() * 6, 0, hi) }
const wood = (b, h, r = 0.2) => put(b, cyl(r * 0.6, r, h, 6), '#7a5136', 0, h / 2, 0)
const KINDS = [
  b => { wood(b, 1.4); crown(b, 1.25, 2.7, 0.9, '#1f6a3c', '#8fc246') },
  b => { wood(b, 1.2); crown(b, 1.05, 2.1, 0.8, '#2b7a3a', '#b4cf4a') },
  b => { wood(b, 1.2); crown(b, 1.15, 2.4, 0.8, '#b9781f', '#ffd25a') },
  b => { wood(b, 3.4, 0.32); for (const [x, z, r] of [[-1.3, 0.3, 1.5], [1.2, 0.7, 1.4], [0.1, -1.2, 1.5]]) crown(b, r, 0.95, 2.9, '#1f6a3c', '#79b545', x, z); crown(b, 1.6, 1.1, 3.9, '#2f8040', '#a9cf52') },
  b => { wood(b, 3, 0.28); for (const [x, z, r] of [[-1.2, 0.3, 1.3], [1.1, 0.6, 1.3], [0, -1.1, 1.3]]) crown(b, r, 0.85, 2.6, '#c2447c', '#ff9ec4', x, z); crown(b, 1.4, 1, 3.4, '#e0679a', '#ffd0e0') },
  b => palm(b, 0, 0, 0), b => palm(b, 0, 0, 0),
  b => { put(b, blob(0.9, 1, 0.75), '#2b7a3a', 0, 0.4, 0, 0, 0, 0, '#a5cf4e'); put(b, blob(0.6, 1, 0.75), '#2b7a3a', 0.8, 0.25, 0.4, 0, 0, 0, '#a5cf4e') },
  b => { put(b, blob(1.1, 1, 0.7), '#6d6259', 0, 0.3, 0, 0, 0, 0, '#b7a48e'); put(b, blob(0.55, 1, 0.7), '#6d6259', 1, 0.1, 0.5, 0, 0, 0, '#b7a48e') },
]
function forest(scene, small) {
  const mat = std({ roughness: 0.78 }), o = new THREE.Object3D(), cells = new Map(), tint = new THREE.Color(), lim = small ? 1100 : 2600
  mat.onBeforeCompile = sh => { sh.uniforms.uTime = U.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph_=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17; transformed.xz+=vec2(.055,.035)*max(position.y-1.,0.)*(sin(uTime*1.1+ph_)+.35*sin(uTime*2.7+ph_*2.));') }
  for (let i = 0, n = 0; i < lim * 5 && n < lim; i++) {
    const s = rnd() * (stopS(STOPS - 1) + 200), left = rnd() < 0.72, near = nearStop(s), off = left ? (near < 32 ? 25 : 12) + Math.pow(rnd(), 1.5) * 150 : 9 + Math.pow(rnd(), 1.2) * 48
    if (!left && near < 15 && off < 31) continue
    const p = beside(s, left ? -off : off), grove = Math.sin(p.x * 0.07 + 2) * Math.cos(p.z * 0.06) + 0.5 * Math.sin(p.x * 0.19 + p.z * 0.13); if (grove < (left ? -0.35 : 0.05) + rnd() * 0.5) continue
    const at = locate(p.x, p.z); if (at.d < 8.5) continue
    const y = height(p.x, p.z, at); if (y < 0.9) continue
    const r = rnd(), kind = y < 5 && !left ? (r < 0.6 ? 5 : r < 0.8 ? 6 : 7) : left ? (off > 80 ? (r < 0.7 ? 0 : r < 0.9 ? 1 : 2) : r < 0.32 ? 0 : r < 0.5 ? 1 : r < 0.63 ? 2 : r < 0.8 ? 3 : r < 0.87 ? 4 : r < 0.94 ? 7 : 8) : r < 0.2 ? 1 : r < 0.34 ? 2 : r < 0.45 ? 3 : r < 0.53 ? 4 : r < 0.72 ? 5 : r < 0.9 ? 7 : 8
    o.position.set(p.x, y - 0.25, p.z); o.rotation.set(0, rnd() * 6.3, 0); o.scale.setScalar((0.75 + rnd() * 0.7) * (off > 70 ? 1.5 : 1)); o.updateMatrix()
    const key = kind + ':' + Math.floor(-p.z / 130); (cells.get(key) || cells.set(key, []).get(key)).push(o.matrix.clone()); n++
  }
  const geos = KINDS.map(gather)
  for (const [key, list] of cells) { const m = new THREE.InstancedMesh(geos[+key.split(':')[0]], mat, list.length); list.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, tint.setScalar(0.85 + rnd() * 0.3)) }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m) }
}

export function buildWorld(scene, small) {
  const solid = std(), place = f => { parts = []; f(); const m = new THREE.Mesh(mergeGeometries(parts), solid); parts = []; m.castShadow = m.receiveShadow = true; scene.add(m) }
  builders.forEach((f, i) => place(() => f(matrixAt(stopS(i)))))
  // villages down at the waterline
  for (const [g, n] of [[0.55, 4], [2.45, 5], [4.6, 4], [7.5, 5], [9.55, 4]]) place(() => { for (let k = 0; k < n; k++) {
    const s = LEAD + g * GAP + (k - n / 2) * 8; let off = 26, p, y; do { off += 1.5; p = beside(s, off); y = height(p.x, p.z) } while (y > 1.6 + (k % 2) * 2.4 && off < 90)
    kampung(new THREE.Matrix4(), p.x, Math.max(y, 0.4) + 0.3, p.z)
  } })
  // fishing boats
  for (let i = 0; i < 13; i++) { const p = beside(LEAD + i * 62, 88 + (i * 37) % 70); live(new THREE.Matrix4().makeRotationY(i * 1.7).setPosition(p.x, 0, p.z), 0, 0, 0, m => { put(m, new THREE.CylinderGeometry(0.9, 0.45, 0.9, 4, 1).rotateY(0.785).scale(3.4, 1, 1.05), [C.coral, C.blue, C.teal][i % 3], 0, 0.3, 0, 0, 0, 0, C.white); put(m, rbox(1.6, 1.1, 1.2, 0.1), C.cream, -0.6, 1.2, 0); put(m, box(1.9, 0.12, 1.5), C.coral, -0.6, 1.8, 0); put(m, cyl(0.04, 0.05, 2.6, 5), C.wood, 1, 1.8, 0) }, (o, t) => { o.rotation.z = Math.sin(t * 1.3 + i) * 0.05; o.position.y = Math.sin(t * 1.1 + i) * 0.1; o.position.x = Math.sin(t * 0.12 + i) * 5 }) }
  lives.forEach(l => scene.add(l.g))
  // Kuala Lumpur across the bay, with its windows lit after dark
  { const c = beside(stopS(6) + 150, 300), id = new THREE.Matrix4().makeTranslation(c.x, 0, c.z)
    const g = gather(() => {
      put(id, cyl(118, 150, 9, 22), '#4f8f4a', 0, 0, 10, 0, 0, 0, '#8fb84a')
      for (const z of [-15, 15]) { let y = 4; [[9.5, 52], [8, 16], [6.4, 12], [4.4, 10], [2.4, 6]].forEach(([r, h]) => { put(id, cyl(r * 0.95, r, h, 14), C.silver, -20, y + h / 2, z); y += h }); put(id, cyl(0.2, 0.7, 18, 6), C.silver, -20, y + 9, z) }
      put(id, box(3, 2.8, 22), C.steel, -20, 48, 0); put(id, cyl(1.6, 2.6, 66, 10), C.cream, 24, 36, 78); put(id, cyl(7, 4, 7, 14), C.silver, 24, 70, 78); put(id, cyl(0.3, 1.2, 22, 6), C.cream, 24, 84, 78)
      for (let i = 0; i < 40; i++) { const h = 16 + rnd() * 46, w = 9 + rnd() * 9, a = rnd() * 6.28, r = 34 + rnd() * 72; put(id, box(w, h, w), [C.silver, C.steel, C.cream, '#c9b9a8'][i % 4], Math.cos(a) * r, h / 2 + 3, 10 + Math.sin(a) * r, 0, rnd()) } })
    const mat = std({ roughness: 0.4 }); mat.onBeforeCompile = sh => { sh.uniforms.uNight = U.uNight; sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;'); sh.fragmentShader = 'varying vec3 vW;uniform float uNight;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', 'vec3 q_=vec3((vW.x+vW.z)*.62,vW.y*.62,(vW.x-vW.z)*.62); vec3 id_=floor(q_); vec3 fr_=fract(q_); float on_=step(.68,fract(sin(dot(id_,vec3(12.98,78.23,37.71)))*43758.5))*step(.45,fr_.y)*step(9.,vW.y); totalEmissiveRadiance+=uNight*on_*mix(vec3(1.,.62,.26),vec3(.7,.85,1.),step(.8,fract(id_.x*.37+id_.y*.13)))*1.1;') }
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m) }
  forest(scene, small)
  // toll barrier
  const arm = new THREE.Group(); for (let i = 0; i < 8; i++) { const w = new THREE.Mesh(box(0.7, 0.2, 0.12), new THREE.MeshStandardMaterial({ color: i % 2 ? C.white : '#d8321c', roughness: 0.4 })); w.position.x = 0.35 + i * 0.7; w.castShadow = true; arm.add(w) }
  const g = new THREE.Group(); g.applyMatrix4(matrixAt(stopS(0) + 2.5)); arm.position.set(-4.4, 1.2, 0); g.add(arm); scene.add(g)
  return { arm, lamps: lampposts(scene), birds: birds(scene), plane: biplane(scene) }
}

function lampposts(scene) {
  const n = (STOPS - 1) * 2, post = gather(id => { put(id, cyl(0.07, 0.12, 5.6, 8), '#2a3340', 0, 2.8, 0); put(id, box(1.9, 0.08, 0.1), '#2a3340', 0.9, 5.55, 0); put(id, rbox(0.8, 0.12, 0.34, 0.05), '#2a3340', 1.7, 5.5, 0) })
  const glow = new THREE.MeshBasicMaterial({ color: '#ffe3a0' }), pool = new THREE.MeshBasicMaterial({ color: '#ffb84a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, '#555'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); pool.map = new THREE.CanvasTexture(c)
  const sets = [[post, std({ metalness: 0.4, roughness: 0.5 })], [box(0.66, 0.05, 0.26).translate(1.7, 5.42, 0), glow], [new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2).translate(2.2, 0.09, 0), pool]].map(([g, m]) => new THREE.InstancedMesh(g, m, n))
  for (let i = 0; i < n; i++) { const m = matrixAt(stopS(i >> 1) + (i % 2 ? 24 : 17)).multiply(new THREE.Matrix4().makeTranslation((i % 2 ? 1 : -1) * 5, 0, 0)); if (i % 2) m.multiply(new THREE.Matrix4().makeRotationY(Math.PI)); sets.forEach(o => o.setMatrixAt(i, m)) }
  sets.forEach(o => { o.frustumCulled = false; scene.add(o) }); sets[0].castShadow = true; return { glow, pool }
}
function birds(scene) {
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, 0, 0, 0.35, 1.5, 0, 0.25], 3)); const bm = new THREE.MeshBasicMaterial({ color: '#f4efe6', side: THREE.DoubleSide })
  return Array.from({ length: 9 }, (_, i) => { const g = new THREE.Group(), l = new THREE.Mesh(wing, bm), r = new THREE.Mesh(wing, bm); r.scale.x = -1; g.add(l, r); g.userData = { l, r, i }; scene.add(g); return g })
}
// a small seaplane that keeps you company, drawing two ribbons behind it
function biplane(scene) {
  const g = new THREE.Group(), body = new THREE.Mesh(gather(m => {
    put(m, new THREE.CylinderGeometry(0.62, 0.22, 5, 10).rotateX(-1.571), '#12a79a', 0, 0, 0.4, 0, 0, 0, '#3fd0bd'); put(m, cyl(0.64, 0.64, 0.7, 10), C.cream, 0, 0, -2.3, 1.571); put(m, ball(0.3), C.coral, 0, 0, -2.8)
    for (const y of [-0.35, 1.15]) put(m, rbox(8.4, 0.14, 1.35, 0.06), y > 0 ? '#ffe9c4' : '#fff4de', 0, y, -0.9); for (const x of [-3.2, -1.1, 1.1, 3.2]) for (const z of [-1.3, -0.5]) put(m, cyl(0.04, 0.04, 1.5, 5), C.wood, x, 0.4, z)
    put(m, rbox(2.9, 0.1, 0.8, 0.04), '#fff4de', 0, 0.15, 2.6); put(m, rbox(0.1, 1.2, 0.9, 0.04), C.coral, 0, 0.7, 2.6); put(m, ball(0.32, 1), C.wood, 0, 0.7, 0.2); for (const x of [-0.8, 0.8]) put(m, rbox(0.4, 0.35, 3.4, 0.15), '#fff4de', x, -1.3, -0.6), put(m, cyl(0.04, 0.04, 1, 5), C.wood, x, -0.8, -0.8) }), std({ roughness: 0.35 }))
  body.castShadow = true; g.add(body); const prop = new THREE.Mesh(box(2.4, 0.14, 0.05), new THREE.MeshStandardMaterial({ color: '#5a3b22' })); prop.position.z = -2.95; g.add(prop); g.scale.setScalar(1.25); scene.add(g)
  const n = 70, ribbons = [-5.1, 5.1].map(x => { const geo = new THREE.BufferGeometry(), p = new Float32Array(n * 6), a = new Float32Array(n * 2), ix = []; for (let i = 0; i < n; i++) { a[i * 2] = a[i * 2 + 1] = (1 - i / n) ** 1.5; if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2) } geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('a', new THREE.BufferAttribute(a, 1)); geo.setIndex(ix)
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;void main(){gl_FragColor=vec4(1.15,1.1,1.,v*.75);}' })); m.frustumCulled = false; scene.add(m); return { x, geo, p } })
  const v = new THREE.Vector3(); let started
  return { g, prop, trail() { g.updateMatrixWorld(); for (const r of ribbons) { v.set(r.x / 1.25, 0.4, -0.3).applyMatrix4(g.matrixWorld); if (!started) for (let i = 0; i < n; i++) r.p.set([v.x, v.y, v.z, v.x, v.y, v.z], i * 6); r.p.copyWithin(6, 0, (n - 1) * 6); r.p.set([v.x, v.y - 0.09, v.z, v.x, v.y + 0.09, v.z], 0); r.geo.attributes.position.needsUpdate = true } started = true } }
}
