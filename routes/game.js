const express = require('express');
const bcrypt = require('bcryptjs');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');
const { generateRecoveryCode, hashRecoveryCode } = require('../lib/recoveryCode');
const userLock = require('../middleware/userLock');
const { startRun, consumeRun } = require('../lib/runSession');
const S = require('../lib/season');
const C = require('../lib/campaign');
const D = require('../lib/daily');
const RUN_SESSION = require('../lib/runSession');
const Social = require('./social');
const PS = require('../lib/profileStyle');
const Mastery = require('../lib/mastery');
const { EXCHANGE_OFFERS, offerView } = require('../lib/exchange');

const ABILITY_COLUMNS = 'ability_id, level, stars, fragments, mastery, mastery_xp';
const AURA_COLUMNS = 'skin_id, stars, fragments';

const router = express.Router();

const CRATE_TYPES = {
  mystery: {
    cost: 10,
    abilitiesCount: 1,
    pool: [
      ...Array(50).fill('common'),
      ...Array(30).fill('rare'),
      ...Array(20).fill('epic')
    ]
  },
  galactic: {
    cost: 50,
    abilitiesCount: 2,
    pool: [
      ...Array(20).fill('common'),
      ...Array(40).fill('rare'),
      ...Array(40).fill('epic')
    ]
  },
  void: {
    cost: 150,
    abilitiesCount: 3,
    pool: [
      ...Array(10).fill('rare'),
      ...Array(90).fill('epic')
    ]
  }
};

const ABILITIES_BY_RARITY = {
  common: ['shield', 'speed_boost', 'triple_shot', 'frag_bomb', 'rapid_fire', 'heal', 'spread_shot', 'homing', 'missile_salvo', 'tractor_beam'],
  rare: ['laser', 'magnetic_field', 'clone', 'time_slow', 'piercing', 'overcharge', 'drone'],
  epic: ['black_hole', 'emp', 'rain_of_fire', 'chain_lightning', 'vortex'],
  legendary: ['god_mode', 'nuke', 'time_warp', 'phoenix', 'storm']
};

// What crates, the wheel and the 30-day streak can give: every ability except
// the ones earned in the campaign and the character tasks (lib/campaign.js).
// Legendaries are all locked, so a 'legendary' roll falls back to epic.
const DROP_POOL = Object.fromEntries(Object.entries(ABILITIES_BY_RARITY)
  .map(([rarity, ids]) => [rarity, ids.filter(id => !C.LOCKED_ABILITIES[id])]));
function dropPool(rarity) {
  return DROP_POOL[rarity] && DROP_POOL[rarity].length ? DROP_POOL[rarity] : DROP_POOL.epic;
}

const WHEEL_COOLDOWN_MS = 12 * 60 * 60 * 1000;
const WHEEL_REWARDS = [
  { id: 'coins', kind: 'coins', amount: 750, weight: 28, title: 'MONETE', description: '[[coin]] +750 MONETE' },
  { id: 'gems', kind: 'gems', amount: 25, weight: 22, title: 'GEMME', description: '[[gem]] +25 GEMME' },
  { id: 'ability_common', kind: 'ability', rarity: 'common', weight: 16, title: 'ABILITÀ COMUNE', description: 'Sblocca o potenzia un’abilità COMUNE' },
  { id: 'ability_rare', kind: 'ability', rarity: 'rare', weight: 12, title: 'ABILITÀ RARA', description: 'Sblocca o potenzia un’abilità RARA' },
  { id: 'ability_epic', kind: 'ability', rarity: 'epic', weight: 8, title: 'ABILITÀ EPICA', description: 'Sblocca o potenzia un’abilità EPICA' },
  { id: 'ability_epic_2', kind: 'ability', rarity: 'epic', weight: 4, title: 'ABILITÀ EPICA', description: 'Sblocca o potenzia un’abilità EPICA' },
  { id: 'crate_mystery', kind: 'crate', crateType: 'mystery', weight: 7, title: 'CASSA MYSTERY', description: '[[geode]] Cassa Mystery gratis' },
  { id: 'crate_void', kind: 'crate', crateType: 'void', weight: 3, title: 'CASSA VOID', description: '[[ring]] Cassa Void gratis' }
];
const RARITY_IT = { common: 'COMUNE', rare: 'RARA', epic: 'EPICA', legendary: 'LEGGENDARIA' };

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
  // Streak-exclusive (day 30 reward — NOT obtainable from crates)
  streak_inferno:    { id: 'streak_inferno',     name: 'Streak Inferno',    rarity: 'legendary', streak_exclusive: true, boost: { coins_mult: 1.35, gems_mult: 1.35, score_mult: 1.30, extra_lives: 2, starting_shield: true  } },
  // Campaign auras (Lunar Mission rewards — NOT obtainable from crates)
  br_singularity:    { id: 'br_singularity',     name: 'SINGULARITY',       rarity: 'legendary', campaign_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.40, extra_lives: 0, starting_shield: false } },
  br_nova_crown:     { id: 'br_nova_crown',      name: 'NOVA CROWN',        rarity: 'legendary', campaign_exclusive: true, boost: { coins_mult: 1.40, gems_mult: 1.40, score_mult: 1.00, extra_lives: 0, starting_shield: false } },
  br_void_wraith:    { id: 'br_void_wraith',     name: 'VOID WRAITH',       rarity: 'legendary', campaign_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.35, extra_lives: 1, starting_shield: false } },
  br_binary_star:    { id: 'br_binary_star',     name: 'BINARY STAR',       rarity: 'legendary', campaign_exclusive: true, boost: { coins_mult: 1.20, gems_mult: 1.20, score_mult: 1.20, extra_lives: 0, starting_shield: true  } },
  br_eternal_nemesis:{ id: 'br_eternal_nemesis', name: 'ETERNAL NEMESIS',   rarity: 'legendary', campaign_exclusive: true, boost: { coins_mult: 1.30, gems_mult: 1.30, score_mult: 1.50, extra_lives: 2, starting_shield: true  } },
  // WELCOME 2027 · Winter Season (pass, calendar, missions and streak — see lib/season.js)
  ...S.SEASON_SKINS
};

