// Arcade main menu: attract-mode loop behind the menu, keyboard/gamepad-style
// navigation with a blinking cursor, and the HI-SCORE / top-5 table.
// Only runs while #screen-menu is the active screen.
(function () {
  const screen = document.getElementById('screen-menu');
  const canvas = document.getElementById('attract-canvas');
  if (!screen || !canvas) return;
  const ctx = canvas.getContext('2d');

  // ── Attract mode ──────────────────────────────────────────────────────────
  const ENEMY_TYPES = ['basic', 'medium', 'weaver', 'shooter', 'dasher', 'flanker', 'heavy'];
  let W = 0, H = 0, dpr = 1;
  let raf = 0, last = 0, running = false;
  let enemies = [], bolts = [], sparks = [], pops = [];
  let ship = { x: 0, y: 0, tx: 0, cool: 0, bank: 0 };
  let waveTimer = 0, bossTimer = 14000, boss = null;
  let shipVisual = null;
  // WELCOME 2027: New Year fireworks (rockets → bursts) over the attract mode
  const FW_COLORS = ['#ffd23f', '#ff6ad5', '#46f0ff', '#4cffb0', '#ff5a3a', '#ffffff'];
  const rockets = [], embers = [], flashes = [];
  let fwTimer = 0, fwBoost = 0;
  function launch() {
    rockets.push({ x: W * (0.15 + Math.random() * 0.7), y: H + 10, vy: -(0.45 + Math.random() * 0.2), top: H * (0.12 + Math.random() * 0.3), color: FW_COLORS[(Math.random() * FW_COLORS.length) | 0] });
  }
  function explode(r) {
    const n = 46 + ((Math.random() * 24) | 0);
    const big = 0.11 + Math.random() * 0.06;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.08, v = big * (0.75 + Math.random() * 0.35);
      embers.push({ x: r.x, y: r.y, px: r.x, py: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1200 + Math.random() * 600, color: Math.random() < 0.2 ? '#ffffff' : r.color });
    }
    flashes.push({ x: r.x, y: r.y, life: 260, color: r.color });
    if (typeof playTone === 'function' && running) playTone(120 + Math.random() * 60, 'sawtooth', 0.12, 0.04);
  }
  // Show of fireworks: midnight itself, the first hour of 1 Jan, or on demand
  window.newYearBurst = () => { fwBoost = Math.max(fwBoost, 6000); };
  function fireworksRate() {
    if (typeof WINTER_SEASON_RANGE === 'undefined' || typeof seasonNow !== 'function') return 0;
    const d = seasonNow() - WINTER_SEASON_RANGE.newYear;
    if (fwBoost > 0 || (d >= 0 && d < 120000)) return 260;  // the big show
    if (d >= 0 && d < 3600000) return 900;                  // rest of the first hour
    if (d >= 0 && d < 86400000) return 4000;                 // all of 1 Jan, now and then
    return 0;
  }
  function updateFireworks(dt) {
    if (fwBoost > 0) fwBoost -= dt;
    const rate = fireworksRate();
    if (rate) { fwTimer -= dt; if (fwTimer <= 0) { launch(); fwTimer = rate * (0.6 + Math.random() * 0.8); } }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.y += r.vy * dt;
      if (r.y <= r.top) { explode(r); rockets.splice(i, 1); }
    }
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.px = e.x; e.py = e.y;
      e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 0.00012 * dt; e.vx *= 0.995;
      e.life -= dt;
      if (e.life <= 0) embers.splice(i, 1);
    }
    for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].life -= dt; if (flashes[i].life <= 0) flashes.splice(i, 1); }
  }
  function drawFireworks() {
    if (!rockets.length && !embers.length && !flashes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of flashes) {
      const k = f.life / 260, rad = 46 * (1.4 - k);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.9 * k) + ')');
      g.addColorStop(0.35, f.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = k; ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(f.x, f.y, rad, 0, Math.PI * 2); ctx.fill();
    }
    for (const r of rockets) {
      ctx.fillStyle = r.color; ctx.globalAlpha = 1;
      ctx.fillRect(r.x - 1.5, r.y - 5, 3, 10);
      ctx.globalAlpha = 0.5; ctx.fillRect(r.x - 1, r.y + 5, 2, 22);
      ctx.fillStyle = '#ffd23f'; ctx.globalAlpha = 0.8;
      ctx.fillRect(r.x - 1 + (Math.random() - 0.5) * 4, r.y + 8 + Math.random() * 14, 2, 2);
    }
    ctx.lineCap = 'round';
    for (const e of embers) {
      const a = Math.min(1, e.life / 600);
      ctx.strokeStyle = e.color;
      ctx.globalAlpha = a * 0.55; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(e.px - (e.x - e.px) * 5, e.py - (e.y - e.py) * 5); ctx.lineTo(e.x, e.y); ctx.stroke();
      ctx.globalAlpha = a; ctx.fillStyle = e.color;
      ctx.fillRect(e.x - 2, e.y - 2, 4, 4);
    }
    ctx.restore();
  }

  // WELCOME 2027: snow over the attract mode
  const snow = [];
  function resetSnow() {
    snow.length = 0;
    if (typeof isWinterSeason !== 'function' || !isWinterSeason()) return;
    const n = Math.round(Math.min(140, (W * H) / 9000));
    for (let i = 0; i < n; i++) {
      snow.push({ x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2, vy: 0.015 + Math.random() * 0.035, sway: Math.random() * 6.28, a: 0.3 + Math.random() * 0.5 });
    }
  }

  function spriteSize(s) {
    return s.logicalW || s.width / (RES * 2);
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ship.y = H - Math.max(70, H * 0.1);
    if (!ship.x) ship.x = ship.tx = W / 2;
    resetSnow();
  }

  // A formation enters from the top and sweeps sideways while descending.
  function spawnWave() {
    const type = ENEMY_TYPES[(Math.random() * ENEMY_TYPES.length) | 0];
    const cols = Math.max(4, Math.min(8, Math.floor(W / 70)));
    const rows = 1 + ((Math.random() * 2) | 0);
    const gap = Math.min(54, (W * 0.8) / cols);
    const x0 = W / 2 - ((cols - 1) * gap) / 2;
    const phase = Math.random() * Math.PI * 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        enemies.push({
          type, bx: x0 + c * gap, y: -30 - r * 46, x: 0,
          amp: Math.min(60, W * 0.08), phase: phase + r * 0.8, hp: 1
        });
      }
    }
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.04 + Math.random() * 0.16;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 400 + Math.random() * 400, color });
    }
  }

  function update(dt, t) {
    updateFireworks(dt);
    for (const f of snow) {
      f.sway += dt * 0.0012;
      f.y += f.vy * dt;
      f.x += Math.sin(f.sway) * 0.012 * dt;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
    }
    waveTimer -= dt;
    if (waveTimer <= 0 && enemies.length < 24) { spawnWave(); waveTimer = 4200 + Math.random() * 2500; }

    bossTimer -= dt;
    if (!boss && bossTimer <= 0) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      boss = { x: dir > 0 ? -120 : W + 120, y: Math.max(130, H * 0.2), dir, hit: 0 };
    }
    if (boss) {
      boss.x += boss.dir * dt * 0.05;
      boss.hit = Math.max(0, boss.hit - dt);
      if ((boss.dir > 0 && boss.x > W + 140) || (boss.dir < 0 && boss.x < -140)) { boss = null; bossTimer = 22000; }
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.y += dt * 0.035;
      e.x = e.bx + Math.sin(t * 0.0012 + e.phase) * e.amp;
      if (e.y > H + 40) enemies.splice(i, 1);
    }

    // Ship: track the lowest enemy column, fire constantly.
    let target = null;
    for (const e of enemies) if (e.y > 20 && e.y < ship.y - 80 && (!target || e.y > target.y)) target = e;
    if (target) ship.tx = target.x;
    else if (Math.abs(ship.tx - ship.x) < 4) ship.tx = W * (0.25 + Math.random() * 0.5);
    const dx = ship.tx - ship.x;
    const step = Math.sign(dx) * Math.min(Math.abs(dx), dt * 0.22);
    ship.x += step;
    ship.bank += ((step / Math.max(1, dt)) * 3 - ship.bank) * 0.15;
    ship.cool -= dt;
    if (ship.cool <= 0) {
      bolts.push({ x: ship.x - 5, y: ship.y - 18 }, { x: ship.x + 5, y: ship.y - 18 });
      ship.cool = 170;
    }

    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.y -= dt * 0.6;
      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (Math.abs(e.x - b.x) < 14 && Math.abs(e.y - b.y) < 14) {
          enemies.splice(j, 1);
          burst(e.x, e.y, '#ffd23f', 10);
          pops.push({ x: e.x, y: e.y, life: 700, text: String(100 * (1 + ENEMY_TYPES.indexOf(e.type) % 3)) });
          hit = true; break;
        }
      }
      if (!hit && boss && Math.abs(boss.x - b.x) < 40 && Math.abs(boss.y - b.y) < 30) {
        boss.hit = 60; hit = true;
        if (Math.random() < 0.2) burst(b.x, b.y, '#ff7ad8', 3);
      }
      if (hit || b.y < -20) bolts.splice(i, 1);
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.life <= 0) sparks.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.y -= dt * 0.02; p.life -= dt;
      if (p.life <= 0) pops.splice(i, 1);
    }
  }

  function draw(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;

    if (boss && EnemySprites.boss) {
      const s = PixelArt.frameOf(EnemySprites.boss, t), d = spriteSize(s) * 1.4, dh = d * (s.logicalH || s.logicalW || 1) / (s.logicalW || 1);
      ctx.drawImage(s, boss.x - d / 2, boss.y - dh / 2, d, dh);
      if (boss.hit > 0) {
        ctx.globalAlpha = 0.5;
        ctx.drawImage(FX.whiteOf(s), boss.x - d / 2, boss.y - dh / 2, d, dh);
        ctx.globalAlpha = 1;
      }
    }

    for (const e of enemies) {
      const s0 = EnemySprites[e.type];
      if (!s0) continue;
      const s = PixelArt.frameOf(s0, t, e.x * 7), d = spriteSize(s), dh = d * (s.logicalH || d) / (s.logicalW || d);
      ctx.drawImage(s, e.x - d / 2, e.y - dh / 2, d, dh);
    }

    ctx.fillStyle = '#bff6ff';
    for (const b of bolts) ctx.fillRect(b.x - 1.5, b.y - 7, 3, 12);

    for (const s of sparks) {
      ctx.globalAlpha = Math.min(1, s.life / 300);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    ctx.font = "8px 'Press Start 2P', monospace";
    ctx.textAlign = 'center';
    for (const p of pops) {
      ctx.globalAlpha = Math.min(1, p.life / 300);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    ShipRenderer.draw(ctx, ship.x, ship.y, shipVisual, { time: t, bank: ship.bank, thrust: 1 });

    drawFireworks();
    if (snow.length) {
      ctx.fillStyle = '#ffffff';
      for (const f of snow) {
        ctx.globalAlpha = f.a;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  const frameDue = createFrameLimiter(60);
  function frame(now) {
    if (!running) return;
    if (!frameDue(now)) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(50, now - (last || now));
    last = now;
    update(dt, now);
    draw(now);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    last = 0;
    resize();
    if (!enemies.length) { spawnWave(); waveTimer = 3000; }
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function sync() {
    if (screen.classList.contains('active') && !document.hidden) start();
    else stop();
  }

  new MutationObserver(sync).observe(screen, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('resize', () => { if (running) resize(); });

  // ── Menu navigation ───────────────────────────────────────────────────────
  const items = Array.from(screen.querySelectorAll('.arc-item'));
  let sel = 0;

  function blip(f) {
    if (typeof playTone === 'function') playTone(f || 660, 'square', 0.04, 0.08);
  }

  function select(i, sound) {
    sel = (i + items.length) % items.length;
    items.forEach((el, k) => el.classList.toggle('is-sel', k === sel));
    if (sound) blip();
  }
  select(0);

  items.forEach((el, i) => {
    el.addEventListener('mouseenter', () => { if (sel !== i) select(i, true); });
    el.addEventListener('focus', () => { if (sel !== i) select(i); });
    el.addEventListener('click', () => blip(990));
  });

  document.addEventListener('keydown', (e) => {
    if (!screen.classList.contains('active')) return;
    if (document.querySelector('dialog[open], .overlay:not(.hidden)')) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { select(sel + 1, true); e.preventDefault(); }
    else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { select(sel - 1, true); e.preventDefault(); }
    else if (e.key === 'Enter' || e.key === ' ') {
      // Buttons with focus already react to Enter/Space natively.
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      items[sel].click();
    }
  });

  const press = document.getElementById('arc-press');
  if (press) {
    press.style.cursor = 'pointer';
    press.addEventListener('click', () => document.getElementById('btn-play').click());
  }

  // ── HI-SCORE + top 5 ──────────────────────────────────────────────────────
  const pad = (n) => String(Math.max(0, Math.floor(n || 0))).padStart(6, '0');
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function refreshScores() {
    const list = document.getElementById('arc-hs-list');
    const hi = document.getElementById('menu-hiscore');
    const mine = (typeof _profileData !== 'undefined' && _profileData && _profileData.max_score) || 0;
    try {
      const res = await apiFetch('/leaderboard/scores?filter=all');
      const rows = (res && res.success && Array.isArray(res.data)) ? res.data : [];
      const best = Math.max(mine, rows[0] ? rows[0].score : 0);
      if (hi) hi.textContent = pad(best);
      if (!list) return;
      if (!rows.length) { list.innerHTML = '<li class="arc-dim">NESSUN RECORD</li>'; return; }
      const me = typeof getNickname === 'function' ? getNickname() : null;
      list.innerHTML = rows.slice(0, 5).map((r, i) => {
        const rank = ['1ST', '2ND', '3RD', '4TH', '5TH'][i];
        return `<li class="${r.nickname === me ? 'is-me' : ''}"><span>${rank}</span><span class="arc-hs-name">${esc(r.nickname)}${typeof badgeHtml === 'function' ? badgeHtml(r.badges) : ''}</span><span>${pad(r.score)}</span></li>`;
      }).join('');
    } catch (_) {
      if (hi) hi.textContent = pad(mine);
      if (list) list.innerHTML = '<li class="arc-dim">OFFLINE</li>';
    }
  }

  // Hook into the menu refresh: update the ship skin and the score table.
  if (typeof window.showMainMenu === 'function') {
    const orig = window.showMainMenu;
    window.showMainMenu = function () {
      const r = orig.apply(this, arguments);
      select(0);
      refreshScores();
      return r;
    };
  }
  if (typeof window.updateCurrency === 'function') {
    const origCur = window.updateCurrency;
    window.updateCurrency = async function () {
      const r = await origCur.apply(this, arguments);
      const d = typeof _profileData !== 'undefined' ? _profileData : null;
      if (d) {
        shipVisual = typeof getSkinVisual === 'function' ? getSkinVisual(d.equipped_skin) : null;
        const best = document.getElementById('menu-best');
        if (best) best.textContent = pad(d.max_score);
        const hi = document.getElementById('menu-hiscore');
        if (hi && (d.max_score || 0) > parseInt(hi.textContent, 10)) hi.textContent = pad(d.max_score);
      }
      return r;
    };
  }

  sync();
})();
