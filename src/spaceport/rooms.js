// The Canteen (west of the waiting room) and the Training Room (east), built through the doorways in the
// waiting room's side walls (ROOMS.door). Geometry only: canteen.js / gym.js run them.
// Static parts are baked (one mesh per material); the moving parts (treadmill belts, the punching bag,
// the centrifuge arm, the G-chair, signs that repaint) stay separate and are returned.
import { BoxGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry } from 'three'
import { AIRPORT, CANTEEN, GYM, ROOMS } from '../config.js'
import { bake } from '../bake.js'
import { lathe, pole, rbox, roundSlab } from '../detail.js'
import { fontReady, label, neon, solidBox, solidPole, std } from '../propkit.js'
import { toTexture } from '../textures.js'

const Y = AIRPORT.walkY
const FONT = 'Fredoka, "Arial Rounded MT Bold", Arial, sans-serif'
const deg = (d) => (d * Math.PI) / 180

function add(parent, geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.order = 'YXZ'
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}
function canvas(w, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
function canvasTex(c) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// Wall skin: one 4 m wide x 8 m tall strip (base band, wall colour, trim line, lighter top).
function paintWall(R) {
  const c = canvas(128, 256)
  const ctx = c.getContext('2d')
  const k = 256 / R.h
  ctx.fillStyle = R.wall
  ctx.fillRect(0, 0, 128, 256)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  ctx.fillRect(0, 0, 128, 256 - 5 * k)
  ctx.fillStyle = R.band
  ctx.fillRect(0, 256 - 1.3 * k, 128, 1.3 * k)
  ctx.fillStyle = R.trim
  ctx.fillRect(0, 256 - 1.45 * k, 128, 0.15 * k)
  ctx.fillRect(0, 256 - 5.05 * k, 128, 0.1 * k)
  ctx.fillStyle = 'rgba(0,0,0,0.08)'
  for (let x = 0; x < 128; x += 32) ctx.fillRect(x, 0, 2, 256 - 1.45 * k)
  return c
}
// Canteen floor: cream + peach checkers. Gym: rubber tiles with yellow seams.
function paintFloor(a, b, seam = null) {
  const c = canvas(128)
  const ctx = c.getContext('2d')
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    ctx.fillStyle = (i + j) % 2 ? a : b
    ctx.fillRect(i * 64, j * 64, 64, 64)
  }
  if (seam) {
    ctx.strokeStyle = seam
    ctx.lineWidth = 3
    ctx.strokeRect(1.5, 1.5, 125, 125)
    ctx.beginPath()
    ctx.moveTo(64, 0)
    ctx.lineTo(64, 128)
    ctx.moveTo(0, 64)
    ctx.lineTo(128, 64)
    ctx.stroke()
  }
  return c
}
// Menu board: dishes + prices for one station.
function paintMenu(title, items, color) {
  const c = canvas(512, 384)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#1d1a2e'
  rrect(ctx, 0, 0, 512, 384, 28)
  ctx.fill()
  ctx.strokeStyle = color
  ctx.lineWidth = 10
  rrect(ctx, 8, 8, 496, 368, 22)
  ctx.stroke()
  ctx.fillStyle = color
  ctx.font = `700 60px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText(title, 256, 76)
  ctx.font = `600 32px ${FONT}`
  items.slice(0, 4).forEach((it, i) => {
    const y = 140 + i * 62
    ctx.textAlign = 'left'
    ctx.fillStyle = CANTEEN.rarities[it.rarity].color
    ctx.fillText(it.name, 36, y)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#ffd84a'
    ctx.fillText(`${it.price}c`, 476, y)
  })
  return c
}
// Puke splat (puddles, belly.js uses the same painter).
export function paintSplat(seed = 1) {
  const c = canvas(128)
  const ctx = c.getContext('2d')
  let s = seed
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(64, 64, 34, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2
    const d = 26 + rnd() * 26
    ctx.beginPath()
    ctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 6 + rnd() * 12, 0, Math.PI * 2)
    ctx.fill()
  }
  // chunks (darker)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  for (let i = 0; i < 10; i++) {
    ctx.beginPath()
    ctx.arc(40 + rnd() * 48, 40 + rnd() * 48, 3 + rnd() * 4, 0, Math.PI * 2)
    ctx.fill()
  }
  return c
}

// A live canvas sign (scanner, trophy wall, contest board): draw(ctx, w, h) then .refresh().
function liveSign(parent, w, h, px, x, y, z, ry, draw) {
  const c = canvas(px, Math.round((px * h) / w))
  const ctx = c.getContext('2d')
  const tex = canvasTex(c)
  const mat = new MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0.8, roughness: 0.4 })
  const m = add(parent, new PlaneGeometry(w, h), mat, x, y, z, ry)
  const api = {
    mesh: m,
    refresh(...args) {
      ctx.clearRect(0, 0, c.width, c.height)
      draw(ctx, c.width, c.height, ...args)
      tex.needsUpdate = true
    },
  }
  fontReady.then(() => api.refresh())
  return api
}

// --- The shell: floor, ceiling, four walls (the doorway side shares the waiting room's wall) ----------
function shell(S, R, doorWall, M) {
  const W = R.x1 - R.x0
  const D = R.z1 - R.z0
  const cx = (R.x0 + R.x1) / 2
  const cz = (R.z0 + R.z1) / 2
  const top = Y + R.h
  const tiled = (w, d, tile) => {
    const g = new PlaneGeometry(w, d)
    const p = g.attributes.position
    const uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile)
    return g
  }
  add(S, tiled(W, D, 2.4).rotateX(-Math.PI / 2), M.floor, cx, Y + 0.012, cz)
  solidBox(W / 2 + 0.3, 0.3, D / 2 + 0.3, cx, Y - 0.3, cz)
  add(S, tiled(W, D, 4).rotateX(Math.PI / 2), M.ceiling, cx, top - 0.02, cz)
  // inner skins (u along the wall, v up)
  const quad = (wall, a0, a1, y0, y1) => {
    const g = new PlaneGeometry(a1 - a0, y1 - y0)
    const am = (a0 + a1) / 2
    const ym = (y0 + y1) / 2
    const o = 0.05
    if (wall === 'W') g.rotateY(Math.PI / 2).translate(R.x0 + o, ym, am)
    else if (wall === 'E') g.rotateY(-Math.PI / 2).translate(R.x1 - o, ym, am)
    else if (wall === 'N') g.translate(am, ym, R.z0 + o)
    else g.rotateY(Math.PI).translate(am, ym, R.z1 - o)
    const p = g.attributes.position
    const uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const u = wall === 'N' ? p.getX(i) : wall === 'S' ? -p.getX(i) : wall === 'W' ? -p.getZ(i) : p.getZ(i)
      uv.setXY(i, u / 4, (p.getY(i) - Y) / R.h)
    }
    add(S, g, M.wall)
  }
  const SD = ROOMS.door
  for (const w of ['W', 'E']) {
    if (w === doorWall) {
      quad(w, R.z0, SD.z - SD.half, Y, top)
      quad(w, SD.z + SD.half, R.z1, Y, top)
      quad(w, SD.z - SD.half, SD.z + SD.half, Y + SD.h, top)
    } else quad(w, R.z0, R.z1, Y, top)
  }
  quad('N', R.x0, R.x1, Y, top)
  quad('S', R.x0, R.x1, Y, top)
  // outer walls + roof (the doorway wall is the waiting room's)
  const T = 0.3
  const box = (w, h, d, x, y, z) => {
    add(S, new BoxGeometry(w, h, d), M.outer, x, y, z)
    solidBox(w / 2, h / 2, d / 2, x, y, z)
  }
  const farX = doorWall === 'E' ? R.x0 - T / 2 : R.x1 + T / 2
  box(T, top + T, D + 2 * T, farX, (top + T) / 2, cz)
  box(W + T, top + T, T, cx, (top + T) / 2, R.z0 - T / 2)
  box(W + T, top + T, T, cx, (top + T) / 2, R.z1 + T / 2)
  box(W + 2 * T, T, D + 2 * T, cx, top + T / 2, cz)
  // ceiling light strips + a trim beam round the walls
  for (let x = R.x0 + 3.5; x < R.x1 - 2; x += 5.5) {
    for (const z of [R.z0 + 4.5, cz + 2, R.z1 - 3.5]) {
      add(S, rbox(3.2, 0.14, 0.6, 0.05, 1), M.white, x, top - 0.12, z)
      add(S, new BoxGeometry(2.9, 0.03, 0.42), M.light, x, top - 0.2, z)
    }
  }
  for (const z of [R.z0 + 0.25, R.z1 - 0.25]) add(S, rbox(W, 0.4, 0.3, 0.05, 1), M.trim, cx, Y + 5.2, z)
  return { cx, cz, top }
}

// --- Gym equipment ------------------------------------------------------------------------------------
function beltTexture() {
  const c = canvas(64, 256)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#1c1f2a'
  ctx.fillRect(0, 0, 64, 256)
  ctx.fillStyle = '#2d3242'
  for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 64, 6)
  const t = toTexture(c, { srgb: true, anisotropy: 4 })
  return t
}

export function buildRooms(scene) {
  const C = ROOMS.canteen
  const G = ROOMS.gym
  const S = new Group() // static, baked
  const dyn = new Group() // moving parts
  scene.add(dyn)
  const wallTex = (R) => toTexture(paintWall(R), { srgb: true, anisotropy: 4 })
  const floorTex = (a, b, seam) => toTexture(paintFloor(a, b, seam), { srgb: true, anisotropy: 4 })
  const skin = (t, k = 0.25) => std('#ffffff', { map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: k, roughness: 0.75 })
  const M = {
    white: std('#f4f5fb', { roughness: 0.4 }),
    chrome: std('#e3e8f0', { roughness: 0.15, metalness: 1 }),
    steel: std('#8a93a6', { roughness: 0.3, metalness: 0.8 }),
    black: std('#1b1d26', { roughness: 0.4, metalness: 0.2 }),
    rubber: std('#2a2d38', { roughness: 0.9 }),
    wood: std('#c08a52', { roughness: 0.6 }),
    light: neon('#fff6e8', 2.2),
    glass: new MeshStandardMaterial({ color: '#dff2ff', roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }),
    red: std('#ff4a3a', { roughness: 0.45 }),
    yellow: std('#ffd21f', { roughness: 0.45 }),
    blue: std('#2b5cff', { roughness: 0.4 }),
    pink: std('#ff6ac1', { roughness: 0.45 }),
    green: std('#3dd65a', { roughness: 0.45 }),
    leaf: std('#3faa3c', { roughness: 0.8, flatShading: true }),
    pot: std('#ffffff', { roughness: 0.5 }),
  }
  const MC = {
    ...M,
    floor: skin(floorTex('#fff1d6', '#ffd9b0'), 0.18),
    wall: skin(wallTex(C)),
    ceiling: std('#ffe9cf', { roughness: 0.9 }),
    outer: std('#f2a27a', { roughness: 0.7 }),
    trim: std(C.band, { roughness: 0.5 }),
  }
  const MG = {
    ...M,
    floor: skin(floorTex('#363b52', '#2f3447', '#ffd21f'), 0.12),
    wall: skin(wallTex(G)),
    ceiling: std('#262a3c', { roughness: 0.9 }),
    outer: std('#4a5ad8', { roughness: 0.7 }),
    trim: std(G.band, { roughness: 0.5 }),
  }

  // ======================================== CANTEEN ========================================
  shell(S, C, 'E', MC)
  const canteen = { tables: [], seats: [], stations: [], signs: {} }
  // Serving counter along the north wall: glass sneeze guard, heat lamps, trays of food (decor).
  {
    const z = C.z0 + 2.0
    const x0 = C.x0 + 2.6
    const x1 = C.x1 - 2.2
    const w = x1 - x0
    const xm = (x0 + x1) / 2
    add(S, rbox(w, 1.05, 1.3, 0.06, 1), M.white, xm, Y + 0.525, z)
    add(S, new BoxGeometry(w + 0.02, 0.22, 0.02), MC.trim, xm, Y + 0.75, z + 0.66)
    add(S, roundSlab(w + 0.2, 1.5, 0.08, 0.12, 0.02), M.steel, xm, Y + 1.09, z)
    add(S, new BoxGeometry(w, 0.6, 0.03), M.glass, xm, Y + 1.5, z + 0.45)
    for (let x = x0 + 0.4; x <= x1; x += 2.6) add(S, new CylinderGeometry(0.03, 0.03, 0.7, 6), M.chrome, x, Y + 1.45, z + 0.45)
    solidBox(w / 2, 0.6, 0.7, xm, Y + 0.6, z)
    // back counter + shelves + menu boards
    add(S, rbox(w, 1.0, 0.7, 0.05, 1), M.steel, xm, Y + 0.5, C.z0 + 0.4)
    solidBox(w / 2, 0.5, 0.35, xm, Y + 0.5, C.z0 + 0.4)
    const trayCols = ['#e3a04a', '#d2412a', '#7ac943', '#f1c75a', '#ff8a6a', '#c98a4a', '#ffd6e8', '#4a2414']
    let k = 0
    for (let x = x0 + 0.7; x < x1 - 0.3; x += 0.95) {
      add(S, rbox(0.7, 0.08, 0.45, 0.02, 1), M.chrome, x, Y + 1.16, z - 0.1)
      add(S, new SphereGeometry(0.2, 10, 7).scale(1.4, 0.45, 0.9), std(trayCols[k++ % trayCols.length], { roughness: 0.5 }), x, Y + 1.26, z - 0.1)
      add(S, new BoxGeometry(0.34, 0.05, 0.14), neon('#ff9d2e', 2.5), x, Y + 2.25, z - 0.1) // heat lamp glow
      add(S, new CylinderGeometry(0.01, 0.01, C.h - 2.2, 4), M.black, x, Y + 2.25 + (C.h - 2.2) / 2, z - 0.1)
    }
    for (const st of CANTEEN.stations) {
      const items = CANTEEN.menu.filter((m) => m.station === st.id)
      add(S, new PlaneGeometry(3.4, 2.55), new MeshStandardMaterial({ map: canvasTex(paintMenu(st.name, items, st.color)), emissive: '#ffffff', emissiveIntensity: 0.45, roughness: 0.5 }), st.x, Y + 4.1, C.z0 + 0.08)
      // the order pad in front of the counter
      add(S, new RingGeometry(0.9, 1.15, 32).rotateX(-Math.PI / 2), neon(st.color, 2.4), st.x, Y + 0.03, st.z + 1.6)
      add(S, new CircleGeometry(0.9, 32).rotateX(-Math.PI / 2), std(st.color, { emissive: st.color, emissiveIntensity: 0.25, transparent: true, opacity: 0.35 }), st.x, Y + 0.025, st.z + 1.6)
      const tag = label(st.name, 0.7, { color: '#ffffff', outline: st.color })
      tag.position.set(st.x, Y + 2.9, z + 0.6)
      dyn.add(tag)
      canteen.stations.push({ ...st, pad: { x: st.x, z: st.z + 1.6 }, chef: { x: st.x, z: C.z0 + 1.15 } })
    }
  }
  // Round tables with four stools each (walk into a stool to sit; ordering walks you to one).
  {
    const topG = new CylinderGeometry(1.0, 1.0, 0.08, 28)
    const rimG = new TorusGeometry(1.0, 0.04, 6, 28).rotateX(Math.PI / 2)
    const stemG = pole(0.08, 0, 0.78, 10)
    const footG = new CylinderGeometry(0.45, 0.5, 0.06, 18)
    const stoolG = new CylinderGeometry(0.3, 0.3, 0.12, 16)
    const stoolLegG = pole(0.05, 0, 0.5, 8)
    const cols = [M.red, M.yellow, M.blue, M.pink, M.green]
    CANTEEN.tables.forEach(([tx, tz], i) => {
      add(S, topG, M.white, tx, Y + 0.82, tz)
      add(S, rimG, cols[i % cols.length], tx, Y + 0.82, tz)
      add(S, stemG, M.chrome, tx, Y, tz)
      add(S, footG, M.chrome, tx, Y + 0.03, tz)
      solidPole(0.95, Y + 0.86, tx, tz)
      const table = { x: tx, z: tz, y: Y + 0.86, seats: [] }
      for (let s = 0; s < 4; s++) {
        const a = s * (Math.PI / 2) + Math.PI / 4
        const sx = tx + Math.sin(a) * CANTEEN.stoolR
        const sz = tz + Math.cos(a) * CANTEEN.stoolR
        add(S, stoolG, cols[(i + s) % cols.length], sx, Y + 0.56, sz)
        add(S, stoolLegG, M.chrome, sx, Y, sz)
        const yaw = Math.atan2(tx - sx, tz - sz)
        const seat = {
          table,
          seat: { x: sx, y: Y + 0.58, z: sz, yaw },
          stand: { x: tx + Math.sin(a) * (CANTEEN.stoolR + 0.95), y: Y, z: tz + Math.cos(a) * (CANTEEN.stoolR + 0.95) },
          plate: { x: tx + Math.sin(a) * 0.5, y: Y + 0.87, z: tz + Math.cos(a) * 0.5 },
        }
        table.seats.push(seat)
        canteen.seats.push(seat)
      }
      canteen.tables.push(table)
    })
  }
  // Soda fountain (west wall).
  {
    const d = CANTEEN.drinks
    const g = new Group()
    g.position.set(d.x, Y, d.z)
    S.add(g)
    add(g, rbox(1.3, 2.3, 2.6, 0.08, 1), std('#1f6dff', { roughness: 0.35 }), -0.15, 1.15, 0)
    add(g, new PlaneGeometry(2.2, 0.9), neon('#7fe0ff', 1.6), 0.51, 1.85, 0, Math.PI / 2)
    for (let i = 0; i < 4; i++) {
      add(g, rbox(0.18, 0.22, 0.18, 0.03, 1), M.chrome, 0.6, 1.25, -0.9 + i * 0.6)
      add(g, new SphereGeometry(0.12, 10, 8), std(['#5a2a14', '#bfe9ff', '#c03a8a', '#ff7a3a'][i], { roughness: 0.2 }), 0.62, 1.55, -0.9 + i * 0.6)
    }
    add(g, rbox(0.4, 0.08, 2.6, 0.02, 1), M.steel, 0.62, 0.85, 0)
    solidBox(0.75, 1.15, 1.3, d.x - 0.15, Y + 1.15, d.z)
    const tag = label('SODA FOUNTAIN', 0.55, { color: '#ffffff', outline: '#1f6dff' })
    tag.position.set(d.x + 0.4, Y + 2.95, d.z)
    dyn.add(tag)
    add(S, new RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2), neon(d.color, 2.4), d.x + 1.9, Y + 0.03, d.z)
    canteen.drinks = { ...d, pad: { x: d.x + 1.9, z: d.z } }
  }
  // Puke-O-Matic (puke colour vending machine).
  {
    const p = CANTEEN.pukeOMatic
    add(S, rbox(1.2, 2.4, 1.6, 0.08, 1), std('#5ac83a', { roughness: 0.35 }), p.x, Y + 1.2, p.z)
    add(S, new PlaneGeometry(1.2, 1.3), neon('#c6ff7a', 1.3), p.x + 0.61, Y + 1.5, p.z, Math.PI / 2)
    for (let i = 0; i < 6; i++) add(S, new SphereGeometry(0.1, 8, 6), neon(BELLY_SWATCH[i], 2.2), p.x + 0.66, Y + 1.2 + Math.floor(i / 3) * 0.45, p.z - 0.35 + (i % 3) * 0.35)
    solidBox(0.6, 1.2, 0.8, p.x, Y + 1.2, p.z)
    const tag = label('PUKE-O-MATIC', 0.5, { color: '#ffffff', outline: '#2f8a1a' })
    tag.position.set(p.x + 0.4, Y + 2.85, p.z)
    dyn.add(tag)
    add(S, new RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2), neon('#7cff6b', 2.4), p.x + 1.8, Y + 0.03, p.z)
    canteen.pukeOMatic = { ...p, pad: { x: p.x + 1.8, z: p.z } }
  }
  // Eating contest stage (south wall): platform, long table, 4 seats facing the room, banner, scoreboard.
  {
    const E = CANTEEN.contest
    const w = 12
    add(S, rbox(w + 1, 0.4, 3.2, 0.06, 1), MC.trim, E.x, Y + 0.2, E.z + 0.6)
    solidBox((w + 1) / 2, 0.2, 1.6, E.x, Y + 0.2, E.z + 0.6)
    add(S, rbox(w - 2, 0.12, 1.0, 0.04, 1), M.white, E.x, Y + 1.25, E.z - 0.1)
    add(S, new BoxGeometry(w - 2, 0.7, 0.04), std('#ff4a3a', { roughness: 0.6 }), E.x, Y + 0.85, E.z - 0.62)
    for (const s of [-1, 1]) add(S, rbox(0.12, 0.85, 0.9, 0.02, 1), M.chrome, E.x + s * (w / 2 - 1.2), Y + 0.83, E.z - 0.1)
    solidBox((w - 2) / 2, 0.65, 0.55, E.x, Y + 0.65, E.z - 0.1)
    const seats = []
    for (let i = 0; i < E.seats; i++) {
      const x = E.x + (i - (E.seats - 1) / 2) * 2.3
      add(S, rbox(0.7, 0.12, 0.7, 0.04, 1), i === 1 ? M.yellow : M.blue, x, Y + 0.95, E.z + 0.75)
      add(S, rbox(0.7, 0.8, 0.12, 0.04, 1), i === 1 ? M.yellow : M.blue, x, Y + 1.4, E.z + 1.15)
      seats.push({ seat: { x, y: Y + 1.0, z: E.z + 0.75, yaw: Math.PI }, stand: { x, y: Y + 0.4, z: E.z - 1.3 }, plate: { x, y: Y + 1.32, z: E.z - 0.15 } })
    }
    const banner = label('EATING CONTEST', 1.0, { color: '#ffd84a', outline: '#a0201a' })
    banner.position.set(E.x, Y + 4.9, E.z - 0.6)
    dyn.add(banner)
    canteen.contest = {
      ...E,
      seats,
      pad: { x: E.x, z: E.z - 2.6 },
      board: liveSign(S, 4.4, 1.6, 512, E.x, Y + 3.2, C.z1 - 0.1, Math.PI, (ctx, W, H, rows = null, t = '') => {
        ctx.fillStyle = '#1d1a2e'
        rrect(ctx, 0, 0, W, H, 24)
        ctx.fill()
        ctx.fillStyle = '#ffd84a'
        ctx.textAlign = 'center'
        ctx.font = `700 42px ${FONT}`
        ctx.fillText(rows ? `TIME ${t}` : `JOIN: ${E.fee} coins · WIN ${E.prize[0]}!`, W / 2, 50)
        ctx.font = `600 30px ${FONT}`
        ;(rows ?? []).forEach((r, i) => {
          ctx.fillStyle = r.me ? '#7cff6b' : '#ffffff'
          ctx.fillText(`${r.name}: ${r.bites}`, (W / 4) * ((i % 2) * 2 + 1), 110 + Math.floor(i / 2) * 44)
        })
      }),
    }
    add(S, new RingGeometry(0.9, 1.15, 32).rotateX(-Math.PI / 2), neon('#ffd84a', 2.4), E.x, Y + 0.03, E.z - 2.6)
  }
  // Potted plants + a sign over the doorway.
  const plant = (x, z) => {
    add(S, lathe([[0, 0], [0.3, 0], [0.4, 0.6], [0.44, 0.62], [0.44, 0.7], [0, 0.7]], 12), M.pot, x, Y, z)
    for (let k = 0; k < 7; k++) add(S, new SphereGeometry(0.32, 7, 5).scale(0.7, 1.4, 0.7), M.leaf, x + Math.sin(k * 0.9) * 0.18, Y + 1.0 + (k % 3) * 0.2, z + Math.cos(k * 0.9) * 0.18, 0, k * 0.3)
    solidPole(0.45, Y + 0.7, x, z)
  }
  for (const [x, z] of [[C.x1 - 1.0, C.z0 + 3.4], [C.x0 + 1.0, C.z1 - 1.0], [C.x1 - 1.0, C.z1 - 1.0]]) plant(x, z)
  {
    const s1 = label('🍔 CANTEEN', 0.8, { color: '#ffffff', outline: '#e0563a' })
    s1.position.set(-14.6, Y + ROOMS.door.h + 0.9, ROOMS.door.z)
    dyn.add(s1)
    const s2 = label('🏋️ TRAINING ROOM', 0.8, { color: '#ffffff', outline: '#2b3cff' })
    s2.position.set(14.6, Y + ROOMS.door.h + 0.9, ROOMS.door.z)
    dyn.add(s2)
  }

  // ======================================== TRAINING ROOM ========================================
  shell(S, G, 'W', MG)
  const gym = { stations: {} }
  const belt = beltTexture()
  belt.wrapS = belt.wrapT = 1000 // RepeatWrapping
  const beltMat = std('#ffffff', { map: belt, roughness: 0.9 })
  // wall mirrors (glossy dark glass panels) along the north wall
  for (let x = G.x0 + 3; x < G.x1 - 2; x += 4.2) add(S, new PlaneGeometry(3.6, 3.2), std('#9fb8d6', { roughness: 0.02, metalness: 1 }), x, Y + 2.6, G.z0 + 0.07)
  const pad = (st, x, z, owned) => {
    const ring = add(dyn, new RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2), neon(owned ? '#7cff6b' : '#ffd21f', 2.4), x, Y + 0.035, z)
    const tag = label(`${st.icon} ${st.name}`, 0.42, { color: '#ffffff', outline: '#14183a' })
    tag.position.set(x, Y + 3.1, z)
    dyn.add(tag)
    const price = label(st.price ? `🔒 ${st.price} coins` : 'FREE', 0.36, { color: '#ffd84a', outline: '#14183a' })
    price.position.set(x, Y + 2.65, z)
    dyn.add(price)
    return { ring, tag, price }
  }
  const station = (st, build) => {
    const o = { ...st, root: new Group(), pad: { x: st.x, z: st.z + 1.9 } }
    o.root.position.set(st.x, Y, st.z)
    dyn.add(o.root)
    build(o)
    o.marks = pad(st, o.pad.x, o.pad.z, false)
    gym.stations[st.id] = o
    return o
  }
  const def = Object.fromEntries(GYM.stations.map((s) => [s.id, s]))
  // Dumbbells: a rack of coloured dumbbells + a bench; one dumbbell is the player's (gym.js moves it).
  station(def.dumbbell, (o) => {
    const r = o.root
    add(r, rbox(2.6, 0.08, 0.6, 0.02, 1), M.steel, 0, 0.9, -0.6)
    add(r, rbox(2.6, 0.08, 0.6, 0.02, 1), M.steel, 0, 0.45, -0.6)
    for (const s of [-1, 1]) add(r, rbox(0.08, 1.0, 0.6, 0.02, 1), M.black, s * 1.3, 0.5, -0.6)
    const cols = ['#ff4a3a', '#ffd21f', '#2b5cff', '#3dd65a', '#ff6ac1']
    for (let i = 0; i < 5; i++) {
      for (const y of [0.98, 0.53]) {
        const dg = new Group()
        dg.position.set(-1.0 + i * 0.5, y + 0.1, -0.6)
        add(dg, new CylinderGeometry(0.03, 0.03, 0.32, 8).rotateZ(Math.PI / 2), M.chrome)
        for (const s of [-1, 1]) add(dg, new CylinderGeometry(0.09, 0.09, 0.08, 12).rotateZ(Math.PI / 2), std(cols[i]), s * 0.15, 0, 0)
        r.add(dg)
      }
    }
    solidBox(1.35, 0.55, 0.35, o.x, Y + 0.55, o.z - 0.6)
    // the one in your hand
    const db = new Group()
    add(db, new CylinderGeometry(0.035, 0.035, 0.36, 8).rotateZ(Math.PI / 2), M.chrome)
    for (const s of [-1, 1]) add(db, new CylinderGeometry(0.12, 0.12, 0.1, 12).rotateZ(Math.PI / 2), M.red, s * 0.17, 0, 0)
    db.visible = false
    dyn.add(db)
    o.held = db
  })
  // Treadmill (and its legendary twin with rocket engines).
  const treadmill = (o, rocket) => {
    const r = o.root
    r.rotation.y = 0
    add(r, rbox(1.3, 0.25, 2.6, 0.06, 1), rocket ? M.red : M.black, 0, 0.12, 0.9)
    const bm = rocket ? std('#ffffff', { map: Object.assign(belt.clone(), { needsUpdate: true }), roughness: 0.9 }) : beltMat
    const beltM = add(r, new PlaneGeometry(1.0, 2.4).rotateX(-Math.PI / 2), bm, 0, 0.26, 0.9)
    for (const s of [-1, 1]) {
      add(r, pole(0.04, 0.25, 1.35, 8), M.chrome, s * 0.6, 0, 0.0)
      add(r, new CylinderGeometry(0.035, 0.035, 0.9, 8).rotateX(Math.PI / 2), M.chrome, s * 0.6, 1.35, 0.45)
    }
    add(r, rbox(1.3, 0.5, 0.15, 0.05, 1), M.steel, 0, 1.45, -0.05, 0, -0.5)
    const screen = add(r, new PlaneGeometry(0.9, 0.3), neon(rocket ? '#ff9d2e' : '#29e6ff', 1.8), 0, 1.5, 0.03, 0, -0.5)
    o.belt = beltM
    o.beltTex = belt
    o.screen = screen
    o.stand = { x: o.x, z: o.z + 0.95 }
    o.pad = { x: o.x, z: o.z + 3.2 }
    solidBox(0.7, 0.75, 0.1, o.x, Y + 0.75, o.z - 0.05)
    if (rocket) {
      // twin engine bells behind the belt (gym.js fires flames from `nozzles`)
      o.nozzles = []
      for (const s of [-1, 1]) {
        add(r, lathe([[0, 0], [0.18, 0], [0.32, -0.45], [0.36, -0.5], [0, -0.5]], 14).rotateX(-Math.PI / 2), M.steel, s * 0.35, 0.45, 2.25)
        o.nozzles.push({ lx: s * 0.35, ly: 0.45, lz: 2.8 })
      }
    }
  }
  station(def.treadmill, (o) => treadmill(o, false))
  station(def.rocketmill, (o) => treadmill(o, true))
  // Punching bag: a frame + a bag on a pivot (gym.js swings it).
  station(def.bag, (o) => {
    const r = o.root
    for (const s of [-1, 1]) add(r, pole(0.06, 0, 3.4, 8), M.steel, s * 1.0, 0, -0.3)
    add(r, new CylinderGeometry(0.06, 0.06, 2.1, 8).rotateZ(Math.PI / 2), M.steel, 0, 3.4, -0.3)
    const pivot = new Group()
    pivot.position.set(0, 3.35, -0.3)
    r.add(pivot)
    add(pivot, new CylinderGeometry(0.01, 0.01, 0.6, 4), M.black, 0, -0.3, 0)
    add(pivot, rbox(0.62, 1.5, 0.62, 0.28, 3), std('#c0262b', { roughness: 0.55 }), 0, -1.35, 0)
    add(pivot, new CylinderGeometry(0.32, 0.32, 0.12, 16), M.black, 0, -0.6, 0)
    o.pivot = pivot
    o.stand = { x: o.x, z: o.z + 0.7 }
    o.pad = { x: o.x, z: o.z + 2.0 }
    for (const s of [-1, 1]) solidPole(0.12, Y + 3.4, o.x + s * 1.0, o.z - 0.3)
  })
  // Centrifuge: a pillar with a spinning arm and a pod (you ride in the pod).
  station(def.centrifuge, (o) => {
    const r = o.root
    add(r, new CylinderGeometry(0.5, 0.7, 1.2, 18), M.steel, 0, 0.6, 0)
    add(r, new CylinderGeometry(3.3, 3.3, 0.05, 40), std('#ffd21f', { roughness: 0.5, transparent: true, opacity: 0.35 }), 0, 0.03, 0)
    const arm = new Group()
    arm.position.y = 1.25
    r.add(arm)
    add(arm, new CylinderGeometry(0.38, 0.38, 0.3, 16), M.blue)
    add(arm, rbox(2.4, 0.22, 0.3, 0.05, 1), M.blue, 1.2, 0, 0)
    add(arm, rbox(0.8, 0.22, 0.3, 0.05, 1), M.red, -0.4, 0, 0) // counterweight arm
    add(arm, new SphereGeometry(0.3, 12, 8), M.red, -0.85, 0, 0)
    const pod = new Group()
    pod.position.set(2.4, -0.25, 0)
    arm.add(pod)
    add(pod, new SphereGeometry(0.85, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), std('#e9f2ff', { roughness: 0.2, metalness: 0.3, side: 2 }), 0, 0, 0, 0, deg(180))
    add(pod, new TorusGeometry(0.8, 0.06, 6, 24).rotateX(Math.PI / 2), M.yellow)
    o.arm = arm
    o.pod = pod
    o.pad = { x: o.x - 4.0, z: o.z }
    solidPole(0.7, Y + 1.4, o.x, o.z)
    // keep out of the spin zone: a low rail ring with a gap at the pad
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.35) continue
      add(r, pole(0.035, 0, 0.9, 6), M.yellow, Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4)
    }
  })
  // G-force chair: a reclined seat on a hydraulic post + a G meter board.
  station(def.gchair, (o) => {
    const r = o.root
    add(r, new CylinderGeometry(0.25, 0.45, 0.6, 14), M.steel, 0, 0.3, 0)
    const chair = new Group()
    chair.position.set(0, 0.65, 0)
    r.add(chair)
    add(chair, rbox(0.9, 0.18, 0.9, 0.06, 1), M.black, 0, 0, 0)
    add(chair, rbox(0.9, 1.3, 0.18, 0.06, 1), M.black, 0, 0.7, -0.45, 0, deg(-18))
    for (const s of [-1, 1]) add(chair, rbox(0.12, 0.12, 0.7, 0.03, 1), M.yellow, s * 0.5, 0.3, 0)
    o.chair = chair
    o.meter = liveSign(r, 1.6, 0.7, 256, 0, 2.6, -0.8, 0, (ctx, W, H, g = 1) => {
      ctx.fillStyle = '#10142a'
      rrect(ctx, 0, 0, W, H, 18)
      ctx.fill()
      ctx.fillStyle = g > 7 ? '#ff4a3a' : g > 4 ? '#ffd21f' : '#7cff6b'
      ctx.font = `700 64px ${FONT}`
      ctx.textAlign = 'center'
      ctx.fillText(`${g.toFixed(1)} G`, W / 2, H / 2 + 22)
    })
    add(r, pole(0.04, 0, 2.3, 6), M.steel, 0, 0, -0.8)
    o.seat = { x: o.x, y: Y + 0.85, z: o.z, yaw: 0 }
    o.stand = { x: o.x, y: Y, z: o.z + 1.3 }
    o.pad = { x: o.x, z: o.z + 2.0 }
    solidPole(0.5, Y + 0.7, o.x, o.z)
  })
  // Body scanner + trophy wall (east wall).
  {
    const sc = GYM.scanner
    const g = new Group()
    g.position.set(sc.x, Y, sc.z)
    S.add(g)
    for (const s of [-1, 1]) add(g, rbox(0.3, 3.0, 0.3, 0.06, 1), M.blue, 0, 1.5, s * 1.1)
    add(g, rbox(0.3, 0.35, 2.5, 0.06, 1), M.blue, 0, 3.1, 0)
    for (const s of [-1, 1]) solidBox(0.15, 1.5, 0.15, sc.x, Y + 1.5, sc.z + s * 1.1)
    gym.scannerBeam = add(dyn, new PlaneGeometry(2.0, 2.8), neon('#29e6ff', 1.2, { transparent: true, opacity: 0.18, depthWrite: false, side: 2 }), sc.x, Y + 1.45, sc.z, Math.PI / 2)
    gym.scanner = {
      ...sc,
      pad: { x: sc.x - 0.9, z: sc.z },
      screen: liveSign(dyn, 3.0, 1.9, 512, G.x1 - 0.08, Y + 4.4, sc.z, -Math.PI / 2, (ctx, W, H, d = null) => {
        ctx.fillStyle = '#0d1230'
        rrect(ctx, 0, 0, W, H, 26)
        ctx.fill()
        ctx.strokeStyle = '#29e6ff'
        ctx.lineWidth = 8
        rrect(ctx, 6, 6, W - 12, H - 12, 20)
        ctx.stroke()
        ctx.textAlign = 'center'
        ctx.fillStyle = '#29e6ff'
        ctx.font = `700 40px ${FONT}`
        ctx.fillText('BODY SCANNER', W / 2, 56)
        if (!d) return
        ctx.fillStyle = '#ffd84a'
        ctx.font = `700 52px ${FONT}`
        ctx.fillText(d.title, W / 2, 128)
        ctx.font = `600 32px ${FONT}`
        ctx.fillStyle = '#ffffff'
        ctx.fillText(`Strength ${d.strength} · ${d.shape}`, W / 2, 182)
        ctx.fillStyle = '#7cff6b'
        ctx.fillText(`Stomach ${d.stomach}%  ·  Stamina ${d.stamina}%`, W / 2, 230)
        ctx.fillStyle = '#c9b8ff'
        ctx.font = `600 26px ${FONT}`
        ctx.fillText(d.next, W / 2, 278)
      }),
    }
    gym.trophies = liveSign(dyn, 4.6, 2.6, 512, G.x1 - 0.08, Y + 4.3, sc.z + 6.2, -Math.PI / 2, (ctx, W, H, rows = []) => {
      ctx.fillStyle = '#4a2f1c'
      rrect(ctx, 0, 0, W, H, 24)
      ctx.fill()
      ctx.fillStyle = '#ffd84a'
      ctx.textAlign = 'center'
      ctx.font = `700 46px ${FONT}`
      ctx.fillText('🏆 TROPHY WALL', W / 2, 60)
      ctx.font = `600 30px ${FONT}`
      rows.forEach((r, i) => {
        ctx.textAlign = 'left'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(r[0], 30, 112 + i * 40)
        ctx.textAlign = 'right'
        ctx.fillStyle = '#ffd84a'
        ctx.fillText(String(r[1]), W - 30, 112 + i * 40)
      })
    })
  }
  // Arm-wrestling table for the gym rival.
  {
    const rv = GYM.rival
    add(S, rbox(1.4, 0.1, 0.8, 0.04, 1), M.wood, rv.x - 1.2, Y + 1.0, rv.z)
    add(S, pole(0.1, 0, 1.0, 8), M.black, rv.x - 1.2, Y, rv.z)
    for (const s of [-1, 1]) add(S, new CylinderGeometry(0.06, 0.06, 0.18, 8), M.red, rv.x - 1.2 + s * 0.25, Y + 1.14, rv.z)
    solidBox(0.7, 0.55, 0.4, rv.x - 1.2, Y + 0.55, rv.z)
    add(S, new RingGeometry(0.85, 1.05, 32).rotateX(-Math.PI / 2), neon('#ff4a3a', 2.4), rv.x - 2.8, Y + 0.03, rv.z)
    const tag = label('ARM WRESTLE BRICK', 0.4, { color: '#ffffff', outline: '#a0201a' })
    tag.position.set(rv.x - 1.2, Y + 3.0, rv.z)
    dyn.add(tag)
    gym.rival = { ...rv, pad: { x: rv.x - 2.8, z: rv.z }, npc: { x: rv.x, z: rv.z, yaw: -Math.PI / 2 }, table: { x: rv.x - 1.2, z: rv.z } }
  }
  for (const [x, z] of [[G.x0 + 1.0, G.z0 + 3.4], [G.x1 - 1.0, G.z1 - 1.0]]) plant(x, z)

  // Bake the static parts.
  const baked = bake(S, false)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  scene.add(baked)

  return {
    canteen,
    gym,
    beltMat,
    inCanteen: (x, z) => x > C.x0 && x < C.x1 + 0.3 && z > C.z0 && z < C.z1,
    inGym: (x, z) => x > G.x0 - 0.3 && x < G.x1 && z > G.z0 && z < G.z1,
    setOwned(id, owned) {
      const st = gym.stations[id]
      if (!st) return
      st.marks.ring.material = neon(owned ? '#7cff6b' : '#ffd21f', 2.4)
      st.marks.price.visible = !owned
    },
  }
}

// Swatches for the Puke-O-Matic (the first colour of each BELLY colour).
const BELLY_SWATCH = ['#9acd32', '#c03a8a', '#6b3a1f', '#5b4bff', '#ffd84a', '#ff4f6d']
