// ===== DRAWING =====
// Renders come from art/steel (Blender, x2). One game pixel = View.sr canvas pixels.
const IMG = {}, View = { s: 1, sr: 2, top: 0, bot: 0, col: 0 };
const TOUCH = matchMedia('(pointer: coarse)').matches || /[?&]touch/.test(location.search);
const cv = document.getElementById('field'), ctx = cv.getContext('2d', { alpha: false });
const SH = ATLAS.ships, FX = ATLAS.fx, SHD = ATLAS.shade;
function spr(set, img, name, f, x, y, s = 1, rot = 0, a = 1, add = false) {
  const L = set[name]; if (!L) return; const q = L[((f | 0) % L.length + L.length) % L.length], k = s / 2; if (a < 1) ctx.globalAlpha = a; if (add) ctx.globalCompositeOperation = 'lighter';
  if (rot) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(IMG[img], q[0], q[1], q[2], q[3], q[4] * k, q[5] * k, q[2] * k, q[3] * k); ctx.restore(); } else ctx.drawImage(IMG[img], q[0], q[1], q[2], q[3], x + q[4] * k, y + q[5] * k, q[2] * k, q[3] * k);
  if (a < 1) ctx.globalAlpha = 1; if (add) ctx.globalCompositeOperation = 'source-over';
}
const ship = (n, f, x, y, s, r, a) => spr(SH, 'navi', n, f, x, y, s, r, a), fxs = (n, f, x, y, s, r, a, add) => spr(FX, 'effetti', n, f, x, y, s, r, a, add), glowAt = (c, x, y, s, a = 1) => fxs('g_' + c, 0, x, y, s, 0, a, true);
const turnFrame = (n, a) => { const k = SH[n].length; return Math.round((DOWN - a) / TAU * k + k * 4) % k; };
function resize() {
  const ww = innerWidth, wh = innerHeight; View.s = Math.min(ww / W, wh / H); const vis = wh / View.s, extra = Math.max(0, vis - H); View.top = TOUCH ? Math.min(64, extra * 0.3) : 0; View.bot = extra - View.top;
  View.sr = Math.min(View.max || (TOUCH ? 1.75 : 2), Math.max(1, View.s * (devicePixelRatio || 1))); View.col = ww / View.s >= W + 232 ? 212 : 0;
  cv.width = Math.round(W * View.sr); cv.height = Math.round(vis * View.sr); cv.style.width = W * View.s + 'px'; cv.style.height = wh + 'px'; const left = (ww - (W + View.col) * View.s) / 2; cv.style.left = left + 'px'; View.left = left; View.vis = vis;
  const c = document.getElementById('col'); c.style.display = View.col ? 'flex' : 'none'; c.style.left = left + W * View.s + 'px'; c.style.width = View.col * View.s + 'px'; document.documentElement.style.setProperty('--u', View.s + 'px'); document.documentElement.style.setProperty('--fl', left + 'px'); document.documentElement.style.setProperty('--fw', W * View.s + 'px');
}
addEventListener('resize', resize);

