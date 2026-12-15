// The spaceport lobby: restyles + furnishes the check-in hall (built by airport/interior.js) in the
// Roblox-style purple / blue indoor palette. Wall cladding (lavender panels, blue band, chunky blue
// pillars + beams, pink brick bays) sits just inside the existing walls; the front wall (the old glass
// facade) gets a solid skin, the back wall a huge window band onto the desert with blue mullions, and a
// dark-indigo gabled ceiling with exposed blue trusses replaces the roof; blue waiting benches you can sit on,
// potted palms, crates + a scaffolding rack, a "Store" booth with a shopkeeper spot, a "Tickets" booth
// and an "Exit" doorway (decor), the Ban Hammer pedestal with a floating price tag, two wooden
// leaderboards, and the LINE UP HERE marker with yellow floor arrows from the entrance to the queue.
// Static parts are baked (one mesh per material); only the moving / redrawn bits stay separate.
// The queue lanes, desks (z < -36), entrance doors, security doorway and the join zone stay clear.
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  QuadraticBezierCurve,
  RingGeometry,
  Shape,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  BackSide,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { AIRPORT, QUEUE, ROOMS } from '../config.js'
import { bake } from '../bake.js'
import { lathe, nonIndexed, pole, rbox, ring, roundSlab } from '../detail.js'
import { fontReady, glow, neon, solidBox, solidPole, std } from '../propkit.js'
import { mulberry32, paintCrate, paintPlanks, toTexture } from '../textures.js'
import { CEIL, hallCeilY } from '../airport/interior.js'

const H = AIRPORT.hall
const Y = AIRPORT.walkY
const FONT = 'Fredoka, "Arial Rounded MT Bold", Arial, sans-serif'

// Look + layout (candidates for config.js).
export const LOBBY = {
  pal: {
    wall: '#7a86e0',
    wallHi: '#8f8ff0',
    band: '#4a52c8',
    pillar: '#2f3aa8',
    brick: '#c98fb0',
    seat: '#1f5dff',
    pipe: '#b9a6ff',
    boardWood: '#a5574a',
    yellow: '#ffd21f',
    cyan: '#29e6ff',
  },
  skinOff: 0.05, // m the cladding sits inside the existing wall planes
  frontOff: 0.68, // the front wall's skin sits inside main.js's entrance panel (z -12.3 .. -12.6)
  window: { x: 21.4, y0: 2.6, y1: 11.0, bays: 10, transom: 6.9 }, // big back window (between the x +-22 pillars)
  // The first room: an enclosed purple waiting room in front of the queue hall (where the old curb was).
  // Its north wall is the hall's front wall; the double doors (x 0) open onto the rope line.
  room: { x0: -15, x1: 15, z0: -12, z1: 8, h: 9.5, doorHalf: 2.0, doorH: 3.9, floor: '#a3a6f4' },
  // Back-to-back pairs (seats face +Z / -Z), [x, z] per pair, in the waiting room.
  // The last two pairs stand in the queue hall, west of the rope lanes (like the reference).
  benches: { rows: [[-9.5, -1.4], [-9.5, 3.6], [9.5, -1.4], [9.5, 3.6], [-19.5, -17.4], [-19.5, -23.6]], perBench: 5, pitch: 0.9 },
  desk: { x: -6.5, z: -7.0 }, // shop reception desk (customers at +Z), shopkeeper behind it
  tickets: { x: -27.35, z: -22 }, // decor booth in the hall
  exitDoor: { z: -15.5 }, // on the hall's east wall
  hammer: { x: -11.2, z: -8.2, r: 1.6, price: '1800 (OP)' },
  boards: [
    { x: 13.75, z: -8.9, title: 'Most Coins' },
    { x: 13.75, z: -5.4, title: 'Most Launches' },
  ],
  palms: [[-4.6, -11.1], [4.6, -11.1], [-13.2, 6.4], [13.2, 6.4], [-13.7, -5.6], [-25.0, -17.0], [-25.0, -26.0], [-21.5, -34.8], [26.0, -13.4]],
  lights: { xs: [-24, -12, 0, 12, 24], zs: [-17, -27, -37], y: 10.6 }, // hall
  roomLights: { xs: [-8, 0, 8], zs: [-7.5, -1.5, 4.5], y: 7.7 },
}
export const inWaitingRoom = (x, z) => x > LOBBY.room.x0 && x < LOBBY.room.x1 && z > LOBBY.room.z0 && z < LOBBY.room.z1

// --- Small helpers ------------------------------------------------------------------------------
function add(parent, geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.order = 'YXZ' // tilt first, then turn (fronds, chair backs)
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
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
function canvasTex(c) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}
// Fixed box given in a rotated group's local space (the group must already be placed).
function solidLocal(g, hx, hy, hz, lx, ly, lz) {
  const c = Math.cos(g.rotation.y)
  const s = Math.sin(g.rotation.y)
  solidBox(hx, hy, hz, g.position.x + lx * c + lz * s, g.position.y + ly, g.position.z - lx * s + lz * c, g.rotation.y)
}
// Shrinks a font size until `text` fits `maxW`.
function fitFont(ctx, text, size, maxW, weight = 700) {
  let s = size
  ctx.font = `${weight} ${s}px ${FONT}`
  while (s > 12 && ctx.measureText(text).width > maxW) {
    s -= 2
    ctx.font = `${weight} ${s}px ${FONT}`
  }
  return s
}

