// ===== HAND-MADE WAVES =====
// The endless run opens with waves drawn by hand, the same for everyone, each
// with its own idea (waves 5 and 10 are bosses). A wave is a list of squads
// and of single reinforcements. A squad flies in on a path, then changes shape
// together, act after act, going back to `loop` until every ship is down; some
// of them leave the shape to dive at the player and then come back to it.
// Times in ms, places on the 480x700 playfield. Campaign, daily and raid keep
// the generator in game.js (`_handMade` says which waves come from here).

// Places of member `i` of `n` around the centre of the squad, `t` in seconds
const SQUAD_SHAPES = {
  ring:  (i, n, t, [r, spin = 0, breath = 0]) => { const a = i / n * Math.PI * 2 + spin * t, q = r + breath * Math.sin(t * 1.9); return [Math.cos(a) * q, Math.sin(a) * q]; },
  // tip down when dy > 0
  vee:   (i, n, t, [dx, dy]) => { const k = i - (n - 1) / 2; return [k * dx, -Math.abs(k) * dy]; },
  arc:   (i, n, t, [rx, ry]) => { const a = Math.PI * (0.08 + 0.84 * (n === 1 ? 0.5 : i / (n - 1))); return [-Math.cos(a) * rx, Math.sin(a) * ry]; },
  line:  (i, n, t, [dx, amp = 0]) => [(i - (n - 1) / 2) * dx, Math.sin(t * 2.2 + i * 0.7) * amp],
  col:   (i, n, t, [dy, amp = 0]) => [Math.sin(t * 2.2 + i * 0.7) * amp, (i - (n - 1) / 2) * dy],
  helix: (i, n, t, [dy, a, w]) => { const row = i >> 1, f = w * t + row * 0.75; return [Math.cos(f) * a * (i % 2 ? -1 : 1), (row - ((n >> 1) - 1) / 2) * dy]; },
  eight: (i, n, t, [a, b, w]) => { const f = w * t - i * (Math.PI * 2 / n); return [Math.sin(f) * a, Math.sin(f * 2) * b]; },
  cloud: (i, n, t, [r, w]) => { const q = Math.sqrt((i + 0.5) / n) * r * (1 + 0.16 * Math.sin(t * 2.4 + i)), a = i * 2.39996 + w * t; return [Math.cos(a) * q * 1.25, Math.sin(a) * q * 0.8]; }
};

const SQUAD_PATHS = {
  // down one side, a full turn in the middle, back up
  curl:  [[60, -40], [60, 150], [110, 330], [240, 400], [350, 330], [340, 210], [240, 160], [150, 220]],
  // the long snake: across, down, and home along the side (closed)
  snake: [[240, -40], [90, 80], [90, 190], [240, 220], [390, 250], [390, 360], [240, 390], [90, 420], [70, 510], [240, 540], [430, 500], [450, 300], [440, 120], [330, 60], [200, 50]],
  slide: [[-40, 60], [140, 90], [330, 220], [440, 120]],
  drop:  [[40, -40], [40, 120], [44, 300]],
  rise:  [[-40, 420], [80, 380], [160, 240], [240, 120]]
};

