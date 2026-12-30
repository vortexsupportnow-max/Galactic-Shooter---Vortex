// ===== DRAWING AND INPUT =====
// Everything the pilot must know sits on the ship; score, wave and rival are three
// plain lines at the top. No boxes, no panels, no pop-ups.

const cv = document.getElementById('field'), fieldCtx = cv.getContext('2d'), skyCv = document.getElementById('sky'), skyCtx = skyCv.getContext('2d'), colCv = document.getElementById('col'), colCtx = colCv.getContext('2d');
let ctx = fieldCtx;
const PANEL = 210, View = { s: 1, sr: 2, top: 0, bot: 0, w: W, side: 0, pw: 0 };
function resize() {
  const ww = innerWidth, wh = innerHeight; View.s = Math.min(ww / W, wh / H);
  const vis = wh / View.s, extra = Math.max(0, vis - H); View.top = Math.min(110, Math.round(extra * 0.42)); View.bot = extra - View.top;
  View.sr = Math.min(TOUCH ? 1.5 : 2, Math.max(1, View.s * (devicePixelRatio || 1)));
  if (R.lowRes) View.sr = Math.min(View.sr, 1);     // last resort, after the background and the effects
  // on a wide screen the numbers move to a column on the right: the field holds only the fight
  View.pw = ww / View.s >= W + PANEL + 20 ? PANEL : 0;
  cv.width = Math.round(W * View.sr); cv.height = Math.round(vis * View.sr);
  cv.style.width = `${W * View.s}px`; cv.style.height = `${wh}px`; cv.style.left = `${(ww - (W + View.pw) * View.s) / 2}px`;
  colCv.style.display = View.pw ? 'block' : 'none'; colCv.width = Math.round(PANEL * View.sr); colCv.height = cv.height; colCv.style.width = `${PANEL * View.s}px`; colCv.style.height = `${wh}px`;
  View.side = Math.max(0, (ww / View.s - W - View.pw) / 2); skyCv.style.display = View.side > 4 ? 'block' : 'none';
  skyCv.width = Math.ceil(ww / View.s); skyCv.height = Math.ceil(vis);
}
addEventListener('resize', resize);
// loose rocks look like things to dodge: not here
{ const tinted = SpriteBook.tinted; SpriteBook.tinted = (n, c) => (n === 'rock' ? null : tinted(n, c)); }

// Two typefaces, chosen by the owner: Russo One, leaning forward, for titles, numbers and names;
// Barlow for anything you read as a sentence.
const titleFont = px => `400 ${(px * 1.3 + 2).toFixed(1)}px "Russo One", Impact, sans-serif`;
const textFont = px => `600 ${(px * 1.7 + 1.2).toFixed(1)}px Barlow, Verdana, sans-serif`;
const isTitle = (text, size) => size >= 15 || /^\d/.test(text) || !/[a-z\u00e0-\u00ff]/.test(text.replace(/^x(?=\d)/, ''));
const outline = (text, x, y, size, color = C.bone, align = 'center', edge) => {
  const title = isTitle(text, size); ctx.font = title ? titleFont(size) : textFont(size); ctx.textAlign = align; ctx.lineJoin = 'round'; ctx.lineWidth = edge || Math.max(3, size * 0.36);
  if (title) { ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -0.17, 1, 0, 0); x = y = 0; }
  ctx.strokeStyle = C.ink; ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
  if (title) ctx.restore();
};

