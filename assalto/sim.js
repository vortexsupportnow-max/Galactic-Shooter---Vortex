// ===== THE FIGHT =====
// Pure simulation, 60 steps a second, no drawing and no DOM (the bots run this file in node).
// Everything that happens in time is a generator: `yield n` waits n steps.
const W = 480, H = 700, TAU = Math.PI * 2, PI = Math.PI, DOWN = PI / 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), easeOut = k => 1 - (1 - k) ** 3;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), angTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x), angDiff = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
let seed = 1; const rnd = (a = 1, b) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return b === undefined ? r * a : a + r * (b - a); };
const LEVELS = [{ id: 'recluta', name: 'RECLUTA', dens: 0.75, rate: 1.25 }, { id: 'pilota', name: 'PILOTA', dens: 1.25, rate: 0.95 }, { id: 'asso', name: 'ASSO', dens: 1.75, rate: 0.84 }];
const Hook = { sound() {}, voice() {}, music() {}, shake() {}, end() {} };       // the page fills these in
const snd = (n, o) => Hook.sound(n, o);

const G = { state: 'title', p: { x: 240, y: 560 }, foes: [], bul: [], shots: [], items: [], beams: [], fx: [], tasks: [], scene: {} };
const dens = n => Math.max(1, Math.round(n * G.lv.dens)), odd = n => { const k = dens(n); return k % 2 ? k : k + 1; }, wait = n => Math.max(1, Math.round(n * G.lv.rate));
const go = (gen, owner) => { const t = { g: gen, w: 0, owner }; G.tasks.push(t); return t; };

function newRun(arm, level, from = 0) {
  seed = 20270101 + from * 97;
  Object.assign(G, { state: 'play', t: 0, arm, lv: LEVELS[level], level, foes: [], bul: [], shots: [], items: [], beams: [], fx: [], tasks: [], score: 0, mult: 1, graze: 0, kills: 0, medals: 0, hits: 0, od: 0, odT: 0, bombT: 0, flash: 0, card: null, warn: 0, boss: null, seen: 0, spells: [], from, done: false, hush: 0, count: 0, slow: 0, nave: null, giant: 0, lane: null, calm: false, over: 0 });
  G.p = { x: 240, y: H + 60, vx: 0, hull: 3, bombs: 3, pow: from ? 3 : 1, frac: 0, inv: 150, dead: 0, enter: 50, focus: false, cool: 0, mis: 0, bank: 0, beam: 0, pods: [0, 1, 2, 3].map(i => ({ x: 240, y: H + 60, a: -DOWN })) };
  G.scene = { moon: 0, near: 0, earth: 1, dark: 0, ecl: 0, speed: 1, rocks: 0 };
  go(runStage(from));
}

// ── Enemy rounds ─────────────────────────────────────────────────────────────
// kind: radius of the part that hurts
const ROUND = { piccolo: 2.6, tondo: 4, grosso: 10, granata: 3.2, ago: 2, stella: 6, anello: 6.5 };
function fire(x, y, a, sp, kind = 'tondo', o) {
  if (G.bul.length > 1400 || G.hush > 0) return null;
  const b = { x, y, a, sp, k: kind, r: ROUND[kind], t: 0, w: 0, to: sp, acc: 0.03, wait: 0, g: false, spin: 0 }; if (o) Object.assign(b, o); G.bul.push(b); return b;
}
const aim = e => angTo(e, G.p);
const fan = (e, a, n, step, sp, kind, o) => { for (let i = 0; i < n; i++) fire(e.x, e.y, a + (i - (n - 1) / 2) * step, sp, kind, o); };
const ring = (e, n, a0, sp, kind, o) => { for (let i = 0; i < n; i++) fire(e.x, e.y, a0 + i / n * TAU, sp, kind, o); };
// nobody fires from behind the pilot's back, from off the field or point blank
const canFire = (e, far = 105) => e.y > -10 && e.y < 470 && e.x > -5 && e.x < W + 5 && dist(e, G.p) > far && G.p.dead <= 0 && !(e.stun > 0);
// a beam: amber line first, then red. w = half width
const beam = (x, y, a, warn, on, w, o) => { const b = { x, y, a, warn, on, w, t: 0, len: 1300, ...o }; G.beams.push(b); return b; };

// bullets turned into points fly to the ship
function cancel(x, y, r, pay = true) {
  let n = 0; for (const b of G.bul) if (!b.dead && (b.x - x) ** 2 + (b.y - y) ** 2 < r * r) { b.dead = true; n++; if (pay) G.items.push({ k: 'scheggia', x: b.x, y: b.y, vy: -1 - rnd(1.5), vx: rnd(-1, 1), t: 0, home: true }); else if (n % 2) spark(b.x, b.y, 1); } return n;
}

