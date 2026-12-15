// The rocket's passenger deck ("capsule"): a round room built out of sight at O = (400, 500, 400) and used
// for the trip. Seen from above, angle th is measured from +Z toward +X: a point on the wall is
// O + (sin th * r, 0, cos th * r) (the same convention as CylinderGeometry and the player's yaw, whose
// forward is (sin yaw, cos yaw)).
//
//   floor          blue diamond-plate metal with two inlaid cyan neon rings (outer by the seats, inner
//                  around the SHOWCASE podium in the middle)
//   wall           white lower wall + navy kick strip, thick red stripe, a 7 m window band all round
//                  (24 chunky lavender mullions, near-invisible glass so the space sky outside reads),
//                  a header with a cyan cove line, then a white dome
//   seats          10 numbered launch seats in an arc on the +Z side (th = +90 deg .. -90 deg), facing the centre
//   consoles       4 desks on the -Z side flanking the hatch, screens in one 512 px canvas atlas
//   hatch          th = 180 deg (the -Z wall): yellow frame, lavender sliding door, BOARDING HATCH sign
//   holograms      3 translucent planets bobbing over cyan pedestals
//   ceiling        a cyan ring with 4 hanging lamps around a 4-sided hologram scoreboard (+ a face looking down)
//
// Budget: everything static is baked to one mesh per material (vertex-coloured `paint` for all solid
// parts); moving parts are the door, two blinking button sets and the planets. ~21 draw calls.
// Lights (one hemisphere fill + one point light) live in the scene, not the group, and are switched by
// intensity so toggling them or the group never changes the light count (no shader recompiles).
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from 'three'
import { bake } from '../bake.js'
import { fontReady, neon, retint, solidBox } from '../propkit.js'
import { lathe, pole, rbox, roundRectShape } from '../detail.js'
import { RAPIER, addFixed } from '../physics.js'
import { mulberry32, toTexture } from '../textures.js'

const O = { x: 400, y: 500, z: 400 }
const R = 11 // inner face of the wall
const WALL_TOP = 1.0 // white lower wall
const SILL = 1.32 // top of the red stripe = bottom of the windows
const WIN_TOP = 8.32 // top of the window band
const DOME_Y = 8.9 // header top = dome spring line
const DOME_SY = 0.42 // dome squash (height = 0.42 * radius)
const SEAT_R = 9.6 // seat point radius
const SEAT_Y = 0.55 // cushion top above the floor
const HATCH_TH = Math.PI
const HATCH_GAP = (6.2 * Math.PI) / 180 // half-angle cut out of the wall rings at the hatch
const MULL = 24
const DOOR_SLIDE = 2.35
const FONT = 'Fredoka, "Arial Black", sans-serif'
const deg = (d) => (d * Math.PI) / 180
const sinT = (th, r) => Math.sin(th) * r
const cosT = (th, r) => Math.cos(th) * r
const faceCentre = (th) => Math.atan2(-Math.sin(th), -Math.cos(th)) // yaw looking from angle th at the centre

// --- Small helpers -----------------------------------------------------------------------------------
const _c = new Color()
function tint(g, hex) {
  if (g.attributes.color) g = g.clone()
  _c.set(hex)
  const n = g.attributes.position.count
  const a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    a[i * 3] = _c.r
    a[i * 3 + 1] = _c.g
    a[i * 3 + 2] = _c.b
  }
  g.setAttribute('color', new BufferAttribute(a, 3))
  return g
}
function add(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.rotation.set(rx, ry, rz)
  parent.add(m)
  return m
}
// A sub-frame at angle th / radius r whose local +Z faces the centre.
function frameAt(parent, th, r, y = 0) {
  const f = new Group()
  f.position.set(sinT(th, r), y, cosT(th, r))
  f.rotation.y = faceCentre(th)
  parent.add(f)
  return f
}
// Turn a surface inside out (seen from inside the room).
function inward(g) {
  if (g.index) {
    const idx = g.index.array
    for (let i = 0; i < idx.length; i += 3) {
      const t = idx[i + 1]
      idx[i + 1] = idx[i + 2]
      idx[i + 2] = t
    }
  }
  const n = g.attributes.normal.array
  for (let i = 0; i < n.length; i++) n[i] = -n[i]
  return g
}
// Open wall ring from y0 to y1, cut at the hatch (or full when gap = 0), facing the room.
function wallRing(r, y0, y1, gap = HATCH_GAP, seg = 72) {
  const g = new CylinderGeometry(r, r, y1 - y0, seg, 1, true, HATCH_TH + gap, Math.PI * 2 - gap * 2)
  inward(g)
  return g.translate(0, (y0 + y1) / 2, 0)
}
function flatRing(r0, r1, y, seg = 96, down = false) {
  const g = new RingGeometry(r0, r1, seg)
  g.rotateX(down ? Math.PI / 2 : -Math.PI / 2)
  return g.translate(0, y, 0)
}
function cv(w, h = w) {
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
// Map a plane's 0..1 UVs into a pixel rectangle of a canvas (w x h px).
function rectUV(g, [x0, y0, x1, y1], w, h) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    uv.setXY(i, (x0 + u * (x1 - x0)) / w, 1 - (y0 + (1 - v) * (y1 - y0)) / h)
  }
  return g
}
function fitFont(ctx, text, weight, px, maxW, family = FONT) {
  let s = px
  ctx.font = `${weight} ${s}px ${family}`
  while (s > 10 && ctx.measureText(text).width > maxW) {
    s -= 2
    ctx.font = `${weight} ${s}px ${family}`
  }
  return s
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

// --- Canvas painters ---------------------------------------------------------------------------------
// Blue diamond-plate tread (tiles; one 256 px tile = a floor panel with seams).
function paintTread() {
  const S = 256
  const c = cv(S)
  const x = c.getContext('2d')
  x.fillStyle = '#3f63e0'
  x.fillRect(0, 0, S, S)
  const rnd = mulberry32(11)
  for (let i = 0; i < 900; i++) {
    x.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,50,0.05)'
    x.fillRect((rnd() * S) | 0, (rnd() * S) | 0, 3, 3)
  }
  const lens = (ox, oy, hw, hh, col) => {
    x.fillStyle = col
    x.beginPath()
    x.moveTo(ox - hw, oy)
    x.lineTo(ox, oy - hh)
    x.lineTo(ox + hw, oy)
    x.lineTo(ox, oy + hh)
    x.closePath()
    x.fill()
  }
  const cell = 32
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      x.save()
      x.translate(gx * cell + cell / 2, gy * cell + cell / 2)
      x.rotate((gx + gy) % 2 ? Math.PI / 4 : -Math.PI / 4)
      lens(0.8, 1.6, 12, 3.4, '#2a46b4')
      lens(0, 0, 12, 3.4, '#7f9dff')
      lens(-1.5, -0.6, 7, 1.3, '#bccdff')
      x.restore()
    }
  }
  x.fillStyle = '#2b47bd'
  x.fillRect(0, 0, S, 3)
  x.fillRect(0, 0, 3, S)
  x.fillStyle = '#6d8cf6'
  x.fillRect(0, 3, S, 1)
  x.fillRect(3, 0, 1, S)
  return c
}

