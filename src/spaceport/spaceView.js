// What you see out of the rocket's windows. Everything is centred on the passenger room at C and the
// rocket "flies" by moving the scenery: a sky dome shader (day -> space -> nebula -> warp tunnel ->
// atmosphere entry), the launch site dropping away, clouds rushing down, Earth, a space station, a
// comet, an asteroid stream, a ringed gas giant on the left and the destination planet ahead.
//
// Local frame (relative to C, the group's origin; the group is never rotated):
//   +Z = travel direction ("ahead"), -Z = behind, +Y = up, -X = "left" (gas giant side), +X = "right".
// All materials are unlit (baked / shader shading, one fixed sun) and fog:false, so the set pieces look
// the same whatever the scene's lights, fog or day/night mode are doing.
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32, paintSoftDot, toTexture } from '../textures.js'

export const SPACE_CENTER = { x: 400, y: 500, z: 400 }
const SUN = new Vector3(0.5, 0.55, -0.65).normalize() // behind + up + right: lights what you see ahead / left / below
const DOME_R = 900
const ATMO_S = 1.08 // atmosphere shell radius / planet radius
const ATMO_F0 = Math.sqrt(1 - 1 / (ATMO_S * ATMO_S)) // -dot(n, v) at the planet's limb on the shell's far side
const DEG = Math.PI / 180

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
// Hex (sRGB) -> GLSL vec3 literal in linear space (what the shaders work in).
const v3 = (hex) => {
  const c = new Color(hex)
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`
}
const OUT = '#include <tonemapping_fragment>\n#include <colorspace_fragment>'

// --- Deterministic JS noise (planet faces, rock jitter) ------------------------------------------------
function ihash(a, b, c, s) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177) ^ Math.imul(s | 0, 1103515245)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
function vnoise(x, y, z, s) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const zi = Math.floor(z)
  let fx = x - xi
  let fy = y - yi
  let fz = z - zi
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  fz = fz * fz * (3 - 2 * fz)
  const h = (a, b, c) => ihash(xi + a, yi + b, zi + c, s)
  const x00 = lerp(h(0, 0, 0), h(1, 0, 0), fx)
  const x10 = lerp(h(0, 1, 0), h(1, 1, 0), fx)
  const x01 = lerp(h(0, 0, 1), h(1, 0, 1), fx)
  const x11 = lerp(h(0, 1, 1), h(1, 1, 1), fx)
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz)
}
function fbm3(x, y, z, s, oct = 4) {
  let a = 0.5
  let t = 0
  let n = 0
  for (let o = 0; o < oct; o++) {
    t += a * vnoise(x, y, z, s + o * 17)
    n += a
    x *= 2.03
    y *= 2.03
    z *= 2.03
    a *= 0.5
  }
  return t / n
}
// Moves every vertex by a hash of its position, so the duplicated corners of a flat-shaded mesh stay joined.
function jitter(geo, amt, seed) {
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const a = Math.round(x * 1000)
    const b = Math.round(y * 1000)
    const c = Math.round(z * 1000)
    p.setXYZ(i, x + (ihash(a, b, c, seed) - 0.5) * amt, y + (ihash(a, b, c, seed + 1) - 0.5) * amt, z + (ihash(a, b, c, seed + 2) - 0.5) * amt)
  }
  return geo
}

// --- Kit: flat-shaded parts with the fixed sun baked into vertex colours, merged to one mesh ----------
const _m = new Matrix4()
const _q = new Quaternion()
const _e = new Euler()
const _p = new Vector3()
const _s = new Vector3()
const _c = new Color()
function paintFaces(g, hex, { glow = false, vary = 0, rand = Math.random } = {}) {
  const n = g.attributes.normal
  const col = new Float32Array(n.count * 3)
  _c.set(hex)
  for (let i = 0; i < n.count; i += 3) {
    let k = 1
    if (!glow) {
      const d = n.getX(i) * SUN.x + n.getY(i) * SUN.y + n.getZ(i) * SUN.z
      k = 0.42 + 0.68 * Math.max(0, d) + 0.1 * n.getY(i)
    }
    if (vary) k *= 1 + (rand() - 0.5) * vary
    for (let j = 0; j < 3; j++) {
      col[(i + j) * 3] = _c.r * k
      col[(i + j) * 3 + 1] = _c.g * k
      col[(i + j) * 3 + 2] = _c.b * k
    }
  }
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
}
class Kit {
  constructor() {
    this.parts = []
  }
  // p = [x,y,z], r = euler [x,y,z], s = number | [x,y,z]
  add(geo, hex, p = [0, 0, 0], r = [0, 0, 0], s = 1, opts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const n of Object.keys(g.attributes)) if (n !== 'position') g.deleteAttribute(n)
    _m.compose(_p.set(p[0], p[1], p[2]), _q.setFromEuler(_e.set(r[0], r[1], r[2])), typeof s === 'number' ? _s.setScalar(s) : _s.set(s[0], s[1], s[2]))
    g.applyMatrix4(_m)
    g.computeVertexNormals() // non-indexed: flat face normals
    paintFaces(g, hex, opts)
    this.parts.push(g)
    return this
  }
  build(mat) {
    const g = mergeGeometries(this.parts)
    for (const p of this.parts) p.dispose()
    this.parts = []
    g.computeBoundingSphere()
    return new Mesh(g, mat)
  }
}
const vcMat = () => new MeshBasicMaterial({ vertexColors: true, fog: false })

// --- Canvas textures ----------------------------------------------------------------------------------
function srgbTex(c) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
function cloudPuffTex() {
  const S = 128
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')
  const r = mulberry32(21)
  for (let i = 0; i < 9; i++) {
    const x = S * (0.28 + r() * 0.44)
    const y = S * (0.36 + r() * 0.3)
    const rad = S * (0.16 + r() * 0.14)
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
    const shade = Math.round(235 + (y / S) * -30 + 20)
    g.addColorStop(0, `rgba(255,255,255,0.95)`)
    g.addColorStop(0.6, `rgba(${shade},${shade + 4},255,0.7)`)
    g.addColorStop(1, 'rgba(230,240,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  }
  return srgbTex(c)
}
function gasGiantTex() {
  const W = 512
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(W, H)
  const pal = ['#ff7a1a', '#ff9a3d', '#e05a10', '#ffc27a', '#ff8a2a', '#d94e0c'].map((h) => {
    const n = parseInt(h.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  })
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W
      const v = y / H
      const w = v + 0.012 * Math.sin(u * Math.PI * 6 + v * 30) + 0.02 * (fbm3(Math.cos(u * 6.2832) * 2, Math.sin(u * 6.2832) * 2, v * 9, 3, 3) - 0.5)
      const t = (((w * 11) % pal.length) + pal.length) % pal.length
      const i0 = Math.floor(t)
      const f = smooth(0.25, 0.75, t - i0)
      const a = pal[i0 % pal.length]
      const b = pal[(i0 + 1) % pal.length]
      const o = (y * W + x) * 4
      img.data[o] = lerp(a[0], b[0], f)
      img.data[o + 1] = lerp(a[1], b[1], f)
      img.data[o + 2] = lerp(a[2], b[2], f)
      img.data[o + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  // the big dark storm spot
  ctx.save()
  ctx.translate(W * 0.32, H * 0.63)
  ctx.scale(1, 0.5)
  for (const [rad, col] of [[34, '#c0451a'], [26, '#8a2f08'], [16, '#6a2204']]) {
    ctx.fillStyle = col
    ctx.beginPath()
    ctx.arc(0, 0, rad, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  return srgbTex(c)
}
function ringTex() {
  const W = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = 4
  const ctx = c.getContext('2d')
  const r = mulberry32(5)
  for (let x = 0; x < W; x++) {
    const u = x / W
    let a = 0.35 + 0.55 * fbm3(u * 14, 0.5, 0.5, 9, 3)
    if (u > 0.55 && u < 0.6) a *= 0.15 // a gap
    a *= smooth(0, 0.06, u) * smooth(1, 0.9, u)
    const l = 225 + r() * 30
    ctx.fillStyle = `rgba(${l},${l},${l},${a.toFixed(3)})`
    ctx.fillRect(x, 0, 1, 4)
  }
  return srgbTex(c)
}
function cometTailTex() {
  const W = 64
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  // canvas bottom = head end (v = 0), top = tail tip (v = 1)
  for (let y = 0; y < H; y++) {
    const t = 1 - y / H // 0 at the head .. 1 at the tip
    const half = (0.08 + 0.42 * Math.sqrt(t)) * W
    const a = Math.pow(1 - t, 1.6) * 0.95
    const g = ctx.createLinearGradient(W / 2 - half, 0, W / 2 + half, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.5, `rgba(255,255,255,${a.toFixed(3)})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, y, W, 1)
  }
  return srgbTex(c)
}
function panelTex() {
  const S = 64
  const c = document.createElement('canvas')
  c.width = c.height = S
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, S, S)
  g.addColorStop(0, '#24357e')
  g.addColorStop(1, '#16205a')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, S, S)
  ctx.fillStyle = '#4ff3ff'
  ctx.fillRect(0, 0, S, 3)
  ctx.fillRect(0, 0, 3, S)
  ctx.fillStyle = 'rgba(120,240,255,0.35)'
  ctx.fillRect(S / 2, 0, 1, S)
  ctx.fillRect(0, S / 2, S, 1)
  const t = toTexture(c, { srgb: true })
  t.repeat.set(6, 2)
  return t
}

