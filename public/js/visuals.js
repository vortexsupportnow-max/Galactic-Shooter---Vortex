// ===== VISUALS =====
// The scene is rendered at 2× the logical resolution so the 480×700 playfield
// stays crisp when scaled up. Creatures, hulls and celestial bodies are pixel
// strips (sprites.js, unpacked by spritebook.js).
//
//  - FX:            cached glow sprites, colour helpers, additive drawing
//  - SpaceBackground: low lunar orbit: stars, a huge dark Moon, Earth, rocks,
//                   lit differently per sector (every 10 waves)
//  - ShipRenderer:  one hull per skin: shape, paint, engines and aura
//  - EnemySprites:  holds the enemy sprites (filled in by spritebook.js)
//  - FloatingText:  score / damage popups

const RES = 2; // backing-store pixels per logical pixel

// Canvas text in the interface's typefaces. Sizes in the code were tuned for
// an old pixel font, so they are scaled here: Sofia Sans Extra Condensed for
// titles and numbers, B612 (a cockpit display face) for everything else.
function gameFont(px) {
  px = +px;
  if (px >= 9) return `800 ${(px * 1.9).toFixed(1)}px "Sofia Sans Extra Condensed", Impact, sans-serif`;
  return `400 ${(px * 1.5 + 0.8).toFixed(1)}px B612, Verdana, sans-serif`;
}

// ── Colour helpers ───────────────────────────────────────────────────────────
const FX = (function () {
  function hexToRgb(hex) {
    let h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h.slice(0, 6), 16);
    if (Number.isNaN(n)) return { r: 255, g: 255, b: 255 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  // amt > 0 lightens toward white, amt < 0 darkens toward black (range -1..1)
  function shade(hex, amt) {
    const { r, g, b } = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255;
    const p = Math.abs(amt);
    const mix = c => Math.round((t - c) * p + c);
    return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
  }

  function rgba(hex, a) {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  function makeCanvas(w, h, scale = RES) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * scale);
    c.height = Math.ceil(h * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    c.logicalW = w; c.logicalH = h;
    return { c, ctx };
  }

  // A halo of dithered pixels, one per playfield pixel, cached per colour and
  // size. Drawn additively it reads as light.
  const glowCache = new Map();
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function glowSprite(color, radius = 32) {
    const r = Math.max(2, Math.min(128, Math.round(radius / 2) * 2));
    const key = color + r;
    let c = glowCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = r * 2;
    const ctx = c.getContext('2d'), img = ctx.createImageData(r * 2, r * 2), rgb = hexToRgb(color);
    for (let y = 0; y < r * 2; y++) for (let x = 0; x < r * 2; x++) {
      const d = 1 - Math.hypot(x - r + 0.5, y - r + 0.5) / r;
      if (d <= 0) continue;
      const step = Math.floor(d * d * 5 + BAYER[(y & 3) * 4 + (x & 3)] / 16);   // five hard steps of light
      if (step > 0) img.data.set([rgb.r, rgb.g, rgb.b, Math.min(230, step * 46)], (y * r * 2 + x) * 4);
    }
    ctx.putImageData(img, 0, 0);
    if (glowCache.size > 400) glowCache.clear();
    glowCache.set(key, c);
    return c;
  }

  // Light is a hint, never a halo: the sprites carry the look (GLOW tones down
  // every glow in the game at once).
  const GLOW = 0.4;
  function glow(ctx, x, y, radius, color, alpha = 1) {
    alpha *= GLOW;
    const prevOp = ctx.globalCompositeOperation;
    const prevA = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = prevA * alpha;
    const g = glowSprite(color, radius), soft = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g, Math.round(x - g.width / 2), Math.round(y - g.width / 2));
    ctx.imageSmoothingEnabled = soft;
    ctx.globalCompositeOperation = prevOp;
    ctx.globalAlpha = prevA;
  }

  // White silhouette of a sprite, for the one-frame "got hit" flash.
  const whiteCache = new WeakMap();
  function whiteOf(sprite) {
    let w = whiteCache.get(sprite);
    if (w) return w;
    w = document.createElement('canvas');
    w.width = sprite.width; w.height = sprite.height;
    const x = w.getContext('2d');
    x.drawImage(sprite, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, w.width, w.height);
    whiteCache.set(sprite, w);
    return w;
  }

  return { hexToRgb, shade, rgba, makeCanvas, glowSprite, glow, whiteOf };
})();