// act: { s: shape, a: its numbers, c: centre, to: where the centre goes, ms, back: there and back }
//   or { path, v: px per second } (the members follow each other `gap` ms apart)
const WAVE_BOOK = {
  // 1 · two wings close like an eyelid, then fall as arrows
  1: [
    { t: 300, types: ['basic'], n: 7, gap: 130, fire: [2200, 1500], raid: [5200, 2600, 1], acts: [{ path: 'curl', v: 300 },
      { s: 'arc', a: [150, -62], c: [240, 150], ms: 3200 }, { s: 'vee', a: [30, 20], c: [150, 130], to: [170, 500], ms: 3000, back: true }], loop: 1 },
    { t: 2800, types: ['basic'], n: 7, gap: 130, m: true, fire: [2600, 1700], raid: [6400, 2800, 1], acts: [{ path: 'curl', v: 300 },
      { s: 'arc', a: [150, 62], c: [240, 150], ms: 3200 }, { s: 'vee', a: [30, 20], c: [150, 130], to: [170, 500], ms: 3000, back: true }], loop: 1 },
    { t: 6500, one: 'shooter', x: 150 }, { t: 6500, one: 'shooter', x: 330 }
  ],
  // 2 · one long snake: the gold head holds a P core
  2: [
    { t: 300, types: ['weaver', 'basic', 'basic'], n: 16, gap: 120, lead: true, fire: [2400, 1100], raid: [5500, 2400, 1], acts: [{ path: 'snake', v: 265, closed: true }], loop: 0 },
    { t: 5200, one: 'shooter', x: 90 }, { t: 5200, one: 'shooter', x: 390 }, { t: 8500, one: 'kamikaze', x: 240 }
  ],
  // 3 · two wheels cross, then lock into one big wheel
  3: [
    { t: 300, types: ['medium', 'basic'], n: 6, gap: 90, fire: [2400, 1500], raid: [5600, 2600, 1], acts: [{ path: 'slide', v: 330 },
      { s: 'ring', a: [66, 1.7], c: [110, 130], to: [370, 250], ms: 3600, back: true }, { s: 'ring', a: [136, 1], c: [240, 210], ms: 4200 }], loop: 1 },
    { t: 300, types: ['medium', 'basic'], n: 6, gap: 90, m: true, fire: [3100, 1700], raid: [7000, 2800, 1], acts: [{ path: 'slide', v: 330 },
      { s: 'ring', a: [66, 1.7], c: [110, 250], to: [370, 130], ms: 3600, back: true }, { s: 'ring', a: [72, -1.6], c: [240, 210], ms: 4200 }], loop: 1 },
    { t: 5500, one: 'shooter', x: 240 }, { t: 8000, one: 'shooter', x: 120 }, { t: 8000, one: 'shooter', x: 360 }
  ],
  // 4 · the vice: two walls come down the sides and close on the middle
  4: [
    { t: 300, types: ['basic', 'medium'], n: 7, gap: 110, fire: [2800, 1500], raid: [5600, 2300, 1], acts: [{ path: 'drop', v: 340 },
      { s: 'col', a: [58, 0], c: [36, 270], ms: 1700 }, { s: 'col', a: [58, 20], c: [36, 270], to: [182, 290], ms: 3000, back: true }], loop: 1 },
    { t: 300, types: ['basic', 'medium'], n: 7, gap: 110, m: true, fire: [3500, 1500], raid: [6700, 2300, 1], acts: [{ path: 'drop', v: 340 },
      { s: 'col', a: [58, 0], c: [36, 270], ms: 1700 }, { s: 'col', a: [58, 20], c: [36, 270], to: [182, 290], ms: 3000, back: true }], loop: 1 },
    { t: 4200, one: 'kamikaze', x: 240 }, { t: 6400, one: 'splitter', x: 240 }, { t: 9200, one: 'kamikaze', x: 200 }, { t: 9200, one: 'kamikaze', x: 280 }
  ],
  // 6 · arrows: three wedges fall one after the other where the ship is
  6: [
    { t: 300, types: ['medium', 'basic', 'basic'], n: 7, gap: 0, tip: 'heavy', fire: [1500, 900], acts: [
      { s: 'vee', a: [34, 24], c: [60, -60], to: [380, 150], ms: 2400 }, { s: 'vee', a: [34, 24], c: [380, 150], to: [100, 190], ms: 2400 }, { s: 'vee', a: [20, 30], aim: true, c: [0, 110], to: [0, 540], ms: 2200, back: true }], loop: 1 },
    { t: 3800, types: ['basic'], n: 7, gap: 0, tip: 'splitter', m: true, fire: [1700, 1000], acts: [
      { s: 'vee', a: [34, 24], c: [60, -60], to: [380, 110], ms: 2400 }, { s: 'vee', a: [34, 24], c: [380, 110], to: [100, 230], ms: 2400 }, { s: 'vee', a: [20, 30], aim: true, c: [0, 110], to: [0, 540], ms: 2200, back: true }], loop: 1 },
    { t: 2600, one: 'shooter', x: 90 }, { t: 2600, one: 'shooter', x: 390 }, { t: 5600, one: 'dasher', x: 70 }, { t: 6400, one: 'dasher', x: 410 },
    { t: 8600, types: ['basic'], n: 7, gap: 0, tip: 'medium', fire: [1700, 1100], acts: [
      { s: 'vee', a: [40, 26], c: [240, -60], to: [240, 170], ms: 1700 }, { s: 'vee', a: [20, 30], aim: true, c: [0, 110], to: [0, 540], ms: 2200, back: true }], loop: 1 }
  ],
  // 7 · the swarm: one living cloud that stretches, splits the field and rains
  7: [
    { t: 300, types: ['weaver', 'basic', 'basic'], n: 30, gap: 45, label: 'SCIAME IN ARRIVO', fire: [2800, 950], raid: [4400, 1700, 3], acts: [{ path: 'slide', v: 360 },
      { s: 'cloud', a: [105, 0.8], c: [370, 170], to: [120, 250], ms: 3000 }, { s: 'eight', a: [190, 90, 0.9], c: [240, 210], ms: 5200 }, { s: 'line', a: [15, 34], c: [240, 120], to: [240, 330], ms: 3200, back: true }], loop: 1 },
    { t: 9000, one: 'dasher', x: 120 }, { t: 9000, one: 'dasher', x: 360 }
  ],
  // 8 · the fortress: shields in front, rifles behind, a helix on each side
  8: [
    { t: 300, types: ['shielder'], n: 3, gap: 0, acts: [{ s: 'line', a: [92, 0], c: [240, -50], to: [240, 250], ms: 2600 }, { s: 'line', a: [92, 10], c: [170, 250], to: [310, 250], ms: 5200, back: true }], loop: 1 },
    { t: 1800, one: 'sniper', x: 130 }, { t: 2600, one: 'sniper', x: 350 },
    { t: 3600, types: ['medium', 'basic'], n: 10, gap: 0, fire: [2200, 1450], raid: [4800, 2400, 1], acts: [{ s: 'helix', a: [44, 34, 2.2], c: [64, -130], to: [64, 260], ms: 3400 }, { s: 'helix', a: [44, 34, 2.2], c: [64, 260], to: [90, 420], ms: 3600, back: true }], loop: 1 },
    { t: 5600, types: ['medium', 'basic'], n: 10, gap: 0, m: true, fire: [3200, 1450], raid: [6000, 2400, 1], acts: [{ s: 'helix', a: [44, 34, 2.2], c: [64, -130], to: [64, 260], ms: 3400 }, { s: 'helix', a: [44, 34, 2.2], c: [64, 260], to: [90, 420], ms: 3600, back: true }], loop: 1 },
    { t: 11000, one: 'kamikaze', x: 200 }, { t: 11300, one: 'kamikaze', x: 280 }
  ],
  // 9 · the flower: a gold heart, two crowns turning against each other, petals that fall
  9: [
    { t: 300, types: ['heavy'], n: 1, gap: 0, lead: true, acts: [{ s: 'ring', a: [0], c: [240, -60], to: [240, 200], ms: 2600 }, { s: 'ring', a: [22, 1.2], c: [240, 200], ms: 6000 }], loop: 1 },
    { t: 1200, types: ['medium'], n: 6, gap: 0, fire: [2600, 900], acts: [{ s: 'ring', a: [62, 1.5], c: [240, -110], to: [240, 200], ms: 2600 }, { s: 'ring', a: [62, 1.5, 8], c: [240, 200], ms: 6000 }], loop: 1 },
    { t: 2600, types: ['weaver', 'basic'], n: 12, gap: 80, raid: [4400, 1500, 2], acts: [{ path: 'rise', v: 380 }, { s: 'ring', a: [124, -0.9, 26], c: [240, 200], ms: 6000 }], loop: 1 },
    { t: 3600, one: 'shooter', x: 80 }, { t: 3600, one: 'shooter', x: 400 }, { t: 7000, one: 'phantom', x: 240 }, { t: 9000, one: 'minelayer', x: -30, y: 380 }, { t: 12500, one: 'splitter', x: 110 }, { t: 12500, one: 'splitter', x: 370 }
  ]
};

