// ===== LEVEL 1: LUNAR ORBIT =====
// One flight without stops: open orbit, over the battleship, through its wreck into the shadow
// of the Moon, and the assault platform in front of the eclipse.
const SECTIONS = [{ id: 'orbita', name: 'ORBITA LUNARE', run: orbit }, { id: 'corazzata', name: 'LA CORAZZATA', run: battleship }, { id: 'ombra', name: 'CONO D\'OMBRA', run: shadow }, { id: 'ariete', name: 'ARIETE', run: f => ram(f) }];
function* runStage(from) {
  for (let i = from; i < SECTIONS.length; i++) { G.section = i; G.seen = Math.max(G.seen, i); if (i === from) setScene(i); yield* SECTIONS[i].run(i === from); }
  yield 120; G.state = 'won'; Hook.end(true);
}
function setScene(i) { const s = G.scene; if (i === 1) { s.moon = 0.35; } if (i >= 2) { s.moon = 0.7; s.dark = i === 3 ? 0.62 : 0.15; } if (i === 3) s.moon = 1; Hook.music(i === 3 ? null : 'stage'); }
const tween = (k, v, n) => go((function* () { const a = G.scene[k]; for (let i = 1; i <= n; i++) { G.scene[k] = lerp(a, v, ease(i / n)); yield 1; } })());
const title = (big, small, life = 200) => { G.card = { t: 0, life, big, small }; };
const clear = function* (max = 600, left = 0) { for (let i = 0; i < max; i += 6) { if (G.foes.filter(e => !e.ground && e.k !== 'razzo').length <= left) return; yield 6; } };

