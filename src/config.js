// Every tunable constant lives here; the rest of src/ holds no theme values.

// --- Identity -------------------------------------------------------------
export const GAME_SLUG = 'dont-miss-your-rocket' // slug registered on bloxity.io
export const GAME_TITLE = "Don't Miss Your Rocket"

// Forces the Bloxity SDK and avatar CDN to be treated as unavailable (see .env.example).
export const DEV_MODE = import.meta.env.VITE_DEV_MODE === 'true'

// --- World (metres: +X east, +Z south, +Y up) -------------------------------
export const GROUND_Y = 0
// The ground (world.js): one convex slab of land in a sea. The shoreline sweeps from
// the front edge (-Z) back toward +Z on both wings.
export const BEACH = {
  front: -46, // z of the shoreline at the front edge
  back: 90, // z of the back edge
  halfWidth: 75, // x extent of the wings
  wingZ: 24, // z of the shoreline at the far left/right ends
  gateEdge: 21.5, // half-width of the straight shoreline at the front edge
  depth: 4, // slab thickness above the sea floor
  tile: 18, // m per sand texture tile
  fenceHeight: 3, // invisible wall around the sand so nobody walks into the sea
}
export const WATER = { level: -0.6, size: 1400, color: '#12a9e6', shallow: '#7ff0ff' }
// Gameplay starts inside the spaceport lobby, facing the LINE UP HERE sign (-Z). There is no airport
// curb / taxi start any more: the game opens in the lobby's waiting room, doors into the line hall.
export const SPAWN = { x: 0, y: 0.2, z: 4.5 } // the lobby's waiting room (spaceport/lobby.js LOBBY.room), facing the doors
export const SPAWN_FACING = Math.PI // yaw the character faces on spawn (PI = toward -Z)

// --- Airport layout (airport/*.js). Road runs along X; the terminal is to the north (-Z). ---
export const AIRPORT = {
  walkY: 0.2, // sidewalk / median / hall floor height (roads are at 0)
  facadeZ: -12, // terminal front wall
  curbZ: 0, // sidewalk edge
  roadA: [0, 12], // drop-off road (3 lanes, centres 2 / 6 / 10)
  median: [12, 16],
  roadB: [16, 26], // through road
  farWalk: [26, 29],
  garage: { z0: 40, z1: 64, x: 70, height: 17 },
  halfLength: 96, // x extent of sidewalk + canopy
  canopyY: 12.6,
  doorHalf: 2.4, // half width of the entrance opening
  doorHeight: 4.4,
  hall: { x0: -30, x1: 30, z0: -12, z1: -46, height: 13 },
  taxiStop: { x: 5.2, z: 2 }, // where the cutscene taxi stops (car centre)
}

// --- Check-in queue (queue.js) ---------------------------------------------------
export const QUEUE = {
  // Path the line follows, front last: outside the doors -> serpentine lanes -> head of the line.
  // (Like the reference: one long straight lane between red ropes, from just inside the waiting room's
  // doors to Captain Cosmo at the back of the hall.)
  path: [[0, -6], [0, -13.2], [0, -31.6]],
  laneHalf: 1.25, // m from the lane's middle to each rope
  laneZ: [-15.4, -31.4], // where the ropes start (clear of the swinging doors) and end (Cosmo's pad)
  spacing: 1.35, // m between people in line
  joinZone: { x0: -1.25, x1: 1.25, z0: -17.6, z1: -14.4 }, // walk in here to join (the lane's mouth)
  counters: [0], // x of each check-in spot (one: Captain Cosmo at the head of the line)
  deskZ: -33.2, // z where the passenger stands (the yellow pad)
  hostGap: 2.2, // m from the pad to Captain Cosmo (behind it, facing the line)
  startInLine: 24, // NPCs already queueing when the game starts
  maxInLine: 30,
  arriveEvery: [2.2, 3.6], // s between new passengers joining the back
  serveTime: [5.5, 8.5], // s an NPC spends at a desk
  lineSpeed: 2.4, // m/s people shuffle forward
  block: { radius: 0.38, height: 1.7 }, // solid capsule around every NPC in a line, so the player can't cut through it
  // A real passenger in a line who stopped moving with free room ahead of them (`room` m past the spot
  // they could step up to) for `after` s is stalled: this client drops them from its copy of the line
  // (they stop counting and stop being solid) until they move `moved` m. Away passengers (tab hidden,
  // game stopped, dropped connection: the server's `away` flag) are dropped at once. The line's guard
  // walks over so everyone sees security keep the line clear.
  stall: { after: 6, moved: 0.3, room: 1.2 },
  autoSpeed: 5.5, // m/s the player is walked to their spot
  // Online the server keeps every line's order (join tickets, backend lines.ts) and calls passengers
  // to the desks / lanes / scanner: the first `callDepth` in a line may be called at once (one per free
  // spot), asked at most every `callEvery` s. (Away / idle real passengers are passed over.)
  callDepth: 3,
  callEvery: 0.4,
  leaveHold: 1.0, // s of pushing the stick to step out of a line (short nudges keep your place)
  securityDoor: { x: 29.2, z: -33 },
  reward: 30, // coins for checking in
}

// --- Economy: coins only (never premium currency) ------------------------------
export const START_COINS = 0
export const PRICES = {
  skipLine: 1200,
  boardPlane: 3000, // fast-track: skip the line and the desk
  skipToEnd: 4500, // Reset Avatar's neighbour: straight to your planet (every line + the trip skipped)
  sabotage: 180, // banana peels down the line: the ones ahead slip, you sneak up 3 places
  skipWait: 900, // "Until Boarding" / "Until Liftoff" Skip
  beSecurity: 250,
  bePilot: 500,
  luggageRain: 60,
  killAll: 900,
  paperPlanes: 40,
  scareAll: 500,
  announce: 30,
  emoji: 0,
  skipQuestions: 600,
  pickSeat: 40,
  skipSearch: 800,
  skipTime: 1500, // skip the wait for your plane, or the rest of the flight
  loungePass: 350,
}
export const SUITCASES = [
  { id: 'purple', name: 'Lavender', color: '#a98ae6', price: 0 },
  { id: 'red', name: 'Cherry', color: '#e8434f', price: 80 },
  { id: 'sky', name: 'Sky', color: '#5cc4ff', price: 80 },
  { id: 'mint', name: 'Mint', color: '#5fe0a8', price: 100 },
  { id: 'black', name: 'Midnight', color: '#2b2f3a', price: 120 },
  { id: 'gold', name: 'Gold', color: '#ffc531', price: 400 },
]
export const DAILY_REWARDS = [50, 75, 100, 150, 200, 250, 400]
export const DESTINATIONS = [
  { city: 'london', name: 'London', country: 'UK', code: 'LHR', flight: 'SH 128', gate: 12, time: '10:05', color: '#d6232e' },
  { city: 'tokyo', name: 'Tokyo', country: 'Japan', code: 'HND', flight: 'SH 402', gate: 7, time: '10:20', color: '#e03a5a' },
  { city: 'dubai', name: 'Dubai', country: 'UAE', code: 'DXB', flight: 'SH 77', gate: 15, time: '10:35', color: '#d99a2b' },
  { city: 'new york', name: 'New York', country: 'USA', code: 'JFK', flight: 'SH 311', gate: 3, time: '10:50', color: '#2e8b4e' },
  { city: 'paris', name: 'Paris', country: 'France', code: 'CDG', flight: 'SH 219', gate: 9, time: '11:05', color: '#2a5fd6' },
  { city: 'sydney', name: 'Sydney', country: 'Australia', code: 'SYD', flight: 'SH 6', gate: 21, time: '11:20', color: '#14a3b8' },
  { city: 'cairo', name: 'Cairo', country: 'Egypt', code: 'CAI', flight: 'SH 140', gate: 4, time: '11:40', color: '#b8892a' },
  { city: 'rome', name: 'Rome', country: 'Italy', code: 'FCO', flight: 'SH 55', gate: 18, time: '12:10', color: '#c8542c' },
  { city: 'rio', name: 'Rio', country: 'Brazil', code: 'GIG', flight: 'SH 360', gate: 2, time: '12:25', color: '#1fae5a' },
  { city: 'amsterdam', name: 'Amsterdam', country: 'Netherlands', code: 'AMS', flight: 'SH 92', gate: 5, time: '12:40', color: '#ff7a1a' },
  { city: 'bangkok', name: 'Bangkok', country: 'Thailand', code: 'BKK', flight: 'SH 488', gate: 6, time: '12:55', color: '#e0457b' },
  { city: 'reykjavik', name: 'Reykjavik', country: 'Iceland', code: 'KEF', flight: 'SH 24', gate: 8, time: '13:10', color: '#3a8fd6' },
  { city: 'san francisco', name: 'San Francisco', country: 'USA', code: 'SFO', flight: 'SH 501', gate: 10, time: '13:25', color: '#c8402a' },
  { city: 'marrakech', name: 'Marrakech', country: 'Morocco', code: 'RAK', flight: 'SH 163', gate: 11, time: '13:40', color: '#c0602a' },
  { city: 'seoul', name: 'Seoul', country: 'South Korea', code: 'ICN', flight: 'SH 279', gate: 13, time: '13:55', color: '#3657c9' },
  { city: 'mexico city', name: 'Mexico City', country: 'Mexico', code: 'MEX', flight: 'SH 344', gate: 14, time: '14:10', color: '#2a9a6a' },
  { city: 'cape town', name: 'Cape Town', country: 'South Africa', code: 'CPT', flight: 'SH 417', gate: 16, time: '14:25', color: '#6a8a3a' },
  { city: 'istanbul', name: 'Istanbul', country: 'Turkey', code: 'IST', flight: 'SH 233', gate: 17, time: '14:40', color: '#c22a3a' },
  { city: 'athens', name: 'Athens', country: 'Greece', code: 'ATH', flight: 'SH 186', gate: 19, time: '14:55', color: '#2a6ad6' },
  { city: 'singapore', name: 'Singapore', country: 'Singapore', code: 'SIN', flight: 'SH 58', gate: 20, time: '15:10', color: '#d63a4a' },
  { city: 'agra', name: 'Agra', country: 'India', code: 'AGR', flight: 'SH 615', gate: 22, time: '15:25', color: '#8a5ad6' },
]
// The postcards the desk agent offers ("Where to?"), in order, as DESTINATIONS indices: every city.
// Each one can be visited and counts toward the Destinations window / Places Visited board.
export const FEATURED_DESTINATIONS = [4, 0, 3, 1, 6, 7, 5, 2, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]
export const HOME_AIRPORT = { code: 'SKY', name: 'Skyport Spaceport' }

// --- Check-in desk conversation (checkin.js) ------------------------------------------
export const CHECKIN = {
  questions: 8, // asked per check-in (drawn from QUESTIONS)
  answerTime: 5, // s to answer each one ("(4.9s)"); a random answer when it runs out
  typeSpeed: 40, // characters per second of the agent's typewriter
  hold: 0.9, // s a reply stays before the next line
  skipQuestions: PRICES.skipQuestions, // coins
  pickSeat: 40, // coins
  upgrades: [
    { id: 'first', name: 'First Class', price: 290, style: 'purple' },
    { id: 'business', name: 'Business', price: 190, style: 'blue' },
    { id: 'premium', name: 'Premium Economy', price: 90, style: 'teal' },
  ],
}
// Each question: [id, text, answers]; each answer: [text, agent reply, mood (happy | sus | wow), tag?].
// Tags are remembered and can turn up later at the security search (SECURITY.items).
export const QUESTIONS = [
  ['planet', 'What will you do on the new planet?', [['Plant a flag', 'A true explorer!', 'wow'], ['Make friends', 'Aliens love a friendly face.', 'happy'], ['Cause chaos', '...Flagging that.', 'sus', 'spoon'], ['Take a nap', 'Space naps are the best naps.', 'happy']]],
  ['danger', 'Are you carrying anything dangerous?', [['No', "Great, that's the right answer.", 'happy'], ['Just my dance moves', 'Hmm. Flagging that.', 'sus'], ['Define "dangerous"', "...I'm writing that down.", 'sus', 'spoon'], ['A laser pointer', 'Do NOT point it at the pilot.', 'sus']]],
  ['packed', 'Did you pack your space bag yourself?', [['Yes', 'Perfect. Very responsible!', 'happy'], ['My grandma did', 'Tell her she did a great job.', 'happy', 'cookies'], ['A robot did', 'Beep boop. Approved.', 'wow'], ['The bag packed itself', '...Sure it did.', 'sus']]],
  ['seat', 'Window seat or next to the engines?', [['Window', 'Stars for days!', 'happy'], ['Engines', 'Bring earplugs.', 'wow', 'engine'], ['On the roof', 'Absolutely not.', 'sus'], ['Surprise me', 'I like your style.', 'happy']]],
  ['meal', 'Space food: tube pizza or freeze-dried ice cream?', [['Tube pizza', 'Squeeze responsibly!', 'happy', 'chicken'], ['Ice cream', 'Crunchy and cold!', 'happy'], ['Both, please', 'Ambitious. I respect it.', 'wow', 'snacks'], ['I brought snacks', 'Share them with the crew!', 'happy', 'snacks']]],
  ['gforce', 'Can you handle 3 G of liftoff?', [['Easy!', 'Love the confidence.', 'happy'], ['Probably not', 'Honest. I like that.', 'happy'], ['What is a G?', 'You will find out soon...', 'wow'], ['I AM the G-force', 'Hmm. Flagging that.', 'sus']]],
  ['pockets', "What's in your space suit pockets?", [['Nothing', 'Clean pockets, clean conscience.', 'happy'], ['Snacks', 'Crumbs float in zero-G, careful!', 'happy', 'snacks'], ['Smaller pockets', 'Pockets inside pockets...?', 'sus', 'pockets'], ['Moon rocks', 'Bringing them BACK? Sweet.', 'wow']]],
  ['before', 'Have you been to space before?', [['Yes!', 'Welcome back, astronaut!', 'happy'], ['First time!', 'Exciting! Look out the windows!', 'happy'], ['I was born there', '...That explains the antennae.', 'sus'], ['I usually take a cannon', 'Please... do not.', 'sus']]],
  ['pet', 'Are you bringing a pet to space?', [['No', 'Noted!', 'happy'], ['A goldfish', 'Tiny space helmet coming right up.', 'wow', 'goldfish'], ['A space duck', 'Quack in zero-G. Love it.', 'wow', 'duck'], ['My little brother', '...no. He needs his own ticket.', 'sus']]],
  ['aliens', 'What do you say if you meet an alien?', [['Hello!', 'Polite. The galaxy thanks you.', 'happy'], ['Take me to your leader', 'Classic.', 'wow'], ['Run away', 'Fair, honestly.', 'happy'], ['I AM the alien', '...Scanning for aliens...', 'sus', 'duck']]],
  ['liquids', 'Any liquids over 100 ml?', [['Nope', 'Perfect!', 'happy'], ['Just a smoothie', 'It WILL float away.', 'sus', 'smoothie'], ['A whole ocean', '...how did that even fit?', 'sus', 'smoothie'], ['Space juice', 'Is that... glowing?', 'sus', 'smoothie']]],
  ['stars', "What's your favourite planet?", [['Earth', 'A classic. Good choice.', 'happy'], ['Saturn', 'Those rings! Gorgeous.', 'wow'], ['Pluto', 'Still a planet in our hearts.', 'happy'], ['The one we land on', 'The rocket decides... wait and see!', 'wow']]],
  ['snore', 'Do you snore?', [['Never', 'Your seat neighbours thank you.', 'happy'], ['Like a rocket engine', "I'll seat you near the engines.", 'sus', 'engine'], ['Only in zero-G', 'Floating snores. Spooky.', 'wow'], ['Only on Tuesdays', "Good thing it's not Tuesday.", 'wow']]],
  ['toast', 'What will you do on the rocket?', [['Look out the window', 'The view is out of this world.', 'happy'], ['Sleep', 'Sweet dreams up there.', 'happy'], ['Make toast', 'There are no toasters in space.', 'sus', 'toaster'], ['Push all the buttons', 'Do NOT push the buttons.', 'sus']]],
  ['suit', 'Is this your space suit?', [['Yes', 'Lovely colour!', 'happy'], ['It follows me everywhere', 'Loyal luggage. Rare.', 'wow'], ['I borrowed it', 'Return it with no moon dust.', 'happy'], ['Never seen it before', '...Flagging that.', 'sus', 'duck']]],
  ['excited', 'Are you excited for your trip?', [['SO excited!', 'Me too, and I am not even going!', 'happy'], ['A little nervous', 'You will do great.', 'happy'], ["I'm here for the snacks", 'A person of culture.', 'wow', 'snacks'], ['Is it too late to leave?', 'Yes. Yes it is.', 'wow']]],
  ['socks', 'How many space socks did you pack?', [['Seven pairs', 'Very organised!', 'happy'], ['One lucky sock', 'Just the one?', 'wow', 'socks'], ['Moon boots only', 'Bouncy and stylish.', 'happy'], ['Socks are optional', 'Hmm. Flagging that.', 'sus']]],
  ['hear', 'Can you hear me over the countdown?', [['Loud and clear', 'Great!', 'happy'], ['What?', 'CAN YOU HEAR ME OKAY?', 'wow'], ['10... 9... 8...', 'Not yet! Too early!', 'sus'], ['Only with my left ear', "I'll speak left-ish.", 'happy']]],
  ['pilot', 'Have you ever met an astronaut?', [['Yes!', 'They are pretty cool.', 'happy'], ['I AM an astronaut', 'Then why are you in this line?', 'sus'], ['You!', 'Aww. Captain Cosmo, at your service.', 'happy'], ['Is that a kind of bird?', '...sort of, yes.', 'wow', 'duck']]],
  ['passport', 'Did you bring your space helmet?', [['Right here!', 'Perfect, thank you!', 'happy'], ['Somewhere...', 'Check the other pocket.', 'sus', 'pockets'], ['My dog ate it', 'The dog is not flying either.', 'sus'], ['You are wearing it', 'Oh right. I am!', 'wow']]],
]