// Path points turned into a dense polyline once: [x, y, distance from the start]
const _squadTrack = new Map();
function squadTrack(name, closed) {
  const key = name + (closed ? 'o' : '');
  if (_squadTrack.has(key)) return _squadTrack.get(key);
  const P = SQUAD_PATHS[name], out = [], at = i => (closed ? P[(i + P.length) % P.length] : P[Math.max(0, Math.min(P.length - 1, i))]);
  let len = 0;
  for (let i = 0; i < (closed ? P.length : P.length - 1); i++) for (let k = 0; k < 14; k++) {
    const t = k / 14, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    const q = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    const x = q(0), y = q(1), last = out[out.length - 1];
    if (last) len += Math.hypot(x - last[0], y - last[1]);
    out.push([x, y, len]);
  }
  const end = closed ? out[0] : P[P.length - 1], last = out[out.length - 1];
  len += Math.hypot(end[0] - last[0], end[1] - last[1]);
  out.push([end[0], end[1], len]);
  out.len = len;
  _squadTrack.set(key, out);
  return out;
}

class Squad {
  constructor(spec, wave) {
    this.spec = spec; this.wave = wave;
    this.n = spec.n;
    this.act = 0; this.T = 0; this.life = 0; this.laps = 0;
    this.members = [];
    this.fire = spec.fire ? spec.fire[0] : Infinity;
    this.raid = spec.raid ? spec.raid[0] : Infinity;
    this.turn = 0;
    this.aimX = 240;
  }

