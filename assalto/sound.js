// ===== SOUND =====
// Everything is a recorded file; music loops on an exact length, La Voce pushes the rest down.
const LOOP = { stage: 48 * 4 * 60 / 138, boss: 48 * 4 * 60 / 164 };
const Snd = { ctx: null, buf: {}, last: {}, muted: false, track: null, want: null };
const VOL = { gun: 0.10, lance: 0.13, ray: 0.14, missile: 0.16, shotS: 0.13, shotM: 0.2, cannon: 0.42, boomS: 0.3, boomM: 0.55, boomL: 0.95, graze: 0.16, medal: 0.10, power: 0.4, hit: 0.9, bomb: 1, over: 0.7, siren: 0.5, alarm: 0.4, horn: 0.7, launch: 0.3, charge: 0.4, laser: 0.6, dive: 0.3, ram: 0.9, ship: 1, spell: 0.6, click: 0.5, over_ui: 0.3 }, GAP = { gun: 0.06, graze: 0.05, shotS: 0.05, shotM: 0.05, boomS: 0.04, medal: 0.04 };
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
Snd.open = () => {
  if (Snd.ctx) { if (Snd.ctx.state === 'suspended') Snd.ctx.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = Snd.ctx = new A();
  Snd.out = c.createGain(); Snd.out.gain.value = Snd.muted ? 0 : 0.9; const lim = c.createDynamicsCompressor(); lim.threshold.value = -8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.12; Snd.out.connect(lim); lim.connect(c.destination);
  Snd.sfx = c.createGain(); Snd.sfx.gain.value = 0.8; Snd.sfx.connect(Snd.out); Snd.mus = c.createGain(); Snd.mus.gain.value = 0.5; Snd.low = c.createBiquadFilter(); Snd.low.type = 'lowpass'; Snd.low.frequency.value = 600; Snd.mus.connect(Snd.low); Snd.low.connect(Snd.out); Snd.vox = c.createGain(); Snd.vox.gain.value = 1.35; Snd.vox.connect(Snd.out);
  for (const n in SOUNDS) c.decodeAudioData(b64(SOUNDS[n]), b => { Snd.buf[n] = b; if (n === 'musica_' + Snd.want) Snd.music(Snd.want, true); }, () => {});
};
Snd.play = (n, o = {}) => {
  const c = Snd.ctx, b = Snd.buf[n]; if (!c || !b || Snd.muted) return; const t = c.currentTime; if (t - (Snd.last[n] || -1) < (GAP[n] || 0.03)) return; Snd.last[n] = t;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = n === 'siren' || n === 'horn' ? 1 : 0.93 + Math.random() * 0.14; g.gain.value = VOL[n] ?? 0.4; s.connect(g); let to = g; if (o.x !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = clamp((o.x - 240) / 300, -0.8, 0.8); g.connect(p); to = p; } to.connect(Snd.sfx); s.start();
};
Snd.music = (n, again) => {
  if (Snd.want === n && !again && Snd.track) return; Snd.want = n; const c = Snd.ctx; if (!c) return; const t = c.currentTime; if (Snd.track) { const o = Snd.track; o.g.gain.setTargetAtTime(0, t, n ? 0.25 : 0.9); o.s.stop(t + 4); Snd.track = null; } const b = n && Snd.buf['musica_' + n]; if (!b) return;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.15; s.loopEnd = 0.15 + LOOP[n]; g.gain.value = 1; s.connect(g); g.connect(Snd.mus); s.start(0, n === 'boss' ? 0.02 : 0.02); Snd.track = { s, g };
};
Snd.say = n => { const c = Snd.ctx, b = Snd.buf['voce_' + n]; if (!c || !b || Snd.muted) return; if (Snd.line) try { Snd.line.stop(); } catch (e) {} const t = c.currentTime, s = Snd.line = c.createBufferSource(), L = b.duration - 1.6; s.buffer = b; s.connect(Snd.vox); s.start(); for (const [g, lo, hi] of [[Snd.mus, 0.17, 0.5], [Snd.sfx, 0.4, 0.8]]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(lo, t, 0.08); g.gain.setTargetAtTime(hi, t + L, 0.4); } };
Snd.dull = on => { if (Snd.ctx) Snd.low.frequency.setTargetAtTime(on ? 420 : 18000, Snd.ctx.currentTime, on ? 0.08 : 0.15); };
Snd.mute = on => { Snd.muted = on; if (Snd.ctx) Snd.out.gain.setTargetAtTime(on ? 0 : 0.9, Snd.ctx.currentTime, 0.03); };
