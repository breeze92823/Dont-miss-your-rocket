// The spaceport arrival plaza: lavender roads, the drop-off curb, canopy with light strips, the
// periwinkle glass terminal with its sliding entrance doors and the big glowing SKYPORT SPACEPORT
// sign, desert planters (palms, cacti, agaves), a satellite-dish array and desert rocks across the
// road, sandstone mesas, the launch-control tower with its spinning radar, parked shuttle buses and
// hover taxis, hover traffic, small rockets / shuttles lifting off now and then with a smoke trail,
// vultures circling a thermal and pigeons that scatter when you walk at them. Static parts are
// baked to one mesh per material; repeated props (palms, cacti, rocks, bollards) are built once as
// prototype geometry and placed many times before the bake. Layout comes from AIRPORT (config.js);
// the purely visual spaceport constants below live here.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { AIRPORT, SECURITY } from '../config.js'
import { bake } from '../bake.js'
import { lathe, pole, rbox, ring, roundSlab } from '../detail.js'
import { neon, retint, solidBox, solidPole } from '../propkit.js'
import { RAPIER, addFixed } from '../physics.js'
import { fbm, mulberry32, paintPavement, paintSoftDot } from '../textures.js'
import { paintAsphalt, paintGlass, paintRoadText, tex } from './paint.js'
import { HOVER_LANDED, makeBus, makeHoverCar, tint } from './vehicles.js'
import { jetLoop, sfx } from '../audio.js'

const A = AIRPORT
const Y = A.walkY
const L = A.halfLength

// --- Spaceport look (purely visual; kept here because config.js is shared) -------------------------
const COL = {
  sand: [227, 180, 106], // #e3b46a desert floor
  asphalt: [72, 70, 114], // lavender-purple roads (averages ~#5b5a86)
  pave: { base: '#efe8f6', alt: '#e1d8ef', joint: '#a99dc4' }, // lilac plaza pavers
  white: '#f6f4fc',
  trim: '#3a3378', // deep indigo mullions / frames
  lav: '#a99cf0', // periwinkle panels
  stone: '#d6cfe8',
  dark: '#2d2a48',
  accent: '#7a5cff',
  glass: { frame: '#2f2a6a', top: '#bccaff', bottom: '#7a6be0' },
  rock: ['#c97e4f', '#d99a62', '#b5683f', '#e2aa74'],
  boulder: '#a7a3bd', // blue-grey boulders (match the horizon mountains)
}
const FONT = 'Fredoka, "Arial Rounded MT Bold", Arial, sans-serif'
const SIGN_TEXT = 'SKYPORT SPACEPORT'
// Where the small sky rockets lift off (far beyond the terminal, clear of the big pad at ~(148, -160)).
const LAUNCH_SITES = [[-170, -340], [250, -320], [186, -358], [20, -430]]

// --- helpers ------------------------------------------------------------------------
function box(parent, w, h, d, mat, x, y, z, ry = 0) {
  const m = new Mesh(new BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  m.rotation.y = ry
  parent.add(m)
  return m
}
function place(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  if (s !== 1) m.scale.setScalar(s)
  parent.add(m)
  return m
}
// An (open) tube from a to b, radius r0 at a and r1 at b.
const UP = new Vector3(0, 1, 0)
function strut(r0, r1, a, b, n = 8) {
  const P = new Vector3(...a)
  const Q = new Vector3(...b)
  const d = Q.clone().sub(P)
  const g = new CylinderGeometry(r1, r0, d.length(), n, 1, true)
  g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, d.normalize()))
  g.translate((P.x + Q.x) / 2, (P.y + Q.y) / 2, (P.z + Q.z) / 2)
  return g
}
// Per-vertex grey multiplier (fake AO / gradients) as a colour attribute.
function shade(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const p = g.attributes.position
  const a = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const k = fn(p.getX(i), p.getY(i), p.getZ(i))
    a[i * 3] = a[i * 3 + 1] = a[i * 3 + 2] = k
  }
  g.setAttribute('color', new BufferAttribute(a, 3))
  return g
}
// Per-vertex colour: fn returns [css colour, brightness].
const _c = new Color()
function colorize(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const p = g.attributes.position
  const a = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const [col, k] = fn(p.getX(i), p.getY(i), p.getZ(i))
    _c.set(col)
    a[i * 3] = _c.r * k
    a[i * 3 + 1] = _c.g * k
    a[i * 3 + 2] = _c.b * k
  }
  g.setAttribute('color', new BufferAttribute(a, 3))
  return g
}
const nouv = (g) => {
  if (g.attributes.uv) g.deleteAttribute('uv')
  return g
}
const flatList = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)))
// A flat rectangle on the ground (x0..x1, z0..z1) with UVs in metres / tile.
function flat(parent, x0, x1, z0, z1, y, mat, tile = 1) {
  const w = x1 - x0
  const d = z1 - z0
  const g = new PlaneGeometry(w, d)
  g.rotateX(-Math.PI / 2)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * d) / tile)
  const m = new Mesh(g, mat)
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2)
  parent.add(m)
  return m
}
// A vertical rectangle facing +Z (or -Z with flip) with UVs in metres / tile.
function wall(parent, x0, x1, y0, y1, z, mat, tileX, tileY, flip = false) {
  const w = x1 - x0
  const h = y1 - y0
  const g = new PlaneGeometry(w, h)
  if (flip) g.rotateY(Math.PI)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tileX, (uv.getY(i) * h) / tileY)
  const m = new Mesh(g, mat)
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z)
  parent.add(m)
  return m
}
// Box with UVs scaled to metres / tile on every face.
function tiledBox(parent, w, h, d, mat, x, y, z, tile) {
  const g = new BoxGeometry(w, h, d)
  const uv = g.attributes.uv
  const n = g.attributes.normal
  for (let i = 0; i < uv.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const su = ax > 0.5 ? d : w
    const sv = ay > 0.5 ? d : h
    uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile)
  }
  const m = new Mesh(g, mat)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

