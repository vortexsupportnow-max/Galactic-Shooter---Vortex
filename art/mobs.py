"""Enemy creatures not covered by models.py. Materials: 0 petrol, 1 brass, 2 ivory."""
from models import *
S2 = lambda t, k=0.: np.sin(t * 2 * pi + k)

def coleottero(t):          # medium: domed beetle, split wing cases
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]
        o = ell(q, (0, -2, 0), (10.5, 13, 7)); m.add((o + .5 * np.exp(-(x / .7) ** 2)) * .8, np.where(np.abs(np.sin(x * .9 + y * .08)) < .18, .5, 1.), t=0)
        m.add(ell(q, (0, 9.5, 1), (8, 4.6, 4.5)), 1., t=1); m.add(ell(q, (0, 14, 1), (4.2, 3, 3)), .9, t=1); m.add(sph(q, (3, 15.2, 2.4), 1.2), 1., t=2)
        for i, (yy, ex, ey) in enumerate(((-7, 16, -13), (0, 18, 1), (7, 16.5, 13))):
            s = 1.4 * S2(t, i * 2.1); k = (12.5, yy + s * .5, -1); m.add(cap(q, (8, yy, -2), k, 1.2, 1.), .9, t=1); m.add(cap(q, k, (ex, ey + s, -3), 1., .3), .9, t=1)
        m.add(cap(q, (2, 16, 1), (4.5, 21 + S2(t), 1), .8, .25), 1., t=2)
        return m
    return S
def manta(t):               # weaver: undulating ribbon-winged swimmer
    def S(P):
        q = mir(P); x, y = q[:, 0], q[:, 1]; z = q[:, 2] - 1.8 * np.sin(x * .32 - t * 2 * pi); m = M(len(q)); p = np.stack([x, y, z], -1)
        lead = y - (6 - .035 * x * x); trail = -(y - (-7 + .55 * x)); d = np.maximum(np.maximum(lead, trail), np.abs(z) - (2.2 - .1 * x)); d = np.maximum(d, x - 14.5)
        m.add(d * .55, np.where(np.abs(np.sin(x * 1.05)) < .25, .45, 1.), t=0); m.add(ell(p, (0, 0, .6), (3, 8.5, 3)), 1., t=1); m.add(sph(p, (1.9, 6.2, 2.4), 1.), 1., t=2)
        m.add(cap(p, (0, -7, 0), (1.5 * S2(t), -16, 0), 1., .25), .9, t=1); m.add(cap(p, (2.2, 7, 0), (3.4, 11, 0), .8, .3), 1., t=2)
        return m
    return S
def gemina(t):              # splitter: two fused shells around one nucleus
    def S(P):
        q = mir(P); m = M(len(q)); a = .5 * S2(t); r = np.hypot(q[:, 0] - 7.5 - a, q[:, 1])
        m.add((ell(q, (7.5 + a, 0, 0), (7.6, 12.5, 6.5)) + .4 * np.sin(r * 2.1)) * .7, np.where(np.sin(r * 2.1) < -.4, .55, 1.), t=0)
        m.add(cap(q, (0, -7, 1.5), (0, 7, 1.5), 3.2, 3.2), .95, t=2)
        for i in range(-2, 3): m.add(cap(q, (0, i * 4.6, 4.2), (6, i * 5.2, 5.6), .9, .5), 1., t=1)
        for i in range(5): b = -1.1 + i * .55; m.add(cap(q, (7.5 + np.cos(b) * 6.4, np.sin(b) * 11, 0), (7.5 + np.cos(b) * 10.2, np.sin(b) * 15, 0), 1., .2), 1., t=1)
        return m
    return S
def scheggia(t):            # fragment: a piece of the shell with one live arm
    def S(P):
        p = rot(P, 'z', t * 2 * pi); m = M(len(p)); r = ln(p[:, :2] - V(3, 0)); d = np.maximum(ell(p, (0, 0, 0), (5.2, 7, 4)), -(r - 4.6)); m.add(d * .8, .95, t=0)
        for b in (1.9, 2.8, 3.7): m.add(cap(p, (np.cos(b) * 4, np.sin(b) * 5.5, 0), (np.cos(b) * 7.6, np.sin(b) * 9, 0), .9, .2), 1., t=1)
        m.add(sph(p, (-.6, 0, 3), 1.6), 1., t=2); return m
    return S
