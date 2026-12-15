// The conversation at the check-in desk with Captain Cosmo (an astronaut), once it's your turn:
//   welcome (the planet is a surprise: the rocket's scanner picks it on the way) -> quick questions (funny answers; some are remembered and turn up at the
//   alien scan) -> launch seat. (No entry pass.)
// Everything priced is paid in coins. Resolves to { tags, cls, classId, seat, dest }.
import { CHECKIN, FLIGHT, QUESTIONS } from './config.js'
import { sfx } from './audio.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const shuffle = (a) => {
  const b = a.slice()
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

export async function runCheckin(c) {
  const { dialog: D, agent, store, fx, player } = c
  const tags = new Set()

  // (No speech bubble: like the reference, his line is the big outlined text on screen.)
  async function say(text, mood = 'happy', hold) {
    agent.mode = 'wave'
    setTimeout(() => (agent.mode = 'type'), 900)
    await D.say(text, mood, hold)
  }

  D.open('Captain Cosmo', 'CC', '#ff6a2a', { style: 'cosmo' })

  // --- Welcome: the destination is a surprise --------------------------------------------------
  const dest = c.destIndex
  await say('Welcome to the Next Planet Express! I am Captain Cosmo.', 'happy', 0.35)
  await say('Where you land is a SURPRISE: the rocket scans for a planet on the way!', 'wow', 0.35)

  // --- Questions --------------------------------------------------------------------------------
  const n = CHECKIN.questions
  const asked = shuffle(QUESTIONS).slice(0, n)
  let skipped = false
  const foot = (i) =>
    D.foot({
      count: `Question ${Math.min(i + 1, n)} of ${n}`,
      label: 'Skip Questions',
      price: CHECKIN.skipQuestions,
      style: 'teal',
      onClick() {
        if (skipped) return
        if (store.spend(CHECKIN.skipQuestions)) {
          skipped = true
          sfx('coin')
          D.cancel()
        }
      },
    })
  for (let i = 0; i < n && !skipped; i++) {
    D.dots(i, n)
    foot(i)
    const [, text, answers] = asked[i]
    const pick = await D.ask(text, answers.map(([label]) => ({ label })), { time: CHECKIN.answerTime })
    if (pick < 0) break
    const [, reply, mood, tag] = answers[pick]
    if (tag) tags.add(tag)
    D.dots(i + 1, n)
    if (mood === 'happy') fx.sparkle(player.x, player.y + 2.2, player.z, { count: 8, color: '#ffd84a', speed: 1.5, up: 2, size: 0.25 })
    await say(reply, mood, 0.7)
  }
  D.foot(null)
  if (skipped) {
    // Fill the dots up quickly for the feel of it.
    for (let i = 0; i <= n; i++) {
      D.dots(i, n)
      await wait(25)
    }
    await say('Skipping ahead! You seem trustworthy.', 'wow', 0.6)
  }
  D.dots(null)

  // --- Launch seat (one of the ten around the rocket's passenger deck) ------------------------------
  const cls = 'ROCKET'
  const classId = 'economy'
  const seatNo = 1 + Math.floor(Math.random() * 10)
  const seat = `#${seatNo}`
  await say(`You're in launch seat ${seatNo}. Buckle up tight!`, 'wow')
  sfx('fanfare')
  fx.confetti(player.x, player.y + 2, player.z, 24)

  await say("Don't miss your rocket!", 'happy', 0.5)
  D.close()
  return { tags, cls, classId, seat, dest }
}

// A class's part of the cabin (FLIGHT.classes): its row numbers, seat blocks and every seat id.
export function classSection(id) {
  const k = Math.max(0, FLIGHT.classes.findIndex((c) => c.id === id))
  const c = FLIGHT.classes[k]
  const first = FLIGHT.classes.slice(0, k).reduce((n, q) => n + q.rows, 1)
  const rows = Array.from({ length: c.rows }, (_, i) => first + i)
  const letters = c.seats.replace(/\|/g, '')
  return { index: k, id: c.id, name: c.name, color: c.color, blocks: c.seats.split('|'), rows, all: rows.flatMap((r) => [...letters].map((L) => `${r}${L}`)) }
}
