// ===== MENUS, CONTROLS, CLOCK =====
const $ = id => document.getElementById(id), UI = { mode: 'title', arm: 0, level: 1, from: 0 };
const keep = { get(k, d) { try { return JSON.parse(localStorage.getItem('lb_assalto_' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('lb_assalto_' + k, JSON.stringify(v)); } catch (e) {} } };
const hiKey = () => `hi_${UI.arm}_${UI.level}`, text = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
Object.assign(Hook, { sound: (n, o) => { if (UI.mode !== 'title') Snd.play(n, o); }, voice: n => Snd.say(n), music: n => { if (UI.mode !== 'title') Snd.music(n); }, shake: n => { shake = Math.max(shake, n); }, end });

function mode(m) { UI.mode = m; document.body.className = `${TOUCH ? 'touch ' : ''}${{ title: 'menu', play: 'play', pause: 'pause', over: 'end', won: 'end' }[m]}`; Snd.dull(m === 'title' || m === 'pause' || m === 'over'); place(); I.keys = {}; I.drag = null; I.aim = I.hold = false; const f = document.querySelector('.panel .go'); if (m !== 'play') { const g = [...document.querySelectorAll('.go')].find(b => b.offsetParent); if (g && !TOUCH) g.focus({ preventScroll: true }); } else if (document.activeElement) document.activeElement.blur(); }
// in the menu the field stands on the right and shows the chosen arm at work
function place() { resize(); const wide = innerWidth > 900 && innerWidth > innerHeight; if (UI.mode === 'title' && wide) { cv.style.left = innerWidth - W * View.s + 'px'; $('col').style.display = 'none'; } const pad = clamp(View.bot * View.s - 22, 54, 84); document.documentElement.style.setProperty('--pad', pad + 'px'); $('pads').classList.toggle('over', View.bot * View.s < 60); }
function demo() { newRun(UI.arm, UI.level); G.tasks = []; G.calm = false; const wide = innerWidth > 900 && innerWidth > innerHeight; G.p.enter = 0; G.p.x = 240; G.p.y = UI.demoY = wide ? 560 : 330; G.p.inv = 1e9; G.p.pow = 4; G.p.pods.forEach(d => { d.x = 240; d.y = G.p.y; }); G.scene.moon = wide ? 0.35 : 0.3; G.scene.still = true; UI.demoT = 0; }
function demoStep() { UI.demoT++; const t = UI.demoT, aimed = t % 420 > 220; if (t % 70 === 1 && G.foes.length < 4) foe('zanzara', rnd(60, 420), -30, streamer([[rnd(80, 400), UI.demoY * 0.25], [rnd(40, 440), UI.demoY * 0.5], [Math.random() < 0.5 ? -60 : W + 60, UI.demoY * 0.3]], 2.6)); G.p.pow = 4; step({ dx: 0, dy: 0, to: [240 + Math.sin(t / 60) * (aimed ? 30 : 110), UI.demoY + Math.sin(t / 41) * 10], focus: aimed }); G.hush = 9; G.items = []; }

// ── Menu ─────────────────────────────────────────────────────────────────────
function buildMenu() {
  $('arms').innerHTML = ARMS.map((a, i) => `<button data-arm="${i}"><b>${a.name}</b></button>`).join(''); $('levels').innerHTML = LEVELS.map((l, i) => `<button data-level="${i}"><b>${l.name}</b><small>${['Meno colpi, più spazio', 'Come è pensato il livello', 'Molto più fitto'][i]}</small></button>`).join(''); refresh();
}
function refresh() {
  document.querySelectorAll('[data-arm]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.arm === UI.arm)); document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.level === UI.level)); const a = ARMS[UI.arm]; $('armtxt').innerHTML = `<li><span>Libera</span>${a.wide}</li><li><span>In mira</span>${a.aimed}</li><li><span>Bomba</span>${a.bombTxt}</li>`;
  const seen = keep.get('seen', 0), f = $('from'); f.className = seen ? 'on' : ''; f.innerHTML = seen ? SECTIONS.slice(0, seen + 1).map((s, i) => `<button data-from="${i}" aria-pressed="${i === UI.from}"><b>${i ? s.name : 'DALL\'INIZIO'}</b></button>`).join('') : ''; for (const id of ['mute1', 'mute2']) $(id).firstChild.textContent = Snd.muted ? 'AUDIO NO' : 'AUDIO SÌ'; text('c-hi', num(keep.get(hiKey(), 0)));
}
function start(from = UI.from) { Snd.open(); UI.hi = keep.get(hiKey(), 0); UI.cont = from > 0; UI.fps = []; UI.t0 = performance.now(); mode('play'); newRun(UI.arm, UI.level, from); Snd.play('click'); refresh(); }
function toMenu() { UI.from = 0; mode('title'); Snd.music('stage'); refresh(); demo(); }
function end(won) {
  const hi = keep.get(hiKey(), 0), best = G.score > hi; if (best) keep.set(hiKey(), G.score); keep.set('seen', Math.max(keep.get('seen', 0), G.seen)); mode(won ? 'won' : 'over'); text('e-title', won ? 'LIVELLO SUPERATO' : 'ABBATTUTO'); text('e-score', num(G.score)); const f = UI.fps.slice().sort((a, b) => a - b), mid = f.length ? f[f.length >> 1] : 0, low = f.length ? f[Math.floor(f.length * 0.05)] : 0;
  const rows = [[best ? 'Nuovo record' : 'Record', num(Math.max(hi, G.score))], ['Nemici distrutti', num(G.kills)], ['Colpi sfiorati', num(G.graze)], ['Navi perse', G.hits]]; if (G.spells.length) rows.push(['Fasi del boss pulite', `${G.spells.filter(s => s.ok).length} su ${G.spells.length}`]); rows.push(['Fluidità', `${mid} fps, minimo ${low}`]);
  $('e-tab').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join(''); UI.next = won ? 0 : G.section; $('e-go').firstChild.textContent = won ? 'ANCORA' : G.section ? 'RIPROVA DA QUI' : 'RIPROVA'; $('e-again').style.display = !won && G.section ? '' : 'none'; if (won) Snd.music('stage');
}
const pause = on => { if (on && UI.mode === 'play') mode('pause'); else if (!on && UI.mode === 'pause') mode('play'); };
const mute = () => { Snd.mute(!Snd.muted); keep.set('mute', Snd.muted); refresh(); };
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('#pads')) return; Snd.open(); Snd.play('click'); const d = b.dataset;
  if (d.arm) { UI.arm = +d.arm; keep.set('arm', UI.arm); refresh(); demo(); } else if (d.level) { UI.level = +d.level; keep.set('level', UI.level); refresh(); } else if (d.from) { UI.from = +d.from; refresh(); } else if (b.id === 'start') start(); else if (b.id === 'mute1' || d.do === 'mute') mute(); else if (b.id === 'stop') pause(true); else if (d.do === 'resume') pause(false); else if (d.do === 'again') start(0); else if (d.do === 'menu') toMenu(); else if (d.do === 'go') start(UI.next);
  if (UI.mode === 'title' && Snd.ctx && !Snd.want) { Snd.music('stage'); Snd.dull(true); }
});
document.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && e.target.closest && e.target.closest('button') && !e.target.closest('button').contains(e.relatedTarget)) Snd.play('over_ui'); });