// ── Pixel strokes ───────────────────────────────────────────────────────────
// Every effect is drawn on the same grid as the sprites: no smooth vector lines
// on the field. One dot = one playfield pixel (`w` = thickness).
const PX = {
  dot(ctx, x, y, w, color) {
    if (color) ctx.fillStyle = color;
    ctx.fillRect(Math.round(x - w / 2), Math.round(y - w / 2), w, w);
  },
  // part of a circle from a0 to a1; `dash` = [on, off] in pixels, `shift` turns it
  arc(ctx, x, y, r, a0, a1, color, w = 1, dash = null, shift = 0) {
    ctx.fillStyle = color;
    const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) * r * 0.9)), len = dash ? dash[0] + dash[1] : 0;
    let lx = NaN, ly = NaN;
    for (let i = 0; i <= n; i++) {
      if (dash && (((i + shift) % len) + len) % len >= dash[0]) continue;
      const a = a0 + (a1 - a0) * i / n;
      const px = Math.round(x + Math.cos(a) * r - w / 2), py = Math.round(y + Math.sin(a) * r - w / 2);
      if (px === lx && py === ly) continue;
      ctx.fillRect(px, py, w, w); lx = px; ly = py;
    }
  },
  ring(ctx, x, y, r, color, w = 1, dash = null, shift = 0) { PX.arc(ctx, x, y, r, 0, Math.PI * 2, color, w, dash, shift); },
  disc(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();                                       // one path: no seams between the rows
    const cx = Math.round(x), cy = Math.round(y), n = Math.round(r);
    for (let j = -n; j < n; j++) {
      const h = Math.round(Math.sqrt(Math.max(0, r * r - (j + 0.5) * (j + 0.5))));
      if (h) ctx.rect(cx - h, cy + j, h * 2, 1);
    }
    ctx.fill();
  },
  // straight line, in runs along its main direction
  line(ctx, x0, y0, x1, y1, color, w = 1, dash = null, shift = 0) {
    ctx.fillStyle = color;
    const dx = x1 - x0, dy = y1 - y0, flat = Math.abs(dx) >= Math.abs(dy), n = Math.max(1, Math.round(Math.max(Math.abs(dx), Math.abs(dy))));
    const len = dash ? dash[0] + dash[1] : 0, h = w / 2;
    let from = -1, side = 0;
    const flush = to => {
      if (from < 0) return;
      const a = Math.round((flat ? x0 + dx * from / n : y0 + dy * from / n) - h), b = Math.round((flat ? x0 + dx * to / n : y0 + dy * to / n) - h);
      const m = Math.min(a, b), l = Math.abs(b - a) + w;
      if (flat) ctx.fillRect(m, side, l, w); else ctx.fillRect(side, m, w, l);
      from = -1;
    };
    for (let i = 0; i <= n; i++) {
      const on = !dash || (((i + shift) % len) + len) % len < dash[0];
      const s = Math.round((flat ? y0 + dy * i / n : x0 + dx * i / n) - h);
      if (from >= 0 && (!on || s !== side)) flush(i - 1);
      if (on && from < 0) { from = i; side = s; }
    }
    flush(n);
  },
  // small art, one string per row; `pal` maps the characters to colours
  art(ctx, x, y, rows, pal) {
    const ox = Math.round(x - rows[0].length / 2), oy = Math.round(y - rows.length / 2);
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
      const c = pal[rows[j][i]];
      if (c) { ctx.fillStyle = c; ctx.fillRect(ox + i, oy + j, 1, 1); }
    }
  }
};

// ── Sectors: a new light every 10 waves ─────────────────────────────────────
// Between the Moon and the Earth: every sector lights the star clouds with its
// own colour (`base` to `top`), and the two worlds pass in turn. No sector uses
// red, pink or orange: enemy bullets are the only red thing on screen (owner's
// rule 2026-12-16). Indices 0-4 are used by the campaign.
const SECTORS = [
  { name: 'MARE DELLA QUIETE', base: '#0b1638', top: '#306a80', star: '#d5e6ee' },
  { name: 'GHIACCIAI AZZURRI', base: '#0a1a40', top: '#40699f', star: '#d3e4f4' },
  { name: 'GROTTE DI GIADA',   base: '#08202e', top: '#2d7164', star: '#cfeade' },
  { name: 'DUNE DORATE',       base: '#14193a', top: '#7d6f58', star: '#eee3bd' },
  { name: 'CUORE DELLA VOCE',  base: '#13133c', top: '#524a90', star: '#d9d3f0' },
  { name: 'FORESTA DI SPORE',  base: '#0b1d34', top: '#4d6f4c', star: '#dce8c8' },
  { name: "NEBBIA D'ARGENTO",  base: '#101a36', top: '#64728e', star: '#eeeee6' }
];

