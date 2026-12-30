// ===== THE THREE FIGHTERS =====
// The owner chose FALCO (30 Dec 2026); the other two stay in art/fighters.py. Five baked leans, a flame that follows the movement,
// and a new pair of cannons on the wings at every weapon level.
const Fighter = (() => {
  const FW = 68, FH = 76, ports = { falco: [5.6, 24], artiglio: [11, 24], maglio: [16, 21] };
  const guns = { falco: [[20, 2], [9.5, -3], [25, 7]], artiglio: [[21, -15], [12, -4], [25, -21]], maglio: [[22, -3], [9.6, -13], [27, 0]] }, img = {};
  const get = n => { if (!img[n]) { img[n] = new Image(); img[n].src = JOURNEY_ART[n][1]; } return img[n]; };
  const BARREL = ['.k.', 'kwk', 'kwk', 'kwk', 'kgk', 'kwk', 'ksk', 'ksk'], INKS = { k: '#06091c', w: '#eef3f8', g: '#ffc24d', s: '#8fa3c4' };
  function draw(ctx, name, x, y, { bank = 0, thrust = 1, level = 1, t = 0, scale = 1, alpha = 1, bare = false } = {}) {
    const im = get(name); if (!im.complete || !im.naturalWidth) return;
    const f = clamp(Math.round(bank * 2) + 2, 0, 4), c = Math.cos((f - 2) * 0.3); ctx.save(); ctx.globalAlpha *= alpha; if (scale < 1) ctx.imageSmoothingEnabled = true; ctx.translate(Math.round(x), Math.round(y)); ctx.scale(scale, scale);
    const [px, py] = ports[name], flick = Math.floor(t * 24) % 2;
    if (!bare) for (const s of [-1, 1]) { const l = Math.max(3, Math.round((9 + flick * 3) * thrust)), cx = Math.round(px * s * c), lean = -bank * 0.28; for (let i = 0; i < l; i++) { const k = i / l, w = k < 0.3 ? 5 : k < 0.65 ? 3 : 1; ctx.fillStyle = k < 0.25 ? '#ffffff' : k < 0.6 ? '#bff4ec' : '#4fb8c9'; ctx.fillRect(cx - (w >> 1) + Math.round(i * lean), Math.round(py + i), w, 1); } }
    for (let g = 0; g < level - 1; g++) for (const s of [-1, 1]) { const [gx, gy] = guns[name][g], tall = level >= 4 ? 2 : 0, X = Math.round(gx * s * c) - 1, Y = Math.round(gy) - 7 - tall; BARREL.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') { ctx.fillStyle = INKS[ch]; ctx.fillRect(X + i, Y + j + (j > 1 ? tall : 0), 1, j === 1 ? 1 + tall : 1); } })); }
    ctx.drawImage(im, f * FW, 0, FW, FH, -FW / 2, -FH / 2, FW, FH); ctx.restore();
  }
  get('falco');
  return { draw, W: FW, H: FH, NAMES: ['falco', 'artiglio', 'maglio'] };
})();