// --- Shaders --------------------------------------------------------------------------------------------
const NOISE_GLSL = /* glsl */ `
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return s / 0.9375; }
`
const skyVert = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const skyFrag = /* glsl */ `
uniform float uDay, uSpace, uNebula, uWarp, uAtmo, uTime;
uniform vec3 uTint, uSun;
varying vec3 vDir;
${NOISE_GLSL}
float starLayer(vec3 d, float scale, float keep, float size) {
  vec3 p = d * scale; vec3 c = floor(p); vec3 f = fract(p) - 0.5;
  float h = hash13(c);
  if (h < 1.0 - keep) return 0.0;
  vec3 o = (vec3(hash13(c + 17.1), hash13(c + 31.7), hash13(c + 53.3)) - 0.5) * 0.6;
  float r = size * (0.45 + 0.55 * fract(h * 13.7));
  float tw = 0.6 + 0.4 * sin(uTime * (1.5 + h * 4.0) + h * 40.0);
  return smoothstep(r, 0.0, length(f - o)) * tw * (0.45 + 0.55 * fract(h * 7.3));
}
float streaks(vec3 d, float N, float seed, float th) {
  float u = (atan(d.y, d.x) / 6.2831853 + 0.5) * N;
  float cell = floor(u); float fu = fract(u) - 0.5;
  float h = hash13(vec3(cell, seed, 3.7));
  if (h < 0.4) return 0.0;
  float line = smoothstep(0.24, 0.0, abs(fu - (h - 0.5) * 0.4));
  float s = fract(log(th + 0.04) * 2.2 - uTime * (0.9 + h * 1.6) + h * 17.0);
  float len = 0.06 + 0.6 * uWarp;
  float seg = smoothstep(0.0, 0.02, s) * (1.0 - smoothstep(len * 0.6, len, s)) * (0.3 + 0.7 * s / len);
  return line * seg * smoothstep(0.03, 0.4, th) * (0.4 + 0.6 * fract(h * 7.1));
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float sd = max(dot(d, uSun), 0.0);
  // day: bright cyan horizon -> deeper blue overhead, hazy desert below the horizon
  vec3 day = mix(${v3('#8ff3ff')}, ${v3('#1fb6ff')}, smoothstep(0.0, 0.7, h));
  vec3 below = mix(${v3('#d4f6ff')}, ${v3('#e2c89c')}, smoothstep(-0.02, -0.4, h));
  day = mix(day, below, smoothstep(0.0, -0.03, h));
  day += ${v3('#fff2d0')} * (pow(sd, 600.0) * 4.0 + pow(sd, 10.0) * 0.18);
  // space: near-black with twinkling stars and a sun
  vec3 space = ${v3('#02030b')} + ${v3('#0c0a24')} * (1.0 - abs(h));
  if (uSpace > 0.001) {
    float st = starLayer(d, 150.0, 0.3, 0.26) + 0.8 * starLayer(d, 330.0, 0.22, 0.3);
    space += vec3(0.85, 0.92, 1.0) * st * (1.0 - 0.9 * uWarp) * 1.8;
    space += ${v3('#fff2d0')} * (pow(sd, 1500.0) * 10.0 + pow(sd, 60.0) * 0.3 + pow(sd, 6.0) * 0.05);
  }
  vec3 col = mix(day * uDay, space, uSpace);
  // nebula clouds
  if (uNebula > 0.001) {
    vec3 q = d * 2.3;
    float n1 = fbm(q + vec3(0.0, 0.0, uTime * 0.008));
    float n2 = fbm(q * 1.9 + vec3(5.2, 1.3, 8.1));
    vec3 neb = mix(${v3('#2a4dff')}, ${v3('#8a2be2')}, smoothstep(0.35, 0.62, n1));
    neb = mix(neb, ${v3('#ff3fd0')}, smoothstep(0.5, 0.72, n2));
    neb = mix(neb, ${v3('#c6ff5a')}, smoothstep(0.66, 0.78, n2) * smoothstep(0.5, 0.62, n1) * 0.7);
    float dens = smoothstep(0.36, 0.7, n1 * 0.65 + n2 * 0.45);
    col += (neb * dens * 0.9 + ${v3('#8a2be2')} * 0.05) * uNebula;
  }
  // warp: blue tunnel + star streaks flying out from the travel direction (+Z)
  if (uWarp > 0.001) {
    float th = acos(clamp(d.z, -1.0, 1.0));
    vec3 tunnel = mix(${v3('#5fd8ff')}, ${v3('#0b1f8a')}, smoothstep(0.15, 1.7, th));
    tunnel *= 0.75 + 0.25 * sin(th * 9.0 - uTime * 7.0);
    col = mix(col, col * 0.35 + tunnel * 0.8, uWarp * 0.85);
    float s = streaks(d, 110.0, 1.0, th) + 1.3 * streaks(d, 47.0, 2.0, th);
    col += vec3(0.75, 0.9, 1.0) * s * uWarp * 2.2;
    col += vec3(0.75, 0.9, 1.0) * smoothstep(0.45, 0.0, th) * uWarp * 1.4;
  }
  // entering an atmosphere: peach glow from below, the planet's tint above, white haze
  if (uAtmo > 0.001) {
    float lo = smoothstep(0.45, -0.55, h);
    vec3 a = mix(uTint, ${v3('#ffb070')} * 1.3, lo);
    a = mix(a, vec3(1.0), 0.16 + 0.3 * (1.0 - abs(h)));
    col = mix(col, a, uAtmo);
  }
  gl_FragColor = vec4(col, 1.0);
  ${OUT}
}`

