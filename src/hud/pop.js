// Floating text over a point in the world ("+3", "PERFECT!", "x10 STREAK!"): a pooled DOM label that
// pops up, rises and fades (rooms.css .rm-pop). Projected once when spawned, then it drifts in screen space.
import { Vector3 } from 'three'

export function createPopper(root, camera) {
  const pool = []
  const v = new Vector3()
  for (let i = 0; i < 14; i++) {
    const e = document.createElement('div')
    e.className = 'rm-pop'
    root.appendChild(e)
    pool.push({ e, until: 0 })
  }
  let cursor = 0
  // cls: '' | 'gold' | 'green' | 'red' | 'big' | 'perfect' (several space-separated)
  return function pop(text, x, y, z, cls = '', dur = 1.0) {
    v.set(x, y, z).project(camera)
    if (v.z > 1) return
    const p = pool[cursor]
    cursor = (cursor + 1) % pool.length
    const e = p.e
    e.textContent = text
    e.className = `rm-pop ${cls}`
    e.style.left = `${((v.x + 1) / 2) * 100}%`
    e.style.top = `${((1 - v.y) / 2) * 100}%`
    e.style.setProperty('--dx', `${(Math.random() - 0.5) * 60}px`)
    e.style.animationDuration = `${dur}s`
    void e.offsetWidth
    e.classList.add('go')
  }
}
