// ===== THE TEN-WAVE RUN =====
// The new run on its own (plan "La partita", step 1). It borrows the look and the
// audio engine of the game (visuals, sprites, entities, audio) and nothing else:
// no accounts, no coins, no windows. Fixed 60 Hz steps, so it plays the same everywhere.

const W = 480, H = 700, STEP = 1 / 60, TAU = Math.PI * 2;
const C = { ink: '#0c1638', bone: '#f3ecdf', dim: '#a9c0d8', gold: '#ffc24d', aqua: '#7fe0d2', violet: '#a596f2' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const ease = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const fmt = n => Math.round(n).toLocaleString('it-IT', { useGrouping: 'always' });
const TOUCH = typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE;
const RIVAL = { name: 'IRINA', score: 400000 };       // the score to beat until you have your own
const HULL = 3, LIVES = 3, OD_TIME = 4;
const WEAPONS = { lancia: 'LANCIA', ventaglio: 'VENTAGLIO', spola: 'SPOLA' }, WKEYS = Object.keys(WEAPONS);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('lb_prova_' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('lb_prova_' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } } };

// ── Paths: a smooth curve through the points, walked at constant speed ───────
function curve(pts) {
  const P = i => pts[clamp(i, 0, pts.length - 1)], at = u => {
    const i = Math.min(pts.length - 2, Math.floor(u)), t = u - i, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    return [0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
  };
  const table = [[0, 0]], n = (pts.length - 1) * 24;
  let last = at(0), len = 0;
  for (let i = 1; i <= n; i++) { const u = (i / n) * (pts.length - 1), p = at(Math.min(u, pts.length - 1.0001)); len += Math.hypot(p[0] - last[0], p[1] - last[1]); table.push([len, u]); last = p; }
  return { len, at(s) {
    let lo = 0, hi = table.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m][0] < s) lo = m; else hi = m; }
    const [l0, u0] = table[lo], [l1, u1] = table[hi];
    return at(Math.min(pts.length - 1.0001, lerp(u0, u1, clamp((s - l0) / (l1 - l0 || 1), 0, 1))));
  } };
}

// ── Sound: every one has an attack, a body and a tail, and a place left or right ──
const Snd = (() => {
  const last = {}, SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
  const play = (name, gap, x, fn) => {
    if (!audioOn() || R.silent) return;
    const now = performance.now();
    if (now - (last[name] || 0) < gap) return;
    last[name] = now;
    try {
      const ctx = getAudioCtx(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      if (pan.pan) pan.pan.value = clamp((x - 240) / 300, -0.8, 0.8);
      pan.connect(AUDIO.sfx);
      fn(ctx.currentTime, pan);
    } catch (e) { /* no audio */ }
  };
  const r = (a, b) => a + Math.random() * (b - a);
  return {
    // the pitch moves a little at every shot: it plays the whole time
    shot(x, w) { play('shot', 85, x, (t, out) => {
      const k = r(0.9, 1.12) * (w === 'ventaglio' ? 0.82 : w === 'spola' ? 1.18 : 1);
      voice({ f: 760 * k, to: 210 * k, dur: 0.055, type: 'triangle', vol: 0.09 * r(0.7, 1), out });
      noise({ f: 2600 * k, to: 900, dur: 0.03, vol: 0.035, type: 'bandpass', q: 0.8, out });
    }); },
    tick(x) { play('tick', 50, x, (t, out) => noise({ f: r(2600, 3800), dur: 0.02, vol: 0.05, type: 'bandpass', q: 3, out })); },
    clang(x) { play('clang', 70, x, (t, out) => { voice({ f: r(1500, 1700), dur: 0.07, type: 'triangle', vol: 0.05, out }); voice({ f: r(2300, 2500), dur: 0.05, type: 'sine', vol: 0.04, out }); }); },
    // a shell breaking; the note climbs with the multiplier
    crack(x, mult, near) { play('crack', 38, x, (t, out) => {
      noise({ f: r(3800, 5200), to: 700, dur: 0.07, vol: 0.3, type: 'bandpass', q: 0.9, out });
      voice({ f: r(150, 180), to: 58, dur: 0.13, type: 'sine', vol: 0.34, out });
      const n = 220 * Math.pow(2, SCALE[Math.min(SCALE.length - 1, Math.round(mult) - 1 + (near >= 4 ? 3 : 0))] / 12);
      voice({ f: n, dur: near >= 4 ? 0.3 : 0.14, type: 'triangle', vol: near >= 4 ? 0.13 : 0.07, at: t + 0.015, out, verb: 0.5 });
    }); },
    big(x) { play('big', 90, x, (t, out) => {
      noise({ f: 3600, to: 160, dur: 0.12, vol: 0.5, out });
      voice({ f: 96, to: 30, dur: 0.75, type: 'sine', vol: 0.75, out });
      noise({ f: 900, to: 90, dur: 0.9, vol: 0.3, at: t + 0.05, out, verb: 0.7 });
      for (let i = 0; i < 6; i++) noise({ f: r(1800, 4200), dur: 0.03, vol: 0.09, type: 'bandpass', q: 5, at: t + 0.12 + i * r(0.05, 0.09), out, verb: 0.4 });
    }); },
    hurt(x) { play('hurt', 200, x, (t, out) => {
      noise({ f: 5200, to: 300, dur: 0.05, vol: 0.7, out });
      voice({ f: 74, to: 36, dur: 0.5, type: 'sine', vol: 0.95, out });
      voice({ f: 311, to: 148, dur: 0.42, type: 'sawtooth', vol: 0.16, lp: 900, lpTo: 200, out, verb: 0.6 });
    }); },
    dead(x) { play('dead', 400, x, (t, out) => {
      noise({ f: 2600, to: 70, dur: 1.3, vol: 0.6, out, verb: 0.7 });
      [220, 174.6, 130.8].forEach((f, i) => voice({ f, to: f * 0.5, dur: 0.9, type: 'sawtooth', vol: 0.12, lp: 1200, lpTo: 150, at: t + i * 0.09, out, verb: 0.6 }));
      voice({ f: 60, to: 26, dur: 1.2, type: 'sine', vol: 0.8, out });
    }); },
    graze(x) { play('graze', 45, x, (t, out) => voice({ f: r(1900, 2300), to: 3000, dur: 0.05, type: 'sine', vol: 0.055, out, verb: 0.3 })); },
    take(x) { play('take', 60, x, (t, out) => [392, 587, 784].forEach((f, i) => { voice({ f, dur: 0.22, type: 'triangle', vol: 0.15, at: t + i * 0.06, out, verb: 0.4 }); voice({ f: f * 2.01, dur: 0.1, type: 'sine', vol: 0.05, at: t + i * 0.06, out }); })); },
    form(x) { play('form', 60, x, (t, out) => [523, 659, 988].forEach((f, i) => voice({ f, dur: 0.3, type: 'sine', vol: 0.12, at: t + i * 0.045, out, verb: 0.6 }))); },
    ready() { play('ready', 300, 240, (t, out) => { voice({ f: 196, to: 392, glide: 0.35, dur: 0.6, type: 'triangle', vol: 0.2, out, verb: 0.6 }); voice({ f: 784, dur: 0.5, type: 'sine', vol: 0.08, at: t + 0.3, out, verb: 0.7 }); }); },
    burst() { play('burst', 300, 240, (t, out) => {
      noise({ f: 300, to: 7000, dur: 0.35, vol: 0.4, type: 'bandpass', q: 0.8, out, verb: 0.5 });
      voice({ f: 55, to: 110, dur: 0.6, type: 'sine', vol: 0.7, out });
      [392, 494, 587, 784, 988].forEach((f, i) => voice({ f, dur: 0.5, type: 'triangle', vol: 0.11, at: t + 0.05 + i * 0.05, out, verb: 0.6 }));
    }); },
    // something huge breathing: before the first boss word, and the shadow of wave 1
    breath(v = 0.5) { play('breath', 500, 240, (t, out) => {
      voice({ f: 41, to: 33, dur: 2.2, attack: 0.5, type: 'sawtooth', vol: v * 0.5, lp: 160, lpTo: 80, out, verb: 0.8 });
      noise({ f: 240, to: 110, dur: 2.0, attack: 0.6, vol: v * 0.5, out, verb: 0.8 });
    }); },
    word(i) { play('word', 40, 240, (t, out) => { const f = 92 + (i * 37) % 31; voice({ f, to: f * 0.9, dur: 0.07, type: 'sawtooth', vol: 0.13, lp: 700, q: 6, out, verb: 0.5 }); }); }
  };
})();

// ── Machines break into pieces of themselves: no rings, no circles ──────────
const chunkCache = {};
function chunksOf(name, parts) {
  if (chunkCache[name]) return chunkCache[name];
  if (!SpriteBook.loaded) return [];
  const ship = name === 'falco', [w, h] = ship ? [Fighter.W, Fighter.H] : SPRITE_SHEETS[name], z = 1, src = document.createElement('canvas');
  src.width = w; src.height = h;
  const x = src.getContext('2d', { willReadFrequently: true });
  if (ship) Fighter.draw(x, name, w / 2, h / 2, { bare: true }); else SpriteBook.draw(x, name, 0, w / 2, h / 2);
  const d = x.getImageData(0, 0, w, h), seeds = Array.from({ length: parts }, (_, i) => [w * (0.5 + 0.34 * Math.cos(i * 2.4) * Math.sqrt((i + 0.5) / parts) * 1.3), h * (0.5 + 0.34 * Math.sin(i * 2.4) * Math.sqrt((i + 0.5) / parts) * 1.3)]);
  const outs = seeds.map(() => x.createImageData(w, h));
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const k = (py * w + px) * 4;
    if (!d.data[k + 3]) continue;
    let b = 0, bd = 1e9;
    seeds.forEach(([sx, sy], i) => { const q = Math.hypot(px - sx, py - sy) + ((px * 7 + py * 13) % 5) * 0.5; if (q < bd) { bd = q; b = i; } });
    for (let j = 0; j < 4; j++) outs[b].data[k + j] = d.data[k + j];
  }
  return (chunkCache[name] = outs.map((im, i) => {
    const c = document.createElement('canvas'); c.width = w * z; c.height = h * z;
    c.getContext('2d').putImageData(im, 0, 0);
    return { c, w, h, cx: seeds[i][0] - w / 2, cy: seeds[i][1] - h / 2 };
  }));
}

