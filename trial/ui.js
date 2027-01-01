// ===== ONE BUTTON FOR EVERYTHING =====
// Every button of the page is this one: a slab with sharp corners and a slanted edge, four states
// (still, over, pressed, off) and its own sound. Screens list their buttons while drawing.
const UI = { list: [], was: [], over: null, down: null, focus: null, mouse: null };
const ICON = {}; for (const id in ABILITIES) { const im = ICON[id] = new Image(); im.src = ABILITY_SPRITES[ABILITIES[id].icon]; }
const drawIcon = (id, x, y, px = 44) => { const im = ICON[id]; if (im.complete && im.naturalWidth) ctx.drawImage(im, Math.round(x - px / 2), Math.round(y - px / 2), px, px); };

// x, y: centre. o: { main, small, off, draw }
function button(id, label, x, y, w, h, act, o = {}) {
  const b = { id, x, y, w, h, act, off: o.off, main: o.main }; UI.list.push(b);
  const over = !o.off && (UI.over === id || (!TOUCH && !UI.mouse && UI.focus === id)), down = !o.off && UI.down === id, cut = Math.round(h * 0.3);
  const face = o.off ? '#22335f' : down ? '#e09a1c' : over ? '#ffdd8a' : o.main ? C.gold : '#2a4680', ink = o.off ? '#5f76a8' : over || down || o.main ? C.ink : C.bone, lift = down ? 0 : o.off ? 1 : over ? 5 : 3;
  const top = Math.round(y - h / 2) - lift, left = Math.round(x - w / 2), slab = (yy, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(left + cut, yy); ctx.lineTo(left + w, yy); ctx.lineTo(left + w - cut, yy + h); ctx.lineTo(left, yy + h); ctx.closePath(); ctx.fill(); };
  slab(top + lift + 4, '#070d22'); if (lift) slab(top + lift, o.main || over ? '#a8741a' : '#152650'); slab(top, face);
  if (over && !down && !o.small) { ctx.fillStyle = C.ink; ctx.fillRect(left + cut + 5, top + Math.round(h / 2) - 4, 4, 8); ctx.fillRect(left + cut + 9, top + Math.round(h / 2) - 2, 3, 4); }
  if (o.draw) { o.draw(x, top + h / 2, ink); return; }
  const size = o.small ? 9 : h > 48 ? 17 : 11.5; ctx.font = titleFont(size); ctx.textAlign = 'center'; ctx.save(); ctx.translate(x, top + h / 2 + size * 0.5); ctx.transform(1, 0, -0.17, 1, 0, 0); ctx.fillStyle = ink; ctx.fillText(label, 0, o.sub ? -5 : 0); if (o.sub) { ctx.font = textFont(6); ctx.fillText(o.sub, 0, 9); } ctx.restore();
}
UI.at = p => p && UI.was.find(b => Math.abs(p[0] - b.x) <= b.w / 2 + 4 && Math.abs(p[1] - b.y) <= b.h / 2 + 5) || null;
UI.point = (cx, cy) => { const r = cv.getBoundingClientRect(); return [(cx - r.left) / View.s, (cy - r.top) / View.s - View.top]; };
UI.move = p => { const b = UI.at(p), id = b && !b.off ? b.id : null; if (id && id !== UI.over && !UI.down) Snd.click('over'); UI.over = id; if (id) UI.focus = id; };
UI.press = p => { const b = UI.at(p); if (!b) return false; if (!b.off) UI.down = b.id; return true; };
UI.lift = p => { const id = UI.down, b = UI.at(p); UI.down = null; if (id && b && b.id === id) { Snd.click('go'); b.act(); return true; } return !!id; };
UI.fire = () => { const b = UI.was.find(q => q.id === UI.focus && !q.off) || UI.was.find(q => q.main); if (!b) return false; Snd.click('go'); b.act(); return true; };
// arrows jump to the nearest button that way
UI.step = (dx, dy) => {
  const live = UI.was.filter(b => !b.off && b.id !== 'pause'), from = live.find(b => b.id === UI.focus) || live.find(b => b.main) || live[0]; if (!from) return;
  let best = null, bd = 1e9; for (const b of live) { const x = b.x - from.x, y = b.y - from.y, along = x * dx + y * dy; if (b === from || along < 6) continue; const d = along + Math.abs(x * dy) * 2.2 + Math.abs(y * dx) * 2.2; if (d < bd) { bd = d; best = b; } }
  UI.mouse = null; UI.over = null; UI.focus = (best || from).id; if (best) Snd.click('over');
};
UI.done = () => { UI.was = UI.list; UI.list = []; if (UI.was.length && !UI.was.some(b => b.id === UI.focus)) UI.focus = (UI.was.find(b => b.main) || UI.was[0]).id; const c = UI.was.some(b => b.id !== 'pause') ? (UI.over ? 'pointer' : 'default') : 'none'; if (c !== UI.cursor) cv.style.cursor = UI.cursor = c; };

