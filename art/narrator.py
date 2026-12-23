"""The narrator's voice for the film scenes. Takes the raw synthetic reading (art/voice/<scene>_<lang>.flac), cuts it into
lines and gives each one the place it is heard in: python3 art/narrator.py → public/cinema/<scene>_<lang>.mp3 + timings.
Behind the narrator: real voices from "Super Dialogue Audio Pack V1" by Dillon Becker (CC BY 4.0, dillonbecker.com), cut and filtered
here into radio calls and breaths; the credit is in the game's options and must stay.
Raw readings: Italian = Supertonic 3, speaker 1 (OpenRAIL-M); English = Kokoro, bf_emma (Apache 2.0)."""
import json, os, subprocess
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
HERE = os.path.dirname(os.path.abspath(__file__)); SR = 44100; rng = np.random.default_rng(7)
def band(a, lo=None, hi=None, n=2):
    if lo: a = sosfilt(butter(n, lo, 'hp', fs=SR, output='sos'), a)
    if hi: a = sosfilt(butter(n, hi, 'lp', fs=SR, output='sos'), a)
    return a
def peak(a, f0, db, q=1.):       # one band of an equaliser
    A = 10 ** (db / 40); w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * q); c = np.cos(w); b0, b1, b2, a0, a1, a2 = 1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A
    return sosfilt(np.array([[b0 / a0, b1 / a0, b2 / a0, 1, a1 / a0, a2 / a0]]), a)
def shift(a, semis): return np.interp(np.arange(0, len(a), 2 ** (semis / 12)), np.arange(len(a)), a)       # slower and lower, like tape
def squeeze(a):                  # an even level, the way a close microphone is mixed
    e = np.sqrt(np.maximum(sosfilt(butter(1, 12, 'lp', fs=SR, output='sos'), a * a), 1e-9)); return a * np.minimum(1, (np.maximum(e, 1e-4) / .07) ** -.45)
def body(a):                     # warmth, less of the hard synthetic edge, a hair of drift and doubling
    a = band(a, 70); a = peak(a, 190, 2.6, .8); a = peak(a, 3300, -2.4, 1.1); a = peak(a, 6800, -3.5, 1.6); a = squeeze(a); a = np.tanh(a * 1.5) / 1.5
    n = np.arange(len(a)); drift = 26 * np.sin(2 * np.pi * n / SR * .31) + 9 * np.sin(2 * np.pi * n / SR * 1.13 + 1); a = np.interp(n + drift, n, a)       # the pitch never sits still
    d = np.interp(n - .013 * SR - 34 * np.sin(2 * np.pi * n / SR * .23), n, a, left=0); return a + .11 * band(d, 300, 5000)
def room(sec, pre, dark, early=()):      # an impulse: early reflections, then a darkening tail
    n = int(sec * SR); t = np.arange(n) / SR; tail = rng.normal(size=n) * 10 ** (-3 * t / sec); tail = band(tail, 160, dark); tail *= np.clip(t / .012, 0, 1); tail /= np.sqrt((tail ** 2).sum()); o = np.zeros(n + int(pre * SR)); o[int(pre * SR):] = tail
    for ms, g in early: o[int(ms * SR / 1000)] += g
    return o
def wet(a, ir, k, extra): b = np.concatenate([a, np.zeros(int(extra * SR))]); return b + k * fftconvolve(b, ir)[:len(b)]
def breath(sec=.34, g=.011): n = int(sec * SR); return band(rng.normal(size=n), 900, 5200) * np.sin(np.linspace(0, np.pi, n)) ** 1.7 * g
def radio(a): a = band(band(a, 480, 2900, 4), 480, 2900); a = np.tanh(a * 7) * .16; return a + band(rng.normal(size=len(a)), 900, 3000) * .004 * (.6 + .4 * np.sin(np.arange(len(a)) / 900))
CLOSE = room(.55, .008, 4200, ((7, .20), (13, .13), (21, .09))); PLAIN = room(2.4, .03, 3000); VOID = room(5.5, .06, 1900); HALL = room(3.4, .045, 3600, ((31, .22), (52, .17), (83, .12))); HELM = room(.16, .001, 5200, ((2, .42), (4.4, .30), (7.1, .2)))
def moon(a): return wet(wet(a, CLOSE, .20, .2), PLAIN, .15, 2.)
def rift(a, at):                 # from `at` on, something else speaks under the narrator
    b = wet(wet(a, CLOSE, .2, .2), VOID, .30, 4.); i = int(at * SR); low = shift(a[i:], -7); low = np.concatenate([np.zeros(i + int(.05 * SR)), band(low, 60, 1500)])[:len(b)]; low = np.concatenate([low, np.zeros(len(b) - len(low))]); b = b + .42 * low + .5 * fftconvolve(low, VOID)[:len(b)]
    swell = fftconvolve(a[i:i + int(.5 * SR)], VOID)[:int(1.5 * SR)][::-1] * np.linspace(0, 1, int(1.5 * SR)) ** 2 * .30; s = i - len(swell); swell = swell[max(0, -s):]; s = max(0, s); b[s:s + len(swell)] += swell; return b      # the tail runs backwards into the words