def freccia(t):             # dasher: a cuttlefish built like a lance, head down
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]
        m.add(cap(q, (0, -8, 0), (0, 10, 0), 5.2, 3.2), np.where(np.abs((y * .32) % 1 - .5) < .1, .5, 1.), t=1); m.add(cap(q, (0, 10, .5), (0, 19, 0), 2.6, .3), 1., t=2)
        f = q.copy(); f[:, 2] -= 1. * np.sin(y * .5 - t * 2 * pi); m.add(np.maximum(box(f, (6.5, -4, 0), (3.6, 8, .8), .5), (x * .8 + np.abs(y + 4) * .55 - 9.4)) * .7, 1., t=0)
        m.add(sph(q, (3.4, 5.5, 3), 1.6), 1., t=2); m.add(sph(q, (3.6, 6, 4.1), .8), .05)
        for i in range(3): m.add(cap(q, (1 + i * 1.5, -11, 0), (2 + i * 2.6 + .8 * S2(t, i), -19 + i * 1.6, -1), 1., .25), .95, t=0)
        return m
    return S
def bomba(t):               # kamikaze: a seed pod about to burst
    def S(P):
        p = rot(P, 'z', .15 * S2(t)); m = M(len(p)); a = np.arctan2(p[:, 1], p[:, 0]); r = np.hypot(p[:, 0], p[:, 1]); m.add(ln(p) - 6.3 - .4 * S2(t), 1., t=2)
        for k in range(6):
            b = k * pi / 3; c, s = np.cos(b), np.sin(b); u = p[:, 0] * c + p[:, 1] * s; v = -p[:, 0] * s + p[:, 1] * c; g = np.stack([u, v, p[:, 2]], -1)
            m.add(np.maximum(np.abs(ell(g, (3, 0, 0), (7.6, 4.2, 8.4))) - .8, -(u - 2.6)) * .7, 1., t=0); m.add(cap(g, (9.8, 0, 0), (14, 0, 0), 1.4, .2), 1., t=1)
        return m
    return S
def lampreda(t):            # sniper: slim body behind a very long barrel-beak
    def S(P):
        q = mir(P); m = M(len(q)); y = q[:, 1]
        m.add(cap(q, (0, -2, 1), (0, 17, 1), 1.8, 1.3), np.where(np.abs((y * .4) % 1 - .5) < .12, .45, 1.), t=1); m.add(sph(q, (0, 17.5, 1), 2.), 1., t=2); m.add(sph(q, (0, 18.6, 2), 1.), .05)
        m.add(ell(q, (0, -5, 0), (6, 9.5, 5)), np.where(np.abs(np.sin(y * .8)) < .2, .5, 1.), t=0); m.add(sph(q, (2.8, 1.8, 4), 1.4), 1., t=2)
        for i in range(3): s = S2(t, i); m.add(cap(q, (4.5, -8 + i * 4, 0), (12.5 - i, -15 + i * 7 + s, -2), 1.3, .3), 1., t=0 if i % 2 else 1)
        return m
    return S
def granchio(t):            # shielder: a crab whose front claws form the shield
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]
        m.add(ell(q, (0, -4, 0), (12, 8, 6)) + .3 * np.sin(x * 1.2) * np.cos(y), 1., t=0); m.add(ell(q, (0, -4, 4), (5, 4, 3)), 1., t=1, k=1.5)
        r = np.hypot(x, y + 5); arc = np.maximum(np.abs(r - 17) - 1.9, np.maximum(np.abs(q[:, 2] - 1) - 3.4, -(y - 5.5))); m.add(arc * .8, np.where(np.abs(np.sin(np.arctan2(y + 5, x) * 9)) < .16, .4, 1.), t=2)
        m.add(cap(q, (9, -1, 1), (13.5, 5, 1), 1.9, 2.4), 1., t=1)
        for i in range(3): s = S2(t, i * 1.9); m.add(cap(q, (9, -7 + i * 1.5, -1), (16 + s * .6, -13 + i * 4.6 + s, -3), 1.2, .3), .95, t=1)
        m.add(sph(q, (3, 3.6, 4), 1.3), .06); return m
    return S
