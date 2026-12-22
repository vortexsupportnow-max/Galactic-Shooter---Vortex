"""Things that are not alive: the geode (crate) with its crack stages and halves, and the section icons of the phone bar.
The geode strips hold material + light level like the hulls: 0 rock, 1 crystal (tinted by the crate), 2 dark core."""
from bosses import *
_rg = np.random.default_rng(11)
_D = _rg.normal(size=(26, 3)); _D /= np.linalg.norm(_D, axis=1)[:, None]; _O = _rg.uniform(.80, 1., 26) * 37
_PV = _rg.normal(size=(15, 3)); _PV /= np.linalg.norm(_PV, axis=1)[:, None]; _PV[:, 2] = np.abs(_PV[:, 2]); _PR = _rg.uniform(2.2, 5.4, 15)
_C = fib(46); _L = _rg.uniform(.55, 1., 46)
def _rock(P):                # faceted boulder with a rough skin
    e = np.maximum(ell(P, (0, 0, 0), (39, 34, 34)), (P * V(1, 1.12, 1) @ _D.T.astype(f) - _O.astype(f)).max(1))
    e = e + .8 * np.sin(P[:, 0] * .27 + P[:, 1] * .11 + 1) * np.sin(P[:, 1] * .31 - P[:, 2] * .12) * np.sin(P[:, 2] * .29)
    for v, r in zip(_PV, _PR): e = np.maximum(e, -sph(P, tuple(v * 37), r))
    return e
def _seam(P): return P[:, 0] + 3.2 * np.sign(np.sin(P[:, 1] * .42 + .6)) * np.abs(np.sin(P[:, 1] * .42 + .6)) ** .5 + 2.2 * np.sin(P[:, 1] * 1.05 + P[:, 2] * .2)
def crystal(m, P, a, b, r, t=1):   # six-sided prism with a point
    a = np.array(a, f); b = np.array(b, f); ax = b - a; L = float(np.linalg.norm(ax)); ax = ax / L; u = np.cross(ax, V(.31, .2, .93)); u /= np.linalg.norm(u); v = np.cross(ax, u); q = P - a; h = q @ ax
    s = np.max(np.stack([np.abs(q @ (u * float(np.cos(k * pi / 3)) + v * float(np.sin(k * pi / 3)))) for k in range(3)]), 0)
    m.add(np.maximum(np.maximum(s - r, -h), (s + (h - L) * .62)) * .8, 1., t=t)
def geode(k):                # k: 0 whole … 3 about to split
    pts = [((-14, -22, 14), (-22, -45, 20), 5), ((-6, -26, 12), (-7, -43, 17), 3.6), ((20, -16, 18), (35, -33, 24), 5.4), ((27, -6, 14), (44, -11, 18), 3.6), ((-27, 4, 16), (-45, 1, 23), 4.4), ((-20, 14, 24), (-30, 24, 36), 3.4)]
    def S(P):
        m = M(len(P)); r = _rock(P); w = (0, 1.3, 2.5, 4.2)[k]; an = np.arctan2(P[:, 1], P[:, 0])
        if k:
            cut = np.maximum(np.abs(_seam(P)) - w, 22 - P[:, 2]); r = np.maximum(r, -cut)
            for b in range(k + 1):     # side cracks and lost chips
                yy = (-14, 10, 22, -4)[b]; sg = (1, -1, 1, -1)[b]; line = np.abs(P[:, 1] - yy - .35 * sg * P[:, 0] - 2.2 * np.sin(P[:, 0] * .55 + b))
                r = np.maximum(r, -np.maximum(np.maximum(line - w * .62, 20 - P[:, 2]), -P[:, 0] * sg))
            if k > 1: r = np.maximum(r, -np.maximum(sph(P, (13, 7, 31), 12), P[:, 0] * .8 + P[:, 1] * .6 - 19)); 
            if k > 2: r = np.maximum(r, -np.maximum(sph(P, (-14, -8, 31), 13), -P[:, 1] - 17))
        m.add(r * .7, .8, t=0)
        if k: m.add(ln(P * V(1, 1.1, 1.15)) - 29 - .8 * np.sin(P[:, 0] * .9) * np.sin(P[:, 1] * .9), 1., (.55, .7, .9)[k - 1], t=1)
        for a, b, rr in pts: crystal(m, P, a, b, rr)
        return m
    return S
