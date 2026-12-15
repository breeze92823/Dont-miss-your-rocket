// Every destination planet. The rocket's roulette picks one by rarity; the odds of the rarer tiers
// grow with how long you have played (total minutes in store.data.playMin) and how many trips you made.
// Each planet changes the rules: gravity (player.boost jump / fall), walk speed, weather particles,
// sky, ground and the set of props on its surface (spaceport/planet.js builds them from `features`).
//
// Fields: id, name, rarity, color / accent (ground + planet colours), sky [top, horizon], ground
// (surface style), radius (m, the little world you walk around), gravity (1 = home; jump height goes up
// as gravity goes down), speed (walk multiplier), weather (particle effect), features (props), hazard
// (optional gameplay twist), desc (the landing card line), coins (landing reward).

export const RARITIES = [
  { id: 'common', name: 'COMMON', color: '#c9d2e3', glow: '#ffffff', weight: 60 },
  { id: 'uncommon', name: 'UNCOMMON', color: '#5bff7a', glow: '#2fd14a', weight: 24 },
  { id: 'rare', name: 'RARE', color: '#4fb3ff', glow: '#1f7cff', weight: 10 },
  { id: 'epic', name: 'EPIC', color: '#c46bff', glow: '#9a2bff', weight: 4.5 },
  { id: 'legendary', name: 'LEGENDARY', color: '#ffd23d', glow: '#ff9a1a', weight: 1.2 },
  { id: 'mythic', name: 'MYTHIC', color: '#ff4f9a', glow: '#ff1f6b', weight: 0.3 },
]
export const rarityOf = (id) => RARITIES.find((r) => r.id === id) ?? RARITIES[0]

