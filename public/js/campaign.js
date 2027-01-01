// ===== CAMPAIGN: LUNAR MISSION =====
// Hand-made levels on the normal engine. The level data (steps, objective,
// dialogue, rewards) comes from the server (lib/campaign.js via
// GET /game/campaign); this file plays it and draws the campaign screens:
// the chapter map, the briefing, the dialogue box and the result window.

// ── Portraits ────────────────────────────────────────────────────────────────
// Drawn at 48×48 with plain rectangles and scaled up with crisp pixels. Light
// comes from the top left, like the planets. `t` drives the blink; `talking`
// moves the mouth while a dialogue line is being typed.
const PORTRAIT_SIZE = 48;

function drawPortrait(canvas, who, t = 0, talking = false) {
  if (canvas.width !== PORTRAIT_SIZE) { canvas.width = PORTRAIT_SIZE; canvas.height = PORTRAIT_SIZE; }
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const S = PORTRAIT_SIZE;
  const bg = { irina: ['#06243a', '#0b3a5a'], bullone: ['#2a1c06', '#4a3410'], kira: ['#22061f', '#3a0d36'], voce: ['#120203', '#1e0405'], pilota: ['#0b0e2e', '#1a2050'] }[who] || ['#0b0e2e', '#1a2050'];
  px(0, 0, S, S, bg[0]);
  for (let i = 0; i < 6; i++) px(i * 4, i * 4, S - i * 8, S - i * 8, i % 2 ? bg[0] : bg[1]);
  px(4, 4, S - 8, S - 8, bg[0]);
  for (let y = 0; y < S; y += 2) px(0, y, S, 1, 'rgba(255,255,255,0.035)');

  if (who === 'voce') {
    for (let i = 0; i < 140; i++) {
      const x = (Math.random() * S) | 0, y = (Math.random() * S) | 0;
      px(x, y, 1, 1, Math.random() < 0.5 ? '#3a0a0e' : '#220608');
    }
    const sil = '#040101';
    px(16, 8, 16, 4, sil); px(13, 12, 22, 18, sil); px(15, 30, 18, 4, sil); px(19, 34, 10, 4, sil);
    px(7, 38, 34, 10, sil); px(4, 42, 40, 6, sil);
    const glow = 0.55 + Math.sin(t * 0.008) * 0.45 + (talking ? 0.3 : 0);
    px(19, 18, 10, 5, `rgba(255,40,40,${Math.min(0.6, 0.3 * glow)})`);
    px(20, 19, 8, 3, '#b01414'); px(21, 19, 6, 2, '#ff2a2a'); px(23, 19, 2, 1, '#ffe0e0');
    const glitches = talking ? 4 : 1;
    for (let i = 0; i < glitches; i++) {
      const gy = ((t * 0.05 + i * 13) | 0) % S;
      px(0, gy, S, 1, 'rgba(255,60,60,0.35)');
      if (talking) px(((Math.random() * 20) | 0) + 10, gy, 14, 2, 'rgba(255,90,90,0.5)');
    }
    return;
  }

  const P = {
    irina:   { skin: '#eab892', shade: '#c48a68', dark: '#9a6248', suit: '#1d3f8a', suitHi: '#3a6ad8', suitLo: '#12285a', iris: '#2a6ab8', brow: '#8a93b8' },
    bullone: { skin: '#cf9068', shade: '#a26646', dark: '#7a4a30', suit: '#c9661a', suitHi: '#f08a2a', suitLo: '#8a4210', iris: '#3a2a1a', brow: '#4a2c14' },
    kira:    { skin: '#dcaaa2', shade: '#b07c78', dark: '#8a5a58', suit: '#2a1640', suitHi: '#4a2a6a', suitLo: '#160a24', iris: '#ff6ad5', brow: '#2a0a20' },
    pilota:  { skin: '#eab892', shade: '#c48a68', dark: '#9a6248', suit: '#3a4278', suitHi: '#5a64a8', suitLo: '#22285a', iris: '#2a3a6a', brow: '#3a2a20' }
  }[who] || null;
  if (!P) return;

  // shoulders, collar, neck
  px(5, 40, 38, 8, P.suit); px(8, 38, 32, 3, P.suit); px(8, 38, 32, 1, P.suitHi); px(5, 41, 3, 7, P.suitHi);
  px(37, 41, 6, 7, P.suitLo);
  px(20, 32, 8, 7, P.shade); px(20, 32, 8, 2, P.dark);
  // head (light from the top left)
  px(17, 11, 14, 2, P.skin); px(15, 13, 18, 17, P.skin); px(16, 30, 16, 2, P.skin); px(18, 32, 12, 1, P.skin);
  px(30, 14, 3, 16, P.shade); px(29, 30, 3, 2, P.shade); px(27, 32, 3, 1, P.shade);
  px(13, 20, 2, 6, P.shade); px(33, 20, 2, 6, P.dark);
  // brows, eyes (blink every ~3.2 s), nose, mouth
  const blink = t > 0 && (t % 3200) < 130;
  px(18, 18, 4, 1, P.brow); px(26, 18, 4, 1, P.brow);
  if (blink) {
    px(18, 21, 4, 1, P.dark); px(26, 21, 4, 1, P.dark);
  } else {
    px(18, 20, 4, 3, '#f4f6ff'); px(26, 20, 4, 3, '#f4f6ff');
    px(20, 20, 2, 3, P.iris); px(26, 20, 2, 3, P.iris);
    px(20, 21, 1, 1, '#0a0610'); px(27, 21, 1, 1, '#0a0610');
    px(18, 20, 4, 1, P.dark); px(26, 20, 4, 1, P.dark);
  }
  px(24, 22, 1, 4, P.shade); px(23, 26, 3, 1, P.dark);
  const open = talking && ((t / 110) | 0) % 2 === 0;
  if (open) { px(21, 28, 6, 2, '#3a0a14'); px(22, 29, 4, 1, '#c24a5a'); }
  else px(21, 28, 6, 1, P.dark);

  if (who === 'irina') {
    const hair = '#d6dcef', hairHi = '#f4f6ff', hairLo = '#9aa3c0';
    px(15, 7, 18, 5, hair); px(13, 9, 22, 5, hair); px(12, 12, 4, 18, hair); px(32, 12, 4, 18, hair);
    px(15, 12, 11, 3, hair); px(15, 15, 5, 2, hair);         // fringe swept to her right
    px(16, 7, 8, 1, hairHi); px(14, 10, 3, 6, hairHi); px(18, 12, 6, 1, hairHi);
    px(33, 14, 3, 16, hairLo); px(12, 28, 4, 2, hairLo); px(32, 28, 4, 2, hairLo);
    // earpiece + mic
    px(34, 20, 3, 6, '#46f0ff'); px(35, 21, 1, 4, '#c8fbff'); px(31, 26, 4, 1, '#46f0ff'); px(30, 27, 2, 1, '#46f0ff');
    // uniform: high collar, gold epaulettes, insignia
    px(18, 36, 12, 3, P.suitHi); px(23, 37, 2, 4, '#ffd23f');
    px(5, 39, 9, 3, '#ffd23f'); px(34, 39, 9, 3, '#ffd23f'); px(5, 42, 9, 1, '#a37a10'); px(34, 42, 9, 1, '#a37a10');
    px(28, 43, 4, 2, '#ff4a4a'); px(28, 45, 4, 1, '#ffd23f');
  } else if (who === 'bullone') {
    // bald head with a shine, goggles on the forehead
    px(16, 9, 16, 3, P.skin); px(18, 8, 12, 1, P.skin); px(19, 9, 4, 2, '#f0b890');
    px(13, 14, 22, 3, '#3a2a1a');
    px(15, 13, 7, 5, '#5a4020'); px(26, 13, 7, 5, '#5a4020');
    px(16, 14, 5, 3, '#ffd23f'); px(27, 14, 5, 3, '#ffd23f'); px(16, 14, 2, 1, '#fff6c8'); px(27, 14, 2, 1, '#fff6c8');
    px(17, 18, 5, 2, P.brow); px(26, 18, 5, 2, P.brow);
    // beard + moustache (the mouth shows through the beard)
    const beard = '#7a4a22', beardHi = '#9a6230', beardLo = '#5a3416';
    px(14, 25, 20, 9, beard); px(15, 34, 18, 3, beard); px(18, 37, 12, 2, beard);
    px(13, 21, 3, 8, beard); px(32, 21, 3, 8, beardLo);
    px(15, 26, 4, 6, beardHi); px(29, 27, 4, 8, beardLo);
    px(18, 25, 12, 2, '#5a3416'); px(17, 26, 3, 1, beardHi);
    if (open) { px(21, 28, 6, 2, '#2a0a10'); px(22, 29, 4, 1, '#a23a4a'); } else px(21, 28, 6, 1, '#2a1408');
    // overalls with straps and a wrench on the shoulder
    px(14, 40, 4, 8, P.suitLo); px(30, 40, 4, 8, P.suitLo); px(15, 42, 2, 2, '#ffd23f'); px(31, 42, 2, 2, '#ffd23f');
    px(36, 26, 3, 14, '#aab3cf'); px(35, 24, 5, 3, '#aab3cf'); px(35, 23, 1, 1, '#aab3cf'); px(39, 23, 1, 1, '#aab3cf'); px(37, 26, 1, 14, '#d6dcef');
  } else if (who === 'kira') {
    // hood framing the face
    const hood = '#1a0c2a', hoodHi = '#2e1848', hoodLo = '#0e0618';
    px(13, 4, 22, 5, hood); px(10, 7, 28, 5, hood); px(9, 11, 5, 26, hood); px(34, 11, 5, 26, hood);
    px(11, 36, 26, 4, hood); px(14, 5, 10, 2, hoodHi); px(10, 9, 3, 16, hoodHi); px(35, 12, 4, 24, hoodLo);
    // pink fringe and a strand
    px(15, 11, 13, 4, '#ff6ad5'); px(15, 15, 6, 2, '#ff6ad5'); px(15, 17, 3, 10, '#ff6ad5');
    px(17, 11, 5, 1, '#ffb0ea'); px(24, 13, 4, 1, '#c23a9e'); px(15, 24, 3, 3, '#c23a9e');
    // scar over the right eye
    px(30, 17, 1, 8, '#c23a9e');
    // mask over the mouth (its light pulses while she talks)
    px(16, 26, 17, 8, '#120818'); px(18, 34, 12, 2, '#120818'); px(16, 26, 17, 1, hoodHi);
    px(19, 30, 10, 1, open ? '#ff6ad5' : '#6a2a5a');
    // coat with a pink line
    px(23, 40, 2, 8, '#ff6ad5');
  } else {
    // the player: helmet with a cyan visor
    px(13, 6, 22, 8, '#c8cfe8'); px(11, 12, 5, 20, '#c8cfe8'); px(32, 12, 5, 20, '#9aa3c0');
    px(14, 15, 20, 8, '#46f0ff'); px(15, 16, 7, 2, '#e8fdff'); px(14, 6, 8, 2, '#f4f6ff');
  }
}