def meta(sg):                # one half, turned so its crystal cave faces us
    def S(P):
        p = rot(P, 'y', -sg * .8) + V(sg * 9, 0, 0); m = M(len(p)); half = -sg * p[:, 0] + .6 * np.sin(p[:, 1] * .5)
        shell = np.maximum(np.maximum(_rock(p), half), -(ln(p * V(1, 1.1, 1.05)) - 27)); m.add(shell * .7, .92, t=0)
        m.add(np.maximum(np.maximum(_rock(p) + 4.5, half + .5), -(ln(p * V(1, 1.1, 1.05)) - 25)) * .7, 1., t=2)
        for c, l in zip(_C, _L):
            if c[0] * sg > .12: q = V(*c) * V(27, 25, 26); crystal(m, p, q * 1.02, q * (1 - .52 * l), 2.4 + 1.8 * l)
        return m
    return S
# ── Fionda lunare (daily spin): the sling, its tumbling meteorite, a prize crater ──
def sling_tip(k): return 41 - 10 * k, -36 + 15 * k      # where the band is tied, from the frame centre (also in lunarfx.js)
def sling(i):                # 0 at rest … 5 fully drawn, 6 whipped forward
    k = (0, .2, .4, .6, .8, 1., -.3)[i]; tx, ty = sling_tip(k); a, c, b = V(15, 29, 0), V(33 + 5 * k, 6 + 3 * k, 0), V(tx, ty, 0)
    pts = [(1 - u) ** 2 * a + 2 * u * (1 - u) * c + u * u * b for u in np.linspace(0, 1, 9)]
    def S(P):
        m = M(len(P)); q = mir(P)
        for j in range(8): m.add(cap(q, pts[j], pts[j + 1], 4.6 - .3 * j, 4.3 - .3 * j), .95, k=.6, t=2)
        for j in (2, 4, 6): d = pts[j + 1] - pts[j - 1]; d = d / np.linalg.norm(d); m.add(cap(q, pts[j] - d * 1.3, pts[j] + d * 1.3, 5.6 - .3 * j), 1., t=1)
        m.add(np.hypot(np.hypot(q[:, 0] - tx, q[:, 1] - ty) - 3.6, q[:, 2]) - 1.7, 1., t=1)                 # ring of the band
        m.add(cap(q, (31, 39, 2), (22, 13, 0), 1.8), .9, t=0); m.add(cap(q, (12, 38, 7), (18, 22, 3), 1.6), .9, t=0)
        m.add(box(P, (0, 35, 0), (25, 4.4, 11), 1.2), .85, t=0); m.add(box(q, (31, 40, 0), (7, 2.2, 9), .8), .9, t=2)
        for x in (6, 13, 20): m.add(box(q, (x, 35, 11), (1.1, 2.6, .8), .3), .8, t=1)
        r = np.hypot(P[:, 1] - 27, P[:, 2] - 4); m.add(np.maximum(r - 5.6 - .5 * np.sign(np.sin(P[:, 0] * 2.4)), np.abs(P[:, 0]) - 8), 1., t=1)   # winch
        m.add(np.maximum(r - 7.2, np.abs(q[:, 0] - 9.4) - 1.3), .9, t=2); return m
    return S
def tumble(i):
    s = meteora(0); a = i / 12 * 2 * pi
    return lambda P: s(rot(rot(rot(P, 'z', .5), 'x', a), 'z', -.5))
