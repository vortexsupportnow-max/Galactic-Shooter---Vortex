// ===== RAID LUNARE =====
// The community boss of the week (rules in lib/raid.js). An attempt is a
// two-minute fight against the week's boss with the pilot's own loadout and
// aura: every hit counts towards one health bar shared by all players. When
// the boss's phase bar empties it comes back stronger (FASE 2, 3, ...), so
// the damage of a good attempt keeps growing until the time or the lives
// run out. Attempts are limited (3 a day): the server spends one at start.

const RAID_WAVE = 20;            // bullet speed, escorts and fury of a wave-20 boss
const RAID_PHASE_HP = 9000;      // phase 1 bar; ×1.25 each phase
const RAID_WEAPON_START = 4;

class RaidGame extends GalacticGame {
  // info = GET /game/raid data; runId = the attempt the server just opened
  startRaid(info, runId, slots, owned, skinBoosts, look) {
    this.raidInfo = info;
    this.raidRunId = runId;
    const lo = look || {};
    this.start(slots, owned, skinBoosts, lo.color || null, lo.trail || null, lo.stripes || null, lo.visual || null, {});
  }

  _requestRunId() { return Promise.resolve(this.raidRunId || null); }

  _initRaid() {
    const gs = this.gs;
    gs.raid = { timeLeft: this.raidInfo.attemptMs || 120000, dealt: 0, phase: 1, respawn: 0, done: false, endTimer: 0, saved: null };
    gs.wave = RAID_WAVE;
    gs.bossWave = true;
    gs.waveName = this.raidInfo.boss.name;
    gs.sectorLabel = 'RAID LUNARE';
    gs.player.weaponLevel = Math.max(gs.player.weaponLevel, RAID_WEAPON_START);
  }

  // The run opens straight on the boss
  _spawnWave() {
    if (!this.gs.raid) this._initRaid();
    this._spawnBoss();
  }

  _advanceWave() { /* one endless boss fight */ }

  _pickBoss(wave) {
    const gs = this.gs;
    const entry = this._bossRoster().find(r => r.id === this.raidInfo.boss.id);
    gs.lastBossId = entry ? entry.id : 'classic';
    return entry ? entry.make(wave) : new Boss(wave);
  }

  _bossHp() {
    const gs = this.gs;
    return Math.round(RAID_PHASE_HP * Math.pow(1.25, ((gs.raid && gs.raid.phase) || 1) - 1));
  }

  _spawnBoss() {
    super._spawnBoss();
    const gs = this.gs;
    // keep the bar the same size whatever the boss's own hpScale
    gs.boss.maxHp = gs.boss.hp = this._bossHp();
    gs.waveAnnounce = gs.raid.phase > 1 ? 1200 : 1800;
    gs.waveName = gs.raid.phase > 1 ? `FASE ${gs.raid.phase}` : this.raidInfo.boss.name;
  }

  raidDamage() {
    const gs = this.gs;
    if (!gs || !gs.raid) return 0;
    const b = gs.boss;
    const live = b ? Math.max(0, b.maxHp - Math.max(0, b.hp)) : 0;
    return Math.floor(gs.raid.dealt + live);
  }

  // A phase bar emptied: count it, blow it up, bring the boss back stronger
  _killBoss() {
    const gs = this.gs;
    const boss = gs.boss;
    if (!boss) return;
    gs.raid.dealt += boss.maxHp;
    gs.raid.phase++;
    const pts = 5000 * gs.raid.phase;
    gs.score += pts;
    gs.enemiesKilled++;
    gs.floaters.add(boss.x, boss.y, `FASE ${gs.raid.phase - 1} SUPERATA`, '#ff66dd', 10, 1600);
    for (let i = 0; i < 3; i++) gs.explosions.push(new Explosion(boss.x + (Math.random() - 0.5) * 80, boss.y + (Math.random() - 0.5) * 50, 1.6, i % 2 ? '#ff66dd' : '#ffaa33'));
    gs.explosions.push(new Explosion(boss.x, boss.y, 3.5, '#ff66dd'));
    gs.particles.emit(boss.x, boss.y, 90, '#ff88dd', { speed: 8, decay: 0.014 });
    gs.screenFlash = 0.6;
    Sounds.explosion(true);
    this._shake(12, 600);
    for (let i = 0; i < 3; i++) gs.pickups.push(new Pickup('core', boss.x + (Math.random() - 0.5) * 60, boss.y));
    gs.boosters.push(new Booster(240, 180, rollBooster()));
    for (const b of gs.bullets) if (b.owner === 'enemy') b.dead = true;
    gs.boss = null;
    gs.raid.respawn = 1600;
  }

