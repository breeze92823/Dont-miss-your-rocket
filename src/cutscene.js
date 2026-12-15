// Opening cutscene (~16 s, skippable), five shots:
//  1. A crane shot sweeping over the desert spaceport toward the big rocket on its pad, while a small
//     rocket streaks up into the sky; the title card shows; the camera tilts down to the road.
//  2. The hover taxi glides in along the drop-off lane, air-brakes (nose dip, brake lights, a falling
//     whine), hovers and settles onto the curb lane in a ring of sand dust and cyan sparkles.
//  3. The rear door swings open, the passenger climbs out with their suitcase and hops up the curb.
//  4. They look up at the SKYPORT SPACEPORT sign as it flickers on (buzz + chime + sparkles) while
//     the taxi lifts off and zooms away into the sky.
//  5. "Your rocket won't wait!" - a dash for the doors. Then main blends into the chase cam.
import { Vector3 } from 'three'
import { AIRPORT, CAMERA, SPAWN, SPAWN_FACING } from './config.js'
import { audioParts, registerSfx, sfx } from './audio.js'
import { HOVER_CRUISE, HOVER_LANDED } from './airport/vehicles.js'

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const ease = (t) => t * t * (3 - 2 * t)
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const lerp = (a, b, t) => a + (b - a) * t
const deg = (d) => (d * Math.PI) / 180

// --- Timeline (s) ----------------------------------------------------------------------------
// Hover taxi: glides at V0 m/s from far up the lane, brakes from T_BRAKE to a stop on the stop mark
// at T_STOP, settles onto the road by T_LAND, lifts off and leaves at T_LEAVE.
const STOP = AIRPORT.taxiStop
const V0 = 16
const T_IN = 3.6 // (x reference: the taxi is V0 * (T_BRAKE - T_IN) m up the lane when it starts braking)
const T_BRAKE = 5.8
const T_STOP = 7.8
const T_LAND = 8.25
const T_DOOR = 8.85
const T_OUT = 9.2 // passenger appears in the doorway
const T_DOWN = 10.2 // stepped down onto the road
const T_CURB = 10.7 // landed on the curb
const T_LOOK = 11.6 // looks up at the sign
const T_SIGN = 12.0 // sign flickers on
const T_LEAVE = 12.6
const T_LATE = 13.7 // "Your rocket won't wait!"
const T_RUN = 14.0
const END = 16.0
const X0 = STOP.x + V0 * (T_BRAKE - T_IN) + (V0 * (T_STOP - T_BRAKE)) / 2
const LIFT = 1.5 // ride height before pulling away
// Where the opening shot looks (the big rocket on its pad north of the terminal) and where the
// little sky rocket lifts off (beyond the pad, a bit left of it from the crane).
const ROCKET_LOOK = new Vector3(148, 40, -160)
const SKY_LAUNCH = { x: 186, z: -358, head: 3.5, dir: 1, kind: 0, a: 5 }
const SIGN_POINT = new Vector3(0, AIRPORT.walkY + 8.6, AIRPORT.facadeZ + 0.7) // the big sign's centre
const SIGN_LOOK = new Vector3(0.8, AIRPORT.walkY + 8.4, AIRPORT.facadeZ + 0.7) // framed on its lettering

function taxiX(t) {
  if (t < T_BRAKE) return X0 - V0 * (t - T_IN)
  if (t < T_STOP) {
    const u = t - T_BRAKE
    const dec = V0 / (T_STOP - T_BRAKE)
    return X0 - V0 * (T_BRAKE - T_IN) - (V0 * u - 0.5 * dec * u * u)
  }
  return STOP.x
}
function taxiSpeed(t) {
  if (t < T_BRAKE) return V0
  if (t < T_STOP) return V0 * (1 - (t - T_BRAKE) / (T_STOP - T_BRAKE))
  return 0
}

// Overlay poses for the avatar (character space: +X swings a limb backward, -X on the neck looks up).
const WATCH = { ArmL1: { x: deg(-95), z: deg(25) }, ArmL2: { x: deg(-70) }, Neck1: { x: deg(18), y: deg(-15) } }
const CLIMB = { Spine1: { x: deg(28) }, Neck1: { x: deg(-12) }, ArmR1: { x: deg(-40) }, LegL1: { x: deg(-50) }, LegL2: { x: deg(60) } }
const LOOKUP = { Spine1: { x: deg(-10) }, Neck1: { x: deg(-32) }, ArmR1: { x: deg(-125) }, ArmR2: { x: deg(-15) } }