// ── What each machine does ───────────────────────────────────────────────────
// interceptors: fly a line, one burst aimed at the ship
const streamer = (pts, sp, shotAt = 0) => function* (e) { if (shotAt) go(burst(e, shotAt), e); yield* along(e, pts, sp); };
function* burst(e, at) { yield at; if (canFire(e, 150)) { fire(e.x, e.y, aim(e), 2.3, 'piccolo'); snd('shotS', { x: e.x }); if (G.level > 0) { yield 9; if (canFire(e, 150)) fire(e.x, e.y, aim(e), 2.3, 'piccolo'); } } }
function stream(n, gap, x, y, pts, sp, shotEvery = 3, last) { go((function* () { for (let i = 0; i < n; i++) { const e = foe('zanzara', x, y, streamer(pts, sp, i % shotEvery === 1 ? 34 + (i * 7) % 20 : 0)); if (i === n - 1 && last) e.drop = last; if (i % 4 === 0) e.medal = 1; yield gap; } })()); }
// small groups that keep coming while a section lasts: three or four abreast, each on its own curve
function chaff(name, gap, until) { go((function* () { for (let k = 0; G.section === name && !(until && until()); k++) { yield wait(gap); const s = k % 2 ? 1 : -1, x = 240 - s * rnd(40, 170), n = 3 + (k % 3 === 2 ? 2 : 0); for (let i = 0; i < n; i++) { foe('zanzara', x + s * i * 30, -30 - i * 16, streamer([[x + s * i * 30, 130 + i * 18], [x + s * (70 + i * 30), 260 + i * 10], [240 + s * 300, 330 + i * 14]], 3.3, i % 2 ? 0 : 46 + i * 6)); } snd('dive', { x }); } })()); }
// swept fighter: comes in, hangs, fires crossed fans, breaks away
const fencer = (x, y, out, o = {}) => function* (e) {
  yield* to(e, x, y, 52, easeOut); go((function* () { for (let t = 0; ; t++) { e.x += Math.sin(t / 30) * 0.5; yield 1; } })(), e);
  for (let k = 0; k < (o.n || 3); k++) { yield wait(16); if (canFire(e)) { const a = aim(e); snd('shotM', { x: e.x }); for (let j = 0; j < 3; j++) { fan(e, a, odd(o.w || 5), 0.17 + j * 0.03, 2.1 + j * 0.32, 'granata'); yield 7; } } yield wait(44); }
  let v = 0; for (;;) { v += 0.09; e.x += out * v * 0.7; e.y -= v * 0.5; yield 1; }
};
// gunship: slow descent, a fan wall from the guns and a turning ring from the turret
const gunship = (x, y) => function* (e) {
  yield* to(e, x, y, 100, easeOut); go((function* () { for (let t = 0; ; t++) { e.x = x + Math.sin(t / 70) * 46; e.y = y + Math.sin(t / 47) * 9; yield 1; } })(), e);
  for (let k = 0; k < 9; k++) {
    if (canFire(e)) { snd('shotM', { x: e.x }); const s = k % 2 ? 1 : -1; for (let i = 0; i < dens(9); i++) { for (const q of [-1, 1]) fire(e.x + q * 15, e.y + 30, DOWN + s * q * (-0.75 + i * 1.5 / dens(9)), 1.75 + i * 0.05, 'tondo'); yield 4; } }
    yield wait(20); if (canFire(e)) { { const a0 = rnd(TAU); ring({ x: e.x, y: e.y - 6 }, dens(22), a0, 1.5, 'piccolo'); ring({ x: e.x, y: e.y - 6 }, dens(22), a0 + 0.14, 1.85, 'tondo'); }; snd('shotS', { x: e.x }); yield 12; if (canFire(e)) fan(e, aim(e), odd(3), 0.16, 2.7, 'ago'); } yield wait(34);
  }
  for (let v = 0; ; v += 0.03) { e.y -= v; yield 1; }
};
// missile boat: salvoes that turn towards the ship, and can be shot down
function rocket(x, y, a) { const e = foe('razzo', x, y, null, { a }); let sp = 1.1; go((function* () { for (let t = 0; t < 320; t++) { sp = Math.min(3, sp + 0.03); if (t > 18 && t < 110 && e.y < G.p.y - 60) e.a += clamp(angDiff(e.a, aim(e)), -0.024, 0.024); e.x += Math.cos(e.a) * sp; e.y += Math.sin(e.a) * sp; if (t % 3 === 0) fx({ k: 'puff', x: e.x - Math.cos(e.a) * 9, y: e.y - Math.sin(e.a) * 9, s: 0.55, life: 26 }); yield 1; } e.gone = true; })(), e); return e; }
const hound = (x, y) => function* (e) {
  yield* to(e, x, y, 120, easeOut); go((function* () { for (let t = 0; ; t++) { e.x = x + Math.sin(t / 90) * 26; yield 1; } })(), e);
  for (let k = 0; k < 9; k++) {
    for (let i = 0; i < dens(3); i++) for (const s of [-1, 1]) if (canFire(e, 60)) { rocket(e.x + s * 23, e.y - 18 + i * 9, DOWN + s * (0.9 - i * 0.16)); snd('launch', { x: e.x }); yield 8; }
    yield wait(22); for (let j = 0; j < 4; j++) { if (canFire(e)) { fan({ x: e.x, y: e.y + 52 }, aim(e), odd(5), 0.13, 2 + j * 0.28, 'granata'); snd('shotM', { x: e.x }); } yield 8; }
    yield wait(20); const a0 = rnd(TAU); for (let j = 0; j < 3; j++) { if (canFire(e)) ring(e, dens(20), a0 + j * 0.07, 1.5 + j * 0.16, 'tondo'); yield 10; } yield wait(40);
  }
  for (let v = 0; ; v += 0.03) { e.y -= v; yield 1; }
};

