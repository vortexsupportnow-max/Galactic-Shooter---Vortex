// ===== ABILITIES, ROCKS, BEAMS BETWEEN MACHINES, THE RADIO =====
// Every ability is one job. Timed ones live in R.fx (seconds left), things left on the field have their own slot in R.
const KEYS = ['Q', 'E', 'R'];
const setAbility = (i, id) => { R.abil[i] = { id, t: 0, pop: 1.6, uses: 0 }; };
const has = id => R.abil.find(a => a && a.id === id);
function recharge(sec) { for (const a of R.abil) if (a && a.t > 0) { a.t -= sec; if (a.t <= 0) readyAgain(a); } }
function readyAgain(a) { a.t = 0; a.pop = 1.1; Snd.ping(R.ship.x); }
const boomAt = (x, y, n = 1) => { for (let i = 0; i < n; i++) R.booms.push({ x: x + Math.cos(i * 2.4) * i * 9, y: y + Math.sin(i * 2.4) * i * 9, t: -i * 0.05 }); };
// clears the bullets in a circle and hurts what is inside
function blast(x, y, r, dmg, n = 3) {
  for (const b of R.bullets) if (!b.dead && Math.hypot(b.x - x, b.y - y) < r) { b.dead = true; R.gems.push({ x: b.x, y: b.y, t: -Math.random() * 0.15, vx: 0, vy: -40 }); }
  for (const e of [...targets()]) if (Math.hypot(e.x - x, e.y - y) < r + e.r) hurtFoe(e, dmg, e.x, e.y, true);
  for (const q of R.rocks) if (Math.hypot(q.x - x, q.y - y) < r + q.r) hurtRock(q, dmg * 2);
  boomAt(x, y, n); shake(7, 0.3); Snd.boom(x);
}
const nearest = (x, y, max = 999, skip) => { let best = null, bd = max; for (const e of targets()) { if (e.hp <= 0 || e.y < -5 || (skip && skip.has(e)) || (e.twin === 1 && e.armour)) continue; const d = Math.hypot(e.x - x, e.y - y) - e.r; if (d < bd) { bd = d; best = e; } } return best; };

const CAST = {
  dash(s) { const m = Math.hypot(s.vx, s.vy); s.dx = m > 40 ? s.vx / m : 0; s.dy = m > 40 ? s.vy / m : -1; s.dash = 0.2; s.inv = Math.max(s.inv, 0.42); s.ghost = 0.42; Snd.whoosh(s.x); },
  frag(s) { R.nades.push({ x: s.x, y: s.y - 20, t: 0 }); Snd.tock(s.x); },
  reflect(s) { R.fx.reflect = 1.1; Snd.whoosh(s.x); },
  twin(s) { R.twin = { x: s.x, y: s.y, t: 7, cool: 0 }; Snd.take(s.x); },
  slow() { R.fx.slow = 3.6; Snd.sink(240); },
  chain(s) {
    const done = new Set(); let x = s.x, y = s.y - 20, e = nearest(x, y, 420), n = 0;
    while (e && n < 14) { R.arcs.push({ x0: x, y0: y, x1: e.x, y1: e.y, t: -n * 0.025, seed: n }); done.add(e); x = e.x; y = e.y; hurtFoe(e, e.boss ? 420 : 190, x, y, true); n++; e = nearest(x, y, 125, done); }
    if (!n) return false;
    Snd.thunder(x); shake(5, 0.25); if (n > 3) float(x, y - 20, `${n} COLPITI`, C.gold, 10, 1);
  },
  hole(s) { R.hole = { x: s.x, y: Math.max(110, s.y - 170), t: 2.7, n: 0 }; Snd.sink(s.x); },
  blades(s) { R.fx.blades = 5; Snd.whoosh(s.x); },
  salvo(s) { const n = clamp(R.ammo, 4, 16); R.ammo = 0; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.24; R.shots.push({ x: s.x, y: s.y, vx: Math.sin(a) * 420, vy: -Math.cos(a) * 330, dmg: 48, homing: true, rocket: true, w: 8, t: -i * 0.01, pick: i }); } Snd.whoosh(s.x); },
  snow(s) { R.snow = { x: s.x, y: s.y - 34, r: 15, t: 0 }; Snd.whoosh(s.x, -1); },
  emp() { R.fx.emp = 4; R.flash = 0.35; for (const l of R.lines) if (!l.sky) l.t = 99; Snd.sink(240); Snd.zap(240); },
  heal() { R.fx.heal = 2.6; Snd.tock(R.ship.x); },
  rewind(s) {
    const p = R.past[0]; if (!p) return false; R.arcs.push({ trail: R.past.map(q => [q.x, q.y]), t: 0 });
    s.x = p.x; s.y = p.y; if (p.hull > s.hull) { s.hull = Math.min(s.hullMax, p.hull); s.showHull = 3; } R.mult = Math.max(R.mult, p.mult); s.inv = Math.max(s.inv, 1.2); R.past = [];
    for (const b of R.bullets) if (Math.hypot(b.x - s.x, b.y - s.y) < 120) b.dead = true; Snd.whoosh(s.x, -1);
  },
  phoenix() { return false; },                                     // it answers by itself, when you fall
  crown(s) { R.fx.crown = 3.2; Snd.burst(); R.flash = 0.3; }
};
function useAbility(i) {
  const a = R.abil[i], s = R.ship; if (R.state !== 'play' || R.paused || !a || a.t > 0 || s.dead > 0 || s.in > 0.2 || R.phase === 'intro') return;
  if (CAST[a.id](s) === false) { if (a.id !== 'phoenix') Snd.clang(s.x); return; }
  a.t = ABILITIES[a.id].cd; a.pop = 0; a.uses++;
}
function rebirth() {
  const a = has('phoenix'), s = R.ship; if (!a || a.t > 0) return false;
  a.t = ABILITIES.phoenix.cd; a.uses++; s.hull = s.hullMax; s.inv = 2.6; s.showHull = 3; R.flash = 1; R.stop = 0.3; float(s.x, s.y - 50, 'FENICE', C.gold, 16, 1.5); blast(s.x, s.y, 260, 320, 6); Snd.burst(); return true;
}