function drawFoe(e) {
  const n = SPRITE_SHEETS[e.sprite][2], sc = e.boss ? 1 : 1, f = e.t * 11 + (e.idx || 0) * 2;
  ctx.save(); ctx.translate(Math.round(e.x), Math.round(e.y)); if (e.a) ctx.rotate(e.a * 0.6);
  if (e.boss && e.state === 'open') ctx.translate(Math.round(Math.sin(e.t * 34) * 1.2), 0);
  SpriteBook.draw(ctx, e.sprite, f, 0, 0, sc);
  if (e.flash > 0.12) { ctx.globalAlpha = Math.min(0.75, e.flash); SpriteBook.draw.call(null, ctx, e.sprite, f, 0, 0, sc); ctx.globalCompositeOperation = 'lighter'; SpriteBook.draw(ctx, e.sprite, f, 0, 0, sc); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
  ctx.restore();
  if (e.state === 'charge' && e.h < 0.55 && e.aim != null) { ctx.globalAlpha = 0.4 + 0.5 * (Math.floor(e.h * 24) % 2); PX.line(ctx, e.x, e.y, e.x + Math.cos(e.aim) * 760, e.y + Math.sin(e.aim) * 760, C.gold, 1, [8, 7], -Math.floor(e.h * 90)); ctx.globalAlpha = 1; }
  if (e.boss && e.id === 'scorza') {
    if (e.state === 'shut' || (e.state === 'slam' && e.st < 0.22)) { ctx.globalAlpha = 0.45 + 0.45 * (Math.floor(e.t * 16) % 2); for (const k of [-1, 1]) PX.line(ctx, e.x + k * 50, e.y + 30, e.x + k * 50, 560, C.gold, 2, [10, 8], -Math.floor(e.t * 80)); ctx.globalAlpha = 1; }
    if (e.armour) plates(e);
  }
}
// Scorza shut: two bone half-shells over the body
function plates(e) {
  const k = e.state === 'shut' ? Math.min(1, e.st * 6) : 1, y = e.y + 8;
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    const a0 = Math.PI / 2 + s * (0.08 + i * 0.27), a1 = a0 + s * 0.24, r = 60 + (1 - k) * 26;
    PX.arc(ctx, e.x, y, r + 3, a0, a1, C.ink, 13); PX.arc(ctx, e.x, y, r + 2, a0, a1, i % 2 ? '#dcc9bb' : '#fff3e2', 8); PX.arc(ctx, e.x, y, r + 5, a0, a1, C.gold, 2);
  }
}

function drawShot(b) {
  if (b.wave) {                                                      // a crescent that opens as it climbs
    const w = b.w, n = Math.ceil(w / 3); for (let i = -n; i <= n; i++) { const u = i / n, x = Math.round(b.x + u * w), y = Math.round(b.y + u * u * 26), h = Math.round(9 * (1 - Math.abs(u) * 0.75)); ctx.fillStyle = '#0f7a34'; ctx.fillRect(x - 2, y, 4, h + 4); ctx.fillStyle = PLAYER_SHOT; ctx.fillRect(x - 2, y, 4, h); ctx.fillStyle = '#eaffef'; ctx.fillRect(x - 2, y, 4, Math.max(1, h >> 1)); }
    return;
  }
  if (b.shuttle) { drawShuttle(b.x, b.y, b.t * 16); return; }
  const a = Math.atan2(b.vx, -b.vy), x = Math.round(b.x * 2) / 2, y = Math.round(b.y * 2) / 2, tilt = Math.abs(a) > 0.04;
  if (tilt) { ctx.save(); ctx.translate(x, y); ctx.rotate(a); }
  const ox = tilt ? 0 : x, oy = tilt ? 0 : y, od = R.odT > 0;
  ctx.fillStyle = '#0f7a34'; ctx.fillRect(ox - 1.5, oy + 4, 3, 6); ctx.fillStyle = od ? PLAYER_SHOT_OD : PLAYER_SHOT; ctx.fillRect(ox - 1.5, oy - 9, 3, 14); ctx.fillStyle = '#eaffef'; ctx.fillRect(ox - 0.5, oy - 10, 1, 11);
  if (tilt) ctx.restore();
}
function drawShuttle(x, y, a, big) {
  const l = big ? 17 : 11; for (let k = -l; k <= l; k++) { const w = Math.max(1, Math.round((1 - Math.abs(k) / l) * (big ? 9 : 6))); PX.dot(ctx, x + Math.cos(a) * k, y + Math.sin(a) * k, w, '#0f7a34'); }
  for (let k = -l + 2; k <= l - 2; k++) { const w = Math.max(1, Math.round((1 - Math.abs(k) / l) * (big ? 6 : 4))); PX.dot(ctx, x + Math.cos(a) * k, y + Math.sin(a) * k, w, Math.abs(k) < l * 0.4 ? '#eaffef' : PLAYER_SHOT); }
}

const GLYPH = {
  lancia: ['....g....', '....w....', '....w....', '....w....', '....w....', '....w....', '...gwg...', '...ggg...', '...ggg...'],
  ventaglio: ['g...w...g', 'w...w...w', '.w..w..w.', '.w..w..w.', '..w.w.w..', '..w.w.w..', '...www...', '...ggg...', '....g....'],
  spola: ['....g....', '..wwgww..', '.w..g..w.', 'w...g...w', 'w...g...w', 'w...g...w', '.w..g..w.', '..wwgww..', '....g....']
};
function glyph(x, y, w, scale = 2) { ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(scale, scale); PX.art(ctx, 0, 0, GLYPH[w], { g: PLAYER_SHOT, w: '#eaffef' }); ctx.restore(); }

