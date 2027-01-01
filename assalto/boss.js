// ===== ARIETE =====
// The assault platform. Pods and guns are separate pieces with their own armour; the reactor is the heart.
// Every phase has a name, a time and a prize for getting through it clean.
const PARTS = { podL: [-118, 6], podR: [118, 6], gunL: [-62, -30], gunR: [62, -30] };
KIND.ariete = { hit: [[0, 30, 30], [0, -40, 34], [0, 78, 22], [-26, 90, 12], [26, 90, 12]], body: 26, pts: 300000, s: 4, medal: 0 }; KIND.pod = { hit: [[0, -14, 20], [0, 14, 20]], body: 0, pts: 25000, s: 2.2, medal: 8, hp: 620 }; KIND.agun = { hit: [[0, 0, 20]], body: 0, pts: 25000, s: 2.1, medal: 8, hp: 560 };
function* ram(first) {
  const s = G.scene; tween('moon', 1, 200); if (!first) { Hook.music(null); } yield 40; G.calm = false; tween('dark', 0.62, 160); G.warn = 210; snd('siren'); yield 110; Hook.voice('buio'); yield 130; tween('ecl', 1, 260); tween('dark', 1, 200); yield 60; Hook.music('boss');
  const B = G.boss = { name: 'ARIETE', sub: 'Piattaforma d\'assalto', phase: -1, phases: PHASES.length, hp: 1, max: 1, time: 0, clean: true, spell: '', k: 1 };
  const e = foe('ariete', 240, -170, null, { keep: true, boss: true, shut: true, hp: 1e9, core: 0, roll: 0 }); B.e = e; e.parts = {};
  for (const id of ['podL', 'podR', 'gunL', 'gunR']) { const k = id.slice(0, 3) === 'pod' ? 'pod' : 'agun', q = foe(k, 240, -170, null, { keep: true, boss: true, shut: true, id }); e.parts[id] = q; q.onDead = () => { e.lost = e.lost || {}; e.lost[id] = true; die(q); G.flash = Math.max(G.flash, 0.2); cancel(q.x, q.y, 260); }; }
  go((function* () { for (;;) { for (const id in e.parts) { const q = e.parts[id]; q.x = e.x + PARTS[id][0]; q.y = e.y + PARTS[id][1]; if (q.k === 'agun' && !q.hold) q.a += clamp(angDiff(q.a, q.want ?? aim(q)), -0.05, 0.05); } yield 1; } })(), e);
  title('ARIETE', 'Piattaforma d\'assalto', 170); snd('horn'); Hook.shake(5); yield* to(e, 240, 128, 190, easeOut); yield 20;
  for (let i = 0; i < PHASES.length; i++) {
    const P = PHASES[i]; B.phase = i; B.spell = P.name; B.time = B.limit = P.time * 60; B.clean = true; B.max = B.hp = P.hp; B.k = 1; B.t = 0; e.hp = e.max = P.hp; e.core = P.core ? 1 : 0; let down = false; if (P.name) { G.spellT = 0; fx({ k: 'spell', x: 0, y: 0, life: 130, s: P.name }); snd('spell'); if (P.voice) Hook.voice(P.voice); yield 50; }
    e.shut = false; for (const id in e.parts) e.parts[id].shut = !P.parts; e.onDead = () => { down = true; }; const mine = go(P.run(e), e);
    while (!down && B.time > 0) { B.time--; B.t++; B.hp = Math.max(0, e.hp); B.k = B.hp / B.max; if (P.parts && Object.values(e.parts).every(q => q.dead) && e.hp > P.hp * 0.25) e.hp -= P.hp * 0.004; yield 1; }
    mine.end = true; for (const t of G.tasks) if (t.owner === e && t.phase) t.end = true; G.tasks = G.tasks.filter(t => !t.end); for (const b of G.beams) b.end = true; cancel(240, 300, 900); G.hush = 40; e.shut = true; e.hp = 1e9; e.roll = 0; B.k = 0; for (const id in e.parts) { e.parts[id].want = undefined; e.parts[id].hold = false; }
    const good = down && B.clean && P.name; if (P.name) { const v = good ? 200000 + Math.round(B.time / 60) * 5000 : 0; G.spells.push({ name: P.name, ok: good }); if (v) { points(v, 240, 230); fx({ k: 'prize', x: 240, y: 230, life: 110, s: 'FASE PULITA', v }); } } boom(e.x + rnd(-60, 60), e.y + rnd(-20, 50), 2.2); Hook.shake(8); G.flash = Math.max(G.flash, 0.25);
    if (i === 1) for (const id of ['podL', 'podR', 'gunL', 'gunR']) if (!e.parts[id].dead) { const q = e.parts[id]; q.onDead = null; e.lost = e.lost || {}; e.lost[id] = true; die(q, true); yield 10; }
    if (i === 1 || i === 3) item('B', e.x, e.y + 40); if (i === 0 || i === 2) item('P', e.x, e.y + 40); if (i < PHASES.length - 1) { yield 40; yield* to(e, 240, 128, 60); yield 10; }
  }
  // the end of it
  Hook.music(null); G.hush = 999; snd('ship'); for (const q of G.foes) if (q !== e) die(q, true); G.calm = true;
  for (let i = 0; i < 74; i++) { e.y += 0.25; e.x += rnd(-1, 1); boom(e.x + rnd(-140, 140), e.y + rnd(-90, 110), 0.9 + rnd(1.5), { mute: i % 3 }); if (i % 10 === 0) { Hook.shake(7); G.flash = Math.max(G.flash, 0.15); } yield 3; }
  G.flash = 1; Hook.shake(26); e.dead = true; for (let i = 0; i < 9; i++) boom(e.x + rnd(-120, 120), e.y + rnd(-80, 90), 2 + rnd(1.8)); points(500000, 240, 200, true); for (let i = 0; i < 30; i++) item('medaglia', e.x + rnd(-120, 120), e.y + rnd(-80, 80)); G.boss = null; tween('ecl', 0.4, 300); tween('dark', 0.5, 300); yield 150; Hook.voice('fine'); yield 230;
}
// a task that dies with the phase
const sub = (e, gen) => { const t = go(gen, e); t.phase = true; return t; };
const at = (e, id) => { const q = PARTS[id]; return { x: e.x + q[0], y: e.y + q[1] }; };
const live = (e, id) => e.parts[id] && !e.parts[id].dead;
const sway = (e, ax, n, y = 128) => sub(e, (function* () { const x0 = e.x; for (let t = 0; ; t++) { e.x = 240 + (x0 - 240) * Math.max(0, 1 - t / 60) + Math.sin(t / n) * ax * Math.min(1, t / 60); e.y = y + Math.sin(t / 37) * 5; yield 1; } })());
const gunMouth = (e, id) => { const q = e.parts[id]; return { x: q.x + Math.cos(q.a) * 46, y: q.y + Math.sin(q.a) * 46, a: q.a }; };