// --- Security checkpoint (security.js) ------------------------------------------------------
export const SECURITY = {
  hall: { x0: 30, x1: 92, z0: -12, z1: -46 },
  door: { x: 30, z: -33 }, // doorway from the check-in hall
  // Queue path, front last: in through the doorway, serpentine lanes, head of the line.
  path: [[27.5, -33], [32.5, -33], [36, -31.4], [36, -28.5], [55, -28.5], [55, -26], [36, -26], [36, -23.5], [55, -23.5], [55, -21], [36, -21], [36, -18.5], [57.6, -18.5]],
  lanes: { W: 36, E: 55, z: [-28.5, -26, -23.5, -21, -18.5] },
  joinZone: { x0: 31.5, x1: 37.5, z0: -34.5, z1: -30.2 },
  checkpoints: [
    { z: -17, open: false },
    { z: -24.5, open: true },
    { z: -32, open: true },
    { z: -39.5, open: false },
  ],
  trayX: 63, // where you put your things in a tray
  detectorX: 67.5, // walk-through metal detector
  laneEndX: 70.5, // lanes open into the search zone here
  trayEndX: 73.8, // trays stop at the end of the exit rollers
  corridorX: 75.0, // walkway between the exit rollers and the search mats
  // Body search area: mats (each with an officer and a table for your bag) in rows split by railings.
  mats: [[77.5, -18.5], [84.5, -18.5], [77.5, -26.5], [84.5, -26.5], [77.5, -34.5], [84.5, -34.5]],
  exitZ: -41.5, // walkway along the back of the search area to the gates
  gates: { x: 91.4, z: -28 }, // doors to the gates (next area)
  startInLine: 16,
  maxInLine: 24,
  arriveEvery: [3, 5],
  checkTime: [5, 8], // s an NPC spends being searched
  searchTime: 45, // s the player's search takes
  skipSearch: PRICES.skipSearch, // coins
  reward: 40, // coins for clearing security
  // Items the officer can "find". `tag` items appear when your check-in answers mention them.
  items: [
    { id: 'duck', tag: 'duck', icon: '🦆', name: "The stranger's duck", line: "It's staring at me. Why is it staring at me?" },
    { id: 'chicken', tag: 'chicken', icon: '🐔', name: 'A live chicken', line: 'You said CHICKEN for your meal. This is NOT what we meant.' },
    { id: 'spoon', tag: 'spoon', icon: '🥄', name: 'A spoon', line: 'THIS is your dangerous item? A SPOON?' },
    { id: 'toaster', tag: 'toaster', icon: '🍞', name: 'A toaster', line: "You can't make toast on a plane." },
    { id: 'smoothie', tag: 'smoothie', icon: '🥤', name: 'A huge smoothie', line: 'Liquids over 100 ml? Not today.' },
    { id: 'goldfish', tag: 'goldfish', icon: '🐠', name: 'A goldfish in a bag', line: 'He has his own passport. Somehow.' },
    { id: 'pockets', tag: 'pockets', icon: '👖', name: 'More pockets', line: 'It really is pockets all the way down.' },
    { id: 'engine', tag: 'engine', icon: '⚙️', name: 'A tiny jet engine', line: 'For the snoring? ...Fair.' },
    { id: 'cookies', tag: 'cookies', icon: '🍪', name: "Grandma's cookies", line: 'Confiscated. (I am eating one.)' },
    { id: 'snacks', tag: 'snacks', icon: '🍫', name: 'Forty snacks', line: 'That is not a snack. That is a supermarket.' },
    { id: 'socks', tag: 'socks', icon: '🧦', name: 'One lucky sock', line: 'Warm. Why is it warm?' },
    { id: 'cone', icon: '🚧', name: 'A traffic cone', line: 'Where did you even get this?' },
    { id: 'cactus', icon: '🌵', name: 'A very small cactus', line: 'Ouch. OUCH.' },
    { id: 'bowling', icon: '🎳', name: 'A bowling pin', line: 'Wrong game, friend.' },
    { id: 'banana', icon: '🍌', name: 'A banana', line: 'Looked like something else on the X-ray.' },
    { id: 'trumpet', icon: '🎺', name: 'A trumpet', line: "Please don't play it. Please." },
    { id: 'snowglobe', icon: '⛄', name: 'A snow globe', line: 'Over 100 ml. Sorry, little snowman.' },
    { id: 'bagsnacks', icon: '🍿', name: 'A bag of snacks', line: "That's not a carry-on, that's a snack attack." },
  ],
  officerLines: ['Step onto the mat. Arms out!', 'Arms out, please. Random check!', 'Beep beep. You know what that means.', 'Random checks happen to everyone.', 'Hold still...', 'Okay... one more. *pop*', 'Almost done...'],
  officerFinds: ['Ow! OW! Who packs a cactus?!', "He's dressed better than me.", 'Okay, one more. *pop*', 'No liquids over 100 ml, right?', 'Is this... glitter?', 'Okay... you\'re free to go.', 'All clear! Have a nice flight!'],
  passengerLines: ['who else is waiting', 'im so bored', 'i have nothing in my pockets i swear', 'do i have to take my shoes off?', 'they took my shampoo', 'is the beep about my belt?', 'my gate is closing!!', 'it tickles lol'],
}

// --- Checkpoint guards + barriers (guards.js): nobody skips a step ------------------------------------
// Each checkpoint closes the area behind it (`zone`) until you've done its step (`need`): `checked` =
// checked in at a desk, `screening` = called from the security line (or past it), `cleared` = through
// security. A laser gate / fence blocks the way (solid to you only while you're not allowed; passengers
// who are allowed walk straight through). The guard first instructs you (walk into `warn`), gives a last
// warning when you push the barrier again, then shoves you back. Anyone who still ends up inside a zone
// is caught (inside `chase`) or radioed in, and escorted out to `safe`. Zones / boxes: x0 < x1, z0 < z1.
export const GUARDS = {
  scale: 1.12, // guards are a bit bigger than passengers
  walkSpeed: 2.2,
  runSpeed: 6.8, // m/s when rushing the player
  contact: 1.1, // m from the barrier plane that counts as pushing it (player radius is 0.75)
  calmAfter: 14, // s away from a checkpoint before its guard forgets your strikes
  instructEvery: 9, // s between repeated instructions while you hang around
  shove: { speed: 10.5, up: 5, stun: 0.85 }, // knock-back given to the player
  checkpoints: [
    // (The 'entry' checkpoint at the old security doorway is gone: that doorway is walled off now.)
    {
      id: 'lanes',
      need: 'screening',
      guard: { x: 59.2, z: -28.25, face: -Math.PI / 2, skin: '#f3c99c', tag: 'officer park' },
      fence: { x: 60.3, z0: -45.75, z1: -12.65, posts: [-12.9, -15.5, -18.1, -20.7, -23.2, -25.8, -28.3, -30.8, -33.2, -35.8, -38.4, -41.0, -44.2, -45.6], decal: 'screening · wait to be called' },
      warn: { x0: 58.3, x1: 60.3, z0: -46, z1: -12.4 },
      zone: { x0: 60.3, x1: 92.3, z0: -46.5, z1: -12 },
      chase: { x0: 57.9, x1: 63.0, z0: -45.6, z1: -12.8 }, // reaches just past the fence
      safe: { x: 33.4, z: -36.6 },
      goTo: { x: 34.5, z: -32.4 }, // the back of the security line
      instruct: ['Whoa! Join the security line first.', 'No cutting! The line starts by the doorway.', 'Wait to be called, please. Back of the line!'],
      toast: 'No skipping: join the security line by the doorway and wait to be called.',
    },
    {
      id: 'gates',
      need: 'cleared',
      guard: { x: 90.35, z: -32.75, face: -Math.PI / 2, skin: '#8d5a3b', tag: 'officer ade' },
      lectern: { x: 91.0, z: -34.2, face: -Math.PI / 2 },
      gate: { x: 91.25, z0: -30.5, z1: -25.5, decal: 'stop · clear security first' },
      warn: { x0: 86.6, x1: 91.4, z0: -36.5, z1: -20 },
      zone: { x0: 92.3, x1: 210, z0: -100, z1: -15 },
      chase: { x0: 86.4, x1: 91.15, z0: -44.5, z1: -14 },
      safe: { x: 87.9, z: -28 },
      goTo: { x: 57.6, z: -18.5 },
      instruct: ['Not so fast! Clear security first.', 'Screening first, then the gates.', 'Nobody reaches the gates without a security check!'],
      toast: 'Clear the security check before heading to the gates.',
    },
  ],
  lastWarning: ['LAST WARNING! Step away from the barrier!', 'I said STOP. Last warning!', 'Do not test me. Back off!'],
  force: ["That's it! Back you go!", 'Rules are rules!', 'Not on my watch!'],
  breach: ['STOP RIGHT THERE!', "Hey! You can't be back here!", 'Freeze! Out you go!'],
  radio: ['Control, we have a line skipper!', 'Code yellow! Runner past the checkpoint!', 'Backup! Passenger in a closed area!'],
  pass: ['Go right ahead!', 'All good, carry on.', 'Have a great flight!', 'Thank you, move along.'],
  // In a line's lanes without queueing in it: standing within `laneHalf` of its path, `pastJoin` m past
  // its join point, while not in that line (jumped the stanchion fence, or stepped out of the line
  // and stayed in the lanes; walking in through the entrance joins you). After `grace` s (`hopGrace`
  // s when you landed there from a jump, remembered `hopMemory` s) the line's own guard walks over and
  // gives WARNING 1/2, `warnGap` s later the LAST WARNING 2/2, and `removeGap` s after that grabs you
  // and sends you back to the START of the line (its entrance / join zone: you queue again from the
  // back and walk the whole path). Jumping or walking out of the lanes in time ends it ("Thank you").
  // The boarding lanes are only guarded once boarding has opened.
  // Pushing `pushAhead` m further up the line skips the rest of a wait (but never sooner than `minGap`).
  // Strikes are remembered for `memory` s, so stepping out and straight back in picks up where it left
  // off. Other clients see their copy of the guard walk to a real player who blocks and give the same
  // warnings (that player's own client does the removing). The boarding line's guard is a marshal
  // posted at the VIP priority lane, which is VIP-only (`priority` box).
  cutting: {
    laneHalf: 1.05,
    pastJoin: 1.0,
    grace: 2.5,
    hopGrace: 0.3,
    hopMemory: 3,
    hopAhead: 3, // m further up the line: a jump into a later lane is a fence jump
    warnGap: 5,
    removeGap: 4,
    minGap: 1.5,
    pushAhead: 1.2,
    memory: 20,
    standOff: 1.35, // m the guard stands from the blocker while warning
    cooldown: 3, // s after a removal before the line is watched again
    lineGuards: {
      checkin: { x: 3.0, z: -24.6, face: -Math.PI / 2, skin: '#a8714a', tag: 'officer diaz' },
      security: { x: 33.4, z: -24.2, face: Math.PI / 2, skin: '#f1c7a0', tag: 'officer kim' },
    },
    out: {
      checkin: { x: 16.6, z: -16.6 },
      security: { x: 33.2, z: -38.4 },
      boarding: { x: 135.4, z: -35.0 },
    },
    priorityLoiter: 1.2,
    priority: { x0: 154.1, x1: 157.1, z0: -59.8, z1: -37.6 },
    marshal: { x: 153.1, z: -36.3, face: -Math.PI / 2, skin: '#e0a979', tag: 'officer lund' },
    complain: ['Hey! No cutting!', 'Back of the line!', "Excuse me, we've been waiting!", 'Rude!', 'The line starts back there!', 'Wow. Really?'],
    warn1: ["You're not in this line! Out of the lanes, please.", 'No wandering the lanes. The line starts at the entrance!', 'Step out, please. Join at the back!'],
    warn2: ['LAST WARNING! Out of the lanes, now!', 'I will not ask again. MOVE!', 'Final warning! Step out or back to the start!'],
    hopWarn1: ['No jumping the fence! Back out, please.', 'Hey! Use the entrance like everyone else!', 'Over the barrier? Nope. Step out!'],
    hopWarn2: ['LAST WARNING! Off the lanes or back to the start!', 'Jump that fence again and you start over!', 'Final warning! Out of the lanes, now!'],
    removed: ["That's it. Back to the start!", 'From the top, please!', 'Rules are rules. Start again!'],
    thanks: ['Thank you.', 'Much better.', 'Appreciated. Join at the back!'],
    clearLine: ['This one is away. Line, keep moving!', 'Go around, folks. Keep it moving!', 'Line stays clear. Move up, please!'],
    toast1: "Security: you're in the lanes without queueing! Step out, the line starts at the entrance. (Warning 1 of 2)",
    hopToast1: 'Security: no jumping the fence! Step out of the lanes and join at the entrance. (Warning 1 of 2)',
    toast2: 'LAST WARNING! Leave the lanes now or security sends you back to the start. (Warning 2 of 2)',
    removedToast: 'Security sent you back to the start of the line. Walk the line like everyone else!',
    sent: ['The line starts HERE. Wait your turn!', 'Nice try. From the start!', 'Line starts here, friend.'],
    priorityShout: ['VIP priority lane only!', 'Priority boarding is for VIPs!', 'No VIP tag, no priority lane!'],
    priorityToast: 'The priority lane is for VIPs. Join the boarding line!',
  },
}