// --- small canvas painters (kept local) ------------------------------------------------
function cvs(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
function repeatTex(c, rx = 1, ry = 1) {
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(rx, ry)
  t.anisotropy = 4
  t.colorSpace = SRGBColorSpace
  return t
}
// Desert sand: warm base, soft noise, faint wind ripples and a few grains (tileable, 128 px).
function paintSandTex() {
  const S = 128
  const c = cvs(S, S)
  const ctx = c.getContext('2d')
  const n = fbm(S, 8, 3, 31)
  const img = ctx.createImageData(S, S)
  const rand = mulberry32(31)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x
      const ripple = Math.sin((x / S) * Math.PI * 2 * 5 + (y / S) * Math.PI * 2 * 2 + n[i] * 4) * 0.035
      const grain = rand() < 0.05 ? (rand() - 0.5) * 0.22 : 0
      const k = 0.92 + n[i] * 0.14 + ripple + grain
      img.data[i * 4] = Math.min(255, COL.sand[0] * k)
      img.data[i * 4 + 1] = Math.min(255, COL.sand[1] * k)
      img.data[i * 4 + 2] = Math.min(255, COL.sand[2] * k)
      img.data[i * 4 + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}
// Palm bark: tan with darker horizontal leaf scars.
function paintBark() {
  const c = cvs(64, 128)
  const ctx = c.getContext('2d')
  const rand = mulberry32(7)
  ctx.fillStyle = '#a07a52'
  ctx.fillRect(0, 0, 64, 128)
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = rand() < 0.6 ? `rgba(70,44,22,${0.18 + rand() * 0.25})` : `rgba(200,160,110,${0.15 + rand() * 0.2})`
    const y = rand() * 128
    ctx.fillRect(rand() * 40, y, 12 + rand() * 40, 1 + rand() * 3)
  }
  return c
}
// Wood slats: honey planks with grain lines along u.
function paintWood() {
  const c = cvs(128, 64)
  const ctx = c.getContext('2d')
  const rand = mulberry32(17)
  ctx.fillStyle = '#b8814c'
  ctx.fillRect(0, 0, 128, 64)
  for (let i = 0; i < 26; i++) {
    const y = rand() * 64
    ctx.strokeStyle = rand() < 0.6 ? `rgba(90,52,24,${0.2 + rand() * 0.25})` : `rgba(230,180,120,${0.2 + rand() * 0.2})`
    ctx.lineWidth = 0.6 + rand() * 1.4
    ctx.beginPath()
    ctx.moveTo(0, y)
    for (let x = 0; x <= 128; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.05 + i) * 1.5)
    ctx.stroke()
  }
  return c
}
// Ribbed rubber / grate: dark with lighter slats along u.
function paintRibs() {
  const c = cvs(64, 16)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#25233a'
  ctx.fillRect(0, 0, 64, 16)
  ctx.fillStyle = '#3d3a5a'
  for (let x = 0; x < 64; x += 8) ctx.fillRect(x + 1, 0, 4, 16)
  return c
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
// A chunky cartoon rocket (white body, red fins + band, porthole, flame), nose up-right.
// (x, y) = centre, s = pixels per unit (the rocket is ~2.3 units long).
function drawRocketGlyph(ctx, x, y, s, { body = '#ffffff', band = '#ff4a5a', port = '#5b46d8', flame = '#ffb347', tilt = 0.55 } = {}) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.scale(s, s)
  ctx.fillStyle = flame
  ctx.beginPath()
  ctx.moveTo(-0.22, 0.6)
  ctx.quadraticCurveTo(0, 1.35, 0.22, 0.6)
  ctx.fill()
  ctx.fillStyle = '#fff3c8'
  ctx.beginPath()
  ctx.moveTo(-0.11, 0.6)
  ctx.quadraticCurveTo(0, 1.0, 0.11, 0.6)
  ctx.fill()
  ctx.fillStyle = band
  for (const sx of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(sx * 0.24, 0.05)
    ctx.lineTo(sx * 0.58, 0.68)
    ctx.lineTo(sx * 0.2, 0.55)
    ctx.closePath()
    ctx.fill()
  }
  const hull = () => {
    ctx.beginPath()
    ctx.moveTo(0, -1)
    ctx.bezierCurveTo(0.52, -0.6, 0.4, 0.3, 0.26, 0.62)
    ctx.lineTo(-0.26, 0.62)
    ctx.bezierCurveTo(-0.4, 0.3, -0.52, -0.6, 0, -1)
    ctx.closePath()
  }
  ctx.fillStyle = body
  hull()
  ctx.fill()
  ctx.save()
  hull()
  ctx.clip()
  ctx.fillStyle = band
  ctx.fillRect(-0.6, 0.22, 1.2, 0.13)
  ctx.beginPath()
  ctx.moveTo(-0.6, -0.62)
  ctx.lineTo(0.6, -0.62)
  ctx.lineTo(0, -1.1)
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = port
  ctx.beginPath()
  ctx.arc(0, -0.22, 0.15, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#d9d4ff'
  ctx.lineWidth = 0.06
  ctx.stroke()
  ctx.restore()
}
// The big glowing sign: chunky white letters with a cyan halo and an indigo outline, rocket logo.
function drawBigSign(c) {
  const ctx = c.getContext('2d')
  const W = c.width
  const H = c.height
  ctx.clearRect(0, 0, W, H)
  drawRocketGlyph(ctx, H * 0.55, H * 0.52, H * 0.36)
  let size = H * 0.56
  ctx.font = `700 ${size}px ${FONT}`
  const room = W - H * 1.25
  const w = ctx.measureText(SIGN_TEXT).width
  if (w > room) {
    size *= room / w
    ctx.font = `700 ${size}px ${FONT}`
  }
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const x = H * 1.12
  const y = H * 0.54
  ctx.lineJoin = 'round'
  ctx.shadowColor = '#8fe9ff'
  ctx.shadowBlur = H * 0.14
  ctx.strokeStyle = '#4b38c9'
  ctx.lineWidth = H * 0.07
  ctx.strokeText(SIGN_TEXT, x, y)
  ctx.shadowBlur = 0
  const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(1, '#dcd2ff')
  ctx.fillStyle = g
  ctx.fillText(SIGN_TEXT, x, y)
}
// A rounded slab sign with text and a little rocket.
function drawBadge(c, text, bg) {
  const ctx = c.getContext('2d')
  const W = c.width
  const H = c.height
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = bg
  roundRect(ctx, 0, 0, W, H, H * 0.2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = `italic 600 ${H * 0.5}px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const tw = ctx.measureText(text).width
  const gx = H * 0.55
  ctx.fillText(text, W / 2 - gx / 2, H * 0.53)
  drawRocketGlyph(ctx, W / 2 + tw / 2 + gx * 0.3, H * 0.5, H * 0.26, { band: '#ff6a7a' })
}
// Paint now, and once more when Fredoka has loaded.
function fontTex(c, draw) {
  draw(c)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  document.fonts?.ready?.then(() => {
    draw(c)
    t.needsUpdate = true
  })
  return t
}

const M = {}
function materials() {
  if (M.ready) return M
  M.ready = true
  M.sand = new MeshStandardMaterial({ map: repeatTex(paintSandTex()), roughness: 1 })
  M.asphalt = new MeshStandardMaterial({ map: tex(paintAsphalt(21, COL.asphalt)), roughness: 0.9 })
  const side = paintPavement(COL.pave, 256, 4, 707)
  M.walk = new MeshStandardMaterial({ map: tex(side.color), normalMap: tex(side.normal, { srgb: false }), roughness: 0.85 })
  M.concrete = new MeshStandardMaterial({ color: COL.stone, roughness: 0.8 })
  M.curb = new MeshStandardMaterial({ color: '#f1eef8', roughness: 0.7 })
  M.white = new MeshStandardMaterial({ color: COL.white, roughness: 0.45 })
  M.paint = new MeshStandardMaterial({ color: '#f2f2f2', roughness: 0.75 })
  M.yellow = new MeshStandardMaterial({ color: '#ffcf3a', roughness: 0.75 })
  M.navy = new MeshStandardMaterial({ color: COL.trim, roughness: 0.4, metalness: 0.3 })
  M.lav = new MeshStandardMaterial({ color: COL.lav, roughness: 0.5, metalness: 0.1 })
  M.dark = new MeshStandardMaterial({ color: COL.dark, roughness: 0.6, metalness: 0.4 })
  M.metal = new MeshStandardMaterial({ color: '#9a9db0', roughness: 0.35, metalness: 0.8 })
  M.trunk = new MeshStandardMaterial({ map: repeatTex(paintBark(), 1, 3), roughness: 0.95 })
  M.gravel = new MeshStandardMaterial({ color: '#d7b27a', roughness: 1 })
  M.wood = new MeshStandardMaterial({ map: repeatTex(paintWood()), roughness: 0.7 })
  M.reflect = new MeshStandardMaterial({ color: '#f6f7f9', emissive: '#ffffff', emissiveIntensity: 0.12, roughness: 0.3 })
  M.accent = new MeshStandardMaterial({ color: COL.accent, roughness: 0.45, metalness: 0.2 })
  M.grate = new MeshStandardMaterial({ map: repeatTex(paintRibs()), roughness: 0.9 })
  M.leafA = new MeshStandardMaterial({ color: '#3f9a45', roughness: 0.8, flatShading: true, vertexColors: true, side: DoubleSide })
  M.leafB = new MeshStandardMaterial({ color: '#62bb4f', roughness: 0.8, flatShading: true, vertexColors: true, side: DoubleSide })
  M.cactus = new MeshStandardMaterial({ color: '#4f9e4c', roughness: 0.75, flatShading: true, vertexColors: true })
  M.agave = new MeshStandardMaterial({ color: '#7db69c', roughness: 0.7, flatShading: true, vertexColors: true })
  M.flower = new MeshStandardMaterial({ color: '#ff7fb0', roughness: 0.6 })
  M.rock = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true, vertexColors: true })
  M.dish = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, metalness: 0.15, vertexColors: true, side: DoubleSide })
  const gt = tex(paintGlass(11, COL.glass))
  M.glass = new MeshStandardMaterial({ map: gt, emissiveMap: gt, emissive: '#ffffff', emissiveIntensity: 0.32, roughness: 0.08, metalness: 0.35 })
  M.glassSee = new MeshStandardMaterial({ map: gt, emissiveMap: gt, emissive: '#ffffff', emissiveIntensity: 0.18, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide })
  M.doorGlass = new MeshStandardMaterial({ color: '#cfc6ff', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: DoubleSide })
  M.strip = neon('#dceeff', 2.6)
  M.neonCyan = neon('#7ef6ff', 2.6)
  M.neonLav = neon('#c9b8ff', 2.8)
  M.lampLens = new MeshStandardMaterial({ color: '#eef8ff', emissive: '#d6f1ff', emissiveIntensity: 0.3 })
  // Wind sway on the palm fronds: vertex shader offset by height and world position.
  M.wind = { value: 0 }
  for (const m of [M.leafA, M.leafB]) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uWind = M.wind
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWind;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float sway = sin(uWind * 1.7 + wp.x * 0.35 + wp.z * 0.2) * 0.08 + sin(uWind * 3.1 + wp.x) * 0.03;
          float h = clamp((position.y - 1.5) * 0.45, 0.0, 1.6);
          transformed.x += sway * h;
          transformed.z += sway * 0.6 * h;`,
        )
    }
  }
  return M
}

// --- Desert plants + rocks: prototype geometry, placed many times, baked -----------------------------
// A palm frond: a strip along +X that rises then droops, folded into a V, with ragged edges.
function frondGeo(len, W, droop) {
  const S = 7
  const pts = []
  for (let j = 0; j <= S; j++) {
    const u = j / S
    const x = u * len
    const y = x * 0.5 - (droop * x * x) / len
    const w = W * Math.pow(Math.sin(Math.PI * (0.06 + u * 0.9)), 0.8) * (j % 2 ? 1 : 0.68)
    pts.push([x, y, w])
  }
  const pos = []
  const push = (...vs) => {
    for (const v of vs) pos.push(v[0], v[1], v[2])
  }
  for (let j = 0; j < S; j++) {
    const [x0, y0, w0] = pts[j]
    const [x1, y1, w1] = pts[j + 1]
    for (const s of [-1, 1]) {
      const e0 = [x0, y0 - w0 * 0.3, s * w0]
      const e1 = [x1, y1 - w1 * 0.3, s * w1]
      push([x0, y0, 0], [x1, y1, 0], e1, [x0, y0, 0], e1, e0)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.computeVertexNormals()
  return g
}
let PALMS = null
function palmProtos() {
  if (PALMS) return PALMS
  PALMS = [5, 9].map((seed) => {
    const rand = mulberry32(seed)
    const H = 5.4 + rand() * 0.9
    const lean = 0.45 + rand() * 0.45
    const at = (u) => lean * u * u
    const n = 10
    const trunk = [lathe([[0.44, 0], [0.33, 0.22], [0.27, 0.5]], 8)]
    for (let i = 0; i < n; i++) {
      const u0 = i / n
      const h = H / n
      const r = 0.27 - u0 * 0.09
      trunk.push(lathe([[r * 0.82, 0], [r, h * 0.72], [r * 0.86, h + 0.03]], 8).translate(at(u0), u0 * H, 0))
    }
    const top = [at(1), H, 0]
    const leaves = [[], []]
    const K = 10
    for (let k = 0; k < K; k++) {
      const len = 2.5 + rand() * 0.7
      const g = shade(frondGeo(len, 0.42, 0.75 + rand() * 0.45), (x) => 0.6 + 0.45 * (x / len))
      g.rotateY((k / K) * Math.PI * 2 + rand() * 0.25)
      g.translate(top[0], top[1], top[2])
      leaves[k % 2].push(g)
    }
    const knob = nouv(new IcosahedronGeometry(0.34, 0)).translate(top[0], top[1] - 0.08, 0)
    leaves[0].push(shade(knob, () => 0.5))
    return { trunk: flatList(trunk), leafA: mergeGeometries(leaves[0]), leafB: mergeGeometries(leaves[1]) }
  })
  return PALMS
}
let palmN = 0
function palm(parent, x, z, s = 1, y = 0) {
  const P = palmProtos()[palmN++ % 2]
  const ry = palmN * 2.39
  for (const [geo, mat] of [[P.trunk, M.trunk], [P.leafA, M.leafA], [P.leafB, M.leafB]]) place(parent, geo, mat, x, y, z, 0, ry, 0, s)
}
// Saguaros (two arm layouts) and a barrel cactus, each with pink flowers.
let CACTI = null
function cactusProtos() {
  if (CACTI) return CACTI
  const cap = (r, h, seg = 10) => lathe([[r * 0.92, 0], [r, 0.2], [r, h - r * 0.7], [r * 0.8, h - r * 0.22], [r * 0.4, h - 0.02], [0, h]], seg)
  const ribs = (x, z) => ((Math.round(Math.atan2(z, x) * 1.6) & 1) ? 0.06 : -0.04)
  CACTI = [0, 1].map((v) => {
    const rand = mulberry32(41 + v)
    const H = 3.6 + rand() * 1.2
    const parts = [cap(0.36, H)]
    const flowers = [new IcosahedronGeometry(0.11, 0).translate(0.05, H + 0.02, 0), new IcosahedronGeometry(0.09, 0).translate(-0.1, H - 0.05, 0.08)]
    const arms = v === 0 ? [[1, 1.4, 1.5], [-1, 2.1, 1.1]] : [[1, 1.8, 1.2]]
    for (const [s, ay, ah] of arms) {
      const reach = 0.62
      parts.push(strut(0.2, 0.2, [0, ay, 0], [s * reach, ay + 0.1, 0], 8))
      parts.push(new SphereGeometry(0.2, 8, 6).translate(s * reach, ay + 0.1, 0))
      parts.push(cap(0.22, ah, 8).translate(s * reach, ay + 0.1, 0))
      flowers.push(new IcosahedronGeometry(0.09, 0).translate(s * reach, ay + 0.12 + ah, 0))
    }
    return { body: shade(flatList(parts), (x, y, z) => 0.7 + 0.28 * Math.min(1, y / H) + ribs(x, z)), flower: flatList(flowers), h: H }
  })
  const barrel = lathe([[0.42, 0], [0.55, 0.28], [0.52, 0.62], [0.32, 0.84], [0, 0.88]], 12)
  CACTI.push({
    body: shade(barrel, (x, y, z) => 0.68 + y * 0.35 + ribs(x, z)),
    flower: flatList([0, 1, 2].map((k) => new IcosahedronGeometry(0.08, 0).translate(Math.cos(k * 2.1) * 0.12, 0.9, Math.sin(k * 2.1) * 0.12))),
    h: 0.9,
  })
  return CACTI
}
function cactus(parent, x, z, v, s = 1, y = 0, solid = false) {
  const P = cactusProtos()[v % 3]
  const ry = (x * 7.3 + z * 3.1) % 6.28
  place(parent, P.body, M.cactus, x, y, z, 0, ry, 0, s)
  place(parent, P.flower, M.flower, x, y, z, 0, ry, 0, s)
  if (solid) solidPole(0.42 * s, P.h * s, x, z)
}
let AGAVE = null
function agave(parent, x, z, s = 1, y = 0) {
  if (!AGAVE) {
    const parts = []
    for (let k = 0; k < 12; k++) {
      const tilt = 0.35 + (k % 3) * 0.3
      const len = 0.75 - (k % 3) * 0.12
      parts.push(new ConeGeometry(0.08, len, 4).translate(0, len / 2, 0).scale(1, 1, 0.45).rotateZ(tilt).rotateY(k * 2.4))
    }
    AGAVE = shade(flatList(parts), (px, py) => 0.62 + py * 0.9)
  }
  place(parent, AGAVE, M.agave, x, y, z, 0, x + z, 0, s)
}
// Rocks: jittered icosahedra, partly buried; sandstone shades + blue-grey boulders.
let ROCKS = null
function rockProtos() {
  if (ROCKS) return ROCKS
  ROCKS = [0, 1, 2].map((v) => {
    const g = nouv(new IcosahedronGeometry(1, v === 2 ? 1 : 0))
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      const z = p.getZ(i)
      const k = 1 + Math.sin(x * 3.1 + v) * 0.15 + Math.sin(y * 4.3 + z * 2.1 + v * 2) * 0.12
      p.setXYZ(i, x * k, y * k * 0.72, z * k)
    }
    g.translate(0, 0.3, 0)
    g.computeVertexNormals()
    const base = v === 2 ? COL.boulder : COL.rock[v]
    return colorize(g, (x, y) => [base, 0.8 + Math.max(0, y) * 0.25])
  })
  return ROCKS
}
function rock(parent, x, z, s = 1, v = 0, sy = 1) {
  const m = place(parent, rockProtos()[v % 3], M.rock, x, 0, z, 0, x * 1.7 + z, 0)
  m.scale.set(s, s * sy, s)
}
// A sandstone mesa: a stepped lathe with a wobbly outline and banded strata.
function mesaGeo(r, h, seed) {
  const pts = [[r * 1.2, -1], [r * 1.12, h * 0.16], [r * 0.95, h * 0.2], [r * 0.92, h * 0.52], [r * 0.82, h * 0.57], [r * 0.79, h * 0.93], [r * 0.7, h], [0, h]]
  const g = nouv(lathe(pts, 9).toNonIndexed())
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const a = Math.atan2(z, x)
    const k = 1 + 0.12 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 5 + y * 0.15 + seed * 2)
    p.setXYZ(i, x * k, y, z * k)
  }
  g.computeVertexNormals()
  return colorize(g, (x, y) => [COL.rock[Math.max(0, Math.floor((y / h) * 6)) % 4], 0.82 + 0.22 * Math.max(0, y / h)])
}

