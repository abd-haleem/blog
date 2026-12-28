// Rain, sparks, skill signs, chapter gantries and the parts the car picks up.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { U } from './sky.js'
import { matrixAt, stopS, rnd } from './land.js'

export const uPx = { value: 1 }
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d)
const rbox = (w, h, d, r = 0.3) => new RoundedBoxGeometry(w, h, d, 2, r)
const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n)
const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d)
const C = { cream: '#efe6cf', white: '#f7f8f2', teal: '#119c94', ink: '#1b2a49', steel: '#9fb0c3', yellow: '#ffc629', coral: '#f45b45', blue: '#2b7fe0', leaf: '#3fb56a', leaf2: '#1f8a5f', lime: '#a5d84e', wood: '#9a6b42', silver: '#dfe7f0', sign: '#1d4e9e', rock: '#8c9bb0', pink: '#ff8fb8' }
export function buildRain(small) {
  const n = small ? 1400 : 3200, p = new Float32Array(n * 6), e = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) { const x = rnd() * 60 - 30, y = rnd() * 26, z = rnd() * 60 - 30; p.set([x, y, z, x, y, z], i * 6); e[i * 2] = 0; e[i * 2 + 1] = 1 }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1))
  const u = { uTime: U.uTime, uCar: U.uCar, uAmt: { value: 0 } }
  const streaks = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute float e; uniform float uTime,uAmt; uniform vec3 uCar; varying float a; void main(){ vec3 p=position; float k=fract(sin(dot(position.xz,vec2(12.98,78.2)))*43758.5);
      p.y=mod(p.y-uTime*(26.+k*8.),26.)+e*.9; p.xz=mod(p.xz-uCar.xz+30.,60.)-30.+uCar.xz; p.y+=uCar.y; p.x+=e*.12; a=k<uAmt?.42:0.; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying float a; void main(){ if(a<.01) discard; gl_FragColor=vec4(.86,.93,.95,a); }` }))
  streaks.frustumCulled = false
  // false returns: what the rain looks like to the sensor
  const m = small ? 1500 : 3000, q = new Float32Array(m * 3)
  for (let i = 0; i < m; i++) { const r = 2.5 + Math.pow(rnd(), 0.8) * 15, t = rnd() * 6.283; q.set([Math.cos(t) * r, 0.3 + rnd() * 7, Math.sin(t) * r], i * 3) }
  const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(q, 3))
  const u2 = { uTime: U.uTime, uCar: U.uCar, uPx: uPx, uAmt: { value: 0 }, uFilter: { value: 0 } }
  const noise = new THREE.Points(g2, new THREE.ShaderMaterial({ uniforms: u2, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime,uAmt,uFilter,uPx; uniform vec3 uCar; varying float a; void main(){ float k=fract(sin(dot(position,vec3(12.98,78.2,37.7)))*43758.5);
      float f=fract(k*7.+uTime*1.7); vec3 p=position+uCar; p.y-=f*1.6; a=k<uAmt*(1.-uFilter)?1.-f*.6:0.; vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=a<.01?0.:uPx*clamp(100./-mv.z,2.5,8.); }`,
    fragmentShader: `varying float a; void main(){ if(a<.01||length(gl_PointCoord-.5)>.5) discard; gl_FragColor=vec4(1.,.42,.26,a); }` }))
  noise.frustumCulled = false
  return { streaks, noise, u, u2 }
}
export function particles(scene, geo, n, mat) {
  const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D(), P = Array.from({ length: n }, () => ({ life: 0 })); let next = 0
  m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, new THREE.Color('#fff')); scene.add(m)
  return {
    emit(pos, vel, life, size, color, g = 0, floor = -99) { const p = P[next]; Object.assign(p, { pos: pos.clone(), vel, life, max: life, size, g, floor, rot: Math.random() * 6 }); if (color) { m.setColorAt(next, color); m.instanceColor.needsUpdate = true } next = (next + 1) % n },
    step(dt) { P.forEach((p, i) => { if (p.life > 0) { p.life -= dt; p.vel.y -= p.g * dt; p.pos.addScaledVector(p.vel, dt); if (p.pos.y < p.floor && p.g) { p.pos.y = p.floor; p.vel.multiplyScalar(0.5); p.vel.y = Math.abs(p.vel.y) } o.position.copy(p.pos); o.rotation.set(p.rot + p.life * 5, p.rot + p.life * 7, 0); o.scale.setScalar(Math.max(0, p.size * Math.sin(Math.min(1, p.life / p.max) * Math.PI * (p.g ? 0.5 : 1)))) } else o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }); m.instanceMatrix.needsUpdate = true },
  }
}
const plate = (r, d) => { const s = new THREE.Shape(), k = 0.2; s.moveTo(-r + k, -r); s.lineTo(r - k, -r); s.quadraticCurveTo(r, -r, r, -r + k); s.lineTo(r, r - k); s.quadraticCurveTo(r, r, r - k, r); s.lineTo(-r + k, r); s.quadraticCurveTo(-r, r, -r, r - k); s.lineTo(-r, -r + k); s.quadraticCurveTo(-r, -r, -r + k, -r); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).rotateZ(Math.PI / 4).translate(0, 0, -d / 2) }
let sg
export function skillSign(tex) {
  sg ||= { a: plate(0.86, 0.1), b: plate(0.76, 0.16), f: new THREE.PlaneGeometry(1.9, 1.9), h: new THREE.TorusGeometry(0.85, 0.05, 6, 28).rotateX(Math.PI / 2), am: new THREE.MeshStandardMaterial({ color: C.ink }), bm: new THREE.MeshStandardMaterial({ color: C.yellow, emissive: '#5c3d00' }) }
  const g = new THREE.Group(), face = new THREE.Group(), fm = new THREE.MeshBasicMaterial({ map: tex, transparent: true }); face.add(new THREE.Mesh(sg.a, sg.am), new THREE.Mesh(sg.b, sg.bm))
  for (const s of [1, -1]) { const p = new THREE.Mesh(sg.f, fm); p.position.z = s * 0.135; if (s < 0) p.rotation.y = Math.PI; face.add(p) }
  face.children[0].castShadow = true; const ring = new THREE.Mesh(sg.h, new THREE.MeshBasicMaterial({ color: '#ffc629', transparent: true, opacity: 0.8 })); ring.position.y = 0.08; face.position.y = 1.65; g.add(face, ring); g.userData = { face, ring }; return g
}
export const CHAPTERS = [[0, 'LiDAR and cars'], [5, 'Backend'], [8, 'Full stack'], [9, 'AI automation']].map(([i, name], n) => ({ n, name, s: stopS(i) + 38 }))
export function buildGates(scene, label) {
  return CHAPTERS.map(c => {
    const g = new THREE.Group(); g.applyMatrix4(matrixAt(c.s)); const mk = (geo, color, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color })); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m }
    for (const x of [-5.4, 5.4]) { mk(box(0.4, 7.4, 0.4), C.steel, x, 3.7, 0); mk(box(0.9, 0.5, 0.9), C.ink, x, 0.25, 0) } for (const y of [6.3, 7.2]) mk(box(11.2, 0.22, 0.22), C.steel, 0, y, 0)
    for (let i = 0; i < 9; i++) mk(box(0.1, 1.05, 0.1), C.steel, -4.8 + i * 1.2, 6.75, 0).rotation.z = i % 2 ? 0.7 : -0.7
    mk(rbox(9.4, 2.7, 0.2, 0.1), C.sign, 0, 6.6, 0.3); const f = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 2.5), new THREE.MeshBasicMaterial({ map: label(c.n + 1, c.name), transparent: true })); f.position.set(0, 6.6, 0.42); g.add(f)
    scene.add(g); return { ...c, g, at: g.position }
  })
}
export function buildUpgrades(car) {
  const m = (p, g, c, x, y, z, basic) => { const o = new THREE.Mesh(g, new (basic ? THREE.MeshBasicMaterial : THREE.MeshStandardMaterial)({ color: c })); o.position.set(x, y, z); o.castShadow = !basic; p.add(o); return o }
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
