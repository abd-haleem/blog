// The car: "Car Concept" by Unity Fan (CC0) and Eric Chadwick / DGG for Khronos (CC BY 4.0), logos removed and simplified. See README.
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export function buildCar() {
  const car = new THREE.Group(), body = new THREE.Group(); car.add(body)
  const S = o => new THREE.MeshStandardMaterial(o), P = o => new THREE.MeshPhysicalMaterial(o)
  const mats = {
    paint: P({ color: '#ff4a12', metalness: 0.25, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.03 }), paint2: P({ color: '#0b0d12', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03 }),
    glass: S({ color: '#0a1016', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.72 }), mirror: S({ color: '#ffffff', metalness: 1, roughness: 0.03 }), trim: S({ color: '#15181d', roughness: 0.55 }), cabin: S({ color: '#262b33', roughness: 0.8 }), seat: S({ color: '#b9431c', roughness: 0.6 }),
    rim: S({ color: '#aeb6c0', metalness: 0.95, roughness: 0.24 }), tire: S({ color: '#101215', roughness: 0.88 }), disc: S({ color: '#878e96', metalness: 0.9, roughness: 0.4 }), pad: S({ color: '#ffc629', roughness: 0.4 }), metal: S({ color: '#c8ced6', metalness: 1, roughness: 0.25 }),
    head: S({ color: '#ffffff', emissive: '#fff1d2', emissiveIntensity: 5 }), tail: S({ color: '#ff2a12', emissive: '#ff1c08', emissiveIntensity: 3 }), signal: S({ color: '#ff9a2a', emissive: '#ff7a10', emissiveIntensity: 1 }),
  }
  const wheels = [-1, 1].flatMap(x => [-1, 1].map(z => { const pivot = new THREE.Group(), w = new THREE.Group(); pivot.position.set(x * 0.98, 0.384, z < 0 ? -1.485 : 1.314); pivot.add(w); car.add(pivot); return { pivot, w, front: z < 0 } }))
  const ready = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/car.glb').then(({ scene }) => {
    scene.rotation.y = Math.PI; body.add(scene); car.updateMatrixWorld(true); const v = new THREE.Vector3()
    for (const { w } of wheels) w.rotation.x = 0
    const list = []; scene.traverse(o => o.isMesh && list.push(o))
    for (const o of list) {
      o.material = mats[o.material.name] || mats.trim; o.castShadow = ['paint', 'paint2', 'tire'].some(k => o.material === mats[k]); o.receiveShadow = true
      new THREE.Box3().setFromObject(o).getCenter(v); car.worldToLocal(v); const wheel = ['rim', 'tire', 'disc', 'pad'].some(k => o.material === mats[k]) && wheels.reduce((a, b) => (a.pivot.position.distanceTo(v) < b.pivot.position.distanceTo(v) ? a : b))
      if (wheel) (o.material === mats.pad ? wheel.pivot : wheel.w).attach(o); else body.attach(o)
    }
    body.remove(scene)
    // the model comes with its front wheels turned 30 degrees: straighten them, or they wobble as they roll
    const straight = new THREE.Matrix4().makeRotationY(Math.PI / 6); for (const { pivot, w, front } of wheels) if (front) for (const o of [...w.children, ...pivot.children.filter(o => o !== w)]) o.applyMatrix4(straight)
    for (const { w } of wheels) for (const mat of [mats.rim, mats.tire]) { // one draw per material on each wheel
      const same = w.children.filter(o => o.material === mat); if (same.length < 2) continue
      const geo = mergeGeometries(same.map(o => { o.updateMatrix(); const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) { const a = o.geometry.attributes[k], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); g.setAttribute(k, new THREE.BufferAttribute(f, 3)) } g.setIndex(o.geometry.index); return g.applyMatrix4(o.matrix) }))
      same.forEach(o => w.remove(o)); const m = new THREE.Mesh(geo, mat); m.castShadow = mat === mats.tire; m.receiveShadow = true; w.add(m)
    }
  })
  // soft contact shadow, so it sits on the road in any light
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 14, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.8)'); g.addColorStop(0.55, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(3, 5.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); blob.position.y = 0.05; car.add(blob)
  // the LiDAR on the roof
  const mk = (geo, mat, y, p = body) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; p.add(m); return m }
  const mast = new THREE.Group(); mast.position.set(0, 1.1, 0.1); body.add(mast)
  mk(new THREE.CylinderGeometry(0.16, 0.3, 0.12, 24), mats.paint2, 0.06, mast); const puck = mk(new THREE.CylinderGeometry(0.19, 0.19, 0.24, 32), mats.metal, 0.24, mast); mk(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 32), mats.paint2, 0.39, mast)
  mk(new THREE.CylinderGeometry(0.194, 0.194, 0.1, 32), S({ color: '#05131a', emissive: '#1fe0d0', emissiveIntensity: 1.6 }), 0, puck); const eye = mk(new THREE.BoxGeometry(0.12, 0.12, 0.06), mats.paint2, 0, puck); eye.position.z = -0.18
  return { car, body, puck, wheels, ready, tail: mats.tail }
}
