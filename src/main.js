import { ACESFilmicToneMapping, BoxGeometry, Clock, Group, Mesh, MeshStandardMaterial, PCFSoftShadowMap, Plane, PerspectiveCamera, Quaternion, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three'
import { AIRPORT, CAMERA, CUTSCENE, graphicsPreset, QUEUE, RENDER, SECURITY, SPAWN, SPAWN_FACING, SUITCASES } from './config.js'
import * as bloxity from './bloxity.js'
import { install as installInput, onKey } from './input.js'
import { installTouch } from './touch.js'
import { createPlayerBody, interpolate as interpolatePlayer, player, resetPlayer, respawn } from './player.js'
import { setCameraSensitivity, setCameraYaw, syncYawToPlayer, update as updateCamera } from './camera.js'
import { onModeChanged, toggleMode } from './modes.js'
import { bodyCount, initPhysics, stepPhysics, world as physicsWorld } from './physics.js'
import { createLighting } from './lighting.js'
import { createSky } from './world.js'
import { createPostFx } from './postfx.js'
import { setNeonBloom, solidBox } from './propkit.js'
import { buildDefaultCharacter, loadBaseCharacter } from './avatar/character.js'
import { applyProportions, attachEquippedAccessories } from './avatar/loader.js'
import { disposeAnimator, makeAnimator } from './avatar/animator.js'
import { initAudio, onAudioUnlocked, setAdMute, setIndoor, setVolume, sfx, startAmbience, updateAmbience } from './audio.js'
import { createFx } from './fx.js'
import { buildExterior } from './airport/exterior.js'
import { buildInterior } from './airport/interior.js'
import { createCrowd } from './crowd.js'
import { createQueue } from './queue.js'
import { createLineBlockers } from './lineBlockers.js'
import { createSecurity } from './security.js'
import { buildSecurityHall } from './airport/securityHall.js'
import { createSuitcase, makeBackpack, makeHat, wearHat, wearOnBack } from './suitcase.js'
import { createHud } from './hud/hud.js'
import { createPowers } from './powers.js'
import { createCutscene } from './cutscene.js'
import { store } from './store.js'
import { createTrolls } from './trolls.js'
import { createGuards } from './guards.js'
import { createTools } from './tools.js'
import { createJobs } from './jobs.js'
import { claimAdReward, initNet, meIdle, net, onCabin, onTrolled, sendCabin, sendEmote, sendPresence, sendTroll, setPresenceSource, wantLine } from './net.js'
import { createRemotePassengers } from './remote.js'
import { createEmotePlayer } from './emotes.js'
import { ADS } from './config.js'
import { buildGates } from './airport/gates.js'
import { buildCabin } from './airport/cabin.js'
import { createCity } from './airport/city.js'
import { createBoarding, inGateArea, inLounge } from './boarding.js'
import { createFlight } from './flight.js'
import { SIT, seatCamera, seatRender, seating, sit, standUp, updateSeating } from './seating.js'
// The rocket game: the lobby props, the desert launch site, the rocket's passenger deck, the view
// out of its windows, the planets, the trip itself, music + sounds.
import './spaceport/sounds.js'
import { createMusic } from './spaceport/sounds.js'
import { buildLobby, inWaitingRoom, LOBBY } from './spaceport/lobby.js'
import { buildLaunchSite } from './spaceport/launchSite.js'
import { buildCapsule } from './spaceport/capsule.js'
import { buildSpaceView } from './spaceport/spaceView.js'
import { buildPlanetSurface } from './spaceport/planet.js'
import { createJourney } from './spaceport/journey.js'
// The Canteen + Training Room off the waiting room, your body (stomach / weight / puke), daily quests.
import { buildRooms } from './spaceport/rooms.js'
import { createBelly } from './belly.js'
import { createCanteen } from './canteen.js'
import { createGym } from './gym.js'
import { createQuests } from './quests.js'
import { createPopper } from './hud/pop.js'
import { LAST_CALL, ROOMS } from './config.js'

// Boot order: Bloxity SDK -> renderer -> Rapier (async wasm) -> airport (curb,
// terminal, hall), crowd + queue, player body, HUD -> avatar (async) -> the
// opening taxi cutscene -> gameplay at the entrance doors.
let lighting = null
let renderer = null
let postfx = null
let fx = null

// The lobby's waiting room (the first room) stands where the old curb was: everything the exterior
// built inside its box is clipped away (materials clip the box: `clipIntersection`), its colliders there
// are removed, and the old sliding doors are switched off. The ground slabs below the floor stay.
function clearWaitingRoom(objs) {
  const R = { ...LOBBY.room, x0: ROOMS.clip.x0, x1: ROOMS.clip.x1 } // + the Canteen / Training Room
  const m = 0.3
  const box = [
    new Plane().set({ x: -1, y: 0, z: 0 }, R.x0 - m),
    new Plane().set({ x: 1, y: 0, z: 0 }, -(R.x1 + m)),
    new Plane().set({ x: 0, y: 0, z: -1 }, R.z0 + 0.1),
    new Plane().set({ x: 0, y: 0, z: 1 }, -(R.z1 + m)),
    new Plane().set({ x: 0, y: -1, z: 0 }, AIRPORT.walkY + 0.005),
    new Plane().set({ x: 0, y: 1, z: 0 }, -40),
  ]
  renderer.localClippingEnabled = true
  const done = new Set()
  for (const o of objs) {
    o.traverse((n) => {
      for (const mat of [n.material].flat()) {
        if (!mat || done.has(mat)) continue
        done.add(mat)
        mat.clippingPlanes = box
        mat.clipIntersection = true
        mat.needsUpdate = true
      }
    })
  }
  const gone = []
  physicsWorld.forEachCollider((c) => {
    if (c.parent()) return
    const p = c.translation()
    if (p.y > 0.05 && p.x > R.x0 - m && p.x < R.x1 + m && p.z > R.z0 + 0.1 && p.z < R.z1 + m) gone.push(c)
  })
  for (const c of gone) physicsWorld.removeCollider(c, false)
}

function applySetting(key, value) {
  if (key === 'camera_sensitivity') setCameraSensitivity(value)
  else if (key === 'master_volume') setVolume(value / 100)
  else if (key === 'fullscreen') bloxity.requestFullscreen(value)
  else if (key === 'graphics_quality' && renderer) {
    const next = graphicsPreset(value)
    renderer.shadowMap.enabled = next.shadows
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, next.dpr))
    lighting?.setShadows(next)
    postfx?.configure(next)
    setNeonBloom(next.bloom)
    fx?.setDensity(next.particles)
    postfx?.setSize(window.innerWidth, window.innerHeight)
  }
}
bloxity.onSetting(applySetting)
bloxity.init()

