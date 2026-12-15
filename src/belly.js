// Your body (Canteen + Training Room): the stomach, body weight, stamina, strength and what they do.
//
// STOMACH 0..1 fills with every bite (canteen.js) and digests slowly. Zones: comfortable -> STUFFED (bites pay
// BELLY.stuffedBonus x coins, the face goes green) -> DANGER (gurgles, a heartbeat, "BLEGH?" warnings) ->
// past BELLY.pukeAt you THROW UP: slow motion, shake, a chunky arc of puke (blobs + particles) and a
// slippery PUDDLE where it lands. Anyone who runs through a puddle slips (stun + a backwards fall).
// Your puke is relayed to the others in the server (main.js troll 'puke'), who see it + get the puddle.
// In the rocket a full stomach turns into NAUSEA (the shakes, warp speed and the centrifuge's dizziness
// add to it); in zero gravity the puke FLOATS round the cabin in blobs and splats on your screen.
// WEIGHT builds from eating past the stuffed line and burns off with training: the body gets rounder
// (+ a springy jiggle on every bite) and a bit slower. STRENGTH (gym.js) makes you a little faster.
// Everything that changes speed / jump is composed here into player.mods.
import { CircleGeometry, Color, DynamicDrawUsage, InstancedMesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three'
import { BELLY, CANTEEN, GYM } from './config.js'
import { player } from './player.js'
import { seating } from './seating.js'
import { registerSfx, sfx } from './audio.js'
import { toTexture } from './textures.js'
import { paintSplat } from './spaceport/rooms.js'
import './hud/rooms.css'

const rr = (a, b) => a + Math.random() * (b - a)
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const clamp01 = (v) => Math.max(0, Math.min(1, v))

// --- Sounds -------------------------------------------------------------------------------------------
registerSfx('gurgle', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.4)
  for (let i = 0; i < 4; i++) tone(d, t + i * 0.09, 0.14, { type: 'sine', f: rr(90, 160), f2: rr(50, 90), peak: 0.35, vib: 30, vibRate: 22 })
  noise('brown', d, t, 0.45, { type: 'lowpass', f: 260, peak: 0.5 })
})
registerSfx('retch', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.5)
  tone(d, t, 0.35, { type: 'sawtooth', f: 180, f2: 90, peak: 0.25, vib: 40, vibRate: 30 })
  noise('pink', d, t, 0.35, { f: 700, q: 2, peak: 0.6 })
})
registerSfx('puke', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.6)
  tone(d, t, 0.25, { type: 'sawtooth', f: 220, f2: 110, peak: 0.25, vib: 50, vibRate: 28 })
  noise('pink', d, t + 0.05, 1.0, { type: 'bandpass', f: 500, f2: 260, q: 0.8, peak: 0.9, a: 0.02 })
  noise('brown', d, t + 0.1, 1.1, { type: 'lowpass', f: 400, peak: 0.8 })
  for (let i = 0; i < 6; i++) noise('white', d, t + 0.4 + i * 0.11, 0.06, { f: rr(800, 1800), q: 3, peak: 0.4 })
})
registerSfx('splat', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.45)
  noise('pink', d, t, 0.22, { type: 'lowpass', f: 1200, f2: 300, peak: 0.9 })
  tone(d, t, 0.12, { f: 140, f2: 60, peak: 0.4 })
})
registerSfx('jiggle', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.2)
  tone(d, t, 0.22, { type: 'sine', f: o.f ?? 300, f2: (o.f ?? 300) * 0.6, peak: 0.25, vib: 40, vibRate: 18 })
})

