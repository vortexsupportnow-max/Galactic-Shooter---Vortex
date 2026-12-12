// ════════════════════════════════════════════════════════════════════════════
// PixelArt — "Fauna Selenita" sprites (graphics patch, Dec 2026)
//
// Every enemy is a creature of the Moon: a crystal body in its type's colour,
// a silver shell and the magenta veins of La Voce. Sprites are written as
// character grids (left half only, mirrored at load) and baked once into
// canvases at a large integer scale, so they stay crisp when the game scales
// them down. Each sprite keeps the logical size of the sprite it replaces,
// so hitboxes and balance do not change.
//
// Grid letters:
//   o outline   a/A/B type colour (light/mid/dark)   s/S/d silver (light/mid/dark)
//   m/M La Voce magenta (light/dark)   w white   g/G gold   . transparent
// ════════════════════════════════════════════════════════════════════════════

const PixelArt = (function () {
  const BAKE = 8; // backing pixels per grid pixel

  const BASE = {
    o: '#0c0a1f', D: '#1d1846', s: '#c9d3ff', S: '#7f88c9', d: '#464c8a',
    m: '#ff3fa4', M: '#8a1460', w: '#ffffff', g: '#f2c14e', G: '#9a6a1a'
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
      a: mix(accent, '#ffffff', 0.35), A: accent, B: mix(accent, '#0c0a1f', 0.5)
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
  function creature(half, accent, size, extra) {
    const grid = shade(rows(half));
    const pal = palette(accent, extra);
    const lit = Object.assign({}, pal, { m: mix(pal.m, '#ffffff', 0.45), a: mix(pal.a, '#ffffff', 0.35) });
    const f0 = bake(grid, pal), f1 = bake(grid, lit);
    // Fit the longer side into `size` so the sprite never outgrows its hitbox
    const gw = grid[0].length, gh = grid.length;
    const lw = gh > gw ? size * gw / gh : size, lh = gh > gw ? size : size * gh / gw;
    for (const f of [f0, f1]) { f.logicalW = lw; f.logicalH = lh; }
    f0.frames = [f0, f1];
    f0.pixelArt = true;
    return f0;
  }

  // Flat silhouettes: A type colour · S silver shell · M La Voce · W eye ·
  // D dark interior · G gold. Outline and light (from the top left, like the
  // planets) are added by shade(). A grid that already holds 'o' is final.
  const HALF = {
    basic: `
AA.......
AAAA.....
AAAAAA...
AAAAMAAA.
AAAAAAAA.
.AAAAAAAS
..AAAAASS
...AASSSS
..AAA.SSM
.AAAA.SSM
.AAA..SSS
......SWM
.......SS
......S..`,
    medium: `
.AA.......
AAAA......
AA.AA....S
A...AA.SSS
....AASSSS
.....SSAAS
...SSSAAMS
..SSSSSSSM
.AASSSSSSS
AA..SS.SSS
A...S...WM
.......SS.`,
    heavy: `
.....SSSSSS
...SSSSSSSS
..SSSAAAAAA
.SSSAAAAAAA
.SSAAADDAAA
SSSAADAADAA
SSSAAAAAAMA
SSSAAAAAAMM
SSSSAAAAAAM
.SSSSAAAAAA
.SSSSSSSSSS
..SS.SSSSSS
..S...SSWWS
.......SSMS
........SS.`,
    shooter: `
....SSSSS
..SSSSSSS
.SSSSSSSS
.SSSAAASS
SSSAAWAAS
SSSAAAAAS
SSSSAAASS
SMSSSSSSS
.MMSMSMSM
..A..A..D
..A..A.DW
.A..A..DA
.A...A.DA
..A..A..D`,
    weaver: `
AA.......
.AAA.....
..AAAA...
...AAAAS.
......SSW
.AAAA.SSM
AAAA..SSS
AA.....SA
.......SA
.......SM
.......SA
.......SA
........M`,
    splitter: `
....A....
...AAA..A
...AAA.AA
.A.AAA.AA
AAAAAAAAA
AAAMAAAAA
.AAAAAAMA
..AAAAAAA
...AAMMAW
..AAAAAMM
...AAAAAA
....AA.AA
.......A.`,
    fragment: `
...A
..AA
.AAW
.AAA
.AMA
..AA
...A`,
    dasher: `
..SS
.SSA
SSAA
SAAW
SAAM
.SAA
..SA
..SA
.SAA
SAAA
.SAM
..SA
..SA
...A
...M`,
    kamikaze: `
A.....
.A...A
..A.AA
...AAA
.AAAAA
AAAAAW
.AAAMM
..AAMA
...AAA
....AA
.....A`,
    sniper: `
AA.....
.AAA...
..AAAA.
...AAAS
....SSS
...SSSW
...SSSM
....SSS
.....SS
......S
......S
......A
......A
......W`,
    shielder: `
....SSSSSS
..SSSSSSSS
.SSAASSAAS
SSAAAAAAAS
SSAAMAAAAS
SSAAAAAAMS
.SSSSSSSSS
.SSSSSSSSW
SSSSSSSSSM
SAAAAAAAAA
SAAAAAAAAA
.SAAAAAAAA
..SSSSSSSS`,
    minelayer: `
...SSSSS...
..SSAAAASS.
.SSAAAAAASS
SSAAAMAAAAS
SAAAAAAAAAS
SAAMAAAAAMS
.SAAAAAAAAS
..SSSSSSSSS
.AA..SSSSWS
AAAA..SSMSS
AAAA...SS.S
.AA........`,
    flanker: `
A........
AA.......
.AAA.....
..AAAA...
...AAAAA.
....AAAAS
.....AASW
....AAASM
...AA..SS
..AA....S
.AA......
A........`,
    mine: `
.A..
..AA
AAAM
.AMW
.AMM
AAAM
..AA
.A..`,
    meteor: `
....SSSSSS
..SSSSSSSS
.SSSSSSSSS
.SSSAASSSS
SSSAAAASSS
SSSSAWASSS
SSSSSAASSS
SSSDSSSSSS
SSDDDSSSAA
.SSDSSSSAA
.SSSSSSSSS
..SSSSSSSS
....SSSSSS`,
    phantom: `
SS.......
SSSS.....
SSSSSS...
.SSSSSSS.
..SSSSSSS
...SSSSSW
...SSSSSM
..SSSSSSS
.SSSS.SSS
SSSS..SSS
SS.....SS
........S`,
    warden: `
....AAAAA
..AAAAAAA
.AAADDDDD
.AADSSSSS
AAADSSSSS
AAADSSSWW
AAADSSSMM
AAADSSSSS
.AADSSSSS
.AAADDDDD
..AAAAAAA
....AAAAA
......A.A`,
    wardenOrb: `
.AA
AAA
AAW
AAA
.AA`,
    pylon: `
....A
...AA
...AW
..AAA
..AAA
..AAM
..AAM
..AAA
..AAA
..AAA
.SSSS
.SDDD
SSSSS`,
    carrier: `
.......SSSSSSS
.....SSSSSSSSS
...SSSSSSSSSSS
..SSSSAAAAAAAA
.SSSSAAAAAAAAA
.SSSAAAADDDDDD
SSSSAAADDWDDDD
SSSSAAADDDDMMD
SSSSAAAADDDDDD
.SSSSAAAAAAAAA
.SMSSSSSSSSSSS
..MMSMSSMSSMSS
...A..A..A...A
...A..A..A...A
..A..A..A...A.
...A..A..A...A`,
    drone: `
.AA
AAA
AAW
AAM
.AA
..A
..A`,
    boss: `
......................og
.....................ogg
....................oaAg
..oo...............oaaAo
.oAAoo............oaAao.
oAaaaAoo.........oaAaoo.
oAaaaaAAoo......oAaao.os
.oAaaaaaAAoo...oAaao.oss
.oAaawaaaaaAoo.oAao.osss
..oAaaaaaaaaAAooao.ossss
..oAaaaaaaaaaaaAoo.osssm
...oAaaaaamaaaaaAooossmM
...oAaaaamMmaaaaaAossmMw
....oAaaamMmaaaaaaosmMww
....oAaaaamaaaaaaaossmMw
.....oAaaaaaaaaaaaAossmM
.....oAAaaaaaaaaaAAoossm
......ooAAaaaaaAAoo.osss
........ooAAAAAoo..ossss
..........ooooo...osssss
.................osssMsss
................osssMmMss
................ossssMsss
................oAaoosss
...............oAao.ossS
...............oao..osSS
...............oo....oSs
.....................oS.
......................o.`
  };

  // Type colours stay the ones players already know
  const ACCENT = {
    basic: '#ff4d6d', medium: '#c77dff', heavy: '#ff9a3c', shooter: '#3fe0c8', weaver: '#8dff5a',
    splitter: '#4fe08a', fragment: '#4fe08a', dasher: '#ff8a3c', kamikaze: '#ff4040', sniper: '#5aa8ff',
    shielder: '#9fb4ff', minelayer: '#ffd23f', flanker: '#ff6ad5', mine: '#9aa0c0', phantom: '#b66bff',
    warden: '#f2c14e', wardenOrb: '#ffe27a', pylon: '#ff5a5a', carrier: '#4fe0b0', drone: '#7effa0',
    boss: '#7ef0ff'
  };

  function sizeOf(old, fallback) { return (old && old.logicalW) || fallback; }

  // Replace the procedural enemy sprites with the creatures above
  function install(target) {
    for (const type of Object.keys(HALF)) {
      if (type === 'meteor') continue;
      const old = target[type];
      target[type] = creature(HALF[type], ACCENT[type], sizeOf(old, 24));
    }
    const mSize = sizeOf(target.meteor && target.meteor[0], 40);
    target.meteor = ['#7ef0ff', '#ff3fa4', '#f2c14e'].map(c => creature(HALF.meteor, c, mSize));
  }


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
    const lit = Object.assign({}, pal, { m: mix(pal.m, '#ffffff', 0.45), M: mix(pal.M, '#ff3fa4', 0.6) });
    const f0 = bake(grid, pal), f1 = bake(grid, lit);
    for (const f of [f0, f1]) { f.logicalW = w; f.logicalH = h; }
    f0.frames = [f0, f1];
    f0.pixelArt = true;
    return f0;
  }

  const BOSS = {
    // Regina Falena: crystal wings, silver thorax, crown, La Voce's heart
    hive: () => bossSprite(120, 100, 40, 33, '#ffb347', (p) => {
      p.mpoly([[19, 12], [4, 1], [0, 6], [2, 15], [12, 18]], 'A');
      p.mpoly([[18, 18], [6, 20], [4, 28], [12, 30], [18, 24]], 'A');
      p.mell(9, 8, 3, 3, 'D'); p.mell(9, 8, 1.4, 1.4, 'M'); p.mell(10, 25, 1.6, 1.6, 'M');
      p.ell(20, 16, 5, 9, 'S'); p.ell(20, 26, 3.6, 5, 'S');
      p.rect(17, 24, 6, 0.8, 'D'); p.rect(17, 27, 6, 0.8, 'D');
      p.ell(20, 31, 3, 2.2, 'S'); p.mell(18.6, 31, 0.9, 0.9, 'W');
      p.poly([[17, 8], [18, 3], [19, 8]], 'G'); p.poly([[19, 7], [20, 1], [21, 7]], 'G'); p.poly([[21, 8], [22, 3], [23, 8]], 'G');
      p.ell(20, 15, 2.6, 2.6, 'M'); p.rect(19.5, 14, 1, 1, 'W');
    }),
    // Gemelli di quarzo: armoured pods with one eye
    pod: () => bossSprite(56, 56, 19, 19, '#5ad7ff', (p) => {
      p.mpoly([[4, 5], [0, 1], [1, 9]], 'A');
      p.ell(9.5, 9.5, 7.6, 8.2, 'S');
      p.ell(9.5, 10, 5, 5, 'A');
      p.ell(9.5, 10.5, 2.4, 2.4, 'D'); p.rect(9, 10, 1, 1, 'W');
      p.rect(9, 2, 1, 2, 'M');
    }),
    // Leviatano di cristallo: head and plated segments
    levHead: () => bossSprite(54, 54, 18, 18, '#3fe0c8', (p) => {
      p.mpoly([[9, 0], [3, 2], [1, 8], [3, 14], [7, 17], [9, 17]], 'S');
      p.mpoly([[9, 1], [6, 3], [9, 8]], 'A');
      p.mpoly([[4, 12], [1, 18], [7, 15]], 'A');
      p.mell(5.8, 9, 1.6, 1.6, 'W'); p.mell(5.8, 9.3, 0.8, 0.8, 'M');
      p.rect(7, 14, 4, 1, 'D');
    }),
    levSeg: () => bossSprite(38, 38, 13, 13, '#3fe0c8', (p) => {
      p.mpoly([[0, 6.5], [3, 4.5], [3, 8.5]], 'A');
      p.poly([[6.5, 0], [4.8, 3], [8.2, 3]], 'A');
      p.ell(6.5, 6.8, 5.6, 5.2, 'S');
      p.ell(6.5, 6.4, 3.6, 3.2, 'A');
      p.rect(6, 6, 1, 1, 'M');
    }),
    // Nucleo specchio: a faceted crystal that watches
    mirrorCore: () => bossSprite(72, 72, 24, 24, '#d9b8ff', (p) => {
      p.poly([[12, 0], [24, 12], [12, 24], [0, 12]], 'A');
      p.poly([[12, 4], [20, 12], [12, 20], [4, 12]], 'S');
      p.line(12, 4, 12, 20, 0.6, 'D'); p.line(4, 12, 20, 12, 0.6, 'D');
      p.ell(12, 12, 3.4, 3.4, 'D'); p.ell(12, 12, 2, 2, 'M'); p.rect(11.5, 11, 1, 1, 'W');
    }),
    // Balena di regolite: the siege beast that carries the turrets
    hull: () => bossSprite(310, 110, 103, 37, '#7ef0ff', (p, gw) => {
      p.mpoly([[4, 14], [0, 5], [11, 10]], 'A');
      p.ell(51.5, 20, 49, 14, 'S');
      p.ell(51.5, 15, 42, 8, 'D');
      // crystal spires growing out of the dark back
      const spires = [[12, 6], [20, 9], [28, 5], [36, 10], [44, 7], [51.5, 12]];
      for (const [x, hgt] of spires) {
        p.poly([[x - 3, 16], [x, 16 - hgt], [x + 3, 16]], 'A');
        if (x !== 51.5) p.poly([[gw - x - 3, 16], [gw - x, 16 - hgt], [gw - x + 3, 16]], 'A');
      }
      p.poly([[48, 4], [51.5, -1], [55, 4], [51.5, 14]], 'W');
      for (let x = 10; x <= 46; x += 6) p.line(x, 26, x + 3, 32, 1, 'D');
      for (let x = 10; x <= 46; x += 6) p.line(gw - x, 26, gw - x - 3, 32, 1, 'D');
      p.poly([[40, 25], [63, 25], [58, 33], [45, 33]], 'D');
      for (let x = 43; x <= 59; x += 4) p.poly([[x, 25], [x + 1, 28.5], [x + 2, 25]], 'W');
      p.mell(31, 22, 3.2, 2.2, 'W'); p.mell(31, 22.3, 1.3, 1.3, 'M');
      p.line(13, 20, 26, 23.5, 0.9, 'M'); p.line(gw - 13, 20, gw - 26, 23.5, 0.9, 'M');
      p.line(36, 17, 44, 20, 0.8, 'M'); p.line(gw - 36, 17, gw - 44, 20, 0.8, 'M');
    }),
    turret: () => bossSprite(34, 34, 12, 12, '#ff3fa4', (p) => {
      p.rect(5, 6, 2, 6, 'A');
      p.ell(6, 5.5, 5, 4.6, 'S');
      p.ell(6, 5.5, 2, 2, 'M'); p.rect(5.5, 5, 1, 1, 'W');
    }),
    // Orologio di cristallo (festive): gold ring, crystal at twelve
    clock: () => bossSprite(112, 112, 37, 37, '#7ef0ff', (p) => {
      p.ell(18.5, 18.5, 18, 18, 'G');
      p.ell(18.5, 18.5, 15, 15, 'D');
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; p.ell(18.5 + Math.cos(a) * 12.5, 18.5 + Math.sin(a) * 12.5, i % 3 ? 0.7 : 1.3, i % 3 ? 0.7 : 1.3, i % 3 ? 'S' : 'W'); }
      p.poly([[18.5, -0.5], [15.5, 3.5], [18.5, 6], [21.5, 3.5]], 'A');
      for (const a of [0, Math.PI / 2, Math.PI]) p.ell(18.5 + Math.cos(a) * 17.2, 18.5 + Math.sin(a) * 17.2, 1.6, 1.6, 'M');
    }),
    // Medusa nebulosa (the live tentacles are drawn on top by the boss)
    nebulox: () => bossSprite(96, 96, 32, 32, '#c77dff', (p) => {
      for (let i = 0; i < 7; i++) { const x = 6 + i * 3.3; p.line(x, 18, x + (i % 2 ? 1.5 : -1.5), 30, 1.2, i % 3 ? 'A' : 'M'); }
      p.ell(16, 13, 14, 11, 'A');
      p.rect(2, 14, 28, 6, 'K');
      for (let i = 0; i < 7; i++) p.ell(4 + i * 4, 15, 2.2, 1.6, 'A');
      p.ell(16, 10, 8, 5.5, 'S');
      p.ell(16, 10.5, 3, 3, 'M'); p.rect(15.5, 9.5, 1, 1, 'W');
    }),
    // Tiranno del vuoto: a dark star with one eye
    voidTyrant: () => bossSprite(96, 96, 32, 32, '#6a5aff', (p) => {
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, b = a + 0.32, c = a - 0.32;
        p.poly([[16 + Math.cos(a) * 16, 16 + Math.sin(a) * 16], [16 + Math.cos(b) * 9, 16 + Math.sin(b) * 9], [16 + Math.cos(c) * 9, 16 + Math.sin(c) * 9]], 'A'); }
      p.ell(16, 16, 10.5, 10.5, 'S');
      p.ell(16, 16, 8.5, 8.5, 'D');
      p.ell(16, 16, 4.2, 4.2, 'M'); p.ell(16, 16, 1.6, 1.6, 'W');
    }),
    // Frantumastelle: five clawed arms around a silver body
    starCrusher: () => bossSprite(100, 100, 34, 34, '#ff9a3c', (p) => {
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 - Math.PI / 2, n = a + Math.PI / 2;
        const tx = 17 + Math.cos(a) * 14, ty = 17 + Math.sin(a) * 14;
        p.poly([[17 + Math.cos(n) * 4, 17 + Math.sin(n) * 4], [tx, ty], [17 - Math.cos(n) * 4, 17 - Math.sin(n) * 4]], 'A');
        p.ell(tx, ty, 3, 3, 'S');
        p.ell(tx + Math.cos(a) * 1.5, ty + Math.sin(a) * 1.5, 1.2, 1.2, 'K'); }
      p.ell(17, 17, 8, 8, 'S');
      p.ell(17, 17, 3.2, 3.2, 'M'); p.rect(16.5, 16, 1, 1, 'W');
    }),
    // Crono-nautilo: a spiral shell, one eye in the opening
    chronosRex: () => bossSprite(100, 100, 34, 34, '#3fe0c8', (p) => {
      p.ell(17, 17, 16, 16, 'S');
      // nautilus chambers: a spiral of shrinking shell rings
      let r = 14.5, a = -0.4;
      for (let i = 0; i < 9; i++) { const cx = 17 + Math.cos(a) * r * 0.55, cy = 17 + Math.sin(a) * r * 0.55; p.ell(cx, cy, r * 0.48, r * 0.48, i % 2 ? 'S' : 'A'); a += 0.75; r *= 0.82; }
      let rr = 15.5, b = 0, px = 17 + rr, py = 17;
      for (let i = 0; i < 46; i++) { b += 0.3; rr *= 0.95; const nx = 17 + Math.cos(b) * rr, ny = 17 + Math.sin(b) * rr; p.line(px, py, nx, ny, 1.3, 'D'); px = nx; py = ny; }
      p.ell(17, 17, 2.2, 2.2, 'M');
      p.ell(25, 26, 5.5, 4.8, 'A');
      p.ell(25, 26.5, 2.3, 2.3, 'M'); p.rect(24.5, 25.5, 1, 1, 'W');
    }),
    // Sentinella astrale: a shelled eye (its plates orbit separately)
    sentinel: () => bossSprite(96, 96, 32, 32, '#5aa8ff', (p) => {
      p.ell(16, 16, 14, 14, 'S');
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; p.ell(16 + Math.cos(a) * 9.5, 16 + Math.sin(a) * 9.5, 3, 3, 'A'); }
      p.ell(16, 16, 6, 6, 'D'); p.ell(16, 16, 3.6, 3.6, 'A'); p.ell(16, 16, 1.6, 1.6, 'W');
    }),
    sentinelPlate: () => bossSprite(28, 14, 10, 5, '#5aa8ff', (p) => {
      p.poly([[0, 0], [10, 0], [8, 5], [2, 5]], 'S');
      p.poly([[2, 1], [8, 1], [7, 4], [3, 4]], 'A');
    })
  };

  function installBosses(target) {
    for (const key of Object.keys(BOSS)) {
      let cache = null;
      target[key] = () => cache || (cache = BOSS[key]());
    }
  }

  // Current idle frame of a sprite (frames alternate every ~260 ms, offset per entity)
  function frameOf(sprite, now, offset) {
    const f = sprite && sprite.frames;
    if (!f) return sprite;
    return f[Math.floor((now + (offset || 0)) / 260) % f.length];
  }


  // ── Backdrop: pixel moons and floating crystal shards (SpaceBackground) ──
  // Baked with a palette pushed toward the night so they stay behind the
  // creatures. Built once, on first use.
  let BACK = null;
  function dimSprite(w, h, gw, gh, accent, dim, draw) {
    const grid = shade(pixelize(gw, gh, draw));
    const pal = palette(accent), out = {};
    for (const k in pal) out[k] = k === 'o' ? pal[k] : mix(pal[k], '#0c0a1f', dim);
    const c = bake(grid, out);
    c.logicalW = w; c.logicalH = h;
    return c;
  }
  function backdrop() {
    if (BACK) return BACK;
    const crater = (p, list) => list.forEach(([x, y, r]) => { p.ell(x, y, r, r, 'D'); });
    BACK = {
      moons: [
        // big crescent: a full disc with a cut-out bite
        dimSprite(170, 170, 34, 34, '#7ef0ff', 0.35, (p) => {
          p.ell(17, 17, 16, 16, 'S');
          crater(p, [[9, 12, 2.2], [13, 24, 3], [6, 20, 1.4], [11, 6, 1.6]]);
          p.ell(25, 14, 15, 16.5, 'K');
          p.poly([[4, 16], [2, 13], [5, 14]], 'A');
        }),
        dimSprite(80, 80, 20, 20, '#ff3fa4', 0.4, (p) => {
          p.ell(10, 10, 9.4, 9.4, 'S');
          crater(p, [[6, 7, 2], [13, 12, 2.6], [8, 14, 1.3]]);
          p.line(4, 12, 9, 10, 0.7, 'M');
        }),
        dimSprite(56, 56, 14, 14, '#f2c14e', 0.45, (p) => {
          p.ell(7, 7, 6.4, 6.4, 'S');
          crater(p, [[5, 5, 1.5], [9, 9, 1.8]]);
        })
      ],
      shards: ['#7ef0ff', '#c77dff', '#ff3fa4'].map((acc, i) =>
        dimSprite(34 + i * 6, 40 + i * 6, 11, 13, acc, 0.35, (p) => {
          p.poly([[5.5, 0], [9, 5], [7.5, 12.5], [3.5, 12.5], [2, 5]], 'A');
          p.poly([[2, 7], [0, 4], [1, 10]], 'A');
          p.line(5.5, 2, 5.5, 11, 0.8, 'M');
        }))
    };
    return BACK;
  }

  return { backdrop, install, installBosses, pixelize, bossSprite, frameOf, creature, rows, shade, bake, palette, mix, HALF };
})();

if (typeof EnemySprites !== 'undefined') PixelArt.install(EnemySprites);
