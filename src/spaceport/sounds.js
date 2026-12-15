// Rocket-game sounds, all synthesised: one-shots registered with audio.js (sfx(name)), a rocket
// engine roar loop, and the background music (a small step sequencer with four moods: lobby,
// launch, space, planet). Music runs on the AudioContext clock with a short look-ahead.
import { audioParts, registerSfx } from '../audio.js'

// --- One-shots -----------------------------------------------------------------------------------
registerSfx('countBeep', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.3)
  const f = o.high ? 1320 : 880
  tone(d, t, 0.18, { type: 'square', f, peak: 0.12, a: 0.004, curve: 'hold' })
  tone(d, t, 0.25, { type: 'sine', f: f * 2, peak: 0.08 })
})
registerSfx('ignition', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.5)
  noise('white', d, t, 0.5, { f: 2400, q: 0.8, peak: 0.6, a: 0.005 })
  noise('brown', d, t, 2.6, { type: 'lowpass', f: 300, peak: 1, a: 0.05 })
  tone(d, t, 2.2, { type: 'sawtooth', f: 45, f2: 70, peak: 0.25, a: 0.2, curve: 'hold' })
})
registerSfx('steam', ({ now, out, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.18, o.pan)
  noise('white', d, t, 1.4, { type: 'highpass', f: 3000, peak: 0.5, a: 0.04 })
  noise('pink', d, t, 1.2, { f: 1200, q: 0.7, peak: 0.25, a: 0.08 })
})
registerSfx('elevator', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.25)
  tone(d, t, 2.4, { type: 'sawtooth', f: 70, f2: 95, peak: 0.08, a: 0.3, curve: 'hold' })
  noise('brown', d, t, 2.4, { type: 'lowpass', f: 260, peak: 0.5, a: 0.3 })
  tone(d, t + 2.3, 0.5, { f: 1568, peak: 0.25 })
  tone(d, t + 2.45, 0.7, { f: 2093, peak: 0.2 })
})
registerSfx('hatch', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.3)
  noise('white', d, t, 0.6, { f: 1800, q: 1.2, peak: 0.4, a: 0.01 })
  tone(d, t + 0.05, 0.4, { type: 'square', f: 180, f2: 90, peak: 0.08 })
  tone(d, t + 0.5, 0.15, { type: 'sine', f: 520, peak: 0.2 })
})
registerSfx('warp', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.45)
  tone(d, t, 1.6, { type: 'sawtooth', f: 80, f2: 1800, peak: 0.12, a: 0.2, curve: 'hold' })
  tone(d, t, 1.6, { type: 'sine', f: 160, f2: 3600, peak: 0.1, a: 0.2, curve: 'hold' })
  noise('pink', d, t + 1.2, 1.4, { f: 900, q: 0.5, peak: 0.6, a: 0.02 })
  tone(d, t + 1.3, 1.2, { type: 'sine', f: 55, f2: 30, peak: 0.6, a: 0.01 })
})
registerSfx('whooshBig', ({ now, out, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.3, o.pan)
  noise('pink', d, t, 1.4, { f: 600, q: 0.8, peak: 0.6, a: 0.5 })
})
registerSfx('sparkleUp', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.22)
  ;[1047, 1319, 1568, 2093, 2637].forEach((f, i) => tone(d, t + i * 0.07, 0.35, { type: 'triangle', f, peak: 0.22 }))
})
registerSfx('roulette', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.18)
  tone(d, t, 0.06, { type: 'square', f: o.f ?? 1200, peak: 0.1, a: 0.002 })
})
// Rarity reveal: grander for the rarer tiers (o.tier 0..5).
registerSfx('reveal', ({ now, out, tone, noise }, o) => {
  const t = now()
  const tier = o.tier ?? 0
  const d = out(o.vol ?? 0.4)
  const base = [523, 587, 659, 698, 784, 880][tier]
  const steps = [0, 4, 7, 12, 16, 19].slice(0, 3 + Math.min(3, tier))
  steps.forEach((s, i) => tone(d, t + i * 0.09, 0.9, { type: 'triangle', f: base * 2 ** (s / 12), peak: 0.25 }))
  tone(d, t + steps.length * 0.09, 1.6, { type: 'sawtooth', f: base * 2, peak: 0.08, a: 0.05, vib: 6, vibRate: 5 })
  if (tier >= 3) noise('white', d, t, 1.4, { type: 'highpass', f: 6000, peak: 0.25, a: 0.3 })
})
registerSfx('rumble', ({ now, out, noise, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.4)
  noise('brown', d, t, o.dur ?? 1.5, { type: 'lowpass', f: 140, peak: 1, a: 0.1 })
  tone(d, t, o.dur ?? 1.5, { type: 'sine', f: 38, peak: 0.4, a: 0.1, curve: 'hold' })
})
registerSfx('zap', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.35, o.pan)
  noise('white', d, t, 0.35, { f: 4200, q: 0.6, peak: 0.7, a: 0.002 })
  tone(d, t, 0.3, { type: 'sawtooth', f: 1400, f2: 120, peak: 0.15 })
})
registerSfx('thunder', ({ now, out, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.45)
  noise('white', d, t, 0.25, { f: 3000, q: 0.5, peak: 0.6, a: 0.002 })
  noise('brown', d, t + 0.05, 2.6, { type: 'lowpass', f: 180, peak: 1, a: 0.02 })
})
registerSfx('boing', ({ now, out, tone }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.3)
  tone(d, t, 0.45, { type: 'sine', f: 180, f2: 620, peak: 0.4, vib: 30, vibRate: 18 })
})
registerSfx('slip', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.35)
  tone(d, t, 0.5, { type: 'sine', f: 900, f2: 200, peak: 0.3 })
  noise('pink', d, t + 0.4, 0.25, { type: 'lowpass', f: 400, peak: 0.6 })
})
registerSfx('landThud', ({ now, out, tone, noise }, o) => {
  const t = now()
  const d = out(o.vol ?? 0.55)
  tone(d, t, 1.2, { type: 'sine', f: 60, f2: 28, peak: 0.9, a: 0.005 })
  noise('brown', d, t, 1.6, { type: 'lowpass', f: 220, peak: 1, a: 0.01 })
})