// --- Renderer ---------------------------------------------------------------
const preset = graphicsPreset(bloxity.settings.graphics_quality)
renderer = new WebGLRenderer({ antialias: preset.antialias, powerPreference: 'high-performance' })
renderer.outputColorSpace = SRGBColorSpace
renderer.toneMapping = ACESFilmicToneMapping
renderer.toneMappingExposure = RENDER.exposure
renderer.shadowMap.enabled = preset.shadows
renderer.shadowMap.type = PCFSoftShadowMap
renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.dpr))
document.body.appendChild(renderer.domElement)
installInput(() => bloxity.showMenu(), renderer.domElement)

const scene = new Scene()
const camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
let viewH = 800
const chaseCam = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far) // gameplay camera target during the hand-off blend
postfx = createPostFx(renderer, scene, camera)
postfx.configure(preset)

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight)
  postfx.setSize(window.innerWidth, window.innerHeight)
  for (const c of [camera, chaseCam]) {
    c.aspect = window.innerWidth / window.innerHeight
    c.updateProjectionMatrix()
  }
  viewH = renderer.getDrawingBufferSize(new Vector2()).y || window.innerHeight
}
window.addEventListener('resize', resize)
resize()

for (const key of Object.keys(bloxity.settings)) applySetting(key, bloxity.settings[key])

// --- Audio (starts on the first tap / key if the browser blocks autoplay) ------
initAudio()
startAmbience()
onAudioUnlocked(() => startAmbience())

// --- Physics + world ----------------------------------------------------------
bloxity.loadingStep('Starting physics')
await initPhysics()

lighting = createLighting(scene, renderer, preset)
fx = createFx(scene)
fx.setDensity(preset.particles)
resize()
createSky(scene)
bloxity.loadingStep('Building the airport')
const extBefore = new Set(scene.children)
const exterior = buildExterior(scene, { lighting, fx })
clearWaitingRoom(scene.children.filter((o) => !extBefore.has(o)))
exterior.doors.disabled = true
for (const p of exterior.doors.panels) p.visible = false
const interior = buildInterior(scene)
const secHall = buildSecurityHall(scene, { makeArrow: interior.makeArrow, pillSign: interior.pillSign })
const gates = buildGates(scene, { makeArrow: interior.makeArrow, pillSign: interior.pillSign })
bloxity.loadingStep('Building the spaceport')
const lobby = buildLobby(scene)
const rooms = buildRooms(scene)
const site = buildLaunchSite(scene, { fx })
const capsule = buildCapsule(scene)
const space = buildSpaceView(scene)
space.group.visible = false
const planetSurface = buildPlanetSurface(scene)
const music = createMusic()
music.play('lobby')
onAudioUnlocked(() => music.play('lobby'))
const cabin = buildCabin(scene)
const city = createCity(scene)
const crowd = createCrowd(scene, 190)
// The other real players: fellow passengers sharing the lines (staff stay bots).
// in the rocket: your launch seat stays yours, and the deck shows at most one passenger per seat
const remote = createRemotePassengers({ scene, crowd, me: () => myScene(), capsule, myRocket: () => (journey?.active() && journey.zone() === 'cabin' ? { seat: journey.seat } : null) })
createPlayerBody()
syncYawToPlayer()

const suitcase = createSuitcase(scene, fx)
const suitcaseColor = () => (SUITCASES.find((s) => s.id === store.data.suitcase) ?? SUITCASES[0]).color
suitcase.setColor(suitcaseColor())