def ammonite(t):            # minelayer: ribbed spiral shell, tentacles in front
    def S(P):
        m = M(len(P)); a = 0.; R = 12.5
        for i in range(30):
            c = (np.cos(a) * R * .72, -2 + np.sin(a) * R * .72, 2.6 * (1 - R / 13)); m.add(sph(P, c, max(1.1, R * .40)), 1. if i % 2 else .7, t=1 if i % 2 else 0); a -= .42; R *= .925
        for i in range(5): x = 5 + i * 2.2; m.add(cap(P, (x, 2, 0), (x + 1.4 * S2(t, i), 15 - abs(i - 2), -1), 1.3, .35), 1., t=2)
        m.add(ell(P, (9.2, 3, 1.5), (5.5, 4, 4)), 1., t=0); m.add(sph(P, (9.6, 4.2, 5), 1.4), .05); return m
    return S
def libellula(t):           # flanker
    def S(P):
        q = mir(P); m = M(len(q)); y = q[:, 1]; a = .5 * S2(t)
        for i in range(8): m.add(sph(q, (0, -14 + i * 2.7, 0), 1.35 + .13 * i), 1. if i % 2 else .6, t=1)
        m.add(ell(q, (0, 7, .5), (3.4, 4, 3)), 1., t=0); m.add(sph(q, (2.4, 11, 1), 2.4), 1., t=2); m.add(sph(q, (2.9, 11.9, 2.5), 1.1), .06)
        for (o, l, sg) in ((.32, 14, 1), (-.28, 13, -1)):
            w = rot(rot(q - V(1.5, 6 if o > 0 else 3, 1), 'y', -a * sg), 'z', o); m.add(ell(w, (l / 2, 0, 0), (l / 2, 2.4, .7)) * .7, np.where(np.abs(np.sin(w[:, 0] * 1.1)) < .2, .4, 1.), t=0)
        return m
    return S
def mina(t):
    H = fib(9)
    def S(P):
        p = rot(P, 'z', t * 2 * pi / 3); m = M(len(p)); m.add(ln(p) - 4.4, .9, t=1); m.add(sph(p, (0, 0, 3.6), 2.1), 1., t=2)
        for k in range(6): b = k * pi / 3; m.add(cap(p, (np.cos(b) * 4, np.sin(b) * 4, 0), (np.cos(b) * 7.4, np.sin(b) * 7.4, 0), 1.1, .3), 1., t=0)
        return m
    return S
def fantasma(t):            # phantom: a pale veil with a dark heart
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]; an = np.arctan2(y + 4, x)
        b = ell(q, (0, -4, 0), (10, 10, 7)); b = np.maximum(b, -(ell(q, (0, 1, 5), (4.6, 5, 4)))); m.add((b + .25 * np.cos(an * 14)) * .75, 1., t=2); m.add(sph(q, (0, .5, 1), 3), .9, t=0); m.add(sph(q, (0, 1, 3.4), 1.2), .05)
        for i in range(4):
            pr = (1.4 + i * 2.6, 3, -1)
            for j in range(5): n = (1.4 + i * (2.6 + j * .28) + .9 * S2(t, j * .9 + i), 3 + (j + 1) * (3.3 - i * .35), -1); m.add(cap(q, pr, n, 1.25 - .2 * j, 1.05 - .2 * j), 1. if j % 2 else .8, t=2 if i % 2 else 0); pr = n
        return m
    return S
def perla(t):
    def S(P): m = M(len(P)); m.add(ln(P) - 5.4, 1., t=2); m.add(np.maximum(np.abs(P[:, 1] * .8 + P[:, 0] * .6) - .9, ln(P) - 6.2), 1., t=1); return m
    return S
def crinoide(t):            # pylon: a stalked sea lily, the gate emitter
    def S(P):
        q = mir(P); m = M(len(q)); y = q[:, 1]
        m.add(np.maximum(np.hypot(q[:, 0], q[:, 2]) - (2.6 + .5 * np.cos(y * 2.2)), np.abs(y) - 9) * .8, np.where(np.cos(y * 2.2) < -.4, .5, 1.), t=1)
        for sg in (-1, 1):
            for i in range(3): m.add(cap(q, (1, sg * 8, 0), (5.5 + i * .4 + .5 * S2(t, i), sg * (10.5 - i * 4), 1), 1.4, 1.1), 1., t=0); m.add(cap(q, (5.5 + i * .4 + .5 * S2(t, i), sg * (10.5 - i * 4), 1), (8.8, sg * (14 - i * 4.2), 0), 1.1, .25), 1., t=0)
        m.add(sph(q, (0, 0, 2), 3.8), 1., t=2); return m
    return S