export const AIRLINE = 'starhop launch co.'

// --- Gates (airport/gates.js + boarding.js): past security -> concourse -> your gate ----------------
// The concourse runs east from the security hall's "gates" doorway. Shops line its south side, gate
// doors its north side; the player's gate opens into a big gate hall (seats, boarding line, gate desk,
// jet bridge) with the Sky Lounge next to it and the apron + parked planes behind the glass.
export const GATES = {
  corridor: { x0: 92, x1: 178, zS: -23, zN: -33, height: 6 },
  shops: [
    { x0: 95, x1: 107, name: 'duty free', kind: 'duty' },
    { x0: 109, x1: 121, name: 'cloud café', kind: 'cafe' },
    { x0: 123, x1: 135, name: 'news · books', kind: 'books' },
    { x0: 137, x1: 149, name: 'travel shop', kind: 'travel' },
    { x0: 151, x1: 163, name: 'sweets', kind: 'sweets' },
  ],
  fakeGates: [{ x: 102, d: -1 }, { x: 168, d: 1 }], // closed gate doors: your gate number + d
  hall: { x0: 112, x1: 158, zS: -33, zN: -64, height: 11 },
  hallDoor: { x: 125.5, w: 7 }, // opening from the corridor into your gate hall
  lounge: { x0: 92.5, x1: 112, zS: -36, zN: -60, height: 5.4, doorZ: -45, doorW: 3.2 },
  // Gate seating: back-to-back double rows (z of the backs) in two blocks, plus one row facing the windows.
  seatRows: [-40.5, -45.5, -50.5, -55.5],
  windowRowZ: -60.2,
  seatBlocks: [116.4, 127.6], // x of the first seat in each block
  seatsPerBlock: 10,
  seatPitch: 0.68,
  // Boarding line (front last) on the dark carpet, then the gate desk + scanners + the jet bridge door.
  linePath: [[138.6, -37.6], [140, -40], [152.4, -40], [152.4, -43], [140, -43], [140, -46], [152.4, -46], [152.4, -49], [140, -49], [140, -52], [152.4, -52], [152.4, -55], [148, -55], [148, -57.4]],
  joinZone: { x0: 136.5, x1: 141.5, z0: -40.5, z1: -35.5 },
  boardX: 148, // the boarding door / scan point x
  scanZ: -60.6,
  doorZ: -64,
  rotunda: { x: 148, z: -67.4, r: 2.6 },
  plane: { x: 160.6, z: -84, y: 3.4 }, // parked airliner centre (nose west, front door at x = boardX)
  waitTime: 120, // s from clearing security until boarding opens ("Until Boarding")
  boardingCall: 12, // s the line stays open for NPCs before you can still walk on alone
  startSeated: 26, // NPCs waiting in the gate hall
  sameFlight: 12, // of them, how many are on your flight (they line up when boarding opens)
  loungeCoins: 5, // coins every loungeEvery s inside the Sky Lounge
  loungeEvery: 30,
  agentLines: ['Next!', 'Helmets on, please!', 'Enjoy the launch!', 'To the stars!', 'Welcome aboard, astronaut!'],
  passengerLines: ['ok whos launching with me', 'i hope we land on a rare planet', 'is the rocket fuelled yet', 'im so bored', 'window seat or riot', 'this chair is comfy ngl', 'my legs are asleep', 'boarding when??', 'i can see the rocket!!', 'who else is waiting'],
  bouncerLines: ['Sorry, pass holders only!', 'Got a Sky Lounge Pass?', 'Members only, friend.', 'Nice try!'],
}

