// The rocket lobby's hall floor + furniture under spaceport/lobby.js's walls and ceiling: periwinkle
// tile floor, a warm maroon queue carpet with lavender stanchions + red ropes, Captain Cosmo in his
// space suit (spaceport/cosmo.js) at the head of the line with a yellow check-in pad, fern planters and the floating QUEUE HERE marker.
// Static parts are baked (one mesh per material); repeated bits share geometry before baking.
import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Shape,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { AIRPORT, QUEUE } from '../config.js'
import { bake } from '../bake.js'
import { lathe, pole, rbox, roundRectShape, roundSlab } from '../detail.js'
import { label, neon, solidBox, solidPole } from '../propkit.js'
import { makeCosmo } from '../spaceport/cosmo.js'
import { RAPIER, addFixed } from '../physics.js'
import { mulberry32 } from '../textures.js'
import { tex } from './paint.js'

const H = AIRPORT.hall
const Y = AIRPORT.walkY
const FONT = 'Fredoka, "Arial Rounded MT Bold", Arial, sans-serif'

function box(parent, w, h, d, mat, x, y, z) {
  const m = new Mesh(new BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function plane(parent, w, h, mat, x, y, z, ry = 0, tileX = 0, tileY = 0) {
  const g = new PlaneGeometry(w, h)
  if (tileX) {
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tileX, (uv.getY(i) * h) / tileY)
  }
  g.rotateY(ry)
  const m = new Mesh(g, mat)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
// Places a (shared) geometry; bake() later merges everything per material.
export function add(parent, geo, mat, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}
// A picture frame / bezel: outer rounded rect minus an inner one, extruded along Z, centred.
export function frameGeo(ow, oh, or, iw, ih, ir, depth, curve = 4) {
  const s = roundRectShape(ow, oh, Math.max(0.005, or))
  s.holes.push(roundRectShape(iw, ih, Math.max(0.005, ir)))
  return new ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: curve }).translate(0, 0, -depth / 2)
}
function scaleU(g, k) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k)
  return g
}