// ── Effects: plain data, drawn by draw.js ────────────────────────────────────
const fx = o => { if (G.fx.length < 420) G.fx.push({ t: 0, life: 30, ...o }); };
const spark = (x, y, n = 4, v = 3) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = (0.3 + Math.random()) * v; fx({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 10 + Math.random() * 12 }); } };
function boom(x, y, s = 1, o = {}) {
  fx({ k: 'blast', x, y, s, v: Math.floor(Math.random() * 3), rot: Math.random() * TAU, life: 34 + s * 14, vy: o.vy || 0, under: o.under }); fx({ k: 'glow', x, y, s: s * 2.4, life: 12 });
  if (s > 0.8) { fx({ k: 'wave', x, y, s: s * 70, life: 20 }); for (let i = 0; i < 3 + s * 4; i++) { const a = Math.random() * TAU, v = (1 + Math.random() * 3) * (0.6 + s * 0.4); fx({ k: 'chip', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 0.4, n: Math.floor(Math.random() * 6), s: 0.5 + Math.random() * 0.8, life: 50 + Math.random() * 40 }); } }
  spark(x, y, Math.round(4 + s * 5), 3 + s * 1.5); if (!o.mute) snd(s > 2 ? 'boomL' : s > 0.9 ? 'boomM' : 'boomS', { x });
}

// ── Machines ─────────────────────────────────────────────────────────────────
// hit: circles [dx, dy, r] that stop our rounds; body: what hurts if we touch it
const KIND = {
  zanzara: { hp: 5, hit: [[0, 0, 15]], body: 7, pts: 300, s: 0.55 },
  falce: { hp: 58, hit: [[0, 0, 22], [-18, 4, 11], [18, 4, 11]], body: 12, pts: 1500, s: 1.1, medal: 2 },
  corvo: { hp: 520, hit: [[0, 2, 26], [-35, 0, 18], [35, 0, 18]], body: 16, pts: 8000, s: 1.9, medal: 5 },
  mastino: { hp: 1300, hit: [[0, -30, 24], [0, 10, 28], [-22, 0, 20], [22, 0, 20], [0, 40, 14]], body: 20, pts: 20000, s: 2.6, medal: 8 },
  torretta: { hp: 185, hit: [[0, 0, 19]], body: 0, pts: 4000, s: 1.5, medal: 3, ground: true },
  grande: { hp: 2700, hit: [[0, 0, 34]], body: 0, pts: 60000, s: 3, medal: 14, ground: true },
  razzo: { hp: 4, hit: [[0, 0, 9]], body: 5, pts: 100, s: 0.5 },
};
function foe(k, x, y, script, o) {
  const d = KIND[k], e = { k, x, y, px: x, py: y, hp: d.hp, hit: d.hit, body: d.body, t: 0, a: DOWN, flash: 0, stun: 0, seen: false, ground: !!d.ground, ...o }; e.max = e.hp; G.foes.push(e); if (script) go(script(e), e); return e;
}
function hurt(e, n, x, y) {
  if (e.dead || e.shut || e.y < -30) { return; } e.hp -= n; e.flash = Math.min(1, e.flash + 0.18 + n * 0.03); if (e.hp <= 0) { if (e.onDead) e.onDead(e); else die(e); }
}
function die(e, quiet) {
  if (e.dead) return; e.dead = true; const d = KIND[e.k] || {}; boom(e.x, e.y, d.s || 1); if (quiet) return; G.kills++; const near = clamp(1.6 - (dist(e, G.p) - 90) / 260, 1, 1.6);
  points((d.pts || 500) * near, e.x, e.y, (d.pts || 0) >= 1500); G.od = Math.min(1, G.od + (d.pts || 0) / 90000 + 0.004); if ((d.s || 1) > 1) { Hook.shake(d.s * 2.2); }
  for (let i = 0; i < (d.medal || 0) + (e.medal || 0); i++) item('medaglia', e.x + rnd(-24, 24), e.y + rnd(-18, 18)); if (e.drop) item(e.drop, e.x, e.y);
  if (G.odT > 0) cancel(e.x, e.y, 120 + (d.s || 1) * 30); else if ((d.s || 1) >= 1.9) cancel(e.x, e.y, 170);
}
const points = (n, x, y, show) => { const v = Math.round(n * G.mult / 10) * 10; G.score += v; if (show) fx({ k: 'num', x, y, v, life: 46, vy: -0.7 }); };
const item = (k, x, y) => G.items.push({ k, x, y, vx: rnd(-1.2, 1.2), vy: -2.2 - rnd(1), t: 0 });

