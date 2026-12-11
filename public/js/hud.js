// ===== HUD =====
const HUD_SLOT_KEYS = ['Q', 'E', 'R'];

class HUD {
  constructor() {
    this.comboFlash = 0;
    this.shownScore = 0; // rolls toward the real score for a counter effect
  }

  _miniShip(ctx, x, y, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 8, y + 8);
    ctx.lineTo(x + 4, y + 6);
    ctx.lineTo(x, y + 8);
    ctx.closePath();
    ctx.fill();
  }

  _panel(ctx, x, y, w, h, border = 'rgba(0,255,255,0.35)') {
    ctx.fillStyle = 'rgba(2,6,20,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  draw(ctx, gs, game) {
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

    // ===== HP (top-left) =====
    const hpBarW = 130, hpBarH = 10;
    const hpX = 10, hpY = 10;
    const hpRatio = Math.max(0, p.hp / p.maxHp);
    const lowHp = hpRatio <= 0.3;
    const framePulse = lowHp ? 0.5 + Math.sin(now * 0.012) * 0.5 : 1;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(hpX - 2, hpY - 2, hpBarW + 4, hpBarH + 4);
    ctx.strokeStyle = lowHp ? `rgba(255,40,68,${framePulse})` : 'rgba(0,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(hpX - 2.5, hpY - 2.5, hpBarW + 5, hpBarH + 5);
    ctx.fillStyle = '#1a0508';
    ctx.fillRect(hpX, hpY, hpBarW, hpBarH);
    const hpGrad = ctx.createLinearGradient(hpX, 0, hpX + hpBarW, 0);
    hpGrad.addColorStop(0, '#ff2244');
    hpGrad.addColorStop(0.5, '#ff8800');
    hpGrad.addColorStop(1, '#00ff66');
    ctx.fillStyle = hpGrad;
    ctx.fillRect(hpX, hpY, hpBarW * hpRatio, hpBarH);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(hpX, hpY, hpBarW * hpRatio, 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = gameFont(5);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(`HP ${Math.ceil(Math.max(0, p.hp))}`, hpX + 3, hpY + hpBarH / 2 + 1);
    ctx.textBaseline = 'alphabetic';

    for (let i = 0; i < p.lives; i++) this._miniShip(ctx, hpX + i * 12, hpY + hpBarH + 5, '#00ffff');
    if (p.phoenixReady) {
      FX.glow(ctx, hpX + p.lives * 12 + 5, hpY + hpBarH + 9, 7, '#ff8800', 0.9);
    }

    // Weapon level: 6 pips + core progress to the next level
    const wy = hpY + hpBarH + 20;
    ctx.font = gameFont(5);
    ctx.fillStyle = '#ffb366';
    ctx.fillText('ARMA', hpX, wy + 5);
    const lvl = p.effectiveWeaponLevel;
    for (let i = 0; i < WEAPON_MAX_LEVEL; i++) {
      const px = hpX + 26 + i * 9;
      const on = i < lvl;
      const boosted = i >= p.weaponLevel && on;
      ctx.fillStyle = on ? (boosted ? '#ffee66' : '#ff9a3a') : 'rgba(255,154,58,0.15)';
      ctx.fillRect(px, wy, 7, 6);
    }
    if (p.weaponLevel < WEAPON_MAX_LEVEL) {
      const need = p.coresForNext;
      ctx.fillStyle = 'rgba(255,154,58,0.18)';
      ctx.fillRect(hpX + 26, wy + 8, 6 * 9 - 2, 2);
      ctx.fillStyle = '#ffd08a';
      ctx.fillRect(hpX + 26, wy + 8, (6 * 9 - 2) * (p.cores / need), 2);
    } else {
      ctx.fillStyle = '#ffee66';
      ctx.fillText('MAX', hpX + 26 + 6 * 9 + 2, wy + 5);
    }

    // ===== WAVE + SCORE (top-center) =====
    this.shownScore += (gs.score - this.shownScore) * 0.25;
    if (Math.abs(gs.score - this.shownScore) < 1) this.shownScore = gs.score;
    ctx.textAlign = 'center';
    ctx.font = gameFont(6);
    ctx.fillStyle = '#00e5ff';
    ctx.fillText(gs.waveName || `WAVE ${gs.wave}`, W / 2, 13);
    ctx.font = gameFont(11);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = gs.odTimer > 0 ? '#ffcc33' : '#00ffff';
    ctx.shadowBlur = 0;
    ctx.fillText(Math.round(this.shownScore).toLocaleString('it-IT'), W / 2, 29);
    ctx.shadowBlur = 0;

    if (gs.boss) {
      this._bossBar(ctx, gs, W, 38);
    } else {
      const total = gs.waveTotal || 1;
      const remaining = gs.enemies.length + (gs.spawnQueue ? gs.spawnQueue.length : 0);
      const prog = Math.max(0, total - remaining) / total;
      const wbW = 130, wbH = 4;
      const wbX = (W - wbW) / 2, wbY = 36;
      ctx.fillStyle = '#0a2230';
      ctx.fillRect(wbX, wbY, wbW, wbH);
      const wg = ctx.createLinearGradient(wbX, 0, wbX + wbW, 0);
      wg.addColorStop(0, '#00ccff');
      wg.addColorStop(1, '#00ffcc');
      ctx.fillStyle = wg;
      ctx.fillRect(wbX, wbY, wbW * prog, wbH);
    }

    // ===== MULTIPLIER / CHAIN (top-right) =====
    const rx = W - 10;
    const flash = this.comboFlash > 0;
    this.comboFlash -= 16;
    let mColor = '#8fa0c8';
    if (gs.mult >= 7) mColor = '#ff3355';
    else if (gs.mult >= 4) mColor = '#ff8800';
    else if (gs.mult >= 2) mColor = '#ffdd00';
    else if (gs.mult > 1) mColor = '#ccff66';
    ctx.textAlign = 'right';
    ctx.font = gameFont(flash ? 13 : 12);
    ctx.fillStyle = flash ? '#ffffff' : mColor;
    ctx.shadowColor = mColor;
    ctx.shadowBlur = 0;
    if (gs.mult > 1) FX.glow(ctx, rx - 30, 18, 26, mColor, 0.35);
    ctx.fillText(`×${gs.mult.toFixed(2)}`, rx, 22);
    ctx.shadowBlur = 0;
    ctx.font = gameFont(5);
    ctx.fillStyle = '#c8d0ee';
    ctx.fillText(`CHAIN ${gs.chain}`, rx, 32);
    if (gs.chain > 0) {
      const cbW = 70, cbX = rx - cbW, cbY = 36;
      const left = Math.max(0, 1 - (gs.chainTimer || 0) / (gs.chainWindow || CHAIN_WINDOW));
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(cbX, cbY, cbW, 3);
      ctx.fillStyle = left < 0.3 && Math.sin(now * 0.03) > 0 ? '#ffffff' : mColor;
      ctx.fillRect(cbX + cbW * (1 - left), cbY, cbW * left, 3);
    }
    // Medal value
    const medalVal = MEDAL_VALUES[Math.min(gs.medalLevel, MEDAL_VALUES.length - 1)];
    ctx.fillStyle = '#ffd23a';
    ctx.beginPath(); ctx.arc(rx - 52, 47, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillText(formatNumber(medalVal), rx, 50);

    // ===== OVERDRIVE (above the ability slots) =====
    const odW = 196, odH = 6, odX = (W - odW) / 2, odY = 616;
    const odFull = gs.od >= 100 && gs.odTimer <= 0;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(odX - 2, odY - 2, odW + 4, odH + 4);
    ctx.fillStyle = '#2a2208';
    ctx.fillRect(odX, odY, odW, odH);
    const odRatio = gs.odTimer > 0 ? gs.odTimer / OVERDRIVE_DURATION : gs.od / 100;
    const og = ctx.createLinearGradient(odX, 0, odX + odW, 0);
    og.addColorStop(0, '#ff8800');
    og.addColorStop(1, '#ffee44');
    ctx.fillStyle = og;
    ctx.fillRect(odX, odY, odW * odRatio, odH);
    if (odFull || gs.odTimer > 0) FX.glow(ctx, odX + odW * odRatio, odY + 3, 14, '#ffcc33', 0.7 + Math.sin(now * 0.02) * 0.3);
    ctx.textAlign = 'center';
    ctx.font = gameFont(5);
    ctx.fillStyle = odFull ? (Math.sin(now * 0.015) > 0 ? '#ffffff' : '#ffcc33') : gs.odTimer > 0 ? '#ffee66' : '#9a8a5a';
    ctx.fillText(gs.odTimer > 0 ? 'OVERDRIVE ×2' : odFull ? (typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE ? 'OVERDRIVE PRONTO · TOCCA QUI' : 'OVERDRIVE PRONTO · SPAZIO') : 'OVERDRIVE', W / 2, odY - 4);

    // ===== ABILITY SLOTS (bottom-center) =====
    const slotW = 56, slotH = 56, gap = 8;
    const bonusW = 40;
    const slotY = 700 - slotH - 8;
    const totalSlotW = slotW * 3 + gap * 3 + bonusW;
    let slotX = (W - totalSlotW) / 2;

    for (let i = 0; i < 3; i++) {
      const ability = gs.abilitySlots[i];
      if (ability) {
        const borderColor = RARITY_COLORS[ability.rarity] || '#aaaaaa';
        const ready = !(ability.cooldown > 0);

        if (ready) {
          const pulse = 0.5 + Math.sin(now * 0.006 + i) * 0.5;
          FX.glow(ctx, slotX + slotW / 2, slotY + slotH / 2, 34, borderColor, 0.25 + pulse * 0.2 + (ability.readyFlash > 0 ? 0.6 : 0));
        }
        ctx.fillStyle = 'rgba(2,4,14,0.88)';
        ctx.fillRect(slotX, slotY, slotW, slotH);
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = ready ? 1 : 0.5;
        ctx.strokeRect(slotX + 0.5, slotY + 0.5, slotW - 1, slotH - 1);

        const icon = GameAssets.drawAbilityIcon(ability.id, ability.rarity);
        ctx.drawImage(icon, slotX + (slotW - 22) / 2, slotY + 8, 22, 22);
        ctx.globalAlpha = 1;

        // Cooldown: dark sweep + seconds
        if (!ready) {
          const k = ability.cooldown / (ability.cooldownMax || 1);
          ctx.save();
          ctx.beginPath();
          ctx.rect(slotX, slotY, slotW, slotH);
          ctx.clip();
          ctx.fillStyle = 'rgba(0,0,0,0.6)';
          ctx.beginPath();
          ctx.moveTo(slotX + slotW / 2, slotY + slotH / 2);
          ctx.arc(slotX + slotW / 2, slotY + slotH / 2, slotW, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          ctx.textAlign = 'center';
          ctx.font = gameFont(9);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(Math.ceil(ability.cooldown / 1000), slotX + slotW / 2, slotY + 25);
        }

        ctx.textAlign = 'center';
        ctx.font = gameFont(4);
        ctx.fillStyle = '#ffffff';
        const name = ability.name.length > 10 ? ability.name.slice(0, 10) : ability.name;
        ctx.fillText(name.toUpperCase(), slotX + slotW / 2, slotY + slotH - 14);
        ctx.fillStyle = '#ffff00';
        ctx.fillText(`LV${ability.level || 1}`, slotX + slotW / 2, slotY + slotH - 6);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(slotX, slotY, slotW, slotH);
        ctx.save();
        ctx.strokeStyle = '#2b2b46';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(slotX + 0.5, slotY + 0.5, slotW - 1, slotH - 1);
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.font = gameFont(5);
        ctx.fillStyle = '#3a3a5c';
        ctx.fillText('VUOTO', slotX + slotW / 2, slotY + slotH / 2 + 2);
      }

      ctx.fillStyle = ability ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(slotX, slotY, 12, 11);
      ctx.font = gameFont(6);
      ctx.fillStyle = ability ? '#ffffff' : '#6a6a8c';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(HUD_SLOT_KEYS[i], slotX + 3, slotY + 6.5);
      ctx.textBaseline = 'alphabetic';

      slotX += slotW + gap;
    }

    // Bonus slot (F): an extra ability picked up mid-run, single use
    {
      const b = gs.bonusSlot;
      const bx = slotX, by = slotY + slotH - bonusW;
      if (b) {
        const col = RARITY_COLORS[b.rarity] || '#ffd23a';
        FX.glow(ctx, bx + bonusW / 2, by + bonusW / 2, 26 + (b.flash > 0 ? 8 : 0), col, 0.35 + Math.sin(now * 0.008) * 0.15);
        ctx.fillStyle = 'rgba(2,4,14,0.9)';
        ctx.fillRect(bx, by, bonusW, bonusW);
        ctx.strokeStyle = '#ffd23a';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx + 0.5, by + 0.5, bonusW - 1, bonusW - 1);
        ctx.drawImage(GameAssets.drawAbilityIcon(b.id, b.rarity), bx + 9, by + 7, 22, 22);
        ctx.textAlign = 'center';
        ctx.font = gameFont(4);
        ctx.fillStyle = '#ffd23a';
        ctx.fillText('×1', bx + bonusW / 2, by + bonusW - 4);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(bx, by, bonusW, bonusW);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,210,58,0.35)';
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(bx + 0.5, by + 0.5, bonusW - 1, bonusW - 1);
        ctx.restore();
        ctx.textAlign = 'center';
        ctx.font = gameFont(4);
        ctx.fillStyle = 'rgba(255,210,58,0.5)';
        ctx.fillText('BONUS', bx + bonusW / 2, by + bonusW / 2 + 2);
      }
      ctx.fillStyle = b ? 'rgba(255,210,58,0.3)' : 'rgba(255,210,58,0.1)';
      ctx.fillRect(bx, by, 11, 10);
      ctx.font = gameFont(5);
      ctx.fillStyle = b ? '#ffffff' : '#8a7a4a';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('F', bx + 3, by + 5.5);
      ctx.textBaseline = 'alphabetic';
    }

    // ===== Active effects (left, under the weapon) =====
    let effectsY = 72;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = gameFont(5);
    const effects = [];
    if (p.shielded)       effects.push({ name: 'SCUDO',     color: '#00ffff', t: p.shieldTimer });
    if (p.overcharge)     effects.push({ name: 'OVERCHARGE',color: '#ffff00', t: p.overchargeTimer });
    if (p.tripleShot)     effects.push({ name: 'ARMA+',     color: '#ffee66', t: p.tripleShotTimer });
    if (p.spreadShot)     effects.push({ name: 'SPREAD',    color: '#88ffff', t: p.spreadShotTimer });
    if (p.rapidFire)      effects.push({ name: 'RAPID',     color: '#ff8800', t: p.rapidFireTimer });
    if (p.laserActive)    effects.push({ name: 'LASER',     color: '#ff3366', t: p.laserTimer });
    if (p.homingShot)     effects.push({ name: 'RICERCA',   color: '#66ffcc', t: p.homingShotTimer });
    if (p.piercing && !p.overdrive) effects.push({ name: 'PERFORANTI', color: '#aaccff', t: p.piercingTimer });
    if (gs.scoreBoostTimer > 0) effects.push({ name: 'PUNTI ×2', color: '#ffdd33', t: gs.scoreBoostTimer });
    if (gs.magnetTimer > 0)     effects.push({ name: 'CALAMITA', color: '#ff66aa', t: gs.magnetTimer });
    if (p.magneticField)  effects.push({ name: 'REFLECT',   color: '#44ffff', t: p.magneticFieldTimer });
    if (gs.timeSlow)      effects.push({ name: 'SLOW',      color: '#aa44ff', t: gs.timeSlowTimer });
    if (gs.empActive)     effects.push({ name: 'EMP',       color: '#88ffff', t: gs.empTimer });

    for (const eff of effects.slice(0, 5)) {
      const label = `${eff.name} ${(Math.max(0, eff.t) / 1000).toFixed(1)}s`;
      const chipW = 14 + label.length * 5;
      const ending = eff.t < 1000 && Math.sin(now * 0.02) < 0;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(8, effectsY - 5, chipW, 10);
      ctx.fillStyle = ending ? 'rgba(255,255,255,0.9)' : eff.color;
      ctx.beginPath();
      ctx.arc(14, effectsY, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#dfe6ff';
      ctx.fillText(label, 20, effectsY + 0.5);
      effectsY += 12;
    }
    ctx.textBaseline = 'alphabetic';

    // Perks taken this run (small icons under the medal value)
    const perkIds = Object.keys(gs.perks || {});
    if (perkIds.length) {
      ctx.textAlign = 'right';
      ctx.font = '9px sans-serif';
      let px = W - 10;
      for (const id of perkIds) {
        const def = PERKS[id];
        if (!def) continue;
        ctx.fillText(def.icon, px, 66);
        if (gs.perks[id] > 1) {
          ctx.font = gameFont(4);
          ctx.fillStyle = '#ffffff';
          ctx.fillText(String(gs.perks[id]), px + 2, 70);
          ctx.font = '9px sans-serif';
        }
        px -= 14;
      }
    }
    ctx.restore();
  }

  _bossBar(ctx, gs, W, by) {
      const bossBarW = 260, bossBarH = 9;
      const bx = (W - bossBarW) / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bx - 2, by - 2, bossBarW + 4, bossBarH + 4);
      ctx.strokeStyle = 'rgba(255,0,136,0.6)';
      ctx.strokeRect(bx - 2.5, by - 2.5, bossBarW + 5, bossBarH + 5);
      ctx.fillStyle = '#2a0011';
      ctx.fillRect(bx, by, bossBarW, bossBarH);
      const bossRatio = Math.max(0, gs.boss.hp / gs.boss.maxHp);
      const bossGrad = ctx.createLinearGradient(bx, 0, bx + bossBarW, 0);
      bossGrad.addColorStop(0, '#ff0088');
      bossGrad.addColorStop(1, '#ff44ff');
      ctx.fillStyle = bossGrad;
      ctx.fillRect(bx, by, bossBarW * bossRatio, bossBarH);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let t = 0.25; t < 1; t += 0.25) ctx.fillRect(bx + bossBarW * t, by, 1, bossBarH);
      ctx.font = gameFont(5);
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      const bossName = typeof gs.boss._bossName === 'function' ? gs.boss._bossName() : 'MOTHERSHIP';
      ctx.fillText(bossName, W / 2, by + bossBarH / 2 + 1);
      ctx.textBaseline = 'alphabetic';
  }

  triggerComboFlash() { this.comboFlash = 300; }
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
    if (!a) return `<div class="hs-slot is-empty" data-slot="${i}"><span class="hs-key">${key}</span><span class="hs-slot-name">${i === 3 ? 'BONUS' : 'VUOTO'}</span></div>`;
    const col = RARITY_COLORS[a.rarity] || '#aaa';
    return `<div class="hs-slot" data-slot="${i}" style="--c:${col}"><span class="hs-key">${key}</span>` +
      `<img src="${GameAssets.abilityIconURL(a.id, a.rarity)}" alt="">` +
      `<span class="hs-slot-name">${escapeHtml(a.name.toUpperCase())}</span><span class="hs-slot-lv">${i === 3 ? '×1' : 'LV' + (a.level || 1)}</span>` +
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
    set('mult', els.mult, 'text', `×${gs.mult.toFixed(2)}`);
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
    set('lives', els.lives, 'text', '▲'.repeat(Math.max(0, p.lives)) + (p.phoenixReady ? ' ✹' : ''));
    const lvl = p.effectiveWeaponLevel;
    let pips = '';
    for (let i = 0; i < WEAPON_MAX_LEVEL; i++) pips += `<i class="${i < lvl ? (i >= p.weaponLevel ? 'is-boost' : 'is-on') : ''}"></i>`;
    set('weapon', els.weapon, 'html', pips);
    set('cores', els.cores, 'style', `width:${p.weaponLevel >= WEAPON_MAX_LEVEL ? 100 : (100 * p.cores / p.coresForNext).toFixed(0)}%`);
    const odRatio = gs.odTimer > 0 ? gs.odTimer / OVERDRIVE_DURATION : gs.od / 100;
    const odFull = gs.od >= 100 && gs.odTimer <= 0;
    set('odBar', els.odBar, 'style', `width:${(odRatio * 100).toFixed(1)}%`);
    set('od', els.od, 'text', gs.odTimer > 0 ? 'OVERDRIVE ×2' : odFull ? 'PRONTO · SPAZIO' : `${Math.floor(gs.od)}%`);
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
    const fx = [];
    if (p.shielded) fx.push(['SCUDO', '#00ffff', p.shieldTimer]);
    if (p.overcharge) fx.push(['OVERCHARGE', '#ffff00', p.overchargeTimer]);
    if (p.tripleShot) fx.push(['ARMA+', '#ffee66', p.tripleShotTimer]);
    if (p.spreadShot) fx.push(['SPREAD', '#88ffff', p.spreadShotTimer]);
    if (p.rapidFire) fx.push(['RAPID', '#ff8800', p.rapidFireTimer]);
    if (p.laserActive) fx.push(['LASER', '#ff3366', p.laserTimer]);
    if (p.homingShot) fx.push(['RICERCA', '#66ffcc', p.homingShotTimer]);
    if (p.piercing && !p.overdrive) fx.push(['PERFORANTI', '#aaccff', p.piercingTimer]);
    if (gs.scoreBoostTimer > 0) fx.push(['PUNTI ×2', '#ffdd33', gs.scoreBoostTimer]);
    if (gs.magnetTimer > 0) fx.push(['CALAMITA', '#ff66aa', gs.magnetTimer]);
    if (p.magneticField) fx.push(['REFLECT', '#44ffff', p.magneticFieldTimer]);
    if (gs.timeSlow) fx.push(['SLOW', '#aa44ff', gs.timeSlowTimer]);
    if (gs.empActive) fx.push(['EMP', '#88ffff', gs.empTimer]);
    set('fx', els.effects, 'html', fx.length
      ? fx.map(([n, c, t]) => `<div class="hs-fx${t < 1000 ? ' is-ending' : ''}"><i style="background:${c}"></i>${n}<span>${(Math.max(0, t) / 1000).toFixed(1)}s</span></div>`).join('')
      : '<div class="hs-none">NESSUNO</div>');
    const perks = Object.keys(gs.perks || {}).filter(id => PERKS[id]);
    set('perks', els.perks, 'html', perks.length
      ? perks.map(id => `<span class="hs-perk" title="${escapeHtml(PERKS[id].name)}">${PERKS[id].icon}${gs.perks[id] > 1 ? `<b>${gs.perks[id]}</b>` : ''}</span>`).join('')
      : '<div class="hs-none">DOPO OGNI BOSS</div>');
  }

  return { update };
})();
