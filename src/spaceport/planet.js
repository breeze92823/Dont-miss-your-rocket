// The landing site: a SMALL ROUND WORLD you walk around on after the rocket lands. A sphere of radius
// desc.radius (95-125 m) sits under P so its top touches y = 0 at P; the player walks the top cap with
// normal downward gravity (ball collider for the ground, an invisible ring fence at FENCE from the top).
// At the top: the landing pad (spawn), the landed rocket with its ramp and the WELCOME sign. Around it
// every planet scatters its own `features` (seeded by planet id, oriented to the surface normal), paints
// its `ground` style, its sky (desc.sky) and runs one weather particle system re-shaped per `weather`.
// Static props are baked per material (bake.js); repeated moving things are instanced.
// Frame: P = (-400, 0, 900); local +Z from P is "in front" at spawn (yaw 0 faces +Z): the sign stands at
// P + (0, 0, 13) facing the pad, the rocket at P + (-14, 0, -1) with its ramp coming down toward the pad.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
  BackSide,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { std, neon, glow, fontReady } from '../propkit.js'
import { rbox, lathe } from '../detail.js'
import { bake } from '../bake.js'
import { RAPIER, world, removeBody } from '../physics.js'
import { mulberry32, paintSoftDot, paintSparkle } from '../textures.js'
import { rarityOf } from './planets.js'

const TAU = Math.PI * 2
// Far from everything else (> the 1200 m camera far plane), so the desert never shows under the little world.
export const PLANET_ORIGIN = { x: -400, y: 0, z: 4200 }
const P = new Vector3(PLANET_ORIGIN.x, PLANET_ORIGIN.y, PLANET_ORIGIN.z)
const UP = new Vector3(0, 1, 0)
const CLEAR = 21 // m of arc around the top kept free for the pad, rocket and sign
const FENCE = (55 * Math.PI) / 180 // walkable cap (angle from the top)
const SUN = new Vector3(-0.55, 0.5, -0.67).normalize()
const MAXW = 800 // weather particles