// ── State ────────────────────────────────────────────────────────────────────
const R = {
  state: 'title', t: 0, keys: {}, drag: [0, 0], silent: false, best: store.get('best', 0), seen: store.get('seen', {}),
  bg: null, ship: null
};

function newRun() {
  Object.assign(R, {
    state: 'play', time: 0, wave: 0, waveT: 0, phase: 'gap', gapT: 0.5,
    ship: { x: 240, y: 575, vx: 0, vy: 0, bank: 0, hull: HULL, hullMax: HULL, lives: LIVES, inv: 1.5, weapon: 'lancia', level: 1, cool: 0, alt: 0, in: 1, dead: 0, showHull: 2.5, noseY: 0 },
    foes: [], shots: [], bullets: [], items: [], chunks: [], sparks: [], floats: [], gems: [], lines: [], choices: null, slashes: [], booms: [],
    score: 0, shown: 0, mult: 1, steps: 0, peak: 1, od: 0, odT: 0, odFlash: 0, boss: null, groups: [], perk: null,
    stop: 0, slow: 0, shake: 0, flash: 0, hurtT: 0, waveHit: false, waveLost: 0, shuttleT: 0,
    lost: { far: 0, hit: 0, form: 0 }, stats: { hits: 0, grazes: 0, near: 0, forms: 0, kills: 0, perfect: 0, foes: 0 }, passed: false,
    shadow: -1, guilty: null, title: null, words: null, hints: { ...R.seen }, hint: null, hintT: 0
  });
  R.bg = new Scenes.Journey(); if (R.lean) R.bg.rate = R.lean;
  Music.play('game'); Music.setDuck(1);
  hint('move', TOUCH ? 'Trascina il dito' : 'Muoviti con WASD o le frecce', 4.5);
}

// A hint is a line that floats with the thing it is about, once per device
function hint(id, text, secs = 4, on = null) {
  if (R.seen[id]) return;
  R.seen[id] = 1; if (!R.silent) store.set('seen', R.seen);
  R.hint = { text, on: on || (() => [R.ship.x, R.ship.y + (R.ship.showHull > 0 ? 84 : 46)]) }; R.hintT = secs;
}
const float = (x, y, text, color = C.bone, size = 8, life = 0.8) => { if (R.floats.length < 40) R.floats.push({ x: clamp(x, 50, 430), y, text, color, size, t: 0, life }); };
const shake = (m, t) => { if (m * t >= R.shake * 0.3) { R.shake = m; R.shakeT = R.shakeD = t; } };