  add(e, i) { e.squad = this; e.seat = i; e.state = 'squad'; this.members.push(e); }

  _actMs(a) {
    if (!a.path) return a.ms;
    const len = squadTrack(a.path, a.closed).len;
    return a.closed ? Infinity : len / a.v * 1000 + (this.n - 1) * (this.spec.gap || 0);
  }

  update(dt, bullets, player, late) {
    const spec = this.spec;
    this.life += dt;
    this.T += dt;
    const a = spec.acts[this.act];
    if (this.T >= this._actMs(a)) {
      this.T = 0;
      this.act = this.act + 1 < spec.acts.length ? this.act + 1 : spec.loop || 0;
      if (spec.acts[this.act].aim && player) this.aimX = Math.max(90, Math.min(390, player.x));
    }
    const alive = this.members.filter(e => e.hp > 0 && !e.dead);
    if (!alive.length) return;
    // one aimed shot at a time, taken in turn: the same bullet the fleet always fired
    if (player && this.life >= this.fire) {
      this.fire = this.life + spec.fire[1];
      const ready = alive.filter(e => e.state === 'squad' && e.y > 20 && e.y < player.y - 120);
      if (ready.length) { const e = ready[this.turn++ % ready.length]; e._fireAimed(bullets, player, 3.5, e.damage * 0.8); }
    }
    // a wave that drags on sends its ships down faster, whatever the squad
    if (late && this.raid === Infinity) this.raid = this.life;
    if (this.life >= this.raid) {
      const [, every, count] = spec.raid || [0, 2200, 1];
      this.raid = this.life + (late ? 900 : every);
      const free = alive.filter(e => e.state === 'squad' && e.y > 20 && e.y < 420);
      for (let k = 0; k < (late ? count + 1 : count) && free.length; k++) free.splice((this.turn++ * 5) % free.length, 1)[0].startDive(player);
    }
  }

  // Where member i should be now, and how tightly it follows
  seat(i) {
    const spec = this.spec;
    let act = this.act, a = spec.acts[act], t = this.T;
    if (a.path) {
      const track = squadTrack(a.path, a.closed);
      let s = Math.max(0, t - i * (spec.gap || 0)) / 1000 * a.v;
      if (a.closed) s %= track.len;
      if (s < track.len) {
        let lo = 0, hi = track.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (track[m][2] <= s) lo = m; else hi = m; }
        const p = track[lo], q = track[hi], k = (s - p[2]) / ((q[2] - p[2]) || 1);
        return this._out(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, true);
      }
      a = spec.acts[act + 1 < spec.acts.length ? act + 1 : spec.loop || 0]; t = 0;   // its seat in the next shape is ready
    }
    let k = a.to ? Math.min(1, t / a.ms) : 0;
    if (a.back) k = k < 0.5 ? k * 2 : 2 - k * 2;
    k = k * k * (3 - 2 * k);
    const to = a.to || a.c, [ox, oy] = SQUAD_SHAPES[a.s](i, this.n, this.life / 1000, a.a);
    const cx = a.aim ? (spec.m ? 480 - this.aimX : this.aimX) : a.c[0] + (to[0] - a.c[0]) * k;
    if (spec.guard) return { x: this.anchor.x + ox, y: Math.min(220, this.anchor.y) + oy, tight: false };   // turns round its boss
    return this._out(cx + ox, a.c[1] + (to[1] - a.c[1]) * k + oy, false);
  }

  _out(x, y, tight) { return { x: this.spec.m ? 480 - x : x, y, tight }; }
}

