// ===== MENU: THE LAUNCH DECK =====
// A picture of the carrier's deck (art/steel/ponte.py) over a control station (plancia.py). Every control is a sprite of the real part in each of
// its positions; the words on it are page text, so they stay sharp and can be translated. Places come from MENU (art/menu/menu.json).
const Menu = { fmt: '', out: null }, KEYNAMES = ['DALL\'INIZIO', 'CORAZZATA', 'OMBRA', 'ARIETE'], ARMSHOT = [0, 1, 2];
const px = (e, x, y, w, h) => Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
function part(e, n) { if (e._n === n) return; e._n = n; const M = MENU[Menu.fmt], c = M.cut[n]; px(e, c[2] + 1, c[3] + 1, c[4] - 2, c[5] - 2); e.style.backgroundPosition = `${-c[0] - 1}px ${-c[1] - 1}px`; e.style.backgroundSize = `${M.sheet[0]}px ${M.sheet[1]}px`; }
function layMenu() {
  const w = innerWidth, h = innerHeight, f = w < h * 1.05 ? 'tall' : 'wide', L = MENU.lay[f], M = MENU[f], k = f === 'tall' ? Math.min(w / L.w, 0.57 * h / L.h) : Math.min(w / (L.w + 20), Math.max(0.33 * h, Math.min(0.5 * h, 200)) / L.h);
  if (Menu.fmt !== f) { Menu.fmt = f; buildStation(L, M); }
  const st = $('station'), top = h - L.h * k; Object.assign(st.style, { left: (w - L.w * k) / 2 + 'px', top: top + 'px', width: L.w + 'px', height: L.h + 'px', transform: `scale(${k})` });
  const a = top + 3 * k, z = Math.max(w / M.w, a / M.h), cam = $('cam'); $('deck').style.height = a + 'px'; px(cam, (w - M.w * z) / 2, (a - M.h * z) * (f === 'tall' ? 0.56 : M.h * z > a * 1.12 ? 0.25 : 1), M.w * z, M.h * z);
  // the live field becomes the picture on the station's screen
  const S = $('feed').getBoundingClientRect(), sr = Math.min(1.6, Math.max(0.6, S.width * (devicePixelRatio || 1) / W)); View.sr = sr; View.top = View.bot = 0; View.vis = H; cv.width = Math.round(W * sr); cv.height = Math.round(H * sr); Object.assign(cv.style, { left: S.left + 'px', top: S.top + 'px', width: S.width + 'px', height: S.height + 'px' });
}
function buildStation(L, M) {
  const big = Menu.fmt === 'wide', H = L.h, c0 = L.w / 2, at = (k, dx = 0, dy = 0) => [c0 + L[k][0] + dx, H - L[k][1] - dy], out = [], lab = (k, i, t) => { const r = L[k][4], a = (i - 1) * 54 * PI / 180, [x, y] = at(k, Math.sin(a) * r * 1.5, -(big ? 20 : 12) + Math.cos(a) * r * 1.62); return `<button class="lb l${i}" data-${k === 'arm' ? 'arm' : 'level'}="${i}" style="left:${x}px;top:${y}px"><b>${t}</b></button>`; };
  const sel = (k, name, L2) => { const [x, y] = at(k, 0, big ? -98 : 0); return `<button class="sp" data-turn="${k}" id="s-${k}" tabindex="-1" aria-label="${name}"></button>${big ? `<span class="ttl" style="left:${x}px;top:${y}px">${name}</span>` : ''}${L2.map((n, i) => lab(k, i, n)).join('')}`; };
  const m = big ? 20 : 13, [sx, sy] = at('scr', -L.scr[2] / 2 + m, L.scr[3] / 2 - m), sw = L.scr[2] - 2 * m, sh = L.scr[3] - 2 * m, [kx, ky] = at('key', 0, 97), [gx, gy] = at('go', 0, 62), [ax, ay] = at('aud');
  $('menu').dataset.fmt = Menu.fmt; $('station').innerHTML = `<i id="strip" style="left:${(L.w - L.all) / 2}px;width:${L.all}px;height:${H}px"></i>${sel('arm', 'ARMAMENTO', ARMS.map(a => a.name))}${sel('lev', 'DIFFICOLTÀ', LEVELS.map(l => l.name))}
<div id="crt" style="left:${sx}px;top:${sy}px;width:${sw}px;height:${sh}px"><i id="feed"></i><div id="read"></div></div>
${big ? `<span class="ttl" style="left:${kx}px;top:${ky}px">PARTENZA</span>` : ''}${KEYNAMES.map((n, i) => `<button class="sp key" data-from="${i}" id="k-${i}"><b>${n}</b></button>`).join('')}
<button class="sp go" id="start"><b>DECOLLA</b></button><button class="sp" id="mute1" aria-label="Audio"></button><span class="ttl up" style="left:${ax}px;top:${ay - (big ? 62 : 27)}px">${big ? 'AUDIO SÌ' : 'AUDIO'}</span>${big ? `<span class="ttl" style="left:${ax}px;top:${ay + 76}px">NO</span>` : ''}`;
  $('cam').innerHTML = ['base', 'arm0', 'arm1', 'arm2', 'vuoto', 'falco'].map(n => { const r = n === 'base' ? [0, 0, 1, 1] : M[n]; return `<i class="d" id="d-${n}" style="left:${r[0] * 100}%;top:${r[1] * 100}%;width:${r[2] * 100}%;height:${r[3] * 100}%"></i>`; }).join('') + [0, 1, 2].map(i => `<button class="cart" data-arm="${i}" tabindex="-1" aria-label="${ARMS[i].name}" style="left:${M['arm' + i][0] * 100 + (i === 1 ? 7 : big ? 5 : 2)}%;width:${M['arm' + i][2] * 100 - (i === 1 ? 14 : big ? 7 : 4)}%;top:${big ? 66 : 60}%;height:${big ? 34 : 26}%"></button>`).join('') + '<i id="jet"></i>';
  const g = $('start'), s = () => part(g, 'go' + (g.matches(':active') ? 'down' : g.matches(':hover,:focus-visible') ? 'hot' : 'off')); for (const n of ['pointerenter', 'pointerleave', 'pointerdown', 'pointerup', 'focus', 'blur']) g.addEventListener(n, () => requestAnimationFrame(s)); s(); Menu.go = s; refresh();
}
function showMenu() {
  if (!Menu.fmt) return; part($('s-arm'), 'arm' + UI.arm); part($('s-lev'), 'lev' + UI.level); part($('mute1'), Snd.muted ? 'audoff' : 'audon'); $('mute1').setAttribute('aria-pressed', !Snd.muted);
  const seen = keep.get('seen', 0), a = ARMS[UI.arm]; KEYNAMES.forEach((n, i) => { const b = $('k-' + i); b.disabled = i > seen; part(b, `key${i}${i > seen ? 'no' : UI.from === i ? 'on' : 'off'}`); b.setAttribute('aria-pressed', UI.from === i); });
  ARMSHOT.forEach(i => $('d-arm' + i).classList.toggle('on', UI.arm === i)); $('read').innerHTML = `<p class="n">${a.name}<small>Record ${num(keep.get(hiKey(), 0))}</small></p><p><b>Libera</b> ${a.wide}</p><p><b>In mira</b> ${a.aimed}</p><p><b>Bomba</b> ${a.bombTxt}</p><p class="r"><b>Record</b> ${num(keep.get(hiKey(), 0))}</p>`;
}
// the catapult: Falco runs down the deck towards the mouth, in true perspective, then the level begins
function launch(done) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
  const M = MENU[Menu.fmt], F = M.falco, V = MENU.at[Menu.fmt], f = $('d-falco'), jet = $('jet'), cam = $('cam'); UI.mode = 'launch'; document.body.classList.add('launch'); f.style.transformOrigin = `${(V.vp[0] - F[0]) / F[2] * 100}% ${(V.vp[1] - F[1]) / F[3] * 100}%`; jet.style.transformOrigin = `${V.vp[0] * 100}% ${V.vp[1] * 100}%`;
  const w = V.fw * 320; jet.style.backgroundImage = V.eng.flatMap(e => [`radial-gradient(ellipse ${w * 0.42}% ${w * 0.42 * M.w / M.h}% at ${e[0] * 100}% ${e[1] * 100}%,#fff 0,#dff4ff 24%,rgba(90,190,255,.75) 42%,rgba(40,110,255,.25) 68%,transparent 100%)`]).join(','); Snd.play('launch'); Snd.play('over');
  const t0 = performance.now(), T = 1250; const tick = now => { const t = Math.min(1, (now - t0) / T), hold = Math.min(1, t / 0.26), q = Math.max(0, (t - 0.22) / 0.78), d = V.depth, z = d / (d + 2600 * q * q * q + 130 * q * q); f.style.transform = `scale(${z})`; jet.style.transform = `scale(${z})`; jet.style.opacity = hold; const s = 5 * hold * (1 - q); cam.style.transform = `translate(${rnd2(s)}px,${rnd2(s)}px) scale(${1 + 0.05 * q * q})`; $('fade').style.opacity = Math.max(0, (t - 0.86) / 0.14); if (t < 1 && UI.mode === 'launch') requestAnimationFrame(tick); else { document.body.classList.remove('launch'); cam.style.transform = f.style.transform = jet.style.transform = ''; jet.style.opacity = 0; $('fade').style.opacity = 0; if (UI.mode === 'launch') done(); } }; requestAnimationFrame(tick);
}
