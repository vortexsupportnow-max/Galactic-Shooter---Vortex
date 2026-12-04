const express = require('express');
const bcrypt = require('bcryptjs');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');
const { generateRecoveryCode, hashRecoveryCode } = require('../lib/recoveryCode');
const userLock = require('../middleware/userLock');
const { startRun, consumeRun } = require('../lib/runSession');
const S = require('../lib/season');
const C = require('../lib/campaign');

const router = express.Router();

const CRATE_TYPES = {
  mystery: {
    cost: 10,
    abilitiesCount: 1,
    pool: [
      ...Array(50).fill('common'),
      ...Array(30).fill('rare'),
      ...Array(15).fill('epic'),
      ...Array(5).fill('legendary')
    ]
  },
  galactic: {
    cost: 50,
    abilitiesCount: 2,
    pool: [
      ...Array(20).fill('common'),
      ...Array(40).fill('rare'),
      ...Array(30).fill('epic'),
      ...Array(10).fill('legendary')
    ]
  },
  void: {
    cost: 150,
    abilitiesCount: 3,
    pool: [
      ...Array(10).fill('rare'),
      ...Array(50).fill('epic'),
      ...Array(40).fill('legendary')
    ]
  }
};

const ABILITIES_BY_RARITY = {
  common: ['shield', 'speed_boost', 'triple_shot', 'frag_bomb', 'rapid_fire', 'heal', 'spread_shot', 'homing'],
  rare: ['laser', 'magnetic_field', 'clone', 'time_slow', 'piercing', 'ricochet', 'overcharge', 'drone'],
  epic: ['black_hole', 'emp', 'rain_of_fire', 'chain_lightning', 'vortex', 'gravity_well', 'turret', 'freeze'],
  legendary: ['god_mode', 'nuke', 'time_warp', 'phoenix', 'singularity', 'storm']
};

const WHEEL_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const WHEEL_REWARDS = [
  { id: 'coins', kind: 'coins', amount: 750, weight: 28, title: 'COINS', description: '🪙 +750 COINS' },
  { id: 'gems', kind: 'gems', amount: 25, weight: 22, title: 'GEMS', description: '💎 +25 GEMS' },
  { id: 'ability_common', kind: 'ability', rarity: 'common', weight: 16, title: 'COMMON ABILITY', description: 'Unlock or upgrade a COMMON ability' },
  { id: 'ability_rare', kind: 'ability', rarity: 'rare', weight: 12, title: 'RARE ABILITY', description: 'Unlock or upgrade a RARE ability' },
  { id: 'ability_epic', kind: 'ability', rarity: 'epic', weight: 8, title: 'EPIC ABILITY', description: 'Unlock or upgrade an EPIC ability' },
  { id: 'ability_legendary', kind: 'ability', rarity: 'legendary', weight: 4, title: 'LEGENDARY ABILITY', description: 'Unlock or upgrade a LEGENDARY ability' },
  { id: 'crate_mystery', kind: 'crate', crateType: 'mystery', weight: 7, title: 'MYSTERY CRATE', description: '📦 Free 10-gem crate' },
  { id: 'crate_void', kind: 'crate', crateType: 'void', weight: 3, title: 'VOID CRATE', description: '🕳️ Free 150-gem crate' }
];
const MAXED_ABILITY_COMPENSATION = { common: 1000, rare: 2500, epic: 6000, legendary: 15000 };

// ── Skin system ───────────────────────────────────────────────────────────────