// --- The flight (airport/cabin.js + flight.js) and the arrival city (airport/city.js) -----------------
export const FLIGHT = {
  cabin: { x: 0, y: 300, z: -300 }, // the cabin interior is built up here, out of sight
  aisle: 1.6, // the two aisles run at x = cabin.x -/+ aisle (widebody, twin aisle: wide enough for the chase cam)
  // Classes, nose to tail. `seats` = the letters per block, blocks split by '|' (A on the left / -X).
  // `x` = each letter's offset from the centre line. Upgrades are bought at check-in (CHECKIN.upgrades,
  // same ids) or from the crew at the curtain (`upgrade`, a little dearer): coins only, never gems.
  classes: [
    { id: 'first', name: 'First Class', short: 'FIRST', rows: 2, pitch: 2.35, seats: 'A|E|K', x: { A: -3.2, E: 0, K: 3.2 }, color: '#e8b54a', upgrade: 360 },
    { id: 'business', name: 'Business', short: 'BUSINESS', rows: 4, pitch: 1.7, seats: 'A|EF|K', x: { A: -2.77, E: -0.47, F: 0.47, K: 2.77 }, color: '#4f8dff', upgrade: 260 },
    { id: 'premium', name: 'Premium Economy', short: 'PREMIUM', rows: 4, pitch: 1.1, seats: 'AC|DF|HK', x: { A: -3.52, C: -2.82, D: -0.37, F: 0.37, H: 2.82, K: 3.52 }, color: '#2fc4b2', upgrade: 130 },
    { id: 'economy', name: 'Economy', short: 'ECONOMY', rows: 16, pitch: 0.9, seats: 'ABC|DEF|GHK', x: { A: -3.78, B: -3.2, C: -2.62, D: -0.58, E: 0, F: 0.58, G: 2.62, H: 3.2, K: 3.78 }, color: '#3a8bff' },
  ],
  // The chase cam on board (the cabin is tall enough to see yourself in third person).
  camera: { maxDistance: 7.5, maxPitch: 0.6 },
  // Your seatbelt (inflight.js): B / the BELT button buckles it while you sit. Buckled, you can't stand up.
  // The sign comes on for take-off, turbulence and landing: buckle up within `graceS` s for `goodCoins`.
  // Standing (or sitting unbuckled) when turbulence hits knocks you about.
  belt: { graceS: 6, goodCoins: 5, stumble: 6.5, bonk: 0.6 },
  // The cabin crew (cabinCrew.js): one attendant guards each class curtain; you may always walk aft, never
  // forward past your own class. Each push past a curtain is a strike (remembered `memory` s): 1 polite,
  // 2 firm, 3 = walked back to your seat (seatbelt on for `belted` s). During the meal service the posts
  // are empty: sneak forward and sit in a free seat for `sneakTime` s unseen for `sneakReward` coins.
  crew: {
    memory: 50,
    belted: 6,
    push: 7.5, // m/s the polite shove back through the curtain
    sneakTime: 12,
    sneakReward: 40,
    spot: 3.2, // m: an attendant this close sees a standing stowaway
    serviceAt: 14, // s into the cruise the meal service starts
    mealCoins: 10,
    lines: {
      polite: ['Excuse me! This cabin is for {cls} passengers.', 'Oh! I\'m sorry, {cls} only beyond this curtain.', 'Pardon me, may I see your boarding pass? Ah. {cls} is this way only for ticket holders.'],
      firm: ['I really must insist. Seat {seat}, please.', 'Last time, love: back to {seat}.', 'Please return to your seat, {seat}. Thank you!'],
      escort: ['Right, let\'s get you back to {seat}.', 'Come along, I\'ll walk you to {seat}.', 'Seatbelt on for you, I\'m afraid!'],
      caught: ['Nice try! Back to {seat}, please.', 'Lovely attempt. {seat} misses you!', 'Hmm, that\'s not your seat, is it?'],
      welcome: ['Welcome to {cls}!', 'Right this way, {cls} awaits!', 'Enjoy the upgrade!'],
      post: ['Enjoy your flight!', 'Let me know if you need anything.', 'The meal service will start soon.', 'Please keep the aisle clear.'],
      // the chase (rules.js / cabinCrew.js)
      chase: ['HEY! Stop right there!', 'Come back here!', 'Passenger! STOP!', 'No running in the cabin!', 'Oi! Get back here!'],
      radio: ['Code red in the cabin!', 'Runner heading your way!', 'Cut them off!', 'Need backup in the aisle!'],
      search: ['Where did they go?', 'I saw them come this way...', 'Hmm... come out, come out...', 'They were right here!'],
      lost: ['Lost them.', 'Never mind... back to work.', 'Next time!', 'Slippery one, that.'],
      knock: ['Knock knock! Everything OK in there?', 'I know you\'re in there!', 'Come out, please!'],
      blanket: ['Nice try!', 'Peekaboo!', 'I can see your feet!'],
      gotcha: ['GOTCHA!', 'Got you!', 'Caught you!', 'That\'s enough of that!'],
    },
  },
  // The in-flight menu (inflight.js, models in airport/food.js). Tap MENU in your seat: the card shows the
  // cabin of the seat you're sitting in (and every cabin behind it), so a sneaker up front can order First
  // Class food too. Prices are coins (never gems). Ticket holders of First / Business get their own
  // cabin's dishes complimentary. An attendant brings each order to your tray table; tap EAT (or E) for a
  // bite. `bites` = taps to finish it, `sound` = the bite sound (crunch | chew | slurp | sip | fizzy |
  // creamy), `crumbs` = the crumb colours, `effect` = what it does once finished (FOOD_EFFECTS).
  menu: {
    maxTray: 3, // dishes on your tray at once
    scale: 1.5, // food + trays drawn this much bigger than life (the avatars are chunky)
    deliverIn: [2.5, 5], // s before the attendant sets off with it (the galley plates it up)
    tiers: ['Economy', 'Premium', 'Business', 'First'],
    items: [
      // Economy (tier 3)
      { id: 'chicken', tier: 3, cat: 'meal', name: 'Chicken & Rice', icon: '🍗', price: 35, bites: 5, sound: 'chew', crumbs: ['#c9773a', '#f4ecd8'], effect: 'full', desc: 'Roast chicken, buttery rice and peas.' },
      { id: 'pasta', tier: 3, cat: 'meal', name: 'Tomato Pasta', icon: '🍝', price: 35, bites: 5, sound: 'slurp', crumbs: ['#f1c75a', '#d2412a'], effect: 'full', desc: 'Penne in a rich tomato sauce.' },
      { id: 'sandwich', tier: 3, cat: 'meal', name: 'Club Sandwich', icon: '🥪', price: 25, bites: 4, sound: 'crunch', crumbs: ['#e8c07a', '#7ac943'], effect: 'full', desc: 'Toasted triple-decker, cut in triangles.' },
      { id: 'noodles', tier: 3, cat: 'meal', name: 'Cup Noodles', icon: '🍜', price: 20, bites: 4, sound: 'slurp', crumbs: ['#f3d27a', '#ffffff'], effect: 'warm', desc: 'Steaming hot. Watch your tongue!' },
      { id: 'chips', tier: 3, cat: 'snack', name: 'Potato Chips', icon: '🥔', price: 15, bites: 6, sound: 'crunch', crumbs: ['#f2c94c', '#e0a72e'], effect: 'none', desc: 'The crunchiest bag on board.' },
      { id: 'popcorn', tier: 3, cat: 'snack', name: 'Movie Popcorn', icon: '🍿', price: 14, bites: 5, sound: 'crunch', crumbs: ['#fff3c4', '#f2c94c'], effect: 'happy', desc: 'Buttery, salty, made for the seat screen.' },
      { id: 'cookie', tier: 3, cat: 'snack', name: 'Choc Chip Cookie', icon: '🍪', price: 12, bites: 3, sound: 'crunch', crumbs: ['#c98a4a', '#4a2a14'], effect: 'happy', desc: 'Still warm from the galley oven.' },
      { id: 'cola', tier: 3, cat: 'drink', name: 'Cola', icon: '🥤', price: 15, bites: 3, sound: 'fizzy', crumbs: ['#5a2a14'], effect: 'jump', desc: 'Ice-cold and fizzy. Bouncy legs!' },
      { id: 'juice', tier: 3, cat: 'drink', name: 'Orange Juice', icon: '🧃', price: 15, bites: 3, sound: 'sip', crumbs: ['#ff9d2e'], effect: 'speed', desc: 'Freshly squeezed vitamin boost.' },
      { id: 'tea', tier: 3, cat: 'drink', name: 'Hot Tea', icon: '🍵', price: 10, bites: 3, sound: 'sip', crumbs: ['#b5733a'], effect: 'calm', desc: 'A proper cuppa. So relaxing.' },
      // Premium (tier 2)
      { id: 'burger', tier: 2, cat: 'meal', name: 'Burger & Fries', icon: '🍔', price: 55, bites: 5, sound: 'chew', crumbs: ['#e3a04a', '#7ac943', '#d2412a'], effect: 'full', desc: 'Double patty, cheese, crispy fries.' },
      { id: 'curry', tier: 2, cat: 'meal', name: 'Spicy Curry', icon: '🍛', price: 50, bites: 5, sound: 'chew', crumbs: ['#e0812a', '#ffffff'], effect: 'spicy', desc: 'Fiery! Fire burps guaranteed.' },
      { id: 'cheesecake', tier: 2, cat: 'dessert', name: 'Strawberry Cheesecake', icon: '🍰', price: 40, bites: 3, sound: 'creamy', crumbs: ['#fff3d6', '#e8434f'], effect: 'happy', desc: 'Creamy, with a strawberry crown.' },
      { id: 'smoothie', tier: 2, cat: 'drink', name: 'Berry Smoothie', icon: '🍹', price: 30, bites: 3, sound: 'slurp', crumbs: ['#c03a8a'], effect: 'speed', desc: 'Slurp it through the straw!' },
      { id: 'coffee', tier: 2, cat: 'drink', name: 'Espresso', icon: '☕', price: 25, bites: 2, sound: 'sip', crumbs: ['#5a3418'], effect: 'turbo', desc: 'Double shot. Sprint like the wind.' },
      // Business (tier 1)
      { id: 'steak', tier: 1, cat: 'meal', name: 'Steak & Mash', icon: '🥩', price: 110, bites: 6, sound: 'chew', crumbs: ['#7a3a22', '#f4ecd8'], effect: 'sleepy', desc: 'Fillet, creamy mash, red wine jus.' },
      { id: 'sushi', tier: 1, cat: 'meal', name: 'Sushi Platter', icon: '🍣', price: 95, bites: 6, sound: 'chew', crumbs: ['#ff8a6a', '#ffffff'], effect: 'full', desc: 'Salmon nigiri and maki rolls.' },
      { id: 'lavacake', tier: 1, cat: 'dessert', name: 'Lava Cake', icon: '🧁', price: 80, bites: 4, sound: 'creamy', crumbs: ['#4a2414', '#ffffff'], effect: 'happy', desc: 'Molten chocolate centre. Oozy!' },
      { id: 'mocktail', tier: 1, cat: 'drink', name: 'Sunset Mocktail', icon: '🍸', price: 60, bites: 3, sound: 'fizzy', crumbs: ['#ff7a3a'], effect: 'jump', desc: 'Sparkling passionfruit and orange.' },
      // First (tier 0)
      { id: 'lobster', tier: 0, cat: 'meal', name: 'Butter Lobster', icon: '🦞', price: 190, bites: 6, sound: 'crunch', crumbs: ['#ff5a3a', '#ffe08a'], effect: 'golden', desc: 'A whole lobster with garlic butter.' },
      { id: 'wagyu', tier: 0, cat: 'meal', name: 'Wagyu Steak', icon: '🍖', price: 220, bites: 6, sound: 'chew', crumbs: ['#8a3a26', '#ffd27a'], effect: 'sleepy', desc: 'Melt-in-your-mouth A5 wagyu.' },
      { id: 'caviar', tier: 0, cat: 'snack', name: 'Caviar Blinis', icon: '🥞', price: 160, bites: 4, sound: 'crunch', crumbs: ['#1a1a1a', '#f4e4b8'], effect: 'golden', desc: 'Tiny pancakes, crème fraîche, caviar.' },
      { id: 'sundae', tier: 0, cat: 'dessert', name: 'Giant Sundae', icon: '🍨', price: 140, bites: 5, sound: 'creamy', crumbs: ['#ffd6e8', '#ffffff', '#ff4a6a'], effect: 'cold', desc: 'Three scoops, sauce, sprinkles. Brain freeze!' },
      { id: 'champagne', tier: 0, cat: 'drink', name: 'Champagne', icon: '🥂', price: 120, bites: 3, sound: 'fizzy', crumbs: ['#ffe8a0'], effect: 'golden', desc: 'Vintage bubbly, chilled just right.' },
    ],
  },
  // Breaking the rules (rules.js = you, cabinCrew.js = the crew watching + chasing). See rules.js.
  rules: {
    stamina: 3.5, // s of sprinting on board from full
    regen: 0.3, // stamina per s once rested
    restDelay: 0.8, // s after sprinting before it refills
    recover: 0.45, // out of breath until it refills to this
    reach: 1.4, // m from a lavatory door / exit handle to use it
    spotWindow: 0.9, // s: hide this soon after a chaser saw you and they saw where you went
    beltGrace: 5, // s after the sign comes on before being up / unbuckled counts
    alarmTime: 9, // s the exit-door alarm flashes
    escapeCoins: 25, // getting away from a chase (once a flight)
    jailTime: 15, // s in the arrival cell (or pay bail)
    bail: 120,
    punish: { belted: [6, 10, 14], fine: 40, menuBan: 45 }, // belt-lock s for catches 1-3; catch 2 fine; catch 3 menu ban s
    // The crew (cabinCrew.js): how far they see, how fast the meter fills, the chase.
    sight: 7.5, // m an attendant facing you sees a rule broken
    seatedSight: 2.2, // m: sitting somewhere you shouldn't is only noticed up close
    feel: 1.4, // m: right next to them, they notice whichever way they face
    suspRate: 0.65, // meter per s while seen (x the rule's weight: trespass 1, galley 0.8, belt 0.5)
    suspDecay: 0.1, // meter per s while nobody sees anything
    chaseSpeed: 9.5, // m/s (you walk 8, sprint 14 while stamina lasts)
    chaseSight: 15, // m a chaser keeps sight of you
    loseAfter: 4, // s out of sight before they lose you
    searchTime: 6, // s they look around where they last saw you
    catchDist: 1.25, // m: grabbed
    helperAfter: 3, // s into a chase a second attendant joins (from the other side)
    knocks: 3, // knocks on the lavatory door before they open it
    disguiseK: 0.15, // in the pilot uniform the crew's suspicion fills this much slower
  },
  // Phase 3 (luxury.js, geometry in airport/deck.js): the cockpit, the Sky Lounge upstairs, luxury seats.
  luxury: {
    tourPrice: 200, // a cockpit tour (free for First; only with a clean record)
    tourTime: 40, // s on the flight deck
    pilotNotice: 0.08, // per s the pilots' suspicion rises with a stranger in the cockpit
    pilotClose: 0.25, // per s extra right behind them
    control: 0.3, // each control a stranger touches
    wrongCodes: 3, // wrong keypad codes before security is called
    sneakyCoins: 60, // in and out of the cockpit unseen (once a flight)
    coffeeEvery: [50, 80], // s between the first officer's coffee runs (the door stands open)
    coffeeTime: 7, // s he spends at the coffee machine
    loungeSight: 7, // m the lounge bartender spots a guest without a First ticket
    loungeRate: 0.35, // per s his suspicion rises
    crewRestWake: 9, // s in the crew rest before the sleeper wakes up
    sleepTime: 4, // flight time passes this much faster while you sleep in a bed
    massage: 6, // s of massage
    shower: 5, // s in the shower
    cocktails: [
      { id: 'sunset', name: 'Sky Sunset', icon: '🌅', dish: 'mocktail', price: 70, effect: 'jump', desc: 'Passionfruit, orange, a splash of fizz.' },
      { id: 'fizz', name: 'Golden Fizz', icon: '🥂', dish: 'champagne', price: 110, effect: 'golden', desc: 'Sparkling elderflower with gold flakes.' },
      { id: 'espresso', name: 'Jet Espresso Shake', icon: '☕', dish: 'coffee', price: 80, effect: 'turbo', desc: 'Iced espresso, shaken hard. Zoom!' },
      { id: 'colada', name: 'Cloud Nine Colada', icon: '🥥', dish: 'smoothie', price: 75, effect: 'calm', desc: 'Coconut and pineapple, silky smooth.' },
      { id: 'dragon', name: 'Dragon Punch', icon: '🐉', dish: 'juice', price: 90, effect: 'spicy', desc: 'Chilli-mango punch. Breathes fire.' },
    ],
    pilots: {
      hello: ['Welcome to the flight deck!', 'Mind the buttons!', 'Beautiful view, isn\'t it?'],
      hm: ['Hm?', 'Did you hear something?', 'Is someone there?'],
      who: ['WHO ARE YOU?!', 'GET OUT OF MY COCKPIT!', 'SECURITY!'],
      relief: ['Relief pilot? Take a seat, captain!', 'Ah, the second crew. Welcome!', 'About time, captain!'],
      prank: ['Hey! Don\'t touch that!', 'What are you doing?!', 'Hands off the panel!'],
      coffee: ['Coffee, black, two sugars!', 'Just grabbing a coffee...', 'Back in a sec!'],
    },
  },
  // Phase 4. NEIGHBOURS (neighbours.js): a kid behind you who kicks your seat, a chatty passenger beside
  // you, a crying baby across the aisle, a snorer ahead. SEAT SCREEN (seatScreen.js): movies (with popcorn),
  // two mini-games, outside cameras (airport/skyView.js). EVENTS (events.js): a storm with lightning, an
  // oxygen-mask drill, the captain's jokes. PHOTO MODE (photo.js). Coins only, never gems.
  fun: {
    neighbours: {
      kickEvery: [16, 28], // s between the kid's kicking fits
      kickBurst: [6, 10], // s a fit lasts
      kickGap: 0.42, // s between kicks
      glareCalm: 35, // s the kid behaves after you turn around (when it works)
      glareWorks: 0.6, // chance it works (higher the second time)
      toyPrice: 25, // a toy plane for the kid: no more kicking for the rest of the flight
      cryEvery: [22, 36], // s between the baby's crying fits
      cryFor: [8, 12],
      babyCoins: 15, // calm the baby (once a flight)
      peekChance: 0.55, // each peekaboo round: chance the baby giggles and stops
      lullaby: 5, // s of humming: always works
      babySleep: 70, // s the baby sleeps after you calm it
      chatEvery: [14, 24], // s between the chatty passenger's stories
      chatFor: 6,
      friendChats: 3, // chats to become best friends
      friendCoins: 20,
      headphones: 60, // s the chatty passenger sulks after you put headphones on
      snoreWake: 25, // s a nudged snorer stays awake
      kidNames: ['max', 'lily', 'leo', 'mia', 'sam', 'zoe'],
      lines: {
        kick: ['Hehe!', 'Kick kick kick!', 'Are we there yet?', 'I\'m BORED!', 'Bonk bonk!'],
        sorry: ['Sorry...', 'Okaaay.', 'Fiiine.'],
        refuse: ['NO! Hehe!', 'Make me!', 'Kick kick KICK!'],
        toy: ['WOW! A plane!', 'Zoooom!', 'Thank you!!', 'It\'s the best!'],
        chatHello: ['Oh hi! Long flight, huh?', 'Hiya, neighbour!', 'So, where are you headed?'],
        facts: [
          'Did you know we\'re flying at about 900 km/h?',
          'Food tastes blander up here. That\'s why tomato juice is so popular!',
          'The tiny hole in the window? It lets the panes breathe!',
          'Lightning hits planes all the time. They\'re built for it!',
          'Contrails are just clouds the engines make!',
          'The two pilots eat different meals, just in case!',
          'My cousin\'s friend\'s dog flew business once. True story.',
          'A jet engine gulps a whole room of air every second!',
          'The wings bend up a few metres in flight. Totally normal!',
        ],
        friend: ['You\'re the best seat buddy ever!', 'Here, for being such a good listener!'],
        sulk: ['Oh. Headphones. Okay then...', 'Fine, I\'ll talk to the window.'],
        parent: ['Sorry! She\'s teething...', 'Shhh, shhh...', 'Please sleep, please sleep...'],
        thanks: ['You\'re a miracle worker!', 'Thank you SO much!', 'Finally... peace.'],
        snorer: ['Wha-? I wasn\'t asleep!', 'Huh? Are we there?', '*SNORT* ...what?'],
      },
    },
    screen: {
      movieTime: 48, // s a movie runs
      timeK: 2, // the flight passes this much faster while you watch
      filmCoins: 10, // watched one to the end (each movie once a flight)
      movies: [
        { id: 'cats', name: 'Cloud Cats', icon: '🐱', genre: 'Comedy', desc: 'Two cats, one cloud, zero chill.' },
        { id: 'shark', name: 'Shark Runway', icon: '🦈', genre: 'Thriller', desc: 'Something is circling the tarmac...' },
        { id: 'love', name: 'Love at 30,000 ft', icon: '💘', genre: 'Romance', desc: 'Two little planes. One big sky.' },
      ],
      gameCap: 40, // coins from the mini-games per flight
      dodgeTime: 40, // s a Sky Dodge run lasts (if you survive)
      cams: [
        { id: 'wing', name: 'Wing Cam', icon: '🛩️' },
        { id: 'tail', name: 'Tail Cam', icon: '🛫' },
        { id: 'chase', name: 'Chase Cam', icon: '🎥' },
        { id: 'nose', name: 'Nose Cam', icon: '👃' },
      ],
    },
    events: {
      first: 28, // s into the cruise before the first event
      every: [34, 50], // s between events
      storm: { time: 22, coins: 15 }, // buckled in a seat when it ends = STORM SURVIVOR
      drill: { time: 9, hold: 11, coins: 20 }, // s to put a mask on, s the masks hang there
      jokes: [
        'Folks, if you look out the left window, you\'ll see... the wing. Still there. Great news!',
        'Please don\'t feed the flight attendants. They\'re on a strict pretzel diet.',
        'We\'ve reached cruising altitude. I\'m switching the seatbelt sign off and myself to snack mode.',
        'This plane runs on jet fuel and good vibes. Mostly good vibes.',
        'If the masks drop, put yours on first, then help your neighbour. Then come help me, I can never find mine.',
        'Our flight time today is shorter than the queue for the lavatory. Good luck!',
        'If you enjoyed flying skyhop air, tell your friends. If not... we were a different airline.',
        'Weather at the destination is lovely. I checked. With my eyes. From up here.',
        'Fun fact: I passed my pilot exam on the first try. Well, the third. Second-ish.',
      ],
    },
    // Multiplayer on board (crewShift.js): reporting stowaways, the flight-attendant shift. Coins only.
    crew: {
      reportRange: 2.8, // m: a stowaway this close gets a REPORT button
      reportCooldown: 15, // s before you can report the same passenger again
      reportCoins: 20, // their game confirmed it (once per passenger a flight)
      escortCoins: 35, // ... while you were on shift
      shiftPrice: 150, // a CREW SHIFT (bought in a galley)
      serveRange: 2.2, // m
      serveItems: ['cookie', 'chips', 'popcorn', 'cola', 'juice'],
      npcTip: 6, // a neighbour you serve tips this (once a shift each)
      remoteTip: 8, // a real passenger's game sends this tip back
      shiftBonus: 4, // per passenger served, paid when the shift ends
    },
    photo: {
      filters: [
        { id: 'none', name: 'Normal', css: 'none' },
        { id: 'vivid', name: 'Vivid', css: 'saturate(1.6) contrast(1.1)' },
        { id: 'retro', name: 'Retro', css: 'sepia(0.65) contrast(1.1) brightness(1.05)' },
        { id: 'noir', name: 'Noir', css: 'grayscale(1) contrast(1.3)' },
        { id: 'dream', name: 'Dream', css: 'saturate(1.3) brightness(1.12) hue-rotate(-12deg)' },
      ],
      poses: [
        { id: 'none', name: 'Natural', icon: '🙂' },
        { id: 'wave', name: 'Wave', icon: '👋' },
        { id: 'peace', name: 'Peace', icon: '✌️' },
        { id: 'cheer', name: 'Cheer', icon: '🙌' },
      ],
      coins: 5, // the first snap each flight
    },
  },
  // What a finished dish does to you (inflight.js): s = seconds, speed / jump = movement multipliers.
  foodEffects: {
    none: { s: 0, toast: 'Crunchy! That hit the spot.' },
    full: { s: 0, toast: 'Mmm, delicious! Your tummy is happy.' },
    warm: { s: 20, speed: 1.05, toast: 'Warm and cosy inside!' },
    happy: { s: 25, toast: 'Sweet! Little hearts float around you.' },
    calm: { s: 25, speed: 0.95, toast: 'Ahh, so relaxing...' },
    jump: { s: 40, jump: 1.35, toast: 'Bubbly! You can jump higher for a while!' },
    speed: { s: 40, speed: 1.15, toast: 'Vitamin boost! You walk faster for a while.' },
    turbo: { s: 30, speed: 1.35, toast: 'CAFFEINE! Turbo speed for 30 s!' },
    spicy: { s: 15, speed: 1.1, toast: 'SPICY! You breathe fire!' },
    sleepy: { s: 25, speed: 0.75, toast: 'So full... so sleepy... Zzz' },
    cold: { s: 12, speed: 0.9, toast: 'BRAIN FREEZE! Brrr!' },
    golden: { s: 40, speed: 1.1, toast: 'Pure luxury! You sparkle like gold.' },
    fresh: { s: 45, speed: 1.12, toast: 'Squeaky clean! Fresh, sparkly and a little faster.' },
  },
  cruiseTime: 240, // s in the air
  passengers: 70, // NPCs on board
  reward: 100, // coins for landing
  city: { x: -330, y: 0, z: -330 }, // the arrival street (rebuilt for each destination)
  crewLines: ['Chicken or pasta?', 'Tea, coffee?', 'Anything to drink?', 'Mind your elbows!', 'Coming through!'],
  cabinLines: ['we\'re flying', 'i can see clouds', 'ears popping', 'snacks when', 'my ears hurt lol', 'wheee', 'this is so cool', 'are we there yet'],
}
// Arrival streets: one builder, styled per destination code (palette, roofs, shop names, vehicles).
export const CITIES = {
  JFK: { name: 'New York', walls: ['#a7432f', '#c9774a', '#d6b37a', '#8f3a2c', '#b8603c', '#e0c79a'], trim: '#efe6d6', roof: 'flat', fireEscapes: true, waterTowers: true, shops: ['pizza', 'bagels', 'deli', 'books', 'laundromat', 'hot dogs', 'diner', 'shoes'], awnings: ['#d6232e', '#1d4fbf', '#2a8a4a', '#1b1d22'], taxi: '#ffcc12', bus: null, landmark: 'skyline', sidewalk: '#d9d2c3', tree: '#3f8f3a' },
  LHR: { name: 'London', walls: ['#8a4a35', '#f1ede3', '#9c5a3e', '#e9e3d4', '#7a3d2c', '#f4efe5'], trim: '#ffffff', roof: 'chimneys', fireEscapes: false, railings: true, shops: ['fish & chips', 'tea room', 'books', 'chemist', 'the red lion', 'bakery', 'post office', 'flowers'], awnings: ['#1b3d6b', '#2a5c3a', '#7a1f2a', '#1b1d22'], taxi: '#15171c', bus: '#d6232e', landmark: 'bigben', phoneBox: true, sidewalk: '#c9c6bd', tree: '#3d8a3e' },
  CDG: { name: 'Paris', walls: ['#eadcc0', '#e4d3b1', '#efe4cc', '#ddc9a5', '#e8dbc0'], trim: '#f7f1e3', roof: 'mansard', fireEscapes: false, balconies: true, shops: ['café', 'boulangerie', 'fleurs', 'fromagerie', 'crêpes', 'librairie', 'pâtisserie', 'bistro'], awnings: ['#b3202a', '#1f3f7a', '#2a6a3a', '#7a1f4a'], taxi: '#f5f5f5', bus: null, landmark: 'eiffel', sidewalk: '#d8d0c0', tree: '#4c9640' },
  HND: { name: 'Tokyo', walls: ['#d9dde3', '#b7bec9', '#f0eee8', '#9aa3b0', '#e6e1d6', '#c8ccd2'], trim: '#ffffff', roof: 'signs', fireEscapes: false, neon: true, shops: ['ramen', 'sushi', 'arcade', 'konbini', 'karaoke', 'manga', 'tea', 'bento'], awnings: ['#d6232e', '#1b1d22', '#ff6fa8', '#2a8a4a'], taxi: '#2d7a4a', bus: null, landmark: 'tower', vending: true, sidewalk: '#cfd2d6', tree: '#4f9a4a' },
  CAI: { name: 'Cairo', walls: ['#d9b77f', '#c99b5c', '#e4c995', '#b88a52', '#e8d3a6'], trim: '#f2e3c0', roof: 'terrace', fireEscapes: false, arches: true, shops: ['bazaar', 'spices', 'tea house', 'souvenirs', 'falafel', 'lamps', 'carpets', 'juice'], awnings: ['#2a6a9a', '#b3202a', '#2a7a4a', '#c8782a'], taxi: '#f2f2f2', bus: null, landmark: 'pyramids', palms: true, sidewalk: '#e2cfa8', tree: '#5a9a3a' },
  // Optional street flags (city.js): roof 'tiles' (hipped, `roofCol`) / 'gable' (front gables), `classicLamps`,
  // `lanterns` (+ `lanternCol`), `shutters` (colour), `corrugated` walls, `snow`, `pines`, `bikes`, `waves` paving.
  FCO: { name: 'Rome', walls: ['#d9a066', '#c9824e', '#e3b779', '#b8653a', '#e8c690', '#cf8f5a'], trim: '#f1e4c8', roof: 'tiles', roofCol: '#b5562e', balconies: true, classicLamps: true, shops: ['gelato', 'trattoria', 'espresso', 'pizzeria', 'pasta', 'leather', 'farmacia', 'vino'], awnings: ['#2a5c3a', '#7a1f2a', '#c8782a', '#1b3d6b'], taxi: '#f4f4f0', bus: null, landmark: 'colosseum', sidewalk: '#d6c8ae', tree: '#4a7a34' },
  SYD: { name: 'Sydney', walls: ['#e8d8bc', '#c87a4a', '#f0e6d2', '#a8583a', '#e2cfa8', '#d9e2e8'], trim: '#ffffff', roof: 'tiles', roofCol: '#9a3a2a', balconies: true, shops: ['meat pies', 'surf shop', 'flat white', 'fish & chips', 'milk bar', 'opals', 'bakery', 'books'], awnings: ['#1b6fa8', '#2a8a6a', '#e8a03a', '#c8402a'], taxi: '#f2f2f2', bus: null, landmark: 'opera', sidewalk: '#d4cfc4', tree: '#5a8a4a' },
  DXB: { name: 'Dubai', walls: ['#efe4cc', '#e2d2b0', '#f4ecdc', '#d8c49c', '#ebe0c6'], trim: '#fbf6ea', roof: 'terrace', arches: true, shutters: '#8a5a2a', palms: true, shops: ['gold souk', 'perfume', 'shawarma', 'dates', 'spices', 'karak tea', 'textiles', 'juice'], awnings: ['#c8962a', '#2a6a9a', '#7a1f2a', '#2a7a5a'], taxi: '#f2ead8', bus: null, landmark: 'burj', sidewalk: '#e8dcc0', tree: '#4f8a3a' },
  GIG: { name: 'Rio', walls: ['#f2d24a', '#5fc4b0', '#f28aa0', '#9ad0f0', '#f4a85a', '#b8e07a'], trim: '#ffffff', roof: 'tiles', roofCol: '#c8643a', balconies: true, palms: true, waves: true, shops: ['açaí', 'churrasco', 'samba', 'juice bar', 'havaianas', 'coconuts', 'padaria', 'surf'], awnings: ['#1fae5a', '#ffd23b', '#2a62d8', '#ff6a3a'], taxi: '#ffcc12', bus: null, landmark: 'christ', sidewalk: '#f4f1ea', tree: '#3f8f3a' },
  AMS: { name: 'Amsterdam', walls: ['#5a2e22', '#3a2a24', '#7a3a2a', '#2e3a3a', '#6a4a3a', '#4a2a1e'], trim: '#f4f1ea', roof: 'gable', roofCol: '#6a564e', railings: true, classicLamps: true, bikes: true, shops: ['stroopwafels', 'cheese', 'tulips', 'frites', 'bike rental', 'café', 'pancakes', 'books'], awnings: ['#ff7a1a', '#1b3d6b', '#7a1f2a', '#2a6a3a'], taxi: '#2b2f3a', bus: null, landmark: 'windmill', sidewalk: '#b0806a', tree: '#4a8a3a' },
  BKK: { name: 'Bangkok', walls: ['#e8dcc4', '#c9d6c8', '#e6c9a8', '#b8c4cc', '#f0e0b8', '#d4b8a8'], trim: '#f7f1e3', roof: 'signs', lanterns: true, lanternCol: '#ffb31a', palms: true, shops: ['pad thai', 'mango sticky rice', 'massage', 'noodles', 'tuk-tuk tours', 'silk', 'thai tea', 'street food'], awnings: ['#e0457b', '#2a8a6a', '#ffb31a', '#2a62d8'], taxi: '#ff5fa2', bus: null, landmark: 'prang', sidewalk: '#cfc8bc', tree: '#3f8f3a' },
  KEF: { name: 'Reykjavik', walls: ['#d6232e', '#f2c230', '#2a8ad6', '#f4f4f0', '#3aaa6a', '#2a3a4a'], trim: '#ffffff', roof: 'tiles', roofCol: '#2a3a4a', corrugated: true, snow: true, pines: true, shops: ['hot dogs', 'wool sweaters', 'fish soup', 'bakery', 'puffins', 'skyr', 'records', 'hot springs'], awnings: ['#1b3d6b', '#d6232e', '#2a6a3a', '#1b1d22'], taxi: '#f2f2f2', bus: null, landmark: 'hallgrim', sidewalk: '#e6eaee', tree: '#2f5a3a' },
  SFO: { name: 'San Francisco', walls: ['#f2c6d4', '#a8d4e8', '#f4e2a8', '#c8e0b0', '#e8b89a', '#d4c4e8'], trim: '#ffffff', roof: 'gable', roofCol: '#4a4a5a', shops: ['sourdough', 'clam chowder', 'cable car gifts', 'burritos', 'coffee', 'chocolate', 'vintage', 'books'], awnings: ['#c8402a', '#1b3d6b', '#2a6a3a', '#e8a03a'], taxi: '#f2f2f2', bus: null, landmark: 'goldengate', sidewalk: '#cfcac0', tree: '#4a8a3a' },
  RAK: { name: 'Marrakech', walls: ['#d4785a', '#c96a4a', '#e08a66', '#b85a3e', '#dc9070'], trim: '#f0d8c0', roof: 'terrace', arches: true, shutters: '#2a7a5a', palms: true, lanterns: true, lanternCol: '#ffb84a', shops: ['souk', 'spices', 'lanterns', 'rugs', 'tagine', 'mint tea', 'leather', 'argan oil'], awnings: ['#2a7a5a', '#c8962a', '#2a4a9a', '#b3202a'], taxi: '#e8d8a8', bus: null, landmark: 'koutoubia', sidewalk: '#e0b898', tree: '#5a8a3a' },
  ICN: { name: 'Seoul', walls: ['#dcdfe4', '#c4cad2', '#ece8e0', '#a8b0bc', '#e4ddd2'], trim: '#ffffff', roof: 'flat', neon: true, shops: ['kimchi', 'bibimbap', 'k-pop', 'fried chicken', 'tteokbokki', 'cosmetics', 'bubble tea', 'pc bang'], awnings: ['#3657c9', '#d6232e', '#ff6fa8', '#2a8a4a'], taxi: '#f28a2a', bus: null, landmark: 'namsan', sidewalk: '#d2d4d8', tree: '#f2a6c4' },
  MEX: { name: 'Mexico City', walls: ['#e86a8a', '#f2b43a', '#3ab0c8', '#f4e8d4', '#c8402a', '#7ac46a'], trim: '#f6efe0', roof: 'terrace', balconies: true, shops: ['tacos', 'churros', 'tortas', 'mercado', 'paletas', 'elotes', 'piñatas', 'café'], awnings: ['#2a9a6a', '#e8452c', '#ff6fa8', '#2a62d8'], taxi: '#f06a9a', bus: null, landmark: 'angel', sidewalk: '#d4ccbc', tree: '#9a7ad6' },
  CPT: { name: 'Cape Town', walls: ['#4ab0e8', '#f2d03a', '#f28ab0', '#7ac45a', '#f48a3a', '#b48ae8'], trim: '#ffffff', roof: 'flat', palms: true, shops: ['biltong', 'braai', 'bobotie', 'surf', 'craft market', 'coffee', 'rooibos', 'books'], awnings: ['#2a6a3a', '#1b3d6b', '#c8402a', '#e8a03a'], taxi: '#f2f2f2', bus: null, landmark: 'table', sidewalk: '#cfc8b8', tree: '#4a8a3a' },
  IST: { name: 'Istanbul', walls: ['#e8d8c0', '#c99a7a', '#d4b8a0', '#b8a088', '#e6cfb0', '#a87a5a'], trim: '#f4ece0', roof: 'tiles', roofCol: '#a8502e', classicLamps: true, shops: ['kebab', 'baklava', 'turkish delight', 'çay', 'bazaar', 'simit', 'carpets', 'lamps'], awnings: ['#c22a3a', '#1b3d6b', '#2a6a5a', '#c8962a'], taxi: '#ffcc12', bus: null, landmark: 'mosque', sidewalk: '#cfc6b6', tree: '#4a8a3a' },
  ATH: { name: 'Athens', walls: ['#f4f2ec', '#e8e4da', '#f0ece2', '#dcd6c8'], trim: '#ffffff', roof: 'terrace', shutters: '#2a6ad6', shops: ['gyros', 'souvlaki', 'olive oil', 'bakery', 'sandals', 'honey', 'pottery', 'frappé'], awnings: ['#2a6ad6', '#1b3d6b', '#c8962a', '#2a7a5a'], taxi: '#ffcc12', bus: null, landmark: 'parthenon', sidewalk: '#e2ddd0', tree: '#7a9a5a' },
  SIN: { name: 'Singapore', walls: ['#f4c4b0', '#b8e0d0', '#f4e0a0', '#c8d4f0', '#f0b8c8', '#d4ecc0'], trim: '#ffffff', roof: 'tiles', roofCol: '#b8552e', shutters: '#2a7a6a', lanterns: true, lanternCol: '#ff3a2a', palms: true, shops: ['chicken rice', 'laksa', 'satay', 'kaya toast', 'durian', 'bubble tea', 'hawker centre', 'chili crab'], awnings: ['#d63a4a', '#2a8a6a', '#e8a03a', '#3657c9'], taxi: '#2a62d8', bus: null, landmark: 'marina', sidewalk: '#d6d0c8', tree: '#3a8a3a' },
  AGR: { name: 'Agra', walls: ['#e8b88a', '#d89a6a', '#f0d0a8', '#c88a5a', '#e6c4a0'], trim: '#f6eadc', roof: 'terrace', arches: true, shutters: '#2a6a8a', shops: ['chai', 'samosas', 'marble crafts', 'lassi', 'sweets', 'spices', 'saris', 'petha'], awnings: ['#e8452c', '#2a8a6a', '#e8a03a', '#7a2a8a'], taxi: '#f2c230', bus: null, landmark: 'taj', sidewalk: '#dcc8a8', tree: '#4a8a3a' },
}

