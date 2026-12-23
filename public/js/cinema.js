// ===== CINEMA: the campaign's film scenes =====
// A scene is a list of shots drawn on one canvas by a clock, with a narrator
// (one recording per language, public/cinema/<scene>_<lang>.mp3), subtitles and
// a score made here with Web Audio. The sets are pixel paintings baked by
// art/cinema.py and packed by art/pack_cinema.py; they load only when a scene
// plays. With no sound, or if the voice does not arrive, the scene runs the same
// on its subtitles. Every scene can be skipped.

const CINEMA_FILM_H = 270;         // art pixels from top to bottom, whatever the screen
const CINEMA_SETS = { selene: [560, 190], rift: [260, 150], hall: [520, 270], visor: [520, 270], glass: [520, 270], away: [520, 270] };

const Cinema = (function () {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const ease = k => k * k * (3 - 2 * k);
  const out3 = k => 1 - Math.pow(1 - k, 3);
  const lerp = (a, b, k) => a + (b - a) * k;
  const calm = () => (typeof gameSettings !== 'undefined' && gameSettings.lowfx) || matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Files ──
  const imgs = {}, voices = {};
  // the one-file sandbox carries them inside the page (window.CINEMA_FILES)
  const fileUrl = name => (window.CINEMA_FILES && window.CINEMA_FILES[name]) || `/cinema/${name}`;
  async function loadImage(name) {
    if (imgs[name]) return;
    const im = new Image();
    im.src = fileUrl(name + '.png');
    await im.decode();
    imgs[name] = im;
  }
  async function loadVoice(name) {
    if (voices[name] || !audioCtx) return;
    const url = fileUrl(name + '.mp3');
    let data;
    if (url.startsWith('data:')) data = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), c => c.charCodeAt(0)).buffer;
    else {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      data = await res.arrayBuffer();
    }
    voices[name] = await audioCtx.decodeAudioData(data);
  }

  // ── Drawing: positions are rounded to screen pixels, so slow moves stay smooth ──
  let ctx = null, W = 480, K = 2;
  const H = CINEMA_FILM_H;
  const snap = v => Math.round(v * K) / K;
  function put(name, frame, x, y, o = {}) {
    const im = imgs[name], [w, h] = CINEMA_SETS[name], s = o.scale || 1, [a, b, c, d] = o.part || [0, 0, w, h];
    ctx.globalAlpha = o.alpha ?? 1;
    ctx.drawImage(im, a, frame * h + b, c, d, snap(x + a * s), snap(y + b * s), snap(c * s), snap(d * s));
    ctx.globalAlpha = 1;
  }
  function fill(color, alpha = 1, x = 0, y = 0, w = W, h = H) {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(snap(x), snap(y), snap(w), snap(h)); ctx.globalAlpha = 1;
  }
  const STARS = Array.from({ length: 260 }, (_, i) => [(i * 7919 % 9973) / 9973, (i * 6007 % 9949) / 9949, i % 11 === 0 ? 2 : i % 3 === 0 ? 1 : 0, i]);
  const STAR_COLORS = ['#4b6596', '#8ea9cf', '#f3ecdf'];
  function sky(base, top, dx, dy) {
    const im = SpriteBook.sky(base, top);
    fill(base);
    if (!im) return;
    const x = -((dx % im.width) + im.width) % im.width, y = -((dy % im.height) + im.height) % im.height;
    for (let a = x; a < W; a += im.width) for (let b = y; b < H; b += im.height) ctx.drawImage(im, snap(a), snap(b));
  }
  // `lit` 0..1 puts the stars out one after the other; `streak` draws them out with speed
  function stars(t, dx, dy, lit = 1, streak = 0) {
    for (const [a, b, c, i] of STARS) {
      if ((i * 37 % 100) / 100 >= lit) continue;
      const x = ((a * 640 - dx) % 640 + 640) % 640 - 40, y = ((b * 330 - dy) % 330 + 330) % 330 - 20;
      const tw = c === 2 && !calm() ? 0.65 + 0.35 * Math.sin(t * 2.2 + i) : 1;
      fill(STAR_COLORS[c], tw, x, y, 1, 1 + streak * (0.5 + c * 0.5));
    }
  }
  // soft light in steps, on the art grid
  function lamp(x, y, r, color, alpha) {
    for (let i = 3; i >= 1; i--) {
      ctx.globalAlpha = alpha / 3; ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(snap(x), snap(y), r * i / 3, r * i / 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function label(text, x, y, px, color, alpha = 1, align = 'center') {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.font = `800 ${px}px "Sofia Sans Extra Condensed", Impact, sans-serif`;
    ctx.fillText(text, snap(x), snap(y));
    ctx.globalAlpha = 1;
  }

  // ── Score: everything is written on the clock at once, into one bus that can be cut ──
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  function Score(ac, bus, wet, zero, from) {
    const when = t => zero + t;
    const skip = (t, d) => t + d < from + 0.05;
    function env(node, t, d, vol, attack, release, verb) {
      const g = ac.createGain(), a = Math.max(when(t), ac.currentTime), end = when(t + d);
      g.gain.setValueAtTime(0.0001, a);
      g.gain.linearRampToValueAtTime(vol, Math.min(a + attack, end - 0.02));
      g.gain.setValueAtTime(vol, Math.max(a + attack, end - release));
      g.gain.linearRampToValueAtTime(0.0001, end);
      node.connect(g); g.connect(bus);
      if (verb) { const s = ac.createGain(); s.gain.value = verb; g.connect(s); s.connect(wet); }
      return a;
    }
    function tone(t, d, f, o = {}) {
      if (skip(t, d)) return;
      const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp || 1400; fl.Q.value = 0.6;
      const oscs = (o.spread ? [-o.spread, o.spread] : [0]).map(c => { const s = ac.createOscillator(); s.type = o.type || 'triangle'; s.detune.value = c; s.connect(fl); return s; });
      const a = env(fl, t, d, o.vol || 0.05, o.attack ?? 0.02, o.release ?? d * 0.7, o.verb ?? 0.5);
      if (o.lpTo) { fl.frequency.setValueAtTime(o.lp || 1400, a); fl.frequency.linearRampToValueAtTime(o.lpTo, when(t + d * (o.sweep || 1))); }
      for (const s of oscs) {
        s.frequency.setValueAtTime(f, a);
        if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, when(t + (o.glide || d)));
        s.start(a); s.stop(when(t + d) + 0.05);
      }
    }
    function air(t, d, f, o = {}) {
      if (skip(t, d)) return;
      const s = ac.createBufferSource(); s.buffer = AUDIO.noise; s.loop = true;
      const fl = ac.createBiquadFilter(); fl.type = o.type || 'lowpass'; fl.frequency.value = f; fl.Q.value = o.q || 0.7; s.connect(fl);
      const a = env(fl, t, d, o.vol || 0.05, o.attack ?? 0.01, o.release ?? d * 0.7, o.verb ?? 0.3);
      if (o.to) { fl.frequency.setValueAtTime(f, a); fl.frequency.exponentialRampToValueAtTime(o.to, when(t + d)); }
      s.start(a, (t * 0.37) % 0.9); s.stop(when(t + d) + 0.05);
    }
    return {
      tone, air,
      note: (t, n, vol = 0.06, d = 2.6) => { tone(t, d, hz(n), { vol, attack: 0.008, release: d - 0.05, lp: 2600, lpTo: 500, verb: 0.9 }); tone(t, d * 0.5, hz(n + 12), { type: 'sine', vol: vol * 0.35, attack: 0.004, release: d * 0.48, verb: 0.8 }); },
      pad: (t, d, notes, vol = 0.03, o = {}) => notes.forEach(n => tone(t, d, hz(n), { type: 'sawtooth', spread: 7, vol, attack: d * 0.35, release: d * 0.4, lp: 380, lpTo: o.bright || 700, sweep: 0.6, verb: 0.7 })),
      boom: (t, vol = 0.4) => { tone(t, 1.9, 74, { type: 'sine', to: 31, glide: 0.7, vol, attack: 0.006, release: 1.8, verb: 0.5 }); air(t, 0.9, 420, { to: 60, vol: vol * 0.35 }); },
      beat: (t, vol = 0.3) => { tone(t, 0.28, 62, { type: 'sine', to: 38, vol, attack: 0.012, release: 0.24, verb: 0.1 }); tone(t + 0.24, 0.24, 54, { type: 'sine', to: 34, vol: vol * 0.7, attack: 0.012, release: 0.2, verb: 0.1 }); },
      switch: (t, vol = 0.12) => { air(t, 0.05, 2400, { type: 'bandpass', q: 3, vol, release: 0.04, verb: 0.9 }); tone(t, 0.14, 150, { type: 'square', to: 70, vol: vol * 0.5, attack: 0.002, release: 0.12, lp: 900, verb: 0.9 }); }
    };
  }

  // ── Chapter 1, opening ──────────────────────────────────────────────────────
  // Selene lights up · something answers · the ships that left · you · the last ship · title
  const SQUAD = [                          // callsign, place in the V (art pixels), hull; Alba leads
    { name: 'ALBA', x: 0, y: 0, off: 25.0, v: { hull: 'arrow', primary: '#f3ecdf', secondary: '#c98a2b', accent: '#ffffff', cockpit: '#bfe9ff', engine: '#7fe0d2' } },
    { name: 'SPARVIERO', x: -46, y: 34, off: 23.4, v: { hull: 'dart', primary: '#a9c0d8', secondary: '#35548c', accent: '#f3ecdf', cockpit: '#bfe9ff', engine: '#7fe0d2' } },
    { name: 'MIRA', x: 46, y: 34, off: 24.2, v: { hull: 'interceptor', primary: '#ffcf57', secondary: '#7a5a2a', accent: '#f3ecdf', cockpit: '#bfe9ff', engine: '#7fe0d2' } },
    { name: 'ORSO', x: -88, y: 72, off: 22.7, v: { hull: 'fortress', primary: '#8fb39a', secondary: '#2f5a5a', accent: '#f3ecdf', cockpit: '#bfe9ff', engine: '#7fe0d2' } },
    { name: 'LANTERNA', x: 88, y: 72, off: 22.0, v: { hull: 'manta', primary: '#a596f2', secondary: '#4a3f8c', accent: '#f3ecdf', cockpit: '#bfe9ff', engine: '#7fe0d2' } }
  ];
  const AWAY = [[157, 138, 343, 185], [158, 121, 343, 168], [169, 111, 339, 154], [193, 105, 330, 141], [220, 101, 321, 128], [243, 95, 313, 114], [261, 88, 307, 100], [272, 83, 303, 89]];
  const WAKE = [[242, 84, 118, 3.6], [90, 118, 60, 4.7], [208, 108, 90, 4.35], [322, 40, 60, 5.0], [470, 100, 130, 5.4]];       // where the lights of Selene come on: x, y, reach, second

  function selene(t, x, y) {
    const flick = t < 2.62 ? 0 : t < 2.72 ? 1 : t < 2.86 ? 0 : 1;
    put('selene', flick && !(calm() && t < 2.86) ? 1 : 0, x, y);
    ctx.save(); ctx.beginPath();
    for (const [a, b, r, at] of WAKE) {
      const k = out3(span(t, at, at + 0.5)) * r;
      if (k > 0) { ctx.moveTo(x + a + k, y + b); ctx.arc(x + a, y + b, k, 0, 7); }
    }
    ctx.clip();
    if (t < 5.9) put('selene', 2, x, y);
    ctx.restore();
    if (t >= 5.9) put('selene', 2, x, y);
  }
  // the wound opens from a line of light
  function rift(t, cx, cy, open, scale = 1, alpha = 1) {
    if (open <= 0) return;
    const [w, h] = CINEMA_SETS.rift, k = out3(open);
    ctx.save();
    ctx.translate(snap(cx), snap(cy)); ctx.rotate(-0.24);
    ctx.beginPath(); ctx.ellipse(0, 0, w * 0.62 * scale * k, h * 0.8 * scale * Math.pow(k, 2.6) + 1, 0, 0, 7);
    ctx.rotate(0.24); ctx.translate(-snap(cx), -snap(cy)); ctx.clip();
    put('rift', Math.floor(t * 9) % 12, cx - w * scale / 2, cy - h * scale / 2, { scale, alpha });
    ctx.restore();
  }

  const OPENING = {
    name: 'c1_open', length: 42.4, sets: ['selene', 'rift', 'hall', 'visor', 'glass', 'away'],
    // [from, to, text]; times per language follow the recordings (art/narrator.py)
    lines: {
      it: [[2.2, 7.4], [9.4, 14.2], [16.9, 20.15], [20.2, 24.9], [26.5, 29.4], [30.1, 35.2]],
      en: [[2.2, 7.4], [9.4, 14.2], [16.9, 19.95], [20.0, 24.4], [26.5, 29.4], [30.1, 35.2]]
    },
    text: [
      'Hanno acceso la prima luce sulla Luna per non sentirsi soli.',
      'Poi, una notte, qualcosa ha risposto.',
      'Ricordo ogni nave che è partita da Selene.',
      'Ricordo i nomi, le voci, il rumore dei motori.',
      'E ricordo te.',
      'L\'ultima nave rimasta. Quella che non doveva partire.'
    ],
    shots: [
      { to: 16.6, draw(t) {                // the base at night, then the look goes up
        const tilt = ease(span(t, 9.0, 12.2)), wide = clamp((W - 200) / 280);
        const cam = lerp(lerp(178, 262, wide), lerp(262, 292, wide), ease(span(t, 0, 9.2)));      // what is in the middle of the picture
        const x = W / 2 - cam, y = H - 190 + tilt * 88, dark = ease(span(t, 10.6, 12.6));
        sky('#0a1434', '#24407c', cam * 0.2, 260 - tilt * 60);
        stars(t, cam * 0.15, -tilt * 60, 1 - dark * 0.96);
        SpriteBook.draw(ctx, 'earth', 0, W / 2 + lerp(62, 150, wide) - cam * 0.05 + tilt * 34, 62 + tilt * 74);
        fill('#080d26', dark * 0.62);
        const shake = calm() ? 0 : span(t, 11.6, 11.8) * (1 - span(t, 11.8, 13.2)) * 2;
        const sx = Math.round(Math.sin(t * 61)) * shake, open = span(t, 11.55, 13.4);
        rift(t, W / 2 + sx - 10, 90, open);
        if (t > 11.5 && t < 12.3) fill('#efe6ff', (1 - span(t, 11.55, 12.3)) * (calm() ? 0.15 : 0.5));
        const out = t > 13.3;              // the lights of the base give up
        if (!out) selene(t, x + sx, y); else { put('selene', t < 13.42 || (t > 13.6 && t < 13.7 && !calm()) ? 2 : 0, x + sx, y); fill('#6a4ad0', 0.16 * open, 0, y + 126, W, 80); }
        fill('#04060f', 1 - ease(span(t, 0.2, 2.0)));
      } },
      { to: 26.2, draw(t) {                // the ones who left
        const k = t - 16.6, go = 1 - ease(span(t, 21.8, 25.6)) * 0.86;
        const run = k * 46 - Math.pow(Math.max(0, t - 21.8), 2) * 3;
        sky('#0a1030', '#33307a', 200, 120 - run * 0.4);
        stars(t, 0, -run, 1, calm() ? 0 : go * 4);
        const tight = W < 300 ? 0.82 : 1.25, cx = W / 2, cy = 142 + (1 - out3(span(t, 16.6, 19))) * 170;
        rift(t, cx, 34, 1, lerp(0.5, 0.8, span(t, 16.6, 26)), 0.9);
        for (const s of [...SQUAD].reverse()) {
          const dead = Math.max(0, t - s.off), x = cx + s.x * tight + Math.sin(t * 0.9 + s.x) * 1.5, y = cy + s.y * (W < 300 ? 1.05 : 0.95) - 18 + dead * dead * 16;
          const sput = dead > 0 ? 0 : t > s.off - 0.35 && !calm() ? (Math.floor(t * 16) % 2) * 0.8 : 1;
          ctx.save(); ctx.translate(snap(x), snap(y)); ctx.rotate(dead * (s.x < 0 ? -0.10 : 0.12));
          ctx.globalAlpha = 1 - span(dead, 0.2, 1.6) * 0.85;
          ShipRenderer.draw(ctx, 0, 0, s.v, { time: t * 1000, thrust: sput * 1.3, alpha: ctx.globalAlpha });
          ctx.restore();
          s.at = [x, y, span(t, 20.2 + Math.abs(s.x) * 0.006, 20.6 + Math.abs(s.x) * 0.006) * (1 - span(dead, 0, 0.5))];
        }
        for (const s of SQUAD) label(s.name, s.at[0], s.at[1] + (W < 300 ? 38 : 40), W < 300 ? 10 : 12, '#ffc24d', s.at[2]);
        fill('#04060f', 1 - span(t, 16.6, 17.3) + span(t, 25.5, 26.2));
      } },
      { to: 30.0, draw(t) {                // you
        const x = (W - 520) / 2 + 4 - (t - 26.2) * 1.6, sweep = ease(span(t, 26.7, 28.9));
        fill('#070b1e');
        stars(t, 0, 0, 0.35);
        put('visor', 0, x, 0);
        for (let i = 0; i < 8; i++) {        // the lamp's light comes across, with a soft edge
          const a = x + 520 - 540 * sweep - i * 14 + 20;
          ctx.save(); ctx.beginPath(); ctx.rect(a, 0, i ? 14 : 640, H); ctx.clip(); put('visor', 1, x, 0, { alpha: 1 - i / 8 }); ctx.restore();
        }
        // the Vortex in the glass, and the last engines going out in it
        ctx.save(); ctx.beginPath(); ctx.ellipse(x + 251, 98, 104, 52, 0, 0, 7); ctx.clip();
        put('rift', Math.floor(t * 9) % 12, x + 262, 72, { scale: 0.34, alpha: 0.75 });
        for (let i = 0; i < 5; i++) fill('#7fe0d2', (1 - span(t, 27 + i * 0.4, 27.3 + i * 0.4)) * 0.9, x + 196 + i * 9, 92 + Math.abs(i - 2) * 4, 2, 2);
        ctx.restore();
        fill('#04060f', 1 - span(t, 26.2, 26.8) + span(t, 29.6, 30));
      } },
      { to: 37.6, draw(t) {                // the last ship
        const x = (W - 520) / 2 - 10, y = 0, open = ease(span(t, 32.6, 34.0)), far = span(t, 34.3, 37.4);
        if (t < 32.6) {
          const on = t > 31.0 && !(t > 31.12 && t < 31.26 && !calm());
          put('hall', on ? 1 : 0, x, y);
        } else {
          sky('#0b1740', '#2f5aa0', 100, 200);
          stars(t, 0, 0, 1);
          rift(t, x + 288, 88, 1, 0.3, 0.9);
          put('hall', 2, x, y);
          if (t < 34.0) {                  // the gate goes up inside its arch
            ctx.save(); ctx.beginPath(); ctx.ellipse(x + 274, 158, 84, 82, 0, 0, 7); ctx.rect(x + 190, 156, 168, 4); ctx.clip();
            for (let row = Math.round(82 * open), top = 76; row < 82; row++, top++) ctx.drawImage(imgs.hall, 190, 270 + 96 + row % 38, 168, 1, snap(x + 190), top, 168, 1.3);      // its plates, without the ship in front
            ctx.restore();
            put('hall', 1, x, y, { alpha: 1 - span(t, 32.6, 33.3) });
          }
          // the ship: between two baked positions it slides and shrinks, no jumps
          const p = t < 33.7 ? 0 : t < 34.7 ? ease(span(t, 33.7, 34.7)) : 1 + Math.pow(span(t, 34.7, 37.3), 1.5) * 6;
          const i = Math.min(6, Math.floor(p)), f = p - i, a = AWAY[i], b = AWAY[i + 1];
          const w = lerp(a[2] - a[0], b[2] - b[0], f), cx = lerp(a[0] + a[2], b[0] + b[2], f) / 2, cy = lerp(a[1] + a[3], b[1] + b[3], f) / 2 + (t < 36 && p >= 1 ? Math.sin(t * 5) * 0.6 : 0);
          const src = f < 0.5 ? i : i + 1, q = AWAY[src], s = w / (q[2] - q[0]);
          ctx.globalAlpha = 1 - span(t, 37.1, 37.5);
          if (p > 0.02) {                  // engine light on the floor and behind the ship
            const g = clamp(p) * (1 - far * 0.7);
            lamp(x + cx - w * 0.16, y + cy, w * 0.13 + 2, '#7fe0d2', 0.35 * g); lamp(x + cx + w * 0.16, y + cy, w * 0.13 + 2, '#7fe0d2', 0.35 * g);
          }
          ctx.globalAlpha = 1 - span(t, 37.1, 37.5);
          ctx.drawImage(imgs.away, q[0], src * 270 + q[1], q[2] - q[0], q[3] - q[1], snap(x + cx - w / 2), snap(y + cy - (q[3] - q[1]) * s / 2), snap(w), snap((q[3] - q[1]) * s));
          ctx.globalAlpha = 1;
          if (t > 36.9) { const g = 1 - Math.abs(t - 37.25) / 0.35; if (g > 0) { fill('#f3ecdf', g, x + 288 - 9 * g, 85, 18 * g, 1); fill('#f3ecdf', g, x + 288, 85 - 6 * g, 1, 12 * g); } }
        }
        fill('#04060f', 1 - span(t, 30, 30.6) + ease(span(t, 37.0, 37.6)));
      } },
      { to: 99, draw(t) {                  // title, then the picture stays behind Irina's call
        sky('#0a1434', '#2a4a8c', 300, 300 - (t - 37.6) * 3);
        stars(t, 0, -(t - 37.6) * 2, 1);
        rift(t, W / 2, 74, 1, W < 300 ? 0.75 : 0.9, 0.9);
        const a = span(t, 38.0, 38.6) * (1 - span(t, 41.6, 42.3));
        const size = W < 300 ? 48 : 78, w = 60 + 40 * out3(span(t, 38.0, 39.4));
        label('CAPITOLO 1', W / 2, 148, 18, '#ffc24d', a);
        fill('#ffc24d', a, W / 2 - w / 2, 161, w, 2);
        label('IL CONFINE', W / 2, 196, size, '#f3ecdf', a);
        fill('#04060f', 1 - span(t, 37.7, 38.5));
      } }
    ],
    score(s) {
      // Selene: emptiness, one lamp, a small tune in D that never closes
      s.air(0, 9.5, 240, { vol: 0.05, attack: 2.5, release: 3 });
      s.pad(0.4, 9.2, [38, 45, 50], 0.022);
      s.switch(2.62, 0.05); s.switch(2.86, 0.09);
      [[2.9, 74], [4.35, 77], [5.0, 81], [5.45, 79], [6.6, 76], [7.4, 74], [8.4, 69]].forEach(([t, n]) => s.note(t, n, 0.05, 3));
      s.pad(4.4, 5.4, [62, 65, 69], 0.012, { bright: 1100 });
      // the answer: the tune stops, the floor goes
      s.tone(9.2, 2.4, 1900, { type: 'sine', to: 1720, vol: 0.010, attack: 1.4, release: 0.5 });
      s.air(10.4, 1.25, 200, { to: 3200, vol: 0.04, attack: 1.15, release: 0.08 });
      s.boom(11.62, 0.2);
      s.boom(13.3, 0.5);
      s.pad(11.6, 5.8, [26, 33, 38, 39], 0.034, { bright: 420 });
      s.tone(11.8, 4.8, hz(63), { type: 'sawtooth', spread: 16, vol: 0.013, attack: 1.8, release: 2.2, lp: 700, lpTo: 1500 });
      s.tone(13.3, 0.8, 120, { type: 'square', to: 28, vol: 0.05, attack: 0.01, release: 0.7, lp: 400 });
      s.note(14.0, 74, 0.022, 3.0); s.note(14.9, 75, 0.020, 3.4);
      // the ships: five engines, a march on two notes; each engine that stops takes a note with it
      s.pad(16.7, 5.0, [38, 45, 53, 57], 0.030, { bright: 900 });
      s.pad(21.2, 5.0, [34, 41, 50, 53], 0.030, { bright: 600 });
      for (let i = 0; i < 16; i++) { const t = 17.4 + i * 0.5; if (t < 25) s.tone(t, 0.42, hz([50, 57, 53, 57][i % 4]), { type: 'triangle', vol: 0.05 - i * 0.0018, attack: 0.01, release: 0.36, lp: 900 }); }
      SQUAD.forEach((q, i) => {
        const f = [92, 73.4, 110, 58, 82][i];
        s.tone(16.7, q.off - 16.7, f, { type: 'sawtooth', spread: 9, vol: 0.016, attack: 1.6, release: 0.05, lp: 260, verb: 0.2 });
        s.tone(q.off, 1.1, f, { type: 'sawtooth', to: f / 4, vol: 0.020, attack: 0.005, release: 1.0, lp: 300, verb: 0.6 });
      });
      [[19.0, 74], [20.35, 77], [21.7, 76], [23.4, 72], [25.0, 69]].forEach(([t, n]) => s.note(t, n, 0.04, 3));
      // you: only a heart, and air in the helmet
      s.beat(26.3, 0.26); s.beat(27.35, 0.28); s.beat(28.4, 0.30); s.beat(29.35, 0.32);
      s.air(26.5, 1.3, 900, { type: 'bandpass', q: 1.2, vol: 0.018, attack: 0.7, release: 0.5, verb: 0 });
      s.air(28.3, 1.5, 700, { type: 'bandpass', q: 1.2, vol: 0.016, attack: 0.5, release: 0.9, verb: 0 });
      // the hangar: lamps, the gate, then the whole chord when she leaves
      s.switch(31.0, 0.16); s.switch(31.26, 0.12);
      s.air(32.6, 1.5, 130, { vol: 0.20, attack: 0.15, release: 0.3 }); s.tone(32.6, 1.45, 41, { type: 'sawtooth', to: 55, vol: 0.05, attack: 0.1, release: 0.2, lp: 240 }); s.boom(34.02, 0.28);
      s.pad(31.4, 3.6, [38, 45, 50], 0.026, { bright: 700 });
      s.tone(33.6, 1.2, 60, { type: 'sawtooth', to: 150, vol: 0.03, attack: 0.8, release: 0.3, lp: 500 });
      s.air(34.6, 3.0, 300, { to: 2400, vol: 0.13, attack: 0.5, release: 2.3, verb: 0.6 });
      s.boom(34.7, 0.40);
      s.pad(34.6, 4.0, [38, 45, 50, 57, 62, 66], 0.030, { bright: 2200 });
      [[34.7, 74], [35.2, 78], [35.7, 81], [36.4, 86]].forEach(([t, n]) => s.note(t, n, 0.05, 2.6));
      // title
      s.boom(38.0, 0.55);
      s.pad(37.9, 7.5, [26, 38, 45, 50, 57], 0.036, { bright: 900 });
      s.note(38.0, 74, 0.05, 4); s.note(39.2, 69, 0.04, 4); s.note(40.4, 75, 0.03, 4);
    }
  };
  const SCENES = { c1_open: OPENING };
  const BEFORE_LEVEL = { c1_l1: 'c1_open' };       // campaign level → scene shown before its dialogue

  // ── The projector ──
  const $ = id => document.getElementById(id);
  let run = null;

  function fit() {
    const vw = innerWidth, vh = innerHeight;
    W = Math.round(clamp(H * vw / vh, 200, 480) / 2) * 2;
    const css = Math.min(vw / W, vh / H), c = $('cinema-film');
    K = Math.max(1, Math.min(4, Math.ceil(css * Math.min(2, devicePixelRatio || 1))));
    c.width = W * K; c.height = H * K;
    c.style.width = `${W * css}px`; c.style.height = `${H * css}px`;
    $('cinema').style.setProperty('--film', `${H * css}px`);
    $('cinema').classList.toggle('is-tall', vh > H * css * 1.25);       // room for the words under the picture
    ctx = c.getContext('2d');
  }
  function frame(scene, t) {
    ctx.setTransform(K, 0, 0, K, 0, 0);
    ctx.imageSmoothingEnabled = false;
    scene.shots.find(s => t < s.to).draw(t);
    if (W > 380) { fill('#04060f', 1, 0, 0, W, 20); fill('#04060f', 1, 0, H - 26, W, 26); }      // the cinema's bars
    const at = scene.lines[I18N.lang === 'en' ? 'en' : 'it'].findIndex(([a, b]) => t >= a && t < b), sub = $('cinema-sub');
    if (run.line !== at) { run.line = at; sub.textContent = at < 0 ? '' : scene.text[at]; sub.classList.toggle('is-on', at >= 0); }
  }
  // the sound from second `t` on; called when the audio is awake
  function startSound(scene, t) {
    stopSound();
    const ac = audioCtx, bus = ac.createGain(), music = ac.createGain(), wet = ac.createConvolver(), wetGain = ac.createGain();
    bus.gain.value = 0; wet.buffer = AUDIO.reverb.buffer; wetGain.gain.value = 0.5;
    music.connect(bus); wet.connect(wetGain); wetGain.connect(music); bus.connect(AUDIO.master);
    const zero = ac.currentTime + 0.08 - t;
    scene.score(Score(ac, music, wet, zero, t));
    const buf = voices[run.voice];
    if (buf && t < buf.duration) { const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 1.15; s.buffer = buf; s.connect(g); g.connect(bus); s.start(ac.currentTime + 0.08, t); }
    run.sound = { bus, music, zero };
    levels();
  }
  function levels() {
    const s = run && run.sound;
    if (!s) return;
    const at = audioCtx.currentTime;
    s.bus.gain.setTargetAtTime(window.audioMuted ? 0 : (window.audioVolume ?? 1), at, 0.05);
    s.music.gain.setTargetAtTime(window.musicOn ? 0.85 : 0, at, 0.05);
  }
  function stopSound(fade = 0.05) {
    const s = run && run.sound;
    if (!s) return;
    s.bus.gain.cancelScheduledValues(audioCtx.currentTime);
    s.bus.gain.setTargetAtTime(0, audioCtx.currentTime, fade);
    setTimeout(() => s.bus.disconnect(), fade * 6000 + 100);
    run.sound = null;
  }

  // Plays a scene. Resolves when it ends or is skipped; the last picture stays
  // up (behind the dialogue) until close().
  async function play(name) {
    const scene = SCENES[name], box = $('cinema');
    if (!scene || run) return;
    getAudioCtx();
    const me = run = { t: 0, line: null, sound: null, voice: `${name}_${I18N.lang === 'en' ? 'en' : 'it'}` };
    const duck = Music.duck;
    Music.setDuck(0);
    box.classList.remove('hidden', 'is-still');
    $('cinema-sub').textContent = '';
    fit();
    let done;
    const finished = new Promise(res => { done = res; });
    const skip = () => done('skip');
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); skip(); } };
    document.addEventListener('keydown', onKey, true);
    addEventListener('resize', fit);
    $('cinema-skip').addEventListener('click', skip);
    const voice = loadVoice(me.voice).catch(e => console.warn('[cinema]', e.message));
    const ready = Promise.all([...scene.sets.map(loadImage), SpriteBook.ready, document.fonts ? document.fonts.load('800 40px "Sofia Sans Extra Condensed"') : null])
      .then(() => Promise.race([voice, new Promise(r => setTimeout(r, 5000))]));
    let how = await Promise.race([ready.then(() => 'ready', e => { console.warn('[cinema]', e && e.message); return 'skip'; }), finished]);
    if (how === 'ready') {
      let last = performance.now();
      const loop = now => {
        if (run !== me) return;
        const dt = Math.min(0.1, (now - last) / 1000); last = now;
        if (!me.ended) {
          const awake = audioCtx && audioCtx.state === 'running';
          if (awake && !me.sound) startSound(scene, me.t);
          me.t = awake && me.sound ? Math.max(me.t, audioCtx.currentTime - me.sound.zero) : me.t + dt;
          levels();
        } else me.t += dt;                 // still: only the sky moves
        frame(scene, me.t);
        if (!me.ended && me.t >= scene.length) done('end');
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      how = await finished;
    }
    document.removeEventListener('keydown', onKey, true);
    $('cinema-skip').removeEventListener('click', skip);
    stopSound(how === 'skip' ? 0.05 : 1.2);
    me.ended = true;
    me.t = Math.max(me.t, scene.length);
    me.free = () => { removeEventListener('resize', fit); Music.setDuck(duck); };
    if (how === 'skip' && !imgs[scene.sets[0]]) close();
    box.classList.add('is-still');
  }
  function close() {
    if (!run) return;
    if (run.free) run.free();
    run = null;
    $('cinema').classList.add('hidden');
  }

  const key = name => `gs_cine_${name}_${typeof getNickname === 'function' ? getNickname() : ''}`;
  return {
    play, close,
    get playing() { return !!run && !run.ended; },
    skip() { $('cinema-skip').click(); },
    sceneFor: level => BEFORE_LEVEL[level] || null,
    seen: name => localStorage.getItem(key(name)) === '1',
    markSeen(name) { try { localStorage.setItem(key(name), '1'); } catch (e) {} },
    // for checks and for filming: one picture at second t, and the score on another context
    still(name, t) { run = run || { t, line: null }; $('cinema').classList.remove('hidden'); fit(); return Promise.all([...SCENES[name].sets.map(loadImage), SpriteBook.ready]).then(() => frame(SCENES[name], t)); },
    score: (name, ac, bus, wet) => SCENES[name].score(Score(ac, bus, wet, 0, 0))
  };
})();