function drawItem(it) {
  const w = WKEYS[it.k], x = Math.round(it.x), y = Math.round(it.y), same = w === R.ship.weapon, left = 1 - (it.t % 1.25) / 1.25;
  // a cut shell with the weapon inside; the lit corners count down to the next one
  const r = 19; for (let j = -r; j <= r; j++) { const h = r - Math.abs(j) + 5; ctx.fillStyle = C.ink; ctx.fillRect(x - h - 2, y + j, h * 2 + 4, 1); }
  for (let j = -r + 2; j <= r - 2; j++) { const h = r - Math.abs(j) + 3; ctx.fillStyle = same ? '#1f5a3c' : '#1c3f6d'; ctx.fillRect(x - h, y + j, h * 2, 1); }
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) PX.line(ctx, x + sx * 5, y + sy * r, x + sx * (r + 5), y + sy * 1, (sy < 0 ? left > 0.5 : left > 0.02) ? C.gold : '#6f5a34', 2);
  glyph(x, y, w, 2);
  outline(WEAPONS[w], x, y - 27, 9, same ? C.gold : C.bone); if (same && R.ship.level < 4) outline('+1', x + 36, y + 6, 9, C.gold);
}

function drawShip() {
  const s = R.ship; if (s.dead > 0 && s.lives >= 0) return;
  const inY = Math.pow(s.in, 3) * 240, x = s.x, y = s.y + inY, od = R.odT > 0;
  if (s.beam && !s.in) {
    const w = Math.round(s.beamW + Math.sin(R.t * 50) * 1.5), h = Math.round(y - 20); ctx.fillStyle = '#0f7a34'; ctx.fillRect(Math.round(x) - w - 2, -View.top, w * 2 + 4, h + View.top); ctx.fillStyle = od ? PLAYER_SHOT_OD : PLAYER_SHOT; ctx.fillRect(Math.round(x) - w, -View.top, w * 2, h + View.top); ctx.fillStyle = '#eaffef'; ctx.fillRect(Math.round(x) - (w >> 1), -View.top, (w >> 1) * 2, h + View.top);
    for (let q = h - (R.t * 1500) % 54; q > -View.top; q -= 54) { ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(x) - w, Math.round(q) - 9, w * 2, 3); }
  }
  if (s.weapon === 'spola' && s.level >= 4 && (R.phase === 'wave' || R.phase === 'boss')) for (const side of [0, Math.PI]) { const a = (R.weave || 0) + side; for (let k = 5; k >= 0; k--) { const q = a - k * 0.11; if (k) PX.dot(ctx, x + Math.cos(q) * 118, y - 46 + Math.sin(q * 2) * 62, 5 - (k >> 1), '#178a48'); else drawShuttle(x + Math.cos(a) * 118, y - 46 + Math.sin(a * 2) * 62, R.t * 14, true); } }
  if (!(s.inv > 0 && s.inv < 1.7 && Math.floor(s.inv * 14) % 2)) {
    if (od) for (let k = 3; k > 0; k--) { Fighter.draw(ctx, 'falco', x - s.vx * 0.016 * k, y - s.vy * 0.016 * k + k * 3, { bank: s.bank, alpha: 0.13 * (4 - k), bare: true }); }
    Fighter.draw(ctx, 'falco', x, y, { t: R.t, bank: s.bank, level: s.level, thrust: s.vy < -30 ? 1.7 : s.vy > 30 ? 0.5 : 1 });
  }
  // hull: three notches under the ship, only when they matter
  const show = s.showHull > 0 || s.hull === 1;
  if (show && !s.in) {
    ctx.globalAlpha = s.hull === 1 ? 1 : Math.min(1, s.showHull * 2);
    for (let i = 0; i < s.hullMax; i++) { const wide = 0.52, mid = Math.PI / 2 + ((s.hullMax - 1) / 2 - i) * 0.66, on = i < s.hull, blink = s.hull === 1 && on && Math.floor(R.t * 6) % 2; PX.arc(ctx, x, y, 38, mid - wide / 2, mid + wide / 2, C.ink, 6); PX.arc(ctx, x, y, 38, mid - wide / 2 + 0.03, mid + wide / 2 - 0.03, on ? (blink ? C.gold : C.bone) : '#3b5388', on ? 4 : 2); }
    ctx.globalAlpha = 1;
  }
  // lives left: small ships under the hull notches, for the same few seconds
  if (show && !s.in && s.showHull > 0) { ctx.globalAlpha = Math.min(1, s.showHull * 2); const n = s.lives, up = y > H - 70 ? -1 : 1; for (let i = 0; i < n; i++) Fighter.draw(ctx, 'falco', x + (i - (n - 1) / 2) * 25, y + up * 62, { scale: 0.42, bare: true }); ctx.globalAlpha = 1; }
  // the weapon and its level, when it changes
  if (s.showGun > 0 && !s.in) { ctx.globalAlpha = Math.min(1, s.showGun * 2); const side = x > 380 ? -1 : 1, gx = x + side * 60; glyph(gx, y - 6, s.weapon, 2); for (let i = 0; i < 4; i++) { ctx.fillStyle = C.ink; ctx.fillRect(Math.round(gx) - 19 + i * 10, Math.round(y) + 10, 9, 7); ctx.fillStyle = i < s.level ? C.gold : '#3b5388'; ctx.fillRect(Math.round(gx) - 18 + i * 10, Math.round(y) + 11, 7, 5); } ctx.globalAlpha = 1; }
  // Overdrive: fills over the wings while grazing, a full crown when it can be fired
  const full = R.od >= 100, g = od ? R.odT / R.odMax : R.od / 100;
  if ((full || od || R.grazeT > 0) && !s.in) {
    if (full && !od) R.fullT = (R.fullT || 0) + 1 / 60; else R.fullT = 0;
    const a0 = -Math.PI * 0.86, a1 = -Math.PI * 0.14, w = full && R.fullT < 3 && Math.floor(R.t * 5) % 2 ? 4 : 3; if (!full && !od) ctx.globalAlpha = Math.min(1, R.grazeT * 5); else if (R.fullT > 3) ctx.globalAlpha = 0.5;
    PX.arc(ctx, x, y, 38, a0, a1, C.ink, 6); if (!full) PX.arc(ctx, x, y, 38, a0, a1, '#3b5388', 1); PX.arc(ctx, x, y, 38, a0, a0 + (a1 - a0) * g, C.gold, w); ctx.globalAlpha = 1;
  }
  if (R.grazeT > 0) R.grazeT -= 1 / 60;
}

