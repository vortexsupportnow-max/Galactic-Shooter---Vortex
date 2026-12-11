// ===== AUDIO =====
// Everything is synthesized with the Web Audio API: no sound files.
//   master → compressor → speakers
//     ├─ sfx bus   (Sounds.*, playTone)
//     ├─ music bus (Music: a step sequencer with a few tracks)
//     └─ a short generated reverb both buses can send to
// Volume and mute come from the settings (window.audioVolume, audioMuted);
// music has its own switch (window.musicOn, settings "MUSICA").

let audioCtx = null;
const AUDIO = { master: null, sfx: null, music: null, reverb: null, noise: null };
const MIN_AUDIO_GAIN = 0.0001;
const SFX_LEVEL = 0.9;
const MUSIC_LEVEL = 0.13;

window.musicOn = localStorage.getItem('gs_music') !== 'off';

function getAudioCtx() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    buildAudioGraph(audioCtx);
  }
  if (audioCtx.state === 'suspended' && !document.hidden && audioCtx.resume) audioCtx.resume().catch(() => {});
  return audioCtx;
}

function buildAudioGraph(ctx) {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4;
  comp.attack.value = 0.004; comp.release.value = 0.18;
  comp.connect(ctx.destination);
  AUDIO.master = ctx.createGain();
  AUDIO.master.connect(comp);
  AUDIO.sfx = ctx.createGain();
  AUDIO.sfx.connect(AUDIO.master);
  AUDIO.music = ctx.createGain();
  AUDIO.music.gain.value = MIN_AUDIO_GAIN;
  AUDIO.music.connect(AUDIO.master);

  // 1.6 s of decaying stereo noise = a small hall
  const len = Math.floor(ctx.sampleRate * 1.6);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  AUDIO.reverb = ctx.createConvolver();
  AUDIO.reverb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  AUDIO.reverb.connect(wet);
  wet.connect(AUDIO.master);

  // one second of white noise, reused by every noisy sound
  AUDIO.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const n = AUDIO.noise.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;

  syncAudioLevels();
}

function syncAudioLevels() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const vol = window.audioMuted ? 0 : (window.audioVolume ?? 1);
  AUDIO.sfx.gain.setTargetAtTime(Math.max(MIN_AUDIO_GAIN, vol * SFX_LEVEL), t, 0.05);
  const m = window.musicOn ? vol * MUSIC_LEVEL * Music.duck : 0;
  AUDIO.music.gain.setTargetAtTime(Math.max(MIN_AUDIO_GAIN, m), t, 0.25);
}

// Phones: no sound (and no CPU) while the tab is in the background
document.addEventListener('visibilitychange', () => {
  if (!audioCtx) return;
  if (document.hidden) audioCtx.suspend().catch(() => {});
  else audioCtx.resume().catch(() => {});
});

const audioOn = () => !window.audioMuted && (window.audioVolume ?? 1) > 0;

// ── Building blocks ──────────────────────────────────────────────────────────
// env: gain node with a quick attack and an exponential release
function envGain(ctx, at, peak, attack, release, out) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(MIN_AUDIO_GAIN, at);
  g.gain.exponentialRampToValueAtTime(Math.max(MIN_AUDIO_GAIN, peak), at + attack);
  g.gain.exponentialRampToValueAtTime(MIN_AUDIO_GAIN, at + attack + release);
  g.connect(out);
  return g;
}

// osc with an optional pitch glide; `out` is the node it plays into
function voice(o) {
  const ctx = audioCtx;
  const at = o.at ?? ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = o.type || 'square';
  osc.frequency.setValueAtTime(o.f, at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, at + (o.glide ?? o.dur));
  if (o.detune) osc.detune.setValueAtTime(o.detune, at);
  let node = osc;
  if (o.lp || o.hp) {
    const f = ctx.createBiquadFilter();
    f.type = o.lp ? 'lowpass' : 'highpass';
    f.frequency.setValueAtTime(o.lp || o.hp, at);
    if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, at + o.dur);
    f.Q.value = o.q || 0.8;
    osc.connect(f);
    node = f;
  }
  const g = envGain(ctx, at, o.vol, o.attack ?? 0.004, o.dur, o.out || AUDIO.sfx);
  node.connect(g);
  if (o.verb) { const s = ctx.createGain(); s.gain.value = o.verb; g.connect(s); s.connect(AUDIO.reverb); }
  osc.start(at);
  osc.stop(at + (o.attack ?? 0.004) + o.dur + 0.05);
}