// ── The place ────────────────────────────────────────────────────────────────
const MOON = [[0, 420, 20, 330], [0.35, 330, 215, 600], [0.55, 130, 300, 660], [0.7, 120, 330, 720], [1, 240, 250, 980]], back = { y: 0, far: 0 };
const dust = Array.from({ length: 46 }, () => ({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7 })), junk = Array.from({ length: 22 }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, z: 0.35 + Math.random() * 0.9, r: Math.random() * TAU, v: (Math.random() - 0.5) * 0.02, k: i < 5 ? 'asteroide' + i % 4 : 'scheggia' + i % 6 }));
const moonAt = m => { for (let i = 1; i < MOON.length; i++) if (m <= MOON[i][0]) { const a = MOON[i - 1], b = MOON[i], k = ease(clamp((m - a[0]) / (b[0] - a[0]), 0, 1)); return [1, 2, 3].map(j => lerp(a[j], b[j], k)); } return MOON[MOON.length - 1].slice(1); };
// what is far away moves slowly: it is painted on its own canvas every third frame, then copied in one go
const far = document.createElement('canvas'), fc = far.getContext('2d', { alpha: false }), FAR = 1.25; let farN = 0;
function paintFar() {
  const s = G.scene, h = Math.ceil(View.vis), w = Math.round(W * FAR), hh = Math.round(h * FAR); if (far.width !== w || far.height !== hh) { far.width = w; far.height = hh; } const c = fc; c.setTransform(FAR, 0, 0, FAR, 0, View.top * FAR); const y0 = -View.top, y1 = H + View.bot, sky = () => { for (let y = back.y - 1024; y < y1; y += 1024) if (y + 1024 > y0) c.drawImage(IMG.spazio, 0, y, 480, 1024); };
  c.fillStyle = '#05080f'; c.fillRect(0, y0, W, h); if (s.ecl < 1) { sky(); const [mx, my, md] = moonAt(s.moon), dr = Math.sin((G.t || 0) / 900) * 8, ey = 110 + s.moon * 520; if (ey < H + 120) c.drawImage(IMG.terra, 4 + s.moon * 30, ey - 80, 150, 150); c.drawImage(IMG.luna, mx - md / 2, my - md / 2 + dr, md, md); c.fillStyle = `rgba(4,7,14,${0.40 + s.dark * 0.45})`; c.fillRect(0, y0, W, h); }
  if (s.ecl > 0) { const k = 760 * (1.04 - 0.04 * s.ecl) + Math.sin(G.t / 70) * 5; c.globalAlpha = s.ecl; c.fillStyle = '#03050a'; c.fillRect(0, y0, W, h); c.globalAlpha = s.ecl * 0.5; sky(); c.globalAlpha = s.ecl * 0.62; c.save(); c.translate(240, 205); c.rotate(Math.sin(G.t / 2600) * 0.25); c.drawImage(IMG.eclissi, -k / 2, -k / 2, k, k); c.restore(); c.globalAlpha = 1; }
}
function drawPlace(dt) {
  const s = G.scene, y0 = -View.top, y1 = H + View.bot, n = G.nave; back.y = (back.y + 0.28 * dt) % 1024; if (farN++ % 3 === 0 || far.height !== Math.round(Math.ceil(View.vis) * FAR)) paintFar(); ctx.drawImage(far, 0, y0, W, far.height / FAR);
  ctx.fillStyle = '#b9cbe6'; for (const d of dust) { d.y += (1.2 + d.z * 5) * dt * s.speed; if (d.y > y1) { d.y = y0 - 20; d.x = Math.random() * W; } ctx.globalAlpha = 0.10 + d.z * 0.22; ctx.fillRect(d.x, d.y, d.z > 0.75 ? 1.2 : 0.8, 3 + d.z * 13); } ctx.globalAlpha = 1;
  if (n) {
    const k = 1 - n.sink * 0.42; ctx.save(); ctx.translate(n.x, n.y); ctx.scale(k, k); ctx.globalAlpha = 1 - n.sink * n.sink; ctx.drawImage(IMG.nave, -180, -770, 360, 1540); ctx.globalAlpha *= 0.22 + n.burn * 0.35; ctx.fillStyle = '#05080f'; ctx.globalAlpha = (0.20 + n.burn * 0.25) * (1 - n.sink); ctx.beginPath(); ctx.moveTo(0, -750); ctx.lineTo(46, -630); ctx.lineTo(96, -420); ctx.lineTo(150, -330); ctx.lineTo(165, -190); ctx.lineTo(165, 490); ctx.lineTo(140, 600); ctx.lineTo(96, 640); ctx.lineTo(92, 752); ctx.lineTo(-92, 752); ctx.lineTo(-96, 640); ctx.lineTo(-140, 600); ctx.lineTo(-165, 490); ctx.lineTo(-165, -190); ctx.lineTo(-150, -330); ctx.lineTo(-96, -420); ctx.lineTo(-46, -630); ctx.fill(); ctx.globalAlpha = 1;
    for (const [x, , r] of [[26], [62], [118], [-26], [-62], [-118]]) glowAt('viola', x, 765, 1.7 + Math.random() * 0.3, 0.8 * (1 - n.sink)); for (const [x, y, r] of n.scars || []) { ship('rottame', 0, x, y, 0.95, r, 1 - n.sink); glowAt('ambra', x, y, 0.9 + Math.sin(G.t / 5 + x) * 0.15, 0.35); } ctx.restore();
  }
  if (s.rocks > 0) for (const j of junk) { j.y += (0.5 + j.z * 1.5) * dt; j.r += j.v * dt; if (j.y > y1 + 50) { j.y = y0 - 50; j.x = Math.random() * W; } const big = j.k[0] === 'a'; ship(j.k, 0, j.x, j.y, (big ? 0.55 : 0.8) * j.z + 0.2, j.r, s.rocks * (big ? 0.5 : 0.7)); }
}