// Every bullet, then the one point of the ship that can be hit, then the bullet that hit you
function drawBullets() {
  for (const b of R.bullets) { const spr = enemyOrbSprite(b.r), d = spr.logical; ctx.drawImage(spr, Math.round((b.x - d / 2) * 2) / 2, Math.round((b.y - d / 2) * 2) / 2, d, d); }
  const s = R.ship; if (!(s.dead > 0) && !s.in) { PX.disc(ctx, s.x, s.y, 5, C.ink); PX.disc(ctx, s.x, s.y, 3, '#ffffff'); }
  const g = R.guilty; if (!g) return;
  const k = Math.max(0, g.t - 0.8) / 0.3, q = Math.round(15 + k * 22); ctx.globalAlpha = Math.min(1, g.t * 4);
  if (g.r) { const spr = enemyOrbSprite(g.r), d = spr.logical * 1.5; ctx.drawImage(spr, g.x - d / 2, g.y - d / 2, d, d); }
  for (const [w, c] of [[5, C.ink], [3, C.gold]]) for (const i of [-1, 1]) for (const j of [-1, 1]) { PX.line(ctx, g.x + i * q, g.y + j * q, g.x + i * (q - 8), g.y + j * q, c, w); PX.line(ctx, g.x + i * q, g.y + j * q, g.x + i * q, g.y + j * (q - 8), c, w); }
  ctx.globalAlpha = 1;
}

// On a phone only the score, small, at the top. Everything else lives around the ship.
function drawTop() {
  const y0 = -View.top + (View.top > 40 ? Math.max(30, View.top * 0.45) : 30), goal = rivalScore();
  outline(fmt(R.shown), 16, y0 + 4, 13, C.bone, 'left');
  if (R.mult > 1) outline(`x${R.mult}`, 16, y0 + 28, R.multT > 0 ? 14 : 11, C.gold, 'left');
  outline(R.passed ? (R.best ? 'NUOVO RECORD' : 'PRIMO') : (R.best ? 'RECORD' : RIVAL.name), W - 16, y0 - 7, 6.5, C.dim, 'right');
  if (!R.passed) outline(fmt(goal), W - 16, y0 + 12, 9, C.dim, 'right');
}

function drawBossBar(b) {
  if (R.phase !== 'boss') return; const k = Math.max(0, b.hp / b.max), y = -View.top + (TOUCH && View.top > 40 ? 10 : 0) + 6, w = 448;
  ctx.fillStyle = C.ink; ctx.fillRect(240 - w / 2 - 2, y - 2, w + 4, 7); ctx.fillStyle = '#4a649a'; ctx.fillRect(240 - w / 2, y, w, 3); ctx.fillStyle = b.soft ? C.gold : C.bone; ctx.fillRect(240 - w / 2, y, Math.round(w * k), 3);
}

