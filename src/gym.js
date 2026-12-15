// The Training Room (east of the waiting room; geometry in spaceport/rooms.js, tunables GYM in config.js).
//
// Step on a station's pad: locked ones are bought for coins (never premium currency), owned ones start a
// session. Every rep is a TIMING GAME: a ring shrinks onto the target; tap TRAIN (E / click / the button)
// as it lines up. PERFECT = double gains + the combo grows (rings speed up), GOOD = gains, MISS = the
// combo breaks. Each rep costs stamina (EAT to refill it; empty = exhausted: slow walk, heavy breathing).
// Strength makes you a little faster everywhere (belly.js). Every 10 combo pays coins.
// Stations: DUMBBELLS (curls), TREADMILL (run; miss 3 in a row and you're FLUNG off the back), PUNCHING
// BAG (it swings back), CENTRIFUGE (you spin in the pod; DIZZY after: inverted controls, maybe puke),
// G-FORCE CHAIR (the G meter climbs, the screen shakes), ROCKET ENGINE TREADMILL (legendary, flames).
// Also: the BODY SCANNER (your title + shape), the TROPHY WALL (personal bests), BRICK the rival (arm
// wrestling: mash TRAIN to win the tug).
import { Vector3 } from 'three'
import { AIRPORT, BELLY, GYM } from './config.js'
import { player, resetPlayer } from './player.js'
import { syncYawToPlayer } from './camera.js'
import { inputState } from './input.js'
import { seating, sit, SIT, standUp } from './seating.js'
import { registerSfx, sfx } from './audio.js'

const Y = AIRPORT.walkY
const rr = (a, b) => a + Math.random() * (b - a)
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const deg = (d) => (d * Math.PI) / 180
const clamp01 = (v) => Math.max(0, Math.min(1, v))

registerSfx('clank', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.35)
  tone(d, t, 0.4, { type: 'square', f: 420, peak: 0.08 })
  tone(d, t, 0.6, { type: 'sine', f: 1260, peak: 0.12 })
  noise('white', d, t, 0.05, { f: 4000, q: 2, peak: 0.4 })
})
registerSfx('punch', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.5)
  noise('pink', d, t, 0.12, { type: 'lowpass', f: 1400, f2: 300, peak: 1 })
  tone(d, t, 0.15, { f: 120, f2: 50, peak: 0.6 })
})
registerSfx('perfect', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.28)
  const f = o.f ?? 880
  tone(d, t, 0.14, { type: 'triangle', f, peak: 0.3 })
  tone(d, t + 0.07, 0.22, { type: 'triangle', f: f * 1.5, peak: 0.3 })
})
registerSfx('miss', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.25)
  tone(d, t, 0.25, { type: 'square', f: 200, f2: 120, peak: 0.12 })
})
registerSfx('spinUp', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.3)
  tone(d, t, 0.6, { type: 'sawtooth', f: 80, f2: 220, peak: 0.08, a: 0.1, curve: 'hold' })
  noise('pink', d, t, 0.6, { f: 600, f2: 1400, q: 1, peak: 0.25 })
})
registerSfx('flameBurst', ({ now, out, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.35)
  noise('brown', d, t, 0.5, { type: 'lowpass', f: 500, peak: 1 })
  noise('white', d, t, 0.3, { f: 2000, q: 0.7, peak: 0.4 })
})

