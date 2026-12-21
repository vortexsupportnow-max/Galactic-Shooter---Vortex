// ===== BACKDROP =====
// One canvas behind the whole page. On BASE it shows the Moon globe the menu is
// pinned to, with the pilot's own ship flying by; on the other screens, open
// lunar orbit; during a run on a PC, the very same space as the playfield, so
// the game has no visible edges. Drawn on the art's pixel grid.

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

  // Where the globe sits, in CSS pixels (arcade_menu.js pins the modes to it)
  function globe() {
    const s = portrait() ? window.innerWidth / 400 : window.innerHeight / 710;
    return portrait()
      ? { s, x: window.innerWidth * 0.66, y: window.innerHeight * 0.60, r: 380 * s }
      : { s, x: window.innerWidth * 0.70, y: window.innerHeight * 0.53, r: 380 * s };
  }

  const STARS = Array.from({ length: 170 }, (_, i) => [(i * 7919 % 9973) / 9973, (i * 6007 % 9949) / 9949, i % 9 === 0]);
  let shipVisual = null;
  function drawMenu(now) {
    const g = globe();
    setScale(g.s);
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#050609'; ctx.fillRect(0, 0, W, H);
    for (const [a, b, c] of STARS) { ctx.fillStyle = c ? '#a39c90' : '#45433f'; ctx.fillRect(Math.floor(a * W), Math.floor(b * H), 1, 1); }
    const gx = Math.round(g.x / S), gy = Math.round(g.y / S);
    SpriteBook.draw(ctx, 'globe', 0, gx, gy);
    const t = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : now / 1000, p = portrait();
    const sx = gx - (p ? 188 : 235) + Math.sin(t * 0.35) * 5, sy = gy + (p ? -20 : 112) + Math.sin(t * 0.6) * 3;
    const hull = ShipRenderer.sprite(shipVisual);
    ctx.globalAlpha = 0.58;                       // its shadow on the ground
    ctx.drawImage(darkOf(hull), Math.round(sx + 20 - hull.logicalW / 2), Math.round(sy + 17 - hull.logicalH / 2), hull.logicalW, hull.logicalH);
    ctx.globalAlpha = 1;
    ShipRenderer.draw(ctx, Math.round(sx), Math.round(sy), shipVisual, { time: now });
    if (typeof MenuShow !== 'undefined') MenuShow.draw(ctx, W, H, now);   // snow and fireworks
  }
  let darkSrc = null, dark = null;
  function darkOf(s) {
    if (darkSrc === s) return dark;
    dark = document.createElement('canvas'); dark.width = s.width; dark.height = s.height;
    const x = dark.getContext('2d');
    x.drawImage(s, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#050609'; x.fillRect(0, 0, s.width, s.height);
    if (SpriteBook.loaded) darkSrc = s;
    return dark;
  }

  function drawSpace(space, s, x0, y0) {
    setScale(s);
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.translate(x0, y0);
    SPACE.paint(ctx, { x0: -x0, y0: -y0, x1: W - x0, y1: H - y0 }, space.travel, space.sector, space.warp, space.phone);
  }

  const frameDue = createFrameLimiter(60);
  function frame(now) {
    requestAnimationFrame(frame);
    if (!frameDue(now)) return;
    const gameOn = screenOn('screen-game');
    document.body.classList.toggle('in-game', gameOn);
    const dt = Math.min(50, now - (last || now));
    last = now;
    if (document.hidden) return;
    if (gameOn) {
      // phones are all playfield: nothing to paint around it
      const g = game;
      if (!g || !g.background || !g.canvas || isTouch()) return;
      const r = g.canvas.getBoundingClientRect();
      if (r.width < 10) return;
      const s = r.width / 480;
      drawSpace(g.background, s, r.left / s, r.top / s + (g.padT || 0));
      // pause, upgrade choice and GAME OVER dim the whole screen, not only the field
      const gs = g.gs;
      if (gs && (gs.paused || gs.perkChoice || gs.gameOver)) {
        ctx.setTransform(K, 0, 0, K, 0, 0);
        ctx.fillStyle = `rgba(7,8,11,${gs.gameOver ? 0.88 : 0.8})`;
        ctx.fillRect(0, 0, W, H);
      }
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

  return { start, globe, portrait, setShip(v) { shipVisual = v; }, follow(g) { game = g; } };
})();

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => MenuBackdrop.start());
else MenuBackdrop.start();
