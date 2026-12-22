// ===== LUNAR FX: crate openings and the Fionda lunare =====
//
// Two full-screen canvas scenes. The server decides every prize before the
// scene starts: these only stage it.
//
//   GeodeOpening.play({ name, accent, results })   crates (abilities or auras)
//     the geode falls on the Moon; three blows break it, and the light leaking
//     from the cracks climbs the rarity ladder; it splits and the prizes fly out
//   SlingshotLaunch.play({ craters, landOn })       the daily spin
//     pull the meteorite back and let go: it swings behind the Moon and hops
//     from crater to crater into the one the server picked
//
// Both resolve their promise when the player closes the scene. A SALTA button
// jumps straight to the result.

const LunarStage = (function () {
  const INK = '#07080b';

  function open(title) {
    const el = document.createElement('div');
    el.className = 'lunar-stage';
    el.innerHTML = '<canvas></canvas><button class="btn btn-ghost btn-small lunar-skip" type="button">Salta</button>';
    document.body.appendChild(el);
    const cv = el.querySelector('canvas');
    const ctx = cv.getContext('2d');
    const st = { el, cv, ctx, W: 0, H: 0, D: 1, title, skip: el.querySelector('.lunar-skip') };
    const size = () => {
      st.D = Math.min(2, window.devicePixelRatio || 1);
      st.W = window.innerWidth; st.H = window.innerHeight;
      cv.width = Math.round(st.W * st.D); cv.height = Math.round(st.H * st.D);
      cv.style.width = st.W + 'px'; cv.style.height = st.H + 'px';
    };
    size();
    window.addEventListener('resize', size);
    st.close = () => { window.removeEventListener('resize', size); el.remove(); };
    if (window.Music && Music.setDuck) Music.setDuck(true);
    const close0 = st.close;
    st.close = () => { if (window.Music && Music.setDuck) Music.setDuck(false); close0(); };
    return st;
  }

  // type is set in screen pixels, over the art; both return the y of the next line
  function lines(ctx, text, maxW) {
    const out = [''];
    for (const w of String(text).split(' ')) {
      const n = out.length - 1, next = out[n] ? `${out[n]} ${w}` : w;
      if (maxW && out[n] && ctx.measureText(next).width > maxW) out.push(w); else out[n] = next;
    }
    return out;
  }
  function type(ctx, font, text, x, y, step, edge, col, a, maxW) {
    ctx.save();
    ctx.globalAlpha = cl(a); ctx.font = font; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    ctx.lineWidth = edge; ctx.strokeStyle = INK; ctx.fillStyle = col;
    const all = lines(ctx, text, maxW);
    all.forEach((l, i) => { ctx.strokeText(l, x, y + i * step); ctx.fillText(l, x, y + i * step); });
    ctx.restore();
    return y + all.length * step;
  }
  const label = (ctx, text, x, y, px, col, a = 1, maxW = 0) =>
    type(ctx, `800 ${px}px "Sofia Sans Extra Condensed", Impact, sans-serif`, text, x, y, px * 0.95, px * 0.3, col, a, maxW);
  const small = (ctx, text, x, y, px, col, a = 1, maxW = 0) =>
    type(ctx, `400 ${px}px B612, Verdana, sans-serif`, text, x, y, px * 1.45, 4, col, a, maxW);
  const sentence = str => { const x = String(str || '').toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };

  // hard-edged rays out of (x, y), drawn behind or in front of the rock
  function rays(ctx, t, x, y, n, len, w, col, a) {
    if (a <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const an = i / n * 6.283 + t * (i % 2 ? 0.16 : -0.11) + i * 1.7, l = len * (0.65 + 0.35 * Math.sin(t * 2.3 + i * 2.1)), d = w * (0.6 + 0.4 * Math.sin(i * 5.3));
      ctx.globalAlpha = a * (0.10 + 0.08 * (i % 3));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an - d) * l, Math.sin(an - d) * l); ctx.lineTo(Math.cos(an + d) * l, Math.sin(an + d) * l); ctx.fill();
    }
    ctx.restore();
  }

  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = t => 1 - Math.pow(1 - cl(t), 3);
  const lerp = (a, b, t) => a + (b - a) * t;
  return { open, label, small, sentence, rays, cl, ease, lerp };
})();

// ── Props (baked strips, see art/props.py) ──────────────────────────────────
const LunarArt = (function () {
  const cache = {};
  const ROCK = '#a89d8b', CORE = '#2f3a46';
  function keep(key, make) {
    if (cache[key]) return cache[key];
    const v = make();
    if (SpriteBook.loaded) cache[key] = v;
    return v;
  }
  // the geode in the crate's crystal colour: frame 0 whole … 3 about to split
  const geodeFrames = accent => keep('g' + accent, () => SpriteBook.paintStrip('geode', [ROCK, accent, CORE], null, 2));
  const halves = accent => keep('h' + accent, () => SpriteBook.paintStrip('geodeHalf', [ROCK, accent, CORE], null, 2));
  function body(name, size, zoom) {
    return keep(name + size, () => {
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = c.height = size; c.logicalW = c.logicalH = size;
      const [w] = SPRITE_SHEETS[name];
      SpriteBook.draw(x, name, 0, size / 2, size / 2, zoom * size / w);
      return c;
    });
  }
  return { geode: accent => geodeFrames(accent)[0], geodeFrames, halves, moon: () => body('globe', 152, 1), meteor: () => body('meteor0', 42, 1),
    // the loaded sling, for the dialog
    sling: () => keep('sling', () => {
      const c = document.createElement('canvas'), x = c.getContext('2d');
      c.width = 120; c.height = 92;
      SpriteBook.draw(x, 'sling', 0, 60, 46);
      for (let i = -39; i <= 39; i++) { x.fillStyle = i < 0 ? '#e6d3a0' : '#c8a967'; x.fillRect(60 + i, Math.round(10 + 21 * (1 - (i / 39) ** 2)), 1, 2); }
      SpriteBook.draw(x, 'tumble', 0, 60, 17, 0.8);
      return c;
    }) };
})();

