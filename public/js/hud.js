// ===== HUD =====

// The HUD speaks the menu's language: solid ink, bone type, no boxes, no neon.
// On a PC it lives beside the playfield (SideHud). On phones the room left by
// the 480x700 playfield becomes two ink bands (GalacticGame._resizeCanvas):
// score and lives above, hull and abilities below, so nothing covers the game.
// Without that room the same rows sit over the edges of the playfield.
const HUDC = {
  ink: '#0c1638', line: '#2f4a86', silver: '#f3ecdf', dim: '#a9c0d8', dust: '#7d93b5',
  cyan: '#7fe0d2', gold: '#ffc24d', violet: '#a596f2', magenta: '#d8a8b8', green: '#9fcf8d', low: '#f3ecdf'
};

// Where the console's pieces go: four ability bays and the Overdrive tube.
// Shared by the drawing, the touch hit-test (game.js) and the tutorial.
//   tall band (most phones): the tube across the screen, big bays under it
//   short band: small bays in a row, a short tube beside them
function hudSlotLayout(padB = 0) {
  const barH = padB || 74, top = 700 + padB - barH;
  if (barH >= 184) {
    const y = top + 17 + Math.round((barH - 184) / 3);
    return { top, barH, names: true, od: { x: 12, y, w: 456, h: 44 }, bays: [0, 1, 2].map(i => ({ x: 12 + i * 182, y: y + 51, s: 92 })) };
  }
  const y = top + 11 + Math.round((barH - 11 - 60) / 2);
  return { top, barH, names: false, od: { x: 250, y: y + 8, w: 228, h: 44 }, bays: [0, 1, 2].map(i => ({ x: 6 + i * 79, y, s: 60 })) };
}

// Which piece of the console is under a point: 0-2 a bay, 4 the tube, -1 none
function consoleHit(L, x, y, pad = 6) {
  const inside = (r, w, h) => x >= r.x - pad && x <= r.x + w + pad && y >= r.y - pad && y <= r.y + h + pad;
  const i = L.bays.findIndex(b => inside(b, b.s, b.s));
  return i >= 0 ? i : inside(L.od, L.od.w, L.od.h) ? 4 : -1;
}

