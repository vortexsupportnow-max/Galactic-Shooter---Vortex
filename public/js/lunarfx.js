// ===== LUNAR FX: geode openings and the Fionda lunare (Fauna Selenita) =====
//
// Two full-screen canvas scenes that replace the old crate shake and the
// fortune wheel (owner's choice, 2026-12-13). The server still decides every
// prize before the scene starts: these only stage it.
//
//   GeodeOpening.play({ name, accent, results })   crates (abilities or auras)
//     1. hold to charge: the light climbs the rarity ladder up to the best prize
//     2. swipe up (or press ↑ / SPAZIO again) to shatter, slow motion
//     3. one card per prize, tap to go on
//   SlingshotLaunch.play({ craters, landOn })       replaces the wheel
//     pull the meteorite back and let go: it orbits the moon and lands in the
//     prize crater the server picked
//
// Both resolve their promise when the player closes the scene. A SALTA button
// jumps straight to the result.

const LunarStage = (function () {
  const FONT = px => `${px}px 'Press Start 2P', monospace`;
  const INK = '#0c0a1f';

  function open(title) {
    const el = document.createElement('div');
    el.className = 'lunar-stage';
    el.innerHTML = '<canvas></canvas><button class="btn btn-ghost btn-small lunar-skip" type="button">SALTA</button>';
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
    const words = String(tr(s)).split(' ');
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { text(ctx, line, x, y, px, col); y += lh; line = w; } else line = t;
    }
    if (line) { text(ctx, line, x, y, px, col); y += lh; }
    return y;
  }

  function finger(ctx, x, y, a, press) {
    ctx.save();
    ctx.globalAlpha = a;
    const r = press ? 18 : 22;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(x - r, y - r, r * 2, 2); ctx.fillRect(x - r, y + r - 2, r * 2, 2);
    ctx.fillRect(x - r, y - r, 2, r * 2); ctx.fillRect(x + r - 2, y - r, 2, r * 2);
    ctx.restore();
  }

  function arrowUp(ctx, x, y, a, col = '#c9d3ff') {
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = col;
    const P = 5;
    [[2, 0], [1, 1], [2, 1], [3, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [2, 3], [2, 4], [2, 5]]
      .forEach(([i, j]) => ctx.fillRect(Math.round(x + (i - 2.5) * P), Math.round(y + j * P), P, P));
    ctx.restore();
  }

  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = t => 1 - Math.pow(1 - cl(t), 3);
  const lerp = (a, b, t) => a + (b - a) * t;
  // big screens draw the scene larger (it is laid out for a phone)
  const zoom = st => Math.max(1, Math.min(1.6, Math.min(st.W / 420, st.H / 780)));
  return { open, text, wrap, finger, arrowUp, cl, ease, lerp, zoom, FONT, INK };
})();

// ── Pixel props (pixelized and baked once) ──────────────────────────────────
const LunarArt = (function () {
  const cache = {};
  function geode(accent) {
    const key = 'geode' + accent;
    if (cache[key]) return cache[key];
    cache[key] = PixelArt.bossSprite(120, 110, 30, 27, accent, (p) => {
      p.ell(15, 15, 13.5, 11, 'S');
      p.ell(13, 12, 6, 4, 'S');
      // crystals breaking through the rock
      p.poly([[9, 9], [11, 1], [14, 8]], 'A');
      p.poly([[15, 8], [18, 0], [20, 9]], 'A');
      p.poly([[20, 11], [27, 6], [25, 14]], 'A');
      p.poly([[4, 14], [0, 9], [6, 12]], 'A');
      p.line(8, 18, 14, 15, 0.9, 'D'); p.line(14, 15, 18, 20, 0.9, 'D'); p.line(18, 20, 24, 18, 0.9, 'D');
      p.line(11, 21, 15, 19, 0.7, 'M'); p.line(19, 13, 23, 15, 0.7, 'M');
      p.ell(15, 15, 2.2, 1.8, 'M');
    });
    return cache[key];
  }
  function moon() {
    if (cache.moon) return cache.moon;
    cache.moon = PixelArt.bossSprite(120, 120, 30, 30, '#7ef0ff', (p) => {
      p.ell(15, 15, 14, 14, 'S');
      [[9, 9, 3], [19, 7, 2], [20, 18, 3.6], [10, 20, 2.2], [15, 13, 1.4]].forEach(([x, y, r]) => p.ell(x, y, r, r, 'D'));
      p.line(5, 15, 11, 14, 0.7, 'M');
    });
    return cache.moon;
  }
  function meteor() {
    if (cache.meteor) return cache.meteor;
    cache.meteor = PixelArt.bossSprite(36, 36, 12, 12, '#f2c14e', (p) => {
      p.ell(6, 6, 5.4, 5, 'S');
      p.ell(4.5, 5, 1.4, 1.2, 'D'); p.ell(7.5, 8, 1.2, 1, 'D');
      p.poly([[7, 2], [9.5, 0], [9, 4]], 'A');
    });
    return cache.meteor;
  }
  return { geode, moon, meteor };
})();