// ── 1. Open orbit ────────────────────────────────────────────────────────────
function* orbit() {
  const s = G.scene; s.moon = 0; tween('moon', 0.35, 2400); Hook.music('stage'); G.calm = false; chaff(0, 250);
  yield 50; title('ORBITA LUNARE', 'Livello 1'); yield 60; Hook.voice('inizio'); yield 100;
  stream(8, 11, -30, 90, [[120, 120], [300, 190], [360, 330], [250, 420], [60, 380], [-50, 300]], 4.2, 3, 'P'); yield 110;
  stream(8, 11, W + 30, 90, [[360, 120], [180, 190], [120, 330], [230, 420], [420, 380], [530, 300]], 4.2, 3); yield 130;
  foe('falce', 110, -50, fencer(110, 130, -1), { drop: 'P' }); foe('falce', 370, -50, fencer(370, 130, 1)); yield 120;
  stream(6, 9, 240, -30, [[240, 120], [150, 220], [60, 330], [-50, 420]], 4.4, 2); stream(6, 9, 240, -30, [[240, 120], [330, 220], [420, 330], [530, 420]], 4.4, 2); yield 150;
  // V of divers
  for (let i = 0; i < 7; i++) foe('zanzara', 240 + (i - 3) * 50, -30 - Math.abs(i - 3) * 34, function* (e) { yield* to(e, e.x, 110 - Math.abs(i - 3) * 20, 70, easeOut); yield 14 + Math.abs(i - 3) * 9; snd('dive', { x: e.x }); const a = aim(e); e.a = a; for (let v = 0.5; ; v = Math.min(6.4, v + 0.16)) { e.x += Math.cos(a) * v; e.y += Math.sin(a) * v; yield 1; } }); yield 170;
  foe('corvo', 240, -80, gunship(240, 140), { drop: 'P' }); yield 190; stream(6, 14, -30, 260, [[100, 230], [240, 260], [380, 230], [530, 260]], 3.6, 2); yield 130; stream(6, 14, W + 30, 320, [[380, 290], [240, 320], [100, 290], [-50, 320]], 3.6, 2); yield* clear(420);
  for (const [x, o] of [[80, -1], [240, 1], [400, 1]]) { foe('falce', x, -50, fencer(x, x === 240 ? 90 : 150, o, { n: 2 }), x === 240 ? { drop: 'B' } : {}); yield 22; } yield 150;
  stream(10, 9, 60, -30, [[60, 160], [200, 260], [340, 160], [420, -60]], 4.6, 3); yield 60; stream(10, 9, 420, -30, [[420, 160], [280, 260], [140, 160], [60, -60]], 4.6, 3); yield* clear(300, 2); yield 50;
}