// ── The ship's console ───────────────────────────────────────────────────────
// Steel bays with sliding doors and a glass tube of plasma, baked by
// art/console.py. The frames have a hole: what is inside is painted here first,
// then the frame goes on top. The phone draws it under the playfield, the PC on
// its own canvas in the right panel, with the same code.
const ShipConsole = (() => {
  const LIGHT = { common: '#a9c0d8', rare: '#4fb6d8', epic: '#a596f2', legendary: '#ffc24d' };
  const DARK = [10, 18, 48];
  const cache = new Map();
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const bayer = (x, y) => [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5][(y & 3) * 4 + (x & 3)] / 16;
  const make = (key, w, h, paint) => {
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), c);
    cache.set(key, c);
    return c;
  };

  // light rising from the floor of a bay, in dithered steps of the rarity colour
  const floor = (color, n) => make(`floor${color}${n}`, n, n, x => {
    const im = x.createImageData(n, n), c = rgb(color);
    for (let py = 0; py < n; py++) for (let px = 0; px < n; px++) {
      const d = Math.hypot((px - n / 2) / n, (py - n * 1.02) / n * 0.9);
      const k = Math.min(4, Math.floor(Math.max(0, 1 - d * 1.05) * 4.6 + bayer(px, py))) / 4 * 0.8, i = (py * n + px) * 4;
      for (let j = 0; j < 3; j++) im.data[i + j] = DARK[j] + (c[j] - DARK[j]) * k;
      im.data[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
  });

  // the icon switched off: only a blue shape is left
  function off(id) {
    const src = GameAssets.drawAbilityIcon(id), key = `off${id}`;
    if (cache.has(key)) return cache.get(key);
    const x = src.getContext('2d'), d = x.getImageData(0, 0, 44, 44);
    if (!d.data.some((v, i) => i % 4 === 3 && v)) return src;       // not decoded yet
    return make(key, 44, 44, o => {
      for (let i = 0; i < d.data.length; i += 4) {
        const l = (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) / 255;
        d.data[i] = 20 + l * 34; d.data[i + 1] = 32 + l * 52; d.data[i + 2] = 74 + l * 80;
      }
      o.putImageData(d, 0, 0);
    });
  }

  // a tile of plasma, repeated along the tube; hot = Overdrive running
  const PLASMA_W = 96;
  const plasma = hot => make(`plasma${hot}`, PLASMA_W, 32, x => {
    const im = x.createImageData(PLASMA_W, 32);
    const tones = (hot ? ['#c9780f', '#ffc24d', '#ffe08a', '#fff4c8', '#ffffff'] : ['#7a3f14', '#b96a10', '#e39a26', '#ffc24d', '#ffe9ad']).map(rgb);
    for (let py = 0; py < 32; py++) for (let px = 0; px < PLASMA_W; px++) {
      const at = (px + Math.abs(py - 15) + 32) % 32, arrow = at < 13 ? 1.1 : at < 15 ? 0.5 : 0;      // arrowheads running to the right
      const pipe = 1 - Math.abs(py - 11) / 21;                                                        // round, lit from above
      const c = tones[Math.max(0, Math.min(4, Math.floor(pipe * 3.1 + arrow + bayer(px, py) * 0.7)))], i = (py * PLASMA_W + px) * 4;
      im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
  });

  const text = (ctx, str, x, y, color, edge) => {
    if (edge) { ctx.lineJoin = 'round'; ctx.lineWidth = edge; ctx.strokeStyle = HUDC.ink; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  };

  // doors and flashes move with time, one state per run
  function motion(gs, now) {
    const m = gs.console || (gs.console = { t: now, door: [0, 0, 0], was: [], flash: [0, 0, 0] });
    const dt = Math.min(60, now - m.t); m.t = now;
    [0, 1, 2].forEach(i => {
      const a = gs.abilitySlots[i], ready = !!a && !(a.cooldown > 0);
      m.door[i] = Math.max(0, Math.min(1, m.door[i] + (a ? dt : -dt) / 260));
      if (ready && m.was[i] === false) m.flash[i] = 1;
      m.was[i] = ready;
      m.flash[i] = Math.max(0, m.flash[i] - dt / 320);
      if (a) m[`last${i}`] = a;            // still inside while the doors close
    });
    return m;
  }

  function bay(ctx, b, i, gs, m, key, names) {
    const big = b.s > 70, rim = big ? 8 : 5, n = b.s - rim * 2, ix = b.x + rim, iy = b.y + rim, cx = b.x + b.s / 2;
    const live = gs.abilitySlots[i], a = live || m[`last${i}`], open = m.door[i];
    const ready = !!live && !(live.cooldown > 0), color = a ? LIGHT[a.rarity] || LIGHT.common : LIGHT.common;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a1230'; ctx.fillRect(ix, iy, n, n);
    if (open > 0 && a) {
      if (ready) ctx.drawImage(floor(color, n), ix, iy);
      const z = big ? 66 : 44, px = Math.round(cx - z / 2), py = Math.round(b.y + b.s / 2 - z / 2), icon = GameAssets.drawAbilityIcon(a.id);
      if (ready || !live) ctx.drawImage(icon, px, py, z, z);
      else {
        // recharging: the colour climbs back up the icon, row by row
        const rows = Math.round(44 * (1 - a.cooldown / (a.cooldownMax || 1))), k = z / 44;
        ctx.drawImage(off(a.id), px, py, z, z);
        if (rows > 0) ctx.drawImage(icon, 0, 44 - rows, 44, rows, px, py + (44 - rows) * k, z, rows * k);
        ctx.fillStyle = color; ctx.fillRect(ix, Math.round(py + (44 - rows) * k) - 1, n, 1.5);
        ctx.font = gameFont(big ? 22 : 16); ctx.textAlign = 'center';
        text(ctx, String(Math.ceil(a.cooldown / 1000)), cx, b.y + b.s / 2 + (big ? 15 : 11), '#ffffff', big ? 6 : 5);
      }
      if (m.flash[i] > 0) { ctx.globalAlpha = m.flash[i] * 0.85; ctx.fillStyle = '#ffffff'; ctx.fillRect(ix, iy, n, n); ctx.globalAlpha = 1; }
    }
    SpriteBook.draw(ctx, big ? 'bay' : 'bayS', Math.round(open * 3), cx, b.y + b.s / 2);
    // the lamp on the lower rim
    const lw = big ? 34 : 22, ly = b.y + b.s - (big ? 6 : 4.5);
    ctx.fillStyle = '#0a1230'; ctx.fillRect(cx - lw / 2 - 1, ly - 1, lw + 2, big ? 5 : 4);
    ctx.fillStyle = ready ? color : '#24417c'; ctx.fillRect(cx - lw / 2, ly, lw, big ? 3 : 2);
    if (key) {
      ctx.fillStyle = HUDC.ink; ctx.fillRect(b.x - 3, b.y - 3, 23, 23);
      ctx.fillStyle = HUDC.silver; ctx.fillRect(b.x - 1, b.y - 1, 19, 19);
      ctx.font = gameFont(9); ctx.textAlign = 'center'; text(ctx, key, b.x + 8.5, b.y + 15, HUDC.ink);
    }
    if (names) {
      ctx.font = gameFont(9); ctx.textAlign = 'center';
      text(ctx, live ? fit(ctx, live.name, b.s + 24) : 'Vuoto', cx, b.y + b.s + 18, live ? HUDC.silver : HUDC.dust);
    }
  }

  // cut at a word, never mid-word
  function fit(ctx, name, w) {
    let out = '';
    for (const part of tr(name).split(' ')) { const t = out ? `${out} ${part}` : part; if (out && ctx.measureText(t).width > w) break; out = t; }
    return out;
  }

  function tube(ctx, r, gs, now, keys) {
    const on = gs.odTimer > 0, full = gs.od >= 100 && !on, k = Math.max(0, Math.min(1, on ? gs.odTimer / OVERDRIVE_DURATION : gs.od / 100));
    const x = r.x + 18, y = r.y + 7, w = r.w - 36, h = r.h - 14, fw = Math.round(w * k), blink = full && Math.sin(now * 0.009) > 0;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0a1230'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1b2f66'; for (let i = 1; i < 4; i++) ctx.fillRect(Math.round(x + w * i / 4), y, 2, h);      // quarter marks
    const word = on ? 'OVERDRIVE x2' : full ? (keys ? 'PREMI SPAZIO' : 'OVERDRIVE PRONTO') : 'OVERDRIVE', cx = x + w / 2, ty = y + h / 2 + 9;
    ctx.font = gameFont(13); ctx.textAlign = 'center';
    text(ctx, word, cx, ty, HUDC.dim);
    if (fw > 0) {
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, fw, h); ctx.clip();
      const tile = plasma(on || blink), shift = Math.floor(now * (on ? 0.12 : 0.03)) % PLASMA_W;
      for (let px = x - shift; px < x + fw; px += PLASMA_W) ctx.drawImage(tile, px, y);
      text(ctx, word, cx, ty, HUDC.ink);
      ctx.restore();
      if (k < 1) { ctx.fillStyle = '#fff4c8'; ctx.fillRect(x + fw - 2, y, 2, h); }
    }
    ctx.globalAlpha = 0.28; ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 4, y + 3, w - 8, 2); ctx.globalAlpha = 1;    // the glass
    SpriteBook.draw(ctx, r.w > 300 ? 'odTube' : 'odTubeS', 0, r.x + r.w / 2, r.y + r.h / 2);
  }

  function draw(ctx, L, gs, now, keys) {
    const m = motion(gs, now);
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    tube(ctx, L.od, gs, now, keys);
    L.bays.forEach((b, i) => bay(ctx, b, i, gs, m, keys && keys[i], L.names));
    ctx.restore();
  }
  return { draw };
})();