// Fills gs.spawnQueue with a hand-made wave
function spawnBookWave(gs, wave) {
  for (const spec of WAVE_BOOK[wave]) {
    if (spec.one) {
      gs.spawnQueue.push({ t: spec.t, make: () => new Enemy(spec.one, spec.x, spec.y || -40, wave) });
      continue;
    }
    if (spec.label) gs.waveLabel = spec.label;
    let squad = null;
    for (let i = 0; i < spec.n; i++) {
      const mid = (spec.n - 1) / 2, lead = spec.lead && i === 0;
      const type = spec.tip && i === mid ? spec.tip : spec.types[i % spec.types.length];
      gs.spawnQueue.push({ t: spec.t, make: () => {
        if (!squad) gs.squads.push(squad = new Squad(spec, wave));
        const e = new Enemy(type, 0, 0, wave, { elite: lead, hpMult: 1.25 });
        squad.add(e, i);
        const p = squad.seat(i);
        e.x = p.x; e.y = Math.min(p.y, p.x < 0 || p.x > 480 ? p.y : -40);
        return e;
      } });
    }
  }
}

// ===== BOSS PHASES =====
// In the endless run a boss fight has four parts, marked on its bar: the boss
// as it is, then with a guard of ships turning round it, then it charges (or
// wedges fall from the corners, for the bosses that can't leave their place),
// and FURIA at the end (game.js). Changing part clears the bullets.
const BOSS_STAGE_AT = [0.75, 0.5, 0.3];
const BOSS_CHARGERS = new Set(['classic', 'mega0']);

class BossStages {
  constructor(boss, id) {
    this.boss = boss;
    this.charger = BOSS_CHARGERS.has(id);
    this.n = 1;
    this.hold = 0;       // ms left of the break between two parts
    this.move = null;    // charge under way: { k: aim | fall | back, t, x, y }
    this.next = 0;       // ms to the next charge
  }

  // true while this class moves the boss, which then doesn't act
  update(dt, game, world) {
    const gs = game.gs, b = this.boss, p = gs.player;
    if (b.arrived === false) return false;
    if (this.hold > 0) {
      this.hold -= dt;
      b.hp = Math.max(b.hp, this.floor);
      if (this.hold <= 0) this._enter(gs);
      return true;
    }
    if (this.n < 3 && b.hp / b.maxHp <= BOSS_STAGE_AT[this.n - 1]) {
      if (this.move) { b.x = this.move.x; b.y = this.move.y; this.move = null; }
      this.floor = b.hp = Math.max(b.hp, b.maxHp * (BOSS_STAGE_AT[this.n - 1] - 0.02));
      this.n++;
      this.hold = 1100;
      for (const s of gs.bullets) if (s.owner === 'enemy') { s.dead = true; gs.particles.emit(s.x, s.y, 1, '#ffffff', { speed: 1 }); }
      gs.floaters.add(240, 260, `FASE ${this.n}`, '#ffc24d', 14, 1300);
      gs.explosions.push(new Explosion(b.x, b.y, 1.6, '#ffc24d'));
      gs.screenFlash = Math.max(gs.screenFlash, 0.35);
      game._shake(8, 400);
      Sounds.bossAlarm();
      return true;
    }
    if (this.n < 3 || !this.charger || b.stunned || b.frozen) return !!this.move;
    return this._charge(dt * (gs.timeSlow ? 0.5 : 1), game, p);
  }