function wrap(text, max) { const out = ['']; for (const w of text.split(' ')) { const t = out[out.length - 1] + (out[out.length - 1] ? ' ' : '') + w; if (ctx.measureText(t).width > max && out[out.length - 1]) out.push(w); else out[out.length - 1] = t; } return out; }

let colTick = 0;
function render() {
  ctx.setTransform(View.sr, 0, 0, View.sr, 0, View.top * View.sr); ctx.imageSmoothingEnabled = false; ctx.textBaseline = 'alphabetic';
  R.bg.paint({ x0: -View.side, y0: -View.top, x1: W + View.pw + View.side, y1: H + View.bot });
  field(); if (View.pw && colTick++ % 4 === 0) { ctx = colCtx; panel(); ctx = fieldCtx; }
}

// The column on the right: score, score to beat, multiplier. Nothing else.
function panel() {
  const x = 26, y0 = -View.top; ctx.setTransform(View.sr, 0, 0, View.sr, 0, View.top * View.sr); ctx.imageSmoothingEnabled = false; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = C.ink; ctx.fillRect(0, y0, PANEL, H + View.top + View.bot); ctx.fillStyle = '#1c2c56'; ctx.fillRect(0, y0, 3, H + View.top + View.bot);
  const label = (t, y) => outline(t, x, y, 10, C.dim, 'left'), run = R.state !== 'title', goal = run ? rivalScore() : (R.best || RIVAL.score);
  label('Punti', 70); outline(run ? fmt(R.shown) : '0', x, 108, 24, C.bone, 'left');
  label(R.passed && run ? 'Sei davanti' : R.best ? 'Il tuo record' : `Da battere: ${RIVAL.name}`, 176); outline(fmt(goal), x, 206, 18, R.passed && run ? C.gold : C.dim, 'left');
  if (run) { label('Moltiplicatore', 272); outline(`x${R.mult}`, x, 318, R.multT > 0 ? 36 : 31, R.mult > 1 ? C.gold : C.bone, 'left'); }
}

