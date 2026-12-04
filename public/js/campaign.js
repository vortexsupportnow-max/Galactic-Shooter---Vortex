// ===== CAMPAIGN: LUNAR MISSION =====
// Hand-made levels on the normal engine. The level data (steps, objective,
// dialogue, rewards) comes from the server (lib/campaign.js via
// GET /game/campaign); this file plays it and draws the campaign screens:
// the chapter map, the briefing, the dialogue box and the result window.

// ── Portraits ────────────────────────────────────────────────────────────────
// Drawn at 32×32 with plain rectangles and scaled up with crisp pixels.
const PORTRAIT_SIZE = 32;

function drawPortrait(canvas, who, t = 0) {
  canvas.width = PORTRAIT_SIZE; canvas.height = PORTRAIT_SIZE;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  const px = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  const bg = { irina: '#06243a', bullone: '#2e2006', kira: '#2a0626', voce: '#160204', pilota: '#0b0e2e' }[who] || '#0b0e2e';
  px(0, 0, 32, 32, bg);
  for (let y = 0; y < 32; y += 2) px(0, y, 32, 1, 'rgba(255,255,255,0.04)');

  if (who === 'voce') {
    // No face: a silhouette in static, one red eye
    for (let i = 0; i < 70; i++) {
      const x = (Math.random() * 32) | 0, y = (Math.random() * 32) | 0;
      px(x, y, 1, 1, Math.random() < 0.5 ? '#3a0a0e' : '#1c0507');
    }
    px(9, 6, 14, 14, '#050102'); px(7, 10, 18, 8, '#050102'); px(5, 22, 22, 10, '#050102'); px(3, 26, 26, 6, '#050102');
    const glow = 0.6 + Math.sin(t * 0.008) * 0.4;
    px(13, 12, 6, 3, `rgba(255,40,40,${0.35 * glow})`);
    px(14, 12, 4, 2, '#ff2a2a');
    px(15, 12, 2, 1, '#ffd0d0');
    const gy = (t * 0.05 | 0) % 32;
    px(0, gy, 32, 1, 'rgba(255,60,60,0.35)');
    return;
  }

  const skin = { irina: '#e9b48f', bullone: '#c98a62', kira: '#d9a6a0', pilota: '#e9b48f' }[who];
  const shade = { irina: '#c48a68', bullone: '#9c6444', kira: '#b07c78', pilota: '#c48a68' }[who];

  // shoulders + neck
  const suit = { irina: '#1d3f8a', bullone: '#c9661a', kira: '#2a1640', pilota: '#3a4278' }[who];
  const suitHi = { irina: '#3a6ad8', bullone: '#f08a2a', kira: '#4a2a6a', pilota: '#5a64a8' }[who];
  px(4, 25, 24, 7, suit); px(6, 24, 20, 2, suit); px(6, 25, 20, 1, suitHi);
  px(13, 21, 6, 4, shade);
  // head
  px(10, 8, 12, 13, skin); px(9, 10, 14, 9, skin); px(11, 20, 10, 2, shade);
  // eyes + mouth
  px(12, 13, 2, 2, '#1a1020'); px(18, 13, 2, 2, '#1a1020');
  px(12, 13, 1, 1, '#ffffff'); px(18, 13, 1, 1, '#ffffff');
  px(14, 18, 4, 1, shade);

  if (who === 'irina') {
    // silver bob, cyan earpiece band, gold epaulettes and collar pin
    px(9, 5, 14, 4, '#d6dcef'); px(8, 7, 3, 12, '#d6dcef'); px(21, 7, 3, 12, '#d6dcef'); px(10, 4, 12, 2, '#f4f6ff');
    px(11, 8, 10, 2, '#d6dcef'); px(9, 6, 2, 2, '#aab3cf');
    px(11, 12, 10, 1, '#46f0ff'); px(21, 12, 2, 5, '#46f0ff');
    px(4, 25, 6, 2, '#ffd23f'); px(22, 25, 6, 2, '#ffd23f'); px(15, 27, 2, 2, '#ffd23f');
    px(12, 12, 1, 1, '#46f0ff'); px(14, 16, 4, 1, shade);
  } else if (who === 'bullone') {
    // bald, goggles on the forehead, big beard, a wrench on the shoulder
    px(10, 7, 12, 2, skin); px(11, 6, 10, 1, shade);
    px(10, 9, 12, 2, '#3a2a1a'); px(11, 9, 4, 2, '#ffd23f'); px(17, 9, 4, 2, '#ffd23f'); px(12, 9, 2, 1, '#fff6c8'); px(18, 9, 2, 1, '#fff6c8');
    px(9, 16, 14, 6, '#7a4a22'); px(10, 22, 12, 2, '#7a4a22'); px(12, 17, 8, 1, '#5a3416');
    px(13, 16, 6, 1, '#7a4a22');
    px(24, 18, 2, 8, '#aab3cf'); px(23, 17, 4, 2, '#aab3cf'); px(23, 16, 1, 1, '#aab3cf'); px(26, 16, 1, 1, '#aab3cf');
    px(8, 26, 3, 3, '#3a2a1a'); px(21, 26, 3, 3, '#3a2a1a');
  } else if (who === 'kira') {
    // hood, pink fringe, mask over the mouth, scar
    px(7, 4, 18, 5, '#1a0c2a'); px(6, 7, 4, 16, '#1a0c2a'); px(22, 7, 4, 16, '#1a0c2a'); px(8, 3, 16, 2, '#2a1640');
    px(10, 8, 8, 3, '#ff6ad5'); px(10, 11, 3, 2, '#ff6ad5'); px(17, 8, 3, 1, '#c23a9e');
    px(10, 16, 12, 5, '#120818'); px(10, 16, 12, 1, '#2a1640');
    px(20, 11, 1, 4, '#c23a9e');
    px(12, 13, 2, 1, '#ff6ad5'); px(18, 13, 2, 1, '#ff6ad5');
    px(15, 26, 2, 4, '#ff6ad5');
  } else {
    // the player: helmet with a cyan visor
    px(8, 5, 16, 6, '#c8cfe8'); px(7, 9, 3, 12, '#c8cfe8'); px(22, 9, 3, 12, '#c8cfe8');
    px(9, 11, 14, 5, '#46f0ff'); px(10, 12, 5, 1, '#e8fdff');
  }
}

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
    gs.campaign = {
      level: lv, step: -1, waveNo: 0, parts: 0, partsLost: 0,
      startLives: gs.player.lives, done: false, victoryTimer: 0, timeMs: 0
    };
    gs.bestScore = 0;
    gs.perks = {};
    this.background.setSector(lv.sector || 0, true);
    gs.sectorLabel = lv.title;
  }

  _isLooping() {
    const t = this.level.objective.type;
    return t === 'kills' || t === 'parts' || t === 'survive';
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

  _waveSpecial(wave) {
    if (this._forcedSpecial) return this._forcedSpecial === 'none' ? null : this._forcedSpecial;
    return super._waveSpecial(wave);
  }

  _pickBoss(wave) {
    const st = this.level.steps[this.gs.campaign.step] || {};
    const id = st.boss || 'classic';
    this.gs.lastBossId = id;
    if (/^mega\d$/.test(id) && typeof MEGA_BOSSES !== 'undefined') return new MEGA_BOSSES[+id.slice(4)](wave);
    if (/^cosmic\d$/.test(id) && typeof createCosmicBoss === 'function') {
      const b = createCosmicBoss(+id.slice(6)); b.scaleForWave(wave); b.showHealthBar = false; return b;
    }
    return new Boss(wave);
  }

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
    if (!c.done) {
      if (obj.type === 'kills' && gs.enemiesKilled >= obj.count) this._victory();
      else if (obj.type === 'survive' && gs.time >= obj.ms) this._victory();
    } else {
      c.victoryTimer -= dt;
      if (c.victoryTimer <= 0) {
        gs.victory = true;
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
    } else if (obj.type === 'boss') text = gs.boss ? 'ABBATTI IL BOSS' : 'RAGGIUNGI IL BOSS';
    else text = 'SUPERA TUTTE LE FASI';
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = gameFont(6);
    const y = gs.boss ? 62 : 54;
    const w = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(3,4,16,0.75)';
    ctx.fillRect(240 - w / 2, y - 9, w, 13);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('◆ ' + text, 240, y);
    ctx.restore();

    if (c.done) {
      const k = Math.min(1, (2800 - c.victoryTimer) / 300);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.fillStyle = 'rgba(0,0,20,0.55)';
      ctx.fillRect(0, 280, 480, 110);
      ctx.textAlign = 'center';
      this._glowText(ctx, 'MISSIONE COMPIUTA', 240, 330, 16, '#ffd23f', 24);
      ctx.font = gameFont(7);
      ctx.fillStyle = '#9af6ff';
      ctx.fillText(this.level.title, 240, 360);
      ctx.restore();
    }
  }

  _renderGameOver(ctx, gs) {
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, 480, 700);
    ctx.restore();
  }

  async _onGameOver() {
    const gs = this.gs;
    if (this.surrenderBtn) { this.surrenderBtn.disabled = true; this.surrenderBtn.style.display = 'none'; }
    gs.player.overdrive = false;
    const c = gs.campaign;
    const result = { level: this.level, victory: !!gs.victory, timeMs: c.timeMs || gs.time, livesLost: Math.max(0, c.startLives - gs.player.lives), parts: c.parts, kills: gs.enemiesKilled };
    if (gs.victory && getToken()) {
      const runId = await this._runIdPromise;
      const res = await apiFetch('/game/campaign/complete', {
        method: 'POST',
        body: JSON.stringify({ levelId: this.level.id, runId, timeMs: Math.round(result.timeMs), livesLost: result.livesLost, kills: result.kills, parts: result.parts })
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
  let dialogTimer = null;

  const $ = id => document.getElementById(id);
  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const objectiveText = obj => ({
    clear: 'Supera tutte le fasi della missione.',
    boss: 'Supera la scorta e abbatti il boss.',
    kills: `Abbatti ${obj.count} nemici.`,
    parts: `Recupera ${obj.count} pezzi di navicella dai nemici segnati in azzurro.`,
    survive: `Resisti per ${fmtTime((obj.ms || 0) / 1000)}.`
  }[obj.type] || '');
  const starsHtml = n => [1, 2, 3].map(i => `<span class="cmp-star${i <= n ? ' is-on' : ''}">★</span>`).join('');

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
    renderMap();
  }

  function renderMap() {
    const ch = data.chapters[0];
    $('campaign-chapter').textContent = `CAPITOLO ${ch.id} · ${ch.title}`;
    $('campaign-intro').textContent = ch.intro;
    const totalStars = ch.levels.reduce((n, l) => n + l.stars, 0);
    $('campaign-stars').innerHTML = `★ ${totalStars}/${ch.levels.length * 3}`;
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
        <span class="cmp-stars">${lv.unlocked ? starsHtml(lv.stars) : '<svg class="i" aria-hidden="true"><use href="#i-lock"/></svg>'}</span>`;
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
    $('cmp-brief-objective').textContent = objectiveText(lv.objective);
    $('cmp-brief-stars').innerHTML =
      `<div>${starsHtml(1)} Completa la missione</div>` +
      `<div>${starsHtml(2)} Senza perdere vite</div>` +
      `<div>${starsHtml(3)} Senza perdere vite, entro ${fmtTime(lv.par)}</div>`;
    const rw = list => list.map(r => `<div>${escapeHtml(r.description)}</div>`).join('');
    $('cmp-brief-rewards').innerHTML =
      `<div class="cmp-rw-head${lv.stars ? ' is-got' : ''}">PRIMA VITTORIA${lv.stars ? ' ✓' : ''}</div>${rw(lv.rewards.clear)}` +
      `<div class="cmp-rw-head${lv.stars >= 3 ? ' is-got' : ''}">3 STELLE${lv.stars >= 3 ? ' ✓' : ''}</div>${rw(lv.rewards.perfect)}`;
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
        if (who === 'voce') drawPortrait(face, 'voce', performance.now());
        if (typed < full.length) { typed = Math.min(full.length, typed + 2); text.textContent = full.slice(0, typed); }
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
        full = line; typed = 0; text.textContent = '';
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
    if (withDialog) await dialog(lv.before);
    const lo = await loadout();
    if (!campaignInstance) campaignInstance = new CampaignGame();
    showScreen('game');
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
    $('campaign-chapter-done-close').addEventListener('click', () => $('campaign-chapter-done').classList.add('hidden'));
  }

  return { open, init, showResult, dialog, get data() { return data; } };
})();

window.openCampaign = () => CampaignUI.open();
document.addEventListener('DOMContentLoaded', () => CampaignUI.init());
