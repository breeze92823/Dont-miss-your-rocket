// Daily quests (QUESTS in config.js): QUESTS.perDay picked from the pool each day (the same for the whole
// day, by date), progress = how much a stat grew since the quest was given (or the stat itself for
// `max` quests like the best combo). A Quests tile under the left HUD tiles opens the list; finished
// quests are claimed there for coins. Saved in store.data.rooms.quests.
import { QUESTS } from './config.js'
import { sfx } from './audio.js'
import { mulberry32 } from './textures.js'

export function createQuests({ hud, store, fx, getPlayer }) {
  const Q = store.data.rooms.quests
  const today = () => Math.floor(Date.now() / 86_400_000)
  const statOf = (k) => (k === 'planets' ? store.data.stats.planets.length : store.data.stats[k] || 0)
  function roll() {
    const d = today()
    if (Q.day === d && Q.ids.length) return
    const rnd = mulberry32(d * 7919)
    const pool = [...QUESTS.pool]
    const ids = []
    while (ids.length < QUESTS.perDay && pool.length) ids.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0].id)
    Q.day = d
    Q.ids = ids
    Q.done = []
    Q.base = {}
    for (const id of ids) {
      const q = QUESTS.pool.find((x) => x.id === id)
      Q.base[id] = q.max ? 0 : statOf(q.stat)
    }
    store.touch()
  }
  const quest = (id) => QUESTS.pool.find((x) => x.id === id)
  const progress = (q) => Math.min(q.goal, q.max ? statOf(q.stat) : statOf(q.stat) - (Q.base[q.id] ?? 0))
  const ready = (q) => !Q.done.includes(q.id) && progress(q) >= q.goal

  // The tile (under Claim! / Rewards / Awards).
  const left = hud.root.querySelector('.hud-left')
  const tile = document.createElement('button')
  tile.className = 'tile t-quests'
  tile.innerHTML = '<span class="ico">📜</span><span class="lbl">Quests</span><span class="notif">!</span>'
  left?.appendChild(tile)
  const dot = tile.querySelector('.notif')
  tile.addEventListener('pointerup', () => {
    sfx('pop')
    open()
  })

  function open() {
    roll()
    const body = hud.openWin('DAILY QUESTS', 'w-quests', 'gold')
    const list = document.createElement('div')
    list.className = 'qs-list'
    body.appendChild(list)
    for (const id of Q.ids) {
      const q = quest(id)
      if (!q) continue
      const v = progress(q)
      const done = Q.done.includes(id)
      const row = document.createElement('div')
      row.className = `qs-row${done ? ' done' : ''}`
      row.innerHTML = `<div class="qs-mid"><b>${q.text}</b><div class="qs-bar"><i style="width:${(v / q.goal) * 100}%"></i><span>${done ? 'Claimed' : `${v} / ${q.goal}`}</span></div></div>`
      const btn = document.createElement('button')
      btn.className = `qs-claim${ready(q) ? ' go' : ''}`
      btn.innerHTML = done ? '✔' : `${q.coins} 🪙`
      btn.disabled = !ready(q)
      btn.addEventListener('pointerup', () => {
        if (!ready(q)) return
        Q.done.push(id)
        const p = getPlayer()
        store.addCoins(q.coins, { x: p.x, y: p.y + 1.6, z: p.z })
        sfx('fanfare')
        fx.confetti(p.x, p.y + 2, p.z, 40)
        hud.big(`📜 +${q.coins} COINS!`, 'gold', 1.4)
        store.touch()
        refresh()
        open()
      })
      row.appendChild(btn)
      list.appendChild(row)
    }
    const foot = document.createElement('p')
    foot.className = 'qs-foot'
    foot.textContent = 'New quests every day!'
    body.appendChild(foot)
  }
  const told = new Set()
  function refresh() {
    roll()
    let any = false
    for (const id of Q.ids) {
      const q = quest(id)
      if (!q) continue
      if (ready(q)) {
        any = true
        if (!told.has(id)) {
          told.add(id)
          hud.toast(`📜 Quest complete: ${q.text}! Claim it in Quests.`, 3)
          sfx('sparkleUp', { vol: 0.35 })
        }
      }
    }
    dot.style.display = any ? '' : 'none'
  }
  store.on((e) => {
    if (e.type === 'stats' || e.type === 'hydrate') refresh()
  })
  // a guest's first session: mark what was already claimable so it isn't toasted on load
  roll()
  for (const id of Q.ids) if (quest(id) && ready(quest(id))) told.add(id)
  refresh()
  return { open, refresh }
}
