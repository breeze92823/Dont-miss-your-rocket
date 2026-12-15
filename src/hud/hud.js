// All on-screen UI: the cutscene letterbox (bars, subtitle, title, Skip), the
// gameplay HUD (coins, Rewards / Shop / Destinations, Be Security / Be Pilot,
// the six power buttons, Board The Plane, queue position + Skip Line, prompts,
// big pop text, toasts, announcements, boarding pass) and the modal windows.
// Everything is bought with coins (see PRICES); nothing uses premium currency.
import './hud.css'
import { CHECKIN, PRICES } from '../config.js'
import { store } from '../store.js'
import { isMuted, setMuted, sfx } from '../audio.js'
import { ICON } from './icons.js'
import { createDialog } from './dialog.js'
import { createWindows } from './windows.js'
import { onNetChange } from '../net.js'
import { onReservedAreas } from '../bloxity.js'
import { Vector3 } from 'three'

function el(tag, cls, html = '', parent = null) {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html) e.innerHTML = html
  parent?.appendChild(e)
  return e
}
function tap(e, fn) {
  e.addEventListener('pointerdown', (ev) => ev.stopPropagation())
  e.addEventListener('click', (ev) => {
    ev.stopPropagation()
    fn(ev)
  })
}
const coinTag = (n) => (n > 0 ? `<span class="price">${ICON.coin}${n}</span>` : '<span class="price free">FREE</span>')