def isopode(t):             # carrier: a long armoured brood carrier
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]
        g = np.abs(((y + .012 * x * x) / 5.2) % 1 - .5) - .5; m.add((ell(q, (0, -1, 0), (17, 23, 8)) + .8 * np.exp(-(g * 8) ** 2)) * .75, 1., t=0)
        m.add((ell(q, (0, -2, 5), (6, 19, 4.6)) + .5 * np.exp(-(g * 8) ** 2)) * .75, 1., t=1, k=1.5); m.add(ell(q, (0, 17, 3), (11, 6.5, 5)), 1., t=1, k=1.)
        for i in range(3): m.add(ell(q, (9.4, -10 + i * 8.5, 5.2), (2.7, 3., 1.8)), 1., t=2); m.add(ell(q, (9.4, -10 + i * 8.5, 6.6), (1.4, 1.7, 1.)), .05)
        m.add(sph(q, (6.5, 20, 6), 1.9), 1., t=2)
        for i in range(6): s = 1.3 * S2(t, i * .9); m.add(cap(q, (14.5, -14 + i * 5.6, -2), (22.5 - abs(i - 2.5), -19 + i * 7 + s, -4), 1.6, .35), 1., t=1)
        m.add(cap(q, (4, 22, 1), (9, 28 + S2(t), 0), 1.3, .3), 1., t=2); return m
    return S
def moscerino(t):           # drone
    def S(P):
        q = mir(P); m = M(len(q)); w = rot(rot(q - V(1, -1, 1), 'y', -.6 * S2(t)), 'z', -.45); m.add(ell(w, (4.6, 0, 0), (4.6, 2.3, .6)) * .7, 1., t=0)
        m.add(ell(q, (0, 0, 0), (2.7, 5, 2.7)), 1., t=1); m.add(sph(q, (1.6, 4.2, 1.2), 1.6), 1., t=2); m.add(cap(q, (0, -4, 0), (0, -8, 0), 1., .2), 1., t=1); return m
    return S
