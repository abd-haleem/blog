import * as THREE from 'three'
import { U, buildSky } from './sky.js'
import { GAP, STOPS, stopS, frame, terrain, sea, road, grass } from './land.js'
import { buildWorld, popAt, lives } from './landmarks.js'
import { buildRain, buildGates, buildUpgrades, particles, skillSign, uPx } from './fx.js'
import { buildCar } from './car.js'
import { buildPost } from './post.js'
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
  keys = stops.flatMap((el, i) => { const top = el.offsetTop, s = stopS(i); return [[top, i ? s - 4 : s - 17], [top + el.offsetHeight - vh, s + 4]] })
}
const scrollToS = y => {
  if (y <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) if (y <= keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (y - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]))
  return keys.at(-1)[1]
}

let renderer
try { renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: false, powerPreference: 'high-performance' }) } catch { document.documentElement.classList.add('flat') }
if (renderer) start()

function start() {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(46, 1, 0.4, 2400); renderer.autoClear = false; renderer.info.autoReset = false
  const hemi = new THREE.HemisphereLight('#fff', '#8fa593', 0.5), sun = new THREE.DirectionalLight('#fff', 3)
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1536 : 3072); sun.shadow.normalBias = 0.09; sun.shadow.bias = -0.0004; Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, near: 1, far: 260 })
  scene.add(hemi, sun, sun.target); renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping
  const post = buildPost(renderer, small), sky = buildSky(renderer, scene, small)
  terrain(scene); const water = sea(scene); road(scene); const tuftsAt = grass(scene, small)
  const { arm, lamps, birds, plane } = buildWorld(scene, small), { car, body, puck, wheels, ready, tail } = buildCar(), rain = buildRain(small)
  scene.add(car, rain.streaks, rain.noise)
  const up = buildUpgrades(car); up.hitch.position.z = 1.95; up.hitch.scale.setScalar(0.8); up.list[3].position.set(0.02, 1.02, 0.95); up.list[3].userData.k = 0.95
  const shards = particles(scene, new THREE.TetrahedronGeometry(0.2), 90, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.5 }))
  const spray = particles(scene, new THREE.IcosahedronGeometry(0.22, 0), 40, new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.3, roughness: 1 }))
  const lamp = new THREE.SpotLight('#ffe2b0', 0, 60, 0.46, 0.7, 1.1); lamp.position.set(0, 0.75, -2.2); lamp.target.position.set(0, -0.4, -16); car.add(lamp, lamp.target)

  // one look per stop: horizon, middle sky, zenith, sunlight, sun bearing and height (degrees, 0 = down the road), brightness, rain, cloud, haze, sea
  const W = [
    ['#ffcf94', '#86c4e6', '#2a6cc2', '#ffd6a2', -46, 36, 1.05, 0, 0.5, 0.9, '#0c6680'], ['#ffe6bd', '#7fc6ec', '#1f66c8', '#ffe0b0', -48, 32, 1.05, 0, 0.46, 0.8, '#0a6f90'], ['#dff0f2', '#74bcec', '#185cbc', '#fff0d2', -54, 42, 1.08, 0, 0.42, 0.7, '#0b7391'],
    ['#dcd6c8', '#93acbf', '#4f7196', '#ffe3bd', -44, 30, 0.72, 0.12, 0.7, 1.7, '#1a5a70'], ['#8295a6', '#55687c', '#2c3a50', '#9fb4c8', -40, 40, 0.3, 1, 0.92, 4, '#22485a'], ['#ffc983', '#c9b3b8', '#4a78b0', '#ffb566', -30, 14, 0.95, 0.05, 0.62, 1.8, '#1b5f78'],
    ['#5a4f9c', '#2a2c72', '#0a0e30', '#9db4ff', -42, 34, 0.2, 0, 0.36, 0.9, '#101c50'], ['#ffa47c', '#e88aa6', '#5a5cb0', '#ffa070', -34, 11, 0.9, 0, 0.55, 1.5, '#3a4a86'], ['#ffeccb', '#7fcaf2', '#1d6cd0', '#fff0cc', -50, 40, 1.1, 0, 0.45, 0.7, '#0a7d98'],
    ['#ffdc9a', '#86ced4', '#2780bc', '#ffd38f', -40, 25, 1.04, 0, 0.5, 1, '#0c7a86'], ['#ffbe9c', '#b39ae8', '#4a48bc', '#ffc4a0', -36, 19, 0.98, 0, 0.52, 1.1, '#2a559c'], ['#ff9a5c', '#c8649c', '#34308a', '#ffb27a', 38, 10, 0.76, 0, 0.56, 0.95, '#4a4390'],
  ].map(([a, b, c, d, az, el, l, r, cov, haze, e]) => ({ low: new THREE.Color(a), mid: new THREE.Color(b), top: new THREE.Color(c), sun: new THREE.Color(d), az: (az * Math.PI) / 180, el: (el * Math.PI) / 180, l, r, cov, haze, sea: new THREE.Color(e) }))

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
  const signs = document.fonts.load('800 60px "Overpass Variable"').catch(() => {}).then(() => {
    gates = buildGates(scene, gantry).map(g => ({ ...g, was: s > g.s }))
    SKILLS.forEach((t, i) => {
      const leg = Math.floor((i * (STOPS - 1)) / SKILLS.length), k = i - Math.ceil((leg * SKILLS.length) / (STOPS - 1)), s = stopS(leg) + 17 + k * 15, lat = (i % 2 ? 1 : -1) * 1.75
      const o = skillSign(sign(t)); o.position.copy(place(s, lat)); scene.add(o); items.push({ t, s, lat, o })
      const m = new THREE.Mesh(coneGeo, new THREE.MeshStandardMaterial({ color: '#ff4a1c', roughness: 0.55 })); m.castShadow = true; m.position.copy(place(s + 7, 1.75)).add(new THREE.Vector3(0, 0.55, 0)); scene.add(m); items.push({ cone: true, s: s + 7, lat: 1.75, o: m })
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
    const w = $('#scene').clientWidth, h = $('#scene').clientHeight, dpr = Math.max(0.6, Math.min(devicePixelRatio, small ? 1.5 : 1.75) * scale)
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); post.size(renderer.domElement.width, renderer.domElement.height); cam.aspect = w / h; cam.updateProjectionMatrix(); uPx.value = dpr * h / 900; measure()
  }
  addEventListener('resize', resize); new ResizeObserver(measure).observe($('#main')); resize()

  // LiDAR view: the world as the car measures it. It opens that way, then turns real from the car outwards.
  let xray = !still, loaded = false, reveal = still ? 3000 : 0; const eyes = $('#lidar'), setX = v => { xray = v; eyes.setAttribute('aria-pressed', v) }
  eyes.onclick = () => setX(eyes.getAttribute('aria-pressed') !== 'true'); if (new URLSearchParams(location.search).has('lidar')) { reveal = 0; setX(true) }
  // compile every shader in the background first, so the opening frames never stall
  let warm = false; const wait = ms => new Promise(r => setTimeout(r, ms))
  Promise.race([Promise.all([ready.catch(e => console.error('car model', e)), signs]), wait(6000)]).then(() => Promise.race([post.warm(scene, cam), wait(8000)])).then(() => {
    warm = true; setTimeout(() => $('#scene').classList.add('on'), 120); if (still) loaded = true; else setTimeout(() => { loaded = true; if (eyes.getAttribute('aria-pressed') !== 'true') xray = false }, 500)
  })

  s = scrollToS(scrollY); let prev = performance.now(), angle = 0, time = 0, intro = still ? 1 : 0, rainNow = 0, filtNow = 0, cur = -1, yPos = scrollY, kmShown
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), white = new THREE.Color('#fff'), PARTY = ['#ffc629', '#ee5a3a', '#f7f8f2', '#178a78', '#2f86cf'].map(c => new THREE.Color(c)); let first = true, lit = 1e9, brake = 0, relit = 0, shade = 0, shadeS = 1e9
  const kms = stops.map(e => +e.dataset.km)

  const burst = (p, n, v) => { if (!still) for (let i = 0; i < n; i++) shards.emit(p, new THREE.Vector3((Math.random() - 0.5) * v * 1.6, Math.random() * v + 2, (Math.random() - 0.5) * v * 1.6).addScaledVector(frame(s).t, 3), 0.9 + Math.random() * 0.7, 0.7 + Math.random() * 0.8, PARTY[i % 5], 13, frame(s).p.y + 0.06) }
  const gained = [0, 0, 0, 0], NEWS = ['Chapter 1: LiDAR and cars', 'Upgrade: a server rack', 'Upgrade: a screen on top', 'Upgrade: a robot co-driver']; let rush = 0, trail = 0, puff = 0
  // keep it smooth: if frames run long, trade a little resolution (never the scene itself), and give it back when there is room
  const LEVELS = [1, 0.86, 0.74, 0.62, 0.52]; let slow = 15, hold = 0, level = 0, before = 0, useless = 0, fixed = false
  const pace = ms => {
    if (fixed || !loaded || document.hidden || ms > 250) return; slow = lerp(slow, ms, 0.05); hold += ms; if (hold < 1000) return
    if (before) { useless = slow > before * 0.93 ? useless + 1 : 0; before = 0; if (useless > 1) { fixed = true; level = 0 } } // capped by the device (battery saver), so sharpness was not the cost
    else if (slow > 19.5 && level < LEVELS.length - 1) { before = slow; level++ } else return
    hold = 0; scale = LEVELS[level]; post.samples(level > 2 ? 0 : level > 1 ? 2 : 4); resize()
  }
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
    car.position.copy(f.p).addScaledVector(f.r, lat); car.rotation.set(Math.atan(f.grade), yaw - clamp(latV * 0.045, -0.3, 0.3), 0, 'YXZ'); body.rotation.z = latV * 0.012; body.rotation.x = clamp(ds * 0.06, -0.05, 0.05)
    if (!still) body.position.y = Math.sin(time * 9) * 0.003 + Math.sin(s * 3) * 0.008
    wheels.forEach(({ pivot, w, front }) => { w.rotation.x -= ds / 0.38; if (front) pivot.rotation.y = -latV * 0.07 })
    if (!still) { angle += dt * 4.2; puck.rotation.y = -angle }
    // pickups and cones
    for (const it of items) {
      if (it.fly) { it.fly.y -= 22 * dt; it.o.position.addScaledVector(it.fly, dt); it.o.rotation.x += 9 * dt; it.o.rotation.z += 6 * dt; if (it.o.position.y < car.position.y - 6) { it.o.visible = false; it.fly = null } continue }
      if (it.done) { if (it.gone > 0) { it.gone -= dt * 5; it.o.scale.setScalar(Math.max(0.001, it.gone * (1.5 - it.gone * 0.5))); if (it.gone <= 0) it.o.visible = false } continue }
      const far = it.o.position.distanceTo(car.position); it.o.visible = far < 66; if (!it.o.visible) continue; it.o.scale.setScalar(popAt(far - 30)) // signs show well ahead of the scenery
      if (!it.cone) { const { face, ring } = it.o.userData; face.rotation.y = Math.atan2(eye.x - it.o.position.x, eye.z - it.o.position.z) + Math.sin(time * 1.4 + it.s) * 0.4; face.position.y = 1.65 + Math.sin(time * 2 + it.s) * 0.13; ring.scale.setScalar(1 + (time * 0.7 + it.s) % 1 * 0.5); ring.material.opacity = 0.8 * (1 - (time * 0.7 + it.s) % 1) }
      const near = Math.abs(ds) < 5 && it.s > Math.min(was, s) - 1.4 && it.s < Math.max(was, s) + 1.4 && Math.abs(lat - it.lat) < 1.15
      if (!near) continue
      it.done = true
      if (it.cone) { it.fly = f.t.clone().multiplyScalar(7).add(tmp.set((Math.random() - 0.5) * 6, 8, 0)); conesHit++; vel *= 0.35; tone(110, 0.2, 'square', 0.06) }
      else { collected.add(it.t); it.gone = 1; burst(it.o.position.clone().add(tmp.set(0, 1.7, 0)), 16, 5); $('#got').textContent = collected.size; if (driving) toast('+ ' + it.t); tone(660, 0.12); setTimeout(() => tone(990, 0.18), 70) }
      $('#result').hidden = false
      $('#result').textContent = `You picked up ${collected.size} of ${SKILLS.length} skills${conesHit ? ` and hit ${conesHit} ${conesHit > 1 ? 'cones' : 'cone'}` : ' and left every cone standing'}.`
    }
    // chapters: passing a gantry fits the next part to the car
    gates.forEach((g, i) => {
      const past = s > g.s; const far = g.at.distanceTo(car.position); g.g.visible = far < 96; g.g.scale.setScalar(popAt(far - 60))
      if (past !== g.was) { g.was = past; if (past && Math.abs(ds) < 5) { for (const x of [-4, 0, 4]) burst(tmp.copy(g.at).addScaledVector(Y, 6).addScaledVector(f.r, x).clone(), 16, 6); toast(NEWS[i]); tone(523, 0.15); setTimeout(() => tone(784, 0.3), 110) } }
      gained[i] = still ? +past : lerp(gained[i], +past, 1 - Math.exp(-dt * 6)); const o = up.list[i], k = gained[i]; if (o) { o.visible = k > 0.01; o.scale.setScalar((o.userData.k || 1) * k * (1 + Math.sin(k * Math.PI) * 0.35)) }
    })
    trail = lerp(trail, latV * 0.06, 1 - Math.exp(-dt * 3)); up.hitch.rotation.y = clamp(trail, -0.4, 0.4); up.wheels.forEach(w => (w.rotation.x -= ds / 0.38)); up.leds.forEach((l, i) => l.material.color.set(Math.sin(time * (3 + (i % 5)) + i * 2) > -0.2 ? '#7dff9a' : '#1f4a35')); up.head.rotation.y = Math.sin(time * 1.1) * 0.6; up.arm.rotation.z = 0.5 + Math.sin(time * 7) * 0.35
    const g = clamp((s - stopS(0)) / GAP, 0, STOPS - 1), i = Math.min(STOPS - 2, Math.floor(g)), t = smooth((g - i - 0.12) / 0.76), A = W[i], B = W[i + 1], mix = k => lerp(A[k], B[k], t), wet = clamp(mix('r') * (mm * 0.4 + 0.6) * 1.2)
    puff += Math.abs(ds); if (puff > 1.2 && !still && wet > 0.2) { puff = 0; for (const x of [-0.95, 0.95]) spray.emit(tmp.set(x, 0.15, 1.6).applyMatrix4(car.matrixWorld), new THREE.Vector3((Math.random() - 0.5) * 1.5, 1.4, (Math.random() - 0.5) * 1.5), 0.6, 0.6 + Math.random() * 0.8) }
    shards.step(dt); spray.step(dt); for (const l of lives) if ((l.g.visible = l.g.position.distanceTo(car.position) < 240)) l.update(l.mesh, time)
    // sky, sun and everything they light
    U.uLow.value.copy(A.low).lerp(B.low, t); U.uMid.value.copy(A.mid).lerp(B.mid, t); U.uTop.value.copy(A.top).lerp(B.top, t); U.uSunCol.value.copy(A.sun).lerp(B.sun, t)
    const l = mix('l'), night = clamp((0.6 - l) / 0.35) * (1 - mix('r')), az = mix('az'), el = mix('el'), rainy = mix('r')
    U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); U.uNight.value = night; U.uWet.value = wet; U.uCover.value = mix('cov'); U.uGround.value.set('#4d6b3a').multiplyScalar(0.3 + 0.7 * l); U.uCar.value.copy(car.position); U.uTime.value = time
    sun.intensity = 4.6 * l * (1 - rainy * 0.75); sun.color.copy(U.uSunCol.value); hemi.intensity = 0.35 + 0.35 * l; hemi.color.copy(U.uMid.value).lerp(white, 0.35); hemi.groundColor.copy(U.uLow.value).multiplyScalar(0.5); scene.environmentIntensity = 0.75 + night * 0.5; U.uSunCol.value.multiplyScalar(lerp(1, 0.25, Math.max(rainy, night * 0.8)))
    water.color.copy(A.sea).lerp(B.sea, t).multiplyScalar(0.75); lamp.intensity = Math.max(night, rainy * 0.8) * 420; post.P.uHaze.value = 0.0011 * mix('haze'); post.F.uExp.value = lerp(1.02, 1.5, night) + rainy * 0.12; post.bloom.strength = (0.2 + night * 0.35) * (reveal < 1500 ? 0.45 : 1)
    const look_ = g * 40 + mm; relit += dt; if (Math.abs(look_ - lit) > 6 || (relit > 0.5 && Math.abs(look_ - lit) > 0.8 && Math.abs(ds) < 0.02)) { lit = look_; relit = 0; sky.relight() }
    lamps.glow.color.setRGB(1, 0.8, 0.48).multiplyScalar(0.8 + night * 6); lamps.pool.opacity = Math.max(night, rainy * 0.5) * 0.4
    birds.forEach(b => { const { l, r, i } = b.userData, a = time * 0.16 + Math.ceil(i / 2) * 0.05; b.visible = night < 0.4 && rainy < 0.4; b.position.set(car.position.x + 34 + Math.cos(a) * 34 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.6, car.position.y + 13 + Math.sin(time * 0.7 + i) * 0.7, car.position.z - 60 + Math.sin(a) * 24); b.rotation.y = -a; const w = Math.sin(time * 6 + i) * 0.5; l.rotation.z = w; r.rotation.z = -w })
    { const a = time * 0.21; const px = plane.g.position; tmp.copy(car.position).addScaledVector(f.t, 62 + Math.sin(a) * 26).addScaledVector(f.r, 24 + Math.sin(a * 0.7 + 1) * 26); tmp.y = car.position.y + 15 + Math.sin(a * 1.3) * 4; if (!px.lengthSq()) px.copy(tmp); tmp2.copy(tmp).sub(px); px.lerp(tmp, 1 - Math.exp(-dt * 1.6)); const bank = clamp(Math.cos(a * 0.7 + 1) * 0.6, -0.6, 0.6); plane.g.rotation.set(clamp(tmp2.y * 0.03, -0.3, 0.3), yaw - Math.cos(a * 0.7 + 1) * 0.5, -bank, 'YXZ'); plane.prop.rotation.z = time * 34; plane.g.visible = rainy < 0.5; if (!still) plane.trail() }
    rainNow = rainy * mm; filtNow = lerp(filtNow, filt, 1 - Math.exp(-dt * 4)); rain.u.uAmt.value = rainNow; rain.u2.uAmt.value = rainNow * rainNow; rain.u2.uFilter.value = filtNow; rain.streaks.visible = rainNow > 0.01; rain.noise.visible = rainNow > 0.01 && filtNow < 0.99
    brake = lerp(brake, driving && down.down ? 1 : 0, 0.2); tail.emissiveIntensity = 2.2 + brake * 9 + night * 2
    // LiDAR view and the pulses the car sends out while it is a robot car
    if (loaded || xray) reveal = xray ? Math.max(0, Math.min(reveal, 260) - dt * (30 + reveal * 2.4)) : Math.min(3000, reveal + dt * (16 + reveal * 1.5)); post.P.uReveal.value = reveal; post.P.uPulse.value = (time * 26) % 95; post.P.uScan.value = still ? 0 : clamp((stopS(5) - s) / 30) * (Math.round(g) === 0 ? 0.45 : 0.9)
    intro = loaded ? Math.min(1, intro + dt / 3.4) : intro
    tmp.copy(car.position).addScaledVector(f.t, 20); tmp.x = Math.round(tmp.x * 4) / 4; tmp.z = Math.round(tmp.z * 4) / 4; if (Math.abs(s - shadeS) > 0.02 || Math.abs(latV) > 0.02 || ++shade % 4 === 0) { shadeS = s; renderer.shadowMap.needsUpdate = true } sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(U.uSun.value.y < 0.16 ? tmp2.copy(U.uSun.value).setY(0.16).normalize() : U.uSun.value, 130); tuftsAt.value.set(tmp.copy(car.position).addScaledVector(f.t, small ? 8 : 16).x, tmp.z)
    arm.rotation.z = smooth((s - stopS(0) + 8) / 5) * 1.35
    // camera: low chase on the road, three-quarter view at a stop
    const n = Math.round(g), at = smooth(1.35 - Math.abs(s - stopS(n)) / 17), tall = cam.aspect < 1, hero = n === 0 ? at : 0, stopK = n === 0 ? 0 : at
    tmp.copy(f.p).addScaledVector(f.t, lerp(lerp(-8.2, -15, stopK), -9.5, hero)).addScaledVector(f.r, lerp(lerp(lat * 0.75, -8, stopK), -4.6, hero)).addScaledVector(Y, lerp(lerp(2.7, 4.6, stopK), 1.9, hero))
    if (tall) tmp.addScaledVector(f.t, -5 * at).addScaledVector(f.r, -2 * stopK).addScaledVector(Y, 1.8 * at)
    const sf = frame(stopS(n)); tmp2.copy(f.p).addScaledVector(f.t, lerp(14, 10, hero)).addScaledVector(f.r, lerp(lat * 0.4, 1.5, hero)).addScaledVector(Y, lerp(1.5, 2.1, hero)).lerp(sf.p.addScaledVector(sf.r, 7).addScaledVector(Y, 3.6), stopK * 0.85)
    if (!still) { const a = Math.pow(1 - intro, 3); tmp.addScaledVector(Y, a * 9 + Math.sin(time * 0.6) * 0.05).addScaledVector(f.t, -a * 13).addScaledVector(f.r, Math.sin(time * 0.43) * 0.12) }
    const k = first || still ? 1 : 1 - Math.exp(-dt * 6); eye.lerp(tmp, k); look.lerp(tmp2, k); cam.position.copy(eye); sky.dome.position.copy(eye)
    rush = lerp(rush, clamp(Math.abs(ds) / dt / 40), 1 - Math.exp(-dt * 3)); if (!still) { eye.y += 0; cam.position.x += Math.sin(time * 41) * 0.012 * rush; cam.position.y += Math.sin(time * 53) * 0.014 * rush } cam.lookAt(look); first = false
    cam.fov = (tall ? 58 : 44) + (still ? 0 : rush * 12); cam.updateProjectionMatrix()
    const w = renderer.domElement.width, h = renderer.domElement.height
    if (tall) cam.setViewOffset(w, h, 0, h * (0.2 * stopK - 0.24 * hero), w, h); else cam.setViewOffset(w, h, -w * (0.2 * stopK + 0.27 * hero), h * 0.03 * hero, w, h)
    // readouts
    const km = Math.round(lerp(kms[i], kms[i + 1], g - i)); if (km !== kmShown) $('#km').textContent = kmShown = km
    if (n !== cur) { cur = n; links.forEach((a, j) => (j === n ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'))) }
    document.documentElement.style.setProperty('--sky', '#' + U.uLow.value.getHexString())
    post.F.uT.value = time % 10; post.F.uBlur.value = still ? 0 : clamp(dt ? 0.016 / dt : 0, 0, 1) * 0.75; if (warm) post.render(scene, cam, dt, car, true); if (window.__perf) window.__perf(renderer.info.render); renderer.info.reset(); requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
