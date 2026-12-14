'use strict';

// ===== WELCOME 2027 · WINTER SEASON =====
//
// Everything that defines the season lives here: dates, missions, pass tiers,
// the advent calendar, the 14-day streak and the New Year gift. The routes in
// routes/game.js only read this data and apply the rules.
//
// Days are Italian calendar days. The whole season sits inside winter time
// (CET, UTC+1, no DST change between December and January), so a fixed +1 h
// offset gives the Rome date without depending on the runtime's time-zone data.

const DAY_MS = 24 * 60 * 60 * 1000;
const ROME_OFFSET_MS = 60 * 60 * 1000;

const SEASON = {
  id: 'winter_2027',
  name: 'WELCOME 2027',
  subtitle: 'WINTER SEASON',
  number: 3,
  start: new Date('2026-12-10T23:00:00Z'),   // Fri 11 Dec 2026, 00:00 Rome (launch brought forward from 14 Dec)
  part2: new Date('2026-12-27T23:00:00Z'),   // Mon 28 Dec 2026, 00:00 Rome
  newYear: new Date('2026-12-31T23:00:00Z'), // 1 Jan 2027, 00:00 Rome
  end: new Date('2027-01-31T22:59:59Z'),     // Sun 31 Jan 2027, 23:59:59 Rome
  weeks: 7
};

// Local runs can pretend to be any day of the season: SEASON_NOW=2026-12-24T10:00:00Z,
// and the sandbox page takes ?season=2026-12-24. Ignored in production. Tests
// replace clock.now directly.
function fakeNow() {
  if (process.env.NODE_ENV === 'production') return NaN;
  if (process.env.SEASON_NOW) return Date.parse(process.env.SEASON_NOW);
  if (typeof location !== 'undefined' && location.search) {
    const q = new URLSearchParams(location.search).get('season');
    if (q) return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(q) ? `${q}T11:00:00Z` : q);
  }
  return NaN;
}
const envNow = fakeNow();
const clockOffset = Number.isFinite(envNow) ? envNow - Date.now() : 0;
const clock = { now: () => Date.now() + clockOffset };

// 'YYYY-MM-DD' of the Italian day that contains `ms`.
function romeDay(ms = clock.now()) {
  return new Date(ms + ROME_OFFSET_MS).toISOString().slice(0, 10);
}

// Whole days between two 'YYYY-MM-DD' strings (b - a).
function dayDiff(a, b) {
  return Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
}

// 0 on 11 Dec, 1 on 12 Dec... (negative before the season)
function seasonDayIndex(ms = clock.now()) {
  return dayDiff(romeDay(SEASON.start.getTime()), romeDay(ms));
}

function isSeasonStarted(ms = clock.now()) { return ms >= SEASON.start.getTime(); }
function isSeasonActive(ms = clock.now()) { return isSeasonStarted(ms) && ms <= SEASON.end.getTime(); }
function isPart2(ms = clock.now()) { return ms >= SEASON.part2.getTime(); }

function getSeasonWeek(ms = clock.now()) {
  if (!isSeasonStarted(ms)) return 0;
  return Math.min(SEASON.weeks, Math.floor((ms - SEASON.start.getTime()) / (7 * DAY_MS)) + 1);
}

// ── Exclusive content ────────────────────────────────────────────────────────

// Ability id → rarity. None of these are in the crate pools.
const SEASON_ABILITIES = {
  snowball: 'rare',             // Palla di Neve Cosmica — pass tier 6
  orbit_garland: 'rare',        // Ghirlanda Orbitale — advent calendar, 25 Dec
  midnight_fireworks: 'epic',   // Fuochi di Mezzanotte — pass tier 18 (part 2)
  stellar_toast: 'legendary'    // Brindisi Stellare — pass tier 25 (part 2)
};