def meteora(seed):
    rg = np.random.default_rng(seed + 90); d = rg.normal(size=(11, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; off = rg.uniform(.74, .98, 11) * 15.5; c = rg.normal(size=(5, 3)); c /= np.linalg.norm(c, axis=1)[:, None]; c[:, 2] = np.abs(c[:, 2])
    def S(P):
        m = M(len(P)); e = np.maximum(ln(P) - 15.5, (P @ d.T.astype(f) - off.astype(f)).max(1))
        for i, v in enumerate(c): e = np.maximum(e, -sph(P, tuple(v * 15.5), 3.2 + i * .5))
        m.add(e * .8 + .3 * np.sin(P[:, 0] * .8) * np.sin(P[:, 1] * .7) * np.sin(P[:, 2] * .8), .9, t=1 if seed == 2 else 2); return m
    return S

# ── Player hulls. Materials: 0 main paint, 1 second paint, 2 trim ────────────
def _ship(kind):
    def S(P):
        q = mir(P); m = M(len(q)); x, y, z = q[:, 0], q[:, 1], q[:, 2]
        def wing(x0, x1, y0, y1, ch, tip, zz=0, th=.8, t=0, a=1.):       # tapered swept wing from (x0,y0) to (x1,y1)
            u = np.clip((x - x0) / (x1 - x0), 0, 1); cy = y0 + (y1 - y0) * u; c = ch + (tip - ch) * u
            d = np.maximum(np.maximum(np.abs(y - cy) - c, np.abs(z - zz) - th * (1.2 - .5 * u)), np.maximum(x0 - x, x - x1))
            m.add(d * .62, np.where(np.abs(y - cy - c * .45) < .45, .45, a), t=np.where((u > .72) & (u < .88), 1, t))
        def eng(ex, ey, r=2.4, l=8): m.add(cap(q, (ex, ey - l, .8), (ex, ey, .8), r * .85, r), np.where(y > ey - 1.6, .28, 1.), t=2); m.add(cap(q, (ex, ey + r - .6, .8), (ex, ey + r, .8), r * .6), .05)
        def glass(yy, rx, ry, zz=3.): m.add(ell(q, (0, yy, zz), (rx, ry, 2.3)), .13, t=2)
        nose = lambda r, y0, y1, r0=1.1: m.add(cap(q * V(1, 1, 1.2), (0, y0, 0), (0, y1, 0), r0, r) * .85, np.where(np.abs(y - y0 - 6) < .5, .4, 1.), t=0)
        if kind == 'arrow':
            nose(4.6, -17, 9); wing(3, 18, 3, 9, 6.5, 2.6); wing(2, 8.5, -8, -5, 1.8, .9, .4, .6, 1); eng(5.8, 14.5); m.add(cap(q, (17.8, 2, 0), (17.8, 13, 0), .9), 1., t=2); m.add(box(q, (3, 11, 3), (.5, 3.2, 2.6), .3), 1., t=1); glass(-6, 2.1, 5)
        elif kind == 'dart':
            nose(3.4, -20, 10, .8); wing(2.5, 13.5, 6, 13.5, 6, 1.8); eng(3.2, 15.5, 2.3); m.add(cap(q, (5.5, -4, 0), (5.5, 8, 0), 1.1, 1.5), 1., t=1); m.add(box(q, (0, 9, 3.4), (.5, 4.5, 2.6), .3), 1., t=1); glass(-8, 1.7, 5)
        elif kind == 'interceptor':
            nose(4.2, -16, 8); wing(3, 18.5, 3, -7, 5, 1.8); wing(3, 11, 8, 13, 3, 1.3, 0, .7, 1); eng(8.2, 13.5, 2.5, 10); m.add(cap(q, (18.5, -13, 0), (18.5, -3, 0), .8), 1., t=2); glass(-5, 2., 4.6)
        elif kind == 'manta':
            u = x / 20; d = np.maximum(np.maximum(y - (12 - .30 * x + .0 * u), -(y + 15 - .058 * x * x)), np.abs(z) - 3.4 * np.clip(1 - u, .12, 1)); d = np.maximum(d, x - 20); m.add(d * .55, np.where(np.abs(np.sin(x * .55 + .3)) < .1, .5, 1.), t=np.where((x > 13) & (x < 16), 1, 0)); eng(5, 12.5, 2.4, 7); m.add(ell(q, (0, 0, 2.5), (3.6, 11, 3)), 1., t=0, k=1.5); glass(-6, 2.1, 4.4, 4.6)
        elif kind == 'fortress':
            nose(6, -14, 8, 3); wing(4, 14, 5, 6, 6.5, 5, 0, 2.2); m.add(cap(q, (15.5, -3, 0), (15.5, 11, 0), 3., 3.4), np.where(np.abs(y - 2) < 1.2, .3, 1.), t=1); m.add(cap(q, (15.5, -11, 0), (15.5, -4, 0), .9), .9, t=2); eng(10, 14, 2.4, 6); eng(0, 14.5, 2.7, 6); glass(-6, 2.7, 3.8, 3.6)
        elif kind == 'crown':
            nose(4.4, -18, 8); wing(3, 17, 5, 0, 6, 2.6); 
            for k, (tx, ty) in enumerate(((8, -14), (13, -11), (17.5, -9))): m.add(cap(q, (tx - 1, 3, 0), (tx, ty, 0), 1.6, .3), 1., t=2 if k % 2 == 0 else 1)
            eng(5.6, 14); m.add(sph(q, (0, 2, 4), 1.9), 1., t=2); glass(-8, 1.9, 4.2)
        elif kind == 'phantom':
            d = np.maximum(np.maximum(.86 * x + .5 * -y - 9.2, .55 * x + .83 * y - 11.2), z * .85 + .3 * x + .1 * np.abs(y) - 4.6); d = np.maximum(d, -z - 1.2); d = np.maximum(d, -(np.maximum(.8 * -x + .6 * -y + 7.6, x - 40)) if False else d); m.add(d * .8, 1., t=np.where(x > 11, 1, 0)); m.add(cap(q, (0, -17, 0), (0, 8, 1), 1., 3.4), 1., t=0, k=1.5); eng(4, 11.5, 2., 5); glass(-6, 1.9, 4.6, 3.)
        else:   # dragon
            nose(4.2, -18, 7, 1.4); wing(3, 20, -1, -4, 5, 1.2)
            for k in range(3): m.add(cap(q, (7 + k * 4, 1, 0), (9 + k * 4.4, 11 - k * 2.4, 0), 1.9 - k * .3, .3), 1., t=1)
            m.add(cap(q, (0, 6, 1), (0, 17, 0), 3., .6), 1., t=1); m.add(cap(q, (2.4, -12, 2), (6, -16, 2), 1., .2), 1., t=2); eng(4.6, 11, 2.1, 6); glass(-8, 1.9, 4)
        return m
    return S
def hull(kind):
    return lambda t: (lambda S: (lambda P: S(rot(P, 'y', t))))(_ship(kind))