// ── Bullets: every pattern is a drawing with a way through ───────────────────
// one pace for the whole run: later waves weave more drawings, they never fly faster
const BULLET_PACE = 0.95;
function bullet(x, y, a, v, r = 4, o = {}) { v *= BULLET_PACE; if (R.bullets.length < 700) R.bullets.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r, t: 0, grazed: false, ...o }); }
const aimAt = (x, y) => Math.atan2(R.ship.y - y, R.ship.x - x);
const PATTERN = {
  aim2(e) { const a = aimAt(e.x, e.y); for (const k of [0, 1]) bullet(e.x, e.y + 12, a, 128 + k * 24, 4); },
  aim3(e) { const a = aimAt(e.x, e.y); for (const w of [-0.32, 0, 0.32]) for (const k of [0, 1, 2]) bullet(e.x, e.y + 12, a + w, 100 + k * 18, 4); },
  fan5(e) { const a = aimAt(e.x, e.y); for (const k of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) for (const v of [0, 20]) bullet(e.x, e.y + 12, a + k * 0.22, 84 + v - Math.abs(k) * 4, 4); },
  drip(e) { for (const k of [-1, 0, 1]) bullet(e.x, e.y + 8, Math.PI / 2 + k * 0.3, 80 - Math.abs(k) * 6, 4); },
  // six petals: the bullets of a petal leave together at different speeds
  flower(e, i) { const n = 60, off = Math.PI / 2 + (i % 2 ? TAU / 12 : 0); for (let k = 0; k < n; k++) { const a = k / n * TAU, s = Math.abs(Math.cos(a * 3)); if (s < 0.34) continue; for (const v of [1, 0.72]) bullet(e.x, e.y + 10, off + a, (46 + 48 * s) * v, 4.5); } },
  // the five moths draw one falling curtain; the door moves one step at a time
  curtain(e, i) { const door = [2, 0, 3][i % 3]; if (e.idx === door) return; for (const k of [-2, -1, 0, 1, 2]) { bullet(e.x + k * 17, e.y + 34, Math.PI / 2 - k * 0.03, 88, 4.5); bullet(e.x + k * 17, e.y + 14, Math.PI / 2 - k * 0.03, 88, 4.5); bullet(e.x + k * 17, e.y - 6, Math.PI / 2 - k * 0.03, 88, 4.5); } }
};

// ── Waves ────────────────────────────────────────────────────────────────────
function startWave() {
  const w = WAVES[R.wave], s = R.ship;
  R.wave++; R.waveT = 0; R.waveHit = false; R.waveLost = 0;
  if (w.boss) return startBoss(w.boss);
  R.phase = 'wave';
  R.title = { text: `ONDATA ${R.wave}`, sub: w.name, big: true, t: 0 }; s.showHull = Math.max(s.showHull, 2.4);
  R.groups = w.groups.map(g => ({ g, sent: 0, down: 0, gone: 0 }));
  if (R.wave === 1) R.shadow = 0;       // something enormous passes behind the first flocks
}

function spawn(gr) {
  const g = gr.g, k = KIND[g.kind], i = gr.sent++, m = g.mirror ? -1 : 1, mx = p => [m < 0 ? W - p[0] : p[0], p[1]];
  const late = R.wave > 5 ? 1.45 : 1;
  const e = { gr, idx: i, kind: g.kind, sprite: k.sprite, r: k.r, hp: k.hp * late, max: k.hp * late, pts: k.pts, big: k.big, armour: k.armour, t: 0, s: 0, flash: 0, speed: g.speed, state: 'path', fired: 0, x: -99, y: -99, a: 0 };
  if (g.path) e.curve = PATHS[g.path + m] || (PATHS[g.path + m] = curve(PATHS[g.path].map(mx)));
  else { const to = mx(g.slots[i]), from = g.from; e.slot = to; e.stay = g.stay; e.curve = curve([from, [lerp(from[0], to[0], 0.2) + (to[0] > 240 ? 60 : to[0] < 240 ? -60 : 0), lerp(from[1], to[1], 0.75) + 40], to]); }
  R.stats.foes++;
  R.foes.push(e);
}

function foeStep(e, dt) {
  const g = e.gr && e.gr.g; e.t += dt; e.flash = Math.max(0, e.flash - dt * 7); e.near = 0;
  const px = e.x, py = e.y;
  if (e.state === 'path') {
    e.s += e.speed * dt * (e.slot ? Math.max(0.25, Math.min(1, (e.curve.len - e.s) / 90)) : 1);
    [e.x, e.y] = e.curve.at(e.s);
    if (e.s >= e.curve.len - 1) { if (e.slot) { e.state = 'hold'; e.h = 0; } else e.out = true; }
  } else if (e.state === 'hold') {
    e.h += dt; const k = Math.min(1, e.h);
    e.x = e.slot[0] + Math.sin(e.h * 1.3) * 14 * k; e.y = e.slot[1] + Math.sin(e.h * 2.1) * 5 * k;
    // one at a time, and nobody stays: alone, a creature attacks or leaves
    if (e.h > e.stay + (g.exit === 'up' ? 0 : e.idx * 0.3)) { e.state = g.exit; e.h = 0; e.vx = 0; e.vy = 0; e.aim = null; }
  } else if (e.state === 'up') { e.h += dt; e.y -= (60 + e.h * 260) * dt; if (e.y < -60) e.out = true; }
  else if (e.state === 'dive') {
    e.h += dt; const tx = e.h < 0.9 ? clamp((R.ship.x - e.x) * 1.4, -170, 170) : e.vx;
    e.vx = lerp(e.vx, tx, Math.min(1, dt * 4)); e.vy = Math.min(330, e.vy + 420 * dt); e.x += e.vx * dt; e.y += e.vy * dt; if (e.y > H + 60) e.out = true;
  } else if (e.state === 'charge') {
    e.h += dt;
    if (e.h < 0.55) { e.y -= 26 * dt; if (e.h < 0.4) e.aim = aimAt(e.x, e.y); }                // rears back, shows the line, goes
    else { if (e.h - dt < 0.55) { e.vx = Math.cos(e.aim) * 640; e.vy = Math.max(300, Math.sin(e.aim) * 640); } e.x += e.vx * dt; e.y += e.vy * dt; if (e.y > H + 60 || e.x < -80 || e.x > W + 80) e.out = true; }
  }
  e.mx = (e.x - px) / dt; e.my = (e.y - py) / dt; const lean = clamp(e.mx / 260, -1, 1); e.a = lerp(e.a, lean * 0.5, 0.2);
  if (g && g.fire && e.y > 0 && e.y < 420) {
    const [name, first, every0, times0] = g.fire, late = R.wave >= 6, every = every0 > 5 && late ? 1.1 : every0 * (late ? 0.7 : 0.9), times = late ? Math.ceil(times0 * 1.5) : times0, clock = e.slot ? (e.state === 'hold' ? e.h : -1) : e.t - e.idx * 0.0;
    if (e.fired < times && clock >= first + e.fired * every) { PATTERN[name](e, e.fired); e.fired++; }
  }
}

// ── Bosses ───────────────────────────────────────────────────────────────────
function startBoss(id) {
  const d = BOSSES[id];
  R.phase = 'intro'; R.introT = 0; R.title = null;
  // one second of silence, then it breathes
  Music.stop(); Music.setDuck(0.02);
  R.words = { name: d.name, title: d.title, text: d.line, n: 0, t: -1.1 };
  R.boss = { id, d, x: 240, y: -130, hp: d.hp, max: d.hp, r: d.r, t: 0, flash: 0, state: 'enter', st: 0, i: 0, ang: 0, armour: false, rage: false, boss: true, pts: d.pts, sprite: d.sprite, life: 0 };
}