def roll(a, at):                 # the names come back over the radio
    b = moon(a); r = radio(a[int(at * SR):]); out = np.concatenate([b, np.zeros(SR)])
    for d, g in ((.42, .22), (.95, .12)): i = int((at + d) * SR); e = min(len(out), i + len(r)); out[i:e] += r[:e - i] * g
    return out
def helmet(a): return wet(peak(band(a, 120, 6500), 1150, 4, 1.3), HELM, .55, .3)
def hangar(a): return wet(wet(a, CLOSE, .15, .2), HALL, .34, 3.)
#  scene: language → lines (from, to, place, seconds into the line where the effect starts), starts on the film's clock
SCENES = {'c1_open': dict(at=(2.2, 9.6, 17.0, 26.6, 30.2),
  it=((.5, 4.55, moon), (5.12, 8.6, rift, 2.05), (10.12, 17.3, roll, 3.2), (19.0, 20.1, helmet), (20.56, 24.4, hangar)),
  en=((0, 3.6, moon), (4.2, 6.6, rift, 1.15), (7.16, 13.4, roll, 3.2), (13.9, 15.12, helmet), (15.15, 18.75, hangar)))}
#  scene: (file, place, second, second at which it is cut or None, level). Each call dies with its ship's engine (SQUAD in cinema.js)
BEHIND = {'c1_open': (('confirmation_7_karen', 'radio', 16.55, None, .8), ('miscellaneous_8_sean', 'radio', 21.25, 22.0, .75), ('miscellaneous_6_ian', 'radio', 21.95, 22.7, .9), ('miscellaneous_7_alex', 'radio', 22.80, 23.4, .8),
  ('miscellaneous_19_karen', 'radio', 23.86, 24.2, .8), ('miscellaneous_17_meghan', 'radio', 24.45, 25.0, .9), ('miscellaneous_17_sean', 'helmet', 25.95, None, .10), ('miscellaneous_17_ian', 'helmet', 28.1, None, .10))}
def behind(mix, scene):
    for f, place, at, cut, g in BEHIND.get(scene, ()):
        a, sr = sf.read(f'{HERE}/voice/radio/{f}.flac'); a = a if a.ndim == 1 else a.mean(1); a = resample_poly(a, SR, sr) if sr != SR else a; a = a / np.abs(a).max() * .5
        if place == 'helmet': w = helmet(band(a, 200, 3800))
        else:                    # the open channel hisses a moment before the call, and clicks shut
            a = np.concatenate([np.zeros(int(.12 * SR)), a, np.zeros(int(.12 * SR))]); w = radio(a) + band(rng.normal(size=len(a)), 1200, 2800) * .010
            if cut: w = w[:int((cut - at) * SR)]
            k = int(.004 * SR); w[-k:] *= np.linspace(1, 0, k); w = wet(np.concatenate([w, band(rng.normal(size=int(.03 * SR)), 1500, 3000) * .05]), PLAIN, .10, 1.2)
        i = int(at * SR); w = w[:len(mix) - i]; mix[i:i + len(w)] += w * g
if __name__ == '__main__':
    for name, sc in SCENES.items():
        for lang in ('it', 'en'):
            a, sr = sf.read(f'{HERE}/voice/{name}_{lang}.flac'); a = resample_poly(a, SR, sr) if sr != SR else a; a = a / np.abs(a).max() * .5; end = []; mix = np.zeros(int(44 * SR))
            for at, (x, y, place, *arg) in zip(sc['at'], sc[lang]):
                w = a[int(x * SR):int(y * SR)].copy(); k = int(.02 * SR); w[:k] *= np.linspace(0, 1, k); w[-k:] *= np.linspace(1, 0, k); w = place(body(w), *arg); i = int(at * SR); mix[i:i + len(w)] += w[:len(mix) - i]; end.append(round(at + y - x, 2))
                b = breath(); j = i - len(b) - int(.05 * SR); mix[j:j + len(b)] += b
            peak_ = np.abs(mix).max(); behind(mix, name); mix = np.clip(mix, -peak_, peak_)
            mix *= .82 / np.abs(mix).max(); sf.write('/tmp/n.wav', mix, SR); out = f'{HERE}/../public/cinema/{name}_{lang}.mp3'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/n.wav', '-ac', '1', '-b:a', '72k', out], check=True); print(name, lang, sc['at'], end, os.path.getsize(out) // 1024, 'KB')