// ── Crate opening ───────────────────────────────────────────────────────────
const GeodeOpening = (function () {
  const S = LunarStage;
  const LADDER = ['common', 'rare', 'epic', 'legendary'];
  const LIGHT = { common: '#f3ecdf', rare: '#8fd0e6', epic: '#c39bea', legendary: '#f2c14e' };
  const COL = r => LIGHT[r] || LIGHT.common;
  const FALL = 0.62, SPLIT = 0.75;

  function play({ name = 'CASSA', accent = '#b79ad0', results = [] }) {
    return new Promise(resolve => {
      const st = S.open(name);
      const { ctx } = st;
      // reduced motion / reduced effects: no shake, softer flashes, fewer rays
      const calm = matchMedia('(prefers-reduced-motion:reduce)').matches || !!(window.gameSettings && window.gameSettings.lowfx);
      const best = results.reduce((m, r) => Math.max(m, LADDER.indexOf(r.rarity)), 0);
      const geo = LunarArt.geodeFrames(accent), half = LunarArt.halves(accent);
      const R = (a, b) => a + Math.random() * (b - a);
      const stars = Array.from({ length: 130 }, (_, i) => [Math.random(), Math.random() * 0.8, i % 9 === 0]);

      let state = 'fall', at = 0, t = 0, last = performance.now(), hits = 0, hitAt = -9, freeze = 0, shake = 0, flash = 0;
      let raf = 0, done = false, bits = [], shown = 0;
      let L = null;   // layout of this frame, in art pixels

      const sound = fn => { try { fn(); } catch (e) {} };
      const to = s => { state = s; at = t; };
      // the light tells a little more at every blow, all of it at the last one
      const lightCol = () => COL(LADDER[Math.round(best * Math.min(hits, 3) / 3)]);

      function dust(n, x, y, v, col) {
        for (let i = 0; i < n; i++) {
          const side = Math.random() < 0.5 ? -1 : 1;
          bits.push({ k: 'd', x: x + side * R(4, 30), y, vx: side * R(v * 0.4, v), vy: -R(2, v * 0.35), g: 26, life: R(0.5, 1.2), s: R(1, 4) | 0, c: col || (Math.random() < 0.5 ? '#6d6961' : '#a39c90') });
        }
      }
      function chips(n, x, y, v) {
        for (let i = 0; i < n; i++) {
          const a = R(-Math.PI, 0);
          bits.push({ k: i % 3 ? 'c' : 'r', f: (Math.random() * 6) | 0, x: x + R(-16, 16), y: y + R(-16, 10), vx: Math.cos(a) * R(v * 0.3, v), vy: Math.sin(a) * R(v * 0.5, v) - 20, g: 260, life: R(0.9, 1.6), s: R(2, 5) | 0, c: [accent, '#dbd2c1', '#5f584d', lightCol()][(Math.random() * 4) | 0], floor: true });
        }
      }

      function hit() {
        if (state !== 'wait' || t - hitAt < 0.16) return;
        hits++; hitAt = t;
        freeze = 0.05 + hits * 0.02; shake = 3 + hits * 2; flash = 0.3;
        chips(6 + hits * 5, L.x, L.y, 90 + hits * 40);
        dust(6, L.x, L.ground, 40);
        sound(() => { Sounds.explosion(false); playTone(150 + hits * 60, 'square', 0.09, 0.09); playTone([523, 659, 880][hits - 1], 'triangle', 0.4, 0.08); });
        if (navigator.vibrate) { try { navigator.vibrate(18 + hits * 10); } catch (e) {} }
        if (hits >= 3) to('split');
      }
      function open() {
        to('open'); freeze = 0.07; shake = 12; flash = 1; shown = 0;
        chips(calm ? 14 : 44, L.x, L.y, 230); dust(26, L.x, L.ground, 110);
        sound(() => Sounds.explosion(true));
      }
      const landed = i => 0.55 + i * 0.32;      // when prize i reaches its place
      const settled = () => state === 'open' && t - at > landed(results.length - 1) + 0.45;
      const finish = () => {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        document.removeEventListener('keydown', onKey);
        st.close(); resolve();
      };
      const act = () => { if (state === 'wait') hit(); else if (settled()) finish(); };
      const skip = () => {
        if (settled()) { finish(); return; }
        hits = 3; bits = []; flash = 0; shake = 0; freeze = 0; state = 'open'; at = t - 9; shown = results.length;
      };
      const onKey = e => {
        if (e.repeat) return;
        if (e.code === 'Escape') { skip(); return; }
        if (['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(e.code)) { e.preventDefault(); act(); }
      };
      st.cv.addEventListener('pointerdown', e => { e.preventDefault(); act(); });
      document.addEventListener('keydown', onKey);
      st.skip.textContent = 'Salta';
      st.skip.addEventListener('click', skip);

      const rays = (...a) => S.rays(ctx, t, ...a);
      const label = (...a) => S.label(ctx, ...a);
      const small = (...a) => S.small(ctx, ...a);
      const sentence = S.sentence;

      function put(im, x, y, sx = 1, sy = 1, rot = 0) {
        ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (rot) ctx.rotate(rot); ctx.scale(sx, sy);
        ctx.drawImage(im, -im.logicalW / 2, -im.logicalH / 2, im.logicalW, im.logicalH);
        ctx.restore();
      }

      function layout() {
        const s = Math.max(1, Math.min(st.W / 190, st.H / 330)), W = st.W / s, H = st.H / s;
        const ground = Math.round(H * 0.70);
        return { s, W, H, ground, x: Math.round(W / 2), y: ground - 36 };
      }

      function frame(now) {
        raf = requestAnimationFrame(frame);
        let dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (freeze > 0) { freeze -= dt; dt = 0; }
        t += dt;
        L = layout();
        const { s, W, H, ground, x: X, y: Y } = L, k = st.D * s;
        shake = Math.max(0, shake - dt * 26); flash = Math.max(0, flash - dt * 2.6);
        const q = calm ? 0 : shake;
        ctx.setTransform(k, 0, 0, k, Math.round(R(-q, q)) * k, Math.round(R(-q, q)) * k);
        ctx.imageSmoothingEnabled = false;

        // the Moon under a black sky, the Earth low on the right
        ctx.fillStyle = '#050609'; ctx.fillRect(-20, -20, W + 40, H + 40);
        for (const [a, b, c] of stars) { ctx.fillStyle = c ? '#a39c90' : '#45433f'; ctx.fillRect(Math.floor(a * W), Math.floor(b * H), 1, 1); }
        SpriteBook.draw(ctx, 'earth', 0, W * 0.82, H * 0.24);
        const e = t - at, col = lightCol();

        const lit = state === 'open' ? Math.max(0.5, 1 - e * 0.5) : state === 'split' ? 0.5 + e / SPLIT * 0.5 : hits / 6;
        if (state === 'open' || state === 'split') rays(X, Y, calm ? 7 : 13, Math.max(W, H) * 0.8, 0.09, col, state === 'open' ? S.cl(1.5 - e * 0.3, 0.45) : e / SPLIT);
        SpriteBook.draw(ctx, 'globe', 0, X, ground + 366);
        if (hits) {                                    // its light on the ground
          ctx.save(); ctx.globalAlpha = lit * 0.34; ctx.fillStyle = col;
          for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(X, ground + 3, 50 + i * 26 + hits * 6, 9 + i * 6, 0, 0, 7); ctx.fill(); ctx.globalAlpha *= 0.55; }
          ctx.restore();
        }

        if (state === 'fall') {
          const u = Math.min(1, e / FALL), y = Y - (1 - u * u) * (H * 0.9);
          ctx.fillStyle = accent;
          for (let i = 0; i < 9; i++) { ctx.globalAlpha = 0.5 - i * 0.05; ctx.fillRect(X - 22 + i * 5.2, y - 46 - R(20, 80), 2, 60); }
          ctx.globalAlpha = 1;
          put(geo[0], X, y, 0.96, 1.06);
          if (u >= 1) { to('wait'); hitAt = t; shake = 8; flash = 0.35; dust(40, X, ground, 120); sound(() => Sounds.explosion(true)); }
        } else if (state === 'wait' || state === 'split') {
          const since = t - hitAt, sq = Math.max(0, 1 - since / 0.2) * 0.12;
          const tremble = state === 'split' ? 1 + e * 3 : hits * 0.35 * (Math.sin(t * 3) > 0.7 ? 1 : 0);
          ctx.fillStyle = 'rgba(5,6,9,0.55)'; ctx.beginPath(); ctx.ellipse(X + 10, ground + 2, 46, 8, 0, 0, 7); ctx.fill();
          put(geo[Math.min(3, hits)], X + (calm ? 0 : R(-tremble, tremble)), Y + sq * 30, 1 + sq, 1 - sq);
          if (hits) rays(X, Y, 5 + hits * 2, 40 + hits * 26 + (state === 'split' ? e * 160 : 0), 0.07, col, 0.7 + hits * 0.5);
          if (state === 'split' && e > SPLIT) open();
        } else {
          // the halves fall apart and stay on the ground with their crystals up
          const u = Math.min(1, e / 0.5), side = Math.min(74, W * 0.33), lift = Math.sin(Math.min(1, u) * Math.PI) * 34;
          for (const d of [-1, 1]) {
            ctx.fillStyle = 'rgba(5,6,9,0.5)'; ctx.beginPath(); ctx.ellipse(X + d * side * S.ease(u) + 8, ground + 5, 32, 6, 0, 0, 7); ctx.fill();
            put(half[d < 0 ? 0 : 1], X + d * side * S.ease(u), Y + 10 - lift, 1, 1, d * u * 0.2);
          }
        }

        // rubble and dust
        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i];
          b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.floor && b.y > ground + 6 && b.vy > 0) { b.y = ground + 6; b.vy *= -0.35; b.vx *= 0.6; }
          if ((b.life -= dt) <= 0) { bits.splice(i, 1); continue; }
          if (b.k === 'r') SpriteBook.draw(ctx, 'rock', b.f, b.x, b.y, 0.25);
          else { ctx.globalAlpha = b.k === 'd' ? Math.min(0.7, b.life) : 1; ctx.fillStyle = b.c; ctx.fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s); ctx.globalAlpha = 1; }
        }

        if (state === 'open') prizes(e);
        if (flash > 0) { ctx.globalAlpha = flash * (calm ? 0.3 : 0.85); ctx.fillStyle = state === 'open' ? '#ffffff' : col; ctx.fillRect(-20, -20, W + 40, H + 40); ctx.globalAlpha = 1; }

        // words
        ctx.setTransform(st.D, 0, 0, st.D, 0, 0);
        const u = Math.max(14, Math.min(st.W / 27, st.H / 46));
        if (state !== 'open') {
          label(sentence(st.title).replace(/(^| )(\w)/, m => m.toUpperCase()), st.W / 2, u * 4.4, u * 2.4, '#f3ecdf');
          if (state === 'wait' && e > 0.25) {
            const by = (ground + 34) * s;
            label(['Colpisci la roccia', 'Ancora', 'Un ultimo colpo'][hits], st.W / 2, by + u * 1.4, u * 2, '#f3ecdf', (e - 0.25) * 4);
            for (let i = 0; i < 3; i++) { ctx.fillStyle = i < hits ? col : 'rgba(243,236,223,0.28)'; ctx.fillRect(st.W / 2 + (i - 1) * u * 1.5 - u * 0.5, by + u * 2.4, u, u * 0.3); }
          }
        } else if (settled()) label('Tocca per continuare', st.W / 2, st.H - u * 2.4, u * 1.5, '#f3ecdf', 0.85 + 0.15 * Math.sin(t * 3));
      }

      // every prize flies out of the crack to its own place and stays there
      function prizes(e) {
        const { s, W, H, x: X, y: Y } = L, n = results.length;
        const u = Math.max(14, Math.min(st.W / 27, st.H / 46)) / s;                    // the type unit, in art pixels
        const gap = Math.min(96, (W - 8) / Math.max(1, n)), size = n === 1 ? 64 : Math.min(48, gap - 10), ty = Math.max(size / 2 + u * 2, Math.min(H * 0.28, Y - 38 - u * (n === 1 ? 9.5 : 7) - size / 2));
        results.forEach((r, i) => {
          const start = landed(i) - 0.5, v = S.cl((e - start) / 0.5);
          if (v <= 0) return;
          const px = X + (i - (n - 1) / 2) * gap, x = S.lerp(X, px, S.ease(v)), y = S.lerp(Y, ty, S.ease(v)) - Math.sin(v * Math.PI) * 30;
          const col = COL(r.rarity);
          if (v >= 1 && shown <= i) {
            shown = i + 1; shake = r.rarity === 'legendary' ? 8 : 2;
            if (r.rarity === 'legendary') flash = 0.4;
            for (let j = 0; j < (calm ? 6 : 18); j++) { const a = R(0, 6.283); bits.push({ k: 'c', x: px, y: ty, vx: Math.cos(a) * R(30, 110), vy: Math.sin(a) * R(30, 110), g: 40, life: R(0.3, 0.8), s: R(1, 3) | 0, c: col }); }
            sound(() => { const f = { common: 440, rare: 554, epic: 659, legendary: 880 }[r.rarity] || 440; playTone(f, 'triangle', 0.35, 0.1); setTimeout(() => playTone(f * 1.5, 'triangle', 0.4, 0.08), 90); if (r.rarity === 'legendary') Sounds.levelup(); });
          }
          if (v >= 1) rays(x, y, 9, size * (r.rarity === 'legendary' ? 1.7 : 1.15), 0.14, col, LADDER.indexOf(r.rarity) * 0.7 + 0.4);
          const pop = v < 1 ? 0.35 + v * 0.65 : 1 + Math.max(0, 0.22 - (e - landed(i)) * 1.4), bob = v >= 1 && !calm ? Math.sin(t * 2 + i) * 1.5 : 0;
          const z = size * pop;
          ctx.save(); ctx.translate(Math.round(x), Math.round(y + bob)); if (v < 1) ctx.rotate((1 - v) * 5);
          ctx.fillStyle = '#07080b'; ctx.fillRect(-z / 2 - 2, -z / 2 - 2, z + 4, z + 4);
          if (r.icon) ctx.drawImage(r.icon, -z / 2, -z / 2, z, z);
          ctx.fillStyle = col; ctx.fillRect(-z / 2 - 2, z / 2 + 2, z + 4, 2);
          ctx.restore();
          const a = (e - landed(i)) * 5;
          if (a > 0) {
            ctx.save(); ctx.setTransform(st.D, 0, 0, st.D, 0, 0);
            const cx = x * s, mw = (gap - 6) * s, big = (n === 1 ? 3 : 1.75) * u * s;
            let ly = (ty + size / 2 + 8) * s + big;
            ly = label(sentence(r.title).replace(/(^| )(\S)/g, m => m.toUpperCase()), cx, ly, big, '#f3ecdf', a, n === 1 ? st.W * 0.9 : mw);
            ly = label(typeof rarityLabel === 'function' ? sentence(rarityLabel(r.rarity)) : r.rarity, cx, ly + u * s * 0.35, u * s * 1.35, col, a);
            for (const line of String(r.note || '').split(' · ').filter(Boolean)) { small(sentence(line), cx, ly + u * s * 0.3, u * s * (n === 1 ? 0.9 : 0.68), '#a39c90', a); ly += u * s * 1.15; }
            ctx.restore();
          }
        });
      }
      raf = requestAnimationFrame(frame);
    });
  }

  return { play };
})();