// WELCOME 2027: the first sector is snowed in while the season runs.
const WINTER_SECTOR = { name: 'SETTORE INNEVATO', base: '#0b1638', top: '#386e89', star: '#e4f0f6' };
if (typeof isWinterSeason === 'function' && isWinterSeason()) SECTORS[0] = WINTER_SECTOR;

function sectorForWave(wave) {
  return Math.floor(Math.max(0, wave - 1) / 10) % SECTORS.length;
}

// Everything is placed from one number, `travel` (pixels flown), in playfield
// coordinates that also exist outside the playfield: on a PC the backdrop
// (backdrop.js) paints the same space around it, so the two join seamlessly.
const SPACE = (function () {
  const TW = 1600, TH = 900, X0 = -560, Y0 = -100;   // the star field tile
  const hash = (i, a, m) => ((i * a) % m) / m;
  const stars = Array.from({ length: 520 }, (_, i) => ({
    x: Math.floor(hash(i, 7919, 9973) * TW), y: hash(i, 6007, 9949) * TH, k: i % 14 === 0 ? 2 : i % 4 === 0 ? 1 : 0
  }));
  const SPEED = [0.10, 0.22, 0.5], COLOR = ['#48608f', '#8ea3c8', '#e6e5da'];
  const rocks = Array.from({ length: 11 }, (_, i) => ({ x: X0 + hash(i, 617, 997) * TW, y: i * 331, f: 0.55 + (i % 3) * 0.16, s: i % 6 }));
  const wrap = (v, m) => ((v % m) + m) % m;

  // the star clouds over a rectangle, scrolled down by `off`
  function clouds(ctx, x0, y0, x1, y1, off = 0, sector = SECTORS[0]) {
    ctx.fillStyle = sector.base;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    const im = SpriteBook.sky(sector.base, sector.top);
    if (!im) return;
    for (let y = Math.floor(wrap(off, TH)) - TH; y < y1; y += TH) {
      if (y + TH <= y0) continue;
      for (let x = X0; x < x1; x += TW) if (x + TW > x0) ctx.drawImage(im, x, y);
    }
  }

  // r = visible rectangle {x0, y0, x1, y1} in playfield coordinates
  function paint(ctx, r, travel, sector, warp = 0, phone = false) {
    const sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    clouds(ctx, r.x0, r.y0, r.x1, r.y1, travel * 0.07, sector);
    for (const s of stars) {
      const y = Math.floor(wrap(s.y + travel * SPEED[s.k], TH)) + Y0;
      const x = X0 + s.x;
      if (y < r.y0 - 40 || y > r.y1 || x > r.x1) continue;
      const len = (s.k === 2 ? 2 : 1) + Math.round(warp * 34 * SPEED[s.k]);
      ctx.fillStyle = s.k === 2 ? sector.star : COLOR[s.k];
      if (x >= r.x0) ctx.fillRect(x, y - len, 1, len);
      else if (x + TW <= r.x1) ctx.fillRect(x + TW, y - len, 1, len);
    }
    // the Earth and the Moon pass on alternate sides, one crossing every ~4
    // minutes; the other one is far behind, on the opposite side
    const per = 2200, q = travel * 0.2 + 814, k = Math.floor(q / per), at = wrap(q, per), left = k % 2;
    const far = SpriteBook.tinted(left ? 'earth' : 'moonlet', '#cdd3e6');
    if (far) ctx.drawImage(far, left ? 330 : 58, Math.floor(at * 0.65) - 398);
    const near = left ? SpriteBook.tinted('globe', '#a9a4b4') : SpriteBook.tinted('bigEarth', '#838cb0');
    const mx = phone ? (left ? 264 : 470) : (left ? -30 : 540);
    if (near) ctx.drawImage(near, mx - near.width / 2, Math.floor(at) - 380 - near.height / 2);
    const rk = SpriteBook.tinted('rock', '#c3cbe2');
    if (rk) for (const o of rocks) {
      const y = Math.floor(wrap(travel * o.f + o.y, 1200)) - 60;
      if (y < r.y1 && y > r.y0 - 44 && o.x < r.x1 && o.x > r.x0 - 44) ctx.drawImage(rk, o.s * 44, 0, 44, 44, Math.floor(o.x), y, 44, 44);
    }
    ctx.imageSmoothingEnabled = sm;
  }
  return { paint, clouds };
})();

