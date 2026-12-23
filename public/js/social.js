// ===== SOCIAL: share card, "batti il mio record" links, guest save =====
// - ShareCard draws a 1080x1350 result card (score, nickname, mode, ship).
// - ShareUI shows it with CONDIVIDI / COPIA LINK / SALVA. Classic and daily
//   results carry a challenge link (/?sfida=<code>, routes/social.js).
// - ChallengeUI is the screen of a challenge: who sent it, the score to beat,
//   everyone who tried; GIOCA starts a classic run with the target on screen,
//   or replays that day's seeded Sfida del giorno (ChallengeGame).
// - GameOverActions puts CONDIVIDI / SALVA I PROGRESSI under the classic
//   GAME OVER, which is drawn on the canvas.

const SITE_URL = 'https://playlunabit.com';

function siteBase() {
  const real = /^https?:$/.test(location.protocol) && !window.SANDBOX && !/sandbox/.test(location.pathname);
  return real ? location.origin : SITE_URL;
}
function challengeLink(code) { return `${siteBase()}/?sfida=${encodeURIComponent(code)}`; }
const thousandsIt = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, I18N.lang === 'it' ? '.' : ',');
const itDay = day => new Date(`${day}T12:00:00Z`).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' }).toUpperCase();

// ── The card ─────────────────────────────────────────────────────────────────
const ShareCard = (() => {
  const W = 1080, H = 1350, K = 3;                       // the scene is pixel art, three card pixels each
  const TITLE = '"Sofia Sans Extra Condensed", Impact, sans-serif', BODY = 'B612, Verdana, sans-serif';
  const INK = '#0c1638', BONE = '#f3ecdf', ASH = '#a9c0d8', BRASS = '#ffc24d', STEPS = ['#f3ecdf', '#93d9d0', '#55b3c4'];

  // One line of type, shrunk until it fits
  function text(ctx, str, x, y, size, color, { font = TITLE, weight = 800, align = 'left', maxW = W - 120 } = {}) {
    let s = size;
    const set = () => { ctx.font = `${weight} ${s}px ${font}`; };
    for (set(); s > 14 && ctx.measureText(str).width > maxW; set()) s -= 2;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    return ctx.measureText(str).width;
  }

  // The home seen from the ground: the Earth rising over the Moon, the pilot's ship above it
  function scene(ctx, skin) {
    ctx.save();
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.imageSmoothingEnabled = false;
    if (typeof SPACE !== 'undefined') SPACE.clouds(ctx, 0, 0, W / K, H / K, 430);
    else { ctx.fillStyle = INK; ctx.fillRect(0, 0, W / K, H / K); }
    for (let i = 0; i < 90; i++) { ctx.fillStyle = i % 9 ? '#6f8ab8' : '#e4f0f6'; ctx.fillRect((i * 7919) % 360, (i * 6007) % 300, 1, 1); }
    if (typeof SpriteBook !== 'undefined') {
      SpriteBook.draw(ctx, 'bigEarth', 0, 398, 330);
      SpriteBook.draw(ctx, 'ground', 0, 300, 400);
    }
    if (typeof ShipRenderer !== 'undefined') {
      ctx.setTransform(K * 2, 0, 0, K * 2, 0, 0);
      ShipRenderer.draw(ctx, 134, 62, typeof getSkinVisual === 'function' ? getSkinVisual(skin || 'default') : null, { time: 1200, thrust: 1.4 });
    }
    ctx.restore();
  }

  function wordmark(ctx, x, y, w) {
    const mark = document.querySelector('svg.mark');
    if (!mark || typeof Path2D === 'undefined') { text(ctx, 'LUNABIT', x, y + 100, 130, BONE); return; }
    ctx.save();
    ctx.translate(x, y); ctx.scale(w / 508, w / 508);
    ctx.fillStyle = BONE;
    mark.querySelectorAll('path').forEach(el => {
      ctx.save();
      const m = el.getCTM && el.transform.baseVal.consolidate();
      if (m) ctx.transform(m.matrix.a, m.matrix.b, m.matrix.c, m.matrix.d, m.matrix.e, m.matrix.f);
      ctx.fill(new Path2D(el.getAttribute('d')), 'evenodd');
      ctx.restore();
    });
    ctx.restore();
  }

  // o: { mode, sub, nickname, big, bigLabel, stats:[[k,v]], rank, call, code, skin }
  async function render(o) {
    try { await Promise.all([document.fonts.load(`800 40px ${TITLE}`), document.fonts.load(`400 30px ${BODY}`)]); } catch (e) { /* draws with the fallback */ }
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    scene(ctx, o.skin);
    wordmark(ctx, 60, 64, 560);
    text(ctx, o.mode, 60, 268, 62, BONE, { maxW: 540 });
    if (o.sub) text(ctx, o.sub, 60, 316, 30, ASH, { font: BODY, weight: 400, maxW: 540 });

    // the pilot, on an ink plate standing on the score
    ctx.font = `800 74px ${TITLE}`;
    const nick = o.nickname || 'PILOTA', nw = Math.min(700, ctx.measureText(nick).width);
    ctx.fillStyle = INK; ctx.fillRect(0, 572, nw + 100, 104);
    text(ctx, nick, 60, 650, 74, BONE, { maxW: 700 });

    // the score and its numbers: the slabs of the home, each one shorter
    ctx.fillStyle = BRASS; ctx.fillRect(0, 676, 980, 252);
    text(ctx, o.big, 56, 866, 236, INK, { maxW: 870 });
    text(ctx, o.bigLabel || 'PUNTI', 60, 908, 30, INK, { font: BODY, weight: 700 });
    (o.stats || []).slice(0, 3).forEach(([k, v], i) => {
      const y = 938 + i * 84, w = 760 - i * 110;
      ctx.fillStyle = STEPS[i]; ctx.fillRect(0, y, w, 76);
      text(ctx, String(k), 60, y + 48, 28, INK, { font: BODY, weight: 400, maxW: w * 0.5 });
      text(ctx, String(v), w - 28, y + 58, 62, INK, { align: 'right', maxW: w * 0.42 });
    });
    if (o.rank) {
      ctx.font = `800 54px ${TITLE}`;
      const w = ctx.measureText(o.rank).width + 56;
      ctx.fillStyle = INK; ctx.fillRect(W - w, 938, w, 76);
      text(ctx, o.rank, W - 28, 994, 54, BRASS, { align: 'right' });
    }

    ctx.fillStyle = INK; ctx.fillRect(0, H - 154, W, 154);
    text(ctx, o.call || 'RIESCI A BATTERMI?', 60, H - 52, 88, BONE, { maxW: 520 });
    const url = (o.code ? `${SITE_URL}/?sfida=${o.code}` : SITE_URL).replace(/^https?:\/\//, '');
    text(ctx, url, W - 60, H - 62, 30, BRASS, { font: BODY, weight: 400, align: 'right', maxW: 400 });
    return c;
  }

  return { render, W, H };
})();

// ── Share overlay ────────────────────────────────────────────────────────────
const ShareUI = (() => {
  const $ = id => document.getElementById(id);
  let blob = null, link = SITE_URL, shareText = '';

  function close() {
    $('share-overlay').classList.add('hidden');
    blob = null;
  }

  // r: { from: 'classic'|'daily'|'raid'|'challenge', code?, day?, score, wave, kills, rank?, total?, damage?, boss?, mode?, sub? }
  async function open(r) {
    const overlay = $('share-overlay');
    overlay.classList.remove('hidden');
    $('share-status').textContent = '';
    $('share-preview').innerHTML = '<div class="loading">PREPARO LA CARD…</div>';
    ['share-native', 'share-copy', 'share-save'].forEach(id => { $(id).disabled = true; });

    let code = r.code || null;
    if (!code && (r.from === 'classic' || r.from === 'daily') && getToken()) {
      const res = await apiFetch('/game/challenge/create', { method: 'POST', body: JSON.stringify({ from: r.from, day: r.day }) });
      if (res.success) code = res.data.code;
    }
    link = code ? challengeLink(code) : siteBase();
    let skin = 'default';
    if (typeof _profileData !== 'undefined' && _profileData && _profileData.equipped_skin) skin = _profileData.equipped_skin;

    let card;
    if (r.from === 'raid') {
      card = {
        mode: 'RAID LUNARE', sub: r.boss || 'IL BOSS DELLA COMUNITÀ', big: thousandsIt(r.damage), bigLabel: 'DANNI AL BOSS',
        stats: [['TENTATIVO', `${r.attempt || 1}/${r.attempts || 3}`], ['QUESTA SETT.', thousandsIt(r.week || r.damage)], ['POSTO', r.rank ? `${r.rank}°` : '-']],
        call: 'AIUTACI A ABBATTERLO!'
      };
      shareText = `Ho inflitto ${thousandsIt(r.damage)} danni al boss della settimana su LUNABIT. Serve una mano!`;
    } else {
      const daily = r.from === 'daily' || r.kind === 'daily';
      card = {
        mode: daily ? 'SFIDA DEL GIORNO' : 'PARTITA CLASSICA',
        sub: daily && r.day ? itDay(r.day) : `WAVE ${r.wave}`,
        big: thousandsIt(r.score), bigLabel: 'PUNTI',
        stats: r.from === 'challenge'
          ? [['WAVE', r.wave], ['POSTO', r.rank ? `${r.rank}°` : '-'], ['PILOTI', r.total || 1]]
          : [['WAVE', r.wave], ['ABBATTUTI', r.kills || 0], daily && r.rank ? ['POSTO', `${r.rank}°`] : ['CHAIN MAX', r.maxChain || 0]],
        rank: r.from !== 'challenge' && daily && r.rank && r.total ? `${r.rank}° SU ${r.total} OGGI` : null,
        call: r.call
      };
      shareText = `Ho fatto ${thousandsIt(r.score)} punti su LUNABIT${daily ? ' nella Sfida del giorno' : ''}. Riesci a battermi?`;
    }
    card.nickname = r.nickname || getNickname() || 'PILOTA';
    card.code = code;
    card.skin = skin;

    const canvas = await ShareCard.render(card);
    if ($('share-overlay').classList.contains('hidden')) return;
    canvas.className = 'share-canvas';
    $('share-preview').innerHTML = '';
    $('share-preview').appendChild(canvas);
    blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    $('share-link').textContent = link.replace(/^https?:\/\//, '');
    $('share-copy').disabled = false;
    $('share-save').disabled = !blob;
    $('share-native').disabled = false;
  }

  async function shareNative() {
    const file = blob ? new File([blob], 'lunabit.png', { type: 'image/png' }) : null;
    const data = { title: 'LUNABIT', text: `${tr(shareText)} ${link}` };
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ ...data, files: [file] });
        return;
      }
      if (navigator.share) { await navigator.share({ ...data, url: link }); return; }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    // No share sheet (most desktops): copy the text with the link
    await copy(`${tr(shareText)} ${link}`);
  }

  async function copy(value = link) {
    try {
      await navigator.clipboard.writeText(value);
      $('share-status').textContent = 'LINK COPIATO: INCOLLALO IN CHAT';
    } catch (e) {
      $('share-status').textContent = value;
    }
  }

  function save() {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'lunabit.png';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    $('share-status').textContent = 'IMMAGINE SALVATA';
  }

  function init() {
    if (!$('share-overlay')) return;
    $('share-close').addEventListener('click', close);
    $('share-native').addEventListener('click', shareNative);
    $('share-copy').addEventListener('click', () => copy());
    $('share-save').addEventListener('click', save);
  }

  return { open, close, init };
})();

