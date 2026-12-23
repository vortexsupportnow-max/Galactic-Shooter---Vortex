// ===== SFIDA DEL GIORNO =====
// One short run a day, the same for everyone (rules in lib/daily.js):
// 12 waves, two modifiers, a fixed loadout, and every wave laid out from the
// seed of the day. The first attempt is ranked; the others are practice.

// mulberry32, same as lib/daily.js
function dailyRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class DailyGame extends GalacticGame {
  // ch = GET /game/daily data; ranked = this is the attempt that counts
  startDaily(ch, ranked, look) {
    this.daily = ch;
    this.mods = new Set(ch.modifiers.map(m => m.id));
    this.ranked = ranked;
    const lvl = ch.loadoutLevel || 3;
    const slots = ch.loadout.map(id => (ABILITIES[id] ? { ...ABILITIES[id], level: lvl } : null));
    const owned = ch.loadout.map(id => ({ ability_id: id, level: lvl }));
    // The pilot's ship look, but no skin boosts: same odds for everyone
    const lo = look || {};
    this.start(slots, owned, null, lo.color || null, lo.trail || null, lo.stripes || null, lo.visual || null, {});
  }

  // The same numbers for everyone in the parts that shape the fight
  _seeded(salt, fn) {
    const real = Math.random;
    Math.random = dailyRng((this.daily.seed + salt * 7919) >>> 0);
    try { return fn(); } finally { Math.random = real; }
  }

  _initDaily() {
    const gs = this.gs;
    const p = gs.player;
    gs.daily = { done: false, cleared: false, endTimer: 0, bonus: 0, bossesDown: 0 };
    gs.bestScore = 0;
    if (this.mods.has('arsenal')) p.weaponLevel = Math.max(p.weaponLevel, 3);
    if (this.mods.has('glass')) { p.maxHp = Math.round(p.maxHp / 2); p.hp = p.maxHp; }
    if (this.mods.has('onelife')) p.lives = 1;
    if (this.mods.has('graze')) gs.grazeMult = 3;
    if (this.mods.has('swarm')) gs.countBoost = 1.4;
    if (this.mods.has('scrap')) {
      // P cores do nothing until the first boss is down
      const game = this;
      p.addCore = function () {
        if (!game.gs || !game.gs.daily || game.gs.daily.bossesDown === 0) return false;
        return Player.prototype.addCore.call(this);
      };
    }
    gs.sectorLabel = 'SFIDA DEL GIORNO';
  }

  _spawnWave(wave) {
    if (!this.gs.daily) this._initDaily();
    this._seeded(wave, () => super._spawnWave(wave));
    this._nameWave();
  }

  _spawnBoss() {
    this._seeded(100 + this.gs.wave, () => super._spawnBoss());
    this._nameWave();
  }

  _nameWave() {
    const gs = this.gs, n = this.daily.waves;
    gs.waveName = `WAVE ${gs.wave}/${n}`;
    gs.nextWaveName = `WAVE ${Math.min(gs.wave + 1, n)}/${n}`;
  }

  _eliteChance(wave, special) {
    const base = super._eliteChance(wave, special);
    return this.mods.has('elite') ? Math.min(0.6, base * 3) : base;
  }

  _scoreMult() {
    let m = super._scoreMult();
    if (this.mods.has('glass')) m *= 1.5;
    if (this.mods.has('onelife')) m *= 2;
    return m;
  }

  _addOD(amount) {
    if (this.mods.has('nood')) return;
    super._addOD(amount);
  }

  _killBoss() {
    const gs = this.gs;
    if (gs.daily) gs.daily.bossesDown++;
    this._seeded(200 + gs.wave, () => super._killBoss());
  }

  _onWaveCleared() {
    super._onWaveCleared();
    const gs = this.gs;
    if (gs.wave >= this.daily.waves && !gs.daily.done) {
      gs.waveComplete = false;
      gs.perkChoice = null;
      this._finishDaily(true);
    }
  }

  _advanceWave() {
    if (this.gs.daily && this.gs.daily.done) return;
    super._advanceWave();
  }

  _update(dt, now) {
    const gs = this.gs;
    super._update(dt, now);
    if (!this.gs || this.gs !== gs) return;
    // GRANDINE: every enemy bullet flies 25% faster
    if (this.mods.has('hail')) {
      for (const b of gs.bullets) {
        if (b.owner !== 'enemy' || b._hail) continue;
        b._hail = true; b.vx *= 1.25; b.vy *= 1.25;
      }
    }
    const d = gs.daily;
    if (d && d.done && !gs.gameOver) {
      d.endTimer -= dt;
      if (d.endTimer <= 0) { gs.gameOver = true; this._onGameOver(); }
    }
  }

  // Cleared all the waves: lives left are worth points, then the result
  _finishDaily(cleared) {
    const gs = this.gs;
    const d = gs.daily;
    d.done = true;
    d.cleared = cleared;
    d.endTimer = 2600;
    d.bonus = cleared ? gs.player.lives * 25000 : 0;
    gs.score += d.bonus;
    gs.halted = true;
    gs.spawnQueue = [];
    for (const e of gs.enemies) gs.explosions.push(new Explosion(e.x, e.y, 0.9, '#46f0ff'));
    gs.enemies = [];
    for (const b of gs.bullets) if (b.owner === 'enemy') b.dead = true;
    const p = gs.player;
    p.shielded = true; p.shieldTimer = 6000; p.invulnTimer = 6000;
    gs.vacuum = true;
    gs.screenFlash = 0.5;
    Sounds.levelup();
  }

  async _requestRunId(gs) {
    if (!this.ranked || !getToken()) return null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await apiFetch('/game/daily/start', { method: 'POST', body: '{}' });
      if (res.success && res.data) {
        if (!res.data.ranked) { if (this.gs === gs) gs.practice = true; return null; }
        return res.data.runId;
      }
      if (this.gs !== gs) return null;
      await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)));
    }
    return null;
  }

  _renderObjective(ctx, gs, now) {
    const d = gs.daily;
    if (!d) return;
    const text = `SFIDA · WAVE ${Math.min(gs.wave, this.daily.waves)}/${this.daily.waves}${this.ranked && !gs.practice ? '' : ' · PROVA'}`;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = gameFont(6);
    const y = gs.boss ? 62 : 54;
    const w = ctx.measureText(text).width + 22;
    ctx.fillStyle = 'rgba(3,4,16,0.75)';
    ctx.fillRect(240 - w / 2, y - 9, w, 13);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(text, 240, y);
    PixelIcons.draw(ctx, 'diamond', 240 - ctx.measureText(text).width / 2 - 8, y - 3, 9);
    ctx.restore();

    if (d.done) {
      const k = Math.min(1, (2600 - d.endTimer) / 300);
      ctx.save();
      ctx.globalAlpha = Math.max(0, k);
      ctx.fillStyle = 'rgba(0,0,20,0.55)';
      ctx.fillRect(0, 280, 480, 110);
      ctx.textAlign = 'center';
      this._glowText(ctx, 'SFIDA COMPLETATA', 240, 330, 16, '#ffd23f', 24);
      ctx.font = gameFont(7);
      ctx.fillStyle = '#9af6ff';
      ctx.fillText(`VITE RIMASTE +${formatNumber(d.bonus)}`, 240, 360);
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
    const result = {
      cleared: !!(gs.daily && gs.daily.cleared), score: gs.score, wave: Math.min(gs.wave, this.daily.waves),
      kills: gs.enemiesKilled, bonus: gs.daily ? gs.daily.bonus : 0, ranked: false
    };
    const runId = await this._runIdPromise;
    if (runId) {
      result.ranked = true;
      const res = await apiFetch('/game/daily/finish', {
        method: 'POST',
        body: JSON.stringify({ runId, score: Math.floor(gs.score), wave: result.wave, kills: gs.enemiesKilled })
      });
      if (res.success) result.server = res.data;
      else result.error = res.error || 'SFIDA NON SALVATA';
    }
    DailyUI.showResult(result);
  }
}