// ── Controls ─────────────────────────────────────────────────────────────────
const I = { keys: {}, mouse: null, drag: null, mx: 0, my: 0, aim: false, hold: false, bomb: false, over: false };
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ShiftLeft: 'f', ShiftRight: 'f', KeyX: 'b', KeyC: 'o' };
addEventListener('keydown', e => {
  if (e.code === 'KeyM' && !e.repeat) return mute(); if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { if (UI.mode === 'play') pause(true); else if (UI.mode === 'pause') pause(false); return e.preventDefault(); }
  if (UI.mode === 'play') { const k = KEY[e.code]; if (!k) return; e.preventDefault(); if (!e.repeat) { if (k === 'b') I.bomb = true; else if (k === 'o') I.over = true; } I.keys[k] = true; if ('lrud'.includes(k)) I.mouse = null; return; }
  const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]; if (!v) return; e.preventDefault(); const list = [...document.querySelectorAll('button')].filter(b => b.offsetParent), from = list.includes(document.activeElement) ? document.activeElement : list.find(b => b.className === 'go'), r = from.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bd = 1e9; for (const b of list) { if (b === from) continue; const q = b.getBoundingClientRect(), x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy, along = x * v[0] + y * v[1]; if (along < 8) continue; const d = along + 2.2 * (Math.abs(x * v[1]) + Math.abs(y * v[0])); if (d < bd) { bd = d; best = b; } } if (best) { best.focus(); Snd.play('over_ui'); }
});
addEventListener('keyup', e => { const k = KEY[e.code]; if (k) I.keys[k] = false; });
addEventListener('blur', () => { I.keys = {}; pause(true); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); if (Snd.ctx) Snd.ctx.suspend(); } else if (Snd.ctx) Snd.ctx.resume(); });
const toField = e => [(e.clientX - View.left) / View.s, e.clientY / View.s - View.top];
addEventListener('pointermove', e => { if (UI.mode !== 'play') return; if (e.pointerType === 'mouse') { I.mouse = toField(e); return; } if (I.drag && I.drag.id === e.pointerId) { I.mx += (e.clientX - I.drag.x) / View.s * 1.25; I.my += (e.clientY - I.drag.y) / View.s * 1.25; I.drag.x = e.clientX; I.drag.y = e.clientY; } });
addEventListener('pointerdown', e => { if (UI.mode !== 'play' || e.target.closest('button')) return; if (e.pointerType === 'mouse') { if (e.button === 0) I.hold = true; if (e.button === 2) I.bomb = true; if (e.button === 1) { I.over = true; e.preventDefault(); } } else if (!I.drag) I.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (e.pointerType === 'mouse') { if (e.button === 0) I.hold = false; } else if (I.drag && I.drag.id === e.pointerId) I.drag = null; });
addEventListener('contextmenu', e => e.preventDefault());
// aim pad: hold it, or a quick tap to leave it on
{ let t0 = 0, was = false; const a = $('p-aim'); a.addEventListener('pointerdown', e => { e.preventDefault(); t0 = performance.now(); was = I.aim; I.aim = true; }); for (const n of ['pointerup', 'pointercancel']) a.addEventListener(n, () => { I.aim = performance.now() - t0 < 230 ? !was : false; }); $('p-bomb').addEventListener('pointerdown', e => { e.preventDefault(); I.bomb = true; }); $('p-over').addEventListener('pointerdown', e => { e.preventDefault(); I.over = true; }); }
function input() {
  const k = I.keys, o = { dx: (k.r ? 1 : 0) - (k.l ? 1 : 0), dy: (k.d ? 1 : 0) - (k.u ? 1 : 0), to: null, move: null, focus: !!(k.f || I.hold || I.aim), bomb: I.bomb, over: I.over }; if (TOUCH && (I.mx || I.my)) { const f = o.focus ? 0.62 : 1, m = 15, l = Math.hypot(I.mx, I.my) * f, q = l > m ? m / l : 1; o.move = [I.mx * f * q, I.my * f * q]; I.mx *= 1 - q; I.my *= 1 - q; } else if (I.mouse) o.to = I.mouse; I.bomb = I.over = false; return o;
}