// ── Fionda lunare: the daily spin ───────────────────────────────────────────
// One continuous shot around the Moon: the sling on the ground, the climb with
// the camera pulling back, the swing behind the globe, then low-gravity hops
// from crater to crater until the one the server picked.
const SlingshotLaunch = (function () {
  const S = LunarStage;
  const R = 380;                                   // radius of the globe strip = world unit
  const GROUND = -366, SLING = GROUND - 38;        // the sling stands on the north pole
  const REST = SLING - 30, PULL = 36;              // cradle height and how far it can be drawn
  const tip = k => ({ x: 41 - 10 * k, y: SLING - 36 + 15 * k });   // same formula as art/props.py
  const CLIMB = 0.62, SWING = 1.95, TURN = 3.5 * Math.PI;           // one lap and three quarters
  const TEETER = 0.42;                             // the pause on the edge before the last hop
  const smooth = v => { v = S.cl(v); return v * v * (3 - 2 * v); };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // craters: [{ label, color, icon }], clockwise from the top; landOn: index;
  // result: { title, body, meta, color, art } (art = canvas, else the crater's icon)
  function play({ title = 'FIONDA LUNARE', craters = [], landOn = 0, result = null }) {
    return new Promise(resolve => {
      const st = S.open(title), { ctx } = st;
      const calm = matchMedia('(prefers-reduced-motion:reduce)').matches || !!(window.gameSettings && window.gameSettings.lowfx);
      const n = craters.length, win = craters[landOn] || {}, col = (result && result.color) || win.color || '#d8bb7c';
      const spots = craters.map((c, i) => {        // a ring on the near side, not too regular
        const a = i / n * Math.PI * 2 - Math.PI / 2 + Math.sin(i * 2.7) * 0.07, r = R * (0.63 + Math.sin(i * 4.1) * 0.035);
        return { x: Math.cos(a) * r, y: Math.sin(a) * r, lit: -9 };
      });
      const stars = Array.from({ length: 170 }, (_, i) => [Math.random(), Math.random(), i % 9 === 0]);

      let state = 'aim', at = 0, t = 0, last = performance.now(), raf = 0, done = false;
      let drag = null, pull = { x: 0, y: 0 }, key = false, power = 0, from = null, notch = 0;
      let path = [], hop = 0, trail = [], bits = [], shake = 0, flash = 0, freeze = 0;
      let cam = null, met = { x: 0, y: REST, z: 1, lift: 0 };
      const sound = fn => { try { fn(); } catch (e) {} };
      const buzz = ms => { if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } };
      const to = s => { state = s; at = t; };

      // ── Camera: centre in world units, z = screen pixels per unit ──
      const near = () => { const z = Math.max(1, Math.min(st.W / 190, st.H / 330)); return { x: 0, y: GROUND - st.H * 0.2 / z, z }; };
      const whole = () => { const z = Math.min(st.W * 0.88, st.H * 0.66) / (R * 2); return { x: 0, y: st.W < st.H ? st.H * 0.02 / z : 0, z }; };
      const close = p => { const z = whole().z * 2; return { x: p.x, y: p.y - st.H * 0.2 / z, z }; };
      const blend = (a, b, u) => {                 // zoom moves by ratio, so the pull-back feels even
        const z = a.z * Math.pow(b.z / a.z, u), v = Math.abs(a.z - b.z) < 1e-6 ? u : (1 / z - 1 / a.z) / (1 / b.z - 1 / a.z);
        return { x: S.lerp(a.x, b.x, v), y: S.lerp(a.y, b.y, v), z };
      };
      const sx = x => st.W / 2 + (x - cam.x) * cam.z, sy = y => st.H / 2 + (y - cam.y) * cam.z;

      // ── Input ──
      const drawn = () => S.cl(Math.hypot(pull.x, pull.y) / PULL);
      function launch() {
        power = drawn(); from = { x: pull.x, y: REST + pull.y };
        const hops = 4 + Math.round(power * 2);    // a stronger pull bounces longer
        path = Array.from({ length: hops + 1 }, (_, i) => (((landOn - hops + i) % n) + n) % n);
        to('fly'); shake = 5 + power * 5; key = false; drag = null;
        puff(16, 0, GROUND, near().z, 90);
        buzz(35);
        sound(() => { Sounds.explosion(false); playTone(180, 'sawtooth', 0.25, 0.08); playTone(520, 'triangle', 0.5, 0.07); });
      }
      const ended = () => state === 'result' && t - at > 1.3;
      const finish = () => {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp);
        st.close(); resolve();
      };
      const onDown = e => {
        e.preventDefault();
        if (ended()) finish(); else if (state === 'aim') drag = { x: e.clientX, y: e.clientY };
      };
      const onMove = e => {
        if (!drag || state !== 'aim') return;
        const k = 1 / Math.min(near().z, 3.2);
        let x = (e.clientX - drag.x) * k * 0.7, y = Math.max(0, (e.clientY - drag.y) * k);
        const l = Math.hypot(x, y); if (l > PULL) { x *= PULL / l; y *= PULL / l; }
        pull = { x: S.cl(x, -14, 14), y };
      };
      const onUp = () => { if (drag && state === 'aim' && drawn() > 0.3) launch(); drag = null; };
      const DRAW = ['Space', 'Enter', 'ArrowDown', 'KeyS'];
      const onKey = e => {
        if (e.code === 'Escape') { skip(); return; }
        if (!DRAW.includes(e.code)) return;
        e.preventDefault();
        if (ended()) { if (!e.repeat) finish(); } else if (state === 'aim') key = true;
      };
      const onKeyUp = e => { if (key && DRAW.includes(e.code) && state === 'aim') { key = false; if (drawn() > 0.3) launch(); } };
      function skip() {
        if (state === 'result') { finish(); return; }
        trail = []; bits = []; shake = flash = freeze = 0; state = 'result'; at = t - 9; cam = close(spots[landOn]);
      }
      st.cv.addEventListener('pointerdown', onDown);
      st.cv.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
      document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp);
      st.skip.addEventListener('click', skip);

      // ── Dust and chips; v and s in screen pixels at zoom z ──
      function puff(count, x, y, z, v, tint) {
        for (let i = 0; i < (calm ? count / 3 : count); i++) {
          const a = rnd(0, 6.283), q = rnd(0.3, 1) * v / z;
          bits.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q * 0.6 - q * 0.25, g: v * 0.5 / z, life: rnd(0.35, 0.95), s: rnd(2, 6) / z, c: tint && i % 3 === 0 ? tint : ['#6d6961', '#a39c90', '#dbd2c1'][i % 3] });
        }
      }
      function touch(i, final) {
        const p = spots[path[i]], z = whole().z;
        p.lit = t;
        if (final) {
          to('result'); freeze = 0.09; shake = 13; flash = 0.9;
          puff(70, p.x, p.y, z, 210, col); buzz(60);
          sound(() => { Sounds.explosion(true); setTimeout(() => Sounds.levelup(), 380); });
        } else {
          shake = Math.max(shake, 2.5); puff(12, p.x, p.y, z, 70); buzz(12);
          sound(() => { playTone(300 + i * 55, 'triangle', 0.16, 0.1); playTone(95, 'square', 0.07, 0.07); });
        }
      }

      // ── Where the meteorite is ──
      const hopTime = i => 0.25 + 0.55 * Math.pow(i / (path.length - 1), 2.2);
      function fly(e) {
        const top = -R * 1.42;
        if (e < CLIMB) return { x: from.x * (1 - S.ease(e / CLIMB)), y: S.lerp(from.y, top, S.ease(e / CLIMB)), z: 1, lift: 0 };
        const v = S.cl((e - CLIMB) / SWING), a = TURN * Math.pow(v, 1.4), r = S.lerp(1.42, 1.17, v) * R;
        return { x: Math.sin(a) * 0.66 * r, y: (-Math.cos(a) - Math.sin(a) * 0.18) * r, z: -Math.sin(a), lift: 0 };
      }
      function step(dt) {
        const e = t - at;
        if (state === 'aim') {
          if (key) pull = { x: 0, y: Math.min(PULL, pull.y + dt * 44) };
          else if (!drag) { const k = Math.exp(-dt * 14); pull = { x: pull.x * k, y: pull.y * k }; }
          const m = Math.floor(drawn() * 5);
          if (m > notch) { sound(() => playTone(150 + m * 45, 'square', 0.05, 0.05)); buzz(6); }
          notch = m;
          const idle = !drag && !key && !calm ? Math.max(0, Math.sin(t * 2.4)) ** 3 * 9 : 0;   // shows the gesture
          met = { x: pull.x, y: REST + pull.y + idle, z: 1, lift: 0 };
        } else if (state === 'fly') {
          if (e >= CLIMB + SWING) { from = fly(e); hop = 0; to('hop'); } else met = fly(e);
        }
        if (state === 'hop') {
          const a = hop ? spots[path[hop - 1]] : from, b = spots[path[hop]], final = hop === path.length - 1;
          const wait = final && hop ? TEETER : 0, u = S.cl((t - at - wait) / hopTime(hop));
          if (t - at < wait) { const w = (t - at) / wait; met = { x: a.x + Math.sin(w * 19) * 9 * w, y: a.y + Math.cos(w * 23) * 4 * w, z: 1, lift: 0 }; }
          else met = { x: S.lerp(a.x, b.x, u), y: S.lerp(a.y, b.y, u), z: 1, lift: Math.sin(u * Math.PI) * (hop ? 0.16 + 0.3 * hop / path.length : 0.08) };
          if (u >= 1) { touch(hop, final); if (!final) { hop++; at = t; } }
        }
        if (state === 'fly' || state === 'hop') {
          const p = { x: met.x, y: met.y - met.lift * R, back: met.z < 0, t }, o = trail[trail.length - 1];
          if (o) for (const k of [0.33, 0.67]) trail.push({ x: S.lerp(o.x, p.x, k), y: S.lerp(o.y, p.y, k), back: p.back, t: S.lerp(o.t, t, k) });
          trail.push(p);
        }
        while (trail.length && t - trail[0].t > 0.5) trail.shift();
      }

      function aimCamera(dt) {
        const e = t - at, A = near(), B = whole();
        if (state === 'aim') { const k = 1 + drawn() * 0.07; cam = { x: 0, y: A.y + drawn() * 5, z: A.z * k }; }
        else if (state === 'fly') {
          cam = blend({ ...A, z: A.z * (1 + power * 0.07) }, B, smooth((e - 0.1) / 1.25));
          cam.y = Math.min(cam.y, met.y + st.H * 0.32 / cam.z);       // never lose it on the way up
        } else {
          const g = hop / Math.max(1, path.length - 1), want = state === 'result' ? close(spots[landOn]) : { x: met.x * 0.45 * g, y: B.y + met.y * 0.45 * g, z: B.z * (1 + 0.45 * g * g) };
          const k = 1 - Math.exp(-dt * (state === 'result' ? 4.2 : 3));
          cam = blend(cam, want, k);
        }
      }

      // ── Drawing ──
      const world = q => ctx.setTransform(st.D * cam.z, 0, 0, st.D * cam.z, Math.round(st.D * (st.W / 2 - cam.x * cam.z + q[0])), Math.round(st.D * (st.H / 2 - cam.y * cam.z + q[1])));
      const screen = q => ctx.setTransform(st.D, 0, 0, st.D, Math.round(st.D * q[0]), Math.round(st.D * q[1]));
      function band(x0, y0, x1, y1, c) {
        const k = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); ctx.fillStyle = c;
        for (let i = 0; i <= k; i++) ctx.fillRect(Math.round(S.lerp(x0, x1, i / k)) - 1, Math.round(S.lerp(y0, y1, i / k)) - 1, 2, 2);
      }
      function sling(front) {
        const e = t - at;
        let k = 0;
        if (state === 'aim') k = S.cl((met.y - REST) / PULL); else if (state === 'fly') k = power * Math.exp(-e * 6) * Math.cos(e * 34);
        const p = tip(Math.max(-0.3, k)), held = state === 'aim';
        const mx = held ? met.x : 0, my = held ? met.y + 7 : p.y + 6 + k * 26;
        if (!front) {
          ctx.fillStyle = 'rgba(5,6,9,0.55)'; ctx.beginPath(); ctx.ellipse(10, GROUND + 4, 58, 7, 0, 0, 7); ctx.fill();
          SpriteBook.draw(ctx, 'sling', k < -0.1 ? 6 : Math.round(S.cl(k) * 5), 0, SLING);
          band(-p.x, p.y, mx - 12, my, '#74562c'); band(p.x, p.y, mx + 12, my, '#74562c');
          return;
        }
        band(-p.x, p.y + 2, mx - 13, my + 2, '#e6d3a0'); band(p.x, p.y + 2, mx + 13, my + 2, '#c8a967');
        for (let i = -13; i <= 13; i++) { const q = held ? Math.round(9 * (1 - (i / 14) ** 2)) : 2; ctx.fillStyle = i < 0 ? '#c8a967' : '#8a6a38'; ctx.fillRect(Math.round(mx) + i, Math.round(my) + q, 1, 4); }
      }
      function drawTrail(back) {
        for (const p of trail) {
          if (p.back !== back) continue;
          const k = 1 - (t - p.t) / 0.5, s = Math.max(2, size() * 0.34 * k);
          ctx.globalAlpha = k * 0.85; ctx.fillStyle = k > 0.75 ? '#fff6e2' : k > 0.45 ? '#e6d3a0' : k > 0.2 ? '#a27f45' : '#4b361c';
          ctx.fillRect(Math.round(sx(p.x) - s / 2), Math.round(sy(p.y) - s / 2), Math.ceil(s), Math.ceil(s));
        }
        ctx.globalAlpha = 1;
      }
      const size = () => {                         // the meteorite stays readable at every distance
        const a = near().z, b = whole().z, far = Math.max(38, b * R * 0.16), q = Math.log(cam.z / b) / Math.log(a / b);
        return S.lerp(far, a * 42, S.cl(q)) * (1 + (state === 'fly' && t - at > CLIMB ? met.z * 0.3 : 0) + met.lift * 1.3);
      };
      function meteor() {
        const s = size(), spin = state === 'aim' ? 0 : state === 'fly' ? (t - at) * 20 : t * 13;
        const q = state === 'aim' && !calm ? drawn() ** 3 * 1.6 : 0;
        if (state === 'hop') {
          ctx.fillStyle = 'rgba(5,6,9,0.6)'; ctx.beginPath(); ctx.ellipse(sx(met.x) + s * 0.16 + met.lift * s * 2, sy(met.y) + s * 0.3 + met.lift * s, s * 0.36 * (1 - met.lift * 0.6), s * 0.18 * (1 - met.lift * 0.6), 0, 0, 7); ctx.fill();
        }
        SpriteBook.draw(ctx, 'tumble', spin, sx(met.x) + rnd(-q, q), sy(met.y - met.lift * R) + rnd(-q, q), s / 42);
      }
      function pits(show) {
        const d = whole().z * R * 2, px = S.cl(d * 0.15, 46, 96), k = px / 48 / whole().z, u = S.cl(px * 0.27, 13, 24);
        spots.forEach((p, i) => {
          const c = craters[i], a = S.cl(show * 9 - i * 0.9), won = state === 'result' && i === landOn, glow = won ? 1 : S.cl(1 - (t - p.lit) / 0.5);
          if (a <= 0) return;
          const fade = state === 'result' && !won ? Math.max(0.25, 1 - (t - at) * 2) : 1, x = sx(p.x), y = sy(p.y), w = px * cam.z / whole().z;
          ctx.globalAlpha = a * fade;
          SpriteBook.draw(ctx, 'crater', 0, x, y, k * cam.z);
          ctx.fillStyle = glow > 0 ? c.color : '#0d0f13'; ctx.globalAlpha = a * fade * (glow > 0 ? 0.45 + glow * 0.55 : 0.82);
          ctx.beginPath(); ctx.arc(x, y, w * 0.29, 0, 7); ctx.fill(); ctx.globalAlpha = a * fade;
          if (won) { ctx.globalAlpha = 0.55; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, w * (0.15 + 0.02 * Math.sin(t * 5)), 0, 7); ctx.fill(); ctx.globalAlpha = 1; return; }
          PixelIcons.draw(ctx, c.icon, Math.round(x), Math.round(y), Math.round(w * 0.42 * (0.6 + 0.4 * a) * (1 + glow * 0.25)));
          S.label(ctx, S.sentence(c.label), x, y + w * 0.5 + u * 0.72, u, glow > 0 ? '#ffffff' : '#f3ecdf', a * fade);
          ctx.globalAlpha = 1;
        });
      }

      function prize(e) {
        const p = spots[landOn], u = Math.max(14, Math.min(st.W / 27, st.H / 46)), v = S.cl((e - 0.12) / 0.6), z0 = Math.min(st.W * 0.3, st.H * 0.17);
        if (v <= 0) return;
        const cx = sx(p.x), cy = sy(p.y), x = S.lerp(cx, st.W / 2, S.ease(v)), y = S.lerp(cy, st.H * 0.23, S.ease(v)) + (v >= 1 && !calm ? Math.sin(t * 2) * 4 : 0);
        ctx.fillStyle = col;                       // a shaft of light from the crater to the prize
        for (let i = 0; i < 3; i++) { const w = z0 * (0.62 - i * 0.17); ctx.globalAlpha = 0.09 * v; ctx.beginPath(); ctx.moveTo(cx - w * 0.6, cy); ctx.lineTo(x - w, y); ctx.lineTo(x + w, y); ctx.lineTo(cx + w * 0.6, cy); ctx.fill(); }
        ctx.globalAlpha = 1;
        S.rays(ctx, t, x, y, calm ? 7 : 12, z0 * 1.5, 0.12, col, v * 1.7);
        const s = z0 * (0.3 + 0.7 * S.ease(v)) * (1 + Math.max(0, 0.2 - Math.abs(e - 0.75)) * 0.9);
        ctx.fillStyle = '#07080b'; ctx.beginPath(); ctx.arc(x, y, s * 0.62, 0, 7); ctx.fill();
        ctx.lineWidth = Math.max(3, s * 0.035); ctx.strokeStyle = col; ctx.stroke();
        const art = result && result.art;
        if (art) { const k = s * (art.logicalW ? 1.02 : 0.74) / art.width, sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = k < 1; ctx.drawImage(art, x - art.width * k / 2, y - art.height * k / 2, art.width * k, art.height * k); ctx.imageSmoothingEnabled = sm; }
        else PixelIcons.draw(ctx, win.icon, Math.round(x), Math.round(y), Math.round(s * 0.8));
        const a = (e - 0.6) * 4;
        if (!result || a <= 0) return;
        let ly = st.H * 0.23 + z0 * 0.62 + u * 3.6;
        ly = S.label(ctx, result.title, st.W / 2, ly, u * 3, '#f3ecdf', a, st.W * 0.9);
        for (const line of [result.body, result.meta].filter((x, i, l) => x && l.indexOf(x) === i)) ly = S.small(ctx, line, st.W / 2, ly + u * 0.2, u * 0.95, '#dbd2c1', a, Math.min(st.W * 0.86, u * 30));
      }

      function frame(now) {
        raf = requestAnimationFrame(frame);
        let dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (freeze > 0) { freeze -= dt; dt = 0; }
        t += dt;
        step(dt); aimCamera(dt);
        shake = Math.max(0, shake - dt * 24); flash = Math.max(0, flash - dt * 2.4);
        const j = calm ? 0 : shake, q = [rnd(-j, j), rnd(-j, j)], e = t - at, W = st.W, H = st.H;
        const A = near(), B = whole(), far = S.cl(Math.log(A.z / cam.z) / Math.log(A.z / B.z));     // 0 on the ground … 1 whole Moon
        const rig = state === 'result' ? S.cl(1 - e * 4) : 1;      // the sling would stand behind the prize
        ctx.imageSmoothingEnabled = false;

        screen([0, 0]);
        ctx.fillStyle = '#050609'; ctx.fillRect(0, 0, W, H);
        const px = Math.max(1, Math.round(A.z)), drift = (cam.y - A.y) * 0.05;
        const rush = state === 'fly' && !calm ? S.cl(1 - Math.abs(e - 0.3) / 0.32) : 0;               // stars stretch on the way up
        for (const [a, b, c] of stars) { ctx.fillStyle = c ? '#a39c90' : '#45433f'; ctx.fillRect(Math.floor(a * W), Math.floor((((b * H - drift) % H) + H) % H), px, px + rush * H * 0.12); }
        SpriteBook.draw(ctx, 'earth', 0, W * S.lerp(0.82, W > H ? 0.86 : 0.88, far), H * S.lerp(0.24, 0.15, far), A.z * S.lerp(1, 0.55, far));

        if (state === 'result') S.rays(ctx, t, sx(spots[landOn].x), sy(spots[landOn].y), calm ? 7 : 13, Math.max(W, H) * 0.7, 0.08, col, S.cl(1.2 - e * 0.5, 0.3));
        screen(q); drawTrail(true); if (met.z < 0) meteor();
        world(q); SpriteBook.draw(ctx, 'globe', 0, 0, 0, 1, cam.z * st.D < 1.3);
        ctx.globalAlpha = rig; if (rig > 0) sling(false); ctx.globalAlpha = 1;
        screen(q);
        if (state === 'result') { ctx.fillStyle = '#050609'; ctx.globalAlpha = 0.5 * smooth(e / 0.8); ctx.fillRect(-20, -20, W + 40, H + 40); ctx.globalAlpha = 1; }   // the rest steps back
        if (state !== 'aim') pits(state === 'fly' ? (e - 0.9) / 1.1 : 1);
        drawTrail(false);
        if (state !== 'result' && met.z >= 0) meteor();
        world(q); ctx.globalAlpha = rig; if (rig > 0) sling(true); ctx.globalAlpha = 1;

        for (let i = bits.length - 1; i >= 0; i--) {
          const b = bits[i];
          b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          if ((b.life -= dt) <= 0) { bits.splice(i, 1); continue; }
          ctx.globalAlpha = Math.min(0.9, b.life * 2); ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, b.s, b.s);
        }
        ctx.globalAlpha = 1;

        screen([0, 0]);
        if (state === 'result') {
          const p = spots[landOn];
          for (let i = 0; i < 2; i++) { const k = e / 0.7 - i * 0.18; if (k > 0 && k < 1) { ctx.globalAlpha = 1 - k; ctx.strokeStyle = i ? col : '#ffffff'; ctx.lineWidth = 6 * (1 - k) + 1; ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), 20 + S.ease(k) * Math.min(W, H) * 0.5, 0, 7); ctx.stroke(); } }
          ctx.globalAlpha = 1;
          prize(e);
        }
        if (flash > 0) { ctx.globalAlpha = flash * (calm ? 0.3 : 0.8); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }

        const u = Math.max(14, Math.min(W / 27, H / 46));
        const head = state === 'aim' ? 1 : state === 'fly' ? 1 - e * 4 : 0;
        if (head > 0) S.label(ctx, S.sentence(st.title), W / 2, u * 4.4, u * 2.4, '#f3ecdf', head);
        if (state === 'aim') {
          const by = Math.min(H - u * 4.6, H * 0.7 + 36 * A.z), k = drawn();
          S.label(ctx, k > 0.3 ? 'Lascia' : 'Tira indietro e lascia', W / 2, by, u * 2, '#f3ecdf', t * 3);
          for (let i = 0; i < 5; i++) { ctx.fillStyle = k * 5 > i + 0.1 ? '#d8bb7c' : 'rgba(243,236,223,0.28)'; ctx.fillRect(W / 2 + (i - 2) * u * 1.3 - u * 0.45, by + u, u * 0.9, u * 0.3); }
          S.small(ctx, 'Più tiri, più rimbalza', W / 2, by + u * 2.9, u * 0.95, '#dbd2c1', t * 3);
        } else if (ended()) S.label(ctx, 'Tocca per continuare', W / 2, H - u * 2, u * 1.5, '#f3ecdf', 0.85 + 0.15 * Math.sin(t * 3));
      }
      raf = requestAnimationFrame(frame);
    });
  }

  return { play };
})();
