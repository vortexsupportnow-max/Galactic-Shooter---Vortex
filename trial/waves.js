// ===== TEN WAVES =====
// Hand-made and the same for everyone, so they can be learnt. Rhythm of five:
// learn, complicate, peak, breath, boss. Times in seconds, places on the
// 480x700 playfield, speeds in pixels per second. Nothing here is random.

const PATHS = {
  // in from a side, one big curl, out on the other side
  swoop: [[-30, 90], [110, 190], [270, 250], [390, 190], [370, 90], [240, 70], [120, 150], [90, 290], [190, 400], [510, 430]],
  // down the middle, a full loop, out at the bottom corner
  loop: [[150, -30], [150, 150], [200, 290], [310, 320], [370, 230], [300, 150], [200, 210], [190, 360], [280, 500], [400, 740]],
  // a slow snake across the field
  snake: [[-30, 120], [90, 90], [200, 170], [310, 90], [420, 170], [440, 280], [330, 330], [210, 270], [90, 340], [60, 480], [-40, 560]],
  // straight falls that spread
  fall: [[240, -30], [240, 120], [210, 260], [120, 420], [70, 740]],
  // across the top, then back lower: a hairpin
  hairpin: [[-30, 70], [200, 60], [400, 90], [440, 170], [380, 240], [200, 240], [60, 260], [40, 350], [140, 420], [510, 400]],
  // from below a corner, up the side: only after wave 6
  climb: [[-30, 610], [60, 520], [70, 340], [130, 180], [260, 130], [390, 190], [420, 330], [510, 420]],
  // a wide figure of eight for the breath waves
  eight: [[-30, 200], [90, 110], [240, 220], [390, 330], [450, 220], [390, 110], [240, 220], [90, 330], [30, 440], [160, 520], [330, 470], [510, 560]]
};

// The enemy fleet (art/fleet.py): machines in dark steel, violet lamps, gold marks.
// The shape says what it does: small wings fly in flocks, rotor drones shoot, the
// ones with a gold spear charge, the one with a blast shield covers the others.
const KIND = {
  wing:    { sprite: 'drone',    hp: 22,  r: 13, pts: 100 },
  fly:     { sprite: 'flanker',  hp: 34,  r: 17, pts: 150 },
  moth:    { sprite: 'shooter',  hp: 90,  r: 20, pts: 300 },
  horn:    { sprite: 'dasher',   hp: 70,  r: 16, pts: 250 },
  plate:   { sprite: 'shielder', hp: 150, r: 21, pts: 400, armour: true },
  matron:  { sprite: 'carrier',  hp: 950, r: 30, pts: 3000, big: true }
};

// Group: t = when, kind, n creatures one every `gap`, on `path` (mirror = from the
// right) or to `slots` where they hold for `stay` seconds; `fire` = pattern
// [name, first shot, every, how many times]; drop 'P' if the whole group falls.
const V = (cx, y, n, dx = 44, dy = 26) => Array.from({ length: n }, (_, i) => { const k = i - (n - 1) / 2; return [cx + k * dx, y + (1 - Math.abs(k) / ((n - 1) / 2 || 1)) * dy * ((n - 1) / 2)]; });
const ARC = (cx, cy, r, n, a0 = 0.15, a1 = 0.85) => Array.from({ length: n }, (_, i) => { const a = Math.PI * (a0 + (a1 - a0) * (n === 1 ? 0.5 : i / (n - 1))); return [cx - Math.cos(a) * r, cy - Math.sin(a) * r]; });

