// ===== THE WAVES =====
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
  // straight down one side of the field
  side: [[70, -40], [70, 200], [90, 420], [70, 740]],
  // straight across, high
  cross: [[-40, 110], [120, 90], [240, 120], [360, 90], [520, 110]],
  // a wide spiral that closes on the middle and lets go downwards
  coil: [[-30, 60], [180, 50], [400, 110], [420, 300], [250, 400], [90, 300], [130, 160], [280, 150], [300, 290], [240, 480], [240, 740]],
  // two sharp bends, like a bolt
  bolt: [[90, -30], [110, 140], [330, 190], [150, 330], [390, 440], [300, 740]],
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
  seeder:  { sprite: 'seeder',   hp: 120, r: 20, pts: 350 },              // crosses high and leaves mines
  mine:    { sprite: 'minepod',  hp: 26,  r: 10, pts: 80, mine: true },   // bursts if nobody shoots it
  node:    { sprite: 'node',     hp: 130, r: 17, pts: 350 },              // in pairs, with a beam between them
  whirl:   { sprite: 'whirl',    hp: 210, r: 22, pts: 500 },              // spirals
  lancer:  { sprite: 'lancer',   hp: 130, r: 16, pts: 450 },              // one straight shot, announced
  tender:  { sprite: 'tender',   hp: 260, r: 25, pts: 600, brood: 3 },    // lets three drones out when it breaks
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
  { name: 'La Tessitrice', boss: 'tessitrice' },

  // ── ASTEROIDS: the rocks stop every shot, yours and theirs ──
  // 11 · learn: hide behind a rock, or shoot round it
  { name: 'Sassi', rocks: [[0.3, 130, 1], [1.8, 350, 1], [6.2, 240, 1], [9.4, 90, 0], [9.9, 400, 0]], groups: [
    { t: 1.2, kind: 'moth', n: 3, gap: 0.2, slots: ARC(240, 260, 160, 3, 0.16, 0.84), from: [240, -40], speed: 300, stay: 9, fire: ['fan5', 1.0, 2.4, 3], exit: 'up', drop: 'P' },
    { t: 4.6, kind: 'wing', n: 8, gap: 0.15, path: 'coil', speed: 290 },
    { t: 6.6, kind: 'moth', n: 2, gap: 0.2, slots: [[70, 170], [410, 170]], from: [240, -40], speed: 300, stay: 8, fire: ['fan5', 0.9, 1.9, 4], exit: 'up' },
    { t: 9.6, kind: 'horn', n: 3, gap: 0.5, slots: [[80, 90], [400, 90], [240, 70]], from: [240, -40], speed: 380, stay: 1.0, exit: 'charge' }
  ] },
  // 12 · mines: shoot them while they are far, or pay later
  { name: 'Posamine', groups: [
    { t: 0.5, kind: 'seeder', n: 2, gap: 1.6, path: 'cross', speed: 105, fire: ['seed', 0.7, 0.8, 5] },
    { t: 3.6, kind: 'moth', n: 1, slots: [[240, 120]], from: [240, -40], speed: 300, stay: 7, fire: ['ring', 0.8, 1.5, 4], exit: 'up' },
    { t: 5.4, kind: 'fly', n: 7, gap: 0.16, path: 'bolt', speed: 290, drop: 'P' },
    { t: 7.4, kind: 'seeder', n: 2, gap: 1.6, path: 'cross', mirror: true, speed: 105, fire: ['seed', 0.7, 0.8, 5] },
    { t: 11.2, kind: 'moth', n: 2, gap: 0.2, slots: [[110, 130], [370, 130]], from: [240, -40], speed: 300, stay: 9, fire: ['ring', 0.9, 1.4, 6], exit: 'up' }
  ] },
  // 13 · peak: rocks, mines and rams together
  { name: 'La cava', rocks: [[0.4, 90, 1], [0.9, 390, 1], [5.6, 240, 1], [10.2, 150, 1], [10.8, 340, 0]], groups: [
    { t: 0.8, kind: 'matron', n: 1, slots: [[240, 140]], from: [240, -70], speed: 160, stay: 15, fire: ['flower', 0.9, 2.5, 5], exit: 'up', drop: 'P' },
    { t: 4.0, kind: 'seeder', n: 2, gap: 2.2, path: 'cross', speed: 120, fire: ['seed', 0.7, 0.9, 4] },
    { t: 7.2, kind: 'horn', n: 4, gap: 0.5, slots: [[60, 90], [420, 90], [160, 60], [320, 60]], from: [240, -40], speed: 380, stay: 1.0, exit: 'charge' },
    { t: 11.2, kind: 'fly', n: 8, gap: 0.14, path: 'snake', speed: 290, fire: ['drip', 0.9, 9, 1] },
    { t: 11.8, kind: 'fly', n: 8, gap: 0.14, path: 'snake', mirror: true, speed: 290, fire: ['drip', 0.9, 9, 1] }
  ] },
  // 14 · breath
  { name: 'Carovana', calm: true, rocks: [[2.4, 240, 0], [6.4, 120, 0], [6.9, 360, 0]], groups: [
    { t: 0.5, kind: 'wing', n: 12, gap: 0.13, path: 'coil', speed: 300 },
    { t: 3.4, kind: 'wing', n: 12, gap: 0.13, path: 'coil', mirror: true, speed: 300 },
    { t: 7.2, kind: 'tender', n: 2, gap: 0.3, slots: [[140, 140], [340, 140]], from: [240, -40], speed: 220, stay: 5, exit: 'up' }
  ] },
  // 15 · boss
  { name: 'La Macina', boss: 'macina' },

  // ── JUPITER: beams between two machines, spirals ──
  // 16 · learn: break one of the two and the beam goes out
  { name: 'Il filo', groups: [
    { t: 0.5, kind: 'node', n: 2, gap: 0, slots: [[50, 0], [290, 0]], sink: 74, link: true, drop: 'P' },
    { t: 3.6, kind: 'node', n: 2, gap: 0, slots: [[190, 0], [430, 0]], sink: 74, link: true },
    { t: 4.6, kind: 'whirl', n: 1, slots: [[240, 120]], from: [240, -40], speed: 240, stay: 7, fire: ['spin', 0.8, 0.22, 28], exit: 'up' },
    { t: 7.0, kind: 'wing', n: 8, gap: 0.14, path: 'bolt', speed: 300 },
    { t: 8.0, kind: 'wing', n: 8, gap: 0.14, path: 'bolt', mirror: true, speed: 300 },
    { t: 11.0, kind: 'node', n: 2, gap: 0, slots: [[120, 0], [360, 0]], sink: 80, link: true },
    { t: 11.6, kind: 'moth', n: 2, gap: 0.2, slots: [[70, 130], [410, 130]], from: [240, -40], speed: 300, stay: 8, fire: ['aim3', 0.9, 1.2, 6], exit: 'up' }
  ] },
  // 17 · spirals
  { name: 'Girandole', groups: [
    { t: 0.5, kind: 'whirl', n: 1, slots: [[240, 150]], from: [240, -40], speed: 240, stay: 8, fire: ['spin', 0.8, 0.16, 40], exit: 'up', drop: 'P' },
    { t: 4.4, kind: 'fly', n: 7, gap: 0.16, path: 'climb', speed: 290 },
    { t: 7.6, kind: 'whirl', n: 2, gap: 0.3, slots: [[130, 140], [350, 140]], from: [240, -40], speed: 260, stay: 8, fire: ['spin', 0.9, 0.24, 28], exit: 'up' },
    { t: 11.6, kind: 'horn', n: 4, gap: 0.45, slots: V(240, 70, 4, 100, 12), from: [240, -40], speed: 380, stay: 1.0, exit: 'charge' }
  ] },
  // 18 · peak
  { name: 'Corrente', groups: [
    { t: 0.4, kind: 'plate', n: 2, gap: 0.2, slots: [[130, 230], [350, 230]], from: [240, -40], speed: 280, stay: 10, exit: 'dive' },
    { t: 1.0, kind: 'whirl', n: 2, gap: 0.2, slots: [[130, 140], [350, 140]], from: [240, -40], speed: 280, stay: 10, fire: ['spin', 0.9, 0.25, 34], exit: 'up', drop: 'P' },
    { t: 5.4, kind: 'node', n: 2, gap: 0, slots: [[40, 0], [220, 0]], sink: 76, link: true },
    { t: 8.0, kind: 'node', n: 2, gap: 0, slots: [[260, 0], [440, 0]], sink: 76, link: true },
    { t: 11.4, kind: 'fly', n: 9, gap: 0.13, path: 'hairpin', speed: 300, fire: ['aim2', 0.9, 9, 1] },
    { t: 12.2, kind: 'fly', n: 9, gap: 0.13, path: 'hairpin', mirror: true, speed: 300, fire: ['aim2', 0.9, 9, 1] }
  ] },
  // 19 · breath
  { name: 'Nell’occhio', calm: true, groups: [
    { t: 0.5, kind: 'fly', n: 10, gap: 0.14, path: 'eight', speed: 300 },
    { t: 1.3, kind: 'fly', n: 10, gap: 0.14, path: 'eight', mirror: true, speed: 300 },
    { t: 6.4, kind: 'wing', n: 12, gap: 0.12, path: 'loop', speed: 310 },
    { t: 6.9, kind: 'wing', n: 12, gap: 0.12, path: 'loop', mirror: true, speed: 310 }
  ] },
  // 20 · boss
  { name: 'Il Tuono', boss: 'tuono' },

  // ── EUROPA: one long shot at a time, and carriers that open ──
  // 21 · learn: the amber line says where, you have a second to leave
  { name: 'Lance', groups: [
    { t: 0.5, kind: 'lancer', n: 3, gap: 0.5, slots: [[100, 90], [240, 70], [380, 90]], from: [240, -50], speed: 320, stay: 8, fire: ['lance', 0.8, 2.2, 3], exit: 'up', drop: 'P' },
    { t: 3.0, kind: 'moth', n: 2, gap: 0.2, slots: [[150, 150], [330, 150]], from: [240, -40], speed: 300, stay: 7, fire: ['fan5', 0.9, 2.0, 3], exit: 'up' },
    { t: 5.0, kind: 'wing', n: 9, gap: 0.14, path: 'swoop', speed: 310 },
    { t: 6.4, kind: 'wing', n: 9, gap: 0.14, path: 'swoop', mirror: true, speed: 310 },
    { t: 10.2, kind: 'lancer', n: 2, gap: 0.4, slots: [[60, 110], [420, 110]], from: [240, -50], speed: 320, stay: 8, fire: ['lance', 0.7, 1.9, 4], exit: 'up' },
    { t: 10.8, kind: 'moth', n: 1, slots: [[240, 130]], from: [240, -40], speed: 300, stay: 8, fire: ['ring', 0.8, 1.2, 6], exit: 'up' }
  ] },
  // 22 · carriers: break them near and the drones are yours too
  { name: 'Grembi', groups: [
    { t: 0.5, kind: 'tender', n: 3, gap: 0.3, slots: ARC(240, 250, 150, 3, 0.16, 0.84), from: [240, -40], speed: 240, stay: 9, fire: ['aim3', 1.2, 2.2, 3], exit: 'dive', drop: 'P' },
    { t: 6.0, kind: 'seeder', n: 2, gap: 1.8, path: 'cross', speed: 120, fire: ['seed', 0.7, 0.8, 4] },
    { t: 9.8, kind: 'tender', n: 2, gap: 0.3, slots: [[130, 130], [350, 130]], from: [240, -40], speed: 260, stay: 7, fire: ['ring', 1.0, 2.0, 3], exit: 'dive' },
    { t: 12.0, kind: 'horn', n: 3, gap: 0.5, slots: [[60, 80], [420, 80], [240, 60]], from: [240, -40], speed: 380, stay: 1.0, exit: 'charge' }
  ] },
  // 23 · peak: everything learnt so far
  { name: 'Ghiaccio sottile', groups: [
    { t: 0.4, kind: 'matron', n: 2, gap: 0.3, slots: [[110, 130], [370, 130]], from: [240, -70], speed: 190, stay: 15, fire: ['flower', 0.8, 2.6, 5], exit: 'up', drop: 'P' },
    { t: 3.0, kind: 'lancer', n: 1, slots: [[240, 70]], from: [240, -50], speed: 320, stay: 11, fire: ['lance', 0.8, 2.3, 3], exit: 'up' },
    { t: 8.0, kind: 'node', n: 2, gap: 0, slots: [[150, 0], [330, 0]], sink: 78, link: true },
    { t: 11.0, kind: 'whirl', n: 1, slots: [[240, 150]], from: [240, -40], speed: 280, stay: 7, fire: ['spin', 0.8, 0.17, 30], exit: 'up' },
    { t: 13.0, kind: 'fly', n: 9, gap: 0.13, path: 'climb', speed: 300 },
    { t: 13.8, kind: 'fly', n: 9, gap: 0.13, path: 'climb', mirror: true, speed: 300 }
  ] },
  // 24 · breath
  { name: 'Ultima parata', calm: true, groups: [
    { t: 0.5, kind: 'wing', n: 12, gap: 0.12, path: 'coil', speed: 320 },
    { t: 1.1, kind: 'fly', n: 10, gap: 0.14, path: 'snake', mirror: true, speed: 300 },
    { t: 5.4, kind: 'tender', n: 3, gap: 0.3, slots: V(240, 120, 3, 120, 20), from: [240, -40], speed: 260, stay: 4, exit: 'up' },
    { t: 9.0, kind: 'wing', n: 12, gap: 0.12, path: 'eight', mirror: true, speed: 320 }
  ] },
  // 25 · boss
  { name: 'Le Sorelle', boss: 'sorelle' }
];
const LAST = WAVES.length;