// --- HUD + game systems --------------------------------------------------------
let queue = null
let powers = null
const hud = createHud({ onAction })
hud.setCamera(camera)
let security = null
const playerName = () => {
  const u = bloxity.authState.user
  return (u && (u.username || u.displayName || u.name)) || 'Passenger'
}
queue = createQueue({ scene, crowd, interior, fx, suitcase, hud, store, dialog: hud.dialog, getPlayerName: playerName, toSecurity: (npc) => security.adopt(npc), remote })
queue.newFlight(store.data.dest)
security = createSecurity({ scene, crowd, hall: secHall, interior, fx, hud, store, queue, onGates: (npc) => boarding.adopt(npc), remote })
// Past security: the concourse + your gate (boarding.js), then the flight + destination (flight.js).
let flight = null
const boarding = createBoarding({ scene, crowd, gates, secHall, hud, store, queue, security, fx, onBoarded: () => journey.begin(queue.result), onReady: () => journey.ready(queue.result), remote, site })
const headV = new Vector3()
flight = createFlight({ scene, crowd, cabin, city, hud, store, queue, fx, botShare: () => remote.botShare(), seatTaken: (s) => remote.seatTaken(s), others: () => remote.actors([]), sayMe: (text, s) => crowd.say(owner, text, s), shake: (a, d) => trolls.shake(a, d), headPos: (out) => {
  // your head (the neck pivot) in world space, for the food on its way to your mouth
  const neck = avatar?.nodes?.Neck1
  if (!neck || !playerGroup.visible) return false
  neck.getWorldPosition(out ?? headV)
  return true
}, setDisguise: (on) => setDisguise(on), wear: (obj) => wearOnHead(obj), sendCabin, onCabin, renderer, canvas: renderer.domElement, avatarYaw: () => playerGroup.rotation.y, capture: () => {
  // photo mode: draw this frame now and read it back before the browser clears the buffer
  postfx.render()
  try {
    return renderer.domElement.toDataURL('image/jpeg', 0.92)
  } catch {
    return null
  }
}, onArrived: () => showResultsAd(), onFlyAgain: () => {
  bloxity.hideScreenAd()
  boarding.reset()
  security.reset()
  guards.reset()
} })
powers = createPowers({ scene, crowd, fx, hud, camera, getPlayer: () => player.renderPosition })
// Shop trolls, tools (passes / timed rewards), job panels, VIP; the server link (saves, Daily
// Reward, trolls from the other players in the room).
const trolls = createTrolls({ scene, crowd, fx, hud, store, getPlayer: () => player.renderPosition })
const isPlaying = () => blend >= 0 && !document.body.classList.contains('cutscene')
const tools = createTools({ scene, camera, canvas: renderer.domElement, crowd, fx, hud, powers, trolls, queue, security, player, getName: playerName, onHat: () => applyHat(), isPlaying })
// Be Security / Be Pilot modes: paid on every entry, Exit puts you back where you were.
const jobs = createJobs({ scene, crowd, fx, hud, trolls, tools, queue, security, boarding, flight, player, teleport: placePlayer, onHat: () => applyHat(), isPlaying })
// Checkpoint guards + laser barriers: no security before check-in, no lanes before your turn, no gates before security.
const guards = createGuards({ scene, crowd, fx, hud, store, queue, security, boarding, flight, trolls, isPlaying, remote })
const lineBlockers = createLineBlockers() // people in lines are solid: no walking through to cut ahead
// The rocket trip: walkway -> elevator -> passenger deck -> blast off -> space -> planet -> home.
const LOBBY_SPAWN = SPAWN // the waiting room (the first room)
// The lobby's EXIT door (east wall): boarding opens -> walk out to the outdoor boarding line.
const EXIT_DOOR = { x: 28.6, z: -15.5 }
const exitMarker = new Group()
{
  const a = interior.makeArrow('#7dff8a')
  a.position.y = 2.6
  const sgn = interior.pillSign('EXIT TO ROCKET')
  sgn.position.y = 4.6
  exitMarker.add(a, sgn)
  exitMarker.position.set(EXIT_DOOR.x, AIRPORT.walkY, EXIT_DOOR.z)
  exitMarker.visible = false
  scene.add(exitMarker)
}
// Not an airport any more: the doorway to the old security hall is walled off with a lobby panel (the
// front entrance now opens into the lobby's waiting room).
{
  const wallMat = new MeshStandardMaterial({ color: '#8f8ff0', roughness: 0.7 })
  const trim = new MeshStandardMaterial({ color: '#4a52c8', roughness: 0.6 })
  const panel = (w, h, d, x, y, z) => {
    const m = new Mesh(new BoxGeometry(w, h, d), wallMat)
    m.position.set(x, y, z)
    m.receiveShadow = true
    scene.add(m)
    const b = new Mesh(new BoxGeometry(w + 0.02, 0.9, d + 0.02), trim)
    b.position.set(x, AIRPORT.walkY + 0.45, z)
    scene.add(b)
    solidBox(w / 2, h / 2, d / 2 + 0.1, x, y, z)
  }
  panel(0.3, 5, 5.6, 29.55, AIRPORT.walkY + 2.5, -33)
}
// Where the others in the outdoor boarding line stand: real passengers ahead of you on the walkway.
const ahead = []
function othersAhead() {
  ahead.length = 0
  remote.actors(ahead)
  let n = 0
  for (const a of ahead) if (Math.abs(a.x - site.pad.x) < 2.5 && a.z < player.position.z - 0.5 && a.z > -140) n++
  return Math.min(n, 30)
}
const journey = createJourney({ scene, hud, fx, store, camera, exitDoor: EXIT_DOOR, exitMarker, othersAhead, seatBusy: (id) => remote.rocketSeatTaken(id), shake: (a, d) => trolls.shake(a, d), music, capsule, space, planet: planetSurface, site, lighting, getPlayerName: () => playerName(), onHome: () => {
  queue.resetTrip()
  boarding.reset()
  security.reset()
  guards.reset()
  hud.boardingPass(null)
  hud.entryPass(false)
  placePlayer(LOBBY_SPAWN, Math.PI)
} })
// Slow motion (the puke, JUST MADE IT): game time runs at k for s real seconds.
const slow = { k: 1, until: 0 }
function slowMo(k, s) {
  slow.k = k
  slow.until = performance.now() + s * 1000
}
const pop = createPopper(hud.root, camera)
const headOut = new Vector3()
const headPos = (out = headOut) => {
  const neck = avatar?.nodes?.Neck1
  if (!neck || !playerGroup.visible) return null
  neck.getWorldPosition(out)
  return out
}
const sayMe = (text, s) => crowd.say(owner, text, s)
const belly = createBelly({
  scene,
  fx,
  hud,
  store,
  sayMe,
  shake: (a, d) => trolls.shake(a, d),
  slowMo,
  camera,
  headPos: () => headPos(),
  // relayed to everyone in the room (troll 'puke'): "x,y,z,yaw,colour,zeroG"
  sendPuke: (o) => sendTroll('puke', `${o.x.toFixed(2)},${o.y.toFixed(2)},${o.z.toFixed(2)},${o.yaw.toFixed(2)},${o.c},${o.g}`),
  journey: () => ({ mode: journey.mode, t: journey.t, capsuleOrigin: capsule.origin }),
})
const roomDeps = { scene, rooms, crowd, fx, hud, store, belly, pop, sayMe, shake: (a, d) => trolls.shake(a, d), headPos, confirm: hud.confirm }
const canteen = createCanteen(roomDeps)
const gym = createGym(roomDeps)
createQuests({ hud, store, fx, getPlayer: () => player.renderPosition })
function remotePuke(text) {
  const [x, y, z, yaw, c, g] = String(text).split(',')
  const o = { x: +x, y: +y, z: +z, yaw: +yaw, c, g: +g }
  if (![o.x, o.y, o.z, o.yaw].every(Number.isFinite)) return
  if (Math.hypot(o.x - player.position.x, o.z - player.position.z) > 70) return
  belly.remotePuke(o)
}
// Last call: once boarding opens, the rocket leaves without you after LAST_CALL.time s.
const lastCall = { t: -1, alarm: false, sirenT: 0 }
function updateLastCall(dt) {
  if (journey.mode === 'exit') {
    if (lastCall.t < 0) lastCall.t = LAST_CALL.time
    lastCall.t -= dt
    const left = Math.max(0, lastCall.t)
    hud.planeTimer(`${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`, 'ROCKET LEAVES IN')
    if (left < LAST_CALL.alarm) {
      if (!lastCall.alarm) {
        lastCall.alarm = true
        document.body.classList.add('lc-alarm')
        hud.headline('LAST CALL!', 'Run to the EXIT door NOW!', 'red', 3)
      }
      if ((lastCall.sirenT -= dt) <= 0) {
        lastCall.sirenT = left < LAST_CALL.close ? 1 : 2
        sfx('siren', { vol: 0.22 })
      }
    }
    if (lastCall.t <= 0) {
      // missed it: the rocket goes without you
      lastCall.t = -1
      endLastCall()
      if (seating.active) standUp()
      gym.stop(true)
      if (journey.miss()) {
        hud.headline('YOU MISSED YOUR ROCKET! 🚀💨', `Here's ${LAST_CALL.consolation} coins for the tears. Try again!`, 'red', 5)
        sfx('wahwah', { vol: 0.55 })
        store.addCoins(LAST_CALL.consolation)
      }
    }
  } else if (lastCall.t >= 0) {
    if (journey.mode === 'exitFade' && lastCall.t <= LAST_CALL.close) {
      // dived through the door in the last seconds
      slowMo(0.3, 1.2)
      const p = player.renderPosition
      hud.headline('JUST MADE IT! 😅', `+${LAST_CALL.bonus} coins`, 'gold', 3)
      sfx('fanfare')
      fx.confetti(p.x, p.y + 2, p.z, 60)
      store.addCoins(LAST_CALL.bonus, { x: p.x, y: p.y + 1.6, z: p.z })
      store.stat('justMade')
    }
    lastCall.t = -1
    endLastCall()
  }
}
function endLastCall() {
  lastCall.alarm = false
  document.body.classList.remove('lc-alarm')
  hud.planeTimer(null)
}