export function createBelly({ scene, fx, hud, store, sayMe, shake, slowMo, sendPuke, headPos, camera, journey }) {
  const R = store.data.rooms
  const st = {
    stomach: 0,
    nausea: 0,
    warnT: 0,
    pukeT: -1, // >= 0 while a puke is running (the stream)
    pukeK: null, // the colour set of the running puke
    zeroG: false,
    immune: 0, // s you can't slip on your own puddle
    tilt: 0, // backwards fall after a slip (radians, main tilts the avatar)
    tiltV: 0,
    jig: 0,
    jigV: 0,
    dizzy: 0,
    zone: 'ok',
    rocketWarned: false,
    saveT: 0,
  }
  // Shared with canteen.js / gym.js.
  const body = {
    strength: store.data.stats.strength || 0,
    stamina: 1,
    exhausted: false,
    buff: null, // { id, t, cfg }
    eating: false,
  }

  store.on((e) => {
    if (e.type === 'hydrate') body.strength = Math.max(body.strength, store.data.stats.strength || 0)
  })

  // --- Puddles: pooled splat decals --------------------------------------------------------------------
  const P = BELLY.puddle
  const splatTex = toTexture(paintSplat(7), { srgb: true, anisotropy: 4 })
  const puddleMat = new MeshStandardMaterial({ map: splatTex, transparent: true, depthWrite: false, roughness: 0.08, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 })
  const puddleMesh = new InstancedMesh(new CircleGeometry(1, 20).rotateX(-Math.PI / 2), puddleMat, P.max)
  puddleMesh.instanceMatrix.setUsage(DynamicDrawUsage)
  puddleMesh.count = 0
  puddleMesh.frustumCulled = false
  puddleMesh.renderOrder = 2
  scene.add(puddleMesh)
  const puddles = [] // { x, y, z, r, age, life, col, rot }
  const o3 = new Object3D()
  const col = new Color()
  function addPuddle(x, y, z, colHex, r = P.r) {
    if (puddles.length >= P.max) puddles.shift()
    puddles.push({ x, y, z, r: r * rr(0.85, 1.15), age: 0, life: P.life, col: colHex, rot: Math.random() * 6.28 })
  }
  function drawPuddles(dt) {
    let n = 0
    for (let i = puddles.length - 1; i >= 0; i--) {
      const p = puddles[i]
      p.age += dt
      if (p.age > p.life) puddles.splice(i, 1)
    }
    for (const p of puddles) {
      const grow = Math.min(1, p.age / 0.35)
      const fade = 1 - clamp01((p.age - (p.life - 3)) / 3)
      const s = p.r * (0.3 + 0.7 * grow) * (0.4 + 0.6 * fade)
      o3.position.set(p.x, p.y + 0.02 + n * 0.0015, p.z)
      o3.rotation.set(0, p.rot, 0)
      o3.scale.set(s, 1, s)
      o3.updateMatrix()
      puddleMesh.setMatrixAt(n, o3.matrix)
      puddleMesh.setColorAt(n, col.set(p.col))
      n++
    }
    puddleMesh.count = n
    puddleMesh.instanceMatrix.needsUpdate = true
    if (puddleMesh.instanceColor) puddleMesh.instanceColor.needsUpdate = true
  }

  // --- Blobs: chunky puke (arcs to the floor, or floats in zero gravity) ---------------------------------
  const NB = BELLY.rocket.blobs
  const blobMat = new MeshStandardMaterial({ roughness: 0.25, metalness: 0.05 })
  const blobMesh = new InstancedMesh(new SphereGeometry(1, 10, 7), blobMat, NB)
  blobMesh.instanceMatrix.setUsage(DynamicDrawUsage)
  blobMesh.count = 0
  blobMesh.frustumCulled = false
  scene.add(blobMesh)
  const blobs = [] // { x, y, z, vx, vy, vz, r, age, life, col, zeroG, wob }
  function addBlob(o) {
    if (blobs.length >= NB) blobs.shift()
    blobs.push({ age: 0, wob: Math.random() * 6, ...o })
  }
  const camV = { x: 0, y: 0, z: 0 }
  function stepBlobs(dt) {
    const cap = journey()?.capsuleOrigin
    for (let i = blobs.length - 1; i >= 0; i--) {
      const b = blobs[i]
      b.age += dt
      if (b.age > b.life) {
        blobs.splice(i, 1)
        continue
      }
      if (b.zeroG) {
        // drift, gentle drag, bounce inside the cabin
        b.vx *= Math.exp(-0.15 * dt)
        b.vy *= Math.exp(-0.15 * dt)
        b.vz *= Math.exp(-0.15 * dt)
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.z += b.vz * dt
        if (cap) {
          const dx = b.x - cap.x
          const dz = b.z - cap.z
          const d = Math.hypot(dx, dz)
          if (d > 8.5) {
            b.vx -= (2 * (b.vx * dx + b.vz * dz) * dx) / (d * d)
            b.vz -= (2 * (b.vx * dx + b.vz * dz) * dz) / (d * d)
            b.x = cap.x + (dx / d) * 8.4
            b.z = cap.z + (dz / d) * 8.4
          }
          if (b.y < cap.y + 0.3 || b.y > cap.y + 5.5) {
            b.vy = -b.vy * 0.8
            b.y = Math.max(cap.y + 0.3, Math.min(cap.y + 5.5, b.y))
          }
        }
        // splat on your face
        if (!b.hit && b.age > 0.6) {
          camV.x = camera.position.x - b.x
          camV.y = camera.position.y - b.y
          camV.z = camera.position.z - b.z
          if (camV.x * camV.x + camV.y * camV.y + camV.z * camV.z < 0.8) {
            b.hit = true
            b.age = b.life - 0.2
            screenSplat(b.col)
          }
        }
      } else {
        b.vy -= 18 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.z += b.vz * dt
        if (b.y <= b.floor) {
          // hits the floor: a small splash, and the first one makes the puddle
          fx.puff(b.x, b.floor + 0.05, b.z, { count: 2, color: b.col, size: 0.15, grow: 2.2, spread: 0.1, up: 0.5, speed: 1.2, life: 0.4, alpha: 0.9, grav: 3 })
          if (b.first) {
            addPuddle(b.x, b.floor, b.z, b.col)
            sfx('splat', { vol: 0.45 })
          }
          blobs.splice(i, 1)
        }
      }
    }
    let n = 0
    for (const b of blobs) {
      const w = b.zeroG ? 1 + Math.sin(b.age * 6 + b.wob) * 0.18 : 1
      const fade = b.zeroG ? Math.min(1, (b.life - b.age) / 1.2) : 1
      o3.position.set(b.x, b.y, b.z)
      o3.rotation.set(b.age * 2, b.wob, 0)
      o3.scale.set(b.r * w * fade, (b.r / w) * fade, b.r * w * fade)
      o3.updateMatrix()
      blobMesh.setMatrixAt(n, o3.matrix)
      blobMesh.setColorAt(n, col.set(b.col))
      n++
    }
    blobMesh.count = n
    blobMesh.instanceMatrix.needsUpdate = true
    if (blobMesh.instanceColor) blobMesh.instanceColor.needsUpdate = true
  }

  // --- HUD: the stomach jar + stamina + strength (right edge), the screen splat ---------------------------
  const meters = document.createElement('div')
  meters.className = 'rm-meters'
  meters.innerHTML = `
    <div class="rm-belly"><div class="rm-jar"><i class="rm-fill"></i><b class="rm-face">🙂</b></div><span class="rm-lbl">Tummy</span></div>
    <div class="rm-stam"><div class="rm-bar"><i></i></div><span class="rm-lbl">Energy</span></div>
    <div class="rm-str"><b>💪 0</b></div>`
  // a compact row under Reset Avatar / Skip To End (the top-centre column)
  const topRow = hud.root.querySelector('.hud-top .top-row')
  if (topRow) topRow.after(meters)
  else hud.root.appendChild(meters)
  const jar = meters.querySelector('.rm-jar')
  const fill = meters.querySelector('.rm-fill')
  const face = meters.querySelector('.rm-face')
  const stamBar = meters.querySelector('.rm-stam i')
  const strEl = meters.querySelector('.rm-str b')
  const vign = document.createElement('div')
  vign.className = 'rm-vignette'
  hud.root.appendChild(vign)
  const splatEl = document.createElement('div')
  splatEl.className = 'rm-splat'
  hud.root.appendChild(splatEl)
  let splatTimer = 0
  function screenSplat(c) {
    splatEl.style.setProperty('--c', c)
    splatEl.innerHTML = Array.from({ length: 6 }, () => `<i style="left:${rr(5, 80)}%;top:${rr(5, 75)}%;width:${rr(14, 30)}vmin;height:${rr(12, 26)}vmin"></i>`).join('')
    splatEl.classList.remove('show')
    void splatEl.offsetWidth
    splatEl.classList.add('show')
    clearTimeout(splatTimer)
    splatTimer = setTimeout(() => splatEl.classList.remove('show'), 2600)
    sfx('splat', { vol: 0.6 })
    hud.big('SPLAT! 🤢', 'green', 1.2)
    shake(0.08, 0.4)
  }
  let lastFace = ''
  let shownMeters = false
  function drawHud(show) {
    if (show !== shownMeters) {
      shownMeters = show
      meters.classList.toggle('show', show)
    }
    if (!show) return
    fill.style.transform = `scaleY(${Math.min(1, st.stomach)})`
    const z = st.zone
    const f = st.pukeT >= 0 ? '🤮' : z === 'danger' ? '🤢' : z === 'stuffed' ? '😋' : st.stomach > 0.25 ? '😊' : '🙂'
    if (f !== lastFace) {
      face.textContent = f
      lastFace = f
    }
    jar.dataset.zone = z
    stamBar.style.transform = `scaleX(${body.stamina})`
    stamBar.parentElement.classList.toggle('low', body.exhausted)
    strEl.textContent = `💪 ${Math.floor(body.strength)}`
  }

  // --- Eating -----------------------------------------------------------------------------------------
  // A bite of `fill` stomach. Returns { zone, coinsK } for the bite's reward.
  function bite(fillK) {
    const before = st.stomach
    st.stomach = Math.max(0, st.stomach + fillK)
    const over = Math.max(0, st.stomach - Math.max(before, BELLY.zones.stuffed))
    if (fillK > 0 && over > 0) R.weight = Math.min(1, R.weight + over * BELLY.weightGain)
    st.jigV += fillK > 0 ? 3.5 : 1
    sfx('jiggle', { vol: 0.12, f: 380 - st.stomach * 200 })
    refreshZone()
    if (st.stomach >= BELLY.pukeAt) later(0.35, () => puke())
    else if (st.zone === 'danger' && fillK > 0) {
      sayMe(pick(['BLEGH?', 'Ugh...', 'One more...?', 'Urp...', "I'm fine. I'm FINE."]), 1.4)
      sfx('gurgle', { vol: 0.35 })
    }
    return { zone: st.zone, coinsK: st.zone === 'stuffed' || st.zone === 'danger' ? BELLY.stuffedBonus : 1 }
  }
  function refreshZone() {
    const Z = BELLY.zones
    const z = st.stomach >= Z.danger ? 'danger' : st.stomach >= Z.stuffed ? 'stuffed' : 'ok'
    if (z !== st.zone) {
      if (z === 'stuffed' && st.zone === 'ok') hud.toast('😋 STUFFED! Bites pay x1.5 coins... careful!')
      if (z === 'danger') {
        hud.big('🤢 DANGER ZONE!', 'red', 1.4)
        sfx('heartbeat', { vol: 0.4 })
      }
      st.zone = z
    }
  }

  // --- Throwing up --------------------------------------------------------------------------------------
  const timers = []
  function later(s, fn) {
    timers.push({ t: s, fn })
  }
  const mouth = { x: 0, y: 0, z: 0 }
  function mouthPos() {
    const h = headPos()
    if (h) {
      mouth.x = h.x + Math.sin(player.facing) * 0.25
      mouth.y = h.y - 0.05
      mouth.z = h.z + Math.cos(player.facing) * 0.25
    } else {
      const p = player.renderPosition
      mouth.x = p.x + Math.sin(player.facing) * 0.35
      mouth.y = p.y + 1.55
      mouth.z = p.z + Math.cos(player.facing) * 0.35
    }
    return mouth
  }
  const colorsOf = (id) => (BELLY.colors.find((c) => c.id === id) ?? BELLY.colors[0])
  // zeroG: floating blobs in the rocket. Local only = no relay (the relay's own echo).
  function puke({ zeroG = false } = {}) {
    if (st.pukeT >= 0) return
    const C = colorsOf(R.puke)
    st.pukeT = 0
    st.pukeK = C
    st.zeroG = zeroG
    st.immune = 3
    st.stomach = BELLY.pukeEmpty
    st.nausea = 0
    refreshZone()
    store.stat('pukes')
    if (zeroG) store.stat('rocketPukes')
    sfx('retch', { vol: 0.5 })
    later(0.25, () => sfx('puke', { vol: 0.65 }))
    hud.big(zeroG ? '🤮 ZERO-G PUKE!' : '🤮 BLEEEGH!', 'green', 1.8)
    sayMe(pick(['BLEEEEGH', 'HURRRK', 'Not again...', 'Worth it.', 'oops']), 2)
    shake(0.18, 1.0)
    slowMo(BELLY.slowMo.k, BELLY.slowMo.s)
    vign.classList.add('green')
    setTimeout(() => vign.classList.remove('green'), 1600)
    const m = mouthPos()
    sendPuke?.({ x: m.x, y: m.y, z: m.z, yaw: player.facing, c: C.id, g: zeroG ? 1 : 0 })
    // the floor under you (seated in the rocket: the floor in front of the seat)
    st.floorY = seating.seat ? seating.stand?.y ?? player.renderPosition.y : player.renderPosition.y
  }
  // Someone else threw up (relayed): their arc, blobs and the puddle. No stats, no slow motion.
  function remotePuke(o) {
    const C = colorsOf(o.c)
    const dirX = Math.sin(o.yaw)
    const dirZ = Math.cos(o.yaw)
    sfx('puke', { vol: 0.35 })
    for (let i = 0; i < 14; i++) spawnChunk(o.x, o.y, o.z, dirX, dirZ, C, !!o.g, i === 0, o.y - 1.6)
  }
  function spawnChunk(x, y, z, dirX, dirZ, C, zeroG, first, floor) {
    const sp = zeroG ? rr(1.5, 3) : rr(3, 5.2)
    addBlob({
      x: x + rr(-0.05, 0.05),
      y: y + rr(-0.05, 0.05),
      z: z + rr(-0.05, 0.05),
      vx: dirX * sp + rr(-0.6, 0.6),
      vy: zeroG ? rr(-0.6, 0.9) : rr(0.4, 1.8),
      vz: dirZ * sp + rr(-0.6, 0.6),
      r: rr(0.07, 0.16),
      life: zeroG ? BELLY.rocket.blobLife * rr(0.7, 1.1) : 3,
      col: pick(C.cols),
      zeroG,
      first,
      floor,
    })
  }
  function stepPuke(dt) {
    if (st.pukeT < 0) return
    st.pukeT += dt
    const C = st.pukeK
    const m = mouthPos()
    const dirX = Math.sin(player.facing)
    const dirZ = Math.cos(player.facing)
    if (st.pukeT > 0.25 && st.pukeT < 1.25) {
      // the stream: particles every frame + chunky blobs
      for (let i = 0; i < 4; i++) {
        const c = pick(C.cols)
        fx.trail(m.x, m.y, m.z, { glow: !!C.glow && Math.random() < 0.5, color: c, size: rr(0.16, 0.3), size1: rr(0.08, 0.16), alpha: 1, life: rr(0.5, 0.8), vx: dirX * rr(3, 5) + rr(-0.5, 0.5), vy: st.zeroG ? rr(-0.3, 0.5) : rr(0.5, 1.6), vz: dirZ * rr(3, 5) + rr(-0.5, 0.5), drag: st.zeroG ? 0.6 : 0.3, grav: st.zeroG ? 0 : 14, fadeIn: 0.01 })
      }
      if (Math.random() < dt * 40) spawnChunk(m.x, m.y, m.z, dirX, dirZ, C, st.zeroG, !st.madePuddle, st.floorY)
      st.madePuddle = true
      if (C.glow && Math.random() < dt * 10) fx.sparkle(m.x + dirX * 0.5, m.y, m.z + dirZ * 0.5, { count: 2, color: pick(C.cols), speed: 1.5, up: 0.5, grav: st.zeroG ? 0 : 4 })
    }
    if (st.pukeT > 1.6) {
      st.pukeT = -1
      st.madePuddle = false
      later(0.4, () => sayMe(pick(['...much better.', 'Who wants seconds?', 'I can eat again!', '*wipes mouth*']), 2))
    }
  }

  // --- Slipping ---------------------------------------------------------------------------------------
  function checkSlip() {
    if (st.immune > 0 || seating.active || player.frozen || player.stun > 0 || !player.grounded) return
    const sp = Math.hypot(player.velocity.x, player.velocity.z)
    if (sp < 2.2) return
    const p = player.position
    for (const pd of puddles) {
      if (pd.age < 0.4 || Math.abs(pd.y - p.y) > 0.6) continue
      if (Math.hypot(p.x - pd.x, p.z - pd.z) > pd.r * 0.8) continue
      // whoosh: legs out, glide on, land on your back
      player.stun = P.slip
      player.velocity.x *= 1.6
      player.velocity.z *= 1.6
      player.velocity.y = 4.5
      st.tiltV = -9
      st.immune = P.slip + 1
      sfx('slip')
      later(P.slip * 0.6, () => sfx('landThud', { vol: 0.5 }))
      shake(0.15, 0.5)
      hud.big('SLIPPED! 😵', 'gold', 1.2)
      store.stat('slips')
      fx.puff(p.x, p.y + 0.1, p.z, { count: 10, color: pd.col, size: 0.2, grow: 1.5, up: 1.5, speed: 2.5, alpha: 0.9, grav: 6, life: 0.6 })
      for (let i = 0; i < 6; i++) fx.sparkle(p.x, p.y + 1.6, p.z, { count: 1, color: '#ffe14d', size: 0.3, speed: 1.5, up: 1.5, grav: 1, life: 1.4 })
      return
    }
  }

  // --- Rocket: nausea + zero gravity -----------------------------------------------------------------
  function stepRocket(dt) {
    const j = journey()
    if (!j) return
    if (j.mode === 'count' && !st.rocketWarned && st.stomach >= BELLY.rocket.threshold && !(body.buff?.cfg.astro)) {
      st.rocketWarned = true
      hud.toast('🤢 You ate a LOT... this launch could get messy!', 3.2)
    }
    if (j.mode === 'off' || j.mode === 'planet') st.rocketWarned = false
    if (j.mode !== 'flight') {
      st.nausea = Math.max(0, st.nausea - dt * 0.2)
      return
    }
    if (body.buff?.cfg.astro) return // astronaut food: no space sickness
    const B = BELLY.rocket
    const shaky = (j.t > 0 && j.t < 6) || (j.t > 36 && j.t < 39) || (j.t > 56 && j.t < 63) || j.t > 88
    const base = st.stomach >= B.threshold ? (st.stomach - B.threshold + 0.15) * 0.06 : 0
    const dizzy = st.dizzy > 0 ? 0.08 : 0
    if (base + dizzy > 0) st.nausea += dt * (base + dizzy) * (shaky ? 1 + B.nauseaPerShake * 10 : 1)
    if (st.nausea > 0.55 && !st.nWarn) {
      st.nWarn = true
      sayMe(pick(['I feel... floaty.', 'Not the warp...', 'Hrrk...', 'Uh oh.']), 1.6)
      sfx('gurgle', { vol: 0.35 })
    }
    if (st.nausea >= 1) {
      st.nWarn = false
      puke({ zeroG: j.t > B.zeroGAfter && j.t < 86 })
    }
  }

  // --- Body: speed / jump mods, the look ------------------------------------------------------------
  function strengthK() {
    return 1 + Math.min(GYM.strengthCap, body.strength * GYM.strengthSpeed * 0.1) // 1000 strength = +15%
  }
  function composeMods(dt) {
    let sp = strengthK() * (1 - R.weight * 0.22) * (body.exhausted ? GYM.stamina.slow : 1)
    let jp = 1 - R.weight * 0.18
    const b = body.buff
    if (b) {
      if (b.cfg.s > 0) {
        b.t -= dt
        if (b.t <= 0) body.buff = null
      }
      if (body.buff) {
        sp *= b.cfg.speed ?? 1
        jp *= b.cfg.jump ?? 1
      }
    }
    player.mods.speed = sp
    player.mods.jump = jp
  }
  // The body's width multiplier for main.js (stomach + weight + the jiggle) and the slip tilt.
  const look = { sx: 1, sy: 1, tilt: 0 }
  function stepLook(dt) {
    // spring jiggle
    st.jigV += -st.jig * 160 * dt - st.jigV * 9 * dt
    st.jig += st.jigV * dt
    const L = BELLY.look
    const w = 1 + st.stomach * L.belly + R.weight * L.weight
    look.sx = w * (1 + st.jig * L.jiggle)
    look.sy = 1 - st.jig * L.jiggle * 0.6
    // slip: fall back, lie there, get up
    if (st.tiltV !== 0 || st.tilt !== 0) {
      if (player.stun > 0.25) st.tilt = Math.max(-1.35, st.tilt + st.tiltV * dt)
      else {
        st.tiltV = 0
        st.tilt = Math.min(0, st.tilt + dt * 4)
      }
    }
    look.tilt = st.tilt
  }

  // --- Per frame --------------------------------------------------------------------------------------
  let rocketT = 0
  function update(dt, { show = false } = {}) {
    for (let i = timers.length - 1; i >= 0; i--) {
      timers[i].t -= dt
      if (timers[i].t <= 0) timers.splice(i, 1)[0].fn()
    }
    st.immune = Math.max(0, st.immune - dt)
    if (!body.eating) st.stomach = Math.max(0, st.stomach - BELLY.digest * dt)
    R.weight = Math.max(0, R.weight - BELLY.weightLoss * dt * 0.1)
    refreshZone()
    // danger zone: gurgles + a heartbeat + the green tint
    if (st.zone === 'danger') {
      st.warnT -= dt
      if (st.warnT <= 0) {
        st.warnT = BELLY.warnEvery
        sfx(Math.random() < 0.5 ? 'gurgle' : 'heartbeat', { vol: 0.3 })
        st.jigV += 1.5
      }
    }
    vign.classList.toggle('danger', st.zone === 'danger')
    // dizzy (centrifuge): inverted controls, stars round your head
    if (st.dizzy > 0) {
      st.dizzy -= dt
      player.invert = st.dizzy > 0
      if (Math.random() < dt * 8) {
        const p = player.renderPosition
        const a = performance.now() / 200
        fx.sparkle(p.x + Math.cos(a) * 0.5, p.y + 2.1, p.z + Math.sin(a) * 0.5, { count: 1, color: '#ffe14d', size: 0.28, speed: 0.2, up: 0.1, grav: 0, life: 0.6 })
      }
      if (st.dizzy <= 0) {
        player.invert = false
        hud.toast('The room stopped spinning. Phew!')
      }
    }
    vign.classList.toggle('dizzy', st.dizzy > 0)
    stepPuke(dt)
    stepBlobs(dt)
    drawPuddles(dt)
    checkSlip()
    stepRocket(dt)
    composeMods(dt)
    stepLook(dt)
    // buff particles
    const b = body.buff
    if (b && (rocketT -= dt) <= 0) {
      rocketT = 0.08
      const p = player.renderPosition
      if (b.cfg.gold) fx.sparkle(p.x + rr(-0.4, 0.4), p.y + rr(0.4, 2), p.z + rr(-0.4, 0.4), { count: 1, color: '#ffd84a', size: 0.25, speed: 0.5, up: 0.6, grav: -0.5, life: 0.8 })
      if (b.cfg.hearts && Math.random() < 0.3) fx.sparkle(p.x + rr(-0.4, 0.4), p.y + 2, p.z + rr(-0.4, 0.4), { count: 1, color: '#ff6ac1', size: 0.35, speed: 0.3, up: 0.8, grav: -0.6, life: 1.2 })
      if (b.cfg.frost) fx.trail(p.x + rr(-0.4, 0.4), p.y + rr(0.5, 1.8), p.z + rr(-0.4, 0.4), { glow: true, color: '#bfe9ff', size: 0.08, size1: 0.02, life: 0.8, vy: -0.4 })
      if (b.cfg.fire && Math.sin(performance.now() / 300) > 0.3) {
        const m = mouthPos()
        for (let i = 0; i < 3; i++) fx.trail(m.x, m.y, m.z, { glow: true, color: pick(['#ff4a1a', '#ff9d2e', '#ffd84a']), size: 0.12, size1: 0.35, alpha: 0.9, life: 0.4, vx: Math.sin(player.facing) * 3.5 + rr(-0.4, 0.4), vy: rr(0.2, 0.8), vz: Math.cos(player.facing) * 3.5 + rr(-0.4, 0.4), drag: 2, grav: -1.5 })
      }
      if (b.cfg.burps && Math.random() < 0.012) {
        sfx('burp', { vol: 0.35 })
        sayMe('*BURP*', 1)
        st.jigV += 2
      }
    }
    drawHud(show || st.stomach > 0.15 || body.stamina < 0.98 || st.dizzy > 0)
    // save weight now and then
    if ((st.saveT -= dt) <= 0) {
      st.saveT = 20
      store.touch()
    }
  }

  return {
    body,
    bite,
    puke,
    remotePuke,
    update,
    look,
    later,
    get stomach() {
      return st.stomach
    },
    get zone() {
      return st.zone
    },
    get weight() {
      return R.weight
    },
    setDizzy(s) {
      st.dizzy = Math.max(st.dizzy, s)
      player.invert = true
    },
    get dizzy() {
      return st.dizzy > 0
    },
    get puking() {
      return st.pukeT >= 0
    },
    burn(k) {
      R.weight = Math.max(0, R.weight - k)
      st.stomach = Math.max(0, st.stomach - k * 0.5)
    },
    // a finished dish's buff (CANTEEN.buffs)
    applyBuff(id) {
      const cfg = CANTEEN.buffs[id]
      if (!cfg) return
      hud.toast(cfg.toast, 2.8)
      if (cfg.stamina) body.stamina = Math.min(1, body.stamina + cfg.stamina)
      if (id === 'calm') st.stomach = Math.max(0, st.stomach - 0.1)
      if (cfg.s > 0) body.buff = { id, t: cfg.s, cfg }
    },
    screenSplat,
    shapeName() {
      const w = R.weight
      return w > 0.6 ? 'Big Boi' : w > 0.3 ? 'Chubby' : body.strength > 300 ? 'Buff' : 'Fit'
    },
    reset() {
      st.nausea = 0
      player.invert = false
      st.dizzy = 0
    },
  }
}