// Satellite dish head (vertex-coloured, one draw call): paraboloid bowl opening up +Y, rim ring,
// three feed struts, feed horn and back hub; then tilted to `elev` toward +Z. Pivot = bowl vertex.
function dishHead(R, elev) {
  const f = 0.6 * R
  const bowl = []
  for (let i = 0; i <= 6; i++) {
    const r = (i / 6) * R
    bowl.push([r, (r * r) / (4 * f)])
  }
  const depth = (R * R) / (4 * f)
  const parts = []
  const P = (g, c) => parts.push(nouv(tint(g, c)))
  P(lathe(bowl, 20), COL.white)
  P(ring(R, R * 0.035, 28, 4).rotateX(Math.PI / 2).translate(0, depth, 0), COL.lav)
  P(lathe([[R * 0.18, -R * 0.14], [R * 0.3, 0.02], [0, 0.02]], 12), COL.trim)
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + 0.5
    P(strut(R * 0.025, R * 0.02, [Math.cos(a) * R * 0.92, depth * 0.86, Math.sin(a) * R * 0.92], [0, f - R * 0.1, 0], 5), '#9a9db0')
  }
  P(lathe([[R * 0.11, f - R * 0.14], [R * 0.08, f + R * 0.02], [0, f + R * 0.03]], 10), COL.dark)
  const g = mergeGeometries(parts)
  g.rotateX(Math.PI / 2 - elev)
  return g
}

// Small sky rockets: a classic rocket (white, red bands + fins) and a shuttle stack (orange tank,
// two boosters, winged orbiter). Unlit additive flames + a glow sprite at the nozzles.
let dotTex = null
function skyMats() {
  return {
    white: new MeshStandardMaterial({ color: '#f7f7fb', roughness: 0.45, fog: false }),
    red: new MeshStandardMaterial({ color: '#e8343f', roughness: 0.5, fog: false }),
    orange: new MeshStandardMaterial({ color: '#e5893a', roughness: 0.6, fog: false }),
    dark: new MeshStandardMaterial({ color: '#2b2d3a', roughness: 0.5, metalness: 0.4, fog: false }),
    flame: new MeshBasicMaterial({ color: new Color('#ffb347').multiplyScalar(2.2), transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }),
    core: new MeshBasicMaterial({ color: new Color('#fff3c8').multiplyScalar(2.5), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }),
  }
}
function wingGeo(s) {
  const w = new Shape()
  w.moveTo(0, 2)
  w.lineTo(s * 3.6, 1.4)
  w.lineTo(s * 3.5, 2.5)
  w.lineTo(s * 0.9, 8.5)
  w.lineTo(0, 9.5)
  return new ExtrudeGeometry(w, { depth: 0.2, bevelEnabled: false }).translate(0, 0, -0.1)
}
function makeSkyRocket(kind, SM) {
  const root = new Group()
  const g = new Group()
  const nozzles = []
  if (kind === 0) {
    place(g, lathe([[1.05, 1.2], [1.2, 1.7], [1.2, 14], [1.1, 15.8], [0.78, 18], [0, 20.2]], 16), SM.white)
    for (const [y0, y1] of [[5, 6.2], [11, 11.8]]) place(g, lathe([[1.23, y0], [1.23, y1]], 16), SM.red)
    place(g, lathe([[0.81, 17.95], [0.43, 19.4], [0, 20.3]], 16), SM.red)
    for (let k = 0; k < 4; k++) place(g, rbox(0.22, 3.6, 1.7, 0.08, 1).translate(0, 3.2, 1.75).rotateY(k * Math.PI / 2 + Math.PI / 4), SM.red)
    place(g, lathe([[0.55, 1.3], [0.75, 0.6], [0.98, -0.2]], 14), SM.dark)
    place(g, new SphereGeometry(0.34, 10, 8).scale(1, 1, 0.4).translate(0, 14.8, 1.17), SM.dark)
    nozzles.push([0, -0.2, 0, 1])
  } else {
    place(g, lathe([[1.5, 0.6], [1.6, 1.2], [1.6, 19], [1.2, 22], [0.5, 23.6], [0, 24]], 16), SM.orange)
    for (const s of [-1, 1]) {
      place(g, lathe([[0.62, -0.4], [0.7, 0.2], [0.7, 19.5], [0.55, 21.2], [0, 22.2]], 12), SM.white, s * 2.35, 0, 0)
      place(g, lathe([[0.4, 0.2], [0.55, -0.5], [0.66, -1.1]], 10), SM.dark, s * 2.35, 0, 0)
      nozzles.push([s * 2.35, -1.1, 0, 0.8])
    }
    const oz = 2.5
    place(g, lathe([[0.95, 1.2], [1.05, 2], [1.05, 13.5], [0.85, 15.2], [0.45, 16.4], [0, 16.8]], 12), SM.white, 0, 0, oz)
    place(g, lathe([[0.62, 15.7], [0.4, 16.4], [0, 16.85]], 12), SM.dark, 0, 0.02, oz)
    for (const s of [-1, 1]) place(g, wingGeo(s), SM.white, 0, 0, oz + 0.35)
    place(g, rbox(0.18, 3.4, 1.7, 0.06, 1), SM.white, 0, 3.6, oz + 1.6, -0.35)
    place(g, lathe([[0.35, 1.3], [0.5, 0.7], [0.62, 0.3]], 10), SM.dark, 0, 0, oz)
    nozzles.push([0, 0.3, oz, 0.75])
  }
  root.add(bake(g, false))
  const cone = (rk, hk) => mergeGeometries(nozzles.map(([x, y, z, s]) => new ConeGeometry(rk * s, hk * s, 12, 1, true).rotateX(Math.PI).translate(x, y - (hk * s) / 2, z)))
  const flame = new Mesh(cone(0.85, 7), SM.flame)
  const core = new Mesh(cone(0.45, 3.6), SM.core)
  if (!dotTex) {
    dotTex = new CanvasTexture(paintSoftDot(64))
    dotTex.colorSpace = SRGBColorSpace
  }
  const glow = new Sprite(new SpriteMaterial({ map: dotTex, color: '#ffb35a', transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, opacity: 0.9 }))
  glow.scale.setScalar(kind === 0 ? 14 : 18)
  glow.position.y = -2.5
  root.add(flame, core, glow)
  for (const o of [flame, core, glow]) o.renderOrder = 4
  root.visible = false
  return { root, flame, core, glow }
}