const SKINS_BY_RARITY = {
  common:    ['aurora', 'solar_flare', 'ice_storm', 'toxic_drift'],
  rare:      ['phantom', 'crimson_nova', 'nebula', 'thunder'],
  epic:      ['void_wraith', 'celestial', 'quantum_rift'],
  legendary: ['galactic_overlord']
  // Note: season, streak and campaign auras are excluded — never from crates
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
const SEASON_EXCLUSIVE_ABILITIES = Object.keys(S.SEASON_ABILITIES);
const SEASON_EXCLUSIVE_SKINS     = Object.keys(S.SEASON_SKINS).filter(id => S.SEASON_SKINS[id].season_exclusive);
const STREAK_EXCLUSIVE_SKINS     = ['streak_inferno', 'north_star'];
const ABILITY_RARITY_OVERRIDES = { ...S.SEASON_ABILITIES };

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
  { day: 27, type: 'ability', rarity: 'epic' },
  { day: 28, type: 'gems',    amount: 25 },
  { day: 29, type: 'coins',   amount: 3000 },
  { day: 30, type: 'skin',    skinId: 'streak_inferno' }
];
const CLAIM_ALL_MISSIONS_LOCKS = new Set();
const CLAIM_MISSION_LOCKS = new Set();

// ── Season Pass ───────────────────────────────────────────────────────────────

