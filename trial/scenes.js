// ===== THE JOURNEY BEHIND THE FIGHT =====
// One place every five waves. You fly past each world from afar, as in the original game: the whole globe drifts by
// among the stars, in the light of its own star clouds (owner's words, 30 Dec 2026: never close to the ground).
// A place is a self-contained entry of PLACES; campaign and missions can use the same entries.
// Between two places the old world falls behind, stars stretch and the next one grows with its name.
// Everything is painted once per frame, at 1 pixel per unit, on one canvas shared by the field and the sides.

const Scenes = (() => {
  const mod = (v, m) => ((v % m) + m) % m, img = {};
  for (const k in JOURNEY_ART) { img[k] = new Image(); img[k].src = JOURNEY_ART[k][1]; }
  const ready = i => i && i.complete && i.naturalWidth;
  const PLACES = {
    luna: { name: 'LUNA', globe: 'luna', x: 336, light: { base: '#0b1638', top: '#2c6078' }, dim: 0.16, shade: '#0c1638',
      far(ctx, y) { if (SpriteBook.loaded) SpriteBook.draw(ctx, 'earth', 0, 84, Math.round(y * 0.55 + 330), 0.75); } },
    marte: { name: 'MARTE', globe: 'marte', x: 138, light: { base: '#170f26', top: '#6d4336' }, dim: 0.2, shade: '#170f26',
      far(ctx, y) { const a = Math.round(y * 0.6); PX.disc(ctx, 392, a + 60, 7, '#4a3440'); PX.disc(ctx, 390, a + 58, 5, '#8d6f66'); PX.disc(ctx, 428, a + 300, 4, '#4a3440'); PX.disc(ctx, 427, a + 299, 3, '#8d6f66'); } },
    // Ceres far away, and the belt passing at three depths
    asteroidi: { name: 'ASTEROIDI', globe: 'cerere', size: 150, x: 352, light: { base: '#0f1228', top: '#3d3f63' }, dim: 0.2, shade: '#0f1228', belt: 1,
      far() { } },
    giove: { name: 'GIOVE', globe: 'giove', size: 320, x: 118, light: { base: '#140f26', top: '#5a4652' }, dim: 0.26, shade: '#140f26',
      far(ctx, y) { const a = Math.round(y * 0.7); PX.disc(ctx, 412, a + 40, 9, '#3f3a52'); PX.disc(ctx, 410, a + 38, 7, '#a49a86'); PX.disc(ctx, 376, a + 250, 5, '#3f3a52'); PX.disc(ctx, 375, a + 249, 4, '#9fb0c4'); } },
    europa: { name: 'EUROPA', globe: 'europa', size: 210, x: 330, light: { base: '#0a1a38', top: '#3c6d8c' }, dim: 0.26, shade: '#0a1a38',
      far(ctx, y) { const im = img.giove; if (ready(im)) ctx.drawImage(im, 30, Math.round(y * 0.5 - 40), 120, 120); } }
  };
  const ROCKS = Array.from({ length: 46 }, (_, i) => { const r = n => { const v = Math.sin(i * 91.7 + n * 47.3) * 9631.77; return v - Math.floor(v); }; return { x: r(1), y: r(2), z: i % 9 === 0 ? 2 : i % 3 === 0 ? 1 : 0, f: i % 4 }; });
  const FLY = 3.3, SPEED = [9, 26, 70], INK = ['#4d6494', '#93a7cc', '#eef1ea'];
  const stars = Array.from({ length: 230 }, (_, i) => { const r = n => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); }; return { x: r(1), y: r(2), k: i % 9 === 0 ? 2 : i % 3 === 0 ? 1 : 0, big: i % 27 === 0 }; });
  // where the globe is after `t` seconds: it comes in high and never quite leaves the screen
  const drift = t => 120 + 400 * (1 - Math.exp(-t / 130));

  class Journey {
    constructor(at = 'luna') { this.at = at; this.to = null; this.k = 0; this.t = 0; this.s = 0; this.v = 0; this.warp = 0; this.here = 0; this.cv = document.createElement('canvas'); this.rate = 1; this.tick = 0; this.dim = PLACES[at].dim; this.shade = PLACES[at].shade; }
    get flying() { return !!this.to; }
    fly(id) { if (id === this.at || this.to) return false; this.to = id; this.k = 0; return true; }
    get arriving() { return this.to && this.k > 0.9 ? { name: PLACES[this.to].name, k: Math.min(1, (this.k - 0.9) / 0.4, (FLY - this.k) / 0.4) } : null; }
    update(ms) {
      const dt = ms / 1000; this.t += dt; this.here += dt;
      if (this.to) { this.k += dt; if (this.k >= FLY) { this.at = this.to; this.to = null; this.k = 0; this.here = 0; } }
      const v = this.to ? Math.sin(Math.PI * clamp(this.k / FLY, 0, 1)) : this.warp * 0.12; this.v = v; this.s += dt * (1 + v * v * 22 + v * 3);
    }
    // star clouds move 7 px a second: painted on their own canvas about ten times a second, copied in between
    clouds(ctx, r, id) {
      const w = this.cv.width, h = this.cv.height, all = this.sky || (this.sky = {}); let c = all[id];
      if (!c || c.cv.width !== w || c.cv.height !== h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; c = all[id] = { cv, x: cv.getContext('2d'), s: null }; }
      if (c.s === null || Math.abs(this.s - c.s) > (this.to ? 0.3 : 0.1)) { c.s = this.s; c.x.setTransform(1, 0, 0, 1, -r.x0, -r.y0); c.x.imageSmoothingEnabled = false; SPACE.clouds(c.x, r.x0, r.y0, r.x1, r.y1, this.s * 7, PLACES[id].light); }
      ctx.drawImage(c.cv, r.x0, r.y0);
    }
    stars(ctx, r) {
      const w = r.x1 - r.x0, h = r.y1 - r.y0 + 260, n = Math.min(stars.length, Math.round(w / 480 * 130));
      for (let i = 0; i < n; i++) { const s = stars[i], y = Math.round(r.y0 - 20 + mod(s.y * h + this.s * SPEED[s.k], h)), x = Math.round(r.x0 + s.x * w), l = Math.round(this.v * this.v * 190 * SPEED[s.k] / 70); ctx.fillStyle = INK[s.k]; ctx.fillRect(x, y - l, s.k === 2 ? 2 : 1, (s.k === 2 ? 2 : 1) + l); if (s.big && l < 3) { ctx.fillRect(x - 2, y, 6, 1); ctx.fillRect(x, y - 2, 1, 6); } }
    }
    // small dark stones, far behind the fight: never as bright as the ones you can hit
    belt(ctx, r, k) {
      const w = r.x1 - r.x0, h = r.y1 - r.y0 + 120, n = Math.round(ROCKS.length * Math.min(1, w / 1000 + 0.35)); if (!SpriteBook.loaded) return; ctx.save(); ctx.globalAlpha = 0.5 * k;
      for (let i = 0; i < n; i++) { const q = ROCKS[i], s = [0.3, 0.55, 0.9][q.z]; SpriteBook.draw(ctx, 'asterS', q.f, Math.round(r.x0 + q.x * w), Math.round(r.y0 - 50 + mod(q.y * h + this.s * [12, 22, 38][q.z], h)), s); } ctx.restore();
    }
    globe(ctx, id, x, y, size) { const im = img[PLACES[id].globe]; if (ready(im)) ctx.drawImage(im, Math.round(x - size / 2), Math.round(y - size / 2), size, size); }
    // r is the whole window in field units; repainted every `rate` frames when the device struggles
    paint(r) {
      const c = this.cv, w = Math.ceil(r.x1 - r.x0), h = Math.ceil(r.y1 - r.y0); let fresh = false;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.x = c.getContext('2d'); fresh = true; }
      if (!fresh && this.tick++ % this.rate) return; this.r = r;
      const ctx = this.x, a = PLACES[this.at], y = drift(this.here); ctx.setTransform(1, 0, 0, 1, -r.x0, -r.y0); ctx.imageSmoothingEnabled = false;
      this.clouds(ctx, r, this.at); this.dim = a.dim; this.shade = a.shade;
      if (!this.to) { this.stars(ctx, r); a.far(ctx, y); this.globe(ctx, this.at, a.x, y, a.size || 200); if (a.belt) this.belt(ctx, r, 1); return; }
      const k = this.k, b = PLACES[this.to], f = clamp((k - 1.1) / 1.4, 0, 1);
      if (f > 0) { ctx.globalAlpha = f; this.clouds(ctx, r, this.to); ctx.globalAlpha = 1; }
      this.dim = lerp(a.dim, b.dim, f); if (f > 0.5) this.shade = b.shade; this.stars(ctx, r);
      if (k < 1.5) { const q = k * k * 520; a.far(ctx, y + q * 0.8); this.globe(ctx, this.at, a.x, y + q, a.size || 200); if (a.belt) this.belt(ctx, r, 1 - k / 1.5); }
      if (k > 0.7) { const q = clamp((k - 0.7) / (FLY - 0.7), 0, 1), e = q * q * (3 - 2 * q); this.globe(ctx, this.to, lerp(240, b.x, e), lerp(300, drift(0), e), 2 * Math.round(4 + ((b.size || 200) / 2 - 4) * q * q)); if (b.belt) this.belt(ctx, r, q); if (q > 0.75) { ctx.globalAlpha = (q - 0.75) * 4; b.far(ctx, drift(0)); ctx.globalAlpha = 1; } }
    }
  }
  return { Journey, PLACES, FLY };
})();
// the place of each wave: five waves each, and it always changes after a boss
const PLACE_OF = w => Object.keys(Scenes.PLACES)[Math.floor(w / 5)];