// --- Street props ----------------------------------------------------------------------------
// Desert planter: rounded lilac stone box, gravel top, a palm or a saguaro with agaves round it.
function planter(parent, x, z, kind = 0, y = Y) {
  place(parent, rbox(1.8, 0.75, 1.8, 0.12, 2), M.concrete, x, y + 0.375, z)
  place(parent, roundSlab(1.94, 1.94, 0.1, 0.16, 0.025), M.lav, x, y + 0.76, z)
  place(parent, roundSlab(1.62, 1.62, 0.04, 0.12, 0.01), M.gravel, x, y + 0.815, z)
  for (const [sx, sz] of [[1, 1], [-1, -1]]) agave(parent, x + sx * 0.5, z + sz * 0.5, 0.7, y + 0.83)
  if (kind % 2) cactus(parent, x, z, kind % 3, 0.62, y + 0.82)
  else palm(parent, x, z, 0.9, y + 0.8)
  solidBox(0.9, 0.6, 0.9, x, y + 0.4, z)
}

// Bollard: flanged base, tapered steel post, reflective band, domed cap (~240 tris).
let BOL = null
function bollard(parent, x, z) {
  if (!BOL) {
    BOL = [
      [lathe([[0.21, 0], [0.21, 0.035], [0.15, 0.075]], 12), M.dark],
      [lathe([[0.145, 0.06], [0.132, 0.14], [0.13, 0.84]], 12), M.metal],
      [lathe([[0.134, 0.6], [0.134, 0.72]], 12), M.reflect],
      [lathe([[0.13, 0.83], [0.142, 0.85], [0.142, 0.88], [0.12, 0.94], [0.075, 0.99], [0, 1.01]], 12), M.lav],
    ]
  }
  for (const [geo, mat] of BOL) place(parent, geo, mat, x, Y, z)
}

function lamp(parent, x, z, dir = 1, y = Y, h = 9) {
  const g = new Group()
  place(g, lathe([[0.32, 0], [0.32, 0.22], [0.22, 0.3], [0.17, 0.55], [0.13, h - 0.6], [0.11, h - 0.35]], 10), M.dark)
  place(g, lathe([[0.19, 0.5], [0.19, 0.64]], 10), M.lav)
  place(g, strut(0.085, 0.075, [0, h - 0.5, 0], [0, h - 0.05, dir * 0.45], 8), M.dark)
  place(g, strut(0.075, 0.06, [0, h - 0.05, dir * 0.45], [0, h + 0.04, dir * 1.7], 8), M.dark)
  place(g, new SphereGeometry(0.09, 8, 6), M.dark, 0, h - 0.05, dir * 0.45)
  place(g, rbox(0.55, 0.2, 1.0, 0.08, 2), M.dark, 0, h - 0.02, dir * 2.05)
  place(g, rbox(0.42, 0.05, 0.82, 0.02, 1), M.lampLens, 0, h - 0.13, dir * 2.05)
  place(g, rbox(0.3, 0.06, 0.6, 0.03, 1), M.neonCyan, 0, h + 0.1, dir * 2.0)
  g.position.set(x, y, z)
  parent.add(g)
  return new Vector3(x, y + h - 0.6, z + dir * 2.0)
}

function trolley(parent, x, z, ry) {
  const g = new Group()
  for (const s of [-1, 1]) {
    place(g, strut(0.02, 0.02, [s * 0.3, 0.17, -0.52], [s * 0.3, 0.17, 0.52], 6), M.metal)
    place(g, strut(0.022, 0.022, [s * 0.33, 0.17, -0.5], [s * 0.33, 1.2, -0.58], 6), M.metal)
    for (const wz of [-0.45, 0.45]) {
      place(g, new BoxGeometry(0.03, 0.1, 0.06), M.metal, s * 0.3, 0.13, wz)
      place(g, new CylinderGeometry(0.08, 0.08, 0.05, 10).rotateZ(Math.PI / 2), M.dark, s * 0.3, 0.08, wz)
    }
  }
  for (const y of [0.55, 0.85]) place(g, strut(0.016, 0.016, [-0.33, y, -0.52 - (y - 0.17) * 0.08], [0.33, y, -0.52 - (y - 0.17) * 0.08], 6), M.metal)
  place(g, rbox(0.66, 0.04, 1.02, 0.015, 1), M.metal, 0, 0.36, 0.02)
  place(g, rbox(0.7, 0.5, 0.04, 0.02, 1), M.metal, 0, 0.62, 0.52)
  place(g, rbox(0.56, 0.36, 0.045, 0.02, 1), M.dark, 0, 0.62, 0.52)
  place(g, strut(0.035, 0.035, [-0.38, 1.2, -0.58], [0.38, 1.2, -0.58], 8), M.accent)
  g.position.set(x, Y, z)
  g.rotation.y = ry
  parent.add(g)
}

function bench(parent, x, z, ry = 0) {
  const g = new Group()
  for (const s of [-1, 1]) {
    place(g, rbox(0.08, 0.46, 0.56, 0.03, 1), M.dark, s * 1.08, 0.23, 0)
    place(g, rbox(0.09, 0.06, 0.5, 0.025, 1), M.dark, s * 1.08, 0.7, 0.03)
    place(g, rbox(0.06, 0.26, 0.06, 0.02, 1), M.dark, s * 1.08, 0.57, 0.2)
    place(g, rbox(0.06, 0.62, 0.06, 0.02, 1), M.dark, s * 1.08, 0.76, -0.27, -0.15)
  }
  for (let i = 0; i < 4; i++) place(g, rbox(2.3, 0.05, 0.12, 0.02, 1), M.wood, 0, 0.48, -0.2 + i * 0.135)
  for (let i = 0; i < 3; i++) place(g, rbox(2.3, 0.1, 0.04, 0.02, 1), M.wood, 0, 0.64 + i * 0.13, -0.29 - i * 0.02, -0.15)
  place(g, rbox(2.1, 0.04, 0.04, 0.015, 1), M.metal, 0, 0.43, 0)
  g.position.set(x, Y, z)
  g.rotation.y = ry
  parent.add(g)
  solidBox(1.2, 0.5, 0.3, x, Y + 0.5, z, ry)
}

function bin(parent, x, z) {
  place(parent, lathe([[0.27, 0], [0.3, 0.06], [0.32, 0.92]], 14), M.dark, x, Y, z)
  place(parent, lathe([[0.327, 0.5], [0.327, 0.66]], 14), M.accent, x, Y, z)
  place(parent, lathe([[0.3, 0.9], [0.345, 0.92], [0.345, 0.98], [0.3, 1.03], [0.16, 1.08], [0, 1.1]], 14), M.lav, x, Y, z)
  place(parent, rbox(0.26, 0.07, 0.04, 0.02, 1), M.dark, x, Y + 0.99, z + 0.32)
  solidPole(0.35, 1, x, z)
}