const WAVES = [
  // 1 · learn: flocks that only fly
  { name: 'Prime ali', groups: [
    { t: 0.6, kind: 'wing', n: 6, gap: 0.2, path: 'swoop', speed: 250, drop: 'P' },
    { t: 3.6, kind: 'wing', n: 6, gap: 0.2, path: 'swoop', mirror: true, speed: 250 },
    { t: 7.0, kind: 'wing', n: 5, gap: 0.18, path: 'loop', speed: 250 },
    { t: 7.0, kind: 'wing', n: 5, gap: 0.18, path: 'loop', mirror: true, speed: 250 },
    { t: 10.6, kind: 'fly', n: 7, gap: 0.12, slots: V(240, 120, 7, 48, 20), from: [240, -40], speed: 330, stay: 2.6, exit: 'dive' }
  ] },
  // 2 · the first big one: slow flowers of bullets with wide petals to cross
  { name: 'La cannoniera', groups: [
    { t: 0.4, kind: 'moth', n: 2, gap: 0.3, slots: [[120, 150], [360, 150]], from: [240, -40], speed: 300, stay: 6, fire: ['aim2', 1.0, 1.7, 3], exit: 'up' },
    { t: 3.2, kind: 'matron', n: 1, slots: [[240, 150]], from: [240, -70], speed: 120, stay: 15, fire: ['flower', 0.9, 2.3, 6], exit: 'up', drop: 'P' },
    { t: 7.0, kind: 'wing', n: 6, gap: 0.2, path: 'hairpin', speed: 240 },
    { t: 11.0, kind: 'wing', n: 6, gap: 0.2, path: 'hairpin', mirror: true, speed: 240 }
  ] },
  // 3 · peak: charges between two streams, moths above
  { name: 'Speroni', groups: [
    { t: 0.4, kind: 'horn', n: 3, gap: 0.9, slots: [[90, 110], [240, 90], [390, 110]], from: [240, -40], speed: 360, stay: 1.3, exit: 'charge' },
    { t: 3.8, kind: 'moth', n: 3, gap: 0.2, slots: ARC(240, 250, 150, 3, 0.2, 0.8), from: [-40, 60], speed: 320, stay: 7, fire: ['fan5', 0.9, 2.2, 3], exit: 'up', drop: 'P' },
    { t: 6.4, kind: 'wing', n: 7, gap: 0.16, path: 'loop', speed: 270 },
    { t: 9.0, kind: 'horn', n: 4, gap: 0.55, slots: [[70, 90], [410, 90], [170, 70], [310, 70]], from: [240, -40], speed: 380, stay: 1.1, exit: 'charge' },
    { t: 11.6, kind: 'fly', n: 8, gap: 0.14, path: 'snake', speed: 270, fire: ['drip', 0.9, 9, 1] },
    { t: 12.6, kind: 'fly', n: 8, gap: 0.14, path: 'snake', mirror: true, speed: 270, fire: ['drip', 0.9, 9, 1] }
  ] },
  // 4 · breath: nobody shoots, everything is points
  { name: 'Parata', calm: true, groups: [
    { t: 0.6, kind: 'wing', n: 10, gap: 0.16, path: 'eight', speed: 270 },
    { t: 1.4, kind: 'wing', n: 10, gap: 0.16, path: 'eight', mirror: true, speed: 270 },
    { t: 6.6, kind: 'fly', n: 6, gap: 0.16, path: 'fall', speed: 240 },
    { t: 6.6, kind: 'fly', n: 6, gap: 0.16, path: 'fall', mirror: true, speed: 240 }
  ] },
  // 5 · boss
  { name: 'Scorza', boss: 'scorza' },
  // 6 · learn: plates stop what comes from below
  { name: 'Scudi', groups: [
    { t: 0.5, kind: 'plate', n: 2, gap: 0.2, slots: [[150, 210], [330, 210]], from: [240, -40], speed: 260, stay: 8.5, exit: 'dive' },
    { t: 1.2, kind: 'moth', n: 2, gap: 0.2, slots: [[150, 130], [330, 130]], from: [240, -40], speed: 260, stay: 8, fire: ['aim3', 1.0, 1.8, 4], exit: 'up', drop: 'P' },
    { t: 5.0, kind: 'fly', n: 6, gap: 0.18, path: 'climb', speed: 270, fire: ['aim2', 1.0, 9, 1] },
    { t: 7.6, kind: 'fly', n: 6, gap: 0.18, path: 'climb', mirror: true, speed: 270, fire: ['aim2', 1.0, 9, 1] },
    { t: 11.2, kind: 'horn', n: 4, gap: 0.4, slots: V(240, 80, 4, 90, 10), from: [240, -40], speed: 380, stay: 1.0, exit: 'charge' }
  ] },
  // 7 · complicate: curtains with a door, plates walking down
  { name: 'Tende', groups: [
    { t: 0.4, kind: 'moth', n: 5, gap: 0.12, slots: ARC(240, 270, 180, 5, 0.12, 0.88), from: [-40, 60], speed: 340, stay: 8, fire: ['curtain', 0.9, 2.6, 3], exit: 'up', drop: 'P' },
    { t: 4.6, kind: 'fly', n: 8, gap: 0.15, path: 'hairpin', speed: 280, fire: ['drip', 0.7, 9, 1] },
    { t: 8.4, kind: 'plate', n: 3, gap: 0.5, path: 'fall', speed: 130, fire: ['aim2', 1.1, 1.6, 2] },
    { t: 9.4, kind: 'plate', n: 3, gap: 0.5, path: 'fall', mirror: true, speed: 130, fire: ['aim2', 1.1, 1.6, 2] },
    { t: 11.6, kind: 'fly', n: 8, gap: 0.14, path: 'loop', speed: 290, fire: ['drip', 0.8, 9, 1] }
  ] },
  // 8 · peak
  { name: 'Due cannoniere', groups: [
    { t: 0.4, kind: 'matron', n: 2, gap: 0.3, slots: [[120, 140], [360, 140]], from: [240, -70], speed: 170, stay: 15, fire: ['flower', 0.8, 2.3, 6], exit: 'up', drop: 'P' },
    { t: 4.4, kind: 'horn', n: 3, gap: 0.6, slots: [[60, 80], [420, 80], [240, 60]], from: [240, -40], speed: 380, stay: 1.0, exit: 'charge' },
    { t: 7.6, kind: 'wing', n: 8, gap: 0.14, path: 'climb', speed: 290 },
    { t: 9.4, kind: 'wing', n: 8, gap: 0.14, path: 'climb', mirror: true, speed: 290, fire: ['aim2', 0.9, 9, 1] },
    { t: 12.6, kind: 'horn', n: 5, gap: 0.45, slots: [[60, 80], [420, 80], [150, 60], [330, 60], [240, 50]], from: [240, -40], speed: 380, stay: 1.0, exit: 'charge' }
  ] },
  // 9 · breath
  { name: 'Ritorno', calm: true, groups: [
    { t: 0.6, kind: 'fly', n: 9, gap: 0.15, path: 'snake', speed: 290 },
    { t: 1.2, kind: 'fly', n: 9, gap: 0.15, path: 'snake', mirror: true, speed: 290 },
    { t: 5.6, kind: 'wing', n: 10, gap: 0.13, path: 'swoop', speed: 300 },
    { t: 6.4, kind: 'wing', n: 10, gap: 0.13, path: 'swoop', mirror: true, speed: 300 }
  ] },
  // 10 · boss
  { name: 'La Tessitrice', boss: 'tessitrice' }
];

// Bosses: a name, a sentence, one idea to understand.
const BOSSES = {
  scorza:     { name: 'SCORZA', title: 'Guardia della Soglia', line: 'Nessuno torna su con la mia porta alle spalle.', hint: 'La corazza si apre dopo la carica', sprite: 'boss', hp: 3300, r: 52, pts: 20000 },
  tessitrice: { name: 'TESSITRICE', title: 'Filava prima della Luna', line: 'Ti ho già contato i fili. Resta fermo.', hint: 'Cerca lo spicchio senza fili', sprite: 'hive', hp: 6600, r: 48, pts: 50000 }
};

// After the first boss: fly into one of three. A gain and a price, no numbers to stack.
const CHOICES = [
  { id: 'blade', name: 'LAMA', plus: 'Da vicino vale x6', minus: 'Da lontano la metà' },
  { id: 'echo', name: 'ECO', plus: 'Ogni colpo sfiorato torna indietro', minus: 'Overdrive più lento' },
  { id: 'double', name: 'PIENA', plus: 'Overdrive lungo il doppio', minus: 'Due tacche di scafo' }
];