// ── Under the classic GAME OVER ──────────────────────────────────────────────
const GameOverActions = (() => {
  const $ = id => document.getElementById(id);
  function show(gs) {
    const bar = $('gameover-actions');
    if (!bar || !gs) return;
    const result = { from: 'classic', score: Math.floor(gs.score), wave: gs.wave, kills: gs.enemiesKilled, maxChain: gs.maxChain };
    const canShare = !gs.saveError && gs.coinsEarned !== undefined;
    $('go-share').classList.toggle('hidden', !canShare);
    $('go-save').classList.toggle('hidden', !isGuest());
    $('go-share').onclick = e => { e.stopPropagation(); ShareUI.open(result); };
    $('go-save').onclick = e => { e.stopPropagation(); GuestUI.openSave(); };
    bar.classList.toggle('hidden', !canShare && !isGuest());
  }
  function hide() { const bar = $('gameover-actions'); if (bar) bar.classList.add('hidden'); }
  return { show, hide };
})();

// ── Guests ───────────────────────────────────────────────────────────────────
const GuestUI = (() => {
  const $ = id => document.getElementById(id);

  async function start() {
    const btn = $('guest-btn');
    const err = $('guest-error');
    if (btn.disabled) return;
    btn.disabled = true;
    err.textContent = '';
    const res = await apiFetch('/auth/guest', { method: 'POST', body: JSON.stringify({ acceptTerms: true }) });
    btn.disabled = false;
    if (!res.success) { err.textContent = res.error || 'Non è stato possibile iniziare. Riprova.'; return; }
    setToken(res.data.token);
    setNickname(res.data.nickname);
    setGuest(true);
    afterSignIn();
  }

  function openSave() {
    if (typeof GameOverActions !== 'undefined') GameOverActions.hide();
    if (typeof gameInstance !== 'undefined' && gameInstance) gameInstance.stop();
    showRegisterScreen({ claim: true });
  }

  function syncMenu() {
    const chip = $('btn-guest-save');
    if (chip) chip.classList.toggle('hidden', !isGuest());
  }

  function init() {
    const btn = $('guest-btn');
    if (btn) btn.addEventListener('click', start);
    const chip = $('btn-guest-save');
    if (chip) chip.addEventListener('click', openSave);
    const fromSettings = $('btn-settings-guest-save');
    if (fromSettings) fromSettings.addEventListener('click', () => { $('settings-overlay').classList.add('hidden'); openSave(); });
  }

  return { start, openSave, syncMenu, init };
})();