function bossStep(b, dt) {
  b.fold = lerp(b.fold || 0, b.armour ? 1 : 0, Math.min(1, dt * 9));      // the armoured wings of SCORZA
  b.t += dt; b.st += dt; b.flash = Math.max(0, b.flash - dt * 8);
  const go = s => { b.state = s; b.st = 0; b.i = 0; };
  const each = (every, from = 0) => { if (b.st >= from + b.i * every) { b.i++; return true; } return false; };
  if (R.phase === 'intro') {
    b.y = lerp(-130, 150, ease((R.introT - 1.0) / 1.6)); b.x = 240;
    if (R.introT > 4.2) { R.phase = 'boss'; R.words = null; Music.play('boss'); Music.setDuck(1); go(b.id === 'scorza' ? 'fans' : 'spiral'); R.waveT = 0; hint('boss' + b.id, b.d.hint, 4, () => [b.x, b.y + 92]); }
    return;
  }
  b.life += dt;
  if (!b.rage && b.hp < b.max * 0.45) { b.rage = true; b.turn = 0; float(b.x, b.y + 80, b.id === 'scorza' ? 'LA CORAZZA CEDE' : 'I FILI SI STRINGONO', C.gold, 10, 1.4); shake(6, 0.4); Snd.breath(0.7); }
  const hard = b.rage || b.life > 50;

  if (b.id === 'scorza') {
    // One idea: shell shut while it hunts, wide open after it lands.
    if (b.state === 'fans') {
      b.armour = false; b.x = lerp(b.x, 240 + Math.sin(b.t * 0.9) * 90, dt * 2); b.y = lerp(b.y, 140, dt * 2);
      if (each(hard ? 1.0 : 1.25, 0.5) && b.i <= 4) {
        const a = Math.PI / 2 + (b.i % 2 ? 0.09 : -0.09), n = hard ? 13 : 11;
        for (let k = 0; k < n; k++) for (const v of [0, 1, 2]) bullet(b.x, b.y + 46, a + (k - (n - 1) / 2) * 0.235, 88 + v * 20, 4.5);
        if (hard) { const p = aimAt(b.x, b.y); for (const v of [0, 1, 2]) bullet(b.x, b.y + 46, p, 138 + v * 22, 4); }
        Snd.clang(b.x);
      }
      if (b.st > (hard ? 4.8 : 5.6)) go('shut');
    } else if (b.state === 'shut') {
      b.armour = true;                       // closes and hangs over you: the dashed line is where it lands
      b.x = lerp(b.x, clamp(R.ship.x, 70, 410), dt * 5); b.y = lerp(b.y, 90, dt * 4);
      if (b.st > (hard ? 0.95 : 1.25)) { go('slam'); b.vy = 0; }
    } else if (b.state === 'slam') {
      b.armour = true; if (b.st > 0.22) { b.vy = Math.min(1150, (b.vy || 0) + 4200 * dt); b.y += b.vy * dt; }
      if (b.y >= 520) {
        b.y = 520; shake(11, 0.5); Snd.big(b.x);
        const n = hard ? 22 : 18;
        for (let k = 0; k < n; k++) { const a = k / n * TAU + 0.09; for (const v of [1, 0.75, 0.5]) bullet(b.x, b.y, a + (v === 0.75 ? 0.12 : 0), (84 + 34 * Math.abs(Math.cos(a * 2))) * v, 4.5); }
        go('open');
      }
    } else {                                // stuck with the shell open: get close
      b.armour = false; b.soft = b.st < 2.6;
      if (b.st > 0.4) b.y = lerp(b.y, 230, dt * 1.1);
      if (b.st > 3.0) { b.soft = false; b.laps = (b.laps || 0) + 1; go(hard && b.laps % 3 !== 0 ? 'shut' : 'fans'); }
    }
  } else {
    // One idea: threads cut the field in slices, one slice stays free.
    b.armour = false;
    b.x = lerp(b.x, 240 + (b.state === 'web' ? 0 : Math.sin(b.t * 0.55) * 70), dt * 1.6); b.y = lerp(b.y, b.state === 'web' ? 180 : 145, dt * 1.6);
    if (b.state === 'spiral') {
      b.ang += dt * (hard ? 1.25 : 1.0) * ((b.dir = b.dir || 1));
      if (each(hard ? 0.1 : 0.13, 0.6)) for (let k = 0; k < (hard ? 7 : 6); k++) { bullet(b.x, b.y + 14, b.ang + k * TAU / (hard ? 7 : 6), 84, 4.5); if (hard && b.i % 3 === 0) bullet(b.x, b.y + 14, -b.ang * 0.7 + k * TAU / 7, 62, 4.5); }
      if (b.st > 5) { b.dir *= -1; b.R = R.bullets.length; go('web'); }
    } else if (b.state === 'web') {
      if (b.st - dt < 0.7 && b.st >= 0.7) {
        const n = hard ? 7 : 6, base = aimAt(b.x, b.y) + (b.dir > 0 ? 0.5 : -0.5) * TAU / n;   // you stand in the middle of a slice
        for (let k = 0; k < n; k++) R.lines.push({ a: base + k * TAU / n, w: b.dir * (hard ? 0.3 : 0.22), t: 0, warn: 1.1, live: 3.2, b });
      }
      if (b.st > 2.2 && b.st < 5 && each(hard ? 0.85 : 1.1, 2.2)) { const n = 40, off = b.i * 0.35; for (let k = 0; k < n; k++) if (k % 5 > 1) bullet(b.x, b.y, off + k / n * TAU, 78, 4); }
      if (b.st > 5.6) go('brood');
    } else {
      if (each(0.28, 0.3) && b.i <= (hard ? 8 : 6)) hatch(b, b.i);
      if (b.st > 1.8 && b.st - dt <= 1.8 || (hard && b.st > 3.0 && b.st - dt <= 3.0)) PATTERN.flower(b, b.st > 2.5 ? 1 : 0);
      if (b.st > 4.4) go('spiral');
    }
  }
}
function hatch(b, i) {
  const s = i % 2 ? 1 : -1, c = curve([[b.x, b.y], [b.x + s * 90, b.y - 40], [b.x + s * 190, b.y + 90], [240 + s * 150, 430], [240 - s * 60, 560], [240 - s * 290, 600]]);
  R.foes.push({ gr: null, idx: i, kind: 'wing', sprite: 'drone', r: 13, hp: 26, max: 26, pts: 100, t: 0, s: 0, flash: 0, speed: 260, state: 'path', fired: 0, x: b.x, y: b.y, a: 0, curve: c });
}

