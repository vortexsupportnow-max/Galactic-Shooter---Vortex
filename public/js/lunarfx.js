// ===== LUNAR FX: crate openings and the Fionda lunare =====
//
// Two full-screen canvas scenes. The server decides every prize before the
// scene starts: these only stage it.
//
//   GeodeOpening.play({ name, accent, results })   crates (abilities or auras)
//     the geode falls on the Moon; three blows break it, and the light leaking
//     from the cracks climbs the rarity ladder; it splits and the prizes fly out
//   SlingshotLaunch.play({ craters, landOn })       the daily spin
//     pull the meteorite back and let go: it orbits the moon and lands in the
//     prize crater the server picked
//
// Both resolve their promise when the player closes the scene. A SALTA button
// jumps straight to the result.

const LunarStage = (function () {
  const FONT = px => gameFont(px);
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

  function text(ctx, s, x, y, px, col, a = 1, glow = null, align = 'center') {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = FONT(px);
    ctx.textAlign = align;
    ctx.fillStyle = INK;
    ctx.fillText(s, x + 2, y + 2);
    if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 14; }
    ctx.fillStyle = col;
    ctx.fillText(s, x, y);
    ctx.restore();
  }

  // word-wrapped centred text, returns the y after the last line
  function wrap(ctx, s, x, y, px, col, maxW, lh) {
    ctx.font = FONT(px);
    const words = String(s).split(' ');
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { text(ctx, line, x, y, px, col); y += lh; line = w; } else line = t;
    }
    if (line) { text(ctx, line, x, y, px, col); y += lh; }
    return y;
  }

  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = t => 1 - Math.pow(1 - cl(t), 3);
  const lerp = (a, b, t) => a + (b - a) * t;
  // big screens draw the scene larger (it is laid out for a phone)
  const zoom = st => Math.max(1, Math.min(3, Math.min(st.W / 420, st.H / 640)));
  return { open, text, wrap, cl, ease, lerp, zoom, FONT, INK };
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
  return { geode: accent => geodeFrames(accent)[0], geodeFrames, halves, moon: () => body('globe', 152, 1), meteor: () => body('meteor0', 42, 1) };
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

      // hard-edged rays out of (x, y), drawn behind or in front of the rock
      function rays(x, y, n, len, w, col, a) {
        if (a <= 0) return;
        ctx.save(); ctx.translate(x, y); ctx.fillStyle = col;
        for (let i = 0; i < n; i++) {
          const an = i / n * 6.283 + t * (i % 2 ? 0.16 : -0.11) + i * 1.7, l = len * (0.65 + 0.35 * Math.sin(t * 2.3 + i * 2.1)), d = w * (0.6 + 0.4 * Math.sin(i * 5.3));
          ctx.globalAlpha = a * (0.10 + 0.08 * (i % 3));
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an - d) * l, Math.sin(an - d) * l); ctx.lineTo(Math.cos(an + d) * l, Math.sin(an + d) * l); ctx.fill();
        }
        ctx.restore();
      }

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

      // type is set in screen pixels, over the art
      function label(text, x, y, px, col, a = 1, maxW = 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, a));
        ctx.font = `800 ${px}px "Sofia Sans Extra Condensed", Impact, sans-serif`;
        ctx.textAlign = 'center'; ctx.lineJoin = 'round';
        const lines = [''];
        for (const w of String(text).split(' ')) {
          const n = lines.length - 1, next = lines[n] ? `${lines[n]} ${w}` : w;
          if (maxW && lines[n] && ctx.measureText(next).width > maxW) lines.push(w); else lines[n] = next;
        }
        lines.forEach((l, i) => {
          ctx.lineWidth = px * 0.3; ctx.strokeStyle = '#07080b'; ctx.strokeText(l, x, y + i * px * 0.95);
          ctx.fillStyle = col; ctx.fillText(l, x, y + i * px * 0.95);
        });
        ctx.restore();
        return y + lines.length * px * 0.95;
      }
      const small = (text, x, y, px, col, a = 1) => {
        ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, a)); ctx.font = `400 ${px}px B612, Verdana, sans-serif`; ctx.textAlign = 'center';
        ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = '#07080b'; ctx.strokeText(text, x, y); ctx.fillStyle = col; ctx.fillText(text, x, y); ctx.restore();
      };
      const sentence = str => { const x = String(str || '').toLowerCase(); return x.charAt(0).toUpperCase() + x.slice(1); };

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