// --- Small canvas painters (all <= 512 px) ------------------------------------------------------
function cv(w, h = w) {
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
// A texture whose painter uses text: painted now, repainted once Fredoka has loaded.
export function fontTex(w, h, draw, opts) {
  const c = cv(w, h)
  const ctx = c.getContext('2d')
  draw(ctx, w, h)
  const t = tex(c, opts)
  document.fonts?.load?.(`600 40px Fredoka`).then(() => {
    ctx.clearRect(0, 0, w, h)
    draw(ctx, w, h)
    t.needsUpdate = true
  }).catch(() => {})
  return t
}
// Little airliner glyph (nose to +x), centred on (x, y).
export function planeGlyph(ctx, x, y, s, color) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s / 40, s / 40)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(20, 0)
  ctx.quadraticCurveTo(18, -3, 12, -3)
  ctx.lineTo(4, -3)
  ctx.lineTo(-6, -18)
  ctx.lineTo(-11, -18)
  ctx.lineTo(-5, -3)
  ctx.lineTo(-14, -3)
  ctx.lineTo(-18, -9)
  ctx.lineTo(-21, -9)
  ctx.lineTo(-19, 0)
  ctx.lineTo(-21, 9)
  ctx.lineTo(-18, 9)
  ctx.lineTo(-14, 3)
  ctx.lineTo(-5, 3)
  ctx.lineTo(-11, 18)
  ctx.lineTo(-6, 18)
  ctx.lineTo(4, 3)
  ctx.lineTo(12, 3)
  ctx.quadraticCurveTo(18, 3, 20, 0)
  ctx.fill()
  ctx.restore()
}
// Retractable queue belt: airline blue webbing with light edges and the airline name.
function strapTex() {
  return fontTex(512, 32, (ctx, w, h) => {
    // Spaceport line rope: bright red with a lighter edge (no airline print).
    ctx.fillStyle = '#e8161e'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ff5a5a'
    ctx.fillRect(0, 0, w, 4)
    ctx.fillStyle = '#a80c12'
    ctx.fillRect(0, h - 4, w, 4)
    ctx.fillStyle = 'rgba(0,0,0,0.08)'
    for (let x = 0; x < w; x += 4) ctx.fillRect(x, 4, 1, h - 8) // weave
  })
}
// Periwinkle floor tiles: 4 x 4 tiles of 2 m per 512 px canvas (8 m), each tile its own shade of
// blue-violet, soft speckle noise, dark grout + a light bevel line.
function floorTex() {
  const c = cv(512)
  const ctx = c.getContext('2d')
  const rand = mulberry32(31)
  const T = 128
  const shades = ['#6f78d8', '#7680dc', '#7c84e0', '#828ae4', '#8a90e8', '#7880de']
  for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) {
    ctx.fillStyle = shades[(rand() * shades.length) | 0]
    ctx.fillRect(k * T, r * T, T, T)
    const g = ctx.createLinearGradient(k * T, r * T, k * T + T, r * T + T)
    g.addColorStop(0, 'rgba(255,255,255,0.07)')
    g.addColorStop(1, 'rgba(20,20,90,0.07)')
    ctx.fillStyle = g
    ctx.fillRect(k * T, r * T, T, T)
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rand() < 0.5 ? `rgba(255,255,255,${0.03 + rand() * 0.06})` : `rgba(30,30,110,${0.03 + rand() * 0.07})`
    const s = 1 + rand() * 2.5
    ctx.fillRect(rand() * 512, rand() * 512, s, s)
  }
  for (let i = 0; i <= 4; i++) {
    ctx.fillStyle = '#5a61c2'
    ctx.fillRect(i * T - 2, 0, 4, 512)
    ctx.fillRect(0, i * T - 2, 512, 4)
    ctx.fillStyle = 'rgba(255,255,255,0.22)'
    ctx.fillRect(i * T + 2, 0, 2, 512)
    ctx.fillRect(0, i * T + 2, 512, 2)
  }
  return c
}
// Warm maroon-brown carpet for the queue (2 m per 256 px tile): fibre noise + faint diagonal weave.
function carpetTex() {
  const c = cv(256)
  const ctx = c.getContext('2d')
  const rand = mulberry32(5)
  ctx.fillStyle = '#82524c'
  ctx.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 9000; i++) {
    const l = rand()
    ctx.fillStyle = l < 0.5 ? `rgba(60,24,24,${0.08 + rand() * 0.14})` : `rgba(170,110,96,${0.06 + rand() * 0.12})`
    ctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 1.6, 1 + rand() * 1.6)
  }
  ctx.strokeStyle = 'rgba(60,24,24,0.12)'
  ctx.lineWidth = 2
  for (let d = -256; d < 512; d += 16) {
    ctx.beginPath()
    ctx.moveTo(d, 0)
    ctx.lineTo(d + 256, 256)
    ctx.stroke()
  }
  return c
}
// Cartoon rocket (nose up before `rot`), centred on (x, y), s = height in px.
function rocketGlyph(ctx, x, y, s, rot = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(s / 100, s / 100)
  ctx.fillStyle = '#ff9a1f' // flame
  ctx.beginPath()
  ctx.moveTo(-10, 34)
  ctx.quadraticCurveTo(0, 62, 10, 34)
  ctx.fill()
  ctx.fillStyle = '#ffe35a'
  ctx.beginPath()
  ctx.moveTo(-5, 34)
  ctx.quadraticCurveTo(0, 50, 5, 34)
  ctx.fill()
  ctx.fillStyle = '#ff3b4a' // fins
  for (const s2 of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(s2 * 12, 6)
    ctx.lineTo(s2 * 26, 30)
    ctx.lineTo(s2 * 12, 30)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = '#ffffff' // body
  ctx.beginPath()
  ctx.moveTo(0, -50)
  ctx.bezierCurveTo(18, -30, 16, 10, 13, 34)
  ctx.lineTo(-13, 34)
  ctx.bezierCurveTo(-16, 10, -18, -30, 0, -50)
  ctx.fill()
  ctx.fillStyle = '#ff3b4a' // nose
  ctx.beginPath()
  ctx.moveTo(0, -50)
  ctx.bezierCurveTo(9, -40, 12, -32, 13, -27)
  ctx.lineTo(-13, -27)
  ctx.bezierCurveTo(-12, -32, -9, -40, 0, -50)
  ctx.fill()
  ctx.fillStyle = '#2b3a9a' // window
  ctx.beginPath()
  ctx.arc(0, -8, 8, 0, 7)
  ctx.fill()
  ctx.fillStyle = '#5ff0ff'
  ctx.beginPath()
  ctx.arc(0, -8, 5.5, 0, 7)
  ctx.fill()
  ctx.restore()
}
// Desk atlas (512 x 512, cells of 256 x 128): cells 0-5 = the podium signs "1".."6 TICKETS",
// cell 6 = the little rocket screen, cell 7 = the "starhop launch co." logo plate.
function deskAtlasTex() {
  return fontTex(512, 512, (ctx) => {
    ctx.clearRect(0, 0, 512, 512)
    for (let i = 0; i < 8; i++) {
      const x = (i % 2) * 256
      const y = Math.floor(i / 2) * 128
      ctx.save()
      ctx.beginPath()
      ctx.rect(x, y, 256, 128)
      ctx.clip()
      if (i < 6) {
        ctx.fillStyle = '#1b2066'
        ctx.fillRect(x, y, 256, 128)
        ctx.strokeStyle = '#29e6ff'
        ctx.lineWidth = 6
        rrect(ctx, x + 6, y + 6, 244, 116, 18)
        ctx.stroke()
        ctx.fillStyle = '#29e6ff'
        ctx.beginPath()
        ctx.arc(x + 64, y + 64, 44, 0, 7)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.beginPath()
        ctx.arc(x + 64, y + 64, 37, 0, 7)
        ctx.fill()
        ctx.fillStyle = '#1b2066'
        ctx.font = `700 64px ${FONT}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(i + 1), x + 64, y + 68)
        ctx.fillStyle = '#ffffff'
        ctx.font = `700 36px ${FONT}`
        ctx.fillText('TICKETS', x + 175, y + 54)
        ctx.fillStyle = '#9fefff'
        ctx.font = `600 20px ${FONT}`
        ctx.fillText('launch desk', x + 175, y + 88)
      } else if (i === 6) {
        ctx.fillStyle = '#0a0f2e'
        ctx.fillRect(x, y, 256, 128)
        const rand = mulberry32(9)
        for (let k = 0; k < 40; k++) {
          ctx.fillStyle = `rgba(255,255,255,${0.3 + rand() * 0.6})`
          ctx.fillRect(x + rand() * 256, y + rand() * 128, 2, 2)
        }
        ctx.strokeStyle = 'rgba(41,230,255,0.25)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(x + 128, y + 64, 48, 0, 7)
        ctx.stroke()
        rocketGlyph(ctx, x + 128, y + 62, 92, 0.5)
        ctx.fillStyle = '#3dff7a'
        ctx.font = `700 16px ${FONT}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText('BOARDING', x + 10, y + 114)
      } else {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(x, y, 256, 128)
        rocketGlyph(ctx, x + 40, y + 64, 84, 0.35)
        ctx.fillStyle = '#2b3a9a'
        ctx.font = `italic 700 34px ${FONT}`
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText('starhop', x + 82, y + 48)
        ctx.font = `600 22px ${FONT}`
        ctx.fillStyle = '#5a63d2'
        ctx.fillText('launch co.', x + 84, y + 84)
      }
      ctx.restore()
    }
  }, { aniso: 4 })
}
// Plane showing one cell of the desk atlas.
function atlasCell(w, h, i) {
  const g = new PlaneGeometry(w, h)
  const uv = g.attributes.uv
  const u0 = (i % 2) * 0.5
  const v0 = 1 - (Math.floor(i / 2) + 1) * 0.25
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * 0.5, v0 + uv.getY(k) * 0.25)
  return g
}
// The arrivals board (512 x 320): "Arrivals" rows in white handwriting on dark navy above, red / blue
// stripes below. `hi` = the row that blinks with a status.
const BOARD_FONT = '"Comic Sans MS", "Chalkboard SE", "Comic Neue", Fredoka, sans-serif'
function drawArrivals(ctx, rows, hi, status, on) {
  const W = 512
  ctx.fillStyle = '#151a52'
  ctx.fillRect(0, 0, W, 196)
  ctx.fillStyle = '#ffffff'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.font = `700 34px ${BOARD_FONT}`
  ctx.fillText('Arrivals', 18, 26)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(18, 48, W - 36, 2)
  rows.forEach((r, i) => {
    const y = 66 + i * 22
    const isHi = i === hi && status
    if (isHi) {
      ctx.fillStyle = 'rgba(41,230,255,0.22)'
      ctx.fillRect(12, y - 11, W - 24, 22)
    }
    ctx.font = `600 19px ${BOARD_FONT}`
    ctx.fillStyle = '#ffffff'
    ctx.fillText(r[0], 22, y)
    ctx.fillStyle = isHi ? (on ? '#3dff7a' : '#9fefff') : '#e8ecff'
    ctx.fillText(isHi ? status : r[1], 120, y)
  })
  const cols = ['#e3343c', '#2f55d8']
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = cols[k % 2]
    ctx.fillRect(0, 196 + k * 31, W, 31)
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)'
  for (let k = 0; k < 4; k++) ctx.fillRect(0, 196 + k * 31, W, 3)
}

