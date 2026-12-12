// ===== CONDIVIDI LA SFIDA =====
// Wordle-style result of the daily challenge: a short text with one square
// per wave (no spoilers, just how it went) and a 1080×1350 card for
// Instagram/TikTok stories. The link brings friends straight to the challenge
// (?sfida opens the daily screen after login, see main.js).
const DailyShare = (() => {
  const SQ = { clean: '🟩', hit: '🟨', life: '🟥', dead: '💥', none: '⬛' };
  const COL = { clean: '#4cff7a', hit: '#ffd23f', life: '#ff4a4a', dead: '#ff4a4a', none: '#1a1f45' };
  const $ = id => document.getElementById(id);
  let current = null;   // { text, blob, url }

  // The sandbox and local runs share the real site
  const PROD = 'https://galactic-shooter-vortex.vercel.app';
  const origin = () => (/^https?:$/.test(location.protocol) && !window.SandboxServer && !/^(localhost|127\.)/.test(location.hostname) ? location.origin : PROD);
  const link = () => `${origin()}/?sfida`;
  const full = n => Number(n || 0).toLocaleString('it-IT');
  const storeKey = day => `gs_daily_share_${getNickname() || 'guest'}_${day}`;
  const dayLabel = day => new Date(`${day}T12:00:00Z`).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', timeZone: 'Europe/Rome' });

  // 12 waves → 5 + 5 + 2 (the bosses close the first two groups)
  function cells(r, waves) {
    const out = [];
    for (let i = 0; i < waves; i++) out.push(r.log[i] || 'none');
    return out;
  }
  function grid(r, waves) {
    const c = cells(r, waves).map(k => SQ[k]);
    const rows = [];
    for (let i = 0; i < c.length; i += 5) rows.push(c.slice(i, i + 5).join(''));
    return rows.join(' ');
  }

  // r: result saved by save(); returns the text to post
  function text(r) {
    const lines = [`👾 PIXELS INVADERS · Sfida #${r.number}`, grid(r, r.waves)];
    const head = r.cleared ? `✅ ${r.waves}/${r.waves}` : `💥 WAVE ${r.wave}/${r.waves}`;
    lines.push(`${head} · ${full(r.score)} punti`);
    const extra = [];
    if (r.rank) extra.push(`🏆 ${r.rank}° su ${r.total}`);
    else if (r.practice) extra.push('🎯 allenamento');
    if (r.streak > 1) extra.push(`🔥 ${r.streak} giorni di fila`);
    if (extra.length) lines.push(extra.join(' · '));
    lines.push(`Riesci a battermi? ${link()}`);
    return lines.join('\n');
  }

  // ── Card ──────────────────────────────────────────────────────────────────
  async function image(r) {
    const W = 1080, H = 1350;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const PX = '"Press Start 2P", monospace';
    try { await document.fonts.load(`40px ${PX}`); } catch { /* fallback font */ }

    // space: gradient + stars from the day's seed (same sky for everyone)
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a0630'); g.addColorStop(0.55, '#03041a'); g.addColorStop(1, '#100422');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const rnd = (typeof dailyRng === 'function') ? dailyRng(r.seed || 1) : Math.random;
    for (let i = 0; i < 170; i++) {
      const s = rnd() < 0.85 ? 3 : 6;
      ctx.globalAlpha = 0.3 + rnd() * 0.7;
      ctx.fillStyle = rnd() < 0.15 ? '#9af6ff' : '#ffffff';
      ctx.fillRect(Math.floor(rnd() * W), Math.floor(rnd() * H), s, s);
    }
    ctx.globalAlpha = 1;

    // frame
    ctx.strokeStyle = '#000'; ctx.lineWidth = 16; ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 8; ctx.strokeRect(40, 40, W - 80, H - 80);

    const center = (t, y, size, color, glow) => {
      ctx.font = `${size}px ${PX}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#000';
      ctx.fillText(t, W / 2 + size / 8, y + size / 8);
      if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
      ctx.fillStyle = color;
      ctx.fillText(t, W / 2, y);
      ctx.shadowBlur = 0;
    };

    center('PIXELS INVADERS', 150, 58, '#ffd23f', 30);
    center(`SFIDA DEL GIORNO #${r.number}`, 225, 32, '#46f0ff');
    center(dayLabel(r.day).toUpperCase(), 280, 24, '#c9ccff');

    // the pilot's ship
    if (typeof ShipRenderer !== 'undefined') {
      try {
        ctx.save();
        ctx.translate(W / 2, 400);
        ctx.scale(3.2, 3.2);
        ShipRenderer.draw(ctx, 0, 0, r.visual || null, { time: 1200, thrust: 1.2 });
        ctx.restore();
      } catch { ctx.restore(); }
    }

    center(r.cleared ? 'SFIDA COMPLETATA' : `GAME OVER · WAVE ${r.wave}`, 545, 34, r.cleared ? '#4cff7a' : '#ff4a4a', 18);
    center(full(r.score), 665, r.score >= 1e6 ? 70 : 84, '#ffffff', 24);
    center('PUNTI', 715, 22, '#8a8fc8');

    // one square per wave, 2 rows of 6; bosses (5, 10) get a gold ring
    const cl = cells(r, r.waves);
    const S = 112, GAP = 22, perRow = 6;
    const x0 = (W - (perRow * S + (perRow - 1) * GAP)) / 2;
    cl.forEach((k, i) => {
      const x = x0 + (i % perRow) * (S + GAP);
      const y = 775 + Math.floor(i / perRow) * (S + GAP);
      ctx.fillStyle = '#000';
      ctx.fillRect(x - 6, y - 6, S + 12, S + 12);
      ctx.fillStyle = COL[k];
      ctx.fillRect(x, y, S, S);
      if (k !== 'none') {            // pixel bevel
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y, S, 10); ctx.fillRect(x, y, 10, S);
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, y + S - 10, S, 10); ctx.fillRect(x + S - 10, y, 10, S);
      }
      if ((i + 1) % 5 === 0) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 6; ctx.strokeRect(x - 9, y - 9, S + 18, S + 18); }
      ctx.font = `20px ${PX}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = k === 'none' ? '#5a5f95' : 'rgba(0,0,0,0.65)';
      ctx.fillText(String(i + 1), x + S / 2, y + S / 2 + 10);
    });

    let y = 1112;
    if (r.rank) { center(`${r.rank}° SU ${r.total} OGGI`, y, 40, '#ffd23f', 16); y += 58; }
    else if (r.practice) { center('ALLENAMENTO', y, 32, '#8a8fc8'); y += 56; }
    const bits = [];
    if (r.streak > 1) bits.push(`SERIE ${r.streak} GIORNI`);
    if (r.mods && r.mods.length) bits.push(r.mods.join(' + '));
    if (bits.length) center(bits.join(' · '), y, 20, '#c9ccff');

    center('RIESCI A BATTERMI?', 1236, 26, '#46f0ff');
    center(origin().replace(/^https?:\/\//, '').toUpperCase(), 1280, 20, '#ffffff');

    return new Promise(resolve => c.toBlob(b => resolve(b), 'image/png'));
  }

  // ── Storage: the last result of each day, to share it again later ─────────
  function save(r) {
    try { localStorage.setItem(storeKey(r.day), JSON.stringify(r)); } catch { /* full or blocked */ }
  }
  function saved(day) {
    try { return JSON.parse(localStorage.getItem(storeKey(day)) || 'null'); } catch { return null; }
  }

  // ── Panel ─────────────────────────────────────────────────────────────────
  async function open(r) {
    if (!r) return;
    const panel = $('daily-share');
    $('dly-share-text').textContent = text(r);
    $('dly-share-img').removeAttribute('src');
    $('dly-share-img').classList.add('is-loading');
    $('dly-share-native').classList.toggle('hidden', !navigator.share);
    $('dly-share-note').textContent = '';
    panel.classList.remove('hidden');
    if (current && current.url) URL.revokeObjectURL(current.url);
    current = { r, text: text(r), blob: null, url: null };
    const blob = await image(r);
    if (!blob || current.r !== r) return;
    current.blob = blob;
    current.url = URL.createObjectURL(blob);
    $('dly-share-img').src = current.url;
    $('dly-share-img').classList.remove('is-loading');
  }

  const fileName = () => `pixels-invaders-sfida-${current.r.number}.png`;

  async function nativeShare() {
    if (!current) return;
    const note = $('dly-share-note');
    const data = { text: current.text };
    if (current.blob) {
      const file = new File([current.blob], fileName(), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
    }
    try {
      await navigator.share(data);
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      // some browsers refuse files: try with the text alone
      try { await navigator.share({ text: current.text }); } catch { note.textContent = 'Condivisione non riuscita: copia il testo.'; }
    }
  }

  async function copyText() {
    const note = $('dly-share-note');
    try {
      await navigator.clipboard.writeText(current.text);
      note.textContent = 'TESTO COPIATO! INCOLLALO DOVE VUOI';
    } catch {
      // old browsers / no permission: select it so the player can copy it
      const range = document.createRange();
      range.selectNodeContents($('dly-share-text'));
      const sel = window.getSelection();
      sel.removeAllRanges(); sel.addRange(range);
      note.textContent = 'Testo selezionato: copialo a mano.';
    }
  }

  function download() {
    if (!current || !current.url) return;
    const a = document.createElement('a');
    a.href = current.url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    $('dly-share-note').textContent = 'IMMAGINE SALVATA: PUBBLICALA NELLE STORIE';
  }

  function close() { $('daily-share').classList.add('hidden'); }

  function init() {
    if (!$('daily-share')) return;
    $('dly-share-native').addEventListener('click', nativeShare);
    $('dly-share-copy').addEventListener('click', copyText);
    $('dly-share-save').addEventListener('click', download);
    $('dly-share-close').addEventListener('click', close);
  }

  return { text, image, grid, save, saved, open, close, init };
})();

window.DailyShare = DailyShare;
document.addEventListener('DOMContentLoaded', () => DailyShare.init());

// Shared link (…/?sfida): once the player reaches the main menu (after the
// intro and, for a new player, the login), go straight to the challenge.
(function deepLink() {
  const params = new URLSearchParams(location.search);
  if (!params.has('sfida')) return;
  params.delete('sfida');
  const rest = params.toString();
  history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
  let pending = true;
  document.addEventListener('DOMContentLoaded', () => {
    const orig = window.showMainMenu;
    if (typeof orig !== 'function') return;
    window.showMainMenu = function () {
      const r = orig.apply(this, arguments);
      if (pending && getToken() && typeof window.openDaily === 'function') {
        pending = false;
        setTimeout(() => window.openDaily(), 0);
      }
      return r;
    };
  });
})();