// ── Chapter 2 ships ──────────────────────────────────────────────────────────
// Bullone's prototype (levels with ship: 'mp01'): its own look, the weapon
// starts at level 4. The escorted ships (objective escort) use the same hulls.
const PROTOTYPE_VISUAL = { hull: 'interceptor', primary: '#f08a2a', secondary: '#3a2a1a', accent: '#ffd23f', cockpit: '#fff1a8', engine: '#ffd23f', aura: 'glow', auraColor: '#ffb020' };
const PROTOTYPE_WEAPON = 4;
const ESCORT_SHIPS = {
  cargo: { hull: 'manta', primary: '#d8a848', secondary: '#5a3a14', accent: '#46f0ff', cockpit: '#46f0ff', engine: '#46f0ff', color: '#ffd23f' },
  kira:  { hull: 'phantom', primary: '#4a2a6a', secondary: '#160a24', accent: '#ff6ad5', cockpit: '#ff6ad5', engine: '#ff6ad5', color: '#ff6ad5', damaged: true }
};
const ESCORT_Y = 500;          // flies just ahead of the player (who sits at ~574)
const ESCORT_SCALE = 1.5;
const ESCORT_RX = 30, ESCORT_RY = 20;

// ── The level, played ────────────────────────────────────────────────────────
class CampaignGame extends GalacticGame {
  startLevel(level, loadout) {
    this.level = level;
    this.onFinish = null;
    const lo = loadout || {};
    this.start(lo.slots || [null, null, null], lo.owned || [], lo.boosts || null, lo.color || null,
      lo.trail || null, lo.stripes || null, lo.visual || null, {});
  }