// ── Weapons ──────────────────────────────────────────────────────────────────
// Three guns with their own shape. Level 4 is another weapon, not more numbers.
function fire(dt) {
  const s = R.ship; if (s.dead > 0) return;
  const od = R.odT > 0, k = od ? 1.7 : 1, x = s.x, y = s.y - 20, L = s.level;
  s.beam = s.weapon === 'lancia' && L >= 4;
  s.cool -= dt * k;
  const bolt = (dx, dy, a, dmg, o = {}) => R.shots.push({ x: x + dx, y: y + dy, vx: Math.sin(a) * 680, vy: -Math.cos(a) * 680, dmg, w: 3, t: 0, ...o });
  if (s.weapon === 'lancia') {
    if (s.beam) {                                    // one steady lance through everything
      s.beamW = lerp(s.beamW || 0, od ? 12 : 8, 0.2);
      for (const e of targets()) if (Math.abs(e.x - x) < e.r + s.beamW && e.y < y) hurtFoe(e, (e.boss ? 235 : 300) * dt * k, e.x, Math.min(y, e.y + e.r), true);
      if (s.cool <= 0) { s.cool = 0.11; Snd.shot(x, 'lancia'); }
    } else if (s.cool <= 0) {
      s.cool = 0.092; Snd.shot(x, 'lancia'); s.alt ^= 1;
      if (L === 1) bolt(s.alt ? 3 : -3, 0, 0, 12.5); else if (L === 2) { bolt(-5, 0, 0, 9); bolt(5, 0, 0, 9); } else { bolt(-7, 3, 0, 8); bolt(0, -4, 0, 9.5); bolt(7, 3, 0, 8); }
    }
  } else if (s.weapon === 'ventaglio') {
    if (s.cool <= 0) {
      Snd.shot(x, 'ventaglio');
      if (L >= 4) { s.cool = 0.27; R.shots.push({ x, y, vx: 0, vy: -470, dmg: 34, wave: true, w: 26, t: 0, hit: new Set() }); }
      else { s.cool = 0.135; const n = 1 + L * 2, step = 0.19; for (let i = 0; i < n; i++) bolt((i - (n - 1) / 2) * 3, Math.abs(i - (n - 1) / 2) * 2, (i - (n - 1) / 2) * step, 7.6); }
    }
  } else {
    if (s.cool <= 0) { s.cool = 0.105; Snd.shot(x, 'spola'); s.alt ^= 1; bolt(s.alt ? 4 : -4, 0, 0, 6.5 + L); }
    const max = L >= 4 ? 0 : L; R.shuttleT -= dt * k;
    if (max && R.shuttleT <= 0) { R.shuttleT = 0.95 - L * 0.13; for (const side of [-1, 1]) R.shots.push({ shuttle: side, t: 0, x, y: s.y, dmg: 16 + L * 3, w: 10, hits: new Map(), span: 1 + L * 0.12 }); }
    if (L >= 4) {                                    // two shuttles never stop weaving round you, and cut bullets
      R.weave = (R.weave || 0) + dt * 5.2 * k;
      for (const side of [0, Math.PI]) {
        const a = R.weave + side, q = { x: x + Math.cos(a) * 118, y: s.y - 46 + Math.sin(a * 2) * 62 };
        for (const e of targets()) if (Math.hypot(e.x - q.x, e.y - q.y) < e.r + 17) hurtFoe(e, 300 * dt * k, q.x, q.y, true);
        for (const b of R.bullets) if (!b.dead && Math.hypot(b.x - q.x, b.y - q.y) < 15) { b.dead = true; spark(b.x, b.y, 3, C.bone); }
      }
    }
  }
}
const targets = () => (R.boss && R.phase !== 'intro' ? [R.boss, ...R.foes] : R.foes);

function shotStep(b, dt) {
  b.t += dt;
  if (b.shuttle) {                                   // out wide, then back up through the field
    const s = R.ship, k = b.t / 0.85; if (k >= 1) { b.dead = true; return; }
    const a = k * Math.PI; b.x = s.x + b.shuttle * Math.sin(a) * 165 * b.span; b.y = s.y + 20 - Math.sin(a * 0.5) * 150 - Math.sin(a) * 110;
  } else if (b.homing) {
    const e = R.boss && R.phase !== 'intro' ? R.boss : R.foes.find(f => f.y > 0);
    if (e) { const a = Math.atan2(e.y - b.y, e.x - b.x); b.vx = lerp(b.vx, Math.cos(a) * 620, dt * 6); b.vy = lerp(b.vy, Math.sin(a) * 620, dt * 6); }
    b.x += b.vx * dt; b.y += b.vy * dt;
  } else { b.x += b.vx * dt; b.y += b.vy * dt; if (b.wave) b.w = Math.min(96, b.w + 150 * dt); }
  if (b.y < -30 || b.x < -30 || b.x > W + 30 || b.y > H + 90) { b.dead = true; return; }
  for (const e of targets()) {
    if (e.hp <= 0 || e.y < -10) continue;
    if (Math.abs(e.x - b.x) > e.r + b.w / 2 + 2 || Math.abs(e.y - b.y) > e.r + 8) continue;
    if (b.hit) { if (b.hit.has(e)) continue; b.hit.add(e); } else if (b.hits) { if (b.t - (b.hits.get(e) || -1) < 0.16) continue; b.hits.set(e, b.t); }
    else b.dead = true;
    hurtFoe(e, b.dmg, b.x, b.y, !!(b.hit || b.hits));
    if (b.dead) return;
  }
}

// from below, plates stop everything that isn't piercing; beside them the shell is thin
function hurtFoe(e, dmg, x, y, pierce) {
  if (e.hp <= 0) return;
  if (e.armour && (e.boss || (!pierce && y > e.y - 4 && Math.abs(x - e.x) < e.r * 0.72))) { if (Math.random() < 0.3) { spark(x, y, 2, C.gold); Snd.clang(x); } if (e.boss) return; dmg *= 0.12; }
  if (e.boss && e.soft) dmg *= 1.5;
  e.hp -= dmg; e.flash = Math.min(1, e.flash + (pierce ? 0.25 : 0.8));
  if (Math.random() < (pierce ? 0.15 : 0.5)) spark(x, y, 1, C.bone);
  Snd.tick(x);
  if (e.boss) R.score += dmg * 2 * proxOf(e) * R.mult;      // standing close to a boss pays all the time
  if (e.hp <= 0) kill(e);
}

