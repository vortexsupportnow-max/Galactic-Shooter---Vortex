// ════════════════════════════════════════════════════════════════════════════
// PixelArt — small pixel drawings written in code (geodes and meteorites of
// lunarfx.js, boss parts) plus `frameOf`, which picks the frame of an animated
// sprite. Creatures, bosses and ships are baked strips: see spritebook.js.
// ════════════════════════════════════════════════════════════════════════════

const PixelArt = (function () {
  const BAKE = 8; // backing pixels per grid pixel

  const BASE = {
    o: '#07080b', D: '#2a2723', s: '#dbd2c1', S: '#8d8475', d: '#4b463e',
    m: '#c98a78', M: '#6e3f35', w: '#ffffff', g: '#d8bb7c', G: '#8a6a37'
  };

  function mix(hex, to, t) {
    const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
    const r = Math.round(((a >> 16) & 255) * (1 - t) + ((b >> 16) & 255) * t);
    const g = Math.round(((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t);
    const bl = Math.round((a & 255) * (1 - t) + (b & 255) * t);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
  }

  function palette(accent, extra) {
    return Object.assign({}, BASE, {
      a: mix(accent, '#ffffff', 0.35), A: accent, B: mix(accent, '#07080b', 0.5)
    }, extra || {});
  }

  // Left half → full rows (right edge of the half is the centre line)
  function rows(half) {
    const lines = half.replace(/^\n+|\n+$/g, '').split('\n');
    const w = Math.max(...lines.map(l => l.length));
    return lines.map(l => { const r = l.padStart(w, '.'); return r + r.split('').reverse().join(''); });
  }

  // Outline + light from the top left. Regions A/S/M/G get a light edge on
  // their top-left side and a dark edge on their bottom-right side.
  const SHADE = { A: ['a', 'A', 'B'], S: ['s', 'S', 'd'], M: ['m', 'm', 'M'], G: ['g', 'g', 'G'] };
  function shade(grid) {
    if (grid.some(r => r.includes('o'))) return grid;
    const h = grid.length + 2, w = grid[0].length + 2;
    const at = (x, y) => (y >= 1 && y <= grid.length && x >= 1 && x <= grid[0].length) ? grid[y - 1][x - 1] : '.';
    const out = [];
    for (let y = 0; y < h; y++) {
      let row = '';
      for (let x = 0; x < w; x++) {
        const c = at(x, y);
        if (c === '.') {
          const n = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some(v => v !== '.');
          row += n ? 'o' : '.';
          continue;
        }
        const set = SHADE[c];
        if (!set) { row += c === 'D' ? 'd' : c === 'W' ? 'w' : c; continue; }
        const up = at(x, y - 1) !== c, left = at(x - 1, y) !== c;
        const down = at(x, y + 1) !== c, right = at(x + 1, y) !== c;
        if (up || left) row += set[0];
        else if (down || right) row += set[2];
        else row += set[1];
      }
      out.push(row);
    }
    return out;
  }

  function bake(grid, pal) {
    const h = grid.length, w = grid[0].length;
    const c = document.createElement('canvas');
    c.width = w * BAKE; c.height = h * BAKE;
    const x = c.getContext('2d');
    grid.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) {
        const col = pal[r[i]];
        if (col) { x.fillStyle = col; x.fillRect(i * BAKE, j * BAKE, BAKE, BAKE); }
      }
    });
    c.gridW = w; c.gridH = h;
    return c;
  }

  // A sprite with a 2-frame idle (the second frame lights the veins and the
  // crystal), sized so its width matches `size` logical pixels.
  // ── Vector → pixel: big bosses are composed from shapes at grid size, then
  // turned into the same outlined, top-left-lit pixel art as the creatures.
  // Shapes are drawn 8× larger and every cell takes the colour most of its
  // sub-pixels have, so edges never blend into a third colour.
  const KEY = { A: [255, 0, 0], S: [0, 255, 0], M: [0, 0, 255], W: [255, 255, 255], D: [255, 255, 0], G: [255, 0, 255] };
  const KEYCSS = { A: '#ff0000', S: '#00ff00', M: '#0000ff', W: '#ffffff', D: '#ffff00', G: '#ff00ff', K: '#000000' };
  function pixelize(gw, gh, draw) {
    const SS = 8;
    const c = document.createElement('canvas');
    c.width = gw * SS; c.height = gh * SS;
    const x = c.getContext('2d');
    x.scale(SS, SS);
    const api = {
      ctx: x,
      fill(col) { x.fillStyle = KEYCSS[col]; x.fill(); },
      ell(cx, cy, rx, ry, col) { x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); api.fill(col); },
      poly(pts, col) { x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.closePath(); api.fill(col); },
      // the same polygon on both sides of the vertical centre line
      mpoly(pts, col) { api.poly(pts, col); api.poly(pts.map(([px, py]) => [gw - px, py]), col); },
      mell(cx, cy, rx, ry, col) { api.ell(cx, cy, rx, ry, col); api.ell(gw - cx, cy, rx, ry, col); },
      rect(rx, ry, rw, rh, col) { x.fillStyle = KEYCSS[col]; x.fillRect(rx, ry, rw, rh); },
      line(x1, y1, x2, y2, wdt, col) { x.strokeStyle = KEYCSS[col]; x.lineWidth = wdt; x.lineCap = 'round'; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); }
    };
    draw(api, gw, gh);
    const data = x.getImageData(0, 0, c.width, c.height).data;
    const keys = Object.keys(KEY);
    const grid = [];
    for (let gy = 0; gy < gh; gy++) {
      let row = '';
      for (let gx = 0; gx < gw; gx++) {
        const votes = {};
        for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
          const i = ((gy * SS + sy) * c.width + gx * SS + sx) * 4;
          let k = '.';
          if (data[i + 3] >= 128) {
            const r = data[i], g = data[i + 1], b = data[i + 2];
            if (r + g + b < 60) k = '.'; // K = cut-out
            else {
              let best = 1e9;
              for (const kk of keys) { const v = KEY[kk]; const d = (v[0] - r) ** 2 + (v[1] - g) ** 2 + (v[2] - b) ** 2; if (d < best) { best = d; k = kk; } }
            }
          }
          votes[k] = (votes[k] || 0) + 1;
        }
        let win = '.', n = -1;
        for (const k in votes) if (votes[k] > n) { n = votes[k]; win = k; }
        row += win;
      }
      grid.push(row);
    }
    return grid;
  }

  // A boss sprite of exactly w × h logical pixels
  function bossSprite(w, h, gw, gh, accent, draw) {
    const grid = shade(pixelize(gw, gh, draw));
    const pal = palette(accent);
    const lit = Object.assign({}, pal, { m: mix(pal.m, '#ffffff', 0.45), M: mix(pal.M, '#c98a78', 0.6) });
    const f0 = bake(grid, pal), f1 = bake(grid, lit);
    for (const f of [f0, f1]) { f.logicalW = w; f.logicalH = h; }
    f0.frames = [f0, f1];
    f0.pixelArt = true;
    return f0;
  }

  // Current idle frame of a sprite (baked strips carry their own pace, `frameMs`; offset per entity)
  function frameOf(sprite, now, offset) {
    const f = sprite && sprite.frames;
    if (!f) return sprite;
    return f[Math.floor((now + (offset || 0)) / (sprite.frameMs || 260)) % f.length];
  }


  return { frameOf, bossSprite, pixelize, shade, bake, palette, mix };
})();