// The shopkeeper behind the Store counter and the hammer pedestal (walk up to them).
const shopkeeper = crowd.add({ x: lobby.shop.x, z: lobby.shop.z, y: AIRPORT.walkY, yaw: lobby.shop.yaw, mode: 'type', bag: null, hat: true, shirt: '#7a3fe0', arms: '#7a3fe0', pants: '#2a1a55', hatColor: '#ff4fd8', name: 'shop' })
const near = { shop: false, hammer: false }
function lobbyInteractions() {
  const p = player.position
  const inShop = Math.hypot(p.x - lobby.shop.front.x, p.z - lobby.shop.front.z) < lobby.shop.radius
  if (inShop && !near.shop) {
    hud.openShop('passes')
    if (shopkeeper) crowd.say(shopkeeper, 'Welcome to the Store! Everything costs coins.', 3)
    sfx('chime')
  }
  near.shop = inShop
  const h = lobby.hammer
  const onPad = Math.hypot(p.x - h.x, p.z - h.z) < h.r + 0.9
  if (onPad && !near.hammer) {
    if (store.ownsForGood('banHammer')) hud.toast('You own the Ban Hammer! Find it in your hotbar.')
    else hud.confirm('Ban Hammer (OP)', 1800, () => {
      store.own('passes', 'banHammer')
      sfx('fanfare')
      hud.big('BAN HAMMER UNLOCKED!', 'gold', 1.8)
      fx.sparkle(h.x, AIRPORT.walkY + 2.5, h.z, { count: 50, color: '#5ad8ff', speed: 6, up: 4 })
      tools.refresh()
      lobby.hammer.setOwned(true)
    }, 'One bonk sends anyone back to the entrance. Yours to keep!')
  }
  near.hammer = onPad
}
lobby.hammer.setOwned(store.ownsForGood('banHammer'))
// Walk into a lobby bench seat to sit (move / jump to get up): waiting for boarding.
function lobbySeats() {
  if (seating.active || seating.cooldown > 0 || player.auto || player.frozen) return
  const p = player.position
  for (const s of lobby.seats) {
    if (Math.hypot(p.x - s.seat.x, p.z - s.seat.z) < 0.55) {
      sit(s.seat, s.stand)
      break
    }
  }
}
// The alien scan + "Approved!" right after the desk (it replaces the old airport security hall).
const alien = { t: -1, last: 'off' }
function alienScan(dt) {
  if (queue.mode === 'checked' && alien.last !== 'checked' && security.mode === 'off') {
    alien.t = 0
    player.frozen = true
    hud.headline('SCANNING FOR ALIENS...', 'Hold still, astronaut!', 'cyan', 0)
    sfx('beep', { vol: 0.2, f: 1400 })
  }
  alien.last = queue.mode
  if (alien.t < 0) return
  alien.t += dt
  const p = player.position
  // a rising ring of scanner light
  if (alien.t < 2.4 && Math.random() < 0.8) {
    const a = Math.random() * Math.PI * 2
    fx.sparkle(p.x + Math.cos(a) * 0.9, p.y + ((alien.t * 1.6) % 2.4), p.z + Math.sin(a) * 0.9, { count: 2, color: '#3dff7a', speed: 0.6, up: 0.4, grav: 0, life: 0.5, size: 0.3 })
  }
  if (alien.t > 0.8 && !alien.b1) {
    alien.b1 = true
    hud.headline('SCANNING FOR ALIENS...', 'beep boop', 'cyan', 0)
    sfx('beep', { vol: 0.2, f: 1800 })
  }
  if (alien.t > 2.4 && !alien.ok) {
    alien.ok = true
    hud.headline('APPROVED!', 'Grab a seat while your rocket fuels', 'green', 3)
    sfx('scanOk', { vol: 0.5 })
    sfx('fanfare')
    fx.confetti(p.x, p.y + 2, p.z, 40)
    fx.sparkle(p.x, p.y + 1.5, p.z, { count: 40, color: '#5aff7a', speed: 5, up: 3 })
    security.clearNow()
    player.frozen = false
  }
  if (alien.t > 3) {
    alien.t = -1
    alien.b1 = alien.ok = false
  }
}
let boardT = 0
function refreshBoards(dt) {
  if ((boardT -= dt) > 0) return
  boardT = 5
  const me = playerName()
  lobby.boards[0].setRows('Most Coins', [{ name: me, value: Math.floor(store.coins) }])
  lobby.boards[1].setRows('Most Launches', [{ name: me, value: store.data.stats.launches || 0 }])
}
// Sabotage: banana peels down your line; everyone ahead slips (bots here, real players on their own screens).
function sabotage() {
  const kind = queue.inLine ? 'checkin' : security.inLine ? 'security' : boarding.inLine ? 'boarding' : journey.inLine ? 'rocket' : ''
  if (!kind) return hud.toast('Join a line first!')
  store.stat('sabotages')
  sfx('slip')
  hud.big('SABOTAGE!', 'gold', 1.4)
  const p = player.position
  const ahead = []
  for (const src of lineSources) src.lineNpcs?.(ahead, true)
  for (const n of ahead) {
    if (!n || Math.hypot(n.x - p.x, n.z - p.z) > 18) continue
    n.ko = 1
    n.koT = 2.2
    fx.sparkle(n.x, AIRPORT.walkY + 0.4, n.z, { count: 8, color: '#ffe14d', speed: 3, up: 3 })
  }
  for (let i = 0; i < 10; i++) fx.sparkle(p.x + (Math.random() - 0.5) * 8, AIRPORT.walkY + 0.3, p.z + (Math.random() - 0.5) * 8, { count: 2, color: '#ffe14d', speed: 2, up: 2 })
  sendTroll('sabotage', kind)
}
function sabotaged({ from, text }) {
  const kind = queue.inLine ? 'checkin' : security.inLine ? 'security' : boarding.inLine ? 'boarding' : journey.inLine ? 'rocket' : ''
  if (!kind || kind !== text) return
  player.stun = 1.6
  sfx('slip')
  trolls.shake(0.2, 0.5)
  hud.big('SLIPPED!', 'gold', 1.2)
  hud.toast(`${from} threw banana peels down the line!`)
  fx.sparkle(player.position.x, player.position.y + 0.4, player.position.z, { count: 14, color: '#ffe14d', speed: 3, up: 3 })
}
const lineSources = [queue, security, boarding]
let idleToast = false
onTrolled((m) => (m.id === 'puke' ? remotePuke(m.text) : m.id === 'sabotage' ? sabotaged(m) : tools.receive(m)))
initNet()