// La Voce on the radio (trial/voice.js): at the start of these waves, and after the last boss
const RADIO = { 4: 'l4', 6: 'l6', 9: 'l9', 11: 'l11', 14: 'l14', 16: 'l16', 19: 'l19', 21: 'l21', 24: 'l24' };
// Somebody always flies just ahead of you
const RIVALS = [['BULLONE', 150000], ['IRINA', 400000, 'SUPERATA'], ['KIRA', 900000, 'SUPERATA'], ['LA VOCE', 3500000, 'SUPERATA']];

// Bosses: a name, a sentence, one idea to understand.
const BOSSES = {
  scorza:     { name: 'SCORZA', title: 'Guardia della Soglia', line: 'Nessuno torna su con la mia porta alle spalle.', hint: 'La corazza si apre dopo la carica', sprite: 'boss', hp: 3300, r: 52, pts: 20000 },
  tessitrice: { name: 'TESSITRICE', title: 'Filava prima della Luna', line: 'Ti ho già contato i fili. Resta fermo.', hint: 'Cerca lo spicchio senza fili', sprite: 'hive', hp: 6600, r: 48, pts: 50000 },
  macina:     { name: 'LA MACINA', title: 'Mangia quello che trova', line: 'Sassi, navi, piloti. In bocca fanno lo stesso rumore.', hint: 'Quando grandina, mettiti dietro un sasso', sprite: 'macina', hp: 6600, r: 52, pts: 70000 },
  tuono:      { name: 'IL TUONO', title: 'Conta fino a uno', line: 'Prima mi vedi. Poi mi senti. Poi basta.', hint: 'Colpisce dove sei adesso: spostati', sprite: 'tuono', hp: 5400, r: 46, pts: 90000 },
  sorelle:    { name: 'LE SORELLE', title: 'Una dorme, l’altra guarda', line: 'Se guardi lei, ti prendo io.', hint: 'Colpisci quella con l’occhio aperto', sprite: 'sorella', hp: 5800, r: 38, pts: 120000 }
};