  _initCampaign() {
    const gs = this.gs;
    const lv = this.level;
    const obj = lv.objective;
    gs.campaign = {
      level: lv, step: -1, waveNo: 0, parts: 0, partsLost: 0,
      startLives: gs.player.lives, done: false, failed: null, victoryTimer: 0, timeMs: 0, lastTick: -1
    };
    gs.bestScore = 0;
    gs.perks = {};
    this.background.setSector(lv.sector || 0, true);
    gs.sectorLabel = lv.title;
    if (lv.ship === 'mp01') {
      const p = gs.player;
      p.visual = PROTOTYPE_VISUAL;
      p.skinColor = null; p.skinStripes = null;
      p.bulletColor = PROTOTYPE_VISUAL.engine;
      p.weaponLevel = Math.max(p.weaponLevel, PROTOTYPE_WEAPON);
      gs.floaters.add(240, 460, 'PROTOTIPO MP-01', '#ffd23f', 9, 2200);
    }
    if (obj.type === 'escort') {
      const look = ESCORT_SHIPS[obj.ship] || ESCORT_SHIPS.cargo;
      gs.campaign.escort = { x: 240, y: ESCORT_Y, hp: obj.hp, maxHp: obj.hp, t: 0, flash: 0, bumpT: 0, look, name: obj.name || 'SCORTA' };
    }
  }

  _isLooping() {
    const t = this.level.objective.type;
    return t === 'kills' || t === 'parts' || t === 'survive';
  }

  // The escorted ship drifts across the lower half; enemy bullets and rams hurt it
  _updateEscort(dt) {
    const gs = this.gs;
    const c = gs.campaign;
    const es = c.escort;
    if (!es || es.hp <= 0) return;
    es.t += dt;
    es.x = 240 + Math.sin(es.t * 0.00032) * 150;
    es.y = ESCORT_Y + Math.sin(es.t * 0.0011) * 8;
    es.flash = Math.max(0, es.flash - dt / 250);
    es.bumpT = Math.max(0, es.bumpT - dt);
    if (c.done) return;
    const threat = gs.threatScale || 1;
    let dmg = 0;
    for (const b of gs.bullets) {
      if (b.dead || b.owner !== 'enemy') continue;
      const dx = (b.x - es.x) / (ESCORT_RX + b.radius), dy = (b.y - es.y) / (ESCORT_RY + b.radius);
      if (dx * dx + dy * dy > 1) continue;
      b.dead = true;
      dmg += b.damage * threat;
      gs.particles.emit(b.x, b.y, 4, es.look.color, { speed: 2.5, decay: 0.05 });
    }
    for (let i = gs.enemies.length - 1; i >= 0; i--) {
      const e = gs.enemies[i];
      if (e.hp <= 0 || e.type === 'mine') continue;
      if (Math.abs(e.x - es.x) > ESCORT_RX + e.width / 2 || Math.abs(e.y - es.y) > ESCORT_RY + e.height / 2) continue;
      if (e.type === 'kamikaze') {
        dmg += e.damage * threat;
        gs.explosions.push(new Explosion(e.x, e.y, 1.2, '#ff5522'));
        gs.enemies.splice(i, 1);
      } else if (es.bumpT <= 0) {
        dmg += e.damage * threat * 0.5;
        es.bumpT = 600;
      }
    }
    if (es.look.damaged && Math.random() < dt / 120) gs.particles.emit(es.x + 14, es.y + 10, 1, '#777788', { speed: 0.8, decay: 0.02 });
    if (dmg <= 0) return;
    es.hp = Math.max(0, es.hp - dmg);
    es.flash = 1;
    if (es.hp <= 0) {
      for (let k = 0; k < 4; k++) gs.explosions.push(new Explosion(es.x + (Math.random() - 0.5) * 50, es.y + (Math.random() - 0.5) * 30, 1.6, '#ff8a3a'));
      gs.particles.emit(es.x, es.y, 60, es.look.color, { speed: 6, decay: 0.02 });
      this._shake(10, 500);
      Sounds.hit();
      this._fail(`${es.name} DISTRUTTA`);
    } else if (es.hp < es.maxHp * 0.3 && !es.warned) {
      es.warned = true;
      gs.floaters.add(es.x, es.y - 40, 'SCORTA IN PERICOLO!', '#ff6688', 8, 1400);
    }
  }

  _drawWorldExtras(ctx, now) {
    const c = this.gs.campaign;
    const es = c && c.escort;
    if (!es || es.hp <= 0) return;
    ShipRenderer.draw(ctx, es.x, es.y, es.look, { time: now, scale: ESCORT_SCALE, noAura: true, thrust: 0.8, flash: es.flash });
    const w = 64, x = es.x - w / 2, y = es.y + 36;
    const k = es.hp / es.maxHp;
    ctx.save();
    ctx.fillStyle = 'rgba(10,20,48,0.8)';
    ctx.fillRect(x - 2, y - 2, w + 4, 7);
    ctx.fillStyle = k > 0.5 ? '#46f0ff' : k > 0.25 ? '#ffd23f' : '#ff4a4a';
    ctx.fillRect(x, y, w * k, 3);
    ctx.font = gameFont(5);
    ctx.textAlign = 'center';
    ctx.fillStyle = es.look.color;
    ctx.fillText(es.name, es.x, y + 13);
    ctx.restore();
  }

  // A failed objective (escort lost, midnight reached): a short beat, then the result
  _fail(reason) {
    const gs = this.gs;
    const c = gs.campaign;
    if (c.done) return;
    c.done = true;
    c.failed = reason;
    c.timeMs = gs.time;
    c.victoryTimer = 2200;
    gs.spawnQueue = [];
    const p = gs.player;
    p.invulnTimer = 4000;
    Sounds.die();
  }