// Centred strip under the top edge: mission objective, daily, raid, challenge
function drawObjective(ctx, gs, text, color = HUDC.silver, row = 0) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = gameFont(7);
  const y = (gs.boss ? 44 : 6) + (gs.hudOverlay ? 44 : 0) + row * 24;
  const w = Math.ceil(ctx.measureText(text).width) + 20;
  ctx.fillStyle = HUDC.ink;
  ctx.fillRect(Math.round(240 - w / 2), y, w, 21);
  ctx.fillStyle = color;
  ctx.fillText(text, 240, y + 15);
  ctx.restore();
}

class HUD {
  constructor() {
    this.comboFlash = 0;
    this.shownScore = 0; // rolls toward the real score for a counter effect
  }

  _bar(ctx, x, y, w, h, ratio, col = HUDC.silver, empty = '#27498a') {
    ctx.fillStyle = empty; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * Math.max(0, Math.min(1, ratio))), h);
  }

  _ship(ctx, x, y, on) {
    const p = [[0, -9], [2, -2], [8, 4], [8, 9], [3, 8], [2, 10], [-2, 10], [-3, 8], [-8, 9], [-8, 4], [-2, -2]];
    ctx.beginPath(); p.forEach(([a, b], i) => (i ? ctx.lineTo(x + a, y + b) : ctx.moveTo(x + a, y + b))); ctx.closePath();
    if (on) { ctx.fillStyle = HUDC.silver; ctx.fill(); } else { ctx.strokeStyle = HUDC.dust; ctx.lineWidth = 1; ctx.stroke(); }
  }

  draw(ctx, gs, game) {
    // the score counter rolls toward the real score (the PC side panel reads it too)
    this.shownScore += (gs.score - this.shownScore) * 0.25;
    if (!(Math.abs(gs.score - this.shownScore) >= 1)) this.shownScore = gs.score || 0;
    this.comboFlash -= 16;
    const T = game.padT || 0, B = game.padB || 0;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // Wide screens (PC): the HUD lives in the side panels, the canvas keeps
    // only the boss bar so the playfield stays clear
    if (document.body.classList.contains('hud-wide')) {
      gs.hudOverlay = false;
      SideHud.update(gs, game);
      if (gs.boss) this._bossBar(ctx, gs, 8);
      ctx.restore();
      return;
    }
    gs.hudOverlay = !T;
    this._top(ctx, gs, T);
    this._bottom(ctx, gs, B);
    if (gs.boss) this._bossBar(ctx, gs, T ? 8 : 50);
    this._extras(ctx, gs, T ? (gs.boss ? 52 : 16) : 96);
    ctx.restore();
  }

  // score, wave, lives, multiplier
  _top(ctx, gs, T) {
    const p = gs.player, now = performance.now(), H = T || 44, y0 = T ? -T : 0;
    if (T) { ctx.fillStyle = HUDC.ink; ctx.fillRect(0, y0, 480, H + 0.5); }
    const tall = H >= 84, base = y0 + H - (tall ? 40 : 12);
    const mult = `x${gs.mult % 1 ? gs.mult.toFixed(2).replace(/0$/, '').replace('.', ',') : gs.mult}`;
    ctx.textAlign = 'left';
    ctx.font = gameFont(tall ? 27 : 18);
    ctx.fillStyle = gs.odTimer > 0 ? HUDC.gold : HUDC.silver;
    const score = Math.round(this.shownScore).toLocaleString(I18N.locale);
    ctx.fillText(score, 16, base);
    const scoreW = ctx.measureText(score).width;
    // chain multiplier: right, before the pause button when they share the row
    const rx = tall && H >= 120 ? 464 : 416;
    ctx.textAlign = 'right';
    ctx.font = gameFont(tall ? 21 : 15);
    ctx.fillStyle = this.comboFlash > 0 ? '#ffffff' : gs.mult > 1 ? HUDC.gold : HUDC.dust;
    ctx.fillText(mult, rx, base);
    const left = gs.chain > 0 ? Math.max(0, 1 - (gs.chainTimer || 0) / (gs.chainWindow || CHAIN_WINDOW)) : 0;
    this._bar(ctx, rx - 54, base + 5, 54, 3, left, HUDC.gold);
    const row = tall ? y0 + H - 13 : base;
    let x = tall ? 16 : 16 + scoreW + 16;
    ctx.textAlign = 'left';
    ctx.font = gameFont(8);
    ctx.fillStyle = HUDC.silver;
    const wave = gs.waveName || `Wave ${gs.wave}`;
    ctx.fillText(wave, x, row);
    x += ctx.measureText(wave).width + 20;
    for (let i = 0; i < Math.max(3, p.lives); i++) this._ship(ctx, x + i * 21, row - 6, i < p.lives);
    x += Math.max(3, p.lives) * 21;
    if (p.phoenixReady) PixelIcons.draw(ctx, 'fire', x, row - 5, 12);
    if (tall) {
      ctx.textAlign = 'right';
      ctx.fillStyle = HUDC.dim;
      ctx.fillText(`Chain ${gs.chain}`, rx, row);
    }
    if (!gs.boss) {
      const total = gs.waveTotal || 1, rest = gs.enemies.length + (gs.spawnQueue ? gs.spawnQueue.length : 0);
      this._bar(ctx, 0, y0 + H - (T ? 3 : 0), 480, 3, Math.max(0, total - rest) / total, HUDC.dust, T ? '#171a20' : 'rgba(35,38,45,0.6)');
    }
  }

  // hull line, weapon steps, then the console
  _bottom(ctx, gs, B) {
    const p = gs.player, now = performance.now(), L = hudSlotLayout(B);
    ctx.fillStyle = HUDC.ink;
    ctx.fillRect(0, L.top, 480, L.barH + 1);
    const hp = Math.max(0, p.hp / p.maxHp), low = hp <= 0.3;
    this._bar(ctx, 0, L.top, 480, 7, hp, low && Math.sin(now * 0.012) > 0 ? HUDC.dust : HUDC.silver);
    // weapon: six steps on the same edge
    const lvl = p.effectiveWeaponLevel;
    for (let i = 0; i < WEAPON_MAX_LEVEL; i++) {
      ctx.fillStyle = i < lvl ? HUDC.gold : '#27498a';
      ctx.fillRect(i * 80 + (i ? 1 : 0), L.top + 9, i ? 79 : 80, 2);
    }
    if (p.weaponLevel < WEAPON_MAX_LEVEL && lvl === p.weaponLevel) {
      ctx.fillStyle = '#8a7a54'; ctx.fillRect(lvl * 80 + 1, L.top + 9, Math.round(79 * p.cores / p.coresForNext), 2);
    }
    ShipConsole.draw(ctx, L, gs, now, typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE ? null : ['Q', 'E', 'R']);
  }

  // running effects (left) and the upgrades of this run (right)
  _extras(ctx, gs, y) {
    const now = performance.now();
    ctx.textAlign = 'left';
    ctx.font = gameFont(6);
    let ey = y;
    for (const eff of activeEffects(gs).slice(0, 5)) {
      if (eff.t < 1000 && Math.sin(now * 0.02) < 0) { ey += 16; continue; }
      ctx.fillStyle = eff.color; ctx.fillRect(8, ey - 7, 3, 9);
      ctx.fillStyle = HUDC.silver;
      ctx.fillText(`${eff.name} ${(Math.max(0, eff.t) / 1000).toFixed(0)}`, 16, ey + 1);
      ey += 16;
    }
    let px = 468;
    for (const id of Object.keys(gs.perks || {})) {
      const def = PERKS[id];
      if (!def) continue;
      if (def.of) { ctx.fillStyle = HUDC.gold; ctx.fillRect(px - 12, y + 6, 14, 2); }
      PixelIcons.draw(ctx, def.icon, px - 5, y - 2, 12);
      if (gs.perks[id] > 1) { ctx.fillStyle = HUDC.silver; ctx.textAlign = 'right'; ctx.fillText(String(gs.perks[id]), px + 5, y + 13); }
      px -= 18;
    }
  }

  _bossBar(ctx, gs, y) {
    const name = typeof gs.boss._bossName === 'function' ? gs.boss._bossName() : 'MOTHERSHIP';
    const ratio = Math.max(0, gs.boss.hp / gs.boss.maxHp);
    ctx.textAlign = 'left';
    ctx.font = gameFont(12);
    ctx.fillStyle = HUDC.ink;                       // hard edge, readable on any sky
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.fillText(name, 20 + dx, y + 17 + dy);
    ctx.fillStyle = HUDC.silver;
    ctx.fillText(name, 20, y + 17);
    ctx.fillStyle = HUDC.ink; ctx.fillRect(19, y + 22, 442, 9);
    this._bar(ctx, 20, y + 23, 440, 7, ratio);
    ctx.fillStyle = HUDC.ink;                       // one notch per phase
    if (gs.bossStages) for (const k of BOSS_STAGE_AT) ctx.fillRect(Math.round(20 + 440 * k) - 1, y + 22, 3, 9);
  }

  triggerComboFlash() { this.comboFlash = 300; }
}