export function createHud({ onAction }) {
  const root = el('div', 'hud mode-cutscene', '', document.body)
  let camera = null
  const v = new Vector3()

  // --- Cinematic layer --------------------------------------------------------------------
  const cine = el('div', 'cine', '', root)
  el('div', 'cine-bar top', '', cine)
  const bottomBar = el('div', 'cine-bar bottom', '', cine)
  const sub = el('div', 'cine-sub', '', bottomBar)
  const title = el('div', 'cine-title', `<div class="logo"><span class="l1">Don't Miss</span><span class="l2">Your Rocket!</span><span class="plane">✈</span></div><div class="tag">Terminal 1 · Departures</div>`, cine)
  const skip = el('button', 'cine-skip', `${ICON.skip}<span>Skip</span>`, cine)
  const fade = el('div', 'cine-fade', '', root)
  let onSkip = null
  tap(skip, () => {
    sfx('click')
    onSkip?.()
  })

  // --- Gameplay HUD ---------------------------------------------------------------------------
  const play = el('div', 'play', '', root)
  const left = el('div', 'hud-left', '', play)
  const tile = (cls, icon, label, fn) => {
    const b = el('button', `tile ${cls}`, `<span class="ico">${icon}</span><span class="lbl">${label}</span>`, left)
    tap(b, () => {
      sfx('pop')
      fn()
    })
    return b
  }
  // Claim! (Free Gifts by play time) / Rewards (Daily calendar) / Awards (achievements). The Store is
  // the shopkeeper in the lobby (and the hammer pedestal); its window is still windows.shop().
  const claimBtn = tile('t-claim', ICON.gift, 'Claim!', () => windows.gifts())
  const rewardsBtn = tile('t-rewards', ICON.rewards, 'Rewards', () => openRewards())
  const awardsBtn = tile('t-awards', ICON.award, 'Awards', () => windows.awards())
  const dot = el('span', 'notif', '!', rewardsBtn)
  const giftDot = el('span', 'notif', '!', claimBtn)
  const awardDot = el('span', 'notif', '!', awardsBtn)

  // Be Security / Be Pilot + the six powers. On big screens the tray is `display: contents` and
  // they sit where they always did; on phones (hud.css compact query) it folds into one Powers
  // button that opens a panel, so the middle of the screen stays clear.
  const tray = el('div', 'hud-tray', '', play)
  const trayBtn = el('button', 'tray-btn', `<span class="ico">${ICON.bolt}</span><span class="lbl">Powers</span>`, play)
  const setTray = (on) => root.classList.toggle('tray-open', on)
  tap(trayBtn, () => {
    sfx('pop')
    setTray(!root.classList.contains('tray-open'))
  })
  // Any touch outside the open tray closes it (capture, so the look / joystick zones still work).
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (root.classList.contains('tray-open') && !tray.contains(e.target) && !trayBtn.contains(e.target)) setTray(false)
    },
    { capture: true },
  )

  const role = (cls, icon, label, key, price) => {
    const b = el('button', `role ${cls}`, `<span class="burst"></span><span class="ico">${icon}</span><span class="lbl">${label}</span><span class="sub"></span>`, tray)
    tap(b, () => {
      sfx('pop')
      setTray(false)
      onAction('job', key) // jobs.js: pay + enter the mode (or leave it)
    })
    return b
  }
  // The jobs (Be Security / Be Pilot) live in the Store's Jobs tab now; their buttons stay hidden.
  const roleSec = role('r-sec hidden-role', ICON.police, 'Be Security', 'security', PRICES.beSecurity)
  const rolePil = role('r-pil hidden-role', ICON.pilot, 'Be Pilot', 'pilot', PRICES.bePilot)

  const right = el('div', 'hud-right', '', tray)
  const power = (cls, icon, label, key, price, custom) => {
    const b = el('button', `power ${cls}`, `<span class="ico">${icon}</span><span class="lbl">${label}</span>${coinTag(price)}`, right)
    tap(b, () => {
      setTray(false)
      custom ? custom() : confirmBuy(label, price, () => onAction(key))
    })
  }
  // Kill All / Scare All / Emoji down the right edge (the other trolls are in the Store).
  power('p-kill', ICON.devil, 'Kill All', 'killAll', PRICES.killAll)
  power('p-scare', ICON.skull, 'Scare All', 'scareAll', PRICES.scareAll)
  power('p-emoji', ICON.emoji, 'Emoji', 'emoji', PRICES.emoji, () => openEmoji())

  // Top centre: Reset Avatar (free, puts you back somewhere safe for the phase you're in) and
  // Skip To End (coins: straight to the landing on your planet).
  const top = el('div', 'hud-top', '', play)
  const topRow = el('div', 'top-row', '', top)
  const resetBtn = el('button', 'tbtn t-reset', `<span class="ico">${ICON.reset}</span><span class="lbl">Reset Avatar</span>`, topRow)
  tap(resetBtn, () => {
    sfx('pop')
    onAction('resetAvatar')
  })
  const board = el('button', 'tbtn t-end', `<span class="ico">${ICON.skipEnd}</span><span class="lbl">Skip To End</span>`, topRow)
  tap(board, () => confirmBuy('Skip To End', PRICES.skipToEnd, () => onAction('skipToEnd'), 'Skip every line and fly straight to your planet!', () => onAction('canSkipToEnd')))
  // The trip progress bar (HOME -> ??? -> planet name) under the top buttons.
  const trip = el('div', 'trip-bar', '<div class="tb-track"><i class="tb-fill"></i><span class="tb-rocket">🚀</span></div><div class="tb-labels"><span class="tb-from">HOME</span><span class="tb-to">???</span></div>', top)
  const planeTimer = el('div', 'plane-timer', '<span class="pt-l"></span><span class="pt-t"></span>', top)
  const inLine = el('div', 'inline-pill', "You're in line!", top)
  const hintEl = el('div', 'hint-pill', '', top)
  const dialog = createDialog(root, { sfx, typeSpeed: CHECKIN.typeSpeed, hold: CHECKIN.hold })

  const coins = el('div', 'hud-coins', `<span class="ico">${ICON.coin}</span><span class="n">0</span>`, play)
  const coinN = coins.querySelector('.n')

  const bottom = el('div', 'hud-bottom', '', play)
  const pos = el('div', 'pos', '', bottom)
  const lineRow = el('div', 'line-row', '', bottom)
  const skipLine = el('button', 'skipline', `<span>Skip Line</span>${coinTag(PRICES.skipLine)}`, lineRow)
  tap(skipLine, () => {
    if (store.data.freeSkips > 0) {
      sfx('pop')
      return onAction('skipLine', 'free')
    }
    confirmBuy('Skip Line', PRICES.skipLine, () => onAction('skipLine'), 'Jump straight to the front of the line.')
  })
  const sabotage = el('button', 'skipline sabotage', `<span>Sabotage</span>${coinTag(PRICES.sabotage)}`, lineRow)
  tap(sabotage, () => confirmBuy('Sabotage', PRICES.sabotage, () => onAction('sabotage'), 'Throw banana peels down the line: everyone ahead of you slips and you sneak up 3 places!', () => onAction('canSabotage')))
  const refreshSkips = () => {
    const n = store.data.freeSkips || 0
    skipLine.querySelector('.price')?.remove()
    skipLine.insertAdjacentHTML('beforeend', n > 0 ? `<span class="price free">FREE x${n}</span>` : coinTag(PRICES.skipLine))
  }
  // Bottom action: "Plane arriving in 2:21" + Skip Time, "Seat 24E | Cruising..." + Skip Time, Fly Again.
  const act = el('div', 'hud-act', '<div class="act-slot"></div><div class="act-l"></div><button class="act-b"><span class="act-t"></span><span class="act-p"></span></button>', play)
  const actSlot = act.querySelector('.act-slot') // extra controls above the label (the seat bar on board)
  const actL = act.querySelector('.act-l')
  const actB = act.querySelector('.act-b')
  let actTap = null
  tap(actB, () => actTap?.())
  // "now boarding": a dark card with a hanging sign while the game moves you onto the plane.
  const nb = el('div', 'nowboarding', '<div class="nb-wire l"></div><div class="nb-wire r"></div><div class="nb-sign"><span class="nb-t">now boarding</span><span class="nb-bar"><i></i></span></div>', root)
  const promptEl = el('div', 'prompt', '', root)
  const statusEl = el('div', 'status', '', root)
  const bigEl = el('div', 'big', '', root)
  const toasts = el('div', 'toasts', '', root)
  const announceEl = el('div', 'announce', '', root)
  const pass = el('div', 'pass', '', root)
  let passTimer = 0
  tap(pass, () => pass.classList.toggle('tucked'))
  // Hotbar slot "1 · Rocket Entry Pass" + its card: unused now (the rocket game has no entry pass), always hidden.
  const passSlot = el('button', 'pass-slot', `<i>1</i><span class="ico">${ICON.pass}</span><span class="ps-l">Rocket Entry Pass</span>`, play)
  tap(passSlot, () => {
    sfx('pop')
    pass.classList.toggle('tucked')
  })
  // Phase headline (BLAST OFF!, WE'RE IN SPACE! ...) + subline, the landing card and a big timer line.
  const head = el('div', 'headline', '<div class="hl-t"></div><div class="hl-s"></div>', root)
  let headTimer = 0
  const landCard = el('div', 'land-card', '', root)
  const bigTimerEl = el('div', 'big-timer', '', root)

  const mute = el('button', 'mute', isMuted() ? ICON.mute : ICON.sound, root)
  tap(mute, () => {
    setMuted(!isMuted())
    mute.innerHTML = isMuted() ? ICON.mute : ICON.sound
    sfx('click')
  })

  // --- Platform reserved areas -------------------------------------------------------------
  // Boxity draws its toolbar (top-left; the whole width on narrow phones) and the chat feed under
  // it over the game. These CSS variables keep the HUD out of them (hud.css):
  //   --rz-left / --rz-right  how far down the reserved areas reach at the left / right edge
  //   --top-x / --top-y       where Board The Plane sits: beside the toolbar when it fits, else under
  //                           the toolbar (and the chat feed, when that is under it too)
  //   --band-x / --band-y     the same for the job banner (jobs.css), which is wider
  // The lowest top for something centred on x, half as wide as `half` and `h` tall.
  function clearTop(areas, x, half, h) {
    let y = 0
    for (const a of [...areas].sort((p, q) => p.top - q.top)) {
      const hits = a.left < x + half && a.left + a.width > x - half && a.top < y + h
      if (hits) y = Math.max(y, a.top + a.height)
    }
    return y
  }
  // Centre x + top for a top-centre element `half` wide: beside the toolbar if it fits there
  // (clear of the right-hand button column), else centred and pushed down under what it hits.
  function topSpot(areas, half, bandR, rightCol) {
    const w = innerWidth
    let x = Math.max(w / 2, bandR + 8 + half)
    if (x + half > w - rightCol) x = w / 2
    return [x, clearTop(areas, x, half, 60)]
  }
  let jobBanner = null
  const bannerSize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => layoutReserved(lastAreas)) : null
  function layoutReserved(areas) {
    const w = innerWidth
    let left = 0
    let right = 0
    let bandR = 0
    for (const a of areas) {
      const r = a.left + a.width
      const b = a.top + a.height
      if (a.left < 120) left = Math.max(left, b)
      if (r > w - 64) right = Math.max(right, b) // reaches the right-hand button column
      if (a.top < 40) bandR = Math.max(bandR, r)
    }
    // The job banner (jobs.js) is made after the HUD; watch its size once it exists.
    if (!jobBanner && (jobBanner = root.querySelector('.job-hud'))) bannerSize?.observe(jobBanner)
    // Top-right buttons: the mute, plus the touch day / respawn row beside it on landscape phones
    // (hud.css). The job banner only has the mute beside it (the touch buttons hide on duty).
    const rightCol = innerHeight <= 560 ? 176 : 64
    // Board The Plane (+ the in-line pill and plane clock under it) stays at the top of the screen:
    // it keeps clear of the toolbar row only, not the chat feed under it - on portrait phones that
    // feed would push it a third of the way down, over the player.
    const toolbarRow = areas.filter((a) => a.top < 40)
    const [x, y] = topSpot(toolbarRow, Math.max(150, topRow.offsetWidth / 2 || 190) + 6, bandR, rightCol)
    const [bx, by] = topSpot(areas, Math.max(120, (jobBanner?.offsetWidth || 0) / 2 || 200) + 6, bandR, 64)
    const s = root.style
    s.setProperty('--rz-left', `${left}px`)
    s.setProperty('--rz-right', `${right}px`)
    s.setProperty('--top-x', `${x}px`)
    s.setProperty('--top-y', `${y}px`)
    s.setProperty('--band-x', `${bx}px`)
    s.setProperty('--band-y', `${by}px`)
    document.body.style.setProperty('--rz-right', `${right}px`)
  }
  let lastAreas = []
  onReservedAreas((areas) => layoutReserved((lastAreas = areas)))
  // Board's width changes with the font / its price, so lay out again once things settle.
  addEventListener('resize', () => requestAnimationFrame(() => layoutReserved(lastAreas)))
  document.fonts?.ready.then(() => layoutReserved(lastAreas))
  setTimeout(() => layoutReserved(lastAreas), 1000)

  // --- Coins ------------------------------------------------------------------------------
  let shown = store.coins
  let counting = null
  coinN.textContent = shown
  function countTo(n) {
    cancelAnimationFrame(counting)
    const from = shown
    const t0 = performance.now()
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 600)
      shown = Math.round(from + (n - from) * (1 - (1 - k) ** 3))
      coinN.textContent = shown
      if (k < 1) counting = requestAnimationFrame(step)
    }
    step()
    coins.classList.remove('bump')
    void coins.offsetWidth
    coins.classList.add('bump')
  }
  function flyCoins(from, n) {
    const rect = coins.querySelector('.ico').getBoundingClientRect()
    let sx = innerWidth / 2
    let sy = innerHeight / 2
    if (from && camera) {
      v.set(from.x, from.y, from.z).project(camera)
      sx = (v.x * 0.5 + 0.5) * innerWidth
      sy = (-v.y * 0.5 + 0.5) * innerHeight
    }
    const count = Math.min(12, Math.max(4, Math.round(n / 5)))
    for (let i = 0; i < count; i++) {
      const c = el('div', 'flycoin', ICON.coin, root)
      const jx = (Math.random() - 0.5) * 120
      const jy = (Math.random() - 0.5) * 80
      c.style.left = `${sx}px`
      c.style.top = `${sy}px`
      c.animate(
        [
          { transform: 'translate(-50%,-50%) scale(0.4)', opacity: 0 },
          { transform: `translate(calc(-50% + ${jx}px), calc(-50% + ${jy}px)) scale(1.1)`, opacity: 1, offset: 0.3 },
          { transform: `translate(calc(-50% + ${rect.left + rect.width / 2 - sx}px), calc(-50% + ${rect.top + rect.height / 2 - sy}px)) scale(0.7)`, opacity: 1 },
        ],
        { duration: 750 + i * 60, easing: 'cubic-bezier(.5,0,.6,1)' },
      ).onfinish = () => {
        c.remove()
        sfx('coin', { vol: 0.18 })
      }
    }
  }
  store.on((e) => {
    if (e.type === 'coins') {
      if (e.delta > 0) {
        flyCoins(e.from, e.delta)
        setTimeout(() => countTo(store.coins), 700)
      } else countTo(store.coins)
    }
    if (e.type === 'broke') {
      sfx('error')
      toast(`Not enough coins! You need ${e.need}. Launch to new planets and claim gifts to earn more.`)
      coins.classList.remove('shake')
      void coins.offsetWidth
      coins.classList.add('shake')
    }
    refreshRoles()
    refreshDaily()
    refreshSkips()
  })

  // --- Small helpers ---------------------------------------------------------------------------
  // dur: s on screen (longer for the captain's announcements)
  function toast(text, dur = 2.6) {
    const t = el('div', 'toast', text, toasts)
    setTimeout(() => t.classList.add('out'), dur * 1000)
    setTimeout(() => t.remove(), dur * 1000 + 500)
  }
  let bigTimer = 0
  function big(text, color = 'gold', dur = 1.4) {
    bigEl.textContent = text
    bigEl.className = `big show ${color}`
    clearTimeout(bigTimer)
    bigTimer = setTimeout(() => (bigEl.className = `big ${color}`), dur * 1000)
  }

  // --- Windows ------------------------------------------------------------------------------
  let win = null
  function openWin(titleText, cls, color) {
    closeWin()
    const back = el('div', 'win-back', '', root)
    const w = el('div', `win ${cls}`, '', back)
    const head = el('div', `win-head ${color}`, `<span>${titleText}</span>`, w)
    const x = el('button', 'win-x', ICON.close, head)
    tap(x, () => {
      sfx('click')
      closeWin()
    })
    tap(back, (e) => {
      if (e.target === back) closeWin()
    })
    const body = el('div', 'win-body', '', w)
    win = back
    root.classList.add('win-open')
    return body
  }
  function closeWin() {
    win?.remove()
    win = null
    root.classList.remove('win-open')
  }

  function confirmBuy(label, price, go, desc = '', check = null) {
    sfx('pop')
    if (check && check() === false) return
    if (price <= 0) return go()
    const body = openWin(label, 'w-confirm', 'blue')
    el('p', 'desc', desc || `Use it for ${price} coins?`, body)
    const row = el('div', 'row', '', body)
    const yes = el('button', 'btn green', `Buy ${coinTag(price)}`, row)
    const no = el('button', 'btn grey', 'Cancel', row)
    tap(yes, () => {
      closeWin()
      if (store.spend(price)) {
        sfx('coin')
        go()
      }
    })
    tap(no, () => closeWin())
  }

  // Be Security / Be Pilot are modes (jobs.js): every entry costs the price (free while a Daily
  // Reward shift runs) and the hat is on only while the mode runs.
  function refreshRoles() {
    for (const [b, key, price] of [[roleSec, 'security', PRICES.beSecurity], [rolePil, 'pilot', PRICES.bePilot]]) {
      const on = store.data.hat === key
      b.querySelector('.sub').innerHTML = on ? 'ON DUTY' : store.timeLeft(key) > 0 ? 'FREE SHIFT' : `${ICON.coin}${price}`
      b.classList.toggle('on', on)
    }
  }

  // Daily Rewards / Shop / Destinations (windows.js).
  const windows = createWindows({ openWin, closeWin, onAction, toast, big, sfx })
  const openRewards = () => windows.rewards()
  const openShop = (tab) => windows.shop(tab)
  const openDestinations = () => windows.destinations()
  function refreshDaily() {
    const n = windows.claimable()
    dot.style.display = n ? 'flex' : 'none'
    dot.textContent = n > 1 ? n : '!'
    giftDot.style.display = windows.giftsReady() ? 'flex' : 'none'
    awardDot.style.display = windows.awardsReady() ? 'flex' : 'none'
  }
  onNetChange(refreshDaily)
  setInterval(refreshDaily, 5_000)

  // Announce (paid power) or, for the pilot job, a free captain's announcement.
  function openAnnounce({ pilot = false } = {}) {
    const body = openWin(pilot ? "Captain's Announcement" : 'Announce', 'w-ann', pilot ? 'yellow' : 'blue')
    el('p', 'desc', pilot ? 'Speak to the whole spaceport (everyone in the server hears it). Free for the pilot!' : 'Say something over the spaceport speakers. Everyone in the server hears it!', body)
    const input = el('input', 'ann-input', '', body)
    input.maxLength = 60
    input.placeholder = pilot ? 'This is your captain speaking...' : 'Attention passengers...'
    const b = el('button', 'btn green', pilot ? 'Announce' : `Announce ${coinTag(PRICES.announce)}`, body)
    const send = () => {
      const text = input.value.trim()
      if (!text) return input.focus()
      closeWin()
      if (pilot) onAction('pilotAnnounce', text)
      else if (store.spend(PRICES.announce)) onAction('announce', text)
    }
    tap(b, send)
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') send()
      e.stopPropagation()
    })
    setTimeout(() => input.focus(), 50)
  }

  // The first six are free; the Emoji Pack pass unlocks the rest.
  const EMOJIS = ['😀', '😂', '😎', '😱', '👋', '❤️', '😭', '🥳', '😡', '✈️', '🧳', '🔥', '🤡', '💀', '🤑', '😴', '🤯', '👑']
  function openEmoji() {
    const body = openWin('Emoji', 'w-emoji', 'yellow')
    const pack = store.has('emojiPack')
    const grid = el('div', 'emojis', '', body)
    EMOJIS.forEach((e, i) => {
      const locked = i >= 6 && !pack
      const b = el('button', `emo ${locked ? 'locked' : ''}`, locked ? `${e}<i>🔒</i>` : e, grid)
      tap(b, () => {
        if (locked) {
          sfx('error')
          toast('Unlock every emoji with the Emoji Pack pass!')
          return openShop('passes')
        }
        closeWin()
        onAction('emoji', e)
      })
    })
    if (!pack) {
      const more = el('button', 'btn small blue', 'Get the Emoji Pack', body)
      more.style.marginTop = '0.8em'
      tap(more, () => openShop('passes'))
    }
  }

  // The rocket game has no entry pass: the card and its hotbar slot never show (callers stay as-is).
  function boardingPass() {
    clearTimeout(passTimer)
    pass.className = 'pass'
    passSlot.classList.remove('show')
  }

  function announce(text) {
    announceEl.innerHTML = `<span class="ico">${ICON.megaphone}</span><span>${text.replace(/</g, '&lt;')}</span>`
    announceEl.classList.remove('show')
    void announceEl.offsetWidth
    announceEl.classList.add('show')
  }

  refreshRoles()
  refreshDaily()
  refreshSkips()

  return {
    root,
    setCamera(c) {
      camera = c
    },
    setMode(m) {
      root.classList.toggle('mode-cutscene', m === 'cutscene')
      root.classList.toggle('mode-play', m === 'play')
      document.body.classList.toggle('cutscene', m === 'cutscene')
    },
    cine: {
      bars(on) {
        cine.classList.toggle('bars', on)
      },
      subtitle(text) {
        if (!text) {
          sub.classList.remove('show')
          return
        }
        sub.textContent = text
        sub.classList.remove('show')
        void sub.offsetWidth
        sub.classList.add('show')
      },
      title(on) {
        title.classList.toggle('show', on)
      },
      skip(on) {
        skip.classList.toggle('show', on)
      },
      onSkip(fn) {
        onSkip = fn
      },
      fade(a, ms = 400) {
        fade.style.transition = `opacity ${ms}ms ease`
        fade.style.opacity = a
      },
    },
    // n = your place (null hides the line row); text replaces "Position In Line: #n".
    setLine(n, text = null) {
      root.classList.toggle('in-line', n != null)
      if (n != null) pos.textContent = text ?? `Position In Line: #${n}`
    },
    big,
    toast,
    root,
    actSlot,
    openWin,
    // Close the open window only if it is of this kind (e.g. the menu when the flight lands).
    closeWinIf(cls) {
      if (win?.querySelector(`.win.${cls}`)) closeWin()
    },
    status(text) {
      statusEl.textContent = text ?? ''
      statusEl.classList.toggle('show', !!text)
    },
    prompt(text) {
      if (text) promptEl.textContent = text
      promptEl.classList.toggle('show', !!text)
    },
    boardingPass,
    announce,
    closeWin,
    openShop,
    openRewards,
    openDestinations,
    openAnnounce,
    refreshDaily,
    dialog,
    confirm: confirmBuy,
    // "PLANE ARRIVING IN" + a big countdown under Board The Plane (null hides it).
    planeTimer(time, label = 'PLANE ARRIVING IN') {
      planeTimer.classList.toggle('show', time != null)
      root.classList.toggle('has-timer', time != null)
      if (time == null) return
      planeTimer.firstChild.textContent = label
      planeTimer.lastChild.textContent = time
    },
    // The bottom action button: { label, text, color: 'blue' | 'green', price, onTap } or null.
    action(cfg) {
      root.classList.toggle('has-act', !!cfg)
      if (!cfg) return
      actL.textContent = cfg.label ?? ''
      actB.className = `act-b ${cfg.color ?? 'blue'}`
      actB.querySelector('.act-t').textContent = cfg.text
      actB.querySelector('.act-p').innerHTML = cfg.price ? coinTag(cfg.price) : ''
      actTap = cfg.onTap
    },
    actionLabel(text) {
      actL.textContent = text
    },
    showBoard(on) {
      board.style.display = on ? '' : 'none'
    },
    // The trip bar: k 0..1 along HOME -> dest (null hides it).
    tripBar(k, dest = '???') {
      trip.classList.toggle('show', k != null)
      if (k == null) return
      trip.style.setProperty('--k', Math.max(0, Math.min(1, k)))
      const to = trip.querySelector('.tb-to')
      if (to.textContent !== dest) to.textContent = dest
    },
    // Big phase headline: title + subline in a colour (gold | red | cyan | white | purple | orange | green).
    headline(t, s = '', color = 'gold', dur = 3) {
      clearTimeout(headTimer)
      if (!t) {
        head.classList.remove('show')
        return
      }
      head.querySelector('.hl-t').textContent = t
      head.querySelector('.hl-s').textContent = s
      head.className = `headline ${color}`
      void head.offsetWidth
      head.classList.add('show')
      if (dur > 0) headTimer = setTimeout(() => head.classList.remove('show'), dur * 1000)
    },
    // "YOU LANDED ON ..." card (null hides it).
    landCard(d) {
      if (!d) {
        landCard.classList.remove('show')
        return
      }
      landCard.innerHTML = `<small>YOU LANDED ON</small><b>${d.name.toUpperCase()}</b><span class="lc-r" style="color:${d.rarityColor}">${d.rarity}</span><p>${d.desc}</p><em>+${d.coins} Coins</em>`
      landCard.classList.remove('show')
      void landCard.offsetWidth
      landCard.classList.add('show')
    },
    // A big outlined line low in the middle ("Rocket Home 2:59", "Until Liftoff 2:19"); null hides it.
    bigTimer(text) {
      bigTimerEl.classList.toggle('show', !!text)
      if (text && bigTimerEl.textContent !== text) bigTimerEl.textContent = text
    },
    // The "1 Rocket Entry Pass" hotbar slot.
    entryPass() {
      passSlot.classList.remove('show')
    },
    refreshSkips,
    windows: () => windows,
    nowBoarding(on, text = 'now boarding') {
      nb.querySelector('.nb-t').textContent = text
      nb.classList.toggle('show', on)
    },
    // Dark pill under Board The Plane, e.g. "Walk to the line to join it!".
    hint(text) {
      if (text) hintEl.textContent = text
      hintEl.classList.toggle('show', !!text)
    },
  }
}
