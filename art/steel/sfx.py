"""Every sound of the fight, synthesised: low, dry, metallic. `python sfx.py OUTDIR` writes wavs."""
import numpy as np, soundfile as sf, sys
from pedalboard import Pedalboard, Compressor, LowShelfFilter, HighShelfFilter, HighpassFilter, LowpassFilter, PeakFilter, Distortion, Reverb, Gain, Limiter, Delay
SR = 44100; TAU = np.pi * 2; O = sys.argv[1]; R = np.random.default_rng(4)
T = lambda s: np.arange(int(s * SR)) / SR
nz = lambda t: R.normal(size=len(t)); ex = lambda t, d, a=.001: np.clip(t / a, 0, 1) * np.exp(-t / d)
def fl(x, *f): return Pedalboard(list(f))(x.astype('f4'), SR)
def sweep(t, f0, f1, d): f = f1 + (f0 - f1) * np.exp(-t / d); return np.sin(TAU * np.cumsum(f) / SR)
def out(n, x, peak=.8, room=0, tail=.6):
    x = np.asarray(x, 'f4')
    if room: x = np.concatenate([x, np.zeros(int(tail * SR), 'f4')]); x = x + fl(x, HighpassFilter(140), Reverb(.6, .5, 1, 0, 1)) * room
    x = fl(x, HighpassFilter(38)); k = min(len(x), 300); x[-k:] *= np.linspace(1, 0, k); sf.write(f'{O}/{n}.wav', x / np.abs(x).max() * peak, SR)
def blast(sec, f, crack, body, room):
    t = T(sec); a = np.tanh(sweep(t, f * 4, f, .05) * ex(t, body) * 2.4); b = fl(nz(t) * ex(t, body * .9), LowpassFilter(1400)) * 2.6; c = fl(nz(t) * ex(t, crack), HighpassFilter(900)) * .9; d = fl(nz(t) * ex(t, body * 2.4, .03) * (1 + .7 * np.sin(TAU * 11 * t + 2 * np.sin(TAU * 3 * t))), LowpassFilter(500)) * 1.6; return fl(a + b + c + d, Distortion(9), Compressor(-20, 4, 2, 90))