const NO_SHIELD = false;
const SEASON_SKINS = {
  comet_sleigh:    { id: 'comet_sleigh',    name: 'Slitta Cometa',  rarity: 'epic',      season_exclusive: true, boost: { coins_mult: 1.15, gems_mult: 1.00, score_mult: 1.10, extra_lives: 0, starting_shield: NO_SHIELD } },
  aurora_borealis: { id: 'aurora_borealis', name: 'Aurora Boreale', rarity: 'legendary', season_exclusive: true, boost: { coins_mult: 1.25, gems_mult: 1.25, score_mult: 1.00, extra_lives: 1, starting_shield: true } },
  midnight:        { id: 'midnight',        name: 'Mezzanotte',     rarity: 'epic',      season_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.15, score_mult: 1.15, extra_lives: 0, starting_shield: NO_SHIELD } },
  space_reindeer:  { id: 'space_reindeer',  name: 'Renna Spaziale', rarity: 'legendary', season_exclusive: true, boost: { coins_mult: 1.30, gems_mult: 1.20, score_mult: 1.20, extra_lives: 1, starting_shield: NO_SHIELD } },
  north_star:      { id: 'north_star',      name: 'Stella Polare',  rarity: 'legendary', streak_exclusive: true, boost: { coins_mult: 1.00, gems_mult: 1.00, score_mult: 1.25, extra_lives: 1, starting_shield: true } }
};

const BADGES = {
  og26:    { id: 'og26',    label: 'OG 26' },
  // Given by db/reset_2026.sql to every account that existed before the relaunch
  pioneer: { id: 'pioneer', label: 'PIONIERE' },
  // RAID LUNARE (lib/raid.js): hit a boss that fell, top 10 of its week, first
  raid:     { id: 'raid',     label: 'RAID' },
  raid_top: { id: 'raid_top', label: 'TOP 10 RAID' },
  raid_mvp: { id: 'raid_mvp', label: 'MVP RAID' }
};

// ── Missions ─────────────────────────────────────────────────────────────────
// 10 per week (4 easy, 3 medium, 2 hard, 1 epic). Ids are new so progress from
// older seasons (keyed by mission id alone) never carries over.
// New types: grazes_total, perfect_waves (waves cleared without a hit) and
// fury_boss_kills (bosses finished while in FURIA).

const MISSION_REWARDS = {
  easy:   { pulsar: 400,  coins: 500,  gems: 0  },
  medium: { pulsar: 700,  coins: 1500, gems: 5  },
  hard:   { pulsar: 1200, coins: 3000, gems: 15 },
  epic:   { pulsar: 1800, coins: 6000, gems: 30 }
};

const M = (week, n, difficulty, title, desc, type, target) =>
  ({ id: `w27_w${week}_${n}`, week, difficulty, title, desc, type, target });