let dailyInstance = null;

// ── Screen ───────────────────────────────────────────────────────────────────
const DailyUI = (() => {
  let data = null;
  let tick = null;
  const $ = id => document.getElementById(id);
  const fmtLeft = ms => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  const dayLabel = day => new Date(`${day}T12:00:00Z`).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' }).toUpperCase();

  async function open() {
    showScreen('daily');
    $('daily-body').innerHTML = '<div class="loading">CARICAMENTO…</div>';
    const res = await apiFetch('/game/daily');
    if (!res.success) {
      $('daily-body').innerHTML = `<div class="cmp-error">${escapeHtml(res.error || 'Sfida non disponibile')}</div>`;
      return;
    }
    data = res.data;
    data.endsAt = Date.now() + (data.msLeft || 0);
    render();
  }

  function render() {
    const d = data;
    const me = d.me;
    const mods = d.modifiers.map(m => `<div class="dly-mod"><span class="dly-mod-name">${escapeHtml(m.name)}</span><span class="dly-mod-desc">${escapeHtml(m.desc)}</span></div>`).join('');
    const kit = d.loadout.map(id => {
      const a = ABILITIES[id];
      if (!a) return '';
      return `<div class="dly-kit-item"><img class="ability-icon-img" alt="" style="width:36px;height:36px" src="${GameAssets.abilityIconURL(id, a.rarity)}"><span>${escapeHtml(a.name.toUpperCase())}</span></div>`;
    }).join('');
    let status;
    const guest = typeof isGuest === 'function' && isGuest();
    if (guest && !me) status = '<div class="dly-status">DA OSPITE LA SFIDA È SOLO ALLENAMENTO<br><span class="arc-dim">Salva i progressi per entrare in classifica</span></div>';
    else if (!me) status = '<div class="dly-status is-ready">IL TUO TENTATIVO DI OGGI È DISPONIBILE<br><span class="arc-dim">Vale solo il primo: dopo puoi allenarti</span></div>';
    else if (me.finished) status = `<div class="dly-status is-done">OGGI: ${formatNumber(me.score)} PUNTI · ${me.rank}° SU ${me.total}</div>`;
    else status = '<div class="dly-status">TENTATIVO DI OGGI USATO (NON CONCLUSO)</div>';
    const board = d.board.length
      ? `<ol class="dly-board">${d.board.map(r => `<li class="${r.me ? 'is-me' : ''}"><span class="dly-rank">${r.rank}</span><span class="dly-nick" data-no-i18n>${escapeHtml(r.nickname)}</span><span class="dly-score">${formatNumber(r.score)}</span></li>`).join('')}</ol>`
      : '<div class="dly-empty">Nessun pilota ancora: il primo posto è libero.</div>';
    const prizes = d.prizes.length
      ? `<div class="dly-prize">${d.prizes.map(p => `<div>${dayLabel(p.day)}: ${p.rank}° SU ${p.total} [[arrowRight]] ${p.rewards.map(r => escapeHtml(r.description)).join(' + ')}</div>`).join('')}<button class="btn btn-primary" id="daily-claim">RITIRA PREMI</button></div>`
      : '';
    const rp = d.rankPrizes;
    $('daily-body').innerHTML = `
      <div class="cmp-kicker">${dayLabel(d.day)} · ${d.waves} WAVE</div>
      ${prizes}
      <div class="cmp-label">MODIFICATORI DI OGGI</div>
      <div class="dly-mods">${mods}</div>
      <div class="cmp-label">ARMAMENTO (UGUALE PER TUTTI · LV ${d.loadoutLevel})</div>
      <div class="dly-kit">${kit}</div>
      ${status}
      <button class="btn btn-primary" id="daily-play">${me || guest ? 'ALLENATI' : 'GIOCA LA SFIDA'}</button>
      ${me && me.finished ? `<button class="btn btn-cyan btn-small" id="daily-share">${pxi('share')} CONDIVIDI E SFIDA</button>` : ''}
      ${guest ? '<button class="btn btn-ghost btn-small" id="daily-guest-save">SALVA I PROGRESSI</button>' : ''}
      <div class="cmp-label">CLASSIFICA DI OGGI</div>
      ${board}
      <div class="dly-rules">
        <div>Partecipazione: ${d.participation.map(r => escapeHtml(r.description)).join(' + ')}</div>
        <div>1°: ${rp[0].rewards.join(' + ')}</div>
        <div>2°–3°: ${rp[1].rewards.join(' + ')}</div>
        <div>4°–10°: ${rp[2].rewards.join(' + ')}</div>
        <div>Premi di classifica da ritirare qui il giorno dopo (entro 7 giorni).</div>
        <div class="dly-next">NUOVA SFIDA TRA <span id="daily-left">--:--:--</span></div>
      </div>`;
    $('daily-play').addEventListener('click', () => play(!me && !guest));
    const share = $('daily-share');
    if (share) share.addEventListener('click', () => ShareUI.open({ from: 'daily', day: d.day, score: me.score, wave: me.wave, kills: 0, rank: me.rank, total: me.total }));
    const save = $('daily-guest-save');
    if (save) save.addEventListener('click', () => GuestUI.openSave());
    const claim = $('daily-claim');
    if (claim) claim.addEventListener('click', claimPrizes);
    clearInterval(tick);
    const upd = () => {
      const el = $('daily-left');
      if (!el) { clearInterval(tick); return; }
      const left = d.endsAt - Date.now();
      el.textContent = fmtLeft(left);
      if (left <= 0) { clearInterval(tick); if ($('screen-daily').classList.contains('active')) open(); }
    };
    upd();
    tick = setInterval(upd, 1000);
  }

  async function claimPrizes() {
    const btn = $('daily-claim');
    if (btn) btn.disabled = true;
    const res = await apiFetch('/game/daily/claim', { method: 'POST', body: '{}' });
    if (!res.success) { arcadeAlert(res.error || 'Premi non disponibili'); if (btn) btn.disabled = false; return; }
    const list = res.data.rewards.map(r => r.description).join('\n');
    if (list) arcadeAlert(`PREMI RITIRATI\n${list}`);
    if (typeof updateCurrency === 'function') updateCurrency();
    open();
  }

  async function look() {
    const res = await apiFetch('/game/profile');
    const skin = res.success ? (res.data.equipped_skin || 'default') : 'default';
    return { color: SKINS[skin]?.color || null, trail: getEquippedSkinTrail(skin), stripes: getEquippedSkinStripes(skin), visual: getSkinVisual(skin) };
  }

  async function play(ranked) {
    clearInterval(tick);
    $('daily-result').classList.add('hidden');
    if (ranked && !(await arcadeConfirm('Il primo tentativo è quello che conta per la classifica. Se esci a metà, il tentativo è perso. Pronto?', 'PARTI'))) return;
    const lk = await look();
    if (!dailyInstance) dailyInstance = new DailyGame();
    showScreen('game');
    dailyInstance.startDaily(data, ranked, lk);
  }

  function showResult(r) {
    $('dly-res-title').textContent = r.cleared ? 'SFIDA COMPLETATA' : 'GAME OVER';
    $('daily-result').classList.toggle('is-fail', !r.cleared);
    const rows = [
      `<div><span>PUNTEGGIO</span><span>${formatNumber(r.score)}</span></div>`,
      `<div><span>WAVE</span><span>${r.wave}/${data ? data.waves : 12}</span></div>`,
      `<div><span>ABBATTUTI</span><span>${r.kills}</span></div>`
    ];
    if (r.bonus) rows.push(`<div><span>BONUS VITE</span><span>+${formatNumber(r.bonus)}</span></div>`);
    if (r.server) {
      rows.push(`<div class="dly-res-rank">${r.server.rank}° SU ${r.server.total} OGGI</div>`);
      if (r.server.rewards.length) rows.push('<div class="cmp-res-rw">' + r.server.rewards.map(x => `<div>${escapeHtml(x.description)}</div>`).join('') + '</div>');
    } else if (!r.ranked) {
      rows.push('<div class="cmp-res-reason">PROVA: NON VALE PER LA CLASSIFICA</div>');
    }
    if (r.error) rows.push(`<div class="cmp-error">${escapeHtml(r.error)}</div>`);
    $('dly-res-rows').innerHTML = rows.join('');
    const share = $('dly-res-share');
    if (share) {
      share.classList.toggle('hidden', !r.server);
      share.onclick = () => ShareUI.open({ from: 'daily', day: data && data.day, score: Math.floor(r.score), wave: r.wave, kills: r.kills, rank: r.server && r.server.rank, total: r.server && r.server.total });
    }
    $('daily-result').classList.remove('hidden');
    if (r.server && typeof updateCurrency === 'function') updateCurrency();
  }

  function back() {
    $('daily-result').classList.add('hidden');
    if (dailyInstance) dailyInstance.stop();
    open();
  }

  function init() {
    $('daily-back').addEventListener('click', () => { clearInterval(tick); showMainMenu(); });
    $('dly-res-continue').addEventListener('click', back);
    $('dly-res-retry').addEventListener('click', () => { $('daily-result').classList.add('hidden'); if (dailyInstance) dailyInstance.stop(); play(false); });
  }

  return { open, init, showResult, get data() { return data; } };
})();

window.openDaily = () => DailyUI.open();
document.addEventListener('DOMContentLoaded', () => DailyUI.init());