// --- Opening cutscene (cutscene.js) ------------------------------------------------
export const CUTSCENE = { enabled: false, blendOut: 1.6 } // the old taxi arrival is off: the game opens in the lobby with a crane intro (main.js)

// --- Audio (audio.js): everything synthesised, no files ----------------------------
export const AUDIO = { volume: 0.8, storageKey: 'dmyf-audio' }

// --- Player modes (modes.js) -------------------------------------------------
// 'character' = third-person chase cam with the avatar on screen.
// 'player' = first-person, the camera is the player's eyes and the avatar is hidden.
export const MODES = ['character', 'player']
export const START_MODE = 'character'

// --- Physics (physics.js, player.js) ------------------------------------------
export const PHYSICS = {
  gravity: -22, // m/s^2 for dynamic bodies and the player
  fixedStep: 1 / 60, // s per physics tick; rendering interpolates between ticks
  maxSubSteps: 5, // a long frame never runs more ticks than this
  walkSpeed: 8, // m/s
  sprintSpeed: 14, // m/s with Shift held
  accel: 70, // m/s^2 toward the target velocity on the ground
  airAccel: 22, // m/s^2 steering while airborne
  decel: 60, // m/s^2 when no key is held
  turnSpeed: 12, // rad/s the body turns toward its heading
  jumpSpeed: 8.5, // m/s
  coyoteTime: 0.1, // s after leaving a ledge a jump still counts
  jumpBuffer: 0.12, // s a jump pressed before landing is remembered
  stepHeight: 0.45, // m autostep
  maxSlope: 50, // degrees the player can walk up
  snapToGround: 0.4, // m the controller stays glued to downward steps and slopes
  pushMass: 80, // kg the character weighs when shoving crates
  killY: -6, // sank this far: respawn
}
export const PLAYER_DIMS = { radius: 0.75, height: 1.8 } // capsule the character controller moves