class SpaceBackground {
  constructor(W = 480, H = 700) {
    this.W = W; this.H = H;
    this.travel = 0;           // unbounded distance flown
    this.warp = 0;             // 0..1, star streaking between waves
    this.fade = 1;             // sector change: the new light fades in
    this.sectorIndex = -1;
    this.phone = typeof IS_TOUCH_DEVICE !== 'undefined' && IS_TOUCH_DEVICE;
    // Falling snow over the whole run during the winter season
    this.snow = [];
    if (typeof isWinterSeason === 'function' && isWinterSeason()) {
      for (let i = 0; i < 46; i++) {
        this.snow.push({
          x: Math.random() * W, y: Math.random() * H, r: Math.random() < 0.3 ? 2 : 1,
          vy: 0.35 + Math.random() * 0.7, sway: Math.random() * 6.28, swaySpeed: 0.0008 + Math.random() * 0.0014,
          alpha: 0.25 + Math.random() * 0.35
        });
      }
    }
    this.setSector(0, true);
  }

  setSector(index, instant = false) {
    if (index === this.sectorIndex) return;
    this.prevSector = instant ? null : this.sector;
    this.sectorIndex = index;
    this.sector = SECTORS[index % SECTORS.length];
    this.fade = instant ? 1 : 0;
  }

  update(dt) {
    const dtF = dt / 16.667;
    this.travel += 0.77 * dtF * (1 + this.warp * 5);
    if (this.fade < 1) this.fade = Math.min(1, this.fade + dt / 1800);
    for (const f of this.snow) {
      f.sway += f.swaySpeed * dt;
      f.y += f.vy * dtF * (1 + this.warp * 3);
      f.x += Math.sin(f.sway) * 0.35 * dtF;
      if (f.y > this.H + 6) { f.y = -6; f.x = Math.random() * this.W; }
    }
  }

  // r: the rectangle to paint, in playfield coordinates (default: the playfield)
  draw(ctx, r = { x0: 0, y0: 0, x1: this.W, y1: this.H }) {
    const fading = this.fade < 1 && this.prevSector;
    SPACE.paint(ctx, r, this.travel, fading ? this.prevSector : this.sector, this.warp, this.phone);
    if (fading) {
      ctx.globalAlpha = this.fade;
      SPACE.paint(ctx, r, this.travel, this.sector, this.warp, this.phone);
      ctx.globalAlpha = 1;
    }
    if (this.snow.length) {
      ctx.fillStyle = '#e8edf0';
      for (const f of this.snow) { ctx.globalAlpha = f.alpha; ctx.fillRect(Math.round(f.x), Math.round(f.y), f.r, f.r); }
      ctx.globalAlpha = 1;
    }
  }
}

// ── Ships ────────────────────────────────────────────────────────────────────
// A "visual" describes a ship: hull shape, palette, engine colour and aura.
const DEFAULT_SHIP_VISUAL = {
  hull: 'selene', primary: '#dbd2c1', secondary: '#dbd2c1', accent: '#dbd2c1',
  cockpit: '#bff6ff', engine: '#7dff6a', aura: null
};