// Camera-facing quads from an InstancedBufferGeometry (clouds, smoke, nebula puffs). aPos = xyz + size,
// aCol = rgb + presence threshold (shown when uK passes it). SCROLL_Y wraps them down a column.
const bbVert = /* glsl */ `
attribute vec4 aPos;
attribute vec4 aCol;
uniform float uOff, uSpan, uK, uGrow;
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main() {
  vec3 p = aPos.xyz;
  float a = smoothstep(aCol.w, aCol.w + 0.15, uK);
  #ifdef SCROLL_Y
    p.y = mod(p.y - uOff + uSpan * 0.5, uSpan) - uSpan * 0.5;
    a *= smoothstep(uSpan * 0.5, uSpan * 0.3, abs(p.y));
  #endif
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  mv.xy += position.xy * aPos.w * uGrow * length(modelMatrix[0].xyz);
  vUv = uv; vCol = aCol.rgb; vA = a;
  gl_Position = projectionMatrix * mv;
}`
const bbFrag = /* glsl */ `
uniform sampler2D uMap; uniform float uOpacity;
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main() {
  vec4 t = texture2D(uMap, vUv);
  float a = t.a * vA * uOpacity;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol * t.rgb, a);
  ${OUT}
}`
const QUAD = new PlaneGeometry(1, 1)
function instGeo(base, count) {
  const g = new InstancedBufferGeometry()
  g.setIndex(base.index)
  for (const n of Object.keys(base.attributes)) g.setAttribute(n, base.attributes[n])
  g.instanceCount = count
  return g
}
function billboards(count, fill, map, { additive = false, scroll = false } = {}) {
  const g = instGeo(QUAD, count)
  const pos = new Float32Array(count * 4)
  const col = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) fill(i, pos, col)
  g.setAttribute('aPos', new InstancedBufferAttribute(pos, 4))
  g.setAttribute('aCol', new InstancedBufferAttribute(col, 4))
  const mat = new ShaderMaterial({
    uniforms: { uMap: { value: map }, uOpacity: { value: 1 }, uOff: { value: 0 }, uSpan: { value: 700 }, uK: { value: 1 }, uGrow: { value: 1 } },
    vertexShader: bbVert,
    fragmentShader: bbFrag,
    defines: scroll ? { SCROLL_Y: '' } : {},
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  if (additive) mat.blending = AdditiveBlending
  const mesh = new Mesh(g, mat)
  mesh.frustumCulled = false
  return mesh
}

// Low-poly planet: an icosphere whose faces carry rank-normalised noise (aN terrain, aM detail, aC
// clouds), so recolouring is just uniforms. Shared by Earth and the destination planet (and its clouds).
function planetGeometry(detail, seed) {
  const g = new IcosahedronGeometry(1, detail)
  g.deleteAttribute('uv')
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const r = 1 + (vnoise(x * 4 + 9, y * 4, z * 4, seed + 5) - 0.5) * 0.035
    p.setXYZ(i, x * r, y * r, z * r)
  }
  g.computeVertexNormals()
  const faces = p.count / 3
  const fields = [[1.5, seed], [3.4, seed + 50], [2.6, seed + 99]].map(([f, s]) => {
    const vals = new Float32Array(faces)
    for (let i = 0; i < faces; i++) {
      const o = i * 3
      const cx = (p.getX(o) + p.getX(o + 1) + p.getX(o + 2)) / 3
      const cy = (p.getY(o) + p.getY(o + 1) + p.getY(o + 2)) / 3
      const cz = (p.getZ(o) + p.getZ(o + 1) + p.getZ(o + 2)) / 3
      vals[i] = fbm3(cx * f + 11, cy * f + 3, cz * f + 7, s)
    }
    // rank-normalise to 0..1 so thresholds (sea level, cloud cover) mean "fraction of the surface"
    const order = Array.from(vals.keys()).sort((a, b) => vals[a] - vals[b])
    const out = new Float32Array(p.count)
    order.forEach((fi, rank) => {
      const v = rank / (faces - 1)
      out[fi * 3] = out[fi * 3 + 1] = out[fi * 3 + 2] = v
    })
    return out
  })
  g.setAttribute('aN', new Float32BufferAttribute(fields[0], 1))
  g.setAttribute('aM', new Float32BufferAttribute(fields[1], 1))
  g.setAttribute('aC', new Float32BufferAttribute(fields[2], 1))
  return g
}
const planetVert = /* glsl */ `
attribute float aN; attribute float aM; attribute float aC;
varying float vN; varying float vM; varying float vC; varying float vLat; varying vec3 vNw; varying vec3 vWp;
void main() {
  vN = aN; vM = aM; vC = aC; vLat = normalize(position).y;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz; vNw = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`
const planetFrag = /* glsl */ `
uniform vec3 uOcean, uLand, uAccent, uHigh, uRim, uSun;
uniform float uSea, uIce, uBands, uSeaGlow, uRimK;
varying float vN; varying float vM; varying float vC; varying float vLat; varying vec3 vNw; varying vec3 vWp;
void main() {
  vec3 n = normalize(vNw);
  vec3 v = normalize(cameraPosition - vWp);
  vec3 col;
  bool sea = false;
  if (uBands > 0.5) {
    float b = sin(vLat * 15.0 + vM * 4.0) * 0.5 + 0.5;
    col = mix(uLand, uAccent, smoothstep(0.3, 0.7, b));
    col = mix(col, uHigh, smoothstep(0.8, 0.95, vN) * 0.6);
  } else if (vN < uSea) {
    sea = true;
    float t = vN / max(uSea, 0.001);
    col = mix(uOcean * 0.62, uOcean, t);
    col = mix(col, uOcean * 1.3 + 0.04, smoothstep(0.88, 1.0, t));
  } else {
    float t = (vN - uSea) / max(1.0 - uSea, 0.001);
    col = mix(uLand, uAccent, smoothstep(0.45, 0.8, vM * 0.6 + t * 0.5));
    col = mix(col, uHigh, smoothstep(0.82, 0.96, t));
  }
  float ice = smoothstep(uIce, uIce + 0.04, abs(vLat) + (vM - 0.5) * 0.12);
  col = mix(col, vec3(0.92, 0.97, 1.0), ice);
  float dif = max(dot(n, uSun), 0.0);
  vec3 lit = col * (0.2 + 0.95 * dif);
  if (sea) lit += uOcean * uSeaGlow * 1.4;
  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.5);
  lit += uRim * fres * uRimK * (0.3 + 0.7 * smoothstep(-0.3, 0.5, dot(n, uSun)));
  gl_FragColor = vec4(lit, 1.0);
  ${OUT}
}`
const cloudFrag = /* glsl */ `
uniform vec3 uSun; uniform float uCut;
varying float vN; varying float vM; varying float vC; varying float vLat; varying vec3 vNw; varying vec3 vWp;
void main() {
  if (vC < uCut) discard;
  float dif = max(dot(normalize(vNw), uSun), 0.0);
  gl_FragColor = vec4(vec3(1.0) * (0.3 + 0.85 * dif), 0.9);
  ${OUT}
}`
const shellVert = /* glsl */ `
varying vec3 vNw; varying vec3 vWp; varying vec2 vUv;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWp = wp.xyz; vNw = normalize(mat3(modelMatrix) * normal); vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`
const atmoFrag = /* glsl */ `
uniform vec3 uColor, uSun; uniform float uK, uF0;
varying vec3 vNw; varying vec3 vWp; varying vec2 vUv;
void main() {
  vec3 n = normalize(vNw);
  float f = -dot(n, normalize(cameraPosition - vWp));
  float a = pow(clamp(f / uF0, 0.0, 1.0), 2.2);
  float ls = 0.25 + 0.75 * smoothstep(-0.5, 0.3, dot(n, uSun));
  gl_FragColor = vec4(uColor * a * uK * ls, 1.0);
  #include <colorspace_fragment>
}`
const texPlanetFrag = /* glsl */ `
uniform sampler2D uMap; uniform vec3 uSun, uRim;
varying vec3 vNw; varying vec3 vWp; varying vec2 vUv;
void main() {
  vec3 n = normalize(vNw);
  vec3 v = normalize(cameraPosition - vWp);
  vec3 col = texture2D(uMap, vUv).rgb;
  vec3 lit = col * (0.16 + 1.0 * max(dot(n, uSun), 0.0));
  lit += uRim * pow(1.0 - max(dot(n, v), 0.0), 2.5) * (0.3 + 0.7 * smoothstep(-0.3, 0.5, dot(n, uSun)));
  gl_FragColor = vec4(lit, 1.0);
  ${OUT}
}`
const rockVert = /* glsl */ `
attribute vec4 aOff; attribute vec4 aRot; attribute vec4 aCol; attribute vec3 aStr;
uniform float uTime, uZ;
varying vec3 vNw; varying vec3 vCol;
vec3 rotA(vec3 v, vec3 ax, float a) { float c = cos(a), s = sin(a); return v * c + cross(ax, v) * s + ax * dot(ax, v) * (1.0 - c); }
void main() {
  float ang = uTime * aRot.w + aCol.w;
  vec3 ax = normalize(aRot.xyz);
  vec3 c = aOff.xyz; c.z += uZ;
  float vis = smoothstep(960.0, 820.0, abs(c.z));
  vec3 p = rotA(position * aStr, ax, ang) * aOff.w * vis;
  vNw = normalize(mat3(modelMatrix) * rotA(normal / aStr, ax, ang));
  vCol = aCol.rgb;
  gl_Position = projectionMatrix * viewMatrix * (modelMatrix * vec4(c + p, 1.0));
}`
const rockFrag = /* glsl */ `
uniform vec3 uSun;
varying vec3 vNw; varying vec3 vCol;
void main() {
  vec3 n = normalize(vNw);
  vec3 lit = vCol * (0.2 + 1.0 * max(dot(n, uSun), 0.0) + 0.12 * (n.y * 0.5 + 0.5));
  gl_FragColor = vec4(lit, 1.0);
  ${OUT}
}`
const warpVert = /* glsl */ `
attribute vec4 aW; attribute vec3 aCol;
uniform float uWarp, uOff;
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main() {
  float z = mod(aW.z - uOff * aW.w, 1800.0) - 900.0;
  float len = (4.0 + 170.0 * uWarp * uWarp) * aW.w;
  vec3 radial = vec3(cos(aW.x), sin(aW.x), 0.0);
  vec3 tang = vec3(-radial.y, radial.x, 0.0);
  float along = position.y + 0.5; // 0 = leading head .. 1 = tail
  vec3 p = radial * aW.y + tang * position.x * (0.25 + aW.y * 0.012) + vec3(0.0, 0.0, z + along * len);
  vUv = vec2(position.x + 0.5, along); vCol = aCol;
  vA = smoothstep(900.0, 650.0, abs(z)) * uWarp;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`