function onAction(name, arg) {
  switch (name) {
    // Rewarded ad in the Shop: coins once the backend has verified the reward with Bloxity.
    case 'canAdCoins':
      return bloxity.rewardedAvailable()
    case 'adCoins':
      return watchAdForCoins()
    case 'skipLine':
      if (journey.inLine) {
        if (arg === 'free') {
          store.set('freeSkips', Math.max(0, store.data.freeSkips - 1))
          hud.refreshSkips()
        }
        journey.skipLine()
        return
      }
      if (arg === 'free') {
        const inAny = queue.inLine || security.inLine || boarding.inLine
        if (!inAny) return hud.toast('Join the line first!')
        store.set('freeSkips', Math.max(0, store.data.freeSkips - 1))
        hud.refreshSkips()
      }
      if (boarding.mode === 'line') boarding.skipLine()
      else if (security.mode === 'line') security.skipLine()
      else if (!queue.skipLine()) hud.toast('Join the line first!')
      return
    case 'resetAvatar': {
      if (journey.busy() || alien.t >= 0) return hud.toast('Hold on tight! You can reset once you land.')
      if (queue.inLine || security.inLine || boarding.inLine) return hud.toast("You're in line! Step out of the line first.")
      if (queue.mode === 'desk' || queue.mode === 'turn') return hud.toast("It's your turn at the desk!")
      if (seating.active) standUp()
      const spot = journey.resetSpot() ?? LOBBY_SPAWN
      placePlayer(spot, spot.yaw ?? Math.PI)
      fx.puff(spot.x, (spot.y ?? 0.2) + 1, spot.z, { count: 16, color: '#ff9af0', size: 0.8, spread: 0.8, life: 0.9 })
      fx.sparkle(spot.x, (spot.y ?? 0.2) + 1.5, spot.z, { count: 20, color: '#ff4fd8', speed: 4, up: 3 })
      sfx('sparkleUp')
      return
    }
    case 'canSkipToEnd':
      if (!isPlaying()) return false
      if (!journey.canSkipToEnd()) {
        hud.toast("You're almost there already!")
        return false
      }
      if (store.data.skipAlls > 0) {
        store.set('skipAlls', store.data.skipAlls - 1)
        hud.toast('Used your free SKIP ALL!')
        onAction('skipToEnd')
        return false
      }
      return true
    case 'skipToEnd':
      if (seating.active) standUp()
      player.auto = null
      journey.skipToEnd()
      return
    case 'canSabotage':
      if (!(queue.inLine || security.inLine || boarding.inLine || journey.inLine)) {
        hud.toast('Join a line first, then sabotage it!')
        return false
      }
      return true
    case 'sabotage':
      return sabotage()
    case 'canBoard':
      if (flight.active) {
        hud.toast("You're already on your trip!")
        return false
      }
      if (security.mode === 'cleared') return boarding.canFastBoard()
      if (queue.mode === 'turn' || queue.mode === 'desk' || ['turn', 'tray', 'detector'].includes(security.mode)) {
        hud.toast("It's already your turn!")
        return false
      }
      return true
    case 'boardPlane':
      // Fast track: past the check-in desk, or (once checked in) past security.
      if (queue.mode === 'checked' && security.mode === 'cleared') boarding.fastBoard()
      else if (queue.mode === 'checked') security.fastTrack()
      else queue.fastTrack()
      return
    // Trolls (power buttons + Shop): run here and relayed to everyone in the server.
    case 'luggageRain':
    case 'killAll':
    case 'paperPlanes':
    case 'scareAll':
    case 'lostFound':
    case 'jetFlyover':
    case 'coinShower':
    case 'party':
    case 'snow':
    case 'announce':
      tools.useTroll(name, arg)
      return
    case 'canTroll':
      if (!isPlaying()) hud.toast('Wait for the game to start!')
      return isPlaying()
    case 'openAnnounce':
      hud.openAnnounce()
      return
    case 'pilotAnnounce':
      tools.pilotAnnounce(arg)
      return
    case 'pass':
    case 'tools':
      tools.refresh()
      return
    case 'emoji':
      powers.emoji(arg)
      return
    case 'job':
      jobs.request(arg)
      return
    case 'hat':
      applyHat()
      tools?.refresh()
      return
    case 'suitcase':
      suitcase.setColor(suitcaseColor())
      return
    case 'newFlight':
      queue.newFlight(arg)
      return
  }
}

// --- Player avatar ----------------------------------------------------------
const playerGroup = new Group()
playerGroup.rotation.order = 'YXZ'
scene.add(playerGroup)
let avatar = null
let animator = null
let generation = 0
let avatarReady = false
let hat = null

// The pilot uniform from the crew-rest locker (luxury.js): a pilot's cap on your avatar.
let disguiseHat = null
function setDisguise(on) {
  if (disguiseHat) {
    disguiseHat.parent?.remove(disguiseHat)
    disguiseHat = null
  }
  if (!on || !avatar) return
  animator?.rig.resetToBindPose()
  avatar.rotation.set(0, 0, 0)
  avatar.position.y = 0
  disguiseHat = makeHat('pilot')
  wearHat(avatar, disguiseHat, playerGroup)
}
// Phase 4: headphones / the oxygen mask on your head. obj's children are offset from the top of the head
// (its frame faces the avatar's front, +Z).
function wearOnHead(obj) {
  obj.parent?.remove(obj)
  if (!avatar) return false
  animator?.rig.resetToBindPose()
  avatar.rotation.set(0, 0, 0)
  avatar.position.y = 0
  wearHat(avatar, obj, playerGroup)
  return true
}
function applyHat() {
  if (hat) {
    hat.parent?.remove(hat)
    hat = null
  }
  const kind = store.data.hat
  if (!kind || !avatar) return
  animator?.rig.resetToBindPose()
  avatar.rotation.set(0, 0, 0)
  avatar.position.y = 0
  hat = makeHat(kind)
  wearHat(avatar, hat, playerGroup)
}