// --- Small math helpers ---------------------------------------------------------------------------------
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
function vnoise(x, y, z) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  let u = x - xi
  let v = y - yi
  let w = z - zi
  u = u * u * (3 - 2 * u)
  v = v * v * (3 - 2 * v)
  w = w * w * (3 - 2 * w)
  const l = (a, b, t) => a + (b - a) * t
  const x00 = l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u)
  const x10 = l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u)
  const x01 = l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u)
  const x11 = l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u)
  return l(l(x00, x10, v), l(x01, x11, v), w)
}
const fbm3 = (x, y, z) => (vnoise(x, y, z) * 0.5 + vnoise(x * 2.03, y * 2.03, z * 2.03) * 0.25 + vnoise(x * 4.1, y * 4.1, z * 4.1) * 0.125) / 0.875
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
function seedOf(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}
const _ca = new Color()
const _cb = new Color()
function mixHex(a, b, t) {
  return '#' + _ca.set(a).lerp(_cb.set(b), t).getHexString()
}
function canvas(w, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
function tex(c) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

// --- Shared (lazy, kept across builds) ------------------------------------------------------------------
let S = null
function rockGeo(seed) {
  const g = new DodecahedronGeometry(1, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const j = 0.75 + 0.5 * hash3(Math.round(x * 100) + seed, Math.round(y * 100), Math.round(z * 100))
    p.setXYZ(i, x * j, y * j * 0.85, z * j)
  }
  g.computeVertexNormals()
  return g
}
function starGeo() {
  const s = new Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 ? 0.45 : 1
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  const g = new ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false })
  g.translate(0, 0, -0.15)
  return g
}
function hueColors(geo, radial) {
  const p = geo.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new Color()
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, radial(Math.hypot(p.getX(i), p.getY(i)))))
    c.setHSL((1 - t) * 0.78, 0.95, 0.56)
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new Float32BufferAttribute(col, 3))
  return geo
}
// Non-indexed geometry, one shaded colour per face (sky bodies are unlit: the light is baked in).
function shadeFaces(g, colorAt) {
  const p = g.attributes.position
  const col = new Float32Array(p.count * 3)
  const c = new Color()
  const n = new Vector3()
  for (let f = 0; f < p.count; f += 3) {
    n.set(0, 0, 0)
    for (let k = 0; k < 3; k++) n.x += p.getX(f + k), n.y += p.getY(f + k), n.z += p.getZ(f + k)
    n.normalize()
    colorAt(n, c)
    c.multiplyScalar(0.28 + 0.85 * Math.max(0, n.dot(SUN)))
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f + k) * 3)
  }
  for (const a of Object.keys(g.attributes)) if (a !== 'position') g.deleteAttribute(a)
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  return g
}
function earthGeo() {
  const g = shadeFaces(new IcosahedronGeometry(1, 4), (n, c) => {
    const h = fbm3(n.x * 2.2 + 5, n.y * 2.2, n.z * 2.2)
    if (Math.abs(n.y) > 0.86) c.set('#ffffff')
    else if (h < 0.5) c.set('#1560c0').lerp(_cb.set('#2a8cf0'), h / 0.5)
    else if (h < 0.53) c.set('#e8d27a')
    else c.set('#3cc84e').lerp(_cb.set('#2a8a3a'), smooth(0.55, 0.75, fbm3(n.x * 6, n.y * 6 + 3, n.z * 6)))
  })
  // chunky cloud faces on a slightly bigger shell
  const cl = new IcosahedronGeometry(1.05, 3)
  const p = cl.attributes.position
  const keep = []
  for (let f = 0; f < p.count; f += 3) {
    const x = (p.getX(f) + p.getX(f + 1) + p.getX(f + 2)) / 3
    const y = (p.getY(f) + p.getY(f + 1) + p.getY(f + 2)) / 3
    const z = (p.getZ(f) + p.getZ(f + 1) + p.getZ(f + 2)) / 3
    if (fbm3(x * 3 + 20, y * 3, z * 3) > 0.57) for (let k = 0; k < 3; k++) keep.push(p.getX(f + k), p.getY(f + k), p.getZ(f + k))
  }
  const clouds = new BufferGeometry()
  clouds.setAttribute('position', new Float32BufferAttribute(keep, 3))
  shadeFaces(clouds, (n, c) => c.set('#ffffff'))
  const out = mergeGeometries([g, clouds])
  g.dispose()
  clouds.dispose()
  cl.dispose()
  return out
}
function paintRing() {
  const c = canvas(64)
  const x = c.getContext('2d')
  x.fillStyle = 'rgba(255,255,255,0.14)'
  x.beginPath()
  x.arc(32, 32, 27, 0, TAU)
  x.fill()
  x.strokeStyle = 'rgba(255,255,255,0.95)'
  x.lineWidth = 4
  x.stroke()
  x.fillStyle = '#ffffff'
  x.beginPath()
  x.arc(22, 21, 5, 0, TAU)
  x.fill()
  return c
}
function paintCoin() {
  const c = canvas(64)
  const x = c.getContext('2d')
  const g = x.createRadialGradient(26, 24, 2, 32, 32, 30)
  g.addColorStop(0, '#fff6b0')
  g.addColorStop(1, '#ffb400')
  x.fillStyle = g
  x.beginPath()
  x.arc(32, 32, 29, 0, TAU)
  x.fill()
  x.strokeStyle = '#c07a00'
  x.lineWidth = 4
  x.stroke()
  x.beginPath()
  x.arc(32, 32, 18, 0, TAU)
  x.lineWidth = 3
  x.strokeStyle = 'rgba(192,122,0,0.7)'
  x.stroke()
  return c
}
function paintSquare() {
  const c = canvas(32)
  const x = c.getContext('2d')
  x.fillStyle = 'rgba(255,255,255,0.25)'
  x.fillRect(4, 4, 24, 24)
  x.fillStyle = '#ffffff'
  x.fillRect(9, 9, 14, 14)
  return c
}
function paintLeaf() {
  const c = canvas(64)
  const x = c.getContext('2d')
  x.fillStyle = '#ffffff'
  x.beginPath()
  x.ellipse(32, 32, 13, 28, 0, 0, TAU)
  x.fill()
  x.strokeStyle = 'rgba(0,0,0,0.3)'
  x.lineWidth = 2
  x.beginPath()
  x.moveTo(32, 6)
  x.lineTo(32, 58)
  x.stroke()
  return c
}
function paintSpiral() {
  const n = 128
  const c = canvas(n)
  const x = c.getContext('2d')
  const img = x.createImageData(n, n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const dx = i / n - 0.5
      const dy = j / n - 0.5
      const r = Math.hypot(dx, dy) * 2
      const a = Math.atan2(dy, dx)
      const v = 0.5 + 0.5 * Math.sin(a * 3 + r * 14)
      const al = r > 1 ? 0 : (v * 0.8 + (1 - r) * 0.5) * smooth(1, 0.8, r)
      const k = (j * n + i) * 4
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255
      img.data[k + 3] = Math.min(255, al * 255)
    }
  x.putImageData(img, 0, 0)
  return c
}
function paintBands() {
  const c = canvas(256, 4)
  const x = c.getContext('2d')
  for (let i = 0; i < 256; i++) {
    let a = 0.25 + 0.6 * vnoise(i * 0.08, 3.3, 1.1)
    if (i > 95 && i < 108) a *= 0.12
    a *= smooth(0, 10, i) * smooth(256, 240, i)
    x.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`
    x.fillRect(i, 0, 1, 4)
  }
  return c
}
function makeShared() {
  const ringGeo = new RingGeometry(1, 1.75, 96, 1)
  const rp = ringGeo.attributes.position
  for (let i = 0; i < rp.count; i++) ringGeo.attributes.uv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - 1) / 0.75, 0.5)
  const arc1 = hueColors(new RingGeometry(0.86, 1, 48, 4, 0, Math.PI), (d) => (d - 0.86) / 0.14)
  const arc2 = arc1.clone()
  arc1.applyMatrix4(new Matrix4().makeScale(230, 230, 230)).translate(30, -50, 280)
  arc2.applyMatrix4(new Matrix4().makeScale(150, 150, 150)).rotateY(1.2).translate(-250, -30, 80)
  const skyArcs = mergeGeometries([arc1, arc2])
  arc1.dispose()
  arc2.dispose()
  return {
    box: new BoxGeometry(1, 1, 1),
    cyl: new CylinderGeometry(1, 1, 1, 10),
    cyl6: new CylinderGeometry(1, 1, 1, 6),
    cone: new ConeGeometry(1, 1, 8),
    cone5: new ConeGeometry(1, 1, 5),
    pyr: new ConeGeometry(1, 1, 4),
    sph: new SphereGeometry(1, 12, 8),
    hemi: new SphereGeometry(1, 16, 7, 0, TAU, 0, Math.PI / 2),
    ico: new IcosahedronGeometry(1, 0),
    oct: new OctahedronGeometry(1, 0),
    rocks: [rockGeo(1), rockGeo(7), rockGeo(13)],
    star: starGeo(),
    dish: lathe([[0.05, 0], [0.6, 0.04], [1.2, 0.18], [1.7, 0.42], [2.1, 0.72]], 16),
    volc: lathe([[12, 0], [10.5, 1.6], [7, 5.5], [3.6, 9], [2.8, 8.6], [0, 8.4]], 9),
    gum: lathe([[0, 0], [0.7, 0], [0.74, 0.3], [0.58, 0.75], [0.28, 0.97], [0, 1]], 10),
    rocket: lathe([[0, 2], [2, 2], [2.35, 2.6], [2.45, 4], [2.45, 11], [2.25, 12.6], [1.7, 14.2], [0.9, 15.4], [0.35, 16], [0, 16.1]], 18),
    board: rbox(10, 4.8, 0.4, 0.25, 2),
    boardTrim: rbox(10.5, 5.3, 0.3, 0.3, 2),
    plane: new PlaneGeometry(1, 1),
    rainbowArch: hueColors(new TorusGeometry(1, 0.2, 10, 28, Math.PI), (d) => (d - 0.8) / 0.4),
    coin: new CylinderGeometry(0.55, 0.55, 0.12, 16).rotateX(Math.PI / 2),
    ring: ringGeo,
    skyArcs,
    earth: earthGeo(),
    tor: new Map(),
    htor: new Map(),
    tex: {
      dot: tex(paintSoftDot(64)),
      sparkle: tex(paintSparkle(64)),
      ring: tex(paintRing()),
      coin: tex(paintCoin()),
      square: tex(paintSquare()),
      leaf: tex(paintLeaf()),
      spiral: tex(paintSpiral()),
      bands: tex(paintBands()),
    },
  }
}
function tor(tube) {
  let g = S.tor.get(tube)
  if (!g) S.tor.set(tube, (g = new TorusGeometry(1, tube, 6, 24)))
  return g
}
function htor(tube) {
  let g = S.htor.get(tube)
  if (!g) S.htor.set(tube, (g = new TorusGeometry(1, tube, 6, 14, Math.PI)))
  return g
}

// --- Shaders ---------------------------------------------------------------------------------------------
const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`
const skyFrag = /* glsl */ `
uniform vec3 uTop, uHor, uSunDir, uSun2Dir, uSunCol;
uniform float uStars, uSun2, uTime, uFlash;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHor, uTop, smoothstep(-0.05, 0.65, h));
  col = mix(col, uHor * 0.55, smoothstep(0.0, -0.45, h));
  if (uStars > 0.001) {
    vec3 p = d * 140.0;
    vec3 c = floor(p);
    vec3 f = fract(p) - 0.5;
    float r = hash(c);
    if (r > 0.86) {
      vec3 o = vec3(hash(c + 1.7), hash(c + 3.1), hash(c + 5.3)) - 0.5;
      float b = smoothstep(0.17, 0.0, length(f - o * 0.6)) * (0.6 + 0.4 * sin(uTime * (1.5 + r * 3.0) + r * 40.0));
      col += vec3(b) * uStars * smoothstep(-0.15, 0.25, h) * (0.6 + 0.8 * hash(c + 9.0));
    }
  }
  float s = max(dot(d, uSunDir), 0.0);
  col += uSunCol * (pow(s, 700.0) * 4.0 + pow(s, 16.0) * 0.22);
  float s2 = max(dot(d, uSun2Dir), 0.0);
  col += uSunCol * uSun2 * (pow(s2, 1100.0) * 4.0 + pow(s2, 28.0) * 0.18);
  col += vec3(0.8, 0.85, 1.0) * uFlash * 0.7;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const wxVert = /* glsl */ `
attribute vec4 aSeed;
attribute vec4 aSeed2;
uniform float uTime, uSize, uBox, uBoxH, uHOff, uStretch, uSpin, uFlip, uTw, uSway, uR, uTornado;
uniform vec3 uVel, uVar, uShift, uCenter, uUp, uT1, uT2, uO, uC1, uC2, uC3, uTor;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  vUv = uv;
  float t = uTime;
  vec3 vel = uVel + (aSeed2.xyz - 0.5) * uVar;
  vec3 wp;
  float a = 1.0;
  if (uTornado > 0.5 && aSeed.w < 0.55) {
    float hh = fract(aSeed.y + t * (0.12 + aSeed.z * 0.1));
    float ang = aSeed.x * 6.2832 + t * (2.0 + aSeed.z * 2.0);
    float rad = 0.6 + hh * 9.0 + aSeed.z * 1.2;
    wp = uTor + uUp * (hh * 28.0) + (uT1 * cos(ang) + uT2 * sin(ang)) * rad;
    vel = vec3(-sin(ang), 0.15, cos(ang)) * 6.0;
    a = smoothstep(0.0, 0.1, hh) * (1.0 - smoothstep(0.8, 1.0, hh));
  } else {
    vec3 box = vec3(uBox, uBoxH, uBox);
    vec3 p = aSeed.xyz * box + vel * t - uShift;
    float ph = aSeed.w * 6.2832;
    p.x += sin(t * 0.9 + ph) * uSway;
    p.z += cos(t * 0.7 + ph * 1.3) * uSway;
    vec3 lp = mod(p, box) - box * 0.5;
    float e = max(abs(lp.x), abs(lp.z)) / (uBox * 0.5);
    a = 1.0 - smoothstep(0.65, 1.0, e);
    a *= 1.0 - smoothstep(0.7, 1.0, abs(lp.y) / (uBoxH * 0.5));
    lp.y += uHOff;
    wp = uCenter + uT1 * lp.x + uUp * lp.y + uT2 * lp.z;
  }
  if (length(wp - uO) < uR) a = 0.0;
  a *= mix(1.0, 0.3 + 0.7 * abs(sin(t * (1.5 + aSeed2.w * 3.0) + aSeed.w * 40.0)), uTw);
  vA = a;
  float k = aSeed2.z * 3.0;
  vCol = k < 1.0 ? uC1 : (k < 2.0 ? uC2 : uC3);
  if (a <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float size = uSize * (0.55 + aSeed2.w * 0.9);
  vec2 q = position.xy;
  vec2 off;
  if (uStretch > 0.0) {
    vec3 vw = uT1 * vel.x + uUp * vel.y + uT2 * vel.z;
    vec2 d = normalize((viewMatrix * vec4(vw, 0.0)).xy + vec2(0.0, 1e-4));
    off = vec2(-d.y, d.x) * q.x * size + d * q.y * size * (1.0 + uStretch);
  } else {
    float an = aSeed2.x * 6.2832 + t * uSpin * (aSeed2.y - 0.5) * 2.0;
    float cs = cos(an);
    float sn = sin(an);
    q.x *= mix(1.0, abs(cos(t * 3.0 + aSeed.w * 20.0)) + 0.08, uFlip);
    off = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs) * size;
  }
  mv.xy += off;
  gl_Position = projectionMatrix * mv;
}`
const wxFrag = /* glsl */ `
uniform sampler2D uMap;
uniform float uOpacity, uBoost;
varying vec2 vUv;
varying vec3 vCol;
varying float vA;
void main() {
  vec4 tx = texture2D(uMap, vUv);
  float al = tx.a * vA * uOpacity;
  if (al < 0.003) discard;
  gl_FragColor = vec4(vCol * tx.rgb * uBoost, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

const auroraVert = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 p = position;
  float w = sin(uv.x * 14.0 + uTime * 0.7) * 6.0 + sin(uv.x * 31.0 - uTime * 1.3) * 2.5;
  p.xz += normalize(p.xz) * w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const auroraFrag = /* glsl */ `
uniform vec3 uA, uB;
uniform float uTime;
varying vec2 vUv;
void main() {
  float v = vUv.y;
  float a = smoothstep(0.0, 0.25, v) * (1.0 - smoothstep(0.55, 1.0, v));
  a *= 0.55 + 0.45 * sin(vUv.x * 60.0 + uTime * 1.5 + sin(vUv.x * 9.0) * 3.0);
  a *= smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.92, 1.0, vUv.x));
  gl_FragColor = vec4(mix(uA, uB, smoothstep(0.2, 0.9, v)) * 1.6, a * 0.8);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const holeVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const holeFrag = /* glsl */ `
uniform float uTime;
uniform vec3 uA;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);
  float sw = sin(ang * 3.0 + 6.0 / (r + 0.15) - uTime * 1.5) * 0.5 + 0.5;
  float disk = smoothstep(0.26, 0.36, r) * (1.0 - smoothstep(0.55, 1.0, r));
  vec3 hot = mix(vec3(1.0, 0.75, 0.4), uA, smoothstep(0.3, 0.8, r));
  vec3 col = hot * (0.5 + 1.2 * sw) * disk;
  float ring = exp(-pow((r - 0.3) * 28.0, 2.0));
  col += vec3(1.0, 0.9, 0.8) * ring * 1.5;
  float alpha = max(max(disk * (0.4 + 0.6 * sw), step(r, 0.3)), ring);
  if (r < 0.29) col = vec3(0.0);
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// Ground: vertex colours + a per-vertex glow (lava cracks, crystal sparks, rainbow, void veins).
const groundGlow = { value: 1 }
function groundPatch(sh) {
  sh.uniforms.uGlowK = groundGlow
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;')
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vGlow;\nuniform float uGlowK;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow * uGlowK;')
}
const GROUND = {
  dust: { rough: 0.95, metal: 0, bump: 0.35 },
  sand: { rough: 0.9, metal: 0, bump: 0.3 },
  rock: { rough: 0.9, metal: 0, bump: 0.45 },
  grass: { rough: 0.85, metal: 0, bump: 0.3 },
  snow: { rough: 0.55, metal: 0, bump: 0.3 },
  lava: { rough: 0.8, metal: 0, bump: 0.4 },
  jelly: { rough: 0.25, metal: 0, bump: 0.25 },
  crystal: { rough: 0.3, metal: 0.2, bump: 0.35 },
  ocean: { rough: 0.12, metal: 0.1, bump: 0.06 },
  metal: { rough: 0.35, metal: 0.75, bump: 0.12 },
  candy: { rough: 0.4, metal: 0, bump: 0.25 },
  gold: { rough: 0.3, metal: 0.85, bump: 0.3 },
  cloud: { rough: 0.9, metal: 0, bump: 0.7 },
  void: { rough: 0.4, metal: 0.3, bump: 0.3 },
  rainbow: { rough: 0.4, metal: 0.1, bump: 0.25 },
}
const WHITE = new Color('#ffffff')
const PINKW = new Color('#ffe6ff')
// Writes the vertex colour into c, returns the glow amount.
function paintGround(style, c, c1, c2, n1, n2, x, y, z) {
  switch (style) {
    case 'dust':
      c.copy(c1).multiplyScalar(0.78 + 0.3 * n1)
      if (n2 > 0.6) c.lerp(c2, Math.min(1, (n2 - 0.6) * 1.5))
      return 0
    case 'sand': {
      const rip = 0.5 + 0.5 * Math.sin(x * 0.45 + z * 0.2 + n1 * 9)
      c.copy(c1).lerp(c2, rip * 0.3 + smooth(0.55, 0.8, n2) * 0.4)
      return 0
    }
    case 'grass':
      c.copy(c1).lerp(c2, smooth(0.42, 0.72, n1) * 0.8).multiplyScalar(0.9 + 0.25 * n2)
      return 0
    case 'snow':
      c.copy(c1).lerp(WHITE, 0.4)
      if (n1 > 0.6) {
        c.lerp(c2, smooth(0.6, 0.72, n1) * 0.7)
        return 0.12
      }
      return 0
    case 'lava': {
      const k = 1 - smooth(0, 0.045, Math.abs(n1 - 0.5))
      c.copy(c1).multiplyScalar(0.8 + 0.4 * n2).lerp(c2, k)
      return k * 1.8
    }
    case 'jelly':
      c.copy(c1).lerp(c2, smooth(0.45, 0.58, n1))
      return 0.18
    case 'crystal': {
      const sp = n2 > 0.68 ? 1 : 0
      c.copy(c1).multiplyScalar(0.75 + 0.5 * n1).lerp(c2, sp * 0.85)
      return sp * 1.2 + 0.05
    }
    case 'ocean':
      c.copy(c1).multiplyScalar(0.6 + 0.5 * n1)
      if (n1 > 0.64) c.lerp(c2, smooth(0.64, 0.74, n1) * 0.8)
      return 0.04
    case 'metal': {
      const cell = hash3(Math.floor(x / 7), Math.floor(y / 7), Math.floor(z / 7))
      c.copy(c1).multiplyScalar(0.8 + 0.5 * cell)
      const g = n2 > 0.72 ? 1 : 0
      c.lerp(c2, g * 0.8)
      return g * 1.5
    }
    case 'candy': {
      const s = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 10 + y * 0.25 + n1 * 4)
      c.copy(c1).lerp(s > 0.55 ? c2 : WHITE, smooth(0.45, 0.7, s) * 0.7)
      return 0.05
    }
    case 'gold':
      c.copy(c1).lerp(c2, smooth(0.55, 0.75, n1) * 0.6).multiplyScalar(0.85 + 0.25 * n2)
      return 0.06
    case 'cloud':
      c.copy(c1).lerp(c2, smooth(0.35, 0.7, n1))
      if (n2 > 0.62) c.lerp(PINKW, 0.6)
      return 0.22
    case 'void': {
      const k = 1 - smooth(0, 0.035, Math.abs(n1 - 0.5))
      c.copy(c1).multiplyScalar(0.7 + 0.6 * n2).lerp(c2, k)
      return k * 2.2
    }
    case 'rainbow': {
      const h = Math.atan2(z, x) / TAU + y * 0.004 + n1 * 0.35
      c.setHSL(((h % 1) + 1) % 1, 0.85, 0.66)
      return 0.3
    }
    default: // rock
      c.copy(c1).lerp(c2, smooth(0.35, 0.68, n1)).multiplyScalar(0.85 + 0.3 * n2)
      return 0
  }
}

// Weather presets: one particle system re-shaped per type. vel/vari in the player's local frame
// (x, up, z); colours may be 'color' / 'accent' (the planet's).
const WEATHER = {
  motes: { n: 220, size: 0.14, vel: [0, 0.25, 0], vari: [0.4, 0.3, 0.4], sway: 0.6, cols: ['#ffffff', 'accent', 'color'], add: 1, tw: 0.6, boost: 1.6 },
  sandstorm: { n: 700, size: 0.1, box: 46, boxH: 16, hoff: 4, vel: [16, 0.6, 5], vari: [5, 1, 3], stretch: 5, cols: ['color', 'accent', '#ffe3b0'], op: 0.65 },
  lightning: { n: 120, size: 0.12, vel: [0, 0.3, 0], vari: [0.5, 0.4, 0.5], sway: 0.5, cols: ['#fff6a0', 'accent', '#ffffff'], add: 1, tw: 1, boost: 2, flash: true },
  rain: { n: 800, size: 0.045, boxH: 28, hoff: 8, vel: [1.2, -24, 0.6], vari: [1, 4, 1], stretch: 12, cols: ['#bfe6ff', '#ffffff', '#9fd0ff'], add: 1, op: 0.55 },
  snow: { n: 650, size: 0.13, boxH: 22, hoff: 6, vel: [0.5, -1.8, 0.3], vari: [0.6, 0.6, 0.6], sway: 0.9, cols: ['#ffffff', '#eaf6ff', '#ffffff'], op: 0.95 },
  embers: { n: 360, size: 0.1, box: 36, vel: [0.4, 2.4, 0.2], vari: [1, 1.5, 1], sway: 0.7, cols: ['#ff6a1a', '#ffb03a', '#ff3a1a'], add: 1, tw: 0.8, boost: 2.5 },
  bubbles: { n: 160, size: 0.55, vel: [0, 1.3, 0], vari: [0.4, 0.6, 0.4], sway: 0.9, tex: 'ring', cols: ['accent', 'color', '#ffffff'], op: 0.85 },
  heat: { n: 120, size: 0.7, vel: [0.3, 0.9, 0.1], vari: [0.3, 0.4, 0.3], sway: 0.5, cols: ['#ffd08a', '#ffb070', '#fff0c0'], add: 1, op: 0.14, sun2: true },
  spores: { n: 320, size: 0.13, vel: [0.2, 0.45, 0.1], vari: [0.5, 0.4, 0.5], sway: 1.2, cols: ['accent', '#7aff9a', 'color'], add: 1, tw: 0.7, boost: 2.2 },
  glitter: { n: 420, size: 0.28, vel: [0, 0.1, 0], vari: [0.3, 0.3, 0.3], sway: 0.4, tex: 'sparkle', cols: ['accent', '#ffffff', '#ff9aff'], add: 1, tw: 1, boost: 2 },
  fog: { n: 70, size: 10, box: 60, boxH: 6, hoff: 1.5, vel: [0.7, 0, 0.25], vari: [0.3, 0, 0.3], cols: ['#9fb3a8', '#7f9a8f', '#b0c4b8'], op: 0.2 },
  data: { n: 420, size: 0.14, vel: [0, -6, 0], vari: [0.2, 3, 0.2], stretch: 2.5, tex: 'square', cols: ['accent', '#ff2adc', '#7aff9a'], add: 1, boost: 2.2, tw: 0.5 },
  sprinkles: { n: 520, size: 0.07, vel: [0.3, -3.2, 0.2], vari: [0.6, 1.2, 0.6], stretch: 2.5, sway: 0.3, cols: ['#ff5aa8', '#ffe14a', '#5ad8ff'], op: 1 },
  tornado: { n: 800, size: 0.14, vel: [14, 0.4, 4], vari: [4, 1, 3], stretch: 3, cols: ['color', 'accent', '#c8d0dc'], op: 0.7, tornado: true, flash: true },
  aurora: { n: 160, size: 0.12, vel: [0, 0.2, 0], vari: [0.4, 0.3, 0.4], sway: 0.6, cols: ['#5aff9a', 'accent', '#ffffff'], add: 1, tw: 0.8, boost: 1.8, aurora: true },
  coins: { n: 120, size: 0.4, vel: [0, -4, 0], vari: [0.5, 1.5, 0.5], sway: 0.3, tex: 'coin', flip: 1, spin: 1, cols: ['#ffffff', '#ffffff', '#ffffff'], op: 1 },
  stars: { n: 160, size: 0.35, vel: [7, -4, 2.5], vari: [2, 1.5, 2], stretch: 3, tex: 'sparkle', cols: ['#ffffff', '#fff3a0', 'accent'], add: 1, tw: 1, boost: 2 },
  leaves: { n: 260, size: 0.28, vel: [1.2, -1.4, 0.5], vari: [0.8, 0.6, 0.8], sway: 1.6, spin: 2, tex: 'leaf', cols: ['#5aa83a', '#c8782a', '#e0b030'], op: 1 },
  blackhole: { n: 300, size: 0.1, vel: [-2, 0.8, 3], vari: [1, 0.5, 1], stretch: 2, cols: ['accent', '#ffffff', '#ff8a3a'], add: 1, boost: 2, blackhole: true },
  rainbow: { n: 420, size: 0.3, vel: [0, 0.15, 0], vari: [0.3, 0.3, 0.3], sway: 0.5, tex: 'sparkle', cols: ['#ff5a7a', '#5aff9a', '#5a9aff'], add: 1, tw: 1, boost: 2, rainbow: true },
}

const _a = new Vector3()
const _b = new Vector3()
const _d = new Vector3()
const _n = new Vector3()
const _p = new Vector3()
const _s = new Vector3()
const _q = new Quaternion()
const _q2 = new Quaternion()
const _m = new Matrix4()
const _e = new Euler()

export function buildPlanetSurface(scene) {
  const group = new Group()
  group.name = 'planetSurface'
  group.visible = false
  scene.add(group)

  // persistent pieces (made on the first build)
  let sky = null
  let weather = null
  let bolt = null
  let aurora = null
  let blackHole = null
  let skyRainbow = null
  let rings = null
  let earthGlow = null
  let bodyMat = null
  let coinMat = null

  // per build
  let D = null
  let R = 110
  const O = new Vector3()
  let rnd = Math.random
  let body = null
  let perBuild = null
  let statics = null
  let built = false
  let hazards = []
  let crys = null
  let blink = null
  let signTex = null
  let wx = null
  const mats = new Map()
  const extraMats = []
  const trashGeo = []
  const trashTex = []
  const taken = [] // { n, r } placed footprints
  const pulses = [] // { m, c0, sp, ph, lo, hi, ei }
  const spinners = [] // { o, axis, sp }
  let floaters = [] // { p, n, q, s, ph }
  let floatMesh = null
  let coins = [] // { p, n, ph, hidden }
  let coinMesh = null
  const tor0 = new Vector3()
  // weather / flash state
  const lastPos = new Vector3()
  let hasLast = false
  let flashV = 0
  let flick = 0
  let nextStrike = 3

  const pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length]
  const cnt = (base) => Math.max(1, Math.round(base * (R / 110) ** 2))
  const col = (tok) => (tok === 'color' ? D.color : tok === 'accent' ? D.accent : tok)

  function M(color, o) {
    const key = color + (o ? JSON.stringify(o) : '')
    let m = mats.get(key)
    if (!m) mats.set(key, (m = std(color, { fog: false, ...o })))
    return m
  }
  function N(color, k = 2.2) {
    const key = 'n' + color + k
    let m = mats.get(key)
    if (!m) mats.set(key, (m = neon(color, k, { fog: false })))
    return m
  }
  // a neon that pulses in update()
  function NP(color, k, sp, lo, hi) {
    const m = neon(color, k, { fog: false })
    extraMats.push(m)
    pulses.push({ m, c0: m.color.clone(), sp, ph: rnd() * TAU, lo, hi, ei: false })
    return m
  }
  function crystalMat() {
    if (crys) return crys
    crys = std(D.accent, { emissive: D.accent, emissiveIntensity: 0.7, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.88, fog: false })
    extraMats.push(crys)
    pulses.push({ m: crys, ei: true, sp: 1.4, ph: 0, lo: 0.45, hi: 1.1 })
    return crys
  }
  function blinkMat() {
    if (!blink) blink = NP('#ff3a3a', 3, 3, 0.15, 1)
    return blink
  }

  // --- Placement --------------------------------------------------------------------------------------------
  const dirTP = (th, ph, out) => out.set(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph))
  const dirXZ = (dx, dz, out) => out.set(dx, Math.sqrt(Math.max(0, R * R - dx * dx - dz * dz)), dz).normalize()
  function anchorN(n, yaw = 0, lift = 0) {
    const g = new Group()
    g.position.copy(O).addScaledVector(n, R + lift)
    g.quaternion.setFromUnitVectors(UP, n).multiply(_q.setFromAxisAngle(UP, yaw))
    g.userData.theta = Math.acos(Math.min(1, n.y))
    statics.add(g)
    g.updateMatrixWorld(true)
    return g
  }
  const anchorXZ = (dx, dz, yaw) => anchorN(dirXZ(dx, dz, new Vector3()), yaw)
  // a live (not baked) holder with the anchor's transform
  function live(g) {
    const h = new Group()
    h.position.copy(g.position)
    h.quaternion.copy(g.quaternion)
    perBuild.add(h)
    return h
  }
  function part(p, geo, mat, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
    const m = new Mesh(geo, mat)
    m.position.set(x, y, z)
    m.scale.set(sx, sy, sz)
    m.rotation.set(rx, ry, rz)
    p.add(m)
    return m
  }
  function strut(p, ax, ay, az, bx, by, bz, r, mat) {
    _a.set(ax, ay, az)
    _b.set(bx, by, bz)
    const m = new Mesh(S.cyl, mat)
    m.position.addVectors(_a, _b).multiplyScalar(0.5)
    m.scale.set(r, _a.distanceTo(_b), r)
    m.quaternion.setFromUnitVectors(UP, _d.subVectors(_b, _a).normalize())
    p.add(m)
    return m
  }
  // a spherical-cap decal hugging the surface (ponds, lava, crater floors)
  function capAt(n, r, mat, lift = 0.15) {
    const geo = new SphereGeometry(R + lift, 20, 3, 0, TAU, 0, r / R)
    trashGeo.push(geo)
    const m = new Mesh(geo, mat)
    m.position.copy(O)
    m.quaternion.setFromUnitVectors(UP, n)
    statics.add(m)
    return m
  }
  function scatter(count, { r = 2, min = 0, max = 0.9, gap = 1 } = {}, fn) {
    const minT = Math.max((CLEAR + r) / R, min)
    const maxT = Math.max(minT + 0.02, max)
    const c0 = Math.cos(minT)
    const c1 = Math.cos(maxT)
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 14; k++) {
        const th = Math.acos(c0 + (c1 - c0) * rnd())
        dirTP(th, rnd() * TAU, _n)
        let ok = true
        for (const t of taken)
          if (_n.dot(t.n) > Math.cos(Math.min(Math.PI, (r + t.r + gap) / R))) {
            ok = false
            break
          }
        if (!ok) continue
        const n = _n.clone()
        taken.push({ n, r })
        fn(anchorN(n, rnd() * TAU), i, n)
        break
      }
    }
  }

  // --- Colliders / hazards ----------------------------------------------------------------------------------
  function colliderAt(obj, desc) {
    if (!body) return
    obj.updateMatrixWorld(true)
    obj.matrixWorld.decompose(_p, _q2, _s)
    desc.setTranslation(_p.x, _p.y, _p.z).setRotation({ x: _q2.x, y: _q2.y, z: _q2.z, w: _q2.w }).setFriction(0.8)
    world.createCollider(desc, body)
  }
  function collLocal(g, x, y, z, desc) {
    if (!body || g.userData.theta > 1.05) return
    const o = new Object3D()
    o.position.set(x, y, z)
    g.add(o)
    colliderAt(o, desc)
    g.remove(o)
  }
  const solid = (g, r, h, y0 = 0) => collLocal(g, 0, y0 + h / 2, 0, RAPIER.ColliderDesc.cylinder(h / 2, r))
  const ballSolid = (g, r, y) => collLocal(g, 0, y, 0, RAPIER.ColliderDesc.ball(r))
  function hz(kind, g, y, r, extra) {
    const v = g.localToWorld(new Vector3(0, y, 0))
    const h = { kind, x: v.x, y: v.y, z: v.z, r, ...extra }
    hazards.push(h)
    return h
  }

  // --- Prop builders ----------------------------------------------------------------------------------------
  function treeAt(g, h, big) {
    const T = M('#7a4a2a', { flatShading: true })
    const L1 = M(mixHex(D.color, '#3fae3f', 0.5), { flatShading: true })
    const L2 = M(mixHex(D.color, '#1f6a2a', 0.5), { flatShading: true })
    const tr = big ? 0.45 : 0.28
    part(g, S.cyl, T, 0, h / 2, 0, tr, h, tr)
    const s = big ? 2.2 : 1.4
    part(g, S.ico, L1, 0, h + s * 0.3, 0, s, s * 0.85, s, rnd(), rnd(), rnd())
    part(g, S.ico, L2, s * 0.5, h - s * 0.2, s * 0.2, s * 0.7, s * 0.6, s * 0.7, rnd(), rnd(), rnd())
    part(g, S.ico, L2, -s * 0.45, h - s * 0.1, -s * 0.3, s * 0.65, s * 0.55, s * 0.65, rnd(), rnd(), rnd())
    solid(g, tr + 0.1, h)
  }
  function bush(g) {
    const L = M(mixHex(D.color, '#2f8a2f', 0.4), { flatShading: true })
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + rnd() * 0.4
      part(g, S.box, L, Math.cos(a) * 0.7, 0.5, Math.sin(a) * 0.7, 1.6, 0.06, 0.45, 0, -a, 0.6)
    }
  }
  function palmAt(p, h) {
    const T = M('#a8794a', { flatShading: true })
    const L = M('#3fbf4a', { flatShading: true })
    let px = 0
    let py = 0
    const lean = 0.25 + rnd() * 0.3
    for (let k = 0; k < 4; k++) {
      const nx = px + lean * (k + 1) * 0.25
      const ny = py + h / 4
      strut(p, px, py, 0, nx, ny, 0, 0.22 - k * 0.03, T)
      px = nx
      py = ny
    }
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU
      part(p, S.box, L, px + Math.cos(a) * 1.1, py - 0.25, Math.sin(a) * 1.1, 2.4, 0.06, 0.55, 0, -a, -0.35)
    }
    const Cn = M('#6a4a2a')
    for (let k = 0; k < 3; k++) part(p, S.sph, Cn, px + Math.cos(k * 2.1) * 0.3, py - 0.35, Math.sin(k * 2.1) * 0.3, 0.18)
  }
  const rockCol = () => pick([mixHex(D.color, '#777a88', 0.35), D.accent, mixHex(D.color, D.accent, 0.5)])

  const FEATURES = {
    domes() {
      scatter(cnt(3), { r: 6, max: 0.75 }, (g) => {
        const s = 3.6 + rnd() * 1.6
        part(g, S.cyl, M('#9aa3b8'), 0, 0.1, 0, s + 0.25, 0.6, s + 0.25)
        part(g, S.hemi, M('#f4f6ff', { roughness: 0.35 }), 0, 0.4, 0, s)
        part(g, tor(0.03), N(D.accent, 1.8), 0, 0.4 + s * 0.45, 0, s * 0.9, s * 0.9, s * 0.9, Math.PI / 2)
        part(g, S.box, M('#2a3a6a'), 0, 1.2, s * 0.9, 1.5, 2.2, 1.4)
        part(g, S.cyl, M('#c8ccd6'), 0, 0.4 + s + 0.8, 0, 0.06, 1.6, 0.06)
        part(g, S.sph, blinkMat(), 0, 0.4 + s + 1.65, 0, 0.16)
        solid(g, s, s)
      })
    },
    solarPanels() {
      scatter(cnt(5), { r: 2.4, max: 0.8 }, (g) => {
        part(g, S.cyl, M('#c8ccd6'), 0, 0.8, 0, 0.1, 1.6, 0.1)
        const pg = new Group()
        pg.position.set(0, 1.7, 0)
        pg.rotation.x = -0.55
        g.add(pg)
        part(pg, S.box, M('#1d2a6b', { roughness: 0.3, metalness: 0.4 }), 0, 0, 0, 3.2, 0.1, 2)
        const L = N('#36e0ff', 1.6)
        for (const z of [-0.33, 0.33]) part(pg, S.box, L, 0, 0.06, z, 3.1, 0.02, 0.05)
        for (const x of [-0.53, 0.53]) part(pg, S.box, L, x, 0.06, 0, 0.05, 0.02, 1.9)
        solid(g, 0.4, 2)
      })
    },
    rover() {
      scatter(cnt(1.5), { r: 3, max: 0.6 }, (g) => {
        const W = M('#f2f3f7')
        const K = M('#2a2d36')
        part(g, S.box, W, 0, 1.05, 0, 2.6, 0.7, 1.6)
        part(g, S.box, M('#1d2a6b', { roughness: 0.3, metalness: 0.4 }), 0, 1.45, 0, 2.4, 0.08, 1.5)
        for (const x of [-0.95, 0, 0.95]) for (const z of [-0.95, 0.95]) part(g, S.cyl, K, x, 0.42, z, 0.42, 0.34, 0.42, Math.PI / 2)
        part(g, S.cyl, W, 0.9, 1.9, 0, 0.07, 1.0, 0.07)
        part(g, S.box, W, 0.9, 2.5, 0, 0.5, 0.35, 0.4)
        const eye = N(D.accent, 2)
        part(g, S.sph, eye, 1.16, 2.5, 0.09, 0.08)
        part(g, S.sph, eye, 1.16, 2.5, -0.09, 0.08)
        part(g, S.cyl, M('#c8ccd6'), -0.9, 1.8, 0.4, 0.03, 0.9, 0.03)
        solid(g, 1.4, 2.6)
      })
    },
    flag() {
      const g = anchorXZ(9, 6, -0.6)
      taken.push({ n: dirXZ(9, 6, new Vector3()), r: 1 })
      part(g, S.cyl, M('#d8dce6', { metalness: 0.5, roughness: 0.3 }), 0, 2.2, 0, 0.07, 4.4, 0.07)
      part(g, S.sph, M('#ffd23d', { metalness: 0.7, roughness: 0.3 }), 0, 4.45, 0, 0.14)
      part(g, S.box, M(D.accent), 0.85, 3.7, 0, 1.6, 1.0, 0.05)
      part(g, S.box, M('#ffffff'), 0.85, 3.7, 0, 1.62, 0.28, 0.06)
      part(g, S.box, M(D.color), 0.85, 3.7, 0, 0.32, 0.3, 0.07)
      solid(g, 0.15, 4.4)
    },
    dish() {
      scatter(cnt(1.5), { r: 3.5, max: 0.7 }, (g) => {
        part(g, S.cyl, M('#9aa3b8'), 0, 0.6, 0, 0.9, 1.2, 0.9)
        part(g, S.cyl, M('#c8ccd6'), 0, 2, 0, 0.2, 2, 0.2)
        const dg = new Group()
        dg.position.set(0, 3.1, 0)
        dg.rotation.set(-0.8, 0, 0)
        g.add(dg)
        part(dg, S.dish, M('#e8ebf2', { side: DoubleSide }), 0, 0, 0, 1)
        strut(dg, 0, 0.1, 0, 0, 1.8, 0, 0.05, M('#c8ccd6'))
        part(dg, S.sph, N(D.accent, 2.2), 0, 1.85, 0, 0.14)
        solid(g, 0.9, 3)
      })
    },
    craters() {
      scatter(cnt(8), { r: 6, max: 0.95, gap: 0 }, (g, i, n) => {
        const s = 2.5 + rnd() * 4
        part(g, tor(0.22), M(mixHex(D.color, D.accent, 0.3), { flatShading: true }), 0, 0.05, 0, s, s, s * 0.55, Math.PI / 2)
        capAt(n, s * 0.95, M(mixHex(D.accent, '#000000', 0.35)), 0.12)
      })
    },
    boulders() {
      scatter(cnt(14), { r: 2.4, max: 1.0, gap: 0.5 }, (g) => {
        const s = 0.7 + rnd() * rnd() * 2.4
        part(g, pick(S.rocks), M(rockCol(), { flatShading: true, roughness: 0.95 }), 0, s * 0.35, 0, s * (0.9 + rnd() * 0.4), s * (0.6 + rnd() * 0.4), s * (0.9 + rnd() * 0.4), rnd(), rnd() * 3, rnd())
        if (s > 1.2) ballSolid(g, s * 0.75, s * 0.35)
      })
    },
    mesas() {
      scatter(cnt(4), { r: 9, min: 0.35, max: 1.1 }, (g) => {
        const rad = 5 + rnd() * 4
        const h = 5 + rnd() * 6
        const sink = (rad * rad) / (2 * R)
        const a = M(D.color, { flatShading: true })
        const b = M(D.accent, { flatShading: true })
        part(g, S.cyl6, a, 0, h * 0.2 - sink, 0, rad, h * 0.4, rad)
        part(g, S.cyl6, b, 0, h * 0.5 - sink, 0, rad * 0.93, h * 0.2, rad * 0.93, 0, 0.3)
        part(g, S.cyl6, a, 0, h * 0.8 - sink, 0, rad * 0.88, h * 0.4, rad * 0.88, 0, 0.1)
        solid(g, rad * 0.9, h)
      })
    },
    rockStacks() {
      scatter(cnt(6), { r: 2, max: 0.9 }, (g) => {
        const mat = M(rockCol(), { flatShading: true })
        let y = 0
        let s = 1.1 + rnd() * 0.5
        const n = 3 + Math.floor(rnd() * 2)
        for (let k = 0; k < n; k++) {
          part(g, pick(S.rocks), mat, (rnd() - 0.5) * 0.3, y + s * 0.55, (rnd() - 0.5) * 0.3, s, s * 0.7, s, rnd(), rnd() * 3, rnd())
          y += s * 1.05
          s *= 0.72
        }
        solid(g, 0.9, y)
      })
    },
    teslaCoils() {
      const top = NP(D.accent, 3, 6, 0.4, 1.1)
      scatter(cnt(3), { r: 3, max: 0.7 }, (g) => {
        part(g, S.cyl, M('#3a3f4c'), 0, 0.3, 0, 1.2, 0.6, 1.2)
        part(g, S.cyl, M('#c8783a', { metalness: 0.7, roughness: 0.35 }), 0, 3, 0, 0.32, 5, 0.32)
        for (let k = 0; k < 4; k++) part(g, tor(0.18), M('#e0a050', { metalness: 0.8, roughness: 0.3 }), 0, 1.4 + k, 0, 0.65, 0.65, 0.65, Math.PI / 2)
        part(g, tor(0.25), M('#c8ccd6', { metalness: 0.6 }), 0, 5.6, 0, 0.9, 0.9, 0.9, Math.PI / 2)
        part(g, S.sph, top, 0, 5.9, 0, 0.7)
        hz('zap', g, 1, 3.2)
        solid(g, 0.7, 6)
      })
    },
    trees() {
      scatter(cnt(12), { r: 2.4, max: 1.05 }, (g) => treeAt(g, 2 + rnd() * 1.5, false))
    },
    mushrooms() {
      const bouncy = D.hazard === 'bouncy'
      scatter(cnt(12), { r: 1.2, max: 1.0 }, (g) => {
        const s = 0.6 + rnd() * 0.7
        part(g, S.cyl, M('#f2e6d0'), 0, 0.45 * s, 0, 0.16 * s, 0.9 * s, 0.16 * s)
        part(g, S.hemi, M(pick([D.accent, '#ff4a4a', mixHex(D.accent, '#ffffff', 0.2)]), { roughness: 0.5 }), 0, 0.85 * s, 0, 0.6 * s, 0.42 * s, 0.6 * s)
        const W = M('#ffffff')
        for (let k = 0; k < 4; k++) {
          const a = k * 1.7 + rnd()
          part(g, S.sph, W, Math.cos(a) * 0.36 * s, 1.15 * s, Math.sin(a) * 0.36 * s, 0.08 * s)
        }
        if (bouncy) hz('bouncy', g, 1.2 * s, 0.8 * s)
      })
    },
    pond() {
      scatter(cnt(1.6), { r: 7, max: 0.75 }, (g, i, n) => {
        const s = 3.5 + rnd() * 3.5
        const icy = D.ground === 'snow'
        capAt(n, s, M(icy ? '#bfeaff' : '#3fb0ff', { roughness: icy ? 0.15 : 0.08, metalness: 0.1, emissive: icy ? '#3a7aaa' : '#0a4a8a', emissiveIntensity: 0.35 }), 0.16)
        const St = M('#8a8f99', { flatShading: true })
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * TAU + rnd() * 0.3
          const sz = 0.4 + rnd() * 0.4
          part(g, pick(S.rocks), St, Math.cos(a) * s, 0.1 - (s * s) / (2 * R), Math.sin(a) * s, sz, sz * 0.7, sz, rnd(), rnd(), rnd())
        }
      })
    },
    iceSpikes() {
      const ice = M('#bfe8ff', { roughness: 0.15, metalness: 0.1, emissive: '#3a8aff', emissiveIntensity: 0.3, flatShading: true })
      scatter(cnt(10), { r: 2.2, max: 1.05 }, (g) => {
        const k = 3 + Math.floor(rnd() * 3)
        for (let j = 0; j < k; j++) {
          const h = 1.8 + rnd() * 4.5
          const w = 0.35 + rnd() * 0.5
          const a = rnd() * TAU
          const d = j ? 0.5 + rnd() * 0.9 : 0
          part(g, S.cone5, ice, Math.cos(a) * d, h * 0.45, Math.sin(a) * d, w, h, w, (rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.4)
        }
        solid(g, 0.9, 4)
      })
    },
    igloos() {
      scatter(cnt(3), { r: 4, max: 0.7 }, (g) => {
        const s = 2.6 + rnd() * 0.8
        const W = M('#f4fbff', { roughness: 0.5 })
        const L = M('#cfe6f5')
        part(g, S.hemi, W, 0, -0.05, 0, s)
        for (const h of [0.35, 0.68]) {
          const rr = Math.sqrt(1 - h * h) * s
          part(g, tor(0.03), L, 0, h * s, 0, rr, rr, rr, Math.PI / 2)
        }
        part(g, S.cyl, W, 0, 0.3, s * 0.9, 0.8, 1.6, 0.8, Math.PI / 2)
        part(g, S.cyl, M('#2a3a5a'), 0, 0.35, s * 0.9 + 0.81, 0.55, 0.05, 0.55, Math.PI / 2)
        solid(g, s, s)
      })
    },
    snowmen() {
      scatter(cnt(4), { r: 1.5, max: 0.8 }, (g) => {
        const W = M('#ffffff', { roughness: 0.6 })
        const K = M('#1a1a22')
        part(g, S.sph, W, 0, 0.8, 0, 0.9)
        part(g, S.sph, W, 0, 2.0, 0, 0.65)
        part(g, S.sph, W, 0, 2.95, 0, 0.45)
        part(g, S.cone, M('#ff8a1a'), 0, 2.95, 0.6, 0.09, 0.5, 0.09, Math.PI / 2)
        part(g, S.sph, K, 0.16, 3.07, 0.38, 0.06)
        part(g, S.sph, K, -0.16, 3.07, 0.38, 0.06)
        part(g, S.cyl, K, 0, 3.45, 0, 0.32, 0.45, 0.32)
        part(g, S.cyl, K, 0, 3.24, 0, 0.5, 0.05, 0.5)
        part(g, tor(0.3), M('#e8322f'), 0, 2.5, 0, 0.42, 0.42, 0.42, Math.PI / 2)
        for (let k = 0; k < 3; k++) part(g, S.sph, K, 0, 1.75 + k * 0.22, 0.6 - Math.abs(k - 1) * 0.03, 0.06)
        solid(g, 0.8, 3.4)
      })
    },
    volcanoes() {
      scatter(cnt(2), { r: 13, min: 0.45, max: 1.1 }, (g) => {
        const s = 0.8 + rnd() * 0.6
        part(g, S.volc, M(D.ground === 'lava' ? '#2a1f1f' : '#5a4a42', { flatShading: true, roughness: 0.95 }), 0, -1, 0, s)
        const lava = NP('#ff5a1a', 2.6, 2, 0.75, 1)
        part(g, S.cyl, lava, 0, 8.5 * s - 1, 0, 2.7 * s, 0.2, 2.7 * s)
        for (let k = 0; k < 3; k++) {
          const a = k * 2.1 + rnd()
          strut(g, Math.cos(a) * 3 * s, 9.3 * s - 1, Math.sin(a) * 3 * s, Math.cos(a) * 9 * s, 3.4 * s - 1, Math.sin(a) * 9 * s, 0.35 * s, lava)
        }
        solid(g, 7 * s, 8 * s)
      })
    },
    lavaPools() {
      const lava = NP('#ff6a1a', 2.6, 2.4, 0.7, 1.05)
      scatter(cnt(5), { r: 4, max: 0.85 }, (g, i, n) => {
        const s = 2 + rnd() * 2.2
        capAt(n, s, lava, 0.16)
        part(g, tor(0.2), M('#2a1f1f', { flatShading: true }), 0, 0.1, 0, s, s, s * 0.6, Math.PI / 2)
        hz('lava', g, 0, s)
      })
    },
    bubbleTrees() {
      scatter(cnt(8), { r: 3, max: 0.95 }, (g) => {
        const h = 3 + rnd() * 2.5
        const trunk = M(mixHex(D.accent, '#ffffff', 0.3))
        const bend = (rnd() - 0.5) * 1.5
        strut(g, 0, 0, 0, bend * 0.4, h * 0.5, 0, 0.18, trunk)
        strut(g, bend * 0.4, h * 0.5, 0, bend, h, 0.2, 0.14, trunk)
        const bub = M(pick([D.accent, D.color, '#ffffff']), { transparent: true, opacity: 0.6, roughness: 0.05, metalness: 0.2 })
        for (let k = 0; k < 5; k++) part(g, S.sph, bub, bend + (rnd() - 0.5) * 1.6, h + rnd() * 1.4, (rnd() - 0.5) * 1.6, 0.5 + rnd() * 0.6)
        solid(g, 0.25, h)
      })
    },
    jellyBlobs() {
      scatter(cnt(8), { r: 2.6, max: 0.9 }, (g) => {
        const s = 1.2 + rnd() * 1.4
        const c = pick([D.accent, D.color, mixHex(D.accent, D.color, 0.5)])
        part(g, S.sph, M(c, { transparent: true, opacity: 0.82, roughness: 0.12, emissive: c, emissiveIntensity: 0.15 }), 0, s * 0.25, 0, s, s * 0.6, s)
        hz('bouncy', g, s * 0.8, s * 1.05)
      })
    },
    pyramids() {
      scatter(cnt(3), { r: 13, min: 0.35, max: 1.1 }, (g) => {
        const s = 7 + rnd() * 6
        const h = s * 1.05
        part(g, S.pyr, M('#e8c27a', { flatShading: true }), 0, h / 2 - 0.6, 0, s, h, s, 0, Math.PI / 4)
        part(g, S.pyr, M('#ffd23d', { metalness: 0.8, roughness: 0.3, flatShading: true }), 0, h - 0.6 - h * 0.06, 0, s * 0.125, h * 0.12, s * 0.125, 0, Math.PI / 4)
        part(g, S.box, M('#3a2a1a'), 0, 0.9, s * 0.64, 1.3, 2, 0.4)
        solid(g, s * 0.6, h * 0.7)
      })
    },
    cacti() {
      const G = M('#3aa34a', { flatShading: true })
      scatter(cnt(10), { r: 1.4, max: 1.0 }, (g) => {
        const h = 2 + rnd() * 2
        part(g, S.cyl, G, 0, h / 2, 0, 0.32, h, 0.32)
        part(g, S.sph, G, 0, h, 0, 0.32)
        for (const sx of [-1, 1])
          if (rnd() < 0.75) {
            const y = h * (0.35 + rnd() * 0.3)
            part(g, S.cyl, G, sx * 0.55, y, 0, 0.2, 0.7, 0.2, 0, 0, Math.PI / 2)
            part(g, S.cyl, G, sx * 0.85, y + 0.45, 0, 0.2, 0.9, 0.2)
            part(g, S.sph, G, sx * 0.85, y + 0.9, 0, 0.2)
          }
        solid(g, 0.4, h)
      })
    },
    oasis() {
      scatter(1, { r: 9, max: 0.6 }, (g, i, n) => {
        capAt(n, 6.5, M('#4fbf4a'), 0.12)
        capAt(n, 4.8, M('#3fb8ff', { roughness: 0.08, emissive: '#0a5a9a', emissiveIntensity: 0.35 }), 0.18)
        for (let k = 0; k < 3; k++) {
          const a = k * 2.2 + rnd()
          const sub = new Group()
          sub.position.set(Math.cos(a) * 5.6, -0.15, Math.sin(a) * 5.6)
          sub.rotation.y = rnd() * TAU
          g.add(sub)
          palmAt(sub, 4 + rnd() * 1.5)
          collLocal(g, sub.position.x, 2, sub.position.z, RAPIER.ColliderDesc.cylinder(2, 0.3))
        }
      })
    },
    giantMushrooms() {
      scatter(cnt(6), { r: 5, max: 0.85 }, (g) => {
        const H = 3 + rnd() * 3
        const cr = 2.6 + rnd() * 1.6
        part(g, S.cyl, M('#f2e6d0'), 0, H / 2, 0, 0.55, H, 0.55)
        part(g, S.cyl, M(mixHex(D.accent, '#ffffff', 0.5)), 0, H, 0, cr * 0.95, 0.15, cr * 0.95)
        part(g, S.hemi, M(D.accent, { roughness: 0.45, emissive: D.accent, emissiveIntensity: 0.25 }), 0, H, 0, cr, cr * 0.45, cr)
        const spot = N(mixHex('#ffffff', D.accent, 0.2), 1.8)
        for (let k = 0; k < 6; k++) {
          const a = rnd() * TAU
          const d = rnd() * 0.7
          part(g, S.sph, spot, Math.cos(a) * d * cr, H + Math.sqrt(1 - d * d) * cr * 0.45, Math.sin(a) * d * cr, 0.25)
        }
        hz('bouncy', g, H + cr * 0.45, cr)
        solid(g, 0.55, H)
        collLocal(g, 0, H + cr * 0.2, 0, RAPIER.ColliderDesc.cylinder(cr * 0.22, cr * 0.85))
      })
    },
    glowPlants() {
      const bulb = NP(D.accent, 2.6, 1.6, 0.6, 1.1)
      const stem = M('#2a4a3a')
      scatter(cnt(14), { r: 1, max: 1.0 }, (g) => {
        const n = 2 + Math.floor(rnd() * 2)
        for (let k = 0; k < n; k++) {
          const h = 0.6 + rnd() * 1.1
          const x = (rnd() - 0.5) * 0.6
          const z = (rnd() - 0.5) * 0.6
          strut(g, 0, 0, 0, x, h, z, 0.04, stem)
          part(g, S.sph, bulb, x, h, z, 0.14 + rnd() * 0.08)
        }
      })
    },
    crystals() {
      const cm = crystalMat()
      scatter(cnt(12), { r: 2, max: 1.0 }, (g) => {
        const n = 3 + Math.floor(rnd() * 3)
        for (let k = 0; k < n; k++) {
          const h = 1 + rnd() * 2.4
          const w = 0.25 + rnd() * 0.35
          const a = rnd() * TAU
          const d = k ? 0.3 + rnd() * 0.6 : 0
          part(g, S.oct, cm, Math.cos(a) * d, h * 0.35, Math.sin(a) * d, w, h * 0.5, w, (rnd() - 0.5) * 0.6, rnd() * 3, (rnd() - 0.5) * 0.6)
        }
      })
    },
    giantCrystals() {
      const cm = crystalMat()
      scatter(cnt(4), { r: 5, min: 0.3, max: 1.0 }, (g) => {
        const n = 1 + Math.floor(rnd() * 3)
        for (let k = 0; k < n; k++) {
          const h = 7 + rnd() * 8
          const w = 1.4 + rnd() * 1.4
          const a = rnd() * TAU
          const d = k ? 2 + rnd() : 0
          part(g, S.oct, cm, Math.cos(a) * d, h * 0.38, Math.sin(a) * d, w, h * 0.5, w, (rnd() - 0.5) * 0.35, rnd() * 3, (rnd() - 0.5) * 0.35)
        }
        solid(g, 2, 10)
      })
    },
    floatingRocks() {
      scatter(cnt(12), { r: 2, max: 1.0 }, (g, i, n) => {
        floaters.push({
          p: g.position.clone().addScaledVector(n, 5 + rnd() * 12),
          n,
          q: new Quaternion().setFromEuler(_e.set(rnd() * 3, rnd() * 3, rnd() * 3)),
          s: 0.8 + rnd() * 2.2,
          ph: rnd() * TAU,
        })
      })
    },
    islands() {
      scatter(cnt(6), { r: 7, max: 0.95 }, (g) => {
        const s = 3.5 + rnd() * 3
        part(g, S.sph, M('#f2d38a', { flatShading: true }), 0, -s * 0.12, 0, s, s * 0.32, s)
        part(g, S.sph, M('#4fbf4a', { flatShading: true }), 0, s * 0.08, 0, s * 0.7, s * 0.18, s * 0.7)
        if (rnd() < 0.7) {
          const sub = new Group()
          sub.position.set((rnd() - 0.5) * s * 0.6, s * 0.15, (rnd() - 0.5) * s * 0.6)
          g.add(sub)
          palmAt(sub, 3.5 + rnd() * 2)
        }
        solid(g, s * 0.75, s * 0.2)
      })
    },
    palmTrees() {
      scatter(cnt(8), { r: 2, max: 1.0 }, (g) => {
        palmAt(g, 4 + rnd() * 2)
        solid(g, 0.3, 4)
      })
    },
    coral() {
      scatter(cnt(10), { r: 1.5, max: 1.0 }, (g) => {
        const c = M(pick(['#ff6a8a', '#ffa04a', '#c45aff', '#ff5ad0', '#5ae0ff']), { flatShading: true, roughness: 0.6 })
        const n = 5 + Math.floor(rnd() * 3)
        for (let k = 0; k < n; k++) {
          const a = rnd() * TAU
          const tilt = 0.2 + rnd() * 0.5
          const L = 0.8 + rnd() * 1.2
          const x = Math.cos(a) * Math.sin(tilt) * L
          const y = Math.cos(tilt) * L
          const z = Math.sin(a) * Math.sin(tilt) * L
          strut(g, 0, 0, 0, x, y, z, 0.12, c)
          part(g, S.sph, c, x, y, z, 0.2)
        }
      })
    },
    lighthouse() {
      scatter(1, { r: 4, min: 0.25, max: 0.45 }, (g) => {
        const Rd = M('#e8322f')
        const W = M('#ffffff')
        for (let k = 0; k < 4; k++) {
          const r0 = 1.3 - k * 0.15
          part(g, S.cyl, k % 2 ? W : Rd, 0, 1.5 + k * 3, 0, r0, 3, r0)
        }
        part(g, S.cyl, M('#2a2d36'), 0, 12.15, 0, 1.25, 0.3, 1.25)
        part(g, S.cyl, N('#fff6a0', 2.4), 0, 13, 0, 0.75, 1.4, 0.75)
        part(g, S.cone, Rd, 0, 14.2, 0, 1.0, 1.1, 1.0)
        solid(g, 1.3, 14)
        const piv = new Group()
        piv.position.set(0, 13, 0)
        live(g).add(piv)
        const beamMat = glow('#fff2a8', 0.22)
        beamMat.fog = false
        extraMats.push(beamMat)
        const beamGeo = new ConeGeometry(3.2, 34, 12, 1, true).rotateZ(Math.PI / 2).translate(17, 0, 0)
        trashGeo.push(beamGeo)
        piv.add(new Mesh(beamGeo, beamMat))
        const b2 = new Mesh(beamGeo, beamMat)
        b2.rotation.y = Math.PI
        piv.add(b2)
        spinners.push({ o: piv, axis: 'y', sp: 0.9 })
      })
    },
    deadTrees() {
      const eyes = NP(D.accent, 3, 1.3, 0.2, 1.1)
      scatter(cnt(10), { r: 2.2, max: 1.0 }, (g) => {
        const T = M('#3a3036', { flatShading: true })
        const h = 3 + rnd() * 2
        strut(g, 0, 0, 0, 0.3, h, 0, 0.28, T)
        for (let k = 0; k < 4; k++) {
          const y = h * (0.45 + rnd() * 0.5)
          const a = rnd() * TAU
          const L = 0.8 + rnd() * 1.2
          const x0 = (0.3 * y) / h
          strut(g, x0, y, 0, x0 + Math.cos(a) * L, y + L * 0.7, Math.sin(a) * L, 0.08, T)
        }
        if (rnd() < 0.5) {
          part(g, S.sph, eyes, 0.165 + 0.12, h * 0.55, 0.29, 0.07)
          part(g, S.sph, eyes, 0.165 - 0.12, h * 0.55, 0.29, 0.07)
        }
        solid(g, 0.3, h)
      })
    },
    gravestones() {
      const St = M('#8a8f99', { flatShading: true })
      const Mo = M('#3a3530')
      scatter(cnt(14), { r: 1, max: 0.9, gap: 0.6 }, (g) => {
        if (rnd() < 0.7) {
          part(g, S.box, St, 0, 0.55, 0, 0.8, 1.2, 0.22, (rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.2)
          part(g, S.cyl, St, 0, 1.15, 0, 0.4, 0.22, 0.4, Math.PI / 2)
        } else {
          part(g, S.box, St, 0, 0.7, 0, 0.18, 1.4, 0.18)
          part(g, S.box, St, 0, 1.0, 0, 0.8, 0.18, 0.18)
        }
        part(g, S.box, Mo, 0, 0.02, 0.75, 0.9, 0.15, 1.3)
        solid(g, 0.45, 1.3)
      })
    },
    neonTowers() {
      const n1 = N(D.accent, 2.6)
      const n2 = N('#ff2adc', 2.6)
      scatter(cnt(6), { r: 5, min: 0.3, max: 1.0 }, (g) => {
        const w = 3 + rnd() * 2.5
        const h = 12 + rnd() * 16
        const Dk = M('#1a1f2a', { metalness: 0.6, roughness: 0.35 })
        const sink = 0.4
        part(g, S.box, Dk, 0, h / 2 - sink, 0, w, h, w)
        const ed = rnd() < 0.5 ? n1 : n2
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(g, S.box, ed, (sx * w) / 2, h / 2 - sink, (sz * w) / 2, 0.15, h, 0.15)
        for (let y = 3; y < h - 1; y += 3) part(g, S.box, rnd() < 0.5 ? n1 : n2, 0, y, 0, w + 0.08, 0.25, w + 0.08)
        strut(g, 0, h - sink, 0, 0, h + 3, 0, 0.08, Dk)
        part(g, S.sph, blinkMat(), 0, h + 3.1, 0, 0.2)
        solid(g, w * 0.6, h)
      })
    },
    robots() {
      const eye = NP(D.accent, 2.8, 2, 0.5, 1.1)
      scatter(cnt(5), { r: 1.5, max: 0.8 }, (g) => {
        const B = M(pick(['#c8ccd6', '#e8ebf2', mixHex(D.accent, '#ffffff', 0.6)]), { metalness: 0.5, roughness: 0.35 })
        const K = M('#2a2d36', { metalness: 0.5 })
        part(g, S.box, K, -0.3, 0.5, 0, 0.3, 1, 0.3)
        part(g, S.box, K, 0.3, 0.5, 0, 0.3, 1, 0.3)
        part(g, S.box, B, 0, 1.6, 0, 1.3, 1.2, 0.9)
        part(g, S.box, B, 0, 2.55, 0, 0.9, 0.7, 0.8)
        part(g, S.box, eye, 0, 2.6, 0.41, 0.65, 0.16, 0.04)
        strut(g, 0, 2.9, 0, 0, 3.4, 0, 0.04, K)
        part(g, S.sph, eye, 0, 3.45, 0, 0.1)
        for (const sx of [-1, 1]) part(g, S.box, K, sx * 0.8, 1.6, 0.1, 0.22, 1.0, 0.22, -0.3)
        part(g, S.cyl, eye, 0, 1.7, 0.46, 0.18, 0.04, 0.18, Math.PI / 2)
        solid(g, 0.7, 3)
      })
    },
    boostPads() {
      const ar = NP(D.accent, 2.8, 3, 0.5, 1.1)
      scatter(cnt(6), { r: 2.5, max: 0.7 }, (g) => {
        part(g, S.cyl, M('#20242e', { metalness: 0.5, roughness: 0.4 }), 0, 0.02, 0, 2, 0.2, 2)
        for (const z of [-0.7, 0.2]) {
          part(g, S.box, ar, 0.45, 0.14, z, 1.3, 0.06, 0.28, 0, Math.PI / 4)
          part(g, S.box, ar, -0.45, 0.14, z, 1.3, 0.06, 0.28, 0, -Math.PI / 4)
        }
        part(g, tor(0.05), ar, 0, 0.13, 0, 1.9, 1.9, 1.9, Math.PI / 2)
        const dir = new Vector3(0, 0, 1).applyQuaternion(g.quaternion)
        hz('boost', g, 0.2, 2, { dx: dir.x, dy: dir.y, dz: dir.z })
      })
    },
    candyCanes() {
      const Rd = M('#ff2a4a', { roughness: 0.3 })
      const W = M('#ffffff', { roughness: 0.3 })
      scatter(cnt(8), { r: 1.2, max: 1.0 }, (g) => {
        const s = 1 + rnd() * 0.8
        for (let k = 0; k < 6; k++) part(g, S.cyl, k % 2 ? W : Rd, 0, (k + 0.5) * 0.5 * s, 0, 0.22 * s, 0.5 * s, 0.22 * s)
        part(g, htor(0.36), Rd, 0.6 * s, 3 * s, 0, 0.6 * s)
        solid(g, 0.25 * s, 3 * s)
      })
    },
    lollipops() {
      scatter(cnt(8), { r: 1.4, max: 1.0 }, (g) => {
        const s = 0.9 + rnd() * 0.7
        const c = pick(['#ff5aa8', '#5ad8ff', '#ffe14a', '#7aff8a', '#c46bff'])
        const W = M('#ffffff')
        part(g, S.cyl, W, 0, 1.4 * s, 0, 0.08 * s, 2.8 * s, 0.08 * s)
        part(g, S.cyl, M(c, { roughness: 0.25 }), 0, 3.6 * s, 0, 1.05 * s, 0.3 * s, 1.05 * s, Math.PI / 2)
        for (const rr of [0.75, 0.42]) for (const z of [-1, 1]) part(g, tor(0.12), W, 0, 3.6 * s, z * 0.15 * s, rr * s)
        solid(g, 0.12 * s, 4 * s)
      })
    },
    gumdrops() {
      scatter(cnt(16), { r: 0.9, max: 1.0, gap: 0.4 }, (g) => {
        part(g, S.gum, M(pick(['#ff5aa8', '#5ad8ff', '#ffe14a', '#7aff8a', '#ff8a3a', '#c46bff']), { roughness: 0.25 }), 0, -0.05, 0, 0.6 + rnd() * 0.7)
      })
    },
    chocolateRiver() {
      const ch = M('#6a3a1e', { roughness: 0.25, metalness: 0.1 })
      let th = (CLEAR + 6) / R
      let ph = rnd() * TAU
      for (let k = 0; k < 14; k++) {
        const n = dirTP(th, ph, new Vector3())
        capAt(n, 3.2, ch, 0.17)
        taken.push({ n, r: 3.2 })
        th = Math.min(FENCE - 0.05, Math.max((CLEAR + 4) / R, th + (rnd() - 0.4) * 0.04))
        ph += 2.6 / (R * Math.sin(th))
      }
    },
    ringArches() {
      const A = N(D.accent, 2.4)
      const B = M(D.color, { metalness: 0.5, roughness: 0.3 })
      scatter(cnt(3), { r: 6, max: 0.8 }, (g) => {
        const s = 4.5 + rnd() * 3.5
        part(g, htor(0.07), A, 0, -0.3, 0, s)
        part(g, htor(0.04), B, 0, -0.3, 0.6, s * 0.88)
        for (const x of [-s, s]) part(g, S.cyl, B, x, 0.1, 0, 0.6, 0.5, 0.6)
      })
    },
    goldPiles() {
      const Au = M('#ffcf3a', { metalness: 0.85, roughness: 0.3 })
      const coin = M('#ffe066', { metalness: 0.85, roughness: 0.25, emissive: '#7a5a00', emissiveIntensity: 0.3 })
      scatter(cnt(8), { r: 2.5, max: 0.9 }, (g) => {
        const s = 1 + rnd() * 1.5
        part(g, S.hemi, Au, 0, -0.1, 0, s * 1.3, s * 0.7, s * 1.3)
        for (let k = 0; k < 6; k++) {
          const a = rnd() * TAU
          const d = rnd() * s * 0.9
          const y = Math.sqrt(Math.max(0, 1 - (d / (s * 1.3)) ** 2)) * s * 0.7 - 0.05
          part(g, S.cyl, coin, Math.cos(a) * d, y, Math.sin(a) * d, 0.3, 0.07, 0.3, (rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6)
        }
        if (rnd() < 0.6) part(g, S.oct, N(pick(['#ff3a5a', '#3aff8a', '#3a8aff']), 2), 0, s * 0.75, 0, 0.3, 0.45, 0.3)
        solid(g, s, s * 0.6)
      })
    },
    temple() {
      scatter(1, { r: 11, min: 0.28, max: 0.45 }, (g) => {
        const St = M('#e8d8a8', { flatShading: true })
        const Au = M('#ffcf3a', { metalness: 0.85, roughness: 0.3 })
        let y = -0.6
        for (const [w, mat] of [[16, St], [13, St], [10, St], [7.5, Au]]) {
          part(g, S.box, mat, 0, y + 0.75, 0, w, 1.5, w)
          y += 1.5
        }
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) part(g, S.cyl, St, sx * 2.6, y + 1.6, sz * 2.6, 0.35, 3.2, 0.35)
        part(g, S.box, Au, 0, y + 3.35, 0, 7, 0.4, 7)
        part(g, S.pyr, Au, 0, y + 4.6, 0, 4.6, 2.2, 4.6, 0, Math.PI / 4)
        part(g, S.sph, NP('#fff3a8', 3, 1.5, 0.6, 1.1), 0, y + 1.3, 0, 0.8)
        for (let k = 0; k < 4; k++) part(g, S.box, St, 0, -0.6 + 0.375 + k * 0.75, 8 + 1.6 - k * 0.8, 3, 0.75, 1.6)
        solid(g, 8, 6)
      })
    },
    cloudPuffs() {
      const Wc = M('#fff4ff', { roughness: 0.9, emissive: '#ffffff', emissiveIntensity: 0.08 })
      const Pc = M(mixHex(D.accent, '#ffffff', 0.55), { roughness: 0.9 })
      scatter(cnt(12), { r: 3, max: 1.0 }, (g) => {
        const lift = rnd() < 0.4 ? 2 + rnd() * 5 : 0
        const n = 4 + Math.floor(rnd() * 3)
        for (let k = 0; k < n; k++) part(g, S.sph, rnd() < 0.6 ? Wc : Pc, (rnd() - 0.5) * 3, lift + 0.4 + rnd() * 0.8, (rnd() - 0.5) * 3, 0.8 + rnd() * 1.1)
      })
    },
    starShards() {
      const st = NP('#ffe66b', 2.6, 1.2, 0.6, 1.1)
      const st2 = N(D.accent, 2.6)
      scatter(cnt(8), { r: 1.5, max: 1.0 }, (g) => {
        const s = 0.9 + rnd() * 0.9
        part(g, S.star, rnd() < 0.5 ? st : st2, 0, s * 0.8, 0, s, s, s, (rnd() - 0.5) * 0.5, rnd() * 3, (rnd() - 0.5) * 0.5)
      })
    },
    jungle() {
      scatter(cnt(20), { r: 3, max: 1.05 }, (g) => {
        if (rnd() < 0.7) treeAt(g, 4 + rnd() * 3, true)
        else bush(g)
      })
    },
    dinoBones() {
      const B = M('#f2ead8', { flatShading: true })
      const K = M('#3a3530')
      scatter(cnt(2), { r: 4.5, max: 0.8 }, (g) => {
        part(g, S.cyl, B, 0, 1.3, 0, 0.14, 6, 0.14, Math.PI / 2)
        for (let k = 0; k < 6; k++) part(g, htor(0.08), B, 0, 0, -1.5 + k * 0.6, 1.3 - Math.abs(k - 2.5) * 0.12)
        part(g, S.box, B, 0, 1.0, 3.4, 0.8, 0.7, 1.3)
        part(g, S.box, B, 0, 0.55, 3.6, 0.7, 0.2, 1.1)
        part(g, S.box, K, 0.41, 1.15, 3.5, 0.02, 0.22, 0.22)
        part(g, S.box, K, -0.41, 1.15, 3.5, 0.02, 0.22, 0.22)
        for (let k = 0; k < 4; k++) part(g, S.box, B, 0, 1.2 - k * 0.25, -3.2 - k * 0.6, 0.3 - k * 0.05, 0.3, 0.4)
        solid(g, 1.3, 1.4)
      })
    },
    dinos() {
      scatter(cnt(3), { r: 4.5, max: 0.8 }, (g) => {
        const C = M(pick([D.accent, '#5aa83a', '#3a8a6a']), { flatShading: true })
        const Sp = M(mixHex(D.accent, '#ffd23d', 0.5), { flatShading: true })
        const K = M('#1a1a22')
        part(g, S.sph, C, 0, 2.3, 0, 1.2, 1.05, 2.0)
        strut(g, 0, 2.7, 1.5, 0, 5.0, 2.6, 0.42, C)
        part(g, S.box, C, 0, 5.2, 3.0, 0.7, 0.7, 1.3)
        part(g, S.sph, K, 0.36, 5.4, 3.2, 0.09)
        part(g, S.sph, K, -0.36, 5.4, 3.2, 0.09)
        part(g, S.cone, C, 0, 2.0, -3.0, 0.75, 2.8, 0.75, -Math.PI / 2 - 0.2)
        for (const x of [-0.65, 0.65]) for (const z of [-0.9, 0.9]) part(g, S.cyl, C, x, 0.8, z, 0.32, 1.7, 0.32)
        for (let k = 0; k < 5; k++) {
          const z = 1.2 - k * 0.7
          part(g, S.cone, Sp, 0, 2.3 + 1.05 * Math.sqrt(Math.max(0, 1 - (z / 2) ** 2)) + 0.15, z, 0.22, 0.6, 0.22)
        }
        solid(g, 1.5, 4)
      })
    },
    portals() {
      const R1 = N(D.accent, 2.8)
      const St = M('#2a2433', { flatShading: true })
      let pmat = null
      scatter(cnt(3), { r: 3, max: 0.75 }, (g) => {
        part(g, S.box, St, 0, 0.2, 0, 3.2, 0.4, 1.2)
        part(g, tor(0.09), R1, 0, 2.6, 0, 2.2)
        if (!pmat) {
          pmat = new MeshBasicMaterial({ map: S.tex.spiral, color: new Color(D.accent).multiplyScalar(1.6), transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false })
          extraMats.push(pmat)
        }
        const disc = new Mesh(S.plane, pmat)
        disc.position.set(0, 2.6, 0)
        disc.scale.setScalar(4.3)
        live(g).add(disc)
        spinners.push({ o: disc, axis: 'z', sp: 1.5 })
      })
    },
    monolith() {
      scatter(1, { r: 2.5, min: 0.22, max: 0.35 }, (g) => {
        part(g, S.box, M('#050508', { metalness: 0.6, roughness: 0.15 }), 0, 4.2, 0, 1.4, 9, 3.4)
        const e = NP(D.accent, 2.6, 0.8, 0.4, 1.1)
        for (const sz of [-1, 1]) part(g, S.box, e, 0, 4.2, sz * 1.72, 1.45, 9, 0.06)
        part(g, S.box, e, 0, 8.72, 0, 1.45, 0.06, 3.45)
        solid(g, 1.8, 9)
      })
    },
    rainbowArches() {
      const m = M('#ffffff', { vertexColors: true, roughness: 0.4, emissive: '#222222' })
      scatter(cnt(3), { r: 7, max: 0.85 }, (g) => part(g, S.rainbowArch, m, 0, -0.4, 0, 5 + rnd() * 3))
    },
    unicornStatue() {
      scatter(1, { r: 3, min: 0.24, max: 0.36 }, (g) => {
        const Mb = M('#f4f0ff', { roughness: 0.3 })
        const rb = ['#ff5a7a', '#ffb03a', '#ffe14a', '#5aff9a', '#5a9aff']
        part(g, S.cyl, M('#c8c0e0'), 0, 0.6, 0, 1.7, 1.2, 1.7)
        part(g, S.box, Mb, 0, 2.6, 0, 0.9, 1.0, 2.2)
        for (const x of [-0.3, 0.3]) for (const z of [-0.8, 0.8]) part(g, S.box, Mb, x, 1.65, z, 0.25, 0.9, 0.25)
        strut(g, 0, 2.9, 0.9, 0, 3.9, 1.4, 0.3, Mb)
        part(g, S.box, Mb, 0, 4.0, 1.75, 0.5, 0.5, 0.9)
        part(g, S.cone, N('#ffd23d', 2), 0, 4.35, 2.05, 0.09, 0.8, 0.09, 0.6)
        for (let k = 0; k < 5; k++) part(g, S.box, M(rb[k]), 0, 3.0 + k * 0.22, 0.95 + k * 0.12, 0.16, 0.25, 0.3)
        for (let k = 0; k < 4; k++) part(g, S.box, M(rb[k]), 0, 2.8 - k * 0.3, -1.2 - k * 0.15, 0.18, 0.3, 0.25)
        solid(g, 1.7, 4.5)
      })
    },
  }

  // --- Landing area -----------------------------------------------------------------------------------------
  function buildPad() {
    const g = anchorN(UP.clone(), 0)
    part(g, S.cyl, M('#1a2448', { roughness: 0.5, metalness: 0.2 }), 0, -0.1, 0, 6, 0.5, 6)
    part(g, tor(0.023), N('#ffffff', 2.4), 0, 0.16, 0, 5.3, 5.3, 5.3, Math.PI / 2)
    part(g, tor(0.03), N('#bfe8ff', 1.4), 0, 0.16, 0, 2.6, 2.6, 2.6, Math.PI / 2)
    const lights = NP('#ffffff', 3.2, 3, 0.4, 1)
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * TAU
      part(g, S.sph, lights, Math.cos(a) * 5.75, 0.2, Math.sin(a) * 5.75, 0.16)
    }
    collLocal(g, 0, -0.1, 0, RAPIER.ColliderDesc.cylinder(0.25, 6))
  }
  function buildRocket() {
    const g = anchorXZ(-14, -1, 0)
    const W = M('#f6f7fb', { roughness: 0.35 })
    const Rd = M('#e8322f', { roughness: 0.4 })
    const Gy = M('#c8ccd6', { metalness: 0.5, roughness: 0.35 })
    const Nv = M('#1a2448')
    part(g, S.rocket, W, 0, 0, 0, 1)
    part(g, S.cyl, Rd, 0, 5, 0, 2.5, 0.7, 2.5)
    part(g, S.cyl, Rd, 0, 10.2, 0, 2.5, 0.7, 2.5)
    part(g, S.cone, Rd, 0, 15.9, 0, 0.92, 1, 0.92)
    for (const deg of [60, 180, 300]) {
      const a = (deg * Math.PI) / 180
      const c = Math.cos(a)
      const s = Math.sin(a)
      part(g, S.box, Rd, c * 2.9, 3.4, s * 2.9, 2.2, 3.2, 0.22, 0, -a)
      strut(g, c * 2.0, 3.6, s * 2.0, c * 4.2, 0.2, s * 4.2, 0.22, Gy)
      part(g, S.cyl, Gy, c * 4.2, 0.08, s * 4.2, 0.6, 0.15, 0.6)
    }
    for (const y of [7.4, 9.0]) {
      part(g, S.cyl, Nv, 2.4, y, 0, 0.6, 0.2, 0.6, 0, 0, Math.PI / 2)
      part(g, tor(0.16), M('#ffffff'), 2.47, y, 0, 0.62, 0.62, 0.62, 0, Math.PI / 2)
    }
    part(g, S.box, M('#3a4560'), 2.35, 4.1, 0, 0.3, 2.4, 1.5)
    part(g, S.sph, N('#5aff8a', 2.5), 2.5, 5.6, 0, 0.14)
    const ramp = part(g, S.box, M('#b8bec9', { metalness: 0.4, roughness: 0.4 }), 5.05, 1.475, 0, 5.84, 0.16, 1.6, 0, 0, Math.atan2(-2.85, 5.1))
    for (const z of [-0.8, 0.8]) part(g, S.box, Rd, 5.05, 1.6, z, 5.84, 0.1, 0.08, 0, 0, Math.atan2(-2.85, 5.1))
    collLocal(g, 0, 9, 0, RAPIER.ColliderDesc.cylinder(7, 2.45))
    colliderAt(ramp, RAPIER.ColliderDesc.cuboid(2.92, 0.08, 0.8))
    const foot = g.localToWorld(new Vector3(7.9, 0, 0))
    return { x: foot.x, z: foot.z }
  }
  function paintSign(c, desc, rar) {
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    const line = (txt, px, y, fill, maxW) => {
      let s = px
      const font = () => `700 ${s}px Fredoka, "Arial Black", sans-serif`
      ctx.font = font()
      while (ctx.measureText(txt).width > maxW && s > 20) {
        s -= 4
        ctx.font = font()
      }
      ctx.lineWidth = s * 0.14
      ctx.strokeStyle = '#0b1a3a'
      ctx.strokeText(txt, c.width / 2, y)
      ctx.fillStyle = fill
      ctx.fillText(txt, c.width / 2, y)
    }
    line('WELCOME TO', 70, c.height * 0.2, '#ffffff', c.width * 0.8)
    line(String(desc.name || 'PLANET').toUpperCase(), 150, c.height * 0.5, '#ffffff', c.width * 0.92)
    ctx.shadowColor = rar.glow
    ctx.shadowBlur = 24
    line(`${rar.name} PLANET`, 84, c.height * 0.81, rar.color, c.width * 0.85)
    ctx.shadowBlur = 0
  }
  function buildSign(desc) {
    const g = anchorXZ(0, 13, 0)
    const W = M('#ffffff', { roughness: 0.4 })
    for (const x of [-4.6, 4.6]) {
      part(g, S.cyl, W, x, 3.5, 0, 0.18, 7, 0.18)
      part(g, S.sph, W, x, 7.2, 0, 0.38)
      collLocal(g, x, 3.5, 0, RAPIER.ColliderDesc.cylinder(3.5, 0.25))
    }
    part(g, S.boardTrim, M('#ffffff', { roughness: 0.5 }), 0, 4.6, 0.12, 1)
    part(g, S.board, M('#1a2a5a', { roughness: 0.6 }), 0, 4.6, 0, 1)
    collLocal(g, 0, 4.6, 0, RAPIER.ColliderDesc.cuboid(5.2, 2.6, 0.25))
    const rar = rarityOf(desc.rarity)
    const c = canvas(1024, 490)
    paintSign(c, desc, rar)
    const t = tex(c)
    signTex = t
    trashTex.push(t)
    fontReady.then(() => {
      if (signTex !== t) return
      paintSign(c, desc, rar)
      t.needsUpdate = true
    })
    const geo = new PlaneGeometry(9.4, 4.5)
    trashGeo.push(geo)
    const mat = new MeshBasicMaterial({ map: t, transparent: true, fog: false, toneMapped: false })
    extraMats.push(mat)
    const m = new Mesh(geo, mat)
    m.position.set(0, 4.6, -0.22)
    m.rotation.y = Math.PI
    live(g).add(m)
  }
  function buildFence() {
    if (!body) return
    const segs = 40
    const half = (Math.PI * R * Math.sin(FENCE)) / segs + 0.4
    const t = new Vector3()
    const b = new Vector3()
    const n = new Vector3()
    for (let i = 0; i < segs; i++) {
      const ph = (i / segs) * TAU
      dirTP(FENCE, ph, n)
      t.set(-Math.sin(ph), 0, Math.cos(ph))
      b.crossVectors(t, n)
      _m.makeBasis(t, n, b)
      _q2.setFromRotationMatrix(_m)
      _p.copy(O).addScaledVector(n, R + 2.5)
      world.createCollider(RAPIER.ColliderDesc.cuboid(half, 4, 0.4).setTranslation(_p.x, _p.y, _p.z).setRotation({ x: _q2.x, y: _q2.y, z: _q2.z, w: _q2.w }), body)
    }
  }
  function buildGround(desc) {
    const st = GROUND[desc.ground] ? desc.ground : 'rock'
    const G = GROUND[st]
    const geo = new SphereGeometry(R, 96, 44, 0, TAU, 0, Math.PI * 0.6)
    const pos = geo.attributes.position
    const n = pos.count
    const cols = new Float32Array(n * 3)
    const glowA = new Float32Array(n)
    const c1 = new Color(desc.color)
    const c2 = new Color(desc.accent)
    const c = new Color()
    const sd = (seedOf(desc.id || 'x') % 1000) * 0.37
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const n1 = fbm3(x * 0.06 + sd, y * 0.06, z * 0.06)
      const n2 = fbm3(x * 0.15, y * 0.15 + sd, z * 0.15)
      let bump = G.bump * (n1 - 0.5) * 2
      bump *= smooth(5, 10, Math.hypot(x, z)) // flat under the pad
      const k = (R + bump) / R
      pos.setXYZ(i, x * k, y * k, z * k)
      glowA[i] = paintGround(st, c, c1, c2, n1, n2, x, y, z)
      cols[i * 3] = c.r
      cols[i * 3 + 1] = c.g
      cols[i * 3 + 2] = c.b
    }
    geo.setAttribute('color', new Float32BufferAttribute(cols, 3))
    geo.setAttribute('aGlow', new Float32BufferAttribute(glowA, 1))
    geo.computeVertexNormals()
    trashGeo.push(geo)
    const mat = std('#ffffff', { vertexColors: true, flatShading: true, roughness: G.rough, metalness: G.metal, fog: false })
    mat.onBeforeCompile = groundPatch
    mat.customProgramCacheKey = () => 'planetGround'
    extraMats.push(mat)
    const m = new Mesh(geo, mat)
    m.position.copy(O)
    m.receiveShadow = true
    perBuild.add(m)
  }

  // --- Sky ----------------------------------------------------------------------------------------------------
  function ensure() {
    if (S) return
    S = makeShared()
    sky = new Mesh(
      new SphereGeometry(450, 32, 16),
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        uniforms: {
          uTop: { value: new Color() },
          uHor: { value: new Color() },
          uSunDir: { value: SUN.clone() },
          uSun2Dir: { value: new Vector3(-0.25, 0.32, 0.92).normalize() },
          uSunCol: { value: new Color('#fff2d8') },
          uStars: { value: 0 },
          uSun2: { value: 0 },
          uTime: { value: 0 },
          uFlash: { value: 0 },
        },
        vertexShader: skyVert,
        fragmentShader: skyFrag,
      }),
    )
    sky.position.copy(P)
    sky.renderOrder = -1
    sky.frustumCulled = false

    // weather
    const base = S.plane
    const wg = new InstancedBufferGeometry()
    wg.index = base.index
    wg.setAttribute('position', base.attributes.position)
    wg.setAttribute('uv', base.attributes.uv)
    const r = mulberry32(99)
    const s1 = new Float32Array(MAXW * 4)
    const s2 = new Float32Array(MAXW * 4)
    for (let i = 0; i < s1.length; i++) {
      s1[i] = r()
      s2[i] = r()
    }
    wg.setAttribute('aSeed', new InstancedBufferAttribute(s1, 4))
    wg.setAttribute('aSeed2', new InstancedBufferAttribute(s2, 4))
    wg.instanceCount = 0
    const v3 = () => ({ value: new Vector3() })
    weather = new Mesh(
      wg,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: 0.1 },
          uBox: { value: 40 },
          uBoxH: { value: 20 },
          uHOff: { value: 5 },
          uStretch: { value: 0 },
          uSpin: { value: 0 },
          uFlip: { value: 0 },
          uTw: { value: 0 },
          uSway: { value: 0 },
          uR: { value: 100 },
          uTornado: { value: 0 },
          uVel: v3(),
          uVar: v3(),
          uShift: v3(),
          uCenter: v3(),
          uUp: { value: new Vector3(0, 1, 0) },
          uT1: { value: new Vector3(1, 0, 0) },
          uT2: { value: new Vector3(0, 0, 1) },
          uO: v3(),
          uTor: v3(),
          uC1: { value: new Color() },
          uC2: { value: new Color() },
          uC3: { value: new Color() },
          uMap: { value: S.tex.dot },
          uOpacity: { value: 1 },
          uBoost: { value: 1 },
        },
        vertexShader: wxVert,
        fragmentShader: wxFrag,
      }),
    )
    weather.frustumCulled = false
    weather.renderOrder = 2

    // lightning bolt: a jagged chain, baked into one mesh
    const tmp = new Group()
    const bm = neon('#e6eeff', 4, { fog: false })
    let px = 0
    let pz = 0
    for (let k = 0; k < 9; k++) {
      const nx = k === 8 ? px * 0.3 : (r() - 0.5) * 5
      const nz = k === 8 ? pz * 0.3 : (r() - 0.5) * 5
      strut(tmp, px, k * 8, pz, nx, (k + 1) * 8, nz, 0.18, bm)
      if (k % 3 === 1) strut(tmp, px, k * 8, pz, px + (r() - 0.5) * 8, k * 8 + 5, pz + (r() - 0.5) * 8, 0.1, bm)
      px = nx
      pz = nz
    }
    bolt = bake(tmp)
    bolt.visible = false

    aurora = new Mesh(auroraGeo(), new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false, uniforms: { uTime: { value: 0 }, uA: { value: new Color('#5aff9a') }, uB: { value: new Color('#ff5ad0') } }, vertexShader: auroraVert, fragmentShader: auroraFrag }))
    aurora.position.copy(P)
    aurora.frustumCulled = false
    blackHole = new Mesh(S.plane, new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, fog: false, uniforms: { uTime: { value: 0 }, uA: { value: new Color('#b05aff') } }, vertexShader: holeVert, fragmentShader: holeFrag }))
    blackHole.position.copy(P).addScaledVector(new Vector3(-0.35, 0.55, 0.76).normalize(), 340)
    blackHole.lookAt(P)
    blackHole.scale.setScalar(190)
    skyRainbow = new Mesh(S.skyArcs, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }))
    skyRainbow.position.copy(P)
    skyRainbow.frustumCulled = false
    rings = new Mesh(S.ring, new MeshBasicMaterial({ map: S.tex.bands, transparent: true, depthWrite: false, side: DoubleSide, fog: false }))
    rings.rotation.x = 0.35
    rings.frustumCulled = false
    earthGlow = new Sprite(new SpriteMaterial({ map: S.tex.dot, color: '#6ab8ff', blending: AdditiveBlending, transparent: true, depthWrite: false, fog: false }))
    bodyMat = new MeshBasicMaterial({ vertexColors: true, fog: false })
    coinMat = std('#ffd23d', { metalness: 0.7, roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.5, fog: false })
    for (const o of [sky, weather, bolt, aurora, blackHole, skyRainbow, rings, earthGlow]) {
      o.visible = false
      group.add(o)
    }
  }
  function auroraGeo() {
    const pos = []
    const uv = []
    const idx = []
    const N = 64
    for (const [rad, a0, a1, h0, h1] of [[150, -1.0, 1.0, 55, 105], [185, -0.2, 2.2, 75, 140]]) {
      const b = pos.length / 3
      for (let i = 0; i <= N; i++) {
        const t = i / N
        const a = a0 + (a1 - a0) * t
        const x = Math.sin(a) * rad
        const z = Math.cos(a) * rad
        pos.push(x, h0, z, x, h1, z)
        uv.push(t, 0, t, 1)
        if (i < N) {
          const k = b + i * 2
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
        }
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    return g
  }
  function moonGeo(tint, seed) {
    const g = new IcosahedronGeometry(1, 2)
    const base = new Color(tint)
    return shadeFaces(g, (n, c) => {
      c.copy(base)
      const h = hash3(Math.round(n.x * 50) + seed, Math.round(n.y * 50), Math.round(n.z * 50))
      if (h > 0.8) c.multiplyScalar(0.62)
      else c.multiplyScalar(0.9 + 0.2 * h)
    })
  }
  function buildSky(desc) {
    const u = sky.material.uniforms
    const top = (desc.sky && desc.sky[0]) || '#05081a'
    const hor = (desc.sky && desc.sky[1]) || '#4f7bd6'
    u.uTop.value.set(top)
    u.uHor.value.set(hor)
    const tc = u.uTop.value
    u.uStars.value = Math.min(1, Math.max(0, 1 - (0.2126 * tc.r + 0.7152 * tc.g + 0.0722 * tc.b) * 8))
    const w = WEATHER[desc.weather]
    u.uSun2.value = w?.sun2 ? 1 : 0
    u.uFlash.value = 0
    sky.visible = true

    // Earth + two moons in one unlit vertex-colour mesh
    const parts = []
    const addBody = (geo, dir, dist, r) => {
      _p.copy(dir).normalize().multiplyScalar(dist).add(P)
      geo.applyMatrix4(_m.compose(_p, _q.identity(), _s.setScalar(r)))
      parts.push(geo)
      return _p
    }
    if (desc.showEarth) {
      const ep = addBody(S.earth.clone(), _d.set(0.42, 0.42, 0.8), 330, 55)
      earthGlow.position.copy(ep)
      earthGlow.scale.setScalar(55 * 2.9)
      earthGlow.visible = true
    }
    addBody(moonGeo(mixHex(desc.accent, '#bbbbc4', 0.5), 3), _d.set(-0.75, 0.5, 0.45), 360, 16)
    addBody(moonGeo(mixHex(desc.color, '#ffffff', 0.5), 11), _d.set(0.3, 0.8, -0.5), 380, 9)
    const merged = mergeGeometries(parts)
    for (const g of parts) g.dispose()
    trashGeo.push(merged)
    const bodies = new Mesh(merged, bodyMat)
    bodies.frustumCulled = false
    perBuild.add(bodies)

    if (desc.showRings) {
      rings.position.copy(O)
      rings.scale.setScalar(R * 2.4)
      rings.material.color.set(mixHex(desc.color, desc.accent, 0.4))
      rings.visible = true
    }
    if (w?.aurora) {
      aurora.material.uniforms.uB.value.set(desc.accent)
      aurora.visible = true
    }
    if (w?.blackhole) {
      blackHole.material.uniforms.uA.value.set(desc.accent)
      blackHole.visible = true
    }
    if (w?.rainbow || desc.ground === 'rainbow') skyRainbow.visible = true
  }
  function setupWeather(desc) {
    wx = WEATHER[desc.weather] || null
    if (!wx) return
    const u = weather.material.uniforms
    weather.visible = true
    weather.geometry.instanceCount = Math.min(MAXW, wx.n)
    u.uSize.value = wx.size
    u.uBox.value = wx.box ?? 40
    u.uBoxH.value = wx.boxH ?? 20
    u.uHOff.value = wx.hoff ?? 5
    u.uVel.value.fromArray(wx.vel ?? [0, 0, 0])
    u.uVar.value.fromArray(wx.vari ?? [0.3, 0.3, 0.3])
    u.uStretch.value = wx.stretch ?? 0
    u.uSpin.value = wx.spin ?? 0
    u.uFlip.value = wx.flip ?? 0
    u.uTw.value = wx.tw ?? 0
    u.uSway.value = wx.sway ?? 0
    u.uTornado.value = wx.tornado ? 1 : 0
    u.uOpacity.value = wx.op ?? 1
    u.uBoost.value = wx.boost ?? 1
    u.uMap.value = S.tex[wx.tex ?? 'dot']
    u.uC1.value.set(col(wx.cols[0]))
    u.uC2.value.set(col(wx.cols[1]))
    u.uC3.value.set(col(wx.cols[2]))
    u.uO.value.copy(O)
    u.uR.value = R - 0.05
    u.uShift.value.set(0, 0, 0)
    weather.material.blending = wx.add ? AdditiveBlending : NormalBlending
    hasLast = false
    if (wx.tornado) {
      const n = dirTP(32 / R, rnd() * TAU, new Vector3())
      tor0.copy(O).addScaledVector(n, R)
      u.uTor.value.copy(tor0)
      hazards.push({ kind: 'wind', x: tor0.x, y: tor0.y, z: tor0.z, r: 9 })
    }
    nextStrike = 2 + rnd() * 3
  }

  // --- Build / clear ------------------------------------------------------------------------------------------
  function build(desc) {
    clear()
    ensure()
    D = desc
    R = desc.radius || 110
    O.set(P.x, P.y - R, P.z)
    rnd = mulberry32(seedOf(String(desc.id || desc.name || 'planet')))
    crys = null
    blink = null
    hazards = []
    floaters = []
    coins = []
    perBuild = new Group()
    group.add(perBuild)
    statics = new Group()
    if (world) {
      body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed())
      world.createCollider(RAPIER.ColliderDesc.ball(R).setTranslation(O.x, O.y, O.z).setFriction(0.8), body)
    }
    buildGround(desc)
    buildFence()
    buildPad()
    const door = buildRocket()
    buildSign(desc)
    for (const f of desc.features || []) FEATURES[f]?.()

    // collectible coins (Goldora)
    if (desc.hazard === 'coins') {
      scatter(cnt(24), { r: 1, max: 0.85, gap: 0.5 }, (g, i, n) => {
        const h = hz('coin', g, 1.3, 1.2, { coin: coins.length })
        coins.push({ p: new Vector3(h.x, h.y, h.z), n, ph: rnd() * TAU, hidden: false })
      })
    }

    const baked = bake(statics, true)
    baked.traverse((o) => {
      if (o.isMesh) {
        o.receiveShadow = true
        trashGeo.push(o.geometry)
      }
    })
    perBuild.add(baked)
    statics = null

    if (floaters.length) {
      floatMesh = new InstancedMesh(S.rocks[1], M(mixHex(D.accent, '#555566', 0.4), { flatShading: true }), floaters.length)
      floatMesh.castShadow = true
      floatMesh.frustumCulled = false
      perBuild.add(floatMesh)
    }
    if (coins.length) {
      coinMesh = new InstancedMesh(S.coin, coinMat, coins.length)
      coinMesh.frustumCulled = false
      perBuild.add(coinMesh)
    }
    buildSky(desc)
    setupWeather(desc)
    group.visible = true
    built = true
    update(0, 0, P)

    const res = {
      spawn: { x: P.x, y: P.y + 0.2, z: P.z, yaw: 0 },
      pad: { x: P.x, z: P.z, r: 6 },
      rocketDoor: door,
      hazards,
      collect,
    }
    api.spawn = res.spawn
    api.pad = res.pad
    api.rocketDoor = door
    api.hazards = hazards
    return res
  }

  function collect(i) {
    const h = hazards[i]
    if (!h || h.kind !== 'coin' || h.taken) return false
    h.taken = true
    if (coins[h.coin]) coins[h.coin].hidden = true
    return true
  }

  function clear() {
    if (body) {
      if (world) removeBody(body)
      body = null
    }
    if (perBuild) {
      group.remove(perBuild)
      perBuild.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
      })
      perBuild = null
    }
    floatMesh = null
    coinMesh = null
    for (const g of trashGeo) g.dispose()
    trashGeo.length = 0
    for (const m of mats.values()) m.dispose()
    mats.clear()
    for (const m of extraMats) m.dispose()
    extraMats.length = 0
    for (const t of trashTex) t.dispose()
    trashTex.length = 0
    signTex = null
    taken.length = 0
    pulses.length = 0
    spinners.length = 0
    hazards = []
    floaters = []
    coins = []
    wx = null
    flashV = 0
    flick = 0
    if (S) for (const o of [sky, weather, bolt, aurora, blackHole, skyRainbow, rings, earthGlow]) o.visible = false
    group.visible = false
    built = false
  }

  // --- Per frame ----------------------------------------------------------------------------------------------
  const up = new Vector3()
  const t1 = new Vector3()
  const t2 = new Vector3()
  const ZAX = new Vector3(0, 0, 1)
  function strike(pp) {
    flashV = 1
    flick = 0.12
    const a = rnd() * TAU
    const ang = 0.15 + rnd() * 0.3
    _n.copy(up).multiplyScalar(Math.cos(ang)).addScaledVector(t1, Math.sin(ang) * Math.cos(a)).addScaledVector(t2, Math.sin(ang) * Math.sin(a)).normalize()
    bolt.position.copy(O).addScaledVector(_n, R)
    bolt.quaternion.setFromUnitVectors(UP, _n).multiply(_q.setFromAxisAngle(UP, rnd() * TAU))
    void pp
  }
  function update(dt, t, playerPos) {
    if (!built) return
    const pp = playerPos || P
    up.subVectors(pp, O)
    if (up.lengthSq() < 1e-6) up.set(0, 1, 0)
    up.normalize()
    t1.crossVectors(ZAX, up).normalize()
    t2.crossVectors(t1, up)
    sky.material.uniforms.uTime.value = t
    groundGlow.value = 1 + 0.25 * Math.sin(t * 1.7)

    if (wx) {
      const u = weather.material.uniforms
      if (hasLast) {
        _d.subVectors(pp, lastPos)
        if (_d.lengthSq() < 400) u.uShift.value.set(u.uShift.value.x + _d.dot(t1), u.uShift.value.y + _d.dot(up), u.uShift.value.z + _d.dot(t2))
      }
      lastPos.copy(pp)
      hasLast = true
      u.uTime.value = t
      u.uCenter.value.copy(pp)
      u.uUp.value.copy(up)
      u.uT1.value.copy(t1)
      u.uT2.value.copy(t2)
      if (wx.tornado) u.uTor.value.copy(tor0).addScaledVector(t1, Math.sin(t * 0.3) * 3).addScaledVector(t2, Math.cos(t * 0.23) * 3)
      if (wx.flash && dt > 0) {
        nextStrike -= dt
        if (nextStrike <= 0) {
          strike(pp)
          nextStrike = 2.5 + rnd() * 5
        }
      }
    }
    if (flick > 0) {
      flick -= dt
      if (flick <= 0) flashV = Math.max(flashV, 0.85)
    }
    flashV = Math.max(0, flashV - dt * 3.2)
    sky.material.uniforms.uFlash.value = flashV
    bolt.visible = flashV > 0.25

    for (const e of pulses) {
      const f = e.lo + (e.hi - e.lo) * (0.5 + 0.5 * Math.sin(t * e.sp + e.ph))
      if (e.ei) e.m.emissiveIntensity = f
      else e.m.color.copy(e.c0).multiplyScalar(f)
    }
    for (const s of spinners) s.o.rotation[s.axis] += s.sp * dt
    if (aurora.visible) aurora.material.uniforms.uTime.value = t
    if (blackHole.visible) blackHole.material.uniforms.uTime.value = t

    if (floatMesh) {
      for (let i = 0; i < floaters.length; i++) {
        const f = floaters[i]
        _p.copy(f.p).addScaledVector(f.n, Math.sin(t * 0.7 + f.ph) * 0.6)
        _q.setFromAxisAngle(f.n, t * 0.15 + f.ph).multiply(f.q)
        floatMesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(f.s)))
      }
      floatMesh.instanceMatrix.needsUpdate = true
    }
    if (coinMesh) {
      for (let i = 0; i < coins.length; i++) {
        const c = coins[i]
        _p.copy(c.p).addScaledVector(c.n, Math.sin(t * 2 + c.ph) * 0.15)
        _q.setFromUnitVectors(UP, c.n).multiply(_q2.setFromAxisAngle(UP, t * 2.5 + c.ph))
        coinMesh.setMatrixAt(i, _m.compose(_p, _q, _s.setScalar(c.hidden ? 0 : 1)))
      }
      coinMesh.instanceMatrix.needsUpdate = true
    }
  }

  // ground height on the sphere under (x, z) (world); below the equator returns the centre height
  function surfaceAt(x, z) {
    const dx = x - P.x
    const dz = z - P.z
    return P.y - R + Math.sqrt(Math.max(0, R * R - dx * dx - dz * dz))
  }

  const api = {
    group,
    build,
    clear,
    update,
    surfaceAt,
    collect,
    spawn: { x: P.x, y: P.y + 0.2, z: P.z, yaw: 0 },
    pad: { x: P.x, z: P.z, r: 6 },
    rocketDoor: { x: P.x - 6, z: P.z - 1 },
    hazards: [],
    get flash() {
      return flashV
    },
    get radius() {
      return R
    },
    get center() {
      return O
    },
  }
  return api
}