out('boomS', blast(.5, 70, .02, .09, 0), .7, .12, .3); out('boomM', blast(1.1, 52, .03, .22, 0), .85, .2); out('boomL', blast(2.4, 38, .05, .6, 0), .95, .3, 1.2)
t = T(.07); out('gun', fl(np.tanh(sweep(t, 420, 95, .012) * ex(t, .016) * 2) + fl(nz(t) * ex(t, .008), HighpassFilter(600), LowpassFilter(5200)) * .6, LowpassFilter(5000)), .5)
t = T(.16); out('lance', fl(np.tanh(sweep(t, 900, 110, .03) * ex(t, .045) * 2.2) + nz(t) * ex(t, .01) * .3, LowpassFilter(4200)), .5)
t = T(.2); out('ray', fl((((t * 88) % 1) * 2 - 1 + ((t * 88.9) % 1) * 2 - 1) * np.sin(np.pi * np.clip(t / .2, 0, 1)) ** .5 + nz(t) * .1, Distortion(12), LowpassFilter(1500)), .45)
t = T(.55); out('missile', fl(nz(t) * ex(t, .22, .03), PeakFilter(700, 9, 1), LowpassFilter(3200)) + sweep(t, 190, 70, .1) * ex(t, .09), .55); out('launch', fl(nz(t) * ex(t, .25, .02), PeakFilter(420, 9, 1), LowpassFilter(2400), Distortion(8)) + sweep(t, 150, 48, .08) * ex(t, .1) * 1.4, .7, .15)
t = T(.09); out('shotS', fl(np.tanh(sweep(t, 700, 210, .02) * ex(t, .022) * 2), LowpassFilter(3200)), .45); t = T(.18); out('shotM', fl(np.tanh(sweep(t, 430, 90, .03) * ex(t, .05) * 2.4) + nz(t) * ex(t, .012) * .4, LowpassFilter(2800)), .55)
t = T(.6); out('cannon', fl(np.tanh(sweep(t, 260, 44, .03) * ex(t, .13) * 3) + fl(nz(t) * ex(t, .05), LowpassFilter(3000)) * 1.6, Distortion(8)), .8, .22)
t = T(1.1); out('charge', fl((((np.cumsum(60 + 260 * (t / 1.1) ** 2) / SR) % 1) * 2 - 1) * (t / 1.1) ** 1.5 * (1 + .4 * np.sin(TAU * 26 * t)), Distortion(10), LowpassFilter(1900)), .6)
t = T(1.0); out('laser', fl((((t * 62) % 1) * 2 - 1 + ((t * 62.8) % 1) * 2 - 1 + ((t * 124.7) % 1) - .5) * ex(t, .5, .01) + nz(t) * ex(t, .3) * .5, Distortion(18), LowpassFilter(3000)), .8, .2)
t = T(.05); out('graze', fl(nz(t) * ex(t, .007), PeakFilter(4200, 10, 1.5), HighpassFilter(2000)), .3)
t = T(.35); out('medal', (np.sin(TAU * 1174 * t) + .6 * np.sin(TAU * 1760 * t) * (t > .03) + .3 * np.sin(TAU * 3340 * t)) * ex(t, .07), .3); t = T(.7); out('power', fl(sum(np.sin(TAU * f * t) * ex(np.clip(t - d, 0, 9), .16) * (t > d) for f, d in ((220, 0), (330, .07), (440, .14), (660, .21))), Distortion(6)), .5, .2)
t = T(1.6); hit = blast(1.6, 44, .06, .35, 0); alarm = fl(np.sign(np.sin(TAU * 311 * t)) * (np.sin(TAU * 7 * t) > 0) * np.exp(-t / .6), LowpassFilter(1800)) * .22; out('hit', hit + alarm, .95, .2)
t = T(2.6); out('bomb', blast(2.6, 34, .08, .8, 0) + fl(nz(t) * np.exp(-((t - .5) / .4) ** 2), LowpassFilter(900)) * 1.4, .95, .35, 1)
t = T(1.2); out('over', fl((((np.cumsum(55 + 170 * np.minimum(1, t / .5) ** 2) / SR) % 1) * 2 - 1 + ((np.cumsum(55.6 + 171 * np.minimum(1, t / .5) ** 2) / SR) % 1) * 2 - 1) * np.minimum(t / .05, 1) * np.exp(-np.clip(t - .5, 0, 9) / .25), Distortion(16), LowpassFilter(3600)) + sweep(t, 180, 40, .2) * ex(t, .3), .8, .25)
t = T(4.2); f = 196 * 2 ** ((np.sin(TAU * t / 1.4 - np.pi / 2) * .5 + .5) * 7 / 12); ph = np.cumsum(f) / SR; out('siren', fl((((ph) % 1) * 2 - 1 + ((ph * 1.007) % 1) * 2 - 1) * np.clip(t / .2, 0, 1) * np.clip((4.2 - t) / .6, 0, 1), Distortion(10), LowpassFilter(1500), PeakFilter(700, 5, 1)), .6, .5, 1)
t = T(1.3); out('alarm', fl(np.sign(np.sin(TAU * 233 * t)) * ((t * 3.1 % 1) < .5) * np.clip((1.3 - t) / .2, 0, 1), LowpassFilter(1300)), .35, .4)
def saw(t, f): return ((t * f) % 1) * 2 - 1
t = T(3.6); out('horn', fl(sum(saw(t, f * (1 + R.normal() * .004)) for f in (36.7, 36.7, 55, 73.4, 73.4, 110)) * np.clip(t / .15, 0, 1) * np.clip((3.6 - t) / 1.5, 0, 1), LowpassFilter(900), Distortion(10), LowpassFilter(1400)), .85, .5, 1.4)
t = T(.7); out('dive', fl(nz(t) * np.sin(np.pi * t / .7) ** 2, PeakFilter(900, 12, 2), LowpassFilter(2400)), .35); t = T(1.0); out('ram', fl(nz(t) * np.minimum(1, t / .3) ** 2 * np.exp(-np.clip(t - .4, 0, 9) / .2), LowpassFilter(1100), Distortion(12)) + sweep(t, 30, 90, .4) * np.exp(-t / .5), .9, .3)
t = T(4.5); x = sum(np.sin(TAU * f * t * (1 - .03 * t) + R.random() * 6) * np.exp(-t / d) for f, d in ((47, 2), (71, 1.6), (113, 1.2), (187, .9), (263, .6))) * (1 + .6 * np.sin(TAU * 5.3 * t + 3 * np.sin(TAU * .7 * t))); out('ship', fl(x + fl(nz(t) * np.exp(-t / 1.5), LowpassFilter(400)) * 2, Distortion(12), Compressor(-20, 4, 5, 100)), .95, .4, 1.4)
t = T(1.4); out('spell', fl(sum(np.sin(TAU * f * t) * np.exp(-t / .4) for f in (98, 147, 207, 311)) + nz(t) * ex(t, .02) * 2, Distortion(12), LowpassFilter(3000)), .7, .5, 1); t = T(.06); out('over_ui', np.sin(TAU * 520 * t) * ex(t, .012), .25); t = T(.18); out('click', fl(sweep(t, 300, 90, .02) * ex(t, .04) * 2 + nz(t) * ex(t, .006), LowpassFilter(4000)), .5)