  _update(dt, now) {
    const gs = this.gs;
    super._update(dt, now);
    if (!this.gs || this.gs !== gs || !gs.raid) return;
    const r = gs.raid;
    if (r.done) {
      r.endTimer -= dt;
      if (r.endTimer <= 0 && !gs.gameOver) { gs.gameOver = true; this._onGameOver(); }
      return;
    }
    if (!gs.boss && r.respawn > 0) {
      r.respawn -= dt;
      if (r.respawn <= 0) this._spawnBoss();
    }
    r.timeLeft -= dt;
    if (r.timeLeft <= 0) this._endRaid();
  }

  // Time is up: freeze the fight, show the damage, then the result
  _endRaid() {
    const gs = this.gs;
    const r = gs.raid;
    r.timeLeft = 0;
    r.final = this.raidDamage();
    r.done = true;
    r.endTimer = 2600;
    gs.halted = true;
    gs.spawnQueue = [];
    for (const e of gs.enemies) gs.explosions.push(new Explosion(e.x, e.y, 0.9, '#46f0ff'));
    gs.enemies = [];
    for (const b of gs.bullets) if (b.owner === 'enemy') b.dead = true;
    if (gs.boss) gs.boss.stunned = true;
    const p = gs.player;
    p.shielded = true; p.shieldTimer = 6000; p.invulnTimer = 6000;
    gs.screenFlash = 0.5;
    Sounds.levelup();
  }

  _renderObjective(ctx, gs) {
    const r = gs.raid;
    if (!r) return;
    const secs = Math.ceil(Math.max(0, r.timeLeft) / 1000);
    const t = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const dmg = r.final != null ? r.final : this.raidDamage();
    const text = `RAID · ${t} · DANNI ${formatNumber(dmg)}`;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = gameFont(6);
    const y = gs.boss ? 62 : 54;
    const w = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(3,4,16,0.75)';
    ctx.fillRect(240 - w / 2, y - 9, w, 13);
    ctx.fillStyle = secs <= 10 ? '#ff6688' : '#ff3fa4';
    ctx.fillText(text, 240, y);
    ctx.restore();

    if (r.done) {
      const k = Math.min(1, (2600 - r.endTimer) / 300);
      ctx.save();
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = 'rgba(0,0,20,0.55)';
      ctx.fillRect(0, 280, 480, 110);
      ctx.textAlign = 'center';
      this._glowText(ctx, 'TEMPO SCADUTO', 240, 330, 16, '#ff3fa4', 24);
      ctx.font = gameFont(7);
      ctx.fillStyle = '#9af6ff';
      ctx.fillText(`DANNI INFLITTI ${formatNumber(r.final)}`, 240, 360);
      ctx.restore();
    }
  }

  _renderGameOver(ctx) {
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#000011';
    ctx.fillRect(0, 0, 480, 700);
    ctx.restore();
  }