// ── 2. Over the battleship ───────────────────────────────────────────────────
// gun places on the hull, in its own coordinates (y grows towards the stern)
const MOUNTS = [[-118, 420], [118, 420], [-118, 230], [118, 230], [-60, 90], [60, 90], [-118, 20], [118, 20], [-60, -60], [60, -60], [-118, -170], [118, -170]], MAIN = [0, -390];
const gunner = (i, side) => function* (e) {
  const turn = () => { e.a += clamp(angDiff(e.a, aim(e)), -0.035, 0.035); }; go((function* () { for (;;) { turn(); yield 1; } })(), e); yield 30 + (i * 23) % 50;
  for (let k = 0; ; k++) { if (canFire(e) && e.y > 30 && Math.abs(angDiff(e.a, aim(e))) < 0.3) { const x = e.x + Math.cos(e.a) * 30, y = e.y + Math.sin(e.a) * 30, a = e.a; fx({ k: 'muzzle', x, y, a, life: 7 }); snd('cannon', { x }); if (i % 4 < 2) for (let j = 0; j < 4; j++) { fan({ x, y }, a, odd(3), 0.24, 1.9 + j * 0.26, 'granata'); yield 6; } else { ring({ x, y }, dens(16), a, 1.7, 'tondo'); yield 10; fan({ x, y }, a, odd(5), 0.11, 2.4, 'ago'); } } yield wait(74); }
};
function* battleship(first) {
  if (first) yield 60; const n = G.nave = { x: 240, y: -790, guns: [], burn: 0, sink: 0, v: 0.95 }; tween('moon', 0.55, 3000); title('LA CORAZZATA', 'Distruggi le torrette'); Hook.voice('nave'); snd('horn');
  go((function* () { while (!n.done) { n.y += n.v; for (const e of n.guns) { e.x = n.x + e.ox; e.y = n.y + e.oy; } yield 1; } })());
  MOUNTS.forEach(([x, y], i) => { const e = foe('torretta', n.x + x, n.y + y, gunner(i, x), { ox: x, oy: y, keep: true, drop: i === 3 || i === 8 ? 'P' : i === 6 ? 'B' : null }); e.onDead = () => { n.scars = n.scars || []; n.scars.push([x, y, rnd(TAU)]); die(e); }; n.guns.push(e); });
  yield 260;
  // fighters launched from the hangar in the deck
  const scramble = (k, dir) => go((function* () { for (let i = 0; i < k; i++) { const y = n.y + 385; if (y > -20 && y < 420) { const e = foe('zanzara', n.x, y, null, { rise: 1, shut: true, a: dir > 0 ? 0 : PI }); go((function* () { for (let j = 0; j < 26; j++) { e.rise = 1 - j / 26; e.y = n.y + 385; yield 1; } e.rise = 0; e.shut = false; go(burst(e, 40), e); yield* along(e, [[e.x + dir * 120, e.y - 50], [e.x + dir * 190, e.y + 60], [e.x + dir * 60, e.y + 240], [e.x - dir * 60, H + 110]], 3.5); })(), e); } yield 16; } })());
  scramble(6, 1); yield 150; scramble(6, -1); yield 120; foe('falce', -50, 100, fencer(70, 170, -1)); foe('falce', W + 50, 100, fencer(410, 170, 1)); yield 220;
  chaff(1, 300, () => n.y > 500);
  // the missile cells open
  for (let k = 0; k < 4; k++) { for (const s of [-1, 1]) { const x = n.x + s * 37, y = n.y + 60 + k * 48; if (y > 0 && y < 430) { fx({ k: 'puff', x, y, s: 1.6, life: 40 }); rocket(x, y, DOWN + s * 1.3); snd('launch', { x }); } yield 14; } } yield 130;
  stream(8, 12, -30, 120, [[90, 200], [390, 200], [530, 120]], 4, 2); yield 130; stream(8, 12, W + 30, 180, [[390, 260], [90, 260], [-50, 180]], 4, 2); yield 120; foe('corvo', 120, -80, gunship(120, 130), { medal: 2 });
  while (n.y < 400) yield 4; for (let i = 0; n.y < 545; i++) { n.v = Math.max(0.35, n.v - 0.01); yield 1; } n.v = 0;
  // the main battery
  const g = foe('grande', n.x, n.y + MAIN[1], null, { ox: 0, oy: MAIN[1], keep: true, drop: 'B', bar: 'BATTERIA PRINCIPALE' }); n.guns.push(g); title('BATTERIA PRINCIPALE', '', 120); snd('alarm'); let over = false; g.onDead = () => { over = true; die(g); };
  go((function* () { for (let t = 0; ; t++) { if (!g.lock) g.a += clamp(angDiff(g.a, aim(g)), -0.016, 0.016); yield 1; } })(), g);
  go((function* () {
    yield 60; for (let k = 0; ; k++) {
      const m = () => ({ x: g.x + Math.cos(g.a) * 46, y: g.y + Math.sin(g.a) * 46 });
      for (let j = 0; j < 5; j++) { if (canFire(g, 90)) { const q = m(); fx({ k: 'muzzle', x: q.x, y: q.y, a: g.a, life: 8, big: true }); snd('cannon', { x: q.x }); fire(q.x, q.y, g.a, 2.2, 'grosso'); fan(q, g.a, dens(4) * 2, 0.17, 1.8, 'granata'); } yield wait(26); }
      yield wait(20); const a0 = rnd(TAU); for (let j = 0; j < dens(16); j++) { if (canFire(g, 60)) { for (let i = 0; i < 4; i++) fire(g.x, g.y, a0 + i * PI / 2 + j * 0.13, 1.75, 'tondo'); if (j % 3 === 0) snd('shotS', { x: g.x }); } yield 6; } yield wait(26);
      // aimed beam: amber line first
      g.lock = true; beam(g.x, g.y, g.a, 62, 46, 13, { own: g, ox: Math.cos(g.a) * 40, oy: Math.sin(g.a) * 40 }); snd('charge', { x: g.x }); yield 62; Hook.shake(4); yield 52; g.lock = false;
    }
  })(), g);
  for (let t = 0; t < 2300 && !over; t++) { if (t % 420 === 300 && t < 1500) { stream(6, 12, t % 840 < 420 ? -30 : W + 30, 250, t % 840 < 420 ? [[120, 230], [300, 300], [530, 260]] : [[360, 230], [180, 300], [-50, 260]], 3.6, 2); } yield 1; }
  // it breaks
  cancel(240, 300, 900); G.hush = 200; for (const e of n.guns) if (!e.dead) { e.dead = true; } for (const e of G.foes) if (!e.ground) die(e, true); snd('ship'); Hook.shake(8); Hook.voice('nave2');
  for (let i = 0; i < 70; i++) { const k = i / 70; n.burn = k; boom(n.x + rnd(-150, 150), clamp(n.y + rnd(-700, 200), -40, H + 30), 1 + rnd(1.6), { under: true, mute: i % 4, vy: n.v }); if (i % 12 === 0) { Hook.shake(6 + k * 6); G.flash = Math.max(G.flash, 0.10 + k * 0.1); } yield 4; }
  G.flash = 1; Hook.shake(20); snd('boomL'); snd('boomL'); points(100000, 240, 260, true); for (let i = 0; i < 16; i++) item('medaglia', rnd(60, 420), rnd(80, 360)); item('V', 240, 200); n.sunk = true; for (let i = 0; i < 200; i++) { n.sink = i / 200; n.v = 1.2 + i * 0.01; if (i % 9 === 0) boom(n.x + rnd(-120, 120) * (1 - n.sink * 0.5), clamp(n.y + rnd(-600, 100), 0, H), 1 + rnd(), { under: true, mute: i % 2, vy: 1 }); yield 1; } n.done = true; G.nave = null;
}