// --- Canvas painters (all <= 512 px) --------------------------------------------------------------
// Wall cladding: one 4 m wide x 13 m tall strip (u tiles along the wall, v = height above the floor).
function paintSkin() {
  const P = LOBBY.pal
  const c = canvas(256, 512)
  const ctx = c.getContext('2d')
  const k = 512 / 13
  const py = (m) => 512 - m * k
  ctx.fillStyle = P.wallHi
  ctx.fillRect(0, 0, 256, py(8))
  ctx.fillStyle = P.wall
  ctx.fillRect(0, py(8), 256, py(1.4) - py(8))
  ctx.fillStyle = P.band
  ctx.fillRect(0, py(1.4), 256, 512 - py(1.4))
  // Panel seams: 2 m panels, rows every ~2.2 m.
  ctx.fillStyle = 'rgba(40,44,130,0.35)'
  for (const x of [0, 128]) ctx.fillRect(x, 0, 3, py(1.4))
  for (const m of [3.6, 5.8, 10.4]) ctx.fillRect(0, py(m), 256, 3)
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  for (const x of [3, 131]) ctx.fillRect(x, 0, 1, py(1.4))
  for (const m of [3.6, 5.8, 10.4]) ctx.fillRect(0, py(m) + 3, 256, 1)
  // Soft vertical grooves in the upper periwinkle.
  ctx.fillStyle = 'rgba(255,255,255,0.07)'
  for (let x = 32; x < 256; x += 64) ctx.fillRect(x, 0, 10, py(8))
  // Dado rail at 8 m, lip on top of the blue band, dark kick at the floor.
  ctx.fillStyle = '#5a63d2'
  ctx.fillRect(0, py(8) - 4, 256, 9)
  ctx.fillStyle = 'rgba(255,255,255,0.3)'
  ctx.fillRect(0, py(8) - 4, 256, 2)
  ctx.fillStyle = '#6d78ee'
  ctx.fillRect(0, py(1.4) - 3, 256, 5)
  ctx.fillStyle = '#353cab'
  ctx.fillRect(0, py(0.22), 256, 512 - py(0.22))
  ctx.fillStyle = 'rgba(20,24,100,0.35)'
  for (const x of [0, 128]) ctx.fillRect(x, py(1.4), 2, 512 - py(1.4))
  return c
}
// The queue hall's walls (like the reference): salmon-pink brick above the blue band, one 4 m wide x
// 13 m tall strip like paintSkin (0.5 x 0.25 m bricks).
function paintHallWall() {
  const P = LOBBY.pal
  const c = canvas(256, 512)
  const ctx = c.getContext('2d')
  const k = 512 / 13
  const py = (m) => 512 - m * k
  const rand = mulberry32(93)
  ctx.fillStyle = '#e2b4b4'
  ctx.fillRect(0, 0, 256, py(1.4))
  const bw = 32 // px per 0.5 m brick (256 px = 4 m)
  const bh = 0.25 * k
  for (let r = 0; r * bh < py(1.4); r++) {
    const off = r % 2 ? bw / 2 : 0
    for (let x = -bw + off; x < 256; x += bw) {
      const l = 0.9 + rand() * 0.16
      ctx.fillStyle = `rgb(${Math.min(255, 200 * l) | 0},${(132 * l) | 0},${(134 * l) | 0})`
      ctx.fillRect(x + 1.5, r * bh + 1.2, bw - 3, bh - 2.4)
    }
  }
  ctx.fillStyle = P.band
  ctx.fillRect(0, py(1.4), 256, 512 - py(1.4))
  ctx.fillStyle = '#6d78ee'
  ctx.fillRect(0, py(1.4) - 3, 256, 5)
  ctx.fillStyle = '#353cab'
  ctx.fillRect(0, py(0.22), 256, 512 - py(0.22))
  ctx.fillStyle = 'rgba(20,24,100,0.35)'
  for (const x of [0, 128]) ctx.fillRect(x, py(1.4), 2, 512 - py(1.4))
  return c
}
// Pink brick, 2 m x 2 m per tile: 0.5 x 0.25 m bricks, offset rows (same salmon as the hall walls).
function paintBrick() {
  const c = canvas(256, 256)
  const ctx = c.getContext('2d')
  const rand = mulberry32(77)
  ctx.fillStyle = '#e2b4b4'
  ctx.fillRect(0, 0, 256, 256)
  for (let r = 0; r < 8; r++) {
    const off = r % 2 ? 32 : 0
    for (let k = -1; k < 5; k++) {
      const x = k * 64 + off
      const l = 0.9 + rand() * 0.16
      ctx.fillStyle = `rgb(${Math.min(255, 200 * l) | 0},${(132 * l) | 0},${(134 * l) | 0})`
      ctx.fillRect(x + 3, r * 32 + 3, 58, 26)
      ctx.fillStyle = 'rgba(255,255,255,0.16)'
      ctx.fillRect(x + 3, r * 32 + 3, 58, 4)
      ctx.fillStyle = 'rgba(90,30,60,0.16)'
      ctx.fillRect(x + 3, r * 32 + 25, 58, 4)
    }
  }
  return c
}
// Ceiling panels: dark indigo with lighter seams (one 3 m panel per 128 px tile).
function paintCeiling() {
  const c = canvas(128)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#2a2f7a'
  ctx.fillRect(0, 0, 128, 128)
  ctx.fillStyle = '#1e2266'
  ctx.fillRect(0, 0, 128, 4)
  ctx.fillRect(0, 0, 4, 128)
  ctx.fillStyle = 'rgba(255,255,255,0.07)'
  ctx.fillRect(4, 4, 124, 2)
  ctx.fillRect(4, 4, 2, 124)
  return c
}
// Waiting-room carpet: soft periwinkle with a fine fleck (one 3 m tile per 256 px).
function paintCarpet() {
  const c = canvas(256)
  const ctx = c.getContext('2d')
  ctx.fillStyle = LOBBY.room.floor
  ctx.fillRect(0, 0, 256, 256)
  const rand = mulberry32(31)
  for (let i = 0; i < 2600; i++) {
    const l = rand()
    ctx.fillStyle = l < 0.5 ? `rgba(60,58,170,${0.05 + rand() * 0.08})` : `rgba(235,235,255,${0.04 + rand() * 0.07})`
    ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2)
  }
  return c
}
// "SHOP" tag over the shopkeeper (256 x 112): black pill with a pointer.
function drawShopTag(ctx) {
  ctx.clearRect(0, 0, 256, 112)
  ctx.fillStyle = 'rgba(10,10,18,0.9)'
  rrect(ctx, 30, 8, 196, 76, 36)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(114, 82)
  ctx.lineTo(142, 82)
  ctx.lineTo(128, 104)
  ctx.closePath()
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  fitFont(ctx, 'SHOP', 54, 170)
  ctx.fillStyle = '#ffffff'
  ctx.fillText('SHOP', 128, 48)
}
// Sign atlas: rows 0-2 = "Store" / "Tickets" / "Exit" fascias (black, white text), row 3 left = laptop UI.
const ATLAS_ROWS = { Store: 0, Tickets: 1, Exit: 2, screen: 3 }
function drawAtlas(ctx) {
  ctx.clearRect(0, 0, 512, 512)
  for (const [word, r] of [['Store', 0], ['Tickets', 1], ['Exit', 2]]) {
    const y = r * 128
    ctx.fillStyle = '#101220'
    ctx.fillRect(0, y, 512, 128)
    ctx.fillStyle = 'rgba(255,255,255,0.1)'
    ctx.fillRect(0, y + 6, 512, 3)
    ctx.fillRect(0, y + 119, 512, 3)
    fitFont(ctx, word, 88, 460)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(word, 256, y + 68)
  }
  // Laptop screen (256 x 128): shop UI with item tiles.
  const y = 384
  ctx.fillStyle = '#0d1640'
  ctx.fillRect(0, y, 256, 128)
  ctx.fillStyle = '#1f5dff'
  ctx.fillRect(0, y, 256, 26)
  ctx.font = `700 18px ${FONT}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText('SPACEPORT SHOP', 10, y + 14)
  const cols = ['#ffd21f', '#29e6ff', '#ff6fb0', '#7dff6a']
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = cols[i]
    rrect(ctx, 10 + i * 61, y + 38, 52, 52, 8)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.5)'
    ctx.fillRect(16 + i * 61, y + 98, 40, 8)
  }
}
// Leaderboard screen (352 x 512).
const BOARD_W = 352
const BOARD_H = 512
function drawLeaderboard(ctx, title, rows) {
  const W = BOARD_W
  const g = ctx.createLinearGradient(0, 0, 0, BOARD_H)
  g.addColorStop(0, '#2e1812')
  g.addColorStop(1, '#1b0d09')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, BOARD_H)
  ctx.fillStyle = '#8a3b22'
  rrect(ctx, 12, 12, W - 24, 70, 16)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.15)'
  rrect(ctx, 18, 16, W - 36, 22, 10)
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  fitFont(ctx, title, 38, W - 48)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 8
  ctx.strokeStyle = '#2a0f08'
  ctx.strokeText(title, W / 2, 49)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(title, W / 2, 49)
  const medal = ['#ffd23f', '#d7dde8', '#e08a4a']
  for (let i = 0; i < 10; i++) {
    const y = 96 + i * 41
    const row = rows[i]
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.09)'
    rrect(ctx, 12, y, W - 24, 36, 9)
    ctx.fill()
    ctx.fillStyle = medal[i] || '#6b4a3c'
    ctx.beginPath()
    ctx.arc(36, y + 18, 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `700 17px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillStyle = i < 3 ? '#2a1408' : '#ffffff'
    ctx.fillText(String(i + 1), 36, y + 19)
    if (!row) continue
    const value = typeof row.value === 'number' ? row.value.toLocaleString('en-US') : String(row.value ?? '')
    ctx.font = `700 21px ${FONT}`
    ctx.textAlign = 'right'
    ctx.fillStyle = '#ffd23f'
    ctx.fillText(value, W - 24, y + 19)
    const room = W - 24 - ctx.measureText(value).width - 12 - 60
    ctx.font = `600 20px ${FONT}`
    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    let name = String(row.name ?? '')
    if (ctx.measureText(name).width > room) {
      while (name.length > 1 && ctx.measureText(name + '…').width > room) name = name.slice(0, -1)
      name += '…'
    }
    ctx.fillText(name, 60, y + 19)
  }
}
// Price tag (384 x 112): coin + price, or OWNED.
function drawPrice(ctx, text, owned) {
  const W = 384
  const Hh = 112
  ctx.clearRect(0, 0, W, Hh)
  ctx.fillStyle = 'rgba(16,20,56,0.88)'
  rrect(ctx, 6, 10, W - 12, Hh - 20, 44)
  ctx.fill()
  ctx.lineWidth = 5
  ctx.strokeStyle = owned ? '#3dff7a' : LOBBY.pal.cyan
  ctx.stroke()
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  if (owned) {
    ctx.textAlign = 'center'
    fitFont(ctx, 'OWNED', 56, W - 60)
    ctx.lineWidth = 9
    ctx.strokeStyle = '#0a2a12'
    ctx.strokeText('OWNED', W / 2, Hh / 2 + 2)
    ctx.fillStyle = '#3dff7a'
    ctx.fillText('OWNED', W / 2, Hh / 2 + 2)
    return
  }
  // Coin.
  const cx = 62
  const cy = Hh / 2
  ctx.fillStyle = '#e09a12'
  ctx.beginPath()
  ctx.arc(cx, cy + 2, 30, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffc531'
  ctx.beginPath()
  ctx.arc(cx, cy, 30, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#e8a51a'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(cx, cy, 20, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.beginPath()
  ctx.arc(cx - 9, cy - 10, 6, 0, Math.PI * 2)
  ctx.fill()
  ctx.textAlign = 'left'
  fitFont(ctx, text, 52, W - 124)
  ctx.lineWidth = 9
  ctx.strokeStyle = '#0b1a3a'
  ctx.strokeText(text, 104, cy + 2)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(text, 104, cy + 2)
}
// LINE UP HERE! (512 x 176): chunky yellow with a dark outline.
function drawLineUp(ctx) {
  const W = 512
  const Hh = 176
  const text = 'LINE UP HERE!'
  ctx.clearRect(0, 0, W, Hh)
  const s = fitFont(ctx, text, 96, W - 44)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 22
  ctx.strokeStyle = '#2b1a00'
  ctx.strokeText(text, W / 2, Hh / 2 + 6)
  const g = ctx.createLinearGradient(0, Hh / 2 - s / 2, 0, Hh / 2 + s / 2)
  g.addColorStop(0, '#fff76a')
  g.addColorStop(1, '#ffbf00')
  ctx.fillStyle = g
  ctx.fillText(text, W / 2, Hh / 2 + 6)
}

// --- Geometry helpers -------------------------------------------------------------------------------
// A quad on one of the hall walls ('W' x0, 'E' x1, 'B' z1), facing into the hall, `off` m inside the wall
// plane, UVs from world position (u = along the wall / tileU, v = (y - Y) / tileV).
function wallQuad(parent, mat, wall, a0, a1, y0, y1, off, tileU, tileV) {
  const g = new PlaneGeometry(a1 - a0, y1 - y0)
  const am = (a0 + a1) / 2
  const ym = (y0 + y1) / 2
  if (wall === 'W') g.rotateY(Math.PI / 2).translate(H.x0 + off, ym, am)
  else if (wall === 'E') g.rotateY(-Math.PI / 2).translate(H.x1 - off, ym, am)
  else if (wall === 'F') g.rotateY(Math.PI).translate(am, ym, H.z0 - off)
  else g.translate(am, ym, H.z1 + off)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, (wall === 'B' ? p.getX(i) : wall === 'F' ? -p.getX(i) : p.getZ(i)) / tileU, (p.getY(i) - Y) / tileV)
  return add(parent, g, mat)
}
// A box standing against a wall: `len` along the wall, `depth` out from it, `off` = gap to the wall plane.
function wallBox(parent, geoFn, mat, wall, a, y, len, h, depth, off) {
  const n = off + depth / 2
  if (wall === 'B') return add(parent, geoFn(len, h, depth), mat, a, y, H.z1 + n)
  if (wall === 'F') return add(parent, geoFn(len, h, depth), mat, a, y, H.z0 - n)
  return add(parent, geoFn(depth, h, len), mat, wall === 'W' ? H.x0 + n : H.x1 - n, y, a)
}
// A flat ribbon along a 2D curve (x, z) at height y.
function ribbon(curve, width, n, y) {
  const pos = []
  const nor = []
  const uv = []
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const p = curve.getPoint(t)
    const d = curve.getTangent(t)
    pts.push([p.x - d.y * width * 0.5, p.y + d.x * width * 0.5, p.x + d.y * width * 0.5, p.y - d.x * width * 0.5, t])
  }
  for (let i = 0; i < n; i++) {
    const [ax, az, bx, bz, ta] = pts[i]
    const [cx, cz, dx, dz, tb] = pts[i + 1]
    // two triangles, wound so the face points up
    pos.push(ax, y, az, cx, y, cz, bx, y, bz, bx, y, bz, cx, y, cz, dx, y, dz)
    uv.push(0, ta, 0, tb, 1, ta, 1, ta, 0, tb, 1, tb)
    for (let k = 0; k < 6; k++) nor.push(0, 1, 0)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return g
}
// Plane showing one row (or part of one) of the sign atlas.
function atlasPlane(w, h, row, u0 = 0, u1 = 1) {
  const g = new PlaneGeometry(w, h)
  const uv = g.attributes.uv
  const v0 = 1 - (row + 1) / 4
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * 0.25)
  return g
}