  // The base engine calls this once, from start()
  _spawnWave() {
    if (!this.gs.campaign) this._initCampaign();
    this._runStep(0);
  }

  _runStep(i) {
    const gs = this.gs;
    const c = gs.campaign;
    const lv = this.level;
    const st = lv.steps[i];
    c.step = i;
    c.waveNo++;
    gs.wave = st.d;
    const n = lv.steps.length;
    gs.waveName = st.boss ? 'BOSS' : this._isLooping() ? `ONDATA ${c.waveNo}` : `FASE ${i + 1}/${n}`;
    const next = lv.steps[i + 1 < n ? i + 1 : (lv.loopFrom || 0)];
    gs.nextWaveName = next && next.boss ? 'BOSS' : this._isLooping() ? `ONDATA ${c.waveNo + 1}` : `FASE ${i + 2}/${n}`;
    if (c.waveNo > 1) gs.sectorLabel = null;
    if (st.boss) {
      gs.bossWave = true;
      this._spawnBoss();
    } else {
      this._forcedSpecial = st.special || 'none';
      gs.countBoost = st.x || 1;
      super._spawnWave(st.d);
      this._forcedSpecial = null;
      // stream: reinforcements trickling in through the wave, one every `every` ms
      if (st.stream) {
        const every = st.every || 1100;
        const eliteP = this._eliteChance(st.d, st.special || null);
        for (let k = 0; k < st.stream; k++) {
          const type = this._pickGridEnemyType(st.d, false);
          const x = 40 + Math.random() * 400;
          gs.spawnQueue.push({ t: 2500 + k * every, make: () => new Enemy(type, x, -30, st.d, { elite: Math.random() < eliteP }) });
        }
        gs.waveTotal += st.stream;
      }
      this._assignCarriers();
    }
  }

  // Escorts: phantoms blink beside the player and fan shots straight through
  // the escorted ship, which made those missions a coin toss (bot 10/12 → 5/12)
  _rosterAllows(type) {
    if (type === 'phantom' && this.level.objective.type === 'escort') return false;
    return true;
  }

  _waveSpecial(wave) {
    if (this._forcedSpecial) return this._forcedSpecial === 'none' ? null : this._forcedSpecial;
    return super._waveSpecial(wave);
  }

  _pickBoss(wave) {
    const st = this.level.steps[this.gs.campaign.step] || {};
    const id = st.boss || 'classic';
    this.gs.lastBossId = id;
    if (/^mega\d$/.test(id) && typeof MEGA_BOSSES !== 'undefined') return new MEGA_BOSSES[+id.slice(4)](wave);
    if (id === 'festive_clock' && typeof BossMidnightClock !== 'undefined') return new BossMidnightClock(wave);
    if (/^cosmic\d$/.test(id) && typeof createCosmicBoss === 'function') {
      const b = createCosmicBoss(+id.slice(6)); b.scaleForWave(wave); b.showHealthBar = false; return b;
    }
    return new Boss(wave);
  }

  _ownWaves() { return false; }

  _advanceWave() {
    const gs = this.gs;
    const c = gs.campaign;
    if (c.done) return;
    let next = c.step + 1;
    if (next >= this.level.steps.length) {
      if (!this._isLooping()) { this._victory(); return; }
      next = this.level.loopFrom || 0;
    }
    this._runStep(next);
  }

  _onWaveCleared() {
    super._onWaveCleared();
    const gs = this.gs;
    const c = gs.campaign;
    if (c && !this._isLooping() && c.step >= this.level.steps.length - 1) {
      gs.waveComplete = false;
      this._victory();
    }
  }

  _killBoss() {
    super._killBoss();
    const gs = this.gs;
    gs.perkChoice = null; // no upgrades between campaign levels
    if (gs.campaign.step >= this.level.steps.length - 1 && !this._isLooping()) {
      gs.waveComplete = false;
      this._victory();
    }
  }

  // Ship parts: a couple of enemies per wave carry one (cyan marker)
  _assignCarriers() {
    const gs = this.gs;
    const obj = this.level.objective;
    if (obj.type !== 'parts') return;
    const onField = gs.pickups.filter(p => p.kind === 'part').length;
    let need = Math.min(1, obj.count - gs.campaign.parts - onField);
    const pool = gs.enemies.filter(e => !e.carrier && !ENEMY_PASSING_TYPES.has(e.type));
    while (need-- > 0 && pool.length) {
      const e = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
      e.carrier = true;
    }
  }

  _killEnemy(enemy, index) {
    const gs = this.gs;
    const before = gs.enemiesKilled;
    super._killEnemy(enemy, index);
    if (enemy.carrier && gs.enemiesKilled > before && !gs.campaign.done) {
      gs.pickups.push(new Pickup('part', enemy.x, enemy.y));
      gs.floaters.add(enemy.x, enemy.y - 16, 'PEZZO!', '#46f0ff', 7, 900);
    }
  }

  _onPartCollected(pk) {
    const gs = this.gs;
    const c = gs.campaign;
    if (c.done) return;
    c.parts++;
    const goal = this.level.objective.count;
    gs.floaters.add(pk.x, pk.y - 24, `PEZZO ${Math.min(c.parts, goal)}/${goal}`, '#46f0ff', 9, 1300);
    gs.particles.emit(pk.x, pk.y, 24, '#46f0ff', { speed: 4, decay: 0.03 });
    Sounds.powerup();
    if (c.parts >= goal) this._victory();
  }

  _onPartMissed() {
    const gs = this.gs;
    gs.campaign.partsLost++;
    gs.floaters.add(240, 640, 'PEZZO PERSO', '#ff6688', 7, 1000);
    // another carrier right away, so a lost part never stalls the level
    this._assignCarriers();
  }