// --- Synth one-shots for the hover taxi + the sign --------------------------------------------------
registerSfx('csHoverBrake', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.4, o.pan)
  tone(d, t, 1.4, { type: 'sawtooth', f: 420, f2: 120, peak: 0.07, a: 0.05 })
  tone(d, t, 1.2, { f: 880, f2: 260, peak: 0.08, a: 0.04 })
  noise('pink', d, t, 1.3, { f: 1800, f2: 500, q: 0.8, peak: 0.35, a: 0.08 })
})
registerSfx('csHoverLand', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.5, o.pan)
  tone(d, t, 0.45, { f: 95, f2: 42, peak: 0.8, a: 0.004 })
  noise('brown', d, t, 0.6, { type: 'lowpass', f: 700, f2: 150, peak: 0.7, a: 0.004 })
  noise('white', d, t + 0.02, 1.1, { type: 'highpass', f: 3500, peak: 0.18, a: 0.03 }) // air hiss
  tone(d, t + 0.1, 0.5, { f: 520, f2: 180, peak: 0.05, a: 0.02 })
})
registerSfx('csHoverLift', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.45, o.pan)
  tone(d, t, 1.6, { type: 'sawtooth', f: 110, f2: 520, peak: 0.07, a: 0.3 })
  tone(d, t, 1.6, { f: 330, f2: 1500, peak: 0.08, a: 0.35 })
  noise('pink', d, t, 1.7, { f: 300, f2: 3000, q: 0.9, peak: 0.6, a: 0.9 })
})
registerSfx('csSignOn', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.4)
  for (let i = 0; i < 5; i++) {
    const at = t + i * 0.09 + Math.random() * 0.04
    noise('white', d, at, 0.05, { f: 3000, q: 2, peak: 0.25, a: 0.002 })
    tone(d, at, 0.07, { type: 'square', f: 120, peak: 0.05, a: 0.002 })
  }
  tone(d, t + 0.45, 0.9, { type: 'sawtooth', f: 60, peak: 0.03, a: 0.05, curve: 'hold' }) // mains hum
  ;[784, 988, 1175, 1568].forEach((f, i) => tone(d, t + 0.6 + i * 0.08, 1.1, { f, peak: 0.12, a: 0.004 }))
})

// The hover hum: two detuned oscillators + a breath of noise through a resonant lowpass, wobbling.
// Built lazily (the audio context may only exist after the first gesture).
function hoverHum() {
  let n = null
  let dead = false
  function make() {
    const p = audioParts()
    if (!p) return null
    const { ctx, loops } = p
    const g = ctx.createGain()
    g.gain.value = 0
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 600
    lp.Q.value = 5
    const o1 = ctx.createOscillator()
    const o2 = ctx.createOscillator()
    o1.type = 'sawtooth'
    o2.type = 'sine'
    const og = ctx.createGain()
    og.gain.value = 0.12
    const lfo = ctx.createOscillator()
    const lg = ctx.createGain()
    lfo.frequency.value = 5.5
    lg.gain.value = 0.035
    lfo.connect(lg).connect(og.gain)
    o1.connect(og)
    o2.connect(og)
    og.connect(lp)
    const nz = ctx.createBufferSource()
    nz.buffer = p.noise.pink
    nz.loop = true
    const ng = ctx.createGain()
    ng.gain.value = 0.1
    nz.connect(ng).connect(lp)
    lp.connect(g)
    if (pan) g.connect(pan).connect(loops)
    else g.connect(loops)
    for (const s of [o1, o2, lfo, nz]) s.start()
    return { ctx, g, pan, lp, o1, o2, srcs: [o1, o2, lfo, nz] }
  }
  return {
    set(thrust, vol, p = 0) {
      if (dead) return
      if (!n) n = make()
      if (!n || !Number.isFinite(thrust) || !Number.isFinite(vol)) return
      const t = n.ctx.currentTime
      const f = 80 + thrust * 90
      n.o1.frequency.setTargetAtTime(f, t, 0.1)
      n.o2.frequency.setTargetAtTime(f * 2.006, t, 0.1)
      n.lp.frequency.setTargetAtTime(380 + thrust * 1500, t, 0.1)
      n.g.gain.setTargetAtTime(vol, t, 0.1)
      if (n.pan && Number.isFinite(p)) n.pan.pan.setTargetAtTime(clamp(p, -1, 1), t, 0.1)
    },
    stop() {
      dead = true
      if (!n) return
      const m = n
      m.g.gain.setTargetAtTime(0, m.ctx.currentTime, 0.2)
      setTimeout(() => m.srcs.forEach((s) => s.stop()), 1200)
    },
  }
}

