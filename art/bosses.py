"""Boss creatures. Units are logical playfield pixels; the body matches the old hit area, limbs stick out."""
from mobs import *
def limb(m, q, pts, r0, r1, t=0, joints=1, a=1.):
    n = len(pts) - 1
    for i in range(n):
        ra = r0 + (r1 - r0) * i / n; rb = r0 + (r1 - r0) * (i + 1) / n; m.add(cap(q, pts[i], pts[i + 1], ra, rb), a, t=t)
        if joints and i: m.add(sph(q, pts[i], ra * 1.3), 1., t=1)
def tent(m, p, x, y, a, l, r, t, k, n=9, w=.55, mats=(0, 1), z=-3):
    pr = (x, y, z)
    for i in range(n):
        a2 = a + w * np.sin(i * .75 - t * 2 * pi + k); st = l / n; nx = (pr[0] + np.cos(a2) * st, pr[1] + np.sin(a2) * st, z)
        rr = r * (1 - i / n * .85); m.add(cap(p, pr, nx, rr, rr * .92), 1. if i % 2 else .7, t=mats[i % 2]); pr = nx
def scarabeo(t):            # the classic boss: horned king beetle
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]
        o = ell(q, (0, -8, 0), (30, 33, 17)); m.add((o + 1. * np.exp(-(x / 1.3) ** 2) + .35 * np.sin(x * .8 + y * .03)) * .7, np.where(np.sin(x * .8 + y * .03) < -.75, .55, 1.), t=0)
        m.add(ell(q, (0, 20, 3), (23, 11, 11)), 1., t=1); m.add(ell(q, (0, 32, 3), (11, 7.5, 7)), 1., t=1); m.add(sph(q, (8, 33, 6), 3.2), 1., t=2); m.add(sph(q, (8.6, 34, 8.4), 1.5), .05)
        for i in range(3): m.add(ell(q, (15 - i * 2, -22 + i * 14, 13 - abs(i - 1) * 2), (4.6, 5, 3.5)), 1., t=2)
        s = S2(t); limb(m, q, [(7, 36, 6), (20 + s, 46, 8), (17 - s * 2, 62, 8)], 4, .8, 2, 0); m.add(cap(q, (20 + s, 47, 8), (27, 53, 7), 2, .4), 1., t=2)
        for i, (ay, kx, ky, fx, fy) in enumerate(((-22, 44, -40, 55, -58), (-4, 50, -8, 66, 4), (14, 45, 22, 58, 44))): e = 2.5 * S2(t, i * 2); limb(m, q, [(22, ay, -4), (kx, ky + e, 4), (fx, fy + e * 1.6, -4)], 4.4, 1., 0)
        return m
    return S
def gemello(t):             # twin pod: armoured crinoid head
    def S(P):
        p = P; m = M(len(p)); an = np.arctan2(p[:, 1], p[:, 0]); r = np.hypot(p[:, 0], p[:, 1])
        m.add(np.maximum(np.abs(ell(p, (0, 0, 0), (22, 22, 15))) - 1.8, -(ln(p - V(0, 0, 14)) - 12)) * .7 + .4 * np.cos(an * 8), 1., t=2); m.add(sph(p, (0, 0, 1), 11.5 + .5 * S2(t)), 1., t=0); m.add(sph(p, (0, 0, 9.5), 4.6), .05); m.add(sph(p, (-1.4, -1.4, 13.2), 1.3), 1., 1.)
        for k in range(8): b = k * pi / 4 + pi / 8; e = .12 * S2(t, k); limb(m, p, [(np.cos(b) * 19, np.sin(b) * 19, 2), (np.cos(b + e) * 27, np.sin(b + e) * 27, 6), (np.cos(b + e * 2 + .2) * 33, np.sin(b + e * 2 + .2) * 33, 0)], 2.6, .5, 1, 0)
        return m
    return S
