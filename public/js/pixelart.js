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

  // Current idle frame of a sprite (frames alternate every ~260 ms, offset per entity)
  function frameOf(sprite, now, offset) {
    const f = sprite && sprite.frames;
    if (!f) return sprite;
    return f[Math.floor((now + (offset || 0)) / 260) % f.length];
  }

  return { install, frameOf, creature, rows, shade, bake, palette, mix, HALF };
})();

if (typeof EnemySprites !== 'undefined') PixelArt.install(EnemySprites);