export function createCutscene({ camera, exterior, hud, fx, suitcase }) {
  const taxi = exterior.taxi
  const door = taxi.door
  const hum = hoverHum()
  const actor = { x: 0, y: 0, z: 0, facing: Math.PI, speed: 0, grounded: true, vy: 0, visible: false, overlay: null, overlayWeight: 0, indoor: false }
  const cam = { pos: new Vector3(), look: new Vector3(), fov: 50 }
  const tmp = new Vector3()
  const tmp2 = new Vector3()
  let t = 0
  let shake = 0
  let pitch = 0
  let pitchV = 0
  let roll = 0
  let h = HOVER_CRUISE
  let hv = 0
  let doorAngle = 0
  let doorTarget = 0
  let doorV = 0
  let leaveX = STOP.x
  let leaveZ = STOP.z
  let leaveV = 0
  let shot = -1
  let done = false
  const events = []
  const at = (time, fn) => events.push({ time, fn })
  const Y = AIRPORT.walkY

  // --- Timeline events ---------------------------------------------------------------------
  at(0.0, () => {
    hud.cine.bars(true)
    hud.cine.skip(true)
    exterior.signPower?.(false)
    exterior.launchRocket?.(SKY_LAUNCH)
  })
  at(0.6, () => hud.cine.title(true))
  at(3.6, () => hud.cine.title(false))
  at(T_BRAKE + 0.05, () => sfx('csHoverBrake', { vol: 0.5 }))
  at(T_LAND, () => {
    // Touchdown: a ring of sand dust kicked out from under the pads, cyan sparkles, a soft thump.
    const r = taxi.root
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2
      fx.puff(r.position.x + Math.cos(a) * 2.6, 0.15, r.position.z + Math.sin(a) * 1.5, { count: 3, color: '#ead2a2', size: 0.55, grow: 3.4, speed: 1.8, up: 0.35, alpha: 0.45, life: 1.4, drag: 2 })
    }
    fx.sparkle(r.position.x, 0.25, r.position.z, { count: 22, color: '#7ef6ff', size: 0.32, speed: 3.2, up: 1.6, grav: 4, life: 0.9, spread: 1.2 })
    sfx('csHoverLand', { vol: 0.55 })
    shake = 0.08
    pitchV -= 0.35
  })
  at(T_DOOR, () => {
    doorTarget = 1.15
    sfx('pneumatic', { vol: 0.35 })
    sfx('doorOpen', { vol: 0.5 })
  })
  at(T_OUT, () => (actor.visible = true))
  at(T_OUT + 0.45, () => {
    suitcase.show(true)
    suitcase.reset()
  })
  at(T_CURB, () => {
    sfx('land', { vol: 0.45 })
    fx.puff(actor.x, Y + 0.05, actor.z, { count: 6, size: 0.3, alpha: 0.35, life: 0.7, color: '#e9dcc4' })
  })
  at(T_CURB + 0.35, () => (doorTarget = 0))
  at(T_CURB + 0.6, () => {
    sfx('pneumatic', { vol: 0.3 })
    sfx('doorSlam', { vol: 0.45 })
    pitchV += 0.18
  })
  at(T_SIGN, () => {
    exterior.signPower?.(true)
    sfx('csSignOn', { vol: 0.45 })
  })
  at(T_SIGN + 0.75, () => {
    for (let k = 0; k < 7; k++) {
      const x = -9 + k * 3
      fx.sparkle(x, SIGN_POINT.y + (k % 2 ? 1.4 : -1.4), SIGN_POINT.z + 0.3, { count: 7, color: k % 2 ? '#c9b8ff' : '#7ef6ff', size: 0.45, speed: 2.4, up: 1, grav: 1.5, life: 1.1 })
    }
    sfx('chime')
  })
  at(T_LEAVE, () => sfx('csHoverLift', { vol: 0.5 }))
  at(T_LEAVE + 0.9, () => sfx('whoosh', { vol: 0.35, dur: 0.7 }))
  at(T_LATE, () => {
    hud.cine.subtitle("Your rocket won't wait!")
    sfx('sting')
  })
  for (let k = 0; k < 6; k++) at(T_LATE + 0.1 + k * 0.33, () => sfx('tick', { vol: 0.25 }))

  // --- Shots ---------------------------------------------------------------------------------
  // Each sets camera position / look-at / fov for local time u (0..1) within the shot.
  const shots = [
    {
      // Establishing crane: high over the desert, looking north at the big rocket on its pad while the
      // little rocket climbs; sinking and tilting down toward the hover taxi on the lane.
      from: 0,
      to: 4.4,
      handheld: 0.006,
      cam(u) {
        const e = easeInOut(u)
        cam.pos.set(lerp(-46, -8, e), lerp(48, 20, e), lerp(70, 46, e))
        const k = ease(clamp((u - 0.5) / 0.5, 0, 1))
        tmp2.set(taxiX(t), 1, STOP.z)
        cam.look.copy(ROCKET_LOOK).lerp(tmp2, k * 0.85)
        cam.fov = lerp(50, 44, e)
      },
    },
    {
      // Glide-in: low on the road side, tracking the hover taxi as it brakes and settles.
      from: 4.4,
      to: 8.7,
      handheld: 0.02,
      cam(u) {
        const tx = taxi.root.position.x
        const e = ease(u)
        cam.pos.set(tx + lerp(10, 6.2, e), lerp(2.3, 1.5, e), lerp(7.8, 6.6, e))
        cam.look.set(tx - lerp(3, 1.2, e), h + 0.7, STOP.z - 0.4)
        cam.fov = 50
      },
    },
    {
      // Door: from the sidewalk, the door swings open and the passenger climbs out.
      from: 8.7,
      to: T_LOOK,
      handheld: 0.025,
      cam(u) {
        cam.pos.set(lerp(4.4, 4.7, u), lerp(1.35, 1.6, u), lerp(-5.6, -5.2, u))
        cam.look.set(lerp(6.0, actor.x, 0.5 * u), lerp(1.0, 1.2, u), lerp(1.0, actor.z, 0.5 * u))
        cam.fov = 46
      },
    },
    {
      // Look up: low behind the passenger (in the bollard gap, curb-side of the taxi), craning up
      // and tilting from them to the sign as it flickers on.
      from: T_LOOK,
      to: T_LATE,
      handheld: 0.012,
      cam(u) {
        const e = easeInOut(u)
        cam.pos.set(lerp(6.3, 6.7, e), lerp(1.0, 3.0, e), lerp(0.45, 0.75, e))
        tmp2.set(actor.x, actor.y + 1.6, actor.z)
        cam.look.copy(tmp2).lerp(SIGN_LOOK, ease(clamp(u * 1.6, 0, 1)))
        cam.fov = lerp(52, 60, e)
      },
    },
    {
      // "Your rocket won't wait!": low by the entrance, facing the passenger, then following the dash.
      from: T_LATE,
      to: END,
      handheld: 0.025,
      cam(u) {
        cam.pos.set(lerp(-1.6, -1.2, u), lerp(1.0, 1.5, u), lerp(-9.6, -10.3, u))
        cam.look.set(actor.x, actor.y + 1.3, actor.z)
        cam.fov = lerp(42, 50, ease(u))
      },
    },
  ]

  // --- Actor (the player's avatar) path -----------------------------------------------------------
  const exitX = STOP.x + 0.75 // rear door, world x
  function updateActor(dt) {
    let nx = actor.x
    let ny = actor.y
    let nz = actor.z
    actor.overlay = null
    actor.overlayWeight = 0
    actor.grounded = true
    if (t < T_OUT) {
      nx = exitX
      ny = 0.45
      nz = STOP.z
      actor.facing = Math.PI
    } else if (t < T_DOWN) {
      // Slide across the seat and step down onto the road.
      const u = ease(clamp((t - T_OUT) / (T_DOWN - T_OUT), 0, 1))
      nx = exitX
      nz = lerp(STOP.z + 0.1, STOP.z - 1.45, u)
      ny = lerp(0.45, 0, clamp((u - 0.55) / 0.45, 0, 1))
      actor.facing = Math.PI
      actor.overlay = CLIMB
      actor.overlayWeight = 1 - u
    } else if (t < T_CURB) {
      // Hop up the curb.
      const u = clamp((t - T_DOWN) / (T_CURB - T_DOWN), 0, 1)
      nx = lerp(exitX, exitX - 0.1, u)
      nz = lerp(STOP.z - 1.45, -1.3, u)
      ny = lerp(0, Y, u) + Math.sin(u * Math.PI) * 0.45
      actor.grounded = false
      actor.vy = Math.cos(u * Math.PI) * 4
      if (u > 0.02 && actor._hop !== true) {
        actor._hop = true
        sfx('hop', { vol: 0.3 })
      }
    } else if (t < T_RUN) {
      nx = exitX - 0.1
      nz = -1.3
      ny = Y
      if (t < T_LATE) {
        // Turn toward the sign and gaze up at it (pointing at it as it lights).
        const want = Math.atan2(SIGN_POINT.x - nx, SIGN_POINT.z - nz)
        actor.facing += Math.atan2(Math.sin(want - actor.facing), Math.cos(want - actor.facing)) * Math.min(1, dt * 5)
        actor.overlay = LOOKUP
        actor.overlayWeight = clamp((t - T_LOOK) / 0.5, 0, 1) * clamp((T_LATE - t) / 0.3, 0, 1) * (t < T_SIGN + 0.4 ? 0.8 : 1)
      } else {
        // Quick look at the watch - late!
        const want = Math.atan2(SPAWN.x - nx, SPAWN.z - nz)
        actor.facing += Math.atan2(Math.sin(want - actor.facing), Math.cos(want - actor.facing)) * Math.min(1, dt * 6)
        actor.overlay = WATCH
        actor.overlayWeight = clamp((t - T_LATE) / 0.15, 0, 1) * clamp((T_RUN - t) / 0.1, 0, 1)
      }
    } else {
      // Dash for the doors.
      const u = clamp((t - T_RUN) / (END - 0.25 - T_RUN), 0, 1)
      const k = u < 0.85 ? u : 0.85 + (u - 0.85) * 0.6
      nx = lerp(exitX - 0.1, SPAWN.x, Math.min(1, k / 0.94))
      nz = lerp(-1.3, SPAWN.z, Math.min(1, k / 0.94))
      ny = Y
      actor.facing = lerp(actor.facing, SPAWN_FACING, Math.min(1, dt * (u > 0.8 ? 8 : 2)))
    }
    actor.speed = dt > 0 ? Math.hypot(nx - actor.x, nz - actor.z) / dt : 0
    if (!actor.grounded) actor.speed = Math.min(actor.speed, 2)
    actor.x = nx
    actor.y = ny
    actor.z = nz
  }

  // --- Hover taxi -------------------------------------------------------------------------------------
  function updateTaxi(dt) {
    const r = taxi.root
    let speed
    let thrust
    if (t < T_LEAVE + 0.5) {
      const x = taxiX(t)
      speed = taxiSpeed(t)
      r.position.set(x, 0, STOP.z)
      r.rotation.y = -Math.PI / 2
      // Ride height on a spring: cruise (with a gentle bob), settle onto the road, rise to pull away.
      const want = t < T_STOP ? HOVER_CRUISE + Math.sin(t * 2.6) * 0.06 : t < T_LEAVE ? HOVER_LANDED : LIFT
      hv += ((want - h) * 34 - hv * 8) * dt
      h += hv * dt
      if (t < T_LEAVE && h < HOVER_LANDED) {
        h = HOVER_LANDED
        hv = Math.max(0, hv)
      }
      // Air-brake: the nose dips while decelerating, then springs back.
      const braking = t > T_BRAKE && t < T_STOP ? 1 : 0
      pitchV += ((braking * 0.07 - pitch) * 90 - pitchV * 8) * dt
      pitch += pitchV * dt
      roll += (Math.sin(t * 1.7) * 0.02 * (t < T_STOP ? 1 : 0.2) - roll) * Math.min(1, dt * 4)
      taxi.setBrake(t > T_BRAKE && t < T_LEAVE + 0.4 ? 1 : 0)
      thrust = t < T_STOP ? 0.9 : t < T_LEAVE ? 0.25 + Math.max(0, T_LAND + 0.4 - t) : 1.2
    } else {
      // Pull out into the middle lane, accelerate and climb away into the sky.
      leaveV = Math.min(28, leaveV + dt * 9)
      leaveX -= leaveV * dt
      const gone = STOP.x - leaveX
      const nz = STOP.z + 4 * ease(clamp(gone / 18, 0, 1))
      const dz = nz - leaveZ
      leaveZ = nz
      h += (LIFT + Math.pow(Math.max(0, gone - 4), 1.35) * 0.12 - h) * Math.min(1, dt * 6)
      r.position.set(leaveX, 0, leaveZ)
      r.rotation.y = Math.atan2(-leaveV * dt, dz) || -Math.PI / 2
      speed = leaveV
      pitchV += ((-0.09 * Math.min(1, leaveV / 8) - pitch) * 60 - pitchV * 6) * dt
      pitch += pitchV * dt
      roll += ((dz > 0.001 ? -0.12 : 0) - roll) * Math.min(1, dt * 5)
      taxi.setBrake(0)
      thrust = 1.3
    }
    taxi.body.position.y = h
    taxi.body.rotation.x = pitch
    taxi.body.rotation.z = roll
    taxi.setHover?.(thrust, h)
    // Sand kicked up under the pads while gliding low, cyan wisps behind.
    if (speed > 1 && h < 3 && Math.random() < dt * 14) {
      fx.trail(r.position.x + (Math.random() - 0.5) * 2, 0.12, r.position.z + (Math.random() - 0.5) * 1.6, { size: 0.45, size1: 2.2, life: 1.0, alpha: 0.28, color: '#e8cf9e', vy: 0.35, drag: 2 })
    }
    if (speed > 1 && Math.random() < dt * 20) {
      tmp.set((Math.random() - 0.5) * 1.2, h + 0.1, -2.1)
      r.localToWorld(tmp)
      fx.trail(tmp.x, tmp.y, tmp.z, { glow: true, size: 0.25, size1: 0.05, life: 0.5, alpha: 0.8, color: '#7ef6ff', vy: 0, drag: 3, grav: 0 })
    }
    // Hover hum: pitch follows thrust + speed; louder near the camera, panned to screen side.
    const d = camera.position.distanceTo(r.position)
    tmp.copy(r.position).project(camera)
    hum.set(clamp(thrust * 0.6 + speed / 40, 0, 1.4), clamp(9 / (d + 6), 0, 0.9) * 0.55, clamp(tmp.x, -1, 1) * 0.7)
    // The door: spring toward its target angle (overshoots a little on opening).
    if (door) {
      doorV += ((doorTarget - doorAngle) * 120 - doorV * 12) * dt
      doorAngle += doorV * dt
      if (doorTarget === 0 && doorAngle < 0) {
        doorAngle = 0
        doorV = 0
      }
      door.rotation.y = doorAngle
    }
  }

  function placeCamera(dt) {
    const s = shots.findIndex((s) => t >= s.from && t < s.to)
    const i = s < 0 ? shots.length - 1 : s
    if (i !== shot) {
      shot = i
      if (i > 0) sfx('whoosh', { vol: 0.12, dur: 0.3 })
    }
    const S = shots[i]
    S.cam(clamp((t - S.from) / (S.to - S.from), 0, 1))
    // Handheld feel + impact shake.
    shake = Math.max(0, shake - dt * 0.4)
    const n = S.handheld + shake
    camera.position.set(cam.pos.x + Math.sin(t * 1.3) * n, cam.pos.y + Math.sin(t * 1.9 + 1) * n * 0.6 + Math.sin(t * 37) * shake * 0.3, cam.pos.z + Math.cos(t * 1.1) * n)
    camera.lookAt(cam.look)
    if (Math.abs(camera.fov - cam.fov) > 0.01) {
      camera.fov = cam.fov
      camera.updateProjectionMatrix()
    }
  }

  function finish() {
    if (done) return
    done = true
    hum.stop()
    hud.cine.title(false)
    hud.cine.subtitle(null)
    hud.cine.skip(false)
    hud.cine.bars(false)
    exterior.signPower?.(true, false)
    taxi.root.visible = false
    if (door) door.rotation.y = 0
    actor.visible = true
    actor.x = SPAWN.x
    actor.y = SPAWN.y
    actor.z = SPAWN.z
    actor.facing = SPAWN_FACING
    actor.speed = 0
    actor.overlay = null
    camera.fov = CAMERA.fov
    camera.updateProjectionMatrix()
  }

  suitcase.show(false)
  hud.cine.onSkip(() => {
    if (done) return
    hud.cine.fade(1, 180)
    setTimeout(() => {
      t = END
      finish()
      suitcase.reset()
      suitcase.show(true)
      hud.cine.fade(0, 350)
    }, 190)
  })

  return {
    actor,
    get done() {
      return done
    },
    update(dt) {
      if (done) return
      t += dt
      for (const e of events) if (!e.fired && t >= e.time) {
        e.fired = true
        e.fn()
      }
      updateTaxi(dt)
      updateActor(dt)
      placeCamera(dt)
      if (t >= END) finish()
    },
  }
}
