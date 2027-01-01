// ===== THE PILOT =====
// One arm is chosen before the run: it decides the wide fire, the aimed fire, the escort and the bomb.
// Wide = moving freely. Aimed (focus) = slow ship, all the fire in front, the hit point shows.
const ARMS = [
  { id: 'raffica', name: 'RAFFICA', wide: 'Mitragliatrici a ventaglio e missili a ricerca', aimed: 'Tutto il fuoco su una linea', bomb: 'TAPPETO', bombTxt: 'Tre caccia alleati bombardano il campo' },
  { id: 'lancia', name: 'LANCIA', wide: 'Lance che trapassano le navi in fila', aimed: 'Raggio continuo, il danno più alto', bomb: 'GIUDIZIO', bombTxt: 'Un raggio enorme che segue la nave' },
  { id: 'sciame', name: 'SCIAME', wide: 'Quattro droni che mirano da soli', aimed: 'I droni si fermano dove sono e sparano dritto', bomb: 'IMPULSO', bombTxt: 'Ferma le macchine e trasforma i colpi in punti' },
];
const shot = (x, y, a, v, dmg, k, o) => G.shots.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a, dmg, k, r: k === 'lancia' ? 7 : 5, t: 0, ...o });
const UP = -PI / 2;
const nearest = (x, y, max = 1e9, ok) => { let b = null, bd = max; for (const e of G.foes) { if (e.dead || e.shut || e.y < 0 || e.y > H || e.k === 'razzo' || (ok && !ok(e))) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; b = e; } } return b; };

