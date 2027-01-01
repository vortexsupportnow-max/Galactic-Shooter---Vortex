"""La Voce, male and very deep (owner, 1 Jan 2027: "una voce supercupa che fa paura"). One voice only, never a second one under it.
Raw reading (Supertonic 3, OpenRAIL-M) -> pitch and chest size down -> saturation -> dark space."""
import numpy as np, soundfile as sf, subprocess, sys, os, tempfile
from pedalboard import Pedalboard, Compressor, LowShelfFilter, HighShelfFilter, HighpassFilter, LowpassFilter, PeakFilter, Distortion, Reverb, Gain, Limiter, Delay, Chorus
SR = 44100
def shift(a, sr, semi, chest):
    """semi: voice pitch; chest: how much bigger the body gets (semitones on the formants)"""
    with tempfile.TemporaryDirectory() as t:
        sf.write(f'{t}/a.wav', a, sr)
        # first slow down the whole thing (pitch and body together), then bring pitch alone to its place
        k = 2 ** (-chest / 12); p = 2 ** (-(semi - chest) / 12)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{t}/a.wav', '-af', f'asetrate={sr}*{k},aresample={SR},rubberband=tempo={1 / k}:pitch={p}:formant=preserved:transients=smooth', f'{t}/b.wav'], check=True)
        return sf.read(f'{t}/b.wav')[0]
def space(a, room, damp, wet, pre=0.05, tail=2.2):
    a = np.concatenate([a, np.zeros(int(tail * SR))]).astype('f4'); st = np.stack([a, a]); d = np.concatenate([np.zeros((2, int(pre * SR)), 'f4'), st], 1)[:, :st.shape[1]]
    w = Pedalboard([HighpassFilter(90), Reverb(room, damp, 1, 0, 1), LowpassFilter(2600)])(d, SR); return st + w * wet
def finish(s, lufs=-16):
    s = Pedalboard([Limiter(-2)])(s.astype('f4'), SR); r = np.sqrt((s ** 2).mean()); return np.clip(s * (10 ** (lufs / 20) / r) * 0.9, -0.97, 0.97)
def grit(a, hz=0, depth=0):
    """a rasp at the bottom of the throat: amplitude shaken at the speed of vocal fry, only on the voiced body"""
    t = np.arange(len(a)) / SR; return a * (1 - depth * (0.5 + 0.5 * np.sign(np.sin(TAU * hz * t)) * 0.6 + 0.2 * np.sin(TAU * hz * 2.03 * t))) if hz else a
TAU = np.pi * 2
STYLES = {
    'generale': dict(sid=6, semi=4, chest=2.5, rasp=(0, 0), fx=[HighpassFilter(45), LowShelfFilter(140, 5), PeakFilter(320, -3, 1), Compressor(-26, 5, 3, 90), Distortion(9), LowpassFilter(6500), PeakFilter(2600, 3, 0.8)], room=(0.55, 0.6, 0.35)),
    'abisso': dict(sid=9, semi=6, chest=3.2, rasp=(0, 0), fx=[HighpassFilter(32), LowShelfFilter(110, 6), PeakFilter(280, -5, 0.9), Compressor(-26, 5, 3, 110), Distortion(7), LowpassFilter(6200), PeakFilter(2300, 7, 0.7)], room=(0.95, 0.4, 0.22)),
    'titano': dict(sid=7, semi=5, chest=2.2, rasp=(39, 0.22), fx=[HighpassFilter(60), LowShelfFilter(150, 4), Compressor(-28, 8, 2, 70), PeakFilter(300, -5, 0.9), Distortion(12), LowpassFilter(5200), PeakFilter(2000, 7, 0.9), Delay(0.011, 0.3, 0.22)], room=(0.7, 0.4, 0.35)),
}
def voice(path, style):
    q = STYLES[style]; a, sr = sf.read(path); a = a / np.abs(a).max() * 0.7; b = shift(a, sr, q['semi'], q['chest']); b = grit(b, *q['rasp']); b = Pedalboard(q['fx'])(b.astype('f4'), SR); b = b / np.abs(b).max() * 0.6; return finish(space(b, *q['room']).T)
if __name__ == '__main__': sf.write(sys.argv[3], voice(sys.argv[1], sys.argv[2]), SR)