// ---------------------------------------------------------------------------------------
export function buildExterior(scene, { lighting, fx }) {
  materials()
  const S = new Group() // static, baked at the end
  const rand = mulberry32(99)

  // --- Ground and roads ---------------------------------------------------------
  flat(S, -600, 600, -400, 400, -0.08, M.sand, 7)
  flat(S, -400, 400, A.roadA[0], A.roadA[1], 0, M.asphalt, 8)
  flat(S, -400, 400, A.roadB[0], A.roadB[1], 0, M.asphalt, 8)
  addFixed(RAPIER.ColliderDesc.cuboid(400, 1, 400), { x: 0, y: -1, z: 0 })

  // Sidewalk (terminal side), median, far sidewalk: raised slabs with a bright curb.
  const slab = (x0, x1, z0, z1) => {
    tiledBox(S, x1 - x0, Y + 0.3, z1 - z0, M.walk, (x0 + x1) / 2, (Y - 0.3) / 2, (z0 + z1) / 2, 1.6)
    addFixed(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, 0.5, (z1 - z0) / 2), { x: (x0 + x1) / 2, y: Y - 0.5, z: (z0 + z1) / 2 })
  }
  slab(-400, 400, A.facadeZ - 60, A.curbZ)
  slab(-400, 400, A.median[0], A.median[1])
  slab(-400, 400, A.farWalk[0], A.farWalk[1])
  for (const z of [A.curbZ - 0.15, A.median[0] + 0.15, A.median[1] - 0.15, A.farWalk[0] + 0.15]) box(S, 800, 0.03, 0.3, M.curb, 0, Y + 0.005, z)
  // drainage grate along the terminal curb (slotted)
  flat(S, -400, 400, -1.5, -1.2, Y + 0.01, M.grate, 1)

  // Lane paint: dashed lane lines, solid edges, yellow centre on the far road.
  const dash = (z, mat, len = 3, gap = 5, w = 0.15) => {
    for (let x = -300; x < 300; x += len + gap) flat(S, x, x + len, z - w / 2, z + w / 2, 0.012, mat)
  }
  const solid = (z, mat, w = 0.18) => flat(S, -400, 400, z - w / 2, z + w / 2, 0.012, mat)
  dash(4, M.paint)
  dash(8, M.paint)
  solid(0.45, M.paint)
  solid(11.6, M.paint)
  dash(21, M.yellow, 2, 3)
  solid(16.45, M.paint)
  solid(25.6, M.paint)
  // Crosswalks (zebra) across both roads, tactile pads on each side.
  for (const [z0, z1] of [A.roadA, A.roadB]) for (let z = z0 + 0.7; z < z1 - 0.4; z += 1.1) flat(S, -25, -19, z, z + 0.55, 0.013, M.paint)
  for (const z of [-0.55, 12.55, 15.45, 26.55]) flat(S, -24.5, -19.5, z - 0.3, z + 0.3, Y + 0.012, M.yellow)
  // "DROP OFF ONLY" in the curb lane, readable by drivers heading -X.
  const decal = new MeshBasicMaterial({ map: tex(paintRoadText(['DROP', 'OFF', 'ONLY'])), transparent: true, depthWrite: false, color: '#dcdcdc' })
  for (const x of [-14, 22, 48, -46]) {
    const g = new PlaneGeometry(3.4, 3.4)
    g.rotateX(-Math.PI / 2)
    g.rotateY(-Math.PI / 2)
    const m = new Mesh(g, decal)
    m.position.set(x, 0.015, 2)
    scene.add(m)
  }

  // --- Terminal facade -------------------------------------------------------------
  const fz = A.facadeZ
  const top = 13.4
  const dh = A.doorHalf
  const hall = A.hall
  // Opaque glass outside the hall, see-through glass in front of it.
  wall(S, -L, hall.x0, Y, top, fz, M.glass, 4, 4.4)
  wall(S, hall.x1, L, Y, top, fz, M.glass, 4, 4.4)
  const seeL = wall(scene, hall.x0, -dh, Y, top, fz, M.glassSee, 4, 4.4)
  const seeR = wall(scene, dh, hall.x1, Y, top, fz, M.glassSee, 4, 4.4)
  const seeT = wall(scene, -dh, dh, A.doorHeight + Y, top, fz, M.glassSee, 4, 4.4)
  for (const m of [seeL, seeR, seeT]) m.renderOrder = 2
  // Rounded indigo mullions + transoms, a low sill rail, white columns with lavender capitals.
  const mullion = rbox(0.22, top - Y, 0.3, 0.06, 1)
  for (let x = -L; x <= L; x += 4) if (Math.abs(x) > dh + 0.2) place(S, mullion, M.navy, x, (top + Y) / 2, fz + 0.05)
  for (let y = Y + 4.4; y < top; y += 4.4) {
    place(S, rbox(hall.x0 + L - 0.1, 0.18, 0.28, 0.05, 1), M.navy, (-L + hall.x0) / 2, y, fz + 0.05)
    place(S, rbox(L - hall.x1, 0.18, 0.28, 0.05, 1), M.navy, (L + hall.x1) / 2, y, fz + 0.05)
    place(S, rbox(hall.x1 - hall.x0, 0.18, 0.28, 0.05, 1), M.navy, 0, y, fz + 0.05)
  }
  for (const s of [-1, 1]) place(S, rbox(L - dh - 0.4, 0.32, 0.34, 0.06, 1), M.navy, s * (L + dh + 0.4) / 2, Y + 0.16, fz + 0.06)
  const colGeo = rbox(0.9, top - Y + 0.6, 0.7, 0.2, 2)
  const plinth = rbox(1.1, 0.4, 0.9, 0.08, 1)
  const capital = rbox(1.0, 0.24, 0.8, 0.06, 1)
  const colStripe = rbox(0.94, 0.12, 0.74, 0.05, 1)
  for (let x = -L + 4; x <= L - 4; x += 8) {
    if (Math.abs(x) < 5) continue
    place(S, colGeo, M.white, x, (top + Y) / 2 + 0.3, fz + 0.5)
    place(S, plinth, M.concrete, x, Y + 0.2, fz + 0.5)
    place(S, capital, M.lav, x, top - 0.45, fz + 0.5)
    place(S, colStripe, M.neonCyan, x, Y + 2.6, fz + 0.5)
    solidBox(0.45, 7, 0.35, x, 7, fz + 0.5)
  }
  place(S, rbox(2 * L + 1, 1.3, 1.0, 0.18, 2), M.white, 0, top + 0.6, fz + 0.2) // top fascia
  box(S, 2 * L + 1.02, 0.14, 1.04, M.lav, 0, top + 0.18, fz + 0.2)
  box(S, 2 * L + 1.03, 0.06, 1.05, M.neonLav, 0, top + 0.95, fz + 0.2)
  place(S, rbox(2 * L + 1.2, 0.16, 1.24, 0.06, 1), M.white, 0, top + 1.3, fz + 0.2)
  // Entrance surround: indigo header + frame, door sensors, ribbed entry mat, sign above.
  place(S, rbox(2 * dh + 1.6, 1.6, 0.6, 0.12, 2), M.navy, 0, Y + A.doorHeight + 0.8, fz + 0.2)
  for (const s of [-1, 1]) {
    place(S, rbox(0.35, A.doorHeight, 0.5, 0.08, 1), M.navy, s * (dh + 0.18), Y + A.doorHeight / 2, fz + 0.15)
    place(S, rbox(0.4, 0.1, 0.14, 0.04, 1), M.dark, s * 1.2, Y + A.doorHeight - 0.06, fz + 0.4)
    place(S, rbox(0.08, A.doorHeight - 0.2, 0.08, 0.03, 1), M.neonCyan, s * (dh + 0.4), Y + A.doorHeight / 2, fz + 0.42)
  }
  tiledBox(S, 2 * dh + 1.2, 0.04, 2.2, M.grate, 0, Y + 0.02, fz + 1.2, 1) // entry mat
  const dep = fontTex(cvs(512, 96), (c) => drawBadge(c, 'departures', COL.trim))
  const depMat = new MeshStandardMaterial({ map: dep, emissiveMap: dep, emissive: '#ffffff', emissiveIntensity: 0.9, transparent: true })
  const depSign = new Mesh(new PlaneGeometry(5.6, 1.05), depMat)
  depSign.position.set(0, Y + A.doorHeight + 0.82, fz + 0.52)
  scene.add(depSign)
  // Facade walls (collision): split around the door opening.
  solidBox((L - dh) / 2, 8, 0.25, -(L + dh) / 2, 8, fz - 0.1)
  solidBox((L - dh) / 2, 8, 0.25, (L + dh) / 2, 8, fz - 0.1)
  solidBox(dh, 5, 0.25, 0, A.doorHeight + Y + 5, fz - 0.1)

  // The big SKYPORT SPACEPORT sign over the entrance (under the canopy, readable from the curb):
  // an indigo slab hung from the canopy, neon rim, glowing letters + rocket logo.
  const signY = Y + 8.6
  const signW = 21.6
  const signH = 3.9
  place(S, rbox(signW, signH, 0.4, 0.35, 2), M.navy, 0, signY, fz + 0.45)
  for (const s of [-1, 1]) {
    place(S, rbox(signW + 0.2, 0.12, 0.12, 0.05, 1), M.neonLav, 0, signY + s * (signH / 2 + 0.02), fz + 0.64)
    place(S, rbox(0.12, signH + 0.2, 0.12, 0.05, 1), M.neonLav, s * (signW / 2 + 0.02), signY, fz + 0.64)
    place(S, pole(0.06, signY + signH / 2, A.canopyY - 0.2, 6), M.metal, s * 8, 0, fz + 0.45)
  }
  const bigCanvas = cvs(1024, 160)
  const bigTex = fontTex(bigCanvas, drawBigSign)
  const signMat = neon('#ffffff', 1.8, { map: bigTex, transparent: true, depthWrite: false })
  const bigSign = new Mesh(new PlaneGeometry(signW - 0.8, ((signW - 0.8) * 160) / 1024), signMat)
  bigSign.position.set(0, signY, fz + 0.67)
  bigSign.renderOrder = 3
  scene.add(bigSign)
  const sign = { level: 1, on: true, ft: 1, k: 1.8, col: new Color() }
  const setSignLevel = (l) => {
    if (Math.abs(l - sign.level) < 0.01) return
    sign.level = l
    retint(signMat, sign.col.setRGB(l, l, l), sign.k)
  }

  // Building shell behind the facade: roof slab, side + back walls, rooftop plant rooms with dishes.
  // (the east side stops at the security hall's end wall, x = 92: the concourse + gates continue from there)
  const eastX = SECURITY.hall.x1
  tiledBox(S, L + eastX, 1.2, 60, M.white, (eastX - L) / 2, top + 0.6, fz - 30, 4)
  box(S, 1, top, 60, M.white, -L, top / 2, fz - 30)
  box(S, 1, top, 26, M.white, eastX - 0.5, top / 2, fz - 47)
  const dishSpots = [] // [x, y, z, scale, phase]
  for (const [x, w, d] of [[-50, 14, 8], [-20, 8, 6], [40, 16, 10]]) {
    place(S, rbox(w, 2.5, d, 0.2, 1), M.concrete, x, top + 2.4, fz - 25)
    for (const dy of [-0.5, 0.7]) box(S, w + 0.04, 0.12, d + 0.04, M.lav, x, top + 2.4 + dy, fz - 25)
    place(S, pole(0.14, top + 3.6, top + 5.0, 8), M.metal, x, 0, fz - 25)
    dishSpots.push([x, top + 5.0, fz - 25, 0.42, x * 0.1])
  }

  // --- Canopy over the curb ------------------------------------------------------------
  const cz0 = fz + 0.4
  const cz1 = A.median[1] + 0.6
  const cy = A.canopyY
  const cmz = (cz0 + cz1) / 2
  const canopy = new Mesh(rbox(2 * L, 0.6, cz1 - cz0, 0.22, 2), M.white)
  canopy.position.set(0, cy + 0.3, cmz)
  canopy.receiveShadow = true
  scene.add(canopy)
  const edge = new Mesh(rbox(2 * L, 1.1, 0.4, 0.15, 2), M.white)
  edge.position.set(0, cy + 0.2, cz1)
  edge.receiveShadow = true
  scene.add(edge)
  box(S, 2 * L, 0.1, 0.42, M.neonLav, 0, cy - 0.38, cz1)
  const fascia = fontTex(cvs(1024, 64), (c) => drawBadge(c, 'skyport spaceport', COL.trim))
  const fasciaSign = new Mesh(new PlaneGeometry(16, 1.0), new MeshStandardMaterial({ map: fascia, emissiveMap: fascia, emissive: '#ffffff', emissiveIntensity: 0.8, transparent: true }))
  fasciaSign.position.set(0, cy + 0.2, cz1 + 0.22)
  scene.add(fasciaSign)
  const strips = new Group()
  for (let z = cz0 + 1.6; z < cz1 - 0.8; z += 2.4) box(strips, 2 * L - 2, 0.06, 0.22, M.strip, 0, cy - 0.04, z)
  // Primary beams every 16 m, secondary joists every 4 m (a coffered underside).
  const beam = rbox(0.5, 0.9, cz1 - cz0, 0.12, 1)
  const joist = new BoxGeometry(0.16, 0.3, cz1 - cz0 - 0.6)
  for (let x = -L + 4; x <= L - 4; x += 4) {
    if ((x + L - 8) % 16 === 0) place(S, beam, M.white, x, cy - 0.4, cmz)
    else place(S, joist, M.white, x, cy - 0.15, cmz)
  }
  // Median columns: plinth, tapered shaft with a glowing node, four branching struts to the roof.
  const zc = (A.median[0] + A.median[1]) / 2
  const colShaft = lathe([[0.56, Y + 0.3], [0.5, Y + 1.2], [0.42, cy - 2.8], [0.52, cy - 2.55], [0.52, cy - 2.3], [0.4, cy - 2.05], [0.36, cy - 0.85]], 18)
  const colNode = lathe([[0.535, cy - 2.52], [0.535, cy - 2.33]], 18)
  const colBase = lathe([[0.8, 0], [0.8, Y + 0.25], [0.68, Y + 0.32], [0.56, Y + 0.34]], 18)
  const branches = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) branches.push(strut(0.15, 0.1, [0, cy - 2.45, 0], [sx * 2.4, cy - 0.05, sz * 1.5], 8))
  const branchGeo = flatList(branches)
  const shoe = rbox(0.5, 0.08, 0.5, 0.03, 1)
  for (let x = -L + 8; x <= L - 8; x += 16) {
    place(S, colShaft, M.white, x, 0, zc)
    place(S, colNode, M.neonCyan, x, 0, zc)
    place(S, colBase, M.lav, x, 0, zc)
    place(S, branchGeo, M.white, x, 0, zc)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) place(S, shoe, M.metal, x + sx * 2.4, cy - 0.05, zc + sz * 1.5)
    solidPole(0.55, cy, x, zc)
  }
  scene.add(bake(strips))

  // --- Street furniture ------------------------------------------------------------------
  for (let k = -39; k <= 39; k++) {
    const x = k * 2.4
    if (Math.abs(x + 22) < 3.2) continue
    bollard(S, x, -0.75)
    solidPole(0.16, 1, x, -0.75)
  }
  ;[-38, -14, 18, 34, 58, -62].forEach((x, i) => planter(S, x, -2.6, i))
  ;[-80, -48, -32, 32, 48, 80].forEach((x, i) => planter(S, x, zc, i + 1))
  for (const x of [-10, -26, 14, 26]) bench(S, x, fz + 1.6)
  for (const x of [-7, 7, -30, 30]) bin(S, x, fz + 1.3)
  trolley(S, -16.5, fz + 2, 0.2)
  trolley(S, -17.4, fz + 2.1, 0.25)
  trolley(S, 21, fz + 2.2, -0.3)
  const lampPts = []
  for (let x = -96; x <= 96; x += 24) lampPts.push(lamp(S, x, A.farWalk[0] + 1, -1))
  for (const p of lampPts.filter((p) => Math.abs(p.x) < 50).slice(0, 4)) lighting?.addLamp(p.x, p.y, p.z, M.lampLens)

  // --- Far side: the desert ---------------------------------------------------------------
  // A row of palms behind the far sidewalk, cacti, agaves and rocks scattered over the sand.
  const fw = A.farWalk[1]
  for (let x = -112; x <= 112; x += 14) palm(S, x + rand() * 3, fw + 3.5 + rand() * 2.5, 1 + rand() * 0.3)
  const dishXs = [-46, -16, 16, 46]
  const nearDish = (x, z) => (dishXs.some((dx) => Math.abs(x - dx) < 8) && Math.abs(z - 56) < 9) || (Math.abs(x) < 6 && Math.abs(z - 64) < 5)
  for (let i = 0; i < 26; i++) {
    const x = -125 + rand() * 250
    const z = fw + 8 + rand() * 60
    if (nearDish(x, z)) continue
    cactus(S, x, z, i, 0.85 + rand() * 0.45, 0, true)
    if (rand() < 0.6) agave(S, x + 1.2, z + 0.6, 0.9 + rand() * 0.5)
  }
  for (let i = 0; i < 38; i++) {
    const x = -160 + rand() * 320
    const z = fw + 6 + rand() * 110
    if (nearDish(x, z)) continue
    rock(S, x, z, 0.6 + rand() * 1.8, i, 0.7 + rand() * 0.6)
  }
  // West of the terminal: more desert between the building and the mesas.
  for (let i = 0; i < 14; i++) {
    const x = -L - 8 - rand() * 70
    const z = -10 - rand() * 90
    if (i % 2) cactus(S, x, z, i, 0.9 + rand() * 0.4, 0, true)
    else rock(S, x, z, 0.8 + rand() * 2, i, 0.8)
  }
  // Satellite dish array: pads, pedestals + yokes (baked); the dish heads turn (instanced).
  for (const x of dishXs) {
    const z = 56 + (Math.abs(x) > 30 ? -2 : 2)
    place(S, rbox(7, 0.5, 7, 0.2, 1), M.concrete, x, 0.15, z)
    place(S, lathe([[1.3, 0.4], [1.0, 0.9], [0.72, 5.6], [0.95, 6.0], [0.95, 6.4]], 12), M.white, x, 0, z)
    place(S, lathe([[1.0, 2.4], [1.0, 2.7]], 12), M.lav, x, 0, z)
    place(S, rbox(2.2, 0.9, 1.2, 0.2, 1), M.navy, x, 6.7, z)
    solidPole(1.1, 6.5, x, z)
    dishSpots.push([x, 7.0, z, 1, x * 0.07])
  }
  place(S, rbox(6, 3, 4, 0.4, 2), M.white, 0, 1.5, 64) // dish control hut
  place(S, rbox(6.1, 0.3, 4.1, 0.1, 1), M.lav, 0, 2.6, 64)
  place(S, rbox(2.6, 0.9, 0.1, 0.05, 1), M.navy, 0, 1.6, 61.98)
  solidBox(3, 1.5, 2, 0, 1.5, 64)

  // Sandstone mesas on the horizon (where the city hotels used to be) and soft dunes.
  ;[[-200, -40, 22, 26], [-175, 75, 16, 18], [205, -28, 16, 22], [185, 85, 20, 16], [-120, 170, 26, 20]].forEach(([x, z, r, h], i) => {
    place(S, mesaGeo(r, h, i * 1.7 + 1), M.rock, x, 0, z, 0, i, 0)
  })
  for (const [x, z, sx, sy, sz] of [[-150, 140, 42, 5, 26], [70, 185, 55, 6, 30], [250, 140, 40, 5, 24], [-300, -130, 50, 7, 32], [-40, 260, 70, 8, 34]]) {
    const g = new SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * sx * 0.3, uv.getY(i) * sy * 0.3)
    g.scale(sx, sy, sz)
    place(S, g, M.sand, x, -0.3, z)
  }

  // --- Launch-control tower behind the terminal ----------------------------------------------
  // Flared base, banded shaft with window slits, glass cab with mullions, balcony + railing,
  // overhanging roof, antenna mast with a red beacon and a spinning radar dish.
  const towerX = 70
  const towerZ = -120
  const shaftR = (y) => (y < 10 ? 3.0 + (10 - y) * 0.05 : 3.0 - (Math.min(y, 30) - 10) * 0.02 - Math.max(0, y - 30) * 0.015)
  place(S, lathe([[5.2, 0], [5.2, 1.0], [4.4, 1.3], [4.2, 1.5]], 24), M.concrete, towerX, 0, towerZ)
  place(S, lathe([[3.7, 1.4], [3.3, 4], [3.0, 10], [2.6, 30], [2.45, 40], [2.55, 41.5], [3.4, 42.8], [4.5, 43.75]], 24), M.white, towerX, 0, towerZ)
  for (const y of [14, 28, 38]) place(S, lathe([[shaftR(y) + 0.06, y], [shaftR(y + 0.6) + 0.06, y + 0.6]], 24), M.lav, towerX, 0, towerZ)
  place(S, lathe([[shaftR(20) + 0.07, 20], [shaftR(20.25) + 0.07, 20.25]], 24), M.neonCyan, towerX, 0, towerZ)
  for (let y = 6; y < 38; y += 4) {
    if (y === 14 || y === 26) continue
    const r = shaftR(y)
    box(S, 0.5, 1.8, 0.14, M.navy, towerX, y, towerZ + r - 0.02)
    box(S, 0.14, 1.8, 0.5, M.navy, towerX + r - 0.02, y, towerZ)
    box(S, 0.14, 1.8, 0.5, M.navy, towerX - r + 0.02, y, towerZ)
  }
  place(S, new CylinderGeometry(6, 4.4, 4.5, 16), M.glass, towerX, 46, towerZ)
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2
    place(S, strut(0.08, 0.08, [Math.sin(a) * 4.42, 43.75, Math.cos(a) * 4.42], [Math.sin(a) * 6.02, 48.25, Math.cos(a) * 6.02], 6), M.navy, towerX, 0, towerZ)
  }
  place(S, lathe([[4.3, 43.6], [5.3, 43.6], [5.3, 43.85], [4.3, 43.85]], 32), M.white, towerX, 0, towerZ)
  place(S, ring(5.25, 0.05, 40, 4), M.metal, towerX, 44.8, towerZ, Math.PI / 2)
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2
    place(S, pole(0.03, 43.85, 44.8, 4), M.metal, towerX + Math.sin(a) * 5.25, 0, towerZ + Math.cos(a) * 5.25)
  }
  place(S, lathe([[5.9, 48.15], [6.75, 48.15], [6.75, 48.85], [6.1, 49.25], [3.2, 49.65], [0, 49.75]], 24), M.white, towerX, 0, towerZ)
  place(S, lathe([[6.78, 48.3], [6.78, 48.5]], 24), M.neonLav, towerX, 0, towerZ)
  place(S, rbox(2, 0.8, 1.4, 0.12, 1), M.concrete, towerX - 2, 50.1, towerZ + 1)
  place(S, pole(0.13, 49.6, 55, 8), M.dark, towerX, 0, towerZ)
  for (const y of [52.6, 53.9]) box(S, 1.6, 0.07, 0.07, M.dark, towerX, y, towerZ)
  place(S, pole(0.06, 49.6, 53.5, 6), M.dark, towerX + 2.4, 0, towerZ - 1.2)
  place(S, lathe([[0.5, 49.6], [0.35, 50.2], [0.2, 51.1]], 10), M.dark, towerX + 2.6, 0, towerZ + 2.0)
  const beacon = new Mesh(new SphereGeometry(0.45, 10, 8), neon('#ff2a4a', 4))
  beacon.position.set(towerX, 55.2, towerZ)
  scene.add(beacon)
  const radar = new Mesh(dishHead(1.7, 0.45), M.dish)
  radar.position.set(towerX + 2.6, 51.15, towerZ + 2.0)
  radar.castShadow = true
  scene.add(radar)

  // --- Parked vehicles ----------------------------------------------------------------------
  const parked = new Group()
  const busA = makeBus({ stripe: COL.accent, dest: 'LAUNCH PAD' })
  busA.position.set(-7, 0, 10)
  busA.rotation.y = -Math.PI / 2
  const busB = makeBus({ stripe: '#ff5a7a', dest: 'ROCKET VIEW' })
  busB.position.set(-44, 0, 10)
  busB.rotation.y = -Math.PI / 2
  parked.add(busA, busB)
  solidBox(6.1, 1.6, 1.3, -7, 1.6, 10)
  solidBox(6.1, 1.6, 1.3, -44, 1.6, 10)
  for (const x of [-9.5, -16, -60]) {
    const t = makeHoverCar({ color: '#ffc21a', taxi: true })
    t.root.position.set(x, 0, 2)
    t.root.rotation.y = -Math.PI / 2
    t.body.position.y = HOVER_LANDED
    t.setHover(0.2, HOVER_LANDED)
    parked.add(t.root)
    solidBox(2.4, 0.8, 0.95, x, 0.8, 2)
  }
  scene.add(parked)

  // --- The hero hover taxi (driven by the cutscene) ------------------------------------------
  const taxi = makeHoverCar({ color: '#ffc21a', taxi: true, glow: true })
  taxi.root.position.set(140, 0, 2)
  taxi.root.rotation.y = -Math.PI / 2
  scene.add(taxi.root)

  // --- Hover traffic on the far road ---------------------------------------------------------
  const traffic = []
  const colors = ['#ff5a7a', '#f2f4f7', '#5b8cff', '#9a7cff', '#2b2d3a', '#ffc21a', '#35d0a0']
  for (let i = 0; i < 7; i++) {
    const dir = i % 2 ? 1 : -1
    const car = makeHoverCar({ color: colors[i], taxi: colors[i] === '#ffc21a', padColor: i % 3 ? '#7ef6ff' : '#c9b8ff' })
    car.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2
    const lane = dir > 0 ? 23.4 : 18.6
    car.root.position.set(-260 + i * 75 + rand() * 20, 0, lane)
    car.setHover(1, 0.62)
    scene.add(car.root)
    traffic.push({ car, dir, speed: 12 + rand() * 5, ph: rand() * 6 })
  }

  // --- Static bake + shadows -----------------------------------------------------------------
  const baked = bake(S, false)
  const casters = new Set([M.white, M.metal, M.dark, M.trunk, M.leafA, M.leafB, M.concrete, M.navy, M.lav, M.wood, M.reflect, M.accent, M.curb, M.cactus, M.agave, M.rock])
  baked.traverse((o) => {
    if (!o.isMesh) return
    o.receiveShadow = true
    // Small solid props cast shadows; huge flats and glass do not (cheaper, and the canopy stays bright).
    o.castShadow = casters.has(o.material)
  })
  scene.add(baked)

  // Dish heads: one instanced draw for the array + the roof dishes; they slowly sweep the sky.
  const dishes = new InstancedMesh(dishHead(4.2, 0.7), M.dish, dishSpots.length)
  dishes.instanceMatrix.setUsage(DynamicDrawUsage)
  dishes.castShadow = true
  dishes.receiveShadow = true
  dishes.frustumCulled = false
  scene.add(dishes)
  const o3 = new Object3D()
  const placeDishes = (t) => {
    dishSpots.forEach(([x, y, z, s, ph], i) => {
      o3.position.set(x, y, z)
      o3.rotation.set(0, Math.PI + Math.sin(t * 0.05 + ph) * 0.9 + ph, 0)
      o3.scale.setScalar(s)
      o3.updateMatrix()
      dishes.setMatrixAt(i, o3.matrix)
    })
    dishes.instanceMatrix.needsUpdate = true
  }
  placeDishes(0)

  // --- Sliding entrance doors ---------------------------------------------------------------
  // Each panel: glass, rounded frame (rails, stiles, kick plate), pull bar, frosted band.
  const doors = { open: 0, target: 0, panels: [], colliders: [] }
  const dH = A.doorHeight
  for (const s of [-1, 1]) {
    const p = new Group()
    const d = new Group()
    box(d, dh - 0.05, dH - 0.1, 0.03, M.doorGlass, 0, 0, 0)
    place(d, rbox(dh - 0.05, 0.14, 0.1, 0.03, 1), M.navy, 0, dH / 2 - 0.1, 0)
    place(d, rbox(dh - 0.05, 0.3, 0.1, 0.03, 1), M.navy, 0, -dH / 2 + 0.18, 0)
    place(d, rbox(0.09, dH - 0.1, 0.1, 0.03, 1), M.navy, -s * (dh / 2 - 0.05), 0, 0)
    place(d, rbox(0.06, dH - 0.1, 0.1, 0.02, 1), M.navy, s * (dh / 2 - 0.06), 0, 0)
    place(d, rbox(dh - 0.2, 0.07, 0.04, 0.02, 1), M.white, 0, -0.35, 0)
    place(d, pole(0.022, -0.35, 0.65, 8), M.metal, -s * (dh / 2 - 0.32), 0, 0.09)
    for (const y of [-0.3, 0.6]) place(d, new BoxGeometry(0.03, 0.03, 0.08), M.metal, -s * (dh / 2 - 0.32), y, 0.05)
    const pb = bake(d, false)
    pb.renderOrder = 3
    pb.traverse((o) => (o.renderOrder = 3))
    p.add(pb)
    p.position.set(s * dh / 2, Y + dH / 2, fz + 0.08)
    p.userData.s = s
    p.renderOrder = 3
    scene.add(p)
    doors.panels.push(p)
    doors.colliders.push(addFixed(RAPIER.ColliderDesc.cuboid(dh / 2, dH / 2, 0.1), { x: s * dh / 2, y: Y + dH / 2, z: fz }))
  }

  // --- Sky rockets: now and then a small rocket or shuttle lifts off far beyond the terminal ---------
  const SM = skyMats()
  const sky = { kinds: [makeSkyRocket(0, SM), makeSkyRocket(1, SM)], cur: null, n: 0, wait: 6, t: 0, x: 0, y: 0, z: 0, x0: 0, z0: 0, v: 0, a: 5.5, dir: 1, emit: 0, billow: 0 }
  for (const k of sky.kinds) scene.add(k.root)
  const rumble = jetLoop()
  const tmpV = new Vector3()
  function stepSky(dt) {
    const R = sky.cur.root
    sky.t += dt
    const t = sky.t
    sky.v = Math.min(160, sky.a * Math.max(0, t - 0.8)) // a short hold-down at ignition
    const th = Math.min(1.0, 0.0035 * Math.max(0, t - 2.5) ** 2) // gravity turn
    sky.y += Math.cos(th) * sky.v * dt
    sky.x += Math.sin(th) * sky.dir * sky.v * dt
    R.position.set(sky.x, sky.y, sky.z)
    R.rotation.z = -th * sky.dir
    // Smoke trail from the nozzle (rotated local (0, -1.5, 0)).
    const nx = sky.x + 1.5 * Math.sin(R.rotation.z)
    const ny = sky.y - 1.5 * Math.cos(R.rotation.z)
    if (t > 0.6) {
      sky.emit += dt
      while (sky.emit > 0.06) {
        sky.emit -= 0.06
        fx.trail(nx + (Math.random() - 0.5) * 0.8, ny, sky.z + (Math.random() - 0.5) * 0.8, { size: 2.4, size1: 13, life: 5.5, alpha: 0.5, color: '#f5f0ea', vx: (Math.random() - 0.5) * 0.6, vy: -0.4, vz: (Math.random() - 0.5) * 0.6, drag: 0.4, grav: -0.1, fadeIn: 0.04 })
      }
    }
    // The pad billows at lift-off.
    if (t < 3.2) {
      sky.billow += dt
      while (sky.billow > 0.14) {
        sky.billow -= 0.14
        fx.puff(sky.x0, 1.5, sky.z0, { count: 4, color: '#f3e7d6', size: 5, grow: 3.2, spread: 5, up: 1.2, speed: 7, life: 3.2, alpha: 0.5, drag: 1.1, grav: -0.15 })
      }
    }
  }
  // Start a lift-off. opts: x, z (default: the next site), head (s already flown, so it is up in
  // the sky at once), dir (+1 = pitches toward +X), kind (0 rocket, 1 shuttle), a (m/s² climb).
  function launchRocket({ x, z, head = 0, dir, kind, a = 5.5 } = {}) {
    if (sky.cur) sky.cur.root.visible = false
    const site = LAUNCH_SITES[sky.n % LAUNCH_SITES.length]
    sky.x0 = sky.x = x ?? site[0]
    sky.z0 = sky.z = z ?? site[1]
    sky.y = 0
    sky.dir = dir ?? (sky.x0 > 60 ? -1 : 1)
    sky.cur = sky.kinds[(kind ?? sky.n) % 2]
    sky.n++
    sky.cur.root.visible = true
    sky.t = 0
    sky.v = 0
    sky.a = a
    sky.emit = sky.billow = 0
    for (let i = 0, n = Math.round(head * 30); i < n; i++) stepSky(1 / 30)
  }

  // Vultures circling a slow-drifting thermal: one swept wing + half body per instance, mirrored.
  const ws = new Shape()
  ws.moveTo(0, -0.14)
  ws.quadraticCurveTo(0.35, -0.17, 0.72, -0.02)
  ws.lineTo(0.66, 0.05)
  ws.quadraticCurveTo(0.42, 0.08, 0.22, 0.12)
  ws.lineTo(0.05, 0.2)
  ws.lineTo(0, 0.2)
  const birdGeo = flatList([
    new ShapeGeometry(ws, 4).rotateX(-Math.PI / 2),
    new SphereGeometry(1, 8, 5, Math.PI / 2, Math.PI).scale(0.055, 0.05, 0.2).translate(0, 0, 0.02),
    new SphereGeometry(1, 6, 4, Math.PI / 2, Math.PI).scale(0.04, 0.04, 0.05).translate(0, 0.01, 0.22),
  ])
  const flock = Array.from({ length: 8 }, (_, i) => ({ r: 20 + (i % 3) * 9, ph: i * 0.8, h: (i % 4) * 3, sp: 0.14 + (i % 3) * 0.03 }))
  const birds = new InstancedMesh(birdGeo, new MeshStandardMaterial({ color: '#3a3040', roughness: 0.9, side: DoubleSide }), flock.length * 2)
  birds.instanceMatrix.setUsage(DynamicDrawUsage)
  birds.frustumCulled = false
  scene.add(birds)
  const thermal = { x: -40, y: 46, z: -60 }

  const pigeons = makePigeons(scene, rand)

  // --- Per-frame update ---------------------------------------------------------------------
  taxi.setBrake(0)
  return {
    taxi,
    doors,
    plane: sky.kinds[0], // (was the airliner overhead; kept for anything poking at exterior.plane)
    sign: bigSign,
    launchRocket,
    // The big sign: off (dim) or on; switching on flickers like a neon tube warming up.
    signPower(on, flicker = true) {
      sign.on = on
      sign.ft = on && flicker ? 0 : 1
      setSignLevel(on ? 1 : 0.22)
    },
    update(dt, t, { actors, camera }) {
      M.wind.value = t
      beacon.visible = t % 1.6 < 0.25
      radar.rotation.y = t * 0.9

      // Sign warm-up flicker.
      if (sign.on && sign.ft < 0.9) {
        sign.ft += dt
        const f = sign.ft
        setSignLevel(f >= 0.9 ? 1 : (Math.sin(f * 47) > 0.1 && Math.random() > 0.25) || f > 0.7 ? 1 : 0.3)
      }

      // Doors open for anyone close (player, cutscene actor, passengers).
      // (`doors.disabled`: the lobby's waiting room now stands in front of them.)
      let near = false
      if (!doors.disabled) for (const a of actors) if (Math.abs(a.x) < 5 && Math.abs(a.z - fz) < 5) near = true
      const want = near ? 1 : 0
      if (want !== doors.target) {
        doors.target = want
        const d = camera.position.distanceTo(tmpV.set(0, 2, fz))
        sfx('slide', { vol: Math.max(0, 0.45 - d * 0.012) })
      }
      doors.open += Math.sign(doors.target - doors.open) * Math.min(Math.abs(doors.target - doors.open), dt * 1.9)
      const e = doors.open * doors.open * (3 - 2 * doors.open)
      for (const p of doors.panels) p.position.x = p.userData.s * (dh / 2 + e * (dh - 0.1))
      for (const c of doors.colliders) c.setEnabled(!doors.disabled && doors.open < 0.6)

      // Hover traffic loops along the far road, bobbing on its pads.
      for (const c of traffic) {
        const r = c.car.root
        r.position.x += c.dir * c.speed * dt
        if (r.position.x > 280) r.position.x = -280
        if (r.position.x < -280) r.position.x = 280
        c.car.body.position.y = 0.62 + Math.sin(t * 2.2 + c.ph) * 0.05
        c.car.body.rotation.z = Math.sin(t * 1.3 + c.ph) * 0.015
      }

      // Dish heads sweep slowly.
      placeDishes(t)

      // Sky rockets: wait, lift off, climb + pitch over, burn out.
      if (sky.cur) {
        stepSky(dt)
        const k = sky.cur
        const fl = 1 + Math.sin(t * 47) * 0.1 + Math.random() * 0.12
        k.flame.scale.set(1, fl, 1)
        k.core.scale.set(1, 2 - fl, 1)
        k.glow.material.opacity = 0.7 + Math.random() * 0.3
        const d = camera.position.distanceTo(k.root.position)
        const fade = Math.min(1, sky.t) * Math.min(1, Math.max(0, (22 - sky.t) / 3))
        rumble.set((50 / (d + 50)) * 0.7 * fade, Math.max(0, 1 - d / 700) * fade)
        if (sky.t > 22 || sky.y > 1400) {
          k.root.visible = false
          sky.cur = null
          sky.wait = 14 + Math.random() * 14
          rumble.set(0, 0)
        }
      } else {
        sky.wait -= dt
        if (sky.wait <= 0) launchRocket()
      }

      // Vultures: soaring circles round a thermal, an occasional few flaps.
      thermal.x = -40 + Math.sin(t * 0.02) * 60
      let bi = 0
      for (const b of flock) {
        const a = t * b.sp + b.ph
        const bx = thermal.x + Math.cos(a) * b.r
        const bz = thermal.z + Math.sin(a) * b.r
        const by = thermal.y + b.h + Math.sin(t * 0.5 + b.ph) * 1.5
        const flapping = Math.sin(t * 0.7 + b.ph * 3) > 0.85
        const flap = 0.1 + (flapping ? Math.sin(t * 9 + b.ph) * 0.55 : Math.sin(t * 1.3 + b.ph) * 0.05)
        for (const s of [-1, 1]) {
          o3.position.set(bx, by, bz)
          o3.rotation.set(0, Math.atan2(-Math.sin(a), Math.cos(a)), 0)
          o3.rotateZ(-0.3)
          o3.rotateZ(s > 0 ? flap : Math.PI - flap)
          o3.scale.setScalar(2.2)
          o3.updateMatrix()
          birds.setMatrixAt(bi++, o3.matrix)
        }
      }
      o3.scale.setScalar(1)
      birds.instanceMatrix.needsUpdate = true

      pigeons.update(dt, t, actors, camera)
    },
  }
}