def levtesta(t):
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]
        m.add(ell(q, (0, -2, 0), (19, 24, 13)) * .8 + .3 * np.sin(y * .9 + x * .2), 1., t=0); m.add(ell(q, (0, -4, 8), (7, 21, 7)), 1., t=1, k=2.); m.add(sph(q, (11, 6, 9), 4), 1., t=2); m.add(sph(q, (11.6, 7.4, 12), 1.9), .05)
        s = S2(t) * 1.5; limb(m, q, [(9, 18, 2), (18 + s, 27, 4), (10 + s, 38, 4)], 3.8, .6, 2, 0)
        for i in range(3): m.add(cap(q, (15, -14 + i * 9, 2), (27 - i * 2, -26 + i * 9, 0), 2.6, .4), 1., t=1)
        for i in range(4): m.add(cap(q, (2 + i * 2, 20, 1), (2 + i * 2.6, 25, 2), 1.1, .3), 1., t=2)
        return m
    return S
def levseg(t):
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]; m.add(ell(q, (0, 0, 0), (15, 15, 10)) * .8 + .35 * np.sin(y * 1.1 + x * .15), 1., t=0); m.add(ell(q, (0, 0, 6), (6, 12, 6)), 1., t=1, k=1.5); m.add(ell(q, (9, 0, 6), (2.6, 3.6, 2.4)), 1., t=2)
        s = 2 * S2(t); limb(m, q, [(12, 2, -1), (21, -3 + s, 2), (26, 6 + s * 1.5, -2)], 2.4, .4, 1, 0); return m
    return S
def specchio(t):            # mirror core: caged geode with rotating needles
    def S(P):
        p = P; m = M(len(p)); q = rot(p, 'z', t * pi / 3); H = fib(26); r = ln(p); u = q / np.maximum(r, 1e-3)[:, None]; dt = np.partition(u @ H.T, -2, 1); g = (dt[:, -1] - dt[:, -2]) * 42 - 1.5
        m.add(np.maximum(np.abs(r - 25) - 1.6, g * .8) * .6, 1., t=2); m.add(ln(p) - 15 - .7 * S2(t), 1., t=0)
        for v in fib(20): m.add(cap(q, tuple(v * 13), tuple(v * 20), 2.6, .3), 1., t=0)
        m.add(sph(p, (0, 0, 14), 5.5), .05); m.add(sph(p, (-1.6, -1.6, 18.6), 1.6), 1., 1.)
        for k in range(6): b = k * pi / 3; m.add(cap(q, (np.cos(b) * 25, np.sin(b) * 25, 0), (np.cos(b) * 40, np.sin(b) * 40, 0), 2.8, .4), 1., t=1); m.add(sph(q, (np.cos(b) * 26, np.sin(b) * 26, 0), 4), 1., t=1)
        return m
    return S
def balena(t):              # siege whale: armour plates over a ribbed belly
    def S(P):
        q = mir(P); m = M(len(q)); x, y = q[:, 0], q[:, 1]
        b = ell(q, (0, 0, 0), (142, 40, 26)); g = np.abs(((x + .02 * y * y) / 17) % 1 - .5) - .5; m.add((b + 1.8 * np.exp(-(g * 9) ** 2)) * .6, np.where(y > 18, .75, 1.), t=0)
        m.add((ell(q, (0, -14, 13), (118, 18, 14)) + 1.3 * np.exp(-(g * 9) ** 2)) * .6, 1., t=1, k=3.)
        for i in range(8): X = 8 + i * 15; m.add(cap(q, (X, -26 + i * .8, 12), (X + 7, -47 + i * 2.2 + S2(t, i), 8), 4.2 - i * .25, .5), 1., t=2)
        for i in range(9): m.add(cap(q, (5 + i * 11, 30 - i * .9, 8), (6 + i * 11.4, 43 - i * 1.6, 5), 2.4, .5), 1., t=2)
        m.add(ell(q, (0, 25, 14), (24, 9, 9)), 1., t=1); m.add(ell(q, (11, 25, 21), (5, 4, 3)), 1., t=2); m.add(ell(q, (11, 26, 23.4), (2.4, 2.4, 1.6)), .05)
        s = 3 * S2(t); w = q.copy(); w[:, 1] = y - s * np.clip((x - 125) / 28, 0, 1); limb(m, w, [(120, 4, 2), (140, -14, 6), (160, -30, 0)], 9, 1.5, 0, 0); limb(m, w, [(122, 8, 0), (143, 20, 4), (158, 38, -2)], 8, 1.2, 0, 0)
        return m
    return S