// Timed effects on the player and the run, shared by both HUDs
function activeEffects(gs) {
  const p = gs.player, fx = [];
  const add = (name, color, t) => fx.push({ name, color, t });
  if (p.shielded) add('SCUDO', HUDC.cyan, p.shieldTimer);
  if (p.overcharge) add('OVERCHARGE', HUDC.gold, p.overchargeTimer);
  if (p.tripleShot) add('ARMA+', '#ffe9a8', p.tripleShotTimer);
  if (p.spreadShot) add('SPREAD', HUDC.cyan, p.spreadShotTimer);
  if (p.rapidFire) add('RAPID', '#ff9a3c', p.rapidFireTimer);
  if (p.laserActive) add('LASER', HUDC.green, p.laserTimer);
  if (p.homingShot) add('RICERCA', HUDC.green, p.homingShotTimer);
  if (p.piercing && !p.overdrive) add('PERFORANTI', HUDC.silver, p.piercingTimer);
  if (gs.scoreBoostTimer > 0) add('PUNTI x2', HUDC.gold, gs.scoreBoostTimer);
  if (gs.magnetTimer > 0) add('CALAMITA', HUDC.cyan, gs.magnetTimer);
  if (p.magneticField) add('REFLECT', HUDC.cyan, p.magneticFieldTimer);
  if (gs.timeSlow) add('SLOW', HUDC.violet, gs.timeSlowTimer);
  if (gs.empActive) add('EMP', HUDC.cyan, gs.empTimer);
  return fx;
}