// --- Shared queue stanchion kit (also used by the security hall) ---------------------------------
// Weighted round base, chrome post, belt cassette head (<= ~240 triangles per post), airline belts
// between posts and a sagging red rope for closed lanes. Geometry and materials are made once.
let KIT = null
export function stanchionKit() {
  if (KIT) return KIT
  const mats = {
    base: new MeshStandardMaterial({ color: '#c9ccf2', roughness: 0.45, metalness: 0.2 }),
    chrome: new MeshStandardMaterial({ color: '#d7daf7', roughness: 0.3, metalness: 0.35 }),
    head: new MeshStandardMaterial({ color: '#bfc3ee', roughness: 0.35, metalness: 0.3 }),
    strap: new MeshStandardMaterial({ map: strapTex(), roughness: 0.65 }),
    rope: new MeshStandardMaterial({ color: '#d6232e', roughness: 0.55 }),
  }
  mats.base.userData.k = 'kit-base'
  mats.chrome.userData.k = 'kit-chrome'
  mats.head.userData.k = 'kit-head'
  const geo = {
    base: lathe([[0, 0], [0.165, 0], [0.172, 0.012], [0.162, 0.03], [0.1, 0.047], [0.034, 0.056]], 12),
    stem: new CylinderGeometry(0.028, 0.028, 0.8, 8, 1, true).translate(0, 0.45, 0),
    head: lathe([[0.028, 0.84], [0.05, 0.852], [0.053, 0.94], [0.046, 0.966], [0.022, 0.984], [0, 0.99]], 10),
  }
  const post = (parent, x, y, z) => {
    add(parent, geo.base, mats.base, x, y, z)
    add(parent, geo.stem, mats.chrome, x, y, z)
    add(parent, geo.head, mats.head, x, y, z)
  }
  // Posts every <= 2.3 m from (x0, z0) to (x1, z1), belts between them. `seen` skips shared corner posts.
  const run = (parent, x0, z0, x1, z1, y, seen) => {
    const dx = x1 - x0
    const dz = z1 - z0
    const L = Math.hypot(dx, dz)
    const n = Math.max(1, Math.ceil(L / 2.3))
    for (let i = 0; i <= n; i++) {
      const x = x0 + (dx * i) / n
      const z = z0 + (dz * i) / n
      const key = `${x.toFixed(2)},${z.toFixed(2)}`
      if (seen?.has(key)) continue
      seen?.add(key)
      post(parent, x, y, z)
    }
    const len = L / n - 0.1
    const g = scaleU(new BoxGeometry(len, 0.05, 0.012), len / 0.9)
    const ry = Math.atan2(-dz, dx)
    for (let i = 0; i < n; i++) add(parent, g, mats.strap, x0 + (dx * (i + 0.5)) / n, y + 0.9, z0 + (dz * (i + 0.5)) / n, ry)
  }
  // A velvet rope hanging between two points (at post-head height).
  const rope = (parent, xa, za, xb, zb, y) => {
    const a = new Vector3(xa, y + 0.92, za)
    const b = new Vector3(xb, y + 0.92, zb)
    const m = a.clone().lerp(b, 0.5)
    m.y -= 0.24
    add(parent, new TubeGeometry(new QuadraticBezierCurve3(a, m, b), 14, 0.022, 6), mats.rope)
  }
  KIT = { mats, geo, post, run, rope }
  return KIT
}