const MISSIONS_DEF = [
  // ── Week 1: Prima Neve ──
  M(1, 1,  'easy',   'Primi Fiocchi',          'Gioca 1 partita',                              'games_played',          1),
  M(1, 2,  'easy',   'Palle di Neve',          'Abbatti 25 nemici',                            'enemies_killed',        25),
  M(1, 3,  'easy',   'Pista Battuta',          "Raggiungi l'onda 3",                           'max_wave_single',       3),
  M(1, 4,  'easy',   'Sfiorare il Gelo',       'Fai 20 graze',                                 'grazes_total',          20),
  M(1, 5,  'medium', 'Slittino',               'Gioca 5 partite',                              'games_played',          5),
  M(1, 6,  'medium', 'Bufera',                 'Abbatti 120 nemici in totale',                 'enemies_killed',        120),
  M(1, 7,  'medium', 'Ghiaccio Sottile',       'Completa 2 onde senza essere colpito',         'perfect_waves',         2),
  M(1, 8,  'hard',   'Il Primo Gigante',       'Sconfiggi 1 boss in FURIA',                    'fury_boss_kills',       1),
  M(1, 9,  'hard',   'Tredicesima',            'Guadagna 1,000 monete in una partita',         'coins_earned_session',  1000),
  M(1, 10, 'epic',   'Valanga',                "Raggiungi l'onda 12",                          'max_wave_single',       12),

  // ── Week 2: La Vigilia ──
  M(2, 1,  'easy',   'Lista dei Regali',       'Gioca 3 partite',                              'games_played',          3),
  M(2, 2,  'easy',   'Addobbi',                'Abbatti 50 nemici',                            'enemies_killed',        50),
  M(2, 3,  'easy',   'Pacchetti',              'Raccogli 10 gemme',                            'gems_collected',        10),
  M(2, 4,  'easy',   'Lucine',                 'Usa 3 abilità in una partita',                 'abilities_used_single', 3),
  M(2, 5,  'medium', 'Fuoco nel Camino',       'Abbatti 250 nemici in totale',                 'enemies_killed',        250),
  M(2, 6,  'medium', 'Corsa ai Regali',        "Raggiungi l'onda 8",                           'max_wave_single',       8),
  M(2, 7,  'medium', 'Danza tra i Fiocchi',    'Fai 100 graze in totale',                      'grazes_total',          100),
  M(2, 8,  'hard',   'Notte Silenziosa',       'Completa 6 onde senza essere colpito',         'perfect_waves',         6),
  M(2, 9,  'hard',   'Il Ladro di Natale',     'Sconfiggi 3 boss in FURIA',                    'fury_boss_kills',       3),
  M(2, 10, 'epic',   'Vigilia di Fuoco',       "Raggiungi l'onda 15",                          'max_wave_single',       15),

  // ── Week 3: Brindisi ──
  M(3, 1,  'easy',   "Ultimi dell'Anno",       'Gioca 5 partite',                              'games_played',          5),
  M(3, 2,  'easy',   'Coriandoli',             'Abbatti 80 nemici',                            'enemies_killed',        80),
  M(3, 3,  'easy',   'Conto alla Rovescia',    "Raggiungi l'onda 5",                           'max_wave_single',       5),
  M(3, 4,  'easy',   'Botti',                  'Usa 5 abilità in una partita',                 'abilities_used_single', 5),
  M(3, 5,  'medium', 'Cenone',                 'Guadagna 1,500 monete in una partita',         'coins_earned_session',  1500),
  M(3, 6,  'medium', 'Lenticchie',             'Raccogli 40 gemme in totale',                  'gems_collected',        40),
  M(3, 7,  'medium', 'Stelle Filanti',         'Fai 250 graze in totale',                      'grazes_total',          250),
  M(3, 8,  'hard',   'Mezzanotte',             "Raggiungi l'onda 18",                          'max_wave_single',       18),
  M(3, 9,  'hard',   'Capodanno Pulito',       'Completa 12 onde senza essere colpito',        'perfect_waves',         12),
  M(3, 10, 'epic',   'Anno Nuovo, Boss Nuovo', 'Sconfiggi 6 boss in FURIA',                    'fury_boss_kills',       6),

  // ── Week 4: La Befana ──
  M(4, 1,  'easy',   'Calza Piena',            'Gioca 5 partite',                              'games_played',          5),
  M(4, 2,  'easy',   'Carbone',                'Abbatti 100 nemici',                           'enemies_killed',        100),
  M(4, 3,  'easy',   'Scopa Volante',          'Fai 60 graze',                                 'grazes_total',          60),
  M(4, 4,  'easy',   'Dolcetti',               'Raccogli 20 gemme',                            'gems_collected',        20),
  M(4, 5,  'medium', 'Volo Notturno',          'Abbatti 400 nemici in totale',                 'enemies_killed',        400),
  M(4, 6,  'medium', 'Camino Stretto',         "Raggiungi l'onda 12",                          'max_wave_single',       12),
  M(4, 7,  'medium', "La Calza d'Oro",         'Guadagna 2,000 monete in una partita',         'coins_earned_session',  2000),
  M(4, 8,  'hard',   'Tutte le Feste',         'Completa 15 onde senza essere colpito',        'perfect_waves',         15),
  M(4, 9,  'hard',   'Porta Via',              "Raggiungi l'onda 20",                          'max_wave_single',       20),
  M(4, 10, 'epic',   'La Befana',              'Sconfiggi 10 boss in FURIA',                   'fury_boss_kills',       10),

  // ── Week 5: Ghiaccio Profondo ──
  M(5, 1,  'easy',   'Disgelo',                'Gioca 5 partite',                              'games_played',          5),
  M(5, 2,  'easy',   'Stalattiti',             'Abbatti 120 nemici',                           'enemies_killed',        120),
  M(5, 3,  'easy',   'Cristalli',              'Usa 6 abilità in una partita',                 'abilities_used_single', 6),
  M(5, 4,  'easy',   'Brina',                  'Fai 100 graze',                                'grazes_total',          100),
  M(5, 5,  'medium', 'Era Glaciale',           'Abbatti 700 nemici in totale',                 'enemies_killed',        700),
  M(5, 6,  'medium', 'Lago Ghiacciato',        'Raccogli 80 gemme in totale',                  'gems_collected',        80),
  M(5, 7,  'medium', 'Iceberg',                "Raggiungi l'onda 14",                          'max_wave_single',       14),
  M(5, 8,  'hard',   'Zero Assoluto',          'Fai 600 graze in totale',                      'grazes_total',          600),
  M(5, 9,  'hard',   'Cuore di Ghiaccio',      'Sconfiggi 8 boss in FURIA',                    'fury_boss_kills',       8),
  M(5, 10, 'epic',   'Permafrost',             "Raggiungi l'onda 22",                          'max_wave_single',       22),

  // ── Week 6: Aurora ──
  M(6, 1,  'easy',   'Luci del Nord',          'Gioca 5 partite',                              'games_played',          5),
  M(6, 2,  'easy',   'Vento Solare',           'Abbatti 150 nemici',                           'enemies_killed',        150),
  M(6, 3,  'easy',   'Cielo Verde',            "Raggiungi l'onda 8",                           'max_wave_single',       8),
  M(6, 4,  'easy',   'Polvere di Stelle',      'Raccogli 30 gemme',                            'gems_collected',        30),
  M(6, 5,  'medium', 'Tempesta Magnetica',     'Abbatti 1,000 nemici in totale',               'enemies_killed',        1000),
  M(6, 6,  'medium', 'Danza Boreale',          'Completa 10 onde senza essere colpito',        'perfect_waves',         10),
  M(6, 7,  'medium', 'Notte Polare',           'Gioca 20 partite in totale',                   'games_played',          20),
  M(6, 8,  'hard',   'Cortina di Luce',        'Guadagna 3,000 monete in una partita',         'coins_earned_session',  3000),
  M(6, 9,  'hard',   'Aurora Piena',           "Raggiungi l'onda 22",                          'max_wave_single',       22),
  M(6, 10, 'epic',   'Corona Boreale',         'Sconfiggi 15 boss in FURIA',                   'fury_boss_kills',       15),

  // ── Week 7: Benvenuto 2027 ──
  M(7, 1,  'easy',   'Ultima Discesa',         'Gioca 5 partite',                              'games_played',          5),
  M(7, 2,  'easy',   'Ultima Bufera',          'Abbatti 150 nemici',                           'enemies_killed',        150),
  M(7, 3,  'easy',   'Ghiaccio Vivo',          'Fai 150 graze',                                'grazes_total',          150),
  M(7, 4,  'easy',   'Saluti',                 'Usa 8 abilità in una partita',                 'abilities_used_single', 8),
  M(7, 5,  'medium', 'Bilancio',               'Abbatti 1,500 nemici in totale',               'enemies_killed',        1500),
  M(7, 6,  'medium', 'Buoni Propositi',        'Completa 20 onde senza essere colpito',        'perfect_waves',         20),
  M(7, 7,  'medium', 'Calendario Nuovo',       "Raggiungi l'onda 16",                          'max_wave_single',       16),
  M(7, 8,  'hard',   'Neve Eterna',            'Raccogli 200 gemme in totale',                 'gems_collected',        200),
  M(7, 9,  'hard',   "Leggenda d'Inverno",     "Raggiungi l'onda 25",                          'max_wave_single',       25),
  M(7, 10, 'epic',   'Benvenuto 2027',         'Sconfiggi 20 boss in FURIA',                   'fury_boss_kills',       20)
];