// After every boss: fly into one of three. A gain and a price, no numbers to stack.
const CHOICES = [
  [
    { id: 'blade', name: 'LAMA', plus: 'Da vicino vale x6', minus: 'Da lontano la metà' },
    { id: 'echo', name: 'ECO', plus: 'Ogni colpo sfiorato torna indietro', minus: 'Overdrive più lento' },
    { id: 'double', name: 'PIENA', plus: 'Overdrive lungo il doppio', minus: 'Due tacche di scafo' }
  ], [
    { id: 'still', name: 'MIRA', plus: 'Da fermo spari molto di più', minus: 'In volo spari meno' },
    { id: 'chorus', name: 'CORO', plus: 'Una formazione completa ricarica le abilità', minus: 'Col tempo ricaricano piano' },
    { id: 'clean', name: 'SCIA', plus: 'Chi cade porta via i suoi colpi', minus: 'Sfiorare rende la metà' }
  ], [
    { id: 'bet', name: 'AZZARDO', plus: 'Moltiplicatore fino a x12', minus: 'Un colpo lo riporta a x1' },
    { id: 'last', name: 'ORLO', plus: 'Con una tacca fai il doppio dei danni', minus: 'Niente più riparazioni' },
    { id: 'tail', name: 'CODA', plus: 'Spari anche all’indietro', minus: 'Davanti un po’ meno' }
  ], [
    { id: 'heavy', name: 'ZAVORRA', plus: 'Una tacca di scafo in più', minus: 'La nave è più lenta' },
    { id: 'twice', name: 'DOPPIO FONDO', plus: 'Tieni due Overdrive', minus: 'Ognuno dura meno' },
    { id: 'hunger', name: 'FAME', plus: 'Ogni abbattimento vicino ricarica', minus: 'Le ondate perfette non riparano' }
  ]
];