// ── Score: one rule, the closer the better ───────────────────────────────────
function proxOf(e) { const d = Math.hypot(e.x - R.ship.x, e.y - R.ship.y) - e.r; return d < 85 ? 4 : d < 150 ? 3 : d < 230 ? 2 : 1; }
function kill(e) {
  e.hp = 0;
  if (e.boss) return killBoss(e);
  let p = proxOf(e); const far = p, blade = R.perk === 'blade';
  const m = blade ? (p === 4 ? 6 : p === 1 ? 0.5 : p) : p, pts = Math.round(e.pts * m * R.mult * (R.odT > 0 ? 2 : 1));
  R.score += pts;
  R.lost.far += e.pts * (4 - far) * R.mult * 0.5; R.lost.hit += e.pts * p * Math.max(0, R.peak - R.mult);
  R.stats.kills++; if (p === 4) R.stats.near++;
  gainMult(p);
  charge(1 + p * 0.6);
  if (p === 4) { float(e.x, e.y - 14, `x${m}`, C.gold, 12, 0.7); hint('near', 'Più sei vicino, più vale', 3.5, () => [R.ship.x, R.ship.y + 46]); } else if (e.big) float(e.x, e.y, fmt(pts), C.bone, 10, 1);
  shatter(e, p); Snd[e.big ? 'big' : 'crack'](e.x, R.mult, p);
  if (e.big) { shake(8, 0.35); R.stop = Math.max(R.stop, 0.06); clearNear(e, 170); }
  const gr = e.gr; if (!gr) return;
  if (++gr.down === gr.g.n && !gr.gone) {
    const bonus = 200 * gr.g.n * R.mult; R.score += bonus; R.stats.forms++;
    if (gr.g.n > 1) { float(e.x, e.y + 14, `FORMAZIONE ${fmt(bonus)}`, C.aqua, 8, 1.2); Snd.form(e.x); }
    if (gr.g.drop) drop(e.x, e.y);
  }
}
function gainMult(n) { R.steps += n; const need = 14 + R.mult * 9; if (R.mult < 8 && R.steps >= need) { R.steps -= need; R.mult++; R.peak = Math.max(R.peak, R.mult); R.multT = 0.5; } }
function charge(n) { if (R.odT > 0 || R.od >= 100) return; R.od = Math.min(100, R.od + n * (R.perk === 'echo' ? 0.55 : 1)); if (R.od >= 100) { R.odFlash = 1; Snd.ready(); hint('od', TOUCH ? 'Overdrive: tocca con un altro dito' : 'Overdrive: premi Spazio', 6); } }
function overdrive() {
  if (R.state !== 'play' || R.od < 100 || R.odT > 0 || R.ship.dead > 0) return;
  R.od = 0; R.odT = OD_TIME * (R.perk === 'double' ? 2 : 1); R.odMax = R.odT; R.flash = 0.7; shake(6, 0.3); Snd.burst();
  R.ship.inv = Math.max(R.ship.inv, 0.6);
  let n = 0; for (const b of R.bullets) if (!b.dead) { b.dead = true; n++; R.gems.push({ x: b.x, y: b.y, t: -Math.hypot(b.x - R.ship.x, b.y - R.ship.y) / 1400, vx: (Math.random() - 0.5) * 60, vy: -60 }); }
  R.lines = []; if (n > 3) float(R.ship.x, R.ship.y - 60, `${n} COLPI IN PUNTI`, C.gold, 10, 1.3);
}
function clearNear(e, r) { for (const b of R.bullets) if (Math.hypot(b.x - e.x, b.y - e.y) < r) { b.dead = true; spark(b.x, b.y, 1, C.bone); } }

function killBoss(b) {
  const t = Math.max(0, 60 - b.life), pts = Math.round((b.pts + t * 500) * R.mult);
  R.score += pts; float(b.x, b.y, fmt(pts), C.gold, 16, 2); shatter(b, 4); Snd.big(b.x); shake(16, 0.9); R.flash = 1; R.slow = 1.3;
  R.bullets.forEach(q => { q.dead = true; R.gems.push({ x: q.x, y: q.y, t: -Math.random() * 0.3, vx: 0, vy: -40 }); });
  R.foes.forEach(f => shatter(f, 1)); R.foes = []; R.lines = []; R.boss = null;
  Music.stop();
  if (R.wave < 10) drop(b.x, b.y);
  endWave(2.2);
}

function drop(x, y) {
  R.items.push({ x: clamp(x, 60, 420), y: clamp(y, 60, 420), t: 0, k: (WKEYS.indexOf(R.ship.weapon) + 1) % 3 });
  const it = R.items[R.items.length - 1];
  hint('p', 'Cambia arma mentre scende: prendila quando ti piace', 5, () => (R.items.includes(it) ? [it.x, it.y + 34] : null));
}
function take(it) {
  const s = R.ship, w = WKEYS[it.k]; Snd.take(s.x); s.showGun = 2.6;
  // every core is worth a level, whichever weapon you catch: the choice is how to shoot, not whether to grow
  const full = s.level >= 4; if (w !== s.weapon) { s.weapon = w; s.beamW = 0; }
  if (full) { R.score += 5000 * R.mult; charge(30); float(s.x, s.y - 44, fmt(5000 * R.mult), C.gold, 10, 1); return; }
  s.level++; const top = s.level === 4;
  float(s.x, s.y - 44, `${WEAPONS[w]} ${top ? 'PIENA' : s.level}`, top ? C.gold : C.aqua, top ? 14 : 11, 1.3);
  if (top) { R.flash = 0.5; R.stop = 0.08; }
}

// ── Getting hit: always a loss, always felt ──────────────────────────────────
function hitShip(x, y, r = 0) {
  const s = R.ship; if (s.inv > 0 || s.dead > 0 || R.state !== 'play') return false;
  R.guilty = { x, y, r, t: 1.1 }; s.hull--; s.inv = 1.6; s.showHull = 3; R.stats.hits++; R.waveHit = true;
  R.stop = 0.24; R.flash = 0; R.hurtT = 1; shake(9, 0.35);
  if (R.mult > 1) float(s.x, s.y - 46, `x${R.mult} > x${Math.max(1, Math.floor(R.mult / 2))}`, C.bone, 11, 1.2);
  R.mult = Math.max(1, Math.floor(R.mult / 2)); R.steps = 0;
  for (let i = 0; i < 5; i++) R.chunks.push({ bit: true, x: s.x, y: s.y, vx: (Math.random() - 0.5) * 380, vy: (Math.random() - 0.7) * 320, a: 0, va: 0, t: 0, life: 0.7 });
  Music.setDuck(0.15); setTimeout(() => { if (R.state === 'play' && R.phase !== 'intro') Music.setDuck(1); }, 900);
  if (s.hull <= 0) die(); else Snd.hurt(s.x);
  return true;
}
function die() {
  const s = R.ship; s.lives--; s.dead = 1.5; Snd.dead(s.x); shake(14, 0.7); R.slow = 0.7; R.od = Math.max(0, R.od - 40); R.odT = 0;
  shatter({ x: s.x, y: s.y, ship: true, sprite: 'falco', r: 24 }, 3);
  R.bullets.forEach(b => { b.dead = true; spark(b.x, b.y, 1, C.bone); }); R.lines = [];
  if (s.lives <= 0) { R.state = 'ending'; R.endT = 1.6; Music.stop(); }
}

