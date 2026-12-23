// ===== HUD =====
const HUD_SLOT_KEYS = ['Q', 'E', 'R'];

// Bottom ability row, shared by the drawing (hud.js) and the touch hit-test
// (game.js). Phones get bigger slots and no keyboard letters.
function hudSlotLayout() {
  const touch = typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE;
  const slotW = touch ? 66 : 56, gap = touch ? 10 : 8, bonusW = touch ? 48 : 40;
  const slotY = 700 - slotW - (touch ? 6 : 8);
  const x0 = (480 - (slotW * 3 + gap * 3 + bonusW)) / 2;
  return { touch, slotW, slotH: slotW, gap, bonusW, slotY, x0, odY: slotY - 24 };
}

// Fauna Selenita HUD: square pixel frames (dark ring, coloured inner line,
// cut corners), segmented crystal bars, moon phases for lives and the pixel
// icon set (icons.js). Every rect sits on whole logical pixels.
const HUDC = {
  ink: '#0c0a1f', panel: 'rgba(12,10,31,0.78)', line: '#464c8a', silver: '#c9d3ff', dim: '#7f88c9',
  cyan: '#7ef0ff', magenta: '#ff3fa4', gold: '#f2c14e', violet: '#c77dff', red: '#ff4d6d', green: '#4fe08a'
};

class HUD {
  constructor() {
    this.comboFlash = 0;
    this.shownScore = 0; // rolls toward the real score for a counter effect
  }