// --- Rocket roar loop: brown-noise rumble + crackle + sub, `power` 0..1, `muffle` 0..1 (inside) ----
export function rocketRoar() {
  const P = audioParts()
  if (!P) return { set() {}, stop() {} }
  const { ctx, loops, noise } = P
  const src = (buf) => {
    const s = ctx.createBufferSource()
    s.buffer = buf
    s.loop = true
    s.start(0, Math.random() * 2)
    return s
  }
  const g = ctx.createGain()
  g.gain.value = 0
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 200
  src(noise.brown).connect(lp).connect(g)
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.value = 900
  bp.Q.value = 0.6
  const cg = ctx.createGain()
  cg.gain.value = 0.2
  src(noise.pink).connect(bp).connect(cg).connect(g)
  const sub = ctx.createOscillator()
  sub.type = 'sine'
  sub.frequency.value = 34
  const sg = ctx.createGain()
  sg.gain.value = 0.4
  sub.connect(sg).connect(g)
  sub.start()
  g.connect(loops)
  return {
    set(power, muffle = 0) {
      const t = ctx.currentTime
      g.gain.setTargetAtTime(power * 0.9, t, 0.3)
      lp.frequency.setTargetAtTime((140 + power * 600) * (1 - muffle * 0.5), t, 0.3)
      cg.gain.setTargetAtTime(power * 0.35 * (1 - muffle * 0.7), t, 0.3)
      sub.frequency.setTargetAtTime(30 + power * 18, t, 0.5)
    },
    stop() {
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.6)
    },
  }
}