// ── What the buttons do ──────────────────────────────────────────────────────
const begin = place => { if (!SpriteBook.loaded) return; UI.over = UI.down = UI.focus = null; R.keys = {}; newRun(place); };
const setPause = on => { if (R.state !== 'play' || R.paused === on) return; R.paused = on; R.keys = {}; UI.focus = null; Music.setDuck(on ? 0.3 : 1); };
const toTitle = () => { UI.focus = null; R.paused = false; R.state = 'title'; R.boss = null; R.radio = null; R.bg = new Scenes.Journey(); Music.setDuck(1); Music.play('menu'); };
const canFull = () => document.fullscreenEnabled && !TOUCH;
const toggleFull = () => { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); };
const toggleSound = () => { window.audioMuted = !window.audioMuted; if (window.audioMuted) Music.stop(); else Music.play(R.state === 'title' ? 'menu' : R.boss ? 'boss' : 'game'); };

// ── Ability buttons on a phone: in the band under the field, or on its lower edge ─
function padSlots() { const low = View.bot > 62; return [0, 1, 2].map(i => ({ x: low ? 240 + (i - 1) * 128 : 46 + i * 66, y: low ? H + View.bot * 0.5 : H - 38, r: low ? Math.min(38, View.bot * 0.42) : 29, low })); }
function drawPads() {
  if (!TOUCH || R.state !== 'play') return;
  padSlots().forEach((p, i) => {
    const a = R.abil[i]; if (!a) return; const d = ABILITIES[a.id], ready = a.t <= 0, r = p.r, x = Math.round(p.x), y = Math.round(p.y), down = a.pop === 0 && d.cd - a.t < 0.15, passive = a.id === 'phoenix';
    if (!p.low) ctx.globalAlpha = Math.hypot(R.ship.x - x, R.ship.y - y) < 70 ? 0.25 : 0.72;
    const cut = r * 0.34, plate = (k, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - k + cut, y - k); ctx.lineTo(x + k, y - k); ctx.lineTo(x + k, y + k - cut); ctx.lineTo(x + k - cut, y + k); ctx.lineTo(x - k, y + k); ctx.lineTo(x - k, y - k + cut); ctx.closePath(); };
    plate(r + 3, C.ink); ctx.fill(); plate(r, '#1c3263'); ctx.fill();
    // it fills from below while it recharges
    if (!ready) { const k = 1 - a.t / d.cd; ctx.save(); plate(r, '#000'); ctx.clip(); ctx.fillStyle = '#345a9e'; ctx.fillRect(x - r, y + r - r * 2 * k, r * 2, r * 2 * k); ctx.restore(); }
    else { plate(r, '#3a66ad'); ctx.fill(); }
    ctx.save(); if (!ready) ctx.globalAlpha *= 0.45; drawIcon(a.id, x, y - (down ? 0 : 1)); ctx.restore();
    if (ready && !passive) { const b = a.pop > 0 && Math.floor(R.t * 10) % 2 ? '#fff3d2' : C.gold; ctx.fillStyle = b; ctx.fillRect(x - r + 8, y + r - 3, r * 2 - 16 - cut, 3); }
    ctx.globalAlpha = 1;
  });
}
const padAt = p => { if (R.state !== 'play' || R.paused) return -1; return padSlots().findIndex((q, i) => R.abil[i] && Math.abs(p[0] - q.x) < q.r + 9 && Math.abs(p[1] - q.y) < q.r + 12); };