function field() {
  const rect = { x0: 0, y0: -View.top, x1: W, y1: H + View.bot };
  { const g = R.bg.r; ctx.drawImage(R.bg.cv, -g.x0, 0, W, rect.y1 - rect.y0, 0, rect.y0, W, rect.y1 - rect.y0); }
  ctx.globalAlpha = R.bg.dim; ctx.fillStyle = R.bg.shade || C.ink; ctx.fillRect(0, -View.top, W, H + View.top + View.bot); ctx.globalAlpha = 1;
  if (R.state === 'title') return drawTitle();
  ctx.save();
  if (R.shakeT > 0) { const k = R.shake * R.shakeT / R.shakeD; ctx.translate(Math.round((Math.random() * 2 - 1) * k), Math.round((Math.random() * 2 - 1) * k)); }
  if (R.shadow >= 0) { const im = SpriteBook.tinted('hive', '#26386a'); if (im) { const [w, h, n] = SPRITE_SHEETS.hive, z = 4.4, f = Math.floor(R.t * 6) % n; ctx.globalAlpha = 0.3; ctx.drawImage(im, f * w, 0, w, h, Math.round(240 - w * z / 2 + Math.sin(R.shadow * 0.5) * 40), Math.round(lerp(-h * z, H + 160, R.shadow / 14)), w * z, h * z); ctx.globalAlpha = 1; } }
  for (const l of R.lines) if (l.x) { const on = l.t > l.warn, x1 = l.x + Math.cos(l.a) * 900, y1 = l.y + Math.sin(l.a) * 900; if (on) { if (l.t < l.warn + l.live) drawEnemyBeam(ctx, l.x, l.y, x1, y1, 5); } else { ctx.globalAlpha = 0.35 + 0.6 * l.t / l.warn; PX.line(ctx, l.x, l.y, x1, y1, C.gold, 1, [7, 7], -Math.floor(l.t * 60)); ctx.globalAlpha = 1; } }
  for (const it of R.items) drawItem(it);
  for (const e of R.foes) drawFoe(e);
  if (R.boss) drawFoe(R.boss);
  for (const b of R.shots) drawShot(b);
  for (const c of R.chunks) {
    const k = c.t / c.life; if (k > 0.7 && Math.floor(c.t * 30) % 2) continue;
    if (c.bit) { PX.dot(ctx, c.x, c.y, 5, C.ink); PX.dot(ctx, c.x, c.y, 3, C.bone); continue; }
    ctx.save(); ctx.translate(Math.round(c.x + c.c.cx), Math.round(c.y + c.c.cy)); ctx.rotate(Math.round(c.a * 4) / 4); ctx.drawImage(c.c.c, -c.c.w / 2 - c.c.cx, -c.c.h / 2 - c.c.cy); ctx.restore();
  }
  for (const f of R.slashes) { const k = f.t / 0.2, r = f.r * (0.5 + k * 0.7); for (let i = 0; i < 4; i++) { const a = f.a + i * Math.PI / 2, l = r * (i % 2 ? 0.55 : 1); PX.line(ctx, f.x + Math.cos(a) * l * k, f.y + Math.sin(a) * l * k, f.x + Math.cos(a) * l, f.y + Math.sin(a) * l, '#fff3d2', k < 0.4 ? 3 : 1); } }
  for (const p of R.sparks) PX.dot(ctx, p.x, p.y, p.t / p.life < 0.5 ? 2 : 1, p.color);
  for (const g of R.gems) if (g.t >= 0 || R.odT > 0) { PX.dot(ctx, g.x, g.y, 6, C.ink); PX.dot(ctx, g.x, g.y, 4, C.gold); PX.dot(ctx, g.x - 1, g.y - 1, 1, '#ffffff'); }
  if (R.choices) for (const c of R.choices) drawChoice(c);
  if (!R.won || R.endT > 0) drawShip();
  drawBullets();
  ctx.textBaseline = 'middle';
  for (const f of R.floats) { ctx.globalAlpha = Math.min(1, (f.life - f.t) * 4); outline(f.text, f.x, f.y, f.size * (f.t < 0.1 ? 1.25 : 1), f.color); } ctx.globalAlpha = 1;
  if (R.hint && R.hintT > 0 && !R.words && R.state === 'play' && !R.paused) { const p = R.hint.on(); if (p) { ctx.globalAlpha = Math.min(1, R.hintT * 3); ctx.font = textFont(8.5); const lines = wrap(R.hint.text, 230), wmax = Math.max(...lines.map(l => ctx.measureText(l).width)) / 2 + 10; lines.forEach((l, i) => outline(l, clamp(p[0], wmax, W - wmax), Math.min(H + View.bot - 30, p[1] + 14) + i * 17, 8.5, C.bone)); ctx.globalAlpha = 1; } }
  ctx.textBaseline = 'alphabetic';
  ctx.restore();

  if (R.flash > 0) { ctx.globalAlpha = Math.min(0.55, R.flash * 0.5); ctx.fillStyle = C.bone; ctx.fillRect(0, -View.top, W, H + View.top + View.bot); ctx.globalAlpha = 1; }
  if (R.hurtT > 0) { ctx.fillStyle = C.ink; for (let i = 0; i < 4; i++) { ctx.globalAlpha = R.hurtT * [0.85, 0.6, 0.4, 0.2][i]; const o = i * 14, h = H + View.top + View.bot; ctx.fillRect(o, -View.top, 14, h); ctx.fillRect(W - 14 - o, -View.top, 14, h); } ctx.globalAlpha = 1; }
  if (R.odT > 0) { ctx.fillStyle = C.gold; ctx.globalAlpha = 0.5; ctx.fillRect(0, -View.top, 3, H + View.top + View.bot); ctx.fillRect(W - 3, -View.top, 3, H + View.top + View.bot); ctx.globalAlpha = 1; }
  if (R.state === 'over') return drawOver();
  if (!View.pw) drawTop(); if (R.boss) drawBossBar(R.boss);
  if (R.title && !R.words) { const t = R.title.t, k = ease(t / 0.25), out = clamp((t - 1.6) / 0.3, 0, 1); ctx.globalAlpha = Math.min(k, 1 - out); outline(R.title.text, 240, 262 - (1 - k) * 24 - out * 20, R.title.big ? 38 : 25); if (R.title.sub) outline(R.title.sub, 240, 290 - (1 - k) * 24, R.title.big ? 12 : 9, C.gold); ctx.globalAlpha = 1; }
  { const a = R.bg.arriving; if (a) { ctx.globalAlpha = ease(a.k); outline(a.name, 240, 130, 58); ctx.globalAlpha = 1; } }
  if (R.words && R.words.t > 0) {
    const w = R.words, k = ease(w.t / 0.35); ctx.globalAlpha = k; outline(w.name, 240, 330 - (1 - k) * 30, 40); outline(w.title, 240, 356, 9, C.gold);
    ctx.font = textFont(9.6); const full = wrap(`«${w.text}»`, 380); let n = w.n + 1; full.forEach((l, i) => { const x = 240 - ctx.measureText(l).width / 2; outline(l.slice(0, Math.max(0, n)), x, 402 + i * 24, 9.6, C.bone, 'left'); n -= l.length; ctx.font = textFont(9.6); }); ctx.globalAlpha = 1;
  }
  if (R.paused) { ctx.globalAlpha = 0.72; ctx.fillStyle = C.ink; ctx.fillRect(0, -View.top, W, H + View.top + View.bot); ctx.globalAlpha = 1; outline('PAUSA', 240, 330, 34); outline(TOUCH ? 'Tocca per continuare' : 'Esc per continuare', 240, 362, 8.5, C.dim); }
}

