// ===== SKIN SYSTEM =====

const SKINS = {
  // ── Common ──────────────────────────────────────────────────────────────────
  aurora: {
    id: 'aurora', name: 'Aurora Drift', rarity: 'common',
    color: '#00ffff', emoji: '[[ring]]',
    description: '+10% monete',
    boost: { coins_mult: 1.10, gems_mult: 1.00, score_mult: 1.00, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#00ffff', '#0088ff'], count: 1, speed: 1.5, size: 3, decay: 0.04, spread: 4 }
  },
  solar_flare: {
    id: 'solar_flare', name: 'Solar Flare', rarity: 'common',
    color: '#ffff00', emoji: '[[aura]]',
    description: '+5% punti',
    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.05, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#ffff00', '#ffaa00'], count: 1, speed: 1.2, size: 3, decay: 0.04, spread: 4 }
  },
  ice_storm: {
    id: 'ice_storm', name: 'Ice Storm', rarity: 'common',
    color: '#aaddff', emoji: '[[snow]]',
    description: '+5% gemme',
    boost: { coins_mult: 1.00, gems_mult: 1.05, score_mult: 1.00, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#aaddff', '#ffffff'], count: 1, speed: 1.0, size: 2, decay: 0.035, spread: 5 }
  },
  toxic_drift: {
    id: 'toxic_drift', name: 'Toxic Drift', rarity: 'common',
    color: '#00ff88', emoji: '[[skull]]',
    description: '+5% monete',
    boost: { coins_mult: 1.05, gems_mult: 1.00, score_mult: 1.00, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#00ff88', '#44ff00'], count: 1, speed: 1.3, size: 3, decay: 0.04, spread: 4 }
  },

  // ── Rare ────────────────────────────────────────────────────────────────────
  phantom: {
    id: 'phantom', name: 'Phantom Eclipse', rarity: 'rare',
    color: '#aa00ff', emoji: '[[geode]]',
    description: '+15% monete',
    boost: { coins_mult: 1.15, gems_mult: 1.00, score_mult: 1.00, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#aa00ff', '#6600cc', '#dd88ff'], count: 2, speed: 1.8, size: 3, decay: 0.03, spread: 6 }
  },
  crimson_nova: {
    id: 'crimson_nova', name: 'Crimson Nova', rarity: 'rare',
    color: '#ff2244', emoji: '[[fire]]',
    description: '+10% punti',
    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.10, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#ff2244', '#ff6600', '#ffaa00'], count: 2, speed: 2.0, size: 3, decay: 0.03, spread: 5 }
  },
  nebula: {
    id: 'nebula', name: 'Nebula Ghost', rarity: 'rare',
    color: '#dd44ff', emoji: '[[moonNew]]',
    description: '+10% gemme',
    boost: { coins_mult: 1.00, gems_mult: 1.10, score_mult: 1.00, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#dd44ff', '#8800cc', '#ff88ff'], count: 2, speed: 1.5, size: 3, decay: 0.025, spread: 7 }
  },
  thunder: {
    id: 'thunder', name: 'Thunder Strike', rarity: 'rare',
    color: '#ffee00', emoji: '[[bolt]]',
    description: '+1 vita',
    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.00, extra_lives: 1, starting_shield: false },
    trail: { colors: ['#ffee00', '#ffffff', '#88ccff'], count: 2, speed: 2.5, size: 2, decay: 0.05, spread: 3 }
  },

  // ── Epic ────────────────────────────────────────────────────────────────────
  void_wraith: {
    id: 'void_wraith', name: 'Void Wraith', rarity: 'epic',
    color: '#8800ff', emoji: '[[skull]]',
    description: '+25% monete, +10% gemme',
    boost: { coins_mult: 1.25, gems_mult: 1.10, score_mult: 1.00, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#8800ff', '#440088', '#cc44ff', '#000000'], count: 3, speed: 2.0, size: 4, decay: 0.02, spread: 8 }
  },
  celestial: {
    id: 'celestial', name: 'Celestial Dragon', rarity: 'epic',
    color: '#ff4400', emoji: '[[fire]]',
    description: '+20% punti, +1 vita',
    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.20, extra_lives: 1, starting_shield: false },
    trail: { colors: ['#ff4400', '#ff8800', '#ffcc00', '#ffffff'], count: 3, speed: 2.2, size: 4, decay: 0.025, spread: 6 }
  },
  quantum_rift: {
    id: 'quantum_rift', name: 'Quantum Rift', rarity: 'epic',
    color: '#00ffcc', emoji: '[[recharge]]',
    description: '+15% monete/gemme, scudo iniziale',
    boost: { coins_mult: 1.15, gems_mult: 1.15, score_mult: 1.00, extra_lives: 0, starting_shield: true },
    trail: { colors: ['#00ffcc', '#0088ff', '#00ffff', '#88ffee'], count: 3, speed: 1.8, size: 4, decay: 0.02, spread: 9 }
  },

  // ── Legendary ───────────────────────────────────────────────────────────────
  galactic_overlord: {
    id: 'galactic_overlord', name: 'Galactic Overlord', rarity: 'legendary',
    color: '#ffaa00', emoji: '[[crown]]',
    description: '+30% monete/gemme, +25% punti, +2 vite',
    boost: { coins_mult: 1.30, gems_mult: 1.30, score_mult: 1.25, extra_lives: 2, starting_shield: false },
    trail: { colors: ['#ffaa00', '#ffdd44', '#ffffff', '#ffcc88', '#ff8800'], count: 4, speed: 2.5, size: 5, decay: 0.018, spread: 10 }
  },

  // ── Streak Exclusive (day 30 reward — NOT obtainable from crates) ──────────
  streak_inferno: {
    id: 'streak_inferno', name: 'Streak Inferno', rarity: 'legendary',
    color: '#ff6600', emoji: '[[fire]]',
    description: '+35% monete/gemme, +30% punti, +2 vite, scudo iniziale',
    streak_exclusive: true,
    boost: { coins_mult: 1.35, gems_mult: 1.35, score_mult: 1.30, extra_lives: 2, starting_shield: true },
    trail: { colors: ['#ff6600', '#ff2200', '#ffaa00', '#ffff44', '#ffffff'], count: 5, speed: 3.0, size: 5, decay: 0.015, spread: 10 }
  },

  // ── WELCOME 2027 · Winter Season ─────────────────────────────────────────────
  comet_sleigh: {
    id: 'comet_sleigh', name: 'Slitta Cometa', rarity: 'epic',
    color: '#ff3a4a', emoji: '[[meteor]]',
    description: '+15% monete, +10% punti',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027',
    boost: { coins_mult: 1.15, gems_mult: 1.00, score_mult: 1.10, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#ff3a4a', '#ffd23f', '#ffffff'], count: 3, speed: 2.2, size: 4, decay: 0.022, spread: 7 }
  },
  aurora_borealis: {
    id: 'aurora_borealis', name: 'Aurora Boreale', rarity: 'legendary',
    color: '#4cffb0', emoji: '[[planet]]',
    description: '+25% monete/gemme, scudo iniziale, +1 vita',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027',
    boost: { coins_mult: 1.25, gems_mult: 1.25, score_mult: 1.00, extra_lives: 1, starting_shield: true },
    trail: { colors: ['#4cffb0', '#46f0ff', '#b05aff', '#ffffff'], count: 4, speed: 2.2, size: 5, decay: 0.018, spread: 9 }
  },
  midnight: {
    id: 'midnight', name: 'Mezzanotte', rarity: 'epic',
    color: '#ffd23f', emoji: '[[burst]]',
    description: '+15% gemme, +15% punti',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027', unlock_label: '[[gift]] CALENDARIO 1 GEN',
    boost: { coins_mult: 1.00, gems_mult: 1.15, score_mult: 1.15, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#ffd23f', '#7a5aff', '#ffffff', '#ff6ad5'], count: 3, speed: 2.4, size: 4, decay: 0.02, spread: 8 }
  },
  space_reindeer: {
    id: 'space_reindeer', name: 'Renna Spaziale', rarity: 'legendary',
    color: '#c8873a', emoji: '[[antlers]]',
    description: '+30% monete, +20% gemme/punti, +1 vita',
    season_exclusive: true, season_tag: '[[snow]] WELCOME 2027', unlock_label: '[[antlers]] TUTTE LE MISSIONI',
    boost: { coins_mult: 1.30, gems_mult: 1.20, score_mult: 1.20, extra_lives: 1, starting_shield: false },
    trail: { colors: ['#c8873a', '#ff2a2a', '#ffe0b0'], count: 4, speed: 2.2, size: 5, decay: 0.018, spread: 9 }
  },
  north_star: {
    id: 'north_star', name: 'Stella Polare', rarity: 'legendary',
    color: '#bfe9ff', emoji: '[[star]]',
    description: '+25% punti, +1 vita, scudo iniziale',
    streak_exclusive: true, streak_tag: '14 Giorni · Inverno', unlock_label: '[[snow]] STREAK 14 GIORNI',
    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.25, extra_lives: 1, starting_shield: true },
    trail: { colors: ['#ffffff', '#bfe9ff', '#46f0ff'], count: 4, speed: 2.6, size: 4, decay: 0.018, spread: 8 }
  },

  // ── Campaign Auras (rewards of the Lunar Mission campaign) ────────────────────
  br_singularity: {
    id: 'br_singularity', name: 'SINGULARITY', rarity: 'legendary',
    color: '#111111', emoji: '[[ring]]',
    description: 'Aura nera con distorsione spaziale pulsante',
    campaign_exclusive: true,
    unlock_objective: 'Campagna: un prossimo capitolo',
    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.40, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#000000', '#330033', '#660066', '#220022', '#440044'], count: 6, speed: 1.0, size: 6, decay: 0.01, spread: 12 }
  },
  br_nova_crown: {
    id: 'br_nova_crown', name: 'NOVA CROWN', rarity: 'legendary',
    color: '#ffcc00', emoji: '[[crown]]',
    description: 'Aura dorata con esplosioni solari agli angoli',
    campaign_exclusive: true,
    unlock_objective: 'Campagna: un prossimo capitolo',
    boost: { coins_mult: 1.40, gems_mult: 1.40, score_mult: 1.00, extra_lives: 0, starting_shield: false },
    trail: { colors: ['#ffcc00', '#ffee44', '#ffffff', '#ffaa00', '#ff8800'], count: 6, speed: 2.8, size: 5, decay: 0.012, spread: 11 }
  },
  br_void_wraith: {
    id: 'br_void_wraith', name: 'VOID WRAITH', rarity: 'legendary',
    color: '#4400aa', emoji: '[[moonNew]]',
    description: 'Aura viola scuro con tentacoli d\'ombra animati',
    campaign_exclusive: true,
    unlock_objective: 'Campagna: un prossimo capitolo',
    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.35, extra_lives: 1, starting_shield: false },
    trail: { colors: ['#4400aa', '#220066', '#6600cc', '#aa00ff', '#000000'], count: 6, speed: 2.2, size: 5, decay: 0.015, spread: 10 }
  },
  br_binary_star: {
    id: 'br_binary_star', name: 'BINARY STAR', rarity: 'legendary',
    color: '#aaeeff', emoji: '[[star]]',
    description: 'Doppia aura bianca e azzurra che orbita il giocatore',
    campaign_exclusive: true,
    unlock_objective: 'Campagna: finale del Capitolo 1',
    boost: { coins_mult: 1.20, gems_mult: 1.20, score_mult: 1.20, extra_lives: 0, starting_shield: true },
    trail: { colors: ['#ffffff', '#aaeeff', '#66ccff', '#ffffff', '#aaddff'], count: 6, speed: 2.5, size: 4, decay: 0.013, spread: 9 }
  },
  br_eternal_nemesis: {
    id: 'br_eternal_nemesis', name: 'ETERNAL NEMESIS', rarity: 'legendary',
    color: '#ff0000', emoji: '[[skull]]',
    description: 'Aura rossa con frammenti di boss abbattuti che orbitano',
    campaign_exclusive: true,
    unlock_objective: 'Campagna: un prossimo capitolo',
    boost: { coins_mult: 1.30, gems_mult: 1.30, score_mult: 1.50, extra_lives: 2, starting_shield: true },
    trail: { colors: ['#ff0000', '#cc0000', '#ff4400', '#ff8800', '#660000'], count: 7, speed: 3.5, size: 6, decay: 0.010, spread: 13 }
  }
};

const SKIN_CRATE_DEFS = {
  stellar: {
    icon: '[[spark]]', svg: 'crate-stellar', name: 'CASSA STELLAR', costCoins: 200, costGems: 5,
    odds: [
      { cls: 'common',    label: 'COMUNE: 50%' },
      { cls: 'rare',      label: 'RARA: 35%' },
      { cls: 'epic',      label: 'EPICA: 12%' },
      { cls: 'legendary', label: 'LEGGENDARIA: 3%' }
    ]
  },
  nova: {
    icon: '[[meteor]]', svg: 'crate-nova', name: 'CASSA NOVA', costCoins: 1000, costGems: 20,
    odds: [
      { cls: 'common',    label: 'COMUNE: 15%' },
      { cls: 'rare',      label: 'RARA: 40%' },
      { cls: 'epic',      label: 'EPICA: 35%' },
      { cls: 'legendary', label: 'LEGGENDARIA: 10%' }
    ]
  }
};

function getEquippedSkinBoosts(skinId) {
  if (!skinId || skinId === 'default' || !SKINS[skinId]) {
    return { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.00, extra_lives: 0, starting_shield: false };
  }
  return SKINS[skinId].boost;
}

// Aura STARS (1-5, from duplicate copies): the trail grows with them —
// denser, wider and bigger, with a white sparkle at 5 stars. Looks only.
let SKIN_STARS = {};
function onProfileLoaded(profile) {
  if (profile && profile.skin_stars) SKIN_STARS = profile.skin_stars;
}
function skinStars(skinId) {
  return Math.max(1, Math.min(5, Number(SKIN_STARS[skinId]?.stars) || 1));
}

function getEquippedSkinTrail(skinId) {
  if (!skinId || skinId === 'default' || !SKINS[skinId]) return null;
  const t = SKINS[skinId].trail;
  if (!t) return null;
  const s = skinStars(skinId) - 1;
  if (!s) return t;
  return {
    ...t,
    count: t.count + (s >= 2 ? 1 : 0) + (s >= 4 ? 1 : 0),
    size: t.size * (1 + 0.12 * s),
    spread: t.spread * (1 + 0.15 * s),
    decay: t.decay * (1 - 0.05 * s),
    colors: s >= 4 ? [...t.colors, '#ffffff'] : t.colors
  };
}

// Flag-style skins paint vertical stripes around the ship instead of a flat tint
function getEquippedSkinStripes(skinId) {
  if (!skinId || skinId === 'default' || !SKINS[skinId]) return null;
  return SKINS[skinId].stripes || null;
}

// ── Ship visuals ──────────────────────────────────────────────────────────────
// Each aura now changes the actual ship: hull shape, palette, engine colour and
// an animated aura. Used in-game (ShipRenderer) and for the skin-card previews.
// Rarity shows: commons recolour the base hulls, legendaries get unique hulls
// and the most elaborate auras.
const SKIN_VISUALS = {
  aurora:            { hull: 'arrow',       primary: '#36e8ff', secondary: '#1660d8', accent: '#e0fbff', cockpit: '#c8f8ff', engine: '#36c8ff', aura: 'glow' },
  solar_flare:       { hull: 'arrow',       primary: '#ffe14a', secondary: '#d87a12', accent: '#fff6c8', cockpit: '#fff1a8', engine: '#ffb020', aura: 'glow' },
  ice_storm:         { hull: 'dart',        primary: '#d8f0ff', secondary: '#5a9ad8', accent: '#ffffff', cockpit: '#a8e0ff', engine: '#a8e8ff', aura: 'sparkle', auraColor: '#ffffff', auraColor2: '#a8ddff' },
  toxic_drift:       { hull: 'dart',        primary: '#5aff9a', secondary: '#128a3a', accent: '#d8ffe8', cockpit: '#c8ffd8', engine: '#44ff66', aura: 'glow' },

  phantom:           { hull: 'phantom',     primary: '#b86aff', secondary: '#4a128a', accent: '#f0d8ff', cockpit: '#e0c0ff', engine: '#c044ff', aura: 'ring' },
  crimson_nova:      { hull: 'interceptor', primary: '#ff4a5a', secondary: '#8a0a1a', accent: '#ffd8d8', cockpit: '#ffc0c8', engine: '#ff5533', aura: 'ring', auraColor: '#ffb84a', auraColor2: '#fff0b4' },
  nebula:            { hull: 'manta',       primary: '#ff7ae0', secondary: '#5a2ab8', accent: '#ffe0f8', cockpit: '#f8d0ff', engine: '#ff66dd', aura: 'sparkle', auraColor: '#ff99ee', auraColor2: '#aa88ff' },
  thunder:           { hull: 'interceptor', primary: '#fff36a', secondary: '#3a4ad8', accent: '#ffffff', cockpit: '#e8f0ff', engine: '#88ccff', aura: 'sparkle', auraColor: '#ffee00', auraColor2: '#88ccff' },

  void_wraith:       { hull: 'phantom',     primary: '#7a2aff', secondary: '#1a0640', accent: '#d0a8ff', cockpit: '#b088ff', engine: '#aa44ff', aura: 'void', auraColor: '#cc44ff' },
  celestial:         { hull: 'dragon',      primary: '#ff6a1a', secondary: '#8a1a00', accent: '#ffe08a', cockpit: '#ffe8a8', engine: '#ffaa00', aura: 'flame', auraColor: '#d98a1e', auraColor2: '#ffcc3a' },
  quantum_rift:      { hull: 'manta',       primary: '#22ffd0', secondary: '#0a4a8a', accent: '#d8fff8', cockpit: '#b8fff0', engine: '#00ffee', aura: 'orbit', auraColor: '#00ffcc', auraColor2: '#0088ff', orbitCount: 4 },
  galactic_overlord: { hull: 'crown',       primary: '#ffc23a', secondary: '#8a4a00', accent: '#ffffff', cockpit: '#fff0b8', engine: '#ffaa22', aura: 'orbit', auraColor: '#ffcc33', auraColor2: '#ffffff', orbitCount: 5 },


  streak_inferno:    { hull: 'dragon',      primary: '#ff5a00', secondary: '#6a0a00', accent: '#ffff66', cockpit: '#ffe066', engine: '#ff8800', aura: 'flame', auraColor: '#c9761a', auraColor2: '#ffdd4a' },

  comet_sleigh:      { hull: 'interceptor', primary: '#ff3a4a', secondary: '#7a0a14', accent: '#ffffff', cockpit: '#ffe0c0', engine: '#ffd23f', aura: 'comet', auraColor: '#ffd23f', auraColor2: '#ff8a5a' },
  aurora_borealis:   { hull: 'manta',       primary: '#2ae8a0', secondary: '#123a6a', accent: '#e0fff4', cockpit: '#b8ffe8', engine: '#46f0ff', aura: 'aurora', auraColor: '#4cffb0', auraColor2: '#b05aff' },
  midnight:          { hull: 'arrow',       primary: '#2a2a7a', secondary: '#0a0a2a', accent: '#ffd23f', cockpit: '#ffe89a', engine: '#ffd23f', aura: 'sparkle', auraColor: '#ffd23f', auraColor2: '#ff6ad5' },
  space_reindeer:    { hull: 'dragon',      primary: '#b8742e', secondary: '#4a2a0a', accent: '#ffe0b0', cockpit: '#ffd8a0', engine: '#ff3a2a', aura: 'snow', auraColor: '#ff3a2a', auraColor2: '#ffffff' },
  north_star:        { hull: 'crown',       primary: '#e8f6ff', secondary: '#4a7ab8', accent: '#ffffff', cockpit: '#c8eeff', engine: '#bfe9ff', aura: 'star', auraColor: '#ffffff', auraColor2: '#46f0ff' },

  br_singularity:    { hull: 'phantom',     primary: '#3a3a44', secondary: '#0a0a10', accent: '#cc66ff', cockpit: '#a066ff', engine: '#aa33ff', aura: 'void', auraColor: '#aa33ff' },
  br_nova_crown:     { hull: 'crown',       primary: '#ffe04a', secondary: '#a36a00', accent: '#ffffff', cockpit: '#fff8c8', engine: '#ffee66', aura: 'flame', auraColor: '#ffcc00', auraColor2: '#ffffff' },
  br_void_wraith:    { hull: 'manta',       primary: '#5a22c8', secondary: '#12002a', accent: '#c088ff', cockpit: '#9a66ff', engine: '#7a22ff', aura: 'void', auraColor: '#7a22ff' },
  br_binary_star:    { hull: 'dart',        primary: '#f0faff', secondary: '#5aaad8', accent: '#ffffff', cockpit: '#c8eeff', engine: '#aaeeff', aura: 'binary', auraColor: '#ffffff', auraColor2: '#66ccff' },
  br_eternal_nemesis:{ hull: 'dragon',      primary: '#ff1a1a', secondary: '#3a0000', accent: '#ffaa66', cockpit: '#ff8866', engine: '#ff2200', aura: 'orbit', auraColor: '#ffb02e', auraColor2: '#fff0b4', orbitCount: 6 }
};

function getSkinVisual(skinId) {
  if (!skinId || skinId === 'default') return null;
  return SKIN_VISUALS[skinId] || null;
}