// Abilities light up one at a time, and you pick them in flight: one job each, none is simply stronger.
// cd = seconds to come back; a close kill takes half a second off. `slot` of the later offers: whose place they take.
const ABILITIES = {
  dash:    { name: 'SCATTO', icon: 'speed_boost', cd: 5, text: 'Attraversi i colpi' },
  frag:    { name: 'GRANATA', icon: 'frag_bomb', cd: 10, text: 'Apre un buco davanti' },
  reflect: { name: 'RIFLESSO', icon: 'magnetic_field', cd: 9, text: 'Per un secondo rimandi i colpi' },
  twin:    { name: 'GEMELLA', icon: 'clone', cd: 17, text: 'Resta lì, spara e li distrae' },
  slow:    { name: 'CLESSIDRA', icon: 'time_slow', cd: 19, text: 'Rallenta tutto tranne te' },
  chain:   { name: 'FULMINE', icon: 'chain_lightning', cd: 12, text: 'Salta su chi vola vicino' },
  hole:    { name: 'BUCO NERO', icon: 'black_hole', cd: 21, text: 'Mangia colpi, poi scoppia' },
  blades:  { name: 'LAME', icon: 'vortex', cd: 18, text: 'Tagliano chi ti sta addosso' },
  salvo:   { name: 'RAZZI', icon: 'missile_salvo', cd: 9, text: 'Uno per ogni colpo sfiorato' },
  snow:    { name: 'PALLA DI NEVE', icon: 'snowball', cd: 13, text: 'Cresce con i colpi che mangia' },
  emp:     { name: 'BLACKOUT', icon: 'emp', cd: 20, text: 'Smettono di sparare' },
  heal:    { name: 'OFFICINA', icon: 'heal', cd: 40, text: 'Una tacca, ma per un po’ non spari' },
  rewind:  { name: 'RITORNO', icon: 'time_warp', cd: 32, text: 'Torni a tre secondi fa' },
  phoenix: { name: 'FENICE', icon: 'phoenix', cd: 75, text: 'Se ti abbattono, rinasci' },
  crown:   { name: 'CORONA', icon: 'god_mode', cd: 26, text: 'Non spari: travolgi' }
};
// before which wave they are offered, and the slot they go in
const OFFERS = { 4: { slot: 0, ids: ['dash', 'frag', 'reflect'] }, 6: { slot: 1, ids: ['twin', 'slow', 'chain'] }, 11: { slot: 2, ids: ['hole', 'blades', 'salvo'] }, 16: { slot: 0, swap: true, ids: ['snow', 'emp', 'heal'] }, 21: { slot: 1, swap: true, ids: ['rewind', 'phoenix', 'crown'] } };