// ── Side panels (PC) ─────────────────────────────────────────────────────────
// On wide screens without touch the HUD moves out of the playfield into two
// arcade panels beside it (#hud-side-left / #hud-side-right in index.html).
// update() runs every frame but touches the DOM only when a value changes.
const SideHud = (() => {
  const SHIP_SVG = '<svg class="hs-ship" viewBox="0 0 18 20"><path d="M9 0l2 7 6 6v5l-5-1-1 3H7l-1-3-5 1v-5l6-6z"/></svg>';
  let els = null, game = null;
  const last = {};
  const DESK = { w: 228, h: 304, names: true, od: { x: 0, y: 4, w: 228, h: 44 }, bays: [0, 1, 2].map(i => ({ x: i === 2 ? 68 : 4 + i * 128, y: 60 + (i >> 1) * 124, s: 92 })) };
  const $ = id => document.getElementById(id);
  const set = (key, el, prop, val) => {
    if (last[key] === val) return;
    last[key] = val;
    if (prop === 'text') el.textContent = val;
    else if (prop === 'html') el.innerHTML = val;
    else if (prop === 'width') el.style.width = val;
    else if (prop === 'class') el.className = val;
    else if (prop === 'color') el.style.color = val;
    else if (prop === 'style') el.setAttribute('style', val);
  };
  const fmt = n => Math.round(n).toLocaleString(I18N.locale);
  const time = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function init() {
    els = {
      score: $('hs-score'), best: $('hs-best'), bestRow: $('hs-best-row'),
      wave: $('hs-wave'), waveBar: $('hs-wave-bar'), mult: $('hs-mult'), chain: $('hs-chain'), chainBar: $('hs-chain-bar'),
      medal: $('hs-medal'), time: $('hs-time'), kills: $('hs-kills'),
      hp: $('hs-hp'), hpBar: $('hs-hp-bar'), lives: $('hs-lives'), weapon: $('hs-weapon'), cores: $('hs-cores'),
      desk: $('hs-console'), effects: $('hs-effects'), perks: $('hs-perks')
    };
    // the console: two bays by two under the tube, a click works like the key
    els.desk.width = DESK.w * 2; els.desk.height = DESK.h * 2;
    els.ctx = els.desk.getContext('2d');
    els.desk.addEventListener('click', e => {
      if (!game || !game.gs || game.gs.gameOver) return;
      const r = els.desk.getBoundingClientRect(), i = consoleHit(DESK, (e.clientX - r.left) / r.width * DESK.w, (e.clientY - r.top) / r.height * DESK.h);
      if (i === 4) game._activateOverdrive(); else if (i >= 0) game._useAbility(i);
    });
  }

  function update(gs, g) {
    if (!els) init();
    game = g;
    const p = gs.player;
    const now = performance.now();
    // left: run
    set('score', els.score, 'text', fmt(g && g.hud ? g.hud.shownScore : gs.score));
    set('best', els.best, 'text', gs.bestScore > 0 ? fmt(Math.max(gs.bestScore, gs.score)) : '-');
    set('wave', els.wave, 'text', gs.waveName || `Wave ${gs.wave}`);
    const total = gs.waveTotal || 1;
    const remaining = gs.enemies.length + (gs.spawnQueue ? gs.spawnQueue.length : 0);
    const prog = gs.boss ? Math.max(0, gs.boss.hp / gs.boss.maxHp) : Math.max(0, total - remaining) / total;
    set('waveBar', els.waveBar, 'style', `width:${(prog * 100).toFixed(1)}%;background:${gs.boss ? '#ffc24d' : '#f3ecdf'}`);
    const mColor = gs.mult > 1 ? HUDC.gold : HUDC.dim;
    set('mult', els.mult, 'text', `x${gs.mult.toFixed(2)}`);
    set('multC', els.mult, 'color', mColor);
    set('chain', els.chain, 'text', String(gs.chain));
    const left = gs.chain > 0 ? Math.max(0, 1 - (gs.chainTimer || 0) / (gs.chainWindow || CHAIN_WINDOW)) : 0;
    set('chainBar', els.chainBar, 'style', `width:${(left * 100).toFixed(0)}%;background:${left < 0.3 && Math.sin(now * 0.03) > 0 ? '#fff' : mColor}`);
    set('medal', els.medal, 'text', formatNumber(MEDAL_VALUES[Math.min(gs.medalLevel, MEDAL_VALUES.length - 1)]));
    set('time', els.time, 'text', time(gs.time || 0));
    set('kills', els.kills, 'text', fmt(gs.enemiesKilled || 0));

    // right: ship
    const hpR = Math.max(0, p.hp / p.maxHp);
    set('hp', els.hp, 'text', `${Math.ceil(Math.max(0, p.hp))}/${p.maxHp}`);
    set('hpBar', els.hpBar, 'style', `width:${(hpR * 100).toFixed(1)}%;${hpR <= 0.3 ? 'animation:hs-blink .5s steps(2) infinite' : ''}`);
    set('lives', els.lives, 'html', SHIP_SVG.repeat(Math.max(0, p.lives)) + (p.phoenixReady ? pxi('fire') : ''));
    const lvl = p.effectiveWeaponLevel;
    let pips = '';
    for (let i = 0; i < WEAPON_MAX_LEVEL; i++) pips += `<i class="${i < lvl ? (i >= p.weaponLevel ? 'is-boost' : 'is-on') : ''}"></i>`;
    set('weapon', els.weapon, 'html', pips);
    set('cores', els.cores, 'style', `width:${p.weaponLevel >= WEAPON_MAX_LEVEL ? 100 : (100 * p.cores / p.coresForNext).toFixed(0)}%`);
    els.ctx.setTransform(2, 0, 0, 2, 0, 0);
    els.ctx.clearRect(0, 0, DESK.w, DESK.h);
    ShipConsole.draw(els.ctx, DESK, gs, now, ['Q', 'E', 'R']);

    // active effects and upgrades
    const fx = activeEffects(gs).map(e => [e.name, e.color, e.t]);
    set('fx', els.effects, 'html', fx.length
      ? fx.map(([n, c, t]) => `<div class="hs-fx${t < 1000 ? ' is-ending' : ''}"><i style="background:${c}"></i>${n}<span>${(Math.max(0, t) / 1000).toFixed(1)}s</span></div>`).join('')
      : '');
    const perks = Object.keys(gs.perks || {}).filter(id => PERKS[id]);
    set('perks', els.perks, 'html', perks.length
      ? perks.map(id => `<span class="hs-perk${PERKS[id].of ? ' is-combo' : ''}" title="${escapeHtml(PERKS[id].name)}">${pxi(PERKS[id].icon)}${gs.perks[id] > 1 ? `<b>${gs.perks[id]}</b>` : ''}</span>`).join('')
      : '');
  }

  return { update };
})();