// ── Geode opening ───────────────────────────────────────────────────────────
const GeodeOpening = (function () {
  const S = LunarStage;
  const LADDER = ['common', 'rare', 'epic', 'legendary'];
  const COL = r => (typeof RARITY_COLORS !== 'undefined' && RARITY_COLORS[r]) || '#c9d3ff';

  function play({ name = 'GEODE', accent = '#c77dff', results = [] }) {
    return new Promise(resolve => {
      const st = S.open(name);
      const { ctx } = st;
      const lowfx = !!(window.gameSettings && window.gameSettings.lowfx);
      const best = results.reduce((m, r) => Math.max(m, LADDER.indexOf(r.rarity)), 0);
      const ladder = LADDER.slice(0, best + 1);
      const geo = LunarArt.geode(accent);
      let seed = 7;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const crystals = Array.from({ length: 16 }, (_, i) => ({ side: i % 2 ? 1 : -1, fx: rnd(), fy: rnd(), h: 40 + rnd() * 90, w: 10 + rnd() * 20, a: 0.3 + rnd() * 0.6, d: 0.3 + rnd() * 0.7 }));
      const stal = Array.from({ length: 16 }, (_, i) => ({ fx: i / 15, h: 30 + rnd() * 100, w: 16 + rnd() * 26 }));
      const dust = Array.from({ length: 60 }, () => ({ fx: rnd(), fy: rnd(), s: rnd() < 0.2 ? 2 : 1, v: 0.2 + rnd() * 0.6, p: rnd() * 6 }));
      const shards = Array.from({ length: lowfx ? 30 : 70 }, () => ({ a: rnd() * 6.283, sp: 0.6 + rnd() * 1.6, vz: 0.15 + rnd() * 0.85, rot: rnd() * 6, vr: (rnd() - 0.5) * 8, s: 4 + rnd() * 9, c: ['#c9d3ff', '#7f88c9', '#464c8a', accent, '#ffffff'][Math.floor(rnd() * 5)] }));

      let state = 'idle', t = 0, last = performance.now(), charge = 0, holding = false;
      let burstAt = 0, cardAt = 0, card = 0, downY = null, raf = 0, done = false;
      const ladderCol = () => COL(ladder[Math.min(ladder.length - 1, Math.floor(charge * ladder.length * 0.999))]);

      const burst = () => {
        if (state !== 'idle' && state !== 'armed') return;
        state = 'burst'; burstAt = t; holding = false;
        if (window.Sounds) { Sounds.explosion && Sounds.explosion(true); }
      };
      const nextCard = () => {
        if (t - cardAt < 0.45) return;
        if (card < results.length - 1) { card++; cardAt = t; if (window.Sounds && Sounds.levelup) Sounds.levelup(); }
        else finish();
      };
      const showCards = () => { state = 'card'; card = 0; cardAt = t; if (window.Sounds && Sounds.levelup) Sounds.levelup(); };
      const finish = () => {
        if (done) return; done = true;
        cancelAnimationFrame(raf);
        document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('pointerup', onUp);
        st.close(); resolve();
      };

      const onDown = e => {
        e.preventDefault();
        if (state === 'card') { nextCard(); return; }
        if (state === 'idle' || state === 'armed') { holding = true; downY = e.clientY; }
      };
      const onMove = e => {
        if (downY == null) return;
        if (state === 'armed' && downY - e.clientY > 60) burst();
      };
      const onUp = e => {
        if (state === 'armed' && downY != null && downY - e.clientY > 60) burst();
        holding = false; downY = null;
      };
      const onKey = e => {
        if (e.repeat && state !== 'idle') return;
        if (state === 'card') { if (!e.repeat) nextCard(); e.preventDefault(); return; }
        if (e.code === 'Escape') { showCards(); return; }
        if (state === 'armed' && (e.code === 'ArrowUp' || e.code === 'KeyW' || ((e.code === 'Space' || e.code === 'Enter') && !holding))) { burst(); e.preventDefault(); return; }
        if (e.code === 'Space' || e.code === 'Enter') { holding = true; e.preventDefault(); }
      };
      const onKeyUp = e => { if (e.code === 'Space' || e.code === 'Enter') holding = false; };
      st.cv.addEventListener('pointerdown', onDown);
      st.cv.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      document.addEventListener('keydown', onKey);
      document.addEventListener('keyup', onKeyUp);
      st.skip.addEventListener('click', () => { if (state === 'card') finish(); else showCards(); });

      function cave(W, H, GX, GY, glowA, col) {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#05040f'); g.addColorStop(0.5, '#110c2a'); g.addColorStop(1, '#07061a');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const r = ctx.createRadialGradient(GX, GY, 0, GX, GY, Math.max(W, H) * 0.55);
        r.addColorStop(0, col + Math.round(40 + glowA * 120).toString(16).padStart(2, '0'));
        r.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
        for (const c of crystals) {
          const x = c.side < 0 ? c.fx * W * 0.28 : W - c.fx * W * 0.28, y = H * 0.25 + c.fy * H * 0.55;
          ctx.save(); ctx.translate(x, y); ctx.rotate(c.side < 0 ? c.a : -c.a);
          const lit = S.cl(glowA * 1.3 - c.d * 0.4);
          ctx.fillStyle = '#1a1440';
          ctx.beginPath(); ctx.moveTo(-c.w / 2, 0); ctx.lineTo(0, -c.h); ctx.lineTo(c.w / 2, 0); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = lit; ctx.fillStyle = col;
          ctx.beginPath(); ctx.moveTo(-c.w / 2 + 3, 0); ctx.lineTo(0, -c.h + 6); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = lit * 0.8; ctx.fillStyle = '#fff'; ctx.fillRect(-1, -c.h + 8, 2, c.h * 0.4);
          ctx.restore();
        }
        ctx.fillStyle = '#0a0820';
        for (const s of stal) { const x = s.fx * W; ctx.beginPath(); ctx.moveTo(x - s.w / 2, 0); ctx.lineTo(x, s.h); ctx.lineTo(x + s.w / 2, 0); ctx.fill(); }
        ctx.beginPath(); ctx.moveTo(0, H * 0.8); ctx.quadraticCurveTo(W / 2, H * 0.72, W, H * 0.8); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
        // pedestal
        ctx.fillStyle = '#1d1846'; ctx.fillRect(GX - 70, GY + 66, 140, 16);
        ctx.fillStyle = '#15123a'; ctx.fillRect(GX - 56, GY + 82, 112, 60);
        ctx.fillStyle = col; ctx.globalAlpha = 0.25 + glowA * 0.5; ctx.fillRect(GX - 70, GY + 66, 140, 3); ctx.globalAlpha = 1;
        for (const d of dust) {
          ctx.globalAlpha = 0.2 + 0.4 * Math.abs(Math.sin(d.p + t));
          ctx.fillStyle = '#c9d3ff';
          ctx.fillRect(Math.round(d.fx * W + Math.sin(t * d.v + d.p) * 8), Math.round(((d.fy * H - t * 12 * d.v) % H + H) % H), d.s, d.s);
        }
        ctx.globalAlpha = 1;
      }

      function cracks(k, col) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = '#fff'; ctx.shadowColor = col; ctx.shadowBlur = lowfx ? 0 : 16; ctx.lineWidth = 3;
        let s2 = 99; const r2 = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < 9; i++) {
          let a = i / 9 * 6.283 + r2(), x = 0, y = 0;
          ctx.beginPath(); ctx.moveTo(0, 0);
          const n = Math.floor(k * 6);
          for (let j = 0; j < n; j++) { a += (r2() - 0.5) * 0.9; x += Math.cos(a) * 11; y += Math.sin(a) * 11; ctx.lineTo(x, y); }
          ctx.stroke();
        }
        ctx.restore();
      }

      function drawCard(item, cx, cy, flip, a, W) {
        const w = Math.min(250, W - 60), h = 320;
        const col = COL(item.rarity);
        ctx.save(); ctx.translate(cx, cy); ctx.scale(Math.max(0.02, flip), 1); ctx.globalAlpha = a;
        if (!lowfx) { ctx.shadowColor = col; ctx.shadowBlur = 40; }
        ctx.fillStyle = '#120e30'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.shadowBlur = 0;
        const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, '#2a1a5a'); g.addColorStop(1, '#0c0a1f');
        ctx.fillStyle = g; ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
        ctx.fillStyle = col;
        ctx.fillRect(-w / 2, -h / 2, w, 4); ctx.fillRect(-w / 2, h / 2 - 4, w, 4); ctx.fillRect(-w / 2, -h / 2, 4, h); ctx.fillRect(w / 2 - 4, -h / 2, 4, h);
        ctx.fillStyle = '#c9d3ff';
        ctx.fillRect(-w / 2 + 8, -h / 2 + 8, w - 16, 1); ctx.fillRect(-w / 2 + 8, h / 2 - 9, w - 16, 1);
        // gold crystal corners
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.fillStyle = '#f2c14e'; ctx.fillRect(sx * w / 2 - 6, sy * h / 2 - 6, 12, 12); ctx.fillStyle = INK2; ctx.fillRect(sx * w / 2 - 2, sy * h / 2 - 2, 4, 4); }
        // halo + icon
        const iy = -h / 2 + 96;
        const halo = ctx.createRadialGradient(0, iy, 0, 0, iy, 90); halo.addColorStop(0, col + '88'); halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo; ctx.fillRect(-w / 2, iy - 90, w, 180);
        if (item.icon) {
          const sz = 96;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(item.icon, -sz / 2, iy - sz / 2, sz, sz);
          ctx.imageSmoothingEnabled = true;
        }
        // rarity tag
        const tag = (typeof rarityLabel === 'function' ? rarityLabel(item.rarity) : item.rarity).toUpperCase();
        ctx.font = S.FONT(9);
        const tw = ctx.measureText(tag).width + 20;
        ctx.fillStyle = col; ctx.fillRect(-tw / 2, 28, tw, 20);
        ctx.font = S.FONT(9); ctx.textAlign = 'center'; ctx.fillStyle = INK2; ctx.fillText(tag, 0, 43);
        let y = S.wrap(ctx, item.title || '', 0, 78, 13, '#ffffff', w - 30, 20);
        if (item.note) S.wrap(ctx, item.note, 0, Math.max(y + 4, 120), 7, '#c9d3ff', w - 30, 13);
        // sheen
        if (!lowfx) {
          const sx = ((t * 160) % 700) - 350;
          const sh = ctx.createLinearGradient(sx - 40, 0, sx + 40, 0);
          sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.16)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = sh; ctx.fillRect(-w / 2, -h / 2, w, h);
        }
        ctx.restore();
      }
      const INK2 = '#0c0a1f';

      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
        const k = LunarStage.zoom(st), W = st.W / k, H = st.H / k, D = st.D * k;
        ctx.setTransform(D, 0, 0, D, 0, 0);
        ctx.imageSmoothingEnabled = false;
        const GX = W / 2, GY = H * 0.5;

        if (state === 'idle' || state === 'armed') {
          if (state === 'idle') {
            charge = holding ? Math.min(1, charge + dt / 1.7) : Math.max(0, charge - dt / 2.5);
            if (charge >= 1) state = 'armed';
          }
        }
        const col = state === 'card' ? COL(results[card] && results[card].rarity) : ladderCol();
        const bt0 = state === 'burst' ? t - burstAt : -1;
        const bt = bt0 < 0 ? 0 : bt0 < 1.2 ? bt0 * 0.4 : 0.48 + (bt0 - 1.2);
        const hold = state === 'idle' || state === 'armed' ? charge : 1;
        let zoom = 1 + hold * 0.16 + (bt0 > 0 ? Math.max(0, 0.16 - bt * 0.3) : 0);
        let shake = 0;
        if (state === 'idle' && charge > 0) shake = charge * charge * 4;
        if (state === 'armed') shake = 2.5;
        if (bt0 > 0 && bt0 < 0.5) shake = 14 * (1 - bt0 / 0.5);
        if (lowfx) shake *= 0.4;
        const glowA = state === 'card' ? 0.45 : bt0 > 0 ? S.cl(1 - bt * 0.6, 0.35) : hold;

        ctx.save();
        ctx.translate(GX + Math.sin(t * 97) * shake, GY + Math.cos(t * 83) * shake);
        ctx.scale(zoom, zoom); ctx.translate(-GX, -GY);
        cave(W, H, GX, GY, glowA, col);
        if (state === 'idle' || state === 'armed') {
          const bob = Math.sin(t * 2) * 4 * (1 - hold), vib = hold > 0 ? Math.sin(t * 120) * hold * 3 : 0;
          const halo = ctx.createRadialGradient(GX, GY, 0, GX, GY, 140);
          halo.addColorStop(0, col + 'aa'); halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = 0.3 + hold * 0.7; ctx.fillStyle = halo; ctx.fillRect(GX - 160, GY - 160, 320, 320); ctx.globalAlpha = 1;
          ctx.save(); ctx.translate(GX + vib, GY + bob);
          const spr = PixelArt.frameOf(geo, now);
          ctx.drawImage(spr, -geo.logicalW / 2 * 1.3, -geo.logicalH / 2 * 1.3, geo.logicalW * 1.3, geo.logicalH * 1.3);
          if (hold > 0) cracks(hold, col);
          ctx.restore();
          // charge ring (square, pixel)
          if (hold > 0) {
            const R = 112, segs = 32, on = Math.floor(hold * segs);
            for (let i = 0; i < segs; i++) {
              const a = -Math.PI / 2 + i / segs * Math.PI * 2;
              ctx.fillStyle = i < on ? col : '#2a2550';
              ctx.fillRect(Math.round(GX + Math.cos(a) * R) - 3, Math.round(GY + Math.sin(a) * R) - 3, 6, 6);
            }
          }
        } else if (state === 'burst') {
          ctx.save(); ctx.strokeStyle = `rgba(230,210,255,${S.cl(1 - bt * 1.4)})`; ctx.lineWidth = 8 * (1 - S.cl(bt));
          ctx.beginPath(); ctx.arc(GX, GY, 30 + bt * 520, 0, 7); ctx.stroke(); ctx.restore();
          ctx.save(); ctx.translate(GX, GY - 60 * S.ease(bt / 1.2)); ctx.rotate(bt * 0.3); ctx.globalCompositeOperation = 'lighter';
          const bl = S.ease(bt / 0.6) * Math.max(W, H) * 0.6;
          for (let i = 0; i < 12; i++) {
            ctx.rotate(6.283 / 12);
            const g = ctx.createLinearGradient(0, 0, 0, -bl); g.addColorStop(0, col + '77'); g.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-40, -bl); ctx.lineTo(40, -bl); ctx.lineTo(8, 0); ctx.fill();
          }
          ctx.restore();
        }
        ctx.restore();

        if (state === 'burst') {
          for (const s of shards) {
            const z = Math.max(0.05, 1 - s.vz * bt * 1.1), sc = 1 / z;
            const d = s.sp * bt * 420 * sc * 0.5;
            const x = GX + Math.cos(s.a) * d, y = GY + Math.sin(s.a) * d + bt * bt * 40;
            const a = S.cl(1.6 - bt * 0.9);
            if (a <= 0 || sc > 12) continue;
            ctx.save(); ctx.translate(x, y); ctx.rotate(s.rot + s.vr * bt); ctx.globalAlpha = a; ctx.fillStyle = s.c;
            const k = s.s * Math.min(sc, 6);
            ctx.beginPath(); ctx.moveTo(0, -k); ctx.lineTo(k * 0.6, k * 0.5); ctx.lineTo(-k * 0.5, k * 0.4); ctx.closePath(); ctx.fill();
            ctx.restore();
          }
          if (bt0 < 0.3) { ctx.fillStyle = `rgba(240,225,255,${0.95 * (1 - bt0 / 0.3)})`; ctx.fillRect(0, 0, W, H); }
          if (bt0 > 2.3) showCards();
        }

        if (state === 'card') {
          const rv = t - cardAt;
          const flip = rv < 0.5 ? Math.abs(Math.cos(rv * Math.PI * 2)) : 1;
          drawCard(results[card], GX, GY - 30 + (1 - S.ease(rv / 0.6)) * 30, flip, S.cl(rv * 3), W);
          if (results.length > 1) S.text(ctx, `${card + 1} / ${results.length}`, W / 2, GY + 160, 8, '#8f97cf');
          if (rv > 0.8) S.text(ctx, card < results.length - 1 ? 'TOCCA PER LA PROSSIMA' : 'TOCCA PER CONTINUARE', W / 2, H - 50, 8, '#c9d3ff', 0.55 + 0.4 * Math.sin(t * 4));
        }

        // prompts
        S.text(ctx, st.title, W / 2, 54, 10, '#c9d3ff', state === 'card' ? 0.6 : 1);
        const py = Math.min(H - 70, GY + 170);
        if (state === 'idle') {
          if (charge === 0) {
            S.text(ctx, 'TIENI PREMUTO', W / 2, py, 11, '#ffffff', 0.6 + 0.4 * Math.sin(t * 6));
            S.finger(ctx, GX + 34, GY + 44, 0.5 + 0.3 * Math.sin(t * 4), false);
          } else {
            const ci = Math.min(ladder.length - 1, Math.floor(charge * ladder.length * 0.999));
            const lab = typeof rarityLabel === 'function' ? rarityLabel(ladder[ci]).toUpperCase() : ladder[ci];
            S.text(ctx, holding ? `LA LUCE SALE: ${lab}` : 'NON MOLLARE', W / 2, py, 10, col, 1, lowfx ? null : col);
          }
        } else if (state === 'armed') {
          S.text(ctx, 'ORA TRASCINA IN SU', W / 2, py, 11, '#ffffff', 0.6 + 0.4 * Math.sin(t * 8));
          S.arrowUp(ctx, W / 2, py - 66 + Math.sin(t * 8) * 4, 1);
        }
        // vignette
        const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${0.55 + (state === 'idle' ? hold * 0.25 : 0)})`);
        ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
      }
      raf = requestAnimationFrame(frame);
    });
  }

  return { play };
})();

// ── Fionda lunare (replaces the wheel) ──────────────────────────────────────
const SlingshotLaunch = (function () {
  const S = LunarStage;

  // craters: [{ label, color, icon }] around the moon (8); landOn: index
  function play({ title = 'FIONDA LUNARE', craters = [], landOn = 0, result = null }) {
    return new Promise(resolve => {
      const st = S.open(title);
      const { ctx } = st;
      const lowfx = !!(window.gameSettings && window.gameSettings.lowfx);
      const moon = LunarArt.moon(), met = LunarArt.meteor();
      let seed = 21;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const stars = Array.from({ length: 200 }, () => ({ fx: rnd(), fy: rnd(), s: rnd() < 0.1 ? 2 : 1, a: 0.2 + rnd() * 0.7, c: rnd() < 0.15 ? '#7ef0ff' : '#c9d3ff', p: rnd() * 6 }));
      let state = 'aim', t = 0, last = performance.now(), raf = 0, done = false;
      let pull = null, drag = null, flyAt = 0, landAt = 0, trail = [];
      const n = craters.length || 8;

      const geom = () => {
        const k = LunarStage.zoom(st), W = st.W / k, H = st.H / k;
        const cx = W / 2, cy = H * 0.36, R = Math.min(W * 0.4, 170);
        const rest = { x: cx, y: H * 0.72 };
        return { W, H, cx, cy, R, ry: R * 0.62, rest };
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
        const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#07051a'); bg.addColorStop(1, '#1a1340');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        for (const s of stars) { ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(t * 2 + s.p)); ctx.fillStyle = s.c; ctx.fillRect(Math.round(s.fx * W), Math.round(s.fy * H), s.s, s.s); }
        ctx.globalAlpha = 1;

        // orbit guide
        ctx.fillStyle = 'rgba(201,211,255,0.25)';
        for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; ctx.fillRect(Math.round(g.cx + Math.cos(a) * g.R) - 1, Math.round(g.cy + Math.sin(a) * g.ry) - 1, 2, 2); }
        // moon
        const halo = ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.R * 0.8); halo.addColorStop(0, 'rgba(126,240,255,0.2)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo; ctx.fillRect(g.cx - g.R, g.cy - g.R, g.R * 2, g.R * 2);
        const ms = Math.min(1.1, g.R / 150);
        ctx.drawImage(PixelArt.frameOf(moon, now), g.cx - moon.logicalW * ms / 2, g.cy - moon.logicalH * ms / 2, moon.logicalW * ms, moon.logicalH * ms);

        // craters (prizes): pixel rims around the orbit
        const landed = state === 'result';
        for (let i = 0; i < n; i++) {
          const c = craters[i] || { label: '?', color: '#c9d3ff' }, p = craterPos(i, g);
          const hit = landed && i === landOn, blink = hit && Math.sin(t * 10) > 0;
          ctx.fillStyle = '#0c0a1f'; ctx.fillRect(Math.round(p.x - 20), Math.round(p.y - 9), 40, 18);
          ctx.fillStyle = hit ? (blink ? '#ffffff' : c.color) : c.color;
          ctx.fillRect(Math.round(p.x - 20), Math.round(p.y - 9), 40, 2); ctx.fillRect(Math.round(p.x - 20), Math.round(p.y + 7), 40, 2);
          ctx.fillRect(Math.round(p.x - 20), Math.round(p.y - 9), 2, 18); ctx.fillRect(Math.round(p.x + 18), Math.round(p.y - 9), 2, 18);
          if (c.icon) PixelIcons.draw(ctx, c.icon, p.x, p.y, 14);
          const ly = Math.sin(p.a) > 0.1 ? p.y + 24 : p.y - 16;
          S.text(ctx, c.label, p.x, ly, 6, hit ? '#ffffff' : c.color);
        }

        // slingshot
        const L = { x: g.rest.x - 64, y: g.rest.y - 6 }, Rr = { x: g.rest.x + 64, y: g.rest.y - 6 };
        for (const post of [L, Rr]) {
          ctx.fillStyle = '#464c8a'; ctx.fillRect(Math.round(post.x - 5), Math.round(post.y), 10, 70);
          ctx.fillStyle = '#7ef0ff'; ctx.fillRect(Math.round(post.x - 7), Math.round(post.y - 12), 14, 14);
          ctx.fillStyle = '#c9f8ff'; ctx.fillRect(Math.round(post.x - 7), Math.round(post.y - 12), 14, 3);
        }
        const mp = state === 'aim' ? { x: g.rest.x + (pull ? pull.x : 0), y: g.rest.y + (pull ? pull.y : 0) } : null;
        ctx.strokeStyle = '#ff3fa4'; ctx.lineWidth = 3;
        if (!lowfx) { ctx.shadowColor = '#ff3fa4'; ctx.shadowBlur = 10; }
        ctx.beginPath(); ctx.moveTo(L.x, L.y);
        if (mp) ctx.lineTo(mp.x, mp.y + 8); else ctx.lineTo(g.rest.x, g.rest.y - 4);
        ctx.lineTo(Rr.x, Rr.y); ctx.stroke(); ctx.shadowBlur = 0;

        // meteorite
        let mpos = mp, mscale = 1;
        if (state === 'fly') {
          const dur = 2.6 + (1 - (st.power || 0.6)) * 0.6;
          const k = S.cl((t - flyAt) / dur);
          const fp = flightPos(k, g); mpos = fp; mscale = fp.s;
          trail.push({ x: fp.x, y: fp.y }); if (trail.length > 26) trail.shift();
          if (k >= 1) { state = 'result'; landAt = t; trail = []; if (window.Sounds) { Sounds.explosion && Sounds.explosion(false); Sounds.levelup && setTimeout(() => Sounds.levelup(), 250); } }
        } else if (state === 'result') {
          mpos = craterPos(landOn, g); mscale = 0.8;
        }
        trail.forEach((p, i) => { ctx.globalAlpha = i / trail.length * 0.7; ctx.fillStyle = i % 2 ? '#f2c14e' : '#ffe9a8'; ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4); });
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
        S.text(ctx, title, W / 2, 54, 11, '#f2c14e');
        if (state === 'aim') {
          S.text(ctx, 'TIRA INDIETRO E LASCIA', W / 2, H - 70, 9, '#ffffff', 0.6 + 0.4 * Math.sin(t * 5));
          S.text(ctx, 'IL METEORITE SCEGLIE IL CRATERE', W / 2, H - 48, 6, '#c9d3ff');
          if (!pull) S.finger(ctx, g.rest.x, g.rest.y + 40 + Math.sin(t * 3) * 12, 0.6, false);
        } else if (state === 'result' && result) {
          const k = S.ease((t - landAt) / 0.5);
          const bw = Math.min(W - 40, 320), bx = W / 2 - bw / 2, by = H * 0.62;
          ctx.globalAlpha = k;
          ctx.fillStyle = 'rgba(18,14,48,0.94)'; ctx.fillRect(bx, by, bw, 110);
          ctx.fillStyle = result.color || '#f2c14e';
          ctx.fillRect(bx, by, bw, 3); ctx.fillRect(bx, by + 107, bw, 3); ctx.fillRect(bx, by, 3, 110); ctx.fillRect(bx + bw - 3, by, 3, 110);
          ctx.globalAlpha = 1;
          if (k > 0.5) {
            S.text(ctx, result.title || '', W / 2, by + 32, 11, result.color || '#f2c14e');
            S.wrap(ctx, result.body || '', W / 2, by + 58, 7, '#ffffff', bw - 24, 14);
            if (result.meta) S.text(ctx, result.meta, W / 2, by + 96, 6, '#c9d3ff');
          }
          if (t - landAt > 0.9) S.text(ctx, 'TOCCA PER CONTINUARE', W / 2, H - 40, 8, '#c9d3ff', 0.55 + 0.4 * Math.sin(t * 4));
        }
      }
      raf = requestAnimationFrame(frame);
    });
  }

  return { play };
})();
