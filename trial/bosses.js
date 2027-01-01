// ===== BOSSES FROM WAVE 15 ON =====
// Same rule as the first two: one idea each, told by what they do.
// b: the boss, hard: below 45% or after 50 s, go(state): next move, each(every, from): true once per beat.
const BOSS_START = { scorza: 'fans', tessitrice: 'spiral', macina: 'chew', tuono: 'bolts', sorelle: 'song' };
const BOSS_RAGE = { scorza: 'LA CORAZZA CEDE', tessitrice: 'I FILI SI STRINGONO', macina: 'GIRA PIÙ FORTE', tuono: 'NON CONTA PIÙ', sorelle: 'SVEGLIE TUTTE E DUE' };

// one bolt from the sky: an amber line first, then the strike
function skyBolt(x, warn, then) { R.lines.push({ b: { x, y: -140, hp: 1 }, a: Math.PI / 2, w: 0, t: 0, warn, live: 0.28, r: 12, oy: 0, shot: true, sky: true, then }); }

const BOSS_AI = {
  // It throws stones, then hails on the whole field: the only dry spot is behind a stone.
  macina(b, dt, hard, go, each) {
    b.armour = false; b.x = lerp(b.x, b.state === 'chew' ? 240 + Math.sin(b.t * 0.8) * 70 : 240, dt * 2); b.y = lerp(b.y, b.state === 'open' ? 190 : 128, dt * 2);
    b.soft = b.state === 'open';
    if (b.state === 'chew') {
      if (each(hard ? 0.95 : 1.2, 0.5) && b.i <= 5) { const door = [2, 7, 4, 9, 5][(b.i - 1) % 5]; for (let k = 0; k < 13; k++) if (k !== door && k !== door + 1) for (const v of [0, 1]) bullet(b.x + (k - 6) * 9, b.y + 58, Math.PI / 2 - (k - 6) * 0.19, 82 + v * 18, 4.5); if (b.i % 2) addRock(b.x + (b.i % 4 === 1 ? -90 : 90), b.y + 20, 0, { vy: 120 }); Snd.clang(b.x); }
      if (b.st > (hard ? 5 : 6)) { b.turn2 = (b.turn2 || 0) + 1; for (const x of [[180, 400], [130, 350], [240], [90, 300]][b.turn2 % 4]) addRock(x, -60, 1, { vy: 420, stop: 440, tough: true }); go('set'); }
    } else if (b.state === 'set') {
      if (b.st > 0.9 && !b.warned) { b.warned = true; Snd.sink(240); R.hail = 1.75; }
      if (b.st > 2.65) { b.warned = false; go('hail'); }
    } else if (b.state === 'hail') {
      if (each(0.16) && b.st < (hard ? 3.6 : 2.9)) { const o = b.i % 2 ? 0 : 10; for (let k = 0; k < 24; k++) bullet(10 + o + k * 20, -24, Math.PI / 2, 205, 4); if (b.i % 2) Snd.tick(Math.random() * 480); }
      if (hard) for (const q of R.rocks) if (q.tough) q.x += Math.cos(b.st * 1.4) * 34 * dt;      // the shelter starts to drift
      if (b.st > (hard ? 7.1 : 6.4)) { R.rocks.forEach(q => q.tough && breakRock(q)); R.rocks = R.rocks.filter(q => !q.tough); shake(8, 0.4); go('open'); }
    } else {
      if (each(1.1, 0.7) && b.i <= 2) { shooter = b; PATTERN.aim3(b); }
      if (b.st > 2.8) go('chew');
    }
  },

  // It strikes where you are now. Then it plays the whole sky like a keyboard.
  tuono(b, dt, hard, go, each) {
    b.armour = false; b.soft = b.state === 'rest'; b.x = lerp(b.x, 240 + (b.state === 'rest' ? 0 : Math.sin(b.t * 0.6) * 100), dt * 1.6); b.y = lerp(b.y, b.state === 'rest' ? 200 : 130, dt * 1.6);
    if (b.state === 'bolts') {
      if (each(hard ? 0.7 : 0.9, 0.6) && b.st < 6) skyBolt(target().x, 0.78, l => { for (const y of [170, 330, 490]) for (const d of [0, Math.PI]) bullet(l.x + (d ? -14 : 14), y, d, 46, 4); });
      if (b.st - dt < (b.ringAt || 1)) { /* wait */ } else { b.ringAt = b.st + (hard ? 1.5 : 1.9); PATTERN.ring({ x: b.x, y: b.y, idx: 0 }, Math.round(b.t)); }
      if (b.st > 6.8) { b.ringAt = 1; go('keys'); }
    } else if (b.state === 'keys') {
      if (each(hard ? 1.0 : 1.2, 0.5) && b.i <= (hard ? 6 : 5)) { const o = b.i % 2 ? 0 : 52; for (let x = 32 + o; x < 480; x += 104) skyBolt(x, hard ? 0.8 : 0.95); Snd.ping(240); }
      if (hard && b.i > 1 && b.st % 1.5 < dt) { shooter = b; PATTERN.aim2(b); }
      if (b.st > (hard ? 7.2 : 7.4)) go('rest');
    } else {
      if (each(0.9, 0.8) && b.i <= 2) { shooter = b; PATTERN.fan5(b); }
      if (b.st > 2.9) go('bolts');
    }
  },

  // One awake, one asleep, and they swap. Near the end neither sleeps.
  sorelle(b, dt, hard, go, each) {
    const t = b.twin || (b.twin = { twin: 1, boss: true, x: 240, y: -120, r: b.r, hp: 1, fold: 1, flash: 0, armour: true, sprite: 'sorella', id: 'sorelle', t: 0 }), a = b.t * 0.55, d = b.flip ? -1 : 1;
    t.t += dt; t.flash = Math.max(0, t.flash - dt * 8); t.armour = !b.rage; t.fold = lerp(t.fold, b.rage ? 0 : 1, Math.min(1, dt * 7)); b.armour = false;
    const at = (q, k) => { q.x = lerp(q.x, 240 + k * (112 + Math.sin(a * 1.7) * 26), dt * 2.4); q.y = lerp(q.y, 150 + k * Math.sin(a) * 46, dt * 2.4); };
    at(b, d); at(t, -d);
    if (b.state === 'song') {
      if (b.rage) {                                       // two voices, one answers the other
        if (each(1.5, 0.5)) { const e = b.i % 2 ? b : t; PATTERN.flower(e, b.i >> 1); }
        if (b.st % 3 < dt && b.st > 1) { const e = b.i % 2 ? t : b; R.lines.push({ b: e, a: aimAt(e.x, e.y), w: 0, t: 0, warn: 1, live: 0.3, r: 7, oy: 0, from: 40, shot: true }); Snd.ping(e.x); }
        if (b.st > 9) go('song');
      } else {
        if (each(hard ? 0.14 : 0.17, 0.5)) for (let k = 0; k < 5; k++) bullet(b.x, b.y, d * b.i * 0.13 + k * TAU / 5, 78, 4.5);
        if (b.st % 1.4 < dt && b.st > 0.8) { R.lines.push({ b: t, a: aimAt(t.x, t.y), w: 0, t: 0, warn: 1, live: 0.3, r: 7, oy: 0, from: 30, shot: true }); Snd.ping(t.x); }
        if (b.st > 6.2) go('swap');
      }
    } else {
      // the eye closes here and opens there: the life bar is one
      if (b.st < 0.5) b.fold = lerp(b.fold, 1, Math.min(1, dt * 12));
      else if (!b.done) { b.done = true; [b.x, t.x] = [t.x, b.x]; [b.y, t.y] = [t.y, b.y]; b.flip = !b.flip; b.fold = 1; Snd.breath(0.6); }
      if (b.st > 1.1) { b.done = false; go('song'); }
    }
  }
};