// SHOWCASE podium top: curved title on both sides (upright from the seats and from the hatch).
function paintShowcase() {
  const S = 512
  const c = cv(S)
  const draw = () => {
    const x = c.getContext('2d')
    x.setTransform(1, 0, 0, 1, 0, 0)
    const g = x.createRadialGradient(256, 256, 20, 256, 256, 256)
    g.addColorStop(0, '#5582ff')
    g.addColorStop(1, '#2546c8')
    x.fillStyle = g
    x.fillRect(0, 0, S, S)
    x.strokeStyle = 'rgba(255,255,255,0.22)'
    x.lineWidth = 4
    for (const r of [248, 128]) {
      x.beginPath()
      x.arc(256, 256, r, 0, Math.PI * 2)
      x.stroke()
    }
    x.strokeStyle = 'rgba(80,240,255,0.55)'
    x.setLineDash([18, 14])
    x.lineWidth = 6
    x.beginPath()
    x.arc(256, 256, 110, 0, Math.PI * 2)
    x.stroke()
    x.setLineDash([])
    // star in the middle
    x.fillStyle = '#ffffff'
    x.strokeStyle = '#22e8ff'
    x.lineWidth = 6
    x.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5
      const r = i % 2 ? 26 : 62
      x.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r)
    }
    x.closePath()
    x.stroke()
    x.fill()
    // curved text, bottom arc (a smile: letter tops toward the centre), twice (rotated 180 deg)
    const word = 'SHOWCASE'
    const RT = 180
    x.font = `700 66px ${FONT}`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.lineJoin = 'round'
    const gapPx = 6
    const widths = [...word].map((ch) => x.measureText(ch).width)
    const total = widths.reduce((a, w) => a + w + gapPx, -gapPx) / RT
    for (const turn of [0, Math.PI]) {
      x.save()
      x.translate(256, 256)
      x.rotate(turn)
      let phi = Math.PI / 2 + total / 2
      for (let i = 0; i < word.length; i++) {
        const a = phi - widths[i] / 2 / RT
        x.save()
        x.translate(Math.cos(a) * RT, Math.sin(a) * RT)
        x.rotate(a - Math.PI / 2)
        x.lineWidth = 12
        x.strokeStyle = '#0b1a5a'
        x.strokeText(word[i], 0, 0)
        x.fillStyle = '#ffffff'
        x.fillText(word[i], 0, 0)
        x.restore()
        phi -= (widths[i] + gapPx) / RT
      }
      x.restore()
    }
  }
  draw()
  return { canvas: c, draw }
}