// ── Effects ──────────────────────────────────────────────────────────────────
function spark(x, y, n, color) { for (let i = 0; i < n && R.sparks.length < (R.lean ? 90 : 260); i++) { const a = Math.random() * TAU, v = 60 + Math.random() * 170; R.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.18 + Math.random() * 0.25, color }); } }
function shatter(e, p) {
  const list = chunksOf(e.sprite, e.boss ? 16 : e.big ? 11 : 6), k = e.boss ? 1.1 : 1, push = (p || 1) * 22;
  for (const c of list) { const a = Math.atan2(c.cy, c.cx) + (Math.random() - 0.5) * 0.5, v = 70 + push + Math.random() * 110; R.chunks.push({ c, x: e.x, y: e.y, vx: Math.cos(a) * v * k, vy: Math.sin(a) * v * k - 40, a: 0, va: (Math.random() - 0.5) * 11, t: 0, life: e.boss ? 1.5 : 0.45 + Math.random() * 0.35 }); }
  if (e.boss) for (let i = 0; i < 9; i++) R.booms.push({ x: e.x + Math.cos(i * 2.4) * (i ? 14 + i * 6 : 0), y: e.y + Math.sin(i * 2.4) * (i ? 10 + i * 4 : 0), t: -i * 0.09 }); else if (e.big || e.ship) R.booms.push({ x: e.x, y: e.y, t: 0 });
  R.slashes.push({ x: e.x, y: e.y, t: 0, r: (e.boss ? 150 : e.big ? 70 : 20 + p * 7), a: Math.random() * TAU });
  spark(e.x, e.y, e.big || e.boss ? 26 : 4 + p, C.gold); spark(e.x, e.y, 4, C.bone);
}

// ── One step ─────────────────────────────────────────────────────────────────
function step(dt) {
  R.t += dt;
  if (R.bg) R.bg.update(dt * 1000);
  if (R.state !== 'play' && R.state !== 'ending') return;
  if (R.guilty && (R.guilty.t -= dt) <= 0) R.guilty = null;
  if (R.stop > 0) { R.stop -= dt; return; }
  if (R.slow > 0) { R.slow -= dt; dt *= 0.35; }
  R.time += dt; R.waveT += dt;
  const s = R.ship;
  R.bg.warp = lerp(R.bg.warp, R.phase === 'gap' ? 0.8 : 0, dt * 3);
  for (const k of ['flash', 'hurtT', 'odFlash', 'multT']) R[k] = Math.max(0, (R[k] || 0) - dt * (k === 'hurtT' ? 1.1 : 2));
  if (R.shakeT > 0) R.shakeT -= dt;
  if (R.hintT > 0) R.hintT -= dt;
  if (R.ship.showGun > 0) R.ship.showGun -= dt;
  if (R.odT > 0) R.odT -= dt;
  if (R.shadow >= 0) { if (R.shadow < 3.4 && R.shadow + dt >= 3.4) Snd.breath(0.9); R.shadow += dt; if (R.shadow > 14) R.shadow = -1; }
  if (R.title) { R.title.t += dt; if (R.title.t > 1.9) R.title = null; }
  if (R.words) { R.words.t += dt; const n = Math.floor(R.words.t * 26); if (n > R.words.n && R.words.n < R.words.text.length) { R.words.n = n; if (n % 2) Snd.word(n); } }

  // ship
  s.inv = Math.max(0, s.inv - dt); s.showHull = Math.max(0, s.showHull - dt); s.in = Math.max(0, s.in - dt * 1.4);
  if (s.dead > 0) {
    s.dead -= dt;
    if (s.dead <= 0 && s.lives > 0) { s.hull = s.hullMax; s.inv = 2.6; s.x = 240; s.y = 575; s.in = 1; s.level = Math.max(1, s.level - 1); s.showHull = 3; s.showGun = 2.6; R.mult = 1; R.steps = 0; }
  } else {
    const K = R.keys; let dx = (K.right ? 1 : 0) - (K.left ? 1 : 0), dy = (K.down ? 1 : 0) - (K.up ? 1 : 0);
    if (R.stick) { dx += R.stick[0]; dy += R.stick[1]; }
    const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
    const v = 330 * (K.slow ? 0.48 : 1), nx = clamp(s.x + dx * v * dt + R.drag[0], 18, W - 18), ny = clamp(s.y + dy * v * dt + R.drag[1], 60, H - 24);
    s.vx = (nx - s.x) / dt; s.vy = (ny - s.y) / dt; s.x = nx; s.y = ny; s.bank = lerp(s.bank, clamp(s.vx / 380, -1, 1), 0.18);
    if (R.phase === 'wave' || R.phase === 'boss') fire(dt); else s.beam = false;
  }
  R.drag[0] = R.drag[1] = 0;

  // waves
  if (R.phase === 'gap') { R.gapT -= dt; if (R.wave < 10 && R.gapT < Scenes.FLY && R.bg.fly(PLACE_OF(R.wave))) R.gapT = Scenes.FLY + 0.3; if (R.gapT <= 0 && R.state === 'play') startWave(); }
  else if (R.phase === 'wave') {
    let left = 0;
    for (const gr of R.groups) { while (gr.sent < gr.g.n && R.waveT >= gr.g.t + gr.sent * (gr.g.gap || 0)) spawn(gr); left += gr.g.n - gr.sent; }
    // nobody left: the next group comes early, good pilots never wait
    if (!R.foes.length && left) { const next = Math.min(...R.groups.filter(g => g.sent < g.g.n).map(g => g.g.t + g.sent * (g.g.gap || 0))); if (next - R.waveT > 0.5) R.waveT = next - 0.5; }
    if (!left && !R.foes.length) endWave();
  } else if (R.phase === 'intro') { R.introT += dt; if (R.introT > 1 && R.introT - dt <= 1) Snd.breath(1); }
  else if (R.phase === 'choice') choiceStep(dt);

  for (const e of R.foes) { foeStep(e, dt); if (s.dead <= 0 && e.hp > 0 && Math.hypot(e.x - s.x, e.y - s.y) < e.r + 5) { if (hitShip(e.x, e.y) && !e.big) hurtFoe(e, 60, e.x, e.y - 20, true); } }
  R.foes = R.foes.filter(e => { if (e.out && e.gr) { e.gr.gone++; R.waveLost++; R.lost.form += e.pts; } return !e.out && e.hp > 0; });
  if (R.boss) { bossStep(R.boss, dt); const b = R.boss; if (b && R.phase === 'boss' && s.dead <= 0 && Math.hypot(b.x - s.x, b.y - s.y) < b.r * 0.8) hitShip(b.x, b.y); }

  for (const b of R.shots) shotStep(b, dt); R.shots = R.shots.filter(b => !b.dead);
  for (const b of R.bullets) {
    if (b.dead) continue;
    b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.x < -20 || b.x > W + 20 || b.y < -40 || b.y > H + 30) { b.dead = true; continue; }
    if (s.dead > 0) continue;
    const d = Math.hypot(b.x - s.x, b.y - s.y);
    if (d < 4.5 + b.r) { if (hitShip(b.x, b.y, b.r)) { b.dead = true; if (R.stop) break; } else if (s.inv > 0 && s.inv < 1.7) b.dead = true; }
    else if (!b.grazed && d < 27 && s.inv <= 0) graze(b);
  }
  R.bullets = R.bullets.filter(b => !b.dead);
  for (const l of R.lines) {
    l.t += dt; l.a += l.w * dt * (l.t > l.warn ? 1 : 0); l.x = l.b.x; l.y = l.b.y + 14;
    if (l.t > l.warn && l.t < l.warn + l.live && s.dead <= 0) { const dx = s.x - l.x, dy = s.y - l.y, u = dx * Math.cos(l.a) + dy * Math.sin(l.a); if (u > 0 && Math.abs(dx * Math.sin(l.a) - dy * Math.cos(l.a)) < 7) hitShip(s.x, s.y); }
  }
  R.lines = R.lines.filter(l => l.t < l.warn + l.live + 0.2);

  for (const it of R.items) { it.t += dt; it.y += 58 * dt; it.x += Math.sin(it.t * 1.6) * 26 * dt; const k = Math.floor(it.t / 1.25); if (k !== it.n) { if (it.n !== undefined) it.k = (it.k + 1) % 3; it.n = k; } if (s.dead <= 0 && Math.hypot(it.x - s.x, it.y - s.y) < 34) { it.dead = true; take(it); } if (it.y > H + 40) it.dead = true; }
  R.items = R.items.filter(i => !i.dead);
  for (const g of R.gems) { g.t += dt; if (g.t < 0) continue; const dx = s.x - g.x, dy = s.y - g.y, d = Math.hypot(dx, dy) || 1, v = 160 + g.t * 1100; g.x += dx / d * v * dt; g.y += dy / d * v * dt; if (d < 24 || g.t > 2) { g.dead = true; R.score += 60 * R.mult; Snd.graze(g.x); } }
  R.gems = R.gems.filter(g => !g.dead);
  for (const c of R.chunks) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vx *= 0.985; c.vy = c.vy * 0.985 + 60 * dt; c.a += c.va * dt; } R.chunks = R.chunks.filter(c => c.t < c.life);
  for (const p of R.sparks) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; } R.sparks = R.sparks.filter(p => p.t < p.life);
  for (const f of R.floats) { f.t += dt; f.y -= 26 * dt; } R.floats = R.floats.filter(f => f.t < f.life);
  for (const f of R.booms) f.t += dt; R.booms = R.booms.filter(f => f.t < 0.6);
  for (const f of R.slashes) f.t += dt; R.slashes = R.slashes.filter(f => f.t < 0.2);
  R.shown = R.score - R.shown < 2 ? R.score : lerp(R.shown, R.score, 0.2);
  const goal = rivalScore(); if (!R.passed && R.score > goal) { R.passed = true; float(240, 120, R.best ? 'NUOVO RECORD' : `${RIVAL.name} SUPERATA`, C.gold, 14, 2); Snd.form(240); }
  if (R.state === 'ending') { R.endT -= dt; if (R.endT <= 0) finish(); }
}
function graze(b) {
  b.grazed = true; R.stats.grazes++; R.score += 30 * R.mult; charge(3.2); R.grazeT = 0.25; Snd.graze(b.x);
  for (let i = 0; i < 2; i++) R.sparks.push({ x: b.x, y: b.y, vx: (b.x - R.ship.x) * 6, vy: (b.y - R.ship.y) * 6 - 40 * i, t: 0, life: 0.2, color: '#ffffff' });
  if (R.perk === 'echo') R.shots.push({ x: b.x, y: b.y, vx: (b.x - R.ship.x) * 14, vy: -300, dmg: 30, homing: true, w: 6, t: 0 });
  hint('graze', 'Sfiorare i colpi carica l’Overdrive', 3.5);
}
const rivalScore = () => (R.best > 0 ? R.best : RIVAL.score);

