// The coast road and the land around it. Metres everywhere; the sea is at y = 0, the hills are on the left, the water on the right.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { U, NOISE } from './sky.js'

export const GAP = 70, LEAD = 40, STOPS = 12
export const stopS = i => LEAD + i * GAP
const LENGTH = stopS(STOPS - 1) + 260
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x) }
let seed = 7
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)

const RISE = [9, 10.5, 13, 15.5, 17.5, 19.5, 21, 23, 25, 27, 29, 31]
export const elev = s => { const g = clamp((s - LEAD) / GAP, 0, STOPS - 1), i = Math.min(STOPS - 2, Math.floor(g)); return RISE[i] + (RISE[i + 1] - RISE[i]) * sm(0.2, 0.8, g - i) }
const pts = []; for (let i = 0; i <= 18; i++) pts.push(new THREE.Vector3(Math.sin(i * 1.05) * 21 + Math.sin(i * 0.37) * 8, 0, (-i * LENGTH) / 17.6))
const curve = new THREE.CatmullRomCurve3(pts); curve.arcLengthDivisions = 1800
const total = curve.getLength(), UP = new THREE.Vector3(0, 1, 0)
export function frame(s) {
  const u = clamp(s / total), p = curve.getPointAt(u), t = curve.getTangentAt(u); p.y = elev(s)
  return { p, t, r: new THREE.Vector3().crossVectors(t, UP).normalize(), grade: (elev(s + 1) - elev(s - 1)) / 2 }
}
export const matrixAt = s => { const { p, t, r } = frame(s); return new THREE.Matrix4().makeBasis(r, UP, t.clone().negate()).setPosition(p) }
export const beside = (s, off) => { const f = frame(s); return f.p.addScaledVector(f.r, off) }
export const nearStop = s => { const g = clamp(Math.round((s - LEAD) / GAP), 0, STOPS - 1); return Math.abs(s - stopS(g)) }

const line = []; for (let s = 0; s <= total; s += 3) { const f = frame(s); line.push([f.p.x, f.p.z, f.r.x, f.r.z, s]) }
export function locate(x, z) { // nearest road point: distance along, and signed distance across
  const g = Math.round((-z / LENGTH) * line.length), a = clamp(g - 50, 0, line.length - 2), b = clamp(g + 50, 1, line.length); let m = 1e9, k = line[0]
  for (let i = a; i < b; i++) { const l = line[i], d = (l[0] - x) ** 2 + (l[1] - z) ** 2; if (d < m) { m = d; k = l } }
  return { d: Math.sqrt(m), s: k[4], right: (x - k[0]) * k[2] + (z - k[1]) * k[3] > 0 }
}
const wave = (x, z) => Math.sin(x * 0.047 + 1.3) * Math.cos(z * 0.041) + 0.55 * Math.sin(x * 0.11 + z * 0.083) + 0.3 * Math.sin(x * 0.23 - z * 0.19)
const hills = (x, z) => 1 - Math.abs(Math.sin(x * 0.011 + Math.sin(z * 0.009) * 1.4) * Math.cos(z * 0.0105 + Math.sin(x * 0.007)))
export function height(x, z, at = locate(x, z)) {
  const { d, s, right } = at, base = elev(s), n = nearStop(s), w = wave(x, z)
  if (right) {
    const flat = 7 + 20 * (1 - sm(12, 24, n)), k = sm(flat, flat + 46, d)
    let h = base + (-(base + 11) * k) + sm(flat, flat + 9, d) * (1 - k * 0.6) * w * 1.7
    const isle = Math.sin(x * 0.0062 + 2.2) * Math.cos(z * 0.0071 + 0.6) + 0.35 * Math.sin(x * 0.019 - z * 0.013)
    h += sm(190, 330, d) * sm(0.25, 0.95, isle) * (64 + 26 * hills(x * 2, z * 2) + w * 5)
    return h
  }
  const flat = 6.8 + 11 * (1 - sm(20, 34, n)), e = Math.max(0, d - flat)
  return base + sm(0, 6.5, e) * (4.6 + w * 1.7) + (1 - Math.exp(-e / 190)) * (74 + 62 * hills(x, z)) * sm(0, 60, e) + sm(3, 30, e) * w * 3.2
}