// Labels atlas (512 x 512): BOARDING HATCH sign on top (512 x 128), seat numbers 1..10 below (5 x 2 cells).
const NUM_W = 512 / 5
const NUM_H = 128
const numCell = (n) => {
  const i = n - 1
  const x0 = (i % 5) * NUM_W
  const y0 = 128 + Math.floor(i / 5) * NUM_H
  return [x0, y0, x0 + NUM_W, y0 + NUM_H]
}
function paintLabels() {
  const c = cv(512)
  const draw = () => {
    const x = c.getContext('2d')
    x.clearRect(0, 0, 512, 512)
    x.fillStyle = '#16245e'
    x.fillRect(0, 0, 512, 128)
    x.strokeStyle = '#ffd21f'
    x.lineWidth = 6
    roundRect(x, 8, 8, 496, 112, 18)
    x.stroke()
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.lineJoin = 'round'
    fitFont(x, 'BOARDING HATCH', 700, 70, 450)
    x.lineWidth = 10
    x.strokeStyle = '#070f30'
    x.strokeText('BOARDING HATCH', 256, 68)
    x.fillStyle = '#ffd21f'
    x.fillText('BOARDING HATCH', 256, 68)
    for (let n = 1; n <= 10; n++) {
      const [x0, y0, x1, y1] = numCell(n)
      const cx = (x0 + x1) / 2
      const cy = (y0 + y1) / 2 + 4
      fitFont(x, String(n), 700, 96, NUM_W - 22)
      x.lineWidth = 16
      x.strokeStyle = '#22e8ff'
      x.strokeText(String(n), cx, cy)
      x.lineWidth = 7
      x.strokeStyle = '#0b1a5a'
      x.strokeText(String(n), cx, cy)
      x.fillStyle = '#ffffff'
      x.fillText(String(n), cx, cy)
    }
  }
  draw()
  return { canvas: c, draw }
}

// Console screens atlas: 4 rows of 512 x 128.
const SCR_H = 128
function paintScreen(ctx, i, text) {
  const y0 = i * SCR_H
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, y0, 512, SCR_H)
  ctx.clip()
  ctx.fillStyle = '#0a1640'
  ctx.fillRect(0, y0, 512, SCR_H)
  ctx.strokeStyle = 'rgba(60,140,255,0.16)'
  ctx.lineWidth = 1
  for (let gx = 16; gx < 512; gx += 16) {
    ctx.beginPath()
    ctx.moveTo(gx, y0)
    ctx.lineTo(gx, y0 + SCR_H)
    ctx.stroke()
  }
  for (let gy = 8; gy < SCR_H; gy += 16) {
    ctx.beginPath()
    ctx.moveTo(0, y0 + gy)
    ctx.lineTo(512, y0 + gy)
    ctx.stroke()
  }
  ctx.strokeStyle = '#2fe6ff'
  ctx.lineWidth = 4
  roundRect(ctx, 6, y0 + 6, 500, SCR_H - 12, 12)
  ctx.stroke()
  // little bar graph on the right
  const rnd = mulberry32(31 + i * 7)
  ctx.fillStyle = 'rgba(80,240,255,0.55)'
  for (let b = 0; b < 6; b++) {
    const h = 14 + rnd() * 40
    ctx.fillRect(420 + b * 13, y0 + 104 - h, 8, h)
  }
  const pct = /(\d+)\s*%/.exec(text)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const fam = '"Courier New", Courier, monospace'
  fitFont(ctx, text, 'bold', 54, 390, fam)
  ctx.shadowColor = '#22e8ff'
  ctx.shadowBlur = 12
  ctx.fillStyle = '#7ff8ff'
  ctx.fillText(text, 22, y0 + (pct ? 50 : 62))
  ctx.shadowBlur = 0
  if (pct) {
    const k = Math.max(0, Math.min(100, +pct[1])) / 100
    ctx.strokeStyle = '#2fe6ff'
    ctx.lineWidth = 3
    ctx.strokeRect(22, y0 + 84, 380, 22)
    ctx.fillStyle = k < 0.25 ? '#ff4a5a' : k < 0.5 ? '#ffd21f' : '#3dff8a'
    ctx.fillRect(26, y0 + 88, 372 * k, 14)
  } else {
    ctx.fillStyle = '#3dff8a'
    ctx.beginPath()
    ctx.arc(30, y0 + 104, 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.font = `bold 16px ${fam}`
    ctx.fillStyle = 'rgba(127,248,255,0.8)'
    ctx.fillText('ONLINE', 44, y0 + 105)
  }
  ctx.restore()
}

// Hologram scoreboard: line 1 small, then big two lines.
function paintHolo(ctx, line1, big, time) {
  ctx.clearRect(0, 0, 512, 256)
  ctx.fillStyle = 'rgba(8,22,64,0.78)'
  roundRect(ctx, 4, 4, 504, 248, 22)
  ctx.fill()
  ctx.strokeStyle = '#22e8ff'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  fitFont(ctx, line1, 700, 30, 470)
  ctx.fillStyle = '#bff7ff'
  ctx.fillText(line1, 256, 36)
  fitFont(ctx, big, 700, 62, 470)
  ctx.lineWidth = 12
  ctx.strokeStyle = '#041a33'
  ctx.strokeText(big, 256, 102)
  ctx.fillStyle = '#3ef0ff'
  ctx.fillText(big, 256, 102)
  fitFont(ctx, time, 700, 100, 470)
  ctx.lineWidth = 14
  ctx.strokeText(time, 256, 186)
  ctx.fillStyle = '#7ffaff'
  ctx.fillText(time, 256, 186)
}