const warpFrag = /* glsl */ `
varying vec2 vUv; varying vec3 vCol; varying float vA;
void main() {
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float a = across * across * (1.0 - vUv.y) * vA;
  gl_FragColor = vec4(vCol * 2.2, a);
  #include <colorspace_fragment>
}`

// --- Set pieces ---------------------------------------------------------------------------------------------
function buildGround() {
  const root = new Group()
  const rand = mulberry32(77)
  // Sand disc: rings of jittered vertices, flat-shaded faces, fading to the sky haze at the rim.
  const radii = [0, 28, 55, 90, 140, 210, 300, 410, 540, 690, 850, 1000]
  const S = 40
  const pos = []
  const alpha = []
  for (let i = 0; i < radii.length; i++) {
    const r = radii[i]
    const n = i === 0 ? 1 : S
    for (let j = 0; j < n; j++) {
      const a = ((j + (i % 2) * 0.5) / S) * Math.PI * 2
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const amp = smooth(40, 260, r) * 9
      const y = r < 30 ? -0.2 : (Math.sin(x * 0.021) + Math.sin(z * 0.017 + 1.3) + (rand() - 0.5) * 1.4) * amp * 0.5 - 0.4
      pos.push(x, y, z)
      alpha.push(smooth(1000, 860, r))
    }
  }
  const idx = []
  const ringStart = (i) => (i === 0 ? 0 : 1 + (i - 1) * S)
  for (let j = 0; j < S; j++) idx.push(0, ringStart(1) + ((j + 1) % S), ringStart(1) + j)
  for (let i = 1; i < radii.length - 1; i++) {
    const a0 = ringStart(i)
    const b0 = ringStart(i + 1)
    const odd = i % 2 === 1
    for (let j = 0; j < S; j++) {
      const a = a0 + j
      const a1 = a0 + ((j + 1) % S)
      const b = b0 + j
      const b1 = b0 + ((j + 1) % S)
      if (odd) idx.push(a, a1, b, a1, b1, b)
      else idx.push(a, a1, b1, a, b1, b)
    }
  }
  let g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('alpha', new Float32BufferAttribute(alpha, 1))
  g.setIndex(idx)
  g = g.toNonIndexed()
  g.computeVertexNormals()
  const n = g.attributes.normal
  const al = g.attributes.alpha
  const col = new Float32Array(n.count * 4)
  const sands = ['#f6c47e', '#efb46a', '#f9d08e', '#eaa75c'].map((h) => new Color(h))
  for (let i = 0; i < n.count; i += 3) {
    const base = sands[Math.floor(rand() * sands.length)]
    const d = n.getX(i) * SUN.x + n.getY(i) * SUN.y + n.getZ(i) * SUN.z
    const k = 0.5 + 0.6 * Math.max(0, d)
    for (let j = 0; j < 3; j++) {
      const o = (i + j) * 4
      col[o] = base.r * k
      col[o + 1] = base.g * k
      col[o + 2] = base.b * k
      col[o + 3] = al.getX(i + j)
    }
  }
  g.deleteAttribute('alpha')
  g.setAttribute('color', new Float32BufferAttribute(col, 4))
  const disc = new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false }))
  disc.renderOrder = -0.5
  root.add(disc)

  const kit = new Kit()
  const box = new BoxGeometry(1, 1, 1)
  // launch pad: concrete with a yellow rim and a flame trench
  kit.add(new CylinderGeometry(27, 28, 1.2, 24), '#ffd23d', [0, -0.75, 0])
  kit.add(new CylinderGeometry(25, 25.5, 1.2, 24), '#b9bcc4', [0, -0.5, 0])
  kit.add(box, '#4a4f5c', [0, -0.05, 0], [0, 0, 0], [8, 0.3, 46])
  for (const sx of [-1, 1]) kit.add(box, '#e9ecf2', [sx * 5, 0.3, 0], [0, 0, 0], [1.2, 1, 40])
  // lattice launch tower on the +X side with a service arm swung toward the rocket
  const H = 52
  const w = 4.4
  const tx = 19
  const tz = -6
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.add(box, '#ff5a2a', [tx + (sx * w) / 2, H / 2, tz + (sz * w) / 2], [0, 0, 0], [0.5, H, 0.5])
  const dl = Math.hypot(w, 4)
  const da = Math.atan2(4, w)
  for (let y = 2, lv = 0; y < H - 2; y += 4, lv++) {
    const sg = lv % 2 ? 1 : -1
    for (const s of [-1, 1]) {
      kit.add(box, '#f4f4f8', [tx, y, tz + (s * w) / 2], [0, 0, 0], [w, 0.28, 0.28])
      kit.add(box, '#f4f4f8', [tx + (s * w) / 2, y, tz], [0, 0, 0], [0.28, 0.28, w])
      kit.add(box, '#ff5a2a', [tx, y + 2, tz + (s * w) / 2], [0, 0, sg * da], [dl, 0.22, 0.22])
      kit.add(box, '#ff5a2a', [tx + (s * w) / 2, y + 2, tz], [sg * da, 0, 0], [0.22, 0.22, dl])
    }
  }
  kit.add(box, '#e9ecf2', [tx, H + 0.4, tz], [0, 0, 0], [w + 2, 0.8, w + 2])
  kit.add(box, '#ff5a2a', [tx - 5, 14, tz + 1.5], [0, 0.35, 0], [9, 1.2, 1.6]) // service arm
  kit.add(box, '#ff5a2a', [tx - 4, 30, tz + 1.5], [0, 0.6, 0], [7, 1, 1.4])
  kit.add(new ConeGeometry(0.6, 6, 6), '#e9ecf2', [tx, H + 3.8, tz])
  kit.add(new IcosahedronGeometry(0.9, 0), '#ff2a2a', [tx, H + 7, tz], [0, 0, 0], 1, { glow: true })
  // mountains and mesas ringing the desert
  const reds = ['#d97a4a', '#c4623b', '#e89a5a', '#b8573a', '#f0a868']
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rand() * 0.3
    const r = 380 + rand() * 420
    const col = reds[Math.floor(rand() * reds.length)]
    if (rand() < 0.4) {
      const rb = 50 + rand() * 70
      const h = 40 + rand() * 60
      kit.add(new CylinderGeometry(rb * 0.75, rb, h, 7, 1), col, [Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r], [0, rand() * 3, 0])
      kit.add(new CylinderGeometry(rb * 0.6, rb * 0.75, h * 0.25, 7, 1), '#f2b27a', [Math.cos(a) * r, h + h * 0.125 - 2, Math.sin(a) * r], [0, rand() * 3, 0])
    } else {
      const rb = 90 + rand() * 120
      const h = 70 + rand() * 160
      kit.add(jitter(new ConeGeometry(rb, h, 7, 3), rb * 0.18, i * 7 + 3), col, [Math.cos(a) * r, h / 2 - 4, Math.sin(a) * r], [0, rand() * 3, 0])
    }
  }
  // rocks + cacti near the pad
  const rock = jitter(new DodecahedronGeometry(1, 0), 0.4, 12)
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2
    const r = 40 + rand() * 260
    const s = 1.5 + rand() * 5
    kit.add(rock, rand() < 0.5 ? '#b8734a' : '#9a5a3a', [Math.cos(a) * r, s * 0.3, Math.sin(a) * r], [rand(), rand(), rand()], [s, s * 0.7, s])
  }
  for (let i = 0; i < 10; i++) {
    const a = rand() * Math.PI * 2
    const r = 45 + rand() * 160
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r
    const h = 4 + rand() * 4
    kit.add(box, '#3fae4a', [x, h / 2, z], [0, rand() * 3, 0], [1.4, h, 1.4])
    kit.add(box, '#3fae4a', [x + 1.6, h * 0.55, z], [0, 0, 0], [1, h * 0.35, 1])
    kit.add(box, '#3fae4a', [x - 1.6, h * 0.45, z], [0, 0, 0], [1, h * 0.3, 1])
  }
  root.add(kit.build(vcMat()))

  // liftoff smoke billowing round the pad
  const sr = mulberry32(31)
  const smoke = billboards(
    26,
    (i, p, c) => {
      const a = sr() * Math.PI * 2
      const r = 8 + sr() * 40
      p.set([Math.cos(a) * r, 2 + sr() * 12, Math.sin(a) * r, 14 + sr() * 18], i * 4)
      const l = 0.85 + sr() * 0.15
      c.set([l, l, l * 1.02, 0], i * 4)
    },
    cloudPuffTex(),
  )
  root.add(smoke)
  return { root, smoke }
}