// ---- terrain: a fine strip along the road, a coarse sheet out to the horizon ----
const C = Object.fromEntries(Object.entries({ fresh: '#86b13a', deep: '#3f7f38', gold: '#d3ad42', forest: '#2c6a44', rock: '#8a7768', rockLit: '#b99a7a', sand: '#efd3a0', bed: '#2f8f92', gravel: '#b5a07c' }).map(([k, v]) => [k, new THREE.Color(v)]))
const CELL = 2, X0 = -96, NX = 96, Z0 = 70, NZ = Math.ceil((LENGTH + 130) / CELL)
export const HMAP = { uH: { value: null }, uC: { value: null }, uBox: { value: new THREE.Vector4(X0 - CELL / 2, Z0 + CELL / 2, (NX + 1) * CELL, (NZ + 1) * CELL) } }
export const SAMPLE = 'uniform sampler2D uH,uC;uniform vec4 uBox;vec2 mapUv(vec2 p){return vec2((p.x-uBox.x)/uBox.z,(uBox.y-p.y)/uBox.w);}\n'
function paint(out, x, z, h, slope, at) {
  const n = wave(x * 0.6, z * 0.6), m = wave(x * 0.21 + 9, z * 0.19)
  out.copy(C.fresh).lerp(C.deep, sm(-0.5, 1.1, n) * 0.75).lerp(C.gold, sm(0.35, 1.3, m) * 0.7).lerp(C.forest, at.right ? 0 : sm(26, 85, h) * 0.7)
  out.lerp(n > 0 ? C.rock : C.rockLit, sm(0.72, 1.15, slope))
  out.lerp(C.sand, sm(3.6, 1.6, h) * 1); out.lerp(C.bed, sm(0.1, -2.2, h))
  if (at.d < 9) out.lerp(C.gravel, sm(8, 5.5, at.d) * 0.85)
  return out
}
const groundMat = () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.94 })
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = 'varying vec3 vW;\n#define OCT 3\n' + NOISE + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float gn_=vnoise(vW.xz*1.7+vW.y)*.6+vnoise(vW.xz*6.+vW.y*3.)*.4; diffuseColor.rgb*=mix(1.,.72+gn_*.56,1./(1.+distance(vW,cameraPosition)*.012));`)
  }
  return m
}
export function terrain(scene) {
  const W = NX + 1, n = W * (NZ + 1), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), H = new Uint16Array(n * 2), T = new Uint16Array(n * 4), half = THREE.DataUtils.toHalfFloat, c = new THREE.Color(), hs = new Float32Array(n), ats = []
  for (let j = 0; j <= NZ; j++) for (let i = 0; i < W; i++) { const x = X0 + i * CELL, z = Z0 - j * CELL, at = locate(x, z), k = j * W + i; ats.push(at); hs[k] = height(x, z, at) - 0.07; pos.set([x, hs[k], z], k * 3) }
  for (let j = 0; j <= NZ; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, at = ats[k], gx = hs[k + (i < NX ? 1 : 0)] - hs[k - (i ? 1 : 0)], gz = hs[k + (j < NZ ? W : 0)] - hs[k - (j ? W : 0)], slope = Math.hypot(gx, gz) / (2 * CELL)
    paint(c, pos[k * 3], pos[k * 3 + 2], hs[k], slope, at); c.toArray(col, k * 3)
    const pad = at.right && nearStop(at.s) < 12 && at.d < 24
    H[k * 2] = half(hs[k]); H[k * 2 + 1] = half(hs[k] < 3 || at.d < 5.6 ? 0 : (1 - sm(0.6, 0.95, slope)) * (pad ? 0.35 : 1)); T.set([half(c.r), half(c.g), half(c.b), half(1)], k * 4)
  }
  const tex = (d, f) => { const t = new THREE.DataTexture(d, W, NZ + 1, f, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t }
  HMAP.uH.value = tex(H, THREE.RGFormat); HMAP.uC.value = tex(T, THREE.RGBAFormat)
  const P = new THREE.BufferAttribute(pos, 3), K = new THREE.BufferAttribute(col, 3), mat = groundMat(), rows = 48
  for (let j0 = 0; j0 < NZ; j0 += rows) {
    const ix = [], j1 = Math.min(NZ, j0 + rows); let lo = 1e9, hi = -1e9
    for (let j = j0; j < j1; j++) for (let i = 0; i < NX; i++) { const a = j * W + i, b = a + 1, d = a + W, e = d + 1; (i + j) % 2 ? ix.push(a, b, d, b, e, d) : ix.push(a, b, e, a, e, d); lo = Math.min(lo, hs[a]); hi = Math.max(hi, hs[a]) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('color', K); g.setIndex(ix)
    const zl = (j1 - j0) * CELL; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, Z0 - j0 * CELL - zl / 2), Math.hypot(96, zl / 2, (hi - lo) / 2)); g.boundingBox = null
    const m = new THREE.Mesh(g, mat); m.receiveShadow = m.castShadow = true; scene.add(m)
  }
  { // horizon sheet
    const q = 18, nx = 110, nz = Math.ceil((LENGTH + 1500) / q), v = [], cs = [], ix = []
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = (i - nx / 2) * q, z = 420 - j * q, at = locate(x, z), h = height(x, z, at), hid = Math.abs(x) < 94 && z < Z0 && z > Z0 - NZ * CELL; const sl = Math.hypot(height(x + 6, z) - h, height(x, z + 6) - h) / 6; v.push(x, hid ? h - 5 : h, z); paint(c, x, z, h, sl, at); cs.push(c.r, c.g, c.b); if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + 1, d = a + nx + 1, e = d + 1; (i + j) % 2 ? ix.push(a, b, d, b, e, d) : ix.push(a, b, e, a, e, d) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m)
  }
  return mat
}

export function sea(scene) {
  const m = new THREE.MeshStandardMaterial({ color: '#0d5f7a', roughness: 0.1 })
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, HMAP)
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = 'varying vec3 vW;uniform float uTime;\n#define OCT 3\n' + NOISE + SAMPLE + `
      float sw(vec2 p){ return vnoise(p*.22+uTime*vec2(.10,.06))*1.1+vnoise(p*.6-uTime*vec2(.12,.2))*.5+vnoise(p*1.7+uTime*vec2(.3,-.25))*.2+vnoise(p*4.3-uTime*.5)*.07; }\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 uv_=mapUv(vW.xz); float in_=step(0.,uv_.x)*step(uv_.x,1.)*step(0.,uv_.y)*step(uv_.y,1.); float dep_=mix(9.,-texture2D(uH,uv_).r,in_);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.62,.60),exp(-max(dep_,0.)*.34)*.85);
        float f_=vnoise(vW.xz*1.3+uTime*.3); float foam_=smoothstep(.5,.75,f_+(1.-smoothstep(.0,1.1,dep_))*.7)*(1.-smoothstep(.5,1.7,dep_)); foam_=max(foam_,smoothstep(.82,.95,sin(dep_*2.6-uTime*.9+f_*3.)*.5+.5)*(1.-smoothstep(1.2,3.6,dep_))*.6);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),foam_);`)
      .replace('#include <roughnessmap_fragment>', 'float dc_=distance(vW,cameraPosition); float roughnessFactor=mix(.07+min(dc_*.0006,.22),.9,foam_);')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        float ep_=.12+dc_*.004, s0_=sw(vW.xz); vec3 wn_=normalize(vec3(-(sw(vW.xz+vec2(ep_,0.))-s0_)/ep_*.42/(1.+dc_*.008),1.,-(sw(vW.xz+vec2(0.,ep_))-s0_)/ep_*.42/(1.+dc_*.008))); normal=normalize((viewMatrix*vec4(wn_,0.)).xyz);`)
  }
  const w = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), m); w.position.z = -LENGTH / 2; w.receiveShadow = true; w.frustumCulled = false; scene.add(w); return m
}