export function buildLobby(scene) {
  const P = LOBBY.pal
  const S = new Group() // everything static, baked at the end
  const skinTex = toTexture(paintSkin(), { srgb: true, anisotropy: 4 })
  const hallTex = toTexture(paintHallWall(), { srgb: true, anisotropy: 4 })
  const brickTex = toTexture(paintBrick(), { srgb: true, anisotropy: 4 })
  const crateTex = toTexture(paintCrate(256).color, { srgb: true, anisotropy: 4 })
  const plankTex = toTexture(paintPlanks(256, 6, 31).color, { srgb: true, anisotropy: 4 })
  const atlasC = canvas(512, 512)
  const atlasCtx = atlasC.getContext('2d')
  drawAtlas(atlasCtx)
  const atlasTex = canvasTex(atlasC)
  const M = {
    skin: std('#ffffff', { map: skinTex, emissiveMap: skinTex, emissive: '#ffffff', emissiveIntensity: 0.2, roughness: 0.7 }),
    hall: std('#ffffff', { map: hallTex, emissiveMap: hallTex, emissive: '#ffffff', emissiveIntensity: 0.2, roughness: 0.85 }),
    lightPanel: neon('#fbfbff', 1.25),
    brick: std('#ffffff', { map: brickTex, emissiveMap: brickTex, emissive: '#ffffff', emissiveIntensity: 0.2, roughness: 0.85 }),
    pillar: std(P.pillar, { roughness: 0.45 }),
    band: std(P.band, { roughness: 0.5 }),
    white: std('#f4f5fb', { roughness: 0.4 }),
    chrome: std('#e3e8f0', { roughness: 0.15, metalness: 1 }),
    seat: std(P.seat, { roughness: 0.35 }),
    leaf: std('#3faa3c', { roughness: 0.8, flatShading: true }),
    leafLight: std('#6ccf4a', { roughness: 0.8, flatShading: true }),
    trunk: std('#7a5232', { roughness: 0.9 }),
    soil: std('#4a3424', { roughness: 1 }),
    crate: std('#ffffff', { map: crateTex, roughness: 0.8 }),
    pipe: std(P.pipe, { roughness: 0.35, metalness: 0.3 }),
    wood: std('#c08a52', { roughness: 0.6 }),
    black: std('#15171f', { roughness: 0.35, metalness: 0.3 }),
    sign: new MeshStandardMaterial({ map: atlasTex, emissiveMap: atlasTex, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.4 }),
    boardWood: std(P.boardWood, { map: plankTex, roughness: 0.65 }),
    light: neon('#f4fbff', 2.4),
    cyan: neon(P.cyan, 2.2),
    door: std(P.pillar, { roughness: 0.3, metalness: 0.2 }),
    doorGlass: std('#bfe6ff', { emissive: '#4fb8ff', emissiveIntensity: 0.25, roughness: 0.1 }),
    hammerBlue: std('#2b5cff', { roughness: 0.3, metalness: 0.25 }),
    ceiling: std('#ffffff', { map: toTexture(paintCeiling(), { srgb: true, anisotropy: 4 }), roughness: 0.85 }),
    glass: new MeshStandardMaterial({ color: '#d8ecff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.15, depthWrite: false }),
    carpet: (() => {
      const t = toTexture(paintCarpet(), { srgb: true, anisotropy: 4 })
      return std('#ffffff', { map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.95 })
    })(),
    outer: std('#8f8ff0', { roughness: 0.7 }),
    desk: std('#b9b4f4', { roughness: 0.45 }),
    doorLeaf: std('#c9c4f6', { roughness: 0.4 }),
  }

  // --- 1. Walls, blue structural frame, big back window, ceiling ------------------------------------
  const off = LOBBY.skinOff
  const top = Y + H.height
  const sd = QUEUE.securityDoor
  const doorLo = sd.z - 2.6
  const doorHi = sd.z + 2.6
  const fr = (w, h, d) => rbox(w, h, d, 0.05, 1)
  const trim = (w, h, d) => new BoxGeometry(w, h, d)
  // The hall's walls are salmon-pink brick over the blue band (the reference's queue hall).
  wallQuad(S, M.hall, 'W', H.z1, H.z0, Y, top, off, 4, H.height)
  wallQuad(S, M.hall, 'E', doorHi, H.z0, Y, top, off, 4, H.height)
  wallQuad(S, M.hall, 'E', H.z1, doorLo, Y, top, off, 4, H.height)
  wallQuad(S, M.hall, 'E', doorLo, doorHi, Y + 4.6, top, off, 4, H.height)
  // Front wall (the old glass facade, seen from inside): a solid skin up into the roof (it casts the
  // shadow that keeps the sun's mullion stripes off the floor), pink brick below, blue beams.
  // A doorway (x +-doorHalf) leads in from the waiting room; everything low on this wall splits around it.
  const fo = LOBBY.frontOff
  const RM = LOBBY.room
  const dHalf = RM.doorHalf
  const dTop = Y + RM.doorH
  const fJ = dHalf + 0.5 // outer edge of the door jambs
  const splitF = (fn) => {
    fn(H.x0 + off, -fJ)
    fn(fJ, H.x1 - off)
  }
  wallQuad(S, M.hall, 'F', H.x0, -dHalf, Y, top + 0.4, fo, 4, H.height)
  wallQuad(S, M.hall, 'F', dHalf, H.x1, Y, top + 0.4, fo, 4, H.height)
  wallQuad(S, M.hall, 'F', -dHalf, dHalf, dTop, top + 0.4, fo, 4, H.height)
  splitF((a0, a1) => wallQuad(S, M.brick, 'F', a0, a1, Y + 1.4, Y + 5.5, fo + 0.06, 2, 2))
  wallQuad(S, M.brick, 'F', -fJ, fJ, dTop + 0.55, Y + 5.5, fo + 0.06, 2, 2)
  splitF((a0, a1) => wallBox(S, fr, M.band, 'F', (a0 + a1) / 2, Y + 1.42, a1 - a0, 0.16, 0.16, fo))
  splitF((a0, a1) => wallBox(S, trim, M.pillar, 'F', (a0 + a1) / 2, Y + 0.12, a1 - a0, 0.24, 0.12, fo))
  wallBox(S, fr, M.pillar, 'F', 0, Y + 5.75, H.x1 - H.x0 - 0.1, 0.5, 0.4, fo)
  wallBox(S, fr, M.pillar, 'F', 0, Y + 10.2, H.x1 - H.x0 - 0.1, 0.5, 0.4, fo)
  // Back wall: skin around a huge window band (desert + launch country outside), chunky blue mullions.
  const WN = LOBBY.window
  const wy0 = Y + WN.y0
  const wy1 = Y + WN.y1
  const wl = WN.x * 2
  wallQuad(S, M.hall, 'B', H.x0, H.x1, Y, wy0, off, 4, H.height)
  wallQuad(S, M.hall, 'B', H.x0, H.x1, wy1, top, off, 4, H.height)
  wallQuad(S, M.hall, 'B', H.x0, -WN.x, wy0, wy1, off, 4, H.height)
  wallQuad(S, M.hall, 'B', WN.x, H.x1, wy0, wy1, off, 4, H.height)
  wallBox(S, fr, M.pillar, 'B', 0, wy0 - 0.05, wl + 0.6, 0.5, 0.6, 0) // sill
  wallBox(S, fr, M.pillar, 'B', 0, wy1 + 0.1, wl + 0.6, 0.6, 0.6, 0) // head
  wallBox(S, fr, M.pillar, 'B', 0, Y + WN.transom, wl, 0.3, 0.42, 0.04) // transom
  for (let k = 1; k < WN.bays; k++) wallBox(S, fr, M.pillar, 'B', -WN.x + (wl * k) / WN.bays, (wy0 + wy1) / 2, 0.32, wy1 - wy0, 0.45, 0.04)
  const windowGlass = new Mesh(new PlaneGeometry(wl, wy1 - wy0), M.glass)
  windowGlass.position.set(0, (wy0 + wy1) / 2, H.z1 + 0.03)
  windowGlass.renderOrder = 2
  scene.add(windowGlass)
  // Dark-blue base trim (covers the old black skirting).
  wallBox(S, trim, M.pillar, 'W', (H.z0 + H.z1) / 2, Y + 0.12, H.z0 - H.z1, 0.24, 0.12, 0)
  wallBox(S, trim, M.pillar, 'E', (doorHi + H.z0) / 2, Y + 0.12, H.z0 - doorHi, 0.24, 0.12, 0)
  wallBox(S, trim, M.pillar, 'E', (H.z1 + doorLo) / 2, Y + 0.12, doorLo - H.z1, 0.24, 0.12, 0)
  wallBox(S, trim, M.pillar, 'B', 0, Y + 0.12, H.x1 - H.x0, 0.24, 0.12, 0)
  // Horizontal blue beams along the side walls (the structural frame between the pillars).
  wallBox(S, fr, M.pillar, 'W', (H.z0 + H.z1) / 2, Y + 8, H.z0 - H.z1, 0.5, 0.36, off)
  wallBox(S, fr, M.pillar, 'E', (H.z0 + H.z1) / 2, Y + 8, H.z0 - H.z1, 0.5, 0.36, off)
  // Bright frosted windows set in the brick (the reference's glowing white panes), blue frames and a
  // black header strip above.
  const brickBay = (wall, a0, a1) => {
    const y0 = Y + 1.5
    const y1 = Y + 5.6
    wallQuad(S, M.lightPanel, wall, a0, a1, y0, y1, 0.12, a1 - a0, y1 - y0)
    const am = (a0 + a1) / 2
    wallBox(S, fr, M.black, wall, am, y1 + 0.75, a1 - a0 + 0.32, 0.9, 0.1, off)
    wallBox(S, fr, M.band, wall, am, y1 + 0.08, a1 - a0 + 0.32, 0.18, 0.16, off)
    wallBox(S, fr, M.band, wall, am, y0 - 0.08, a1 - a0 + 0.32, 0.18, 0.16, off)
    for (const e of [a0 - 0.08, a1 + 0.08]) wallBox(S, fr, M.band, wall, e, (y0 + y1) / 2, 0.16, y1 - y0 + 0.34, 0.16, off)
  }
  brickBay('W', -17.2, -12.6)
  brickBay('E', -25.3, -18.7)
  brickBay('B', -29.3, -22.8)
  brickBay('B', 22.8, 29.3)
  // Chunky blue pillars every 8 m (they also hide the old white columns), lit by a cyan slit, up to the ceiling.
  const plinthG = rbox(1.32, 1.4, 1.32, 0.08, 1)
  const capG = rbox(1.32, 0.45, 1.32, 0.08, 1)
  const pillar = (x, z, nx, nz) => {
    const ht = hallCeilY(x) + 0.3 - Y
    add(S, rbox(1.16, ht, 1.16, 0.12, 1), M.pillar, x, Y + ht / 2, z)
    add(S, plinthG, M.band, x, Y + 0.7, z)
    add(S, capG, M.band, x, hallCeilY(x) - 0.3, z)
    const slit = nx ? new BoxGeometry(0.04, 8.5, 0.14) : new BoxGeometry(0.14, 8.5, 0.04)
    add(S, slit, M.cyan, x + nx * 0.59, Y + 6.3, z + nz * 0.59)
    solidBox(0.58, H.height / 2, 0.58, x, Y + H.height / 2, z)
  }
  const trussZ = []
  for (let z = H.z0 - 6; z > H.z1; z -= 8) {
    trussZ.push(z)
    pillar(H.x0 + 0.58, z, 1, 0)
    if (!(z <= doorHi + 0.5 && z >= doorLo - 0.5)) pillar(H.x1 - 0.58, z, -1, 0)
  }
  for (const x of [-22, 22]) {
    pillar(x, H.z1 + 0.58, 0, 1)
    pillar(x, H.z0 - fo - 0.58, 0, -1)
  }
  // Ceiling: a shallow dark-indigo gable (ridge along x = 0) just under the old roof, with exposed blue
  // trusses (sloped chords, a tie beam, struts) on the pillar lines and purlins running front to back.
  {
    const half = (H.x1 - H.x0) / 2
    const drop = CEIL.ridge - CEIL.eave
    const slopeLen = Math.hypot(half, drop) + 0.05
    const ang = Math.atan2(drop, half)
    const depth = H.z0 - H.z1 + 0.4
    const midY = (CEIL.ridge + CEIL.eave) / 2
    for (const s of [-1, 1]) {
      const g = new PlaneGeometry(slopeLen, depth)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * slopeLen) / 3, (uv.getY(i) * depth) / 3)
      g.rotateX(Math.PI / 2) // faces down
      g.rotateZ(-s * ang)
      g.translate((s * half) / 2, midY, (H.z0 + H.z1) / 2)
      add(S, g, M.ceiling)
    }
    const chordG = rbox(slopeLen - 0.6, 0.5, 0.45, 0.08, 1)
    const tieY = Y + 11.0
    const tieG = rbox(H.x1 - H.x0 - 2.3, 0.3, 0.32, 0.06, 1)
    for (const z of trussZ) {
      for (const s of [-1, 1]) add(S, chordG, M.pillar, (s * half) / 2, midY - 0.27, z, 0, 0, -s * ang)
      add(S, tieG, M.pillar, 0, tieY, z)
      for (let x = -24; x <= 24; x += 6) {
        const y1 = hallCeilY(x) - 0.45
        const h = y1 - (tieY + 0.15)
        if (h > 0.1) add(S, new BoxGeometry(0.2, h, 0.2), M.pillar, x, tieY + 0.15 + h / 2, z)
      }
    }
    for (const x of [-20, -10, 0, 10, 20]) add(S, rbox(0.36, 0.36, depth - 0.6, 0.06, 1), M.pillar, x, hallCeilY(x) - 0.2, (H.z0 + H.z1) / 2)
  }
  // Hanging light strips (thin wires up to the ceiling, glowing white bars).
  const L = LOBBY.lights
  const housing = rbox(0.42, 0.12, 4.2, 0.045, 1)
  const diffuser = new BoxGeometry(0.3, 0.03, 4.0)
  for (const x of L.xs) {
    const wire = pole(0.01, 0.06, hallCeilY(x) - (Y + L.y), 4)
    for (const z of L.zs) {
      add(S, housing, M.white, x, Y + L.y + 0.06, z)
      add(S, diffuser, M.light, x, Y + L.y - 0.01, z)
      for (const s of [-1, 1]) add(S, wire, M.chrome, x, Y + L.y, z + s * 1.6)
    }
  }

  // --- 1b. The waiting room (the first room): carpet, cladding, blue frame, ceiling, lights, doorway ----
  // A closed box in front of the hall: lavender walls with the blue band, chunky blue pillars + a blue beam
  // all round, dark-indigo ceiling with blue beams and hanging light strips, double doors into the hall.
  const R = RM
  const rTop = Y + R.h
  const rcx = (R.x0 + R.x1) / 2
  const rcz = (R.z0 + R.z1) / 2
  const RW = R.x1 - R.x0
  const RD = R.z1 - R.z0
  const ro = 0.05
  const roomQuad = (mat, wall, a0, a1, y0, y1, o, tileU, tileV) => {
    const g = new PlaneGeometry(a1 - a0, y1 - y0)
    const am = (a0 + a1) / 2
    const ym = (y0 + y1) / 2
    if (wall === 'W') g.rotateY(Math.PI / 2).translate(R.x0 + o, ym, am)
    else if (wall === 'E') g.rotateY(-Math.PI / 2).translate(R.x1 - o, ym, am)
    else if (wall === 'N') g.translate(am, ym, R.z0 + o)
    else g.rotateY(Math.PI).translate(am, ym, R.z1 - o)
    const p = g.attributes.position
    const uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const u = wall === 'N' ? p.getX(i) : wall === 'S' ? -p.getX(i) : wall === 'W' ? -p.getZ(i) : p.getZ(i)
      uv.setXY(i, u / tileU, (p.getY(i) - Y) / tileV)
    }
    return add(S, g, mat)
  }
  const roomBox = (geoFn, mat, wall, a, y, len, h, depth, o) => {
    const n = o + depth / 2
    if (wall === 'N') return add(S, geoFn(len, h, depth), mat, a, y, R.z0 + n)
    if (wall === 'S') return add(S, geoFn(len, h, depth), mat, a, y, R.z1 - n)
    return add(S, geoFn(depth, h, len), mat, wall === 'W' ? R.x0 + n : R.x1 - n, y, a)
  }
  const tiled = (w, d, tile) => {
    const g = new PlaneGeometry(w, d)
    const p = g.attributes.position
    const uv = g.attributes.uv
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, p.getY(i) / tile)
    return g
  }
  // Carpet floor (+ a collider: the old curb / road under it sit lower).
  add(S, tiled(RW, RD, 3).rotateX(-Math.PI / 2), M.carpet, rcx, Y + 0.012, rcz)
  solidBox(RW / 2 + 0.3, 0.3, RD / 2 + 0.3, rcx, Y - 0.3, rcz)
  // Ceiling (faces down).
  add(S, tiled(RW, RD, 3).rotateX(Math.PI / 2), M.ceiling, rcx, rTop - 0.02, rcz)
  // Cladding on the four walls (the north one around the doorway).
  // West / east walls: a doorway each (ROOMS.door) into the Canteen / the Training Room.
  const SD = ROOMS.door
  const sd0 = SD.z - SD.half
  const sd1 = SD.z + SD.half
  for (const w of ['W', 'E']) {
    roomQuad(M.skin, w, R.z0, sd0, Y, rTop, ro, 4, H.height)
    roomQuad(M.skin, w, sd1, R.z1, Y, rTop, ro, 4, H.height)
    roomQuad(M.skin, w, sd0, sd1, Y + SD.h, rTop, ro, 4, H.height)
  }
  roomQuad(M.skin, 'S', R.x0, R.x1, Y, rTop, ro, 4, H.height)
  roomQuad(M.skin, 'N', R.x0, -dHalf, Y, rTop, ro, 4, H.height)
  roomQuad(M.skin, 'N', dHalf, R.x1, Y, rTop, ro, 4, H.height)
  roomQuad(M.skin, 'N', -dHalf, dHalf, dTop, rTop, ro, 4, H.height)
  // Outer shell (seen from the walkway) + its colliders: west, east, south walls and the roof.
  const T = 0.3
  const shell = (w, h, d, x, y, z) => {
    add(S, new BoxGeometry(w, h, d), M.outer, x, y, z)
    solidBox(w / 2, h / 2, d / 2, x, y, z)
  }
  for (const x of [R.x0 - T / 2, R.x1 + T / 2]) {
    const lo = sd0 - (R.z0 - T)
    const hi = R.z1 + T - sd1
    shell(T, rTop + T, lo, x, (rTop + T) / 2, R.z0 - T + lo / 2)
    shell(T, rTop + T, hi, x, (rTop + T) / 2, sd1 + hi / 2)
    shell(T, rTop + T - SD.h - Y, sd1 - sd0, x, (rTop + T + SD.h + Y) / 2, SD.z)
    // door jambs + lintel in the blue frame colour
    for (const z of [sd0 - 0.25, sd1 + 0.25]) {
      add(S, rbox(0.7, SD.h + 0.5, 0.5, 0.06, 1), M.pillar, x, Y + (SD.h + 0.5) / 2, z)
      solidBox(0.35, (SD.h + 0.5) / 2, 0.25, x, Y + (SD.h + 0.5) / 2, z)
    }
    add(S, rbox(0.7, 0.5, sd1 - sd0 + 1, 0.06, 1), M.pillar, x, Y + SD.h + 0.25, SD.z)
    add(S, new BoxGeometry(0.7, 0.03, sd1 - sd0), M.pillar, x, Y + 0.015, SD.z) // threshold
  }
  shell(RW, rTop + T, T, rcx, (rTop + T) / 2, R.z1 + T / 2)
  shell(RW + 2 * T, T, RD + T, rcx, rTop + T / 2, rcz + T / 2)
  // Door frame through the wall (hall skin at z0 - frontOff .. room skin at z0 + 0.05).
  const wallZ = R.z0 + (ro - fo) / 2
  const wallD = fo + ro + 0.2
  for (const s of [-1, 1]) {
    add(S, rbox(0.5, R.doorH + 0.5, wallD, 0.06, 1), M.pillar, s * (dHalf + 0.25), Y + (R.doorH + 0.5) / 2, wallZ)
    solidBox(0.25, (R.doorH + 0.5) / 2, wallD / 2, s * (dHalf + 0.25), Y + (R.doorH + 0.5) / 2, wallZ)
  }
  add(S, rbox(2 * fJ, 0.5, wallD, 0.06, 1), M.pillar, 0, dTop + 0.25, wallZ)
  solidBox(fJ, 0.25, wallD / 2, 0, dTop + 0.25, wallZ)
  add(S, new BoxGeometry(2 * dHalf, 0.03, wallD), M.pillar, 0, Y + 0.015, wallZ) // threshold
  // Chunky blue pillars (plinth + cap) round the walls, flanking the doors.
  const rPillar = (x, z) => {
    add(S, rbox(0.9, R.h, 0.9, 0.1, 1), M.pillar, x, Y + R.h / 2, z)
    add(S, rbox(1.06, 1.2, 1.06, 0.08, 1), M.band, x, Y + 0.6, z)
    add(S, rbox(1.06, 0.4, 1.06, 0.08, 1), M.band, x, rTop - 0.2, z)
    solidBox(0.45, R.h / 2, 0.45, x, Y + R.h / 2, z)
  }
  for (const z of [R.z0 + 0.5, 1.1, R.z1 - 0.5]) {
    rPillar(R.x0 + 0.5, z)
    rPillar(R.x1 - 0.5, z)
  }
  for (const x of [-9, -(fJ + 0.7), fJ + 0.7, 9]) rPillar(x, R.z0 + 0.5)
  for (const x of [-7.5, 0, 7.5]) rPillar(x, R.z1 - 0.5)
  // Deep-blue beam all round at 6 m, ceiling beams across and along.
  for (const w of ['W', 'E']) roomBox(fr, M.pillar, w, rcz, Y + 6.2, RD - 0.1, 0.55, 0.42, ro)
  for (const w of ['N', 'S']) roomBox(fr, M.pillar, w, rcx, Y + 6.2, RW - 0.1, 0.55, 0.42, ro)
  for (const z of [-8.5, -3.5, 1.5, 6.0]) add(S, rbox(RW - 0.2, 0.5, 0.42, 0.06, 1), M.pillar, rcx, rTop - 0.27, z)
  for (const x of [-7.5, 7.5]) add(S, rbox(0.42, 0.42, RD - 0.2, 0.06, 1), M.pillar, x, rTop - 0.24, rcz)
  // Hanging light strips.
  {
    const RL = LOBBY.roomLights
    const wire = pole(0.01, 0.06, rTop - (Y + RL.y), 4)
    for (const x of RL.xs) {
      for (const z of RL.zs) {
        add(S, housing, M.white, x, Y + RL.y + 0.06, z)
        add(S, diffuser, M.light, x, Y + RL.y - 0.01, z)
        for (const s of [-1, 1]) add(S, wire, M.chrome, x, Y + RL.y, z + s * 1.6)
      }
    }
  }

  // --- 2. Blue waiting benches (back-to-back pairs) -------------------------------------------------
  const seats = []
  const B = LOBBY.benches
  const panG = roundSlab(0.72, 0.6, 0.07, 0.14, 0.02)
  const backG = rbox(0.72, 0.62, 0.07, 0.03, 1)
  const bracketG = new BoxGeometry(0.06, 0.08, 0.42)
  const armG = rbox(0.07, 0.05, 0.46, 0.02, 1)
  const armPostG = new BoxGeometry(0.04, 0.2, 0.04)
  const beamG = rbox(B.perBench * B.pitch + 0.2, 0.08, 0.16, 0.03, 1)
  const spineG = rbox(B.perBench * B.pitch + 0.1, 0.42, 0.06, 0.02, 1)
  const legG = rbox(0.1, 0.36, 0.1, 0.02, 1)
  const footG = rbox(0.14, 0.05, 1.3, 0.02, 1)
  for (const [xc, zc] of B.rows) {
    for (let k = 0; k < B.perBench; k++) {
      const x = xc + (k - (B.perBench - 1) / 2) * B.pitch
      for (const s of [-1, 1]) {
        const zp = zc + s * 0.42
        add(S, panG, M.seat, x, Y + 0.465, zp)
        add(S, backG, M.seat, x, Y + 0.86, zc + s * 0.11, 0, -s * 0.12)
        add(S, bracketG, M.chrome, x, Y + 0.39, zc + s * 0.3)
        seats.push({
          seat: { x, y: Y + 0.5, z: zp, yaw: s > 0 ? 0 : Math.PI },
          stand: { x, y: Y, z: zp + s * 0.8 },
        })
      }
    }
    for (let k = 0; k <= B.perBench; k++) {
      const x = xc + (k - B.perBench / 2) * B.pitch
      for (const s of [-1, 1]) {
        add(S, armG, M.white, x, Y + 0.7, zc + s * 0.42)
        add(S, armPostG, M.chrome, x, Y + 0.58, zc + s * 0.3)
      }
    }
    add(S, beamG, M.chrome, xc, Y + 0.38, zc)
    add(S, spineG, M.white, xc, Y + 0.62, zc)
    for (const e of [-1, 1]) {
      const lx = xc + e * (B.perBench * B.pitch * 0.5 - 0.35)
      add(S, legG, M.white, lx, Y + 0.18, zc)
      add(S, footG, M.white, lx, Y + 0.025, zc)
    }
    solidBox((B.perBench * B.pitch) / 2 + 0.05, 0.55, 0.48, xc, Y + 0.55, zc)
  }

  // --- 3. Palms, crates, scaffolding rack ------------------------------------------------------------
  const potG = lathe([[0, 0], [0.34, 0], [0.38, 0.04], [0.46, 0.66], [0.52, 0.68], [0.52, 0.78], [0.45, 0.78], [0.44, 0.72]], 14)
  const soilG = new CylinderGeometry(0.44, 0.44, 0.02, 14).translate(0, 0.72, 0)
  const trunkG = pole(0.1, 0.7, 2.5, 7, 0.07)
  const ringG = new CylinderGeometry(0.115, 0.115, 0.08, 7)
  const frondG = rbox(0.42, 0.05, 1.7, 0.02, 1).translate(0, 0, 0.85)
  const palm = (x, z) => {
    add(S, potG, M.white, x, Y, z)
    add(S, soilG, M.soil, x, Y, z)
    add(S, trunkG, M.trunk, x, Y, z)
    for (let k = 0; k < 4; k++) add(S, ringG, M.trunk, x, Y + 1.0 + k * 0.38, z)
    for (let k = 0; k < 7; k++) add(S, frondG, k % 2 ? M.leafLight : M.leaf, x, Y + 2.5, z, (k / 7) * Math.PI * 2 + 0.3, 0.35 + (k % 3) * 0.12)
    for (let k = 0; k < 3; k++) add(S, frondG, M.leafLight, x, Y + 2.55, z, k * 2.1 + 1, -0.5).scale.set(0.8, 1, 0.6)
    solidPole(0.5, Y + 0.8, x, z)
  }
  for (const [x, z] of LOBBY.palms) palm(x, z)
  const crateG = new BoxGeometry(1.1, 1.1, 1.1)
  const crateSmall = new BoxGeometry(0.55, 0.55, 0.55)
  const crate = (x, y, z, ry = 0, g = crateG) => add(S, g, M.crate, x, y, z, ry)
  // NW corner: a crate stack beside the rack.
  crate(-27.3, Y + 0.55, -13.3, 0.05)
  crate(-26.1, Y + 0.55, -13.4, -0.08)
  crate(-27.2, Y + 0.55, -14.5, 0.12)
  crate(-26.75, Y + 1.65, -13.55, 0.3)
  solidBox(1.2, 1.1, 1.2, -26.7, Y + 1.1, -13.9)
  // NE corner: two crates by the exit.
  crate(28.4, Y + 0.55, -13.0, 0.1)
  crate(28.35, Y + 1.65, -13.05, -0.25)
  solidBox(0.62, 1.1, 0.62, 28.4, Y + 1.1, -13.0)
  // Scaffolding / shelving rack along the west wall (lavender pipes, plank shelves, boxes).
  {
    const x0 = H.x0 + 0.3
    const x1 = H.x0 + 1.05
    const z0 = -12.9
    const z1 = -16.3
    const hh = 3.2
    const up = pole(0.05, 0, hh, 8)
    const railZ = new CylinderGeometry(0.04, 0.04, z0 - z1, 8).rotateX(Math.PI / 2)
    const railX = new CylinderGeometry(0.04, 0.04, x1 - x0, 8).rotateZ(Math.PI / 2)
    const diag = Math.hypot(z0 - z1, 1.0)
    const braceG = new CylinderGeometry(0.03, 0.03, diag, 6).rotateX(Math.PI / 2)
    const zm = (z0 + z1) / 2
    for (const x of [x0, x1]) for (const z of [z0, zm, z1]) add(S, up, M.pipe, x, Y, z)
    for (const y of [0.15, 1.15, 2.15, hh]) {
      for (const x of [x0, x1]) add(S, railZ, M.pipe, x, Y + y, zm)
      for (const z of [z0, z1]) add(S, railX, M.pipe, (x0 + x1) / 2, Y + y, z)
    }
    for (const x of [x0, x1]) add(S, braceG, M.pipe, x, Y + 2.65, zm, 0, Math.atan2(1.0, z0 - z1))
    const shelfG = rbox(x1 - x0 + 0.12, 0.06, z0 - z1 + 0.1, 0.02, 1)
    for (const y of [0.2, 1.2, 2.2]) add(S, shelfG, M.wood, (x0 + x1) / 2, Y + y, zm)
    crate((x0 + x1) / 2, Y + 0.5, -13.5, 0.1, crateSmall)
    crate((x0 + x1) / 2, Y + 0.5, -14.2, -0.1, crateSmall)
    crate((x0 + x1) / 2, Y + 1.5, -15.4, 0.2, crateSmall)
    add(S, rbox(0.5, 0.4, 0.6, 0.05, 1), M.white, (x0 + x1) / 2, Y + 1.43, -13.6, 0.1)
    add(S, rbox(0.45, 0.5, 0.5, 0.05, 1), M.seat, (x0 + x1) / 2, Y + 2.48, -14.6, -0.15)
    crate((x0 + x1) / 2, Y + 2.5, -15.6, 0, crateSmall)
    solidBox((x1 - x0) / 2 + 0.08, hh / 2, (z0 - z1) / 2 + 0.08, (x0 + x1) / 2, Y + hh / 2, zm)
  }

  // --- 4. Booths: Store (shop) + Tickets, Exit doorway ----------------------------------------------
  // Local space: counter centre at the origin, customers at +Z, back panel against the wall at -Z.
  const booth = (word, bx, bz, yaw) => {
    const g = new Group()
    g.position.set(bx, Y, bz)
    g.rotation.y = yaw
    S.add(g)
    add(g, rbox(5.2, 3.7, 0.2, 0.05, 1), M.pillar, 0, 1.85, -2.5) // back panel
    for (const s of [-1, 1]) add(g, rbox(0.26, 3.7, 2.95, 0.06, 1), M.white, s * 2.5, 1.85, -1.12) // side walls
    add(g, rbox(4.7, 1.1, 0.8, 0.06, 1), M.white, 0, 0.55, 0) // counter body
    add(g, new BoxGeometry(4.72, 0.16, 0.02), M.seat, 0, 0.78, 0.41) // blue stripe
    add(g, new BoxGeometry(4.72, 0.08, 0.02), M.band, 0, 0.06, 0.41) // kick
    add(g, roundSlab(5.0, 1.0, 0.08, 0.12, 0.02), M.wood, 0, 1.14, 0.02) // counter top / window ledge
    add(g, rbox(5.4, 0.95, 0.26, 0.06, 1), M.black, 0, 3.55, 0.3) // fascia
    add(g, atlasPlane(3.2, 0.8, ATLAS_ROWS[word]), M.sign, 0, 3.55, 0.435)
    add(g, rbox(5.5, 0.14, 3.3, 0.05, 1), M.white, 0, 4.1, -1.05) // roof
    add(g, new BoxGeometry(5.0, 0.06, 0.06), M.cyan, 0, 3.02, 0.36) // light line under the fascia
    // Shelves on the back panel with stock.
    const shelfG = rbox(4.2, 0.06, 0.4, 0.02, 1)
    for (const y of [1.5, 2.35]) add(g, shelfG, M.wood, 0, y, -2.2)
    const stock = [[-1.6, 1.8, M.crate], [-0.9, 1.75, M.seat], [0.2, 1.8, M.crate], [1.3, 1.75, M.white], [-1.2, 2.62, M.white], [0.6, 2.65, M.crate], [1.6, 2.62, M.seat]]
    for (const [x, y, m] of stock) add(g, m === M.crate ? crateSmall : rbox(0.45, 0.45, 0.3, 0.05, 1), m, x, y, -2.15)
    // Laptop on the counter, screen toward the shopkeeper (-Z).
    add(g, rbox(0.46, 0.025, 0.32, 0.01, 1), M.black, 0.8, 1.193, -0.12)
    const lid = new Group()
    lid.position.set(0.8, 1.2, 0.04)
    lid.rotation.x = 0.22
    g.add(lid)
    add(lid, rbox(0.46, 0.32, 0.02, 0.01, 1), M.black, 0, 0.16, 0)
    add(lid, atlasPlane(0.42, 0.21, ATLAS_ROWS.screen, 0, 0.5), M.sign, 0, 0.165, -0.012, Math.PI)
    // Colliders: counter + side walls (the back panel is against the hall wall).
    solidLocal(g, 2.35, 0.6, 0.42, 0, 0.6, 0)
    for (const s of [-1, 1]) solidLocal(g, 0.14, 1.85, 1.5, s * 2.5, 1.85, -1.12)
    return g
  }
  booth('Tickets', LOBBY.tickets.x, LOBBY.tickets.z, Math.PI / 2)
  // The shop: an L-shaped reception desk in the waiting room with a laptop, the shopkeeper behind it.
  const dk = LOBBY.desk
  {
    const g = new Group()
    g.position.set(dk.x, Y, dk.z)
    S.add(g)
    add(g, rbox(5.0, 1.12, 0.9, 0.08, 1), M.desk, 0, 0.56, 0) // counter
    add(g, rbox(0.9, 1.12, 2.4, 0.08, 1), M.desk, 2.95, 0.56, -0.75) // return toward the door side
    add(g, roundSlab(5.4, 1.1, 0.08, 0.14, 0.02), M.white, 0.2, 1.16, 0.02) // top
    add(g, roundSlab(1.1, 2.6, 0.08, 0.14, 0.02), M.white, 2.95, 1.16, -0.75)
    add(g, new BoxGeometry(5.02, 0.14, 0.02), M.seat, 0, 0.82, 0.46) // blue stripe
    add(g, new BoxGeometry(5.02, 0.1, 0.02), M.band, 0, 0.05, 0.46) // kick
    add(g, new BoxGeometry(0.02, 0.14, 2.42), M.seat, 3.41, 0.82, -0.75)
    add(g, rbox(0.46, 0.025, 0.32, 0.01, 1), M.black, 0.9, 1.213, -0.12) // laptop base
    const lid = new Group()
    lid.position.set(0.9, 1.22, 0.04)
    lid.rotation.x = 0.22
    g.add(lid)
    add(lid, rbox(0.46, 0.32, 0.02, 0.01, 1), M.black, 0, 0.16, 0)
    add(lid, atlasPlane(0.42, 0.21, ATLAS_ROWS.screen, 0, 0.5), M.sign, 0, 0.165, -0.012, Math.PI)
    add(g, rbox(0.35, 0.05, 0.25, 0.01, 1), M.white, -1.0, 1.225, -0.1) // papers
    add(g, rbox(0.7, 0.9, 0.7, 0.05, 1), M.black, -1.4, 0.45, -1.35) // stool behind
    solidBox(2.55, 0.6, 0.47, dk.x, Y + 0.6, dk.z)
    solidBox(0.47, 0.6, 1.22, dk.x + 2.95, Y + 0.6, dk.z - 0.75)
  }
  const shop = {
    x: dk.x - 0.2, // shopkeeper behind the counter
    z: dk.z - 1.1,
    yaw: 0, // facing +Z (customers)
    front: { x: dk.x, z: dk.z + 1.4 },
    radius: 2.0,
  }
  // Exit doorway (decor) on the east wall.
  {
    const g = new Group()
    g.position.set(H.x1 - 0.14, Y, LOBBY.exitDoor.z)
    g.rotation.y = -Math.PI / 2 // local +Z = into the hall (-X)
    S.add(g)
    for (const s of [-1, 1]) add(g, rbox(0.3, 3.5, 0.3, 0.06, 1), M.black, s * 1.45, 1.75, 0)
    add(g, rbox(3.2, 0.3, 0.3, 0.06, 1), M.black, 0, 3.6, 0)
    for (const s of [-1, 1]) {
      add(g, rbox(1.28, 3.35, 0.08, 0.03, 1), M.door, s * 0.65, 1.7, -0.04)
      add(g, new BoxGeometry(0.5, 0.9, 0.02), M.doorGlass, s * 0.65, 2.4, 0.005)
      add(g, new CylinderGeometry(0.03, 0.03, 0.9, 8).rotateZ(Math.PI / 2), M.chrome, s * 0.62, 1.15, 0.06)
    }
    add(g, rbox(2.4, 0.7, 0.2, 0.05, 1), M.black, 0, 4.25, 0.02)
    add(g, atlasPlane(2.0, 0.5, ATLAS_ROWS.Exit), M.sign, 0, 4.25, 0.125)
  }

  // --- 5. Hammer pedestal (static part) -------------------------------------------------------------
  const HM = LOBBY.hammer
  add(S, lathe([[0, 0], [1.28, 0], [1.32, 0.1], [1.22, 0.18], [1.0, 0.24], [0.92, 0.82], [1.12, 0.88], [1.14, 1.0], [0, 1.0]], 28), M.pillar, HM.x, Y, HM.z)
  add(S, new CylinderGeometry(0.98, 0.98, 0.02, 28), M.white, HM.x, Y + 1.0, HM.z)
  add(S, ring(1.08, 0.045, 40, 6).rotateX(Math.PI / 2), M.cyan, HM.x, Y + 0.99, HM.z)
  add(S, ring(1.27, 0.04, 40, 6).rotateX(Math.PI / 2), M.cyan, HM.x, Y + 0.12, HM.z)
  solidPole(1.15, Y + 1.0, HM.x, HM.z)

  // --- 6. Leaderboards (static frames) ---------------------------------------------------------------
  const BW = 2.8
  const BH = (BW * BOARD_H) / BOARD_W
  const boards = []
  for (const bd of LOBBY.boards) {
    const g = new Group()
    g.position.set(bd.x, Y, bd.z)
    g.rotation.y = -Math.PI / 2 // faces -X (into the hall)
    S.add(g)
    const cy = 3.4
    for (const s of [-1, 1]) {
      add(g, rbox(0.22, cy + BH / 2 + 0.5, 0.22, 0.04, 1), M.boardWood, s * (BW / 2 + 0.2), (cy + BH / 2 + 0.5) / 2, -0.05)
      add(g, rbox(0.5, 0.12, 0.7, 0.03, 1), M.boardWood, s * (BW / 2 + 0.2), 0.06, -0.05) // foot
    }
    add(g, rbox(BW + 0.5, BH + 0.4, 0.16, 0.05, 1), M.boardWood, 0, cy, -0.1) // back panel + frame
    add(g, rbox(BW + 0.9, 0.36, 0.3, 0.08, 1), M.boardWood, 0, cy + BH / 2 + 0.35, -0.05) // crest
    add(g, rbox(BW + 0.4, 0.16, 0.24, 0.04, 1), M.boardWood, 0, cy - BH / 2 - 0.3, -0.05) // lower rail
    for (const s of [-1, 1]) add(g, new BoxGeometry(0.1, BH + 0.2, 0.1), M.wood, s * (BW / 2 + 0.06), cy, 0.0) // frame lips
    add(g, new BoxGeometry(BW + 0.22, 0.1, 0.1), M.wood, 0, cy + BH / 2 + 0.06, 0.0)
    add(g, new BoxGeometry(BW + 0.22, 0.1, 0.1), M.wood, 0, cy - BH / 2 - 0.06, 0.0)
    solidBox(0.2, (cy + BH / 2 + 0.5) / 2, BW / 2 + 0.35, bd.x, Y + (cy + BH / 2 + 0.5) / 2, bd.z)
    // Live screen (own canvas + material).
    const c = canvas(BOARD_W, BOARD_H)
    const ctx = c.getContext('2d')
    const t = canvasTex(c)
    const screen = new Mesh(new PlaneGeometry(BW, BH), new MeshBasicMaterial({ map: t, toneMapped: false }))
    screen.position.set(bd.x - 0.06, Y + cy, bd.z)
    screen.rotation.y = -Math.PI / 2
    scene.add(screen)
    const board = {
      title: bd.title,
      rows: [],
      x: bd.x,
      z: bd.z,
      setRows(title, rows) {
        if (title) board.title = title
        board.rows = rows || []
        drawLeaderboard(ctx, board.title, board.rows)
        t.needsUpdate = true
      },
    }
    board.setRows(bd.title, Array.from({ length: 10 }, () => ({ name: '---', value: '-' })))
    boards.push(board)
  }

  // --- Bake the static lobby -----------------------------------------------------------------------
  const baked = bake(S, false)
  // The wall skins + brick cast too: they keep the sun (through the old facade / side glass) off the floor.
  const shadowMats = new Set([M.white, M.seat, M.crate, M.wood, M.black, M.boardWood, M.pillar, M.pipe, M.leaf, M.leafLight, M.skin, M.brick, M.outer, M.desk])
  baked.traverse((o) => {
    if (!o.isMesh) return
    o.receiveShadow = true
    o.castShadow = shadowMats.has(o.material)
  })
  scene.add(baked)

  // --- 1c. The double doors into the hall: they swing open (into the hall) when someone comes close -----
  const door = { open: 0, leaves: [] }
  {
    const lw = dHalf - 0.04
    const lh = R.doorH - 0.06
    for (const s of [-1, 1]) {
      const pivot = new Group()
      pivot.position.set(s * dHalf, Y, wallZ)
      const lg = new Group()
      const cx = (-s * lw) / 2
      add(lg, rbox(lw, lh, 0.1, 0.03, 1), M.doorLeaf, cx, lh / 2 + 0.03, 0)
      for (const f of [-1, 1]) {
        add(lg, new BoxGeometry(lw - 0.24, 1.15, 0.02), M.band, cx, 0.72, f * 0.055) // dark kick panel
        add(lg, new BoxGeometry(lw - 0.24, 0.05, 0.02), M.white, cx, 1.36, f * 0.055)
        add(lg, rbox(0.07, 0.55, 0.06, 0.02, 1), M.chrome, -s * (lw - 0.22), 1.75, f * 0.08) // handle
      }
      lg.traverse((o) => {
        if (o.isMesh) o.castShadow = o.receiveShadow = true
      })
      pivot.add(lg)
      scene.add(pivot)
      door.leaves.push({ pivot, s })
    }
  }

  // --- 4b. "SHOP" tag floating over the shopkeeper ----------------------------------------------------
  const tagC = canvas(256, 112)
  const tagCtx = tagC.getContext('2d')
  drawShopTag(tagCtx)
  const tagTex = canvasTex(tagC)
  const shopTag = new Sprite(new SpriteMaterial({ map: tagTex, transparent: true, depthWrite: false, fog: false }))
  shopTag.scale.set(1.6, (1.6 * 112) / 256, 1)
  shopTag.position.set(shop.x, Y + 2.95, shop.z)
  shopTag.renderOrder = 10
  scene.add(shopTag)

  // --- 5b. The Ban Hammer: floating, spinning, with a glowing floor ring + price tag ----------------
  const floorRing = new Mesh(new RingGeometry(HM.r - 0.2, HM.r, 48).rotateX(-Math.PI / 2), glow(P.cyan, 0.8))
  floorRing.position.set(HM.x, Y + 0.025, HM.z)
  floorRing.renderOrder = 2
  scene.add(floorRing)
  const hg = new Group()
  add(hg, pole(0.085, -1.25, 0.95, 10), M.black) // handle
  add(hg, pole(0.11, -1.22, -0.7, 10), M.hammerBlue) // grip
  for (const y of [-1.2, -0.95, -0.72]) add(hg, new CylinderGeometry(0.125, 0.125, 0.05, 10), M.black, 0, y, 0)
  add(hg, lathe([[0, -1.44], [0.12, -1.42], [0.16, -1.34], [0.13, -1.25], [0, -1.25]], 10), M.black) // pommel
  add(hg, rbox(0.3, 0.3, 0.3, 0.05, 1), M.black, 0, 0.95, 0) // collar
  add(hg, rbox(1.5, 0.74, 0.74, 0.1, 2), M.hammerBlue, 0, 1.25, 0) // head
  for (const s of [-1, 1]) {
    add(hg, rbox(0.16, 0.88, 0.88, 0.06, 1), M.black, s * 0.8, 1.25, 0) // striking faces
    add(hg, new BoxGeometry(0.06, 0.77, 0.77), M.cyan, s * 0.42, 1.25, 0) // glowing bands
  }
  const hammerMesh = bake(hg, true)
  const hammerSpin = new Group()
  const hammerTilt = new Group()
  hammerTilt.rotation.z = 0.32
  hammerTilt.add(hammerMesh)
  hammerSpin.add(hammerTilt)
  const hammerBaseY = Y + 2.85
  hammerSpin.position.set(HM.x, hammerBaseY, HM.z)
  scene.add(hammerSpin)
  const priceC = canvas(384, 112)
  const priceCtx = priceC.getContext('2d')
  const priceTex = canvasTex(priceC)
  const priceTag = new Sprite(new SpriteMaterial({ map: priceTex, transparent: true, depthWrite: false, fog: false }))
  priceTag.scale.set(2.9, (2.9 * 112) / 384, 1)
  const priceBaseY = Y + 5.0
  priceTag.position.set(HM.x, priceBaseY, HM.z)
  priceTag.renderOrder = 10
  scene.add(priceTag)
  let priceText = HM.price
  let owned = false
  const redrawPrice = () => {
    drawPrice(priceCtx, priceText, owned)
    priceTex.needsUpdate = true
  }
  redrawPrice()
  const hammer = {
    x: HM.x,
    z: HM.z,
    r: HM.r,
    group: hammerSpin,
    setPrice(text) {
      priceText = String(text)
      redrawPrice()
    },
    setOwned(on) {
      owned = !!on
      redrawPrice()
    },
  }

  // --- 7. LINE UP HERE: floating sign, bobbing block + arrow, floor arrows + stripe -----------------
  const lineGroup = new Group()
  scene.add(lineGroup)
  const luC = canvas(512, 176)
  const luCtx = luC.getContext('2d')
  drawLineUp(luCtx)
  const luTex = canvasTex(luC)
  const luSign = new Sprite(new SpriteMaterial({ map: luTex, transparent: true, depthWrite: false, fog: false }))
  // Over the waiting room's double doors (room side): sign, then the bobbing block + arrow pointing down.
  luSign.scale.set(6.4, (6.4 * 176) / 512, 1)
  const signBaseY = Y + 8.25
  luSign.position.set(0, signBaseY, R.z0 + 0.8)
  luSign.renderOrder = 10
  lineGroup.add(luSign)
  // Yellow block + downward triangle, with a dark inverted-hull outline; faces the entrance.
  const yellowMat = new MeshStandardMaterial({ color: P.yellow, emissive: '#ffb000', emissiveIntensity: 0.35, roughness: 0.35 })
  const outlineMat = new MeshBasicMaterial({ color: '#2b1a00', side: BackSide })
  const blockG = nonIndexed(rbox(0.95, 0.95, 0.95, 0.12, 2))
  const triShape = new Shape()
  triShape.moveTo(-0.75, 0.5)
  triShape.lineTo(0.75, 0.5)
  triShape.lineTo(0, -0.62)
  triShape.closePath()
  const triG = nonIndexed(new ExtrudeGeometry(triShape, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 2 }).translate(0, 0, -0.18))
  const keep = (g) => {
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n)
    g.clearGroups()
    return g
  }
  const markG = mergeGeometries([keep(blockG.clone().translate(0, 1.25, 0)), keep(triG.clone())])
  const markOutG = mergeGeometries([keep(blockG.clone().scale(1.09, 1.09, 1.09).translate(0, 1.25, 0)), keep(triG.clone().scale(1.1, 1.1, 1.25))])
  const bob = new Group()
  bob.add(new Mesh(markG, yellowMat), new Mesh(markOutG, outlineMat))
  const bobBaseY = Y + 5.3
  bob.position.set(0, bobBaseY, R.z0 + 1.2)
  const faceYaw = 0 // toward the waiting room
  bob.rotation.y = faceYaw
  lineGroup.add(bob)
  // Floor: yellow stripe + thick arrows from the middle of the waiting room to the doors, then on a
  // curve from the doorway (hall side) to the join zone.
  const roomCurve = new QuadraticBezierCurve(new Vector2(0, 5.0), new Vector2(0, -3), new Vector2(0, R.z0 + 1.1))
  const arrowMat = new MeshStandardMaterial({ color: P.yellow, emissive: '#ffb000', emissiveIntensity: 0.4, roughness: 0.4, side: DoubleSide })
  const edgeMat = new MeshStandardMaterial({ color: '#c27400', roughness: 0.6 })
  const arrowShape = new Shape()
  arrowShape.moveTo(-0.3, -1.0)
  arrowShape.lineTo(0.3, -1.0)
  arrowShape.lineTo(0.3, 0.12)
  arrowShape.lineTo(0.7, 0.12)
  arrowShape.lineTo(0, 1.0)
  arrowShape.lineTo(-0.7, 0.12)
  arrowShape.lineTo(-0.3, 0.12)
  arrowShape.closePath()
  const arrowG = new ExtrudeGeometry(arrowShape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.04, bevelSegments: 1 })
  arrowG.rotateX(-Math.PI / 2).translate(0, 0.02, 0) // lies on the floor, points -Z
  const edgeG = arrowG.clone().scale(1.14, 0.6, 1.1)
  const floorDeco = new Group()
  // (The hall needs no arrows any more: the lane starts right behind the doors.)
  const bigArrow = arrowG.clone().scale(1.5, 1, 1.5)
  const bigEdge = edgeG.clone().scale(1.5, 1, 1.5)
  add(floorDeco, ribbon(roomCurve, 0.45, 20, Y + 0.026), arrowMat)
  for (const t of [0.12, 0.42, 0.72]) {
    const p = roomCurve.getPoint(t)
    add(floorDeco, bigArrow, arrowMat, p.x, Y + 0.022, p.y)
    add(floorDeco, bigEdge, edgeMat, p.x, Y + 0.018, p.y)
  }
  const floorBaked = bake(floorDeco, false)
  floorBaked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  lineGroup.add(floorBaked)
  const lineUp = {
    group: lineGroup,
    setVisible(on) {
      lineGroup.visible = !!on
    },
  }

  // Repaint every canvas once Fredoka has loaded.
  fontReady.then(() => {
    drawAtlas(atlasCtx)
    atlasTex.needsUpdate = true
    drawLineUp(luCtx)
    luTex.needsUpdate = true
    redrawPrice()
    drawShopTag(tagCtx)
    tagTex.needsUpdate = true
    for (const b of boards) b.setRows(b.title, b.rows)
  })

  // --- 8. Animation ------------------------------------------------------------------------------------
  return {
    seats,
    shop,
    hammer,
    boards,
    lineUp,
    door,
    update(dt, t, actors = []) {
      // Doors: open while anyone is near the doorway (either side).
      let near = false
      for (const a of actors) if (Math.abs(a.x) < 3.4 && a.z > R.z0 - 4.5 && a.z < R.z0 + 4) near = true
      door.open += Math.sign((near ? 1 : 0) - door.open) * Math.min(Math.abs((near ? 1 : 0) - door.open), dt * 2.6)
      const e = door.open * door.open * (3 - 2 * door.open)
      for (const l of door.leaves) l.pivot.rotation.y = -l.s * e * 1.45
      hammerSpin.rotation.y = t * 0.9
      hammerSpin.position.y = hammerBaseY + Math.sin(t * 1.7) * 0.15
      priceTag.position.y = priceBaseY + Math.sin(t * 1.7) * 0.15
      const pulse = 0.5 + 0.5 * Math.sin(t * 3)
      floorRing.scale.setScalar(1 + pulse * 0.06)
      floorRing.material.opacity = 0.45 + pulse * 0.45
      if (!lineGroup.visible) return
      bob.position.y = bobBaseY + Math.sin(t * 3) * 0.15
      bob.rotation.y = faceYaw + Math.sin(t * 1.2) * 0.35
      luSign.position.y = signBaseY + Math.sin(t * 2) * 0.12
      arrowMat.emissiveIntensity = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * 4))
      yellowMat.emissiveIntensity = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(t * 4))
    },
  }
}
