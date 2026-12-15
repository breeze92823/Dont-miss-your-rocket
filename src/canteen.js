// The Canteen (west of the waiting room; geometry in spaceport/rooms.js, tunables CANTEEN in config.js).
//
// ORDER: step on a station pad (GRILL / KITCHEN / SWEETS, the SODA FOUNTAIN) -> its menu (coins only).
// The chef plates it up and you're walked to a free stool; the dish DROPS onto the table with a bounce,
// a sparkle and (legendary) a golden glow + choir. EAT (E / the EAT button / tap fast!): each bite flies to
// your mouth while your arm comes up, crunch / chew / slurp, crumbs, the body jiggles, +coins pop out and
// the stomach fills (belly.js). Bites in quick succession build a STREAK (the pitch climbs a note a bite).
// Last bite: ALL GONE!, a burp and the dish's buff (CANTEEN.buffs). Eat past full and... see belly.js.
// CHEF'S SPECIAL: one dish a day at half price with a glow. PUKE-O-MATIC: puke colours for coins.
// EATING CONTEST (stage on the south wall): pay the fee, race 3 bots through a burger tower for
// CANTEEN.contest.time s by tapping EAT. Throwing up = disqualified. Prizes for 1st-3rd.
import { Group, MeshStandardMaterial, Vector3 } from 'three'
import { AIRPORT, BELLY, CANTEEN, FLIGHT } from './config.js'
import { player } from './player.js'
import { lockSeat, seating, sit, SIT, standUp } from './seating.js'
import { registerSfx, sfx } from './audio.js'
import { makeDish } from './airport/food.js'

const Y = AIRPORT.walkY
const SC = 2.8 // dishes drawn much bigger than life (chunky avatars, big tables)
const rr = (a, b) => a + Math.random() * (b - a)
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const ease = (k) => k * k * (3 - 2 * k)
const clamp01 = (v) => Math.max(0, Math.min(1, v))
const deg = (d) => (d * Math.PI) / 180
const ICONS = { ...Object.fromEntries(FLIGHT.menu.items.map((i) => [i.id, i.icon])), juice: '💧', mocktail: '🧑‍🚀' }
const ITEMS = Object.fromEntries(CANTEEN.menu.map((m) => [m.id, m]))
const RAR = CANTEEN.rarities

// A rising pluck per bite in a streak (+ a choir for legendary dishes, a sting for the contest).
registerSfx('biteNote', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.18)
  const f = o.f ?? 523
  tone(d, t, 0.18, { type: 'triangle', f, peak: 0.35 })
  tone(d, t, 0.12, { type: 'sine', f: f * 2, peak: 0.12 })
})
registerSfx('choir', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.25)
  for (const f of [392, 494, 587, 784]) tone(d, t, 1.8, { type: 'sine', f, peak: 0.12, a: 0.25, curve: 'hold', vib: 4, vibRate: 5 })
})
registerSfx('plateDrop', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.35)
  noise('white', d, t, 0.06, { f: 3200, q: 2, peak: 0.5 })
  tone(d, t, 0.25, { type: 'sine', f: 1800, peak: 0.12 })
  tone(d, t + 0.09, 0.15, { type: 'sine', f: 2100, peak: 0.06 })
})