const PHASES = [
  // opening: guns and rockets, the armour can be shot away
  { name: '', time: 48, hp: 2600, parts: true, run: function* (e) {
    sway(e, 46, 80);
    sub(e, (function* () { for (let k = 0; ; k++) { for (const id of ['gunL', 'gunR']) if (live(e, id)) { const m = gunMouth(e, id); fx({ k: 'muzzle', x: m.x, y: m.y, a: m.a, life: 7, big: true }); snd('cannon', { x: m.x }); for (let j = 0; j < 3; j++) fan(m, m.a, odd(3), 0.21, 2.0 + j * 0.34, 'granata'); yield wait(24); } else yield 12; yield wait(30); } })());
    sub(e, (function* () { yield 80; for (;;) { for (const id of ['podL', 'podR']) if (live(e, id)) { for (let j = 0; j < dens(4); j++) { const q = at(e, id); rocket(q.x + (j % 2 ? 8 : -8), q.y + 20, DOWN + (id === 'podL' ? 0.5 : -0.5) * (1 - j * 0.3)); snd('launch', { x: q.x }); yield 9; } } yield wait(150); } })());
    for (let k = 0; ; k++) { const q = { x: e.x, y: e.y + 92 }; for (let i = 0; i < 3; i++) { ring(q, dens(24), k * 0.21 + i * 0.05, 1.5 + i * 0.14, 'tondo'); snd('shotM', { x: q.x }); yield 9; } yield wait(56); }
  } },
  { name: 'PIOGGIA DI FERRO', time: 50, hp: 3300, parts: true, run: function* (e) {
    sway(e, 30, 95); for (const id of ['gunL', 'gunR']) e.parts[id].want = id === 'gunL' ? DOWN + 0.5 : DOWN - 0.5;
    // shells go up and out, then fall in curtains that leave lanes
    sub(e, (function* () { for (let k = 0; ; k++) { const lane = 60 + rnd(360); snd('launch', { x: 240 }); for (let i = 0; i < 24; i++) { const x = 10 + i * 20; if (Math.abs(x - lane) < 44) continue; if (G.level === 0 && i % 2) continue; fire(e.x + (i < 12 ? -118 : 118), e.y + 14, DOWN, 0.01, 'granata', { to: 0.01, tx: x, t0: G.t, act: b => { const n = b.t; if (n < 44) { b.x += (b.tx - b.x) * 0.09; b.y += (40 - b.y) * 0.06; b.a = DOWN; return; } b.to = 2.3; b.acc = 0.05; b.a = DOWN; } }); } yield wait(104); } })());
    for (let k = 0; ; k++) { const q = { x: e.x, y: e.y + 30 }, n = dens(5); for (let j = 0; j < 22; j++) { for (let i = 0; i < n; i++) fire(q.x, q.y, k + i / n * TAU + j * (k % 2 ? 0.085 : -0.085), 1.55, 'piccolo'); if (j % 4 === 0) snd('shotS', { x: q.x }); q.x = e.x; yield 7; } yield wait(30); }
  } },
  { name: 'GRIGLIA DI FUOCO', time: 46, hp: 3400, core: true, run: function* (e) {
    sub(e, (function* () { for (let k = 0; ; k++) { const n = G.level === 2 ? 5 : 4, off = (k % 2 ? 48 : 0) + rnd(-10, 10), list = []; snd('charge'); for (let i = 0; i < n; i++) list.push(beam(48 + off + i * (k % 2 ? 96 : 96) * (n === 5 ? 0.86 : 1), -20, DOWN, 76, 54, 11)); yield 76; Hook.shake(4); yield 70; if (k % 3 === 2) { snd('charge'); const dir = k % 2 ? 1 : -1; beam(e.x, e.y + 100, DOWN + dir * 1.15, 70, 170, 12, { own: e, oy: 100, turn: -dir * 0.0092 }); yield 250; } else yield wait(26); } })());
    for (let k = 0; ; k++) { const q = { x: e.x, y: e.y + 30 }; ring(q, dens(22), rnd(TAU), 1.25, k % 2 ? 'anello' : 'stella', { spin: 1 }); snd('shotM', { x: q.x }); yield wait(50); if (canFire(q, 90)) fan(q, aim(q), odd(3), 0.3, 1.9, 'tondo'); yield wait(36); }
  } },
  { name: 'CARICA DELL\'ARIETE', time: 46, hp: 3200, core: true, run: function* (e) {
    for (let k = 0; ; k++) {
      // it lines up, warns, then comes down the field: bullets burst from the walls it hits
      const x = clamp(G.p.x, 110, 370); yield* to(e, x, 96, 46); e.charge = 60; snd('charge', { x }); G.lane = { x, w: 52, t: 0, life: 62 }; yield 62; G.lane = null; snd('ram'); Hook.shake(6);
      for (let i = 0; i < 26; i++) { e.y = lerp(96, 470, (i / 25) ** 1.7); if (i % 3 === 0) for (const s of [-1, 1]) for (let j = 0; j < (G.level + 1); j++) fire(e.x + s * 40, e.y + 40, (s > 0 ? 0 : PI) + s * (-0.25 + j * 0.22), 0.5, 'granata', { to: 1.5 + j * 0.2, acc: 0.014 }); yield 1; }
      Hook.shake(12); snd('boomL'); ring({ x: e.x, y: e.y + 60 }, dens(26), rnd(TAU), 1.7, 'tondo'); yield 14; for (let i = 0; i < 74; i++) { e.y = lerp(470, 110, ease(i / 73)); if (i % 12 === 6) { const q = { x: e.x, y: e.y }; fan(q, -DOWN + PI + Math.sin(i) * 0.6, odd(7), 0.34, 1.5, 'piccolo'); snd('shotS', { x: q.x }); } yield 1; } yield wait(26);
      const c = { x: e.x, y: e.y + 30 }; for (let j = 0; j < 5; j++) { if (canFire(c, 70)) { fan(c, aim(c), odd(5), 0.24, 1.8 + j * 0.2, 'ago'); snd('shotM', { x: c.x }); } yield 8; } yield wait(40);
    }
  } },
  { name: 'ULTIMO ORDINE', time: 60, hp: 4600, core: true, voice: 'basta', run: function* (e) {
    sway(e, 24, 120, 140); let t = 0; const q = () => ({ x: e.x, y: e.y + 30 });
    sub(e, (function* () { for (;;) { yield wait(300); snd('charge'); for (const s of [-1, 1]) beam(e.x + s * 27, e.y + 120, DOWN + s * 0.62, 74, 120, 9, { own: e, ox: s * 27, oy: 120, turn: -s * 0.0024 }); yield 200; } })());
    for (;;) { t++; const a = t * 0.052 + Math.sin(t / 90) * 1.7, n = dens(5), c = q(); for (let i = 0; i < n; i++) { fire(c.x, c.y, a + i / n * TAU, 1.5, 'tondo'); if (t % 2 === 0) fire(c.x, c.y, -a * 1.13 + i / n * TAU, 1.2, 'piccolo'); } if (t % 3 === 0) snd('shotS', { x: c.x }); if (t % 26 === 0) { ring(c, dens(14), rnd(TAU), 1.0, 'grosso', { to: 1.5, acc: 0.006 }); snd('shotM', { x: c.x }); } yield wait(8); }
  } },
];