function abilityStep(dt) {
  const s = R.ship, F = R.fx, slow = R.perks.has('chorus') ? 0.4 : 1, live = R.phase === 'wave' || R.phase === 'boss';
  for (const k in F) { const was = F[k]; F[k] = Math.max(0, was - dt); if (k === 'heal' && was > 0 && !F[k]) { if (s.hull < s.hullMax && !R.perks.has('last')) { s.hull++; s.showHull = 3; float(s.x, s.y - 46, '+1', C.aqua, 13, 1); } else charge(50); Snd.take(s.x); } }
  for (const a of R.abil) if (a) { if (a.pop > 0) a.pop -= dt; if (a.t > 0 && live && (a.t -= dt * slow) <= 0) readyAgain(a); }
  if (s.ghost > 0) { s.ghost -= dt; for (const e of [...R.foes]) if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + 22) hurtFoe(e, 900 * dt, e.x, e.y, true); for (const b of R.bullets) if (!b.grazed && !b.dead && Math.hypot(b.x - s.x, b.y - s.y) < 30) graze(b); }
  R.pastT = (R.pastT || 0) + dt; if (R.pastT > 0.1 && s.dead <= 0) { R.pastT = 0; R.past.push({ x: s.x, y: s.y, hull: s.hull, mult: R.mult }); if (R.past.length > 30) R.past.shift(); }
  for (const g of R.nades) { g.t += dt; g.y -= 420 * dt; if (g.t > 0.42 || R.rocks.some(q => Math.hypot(q.x - g.x, q.y - g.y) < q.r)) { g.dead = true; blast(g.x, g.y, 118, 240, 5); } } R.nades = R.nades.filter(g => !g.dead);
  if (F.reflect > 0) for (const b of R.bullets) if (!b.dead && Math.hypot(b.x - s.x, b.y - s.y) < 62) { b.dead = true; R.score += 30 * R.mult; R.shots.push({ x: b.x, y: b.y, vx: (b.x - s.x) * 9, vy: Math.min(-260, (b.y - s.y) * 9), dmg: 26, homing: true, w: 6, t: 0 }); Snd.clang(b.x); }
  const w = R.twin; if (w) { w.t -= dt; w.cool -= dt; if (live && w.cool <= 0) { w.cool = 0.12; for (const q of [-7, 7]) R.shots.push({ x: w.x + q, y: w.y - 20, vx: 0, vy: -680, dmg: 7, w: 3, t: 0 }); } if (w.t <= 0) { boomAt(w.x, w.y); R.twin = null; } }
  const h = R.hole; if (h) {
    h.t -= dt; for (const b of R.bullets) { const dx = h.x - b.x, dy = h.y - b.y, d = Math.hypot(dx, dy); if (b.dead || d > 190) continue; if (d < 20) { b.dead = true; h.n++; continue; } const k = 520 * dt * (1 - d / 260); b.vx += dx / d * k; b.vy += dy / d * k; b.vx *= 0.985; b.vy *= 0.985; }
    for (const e of [...targets()]) { const dx = h.x - e.x, dy = h.y - e.y, d = Math.hypot(dx, dy) || 1; if (d < 190) { if (!e.big && !e.boss && e.state !== 'path') { e.x += dx / d * 60 * dt; e.y += dy / d * 60 * dt; } hurtFoe(e, 70 * dt, e.x, e.y, true); } }
    if (h.t <= 0) { const r = Math.min(210, 90 + h.n * 2); R.hole = null; blast(h.x, h.y, r, 120 + Math.min(40, h.n) * 9, 7); if (h.n > 5) { R.score += h.n * 60 * R.mult; float(h.x, h.y, `${h.n} COLPI INGOIATI`, C.gold, 10, 1.2); } }
  }
  if (F.blades > 0) { R.bladeA = (R.bladeA || 0) + dt * 9; for (let i = 0; i < 3; i++) { const a = R.bladeA + i * TAU / 3, x = s.x + Math.cos(a) * 52, y = s.y + Math.sin(a) * 52; for (const b of R.bullets) if (!b.dead && Math.hypot(b.x - x, b.y - y) < 21) { b.dead = true; spark(b.x, b.y, 2, C.bone); } for (const e of [...targets()]) if (Math.hypot(e.x - x, e.y - y) < e.r + 18) hurtFoe(e, 330 * dt, x, y, true); } }
  const o = R.snow; if (o) { o.t += dt; o.y -= 165 * dt; for (const b of R.bullets) if (!b.dead && Math.hypot(b.x - o.x, b.y - o.y) < o.r + 8) { b.dead = true; o.r = Math.min(74, o.r + 1.5); spark(b.x, b.y, 1, '#ffffff'); } for (const e of [...targets()]) if (Math.hypot(e.x - o.x, e.y - o.y) < o.r + e.r) hurtFoe(e, (120 + o.r * 9) * dt, e.x, e.y, true); if (o.y < 40) { if (o.r > 34) blast(o.x, o.y, o.r * 2.2, o.r * 6, 5); R.snow = null; } }
  if (F.crown > 0) { s.inv = Math.max(s.inv, 0.05); for (const e of [...targets()]) if (Math.hypot(e.x - s.x, e.y - s.y) < e.r + 30) hurtFoe(e, (e.boss ? 620 : 1500) * dt, e.x, e.y, true); for (const b of R.bullets) if (!b.dead && Math.hypot(b.x - s.x, b.y - s.y) < 34) { b.dead = true; spark(b.x, b.y, 1, C.gold); } if (F.crown < dt * 1.5) s.inv = 0.8; }
  for (const a of R.arcs) a.t += dt; R.arcs = R.arcs.filter(a => a.t < (a.trail ? 0.6 : 0.24));
  if (R.hail > 0) R.hail -= dt;
}