def torretta(t):
    def S(P):
        q = mir(P); m = M(len(q)); r = np.hypot(q[:, 0], q[:, 1]); m.add(ell(q, (0, -1, 0), (12.5, 12.5, 9)) + .3 * np.cos(np.arctan2(q[:, 1], q[:, 0]) * 10), 1., t=1); m.add(ell(q, (0, -1, 6), (7.5, 7.5, 5)), 1., t=2); m.add(sph(q, (0, .6, 10.4), 3), .05); m.add(cap(q, (3.4, 7, 4), (2.6, 17, 4), 2.1, 1.4), 1., t=0); return m
    return S
def orologio(t):            # midnight clock: a medallion of crystal and brass, numerals as pearls
    def S(P):
        p = P; m = M(len(p)); r = np.hypot(p[:, 0], p[:, 1]); an = np.arctan2(p[:, 1], p[:, 0]); z = p[:, 2]
        m.add((np.hypot(r - 48, z) - 6 - .5 * np.cos(an * 36)) * .8, 1., t=1); m.add(np.maximum(r - 46, np.abs(z + 2) - 1.5), np.where(np.abs(r - 30) < .8, .8, .34), t=0)
        for k in range(12): b = k * pi / 6; big = k % 3 == 0; m.add(sph(p, (np.cos(b) * 38, np.sin(b) * 38, 1), 3.8 if big else 2.2), 1., t=2)
        for k in range(12): b = k * pi / 6 + pi / 12 + t * pi / 6; m.add(cap(p, (np.cos(b) * 52, np.sin(b) * 52, 0), (np.cos(b) * 62, np.sin(b) * 62, 0), 3.2, .4), 1., t=0)
        m.add(cap(p, (0, -50, 4), (0, -66, 4), 5.5, .8), 1., t=2); return m
    return S
def nebulosa(t):            # nebulox: giant siphonophore
    def S(P):
        q = P; m = M(len(q)); k = 1 + .04 * S2(t); an = np.arctan2(q[:, 1] + 10, q[:, 0]); r = np.hypot(q[:, 0], q[:, 1] + 10)
        d = ell(q, (0, -10, 0), (42 * k, 36 * k, 24)); m.add((d - 1.1 * np.cos(an * 18) * np.clip(r / 30, 0, 1)) * .6, np.where(np.cos(an * 18) < -.55, .5, 1.), t=0); m.add(np.abs(ell(q, (0, -10, 14), (18, 15, 12))) - 1.4, 1., t=2); m.add(ell(q, (0, -10, 16), (12, 10, 10)), 1., t=1); m.add(sph(q, (0, -9, 25), 4.6), .05); m.add(sph(q, (-1.6, -11, 29), 1.4), 1., 1.)
        for i in range(9): x = -32 + i * 8; tent(m, q, x, 12 - abs(i - 4) * 2.2, pi / 2 + (4 - i) * .05, 46 - abs(i - 4) * 3, 4.2, t, i * 1.3, mats=(2, 2) if i % 3 == 1 else (0, 1))
        return m
    return S
def tiranno(t):             # void tyrant: black sun urchin
    def S(P):
        q = rot(P, 'z', t * pi / 6); m = M(len(q)); r = ln(P); m.add(r - 29, .30, t=0)
        H = fib(46); u = q / np.maximum(r, 1e-3)[:, None]; dt = np.partition(u @ H.T, -2, 1); g = (dt[:, -1] - dt[:, -2]) * 55 - 1.; m.add(np.maximum(np.abs(r - 30.5) - 1.2, g) * .6, 1., t=1)
        m.add(np.maximum(np.abs(ln(P - V(0, 0, 22)) - 15) - 1.5, P[:, 2] - 28), 1., t=2); m.add(ell(P, (0, 0, 27), (10, 10, 6)), 1., t=0); m.add(ell(P, (0, 0, 32), (3, 7, 3)), .04)
        for k in range(12): b = k * pi / 6; l = 58 if k % 2 == 0 else 47; m.add(cap(q, (np.cos(b) * 28, np.sin(b) * 28, 0), (np.cos(b) * l, np.sin(b) * l, 0), 5, .5), 1., t=2 if k % 2 else 0)
        return m
    return S
