// ===== BACKDROP =====
// One canvas behind the whole page, on the art's pixel grid. On BASE the Earth
// rises over the lunar ground the modes are pinned to, with the pilot's own ship
// flying by; on the other screens, open space. During a run on a PC it paints
// the playfield's space out of focus and darker, so the field stands out.

const MenuBackdrop = (function () {
  let canvas, ctx, bg, game = null, last = 0, started = false;
  let W = 0, H = 0, S = 1, K = 1;       // logical size, CSS px per logical px, backing zoom
  const isTouch = () => typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE;
  const portrait = () => window.innerWidth / window.innerHeight < 0.9;
  const screenOn = id => { const el = document.getElementById(id); return !!el && el.classList.contains('active'); };

  function setScale(s) {
    const zoom = window.gameSettings && window.gameSettings.lowfx ? 1 : Math.min(3, Math.max(1, Math.ceil(s * Math.min(2, window.devicePixelRatio || 1) - 0.15)));
    const w = Math.ceil(window.innerWidth / s), h = Math.ceil(window.innerHeight / s);
    if (w === W && h === H && zoom === K && s === S) return;
    W = w; H = h; S = s; K = zoom;
    canvas.width = W * K; canvas.height = H * K;
    canvas.style.width = `${W * S}px`; canvas.style.height = `${H * S}px`;
    ctx = canvas.getContext('2d');
  }

  // The scene's own centre and radius, in CSS pixels (arcade_menu.js pins the modes with it)
  function globe() {
    const s = portrait() ? window.innerWidth / 400 : window.innerHeight / 710;
    return portrait()
      ? { s, x: window.innerWidth * 0.66, y: window.innerHeight * 0.60, r: 380 * s }
      : { s, x: window.innerWidth * 0.70, y: window.innerHeight * 0.53, r: 380 * s };
  }

  const STARS = Array.from({ length: 170 }, (_, i) => [(i * 7919 % 9973) / 9973, (i * 6007 % 9949) / 9949, i % 9 === 0]);
  let shipVisual = null;
  // Two staged moments: the Earth rising over the Moon when the game opens, and the
  // ship taking off when a run starts (motion.js plays them)
  let act = null;
  function play(name, ms) { act = { name, ms, at: performance.now() }; }
  const out3 = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  function drawMenu(now) {
    const g = globe(), p = portrait();
    setScale(g.s);
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.imageSmoothingEnabled = false;
    SPACE.clouds(ctx, 0, 0, W, H, 430);
    for (const [a, b, c] of STARS) { ctx.fillStyle = c ? '#d5e6ee' : '#56709f'; ctx.fillRect(Math.floor(a * W), Math.floor(b * H), 1, 1); }
    const k = act ? Math.min(1, (now - act.at) / act.ms) : 1;
    const rise = act && act.name === 'sunrise' ? k : 1, off = act && act.name === 'launch' ? k : 0;
    if (off) for (const [a, b] of STARS) { ctx.fillStyle = '#7d93b5'; ctx.fillRect(Math.floor(a * W), Math.floor((b * H + off * off * H) % H), 1, 1 + off * 26); }
    const gx = Math.round(g.x / S), low = p && !screenOn('screen-menu') ? Math.max(0, H - g.y / S - 206) : 0;   // no bar at the bottom there: the ground goes all the way down
    const gy = Math.round(g.y / S + low), up = 1 - out3(rise);
    SpriteBook.draw(ctx, 'bigEarth', 0, gx + (p ? 56 : 17), gy + (p ? -130 : -151) + up * 330 + off * off * H * 0.2);
    SpriteBook.draw(ctx, 'ground', 0, gx + (p ? 156 : -103), gy + (p ? 36 : 224) + up * 60 + off * off * H * 0.6);
    const t = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : now / 1000;
    const come = 1 - out3((rise - 0.5) / 0.5);
    const sx = gx - (p ? 188 : 235) + Math.sin(t * 0.35) * 5 - come * 70, sy = gy + (p ? -235 : -70) + Math.sin(t * 0.6) * 3 + come * H * 0.75 - off * off * off * H * 1.2;
    ShipRenderer.draw(ctx, Math.round(sx), Math.round(sy), shipVisual, { time: now, thrust: 1 + come * 1.2 + off * 2.5 });
    if (typeof MenuShow !== 'undefined') MenuShow.draw(ctx, W, H, now);   // snow and fireworks
    const dark = Math.max(1 - rise * 1.6, (off - 0.6) / 0.4);              // night before the dawn, and the cut to the run
    if (dark > 0) { ctx.fillStyle = `rgba(10,20,48,${dark})`; ctx.fillRect(0, 0, W, H); }
    if (act && k >= 1 && act.name === 'sunrise') act = null;
  }

  function drawSpace(space, s, x0, y0) {
    setScale(s);
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.translate(x0, y0);
    SPACE.paint(ctx, { x0: -x0, y0: -y0, x1: W - x0, y1: H - y0 }, space.travel, space.sector, space.warp, space.phone);
  }

  // The sides of the field: the same space drawn small, then stretched back by
  // the browser (css blurs it further). It drifts slowly, ten frames a second do.
  const SOFT = 10;
  let field = null, softAt = 0;
  function drawSides(space, s, x0, y0, dim, now) {
    if (now - softAt < 100 && K === 0) return;
    softAt = now;
    const w = Math.ceil(window.innerWidth / s), h = Math.ceil(window.innerHeight / s);
    field = field || document.createElement('canvas');
    if (field.width !== w || field.height !== h) { field.width = w; field.height = h; }
    const f = field.getContext('2d');
    f.setTransform(1, 0, 0, 1, x0, y0);
    SPACE.paint(f, { x0: -x0, y0: -y0, x1: w - x0, y1: h - y0 }, space.travel, space.sector, 0, space.phone);
    if (K || w !== W || h !== H) {
      W = w; H = h; S = s; K = 0;                            // 0: the small canvas, any other screen resizes it
      canvas.width = Math.ceil(W / SOFT); canvas.height = Math.ceil(H / SOFT);
      canvas.style.width = `${W * S}px`; canvas.style.height = `${H * S}px`;
      ctx = canvas.getContext('2d');
    }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(field, 0, 0, canvas.width, canvas.height);
    ctx.fillStyle = `rgba(10,20,48,${dim})`; ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const frameDue = createFrameLimiter(60);
  function frame(now) {
    requestAnimationFrame(frame);
    if (!frameDue(now)) return;
    const gameOn = screenOn('screen-game');
    document.body.classList.toggle('in-game', gameOn);
    document.body.classList.toggle('lowfx', !!(window.gameSettings && window.gameSettings.lowfx));
    const dt = Math.min(50, now - (last || now));
    last = now;
    if (document.hidden) return;
    if (gameOn) {
      act = null;
      // phones are all playfield: nothing to paint around it
      const g = game;
      if (!g || !g.background || !g.canvas || isTouch()) return;
      const r = g.canvas.getBoundingClientRect();
      if (r.width < 10) return;
      const s = r.width / 480, gs = g.gs;
      // pause, upgrade choice and GAME OVER dim the whole screen, not only the field
      const dim = !gs ? 0.45 : gs.gameOver ? 0.9 : gs.paused || gs.perkChoice ? 0.85 : 0.45;
      drawSides(g.background, s, r.left / s, r.top / s + (g.padT || 0), dim, now);
    } else if (screenOn('screen-menu') || screenOn('screen-login') || screenOn('screen-register') || screenOn('screen-intro')) {
      drawMenu(now);
    } else {
      bg.update(dt * 0.5);
      const s = globe().s;
      drawSpace(bg, s, (window.innerWidth / s - 480) / 2, 0);
    }
  }

  function start() {
    if (started) return;
    started = true;
    canvas = document.createElement('canvas');
    canvas.id = 'space-backdrop';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);
    bg = new SpaceBackground();
    document.body.classList.add('has-backdrop');
    requestAnimationFrame(frame);
  }

  return { start, globe, portrait, play, stop() { act = null; }, setShip(v) { shipVisual = v; }, follow(g) { game = g; } };
})();

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => MenuBackdrop.start());
else MenuBackdrop.start();