function drawChoice(c) {
  const x = Math.round(c.x), y = Math.round(c.y + Math.sin(R.t * 2 + c.x) * 4), near = Math.abs(c.x - R.ship.x) < 78;
  SpriteBook.draw(ctx, 'pod', R.t * 10, x, y, 1); 
  // the words sit above: the ship comes from below and must not cover them
  ctx.font = textFont(8); const plus = wrap(c.plus, 136), minus = wrap(c.minus, 136); let yy = y - 58 - (minus.length - 1) * 17;
  minus.forEach((l, i) => outline(l, x, yy + i * 17, 8, C.dim)); yy -= 22 + (plus.length - 1) * 17; plus.forEach((l, i) => outline(l, x, yy + i * 17, 8, C.bone));
  outline(c.name, x, y - 142, 16, near ? C.gold : C.bone);
  if (c.id === 'echo' && R.choiceT > 2.4) outline('Vola dentro a uno dei tre', 240, y + 78, 11, C.gold);
}

function drawTitle() {
  const cy = H + View.bot, t = R.t;
  SpriteBook.draw(ctx, 'hive', t * 7, 240, 210 + Math.sin(t) * 8, 1);
  for (let i = 0; i < 7; i++) { const a = t * 0.8 + i * 0.35; SpriteBook.draw(ctx, 'drone', t * 11 + i, 240 + Math.cos(a) * 180, 230 + Math.sin(a * 2) * 70, 1); }
  outline('LUNABIT', 240, 410, 50); outline('Dieci ondate di prova', 240, 440, 9.5, C.dim);
  if (R.best) outline(`Il tuo record: ${fmt(R.best)}`, 240, 466, 9, C.gold);
  Fighter.draw(ctx, 'falco', 240, 560 + Math.sin(t * 1.7) * 5, { t, bank: Math.sin(t * 0.9), thrust: 1.3, scale: 2 });
  if (SpriteBook.loaded && Math.floor(t * 1.6) % 4) outline(TOUCH ? 'Tocca per partire' : 'Premi un tasto per partire', 240, Math.min(cy - 34, 650), 13, C.gold);
}

function drawOver() {
  const age = R.t - R.overAt, k = ease(age / 1); ctx.globalAlpha = Math.min(0.86, age * 3); ctx.fillStyle = C.ink; ctx.fillRect(0, -View.top, W, H + View.top + View.bot); ctx.globalAlpha = 1;
  const line = R.won ? 'Ce l’hai fatta' : `Ondata ${R.wave} su 10`; outline(line, 240, 150, 17, R.won ? C.gold : C.dim);
  outline(fmt(R.score * k), 240, 232, 50);
  const st = R.stats, rows = [['Colpi subiti', st.hits], ['Da vicino', `${st.near} su ${st.kills}`], ['Formazioni complete', st.forms], ['Colpi sfiorati', st.grazes]];
  if (age > 0.6) {
    const goal = R.record && !R.prev ? (R.score > RIVAL.score ? `${RIVAL.name} superata: ne aveva ${fmt(RIVAL.score)}` : `${RIVAL.name} ne ha fatti ${fmt(RIVAL.score)}`) : R.record ? `Nuovo record, prima era ${fmt(R.prev)}` : `Ti mancavano ${fmt(R.best - R.score)} al record`;
    outline(goal, 240, 268, 9.5, C.gold);
    rows.forEach(([a, b], i) => { outline(a, 110, 326 + i * 30, 9, C.dim, 'left', 1); outline(String(b), 370, 327 + i * 30, 11, C.bone, 'right', 1); });
    if (R.tip) { ctx.font = textFont(9); wrap(R.tip, 340).forEach((l, i) => outline(l, 240, 482 + i * 20, 9, C.bone, 'center', 1)); }
  }
  if (age > 0.6 && R.pace) { outline(`Fluidità: ${R.pace.fps} immagini al secondo con ${R.pace.bullets} proiettili`, 240, 640, 7.5, C.dim, 'center', 1); if (R.lean) outline('Sfondo alleggerito per questo dispositivo', 240, 660, 7.5, C.dim, 'center', 1); }
  if (age > 1.1 && Math.floor(R.t * 1.6) % 4) outline(TOUCH ? 'Tocca per riprovare' : 'Premi un tasto per riprovare', 240, 590, 14, C.gold);
}

