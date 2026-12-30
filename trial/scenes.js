// ===== THE JOURNEY BEHIND THE FIGHT =====
// Six places, each one clearly another place: orbit, the lunar ground, a gorge, an
// ice cave, a sea of clouds, the web. A bank of cloud sweeps down between them.
// Ground and clouds are drawn once by code into tiles that repeat, then scrolled.

const TILE_W = 480, TILE_H = 720;
const Scenes = (() => {
  const mod = (v, m) => ((v % m) + m) % m, rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.47);
  const rand = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // noise that repeats on the tile: `nx` by `ny` cells
  function noise(nx, ny, seed) {
    const r = rand(seed), g = Array.from({ length: nx * ny }, r);
    return (x, y) => {
      const u = x / TILE_W * nx, v = y / TILE_H * ny, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
      const at = (m, n) => g[(n % ny) * nx + (m % nx)];
      return lerp(lerp(at(i, j), at(i + 1, j), p), lerp(at(i, j + 1), at(i + 1, j + 1), p), q);
    };
  }
  const layers = (seed, list) => { const ns = list.map(([n, k], i) => [noise(n * 2, n * 3, seed + i * 91), k]); return (x, y) => { let s = 0; for (const [f, k] of ns) s += f(x, y) * k; return s; }; };

  // height(x, y) lit from the upper left, in the colours of `ramp`; alpha(x, y) cuts holes
  function tile(height, ramp, { relief = 10, base = 0.42, lift = 0, alpha = null } = {}) {
    const c = document.createElement('canvas'); c.width = TILE_W; c.height = TILE_H;
    const x = c.getContext('2d'), im = x.createImageData(TILE_W, TILE_H), h = new Float32Array(TILE_W * TILE_H), cols = ramp.map(rgb), n = cols.length;
    for (let j = 0, k = 0; j < TILE_H; j++) for (let i = 0; i < TILE_W; i++, k++) h[k] = height(i, j);
    for (let j = 0, k = 0; j < TILE_H; j++) for (let i = 0; i < TILE_W; i++, k++) {
      const d = BAYER[(j & 3) * 4 + (i & 3)]; if (alpha && alpha(i, j, h[k]) + d * 0.22 < 0.5) continue;
      const up = h[mod(j - 2, TILE_H) * TILE_W + mod(i - 2, TILE_W)], light = base + (h[k] - up) * relief + (h[k] - 0.5) * lift;
      const q = cols[clamp(Math.floor(light * n + d * 0.9), 0, n - 1)], o = k * 4; im.data[o] = q[0]; im.data[o + 1] = q[1]; im.data[o + 2] = q[2]; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); return c;
  }

  const MAKE = {
    ground() {
      const f = layers(11, [[3, 0.5], [7, 0.28], [18, 0.14], [48, 0.07]]), r = rand(77), holes = Array.from({ length: 34 }, (_, i) => ({ x: r() * TILE_W, y: r() * TILE_H, r: i < 4 ? 46 + r() * 34 : i < 13 ? 16 + r() * 16 : 5 + r() * 7 }));
      return tile((x, y) => {
        let h = f(x, y);
        for (const o of holes) { let dx = Math.abs(x - o.x), dy = Math.abs(y - o.y); dx = Math.min(dx, TILE_W - dx); dy = Math.min(dy, TILE_H - dy); const lim = o.r * 1.5; if (dx > lim || dy > lim) continue; const d = Math.hypot(dx, dy) / o.r; if (d < 1) h -= (1 - d * d * d) * Math.min(0.5, o.r * 0.011) - 0.1 * d; else if (d < 1.5) h += (1.5 - d) * 0.2; }
        return h;
      }, ['#111a3a', '#1b274b', '#2a375f', '#3d4a73', '#545f85', '#727a99', '#989aab'], { relief: 7, base: 0.42 });
    },
    floor() { const f = layers(29, [[2, 0.5], [6, 0.3], [20, 0.2]]); return tile(f, ['#0a1230', '#0e183a', '#142147', '#1c2c56'], { relief: 7, base: 0.36 }); },
    // the walls of the gorge: open in the middle, terraces towards the edge
    wall() {
      const edge = layers(41, [[3, 0.65], [9, 0.35]]), f = layers(53, [[8, 0.5], [26, 0.5]]);
      return tile((x, y) => { const t = clamp((330 + edge(0, y) * 150 - x) / 60, 0, 6), k = Math.floor(t), s = t - k; return k * 0.05 + (k + Math.min(1, s * 5)) * 0.07 + f(x, y) * 0.3; },
        ['#0d1534', '#1e294f', '#35416a', '#525d84', '#777e9b', '#a19f9f'], { relief: 5, base: 0.38, lift: 0.3, alpha: (x, y) => (x < 330 + edge(0, y) * 150 ? 1 : 0) });
    },
    // sharp folds: where the noise crosses its middle the ice shines
    ice() {
      const a = layers(61, [[2, 0.75], [5, 0.25]]), b = layers(67, [[3, 0.75], [8, 0.25]]);
      return tile((x, y) => 1 - Math.min(Math.abs(a(x, y) - 0.5) * 5, Math.abs(b(x, y) - 0.5) * 6) , ['#07202e', '#0a2c3a', '#0f3f4a', '#17585f', '#2a7a78', '#55a69b'], { relief: 2.6, base: 0.22, lift: 0.42 });
    },
    cloud() { const f = layers(83, [[2, 0.5], [5, 0.28], [12, 0.15], [30, 0.07]]); return tile(f, ['#28325f', '#323e70', '#414f84', '#566498', '#7480ae'], { relief: 13, base: 0.5, lift: 1.4, alpha: (x, y, h) => 0.5 + (h - 0.545) * 7 }); },
    puff() { const f = layers(97, [[3, 0.6], [9, 0.28], [26, 0.12]]); return tile(f, ['#8fa9cf', '#b8cce4', '#dbe7f2', '#f4f7f8'], { relief: 11, base: 0.6, lift: 1 }); }
  };
  const cache = {}, get = n => cache[n] || (cache[n] = MAKE[n]());

  function carpet(ctx, r, name, off, dx = 0) {
    const im = get(name), y0 = Math.floor(mod(off, TILE_H)) - TILE_H;
    for (let y = y0; y < r.y1; y += TILE_H) if (y + TILE_H > r.y0) for (let x = Math.floor(r.x0 / TILE_W) * TILE_W + Math.floor(mod(dx, TILE_W)) - TILE_W; x < r.x1; x += TILE_W) if (x + TILE_W > r.x0) ctx.drawImage(im, x, y);
  }
  // both walls: the tile's opaque side points outwards
  function walls(ctx, r, off, out) {
    const im = get('wall'), y0 = Math.floor(mod(off, TILE_H)) - TILE_H;
    for (let y = y0; y < r.y1; y += TILE_H) if (y + TILE_H > r.y0) { ctx.drawImage(im, -330 - out, y); ctx.save(); ctx.translate(W + 330 + out, y - 260); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); if (y - 260 + TILE_H < r.y1) ctx.drawImage(im, 0, TILE_H); ctx.restore(); }
    ctx.fillStyle = '#35416a'; if (r.x0 < -330 - out) ctx.fillRect(r.x0, r.y0, -330 - out - r.x0, r.y1 - r.y0); if (r.x1 > W + 330 + out) ctx.fillRect(W + 330 + out, r.y0, r.x1 - W - 330 - out, r.y1 - r.y0);
  }
  const PLACES = [
    (ctx, r, d, bg) => bg.space.draw(ctx, r),
    (ctx, r, d) => carpet(ctx, r, 'ground', d * 1.1),
    (ctx, r, d) => { carpet(ctx, r, 'floor', d * 0.9); walls(ctx, r, d * 2.1, 10); },
    (ctx, r, d) => { carpet(ctx, r, 'ice', d * 1.2); },
    (ctx, r, d) => { const g = ['#141c47', '#1a2452', '#212d5e', '#2a386b'], h = (r.y1 - r.y0) / 4; g.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(r.x0, r.y0 + Math.floor(i * h), r.x1 - r.x0, Math.ceil(h) + 1); }); carpet(ctx, r, 'cloud', d * 0.8, d * 0.1); carpet(ctx, r, 'cloud', d * 2 + 300, 210 - d * 0.2); },
    // flying down a funnel of threads: the rings grow past you
    (ctx, r, d) => {
      carpet(ctx, r, 'floor', d * 0.25); const cx = 240, cy = 170, n = 12, turn = d * 0.0011, pt = (k, q) => [cx + Math.cos(turn + k / n * TAU) * q, cy + Math.sin(turn + k / n * TAU) * q];
      for (let k = 0; k < n; k++) { const [a, b] = pt(k, 26), [c, e] = pt(k, 760); PX.line(ctx, a, b, c, e, '#2f3f78', 2); }
      for (let i = 0; i < 9; i++) { const u = mod(i / 9 + d * 0.00075, 1), q = 26 + 720 * u * u; for (let k = 0; k < n; k++) { const [a, b] = pt(k, q), [c, e] = pt(k + 1, q), mx = lerp((a + c) / 2, cx, 0.12), my = lerp((b + e) / 2, cy, 0.12), col = u > 0.55 ? '#4a5c9c' : '#36478a'; PX.line(ctx, a, b, mx, my, col, u > 0.5 ? 2 : 1); PX.line(ctx, mx, my, c, e, col, u > 0.5 ? 2 : 1); } }
    }
  ];

  class Journey {
    constructor() { this.space = new SpaceBackground(); this.space.snow = []; this.d = 0; this.warp = 0; this.at = 0; this.from = 0; this.k = 1; }
    go(i) { if (i === this.at) return; this.from = this.at; this.at = i; this.k = 0; }
    update(ms) { const dt = ms / 1000; this.space.warp = this.warp; this.space.update(ms * 1.8); this.d += dt * 74 * (1 + this.warp * 2.2); if (this.k < 1) this.k = Math.min(1, this.k + dt / 1.5); }
    draw(ctx, r) {
      if (this.k >= 1) return PLACES[this.at](ctx, r, this.d, this);
      const band = 330, h = r.y1 - r.y0, y = r.y0 - band + (h + band * 2) * this.k, clip = (y0, y1, f) => { if (y1 <= y0) return; ctx.save(); ctx.beginPath(); ctx.rect(r.x0, y0, r.x1 - r.x0, y1 - y0); ctx.clip(); f(); ctx.restore(); };
      clip(Math.max(r.y0, y), r.y1, () => PLACES[this.from](ctx, r, this.d, this)); clip(r.y0, Math.min(r.y1, y), () => PLACES[this.at](ctx, r, this.d, this));
      clip(Math.max(r.y0, y - band / 2), Math.min(r.y1, y + band / 2), () => carpet(ctx, r, 'puff', y * 1.4));
      // ragged edges, in steps
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) for (let x = Math.floor(r.x0 / 24) * 24; x < r.x1; x += 24) { const q = Math.abs(Math.sin(x * 0.013 + s) + Math.sin(x * 0.031 + 2 * s)) * 34 - i * 10; if (q <= 0) continue; ctx.fillStyle = i > 3 ? '#dbe7f2' : '#b8cce4'; const e = y + s * band / 2; ctx.fillRect(x + i * 2, s > 0 ? e : e - q, 24 - i * 4, q); }
    }
  }
  // one tile per idle moment while the title is up
  const names = Object.keys(MAKE); const warm = () => { const n = names.shift(); if (!n) return; get(n); setTimeout(warm, 60); }; setTimeout(warm, 300);
  return { Journey, get };
})();
// the place of each wave: 1-2 orbit, 3-4 ground, 5 gorge, 6-7 ice, 8-9 clouds, 10 web
const PLACE_OF = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5];
