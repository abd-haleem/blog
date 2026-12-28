import * as THREE from 'three'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { buildWorld, buildCar, buildRain, buildGates, buildUpgrades, particles, skillSign, popAt, lives, frame, stopS, GAP, STOPS, REVEAL, uniforms, groundMat } from './world.js'
import { initPanels } from './panels.js'

const $ = s => document.querySelector(s)
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => ((x = clamp(x)), x * x * (3 - 2 * x))
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const small = Math.min(innerWidth, innerHeight) < 760

const SKILLS = ['C++', 'MATLAB', 'Python', 'OpenCV', 'OpenVINO', 'ROS', 'LiDAR mapping', 'scikit-learn', 'Linux', 'Deep learning', 'Git', 'Elixir', 'Redis', 'Elasticsearch', 'Ruby on Rails', 'PostgreSQL', 'Node.js', 'MongoDB', 'TypeScript', 'React', 'n8n', 'OpenAI', 'AWS', 'Docker']
const collected = new Set(); let conesHit = 0
initPanels(collected)

// route strip
const stops = [...document.querySelectorAll('.stop')]
$('#stops').append(...stops.map(s => { const li = document.createElement('li'), a = document.createElement('a'); a.href = '#' + s.id; a.textContent = s.dataset.name; a.setAttribute('aria-label', s.dataset.name); li.append(a); return li }))
const links = [...document.querySelectorAll('#stops a')]
$('#total').textContent = SKILLS.length

// scroll position <-> distance along the road
let keys = []
function measure() {
  const vh = innerHeight
  keys = stops.flatMap((el, i) => { const top = el.offsetTop, s = stopS(i); return [[top, i ? s - 4 : s - 9], [top + el.offsetHeight - vh, s + 4]] })
}
const scrollToS = y => {
  if (y <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) if (y <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (y - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]))
  return keys.at(-1)[1]
}

let renderer
try { renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: !small, powerPreference: 'high-performance', ...(!small && { outputBufferType: THREE.HalfFloatType }) }) } catch { document.documentElement.classList.add('flat') }
if (renderer) start()