// ── Input: physical keys, a finger that drags, a second one for the Overdrive ──
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ShiftLeft: 'slow', ShiftRight: 'slow' };
function press() {
  unlockAudio();
  if (R.paused) { R.paused = false; Music.setDuck(1); return true; }
  if ((R.state === 'title' && SpriteBook.loaded) || (R.state === 'over' && R.t - R.overAt > 1.1)) { newRun(); return true; }
  return false;
}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (KEYMAP[e.code]) { R.keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.repeat) return;
  if (e.code === 'Escape' || e.code === 'KeyP') { if (R.state === 'play') { R.paused = !R.paused; Music.setDuck(R.paused ? 0.3 : 1); } return; }
  if (e.code === 'Space') e.preventDefault();
  if (KEYMAP[e.code] === 'slow') return;
  if (press()) return;
  if (e.code === 'Space') overdrive();
});
addEventListener('keyup', e => { if (KEYMAP[e.code]) R.keys[KEYMAP[e.code]] = false; });
const pause = () => { R.keys = {}; if (R.state === 'play' && !R.paused && !R.silent) { R.paused = true; Music.setDuck(0.3); } };
addEventListener('blur', () => { R.keys = {}; if (document.hidden) pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
let finger = null;
addEventListener('touchstart', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (press()) { finger = { id: t.identifier, x: t.clientX, y: t.clientY }; continue; }
    if (finger) overdrive(); else finger = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
}, { passive: false });
addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) if (finger && t.identifier === finger.id) { const k = 1.25 / View.s; R.drag[0] += (t.clientX - finger.x) * k; R.drag[1] += (t.clientY - finger.y) * k; finger.x = t.clientX; finger.y = t.clientY; }
}, { passive: false });
const lift = e => { for (const t of e.changedTouches) if (finger && t.identifier === finger.id) finger = null; };
addEventListener('touchend', lift); addEventListener('touchcancel', lift);
addEventListener('mousedown', () => { if (!press() && R.state === 'play' && !R.paused) overdrive(); });
let padWas = [];
function pad() {
  const p = navigator.getGamepads && [...navigator.getGamepads()].find(q => q && q.connected); if (!p) { R.stick = null; return; }
  const d = v => (Math.abs(v) < 0.22 ? 0 : v), on = p.buttons.map(b => b.pressed); R.stick = [d(p.axes[0]) + (on[15] ? 1 : 0) - (on[14] ? 1 : 0), d(p.axes[1]) + (on[13] ? 1 : 0) - (on[12] ? 1 : 0)];
  if (on[0] && !padWas[0] && !press()) overdrive(); if (on[9] && !padWas[9] && R.state === 'play' && !R.paused) R.paused = !R.paused; padWas = on;
}

// ── Loop: fixed steps, drawing at most 60 times a second ─────────────────────
// how smooth it was, shown at the end: the busiest half second of the run
const Pace = { n: 0, ms: 0, b: 0, best: null };
function pace(ms) { if (ms > 400) return; Pace.n++; Pace.ms += ms; Pace.b += R.bullets.length; if (Pace.n < 30) return; const w = { fps: Math.round(1000 * Pace.n / Pace.ms), bullets: Math.round(Pace.b / Pace.n) }; if (!Pace.best || w.bullets > Pace.best.bullets) Pace.best = w; Pace.n = Pace.ms = Pace.b = 0; }
let last = 0, acc = 0, prev = 0, slowMs = 0, skyTick = 0; const due = createFrameLimiter(60);
function frame(now) {
  requestAnimationFrame(frame); if (R.manual || !due(now)) return;
  const dt = Math.min(0.05, (now - prev) / 1000 || 0); prev = now; pad();
  if (R.state === 'play' && !R.paused) {
    // struggling: the background slows down first, then effects thin out; bullets and controls never change
    if (dt > 0.021) { slowMs += dt; if (slowMs > 1.2 && !R.lowRes) { slowMs = 0; if (R.bg.rate < 3) R.lean = ++R.bg.rate; else { R.lowRes = true; resize(); } } } else slowMs = Math.max(0, slowMs - dt * 0.25);
    pace(now - last);
  } last = now;
  if (!R.paused) { acc += dt; while (acc >= STEP) { step(STEP); acc -= STEP; } }
  render();
  if (View.side > 4 && skyTick++ % (2 * R.bg.rate) === 0) skyCtx.drawImage(R.bg.cv, 0, 0);
}
R.bg = new Scenes.Journey(); resize(); Music.play('menu'); requestAnimationFrame(frame);