function buildStation() {
  const root = new Group()
  const kit = new Kit()
  const lav = '#b8a4ff'
  const lav2 = '#d8ccff'
  const white = '#f2f0ff'
  kit.add(new IcosahedronGeometry(7, 1), lav2) // round hub
  for (const s of [-1, 1]) {
    kit.add(new CylinderGeometry(3.2, 3.2, 16, 10), lav, [s * 15, 0, 0], [0, 0, Math.PI / 2])
    kit.add(new CylinderGeometry(3.6, 3.6, 1.4, 10), white, [s * 8, 0, 0], [0, 0, Math.PI / 2])
    kit.add(new CylinderGeometry(3.6, 3.6, 1.4, 10), white, [s * 22.5, 0, 0], [0, 0, Math.PI / 2])
    kit.add(new CylinderGeometry(1.6, 2.4, 3, 8), '#8f86b8', [s * 24.6, 0, 0], [0, 0, (s * Math.PI) / 2]) // docking port
    kit.add(new CylinderGeometry(2.6, 2.6, 10, 10), lav, [0, s * 11, 0])
    kit.add(new CylinderGeometry(3, 3, 1.2, 10), white, [0, s * 6.5, 0])
    kit.add(new IcosahedronGeometry(2.6, 1), lav2, [0, s * 16, 0])
    kit.add(new BoxGeometry(1.4, 1.4, 20), '#c9c9d8', [0, 0, s * 12]) // truss
    kit.add(new BoxGeometry(0.4, 0.4, 0.4), '#c9c9d8', [0, 0, 0])
    for (let k = 0; k < 4; k++) kit.add(new BoxGeometry(1.2, 1.2, 0.4), '#7fefff', [s * (11 + k * 3), 3.25, 0], [0, 0, 0], 1, { glow: true }) // windows
  }
  kit.add(new ConeGeometry(0.25, 10, 5), '#c9c9d8', [0, 21, 0]) // antenna
  const body = kit.build(vcMat())
  root.add(body)
  // solar panel wings at the ends of the truss (textured: dark blue with cyan cells)
  const pg = []
  for (const s of [-1, 1]) {
    for (const side of [-1, 1]) {
      const b = new BoxGeometry(18, 0.35, 7)
      b.translate(side * 10.5, 0, s * 22)
      pg.push(b)
    }
  }
  const panels = new Mesh(mergeGeometries(pg), new MeshBasicMaterial({ map: panelTex(), fog: false }))
  root.add(panels)
  // spinning habitat ring
  const ringKit = new Kit()
  ringKit.add(new TorusGeometry(17, 1.7, 6, 28), lav2, [0, 0, 0], [0, Math.PI / 2, 0])
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2
    ringKit.add(new BoxGeometry(0.8, 9, 0.8), '#c9c9d8', [0, 12.2 * Math.cos(a), 12.2 * Math.sin(a)], [a, 0, 0]) // spokes from the hub to the rim
  }
  const ring = ringKit.build(vcMat())
  root.add(ring)
  // blinking nav lights
  const lk = new Kit()
  for (const [x, y, z] of [[25.5, 0, 0], [-25.5, 0, 0], [0, 26, 0], [21, 0, 22], [-21, 0, -22]]) lk.add(new IcosahedronGeometry(0.8, 0), '#ffffff', [x, y, z], [0, 0, 0], 1, { glow: true })
  const lightMat = new MeshBasicMaterial({ vertexColors: true, color: 0xff3a3a, fog: false })
  const lights = lk.build(lightMat)
  root.add(lights)
  return { root, ring, lightMat }
}