def frantuma(t):            # star crusher: five-armed clawed basket star
    def S(P):
        p = P; m = M(len(p)); an = np.arctan2(p[:, 1], p[:, 0]); m.add(ell(p, (0, 0, 2), (22, 22, 14)) + 1.1 * np.cos(an * 5 + pi / 2), 1., t=0)
        for k in range(5):
            b = k * 2 * pi / 5 - pi / 2; e = .10 * S2(t, k * 1.3); pr = (np.cos(b) * 14, np.sin(b) * 14, 0)
            for i in range(6): c = b + e * i; R = 20 + i * 5.6; n = (np.cos(c) * R, np.sin(c) * R, 1); m.add(sph(p, n, 7.4 - i * .55), 1. if i % 2 else .75, t=0 if i % 2 else 1); pr = n
            c = b + e * 6; nx, ny = -np.sin(c), np.cos(c)
            for s in (-1, 1): h = (pr[0] + np.cos(c) * 6 + nx * s * 8, pr[1] + np.sin(c) * 6 + ny * s * 8, 2); limb(m, p, [pr, h, (pr[0] + np.cos(c) * 17 + nx * s * 3, pr[1] + np.sin(c) * 17 + ny * s * 3, 2)], 3.8, .5, 2, 0)
        m.add(sph(p, (0, 0, 12), 8), 1., t=2); m.add(sph(p, (0, 0, 18), 4), .05); m.add(sph(p, (-1.4, -1.4, 21.4), 1.2), 1., 1.)
        for k in range(10): b = k * pi / 5; m.add(sph(p, (np.cos(b) * 15, np.sin(b) * 15, 10), 2), 1., t=1)
        return m
    return S
def nautilo(t):             # chronos: chambered shell with clockwork ribs
    def S(P):
        p = P; m = M(len(p)); a = .9; R = 38.
        for i in range(46): c = (-2 + np.cos(a) * R * .70, -6 + np.sin(a) * R * .70, 7 * (1 - R / 40)); m.add(sph(p, c, max(1.8, R * .42)), 1. if i % 4 < 2 else .8, t=2 if i % 4 < 2 else 0); a -= .27; R *= .945
        m.add(ell(p, (17, 22, 5), (13, 11, 10)), 1., t=0); m.add(sph(p, (18, 22, 13.4), 5), 1., t=2); m.add(sph(p, (18.6, 23, 17), 2.6), .05)
        for i in range(7): tent(m, p, 8 + i * 3.6, 30 - abs(i - 3), pi / 2 + (3 - i) * .16, 30 - abs(i - 3) * 2, 3, t, i * 1.1, 7, .5, z=2)
        return m
    return S
def sentinella(t):          # astral sentinel: eye inside a ring of plates
    def S(P):
        p = P; m = M(len(p)); r = np.hypot(p[:, 0], p[:, 1]); an = np.arctan2(p[:, 1], p[:, 0]); m.add((np.hypot(r - 36, p[:, 2]) - 5.4 + .9 * np.cos(an * 12)) * .8, np.where(np.cos(an * 12) > .8, .5, 1.), t=1); m.add(ln(p) - 25, 1., t=2)
        m.add(ell(p, (0, 0, 20), (14.5, 14.5, 7.5)), np.where(np.abs(np.sin(an * 14)) < .3, .6, 1.), t=0); m.add(ell(p, (0, 0, 26), (6, 6, 3.4)), .04); m.add(sph(p, (-2.4, -2.4, 28.6), 1.8), 1., 1.)
        for k in range(8): b = k * pi / 4 + .39; m.add(cap(p, (np.cos(b) * 24, np.sin(b) * 24, 0), (np.cos(b) * 36, np.sin(b) * 36, 0), 3), 1., t=0); m.add(cap(p, (np.cos(b) * 40, np.sin(b) * 40, 0), (np.cos(b) * (49 + S2(t, k)), np.sin(b) * (49 + S2(t, k)), 0), 3.2, .5), 1., t=2)
        return m
    return S
def piastra(t):
    def S(P):
        q = mir(P); m = M(len(q)); a = np.hypot(q[:, 0], q[:, 1] + 18); m.add(np.maximum(np.maximum(np.abs(a - 20) - 4, q[:, 0] - 13 + .3 * np.abs(q[:, 1])), np.abs(q[:, 2]) - 3) * .8, np.where(np.abs(q[:, 0] - 6) < .6, .4, 1.), t=2); m.add(ell(q, (0, 2, 3), (4, 2.4, 2)), 1., t=1); return m
    return S
