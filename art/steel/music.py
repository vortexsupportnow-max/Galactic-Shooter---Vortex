"""The score: dark, military, minor. Real instruments from FluidR3 GM (MIT) played by fluidsynth, plus synthesised
booms, braams and metal. Each track is one seamless loop (its tail is folded back onto its start).
python music.py stage|boss out.wav"""
import numpy as np, subprocess, tempfile, struct, sys, os, random, soundfile as sf
from concurrent.futures import ThreadPoolExecutor
from pedalboard import Pedalboard, Compressor, LowShelfFilter, HighShelfFilter, HighpassFilter, LowpassFilter, PeakFilter, Distortion, Reverb, Gain, Limiter, Delay, Chorus
SR = 44100; SF2 = '/usr/share/sounds/sf2/FluidR3_GM.sf2'; TAU = np.pi * 2
def var(n):
    b = [n & 127]; n >>= 7
    while n: b.insert(0, n & 127 | 128); n >>= 7
    return bytes(b)
def midi(path, notes, bpm, prog, ch=0, bank=0, bend=None):
    ev = [(0, 0, bytes([0xC0 | ch, prog])), (0, 0, bytes([0xB0 | ch, 91, 0])), (0, 0, bytes([0xB0 | ch, 93, 0]))]
    for t, d, p, v in notes: a = max(0, round(t * 480)); ev += [(a, 2, bytes([0x90 | ch, p, int(np.clip(v, 1, 127))])), (a + max(20, round(d * 480)), 1, bytes([0x80 | ch, p, 0]))]
    ev.sort(key=lambda e: e[:2]); u = round(6e7 / bpm); b = b'\x00\xff\x51\x03' + struct.pack('>I', u)[1:]; last = 0
    for t, _, m in ev: b += var(t - last) + m; last = t
    b += b'\x00\xff\x2f\x00'; open(path, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, 480) + b'MTrk' + struct.pack('>I', len(b)) + b)