// After any sign-in (login, registration, guest): a waiting share link
// opens its challenge, otherwise the usual welcome flow.
function afterSignIn() {
  showMainMenu();
  const code = ChallengeUI.pending();
  if (code) ChallengeUI.open(code, { fromLink: true });
  else runWelcomeFlow();
}

// ── Challenge screen ─────────────────────────────────────────────────────────
class ChallengeGame extends DailyGame {
  startChallenge(ch, look) {
    this.challengeData = ch;
    this.startDaily(ch.daily, true, look);
  }
  async _requestRunId(gs) {
    if (!getToken()) return null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await apiFetch('/game/challenge/start', { method: 'POST', body: JSON.stringify({ code: this.challengeData.code }) });
      if (res.success && res.data) return res.data.runId;
      if (this.gs !== gs) return null;
      await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)));
    }
    return null;
  }
  _renderObjective(ctx, gs, now) {
    super._renderObjective(ctx, gs, now);
    drawChallengeTarget(ctx, gs, this.challengeData.nickname, this.challengeData.score, 1);
  }
  async _onGameOver() {
    const gs = this.gs;
    if (this.surrenderBtn) { this.surrenderBtn.disabled = true; this.surrenderBtn.style.display = 'none'; }
    gs.player.overdrive = false;
    const result = {
      cleared: !!(gs.daily && gs.daily.cleared), score: Math.floor(gs.score), wave: Math.min(gs.wave, this.daily.waves),
      kills: gs.enemiesKilled, bonus: gs.daily ? gs.daily.bonus : 0
    };
    const runId = await this._runIdPromise;
    if (runId) {
      const res = await apiFetch('/game/challenge/finish', {
        method: 'POST',
        body: JSON.stringify({ code: this.challengeData.code, runId, score: result.score, wave: result.wave, kills: gs.enemiesKilled })
      });
      if (res.success) result.server = res.data;
      else result.error = res.error || 'RISULTATO NON SALVATO';
    } else {
      result.error = 'RISULTATO NON SALVATO';
    }
    ChallengeUI.showResult(result);
  }
}
let challengeInstance = null;

