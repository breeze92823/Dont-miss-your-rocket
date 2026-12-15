// The rocket launch complex north of the gate hall: a desert floor with lavender service roads, a ring of
// low-poly mountains on the horizon, a power line, the chain-link perimeter fence, parked vehicles, the
// launch pad (flame trench, ramp, hazard stripes, floodlight masts), the hero rocket (makeRocket, reusable
// for launch animations), the red launch tower with its crew access arm + elevator, the LED countdown
// board and the outdoor boarding walkway (barricade-lined) from the gate hall door to the pad.
// Static parts are baked to one mesh per material (two bakes: the site, and the shadow-casting tower);
// barricades, pylons and boulders are instanced. update() allocates nothing.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bake } from '../bake.js'
import { lathe, pole, rbox, ring } from '../detail.js'
import { fontReady, neon, put, solidBox, solidPole, std } from '../propkit.js'
import { RAPIER, addFixed, world } from '../physics.js'
import { fbm, mulberry32, paintSoftDot, toTexture } from '../textures.js'

const TAU = Math.PI * 2
const FONT = 'Fredoka, "Arial Black", sans-serif'

// --- Layout (world metres; +X east, +Z south) ---------------------------------------------------------
const PAD = { x: 148, y: 3.2, z: -160 } // pad top centre (the rocket's axis)
const ROCKET_Y = PAD.y + 0.4 // bottom of the engine bells, hanging over the flame hole
const HATCH_Y = 35.4 // rocket-local floor height of the crew hatch
const ARM_Y = ROCKET_Y + HATCH_Y // crew access arm deck = elevator top floor (39.0)
const TOWER = { x0: 136.5, x1: 143.5, z0: -163, z1: -152, top: PAD.y + 48 }
const LIFT = { x: 140, z: -154.6, half: 1.3 } // elevator car centre + half width (door faces south)
const ARM = { x0: TOWER.x1, x1: 146.15, z: PAD.z }
const WALK = { x: 148, z0: -64.2, slabZ: -72, z1: -142, half: 1.7, rail: 1.9 }
const FENCE = { x0: 104, x1: 192, z0: -206, z1: -116 }
const BOARD = { x: 125, z: -136, yaw: Math.PI / 4 } // faces south-east
const PYLONS = { z: -300, x0: -190, step: 66, n: 8 }

// --- Small geometry helpers ---------------------------------------------------------------------------
const _up = new Vector3(0, 1, 0)
const _d = new Vector3()
const _q = new Quaternion()
// A box beam (square section w) from a to b.
function beamGeo(ax, ay, az, bx, by, bz, w) {
  _d.set(bx - ax, by - ay, bz - az)
  const g = new BoxGeometry(w, _d.length(), w)
  g.applyQuaternion(_q.setFromUnitVectors(_up, _d.normalize()))
  return g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
}
// An open tube (pipe, rail) from a to b.
function tubeGeo(ax, ay, az, bx, by, bz, r, seg = 6) {
  _d.set(bx - ax, by - ay, bz - az)
  const g = new CylinderGeometry(r, r, _d.length(), seg, 1, true)
  g.applyQuaternion(_q.setFromUnitVectors(_up, _d.normalize()))
  return g.translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)
}
// Flat quad in XZ with world-scaled UVs (one texture tile = `tile` m).
function flatGeo(x0, x1, z0, z1, y, tile) {
  const g = new PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / tile, -p.getZ(i) / tile)
  return g
}
// Flat band of width w along a segment; u runs along it (one tile = w m), v across it.
function stripGeo(x0, z0, x1, z1, w, y) {
  const len = Math.hypot(x1 - x0, z1 - z0)
  const g = new PlaneGeometry(len, w).rotateX(-Math.PI / 2)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * len) / w)
  g.rotateY(Math.atan2(-(z1 - z0), x1 - x0))
  return g.translate((x0 + x1) / 2, y, (z0 + z1) / 2)
}
// Vertical panel (fence, cage) along a segment, from y0 to y1, UVs tiled every `tile` m.
function panelGeo(ax, az, bx, bz, y0, y1, tile = 1.2) {
  const len = Math.hypot(bx - ax, bz - az)
  const g = new PlaneGeometry(len, y1 - y0)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * len) / tile, (uv.getY(i) * (y1 - y0)) / tile)
  g.rotateY(Math.atan2(-(bz - az), bx - ax))
  return g.translate((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2)
}
// Triangle soup with outward winding fixed against a hint direction.
function tri(out, a, b, c, ox, oy, oz) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  if (nx * ox + ny * oy + nz * oz < 0) out.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2])
  else out.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
}
function quad(out, a, b, c, d, ox, oy, oz) {
  tri(out, a, b, c, ox, oy, oz)
  tri(out, a, c, d, ox, oy, oz)
}
// Flat-shaded geometry from a triangle soup, UVs projected on the dominant axis (tile m).
function planarGeo(arr, tile) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(arr, 3))
  g.computeVertexNormals()
  const n = g.attributes.normal.array
  const uv = new Float32Array((arr.length / 3) * 2)
  for (let i = 0, j = 0; i < arr.length; i += 3, j += 2) {
    const ax = Math.abs(n[i]), ay = Math.abs(n[i + 1]), az = Math.abs(n[i + 2])
    if (ay >= ax && ay >= az) {
      uv[j] = arr[i] / tile
      uv[j + 1] = arr[i + 2] / tile
    } else if (ax >= az) {
      uv[j] = arr[i + 2] / tile
      uv[j + 1] = arr[i + 1] / tile
    } else {
      uv[j] = arr[i] / tile
      uv[j + 1] = arr[i + 1] / tile
    }
  }
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return g
}
// Block with a flat top rectangle and per-side outward slopes down to the ground (sl = { n, s, e, w } m).
function frustumGeo(x0, x1, z0, z1, h, sl) {
  const A = [x0, h, z0], B = [x1, h, z0], C = [x1, h, z1], D = [x0, h, z1]
  const A2 = [x0 - sl.w, 0, z0 - sl.n], B2 = [x1 + sl.e, 0, z0 - sl.n], C2 = [x1 + sl.e, 0, z1 + sl.s], D2 = [x0 - sl.w, 0, z1 + sl.s]
  const out = []
  quad(out, A, B, C, D, 0, 1, 0)
  quad(out, A, B, B2, A2, 0, 0, -1)
  quad(out, D, C, C2, D2, 0, 0, 1)
  quad(out, B, C, C2, B2, 1, 0, 0)
  quad(out, A, D, D2, A2, -1, 0, 0)
  return { geo: planarGeo(out, 4), hull: [...A, ...B, ...C, ...D, ...A2, ...B2, ...C2, ...D2] }
}
// Wedge (ramp / deflector) between a high edge and a low edge along z, over x0..x1.
function wedgeGeo(x0, x1, zHigh, yHigh, zLow, yLow) {
  const a = [x0, yHigh, zHigh], b = [x1, yHigh, zHigh], c = [x1, yLow, zLow], d = [x0, yLow, zLow]
  const a0 = [x0, yLow, zHigh], b0 = [x1, yLow, zHigh]
  const dir = Math.sign(zLow - zHigh)
  const out = []
  quad(out, a, b, c, d, 0, 1, dir * 0.5)
  quad(out, a, b, b0, a0, 0, 0, -dir)
  tri(out, a, d, a0, -1, 0, 0)
  tri(out, b, c, b0, 1, 0, 0)
  return { geo: planarGeo(out, 3), hull: [...a, ...b, ...c, ...d, ...a0, ...b0] }
}
function hullCollider(pts) {
  const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(pts))
  if (desc) addFixed(desc, { x: 0, y: 0, z: 0 })
}
// Box collider given in a yawed group's local frame.
function solidLocal(gx, gz, yaw, hx, hy, hz, lx, ly, lz) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  solidBox(hx, hy, hz, gx + lx * c + lz * s, ly, gz - lx * s + lz * c, yaw)
}
// Fog at a fraction of the distance (mountains and the far desert stay visible through the haze).
function farFog(mat, k = 0.55) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        #ifdef FOG_EXP2
          float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth * ${(k * k).toFixed(4)} );
        #else
          float fogFactor = smoothstep( fogNear, fogFar, vFogDepth * ${k.toFixed(4)} );
        #endif
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
      #endif`,
    )
  }
  mat.customProgramCacheKey = () => `farFog${k}`
  return mat
}

// --- Canvas painters (all <= 512 px, tileable where repeated) -------------------------------------------
function makeCanvas(w, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const c255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v)
function srgbTex(c, anisotropy = 4) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = anisotropy
  return t
}

