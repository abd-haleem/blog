import * as THREE from 'three'
import { buildWorld, buildCar, buildRain, frame, stopS, GAP, STOPS, uniforms, groundMat } from './world.js'
import { initPanels } from './panels.js'

const $ = s => document.querySelector(s)
const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => ((x = clamp(x)), x * x * (3 - 2 * x))
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const small = Math.min(innerWidth, innerHeight) < 760

const SKILLS = ['C++', 'MATLAB', 'Python', 'OpenCV', 'OpenVINO', 'Deep learning', 'ROS', 'LiDAR mapping', 'Linux', 'scikit-learn', 'Elixir', 'Redis', 'Elasticsearch', 'Docker', 'Ruby on Rails', 'PostgreSQL', 'Stripe', 'Git', 'TypeScript', 'Node.js', 'MongoDB', 'AWS', 'n8n', 'OpenAI']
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
try { renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: !small, powerPreference: 'high-performance' }) } catch { document.documentElement.classList.add('flat') }
if (renderer) start()

function start() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(); scene.fog = new THREE.Fog('#fff', 45, 165)
  const cam = new THREE.PerspectiveCamera(42, 1, 0.5, 260)
  const hemi = new THREE.HemisphereLight('#fff', '#8fa593', 1.9), sun = new THREE.DirectionalLight('#fff3dc', 2.4)
  sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.normalBias = 0.06
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 1, far: 90 })
  scene.add(hemi, sun, sun.target); renderer.shadowMap.enabled = true
  const { arm } = buildWorld(scene, small), { car, body, puck, wheels } = buildCar(), rain = buildRain(small)
  scene.add(car, rain.streaks, rain.noise)
  const lamp = new THREE.SpotLight('#ffe9b0', 0, 40, 0.5, 0.6, 1.2); lamp.position.set(0, 1.2, -1.4); lamp.target.position.set(0, 0, -14); car.add(lamp, lamp.target)

  // weather by stop: sky, ground, ink for points, light, rain
  const W = [['#d5e3da', '#b4cbb5', '#17332c', 1, 0], ['#cfe3de', '#aec9b3', '#17332c', 1, 0], ['#c4d8d8', '#a5c0b0', '#17332c', 0.9, 0], ['#a9bdbf', '#8fa9a0', '#152c2a', 0.7, 0.12], ['#33474e', '#3d5450', '#cfe6e2', 0.32, 1], ['#16262f', '#23393b', '#b9d6d6', 0.2, 0], ['#e6cdb2', '#b9b48f', '#2c3029', 0.8, 0], ['#bfe0e4', '#a4cca0', '#12342f', 1.08, 0], ['#dfe4c6', '#b5c795', '#23331c', 1, 0], ['#d5e3da', '#b4cbb5', '#17332c', 1, 0], ['#f3d9a4', '#c9bd84', '#33301c', 0.95, 0]]
    .map(([a, b, c, l, r]) => ({ sky: new THREE.Color(a), gnd: new THREE.Color(b), ink: new THREE.Color(c), l, r }))

  // skills on yellow warning diamonds, cones between them
  const sign = t => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')
    x.translate(128, 128); x.rotate(Math.PI / 4); for (const [r, f] of [[86, '#10201c'], [80, '#ffc629'], [74, '#10201c'], [70, '#ffc629']]) { x.fillStyle = f; x.beginPath(); x.roundRect(-r, -r, r * 2, r * 2, 14); x.fill() }
    x.rotate(-Math.PI / 4); x.fillStyle = '#10201c'; x.textAlign = 'center'; x.textBaseline = 'middle'
    const words = t.split(' ').length > 2 ? [t.split(' ').slice(0, -1).join(' '), t.split(' ').at(-1)] : t.split(' '); let fs = 60; do x.font = `800 ${--fs}px "Overpass Variable"`; while (Math.max(...words.map(w => x.measureText(w).width)) > (words.length > 1 ? 160 : 176))
    words.forEach((w, i) => x.fillText(w, 0, (i - (words.length - 1) / 2) * fs + 4)); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx
  }
  const items = []
  const place = (s, lat) => { const f = frame(s); return f.p.clone().addScaledVector(f.r, lat) }
  const coneGeo = new THREE.ConeGeometry(0.42, 1.1, 14)
  document.fonts.load('800 60px "Overpass Variable"').finally(() => {
    SKILLS.forEach((t, i) => {
      const leg = Math.floor((i * (STOPS - 1)) / SKILLS.length), k = i - Math.ceil((leg * SKILLS.length) / (STOPS - 1)), s = stopS(leg) + 13 + k * 11, lat = (i % 2 ? 1 : -1) * 1.75
      const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: sign(t) })); o.scale.setScalar(2.3); o.position.copy(place(s, lat)).setY(1.5); scene.add(o); items.push({ t, s, lat, o, y: 1.5 })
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

  function resize() {
    const w = $('#scene').clientWidth, h = $('#scene').clientHeight, dpr = Math.min(devicePixelRatio, small ? 1.75 : 2)
    renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 56 : 42; cam.updateProjectionMatrix(); uniforms.uPx.value = dpr * h / 900; measure()
  }
  addEventListener('resize', resize); new ResizeObserver(measure).observe($('#main')); resize()

  let s = scrollToS(scrollY), prev = performance.now(), angle = 0, time = 0, intro = still ? 1 : 0, rainNow = 0, filtNow = 0, dark = null, cur = -1, yPos = scrollY, kmShown
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), sky = new THREE.Color(); let first = true
  const kms = stops.map(e => +e.dataset.km)

  function tick(now) {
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
      if (it.done) { if (it.o.visible) { it.o.position.y += 5 * dt; it.o.material.opacity -= 2.5 * dt; if (it.o.material.opacity <= 0) it.o.visible = false } continue }
      if (!it.cone && !still) it.o.position.y = it.y + Math.sin(time * 2 + it.s) * 0.12
      const near = Math.abs(ds) < 5 && it.s > Math.min(was, s) - 1.4 && it.s < Math.max(was, s) + 1.4 && Math.abs(lat - it.lat) < 1.15
      if (!near) continue
      it.done = true
      if (it.cone) { it.fly = f.t.clone().multiplyScalar(7).add(tmp.set((Math.random() - 0.5) * 6, 8, 0)); conesHit++; vel *= 0.35; tone(110, 0.2, 'square', 0.06) }
      else { collected.add(it.t); it.o.material.transparent = true; $('#got').textContent = collected.size; if (driving) toast('+ ' + it.t); tone(660, 0.12); setTimeout(() => tone(990, 0.18), 70) }
      $('#result').hidden = false
      $('#result').textContent = `You picked up ${collected.size} of ${SKILLS.length} skills${conesHit ? ` and hit ${conesHit} ${conesHit > 1 ? 'cones' : 'cone'}` : ' and left every cone standing'}.`
    }
    // weather
    const g = clamp((s - stopS(0)) / GAP, 0, STOPS - 1), i = Math.min(STOPS - 2, Math.floor(g)), t = smooth((g - i - 0.15) / 0.7), A = W[i], B = W[i + 1]
    sky.copy(A.sky).lerp(B.sky, t); scene.background.copy(sky); scene.fog.color.copy(sky); uniforms.uSky.value.copy(sky); groundMat.color.copy(A.gnd).lerp(B.gnd, t); uniforms.uInk.value.copy(A.ink).lerp(B.ink, t)
    const l = lerp(A.l, B.l, t); sun.intensity = 2.5 * l; hemi.intensity = 0.55 + 1.4 * l; lamp.intensity = clamp(0.75 - l) * 160
    const r = lerp(A.r, B.r, t); rainNow = r * mm; filtNow = lerp(filtNow, filt, 1 - Math.exp(-dt * 4)); rain.u.uAmt.value = rainNow; rain.u2.uAmt.value = rainNow * rainNow; rain.u2.uFilter.value = filtNow; uniforms.uNoise.value = rainNow * (1 - filtNow)
    rain.streaks.visible = rainNow > 0.01; rain.noise.visible = rainNow > 0.01 && filtNow < 0.99
    const isDark = l < 0.5; if (isDark !== dark) { dark = isDark; document.documentElement.style.setProperty('--on-sky', dark ? '#f5f8f1' : '#10201c') }
    // intro sweep and uniforms
    intro = Math.min(1, intro + dt / 1.8); uniforms.uReveal.value = 22 * (1 - Math.pow(1 - intro, 3)); uniforms.uCar.value.copy(car.position); uniforms.uAngle.value = angle; uniforms.uTime.value = time
    sun.position.copy(car.position).add(tmp.set(-22, 34, 16)); sun.target.position.copy(car.position)
    arm.rotation.z = smooth((s - stopS(0) + 8) / 5) * 1.35
    // camera: chase on the road, three-quarter view at a stop
    const n = Math.round(g), at = smooth(1.25 - Math.abs(s - stopS(n)) / 14), tall = cam.aspect < 1, hero = n === 0 ? at : 0, stopK = n === 0 ? 0 : at
    tmp.copy(f.p).addScaledVector(f.t, lerp(lerp(-11, -18, stopK), -25, hero)).addScaledVector(f.r, lerp(lerp(lat * 0.5, -7.5, stopK), -2, hero)).addScaledVector(up, lerp(lerp(4.9, 6, stopK), 5.5, hero))
    if (tall) tmp.addScaledVector(f.t, -7 * at).addScaledVector(f.r, -4 * stopK).addScaledVector(up, 2.5 * at)
    const sf = frame(stopS(n)); tmp2.copy(f.p).addScaledVector(f.t, 9).addScaledVector(up, 1.6).lerp(sf.p.addScaledVector(sf.r, 7).addScaledVector(up, 4), stopK * 0.85)
    const k = first || still ? 1 : 1 - Math.exp(-dt * 6); eye.lerp(tmp, k); look.lerp(tmp2, k); first = false; cam.position.copy(eye); cam.lookAt(look)
    uniforms.uQuiet.value = tall ? 0 : hero // keep the points off the intro text
    const w = renderer.domElement.width, h = renderer.domElement.height
    if (tall) cam.setViewOffset(w, h, 0, h * (0.2 * stopK - 0.2 * hero), w, h); else cam.setViewOffset(w, h, -w * (0.19 * stopK + 0.23 * hero), -h * 0.17 * hero, w, h)
    // readouts
    const km = Math.round(lerp(kms[i], kms[i + 1], g - i)); if (km !== kmShown) $('#km').textContent = kmShown = km
    if (n !== cur) { cur = n; links.forEach((a, j) => (j === n ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'))) }
    document.documentElement.style.setProperty('--sky', '#' + sky.getHexString())
    renderer.render(scene, cam); requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