function buildComet() {
  const root = new Group()
  const tex = cometTailTex()
  const L = 280
  const tail = (wid, len, color) => {
    const parts = []
    for (let i = 0; i < 3; i++) {
      const q = new PlaneGeometry(wid, len)
      q.rotateX(Math.PI / 2) // length along +Z, v = 1 at the tip
      q.translate(0, 0, len / 2)
      q.rotateZ((i * Math.PI) / 3)
      parts.push(q)
    }
    const m = new MeshBasicMaterial({ map: tex, color, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, fog: false })
    return new Mesh(mergeGeometries(parts), m)
  }
  const dust = tail(70, L, new Color('#fff4d8').multiplyScalar(1.4))
  const ion = tail(26, L * 1.25, new Color('#7fd8ff').multiplyScalar(1.6))
  ion.rotation.y = 0.06
  const headMat = new SpriteMaterial({ map: srgbTex(paintSoftDot(64)), color: new Color('#ffffff').multiplyScalar(2.5), transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false })
  const head = new Sprite(headMat)
  head.scale.setScalar(34)
  const core = new Mesh(new IcosahedronGeometry(2.6, 1), new MeshBasicMaterial({ color: new Color('#ffffff').multiplyScalar(2), transparent: true, fog: false }))
  root.add(dust, ion, head, core)
  return { root, mats: [dust.material, ion.material, headMat, core.material], head }
}

function buildAsteroids(count) {
  const base = jitter(new DodecahedronGeometry(1, 1), 0.38, 44) // already non-indexed
  base.deleteAttribute('uv')
  base.computeVertexNormals()
  const g = instGeo(base, count)
  const rand = mulberry32(99)
  const off = new Float32Array(count * 4)
  const rot = new Float32Array(count * 4)
  const col = new Float32Array(count * 4)
  const str = new Float32Array(count * 3)
  const pal = ['#7a5a44', '#8a8a92', '#7a2a33', '#5a4a40', '#a68a6a', '#6b6b74'].map((h) => new Color(h))
  for (let i = 0; i < count; i++) {
    let x = (rand() - 0.5) * 560
    let y = (rand() - 0.5) * 300 + 10
    const close = i % 7 === 0
    if (close || (Math.abs(x) < 24 && Math.abs(y) < 24)) {
      x = (rand() < 0.5 ? -1 : 1) * (22 + rand() * 24)
      y = (rand() - 0.5) * 30
    }
    const far = Math.hypot(x, y)
    const s = close ? 1.2 + rand() * 2.8 : far > 150 && rand() < 0.25 ? 14 + rand() * 22 : 2.5 + rand() * 9
    off.set([x, y, rand() * 1400, s], i * 4)
    rot.set([rand() - 0.5, rand() - 0.5, rand() - 0.5, (rand() - 0.5) * 1.6], i * 4)
    const c = pal[Math.floor(rand() * pal.length)]
    const k = 0.8 + rand() * 0.35
    col.set([c.r * k, c.g * k, c.b * k, rand() * 6.28], i * 4)
    str.set([0.75 + rand() * 0.6, 0.65 + rand() * 0.5, 0.8 + rand() * 0.5], i * 3)
  }
  g.setAttribute('aOff', new InstancedBufferAttribute(off, 4))
  g.setAttribute('aRot', new InstancedBufferAttribute(rot, 4))
  g.setAttribute('aCol', new InstancedBufferAttribute(col, 4))
  g.setAttribute('aStr', new InstancedBufferAttribute(str, 3))
  const mat = new ShaderMaterial({ uniforms: { uTime: { value: 0 }, uZ: { value: 2000 }, uSun: { value: SUN } }, vertexShader: rockVert, fragmentShader: rockFrag, fog: false })
  const mesh = new Mesh(g, mat)
  mesh.frustumCulled = false
  return mesh
}

function buildWarpStreaks(count) {
  const g = instGeo(QUAD, count)
  const rand = mulberry32(123)
  const w = new Float32Array(count * 4)
  const c = new Float32Array(count * 3)
  const cols = ['#ffffff', '#9fe8ff', '#5fb0ff', '#c8b0ff'].map((h) => new Color(h))
  for (let i = 0; i < count; i++) {
    w.set([rand() * Math.PI * 2, 16 + Math.pow(rand(), 1.4) * 300, rand() * 1800, 0.7 + rand() * 0.7], i * 4)
    const k = cols[Math.floor(rand() * cols.length)]
    c.set([k.r, k.g, k.b], i * 3)
  }
  g.setAttribute('aW', new InstancedBufferAttribute(w, 4))
  g.setAttribute('aCol', new InstancedBufferAttribute(c, 3))
  const mat = new ShaderMaterial({
    uniforms: { uWarp: { value: 0 }, uOff: { value: 0 } },
    vertexShader: warpVert,
    fragmentShader: warpFrag,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    side: DoubleSide,
    fog: false,
  })
  const mesh = new Mesh(g, mat)
  mesh.frustumCulled = false
  return mesh
}

function ringMesh(inner, outer, tex, color, opacity) {
  const g = new RingGeometry(inner, outer, 72, 1)
  const p = g.attributes.position
  const uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - inner) / (outer - inner), 0.5)
  const mat = new MeshBasicMaterial({ map: tex, color, transparent: true, opacity, side: DoubleSide, depthWrite: false, fog: false })
  const m = new Mesh(g, mat)
  m.rotation.x = -Math.PI / 2
  return m
}

// How each destination kind (or planets.js `ground` style) paints its planet.
const KINDS = {
  default: { sea: 0.4, ice: 0.86, bands: 0, glow: 0, cloud: 0.8 },
  grass: { sea: 0.42, ice: 0.88, bands: 0, glow: 0, cloud: 0.74 },
  jungle: { sea: 0.42, ice: 2, bands: 0, glow: 0, cloud: 0.7 },
  dust: { sea: 0, ice: 2, bands: 0, glow: 0, cloud: 2 },
  rock: { sea: 0, ice: 0.9, bands: 0, glow: 0, cloud: 2 },
  metal: { sea: 0.2, ice: 2, bands: 0, glow: 0.35, cloud: 2 },
  sand: { sea: 0.06, ice: 2, bands: 0, glow: 0, cloud: 0.92 },
  desert: { sea: 0.06, ice: 2, bands: 0, glow: 0, cloud: 0.92 },
  snow: { sea: 0.25, ice: 0.4, bands: 0, glow: 0, cloud: 0.8 },
  ice: { sea: 0.25, ice: 0.4, bands: 0, glow: 0, cloud: 0.8 },
  lava: { sea: 0.45, ice: 2, bands: 0, glow: 1, cloud: 2 },
  ocean: { sea: 0.74, ice: 0.9, bands: 0, glow: 0, cloud: 0.72 },
  jelly: { sea: 0.6, ice: 2, bands: 0, glow: 0.25, cloud: 0.85 },
  crystal: { sea: 0.32, ice: 2, bands: 0, glow: 0.55, cloud: 2 },
  gold: { sea: 0.25, ice: 2, bands: 0, glow: 0.4, cloud: 2 },
  void: { sea: 0.4, ice: 2, bands: 0, glow: 0.8, cloud: 2 },
  candy: { sea: 0.3, ice: 0.8, bands: 0, glow: 0, cloud: 0.8 },
  gas: { sea: 0, ice: 2, bands: 1, glow: 0, cloud: 2 },
  cloud: { sea: 0, ice: 2, bands: 1, glow: 0, cloud: 2 },
  rainbow: { sea: 0, ice: 2, bands: 1, glow: 0.2, cloud: 2 },
}

