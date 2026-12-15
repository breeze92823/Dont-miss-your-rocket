// Captain Cosmo: the astronaut who checks you in at the head of the line. A chunky white space suit
// (round helmet with a big black visor, blue neck ring, chest control panel, orange shoulder pads,
// red life-support pack, antenna) built from rounded blocks. Feet at the origin, facing +Z.
// makeCosmo() returns { root, update(dt, t, mode) }: mode 'wave' raises the right arm and waves,
// anything else idles (breathing, a slow look around).
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry } from 'three'
import { pole, rbox, ring } from '../detail.js'
import { std } from '../propkit.js'

const SUIT = std('#f2f4fa', { roughness: 0.55 })
const GREY = std('#c4cbdc', { roughness: 0.6 })
const DARK = std('#2a3042', { roughness: 0.7 })
const ORANGE = std('#ff6a2a', { roughness: 0.5 })
const BLUE = std('#2346d8', { roughness: 0.45 })
const NAVY = std('#1a2560', { roughness: 0.5 })
const RED = std('#d8322a', { roughness: 0.55 })
const VISOR = new MeshStandardMaterial({ color: '#05070d', roughness: 0.08, metalness: 0.6 })
const LIGHTS = ['#ffd21f', '#3fd8ff', '#3fe07a', '#ff3b3b'].map((c) => new MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }))
const SCREEN = new MeshStandardMaterial({ color: '#3fe8ff', emissive: '#2ad0ff', emissiveIntensity: 0.8 })

function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

export function makeCosmo(scale = 1.15) {
  const root = new Group()
  const body = new Group() // everything above the boots (bobs a little while breathing)
  root.add(body)
  root.scale.setScalar(scale)

  // Boots + legs.
  for (const s of [-1, 1]) {
    part(root, rbox(0.4, 0.26, 0.56, 0.08, 2), GREY, s * 0.22, 0.13, 0.05)
    part(root, rbox(0.42, 0.06, 0.58, 0.03, 1), DARK, s * 0.22, 0.03, 0.05)
    part(body, rbox(0.38, 0.72, 0.42, 0.1, 2), SUIT, s * 0.22, 0.62, 0)
    part(body, rbox(0.41, 0.16, 0.45, 0.06, 1), GREY, s * 0.22, 0.56, 0)
  }
  // Belt + torso.
  part(body, rbox(0.92, 0.2, 0.56, 0.08, 2), GREY, 0, 1.06, 0)
  part(body, rbox(0.98, 0.82, 0.6, 0.18, 3), SUIT, 0, 1.55, 0)
  // Chest control panel: navy box, four lights and a cyan screen.
  const panel = new Group()
  panel.position.set(0, 1.56, 0.3)
  panel.rotation.x = -0.12
  body.add(panel)
  part(panel, rbox(0.52, 0.34, 0.1, 0.04, 1), NAVY, 0, 0, 0.02)
  LIGHTS.forEach((m, i) => part(panel, rbox(0.08, 0.07, 0.04, 0.015, 1), m, -0.16 + i * 0.107, 0.08, 0.08))
  part(panel, rbox(0.4, 0.1, 0.04, 0.02, 1), SCREEN, 0, -0.07, 0.08)
  // Life-support pack.
  part(body, rbox(0.84, 0.92, 0.32, 0.12, 2), RED, 0, 1.58, -0.44)
  part(body, rbox(0.6, 0.12, 0.34, 0.04, 1), GREY, 0, 1.92, -0.45)
  // Neck ring + helmet (its own group, so it can look around).
  part(body, new CylinderGeometry(0.36, 0.4, 0.14, 24), BLUE, 0, 2.0, 0)
  part(body, ring(0.37, 0.05, 24, 8).rotateX(Math.PI / 2), BLUE, 0, 2.07, 0)
  const head = new Group()
  head.position.set(0, 2.08, 0)
  body.add(head)
  part(head, new SphereGeometry(0.48, 28, 20), SUIT, 0, 0.36, 0)
  // Visor: a flattened black dome sitting on the front of the helmet.
  const visor = part(head, new SphereGeometry(0.4, 28, 18), VISOR, 0, 0.38, 0.17)
  visor.scale.set(1, 0.82, 0.78)
  part(head, ring(0.42, 0.035, 28, 6).rotateX(-0.08), GREY, 0, 0.38, 0.13).scale.set(1, 0.84, 1)
  // Antenna on the left of the helmet.
  part(head, pole(0.022, 0, 0.75, 6), DARK, -0.3, 0.6, -0.05)
  part(head, new SphereGeometry(0.06, 10, 8), LIGHTS[3], -0.3, 1.36, -0.05)

  // Arms: a pivot at each shoulder, hanging down (-Y).
  const arms = []
  for (const s of [-1, 1]) {
    const pivot = new Group()
    pivot.position.set(s * 0.62, 1.86, 0)
    body.add(pivot)
    part(pivot, rbox(0.42, 0.26, 0.48, 0.1, 2), ORANGE, 0, 0.02, 0)
    part(pivot, rbox(0.32, 0.5, 0.36, 0.1, 2), SUIT, 0, -0.3, 0)
    part(pivot, rbox(0.34, 0.1, 0.38, 0.04, 1), ORANGE, 0, -0.5, 0)
    part(pivot, rbox(0.3, 0.32, 0.34, 0.1, 2), SUIT, 0, -0.7, 0)
    part(pivot, rbox(0.3, 0.22, 0.32, 0.1, 2), GREY, 0, -0.95, 0)
    pivot.rotation.z = s * 0.1
    arms.push(pivot)
  }

  let wave = 0
  function update(dt, t, mode) {
    wave += ((mode === 'wave' ? 1 : 0) - wave) * Math.min(1, dt * 6)
    body.position.y = Math.sin(t * 1.6) * 0.012
    head.rotation.y = Math.sin(t * 0.37) * 0.25 + Math.sin(t * 0.91) * 0.06
    head.rotation.x = Math.sin(t * 0.53) * 0.04
    const [l, r] = arms
    l.rotation.set(Math.sin(t * 1.6) * 0.04, 0, -0.1)
    // Right arm: up and out, the forearm-less wave swings side to side.
    r.rotation.set(0, 0, 0.1 + wave * (2.5 + Math.sin(t * 9) * 0.35))
  }

  return { root, update }
}