// The carry-on backpack: one worn on the avatar's back, and a loose copy that rides the
// security tray, sits on the search table and flies back (security.js drives it).
// Rocket game: no bag on the player (the reference has none), so it stays off for good.
const backpack = { worn: makeBackpack(), loose: makeBackpack(), on: false }
backpack.loose.visible = false
scene.add(backpack.loose)
security.setPack({
  mesh: backpack.loose,
  worn: () => backpack.on,
  setWorn() {
    backpack.on = false
    backpack.worn.visible = false
  },
})

function setAvatar(next) {
  if (avatar) playerGroup.remove(avatar)
  disposeAnimator(animator)
  avatar = next
  playerGroup.add(avatar)
  hat = null
  applyHat()
  backpack.worn.parent?.remove(backpack.worn)
  avatar.rotation.set(0, 0, 0)
  avatar.position.y = 0
  wearOnBack(avatar, backpack.worn, playerGroup)
  backpack.worn.visible = backpack.on
  animator = makeAnimator(avatar)
}

setAvatar(buildDefaultCharacter())

async function loadAvatar() {
  const mine = ++generation
  try {
    const group = await loadBaseCharacter()
    if (mine !== generation) return
    const equipped = bloxity.authState.user ? bloxity.getEquippedAvatar() : null
    await attachEquippedAccessories(group, equipped, { skinTextureUrl: bloxity.getSkinTextureUrl() })
    if (mine !== generation) return
    applyProportions(group, bloxity.authState.user ? bloxity.getProportions() : null)
    setAvatar(group)
  } finally {
    if (mine === generation) avatarReady = true
  }
}

let signedIn = null
bloxity.subscribeAuth((s) => {
  const now = !!s.user
  if (now !== signedIn) {
    signedIn = now
    loadAvatar()
  }
})
bloxity.onAvatarChanged(loadAvatar)
bloxity.onProportionsChanged(() => applyProportions(avatar, bloxity.getProportions()))
bloxity.onRespawnRequest(respawn)

// --- Multiplayer + Bloxity platform features ---------------------------------------------------
// Where you are, for who the other passengers see (the cabin is shared by all flights, the city is per destination).
function myScene() {
  const zone = journey?.active() ? journey.zone() : flight?.inCabin() ? 'cabin' : flight?.inCity() ? 'city' : 'airport'
  return { zone, dest: zone === 'city' && journey?.active() ? journey.planetIndex() : queue?.destIndex ?? 0 }
}
// What the others see of you (net.js sends what changed).
setPresenceSource(() => {
  const s = myScene()
  const anim = seatedNow ? 'sit' : security.pose ? 'tpose' : document.body.classList.contains('troll-ko') ? 'ko' : ''
  const fp = flight.presence()
  return {
    pose: { x: owner.x, y: owner.y, z: owner.z, yaw: owner.facing, speed: owner.speed, grounded: animIn.grounded, anim },
    trip: {
      zone: s.zone,
      dest: s.dest,
      line: queue.inLine ? 'checkin' : security.inLine ? 'security' : boarding.inLine ? 'boarding' : '',
      hold: queue.hold || security.hold || boarding.hold || '',
      suitcase: store.data.suitcase,
      hat: fp.hat || store.data.hat || '',
      cls: fp.cls,
      crew: fp.crew,
      vip: store.has('vip'),
      pack: backpack.on,
      bag: suitcase.state === 'follow' && suitcase.root.visible,
    },
  }
})
// Emotes from the portal's emote wheel: played on your avatar and relayed to everyone.
const emote = createEmotePlayer()
bloxity.onEmote((id) => {
  if (id) emote.play(id)
  else emote.stop()
  sendEmote(id)
})
// Chat bubbles over whoever spoke (you or a fellow passenger).
bloxity.onChat((m) => {
  if (m.mine) return crowd.say(owner, m.text, 4)
  const p = remote.find(m.userId, m.username)
  if (p) remote.say(p, m.text)
})
// Ad breaks: the game pauses and goes quiet until the ad ends.
let adBreak = false
bloxity.onAdBreak((on) => {
  adBreak = on
  setAdMute(on)
  if (!on) clock.getDelta() // don't count the ad as game time
})
// Rewarded ad: coins only once the backend has verified the reward token with Bloxity. Without a
// server (offline / dev) a completed ad is trusted.
async function watchAdForCoins() {
  const r = await bloxity.showRewarded(ADS.reward.placement)
  if (r.status !== 'completed') {
    if (r.status !== 'skipped') hud.toast('No ad available right now. Try again later!')
    return false
  }
  let coins = ADS.reward.coins
  if (net.connected) {
    const v = await claimAdReward(r.rewardToken)
    if (!v.ok) {
      hud.toast(v.reason === 'cooldown' ? 'One ad a minute! Try again soon.' : 'That ad reward could not be verified.')
      return false
    }
    coins = v.coins ?? coins
  }
  const p = player.position
  store.addCoins(coins, { x: p.x, y: p.y + 1.6, z: p.z }, true)
  hud.big(`+${coins} COINS!`, 'gold', 1.4)
  sfx('fanfare')
  return true
}
// The results screen ad, a moment after landing at your destination.
function showResultsAd() {
  if (ADS.resultsScreen) setTimeout(() => flight.inCity() && bloxity.showScreenAd('results'), 3500)
}

// --- Modes + keys --------------------------------------------------------------
let firstPerson = false
onModeChanged((mode) => {
  firstPerson = mode === 'player'
})
onKey('KeyV', toggleMode)
onKey('KeyN', () => lighting.toggleDayNight())
onKey('KeyR', respawn)
installTouch({ mode: toggleMode, day: () => lighting.toggleDayNight(), respawn })

// --- Cutscene ---------------------------------------------------------------------
let cutscene = CUTSCENE.enabled ? createCutscene({ camera, exterior, hud, fx, suitcase }) : null
hud.setMode(cutscene ? 'cutscene' : 'play')
player.frozen = !!cutscene
let blend = cutscene ? -1 : 1 // -1 = cutscene running, 0..1 = blending into the chase cam
const blendFrom = { pos: new Vector3(), quat: new Quaternion(), fov: CAMERA.fov }

// Puts the player body somewhere (jobs.js: to the security desk and back) and turns the camera with it.
function placePlayer(spot, facing) {
  resetPlayer(spot, facing)
  syncYawToPlayer()
}