const MISSIONS = MISSIONS_DEF.map(m => ({
  ...m,
  pulsar: MISSION_REWARDS[m.difficulty].pulsar,
  reward_coins: MISSION_REWARDS[m.difficulty].coins,
  reward_gems: MISSION_REWARDS[m.difficulty].gems
}));

// Completing (and claiming) every mission of the season gives this aura.
const ALL_MISSIONS_REWARD = { type: 'skin', skinId: 'space_reindeer' };

// ── Pass ─────────────────────────────────────────────────────────────────────
// One pass for the whole season. Part-2 tiers are visible from day one and
// claimable from 28 Dec. All missions together are worth 55,300 Pulsar.

const T = (tier, pulsar, reward, part = 1) => ({ tier, pulsar, part, reward });
const PASS_TIERS = [
  T(1,  800,   { type: 'coins', amount: 1000 }),
  T(2,  1600,  { type: 'gems',  amount: 15 }),
  T(3,  2600,  { type: 'crate', crateType: 'mystery', amount: 1 }),
  T(4,  3600,  { type: 'coins', amount: 2000 }),
  T(5,  4800,  { type: 'spins', amount: 1 }),
  T(6,  6000,  { type: 'ability', abilityId: 'snowball' }),
  T(7,  7200,  { type: 'gems',  amount: 30 }),
  T(8,  8400,  { type: 'coins', amount: 4000 }),
  T(9,  9600,  { type: 'crate', crateType: 'mystery', amount: 2 }),
  T(10, 11000, { type: 'gems',  amount: 50 }),
  T(11, 12400, { type: 'spins', amount: 2 }),
  T(12, 13800, { type: 'skin',  skinId: 'comet_sleigh' }),
  T(13, 15200, { type: 'coins', amount: 6000 }),
  T(14, 16600, { type: 'gems',  amount: 70 }),
  T(15, 18000, { type: 'crate', crateType: 'void', amount: 1 }),
  T(16, 19500, { type: 'coins', amount: 8000 }, 2),
  T(17, 21000, { type: 'spins', amount: 2 }, 2),
  T(18, 22500, { type: 'ability', abilityId: 'midnight_fireworks' }, 2),
  T(19, 24000, { type: 'gems',  amount: 100 }, 2),
  T(20, 25500, { type: 'crate', crateType: 'void', amount: 1 }, 2),
  T(21, 27000, { type: 'coins', amount: 12000 }, 2),
  T(22, 28500, { type: 'gems',  amount: 130 }, 2),
  T(23, 30000, { type: 'spins', amount: 3 }, 2),
  T(24, 31500, { type: 'coins', amount: 16000 }, 2),
  T(25, 33000, { type: 'ability', abilityId: 'stellar_toast' }, 2),
  T(26, 35000, { type: 'gems',  amount: 180 }, 2),
  T(27, 37500, { type: 'crate', crateType: 'void', amount: 2 }, 2),
  T(28, 40000, { type: 'coins', amount: 25000 }, 2),
  T(29, 43000, { type: 'gems',  amount: 250 }, 2),
  T(30, 46000, { type: 'skin',  skinId: 'aurora_borealis' }, 2)
];
const PASS_MAX_PULSAR = PASS_TIERS[PASS_TIERS.length - 1].pulsar;