function endWave(gap = 0) {
  const w = WAVES[R.wave - 1], s = R.ship;
  R.phase = 'gap'; R.gapT = gap || (w.calm ? 2.6 : [2.2, 2.2, 3.4, 0, 0, 2.2, 2.2, 3.4][R.wave - 1] || 2.4);
  if (!R.waveHit && !(w.boss && R.waveT < 0)) {
    R.stats.perfect++;
    if (s.hull < s.hullMax) { s.hull++; s.showHull = 3; R.title = { text: 'Perfetta', sub: 'Una tacca riparata', t: 0 }; }
    else { const b = 2000 * R.wave; R.score += b; R.title = { text: 'Perfetta', sub: `+${fmt(b)}`, t: 0 }; }
    Snd.form(240);
  }
  if (R.wave >= 10) { R.state = 'ending'; R.won = true; R.endT = 3; R.score += s.lives * 25000; float(240, 330, `VITE ${s.lives} x 25.000`, C.gold, 11, 2.6); }
  else if (w.boss) { R.phase = 'choice'; R.choices = CHOICES.map((c, i) => ({ ...c, x: 84 + i * 156, y: -70, t: 0 })); R.choiceT = 0; }
}
function choiceStep(dt) {
  R.choiceT += dt; const s = R.ship;
  for (const c of R.choices) {
    c.y = lerp(-240, 330, ease((R.choiceT - 1.6) / 1.2));
    if (R.choiceT > 3 && s.dead <= 0 && Math.abs(c.x - s.x) < 44 && Math.abs(c.y - s.y) < 40) {
      R.perk = c.id; if (c.id === 'double') { s.hullMax = 2; s.hull = Math.min(2, s.hull); s.showHull = 3; }
      float(s.x, s.y - 50, c.name, C.gold, 15, 1.6); Snd.burst(); R.flash = 0.5; R.choices = null; R.phase = 'gap'; R.gapT = 0.7 + Scenes.FLY; Music.play('game'); Music.setDuck(1);
 return;
    }
  }
}

function finish() {
  R.state = 'over'; R.overAt = R.t; R.pace = Pace.best; Pace.best = null; R.score = Math.round(R.score); R.record = R.score > R.best; R.prev = R.best;
  if (R.record) { R.best = R.score; if (!R.silent) store.set('best', R.best); }
  const L = R.lost, all = [[L.far, 'Hai lasciato punti colpendo da lontano'], [L.hit, 'I colpi subiti ti hanno tolto il moltiplicatore'], [L.form * 4, 'Troppe formazioni sono scappate']].sort((a, b) => b[0] - a[0]);
  R.tip = all[0][0] > 0 ? all[0][1] : ''; Music.play('menu'); Music.setDuck(1);
}
