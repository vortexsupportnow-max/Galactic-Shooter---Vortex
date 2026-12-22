// ===== API HELPERS =====
const API_BASE = '/api';

function getToken() { return localStorage.getItem('gs_token'); }
function setToken(t) { localStorage.setItem('gs_token', t); }
function clearToken()  { localStorage.removeItem('gs_token'); }
function getNickname() { return localStorage.getItem('gs_nickname'); }
function setNickname(n) { localStorage.setItem('gs_nickname', n); }
// Guest account (GIOCA SUBITO): no password yet, see social.js GuestUI
function isGuest() { try { return localStorage.getItem('gs_guest') === '1'; } catch (e) { return false; } }
function setGuest(on) { try { on ? localStorage.setItem('gs_guest', '1') : localStorage.removeItem('gs_guest'); } catch (e) { /* private mode */ } }

// ===== AUDIO SETTINGS =====
window.audioVolume = parseFloat(localStorage.getItem('gs_audio_volume') || '1.0');

// ── Game settings (per device) ──
const DEFAULT_GAME_SETTINGS = { shake: true, lowfx: false, hitbox: false, fullscreen: true };
window.gameSettings = (() => {
  try { return { ...DEFAULT_GAME_SETTINGS, ...JSON.parse(localStorage.getItem('gs_settings') || '{}') }; }
  catch { return { ...DEFAULT_GAME_SETTINGS }; }
})();
function saveGameSettings() {
  try { localStorage.setItem('gs_settings', JSON.stringify(window.gameSettings)); } catch { /* private mode */ }
}
window.audioMuted  = localStorage.getItem('gs_audio_muted') === 'true';

async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const res = await fetch(API_BASE + path, { ...options, headers });

    // Tokens last 7 days; when one expires mid-session every call would silently
    // fail. Drop the dead token and send the player back to the login screen.
    if (res.status === 401) {
      clearToken();
      if (typeof stopGame === 'function') stopGame();
      if (typeof showLoginScreen === 'function') showLoginScreen();
      return { success: false, error: 'Sessione scaduta, accedi di nuovo' };
    }

    const body = await res.json();
    // every fresh profile refreshes what the run needs to know (aura stars)
    if (path === '/game/profile' && body && body.success && typeof onProfileLoaded === 'function') {
      try { onProfileLoaded(body.data); } catch (e) {}
    }
    return body;
  } catch (e) {
    // no connection (or the server is unreachable): callers can tell this
    // apart from a refused request and must never log the player out for it
    return { success: false, error: 'Connessione assente', offline: true };
  }
}

// ===== HTML ESCAPING =====
// Anything that originates from a user (nicknames, above all) must go through this
// before being dropped into an innerHTML template, or a crafted nickname becomes
// stored XSS for every player who opens the leaderboard.
// Italian rarity names (abilities and auras are both feminine)
const RARITY_LABELS = { common: 'COMUNE', rare: 'RARA', epic: 'EPICA', legendary: 'LEGGENDARIA' };
function rarityLabel(r) { return RARITY_LABELS[r] || String(r || '').toUpperCase(); }