const ShipRenderer = (function () {
  const cache = new Map();
  // exhaust ports per hull, from the ship's centre
  const ENGINES = {
    selene: [[-8, 21], [8, 21]], arrow: [[0, 18]], dart: [[-3, 19], [3, 19]], interceptor: [[-8, 17], [8, 17]],
    manta: [[-6, 15], [6, 15]], fortress: [[-11, 18], [0, 18], [11, 18]], crown: [[-6, 17], [6, 17]],
    phantom: [[0, 16]], dragon: [[0, 17]]
  };

  // five frames, banking from left to right (spritebook.js paints them)
  function frames(visual) {
    const v = { ...DEFAULT_SHIP_VISUAL, ...(visual || {}) };
    const hull = ENGINES[v.hull] ? v.hull : 'arrow';
    const k = [hull, v.primary, v.secondary, v.accent, (v.stripes || []).join('')].join('|');
    let f = cache.get(k);
    if (f) return f;
    f = SpriteBook.paintShip(hull, [v.primary, v.secondary, v.accent], v.stripes);
    if (SpriteBook.loaded) cache.set(k, f);
    return f;
  }

  function sprite(visual, bank = 0) {
    return frames(visual)[2 + Math.max(-2, Math.min(2, Math.round(bank * 2.4)))];
  }

  // Engine flames: three hard tones, flickering, longer when moving up
  function drawEngines(ctx, x, y, visual, thrust = 1, scale = 1, bank = 0) {
    const v = { ...DEFAULT_SHIP_VISUAL, ...(visual || {}) };
    const f = Math.floor(Math.random() * 3), l = Math.max(1, Math.round(4 * thrust));
    const squash = Math.cos(bank * 0.5) * scale;
    for (const [ex, ey] of ENGINES[v.hull] || ENGINES.arrow) {
      const px = x + ex * squash, py = y + ey * scale, u = scale;
      ctx.fillStyle = '#f4ffe8'; ctx.fillRect(px - 1.5 * u, py, 3 * u, (l + f) * u);
      ctx.fillStyle = v.engine; ctx.fillRect(px - 1.5 * u, py + (l + f) * u, 3 * u, (l - 1) * u);
      ctx.fillStyle = FX.shade(v.engine, -0.5); ctx.fillRect(px - 0.5 * u, py + (l * 2 - 1 + f) * u, u, (l + f) * u);
    }
  }

  // Animated aura around the ship. `t` is a time in ms.
  function drawAura(ctx, x, y, visual, t) {
    const v = visual || {};
    const type = v.aura;
    if (!type) return;
    const col = v.auraColor || v.primary || '#00ffff';
    const col2 = v.auraColor2 || v.secondary || col;
    ctx.save();
    switch (type) {
      case 'glow': {
        FX.glow(ctx, x, y, 34 + Math.sin(t * 0.004) * 3, col, 0.7);
        for (let i = 0; i < 6; i++) {                       // sparks left along the wake
          const ph = (t * 0.0012 + i / 6) % 1;
          ctx.globalAlpha = 1 - ph * 0.6;
          PX.dot(ctx, x + Math.sin(i * 2.4 + ph * 3) * (8 + i * 2), y + 14 + ph * 26, ph < 0.4 ? 2 : 1, i % 2 ? col : FX.shade(col, 0.5));
        }
        break;
      }
      case 'ring': {
        // Two rings opening one after the other, breaking up as they go
        FX.glow(ctx, x, y, 30, col, 0.4);
        for (let i = 0; i < 2; i++) {
          const ph = ((t * 0.0008) + i * 0.5) % 1;
          ctx.globalAlpha = ph < 0.75 ? 1 : 0.6;
          PX.ring(ctx, x, y, 19 + ph * 19, i ? col2 : col, ph < 0.4 ? 2 : 1, ph < 0.3 ? null : [6, Math.round(1 + ph * 9)], t * 0.02);
        }
        break;
      }
      case 'orbit': {
        // Cut shards orbiting the ship: the ones in front are bigger and lit
        const n = v.orbitCount || 3;
        for (let i = 0; i < n; i++) {
          const a = t * 0.003 + (i / n) * Math.PI * 2, near = Math.sin(a) > -0.2, c = i % 2 ? col2 : col;
          const pal = { a: '#ffffff', b: c, c: FX.shade(c, -0.45), k: '#0c1638' };
          const ox = x + Math.cos(a) * 30, oy = y + Math.sin(a) * 21;
          for (let k = 1; k < 4; k++) { ctx.globalAlpha = 0.6 - k * 0.15; PX.dot(ctx, x + Math.cos(a - k * 0.13) * 30, y + Math.sin(a - k * 0.13) * 21, 1, c); }
          ctx.globalAlpha = 1;
          PX.art(ctx, ox, oy, near ? ['..k..', '.kak.', 'kabbk', 'kabck', 'kbbck', 'kbcck', '.kck.', '..k..'] : ['.k.', 'kbk', 'kbk', 'kck', '.k.'], pal);
        }
        break;
      }
      case 'flame': {
        // Tongues of fire licking back from the wings
        FX.glow(ctx, x, y + 6, 34, col2, 0.45);
        for (let i = 0; i < 14; i++) {
          const ph = ((t * 0.0016) + i * 0.381) % 1, side = i % 2 ? 1 : -1;
          const fx = x + side * (12 + (i * 7) % 13 + Math.sin(ph * 5 + i) * 2.5), fy = y - 6 + (i % 5) * 3 + ph * 30;
          const w = ph < 0.25 ? 3 : ph < 0.65 ? 2 : 1;
          ctx.globalAlpha = ph < 0.8 ? 1 : 0.6;
          PX.dot(ctx, fx, fy, w, ph < 0.2 ? '#fff6d0' : ph < 0.6 ? col2 : FX.shade(col, -0.15));
          if (w > 1) PX.dot(ctx, fx, fy - w, w - 1, ph < 0.4 ? col2 : col);
        }
        break;
      }
      case 'void': {
        // A torn halo: three arcs turning, the inner ones the other way
        FX.glow(ctx, x, y, 34, col, 0.5);
        const lit = FX.shade(col, 0.45);
        for (let i = 0; i < 3; i++) {
          const a0 = t * 0.0022 + i * (Math.PI * 2 / 3), b0 = -t * 0.0015 + i * (Math.PI * 2 / 3);
          PX.arc(ctx, x, y, 29, a0, a0 + 1.2, col, 2);
          PX.arc(ctx, x, y, 29, a0 + 0.95, a0 + 1.2, lit, 2);
          PX.arc(ctx, x, y, 34, b0, b0 + 0.7, FX.shade(col, -0.35), 1);
        }
        break;
      }
      case 'sparkle': {
        FX.glow(ctx, x, y, 30, col, 0.35);
        for (let i = 0; i < 7; i++) {
          const n = t * 0.0011 + i / 7, ph = n % 1, a = i * 97.13 + Math.floor(n) * 2.4, r = 19 + ph * 15;
          const sx = Math.round(x + Math.cos(a) * r), sy = Math.round(y + Math.sin(a) * r);
          const l = Math.round((1 - Math.abs(ph - 0.5) * 2) * 3);
          ctx.fillStyle = i % 2 ? col : col2;
          ctx.fillRect(sx - l, sy, l * 2 + 1, 1);
          ctx.fillRect(sx, sy - l, 1, l * 2 + 1);
          if (l > 1) { ctx.fillStyle = '#ffffff'; ctx.fillRect(sx, sy, 1, 1); }
        }
        break;
      }
      case 'snow': {
        // Flakes drifting round the ship (WELCOME 2027)
        FX.glow(ctx, x, y, 32, col2, 0.3);
        const big = ['..a.a..', '...a...', 'a..a..a', '.aaaaa.', 'a..a..a', '...a...', '..a.a..'], small = ['a.a.a', '.aaa.', 'aabaa', '.aaa.', 'a.a.a'];
        for (let i = 0; i < 6; i++) {
          const a = t * 0.0011 + (i / 6) * Math.PI * 2, r = 29 + Math.sin(t * 0.002 + i) * 4;
          PX.art(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.85, i % 2 ? small : big, { a: '#ffffff', b: '#a8ddff' });
        }
        break;
      }
      case 'aurora': {
        // Curtains of light hanging behind the ship, one column at a time
        for (let k = -20; k <= 20; k++) {
          const u = k / 20, bx = Math.round(x + k * 2);
          const top = y - 8 + Math.sin(u * 4 + t * 0.0028) * 6, h = Math.round((1 - u * u) * (15 + Math.sin(u * 9 - t * 0.004) * 6));
          if (h < 2) continue;
          ctx.globalAlpha = 0.95; ctx.fillStyle = FX.shade(col, 0.5); ctx.fillRect(bx, Math.round(top), 1, 2);
          ctx.globalAlpha = 0.7; ctx.fillStyle = col; ctx.fillRect(bx, Math.round(top) + 2, 1, h);
          ctx.globalAlpha = 0.5; ctx.fillStyle = col2; ctx.fillRect(bx, Math.round(top) + 2 + h, 1, Math.round(h * 0.8));
        }
        break;
      }
      case 'comet': {
        // Two comets chasing each other, with a tail that thins out
        for (let i = 0; i < 2; i++) {
          const a = t * 0.0035 + i * Math.PI;
          for (let k = 16; k >= 0; k--) {
            const ta = a - k * 0.075;
            PX.dot(ctx, x + Math.cos(ta) * 30, y + Math.sin(ta) * 23, k < 2 ? 4 : k < 6 ? 3 : k < 11 ? 2 : 1, k < 2 ? '#ffffff' : k < 6 ? '#fff0b4' : k < 11 ? col : FX.shade(col, -0.4));
          }
        }
        break;
      }
      case 'star': {
        // The guiding star ahead of the nose, on a slow broken ring
        FX.glow(ctx, x, y, 32, col2, 0.35);
        PX.ring(ctx, x, y, 31, col2, 1, [10, 6], t * 0.01);
        const sx = Math.round(x), sy = Math.round(y - 36), l = 6 + Math.round(Math.sin(t * 0.004) * 1.4);
        FX.glow(ctx, sx, sy, 14, col2, 1);
        ctx.fillStyle = col2; ctx.fillRect(sx - l, sy, l * 2 + 1, 1); ctx.fillRect(sx, sy - l, 1, l * 2 + 1);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - 3, sy, 7, 1); ctx.fillRect(sx, sy - 3, 1, 7); ctx.fillRect(sx - 1, sy - 1, 3, 3);
        break;
      }
      case 'binary': {
        // Two tiny suns circling each other around the ship
        for (let i = 0; i < 2; i++) {
          const a = t * 0.004 + i * Math.PI, c = i ? col2 : '#ffd368';
          const ox = x + Math.cos(a) * 30, oy = y + Math.sin(a) * 15 + 2;
          FX.glow(ctx, ox, oy, 12, c, 1);
          for (let k = 1; k < 7; k++) PX.dot(ctx, x + Math.cos(a - k * 0.11) * 30, y + Math.sin(a - k * 0.11) * 15 + 2, 1, c);
          PX.disc(ctx, ox, oy, 4, c); PX.disc(ctx, ox, oy, 2.4, '#ffffff');
        }
        break;
      }
    }
    ctx.restore();
  }

  // Full ship: aura → engines → hull (banking frames, optional hit flash)
  function draw(ctx, x, y, visual, opts = {}) {
    const t = opts.time != null ? opts.time : performance.now();
    const scale = opts.scale || 1, bank = Math.max(-1, Math.min(1, opts.bank || 0));
    if (!opts.noAura) drawAura(ctx, x, y, visual, t);
    ctx.save();
    if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
    x = Math.round(x * 2) / 2; y = Math.round(y * 2) / 2;   // whole scene pixels: hard edges
    drawEngines(ctx, x, y, visual, opts.thrust != null ? opts.thrust : 1, scale, bank);
    const s = sprite(visual, bank);
    const w = s.logicalW * scale, h = s.logicalH * scale;
    ctx.drawImage(s, x - w / 2, y - h / 2, w, h);
    if (opts.flash) {
      ctx.globalAlpha = Math.min(1, opts.flash);
      ctx.drawImage(FX.whiteOf(s), x - w / 2, y - h / 2, w, h);
    }
    ctx.restore();
  }

  // Static preview for menus (skin cards). Returns a data URL.
  function previewURL(visual, size = 96) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    const k = size / 64;
    ctx.scale(k, k);
    draw(ctx, 32, 28, visual, { time: 1200, thrust: 1 });
    return c.toDataURL();
  }

  return { sprite, draw, drawAura, drawEngines, previewURL, HULLS: Object.keys(ENGINES) };
})();

// ── Enemy sprites ────────────────────────────────────────────────
// type → animated sprite; spritebook.js fills it from the baked strips.
const EnemySprites = {};

// ── Floating text (score popups, labels) ─────────────────────────────────────
class FloatingText {
  constructor() { this.items = []; }

  add(x, y, text, color = '#ffffff', size = 7, life = 800) {
    if (this.items.length > 60) this.items.shift();
    this.items.push({ x, y, text, color, size, life, max: life });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const f = this.items[i];
      f.life -= dt;
      f.y -= dt * 0.03;
      if (f.life <= 0) this.items.splice(i, 1);
    }
  }

  // announcing: the wave text holds the middle of the field. Words that would land on it
  // move below it, small numbers there are skipped
  draw(ctx, announcing = false) {
    if (!this.items.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.items) {
      let y = f.y;
      if (announcing && y > 262 && y < 440 && Math.abs(f.x - 240) < 170) {
        if (f.size < 8) continue;
        y = 456 + (y - 262) * 0.15;
      }
      const k = f.life / f.max;
      const pop = k > 0.85 ? 1 + (k - 0.85) * 2.5 : 1;
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.font = gameFont(Math.round(f.size * pop));
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(f.text, f.x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, y);
    }
    ctx.restore();
  }
}