export function createCanteen({ scene, rooms, crowd, fx, hud, store, belly, pop, sayMe, shake, headPos, confirm }) {
  // the bottom action button (boarding's Skip Time waits while we own it)
  const setAct = (cfg) => {
    hud.roomAction = !!cfg
    hud.action(cfg)
  }
  const R = rooms.canteen
  const day = Math.floor(Date.now() / 86_400_000)
  const foods = CANTEEN.menu.filter((m) => m.station !== 'drinks' && m.id !== 'water')
  const special = foods[day % foods.length]
  const priceOf = (it) => (it.id === special.id ? Math.ceil(it.price * CANTEEN.special.discount) : it.price)
  const st = {
    meal: null, // { it, seat, dish, left, bites, g, drop, glow }
    bite: null,
    queued: 0,
    streak: 0,
    lastBite: -9,
    t: 0,
    walking: null, // { seat, t, it }
    near: '',
    inside: false,
    told: false,
    contest: null,
  }
  const tmp = new Vector3()
  const mouth = new Vector3()

  // Chefs behind the counter (one per station) + the soda jerk.
  const chefs = R.stations.map((s) => crowd.add({ x: s.chef.x, z: s.chef.z, y: Y, yaw: 0, mode: 'type', bag: null, hat: true, hatColor: '#ffffff', shirt: '#ffffff', arms: '#ffffff', pants: '#2a2d38', name: 'chef' }))

  // --- Dishes -------------------------------------------------------------------------------------------
  function build(it) {
    const d = makeDish(it.model)
    d.g.scale.setScalar(SC)
    if (it.tint && d.liquid) d.liquid.material = new MeshStandardMaterial({ color: it.tint, roughness: 0.1, transparent: true, opacity: 0.85 })
    if (it.rarity === 'legendary' || it.id === special.id) {
      // a glowing halo under the plate
      const halo = new Group()
      d.g.add(halo)
      d.halo = halo
    }
    return d
  }
  function disposeTree(o) {
    o.traverse((n) => {
      if (n.isMesh && n.geometry && !n.geometry.userData.shared) n.geometry.dispose()
    })
  }
  function clearMeal() {
    const m = st.meal
    if (!m) return
    scene.remove(m.dish.g)
    disposeTree(m.dish.g)
    st.meal = null
    st.bite = null
    st.queued = 0
    belly.body.eating = false
    refreshAction()
  }

  // --- Ordering --------------------------------------------------------------------------------------
  function openMenu(stationId) {
    const s = stationId === 'drinks' ? { name: 'SODA FOUNTAIN', color: CANTEEN.drinks.color } : R.stations.find((x) => x.id === stationId)
    hud.headline(null)
    const body = hud.openWin(s.name, 'w-canteen', 'blue')
    if (stationId !== 'drinks') {
      const sp = document.createElement('p')
      sp.className = 'cn-special'
      sp.innerHTML = `⭐ Chef's Special today: <b>${special.name}</b> half price!`
      body.appendChild(sp)
    }
    const list = document.createElement('div')
    list.className = 'cn-list'
    body.appendChild(list)
    for (const it of CANTEEN.menu.filter((m) => m.station === stationId)) {
      const b = document.createElement('button')
      b.className = `cn-item r-${it.rarity}${it.id === special.id ? ' special' : ''}`
      const fillTxt = it.fill < 0 ? 'settles tummy' : `${'🟩'.repeat(Math.max(1, Math.round(it.fill * it.bites * 5)))}`
      const price = priceOf(it)
      b.innerHTML = `<span class="cn-ico">${ICONS[it.model] ?? '🍽️'}</span><span class="cn-mid"><b>${it.name}</b><small style="color:${RAR[it.rarity].color}">${it.rarity.toUpperCase()}${it.id === special.id ? ' · SPECIAL' : ''}</small><small>${CANTEEN.buffs[it.buff]?.toast.split('!')[0] ?? ''} · ${fillTxt}</small></span><span class="cn-price">${price !== it.price ? `<s>${it.price}</s> ` : ''}${price} 🪙</span>`
      b.addEventListener('pointerup', () => order(it))
      list.appendChild(b)
    }
    sfx('menuOpen', { vol: 0.3 })
  }
  function order(it) {
    if (st.meal || st.walking) return hud.toast('Finish what you have first!')
    if (st.contest) return
    const price = priceOf(it)
    if (!store.spend(price)) return hud.toast('Not enough coins!')
    hud.closeWin()
    sfx('coin')
    sfx('orderUp', { vol: 0.3 })
    const chef = chefs[R.stations.findIndex((s) => s.id === it.station)] ?? chefs[0]
    if (chef) crowd.say(chef, pick(['Coming right up!', 'Order up!', 'Freshly made!', 'Enjoy, astronaut!', 'Extra cheese for you!']), 2)
    // the nearest free stool
    const p = player.position
    let best = null
    let bd = 1e9
    for (const s of R.seats) {
      const d = Math.hypot(s.stand.x - p.x, s.stand.z - p.z)
      if (d < bd) {
        bd = d
        best = s
      }
    }
    st.walking = { seat: best, t: 0, it }
    player.auto = { x: best.stand.x, z: best.stand.z, speed: 9 }
    hud.toast(`${ICONS[it.model] ?? ''} ${it.name}! Grab a seat...`)
  }
  function serve(it, seat) {
    sit(seat.seat, seat.stand, { onStand: () => onStood() })
    const d = build(it)
    const g = d.g
    g.position.set(seat.plate.x, seat.plate.y + 3, seat.plate.z)
    g.rotation.y = seat.seat.yaw + Math.PI
    scene.add(g)
    st.meal = { it, seat, dish: d, left: it.bites, bites: it.bites, drop: 0, wob: 0, idle: 0 }
    belly.body.eating = true
    refreshAction()
  }
  function onStood() {
    // leave the meal on the table; it's cleared if you wander off
    if (st.contest) return
    if (st.meal) st.meal.idle = 0.001
    refreshAction()
  }

  // --- Eating ---------------------------------------------------------------------------------------
  function eat() {
    const m = st.meal
    if (!m || !seating.seat || m.drop < 1 || belly.puking) return
    if (st.bite) {
      st.queued = Math.min(2, st.queued + 1)
      return
    }
    startBite()
  }
  function startBite() {
    const m = st.meal
    const d = m.dish
    const b = { t: 0, flying: [], dur: st.contest ? 0.3 : 0.62, done: false }
    if (d.drink) {
      b.home = d.g.position.clone()
      b.dur = 0.9
    } else {
      const i = m.bites - m.left
      const a0 = Math.floor((i * d.pieces.length) / m.bites)
      const a1 = m.left <= 1 ? d.pieces.length : Math.floor(((i + 1) * d.pieces.length) / m.bites)
      for (let k = a0; k < a1; k++) {
        const piece = d.pieces[k]
        if (!piece?.parent) continue
        const from = new Vector3()
        piece.getWorldPosition(from)
        scene.attach(piece)
        b.flying.push({ obj: piece, from, s0: piece.scale.clone(), off: b.flying.length })
      }
    }
    st.bite = b
  }
  function mouthPos() {
    if (headPos(mouth)) {
      mouth.x += Math.sin(player.facing) * 0.22
      mouth.z += Math.cos(player.facing) * 0.22
      mouth.y -= 0.05
    } else {
      const p = player.renderPosition
      mouth.set(p.x + Math.sin(player.facing) * 0.3, p.y + 1.45, p.z + Math.cos(player.facing) * 0.3)
    }
    return mouth
  }
  function chomp() {
    const m = st.meal
    const it = m.it
    m.left -= 1
    // streak: quick bites climb the scale
    st.streak = st.t - st.lastBite < CANTEEN.streakWindow ? st.streak + 1 : 1
    st.lastBite = st.t
    const semis = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24][Math.min(14, st.streak - 1)]
    sfx(it.sound, { vol: 0.5 })
    sfx('biteNote', { vol: 0.16, f: 392 * Math.pow(2, semis / 12) })
    mouthPos()
    const n = it.sound === 'crunch' ? 16 : it.sound === 'chew' ? 10 : 6
    for (let i = 0; i < n; i++) fx.trail(mouth.x, mouth.y - 0.05, mouth.z, { color: pick(it.crumbs), size: rr(0.03, 0.06), size1: 0.02, alpha: 1, life: rr(0.5, 0.9), vx: rr(-1, 1), vy: rr(0.4, 1.4), vz: rr(-1, 1), drag: 0.8, grav: 7, fadeIn: 0.01 })
    if (it.sound === 'fizzy' || it.sound === 'sip' || it.sound === 'slurp') {
      for (let i = 0; i < 6; i++) fx.trail(mouth.x + rr(-0.06, 0.06), mouth.y, mouth.z + rr(-0.06, 0.06), { glow: true, color: '#ffffff', size: 0.05, size1: 0.01, alpha: 0.8, life: 0.7, vy: rr(0.4, 0.8), grav: -0.2 })
    }
    const r = belly.bite(it.fill)
    const coins = Math.max(1, Math.round(CANTEEN.biteCoins * r.coinsK))
    store.addCoins(coins, null, true)
    pop(`+${coins} 🪙`, mouth.x, mouth.y + 0.5, mouth.z, r.coinsK > 1 ? 'gold big' : 'gold')
    if (st.streak >= 3) pop(`x${st.streak} STREAK!`, mouth.x, mouth.y + 0.9, mouth.z, st.streak >= 8 ? 'perfect big' : 'green', 0.9)
    if (st.streak > 0 && st.streak % 8 === 0) {
      fx.confetti(mouth.x, mouth.y + 0.6, mouth.z, 18)
      sfx('sparkleUp', { vol: 0.3 })
    }
    shake(0.025 + Math.min(0.05, st.streak * 0.004), 0.12)
    store.stat('bites')
    m.wob = 1
    if (Math.random() < 0.18) sayMe(pick(['Yum!', 'Mmm!', 'SO good!', 'Nom nom nom', 'Delicious!', 'Chef\'s kiss!']), 1.2)
    if (m.left <= 0) belly.later(0.35, () => finish())
  }
  function finish() {
    const m = st.meal
    if (!m) return
    const it = m.it
    const p = m.dish.g.position
    sfx('plateDone', { vol: 0.45 })
    belly.later(0.3, () => sfx(it.buff === 'spicy' ? 'fireBurp' : it.buff === 'cold' ? 'brainFreeze' : Math.random() < 0.65 ? 'burp' : 'mmm', { vol: 0.45 }))
    fx.sparkle(p.x, p.y + 0.2, p.z, { count: 26, color: RAR[it.rarity].color, size: 0.22, speed: 2.6, up: 2, life: 0.9, grav: 3 })
    hud.big(`${ICONS[it.model] ?? '🍽️'} ALL GONE!`, 'green', 1.2)
    const bonus = RAR[it.rarity].coins
    if (bonus) {
      store.addCoins(bonus, { x: p.x, y: p.y + 0.5, z: p.z })
      pop(`+${bonus} ${it.rarity.toUpperCase()} BONUS`, p.x, p.y + 1.2, p.z, 'perfect big', 1.4)
    }
    store.stat('dishes')
    if (it.rarity === 'legendary') store.stat('legendDishes')
    belly.applyBuff(it.buff)
    belly.body.eating = false
    // plate whisked away
    belly.later(1.4, () => {
      if (st.meal !== m) return
      fx.puff(p.x, p.y + 0.1, p.z, { count: 8, size: 0.2, alpha: 0.4, life: 0.5, color: '#ffffff' })
      sfx('whoosh', { vol: 0.15, dur: 0.25 })
      clearMeal()
    })
    st.meal.done = true
    refreshAction()
  }
  function stepBite(dt) {
    const b = st.bite
    const m = st.meal
    if (!b || !m) return
    b.t += dt
    mouthPos()
    const d = m.dish
    if (d.drink) {
      const up = b.t < 0.25 ? ease(b.t / 0.25) : b.t < 0.65 ? 1 : 1 - ease((b.t - 0.65) / 0.25)
      tmp.copy(mouth)
      tmp.y -= 0.12 * SC
      d.g.position.lerpVectors(b.home, tmp, clamp01(up))
      d.g.rotation.x = up * 0.9
      if (b.t >= 0.25 && !b.done) {
        b.done = true
        chomp()
      }
      if (d.liquid) {
        const target = Math.max(0.001, m.left / m.bites)
        d.liquid.scale.y += (target - d.liquid.scale.y) * Math.min(1, dt * 6)
      }
      if (b.t >= b.dur) {
        d.g.position.copy(b.home)
        d.g.rotation.x = 0
        endBite()
      }
      return
    }
    const fly = b.dur * 0.45
    for (const f of b.flying) {
      const k = ease(clamp01((b.t - f.off * 0.03) / fly))
      tmp.lerpVectors(f.from, mouth, k)
      tmp.y += Math.sin(k * Math.PI) * 0.15
      f.obj.position.copy(tmp)
      f.obj.rotation.y += dt * 6
      if (b.t >= fly) f.obj.scale.copy(f.s0).multiplyScalar(Math.max(0.001, 1 - (b.t - fly) / 0.1))
    }
    if (b.t >= fly && !b.done) {
      b.done = true
      chomp()
    }
    if (b.t >= b.dur) endBite()
  }
  function endBite() {
    const b = st.bite
    for (const f of b?.flying ?? []) {
      scene.remove(f.obj)
      disposeTree(f.obj)
    }
    st.bite = null
    if (st.queued > 0 && st.meal && st.meal.left > 0) {
      st.queued--
      startBite()
    }
  }

  // The pose on top of SIT while eating: right hand to the mouth, chewing nods.
  const POSE = {}
  for (const k in SIT) POSE[k] = { ...SIT[k] }
  POSE.Neck1 = { x: 0 }
  function pose() {
    if (!seating.seat || !(st.meal || st.contest)) return null
    const b = st.bite
    let arm = 0
    let chew = 0
    if (b) {
      const dur = b.dur
      arm = b.t < dur * 0.45 ? ease(b.t / (dur * 0.45)) : 1 - ease(clamp01((b.t - dur * 0.6) / (dur * 0.4)))
      if (b.t > dur * 0.45) chew = Math.sin(b.t * 40) * 0.5 + 0.5
    }
    if (st.contest?.phase === 'go') {
      // stuffing your face with both hands
      const k = Math.sin(st.t * 18) * 0.5 + 0.5
      arm = 0.65 + k * 0.35
      chew = k
    }
    POSE.ArmR1.x = SIT.ArmR1.x + (deg(-118) - SIT.ArmR1.x) * arm
    POSE.ArmR1.z = SIT.ArmR1.z + (deg(-30) - SIT.ArmR1.z) * arm
    POSE.ArmR2.x = SIT.ArmR2.x + (deg(-62) - SIT.ArmR2.x) * arm
    const both = st.contest?.phase === 'go' ? arm : 0
    POSE.ArmL1.x = SIT.ArmL1.x + (deg(-118) - SIT.ArmL1.x) * both
    POSE.ArmL1.z = SIT.ArmL1.z + (deg(30) - SIT.ArmL1.z) * both
    POSE.ArmL2.x = SIT.ArmL2.x + (deg(-62) - SIT.ArmL2.x) * both
    POSE.Neck1.x = deg(8) * chew
    return POSE
  }

  // --- The HUD action: EAT ---------------------------------------------------------------------------
  let actShown = ''
  function refreshAction() {
    const m = st.meal
    const c = st.contest
    let key = ''
    if (c && c.phase === 'go') key = `contest`
    else if (m && seating.seat && !m.done) key = `eat:${m.it.id}:${m.left}`
    if (key === actShown) return
    actShown = key
    if (!key) return setAct(null)
    if (key === 'contest') setAct({ label: 'TAP TAP TAP!', text: '🍔 EAT!', color: 'green', onTap: () => contestBite() })
    else setAct({ label: `${m.it.name} · ${m.left}/${m.bites} bites`, text: m.dish.drink ? '🥤 DRINK' : '🍴 EAT', color: 'green', onTap: eat })
  }
  function hasAction() {
    return !!actShown
  }

  // --- Puke-O-Matic -----------------------------------------------------------------------------------
  function openPukeShop() {
    hud.headline(null)
    const body = hud.openWin('PUKE-O-MATIC', 'w-canteen', 'blue')
    const p = document.createElement('p')
    p.className = 'cn-special'
    p.textContent = 'Pick the colour of your next... accident. Coins only!'
    body.appendChild(p)
    const list = document.createElement('div')
    list.className = 'cn-list'
    body.appendChild(list)
    const R2 = store.data.rooms
    for (const c of BELLY.colors) {
      const owned = R2.pukes.includes(c.id)
      const worn = R2.puke === c.id
      const b = document.createElement('button')
      b.className = `cn-item${worn ? ' worn' : ''}`
      b.innerHTML = `<span class="cn-ico cn-swatch" style="background:linear-gradient(135deg,${c.cols.join(',')})"></span><span class="cn-mid"><b>${c.name}</b><small>${c.glow ? '✨ glows' : 'classic look'}</small></span><span class="cn-price">${worn ? 'WORN' : owned ? 'WEAR' : `${c.price} 🪙`}</span>`
      b.addEventListener('pointerup', () => {
        if (worn) return
        const wear = () => {
          R2.puke = c.id
          store.touch()
          sfx('upgrade', { vol: 0.4 })
          hud.toast(`${c.name} equipped. Gross!`)
          openPukeShop()
        }
        if (owned) return wear()
        if (!store.spend(c.price)) return hud.toast('Not enough coins!')
        R2.pukes.push(c.id)
        sfx('coin')
        const pp = player.renderPosition
        fx.sparkle(pp.x, pp.y + 1.5, pp.z, { count: 30, color: c.cols[0], speed: 4, up: 3 })
        wear()
      })
      list.appendChild(b)
    }
  }

  // --- Eating contest -----------------------------------------------------------------------------------
  const E = R.contest
  const BOTS = ['Chompy', 'Big Gus', 'Munch Lady', 'Snackzilla', 'Gobbles', 'Tummy Tim']
  function tower(seat) {
    const g = new Group()
    g.position.set(seat.plate.x, seat.plate.y, seat.plate.z)
    g.rotation.y = Math.PI
    const layers = []
    for (let i = 0; i < 4; i++) {
      const d = makeDish('burger')
      d.g.scale.setScalar(SC * (1 - i * 0.06))
      d.g.position.y = i * 0.32
      g.add(d.g)
      layers.push(d)
    }
    scene.add(g)
    return { g, layers, k: 0 }
  }
  function startContest() {
    if (st.meal) clearMeal()
    player.auto = null
    const seats = E.seats
    const mine = seats[1]
    sit(mine.seat, mine.stand, { locked: true, quiet: true })
    const bots = []
    const names = [...BOTS].sort(() => Math.random() - 0.5)
    seats.forEach((s, i) => {
      if (i === 1) return
      const npc = crowd.add({ x: s.seat.x, z: s.seat.z, y: s.seat.y - 0.5, yaw: Math.PI, mode: 'sit', bag: null, name: names[i] })
      if (npc) {
        npc.data.phone = true
        npc.name = names[i]
      }
      bots.push({ npc, name: names[i], seat: s, bites: 0, rate: rr(1.6, 2.6), acc: 0, tower: tower(s) })
    })
    st.contest = { phase: 'intro', t: 0, bots, me: { bites: 0, tower: tower(mine) }, last: 4, boardT: 0 }
    hud.headline('EATING CONTEST!', 'Tap EAT as fast as you can!', 'gold', 2.5)
    sfx('fanfare')
  }
  function contestBite() {
    const c = st.contest
    if (!c || c.phase !== 'go' || belly.puking) return
    c.me.bites++
    st.streak = st.t - st.lastBite < 0.4 ? st.streak + 1 : 1
    st.lastBite = st.t
    eatTower(c.me.tower, true)
    const r = belly.bite(0.022)
    store.stat('bites')
    sfx(Math.random() < 0.5 ? 'crunch' : 'chew', { vol: 0.4 })
    sfx('biteNote', { vol: 0.12, f: 392 * Math.pow(2, Math.min(24, st.streak) / 12) })
    mouthPos()
    pop(`${c.me.bites}`, mouth.x, mouth.y + 0.6, mouth.z, st.streak > 10 ? 'perfect big' : 'gold', 0.6)
    for (let i = 0; i < 8; i++) fx.trail(mouth.x, mouth.y, mouth.z, { color: pick(['#e3a04a', '#7ac943', '#d2412a']), size: rr(0.03, 0.06), size1: 0.02, life: rr(0.4, 0.8), vx: rr(-1.2, 1.2), vy: rr(0.4, 1.6), vz: rr(-1.2, 1.2), drag: 0.8, grav: 7, fadeIn: 0.01 })
    shake(0.02, 0.08)
    void r
  }
  function eatTower(tw, me) {
    const top = tw.layers[tw.layers.length - 1]
    if (!top) return
    const pc = top.pieces.find((p) => p.visible)
    if (pc) pc.visible = false
    top.g.scale.multiplyScalar(0.97)
    if (!top.pieces.some((p) => p.visible)) {
      tw.layers.pop()
      const wp = new Vector3()
      top.g.getWorldPosition(wp)
      fx.sparkle(wp.x, wp.y + 0.2, wp.z, { count: me ? 14 : 6, color: '#ffd84a', speed: 2.4, up: 2 })
      top.g.parent.remove(top.g)
      disposeTree(top.g)
      if (!tw.layers.length) {
        // refill!
        const s = tw.g.position
        const fresh = tower({ plate: { x: s.x, y: s.y, z: s.z } })
        scene.remove(tw.g)
        tw.g = fresh.g
        tw.layers = fresh.layers
        if (me) pop('REFILL!', s.x, s.y + 1.4, s.z, 'green big')
      }
    }
  }
  function stepContest(dt) {
    const c = st.contest
    if (!c) return
    c.t += dt
    if (c.phase === 'intro') {
      const n = Math.ceil(3 - c.t)
      if (n !== c.last && n > 0) {
        c.last = n
        hud.big(`${n}`, 'gold', 0.8)
        sfx('countBeep')
      }
      if (c.t >= 3) {
        c.phase = 'go'
        c.t = 0
        hud.big('GO!!', 'green', 0.9)
        sfx('countBeep', { high: true })
        sfx('cheer', { vol: 0.4 })
        refreshAction()
      }
    } else if (c.phase === 'go') {
      const left = E.time - c.t
      for (const b of c.bots) {
        // bursty bots: fast spurts, short breathers
        const k = Math.sin(c.t * rr(0.8, 1.2) + b.rate) > -0.6 ? 1 : 0.2
        b.acc += dt * b.rate * k * (1 + c.t / E.time * 0.3)
        while (b.acc >= 1) {
          b.acc -= 1
          b.bites++
          eatTower(b.tower, false)
          if (b.npc) {
            b.npc.data.talk = Math.random() < 0.5
            if (Math.random() < 0.3) fx.trail(b.npc.x, b.npc.y + 1.5, b.npc.z - 0.3, { color: '#e3a04a', size: 0.05, size1: 0.02, life: 0.6, vx: rr(-1, 1), vy: 1, vz: rr(-1, 0), grav: 7, fadeIn: 0.01 })
          }
        }
      }
      if ((c.boardT -= dt) <= 0) {
        c.boardT = 0.25
        const rows = [{ name: 'YOU', bites: c.me.bites, me: true }, ...c.bots.map((b) => ({ name: b.name, bites: b.bites }))]
        E.board.refresh(rows, `0:${String(Math.max(0, Math.ceil(left))).padStart(2, '0')}`)
        hud.bigTimer(`🍔 ${c.me.bites} bites · ${Math.max(0, Math.ceil(left))}s`)
      }
      if (belly.puking) endContest(true)
      else if (left <= 0) endContest(false)
    } else if (c.phase === 'done') {
      if (c.t > 3.5) {
        for (const b of c.bots) {
          if (b.npc) crowd.remove(b.npc)
          scene.remove(b.tower.g)
        }
        scene.remove(c.me.tower.g)
        st.contest = null
        st.near = 'contest' // standing up lands you on the pad: don't offer it again until you step off
        lockSeat(false)
        standUp()
        E.board.refresh()
        refreshAction()
      }
    }
  }
  function endContest(dq) {
    const c = st.contest
    c.phase = 'done'
    c.t = 0
    hud.bigTimer(null)
    refreshAction()
    const all = [{ me: true, bites: dq ? -1 : c.me.bites }, ...c.bots.map((b) => ({ bites: b.bites, name: b.name }))].sort((a, b) => b.bites - a.bites)
    const place = all.findIndex((r) => r.me)
    const p = player.renderPosition
    if (dq) {
      hud.headline('DISQUALIFIED! 🤮', 'No puking at the table!', 'red', 3)
      sfx('wahwah', { vol: 0.5 })
      return
    }
    const prize = E.prize[place] ?? 0
    if (place === 0) {
      store.stat('contestWins')
      hud.headline('🏆 EATING CHAMPION!', `${c.me.bites} bites! +${prize} coins`, 'gold', 3.5)
      sfx('fanfare')
      sfx('cheer', { vol: 0.6 })
      fx.confetti(p.x, p.y + 2.5, p.z, 70)
    } else {
      hud.headline(`${['1st', '2nd', '3rd', '4th'][place]} PLACE`, prize ? `+${prize} coins` : `${all[0].name} wins!`, place < 3 ? 'cyan' : 'red', 3)
      sfx(place < 3 ? 'ding' : 'wahwah', { vol: 0.4 })
    }
    if (prize) store.addCoins(prize, { x: p.x, y: p.y + 1.5, z: p.z })
  }

  // --- Per frame ----------------------------------------------------------------------------------------
  function update(dt) {
    st.t += dt
    const p = player.position
    const inside = rooms.inCanteen(p.x, p.z)
    if (inside && !st.inside) {
      if (!st.told) {
        st.told = true
        hud.headline('🍔 THE CANTEEN', `Chef's Special: ${special.name}, half price!`, 'orange', 3)
      }
      sfx('chime', { vol: 0.3 })
    }
    st.inside = inside
    // walking to a stool after ordering
    const w = st.walking
    if (w) {
      w.t += dt
      const s = w.seat
      if (Math.hypot(p.x - s.stand.x, p.z - s.stand.z) < 0.35 || w.t > 6) {
        player.auto = null
        st.walking = null
        serve(w.it, s)
      }
    }
    // pads
    let near = ''
    if (inside && !seating.seat && !st.walking && !st.contest) {
      for (const s of R.stations) if (Math.hypot(p.x - s.pad.x, p.z - s.pad.z) < 1.1) near = `st:${s.id}`
      if (Math.hypot(p.x - R.drinks.pad.x, p.z - R.drinks.pad.z) < 1.1) near = 'st:drinks'
      if (Math.hypot(p.x - R.pukeOMatic.pad.x, p.z - R.pukeOMatic.pad.z) < 1.1) near = 'puke'
      if (Math.hypot(p.x - E.pad.x, p.z - E.pad.z) < 1.2) near = 'contest'
      // walk into a stool: sit (and pick your meal back up if it's here)
      for (const s of R.seats) {
        if (Math.hypot(p.x - s.seat.x, p.z - s.seat.z) < 0.9 && seating.cooldown <= 0 && !player.auto) {
          if (st.meal && st.meal.seat !== s) continue
          sit(s.seat, s.stand, { onStand: () => onStood() })
          if (st.meal) st.meal.idle = 0
          refreshAction()
          break
        }
      }
    }
    if (near !== st.near) {
      st.near = near
      if (near.startsWith('st:')) {
        const id = near.slice(3)
        const ci = R.stations.findIndex((s) => s.id === id)
        if (chefs[ci]) crowd.say(chefs[ci], pick(['What can I get you?', 'Hungry, astronaut?', 'Fresh off the grill!', 'Try the special!']), 2.5)
        openMenu(id)
      } else if (near === 'puke') openPukeShop()
      else if (near === 'contest') confirm('Eating Contest', E.fee, startContest, `Out-eat 3 hungry rivals in ${E.time} s! Prizes: ${E.prize.join(' / ')} coins. Puking = disqualified!`)
      else hud.closeWinIf('w-canteen')
    }
    // the dish: drop in with a bounce, wobble on each bite, steam
    const m = st.meal
    if (m) {
      const g = m.dish.g
      if (m.drop < 1) {
        m.drop = Math.min(1, m.drop + dt * 2.2)
        const k = m.drop
        const bounce = k < 0.6 ? 1 - (k / 0.6) ** 2 : Math.abs(Math.sin(((k - 0.6) / 0.4) * Math.PI)) * 0.12 * (1 - k)
        g.position.y = m.seat.plate.y + bounce * 3
        if (m.drop >= 1) {
          g.position.y = m.seat.plate.y
          sfx('plateDrop')
          sfx('sizzle', { vol: 0.2 })
          fx.puff(g.position.x, g.position.y + 0.05, g.position.z, { count: 8, color: '#ffffff', size: 0.2, spread: 0.3, up: 0.3, alpha: 0.35, life: 0.5 })
          fx.sparkle(g.position.x, g.position.y + 0.3, g.position.z, { count: 20, color: RAR[m.it.rarity].color, speed: 2.5, up: 2.5 })
          if (m.it.rarity === 'legendary') {
            sfx('choir')
            hud.big(`✨ LEGENDARY ${m.it.name.toUpperCase()} ✨`, 'gold', 1.8)
            fx.confetti(g.position.x, g.position.y + 1, g.position.z, 30)
          } else if (m.it.rarity === 'epic') sfx('shimmer', { vol: 0.35 })
          hud.toast('Tap EAT (or press E) - fast bites build a streak!', 2.4)
        }
      }
      m.wob = Math.max(0, m.wob - dt * 4)
      const sq = 1 + Math.sin(m.wob * 20) * m.wob * 0.08
      g.scale.set(SC * sq, SC / sq, SC * sq)
      if (m.dish.steam && Math.random() < dt * 4) {
        const sp = m.dish.steam
        tmp.copy(sp).multiplyScalar(SC).add(g.position)
        fx.puff(tmp.x, tmp.y, tmp.z, { count: 1, size: 0.1, grow: 3, alpha: 0.25, up: 0.5, life: 1.2, color: '#ffffff' })
      }
      if ((m.it.rarity === 'legendary' || m.it.id === special.id) && Math.random() < dt * 10) fx.sparkle(g.position.x + rr(-0.3, 0.3), g.position.y + rr(0.1, 0.5), g.position.z + rr(-0.3, 0.3), { count: 1, color: '#ffd84a', size: 0.2, speed: 0.3, up: 0.5, grav: -0.3, life: 0.8 })
      // wandered off: the busser clears it
      if (m.idle > 0 && !seating.seat) {
        m.idle += dt
        if (m.idle > 25 || !inside) clearMeal()
      }
    }
    stepBite(dt)
    stepContest(dt)
    refreshAction()
  }

  // --- The dining close-up: from across the table (or in front of the contest stage) ---------------------
  const cam = { on: false, pos: new Vector3(), look: new Vector3(), tp: new Vector3(), tl: new Vector3() }
  function camera_(c, dt) {
    const m = st.meal
    const contest = st.contest
    let want = false
    if (contest && seating.seat) {
      cam.tp.set(E.x, Y + 2.9, E.z - 5.2)
      cam.tl.set(E.x, Y + 1.3, E.z + 0.4)
      want = true
    } else if (m && seating.seat && m.seat.seat === seating.seat) {
      const s = m.seat.seat
      const t = m.seat.table
      const dx = t.x - s.x
      const dz = t.z - s.z
      const d = Math.hypot(dx, dz) || 1
      const ux = dx / d
      const uz = dz / d
      // across the table, a little to the side, looking down at your face + the plate
      cam.tp.set(s.x + ux * 3.0 - uz * 1.1, Y + 2.15, s.z + uz * 3.0 + ux * 1.1)
      cam.tl.set(s.x + ux * 0.45, Y + 1.15, s.z + uz * 0.45)
      want = true
    }
    if (!want) {
      cam.on = false
      return false
    }
    if (!cam.on) {
      cam.on = true
      cam.pos.copy(c.position)
      c.getWorldDirection(cam.look).multiplyScalar(4).add(c.position)
    }
    const k = Math.min(1, dt * 3.5)
    cam.pos.lerp(cam.tp, k)
    cam.look.lerp(cam.tl, k)
    c.position.copy(cam.pos)
    c.lookAt(cam.look)
    return true
  }

  // E (or Enter) eats while seated at a meal / in the contest.
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return
    if (e.code !== 'KeyE' || e.target?.tagName === 'INPUT') return
    if (st.contest?.phase === 'go') contestBite()
    else if (st.meal && seating.seat) eat()
  })

  return {
    update,
    pose,
    hasAction,
    camera: camera_,
    get busy() {
      return !!(st.meal && seating.seat) || !!st.contest || !!st.walking
    },
    get inside() {
      return st.inside
    },
    special,
  }
}
