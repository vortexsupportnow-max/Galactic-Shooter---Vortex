'use strict';

// RAID LUNARE: the community boss. One boss a week (Monday 00:00 → Sunday
// 23:59, Italian time) that every player fights with a few attempts a day;
// the damage of every attempt adds up to one shared health bar. The bar is
// sized when the week starts, from how many players were active the week
// before, so a busy week and a quiet week need about the same effort each.
// Rewards are cosmetic only (profile badges), claimed after the week ends,
// and only if the boss fell: they never speed up progression.

const S = require('./season');
const C = require('./campaign');

const ATTEMPTS_PER_DAY = 3;
// A fight lasts at most this long on the client (it ends earlier if the ship
// is destroyed). Damage is checked against the time the server measured.
const ATTEMPT_MS = 120 * 1000;
// An attempt must be saved within this time from its start (pauses included)
const MAX_ATTEMPT_MS = 30 * 60 * 1000;
// Damage per second an attempt can claim, averaged over the time the server
// measured. Bot runs (Dec 2026, 2-minute attempts on 6 bosses): ~10-20k for a
// new pilot, up to ~46k with good abilities (~380/s); 1500/s is ~4x that.
const MAX_DPS = 1500;

// HP: active players of the past week × what an average player deals in a
// week (2-3 attempts at ~25k), never below a floor (25 players = 1.5M, about
// 60 attempts) so a handful of players can't finish it in one evening.
const DAMAGE_PER_PLAYER = 60000;
const MIN_PLAYERS = 25;
const MAX_HP = 2000000000; // well inside a Postgres BIGINT and a JS number

// Rotation: one of the regular bosses each week, in this order
const ROTATION = ['mega0', 'cosmic1', 'mega2', 'cosmic3', 'mega4', 'cosmic0', 'mega1', 'cosmic2', 'mega3', 'cosmic4', 'mega5'];
const FIRST_WEEK = '2026-12-14';

// Week badges (lib/season.js BADGES): everyone who hit a fallen boss, the
// top 10 damage dealers of that week, and the first.
const REWARD_BADGES = { hit: 'raid', top: 'raid_top', mvp: 'raid_mvp' };
const TOP_RANKS = 10;
// Prizes of past weeks wait this long, then expire
const CLAIM_WEEKS = 4;

// 'YYYY-MM-DD' of the Monday (Italian time) of the week that contains `ms`
function weekOf(ms = S.clock.now()) {
  const day = S.romeDay(ms);
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return new Date(Date.parse(day) - ((dow + 6) % 7) * S.DAY_MS).toISOString().slice(0, 10);
}

function weekEndMs(week) {
  return Date.parse(week) + 7 * S.DAY_MS - 60 * 60 * 1000; // next Monday 00:00 in Italy (CET)
}

function bossFor(week) {
  const n = Math.round((Date.parse(week) - Date.parse(FIRST_WEEK)) / (7 * S.DAY_MS));
  const id = ROTATION[((n % ROTATION.length) + ROTATION.length) % ROTATION.length];
  return { id, name: C.BOSS_NAMES[id] || id.toUpperCase() };
}

function hpFor(activePlayers) {
  return Math.min(MAX_HP, Math.max(MIN_PLAYERS, Number(activePlayers) || 0) * DAMAGE_PER_PLAYER);
}

// Most damage an attempt that took `elapsedMs` of real time can carry
function maxDamage(elapsedMs) {
  return Math.ceil(MAX_DPS * Math.min(ATTEMPT_MS, Math.max(0, elapsedMs)) / 1000);
}

// Badges for a player of a fallen boss, by rank among non-guests (0 = unranked)
function rewardsFor(rank) {
  const out = [{ type: 'badge', badgeId: REWARD_BADGES.hit }];
  if (rank >= 1 && rank <= TOP_RANKS) out.push({ type: 'badge', badgeId: REWARD_BADGES.top });
  if (rank === 1) out.push({ type: 'badge', badgeId: REWARD_BADGES.mvp });
  return out;
}

// The weeks before `week` whose prizes can still be claimed, newest first
function pastWeeks(week, n = CLAIM_WEEKS) {
  const out = [];
  for (let i = 1; i <= n; i++) out.push(new Date(Date.parse(week) - i * 7 * S.DAY_MS).toISOString().slice(0, 10));
  return out;
}

module.exports = {
  ATTEMPTS_PER_DAY, ATTEMPT_MS, MAX_ATTEMPT_MS, MAX_DPS, DAMAGE_PER_PLAYER, MIN_PLAYERS,
  ROTATION, REWARD_BADGES, TOP_RANKS, CLAIM_WEEKS,
  weekOf, weekEndMs, bossFor, hpFor, maxDamage, rewardsFor, pastWeeks
};
