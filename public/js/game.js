// ===== GALACTIC GAME ENGINE =====
//
// Scoring (normal mode) — built so big scores come from skill, not from luck:
//  · CHAIN   every kill within 2.5s of the last extends the chain. Every 10
//            links add ×0.25 to the multiplier (max ×10). Grazes and boss hits
//            keep it alive; getting hit halves it; letting an enemy escape
//            costs a quarter of it.
//  · GRAZE   an enemy bullet that brushes past the ship's core without hitting
//            it scores, refreshes the chain and charges Overdrive.
//  · MEDALS  dropped by kills. Each one caught in a row is worth more
//            (100 → 10.000); missing one drops the medal level by 3.
//  · OVERDRIVE  fill the meter with kills and grazes, fire it (SPACE / OD):
//            6s of double score, faster piercing shots and magnet pickups.
//  · PERFECT wave without taking damage → bonus.

const CHAIN_WINDOW = 2500;
const MEDAL_VALUES = [100, 200, 300, 500, 800, 1200, 1600, 2000, 3000, 4000, 5000, 6500, 8000, 10000];
const OVERDRIVE_DURATION = 6000;
const SLOT_KEY_MAP = { q: 0, Q: 0, '1': 0, e: 1, E: 1, '2': 1, r: 2, R: 2, '3': 2 };
const BOOSTER_DROP = 0.07;        // power-ups are the common drop

class GalacticGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    // Render above the logical 480×700 playfield so everything stays crisp when
    // scaled up: 2× on desktop, 1.5× on phones (about half the pixels to fill).
    const SR = this.sceneRes = this._baseRes = (typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE) ? 1.5 : RES;
    this.canvas.width = 480 * SR;
    this.canvas.height = 700 * SR;
    this.ctx = this.canvas.getContext('2d');
    this.padT = this.padB = 0;   // HUD bands above/below the playfield (phones)
    this.hud = new HUD();
    this.animId = null;
    this.lastTime = 0;
    this.gs = null;

    this.background = new SpaceBackground();

    this._boundLoop = this._loop.bind(this);
    this._frameDue = createFrameLimiter(60);
    this._quality = 0;
    this._slowMs = 0;
    this._onSurrenderClick = this._onSurrenderClick.bind(this);
    this._setupInput();
    this.surrenderBtn = document.getElementById('btn-surrender');
    if (this.surrenderBtn) this.surrenderBtn.addEventListener('click', this._onSurrenderClick);
    // Phones have no ESC: an on-screen pause button, and RIPRENDI while paused
    this.pauseBtn = document.getElementById('btn-pause');
    this.resumeBtn = document.getElementById('btn-resume');
    const own = fn => () => { if (this.gs && !this.gs.gameOver) fn(); };
    if (this.pauseBtn) this.pauseBtn.addEventListener('click', own(() => { if (!this.gs.paused && !this.gs.perkChoice) this._pauseToggle(); }));
    if (this.resumeBtn) this.resumeBtn.addEventListener('click', own(() => { if (this.gs.paused) this._pauseToggle(); }));

    this._resizeCanvas = this._resizeCanvas.bind(this);
    this._resizeCanvas();
    window.addEventListener('resize', this._resizeCanvas);

    // Auto-pause when the tab or window loses focus mid-run
    this._padHeld = new Set();
    this._padPrev = [];
    const autoPause = () => {
      const gs = this.gs;
      if (gs && !gs.gameOver && !gs.paused && !gs.perkChoice) this._pauseToggle();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) autoPause(); });
    window.addEventListener('blur', autoPause);
  }

  // ── Adaptive quality ───────────────────────────────────────────────────────
  // If the game runs under ~40 fps for 3 seconds of play it steps down one
  // level, and again after another 3 slow seconds, for the rest of the session
  // (the saved settings are untouched):
  //   1 = scene drawn at a lower resolution, 2 = reduced effects too,
  //   3 = native resolution.
  _adaptQuality(frameMs) {
    const gs = this.gs;
    if (!gs || gs.paused || gs.gameOver || document.hidden || frameMs <= 0 || frameMs > 250) return;
    if (this._quality >= 3) return;
    this._slowMs = Math.max(0, this._slowMs + (frameMs > 25 ? frameMs : -frameMs * 0.5));
    if (this._slowMs > 3000) {
      this._slowMs = 0;
      this._quality++;
      this._applyQuality();
      if (this._quality === 1 && gs.floaters) gs.floaters.add(240, 560, 'GRAFICA ALLEGGERITA PER LA FLUIDITÀ', '#9aa3c8', 5, 2200);
    }
  }

  _applyQuality() {
    const q = this._quality;
    if (q >= 2 && window.gameSettings) window.gameSettings.lowfx = true;
    this._setSceneRes(q >= 3 ? 1 : q >= 1 ? (this._baseRes >= 2 ? 1.5 : 1.25) : this._baseRes);
  }

  // Resize the backing stores; the logical 480×700 playfield never changes
  _setSceneRes(sr) {
    if (sr === this.sceneRes) return;
    this.sceneRes = sr;
    this._sizeStore();
  }

  // Backing store = playfield + HUD bands; (0, 0) stays the playfield's corner
  _sizeStore() {
    const sr = this.sceneRes;
    this.canvas.width = Math.round(480 * sr);
    this.canvas.height = Math.round((700 + this.padT + this.padB) * sr);
    this.ctx.setTransform(sr, 0, 0, sr, 0, Math.round(this.padT * sr));
  }

  // Page position → playfield coordinates
  _toField(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (clientX - r.left) / r.width * 480, y: (clientY - r.top) / r.height * (700 + this.padT + this.padB) - this.padT };
  }

  // ── Gamepad ────────────────────────────────────────────────────────────────
  // Standard mapping: stick / d-pad move, RB or RT precise, X Y B abilities,
  // A overdrive (or pick a perk), START pause. Movement is fed through the same
  // key map as the keyboard so both modes (normal, Boss Rush) understand it.
  _pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let pad = null;
    for (const p of pads) if (p && p.connected) { pad = p; break; }
    if (!pad) {
      for (const k of this._padHeld) this.keys[k] = false;
      this._padHeld.clear();
      this._padPrev = [];
      return;
    }
    const dead = 0.35;
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    const pressed = pad.buttons.map(b => !!(b && b.pressed));
    const want = new Set();
    if (ax < -dead || pressed[14]) want.add('ArrowLeft');
    if (ax > dead || pressed[15]) want.add('ArrowRight');
    if (ay < -dead || pressed[12]) want.add('ArrowUp');
    if (ay > dead || pressed[13]) want.add('ArrowDown');
    if (pressed[5] || pressed[7]) want.add('Shift');
    for (const k of this._padHeld) if (!want.has(k)) this.keys[k] = false;
    for (const k of want) this.keys[k] = true;
    this._padHeld = want;

    const edge = i => pressed[i] && !this._padPrev[i];
    const gs = this.gs;
    this._padPrev = pressed;
    if (!gs) return;
    if (gs.gameOver) {
      if (pressed.some((p, i) => p && !this._padPrevGO?.[i])) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      this._padPrevGO = pressed;
      return;
    }
    this._padPrevGO = pressed;
    if (gs.perkChoice) {
      if (edge(14) || (ax < -0.6 && !this._padStickLatch)) this._perkKey('ArrowLeft');
      if (edge(15) || (ax > 0.6 && !this._padStickLatch)) this._perkKey('ArrowRight');
      this._padStickLatch = Math.abs(ax) > 0.6;
      if (edge(0)) this._perkKey('Enter');
      return;
    }
    if (edge(9)) this._pauseToggle();
    if (gs.paused) return;
    if (edge(2)) this._useAbility(0);
    if (edge(3)) this._useAbility(1);
    if (edge(1)) this._useAbility(2);
    if (edge(0)) this._activateOverdrive();
  }

  _resizeCanvas() {
    const wrapper = this.canvas.parentElement;
    const availW = wrapper ? wrapper.clientWidth  || window.innerWidth  : window.innerWidth;
    const availH = wrapper ? wrapper.clientHeight || window.innerHeight : window.innerHeight;
    const scale  = Math.min(availW / 480, availH / 700);
    const cw = Math.floor(480 * scale);
    // PC with room on both sides: the HUD moves into side panels (hud.js SideHud)
    const side = (availW - cw) / 2;
    const wide = !(typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE) && side >= 230;
    document.body.classList.toggle('hud-wide', wide);
    // Tall screens (phones): what the playfield leaves free becomes two ink
    // bands for the HUD, the lower one bigger for the thumbs
    const spare = wide ? 0 : Math.floor(availH / scale - 700);
    const padB = spare >= 100 ? Math.min(196, Math.max(66, Math.round(spare * 0.58))) : 0;
    const padT = padB ? spare - padB : 0;
    this.canvas.style.width  = `${cw}px`;
    this.canvas.style.height = `${Math.floor((700 + padT + padB) * scale)}px`;
    if (padT !== this.padT || padB !== this.padB || !this._sized) {
      this._sized = true;
      this.padT = padT; this.padB = padB;
      this._sizeStore();
    }
    document.body.classList.toggle('hud-bands', padT > 0);
    if (wrapper) wrapper.style.setProperty('--cw', `${cw}px`);
    if (wide && wrapper) {
      // bigger monitors: the panels grow with the screen height
      const z = Math.max(1, Math.min(1.7, availH / 1080));
      wrapper.style.setProperty('--hs-z', z.toFixed(3));
      wrapper.style.setProperty('--hs-w', `${Math.min(320 * z, Math.floor(side - 32))}px`);
      wrapper.style.setProperty('--cw', `${cw}px`);
    }
  }

  // Kick a brief screen shake. A weaker shake never cuts a stronger one short.
  _shake(mag, dur) {
    const gs = this.gs;
    if (!gs) return;
    if (window.gameSettings && window.gameSettings.shake === false) return;
    if (mag * dur < gs.shakeMag * gs.shakeTime) return;
    gs.shakeMag = mag; gs.shakeTime = dur; gs.shakeDur = dur;
  }

  _setupInput() {
    this.keys = {};
    this.touchFire = false;

    document.addEventListener('keydown', e => {
      this.keys[e.key] = true;
      if (!this.gs) return;
      // Prevent page scroll on every keydown, auto-repeats included
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      if (this.gs.perkChoice) { this._perkKey(e.key); return; }
      if (SLOT_KEY_MAP[e.key] !== undefined) this._useAbility(SLOT_KEY_MAP[e.key]);
      if (e.key === ' ' || e.key === 'x' || e.key === 'X') this._activateOverdrive();
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') this._pauseToggle();
    });
    // Pressing or releasing Shift mid-press changes a letter's case ("d" down, "D"
    // up): release both, or the ship keeps steering on its own
    document.addEventListener('keyup', e => {
      this.keys[e.key] = false;
      if (e.key.length === 1) {
        this.keys[e.key.toLowerCase()] = false;
        this.keys[e.key.toUpperCase()] = false;
      }
    });
    // Releasing keys while the window is unfocused would leave them "stuck"
    window.addEventListener('blur', () => { for (const k in this.keys) this.keys[k] = false; });

    document.querySelectorAll('.touch-ability-btn').forEach(btn => {
      btn.addEventListener('touchstart', e => {
        e.preventDefault();
        this._useAbility(parseInt(btn.dataset.slot));
      }, { passive: false });
    });
    const odBtn = document.getElementById('touch-od-btn');
    if (odBtn) {
      odBtn.addEventListener('touchstart', e => { e.preventDefault(); this._activateOverdrive(); }, { passive: false });
    }

    // Perk cards are picked by clicking / tapping them on the canvas
    const pick = e => {
      const gs = this.gs;
      if (!gs || !gs.perkChoice) return;
      const t = e.changedTouches ? e.changedTouches[0] : e;
      const { x, y } = this._toField(t.clientX, t.clientY);
      const i = this._perkCardAt(x, y);
      if (i !== -1) { e.preventDefault(); this._choosePerk(i); }
    };
    this.canvas.addEventListener('click', pick);
    this.canvas.addEventListener('touchend', pick, { passive: false });

    this.touchActive = false;
    this._setupJoystick();
  }

  // ── Perk choice ────────────────────────────────────────────────────────────

  _perkCardRect(i) {
    const w = 146, h = 250, gap = 8;
    const x0 = (480 - (w * 3 + gap * 2)) / 2;
    return { x: x0 + i * (w + gap), y: 250, w, h };
  }

  _perkCardAt(x, y) {
    const n = this.gs.perkChoice.options.length;
    for (let i = 0; i < n; i++) {
      const r = this._perkCardRect(i);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
    }
    return -1;
  }

  _perkKey(key) {
    const pc = this.gs.perkChoice;
    const n = pc.options.length;
    if (key === '1' || key === '2' || key === '3') { const i = +key - 1; if (i < n) this._choosePerk(i); return; }
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') pc.hover = (pc.hover + n - 1) % n;
    if (key === 'ArrowRight' || key === 'd' || key === 'D') pc.hover = (pc.hover + 1) % n;
    if (key === 'Enter' || key === ' ') this._choosePerk(pc.hover);
  }

  _choosePerk(i) {
    const gs = this.gs;
    const pc = gs.perkChoice;
    if (!pc || performance.now() - pc.shownAt < 500) return; // no accidental picks
    const id = pc.options[i];
    const def = PERKS[id];
    if (!def) return;
    def.apply(gs);
    gs.perks[id] = (gs.perks[id] || 0) + 1;
    gs.perkChoice = null;
    const combo = perkCombo(id);
    if (combo && gs.perks[combo.partner] && !gs.perks[combo.id]) {
      const third = PERKS[combo.id];
      third.apply(gs);
      gs.perks[combo.id] = 1;
      gs.floaters.add(240, 320, third.name, third.color, 15, 2400);
      gs.floaters.add(240, 346, third.desc, '#ffffff', 7, 2400);
      gs.particles.emit(240, 320, 60, third.color, { speed: 7, decay: 0.015 });
      gs.screenFlash = Math.max(gs.screenFlash, 0.5);
    } else
    gs.floaters.add(240, 360, def.name, def.color, 9, 1400);
    gs.particles.emit(gs.player.x, gs.player.y, 30, def.color, { speed: 5, decay: 0.025 });
    Sounds.levelup();
  }

  _renderPerkChoice(ctx, gs, now) {
    const pc = gs.perkChoice;
    ctx.save();
    this._veil(ctx, 0.84);
    ctx.textAlign = 'center';
    this._title(ctx, 'SCEGLI UN UPGRADE', 240, 206, 21);
    ctx.font = gameFont(7);
    ctx.fillStyle = HUDC.dim;
    ctx.fillText('Due che si combinano ne sbloccano un terzo', 240, 230);

    pc.options.forEach((id, i) => {
      const def = PERKS[id];
      const r = this._perkCardRect(i);
      if (!pc.shownAt) pc.shownAt = performance.now();
      const hot = pc.hover === i, cx = r.x + r.w / 2;
      const inn = Math.max(0, Math.min(1, (performance.now() - pc.shownAt - i * 80) / 260));   // dealt one by one
      const y = r.y + Math.pow(1 - inn, 3) * 90;
      ctx.globalAlpha = inn;
      // a bone slab when selected, ink otherwise; the colour stays in the icon
      ctx.fillStyle = hot ? HUDC.silver : '#1c3470';
      ctx.fillRect(r.x, y, r.w, r.h);
      ctx.font = gameFont(6);
      ctx.fillStyle = hot ? '#5f584d' : HUDC.dim;
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), r.x + 10, y + 18);
      const stacks = gs.perks[id] || 0;
      ctx.textAlign = 'right';
      if (def.max > 1) ctx.fillText(`${stacks}/${def.max}`, r.x + r.w - 10, y + 18);
      ctx.textAlign = 'center';
      ctx.fillStyle = HUDC.ink;
      ctx.beginPath(); ctx.arc(cx, y + 58, 27, 0, Math.PI * 2); ctx.fill();
      PixelIcons.draw(ctx, def.icon, cx, y + 58, 30);
      ctx.font = gameFont(10);
      ctx.fillStyle = hot ? HUDC.ink : HUDC.silver;
      const ny = this._wrapText(ctx, def.name, cx, y + 110, r.w - 14, 18);
      ctx.font = gameFont(6);
      ctx.fillStyle = hot ? '#27498a' : HUDC.dim;
      this._wrapText(ctx, def.desc, cx, ny + 20, r.w - 16, 14);
      // what it becomes with its partner: gold when this pick completes the pair
      const combo = perkCombo(id);
      if (combo && !gs.perks[combo.id]) {
        const own = !!gs.perks[combo.partner], third = PERKS[combo.id], fy = y + r.h - 54;
        ctx.fillStyle = own ? HUDC.gold : hot ? '#d8cfbd' : '#142858';
        ctx.fillRect(r.x, fy, r.w, 54);
        ctx.font = gameFont(6);
        ctx.fillStyle = own || hot ? HUDC.ink : HUDC.dim;
        if (own) {
          ctx.fillText(third.name, cx, fy + 17);
          this._wrapText(ctx, third.desc, cx, fy + 32, r.w - 10, 12);
        } else {
          PixelIcons.draw(ctx, PERKS[combo.partner].icon, r.x + 28, fy + 27, 18);
          ctx.textAlign = 'left';
          ctx.fillText('+', r.x + 9, fy + 31);
          this._wrapText(ctx, third.name, r.x + 44, fy + (ctx.measureText(tr(third.name)).width > r.w - 50 ? 24 : 31), r.w - 50, 14);
          ctx.textAlign = 'center';
        }
      }
    });
    ctx.restore();
  }

  _wrapText(ctx, text, cx, y, maxW, lineH) {
    const words = String(tr(text)).split(' ');
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, cx, y); y += lineH; line = w;
      } else line = test;
    }
    if (line) ctx.fillText(line, cx, y);
    return y;
  }

  // Touch: drag anywhere on the play area and the ship follows the finger's
  // movement 1:1 (relative, so the finger never covers the ship). Buttons keep
  // their own touches.
  _setupDrag() {
    const area = document.getElementById('screen-game');
    if (!area) return;
    let id = null, lx = 0, ly = 0, sx = 0, sy = 0, st = 0;
    const isControl = el => el && el.closest && el.closest('button, .touch-ability-btn, #btn-surrender');
    area.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) {
        if (isControl(t.target)) continue;
        // While one finger steers, a second one on a ready ability slot or the
        // full Overdrive bar fires it at once.
        if (id !== null) {
          const act = this._hudTarget(t.clientX, t.clientY);
          if (act) { act(); e.preventDefault(); }
          continue;
        }
        id = t.identifier; lx = sx = t.clientX; ly = sy = t.clientY; st = performance.now();
        if (this.gs && !this.gs.gameOver && !this.gs.perkChoice) e.preventDefault();
      }
    }, { passive: false });
    area.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        const gs = this.gs;
        if (gs && gs.player && !gs.paused) {
          const k = 480 / (this.canvas.getBoundingClientRect().width || 480) * 1.2;
          gs.player.dragDX += (t.clientX - lx) * k;
          gs.player.dragDY += (t.clientY - ly) * k;
        }
        lx = t.clientX; ly = t.clientY;
        e.preventDefault();
      }
    }, { passive: false });
    const end = e => {
      for (const t of e.changedTouches) {
        if (t.identifier !== id) continue;
        id = null;
        // A single finger: a short tap (not a drag) on a slot / the bar fires it
        if (Math.hypot(t.clientX - sx, t.clientY - sy) < 14 && performance.now() - st < 350) {
          const act = this._hudTarget(t.clientX, t.clientY);
          if (act) act();
        }
      }
    };
    area.addEventListener('touchend', end);
    area.addEventListener('touchcancel', end);
  }

  // What a touch on the HUD would do: a ready Q/E/R slot or a full Overdrive
  // (layout from hudSlotLayout in hud.js). Returns null
  // anywhere else, so that touch steers the ship.
  _hudTarget(clientX, clientY) {
    const gs = this.gs;
    if (!gs || gs.gameOver || gs.paused || gs.perkChoice) return null;
    const { x, y } = this._toField(clientX, clientY);
    const L = hudSlotLayout(this.padB);
    if (y < L.top + 4 || x < 0 || x > 480) return null;
    const i = consoleHit(L, x, y, 9);
    if (i < 0) return null;
    if (i === 4) return gs.od >= 100 && gs.odTimer <= 0 ? () => this._activateOverdrive() : null;
    const a = gs.abilitySlots[i];
    return a && !(a.cooldown > 0) ? () => this._useAbility(i) : null;
  }

  _setupJoystick() {
    this._setupDrag();
    const zone = document.getElementById('joystick-zone');
    const stick = document.getElementById('joystick-stick');
    if (!zone || !stick) return;

    let active = false, startX = 0, startY = 0;
    const maxR = 35;

    const onStart = e => {
      const rect = zone.getBoundingClientRect();
      startX = rect.left + rect.width / 2;
      startY = rect.top + rect.height / 2;
      active = true;
      this.touchActive = true;
      e.preventDefault();
      onMove(e);
    };
    const onMove = e => {
      if (!active) return;
      const t = e.touches ? e.touches[0] : e;
      let dx = t.clientX - startX;
      let dy = t.clientY - startY;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      stick.style.transform = `translate(${dx}px,${dy}px)`;
      if (this.gs) {
        this.gs.player.joystickVX = dx / maxR;
        this.gs.player.joystickVY = dy / maxR;
      }
      e.preventDefault();
    };
    const onEnd = () => {
      active = false;
      this.touchActive = false;
      stick.style.transform = '';
      if (this.gs) { this.gs.player.joystickVX = 0; this.gs.player.joystickVY = 0; }
    };

    zone.addEventListener('touchstart', onStart, { passive: false });
    zone.addEventListener('touchmove', onMove, { passive: false });
    zone.addEventListener('touchend', onEnd);
    zone.addEventListener('touchcancel', onEnd);
  }

  _makeSlot(ability) {
    if (!ability) return null;
    const level = ability.level || 1;
    return { ...ability, level, cooldown: 0, cooldownMax: getAbilityCooldown(ability.id, level) };
  }

  // `ownedAbilities` accepts either plain ids or the profile's {ability_id, level}
  // rows, so upgraded abilities are actually stronger in play.
  start(abilitySlots = [null, null, null], ownedAbilities = [], skinBoosts = null, skinColor = null, skinTrail = null, skinStripes = null, skinVisual = null, opts = {}) {
    if (this.animId) cancelAnimationFrame(this.animId);
    if (this.surrenderBtn) {
      this.surrenderBtn.disabled = false;
      this.surrenderBtn.style.display = 'none';
    }

    const player = new Player(480, 700);
    const boosts = skinBoosts || {};
    if (boosts.extra_lives > 0) player.lives += boosts.extra_lives;
    if (boosts.starting_shield) {
      player.shielded    = true;
      player.shieldTimer = 5000;
    }
    player.skinColor = skinColor || null;
    player.skinStripes = skinStripes || null;
    player.visual = skinVisual || null;
    player.bulletColor = (skinVisual && skinVisual.engine) || '#7ff3ff';

    const abilityLevels = {};
    for (const a of ownedAbilities || []) {
      if (typeof a === 'string') abilityLevels[a] = 1;
      else if (a && a.ability_id) abilityLevels[a.ability_id] = a.level || 1;
    }

    this.background = new SpaceBackground();
    this.hud.shownScore = 0;

    this.gs = {
      wave: 1,
      score: 0,
      player,
      enemies: [],
      bullets: [],
      particles: new ParticleSystem(),
      explosions: [],
      pickups: [],
      boosters: [],
      scoreBoostTimer: 0, magnetTimer: 0,
      floaters: new FloatingText(),
      lightnings: [],
      boss: null,
      abilitySlots: abilitySlots.map(a => this._makeSlot(a)),
      unlockedAbilityIds: Object.keys(abilityLevels),
      abilityLevels,
      skinBoosts: boosts,
      skinTrail: skinTrail || null,
      trailTimer: 0,
      shakeTime: 0, shakeMag: 0, shakeDur: 1,
      hitFlash: 0,
      screenFlash: 0,
      paused: false,
      gameOver: false,
      waveComplete: false,
      waveCountdown: 0,
      bossWave: false,
      bossRotation: [],
      waveLabel: null,
      sectorLabel: null,
      enemiesKilled: 0,
      coinsCollected: 0,
      gemsCollected: 0,
      waveTotal: 0,
      waveKills: 0,
      waveHit: false,
      waveTime: 0,
      perfectWaves: 0,
      lastWaveBonus: 0,
      spawnQueue: [],
      squads: [],               // hand-made formations of this wave (waves.js)
      diveTimer: 2500,
      sway: 0,
      powerScale: 1,
      // chain / score
      chain: 0, chainTimer: 0, maxChain: 0, mult: 1,
      grazes: 0,
      medalLevel: 0, medalsCollected: 0,
      od: 0, odTimer: 0,
      // run perks (picked after each boss)
      perks: {}, perkChoice: null,
      chainWindow: CHAIN_WINDOW, magnetRange: 75, cooldownMult: 1, odGainMult: 1,
      medalMissPenalty: 3, grazeMult: 1, coreChance: 0.10, waveShield: false,
      // ability effects
      timeSlow: false, timeSlowTimer: 0,
      empActive: false, empTimer: 0, bossStunTimer: 0,
      blackHole: null,
      rainOfFire: null,
      storm: null,
      snowball: null, garland: null, fireworks: null, toast: null,
      abilitiesUsed: 0,
      abilityUses: {},      // per ability, for MAESTRIA XP (sent with save-score)
      waveAnnounce: 1800,
      keys: this.keys,
      time: 0,
      bestScore: opts.bestScore || 0,
      recordBroken: false,
      // campaign tasks: ship parts drop in classic runs once Bullone's tasks are open
      partsHunt: !!opts.partsHunt,
      partsCollected: 0,
      bossKills: [],
      // "batti il mio record" link: { code, target, nickname } (social.js)
      challenge: opts.challenge || null,
      // installed app without a connection: nothing is sent or saved
      offline: !!opts.offline
    };

    this._spawnWave(1);
    // The server times the run from here (anti-cheat); save-score sends the id back
    this._runIdPromise = getToken() && !this.gs.offline ? this._requestRunId(this.gs) : Promise.resolve(null);
    this.lastTime = performance.now();
    this._syncPauseButtons();
    this._loop(this.lastTime);
  }

  // A few retries cover a flaky connection at the start of a run without
  // holding up the game, which never waits for this.
  async _requestRunId(gs) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await apiFetch('/game/start-run', { method: 'POST', body: '{}' });
      if (res.success && res.data && res.data.runId) return res.data.runId;
      if (this.gs !== gs || !getToken()) return null;
      await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)));
    }
    return null;
  }

  stop() {
    if (this.animId) cancelAnimationFrame(this.animId);
    this.animId = null;
    const hadRun = !!this.gs;
    this.gs = null;
    if (hadRun) this._syncPauseButtons();
    if (this.surrenderBtn) this.surrenderBtn.disabled = true;
  }

  async _onSurrenderClick() {
    if (!this.gs || this.gs.gameOver) return;
    const gs = this.gs;
    const confirmed = await arcadeConfirm('Vuoi arrenderti? Punteggio e progressi verranno salvati.', 'ARRENDITI');
    // The run may have ended or been replaced while the popup was open
    if (!confirmed || this.gs !== gs || gs.gameOver) return;
    this.gs.paused = false;
    this.gs.gameOver = true;
    this.gs.surrendered = true;
    this._onGameOver();
  }

  // Music follows the run: boss track while a boss is up, quieter when paused
  _syncMusic() {
    if (typeof Music === 'undefined') return;
    const gs = this.gs;
    Music.play(gs.gameOver ? 'menu' : gs.boss && gs.boss.hp > 0 ? 'boss' : 'game');
    Music.setDuck(gs.paused || gs.perkChoice ? 0.45 : 1);
  }

  _pauseToggle() {
    if (!this.gs || this.gs.gameOver) return;
    this.gs.paused = !this.gs.paused;
    if (this.surrenderBtn) this.surrenderBtn.style.display = this.gs.paused ? 'block' : 'none';
    this._syncPauseButtons();
  }

  // PAUSA (phones, while playing) / RIPRENDI (while paused) buttons
  _syncPauseButtons() {
    const gs = this.gs;
    const live = !!gs && !gs.gameOver;
    const touch = typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE;
    if (this.pauseBtn) this.pauseBtn.classList.toggle('hidden', !(live && touch && !gs.paused));
    if (this.resumeBtn) this.resumeBtn.classList.toggle('hidden', !(live && gs.paused));
  }

  _loop(now) {
    this.animId = requestAnimationFrame(this._boundLoop);
    if (!this._frameDue(now)) return;
    const dt = Math.min(now - this.lastTime, 50);
    this.lastTime = now;

    if (!this.gs) return;
    if (this.gs.gameOver !== this._pbOver || this.gs.paused !== this._pbPaused) {
      this._pbOver = this.gs.gameOver; this._pbPaused = this.gs.paused;
      this._syncPauseButtons();
    }
    this._pollGamepad();
    this._syncMusic();
    this._adaptQuality(now - (this._prevFrameAt || now));
    this._prevFrameAt = now;
    if (this.gs.perkChoice && !this.gs.gameOver) {
      this.background.update(dt);
      this.gs.particles.update(dt);
      this.gs.floaters.update(dt);
    } else if (!this.gs.paused && !this.gs.gameOver) this._update(dt, now);
    else if (this.gs.gameOver) {
      // keep the background and the last explosions alive behind the overlay
      this.background.update(dt);
      this.gs.particles.update(dt);
    }
    this._render(now);
  }

  // ── Scoring helpers ────────────────────────────────────────────────────────

  _scoreMult() {
    const gs = this.gs;
    return (gs.skinBoosts?.score_mult || 1) * (gs.odTimer > 0 ? 2 : 1) * (gs.scoreBoostTimer > 0 ? 2 : 1);
  }

  _recalcMult() {
    const gs = this.gs;
    gs.mult = Math.min(10, 1 + Math.floor(gs.chain / 10) * 0.25);
  }

  _extendChain(n = 1) {
    const gs = this.gs;
    const prevMult = gs.mult;
    gs.chain += n;
    gs.chainTimer = 0;
    gs.maxChain = Math.max(gs.maxChain, gs.chain);
    this._recalcMult();
    if (gs.mult > prevMult) {
      this.hud.triggerComboFlash();
      if (gs.mult % 1 === 0) {
        gs.floaters.add(gs.player.x, gs.player.y - 40, `x${gs.mult} CHAIN`, '#ffdd33', 8, 900);
        Sounds.powerup();
      }
    }
  }

  _cutChain(fraction) {
    const gs = this.gs;
    gs.chain = Math.floor(gs.chain * fraction);
    this._recalcMult();
  }

  _addOD(amount) {
    const gs = this.gs;
    if (gs.odTimer > 0) return;
    const was = gs.od;
    gs.od = Math.min(100, gs.od + amount * (gs.odGainMult || 1));
    if (was < 100 && gs.od >= 100) {
      gs.floaters.add(240, 600, 'OVERDRIVE PRONTO!', '#ffcc33', 8, 1400);
      Sounds.levelup();
    }
  }

  _activateOverdrive() {
    const gs = this.gs;
    if (!gs || gs.gameOver || gs.paused) return;
    if (gs.od < 100 || gs.odTimer > 0) return;
    gs.od = 0;
    gs.odTimer = OVERDRIVE_DURATION;
    gs.player.overdrive = true;
    gs.screenFlash = Math.max(gs.screenFlash, 0.5);
    gs.particles.emit(gs.player.x, gs.player.y, 50, '#ffcc33', { speed: 7, decay: 0.02 });
    gs.floaters.add(240, 330, 'OVERDRIVE!', '#ffcc33', 14, 1200);
    this._shake(5, 300);
    Sounds.levelup();
  }

  // ── Update ─────────────────────────────────────────────────────────────────

  _update(dt, now) {
    const dtF = dt / 16.667;
    const gs = this.gs;
    const p = gs.player;
    gs.time += dt;

    this.background.warp += ((gs.waveComplete ? 1 : 0) - this.background.warp) * Math.min(1, dt / 400);
    this.background.update(dt);

    // Auto-fire always
    p.shoot(now, gs.bullets);
    p.update(this.keys, dt, now);

    // Ability cooldowns
    for (const slot of gs.abilitySlots) {
      if (slot && slot.cooldown > 0) {
        slot.cooldown = Math.max(0, slot.cooldown - dt);
        if (slot.cooldown === 0) slot.readyFlash = 400;
      }
      if (slot && slot.readyFlash > 0) slot.readyFlash -= dt;
    }

    if (gs.scoreBoostTimer > 0) gs.scoreBoostTimer = Math.max(0, gs.scoreBoostTimer - dt);
    if (gs.magnetTimer > 0) gs.magnetTimer = Math.max(0, gs.magnetTimer - dt);

    // Overdrive
    if (gs.odTimer > 0) {
      gs.odTimer -= dt;
      if (gs.odTimer <= 0) { gs.odTimer = 0; p.overdrive = false; }
    }

    this._updateAbilityEffects(dt, dtF, now);

    // Bullets (enemy bullets crawl during time slow)
    const enemyDt = gs.timeSlow ? dt * 0.5 : dt;
    const near = [];
    for (let i = gs.bullets.length - 1; i >= 0; i--) {
      const b = gs.bullets[i];
      b.update(b.owner === 'enemy' ? enemyDt : dt, gs.enemies, gs.boss);
      if (b.dead) { gs.bullets.splice(i, 1); continue; }
      if (b.owner === 'enemy') near.push(b);
    }

    this._playerBulletCollisions();
    if (this._enemyBulletCollisions(near)) return;
    this._contactCollisions();

    // Shake / flashes
    if (gs.shakeTime > 0) gs.shakeTime -= dt;
    if (gs.hitFlash > 0) gs.hitFlash = Math.max(0, gs.hitFlash - dt / 400);
    if (gs.screenFlash > 0) gs.screenFlash = Math.max(0, gs.screenFlash - dt / 350);

    // Chain timer — frozen while a wave is being cleared or announced
    if (gs.chain > 0 && !gs.waveComplete && gs.waveAnnounce <= 0) {
      gs.chainTimer += dt;
      if (gs.chainTimer > gs.chainWindow) {
        if (gs.chain >= 20) gs.floaters.add(240, 120, `CHAIN ${gs.chain} PERSA`, '#ff6688', 7, 1000);
        gs.chain = 0; gs.chainTimer = 0;
        this._recalcMult();
      }
    }

    if (gs.waveAnnounce > 0) gs.waveAnnounce -= dt;
    if (!gs.waveComplete) gs.waveTime += dt;

    // Score of a share-link challenge beaten mid-run
    if (gs.challenge && !gs.challenge.mine && !gs.challengeBeaten && gs.score > gs.challenge.target) {
      gs.challengeBeaten = true;
      gs.floaters.add(240, 330, 'SFIDA VINTA!', '#4cffb0', 12, 1800);
      gs.particles.emit(240, 330, 40, '#4cffb0', { speed: 6, decay: 0.02 });
      Sounds.levelup();
    }

    // Personal best beaten mid-run
    if (!gs.recordBroken && gs.bestScore > 0 && gs.score > gs.bestScore) {
      gs.recordBroken = true;
      gs.floaters.add(240, 300, 'NUOVO RECORD!', '#ffff33', 13, 1800);
      gs.particles.emit(240, 300, 40, '#ffff66', { speed: 6, decay: 0.02 });
      Sounds.levelup();
    }

    // Spawn queue (reinforcements arrive through the wave, not all at once)
    for (let i = gs.spawnQueue.length - 1; i >= 0; i--) {
      const q = gs.spawnQueue[i];
      q.t -= dt;
      if (q.t <= 0) { gs.enemies.push(q.make()); gs.spawnQueue.splice(i, 1); }
    }

    // Hand-made waves don't make the player wait on an empty field
    if (gs.squads.length && gs.spawnQueue.length && gs.enemies.length < 2) {
      const skip = Math.min(...gs.spawnQueue.map(q => q.t)) - 350;
      if (skip > 0) for (const q of gs.spawnQueue) q.t -= skip;
    }
    for (const s of gs.squads) s.update(dt * (gs.timeSlow ? 0.5 : 1), gs.bullets, p, gs.waveTime > 40000);

    // Formation sway + dives
    gs.sway = Math.sin(gs.time * 0.0011) * 34;
    this._scheduleDives(dt);

    // Enemies
    const spawned = [];
    const world = {
      sway: gs.sway,
      spawn: e => spawned.push(e),
      explode: (x, y, size, color) => { gs.explosions.push(new Explosion(x, y, size, color)); Sounds.explosion(false); },
      enemies: gs.enemies
    };
    for (let i = gs.enemies.length - 1; i >= 0; i--) {
      const e = gs.enemies[i];
      e.update(dt, gs.bullets, gs.timeSlow, p, world);
      if (e.dead) {
        gs.enemies.splice(i, 1);
        if (e.detonated) {
          gs.explosions.push(new Explosion(e.x, e.y, 0.8, '#ffaa22'));
          Sounds.explosion(false);
        } else if (!ENEMY_PASSING_TYPES.has(e.type) && e.y > 700) {
          this._onEnemyEscaped(e);
        }
      } else if (e.hp <= 0) {
        this._killEnemy(e, i);
      }
    }
    if (spawned.length) gs.enemies.push(...spawned);

    // Boss
    if (gs.boss) {
      if (gs.bossStunTimer > 0) { gs.bossStunTimer -= dt; if (gs.bossStunTimer <= 0) gs.boss.stunned = false; }
      const firstNew = gs.bullets.length;
      const busy = gs.bossStages && gs.bossStages.update(dt, this, world);   // it drives the boss while it changes phase or charges
      if (!busy) gs.boss.update(dt, gs.bullets, gs.timeSlow, p, world);
      // Boss bullets fly faster on later waves: ×1.075 at wave 10, ×1.375 at 30, cap ×1.5
      const bSpeed = 1 + Math.min(0.5, Math.max(0, gs.wave - 5) * 0.015);
      for (let i = firstNew; i < gs.bullets.length; i++) {
        const b = gs.bullets[i];
        if (b.owner === 'enemy') { b.vx *= bSpeed; b.vy *= bSpeed; }
      }
      if (gs.boss.arrived !== false) { this._bossFury(dt); this._bossEscorts(dt); }
      if (spawned.length) { gs.enemies.push(...spawned); spawned.length = 0; }
      if (gs.boss.affectPlayer && !busy) {
        // beams, gravity and body contact of the bosses in bosses.js
        const dmg = gs.boss.affectPlayer(p, dt) * (gs.threatScale || 1);
        if (dmg > 0 && p.takeDamage(dmg)) {
          this._onPlayerHit(p.x, p.y);
          if (p.hp <= 0) { this._playerDeath(); return; }
        }
      }
      if (gs.boss.hp <= 0) this._killBoss();
      else if (gs.boss.dead) gs.boss = null;
    }

    this._updatePickups(dt);
    this._updateTrail(dt);

    gs.particles.update(dt);
    gs.floaters.update(dt);
    for (let i = gs.explosions.length - 1; i >= 0; i--) {
      gs.explosions[i].update(dt);
      if (gs.explosions[i].dead) gs.explosions.splice(i, 1);
    }
    for (let i = gs.lightnings.length - 1; i >= 0; i--) { gs.lightnings[i].life -= dt; if (gs.lightnings[i].life <= 0) gs.lightnings.splice(i, 1); }

    // Wave flow
    if (!gs.waveComplete && !gs.bossWave && !gs.halted && gs.enemies.length === 0 && gs.spawnQueue.length === 0 && !gs.boss) {
      this._onWaveCleared();
    }
    if (gs.waveComplete) {
      gs.waveCountdown -= dt;
      if (gs.waveCountdown <= 0) {
        gs.waveComplete = false;
        this._advanceWave();
      }
    }
  }

  // Next wave of an endless run (the campaign overrides this with its script)
  _advanceWave() {
    const gs = this.gs;
    gs.wave++;
    gs.coinsCollected += gs.wave * 10;
    const sector = sectorForWave(gs.wave);
    if (sector !== this.background.sectorIndex) {
      this.background.setSector(sector);
      gs.sectorLabel = `SETTORE ${sector + 1}: ${SECTORS[sector].name}`;
    } else {
      gs.sectorLabel = null;
    }
    if (gs.wave % 5 === 0) {
      gs.bossWave = true;
      this._spawnBoss();
    } else {
      this._spawnWave(gs.wave);
    }
  }

  _updateAbilityEffects(dt, dtF, now) {
    const gs = this.gs;
    const p = gs.player;

    if (gs.timeSlow)    { gs.timeSlowTimer -= dt; if (gs.timeSlowTimer <= 0) gs.timeSlow = false; }
    if (gs.empActive)   { gs.empTimer -= dt; if (gs.empTimer <= 0) { gs.empActive = false; for (const e of gs.enemies) e.stunned = false; if (gs.boss) gs.boss.stunned = false; } }

    if (gs.blackHole) {
      const bh = gs.blackHole;
      bh.timer -= dt;
      for (const e of gs.enemies) {
        const dx = bh.x - e.x, dy = bh.y - e.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d < 220) {
          const pull = (1 - d / 220) * 3.2 + 0.4;
          e.x += (dx / d) * pull * dtF;
          e.y += (dy / d) * pull * dtF;
          e.hit(bh.damage * dtF, 'ability');
        }
      }
      if (gs.boss && Math.hypot(gs.boss.x - bh.x, gs.boss.y - bh.y) < 200) hurt(gs.boss, bh.damage * 0.3 * dtF);
      for (const b of gs.bullets) if (b.owner === 'enemy' && Math.hypot(b.x - bh.x, b.y - bh.y) < 50) b.dead = true;
      if (bh.timer <= 0) gs.blackHole = null;
    }

    if (gs.rainOfFire) {
      const r = gs.rainOfFire;
      r.timer -= dt; r.lastSpawn += dt;
      if (r.lastSpawn >= r.interval) {
        r.lastSpawn = 0;
        const pool = gs.enemies.filter(e => e.y > 0 && e.y < 600);
        const t = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
        const x = t ? t.x + (Math.random() - 0.5) * 20 : 20 + Math.random() * 440;
        gs.bullets.push(new Bullet(x, -10, 0, 9, r.damage, 'player', { style: 'missile' }));
      }
      if (r.timer <= 0) gs.rainOfFire = null;
    }

    if (gs.storm) {
      const st = gs.storm;
      st.timer -= dt; st.lastStrike += dt;
      if (st.lastStrike >= st.interval) {
        st.lastStrike = 0;
        const targets = gs.enemies.filter(e => e.y > 0 && e.y < 700);
        if (gs.boss) targets.push(gs.boss);
        if (targets.length > 0) {
          const t = targets[Math.floor(Math.random() * targets.length)];
          hurt(t, t === gs.boss ? st.damage * 0.5 : st.damage);
          gs.particles.emit(t.x, t.y, 14, '#ffff66', { speed: 5 });
          const pts = [{ x: t.x + (Math.random() - 0.5) * 60, y: 0 }];
          for (let k = 1; k < 6; k++) pts.push({ x: t.x + (Math.random() - 0.5) * 30 * (1 - k / 6), y: t.y * (k / 6) });
          pts.push({ x: t.x, y: t.y });
          gs.lightnings.push({ pts, life: 160, max: 160, color: '#fff6a8' });
        }
      }
      if (st.timer <= 0) gs.storm = null;
    }

    if (gs.snowball || gs.garland || gs.fireworks || gs.toast) this._updateWinterAbilities(dt, dtF);

    // Midnight on New Year's Eve while playing: banner and a few bursts
    if (!gs.newYearShown && typeof WINTER_SEASON_RANGE !== 'undefined' && typeof seasonNow === 'function') {
      const d = seasonNow() - WINTER_SEASON_RANGE.newYear;
      if (d >= 0 && d < 600000) {
        gs.newYearShown = true;
        gs.floaters.add(240, 300, 'BUON 2027!', '#ffd23f', 18, 3200);
        for (let i = 0; i < 6; i++) {
          const col = ['#ffd23f', '#a596f2', '#46f0ff', '#4cffb0'][i % 4];
          gs.particles.emit(60 + Math.random() * 360, 80 + Math.random() * 260, 40, col, { speed: 6, decay: 0.012 });
        }
        Sounds.levelup();
      } else if (d >= 600000) gs.newYearShown = true;
    }

    // Laser: column above the ship
    if (p.laserActive) {
      for (const e of gs.enemies) {
        if (Math.abs(e.x - p.x) < 12 + e.width / 2 && e.y < p.y) {
          e.hit(p.laserDamage * dtF, 'ability');
          if (Math.random() < 0.3) gs.particles.emit(e.x, e.y + e.height / 2, 1, '#ff4477', { speed: 2, decay: 0.1 });
        }
      }
      if (gs.boss && Math.abs(gs.boss.x - p.x) < 34 && gs.boss.y < p.y) {
        hurt(gs.boss, p.laserDamage * dtF);
        gs.chainTimer = 0;
      }
    }

    // Drone
    if (p.droneActive) {
      p.droneLastShot += dt;
      if (p.droneLastShot >= 350) {
        const dx0 = p.x + Math.cos(p.droneAngle) * 50;
        const dy0 = p.y + Math.sin(p.droneAngle) * 50;
        const t = this._nearestTarget(dx0, dy0);
        if (t) {
          p.droneLastShot = 0;
          const a = Math.atan2(t.y - dy0, t.x - dx0);
          gs.bullets.push(new Bullet(dx0, dy0, Math.cos(a) * 9, Math.sin(a) * 9, p.droneDamage, 'player', { color: '#66ffaa' }));
        }
      }
    }

    // Vortex blades: cut enemies and bullets around the ship
    if (p.vortexActive) {
      for (const e of gs.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < 58 + e.width / 2) {
          e.hit(p.vortexDamage * dtF, 'ability');
          if (Math.random() < 0.3) gs.particles.emit(e.x, e.y, 2, '#00ffff', { speed: 3, decay: 0.06 });
        }
      }
      for (const b of gs.bullets) if (b.owner === 'enemy' && Math.hypot(b.x - p.x, b.y - p.y) < 60) {
        b.dead = true;
        gs.particles.emit(b.x, b.y, 2, '#aaffff', { speed: 2, decay: 0.08 });
      }
    }

    // Reflector: enemy bullets that get close are sent back as player bullets
    if (p.magneticField) {
      for (const b of gs.bullets) {
        if (b.owner !== 'enemy') continue;
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < 70) {
          b.owner = 'player';
          b.style = 'bolt';
          b.color = '#44ffff';
          b.damage = p.effectiveDamage * 1.5;
          b.vx = (b.x - p.x) / (d || 1) * 3;
          b.vy = -9;
          b.width = 4; b.height = 12;
          gs.particles.emit(b.x, b.y, 3, '#44ffff', { speed: 2, decay: 0.08 });
        }
      }
    }
  }

  _nearestTarget(x, y) {
    const gs = this.gs;
    let best = null, bd = Infinity;
    for (const e of gs.enemies) {
      if (e.y < 0 || e.y > 700 || e.phased) continue;
      const d = (e.x - x) * (e.x - x) + (e.y - y) * (e.y - y);
      if (d < bd) { bd = d; best = e; }
    }
    if (gs.boss) {
      const d = (gs.boss.x - x) ** 2 + (gs.boss.y - y) ** 2;
      if (d < bd) best = gs.boss;
    }
    return best;
  }

  _playerBulletCollisions() {
    const gs = this.gs;
    for (let bi = gs.bullets.length - 1; bi >= 0; bi--) {
      const b = gs.bullets[bi];
      if (b.owner !== 'player' || b.dead) continue;

      for (let ei = gs.enemies.length - 1; ei >= 0; ei--) {
        const e = gs.enemies[ei];
        if (e.hp <= 0 || e.phased || e.y < -e.height || e.y - e.height / 2 > 700) continue;
        if (e.orbs && e.orbBlock(b)) {
          gs.particles.emit(b.x, b.y, 3, '#ffd27a', { speed: 2, decay: 0.08 });
          Sounds.hit();
          b.dead = true;
          break;
        }
        if (!this._rectOverlap(b, e)) continue;
        if (b.piercing) {
          if (!b.hitSet) b.hitSet = new Set();
          if (b.hitSet.has(e)) continue;
          b.hitSet.add(e);
        }
        const dealt = e.hit(b.damage, 'bullet');
        if (dealt <= 0) {
          gs.particles.emit(b.x, b.y, 3, '#88ccff', { speed: 2, decay: 0.08 }); // shield spark
        } else {
          gs.particles.emit(b.x, b.y, 3, '#ffaa55', { speed: 2.5, decay: 0.07, angle: -Math.PI / 2, spread: 2 });
        }
        Sounds.hit();
        if (e.hp <= 0) this._killEnemy(e, ei);
        if (!b.piercing) { b.dead = true; break; }
      }

      if (!b.dead && gs.boss) {
        const boss = gs.boss;
        // Multi-part bosses decide what was hit (weak point, armour, mirror…)
        const part = boss.hitTest ? boss.hitTest(b) : (this._rectOverlap(b, boss) ? boss : null);
        if (part) {
          const dealt = boss.damagePart ? boss.damagePart(part, b.damage, b) : (boss.hp -= b.damage, b.damage);
          if (dealt > 0) {
            gs.chainTimer = Math.max(0, gs.chainTimer - 400);
            gs.particles.emit(b.x, b.y, 3, '#dbd2c1', { speed: 3, decay: 0.07 });
            Sounds.hit();
          } else {
            gs.particles.emit(b.x, b.y, 3, '#bfe8ff', { speed: 2.5, decay: 0.09 }); // blocked
          }
          b.dead = true;
          if (boss.hp <= 0) this._killBoss();
        }
      }
    }
  }

  // Returns true if the run ended this frame
  _enemyBulletCollisions(enemyBullets) {
    const gs = this.gs;
    const p = gs.player;
    let close = false;
    for (const b of enemyBullets) {
      if (b.dead || b.owner !== 'enemy') continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < 70) close = true;
      if (d < p.hitRadius + b.radius) {
        b.dead = true;
        if (p.takeDamage(b.damage * (gs.threatScale || 1))) {
          this._onPlayerHit(b.x, b.y);
          if (p.hp <= 0) { this._playerDeath(); return true; }
        }
      } else if (!b.grazed && d < p.grazeRadius && !p.shielded && p.invulnTimer <= 0) {
        // (no grazing while invulnerable: it would be free points)
        b.grazed = true;
        this._onGraze(b);
      }
    }
    p.showHitbox = close || !!(window.gameSettings && window.gameSettings.hitbox);
    return false;
  }

  _contactCollisions() {
    const gs = this.gs;
    const p = gs.player;
    for (let ei = gs.enemies.length - 1; ei >= 0; ei--) {
      const e = gs.enemies[ei];
      if (e.hp <= 0 || e.phased) continue;
      if (e.type === 'pylon' && e.beamTouches(p.x, p.y, p.hitRadius)) {
        if (p.takeDamage(e.damage * (gs.threatScale || 1))) {
          this._onPlayerHit(p.x, p.y);
          if (p.hp <= 0) { this._playerDeath(); return; }
        }
      }
      const r = e.width / 2 + 8;
      if (Math.abs(e.x - p.x) > r || Math.abs(e.y - p.y) > r) continue;
      if (e.type === 'mine') { e.detonate(gs.bullets); continue; }
      if (p.takeDamage(e.damage * (gs.threatScale || 1))) {
        this._onPlayerHit(e.x, e.y);
        if (e.type === 'kamikaze') {
          e.hp = 0;
          gs.explosions.push(new Explosion(e.x, e.y, 1.3, '#ff5522'));
          gs.enemies.splice(ei, 1);
        } else {
          e.hit(40 * gs.powerScale, 'ability'); // ramming hurts them too
        }
        if (p.hp <= 0) { this._playerDeath(); return; }
      }
    }
  }

  _onPlayerHit(x, y) {
    const gs = this.gs;
    gs.particles.emit(gs.player.x, gs.player.y, 14, '#ff2244', { speed: 4 });
    Sounds.hit();
    this._shake(6, 220);
    gs.hitFlash = 1;
    gs.waveHit = true;
    if (gs.reactiveHull) {
      this._burst(x, y, 140, 60);
      gs.player.shielded = true; gs.player.shieldTimer = Math.max(gs.player.shieldTimer, 2000);
    }
    if (gs.chain > 0) {
      this._cutChain(0.5);
      gs.floaters.add(gs.player.x, gs.player.y - 34, 'CHAIN ½', '#ff6688', 7);
    }
  }

  // Clears the enemy bullets in a circle and hurts the ships in it
  _burst(x, y, r, dmg) {
    const gs = this.gs;
    for (const b of gs.bullets) if (b.owner === 'enemy' && Math.hypot(b.x - x, b.y - y) < r) { b.dead = true; gs.particles.emit(b.x, b.y, 1, '#ffffff', { speed: 1 }); }
    for (const e of gs.enemies) if (Math.hypot(e.x - x, e.y - y) < r + e.width / 2) e.hit(dmg * gs.powerScale, 'ability');
    gs.explosions.push(new Explosion(x, y, r / 46, '#ffc24d'));
  }

  _onGraze(b) {
    const gs = this.gs;
    const p0 = gs.player;
    gs.grazes++;
    gs.chainTimer = 0;
    const pts = Math.round(40 * gs.grazeMult * gs.mult * this._scoreMult());
    gs.score += pts;
    this._addOD(3);
    gs.particles.emit(b.x, b.y, 4, '#ffffff', { speed: 3, decay: 0.08 });
    if (gs.grazeWave && gs.grazes % 10 === 0) this._burst(p0.x, p0.y, 135, 25);
    if (gs.grazes % 10 === 0) gs.floaters.add(gs.player.x + 26, gs.player.y - 10, `GRAZE ${gs.grazes}`, '#bfefff', 5, 600);
  }

  _onEnemyEscaped(e) {
    const gs = this.gs;
    if (gs.chain > 0) {
      this._cutChain(0.75);
      gs.floaters.add(Math.max(40, Math.min(440, e.x)), 680, 'MISS', '#ff6688', 6, 700);
    }
  }

  _rectOverlap(a, b) {
    const aw = (a.width || 4) / 2, ah = (a.height || 10) / 2;
    const bw = (b.width || 20) / 2, bh = (b.height || 20) / 2;
    return Math.abs(a.x - b.x) < aw + bw && Math.abs(a.y - b.y) < ah + bh;
  }

  _killEnemy(enemy, index) {
    const gs = this.gs;
    const idx = gs.enemies[index] === enemy ? index : gs.enemies.indexOf(enemy);
    if (idx === -1) return;
    gs.enemies.splice(idx, 1);

    // Mines are hazards, not ships: a little score, no kill credit
    if (enemy.type === 'mine') {
      gs.score += Math.round(enemy.score * gs.mult * this._scoreMult());
      gs.explosions.push(new Explosion(enemy.x, enemy.y, 0.5, '#ffaa22'));
      gs.chainTimer = 0;
      return;
    }

    gs.enemiesKilled++;
    gs.waveKills++;
    this._extendChain(enemy.elite ? 3 : 1);

    const base = enemy.score * (1 + (gs.wave - 1) * 0.05);
    const pts = Math.round(base * gs.mult * this._scoreMult());
    gs.score += pts;
    gs.coinsCollected += enemy.coinDrop;
    this._addOD(enemy.elite ? 8 : 1.2);
    if (enemy.elite || pts >= 5000) {
      gs.floaters.add(enemy.x, enemy.y, formatNumber(pts), enemy.elite ? '#ffcc33' : '#ffffff', enemy.elite ? 8 : 6);
    }

    const big = enemy.type === 'heavy' || enemy.type === 'minelayer' || enemy.type === 'carrier' || enemy.elite;
    gs.explosions.push(new Explosion(enemy.x, enemy.y, big ? 1.4 : 0.9, enemy.elite ? '#ffcc33' : '#ff8a2a'));
    gs.particles.emit(enemy.x, enemy.y, big ? 22 : 12, '#dbd2c1', { speed: big ? 5 : 4, decay: 0.03 });
    Sounds.explosion(false);
    if (big) this._shake(3, 120);

    if (gs.killBlast && enemy.type !== 'fragment') {
      for (const e of gs.enemies) if (Math.hypot(e.x - enemy.x, e.y - enemy.y) < 62) e.hit(20 * gs.powerScale, 'ability');
      gs.explosions.push(new Explosion(enemy.x, enemy.y, 1.5, '#ffc24d'));
    }

    // Splitter breaks into fragments
    if (enemy.splitInto && enemy.y < 720) {
      gs.particles.emit(enemy.x, enemy.y, 14, '#33cc55', { speed: 5, decay: 0.03 });
      for (let i = 0; i < enemy.splitInto; i++) {
        const fx = enemy.x + (i === 0 ? -12 : 12);
        gs.enemies.push(new Enemy('fragment', Math.max(20, Math.min(460, fx)), enemy.y, enemy.wave));
      }
    }

    // Drops
    if (Math.random() < enemy.gemDropChance) gs.gemsCollected++;
    if (enemy.elite || Math.random() < gs.coreChance) gs.pickups.push(new Pickup('core', enemy.x, enemy.y));
    if (enemy.elite || Math.random() < 0.18) gs.pickups.push(new Pickup('medal', enemy.x + 6, enemy.y));
    if (gs.partsHunt && enemy.elite && Math.random() < 0.12) gs.pickups.push(new Pickup('part', enemy.x - 6, enemy.y));
    if (Math.random() < (enemy.elite ? 0.3 : BOOSTER_DROP)) {
      gs.boosters.push(new Booster(enemy.x, enemy.y, rollBooster()));
    }
  }

  _killBoss() {
    const gs = this.gs;
    if (!gs.boss) return;
    const boss = gs.boss;
    const secs = gs.waveTime / 1000;
    const timeBonus = Math.max(0, Math.round((60 - secs) * 150 * (gs.wave / 5)));
    const pts = Math.round((5000 * gs.wave + timeBonus) * (gs.skinBoosts?.score_mult || 1));
    gs.score += pts;
    gs.coinsCollected += 100;
    gs.gemsCollected++;
    gs.enemiesKilled++;
    if (gs.bossFury) gs.furyKills = (gs.furyKills || 0) + 1; // season missions
    if (gs.bossKills && gs.lastBossId) gs.bossKills.push(gs.lastBossId); // campaign bounties
    if (gs.partsHunt) gs.pickups.push(new Pickup('part', boss.x, boss.y));
    this._extendChain(10);
    gs.floaters.add(boss.x, boss.y, `+${formatNumber(pts)}`, '#ffc24d', 12, 1600);
    if (timeBonus > 0) gs.floaters.add(boss.x, boss.y + 22, `TEMPO +${formatNumber(timeBonus)}`, '#ffffff', 6, 1600);

    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        if (!this.gs) return;
        this.gs.explosions.push(new Explosion(boss.x + (Math.random() - 0.5) * 70, boss.y + (Math.random() - 0.5) * 50, 1.5, i % 2 ? '#ffc24d' : '#ffaa33'));
        Sounds.explosion(false);
      }, i * 120);
    }
    gs.explosions.push(new Explosion(boss.x, boss.y, 4, '#ffc24d'));
    gs.particles.emit(boss.x, boss.y, 120, '#dbd2c1', { speed: 9, decay: 0.012 });
    gs.screenFlash = 0.8;
    Sounds.explosion(true);
    this._shake(14, 700);

    for (let i = 0; i < 6; i++) gs.pickups.push(new Pickup('medal', boss.x + (Math.random() - 0.5) * 60, boss.y));
    for (let i = 0; i < 4; i++) gs.pickups.push(new Pickup('core', boss.x + (Math.random() - 0.5) * 60, boss.y));
    for (let i = 0; i < 2; i++) gs.boosters.push(new Booster(200 + i * 80, 160, rollBooster()));
    gs.boss = null;
    gs.bossWave = false;
    gs.spawnQueue = []; // escorts still queued would arrive during the break
    // Enemy bullets left over become harmless sparks
    for (const b of gs.bullets) if (b.owner === 'enemy') { b.dead = true; gs.particles.emit(b.x, b.y, 1, '#ffffff', { speed: 1 }); }
    this._onWaveCleared();
    const offer = rollPerkOffer(gs.perks, 3, this._ownWaves());
    if (offer.length) gs.perkChoice = { options: offer, hover: 1, shownAt: performance.now() };
  }

  _onWaveCleared() {
    const gs = this.gs;
    gs.waveComplete = true;
    gs.waveCountdown = 2600;
    gs.lastWaveBonus = 0;
    if (!gs.waveHit && gs.waveKills > 0) {
      gs.perfectWaves++;
      gs.lastWaveBonus = Math.round(400 * gs.wave * (gs.skinBoosts?.score_mult || 1));
      gs.score += gs.lastWaveBonus;
    }
    // Everything still on the floor gets pulled in
    for (const pk of gs.pickups) pk.age = Math.max(pk.age, 300);
    gs.vacuum = true;
    Sounds.levelup();
  }

  _playerDeath() {
    const gs = this.gs;
    const p = gs.player;
    gs.particles.emit(p.x, p.y, 50, '#ff2244', { speed: 6, decay: 0.02 });
    gs.explosions.push(new Explosion(p.x, p.y, 2.2, '#ff3355'));
    Sounds.die();
    this._shake(11, 450);
    gs.hitFlash = 1;

    if (p.phoenixReady) {
      p.phoenixReady = false;
      p.hp = p.phoenixHeal;
      p.shielded = true;
      p.shieldTimer = 3000;
      gs.particles.emit(p.x, p.y, 40, '#ff8800', { speed: 5 });
      gs.floaters.add(p.x, p.y - 40, 'RINASCITA!', '#ff8800', 9, 1200);
      Sounds.levelup();
      return;
    }

    p.lives--;
    if (p.lives > 0) {
      p.hp = p.maxHp;
      p.shielded = true;
      p.shieldTimer = 3000;
      p.invulnTimer = 3000;
      p.loseWeaponLevel();
      gs.chain = 0; this._recalcMult();
      // Screen clear so a death doesn't chain into another
      for (const b of gs.bullets) if (b.owner === 'enemy') b.dead = true;
      gs.floaters.add(p.x, p.y - 40, 'ARMA -1', '#ff6688', 7, 1000);
    } else {
      gs.gameOver = true;
      this._onGameOver();
    }
  }

  _updatePickups(dt) {
    const gs = this.gs;
    const p = gs.player;
    const magnetAll = gs.odTimer > 0 || gs.vacuum || gs.magnetTimer > 0;
    for (let i = gs.pickups.length - 1; i >= 0; i--) {
      const pk = gs.pickups[i];
      pk.update(dt, p, magnetAll, gs.magnetRange);
      if (pk.dead) {
        gs.pickups.splice(i, 1);
        if (pk.missed && pk.kind === 'part') this._onPartMissed(pk);
        if (pk.missed && pk.kind === 'medal' && gs.medalLevel > 0) {
          gs.medalLevel = Math.max(0, gs.medalLevel - gs.medalMissPenalty);
        }
        continue;
      }
      if (!pk.collides(p)) continue;
      gs.pickups.splice(i, 1);
      if (pk.kind === 'part') {
        this._onPartCollected(pk);
      } else if (pk.kind === 'medal') {
        const value = Math.round(MEDAL_VALUES[Math.min(gs.medalLevel, MEDAL_VALUES.length - 1)] * this._scoreMult());
        gs.score += value;
        gs.medalLevel++;
        gs.medalsCollected++;
        if (gs.medalMissiles) gs.bullets.push(new Bullet(p.x, p.y - 18, (gs.medalsCollected % 2 ? 3 : -3), -4, p.effectiveDamage * 2, 'player', { homing: true, style: 'missile' }));
        gs.floaters.add(pk.x, pk.y - 8, formatNumber(value), gs.medalLevel >= MEDAL_VALUES.length ? '#ffffff' : '#ffd23a', 6, 650);
        Sounds.coin ? Sounds.coin() : playTone(1320, 'square', 0.05, 0.08);
      } else {
        if (p.addCore()) {
          if (p.weaponLevel >= WEAPON_MAX_LEVEL) gs.reachedWeaponMax = true;
          gs.floaters.add(p.x, p.y - 44, p.weaponLevel >= WEAPON_MAX_LEVEL ? 'ARMA MAX!' : `ARMA LV ${p.weaponLevel}`, '#ffb366', 9, 1200);
          gs.particles.emit(p.x, p.y, 30, '#ffb366', { speed: 5, decay: 0.025 });
          Sounds.levelup();
        } else if (p.weaponLevel >= WEAPON_MAX_LEVEL) {
          const v = Math.round(1000 * this._scoreMult());
          gs.score += v;
          gs.floaters.add(pk.x, pk.y - 8, formatNumber(v), '#ffb366', 6, 650);
        }
        playTone(660, 'triangle', 0.08, 0.1);
      }
    }
    if (gs.vacuum && gs.pickups.length === 0) gs.vacuum = false;
    if (!gs.waveComplete) gs.vacuum = false;

    // Power-ups: act on pickup
    for (let i = gs.boosters.length - 1; i >= 0; i--) {
      const b = gs.boosters[i];
      b.update(dt);
      if (b.dead) { gs.boosters.splice(i, 1); continue; }
      if (!b.collides(p)) continue;
      gs.boosters.splice(i, 1);
      b.def.apply(gs);
      gs.floaters.add(p.x, p.y - 40, b.def.name, b.def.color, 6, 1000);
      gs.particles.emit(b.x, b.y, 14, b.def.color, { speed: 3, decay: 0.04 });
      Sounds.powerup();
    }
  }

  // Ship parts: counted for Bullone's tasks (the campaign overrides these)
  _onPartCollected(pk) {
    const gs = this.gs;
    gs.partsCollected++;
    gs.floaters.add(pk.x, pk.y - 24, `PEZZO +1 (${gs.partsCollected})`, '#46f0ff', 8, 1100);
    gs.particles.emit(pk.x, pk.y, 18, '#46f0ff', { speed: 4, decay: 0.03 });
    Sounds.powerup();
  }
  _onPartMissed() {}

  _updateTrail(dt) {
    const gs = this.gs;
    if (!gs.skinTrail) return;
    gs.trailTimer += dt;
    const interval = 50;
    if (gs.trailTimer < interval) return;
    gs.trailTimer -= interval;
    const t = gs.skinTrail;
    for (let i = 0; i < t.count; i++) {
      const color = t.colors[Math.floor(Math.random() * t.colors.length)];
      const offsetX = (Math.random() - 0.5) * t.spread;
      gs.particles.emit(gs.player.x + offsetX, gs.player.y + 22, 1, color, {
        speed: t.speed * (0.6 + Math.random() * 0.4),
        size: t.size * (0.7 + Math.random() * 0.6),
        decay: t.decay,
        gravity: 0.05,
        angle: Math.PI / 2, spread: 1.2
      });
    }
  }

  // ── Waves ──────────────────────────────────────────────────────────────────

  _scheduleDives(dt) {
    const gs = this.gs;
    gs.diveTimer -= dt;
    if (gs.diveTimer > 0) return;
    const holders = gs.enemies.filter(e => e.state === 'hold');
    const late = gs.waveTime > 40000; // a wave that drags on gets aggressive
    gs.diveTimer = late ? 450 : Math.max(650, 2400 - gs.wave * 55) * (0.7 + Math.random() * 0.6);
    if (!holders.length) return;
    const n = Math.min(holders.length, 1 + (gs.wave >= 8 ? 1 : 0) + (gs.wave >= 16 ? 1 : 0) + (late ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Math.random() * holders.length);
      holders.splice(k, 1)[0].startDive(gs.player);
    }
  }

  _waveSpecial(wave) {
    if (wave >= 7 && wave % 7 === 0) return 'swarm_rush';
    if (wave >= 8 && Math.random() < 0.3) {
      const pool = ['elite_squad', 'meteor_storm', 'ambush', 'sniper_nest'];
      if (wave >= 9) pool.push('minefield');
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return null;
  }

  _waveFormation(wave) {
    if (wave <= 2) return 'grid';
    const pool = ['grid', 'vee', 'arc', 'columns'];
    if (wave >= 6) pool.push('swarm');
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Formation layouts. For flying formations these are slot positions on
  // screen; for 'columns'/'swarm' they are spawn points above the top edge.
  _formationPositions(formation, count) {
    const pts = [];
    const minX = 50, span = 380;
    switch (formation) {
      case 'vee': {
        const half = (count - 1) / 2;
        for (let i = 0; i < count; i++) {
          const off = i - half;
          pts.push({ x: 240 + off * (span / Math.max(1, count - 1)), y: 90 + Math.abs(off) * 14 });
        }
        break;
      }
      case 'arc': {
        for (let i = 0; i < count; i++) {
          const t = count === 1 ? 0.5 : i / (count - 1);
          const a = Math.PI * (0.12 + 0.76 * t);
          const ring = i % 2;
          pts.push({ x: 240 - Math.cos(a) * (190 - ring * 50), y: 70 + Math.sin(a) * (110 - ring * 40) });
        }
        break;
      }
      case 'columns': {
        const cols = 4;
        for (let i = 0; i < count; i++) {
          const c = i % cols;
          const r = Math.floor(i / cols);
          pts.push({ x: minX + (span / (cols - 1)) * c, y: -40 - r * 52 - c * 20 });
        }
        break;
      }
      case 'swarm': {
        for (let i = 0; i < count; i++) pts.push({ x: minX + Math.random() * span, y: -40 - Math.random() * 300 });
        break;
      }
      case 'grid':
      default: {
        const perRow = 8;
        for (let i = 0; i < count; i++) {
          const row = Math.floor(i / perRow);
          const col = i % perRow;
          const inRow = Math.min(perRow, count - row * perRow);
          const rowSpan = span * ((inRow - 1) / (perRow - 1));
          const x = inRow > 1 ? 240 - rowSpan / 2 + col * (rowSpan / (inRow - 1)) : 240;
          pts.push({ x, y: 75 + row * 38 });
        }
        break;
      }
    }
    return pts;
  }

  _eliteChance(wave, special) {
    const base = Math.min(0.02 + wave * 0.004, 0.18);
    return special === 'elite_squad' ? Math.min(0.6, base * 4 + 0.1) : base;
  }

  _spawnWave(wave) {
    const gs = this.gs;
    const p = gs.player;
    gs.enemies = [];
    gs.spawnQueue = [];
    gs.waveAnnounce = 1800;
    gs.waveKills = 0;
    gs.waveHit = false;
    gs.waveTime = 0;
    gs.diveTimer = 3000;
    gs.powerScale = enemyWaveMult(wave);
    gs.threatScale = enemyThreatMult(wave);
    p.dmgScale = 1 + (wave - 1) * 0.05;
    if (gs.waveShield) { p.shielded = true; p.shieldTimer = Math.max(p.shieldTimer, 3000); }

    gs.squads = [];
    if (this._handMade(wave)) {
      gs.waveLabel = null;
      spawnBookWave(gs, wave);
      gs.waveTotal = gs.spawnQueue.length;
      gs.bossWave = false;
      return;
    }

    const special = this._waveSpecial(wave);
    const formation = special === 'swarm_rush' ? 'swarm' : this._waveFormation(wave);
    let count = Math.min(5 + wave * 2, 40);
    if (gs.countBoost) count = Math.round(count * gs.countBoost); // campaign: bigger waves
    if (special === 'swarm_rush') count = Math.min(count + 6, 46);
    if (special === 'meteor_storm' || special === 'sniper_nest') count = Math.ceil(count * 0.6);
    const eliteP = this._eliteChance(wave, special);
    const isElite = () => Math.random() < eliteP;

    const LABELS = {
      swarm_rush: 'SCIAME IN ARRIVO', elite_squad: 'SQUADRA ÉLITE', meteor_storm: 'TEMPESTA DI METEORE',
      ambush: 'IMBOSCATA DAI LATI', sniper_nest: 'NIDO DI CECCHINI', minefield: 'CAMPO MINATO'
    };
    gs.waveLabel = LABELS[special] || null;

    const flying = formation === 'grid' || formation === 'vee' || formation === 'arc';
    const positions = this._formationPositions(formation, count);
    positions.forEach((pos, i) => {
      const type = special === 'swarm_rush'
        ? (Math.random() < 0.75 ? 'weaver' : 'basic')
        : this._pickGridEnemyType(wave, flying);
      const x = Math.max(24, Math.min(456, pos.x));
      if (flying) {
        // Enter from above in a sweeping stream, alternating sides
        const fromLeft = i % 2 === 0;
        const sx = fromLeft ? -30 - (i % 4) * 10 : 510 + (i % 4) * 10;
        gs.enemies.push(new Enemy(type, sx, -20 - (i % 5) * 18, wave, {
          slot: { x, y: pos.y }, entryDelay: i * 90, elite: isElite()
        }));
      } else {
        gs.enemies.push(new Enemy(type, x, pos.y, wave, { elite: isElite() }));
      }
    });

    // Reinforcements, staggered through the wave
    const q = (t, type, x, y, opts = {}) => gs.spawnQueue.push({
      t, make: () => new Enemy(type, x, y, wave, { elite: isElite(), ...opts })
    });
    const rx = () => 50 + Math.random() * 380;

    if (special !== 'swarm_rush') {
      const shooters = Math.min(1 + Math.floor((wave - 1) / 2), 5);
      for (let i = 0; i < shooters; i++) q(1500 + i * 2200, 'shooter', rx(), -40);
    }
    if (wave >= 4) {
      const n = Math.min(1 + Math.floor((wave - 4) / 3), 4);
      for (let i = 0; i < n; i++) q(4000 + i * 2600, 'kamikaze', rx(), -30);
    }
    if (wave >= 5) {
      const n = Math.min(1 + Math.floor((wave - 5) / 3), 3);
      for (let i = 0; i < n; i++) q(6000 + i * 3000, 'dasher', rx(), -40);
    }
    if (wave >= 7) {
      const n = Math.min(1 + Math.floor((wave - 7) / 4), 3);
      for (let i = 0; i < n; i++) q(3000 + i * 4000, 'shielder', rx(), -40);
    }
    if (wave >= 8 || special === 'sniper_nest') {
      const n = special === 'sniper_nest' ? 4 : Math.min(1 + Math.floor((wave - 8) / 6), 3);
      for (let i = 0; i < n; i++) q(2000 + i * 2500, 'sniper', 60 + (i * 110) % 360, -40);
    }
    if ((wave >= 9 && wave % 3 === 0) || special === 'minefield') {
      const n = special === 'minefield' ? 3 : (wave >= 20 ? 2 : 1);
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0;
        q(2500 + i * 3500, 'minelayer', left ? -30 : 510, 130 + Math.random() * 120);
      }
    }
    if (wave >= 11 || special === 'ambush') {
      const pairs = special === 'ambush' ? 4 : Math.min(1 + Math.floor((wave - 11) / 5), 3);
      for (let i = 0; i < pairs; i++) {
        const y = 160 + Math.random() * 220;
        q(special === 'ambush' ? 800 + i * 1400 : 7000 + i * 3000, 'flanker', -30, y);
        q(special === 'ambush' ? 800 + i * 1400 : 7000 + i * 3000, 'flanker', 510, y + 40);
      }
    }
    // Relaunch roster: phantoms blink, wardens hide behind orbs, pylon pairs
    // sweep a pulsing laser gate down the screen, carriers launch drones
    if (wave >= 9 && this._rosterAllows('phantom')) {
      const n = Math.min(1 + Math.floor((wave - 9) / 6), 3);
      for (let i = 0; i < n; i++) q(5000 + i * 3800, 'phantom', rx(), -40);
    }
    if (wave >= 10 && special !== 'swarm_rush' && this._rosterAllows('warden')) {
      const n = Math.min(1 + Math.floor((wave - 10) / 8), 2);
      for (let i = 0; i < n; i++) q(3500 + i * 5500, 'warden', rx(), -40);
    }
    if (wave >= 14 && wave % 2 === 0 && this._rosterAllows('pylon')) {
      const pairs = wave >= 26 ? 2 : 1;
      for (let i = 0; i < pairs; i++) {
        const c = 150 + Math.random() * 180;
        const half = 95 + Math.random() * 50;
        const elite = isElite();
        const a = new Enemy('pylon', Math.max(20, c - half), -30, wave, { elite });
        const b = new Enemy('pylon', Math.min(460, c + half), -30 - Math.random() * 30, wave, { elite });
        Enemy.linkPylons(a, b);
        for (const e of [a, b]) gs.spawnQueue.push({ t: 4500 + i * 6000, make: () => e });
      }
    }
    if (wave >= 16 && wave % 2 === 1 && this._rosterAllows('carrier')) {
      const n = wave >= 30 ? 2 : 1;
      for (let i = 0; i < n; i++) q(3000 + i * 7000, 'carrier', 120 + Math.random() * 240, -50);
    }
    if (special === 'meteor_storm') {
      const n = 14 + Math.floor(wave / 2);
      for (let i = 0; i < n; i++) q(500 + i * 650, 'meteor', rx(), -40, { elite: false });
    }

    gs.waveTotal = gs.enemies.length + gs.spawnQueue.length;
    gs.bossWave = false;
  }

  // The endless run plays the waves and the boss phases of waves.js; the modes
  // with their own script or dice (campaign, daily, challenges, raid) say no.
  _ownWaves() { return true; }
  _handMade(wave) { return this._ownWaves() && !!WAVE_BOOK[wave]; }

  // Hook for modes that leave some reinforcement types out (campaign escorts)
  _rosterAllows(type) { return true; }

  // Weighted pick of the main body of a wave. Flying formations only use the
  // types that know how to hold a slot.
  _pickGridEnemyType(wave, flying) {
    const weights = [['basic', 100]];
    if (wave >= 2) weights.push(['weaver', flying ? 0 : 30]);
    if (wave >= 3) weights.push(['medium', 45]);
    if (wave >= 4) weights.push(['splitter', 25]);
    if (wave >= 6) weights.push(['heavy', flying ? 0 : 30]);
    const total = weights.reduce((sum, [, w]) => sum + w, 0);
    let r = Math.random() * total;
    for (const [type, w] of weights) {
      r -= w;
      if (r <= 0) return type;
    }
    return 'basic';
  }

  // Boss HP follows the player's measured damage curve: ~20–30 s per boss
  // with the weapon level a player typically has at that wave.
  _bossHp(wave) {
    return Math.round(1250 * Math.pow(wave / 5, 1.25));
  }

  // FURIA: below 30% HP, or once a fight passes 40 s, every boss adds aimed
  // fans and gapped rings on top of its own patterns. Stalling is not safe.
  _bossFury(dt) {
    const gs = this.gs;
    const b = gs.boss;
    gs.bossTime = (gs.bossTime || 0) + dt;
    if (!gs.bossFury) {
      if (b.hp / b.maxHp > 0.3 && gs.bossTime < 40000) return;
      gs.bossFury = { fan: 900, ring: 2000 };
      gs.floaters.add(240, 260, 'FURIA!', '#ffc24d', 14, 1400);
      gs.screenFlash = Math.max(gs.screenFlash, 0.4);
      this._shake(8, 400);
      Sounds.levelup();
    }
    if (b.stunned || b.frozen) return;
    const F = gs.bossFury;
    const k = (gs.timeSlow ? 0.5 : 1) * (b.slowTimer > 0 ? (b.slowMult || 1) : 1);
    const w = gs.wave;
    const p = gs.player;
    const ox = b.x, oy = b.y + 20;
    F.fan -= dt * k;
    if (F.fan <= 0) {
      F.fan = Math.max(700, 1300 - w * 10);
      const spd = Math.min(5.6, 4.2 + w * 0.025);
      // aim where the ship is heading, not where it is
      const lead = Math.hypot(p.x - ox, p.y - oy) / spd * 0.6;
      const a = Math.atan2(p.y + p.vy * lead - oy, p.x + p.vx * lead - ox);
      for (const off of [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42]) {
        gs.bullets.push(new Bullet(ox, oy, Math.cos(a + off) * spd, Math.sin(a + off) * spd, 18, 'enemy', { color: '#ff3355', radius: 4.5, style: 'big' }));
      }
    }
    F.ring -= dt * k;
    if (F.ring <= 0) {
      F.ring = Math.max(1800, 3000 - w * 15);
      const n = 20, gapAt = Math.floor(Math.random() * n), off = Math.random() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const d = Math.abs(i - gapAt);
        if (Math.min(d, n - d) <= 1) continue; // a three-bullet gap to slip through
        const a = off + (i / n) * Math.PI * 2;
        gs.bullets.push(new Bullet(ox, oy, Math.cos(a) * 2.3, Math.sin(a) * 2.3, 15, 'enemy', { color: '#ff7a3a' }));
      }
    }
  }

  // Boss roster: 1 classic + 5 cosmic + 6 mega bosses. Wave 5 draws from the
  // gentler three; from wave 10 a shuffled bag deals every boss once before
  // any repeats (and never the same one twice in a row).
  _bossRoster() {
    const list = [];
    if (typeof createCosmicBoss === 'function') {
      for (let i = 0; i < 5; i++) list.push({ id: 'cosmic' + i, make: w => { const b = createCosmicBoss(i); b.scaleForWave(w); b.showHealthBar = false; return b; } });
    }
    if (typeof MEGA_BOSSES !== 'undefined') {
      MEGA_BOSSES.forEach((Cls, i) => list.push({ id: 'mega' + i, make: w => new Cls(w) }));
    }
    // WELCOME 2027 part 2: the festive boss joins the bag
    if (typeof BossMidnightClock !== 'undefined' && typeof isWinterPart2 === 'function' && isWinterPart2()) {
      list.push({ id: 'festive_clock', make: w => new BossMidnightClock(w) });
    }
    return list;
  }

  _pickBoss(wave) {
    const gs = this.gs;
    if (wave < 10) {
      const early = [{ id: 'classic', make: w => new Boss(w) }];
      if (typeof MEGA_BOSSES !== 'undefined') early.push({ id: 'mega0', make: w => new MEGA_BOSSES[0](w) }, { id: 'mega1', make: w => new MEGA_BOSSES[1](w) });
      const pick = early[Math.floor(Math.random() * early.length)];
      gs.lastBossId = pick.id;
      return pick.make(wave);
    }
    const roster = this._bossRoster();
    if (!roster.length) return new Boss(wave);
    if (!gs.bossBag || !gs.bossBag.length) {
      gs.bossBag = roster.map(r => r.id);
      for (let i = gs.bossBag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [gs.bossBag[i], gs.bossBag[j]] = [gs.bossBag[j], gs.bossBag[i]];
      }
      if (gs.bossBag[gs.bossBag.length - 1] === gs.lastBossId && gs.bossBag.length > 1) {
        gs.bossBag.unshift(gs.bossBag.pop());
      }
      // Everyone meets the festive boss: first in the first bag of the run
      if (!gs.metFestive && gs.bossBag.includes('festive_clock')) {
        gs.bossBag.splice(gs.bossBag.indexOf('festive_clock'), 1);
        gs.bossBag.push('festive_clock');
      }
    }
    const id = gs.bossBag.pop();
    gs.lastBossId = id;
    if (id === 'festive_clock') gs.metFestive = true;
    return roster.find(r => r.id === id).make(wave);
  }

  _spawnBoss() {
    const gs = this.gs;
    gs.enemies = [];
    gs.spawnQueue = [];
    gs.squads = [];
    gs.waveAnnounce = 1800;
    gs.waveKills = 0;
    gs.waveHit = false;
    gs.waveTime = 0;
    gs.waveLabel = null;
    gs.powerScale = enemyWaveMult(gs.wave);
    gs.threatScale = enemyThreatMult(gs.wave);
    gs.player.dmgScale = 1 + (gs.wave - 1) * 0.05;
    gs.bossTime = 0;
    gs.bossFury = null;
    gs.bossStages = null;

    gs.boss = this._pickBoss(gs.wave);
    gs.boss.maxHp = gs.boss.hp = Math.round(this._bossHp(gs.wave) * (gs.boss.hpScale || 1));
    gs.waveTotal = 1;
    if (this._ownWaves()) {
      gs.boss.maxHp = gs.boss.hp = Math.round(gs.boss.hp * 1.2);   // room for its phases
      gs.bossStages = new BossStages(gs.boss, gs.lastBossId);
    }

    // Escorts arrive in packs through the whole fight (see _bossPressure)
    gs.escortTimer = 7000;
    Sounds.bossAlarm();
  }

  // A pack of escorts every few seconds from wave 10: kamikazes first, then
  // snipers and dashers. Bullet patterns alone were easy to dodge from afar.
  _bossEscorts(dt) {
    const gs = this.gs;
    const w = gs.wave;
    if (w < 10) return;
    gs.escortTimer -= dt;
    if (gs.escortTimer > 0) return;
    gs.escortTimer = Math.max(5000, 9500 - w * 90);
    const alive = gs.enemies.filter(e => e.hp > 0).length;
    if (alive >= 8) return;
    const rx = () => 50 + Math.random() * 380;
    const pack = ['kamikaze', 'kamikaze'];
    if (w >= 20) pack.push('sniper');
    if (w >= 30) pack.push('kamikaze', 'dasher');
    if (w >= 45) pack.push('sniper', 'kamikaze');
    pack.forEach((type, i) => gs.spawnQueue.push({ t: i * 350, make: () => new Enemy(type, rx(), -30, w) }));
  }

  _useAbility(slot) {
    const gs = this.gs;
    if (!gs || gs.gameOver || gs.paused || gs.perkChoice) return;
    const ability = gs.abilitySlots[slot];
    if (!ability) return;
    if (ability.cooldown > 0) { playTone(180, 'square', 0.06, 0.06); return; }
    const def = ABILITIES[ability.id];
    if (!def) return;
    def.apply(gs, ability.level || 1);
    ability.cooldownMax = getAbilityCooldown(ability.id, ability.level || 1) * gs.cooldownMult;
    ability.cooldown = ability.cooldownMax;
    gs.abilitiesUsed++;
    if (gs.abilityUses) gs.abilityUses[ability.id] = (gs.abilityUses[ability.id] || 0) + 1;
    gs.floaters.add(gs.player.x, gs.player.y - 46, def.name.toUpperCase(), RARITY_COLORS[def.rarity] || '#ffffff', 6, 700);
    Sounds.abilityUse();
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  // ── WELCOME 2027 abilities: snowball, garland, fireworks, toast ──
  _updateWinterAbilities(dt, dtF) {
    const gs = this.gs;
    const p = gs.player;
    const boss = gs.boss;
    const bossR = boss ? (boss.width || 120) / 2 : 0;

    const sb = gs.snowball;
    if (sb) {
      sb.timer -= dt;
      sb.y += sb.vy * dtF;
      sb.angle += 0.04 * dtF;
      sb.radius = Math.min(sb.maxRadius, sb.radius + 0.35 * dtF);
      for (const e of gs.enemies) {
        if (Math.hypot(e.x - sb.x, e.y - sb.y) < sb.radius + e.width / 2 && !sb.hit.has(e)) {
          sb.hit.add(e);
          e.hit(sb.damage, 'ability');
          e.slowMult = 0.25; e.slowTimer = sb.slowMs; e.slowColor = '#bfe9ff';
          gs.particles.emit(e.x, e.y, 10, '#e8f6ff', { speed: 4, decay: 0.03 });
        }
      }
      if (boss && !sb.bossHit && Math.hypot(boss.x - sb.x, boss.y - sb.y) < sb.radius + bossR) {
        sb.bossHit = true;
        hurt(boss, sb.damage);
        boss.slowMult = 0.6; boss.slowTimer = sb.slowMs * 0.5;
        gs.particles.emit(boss.x, boss.y, 25, '#bfe9ff', { speed: 5, decay: 0.025 });
        Sounds.explosion(false);
      }
      for (const b of gs.bullets) if (b.owner === 'enemy' && Math.hypot(b.x - sb.x, b.y - sb.y) < sb.radius) b.dead = true;
      if (Math.random() < 0.5) gs.particles.emit(sb.x + (Math.random() - 0.5) * sb.radius, sb.y + sb.radius * 0.6, 1, '#ffffff', { speed: 1, decay: 0.04 });
      if (sb.timer <= 0 || sb.y < -sb.radius) gs.snowball = null;
    }

    const gl = gs.garland;
    if (gl) {
      gl.timer -= dt;
      gl.angle += 0.045 * dtF;
      for (const [e, t] of gl.cooldowns) { if (t - dt <= 0) gl.cooldowns.delete(e); else gl.cooldowns.set(e, t - dt); }
      for (let i = 0; i < gl.count; i++) {
        const a = gl.angle + (i / gl.count) * Math.PI * 2;
        const lx = p.x + Math.cos(a) * gl.radius, ly = p.y + Math.sin(a) * gl.radius;
        for (const e of gs.enemies) {
          if (!gl.cooldowns.has(e) && Math.hypot(e.x - lx, e.y - ly) < 9 + e.width / 2) {
            gl.cooldowns.set(e, 300);
            e.hit(gl.damage, 'ability');
            gs.particles.emit(lx, ly, 5, i % 2 ? '#ff3a4a' : '#4cffb0', { speed: 3, decay: 0.05 });
          }
        }
        if (boss && !gl.cooldowns.has(boss) && Math.hypot(boss.x - lx, boss.y - ly) < 9 + bossR) {
          gl.cooldowns.set(boss, 300);
          hurt(boss, gl.damage * 0.5);
        }
        for (const b of gs.bullets) if (b.owner === 'enemy' && !b.dead && Math.hypot(b.x - lx, b.y - ly) < 11) b.dead = true;
      }
      if (gl.timer <= 0) gs.garland = null;
    }

    const fw = gs.fireworks;
    if (fw) {
      fw.elapsed += dt;
      for (const r of fw.rockets) {
        if (!r.launched && fw.elapsed >= r.delay) {
          r.launched = true;
          r.x = p.x + (Math.random() - 0.5) * 30; r.y = p.y - 10;
          const pool = gs.enemies.filter(e => e.hp > 0 && e.y > 20 && e.y < 600);
          const tgt = pool.length ? pool[Math.floor(Math.random() * pool.length)] : (boss || null);
          r.tx = tgt ? tgt.x : 60 + Math.random() * 360;
          r.ty = tgt ? tgt.y : 120 + Math.random() * 200;
          r.sx = r.x; r.sy = r.y;
          Sounds.shoot && Sounds.shoot();
        }
        if (!r.launched || r.done) continue;
        r.t = Math.min(1, r.t + dt / 520);
        const k = 1 - (1 - r.t) * (1 - r.t);
        r.x = r.sx + (r.tx - r.sx) * k;
        r.y = r.sy + (r.ty - r.sy) * k - Math.sin(r.t * Math.PI) * 40;
        gs.particles.emit(r.x, r.y + 4, 1, r.color, { speed: 0.8, decay: 0.06 });
        if (r.t >= 1) {
          r.done = true;
          for (const e of gs.enemies) if (Math.hypot(e.x - r.x, e.y - r.y) < fw.radius + e.width / 2) e.hit(fw.damage, 'ability');
          if (boss && Math.hypot(boss.x - r.x, boss.y - r.y) < fw.radius + bossR) hurt(boss, fw.damage * 0.6);
          for (const b of gs.bullets) if (b.owner === 'enemy' && Math.hypot(b.x - r.x, b.y - r.y) < fw.radius * 0.7) b.dead = true;
          gs.particles.emit(r.x, r.y, 34, r.color, { speed: 6, decay: 0.022 });
          gs.particles.emit(r.x, r.y, 12, '#ffffff', { speed: 3, decay: 0.04 });
          fw.bursts.push({ x: r.x, y: r.y, color: r.color, life: 380 });
          Sounds.explosion(false);
        }
      }
      for (const b of fw.bursts) b.life -= dt;
      fw.bursts = fw.bursts.filter(b => b.life > 0);
      if (fw.rockets.every(r => r.done) && !fw.bursts.length) gs.fireworks = null;
    }

    const ts = gs.toast;
    if (ts) {
      ts.timer -= dt; ts.lastSpawn += dt;
      if (ts.lastSpawn >= ts.interval) {
        ts.lastSpawn = 0;
        const vx = (Math.random() - 0.5) * 2.4;
        gs.bullets.push(new Bullet(p.x + (Math.random() - 0.5) * 16, p.y - 18, vx, -7, ts.damage, 'player', { color: '#ffd23f', homing: true }));
        if (Math.random() < 0.5) gs.particles.emit(p.x, p.y - 20, 2, '#fff2b0', { speed: 2, decay: 0.05 });
      }
      if (ts.timer <= 0) gs.toast = null;
    }
  }

  _drawWinterAbilities(ctx, now) {
    const gs = this.gs;
    const sb = gs.snowball;
    if (sb) {
      this._drawSnowball(ctx, sb);
    }
    const gl = gs.garland;
    if (gl) {
      const p = gs.player;
      const fade = Math.min(1, gl.timer / 600);
      ctx.save();
      ctx.globalAlpha = 0.8 * fade;
      PX.ring(ctx, p.x, p.y, gl.radius, '#3fa56c', 1, [5, 3], -gl.angle * gl.radius);
      const cols = ['#b9a4ff', '#ffd23f', '#4cffb0', '#8fd8ff'];      // no red bulbs: red is an enemy bullet
      for (let i = 0; i < gl.count; i++) {
        const a = gl.angle + (i / gl.count) * Math.PI * 2;
        const lx = p.x + Math.cos(a) * gl.radius, ly = p.y + Math.sin(a) * gl.radius;
        const c = cols[i % cols.length], on = Math.sin(now * 0.012 + i) > -0.4;
        ctx.globalAlpha = fade;
        if (on) FX.glow(ctx, lx, ly, 12, c, 1);
        PX.art(ctx, lx, ly, ['..kk..', '.kddk.', 'kabbck', 'kbbbck', 'kbbcck', '.kcck.', '..kk..'], { k: '#0c1638', d: '#a9c0d8', a: '#ffffff', b: on ? c : FX.shade(c, -0.35), c: FX.shade(c, on ? -0.3 : -0.55) });
      }
      ctx.restore();
    }
    const fw = gs.fireworks;
    if (fw) {
      for (const r of fw.rockets) {
        if (!r.launched || r.done) continue;
        FX.glow(ctx, r.x, r.y, 8, r.color, 0.9);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(r.x - 1, r.y - 3, 2, 6);
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of fw.bursts) {
        const k = 1 - b.life / 380;
        ctx.globalAlpha = (1 - k) * 0.8;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const r0 = fw.radius * k * 0.5, r1 = fw.radius * (0.2 + k * 0.9);
          PX.line(ctx, b.x + Math.cos(a) * r0, b.y + Math.sin(a) * r0, b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1, b.color, 2, [4, 1 + Math.round(k * 6)]);
          PX.dot(ctx, b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1, 3, '#ffffff');
        }
      }
      ctx.restore();
    }
  }

  // The snowball is shaded once, pixel by pixel, for each size it is thrown at
  _drawSnowball(ctx, sb) {
    const r = Math.max(4, Math.round(sb.radius));
    this._balls = this._balls || {};
    let c = this._balls[r];
    if (!c) {
      c = this._balls[r] = document.createElement('canvas');
      c.width = c.height = r * 2 + 2;
      const x = c.getContext('2d'), tones = ['#3f5d96', '#6f95c4', '#a9cbe8', '#d9ecf8', '#ffffff'];
      PX.disc(x, r + 1, r + 1, r + 1, '#0c1638');
      for (let j = -r; j < r; j++) for (let i = -r; i < r; i++) {
        const u = (i + 0.5) / r, v = (j + 0.5) / r, q = 1 - u * u - v * v;
        if (q <= 0) continue;
        let l = -u * 0.5 - v * 0.6 + Math.sqrt(q) * 0.62;
        for (let k = 0; k < 7; k++) {                              // dents left by the hands
          const dx = u - Math.cos(k * 2.4) * 0.16 * (k + 1) * 0.72, dy = v - Math.sin(k * 2.4) * 0.16 * (k + 1) * 0.72, d = Math.hypot(dx, dy) / 0.17;
          if (d < 1) l += (dx + dy) * 2.2 - 0.1;
        }
        x.fillStyle = tones[Math.max(0, Math.min(4, Math.floor((l + 0.35) * 3.6 + ((i + j) & 1) * 0.35)))];
        x.fillRect(r + 1 + i, r + 1 + j, 1, 1);
      }
    }
    FX.glow(ctx, sb.x, sb.y, sb.radius * 1.35, '#6fa8e0', 0.4);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(sb.x), Math.round(sb.y));
    ctx.rotate(Math.round(sb.angle / (Math.PI / 2)) * Math.PI / 2);   // quarter turns keep the pixels square
    ctx.drawImage(c, -r - 1, -r - 1);
    ctx.restore();
  }

  _drawLightning(ctx, l) {
    const k = l.life / l.max;
    ctx.save();
    for (let i = 0; i < l.pts.length - 1; i++) {
      const p0 = l.pts[i], p1 = l.pts[i + 1];
      const mx = (p0.x + p1.x) / 2 + (Math.random() - 0.5) * 18, my = (p0.y + p1.y) / 2 + (Math.random() - 0.5) * 18;
      for (const [w, c, a] of [[5, l.color, 0.35], [3, l.color, 1], [1, '#ffffff', 1]]) {
        ctx.globalAlpha = a * Math.min(1, k * 1.6);
        PX.line(ctx, p0.x, p0.y, mx, my, c, w); PX.line(ctx, mx, my, p1.x, p1.y, c, w);
      }
    }
    ctx.restore();
  }

  _render(now) {
    const ctx = this.ctx;
    const gs = this.gs;
    if (typeof MenuBackdrop !== 'undefined') MenuBackdrop.follow(this);

    this.background.draw(ctx, { x0: 0, y0: -this.padT, x1: 480, y1: 700 + this.padB });
    if (!gs) return;

    let shaking = false;
    if (gs.shakeTime > 0) {
      const k = gs.shakeMag * Math.max(0, gs.shakeTime / gs.shakeDur);
      ctx.save();
      ctx.translate((Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k);
      shaking = true;
    }

    if (gs.blackHole) {
      const bh = gs.blackHole;
      FX.glow(ctx, bh.x, bh.y, 90, '#8833ff', 0.8);
      for (let i = 0; i < 5; i++) {                                // matter spiralling in
        const a = now * 0.005 + i * Math.PI * 0.4;
        for (let k = 0; k < 22; k++) {
          const r = 30 + k * 2.4, b = a - k * 0.075;
          PX.dot(ctx, bh.x + Math.cos(b) * r, bh.y + Math.sin(b) * r * 0.8, k < 7 ? 3 : k < 15 ? 2 : 1, k < 4 ? '#fff0ff' : k < 11 ? '#c08bff' : '#6a45d0');
        }
      }
      PX.disc(ctx, bh.x, bh.y, 27, '#c9a0ff'); PX.disc(ctx, bh.x, bh.y, 25, '#05060f');
    }

    for (const pk of gs.pickups) pk.draw(ctx);
    for (const b of gs.boosters) b.draw(ctx);
    for (const e of gs.enemies) e.draw(ctx);
    if (gs.bossStages && gs.boss) gs.bossStages.draw(ctx);
    if (gs.boss) gs.boss.draw(ctx);
    if (gs.snowball || gs.garland || gs.fireworks) this._drawWinterAbilities(ctx, now);

    // Player bullets under enemy bullets: what can hurt you must always read
    for (const b of gs.bullets) if (b.owner === 'player') b.draw(ctx);
    for (const ex of gs.explosions) ex.draw(ctx);
    gs.particles.draw(ctx);
    for (const l of gs.lightnings) this._drawLightning(ctx, l);

    if (this._drawWorldExtras) this._drawWorldExtras(ctx, now);   // campaign: escorted ship
    if (!gs.gameOver) {
      // the first instants of a run: the ship flies in from below
      const inn = gs.time < 900 ? Math.pow(1 - gs.time / 900, 3) * 260 : 0;
      if (inn) { ctx.save(); ctx.translate(0, inn); }
      gs.player.draw(ctx);
      if (inn) ctx.restore();
    }
    for (const b of gs.bullets) if (b.owner === 'enemy') b.draw(ctx);
    gs.floaters.draw(ctx, !gs.perkChoice && !gs.gameOver && (gs.waveComplete || gs.waveAnnounce > 0));

    if (shaking) ctx.restore();

    // Overdrive and hits light the edges of the playfield, in hard steps
    if (gs.odTimer > 0) this._edge(ctx, HUDC.gold, 0.5 + Math.sin(now * 0.012) * 0.2);
    if (gs.hitFlash > 0) this._edge(ctx, '#ffffff', gs.hitFlash);
    if (gs.screenFlash > 0) {
      ctx.save();
      ctx.globalAlpha = gs.screenFlash * 0.45;
      ctx.fillStyle = '#f3ecdf';
      ctx.fillRect(0, 0, 480, 700);
      ctx.restore();
    }

    if (!gs.gameOver) this.hud.draw(ctx, gs, this);
    if (gs.campaign || gs.daily || gs.raid) this._renderObjective(ctx, gs, now);
    else if (gs.challenge && !gs.gameOver && typeof drawChallengeTarget === 'function') {
      drawChallengeTarget(ctx, gs, gs.challenge.nickname, gs.challenge.target);
    }

    if (gs.perkChoice && !gs.gameOver) this._renderPerkChoice(ctx, gs, now);
    else this._renderAnnouncements(ctx, gs, now);

    if (gs.paused) {
      ctx.save();
      this._veil(ctx, 0.82);
      ctx.textAlign = 'center';
      this._title(ctx, 'PAUSA', 240, 320, 34);
      ctx.font = gameFont(8);
      ctx.fillStyle = HUDC.dim;
      const lines = typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE
        ? ['Trascina ovunque per muovere la nave', 'Tocca i vani in basso per le abilità', 'x2 dorato: overdrive pronto']
        : ['Frecce o WASD: muovi, Shift: precisione', 'Q E R: abilità', 'Spazio: overdrive, Esc: riprendi'];
      lines.forEach((l, i) => ctx.fillText(l, 240, 360 + i * 24));
      ctx.restore();
    }

    if (gs.gameOver) this._renderGameOver(ctx, gs);

  }

  // Dark ink over the playfield and the HUD bands
  _veil(ctx, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = HUDC.ink;
    ctx.fillRect(0, -this.padT, 480, 700 + this.padT + this.padB + 1);
    ctx.restore();
  }

  _edge(ctx, color, alpha) {
    ctx.save();
    ctx.fillStyle = color;
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = Math.max(0, alpha) * [0.5, 0.25, 0.12][i];
      const o = i * 5;
      ctx.fillRect(o, o, 5, 700 - o * 2); ctx.fillRect(475 - o, o, 5, 700 - o * 2);
      ctx.fillRect(o + 5, o, 470 - o * 2, 5); ctx.fillRect(o + 5, 695 - o, 470 - o * 2, 5);
    }
    ctx.restore();
  }

  // Big line of type with a hard ink edge: readable over any sky, no glow
  _title(ctx, text, x, y, size, color = HUDC.silver) {
    ctx.font = gameFont(size);
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, size * 0.4);
    ctx.strokeStyle = HUDC.ink;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  // Small line of an announcement on an ink plate, so pickups behind it never mix with the words
  _announceLine(ctx, text, y, step, color) {
    ctx.font = gameFont(8);
    const w = Math.ceil(ctx.measureText(text).width) + 20, a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.8;
    ctx.fillStyle = HUDC.ink;
    ctx.fillRect(Math.round(240 - w / 2), y - Math.round(step * 0.68), w, step);
    ctx.globalAlpha = a;
    ctx.fillStyle = color;
    ctx.fillText(text, 240, y);
  }

  _renderAnnouncements(ctx, gs, now) {
    if (gs.gameOver || gs.paused || gs.perkChoice) return;
    ctx.save();
    ctx.textAlign = 'center';

    if (gs.waveAnnounce > 0 && !gs.waveComplete) {
      const t = gs.waveAnnounce;
      // drops in from above, holds, leaves upwards
      if (t > (this._annLast || 0)) this._annTop = t;
      this._annLast = t;
      const k = 1 - Math.pow(1 - Math.min(1, (this._annTop - t) / 260), 3), leave = 1 - Math.min(1, t / 260);
      ctx.globalAlpha = Math.min(k, 1 - leave);
      ctx.translate(0, -26 * (1 - k) - 22 * leave * leave);
      this._title(ctx, gs.waveName || `WAVE ${gs.wave}`, 240, 318, 38);
      let y = 346;
      const line = (text, color) => { this._announceLine(ctx, text, y, 24, color); y += 24; };
      if (gs.bossWave || (!gs.campaign && gs.wave % 5 === 0)) line('Boss in arrivo', HUDC.gold);
      else if (gs.waveLabel) line(gs.waveLabel, HUDC.gold);
      if (gs.sectorLabel) line(gs.sectorLabel, HUDC.dim);
    }

    if (gs.waveComplete) {
      this._title(ctx, gs.lastWaveBonus > 0 ? 'PERFETTO!' : 'WAVE CLEAR!', 240, 308, 34, gs.lastWaveBonus > 0 ? HUDC.gold : HUDC.silver);
      let y = 338;
      const line = (text, color = HUDC.silver) => { this._announceLine(ctx, text, y, 23, color); y += 23; };
      if (gs.lastWaveBonus > 0) line(`Nessun danno: +${formatNumber(gs.lastWaveBonus)}`, HUDC.gold);
      if (!gs.campaign) line(`+${gs.wave * 10} monete`);
      if (gs.chain > 0) line(`Chain ${gs.chain}, x${gs.mult.toFixed(2)}`);
      line(`${gs.nextWaveName || `Wave ${gs.wave + 1}`} tra ${Math.ceil(gs.waveCountdown / 1000)}`, HUDC.dim);
    }
    ctx.restore();
  }

  _renderGameOver(ctx, gs) {
    ctx.save();
    // the score counts up, then the rows arrive one after the other
    if (this._overOf !== gs) { this._overOf = gs; this._overAt = performance.now(); }
    const age = matchMedia('(prefers-reduced-motion:reduce)').matches ? 9e9 : performance.now() - this._overAt;
    const count = 1 - Math.pow(1 - Math.min(1, age / 900), 4);
    this._veil(ctx, 0.88);
    ctx.textAlign = 'center';
    this._title(ctx, 'GAME OVER', 240, 150, 24, HUDC.dim);
    this._title(ctx, Math.floor(gs.score * count).toLocaleString(I18N.locale, { useGrouping: 'always' }), 240, 228, 46);

    const rows = [
      ['Wave', gs.wave],
      ['Uccisioni', gs.enemiesKilled],
      ['Chain massima', gs.maxChain],
      ['Graze', gs.grazes],
      ['Medaglie', gs.medalsCollected],
      ['Wave perfette', gs.perfectWaves],
      ['Upgrade', Object.values(gs.perks).reduce((a, b) => a + b, 0)]
    ];
    if (gs.partsHunt) rows.push(['Pezzi', gs.partsCollected]);
    ctx.font = gameFont(8);
    rows.forEach(([k, v], i) => {
      const y = 268 + i * 21, a = Math.max(0, Math.min(1, (age - 350 - i * 70) / 200));
      ctx.globalAlpha = a;
      ctx.textAlign = 'left'; ctx.fillStyle = HUDC.dim; ctx.fillText(k, 120, y);
      ctx.textAlign = 'right'; ctx.fillStyle = HUDC.silver; ctx.fillText(String(v), 360, y);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    let y = 430;
    if (gs.coinsEarned !== undefined) {
      ctx.fillStyle = HUDC.gold;
      ctx.fillText(`+${formatNumber(gs.coinsEarned)} MONETE`, 240, y); y += 18;
    }
    if (gs.gemsEarned !== undefined && gs.gemsEarned > 0) {
      ctx.fillStyle = HUDC.cyan;
      ctx.fillText(`+${gs.gemsEarned} GEMME`, 240, y); y += 18;
    }
    if (gs.saveError) {
      ctx.fillStyle = '#d98a78';
      ctx.fillText(gs.saveError, 240, y); y += 18;
    }
    if (gs.challengeResult) {
      const c = gs.challengeResult;
      ctx.fillStyle = c.beaten ? HUDC.green : HUDC.silver;
      ctx.fillText(c.beaten ? `SFIDA VINTA · ${c.rank}° SU ${c.total}` : `SFIDA: ${c.rank}° SU ${c.total} · DA BATTERE ${formatNumber(c.target)}`, 240, y); y += 18;
    }
    if (gs.tasksChanged) {
      ctx.fillStyle = HUDC.green;
      ctx.fillText('INCARICHI AGGIORNATI · CAMPAGNA', 240, y); y += 18;
    }
    if (gs.masteryReady && gs.masteryReady.length) {
      ctx.fillStyle = HUDC.gold;
      const names = gs.masteryReady.slice(0, 2).join(', ') + (gs.masteryReady.length > 2 ? '...' : '');
      ctx.fillText(`MAESTRIA PRONTA: ${names}`, 240, y); y += 18;
    }
    if (gs.newRecord) {
      this._title(ctx, 'NUOVO RECORD!', 240, y + 10, 16, HUDC.gold); ctx.font = gameFont(8);
      y += 26;
    }
    if (gs.newAchievements && gs.newAchievements.length) {
      ctx.font = gameFont(6);
      ctx.fillStyle = '#d98a78';
      gs.newAchievements.slice(0, 3).forEach((a, i) => ctx.fillText(`TROFEO: ${a.name.toUpperCase()}`, 240, y + 6 + i * 13));
      if (gs.newAchievements.length > 3) {
        ctx.fillStyle = HUDC.dim;
        ctx.fillText(`+${gs.newAchievements.length - 3} ALTRI TROFEI (PROFILO)`, 240, y + 6 + 3 * 13);
      }
    }
    ctx.font = gameFont(7);
    ctx.fillStyle = HUDC.silver;
    ctx.fillText('Tocca o premi un tasto', 240, 560);
    ctx.restore();
  }

  async _onGameOver() {
    const gs = this.gs;
    if (this.surrenderBtn) {
      this.surrenderBtn.disabled = true;
      this.surrenderBtn.style.display = 'none';
    }
    this._syncPauseButtons();
    gs.player.overdrive = false;

    const token = getToken();
    if (gs.offline) gs.saveError = 'OFFLINE: PARTITA NON SALVATA';
    else if (token) {
      const runId = await this._runIdPromise;
      const res = await apiFetch('/game/save-score', {
        method: 'POST',
        body: JSON.stringify({
          runId,
          score: gs.score,
          wave: gs.wave,
          enemiesKilled: gs.enemiesKilled,
          gemsCollected: gs.gemsCollected,
          abilitiesUsed: gs.abilitiesUsed || 0,
          abilityUses: gs.abilityUses || {},
          maxChain: gs.maxChain,
          perfectWaves: gs.perfectWaves,
          grazes: gs.grazes,
          furyKills: gs.furyKills || 0,
          parts: gs.partsCollected || 0,
          bossKills: gs.bossKills || [],
          medals: gs.medalsCollected,
          weaponMax: gs.reachedWeaponMax === true,
          challenge: gs.challenge ? gs.challenge.code : undefined
        })
      });
      if (res.success) {
        if (res.data.newMaxScore >= gs.score && gs.score > 0) gs.newRecord = true;
        gs.coinsEarned = res.data.coinsEarned;
        gs.gemsEarned  = res.data.gemsEarned;
        gs.tasksChanged = res.data.tasksChanged === true;
        gs.masteryReady = (res.data.mastery || []).filter(m => m.ready)
          .map(m => (ABILITIES[m.ability_id]?.name || m.ability_id).toUpperCase());
        gs.challengeResult = res.data.challenge || null;
        gs.newAchievements = (res.data.newAchievements || [])
          .map(id => (typeof ACHIEVEMENT_DEFS !== 'undefined' && ACHIEVEMENT_DEFS.find(a => a.id === id)) || { name: id });
      } else if (getToken()) {
        gs.saveError = 'PARTITA NON SALVATA';
      }
    }

    // CONDIVIDI / SALVA I PROGRESSI under the canvas GAME OVER (social.js)
    if (typeof GameOverActions !== 'undefined' && this.gs === gs && !gs.offline) GameOverActions.show(gs);
    const challenge = gs.challenge;

    const returnHandler = () => {
      document.removeEventListener('keydown', returnHandler);
      this.canvas.removeEventListener('click', returnHandler);
      this.canvas.removeEventListener('touchend', returnHandler);
      if (typeof GameOverActions !== 'undefined') GameOverActions.hide();
      this.stop();
      // a run started from a challenge goes back to that challenge
      if (gs.offline && typeof OfflineUI !== 'undefined') OfflineUI.open();
      else if (challenge && typeof ChallengeUI !== 'undefined') ChallengeUI.open(challenge.code);
      else if (window.showMainMenu) window.showMainMenu();
    };
    setTimeout(() => {
      document.addEventListener('keydown', returnHandler);
      this.canvas.addEventListener('click', returnHandler);
      this.canvas.addEventListener('touchend', returnHandler);
    }, 1500);
  }
}

// Global instance
let gameInstance = null;

function startGame(abilitySlots, ownedAbilities, skinBoosts, skinColor, skinTrail, skinStripes, skinVisual, opts) {
  if (!gameInstance) gameInstance = new GalacticGame();
  gameInstance.start(abilitySlots || [null, null, null], ownedAbilities || [], skinBoosts || null, skinColor || null, skinTrail || null, skinStripes || null, skinVisual || null, opts || {});
}

function stopGame() {
  if (gameInstance) gameInstance.stop();
}