// ── Rocks: cover for you and for them ────────────────────────────────────────
function addRock(x, y, size, o = {}) { const r = size ? 37 : 16; R.rocks.push({ x, y, r, big: size, vy: o.vy || 62, stop: o.stop, tough: o.tough, hp: size ? 620 : 150, f: Math.round(x * 7) % 4, t: 0 }); }
function hurtRock(q, dmg) { if (q.tough || q.dead) return; q.hp -= dmg; q.hitT = 0.08; Snd.tock(q.x, true); if (q.hp <= 0) { breakRock(q); R.score += (q.big ? 400 : 100) * R.mult; } }
function breakRock(q) { q.dead = true; shatter({ x: q.x, y: q.y, sprite: q.big ? 'aster' : 'asterS', big: q.big }, 2); Snd[q.big ? 'big' : 'crack'](q.x, 1, 1); }
function rockStep(dt) {
  const s = R.ship;
  for (const q of R.rocks) {
    q.t += dt; q.hitT = Math.max(0, (q.hitT || 0) - dt); if (!q.stop || q.y < q.stop) q.y += Math.min(q.vy, q.stop ? Math.max(40, (q.stop - q.y) * 4) : q.vy) * dt;
    if (q.y > H + 60) q.dead = true;
    if (!q.dead && s.dead <= 0 && Math.hypot(q.x - s.x, q.y - s.y) < q.r * 0.9 + 4) { if (hitShip(q.x, q.y) && !q.big) breakRock(q); }
  }
  R.rocks = R.rocks.filter(q => !q.dead);
}

// ── Two machines, one beam ───────────────────────────────────────────────────
const links = () => R.groups.filter(g => g.g.link).map(g => R.foes.filter(e => e.gr === g)).filter(l => l.length === 2);
function linkStep() { const s = R.ship; if (s.dead > 0 || R.fx.emp > 0) return; for (const [a, b] of links()) if (a.t > 1.1 && Math.abs(s.y - a.y) < 8 && s.x > Math.min(a.x, b.x) && s.x < Math.max(a.x, b.x)) hitShip(s.x, s.y); }

// ── La Voce ──────────────────────────────────────────────────────────────────
function radio(id) {
  const v = VOCE[id]; if (!v) return; R.radio = { text: v.text, s: v.s, t: 0 };
  if (!audioOn() || R.silent) return;
  try {
    const ctx = getAudioCtx(), play = b => { const q = ctx.createBufferSource(), g = ctx.createGain(); q.buffer = b; g.gain.value = 1.1; q.connect(g); g.connect(AUDIO.sfx); q.start(); Music.setDuck(0.4); setTimeout(() => { if (R.state === 'play' && R.phase !== 'intro') Music.setDuck(1); }, v.s * 1000 + 500); };
    if (v.buf) return play(v.buf); const bin = atob(v.mp3), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
    ctx.decodeAudioData(u.buffer, b => { v.buf = b; play(b); });
  } catch (e) { /* no audio */ }
}