  _update(dt, now) {
    super._update(dt, now);
    const gs = this.gs;
    if (!gs || gs.gameOver || !gs.campaign) return;
    const c = gs.campaign;
    const obj = this.level.objective;
    if (c.escort) this._updateEscort(dt);
    if (!c.done) {
      if (obj.type === 'kills' && gs.enemiesKilled >= obj.count) this._victory();
      else if (obj.type === 'survive' && gs.time >= obj.ms) this._victory();
      else if (obj.type === 'race') {
        const left = Math.ceil((obj.ms - gs.time) / 1000);
        // the last ten seconds tick
        if (left <= 10 && left > 0 && left !== c.lastTick) { c.lastTick = left; playTone(left <= 3 ? 1320 : 880, 'square', 0.05, 0.05); }
        if (gs.time >= obj.ms) {
          this._shake(8, 600);
          this._fail('MEZZANOTTE: TEMPO SCADUTO');
        }
      }
    } else if (!gs.gameOver) {
      c.victoryTimer -= dt;
      if (c.victoryTimer <= 0) {
        gs.victory = !c.failed;
        gs.gameOver = true;
        this._onGameOver();
      }
    }
  }

  _victory() {
    const gs = this.gs;
    const c = gs.campaign;
    if (c.done) return;
    c.done = true;
    c.timeMs = gs.time;
    c.victoryTimer = 2800;
    gs.halted = true;
    gs.waveComplete = false;
    gs.spawnQueue = [];
    for (const e of gs.enemies) {
      gs.explosions.push(new Explosion(e.x, e.y, 0.9, '#46f0ff'));
      gs.particles.emit(e.x, e.y, 10, '#9af6ff', { speed: 4, decay: 0.03 });
    }
    gs.enemies = [];
    if (gs.boss && gs.boss.hp > 0) gs.boss = null;
    for (const b of gs.bullets) if (b.owner === 'enemy') b.dead = true;
    const p = gs.player;
    p.shielded = true; p.shieldTimer = 6000; p.invulnTimer = 6000;
    gs.vacuum = true;
    gs.screenFlash = 0.5;
    Sounds.levelup();
  }