// --- Look ------------------------------------------------------------------
export const RENDER = { exposure: 1.0 }
export const FOG = { near: 170, far: 650 }
// The two lighting moods lighting.js blends between (key N toggles).
export const TIME_OF_DAY = {
  transition: 2.5, // s to blend day <-> night
  day: {
    zenith: '#1576f0',
    horizon: '#a9e2ff',
    sunColor: '#fff4de',
    // Sun + hemi + env together keep the pale sand (#eed39c) near its own tan;
    // much more and ACES washes it (and the props) out to grey-white.
    sunIntensity: 2.4,
    sunElevation: 55, // degrees above the horizon
    sunAzimuth: 35, // degrees, 0 = from +Z
    hemiSky: '#e4f2ff',
    hemiGround: '#d8c39a',
    hemiIntensity: 0.8,
    envIntensity: 0.45,
    lampIntensity: 0,
    stars: 0,
    exposure: 0.95,
  },
  night: {
    zenith: '#050b22',
    horizon: '#24345e',
    sunColor: '#9fb4ff', // the moon
    sunIntensity: 0.55,
    sunElevation: 38,
    sunAzimuth: -60,
    hemiSky: '#3a4c80',
    hemiGround: '#1a1a22',
    hemiIntensity: 0.35,
    envIntensity: 0.25,
    lampIntensity: 30,
    stars: 1,
    exposure: 1.15,
  },
}
export const LIGHT = {
  shadowRange: 40, // half-width of the sun's shadow box around the player
  lampColor: '#ffb35c',
  lampDistance: 22,
}

// Default (fallback) character look, used only when player.glb cannot load.
export const CHARACTER_COLORS = { skin: '#f2c79a', suit: '#2f6fd0', hair: '#4a2f1c' }

export const MATERIAL_PBR = {
  PLAYER: { roughness: 0.7, metalness: 0 },
  GROUND: { roughness: 0.95, metalness: 0 },
}

// --- Graphics presets, picked by the Bloxity graphics_quality setting ----------
export const GRAPHICS_PRESETS = {
  Low: { shadows: false, shadowMap: 512, antialias: false, dpr: 1, bloom: false, particles: 0.35 },
  Medium: { shadows: true, shadowMap: 1024, antialias: false, dpr: 1.25, bloom: false, particles: 0.6 },
  High: { shadows: true, shadowMap: 2048, antialias: true, dpr: 2, bloom: true, particles: 1 },
  Ultra: { shadows: true, shadowMap: 4096, antialias: true, dpr: 2, bloom: true, particles: 1 },
}

// Bloom (postfx.js): only HDR-bright pixels (above threshold, linear, before
// tone mapping) glow: neon rails, waterfall, VIP gate, particles. Sunlit sand
// stays under the threshold.
export const BLOOM = { strength: 0.6, radius: 0.35, threshold: 2.0 }
// Neon materials (propkit.js): k = HDR colour multiplier with bloom on; with
// bloom off they are capped at plainMax so they stay coloured, not white.
export const NEON = { k: 3.5, plainMax: 1.2 }

// Phones and tablets default to a lighter preset when the portal sends no value,
// and any preset is capped there (a phone at DPR 3 renders 9x the pixels; bloom
// is a full-screen multi-pass blur, so it stays off on phones).
export const COARSE_POINTER = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
export const DEFAULT_GRAPHICS = COARSE_POINTER ? 'Medium' : 'High'
export const MOBILE_GRAPHICS_CAP = { dpr: 1.5, shadowMap: 1024, particles: 0.6 }

// The preset to render with on this device.
export function graphicsPreset(name) {
  const p = GRAPHICS_PRESETS[name] ?? GRAPHICS_PRESETS[DEFAULT_GRAPHICS]
  if (!COARSE_POINTER) return p
  const cap = MOBILE_GRAPHICS_CAP
  return { ...p, dpr: Math.min(p.dpr, cap.dpr), shadowMap: Math.min(p.shadowMap, cap.shadowMap), bloom: false, particles: Math.min(p.particles, cap.particles) }
}

// --- Touch controls (touch.js) --------------------------------------------------
export const TOUCH = {
  deadZone: 0.12, // fraction of the joystick radius that does nothing
  lookScale: 1.5, // touch drag pixels -> look, relative to a mouse pixel
  pinchPixelsPerNotch: 30, // finger spread change that equals one wheel notch
}

// --- Camera (camera.js) -------------------------------------------------------
export const CAMERA = {
  fov: 70,
  near: 0.1,
  far: 1200,
  startPitch: 0.14, // radians above the horizon (low chase cam)
  minPitch: -0.35,
  maxPitch: 1.25,
  firstPersonPitch: 1.45, // |pitch| limit looking up/down in player mode
  eyeHeight: 0.92, // eye height as a fraction of player height (player mode)
  distance: 9.5, // resting boom length, m
  minDistance: 2.5, // wheel in past this enters player mode
  maxDistance: 26,
  followLerp: 14, // 1/s: the one smoothing stage, on the point the camera follows
  targetHeight: 1.2, // look-at point as a fraction of player height
  lookSensitivity: 0.0026, // rad per pixel of mouse movement
  zoomStep: 0.9, // m per wheel notch
  zoomEase: 12, // 1/s the zoom glides to its target
  speedFov: 6, // degrees the FOV widens at sprint speed
  speedEase: 3, // 1/s the speed framing eases in and out
  clearEase: 6, // 1/s the boom eases back out once a wall stops blocking it
}

// --- Bloxity (bloxity.js, avatar/) -------------------------------------------------
// SDK setting keys this game listens for; registering a listener makes the control
// appear in the portal's settings menu.
export const SETTINGS = {
  graphics_quality: { def: DEFAULT_GRAPHICS, type: 'enum', values: ['Low', 'Medium', 'High', 'Ultra'] },
  camera_sensitivity: { def: '1', type: 'number', min: 0.1, max: 5 },
  show_fps: { def: 'false', type: 'bool' },
  fullscreen: { def: 'false', type: 'bool' },
  master_volume: { def: '80', type: 'number', min: 0, max: 100 },
}

// The base rig, measured from player.glb: origin at the feet, 6.4 units tall at bind pose.
export const RIG_HEIGHT = 6.4
// Bind-pose values of the rig nodes the SDK proportions drive.
export const RIG = { armOffsetX: 2, legOffsetX: 0.6, neckOffsetY: 0.6 }
// getProportions() ranges, straight from the SDK spec; clamped before they reach the scene graph.
export const PROPORTIONS = {
  height: { def: 1, min: 0.5, max: 1.6 },
  shoulderWidth: { def: 1, min: 0.5, max: 1.5 },
  armLength: { def: 1, min: 0.05, max: 3 },
  legOffsetX: { def: 1, min: -0.7, max: 5 },
  torsoScaleX: { def: 1, min: 0.3, max: 2 },
  neckHeight: { def: 1, min: 0.94, max: 1.2 },
  headScale: { def: 1, min: 0.3, max: 2.6 },
}

// Procedural animation (avatar/animator.js), ported from Clean Leaves for Loot.
// Rotations are radians in CHARACTER space: +X swings a limb backward, +Y yaws, +Z rolls.
const deg = (d) => (d * Math.PI) / 180
export const ANIM = {
  airborneDelay: 0.07, // s off the ground before the air pose (ignores a step down a ledge)
  // Walk -> run is one cycle at two depths; phase advances with distance travelled.
  locomotion: {
    minFrequency: 0.7,
    maxFrequency: 3.6,
    strideDistance: 3.8, // m per cycle
    idleSpeed: 0.6,
    walkSpeed: 2.5,
    runSpeed: 8,
    sprintSpeed: 13,
    hipSwing: { walk: deg(22), run: deg(42), sprint: deg(56) },
    kneeBend: { walk: deg(30), run: deg(58), sprint: deg(72) },
    armSwing: { walk: deg(18), run: deg(36), sprint: deg(52) },
    elbowBend: { walk: deg(14), run: deg(44), sprint: deg(70) },
    torsoTwist: { walk: deg(4), run: deg(7), sprint: deg(9) },
    torsoLean: { walk: deg(3), run: deg(10), sprint: deg(18) },
    headCounterTwist: { walk: deg(2), run: deg(4), sprint: deg(5) },
    torsoRoll: { walk: deg(2), run: deg(3), sprint: deg(3) },
    bob: { walk: 0.03, run: 0.07, sprint: 0.09 }, // m, on the avatar root
    bankAngle: deg(9),
    bankRate: 8,
  },
  idle: {
    breathFrequency: 0.35,
    breathAmount: deg(1.8),
    breathBob: 0.007,
    basePose: {
      ArmL1: { x: deg(-4), z: deg(8) },
      ArmL2: { x: deg(12) },
      ArmR1: { x: deg(-4), z: deg(-8) },
      ArmR2: { x: deg(12) },
      LegL1: { x: deg(-4) },
      LegR1: { x: deg(4) },
    },
  },
  airborne: {
    rise: {
      LegL1: { x: deg(-38) }, LegR1: { x: deg(8) }, LegL2: { x: deg(62) }, LegR2: { x: deg(40) },
      ArmL1: { x: deg(-40), z: deg(34) }, ArmR1: { x: deg(-30), z: deg(-34) },
      ArmL2: { x: deg(30) }, ArmR2: { x: deg(30) }, Spine1: { x: deg(6) },
    },
    fall: {
      LegL1: { x: deg(-14) }, LegR1: { x: deg(10) }, LegL2: { x: deg(22) }, LegR2: { x: deg(18) },
      ArmL1: { x: deg(-70), z: deg(40) }, ArmR1: { x: deg(-60), z: deg(-40) },
      ArmL2: { x: deg(20) }, ArmR2: { x: deg(20) }, Spine1: { x: deg(-4) },
    },
    velocityReference: 8, // m/s vertical speed that reads as fully rising / falling
  },
  landing: {
    duration: 0.16,
    pose: {
      LegL1: { x: deg(-34) }, LegR1: { x: deg(-34) }, LegL2: { x: deg(58) }, LegR2: { x: deg(58) },
      ArmL1: { x: deg(-18), z: deg(20) }, ArmR1: { x: deg(-18), z: deg(-20) }, Spine1: { x: deg(14) },
    },
    bobY: -0.2,
  },
  transitions: { toLocomotion: 0.14, toAirborne: 0.12, toLanding: 0.06 }, // s to blend a pose change
}

export const FONT_FAMILY = 'Fredoka'

export function clamp(n, min, max) {
  return n < min ? min : n > max ? max : n
}

// Coerce one raw SDK string against its SETTINGS entry.
export function coerceSetting(key, raw) {
  const spec = SETTINGS[key]
  if (!spec) return raw
  const value = raw === '' || raw == null ? spec.def : raw
  if (spec.type === 'bool') return value === 'true' || value === true
  if (spec.type === 'enum') return spec.values.includes(value) ? value : spec.def
  const n = Number(value)
  return clamp(Number.isFinite(n) ? n : Number(spec.def), spec.min, spec.max)
}

