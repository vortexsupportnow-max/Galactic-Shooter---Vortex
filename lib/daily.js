'use strict';

// SFIDA DEL GIORNO: one short run a day, the same for everyone.
// The Italian date picks the modifiers, the loadout and the seed the client
// uses for every wave's layout, so all players face the same fight. The first
// attempt of the day is the ranked one (POST /game/daily/start registers it);
// later attempts are practice and never reach the server.
// Rewards: a small participation prize when the ranked run is saved, and a
// ranking prize the next days (claimed from the daily screen).

const S = require('./season');

const DAILY_WAVES = 12;              // bosses at 5 and 10
const MAX_RUN_MS = 60 * 60 * 1000;   // a ranked run must be saved within the hour
const CLAIM_DAYS = 7;                // ranking prizes wait a week, then expire

// Modifiers: two per day, never two from the same group. The client applies
// them (public/js/daily.js); the server only names them.
const MODIFIERS = [
  { id: 'arsenal',   group: 'weapon', name: 'ARSENALE',        desc: 'Parti con l\'arma al livello 3.' },
  { id: 'scrap',     group: 'weapon', name: 'ROTTAMI',         desc: 'Arma bloccata al livello 1 fino al primo boss.' },
  { id: 'swarm',     group: 'enemies', name: 'SCIAME',         desc: 'Ondate più numerose del 40%.' },
  { id: 'elite',     group: 'enemies', name: 'NOTTE ÉLITE',    desc: 'Nemici élite tre volte più frequenti.' },
  { id: 'hail',      group: 'bullets', name: 'GRANDINE',       desc: 'Proiettili nemici più veloci del 25%.' },
  { id: 'glass',     group: 'ship',   name: 'CRISTALLO',       desc: 'Metà scafo, ma punteggio ×1,5.' },
  { id: 'onelife',   group: 'ship',   name: 'UNA VITA',        desc: 'Una sola vita, ma punteggio ×2.' },
  { id: 'nood',      group: 'score',  name: 'SENZA OVERDRIVE', desc: 'L\'Overdrive non si carica.' },
  { id: 'graze',     group: 'score',  name: 'SFIORA E VINCI',  desc: 'I graze valgono il triplo.' }
];

// Loadout: one pick from each pool, level 3, same for everyone
const LOADOUT_POOLS = [
  ['shield', 'heal', 'speed_boost', 'time_slow', 'magnetic_field'],
  ['triple_shot', 'frag_bomb', 'rapid_fire', 'spread_shot', 'homing', 'missile_salvo'],
  ['laser', 'clone', 'piercing', 'overcharge', 'drone', 'emp', 'chain_lightning', 'vortex']
];
const LOADOUT_LEVEL = 3;

const PARTICIPATION = [{ type: 'coins', amount: 200 }];
// Ranking prize by final position of the day
function rankRewards(rank) {
  if (rank === 1) return [{ type: 'gems', amount: 50 }, { type: 'crate', crateType: 'void', amount: 1 }];
  if (rank <= 3) return [{ type: 'gems', amount: 30 }, { type: 'crate', crateType: 'mystery', amount: 1 }];
  if (rank <= 10) return [{ type: 'gems', amount: 15 }];
  return [];
}

// Small deterministic PRNG (mulberry32) and a string hash, shared with the
// client so "the seed of the day" means the same numbers everywhere.
function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function today(ms = S.clock.now()) { return S.romeDay(ms); }

function challengeFor(day) {
  const seed = hashString(`vortex-daily-${day}`);
  const r = rng(seed);
  const pick = list => list[Math.floor(r() * list.length)];
  const mods = [];
  const first = pick(MODIFIERS);
  mods.push(first);
  mods.push(pick(MODIFIERS.filter(m => m.group !== first.group)));
  return {
    day,
    seed,
    waves: DAILY_WAVES,
    modifiers: mods.map(({ id, name, desc }) => ({ id, name, desc })),
    loadout: LOADOUT_POOLS.map(pool => pick(pool)),
    loadoutLevel: LOADOUT_LEVEL
  };
}

module.exports = {
  DAILY_WAVES, MAX_RUN_MS, CLAIM_DAYS, MODIFIERS, LOADOUT_POOLS, LOADOUT_LEVEL,
  PARTICIPATION, rankRewards, hashString, rng, today, challengeFor
};
