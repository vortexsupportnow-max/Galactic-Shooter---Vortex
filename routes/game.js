const express = require('express');
const bcrypt = require('bcryptjs');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');
const { generateRecoveryCode, hashRecoveryCode } = require('../lib/recoveryCode');
const userLock = require('../middleware/userLock');
const { startRun, consumeRun } = require('../lib/runSession');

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
  br_eternal_nemesis:{ id: 'br_eternal_nemesis', name: 'ETERNAL NEMESIS',   rarity: 'legendary', boss_rush_exclusive: true, boost: { coins_mult: 1.30, gems_mult: 1.30, score_mult: 1.50, extra_lives: 2, starting_shield: true  } }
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
const SEASON_EXCLUSIVE_ABILITIES = ['bushido_blade', 'sakura_storm', 'pesto_genovese', 'pizza_gigante'];
const SEASON_EXCLUSIVE_SKINS     = ['rising_sun', 'torii_gate', 'tricolore', 'colosseo'];
const STREAK_EXCLUSIVE_SKINS     = ['streak_inferno'];
const ABILITY_RARITY_OVERRIDES = {
  bushido_blade: 'rare',
  sakura_storm: 'epic',
  pesto_genovese: 'rare',
  pizza_gigante: 'epic'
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

// Season 2 — ITALIA. Season 1 (japan_s1) ended 2026-06-30; its pass rewards stay
// owned by whoever claimed them but are no longer obtainable.
const SEASON_ID   = 'italy_s2';
const SEASON_NAME = 'ITALIA SEASON';
const SEASON_END  = new Date('2026-10-05T23:59:59Z');

// Season start = Aug 17 2026 (week anchor for unlocking missions)
const SEASON_START = new Date('2026-08-17T00:00:00Z');

// difficulty → pulsar/coins/gems rewards
const MISSION_REWARDS = {
  easy:   { pulsar: 400,  coins: 500,   gems: 0  },
  medium: { pulsar: 700,  coins: 1500,  gems: 5  },
  hard:   { pulsar: 1200, coins: 3000,  gems: 15 },
  epic:   { pulsar: 1800, coins: 6000,  gems: 30 }
};

// 70 missions – 10 per week for 7 weeks. Each has: id, week, difficulty, title, desc, type, target
// pulsar/reward_coins/reward_gems are derived from MISSION_REWARDS at runtime.
// NOTE: ids are prefixed per season (s2_) because user_mission_progress is keyed by
// mission_id alone — reusing Season 1 ids would carry over completed/claimed rows.
const SEASON_MISSIONS_DEF = [
  // ── Week 1: La Partenza ──────────────────────────────────────────────────
  { id: 's2_w1_1',  week: 1, difficulty: 'easy',   title: 'Buongiorno Pilota',      desc: 'Gioca 1 partita',                      type: 'games_played',          target: 1    },
  { id: 's2_w1_2',  week: 1, difficulty: 'easy',   title: 'Antipasto',              desc: 'Abbatti 20 nemici',                    type: 'enemies_killed',        target: 20   },
  { id: 's2_w1_3',  week: 1, difficulty: 'easy',   title: 'Prima Portata',          desc: "Raggiungi l'onda 3",                   type: 'max_wave_single',       target: 3    },
  { id: 's2_w1_4',  week: 1, difficulty: 'easy',   title: 'Primi Spiccioli',        desc: 'Guadagna 300 monete in una partita',   type: 'coins_earned_session',  target: 300  },
  { id: 's2_w1_5',  week: 1, difficulty: 'medium', title: 'Il Vespista',            desc: 'Gioca 5 partite',                      type: 'games_played',          target: 5    },
  { id: 's2_w1_6',  week: 1, difficulty: 'medium', title: 'Battesimo del Fuoco',    desc: 'Abbatti 80 nemici in totale',          type: 'enemies_killed',        target: 80   },
  { id: 's2_w1_7',  week: 1, difficulty: 'medium', title: 'Sulla Via Appia',        desc: "Raggiungi l'onda 5",                   type: 'max_wave_single',       target: 5    },
  { id: 's2_w1_8',  week: 1, difficulty: 'hard',   title: 'Passo del Gran Sasso',   desc: "Raggiungi l'onda 8",                   type: 'max_wave_single',       target: 8    },
  { id: 's2_w1_9',  week: 1, difficulty: 'hard',   title: 'Bottino da Mercante',    desc: 'Guadagna 1,000 monete in una partita', type: 'coins_earned_session',  target: 1000 },
  { id: 's2_w1_10', week: 1, difficulty: 'epic',   title: 'Il Condottiero',         desc: "Raggiungi l'onda 12",                  type: 'max_wave_single',       target: 12   },

  // ── Week 2: Il Gladiatore ────────────────────────────────────────────────
  { id: 's2_w2_1',  week: 2, difficulty: 'easy',   title: "Ritorno nell'Arena",     desc: 'Gioca 3 partite',                      type: 'games_played',          target: 3    },
  { id: 's2_w2_2',  week: 2, difficulty: 'easy',   title: 'Duello nel Circo',       desc: 'Abbatti 40 nemici',                    type: 'enemies_killed',        target: 40   },
  { id: 's2_w2_3',  week: 2, difficulty: 'easy',   title: 'Armi del Gladiatore',    desc: 'Usa 2 abilità in una partita',         type: 'abilities_used_single', target: 2    },
  { id: 's2_w2_4',  week: 2, difficulty: 'easy',   title: "Tesoro dell'Arena",      desc: 'Raccogli 10 gemme in totale',          type: 'gems_collected',        target: 10   },
  { id: 's2_w2_5',  week: 2, difficulty: 'medium', title: 'Pollice Verso',          desc: 'Abbatti 180 nemici in totale',         type: 'enemies_killed',        target: 180  },
  { id: 's2_w2_6',  week: 2, difficulty: 'medium', title: 'Il Colosseo',            desc: "Raggiungi l'onda 7",                   type: 'max_wave_single',       target: 7    },
  { id: 's2_w2_7',  week: 2, difficulty: 'medium', title: 'Bottino del Circo',      desc: 'Raccogli 30 gemme in totale',          type: 'gems_collected',        target: 30   },
  { id: 's2_w2_8',  week: 2, difficulty: 'hard',   title: 'Trionfo Romano',         desc: "Raggiungi l'onda 10",                  type: 'max_wave_single',       target: 10   },
  { id: 's2_w2_9',  week: 2, difficulty: 'hard',   title: 'Retiario Esperto',       desc: 'Usa 5 abilità in una partita',         type: 'abilities_used_single', target: 5    },
  { id: 's2_w2_10', week: 2, difficulty: 'epic',   title: 'Legione Invincibile',    desc: 'Abbatti 400 nemici in totale',         type: 'enemies_killed',        target: 400  },

  // ── Week 3: Il Rinascimento ──────────────────────────────────────────────
  { id: 's2_w3_1',  week: 3, difficulty: 'easy',   title: 'La Bottega',             desc: 'Gioca 5 partite',                      type: 'games_played',          target: 5    },
  { id: 's2_w3_2',  week: 3, difficulty: 'easy',   title: 'Pennellate di Fuoco',    desc: 'Abbatti 60 nemici',                    type: 'enemies_killed',        target: 60   },
  { id: 's2_w3_3',  week: 3, difficulty: 'easy',   title: 'Firenze',                desc: "Raggiungi l'onda 5",                   type: 'max_wave_single',       target: 5    },
  { id: 's2_w3_4',  week: 3, difficulty: 'easy',   title: 'Il Mecenate',            desc: 'Guadagna 500 monete in una partita',   type: 'coins_earned_session',  target: 500  },
  { id: 's2_w3_5',  week: 3, difficulty: 'medium', title: "Opera d'Arte",           desc: 'Abbatti 300 nemici in totale',         type: 'enemies_killed',        target: 300  },
  { id: 's2_w3_6',  week: 3, difficulty: 'medium', title: 'La Cupola',              desc: "Raggiungi l'onda 10",                  type: 'max_wave_single',       target: 10   },
  { id: 's2_w3_7',  week: 3, difficulty: 'medium', title: "Fiorini d'Oro",          desc: 'Raccogli 60 gemme in totale',          type: 'gems_collected',        target: 60   },
  { id: 's2_w3_8',  week: 3, difficulty: 'hard',   title: 'Il Genio di Vinci',      desc: "Raggiungi l'onda 13",                  type: 'max_wave_single',       target: 13   },
  { id: 's2_w3_9',  week: 3, difficulty: 'hard',   title: 'Banco dei Medici',       desc: 'Guadagna 2,000 monete in una partita', type: 'coins_earned_session',  target: 2000 },
  { id: 's2_w3_10', week: 3, difficulty: 'epic',   title: 'Capolavoro',             desc: 'Abbatti 700 nemici in totale',         type: 'enemies_killed',        target: 700  },

  // ── Week 4: Il Doge ──────────────────────────────────────────────────────
  { id: 's2_w4_1',  week: 4, difficulty: 'easy',   title: 'Rotta per Venezia',      desc: 'Gioca 8 partite',                      type: 'games_played',          target: 8    },
  { id: 's2_w4_2',  week: 4, difficulty: 'easy',   title: 'Cannoni della Laguna',   desc: 'Abbatti 80 nemici',                    type: 'enemies_killed',        target: 80   },
  { id: 's2_w4_3',  week: 4, difficulty: 'easy',   title: 'Maschere e Inganni',     desc: 'Usa 3 abilità in una partita',         type: 'abilities_used_single', target: 3    },
  { id: 's2_w4_4',  week: 4, difficulty: 'easy',   title: 'Perle della Laguna',     desc: 'Raccogli 20 gemme',                    type: 'gems_collected',        target: 20   },
  { id: 's2_w4_5',  week: 4, difficulty: 'medium', title: 'Arsenale Veneziano',     desc: 'Abbatti 500 nemici in totale',         type: 'enemies_killed',        target: 500  },
  { id: 's2_w4_6',  week: 4, difficulty: 'medium', title: 'Ponte dei Sospiri',      desc: "Raggiungi l'onda 12",                  type: 'max_wave_single',       target: 12   },
  { id: 's2_w4_7',  week: 4, difficulty: 'medium', title: 'Mercante di Rialto',     desc: 'Gioca 15 partite in totale',           type: 'games_played',          target: 15   },
  { id: 's2_w4_8',  week: 4, difficulty: 'hard',   title: 'Il Carnevale',           desc: "Raggiungi l'onda 15",                  type: 'max_wave_single',       target: 15   },
  { id: 's2_w4_9',  week: 4, difficulty: 'hard',   title: 'Tesoro di San Marco',    desc: 'Raccogli 100 gemme in totale',         type: 'gems_collected',        target: 100  },
  { id: 's2_w4_10', week: 4, difficulty: 'epic',   title: 'Il Doge',                desc: 'Abbatti 1,000 nemici in totale',       type: 'enemies_killed',        target: 1000 },

  // ── Week 5: La Dolce Vita ────────────────────────────────────────────────
  { id: 's2_w5_1',  week: 5, difficulty: 'easy',   title: 'Passeggiata a Roma',     desc: 'Gioca 5 partite',                      type: 'games_played',          target: 5    },
  { id: 's2_w5_2',  week: 5, difficulty: 'easy',   title: 'Notte in Via Veneto',    desc: 'Abbatti 100 nemici',                   type: 'enemies_killed',        target: 100  },
  { id: 's2_w5_3',  week: 5, difficulty: 'easy',   title: 'Fontana di Trevi',       desc: "Raggiungi l'onda 6",                   type: 'max_wave_single',       target: 6    },
  { id: 's2_w5_4',  week: 5, difficulty: 'easy',   title: 'Vita da Star',           desc: 'Guadagna 800 monete in una partita',   type: 'coins_earned_session',  target: 800  },
  { id: 's2_w5_5',  week: 5, difficulty: 'medium', title: 'Paparazzi',              desc: 'Abbatti 700 nemici in totale',         type: 'enemies_killed',        target: 700  },
  { id: 's2_w5_6',  week: 5, difficulty: 'medium', title: 'Cinecittà',              desc: "Raggiungi l'onda 14",                  type: 'max_wave_single',       target: 14   },
  { id: 's2_w5_7',  week: 5, difficulty: 'medium', title: 'Regista Provetto',       desc: 'Usa 8 abilità in una partita',         type: 'abilities_used_single', target: 8    },
  { id: 's2_w5_8',  week: 5, difficulty: 'hard',   title: 'Il Sorpasso',            desc: "Raggiungi l'onda 18",                  type: 'max_wave_single',       target: 18   },
  { id: 's2_w5_9',  week: 5, difficulty: 'hard',   title: 'Milano da Bere',         desc: 'Guadagna 3,500 monete in una partita', type: 'coins_earned_session',  target: 3500 },
  { id: 's2_w5_10', week: 5, difficulty: 'epic',   title: 'La Dolce Vita',          desc: 'Abbatti 1,500 nemici in totale',       type: 'enemies_killed',        target: 1500 },

  // ── Week 6: Il Vulcano ───────────────────────────────────────────────────
  { id: 's2_w6_1',  week: 6, difficulty: 'easy',   title: 'Ai Piedi del Vesuvio',   desc: 'Gioca 5 partite',                      type: 'games_played',          target: 5    },
  { id: 's2_w6_2',  week: 6, difficulty: 'easy',   title: 'Colata Lavica',          desc: 'Abbatti 100 nemici',                   type: 'enemies_killed',        target: 100  },
  { id: 's2_w6_3',  week: 6, difficulty: 'easy',   title: "Fuoco dell'Etna",        desc: 'Usa 5 abilità in una partita',         type: 'abilities_used_single', target: 5    },
  { id: 's2_w6_4',  week: 6, difficulty: 'easy',   title: 'Gemme di Ossidiana',     desc: 'Raccogli 30 gemme',                    type: 'gems_collected',        target: 30   },
  { id: 's2_w6_5',  week: 6, difficulty: 'medium', title: 'Pioggia di Cenere',      desc: 'Abbatti 1,000 nemici in totale',       type: 'enemies_killed',        target: 1000 },
  { id: 's2_w6_6',  week: 6, difficulty: 'medium', title: 'Stromboli',              desc: "Raggiungi l'onda 16",                  type: 'max_wave_single',       target: 16   },
  { id: 's2_w6_7',  week: 6, difficulty: 'medium', title: 'Sentiero dei Crateri',   desc: 'Gioca 25 partite in totale',           type: 'games_played',          target: 25   },
  { id: 's2_w6_8',  week: 6, difficulty: 'hard',   title: 'Eruzione',               desc: "Raggiungi l'onda 20",                  type: 'max_wave_single',       target: 20   },
  { id: 's2_w6_9',  week: 6, difficulty: 'hard',   title: 'Tesoro di Pompei',       desc: 'Raccogli 200 gemme in totale',         type: 'gems_collected',        target: 200  },
  { id: 's2_w6_10', week: 6, difficulty: 'epic',   title: 'Ira del Vesuvio',        desc: 'Abbatti 2,500 nemici in totale',       type: 'enemies_killed',        target: 2500 },

  // ── Week 7: Campione d'Italia ────────────────────────────────────────────
  { id: 's2_w7_1',  week: 7, difficulty: 'easy',   title: 'Ultimo Giro',            desc: 'Gioca 5 partite',                      type: 'games_played',          target: 5    },
  { id: 's2_w7_2',  week: 7, difficulty: 'easy',   title: 'Assalto Azzurro',        desc: 'Abbatti 150 nemici',                   type: 'enemies_killed',        target: 150  },
  { id: 's2_w7_3',  week: 7, difficulty: 'easy',   title: 'Girone Finale',          desc: "Raggiungi l'onda 8",                   type: 'max_wave_single',       target: 8    },
  { id: 's2_w7_4',  week: 7, difficulty: 'easy',   title: 'Catenaccio',             desc: 'Usa 5 abilità in una partita',         type: 'abilities_used_single', target: 5    },
  { id: 's2_w7_5',  week: 7, difficulty: 'medium', title: 'Contropiede',            desc: 'Abbatti 1,500 nemici in totale',       type: 'enemies_killed',        target: 1500 },
  { id: 's2_w7_6',  week: 7, difficulty: 'medium', title: 'Semifinale',             desc: "Raggiungi l'onda 18",                  type: 'max_wave_single',       target: 18   },
  { id: 's2_w7_7',  week: 7, difficulty: 'medium', title: 'Maratona Tricolore',     desc: 'Gioca 35 partite in totale',           type: 'games_played',          target: 35   },
  { id: 's2_w7_8',  week: 7, difficulty: 'hard',   title: 'La Finale',              desc: "Raggiungi l'onda 25",                  type: 'max_wave_single',       target: 25   },
  { id: 's2_w7_9',  week: 7, difficulty: 'hard',   title: "Coppa d'Oro",            desc: 'Raccogli 350 gemme in totale',         type: 'gems_collected',        target: 350  },
  { id: 's2_w7_10', week: 7, difficulty: 'epic',   title: "Campione d'Italia",      desc: 'Abbatti 4,000 nemici in totale',       type: 'enemies_killed',        target: 4000 }
];

// Attach reward fields from MISSION_REWARDS based on difficulty
const SEASON_MISSIONS = SEASON_MISSIONS_DEF.map(m => ({
  ...m,
  pulsar:        MISSION_REWARDS[m.difficulty].pulsar,
  reward_coins:  MISSION_REWARDS[m.difficulty].coins,
  reward_gems:   MISSION_REWARDS[m.difficulty].gems
}));

// Pass rewards per tier (each tier unlocked at pulsar threshold)
const PASS_TIERS = [
  { tier: 1,  pulsar: 1000,  reward: { type: 'coins',   amount: 1000 } },
  { tier: 2,  pulsar: 2000,  reward: { type: 'gems',    amount: 20 } },
  { tier: 3,  pulsar: 3500,  reward: { type: 'coins',   amount: 2500 } },
  { tier: 4,  pulsar: 5000,  reward: { type: 'gems',    amount: 40 } },
  { tier: 5,  pulsar: 6500,  reward: { type: 'coins',   amount: 4000 } },
  { tier: 6,  pulsar: 8000,  reward: { type: 'ability', abilityId: 'pesto_genovese' } },
  { tier: 7,  pulsar: 9500,  reward: { type: 'gems',    amount: 60 } },
  { tier: 8,  pulsar: 11000, reward: { type: 'coins',   amount: 6000 } },
  { tier: 9,  pulsar: 13000, reward: { type: 'skin',    skinId: 'tricolore' } },
  { tier: 10, pulsar: 15000, reward: { type: 'gems',    amount: 80 } },
  { tier: 11, pulsar: 17000, reward: { type: 'coins',   amount: 8000 } },
  { tier: 12, pulsar: 19000, reward: { type: 'gems',    amount: 100 } },
  { tier: 13, pulsar: 21000, reward: { type: 'coins',   amount: 10000 } },
  { tier: 14, pulsar: 23000, reward: { type: 'ability', abilityId: 'pizza_gigante' } },
  { tier: 15, pulsar: 25000, reward: { type: 'gems',    amount: 120 } },
  { tier: 16, pulsar: 27000, reward: { type: 'coins',   amount: 12000 } },
  { tier: 17, pulsar: 29000, reward: { type: 'gems',    amount: 150 } },
  { tier: 18, pulsar: 31000, reward: { type: 'coins',   amount: 15000 } },
  { tier: 19, pulsar: 33000, reward: { type: 'gems',    amount: 180 } },
  { tier: 20, pulsar: 35000, reward: { type: 'coins',   amount: 18000 } },
  { tier: 21, pulsar: 37000, reward: { type: 'gems',    amount: 200 } },
  { tier: 22, pulsar: 39000, reward: { type: 'coins',   amount: 22000 } },
  { tier: 23, pulsar: 41000, reward: { type: 'gems',    amount: 250 } },
  { tier: 24, pulsar: 43000, reward: { type: 'coins',   amount: 28000 } },
  { tier: 25, pulsar: 44500, reward: { type: 'gems',    amount: 300 } },
  { tier: 26, pulsar: 46000, reward: { type: 'coins',   amount: 35000 } },
  { tier: 27, pulsar: 47500, reward: { type: 'gems',    amount: 350 } },
  { tier: 28, pulsar: 48500, reward: { type: 'coins',   amount: 45000 } },
  { tier: 29, pulsar: 49500, reward: { type: 'gems',    amount: 400 } },
  { tier: 30, pulsar: 50000, reward: { type: 'skin',    skinId: 'colosseo' } }
];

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

  return { ok: true, stats };
}

