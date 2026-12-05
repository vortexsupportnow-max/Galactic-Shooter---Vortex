'use strict';

// Campaign "LUNAR MISSION": chapters of hand-made levels played on the normal
// game engine. The server owns this data: GET /api/game/campaign sends it to
// the client, so levels, dialogue and rewards change in one place.
//
// Level fields:
//   giver      who briefs the level: irina | bullone | kira (see CHARACTERS)
//   sector     background sector index (visuals.js SECTORS)
//   objective  clear              finish every step
//              boss               finish every step (the last one is a boss)
//              kills  { count }   destroy `count` enemies (steps loop from loopFrom)
//              parts  { count }   collect `count` ship parts dropped by marked enemies
//              survive { ms }     stay alive for `ms` (steps loop from loopFrom)
//   steps      { d }              a wave of the normal generator at difficulty d
//              { d, special }     ...with a forced special (swarm_rush, elite_squad,
//                                 meteor_storm, ambush, sniper_nest, minefield)
//              { d, boss }        a boss: classic | mega0..mega5 | cosmic0..cosmic4
//              x                  wave size multiplier (default 1)
//              stream             extra enemies trickling in during the wave (one every ~1.1 s)
//   par        seconds for the third star
//   rewards    clear: first completion · perfect: first time with 3 stars
// Stars: 1 = completed · 2 = no life lost · 3 = no life lost and within par.

const CHARACTERS = {
  irina:   { name: 'COMANDANTE IRINA SOL', role: 'Base Lunare Selene', color: '#46f0ff' },
  bullone: { name: 'OTTAVIO "BULLONE" FERRI', role: 'Capo meccanico', color: '#ffd23f' },
  kira:    { name: 'KIRA NYX', role: 'Cacciatrice di taglie', color: '#ff6ad5' },
  voce:    { name: 'LA VOCE', role: 'Trasmissione sconosciuta', color: '#ff4a4a' },
  pilota:  { name: 'TU', role: 'Ultimo pilota di Selene', color: '#9aa3c8' }
};

