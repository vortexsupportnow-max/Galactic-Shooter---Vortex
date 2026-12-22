// ===== HUD =====
const HUD_SLOT_KEYS = ['Q', 'E', 'R'];

// The HUD speaks the menu's language: solid ink, bone type, no boxes, no neon.
// On a PC it lives beside the playfield (SideHud). On phones the room left by
// the 480x700 playfield becomes two ink bands (GalacticGame._resizeCanvas):
// score and lives above, hull and abilities below, so nothing covers the game.
// Without that room the same rows sit over the edges of the playfield.
const HUDC = {
  ink: '#0c1638', line: '#2f4a86', silver: '#f3ecdf', dim: '#a9c0d8', dust: '#7d93b5',
  cyan: '#7fe0d2', gold: '#ffc24d', violet: '#a596f2', magenta: '#d8a8b8', green: '#9fcf8d', low: '#f3ecdf'
};

// Bottom row: Q, E, R, bonus F and Overdrive as five round buttons. Shared by
// the drawing and the touch hit-test (game.js).
function hudSlotLayout(padB = 0) {
  const touch = typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE;
  const barH = padB || 74, top = 700 + padB - barH;
  const d = Math.min(74, barH - 30), roomy = barH >= 118;
  const cy = top + 13 + d / 2 + (roomy ? Math.min(26, (barH - 13 - d - 30) / 2) : 0);
  return { touch, top, barH, d, cy, cx: i => 48 + i * 96, colW: 96, names: roomy };
}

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
    const score = Math.round(this.shownScore).toLocaleString('it-IT');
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

  // hull line, then the five round buttons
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
    for (let i = 0; i < 3; i++) this._ability(ctx, L, i, gs.abilitySlots[i], HUD_SLOT_KEYS[i], 'Vuoto');
    this._ability(ctx, L, 3, gs.bonusSlot, 'F', 'Bonus');
    this._overdrive(ctx, L, gs, now);
  }

  // Ready = a full moon in the rarity colour; recharging = the moon waxes.
  _ability(ctx, L, i, a, key, empty) {
    const x = L.cx(i), y = L.cy, r = L.d / 2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#152a5c'; ctx.fill();
    ctx.lineWidth = 2;
    const ready = a && !(a.cooldown > 0), col = a ? RARITY_COLORS[a.rarity] || HUDC.dim : HUDC.line;
    ctx.strokeStyle = ready ? col : HUDC.line; ctx.stroke();
    ctx.textAlign = 'center';
    if (a) {
      const sz = Math.round(L.d * 0.56);
      ctx.globalAlpha = ready ? 1 : 0.35;
      ctx.drawImage(GameAssets.drawAbilityIcon(a.id, a.rarity), x - sz / 2, y - sz / 2, sz, sz);
      ctx.globalAlpha = 1;
      if (!ready) {
        const k = 1 - a.cooldown / (a.cooldownMax || 1);
        ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
        ctx.strokeStyle = HUDC.silver; ctx.lineWidth = 3; ctx.stroke();
        ctx.font = gameFont(L.d > 56 ? 17 : 13);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(Math.ceil(a.cooldown / 1000), x, y + L.d * 0.17);
      }
    }
    if (L.names) {
      ctx.font = gameFont(6);
      ctx.fillStyle = a ? HUDC.silver : HUDC.dust;
      ctx.fillText(this._short(ctx, a ? a.name : empty, 90), x, y + r + 17);
    } else if (!a) { ctx.font = gameFont(5); ctx.fillStyle = HUDC.dust; ctx.fillText(empty, x, y + 3); }
    if (!L.touch) { ctx.font = gameFont(6); ctx.fillStyle = HUDC.dim; ctx.fillText(key, x - r - 2, y - r + 8); }
  }

  _overdrive(ctx, L, gs, now) {
    const x = L.cx(4), y = L.cy, r = L.d / 2, on = gs.odTimer > 0, full = gs.od >= 100 && !on;
    const k = on ? gs.odTimer / OVERDRIVE_DURATION : gs.od / 100;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = full || on ? HUDC.gold : '#152a5c'; ctx.fill();
    ctx.strokeStyle = HUDC.line; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
    ctx.strokeStyle = full && Math.sin(now * 0.012) > 0 ? '#ffffff' : HUDC.gold; ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = gameFont(L.d > 56 ? 16 : 13);
    ctx.fillStyle = full || on ? HUDC.ink : HUDC.dim;
    ctx.fillText('x2', x, y + L.d * 0.16);
    if (L.names) { ctx.font = gameFont(6); ctx.fillStyle = full ? HUDC.gold : HUDC.silver; ctx.fillText('Overdrive', x, y + r + 17); }
  }

  // cut at a word, never mid-word
  _short(ctx, name, w) {
    let out = '';
    for (const part of name.split(' ')) { const t = out ? `${out} ${part}` : part; if (out && ctx.measureText(t).width > w) break; out = t; }
    return out;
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
  if (p.laserActive) add('LASER', HUDC.magenta, p.laserTimer);
  if (p.homingShot) add('RICERCA', HUDC.green, p.homingShotTimer);
  if (p.piercing && !p.overdrive) add('PERFORANTI', HUDC.silver, p.piercingTimer);
  if (gs.scoreBoostTimer > 0) add('PUNTI x2', HUDC.gold, gs.scoreBoostTimer);
  if (gs.magnetTimer > 0) add('CALAMITA', HUDC.magenta, gs.magnetTimer);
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
  const fmt = n => Math.round(n).toLocaleString('it-IT');
  const time = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  function init() {
    els = {
      score: $('hs-score'), best: $('hs-best'), bestRow: $('hs-best-row'),
      wave: $('hs-wave'), waveBar: $('hs-wave-bar'), mult: $('hs-mult'), chain: $('hs-chain'), chainBar: $('hs-chain-bar'),
      medal: $('hs-medal'), time: $('hs-time'), kills: $('hs-kills'),
      hp: $('hs-hp'), hpBar: $('hs-hp-bar'), lives: $('hs-lives'), weapon: $('hs-weapon'), cores: $('hs-cores'),
      od: $('hs-od'), odBar: $('hs-od-bar'), slots: $('hs-slots'), effects: $('hs-effects'), perks: $('hs-perks')
    };
    // abilities are clickable too
    els.slots.addEventListener('click', e => {
      const b = e.target.closest('[data-slot]');
      if (b && game && game.gs && !game.gs.gameOver) game._useAbility(+b.dataset.slot);
    });
    $('hs-od-box').addEventListener('click', () => { if (game && game.gs) game._activateOverdrive(); });
  }

  function slotHtml(a, i, key) {
    if (!a) return `<div class="hs-slot is-empty" data-slot="${i}"><span class="hs-key">${key}</span><span class="hs-slot-name">${i === 3 ? 'Bonus' : 'Vuoto'}</span></div>`;
    const col = RARITY_COLORS[a.rarity] || '#aaa';
    return `<div class="hs-slot" data-slot="${i}" style="--c:${col}"><span class="hs-key">${key}</span>` +
      `<img src="${GameAssets.abilityIconURL(a.id, a.rarity)}" alt="">` +
      `<span class="hs-slot-name">${escapeHtml(a.name)}</span><span class="hs-slot-lv">${i === 3 ? 'x1' : 'LV' + (a.level || 1)}</span>` +
      `<i class="hs-cd"></i><b class="hs-cd-s"></b></div>`;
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
    const odRatio = gs.odTimer > 0 ? gs.odTimer / OVERDRIVE_DURATION : gs.od / 100;
    const odFull = gs.od >= 100 && gs.odTimer <= 0;
    set('odBar', els.odBar, 'style', `width:${(odRatio * 100).toFixed(1)}%`);
    set('od', els.od, 'text', gs.odTimer > 0 ? 'attivo, x2' : odFull ? 'pronto, SPAZIO' : `${Math.floor(gs.od)}%`);
    set('odC', els.od, 'class', odFull ? 'hs-val is-blink' : 'hs-val');

    // abilities: rebuild when the loadout changes, then only the cooldowns
    const slots = [0, 1, 2].map(i => gs.abilitySlots[i]).concat([gs.bonusSlot]);
    const sig = slots.map(a => a ? a.id + (a.level || 1) : '-').join('|');
    if (last.slotsSig !== sig) {
      last.slotsSig = sig;
      els.slots.innerHTML = slots.map((a, i) => slotHtml(a, i, i < 3 ? HUD_SLOT_KEYS[i] : 'F')).join('');
      els.slotEls = [...els.slots.children];
    }
    slots.forEach((a, i) => {
      if (!a || i === 3) return;
      const el = els.slotEls[i];
      const k = a.cooldown > 0 ? a.cooldown / (a.cooldownMax || 1) : 0;
      const v = k > 0 ? `${(k * 360).toFixed(0)}|${Math.ceil(a.cooldown / 1000)}` : 'ready';
      if (last['cd' + i] === v) return;
      last['cd' + i] = v;
      el.classList.toggle('is-ready', !k);
      el.querySelector('.hs-cd').style.setProperty('--k', `${(k * 360).toFixed(0)}deg`);
      el.querySelector('.hs-cd-s').textContent = k ? Math.ceil(a.cooldown / 1000) : '';
    });

    // active effects and upgrades
    const fx = activeEffects(gs).map(e => [e.name, e.color, e.t]);
    set('fx', els.effects, 'html', fx.length
      ? fx.map(([n, c, t]) => `<div class="hs-fx${t < 1000 ? ' is-ending' : ''}"><i style="background:${c}"></i>${n}<span>${(Math.max(0, t) / 1000).toFixed(1)}s</span></div>`).join('')
      : '');
    const perks = Object.keys(gs.perks || {}).filter(id => PERKS[id]);
    set('perks', els.perks, 'html', perks.length
      ? perks.map(id => `<span class="hs-perk" title="${escapeHtml(PERKS[id].name)}">${pxi(PERKS[id].icon)}${gs.perks[id] > 1 ? `<b>${gs.perks[id]}</b>` : ''}</span>`).join('')
      : '');
  }

  return { update };
})();