// --- Server link (net.js; ../Dont-miss-your-rocket-backend) ----------------------------------
// Dev talks to a local `npm start` backend (VITE_SERVER_URL_DEV overrides); production resolves the
// Bloxity Legion endpoint through the SDK. Without a server the game plays on the browser save.
export const SERVER_URL = import.meta.env.DEV ? import.meta.env.VITE_SERVER_URL_DEV || 'ws://localhost:2567' : ''
export const NET = {
  saveEvery: 4, // s between saves while something changed
  requestTimeout: 6, // s a daily claim waits for the server's answer
  retry: 3, // s before the first reconnect attempt (doubles up to retryMax)
  retryMax: 60,
  rejoin: 2, // s after a dropped room before rejoining
}

// --- Daily Rewards window (hud/windows.js; backend daily.ts, DAILY_DAYS = days.length) -------------
// One day unlocks per calendar day (the server's UTC day when online). kind: coins | job (a free
// shift: the job for `minutes`) | tool (a timed hotbar tool) | pass (a pass for `minutes`).
export const DAILY = {
  days: [
    { kind: 'coins', amount: 50, label: '50 Coins', art: 'coin1' },
    { kind: 'tool', id: 'airHorn', minutes: 15, label: 'Air Horn', art: 'airHorn', badge: true },
    { kind: 'coins', amount: 100, label: '100 Coins', art: 'coin2' },
    { kind: 'coins', amount: 150, label: '150 Coins', art: 'coin2' },
    { kind: 'tool', id: 'grapple', minutes: 15, label: 'Grapple Hook', art: 'grapple', badge: true },
    { kind: 'coins', amount: 300, label: '300 Coins', art: 'coin3' },
    { kind: 'pass', id: 'gravityGun', minutes: 15, label: 'Gravity Gun', art: 'gravityGun', badge: true },
  ],
}

// --- Free Gifts (Claim! button): unlock one by one the longer you play this session (minutes) -------
// kinds: coins | skip (a Free Skip: one free Skip Line / Skip) | tool (timed pass) | skipAll (one free
// Skip To End). The big last card is SKIP ALL.
export const GIFTS = [
  { at: 0, kind: 'coins', amount: 50, label: '50 Coins', art: 'coin1' },
  { at: 1, kind: 'coins', amount: 100, label: '100 Coins', art: 'coin2' },
  { at: 6, kind: 'skip', label: 'Free Skip', art: 'skip' },
  { at: 11, kind: 'tool', id: 'handcuffs', minutes: 15, label: 'Handcuffs', art: 'handcuffs' },
  { at: 21, kind: 'skip', label: 'Free Skip', art: 'skip' },
  { at: 36, kind: 'tool', id: 'grapple', minutes: 20, label: 'Grapple Hook', art: 'grapple' },
  { at: 56, kind: 'skipAll', label: 'SKIP ALL!', art: 'skip' },
]

// --- Awards: goals across all your trips; claim each once for coins ------------------------------------
// stat: a store.data.stats counter ('planets' = number of different planets, 'rarity' = best rarity
// index reached, 'coinsEarned').
export const AWARDS = [
  { id: 'firstCheckin', name: 'Checked In', desc: 'Check in at the desk with Captain Cosmo.', stat: 'checkins', goal: 1, coins: 30 },
  { id: 'firstLaunch', name: 'Liftoff!', desc: 'Blast off in a rocket for the first time.', stat: 'launches', goal: 1, coins: 60 },
  { id: 'launch5', name: 'Frequent Flyer', desc: 'Launch 5 rockets.', stat: 'launches', goal: 5, coins: 150 },
  { id: 'launch25', name: 'Space Veteran', desc: 'Launch 25 rockets.', stat: 'launches', goal: 25, coins: 600 },
  { id: 'planets3', name: 'Explorer', desc: 'Land on 3 different planets.', stat: 'planets', goal: 3, coins: 120 },
  { id: 'planets10', name: 'Star Hopper', desc: 'Land on 10 different planets.', stat: 'planets', goal: 10, coins: 500 },
  { id: 'planets22', name: 'Galaxy Collector', desc: 'Land on all 22 planets.', stat: 'planets', goal: 22, coins: 3000 },
  { id: 'rare', name: 'Lucky Rocket', desc: 'Land on a RARE planet or better.', stat: 'best', goal: 2, coins: 200 },
  { id: 'epic', name: 'Epic Voyager', desc: 'Land on an EPIC planet or better.', stat: 'best', goal: 3, coins: 500 },
  { id: 'legend', name: 'Legend of the Stars', desc: 'Land on a LEGENDARY planet.', stat: 'best', goal: 4, coins: 1500 },
  { id: 'sabotage', name: 'Banana Bandit', desc: 'Sabotage the line 3 times.', stat: 'sabotages', goal: 3, coins: 80 },
  { id: 'rich', name: 'Space Tycoon', desc: 'Earn 5,000 coins in total.', stat: 'coinsEarned', goal: 5000, coins: 400 },
  { id: 'foodie', name: 'Foodie', desc: 'Finish 25 dishes in the Canteen.', stat: 'dishes', goal: 25, coins: 200 },
  { id: 'volcano', name: 'Volcano', desc: 'Throw up 10 times.', stat: 'pukes', goal: 10, coins: 250 },
  { id: 'spaceSick', name: 'Space Sick', desc: 'Throw up in zero gravity.', stat: 'rocketPukes', goal: 1, coins: 300 },
  { id: 'ironStomach', name: 'Iron Stomach', desc: 'Win 3 eating contests.', stat: 'contestWins', goal: 3, coins: 400 },
  { id: 'gymRat', name: 'Gym Rat', desc: 'Do 500 reps in the Training Room.', stat: 'reps', goal: 500, coins: 300 },
  { id: 'buff', name: 'Absolute Unit', desc: 'Reach 800 strength.', stat: 'strength', goal: 800, coins: 600 },
  { id: 'justMade', name: 'Just Made It!', desc: 'Board your rocket with under 10 s to spare.', stat: 'justMade', goal: 1, coins: 150 },
]

// --- Shop window (hud/windows.js): Passes / Trolls / Jobs, every price in coins -----------------------
// Passes are kept for good; trolls are one-shot (the same prices as the power buttons, and they land
// on everyone in the server through the backend's `troll` relay); jobs are the role hats + their panel.
export const SHOP = {
  passes: [
    { id: 'emojiPack', name: 'Emoji Pack', desc: 'Every emoji, not just the free ones.', price: 120, art: 'emojiPack', bg: 'gold' },
    { id: 'vip', name: 'VIP', desc: 'VIP tag, 2x coins and priority boarding: no boarding line.', price: 1200, art: 'vip', bg: 'gold' },
    { id: 'airHorn', name: 'Air Horn', desc: 'HOOOONK. Everyone nearby jumps.', price: 250, art: 'airHorn', bg: 'orange' },
    { id: 'handcuffs', name: 'Handcuffs', desc: 'Click anyone to detain them for 5 seconds.', price: 400, art: 'handcuffs', bg: 'sky' },
    { id: 'gravityGun', name: 'Gravity Gun', desc: 'Click anyone to pick them up, click again to throw them!', price: 1500, art: 'gravityGun', bg: 'teal' },
    { id: 'banHammer', name: 'Ban Hammer', desc: 'One bonk banishes anyone back to the entrance!', price: 1800, art: 'banHammer', bg: 'red' },
  ],
  trolls: [
    { id: 'killAll', name: 'Kill All', desc: 'Knock out EVERYONE in the server!', price: PRICES.killAll, art: 'devil', bg: 'purple' },
    { id: 'scareAll', name: 'Scare All', desc: "A jumpscare on everyone's screen!", price: PRICES.scareAll, art: 'skull', bg: 'red' },
    { id: 'coinShower', name: 'Coin Shower', desc: 'It rains coins: everyone grabs a few!', price: 80, art: 'coinShower', bg: 'gold' },
    { id: 'party', name: 'Space Party', desc: 'Disco lights and party music for everyone!', price: 100, art: 'disco', bg: 'purple' },
    { id: 'snow', name: 'Let It Snow', desc: 'Make it snow over everyone, indoors too!', price: 60, art: 'snow', bg: 'sky' },
    { id: 'announce', name: 'Spaceport Announcement', desc: 'Say something ridiculous over the speakers!', price: PRICES.announce, art: 'megaphone', bg: 'lime' },
  ],
  jobs: [], // Be Security / Be The Pilot are airport-themed: not sold in the rocket game
}

// --- Destinations window: every desk postcard can be visited; a destination counts as visited once
// you clear security on a flight there. Anything listed here shows as "coming soon" (none right now).
export const DEST_SOON = []

// --- Tools (tools.js): hotbar items, used on whoever is under the crosshair ------------------------
export const TOOLS = {
  order: ['airHorn', 'handcuffs', 'gravityGun', 'banHammer', 'grapple'],
  names: { airHorn: 'Air Horn', handcuffs: 'Handcuffs', gravityGun: 'Gravity Gun', banHammer: 'Ban Hammer', grapple: 'Grapple Hook' },
  range: 26, // m a tool reaches
  pickPx: 90, // screen px around the aim point that still picks someone
  hornRadius: 18, // m: everyone this close jumps
  hornCooldown: 2,
  cuffTime: 5, // s detained
  throwSpeed: 18, // m/s a gravity gun throw
  grappleRange: 45,
  grappleSpeed: 26,
  banTime: 7, // s the banished walk back from the entrance
  entrance: { x: 0, z: -3 }, // where the banished reappear (outside the doors)
}

// --- Jobs (jobs.js): Be Security / Be Pilot are modes. Each entry costs PRICES.beSecurity / bePilot
// (free while a Daily Reward shift for it runs); Exit ends the mode and puts you back where you were.
export const JOBS = {
  searchReward: 5, // (old tools.js job pins)
  searchTime: 4, // s a Security search takes
  holdTime: 10, // s "Add Time" adds to a search / to how long someone waits at your desk
  turbulenceCooldown: 12,
  takeoffCooldown: 15,
  // Security: you stand at a desk on the walkway behind the search mats; passengers come through from
  // the lanes, stop at your desk and wait for your call. Search the nervous ones, wave the rest through.
  security: {
    post: { x: 82.4, z: -39.3, facing: -1.75 }, // where you stand (facing west along the walkway; the desk is front-left so the camera sees it)
    desk: { x: 80.2, z: -41.6 }, // where the passenger stops (beside you, so the camera sees them)
    spacing: 1.6, // m between passengers waiting for your desk
    every: [2.5, 5], // s between new passengers
    max: 5, // passengers on the way to / at your desk
    speed: 2.6,
    patience: 9, // s someone waits at the desk before walking on
    susChance: 0.4, // share of passengers hiding something
    catchReward: 15, // coins: searched someone who was hiding something
    clearReward: 2, // searched someone with nothing on them
    waveReward: 4, // let an innocent passenger go
  },
  // Pilot: your own jet on the runway. Takeoff rolls it down the runway, then you fly it (W/S or the
  // joystick up/down climb and dive, A/D turn); Land glides it back onto the runway.
  pilot: {
    start: { x: -40, z: -190 }, // west end of the runway, nose east
    accel: 9, // m/s² down the runway
    rotateAt: 52, // m/s: lift off
    cruise: 62, // m/s in the air
    turnRate: 0.6, // rad/s at full stick
    minAlt: 25, // m above the runway you can dive to
    maxAlt: 280,
    centre: { x: 200, z: -120 }, // fly further than `radius` from here and the jet turns back (the
    radius: 360, //                 built world ends not far past the runway and the car park)
    landReward: 20, // coins per landing after at least `minFlight` s in the air
    minFlight: 15,
  },
}

// --- Multiplayer: fellow passengers (net.js, remote.js; backend presence.ts) ------------------------
// Everyone else in your server is drawn as a passenger walking the same airport, standing in the same
// lines (they take a place in your check-in / security / boarding line and hold the desk, lane, search
// mat or scanner they use) and flying with you when their flight matches yours. The staff (desk and
// gate agents, security officers, shop clerks, bouncer, bartender, cabin crew) are always bots.
// bots: false = there are NO bot passengers at all (no line, desk, security, gate, lounge or cabin
// passengers): the only passengers are the real players in your server. bots: true brings them back
// as a backfill while the server is quiet (each real passenger in the airport replaces one in
// `fullAt`-th of them; at `fullAt` real passengers no new ones arrive).
export const PASSENGERS = {
  bots: false,
  fullAt: 6, // (bots: true only) real passengers in the airport at which bot passengers stop arriving
}
export const REMOTE = {
  poseEvery: 0.1, // s between pose updates sent
  tripEvery: 0.5, // s between checks for a changed trip (zone / line / hold / look)
  delay: 0.15, // s others are drawn behind real time (smooth interpolation)
  drawDist: 70, // m: passengers further away are hidden
  maxDrawn: 24, // full avatars drawn at once (the nearest)
  tagDist: 26, // m: name tags shown this close
  aliveEvery: 1, // s between `alive` beats from the game loop (no beat for 5 s = away for the others)
  activeEvery: 2, // s between `active` messages while the player gives input (none for 60 s = idle: passed over in lines)
}
// --- Bloxity ads (bloxity.js): rewarded ad for coins (verified by the backend), the results screen
// ad shown on landing. Coins per ad = the backend's AD_REWARD_COINS.
export const ADS = {
  reward: { placement: 'free-coins', coins: 150, cooldown: 60 },
  resultsScreen: true,
}
// --- Bloxity leaderboards: the ids the backend reports to (constants.ts BOARDS). define() makes the
// portal's trophy button show them.
export const LEADERBOARDS = [
  { id: 'flights', label: 'Flights Taken', order: 'desc', mode: 'best', format: 'number', reset: 'none' },
  { id: 'destinations', label: 'Places Visited', order: 'desc', mode: 'best', format: 'number', reset: 'none' },
  { id: 'coins', label: 'Richest Travellers', order: 'desc', mode: 'latest', format: 'compact', reset: 'none' },
]
// --- Bloxity emotes (emotes.js): the portal's emote wheel; an emote stops when you move.
export const EMOTES = {
  blendIn: 0.12, // s
  stopSpeed: 0.6, // m/s of movement that cancels an emote
}