  _enter(gs) {
    const b = this.boss, w = gs.wave, send = spec => {
      const squad = new Squad(spec, w);
      squad.anchor = b;
      gs.squads.push(squad);
      for (let i = 0; i < spec.n; i++) {
        const e = new Enemy(spec.types[i % spec.types.length], 0, 0, w, { hpMult: 0.8 });
        squad.add(e, i);
        const at = squad.seat(i);
        e.x = at.x < 240 ? -30 - i * 6 : 510 + i * 6; e.y = at.y - 60;
        gs.enemies.push(e);
      }
    };
    if (this.n === 2) {
      const r = Math.min(96, Math.max(b.width, b.height) / 2 + 34);
      send({ types: ['basic', 'medium'], n: 8, gap: 0, raid: [4200, 2600, 1], acts: [{ s: 'ring', a: [r, 1.5, 10], c: [0, 0], ms: 9000 }], loop: 0, guard: true });
    } else if (this.charger) this.next = 500;
    else for (const m of [false, true]) send({ types: ['basic', 'medium', 'basic'], n: 5, gap: 0, m, fire: [2600, 2200], acts: [
      { s: 'vee', a: [26, 26], c: [90, 90], to: [120, 210], ms: m ? 2400 : 1200 }, { s: 'vee', a: [18, 28], aim: true, c: [0, 210], to: [0, 540], ms: 2400, back: true }], loop: 0 });
  }

  _charge(dt, game, p) {
    const gs = game.gs, b = this.boss;
    let m = this.move;
    if (!m) {
      this.next -= dt;
      if (this.next > 0) return false;
      m = this.move = { k: 'aim', t: 0, x: b.x, y: b.y, to: Math.max(60, Math.min(420, p.x)) };
      Sounds.bossAlarm();
    }
    m.t += dt;
    if (m.k === 'aim') {                       // lines up over the ship and shows the lane
      const k = Math.min(1, m.t / 500);
      b.x = m.x + (m.to - m.x) * k * k * (3 - 2 * k);
      b.y = m.y - Math.min(18, m.t * 0.02);
      if (m.t >= 950) { m.k = 'fall'; m.t = 0; m.from = b.y; }
    } else if (m.k === 'fall') {
      const k = Math.min(1, m.t / 430);
      b.y = m.from + (590 - m.from) * k * k;
      if (k >= 1) {
        m.k = 'back'; m.t = 0;
        for (let i = 0; i < 12; i++) {
          const a = (i + 0.5) / 12 * Math.PI * 2;
          gs.bullets.push(new Bullet(b.x, b.y, Math.cos(a) * 3, Math.sin(a) * 3, 16, 'enemy'));
        }
        gs.explosions.push(new Explosion(b.x, b.y + 30, 1.8, '#ffc24d'));
        game._shake(10, 350);
        Sounds.explosion(true);
      }
    } else {
      const k = Math.min(1, Math.max(0, m.t - 260) / 1000), e = k * k * (3 - 2 * k);
      b.x = m.to + (m.x - m.to) * e; b.y = 590 + (m.y - 590) * e;
      if (k >= 1) { this.move = null; this.next = gs.bossFury ? 5200 : 6800; return false; }
    }
    if (m.k !== 'aim' && game._rectOverlap(b, { x: p.x, y: p.y, width: 14, height: 18 }) && p.takeDamage(30 * (gs.threatScale || 1))) {
      game._onPlayerHit(p.x, p.y);
      if (p.hp <= 0) game._playerDeath();
    }
    return true;
  }

  draw(ctx) {
    const m = this.move, b = this.boss;
    if (!m || m.k !== 'aim') return;
    const w = b.width / 2, on = Math.floor(m.t / 90) % 2 ? 1 : 0.55;
    ctx.save();
    ctx.globalAlpha = on;
    for (const s of [-1, 1]) PX.line(ctx, m.to + s * w, b.y + b.height / 2, m.to + s * w, 690, '#ffc24d', 2, [10, 8], m.t * 0.05);
    for (let y = b.y + 90 + (m.t * 0.25) % 60; y < 680; y += 60) for (const s of [-1, 1]) PX.line(ctx, m.to + s * 14, y - 12, m.to, y, '#ffc24d', 2);
    ctx.restore();
  }
}