// ── 3. Through the wreck into the shadow ─────────────────────────────────────
function* shadow(first) {
  tween('moon', 1, 1900); tween('dark', 0.45, 1500); tween('rocks', 1, 200); chaff(2, 210); if (first) yield 60; title('CONO D\'OMBRA', ''); yield 90;
  for (let k = 0; k < 4; k++) { const s = k % 2 ? 1 : -1; stream(7, 10, 240 + s * 280, 60 + k * 30, [[240 + s * 120, 120 + k * 20], [240 - s * 60, 240], [240 - s * 200, 180], [240 - s * 290, 60]], 4.6, 2, k === 1 ? 'P' : null); yield 62; }
  foe('mastino', 240, -100, hound(240, 120), { drop: 'B' }); yield 260; foe('falce', 60, -50, fencer(60, 200, -1, { n: 2 })); foe('falce', 420, -50, fencer(420, 200, 1, { n: 2 })); yield* clear(900);
  yield 30; for (const [x, y] of [[130, 120], [350, 120]]) foe('corvo', x, -80, gunship(x, y)); yield 170; stream(8, 12, 240, -30, [[240, 200], [120, 300], [-50, 300]], 4.2, 2); stream(8, 12, 240, -30, [[240, 200], [360, 300], [530, 300]], 4.2, 2); yield* clear(900);
  for (let i = 0; i < 5; i++) { foe('falce', 60 + i * 90, -50, fencer(60 + i * 90, 110 + (i % 2) * 60, i < 2 ? -1 : 1, { n: 2, w: 3 }), i === 2 ? { drop: 'P', medal: 3 } : {}); yield 14; } yield* clear(520); item('V', 240, 120); tween('rocks', 0, 200); yield 40;
}