// Warm desert sand with wind ripples (integer frequencies keep it tileable) and pebble specks.
function paintDesert(size = 512) {
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  const d = img.data
  const big = fbm(size, 4, 4, 4101)
  const fine = fbm(size, 32, 2, 4102)
  const rand = mulberry32(4103)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const u = x / size
      const v = y / size
      const ph = TAU * (5 * v + u) + 2.2 * Math.sin(TAU * 2 * u) + 5 * (big[i] - 0.5)
      const rip = 0.5 + 0.5 * Math.sin(ph)
      const k = 0.92 + (big[i] - 0.5) * 0.24 + (fine[i] - 0.5) * 0.12 + rip * rip * rip * 0.12 - 0.04 + (rand() - 0.5) * 0.05
      d[i * 4] = c255(227 * k)
      d[i * 4 + 1] = c255(180 * k)
      d[i * 4 + 2] = c255(106 * k)
      d[i * 4 + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  for (let n = 0; n < 600; n++) {
    ctx.fillStyle = rand() < 0.55 ? 'rgba(150,104,58,0.45)' : 'rgba(255,238,196,0.5)'
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 1.5)
  }
  return c
}
// Dark purple-grey concrete, 2x2 slabs per tile with joints.
function paintConcrete(size = 256) {
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  const d = img.data
  const n = fbm(size, 8, 4, 4201)
  const rand = mulberry32(4202)
  for (let i = 0; i < size * size; i++) {
    const k = 0.86 + n[i] * 0.26 + (rand() - 0.5) * 0.05
    d[i * 4] = c255(93 * k)
    d[i * 4 + 1] = c255(90 * k)
    d[i * 4 + 2] = c255(125 * k)
    d[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  ctx.fillStyle = 'rgba(28,26,48,0.6)'
  for (const p of [0, size / 2]) {
    ctx.fillRect(0, p, size, 2)
    ctx.fillRect(p, 0, 2, size)
  }
  ctx.fillStyle = 'rgba(160,156,200,0.18)'
  for (const p of [2, size / 2 + 2]) {
    ctx.fillRect(0, p, size, 1)
    ctx.fillRect(p, 0, 1, size)
  }
  return c
}
// Lavender paving slabs for the boarding walkway and the ramp.
function paintPaving(size = 256) {
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  const rand = mulberry32(4301)
  const s = size / 2
  ctx.fillStyle = '#6e5fb0'
  ctx.fillRect(0, 0, size, size)
  for (let r = 0; r < 2; r++) {
    for (let q = 0; q < 2; q++) {
      const l = 0.94 + rand() * 0.1
      ctx.fillStyle = `rgb(${c255(169 * l)},${c255(155 * l)},${c255(224 * l)})`
      ctx.fillRect(q * s + 3, r * s + 3, s - 6, s - 6)
      ctx.fillStyle = 'rgba(255,255,255,0.12)'
      ctx.fillRect(q * s + 3, r * s + 3, s - 6, 4)
    }
  }
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(80,60,140,0.18)' : 'rgba(255,255,255,0.14)'
    ctx.fillRect(rand() * size, rand() * size, 2, 2)
  }
  return c
}
// Lavender asphalt: edge lines + a dashed yellow centre line (u along the road, v across, one tile = width).
function paintRoad(size = 256) {
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  const d = img.data
  const n = fbm(size, 16, 3, 4401)
  const rand = mulberry32(4402)
  for (let i = 0; i < size * size; i++) {
    const k = 0.9 + n[i] * 0.16 + (rand() - 0.5) * 0.08
    d[i * 4] = c255(91 * k)
    d[i * 4 + 1] = c255(90 * k)
    d[i * 4 + 2] = c255(134 * k)
    d[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  ctx.fillStyle = '#e6e2f6'
  ctx.fillRect(0, size * 0.06, size, size * 0.03)
  ctx.fillRect(0, size * 0.91, size, size * 0.03)
  ctx.fillStyle = '#ffd04a'
  ctx.fillRect(0, size * 0.485, size * 0.5, size * 0.03)
  return c
}
// Yellow / black diagonal hazard stripes.
function paintHazard(size = 128) {
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(size, size)
  const d = img.data
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const on = (x + y) % 64 < 32
      d[i] = on ? 255 : 30
      d[i + 1] = on ? 198 : 29
      d[i + 2] = on ? 26 : 38
      d[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}
// Chain-link diamonds on transparent (alphaTest), two diamonds per tile.
function paintChainLink(size = 128) {
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  ctx.strokeStyle = '#d4d8e2'
  ctx.lineWidth = 5
  ctx.beginPath()
  for (let k = -4; k <= 4; k++) {
    ctx.moveTo(k * 64, 0)
    ctx.lineTo(k * 64 + size, size)
    ctx.moveTo(k * 64, 0)
    ctx.lineTo(k * 64 - size, size)
  }
  ctx.stroke()
  ctx.fillStyle = '#d4d8e2'
  ctx.fillRect(0, 0, size, 3)
  return c
}
// Rocket skin: white with panel seams and rivets.
function paintPanels(size = 256) {
  const c = makeCanvas(size)
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, size, 0)
  g.addColorStop(0, '#f2f3f7')
  g.addColorStop(0.5, '#fafbfd')
  g.addColorStop(1, '#f2f3f7')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = '#c9ced9'
  ctx.fillRect(0, 0, size, 3)
  ctx.fillRect(0, 0, 2, size)
  ctx.fillRect(size / 2, size / 2, 2, size / 2)
  ctx.fillStyle = '#d9dde5'
  ctx.fillRect(0, size / 2, size, 2)
  ctx.fillStyle = '#bcc2ce'
  for (let x = 8; x < size; x += 16) {
    ctx.fillRect(x, 6, 2, 2)
    ctx.fillRect(x, size / 2 + 5, 2, 2)
  }
  for (let y = 10; y < size; y += 16) ctx.fillRect(5, y, 2, 2)
  return c
}
// Vertical "SKY-1" lettering for the rocket body (redrawn once Fredoka loads).
function paintRocketDecal() {
  const c = makeCanvas(128, 512)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, 128, 512)
    ctx.font = `700 92px ${FONT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    'SKY-1'.split('').forEach((ch, i) => {
      const y = 52 + i * 102
      ctx.lineWidth = 8
      ctx.strokeStyle = '#7a0d14'
      ctx.strokeText(ch, 64, y)
      ctx.fillStyle = '#e0222c'
      ctx.fillText(ch, 64, y)
    })
  }
  draw()
  return { canvas: c, draw }
}
// Flame gradient: transparent at the top (tip), bright at the bottom (nozzle).
function paintFlame() {
  const c = makeCanvas(32, 128)
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 128)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.3)')
  g.addColorStop(0.82, 'rgba(255,255,255,0.85)')
  g.addColorStop(1, 'rgba(255,255,255,1)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 128)
  return c
}
// Fixed-size sign: coloured panel, white outlined text, optional up arrow.
function signTex(text, { bg = '#5b3fc4', w = 512, h = 128, arrow = false } = {}) {
  const c = makeCanvas(w, h)
  const draw = () => {
    const ctx = c.getContext('2d')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 6
    ctx.strokeRect(8, 8, w - 16, h - 16)
    let px = Math.floor(h * 0.56)
    const maxW = w - (arrow ? h : 0) - 48
    ctx.font = `700 ${px}px ${FONT}`
    const tw = ctx.measureText(text).width
    if (tw > maxW) {
      px = Math.floor((px * maxW) / tw)
      ctx.font = `700 ${px}px ${FONT}`
    }
    const cx = arrow ? (w - h * 0.8) / 2 + 8 : w / 2
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = px * 0.18
    ctx.strokeStyle = 'rgba(22,12,54,0.9)'
    ctx.strokeText(text, cx, h / 2 + px * 0.05)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(text, cx, h / 2 + px * 0.05)
    if (arrow) {
      const ax = w - h * 0.55
      const ay = h / 2
      ctx.beginPath()
      ctx.moveTo(ax, ay - h * 0.32)
      ctx.lineTo(ax + h * 0.27, ay)
      ctx.lineTo(ax + h * 0.1, ay)
      ctx.lineTo(ax + h * 0.1, ay + h * 0.3)
      ctx.lineTo(ax - h * 0.1, ay + h * 0.3)
      ctx.lineTo(ax - h * 0.1, ay)
      ctx.lineTo(ax - h * 0.27, ay)
      ctx.closePath()
      ctx.fillStyle = '#ffd34d'
      ctx.fill()
    }
  }
  draw()
  const tex = srgbTex(c)
  fontReady.then(() => {
    draw()
    tex.needsUpdate = true
  })
  return tex
}

// --- The hero rocket ----------------------------------------------------------------------------------
let RM = null // shared body materials
let flameTex = null
let dotTex = null
function rocketMats() {
  if (RM) return RM
  const decal = paintRocketDecal()
  const decalTex = srgbTex(decal.canvas)
  fontReady.then(() => {
    decal.draw()
    decalTex.needsUpdate = true
  })
  const panels = toTexture(paintPanels(), { srgb: true })
  RM = {
    white: std('#ffffff', { map: panels, roughness: 0.42 }),
    red: std('#e3262e', { roughness: 0.42 }),
    black: std('#202129', { roughness: 0.5 }),
    bell: std('#34363f', { metalness: 0.75, roughness: 0.32, side: DoubleSide }),
    steel: std('#b7bcc7', { metalness: 0.6, roughness: 0.35 }),
    glass: std('#14294a', { metalness: 0.3, roughness: 0.12 }),
    decal: new MeshStandardMaterial({ map: decalTex, transparent: true, depthWrite: false, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  }
  return RM
}
// Lathe with world-scaled UVs (panel texture: 8 tiles around, one tile per 1.6 m of height).
function hullGeo(pts, seg = 28) {
  const g = lathe(pts, seg)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i) * 8, p.getY(i) / 1.6)
  return g
}
const band = (r, y0, y1, seg = 28) => new CylinderGeometry(r, r, y1 - y0, seg, 1, true).translate(0, (y0 + y1) / 2, 0)

// Slim white rocket with red bands, fins and nose, two strap-on boosters. Local origin = base centre of the
// engine bells (y 0 = bell exits), +Z = the side with the "SKY-1" lettering, crew hatch on -X at y HATCH_Y.
export function makeRocket({ boosters = true } = {}) {
  const M = rocketMats()
  const R = 2
  const body = new Group()

  // Engines: one centre bell + four around it, nozzle rims, heat shield, flared thrust skirt.
  const bellC = lathe([[0.27, 1.9], [0.31, 1.72], [0.44, 1.25], [0.58, 0.7], [0.7, 0.2], [0.74, 0]], 16)
  const bellO = lathe([[0.22, 1.7], [0.26, 1.55], [0.36, 1.1], [0.48, 0.6], [0.58, 0.18], [0.61, 0]], 14)
  const bellB = lathe([[0.2, 1.4], [0.23, 1.28], [0.31, 0.9], [0.42, 0.45], [0.5, 0.12], [0.52, 0]], 14)
  const nozzles = [[0, 0, 0, 0.74, bellC]]
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4
    nozzles.push([Math.cos(a) * 1.22, 0.2, Math.sin(a) * 1.22, 0.61, bellO])
  }
  const BX = R + 0.95 // booster axis offset (east and west)
  if (boosters) for (const s of [-1, 1]) nozzles.push([s * BX, 0.3, 0, 0.52, bellB])
  for (const [x, y, z, r, g] of nozzles) {
    put(body, g, M.bell, x, y, z)
    put(body, ring(r, 0.045, 18, 4).rotateX(Math.PI / 2), M.steel, x, y + 0.02, z)
  }
  put(body, lathe([[0.2, 1.86], [2.08, 1.86]], 28), M.bell, 0, 0, 0)
  put(body, lathe([[2.1, 1.85], [2.14, 2.4], [2.02, 3.05]], 28), M.bell, 0, 0, 0)

  // Stage 1 + roll-pattern band + red bands; black interstage; stage 2; capsule; red nose.
  put(body, hullGeo([[R, 3.0], [R, 25]]), M.white, 0, 0, 0)
  for (let k = 0; k < 4; k++) put(body, new CylinderGeometry(R + 0.012, R + 0.012, 2, 4, 1, true, (k * Math.PI) / 2, Math.PI / 4).translate(0, 5.2, 0), M.black, 0, 0, 0)
  put(body, band(R + 0.015, 3.05, 3.6), M.red, 0, 0, 0)
  put(body, band(R + 0.015, 22.4, 23.2), M.red, 0, 0, 0)
  put(body, hullGeo([[R + 0.02, 25], [R + 0.02, 27]]), M.black, 0, 0, 0)
  put(body, band(R + 0.03, 24.9, 25.15), M.steel, 0, 0, 0)
  put(body, band(R + 0.03, 26.85, 27.1), M.steel, 0, 0, 0)
  put(body, hullGeo([[R, 27], [R, 34], [1.95, 35]]), M.white, 0, 0, 0)
  put(body, band(R + 0.015, 32.9, 33.5), M.red, 0, 0, 0)
  put(body, hullGeo([[1.95, 35], [1.25, 38.5]]), M.white, 0, 0, 0)
  put(body, lathe([[1.655, 36.6], [1.575, 37.0]], 28), M.red, 0, 0, 0)
  put(body, lathe([[1.27, 38.45], [1.2, 39.2], [0.98, 40.0], [0.62, 40.8], [0.26, 41.5], [0.02, 42]], 24), M.red, 0, 0, 0)

  // Portholes (row facing south, near the top of stage 2) with steel bezels.
  const glassG = new CylinderGeometry(0.2, 0.2, 0.1, 14).rotateX(Math.PI / 2)
  for (let i = -3; i <= 3; i++) {
    const th = i * 0.3
    const m = put(body, glassG, M.glass, Math.sin(th) * R, 31.2, Math.cos(th) * R)
    m.rotation.y = th
    const b = put(body, ring(0.22, 0.05, 16, 4), M.steel, Math.sin(th) * (R + 0.02), 31.2, Math.cos(th) * (R + 0.02))
    b.rotation.y = th
  }
  // Crew hatch on the west (-X) face of the capsule, tilted with the cone; a small window in it.
  const hatch = put(body, rbox(0.08, 1.35, 0.95, 0.03, 1), M.red, -1.76, HATCH_Y + 0.68, 0)
  hatch.rotation.z = -0.2
  const hatchIn = put(body, rbox(0.06, 1.15, 0.75, 0.03, 1), M.black, -1.79, HATCH_Y + 0.68, 0)
  hatchIn.rotation.z = -0.2
  const hw = put(body, new CylinderGeometry(0.15, 0.15, 0.06, 12).rotateZ(Math.PI / 2), M.glass, -1.73, HATCH_Y + 1.0, 0)
  hw.rotation.z = -0.2

  // Fins (red, swept) on the diagonals, clear of the boosters.
  const finShape = new Shape()
  finShape.moveTo(0, 2.3)
  finShape.lineTo(1.9, 1.15)
  finShape.lineTo(1.9, 4.3)
  finShape.lineTo(0, 8.4)
  finShape.closePath()
  const finG = new ExtrudeGeometry(finShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }).translate(R - 0.15, 0, -0.1)
  for (let k = 0; k < 4; k++) {
    const f = put(body, finG, M.red, 0, 0, 0)
    f.rotation.y = Math.PI / 4 + (k * Math.PI) / 2
  }

  // Raceway (cable tunnel) on the north side, vent nubs at the interstage, "SKY-1" lettering south + north.
  put(body, rbox(0.3, 19, 0.36, 0.06, 1), M.white, 0, 14.5, -(R + 0.12))
  put(body, rbox(0.26, 5.5, 0.3, 0.06, 1), M.white, 0, 30.5, -(R + 0.1))
  for (const s of [-1, 1]) {
    put(body, new CylinderGeometry(0.13, 0.13, 0.55, 10).rotateZ(Math.PI / 2), M.steel, s * (R + 0.22), 26, 0)
    put(body, new CylinderGeometry(0.1, 0.1, 0.4, 8).rotateX(Math.PI / 2), M.steel, s * 0.9, 26, -(R + 0.15))
  }
  const decalG = new CylinderGeometry(R + 0.025, R + 0.025, 11, 8, 1, true, -0.42, 0.84).translate(0, 15.2, 0)
  put(body, decalG, M.decal, 0, 0, 0)
  put(body, decalG, M.decal, 0, 0, 0).rotation.y = Math.PI

  // Strap-on boosters (east and west): white bodies, red nose caps, black band, attach struts.
  if (boosters) {
    for (const s of [-1, 1]) {
      const x = s * BX
      put(body, lathe([[0.62, 1.55], [0.95, 1.7], [0.92, 2.3]], 18), M.bell, x, 0, 0)
      put(body, hullGeo([[0.9, 2.2], [0.9, 15.4]], 20), M.white, x, 0, 0)
      put(body, band(0.915, 14.4, 15.4, 20), M.black, x, 0, 0)
      put(body, band(0.915, 3.0, 3.5, 20), M.red, x, 0, 0)
      put(body, lathe([[0.9, 15.4], [0.86, 16.2], [0.66, 17.3], [0.36, 18.2], [0.02, 18.8]], 20), M.red, x, 0, 0)
      for (const y of [3.6, 13.6]) put(body, new BoxGeometry(1.2, 0.28, 0.28), M.steel, s * (R + 0.4), y, 0)
    }
  }
  const baked = bake(body, true)
  baked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })

  // Flames: additive cones per nozzle + a long soft plume + a glow disc. Hidden until setFlame(k > 0).
  if (!flameTex) flameTex = toTexture(paintFlame())
  if (!dotTex) dotTex = srgbTex(paintSoftDot(64))
  const fm = (color, opacity, map = flameTex) => new MeshBasicMaterial({ map, color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false, toneMapped: false })
  const outerM = fm('#ff7a1f', 0.9)
  const innerM = fm('#fff0b0', 1)
  const plumeM = fm('#ff5a14', 0.5)
  const discM = fm('#ffae4a', 0.8, dotTex)
  const cone = (r, h) => new ConeGeometry(r, h, 14, 1, true).rotateX(Math.PI).translate(0, -h / 2, 0)
  const fg = new Group()
  for (const [x, y, z, r] of nozzles) {
    put(fg, cone(r * 1.05, r * 13), outerM, x, y, z, false)
    put(fg, cone(r * 0.62, r * 6), innerM, x, y, z, false)
  }
  put(fg, cone(boosters ? 4.2 : 3.2, 24), plumeM, 0, 0, 0, false)
  put(fg, new PlaneGeometry(16, 16).rotateX(-Math.PI / 2), discM, 0, -1.2, 0, false)
  const flame = bake(fg, false)
  flame.visible = false

  const root = new Group()
  root.name = 'rocket'
  root.add(baked, flame)

  let fk = 0
  const scaleFlame = (f) => {
    const w = 0.75 + 0.25 * fk
    flame.scale.set(w, (0.2 + 0.8 * fk) * f, w)
  }
  function setFlame(k) {
    fk = k > 1 ? 1 : k > 0 ? k : 0
    flame.visible = fk > 0.001
    outerM.opacity = 0.9 * Math.min(1, fk * 1.6)
    innerM.opacity = Math.min(1, fk * 2)
    plumeM.opacity = 0.5 * fk
    discM.opacity = 0.8 * fk
    scaleFlame(1)
  }
  function update(dt, t) {
    if (!flame.visible) return
    scaleFlame(1 + 0.07 * Math.sin(t * 47) + 0.05 * Math.sin(t * 29.3 + 1.7))
  }
  return { root, flame, setFlame, update, height: 42, hatchY: HATCH_Y, radius: R }
}

// --- Site materials -----------------------------------------------------------------------------------
function siteMats() {
  const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f })
  const tex = (c) => toTexture(c, { srgb: true })
  return {
    sand: farFog(std('#ffffff', { map: tex(paintDesert()), roughness: 0.95, ...po(-1) })),
    road: std('#ffffff', { map: tex(paintRoad()), roughness: 0.9, ...po(-2) }),
    walk: std('#ffffff', { map: tex(paintPaving()), roughness: 0.8, ...po(-3) }),
    walkEdge: std('#e9e4fb', { roughness: 0.7, ...po(-4) }),
    hazard: std('#ffffff', { map: tex(paintHazard()), roughness: 0.7, ...po(-3) }),
    scorch: std('#35323f', { roughness: 0.95, ...po(-3) }),
    concrete: std('#ffffff', { map: tex(paintConcrete()), roughness: 0.9 }),
    mountain: farFog(std('#ffffff', { vertexColors: true, flatShading: true, roughness: 1 })),
    boulder: std('#77739f', { flatShading: true, roughness: 1 }),
    fence: std('#c9cdd6', { map: tex(paintChainLink()), alphaTest: 0.45, side: DoubleSide, metalness: 0.4, roughness: 0.5 }),
    steel: std('#a9aeb9', { metalness: 0.55, roughness: 0.4 }),
    lattice: std('#9aa0ac', { metalness: 0.5, roughness: 0.45 }),
    metalDark: std('#3b3d47', { metalness: 0.6, roughness: 0.4 }),
    grate: std('#5d6070', { metalness: 0.5, roughness: 0.55 }),
    towerRed: std('#c8352f', { roughness: 0.5 }),
    towerGrey: std('#8d93a1', { metalness: 0.45, roughness: 0.45 }),
    white: std('#f2f3f7', { roughness: 0.45 }),
    red: std('#e0262b', { roughness: 0.45 }),
    yellow: std('#ffc61a', { roughness: 0.5 }),
    black: std('#25262d', { roughness: 0.6 }),
    tyre: std('#1b1c21', { roughness: 0.85 }),
    chrome: std('#dfe3ea', { metalness: 0.85, roughness: 0.2 }),
    glass: std('#1d3557', { metalness: 0.3, roughness: 0.12 }),
    orange: std('#ef8a2c', { roughness: 0.45 }),
    doorBlue: std('#4a6fb5', { roughness: 0.5 }),
    shack: std('#eceef3', { roughness: 0.6 }),
    lavender: std('#b9aef0', { roughness: 0.5 }),
    crateRed: std('#bd3b2c', { roughness: 0.7 }),
    crateBrown: std('#8b5a2f', { roughness: 0.75 }),
    crateBand: std('#4a2e1a', { roughness: 0.8 }),
    cable: std('#2a2a32', { roughness: 0.7 }),
    barricade: std('#ffffff', { metalness: 0.3, roughness: 0.4 }),
    lamp: neon('#fff1c8', 3),
    liftLamp: neon('#cfe8ff', 2),
    radar: std('#f4f5f8', { roughness: 0.4, side: DoubleSide }),
  }
}

// --- Ground, roads, walkway ---------------------------------------------------------------------------
function buildGround(S, M) {
  // The desert floor north of the gate hall (huge single quads; far ones frame the existing grass).
  put(S, flatGeo(-1100, 1200, -1300, -64.5, 0.01, 16), M.sand)
  put(S, flatGeo(-1100, -600, -64.5, 1200, -0.05, 16), M.sand)
  put(S, flatGeo(600, 1200, -64.5, 1200, -0.05, 16), M.sand)
  put(S, flatGeo(-600, 600, 400, 1200, -0.05, 16), M.sand)
  // Service roads (10 m wide, ends butt together so nothing overlaps).
  const roads = [
    [-600, -230, 900, -230], // A: east-west, north of the launch field
    [210, -225, 210, -66], // B: north-south, east of the gate hall
    [-600, -160, 128, -160], // west access to the pad (through the fence's west gate)
    [168, -160, 205, -160], // east access (through the east gate)
  ]
  for (const [ax, az, bx, bz] of roads) put(S, stripGeo(ax, az, bx, bz, 10, 0.04), M.road)
  // Boarding walkway: paving at ground level, plus a strip on top of the terminal sidewalk slab (top 0.2).
  const x0 = WALK.x - WALK.half
  const x1 = WALK.x + WALK.half
  put(S, flatGeo(x0, x1, WALK.z1, WALK.slabZ, 0.06, 3), M.walk)
  put(S, flatGeo(x0, x1, WALK.slabZ, WALK.z0, 0.21, 3), M.walk)
  for (const s of [-1, 1]) {
    const x = WALK.x + s * (WALK.half - 0.09)
    put(S, flatGeo(x - 0.09, x + 0.09, WALK.z1, WALK.slabZ, 0.065, 1), M.walkEdge)
    put(S, flatGeo(x - 0.09, x + 0.09, WALK.slabZ, WALK.z0, 0.215, 1), M.walkEdge)
  }
}

// Bike-rack crowd barriers lining the walkway (instanced, alternating white / lavender) + their colliders.
function barricadeGeo() {
  const parts = []
  for (const y of [1.06, 0.3]) parts.push(new CylinderGeometry(0.035, 0.035, 2.3, 6).rotateX(Math.PI / 2).translate(0, y, 0))
  for (const s of [-1, 1]) parts.push(pole(0.045, 0.06, 1.1, 6).translate(0, 0, s * 1.15))
  for (let i = -4; i <= 4; i++) parts.push(pole(0.016, 0.3, 1.06, 4).translate(0, 0, i * 0.25))
  for (const s of [-1, 1]) {
    parts.push(new BoxGeometry(0.75, 0.05, 0.09).translate(0, 0.025, s * 1.05))
    parts.push(new BoxGeometry(0.05, 0.1, 0.05).translate(0, 0.08, s * 1.12))
  }
  return mergeGeometries(parts)
}
function buildBarricades(scene, M) {
  const zs = []
  for (let z = WALK.z0 - 1.3; z > WALK.z1 + 1.0; z -= 2.45) zs.push(z)
  const inst = new InstancedMesh(barricadeGeo(), M.barricade, zs.length * 2)
  const o = new Object3D()
  const cA = new Color('#f6f4ff')
  const cB = new Color('#bfb2f0')
  let n = 0
  zs.forEach((z, i) => {
    for (const s of [-1, 1]) {
      o.position.set(WALK.x + s * WALK.rail, z > WALK.slabZ ? 0.2 : 0, z)
      o.updateMatrix()
      inst.setMatrixAt(n, o.matrix)
      inst.setColorAt(n, i % 2 ? cA : cB)
      n++
    }
  })
  inst.instanceMatrix.needsUpdate = true
  inst.instanceColor.needsUpdate = true
  inst.receiveShadow = true
  scene.add(inst)
  const zc = (WALK.z0 - 0.3 + WALK.z1 - 1.0) / 2
  const hz = (WALK.z0 - 0.3 - (WALK.z1 - 1.0)) / 2
  for (const s of [-1, 1]) solidBox(0.12, 0.7, hz, WALK.x + s * WALK.rail, 0.7, zc)
  return inst
}

// "LAUNCH PAD" gantry over the walkway just past the terminal sidewalk.
function buildGantry(S, M) {
  const z = -76
  for (const s of [-1, 1]) {
    const x = WALK.x + s * 2.6
    put(S, pole(0.16, 0, 5.6, 10), M.steel, x, 0, z)
    put(S, new BoxGeometry(0.6, 0.12, 0.6), M.metalDark, x, 0.06, z)
    solidPole(0.2, 5.6, x, z)
  }
  put(S, new BoxGeometry(5.6, 0.3, 0.3), M.steel, WALK.x, 5.45, z)
  put(S, rbox(5.0, 1.15, 0.22, 0.05, 1), M.metalDark, WALK.x, 4.6, z)
  const front = new MeshBasicMaterial({ map: signTex('LAUNCH PAD', { arrow: true }) })
  put(S, new PlaneGeometry(4.8, 1.0), front, WALK.x, 4.6, z + 0.115)
  const back = new MeshBasicMaterial({ map: signTex('GATE  ·  TERMINAL', { bg: '#3e2f8f' }) })
  put(S, new PlaneGeometry(4.8, 1.0).rotateY(Math.PI), back, WALK.x, 4.6, z - 0.115)
}

// --- Mountains, boulders, power line ------------------------------------------------------------------
function buildMountains(S, M) {
  const rand = mulberry32(7301)
  const pos = []
  const col = []
  const C = { x: 60, z: -150 }
  const keep = { x0: -440, x1: 560, z0: -460, z1: 430 } // footprints stay clear of the playable ground
  const rock = ['#4a5a8a', '#53649a', '#42507c', '#5b5f96', '#4d5688'].map((h) => new Color(h))
  const sand = ['#d8a865', '#c99a5b', '#e0b673'].map((h) => new Color(h))
  const top = new Color('#7584b8')
  const tmp = new Color()
  const mtri = (a, b, c, cx, cz, h) => {
    const n0 = pos.length
    const my = (a[1] + b[1] + c[1]) / 3
    tri(pos, a, b, c, (a[0] + b[0] + c[0]) / 3 - cx, h * 0.6, (a[2] + b[2] + c[2]) / 3 - cz)
    const ux = pos[n0 + 3] - pos[n0], uy = pos[n0 + 4] - pos[n0 + 1], uz = pos[n0 + 5] - pos[n0 + 2]
    const vx = pos[n0 + 6] - pos[n0], vy = pos[n0 + 7] - pos[n0 + 1], vz = pos[n0 + 8] - pos[n0 + 2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const up = ny / (Math.hypot(nx, ny, nz) || 1)
    const hf = my / h
    if ((hf < 0.16 && rand() < 0.75) || (up > 0.8 && hf < 0.62 && rand() < 0.8)) tmp.copy(sand[Math.floor(rand() * sand.length)])
    else {
      tmp.copy(rock[Math.floor(rand() * rock.length)])
      if (hf > 0.78) tmp.lerp(top, 0.35)
    }
    for (let k = 0; k < 3; k++) col.push(tmp.r, tmp.g, tmp.b)
  }
  const mountain = (cx, cz, br, h) => {
    const SEG = 14
    const RINGS = 5
    const rot = rand() * TAU
    const el = 0.7 + rand() * 0.6
    const cr = Math.cos(rot), sr = Math.sin(rot)
    const rings = []
    for (let i = 0; i < RINGS; i++) {
      const t = i / RINGS
      const pts = []
      for (let j = 0; j < SEG; j++) {
        const a = (j / SEG) * TAU + (i ? (rand() - 0.5) * 0.3 : 0)
        const rr = br * (1 - t) * (0.78 + rand() * 0.4)
        const lx = Math.cos(a) * rr * el
        const lz = (Math.sin(a) * rr) / el
        const y = i === 0 ? -4 : h * Math.pow(t, 1.15) * (0.82 + rand() * 0.34)
        pts.push([cx + lx * cr - lz * sr, y, cz + lx * sr + lz * cr])
      }
      rings.push(pts)
    }
    const peak = [cx + (rand() - 0.5) * br * 0.18, h, cz + (rand() - 0.5) * br * 0.18]
    for (let i = 0; i < RINGS - 1; i++) {
      for (let j = 0; j < SEG; j++) {
        const a = rings[i][j], b = rings[i][(j + 1) % SEG], c = rings[i + 1][(j + 1) % SEG], d = rings[i + 1][j]
        mtri(a, b, c, cx, cz, h)
        mtri(a, c, d, cx, cz, h)
      }
    }
    const last = rings[RINGS - 1]
    for (let j = 0; j < SEG; j++) mtri(last[j], last[(j + 1) % SEG], peak, cx, cz, h)
  }
  const rows = [
    { n: 30, extra: 0, h0: 60, h1: 118, off: 0 },
    { n: 24, extra: 150, h0: 100, h1: 160, off: 0.5 },
  ]
  for (const row of rows) {
    for (let i = 0; i < row.n; i++) {
      const a = ((i + row.off + rand() * 0.6) / row.n) * TAU
      const h = row.h0 + rand() * (row.h1 - row.h0)
      const br = h * (1.3 + rand() * 0.6)
      let d = 470 + row.extra + rand() * 60
      let cx = 0
      let cz = 0
      for (let k = 0; k < 80; k++) {
        cx = C.x + Math.cos(a) * d
        cz = C.z + Math.sin(a) * d
        const r = br * 0.8
        if (cx + r < keep.x0 || cx - r > keep.x1 || cz + r < keep.z0 || cz - r > keep.z1) break
        d += 20
      }
      mountain(cx, cz, br, h)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  put(S, g, M.mountain, 0, 0, 0)
}

function buildBoulders(scene, M) {
  const rand = mulberry32(7401)
  const spots = []
  for (let tries = 0; spots.length < 36 && tries < 2000; tries++) {
    const x = -240 + rand() * 630
    const z = -78 - rand() * 330
    if (x > 88 && x < 222 && z < -92 && z > -248) continue // launch field + its roads
    if (Math.abs(x - WALK.x) < 30 && z > -120) continue // walkway
    if (Math.abs(z + 230) < 12 || Math.abs(z + 160) < 10 || (Math.abs(x - 210) < 10 && z > -230)) continue // roads
    if (Math.abs(z - PYLONS.z) < 14) continue // power line
    if (Math.hypot(x - 70, z + 120) < 16) continue // the old control tower
    if (spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 18)) continue
    spots.push([x, z])
  }
  const inst = new InstancedMesh(new IcosahedronGeometry(1, 0), M.boulder, spots.length)
  const o = new Object3D()
  spots.forEach(([x, z], i) => {
    const sx = 1.4 + rand() * 3.2
    const sy = 0.9 + rand() * 2.2
    const sz = 1.4 + rand() * 3.2
    const yaw = rand() * TAU
    o.position.set(x, sy * 0.45, z)
    o.rotation.set((rand() - 0.5) * 0.4, yaw, (rand() - 0.5) * 0.4)
    o.scale.set(sx, sy, sz)
    o.updateMatrix()
    inst.setMatrixAt(i, o.matrix)
    solidBox(sx * 0.7, sy * 0.72, sz * 0.7, x, sy * 0.45, z, yaw)
  })
  inst.instanceMatrix.needsUpdate = true
  inst.receiveShadow = true
  scene.add(inst)
}

// Lattice transmission tower (arms along local z), as one geometry for instancing.
function pylonGeo() {
  const P = []
  const half = (h) => (h <= 24 ? 4 - (2.8 * h) / 24 : 1.2 - (0.6 * (h - 24)) / 8)
  const H = [0, 6, 12, 18, 24, 28, 32]
  const C = [[1, 1], [1, -1], [-1, -1], [-1, 1]]
  for (let i = 0; i < H.length - 1; i++) {
    const ya = H[i], yb = H[i + 1], a = half(ya), b = half(yb)
    for (let k = 0; k < 4; k++) {
      const [sx, sz] = C[k]
      const [tx, tz] = C[(k + 1) % 4]
      P.push(beamGeo(sx * a, ya, sz * a, sx * b, yb, sz * b, 0.34))
      P.push(beamGeo(sx * b, yb, sz * b, tx * b, yb, tz * b, 0.2))
      P.push(beamGeo(sx * a, ya, sz * a, tx * b, yb, tz * b, 0.14))
      P.push(beamGeo(tx * a, ya, tz * a, sx * b, yb, sz * b, 0.14))
    }
  }
  P.push(beamGeo(0, 21, -8, 0, 21, 8, 0.42))
  P.push(beamGeo(0, 26, -5.8, 0, 26, 5.8, 0.36))
  for (const s of [-1, 1]) {
    P.push(beamGeo(0, 23.6, s * 1.4, 0, 21.1, s * 8, 0.16))
    P.push(beamGeo(0, 28, s * 0.9, 0, 26.1, s * 5.8, 0.14))
    P.push(beamGeo(0, 21, s * 7.6, 0, 19.8, s * 7.6, 0.2))
    P.push(beamGeo(0, 26, s * 5.4, 0, 24.8, s * 5.4, 0.2))
  }
  P.push(beamGeo(0, 32, 0, 0, 34.2, 0, 0.22))
  return mergeGeometries(P)
}
function buildPowerLine(scene, S, M, beaconPts) {
  const xs = []
  for (let i = 0; i < PYLONS.n; i++) xs.push(PYLONS.x0 + i * PYLONS.step)
  const inst = new InstancedMesh(pylonGeo(), M.lattice, xs.length)
  const o = new Object3D()
  xs.forEach((x, i) => {
    o.position.set(x, 0, PYLONS.z)
    o.updateMatrix()
    inst.setMatrixAt(i, o.matrix)
    for (const [dx, dz] of [[3.6, 3.6], [3.6, -3.6], [-3.6, -3.6], [-3.6, 3.6]]) solidBox(0.32, 3, 0.32, x + dx, 3, PYLONS.z + dz)
    beaconPts.push([x, 34.6, PYLONS.z])
  })
  inst.instanceMatrix.needsUpdate = true
  scene.add(inst)
  // Sagging cables between neighbours (three phases per side + the earth wire).
  const attach = [[19.8, 7.6], [19.8, -7.6], [24.8, 5.4], [24.8, -5.4], [34.2, 0]]
  for (let i = 0; i < xs.length - 1; i++) {
    for (const [y, dz] of attach) {
      const pts = []
      for (let k = 0; k <= 10; k++) {
        const t = k / 10
        pts.push(new Vector3(xs[i] + (xs[i + 1] - xs[i]) * t, y - 3.6 * 4 * t * (1 - t), PYLONS.z + dz))
      }
      put(S, new TubeGeometry(new CatmullRomCurve3(pts), 16, 0.07, 4), M.cable, 0, 0, 0)
    }
  }
}

// --- Fence, vehicles, site props ----------------------------------------------------------------------
function buildFence(S, M) {
  const { x0, x1, z0, z1 } = FENCE
  const gapW = WALK.x - WALK.rail - 0.3
  const gapE = WALK.x + WALK.rail + 0.3
  const segs = [
    [x0, z1, gapW, z1], [gapE, z1, x1, z1], // south, open for the walkway
    [x0, z0, x1, z0], // north
    [x0, z0, x0, -164.5], [x0, -155.5, x0, z1], // west, vehicle gate for the west road
    [x1, z0, x1, -164.5], [x1, -155.5, x1, z1], // east, vehicle gate for the east road
  ]
  const postG = pole(0.07, 0, 2.7, 6)
  const gateG = pole(0.15, 0, 3.0, 8)
  for (const [ax, az, bx, bz] of segs) {
    const len = Math.hypot(bx - ax, bz - az)
    put(S, panelGeo(ax, az, bx, bz, 0.12, 2.5), M.fence, 0, 0, 0)
    put(S, tubeGeo(ax, 2.55, az, bx, 2.55, bz, 0.05), M.steel, 0, 0, 0)
    put(S, tubeGeo(ax, 0.14, az, bx, 0.14, bz, 0.04), M.steel, 0, 0, 0)
    const n = Math.max(1, Math.round(len / 3))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      put(S, i === 0 || i === n ? gateG : postG, M.steel, ax + (bx - ax) * t, 0, az + (bz - az) * t)
    }
    solidBox(len / 2, 1.4, 0.08, (ax + bx) / 2, 1.4, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax))
  }
}

function makeTyre(r, w) {
  return new CylinderGeometry(r, r, w, 14).rotateX(Math.PI / 2)
}
// White semi truck (cab + box trailer with "SKYPORT"), local +x forward.
function semiTruck(S, M, x, z, yaw) {
  const g = new Group()
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  S.add(g)
  const tyre = makeTyre(0.55, 0.42)
  const hub = makeTyre(0.28, 0.44)
  const wheel = (wx, wz) => {
    put(g, tyre, M.tyre, wx, 0.55, wz)
    put(g, hub, M.chrome, wx, 0.55, wz)
  }
  put(g, new BoxGeometry(9.4, 0.35, 1.1), M.black, 0.1, 0.95, 0)
  put(g, rbox(2.5, 2.7, 2.5, 0.18, 2), M.white, 1.6, 2.55, 0)
  put(g, new BoxGeometry(2.52, 0.22, 2.52), M.red, 1.6, 2.0, 0)
  put(g, rbox(1.9, 1.25, 2.3, 0.2, 2), M.white, 3.75, 1.85, 0)
  put(g, new BoxGeometry(0.08, 1.0, 1.5), M.chrome, 4.72, 1.85, 0)
  put(g, new BoxGeometry(0.06, 0.95, 2.2), M.glass, 2.86, 3.15, 0)
  put(g, rbox(0.3, 0.35, 2.5, 0.08, 1), M.chrome, 4.82, 1.05, 0)
  put(g, rbox(2.2, 0.5, 2.3, 0.12, 1), M.white, 1.5, 4.12, 0) // roof fairing
  for (const s of [-1, 1]) {
    put(g, new BoxGeometry(1.2, 0.8, 0.05), M.glass, 1.9, 3.15, s * 1.26)
    put(g, new BoxGeometry(0.06, 0.22, 0.4), M.lamp, 4.76, 1.95, s * 0.85)
    put(g, pole(0.1, 1.2, 4.7, 8), M.chrome, 0.5, 0, s * 1.15)
    put(g, new CylinderGeometry(0.4, 0.4, 1.4, 12).rotateZ(Math.PI / 2), M.chrome, 1.3, 0.95, s * 1.0)
    wheel(3.7, s * 1.05)
    wheel(-0.6, s * 1.05)
    wheel(-1.85, s * 1.05)
    wheel(-9.6, s * 1.05)
    wheel(-10.85, s * 1.05)
    put(g, new BoxGeometry(0.15, 1.1, 0.15), M.metalDark, -3.2, 0.65, s * 0.9)
  }
  // Trailer: x -11.5 .. 0.8
  put(g, rbox(12.3, 2.9, 2.5, 0.08, 1), M.white, -5.35, 2.75, 0)
  put(g, new BoxGeometry(12.32, 0.35, 2.52), M.red, -5.35, 1.6, 0)
  put(g, new BoxGeometry(10.5, 0.3, 1.0), M.black, -6, 1.15, 0)
  const text = new MeshBasicMaterial({ map: signTex('SKYPORT SPACE', { bg: '#f2f3f7', w: 512, h: 96 }), color: '#ffffff' })
  put(g, new PlaneGeometry(6.4, 1.2), text, -5.6, 3.0, 1.262)
  put(g, new PlaneGeometry(6.4, 1.2).rotateY(Math.PI), text, -5.6, 3.0, -1.262)
  solidLocal(x, z, yaw, 2.3, 2.1, 1.3, 2.6, 2.1, 0)
  solidLocal(x, z, yaw, 6.2, 2.1, 1.3, -5.35, 2.1, 0)
}
// Orange pickup truck, local +x forward.
function pickup(S, M, x, z, yaw) {
  const g = new Group()
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  S.add(g)
  put(g, rbox(5.0, 0.85, 2.0, 0.16, 2), M.orange, 0, 0.92, 0)
  put(g, rbox(2.1, 0.95, 1.9, 0.24, 2), M.orange, 0.45, 1.78, 0)
  const ws = put(g, new BoxGeometry(0.05, 0.7, 1.62), M.glass, 1.47, 1.82, 0)
  ws.rotation.z = 0.35
  for (const s of [-1, 1]) {
    put(g, new BoxGeometry(1.5, 0.55, 0.05), M.glass, 0.4, 1.85, s * 0.955)
    put(g, new BoxGeometry(1.9, 0.45, 0.1), M.orange, -1.55, 1.57, s * 0.95)
    put(g, new BoxGeometry(0.06, 0.18, 0.4), M.lamp, 2.5, 1.05, s * 0.68)
    for (const wx of [1.6, -1.6]) {
      put(g, makeTyre(0.42, 0.32), M.tyre, wx, 0.42, s * 0.95)
      put(g, makeTyre(0.22, 0.34), M.chrome, wx, 0.42, s * 0.95)
    }
  }
  put(g, new BoxGeometry(0.1, 0.45, 2.0), M.orange, -2.45, 1.57, 0)
  put(g, rbox(0.2, 0.3, 2.05, 0.06, 1), M.chrome, 2.55, 0.65, 0)
  put(g, rbox(0.2, 0.3, 2.05, 0.06, 1), M.chrome, -2.55, 0.65, 0)
  solidLocal(x, z, yaw, 2.6, 1.15, 1.05, 0, 1.15, 0)
}
// Portable site office: door + window on its +z face.
function shack(S, M, x, z, yaw) {
  const g = new Group()
  g.position.set(x, 0, z)
  g.rotation.y = yaw
  S.add(g)
  put(g, rbox(6, 2.8, 3, 0.08, 1), M.shack, 0, 1.75, 0)
  put(g, rbox(6.3, 0.18, 3.3, 0.05, 1), M.steel, 0, 3.22, 0)
  put(g, new BoxGeometry(6.04, 0.22, 3.04), M.lavender, 0, 2.95, 0)
  for (const s of [-1, 1]) put(g, new BoxGeometry(6, 0.35, 0.25), M.black, 0, 0.17, s * 1.2)
  put(g, new BoxGeometry(1.0, 2.0, 0.06), M.doorBlue, 1.6, 1.4, 1.52)
  put(g, new BoxGeometry(0.08, 0.08, 0.1), M.chrome, 1.25, 1.4, 1.57)
  put(g, new BoxGeometry(1.4, 0.3, 0.8), M.steel, 1.6, 0.15, 1.95)
  for (const wz of [1.52, -1.52]) {
    put(g, new BoxGeometry(1.6, 1.1, 0.05), M.white, -1.2, 2.0, wz)
    put(g, new BoxGeometry(1.4, 0.9, 0.06), M.glass, -1.2, 2.0, wz)
  }
  put(g, new BoxGeometry(0.5, 0.6, 0.7), M.steel, -3.25, 2.1, 0)
  solidLocal(x, z, yaw, 3.05, 1.6, 1.55, 0, 1.6, 0)
  solidLocal(x, z, yaw, 0.7, 0.15, 0.4, 1.6, 0.15, 1.95)
}
function crateStack(S, M, x, z, layout) {
  const cube = rbox(1.4, 1.4, 1.4, 0.05, 1)
  const bandG = new BoxGeometry(1.43, 0.16, 1.43)
  let maxH = 0
  layout.forEach(([dx, level, dz], i) => {
    const y = 0.7 + level * 1.4
    put(S, cube, i % 2 ? M.crateBrown : M.crateRed, x + dx, y, z + dz)
    put(S, bandG, M.crateBand, x + dx, y - 0.45, z + dz)
    put(S, bandG, M.crateBand, x + dx, y + 0.45, z + dz)
    maxH = Math.max(maxH, (level + 1) * 1.4)
  })
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity
  for (const [dx, , dz] of layout) {
    a = Math.min(a, dx)
    b = Math.max(b, dx)
    c = Math.min(c, dz)
    d = Math.max(d, dz)
  }
  solidBox((b - a) / 2 + 0.7, maxH / 2, (d - c) / 2 + 0.7, x + (a + b) / 2, maxH / 2, z + (c + d) / 2)
}
// Spherical propellant tank on legs.
function tank(S, M, x, z) {
  put(S, new SphereGeometry(4, 18, 12), M.white, x, 7.2, z)
  put(S, ring(4.02, 0.14, 32, 4).rotateX(Math.PI / 2), M.red, x, 7.2, z)
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU
    put(S, pole(0.22, 0, 6.4, 8), M.steel, x + Math.cos(a) * 3.2, 0, z + Math.sin(a) * 3.2)
  }
  put(S, pole(0.35, 0, 3.4, 10), M.steel, x, 0, z)
  solidPole(3.5, 11.2, x, z)
}
// Radar: hut + mast + a dish head that turns (returned for update()).
function radar(scene, S, M, x, z, beaconPts) {
  put(S, rbox(2.6, 2.4, 2.6, 0.08, 1), M.white, x, 1.2, z)
  put(S, new BoxGeometry(0.9, 1.8, 0.06), M.doorBlue, x, 0.9, z + 1.31)
  put(S, pole(0.25, 2.4, 9, 10), M.steel, x, 0, z)
  solidBox(1.3, 1.2, 1.3, x, 1.2, z)
  const head = new Group()
  put(head, new BoxGeometry(1.0, 0.5, 1.0), M.metalDark, 0, 0.1, 0)
  for (const s of [-1, 1]) put(head, new BoxGeometry(0.16, 1.4, 0.3), M.metalDark, s * 0.7, 0.8, 0)
  const dish = new Group()
  dish.position.set(0, 1.4, 0)
  dish.rotation.x = 1.15
  put(dish, lathe([[0.05, -0.75], [0.8, -0.67], [1.6, -0.42], [2.4, 0]], 20), M.radar, 0, 0, 0)
  put(dish, pole(0.05, -0.75, 1.2, 6), M.steel, 0, 0, 0)
  put(dish, new SphereGeometry(0.14, 8, 6), M.red, 0, 1.25, 0)
  head.add(dish)
  const baked = bake(head, false)
  baked.position.set(x, 9.1, z)
  scene.add(baked)
  beaconPts.push([x, 9.0, z + 0.4])
  return baked
}
// Floodlight mast: a lamp head with six lamps aimed at the rocket. Returns the lamp-glow point.
function mast(S, M, x, z, y0, h, beaconPts) {
  put(S, pole(0.22, y0, y0 + h, 10, 0.16), M.steel, x, 0, z)
  put(S, new BoxGeometry(0.9, 0.15, 0.9), M.metalDark, x, y0 + 0.07, z)
  solidPole(0.3, y0 + h, x, z)
  const head = new Group()
  head.position.set(x, y0 + h + 0.4, z)
  head.rotation.order = 'YXZ'
  head.rotation.set(0.38, Math.atan2(PAD.x - x, PAD.z - z), 0)
  put(head, rbox(3.2, 1.9, 0.4, 0.06, 1), M.metalDark, 0, 0, 0)
  const lampG = new CylinderGeometry(0.34, 0.34, 0.1, 12).rotateX(Math.PI / 2)
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) put(head, lampG, M.lamp, (c - 1) * 1.0, (r - 0.5) * 0.9, 0.21)
  S.add(head)
  head.updateMatrixWorld(true)
  beaconPts.push([x, y0 + h + 1.6, z])
  const p = new Vector3(0, 0, 0.9)
  head.localToWorld(p)
  return [p.x, p.y, p.z]
}

// --- The launch pad -----------------------------------------------------------------------------------
function railing(G, M, ax, az, bx, bz, y, collide = true) {
  const len = Math.hypot(bx - ax, bz - az)
  const n = Math.max(1, Math.round(len / 1.6))
  const postG = pole(0.045, y, y + 1.12, 6)
  for (let i = 0; i <= n; i++) {
    const t = i / n
    put(G, postG, M.yellow, ax + (bx - ax) * t, 0, az + (bz - az) * t)
  }
  put(G, tubeGeo(ax, y + 1.1, az, bx, y + 1.1, bz, 0.05), M.yellow, 0, 0, 0)
  put(G, tubeGeo(ax, y + 0.56, az, bx, y + 0.56, bz, 0.035), M.yellow, 0, 0, 0)
  if (collide) solidBox(len / 2, 0.6, 0.07, (ax + bx) / 2, y + 0.6, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax))
}
function buildPad(S, M, beaconPts, floodPts) {
  const y = PAD.y
  // Concrete blocks around the flame hole (x 144..152, z -164..-156) + trench (north to the edge) and the
  // ramp notch (x 146..150) on the south side. Sloped outer sides; convex hull colliders.
  const blocks = [
    [133, 144, -175, -145, { n: 5, s: 2, e: 0, w: 5 }],
    [152, 163, -175, -145, { n: 5, s: 2, e: 5, w: 0 }],
    [144, 146, -156, -145, { n: 0, s: 2, e: 0, w: 0 }],
    [150, 152, -156, -145, { n: 0, s: 2, e: 0, w: 0 }],
    [146, 150, -156, -150, { n: 0, s: 0, e: 0, w: 0 }],
  ]
  for (const [x0, x1, z0, z1, sl] of blocks) {
    const f = frustumGeo(x0, x1, z0, z1, y, sl)
    put(S, f.geo, M.concrete, 0, 0, 0)
    hullCollider(f.hull)
  }
  // Ramp from the walkway (foot z -142) up to the pad top (z -150), in the walkway paving.
  const ramp = wedgeGeo(146, 150, -150, y, WALK.z1, 0)
  put(S, ramp.geo, M.walk, 0, 0, 0)
  hullCollider(ramp.hull)
  // Trench floor (scorched) and the steel flame deflector under the rocket.
  put(S, flatGeo(144, 152, -183, -156, 0.07, 4), M.scorch, 0, 0, 0)
  const defl = wedgeGeo(144.2, 151.8, -156.4, y - 0.6, -168, 0.08)
  put(S, defl.geo, M.metalDark, 0, 0, 0)
  hullCollider(defl.hull)
  // Launch mount: corner pedestals + hold-down arms to the rocket's heat shield.
  for (const [px, pz] of [[144.4, -156.4], [151.6, -156.4], [151.6, -163.6], [144.4, -163.6]]) {
    put(S, rbox(1.1, 1.4, 1.1, 0.06, 1), M.metalDark, px, y + 0.7, pz)
    solidBox(0.55, 0.7, 0.55, px, y + 0.7, pz)
    const k = 2.05 / Math.hypot(px - PAD.x, pz - PAD.z)
    put(S, beamGeo(px, y + 1.3, pz, PAD.x + (px - PAD.x) * k, ROCKET_Y + 1.85, PAD.z + (pz - PAD.z) * k, 0.32), M.metalDark, 0, 0, 0)
  }
  // Hazard stripes: pad rim, hole / trench edges, ramp top.
  const hz = y + 0.015
  const stripes = [
    [133.3, -174.7, 143.7, -174.7], [152.3, -174.7, 162.7, -174.7],
    [133.3, -145.3, 145.7, -145.3], [150.3, -145.3, 162.7, -145.3],
    [133.3, -174.4, 133.3, -145.6], [162.7, -174.4, 162.7, -145.6],
    [143.7, -174.4, 143.7, -155.4], [152.3, -174.4, 152.3, -155.4],
    [144.0, -155.7, 152.0, -155.7], [146.0, -150.3, 150.0, -150.3],
  ]
  for (const [ax, az, bx, bz] of stripes) put(S, stripGeo(ax, az, bx, bz, 0.6, hz), M.hazard, 0, 0, 0)
  // Yellow railings around the hole and trench.
  railing(S, M, 143.85, -175, 143.85, -155.55, y)
  railing(S, M, 152.15, -175, 152.15, -155.55, y)
  railing(S, M, 143.85, -155.55, 152.15, -155.55, y)
  // Floodlight masts on the pad corners.
  for (const [x, z] of [[135, -173.5], [161, -173.5], [161, -147], [135, -147]]) floodPts.push(mast(S, M, x, z, y, 15, beaconPts))
}

// --- Launch tower + crew access arm + elevator ----------------------------------------------------------
function buildTower(T, M, beaconPts) {
  const { x0, x1, z0, z1, top } = TOWER
  const yb = PAD.y
  const H = top - yb
  const N = 12
  const dy = H / N
  const corners = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] // NW, NE, SE, SW
  for (const [x, z] of corners) {
    put(T, new BoxGeometry(0.7, H, 0.7), M.towerRed, x, yb + H / 2, z)
    solidBox(0.38, H / 2, 0.38, x, yb + H / 2, z)
  }
  const armLevel = Math.ceil((ARM_Y - yb) / dy) // first girder level above the arm deck
  for (let i = 1; i <= N; i++) {
    const yy = yb + i * dy
    for (let f = 0; f < 4; f++) {
      const [ax, az] = corners[f]
      const [bx, bz] = corners[(f + 1) % 4]
      const east = f === 1
      const south = f === 2
      if (!(east && i === armLevel)) put(T, beamGeo(ax, yy, az, bx, yy, bz, 0.42), M.towerRed, 0, 0, 0)
      if ((south && i === 1) || (east && (i === armLevel || i === armLevel + 1))) continue
      put(T, beamGeo(ax, yy - dy, az, bx, yy, bz, 0.2), M.towerGrey, 0, 0, 0)
      put(T, beamGeo(bx, yy - dy, bz, ax, yy, az, 0.2), M.towerGrey, 0, 0, 0)
    }
  }
  // Decorative service platforms (north half) + the full top deck.
  for (const i of [3, 6]) put(T, new BoxGeometry(x1 - x0, 0.18, 6.6), M.grate, (x0 + x1) / 2, yb + i * dy - 0.3, z0 + 3.4)
  put(T, new BoxGeometry(x1 - x0 + 0.6, 0.3, z1 - z0 + 0.6), M.grate, (x0 + x1) / 2, top + 0.15, (z0 + z1) / 2)
  solidBox((x1 - x0) / 2 + 0.3, 0.15, (z1 - z0) / 2 + 0.3, (x0 + x1) / 2, top + 0.15, (z0 + z1) / 2)

  // Elevator shaft: guide rails, cage panels (west, north full height; east up to the arm deck).
  const sx0 = LIFT.x - LIFT.half - 0.2, sx1 = LIFT.x + LIFT.half + 0.2
  const sz0 = LIFT.z - LIFT.half - 0.1, sz1 = LIFT.z + LIFT.half + 0.05
  const shaftTop = ARM_Y + 3.1
  for (const [x, z] of [[sx0, sz0], [sx1, sz0], [sx0, sz1], [sx1, sz1]]) put(T, new BoxGeometry(0.14, shaftTop - yb, 0.14), M.towerGrey, x, (yb + shaftTop) / 2, z)
  put(T, panelGeo(sx0, sz0, sx1, sz0, yb, shaftTop), M.fence, 0, 0, 0)
  put(T, panelGeo(sx0, sz0, sx0, sz1, yb, shaftTop), M.fence, 0, 0, 0)
  put(T, panelGeo(sx1, sz0, sx1, sz1, yb, ARM_Y), M.fence, 0, 0, 0)
  const shH = (shaftTop - yb) / 2
  solidBox(0.06, shH, (sz1 - sz0) / 2, sx0, yb + shH, (sz0 + sz1) / 2)
  solidBox((sx1 - sx0) / 2, shH, 0.06, (sx0 + sx1) / 2, yb + shH, sz0)
  solidBox(0.06, (ARM_Y - 0.05 - yb) / 2, (sz1 - sz0) / 2, sx1, (yb + ARM_Y - 0.05) / 2, (sz0 + sz1) / 2)
  put(T, rbox(sx1 - sx0 + 0.5, 1.6, sz1 - sz0 + 0.5, 0.08, 1), M.metalDark, LIFT.x, shaftTop + 0.8, LIFT.z)
  // Ground door frame (south) + CREW LIFT sign.
  for (const s of [-1, 1]) put(T, new BoxGeometry(0.22, 3.0, 0.22), M.yellow, LIFT.x + s * (LIFT.half + 0.15), yb + 1.5, sz1 + 0.08)
  put(T, new BoxGeometry(sx1 - sx0 + 0.3, 0.25, 0.25), M.yellow, LIFT.x, yb + 3.05, sz1 + 0.08)
  const liftSign = new MeshBasicMaterial({ map: signTex('CREW LIFT', { bg: '#c8352f', w: 512, h: 128 }) })
  put(T, new PlaneGeometry(2.8, 0.7), liftSign, LIFT.x, yb + 3.7, sz1 + 0.12)

  // Arm deck: a U around the shaft (open to the south), rails, colliders.
  const dT = 0.2
  const deck = (ax, bx, az, bz) => {
    put(T, new BoxGeometry(bx - ax, dT, bz - az), M.grate, (ax + bx) / 2, ARM_Y - dT / 2, (az + bz) / 2)
    solidBox((bx - ax) / 2, dT / 2, (bz - az) / 2, (ax + bx) / 2, ARM_Y - dT / 2, (az + bz) / 2)
  }
  deck(x0, x1, z0, sz0 - 0.06)
  deck(sx1 + 0.06, x1, sz0 - 0.06, z1)
  deck(x0, sx0 - 0.06, sz0 - 0.06, z1)
  railing(T, M, x0 + 0.1, z0 + 0.1, x0 + 0.1, z1 - 0.1, ARM_Y)
  railing(T, M, x0 + 0.1, z0 + 0.1, x1 - 0.1, z0 + 0.1, ARM_Y)
  railing(T, M, x0 + 0.1, z1 - 0.1, sx0 - 0.06, z1 - 0.1, ARM_Y)
  railing(T, M, sx1 + 0.06, z1 - 0.1, x1 - 0.1, z1 - 0.1, ARM_Y)
  railing(T, M, sx0, sz1 + 0.05, sx1, sz1 + 0.05, ARM_Y) // the car's south side at the top
  railing(T, M, x1 - 0.1, z0 + 0.1, x1 - 0.1, ARM.z - 1.15, ARM_Y)
  railing(T, M, x1 - 0.1, ARM.z + 1.15, x1 - 0.1, z1 - 0.1, ARM_Y)

  // Crew access arm to the capsule hatch: grating floor, red truss, rails, canopy, white room.
  const amx = (ARM.x0 + ARM.x1) / 2
  const alen = ARM.x1 - ARM.x0
  put(T, new BoxGeometry(alen, 0.22, 2.3), M.grate, amx, ARM_Y - 0.11, ARM.z)
  solidBox(alen / 2, 0.11, 1.15, amx, ARM_Y - 0.11, ARM.z)
  for (const s of [-1, 1]) {
    put(T, beamGeo(ARM.x0, ARM_Y - 0.3, ARM.z + s * 1.1, ARM.x1, ARM_Y - 0.3, ARM.z + s * 1.1, 0.24), M.towerRed, 0, 0, 0)
    put(T, beamGeo(ARM.x0, ARM_Y - 2.8, ARM.z + s * 1.1, ARM.x1 - 0.4, ARM_Y - 0.35, ARM.z + s * 1.1, 0.2), M.towerRed, 0, 0, 0)
    railing(T, M, ARM.x0, ARM.z + s * 1.15, ARM.x1 - 0.15, ARM.z + s * 1.15, ARM_Y)
    put(T, new BoxGeometry(1.3, 2.6, 0.08), M.white, ARM.x1 - 0.65, ARM_Y + 1.3, ARM.z + s * 1.3)
    for (const ax of [ARM.x0 + 0.1, ARM.x1 - 1.3]) put(T, new BoxGeometry(0.1, 2.6, 0.1), M.steel, ax, ARM_Y + 1.3, ARM.z + s * 1.25)
  }
  put(T, rbox(alen + 0.3, 0.14, 2.8, 0.04, 1), M.white, amx, ARM_Y + 2.66, ARM.z)
  put(T, new BoxGeometry(alen + 0.3, 0.18, 2.82), M.red, amx, ARM_Y + 2.5, ARM.z)

  // Umbilical hoses to the rocket (above the boosters), vent pipes up the north face.
  for (const yy of [ROCKET_Y + 24, ROCKET_Y + 30]) {
    const pts = [new Vector3(x1, yy, ARM.z + 0.9), new Vector3((x1 + 146.1) / 2, yy - 0.7, ARM.z + 0.7), new Vector3(146.1, yy - 0.3, ARM.z + 0.5)]
    put(T, new TubeGeometry(new CatmullRomCurve3(pts), 10, 0.13, 6), M.black, 0, 0, 0)
    put(T, new BoxGeometry(0.5, 0.5, 0.5), M.metalDark, x1 + 0.2, yy, ARM.z + 0.9)
  }
  const ventTop = ROCKET_Y + 30.9
  for (const dx of [0.5, 1.0]) {
    put(T, pole(0.16, yb, ventTop, 8), M.white, x1 - dx, 0, z0 - 0.45)
    put(T, tubeGeo(x1 - dx, ventTop - 0.1, z0 - 0.45, x1 - dx, ventTop + 0.25, z0 - 1.1, 0.16, 8), M.white, 0, 0, 0)
  }
  // Hammerhead crane on top, lightning mast, beacons.
  put(T, beamGeo(x0 - 4, top + 1.2, -157.5, 152, top + 1.2, -157.5, 0.7), M.towerRed, 0, 0, 0)
  put(T, rbox(2.4, 1.6, 1.6, 0.06, 1), M.metalDark, x0 - 3, top + 0.4, -157.5)
  put(T, pole(0.04, top - 4, top + 0.9, 4), M.black, 151.2, 0, -157.5)
  put(T, new BoxGeometry(0.5, 0.4, 0.5), M.yellow, 151.2, top - 4.2, -157.5)
  put(T, pole(0.18, top + 0.3, top + 7, 8, 0.08), M.steel, 140, 0, -157.5)
  beaconPts.push([140, top + 7.3, -157.5])
  for (const [x, z] of corners) beaconPts.push([x, top + 0.75, z])
  beaconPts.push([152, top + 1.75, -157.5])
  return { vent: [x1 - 0.75, ventTop + 0.3, z0 - 1.2] }
}

function makeLiftCar(M) {
  const g = new Group()
  const w = LIFT.half * 2
  put(g, rbox(w, 0.18, w, 0.04, 1), M.metalDark, 0, -0.07, 0)
  put(g, rbox(w, 0.14, w, 0.04, 1), M.yellow, 0, 2.78, 0)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(g, new BoxGeometry(0.12, 2.72, 0.12), M.yellow, x * (LIFT.half - 0.06), 1.38, z * (LIFT.half - 0.06))
  put(g, panelGeo(-LIFT.half, -LIFT.half + 0.02, LIFT.half, -LIFT.half + 0.02, 0.05, 2.72, 0.8), M.fence, 0, 0, 0)
  put(g, panelGeo(-LIFT.half + 0.02, -LIFT.half, -LIFT.half + 0.02, LIFT.half, 0.05, 2.72, 0.8), M.fence, 0, 0, 0)
  put(g, new BoxGeometry(w, 0.08, 0.08), M.yellow, 0, 1.05, -LIFT.half + 0.06)
  put(g, new BoxGeometry(0.08, 0.08, w), M.yellow, -LIFT.half + 0.06, 1.05, 0)
  put(g, new BoxGeometry(1.6, 0.05, 0.22), M.liftLamp, 0, 2.68, 0)
  put(g, new BoxGeometry(0.08, 0.6, 0.35), M.metalDark, -LIFT.half + 0.1, 1.3, 0.6)
  put(g, new BoxGeometry(0.03, 0.12, 0.12), M.red, -LIFT.half + 0.15, 1.4, 0.6)
  const car = bake(g, false)
  car.name = 'liftCar'
  return car
}

// --- Countdown board ----------------------------------------------------------------------------------
function makeBoard(S, M) {
  const c = makeCanvas(512, 256)
  const ctx = c.getContext('2d')
  const bg = makeCanvas(512, 256)
  const b = bg.getContext('2d')
  b.fillStyle = '#07060d'
  b.fillRect(0, 0, 512, 256)
  b.fillStyle = '#17131f'
  for (let y = 2; y < 256; y += 6) for (let x = 2; x < 512; x += 6) b.fillRect(x, y, 3, 3)
  const mask = makeCanvas(512, 256)
  const m = mask.getContext('2d')
  m.fillStyle = 'rgba(7,6,13,0.55)'
  for (let y = 0; y < 256; y += 6) m.fillRect(0, y, 512, 2)
  for (let x = 0; x < 512; x += 6) m.fillRect(x, 0, 2, 256)
  const tex = srgbTex(c)
  let l1 = ''
  let l2 = ''
  const fit = (text, px, maxW) => {
    ctx.font = `700 ${px}px ${FONT}`
    const w = ctx.measureText(text).width
    if (w > maxW) ctx.font = `700 ${Math.floor((px * maxW) / w)}px ${FONT}`
  }
  const draw = () => {
    ctx.drawImage(bg, 0, 0)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowBlur = 16
    ctx.shadowColor = '#ff8a1a'
    fit(l1, 64, 470)
    ctx.fillStyle = '#ffc23d'
    ctx.fillText(l1, 256, 66)
    ctx.shadowColor = '#ff2a10'
    fit(l2, 124, 480)
    ctx.fillStyle = '#ff4a2e'
    ctx.fillText(l2, 256, 176)
    ctx.shadowBlur = 0
    ctx.drawImage(mask, 0, 0)
    tex.needsUpdate = true
  }
  fontReady.then(draw)

  const g = new Group()
  g.position.set(BOARD.x, 0, BOARD.z)
  g.rotation.y = BOARD.yaw
  S.add(g)
  for (const s of [-1, 1]) {
    put(g, new BoxGeometry(0.5, 7.2, 0.5), M.steel, s * 3.8, 3.6, 0)
    put(g, new BoxGeometry(1.2, 0.2, 1.2), M.metalDark, s * 3.8, 0.1, 0)
    solidLocal(BOARD.x, BOARD.z, BOARD.yaw, 0.35, 3.6, 0.35, s * 3.8, 3.6, 0)
  }
  put(g, rbox(10.6, 5.0, 0.6, 0.12, 2), M.black, 0, 9.4, 0)
  put(g, new BoxGeometry(10.62, 0.7, 0.62), M.red, 0, 12.2, 0)
  const head = new MeshBasicMaterial({ map: signTex('LAUNCH COUNTDOWN', { bg: '#e0262b', w: 512, h: 48 }) })
  put(g, new PlaneGeometry(9.6, 0.62), head, 0, 12.2, 0.32)
  const screen = neon('#ffffff', 1.6, { map: tex })
  put(g, new PlaneGeometry(9.8, 4.4), screen, 0, 9.35, 0.31)
  const board = {
    set(a, bb) {
      const s1 = a == null ? '' : String(a)
      const s2 = bb == null ? '' : String(bb)
      if (s1 === l1 && s2 === l2) return
      l1 = s1
      l2 = s2
      draw()
    },
    texture: tex,
    pos: { x: BOARD.x, y: 9.35, z: BOARD.z },
  }
  board.set('T-MINUS', '10:00')
  return board
}

// Additive glow sprites (one draw call per set).
function glowPoints(pts, color, size, opacity) {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pts.flat(), 3))
  if (!dotTex) dotTex = srgbTex(paintSoftDot(64))
  const mat = new PointsMaterial({ map: dotTex, color, size, sizeAttenuation: true, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, toneMapped: false })
  const p = new Points(g, mat)
  p.frustumCulled = false
  return p
}

// --- Build everything ---------------------------------------------------------------------------------
export function buildLaunchSite(scene, { fx } = {}) {
  const M = siteMats()
  const S = new Group() // static site (no shadow casting)
  const T = new Group() // launch tower (casts shadows)
  const beaconPts = []
  const floodPts = []

  buildGround(S, M)
  buildMountains(S, M)
  buildBoulders(scene, M)
  buildPowerLine(scene, S, M, beaconPts)
  buildFence(S, M)
  buildBarricades(scene, M)
  buildGantry(S, M)
  buildPad(S, M, beaconPts, floodPts)
  const tw = buildTower(T, M, beaconPts)

  // Vehicles and site props inside the fence.
  semiTruck(S, M, 166, -194, 0)
  pickup(S, M, 117, -172, 0.3)
  shack(S, M, 113.5, -149, Math.PI / 2)
  crateStack(S, M, 117.5, -140, [[0, 0, 0], [1.45, 0, 0], [0.72, 1, 0], [0, 0, 1.45]])
  crateStack(S, M, 108.5, -145, [[0, 0, 0], [0, 1, 0], [1.45, 0, 0.2]])
  tank(S, M, 118, -196)
  tank(S, M, 131, -197)
  const radarHead = radar(scene, S, M, 184, -126, beaconPts)
  const board = makeBoard(S, M)

  const site = bake(S, false)
  site.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  site.name = 'launchSite'
  scene.add(site)
  const tower = bake(T, true)
  tower.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  tower.name = 'launchTower'
  scene.add(tower)

  // The hero rocket on the pad + colliders (kept so a launch can remove them).
  const rocket = makeRocket()
  rocket.root.position.set(PAD.x, ROCKET_Y, PAD.z)
  scene.add(rocket.root)
  const rocketColliders = [addFixed(RAPIER.ColliderDesc.cylinder(21, 2.05), { x: PAD.x, y: ROCKET_Y + 21, z: PAD.z })]
  for (const s of [-1, 1]) rocketColliders.push(addFixed(RAPIER.ColliderDesc.cylinder(9.4, 0.95), { x: PAD.x + s * 2.95, y: ROCKET_Y + 9.4, z: PAD.z }))

  // Elevator: the car + a kinematic floor that rides with it (covers the shaft hole at the top).
  const car = makeLiftCar(M)
  car.position.set(LIFT.x, PAD.y, LIFT.z)
  scene.add(car)
  const liftAt = { x: LIFT.x, y: PAD.y - 0.1, z: LIFT.z }
  let liftBody = null
  if (world) {
    liftBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(liftAt.x, liftAt.y, liftAt.z))
    world.createCollider(RAPIER.ColliderDesc.cuboid(LIFT.half - 0.05, 0.1, LIFT.half - 0.05).setFriction(0.8), liftBody)
  }
  let liftK = 0
  const elevator = {
    car,
    doorPos: { x: LIFT.x, y: PAD.y, z: LIFT.z + LIFT.half + 1.9 }, // outside the south door, on the pad
    topPos: { x: LIFT.x, y: ARM_Y, z: LIFT.z }, // car floor centre at the top
    arm: {
      y: ARM_Y,
      path: [{ x: LIFT.x + 2.5, z: LIFT.z }, { x: LIFT.x + 2.5, z: ARM.z }, { x: ARM.x1 - 0.2, z: ARM.z }], // car (exit east) -> hatch
      hatch: { x: ARM.x1, y: ARM_Y, z: ARM.z },
    },
    get k() {
      return liftK
    },
    setLift(k) {
      liftK = k > 1 ? 1 : k > 0 ? k : 0
      const y = PAD.y + (ARM_Y - PAD.y) * liftK
      car.position.y = y
      liftAt.y = y - 0.1
      if (liftBody) liftBody.setNextKinematicTranslation(liftAt)
    },
  }

  // Beacons (blink) and floodlight glows (pulse).
  const bg = new Group()
  const beaconMat = neon('#ff2a2a', 4)
  const bGeo = new SphereGeometry(0.32, 10, 8)
  for (const [x, y, z] of beaconPts) put(bg, bGeo, beaconMat, x, y, z, false)
  const beacons = bake(bg, false)
  scene.add(beacons)
  const beaconHalo = glowPoints(beaconPts, '#ff3b30', 5, 0.9)
  scene.add(beaconHalo)
  const floodHalo = glowPoints(floodPts, '#fff0c0', 9, 0.6)
  scene.add(floodHalo)

  // The boarding walkway centre line, gate hall door -> ramp -> elevator door.
  const walkway = [
    { x: WALK.x, y: 0.2, z: -64.5 },
    { x: WALK.x, y: 0.2, z: WALK.slabZ },
    { x: WALK.x, y: 0, z: -100 },
    { x: WALK.x, y: 0, z: WALK.z1 },
    { x: WALK.x, y: PAD.y, z: -150.6 },
    { x: 144, y: PAD.y, z: -150.6 },
    { x: elevator.doorPos.x, y: PAD.y, z: elevator.doorPos.z },
  ]

  // Steam vents: base of the rocket, the trench mouth, the tower vent pipes.
  const STEAM = { count: 6, color: '#ffffff', size: 1.3, grow: 3.2, spread: 0.8, up: 1.3, speed: 0.6, life: 3.0, alpha: 0.42, drag: 1.2, grav: -0.15 }
  const STEAM_BIG = { count: 10, color: '#f4f4f8', size: 2.2, grow: 3.0, spread: 2.0, up: 1.6, speed: 1.2, life: 3.6, alpha: 0.38, drag: 1.0, grav: -0.12 }
  const vents = [
    [PAD.x - 2.6, ROCKET_Y + 0.8, PAD.z + 2.4, STEAM],
    [PAD.x + 2.6, ROCKET_Y + 0.8, PAD.z - 2.4, STEAM],
    [tw.vent[0], tw.vent[1], tw.vent[2], STEAM],
    [PAD.x, 1.4, -178, STEAM_BIG],
    [PAD.x + 2.2, ROCKET_Y + 25.5, PAD.z, STEAM],
    [PAD.x - 2.6, ROCKET_Y + 0.8, PAD.z - 2.4, STEAM],
    [tw.vent[0], tw.vent[1], tw.vent[2], STEAM],
  ]
  let steamT = 1
  let steamI = 0

  function update(dt, t) {
    rocket.update(dt, t)
    if (fx) {
      steamT -= dt
      if (steamT <= 0) {
        const v = vents[steamI % vents.length]
        fx.puff(v[0], v[1], v[2], v[3])
        steamI++
        steamT = 0.9 + ((steamI * 0.618) % 1) * 1.8
      }
    }
    const on = t % 1.4 < 0.32
    beacons.visible = on
    beaconHalo.visible = on
    floodHalo.material.opacity = 0.5 + 0.16 * Math.sin(t * 2.1)
    radarHead.rotation.y += dt * 0.7
  }

  return {
    rocket,
    rocketColliders,
    pad: { x: PAD.x, y: PAD.y, z: PAD.z },
    elevator,
    board,
    walkway,
    tower,
    update,
  }
}