function start() {
  const scene = new THREE.Scene(); scene.fog = new THREE.Fog('#fff', 80, 300)
  const cam = new THREE.PerspectiveCamera(42, 1, 0.5, 330)
  const hemi = new THREE.HemisphereLight('#fff', '#8fa593', 1.9), sun = new THREE.DirectionalLight('#fff3dc', 2.4)
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.normalBias = 0.06
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 130 })
  scene.add(hemi, sun, sun.target); renderer.shadowMap.enabled = true; renderer.toneMapping = THREE.NeutralToneMapping
  const glow = !small && new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.35, 0.5, 0.95); if (glow) renderer.setEffects([glow])
  const { arm, grass, water, lamps, air } = buildWorld(scene, small), { car, body, puck, wheels } = buildCar(), rain = buildRain(small)
  scene.add(car, rain.streaks, rain.noise)
  const up = buildUpgrades(car)
  const shards = particles(scene, new THREE.TetrahedronGeometry(0.2), 90, new THREE.MeshLambertMaterial({ flatShading: true }))
  const dust = particles(scene, new THREE.IcosahedronGeometry(0.3, 0), 36, new THREE.MeshLambertMaterial({ flatShading: true, transparent: true, opacity: 0.55 }))
  const lamp = new THREE.SpotLight('#ffe9b0', 0, 40, 0.5, 0.6, 1.2); lamp.position.set(0, 1.2, -1.4); lamp.target.position.set(0, 0, -14); car.add(lamp, lamp.target)

  // weather by stop: horizon, zenith, ground, water, ink for points, light, rain
  const W = [
    ['#cdeefc', '#3f9fe6', '#7ecb6f', '#2fa8d8', '#1b3a5c', 1, 0], ['#d6f1ff', '#3a97e8', '#74c77a', '#2ba3d6', '#1b3a5c', 1.02, 0], ['#d9ecf7', '#5a9fd6', '#6fbf8a', '#3a9cc4', '#1b3a5c', 0.97, 0],
    ['#b9cbd9', '#6a8aa8', '#62a583', '#4f87a3', '#1a2f48', 0.76, 0.12], ['#3c5570', '#16243d', '#3b6f6a', '#27506e', '#d6ecff', 0.38, 1], ['#ffe3c2', '#6fb0dc', '#8cc46c', '#4aa5c4', '#33304a', 0.85, 0.03],
    ['#33478a', '#0b1233', '#2b5a68', '#1f3f78', '#cfe0ff', 0.28, 0], ['#ffd0a8', '#e8788a', '#c9bd62', '#e0908a', '#4a2638', 0.86, 0], ['#cdf2ff', '#2f9cf0', '#86d46a', '#22b0dc', '#1b3a5c', 1.06, 0],
    ['#e2f6dc', '#46b8c8', '#9ad65e', '#2cb8b8', '#1d4048', 1, 0], ['#dfe4ff', '#6a82f0', '#74c99a', '#4f8fe8', '#26305c', 1, 0], ['#ffe2a0', '#f58f5c', '#d8c25a', '#f0a868', '#4a3020', 0.95, 0],
  ].map(([a, b, c, d, e, l, r]) => ({ sky: new THREE.Color(a), top: new THREE.Color(b), gnd: new THREE.Color(c), sea: new THREE.Color(d), ink: new THREE.Color(e), l, r }))

  // lettering for the skill signs and chapter gantries
  const board = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx }
  const sign = t => board(512, 512, x => {
    x.translate(256, 256); x.save(); x.rotate(Math.PI / 4); x.strokeStyle = '#14213d'; x.lineWidth = 9; x.beginPath(); x.roundRect(-182, -182, 364, 364, 34); x.stroke(); x.restore()
    x.fillStyle = '#14213d'; x.textAlign = 'center'; x.textBaseline = 'middle'; const w = t.split(' '), words = w.length > 2 ? [w.slice(0, -1).join(' '), w.at(-1)] : w; let fs = 130
    do x.font = `800 ${--fs}px "Overpass Variable"`; while (Math.max(...words.map(w => x.measureText(w).width)) > (words.length > 1 ? 340 : 390)); words.forEach((w, i) => x.fillText(w, 0, (i - (words.length - 1) / 2) * fs * 0.98 + fs * 0.06))
  })
  const gantry = (n, name) => board(1472, 400, x => {
    x.strokeStyle = '#f5f8f1'; x.lineWidth = 12; x.beginPath(); x.roundRect(18, 18, 1436, 364, 40); x.stroke(); x.fillStyle = '#ffc629'; x.beginPath(); x.roundRect(70, 90, 210, 220, 28); x.fill()
    x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = '#14213d'; x.font = '800 190px "Overpass Variable"'; x.fillText(n, 175, 212); x.textAlign = 'left'; x.fillStyle = '#f5f8f1'; let fs = 171; do x.font = `800 ${--fs}px "Overpass Variable"`; while (x.measureText(name).width > 1080); x.fillText(name, 330, 212)
  })
  let gates = []
  let s = 0
  const items = []
  const place = (s, lat) => { const f = frame(s); return f.p.clone().addScaledVector(f.r, lat) }
  const coneGeo = new THREE.ConeGeometry(0.42, 1.1, 14)
  document.fonts.load('800 60px "Overpass Variable"').catch(() => {}).then(() => {
    gates = buildGates(scene, gantry).map(g => ({ ...g, was: s > g.s }))
    SKILLS.forEach((t, i) => {
      const leg = Math.floor((i * (STOPS - 1)) / SKILLS.length), k = i - Math.ceil((leg * SKILLS.length) / (STOPS - 1)), s = stopS(leg) + 13 + k * 11, lat = (i % 2 ? 1 : -1) * 1.75
      const o = skillSign(sign(t)); o.position.copy(place(s, lat)); scene.add(o); items.push({ t, s, lat, o })
      const m = new THREE.Mesh(coneGeo, new THREE.MeshLambertMaterial({ color: '#e8593c' })); m.castShadow = true; m.position.copy(place(s + 5, 1.75)).setY(0.55); scene.add(m); items.push({ cone: true, s: s + 5, lat: 1.75, o: m })
    })
  })

  // driving
  let driving = false, vel = 0, lat = -1.75, latV = 0, actx, toastT
  const down = {}
  const tone = (f, d, type = 'triangle', g = 0.08) => { if (!driving) return; actx ||= new AudioContext(); const o = actx.createOscillator(), a = actx.createGain(), t = actx.currentTime; o.type = type; o.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(a).connect(actx.destination); o.start(); o.stop(t + d) }
  const toast = m => { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1300) }
  const setDriving = v => { driving = v; $('#pedals').hidden = !v; document.body.classList.toggle('driving', v); vel = 0; for (const k in down) down[k] = false; if (v) toast('You have the wheel') }
  $('[data-drive]').onclick = () => setDriving(true); $('#autopilot').onclick = () => { setDriving(false); toast('Autopilot on') }
  const map = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || e.target.matches('input')) return
    if (e.code === 'KeyH' && driving && !e.repeat) { tone(392, 0.35, 'square', 0.05); tone(494, 0.35, 'square', 0.05) }
    const k = map[e.code]; if (!k) return
    if (!driving) { if (e.code.startsWith('Arrow')) return; setDriving(true) }
    down[k] = true; e.preventDefault()
  })
  addEventListener('keyup', e => { if (map[e.code]) down[map[e.code]] = false })
  addEventListener('blur', () => { for (const k in down) down[k] = false })
  document.querySelectorAll('[data-key]').forEach(b => { const k = b.dataset.key; b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); down[k] = true }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => (down[k] = false); b.oncontextmenu = e => e.preventDefault() })

  // rain controls
  let mm = 1, filt = 0
  $('#rainAmt').oninput = e => { mm = e.target.value / 108; $('#mm').textContent = e.target.value }
  $('#filter').onchange = e => (filt = +e.target.checked)

  let scale = 1
  function resize() {
    const w = $('#scene').clientWidth, h = $('#scene').clientHeight, dpr = Math.max(Math.min(1, devicePixelRatio), Math.min(devicePixelRatio, small ? 1.75 : 2) * scale)
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 56 : 42; cam.updateProjectionMatrix(); uniforms.uPx.value = dpr * h / 900; measure()
  }
  addEventListener('resize', resize); new ResizeObserver(measure).observe($('#main')); resize()

  s = scrollToS(scrollY); let prev = performance.now(), angle = 0, time = 0, intro = still ? 1 : 0, rainNow = 0, filtNow = 0, cur = -1, yPos = scrollY, kmShown
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), top = new THREE.Color(), tmp3 = new THREE.Color(), sea = new THREE.Color(), white = new THREE.Color('#fff'), PARTY = ['#ffc629', '#ee5a3a', '#f7f8f2', '#178a78', '#2f86cf'].map(c => new THREE.Color(c)), sky = new THREE.Color(); let first = true
  const kms = stops.map(e => +e.dataset.km)

  const burst = (p, n, v) => { if (!still) for (let i = 0; i < n; i++) shards.emit(p, new THREE.Vector3((Math.random() - 0.5) * v * 1.6, Math.random() * v + 2, (Math.random() - 0.5) * v * 1.6).addScaledVector(frame(s).t, 3), 0.9 + Math.random() * 0.7, 0.7 + Math.random() * 0.8, PARTY[i % 5], 13) }
  const gained = [0, 0, 0, 0], NEWS = ['Chapter 1: LiDAR and cars', 'Upgrade: a server rack', 'Upgrade: a screen on top', 'Upgrade: a robot co-driver']; let rush = 0, trail = 0, puff = 0
  // slower machines: drop the glow first, then resolution
  let slow = 0, tier = 0
  const pace = ms => { if (document.hidden || ms > 400) return; slow = lerp(slow, ms, 0.03); if (slow > 32 && tier < 2 && time > 4) { tier++; slow = 16; if (tier === 1 && glow) renderer.setEffects([]); else { scale = 0.75; resize() } } }
  function tick(now) {
    pace(now - prev)
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now; if (!still) time += dt
    if (driving) {
      const want = ((down.up ? 1 : 0) - (down.down ? 0.6 : 0)) * innerHeight * 0.95
      vel = lerp(vel, want, 1 - Math.exp(-dt * (want ? 2.2 : 4)))
      if (Math.abs(vel) > 2) { if (Math.abs(yPos - scrollY) > 3) yPos = scrollY; yPos = clamp(yPos + vel * dt, 0, document.documentElement.scrollHeight - innerHeight); scrollTo(0, yPos) } else yPos = scrollY
    }
    const was = s, target = scrollToS(scrollY); s = still ? target : lerp(s, target, 1 - Math.exp(-dt * 7)); const ds = s - was
    // steer
    const steer = driving ? (down.right ? 1 : 0) - (down.left ? 1 : 0) : clamp((-1.75 - lat) * 0.6, -1, 1)
    latV = lerp(latV, steer * (driving ? 6.5 : 3), 1 - Math.exp(-dt * 9)); lat = clamp(lat + latV * dt, -2.8, 2.8); if (Math.abs(lat) === 2.8) latV = 0
    const f = frame(s), yaw = Math.atan2(-f.t.x, -f.t.z)
    car.position.copy(f.p).addScaledVector(f.r, lat); car.rotation.y = yaw - clamp(latV * 0.045, -0.3, 0.3); body.rotation.z = latV * 0.012; body.rotation.x = clamp(ds * 0.06, -0.05, 0.05)
    if (!still) body.position.y = Math.sin(time * 9) * 0.008 + Math.sin(s * 3) * 0.015
    wheels.forEach(({ pivot, w, front }) => { w.rotation.x -= ds / 0.42; if (front) pivot.rotation.y = -latV * 0.07 })
    if (!still) { angle += dt * 4.2; puck.rotation.y = -angle }
    // pickups and cones
    for (const it of items) {
      if (it.fly) { it.fly.y -= 22 * dt; it.o.position.addScaledVector(it.fly, dt); it.o.rotation.x += 9 * dt; it.o.rotation.z += 6 * dt; if (it.o.position.y < -4) { it.o.visible = false; it.fly = null } continue }
      if (it.done) { if (it.gone > 0) { it.gone -= dt * 5; it.o.scale.setScalar(Math.max(0.001, it.gone * (1.5 - it.gone * 0.5))); if (it.gone <= 0) it.o.visible = false } continue }
      it.o.scale.setScalar(popAt(it.o.position.distanceTo(car.position) - 22)) // signs show well ahead of the scenery
      if (!it.cone) { const { face, ring } = it.o.userData; face.rotation.y = Math.atan2(eye.x - it.o.position.x, eye.z - it.o.position.z) + Math.sin(time * 1.4 + it.s) * 0.4; face.position.y = 1.65 + Math.sin(time * 2 + it.s) * 0.13; ring.scale.setScalar(1 + (time * 0.7 + it.s) % 1 * 0.5); ring.material.opacity = 0.8 * (1 - (time * 0.7 + it.s) % 1) }
      const near = Math.abs(ds) < 5 && it.s > Math.min(was, s) - 1.4 && it.s < Math.max(was, s) + 1.4 && Math.abs(lat - it.lat) < 1.15
      if (!near) continue
      it.done = true
      if (it.cone) { it.fly = f.t.clone().multiplyScalar(7).add(tmp.set((Math.random() - 0.5) * 6, 8, 0)); conesHit++; vel *= 0.35; tone(110, 0.2, 'square', 0.06) }
      else { collected.add(it.t); it.gone = 1; burst(it.o.position.clone().setY(1.7), 16, 5); $('#got').textContent = collected.size; if (driving) toast('+ ' + it.t); tone(660, 0.12); setTimeout(() => tone(990, 0.18), 70) }
      $('#result').hidden = false
      $('#result').textContent = `You picked up ${collected.size} of ${SKILLS.length} skills${conesHit ? ` and hit ${conesHit} ${conesHit > 1 ? 'cones' : 'cone'}` : ' and left every cone standing'}.`
    }
    // chapters: passing a gantry fits the next part to the car
    gates.forEach((g, i) => {
      const past = s > g.s; g.g.scale.setScalar(popAt(g.at.distanceTo(car.position) - 26))
      if (past !== g.was) { g.was = past; if (past && Math.abs(ds) < 5) { for (const x of [-4, 0, 4]) burst(tmp.copy(g.at).setY(6).addScaledVector(f.r, x).clone(), 16, 6); toast(NEWS[i]); tone(523, 0.15); setTimeout(() => tone(784, 0.3), 110) } }
      gained[i] = still ? +past : lerp(gained[i], +past, 1 - Math.exp(-dt * 6)); const o = up.list[i], k = gained[i]; if (o) { o.visible = k > 0.01; o.scale.setScalar((i === 3 ? 1.25 : 1) * k * (1 + Math.sin(k * Math.PI) * 0.35)) }
    })
    trail = lerp(trail, latV * 0.06, 1 - Math.exp(-dt * 3)); up.hitch.rotation.y = clamp(trail, -0.4, 0.4); up.wheels.forEach(w => (w.rotation.x -= ds / 0.38)); up.leds.forEach((l, i) => l.material.color.set(Math.sin(time * (3 + (i % 5)) + i * 2) > -0.2 ? '#7dff9a' : '#1f4a35')); up.head.rotation.y = Math.sin(time * 1.1) * 0.6; up.arm.rotation.z = 0.5 + Math.sin(time * 7) * 0.35
    puff += Math.abs(ds); if (puff > 1.5 && !still) { puff = 0; for (const x of [-0.85, 0.85]) dust.emit(tmp.set(x, 0.2, 1.4).applyMatrix4(car.matrixWorld), new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.9, (Math.random() - 0.5) * 0.8), 0.8, 0.7 + Math.random() * 0.6) }
    shards.step(dt); dust.step(dt)
    for (const l of lives) { const d = l.at.distanceTo(car.position), k = popAt(d); l.g.visible = k > 0.001; if (l.g.visible) { l.g.scale.setScalar(k); l.update(l.mesh, time) } }
    // weather
    const g = clamp((s - stopS(0)) / GAP, 0, STOPS - 1), i = Math.min(STOPS - 2, Math.floor(g)), t = smooth((g - i - 0.15) / 0.7), A = W[i], B = W[i + 1]
    sky.copy(A.sky).lerp(B.sky, t); top.copy(A.top).lerp(B.top, t); scene.fog.color.copy(sky); groundMat.color.copy(A.gnd).lerp(B.gnd, t); grass.color.copy(groundMat.color).multiplyScalar(1.12); water.material.color.copy(A.sea).lerp(B.sea, t); uniforms.uInk.value.copy(A.ink).lerp(B.ink, t)
    const l = lerp(A.l, B.l, t), night = clamp((0.62 - l) / 0.35); sun.intensity = 2.7 * l; sun.color.setRGB(1, 0.93, 0.8).lerp(top, night * 0.6); hemi.intensity = 0.5 + 1.35 * l; hemi.color.copy(sky).lerp(white, 0.5); hemi.groundColor.copy(groundMat.color).lerp(white, 0.15); lamp.intensity = night * 110
    air.u.uTop.value.copy(top); air.u.uLow.value.copy(sky); air.u.uSun.value.setRGB(1.3, 1.18, 0.9).lerp(tmp3.set('#e4ecff'), night).lerp(sky, clamp(lerp(A.r, B.r, t) * 1.5)); air.u.uNight.value = night * (1 - lerp(A.r, B.r, t))
    lamps.glow.color.setRGB(1, 0.85, 0.55).multiplyScalar(0.8 + night * 2.2); lamps.pool.opacity = night * 0.5; if (glow) glow.strength = 0.12 + night * 0.4
    air.mat.color.copy(white).lerp(top, 0.08 + night * 0.7); air.mat.emissive.copy(sky).multiplyScalar(0.42 * (1 - night * 0.8)); air.clouds.forEach((c, i) => (c.position.x = c.userData.x + Math.sin(time * 0.02 + i) * 22))
    air.birds.forEach(b => { const { l, r, i } = b.userData, a = time * 0.22 + Math.ceil(i / 2) * 0.05; b.visible = night < 0.4; b.position.set(car.position.x + Math.cos(a) * 42 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.3, 19 + Math.sin(time * 0.7 + i) * 0.7, car.position.z - 48 + Math.sin(a) * 20); b.rotation.y = -a; const w = Math.sin(time * 8 + i) * 0.55; l.rotation.z = w; r.rotation.z = -w })
    const r = lerp(A.r, B.r, t); rainNow = r * mm; filtNow = lerp(filtNow, filt, 1 - Math.exp(-dt * 4)); rain.u.uAmt.value = rainNow; rain.u2.uAmt.value = rainNow * rainNow; rain.u2.uFilter.value = filtNow; uniforms.uNoise.value = rainNow * (1 - filtNow)
    rain.streaks.visible = rainNow > 0.01; rain.noise.visible = rainNow > 0.01 && filtNow < 0.99
    // intro sweep and uniforms
    intro = Math.min(1, intro + dt / 2.6); uniforms.uReveal.value = REVEAL * (1 - Math.pow(1 - intro, 3)); uniforms.uCar.value.copy(car.position); uniforms.uAngle.value = angle; uniforms.uTime.value = time
    sun.position.copy(car.position).add(tmp.set(-30, 46, 26)); sun.target.position.copy(car.position)
    arm.rotation.z = smooth((s - stopS(0) + 8) / 5) * 1.35
    // camera: chase on the road, three-quarter view at a stop
    const n = Math.round(g), at = smooth(1.25 - Math.abs(s - stopS(n)) / 14), tall = cam.aspect < 1, hero = n === 0 ? at : 0, stopK = n === 0 ? 0 : at
    tmp.copy(f.p).addScaledVector(f.t, lerp(lerp(-11, -18, stopK), -25, hero)).addScaledVector(f.r, lerp(lerp(lat * 0.5, -7.5, stopK), -2, hero)).addScaledVector(Y, lerp(lerp(4.9, 6, stopK), 5.5, hero))
    if (tall) tmp.addScaledVector(f.t, -7 * at).addScaledVector(f.r, -4 * stopK).addScaledVector(Y, 2.5 * at)
    const sf = frame(stopS(n)); tmp2.copy(f.p).addScaledVector(f.t, 9).addScaledVector(Y, 1.6).lerp(sf.p.addScaledVector(sf.r, 7).addScaledVector(Y, 4), stopK * 0.85)
    if (!still) { const a = Math.pow(1 - intro, 3); tmp.addScaledVector(Y, a * 26 + Math.sin(time * 0.6) * 0.12).addScaledVector(f.t, -a * 24).addScaledVector(f.r, Math.sin(time * 0.43) * 0.18) }
    const k = first || still ? 1 : 1 - Math.exp(-dt * 6); eye.lerp(tmp, k); look.lerp(tmp2, k); first = false; cam.position.copy(eye); air.dome.position.copy(eye); cam.lookAt(look)
    rush = lerp(rush, clamp(Math.abs(ds) / dt / 40), 1 - Math.exp(-dt * 3)); cam.fov = (tall ? 56 : 42) + (still ? 0 : rush * 9); cam.updateProjectionMatrix()
    uniforms.uQuiet.value = tall ? 0 : hero // keep the points off the intro text
    const w = renderer.domElement.width, h = renderer.domElement.height
    if (tall) cam.setViewOffset(w, h, 0, h * (0.2 * stopK - 0.22 * hero), w, h); else cam.setViewOffset(w, h, -w * (0.22 * stopK + 0.23 * hero), -h * 0.06 * hero, w, h)
    // readouts
    const km = Math.round(lerp(kms[i], kms[i + 1], g - i)); if (km !== kmShown) $('#km').textContent = kmShown = km
    if (n !== cur) { cur = n; links.forEach((a, j) => (j === n ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'))) }
    document.documentElement.style.setProperty('--sky', '#' + sky.getHexString())
    renderer.render(scene, cam); requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
