// ===== BACKDROP =====
// One canvas behind the whole page, on the art's pixel grid. The home has two
// pictures: the pilot's ship over the Earth (GIOCA) and the base on the Moon
// (Storia), one at a time: wide windows slide one over the other, in tall ones
// (phones) the view comes down from the sky to the Moon. Opening and login show the Earth rising over the Moon, the other screens open space.
// During a run on a PC it paints the playfield's space out of focus and darker,
// so the field stands out.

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

  // The scene's own centre and radius, in CSS pixels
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
  function drawRise(now) {
    const g = globe(), p = portrait();
    setScale(g.s);
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.imageSmoothingEnabled = false;
    SPACE.clouds(ctx, 0, 0, W, H, 430);
    for (const [a, b, c] of STARS) { ctx.fillStyle = c ? '#d5e6ee' : '#56709f'; ctx.fillRect(Math.floor(a * W), Math.floor(b * H), 1, 1); }
    const k = act ? Math.min(1, (now - act.at) / act.ms) : 1;
    const rise = act && act.name === 'sunrise' ? k : 1;
    const gx = Math.round(g.x / S), low = p ? Math.max(0, H - g.y / S - 206) : 0;   // the ground goes all the way down
    const gy = Math.round(g.y / S + low), up = 1 - out3(rise);
    SpriteBook.draw(ctx, 'bigEarth', 0, gx + (p ? 56 : 17), gy + (p ? -130 : -151) + up * 330);
    SpriteBook.draw(ctx, 'ground', 0, gx + (p ? 156 : -103), gy + (p ? 36 : 224) + up * 60);
    const t = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : now / 1000;
    const come = 1 - out3((rise - 0.5) / 0.5);
    const sx = gx - (p ? 188 : 235) + Math.sin(t * 0.35) * 5 - come * 70, sy = gy + (p ? -235 : -70) + Math.sin(t * 0.6) * 3 + come * H * 0.75;
    ShipRenderer.draw(ctx, Math.round(sx), Math.round(sy), shipVisual, { time: now, thrust: 1 + come * 1.2 });
    if (typeof MenuShow !== 'undefined') MenuShow.draw(ctx, W, H, now);   // snow and fireworks
    const dark = 1 - rise * 1.6;                                           // night before the dawn
    if (dark > 0) { ctx.fillStyle = `rgba(10,20,48,${dark})`; ctx.fillRect(0, 0, W, H); }
    if (act && k >= 1 && act.name === 'sunrise') act = null;
  }

  // ── The home's two pictures ─────────────────────────────────────────────
  const rail = () => (window.innerWidth >= 900 ? parseFloat(getComputedStyle(document.getElementById('screen-menu')).left) || 0 : 0);
  const barH = () => (window.innerWidth < 900 ? 64 : 0);
  const single = () => (window.innerWidth - rail()) / (window.innerHeight - barH()) < 0.9;
  let view = 'play', pan = 0, seen = 0;                     // pan: 0 = the ship, 1 = the Moon
  const lift = { play: 0, story: 0 };
  let hover = null;

  function starfield(x, w, drift, streak) {
    SPACE.clouds(ctx, x, 0, x + w, H, 430 + drift * 0.4);
    for (const [a, b, c] of STARS) {
      ctx.fillStyle = streak ? '#7d93b5' : c ? '#d5e6ee' : '#56709f';
      ctx.fillRect(Math.floor(x + a * w), Math.floor((b * H - drift * 0.3 + streak * streak * H + H * 9) % H), 1, 1 + streak * 26);
    }
  }

  // the pilot's own hull, four times the size it has in a run
  const PORTS = { selene: [[-30, 94], [26, 94]], arrow: [[-27, 76], [27, 76]], dart: [[-13, 82], [13, 82]], interceptor: [[-38, 74], [38, 74]], manta: [[-23, 66], [23, 66]], fortress: [[-47, 76], [0, 80], [47, 76]], crown: [[-28, 74], [28, 74]], phantom: [[-19, 60], [19, 60]], dragon: [[-22, 60], [22, 60]] };
  let big = null, bigKey = '';

  // The equipped aura, as it is in a run, four times larger: drawn small, then
  // enlarged twice along its edges (scale2x) so its pixels stay as fine as the
  // ship's. The glows are replayed at full size.
  const AR = 58;
  let auraSmall = null, auraBig = null, auraAt = 0, auraGlow = [];
  function scale2x(src, w, h) {
    const out = new Uint32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, p = src[i];
      const a = y ? src[i - w] : 0, d = y < h - 1 ? src[i + w] : 0, c = x ? src[i - 1] : 0, b = x < w - 1 ? src[i + 1] : 0;
      const o = y * 4 * w + x * 2;
      out[o] = c === a && c !== d && a !== b ? a : p;
      out[o + 1] = a === b && a !== c && b !== d ? b : p;
      out[o + w * 2] = d === c && d !== b && c !== a ? c : p;
      out[o + w * 2 + 1] = b === d && b !== a && d !== c ? d : p;
    }
    return out;
  }
  function bigAura(x, y, now) {
    if (!shipVisual || !shipVisual.aura) return;
    const n = AR * 2;
    if (!auraSmall) {
      auraSmall = document.createElement('canvas'); auraSmall.width = auraSmall.height = n;
      auraBig = document.createElement('canvas'); auraBig.width = auraBig.height = n * 4;
    }
    if (now - auraAt > 30) {
      auraAt = now;
      const a = auraSmall.getContext('2d', { willReadFrequently: true }), glow = FX.glow;
      a.clearRect(0, 0, n, n);
      auraGlow = [];
      FX.glow = (_, gx, gy, r, color, alpha) => auraGlow.push([gx - AR, gy - AR, Math.round(r / 3) * 12, color, alpha]);
      try { ShipRenderer.drawAura(a, AR, AR, shipVisual, calm() ? 1200 : now); } finally { FX.glow = glow; }
      const px = new Uint32Array(a.getImageData(0, 0, n, n).data.buffer), two = scale2x(scale2x(px, n, n), n * 2, n * 2);
      auraBig.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(two.buffer), n * 4, n * 4), 0, 0);
    }
    x = Math.round(x); y = Math.round(y);
    for (const [gx, gy, r, color, alpha] of auraGlow) FX.glow(ctx, x + gx * 4, y + gy * 4, r, color, alpha);
    ctx.drawImage(auraBig, x - AR * 4, y - AR * 4);
  }

  function bigShip(x, y, now, thrust) {
    const v = { ...DEFAULT_SHIP_VISUAL, ...(shipVisual || {}) }, hull = PORTS[v.hull] ? v.hull : 'arrow';
    const key = [hull, v.primary, v.secondary, v.accent, (v.stripes || []).join()].join('|');
    if (key !== bigKey && SpriteBook.loaded) {
      big = SpriteBook.paintStrip('big_' + hull, hull === 'selene' ? ['#4f9fa6', v.secondary, v.accent] : [v.primary, v.secondary, v.accent], v.stripes, 1)[0];
      bigKey = key;
    }
    if (!big) return;
    bigAura(x, y, now);
    const tones = ['#f4ffe8', v.engine, FX.shade(v.engine, -0.45)];
    for (const [px, py] of PORTS[hull]) {                   // flames: three hard tones, narrowing to a point
      const l = Math.round((10 + 34 * thrust) * (0.9 + 0.1 * Math.sin(now / 37 + px)));
      for (let j = 0; j < l; j += 2) {
        const t = j / l, w = Math.max(1, Math.round(6 * Math.sqrt(1 - t)));
        ctx.fillStyle = tones[t < 0.34 ? 0 : t < 0.7 ? 1 : 2];
        ctx.fillRect(Math.round(x + px) - w, Math.round(y + py) + j, w * 2, 2);
      }
    }
    ctx.drawImage(big, Math.round(x - big.width / 2), Math.round(y - big.height / 2));
  }

  function shade(x, y, rx, ry) {                            // what the base casts on the ground
    ctx.fillStyle = 'rgba(16,14,50,0.45)';
    for (let j = -ry; j <= ry; j++) { const w = Math.round(rx * Math.sqrt(1 - (j * j) / (ry * ry))); ctx.fillRect(Math.round(x - w), Math.round(y + j), w * 2, 1); }
  }

  function playPicture(x, w, mid, cy, off, now, up) {
    SpriteBook.draw(ctx, 'bigEarth', 0, x + w * (single() ? 0.62 : 0.56), cy + up + off * off * H * 0.2);
    const t = calm() ? 0 : now / 1000;
    bigShip(x + w / 2 + Math.sin(t * 0.35) * 3, mid + Math.sin(t * 0.7) * 3 - lift.play * 7 + up * 1.25 - off * off * off * H * 1.3, now, 0.25 + lift.play * 0.35 + off * 3);
  }
  function storyPicture(x, w, horizon, foot, down) {
    SpriteBook.draw(ctx, 'earth', 0, x + w * 0.78, horizon * (single() ? 0.5 : 0.53) + down * 0.5);
    SpriteBook.draw(ctx, 'ground', 0, x + w * 0.5, horizon + 170 + down);
    shade(x + w * 0.5 + 34, foot - 12 + down, 150, 12);
    SpriteBook.draw(ctx, 'homeBase', 0, x + w * 0.5, foot - 88 + down - lift.story * 6);
  }

  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  function drawHome(now) {
    const one = single(), left = rail(), dt = Math.min(50, now - (seen || now));
    seen = now;
    setScale(one ? (window.innerWidth - left) / 400 : Math.max(window.innerHeight / 710, (window.innerWidth - left) / 1480));
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const goal = view === 'story' ? 1 : 0, launch = act && act.name === 'launch', off = launch ? Math.min(1, (now - act.at) / act.ms) : 0;
    pan = calm() ? goal : pan + Math.max(-dt / 520, Math.min(dt / 520, goal - pan));
    for (const k in lift) lift[k] += ((hover === k && view === k ? 1 : 0) - lift[k]) * Math.min(1, dt / 70);
    const L = left / S, w = W - L, bottom = H - barH() / S;
    if (one) {
      const slabs = Math.min(window.innerWidth * 0.17, window.innerHeight * 0.105) * 2.3 / S, top = left ? 0 : 56 / S, foot = bottom - slabs;
      const p = pan * pan * (3 - 2 * pan), mid = (top + foot) / 2 + 2;
      starfield(0, W, p * 260, off);
      if (p < 1) playPicture(L, w, mid, mid + 20, off, now, -p * H);
      if (p > 0) storyPicture(L, w, top + (foot - top) * 0.5, top + (foot - top) * 0.9, (1 - p) * H);
    } else {
      // the doors' own edge, so the picture and its slab move as one
      const t = Math.min(window.innerHeight * 0.186, window.innerWidth * 0.15) / S, foot = bottom - t, full = w - t;
      const door = document.getElementById('btn-base-campaign').getBoundingClientRect().left / S;
      const edge = Math.round(door + (W - door) * Math.min(1, off * 3)), part = (x, x1, paint) => {
        if (x1 - x < 1) return;
        ctx.save(); ctx.beginPath(); ctx.rect(x, 0, x1 - x, H); ctx.clip(); paint(); ctx.restore();
      };
      part(0, edge, () => { starfield(0, W, 0, off); playPicture(Math.min(L, edge - full), full, foot / 2 + 8, foot / 2 + 16, off, now, 0); });
      part(edge, W, () => { starfield(0, W, 90, 0); storyPicture(edge, full, foot * 0.62, foot - 26, 0); });
    }
    if (typeof MenuShow !== 'undefined') MenuShow.draw(ctx, W, H, now);   // snow and fireworks
    if (off > 0.6) { ctx.fillStyle = `rgba(10,20,48,${(off - 0.6) / 0.4})`; ctx.fillRect(0, 0, W, H); }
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
  let rising = false, old = null, oldAt = 0;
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
    } else if (screenOn('screen-menu') && !document.body.classList.contains('opt-open')) {
      if (rising) {                                           // the opening melts into the home
        old = document.createElement('canvas'); old.width = canvas.width; old.height = canvas.height;
        old.getContext('2d').drawImage(canvas, 0, 0); oldAt = now; rising = false;
      }
      drawHome(now);
      const a = old && !calm() ? 1 - (now - oldAt) / 380 : 0;
      if (a > 0) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a; ctx.drawImage(old, 0, 0, canvas.width, canvas.height); ctx.globalAlpha = 1; } else old = null;
    } else if (screenOn('screen-login') || screenOn('screen-register') || screenOn('screen-intro')) {
      drawRise(now);
      rising = true;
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

  return { start, play, single, get view() { return view; }, set view(v) { view = v; }, hover(k) { hover = k; },
    stop() { act = null; }, setShip(v) { shipVisual = v; }, follow(g) { game = g; } };
})();

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => MenuBackdrop.start());
else MenuBackdrop.start();