  async _onGameOver() {
    const gs = this.gs;
    if (!gs || gs.raid.saved) return;
    gs.raid.saved = true;
    if (this.surrenderBtn) { this.surrenderBtn.disabled = true; this.surrenderBtn.style.display = 'none'; }
    gs.player.overdrive = false;
    const damage = gs.raid.final != null ? gs.raid.final : this.raidDamage();
    const result = { damage, phase: gs.raid.phase, timeUp: gs.raid.done };
    if (this.raidRunId) {
      const res = await apiFetch('/game/raid/finish', { method: 'POST', body: JSON.stringify({ runId: this.raidRunId, damage }) });
      if (res.success) result.server = res.data;
      else result.error = res.error || 'TENTATIVO NON SALVATO';
    }
    RaidUI.showResult(result);
  }
}

let raidInstance = null;

// ── Screen ───────────────────────────────────────────────────────────────────
const RaidUI = (() => {
  let data = null;
  let tick = null;
  let busy = false;
  const $ = id => document.getElementById(id);
  const fmtLeft = ms => {
    const s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400);
    const hms = `${String(Math.floor(s / 3600) % 24).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    return d ? `${d}G ${String(Math.floor(s / 3600) % 24)}H` : hms;
  };
  const dots = (left, max) => Array.from({ length: max }, (_, i) => `<i class="raid-pip${i < left ? ' is-on' : ''}"></i>`).join('');
  const weekLabel = week => new Date(`${week}T12:00:00Z`).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' }).toUpperCase();

  async function fetchData() {
    const res = await apiFetch('/game/raid');
    if (!res.success) return null;
    res.data.endsAt = Date.now() + (res.data.msLeft || 0);
    return res.data;
  }

  async function open() {
    showScreen('raid');
    $('raid-body').innerHTML = '<div class="loading">CARICAMENTO…</div>';
    const d = await fetchData();
    if (!d) {
      $('raid-body').innerHTML = '<div class="cmp-error">Raid non disponibile. Riprova tra poco.</div>';
      return;
    }
    data = d;
    render();
  }

  // The boss portrait: one frame of the real boss drawn off screen
  function portrait(bossId) {
    const c = document.createElement('canvas');
    c.width = 480; c.height = 210;
    c.className = 'raid-portrait';
    try {
      const g = Object.create(GalacticGame.prototype);
      const entry = g._bossRoster.call({ gs: {} }).find(r => r.id === bossId);
      if (entry) {
        const boss = entry.make(RAID_WAVE);
        boss.x = 240; boss.y = 100; boss.arrived = true; boss.showHealthBar = false;
        boss.maxHp = boss.hp = 1000;
        const ctx = c.getContext('2d');
        if (typeof boss.draw === 'function') boss.draw(ctx, 1200);
      }
    } catch (e) { /* the name is enough */ }
    return c;
  }

  function render() {
    const d = data;
    const pct = d.hp ? Math.min(100, (d.damage / d.hp) * 100) : 0;
    const prizes = d.prizes.length
      ? `<div class="dly-prize">${d.prizes.map(p => `<div>SETTIMANA DEL ${weekLabel(p.week)}: BOSS ABBATTUTO${p.rank ? ` · ${p.rank}°` : ''} [[arrowRight]] ${p.rewards.map(r => escapeHtml(r.description)).join(' + ')}</div>`).join('')}<button class="btn btn-primary" id="raid-claim">RITIRA PREMI</button></div>`
      : '';
    const board = d.board.length
      ? `<ol class="dly-board">${d.board.map(r => `<li class="${r.me ? 'is-me' : ''}"><span class="dly-rank">${r.rank}</span><span class="dly-nick" data-no-i18n>${escapeHtml(r.nickname)}</span><span class="dly-score">${formatNumber(r.damage)}</span></li>`).join('')}</ol>`
      : '<div class="dly-empty">Nessun colpo ancora: il primo danno è tuo.</div>';
    const canPlay = d.attemptsLeft > 0;
    $('raid-body').innerHTML = `
      <div class="cmp-kicker">SETTIMANA DAL ${weekLabel(d.week)} · FINISCE TRA <span id="raid-left">--</span></div>
      ${prizes}
      <div class="raid-boss">
        <div class="raid-portrait-wrap" id="raid-portrait"></div>
        <div class="raid-name">${escapeHtml(d.boss.name)}</div>
        <div class="raid-bar${d.defeated ? ' is-down' : ''}"><i style="width:${(100 - pct).toFixed(2)}%"></i></div>
        <div class="raid-bar-row"><span>${d.defeated ? 'ABBATTUTO!' : `VITA ${formatNumber(Math.max(0, d.hp - d.damage))} / ${formatNumber(d.hp)}`}</span><span>${pct.toFixed(1)}%</span></div>
        <div class="arc-dim raid-fighters">${d.fighters} PILOTI IN CAMPO · DANNI DI TUTTI SU UNA SOLA BARRA</div>
      </div>
      <div class="raid-me">
        <div><span>I TUOI DANNI</span><b>${formatNumber(d.me.damage)}</b></div>
        <div><span>POSTO</span><b>${d.me.rank ? `${d.me.rank}°` : '-'}</b></div>
        <div><span>TENTATIVI OGGI</span><b class="raid-pips">${dots(d.attemptsLeft, d.attemptsPerDay)}</b></div>
      </div>
      <button class="btn btn-primary" id="raid-play" ${canPlay ? '' : 'disabled'}>${canPlay ? `${pxi('play')} ATTACCA · ${d.attemptsLeft}/${d.attemptsPerDay}` : 'TENTATIVI FINITI: TORNA DOMANI'}</button>
      <div class="cmp-label">PIÙ DANNI QUESTA SETTIMANA</div>
      ${board}
      <div class="dly-rules">
        <div>${d.attemptsPerDay} tentativi al giorno, da 2 minuti l'uno, con le tue abilità e la tua aura. Un tentativo iniziato conta anche se lo abbandoni.</div>
        <div>Se il boss cade entro domenica: <b>${escapeHtml(d.rewards.hit)}</b> a tutti quelli che l'hanno colpito, <b>${escapeHtml(d.rewards.top)}</b> ai primi 10, <b>${escapeHtml(d.rewards.mvp)}</b> al primo.</div>
        <div>La vita del boss dipende da quanti piloti sono attivi. Premi da ritirare qui dal lunedì dopo.</div>
      </div>`;
    $('raid-portrait').appendChild(portrait(d.boss.id));
    $('raid-play').addEventListener('click', play);
    const claim = $('raid-claim');
    if (claim) claim.addEventListener('click', claimPrizes);
    clearInterval(tick);
    const upd = () => {
      const el = $('raid-left');
      if (!el) { clearInterval(tick); return; }
      const left = d.endsAt - Date.now();
      el.textContent = fmtLeft(left);
      if (left <= 0) { clearInterval(tick); if ($('screen-raid').classList.contains('active')) open(); }
    };
    upd();
    tick = setInterval(upd, 1000);
  }

  async function claimPrizes() {
    const btn = $('raid-claim');
    if (btn) btn.disabled = true;
    const res = await apiFetch('/game/raid/claim', { method: 'POST', body: '{}' });
    if (!res.success) { arcadeAlert(res.error || 'Premi non disponibili'); if (btn) btn.disabled = false; return; }
    const list = res.data.rewards.map(r => r.description).join('\n');
    if (list) arcadeAlert(`PREMI RITIRATI\n${list}`);
    if (typeof updateCurrency === 'function') updateCurrency();
    open();
  }

  async function play() {
    if (busy) return;
    busy = true;
    try {
      if (!(await arcadeConfirm(`Usi 1 dei ${data.attemptsPerDay} tentativi di oggi: 2 minuti contro ${data.boss.name}. Se esci a metà il tentativo è perso. Pronto?`, 'ATTACCA'))) return;
      const start = await apiFetch('/game/raid/start', { method: 'POST', body: '{}' });
      if (!start.success) { arcadeAlert(start.error || 'Raid non disponibile'); open(); return; }
      data.attemptMs = start.data.attemptMs || data.attemptMs;
      data.attemptsLeft = start.data.attemptsLeft;
      const res = await apiFetch('/game/profile');
      const owned = res.success ? (res.data.abilities || []) : [];
      const skin = res.success ? (res.data.equipped_skin || 'default') : 'default';
      const look = { color: SKINS[skin]?.color || null, trail: getEquippedSkinTrail(skin), stripes: getEquippedSkinStripes(skin), visual: getSkinVisual(skin) };
      clearInterval(tick);
      $('raid-result').classList.add('hidden');
      if (!raidInstance) raidInstance = new RaidGame();
      showScreen('game');
      raidInstance.startRaid(data, start.data.runId, buildLoadoutSlots(owned), owned, getEquippedSkinBoosts(skin), look);
    } finally {
      busy = false;
    }
  }

  function showResult(r) {
    $('raid-res-title').textContent = r.server && r.server.defeated ? 'BOSS ABBATTUTO!' : r.timeUp ? 'TEMPO SCADUTO' : 'NAVE DISTRUTTA';
    const rows = [
      `<div><span>DANNI INFLITTI</span><span>${formatNumber(r.damage)}</span></div>`,
      `<div><span>FASI SUPERATE</span><span>${Math.max(0, r.phase - 1)}</span></div>`
    ];
    if (r.server) {
      rows.push(`<div><span>I TUOI DANNI (SETT.)</span><span>${formatNumber(r.server.myDamage)}</span></div>`);
      if (r.server.hp) rows.push(`<div><span>BOSS DELLA COMUNITÀ</span><span>${Math.min(100, (r.server.communityDamage / r.server.hp) * 100).toFixed(1)}%</span></div>`);
      if (r.server.rank) rows.push(`<div class="dly-res-rank">${r.server.rank}° PER DANNI</div>`);
      rows.push(`<div class="cmp-res-reason">TENTATIVI RIMASTI OGGI: ${r.server.attemptsLeft}</div>`);
    }
    if (r.error) rows.push(`<div class="cmp-error">${escapeHtml(r.error)}</div>`);
    $('raid-res-rows').innerHTML = rows.join('');
    $('raid-res-share').classList.toggle('hidden', !r.server);
    $('raid-res-share').onclick = () => ShareUI.open({
      from: 'raid', damage: r.damage, boss: data ? data.boss.name : null,
      week: r.server ? r.server.myDamage : r.damage, rank: r.server ? r.server.rank : null,
      attempt: data ? data.attemptsPerDay - (r.server ? r.server.attemptsLeft : 0) : 1, attempts: data ? data.attemptsPerDay : 3
    });
    $('raid-result').classList.remove('hidden');
  }

  function back() {
    $('raid-result').classList.add('hidden');
    if (raidInstance) raidInstance.stop();
    open();
  }

  // BASE tile: how far the community got
  async function refreshTile() {
    const sub = $('base-raid-sub');
    if (!sub) return;
    const d = await fetchData();
    if (!d) return;
    const pct = d.hp ? Math.min(100, (d.damage / d.hp) * 100) : 0;
    sub.innerHTML = d.defeated ? `${pxi('check')} ABBATTUTO` : `${pct.toFixed(0)}% · ${d.attemptsLeft}/${d.attemptsPerDay} OGGI`;
    $('btn-base-raid')?.classList.toggle('is-ready', d.attemptsLeft > 0 && !d.defeated);
    const name = $('base-raid-boss');
    if (name) name.textContent = d.boss.name;
  }

  function init() {
    if (!$('screen-raid')) return;
    $('raid-back').addEventListener('click', () => { clearInterval(tick); showMainMenu(); });
    $('raid-res-continue').addEventListener('click', back);
    $('btn-base-raid')?.addEventListener('click', open);
  }

  return { open, init, showResult, refreshTile };
})();

window.openRaid = () => RaidUI.open();
document.addEventListener('DOMContentLoaded', () => RaidUI.init());