// The stanchion layout (like the reference): one long straight lane down the middle of the hall, from
// just inside the doors to Captain Cosmo's pad. Columns (x, z0, z1) of rope either side of QUEUE.path.
export const STANCHION_ROWS = []
const STANCHION_COLS = [
  [-QUEUE.laneHalf, QUEUE.laneZ[0], QUEUE.laneZ[1]],
  [QUEUE.laneHalf, QUEUE.laneZ[0], QUEUE.laneZ[1]],
]

function makeArrow(color = '#e9f4ff') {
  const s = new Shape()
  s.moveTo(-0.45, 1.4)
  s.lineTo(0.45, 1.4)
  s.lineTo(0.45, 0.6)
  s.lineTo(0.95, 0.6)
  s.lineTo(0, -0.5)
  s.lineTo(-0.95, 0.6)
  s.lineTo(-0.45, 0.6)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3 })
  g.translate(0, 0, -0.15)
  const arrow = new Mesh(g, new MeshStandardMaterial({ color, emissive: '#5fb8ff', emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.1 }))
  const outline = new Mesh(g, new MeshStandardMaterial({ color: '#1557c9', side: 1 }))
  outline.scale.setScalar(1.08)
  arrow.add(outline)
  return arrow
}

function pillSign(text, bg = '#3fd04a', edge = '#1b7a22') {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 144
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, 512, 144)
    const r = 40
    const path = (x, y, w, h) => {
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.arcTo(x + w, y, x + w, y + h, r)
      ctx.arcTo(x + w, y + h, x, y + h, r)
      ctx.arcTo(x, y + h, x, y, r)
      ctx.arcTo(x, y, x + w, y, r)
      ctx.closePath()
    }
    ctx.fillStyle = edge
    path(8, 14, 496, 124)
    ctx.fill()
    const g = ctx.createLinearGradient(0, 8, 0, 128)
    g.addColorStop(0, '#8cf56a')
    g.addColorStop(1, bg)
    ctx.fillStyle = g
    path(8, 6, 496, 118)
    ctx.fill()
    ctx.font = '700 70px Fredoka, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = 12
    ctx.strokeStyle = '#155e1a'
    ctx.lineJoin = 'round'
    ctx.strokeText(text, 256, 68)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(text, 256, 68)
  }
  draw()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  document.fonts?.load?.('700 70px Fredoka').then(() => {
    draw()
    t.needsUpdate = true
  })
  const sp = new Sprite(new SpriteMaterial({ map: t, transparent: true, depthWrite: false }))
  sp.scale.set(4.2, 1.18, 1)
  sp.renderOrder = 10
  return sp
}