// ways of moving, all generators
function* to(e, x, y, n, f = ease) { const x0 = e.x, y0 = e.y; for (let i = 1; i <= n; i++) { const k = f(i / n); e.x = lerp(x0, x, k); e.y = lerp(y0, y, k); yield 1; } }
// a smooth line through points, at even speed
function* along(e, pts, speed) {
  const P = [[e.x, e.y], ...pts], at = (i, k) => { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)], q = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k * k + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k ** 3); return [q(0), q(1)]; };
  for (let i = 0; i < P.length - 1; i++) { const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) * 1.08, n = Math.max(1, Math.round(L / speed)); for (let j = 1; j <= n; j++) { const q = at(i, j / n); e.a = Math.atan2(q[1] - e.y, q[0] - e.x); e.x = q[0]; e.y = q[1]; yield 1; } }
  e.gone = true;
}
function* drift(e, vx, vy, n = 1e9) { for (let i = 0; i < n; i++) { e.x += vx; e.y += vy; yield 1; } }

// ── One step ─────────────────────────────────────────────────────────────────
// inp: { dx, dy (-1..1), to: [x, y] or null, move: [dx, dy] or null, focus, bomb, over }
function step(inp) {
  if (G.state !== 'play') return; G.t++; G.count++;
  const T = G.tasks; for (let i = 0; i < T.length; i++) { const t = T[i]; if (t.owner && (t.owner.dead || t.owner.gone)) { t.end = true; continue; } if (t.owner && t.owner.stun > 0) continue; if (--t.w > 0) continue; const r = t.g.next(); if (r.done) t.end = true; else t.w = r.value || 1; }
  G.tasks = T.filter(t => !t.end);
  stepPilot(inp); stepShots(); stepFoes(); stepRounds(); stepBeams(); stepItems();
  for (const f of G.fx) { f.t++; f.x += f.vx || 0; f.y += f.vy || 0; if (f.k === 'chip') { f.vy += 0.03; f.rot += f.vr; } if (f.k === 'spark') { f.vx *= 0.93; f.vy *= 0.93; } } G.fx = G.fx.filter(f => f.t < f.life);
  if (G.card && ++G.card.t > G.card.life) G.card = null; if (G.flash > 0) G.flash = Math.max(0, G.flash - 0.035); if (G.warn > 0) G.warn--; if (G.hush > 0) G.hush--;
}
function stepFoes() {
  const p = G.p; for (const e of G.foes) {
    e.t++; e.flash *= 0.8; if (e.stun > 0) e.stun--; e.vx = e.x - e.px; e.vy = e.y - e.py; e.px = e.x; e.py = e.y; if (e.x > -20 && e.x < W + 20 && e.y > -20 && e.y < H) e.seen = true;
    if (e.seen && !e.keep && (e.x < -90 || e.x > W + 90 || e.y > H + 90 || e.y < -140)) e.gone = true;
    if (e.body && p.dead <= 0 && p.inv <= 0 && G.bombT <= 0 && !e.shut) for (const [dx, dy, r] of e.hit) if (Math.hypot(e.x + dx - p.x, e.y + dy - p.y) < Math.min(r, e.body) + 3) { strike(); break; }
  }
  G.foes = G.foes.filter(e => !e.dead && !e.gone);
}
function stepRounds() {
  const p = G.p, B = G.bul; let k = 0;
  for (let i = 0; i < B.length; i++) {
    const b = B[i]; if (b.dead) continue; b.t++;
    if (b.wait > 0) { b.wait--; if (b.hold) { b.x = b.hold.x + (b.ox || 0); b.y = b.hold.y + (b.oy || 0); } } else {
      if (b.sp !== b.to) b.sp = b.sp < b.to ? Math.min(b.to, b.sp + b.acc) : Math.max(b.to, b.sp - b.acc); if (b.w) { b.a += b.w; if (b.wn && --b.wn <= 0) b.w = 0; } if (b.act && b.act(b) === false) continue;
      b.x += Math.cos(b.a) * b.sp; b.y += Math.sin(b.a) * b.sp;
    }
    const m = b.m || 26; if (b.x < -m || b.x > W + m || b.y < -m - 20 || b.y > H + m) continue;
    const dx = b.x - p.x, dy = b.y - p.y, d2 = dx * dx + dy * dy, near = b.r + 19;
    if (d2 < near * near && p.dead <= 0 && b.t > 6) { const hit = b.r + 2.3; if (d2 < hit * hit && p.inv <= 0 && G.bombT <= 0) { strike(); continue; } if (!b.g && G.bombT <= 0) { b.g = true; graze(b.x, b.y); } }
    B[k++] = b;
  } B.length = k;
}
function graze(x, y) { G.graze++; G.mult = Math.min(9.99, G.mult + 0.012); G.score += 50; if (G.odT <= 0) G.od = Math.min(1, G.od + 0.0042); spark((x + G.p.x) / 2, (y + G.p.y) / 2, 1, 2); snd('graze'); }
function stepBeams() {
  const p = G.p; for (const b of G.beams) {
    b.t++; if (b.own) { if (b.own.dead || b.own.gone || b.cut) { b.end = true; continue; } b.x = b.own.x + (b.ox || 0); b.y = b.own.y + (b.oy || 0); } if (b.turn && b.t > b.warn) b.a += b.turn; if (b.t === b.warn) snd('laser', { x: b.x });
    if (b.t > b.warn + b.on + 12) b.end = true;
    if (b.t > b.warn + 3 && b.t < b.warn + b.on && p.dead <= 0) { const dx = p.x - b.x, dy = p.y - b.y, l = dx * Math.cos(b.a) + dy * Math.sin(b.a), q = Math.abs(-dx * Math.sin(b.a) + dy * Math.cos(b.a)); if (l > 0 && l < b.len) { if (q < b.w - 1 && p.inv <= 0 && G.bombT <= 0) strike(); else if (q < b.w + 18 && G.t % 6 === 0) graze(p.x + (Math.random() - 0.5) * 20, p.y); } }
  } G.beams = G.beams.filter(b => !b.end);
}
const PAY = { medaglia: 2000, scheggia: 150, grezzo: 500 };
function stepItems() {
  const p = G.p; for (const i of G.items) {
    i.t++; const d = dist(i, p), pull = p.dead <= 0 && (i.home ? i.t > 14 : p.y < 200 || d < (p.focus ? 84 : 58) || G.bombT > 0 || G.odT > 0 || i.pull);
    if (pull) { i.pull = true; const a = angTo(i, p), v = Math.min(13, 5 + i.t * 0.12); i.x += Math.cos(a) * v; i.y += Math.sin(a) * v; } else { i.pull = false; i.vy = Math.min(1.7, i.vy + 0.07); i.vx *= 0.96; i.x = clamp(i.x + i.vx, 10, W - 10); i.y += i.vy; }
    if (d < 20 && p.dead <= 0) { i.end = true; take(i); } else if (i.y > H + 20) i.end = true;
  } G.items = G.items.filter(i => !i.end);
}
function take(i) {
  const p = G.p; if (PAY[i.k]) { const top = i.k === 'medaglia' && p.y < 200 ? 2 : 1; G.score += Math.round(PAY[i.k] * G.mult * top / 10) * 10; if (i.k === 'medaglia') { G.medals++; G.mult = Math.min(9.99, G.mult + 0.03); snd('medal'); } return; }
  if (i.k === 'P') { if (p.pow < 5) { p.pow++; fx({ k: 'txt', x: p.x, y: p.y - 40, s: p.pow === 5 ? 'POTENZA MASSIMA' : 'POTENZA', life: 55, vy: -0.5 }); } else points(10000, p.x, p.y - 40, true); snd('power'); }
  if (i.k === 'V') { if (p.hull < 4) p.hull++; else points(20000, p.x, p.y - 40, true); fx({ k: 'txt', x: p.x, y: p.y - 40, s: 'CORAZZA', life: 55, vy: -0.5 }); snd('power'); }
  if (i.k === 'B') { if (p.bombs < 5) p.bombs++; else points(10000, p.x, p.y - 40, true); fx({ k: 'txt', x: p.x, y: p.y - 40, s: 'BOMBA', life: 55, vy: -0.5 }); snd('power'); }
}
function strike() {
  const p = G.p; if (p.inv > 0 || p.dead > 0) return; G.hits++; p.hull--; p.dead = 52; p.pow = Math.max(1, p.pow - 1); G.mult = Math.max(1, 1 + (G.mult - 1) * 0.5); if (G.boss) G.boss.clean = false; G.odT = 0;
  boom(p.x, p.y, 1.7); Hook.shake(9); snd('hit'); G.flash = 0.35; cancel(p.x, p.y, 900, false); G.hush = 50; for (const b of G.beams) if (b.t < b.warn) b.t = 0;
  if (p.hull > 0) item('P', p.x, clamp(p.y - 120, 80, 500)); else { Hook.voice('uno'); G.over = 90; }
}