const CHAPTERS = [
  {
    id: 1,
    title: 'IL CONFINE',
    intro: 'Ai margini della galassia si è aperto il Vortice. Da quella frattura escono sciami di navi senza pilota. La Base Lunare Selene è l\'ultima difesa prima dei mondi abitati, e tu sei l\'ultimo pilota rimasto.',
    levels: [
      {
        id: 'c1_l1', title: 'ALLARME', giver: 'irina', sector: 0,
        objective: { type: 'clear' },
        steps: [{ d: 1, x: 1.3, stream: 6 }, { d: 2, x: 1.3, stream: 8 }, { d: 2, x: 1.4, stream: 10 }, { d: 3, x: 1.3, stream: 10 }, { d: 3, x: 1.3, special: 'swarm_rush' }, { d: 4, x: 1.3, stream: 12 }],
        par: 120,
        rewards: { clear: [{ type: 'coins', amount: 600 }], perfect: [{ type: 'gems', amount: 10 }] },
        before: [
          ['irina', 'Pilota, sveglia. I sensori a lungo raggio sono impazziti: qualcosa sta uscendo dal Vortice.'],
          ['irina', 'La tua nave è l\'unica ancora in grado di volare. Le altre sono rottami nell\'hangar.'],
          ['irina', 'Respingi la prima ondata e torna intera. Ci servi viva più di quanto serva vincere.']
        ],
        after: [
          ['irina', 'Bel lavoro. Erano droni, senza pilota e senza paura.'],
          ['irina', 'Non attaccano a caso: qualcuno li sta mandando. Voglio sapere chi.']
        ]
      },
      {
        id: 'c1_l2', title: 'ROTTAMI', giver: 'bullone', sector: 0,
        objective: { type: 'parts', count: 6 },
        steps: [{ d: 2, x: 1.3, stream: 10 }, { d: 3, x: 1.3, stream: 10 }, { d: 3, x: 1.4, stream: 12 }, { d: 4, x: 1.3, stream: 12 }], loopFrom: 1,
        par: 130,
        rewards: { clear: [{ type: 'coins', amount: 700 }], perfect: [{ type: 'gems', amount: 10 }] },
        before: [
          ['bullone', 'Ah, tu sei quella che ha ancora una nave tutta d\'un pezzo. Più o meno.'],
          ['bullone', 'Quei droni hanno dentro componenti che non ho mai visto. Quelli segnati in azzurro trasportano pezzi interi.'],
          ['bullone', 'Abbattili e raccogli i pezzi prima che cadano nel vuoto. Sei bastano per cominciare. Niente graffi, se puoi.']
        ],
        after: [
          ['bullone', 'Guarda qui... lega leggera, saldature perfette. Chi li costruisce sa il fatto suo.'],
          ['bullone', 'Con abbastanza pezzi ti tiro su un prototipo che fa impallidire la tua carretta. Senza offesa.']
        ]
      },
      {
        id: 'c1_l3', title: 'LINEA DI FUOCO', giver: 'kira', sector: 1,
        objective: { type: 'kills', count: 200 },
        steps: [{ d: 3, x: 1.3, special: 'swarm_rush' }, { d: 4, x: 1.4, stream: 12 }, { d: 5, x: 1.3, stream: 12 }, { d: 5, x: 1.2, special: 'swarm_rush' }], loopFrom: 1,
        par: 115,
        rewards: { clear: [{ type: 'coins', amount: 800 }], perfect: [{ type: 'gems', amount: 12 }] },
        before: [
          ['kira', 'Kira Nyx. Caccio taglie. La Comandante mi paga per ripulire il settore, e io pago chi mi aiuta.'],
          ['kira', 'Duecento droni stanno per sfondare la linea della Cintura Cremisi. Abbattili tutti.'],
          ['kira', 'Non mi interessa come. Mi interessa quanti.']
        ],
        after: [
          ['kira', 'Duecento. Non male per una pilota di base.'],
          ['kira', 'Ho intercettato qualcosa mentre combattevi. Una voce sulle frequenze di comando. Dillo alla Comandante.']
        ]
      },
      {
        id: 'c1_l4', title: 'IL CACCIATORE', giver: 'irina', sector: 1,
        objective: { type: 'boss' },
        steps: [{ d: 3, x: 1.3, stream: 10 }, { d: 4, x: 1.3, stream: 10 }, { d: 4, x: 1.2, special: 'elite_squad', stream: 8 }, { d: 5, x: 1.3, stream: 12 }, { d: 6, boss: 'classic' }],
        par: 120,
        rewards: { clear: [{ type: 'ability', abilityId: 'black_hole' }, { type: 'coins', amount: 1000 }, { type: 'gems', amount: 10 }], perfect: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
        before: [
          ['voce', '...piccola luna. Piccola luce. Si spegnerà.'],
          ['irina', 'Hai sentito anche tu. Quella trasmissione arriva da dentro il Vortice.'],
          ['irina', 'Una nave madre si sta avvicinando alla base. È più grande di tutto ciò che abbiamo visto. Fermala.']
        ],
        after: [
          ['irina', 'Abbattuta. Ma i suoi registri di volo dicono che non era sola.'],
          ['voce', 'Uno è caduto. Ne verranno cento.']
        ]
      },
      {
        id: 'c1_l5', title: 'SILENZIO RADIO', giver: 'irina', sector: 2,
        objective: { type: 'clear' },
        steps: [{ d: 5, x: 1.2, special: 'sniper_nest', stream: 8 }, { d: 6, x: 1.3, stream: 10 }, { d: 6, x: 1.2, special: 'ambush' }, { d: 7, x: 1.3, stream: 10 }, { d: 7, x: 1.2, special: 'sniper_nest', stream: 8 }, { d: 7, x: 1.3, stream: 12 }],
        par: 140,
        rewards: { clear: [{ type: 'coins', amount: 1100 }], perfect: [{ type: 'gems', amount: 15 }] },
        before: [
          ['irina', 'La Voce usa le nostre frequenze. Da ora in poi, silenzio radio.'],
          ['irina', 'Nell\'Abisso Smeraldo ci sono postazioni di cecchini che accecano i nostri radar. Smantellale.'],
          ['irina', 'Sarai sola, senza supporto. Muoviti con calma e non farti inquadrare.']
        ],
        after: [
          ['irina', 'Radar di nuovo attivi. E ora vediamo meglio cosa c\'è là fuori.'],
          ['irina', 'C\'è un segnale fisso vicino al bordo del Vortice. Non è un drone. È un trasmettitore.']
        ]
      },
      {
        id: 'c1_l6', title: 'IL SEGNALE', giver: 'bullone', sector: 2,
        objective: { type: 'parts', count: 7 },
        steps: [{ d: 6, x: 1.3, stream: 10 }, { d: 7, x: 1.2, special: 'meteor_storm' }, { d: 7, x: 1.3, stream: 12 }, { d: 8, x: 1.3, stream: 12 }], loopFrom: 1,
        par: 170,
        rewards: { clear: [{ type: 'coins', amount: 1200 }], perfect: [{ type: 'gems', amount: 15 }] },
        before: [
          ['bullone', 'Il trasmettitore è protetto da un campo di detriti. E dentro i detriti ci sono i pezzi che mi servono.'],
          ['bullone', 'Sette componenti del ripetitore. Con quelli capisco da dove parla la Voce.'],
          ['bullone', 'Attenta alle meteore. Io i pezzi li voglio, non i frammenti di te.']
        ],
        after: [
          ['bullone', 'Ce l\'ho. Il segnale non viene da una nave... viene da dentro il Vortice stesso.'],
          ['bullone', 'E c\'è di più: qualcosa lì dentro sta costruendo. In grande.']
        ]
      },
      {
        id: 'c1_l7', title: 'ASSEDIO', giver: 'kira', sector: 3,
        objective: { type: 'survive', ms: 150000 },
        steps: [{ d: 8, x: 1.2, stream: 8 }, { d: 8, x: 1.2, special: 'minefield' }, { d: 9, x: 1.1, special: 'elite_squad' }, { d: 9, x: 1.2, stream: 8 }], loopFrom: 1,
        par: 155,
        rewards: { clear: [{ type: 'coins', amount: 1400 }, { type: 'gems', amount: 10 }], perfect: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
        before: [
          ['kira', 'Hanno capito dove siamo. L\'intera flotta sta puntando la base.'],
          ['kira', 'Gli scudi di Selene si ricaricano in due minuti e mezzo. Fino ad allora, ci sei solo tu.'],
          ['kira', 'Resisti. Una taglia non si incassa da morti.']
        ],
        after: [
          ['irina', 'Scudi al cento per cento. Hai tenuto la linea da sola, pilota.'],
          ['kira', 'Non male. Ti devo da bere. Forse.']
        ]
      },
      {
        id: 'c1_l8', title: 'IL GUARDIANO DEL CONFINE', giver: 'irina', sector: 3, finale: true,
        objective: { type: 'boss' },
        steps: [{ d: 8, x: 1.3, stream: 10 }, { d: 9, x: 1.2, special: 'elite_squad' }, { d: 9, x: 1.3, stream: 12 }, { d: 10, x: 1.2, special: 'ambush' }, { d: 10, x: 1.2, special: 'minefield', stream: 8 }, { d: 11, x: 1.3, stream: 12 }, { d: 11, x: 1.2, special: 'elite_squad' }, { d: 12, x: 1.3, stream: 14 }, { d: 13, boss: 'mega5' }],
        par: 230,
        rewards: { clear: [{ type: 'ability', abilityId: 'time_warp' }, { type: 'coins', amount: 3000 }, { type: 'gems', amount: 40 }, { type: 'skin', skinId: 'br_binary_star' }], perfect: [{ type: 'crate', crateType: 'void', amount: 1 }] },
        before: [
          ['voce', 'Piccola luce. Hai spento i miei occhi. Ora ti mostro i miei denti.'],
          ['irina', 'Dal Vortice sta uscendo una corazzata d\'assedio. Se arriva a Selene, la base cade.'],
          ['irina', 'Prima la scorta, poi il Guardiano. Non abbiamo un piano B, pilota. Sei tu il piano B.']
        ],
        after: [
          ['irina', 'Il Guardiano è caduto. Il Confine regge... per ora.'],
          ['bullone', 'Ho analizzato i rottami. Quella nave non è stata costruita nel Vortice: è stata costruita per aprirlo.'],
          ['voce', 'Il Confine era solo la porta. A mezzanotte, la aprirò del tutto.']
        ]
      }
    ]
  }
];

// ── Tasks (incarichi) ────────────────────────────────────────────────────────
// Bullone and Kira each give a fixed chain of tasks, done in order while
// playing the classic mode. A chain opens once its character has been met in
// the campaign. Progress comes from save-score (routes/game.js):
//   parts  ship parts collected (bosses always drop one, elites rarely)
//   kills  enemies destroyed       wave  wave reached in a single run
//   boss   kills of one boss (task.boss is its id)      fury  bosses beaten in FURIA
// The last task of each chain unlocks a legendary ability (see LOCKED_ABILITIES).
const BOSS_NAMES = {
  classic: 'LA NAVE MADRE', mega0: "LA REGINA DELL'ALVEARE", mega1: 'I GEMELLI SIDERALI', mega2: 'IL LEVIATANO',
  mega3: 'IL NUCLEO SPECCHIO', mega4: 'LA STELLA NERA', mega5: "LA CORAZZATA D'ASSEDIO",
  cosmic0: 'NEBULOX', cosmic1: 'VOID TYRANT', cosmic2: 'STAR CRUSHER', cosmic3: 'CHRONOS REX', cosmic4: 'ASTRAL SENTINEL',
  festive_clock: "L'OROLOGIO DI MEZZANOTTE"
};
const BOSS_IDS = Object.keys(BOSS_NAMES);

const TASKS = {
  bullone: {
    unlockAfter: 'c1_l2',
    chain: [
      { id: 'b1', title: 'ROTTAMI UTILI', type: 'parts', target: 3,
        text: 'In modalità classica i boss lasciano sempre un pezzo, gli élite ogni tanto. Portamene tre.',
        done: 'Ottimo materiale. Leggero, resistente... e un po\' inquietante.',
        rewards: [{ type: 'coins', amount: 1500 }] },
      { id: 'b2', title: 'COLLAUDO', type: 'wave', target: 10,
        text: 'Ho rinforzato lo scafo. Arriva all\'ondata 10 in una sola partita e vediamo se regge.',
        done: 'Regge! Non che avessi dubbi. Quasi nessuno.',
        rewards: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
      { id: 'b3', title: 'PEZZI PREGIATI', type: 'parts', target: 8,
        text: 'Per il motore servono altri otto pezzi. Quelli dei boss sono i migliori.',
        done: 'Con questi il motore canta. Tu senti? Io sì.',
        rewards: [{ type: 'gems', amount: 25 }] },
      { id: 'b4', title: 'PROVA SU STRADA', type: 'kills', target: 1500,
        text: 'Un motore nuovo va rodato. Millecinquecento nemici dovrebbero bastare.',
        done: 'Rodato a dovere. Ti sei divertita almeno?',
        rewards: [{ type: 'tokens', amount: 2 }] },
      { id: 'b5', title: 'LEGA DEL VORTICE', type: 'parts', target: 15,
        text: 'Ultimo sforzo: quindici pezzi e il prototipo MP-01 è quasi pronto.',
        done: 'Ci siamo quasi. Manca solo il cuore della nave.',
        rewards: [{ type: 'crate', crateType: 'void', amount: 1 }] },
      { id: 'b6', title: 'IL CUORE DELLA CORAZZATA', type: 'boss', boss: 'mega5', target: 1,
        text: 'Il reattore della Corazzata d\'Assedio è quello che mi serve. Abbattila in modalità classica e portamelo.',
        done: 'Il prototipo MP-01 è pronto. Trattalo bene: è l\'unica cosa bella che ho costruito.',
        rewards: [{ type: 'ability', abilityId: 'phoenix' }, { type: 'gems', amount: 40 }] }
    ]
  },
  kira: {
    unlockAfter: 'c1_l3',
    chain: [
      { id: 'k1', title: 'PRIMA TAGLIA', type: 'kills', target: 400,
        text: 'Quattrocento droni in modalità classica. Ti pago a pezzo, ma solo a lavoro finito.',
        done: 'Pagata. Puntuale, come sempre.',
        rewards: [{ type: 'coins', amount: 1500 }] },
      { id: 'k2', title: 'LA REGINA', type: 'boss', boss: 'mega0', target: 1,
        text: 'C\'è una taglia sulla Regina dell\'Alveare. Trovala in modalità classica e abbattila.',
        done: 'La Regina è caduta. Il suo alveare no, ma è un inizio.',
        rewards: [{ type: 'gems', amount: 20 }] },
      { id: 'k3', title: 'DOPPIO GIOCO', type: 'boss', boss: 'mega1', target: 1,
        text: 'I Gemelli Siderali. Due bersagli, una sola taglia. Non chiedermi perché.',
        done: 'Due al prezzo di uno. Non dirlo al cliente.',
        rewards: [{ type: 'crate', crateType: 'mystery', amount: 1 }] },
      { id: 'k4', title: 'SENZA PIETÀ', type: 'fury', target: 3,
        text: 'Quando un boss entra in FURIA quasi tutti scappano. Tu finiscine tre.',
        done: 'Tre su tre. Comincio a fidarmi di te.',
        rewards: [{ type: 'tokens', amount: 2 }] },
      { id: 'k5', title: 'IL LEVIATANO', type: 'boss', boss: 'mega2', target: 1,
        text: 'La taglia più alta della settimana: il Leviatano. Attenta alla coda.',
        done: 'Il Leviatano non nuoterà più. Bel colpo.',
        rewards: [{ type: 'gems', amount: 35 }] },
      { id: 'k6', title: 'LA TAGLIA GROSSA', type: 'wave', target: 30,
        text: 'L\'ultima taglia è la più grossa: resisti fino all\'ondata 30 in una sola partita.',
        done: 'Sei la migliore cacciatrice che conosco. Dopo di me, ovvio.',
        rewards: [{ type: 'ability', abilityId: 'storm' }, { type: 'gems', amount: 40 }] }
    ]
  }
};

const LEVELS = new Map();
CHAPTERS.forEach(ch => ch.levels.forEach((lv, i) => {
  lv.chapter = ch.id;
  lv.index = i;
  LEVELS.set(lv.id, lv);
}));

// Real time a level needs at the very least, whatever the player does: waves
// stream in over several seconds and the client waits 2.6 s between them.
// Used by the server to refuse impossibly fast completions.
const MIN_MS_PER_WAVE = 6000;
const MIN_MS_PER_BOSS = 12000;
function levelMinMs(lv) {
  if (lv.objective.type === 'survive') return lv.objective.ms;
  const steps = lv.objective.type === 'kills' || lv.objective.type === 'parts'
    ? Math.min(lv.steps.length, 2)
    : lv.steps.length;
  let ms = 0;
  for (let i = 0; i < steps; i++) ms += lv.steps[i].boss ? MIN_MS_PER_BOSS : MIN_MS_PER_WAVE;
  return ms;
}

// A level is open when it is the first of the first chapter or the previous
// level (in chapter order) has been completed.
function isUnlocked(levelId, stars) {
  const lv = LEVELS.get(levelId);
  if (!lv) return false;
  const flat = CHAPTERS.flatMap(ch => ch.levels);
  const i = flat.indexOf(lv);
  return i === 0 || (stars[flat[i - 1].id] || 0) > 0;
}

function taskOf(campaign, giver) {
  const t = campaign && campaign.tasks && campaign.tasks[giver];
  return { i: t && Number.isInteger(t.i) ? t.i : 0, p: t && Number.isFinite(t.p) ? t.p : 0 };
}

function taskUnlocked(giver, stars) {
  const chain = TASKS[giver];
  return !!chain && (stars[chain.unlockAfter] || 0) > 0;
}

// Progress a run brings to a task (run = validated save-score stats)
function taskGain(task, run, current) {
  switch (task.type) {
    case 'parts': return current + (run.parts || 0);
    case 'kills': return current + (run.enemiesKilled || 0);
    case 'fury':  return current + (run.furyKills || 0);
    case 'wave':  return Math.max(current, run.wave || 0);
    case 'boss':  return current + (run.bossKills || []).filter(id => id === task.boss).length;
    default:      return current;
  }
}

// Applies a classic run to every open chain. Returns the new campaign object,
// or null when nothing changed.
function applyRunToTasks(campaign, run) {
  const camp = campaign && typeof campaign === 'object' ? campaign : {};
  const stars = camp.stars || {};
  const tasks = { ...(camp.tasks || {}) };
  let changed = false;
  for (const giver of Object.keys(TASKS)) {
    if (!taskUnlocked(giver, stars)) continue;
    const st = taskOf(camp, giver);
    const task = TASKS[giver].chain[st.i];
    if (!task) continue;
    const p = Math.min(task.target, taskGain(task, run, st.p));
    if (p !== st.p) { tasks[giver] = { i: st.i, p }; changed = true; }
  }
  return changed ? { ...camp, tasks } : null;
}

function computeStars(lv, { livesLost, timeMs }) {
  let stars = 1;
  if (livesLost === 0) {
    stars = 2;
    if (timeMs <= lv.par * 1000) stars = 3;
  }
  return stars;
}

// The data the client needs (everything except server-only fields)
function publicCampaign() {
  return {
    characters: CHARACTERS,
    chapters: CHAPTERS.map(ch => ({
      id: ch.id, title: ch.title, intro: ch.intro,
      levels: ch.levels.map(lv => ({
        id: lv.id, title: lv.title, giver: lv.giver, sector: lv.sector, finale: !!lv.finale,
        objective: lv.objective, steps: lv.steps, loopFrom: lv.loopFrom || 0, par: lv.par,
        rewards: lv.rewards, before: lv.before, after: lv.after
      }))
    }))
  };
}

// Abilities that never drop from crates, the wheel or streaks: they are earned
// here. `how` is the text the ABILITÀ screen shows on the locked card.
// god_mode and nuke wait for Chapter 2 (28 Dec).
const LOCKED_ABILITIES = {
  black_hole: { how: 'Campagna · Capitolo 1, missione 4' },
  time_warp:  { how: 'Campagna · finale del Capitolo 1' },
  phoenix:    { how: 'Incarichi di Bullone · ultimo incarico' },
  storm:      { how: 'Incarichi di Kira · ultimo incarico' },
  god_mode:   { how: 'Campagna · Capitolo 2 (dal 28 dicembre)' },
  nuke:       { how: 'Campagna · Capitolo 2 (dal 28 dicembre)' }
};

module.exports = {
  LOCKED_ABILITIES,
  CHARACTERS, CHAPTERS, LEVELS, TASKS, BOSS_IDS, BOSS_NAMES,
  levelMinMs, isUnlocked, computeStars, publicCampaign, taskOf, taskUnlocked, applyRunToTasks
};
