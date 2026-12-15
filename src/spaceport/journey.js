// The rocket trip, from the gate's door to the planet and back home:
//   walk     out the gate door, along the fenced desert walkway to the launch pad (auto-walk)
//   lift     the tower elevator rises to the crew arm (cinematic), fade, in through the hatch
//   capsule  the passenger deck: walk around, sit in a launch seat; "Until Liftoff" + Skip
//   count    T-10: everyone is strapped in, BLAST OFF IN 10..1
//   flight   the scripted trip (FLIGHT_STEPS): engines, blast off, sky -> space, Earth, a station,
//            hyperdrive + warp, nebula, comet, asteroids, gas giant, the planet roulette, approach,
//            atmosphere entry, fade to white
//   planet   the surface: free roam, the planet's gravity / weather / hazards, "Rocket Home" timer
//   home     fade, back to the lobby (main resets the lines)
// Everything is game-time driven (dt), never setTimeout, so ad breaks / pauses stop it cleanly.
import { Vector3 } from 'three'
import { PRICES } from '../config.js'
import { quietAmbience, sfx } from '../audio.js'
import { player, resetPlayer } from '../player.js'
import { syncYawToPlayer } from '../camera.js'
import { seating, sit, standUp, lockSeat } from '../seating.js'
import { inputState } from '../input.js'
import { PLANETS, RARITIES, rarityOf, rollPlanet } from './planets.js'
import { rocketRoar } from './sounds.js'