function getCurrentSeasonWeek() {
  const now = Date.now();
  const ms = now - SEASON_START.getTime();
  if (ms < 0) return 0;
  return Math.min(Math.floor(ms / (7 * 24 * 60 * 60 * 1000)) + 1, 7);
}

function isSeasonActive() {
  return Date.now() < SEASON_END.getTime();
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function getStreakStatus(streakCurrent, lastClaim) {
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const canClaim = lastClaim !== today;
  const nextDay = streakCurrent + 1;
  // Find reward for next claim day (capped at 30, then cycles)
  const rewardDay = ((nextDay - 1) % 30) + 1;
  const reward = STREAK_REWARDS.find(r => r.day === rewardDay) || { type: 'coins', amount: 100 };
  return {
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

async function fetchUserProfileData(supabase, userId) {
  const [userResult, abilitiesResult, achievementsResult, skinsResult, passResult, missionsResult] = await Promise.all([
    supabase
      .from('users')
      .select('id, nickname, coins, gems, games_played, max_score, max_wave, created_at, last_wheel_spin_at, free_mystery_crates, free_void_crates, equipped_skin, free_skin_crates, streak_current, streak_last_claim, role')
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
    wheel_available: getWheelAvailability(userResult.data.last_wheel_spin_at),
    streak: getStreakStatus(userResult.data.streak_current || 0, userResult.data.streak_last_claim),
    abilities: abilitiesResult.data || [],
    achievements: achievementsResult.data || [],
    skins: (skinsResult.data || []).map(s => s.skin_id),
    season_pass: {
      season_id: SEASON_ID,
      season_name: SEASON_NAME,
      season_end: SEASON_END.toISOString(),
      current_week: getCurrentSeasonWeek(),
      active: isSeasonActive(),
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
      .select('nickname, max_score, max_wave, games_played, coins, gems, equipped_skin')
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

    const { error: trimErr } = await supabase.rpc('trim_user_scores', { p_user_id: userId, p_keep: 10 });
    if (trimErr) console.warn('trim_user_scores failed (non-fatal):', trimErr.message);

    // Update season mission progress (non-fatal)
    if (isSeasonActive()) {
      updateMissionProgress(supabase, userId, {
        score,
        wave,
        enemiesKilled: enemiesKilled || 0,
        gemsCollected: gemsCollected || 0,
        coinsEarned,
        abilitiesUsed: abilitiesUsed || 0
      }).catch(e => console.warn('mission progress update failed (non-fatal):', e.message));
    }

    res.json({ success: true, data: { coinsEarned, gemsEarned, newMaxScore, newMaxWave, newAchievements } });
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
      .select('coins, gems, streak_current, streak_last_claim')
      .eq('id', userId)
      .single();
    if (userErr) throw new Error(userErr.message);

    const today = new Date().toISOString().slice(0, 10);
    if (user.streak_last_claim === today) {
      return res.json({ success: false, error: 'Already claimed today' });
    }

    // Check if streak continues or resets
    let newStreak;
    if (user.streak_last_claim) {
      const lastDate = new Date(user.streak_last_claim);
      const todayDate = new Date(today);
      const diffDays = Math.floor((todayDate - lastDate) / (24 * 60 * 60 * 1000));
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
      .select('coins, gems, last_wheel_spin_at, free_mystery_crates, free_void_crates')
      .eq('id', userId)
      .single();
    if (userErr) throw new Error(userErr.message);

    const availability = getWheelAvailability(user.last_wheel_spin_at);
    if (!availability.canSpin) {
      return res.json({
        success: false,
        error: 'Wheel not ready yet',
        data: availability
      });
    }

    const reward = pickWheelReward();
    const userUpdate = { last_wheel_spin_at: new Date().toISOString() };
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

    const nextSpinAt = new Date(new Date(userUpdate.last_wheel_spin_at).getTime() + WHEEL_COOLDOWN_MS).toISOString();

    res.json({
      success: true,
      data: {
        segmentId: reward.id,
        reward: rewardData,
        nextSpinAt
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

async function updateMissionProgress(supabase, userId, { score, wave, enemiesKilled, gemsCollected, coinsEarned, abilitiesUsed }) {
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

    const [passResult, missionsResult] = await Promise.all([
      supabase.from('user_season_pass')
        .select('pulsar, claimed_tiers')
        .eq('user_id', userId)
        .eq('season_id', SEASON_ID)
        .maybeSingle(),
      supabase.from('user_mission_progress')
        .select('mission_id, progress, completed, reward_claimed')
        .eq('user_id', userId)
    ]);

    const currentWeek = getCurrentSeasonWeek();
    const missionProgress = missionsResult.data || [];

    res.json({
      success: true,
      data: {
        season_id: SEASON_ID,
        season_name: SEASON_NAME,
        season_end: SEASON_END.toISOString(),
        current_week: currentWeek,
        active: isSeasonActive(),
        pulsar: passResult.data?.pulsar || 0,
        claimed_tiers: passResult.data?.claimed_tiers || [],
        missions: SEASON_MISSIONS.map(m => {
          const prog = missionProgress.find(p => p.mission_id === m.id);
          return {
            ...m,
            unlocked: m.week <= currentWeek,
            progress: prog?.progress || 0,
            completed: prog?.completed || false,
            reward_claimed: prog?.reward_claimed || false
          };
        }),
        tiers: PASS_TIERS
      }
    });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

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

    res.json({ success: true, data: {
      pulsarEarned: mission.pulsar,
      totalPulsar: newPulsar,
      coinsEarned: mission.reward_coins || 0,
      gemsEarned:  mission.reward_gems  || 0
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

    res.json({
      success: true,
      data: {
        claimedCount: missionIds.length,
        missionIds,
        pulsarEarned,
        totalPulsar,
        coinsEarned,
        gemsEarned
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
    const { tier } = req.body;
    const supabase = getDB();
    const userId = req.user.userId;

    const tierDef = PASS_TIERS.find(t => t.tier === tier);
    if (!tierDef) return res.json({ success: false, error: 'Invalid tier' });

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

    const newClaimedTiers = [...claimedTiers, tierKey];
    await supabase.from('user_season_pass')
      .update({ claimed_tiers: newClaimedTiers })
      .eq('user_id', userId)
      .eq('season_id', SEASON_ID);

    const { data: user } = await supabase.from('users').select('coins, gems').eq('id', userId).single();
    const reward = tierDef.reward;
    let rewardDesc = '';

    if (reward.type === 'coins') {
      await supabase.from('users').update({ coins: (user.coins || 0) + reward.amount }).eq('id', userId);
      rewardDesc = `+${reward.amount} monete`;
    } else if (reward.type === 'gems') {
      await supabase.from('users').update({ gems: (user.gems || 0) + reward.amount }).eq('id', userId);
      rewardDesc = `+${reward.amount} gemme`;
    } else if (reward.type === 'ability') {
      const { data: existing } = await supabase.from('user_abilities')
        .select('level').eq('user_id', userId).eq('ability_id', reward.abilityId).maybeSingle();
      if (!existing) {
        await supabase.from('user_abilities').insert({ user_id: userId, ability_id: reward.abilityId, level: 1 });
      } else if (existing.level < 10) {
        await supabase.from('user_abilities').update({ level: existing.level + 1 })
          .eq('user_id', userId).eq('ability_id', reward.abilityId);
      }
      rewardDesc = `Abilità: ${reward.abilityId.replace(/_/g, ' ')}`;
    } else if (reward.type === 'skin') {
      const { data: ownedSkin } = await supabase.from('user_skins')
        .select('skin_id').eq('user_id', userId).eq('skin_id', reward.skinId).maybeSingle();
      if (!ownedSkin) {
        await supabase.from('user_skins').insert({ user_id: userId, skin_id: reward.skinId });
      }
      rewardDesc = `Aura: ${SKINS[reward.skinId]?.name || reward.skinId}`;
    }

    res.json({ success: true, data: { tier, reward, rewardDesc } });
  } catch (err) {
    return fail(res, err, `game${req.path}`);
  }
});

// ── Boss Rush Mode ────────────────────────────────────────────────────────────

// A Boss Rush run is exactly 5 bosses; everything else is derived from that.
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