// ── Advent calendar ──────────────────────────────────────────────────────────
// 22 boxes, 11 Dec → 1 Jan (the season opened on 11 Dec; boxes 1–3 were added
// for the early launch). Box n opens on day n-1 of the season and stays
// openable for ADVENT_GRACE_DAYS more days.

const ADVENT_GRACE_DAYS = 3;
const A = (box, date, rewards) => ({ box, date, rewards });
const ADVENT = [
  A(1,  '2026-12-11', [{ type: 'coins', amount: 300 }]),
  A(2,  '2026-12-12', [{ type: 'spins', amount: 1 }]),
  A(3,  '2026-12-13', [{ type: 'gems',  amount: 5 }]),
  A(4,  '2026-12-14', [{ type: 'coins', amount: 500 }]),
  A(5,  '2026-12-15', [{ type: 'gems',  amount: 10 }]),
  A(6,  '2026-12-16', [{ type: 'crate', crateType: 'mystery', amount: 1 }]),
  A(7,  '2026-12-17', [{ type: 'coins', amount: 1000 }]),
  A(8,  '2026-12-18', [{ type: 'spins', amount: 1 }]),
  A(9,  '2026-12-19', [{ type: 'gems',  amount: 20 }]),
  A(10, '2026-12-20', [{ type: 'crate', crateType: 'mystery', amount: 2 }]),
  A(11, '2026-12-21', [{ type: 'coins', amount: 1500 }]),
  A(12, '2026-12-22', [{ type: 'spins', amount: 2 }]),
  A(13, '2026-12-23', [{ type: 'gems',  amount: 30 }]),
  A(14, '2026-12-24', [{ type: 'crate', crateType: 'void', amount: 1 }, { type: 'coins', amount: 2000 }]),
  A(15, '2026-12-25', [{ type: 'ability', abilityId: 'orbit_garland' }]),
  A(16, '2026-12-26', [{ type: 'coins', amount: 2500 }]),
  A(17, '2026-12-27', [{ type: 'spins', amount: 2 }, { type: 'gems', amount: 20 }]),
  A(18, '2026-12-28', [{ type: 'crate', crateType: 'mystery', amount: 3 }]),
  A(19, '2026-12-29', [{ type: 'gems',  amount: 40 }]),
  A(20, '2026-12-30', [{ type: 'coins', amount: 4000 }]),
  A(21, '2026-12-31', [{ type: 'crate', crateType: 'void', amount: 1 }, { type: 'spins', amount: 2 }]),
  A(22, '2027-01-01', [{ type: 'skin',  skinId: 'midnight' }])
];
// Opening every box
const ADVENT_BONUS = [{ type: 'gems', amount: 100 }, { type: 'crate', crateType: 'void', amount: 2 }];