def crater(P):               # seen from above, on the near side of the globe
    m = M(len(P)); an = np.arctan2(P[:, 1], P[:, 0]); r = np.hypot(P[:, 0], P[:, 1]) - .8 * np.sin(an * 5 + 1) - .5 * np.sin(an * 9)
    m.add(np.hypot((r - 17.5) * .8, P[:, 2]) - 4.2 + .25 * np.sin(an * 23), .95, k=0, t=2)
    m.add(np.maximum(np.maximum(-(ln(P - V(0, 0, 19)) - 26), r - 17.5), -P[:, 2] - 12) * .8, .6, t=2); return m
# ── Section icons ──
def i_ship(P): m = ship(.3)(P * 1.62 + V(0, -4, 0)); m.d = m.d / 1.62; m.t = np.where(m.a < .3, 0, 2).astype(np.int8); m.a = np.where(m.a < .3, .6, m.a); return m
def i_geode(P): m = geode(2)(P * 2.95); m.d = m.d / 2.95; m.a = m.a * np.where(m.t == 0, .8, 1); m.t = np.where(m.t == 0, 2, 0).astype(np.int8); m.e = m.e * .75; return m
def i_moon(P):
    m = M(len(P)); r = sph(P, (0, 0, 0), 13.2)
    for c, s in (((-5, -5, 11.5), 3.6), ((5, 1, 12.5), 2.6), ((-3, 7, 11), 2.4), ((7, -7, 8.5), 2.2), ((-10, 2, 9), 1.8), ((4, 9.5, 8.5), 1.8)): r = np.maximum(r, -sph(P, c, s))
    m.add(r * .9, .82, t=2); return m
def i_cup(P):
    m = M(len(P)); y = P[:, 1]; r = np.hypot(P[:, 0], P[:, 2]); prof = np.where(y < 3, 8.6 - .028 * (np.clip(y, -12, 3) + 12) ** 2, np.where(y < 8, 1.7, 1.7 + (y - 8) * 1.5)); cup = np.maximum(np.maximum(r - prof, -12 - y), y - 11)
    m.add(np.maximum(cup, -np.maximum(r - 7, y + 9)) * .6, 1., t=1); q = mir(P); h = q - V(8.4, -5.5, 0); m.add(np.hypot(np.hypot(h[:, 0], h[:, 1] * .85) - 4., h[:, 2]) - 1.25, 1., t=1)
    m.add(box(P, (0, 12.6, 0), (7.6, 1.8, 5), .4), .75, t=2); return m
def i_pass(P):               # a ribboned medal with the crescent of the wordmark
    p = rot(P, 'y', -.3); m = M(len(p)); q = mir(p); r = np.hypot(p[:, 0], p[:, 1] - 4); rb = rot(q - V(4, -8, -1.5), 'z', -.42); m.add(box(rb, (0, 0, 0), (2.9, 7.5, .8), .2), np.where(np.abs(rb[:, 0]) < .9, 1., .8), t=0)
    m.add(np.maximum(r - 9.6 - .5 * np.cos(np.arctan2(p[:, 1] - 4, p[:, 0]) * 14), np.abs(p[:, 2]) - 1.8) * .8, 1., t=1); m.add(np.maximum(np.maximum(sph(p, (-.4, 4, 1.6), 6.) , -(np.hypot(p[:, 0] - 2.8, p[:, 1] - 2.9) - 4.9)), p[:, 2] - 3.6) * .8, 1., t=2); return m
def i_gear(P):
    p = rot(rot(P, 'y', .38), 'z', .2); m = M(len(p)); r = np.hypot(p[:, 0], p[:, 1]); an = np.arctan2(p[:, 1], p[:, 0]); teeth = 10.4 + 2.9 * np.clip(np.cos(an * 8) * 2.6, -1, 1) * .5 + .9
    m.add(np.maximum(np.maximum(r - teeth, np.abs(p[:, 2]) - 2.6), 5.6 - r) * .6, .8, t=2); m.add(np.maximum(np.abs(r - 6.6) - 1.3, np.abs(p[:, 2]) - 3.4) * .8, 1., t=1); return m
ICONS = dict(base=i_moon, hangar=i_ship, shop=i_geode, board=i_cup, **{'pass': i_pass}, options=i_gear)