class Song:
    def __init__(s, bpm, bars, seed=1): s.bpm, s.bars, s.beat = bpm, bars, 60 / bpm; s.L = round(bars * 4 * s.beat * SR); s.N = s.L + 5 * SR; s.st = {}; s.r = random.Random(seed); s.mix = np.zeros((2, s.N), 'f4')
    def add(s, k, t, d, p, v=90, hum=.012):
        for q in (p if isinstance(p, (list, tuple)) else [p]): s.st.setdefault(k, []).append((max(0, t + s.r.gauss(0, hum)), d, q, v + s.r.gauss(0, 5)))
    def play(s, k, prog, gain, pan=0, fx=(), ch=0, wet=0, hum=1, notes=None):
        with tempfile.TemporaryDirectory() as t:
            midi(f'{t}/a.mid', notes or s.st[k], s.bpm, prog, ch); subprocess.run(['fluidsynth', '-ni', '-g', '0.7', '-R', '0', '-C', '0', '-r', str(SR), '-F', f'{t}/a.wav', SF2, f'{t}/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); a = sf.read(f'{t}/a.wav', dtype='f4')[0].T
        o = np.zeros((2, s.N), 'f4'); n = min(s.N, a.shape[1]); o[:, :n] = a[:, :n]; return s.put(o, gain, pan, fx, wet)
    def put(s, o, gain, pan=0, fx=(), wet=0, ref=None):
        if fx: o = Pedalboard(list(fx))(o, SR)
        act = np.abs(o).max(0) > 1e-3; rms = np.sqrt((o[:, act] ** 2).mean()) if act.any() else 1; o = o * (gain / (rms + 1e-6))
        o = o * np.array([[min(1, 1 - pan)], [min(1, 1 + pan)]], 'f4'); return o, wet
# synthesised pieces
def env(n, a, d): t = np.arange(n) / SR; return np.clip(t / a, 0, 1) * np.exp(-np.maximum(0, t - a) / d)
def boom(sec=3.2, f=46, seed=0):
    n = int(sec * SR); t = np.arange(n) / SR; fr = f * (1 + 2.6 * np.exp(-t * 26)); x = np.sin(TAU * np.cumsum(fr) / SR) * env(n, .002, .75); r = np.random.default_rng(seed); x += Pedalboard([LowpassFilter(900)])((r.normal(size=n) * env(n, .001, .16)).astype('f4'), SR) * .9; return np.tanh(x * 2.2)
def braam(sec=3.4, m=26, seed=0):
    """the horn of a ship that is far too big"""
    n = int(sec * SR); t = np.arange(n) / SR; f = 440 * 2 ** ((m - 69) / 12); r = np.random.default_rng(seed); x = np.zeros(n)
    for mult, w in ((1, 1), (2, .8), (3, .35), (1.5, .5)):
        for k in range(5): x += w * (((t * f * mult * (1 + r.normal() * .005) + r.random()) % 1) * 2 - 1) * .3
    cut = 1 - np.exp(-t * 3.5); lo = Pedalboard([LowpassFilter(260)])(x.astype('f4'), SR); hi = Pedalboard([LowpassFilter(1900), PeakFilter(700, 5, 1)])(x.astype('f4'), SR); y = (lo + hi * cut * np.exp(-t * .9) * .9) * np.clip(t / .07, 0, 1) * np.clip((sec - t) / 1.1, 0, 1); return np.tanh(y * 2.4)
def clang(seed=0, sec=1.4, f=180):
    n = int(sec * SR); t = np.arange(n) / SR; r = np.random.default_rng(seed); x = sum(np.sin(TAU * f * q * t + r.random() * 6) * np.exp(-t * (3 + i * 1.5)) / (1 + i * .25) for i, q in enumerate((1, 1.48, 2.13, 2.9, 3.77, 5.1, 6.6))); return np.tanh((x + r.normal(size=n) * np.exp(-t * 60) * 3) * .7)
def hiss(sec, seed=0): n = int(sec * SR); r = np.random.default_rng(seed); t = np.linspace(0, 1, n); return Pedalboard([HighpassFilter(500), LowpassFilter(6500)])((r.normal(size=n) * t ** 3).astype('f4'), SR)
def saw16(song, seq, bars, oct_=-12, cut=700):
    """a sequenced saw bass, the engine room"""
    o = np.zeros(song.N, 'f4')
    for t, d, p, v in seq:
        i = int(t * song.beat * SR); n = int(d * song.beat * SR); tt = np.arange(n) / SR; f = 440 * 2 ** ((p + oct_ - 69) / 12); x = sum(((tt * f * q) % 1) * 2 - 1 for q in (1, 1.006, .994)) * np.clip(np.minimum(tt / .004, (n / SR - tt) / .01), 0, 1) * np.exp(-tt * 5); o[i:i + n] += (x * v / 100).astype('f4')[:max(0, song.N - i)]
    return o
def lay(song, hits):
    o = np.zeros((2, song.N), 'f4')
    for t, x, g, p in hits: i = int(t * song.beat * SR); n = min(len(x), song.N - i); o[0, i:i + n] += x[:n] * g * min(1, 1 - p); o[1, i:i + n] += x[:n] * g * min(1, 1 + p)
    return o
def finish(s, parts, out, lufs):
    dry = np.zeros((2, s.N), 'f4'); send = np.zeros((2, s.N), 'f4')
    for o, w in parts: dry += o; send += o * w
    def fold(a): b = a[:, :s.L].copy(); b[:, :s.N - s.L] += a[:, s.L:]; return b
    dry, send = fold(dry), fold(send); two = np.concatenate([send, send], 1); rev = Pedalboard([HighpassFilter(170), Reverb(.86, .35, 1, 0, 1), LowpassFilter(6500)])(two, SR)[:, s.L:]
    m = dry + rev * .55; two = np.concatenate([m, m, m[:, :SR]], 1); two = Pedalboard([HighpassFilter(36), LowShelfFilter(75, -9), PeakFilter(200, 1.5, .7), HighShelfFilter(1800, 4), HighShelfFilter(7000, 1.5), Compressor(-17, 2.2, 18, 160), Gain(6.5), Limiter(-1.2, 120)])(two, SR)
    y = two[:, s.L:s.L * 2 + int(.35 * SR)]; sf.write(out + '.tmp.wav', y.T, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', out + '.tmp.wav', '-af', f'volume={lufs}dB', '-ar', '44100', out], check=True); os.remove(out + '.tmp.wav'); print(out, 'loop', round(s.L / SR, 4), 's')
CAB = lambda d=18: (HighpassFilter(95), PeakFilter(700, 3, .8), Distortion(d), LowpassFilter(5200), PeakFilter(2400, 3, .9), PeakFilter(380, -3, .9), Compressor(-16, 3, 4, 80))
def power(p): return [p, p + 7, p + 12]
def drums(s, bar, pat, v=100):
    """pat: dict of 16-step strings, x = hit, X = accent"""
    key = dict(k=36, s=38, h=42, o=46, c=49, r=51, t=45, f=41, K=35, b=57, p=53)
    for n, st in pat.items():
        for i, c in enumerate(st):
            if c != '.': s.add('kit', bar * 4 + i / 4, .2, key[n], v * (1.12 if c == 'X' else .82), .006)
def taiko(s, bar, st, v=105):
    for i, c in enumerate(st):
        if c != '.': s.add('taiko', bar * 4 + i / 4, .5, {'X': 36, 'x': 41, 'o': 45, '-': 48}[c], v * {'X': 1.15, 'x': .9, 'o': .75, '-': .55}[c], .012); c in 'X' and s.add('timp', bar * 4 + i / 4, .9, 38, v * .9)
def stage():
    s = Song(138, 48, 3); D = 38; rif = [0, 0, 12, 0, 0, 3, 0, 1, 0, 0, 12, 0, 6, 5, 3, 1]; parts = []; hits = []
    # i  -  bVI - iv - bII : the flat second is what keeps it threatening
    prog = [0, 0, -4, 1]; ch = {0: (50, 57, 62, 65), -4: (46, 58, 62, 65), 1: (51, 58, 63, 67), 5: (55, 58, 62, 67), 7: (45, 57, 61, 64), 3: (53, 57, 60, 65)}
    def ost(b, root, v=92):
        for i in range(16): s.add('low', b * 4 + i / 4, .2, 38 + root + rif[i] * (1 if root == 0 else (1 if rif[i] in (0, 12) else 0)), v * (1.15 if i % 4 == 0 else .8)); i % 2 == 0 and s.add('cel', b * 4 + i / 4, .22, 50 + root + (0, 0, 3, 0, 0, 1, 0, 7)[i // 2], v * (1.1 if i % 8 == 0 else .8))
    # 0-7: the convoy. 8-23: contact. 24-31: the dark middle. 32-47: full assault
    for b in range(48):
        root = prog[(b // 2) % 4]; sec = 0 if b < 8 else 1 if b < 24 else 2 if b < 32 else 3
        seq = [(b * 4 + i / 4, .24, 38 + root + (12 if i % 16 in (3, 11) else 0), 100 if i % 4 == 0 else 62) for i in range(16)]; s.st.setdefault('saw', []).extend(seq if sec != 2 else seq[::4])
        if sec == 0: taiko(s, b, 'X..x..x.X..x.oxx' if b % 2 else 'X..x..x.X..x....'); ost(b, root, 74 if b < 4 else 88); drums(s, b, dict(h='x.x.x.x.x.x.x.x.') if b >= 4 else {}, 62)
        if sec == 1: taiko(s, b, 'X..x..X.X..x.oxx' if b % 4 == 3 else 'X..x..X.X..x..x.'); ost(b, root, 98); drums(s, b, dict(k='X..x..X.x..x..X.' , s='....X.......X...', h='x.x.x.x.x.x.x.x.') if b % 4 != 3 else dict(k='X..x..X.x..x....', s='....X.....x.XxXX', h='x.x.x.x.x.x.....'), 96)
        if sec == 2: taiko(s, b, 'X.......X.....x.' if b < 30 else 'X...X...x.x.xxxx'); [s.add('trem', b * 4, 4, n, 62 + (b - 24) * 5, .0) for n in (ch[root][0] + 12, ch[root][2] + 12, ch[root][0] + 13)] if b % 2 == 0 or b > 27 else None
        if sec == 3: taiko(s, b, 'X.xxX.xxX.xxXoxo' if b % 4 == 3 else 'X.x.X.x.X.x.X.xx'); ost(b, root, 108); drums(s, b, dict(k='XxxxXxxxXxxxXxxx' if b >= 40 else 'X.xxX.xxX.xxX.xx', s='....X.......X...' if b % 4 != 3 else '....X..xX.X.XXXX', r='x...x...x...x...'), 100)
        if sec in (1, 3):
            for i, L in ((0, .22), (.75, .22), (1.5, .45), (2.5, .22), (3.25, .3)) if b % 2 == 0 else ((0, .22), (.75, .22), (1.5, .45), (2.25, .2), (2.5, .2), (3, .9)): s.add('gtr', b * 4 + i, L, power(D - 12 + root + 12 * (0) + (1 if b % 2 and i == 3 else 0)), 108)
        if sec == 3 or (sec == 1 and b >= 16): [s.add('choir', b * 4, 3.9 if sec == 3 else 7.8, n, 84 if sec == 3 else 72, .02) for n in ch[root]] if sec == 3 or b % 2 == 0 else None
        if sec and b % 2 == 0: [s.add('brs', b * 4 + t, .35, [n - 12 for n in ch[root][:3]], 112) for t in ((0, 1.5) if sec != 2 else (0,))]
        if b in (8, 24, 32, 40, 0): drums(s, b, dict(c='X...............', b='x...............'), 104)
    # horns: a slow call, mostly steps and a tritone; low register on purpose
    call = [(0, 3, 50), (3, 1, 53), (4, 3.5, 51), (8, 2, 50), (10, 1, 48), (11, 1, 50), (12, 4, 45), (16, 3, 50), (19, 1, 53), (20, 2, 56), (22, 2, 55), (24, 3, 53), (27, 1, 51), (28, 4, 50)]
    for o in (8, 16): [s.add('horn', o * 4 + t, d, p if o == 8 else p, 96, .02) for t, d, p in call]
    lead = [(0, 3, 62), (3, 1, 65), (4, 3.5, 63), (8, 1.5, 62), (9.5, 1.5, 60), (11, 1, 58), (12, 4, 57), (16, 2, 62), (18, 1, 65), (19, 1, 67), (20, 3, 68), (23, 1, 67), (24, 2, 65), (26, 2, 63), (28, 4, 62)]
    for o in (32, 40): [(s.add('horn', o * 4 + t, d, p, 108, .02), s.add('strl', o * 4 + t, d, [p, p + 12], 92, .02), s.add('tbn', o * 4 + t, d, p - 12, 100, .02)) for t, d, p in lead]
    for b in (0, 4, 8, 16, 24, 26, 28, 30, 32, 40): hits.append((b * 4, boom(seed=b), 1, 0))
    for b in (24, 26, 28, 30): hits.append((b * 4, braam(3.3, 26 if b != 30 else 27, b), .75, 0))
    for b in (0, 4): hits.append((b * 4 + .01, braam(3.0, 26, b + 50), .42, 0))
    for b in range(48): (b % 2 == 1) and hits.append((b * 4 + 2, clang(b % 5, 1.2, (150, 196, 233, 174, 131)[b % 5]), .2, (-.5, .5)[b // 2 % 2]))
    for b in (7, 23, 31, 39): hits.append((b * 4, hiss(4 * s.beat, b), .35, 0))
    sus = (Chorus(.4, .2, 9, 0, .3),)
    jobs = [('low', 48, .060, -.12, (HighpassFilter(50), Compressor(-22, 3, 5, 80), HighShelfFilter(3000, 3)), .35), ('cel', 48, .045, .3, (HighpassFilter(110),), .4), ('taiko', 116, .115, 0, (HighpassFilter(45), PeakFilter(130, 3, .8), Compressor(-20, 3, 6, 110), HighShelfFilter(1800, 6)), .38), ('timp', 47, .05, .1, (), .5), ('gtr', 30, .062, -.75, CAB(16), .06), ('gtrR', 29, .062, .75, CAB(22), .06), ('choir', 52, .050, 0, (HighpassFilter(160), HighShelfFilter(3500, -2)), .8), ('brs', 61, .06, .15, (LowpassFilter(4200), Distortion(5)), .6), ('horn', 60, .068, -.2, (PeakFilter(600, 2, .8), LowpassFilter(3600)), .75), ('tbn', 57, .05, .25, (LowpassFilter(3200),), .6), ('strl', 48, .05, .1, (HighpassFilter(200), LowpassFilter(6500)), .7), ('trem', 44, .05, 0, (HighpassFilter(160),), .7)]
    return s, jobs, hits
def boss():
    s = Song(164, 48, 8); hits = []; ch = {0: (48, 55, 60, 63), -4: (44, 56, 60, 63), 1: (49, 56, 61, 65), -2: (46, 58, 62, 65), 5: (53, 56, 60, 65), 7: (43, 55, 59, 65)}; prog = [0, 0, 1, 0, -4, -2, 1, 7]
    for b in range(48):
        root = prog[b % 8]; sec = 0 if b < 8 else 1 if b < 24 else 2 if b < 32 else 3; c = ch[root]
        rf = [(0, .2), (.5, .2), (.75, .2), (1.5, .2), (1.75, .2), (2.5, .2), (3, .2), (3.25, .2), (3.5, .4)] if b % 2 == 0 else [(0, .2), (.5, .2), (.75, .2), (1.5, .2), (1.75, .2), (2.25, .2), (2.5, .2), (3, .9)]
        if sec != 2: [s.add('gtr', b * 4 + t, d, power(24 + root + (1 if t == 3.5 or (b % 2 and t == 3) else 0) + 0), 112) for t, d in rf]
        # strings run without rest: a figure that turns on itself (root, minor third, tritone)
        fig = [c[2], c[3], c[2] + 7, c[3], c[2] + 6, c[3], c[2] + 7, c[2] + 1]
        for i in range(16): s.add('run', b * 4 + i / 4, .22, fig[i % 8] + (12 if sec == 3 and i >= 8 else 0), (92 if i % 4 == 0 else 66) * (1 if sec != 2 else .8)); s.st.setdefault('saw', []).append((b * 4 + i / 4, .24, 36 + root, 100 if i % 4 == 0 else 60))
        taiko(s, b, {0: 'X..x..X...x.X.xx', 1: 'X..xX..xX..xX.xx', 2: 'X.......x.......', 3: 'XxxoXxxoXxxoXoXo'}[sec])
        if sec == 1: drums(s, b, dict(k='X.xxX.xxX.xxX.xx', s='....X.......X...' if b % 4 != 3 else '....X...X.X.XxXX', h='x.x.x.x.x.x.x.x.'), 100)
        if sec == 0: drums(s, b, dict(k='X.....x.X.....x.', s='........X.......' if b < 6 else '........X.x.XXXX', r='x...x...x...x...'), 92)
        if sec == 2: drums(s, b, dict(p='x...x...x...x...') if b < 30 else dict(s='x.x.x.x.xxxxXXXX'), 70)
        if sec == 3: drums(s, b, dict(k='XxxxXxxxXxxxXxxx', s='..X...X...X...X.' if b < 40 else '....X.......X..X', c='X.......x.......' if b % 2 == 0 else 'x...............'), 102)
        # choir: shouted stabs, then held
        if sec in (0, 1): [s.add('choir', b * 4 + t, d, c, 112, .01) for t, d in (((0, .5), (1.5, .5), (3, .8)) if b % 2 == 0 else ((0, 3.6),))]
        if sec == 2: [s.add('organ', b * 4, 3.95, (c[0] - 12, c[0], c[2], c[3]), 78, 0), s.add('choir', b * 4, 3.9, c, 60 + (b - 24) * 5, .02)]
        if sec == 3: [s.add('choir', b * 4, 3.9, [n + (12 if n < 52 else 0) for n in c], 104, .01), s.add('organ', b * 4, 3.95, (c[0], c[2], c[3] + 12), 84, 0)]
        if sec in (1, 3) or b % 4 == 0: [s.add('brs', b * 4 + t, .3, [n - 12 for n in c[:3]], 116) for t in (0, .75, 1.5)]
        if b in (0, 8, 16, 24, 32, 40): drums(s, b, dict(c='X...............', b='X...............'), 108); hits.append((b * 4, boom(3, 44, b), 1, 0))
        b % 4 == 2 and hits.append((b * 4 + 2, clang(b % 7, 1.3, (123, 165, 139)[b % 3]), .22, (-.5, .5)[b % 8 // 4]))
    m1 = [(0, 1.5, 55), (1.5, 1.5, 60), (3, 1, 63), (4, 3, 62), (7, 1, 60), (8, 1.5, 61), (9.5, 1.5, 60), (11, 1, 56), (12, 4, 55), (16, 1.5, 56), (17.5, 1.5, 60), (19, 1, 63), (20, 2, 65), (22, 2, 62), (24, 1.5, 61), (25.5, 1.5, 65), (27, 1, 68), (28, 2, 67), (30, 2, 65)]
    for o in (8, 16): [(s.add('horn', o * 4 + t, d, p, 108, .01), s.add('tbn', o * 4 + t, d, p - 12, 102, .01)) for t, d, p in m1]
    for o in (32, 40): [(s.add('horn', o * 4 + t, d, p, 116, .01), s.add('strl', o * 4 + t, d, [p + 12, p + 24] if o == 40 else [p, p + 12], 100, .01), s.add('tbn', o * 4 + t, d, p - 12, 108, .01)) for t, d, p in m1]
    for b in (24, 26, 28, 30): hits.append((b * 4, braam(2.9, 24 if b < 28 else 25, b), .8, 0)); s.add('bell', b * 4, 6, 48, 100)
    for b in (7, 23, 31): hits.append((b * 4, hiss(4 * s.beat, b), .4, 0))
    jobs = [('run', 48, .050, .2, (HighpassFilter(170), Compressor(-22, 3, 4, 70), HighShelfFilter(3500, 3)), .35), ('taiko', 116, .11, 0, (HighpassFilter(45), PeakFilter(130, 3, .8), Compressor(-20, 3, 6, 110), HighShelfFilter(1800, 6)), .32), ('timp', 47, .045, .1, (), .5), ('gtr', 30, .070, -.78, CAB(18), .05), ('gtrR', 29, .070, .78, CAB(24), .05), ('choir', 52, .066, 0, (HighpassFilter(150), Compressor(-20, 2.5, 8, 120)), .75), ('organ', 19, .040, 0, (HighpassFilter(70), LowpassFilter(5200)), .6), ('brs', 61, .058, .15, (LowpassFilter(4200), Distortion(6)), .5), ('horn', 60, .070, -.2, (PeakFilter(600, 2, .8), LowpassFilter(3800)), .65), ('tbn', 57, .052, .25, (LowpassFilter(3400),), .55), ('strl', 48, .052, .1, (HighpassFilter(200), LowpassFilter(7000)), .6), ('bell', 14, .035, 0, (LowpassFilter(3000),), .9)]
    return s, jobs, hits
if __name__ == '__main__':
    s, jobs, hits = dict(stage=stage, boss=boss)[sys.argv[1]](); s.st['gtrR'] = [(t + .012, d, p, v * .96) for t, d, p, v in s.st['gtr']]
    with ThreadPoolExecutor(3) as ex: parts = list(ex.map(lambda j: s.play(j[0], j[1], j[2], j[3], j[4], wet=j[5]), jobs)); parts.append(ex.submit(lambda: s.play('kit', 16, .085, 0, (PeakFilter(400, -3, .8), Compressor(-18, 3.5, 6, 90), HighShelfFilter(6000, 2)), ch=9, wet=.14)).result())
    saw = saw16(s, s.st['saw'], s.bars); parts.append(s.put(np.stack([saw, saw]), .060, 0, (Distortion(9), LowpassFilter(950), LowShelfFilter(90, 3)), 0)); parts.append(s.put(lay(s, hits), .060, 0, (), .45)); finish(s, parts, sys.argv[2], -3.5)