// Planet bands (greyscale, tinted by each material).
function paintBands() {
  const c = cv(128, 64)
  const x = c.getContext('2d')
  const rnd = mulberry32(77)
  for (let y = 0; y < 64; y += 4) {
    const l = (150 + rnd() * 105) | 0
    x.fillStyle = `rgb(${l},${l},${l})`
    x.fillRect(0, y, 128, 4)
  }
  for (let i = 0; i < 14; i++) {
    x.fillStyle = 'rgba(255,255,255,0.5)'
    x.beginPath()
    x.ellipse(rnd() * 128, 8 + rnd() * 48, 4 + rnd() * 8, 2 + rnd() * 3, 0, 0, Math.PI * 2)
    x.fill()
  }
  return c
}

// --- Build ---------------------------------------------------------------------------------------------
export function buildCapsule(scene) {
  const group = new Group()
  group.name = 'capsule'
  group.position.set(O.x, O.y, O.z)
  scene.add(group)
  const S = new Group() // static parts, baked at the end

  // Materials
  const floorTex = toTexture(paintTread(), { repeat: 10, srgb: true, anisotropy: 8 })
  const show = paintShowcase()
  const showTex = canvasTex(show.canvas)
  const labels = paintLabels()
  const labelTex = canvasTex(labels.canvas)
  const scrCanvas = cv(512)
  const scrCtx = scrCanvas.getContext('2d')
  const scrTex = canvasTex(scrCanvas)
  const holoCanvas = cv(512, 256)
  const holoCtx = holoCanvas.getContext('2d')
  const holoTex = canvasTex(holoCanvas)
  const bandsTex = canvasTex(paintBands())
  const M = {
    paint: new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: '#ffffff', emissiveIntensity: 0.22 }),
    floor: new MeshStandardMaterial({ map: floorTex, emissive: '#ffffff', emissiveMap: floorTex, emissiveIntensity: 0.25, roughness: 0.42, metalness: 0.15 }),
    showcase: new MeshStandardMaterial({ map: showTex, emissive: '#ffffff', emissiveMap: showTex, emissiveIntensity: 0.35, roughness: 0.4 }),
    cyan: neon('#22e8ff'),
    halo: new MeshBasicMaterial({ color: '#22e8ff', transparent: true, opacity: 0.14, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }),
    glass: new MeshBasicMaterial({ color: '#cdeeff', transparent: true, opacity: 0.06, depthWrite: false, fog: false }),
    labels: new MeshBasicMaterial({ map: labelTex, alphaTest: 0.4 }),
    screens: new MeshBasicMaterial({ map: scrTex }),
    holo: new MeshBasicMaterial({ map: holoTex, transparent: true, depthWrite: false, fog: false }),
    hatchLamp: neon('#ffb020', 2.4),
    btnA: neon('#ffffff', 1.6, { vertexColors: true }),
    btnB: neon('#ffffff', 1.6, { vertexColors: true }),
  }
  // Self-illumination: the paint's emissive is multiplied by its vertex colour, so the room stays readable
  // (and keeps its colours) when the sky outside goes black.
  M.paint.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;')
  }
  const P = (parent, geo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => add(parent, tint(geo, hex), M.paint, x, y, z, rx, ry, rz)
  const fixed = (desc, lx, ly, lz, yaw = 0) => addFixed(desc, { x: O.x + lx, y: O.y + ly, z: O.z + lz }, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
  // Collider in a frame's local space (frame at angle th / radius r, local +Z toward the centre).
  const frameBox = (th, r, hx, hy, hz, lx, ly, lz) => {
    const yaw = faceCentre(th)
    const c = Math.cos(yaw)
    const s = Math.sin(yaw)
    const x = sinT(th, r) + lx * c + lz * s
    const z = cosT(th, r) - lx * s + lz * c
    solidBox(hx, hy, hz, O.x + x, O.y + ly, O.z + z, yaw)
  }

  // --- Floor --------------------------------------------------------------------------------------
  add(S, new CircleGeometry(R + 0.3, 72).rotateX(-Math.PI / 2), M.floor)
  add(S, flatRing(7.35, 7.6, 0.012), M.cyan)
  add(S, flatRing(4.0, 4.22, 0.012, 72), M.cyan)
  add(S, flatRing(7.05, 7.9, 0.008), M.halo)
  add(S, flatRing(3.75, 4.47, 0.008, 72), M.halo)
  fixed(RAPIER.ColliderDesc.cylinder(0.25, R + 0.6), 0, -0.25, 0)

  // --- SHOWCASE podium ----------------------------------------------------------------------------
  P(S, lathe([[0, 0], [3.28, 0], [3.28, 0.06], [3.22, 0.3], [3.12, 0.35], [0, 0.35]], 64), '#2f55d6')
  add(S, new CircleGeometry(3.12, 64).rotateX(-Math.PI / 2).translate(0, 0.352, 0), M.showcase)
  add(S, new TorusGeometry(3.17, 0.055, 6, 72).rotateX(Math.PI / 2).translate(0, 0.34, 0), M.cyan)
  add(S, new TorusGeometry(3.29, 0.035, 6, 72).rotateX(Math.PI / 2).translate(0, 0.05, 0), M.cyan)
  fixed(RAPIER.ColliderDesc.cylinder(0.175, 3.28), 0, 0.175, 0)

  // --- Wall: lower wall, red stripe, windows, header, dome ---------------------------------------
  P(S, wallRing(R - 0.03, 0, 0.14), '#24317a') // kick strip
  P(S, wallRing(R, 0.14, WALL_TOP), '#f5f6fb')
  P(S, wallRing(R - 0.14, WALL_TOP, SILL), '#e3262e') // red stripe band
  P(S, (() => {
    const g = new RingGeometry(R - 0.14, R + 0.1, 72, 1, HATCH_TH + HATCH_GAP - Math.PI / 2, Math.PI * 2 - HATCH_GAP * 2)
    return g.rotateX(-Math.PI / 2).translate(0, SILL, 0)
  })(), '#c51d24')
  P(S, (() => {
    const g = new RingGeometry(R - 0.14, R + 0.1, 72, 1, HATCH_GAP - Math.PI / 2, Math.PI * 2 - HATCH_GAP * 2)
    return g.rotateX(Math.PI / 2).translate(0, WALL_TOP, 0)
  })(), '#b81a20')
  // window glass (barely there; the space sky outside must read)
  add(S, wallRing(R + 0.05, SILL, WIN_TOP, HATCH_GAP, 48), M.glass)
  // mullions, offset half a bay so the hatch sits between two of them
  for (let k = 0; k < MULL; k++) {
    const th = ((k + 0.5) * Math.PI * 2) / MULL
    const f = frameAt(S, th, R - 0.05, (SILL + WIN_TOP) / 2)
    P(f, rbox(0.44, WIN_TOP - SILL, 0.5, 0.08, 1), k % 2 ? '#e9e6ff' : '#f4f3ff')
    P(f, rbox(0.2, WIN_TOP - SILL - 0.4, 0.06, 0.02, 1), '#cfc8f6', 0, 0, 0.25)
  }
  // header + cyan cove line + dome
  P(S, wallRing(R - 0.1, WIN_TOP, DOME_Y, 0), '#f6f7fb')
  P(S, flatRing(R - 0.1, R + 0.1, WIN_TOP, 72, true), '#e4e1fb')
  add(S, wallRing(R - 0.13, WIN_TOP + 0.06, WIN_TOP + 0.13, 0), M.cyan)
  {
    const g = new SphereGeometry(R + 0.1, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    g.scale(1, DOME_SY, 1)
    inward(g)
    P(S, g.translate(0, DOME_Y, 0), '#f6f7fc')
    for (const phi of [deg(52), deg(74)]) {
      const r = (R + 0.1) * Math.sin(phi) - 0.06
      const y = DOME_Y + DOME_SY * (R + 0.1) * Math.cos(phi) - 0.04
      P(S, new TorusGeometry(r, 0.09, 6, 72).rotateX(Math.PI / 2).translate(0, y, 0), '#cdc6f5')
    }
  }
  const domeAt = (r) => DOME_Y + DOME_SY * Math.sqrt(Math.max(0, (R + 0.1) ** 2 - r * r))
  // wall colliders (24 tangent boxes)
  for (let k = 0; k < 24; k++) {
    const th = (k * Math.PI * 2) / 24
    const rr = R + 0.3
    solidBox(rr * Math.sin(Math.PI / 24) + 0.15, 5, 0.3, O.x + sinT(th, rr), O.y + 5, O.z + cosT(th, rr), th)
  }

  // --- Launch seats ---------------------------------------------------------------------------------
  const seats = []
  for (let i = 0; i < 10; i++) {
    const id = i + 1
    const th = deg(90 - i * 20)
    const yaw = faceCentre(th)
    const f = frameAt(S, th, SEAT_R)
    P(f, rbox(0.9, 0.35, 1.0, 0.05, 1), '#e9ecf5', 0, 0.175, -0.2) // base
    P(f, rbox(0.8, 0.2, 0.7, 0.07, 2), '#e8333a', 0, 0.45, -0.02) // cushion
    P(f, rbox(1.06, 2.0, 0.36, 0.1, 2), '#2f5fe8', 0, 1.35, -0.5) // tall backrest block
    P(f, rbox(0.76, 1.15, 0.12, 0.05, 1), '#e8333a', 0, 1.22, -0.28) // back pad
    for (const s of [-1, 1]) {
      P(f, new BoxGeometry(0.09, 1.05, 0.03), '#ffd21f', s * 0.17, 1.22, -0.215) // yellow stripes
      P(f, rbox(0.14, 0.12, 0.62, 0.04, 1), '#f4f6fb', s * 0.47, 0.8, -0.02) // armrests
      P(f, rbox(0.12, 0.4, 0.14, 0.03, 1), '#f4f6fb', s * 0.47, 0.55, 0.15) // armrest posts
    }
    add(f, rectUV(new PlaneGeometry(0.38, 0.47), numCell(id), 512, 512), M.labels, 0, 2.07, -0.315)
    frameBox(th, SEAT_R, 0.55, 1.17, 0.39, 0, 1.17, -0.29)
    const sx = O.x + sinT(th, SEAT_R)
    const sz = O.z + cosT(th, SEAT_R)
    seats.push({
      id,
      seat: { x: sx, y: O.y + SEAT_Y, z: sz, yaw },
      stand: { x: O.x + sinT(th, SEAT_R - 0.9), y: O.y, z: O.z + cosT(th, SEAT_R - 0.9) },
    })
  }

  // --- Consoles -------------------------------------------------------------------------------------
  const BA = new Group() // blink set A
  const BB = new Group() // blink set B
  const BTN = ['#ff3b3b', '#ffd21f', '#22e8ff', '#3dff6a']
  const consoleTh = [deg(130), deg(155), deg(205), deg(230)]
  const CONSOLE_R = 9.4
  const consoles = []
  const scrText = ['', '', '', '']
  const setConsole = (i, text) => {
    text = String(text)
    if (i < 0 || i > 3 || scrText[i] === text) return
    scrText[i] = text
    paintScreen(scrCtx, i, text)
    scrTex.needsUpdate = true
  }
  consoleTh.forEach((th, i) => {
    const f = frameAt(S, th, CONSOLE_R)
    P(f, rbox(2.0, 0.85, 0.75, 0.08, 2), '#f3f5fb', 0, 0.425, 0)
    P(f, new BoxGeometry(1.9, 0.1, 0.66), '#24317a', 0, 0.05, 0.03)
    add(f, new BoxGeometry(1.9, 0.035, 0.035), M.cyan, 0, 0.83, 0.38)
    P(f, rbox(0.24, 0.5, 0.12, 0.03, 1), '#e9ecf5', 0, 1.0, -0.26) // stand
    const hous = new Group()
    hous.position.set(0, 1.32, -0.24)
    hous.rotation.x = deg(-20)
    f.add(hous)
    P(hous, rbox(1.96, 0.62, 0.12, 0.04, 1), '#1b2556')
    add(hous, rectUV(new PlaneGeometry(1.76, 0.44), [0, i * SCR_H, 512, (i + 1) * SCR_H], 512, 512), M.screens, 0, 0, 0.062)
    for (const sets of [BA, BB]) {
      const g = new Group()
      g.position.copy(f.position)
      g.rotation.copy(f.rotation)
      sets.add(g)
      sets.userData.frames = sets.userData.frames || []
      sets.userData.frames.push(g)
    }
    const ga = BA.userData.frames[i]
    const gb = BB.userData.frames[i]
    for (let row = 0; row < 2; row++) {
      for (let b = 0; b < 7; b++) {
        const hex = BTN[(b + row * 2 + i) % 4]
        add((b + row) % 2 ? gb : ga, tint(rbox(0.13, 0.05, 0.1, 0.02, 1), hex), (b + row) % 2 ? M.btnB : M.btnA, -0.75 + b * 0.25, 0.87, 0.05 + row * 0.17)
      }
    }
    frameBox(th, CONSOLE_R, 1.02, 0.8, 0.45, 0, 0.8, -0.05)
    consoles.push({ id: i, x: O.x + sinT(th, CONSOLE_R), y: O.y, z: O.z + cosT(th, CONSOLE_R), yaw: faceCentre(th), setText: (t) => setConsole(i, t) })
  })
  ;['FUEL 100%', 'NAVIGATION', 'COMMS LINK', 'O2 NOMINAL'].forEach((t, i) => setConsole(i, t))
  const buttonsA = bake(BA)
  const buttonsB = bake(BB)
  group.add(buttonsA, buttonsB)

  // --- Boarding hatch (th = 180 deg; local +X = world +X, local +Z = toward the centre) ----------
  {
    const f = frameAt(S, HATCH_TH, R)
    const frame = roundRectShape(2.6, 3.9, 0.75)
    frame.holes.push(roundRectShape(2.0, 3.3, 0.55))
    const fg = new ExtrudeGeometry(frame, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 8 })
    P(f, fg.translate(0, 1.65, -0.3), '#ffd21f')
    // airlock tunnel behind the door (seen when it slides open)
    P(f, new BoxGeometry(2.4, 3.6, 0.2), '#1a2350', 0, 1.7, -1.2)
    for (const s of [-1, 1]) P(f, new BoxGeometry(0.12, 3.5, 0.9), '#222d63', s * 1.08, 1.7, -0.75)
    P(f, new BoxGeometry(2.3, 0.12, 0.9), '#222d63', 0, 3.38, -0.75)
    for (let k = 0; k < 4; k++) P(f, new BoxGeometry(2.2, 0.08, 0.02), k % 2 ? '#ffd21f' : '#14193a', 0, 0.4 + k * 0.1, -1.09)
    // sign + warning lamps
    P(f, rbox(3.1, 0.8, 0.12, 0.05, 1), '#16245e', 0, 4.3, 0.3)
    add(f, rectUV(new PlaneGeometry(3.0, 0.75), [0, 0, 512, 128], 512, 512), M.labels, 0, 4.3, 0.365)
    for (const s of [-1, 1]) {
      P(f, new CylinderGeometry(0.13, 0.15, 0.08, 12), '#2a2f45', s * 0.75, 3.66, 0.16)
      add(f, new SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.hatchLamp, s * 0.75, 3.7, 0.16)
    }
    // pocket the door slides into (one window bay filled in, th 157.5..172.5 deg)
    const pk = new CylinderGeometry(R + 0.02, R + 0.02, 4.3 - SILL, 8, 1, true, deg(157.5), deg(15))
    inward(pk)
    P(S, pk.translate(0, (SILL + 4.3) / 2, 0), '#f1f0fb')
  }
  // sliding door (own mesh, moves along local +X)
  const D = new Group()
  {
    const dg = new ExtrudeGeometry(roundRectShape(2.06, 3.36, 0.58), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1, curveSegments: 8 })
    P(D, dg.translate(0, 1.7, -0.06), '#d9d4ff')
    P(D, rbox(1.7, 0.14, 0.04, 0.02, 1), '#bdb5f2', 0, 1.0, 0.06)
    P(D, new TorusGeometry(0.32, 0.07, 6, 24), '#f4f4ff', 0, 2.45, 0.07)
    P(D, new CircleGeometry(0.32, 24), '#1d2f7a', 0, 2.45, 0.05)
    P(D, new CircleGeometry(0.14, 16), '#4b6ad8', -0.08, 2.53, 0.052)
    P(D, new CylinderGeometry(0.22, 0.22, 0.06, 20).rotateX(Math.PI / 2), '#9a98b0', 0.6, 1.45, 0.07)
    P(D, new SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), '#ff2a2a', 0.6, 1.45, 0.09)
  }
  const doorMesh = bake(D)
  const hatchDoor = new Group()
  hatchDoor.name = 'hatchDoor'
  hatchDoor.position.set(sinT(HATCH_TH, R), 0, cosT(HATCH_TH, R))
  hatchDoor.rotation.y = faceCentre(HATCH_TH)
  doorMesh.position.z = -0.44
  hatchDoor.add(doorMesh)
  group.add(hatchDoor)
  const setHatch = (k) => {
    k = Math.max(0, Math.min(1, k))
    doorMesh.position.x = k * DOOR_SLIDE
  }
  const hatch = { x: O.x + sinT(HATCH_TH, R - 1.6), y: O.y, z: O.z + cosT(HATCH_TH, R - 1.6), yaw: faceCentre(HATCH_TH) }

  // --- Hologram planets on pedestals --------------------------------------------------------------
  const planets = []
  const PL = [
    { th: deg(50), r: 6.0, color: '#ff6fc8', ring: '#ffffff', size: 0.62, tilt: 0.45 },
    { th: deg(-50), r: 6.0, color: '#ffd84a', ring: '#ffab3d', size: 0.72, tilt: -0.35 },
    { th: deg(142.5), r: 6.0, color: '#4fd8ff', ring: null, size: 0.5, tilt: 0.2 },
  ]
  PL.forEach((p, i) => {
    const px = sinT(p.th, p.r)
    const pz = cosT(p.th, p.r)
    P(S, lathe([[0, 0], [0.7, 0], [0.7, 0.12], [0.5, 0.2], [0.4, 0.88], [0.58, 0.94], [0.58, 1.04], [0, 1.04]], 24), '#2ec5ea', px, 0, pz)
    add(S, new CircleGeometry(0.48, 24).rotateX(-Math.PI / 2), M.cyan, px, 1.045, pz)
    add(S, new TorusGeometry(0.58, 0.03, 6, 32).rotateX(Math.PI / 2), M.cyan, px, 1.0, pz)
    add(S, new CylinderGeometry(p.size * 1.1, 0.46, 1.1, 20, 1, true), M.halo, px, 1.6, pz)
    fixed(RAPIER.ColliderDesc.cylinder(0.52, 0.7), px, 0.52, pz)
    const pivot = new Group()
    pivot.position.set(px, 1.75 + p.size, pz)
    pivot.rotation.z = p.tilt
    const spin = new Group()
    pivot.add(spin)
    const body = new MeshBasicMaterial({ color: p.color, map: bandsTex, transparent: true, opacity: 0.8, depthWrite: false, fog: false })
    const shell = new MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false, side: BackSide, fog: false })
    add(spin, new SphereGeometry(p.size, 24, 16), body)
    add(spin, new SphereGeometry(p.size * 1.14, 20, 12), shell)
    if (p.ring) {
      const rm = new MeshBasicMaterial({ color: p.ring, transparent: true, opacity: 0.65, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false })
      const rg = new RingGeometry(p.size * 1.4, p.size * 1.95, 48).rotateX(-Math.PI / 2)
      add(spin, rg, rm).renderOrder = 1
    }
    group.add(pivot)
    planets.push({ pivot, spin, y: pivot.position.y, phase: i * 2.1, speed: 0.5 + i * 0.15, body, shell })
  })

  // --- Ceiling: cyan ring, hanging lamps, hologram scoreboard ---------------------------------------
  const RING_R = 3.8
  const RING_Y = 8.05
  add(S, new TorusGeometry(RING_R, 0.13, 8, 72).rotateX(Math.PI / 2).translate(0, RING_Y, 0), M.cyan)
  add(S, new TorusGeometry(RING_R, 0.32, 6, 72).rotateX(Math.PI / 2).translate(0, RING_Y, 0), M.halo)
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2
    P(S, pole(0.03, RING_Y, domeAt(RING_R) + 0.1, 6), '#c9cde0', sinT(a, RING_R), 0, cosT(a, RING_R))
    const b = a + Math.PI / 4
    const lx = sinT(b, RING_R)
    const lz = cosT(b, RING_R)
    P(S, pole(0.02, 7.3, RING_Y, 6), '#c9cde0', lx, 0, lz)
    P(S, new CylinderGeometry(0.12, 0.32, 0.34, 14), '#2f6bff', lx, 7.17, lz)
    add(S, new SphereGeometry(0.15, 12, 8), M.cyan, lx, 6.98, lz)
  }
  const JY = 7.0 // scoreboard centre
  P(S, rbox(3.2, 1.6, 3.2, 0.12, 2), '#141d4a', 0, JY, 0)
  P(S, pole(0.08, JY + 0.8, domeAt(0) + 0.1, 10), '#dfe2ee')
  P(S, new CylinderGeometry(1.2, 1.4, 0.3, 32), '#cdc6f5', 0, domeAt(0) - 0.12, 0)
  add(S, new TorusGeometry(1.32, 0.05, 6, 48).rotateX(Math.PI / 2), M.cyan, 0, domeAt(0) - 0.28, 0)
  for (let k = 0; k < 4; k++) {
    const g = new Group()
    g.rotation.y = (k * Math.PI) / 2
    g.position.y = JY
    S.add(g)
    add(g, new PlaneGeometry(4.0, 2.0), M.holo, 0, 0, 2.05, deg(20))
  }
  add(S, new PlaneGeometry(3.1, 1.55), M.holo, 0, JY - 0.81, 0, Math.PI / 2)
  let holoKey = ''
  let holoArgs = ['NEXT PLANET EXPRESS · ROCKET 1', 'BLAST OFF IN', '0:30']
  const setHolo = (line1 = holoArgs[0], big = holoArgs[1], time = holoArgs[2]) => {
    const key = `${line1}\u0001${big}\u0001${time}`
    if (key === holoKey) return
    holoKey = key
    holoArgs = [line1, big, time]
    paintHolo(holoCtx, String(line1), String(big), String(time))
    holoTex.needsUpdate = true
  }
  setHolo(...holoArgs)

  // repaint the Fredoka canvases once the font is in
  fontReady.then(() => {
    show.draw()
    showTex.needsUpdate = true
    labels.draw()
    labelTex.needsUpdate = true
    holoKey = ''
    setHolo(...holoArgs)
  })

  // --- Bake the static room -------------------------------------------------------------------------
  const baked = bake(S, false)
  baked.name = 'capsuleStatic'
  group.add(baked)

  // --- Lights (in the scene, switched by intensity) ------------------------------------------------
  const hemi = new HemisphereLight('#eef8ff', '#8aa4ff', 0)
  const point = new PointLight('#e6f7ff', 0, 30, 0)
  point.position.set(O.x, O.y + 9.5, O.z)
  scene.add(hemi, point)
  const LIGHT_ON = { hemi: 0.9, point: 1.1 }
  let lightsOn = false
  const setLights = (on) => {
    lightsOn = !!on
    hemi.intensity = lightsOn ? LIGHT_ON.hemi : 0
    point.intensity = lightsOn ? LIGHT_ON.point : 0
  }

  // --- Warp tint + animation ----------------------------------------------------------------------
  let warp = 0
  const setWarp = (k) => {
    warp = Math.max(0, Math.min(1, k))
  }
  const CYAN = new Color('#22e8ff')
  const PURPLE = new Color('#b46bff')
  const WHITE = new Color('#ffffff')
  const DIM = new Color('#3a3a46')
  const LAMP = new Color('#ffb020')
  const LIGHT_COL = new Color('#e6f7ff')
  const _col = new Color()
  const CYAN_K = M.cyan.userData.k
  let blink = -1
  const update = (dt, t) => {
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2)
    _col.copy(CYAN).lerp(PURPLE, warp * 0.65)
    retint(M.cyan, _col, CYAN_K * (0.8 + 0.25 * pulse) * (1 + warp * 0.8))
    M.halo.color.copy(_col)
    M.halo.opacity = 0.1 + 0.07 * pulse + warp * 0.18
    M.holo.opacity = 0.93 + 0.07 * Math.sin(t * 11)
    for (let i = 0; i < planets.length; i++) {
      const p = planets[i]
      p.spin.rotation.y += dt * p.speed
      p.pivot.position.y = p.y + Math.sin(t * 1.4 + p.phase) * 0.14
      p.shell.opacity = 0.28 + 0.12 * Math.sin(t * 3 + p.phase) + warp * 0.2
    }
    const ph = Math.floor(t * 2.2) & 1
    if (ph !== blink) {
      blink = ph
      retint(M.btnA, ph ? WHITE : DIM)
      retint(M.btnB, ph ? DIM : WHITE)
    }
    retint(M.hatchLamp, LAMP, Math.sin(t * 4) > 0.2 ? 2.4 : 0.9)
    // interior wash toward purple during the warp
    M.paint.emissive.copy(WHITE).lerp(PURPLE, warp)
    M.paint.emissiveIntensity = 0.22 + warp * 0.25
    if (lightsOn) point.color.copy(LIGHT_COL).lerp(PURPLE, warp * 0.6)
  }

  return {
    origin: { ...O },
    radius: R,
    seats,
    hatch,
    hatchDoor,
    consoles,
    setHatch,
    setHolo,
    setConsole,
    setLights,
    setWarp,
    update,
    group,
    lights: { hemi, point },
  }
}
