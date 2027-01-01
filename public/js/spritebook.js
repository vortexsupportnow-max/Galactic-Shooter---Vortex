// ===== SPRITE BOOK =====
// Every creature, ship, explosion and celestial body is a strip of pixel
// frames baked by art/bake_game.py (3D models rendered down to pixels, one sun
// from the upper left) and stored in sprites.js. This file unpacks the strips
// and hands them to the drawing code: 1 art pixel = 1 logical pixel, enlarged
// with hard edges so it stays sharp on the 2x scene.

const SpriteBook = (function () {
  const imgs = {};
  const waiting = [];
  let done = false;

  const ready = Promise.all(Object.keys(SPRITE_SHEETS).map(async name => {
    const im = new Image();
    im.src = SPRITE_SHEETS[name][3];
    try { await im.decode(); imgs[name] = im; } catch (e) { console.warn('[sprites]', name, e && e.message); }
  })).then(() => {
    done = true;
    document.documentElement.style.setProperty('--sections', `url(${SPRITE_SHEETS.sections[3]})`);   // icons of the bars (css .sec)
    waiting.splice(0).forEach(fn => fn()); });

  const whenReady = fn => (done ? fn() : waiting.push(fn));

  // frames of a strip as canvases, `zoom` times enlarged (painted once decoded)
  function sprite(name, frameMs = 95, zoom = 0) {
    const [w, h, n] = SPRITE_SHEETS[name];
    const z = zoom || (w * h > 9000 ? 2 : 4);
    const frames = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas');
      c.width = w * z; c.height = h * z;
      c.logicalW = w; c.logicalH = h; c.frameMs = frameMs;
      frames.push(c);
    }
    whenReady(() => frames.forEach((c, i) => {
      if (!imgs[name]) return;
      const x = c.getContext('2d');
      x.imageSmoothingEnabled = false;
      x.drawImage(imgs[name], i * w, 0, w, h, 0, 0, w * z, h * z);
    }));
    if (n > 1) frames[0].frames = frames;
    return frames[0];
  }

  // one frame straight from the strip, centred on (x, y)
  function draw(ctx, name, frame, x, y, scale = 1, soft = false) {
    const im = imgs[name];
    if (!im) return;
    const [w, h, n] = SPRITE_SHEETS[name];
    const f = ((Math.floor(frame) % n) + n) % n, sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = soft;      // soft: a big strip shown smaller than it is
    ctx.drawImage(im, f * w, 0, w, h, Math.round(x - w * scale / 2), Math.round(y - h * scale / 2), w * scale, h * scale);
    ctx.imageSmoothingEnabled = sm;
  }

  // a darkened copy of a whole strip (bodies far behind the action)
  const tints = new Map();
  function tinted(name, color) {
    const key = name + color;
    if (tints.has(key)) return tints.get(key);
    const im = imgs[name];
    if (!im) return null;
    const c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
    if (tints.size > 9) tints.delete(tints.keys().next().value);
    tints.set(key, c);
    return c;
  }

  // the star clouds (a strip of grey levels, both edges tile) between two colours
  function sky(base, top) {
    const key = 'sky' + base + top;
    if (tints.has(key)) return tints.get(key);
    const im = imgs.sky;
    if (!im) return null;
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = rgb(base), b = rgb(top);
    const c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${b.map((v, i) => Math.max(0, v - a[i]))})`; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'lighter'; x.fillStyle = base; x.fillRect(0, 0, c.width, c.height);
    if (tints.size > 9) tints.delete(tints.keys().next().value);
    tints.set(key, c);
    return c;
  }

  // ── Ships: the strips hold material + light level, painted with the skin ──
  // Eight tones per material, from the shadow to the glint. Skin colours are
  // pulled a little toward bone so a painted hull still looks like metal.
  const BONE = ['#16130f', '#37322b', '#5f584d', '#8d8475', '#b8ae9c', '#dbd2c1', '#f3ecdf', '#ffffff'];
  function mix(a, b, t) {
    const p = FX.hexToRgb(a), q = FX.hexToRgb(b);
    return '#' + ['r', 'g', 'b'].map(k => Math.round(p[k] + (q[k] - p[k]) * t).toString(16).padStart(2, '0')).join('');
  }
  function ramp(color) {
    if (!color || color === BONE[5]) return BONE;
    const c = mix(color, '#9a9184', 0.2);
    return [mix(c, '#07080b', 0.9), mix(c, '#07080b', 0.76), mix(c, '#07080b', 0.57), mix(c, '#07080b', 0.34), mix(c, '#07080b', 0.14), mix(c, '#fff6e2', 0.12), mix(c, '#fff6e2', 0.5), mix(c, '#ffffff', 0.85)];
  }
  const paintShip = (hull, colors, stripes) => paintStrip('ship_' + hull, colors, stripes);
  function paintStrip(name, colors, stripes, z = 4) {
    const [w, h, n] = SPRITE_SHEETS[name], im = imgs[name];
    const small = document.createElement('canvas');
    small.width = w * n; small.height = h;
    const x = small.getContext('2d', { willReadFrequently: true });
    const ramps = colors.map(c => ramp(c).map(FX.hexToRgb));
    const bands = (stripes || []).map(c => ramp(c).map(FX.hexToRgb));
    if (im) {
      x.drawImage(im, 0, 0);
      const d = x.getImageData(0, 0, small.width, h), px = d.data;
      for (let i = 0; i < px.length; i += 4) {
        if (!px[i + 3]) continue;
        const v = Math.round(px[i] / 3);
        if (!v) { px[i] = 6; px[i + 1] = 7; px[i + 2] = 10; continue; }
        const m = Math.min(2, (v - 1) >> 3);
        let r = ramps[m];
        if (bands.length && m === 0) {
          const sx = (i / 4) % w;
          r = bands[Math.max(0, Math.min(bands.length - 1, Math.floor((sx - 6) / (w - 12) * bands.length)))];
        }
        const c = r[(v - 1) & 7];
        px[i] = c.r; px[i + 1] = c.g; px[i + 2] = c.b;
      }
      x.putImageData(d, 0, 0);
    }
    const out = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas');
      c.width = w * z; c.height = h * z; c.logicalW = w; c.logicalH = h;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(small, i * w, 0, w, h, 0, 0, w * z, h * z);
      out.push(c);
    }
    return out;
  }

  // ── Hand the creatures to the game ──
  if (typeof EnemySprites !== 'undefined') {
    for (const t of ['basic', 'medium', 'heavy', 'shooter', 'weaver', 'splitter', 'fragment', 'dasher', 'kamikaze', 'sniper',
      'shielder', 'minelayer', 'flanker', 'mine', 'phantom', 'warden', 'pylon', 'carrier', 'drone', 'boss']) EnemySprites[t] = sprite(t);
    EnemySprites.wardenOrb = sprite('wardenOrb');
    EnemySprites.meteor = [0, 1, 2].map(i => sprite('meteor' + i));
  }
  // mega and cosmic bosses, unpacked the first time each one shows up
  function installBosses(target) {
    for (const key of ['hive', 'pod', 'levHead', 'levSeg', 'mirrorCore', 'hull', 'turret', 'clock', 'nebulox', 'voidTyrant',
      'starCrusher', 'chronosRex', 'sentinel', 'sentinelPlate']) {
      let cache = null;
      target[key] = () => cache || (cache = sprite(key, 100));
    }
  }

  return { ready, sprite, draw, tinted, sky, paintShip, paintStrip, installBosses, get loaded() { return done; } };
})();