// ---------------------------------------------------------------------------------------------------------
export function buildSpaceView(scene) {
  const group = new Group()
  group.name = 'spaceView'
  group.position.set(SPACE_CENTER.x, SPACE_CENTER.y, SPACE_CENTER.z)
  group.visible = false
  scene.add(group)

  // --- Sky dome ---
  const sky = new ShaderMaterial({
    uniforms: {
      uDay: { value: 1 },
      uSpace: { value: 0 },
      uNebula: { value: 0 },
      uWarp: { value: 0 },
      uAtmo: { value: 0 },
      uTint: { value: new Color('#ffc890') },
      uTime: { value: 0 },
      uSun: { value: SUN },
    },
    vertexShader: skyVert,
    fragmentShader: skyFrag,
    side: BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  })
  const dome = new Mesh(new SphereGeometry(DOME_R, 32, 20), sky)
  dome.renderOrder = -1
  dome.frustumCulled = false
  group.add(dome)
  const U = sky.uniforms

  // --- Launch site ---
  const ground = buildGround()
  group.add(ground.root)

  // --- Clouds rushing down past the windows ---
  const cr = mulberry32(55)
  const clouds = billboards(
    52,
    (i, p, c) => {
      const a = cr() * Math.PI * 2
      const near = i < 12
      const r = near ? 17 + cr() * 22 : 40 + Math.pow(cr(), 1.3) * 260
      p.set([Math.cos(a) * r, (cr() - 0.5) * 700, Math.sin(a) * r, near ? 18 + cr() * 20 : 40 + cr() * 80], i * 4)
      const l = 0.88 + cr() * 0.12
      c.set([l, l, Math.min(1, l * 1.04), cr() * 0.8], i * 4)
    },
    cloudPuffTex(),
    { scroll: true },
  )
  clouds.visible = false
  group.add(clouds)
  let cloudK = 0

  // --- Shared planet pieces ---
  const PG = planetGeometry(11, 7)
  const SHELL = new SphereGeometry(1, 32, 20)
  const RING_TEX = ringTex()
  const planetMat = () =>
    new ShaderMaterial({
      uniforms: {
        uOcean: { value: new Color('#1e7bff') },
        uLand: { value: new Color('#3ccf4e') },
        uAccent: { value: new Color('#e8d27a') },
        uHigh: { value: new Color('#2a8f3a') },
        uRim: { value: new Color('#7fd8ff') },
        uSun: { value: SUN },
        uSea: { value: 0.58 },
        uIce: { value: 0.84 },
        uBands: { value: 0 },
        uSeaGlow: { value: 0 },
        uRimK: { value: 1 },
      },
      vertexShader: planetVert,
      fragmentShader: planetFrag,
      fog: false,
    })
  const cloudMat = (cut) =>
    new ShaderMaterial({ uniforms: { uSun: { value: SUN }, uCut: { value: cut } }, vertexShader: planetVert, fragmentShader: cloudFrag, transparent: true, depthWrite: false, fog: false })
  const atmoMat = (color, k = 1) =>
    new ShaderMaterial({
      uniforms: { uColor: { value: new Color(color) }, uSun: { value: SUN }, uK: { value: k }, uF0: { value: ATMO_F0 } },
      vertexShader: shellVert,
      fragmentShader: atmoFrag,
      side: BackSide,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    })
  function makePlanet(mat, clouds, atmo) {
    const node = new Group()
    const tilt = new Group() // lays the pole sideways (along X) so the viewer sees the equator, not an ice cap
    tilt.rotation.z = Math.PI / 2 - 0.35
    const spin = new Group() // turns about the planet's own pole
    node.add(tilt)
    tilt.add(spin)
    const body = new Mesh(PG, mat)
    spin.add(body)
    let cl = null
    if (clouds) {
      cl = new Mesh(PG, clouds)
      cl.scale.setScalar(1.02)
      cl.rotation.y = 0.7
      spin.add(cl)
    }
    const sh = new Mesh(SHELL, atmo)
    sh.scale.setScalar(ATMO_S)
    node.add(sh)
    node.visible = false
    group.add(node)
    return { node, tilt, spin, body, clouds: cl, shell: sh }
  }
  // Angular placement: a sphere seen at angular radius `alpha`, centre at elevation `elev`, azimuth `az`
  // (0 = +Z ahead, PI = behind, -PI/2 = -X left), drawn at distance D (all inside the far plane).
  function placeAng(node, D, alpha, elev, az) {
    const ce = Math.cos(elev)
    node.position.set(Math.sin(az) * ce * D, Math.sin(elev) * D, Math.cos(az) * ce * D)
    node.scale.setScalar(D * Math.sin(alpha))
  }
  // Virtual placement: a body of radius Rv at (x, y, z) metres, uniformly scaled toward the viewer so its
  // far side (rings included: ext = outer radius / radius) stays inside the far plane. Looks identical.
  function placeVirtual(node, x, y, z, Rv, ext) {
    const dv = Math.hypot(x, y, z)
    const sa = Math.min(0.95, Rv / dv)
    const D = Math.min(800, 1150 / (1 + ext * sa))
    const s = D / dv
    node.position.set(x * s, y * s, z * s)
    node.scale.setScalar(Rv * s)
  }

  // --- Earth ---
  const earth = makePlanet(planetMat(), cloudMat(0.7), atmoMat('#6fd0ff', 1.3))
  earth.spin.rotation.y = 2.2

  // --- Destination planet (also the roulette planets) ---
  const destMat = planetMat()
  const dest = makePlanet(destMat, cloudMat(0.8), atmoMat('#ffffff', 1.2))
  const destRing = ringMesh(1.35, 2.25, RING_TEX, new Color('#ffffff'), 0.85)
  destRing.rotation.set(-Math.PI / 2 + 0.38, 0, 0.22)
  destRing.visible = false
  dest.node.add(destRing)
  const DU = destMat.uniforms
  const destCloud = dest.clouds.material.uniforms.uCut
  const destAtmo = dest.shell.material.uniforms.uColor

  // --- Gas giant (left side) ---
  const gasMat = new ShaderMaterial({
    uniforms: { uMap: { value: gasGiantTex() }, uSun: { value: SUN }, uRim: { value: new Color('#ffb070') } },
    vertexShader: shellVert,
    fragmentShader: texPlanetFrag,
    fog: false,
  })
  const gas = { node: new Group(), spin: new Group() }
  gas.node.add(gas.spin)
  gas.spin.add(new Mesh(SHELL, gasMat))
  gas.spin.rotation.z = 0.18
  const gasShell = new Mesh(SHELL, atmoMat('#ffa060', 1.1))
  gasShell.scale.setScalar(ATMO_S)
  gas.node.add(gasShell)
  const gasRing = ringMesh(1.3, 1.75, RING_TEX, new Color('#ffd7a8'), 0.75)
  gasRing.rotation.set(-Math.PI / 2 + 0.25, 0, 0.18)
  gas.node.add(gasRing)
  gas.node.visible = false
  group.add(gas.node)

  // --- Station ---
  const station = buildStation()
  station.root.visible = false
  group.add(station.root)

  // --- Comet ---
  const comet = buildComet()
  const C0 = new Vector3(-620, 300, 560)
  const C1 = new Vector3(620, 160, 420)
  const tailDir = C0.clone().sub(C1).normalize()
  tailDir.y += 0.15
  tailDir.normalize()
  comet.root.quaternion.setFromRotationMatrix(new Matrix4().lookAt(tailDir, new Vector3(), new Vector3(0, 1, 0)))
  comet.root.scale.setScalar(1.5)
  comet.root.visible = false
  group.add(comet.root)
  const cometBase = comet.mats.map((m) => m.opacity)

  // --- Asteroids ---
  const asteroids = buildAsteroids(100)
  asteroids.visible = false
  group.add(asteroids)

  // --- Warp streaks ---
  const streaks = buildWarpStreaks(320)
  streaks.visible = false
  group.add(streaks)
  let warpK = 0

  // --- Nebula puffs (additive, follow uNebula) ---
  const nr = mulberry32(8)
  const nebCols = ['#8a2be2', '#ff3fd0', '#2a4dff', '#8a2be2', '#c6ff5a', '#ff3fd0', '#2a4dff'].map((h) => new Color(h))
  const nebula = billboards(
    7,
    (i, p, c) => {
      const a = (i / 7) * Math.PI * 2 + nr() * 0.5
      const e = (nr() - 0.35) * 0.9
      const r = 700 + nr() * 120
      p.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r, 380 + nr() * 260], i * 4)
      const k = i === 4 ? 0.35 : 0.8
      c.set([nebCols[i].r * k, nebCols[i].g * k, nebCols[i].b * k, 0], i * 4)
    },
    srgbTex(paintSoftDot(128)),
    { additive: true },
  )
  nebula.visible = false
  group.add(nebula)

  const pieces = { earth: earth.node, station: station.root, comet: comet.root, asteroids, gasGiant: gas.node, destination: dest.node }

  // --- Driver ---
  function setAltitude(k) {
    k = clamp01(k)
    ground.root.visible = k < 0.999
    if (!ground.root.visible) return
    const A = 3 + 30000 * Math.pow(k, 2.2) // virtual height above the ground (m)
    const d = 3 + 700 * k * k // where the ground is actually drawn (inside the far plane)
    ground.root.position.y = -d
    ground.root.scale.setScalar(d / A)
    const sm = smooth(0, 0.004, k) * (1 - smooth(0.1, 0.22, k))
    ground.smoke.visible = sm > 0.001
    ground.smoke.material.uniforms.uOpacity.value = sm * 0.95
    ground.smoke.material.uniforms.uGrow.value = 0.7 + 3 * smooth(0, 0.2, k)
  }
  function setClouds(k) {
    cloudK = clamp01(k)
    clouds.visible = cloudK > 0.001
    clouds.material.uniforms.uK.value = cloudK
  }
  function setWarp(k) {
    warpK = clamp01(k)
    U.uWarp.value = warpK
    streaks.visible = warpK > 0.001
    streaks.material.uniforms.uWarp.value = warpK
  }
  function show(name, k) {
    const node = pieces[name]
    if (!node) return
    if (k == null || k < 0) {
      node.visible = false
      return
    }
    k = clamp01(k)
    node.visible = true
    if (name === 'earth') {
      // just left the atmosphere: huge below/behind, its limb at the window line; recedes behind us
      const alpha = lerp(62, 6, 1 - Math.pow(1 - k, 2)) * DEG
      const elev = 4 * DEG - alpha - 14 * DEG * smooth(0.8, 1, k)
      placeAng(earth.node, 820, alpha, elev, Math.PI)
    } else if (name === 'destination') {
      // a dot just above the horizon ahead (k=0) -> fills the view below (k=1); the top limb stays at +4 deg
      const ln0 = Math.log(Math.sin(0.35 * DEG))
      const ln1 = Math.log(Math.sin(62 * DEG))
      const alpha = Math.asin(Math.exp(lerp(ln0, ln1, Math.pow(k, 1.6))))
      placeAng(dest.node, 860, alpha, 4 * DEG - alpha, 0)
    } else if (name === 'gasGiant') {
      placeVirtual(gas.node, -3600, 500, lerp(26000, -26000, k), 1800, 1.8)
    } else if (name === 'station') {
      station.root.position.set(lerp(650, -650, k), 22 + 10 * Math.sin(k * Math.PI), lerp(150, 70, k))
      station.root.rotation.set(0.25, 0.6 + k * 1.4, 0.15)
    } else if (name === 'comet') {
      comet.root.position.lerpVectors(C0, C1, k)
      const env = smooth(0, 0.08, k) * (1 - smooth(0.92, 1, k))
      for (let i = 0; i < comet.mats.length; i++) comet.mats[i].opacity = cometBase[i] * env
    } else if (name === 'asteroids') {
      asteroids.material.uniforms.uZ.value = 950 - k * 3300
    }
  }

  const _tint = new Color()
  const _a = new Color()
  const _b = new Color()
  const WHITE = new Color(1, 1, 1)
  function setDestination(desc = {}) {
    const kind = KINDS[desc.kind] || KINDS[desc.ground] || KINDS.default
    _a.set(desc.color || '#6fcf4a')
    _b.set(desc.accent || '#2f8a2a')
    const isOcean = desc.kind === 'ocean' || desc.ground === 'ocean'
    const isLava = kind.glow >= 1
    if (isOcean) {
      DU.uOcean.value.copy(_a)
      DU.uLand.value.copy(_b)
      DU.uAccent.value.copy(_b).lerp(WHITE, 0.3)
    } else if (isLava) {
      DU.uOcean.value.copy(_b)
      DU.uLand.value.copy(_a)
      DU.uAccent.value.copy(_a).lerp(_b, 0.25)
    } else {
      DU.uOcean.value.copy(_b).multiplyScalar(0.6)
      DU.uLand.value.copy(_a)
      DU.uAccent.value.copy(_b)
    }
    DU.uHigh.value.copy(_a).lerp(WHITE, 0.45)
    DU.uSea.value = kind.sea
    DU.uIce.value = kind.ice
    DU.uBands.value = kind.bands
    DU.uSeaGlow.value = kind.glow
    _tint.copy(_a).lerp(WHITE, 0.35)
    DU.uRim.value.copy(_tint)
    destAtmo.value.copy(_tint)
    destCloud.value = kind.cloud
    U.uTint.value.copy(_a).lerp(WHITE, 0.25)
    destRing.visible = !!(desc.ring ?? desc.showRings)
    destRing.material.color.copy(_b).lerp(WHITE, 0.4)
    // a different face of the same icosphere for every planet name
    let h = 7
    const nm = desc.name || desc.id || ''
    for (let i = 0; i < nm.length; i++) h = (h * 31 + nm.charCodeAt(i)) | 0
    dest.spin.rotation.y = (h & 1023) / 100
    dest.tilt.rotation.x = (((h >> 10) & 255) / 255 - 0.5) * 0.8
  }

  function update(dt, t) {
    if (!group.visible) return
    U.uTime.value = t
    if (clouds.visible) clouds.material.uniforms.uOff.value += dt * 150
    if (streaks.visible) streaks.material.uniforms.uOff.value += dt * (150 + 1700 * warpK)
    if (asteroids.visible) asteroids.material.uniforms.uTime.value = t
    const nb = U.uNebula.value
    nebula.visible = nb > 0.001
    nebula.material.uniforms.uOpacity.value = nb * 0.45
    if (station.root.visible) {
      station.ring.rotation.x += dt * 0.35
      station.lightMat.color.setRGB(1, 0.23, 0.23).multiplyScalar(Math.sin(t * 5) > 0.3 ? 2.2 : 0.25)
    }
    if (earth.node.visible) {
      earth.spin.rotation.y += dt * 0.012
      earth.clouds.rotation.y += dt * 0.006
    }
    if (dest.node.visible) dest.spin.rotation.y += dt * 0.05
    if (gas.node.visible) gas.spin.rotation.y += dt * 0.03
    if (comet.root.visible) comet.head.scale.setScalar(34 + Math.sin(t * 9) * 2.5)
  }

  function reset() {
    U.uDay.value = 1
    U.uSpace.value = 0
    U.uNebula.value = 0
    U.uAtmo.value = 0
    setWarp(0)
    setClouds(0)
    setAltitude(0)
    for (const n of Object.keys(pieces)) pieces[n].visible = false
    nebula.visible = false
  }
  reset()

  return { group, sky, setAltitude, setClouds, show, setWarp, setDestination, update, reset }
}