// --- Canteen + Training Room + belly (spaceport/rooms.js, belly.js, canteen.js, gym.js, quests.js) -----
// Two rooms off the waiting room's side walls (doorways at LOBBY.room x +-15, z ROOMS.door.z): the
// CANTEEN to the west, the TRAINING ROOM to the east. Every price is in coins, never premium currency.
export const ROOMS = {
  door: { z: 3.6, half: 1.7, h: 3.9 }, // doorways in the waiting room's west / east walls
  clip: { x0: -42, x1: 42 }, // main.js clears the old curb inside this x span (z = the waiting room's)
  canteen: { x0: -41, x1: -15.3, z0: -11.6, z1: 8, h: 8, floor: '#ffe7c2', wall: '#ff9f6b', band: '#e0563a', trim: '#ffd25a' },
  gym: { x0: 15.3, x1: 41, z0: -11.6, z1: 8, h: 8, floor: '#3a3f58', wall: '#5ad1ff', band: '#2b3cff', trim: '#ffd21f' },
}

// The stomach (belly.js): 0 empty .. 1 full; past 1 you throw up. Weight builds from overeating and
// burns off with training; both make your body visibly rounder (a springy jiggle on every bite).
export const BELLY = {
  digest: 0.01, // stomach per s
  zones: { stuffed: 0.62, danger: 0.86 }, // stuffed = bonus coins per bite, danger = warnings
  stuffedBonus: 1.5, // coin multiplier for bites while stuffed (greedy pays... until it doesn't)
  warnEvery: 1.6, // s between gurgles in the danger zone
  pukeAt: 1.0,
  pukeEmpty: 0.25, // stomach left after throwing up
  weightGain: 0.35, // weight per unit of food eaten past the stuffed line
  weightLoss: 0.004, // weight per s while resting
  look: { belly: 0.22, weight: 0.38, jiggle: 0.12 }, // body width added at a full stomach / max weight
  puddle: { life: 30, r: 1.05, slip: 1.3, max: 12 }, // s, m, s stunned; pooled
  slowMo: { k: 0.3, s: 1.1 }, // the vomit moment
  rocket: { nauseaPerShake: 0.35, threshold: 0.55, zeroGAfter: 17, blobs: 48, blobLife: 14 }, // in the rocket
  dizzy: { invert: 7 }, // s of inverted controls after the centrifuge
  colors: [
    { id: 'classic', name: 'Classic Green', cols: ['#9acd32', '#c6d84a', '#6b8e23'], price: 0 },
    { id: 'berry', name: 'Berry Blast', cols: ['#c03a8a', '#ff6ac1', '#7a1f5a'], price: 300 },
    { id: 'choco', name: 'Chocolate River', cols: ['#6b3a1f', '#a0662f', '#3d1f0f'], price: 450 },
    { id: 'galaxy', name: 'Galaxy Goo', cols: ['#5b4bff', '#29e6ff', '#ff4fd8'], price: 900, glow: true },
    { id: 'gold', name: 'Liquid Gold', cols: ['#ffd84a', '#fff1a8', '#e0a72e'], price: 1500, glow: true },
    { id: 'rainbow', name: 'RAINBOW PUKE', cols: ['#ff4f6d', '#ffd84a', '#7cff6b', '#4fd6ff', '#c77dff'], price: 2500, glow: true },
  ],
}

// Canteen (canteen.js). Dishes are airport/food.js models (`model`), eaten bite by bite at a table.
// fill = stomach per bite; rarity common | rare | epic | legendary (legendary dishes glow + a choir).
export const CANTEEN = {
  stations: [
    { id: 'grill', name: 'GRILL', x: -36, z: -8.4, color: '#ff5a3a' },
    { id: 'kitchen', name: 'KITCHEN', x: -28.2, z: -8.4, color: '#ffb02e' },
    { id: 'sweets', name: 'SWEETS', x: -20.4, z: -8.4, color: '#ff6ac1' },
  ],
  drinks: { x: -39.2, z: -1.5, color: '#29b6ff' }, // soda fountain on the west wall
  pukeOMatic: { x: -39.2, z: 5.2 }, // puke colour vending machine
  contest: { x: -28, z: 5.6, seats: 4, fee: 25, time: 20, prize: [250, 120, 60], bites: 40 }, // stage along the south wall
  tables: [[-34.5, -2.4], [-27.5, -2.4], [-20.5, -2.4], [-34.5, 1.6], [-20.5, 1.6]],
  stoolR: 1.15, // stools round each table
  biteCoins: 1, // per bite (x stuffedBonus while stuffed)
  streakWindow: 0.9, // s between bites to keep a streak (pitch climbs)
  rarities: {
    common: { color: '#d9dee6', coins: 0 },
    rare: { color: '#4fb8ff', coins: 10 },
    epic: { color: '#c77dff', coins: 30 },
    legendary: { color: '#ffd84a', coins: 80 },
  },
  menu: [
    { id: 'burger', station: 'grill', name: 'Mega Burger', model: 'burger', price: 20, bites: 5, fill: 0.09, sound: 'chew', crumbs: ['#e3a04a', '#7ac943', '#d2412a'], rarity: 'common', buff: 'strong' },
    { id: 'steak', station: 'grill', name: 'Astro Steak', model: 'steak', price: 60, bites: 6, fill: 0.08, sound: 'chew', crumbs: ['#7a3a22', '#f4ecd8'], rarity: 'rare', buff: 'strong' },
    { id: 'chicken', station: 'grill', name: 'Rocket Wings', model: 'chicken', price: 30, bites: 5, fill: 0.08, sound: 'crunch', crumbs: ['#c9773a', '#f4ecd8'], rarity: 'common', buff: 'stamina' },
    { id: 'wagyu', station: 'grill', name: 'Meteor Wagyu', model: 'wagyu', price: 220, bites: 6, fill: 0.07, sound: 'chew', crumbs: ['#8a3a26', '#ffd27a'], rarity: 'legendary', buff: 'golden' },
    { id: 'pasta', station: 'kitchen', name: 'Nebula Noodles', model: 'pasta', price: 20, bites: 5, fill: 0.08, sound: 'slurp', crumbs: ['#f1c75a', '#d2412a'], rarity: 'common', buff: 'stamina' },
    { id: 'curry', station: 'kitchen', name: 'Volcano Curry', model: 'curry', price: 45, bites: 5, fill: 0.09, sound: 'chew', crumbs: ['#e0812a', '#ffffff'], rarity: 'rare', buff: 'spicy' },
    { id: 'sushi', station: 'kitchen', name: 'Orbit Sushi', model: 'sushi', price: 90, bites: 6, fill: 0.05, sound: 'chew', crumbs: ['#ff8a6a', '#ffffff'], rarity: 'epic', buff: 'speed' },
    { id: 'lobster', station: 'kitchen', name: 'Cosmic Lobster', model: 'lobster', price: 180, bites: 6, fill: 0.06, sound: 'crunch', crumbs: ['#ff5a3a', '#ffe08a'], rarity: 'legendary', buff: 'golden' },
    { id: 'cookie', station: 'sweets', name: 'Comet Cookie', model: 'cookie', price: 10, bites: 3, fill: 0.05, sound: 'crunch', crumbs: ['#c98a4a', '#4a2a14'], rarity: 'common', buff: 'happy' },
    { id: 'cheesecake', station: 'sweets', name: 'Moon Cheesecake', model: 'cheesecake', price: 35, bites: 3, fill: 0.07, sound: 'creamy', crumbs: ['#fff3d6', '#e8434f'], rarity: 'rare', buff: 'happy' },
    { id: 'lavacake', station: 'sweets', name: 'Lava Planet Cake', model: 'lavacake', price: 70, bites: 4, fill: 0.08, sound: 'creamy', crumbs: ['#4a2414', '#ffffff'], rarity: 'epic', buff: 'spicy' },
    { id: 'sundae', station: 'sweets', name: 'Supernova Sundae', model: 'sundae', price: 130, bites: 5, fill: 0.08, sound: 'creamy', crumbs: ['#ffd6e8', '#ffffff', '#ff4a6a'], rarity: 'legendary', buff: 'cold' },
    // the soda fountain
    { id: 'cola', station: 'drinks', name: 'Rocket Soda', model: 'cola', price: 12, bites: 3, fill: 0.06, sound: 'fizzy', crumbs: ['#5a2a14'], rarity: 'common', buff: 'soda' },
    { id: 'water', station: 'drinks', name: 'Cool Water', model: 'juice', tint: '#bfe9ff', price: 5, bites: 3, fill: -0.12, sound: 'sip', crumbs: ['#bfe9ff'], rarity: 'common', buff: 'calm' },
    { id: 'smoothie', station: 'drinks', name: 'Space Smoothie', model: 'smoothie', price: 25, bites: 3, fill: 0.05, sound: 'slurp', crumbs: ['#c03a8a'], rarity: 'rare', buff: 'stamina' },
    { id: 'astro', station: 'drinks', name: 'Astronaut Food Pack', model: 'mocktail', price: 60, bites: 3, fill: 0.02, sound: 'fizzy', crumbs: ['#ff7a3a'], rarity: 'epic', buff: 'astro' },
  ],
  // Chef's Special: one dish a day (by date) at half price with the epic glow.
  special: { discount: 0.5 },
  // What a finished dish does (on top of the stomach): s = how long.
  buffs: {
    strong: { s: 40, gym: 1.5, toast: 'POWER MEAL! Training gains x1.5!' },
    stamina: { s: 0, stamina: 0.6, toast: 'Energy refilled! Back to the gym!' },
    speed: { s: 40, speed: 1.15, toast: 'Light and fast! You walk faster.' },
    spicy: { s: 15, speed: 1.1, fire: true, toast: 'SPICY! You breathe fire!' },
    golden: { s: 45, speed: 1.12, gym: 2, gold: true, toast: 'LEGENDARY! Golden sparkle + x2 training!' },
    happy: { s: 25, hearts: true, toast: 'Sweet! Hearts float around you.' },
    cold: { s: 12, speed: 0.9, frost: true, toast: 'BRAIN FREEZE! Brrr!' },
    soda: { s: 35, speed: 1.2, jump: 1.2, burps: true, toast: 'SUGAR RUSH! Faster... *BURP*' },
    calm: { s: 0, toast: 'Ahh, refreshing. Your tummy settles down.' },
    astro: { s: 240, astro: true, toast: 'Astronaut food! No space sickness in the rocket.' },
  },
}

// Training Room (gym.js). Each station is a timing game: tap (E / click / TRAIN) as the shrinking ring
// hits the target. Perfect = x2 and builds the combo; a miss breaks it. Reps cost stamina (food refills it).
export const GYM = {
  stamina: { max: 1, regen: 0.025, rep: 0.045, tired: 0.12, slow: 0.7 }, // per s / per rep; under `tired` = exhausted
  ring: { period: 1.05, perfect: 0.09, good: 0.2, speedUp: 0.03, minPeriod: 0.55 }, // s per ring, hit windows (fraction)
  strengthSpeed: 0.0015, // walk speed per strength level (capped)
  strengthCap: 0.15,
  burn: 0.012, // weight burned per rep
  comboCoins: 5, // every 10 combo
  levels: [0, 25, 75, 160, 300, 500, 800, 1200, 1800, 2600, 3600], // strength needed per level (title on the scanner)
  titles: ['Noodle Arms', 'Rookie', 'Cadet', 'Spacewalker', 'Iron Pilot', 'Rocket Lifter', 'Moon Crusher', 'Star Titan', 'Galaxy Hulk', 'Cosmic Legend', 'UNIVERSE BOSS'],
  stations: [
    { id: 'dumbbell', name: 'Dumbbells', verb: 'LIFT', x: 19.5, z: -7.8, price: 0, gain: 1, icon: '🏋️' },
    { id: 'treadmill', name: 'Treadmill', verb: 'RUN', x: 25.6, z: -7.8, price: 300, gain: 2, icon: '🏃', fling: 3 },
    { id: 'bag', name: 'Punching Bag', verb: 'PUNCH', x: 31.8, z: -7.8, price: 650, gain: 3, icon: '🥊' },
    { id: 'centrifuge', name: 'Centrifuge', verb: 'SPIN', x: 33.0, z: 4.4, price: 1200, gain: 5, icon: '🌀', dizzy: true },
    { id: 'gchair', name: 'G-Force Chair', verb: 'HOLD', x: 25.6, z: 4.6, price: 2000, gain: 7, icon: '💺' },
    { id: 'rocketmill', name: 'Rocket Engine Treadmill', verb: 'BOOST', x: 19.5, z: 2.6, price: 5000, gain: 12, icon: '🚀', legendary: true },
  ],
  scanner: { x: 38.6, z: -4.6 }, // body scanner + trophy wall on the east wall
  rival: { x: 39.0, z: -0.5, name: 'Brick', fee: 20, prize: 120, mash: 0.065, botBase: 0.55, botPerLevel: 0.06 }, // arm wrestling
}

// Daily quests (quests.js): 3 picked per day from the pool, coins on completion.
export const QUESTS = {
  perDay: 3,
  pool: [
    { id: 'bites30', text: 'Take 30 bites in the Canteen', stat: 'bites', goal: 30, coins: 60 },
    { id: 'dishes5', text: 'Finish 5 dishes', stat: 'dishes', goal: 5, coins: 70 },
    { id: 'legend1', text: 'Eat a LEGENDARY dish', stat: 'legendDishes', goal: 1, coins: 120 },
    { id: 'puke1', text: 'Eat until you throw up', stat: 'pukes', goal: 1, coins: 80 },
    { id: 'rocketPuke', text: 'Throw up in zero gravity', stat: 'rocketPukes', goal: 1, coins: 200 },
    { id: 'reps100', text: 'Do 100 reps in the Training Room', stat: 'reps', goal: 100, coins: 90 },
    { id: 'perfect20', text: 'Land 20 PERFECT reps', stat: 'perfects', goal: 20, coins: 80 },
    { id: 'combo15', text: 'Reach a 15x combo', stat: 'bestCombo', goal: 15, coins: 100, max: true },
    { id: 'contest', text: 'Win an eating contest', stat: 'contestWins', goal: 1, coins: 150 },
    { id: 'wrestle', text: 'Beat Brick at arm wrestling', stat: 'wrestleWins', goal: 1, coins: 150 },
    { id: 'launch2', text: 'Launch 2 rockets', stat: 'launches', goal: 2, coins: 120 },
    { id: 'slip3', text: 'Slip on 3 puddles', stat: 'slips', goal: 3, coins: 60 },
    { id: 'justMade', text: 'Board with under 10 s to spare', stat: 'justMade', goal: 1, coins: 150 },
  ],
}

// Last call (main.js lastCall): once boarding opens, the rocket leaves without you after `time` s.
// Boarding in the final `close` s = JUST MADE IT (slow motion, bonus). Missing it = a consolation prize.
export const LAST_CALL = { time: 90, alarm: 20, close: 10, bonus: 100, consolation: 25 }