function startGameplay() {
  resetPlayer(SPAWN, SPAWN_FACING)
  syncYawToPlayer()
  player.frozen = false
  hud.setMode('play')
  blend = 0
  if (!cutscene) {
    // Opening: a crane shot high in the lobby that swoops down behind you.
    camera.position.set(SPAWN.x + 7, SPAWN.y + 7.2, SPAWN.z + 3)
    camera.lookAt(SPAWN.x - 1.5, SPAWN.y + 1.5, SPAWN.z - 12)
    camera.fov = 60
  }
  blendFrom.pos.copy(camera.position)
  blendFrom.quat.copy(camera.quaternion)
  blendFrom.fov = camera.fov
  sfx('sparkleUp')
  hud.headline("DON'T MISS YOUR ROCKET!", 'Line up, check in and blast off to a mystery planet!', 'gold', 4)
  fx.sparkle(SPAWN.x, SPAWN.y + 2, SPAWN.z, { count: 40, color: '#7cf0ff', speed: 5, up: 3 })
}
if (!cutscene) startGameplay()

// --- Per-frame helpers ---------------------------------------------------------------
const CARRY = { ArmR1: { x: 0.55, z: -0.1 }, ArmR2: { x: 0.15 } }
const owner = { x: 0, y: 0, z: 0, facing: 0, speed: 0, indoor: false }
let seatedNow = false
const animIn = { grounded: true, speed: 0, verticalVelocity: 0, turn: 0, overlay: null, overlayWeight: 0 }
const focus = new Vector3()
const actors = []
let indoor = 0
let stepDist = 0
let wasGrounded = true
let lastPrompt = null
let wasDirected = false
const lastPos = new Vector3()

function setPrompt(text) {
  if (text === lastPrompt) return
  lastPrompt = text
  hud.prompt(text)
}

// --- Loop -------------------------------------------------------------------
const clock = new Clock()
let shownLoading = true
let readySince = 0

let simTime = 0
renderer.setAnimationLoop(() => {
  let dt = Math.min(clock.getDelta(), 0.1)
  if (slow.k < 1 && performance.now() < slow.until) dt *= slow.k
  else slow.k = 1
  if (!adBreak) tick(dt) // Bloxity ad break: the game pauses
})