// Height of the (gabled) hall ceiling at x: ridge along x = 0, eaves at the side walls.
// spaceport/lobby.js builds the ceiling itself; hanging things use this for their rods.
export const CEIL = { ridge: Y + H.height - 0.15, eave: Y + 11.7 }
export function hallCeilY(x) {
  const k = Math.min(1, Math.abs(x) / ((H.x1 - H.x0) / 2))
  return CEIL.ridge + (CEIL.eave - CEIL.ridge) * k
}

export function buildInterior(scene) {
  const S = new Group()
  const kit = stanchionKit()
  const atlas = deskAtlasTex()
  // The hall sits in the roof's shadow: floor + carpet get a soft self-lit share (bright, toy-like, no sun).
  const floorT = tex(floorTex(), { aniso: 8 })
  const carpetT = tex(carpetTex(), { aniso: 4 })
  const M = {
    floor: new MeshStandardMaterial({ map: floorT, emissiveMap: floorT, emissive: '#ffffff', emissiveIntensity: 0.32, roughness: 0.42, metalness: 0.02 }),
    carpet: new MeshStandardMaterial({ map: carpetT, emissiveMap: carpetT, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.95 }),
    white: new MeshStandardMaterial({ color: '#f6f7fc', roughness: 0.4 }),
    lav: new MeshStandardMaterial({ color: '#b7b2f6', roughness: 0.45 }),
    navy: new MeshStandardMaterial({ color: '#2f3aa8', roughness: 0.45 }),
    black: new MeshStandardMaterial({ color: '#15171f', roughness: 0.35, metalness: 0.3 }),
    cyan: neon('#29e6ff', 2.2),
    atlas: new MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.4 }),
    plant: new MeshStandardMaterial({ color: '#3f9a3c', roughness: 0.8, flatShading: true }),
    plantLight: new MeshStandardMaterial({ color: '#62c24a', roughness: 0.8, flatShading: true }),
    soil: new MeshStandardMaterial({ color: '#4a3424', roughness: 1 }),
  }

  // Floor (periwinkle tiles; the lane runs on the tiles, no carpet). The walls, ceiling and windows are
  // spaceport/lobby.js.
  plane(S, H.x1 - H.x0, H.z0 - H.z1, M.floor, 0, Y + 0.004, (H.z0 + H.z1) / 2, 0, 8, 8).rotation.x = -Math.PI / 2
  // Wall colliders (the old panels / glass / columns are hidden behind the lobby cladding, so not built).
  const sd = QUEUE.securityDoor
  const doorLo = sd.z - 2.6
  const doorHi = sd.z + 2.6
  for (const s of [-1, 1]) {
    const x = s > 0 ? H.x1 : H.x0
    const spans = s > 0 ? [[doorHi, H.z0], [H.z1, doorLo]] : [[H.z1, H.z0]]
    for (const [z0, z1] of spans) solidBox(0.5, 8, (z1 - z0) / 2, x + s * 0.4, 8, (z0 + z1) / 2)
    if (s > 0) solidBox(0.5, 3, 2.6, x + 0.4, Y + 4.6 + 3, sd.z)
  }
  solidBox(H.x1, 8, 0.5, 0, 8, H.z1 - 0.4)

  // --- Queue stanchions + ropes ---------------------------------------------------------------
  const seen = new Set()
  const belt = (x0, z0, x1, z1) => {
    kit.run(S, x0, z0, x1, z1, Y, seen)
    solidBox(Math.abs(x1 - x0) / 2 + 0.05, 0.6, Math.abs(z1 - z0) / 2 + 0.05, (x0 + x1) / 2, Y + 0.6, (z0 + z1) / 2)
  }
  for (const [z, x0, x1] of STANCHION_ROWS) belt(x0, z, x1, z)
  for (const [x, z0, z1] of STANCHION_COLS) belt(x, z0, x, z1)

  // --- Check-in spot: Captain Cosmo in his space suit at the head of the line ---------------------
  // (Like the reference: no counter, just the astronaut facing the line and a bright yellow pad where
  // the passenger being checked in stands.) Cosmo is animated, so he lives outside the bake.
  const desks = []
  const padMat = new MeshStandardMaterial({ color: '#ffd21f', emissive: '#ffb800', emissiveIntensity: 0.35, roughness: 0.5 })
  const padG = rbox(2.2, 0.05, 2.2, 0.02, 1)
  QUEUE.counters.forEach((x, i) => {
    const cz = QUEUE.deskZ // where the passenger stands
    const az = cz - QUEUE.hostGap // where Cosmo stands
    add(S, padG, padMat, x, Y + 0.02, cz)
    const cosmo = makeCosmo()
    cosmo.root.position.set(x, Y, az)
    scene.add(cosmo.root)
    const tag = label('Captain Cosmo', 0.34, { outline: '#1a1f33', outlineWidth: 10, font: '500 64px Fredoka, Arial, sans-serif' })
    tag.position.set(x, Y + 3.75, az)
    scene.add(tag)
    solidPole(0.7, 3.4, x, az)
    // The host stands in for a crowd NPC (checkin.js / queue.js set .mode and speak from its spot).
    const host = { x, y: Y + 1.4, z: az, yaw: 0, mode: 'type', name: 'Captain Cosmo', active: true }
    desks.push({
      index: i,
      x,
      cust: { x, z: cz },
      agent: { x, z: az },
      host,
      cosmo,
      via: [], // the head of the line leads straight onto the pad
      scale: { x, y: Y + 0.3, z: cz },
      beltEnd: { x, y: Y + 0.3, z: az },
      setKg() {},
      busy: false,
    })
  })

  // --- Arrivals boards (hanging, one shared canvas) ------------------------------------------------
  const rows = [['RKT 1', 'landed at 15:20'], ['RKT 2', 'landed at 15:35'], ['RKT 3', 'boarding'], ['RKT 4', 'fuelling'], ['RKT 5', 'on time'], ['RKT 6', 'landed at 16:05']]
  const boardC = cv(512, 320)
  const boardCtx = boardC.getContext('2d')
  const boardT = new CanvasTexture(boardC)
  boardT.colorSpace = SRGBColorSpace
  boardT.anisotropy = 8
  const BW = 6.4
  const BH = 4.0
  const boardFaces = []
  // (None any more: the two boards that hung from the roof are gone. The canvas stays for setFlight.)
  const boardSpots = []
  for (const [x, y, z] of boardSpots) {
    boardFaces.push(new PlaneGeometry(BW, BH).translate(x, y, z + 0.13))
    const bg = new Group()
    bg.position.set(x, y, z)
    S.add(bg)
    add(bg, rbox(BW + 0.5, BH + 0.5, 0.24, 0.14, 2), M.navy, 0, 0, 0)
    add(bg, frameGeo(BW + 0.22, BH + 0.22, 0.1, BW, BH, 0.03, 0.05), M.cyan, 0, 0, 0.115)
    const top = hallCeilY(x) - y
    const rod = pole(0.025, BH / 2 + 0.25, top, 6)
    for (const s of [-1, 1]) add(bg, rod, M.black, s * BW * 0.34, 0, 0)
  }
  if (boardFaces.length) scene.add(new Mesh(mergeGeometries(boardFaces), new MeshStandardMaterial({ map: boardT, emissiveMap: boardT, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.35 })))

  // Security doorway (walled off by main.js): keep a dark frame + the sliding glass panels security.js drives.
  for (const s of [-1, 1]) add(S, rbox(0.7, 4.6, 0.3, 0.06, 1), M.black, H.x1, Y + 2.3, sd.z + s * 2.6)
  add(S, rbox(0.7, 0.4, 5.5, 0.06, 1), M.black, H.x1, Y + 4.6, sd.z)
  const secGlass = new MeshStandardMaterial({ color: '#a8d4ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false })
  const secDoor = { open: 0, panels: [], colliders: [] }
  const stile = rbox(0.1, 4.2, 0.09, 0.03, 1)
  const railG = rbox(0.1, 0.12, 2.45, 0.03, 1)
  const pull = pole(0.018, -0.45, 0.45, 8)
  for (const s of [-1, 1]) {
    const p = new Group()
    box(p, 0.06, 4.2, 2.45, secGlass, 0, 0, 0)
    for (const e of [-1, 1]) add(p, stile, M.black, 0, 0, e * 1.18)
    add(p, railG, M.black, 0, 2.05, 0)
    add(p, railG, M.black, 0, -2.05, 0)
    for (const e of [-1, 1]) add(p, pull, kit.mats.chrome, e * 0.08, 0, -s * 1.0)
    const panel = bake(p, false)
    panel.position.set(H.x1, Y + 2.1, sd.z + s * 1.25)
    panel.userData.s = s
    panel.renderOrder = 3
    scene.add(panel)
    secDoor.panels.push(panel)
    secDoor.colliders.push(addFixed(RAPIER.ColliderDesc.cuboid(0.12, 2.1, 1.25), { x: H.x1, y: Y + 2.1, z: sd.z + s * 1.25 }))
  }
  secDoor.set = (k) => {
    secDoor.open = k
    const e = k * k * (3 - 2 * k)
    for (const p of secDoor.panels) p.position.z = sd.z + p.userData.s * (1.25 + e * 2.3)
    for (const c of secDoor.colliders) c.setEnabled(k < 0.6)
  }

  // Fern planters: white turned pot with a rim, soil, a trunk and a cluster of low-poly foliage.
  const potG = lathe([[0, 0], [0.36, 0], [0.4, 0.04], [0.48, 0.7], [0.53, 0.72], [0.53, 0.8], [0.47, 0.8], [0.46, 0.74]], 16)
  const soilG = new CircleGeometry(0.465, 16).rotateX(-Math.PI / 2)
  const trunkG = pole(0.05, 0.74, 1.3, 6)
  const leafG = new IcosahedronGeometry(1, 1)
  for (const [x, z] of [[-20, -14], [20, -14], [-28.5, -42], [27, -42]]) {
    add(S, potG, M.white, x, Y, z)
    add(S, soilG, M.soil, x, Y + 0.74, z)
    add(S, trunkG, M.soil, x, Y, z)
    ;[[0, 1.4, 0, 0.62], [0.32, 1.85, 0.12, 0.46], [-0.26, 2.1, -0.1, 0.42], [0.05, 2.45, 0.05, 0.3], [-0.36, 1.6, 0.22, 0.4], [0.2, 1.55, -0.3, 0.38]].forEach(([bx, by, bz, r], k) => {
      add(S, leafG, k % 2 ? M.plantLight : M.plant, x + bx, Y + by, z + bz, k, k * 0.7).scale.setScalar(r)
    })
    solidPole(0.5, 1, x, z)
  }

  const baked = bake(S, false)
  const shadowMats = new Set([M.black, M.white, M.lav, M.navy, M.plant, M.plantLight, kit.mats.base, kit.mats.head])
  baked.traverse((o) => {
    if (!o.isMesh) return
    o.receiveShadow = true
    o.castShadow = shadowMats.has(o.material)
  })
  scene.add(baked)

  // --- Markers: QUEUE HERE (inside) + CHECK IN arrow over the entrance (outside) ------------------
  const qz = QUEUE.joinZone
  const queueMarker = new Group()
  const qa = makeArrow()
  qa.position.y = 2.3
  const qs = pillSign('QUEUE HERE')
  qs.position.y = 4.3
  queueMarker.add(qa, qs)
  queueMarker.position.set((qz.x0 + qz.x1) / 2, Y, (qz.z0 + qz.z1) / 2)
  scene.add(queueMarker)

  const doorMarker = new Group()
  const da = makeArrow()
  da.position.y = 2.6
  const ds = pillSign('CHECK IN')
  ds.position.y = 4.6
  doorMarker.add(da, ds)
  doorMarker.position.set(0, Y + 4.5, AIRPORT.facadeZ + 1.6)
  scene.add(doorMarker)

  const markers = [[queueMarker, qa], [doorMarker, da]]
  let blink = 0
  let highlightIndex = 0
  let status = null
  let blinkOn = true
  function redrawBoards(on) {
    blinkOn = on
    drawArrivals(boardCtx, rows, highlightIndex, status, on)
    boardT.needsUpdate = true
  }
  redrawBoards(true)
  document.fonts?.load?.(`600 19px ${BOARD_FONT}`).then(() => redrawBoards(blinkOn)).catch(() => {})

  return {
    desks,
    secDoor,
    makeArrow,
    pillSign,
    queueMarker,
    doorMarker,
    setFlight(index, newStatus = null) {
      highlightIndex = index >= rows.length ? 0 : index
      status = newStatus
      redrawBoards(true)
    },
    update(dt, t) {
      for (const d of desks) d.cosmo.update(dt, t, d.host.mode)
      const pulse = 1 + Math.sin(t * 4) * 0.06
      for (const [m, arrow] of markers) {
        if (!m.visible) continue
        arrow.position.y = (m === queueMarker ? 2.3 : 2.6) + Math.sin(t * 3) * 0.3
        arrow.rotation.y = Math.sin(t * 1.4) * 0.6
        m.children[1].scale.set(4.2 * pulse, 1.18 * pulse, 1)
      }
      // Only a highlighted status blinks: no redraw (texture upload) otherwise.
      if (!status) return
      blink += dt
      if (blink > 0.6) {
        blink = 0
        redrawBoards(Math.floor(t / 0.6) % 2 === 0)
      }
    },
  }
}