// --- Music -----------------------------------------------------------------------------------------
// Each mood: bpm, chord roots (semitones from A2) + chord type, which voices play.
const MOODS = {
  lobby: { bpm: 104, prog: [[0, 'maj7'], [5, 'maj7'], [7, 'dom'], [3, 'min7']], key: 3, pad: 0.05, arp: 0.045, bass: 0.09, kick: 0.07, hat: 0.02, bell: 0.03 },
  launch: { bpm: 128, prog: [[0, 'min'], [0, 'min'], [8, 'maj'], [10, 'maj']], key: 0, pad: 0.05, arp: 0.05, bass: 0.12, kick: 0.12, hat: 0.035, bell: 0 },
  space: { bpm: 76, prog: [[0, 'maj7'], [9, 'min7'], [5, 'maj7'], [7, 'sus']], key: 5, pad: 0.07, arp: 0.03, bass: 0.05, kick: 0, hat: 0, bell: 0.04 },
  planet: { bpm: 112, prog: [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']], key: 7, pad: 0.045, arp: 0.05, bass: 0.09, kick: 0.08, hat: 0.025, bell: 0.035 },
}
const CHORD = { maj: [0, 4, 7], min: [0, 3, 7], maj7: [0, 4, 7, 11], min7: [0, 3, 7, 10], dom: [0, 4, 7, 10], sus: [0, 5, 7, 10] }
const hz = (semi) => 110 * 2 ** (semi / 12)

export function createMusic() {
  let mood = null
  let target = null
  let bus = null
  let step = 0
  let nextAt = 0
  let timer = 0
  let vol = 0.85
  function ensure() {
    const P = audioParts()
    if (!P) return null
    if (!bus) {
      bus = P.ctx.createGain()
      bus.gain.value = 0
      const lp = P.ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 5200
      bus.connect(lp).connect(P.loops)
      bus.lp = lp
    }
    return P
  }
  function note(P, t, f, dur, type, peak, a = 0.01) {
    const o = P.ctx.createOscillator()
    o.type = type
    o.frequency.value = f
    const g = P.ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(peak, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(bus)
    o.start(t)
    o.stop(t + dur + 0.05)
  }
  function drum(P, t, kind, peak) {
    if (kind === 'kick') {
      const o = P.ctx.createOscillator()
      o.frequency.setValueAtTime(140, t)
      o.frequency.exponentialRampToValueAtTime(42, t + 0.18)
      const g = P.ctx.createGain()
      g.gain.setValueAtTime(peak, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
      o.connect(g).connect(bus)
      o.start(t)
      o.stop(t + 0.32)
    } else {
      const s = P.ctx.createBufferSource()
      s.buffer = P.noise.white
      const f = P.ctx.createBiquadFilter()
      f.type = 'highpass'
      f.frequency.value = 7000
      const g = P.ctx.createGain()
      g.gain.setValueAtTime(peak, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
      s.connect(f).connect(g).connect(bus)
      s.start(t, Math.random())
      s.stop(t + 0.08)
    }
  }
  function schedule() {
    const P = ensure()
    if (!P || !P.live || !mood) return
    const M = MOODS[mood]
    const s16 = 60 / M.bpm / 4
    if (nextAt < P.ctx.currentTime) nextAt = P.ctx.currentTime + 0.05
    while (nextAt < P.ctx.currentTime + 0.35) {
      const t = nextAt
      const bar = Math.floor(step / 16) % M.prog.length
      const [root, type] = M.prog[bar]
      const ch = CHORD[type]
      const s = step % 16
      const r = M.key + root
      if (s === 0 && M.pad) for (const n of ch) note(P, t, hz(r + n + 12), s16 * 16, 'triangle', M.pad / ch.length * 2, 0.4)
      if (M.bass && (s === 0 || s === 6 || s === 10)) note(P, t, hz(r - 12), s16 * 3, 'sawtooth', M.bass * 0.6, 0.01)
      if (M.arp && s % 2 === 0) note(P, t, hz(r + ch[(s / 2) % ch.length] + 24), s16 * 1.8, 'square', M.arp * 0.5, 0.005)
      if (M.bell && (s === 3 || s === 11) && Math.random() < 0.7) note(P, t, hz(r + ch[Math.floor(Math.random() * ch.length)] + 36), s16 * 6, 'sine', M.bell, 0.003)
      if (M.kick && s % 4 === 0) drum(P, t, 'kick', M.kick)
      if (M.hat && s % 2 === 1) drum(P, t, 'hat', M.hat)
      step++
      nextAt += s16
    }
  }
  return {
    // mood: 'lobby' | 'launch' | 'space' | 'planet' | null (silence)
    play(next) {
      if (next === target) return
      target = next
      const P = ensure()
      if (!P) {
        mood = next
        return
      }
      bus.gain.setTargetAtTime(0, P.ctx.currentTime, 0.4)
      clearTimeout(timer)
      timer = setTimeout(() => {
        mood = target
        step = 0
        if (mood) bus.gain.setTargetAtTime(vol * 0.5, P.ctx.currentTime, 0.8)
      }, 900)
    },
    // Duck under big moments (0..1).
    duck(k) {
      if (bus) bus.gain.setTargetAtTime((mood ? vol * 0.5 : 0) * (1 - k), bus.context.currentTime, 0.3)
    },
    update() {
      schedule()
    },
  }
}
