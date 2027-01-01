// Home screen: the two doors GIOCA and Storia over the pictures drawn by
// backdrop.js, keyboard navigation, the record, and what falls in front of them
// (snow in the winter season, fireworks at New Year).

// Painted by backdrop.js over the globe, in the art's logical pixels.
const MenuShow = (function () {
  const COLORS = ['#f3ecdf', '#ffc24d', '#7dff6a', '#9ec7cf', '#c8a7d8'];
  const rockets = [], embers = [];
  let snow = [], snowKey = '', timer = 0, boost = 0, last = 0;

  // How often a rocket goes up: midnight, the first hour, all of 1 January
  function rate() {
    if (typeof WINTER_SEASON_RANGE === 'undefined' || typeof seasonNow !== 'function') return 0;
    const d = seasonNow() - WINTER_SEASON_RANGE.newYear;
    if (boost > 0 || (d >= 0 && d < 120000)) return 260;
    if (d >= 0 && d < 3600000) return 900;
    if (d >= 0 && d < 86400000) return 4000;
    return 0;
  }

  function explode(r) {
    const n = 40 + ((Math.random() * 20) | 0), v0 = 0.05 + Math.random() * 0.03;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, v = v0 * (0.7 + Math.random() * 0.4);
      embers.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1100 + Math.random() * 600, color: Math.random() < 0.2 ? '#ffffff' : r.color });
    }
    if (typeof playTone === 'function') playTone(120 + Math.random() * 60, 'sawtooth', 0.12, 0.04);
  }

  function draw(ctx, W, H, now) {
    const dt = Math.min(50, now - (last || now));
    last = now;

    if (boost > 0) boost -= dt;
    const every = rate();
    if (every && (timer -= dt) <= 0) {
      timer = every * (0.6 + Math.random() * 0.8);
      rockets.push({ x: W * (0.15 + Math.random() * 0.7), y: H, top: H * (0.12 + Math.random() * 0.3), color: COLORS[(Math.random() * COLORS.length) | 0] });
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.y -= dt * 0.3;
      ctx.fillStyle = r.color;
      ctx.fillRect(Math.round(r.x), Math.round(r.y), 1, 6);
      if (r.y <= r.top) { explode(r); rockets.splice(i, 1); }
    }
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 0.00005 * dt; e.vx *= 0.992;
      if ((e.life -= dt) <= 0) { embers.splice(i, 1); continue; }
      const s = e.life > 700 ? 2 : 1;
      ctx.fillStyle = e.color;
      ctx.fillRect(Math.round(e.x), Math.round(e.y), s, s);
    }

    if (typeof isWinterSeason !== 'function' || !isWinterSeason()) return;
    if (snowKey !== W + 'x' + H) {
      snowKey = W + 'x' + H;
      snow = Array.from({ length: Math.min(90, Math.round(W * H / 7000)) }, (_, i) => ({ x: Math.random() * W, y: Math.random() * H, s: i % 5 ? 1 : 2, vy: 0.008 + Math.random() * 0.014, sway: Math.random() * 6.28 }));
    }
    ctx.fillStyle = '#d9d3c7';
    for (const f of snow) {
      f.sway += dt * 0.001;
      f.y += f.vy * dt * f.s;
      if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
      ctx.fillRect(Math.round(f.x + Math.sin(f.sway) * 4), Math.round(f.y), f.s, f.s);
    }
  }

  window.newYearBurst = () => { boost = Math.max(boost, 6000); };
  return { draw };
})();

(function () {
  const screen = document.getElementById('screen-menu');
  if (!screen) return;

  // ── Two doors ─────────────────────────────────────────────────────────────
  // One picture at a time (owner, 1 Jan 2027): pressing the closed door opens its
  // picture, pressing the open one enters. GIOCA is the open one at first.
  const root = document.documentElement;
  const play = document.getElementById('btn-play'), story = document.getElementById('btn-base-campaign');
  function setView(v) { MenuBackdrop.view = v; root.dataset.home = v; }
  function fit() { root.classList.toggle('home-single', MenuBackdrop.single()); }
  window.HomeView = {
    set: setView,
    // true = this press only changed the picture
    turnTo(v) {
      if (MenuBackdrop.view === v) return false;
      setView(v);
      return true;
    }
  };
  setView('play');
  fit();
  window.addEventListener('resize', fit);
  new MutationObserver(fit).observe(screen, { attributes: true, attributeFilter: ['class'] });
  for (const [el, k] of [[play, 'play'], [story, 'story']]) {
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') MenuBackdrop.hover(k); });
    el.addEventListener('pointerleave', () => MenuBackdrop.hover(null));
  }
  // a swipe on the picture turns it too
  let from = null;
  screen.addEventListener('touchstart', e => { from = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  screen.addEventListener('touchend', e => {
    if (!from) return;
    const t = e.changedTouches[0];
    if (Math.hypot(t.clientX - from[0], t.clientY - from[1]) > 50) setView(MenuBackdrop.view === 'play' ? 'story' : 'play');
    from = null;
  }, { passive: true });

  // ── Keyboard: GIOCA first, then Storia, then the bar ──────────────────────
  const items = [play, story];
  const blip = f => { if (typeof playTone === 'function') playTone(f || 660, 'square', 0.04, 0.08); };
  items.forEach(el => el.addEventListener('click', () => blip(990)));

  document.addEventListener('keydown', e => {
    if (!screen.classList.contains('active')) return;
    if (document.querySelector('dialog[open], .overlay:not(.hidden)')) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    const step = key === 'arrowdown' || key === 'arrowright' || key === 's' ? 1 : key === 'arrowup' || key === 'arrowleft' || key === 'w' ? -1 : 0;
    if (step) {
      const list = [...items, ...[...document.querySelectorAll('#app-nav button')].filter(b => b.offsetWidth)];
      const at = list.indexOf(document.activeElement);
      list[at < 0 ? 0 : (at + step + list.length) % list.length].focus();
      blip();
      e.preventDefault();
    } else if ((key === 'enter' || key === ' ') && tag !== 'BUTTON' && tag !== 'A') {
      e.preventDefault();
      (MenuBackdrop.view === 'story' ? story : play).click();       // the open door
    }
  });

  // ── Record and ship ───────────────────────────────────────────────────────
  if (typeof window.updateCurrency === 'function') {
    const orig = window.updateCurrency;
    window.updateCurrency = async function () {
      const r = await orig.apply(this, arguments);
      const d = typeof _profileData !== 'undefined' ? _profileData : null;
      if (d) {
        MenuBackdrop.setShip(typeof getSkinVisual === 'function' ? getSkinVisual(d.equipped_skin) : null);
        const best = document.getElementById('menu-best');
        if (best) best.textContent = d.max_score ? `Record ${d.max_score.toLocaleString(I18N.locale, { useGrouping: 'always' })}` : 'Nessun record';
      }
      return r;
    };
  }
})();