// --- Pigeons ----------------------------------------------------------------------------------
// Shaped body (lathe) + tail with a dark tip + legs and toes, head with iridescent neck,
// cere, beak and orange eyes, wings with two dark bars. One vertex-coloured material and
// shared geometry: 4 draw calls per bird (body, head, 2 wings). Wings fold at rest.
function makePigeons(scene, rand) {
  const PM = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.65, metalness: 0.1 })
  const parts = (list) => mergeGeometries(list.map(([geo, col]) => tint(geo, col)))
  const bodyParts = [
    [lathe([[0, -0.2], [0.045, -0.17], [0.085, -0.1], [0.112, -0.02], [0.115, 0.05], [0.095, 0.11], [0.06, 0.15], [0, 0.17]], 10).rotateX(Math.PI / 2).scale(0.85, 0.95, 1).rotateX(-0.15).translate(0, 0.17, 0), '#8e96a8'],
    [new SphereGeometry(0.07, 8, 6).scale(1, 0.8, 1.1).translate(0, 0.13, 0.08), '#a3abbb'],
    [rbox(0.1, 0.02, 0.16, 0.008, 1).rotateX(-0.3).translate(0, 0.17, -0.22), '#737b8e'],
    [new BoxGeometry(0.102, 0.022, 0.035).rotateX(-0.3).translate(0, 0.149, -0.287), '#2c3038'],
  ]
  for (const s of [-1, 1]) {
    bodyParts.push([new CylinderGeometry(0.008, 0.008, 0.09, 5).translate(s * 0.04, 0.045, 0.01), '#e07a86'])
    for (const a of [-0.5, 0, 0.5]) bodyParts.push([new BoxGeometry(0.007, 0.006, 0.04).translate(0, 0.004, 0.02).rotateY(a).translate(s * 0.04, 0, 0.01), '#d06a78'])
  }
  const bodyGeo = parts(bodyParts)
  const headParts = [
    [new SphereGeometry(0.075, 8, 6), '#4f8a78'],
    [new SphereGeometry(0.065, 10, 8).translate(0, 0.06, 0.02), '#5b6478'],
    [new CylinderGeometry(0.004, 0.013, 0.05, 6).rotateX(Math.PI / 2).translate(0, 0.05, 0.1), '#2e2f33'],
    [new SphereGeometry(0.013, 6, 4).translate(0, 0.06, 0.077), '#e8e4dc'],
  ]
  for (const s of [-1, 1]) {
    headParts.push([new SphereGeometry(0.012, 6, 4).translate(s * 0.04, 0.072, 0.055), '#f08c2a'])
    headParts.push([new SphereGeometry(0.006, 5, 3).translate(s * 0.049, 0.074, 0.06), '#111111'])
  }
  // Head-group origin sits at the old neck (head moved up by the old neck offset).
  const headGeo = parts(headParts).translate(0, -0.06, -0.02)
  const wingGeo = {}
  for (const s of [-1, 1]) {
    wingGeo[s] = parts([
      [new SphereGeometry(1, 10, 6).scale(0.14, 0.022, 0.1).translate(s * 0.13, 0, -0.03), '#7a8296'],
      [new SphereGeometry(1, 8, 4).scale(0.07, 0.018, 0.06).translate(s * 0.235, 0, -0.06), '#4a5060'],
      [new BoxGeometry(0.1, 0.006, 0.014).translate(s * 0.13, 0.021, -0.02), '#2c3038'],
      [new BoxGeometry(0.1, 0.006, 0.014).translate(s * 0.13, 0.021, -0.055), '#2c3038'],
    ])
  }
  const FOLD = 0.35
  const REST = 0.45
  const list = []
  const home = () => ({ x: -9 + rand() * 18, z: A.facadeZ + 3 + rand() * 6 })
  for (let i = 0; i < 6; i++) {
    const g = new Group()
    const b = new Group()
    const body = new Mesh(bodyGeo, PM)
    const head = new Group()
    head.position.set(0, 0.28, 0.13)
    const h = new Mesh(headGeo, PM)
    head.add(h)
    b.add(body, head)
    const wings = []
    for (const s of [-1, 1]) {
      const w = new Group()
      w.position.set(s * 0.07, 0.21, 0)
      w.add(new Mesh(wingGeo[s], PM))
      w.scale.x = FOLD
      w.rotation.z = -s * REST
      b.add(w)
      wings.push(w)
    }
    g.add(b)
    for (const m of [body, h]) m.castShadow = true
    const p = home()
    g.position.set(p.x, Y, p.z)
    g.rotation.y = rand() * 6.28
    scene.add(g)
    list.push({ g, head, wings, state: 'peck', t: rand() * 3, vx: 0, vy: 0, vz: 0, land: null, cooIn: 3 + rand() * 10 })
  }
  return {
    update(dt, t, actors, camera) {
      for (const p of list) {
        const pos = p.g.position
        p.t += dt
        if (p.state === 'peck' || p.state === 'walk') {
          // Scatter when someone comes close.
          for (const a of actors) {
            const dx = pos.x - a.x
            const dz = pos.z - a.z
            if (dx * dx + dz * dz < 9) {
              const d = Math.hypot(dx, dz) || 1
              p.state = 'fly'
              p.t = 0
              p.vx = (dx / d) * 4
              p.vz = (dz / d) * 4
              p.vy = 5
              p.g.rotation.y = Math.atan2(p.vx, p.vz)
              p.land = home()
              const cd = camera.position.distanceTo(pos)
              sfx('flap', { vol: Math.max(0.05, 0.5 - cd * 0.02) })
              break
            }
          }
        }
        if (p.state === 'peck') {
          const k = Math.sin(p.t * 5)
          p.head.position.y = 0.28 - Math.max(0, k) * 0.1
          p.head.position.z = 0.13 + Math.max(0, k) * 0.06
          p.wings[0].rotation.z = REST
          p.wings[1].rotation.z = -REST
          p.wings[0].scale.x = p.wings[1].scale.x = FOLD
          if (p.t > 2.5 + Math.random() * 3) {
            p.state = 'walk'
            p.t = 0
            p.g.rotation.y += (Math.random() - 0.5) * 2
          }
          p.cooIn -= dt
          if (p.cooIn < 0) {
            p.cooIn = 6 + Math.random() * 12
            const cd = camera.position.distanceTo(pos)
            if (cd < 14) sfx('coo', { vol: 0.12 * (1 - cd / 14) })
          }
        } else if (p.state === 'walk') {
          const step = Math.abs(Math.sin(p.t * 9))
          pos.x += Math.sin(p.g.rotation.y) * dt * 0.5
          pos.z += Math.cos(p.g.rotation.y) * dt * 0.5
          pos.y = Y + step * 0.02
          p.head.position.z = 0.13 + Math.sin(p.t * 9) * 0.03
          if (pos.z < A.facadeZ + 1.5 || pos.z > -1.5) p.g.rotation.y += Math.PI
          if (p.t > 1.2) {
            p.state = 'peck'
            p.t = 0
          }
        } else if (p.state === 'fly') {
          // Up and away, then glide back down to a new spot.
          const back = p.t > 2.2
          if (back) {
            const dx = p.land.x - pos.x
            const dz = p.land.z - pos.z
            const d = Math.hypot(dx, dz)
            p.vx += ((dx / (d || 1)) * 5 - p.vx) * dt * 2
            p.vz += ((dz / (d || 1)) * 5 - p.vz) * dt * 2
            p.vy += ((Y + 0.2 - pos.y) * 1.2 - p.vy) * dt * 2
            p.g.rotation.y = Math.atan2(p.vx, p.vz)
            if (d < 0.4 && pos.y < Y + 0.5) {
              p.state = 'peck'
              p.t = 0
              pos.y = Y
            }
          } else p.vy -= dt * 2
          pos.x += p.vx * dt
          pos.y = Math.max(Y, pos.y + p.vy * dt)
          pos.z += p.vz * dt
          const flap = Math.sin(p.t * (back ? 14 : 28)) * 1.1
          p.wings[0].rotation.z = -flap
          p.wings[1].rotation.z = flap
          p.wings[0].scale.x = p.wings[1].scale.x = 1
          if (p.t > 9) {
            p.state = 'peck'
            pos.set(p.land.x, Y, p.land.z)
          }
        }
      }
    },
  }
}

// Points of interest used by the cutscene / gameplay.
export const DOOR_POINT = new Vector3(0, Y, A.facadeZ)