// Small "DA BATTERE" line under the HUD while a challenge run is on
function drawChallengeTarget(ctx, gs, nickname, target, row = 0) {
  const beaten = gs.score > target;
  const label = beaten ? `Record di ${nickname} battuto!` : `Da battere: ${formatNumber(target)} di ${nickname}`;
  drawObjective(ctx, gs, label, beaten ? HUDC.green : HUDC.silver, row);
}

const ChallengeUI = (() => {
  const $ = id => document.getElementById(id);
  const KEY = 'gs_pending_challenge';
  let data = null;

  // ?sfida=CODE in the address: remembered until the player is in
  function captureFromUrl() {
    try {
      const params = new URLSearchParams(location.search);
      const code = (params.get('sfida') || '').toUpperCase();
      if (/^[A-HJ-NP-Z2-9]{6}$/.test(code)) sessionStorage.setItem(KEY, code);
      if (params.has('sfida')) {
        params.delete('sfida');
        const q = params.toString();
        history.replaceState(null, '', location.pathname + (q ? `?${q}` : '') + location.hash);
      }
    } catch (e) { /* private mode */ }
  }
  function pending() { try { return sessionStorage.getItem(KEY); } catch (e) { return null; } }
  function clearPending() { try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

  // Login screen of a visitor with a link: who challenges them
  async function showInvite() {
    const code = pending();
    const box = $('challenge-invite');
    if (!box) return;
    if (!code) { box.classList.add('hidden'); return; }
    const res = await apiFetch(`/leaderboard/challenge?code=${code}`);
    if (!res.success) { box.classList.add('hidden'); return; }
    const c = res.data;
    box.innerHTML = `<div class="ci-k"><span data-no-i18n>${escapeHtml(c.nickname)}</span> TI SFIDA</div>
      <div class="ci-v">${thousandsIt(c.score)}</div>
      <div class="ci-s">${c.kind === 'daily' ? `SFIDA DEL GIORNO · ${itDay(c.day)}` : `PUNTI · WAVE ${c.wave}`}</div>`;
    box.classList.remove('hidden');
    const btn = $('guest-btn');
    if (btn) btn.innerHTML = `${pxi('play')} ACCETTA LA SFIDA`;
  }

  async function open(code, opts = {}) {
    clearPending();
    showScreen('challenge');
    $('challenge-body').innerHTML = '<div class="loading">CARICAMENTO…</div>';
    const res = await apiFetch(`/game/challenge?code=${encodeURIComponent(code)}`);
    if (!res.success) {
      $('challenge-body').innerHTML = `<div class="cmp-error">${escapeHtml(res.error || 'Sfida non disponibile')}</div>`;
      return;
    }
    data = res.data;
    data.firstVisit = !!opts.fromLink;
    render();
  }

  function render() {
    const d = data;
    const board = d.board.length
      ? `<ol class="dly-board">${d.board.map(r => `<li class="${r.me ? 'is-me' : ''}"><span class="dly-rank">${r.rank}</span><span class="dly-nick"><span data-no-i18n>${escapeHtml(r.nickname)}</span>${r.owner ? ' <span class="chl-owner">SFIDANTE</span>' : ''}</span><span class="dly-score">${formatNumber(r.score)}</span></li>`).join('')}</ol>`
      : '<div class="dly-empty">Ancora nessun risultato.</div>';
    const what = d.kind === 'daily'
      ? `<div class="chl-what">SFIDA DEL GIORNO DEL ${itDay(d.day)}<br><span class="arc-dim">Stesse ondate, modificatori e armamento: ${d.daily.modifiers.map(m => escapeHtml(m.name)).join(' + ')}</span></div>`
      : '<div class="chl-what">PARTITA CLASSICA<br><span class="arc-dim">Con le tue abilità e la tua aura: fai più punti in una partita.</span></div>';
    let status;
    if (d.mine) status = '<div class="dly-status">È LA TUA SFIDA: MANDALA AGLI AMICI</div>';
    else if (d.me && d.me.score > d.score) status = `<div class="dly-status is-done">SFIDA VINTA · IL TUO MEGLIO ${formatNumber(d.me.score)}</div>`;
    else if (d.me) status = `<div class="dly-status">IL TUO MEGLIO ${formatNumber(d.me.score)} · NE MANCANO ${formatNumber(d.score - d.me.score + 1)}</div>`;
    else status = '<div class="dly-status is-ready">BATTI IL SUO PUNTEGGIO</div>';
    $('challenge-body').innerHTML = `
      <div class="chl-head">
        <div class="cmp-kicker"><span data-no-i18n>${escapeHtml(d.nickname)}</span> ${d.mine ? '(TU)' : 'TI SFIDA'}</div>
        <div class="chl-target">${thousandsIt(d.score)}</div>
        <div class="chl-sub">PUNTI · WAVE ${d.wave}</div>
      </div>
      ${what}
      ${status}
      <button class="btn btn-primary" id="challenge-play">${pxi('play')} ${d.mine ? 'RIGIOCA' : 'GIOCA LA SFIDA'}</button>
      <button class="btn btn-cyan btn-small" id="challenge-share">${pxi('share')} CONDIVIDI LA SFIDA</button>
      ${isGuest() ? '<button class="btn btn-ghost btn-small" id="challenge-save">SALVA I PROGRESSI (OSPITE)</button>' : ''}
      <div class="cmp-label">CHI CI HA PROVATO · ${d.players}</div>
      ${board}
      <div class="dly-rules"><div>Le sfide non danno premi: solo gloria. Puoi riprovare quante volte vuoi, vale il tuo punteggio migliore.</div></div>`;
    $('challenge-play').addEventListener('click', play);
    // Played it: my best under my name. Not yet: the challenger's score.
    $('challenge-share').addEventListener('click', () => ShareUI.open(d.me ? {
      from: 'challenge', code: d.code, kind: d.kind, day: d.day, score: d.me.score,
      wave: (d.board.find(r => r.me) || d).wave, rank: d.me.rank, total: d.players
    } : {
      from: 'challenge', code: d.code, kind: d.kind, day: d.day, score: d.score, wave: d.wave,
      rank: (d.board.find(r => r.owner) || {}).rank, total: d.players, nickname: d.nickname, call: 'ENTRA NELLA SFIDA!'
    }));
    const save = $('challenge-save');
    if (save) save.addEventListener('click', () => GuestUI.openSave());
  }

  async function look() {
    const res = await apiFetch('/game/profile');
    const skin = res.success ? (res.data.equipped_skin || 'default') : 'default';
    return { color: SKINS[skin]?.color || null, trail: getEquippedSkinTrail(skin), stripes: getEquippedSkinStripes(skin), visual: getSkinVisual(skin) };
  }

  async function play() {
    const d = data;
    $('challenge-result').classList.add('hidden');
    if (d.kind === 'daily') {
      const lk = await look();
      if (!challengeInstance) challengeInstance = new ChallengeGame();
      showScreen('game');
      challengeInstance.startChallenge(d, lk);
      return;
    }
    // classic: a normal run that knows the score to beat (game.js)
    window.pendingRunChallenge = { code: d.code, target: d.score, nickname: d.nickname, mine: d.mine };
    document.getElementById('mode-btn-normal').click();
  }

  function showResult(r) {
    const beat = r.server && r.server.beaten;
    $('chl-res-title').textContent = beat ? 'SFIDA VINTA!' : r.cleared ? 'SFIDA COMPLETATA' : 'GAME OVER';
    $('challenge-result').classList.toggle('is-fail', !beat);
    const rows = [
      `<div><span>PUNTEGGIO</span><span>${formatNumber(r.score)}</span></div>`,
      `<div><span>DA BATTERE</span><span>${formatNumber(data.score)}</span></div>`,
      `<div><span>WAVE</span><span>${r.wave}/${data.daily ? data.daily.waves : 12}</span></div>`
    ];
    if (r.server) rows.push(`<div class="dly-res-rank">${r.server.rank}° SU ${r.server.total}</div>`);
    if (r.error) rows.push(`<div class="cmp-error">${escapeHtml(r.error)}</div>`);
    $('chl-res-rows').innerHTML = rows.join('');
    $('chl-res-share').onclick = () => ShareUI.open({
      from: 'challenge', code: data.code, kind: 'daily', day: data.day, score: r.score, wave: r.wave, kills: r.kills,
      rank: r.server && r.server.rank, total: r.server && r.server.total
    });
    $('challenge-result').classList.remove('hidden');
  }

  function back() {
    $('challenge-result').classList.add('hidden');
    if (challengeInstance) challengeInstance.stop();
    if (data) open(data.code);
  }

  function init() {
    if (!$('screen-challenge')) return;
    $('challenge-back').addEventListener('click', () => { showMainMenu(); if (data && data.firstVisit) { data.firstVisit = false; runWelcomeFlow(); } });
    $('chl-res-continue').addEventListener('click', back);
    $('chl-res-retry').addEventListener('click', () => { $('challenge-result').classList.add('hidden'); if (challengeInstance) challengeInstance.stop(); play(); });
  }

  return { captureFromUrl, pending, clearPending, showInvite, open, showResult, init };
})();

ChallengeUI.captureFromUrl();
document.addEventListener('DOMContentLoaded', () => { ShareUI.init(); GuestUI.init(); ChallengeUI.init(); });
