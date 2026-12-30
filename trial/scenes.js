// ===== THE JOURNEY BEHIND THE FIGHT =====
// One place every five waves. A place is a self-contained entry of PLACES: its name, its sky, its ground, what stands
// on it and the planet you see while flying there; campaign and missions can use the same entries.
// Between two places the ship leaves: the ground falls away, stars stretch, the next planet grows with its name.
// Everything is painted once per frame, at 1 pixel per unit, on one canvas shared by the field and the sides.

const Scenes = (() => {
  const mod = (v, m) => ((v % m) + m) % m, img = {};
  for (const k in JOURNEY_ART) { img[k] = new Image(); img[k].src = JOURNEY_ART[k][1]; }
  const ready = i => i && i.complete && i.naturalWidth, half = {};
  // a smooth half-size copy for the far rows, or they shimmer
  const small = k => { if (!half[k] && ready(img[k])) { const c = half[k] = document.createElement('canvas'); c.width = img[k].width / 2; c.height = img[k].height / 2; const x = c.getContext('2d'); x.drawImage(img[k], 0, 0, c.width, c.height); } return half[k]; };

  // The ground lies tilted: rows near the horizon are small and slow, rows near you large and fast
  const S0 = 0.34, K = 0.00135, scaleAt = d => S0 + d * K, depthAt = d => Math.log(scaleAt(d) / S0) / K, yOf = v => (S0 * Math.exp(K * v) - S0) / K;
  function ground(ctx, r, name, hy, dist) {
    const im = img[name], sm = small(name); if (!ready(im)) return; const tw = im.width, th = im.height, y0 = Math.max(r.y0, Math.floor(hy));
    for (let y = y0; y < r.y1; y += 2) {
      const d = y + 1 - hy, s = scaleAt(d), v = Math.floor(mod(depthAt(d) - dist, th)), far = s < 0.62, src = far ? sm : im, q = far ? 0.5 : 1;
      let u = 480 + (r.x0 - 240) / s, x = r.x0; const sh = Math.max(1, Math.round(2 / s * q));
      while (x < r.x1) { const a = mod(u, tw), n = Math.min(tw - a, (r.x1 - x) / s), w = n * s; ctx.drawImage(src, a * q, Math.min(v * q, th * q - sh), Math.max(0.5, n * q), sh, x, y, w + 0.5, 2); x += w; u += n; if (n <= 0.01) break; }
    }
  }
  function line(ctx, r, name, hy) { const im = img[name]; if (!ready(im)) return; const y = Math.round(hy) - im.height + 2; for (let x = Math.floor((r.x0 + 240) / im.width) * im.width - 240; x < r.x1; x += im.width) ctx.drawImage(im, x, y); }
  function haze(ctx, r, hy, color, n = 5, step = 9, a = 0.5) { ctx.fillStyle = color; for (let i = 0; i < n; i++) { ctx.globalAlpha = a / n; ctx.fillRect(r.x0, Math.round(hy), r.x1 - r.x0, (i + 1) * step); } ctx.globalAlpha = 1; }
  // things standing on the ground: [picture, across, along], repeated every `every`
  function stand(ctx, r, hy, dist, every, list) {
    for (const [name, u, at, z = 1] of list) { const im = img[name]; if (!ready(im)) continue; const v = mod(dist - at, every), y = hy + yOf(v), s = scaleAt(y - hy) * z; if (y - 60 > r.y1 || v < 30) continue; const w = Math.round(im.width * s), h = Math.round(im.height * s); ctx.drawImage(im, Math.round(240 + u * scaleAt(y - hy) - w / 2), Math.round(y - h / 2), w, h); }
  }
  const bands = (ctx, r, y0, y1, cols) => { ctx.fillStyle = cols[0]; ctx.fillRect(r.x0, r.y0, r.x1 - r.x0, Math.max(0, y0 - r.y0)); const h = (y1 - y0) / cols.length; cols.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(r.x0, Math.floor(y0 + i * h), r.x1 - r.x0, Math.ceil(h) + 1); }); };

  // a veil of blown sand: long dashes in three depths
  const grains = Array.from({ length: 120 }, (_, i) => ({ x: (i * 397) % 1400, y: (i * 613) % 900, z: i % 3, l: 14 + (i * 31) % 46 }));
  function sand(ctx, r, t, force) {
    const w = r.x1 - r.x0 + 120, h = r.y1 - r.y0;
    for (const g of grains) { const v = [300, 470, 700][g.z], x = r.x0 - 60 + mod(g.x * w / 1400 - t * v * 0.55, w), y = r.y0 + mod(g.y * h / 900 + t * v * 0.62, h); ctx.globalAlpha = [0.3, 0.38, 0.46][g.z] * force; ctx.fillStyle = ['#7d3f34', '#945642', '#ad7555'][g.z]; const n = Math.ceil(g.l * (0.6 + g.z * 0.4) / 5); for (let i = 0; i < n; i++) ctx.fillRect(Math.round(x + i * 5), Math.round(y - i * 5.6), 5, 2); }
    // slow walls of dust crossing the canyon
    ctx.fillStyle = '#8a5140'; for (let b = 0; b < 3; b++) { const y = r.y0 - 260 + mod(t * 130 + b * 460, h + 520); for (let i = 0; i < 9; i++) { ctx.globalAlpha = 0.075 * force; const q = i * 14; ctx.fillRect(r.x0, Math.round(y + q), r.x1 - r.x0, 250 - q * 2); } }
    ctx.globalAlpha = 1;
  }

  const PLACES = {
    luna: {
      name: 'LUNA', horizon: 74, ground: 'moonGround', line: 'moonLine', dim: 0.3, shade: '#0c1638',
      sky(ctx, r, bg) { ctx.save(); ctx.beginPath(); ctx.rect(r.x0, r.y0, r.x1 - r.x0, Math.max(0, bg.hy - r.y0)); ctx.clip(); if (SpriteBook.loaded) SpriteBook.draw(ctx, 'earth', 0, 356, bg.hy - 34 , 1.5); ctx.restore(); },
      props: [2600, [['selene', -150, 700, 1.15], ['selene', 210, 2000, 0.95]]],
      air: null
    },
    marte: {
      name: 'MARTE', horizon: 84, ground: 'marsGround', line: 'marsLine', ball: 'marsBall', dim: 0.34, shade: '#1b0b18',
      sky(ctx, r, bg) { bands(ctx, r, -60, bg.hy, ['#1c0f1e', '#231222', '#2d1725', '#391d28', '#47252b', '#562e2f', '#663a35']); PX.disc(ctx, 130, bg.hy - 78, 9, '#c79a78'); PX.disc(ctx, 130, bg.hy - 78, 6, '#f0d9b8'); },
      haze: '#663a35',
      air(ctx, r, bg) { sand(ctx, r, bg.t, 0.7 + 0.3 * Math.sin(bg.t * 0.23)); }
    }
  };

  const FLY = 3.3, stars = Array.from({ length: 150 }, (_, i) => { const r = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }; return { x: r(1), y: r(2), z: 0.3 + r(3) * 0.65 }; });
  class Journey {
    constructor(at = 'luna') { this.at = at; this.to = null; this.k = 0; this.d = 0; this.t = 0; this.s = 0; this.warp = 0; this.hy = 0; this.cv = document.createElement('canvas'); this.rate = 1; this.tick = 0; this.dim = PLACES[at].dim; this.shade = PLACES[at].shade; }
    get flying() { return !!this.to; }
    fly(id) { if (id === this.at || this.to) return false; this.to = id; this.k = 0; return true; }
    // the name to show: big while the planet grows
    get arriving() { return this.to && this.k > 0.9 ? { name: PLACES[this.to].name, k: Math.min(1, (this.k - 0.9) / 0.4, (FLY - this.k) / 0.4) } : null; }
    update(ms) {
      const dt = ms / 1000; this.t += dt; this.d += dt * 105 * (1 + this.warp * 0.9);
      if (this.to) { this.k += dt; if (this.k >= FLY) { this.at = this.to; this.to = null; this.k = 0; } }
      const v = this.to ? Math.sin(Math.PI * clamp(this.k / FLY, 0, 1)) : 0; this.v = v; this.s += dt * (10 + v * v * 1500);
    }
    space(ctx, r) {
      const w = r.x1 - r.x0, h = r.y1 - r.y0; ctx.fillStyle = '#070d24'; ctx.fillRect(r.x0, r.y0, w, h);
      for (const s of stars) { const y = mod(s.y * h * 1.3 + this.s * s.z, h * 1.3) - h * 0.15, l = 2 + this.v * this.v * 170 * s.z; ctx.fillStyle = s.z > 0.7 ? '#dfe8f5' : '#7f95c4'; ctx.fillRect(Math.round(r.x0 + s.x * w), Math.round(r.y0 + y - l), s.z > 0.75 ? 2 : 1, Math.round(l)); }
    }
    place(ctx, r, id, drop, sky) {
      const p = PLACES[id]; this.hy = p.horizon + drop;
      if (sky > 0) { ctx.globalAlpha = sky; p.sky(ctx, r, this); ctx.globalAlpha = 1; }
      if (this.hy > r.y1 + 60) return;
      line(ctx, r, p.line, this.hy); ground(ctx, r, p.ground, this.hy, this.d); if (p.haze) haze(ctx, r, this.hy, p.haze);
      if (p.props) stand(ctx, r, this.hy, this.d, p.props[0], p.props[1]);
      if (p.air && this.rate < 3 && sky >= 1) p.air(ctx, r, this);
    }
    // r is the whole window in field units; repainted every `rate` frames when the device struggles
    paint(r) {
      const c = this.cv, w = Math.ceil(r.x1 - r.x0), h = Math.ceil(r.y1 - r.y0); let fresh = false;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.x = c.getContext('2d'); fresh = true; }
      if (!fresh && this.tick++ % this.rate) return; this.r = r;
      const ctx = this.x; ctx.setTransform(1, 0, 0, 1, -r.x0, -r.y0); ctx.imageSmoothingEnabled = false; this.space(ctx, r);
      const far = r.y1 - 40;
      if (!this.to) { this.dim = PLACES[this.at].dim; this.shade = PLACES[this.at].shade; return this.place(ctx, r, this.at, 0, 1); }
      const k = this.k, p = PLACES[this.to], b = img[p.ball]; this.dim = lerp(this.dim, 0, 0.1); if (k > 2.6) this.shade = p.shade;
      if (k > 0.6 && ready(b)) { const q = clamp((k - 0.6) / (FLY - 0.6), 0, 1), s = Math.round(lerp(16, 620, q * q) / 2) * 2, y = lerp(250, 380, q); ctx.drawImage(b, Math.round(240 - s / 2), Math.round(y - s / 2), s, s); }
      if (k < 1.3) { const q = k / 1.3; this.place(ctx, r, this.at, q * q * far, 1 - q * 0.9); }
      if (k > 2.35) { const q = 1 - (k - 2.35) / (FLY - 2.35); this.place(ctx, r, this.to, q * q * far, Math.min(0.99, 1 - q)); }
    }
  }
  return { Journey, PLACES, FLY };
})();
// the place of each wave: five waves each, and it always changes after a boss
const PLACE_OF = w => ['luna', 'marte'][Math.floor(w / 5)];