const clamp01 = (x) => Math.max(0, Math.min(1, x))
const ease = (k) => k * k * (3 - 2 * k)
const lerp = (a, b, k) => a + (b - a) * k
const clock = (s) => {
  s = Math.max(0, Math.ceil(s))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// Waits (s).
export const JOURNEY = {
  liftoffWait: 60, // "Until Liftoff" in the capsule
  lineWait: 20, // the outdoor boarding line lets a group through every `lineWait` s ("Next in 0:20")
  lineHoldZ: -134, // the line's front: the gate in the walkway just before the pad ramp
  lineSpacing: 1.4,
  countFrom: 10, // T-minus seconds strapped in
  planetStay: 180, // "Rocket Home" timer on the planet
  walkSpeed: 5.2,
}

// The scripted flight. t = seconds since ignition. Each step: headline text, colour, what to show.
const FLIGHT_STEPS = [
  { t: 0, title: 'ENGINES STARTING', sub: 'Hold on tight!', color: 'red', shake: [0.08, 2.4] },
  { t: 2.6, title: 'BLAST OFF!', sub: '', color: 'gold', shake: [0.35, 1.6], sfx: 'ignition' },
  { t: 5, title: 'LIFTOFF!', sub: '', color: 'gold' },
  { t: 9, title: 'LOOK AROUND!', sub: 'LOOK', color: 'cyan' },
  { t: 17, title: "WE'RE IN SPACE!", sub: 'Look down: there goes home', color: 'cyan', sfx: 'sparkleUp' },
  { t: 25, title: 'SPACE STATION!', sub: 'Wave to the crew!', color: 'white' },
  { t: 33, title: 'HYPERDRIVE IN 3', sub: 'HERE WE GO...', color: 'blue', count: true },
  { t: 36.5, title: 'WARP SPEED!', sub: '', color: 'white', shake: [0.3, 1.2], sfx: 'warp' },
  { t: 43, title: 'A NEBULA!', sub: 'A cloud of stardust light-years wide', color: 'purple' },
  { t: 50, title: 'A COMET!', sub: 'Quick, make a wish!', color: 'cyan', sfx: 'whooshBig' },
  { t: 56, title: 'ASTEROID FIELD!', sub: 'The autopilot is dodging rocks...', color: 'orange' },
  { t: 63, title: 'GAS GIANT!', sub: 'Look out the left-hand windows', color: 'gold' },
  { t: 70, title: 'SCANNING...', sub: 'SCANNING FOR A PLANET...', color: 'gold', roulette: true },
  { t: 77, title: 'REVEAL', reveal: true },
  { t: 81, title: 'APPROACHING', sub: 'Get ready to explore!', color: 'white', approach: true },
  { t: 88, title: 'ENTERING ATMOSPHERE!', sub: 'Brace for landing!', color: 'orange', shake: [0.22, 4], sfx: 'rumble' },
]
const FLIGHT_END = 93

export function createJourney({ scene, hud, fx, store, camera, shake, music, capsule, space, planet, site, lighting, getPlayerName, onHome, onLaunch, exitDoor = null, exitMarker = null, othersAhead = () => 0, seatBusy = () => false }) {
  const st = {
    mode: 'off',
    t: 0,
    wait: 0,
    step: -1,
    seat: 1,
    dest: null,
    rarity: null,
    route: null,
    rollIn: 0,
    rollName: '',
    skipEnd: false,
    hz: null,
    boostT: 0,
  }
  let roar = null
  const fov = { add: 0 }
  const tmp = new Vector3()
  const capC = capsule.origin
  const isTouch = matchMedia('(pointer: coarse)').matches

  // --- World / fog switches -----------------------------------------------------------------------------
  let savedFog = null
  function fogOff(off) {
    if (!scene.fog) return
    if (off && !savedFog) {
      savedFog = { near: scene.fog.near, far: scene.fog.far }
      scene.fog.near = 1e6
      scene.fog.far = 1e6 + 1
    } else if (!off && savedFog) {
      scene.fog.near = savedFog.near
      scene.fog.far = savedFog.far
      savedFog = null
    }
  }
  function white(on, ms = 600) {
    const f = hud.root.querySelector('.cine-fade')
    if (f) f.style.background = on === 'black' ? '#000' : '#fff'
    hud.cine.fade(on ? 1 : 0, ms)
  }

  // --- Phase: boarding is open: out through the lobby's EXIT door -------------------------------------
  function ready(result) {
    if (st.mode !== 'off') return
    st.result = result
    st.mode = 'exit'
    st.t = 0
    if (exitMarker) exitMarker.visible = true
    hud.headline('BOARDING NOW!', 'Head out the EXIT door to the launch pad!', 'green', 4)
    sfx('chime')
  }
  function walkOut() {
    st.mode = 'exitFade'
    st.t = 0
    if (exitMarker) exitMarker.visible = false
    player.auto = null
    player.frozen = true
    white('black', 450)
    sfx('hatch')
  }

  // --- Phase: the outdoor boarding line on the fenced walkway ----------------------------------------
  function begin(result) {
    if (!['off', 'exit', 'exitFade'].includes(st.mode)) return
    result ??= st.result
    st.seat = parseInt(String(result?.seat ?? '#1').replace('#', ''), 10) || 1
    st.mode = 'walk'
    st.rank = othersAhead()
    // the walkway points between you and the line's front, then your place in the line
    st.route = site.walkway.filter((p) => p.z < player.position.z - 0.5 && p.z > JOURNEY.lineHoldZ).map((p) => ({ x: p.x, z: p.z }))
    st.route.push(linePlace())
    player.frozen = false
    hud.headline('TO THE ROCKET!', 'Join the boarding line on the walkway', 'gold', 3)
    hud.bigTimer(null)
    music.play('launch')
    sfx('chime')
  }
  const linePlace = () => ({ x: site.pad.x, z: JOURNEY.lineHoldZ + st.rank * JOURNEY.lineSpacing, line: true })
  function lineHud() {
    hud.setLine(st.rank + 1, `Boarding Line: #${st.rank + 1}  ·  Next in ${clock(st.nextIn)}`)
  }
  function toPad() {
    st.mode = 'walk'
    hud.setLine(null)
    st.route = site.walkway.filter((p) => p.z < JOURNEY.lineHoldZ - 0.5).map((p) => ({ x: p.x, z: p.z }))
    hud.headline("YOU'RE UP!", 'Into the elevator!', 'green', 2.2)
    sfx('scanOk')
    fx.sparkle(player.position.x, player.position.y + 1.6, player.position.z, { count: 26, color: '#5aff7a', speed: 4, up: 3 })
  }
  // Skip Line on the walkway: straight to the front and through.
  function skipLine() {
    if (st.mode !== 'line') return false
    st.rank = 0
    st.nextIn = 0
    hud.big('SKIPPED!', 'gold', 1.2)
    return true
  }

  // --- Phase: elevator ----------------------------------------------------------------------------------
  function startLift() {
    st.mode = 'lift'
    st.t = 0
    player.auto = null
    player.frozen = true
    hud.setMode('cutscene')
    hud.cine.bars(true)
    hud.cine.subtitle('Up to the crew deck!')
    sfx('elevator')
  }

  function enterCapsule() {
    st.mode = 'capsule'
    st.wait = JOURNEY.liftoffWait
    st.t = 0
    const h = capsule.hatch
    resetPlayer({ x: h.x, y: h.y, z: h.z }, h.yaw)
    syncYawToPlayer()
    player.frozen = false
    player.gravityK = 1
    player.killY = 300
    player.respawnAt = { x: h.x, y: h.y, z: h.z, yaw: h.yaw }
    capsule.setLights(true)
    capsule.setHatch(1)
    space.reset()
    space.group.visible = true
    space.setAltitude(0)
    fogOff(true)
    quietAmbience(true)
    hud.cine.bars(false)
    hud.cine.subtitle(null)
    hud.setMode('play')
    white(false, 700)
    sfx('hatch')
    hud.headline('WELCOME ABOARD!', `Find launch seat ${st.seat} and buckle up`, 'cyan', 3.2)
    onLaunch?.('board')
    showWait()
  }

  function skipWait() {
    if (st.mode !== 'capsule') return
    if (store.data.freeSkips > 0) {
      store.set('freeSkips', store.data.freeSkips - 1)
      hud.refreshSkips?.()
    } else if (!store.spend(PRICES.skipWait)) return
    sfx('coin')
    st.wait = Math.min(st.wait, 0.1)
  }
  function showWait() {
    const free = store.data.freeSkips > 0
    hud.action({ label: `Until Liftoff ${clock(st.wait)}`, text: 'Skip', color: 'gold', price: free ? 0 : PRICES.skipWait, onTap: () => (free ? skipWait() : hud.confirm('Skip', PRICES.skipWait, skipWait, 'Skip the wait: blast off right now!')) })
  }

  // The camera orbits a point 2.6 m in from the seat, so the tall seat back never squeezes the boom.
  const seatCam = (s) => ({ x: lerp(s.seat.x, capC.x, 2.6 / capsule.radius), z: lerp(s.seat.z, capC.z, 2.6 / capsule.radius) })
  function seatPlayer(locked) {
    const s = capsule.seats[(st.seat - 1) % capsule.seats.length]
    if (!seating.active) sit(s.seat, s.stand, { locked, quiet: false, cam: seatCam(s) })
    else lockSeat(locked)
  }

  // --- Phase: countdown + flight ----------------------------------------------------------------------
  function startCount() {
    st.mode = 'count'
    st.t = 0
    st.lastN = JOURNEY.countFrom + 1
    hud.action(null)
    seatPlayer(true)
    hud.headline('TAKE YOUR SEATS!', 'Strapping in for launch...', 'cyan', 1.6)
    music.play(null)
    roar ??= rocketRoar()
  }

  function startFlight() {
    st.mode = 'flight'
    st.t = 0
    st.step = -1
    st.dest = rollPlanet(store.data.playMin, store.data.stats.launches)
    st.rarity = rarityOf(st.dest.rarity)
    space.setDestination(st.dest)
    hud.tripBar(0, '???')
    store.stat('launches')
    onLaunch?.('liftoff')
  }

  // Jump straight to the end (Skip To End): a short white-out, then the landing.
  function skipToEnd() {
    if (st.mode === 'planet') return hud.toast("You're already on a planet!")
    st.skipEnd = true
    if (!st.dest) {
      st.dest = rollPlanet(store.data.playMin, store.data.stats.launches)
      st.rarity = rarityOf(st.dest.rarity)
    }
    if (st.mode === 'off') store.stat('launches')
    st.mode = 'landing'
    st.t = 0
    quietAmbience(true)
    hud.action(null)
    white(true, 500)
    sfx('warp')
  }

  function stepEnter(i) {
    const s = FLIGHT_STEPS[i]
    if (s.shake) shake(s.shake[0], s.shake[1])
    if (s.sfx) sfx(s.sfx)
    if (s.reveal) {
      const tier = RARITIES.findIndex((r) => r.id === st.dest.rarity)
      hud.headline(st.dest.name.toUpperCase(), `DESTINATION LOCKED · ${st.rarity.name} PLANET`, 'white', 4)
      const t = hud.root.querySelector('.headline .hl-t')
      if (t) t.style.color = st.rarity.color
      sfx('reveal', { tier })
      hud.tripBar(st.t / FLIGHT_END, st.dest.name.toUpperCase())
      for (let k = 0; k < 3 + tier * 2; k++) fx.confetti(player.position.x, player.position.y + 2.2, player.position.z, 20)
      fx.sparkle(player.position.x, player.position.y + 2, player.position.z, { count: 40 + tier * 20, color: st.rarity.color, speed: 5, up: 3 })
      if (tier >= 3) shake(0.18, 0.8)
      return
    }
    if (s.roulette) {
      st.rollIn = 0
      hud.headline('PLANET ???', s.sub, 'gold', 0)
      return
    }
    let title = s.title
    let sub = s.sub
    if (s.approach) title = `APPROACHING ${st.dest.name.toUpperCase()}`
    if (sub === 'LOOK') sub = isTouch ? 'Drag the screen to look out the windows' : 'Move your mouse to look out the windows'
    hud.headline(title, sub, s.color, s.count ? 0 : 3.6)
  }

  const shown = { earth: -1, station: -1, comet: -1, asteroids: -1, gasGiant: -1, destination: -1 }
  function show(name, k) {
    if (shown[name] === k) return
    shown[name] = k
    space.show(name, k)
  }

  function updateFlight(dt) {
    const t = (st.t += dt)
    while (st.step + 1 < FLIGHT_STEPS.length && t >= FLIGHT_STEPS[st.step + 1].t) stepEnter(++st.step)
    const sky = space.sky.uniforms
    // Engines + ascent.
    const ign = clamp01((t - 2.6) / 1.2)
    const climb = clamp01((t - 3) / 13)
    space.setAltitude(ease(climb))
    space.setClouds(t > 4 && t < 16 ? Math.sin(((t - 4) / 12) * Math.PI) : 0)
    sky.uDay.value = 1 - clamp01((t - 9) / 8)
    sky.uSpace.value = clamp01((t - 11) / 7)
    roar?.set(t < 2.6 ? 0.25 + t * 0.08 : t < 16 ? 1 - clamp01((t - 12) / 6) * 0.6 : t < 36 ? 0.18 : t < 42 ? 0.45 : t < 86 ? 0.15 : 0.6, 0.35)
    // Exhaust smoke + sparks below the windows during liftoff.
    if (t > 2.6 && t < 15) {
      const n = t < 6 ? 3 : 1
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2
        const r = capsule.radius + 3 + Math.random() * 4
        fx.puff(capC.x + Math.cos(a) * r, capC.y - 2 - Math.random() * 3, capC.z + Math.sin(a) * r, { count: 1, size: 4, grow: 6, color: '#f4f0ea', up: -9 - climb * 18, speed: 2, life: 1.6, alpha: 0.7 })
      }
      if (t < 8 && Math.random() < 0.6) fx.sparkle(capC.x + (Math.random() - 0.5) * 20, capC.y - 3, capC.z + (Math.random() - 0.5) * 20, { count: 4, color: '#ffb347', speed: 6, up: -10, grav: 2, life: 0.8 })
      if (t < 14 && Math.random() < dt * 2) shake(0.06, 0.3)
    }
    // Set pieces.
    show('earth', t >= 15 && t < 34 ? clamp01((t - 15) / 19) : -1)
    show('station', t >= 23 && t < 33 ? clamp01((t - 23) / 10) : -1)
    // Hyperdrive countdown 3..1, then warp.
    if (t >= 33 && t < 36.5) {
      const n = Math.max(1, 3 - Math.floor(t - 33.5))
      if (n !== st.hyperN) {
        st.hyperN = n
        hud.headline(`HYPERDRIVE IN ${n}`, 'HERE WE GO...', 'blue', 0)
        sfx('countBeep', { high: n === 1 })
      }
    }
    const warp = t >= 36.5 && t < 43 ? Math.min(1, (t - 36.5) / 0.6) * (1 - clamp01((t - 41.8) / 1.2)) : 0
    space.setWarp(warp)
    capsule.setWarp?.(warp)
    fov.add = warp * 22
    if (warp > 0.5 && Math.random() < dt * 4) shake(0.05, 0.2)
    sky.uNebula.value = t >= 42 && t < 56 ? Math.sin(clamp01((t - 42) / 14) * Math.PI) : 0
    show('comet', t >= 49 && t < 56 ? clamp01((t - 49) / 7) : -1)
    show('asteroids', t >= 55 && t < 63 ? clamp01((t - 55) / 8) : -1)
    if (t >= 56 && t < 62 && Math.random() < dt * 1.5) {
      shake(0.12, 0.25)
      sfx('rumble', { vol: 0.25, dur: 0.6 })
    }
    show('gasGiant', t >= 62 && t < 71 ? clamp01((t - 62) / 9) : -1)
    // Roulette: planet names flicking past, slowing down.
    if (t >= 70 && t < 77) {
      const k = (t - 70) / 7
      st.rollIn -= dt
      if (st.rollIn <= 0) {
        st.rollIn = 0.06 + k * k * 0.5
        const p = PLANETS[Math.floor(Math.random() * PLANETS.length)]
        space.setDestination(p)
        hud.headline(p.name.toUpperCase(), 'SCANNING FOR A PLANET...', 'gold', 0)
        const el = hud.root.querySelector('.headline .hl-t')
        if (el) el.style.color = ''
        sfx('roulette', { f: 900 + Math.random() * 700 })
      }
    }
    if (t >= 77 && st.step === FLIGHT_STEPS.findIndex((s) => s.reveal)) space.setDestination(st.dest)
    show('destination', t >= 77 ? clamp01((t - 77) / (FLIGHT_END - 77)) : -1)
    sky.uAtmo.value = t >= 87 ? clamp01((t - 87) / 4) : 0
    if (t >= 87) {
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2
        const r = capsule.radius + 1.5 + Math.random() * 3
        fx.sparkle(capC.x + Math.cos(a) * r, capC.y + Math.random() * 7, capC.z + Math.sin(a) * r, { count: 2, color: Math.random() < 0.5 ? '#ff7a1a' : '#ffd23d', speed: 3, up: 12, grav: -6, life: 0.7, size: 0.6 })
      }
    }
    hud.tripBar(t / FLIGHT_END, t >= 77 ? st.dest.name.toUpperCase() : '???')
    // Holo + consoles.
    capsule.setHolo('NEXT PLANET EXPRESS · ROCKET 1', t < 77 ? 'DESTINATION' : st.dest.name.toUpperCase(), t < 77 ? '???' : st.rarity.name)
    if (t >= FLIGHT_END - 1.6 && !st.whiting) {
      st.whiting = true
      white(true, 1400)
    }
    if (t >= FLIGHT_END) land()
  }

  // --- Phase: planet ------------------------------------------------------------------------------
  function land() {
    st.whiting = false
    st.mode = 'planet'
    st.t = 0
    st.wait = JOURNEY.planetStay
    roar?.set(0)
    space.reset()
    space.group.visible = false
    capsule.setLights(false)
    fov.add = 0
    if (seating.active) {
      lockSeat(false)
      standUp()
    }
    const d = st.dest
    const r = st.rarity
    st.built = planet.build(d)
    const sp = st.built.spawn
    resetPlayer({ x: sp.x, y: sp.y, z: sp.z }, sp.yaw)
    syncYawToPlayer()
    player.frozen = false
    player.gravityK = d.gravity
    // Past the fence the ground drops away round the sphere: reset to the landing pad soon after.
    const R = planet.radius || 110
    player.killY = -R * (1 - Math.cos((55 * Math.PI) / 180)) - 12
    player.respawnAt = { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw }
    player.boost.speed = d.speed
    player.boost.jump = 1
    fogOff(true)
    hud.setMode('play')
    hud.action(null)
    hud.tripBar(null)
    hud.headline(null)
    hud.entryPass(false)
    white(false, 900)
    sfx('landThud')
    shake(0.3, 0.7)
    fx.puff(sp.x, sp.y + 0.2, sp.z, { count: 26, size: 2.2, grow: 3, spread: 3, color: d.color, speed: 5, life: 1.8, alpha: 0.6 })
    const tier = RARITIES.findIndex((x) => x.id === d.rarity)
    hud.landCard({ name: d.name, rarity: r.name, rarityColor: r.color, desc: d.desc, coins: d.coins })
    st.cardT = 4.5
    store.addCoins(d.coins, { x: sp.x, y: sp.y + 2, z: sp.z })
    store.stat('planet', d.id)
    const best = store.data.stats.best || 0
    if (tier > best) {
      store.data.stats.best = tier
      store.stat('best', 0)
    }
    hud.announce?.(`Welcome to ${d.name.toUpperCase()}!`)
    music.play('planet')
    sfx('reveal', { tier })
    st.skipEnd = false
    onLaunch?.('landed', d)
  }

  function goHome() {
    st.mode = 'home'
    st.t = 0
    white('black', 700)
    sfx('whooshBig')
  }
  function finishHome() {
    planet.clear()
    st.mode = 'off'
    st.dest = null
    st.built = null
    player.gravityK = 1
    player.killY = null
    player.respawnAt = null
    player.boost.speed = 1
    player.boost.jump = 1
    player.push.x = player.push.z = 0
    fogOff(false)
    quietAmbience(false)
    hud.bigTimer(null)
    hud.landCard(null)
    hud.headline(null)
    onHome?.()
    music.play('lobby')
    white(false, 800)
    hud.headline('WELCOME HOME!', 'Ready for another trip?', 'gold', 3)
  }

  // Planet hazards + weather twists, every frame on the surface.
  function updatePlanet(dt) {
    st.t += dt
    st.wait -= dt
    if (st.cardT > 0 && (st.cardT -= dt) <= 0) hud.landCard(null)
    hud.bigTimer(`Rocket Home ${clock(st.wait)}`)
    const d = st.dest
    const pp = player.position
    planet.update(dt, st.t, pp)
    // weather flash (lightning)
    if (planet.flash > 0.5 && !st.flashed) {
      st.flashed = true
      sfx('thunder')
    } else if (planet.flash < 0.2) st.flashed = false
    // hazards
    const hz = st.built?.hazards ?? []
    for (let i = 0; i < hz.length; i++) {
      const h = hz[i]
      if (h.gone) continue
      const dx = pp.x - h.x
      const dz = pp.z - h.z
      if (dx * dx + dz * dz > h.r * h.r || Math.abs(pp.y - h.y) > 3) continue
      if (h.kind === 'lava' && player.grounded) {
        player.velocity.y = 19
        sfx('zap', { vol: 0.3 })
        fx.sparkle(pp.x, pp.y + 0.4, pp.z, { count: 20, color: '#ff7a1a', speed: 5, up: 6 })
        fx.puff(pp.x, pp.y, pp.z, { count: 8, color: '#5a3a3a', size: 1, life: 1 })
        hud.toast('HOT HOT HOT!')
      } else if (h.kind === 'bouncy' && player.grounded) {
        player.velocity.y = 17
        sfx('boing')
        fx.sparkle(pp.x, pp.y + 0.3, pp.z, { count: 10, color: d.accent, speed: 3, up: 4 })
      } else if (h.kind === 'boost' && st.boostT <= 0) {
        st.boostT = 3
        sfx('warp', { vol: 0.25 })
        hud.big('SPEED BOOST!', 'gold', 1)
      } else if (h.kind === 'zap' && st.boostT <= 0) {
        st.boostT = 4
        sfx('zap')
        hud.big('ZAP! SPEED BUZZ!', 'gold', 1)
        fx.sparkle(pp.x, pp.y + 1, pp.z, { count: 24, color: '#ffe36b', speed: 6, up: 4 })
      } else if (h.kind === 'coin') {
        h.gone = true
        st.built.collect?.(i)
        store.addCoins(5, { x: h.x, y: h.y + 1, z: h.z })
        sfx('coin')
      }
    }
    st.boostT = Math.max(0, st.boostT - dt)
    player.boost.speed = d.speed * (st.boostT > 0 ? 1.8 : 1)
    if (st.boostT > 0 && Math.random() < dt * 20) fx.sparkle(pp.x, pp.y + 0.6, pp.z, { count: 1, color: '#7af0ff', speed: 1, up: 1, life: 0.5 })
    // weather twists through the player's push velocity
    const P = player.push
    if (d.hazard === 'slippery') {
      // keep sliding: some of the velocity carries on after letting go
      P.x = P.x * Math.exp(-dt * 0.8) + player.velocity.x * dt * 1.6
      P.z = P.z * Math.exp(-dt * 0.8) + player.velocity.z * dt * 1.6
    } else if (d.hazard === 'wind') {
      const a = st.t * 0.25
      P.x = Math.cos(a) * 3.2 * (0.6 + 0.4 * Math.sin(st.t * 1.3))
      P.z = Math.sin(a) * 3.2 * (0.6 + 0.4 * Math.sin(st.t * 1.3))
    } else if (d.hazard === 'pull' && st.built) {
      const c = st.built.pad
      const dx = c.x - pp.x
      const dz = c.z - pp.z
      const L = Math.hypot(dx, dz) || 1
      P.x = (dx / L) * Math.min(2.4, L * 0.08)
      P.z = (dz / L) * Math.min(2.4, L * 0.08)
    } else P.x = P.z = 0
    if (st.wait <= 0) goHome()
  }

  // --- Camera: the elevator ride ------------------------------------------------------------------------
  const camPos = new Vector3()
  const camLook = new Vector3()
  function camera_(cam) {
    if (st.mode !== 'lift') return false
    const k = ease(clamp01(st.t / 3.6))
    const e = site.elevator
    const p = e.car.getWorldPosition(tmp)
    camPos.set(e.doorPos.x + lerp(16, 24, k), lerp(6, 30, k), e.doorPos.z + lerp(18, 26, k))
    camLook.set(p.x, p.y + 2, p.z)
    cam.position.copy(camPos)
    cam.lookAt(camLook)
    cam.fov = 55
    cam.updateProjectionMatrix()
    return true
  }

  // --- Per frame ----------------------------------------------------------------------------------------
  function update(dt) {
    music.update()
    capsule.update(dt, performance.now() / 1000)
    if (st.mode === 'exit') {
      // the EXIT door in the lobby: walk into it
      if (exitDoor && Math.hypot(player.position.x - exitDoor.x, player.position.z - exitDoor.z) < 2.2) walkOut()
    } else if (st.mode === 'exitFade') {
      st.t += dt
      if (st.t > 0.55 && !st.moved) {
        st.moved = true
        resetPlayer({ x: site.pad.x, y: 0.2, z: -67.5 }, Math.PI)
        syncYawToPlayer()
        white(false, 600)
        begin()
        st.moved = false
      }
    } else if (st.mode === 'walk') {
      const p = st.route[0]
      if (!p) return startLift()
      // the player may also walk it themselves; auto keeps them going toward the pad
      const moving = Math.hypot(inputState.move.x, inputState.move.z) > 0.3
      player.auto = moving ? null : { x: p.x, z: p.z, speed: JOURNEY.walkSpeed, face: Math.PI }
      if (Math.hypot(p.x - player.position.x, p.z - player.position.z) < (p.line ? 0.5 : 1.4)) {
        st.route.shift()
        if (p.line) {
          st.mode = 'line'
          st.nextIn = JOURNEY.lineWait
          player.auto = null
          lineHud()
          return
        }
      }
      if (!st.route.length) startLift()
    } else if (st.mode === 'line') {
      st.nextIn -= dt
      // keep your place: drift back to it if you wander
      const lp = linePlace()
      const d = Math.hypot(lp.x - player.position.x, lp.z - player.position.z)
      const moving = Math.hypot(inputState.move.x, inputState.move.z) > 0.3
      player.auto = !moving && d > 0.4 ? { x: lp.x, z: lp.z, speed: 3, face: Math.PI } : null
      if (st.nextIn <= 0) {
        if (st.rank > 0) {
          st.rank = Math.min(st.rank - 1, othersAhead())
          st.nextIn = JOURNEY.lineWait
          sfx('countBeep')
        } else return toPad()
      }
      if (Math.floor(st.nextIn * 2) !== st.lastLineHud) {
        st.lastLineHud = Math.floor(st.nextIn * 2)
        lineHud()
      }
    } else if (st.mode === 'lift') {
      st.t += dt
      site.elevator.setLift(clamp01(st.t / 3.6))
      // ride inside the car
      const c = site.elevator.car.getWorldPosition(tmp)
      resetPlayer({ x: c.x, y: c.y + 0.1, z: c.z }, Math.PI)
      if (st.t > 3.2 && !st.faded) {
        st.faded = true
        white('black', 500)
      }
      if (st.t > 4) {
        st.faded = false
        site.elevator.setLift(0)
        enterCapsule()
      }
    } else if (st.mode === 'capsule') {
      st.wait -= dt
      // walk into any launch seat to sit (move / jump to stand up again)
      if (!seating.active && seating.cooldown <= 0) {
        const pp = player.position
        for (const s of capsule.seats) {
          if (seatBusy(s.id)) continue // a real passenger sits there
          if (Math.hypot(pp.x - s.seat.x, pp.z - s.seat.z) < 0.85) {
            sit(s.seat, s.stand, { cam: seatCam(s) })
            st.seat = s.id
            hud.toast(`Launch seat ${s.id}. Buckle up!`)
            break
          }
        }
      }
      capsule.setHolo('NEXT PLANET EXPRESS · ROCKET 1', 'BLAST OFF IN', clock(st.wait))
      if (Math.floor(st.wait) !== st.lastShown) {
        st.lastShown = Math.floor(st.wait)
        showWait()
      }
      if (st.wait <= JOURNEY.countFrom) startCount()
    } else if (st.mode === 'count') {
      st.t += dt
      const left = JOURNEY.countFrom - st.t
      const n = Math.ceil(left)
      capsule.setHolo('NEXT PLANET EXPRESS · ROCKET 1', 'BLAST OFF IN', `0:${String(Math.max(0, n)).padStart(2, '0')}`)
      if (n !== st.lastN && n > 0) {
        st.lastN = n
        hud.headline(`BLAST OFF IN ${n}!`, '', 'gold', 0)
        sfx('countBeep', { high: n <= 3 })
        if (n <= 3) shake(0.04 * (4 - n), 0.5)
      }
      roar?.set(st.t > JOURNEY.countFrom - 3 ? 0.15 + (st.t - (JOURNEY.countFrom - 3)) * 0.05 : 0, 0.4)
      if (left <= 0) startFlight()
    } else if (st.mode === 'flight') {
      updateFlight(dt)
    } else if (st.mode === 'landing') {
      st.t += dt
      if (st.t > 0.7) land()
    } else if (st.mode === 'planet') {
      updatePlanet(dt)
    } else if (st.mode === 'home') {
      st.t += dt
      if (st.t > 0.8) finishHome()
    }
    if (space.group.visible) space.update(dt, performance.now() / 1000)
    if (space.sky?.uniforms?.uTime) space.sky.uniforms.uTime.value = performance.now() / 1000
  }

  return {
    begin,
    skipToEnd,
    update,
    camera: camera_,
    fov,
    get mode() {
      return st.mode
    },
    // seconds into the current phase (the flight's script time while flying)
    get t() {
      return st.t
    },
    get dest() {
      return st.dest
    },
    // your launch seat id in the rocket (the assigned one, or the one you sat in)
    get seat() {
      return st.seat
    },
    // Free roam inside the rocket / on the planet (for presence, Reset Avatar, lines).
    zone() {
      return ['capsule', 'count', 'flight'].includes(st.mode) ? 'cabin' : st.mode === 'planet' ? 'city' : 'airport'
    },
    planetIndex() {
      // 40..61: clear of the 21 city codes and inside the server's DEST_MAX (64)
      return st.dest ? 40 + PLANETS.indexOf(st.dest) : 0
    },
    active() {
      return st.mode !== 'off'
    },
    // still in the lobby (boarding open, heading for the EXIT door): the lobby keeps working
    inLobby() {
      return st.mode === 'exit'
    },
    canSkipToEnd() {
      return !['planet', 'landing', 'home'].includes(st.mode) && !(st.mode === 'flight' && st.t > 77)
    },
    // Reset Avatar: back to a safe spot for the phase.
    resetSpot() {
      if (st.mode === 'planet' && st.built) return st.built.spawn
      if (st.mode === 'capsule') return capsule.hatch
      return null
    },
    // true while the game moves you (no Reset / lines).
    busy() {
      return ['exitFade', 'walk', 'lift', 'count', 'flight', 'landing', 'home'].includes(st.mode)
    },
    ready,
    // Last call ran out (main.js): the rocket left without you. Back to square one.
    miss() {
      if (st.mode !== 'exit') return false
      st.mode = 'off'
      if (exitMarker) exitMarker.visible = false
      onHome?.()
      return true
    },
    skipLine,
    // in the outdoor boarding line (Skip Line / Sabotage)
    get inLine() {
      return st.mode === 'line'
    },
    goHome,
  }
}