// ── Fionda lunare (replaces the wheel) ──────────────────────────────────────
const SlingshotLaunch = (function () {
  const S = LunarStage;

  const title1 = x => { const v = String(x || '').toLowerCase(); return v.charAt(0).toUpperCase() + v.slice(1); };

  // craters: [{ label, color, icon }] around the moon (8); landOn: index
  function play({ title = 'FIONDA LUNARE', craters = [], landOn = 0, result = null }) {
    return new Promise(resolve => {
      const st = S.open(title);
      const { ctx } = st;
      const lowfx = !!(window.gameSettings && window.gameSettings.lowfx);
      const moon = LunarArt.moon(), met = LunarArt.meteor();
      let seed = 21;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const stars = Array.from({ length: 200 }, () => ({ fx: rnd(), fy: rnd(), s: rnd() < 0.1 ? 2 : 1, a: 0.2 + rnd() * 0.7, c: rnd() < 0.15 ? '#a9cdd3' : '#dbd2c1', p: rnd() * 6 }));
      let state = 'aim', t = 0, last = performance.now(), raf = 0, done = false;
      let pull = null, drag = null, flyAt = 0, landAt = 0, trail = [];
      const n = craters.length || 8;

      const geom = () => {
        const k = LunarStage.zoom(st), W = st.W / k, H = st.H / k;
        const cx = W / 2, cy = H * 0.35, R = Math.min(W * 0.39, 190);
        const rest = { x: cx, y: H * 0.72 };
        return { W, H, cx, cy, R, ry: R * 0.72, rest };
      };
      const craterPos = (i, g) => {
        const a = i / n * Math.PI * 2 - Math.PI / 2;
        return { x: g.cx + Math.cos(a) * g.R, y: g.cy + Math.sin(a) * g.ry, a };
      };

      const launch = power => {
        if (state !== 'aim') return;
        state = 'fly'; flyAt = t; st.power = S.cl(power, 0.35, 1);
        if (window.Sounds && Sounds.abilityUse) Sounds.abilityUse();
      };
      const finish = () => {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerup', onUp);
        st.close(); resolve();
      };
      const onDown = e => {
        e.preventDefault();
        if (state === 'result') { if (t - landAt > 0.9) finish(); return; }
        if (state !== 'aim') return;
        drag = { x0: e.clientX, y0: e.clientY };
        pull = { x: 0, y: 0 };
      };
      const onMove = e => {
        if (!drag || state !== 'aim') return;
        const z = LunarStage.zoom(st);
        let dx = (e.clientX - drag.x0) / z, dy = (e.clientY - drag.y0) / z;
        const len = Math.hypot(dx, dy), max = 110;
        if (len > max) { dx *= max / len; dy *= max / len; }
        pull = { x: dx, y: Math.max(-20, dy) };
      };
      const onUp = () => {
        if (!drag) return;
        const p = pull ? Math.hypot(pull.x, pull.y) / 110 : 0;
        drag = null;
        if (p > 0.25) launch(p); else pull = null;
      };
      let keyPull = 0;
      const onKey = e => {
        if (state === 'result') { if (t - landAt > 0.9 && !e.repeat) finish(); e.preventDefault(); return; }
        if (state !== 'aim') return;
        if (e.code === 'ArrowDown' || e.code === 'KeyS' || e.code === 'Space' || e.code === 'Enter') {
          keyPull = Math.min(1, keyPull + 0.2); pull = { x: 0, y: keyPull * 110 }; e.preventDefault();
          if (keyPull >= 1 || e.code === 'Space' || e.code === 'Enter') { if (keyPull >= 0.4) launch(keyPull); }
        }
      };
      st.cv.addEventListener('pointerdown', onDown);
      st.cv.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      document.addEventListener('keydown', onKey);
      st.skip.addEventListener('click', () => { if (state === 'result') finish(); else { state = 'result'; landAt = t; } });

      // flight: rise from the sling, spiral around the moon (1.5 turns,
      // shrinking ellipse), settle into the chosen crater
      function flightPos(k, g) {
        const end = craterPos(landOn, g);
        const turns = 1.5 + (st.power || 0.6) * 0.5;
        const a0 = Math.PI / 2;                       // start below the moon
        const a1 = end.a + Math.PI * 2 * Math.round(turns); // end angle
        if (k < 0.18) {
          const u = S.ease(k / 0.18);
          const top = { x: g.cx + Math.cos(a0) * g.R * 1.25, y: g.cy + Math.sin(a0) * g.ry * 1.25 };
          return { x: S.lerp(g.rest.x, top.x, u), y: S.lerp(g.rest.y, top.y, u), s: 1 };
        }
        const u = (k - 0.18) / 0.82;
        const e2 = 1 - Math.pow(1 - u, 2.2);
        const a = S.lerp(a0, a1, e2);
        const rr = S.lerp(1.25, 1, S.ease(u));
        return { x: g.cx + Math.cos(a) * g.R * rr, y: g.cy + Math.sin(a) * g.ry * rr, s: 1 - 0.25 * Math.sin(a) };
      }

      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
        const g = geom(), W = g.W, H = g.H, D = st.D * LunarStage.zoom(st);
        ctx.setTransform(D, 0, 0, D, 0, 0);
        ctx.imageSmoothingEnabled = false;
        const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#050609'); bg.addColorStop(1, '#101216');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        for (const s of stars) { ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(t * 2 + s.p)); ctx.fillStyle = s.c; ctx.fillRect(Math.round(s.fx * W), Math.round(s.fy * H), s.s, s.s); }
        ctx.globalAlpha = 1;

        // orbit guide
        ctx.fillStyle = 'rgba(243,236,223,0.22)';
        for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; ctx.fillRect(Math.round(g.cx + Math.cos(a) * g.R) - 1, Math.round(g.cy + Math.sin(a) * g.ry) - 1, 2, 2); }
        // moon
        const halo = ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.R * 0.8); halo.addColorStop(0, 'rgba(243,236,223,0.10)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo; ctx.fillRect(g.cx - g.R, g.cy - g.R, g.R * 2, g.R * 2);
        const ms = g.R / 176;
        ctx.drawImage(PixelArt.frameOf(moon, now), g.cx - moon.logicalW * ms / 2, g.cy - moon.logicalH * ms / 2, moon.logicalW * ms, moon.logicalH * ms);

        // craters (prizes): pixel rims around the orbit
        const landed = state === 'result';
        for (let i = 0; i < n; i++) {
          const c = craters[i] || { label: '?', color: '#dbd2c1' }, p = craterPos(i, g);
          const hit = landed && i === landOn, x = Math.round(p.x), y = Math.round(p.y);
          ctx.fillStyle = hit ? (Math.sin(t * 10) > 0 ? '#ffffff' : c.color) : '#14161b'; ctx.fillRect(x - 19, y - 15, 38, 28);
          ctx.fillStyle = c.color; ctx.fillRect(x - 19, y + 13, 38, 2);
          if (c.icon) PixelIcons.draw(ctx, c.icon, p.x, p.y - 1, 18);
          S.text(ctx, title1(c.label), p.x, y + 31, 9, hit ? '#ffffff' : '#a39c90');
        }

        // slingshot
        const L = { x: g.rest.x - 64, y: g.rest.y - 6 }, Rr = { x: g.rest.x + 64, y: g.rest.y - 6 };
        for (const post of [L, Rr]) {
          const x = Math.round(post.x), y = Math.round(post.y);   // lit from the upper left like everything else
          ctx.fillStyle = '#23262d'; ctx.fillRect(x - 6, y - 8, 12, 84);
          ctx.fillStyle = '#a39c90'; ctx.fillRect(x - 6, y - 8, 4, 84);
          ctx.fillStyle = '#f3ecdf'; ctx.fillRect(x - 6, y - 12, 12, 5);
          ctx.fillStyle = '#45433f'; ctx.fillRect(x - 11, y + 70, 22, 8);
        }
        const mp = state === 'aim' ? { x: g.rest.x + (pull ? pull.x : 0), y: g.rest.y + (pull ? pull.y : 0) } : null;
        ctx.strokeStyle = '#d8bb7c'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(L.x, L.y);
        if (mp) ctx.lineTo(mp.x, mp.y + 8); else ctx.lineTo(g.rest.x, g.rest.y - 4);
        ctx.lineTo(Rr.x, Rr.y); ctx.stroke();

        // meteorite
        let mpos = mp, mscale = 1;
        if (state === 'fly') {
          const dur = 2.6 + (1 - (st.power || 0.6)) * 0.6;
          const k = S.cl((t - flyAt) / dur);
          const fp = flightPos(k, g); mpos = fp; mscale = fp.s;
          trail.push({ x: fp.x, y: fp.y }); if (trail.length > 26) trail.shift();
          if (k >= 1) { state = 'result'; landAt = t; trail = []; if (window.Sounds) { Sounds.explosion && Sounds.explosion(false); Sounds.levelup && setTimeout(() => Sounds.levelup(), 250); } }
        } else if (state === 'result') {
          mpos = null;                 // the prize takes its place
        }
        trail.forEach((p, i) => { ctx.globalAlpha = i / trail.length * 0.7; ctx.fillStyle = i % 2 ? '#d8bb7c' : '#fff3d2'; ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4); });
        ctx.globalAlpha = 1;
        if (mpos) {
          const sz = 34 * mscale;
          ctx.drawImage(PixelArt.frameOf(met, now), mpos.x - sz / 2, mpos.y - sz / 2, sz, sz);
        }
        // aim preview dots while pulling
        if (state === 'aim' && pull && Math.hypot(pull.x, pull.y) > 10) {
          const p = Math.hypot(pull.x, pull.y) / 110;
          ctx.fillStyle = '#ffffff';
          for (let i = 1; i < 10; i++) { const k = i / 10; ctx.globalAlpha = (1 - k) * 0.8; ctx.fillRect(Math.round(g.rest.x - pull.x * k * 1.4), Math.round(g.rest.y - (g.rest.y - g.cy - g.ry) * k * p * 1.3), 3, 3); }
          ctx.globalAlpha = 1;
        }

        // impact ring
        if (state === 'result') {
          const k = t - landAt, p = craterPos(landOn, g);
          if (k < 0.8) { ctx.strokeStyle = `rgba(255,233,168,${1 - k / 0.8})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(p.x, p.y, 10 + k * 120, 6 + k * 70, 0, 0, 7); ctx.stroke(); }
        }

        // texts
        S.text(ctx, title1(title), W / 2, 46, 20, '#f3ecdf');
        if (state === 'aim') {
          S.text(ctx, 'Tira indietro e lascia', W / 2, H - 48, 16, '#f3ecdf', 0.8 + 0.2 * Math.sin(t * 4));
          S.text(ctx, 'Il meteorite sceglie il cratere', W / 2, H - 26, 9, '#a39c90');
          if (!pull) for (let i = 0; i < 3; i++) {            // chevrons running down: pull this way
            ctx.globalAlpha = 0.25 + 0.75 * Math.max(0, Math.sin(t * 5 - i)); ctx.fillStyle = '#f3ecdf';
            for (let q = -4; q <= 4; q++) ctx.fillRect(Math.round(g.rest.x + q * 3 - 1), Math.round(g.rest.y + 34 + i * 12 - Math.abs(q) * 2), 3, 4);
            ctx.globalAlpha = 1;
          }
        } else if (state === 'result' && result) {
          const k = S.ease((t - landAt) / 0.4), bw = Math.min(W - 32, 330), bx = W / 2 - bw / 2, by = H * 0.63 + (1 - k) * 24;
          ctx.globalAlpha = k;
          ctx.fillStyle = '#14161b'; ctx.fillRect(bx, by, bw, 104);
          ctx.fillStyle = result.color || '#d8bb7c'; ctx.fillRect(bx, by, bw, 4);
          ctx.globalAlpha = 1;
          if (k > 0.5) {
            S.text(ctx, title1(result.title), W / 2, by + 36, 19, '#f3ecdf');
            S.wrap(ctx, title1(result.body), W / 2, by + 60, 10, '#a39c90', bw - 24, 15);
            if (result.meta) S.text(ctx, title1(result.meta), W / 2, by + 91, 9, result.color || '#d8bb7c');
          }
          if (t - landAt > 0.9) S.text(ctx, 'Tocca per continuare', W / 2, H - 28, 12, '#f3ecdf', 0.85 + 0.15 * Math.sin(t * 3));
        }
      }
      raf = requestAnimationFrame(frame);
    });
  }

  return { play };
})();