const SKINS = {
  aurora:            { id: 'aurora',            name: 'Aurora Drift',      rarity: 'common',    boost: { coins_mult: 1.10, gems_mult: 1.00, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  solar_flare:       { id: 'solar_flare',        name: 'Solar Flare',       rarity: 'common',    boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.05, extra_lives: 0, starting_shield: false } },
  ice_storm:         { id: 'ice_storm',          name: 'Ice Storm',         rarity: 'common',    boost: { coins_mult: 1.00, gems_mult: 1.05, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  toxic_drift:       { id: 'toxic_drift',        name: 'Toxic Drift',       rarity: 'common',    boost: { coins_mult: 1.05, gems_mult: 1.00, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  phantom:           { id: 'phantom',            name: 'Phantom Eclipse',   rarity: 'rare',      boost: { coins_mult: 1.15, gems_mult: 1.00, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  crimson_nova:      { id: 'crimson_nova',       name: 'Crimson Nova',      rarity: 'rare',      boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.10, extra_lives: 0, starting_shield: false } },
  nebula:            { id: 'nebula',             name: 'Nebula Ghost',      rarity: 'rare',      boost: { coins_mult: 1.00, gems_mult: 1.10, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  thunder:           { id: 'thunder',            name: 'Thunder Strike',    rarity: 'rare',      boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.00, extra_lives: 1, starting_shield: false } },
  void_wraith:       { id: 'void_wraith',        name: 'Void Wraith',       rarity: 'epic',      boost: { coins_mult: 1.25, gems_mult: 1.10, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  celestial:         { id: 'celestial',          name: 'Celestial Dragon',  rarity: 'epic',      boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.20, extra_lives: 1, starting_shield: false } },
  quantum_rift:      { id: 'quantum_rift',       name: 'Quantum Rift',      rarity: 'epic',      boost: { coins_mult: 1.15, gems_mult: 1.15, score_mult: 1.00, extra_lives: 0, starting_shield: true  } },
  galactic_overlord: { id: 'galactic_overlord',  name: 'Galactic Overlord', rarity: 'legendary', boost: { coins_mult: 1.30, gems_mult: 1.30, score_mult: 1.25, extra_lives: 2, starting_shield: false } },
  // Japan Season (pass-exclusive — Season 1, archived)
  rising_sun:        { id: 'rising_sun',         name: 'Rising Sun',        rarity: 'epic',      season_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.10, score_mult: 1.20, extra_lives: 0, starting_shield: false } },
  torii_gate:        { id: 'torii_gate',         name: 'Torii Gate',        rarity: 'legendary', season_exclusive: true, boost: { coins_mult: 1.25, gems_mult: 1.25, score_mult: 1.00, extra_lives: 1, starting_shield: true  } },
  // Italia Season (pass-exclusive — Season 2)
  tricolore:         { id: 'tricolore',          name: 'Tricolore',         rarity: 'epic',      season_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.10, score_mult: 1.20, extra_lives: 0, starting_shield: false } },
  colosseo:          { id: 'colosseo',           name: 'Colosseo',          rarity: 'legendary', season_exclusive: true, boost: { coins_mult: 1.25, gems_mult: 1.25, score_mult: 1.00, extra_lives: 1, starting_shield: true  } },
  // Streak-exclusive (day 30 reward — NOT obtainable from crates)
  streak_inferno:    { id: 'streak_inferno',     name: 'Streak Inferno',    rarity: 'legendary', streak_exclusive: true, boost: { coins_mult: 1.35, gems_mult: 1.35, score_mult: 1.30, extra_lives: 2, starting_shield: true  } },
  // Boss Rush Exclusive auras
  br_singularity:    { id: 'br_singularity',     name: 'SINGULARITY',       rarity: 'legendary', boss_rush_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.40, extra_lives: 0, starting_shield: false } },
  br_nova_crown:     { id: 'br_nova_crown',      name: 'NOVA CROWN',        rarity: 'legendary', boss_rush_exclusive: true, boost: { coins_mult: 1.40, gems_mult: 1.40, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  br_void_wraith:    { id: 'br_void_wraith',     name: 'VOID WRAITH',       rarity: 'legendary', boss_rush_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.35, extra_lives: 1, starting_shield: false } },
  br_binary_star:    { id: 'br_binary_star',     name: 'BINARY STAR',       rarity: 'legendary', boss_rush_exclusive: true, boost: { coins_mult: 1.20, gems_mult: 1.20, score_mult: 1.20, extra_lives: 0, starting_shield: true  } },
  br_eternal_nemesis:{ id: 'br_eternal_nemesis', name: 'ETERNAL NEMESIS',   rarity: 'legendary', boss_rush_exclusive: true, boost: { coins_mult: 1.30, gems_mult: 1.30, score_mult: 1.50, extra_lives: 2, starting_shield: true  } },
  // WELCOME 2027 · Winter Season (pass, calendar, missions and streak — see lib/season.js)
  ...S.SEASON_SKINS
};

const SKINS_BY_RARITY = {
  common:    ['aurora', 'solar_flare', 'ice_storm', 'toxic_drift'],
  rare:      ['phantom', 'crimson_nova', 'nebula', 'thunder'],
  epic:      ['void_wraith', 'celestial', 'quantum_rift'],
  legendary: ['galactic_overlord']
  // Note: season skins (rising_sun, torii_gate, tricolore, colosseo) are excluded — pass-exclusive only
};

const SKIN_CRATE_TYPES = {
  stellar: {
    costCoins: 200, costGems: 5,
    pool: [...Array(50).fill('common'), ...Array(35).fill('rare'), ...Array(12).fill('epic'), ...Array(3).fill('legendary')]
  },
  nova: {
    costCoins: 1000, costGems: 20,
    pool: [...Array(15).fill('common'), ...Array(40).fill('rare'), ...Array(35).fill('epic'), ...Array(10).fill('legendary')]
  }
};

// ── Season-exclusive content (pass-only abilities/skins) ──────────────────────
// These IDs exist in the game but are NOT in the regular ABILITIES_BY_RARITY crate pools.
const SEASON_EXCLUSIVE_ABILITIES = ['bushido_blade', 'sakura_storm', 'pesto_genovese', 'pizza_gigante', ...Object.keys(S.SEASON_ABILITIES)];
const SEASON_EXCLUSIVE_SKINS     = ['rising_sun', 'torii_gate', 'tricolore', 'colosseo', 'comet_sleigh', 'aurora_borealis', 'midnight', 'space_reindeer'];
const STREAK_EXCLUSIVE_SKINS     = ['streak_inferno', 'north_star'];
const ABILITY_RARITY_OVERRIDES = {
  bushido_blade: 'rare',
  sakura_storm: 'epic',
  pesto_genovese: 'rare',
  pizza_gigante: 'epic',
  ...S.SEASON_ABILITIES
};

// Every ability a user can legitimately own — used to reject made-up ids.
const KNOWN_ABILITY_IDS = new Set([
  ...Object.values(ABILITIES_BY_RARITY).flat(),
  ...SEASON_EXCLUSIVE_ABILITIES
]);

function getAbilityRarity(abilityId) {
  if (ABILITY_RARITY_OVERRIDES[abilityId]) return ABILITY_RARITY_OVERRIDES[abilityId];
  for (const [rarity, ids] of Object.entries(ABILITIES_BY_RARITY)) {
    if (ids.includes(abilityId)) return rarity;
  }
  return 'common';
}

// ── Daily Login Streak ────────────────────────────────────────────────────────
// Rewards for specific streak days. Days not listed give a default small coins reward.
const STREAK_REWARDS = [
  { day: 1,  type: 'coins',   amount: 100 },
  { day: 2,  type: 'coins',   amount: 150 },
  { day: 3,  type: 'coins',   amount: 200 },
  { day: 4,  type: 'ability', rarity: 'common' },
  { day: 5,  type: 'coins',   amount: 350 },
  { day: 6,  type: 'coins',   amount: 500 },
  { day: 7,  type: 'gems',    amount: 5 },
  { day: 8,  type: 'coins',   amount: 300 },
  { day: 9,  type: 'coins',   amount: 400 },
  { day: 10, type: 'ability', rarity: 'rare' },
  { day: 11, type: 'coins',   amount: 500 },
  { day: 12, type: 'gems',    amount: 5 },
  { day: 13, type: 'coins',   amount: 600 },
  { day: 14, type: 'gems',    amount: 10 },
  { day: 15, type: 'ability', rarity: 'rare' },
  { day: 16, type: 'coins',   amount: 750 },
  { day: 17, type: 'coins',   amount: 800 },
  { day: 18, type: 'gems',    amount: 10 },
  { day: 19, type: 'coins',   amount: 900 },
  { day: 20, type: 'ability', rarity: 'epic' },
  { day: 21, type: 'gems',    amount: 15 },
  { day: 22, type: 'coins',   amount: 1200 },
  { day: 23, type: 'coins',   amount: 1500 },
  { day: 24, type: 'ability', rarity: 'epic' },
  { day: 25, type: 'gems',    amount: 20 },
  { day: 26, type: 'coins',   amount: 2000 },
  { day: 27, type: 'ability', rarity: 'legendary' },
  { day: 28, type: 'gems',    amount: 25 },
  { day: 29, type: 'coins',   amount: 3000 },
  { day: 30, type: 'skin',    skinId: 'streak_inferno' }
];
const CLAIM_ALL_MISSIONS_LOCKS = new Set();
const CLAIM_MISSION_LOCKS = new Set();

// ── Season Pass ───────────────────────────────────────────────────────────────

// Season 3 — WELCOME 2027 · Winter Season. All of its data (dates, missions,
// tiers, advent calendar, 14-day streak) lives in lib/season.js. Older seasons
// (japan_s1, italy_s2) are archived: what players claimed stays owned.
const SEASON_ID = S.SEASON.id;
const SEASON_MISSIONS = S.MISSIONS;
const PASS_TIERS = S.PASS_TIERS;

// ── Submitted-run validation ──────────────────────────────────────────────────
// The run itself is simulated on the client, so the numbers below arrive from an
// untrusted source. We can't recompute them server-side, but we can refuse values
// that no real run could produce: that keeps forged submissions out of the
// leaderboard and caps how much currency a tampered client can mint.

const MAX_WAVE = 1000;
const MAX_ABILITIES_USED = 500;
// Headroom over a perfect run: ~50 enemies/wave at ×10 chain during Overdrive,
// a full medal chain, perfect-wave and boss bonuses, with a ×1.5 skin.
const MAX_SCORE_PER_WAVE = 2000000;
// Formation + reinforcements + splitter fragments on the busiest waves.
const MAX_ENEMIES_PER_WAVE = 90;

function toCount(value, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.floor(n);
}

// Returns { ok: true, stats } or { ok: false, error }
function validateRunStats(body) {
  const raw = body || {};

  const score = Number(raw.score);
  const wave = Number(raw.wave);
  if (!Number.isFinite(score) || !Number.isFinite(wave)) {
    return { ok: false, error: 'Invalid run data' };
  }
  if (score < 0 || wave < 1 || wave > MAX_WAVE) {
    return { ok: false, error: 'Invalid run data' };
  }

  const stats = {
    score: Math.floor(score),
    wave: Math.floor(wave),
    enemiesKilled: toCount(raw.enemiesKilled),
    gemsCollected: toCount(raw.gemsCollected),
    abilitiesUsed: toCount(raw.abilitiesUsed)
  };

  if (stats.score > stats.wave * MAX_SCORE_PER_WAVE) {
    return { ok: false, error: 'Run rejected: implausible score' };
  }
  if (stats.enemiesKilled > stats.wave * MAX_ENEMIES_PER_WAVE + 100) {
    return { ok: false, error: 'Run rejected: implausible kill count' };
  }
  // Gems drop from kills (plus a few from bosses/milestones), never out of nowhere.
  if (stats.gemsCollected > stats.enemiesKilled + 50) {
    return { ok: false, error: 'Run rejected: implausible gem count' };
  }
  if (stats.abilitiesUsed > MAX_ABILITIES_USED) {
    stats.abilitiesUsed = MAX_ABILITIES_USED;
  }

  // Run-detail stats only feed achievements, so an implausible value is dropped
  // (treated as 0) instead of rejecting a run that is otherwise fine.
  const bosses = Math.floor(stats.wave / 5);
  const within = (value, max) => (value <= max ? value : 0);
  stats.maxChain = within(toCount(raw.maxChain), stats.enemiesKilled * 3 + bosses * 10);
  stats.perfectWaves = within(toCount(raw.perfectWaves), stats.wave);
  stats.grazes = within(toCount(raw.grazes), stats.wave * 500);
  stats.medals = within(toCount(raw.medals), stats.enemiesKilled + bosses * 6);
  stats.weaponMax = raw.weaponMax === true && stats.enemiesKilled >= 30;
  // A boss every 5 waves; at most one per boss wave reached can die in FURIA.
  stats.furyKills = within(toCount(raw.furyKills), bosses);
  // Campaign tasks: ship parts drop from bosses (one each) and rarely from
  // elites; boss kills must be known boss ids, at most one per boss wave.
  stats.parts = within(toCount(raw.parts), bosses + Math.ceil(stats.wave / 2));
  const bossKills = Array.isArray(raw.bossKills) ? raw.bossKills.filter(id => typeof id === 'string' && C.BOSS_IDS.includes(id)) : [];
  stats.bossKills = bossKills.length <= bosses ? bossKills : [];

  return { ok: true, stats };
}

const getCurrentSeasonWeek = () => S.getSeasonWeek();
const isSeasonActive = () => S.isSeasonActive();

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// While the winter season runs, the daily streak is the season's 14-day one;
// the classic 30-day streak is paused and picks up again afterwards.
const STREAK_USER_COLUMNS = 'streak_current, streak_last_claim, season_streak, season_streak_last, season_streak_life_used, season_streak_cycles';

function seasonStreakOf(u) {
  return {
    day: u.season_streak || 0,
    last: u.season_streak_last || null,
    lifeUsed: !!u.season_streak_life_used,
    cycles: u.season_streak_cycles || 0
  };
}

// Days between two classic-streak claims, not counting the season's days.
function classicStreakGap(last, today) {
  let gap = S.dayDiff(last, today);
  const from = S.romeDay(S.SEASON.start.getTime());
  const to = S.romeDay(S.SEASON.end.getTime());
  if (last < from && today > to) gap -= S.dayDiff(from, to) + 1;
  return gap;
}

function getStreakStatus(u) {
  if (S.isSeasonActive()) {
    const st = S.streakStatus(seasonStreakOf(u));
    const described = list => list && list.map(r => ({ ...r, description: describeReward(r) }));
    return {
      ...st,
      nextRewards: described(st.nextRewards),
      allRewards: st.allRewards.map(d => ({ ...d, rewards: described(d.rewards) }))
    };
  }
  return classicStreakStatus(u.streak_current || 0, u.streak_last_claim);
}

function classicStreakStatus(streakCurrent, lastClaim) {
  const today = new Date(S.clock.now()).toISOString().slice(0, 10); // YYYY-MM-DD
  const canClaim = lastClaim !== today;
  const nextDay = streakCurrent + 1;
  // Find reward for next claim day (capped at 30, then cycles)
  const rewardDay = ((nextDay - 1) % 30) + 1;
  const reward = STREAK_REWARDS.find(r => r.day === rewardDay) || { type: 'coins', amount: 100 };
  return {
    mode: 'classic30',
    current: streakCurrent,
    canClaim,
    nextDay,
    rewardDay,
    nextReward: reward,
    allRewards: STREAK_REWARDS
  };
}

function getWheelAvailability(lastSpinAt) {
  if (!lastSpinAt) {
    return { canSpin: true, nextSpinAt: null, remainingMs: 0 };
  }

  const nextSpinAt = new Date(new Date(lastSpinAt).getTime() + WHEEL_COOLDOWN_MS);
  const remainingMs = nextSpinAt.getTime() - Date.now();

  return {
    canSpin: remainingMs <= 0,
    nextSpinAt: nextSpinAt.toISOString(),
    remainingMs: Math.max(0, remainingMs)
  };
}

function pickWheelReward() {
  const totalWeight = WHEEL_REWARDS.reduce((sum, reward) => sum + reward.weight, 0);
  let roll = Math.random() * totalWeight;

  for (const reward of WHEEL_REWARDS) {
    roll -= reward.weight;
    if (roll <= 0) return reward;
  }

  return WHEEL_REWARDS[0];
}

async function grantAbilityReward(supabase, userId, rarity) {
  const abilityId = pickRandom(ABILITIES_BY_RARITY[rarity] || ABILITIES_BY_RARITY.common);
  const { data: existing, error: existingErr } = await supabase
    .from('user_abilities')
    .select('level')
    .eq('user_id', userId)
    .eq('ability_id', abilityId)
    .maybeSingle();

  if (existingErr) throw new Error(existingErr.message);

  if (!existing) {
    const { error: insertErr } = await supabase.from('user_abilities').insert({ user_id: userId, ability_id: abilityId, level: 1 });
    if (insertErr) throw new Error(insertErr.message);
    return {
      abilityId,
      rarity,
      level: 1,
      alreadyOwned: false,
      maxedOut: false,
      title: `${rarity.toUpperCase()} ABILITY`,
      description: `Unlocked ${abilityId.replace(/_/g, ' ').toUpperCase()} (LV 1)`
    };
  }

  if (existing.level < 10) {
    const { error: updateErr } = await supabase
      .from('user_abilities')
      .update({ level: existing.level + 1 })
      .eq('user_id', userId)
      .eq('ability_id', abilityId);
    if (updateErr) throw new Error(updateErr.message);

    return {
      abilityId,
      rarity,
      level: existing.level + 1,
      alreadyOwned: true,
      maxedOut: false,
      title: `${rarity.toUpperCase()} ABILITY`,
      description: `${abilityId.replace(/_/g, ' ').toUpperCase()} upgraded to LV ${existing.level + 1}`
    };
  }

  const compensation = MAXED_ABILITY_COMPENSATION[rarity] || 1000;
  return {
    abilityId,
    rarity,
    level: existing.level,
    alreadyOwned: true,
    maxedOut: true,
    coinsCompensation: compensation,
    title: `${rarity.toUpperCase()} ABILITY`,
    description: `${abilityId.replace(/_/g, ' ').toUpperCase()} is MAX — converted into 🪙 ${compensation}`
  };
}

// Dates and state of the running season, shared by /profile and /season-pass.
// server_now lets the client time countdowns without trusting its own clock.
function seasonMeta() {
  const now = S.clock.now();
  return {
    season_id: SEASON_ID,
    season_name: S.SEASON.name,
    season_subtitle: S.SEASON.subtitle,
    season_number: S.SEASON.number,
    season_start: S.SEASON.start.toISOString(),
    season_end: S.SEASON.end.toISOString(),
    part2_at: S.SEASON.part2.toISOString(),
    new_year_at: S.SEASON.newYear.toISOString(),
    server_now: new Date(now).toISOString(),
    started: S.isSeasonStarted(now),
    active: S.isSeasonActive(now),
    part2: S.isPart2(now),
    current_week: S.getSeasonWeek(now),
    max_pulsar: S.PASS_MAX_PULSAR
  };
}

// ── Season rewards ────────────────────────────────────────────────────────────
// One granter for pass tiers, advent boxes, the 14-day streak and event gifts.
// Reward shapes (lib/season.js): coins/gems/spins/tokens {amount},
// crate {crateType, amount}, ability {abilityId}, skin {skinId}, badge {badgeId}.
// Callers hold the per-user lock, so read-modify-write on the user row is safe.

const FREE_CRATE_COLUMNS = { mystery: 'free_mystery_crates', void: 'free_void_crates' };
const DUPLICATE_SKIN_COINS = { common: 500, rare: 1500, epic: 5000, legendary: 20000 };
const SEASON_ABILITY_NAMES = {
  snowball: 'PALLA DI NEVE COSMICA',
  orbit_garland: 'GHIRLANDA ORBITALE',
  midnight_fireworks: 'FUOCHI DI MEZZANOTTE',
  stellar_toast: 'BRINDISI STELLARE'
};
const abilityLabel = id => SEASON_ABILITY_NAMES[id] || id.replace(/_/g, ' ').toUpperCase();
const thousands = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function describeReward(r) {
  const n = r.amount;
  switch (r.type) {
    case 'coins':   return `🪙 +${thousands(n)} MONETE`;
    case 'gems':    return `💎 +${thousands(n)} GEMME`;
    case 'crate':   return `📦 ${n}× CASSA ${r.crateType === 'void' ? 'VOID' : 'MYSTERY'}`;
    case 'spins':   return `🎡 +${n} ${n === 1 ? 'GIRO' : 'GIRI'} RUOTA`;
    case 'tokens':  return `⬆️ +${n} ${n === 1 ? 'GETTONE' : 'GETTONI'} POTENZIAMENTO`;
    case 'ability': return `✨ ABILITÀ: ${abilityLabel(r.abilityId)}`;
    case 'skin':    return `🌟 AURA: ${(SKINS[r.skinId]?.name || r.skinId).toUpperCase()}`;
    case 'badge':   return `🏅 BADGE: ${S.BADGES[r.badgeId]?.label || r.badgeId}`;
    default:        return '';
  }
}

async function grantRewards(supabase, userId, rewards) {
  const { data: user, error } = await supabase
    .from('users')
    .select('coins, gems, free_mystery_crates, free_void_crates, bonus_wheel_spins, upgrade_tokens, badges')
    .eq('id', userId)
    .single();
  if (error) throw new Error(error.message);

  const patch = {};
  const add = (col, n) => { patch[col] = (col in patch ? patch[col] : Number(user[col] || 0)) + n; };
  const items = [];

  for (const r of rewards) {
    const item = { ...r, description: describeReward(r) };
    if (r.type === 'coins') add('coins', r.amount);
    else if (r.type === 'gems') add('gems', r.amount);
    else if (r.type === 'spins') add('bonus_wheel_spins', r.amount);
    else if (r.type === 'tokens') add('upgrade_tokens', r.amount);
    else if (r.type === 'crate') add(FREE_CRATE_COLUMNS[r.crateType], r.amount);
    else if (r.type === 'ability') {
      const { data: existing, error: abErr } = await supabase.from('user_abilities')
        .select('level').eq('user_id', userId).eq('ability_id', r.abilityId).maybeSingle();
      if (abErr) throw new Error(abErr.message);
      if (!existing) {
        const { error: insErr } = await supabase.from('user_abilities').insert({ user_id: userId, ability_id: r.abilityId, level: 1 });
        if (insErr) throw new Error(insErr.message);
        item.level = 1;
      } else if (existing.level < 10) {
        const { error: upErr } = await supabase.from('user_abilities').update({ level: existing.level + 1 })
          .eq('user_id', userId).eq('ability_id', r.abilityId);
        if (upErr) throw new Error(upErr.message);
        item.level = existing.level + 1;
        item.description += ` · LV ${item.level}`;
      } else {
        item.coinsCompensation = MAXED_ABILITY_COMPENSATION[getAbilityRarity(r.abilityId)] || 1000;
        add('coins', item.coinsCompensation);
        item.description += ` già al MAX · 🪙 +${thousands(item.coinsCompensation)}`;
      }
    } else if (r.type === 'skin') {
      const { data: owned, error: skErr } = await supabase.from('user_skins')
        .select('skin_id').eq('user_id', userId).eq('skin_id', r.skinId).maybeSingle();
      if (skErr) throw new Error(skErr.message);
      if (!owned) {
        const { error: insErr } = await supabase.from('user_skins').insert({ user_id: userId, skin_id: r.skinId });
        if (insErr) throw new Error(insErr.message);
        item.newSkin = true;
      } else {
        item.coinsCompensation = DUPLICATE_SKIN_COINS[SKINS[r.skinId]?.rarity] || 5000;
        add('coins', item.coinsCompensation);
        item.description += ` già posseduta · 🪙 +${thousands(item.coinsCompensation)}`;
      }
    } else if (r.type === 'badge') {
      const badges = patch.badges || user.badges || [];
      if (!badges.includes(r.badgeId)) patch.badges = [...badges, r.badgeId];
    }
    items.push(item);
  }

  if (Object.keys(patch).length) {
    const { error: upErr } = await supabase.from('users').update(patch).eq('id', userId);
    if (upErr) throw new Error(upErr.message);
  }
  return items;
}

async function fetchUserProfileData(supabase, userId) {
  const [userResult, abilitiesResult, achievementsResult, skinsResult, passResult, missionsResult] = await Promise.all([
    supabase
      .from('users')
      .select(`id, nickname, coins, gems, games_played, max_score, max_wave, created_at, last_wheel_spin_at, free_mystery_crates, free_void_crates, equipped_skin, free_skin_crates, role, bonus_wheel_spins, upgrade_tokens, badges, campaign, ${STREAK_USER_COLUMNS}`)
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('user_abilities')
      .select('ability_id, level')
      .eq('user_id', userId),
    supabase
      .from('achievements')
      .select('achievement_id, unlocked_at')
      .eq('user_id', userId),
    supabase
      .from('user_skins')
      .select('skin_id')
      .eq('user_id', userId),
    supabase
      .from('user_season_pass')
      .select('pulsar, claimed_tiers')
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID)
      .maybeSingle(),
    supabase
      .from('user_mission_progress')
      .select('mission_id, progress, completed, reward_claimed')
      .eq('user_id', userId)
  ]);

  if (userResult.error) throw new Error(userResult.error.message);
  if (!userResult.data) return null;

  return {
    ...userResult.data,
    role: userResult.data.role || 'player',
    free_mystery_crates: userResult.data.free_mystery_crates || 0,
    free_void_crates: userResult.data.free_void_crates || 0,
    equipped_skin: userResult.data.equipped_skin || 'default',
    free_skin_crates: userResult.data.free_skin_crates || 0,
    bonus_wheel_spins: userResult.data.bonus_wheel_spins || 0,
    upgrade_tokens: userResult.data.upgrade_tokens || 0,
    badges: userResult.data.badges || [],
    // Classic runs drop ship parts once Bullone's tasks are open and unfinished
    parts_hunt: C.taskUnlocked('bullone', (userResult.data.campaign || {}).stars || {})
      && C.taskOf(userResult.data.campaign, 'bullone').i < C.TASKS.bullone.chain.length,
    wheel_available: getWheelAvailability(userResult.data.last_wheel_spin_at),
    streak: getStreakStatus(userResult.data),
    abilities: abilitiesResult.data || [],
    achievements: achievementsResult.data || [],
    skins: (skinsResult.data || []).map(s => s.skin_id),
    season_pass: {
      ...seasonMeta(),
      pulsar: passResult.data?.pulsar || 0,
      claimed_tiers: passResult.data?.claimed_tiers || [],
      missions: (missionsResult.data || [])
    }
  };
}

// Called when a run begins; the id it returns must come back with save-score.
router.post('/start-run', userLock('start-run'), async (req, res) => {
  try {
    const runId = await startRun(getDB(), req.user.userId);
    res.json({ success: true, data: { runId } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/save-score', userLock('save-score'), async (req, res) => {
  try {
    const validation = validateRunStats(req.body);
    if (!validation.ok) return res.json({ success: false, error: validation.error });
    const { score, wave, enemiesKilled, gemsCollected, abilitiesUsed } = validation.stats;
    const runStats = validation.stats;

    const supabase = getDB();
    const userId = req.user.userId;

    const run = await consumeRun(supabase, userId, req.body.runId, wave);
    if (!run.ok) return res.json({ success: false, error: run.error });

    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('nickname, max_score, max_wave, games_played, coins, gems, equipped_skin, campaign')
      .eq('id', userId)
      .single();
    if (userErr) throw new Error(userErr.message);

    const { error: scoreErr } = await supabase
      .from('scores')
      .insert({ user_id: userId, nickname: user.nickname, score, wave, enemies_killed: enemiesKilled || 0 });
    if (scoreErr) throw new Error(scoreErr.message);

    const newMaxScore = Math.max(user.max_score, score);
    const newMaxWave = Math.max(user.max_wave, wave);

    // Apply equipped skin boost multipliers
    const skin = SKINS[user.equipped_skin] || null;
    const coinsMult = skin ? skin.boost.coins_mult : 1;
    const gemsMult  = skin ? skin.boost.gems_mult  : 1;

    // Coins follow progress (waves, kills) more than raw score: the chain
    // multiplier and medals make score swing by 10× between runs, and paying
    // coins on score alone would flood the upgrade economy.
    const coinsEarned = Math.floor((wave * 40 + (enemiesKilled || 0) * 2 + score / 500) * coinsMult);

    let gemsEarned = Math.max(0, Math.floor(gemsCollected));
    gemsEarned += Math.floor(wave / 5);
    const milestoneWaves = [3, 5, 10, 20];
    for (const mw of milestoneWaves) {
      if (wave >= mw && user.max_wave < mw) {
        gemsEarned += 5;
      }
    }
    gemsEarned = Math.floor(gemsEarned * gemsMult);

    const { error: updateErr } = await supabase
      .from('users')
      .update({
        max_score: newMaxScore,
        max_wave: newMaxWave,
        games_played: user.games_played + 1,
        coins: user.coins + coinsEarned,
        gems: user.gems + gemsEarned
      })
      .eq('id', userId);
    if (updateErr) throw new Error(updateErr.message);

    const newAchievements = await checkAchievements(supabase, userId, runStats);

    // Campaign tasks (Bullone, Kira) advance with classic runs (non-fatal)
    let tasksChanged = false;
    try {
      const camp = C.applyRunToTasks(user.campaign, runStats);
      if (camp) {
        const { error: campErr } = await supabase.from('users').update({ campaign: camp }).eq('id', userId);
        if (campErr) throw new Error(campErr.message);
        tasksChanged = true;
      }
    } catch (e) {
      console.warn('campaign task update failed (non-fatal):', e.message);
    }

    const { error: trimErr } = await supabase.rpc('trim_user_scores', { p_user_id: userId, p_keep: 10 });
    if (trimErr) console.warn('trim_user_scores failed (non-fatal):', trimErr.message);

    // Update season mission progress (non-fatal). Awaited: a serverless
    // function may be frozen as soon as the response is sent.
    if (isSeasonActive()) {
      try {
        await updateMissionProgress(supabase, userId, {
          score,
          wave,
          enemiesKilled: enemiesKilled || 0,
          gemsCollected: gemsCollected || 0,
          coinsEarned,
          abilitiesUsed: abilitiesUsed || 0,
          grazes: runStats.grazes,
          perfectWaves: runStats.perfectWaves,
          furyKills: runStats.furyKills
        });
      } catch (e) {
        console.warn('mission progress update failed (non-fatal):', e.message);
      }
    }

    res.json({ success: true, data: { coinsEarned, gemsEarned, newMaxScore, newMaxWave, newAchievements, tasksChanged } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/claim-tutorial-reward', userLock('claim-tutorial-reward'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;

    const { data: existing } = await supabase
      .from('achievements')
      .select('achievement_id')
      .eq('user_id', userId)
      .eq('achievement_id', 'tutorial_done')
      .maybeSingle();

    if (existing) return res.json({ success: false, error: 'Tutorial reward already claimed' });

    const { data: user } = await supabase
      .from('users')
      .select('coins, gems')
      .eq('id', userId)
      .single();

    await supabase
      .from('users')
      .update({ coins: user.coins + 1000, gems: user.gems + 10 })
      .eq('id', userId);

    await supabase
      .from('achievements')
      .insert({ user_id: userId, achievement_id: 'tutorial_done' });

    res.json({ success: true, data: { coinsEarned: 1000, gemsEarned: 10 } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/claim-streak', userLock('claim-streak'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;

    const { data: user, error: userErr } = await supabase
      .from('users')
      .select(`coins, gems, ${STREAK_USER_COLUMNS}`)
      .eq('id', userId)
      .single();
    if (userErr) throw new Error(userErr.message);

    if (isSeasonActive()) {
      const next = S.nextStreak(seasonStreakOf(user));
      if (!next.canClaim) return res.json({ success: false, error: 'Already claimed today' });
      const { error: streakErr } = await supabase.from('users').update({
        season_streak: next.day,
        season_streak_last: next.today,
        season_streak_life_used: next.lifeUsed,
        season_streak_cycles: next.cycles
      }).eq('id', userId);
      if (streakErr) throw new Error(streakErr.message);
      const items = await grantRewards(supabase, userId, next.rewards);
      return res.json({
        success: true,
        data: {
          mode: 'season14',
          streakDay: next.day,
          usedLife: next.usedLife,
          reset: next.reset,
          cycles: next.cycles,
          rewards: items,
          description: items.map(i => i.description).join(' · ')
        }
      });
    }

    const today = new Date(S.clock.now()).toISOString().slice(0, 10);
    if (user.streak_last_claim === today) {
      return res.json({ success: false, error: 'Already claimed today' });
    }

    // Check if streak continues or resets (the season's days don't count)
    let newStreak;
    if (user.streak_last_claim) {
      const diffDays = classicStreakGap(user.streak_last_claim, today);
      newStreak = diffDays === 1 ? (user.streak_current || 0) + 1 : 1;
    } else {
      newStreak = 1;
    }

    // Get reward for this day (cycles every 30 days)
    const rewardDay = ((newStreak - 1) % 30) + 1;
    const rewardDef = STREAK_REWARDS.find(r => r.day === rewardDay) || { type: 'coins', amount: 100 };

    const userUpdate = { streak_current: newStreak, streak_last_claim: today };
    let rewardResult = { type: rewardDef.type, day: rewardDay, streakDay: newStreak };

    if (rewardDef.type === 'coins') {
      userUpdate.coins = (user.coins || 0) + rewardDef.amount;
      rewardResult.amount = rewardDef.amount;
      rewardResult.description = `🪙 +${rewardDef.amount} COINS`;
    } else if (rewardDef.type === 'gems') {
      userUpdate.gems = (user.gems || 0) + rewardDef.amount;
      rewardResult.amount = rewardDef.amount;
      rewardResult.description = `💎 +${rewardDef.amount} GEMS`;
    } else if (rewardDef.type === 'ability') {
      const abilityResult = await grantAbilityReward(supabase, userId, rewardDef.rarity);
      rewardResult.abilityData = abilityResult;
      rewardResult.description = abilityResult.description;
      if (abilityResult.coinsCompensation) {
        userUpdate.coins = (user.coins || 0) + abilityResult.coinsCompensation;
      }
    } else if (rewardDef.type === 'skin') {
      // Grant the exclusive streak skin
      const { data: existingSkin } = await supabase
        .from('user_skins')
        .select('skin_id')
        .eq('user_id', userId)
        .eq('skin_id', rewardDef.skinId)
        .maybeSingle();

      if (!existingSkin) {
        await supabase.from('user_skins').insert({ user_id: userId, skin_id: rewardDef.skinId });
        rewardResult.skinId = rewardDef.skinId;
        rewardResult.description = `🔥 AURA LEGGENDARIA ESCLUSIVA: STREAK INFERNO`;
        rewardResult.newSkin = true;
      } else {
        // Already has the skin — give coin compensation
        const compensation = 25000;
        userUpdate.coins = (user.coins || 0) + compensation;
        rewardResult.skinId = rewardDef.skinId;
        rewardResult.description = `Streak Inferno già posseduta — 🪙 +${compensation}`;
        rewardResult.coinsCompensation = compensation;
        rewardResult.newSkin = false;
      }
    }

    const { error: updateErr } = await supabase.from('users').update(userUpdate).eq('id', userId);
    if (updateErr) throw new Error(updateErr.message);

    res.json({ success: true, data: rewardResult });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// Issue a fresh recovery code, invalidating the previous one. Requires the current
// password so someone at an unattended screen cannot walk off with a new code.
router.post('/regenerate-recovery-code', userLock('recovery-code'), async (req, res) => {
  try {
    const { password } = req.body || {};
    if (typeof password !== 'string' || !password) {
      return res.json({ success: false, error: 'Password richiesta' });
    }

    const supabase = getDB();
    const userId = req.user.userId;

    const { data: user } = await supabase
      .from('users')
      .select('password_hash')
      .eq('id', userId)
      .maybeSingle();
    if (!user) return res.json({ success: false, error: 'User not found' });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.json({ success: false, error: 'Password non corretta' });

    const recoveryCode = generateRecoveryCode();
    const { error } = await supabase
      .from('users')
      .update({ recovery_hash: await hashRecoveryCode(recoveryCode) })
      .eq('id', userId);
    if (error) throw new Error(error.message);

    res.json({ success: true, data: { recoveryCode } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.get('/profile', async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const profile = await fetchUserProfileData(supabase, userId);

    if (!profile) return res.json({ success: false, error: 'User not found' });

    res.json({ success: true, data: profile });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/upgrade-ability', userLock('upgrade-ability'), async (req, res) => {
  try {
    const { abilityId } = req.body || {};
    if (typeof abilityId !== 'string' || !KNOWN_ABILITY_IDS.has(abilityId)) {
      return res.json({ success: false, error: 'Unknown ability' });
    }

    const supabase = getDB();
    const userId = req.user.userId;

    const { data: existing } = await supabase
      .from('user_abilities')
      .select('level')
      .eq('user_id', userId)
      .eq('ability_id', abilityId)
      .maybeSingle();

    if (!existing) return res.json({ success: false, error: 'Ability not unlocked' });

    const currentLevel = existing.level;
    const maxLevel = 10;
    if (currentLevel >= maxLevel) return res.json({ success: false, error: 'Already max level' });

    const rarityMultipliers = { common: 1, rare: 2, epic: 4, legendary: 8 };
    const rarity = getAbilityRarity(abilityId);
    const cost = (currentLevel + 1) * 500 * rarityMultipliers[rarity];

    const { data: user } = await supabase
      .from('users')
      .select('coins')
      .eq('id', userId)
      .single();

    if (user.coins < cost) return res.json({ success: false, error: 'Not enough coins' });

    const { error: deductResult } = await supabase
      .from('users')
      .update({ coins: user.coins - cost })
      .eq('id', userId);
    if (deductResult) throw new Error(deductResult.message);

    const { error: upgradeResult } = await supabase
      .from('user_abilities')
      .update({ level: currentLevel + 1 })
      .eq('user_id', userId)
      .eq('ability_id', abilityId);
    if (upgradeResult) throw new Error(upgradeResult.message);

    res.json({ success: true, data: { newLevel: currentLevel + 1, coinsSpent: cost } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/open-crate', userLock('open-crate'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;

    const crateType = req.body.crateType || 'mystery';
    const crate = CRATE_TYPES[crateType];
    if (!crate) return res.json({ success: false, error: 'Invalid crate type' });

    const { data: user } = await supabase
      .from('users')
      .select('coins, gems, free_mystery_crates, free_void_crates')
      .eq('id', userId)
      .single();

    const freeCrateColumn = crateType === 'mystery' ? 'free_mystery_crates' : crateType === 'void' ? 'free_void_crates' : null;
    const freeCratesAvailable = freeCrateColumn ? Number(user[freeCrateColumn] || 0) : 0;
    const usingFreeCrate = freeCratesAvailable > 0;

    if (!usingFreeCrate && user.gems < crate.cost) {
      return res.json({ success: false, error: `Not enough gems (need ${crate.cost})` });
    }

    if (usingFreeCrate) {
      await supabase
        .from('users')
        .update({ [freeCrateColumn]: freeCratesAvailable - 1 })
        .eq('id', userId);
    } else {
      await supabase.from('users').update({ gems: user.gems - crate.cost }).eq('id', userId);
    }

    const abilitiesCount = crate.abilitiesCount || 1;
    const results = [];
    let totalCoinsCompensation = 0;
    let totalGemRefund = 0;
    // Use cached coins value; sufficient since gem deduction is tracked separately
    let currentCoins = user.coins || 0;
    const gemRefundPerAbility = Math.floor(crate.cost / abilitiesCount / 2);

    for (let i = 0; i < abilitiesCount; i++) {
      const rarity = crate.pool[Math.floor(Math.random() * crate.pool.length)];
      const pool = ABILITIES_BY_RARITY[rarity];
      const abilityId = pool[Math.floor(Math.random() * pool.length)];

      const { data: existing } = await supabase
        .from('user_abilities')
        .select('level')
        .eq('user_id', userId)
        .eq('ability_id', abilityId)
        .maybeSingle();

      let newLevel = 1;
      let coinsCompensation = 0;
      if (existing) {
        if (existing.level < 10) {
          await supabase
            .from('user_abilities')
            .update({ level: existing.level + 1 })
            .eq('user_id', userId)
            .eq('ability_id', abilityId);
          newLevel = existing.level + 1;
        } else if (usingFreeCrate) {
          coinsCompensation = MAXED_ABILITY_COMPENSATION[rarity] || 1000;
          currentCoins += coinsCompensation;
          totalCoinsCompensation += coinsCompensation;
          newLevel = existing.level;
        } else {
          // Accumulate gem refund; applied in a single update after the loop
          totalGemRefund += gemRefundPerAbility;
          newLevel = existing.level;
        }
      } else {
        await supabase.from('user_abilities').insert({ user_id: userId, ability_id: abilityId, level: 1 });
      }

      results.push({ abilityId, rarity, level: newLevel, alreadyOwned: !!existing, coinsCompensation });
    }

    if (totalCoinsCompensation > 0) {
      await supabase.from('users').update({ coins: currentCoins }).eq('id', userId);
    }
    if (totalGemRefund > 0) {
      await supabase.from('users').update({ gems: user.gems - crate.cost + totalGemRefund }).eq('id', userId);
    }

    res.json({ success: true, data: { results, usedFreeCrate: usingFreeCrate } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/spin-wheel', userLock('spin-wheel'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;

    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('coins, gems, last_wheel_spin_at, free_mystery_crates, free_void_crates, bonus_wheel_spins')
      .eq('id', userId)
      .single();
    if (userErr) throw new Error(userErr.message);

    const availability = getWheelAvailability(user.last_wheel_spin_at);
    // The free spin goes first; extra spins (pass, calendar) skip the cooldown
    // and leave its timer alone.
    const bonusSpins = Number(user.bonus_wheel_spins || 0);
    const usingBonusSpin = !availability.canSpin && bonusSpins > 0;
    if (!availability.canSpin && !usingBonusSpin) {
      return res.json({
        success: false,
        error: 'Wheel not ready yet',
        data: availability
      });
    }

    const reward = pickWheelReward();
    const userUpdate = usingBonusSpin
      ? { bonus_wheel_spins: bonusSpins - 1 }
      : { last_wheel_spin_at: new Date().toISOString() };
    let rewardData = {
      id: reward.id,
      kind: reward.kind,
      title: reward.title,
      description: reward.description
    };

    if (reward.kind === 'coins') {
      userUpdate.coins = (user.coins || 0) + reward.amount;
      rewardData.amount = reward.amount;
    } else if (reward.kind === 'gems') {
      userUpdate.gems = (user.gems || 0) + reward.amount;
      rewardData.amount = reward.amount;
    } else if (reward.kind === 'crate') {
      const crateColumn = reward.crateType === 'mystery' ? 'free_mystery_crates' : 'free_void_crates';
      userUpdate[crateColumn] = Number(user[crateColumn] || 0) + 1;
      rewardData.crateType = reward.crateType;
    } else if (reward.kind === 'ability') {
      rewardData = { ...rewardData, ...(await grantAbilityReward(supabase, userId, reward.rarity)) };
      if (rewardData.coinsCompensation) {
        userUpdate.coins = (user.coins || 0) + rewardData.coinsCompensation;
      }
    }

    const { error: updateErr } = await supabase.from('users').update(userUpdate).eq('id', userId);
    if (updateErr) throw new Error(updateErr.message);

    const nextSpinAt = usingBonusSpin
      ? availability.nextSpinAt
      : new Date(new Date(userUpdate.last_wheel_spin_at).getTime() + WHEEL_COOLDOWN_MS).toISOString();

    res.json({
      success: true,
      data: {
        segmentId: reward.id,
        reward: rewardData,
        nextSpinAt,
        usedBonusSpin: usingBonusSpin,
        bonusSpinsLeft: usingBonusSpin ? bonusSpins - 1 : bonusSpins
      }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.get('/achievements', async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const { data: achievements, error } = await supabase
      .from('achievements')
      .select('achievement_id, unlocked_at')
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    res.json({ success: true, data: achievements });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── Skin crate endpoint ───────────────────────────────────────────────────────
router.post('/open-skin-crate', userLock('open-skin-crate'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;

    const crateType = req.body.crateType || 'stellar';
    const crate = SKIN_CRATE_TYPES[crateType];
    if (!crate) return res.json({ success: false, error: 'Invalid skin crate type' });

    const { data: user } = await supabase
      .from('users')
      .select('coins, gems, free_skin_crates')
      .eq('id', userId)
      .single();

    // Check if user has a free skin crate available
    const freeCrates = Number(user.free_skin_crates || 0);
    const usingFreeCrate = freeCrates > 0;

    if (!usingFreeCrate) {
      if (user.coins < crate.costCoins) {
        return res.json({ success: false, error: `Not enough coins (need ${crate.costCoins})` });
      }
      if (user.gems < crate.costGems) {
        return res.json({ success: false, error: `Not enough gems (need ${crate.costGems})` });
      }
    }

    // Deduct cost
    if (usingFreeCrate) {
      await supabase.from('users').update({ free_skin_crates: freeCrates - 1 }).eq('id', userId);
    } else {
      await supabase.from('users').update({
        coins: user.coins - crate.costCoins,
        gems:  user.gems  - crate.costGems
      }).eq('id', userId);
    }

    // Pick rarity then skin
    const rarity = crate.pool[Math.floor(Math.random() * crate.pool.length)];
    const pool = SKINS_BY_RARITY[rarity];
    const skinId = pool[Math.floor(Math.random() * pool.length)];

    // Check if already owned
    const { data: existing } = await supabase
      .from('user_skins')
      .select('skin_id')
      .eq('user_id', userId)
      .eq('skin_id', skinId)
      .maybeSingle();

    let coinsCompensation = 0;
    if (existing) {
      // Already owned – compensate with coins
      const compensation = { common: 500, rare: 1500, epic: 5000, legendary: 20000 };
      coinsCompensation = compensation[rarity] || 500;
      const { data: userData } = await supabase.from('users').select('coins').eq('id', userId).single();
      await supabase.from('users').update({ coins: (userData?.coins || 0) + coinsCompensation }).eq('id', userId);
    } else {
      await supabase.from('user_skins').insert({ user_id: userId, skin_id: skinId });
    }

    const skinDef = SKINS[skinId];
    res.json({
      success: true,
      data: {
        skinId,
        rarity,
        skinName: skinDef?.name || skinId,
        alreadyOwned: !!existing,
        coinsCompensation,
        usedFreeCrate: usingFreeCrate
      }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── Equip skin endpoint ───────────────────────────────────────────────────────
router.post('/equip-skin', async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const { skinId } = req.body;

    if (!skinId || skinId === 'default') {
      await supabase.from('users').update({ equipped_skin: 'default' }).eq('id', userId);
      return res.json({ success: true, data: { equipped_skin: 'default' } });
    }

    if (!SKINS[skinId]) return res.json({ success: false, error: 'Unknown skin' });

    const { data: owned } = await supabase
      .from('user_skins')
      .select('skin_id')
      .eq('user_id', userId)
      .eq('skin_id', skinId)
      .maybeSingle();

    if (!owned) return res.json({ success: false, error: 'Skin not owned' });

    const { error } = await supabase.from('users').update({ equipped_skin: skinId }).eq('id', userId);
    if (error) throw new Error(error.message);

    res.json({ success: true, data: { equipped_skin: skinId } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

async function updateMissionProgress(supabase, userId, { score, wave, enemiesKilled, gemsCollected, coinsEarned, abilitiesUsed, grazes = 0, perfectWaves = 0, furyKills = 0 }) {
  const currentWeek = getCurrentSeasonWeek();
  const availableMissions = SEASON_MISSIONS.filter(m => m.week <= currentWeek);

  // Fetch existing progress
  const { data: existing } = await supabase
    .from('user_mission_progress')
    .select('mission_id, progress, completed')
    .eq('user_id', userId)
    .in('mission_id', availableMissions.map(m => m.id));

  const existingMap = {};
  for (const row of (existing || [])) existingMap[row.mission_id] = row;

  for (const mission of availableMissions) {
    const prev = existingMap[mission.id];
    if (prev?.completed) continue;

    let increment = 0;
    let isSingle = false;

    switch (mission.type) {
      case 'games_played':         increment = 1; break;
      case 'enemies_killed':       increment = enemiesKilled; break;
      case 'gems_collected':       increment = gemsCollected; break;
      case 'coins_earned_session': isSingle = true; increment = coinsEarned >= mission.target ? mission.target : 0; break;
      case 'max_wave_single':      isSingle = true; increment = wave >= mission.target ? mission.target : 0; break;
      case 'abilities_used_single':isSingle = true; increment = abilitiesUsed >= mission.target ? mission.target : 0; break;
      case 'score_single':         isSingle = true; increment = score >= mission.target ? mission.target : 0; break;
      case 'grazes_total':         increment = grazes; break;
      case 'perfect_waves':        increment = perfectWaves; break;
      case 'fury_boss_kills':      increment = furyKills; break;
    }

    if (increment === 0 && !isSingle) continue;

    const newProgress = isSingle
      ? (increment >= mission.target ? mission.target : (prev?.progress || 0))
      : Math.min(mission.target, (prev?.progress || 0) + increment);

    const completed = newProgress >= mission.target;

    if (!prev) {
      await supabase.from('user_mission_progress').insert({
        user_id: userId,
        mission_id: mission.id,
        progress: newProgress,
        completed,
        reward_claimed: false
      });
    } else if (newProgress > prev.progress) {
      await supabase.from('user_mission_progress')
        .update({ progress: newProgress, completed })
        .eq('user_id', userId)
        .eq('mission_id', mission.id);
    }
  }
}

// ── Season Pass routes ────────────────────────────────────────────────────────

router.get('/season-pass', async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;

    const [passResult, missionsResult, skinResult] = await Promise.all([
      supabase.from('user_season_pass')
        .select('pulsar, claimed_tiers, advent_opened')
        .eq('user_id', userId)
        .eq('season_id', SEASON_ID)
        .maybeSingle(),
      supabase.from('user_mission_progress')
        .select('mission_id, progress, completed, reward_claimed')
        .eq('user_id', userId)
        .in('mission_id', SEASON_MISSIONS.map(m => m.id)),
      supabase.from('user_skins')
        .select('skin_id')
        .eq('user_id', userId)
        .eq('skin_id', S.ALL_MISSIONS_REWARD.skinId)
        .maybeSingle()
    ]);
    if (passResult.error) throw new Error(passResult.error.message);

    const meta = seasonMeta();
    const missionProgress = missionsResult.data || [];
    const missions = SEASON_MISSIONS.map(m => {
      const prog = missionProgress.find(p => p.mission_id === m.id);
      return {
        ...m,
        unlocked: m.week <= meta.current_week,
        progress: prog?.progress || 0,
        completed: prog?.completed || false,
        reward_claimed: prog?.reward_claimed || false
      };
    });

    res.json({
      success: true,
      data: {
        ...meta,
        pulsar: passResult.data?.pulsar || 0,
        claimed_tiers: passResult.data?.claimed_tiers || [],
        missions,
        tiers: PASS_TIERS.map(t => ({ ...t, description: describeReward(t.reward) })),
        all_missions_reward: {
          ...S.ALL_MISSIONS_REWARD,
          description: describeReward(S.ALL_MISSIONS_REWARD),
          claimed: missions.filter(m => m.reward_claimed).length,
          total: missions.length,
          owned: !!skinResult.data
        },
        advent: meta.started ? adventView(passResult.data?.advent_opened || []) : null
      }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

function adventView(opened) {
  const st = S.adventState(opened);
  return {
    today: st.today,
    allOpened: st.allOpened,
    grace_days: S.ADVENT_GRACE_DAYS,
    bonus: st.bonus.map(r => ({ ...r, description: describeReward(r) })),
    // Unopened future boxes stay a surprise.
    boxes: st.boxes.map(b => ({
      box: b.box,
      date: b.date,
      state: b.state,
      today: b.today,
      rewards: b.state === 'locked' ? null : b.rewards.map(r => ({ ...r, description: describeReward(r) }))
    }))
  };
}

// Gives the Renna Spaziale aura once every season mission has been claimed.
async function maybeGrantAllMissionsReward(supabase, userId) {
  const { data, error } = await supabase.from('user_mission_progress')
    .select('mission_id')
    .eq('user_id', userId)
    .eq('reward_claimed', true)
    .in('mission_id', SEASON_MISSIONS.map(m => m.id));
  if (error) throw new Error(error.message);
  if ((data || []).length < SEASON_MISSIONS.length) return null;
  const { data: owned } = await supabase.from('user_skins')
    .select('skin_id').eq('user_id', userId).eq('skin_id', S.ALL_MISSIONS_REWARD.skinId).maybeSingle();
  if (owned) return null;
  const [item] = await grantRewards(supabase, userId, [S.ALL_MISSIONS_REWARD]);
  return item;
}

router.post('/claim-mission-reward', async (req, res) => {
  const userId = req.user.userId;
  const { missionId } = req.body;
  const lockKey = `${userId}:${missionId}`;
  if (CLAIM_MISSION_LOCKS.has(lockKey)) {
    return res.json({ success: false, error: 'Claim already in progress' });
  }
  CLAIM_MISSION_LOCKS.add(lockKey);
  try {
    const supabase = getDB();

    const mission = SEASON_MISSIONS.find(m => m.id === missionId);
    if (!mission) return res.json({ success: false, error: 'Unknown mission' });

    if (mission.week > getCurrentSeasonWeek()) {
      return res.json({ success: false, error: 'Mission not yet unlocked' });
    }

    const { data: prog } = await supabase.from('user_mission_progress')
      .select('completed, reward_claimed')
      .eq('user_id', userId)
      .eq('mission_id', missionId)
      .maybeSingle();

    if (!prog?.completed) return res.json({ success: false, error: 'Mission not completed' });
    if (prog.reward_claimed) return res.json({ success: false, error: 'Reward already claimed' });

    // Grant Pulsar + coins + gems based on difficulty
    const { data: passRow } = await supabase.from('user_season_pass')
      .select('pulsar, claimed_tiers')
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID)
      .maybeSingle();

    const newPulsar = (passRow?.pulsar || 0) + mission.pulsar;

    if (passRow) {
      await supabase.from('user_season_pass')
        .update({ pulsar: newPulsar })
        .eq('user_id', userId)
        .eq('season_id', SEASON_ID);
    } else {
      await supabase.from('user_season_pass')
        .insert({ user_id: userId, season_id: SEASON_ID, pulsar: newPulsar, claimed_tiers: [] });
    }

    // Grant coins/gems if any
    if (mission.reward_coins > 0 || mission.reward_gems > 0) {
      const { data: userRow } = await supabase.from('users').select('coins, gems').eq('id', userId).single();
      await supabase.from('users').update({
        coins: (userRow?.coins || 0) + (mission.reward_coins || 0),
        gems:  (userRow?.gems  || 0) + (mission.reward_gems  || 0)
      }).eq('id', userId);
    }

    await supabase.from('user_mission_progress')
      .update({ reward_claimed: true })
      .eq('user_id', userId)
      .eq('mission_id', missionId);

    const allMissionsReward = await maybeGrantAllMissionsReward(supabase, userId);

    res.json({ success: true, data: {
      pulsarEarned: mission.pulsar,
      totalPulsar: newPulsar,
      coinsEarned: mission.reward_coins || 0,
      gemsEarned:  mission.reward_gems  || 0,
      allMissionsReward
    } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  } finally {
    CLAIM_MISSION_LOCKS.delete(lockKey);
  }
});

router.post('/claim-all-mission-rewards', async (req, res) => {
  const userId = req.user.userId;
  if (CLAIM_ALL_MISSIONS_LOCKS.has(userId)) {
    return res.json({ success: false, error: 'Claim already in progress' });
  }
  CLAIM_ALL_MISSIONS_LOCKS.add(userId);
  try {
    const supabase = getDB();
    const currentWeek = getCurrentSeasonWeek();

    const { data: progRows, error: progErr } = await supabase.from('user_mission_progress')
      .select('mission_id, completed, reward_claimed')
      .eq('user_id', userId)
      .eq('completed', true)
      .eq('reward_claimed', false);
    if (progErr) throw new Error(progErr.message);

    const claimableMissions = SEASON_MISSIONS.filter(m =>
      m.week <= currentWeek &&
      progRows?.some(p => p.mission_id === m.id)
    );

    if (!claimableMissions.length) {
      return res.json({ success: false, error: 'No mission rewards to claim' });
    }

    const missionIds = claimableMissions.map(m => m.id);
    const pulsarEarned = claimableMissions.reduce((sum, m) => sum + (m.pulsar || 0), 0);
    const coinsEarned = claimableMissions.reduce((sum, m) => sum + (m.reward_coins || 0), 0);
    const gemsEarned = claimableMissions.reduce((sum, m) => sum + (m.reward_gems || 0), 0);

    const { data: passRow } = await supabase.from('user_season_pass')
      .select('pulsar')
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID)
      .maybeSingle();

    const totalPulsar = (passRow?.pulsar || 0) + pulsarEarned;
    if (passRow) {
      await supabase.from('user_season_pass')
        .update({ pulsar: totalPulsar })
        .eq('user_id', userId)
        .eq('season_id', SEASON_ID);
    } else {
      await supabase.from('user_season_pass')
        .insert({ user_id: userId, season_id: SEASON_ID, pulsar: totalPulsar, claimed_tiers: [] });
    }

    if (coinsEarned > 0 || gemsEarned > 0) {
      const { data: userRow } = await supabase.from('users').select('coins, gems').eq('id', userId).single();
      await supabase.from('users').update({
        coins: (userRow?.coins || 0) + coinsEarned,
        gems: (userRow?.gems || 0) + gemsEarned
      }).eq('id', userId);
    }

    await supabase.from('user_mission_progress')
      .update({ reward_claimed: true })
      .eq('user_id', userId)
      .in('mission_id', missionIds);

    const allMissionsReward = await maybeGrantAllMissionsReward(supabase, userId);

    res.json({
      success: true,
      data: {
        claimedCount: missionIds.length,
        missionIds,
        pulsarEarned,
        totalPulsar,
        coinsEarned,
        gemsEarned,
        allMissionsReward
      }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  } finally {
    CLAIM_ALL_MISSIONS_LOCKS.delete(userId);
  }
});

router.post('/claim-pass-tier', userLock('claim-pass-tier'), async (req, res) => {
  try {
    const tier = Number(req.body?.tier);
    const supabase = getDB();
    const userId = req.user.userId;
    const tierDef = PASS_TIERS.find(t => t.tier === tier);
    if (!tierDef) return res.json({ success: false, error: 'Invalid tier' });
    if (tierDef.part === 2 && !S.isPart2()) {
      return res.json({ success: false, error: 'Disponibile dal 28 dicembre' });
    }

    const { data: passRow } = await supabase.from('user_season_pass')
      .select('pulsar, claimed_tiers')
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID)
      .maybeSingle();

    if (!passRow) return res.json({ success: false, error: 'No pass data found' });

    const claimedTiers = passRow.claimed_tiers || [];
    const tierKey = `tier_${tier}`;

    if (claimedTiers.includes(tierKey)) return res.json({ success: false, error: 'Tier already claimed' });
    if (passRow.pulsar < tierDef.pulsar) return res.json({ success: false, error: 'Not enough Pulsar' });

    const { error: claimErr } = await supabase.from('user_season_pass')
      .update({ claimed_tiers: [...claimedTiers, tierKey] })
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID);
    if (claimErr) throw new Error(claimErr.message);

    const [item] = await grantRewards(supabase, userId, [tierDef.reward]);
    res.json({ success: true, data: { tier, reward: item, rewardDesc: item.description } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── Advent calendar ───────────────────────────────────────────────────────────
// Box n opens on its own day and stays openable for ADVENT_GRACE_DAYS more.
router.post('/open-advent', userLock('open-advent'), async (req, res) => {
  try {
    const box = Number(req.body?.box);
    const supabase = getDB();
    const userId = req.user.userId;
    if (!S.isSeasonActive()) return res.json({ success: false, error: 'La stagione non è attiva' });
    if (!S.ADVENT.some(b => b.box === box)) return res.json({ success: false, error: 'Casella non valida' });

    const { data: passRow, error: passErr } = await supabase.from('user_season_pass')
      .select('advent_opened')
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID)
      .maybeSingle();
    if (passErr) throw new Error(passErr.message);

    const opened = passRow?.advent_opened || [];
    const state = S.adventState(opened).boxes.find(b => b.box === box);
    if (state.state === 'opened') return res.json({ success: false, error: 'Casella già aperta' });
    if (state.state === 'locked') return res.json({ success: false, error: 'Non ancora disponibile' });
    if (state.state === 'missed') return res.json({ success: false, error: 'Casella scaduta' });

    const nowOpened = [...opened, box];
    const write = passRow
      ? supabase.from('user_season_pass').update({ advent_opened: nowOpened }).eq('user_id', userId).eq('season_id', SEASON_ID)
      : supabase.from('user_season_pass').insert({ user_id: userId, season_id: SEASON_ID, pulsar: 0, claimed_tiers: [], advent_opened: nowOpened });
    const { error: writeErr } = await write;
    if (writeErr) throw new Error(writeErr.message);

    const rewards = await grantRewards(supabase, userId, state.rewards);
    const complete = S.ADVENT.every(b => nowOpened.includes(b.box));
    const bonus = complete ? await grantRewards(supabase, userId, S.ADVENT_BONUS) : null;

    res.json({ success: true, data: { box, rewards, bonus, advent: adventView(nowOpened) } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── Upgrade tokens (14-day streak) ────────────────────────────────────────────
// +1 level to an owned ability the player picks.
router.post('/use-upgrade-token', userLock('use-upgrade-token'), async (req, res) => {
  try {
    const { abilityId } = req.body || {};
    if (typeof abilityId !== 'string' || !KNOWN_ABILITY_IDS.has(abilityId)) {
      return res.json({ success: false, error: 'Unknown ability' });
    }
    const supabase = getDB();
    const userId = req.user.userId;

    const { data: user, error: userErr } = await supabase.from('users')
      .select('upgrade_tokens').eq('id', userId).single();
    if (userErr) throw new Error(userErr.message);
    const tokens = Number(user.upgrade_tokens || 0);
    if (tokens < 1) return res.json({ success: false, error: 'Nessun gettone disponibile' });

    const { data: ability, error: abErr } = await supabase.from('user_abilities')
      .select('level').eq('user_id', userId).eq('ability_id', abilityId).maybeSingle();
    if (abErr) throw new Error(abErr.message);
    if (!ability) return res.json({ success: false, error: 'Ability not unlocked' });
    if (ability.level >= 10) return res.json({ success: false, error: 'Already max level' });

    const { error: tokErr } = await supabase.from('users').update({ upgrade_tokens: tokens - 1 }).eq('id', userId);
    if (tokErr) throw new Error(tokErr.message);
    const { error: upErr } = await supabase.from('user_abilities').update({ level: ability.level + 1 })
      .eq('user_id', userId).eq('ability_id', abilityId);
    if (upErr) throw new Error(upErr.message);

    res.json({ success: true, data: { abilityId, newLevel: ability.level + 1, tokensLeft: tokens - 1 } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── New Year gift (31 Dec – 1 Jan) ────────────────────────────────────────────
router.get('/event-gift', async (req, res) => {
  try {
    const { data: user, error } = await getDB().from('users')
      .select('event_claims').eq('id', req.user.userId).single();
    if (error) throw new Error(error.message);
    const g = S.NEW_YEAR_GIFT;
    res.json({
      success: true,
      data: {
        id: g.id,
        open: S.newYearGiftOpen(),
        claimed: (user.event_claims || []).includes(g.id),
        from: g.from,
        to: g.to,
        rewards: g.rewards.map(r => ({ ...r, description: describeReward(r) }))
      }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/claim-event-gift', userLock('claim-event-gift'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const g = S.NEW_YEAR_GIFT;
    if (!S.newYearGiftOpen()) return res.json({ success: false, error: 'Regalo non disponibile' });

    const { data: user, error } = await supabase.from('users').select('event_claims').eq('id', userId).single();
    if (error) throw new Error(error.message);
    const claims = user.event_claims || [];
    if (claims.includes(g.id)) return res.json({ success: false, error: 'Regalo già riscattato' });

    const { error: upErr } = await supabase.from('users').update({ event_claims: [...claims, g.id] }).eq('id', userId);
    if (upErr) throw new Error(upErr.message);
    const rewards = await grantRewards(supabase, userId, g.rewards);
    res.json({ success: true, data: { id: g.id, rewards } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── Boss Rush Mode ────────────────────────────────────────────────────────────

// A Boss Rush run is exactly 5 bosses; everything else is derived from that.
// ===== CAMPAIGN (lib/campaign.js) =====
// Levels run on the normal engine in the browser. Like save-score, the server
// cannot replay a level, but it checks what it can: the level must be unlocked,
// the run id must be fresh and enough real time must have passed, and the
// reported numbers must fit the objective. Rewards are paid once per level
// (first completion) and once more for the first 3-star result.
const CAMPAIGN_MAX_KILLS_PER_SEC = 4;
const CAMPAIGN_MAX_PARTS = 30;

function campaignStars(u) {
  const c = u && u.campaign && typeof u.campaign === 'object' ? u.campaign : {};
  return c.stars && typeof c.stars === 'object' ? c.stars : {};
}

function describeRewards(list) {
  return (list || []).map(r => ({ ...r, description: describeReward(r) }));
}

router.get('/campaign', async (req, res) => {
  try {
    const { data: user, error } = await getDB().from('users')
      .select('campaign').eq('id', req.user.userId).maybeSingle();
    if (error) throw new Error(error.message);
    const stars = campaignStars(user);
    const data = C.publicCampaign();
    for (const ch of data.chapters) {
      for (const lv of ch.levels) {
        lv.stars = stars[lv.id] || 0;
        lv.unlocked = C.isUnlocked(lv.id, stars);
        lv.rewards = { clear: describeRewards(lv.rewards.clear), perfect: describeRewards(lv.rewards.perfect) };
      }
    }
    data.tasks = {};
    for (const [giver, chain] of Object.entries(C.TASKS)) {
      const st = C.taskOf(user && user.campaign, giver);
      const task = chain.chain[st.i];
      const unlockLevel = C.LEVELS.get(chain.unlockAfter);
      data.tasks[giver] = {
        unlocked: C.taskUnlocked(giver, stars),
        unlockAfter: { id: unlockLevel.id, title: unlockLevel.title, n: unlockLevel.index + 1 },
        index: st.i, total: chain.chain.length,
        current: task ? {
          id: task.id, title: task.title, text: task.text, type: task.type, target: task.target,
          bossName: task.boss ? C.BOSS_NAMES[task.boss] : null,
          progress: Math.min(st.p, task.target), rewards: describeRewards(task.rewards)
        } : null
      };
    }
    res.json({ success: true, data });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/campaign/claim-task', userLock('campaign-claim-task'), async (req, res) => {
  try {
    const giver = String((req.body || {}).giver || '');
    const chain = C.TASKS[giver];
    if (!chain) return res.json({ success: false, error: 'Incarico sconosciuto' });
    const supabase = getDB();
    const userId = req.user.userId;
    const { data: user, error } = await supabase.from('users').select('campaign').eq('id', userId).single();
    if (error) throw new Error(error.message);
    const camp = user.campaign && typeof user.campaign === 'object' ? user.campaign : {};
    if (!C.taskUnlocked(giver, camp.stars || {})) return res.json({ success: false, error: 'Incarichi ancora bloccati' });
    const st = C.taskOf(camp, giver);
    const task = chain.chain[st.i];
    if (!task) return res.json({ success: false, error: 'Hai già completato tutti gli incarichi' });
    if (st.p < task.target) return res.json({ success: false, error: 'Incarico non ancora completato' });

    // Advance first: a second claim can't pay the same task twice
    const next = { ...camp, tasks: { ...(camp.tasks || {}), [giver]: { i: st.i + 1, p: 0 } } };
    const { error: upErr } = await supabase.from('users').update({ campaign: next }).eq('id', userId);
    if (upErr) throw new Error(upErr.message);
    const items = await grantRewards(supabase, userId, task.rewards);
    res.json({ success: true, data: { taskId: task.id, done: task.done, rewards: items, chainComplete: st.i + 1 >= chain.chain.length } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/campaign/complete', userLock('campaign-complete'), async (req, res) => {
  try {
    const body = req.body || {};
    const lv = C.LEVELS.get(String(body.levelId || ''));
    if (!lv) return res.json({ success: false, error: 'Livello sconosciuto' });
    const timeMs = toCount(body.timeMs, -1);
    const livesLost = toCount(body.livesLost, -1);
    const kills = toCount(body.kills, -1);
    const parts = toCount(body.parts, -1);
    if (timeMs < 0 || livesLost < 0 || kills < 0 || parts < 0) return res.json({ success: false, error: 'Dati della missione non validi' });
    if (livesLost > 2) return res.json({ success: false, error: 'Missione non completata' });
    if (parts > CAMPAIGN_MAX_PARTS) return res.json({ success: false, error: 'Dati della missione non validi' });

    const supabase = getDB();
    const userId = req.user.userId;
    const { data: user, error: userErr } = await supabase.from('users')
      .select('campaign').eq('id', userId).single();
    if (userErr) throw new Error(userErr.message);
    const stars = { ...campaignStars(user) };
    if (!C.isUnlocked(lv.id, stars)) return res.json({ success: false, error: 'Livello ancora bloccato' });

    const run = await consumeRun(supabase, userId, body.runId, 1);
    if (!run.ok) return res.json({ success: false, error: run.error });
    // Game time can't exceed real time (a little slack for clocks), and a
    // level can't be finished faster than its waves arrive.
    const minMs = C.levelMinMs(lv);
    if (run.elapsed + 3000 < timeMs || run.elapsed < minMs || timeMs < minMs - 3000) {
      return res.json({ success: false, error: 'Missione rifiutata: tempi non validi' });
    }
    if (kills > Math.ceil(run.elapsed / 1000) * CAMPAIGN_MAX_KILLS_PER_SEC) {
      return res.json({ success: false, error: 'Missione rifiutata: dati non validi' });
    }
    const obj = lv.objective;
    if (obj.type === 'kills' && kills < obj.count) return res.json({ success: false, error: 'Obiettivo non raggiunto' });
    if (obj.type === 'parts' && parts < obj.count) return res.json({ success: false, error: 'Obiettivo non raggiunto' });
    if (obj.type === 'survive' && timeMs < obj.ms - 1000) return res.json({ success: false, error: 'Obiettivo non raggiunto' });

    const got = C.computeStars(lv, { livesLost, timeMs });
    const before = stars[lv.id] || 0;
    const rewards = [];
    if (before === 0) rewards.push(...lv.rewards.clear);
    if (got === 3 && before < 3) rewards.push(...lv.rewards.perfect);
    stars[lv.id] = Math.max(before, got);

    const { error: upErr } = await supabase.from('users')
      .update({ campaign: { ...(user.campaign || {}), stars } }).eq('id', userId);
    if (upErr) throw new Error(upErr.message);
    const items = rewards.length ? await grantRewards(supabase, userId, rewards) : [];

    const chapter = C.CHAPTERS.find(ch => ch.id === lv.chapter);
    const chapterComplete = before === 0 && chapter.levels.every(l => (stars[l.id] || 0) > 0);
    res.json({ success: true, data: { stars: got, best: stars[lv.id], firstClear: before === 0, rewards: items, chapterComplete } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

const BR_BOSS_IDS = ['nebulox', 'void_tyrant', 'star_crusher', 'chronos_rex', 'astral_sentinel'];
const BR_MAX_BOSSES_PER_RUN = 5;
const BR_MAX_RUN_MS = 2 * 60 * 60 * 1000; // 2h is already absurd for a 5-boss run
const BR_MAX_SCORE_PER_BOSS = 400000;

// Returns { ok: true, stats } or { ok: false, error }.
// Aura unlocks are permanent, so a forged payload here is worth more than coins:
// without these checks a single crafted request unlocks every legendary aura.
function validateBossRushRun(body) {
  const raw = body || {};

  const bossesDefeated = toCount(raw.bossesDefeated);
  const totalTimeMs = toCount(raw.totalTimeMs);
  const score = toCount(raw.score);
  const fastBossStreak = toCount(raw.fastBossStreak);

  if (bossesDefeated > BR_MAX_BOSSES_PER_RUN) {
    return { ok: false, error: 'Run rejected: invalid boss count' };
  }
  if (totalTimeMs > BR_MAX_RUN_MS) {
    return { ok: false, error: 'Run rejected: invalid run time' };
  }
  if (score > BR_MAX_BOSSES_PER_RUN * BR_MAX_SCORE_PER_BOSS) {
    return { ok: false, error: 'Run rejected: implausible score' };
  }
  if (fastBossStreak > bossesDefeated) {
    return { ok: false, error: 'Run rejected: invalid boss streak' };
  }

  // Only known boss ids, and no more kills than the run actually contained.
  const bossKillCounts = {};
  let totalKills = 0;
  const rawCounts = raw.bossKillCounts;
  if (rawCounts && typeof rawCounts === 'object' && !Array.isArray(rawCounts)) {
    for (const bossId of BR_BOSS_IDS) {
      const kills = toCount(rawCounts[bossId]);
      if (kills > 0) {
        bossKillCounts[bossId] = kills;
        totalKills += kills;
      }
    }
  }
  if (totalKills > bossesDefeated) {
    return { ok: false, error: 'Run rejected: invalid boss kill counts' };
  }

  return {
    ok: true,
    stats: {
      bossesDefeated,
      totalTimeMs,
      score,
      fastBossStreak,
      bossKillCounts,
      // These flags gate aura unlocks — they only mean anything if a boss died.
      noAbilitiesUsed: raw.noAbilitiesUsed === true && bossesDefeated > 0,
      noHitPhase2: raw.noHitPhase2 === true && bossesDefeated > 0
    }
  };
}

// Aura unlock objective IDs and their condition checks
const BR_AURA_CONDITIONS = {
  br_singularity:    stats => stats.fastest_boss_streak >= 5,
  br_nova_crown:     stats => stats.no_ability_runs >= 1,
  br_void_wraith:    stats => stats.no_hit_phase2_count >= 1,
  br_binary_star:    stats => Object.values(stats.boss_kill_counts || {}).some(v => v >= 50),
  br_eternal_nemesis: stats => stats.total_bosses_killed >= 100
};

router.post('/save-boss-rush-score', userLock('save-boss-rush-score'), async (req, res) => {
  try {
    const validation = validateBossRushRun(req.body);
    if (!validation.ok) return res.json({ success: false, error: validation.error });
    const {
      bossesDefeated, totalTimeMs, score, bossKillCounts,
      noAbilitiesUsed, noHitPhase2, fastBossStreak
    } = validation.stats;

    const supabase = getDB();
    const userId = req.user.userId;

    const { data: user, error: userErr } = await supabase
      .from('users')
      .select('nickname, coins, gems')
      .eq('id', userId)
      .single();
    if (userErr) throw new Error(userErr.message);

    // Save run score
    await supabase
      .from('boss_rush_scores')
      .insert({ user_id: userId, nickname: user.nickname, bosses_defeated: bossesDefeated || 0, total_time_ms: totalTimeMs || 0, score: score || 0 });

    // Upsert boss rush stats
    const { data: existing } = await supabase
      .from('boss_rush_stats')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    const prevCounts = existing?.boss_kill_counts || {};
    const newCounts = { ...prevCounts };
    for (const [bossId, kills] of Object.entries(bossKillCounts || {})) {
      newCounts[bossId] = (newCounts[bossId] || 0) + kills;
    }

    const newStats = {
      user_id:              userId,
      total_bosses_killed:  (existing?.total_bosses_killed || 0) + (bossesDefeated || 0),
      total_runs:           (existing?.total_runs || 0) + 1,
      no_ability_runs:      (existing?.no_ability_runs || 0) + (noAbilitiesUsed ? 1 : 0),
      no_hit_phase2_count:  (existing?.no_hit_phase2_count || 0) + (noHitPhase2 ? 1 : 0),
      fastest_boss_streak:  Math.max(existing?.fastest_boss_streak || 0, fastBossStreak || 0),
      boss_kill_counts:     newCounts,
      updated_at:           new Date().toISOString()
    };

    await supabase.from('boss_rush_stats').upsert(newStats, { onConflict: 'user_id' });

    // Check aura unlocks
    const auraUnlocked = [];
    for (const [auraId, checkFn] of Object.entries(BR_AURA_CONDITIONS)) {
      if (checkFn(newStats)) {
        const { data: alreadyUnlocked } = await supabase
          .from('user_skins').select('skin_id').eq('user_id', userId).eq('skin_id', auraId).maybeSingle();
        if (!alreadyUnlocked) {
          await supabase.from('user_skins').insert({ user_id: userId, skin_id: auraId });
          auraUnlocked.push(auraId);
        }
      }
    }

    // Small coins/gems reward for boss rush
    const coinsEarned = Math.floor((score || 0) / 100);
    const gemsEarned  = bossesDefeated || 0;
    await supabase.from('users').update({ coins: user.coins + coinsEarned, gems: user.gems + gemsEarned }).eq('id', userId);

    res.json({ success: true, data: { coinsEarned, gemsEarned, auraUnlocked } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.get('/boss-rush-stats', async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const { data: stats } = await supabase.from('boss_rush_stats').select('*').eq('user_id', userId).maybeSingle();
    const { data: skins  } = await supabase.from('user_skins').select('skin_id').eq('user_id', userId);
    const ownedSkins = (skins || []).map(s => s.skin_id);
    const auraStatus = {};
    for (const auraId of Object.keys(BR_AURA_CONDITIONS)) {
      auraStatus[auraId] = ownedSkins.includes(auraId);
    }
    res.json({ success: true, data: { stats: stats || {}, auraStatus } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// Returns the ids unlocked by this run that the player did not have before.
async function checkAchievements(supabase, userId, stats) {
  const { score, wave } = stats;
  const enemiesKilled = stats.enemiesKilled || 0;
  const toUnlock = [];
  if (score >= 1000) toUnlock.push('score_1k');
  if (score >= 10000) toUnlock.push('score_10k');
  if (score >= 100000) toUnlock.push('score_100k');
  if (score >= 1000000) toUnlock.push('score_1m');
  if (wave >= 5) toUnlock.push('wave_5');
  if (wave >= 10) toUnlock.push('wave_10');
  if (wave >= 25) toUnlock.push('wave_25');
  if (wave >= 50) toUnlock.push('wave_50');
  if (enemiesKilled >= 100) toUnlock.push('kills_100');
  if (enemiesKilled >= 500) toUnlock.push('kills_500');
  if ((stats.maxChain || 0) >= 50) toUnlock.push('chain_50');
  if ((stats.maxChain || 0) >= 150) toUnlock.push('chain_150');
  if ((stats.perfectWaves || 0) >= 5) toUnlock.push('perfect_5');
  if ((stats.grazes || 0) >= 100) toUnlock.push('graze_100');
  if ((stats.medals || 0) >= 50) toUnlock.push('medals_50');
  if (stats.weaponMax) toUnlock.push('weapon_max');
  if (!toUnlock.length) return [];

  let owned = new Set();
  try {
    const { data } = await supabase.from('achievements').select('achievement_id').eq('user_id', userId);
    if (Array.isArray(data)) owned = new Set(data.map(a => a.achievement_id));
  } catch (e) {
    // Non-fatal: worst case the client shows an already-owned trophy as new
  }

  await Promise.all(
    toUnlock.map(achId =>
      supabase.rpc('unlock_achievement', { p_user_id: userId, p_achievement_id: achId })
    )
  );
  return toUnlock.filter(id => !owned.has(id));
}

module.exports = router;