// What the calendar looks like today for a player who opened `opened` boxes.
function adventState(opened = [], ms = clock.now()) {
  const today = romeDay(ms);
  const boxes = ADVENT.map(b => {
    const age = dayDiff(b.date, today); // 0 on its own day
    const isOpened = opened.includes(b.box);
    let state;
    if (isOpened) state = 'opened';
    else if (age < 0) state = 'locked';
    else if (age <= ADVENT_GRACE_DAYS) state = 'open';
    else state = 'missed';
    return { ...b, state, today: age === 0 };
  });
  return { today, boxes, bonus: ADVENT_BONUS, allOpened: ADVENT.every(b => opened.includes(b.box)) };
}

// ── 14-day streak (season only) ──────────────────────────────────────────────
// One claim per Italian day. Missing a single day uses the cycle's spare life;
// a second miss (or a gap of 2+ days) starts over from day 1 with a new life.
// Day 14 gives the Stella Polare aura and the OG 26 badge the first time, then
// coins and gems on later cycles.

const STREAK_DAYS = 14;
const STREAK14 = [
  { day: 1,  rewards: [{ type: 'coins', amount: 300 }] },
  { day: 2,  rewards: [{ type: 'tokens', amount: 1 }] },
  { day: 3,  rewards: [{ type: 'coins', amount: 500 }] },
  { day: 4,  rewards: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
  { day: 5,  rewards: [{ type: 'tokens', amount: 1 }, { type: 'coins', amount: 500 }] },
  { day: 6,  rewards: [{ type: 'gems', amount: 15 }] },
  { day: 7,  rewards: [{ type: 'crate', crateType: 'void', amount: 1 }] },
  { day: 8,  rewards: [{ type: 'coins', amount: 800 }] },
  { day: 9,  rewards: [{ type: 'tokens', amount: 1 }] },
  { day: 10, rewards: [{ type: 'crate', crateType: 'mystery', amount: 2 }] },
  { day: 11, rewards: [{ type: 'tokens', amount: 1 }, { type: 'coins', amount: 1000 }] },
  { day: 12, rewards: [{ type: 'gems', amount: 25 }] },
  { day: 13, rewards: [{ type: 'tokens', amount: 2 }] },
  { day: 14, rewards: [{ type: 'skin', skinId: 'north_star' }, { type: 'badge', badgeId: 'og26' }, { type: 'crate', crateType: 'void', amount: 1 }] }
];
// Day 14 on the second and later cycles
const STREAK14_REPEAT_FINAL = [{ type: 'coins', amount: 3000 }, { type: 'gems', amount: 30 }, { type: 'crate', crateType: 'void', amount: 1 }];

// Next state of the streak if the player claims today.
// `cur` = { day, last, lifeUsed, cycles } as stored on the user row.
function nextStreak(cur, ms = clock.now()) {
  const today = romeDay(ms);
  const day = cur.day || 0;
  if (cur.last === today) return { canClaim: false, today };
  const gap = cur.last ? dayDiff(cur.last, today) : Infinity;
  let next, lifeUsed = !!cur.lifeUsed, usedLife = false, reset = false;
  if (day > 0 && day < STREAK_DAYS && gap === 1) next = day + 1;
  else if (day > 0 && day < STREAK_DAYS && gap === 2 && !lifeUsed) { next = day + 1; lifeUsed = true; usedLife = true; }
  else if (day >= STREAK_DAYS && gap <= 2) { next = 1; lifeUsed = false; } // finished a cycle: start the next one
  else { next = 1; lifeUsed = false; reset = day > 0; }
  const cycles = (cur.cycles || 0) + (next === STREAK_DAYS ? 1 : 0);
  const def = STREAK14[next - 1];
  const rewards = next === STREAK_DAYS && (cur.cycles || 0) > 0 ? STREAK14_REPEAT_FINAL : def.rewards;
  return { canClaim: true, today, day: next, lifeUsed, usedLife, reset, cycles, rewards };
}

// What the client shows: where the streak stands without claiming.
function streakStatus(cur, ms = clock.now()) {
  const n = nextStreak(cur, ms);
  const today = romeDay(ms);
  // Where the streak stands before today's claim (0 = a new cycle starts).
  const shownDay = n.canClaim && n.day === 1 ? 0 : (cur.day || 0);
  return {
    mode: 'season14',
    days: STREAK_DAYS,
    current: shownDay,
    canClaim: n.canClaim,
    nextDay: n.canClaim ? n.day : null,
    willUseLife: !!n.usedLife,
    willReset: !!n.reset,
    lifeAvailable: n.canClaim && n.day === 1 ? true : !cur.lifeUsed,
    cycles: cur.cycles || 0,
    today,
    nextRewards: n.canClaim ? n.rewards : null,
    allRewards: STREAK14.map(d => ({ day: d.day, rewards: d.day === STREAK_DAYS && (cur.cycles || 0) > 0 ? STREAK14_REPEAT_FINAL : d.rewards }))
  };
}

// ── Event gifts ──────────────────────────────────────────────────────────────
// One-time gifts claimed from the menu, tracked in users.event_claims by id.
// Days are Italian calendar days (inclusive). `badge` limits a gift to pilots
// who own that badge. The first open, unclaimed gift in this order is the one
// the menu offers first.
const EVENT_GIFTS = [
  {
    id: 'pioneer_2026', kind: 'pioneer', badge: 'pioneer',
    title: 'PACCHETTO PIONIERE',
    sub: 'Grazie per aver volato con noi prima del rilancio.',
    from: '2026-12-11', to: '2027-01-31',
    rewards: [{ type: 'coins', amount: 5000 }, { type: 'gems', amount: 50 }, { type: 'crate', crateType: 'mystery', amount: 1 }]
  },
  {
    id: 'launch_2026', kind: 'welcome',
    title: 'PACCHETTO DI BENVENUTO',
    sub: 'Benvenuto alla Base Lunare Selene, pilota.',
    from: '2026-12-11', to: '2027-01-31',
    rewards: [{ type: 'coins', amount: 2000 }, { type: 'crate', crateType: 'mystery', amount: 1 }]
  },
  {
    id: 'newyear_2027', kind: 'newyear',
    title: 'REGALO DI CAPODANNO',
    sub: 'Un regalo per tutti i piloti, solo il 31 dicembre e il 1° gennaio.',
    from: '2026-12-31', to: '2027-01-01',
    rewards: [{ type: 'gems', amount: 50 }, { type: 'coins', amount: 2027 }, { type: 'spins', amount: 1 }, { type: 'tokens', amount: 1 }]
  }
];
const NEW_YEAR_GIFT = EVENT_GIFTS.find(g => g.id === 'newyear_2027');

function giftOpen(g, ms = clock.now()) {
  const d = romeDay(ms);
  return d >= g.from && d <= g.to;
}
function newYearGiftOpen(ms = clock.now()) { return giftOpen(NEW_YEAR_GIFT, ms); }

// Gifts this user may see right now (open and, if badge-gated, owned)
function giftsFor(user, ms = clock.now()) {
  const badges = user.badges || [];
  return EVENT_GIFTS.filter(g => giftOpen(g, ms) && (!g.badge || badges.includes(g.badge)));
}

module.exports = {
  DAY_MS, SEASON, clock, romeDay, dayDiff, seasonDayIndex,
  isSeasonStarted, isSeasonActive, isPart2, getSeasonWeek,
  SEASON_ABILITIES, SEASON_SKINS, BADGES,
  MISSION_REWARDS, MISSIONS, ALL_MISSIONS_REWARD,
  PASS_TIERS, PASS_MAX_PULSAR,
  ADVENT, ADVENT_BONUS, ADVENT_GRACE_DAYS, adventState,
  STREAK_DAYS, STREAK14, STREAK14_REPEAT_FINAL, nextStreak, streakStatus,
  EVENT_GIFTS, NEW_YEAR_GIFT, giftOpen, newYearGiftOpen, giftsFor
};