// filtered noise burst (explosions, hits, drums)
function noise(o) {
  const ctx = audioCtx;
  const at = o.at ?? ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = AUDIO.noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.type || 'lowpass';
  f.frequency.setValueAtTime(o.f, at);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, at + o.dur);
  f.Q.value = o.q || 0.7;
  src.connect(f);
  const g = envGain(ctx, at, o.vol, o.attack ?? 0.002, o.dur, o.out || AUDIO.sfx);
  f.connect(g);
  if (o.verb) { const s = ctx.createGain(); s.gain.value = o.verb; g.connect(s); s.connect(AUDIO.reverb); }
  src.start(at, Math.random() * 0.5);
  src.stop(at + (o.attack ?? 0.002) + o.dur + 0.05);
}

// The old simple API, kept for UI blips and small cues
function playTone(freq, type, duration, volume = 0.3, detune = 0) {
  if (!audioOn()) return;
  try {
    getAudioCtx();
    voice({ f: freq, type, dur: duration, vol: volume * 0.8, detune });
  } catch (e) { /* audio unavailable */ }
}

// ── Sound effects ────────────────────────────────────────────────────────────
const Sounds = {
  // autofire: soft and short, it plays all the time
  shoot() {
    voice({ f: 1400, to: 520, dur: 0.06, type: 'square', vol: 0.06, lp: 3200 });
  },
  explosion(big = false) {
    if (big) {
      noise({ f: 2400, to: 90, dur: 1.1, vol: 0.55, verb: 0.6 });
      voice({ f: 110, to: 32, dur: 0.9, type: 'sine', vol: 0.6 });
      voice({ f: 70, to: 30, dur: 1.2, type: 'triangle', vol: 0.35, at: audioCtx.currentTime + 0.08 });
      noise({ f: 900, to: 120, dur: 0.6, vol: 0.25, at: audioCtx.currentTime + 0.18, verb: 0.4 });
    } else {
      noise({ f: 3200 + Math.random() * 800, to: 260, dur: 0.28, vol: 0.4, verb: 0.15 });
      voice({ f: 160, to: 50, dur: 0.18, type: 'sine', vol: 0.4 });
    }
  },
  // the player is hit
  hit() {
    noise({ f: 1800, to: 500, dur: 0.14, vol: 0.75, type: 'bandpass', q: 1.2 });
    voice({ f: 220, to: 70, dur: 0.18, type: 'square', vol: 0.35, lp: 1400 });
  },
  coin() {
    const t = audioCtx.currentTime;
    voice({ f: 988, dur: 0.05, type: 'square', vol: 0.09, at: t, lp: 5000 });
    voice({ f: 1319, dur: 0.14, type: 'square', vol: 0.09, at: t + 0.05, lp: 5000 });
  },
  powerup() {
    const t = audioCtx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      voice({ f, dur: 0.16, type: 'triangle', vol: 0.16, at: t + i * 0.055, verb: 0.3 });
      voice({ f: f * 2, dur: 0.08, type: 'square', vol: 0.03, at: t + i * 0.055, lp: 4000 });
    });
  },
  levelup() {
    const t = audioCtx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      voice({ f, dur: i === 4 ? 0.5 : 0.14, type: 'square', vol: 0.09, at: t + i * 0.08, lp: 3500, verb: 0.35 });
      voice({ f: f / 2, dur: i === 4 ? 0.5 : 0.14, type: 'triangle', vol: 0.12, at: t + i * 0.08 });
    });
  },
  // an ability fires: a filtered sweep up with a breath of noise
  abilityUse() {
    voice({ f: 180, to: 900, glide: 0.22, dur: 0.3, type: 'sawtooth', vol: 0.3, lp: 600, lpTo: 4000, verb: 0.35 });
    voice({ f: 270, to: 1350, glide: 0.22, dur: 0.3, type: 'square', vol: 0.1, lp: 2500, detune: 7 });
    noise({ f: 1500, to: 6000, dur: 0.25, vol: 0.16, type: 'bandpass' });
  },
  die() {
    const t = audioCtx.currentTime;
    voice({ f: 440, to: 55, dur: 1.1, type: 'sawtooth', vol: 0.22, lp: 2000, lpTo: 200, verb: 0.5 });
    voice({ f: 446, to: 54, dur: 1.1, type: 'sawtooth', vol: 0.16, lp: 2000, lpTo: 200 });
    noise({ f: 2000, to: 100, dur: 1.0, vol: 0.35, at: t + 0.05, verb: 0.5 });
  },
  // a boss arrives: two-tone alarm
  bossAlarm() {
    const t = audioCtx.currentTime;
    for (let i = 0; i < 3; i++) {
      voice({ f: 660, dur: 0.18, type: 'sawtooth', vol: 0.14, at: t + i * 0.45, lp: 2200, verb: 0.3 });
      voice({ f: 494, dur: 0.18, type: 'sawtooth', vol: 0.14, at: t + i * 0.45 + 0.22, lp: 2200, verb: 0.3 });
    }
  },
  // light menu click
  ui() { voice({ f: 1200, to: 900, dur: 0.05, type: 'square', vol: 0.08, lp: 4000 }); }
};