// ── Clock: fixed steps of 1/60 s ─────────────────────────────────────────────
let last = 0, acc = 0, fpsT = 0, fpsN = 0, slowN = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; acc += dt; let n = 0;
  while (acc >= 1 / 60 - 0.0015 && n < 4) { acc -= 1 / 60; n++; if (UI.mode === 'play') step(input()); else if (UI.mode === 'title') demoStep(); } if (n === 4) acc = 0; if (!n && UI.mode !== 'pause') return;
  render(UI.mode === 'pause' || UI.mode === 'over' ? 0 : n);
  if (UI.mode === 'play') {
    text('c-score', num(G.score)); text('c-mult', 'x' + G.mult.toFixed(2).replace('.', ',')); text('c-graze', num(G.graze)); text('c-hi', num(Math.max(UI.hi, G.score)));
    if (TOUCH) { text('n-bomb', `ne hai ${G.p.bombs}`); text('n-over', G.odT > 0 ? 'attivo' : G.od >= 1 ? 'pronto' : Math.floor(G.od * 100) + '%'); $('p-over').className = G.od >= 1 || G.odT > 0 ? 'full' : ''; $('p-aim').className = I.aim ? 'on' : ''; $('p-bomb').disabled = !G.p.bombs; }
    fpsN++; fpsT += dt; if (fpsT >= 1) { const f = Math.round(fpsN / fpsT); UI.fps.push(f); fpsN = fpsT = 0; slowN = f < 46 ? slowN + 1 : 0; if (slowN >= 3 && View.sr > 1) { View.max = Math.max(1, View.sr - 0.5); slowN = 0; place(); } }
  }
}
(async () => {
  UI.arm = keep.get('arm', 0); UI.level = keep.get('level', 1); Snd.muted = keep.get('mute', false);
  await Promise.all([...Object.entries(PICTURES).map(([n, src]) => new Promise(r => { const i = IMG[n] = new Image(); i.onload = i.onerror = r; i.src = src; })), document.fonts.load('20px "Russo One"'), document.fonts.load('600 16px Barlow')]);
  addEventListener('resize', place); buildMenu(); demo(); mode('title'); $('load').remove(); requestAnimationFrame(frame);
})();
