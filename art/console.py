"""The ship's console under the playfield: ability bays with sliding doors and the Overdrive tube.
The holes stay empty: hud.js paints what is inside (icon, light, plasma) and lays these frames over it."""
from abilities import *
NAVY = ramp('0a1230', '1b2e62', '3c5f9e', 'b4cdee'); DOOR = ramp('080e28', '111e4a', '20366e', '4a6cab'); BR = ramp('3a1c12', 'a8640f', 'f2b040', 'fff0c0')
def rbox(P, w, h, r): q = np.abs(P[:, :2]) - V(w - r, h - r); return ln(np.maximum(q, 0)) + np.minimum(q.max(1), 0) - r
def bay(n, k):               # n: 92 or 60 pixels wide; k: 0 doors shut … 1 open
    h = n / 2 - 1; o = h - (8 if n > 70 else 5); b = 2.3 if n > 70 else 1.5
    def S(P):
        m = M(len(P)); d = rbox(P, h, h, 9 if n > 70 else 6); hole = rbox(P, o, o, 6 if n > 70 else 4); q = np.abs(P) * V(1, 1, 0)
        cut = np.minimum(np.abs(np.abs(P[:, 0]) - o * .42), 99); face = slab(np.maximum(d, -hole), P[:, 2], 5, 2.2); m.add(np.maximum(face, np.minimum(1.1 - cut, 4.2 - P[:, 2]) - .3) * .8, .9, t=0)
        m.add(np.maximum(np.abs(hole - 1.2) - .9, np.abs(P[:, 2] - 4) - 1.6), .8, t=0); c = h - (5.6 if n > 70 else 4); m.add(ln((q - V(c, c, 0)) * V(1, 1, 1) + V(0, 0, 1) * (P[:, 2:] - 4.6)) - b, 1., t=2)
        if k < 1:            # two ribbed doors
            y = np.abs(P[:, 1]) - k * o; rib = .7 * np.sin(np.abs(y) * (1.0 if n > 70 else 1.5)); door = np.maximum(np.maximum(hole, .5 - y), P[:, 2] + 1.4 + rib); m.add(np.maximum(door, -4 - P[:, 2]) * .7, .95, t=1)
            m.add(np.maximum(np.maximum(np.abs(y - 2.6) - 1.2, np.abs(P[:, 0]) - o * .34), np.abs(P[:, 2]) - 1.2), 1., t=2)
        return m
    return S
def tube(w, h):              # a glass pipe between two brass collars, on a steel cradle
    def S(P):
        m = M(len(P)); x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; W, H = w / 2 - 1, h / 2 - 1; hole = rbox(P, W - 17, H - 6, 5)
        m.add(slab(np.maximum(rbox(P, W, H, 8), -hole), z, 4.4, 2.2) * .8, .9, t=0); m.add(np.maximum(np.abs(hole - 1) - .9, np.abs(z - 3.6) - 1.4), .8, t=0)
        for a, r, t in ((W - 14, H - 1.5, 2), (W - 8.4, H - 4, 1), (W - 4, H - 2.5, 2)): m.add(np.maximum(np.hypot(y, z * 1.3) - r, np.abs(x - a) - (1.9 if t == 2 else 3.6)) * .8, 1. if t == 2 else .8, t=t)
        return m
    return S
SPR = dict(bay=(4, 92, 92), bayS=(4, 60, 60), odTube=(1, 456, 44), odTubeS=(1, 228, 44))
def bake_console(k, i):
    n, w, h = SPR[k]; fn = tube(w, h) if k[0] == 'o' else bay(w, i / (n - 1)); return toimg(render(fn, w, h, 3, zt=14, steps=50), (NAVY, DOOR, BR), .8, outline=(6, 11, 30), expo=1.12)