function stepPilot(inp) {
  const p = G.p; if (p.enter > 0) { p.enter--; p.y = lerp(590, H + 60, ease(p.enter / 50)); followPods(); return; }
  if (G.over > 0) { if (--G.over === 0) { G.state = 'over'; Hook.end(false); } return; }
  if (p.dead > 0) { if (--p.dead === 0) { p.x = 240; p.y = H + 60; p.enter = 50; p.inv = 190; p.bombs = Math.max(p.bombs, 2); } return; }
  if (p.inv > 0) p.inv--; if (G.odT > 0) G.odT--;
  p.focus = !!inp.focus; const x0 = p.x, v = p.focus ? 1.95 : 4.7;
  if (inp.move) { p.x += inp.move[0]; p.y += inp.move[1]; } else if (inp.to) { const dx = inp.to[0] - p.x, dy = inp.to[1] - p.y, d = Math.hypot(dx, dy), m = p.focus ? 3.4 : 9.5; if (d > 0.3) { const k = Math.min(1, m / d) * (d < 30 ? 0.55 : 1); p.x += dx * k; p.y += dy * k; } } else { const l = Math.hypot(inp.dx, inp.dy) || 1, q = l > 1 ? l : 1; p.x += inp.dx / q * v; p.y += inp.dy / q * v; }
  p.x = clamp(p.x, 14, W - 14); p.y = clamp(p.y, 40, H - 34); p.vx = p.x - x0; p.bank += (clamp(p.vx / 4, -1, 1) - p.bank) * 0.2;
  if (inp.bomb && G.bombT <= 0 && p.bombs > 0 && !G.calm) bomb(); if (inp.over && G.od >= 1 && G.odT <= 0) { G.od = 0; G.odT = 420; snd('over'); Hook.shake(4); fx({ k: 'wave', x: p.x, y: p.y, s: 190, life: 26 }); G.flash = Math.max(G.flash, 0.12); cancel(p.x, p.y, 110); }
  if (G.odT > 0) G.od = G.odT / 420 * 0.999; if (G.bombT > 0) G.bombT--;
  followPods(); if (!G.calm) ARM_FIRE[ARMS[G.arm].id](p, p.pow, G.odT > 0); else p.beam = 0;
}
function followPods() {
  const p = G.p; if (G.arm !== 2) return; const spot = [[-34, 6], [34, 6], [-60, 24], [60, 24]], n = p.pow >= 3 ? 4 : 2;
  p.pods.forEach((d, i) => { d.on = i < n; if (p.focus && !p.enter) return; d.x += (p.x + spot[i][0] - d.x) * 0.16; d.y += (p.y + spot[i][1] - d.y) * 0.16; });
}
const ARM_FIRE = {
  raffica(p, L, od) {
    const per = od ? 3 : 4; if (++p.cool >= per) {
      p.cool = 0; const f = p.focus, d = (f ? 1.35 : 1.25), y = p.y - 22; p.gun = !p.gun; snd('gun');
      shot(p.x - 5.6, y - 10, UP, 15, d, 'raffica'); shot(p.x + 5.6, y - 10, UP, 15, d, 'raffica');
      for (let i = 1; i <= Math.min(3, Math.ceil(L / 1.7)); i++) for (const s of [-1, 1]) shot(p.x + s * (f ? 5 + i * 6 : 15 + i * 3), y + 6 + i * 4, UP + (f ? 0 : s * (0.05 + i * 0.085)), 14.4, d * 0.72, 'raffica');
    }
    if (L >= 2 && ++p.mis >= (od ? 20 : 36) - L * 2) { p.mis = 0; for (const s of [-1, 1]) shot(p.x + s * 21, p.y + 2, UP + s * 0.5, 3, 5 + L * 1.4, 'missile', { r: 8, home: 0.09, sp: 3 }); snd('missile', { x: p.x }); }
  },
  lancia(p, L, od) {
    const k = od ? 1.6 : 1; if (p.focus) { p.beam = Math.min(1, p.beam + 0.12); const w = 7 + L * 1.6; let y = -20, hit = null; for (const e of G.foes) { if (e.dead || e.y < -40) continue; for (const [dx, dy, r] of e.hit) { const ex = e.x + dx, ey = e.y + dy; if (Math.abs(ex - p.x) < r + w * 0.5 && ey < p.y - 10) { const top = ey + Math.sqrt(Math.max(0, r * r - (ex - p.x) ** 2)) * 0.6; if (top > y && !(e.max < 20)) { y = top; hit = e; } if (e.max < 20) hurt(e, 1.2 * k); } } } p.beamY = y; if (hit) { hurt(hit, (0.9 + L * 0.4) * k * p.beam); if (G.t % 3 === 0) spark(p.x + (Math.random() - 0.5) * w * 2, y, 1, 4); } if (G.t % 9 === 0) snd('ray'); return; }
    p.beam = 0; if (++p.cool >= (od ? 5 : 8)) { p.cool = 0; snd('lance'); const d = 3.3 * (0.86 + L * 0.14); for (const s of [-1, 1]) shot(p.x + s * 7, p.y - 30, UP, 17, d, 'lancia', { pierce: 3 }); if (L >= 2) for (const s of [-1, 1]) shot(p.x + s * 20, p.y - 12, UP + s * 0.14, 16.5, d * 0.8, 'lancia', { pierce: 3 }); if (L >= 4) for (const s of [-1, 1]) shot(p.x + s * 26, p.y - 4, UP + s * 0.3, 16, d * 0.7, 'lancia', { pierce: 3 }); }
  },
  sciame(p, L, od) {
    if (++p.cool >= (od ? 3 : 5)) { p.cool = 0; snd('gun'); for (const s of [-1, 1]) shot(p.x + s * 6, p.y - 30, UP, 15, 1.35, 'raffica'); }
    const per = Math.round((p.focus ? 5 : 7) / (od ? 1.6 : 1)), d = (1.15 + L * 0.14) * (p.focus ? 1.75 : 1); p.pods.forEach((q, i) => { if (!q.on) return; const e = p.focus ? null : nearest(q.x, q.y, 520, z => z.y < q.y - 20), want = e ? angTo(q, e) : UP; q.a += angDiff(q.a, want) * 0.25; if ((G.t + i * 2) % per === 0) shot(q.x + Math.cos(q.a) * 10, q.y + Math.sin(q.a) * 10, q.a, 13, d, 'pod'); });
  },
};
function stepShots() {
  const S = G.shots; let k = 0;
  for (let i = 0; i < S.length; i++) {
    const s = S[i]; s.t++;
    if (s.home) { if (!s.tg || s.tg.dead || s.tg.gone) s.tg = nearest(s.x, s.y, 560); s.sp = Math.min(11, s.sp + 0.35); if (s.tg && s.t > 6) s.a += clamp(angDiff(s.a, angTo(s, s.tg)), -s.home - s.t * 0.002, s.home + s.t * 0.002); s.vx = Math.cos(s.a) * s.sp; s.vy = Math.sin(s.a) * s.sp; if (s.t % 2 === 0) fx({ k: 'puff', x: s.x - s.vx, y: s.y - s.vy, s: 0.5, life: 18 }); if (s.t > 150) continue; }
    s.x += s.vx; s.y += s.vy; if (s.y < -30 || s.y > H + 20 || s.x < -20 || s.x > W + 20) continue;
    let gone = false; for (const e of G.foes) {
      if (e.dead || (s.past && s.past.includes(e))) continue; let hit = false; for (const [dx, dy, r] of e.hit) { const q = r + s.r; if ((e.x + dx - s.x) ** 2 + (e.y + dy - s.y) ** 2 < q * q) { hit = true; break; } } if (!hit) continue;
      hurt(e, s.dmg); if (s.k === 'missile') { fx({ k: 'blast', x: s.x, y: s.y, s: 0.32, v: 0, rot: s.t, life: 22 }); } else if (Math.random() < 0.5) fx({ k: 'hit', x: s.x + (Math.random() - 0.5) * 6, y: s.y - 8, life: 6 });
      if (s.pierce > 0) { s.pierce--; s.dmg *= 0.8; (s.past = s.past || []).push(e); } else { gone = true; break; }
    } if (!gone) S[k++] = s;
  } S.length = k;
}
function bomb() {
  const p = G.p; p.bombs--; p.inv = Math.max(p.inv, 200); if (G.boss) G.boss.clean = false; snd('bomb'); Hook.shake(7); const all = n => { for (const e of G.foes) if (e.y > -20) hurt(e, n); };
  if (G.arm === 0) { G.bombT = 130; go((function* () { const ws = [[90, 40], [390, 40], [240, 0]].map(([x, l]) => ({ k: 'wing', x, y: H + 80 + l, vy: -9.5, life: 110 })); ws.forEach(fx); for (let i = 0; i < 26; i++) { const y = H - i * 32; for (const w of [90, 240, 390]) { boom(w + (Math.random() - 0.5) * 80, y + (Math.random() - 0.5) * 30 + (w === 240 ? -40 : 0), 1 + Math.random() * 0.7, { mute: i % 3 }); } cancel(240, y, 250); if (i % 2 === 0) { all(13); Hook.shake(5); } yield 3; } })()); }
  if (G.arm === 1) { G.bombT = 165; go((function* () { for (let i = 0; i < 165; i++) { G.giant = Math.min(1, i / 14, (165 - i) / 16); for (const b of G.bul) if (!b.dead && Math.abs(b.x - p.x) < 64 * G.giant && b.y < p.y + 20) { b.dead = true; G.items.push({ k: 'scheggia', x: b.x, y: b.y, vx: 0, vy: 0, t: 0, home: true }); } if (i % 6 === 0) cancel(p.x, p.y, 90); for (const e of G.foes) if (!e.dead && e.hit.some(([dx, , r]) => Math.abs(e.x + dx - p.x) < 58 + r)) hurt(e, 3.1); if (i % 5 === 0) Hook.shake(3); yield 1; } G.giant = 0; })()); }
  if (G.arm === 2) { G.bombT = 90; G.flash = 0.4; const x = p.x, y = p.y; fx({ k: 'pulse', x, y, life: 44 }); go((function* () { for (let i = 1; i <= 22; i++) { cancel(x, y, i * 42); yield 2; } all(150); for (const e of G.foes) if (!e.boss) e.stun = 210; else e.stun = 70; })()); }
}