  _renderObjective(ctx, gs, now) {
    const c = gs.campaign;
    const obj = this.level.objective;
    // carriers: pulsing cyan brackets
    if (obj.type === 'parts') {
      const k = 0.6 + Math.sin(now * 0.01) * 0.4;
      ctx.save();
      ctx.strokeStyle = `rgba(70,240,255,${k})`;
      ctx.lineWidth = 1.5;
      for (const e of gs.enemies) {
        if (!e.carrier) continue;
        const r = Math.max(e.width || 30, e.height || 30) * 0.6 + 4;
        const s = r * 0.45;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.moveTo(e.x + sx * r, e.y + sy * (r - s)); ctx.lineTo(e.x + sx * r, e.y + sy * r); ctx.lineTo(e.x + sx * (r - s), e.y + sy * r);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    let text;
    if (obj.type === 'parts') text = `PEZZI ${Math.min(c.parts, obj.count)}/${obj.count}`;
    else if (obj.type === 'kills') text = `ABBATTUTI ${Math.min(gs.enemiesKilled, obj.count)}/${obj.count}`;
    else if (obj.type === 'survive') {
      const left = Math.max(0, Math.ceil((obj.ms - gs.time) / 1000));
      text = `RESISTI ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    } else if (obj.type === 'race') {
      const left = Math.max(0, Math.ceil((obj.ms - (c.done ? c.timeMs : gs.time)) / 1000));
      text = `MEZZANOTTE TRA ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    } else if (obj.type === 'escort') text = `PROTEGGI ${c.escort ? c.escort.name : 'LA SCORTA'}`;
    else if (obj.type === 'boss') text = gs.boss ? 'ABBATTI IL BOSS' : 'RAGGIUNGI IL BOSS';
    else text = 'SUPERA TUTTE LE FASI';
    // the race clock turns red in the last 30 s and pulses in the last 10
    let col = HUDC.silver;
    if (obj.type === 'race' && !c.done) {
      const left = (obj.ms - gs.time) / 1000;
      if (left <= 30) col = left <= 10 && Math.floor(now / 250) % 2 ? HUDC.gold : '#ffffff';
    }
    drawObjective(ctx, gs, text, col);

    if (c.done) {
      const total = c.failed ? 2200 : 2800;
      const k = Math.min(1, (total - c.victoryTimer) / 300);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(0,0,20,0.55)';
      ctx.fillRect(0, 280, 480, 110);
      ctx.textAlign = 'center';
      if (c.failed) {
        this._title(ctx, 'MISSIONE FALLITA', 240, 330, 30);
        ctx.font = gameFont(7);
        ctx.fillStyle = '#ffb0b0';
        ctx.fillText(c.failed, 240, 360);
      } else {
        this._title(ctx, 'MISSIONE COMPIUTA', 240, 330, 30);
        ctx.font = gameFont(7);
        ctx.fillStyle = '#9af6ff';
        ctx.fillText(this.level.title, 240, 360);
      }
      ctx.restore();
    }
  }

  _renderGameOver(ctx, gs) {
    ctx.save();
    this._veil(ctx, 0.75);
    ctx.restore();
  }

  async _onGameOver() {
    const gs = this.gs;
    if (this.surrenderBtn) { this.surrenderBtn.disabled = true; this.surrenderBtn.style.display = 'none'; }
    gs.player.overdrive = false;
    const c = gs.campaign;
    const escortHp = c.escort ? Math.ceil(c.escort.hp) : undefined;
    const result = { level: this.level, victory: !!gs.victory, timeMs: c.timeMs || gs.time, livesLost: Math.max(0, c.startLives - gs.player.lives), parts: c.parts, kills: gs.enemiesKilled, reason: c.failed, escort: c.escort ? escortHp / c.escort.maxHp : null };
    if (gs.victory && getToken()) {
      const runId = await this._runIdPromise;
      const res = await apiFetch('/game/campaign/complete', {
        method: 'POST',
        body: JSON.stringify({ levelId: this.level.id, runId, timeMs: Math.round(result.timeMs), livesLost: result.livesLost, kills: result.kills, parts: result.parts, escortHp })
      });
      if (res.success) result.server = res.data;
      else result.error = res.error || 'MISSIONE NON SALVATA';
    }
    CampaignUI.showResult(result);
  }
}

let campaignInstance = null;

// ── Screens ──────────────────────────────────────────────────────────────────
const CampaignUI = (() => {
  let data = null;
  let current = null;       // level being briefed / played
  let chIdx = null;         // chapter shown on the map
  let dialogTimer = null;

  const $ = id => document.getElementById(id);
  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const objectiveText = lv => {
    const obj = lv.objective;
    const lastBoss = (lv.steps || []).length && lv.steps[lv.steps.length - 1].boss;
    const text = {
      clear: 'Supera tutte le fasi della missione.',
      boss: 'Supera la scorta e abbatti il boss.',
      kills: `Abbatti ${obj.count} nemici.`,
      parts: `Recupera ${obj.count} pezzi di navicella dai nemici segnati in azzurro.`,
      survive: `Resisti per ${fmtTime((obj.ms || 0) / 1000)}.`,
      race: lastBoss ? `Raggiungi e abbatti il boss entro ${fmtTime((obj.ms || 0) / 1000)}. A mezzanotte la missione fallisce.`
        : `Supera tutte le fasi entro ${fmtTime((obj.ms || 0) / 1000)}. A mezzanotte la missione fallisce.`,
      escort: `Proteggi ${obj.name || 'la scorta'} fino alla fine: i proiettili nemici la colpiscono, fai da scudo. Se viene distrutta, la missione fallisce.`
    }[obj.type] || '';
    return lv.ship === 'mp01' ? `${text} Piloti il prototipo MP-01 di Bullone (arma potenziata).` : text;
  };
  const chapterOf = lv => data.chapters.findIndex(ch => ch.levels.some(l => l.id === lv.id));
  const openDate = iso => new Date(iso).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });
  // Text of the "chapter complete" window
  const CHAPTER_DONE = {
    1: ch2 => 'Il Confine regge. Ma la Voce ha promesso di tornare a mezzanotte...<br>' +
      (ch2 && ch2.open ? 'Il Capitolo 2 · MEZZANOTTE ti aspetta.' : `Il prossimo capitolo arriva il ${ch2 ? openDate(ch2.opensAt) : '28 dicembre'}.`),
    2: () => 'L\'Orologio si è fermato e il Vortice si richiude.<br>La Voce tace... per ora.'
  };
  const starsHtml = n => [1, 2, 3].map(i => `<span class="cmp-star${i <= n ? ' is-on' : ''}">[[star]]</span>`).join('');

  async function load() {
    const res = await apiFetch('/game/campaign');
    if (!res.success) throw new Error(res.error || 'Campagna non disponibile');
    data = res.data;
    return data;
  }

  async function open() {
    showScreen('campaign');
    const list = $('campaign-levels');
    list.innerHTML = '<div class="loading">CARICAMENTO…</div>';
    try { await load(); } catch (e) {
      list.innerHTML = `<div class="cmp-error">${escapeHtml(e.message)}</div>`;
      return;
    }
    // Show the chapter of the level just played, else the one the story is at
    if (current && chapterOf(current) >= 0) chIdx = chapterOf(current);
    else if (chIdx == null) {
      chIdx = 0;
      data.chapters.forEach((ch, i) => { if (ch.levels.some(l => l.unlocked)) chIdx = i; });
    }
    renderMap();
    renderTasks();
  }

  function setTab(tab) {
    for (const t of ['levels', 'tasks']) {
      $(`cmp-tab-${t}`).classList.toggle('hidden', t !== tab);
      $(`cmp-tab-btn-${t}`).classList.toggle('is-active', t === tab);
      $(`cmp-tab-btn-${t}`).setAttribute('aria-selected', t === tab ? 'true' : 'false');
    }
  }

  const taskGoal = t => ({
    parts: `Pezzi raccolti`, kills: `Nemici abbattuti`, wave: `Ondata raggiunta in una partita`,
    fury: `Boss sconfitti in FURIA`, boss: `${t.bossName || 'Boss'} abbattuto`
  }[t.type] || '');

  function renderTasks() {
    const box = $('campaign-tasks');
    box.innerHTML = '';
    let ready = false;
    for (const giver of Object.keys(data.tasks || {})) {
      const st = data.tasks[giver];
      const who = data.characters[giver];
      const card = document.createElement('div');
      const t = st.current;
      const done = t && t.progress >= t.target;
      if (st.unlocked && done) ready = true;
      card.className = 'cmp-task' + (st.unlocked ? '' : ' is-locked') + (done && st.unlocked ? ' is-ready' : '');
      let body;
      if (!st.unlocked) {
        body = `<div class="cmp-task-lock"><i class="pxi pxi-lock" aria-hidden="true"></i> Si sblocca completando la missione ${st.unlockAfter.n} · <span>${escapeHtml(st.unlockAfter.title)}</span></div>`;
      } else if (!t) {
        body = '<div class="cmp-task-title">TUTTI GLI INCARICHI COMPLETATI</div>';
      } else {
        const pct = Math.round(100 * t.progress / t.target);
        body = `
          <div class="cmp-task-step">INCARICO ${st.index + 1}/${st.total}</div>
          <div class="cmp-task-title">${escapeHtml(t.title)}</div>
          <p class="cmp-task-text">${escapeHtml(t.text)}</p>
          <div class="cmp-task-goal"><span>${escapeHtml(taskGoal(t))}</span><span>${t.progress}/${t.target}</span></div>
          <div class="cmp-task-bar"><i style="width:${pct}%"></i></div>
          <div class="cmp-task-rw">${t.rewards.map(r => `<div>${escapeHtml(r.description)}</div>`).join('')}</div>
          ${done ? '<button class="btn btn-primary cmp-task-claim">RISCUOTI</button>' : ''}`;
      }
      card.innerHTML = `
        <div class="cmp-task-head">
          <canvas class="cmp-face cmp-face--big" aria-hidden="true"></canvas>
          <div><div class="cmp-task-name" style="color:${who.color}">${escapeHtml(who.name)}</div><div class="cmp-dlg-role">${escapeHtml(who.role)}</div></div>
        </div>${body}`;
      drawPortrait(card.querySelector('canvas'), giver);
      const claim = card.querySelector('.cmp-task-claim');
      if (claim) claim.addEventListener('click', () => claimTask(giver, claim));
      box.appendChild(card);
    }
    $('cmp-tasks-dot').classList.toggle('hidden', !ready);
  }

  async function claimTask(giver, btn) {
    btn.disabled = true;
    const title = data.tasks[giver].current.title;
    const res = await apiFetch('/game/campaign/claim-task', { method: 'POST', body: JSON.stringify({ giver }) });
    if (!res.success) { btn.disabled = false; arcadeAlert(res.error || 'Errore'); return; }
    await dialog([[giver, res.data.done]]);
    $('cmp-reward-task').textContent = title;
    $('cmp-reward-list').innerHTML = res.data.rewards.map(r => `<div>${escapeHtml(r.description)}</div>`).join('');
    $('campaign-reward').classList.remove('hidden');
    if (typeof updateCurrency === 'function') updateCurrency();
    await load();
    renderMap();
    renderTasks();
  }

  function showChapter(i) {
    chIdx = Math.max(0, Math.min(data.chapters.length - 1, i));
    renderMap();
  }

  function renderMap() {
    chIdx = Math.max(0, Math.min(data.chapters.length - 1, chIdx || 0));
    const ch = data.chapters[chIdx];
    $('campaign-chapter').textContent = `CAPITOLO ${ch.id} · ${ch.title}`;
    $('cmp-ch-prev').disabled = chIdx === 0;
    $('cmp-ch-next').disabled = chIdx >= data.chapters.length - 1;
    const prev = data.chapters[chIdx - 1];
    let intro = ch.intro;
    let note = '';
    if (ch.open === false) note = `IN ARRIVO IL ${openDate(ch.opensAt).toUpperCase()}`;
    else if (prev && !ch.levels[0].unlocked) note = `COMPLETA IL CAPITOLO ${prev.id} PER INIZIARE`;
    $('campaign-intro').textContent = intro;
    $('campaign-intro').classList.toggle('hidden', !intro);
    $('cmp-ch-note').textContent = note;
    $('cmp-ch-note').classList.toggle('hidden', !note);
    const film = Cinema.sceneFor(ch.levels[0].id);
    $('cmp-film').classList.toggle('hidden', !film || !Cinema.seen(film));
    const totalStars = ch.levels.reduce((n, l) => n + l.stars, 0);
    $('campaign-stars').innerHTML = `[[star]] ${totalStars}/${ch.levels.length * 3}`;
    const list = $('campaign-levels');
    list.innerHTML = '';
    const nextId = (ch.levels.find(l => l.unlocked && !l.stars) || {}).id;
    ch.levels.forEach((lv, i) => {
      const who = data.characters[lv.giver];
      const btn = document.createElement('button');
      btn.className = 'cmp-node' + (lv.unlocked ? '' : ' is-locked') + (lv.id === nextId ? ' is-next' : '') + (lv.finale ? ' is-finale' : '') + (lv.stars ? ' is-done' : '');
      btn.disabled = !lv.unlocked;
      btn.innerHTML = `
        <span class="cmp-num">${i + 1}</span>
        <canvas class="cmp-face" aria-hidden="true"></canvas>
        <span class="cmp-body">
          <span class="cmp-title">${escapeHtml(lv.title)}</span>
          <span class="cmp-giver" style="color:${who.color}">${escapeHtml(who.name)}</span>
        </span>
        <span class="cmp-stars">${lv.unlocked ? starsHtml(lv.stars) : '<i class="pxi pxi-lock" aria-hidden="true"></i>'}</span>`;
      drawPortrait(btn.querySelector('canvas'), lv.giver);
      if (lv.unlocked) btn.addEventListener('click', () => brief(lv));
      list.appendChild(btn);
    });
  }

  function brief(lv) {
    current = lv;
    const who = data.characters[lv.giver];
    drawPortrait($('cmp-brief-face'), lv.giver);
    $('cmp-brief-giver').textContent = who.name;
    $('cmp-brief-giver').style.color = who.color;
    $('cmp-brief-title').textContent = lv.title;
    $('cmp-brief-objective').textContent = objectiveText(lv);
    $('cmp-brief-stars').innerHTML =
      `<div>${starsHtml(1)} Completa la missione</div>` +
      `<div>${starsHtml(2)} Senza perdere vite</div>` +
      `<div>${starsHtml(3)} Senza perdere vite, entro ${fmtTime(lv.par)}</div>`;
    const rw = list => list.map(r => `<div>${escapeHtml(r.description)}</div>`).join('');
    $('cmp-brief-rewards').innerHTML =
      `<div class="cmp-rw-head${lv.stars ? ' is-got' : ''}">PRIMA VITTORIA${lv.stars ? ' [[check]]' : ''}</div>${rw(lv.rewards.clear)}` +
      `<div class="cmp-rw-head${lv.stars >= 3 ? ' is-got' : ''}">3 STELLE${lv.stars >= 3 ? ' [[check]]' : ''}</div>${rw(lv.rewards.perfect)}`;
    $('campaign-brief').classList.remove('hidden');
  }

  // Dialogue: one line at a time, typed out; tap to finish the line or go on
  function dialog(lines) {
    return new Promise(resolve => {
      if (!lines || !lines.length) { resolve(); return; }
      const box = $('campaign-dialog');
      const face = $('cmp-dlg-face');
      const text = $('cmp-dlg-text');
      let i = -1, typed = 0, full = '', who = null;
      box.classList.remove('hidden');
      const tick = () => {
        if (typed < full.length) { typed = Math.min(full.length, typed + 2); text.textContent = full.slice(0, typed); }
        drawPortrait(face, who, performance.now(), typed < full.length);
      };
      const next = () => {
        if (typed < full.length) { typed = full.length; text.textContent = full; return; }
        i++;
        if (i >= lines.length) { finish(); return; }
        const [id, line] = lines[i];
        who = id;
        const ch = data.characters[id] || { name: id, role: '', color: '#fff' };
        drawPortrait(face, id, performance.now());
        $('cmp-dlg-name').textContent = ch.name;
        $('cmp-dlg-name').style.color = ch.color;
        $('cmp-dlg-role').textContent = ch.role;
        box.classList.toggle('is-voce', id === 'voce');
        full = tr(line); typed = 0; // whole text first, then typed out text.textContent = '';
        playTone(id === 'voce' ? 110 : 520, 'square', 0.03, 0.04);
      };
      const finish = () => {
        clearInterval(dialogTimer); dialogTimer = null;
        box.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKey);
        $('cmp-dlg-skip').removeEventListener('click', onSkip);
        box.classList.add('hidden');
        resolve();
      };
      const onClick = e => { if (e.target.closest('#cmp-dlg-skip')) return; next(); };
      const onKey = e => { if (e.key === 'Escape') { finish(); return; } if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); } };
      const onSkip = e => { e.stopPropagation(); finish(); };
      box.addEventListener('click', onClick);
      document.addEventListener('keydown', onKey);
      $('cmp-dlg-skip').addEventListener('click', onSkip);
      clearInterval(dialogTimer);
      dialogTimer = setInterval(tick, 30);
      next();
    });
  }

  async function loadout() {
    const res = await apiFetch('/game/profile');
    const owned = res.success ? (res.data.abilities || []) : [];
    const skin = res.success ? (res.data.equipped_skin || 'default') : 'default';
    return {
      slots: buildLoadoutSlots(owned), owned,
      boosts: getEquippedSkinBoosts(skin), color: SKINS[skin]?.color || null,
      trail: getEquippedSkinTrail(skin), stripes: getEquippedSkinStripes(skin), visual: getSkinVisual(skin)
    };
  }

  async function play(lv, withDialog = true) {
    $('campaign-brief').classList.add('hidden');
    $('campaign-result').classList.add('hidden');
    const scene = withDialog && Cinema.sceneFor(lv.id);
    if (scene && !Cinema.seen(scene)) { await Cinema.play(scene); Cinema.markSeen(scene); }
    if (withDialog) await dialog(lv.before);
    const lo = await loadout();
    if (!campaignInstance) campaignInstance = new CampaignGame();
    showScreen('game');
    Cinema.close();
    campaignInstance.startLevel(lv, lo);
  }

  function showResult(r) {
    const lv = r.level;
    const box = $('campaign-result');
    const won = r.victory && r.server;
    $('cmp-res-title').textContent = r.victory ? 'MISSIONE COMPIUTA' : 'MISSIONE FALLITA';
    box.classList.toggle('is-fail', !r.victory);
    $('cmp-res-level').textContent = lv.title;
    $('cmp-res-stars').innerHTML = won ? starsHtml(r.server.stars) : '';
    const rows = [];
    if (r.victory) {
      rows.push(`<div><span>TEMPO</span><span>${fmtTime(r.timeMs / 1000)}</span></div>`);
      rows.push(`<div><span>VITE PERSE</span><span>${r.livesLost}</span></div>`);
    } else {
      rows.push(`<div><span>ABBATTUTI</span><span>${r.kills}</span></div>`);
      if (lv.objective.type === 'parts') rows.push(`<div><span>PEZZI</span><span>${r.parts}/${lv.objective.count}</span></div>`);
    }
    if (r.escort != null) rows.push(`<div><span>${escapeHtml(lv.objective.name || 'SCORTA')}</span><span>${Math.round(r.escort * 100)}%</span></div>`);
    if (r.reason) rows.unshift(`<div class="cmp-res-reason">${escapeHtml(r.reason)}</div>`);
    if (won && r.server.rewards.length) rows.push('<div class="cmp-res-rw">' + r.server.rewards.map(x => `<div>${escapeHtml(x.description)}</div>`).join('') + '</div>');
    if (r.error) rows.push(`<div class="cmp-error">${escapeHtml(r.error)}</div>`);
    $('cmp-res-rows').innerHTML = rows.join('');
    // After a defeat the main button retries; after a win it moves the story on
    box.dataset.mode = r.victory ? 'win' : 'fail';
    $('cmp-res-continue').textContent = r.victory ? 'CONTINUA' : 'RIPROVA';
    $('cmp-res-retry').textContent = r.victory ? 'RIGIOCA' : 'TORNA ALLA MAPPA';
    $('cmp-res-retry').classList.toggle('hidden', !!won && r.server.stars >= 3);
    box.classList.remove('hidden');
    current = lv;
    current._lastResult = r;
    if (won && typeof updateCurrency === 'function') updateCurrency();
  }

  async function afterResult() {
    $('campaign-result').classList.add('hidden');
    const r = current && current._lastResult;
    if (campaignInstance) campaignInstance.stop();
    if (r && r.victory && r.server && r.server.firstClear) await dialog(current.after);
    await open();
    if (r && r.server && r.server.chapterComplete) {
      const i = chapterOf(current);
      const ch = data.chapters[i];
      $('cmp-done-title').textContent = `CAPITOLO ${ch.id} COMPLETATO`;
      $('cmp-done-text').innerHTML = (CHAPTER_DONE[ch.id] || (() => ''))(data.chapters[i + 1]);
      $('campaign-chapter-done').classList.remove('hidden');
    }
  }

  function init() {
    $('campaign-back').addEventListener('click', () => showMainMenu());
    $('cmp-brief-close').addEventListener('click', () => $('campaign-brief').classList.add('hidden'));
    $('cmp-brief-play').addEventListener('click', () => current && play(current));
    const fail = () => $('campaign-result').dataset.mode === 'fail';
    $('cmp-res-retry').addEventListener('click', () => { if (fail()) afterResult(); else if (current) play(current, false); });
    $('cmp-res-continue').addEventListener('click', () => { if (fail()) { if (current) play(current, false); } else afterResult(); });
    $('cmp-film').addEventListener('click', async () => { await Cinema.play(Cinema.sceneFor(data.chapters[chIdx].levels[0].id)); Cinema.close(); });
    $('campaign-chapter-done-close').addEventListener('click', () => $('campaign-chapter-done').classList.add('hidden'));
    $('cmp-reward-close').addEventListener('click', () => $('campaign-reward').classList.add('hidden'));
    for (const t of ['levels', 'tasks']) $(`cmp-tab-btn-${t}`).addEventListener('click', () => setTab(t));
    $('cmp-ch-prev').addEventListener('click', () => showChapter(chIdx - 1));
    $('cmp-ch-next').addEventListener('click', () => showChapter(chIdx + 1));
  }

  return { open, init, showResult, dialog, get data() { return data; } };
})();

window.openCampaign = () => CampaignUI.open();
document.addEventListener('DOMContentLoaded', () => CampaignUI.init());