export const PLANETS = [
  // --- Common ---------------------------------------------------------------------------------------
  { id: 'featheria', name: 'Moon Featheria', rarity: 'common', color: '#e6e8f2', accent: '#6b6f80', sky: ['#05081a', '#4f7bd6'], ground: 'dust', radius: 110, gravity: 0.35, speed: 1, weather: 'motes', features: ['domes', 'solarPanels', 'rover', 'flag', 'dish', 'craters', 'boulders'], showEarth: true, desc: "Barely any gravity - you can't stop bouncing.", coins: 16 },
  { id: 'dusty', name: 'Dusty Rock', rarity: 'common', color: '#c98a5a', accent: '#8a4a2a', sky: ['#2a0f08', '#e08a5a'], ground: 'sand', radius: 120, gravity: 0.7, speed: 1, weather: 'sandstorm', features: ['craters', 'boulders', 'rover', 'mesas', 'flag'], desc: 'A dust storm never stops blowing here. Hold on to your hat!', coins: 15 },
  { id: 'pebble', name: 'Planet Pebble', rarity: 'common', color: '#9aa3ad', accent: '#5f6670', sky: ['#0b1020', '#7a90b8'], ground: 'rock', radius: 95, gravity: 0.85, speed: 1, weather: 'none', features: ['boulders', 'craters', 'dish', 'flag', 'rockStacks'], desc: 'Tiny and grey. Every rock here is a pet rock.', coins: 14 },
  { id: 'zappa', name: 'Planet Zappa', rarity: 'common', color: '#ffe36b', accent: '#ff9a1a', sky: ['#1a0b3a', '#ffcf5a'], ground: 'grass', radius: 115, gravity: 1, speed: 1.15, weather: 'lightning', features: ['teslaCoils', 'boulders', 'flag', 'domes'], hazard: 'zap', desc: 'Static in the air! Lightning strikes give you a speed buzz.', coins: 18 },
  { id: 'mossia', name: 'Mossia', rarity: 'common', color: '#6fcf4a', accent: '#2f8a2a', sky: ['#0d2a3a', '#9fe6ff'], ground: 'grass', radius: 120, gravity: 0.9, speed: 1, weather: 'rain', features: ['trees', 'mushrooms', 'pond', 'boulders', 'flag'], desc: 'Soft green moss everywhere and a gentle rain.', coins: 16 },
  // --- Uncommon -------------------------------------------------------------------------------------
  { id: 'frostbite', name: 'Frostbite', rarity: 'uncommon', color: '#dff4ff', accent: '#7fd0ff', sky: ['#081a3a', '#a9e4ff'], ground: 'snow', radius: 120, gravity: 0.8, speed: 1, weather: 'snow', features: ['iceSpikes', 'igloos', 'snowmen', 'pond', 'flag'], hazard: 'slippery', desc: 'Everything is frozen. The ground is SLIPPERY!', coins: 28 },
  { id: 'magmor', name: 'Magmor', rarity: 'uncommon', color: '#3a2a2a', accent: '#ff5a1a', sky: ['#1a0505', '#ff6a2a'], ground: 'lava', radius: 115, gravity: 1.1, speed: 1, weather: 'embers', features: ['volcanoes', 'lavaPools', 'boulders', 'flag'], hazard: 'lava', desc: 'Lava pools bounce you sky-high. Do NOT touch the orange stuff.', coins: 30 },
  { id: 'bubblon', name: 'Bubblon', rarity: 'uncommon', color: '#8af0ff', accent: '#ff7ad9', sky: ['#1a2a6a', '#bff6ff'], ground: 'jelly', radius: 105, gravity: 0.55, speed: 1, weather: 'bubbles', features: ['bubbleTrees', 'jellyBlobs', 'pond', 'flag'], hazard: 'bouncy', desc: 'A wobbly jelly world. The floor is a trampoline!', coins: 26 },
  { id: 'dunes', name: 'Sahrion', rarity: 'uncommon', color: '#f2c46a', accent: '#c8862a', sky: ['#3a1a5a', '#ffb070'], ground: 'sand', radius: 125, gravity: 0.95, speed: 0.9, weather: 'heat', features: ['pyramids', 'cacti', 'boulders', 'oasis', 'flag'], desc: 'Two suns and ancient pyramids. Who built them?', coins: 25 },
  { id: 'fungor', name: 'Fungor', rarity: 'uncommon', color: '#6a3a8a', accent: '#ff5ad0', sky: ['#120320', '#7a3aa8'], ground: 'grass', radius: 110, gravity: 0.8, speed: 1, weather: 'spores', features: ['giantMushrooms', 'mushrooms', 'glowPlants', 'flag'], hazard: 'bouncy', desc: 'Giant glowing mushrooms. Jump on the caps!', coins: 27 },
  // --- Rare -----------------------------------------------------------------------------------------
  { id: 'crystalis', name: 'Crystalis', rarity: 'rare', color: '#2a1a5a', accent: '#8a5aff', sky: ['#05021a', '#5a2aff'], ground: 'crystal', radius: 115, gravity: 0.6, speed: 1.1, weather: 'glitter', features: ['crystals', 'giantCrystals', 'floatingRocks', 'flag'], desc: 'The whole ground hums. Crystals taller than houses.', coins: 45 },
  { id: 'aquaria', name: 'Aquaria', rarity: 'rare', color: '#2a9ad6', accent: '#ffe08a', sky: ['#0a2a5a', '#8ae0ff'], ground: 'ocean', radius: 125, gravity: 0.9, speed: 1, weather: 'rain', features: ['islands', 'palmTrees', 'coral', 'lighthouse', 'flag'], hazard: 'swim', desc: 'An ocean planet. You can walk on the shallow water!', coins: 48 },
  { id: 'gloomhollow', name: 'Gloomhollow', rarity: 'rare', color: '#2a2f3a', accent: '#6aff8a', sky: ['#020305', '#1a2a2a'], ground: 'rock', radius: 110, gravity: 1, speed: 1, weather: 'fog', features: ['deadTrees', 'gravestones', 'glowPlants', 'boulders', 'flag'], hazard: 'dark', desc: 'Spooky fog and green glowing eyes in the dark...', coins: 46 },
  { id: 'cyberon', name: 'Cyberon', rarity: 'rare', color: '#1a1f2a', accent: '#22e8ff', sky: ['#05001a', '#ff2adc'], ground: 'metal', radius: 115, gravity: 1, speed: 1.3, weather: 'data', features: ['neonTowers', 'robots', 'boostPads', 'flag'], hazard: 'boost', desc: 'A robot city planet. Boost pads everywhere!', coins: 50 },
  // --- Epic -----------------------------------------------------------------------------------------
  { id: 'candyland', name: 'Sugar Star', rarity: 'epic', color: '#ffb3e0', accent: '#7ae0ff', sky: ['#ff7ac8', '#fff0a8'], ground: 'candy', radius: 110, gravity: 0.65, speed: 1.1, weather: 'sprinkles', features: ['candyCanes', 'lollipops', 'gumdrops', 'chocolateRiver', 'flag'], desc: 'Everything is candy. Yes, even the mountains.', coins: 80 },
  { id: 'stormara', name: 'Stormara', rarity: 'epic', color: '#4a5a7a', accent: '#ffe66b', sky: ['#0a0f1a', '#5a6a8a'], ground: 'rock', radius: 120, gravity: 0.75, speed: 1.1, weather: 'tornado', features: ['floatingRocks', 'teslaCoils', 'boulders', 'flag'], hazard: 'wind', desc: 'Wild winds push you around. Ride the tornado!', coins: 85 },
  { id: 'ringworld', name: 'Halo Prime', rarity: 'epic', color: '#e0d4ff', accent: '#ff9ad0', sky: ['#0a0520', '#9a7aff'], ground: 'crystal', radius: 105, gravity: 0.45, speed: 1, weather: 'aurora', features: ['ringArches', 'crystals', 'floatingRocks', 'domes', 'flag'], showRings: true, desc: 'Giant rings fill the sky and the aurora dances.', coins: 90 },
  // --- Legendary ------------------------------------------------------------------------------------
  { id: 'goldora', name: 'Goldora', rarity: 'legendary', color: '#ffd23d', accent: '#fff3a8', sky: ['#2a1a00', '#ffcf5a'], ground: 'gold', radius: 110, gravity: 0.7, speed: 1.15, weather: 'coins', features: ['goldPiles', 'giantCrystals', 'temple', 'flag'], hazard: 'coins', desc: 'A planet made of GOLD. Collect the falling coins!', coins: 250 },
  { id: 'nebulon', name: 'Nebulon', rarity: 'legendary', color: '#3a1a6a', accent: '#ff5ad0', sky: ['#05001a', '#ff3fd0'], ground: 'cloud', radius: 115, gravity: 0.3, speed: 1.1, weather: 'stars', features: ['cloudPuffs', 'floatingRocks', 'starShards', 'flag'], desc: 'You walk on nebula clouds. Almost floating!', coins: 220 },
  { id: 'dinora', name: 'Dinora', rarity: 'legendary', color: '#5aa83a', accent: '#c8782a', sky: ['#1a3a2a', '#ffd08a'], ground: 'grass', radius: 125, gravity: 1, speed: 1, weather: 'leaves', features: ['jungle', 'dinoBones', 'volcanoes', 'dinos', 'flag'], desc: 'A jungle planet where dinosaurs still roam!', coins: 240 },
  // --- Mythic ---------------------------------------------------------------------------------------
  { id: 'voidheart', name: 'Voidheart', rarity: 'mythic', color: '#0a0a14', accent: '#b05aff', sky: ['#000000', '#3a0a6a'], ground: 'void', radius: 100, gravity: 0.5, speed: 1.2, weather: 'blackhole', features: ['portals', 'floatingRocks', 'starShards', 'monolith', 'flag'], hazard: 'pull', desc: 'At the edge of a black hole. Everything drifts toward the centre...', coins: 600 },
  { id: 'prismara', name: 'Prismara', rarity: 'mythic', color: '#ffffff', accent: '#ff5ad0', sky: ['#1a0a3a', '#7affd8'], ground: 'rainbow', radius: 110, gravity: 0.55, speed: 1.25, weather: 'rainbow', features: ['rainbowArches', 'giantCrystals', 'unicornStatue', 'starShards', 'flag'], desc: 'The rarest planet in the galaxy. Pure rainbow light!', coins: 750 },
]

// Odds for a roll: the rarer tiers gain weight with play time (minutes) and trips taken.
export function rollPlanet(playMin = 0, trips = 0, rng = Math.random) {
  const boost = Math.min(4, 1 + playMin / 30 + trips * 0.15) // up to 4x the rare odds
  const weights = RARITIES.map((r, i) => r.weight * (i === 0 ? 1 / Math.sqrt(boost) : boost ** (i * 0.45)))
  let sum = weights.reduce((a, b) => a + b, 0)
  let x = rng() * sum
  let tier = RARITIES[0].id
  for (let i = 0; i < RARITIES.length; i++) {
    x -= weights[i]
    if (x <= 0) {
      tier = RARITIES[i].id
      break
    }
  }
  const pool = PLANETS.filter((p) => p.rarity === tier)
  return pool[Math.floor(rng() * pool.length)]
}
export const planetById = (id) => PLANETS.find((p) => p.id === id) ?? PLANETS[0]