export function road(scene) {
  const end = total - 1, v = [], uv = [], ix = [], cross = [-5.2, -3, 0, 3, 5.2], m = cross.length; let n = 0
  for (let s = 0; s <= end; s += 1.5, n++) { const f = frame(s); for (const o of cross) { v.push(f.p.x + f.r.x * o, f.p.y + 0.03 - (Math.abs(o) > 4 ? 0.07 : 0), f.p.z + f.r.z * o); uv.push(o, s) } if (n) for (let i = 0; i < m - 1; i++) { const a = (n - 1) * m + i, b = a + 1, d = a + m, e = d + 1; ix.push(a, b, d, b, e, d) } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }); mat.defines = { USE_UV: '' }
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U)
    sh.fragmentShader = 'uniform float uWet;\n#define OCT 4\n' + NOISE + sh.fragmentShader
      .replace('#include <color_fragment>', `
        vec2 r_=vUv; float ao_=abs(r_.x), fw_=fwidth(r_.x)+.001, fine_=1./(1.+fwidth(r_.y)*7.);
        float g1_=vnoise(r_*19.), g2_=vnoise(r_*47.), big_=fbm(r_*vec2(.35,.16)); 
        vec3 tar_=mix(vec3(.052,.056,.066),vec3(.098,.1,.108),big_); tar_*=mix(1.,.62+.5*g1_+.4*g2_,fine_);
        float wheel_=exp(-pow((abs(abs(r_.x)-1.75)-.78)*2.6,2.)); tar_*=1.-wheel_*.24;
        float patch_=step(.71,vnoise(floor(r_*vec2(.55,.13)+7.)*3.7)); tar_*=1.-patch_*.22;
        float crack_=1.-smoothstep(.0,.035,abs(fbm(r_*vec2(.8,.45)+3.)-.5)); tar_*=1.-crack_*.45*fine_;
        float worn_=.72+.28*smoothstep(.25,.55,vnoise(r_*5.)); 
        float edge_=1.-smoothstep(.07,.07+fw_,abs(ao_-3.5)); float dash_=(1.-smoothstep(.07,.07+fw_,ao_))*smoothstep(.0,.05,.42-abs(fract(r_.y/6.)-.5)*2.);
        tar_=mix(tar_,vec3(.86,.85,.8),max(edge_,dash_)*worn_);
        float rim_=smoothstep(3.75,4.25,ao_+(vnoise(r_*1.9)-.5)*.9); vec3 grav_=vec3(.42,.33,.2)*(.65+.6*vnoise(r_*11.)); diffuseColor.rgb=mix(tar_,grav_,rim_);
        float pud_=smoothstep(.62-uWet*.34,.70-uWet*.24,fbm(r_*vec2(.42,.2)+11.)+wheel_*.05)*(1.-rim_); float wet_=max(pud_,uWet*.75*(1.-rim_)); diffuseColor.rgb*=1.-wet_*.5;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.86,.62,wheel_*.6),.34,uWet*.8*(1.-rim_)); roughnessFactor=mix(roughnessFactor,.045,pud_);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(normal+(viewMatrix*vec4(vec3(g1_-.5,0.,g2_-.5)*.22*(1.-pud_)*fine_,0.)).xyz);')
  }
  const o = new THREE.Mesh(g, mat); o.receiveShadow = true; o.frustumCulled = false; scene.add(o)

  // guardrail on the sea side, marker posts on the hill side
  const steel = new THREE.MeshStandardMaterial({ color: '#c3cad2', metalness: 0.85, roughness: 0.38, side: THREE.DoubleSide }), prof = [[0, 0.42], [0.09, 0.5], [0, 0.6], [0.09, 0.7], [0, 0.78]], P = prof.length, posts = [], marks = []
  const rv = [], ri = []; let run = 0
  for (let s = 4; s < end - 4; s += 1.5) { if (nearStop(s) < 15) { run = 0; continue } const f = frame(s); if (run % 2 === 0) posts.push(s); const b = rv.length / 3; for (const [o, y] of prof) rv.push(f.p.x + f.r.x * (5.7 - o), f.p.y + y, f.p.z + f.r.z * (5.7 - o)); if (run) for (let i = 0; i < P - 1; i++) { const a = b - P + i; ri.push(a, a + 1, b + i, a + 1, b + i + 1, b + i) } run++ }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rv, 3)); rg.setIndex(ri); rg.computeVertexNormals(); const rail = new THREE.Mesh(rg, steel); rail.castShadow = rail.receiveShadow = true; rail.frustumCulled = false; scene.add(rail)
  const inst = (geo, mat, list, off, y) => { const a = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((s, i) => a.setMatrixAt(i, matrixAt(s).multiply(new THREE.Matrix4().makeTranslation(off, y, 0)))); a.castShadow = true; a.frustumCulled = false; scene.add(a) }
  inst(new THREE.BoxGeometry(0.1, 1, 0.14), steel, posts, 5.8, 0.3)
  for (let s = 8; s < end - 4; s += 11) if (nearStop(s) > 22) marks.push(s)
  const stripe = (h, y, c) => { const b = new THREE.CylinderGeometry(0.13, 0.13, h, 10).translate(0, y, 0), k = new THREE.Color(c), a = []; for (let i = 0; i < b.attributes.position.count; i++) a.push(k.r, k.g, k.b); b.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return b }
  inst(mergeGeometries([stripe(0.25, 0.1, '#16181d'), stripe(0.25, 0.35, '#f7f6f0'), stripe(0.25, 0.6, '#16181d'), stripe(0.25, 0.85, '#f7f6f0'), stripe(0.06, 0.9, '#e0391c')]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), marks, -5.6, 0)
  return mat
}

export function grass(scene, small) {
  const T = small ? 40 : 66, N = small ? 7000 : 24000, v = [], ix = [], k = []
  for (let b = 0; b < 3; b++) { const a = b * 2.1 + 0.4, r = 0.13, cx = Math.cos(a) * r, cz = Math.sin(a) * r, dx = Math.sin(a), dz = -Math.cos(a), h = 0.75 + b * 0.16, w = 0.05, o = v.length / 3; for (const [t, ww] of [[0, 1], [0.5, 0.8]]) for (const q of [-1, 1]) { v.push(cx * (1 + t * t * 2.4) + dx * w * ww * q, h * t, cz * (1 + t * t * 2.4) + dz * w * ww * q); k.push(t) } v.push(cx * 3.6, h * 0.95, cz * 3.6); k.push(1); ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4) }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(k, 1)); g.setIndex(ix); g.instanceCount = N
  const r = new Float32Array(N * 4); for (let i = 0; i < r.length; i++) r[i] = rnd(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(r, 4)); g.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => +(i % 3 === 1)), 3))
  const uAt = { value: new THREE.Vector2() }, m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 })
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, HMAP, { uAt })
    sh.vertexShader = `attribute vec4 aR;attribute float aT;varying vec3 vG;uniform vec2 uAt;uniform float uTime;uniform vec3 uCar;\n#define OCT 2\n` + NOISE + SAMPLE + sh.vertexShader.replace('#include <begin_vertex>', `
      vec2 w_=(fract(aR.xy-uAt/${T}.)-.5)*${T}.+uAt; vec2 u_=mapUv(w_); vec2 h_=texture2D(uH,u_).rg; float d_=length(w_-uAt)/${T}.;
      float clump_=smoothstep(.15,.75,vnoise(w_*.28)); float k_=(.3+aR.z*.5)*(.4+.8*clump_)*smoothstep(.5,.36,d_)*smoothstep(.25,.75,h_.y+aR.w*.35);
      float a_=aR.w*6.283; mat2 rt_=mat2(cos(a_),sin(a_),-sin(a_),cos(a_)); vec3 transformed=position*k_*vec3(1.15,1.,1.15); transformed.xz=rt_*transformed.xz;
      float gust_=vnoise(w_*.09-uTime*vec2(.55,.35)); transformed.xz+=vec2(.75,.4)*(gust_*.55+sin(uTime*3.+w_.x*2.+w_.y)*.05)*aT*aT*k_;
      vec2 away_=w_-uCar.xz; transformed.xz+=normalize(away_+.001)*aT*.35*k_*exp(-dot(away_,away_)*.12);
      transformed+=vec3(w_.x,h_.x-.03,w_.y); vec3 gc_=texture2D(uC,u_).rgb; vG=mix(gc_*.62,mix(gc_*1.45,vec3(.72,.56,.16),.06+aR.z*.32*clump_),aT);`)
    sh.fragmentShader = 'varying vec3 vG;\n' + sh.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=vG;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(.0,1.,.0,0.)).xyz+normal*.25);')
  }
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; scene.add(o); return uAt
}