// ── Machines ─────────────────────────────────────────────────────────────────
function shadowOf(n, f, x, y, lift, a = 1) { if (!G.nave || Math.abs(x + lift * 0.6 - 240) > 168 || G.nave.sink > 0.2) return; const q = SHD[n] && SHD[n][f]; if (!q) return; ctx.globalAlpha = a; ctx.drawImage(IMG.ombre, q[0], q[1], q[2], q[3], x + lift * 0.6 + q[4] * 2, y + lift + q[5] * 2, q[2] * 2, q[3] * 2); ctx.globalAlpha = 1; }
const flame = (c, x, y, w, h, a = 0.9) => { const q = FX['g_' + c][0], k = 0.85 + Math.random() * 0.3; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(IMG.effetti, q[0], q[1], q[2], q[3], x - w / 2, y - h * k / 2, w, h * k); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; };
function poseOf(e) {
  if (e.k === 'zanzara') return ['zanzara', turnFrame('zanzara', e.a)]; if (e.k === 'falce') return ['falce', clamp(Math.round(2 - (e.vx || 0) * 1.1), 0, 4)]; if (e.k === 'corvo') return ['corvo' + (e.t >> 1) % 3, 0]; if (e.k === 'razzo') return ['emissile', turnFrame2(e.a)]; if (e.k === 'torretta') return ['cannone', turnFrame('cannone', e.a)]; if (e.k === 'grande' || e.k === 'agun') return ['agun', turnFrame('agun', e.a)]; return [e.k, 0];
}
const turnFrame2 = a => Math.round((-DOWN - a) / TAU * 24 + 96) % 24;
function drawFoe(e) {
  const [n, f] = poseOf(e), jx = e.stun > 0 ? (Math.random() - 0.5) * 2 : 0, x = e.x + jx, y = e.y; let s = 1;
  if (e.k === 'zanzara') { if (e.rise) s = 1 - e.rise * 0.55; else flame('viola', x - Math.cos(e.a) * 17, y - Math.sin(e.a) * 17, 15, 20); }
  if (e.k === 'falce') for (const q of [-5.6, 5.6]) flame('viola', x + q, y - 28, 12, 26);
  if (e.k === 'mastino') for (const q of [-7, 7]) flame('viola', x + q, y - 66, 20, 34);
  if (e.k === 'razzo') glowAt('ambra', x - Math.cos(e.a) * 9, y - Math.sin(e.a) * 9, 0.7);
  if (e.k === 'torretta') ship('torretta', 0, x, y); if (e.k === 'grande') { ship('torretta', 0, x, y, 1.75); s = 1.18; }
  if (e.k === 'ariete') { for (const q of [-29, -10, 10, 29]) flame('viola', x + q, y - 122, 22, 46 + (G.lane ? 50 : 0)); }
  ship(n, f, x, y, s);
  if (e.k === 'ariete') { for (const id of ['podL', 'podR', 'gunL', 'gunR']) if (e.lost && e.lost[id]) { const q = PARTS[id]; ship('rottame', 0, x + q[0], y + q[1], id[0] === 'g' ? 0.8 : 1.05, id === 'podL' ? 0 : 2); if (G.t % 9 === 0) fx({ k: 'puff', x: x + q[0] + rnd2(8), y: y + q[1] + rnd2(8), s: 1, vy: -0.9, vx: rnd2(0.4), life: 44 }); if (Math.random() < 0.2) glowAt('ambra', x + q[0] + rnd2(10), y + q[1] + rnd2(10), 0.8, 0.8); } if (!e.shut) glowAt('viola', x, y + 30, 1.5 + Math.sin(G.t / 6) * 0.25, e.core ? 1 : 0.45); }
  if (e.flash > 0.05) { ctx.globalCompositeOperation = 'lighter'; ship(n, f, x, y, s, 0, Math.min(0.85, e.flash)); ctx.globalCompositeOperation = 'source-over'; }
  const d = KIND[e.k]; if (e.hp < e.max * 0.4 && d.s > 1 && !e.boss && G.t % 7 === 0) fx({ k: 'puff', x: x + rnd2(14), y: y + rnd2(14), s: 0.9, vy: -0.8, life: 36 });
  if (e.stun > 0 && G.t % 5 < 2) glowAt('blu', x + rnd2(16), y + rnd2(16), 0.8);
}
const rnd2 = a => (Math.random() - 0.5) * 2 * a;
function drawBullet(b) {
  const a = b.k === 'granata' || b.k === 'ago' ? b.a - DOWN : b.spin ? G.t * 0.05 : 0; if (b.t < 7 && !b.tx) { const k = b.t / 7; fxs('b_' + b.k, 0, b.x, b.y, 1.9 - k * 0.9, a, 0.3 + k * 0.7); return; } fxs('b_' + b.k, 0, b.x, b.y, 1, a);
}
// a ray is one soft strip, white inside, stretched to size; its foot is round
function strip(r, g, b) { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'), im = x.createImageData(64, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const u = Math.min(1, i / 52), v = Math.abs(j - 63.5) / 64, d = Math.hypot(v, (1 - u) * 0.75) * 2.2, hot = clamp((0.78 - d) / 0.3, 0, 1), a = d < 1 ? 1 : Math.max(0, 1 - (d - 1) / 1.2) ** 2.2 * 0.6 ; const q = (j * 64 + i) * 4; im.data[q] = lerp(r, 255, hot); im.data[q + 1] = lerp(g, 255, hot); im.data[q + 2] = lerp(b, 255, hot); im.data[q + 3] = a * 255; } x.putImageData(im, 0, 0); return c; }
const RED = strip(255, 22, 36), GREEN = strip(40, 245, 120);
function ray(x, y, a, len, w, im) { const h = w * 4.4, f = Math.min(len, w * 1.6); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(im, 0, 0, 52, 128, -f * 0.35, -h / 2, f, h); ctx.drawImage(im, 53, 0, 8, 128, f * 0.65, -h / 2, len - f * 0.65, h); ctx.restore(); }
function drawBeam(b) {
  if (b.t < b.warn) { const k = b.t / b.warn; ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.fillStyle = '#ffb638'; ctx.globalAlpha = 0.10 + k * 0.10; ctx.fillRect(0, -b.w, b.len, b.w * 2); ctx.globalAlpha = b.t % 8 < 4 ? 0.9 : 0.45; for (const q of [-b.w, b.w]) for (let i = (G.t * 3) % 24; i < b.len; i += 24) ctx.fillRect(i, q - 0.75, 13, 1.5); ctx.restore(); ctx.globalAlpha = 1; glowAt('ambra', b.x, b.y, 0.6 + k * 1.4); return; }
  const o = Math.min(1, (b.t - b.warn) / 4, (b.warn + b.on + 12 - b.t) / 12); ray(b.x, b.y, b.a, b.len, b.w * o * (1 + Math.sin(G.t * 1.7) * 0.05), RED); glowAt('rosso', b.x, b.y, 2 * o);
}
function drawPilot(under) {
  const p = G.p; if (p.dead > 0) return; const f = clamp(Math.round(3 - p.bank * 3), 0, 6), od = G.odT > 0;
  if (under) { shadowOf('falco', f, p.x, p.y, 34); return; }
  if (G.giant > 0) { ray(p.x, p.y - 30, UP, 760, 62 * G.giant * (1 + Math.sin(G.t * 1.3) * 0.04), GREEN); glowAt('verde', p.x, p.y - 34, 7 * G.giant); glowAt('bianco', p.x, p.y - 44, 2.4 * G.giant); for (let i = 0; i < 5; i++) glowAt('bianco', p.x + rnd2(40), p.y - 40 - Math.random() * 520, 0.5, 0.7); }
  if (p.beam > 0 && p.focus) { const w = 5 + p.pow * 1.1, L = p.y - 34 - p.beamY; if (L > 0) { ray(p.x, p.y - 34, UP, L, w * p.beam * (od ? 1.5 : 1), GREEN); glowAt('verde', p.x, p.beamY, 1.3 + Math.random() * 0.4); glowAt('bianco', p.x, p.beamY, 0.45); } glowAt('verde', p.x, p.y - 34, 0.9); }
  if (G.arm === 2) for (const d of p.pods) if (d.on) { ship('drone', Math.round((-DOWN - d.a) / TAU * 16 + 64) % 16, d.x, d.y); glowAt(p.focus ? 'verde' : 'blu', d.x, d.y + 2, 0.4, 0.5); }
  const blink = p.inv > 0 && p.inv < 1e6 && !(G.bombT > 0) && (G.t >> 2) % 2; const lo = Math.hypot(p.vx || 0, 0); for (const q of [-8.8, 8.8]) { flame(od ? 'verde' : 'blu', p.x + q * (1 - Math.abs(p.bank) * 0.15), p.y + 47, 15, 44 + lo, 1); flame('bianco', p.x + q * (1 - Math.abs(p.bank) * 0.15), p.y + 39, 7, 14, 0.9); }
  ship('falco', f, p.x, p.y, 1, 0, blink ? 0.45 : 1); if (od) { ctx.globalCompositeOperation = 'lighter'; ship('falco', f, p.x, p.y, 1, 0, 0.35 + Math.sin(G.t / 3) * 0.15); ctx.globalCompositeOperation = 'source-over'; glowAt('verde', p.x, p.y, 2.6, 0.5); }
  if (!G.calm && G.arm !== 1 && p.cool === 0) for (const q of [-5.6, 5.6]) glowAt('verde', p.x + q, p.y - 30, 0.6);
}
function drawHeart() { // the only point that can be hit, and what the pilot has left, around the ship
  const p = G.p; if (p.dead > 0 || UI.mode === 'title') return; const r = 3.4, k = p.focus ? 1 : 0.6; if (p.focus) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(G.t / 40); ctx.strokeStyle = 'rgba(225,240,255,.55)'; ctx.lineWidth = 1.2; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, 21, i * PI / 2 + 0.25, i * PI / 2 + 1.3); ctx.stroke(); } ctx.restore(); }
  ctx.fillStyle = '#05080f'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 1.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, r * (p.focus ? 1 : 0.85), 0, TAU); ctx.fill(); ctx.fillStyle = '#31d67b'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.5, 0, TAU); ctx.fill();
  const sig = `${p.hull}${p.bombs}${G.od >= 1}`; if (sig !== drawHeart.sig) { drawHeart.sig = sig; drawHeart.t = 150; } if (drawHeart.t > 0) drawHeart.t--; const a = Math.max(k > 0.9 ? 0.8 : 0.5, Math.min(1, drawHeart.t / 40)); ctx.globalAlpha = a; ctx.lineCap = 'butt';
  const arc = (a0, a1, c, w, q = 50) => { ctx.strokeStyle = 'rgba(4,7,14,.75)'; ctx.lineWidth = w + 2; ctx.beginPath(); ctx.arc(p.x, p.y, q, a0 - 0.02, a1 + 0.02); ctx.stroke(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(p.x, p.y, q, a0, a1); ctx.stroke(); };
  for (let i = 0; i < Math.max(3, p.hull); i++) arc(PI + 0.42 - i * 0.28 - 0.24, PI + 0.42 - i * 0.28, i < p.hull ? (p.hull === 1 ? (G.t % 30 < 15 ? '#ffb638' : '#7a5a20') : '#e9f1fa') : '#3a4657', 3.4);
  for (let i = 0; i < Math.max(3, p.bombs); i++) arc(-0.42 + i * 0.28, -0.42 + i * 0.28 + 0.24, i < p.bombs ? '#ffc24d' : '#3a4657', 3.4);
  const full = G.od >= 1; arc(PI / 2 - 0.5, PI / 2 + 0.5, '#2a3748', 3.4); if (G.od > 0.01) arc(PI / 2 + 0.5 - G.od, PI / 2 + 0.5, full ? (G.t % 16 < 8 ? '#ffffff' : '#5dffa0') : G.odT > 0 ? '#5dffa0' : '#39a86b', 3.4); ctx.globalAlpha = 1;
}
// ── Effects ──────────────────────────────────────────────────────────────────
function drawFx(under) {
  for (const f of G.fx) {
    if (!!f.under !== under) continue; const k = f.t / f.life;
    if (f.k === 'blast') { const n = FX.e0.length, q = Math.min(n - 1, Math.floor(k * n)); fxs('e' + f.v, q, f.x, f.y, f.s * 1.15, f.rot); if (k < 0.42) glowAt(k < 0.2 ? 'bianco' : 'ambra', f.x, f.y, f.s * 1.9, (0.42 - k) * 1.5); }
    else if (f.k === 'glow') glowAt('bianco', f.x, f.y, f.s, (1 - k) * 0.9);
    else if (f.k === 'wave') { ctx.strokeStyle = '#fff'; ctx.globalAlpha = (1 - k) * 0.5; ctx.lineWidth = 2.5 * (1 - k) + 0.3; ctx.beginPath(); ctx.arc(f.x, f.y, f.s * easeOut(k) + 6, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    else if (f.k === 'pulse') { const r = easeOut(k) * 900; ctx.globalCompositeOperation = 'lighter'; for (const [w, a] of [[46, 0.18], [18, 0.4], [4, 1]]) { ctx.strokeStyle = '#7fe8ff'; ctx.globalAlpha = a * (1 - k); ctx.lineWidth = w; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.stroke(); } ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    else if (f.k === 'spark') { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = '#ffe9b8'; ctx.globalAlpha = 1 - k; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x - f.vx * 3, f.y - f.vy * 3); ctx.stroke(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    else if (f.k === 'chip') ship('scheggia' + f.n, 0, f.x, f.y, f.s, f.rot, Math.min(1, (1 - k) * 2.5));
    else if (f.k === 'puff') fxs('e1', 11 + Math.floor(k * 5), f.x, f.y, f.s * (0.3 + k * 0.6), f.x * 0.1 + f.life, (1 - k) * 0.45);
    else if (f.k === 'hit') glowAt('verde', f.x, f.y, 0.55 * (1 - k) + 0.2);
    else if (f.k === 'muzzle') { glowAt('ambra', f.x, f.y, (f.big ? 1.9 : 1.2) * (1 - k)); glowAt('bianco', f.x, f.y, (f.big ? 0.9 : 0.5) * (1 - k)); }
    else if (f.k === 'wing') { shadowOf('falco', 3, f.x, f.y, 40); for (const q of [-8.8, 8.8]) flame('blu', f.x + q, f.y + 52, 15, 60); ship('falco', 3, f.x, f.y); }
  }
}
// letters
const head = (t, x, y, px, c = '#eef3f8', al = 'center', edge = 'rgba(4,7,14,.9)') => { ctx.save(); ctx.translate(x, y); ctx.transform(1, 0, -0.16, 1, 0, 0); ctx.font = `400 ${px}px "Russo One",Impact,sans-serif`; ctx.textAlign = al; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.5, px * 0.2); ctx.strokeStyle = edge; ctx.strokeText(t, 0, 0); ctx.fillStyle = c; ctx.fillText(t, 0, 0); ctx.restore(); };
const body = (t, x, y, px, c = '#cfd9e5', al = 'center') => { ctx.font = `600 ${px}px Barlow,Verdana,sans-serif`; ctx.textAlign = al; ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,7,14,.9)'; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y); };
const num = n => Math.floor(n).toLocaleString('it-IT');
function drawWords() {
  for (const f of G.fx) { const k = f.t / f.life; if (f.k === 'num') { ctx.globalAlpha = Math.min(1, (1 - k) * 3); head(num(f.v), f.x, f.y, 12 + Math.min(10, f.v / 40000), '#ffd98a'); } if (f.k === 'txt') { ctx.globalAlpha = Math.min(1, (1 - k) * 3); head(f.s, clamp(f.x, 80, 400), f.y, 13); } if (f.k === 'prize') { ctx.globalAlpha = Math.min(1, k * 8, (1 - k) * 4); head(f.s, 240, 236, 24, '#ffc24d'); head('+' + num(f.v), 240, 266, 20); } ctx.globalAlpha = 1; }
  const c = G.card; if (c && UI.mode === 'play') { const a = Math.min(1, c.t / 14, (c.life - c.t) / 22), y = 250, w = 210 * easeOut(Math.min(1, c.t / 26)); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(4,7,14,.55)'; ctx.fillRect(0, y - 44, W, c.small ? 82 : 62); ctx.fillStyle = '#ffc24d'; ctx.fillRect(240 - w, y - 44, w * 2, 2); ctx.fillRect(240 - w, y + (c.small ? 36 : 16), w * 2, 2); head(c.big, 240, y, 32 - Math.max(0, c.big.length - 15) * 0.9); if (c.small) body(c.small, 240, y + 25, 17); ctx.globalAlpha = 1; }
  if (G.warn > 0) { const a = Math.min(1, G.warn / 20, (210 - G.warn) / 12), on = G.warn % 40 < 26; ctx.globalAlpha = a; for (const y of [206, 296]) { ctx.fillStyle = '#0b0d12'; ctx.fillRect(0, y, W, 16); ctx.save(); ctx.beginPath(); ctx.rect(0, y, W, 16); ctx.clip(); ctx.fillStyle = '#e8a322'; for (let x = -40 + (G.warn * (y > 250 ? 1 : -1) * 1.2 % 32 + 32) % 32; x < W + 20; x += 32) { ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x + 16, y); ctx.lineTo(x + 32, y); ctx.lineTo(x + 16, y + 16); ctx.fill(); } ctx.restore(); } if (on) head('ATTENZIONE', 240, 274, 48, '#ffb638'); ctx.globalAlpha = 1; }
  const B = G.boss; if (B) {
    const y = 9 - Math.min(0, View.top - 0), x0 = 14, w = W - 28; ctx.fillStyle = 'rgba(4,7,14,.7)'; ctx.fillRect(x0 - 1, 8, w + 2, 6); ctx.fillStyle = B.k < 0.25 ? '#ffb638' : '#e9f1fa'; ctx.fillRect(x0, 9, w * B.k, 4); head(B.name, 14, 30, 13, '#eef3f8', 'left'); for (let i = B.phase + 1; i < B.phases; i++) { ctx.fillStyle = '#ffc24d'; ctx.fillRect(86 + (i - B.phase - 1) * 11, 21, 8, 8); }
    if (B.time > 0) { const s = Math.ceil(B.time / 60); head(String(s), W - 16, 34, 20, s < 10 ? '#ffb638' : '#eef3f8', 'right'); } if (B.spell) { body(B.spell, W - 46, 31, 13, '#ffd98a', 'right'); }
  } else for (const e of G.foes) if (KIND[e.k].hp >= 300 && !e.shut && e.hp < e.max && e.y > 0) { const r = e.k === 'grande' ? 44 : 30; ctx.fillStyle = 'rgba(4,7,14,.7)'; ctx.fillRect(e.x - r, e.y - 50 - (e.k === 'mastino' ? 20 : 0), r * 2, 4); ctx.fillStyle = '#e9f1fa'; ctx.fillRect(e.x - r + 0.5, e.y - 49.5 - (e.k === 'mastino' ? 20 : 0), (r * 2 - 1) * e.hp / e.max, 3); }
  const sp = G.fx.find(f => f.k === 'spell'); if (sp) { const k = sp.t / sp.life, a = Math.min(1, k * 7, (1 - k) * 5), sl = (1 - easeOut(Math.min(1, k * 2.4))) * 300; ctx.globalAlpha = a * 0.82; ctx.fillStyle = '#05080f'; ctx.beginPath(); ctx.moveTo(0, 320); ctx.lineTo(W, 262); ctx.lineTo(W, 384); ctx.lineTo(0, 442); ctx.fill(); ctx.save(); ctx.clip(); ctx.globalAlpha = a * 0.5; ship('ariete', 0, 150 - sl * 0.4 + k * 26, 330, 1.9); ctx.restore(); ctx.globalAlpha = a; ctx.fillStyle = '#ffc24d'; ctx.beginPath(); ctx.moveTo(0, 440); ctx.lineTo(W, 382); ctx.lineTo(W, 385); ctx.lineTo(0, 443); ctx.fill(); ctx.save(); ctx.translate(W - 16 + sl, 362); ctx.rotate(-0.12); head(sp.s, 0, 0, Math.min(34, 560 / sp.s.length), '#fff', 'right'); ctx.restore(); ctx.globalAlpha = 1; }
  if (!View.col && UI.mode !== 'title') { const y = G.boss ? 56 : 20; head(num(G.score), 12, y, 17, '#eef3f8', 'left'); head('x' + G.mult.toFixed(2).replace('.', ','), 12, y + 18, 13, '#ffc24d', 'left'); }
}
let shake = 0;
function render(dt) {
  const sr = View.sr; ctx.setTransform(sr, 0, 0, sr, 0, View.top * sr); shake = Math.min(18, shake) * 0.9; if (shake > 0.3) ctx.translate(rnd2(shake * 0.5), rnd2(shake * 0.5));
  drawPlace(dt); const F = G.foes; for (const e of F) if (e.ground) drawFoe(e); if (G.nave) { for (const e of F) if (!e.ground && !e.rise) { const [n, f] = poseOf(e); shadowOf(n.slice(0, 5) === 'corvo' ? 'corvo0' : n, f, e.x, e.y, e.k === 'corvo' || e.k === 'mastino' ? 42 : 30); } drawPilot(true); } drawFx(true);
  if (G.lane) { const l = G.lane; l.t++; ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffb638'; ctx.fillRect(l.x - l.w, 0, l.w * 2, H); ctx.globalAlpha = 0.8; for (let y = (l.t * 9) % 70 - 70; y < H; y += 70) for (const q of [0]) { ctx.beginPath(); ctx.moveTo(l.x - l.w, y); ctx.lineTo(l.x, y + 26); ctx.lineTo(l.x + l.w, y); ctx.lineTo(l.x + l.w, y + 9); ctx.lineTo(l.x, y + 35); ctx.lineTo(l.x - l.w, y + 9); ctx.fill(); } ctx.globalAlpha = 1; }
  for (const i of G.items) if (i.k === 'medaglia') { glowAt('ambra', i.x, i.y, 0.8, 0.75); ship('medaglia', [0, 1, 2, 3, 2, 1][(i.t >> 2) % 6], i.x, i.y, 1.15); } else if (i.k === 'scheggia') { glowAt('ambra', i.x, i.y, 0.34); ctx.fillStyle = '#ffe2a0'; ctx.fillRect(i.x - 1.2, i.y - 1.2, 2.4, 2.4); } else { glowAt('ambra', i.x, i.y, 1.1 + Math.sin(i.t / 6) * 0.2, 0.7); ship('cassa' + i.k, 0, i.x, i.y); }
  ctx.globalCompositeOperation = 'lighter'; for (const s of G.shots) if (s.k !== 'missile') fxs('p_' + s.k, 0, s.x, s.y, 1, s.a + DOWN); ctx.globalCompositeOperation = 'source-over'; for (const s of G.shots) if (s.k === 'missile') { ship('missile', turnFrame2(s.a), s.x, s.y); glowAt('blu', s.x - Math.cos(s.a) * 10, s.y - Math.sin(s.a) * 10, 0.5); }
  for (const e of F) if (!e.ground && e.k !== 'agun' && e.k !== 'pod') drawFoe(e); for (const e of F) if (!e.ground && (e.k === 'agun' || e.k === 'pod')) drawFoe(e);
  drawFx(false); drawPilot(false); for (const b of G.beams) drawBeam(b); for (const b of G.bul) drawBullet(b); drawHeart();
  ctx.setTransform(sr, 0, 0, sr, 0, View.top * sr); if (G.flash > 0) { ctx.globalAlpha = Math.min(0.85, G.flash); ctx.fillStyle = '#fff'; ctx.fillRect(0, -View.top, W, View.vis); ctx.globalAlpha = 1; } drawWords();
}