export function createGym({ scene, rooms, crowd, fx, hud, store, belly, pop, shake, headPos, confirm }) {
  // the bottom action button (boarding's Skip Time waits while we own it)
  const setAct = (cfg) => {
    hud.roomAction = !!cfg
    hud.action(cfg)
  }
  const G = rooms.gym
  const R = store.data.rooms
  const body = belly.body
  const S = GYM.stamina
  const st = {
    t: 0,
    s: null, // the running session { st, phase, period, combo, misses, ... }
    near: '',
    inside: false,
    told: false,
    wrestle: null,
    scanT: 0,
    trophyT: 0,
    breathT: 0,
  }
  for (const id of R.gear) rooms.setOwned(id, true)
  store.on((e) => {
    if (e.type === 'hydrate') for (const id of R.gear) rooms.setOwned(id, true)
  })
  const owned = (id) => R.gear.includes(id)
  const levelOf = (s) => {
    let i = 0
    while (i + 1 < GYM.levels.length && s >= GYM.levels[i + 1]) i++
    return i
  }
  // Brick, the gym rival.
  const brick = crowd.add({ x: G.rival.npc.x, z: G.rival.npc.z, y: Y, yaw: G.rival.npc.yaw, mode: 'idle', bag: null, scale: 1.3, shirt: '#ff4a3a', arms: '#e8b088', skin: '#e8b088', pants: '#1b1d26', name: G.rival.name, hat: true, hatColor: '#1b1d26' })

  // --- HUD: the timing ring -------------------------------------------------------------------------
  const ringEl = document.createElement('div')
  ringEl.className = 'gy-ring'
  ringEl.innerHTML = '<i class="gy-target"></i><i class="gy-shrink"></i><b class="gy-combo"></b><span class="gy-verb"></span>'
  hud.root.appendChild(ringEl)
  const shrink = ringEl.querySelector('.gy-shrink')
  const comboEl = ringEl.querySelector('.gy-combo')
  const verbEl = ringEl.querySelector('.gy-verb')
  const tugEl = document.createElement('div')
  tugEl.className = 'gy-tug'
  tugEl.innerHTML = '<span>YOU</span><div class="gy-tug-bar"><i></i></div><span>BRICK</span>'
  hud.root.appendChild(tugEl)
  const tugFill = tugEl.querySelector('i')

  // --- Sessions --------------------------------------------------------------------------------------
  function start(id) {
    const o = G.stations[id]
    if (st.s || st.wrestle) return
    if (body.exhausted) {
      hud.toast('😮‍💨 TOO TIRED! Eat something in the Canteen to refill your energy.')
      sfx('pant', { vol: 0.4 })
      return
    }
    const s = { id, o, phase: 0, period: GYM.ring.period, combo: 0, misses: 0, reps: 0, t: 0, anim: 0, g: 1, spin: 0 }
    st.s = s
    hud.closeWin()
    if (id === 'gchair') sit(o.seat, o.stand, { quiet: true, onStand: () => stop() })
    else if (id === 'centrifuge') {
      player.frozen = true
      sfx('hatch', { vol: 0.4 })
    } else {
      const sp = o.stand ?? { x: o.x, z: o.z + 1.2 }
      resetPlayer({ x: sp.x, y: Y, z: sp.z }, Math.PI)
      syncYawToPlayer()
      player.frozen = true
    }
    if (o.held) o.held.visible = true
    verbEl.textContent = o.verb
    ringEl.classList.add('show')
    setAct({ label: `${o.icon} ${o.name} · move to stop`, text: o.verb, color: 'blue', onTap: tap })
    hud.headline(`${o.icon} ${o.name.toUpperCase()}`, 'Tap when the ring hits the circle!', 'cyan', 2)
    if (id === 'centrifuge') sfx('spinUp')
  }
  function stop(silent = false) {
    const s = st.s
    if (!s) return
    st.s = null
    st.near = s.id // still on its pad: it only starts again once you step off and back on
    ringEl.classList.remove('show')
    setAct(null)
    if (s.o.held) s.o.held.visible = false
    if (seating.seat && s.id === 'gchair') standUp()
    player.frozen = false
    if (s.id === 'centrifuge') {
      // stepping out of the pod: dizzy
      const p = G.stations.centrifuge
      resetPlayer({ x: p.pad.x, y: Y, z: p.pad.z }, -Math.PI / 2)
      syncYawToPlayer()
      if (s.reps > 2) {
        belly.setDizzy(BELLY.dizzy.invert)
        hud.big('😵‍💫 DIZZY!', 'purple', 1.6)
        sfx('boing', { vol: 0.4 })
        if (belly.stomach > 0.4 && Math.random() < belly.stomach) belly.later(1.2, () => belly.puke())
      }
    }
    if (s.o.screen) s.o.screen.visible = true
    if (!silent && s.reps) hud.toast(`${s.reps} reps · best combo x${s.best ?? s.combo} · 💪 ${Math.floor(body.strength)}`)
  }
  function tap() {
    if (st.wrestle) return mash()
    const s = st.s
    if (!s) return
    const k = s.phase // 0..1 as the ring shrinks, target at 1
    const err = Math.abs(1 - k)
    const R2 = GYM.ring
    if (err <= R2.perfect) rep(2, 'PERFECT!')
    else if (err <= R2.good) rep(1, 'GOOD')
    else miss(k < 1 ? 'TOO EARLY' : 'TOO LATE')
    s.phase = 0
  }
  function rep(mult, word) {
    const s = st.s
    const o = s.o
    s.reps++
    s.combo = mult > 1 ? s.combo + 1 : Math.max(1, s.combo)
    s.best = Math.max(s.best ?? 0, s.combo)
    s.misses = 0
    s.anim = 1
    s.period = Math.max(GYM.ring.minPeriod, GYM.ring.period - s.combo * GYM.ring.speedUp)
    const buffK = body.buff?.cfg.gym ?? 1
    const gain = o.gain * mult * buffK * (1 + s.combo * 0.02)
    body.strength += gain
    store.data.stats.strength = Math.floor(body.strength)
    store.stat('reps')
    if (mult > 1) store.stat('perfects')
    if (s.combo > (store.data.stats.bestCombo || 0)) store.data.stats.bestCombo = s.combo
    body.stamina = Math.max(0, body.stamina - S.rep * (o.legendary ? 1.4 : 1))
    belly.burn(GYM.burn)
    const h = headPoint()
    pop(word, h.x, h.y + 0.9, h.z, mult > 1 ? 'perfect big' : 'green', 0.9)
    pop(`+${gain.toFixed(gain < 10 ? 1 : 0)} 💪`, h.x, h.y + 0.4, h.z, 'gold')
    sfx(mult > 1 ? 'perfect' : 'ding', { vol: mult > 1 ? 0.3 : 0.2, f: 660 * Math.pow(2, Math.min(12, s.combo) / 12) })
    comboEl.textContent = s.combo > 1 ? `x${s.combo}` : ''
    ringEl.classList.remove('hit', 'perfect', 'miss')
    void ringEl.offsetWidth
    ringEl.classList.add(mult > 1 ? 'perfect' : 'hit')
    // sweat drops
    for (let i = 0; i < 4; i++) fx.trail(h.x + rr(-0.25, 0.25), h.y + 0.15, h.z + rr(-0.25, 0.25), { color: '#bfe9ff', size: 0.06, size1: 0.03, alpha: 0.9, life: 0.6, vx: rr(-1, 1), vy: rr(1, 2), vz: rr(-1, 1), grav: 8, fadeIn: 0.01 })
    stationHit(s, mult)
    if (s.combo > 0 && s.combo % 10 === 0 && mult > 1) {
      store.addCoins(GYM.comboCoins * (s.combo / 10), { x: h.x, y: h.y + 0.5, z: h.z })
      hud.big(`🔥 COMBO x${s.combo}!`, 'gold', 1.2)
      fx.confetti(h.x, h.y + 1, h.z, 30)
      sfx('sparkleUp', { vol: 0.4 })
    }
    if (body.stamina < S.tired) {
      body.exhausted = true
      hud.big('😮‍💨 EXHAUSTED!', 'red', 1.4)
      hud.toast('Out of energy! Eat in the Canteen to refill.')
      sfx('pant', { vol: 0.5 })
      stop()
    }
  }
  function miss(word) {
    const s = st.s
    s.combo = 0
    s.misses++
    comboEl.textContent = ''
    const h = headPoint()
    pop(word, h.x, h.y + 0.9, h.z, 'red', 0.8)
    sfx('miss')
    ringEl.classList.remove('hit', 'perfect', 'miss')
    void ringEl.offsetWidth
    ringEl.classList.add('miss')
    s.period = GYM.ring.period
    const o = s.o
    if ((o.id === 'treadmill' || o.id === 'rocketmill') && s.misses >= (o.fling ?? 3)) wipeout()
  }
  function wipeout() {
    stop(true)
    player.stun = 1.4
    player.velocity.z = 11
    player.velocity.y = 6
    sfx('boing', { vol: 0.5 })
    sfx('grunt', { vol: 0.4 })
    shake(0.2, 0.6)
    hud.big('WIPEOUT! 💥', 'red', 1.4)
    const p = player.renderPosition
    for (let i = 0; i < 6; i++) fx.sparkle(p.x, p.y + 1.6, p.z, { count: 1, color: '#ffe14d', size: 0.3, speed: 2, up: 2, grav: 2, life: 1 })
  }
  const hp = new Vector3()
  function headPoint() {
    if (!headPos(hp)) {
      const p = player.renderPosition
      hp.set(p.x, p.y + 1.6, p.z)
    }
    return hp
  }
  // Station-specific feedback on a rep.
  function stationHit(s, mult) {
    const o = s.o
    if (o.id === 'dumbbell') sfx('clank', { vol: 0.3 })
    if (o.id === 'bag') {
      o.swingV = (o.swingV ?? 0) - (mult > 1 ? 5 : 3)
      sfx('punch', { vol: mult > 1 ? 0.6 : 0.4 })
      const bx = o.x
      const bz = o.z - 0.3
      fx.sparkle(bx, Y + 1.9, bz + 0.35, { count: mult > 1 ? 16 : 8, color: '#ffe14d', speed: 4, up: 2, life: 0.5 })
      shake(mult > 1 ? 0.08 : 0.04, 0.15)
      s.punchArm = !s.punchArm
    }
    if (o.id === 'gchair') {
      s.g = Math.min(9.9, s.g + (mult > 1 ? 0.6 : 0.3))
      o.meter.refresh(s.g)
      shake(0.02 + s.g * 0.008, 0.3)
    }
    if (o.id === 'centrifuge') sfx('spinUp', { vol: 0.15 })
    if (o.id === 'rocketmill') {
      sfx('flameBurst', { vol: 0.3 })
      shake(0.05, 0.2)
    }
  }

  // --- Arm wrestling -----------------------------------------------------------------------------------
  function startWrestle() {
    const rv = G.rival
    resetPlayer({ x: rv.table.x - 1.1, y: Y, z: rv.table.z }, Math.PI / 2)
    syncYawToPlayer()
    player.frozen = true
    const lvl = levelOf(body.strength)
    st.wrestle = { k: 0.5, t: 0, bot: GYM.rival.botBase + GYM.rival.botPerLevel * Math.max(0, 4 - lvl) * 0.2, intro: 2 }
    tugEl.classList.add('show')
    setAct({ label: 'MASH IT!', text: '💪 PUSH!', color: 'green', onTap: mash })
    hud.headline('ARM WRESTLE!', 'Mash PUSH to beat Brick!', 'red', 2)
    if (brick) crowd.say(brick, pick(['You? Against ME?', 'Let\'s see those noodles!', 'Bring it, rookie!']), 2)
    sfx('countBeep')
  }
  function mash() {
    const w = st.wrestle
    if (!w || w.intro > 0) return
    w.k = Math.min(1, w.k + GYM.rival.mash * (1 + Math.min(1.5, body.strength / 600)))
    sfx('grunt', { vol: 0.15 })
    shake(0.015, 0.08)
    const h = headPoint()
    if (Math.random() < 0.4) fx.trail(h.x, h.y + 0.15, h.z, { color: '#bfe9ff', size: 0.06, life: 0.5, vx: rr(-1, 1), vy: 1.5, vz: rr(-1, 1), grav: 8, fadeIn: 0.01 })
  }
  function stepWrestle(dt) {
    const w = st.wrestle
    if (!w) return
    if (w.intro > 0) {
      const n = Math.ceil(w.intro)
      w.intro -= dt
      if (Math.ceil(w.intro) !== n && w.intro > 0) sfx('countBeep')
      if (w.intro <= 0) {
        hud.big('GO!', 'green', 0.7)
        sfx('countBeep', { high: true })
      }
      return
    }
    w.t += dt
    w.k = Math.max(0, w.k - dt * w.bot * (0.6 + Math.sin(w.t * 3) * 0.4 + w.t * 0.04))
    tugFill.style.transform = `scaleX(${w.k})`
    if (w.k >= 1 || w.k <= 0 || w.t > 15) {
      const won = w.k >= 1
      st.wrestle = null
      st.near = 'rival'
      tugEl.classList.remove('show')
      setAct(null)
      player.frozen = false
      const p = player.renderPosition
      if (won) {
        store.stat('wrestleWins')
        store.addCoins(GYM.rival.prize, { x: p.x, y: p.y + 1.6, z: p.z })
        hud.headline('YOU BEAT BRICK! 💪', `+${GYM.rival.prize} coins`, 'gold', 3)
        sfx('fanfare')
        fx.confetti(p.x, p.y + 2, p.z, 50)
        if (brick) {
          brick.ko = 1
          brick.koT = 2
          crowd.say(brick, pick(['Impossible!', 'Rematch. NOW.', 'My arm...!']), 2.5)
        }
      } else {
        hud.headline('BRICK WINS', 'Train harder and come back!', 'red', 2.5)
        sfx('wahwah', { vol: 0.45 })
        player.stun = 0.8
        player.velocity.x = -5
        if (brick) crowd.say(brick, pick(['Too easy!', 'Eat more protein!', 'HA! Next!']), 2.5)
      }
    }
  }

  // --- Poses ----------------------------------------------------------------------------------------
  const POSE = {
    ArmL1: { x: 0, z: 0 },
    ArmR1: { x: 0, z: 0 },
    ArmL2: { x: 0 },
    ArmR2: { x: 0 },
    Spine1: { x: 0 },
  }
  const SEAT_POSE = {}
  for (const k in SIT) SEAT_POSE[k] = { ...SIT[k] }
  function pose() {
    const s = st.s
    if (st.wrestle) {
      POSE.ArmR1.x = deg(-80)
      POSE.ArmR1.z = deg(-10)
      POSE.ArmR2.x = deg(-80 + Math.sin(st.t * 30) * 6)
      POSE.ArmL1.x = deg(-20)
      POSE.ArmL1.z = 0
      POSE.ArmL2.x = 0
      POSE.Spine1.x = deg(15)
      return POSE
    }
    if (!s) return null
    const a = s.anim
    if (s.id === 'gchair') {
      SEAT_POSE.Spine1 = { x: deg(-18 - s.g * 2) }
      SEAT_POSE.ArmL1 = { x: deg(-20), z: deg(40 * Math.min(1, s.g / 6)) }
      SEAT_POSE.ArmR1 = { x: deg(-20), z: deg(-40 * Math.min(1, s.g / 6)) }
      return SEAT_POSE
    }
    if (s.id === 'dumbbell') {
      const curl = Math.sin(a * Math.PI)
      POSE.ArmR1.x = deg(-10)
      POSE.ArmR1.z = deg(-8)
      POSE.ArmL1.x = deg(-10)
      POSE.ArmL1.z = deg(8)
      POSE.ArmR2.x = deg(-20 - 120 * curl)
      POSE.ArmL2.x = deg(-20 - 120 * curl)
      POSE.Spine1.x = deg(-4 * curl)
      return POSE
    }
    if (s.id === 'bag') {
      const k = Math.sin(a * Math.PI)
      const r = s.punchArm ? 1 : 0
      POSE.ArmR1.x = deg(-40 - 50 * k * r)
      POSE.ArmR2.x = deg(-70 + 60 * k * r)
      POSE.ArmL1.x = deg(-40 - 50 * k * (1 - r))
      POSE.ArmL2.x = deg(-70 + 60 * k * (1 - r))
      POSE.ArmR1.z = deg(-10)
      POSE.ArmL1.z = deg(10)
      POSE.Spine1.x = deg(8)
      return POSE
    }
    if (s.id === 'centrifuge') {
      POSE.ArmR1.x = POSE.ArmL1.x = deg(-160)
      POSE.ArmR1.z = deg(-20)
      POSE.ArmL1.z = deg(20)
      POSE.ArmR2.x = POSE.ArmL2.x = 0
      POSE.Spine1.x = 0
      return POSE
    }
    return null // treadmills: the run cycle (anim())
  }
  // Treadmills drive the run cycle at the belt's speed.
  function anim() {
    const s = st.s
    if (!s || (s.id !== 'treadmill' && s.id !== 'rocketmill')) return null
    return { speed: 4 + Math.min(10, s.combo * 0.6) + (s.id === 'rocketmill' ? 4 : 0) }
  }
  // The centrifuge pod carries you (main draws the avatar here).
  const podV = new Vector3()
  function bodyPose() {
    const s = st.s
    if (!s || s.id !== 'centrifuge') return null
    s.o.pod.getWorldPosition(podV)
    return { x: podV.x, y: podV.y - 0.6, z: podV.z, ry: -s.o.arm.rotation.y - Math.PI / 2, rx: 0 }
  }

  // --- Per frame ----------------------------------------------------------------------------------------
  function update(dt) {
    st.t += dt
    const p = player.position
    const inside = rooms.inGym(p.x, p.z)
    if (inside && !st.inside && !st.told) {
      st.told = true
      hud.headline('🏋️ TRAINING ROOM', 'Step on a glowing pad to train!', 'cyan', 3)
    }
    st.inside = inside
    // stamina
    const s = st.s
    if (!s) body.stamina = Math.min(1, body.stamina + S.regen * dt * (body.exhausted ? 0.6 : 1))
    if (body.exhausted && body.stamina > 0.5) {
      body.exhausted = false
      hud.toast('Energy back! Ready to train.')
    }
    if (body.exhausted && (st.breathT -= dt) <= 0) {
      st.breathT = 2.2
      sfx('pant', { vol: 0.25 })
    }
    document.body.classList.toggle('rm-tired', body.exhausted)
    // pads
    let near = ''
    if (inside && !s && !st.wrestle && !seating.seat && player.stun <= 0) {
      for (const o of Object.values(G.stations)) if (Math.hypot(p.x - o.pad.x, p.z - o.pad.z) < 1.0) near = o.id
      if (Math.hypot(p.x - G.rival.pad.x, p.z - G.rival.pad.z) < 1.0) near = 'rival'
      if (Math.hypot(p.x - G.scanner.pad.x, p.z - G.scanner.pad.z) < 1.2) near = 'scanner'
    }
    if (near !== st.near) {
      st.near = near
      if (near === 'rival') confirm(`Arm Wrestle ${GYM.rival.name}`, GYM.rival.fee, startWrestle, `Beat Brick for ${GYM.rival.prize} coins! Stronger = better odds.`)
      else if (near === 'scanner') scan()
      else if (near) {
        const cfg = GYM.stations.find((x) => x.id === near)
        if (owned(near)) start(near)
        else {
          confirm(`${cfg.icon} ${cfg.name}`, cfg.price, () => {
            R.gear.push(near)
            store.touch()
            rooms.setOwned(near, true)
            sfx('fanfare')
            hud.big(`${cfg.icon} UNLOCKED!`, 'gold', 1.4)
            const o = G.stations[near]
            fx.sparkle(o.x, Y + 1.5, o.z, { count: 50, color: '#ffd84a', speed: 6, up: 4 })
            belly.later(0.6, () => start(near))
          }, `Train ${cfg.gain}x faster than dumbbells. Yours to keep!`)
        }
      }
    }
    // session: the ring, moving to stop, station motion
    if (s) {
      s.t += dt
      s.phase += dt / s.period
      s.anim = Math.max(0, s.anim - dt * 2.6)
      if (s.phase > 1 + GYM.ring.good + 0.05) {
        miss('MISSED')
        if (st.s) st.s.phase = 0
      }
      if (st.s) {
        const k = Math.min(1.3, st.s.phase)
        shrink.style.transform = `translate(-50%,-50%) scale(${2.4 - 1.4 * k})`
        shrink.style.opacity = k > 1 ? 1.3 - k : 1
      }
      const moving = Math.hypot(inputState.move.x, inputState.move.z) > 0.5 || inputState.jump
      if (moving && s.id !== 'gchair' && s.t > 0.5) stop()
    }
    stepStations(dt)
    stepWrestle(dt)
    // the scanner beam + the trophy wall
    if (G.scannerBeam) G.scannerBeam.material.opacity = 0.12 + Math.sin(st.t * 3) * 0.06 + (st.scanT > 0 ? 0.3 : 0)
    st.scanT = Math.max(0, st.scanT - dt)
    if ((st.trophyT -= dt) <= 0) {
      st.trophyT = 3
      const S2 = store.data.stats
      G.trophies.refresh([
        ['💪 Strength', Math.floor(body.strength)],
        ['🏋️ Reps', S2.reps || 0],
        ['🔥 Best combo', `x${S2.bestCombo || 0}`],
        ['🍔 Dishes eaten', S2.dishes || 0],
        ['🤮 Pukes', S2.pukes || 0],
        ['🏆 Contest wins', S2.contestWins || 0],
        ['🦾 Beat Brick', S2.wrestleWins || 0],
      ])
    }
  }
  function stepStations(dt) {
    const s = st.s
    const sp = anim()?.speed ?? 0
    for (const id of ['treadmill', 'rocketmill']) {
      const o = G.stations[id]
      if (!o) continue
      const on = s?.id === id
      o.beltV = (o.beltV ?? 0) + ((on ? sp : 0) - (o.beltV ?? 0)) * Math.min(1, dt * 3)
      o.belt.material.map.offset.y -= o.beltV * dt * 0.4
      if (on && id === 'rocketmill') {
        // engine flames, harder with the combo
        const pw = 0.5 + Math.min(1, s.combo / 10)
        for (const n of o.nozzles) {
          const x = o.x + n.lx
          const z = o.z + n.lz
          for (let i = 0; i < 2; i++) fx.trail(x, Y + n.ly, z, { glow: true, color: pick(['#ff4a1a', '#ff9d2e', '#ffd84a', '#ffffff']), size: 0.2 * pw, size1: 0.6 * pw, alpha: 0.9, life: 0.35, vx: rr(-0.3, 0.3), vy: rr(-0.2, 0.4), vz: 6 * pw + rr(0, 2), drag: 1.5, grav: -1 })
        }
        if (Math.random() < dt * 6) fx.puff(o.x, Y + 0.4, o.z + 3.4, { count: 2, size: 0.4, grow: 3, alpha: 0.3, speed: 1, up: 0.4, life: 1.4, color: '#9aa0b4' })
      }
      if (on && Math.random() < dt * 3) {
        const pp = player.renderPosition
        fx.puff(pp.x, Y + 0.3, pp.z + 0.6, { count: 1, size: 0.15, grow: 2, alpha: 0.25, up: 0.2, life: 0.5 })
      }
    }
    // the bag swings back on a spring
    const bag = G.stations.bag
    if (bag) {
      bag.swing = bag.swing ?? 0
      bag.swingV = (bag.swingV ?? 0) + (-bag.swing * 28 - (bag.swingV ?? 0) * 2.2) * dt
      bag.swing += bag.swingV * dt
      bag.pivot.rotation.x = bag.swing * 0.35
    }
    // the centrifuge arm (idles slowly; your session spins it up)
    const cf = G.stations.centrifuge
    if (cf) {
      const target = s?.id === 'centrifuge' ? 2.5 + Math.min(6, s.combo * 0.5) : 0.25
      cf.spinV = (cf.spinV ?? 0) + (target - (cf.spinV ?? 0)) * Math.min(1, dt * 1.2)
      cf.arm.rotation.y += cf.spinV * dt
      if (s?.id === 'centrifuge' && Math.random() < dt * cf.spinV * 2) {
        cf.pod.getWorldPosition(podV)
        fx.trail(podV.x, podV.y, podV.z, { glow: true, color: '#29e6ff', size: 0.25, size1: 0.05, alpha: 0.6, life: 0.5, vx: 0, vy: 0, vz: 0, grav: 0 })
      }
    }
    // the dumbbell in your hands
    const db = G.stations.dumbbell
    if (db?.held?.visible && s?.id === 'dumbbell') {
      const curl = Math.sin(s.anim * Math.PI)
      const pp = player.renderPosition
      const f = player.facing
      db.held.position.set(pp.x + Math.sin(f) * (0.35 + curl * 0.15) + Math.cos(f) * 0.45, pp.y + 0.95 + curl * 0.55, pp.z + Math.cos(f) * (0.35 + curl * 0.15) - Math.sin(f) * 0.45)
      db.held.rotation.y = f
    }
    // G-chair: shake keeps going while the G is high, drifting back down
    if (s?.id === 'gchair') {
      s.g = Math.max(1, s.g - dt * 0.25)
      if (Math.random() < dt * 4) G.stations.gchair.meter.refresh(s.g)
      if (s.g > 3 && Math.random() < dt * 6) shake(0.01 + s.g * 0.004, 0.2)
    }
  }
  function scan() {
    const lvl = levelOf(body.strength)
    const next = GYM.levels[lvl + 1]
    st.scanT = 1.2
    sfx('scanHum', { vol: 0.3 })
    belly.later(0.6, () => sfx('scanOk', { vol: 0.35 }))
    G.scanner.screen.refresh({
      title: GYM.titles[lvl],
      strength: Math.floor(body.strength),
      shape: belly.shapeName(),
      stomach: Math.round(belly.stomach * 100),
      stamina: Math.round(body.stamina * 100),
      next: next ? `${Math.ceil(next - body.strength)} strength to ${GYM.titles[lvl + 1]}` : 'MAXED OUT!',
    })
    hud.headline(GYM.titles[lvl].toUpperCase(), `💪 ${Math.floor(body.strength)} · ${belly.shapeName()}`, 'cyan', 2.2)
    const p = player.renderPosition
    for (let i = 0; i < 12; i++) fx.sparkle(p.x, p.y + i * 0.18, p.z, { count: 1, color: '#29e6ff', speed: 1.2, up: 0.2, grav: 0, life: 0.6 })
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.code !== 'KeyE' || e.target?.tagName === 'INPUT') return
    if (st.s || st.wrestle) tap()
  })
  scan()

  return {
    update,
    pose,
    anim,
    bodyPose,
    get busy() {
      return !!(st.s || st.wrestle)
    },
    get inside() {
      return st.inside
    },
    stop,
  }
}