// Every sound: skipped when muted, never throws, and plays at most once per
// window (with 5 gun streams and dozens of hits per second, extra copies are
// inaudible and pile up oscillators on phones).
(function guardSounds() {
  const gap = { shoot: 70, hit: 45, explosion: 40, coin: 30, powerup: 80, ui: 40 };
  const last = {};
  for (const name of Object.keys(Sounds)) {
    const fn = Sounds[name];
    const min = gap[name] || 0;
    Sounds[name] = function (...args) {
      if (!audioOn()) return;
      const now = performance.now();
      if (min && now - (last[name] || 0) < min) return;
      last[name] = now;
      try { getAudioCtx(); return fn.apply(this, args); } catch (e) { /* audio unavailable */ }
    };
  }
})();

// ── Music ────────────────────────────────────────────────────────────────────
// A step sequencer: 16 steps per bar, each track a loop of bars. A bar has a
// chord (root note + minor/major) for bass and arpeggio, plus an optional lead
// line: [step, midi note, length in steps]. Drums are 16-char strings.
const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

const TRACKS = {
  // main menu: calm synthwave
  menu: {
    bpm: 92,
    drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
    bass: 'r.......r...o...',
    arp: [0, 7, 12, 7],
    pad: true,
    bars: [
      { root: 53, maj: true,  lead: [[0, 72, 6], [8, 76, 4], [12, 74, 4]] },          // F
      { root: 52, maj: false, lead: [[0, 71, 8], [10, 67, 6]] },                      // Em
      { root: 50, maj: false, lead: [[0, 69, 6], [8, 72, 4], [12, 74, 4]] },          // Dm
      { root: 48, maj: true,  lead: [[0, 72, 12]] },                                  // C
      { root: 53, maj: true }, { root: 52, maj: false }, { root: 50, maj: false }, { root: 55, maj: true }
    ]
  },
  // a run: driving arcade, A minor
  game: {
    bpm: 128,
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', hh: 'x.x.x.x.x.x.x.x.' },
    bass: 'r.o.r.o.r.o.r.o.',
    arp: [0, 3, 7, 12],
    bars: [
      { root: 45, maj: false }, { root: 41, maj: true }, { root: 48, maj: true }, { root: 43, maj: true },
      { root: 45, maj: false, lead: [[0, 76, 3], [3, 81, 3], [6, 83, 2], [8, 84, 2], [10, 83, 2], [12, 81, 2], [14, 76, 2]] },
      { root: 41, maj: true,  lead: [[0, 77, 3], [3, 81, 3], [6, 84, 4], [10, 81, 2], [12, 79, 2], [14, 77, 2]] },
      { root: 48, maj: true,  lead: [[0, 76, 3], [3, 79, 3], [6, 84, 4], [10, 86, 2], [12, 88, 4]] },
      { root: 43, maj: true,  lead: [[0, 86, 3], [3, 83, 3], [6, 79, 4], [10, 81, 2], [12, 83, 4]] }
    ]
  },
  // boss fight: fast and tense, E minor with a major V
  boss: {
    bpm: 150,
    drums: { k: 'x...x...x...x.x.', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', hh: '' },
    bass: 'rrorrrorrrorrror',
    arp: [0, 7, 12, 15],
    riff: [[0, 76, 2], [2, 76, 1], [3, 79, 2], [5, 76, 1], [6, 81, 2], [8, 83, 2], [10, 81, 1], [11, 79, 1], [12, 78, 2], [14, 74, 2]],
    bars: [
      { root: 40, maj: false, shift: 0 }, { root: 36, maj: true, shift: -4 },
      { root: 38, maj: true, shift: -2 }, { root: 47, maj: true, shift: -5 }
    ]
  }
};

const Music = {
  track: null,       // name of the track playing (or about to)
  want: null,
  duck: 1,           // < 1 while paused
  step: 0,
  bar: 0,
  nextAt: 0,
  timer: null,

  // Ask for a track; switches at the next bar with a short fade. Idempotent.
  play(name) {
    this.want = name;
    if (!audioCtx || !window.musicOn) return;
    if (!this.timer) this._start();
  },
  stop() {
    this.want = null;
  },
  setDuck(d) {
    if (this.duck === d) return;
    this.duck = d;
    syncAudioLevels();
  },
  _start() {
    if (this.timer) return;
    this.nextAt = audioCtx.currentTime + 0.1;
    this.step = 0;
    this.timer = setInterval(() => this._tick(), 25);
  },
  _tick() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    // schedule what falls in the next 120 ms
    while (this.nextAt < audioCtx.currentTime + 0.12) {
      if (this.step === 0) {
        // bar boundary: change track if asked
        if (this.want !== this.track) {
          this.track = this.want;
          this.bar = 0;
        }
        if (!this.track || !window.musicOn) { clearInterval(this.timer); this.timer = null; this.track = null; return; }
      }
      const tr = TRACKS[this.track];
      const stepDur = 60 / tr.bpm / 4;
      this._playStep(tr, this.bar % tr.bars.length, this.step, this.nextAt, stepDur);
      this.nextAt += stepDur;
      this.step = (this.step + 1) % 16;
      if (this.step === 0) this.bar++;
    }
  },
  _playStep(tr, barIdx, s, at, sd) {
    const out = AUDIO.music;
    const bar = tr.bars[barIdx];
    const third = bar.maj ? 4 : 3;
    const d = tr.drums;
    // drums
    if (d.k[s] === 'x') voice({ f: 150, to: 42, glide: 0.12, dur: 0.18, type: 'sine', vol: 0.9, at, out });
    if (d.s[s] === 'x') {
      noise({ f: 1900, dur: 0.14, vol: 0.32, type: 'bandpass', q: 0.9, at, out, verb: 0.25 });
      voice({ f: 200, to: 140, dur: 0.08, type: 'triangle', vol: 0.25, at, out });
    }
    if (d.h && d.h[s] === 'x') noise({ f: 7500, dur: 0.035, vol: 0.12, type: 'highpass', at, out });
    if (d.hh && d.hh[s] === 'x' && d.h[s] !== 'x') noise({ f: 9000, dur: 0.02, vol: 0.05, type: 'highpass', at, out });
    // bass: r = root, o = octave up
    const b = tr.bass[s];
    if (b === 'r' || b === 'o') {
      const f = midiHz(bar.root - 12 + (b === 'o' ? 12 : 0));
      voice({ f, dur: sd * 1.6, type: 'sawtooth', vol: 0.32, lp: 520, q: 2, at, out });
      voice({ f: f / 2, dur: sd * 1.6, type: 'sine', vol: 0.25, at, out });
    }
    // arpeggio on the chord, every other step
    if (s % 2 === 0) {
      const iv = tr.arp[(s / 2) % tr.arp.length];
      const m = bar.root + 12 + (iv === 3 || iv === 4 ? third : iv === 15 ? 12 + third : iv);
      voice({ f: midiHz(m), dur: sd * 1.4, type: 'triangle', vol: 0.09, at, out, verb: 0.3 });
    }
    // pad: slow chord at the start of the bar
    if (tr.pad && s === 0) {
      for (const iv of [0, third, 7]) voice({ f: midiHz(bar.root + 12 + iv), dur: sd * 15, attack: sd * 4, type: 'sawtooth', vol: 0.035, lp: 900, at, out, verb: 0.6, detune: iv * 2 - 4 });
    }
    // lead: the bar's own line, or the track riff moved to the chord
    const lead = bar.lead || (tr.riff && tr.riff.map(([st, m, l]) => [st, m + (bar.shift || 0), l]));
    if (lead) {
      for (const [st, m, l] of lead) {
        if (st !== s) continue;
        const f = midiHz(m);
        voice({ f, dur: sd * l * 0.95, type: 'square', vol: 0.075, lp: 2800, at, out, verb: 0.35 });
        voice({ f, dur: sd * l * 0.95, type: 'sawtooth', vol: 0.03, detune: 9, lp: 2000, at, out });
      }
    }
  }
};

// Browsers start audio only after a user gesture
function unlockAudio() {
  try {
    getAudioCtx();
    if (Music.want) Music.play(Music.want);
  } catch (e) { return; }
  document.removeEventListener('pointerdown', unlockAudio);
  document.removeEventListener('keydown', unlockAudio);
}
document.addEventListener('pointerdown', unlockAudio, { passive: true });
document.addEventListener('keydown', unlockAudio);

// Settings hooks (ui.js)
window.syncBackgroundMusic = () => {
  syncAudioLevels();
  if (window.musicOn && Music.want && audioCtx) Music.play(Music.want);
};
window.startBackgroundMusic = () => Music.play(Music.want || 'menu');
window.Music = Music;
Music.want = 'menu';