function tick(dt, draw = true) {
  simTime += dt
  const t = simTime

  // Seats: stand up on move / jump (before the physics step sees the jump), sit when walked into.
  updateSeating(dt)
  if (blend >= 0) boarding.preUpdate()
  stepPhysics(dt)
  interpolatePlayer()
  const seated = seatRender()
  seatedNow = !!seated

  const inCutscene = cutscene && !cutscene.done
  if (inCutscene) cutscene.update(dt)
  // Ended, or skipped (Skip finishes it from a timer, between ticks).
  if (cutscene?.done && blend < 0) startGameplay()

  // Who drives the avatar: the cutscene actor or the player body.
  if (cutscene && !cutscene.done) {
    const a = cutscene.actor
    playerGroup.visible = a.visible
    playerGroup.position.set(a.x, a.y, a.z)
    playerGroup.rotation.set(0, a.facing, 0)
    owner.speed = a.speed
    animIn.grounded = a.grounded
    animIn.speed = a.speed
    animIn.verticalVelocity = a.vy
    animIn.overlay = a.overlay
    animIn.overlayWeight = a.overlayWeight
  } else {
    const p = player.renderPosition
    playerGroup.visible = !firstPerson && !jobs.hidesPlayer() && !flight.hidesPlayer() // hidden in the cockpit (Be Pilot) / a lavatory / under a blanket
    playerGroup.position.set(p.x, p.y, p.z)
    playerGroup.rotation.set(0, player.facing, 0)
    // lying flat in a First / Business bed
    const bp = flight.bodyPose()
    if (bp) {
      playerGroup.position.set(bp.x, bp.y, bp.z)
      playerGroup.rotation.x = bp.rx
    }
    // riding the centrifuge pod (gym.js)
    const gp = gym.bodyPose()
    if (gp) {
      playerGroup.position.set(gp.x, gp.y, gp.z)
      playerGroup.rotation.y = gp.ry
    }
    // slipped in a puddle: on your back (belly.js)
    if (!bp && !gp && belly.look.tilt) playerGroup.rotation.x = belly.look.tilt
    owner.speed = Math.hypot(player.velocity.x, player.velocity.z)
    animIn.grounded = player.grounded
    animIn.speed = owner.speed
    animIn.verticalVelocity = player.velocity.y
    animIn.overlay = null
    animIn.overlayWeight = 0
    // standing photo poses / peekaboo in the aisle (flight.js); training poses + the treadmill run (gym.js)
    const sp = flight.standPose() ?? gym.pose()
    if (sp) {
      animIn.overlay = sp
      animIn.overlayWeight = 1
    }
    const ga = gym.anim()
    if (ga) {
      animIn.speed = ga.speed
      animIn.grounded = true
    }
  }
  // a full belly / weight: rounder, with a jiggle (belly.js)
  playerGroup.scale.set(belly.look.sx, belly.look.sy, belly.look.sx)
  owner.x = playerGroup.position.x
  owner.y = playerGroup.position.y
  owner.z = playerGroup.position.z
  owner.facing = playerGroup.rotation.y
  owner.indoor = indoor > 0.5
  if (seated && !(cutscene && !cutscene.done)) {
    animIn.overlay = canteen.pose() ?? gym.pose() ?? flight.pose() ?? SIT // eating (canteen / on board), the G-chair, the seatbelt
    animIn.overlayWeight = 1
    animIn.speed = 0
    animIn.grounded = true
  } else if (security.pose) {
    animIn.overlay = security.pose
    animIn.overlayWeight = 1
  } else if (!animIn.overlay && suitcase.state === 'follow' && suitcase.root.visible) {
    animIn.overlay = CARRY
    animIn.overlayWeight = Math.min(1, owner.speed / 2.5)
  }
  animator?.update(dt, animIn)
  // Bloxity emote on top of the pose; moving (or sitting down) stops it.
  if (emote.apply(avatar, animator, dt, seated || security.pose ? 99 : owner.speed + (animIn.grounded ? 0 : 99))) sendEmote('')
  suitcase.update(dt, owner)
  suitcase.root.visible = false // no suitcases at a spaceport
  if (seated) seatCamera() // the avatar is placed; the camera may orbit another point (cabin aisle)

  // Footsteps + landing thump from the avatar's real motion.
  const moved = Math.hypot(owner.x - lastPos.x, owner.z - lastPos.z)
  lastPos.set(owner.x, owner.y, owner.z)
  if (playerGroup.visible && animIn.grounded && moved < 2) {
    stepDist += moved
    const stride = 0.55 + owner.speed * 0.11
    if (stepDist > stride && owner.speed > 0.8) {
      stepDist = 0 // footstep noise removed (it sounded like wind while moving)
    }
  }
  if (animIn.grounded && !wasGrounded && blend >= 0) {
    sfx('land', { vol: 0.35 })
    fx.puff(owner.x, owner.y + 0.05, owner.z, { count: 5, size: 0.3, alpha: 0.3, life: 0.6 })
  }
  wasGrounded = animIn.grounded

  // Fellow passengers (before the lines, which give them their places).
  remote.update(dt, camera)
  sendPresence(dt)
  // Online the server keeps the lines' order: tell it which one you stand in (it hands out tickets).
  const inLine = queue.inLine ? 'checkin' : security.inLine ? 'security' : boarding.inLine ? 'boarding' : ''
  wantLine(inLine)
  // No input for a minute: the server lets the others go ahead until you're back.
  const idleNow = !!inLine && meIdle()
  if (idleNow && !idleToast) hud.toast('Still there? Move or tap to keep your turn')
  idleToast = idleNow

  // Gameplay systems.
  if (blend >= 0) {
    queue.update(dt, t)
    powers.update(dt, t)
    jobs.update(dt) // Be Security / Be Pilot (before the camera: the jet moves; before tools: they may pin passengers)
    // Camera: a gate / flight cutscene drives it; otherwise the chase cam, blended in after a cutscene.
    journey.update(dt)
    const directed = jobs.camera(camera) || boarding.camera(camera) || journey.camera(camera) || flight.camera(camera, dt) || canteen.camera(camera, dt)
    if (directed) {
      wasDirected = true
      updateCamera(chaseCam, dt)
    } else if (wasDirected) {
      wasDirected = false
      blend = 0
      blendFrom.pos.copy(camera.position)
      blendFrom.quat.copy(camera.quaternion)
      blendFrom.fov = camera.fov
      updateCamera(chaseCam, dt)
    } else updateCamera(blend < 1 ? chaseCam : camera, dt)
    if (blend < 1 && !directed) {
      blend = Math.min(1, blend + dt / CUTSCENE.blendOut)
      const e = blend * blend * (3 - 2 * blend)
      camera.position.lerpVectors(blendFrom.pos, chaseCam.position, e)
      camera.quaternion.slerpQuaternions(blendFrom.quat, chaseCam.quaternion, e)
      camera.fov = blendFrom.fov + (chaseCam.fov - blendFrom.fov) * e
      camera.updateProjectionMatrix()
    }
    // Warp speed widens the view.
    if (journey.fov.add > 0.01 && !directed) {
      camera.fov += journey.fov.add
      camera.updateProjectionMatrix()
    }
    // Prompts + markers follow where you are and what you're doing.
    const free = queue.mode === 'free' && !flight.active && !journey.active()
    interior.doorMarker.visible = false
    interior.queueMarker.visible = false
    lobby.lineUp.setVisible(free)
    if (!journey.active() || journey.inLobby()) {
      lobbyInteractions()
      lobbySeats()
      canteen.update(dt)
      gym.update(dt)
    }
    belly.update(dt, { show: canteen.inside || gym.inside })
    updateLastCall(dt)
    alienScan(dt)
    refreshBoards(dt)
    store.addPlay(dt / 60)
    const sp = flight.active || journey.active() ? { prompt: null, hint: null } : boarding.prompts() ?? (queue.mode === 'checked' ? security.prompts() : null)
    if (sp) setPrompt(seated ? null : sp.prompt)
    else if (!free || canteen.inside || gym.inside) setPrompt(null)
    else setPrompt('Line up for the rocket!')
    hud.hint(sp?.hint ?? null)
    // Skipping a step (security before check-in, the lanes before your turn, the gates before security)
    // is stopped by the checkpoint guards + barriers (guards.js, updated below).
  } else {
    interior.doorMarker.visible = false
    interior.queueMarker.visible = false
  }

  // Indoor / outdoor ambience.
  const inHall = flight.indoor() || inGateArea(owner.x, owner.z) || inLounge(owner.x, owner.z) || (!flight.inCity() && ((owner.z < AIRPORT.facadeZ - 0.5 && owner.x > AIRPORT.hall.x0 && owner.x < SECURITY.hall.x1) || inWaitingRoom(owner.x, owner.z))) ? 1 : 0
  const nextIndoor = indoor + (inHall - indoor) * Math.min(1, dt * 2)
  if (Math.abs(nextIndoor - indoor) > 0.01 || (inHall && indoor < 0.99) || (!inHall && indoor > 0.01)) setIndoor(nextIndoor)
  indoor = nextIndoor
  updateAmbience(dt)

  // World life.
  actors.length = 0
  actors.push(owner)
  queue.actors(actors)
  security.actors(actors)
  remote.actors(actors)
  if (blend >= 0) security.update(dt, t, camera)
  if (blend >= 0 && !journey.active()) boarding.update(dt, t, camera)
  if (blend >= 0) guards.update(dt, t, camera) // checkpoint guards + barriers: no skipping a step
  if (blend >= 0) flight.update(dt)
  if (blend >= 0) tools.update(dt) // pins NPCs, so before crowd.update
  if (blend >= 0) lineBlockers.update(lineSources) // after the lines (and pinned NPCs) moved
  trolls.update(dt, t)
  secHall.update(dt, t)
  crowd.update(dt, camera)
  exterior.update(dt, t, { actors, camera })
  interior.update(dt, t)
  lobby.update(dt, t, actors)
  site.update(dt, t)
  fx.setViewport(viewH, camera)
  fx.update(dt)

  // Shadows follow what the camera is looking at (the player in gameplay).
  if (blend >= 0) focus.copy(jobs.focus() ?? playerGroup.position)
  else camera.getWorldDirection(focus).multiplyScalar(14).add(camera.position)
  lighting.update(dt, focus)
  trolls.late(camera, dt) // camera shake
  if (draw) postfx.render()

  if (shownLoading) {
    readySince += dt
    if (avatarReady || readySince > 5) {
      shownLoading = false
      bloxity.notifyFirstFrame()
    }
  }
}

window.addEventListener('beforeunload', bloxity.teardown)

if (import.meta.env.DEV) {
  const teleport = (x, y, z, facing = player.facing) => {
    resetPlayer({ x, y, z }, facing)
    syncYawToPlayer()
  }
  // advance(seconds): steps the game manually (for testing when the tab is not painting).
  const advance = (seconds, step = 1 / 30) => {
    for (let k = 0; k < seconds / step - 1; k++) tick(step, false)
    tick(step, true)
  }
  window.__game = { belly, canteen, gym, rooms, slowMo, journey, lobby, site, capsule, space, planetSurface, music, advance, remote, player, scene, renderer, camera, postfx, bodies: bodyCount, toggleMode, teleport, queue, security, crowd, store, hud, powers, tools, jobs, trolls, net, boarding, flight, gates, cabin, city, guards, seating, standUp, setCameraYaw, get cutscene() { return cutscene } }
}