// Season 3 — WELCOME 2027 · Winter Season. All of its data (dates, missions,
// tiers, advent calendar, 14-day streak) lives in lib/season.js. The older
// seasons' rewards were removed with the Dec 2026 relaunch reset.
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
    return { ok: false, error: 'Dati della partita non validi' };
  }
  if (score < 0 || wave < 1 || wave > MAX_WAVE) {
    return { ok: false, error: 'Dati della partita non validi' };
  }

  const stats = {
    score: Math.floor(score),
    wave: Math.floor(wave),
    enemiesKilled: toCount(raw.enemiesKilled),
    gemsCollected: toCount(raw.gemsCollected),
    abilitiesUsed: toCount(raw.abilitiesUsed)
  };

  if (stats.score > stats.wave * MAX_SCORE_PER_WAVE) {
    return { ok: false, error: 'Partita rifiutata: punteggio non plausibile' };
  }
  if (stats.enemiesKilled > stats.wave * MAX_ENEMIES_PER_WAVE + 100) {
    return { ok: false, error: 'Partita rifiutata: nemici abbattuti non plausibili' };
  }
  // Gems drop from kills (plus a few from bosses/milestones), never out of nowhere.
  if (stats.gemsCollected > stats.enemiesKilled + 50) {
    return { ok: false, error: 'Partita rifiutata: gemme non plausibili' };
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

// One copy of an ability: unlock it, add a star fragment/star, or (fully
// maxed: 5 stars + mastery 5) convert it into gems. Writes the ability row;
// the caller adds `gemsCompensation` to the user's gems.
async function grantAbilityCopy(supabase, userId, abilityId) {
  const rarity = getAbilityRarity(abilityId);
  const { data: existing, error: existingErr } = await supabase
    .from('user_abilities')
    .select(ABILITY_COLUMNS)
    .eq('user_id', userId)
    .eq('ability_id', abilityId)
    .maybeSingle();
  if (existingErr) throw new Error(existingErr.message);

  const title = `ABILITÀ ${RARITY_IT[rarity] || rarity.toUpperCase()}`;
  if (!existing) {
    const { error: insertErr } = await supabase.from('user_abilities')
      .insert({ user_id: userId, ability_id: abilityId, level: 1, stars: 1, mastery: 0, fragments: 0, mastery_xp: 0 });
    if (insertErr) throw new Error(insertErr.message);
    return { abilityId, rarity, level: 1, stars: 1, alreadyOwned: false, maxedOut: false, starUp: false, title,
      description: `Sbloccata: ${abilityLabel(abilityId)}` };
  }

  const state = Mastery.abilityState(existing, rarity);
  const next = Mastery.addCopy(state);
  if (next.maxed) {
    // Already at 5 stars: a copy has nothing left to add, so it becomes gems.
    const gems = Mastery.MAXED_ABILITY_GEMS[rarity] || 1;
    const why = Mastery.abilityMaxed(state) ? 'è già al MAX' : 'ha già 5 stelle';
    return { abilityId, rarity, level: state.level, stars: state.stars, alreadyOwned: true, maxedOut: true,
      starUp: false, gemsCompensation: gems, title,
      description: `${abilityLabel(abilityId)} ${why}: convertita in [[gem]] ${gems}` };
  }
  const level = next.stars + state.mastery;
  const { error: updateErr } = await supabase.from('user_abilities')
    .update({ stars: next.stars, fragments: next.fragments, mastery: state.mastery, mastery_xp: state.mastery_xp, level })
    .eq('user_id', userId).eq('ability_id', abilityId);
  if (updateErr) throw new Error(updateErr.message);
  return { abilityId, rarity, level, stars: next.stars, fragments: next.fragments, alreadyOwned: true, maxedOut: false,
    starUp: next.starUp, title,
    description: next.starUp
      ? `${abilityLabel(abilityId)} sale a ${next.stars} stelle`
      : `${abilityLabel(abilityId)}: frammento ${next.fragments}/${next.stars} per la stella ${next.stars + 1}` };
}

async function grantAbilityReward(supabase, userId, rarity) {
  return grantAbilityCopy(supabase, userId, pickRandom(dropPool(rarity)));
}

// One copy of an aura: unlock it, add a fragment/star, or (5 stars) convert
// it into coins. Writes the user_skins row; the caller adds the coins.
async function grantAuraCopy(supabase, userId, skinId) {
  const rarity = SKINS[skinId]?.rarity || 'common';
  const { data: owned, error } = await supabase.from('user_skins')
    .select(AURA_COLUMNS).eq('user_id', userId).eq('skin_id', skinId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!owned) {
    const { error: insErr } = await supabase.from('user_skins').insert({ user_id: userId, skin_id: skinId, stars: 1, fragments: 0 });
    if (insErr) throw new Error(insErr.message);
    return { skinId, rarity, newSkin: true, stars: 1, starUp: false };
  }
  const next = Mastery.addCopy(Mastery.auraState(owned));
  if (next.maxed) {
    return { skinId, rarity, newSkin: false, stars: next.stars, coinsCompensation: Mastery.MAXED_AURA_COINS[rarity] || 500 };
  }
  const { error: upErr } = await supabase.from('user_skins').update({ stars: next.stars, fragments: next.fragments })
    .eq('user_id', userId).eq('skin_id', skinId);
  if (upErr) throw new Error(upErr.message);
  return { skinId, rarity, newSkin: false, stars: next.stars, fragments: next.fragments, starUp: next.starUp };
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
    case 'coins':   return `[[coin]] +${thousands(n)} MONETE`;
    case 'gems':    return `[[gem]] +${thousands(n)} GEMME`;
    case 'crate':   return `[[geode]] ${n}x CASSA ${r.crateType === 'void' ? 'VOID' : 'MYSTERY'}`;
    case 'spins':   return `[[meteor]] +${n} ${n === 1 ? 'LANCIO' : 'LANCI'} FIONDA`;
    case 'tokens':  return `[[up]] +${n} ${n === 1 ? 'GETTONE' : 'GETTONI'} POTENZIAMENTO`;
    case 'ability': return `[[spark]] ABILITÀ: ${abilityLabel(r.abilityId)}`;
    case 'skin':    return `[[aura]] AURA: ${(SKINS[r.skinId]?.name || r.skinId).toUpperCase()}`;
    case 'badge':   return `[[medal]] BADGE: ${S.BADGES[r.badgeId]?.label || r.badgeId}`;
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
      const copy = await grantAbilityCopy(supabase, userId, r.abilityId);
      item.level = copy.level;
      item.stars = copy.stars;
      if (copy.gemsCompensation) {
        item.gemsCompensation = copy.gemsCompensation;
        add('gems', copy.gemsCompensation);
        item.description += ` già a 5 stelle · [[gem]] +${copy.gemsCompensation}`;
      } else if (copy.alreadyOwned) {
        item.description += copy.starUp ? ` · ${copy.stars} stelle` : ` · frammento stella`;
      }
    } else if (r.type === 'skin') {
      const copy = await grantAuraCopy(supabase, userId, r.skinId);
      if (copy.newSkin) item.newSkin = true;
      item.stars = copy.stars;
      if (copy.coinsCompensation) {
        item.coinsCompensation = copy.coinsCompensation;
        add('coins', copy.coinsCompensation);
        item.description += ` già a 5 stelle · [[coin]] +${thousands(copy.coinsCompensation)}`;
      } else if (!copy.newSkin) {
        item.description += copy.starUp ? ` · ${copy.stars} stelle` : ` · frammento stella`;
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
      .select(`id, nickname, coins, gems, games_played, max_score, max_wave, created_at, last_wheel_spin_at, free_mystery_crates, free_void_crates, equipped_skin, free_skin_crates, role, bonus_wheel_spins, upgrade_tokens, badges, campaign, profile_style, loadouts, ${STREAK_USER_COLUMNS}`)
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('user_abilities')
      .select(ABILITY_COLUMNS)
      .eq('user_id', userId),
    supabase
      .from('achievements')
      .select('achievement_id, unlocked_at')
      .eq('user_id', userId),
    supabase
      .from('user_skins')
      .select(AURA_COLUMNS)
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
    loadouts: cleanLoadouts(userResult.data.loadouts),
    style: PS.resolve(userResult.data.profile_style, userResult.data),
    style_options: PS.options(userResult.data),
    // Classic runs drop ship parts once Bullone's tasks are open and unfinished
    parts_hunt: C.taskUnlocked('bullone', (userResult.data.campaign || {}).stars || {})
      && C.taskOf(userResult.data.campaign, 'bullone').i < C.TASKS.bullone.chain.length,
    wheel_available: getWheelAvailability(userResult.data.last_wheel_spin_at),
    streak: getStreakStatus(userResult.data),
    abilities: (abilitiesResult.data || []).map(r => {
      const rarity = getAbilityRarity(r.ability_id);
      return Mastery.abilityView(r.ability_id, Mastery.abilityState(r, rarity), rarity);
    }),
    achievements: achievementsResult.data || [],
    skins: (skinsResult.data || []).map(s => s.skin_id),
    skin_stars: Object.fromEntries((skinsResult.data || []).map(s => {
      const st = Mastery.auraState(s);
      return [s.skin_id, { stars: st.stars, fragments: st.fragments, copies_next: Mastery.copiesToNextStar(st) }];
    })),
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

// Per-ability uses sent with a run ({ abilityId: n }): only owned abilities,
// at most one use every MASTERY_MIN_MS of real run time each, and never more
// than the run's total ability count. Returns the abilities whose XP changed.
const MASTERY_MIN_MS = 4000;
const MASTERY_MIN_RUN_MS = 60000;   // shorter runs give no MAESTRIA XP
const MASTERY_MAX_IDS = 4;          // Q/E/R + the bonus slot F
const MIN_PAID_RUN_MS = 15000;      // shorter runs pay no coins/gems
const MAX_PAID_KILLS_PER_SEC = 4;
const MAX_PAID_COINS_PER_SEC = 3;
async function applyMasteryXp(supabase, userId, rawUses, totalUsed, elapsedMs, wave) {
  if (!rawUses || typeof rawUses !== 'object' || Array.isArray(rawUses)) return [];
  if (elapsedMs != null && elapsedMs < MASTERY_MIN_RUN_MS) return [];
  const perAbilityCap = Math.floor((elapsedMs == null ? 600000 : elapsedMs) / MASTERY_MIN_MS);
  let budget = Math.max(0, Math.min(Math.floor(totalUsed), wave * 6));
  const uses = {};
  for (const [id, n] of Object.entries(rawUses).slice(0, MASTERY_MAX_IDS)) {
    if (!KNOWN_ABILITY_IDS.has(id)) continue;
    const k = Math.min(toCount(n), perAbilityCap, budget);
    if (k > 0) { uses[id] = k; budget -= k; }
  }
  const ids = Object.keys(uses);
  if (!ids.length) return [];
  const { data: rows, error } = await supabase.from('user_abilities')
    .select(ABILITY_COLUMNS).eq('user_id', userId).in('ability_id', ids);
  if (error) throw new Error(error.message);
  const changed = [];
  for (const row of rows || []) {
    const rarity = getAbilityRarity(row.ability_id);
    const state = Mastery.abilityState(row, rarity);
    const xp = Mastery.addMasteryXp(state, uses[row.ability_id]);
    if (xp === state.mastery_xp && row.stars != null) continue;
    const { error: upErr } = await supabase.from('user_abilities')
      .update({ stars: state.stars, fragments: state.fragments, mastery: state.mastery, mastery_xp: xp, level: state.level })
      .eq('user_id', userId).eq('ability_id', row.ability_id);
    if (upErr) throw new Error(upErr.message);
    const view = Mastery.abilityView(row.ability_id, { ...state, mastery_xp: xp }, rarity);
    view.ready = view.mastery_need > 0 && xp >= view.mastery_need;
    view.gained = xp - state.mastery_xp;
    changed.push(view);
  }
  return changed;
}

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
    // Payouts only trust what the server can bound: a run shorter than
    // MIN_PAID_RUN_MS pays nothing (start-run + save-score in a loop used to
    // mint currency), kills are capped by real time, the score part is capped
    // per wave and gems by the kills that could have dropped them.
    const runSecs = run.elapsed == null ? Infinity : run.elapsed / 1000;
    const paid = runSecs * 1000 >= MIN_PAID_RUN_MS;
    const killsPaid = Math.min(enemiesKilled || 0, Math.floor(runSecs * MAX_PAID_KILLS_PER_SEC) + 20);
    // and the total never outruns real play time (an idle start-run/save loop
    // earns no more per minute than honest play)
    const coinsEarned = paid
      ? Math.floor(Math.min(wave * 40 + killsPaid * 2 + Math.min(score / 500, wave * 40), 60 + runSecs * MAX_PAID_COINS_PER_SEC) * coinsMult)
      : 0;

    let gemsEarned = 0;
    if (paid) {
      const gemsCap = Math.min(Math.floor(killsPaid * 0.2) + Math.floor(wave / 5) + 3, 3 + Math.floor(runSecs / 20));
      gemsEarned = Math.min(Math.max(0, Math.floor(gemsCollected)), gemsCap);
      gemsEarned += Math.floor(wave / 5);
      const milestoneWaves = [3, 5, 10, 20];
      for (const mw of milestoneWaves) {
        if (wave >= mw && user.max_wave < mw) {
          gemsEarned += 5;
        }
      }
      gemsEarned = Math.floor(gemsEarned * gemsMult);
    }

    const { error: updateErr } = await supabase
      .from('users')
      .update({
        max_score: newMaxScore,
        max_wave: newMaxWave,
        games_played: user.games_played + 1,
        coins: user.coins + coinsEarned,
        gems: user.gems + gemsEarned,
        // shared later with "batti il mio record" (routes/social.js)
        last_run: { score, wave, kills: enemiesKilled || 0, at: new Date().toISOString() }
      })
      .eq('id', userId);
    if (updateErr) throw new Error(updateErr.message);

    // A run started from a share link also goes on that challenge's board
    const challenge = req.body.challenge
      ? await Social.recordClassicChallenge(supabase, userId, user.nickname, req.body.challenge, score, wave)
      : null;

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

    // MAESTRIA: each use of an owned ability in the run is 1 XP (non-fatal)
    let mastery = null;
    try {
      mastery = await applyMasteryXp(supabase, userId, req.body.abilityUses, abilitiesUsed || 0, run.elapsed, wave);
    } catch (e) {
      console.warn('mastery xp update failed (non-fatal):', e.message);
    }

    const { error: trimErr } = await supabase.rpc('trim_user_scores', { p_user_id: userId, p_keep: 10 });
    if (trimErr) console.warn('trim_user_scores failed (non-fatal):', trimErr.message);

    res.json({ success: true, data: { coinsEarned, gemsEarned, newMaxScore, newMaxWave, newAchievements, tasksChanged, challenge, mastery } });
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

    if (existing) return res.json({ success: false, error: 'Premio del tutorial già riscattato' });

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
      if (!next.canClaim) return res.json({ success: false, error: 'Già riscattato oggi' });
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
      return res.json({ success: false, error: 'Già riscattato oggi' });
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
      rewardResult.description = `[[coin]] +${rewardDef.amount} COINS`;
    } else if (rewardDef.type === 'gems') {
      userUpdate.gems = (user.gems || 0) + rewardDef.amount;
      rewardResult.amount = rewardDef.amount;
      rewardResult.description = `[[gem]] +${rewardDef.amount} GEMS`;
    } else if (rewardDef.type === 'ability') {
      const abilityResult = await grantAbilityReward(supabase, userId, rewardDef.rarity);
      rewardResult.abilityData = abilityResult;
      rewardResult.description = abilityResult.description;
      if (abilityResult.gemsCompensation) {
        userUpdate.gems = (user.gems || 0) + abilityResult.gemsCompensation;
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
        rewardResult.description = `[[fire]] AURA LEGGENDARIA ESCLUSIVA: STREAK INFERNO`;
        rewardResult.newSkin = true;
      } else {
        // Already has the skin — give coin compensation
        const compensation = 25000;
        userUpdate.coins = (user.coins || 0) + compensation;
        rewardResult.skinId = rewardDef.skinId;
        rewardResult.description = `Streak Inferno già posseduta — [[coin]] +${compensation}`;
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
    if (!user) return res.json({ success: false, error: 'Utente non trovato' });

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

// Scheda pilota: title, frame and emblem (cosmetic, lib/profileStyle.js)
router.post('/profile-style', userLock('profile-style'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const { data: user, error } = await supabase.from('users')
      .select('badges, max_wave, max_score, games_played, profile_style')
      .eq('id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!user) return res.json({ success: false, error: 'Utente non trovato' });
    const body = req.body || {};
    const r = PS.validate({ title: body.title, frame: body.frame, emblem: body.emblem }, user, user.profile_style);
    if (r.error) return res.json({ success: false, error: r.error });
    const { error: upErr } = await supabase.from('users').update({ profile_style: r.style }).eq('id', userId);
    if (upErr) throw new Error(upErr.message);
    res.json({ success: true, data: { style: r.style } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.get('/profile', async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const profile = await fetchUserProfileData(supabase, userId);

    if (!profile) return res.json({ success: false, error: 'Utente non trovato' });

    res.json({ success: true, data: profile });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// MAESTRIA: confirm the next mastery level once its XP (uses in runs) is
// full, paying coins — or an upgrade token instead (`useToken: true`).
async function confirmMastery(req, res) {
  const { abilityId } = req.body || {};
  const useToken = req.path === '/use-upgrade-token' || req.body?.useToken === true;
  if (typeof abilityId !== 'string' || !KNOWN_ABILITY_IDS.has(abilityId)) {
    return res.json({ success: false, error: 'Abilità sconosciuta' });
  }
  const supabase = getDB();
  const userId = req.user.userId;

  const { data: row, error: abErr } = await supabase.from('user_abilities')
    .select(ABILITY_COLUMNS).eq('user_id', userId).eq('ability_id', abilityId).maybeSingle();
  if (abErr) throw new Error(abErr.message);
  if (!row) return res.json({ success: false, error: 'Abilità non sbloccata' });

  const rarity = getAbilityRarity(abilityId);
  const state = Mastery.abilityState(row, rarity);
  if (state.mastery >= Mastery.MAX_MASTERY) return res.json({ success: false, error: 'Maestria già al massimo' });
  const need = Mastery.masteryXpNeeded(state.mastery);
  if (state.mastery_xp < need) {
    return res.json({ success: false, error: `Usa ancora l'abilità in partita (${state.mastery_xp}/${need})` });
  }

  const { data: user, error: userErr } = await supabase.from('users')
    .select('coins, upgrade_tokens').eq('id', userId).single();
  if (userErr) throw new Error(userErr.message);
  const cost = Mastery.masteryCost(state.mastery, rarity);
  const tokens = Number(user.upgrade_tokens || 0);
  let userPatch;
  if (useToken) {
    if (tokens < 1) return res.json({ success: false, error: 'Nessun gettone disponibile' });
    userPatch = { upgrade_tokens: tokens - 1 };
  } else {
    if ((user.coins || 0) < cost) return res.json({ success: false, error: 'Monete insufficienti' });
    userPatch = { coins: user.coins - cost };
  }
  const { error: payErr } = await supabase.from('users').update(userPatch).eq('id', userId);
  if (payErr) throw new Error(payErr.message);

  const mastery = state.mastery + 1;
  const level = state.stars + mastery;
  const { error: upErr } = await supabase.from('user_abilities')
    .update({ stars: state.stars, fragments: state.fragments, mastery, mastery_xp: 0, level })
    .eq('user_id', userId).eq('ability_id', abilityId);
  if (upErr) throw new Error(upErr.message);

  const view = Mastery.abilityView(abilityId, { ...state, mastery, mastery_xp: 0, level }, rarity);
  res.json({ success: true, data: {
    abilityId, newLevel: level, mastery, ability: view,
    coinsSpent: useToken ? 0 : cost,
    tokensLeft: useToken ? tokens - 1 : tokens
  } });
}

// SET 1/2/3: saved aura + Q/E/R loadouts (applied on the client: the aura via
// /equip-skin, the abilities into the local loadout). Only known ids are kept.
const LOADOUT_SETS = 3;
function cleanLoadouts(raw) {
  const list = Array.isArray(raw) ? raw.slice(0, LOADOUT_SETS) : [];
  const out = [];
  for (let i = 0; i < LOADOUT_SETS; i++) {
    const set = list[i];
    if (!set || typeof set !== 'object') { out.push(null); continue; }
    const skin = typeof set.skin === 'string' && (set.skin === 'default' || SKINS[set.skin]) ? set.skin : 'default';
    const abilities = (Array.isArray(set.abilities) ? set.abilities : []).slice(0, 3)
      .map(id => (typeof id === 'string' && KNOWN_ABILITY_IDS.has(id) ? id : null));
    while (abilities.length < 3) abilities.push(null);
    out.push({ skin, abilities });
  }
  return out;
}

router.post('/loadouts', userLock('loadouts'), async (req, res) => {
  try {
    const sets = cleanLoadouts(req.body?.sets);
    const { error } = await getDB().from('users').update({ loadouts: sets }).eq('id', req.user.userId);
    if (error) throw new Error(error.message);
    res.json({ success: true, data: { loadouts: sets } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/upgrade-ability', userLock('upgrade-ability'), async (req, res) => {
  try { await confirmMastery(req, res); } catch (err) { return fail(res, err, `game${req.path}`); }
});

router.post('/open-crate', userLock('open-crate'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;

    const crateType = req.body.crateType || 'mystery';
    const crate = CRATE_TYPES[crateType];
    if (!crate) return res.json({ success: false, error: 'Tipo di cassa non valido' });

    const { data: user } = await supabase
      .from('users')
      .select('coins, gems, free_mystery_crates, free_void_crates')
      .eq('id', userId)
      .single();

    const freeCrateColumn = crateType === 'mystery' ? 'free_mystery_crates' : crateType === 'void' ? 'free_void_crates' : null;
    const freeCratesAvailable = freeCrateColumn ? Number(user[freeCrateColumn] || 0) : 0;
    const usingFreeCrate = freeCratesAvailable > 0;

    if (!usingFreeCrate && user.gems < crate.cost) {
      return res.json({ success: false, error: `Gemme insufficienti (servono ${crate.cost})` });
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
    let totalGems = 0;

    for (let i = 0; i < abilitiesCount; i++) {
      const rarity = crate.pool[Math.floor(Math.random() * crate.pool.length)];
      const copy = await grantAbilityCopy(supabase, userId, pickRandom(dropPool(rarity)));
      totalGems += copy.gemsCompensation || 0;
      results.push({
        abilityId: copy.abilityId, rarity, level: copy.level, stars: copy.stars, fragments: copy.fragments || 0,
        starUp: !!copy.starUp, alreadyOwned: copy.alreadyOwned, maxedOut: copy.maxedOut,
        gemsCompensation: copy.gemsCompensation || 0
      });
    }

    if (totalGems > 0) {
      const gemsNow = usingFreeCrate ? user.gems : user.gems - crate.cost;
      const { error: gemErr } = await supabase.from('users').update({ gems: gemsNow + totalGems }).eq('id', userId);
      if (gemErr) throw new Error(gemErr.message);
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
        error: 'La fionda non è ancora pronta',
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
      if (rewardData.gemsCompensation) {
        userUpdate.gems = (user.gems || 0) + rewardData.gemsCompensation;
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

// ── Cambio valute (NEGOZIO): gems for coins, upgrade tokens, Fionda shots ─────
router.get('/exchange', (req, res) => res.json({ success: true, data: { offers: EXCHANGE_OFFERS.map(offerView) } }));

router.post('/exchange', userLock('exchange'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const offer = EXCHANGE_OFFERS.find(o => o.id === req.body?.offerId);
    if (!offer) return res.json({ success: false, error: 'Cambio non valido' });

    const { data: user, error } = await supabase
      .from('users').select('gems, coins, upgrade_tokens, bonus_wheel_spins').eq('id', userId).single();
    if (error) throw new Error(error.message);
    const gems = Number(user.gems || 0);
    if (gems < offer.gems) return res.json({ success: false, error: `Gemme insufficienti (servono ${offer.gems})` });

    // one update for both sides, so a failure can't take the gems and give nothing
    const patch = { gems: gems - offer.gems, [offer.column]: Number(user[offer.column] || 0) + offer.amount };
    const { error: upErr } = await supabase.from('users').update(patch).eq('id', userId);
    if (upErr) throw new Error(upErr.message);

    const after = { ...user, ...patch };
    res.json({
      success: true,
      data: { ...offerView(offer), balance: {
        gems: after.gems, coins: Number(after.coins || 0),
        upgrade_tokens: Number(after.upgrade_tokens || 0), bonus_wheel_spins: Number(after.bonus_wheel_spins || 0)
      } }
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
    if (!crate) return res.json({ success: false, error: 'Tipo di cassa aura non valido' });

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
        return res.json({ success: false, error: `Monete insufficienti (servono ${crate.costCoins})` });
      }
      if (user.gems < crate.costGems) {
        return res.json({ success: false, error: `Gemme insufficienti (servono ${crate.costGems})` });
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

    const copy = await grantAuraCopy(supabase, userId, skinId);
    const existing = !copy.newSkin;
    const coinsCompensation = copy.coinsCompensation || 0;
    if (coinsCompensation) {
      const { data: userData } = await supabase.from('users').select('coins').eq('id', userId).single();
      await supabase.from('users').update({ coins: (userData?.coins || 0) + coinsCompensation }).eq('id', userId);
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
        stars: copy.stars,
        fragments: copy.fragments || 0,
        starUp: !!copy.starUp,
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

    if (!SKINS[skinId]) return res.json({ success: false, error: 'Aura sconosciuta' });

    const { data: owned } = await supabase
      .from('user_skins')
      .select('skin_id')
      .eq('user_id', userId)
      .eq('skin_id', skinId)
      .maybeSingle();

    if (!owned) return res.json({ success: false, error: 'Aura non posseduta' });

    const { error } = await supabase.from('users').update({ equipped_skin: skinId }).eq('id', userId);
    if (error) throw new Error(error.message);

    res.json({ success: true, data: { equipped_skin: skinId } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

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

router.post('/claim-mission-reward', userLock('missions'), async (req, res) => {
  const userId = req.user.userId;
  const { missionId } = req.body;
  const lockKey = `${userId}:${missionId}`;
  if (CLAIM_MISSION_LOCKS.has(lockKey)) {
    return res.json({ success: false, error: 'Riscatto già in corso' });
  }
  CLAIM_MISSION_LOCKS.add(lockKey);
  try {
    const supabase = getDB();

    const mission = SEASON_MISSIONS.find(m => m.id === missionId);
    if (!mission) return res.json({ success: false, error: 'Missione sconosciuta' });

    if (mission.week > getCurrentSeasonWeek()) {
      return res.json({ success: false, error: 'Missione non ancora sbloccata' });
    }

    const { data: prog } = await supabase.from('user_mission_progress')
      .select('completed, reward_claimed')
      .eq('user_id', userId)
      .eq('mission_id', missionId)
      .maybeSingle();

    if (!prog?.completed) return res.json({ success: false, error: 'Missione non completata' });
    if (prog.reward_claimed) return res.json({ success: false, error: 'Premio già riscattato' });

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

router.post('/claim-all-mission-rewards', userLock('missions'), async (req, res) => {
  const userId = req.user.userId;
  if (CLAIM_ALL_MISSIONS_LOCKS.has(userId)) {
    return res.json({ success: false, error: 'Riscatto già in corso' });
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
      return res.json({ success: false, error: 'Nessun premio missione da riscattare' });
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
    if (!tierDef) return res.json({ success: false, error: 'Livello del pass non valido' });
    if (tierDef.part === 2 && !S.isPart2()) {
      return res.json({ success: false, error: 'Disponibile dal 28 dicembre' });
    }

    const { data: passRow } = await supabase.from('user_season_pass')
      .select('pulsar, claimed_tiers')
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID)
      .maybeSingle();

    if (!passRow) return res.json({ success: false, error: 'Nessun dato del pass' });

    const claimedTiers = passRow.claimed_tiers || [];
    const tierKey = `tier_${tier}`;

    if (claimedTiers.includes(tierKey)) return res.json({ success: false, error: 'Livello del pass già riscattato' });
    if (passRow.pulsar < tierDef.pulsar) return res.json({ success: false, error: 'Pulsar insufficienti' });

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

// Every tier the player has the Pulsar for (and that is open: part 2 waits for
// its date), claimed in one write. Same checks as /claim-pass-tier.
router.post('/claim-all-pass-tiers', userLock('claim-pass-tier'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const { data: passRow } = await supabase.from('user_season_pass')
      .select('pulsar, claimed_tiers')
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID)
      .maybeSingle();
    if (!passRow) return res.json({ success: false, error: 'Nessun dato del pass' });

    const claimedTiers = passRow.claimed_tiers || [];
    const part2 = S.isPart2();
    const ready = PASS_TIERS.filter(t =>
      !claimedTiers.includes(`tier_${t.tier}`) &&
      passRow.pulsar >= t.pulsar &&
      (t.part !== 2 || part2));
    if (!ready.length) return res.json({ success: false, error: 'Nessun livello del pass da riscattare' });

    const { error: claimErr } = await supabase.from('user_season_pass')
      .update({ claimed_tiers: [...claimedTiers, ...ready.map(t => `tier_${t.tier}`)] })
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID);
    if (claimErr) throw new Error(claimErr.message);

    const items = await grantRewards(supabase, userId, ready.map(t => t.reward));
    res.json({
      success: true,
      data: { tiers: ready.map(t => t.tier), rewards: items, rewardDescs: items.map(i => i.description) }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── The pass is gone: what was earned in it is delivered by itself ────────────
// The client calls this after every sign-in. It pays the completed missions and
// the reached tiers nobody claimed, in one go, and answers `delivered: false`
// when there is nothing left. Runs no longer feed the missions, so each pilot
// gets one delivery; `reward_claimed` and `claimed_tiers` are what makes sure
// of it. No end date: who comes back in months still finds theirs.
function mergeRewards(list) {
  const out = [];
  for (const r of list) {
    const same = r.amount && out.find(o => o.type === r.type && o.crateType === r.crateType);
    if (same) same.amount += r.amount;
    else out.push({ ...r });
  }
  const order = ['coins', 'gems', 'tokens', 'spins', 'crate', 'ability', 'skin', 'badge'];
  return out.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
}

router.post('/deliver-pass', userLock('deliver-pass'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const [passResult, doneResult] = await Promise.all([
      supabase.from('user_season_pass')
        .select('pulsar, claimed_tiers')
        .eq('user_id', userId).eq('season_id', SEASON_ID).maybeSingle(),
      supabase.from('user_mission_progress')
        .select('mission_id, reward_claimed')
        .eq('user_id', userId).eq('completed', true)
        .in('mission_id', SEASON_MISSIONS.map(m => m.id))
    ]);
    if (passResult.error) throw new Error(passResult.error.message);
    if (doneResult.error) throw new Error(doneResult.error.message);

    const done = doneResult.data || [];
    const waiting = new Set(done.filter(p => !p.reward_claimed).map(p => p.mission_id));
    const missions = SEASON_MISSIONS.filter(m => waiting.has(m.id));
    const pulsar = (passResult.data?.pulsar || 0) + missions.reduce((n, m) => n + (m.pulsar || 0), 0);
    const claimedTiers = passResult.data?.claimed_tiers || [];
    const part2 = S.isPart2();
    const tiers = PASS_TIERS.filter(t =>
      !claimedTiers.includes(`tier_${t.tier}`) && pulsar >= t.pulsar && (t.part !== 2 || part2));
    if (!missions.length && !tiers.length) return res.json({ success: true, data: { delivered: false } });

    const rewards = [];
    for (const m of missions) {
      if (m.reward_coins > 0) rewards.push({ type: 'coins', amount: m.reward_coins });
      if (m.reward_gems > 0) rewards.push({ type: 'gems', amount: m.reward_gems });
    }
    rewards.push(...tiers.map(t => t.reward));
    if (missions.length && done.length >= SEASON_MISSIONS.length) {
      const { data: owned, error } = await supabase.from('user_skins')
        .select('skin_id').eq('user_id', userId).eq('skin_id', S.ALL_MISSIONS_REWARD.skinId).maybeSingle();
      if (error) throw new Error(error.message);
      if (!owned) rewards.push(S.ALL_MISSIONS_REWARD);
    }

    // Marked as claimed before paying, like the single claims: never paid twice.
    const claimed_tiers = [...claimedTiers, ...tiers.map(t => `tier_${t.tier}`)];
    const { error: passErr } = passResult.data
      ? await supabase.from('user_season_pass').update({ pulsar, claimed_tiers }).eq('user_id', userId).eq('season_id', SEASON_ID)
      : await supabase.from('user_season_pass').insert({ user_id: userId, season_id: SEASON_ID, pulsar, claimed_tiers });
    if (passErr) throw new Error(passErr.message);
    if (missions.length) {
      const { error } = await supabase.from('user_mission_progress').update({ reward_claimed: true })
        .eq('user_id', userId).in('mission_id', missions.map(m => m.id));
      if (error) throw new Error(error.message);
    }

    const items = await grantRewards(supabase, userId, mergeRewards(rewards));
    res.json({ success: true, data: { delivered: true, missions: missions.length, tiers: tiers.length, rewards: items } });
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
  try { await confirmMastery(req, res); } catch (err) { return fail(res, err, `game${req.path}`); }
});

// ── Event gifts (welcome pack, PIONIERE pack, New Year) ───────────────────────
// GET lists every gift open to this pilot; `current` is the first unclaimed
// one (what the menu pops). POST claims `giftId`, or the current one if omitted.
function giftView(g, claims) {
  return {
    id: g.id, kind: g.kind, title: g.title, sub: g.sub, from: g.from, to: g.to,
    claimed: claims.includes(g.id),
    rewards: g.rewards.map(r => ({ ...r, description: describeReward(r) }))
  };
}

router.get('/event-gift', async (req, res) => {
  try {
    const { data: user, error } = await getDB().from('users')
      .select('event_claims, badges').eq('id', req.user.userId).single();
    if (error) throw new Error(error.message);
    const claims = user.event_claims || [];
    const gifts = S.giftsFor(user).map(g => giftView(g, claims));
    const current = gifts.find(g => !g.claimed) || null;
    res.json({ success: true, data: { gifts, current, open: !!current, claimed: !current && gifts.length > 0 } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/claim-event-gift', userLock('claim-event-gift'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const { data: user, error } = await supabase.from('users').select('event_claims, badges').eq('id', userId).single();
    if (error) throw new Error(error.message);
    const claims = user.event_claims || [];
    const open = S.giftsFor(user);
    const giftId = typeof req.body?.giftId === 'string' ? req.body.giftId : null;
    const g = giftId ? open.find(x => x.id === giftId) : open.find(x => !claims.includes(x.id));
    if (!g) return res.json({ success: false, error: 'Regalo non disponibile' });
    if (claims.includes(g.id)) return res.json({ success: false, error: 'Regalo già riscattato' });

    const { error: upErr } = await supabase.from('users').update({ event_claims: [...claims, g.id] }).eq('id', userId);
    if (upErr) throw new Error(upErr.message);
    const rewards = await grantRewards(supabase, userId, g.rewards);
    const next = open.find(x => x.id !== g.id && !claims.includes(x.id));
    res.json({ success: true, data: { id: g.id, title: g.title, rewards, next: next ? next.id : null } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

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
    const escortHp = toCount(body.escortHp, 0);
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
    if (obj.type === 'race' && timeMs > obj.ms) return res.json({ success: false, error: 'Obiettivo non raggiunto: tempo scaduto' });
    if (obj.type === 'escort' && (escortHp <= 0 || escortHp > obj.hp)) return res.json({ success: false, error: 'Obiettivo non raggiunto: scorta distrutta' });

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

// ===== SFIDA DEL GIORNO =====
// lib/daily.js holds the rules. One row per player per Italian day in
// daily_runs: created by /start (the ranked attempt), filled by /finish.

// Days within the claim window, as 'YYYY-MM-DD' strings, newest first
function recentDays(todayKey, n) {
  const out = [];
  for (let i = 1; i <= n; i++) out.push(new Date(Date.parse(todayKey) - i * S.DAY_MS).toISOString().slice(0, 10));
  return out;
}

async function dailyRank(supabase, row) {
  const { data, error } = await supabase.rpc('daily_rank', { p_day: row.day, p_score: row.score, p_finished_at: row.finished_at });
  if (error) throw new Error(error.message);
  const r = Array.isArray(data) ? data[0] : data;
  return { rank: Number(r && r.rank) || 1, total: Number(r && r.total) || 1 };
}

// Finished runs of the past week whose ranking prize was not claimed yet
async function dailyPrizes(supabase, userId, todayKey) {
  const days = recentDays(todayKey, D.CLAIM_DAYS);
  const { data, error } = await supabase.from('daily_runs')
    .select('id, day, score, finished_at, reward_claimed').eq('user_id', userId).in('day', days);
  if (error) throw new Error(error.message);
  const out = [];
  for (const row of data || []) {
    if (row.reward_claimed || row.score == null || !row.finished_at) continue;
    const { rank, total } = await dailyRank(supabase, row);
    out.push({ id: row.id, day: row.day, rank, total, rewards: D.rankRewards(rank) });
  }
  return out.sort((a, b) => (a.day < b.day ? 1 : -1));
}

router.get('/daily', async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const day = D.today();
    const challenge = D.challengeFor(day);
    const { data: board, error: boardErr } = await supabase.rpc('daily_board', { p_day: day });
    if (boardErr) throw new Error(boardErr.message);
    const { data: mine, error: mineErr } = await supabase.from('daily_runs')
      .select('day, score, wave, kills, started_at, finished_at').eq('user_id', userId).eq('day', day).maybeSingle();
    if (mineErr) throw new Error(mineErr.message);
    let me = null;
    if (mine) {
      me = { started: true, finished: mine.score != null, score: mine.score, wave: mine.wave };
      if (me.finished) Object.assign(me, await dailyRank(supabase, mine));
    }
    const prizes = (await dailyPrizes(supabase, userId, day))
      .map(p => ({ day: p.day, rank: p.rank, total: p.total, rewards: p.rewards.map(r => ({ ...r, description: describeReward(r) })) }));
    res.json({
      success: true,
      data: {
        ...challenge,
        // until the next Italian midnight; the client counts down from this
        msLeft: Math.max(0, Date.parse(day) + S.DAY_MS - 60 * 60 * 1000 - S.clock.now()),
        board: (board || []).slice(0, 10).map((r, i) => ({ rank: i + 1, nickname: r.nickname, score: r.score, wave: r.wave, me: r.user_id === userId })),
        me,
        prizes,
        participation: D.PARTICIPATION.map(r => ({ ...r, description: describeReward(r) })),
        rankPrizes: [1, 2, 4].map(rank => ({ rank, rewards: D.rankRewards(rank).map(describeReward) }))
      }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// The first start of the day is the ranked attempt; later ones are practice
router.post('/daily/start', userLock('daily-start'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const day = D.today();
    const { data: existing, error: exErr } = await supabase.from('daily_runs')
      .select('id').eq('user_id', userId).eq('day', day).maybeSingle();
    if (exErr) throw new Error(exErr.message);
    if (existing) return res.json({ success: true, data: { ranked: false, day } });
    const { data: user, error: userErr } = await supabase.from('users').select('nickname, is_guest').eq('id', userId).single();
    if (userErr) throw new Error(userErr.message);
    // Guests are not on the public boards: their attempts are practice
    if (user.is_guest) return res.json({ success: true, data: { ranked: false, guest: true, day } });
    const runId = Array.from(require('crypto').randomBytes(16), b => b.toString(16).padStart(2, '0')).join('');
    const { error: insErr } = await supabase.from('daily_runs').insert({
      user_id: userId, day, nickname: user.nickname, run_id: runId, started_at: new Date(S.clock.now()).toISOString()
    });
    // A unique violation means a second tab got there first: practice
    if (insErr) {
      if (insErr.code === '23505') return res.json({ success: true, data: { ranked: false, day } });
      throw new Error(insErr.message);
    }
    res.json({ success: true, data: { ranked: true, runId, day } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/daily/finish', userLock('daily-finish'), async (req, res) => {
  try {
    const body = req.body || {};
    const runId = body.runId;
    if (typeof runId !== 'string' || !/^[0-9a-f]{32}$/.test(runId)) {
      return res.json({ success: false, error: 'Sfida non registrata dal server.' });
    }
    const score = Number(body.score), wave = Number(body.wave);
    const kills = toCount(body.kills, -1);
    if (!Number.isInteger(score) || !Number.isInteger(wave) || score < 0 || wave < 1 || wave > D.DAILY_WAVES || kills < 0) {
      return res.json({ success: false, error: 'Dati della sfida non validi' });
    }
    if (score > wave * MAX_SCORE_PER_WAVE) return res.json({ success: false, error: 'Sfida rifiutata: punteggio non plausibile' });
    if (kills > wave * MAX_ENEMIES_PER_WAVE) return res.json({ success: false, error: 'Sfida rifiutata: nemici abbattuti non plausibili' });

    const supabase = getDB();
    const userId = req.user.userId;
    const { data: row, error: rowErr } = await supabase.from('daily_runs')
      .select('id, day, run_id, started_at, score').eq('user_id', userId).eq('run_id', runId).maybeSingle();
    if (rowErr) throw new Error(rowErr.message);
    if (!row || row.score != null) return res.json({ success: false, error: 'Sfida già salvata o non valida.' });

    const now = S.clock.now();
    const elapsed = now - Date.parse(row.started_at);
    if (elapsed > D.MAX_RUN_MS) return res.json({ success: false, error: 'Sfida scaduta: va conclusa entro un\'ora.' });
    if (elapsed < (wave - 1) * (RUN_SESSION.MIN_MS_PER_WAVE || 2500)) {
      return res.json({ success: false, error: 'Sfida rifiutata: troppo veloce per le ondate raggiunte' });
    }

    // Consume the run id first (conditional), so a double submit can't count twice
    const finishedAt = new Date(now).toISOString();
    const { data: done, error: upErr } = await supabase.from('daily_runs')
      .update({ run_id: null, score, wave, kills, finished_at: finishedAt })
      .eq('id', row.id).eq('run_id', runId).select('id');
    if (upErr) throw new Error(upErr.message);
    if (!done || done.length !== 1) return res.json({ success: false, error: 'Sfida già salvata o non valida.' });

    const rewards = await grantRewards(supabase, userId, D.PARTICIPATION);
    const { rank, total } = await dailyRank(supabase, { day: row.day, score, finished_at: finishedAt });
    res.json({ success: true, data: { rank, total, rewards } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

router.post('/daily/claim', userLock('daily-claim'), async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const prizes = await dailyPrizes(supabase, userId, D.today());
    const won = [];
    const results = [];
    for (const p of prizes) {
      // conditional on still unclaimed: two claims at once pay once
      const { data: marked, error } = await supabase.from('daily_runs')
        .update({ reward_claimed: true }).eq('id', p.id).eq('reward_claimed', false).select('id');
      if (error) throw new Error(error.message);
      if (!marked || marked.length !== 1) continue;
      won.push(...p.rewards);
      results.push({ day: p.day, rank: p.rank, total: p.total });
    }
    const items = won.length ? await grantRewards(supabase, userId, won) : [];
    res.json({ success: true, data: { results, rewards: items } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// Share links and the RAID LUNARE (routes/social.js)
Social.install(router, { toCount, describeReward, grantRewards, MAX_SCORE_PER_WAVE, MAX_ENEMIES_PER_WAVE });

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