  // pixel frame: outer dark ring, inner coloured line, corners cut
  _frame(ctx, x, y, w, h, col = HUDC.line, fill = HUDC.panel) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    ctx.fillStyle = fill;
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    ctx.fillStyle = HUDC.ink;
    ctx.fillRect(x + 1, y - 1, w - 2, 1); ctx.fillRect(x + 1, y + h, w - 2, 1);
    ctx.fillRect(x - 1, y + 1, 1, h - 2); ctx.fillRect(x + w, y + 1, 1, h - 2);
    ctx.fillStyle = col;
    ctx.fillRect(x + 1, y, w - 2, 1); ctx.fillRect(x + 1, y + h - 1, w - 2, 1);
    ctx.fillRect(x, y + 1, 1, h - 2); ctx.fillRect(x + w - 1, y + 1, 1, h - 2);
  }

  // segmented bar: n cells filled up to ratio, the last one partly
  _cells(ctx, x, y, w, h, n, ratio, col, empty = 'rgba(70,76,138,0.35)', hi = null) {
    const gap = 1, cw = (w - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const cx = Math.round(x + i * (cw + gap)), cwr = Math.round(x + (i + 1) * (cw + gap) - gap) - cx;
      ctx.fillStyle = empty;
      ctx.fillRect(cx, y, cwr, h);
      const f = Math.max(0, Math.min(1, ratio * n - i));
      if (f > 0) {
        ctx.fillStyle = col;
        ctx.fillRect(cx, y, Math.max(1, Math.round(cwr * f)), h);
        ctx.fillStyle = hi || 'rgba(255,255,255,0.35)';
        ctx.fillRect(cx, y, Math.max(1, Math.round(cwr * f)), 1);
      }
    }
  }

  draw(ctx, gs, game) {
    // the score counter rolls toward the real score (the PC side panel reads it too)
    this.shownScore += (gs.score - this.shownScore) * 0.25;
    if (!(Math.abs(gs.score - this.shownScore) >= 1)) this.shownScore = gs.score || 0;
    // Wide screens (PC): the HUD lives in the side panels, the canvas keeps
    // only the boss bar so the playfield stays clear
    if (document.body.classList.contains('hud-wide')) {
      SideHud.update(gs, game);
      if (gs.boss) { ctx.save(); this._bossBar(ctx, gs, 480, 14); ctx.restore(); }
      return;
    }
    const W = 480;
    const now = performance.now();
    const p = gs.player;
    ctx.save();
    ctx.textBaseline = 'alphabetic';

    // ===== HULL (top-left): crystal cells, moon-phase lives, weapon =====
    const hpX = 10, hpY = 9, hpW = 126;
    const hpRatio = Math.max(0, p.hp / p.maxHp);
    const lowHp = hpRatio <= 0.3;
    const blink = lowHp && Math.sin(now * 0.012) > 0;
    this._frame(ctx, hpX - 4, hpY - 4, hpW + 8, 44, lowHp ? (blink ? HUDC.red : '#8a1a2a') : HUDC.line);
    ctx.font = gameFont(5);
    ctx.textAlign = 'left';
    ctx.fillStyle = lowHp ? HUDC.red : HUDC.dim;
    ctx.fillText('SCAFO', hpX, hpY + 5);
    ctx.textAlign = 'right';
    ctx.fillStyle = HUDC.silver;
    ctx.fillText(String(Math.ceil(Math.max(0, p.hp))), hpX + hpW, hpY + 5);
    this._cells(ctx, hpX, hpY + 8, hpW, 6, 10, hpRatio, lowHp ? HUDC.red : hpRatio <= 0.6 ? HUDC.gold : HUDC.cyan);

    // lives: one full moon each, then the phoenix flame
    for (let i = 0; i < p.lives; i++) PixelIcons.draw(ctx, 'moon', hpX + 5 + i * 11, hpY + 22, 10);
    if (p.phoenixReady) PixelIcons.draw(ctx, 'fire', hpX + 5 + p.lives * 11, hpY + 22, 10);

    // weapon level: 6 gold crystals + core progress
    const lvl = p.effectiveWeaponLevel;
    const wx = hpX + hpW - 6 * 8 + 1, wy = hpY + 19;
    for (let i = 0; i < WEAPON_MAX_LEVEL; i++) {
      const on = i < lvl, boosted = i >= p.weaponLevel && on;
      ctx.fillStyle = on ? (boosted ? '#ffe9a8' : HUDC.gold) : 'rgba(242,193,78,0.16)';
      ctx.fillRect(wx + i * 8, wy, 6, 6);
      if (on) { ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(wx + i * 8, wy, 6, 1); }
    }
    if (p.weaponLevel < WEAPON_MAX_LEVEL) {
      ctx.fillStyle = 'rgba(242,193,78,0.16)';
      ctx.fillRect(wx, wy + 8, 6 * 8 - 2, 2);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(wx, wy + 8, Math.round((6 * 8 - 2) * (p.cores / p.coresForNext)), 2);
    } else {
      ctx.font = gameFont(4); ctx.textAlign = 'right'; ctx.fillStyle = '#ffe9a8';
      ctx.fillText('MAX', hpX + hpW, wy + 13);
    }

    // ===== WAVE + SCORE (top-center): on a dark panel so enemies and
    // explosions passing behind never hide it =====
    // (during a boss the panel stops above the boss bar, which keeps its place)
    this._frame(ctx, W / 2 - 70, 3, 140, gs.boss ? 31 : 39, gs.odTimer > 0 ? HUDC.gold : HUDC.line);
    ctx.textAlign = 'center';
    ctx.font = gameFont(6);
    ctx.fillStyle = HUDC.cyan;
    ctx.fillText(gs.waveName || `WAVE ${gs.wave}`, W / 2, 13);
    ctx.font = gameFont(11);
    const scoreText = Math.round(this.shownScore).toLocaleString(I18N.locale);
    ctx.fillStyle = HUDC.ink;
    ctx.fillText(scoreText, W / 2 + 1, 30);
    ctx.fillStyle = gs.odTimer > 0 ? '#ffe9a8' : '#ffffff';
    ctx.fillText(scoreText, W / 2, 29);

    if (gs.boss) {
      this._bossBar(ctx, gs, W, 38);
    } else {
      const total = gs.waveTotal || 1;
      const remaining = gs.enemies.length + (gs.spawnQueue ? gs.spawnQueue.length : 0);
      const prog = Math.max(0, total - remaining) / total;
      this._cells(ctx, (W - 130) / 2, 35, 130, 3, 13, prog, HUDC.cyan);
    }

    // ===== MULTIPLIER / CHAIN (top-right) =====
    const rx = W - 10;
    const flash = this.comboFlash > 0;
    this.comboFlash -= 16;
    let mColor = HUDC.dim;
    if (gs.mult >= 7) mColor = HUDC.magenta;
    else if (gs.mult >= 4) mColor = '#ff9a3c';
    else if (gs.mult >= 2) mColor = HUDC.gold;
    else if (gs.mult > 1) mColor = HUDC.green;
    this._frame(ctx, rx - 76, 5, 80, 48, gs.mult > 1 ? mColor : HUDC.line);
    ctx.textAlign = 'right';
    ctx.font = gameFont(flash ? 13 : 12);
    ctx.fillStyle = flash ? '#ffffff' : mColor;
    ctx.fillText(`x${gs.mult.toFixed(2)}`, rx - 3, 22);
    ctx.font = gameFont(5);
    ctx.fillStyle = HUDC.silver;
    ctx.fillText(`CHAIN ${gs.chain}`, rx - 3, 32);
    const left = gs.chain > 0 ? Math.max(0, 1 - (gs.chainTimer || 0) / (gs.chainWindow || CHAIN_WINDOW)) : 0;
    this._cells(ctx, rx - 70, 36, 67, 3, 10, left, left < 0.3 && Math.sin(now * 0.03) > 0 ? '#ffffff' : mColor);
    // Medal value
    const medalVal = MEDAL_VALUES[Math.min(gs.medalLevel, MEDAL_VALUES.length - 1)];
    PixelIcons.draw(ctx, 'medal', rx - 66, 46, 9);
    ctx.fillStyle = HUDC.gold;
    ctx.fillText(formatNumber(medalVal), rx - 3, 49);

    // ===== OVERDRIVE (above the ability slots) =====
    const L = hudSlotLayout();
    const odW = L.touch ? 240 : 196, odH = L.touch ? 8 : 6, odX = (W - odW) / 2, odY = L.odY;
    const odFull = gs.od >= 100 && gs.odTimer <= 0;
    this._frame(ctx, odX - 3, odY - 3, odW + 6, odH + 6, odFull || gs.odTimer > 0 ? HUDC.gold : HUDC.line);
    const odRatio = gs.odTimer > 0 ? gs.odTimer / OVERDRIVE_DURATION : gs.od / 100;
    this._cells(ctx, odX, odY, odW, odH, 20, odRatio, gs.odTimer > 0 ? '#ffe9a8' : HUDC.gold, 'rgba(154,106,26,0.25)');
    if (odFull || gs.odTimer > 0) FX.glow(ctx, odX + odW * odRatio, odY + 3, 12, HUDC.gold, 0.5 + Math.sin(now * 0.02) * 0.25);
    ctx.textAlign = 'center';
    ctx.font = gameFont(5);
    ctx.fillStyle = odFull ? (Math.sin(now * 0.015) > 0 ? '#ffffff' : HUDC.gold) : gs.odTimer > 0 ? '#ffe9a8' : '#9a8a5a';
    ctx.fillText(gs.odTimer > 0 ? 'OVERDRIVE x2' : odFull ? (typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE ? 'OVERDRIVE PRONTO · TOCCA QUI' : 'OVERDRIVE PRONTO · SPAZIO') : 'OVERDRIVE', W / 2, odY - 6);

    // ===== ABILITY SLOTS (bottom-center) =====
    const { slotW, slotH, gap, bonusW, slotY } = L;
    let slotX = L.x0;

    for (let i = 0; i < 3; i++) {
      const ability = gs.abilitySlots[i];
      if (ability) {
        const borderColor = RARITY_COLORS[ability.rarity] || '#aaaaaa';
        const ready = !(ability.cooldown > 0);
        if (ready && ability.readyFlash > 0) FX.glow(ctx, slotX + slotW / 2, slotY + slotH / 2, 34, borderColor, 0.7);
        this._frame(ctx, slotX, slotY, slotW, slotH, ready ? borderColor : HUDC.line, 'rgba(12,10,31,0.9)');
        if (ready) {
          // crystal corners pulse while ready
          const pulse = 0.55 + Math.sin(now * 0.006 + i) * 0.45;
          ctx.globalAlpha = pulse;
          ctx.fillStyle = borderColor;
          ctx.fillRect(slotX + 2, slotY + 2, 3, 1); ctx.fillRect(slotX + 2, slotY + 2, 1, 3);
          ctx.fillRect(slotX + slotW - 5, slotY + slotH - 3, 3, 1); ctx.fillRect(slotX + slotW - 3, slotY + slotH - 5, 1, 3);
          ctx.globalAlpha = 1;
        }
        ctx.globalAlpha = ready ? 1 : 0.5;
        const icon = GameAssets.drawAbilityIcon(ability.id, ability.rarity);
        const isz = L.touch ? 28 : 22;
        ctx.drawImage(icon, slotX + (slotW - isz) / 2, slotY + 8, isz, isz);
        ctx.globalAlpha = 1;

        // Cooldown: the slot drains from the top + seconds
        if (!ready) {
          const k = ability.cooldown / (ability.cooldownMax || 1);
          ctx.fillStyle = 'rgba(12,10,31,0.7)';
          ctx.fillRect(slotX + 1, slotY + 1, slotW - 2, Math.round((slotH - 2) * k));
          ctx.textAlign = 'center';
          ctx.font = gameFont(9);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(Math.ceil(ability.cooldown / 1000), slotX + slotW / 2, slotY + 25);
        }

        ctx.textAlign = 'center';
        ctx.font = gameFont(4);
        ctx.fillStyle = HUDC.silver;
        // cut at a word, never mid-word (wider slots on phones fit 12)
        const maxCh = L.touch ? 12 : 10;
        const full = tr(ability.name);
        const name = full.length <= maxCh ? full
          : (full.split(' ').reduce((acc, w) => ((acc ? acc + ' ' + w : w).length <= maxCh ? (acc ? acc + ' ' + w : w) : acc), '') || full.slice(0, maxCh));
        ctx.fillText(name.toUpperCase(), slotX + slotW / 2, slotY + slotH - 14);
        ctx.fillStyle = HUDC.gold;
        ctx.fillText(`LV${ability.level || 1}`, slotX + slotW / 2, slotY + slotH - 6);
      } else {
        this._frame(ctx, slotX, slotY, slotW, slotH, '#2b2b46', 'rgba(12,10,31,0.5)');
        ctx.textAlign = 'center';
        ctx.font = gameFont(5);
        ctx.fillStyle = '#3a3a5c';
        ctx.fillText('VUOTO', slotX + slotW / 2, slotY + slotH / 2 + 2);
      }

      if (!L.touch) {
        ctx.fillStyle = ability ? HUDC.line : 'rgba(70,76,138,0.35)';
        ctx.fillRect(Math.round(slotX) + 1, slotY + 1, 11, 10);
        ctx.font = gameFont(6);
        ctx.fillStyle = ability ? '#ffffff' : '#6a6a8c';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(HUD_SLOT_KEYS[i], slotX + 3, slotY + 6.5);
        ctx.textBaseline = 'alphabetic';
      }

      slotX += slotW + gap;
    }

    // Bonus slot (F): an extra ability picked up mid-run, single use
    {
      const b = gs.bonusSlot;
      const bx = slotX, by = slotY + slotH - bonusW;
      if (b) {
        const col = RARITY_COLORS[b.rarity] || HUDC.gold;
        FX.glow(ctx, bx + bonusW / 2, by + bonusW / 2, 22 + (b.flash > 0 ? 8 : 0), col, 0.3 + Math.sin(now * 0.008) * 0.12);
        this._frame(ctx, bx, by, bonusW, bonusW, HUDC.gold, 'rgba(12,10,31,0.9)');
        const bsz = L.touch ? 28 : 22;
        ctx.drawImage(GameAssets.drawAbilityIcon(b.id, b.rarity), bx + (bonusW - bsz) / 2, by + 7, bsz, bsz);
        ctx.textAlign = 'center';
        ctx.font = gameFont(4);
        ctx.fillStyle = HUDC.gold;
        ctx.fillText('x1', bx + bonusW / 2, by + bonusW - 4);
      } else {
        this._frame(ctx, bx, by, bonusW, bonusW, 'rgba(242,193,78,0.3)', 'rgba(12,10,31,0.45)');
        ctx.textAlign = 'center';
        ctx.font = gameFont(4);
        ctx.fillStyle = 'rgba(242,193,78,0.5)';
        ctx.fillText('BONUS', bx + bonusW / 2, by + bonusW / 2 + 2);
      }
      if (!L.touch) {
        ctx.fillStyle = b ? 'rgba(242,193,78,0.35)' : 'rgba(242,193,78,0.12)';
        ctx.fillRect(Math.round(bx) + 1, by + 1, 10, 9);
        ctx.font = gameFont(5);
        ctx.fillStyle = b ? '#ffffff' : '#8a7a4a';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('F', bx + 3, by + 5.5);
        ctx.textBaseline = 'alphabetic';
      }
    }

    // ===== Active effects (left, under the hull panel) =====
    let effectsY = 60;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = gameFont(5);
    for (const eff of activeEffects(gs).slice(0, 5)) {
      const label = `${eff.name} ${(Math.max(0, eff.t) / 1000).toFixed(1)}s`;
      const chipW = 14 + label.length * 5;
      const ending = eff.t < 1000 && Math.sin(now * 0.02) < 0;
      ctx.fillStyle = 'rgba(12,10,31,0.7)';
      ctx.fillRect(7, effectsY - 5, chipW, 10);
      ctx.fillStyle = ending ? '#ffffff' : eff.color;
      ctx.fillRect(10, effectsY - 2, 4, 4);
      ctx.fillStyle = HUDC.silver;
      ctx.fillText(label, 18, effectsY + 0.5);
      effectsY += 12;
    }
    ctx.textBaseline = 'alphabetic';

    // Perks taken this run (pixel icons under the multiplier panel)
    const perkIds = Object.keys(gs.perks || {});
    if (perkIds.length) {
      ctx.textAlign = 'right';
      let px = W - 12;
      for (const id of perkIds) {
        const def = PERKS[id];
        if (!def) continue;
        PixelIcons.draw(ctx, def.icon, px - 5, 64, 11);
        if (gs.perks[id] > 1) {
          ctx.font = gameFont(4);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(String(gs.perks[id]), px + 2, 72);
        }
        px -= 14;
      }
    }
    ctx.restore();
  }

  _bossBar(ctx, gs, W, by) {
    const bossBarW = 260, bossBarH = 8;
    const bx = (W - bossBarW) / 2;
    this._frame(ctx, bx - 3, by - 3, bossBarW + 6, bossBarH + 6, HUDC.magenta, 'rgba(12,10,31,0.85)');
    const bossRatio = Math.max(0, gs.boss.hp / gs.boss.maxHp);
    this._cells(ctx, bx, by, bossBarW, bossBarH, 26, bossRatio, HUDC.magenta, 'rgba(138,20,96,0.35)');
    PixelIcons.draw(ctx, 'skull', bx - 12, by + 4, 11);
    ctx.font = gameFont(5);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const bossName = typeof gs.boss._bossName === 'function' ? gs.boss._bossName() : 'MOTHERSHIP';
    ctx.fillText(bossName, W / 2, by + bossBarH / 2 + 1);
    ctx.textBaseline = 'alphabetic';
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
  const fmt = n => Math.round(n).toLocaleString(I18N.locale);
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
    if (!a) return `<div class="hs-slot is-empty" data-slot="${i}"><span class="hs-key">${key}</span><span class="hs-slot-name">${i === 3 ? 'BONUS' : 'VUOTO'}</span></div>`;
    const col = RARITY_COLORS[a.rarity] || '#aaa';
    return `<div class="hs-slot" data-slot="${i}" style="--c:${col}"><span class="hs-key">${key}</span>` +
      `<img src="${GameAssets.abilityIconURL(a.id, a.rarity)}" alt="">` +
      `<span class="hs-slot-name">${escapeHtml(a.name.toUpperCase())}</span><span class="hs-slot-lv">${i === 3 ? 'x1' : 'LV' + (a.level || 1)}</span>` +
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
    set('wave', els.wave, 'text', gs.waveName || `WAVE ${gs.wave}`);
    const total = gs.waveTotal || 1;
    const remaining = gs.enemies.length + (gs.spawnQueue ? gs.spawnQueue.length : 0);
    const prog = gs.boss ? Math.max(0, gs.boss.hp / gs.boss.maxHp) : Math.max(0, total - remaining) / total;
    set('waveBar', els.waveBar, 'style', `width:${(prog * 100).toFixed(1)}%;background:${gs.boss ? '#ff2a8a' : 'var(--arc-cyan)'}`);
    let mColor = '#8fa0c8';
    if (gs.mult >= 7) mColor = '#ff3355'; else if (gs.mult >= 4) mColor = '#ff8800'; else if (gs.mult >= 2) mColor = '#ffdd00'; else if (gs.mult > 1) mColor = '#ccff66';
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
    set('hpBar', els.hpBar, 'style', `width:${(hpR * 100).toFixed(1)}%;background:${hpR <= 0.3 ? '#ff2244' : hpR <= 0.6 ? '#ff9a3a' : '#2bff88'}`);
    set('lives', els.lives, 'html', pxi('moon').repeat(Math.max(0, p.lives)) + (p.phoenixReady ? pxi('fire') : ''));
    const lvl = p.effectiveWeaponLevel;
    let pips = '';
    for (let i = 0; i < WEAPON_MAX_LEVEL; i++) pips += `<i class="${i < lvl ? (i >= p.weaponLevel ? 'is-boost' : 'is-on') : ''}"></i>`;
    set('weapon', els.weapon, 'html', pips);
    set('cores', els.cores, 'style', `width:${p.weaponLevel >= WEAPON_MAX_LEVEL ? 100 : (100 * p.cores / p.coresForNext).toFixed(0)}%`);
    const odRatio = gs.odTimer > 0 ? gs.odTimer / OVERDRIVE_DURATION : gs.od / 100;
    const odFull = gs.od >= 100 && gs.odTimer <= 0;
    set('odBar', els.odBar, 'style', `width:${(odRatio * 100).toFixed(1)}%`);
    set('od', els.od, 'text', gs.odTimer > 0 ? 'OVERDRIVE x2' : odFull ? 'PRONTO · SPAZIO' : `${Math.floor(gs.od)}%`);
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
      : '<div class="hs-none">NESSUNO</div>');
    const perks = Object.keys(gs.perks || {}).filter(id => PERKS[id]);
    set('perks', els.perks, 'html', perks.length
      ? perks.map(id => `<span class="hs-perk" title="${escapeHtml(PERKS[id].name)}">${pxi(PERKS[id].icon)}${gs.perks[id] > 1 ? `<b>${gs.perks[id]}</b>` : ''}</span>`).join('')
      : '<div class="hs-none">DOPO OGNI BOSS</div>');
  }

  return { update };
})();