// Arcade popups in place of the browser's alert()/confirm(): same message text
// (\n = new line), queued if several arrive at once, never blocking.
// arcadeAlert resolves when OK is pressed; arcadeConfirm resolves true/false.
const _arcadeAlertQueue = [];
function _queueArcadePopup(message, opts) {
  return new Promise(resolve => {
    _arcadeAlertQueue.push({ text: String(message == null ? '' : message), resolve, ...opts });
    if (_arcadeAlertQueue.length === 1) _showArcadeAlert();
  });
}
function arcadeAlert(message) { return _queueArcadePopup(message, { confirm: false }); }
function arcadeConfirm(message, okLabel = 'CONFERMA', cancelLabel = 'ANNULLA') {
  return _queueArcadePopup(message, { confirm: true, okLabel, cancelLabel });
}
function _showArcadeAlert() {
  let el = document.getElementById('arcade-alert');
  if (!el) {
    el = document.createElement('div');
    el.id = 'arcade-alert';
    el.className = 'overlay arcade-alert hidden';
    el.innerHTML = '<div class="arcade-alert-box" role="alertdialog" aria-modal="true" aria-labelledby="arcade-alert-msg">' +
      '<div class="arcade-alert-msg" id="arcade-alert-msg"></div>' +
      '<button class="btn btn-primary" id="arcade-alert-ok">OK</button>' +
      '<button class="btn btn-ghost hidden" id="arcade-alert-cancel">ANNULLA</button></div>';
    document.body.appendChild(el);
    const close = answer => {
      el.classList.add('hidden');
      const done = _arcadeAlertQueue.shift();
      if (done) done.resolve(done.confirm ? answer : undefined);
      if (_arcadeAlertQueue.length) _showArcadeAlert();
    };
    el.querySelector('#arcade-alert-ok').addEventListener('click', () => close(true));
    el.querySelector('#arcade-alert-cancel').addEventListener('click', () => close(false));
    el.addEventListener('keydown', e => {
      if (e.key !== 'Escape' && e.key !== 'Enter') return;
      e.preventDefault(); e.stopPropagation();
      close(e.key === 'Enter' && document.activeElement !== el.querySelector('#arcade-alert-cancel'));
    });
  }
  const cur = _arcadeAlertQueue[0];
  el.querySelector('#arcade-alert-msg').innerHTML = escapeHtml(cur.text).replace(/\n/g, '<br>');
  const ok = el.querySelector('#arcade-alert-ok');
  const cancel = el.querySelector('#arcade-alert-cancel');
  ok.textContent = cur.confirm ? cur.okLabel : 'OK';
  cancel.textContent = cur.cancelLabel || 'ANNULLA';
  cancel.classList.toggle('hidden', !cur.confirm);
  el.classList.remove('hidden');
  (cur.confirm ? cancel : ok).focus();
}
window.arcadeAlert = arcadeAlert;
window.arcadeConfirm = arcadeConfirm;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ===== WINTER SEASON DRESSING =====
// Snow, the snowy sector and festive enemies are on while WELCOME 2027 runs
// (11 Dec 2026 – 31 Jan 2027, Italian time). season_pass.js corrects the client
// clock with the server's; ?winter=1 / ?winter=0 forces it for testing.
const WINTER_SEASON_RANGE = {
  start: Date.parse('2026-12-10T23:00:00Z'),   // 11 Dec, 00:00 Rome
  part2: Date.parse('2026-12-27T23:00:00Z'),   // 28 Dec: festive boss, New Year event
  newYear: Date.parse('2026-12-31T23:00:00Z'), // 1 Jan 2027, 00:00 Rome
  end: Date.parse('2027-01-31T23:00:00Z')
};
let _winterForced = null;
try {
  const params = new URLSearchParams(location.search);
  const q = params.get('winter');
  if (q === '1' || q === '0') _winterForced = q === '1';
  // Sandbox preview of a season day (?season=2026-12-24), same as the server
  const day = params.get('season');
  const at = day && Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}T11:00:00Z` : day);
  if (at) window.__serverClockSkew = at - Date.now();
} catch (e) { /* no location (tests) */ }

// Server-corrected time (season_pass.js sets the skew from server_now)
function seasonNow() { return Date.now() + (window.__serverClockSkew || 0); }

function isWinterSeason() {
  if (_winterForced !== null) return _winterForced;
  const now = seasonNow();
  return now >= WINTER_SEASON_RANGE.start && now < WINTER_SEASON_RANGE.end;
}

// Part 2 (from 28 Dec): the festive boss joins the boss bag
function isWinterPart2() {
  if (_winterForced !== null) return _winterForced;
  const now = seasonNow();
  return now >= WINTER_SEASON_RANGE.part2 && now < WINTER_SEASON_RANGE.end;
}

// ===== PILOT BADGES =====
// Earned badges shown next to a nickname (leaderboards, menu, profile).
// Only known ids are rendered, so nothing user-supplied reaches the markup.
const PILOT_BADGES = {
  og26:     { label: 'OG 26',       title: 'Streak invernale completata · WELCOME 2027' },
  pioneer:  { label: 'PIONIERE',    title: 'In volo prima del rilancio di dicembre 2026' },
  raid:     { label: 'RAID',        title: 'Ha colpito un boss della comunità abbattuto' },
  raid_top: { label: 'TOP 10 RAID', title: 'Tra i 10 piloti con più danni in un Raid Lunare vinto' },
  raid_mvp: { label: 'MVP RAID',    title: 'Primo per danni in un Raid Lunare vinto' }
};

function badgeHtml(badges) {
  if (!Array.isArray(badges)) return '';
  return badges.filter(id => PILOT_BADGES[id])
    .map(id => `<span class="pilot-badge pilot-badge--${id}" title="${PILOT_BADGES[id].title}">${PILOT_BADGES[id].label}</span>`)
    .join('');
}

// ===== RARITY COLORS =====
const RARITY_COLORS = {
  common: '#a9c0d8',
  rare: '#6fa3b8',
  epic: '#a98bc9',
  legendary: '#d9a441'
};

const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];

// ===== FORMAT NUMBER =====
function formatNumber(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return String(n);
}

// ===== PARTICLE SYSTEM =====
// Additive sparks. Time-based (callers may pass dt; without it a 60fps frame is
// assumed) and capped so a screen-clearing ability can't tank the frame rate.
const MAX_PARTICLES = 1400;

class ParticleSystem {
  constructor() { this.particles = []; }

  emit(x, y, count, color, options = {}) {
    const cap = window.gameSettings && window.gameSettings.lowfx ? 350 : MAX_PARTICLES;
    const room = cap - this.particles.length;
    if (room <= 0) return;
    count = Math.min(count, room);
    for (let i = 0; i < count; i++) {
      const angle = options.angle != null
        ? options.angle + (Math.random() - 0.5) * (options.spread || 0.6)
        : Math.random() * Math.PI * 2;
      const speed = (options.speed || 2) * (0.5 + Math.random());
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: options.decay || (0.02 + Math.random() * 0.02),
        color,
        size: options.size || (1.5 + Math.random() * 2.5),
        gravity: options.gravity || 0,
        drag: options.drag || 0.985
      });
    }
  }

  update(dt = 16.667) {
    const f = Math.min(3, dt / 16.667);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * f;
      p.y += p.vy * f;
      p.vx *= Math.pow(p.drag, f);
      p.vy = p.vy * Math.pow(p.drag, f) + p.gravity * f;
      p.life -= p.decay * f;
      if (p.life <= 0) {
        // swap-remove: order doesn't matter for particles
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
      }
    }
  }

  draw(ctx) {
    if (!this.particles.length) return;
    ctx.save();
    // hard square chips on the pixel grid: they shrink, they don't fade
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      const s = p.life > 0.6 && p.size > 2.4 ? 3 : p.life > 0.3 && p.size > 1.8 ? 2 : 1;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
    }
    ctx.restore();
  }
}

// Sound and music: audio.js

// Frame limiter for every animation loop. 90/120/144 Hz screens would
// otherwise draw up to twice as often as a 60 Hz one, and phones heat up and
// slow down after a few minutes. Returns true when a frame is due.
function createFrameLimiter(fps = 60) {
  const step = 1000 / fps;
  let next = 0;
  return now => {
    if (now < next - 2) return false;
    next = now - next > step ? now + step : next + step;
    return true;
  };
}

// Phones and tablets (touch-first): lighter rendering defaults
const IS_TOUCH_DEVICE = (() => {
  try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
})();
