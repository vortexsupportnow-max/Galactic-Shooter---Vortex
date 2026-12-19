'use strict';

// Ability STARS + MAESTRIA (Dec 2026 "fix e aggiunte" update).
//
// An ability's power level (the `level` column the game has always read,
// 1–10) is now stars + mastery:
//   - stars 1–5 come from duplicates: going from s to s+1 stars takes s copies
//     (1+2+3+4 = 10 copies for 5 stars, as many as the old LV 1→10 by drops);
//   - mastery 0–5 comes from using the ability in runs (XP = uses) and each
//     level is confirmed by paying coins (or an upgrade token instead of coins).
// Auras get stars too (same copy curve); they only change how the aura looks.
// A copy of something already at 5 stars (and, for abilities, mastery 5) is
// converted: abilities into gems, auras into coins.

const MAX_STARS = 5;
const MAX_MASTERY = 5;

// Uses needed to reach mastery level m+1 from m (index m).
const MASTERY_XP = [10, 25, 50, 90, 150];

const RARITY_MULT = { common: 1, rare: 2, epic: 4, legendary: 8 };

// Owner's rule for the switch-over: mastery kept from the old level is capped
// at 3 for epic/legendary and 4 for common/rare.
const MIGRATION_MASTERY_CAP = { common: 4, rare: 4, epic: 3, legendary: 3 };

// A fully maxed ability copy: gems by rarity (a mystery geode costs 10).
const MAXED_ABILITY_GEMS = { common: 1, rare: 2, epic: 4, legendary: 8 };
// A 5-star aura copy: coins by rarity (unchanged amounts).
const MAXED_AURA_COINS = { common: 500, rare: 1500, epic: 5000, legendary: 20000 };

function clampInt(v, lo, hi, dflt) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return dflt;
  return Math.max(lo, Math.min(hi, n));
}

/** Split an old LV 1–10 into stars + mastery (migration). */
function splitLevel(level, rarity) {
  const lv = clampInt(level, 1, 10, 1);
  const stars = Math.min(MAX_STARS, Math.ceil(lv / 2));
  const cap = MIGRATION_MASTERY_CAP[rarity] ?? 3;
  const mastery = Math.max(0, Math.min(lv - stars, cap));
  return { stars, mastery };
}

/** Normalise a user_abilities row (rows saved before the update have no stars). */
function abilityState(row, rarity) {
  if (!row) return null;
  let stars = row.stars;
  let mastery = row.mastery;
  if (stars == null || mastery == null) ({ stars, mastery } = splitLevel(row.level, rarity));
  stars = clampInt(stars, 1, MAX_STARS, 1);
  mastery = clampInt(mastery, 0, MAX_MASTERY, 0);
  return {
    stars,
    mastery,
    fragments: clampInt(row.fragments, 0, 99, 0),
    mastery_xp: clampInt(row.mastery_xp, 0, 1e6, 0),
    level: stars + mastery
  };
}

function auraState(row) {
  if (!row) return null;
  return { stars: clampInt(row.stars, 1, MAX_STARS, 1), fragments: clampInt(row.fragments, 0, 99, 0) };
}

/**
 * Add one copy to something with stars. Returns the new { stars, fragments }
 * and `starUp` when a star was gained, or `maxed: true` when it was already at
 * 5 stars (the copy must be converted).
 */
function addCopy(state) {
  if (state.stars >= MAX_STARS) return { ...state, maxed: true, starUp: false };
  const fragments = state.fragments + 1;
  if (fragments >= state.stars) return { ...state, stars: state.stars + 1, fragments: 0, starUp: true, maxed: false };
  return { ...state, fragments, starUp: false, maxed: false };
}

/** Copies still needed for the next star (0 at 5 stars). */
function copiesToNextStar(state) {
  return state.stars >= MAX_STARS ? 0 : state.stars - state.fragments;
}

function masteryXpNeeded(mastery) {
  return mastery >= MAX_MASTERY ? 0 : MASTERY_XP[mastery];
}

/** Coins to confirm the next mastery level. */
function masteryCost(mastery, rarity) {
  if (mastery >= MAX_MASTERY) return 0;
  return (mastery + 1) * 1000 * (RARITY_MULT[rarity] || 1);
}

/** XP after a run: banked up to the next level's need (not beyond). */
function addMasteryXp(state, uses) {
  if (state.mastery >= MAX_MASTERY) return state.mastery_xp;
  const need = masteryXpNeeded(state.mastery);
  return Math.min(need, state.mastery_xp + Math.max(0, Math.floor(uses)));
}

/** Fully maxed: 5 stars and mastery 5. */
function abilityMaxed(state) {
  return state.stars >= MAX_STARS && state.mastery >= MAX_MASTERY;
}

/** What the client gets for one owned ability. */
function abilityView(abilityId, state, rarity) {
  return {
    ability_id: abilityId,
    level: state.level,
    stars: state.stars,
    fragments: state.fragments,
    copies_next: copiesToNextStar(state),
    mastery: state.mastery,
    mastery_xp: state.mastery_xp,
    mastery_need: masteryXpNeeded(state.mastery),
    mastery_cost: masteryCost(state.mastery, rarity)
  };
}

module.exports = {
  MAX_STARS, MAX_MASTERY, MASTERY_XP, MIGRATION_MASTERY_CAP,
  MAXED_ABILITY_GEMS, MAXED_AURA_COINS,
  splitLevel, abilityState, auraState, addCopy, copiesToNextStar,
  masteryXpNeeded, masteryCost, addMasteryXp, abilityMaxed, abilityView
};
