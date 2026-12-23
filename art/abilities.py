"""One solid little object per ability, 44x44 pixels, lit by the same sun as the ships.
Three materials per icon: ICONS[id] = (scene, (ramp, ramp, ramp)). No red: on the field that is the enemy's bullets."""
from props import i_ship
from bosses import *

def ramp(*c):                # 8 tones through 4 colours
    k = hexs(' '.join(c)).astype(float); x = np.linspace(0, len(k) - 1, 8); return np.stack([np.interp(x, range(len(k)), k[:, i]) for i in range(3)], 1).astype(np.uint8)
STEEL = ramp('16224a', '3d5a94', '86a9d6', 'eaf4ff'); IVORY = ramp('2b2547', '8f86a0', 'f0dfc4', 'ffffff'); GOLD = ramp('4a2416', 'c9780f', 'ffc24d', 'fff4c8')
VIOLET = ramp('1c1550', '5646b8', 'a596f2', 'f3efff'); AQUA = ramp('0b2f4a', '1f8296', '7fe0d2', 'f0fffa'); GREEN = ramp('0b3a2c', '1d9a4a', '6df089', 'f2ffe6'); COAL = ramp('0a0d1c', '1f2747', '46537f', '9fb2da')

def poly(P, pts):            # signed distance to a flat outline (x, y)
    v = np.array(pts, f); x = P[:, :2]; d = ((x - v[0]) ** 2).sum(1); s = np.ones(len(P), f)
    for i in range(len(v)):
        a, b = v[i], v[i - 1]; e = b - a; w = x - a; q = w - e * np.clip((w @ e) / float(e @ e), 0, 1)[:, None]; d = np.minimum(d, (q * q).sum(1))
        c = np.stack([x[:, 1] >= a[1], x[:, 1] < b[1], e[0] * w[:, 1] > e[1] * w[:, 0]]); s = np.where(c.all(0) | (~c).all(0), -s, s)
    return s * np.sqrt(d)
def slab(d2, z, h, r=1.6):   # outline to solid, with a rounded edge the sun can catch
    q = np.stack([d2 + r, np.abs(z) - h + r], 1); return ln(np.maximum(q, 0)) + np.minimum(q.max(1), 0) - r
def torus(p, R, r, ax=2): o = [i for i in range(3) if i != ax]; return np.hypot(np.hypot(p[:, o[0]], p[:, o[1]]) - R, p[:, ax]) - r
def cyl(p, r, h, ax=1): o = [i for i in range(3) if i != ax]; return np.maximum(np.hypot(p[:, o[0]], p[:, o[1]]) - r, np.abs(p[:, ax]) - h)
def scene(fn):
    def S(P): m = M(len(P)); fn(m, P); m.d = m.d * .8; return m
    return S
BOLT = [(4, -19), (-10, 2), (-2, 2), (-6, 19), (11, -5), (2, -5), (9, -19)]
def bolt(m, P, c, k, t=1, tilt=0.): p = rot(P - V(*c), 'z', tilt) / k; m.add(slab(poly(p, BOLT), p[:, 2], 3.4, 1.4) * k, .8, .4, t=t)
def shot(m, p, a, b, r, t=0): m.add(cap(p, a, b, r, r * .72), 1., .5, t=t)

def shield(m, P):
    p = rot(P, 'y', -.32); c = p[:, :1] ** 2 * .018; z = p[:, 2] + c[:, 0]; O = [(-15, -14), (0, -18), (15, -14), (14, 2), (8, 12), (0, 18.5), (-8, 12), (-14, 2)]; d = poly(p, O)
    m.add(slab(d, z, 3.2), 1., t=1); m.add(slab(d + 3.6, z - 1.6, 3.2, 1), .95, t=0); m.add(slab(poly(p, [(-8, -3), (0, -10), (8, -3), (8, 3), (0, -4), (-8, 3)]), z - 3.4, 2.6, .8), 1., t=2)
def speed_boost(m, P):
    p = rot(P, 'z', .5); y = p[:, 1]; r = np.hypot(p[:, 0], p[:, 2]); m.add(np.maximum(r - np.where(y < -9, 5.5, 5.5 + (y + 9) * .42), np.abs(y + 9) - 9) * .8, .95, t=0)
    for k in (-14, -7, -1): m.add(np.hypot(r - (6 if k < -9 else 6 + (k + 9) * .42), y - k) - 1.3, 1., t=2)
    m.add(ell(p, (0, 7, 0), (7.4, 13, 7.4)), .7, .3, t=1); m.add(ell(p, (0, 4, 4), (4, 8.5, 5)), .9, .72, t=1)
def triple_shot(m, P):
    p = rot(P, 'x', -.35)
    for i, t in ((0, 0), (1, 1), (2, 1)): y = 11 - i * 11; m.add(slab(poly(p - V(0, y, 0), [(-15, 5), (0, -8), (15, 5), (15, 10), (0, -2), (-15, 10)]), p[:, 2], 4), 1., .3 if t else 0, t=t)
def frag_bomb(m, P):
    p = rot(P, 'z', .3); q = p - V(0, 4, 0); an = np.arctan2(q[:, 0], q[:, 2]); g = np.maximum(-np.abs(np.sin(an * 4)) * 9 + 1.1, -np.abs(np.sin(q[:, 1] * .42)) * 7 + 1.1)
    m.add(ell(q, (0, 0, 0), (13, 14.2, 13)) + np.clip(g, 0, 1.1), .95, t=0); m.add(cyl(p - V(0, -11, 0), 5, 3), 1., t=1); m.add(box(p, (4, -15, 0), (8, 1.7, 3), .6), 1., t=2)
    m.add(cap(p, (11, -14, 0), (14.5, -1, 3), 1.6), 1., t=2); m.add(torus(p - V(-8, -14, 2), 4.4, 1.2), 1., t=1)
def rapid_fire(m, P):
    p = rot(rot(P, 'z', .62), 'x', .5)
    for i in range(6): a = i / 6 * 2 * pi + .3; c, s = 6 * np.cos(a), 6 * np.sin(a); b = cyl(p - V(c, -5, s), 2.7, 14); m.add(np.maximum(b, -cyl(p - V(c, -19, s), 1.5, 3)), 1., t=0)
    for y in (-13, -2): m.add(np.maximum(cyl(p - V(0, y, 0), 9.6, 1.6), 0 * b - 99), 1., t=1)
    m.add(cyl(p - V(0, 12, 0), 10, 6) - .8, .9, t=2)
def heal(m, P):
    p = rot(rot(P, 'y', -.35), 'x', .18); d = np.minimum(np.maximum(np.abs(p[:, 0]) - 6.4, np.abs(p[:, 1]) - 17), np.maximum(np.abs(p[:, 0]) - 17, np.abs(p[:, 1]) - 6.4))
    m.add(slab(d, p[:, 2], 5, 2), 1., t=1); m.add(slab(d + 2.7, p[:, 2] - 3, 3.4, .8), 1., .35, t=0)
def spread_shot(m, P):
    for i in range(-2, 3): a = i * .42; u, w = np.sin(a), -np.cos(a); o = V(0, 15, 0); shot(m, P - o, (u * 12, w * 12, 0), (u * 29, w * 29, 0), 2.7)
    m.add(np.maximum(sph(P, (0, 17, 0), 9), P[:, 1] - 18), 1., t=2); m.add(torus(P - V(0, 16, 0), 8.6, 1.7, 1), 1., t=1)
def homing(m, P):
    p = rot(rot(P, 'y', -.4), 'x', .3); m.add(torus(p, 13.4, 2.3), 1., t=0)
    for i in range(4): q = rot(p, 'z', i * pi / 2); m.add(box(q, (0, -15, 0), (1.7, 4.6, 2.2), .6), 1., t=2)
    q = p - V(0, 0, 1); m.add((np.abs(q).sum(1) - 7.6) * .58, 1., .3, t=1)
def rocket(m, p, k=1.):
    q = p / k; y = q[:, 1]; r = np.hypot(q[:, 0], q[:, 2]); prof = np.where(y < -5, 4.2 * np.sqrt(np.clip(1 - ((y + 5) / 10.5) ** 2, 0, 1)), 4.2)
    m.add(np.maximum(r - prof, np.abs(y) - 15.5) * .7 * k, 1., t=0); m.add(np.maximum(r - prof - .35, np.maximum(y + 8, -15.6 - y)) * .7 * k, 1., t=1)
    for i in range(4): s = rot(q, 'y', i * pi / 2 + .6); m.add(np.maximum(np.maximum(np.abs(s[:, 2]) - .9, s[:, 0] - (y - 1) * .75), np.maximum(-s[:, 0], y - 12)) * .7 * k, 1., t=2)
    m.add(cap(q, (0, 12, 0), (0, 17, 0), 3, 1.4) * k, 1., .9, t=1)
def missile_salvo(m, P):
    for x, y, k in ((-11.5, 5, .84), (11.5, 5, .84), (0, -2, 1.05)): rocket(m, P - V(x, y, -4 if k < 1 else 2), k)
def tractor_beam(m, P):
    p = rot(rot(P, 'z', -.45), 'y', .3); q = mir(p); R = torus(p - V(0, 5, 0), 10, 4.6); m.add(np.maximum(np.where(p[:, 1] > 5, R, 99), 0 * R - 99), 1., t=0)
    m.add(cap(q, (10, 5, 0), (10, -5, 0), 4.6), 1., t=0); m.add(cyl(q - V(10, -10, 0), 5, 4) - .3, 1., t=1); m.add(sph(p, (0, -8, 0), 3.6), 1., .5, t=2)
def laser(m, P):
    m.add(cyl(P - V(0, -6, 0), 3.6, 17), 1., .95, t=0); m.add(cyl(P - V(0, -6, -3), 6.4, 17), .9, .45, t=0)
    m.add(np.maximum(np.maximum(np.hypot(P[:, 0], P[:, 2]) - 7 - (P[:, 1] - 6) * .5, 6 - P[:, 1]), P[:, 1] - 18) * .8, .95, t=1); q = mir(P); m.add(cap(q, (13, 17, 0), (10.5, 0, 0), 2.6, 1.7), 1., t=1)
    for y in (9, 15): m.add(torus(P - V(0, y, 0), 7.4 + (y - 6) * .5, 1.3, 1), 1., t=2)
def magnetic_field(m, P):
    p = rot(P, 'z', .5); c = V(0, 28, 0); d = np.maximum(np.abs(ln((p - c) * V(1, 1, .8)) - 26) - 2.2, p[:, 1] - 12); m.add(d * .8, 1., t=0)
    q = mir(p); m.add(sph(q, (20, 11, 0), 3.4), 1., t=2); m.add(cap(p, (0, -4, 3), (-11, -17, 3), 2.6, .8), .8, .4, t=1); m.add(cap(p, (0, -4, 3), (9, -14.5, 3), 2.6), .8, .4, t=1); m.add(sph(p, (10, -16, 3), 4.6), 1., .3, t=1)
def clone(m, P):
    for o, k, t in ((V(7.5, 6, -14), 1.05, 1), (V(-5.5, -4, 8), 1.32, 0)): s = i_ship((P - o) / k); m.add(s.d * k, s.a, .22 if t else 0, t=t)
def time_slow(m, P):
    p = rot(P, 'z', .22); y = p[:, 1]; r = np.hypot(p[:, 0], p[:, 2]); prof = 1.6 + 9 * np.clip(np.abs(y) / 13, 0, 1) ** .8
    m.add(np.maximum(r - prof, np.abs(y) - 14) * .7, .9, .2, t=0); m.add(np.maximum(r - prof - .5, np.maximum(4 - y, y - 13.5)) * .7, 1., .5, t=1); m.add(np.maximum(r - prof - .5, np.maximum(-7 - y, y + 2)) * .7, 1., .5, t=1)
    for s in (-1, 1): m.add(cyl(p - V(0, 16 * s, 0), 12.6, 1.6) - .8, 1., t=2)
    for a in (.5, 2.3, 4.1): m.add(cap(p, (12 * np.cos(a), -15, 12 * np.sin(a)), (12 * np.cos(a), 15, 12 * np.sin(a)), 1.2), 1., t=2)
def piercing(m, P):
    p = rot(P, 'z', .75); y = p[:, 1]; r = np.hypot(p[:, 0], p[:, 2]); q = rot(p, 'x', .95); m.add(np.maximum(np.abs(np.hypot(q[:, 0], q[:, 1]) - 11) - 4.2, np.abs(q[:, 2]) - 2) - .4, 1., t=1)
    m.add(cap(p, (0, 21, 0), (0, -12, 0), 2.8), 1., .45, t=0); m.add(np.maximum(r - (y + 24) * .5, np.maximum(-24 - y, y + 10)) * .85, 1., .3, t=2)
def overcharge(m, P):
    p = rot(rot(P, 'z', .3), 'x', .25); m.add(cyl(p - V(0, 2, 0), 10.5, 14) - .8, .95, t=0); m.add(cyl(p - V(0, -14, 0), 4.6, 4) - .4, 1., t=2)
    for y in (-11, 15): m.add(torus(p - V(0, y, 0), 10.8, 1.6, 1), 1., t=2)
    q = p - V(0, 2, 11); m.add(slab(poly(q / .62, BOLT), q[:, 2] / .62, 3, 1) * .62, .8, .42, t=1)
def drone(m, P):
    p = rot(P, 'y', -.3); q = mir(p); m.add(sph(p, (0, 0, 0), 10.4), 1., t=0); m.add(np.maximum(sph(p, (0, 0, 0), 11.2), np.abs(p[:, 1]) - 1), .8, t=0); m.add(torus(p - V(0, 0, 9), 5, 1.6), 1., t=2); m.add(sph(p, (0, 0, 7), 5), 1., .75, t=1)
    m.add(cap(q, (9, 0, 0), (16, 0, 0), 2), .9, t=0); m.add(cap(q, (17, -7, 0), (17, 7, 0), 3.4), 1., t=0); m.add(cap(q, (17, 8, 0), (17, 12, 0), 2.6, 1.2), 1., .7, t=2); m.add(cap(p, (0, -9, 0), (3, -17, 0), 1.2), 1., t=0); m.add(sph(p, (3, -17, 0), 2.4), 1., .5, t=2)
def black_hole(m, P):
    p = rot(rot(P, 'z', -.38), 'x', 1.12); r = np.hypot(p[:, 0], p[:, 1]); an = np.arctan2(p[:, 1], p[:, 0]); w = np.sin(an * 2 + r * .55)
    m.add(np.maximum(np.maximum(r - 20, 11.5 - r), np.abs(p[:, 2]) - 1.2) * .8, 1., np.where(r < 14.4, .7, .4 + .2 * w), t=np.where(r < 15.6, 1, 0)); m.add(sph(P, (0, 0, 0), 9.4), .05, t=2); m.add(torus(P, 10.6, 1.2), .8, .62, t=1)
def emp(m, P):
    m.add(cyl(P - V(0, 17, 0), 11, 1.8) - .8, .9, t=0); m.add(cyl(P - V(0, 7, 0), 4.4, 9), .8, t=0)
    for y in range(0, 15, 3): m.add(torus(P - V(0, y, 0), 5, 1.4, 1), 1., t=1)
    p = rot(P - V(0, -7, 0), 'x', .3); m.add(torus(p, 9.4, 4.4, 1), 1., .2, t=2)
    q = mir(P)
    for a, b in (((14, -9, 0), (17, -13, 0)), ((17, -13, 0), (15.5, -16, 0)), ((15.5, -16, 0), (20, -20, 0)), ((13, -2, 0), (17, 1, 0)), ((17, 1, 0), (16, 4, 0)), ((16, 4, 0), (20, 8, 0))): m.add(cap(q, a, b, 1.3), .8, .5, t=1)
    m.add(cap(P, (0, -12, 2), (-2, -16, 2), 1.3), .8, .5, t=1); m.add(cap(P, (-2, -16, 2), (1, -20, 2), 1.3), .8, .5, t=1)
def rain_of_fire(m, P):
    for x, y, k in ((-9, 0, 1.), (4, 11, 1.2), (13, -3, .8)):
        m.add(cap(P, (x, y, 0), (x + 9 * k, y - 21 * k, 0), 5.6 * k, .8), .7, .3, k=.8, t=1); m.add(cap(P, (x + 2, y - 3, 2.4 * k), (x + 5 * k, y - 11 * k, 2), 3.6 * k, .8), .8, .62, t=1); m.add(sph(P, (x - .6, y + 1.4, 2.6 * k), 4.5 * k), .75, t=0)
def chain_lightning(m, P):
    N = ((-13, -12, 0), (13, -6, 0), (-5, 14, 0))
    for a, b in ((0, 1), (1, 2)):
        a, b = V(*N[a]), V(*N[b]); d = b - a; n = V(-d[1], d[0], 0) / np.linalg.norm(d); pts = [a, a + d * .36 + n * 4.4, a + d * .5 - n * 3.6, a + d * .68 + n * 3, b]
        for u, w in zip(pts, pts[1:]): m.add(cap(P, u, w, 2.1), .75, .42, t=1)
    for c, r in zip(N, (6, 6.6, 6)): m.add(sph(P, c, r), 1., t=0); m.add(torus(rot(P - V(*c), 'x', 1.1), r + .6, 1.3), 1., t=2)
def vortex(m, P):
    p = rot(P, 'x', .3)
    for i in range(4):
        q = rot(p, 'z', i * pi / 2 + .2); m.add(slab(poly(q, [(-4, -4), (-3, -13), (4, -19), (14, -21), (8.5, -15), (6.4, -9), (6, -2)]), q[:, 2] + (q[:, 0] - 3) * .3, 2.2, .7) * .85, 1., t=0)
    m.add(torus(p, 6.4, 2.4), 1., t=1); m.add(sph(p, (0, 0, 1), 4.6), 1., .4, t=2)
def snowball(m, P):
    n = .55 * np.sin(P[:, 0] * .7 + 1) * np.sin(P[:, 1] * .8) + .45 * np.sin(P[:, 1] * .5 + P[:, 2] * .7); m.add(sph(P, (3, 2, 0), 14.5) - n, 1., t=0)
    for c, r in (((-15, -13, 0), 4), ((-18, -3, 0), 2.6), ((-5, -18, 0), 2.6)): m.add(sph(P, c, r), 1., t=0)
    q = P - V(3, 2, 15)
    for i in range(3): a = i * pi / 3 + .2; u = V(np.cos(a) * 8, np.sin(a) * 8, -1.6); m.add(cap(q, u * V(1, 1, 1.6), (0, 0, 0), 1.3), .5, t=1); m.add(cap(q, -u * V(1, 1, -1.6), (0, 0, 0), 1.3), .5, t=1)
def orbit_garland(m, P):
    p = rot(rot(P, 'y', -.3), 'x', .25); an = np.arctan2(p[:, 1], p[:, 0]); m.add((torus(p, 13, 3.6) + .9 * np.sin(an * 15) * np.sin(np.arctan2(p[:, 2], np.hypot(p[:, 0], p[:, 1]) - 13) * 3)) * .8, .8, t=0)
    for i in range(8): a = i / 8 * 2 * pi + .2; m.add(sph(p, (13 * np.cos(a), 13 * np.sin(a), 4), 3.3), 1., .45, t=1 + i % 2)
def midnight_fireworks(m, P):
    for i in range(12):
        a = i / 12 * 2 * pi; L = 18 if i % 2 else 14; u = V(np.cos(a), np.sin(a), 0); m.add(cap(P, u * 6, u * (L - 3), .9, 1.6), 1., .7, t=1); m.add(sph(P, u * L, 2.7 if i % 2 else 2.2), 1., .45, t=0 if i % 2 else 2)
    m.add(sph(P, (0, 0, 0), 4.6), 1., .98, t=1)
def stellar_toast(m, P):
    for s in (-1, 1):
        p = rot(P - V(8.4 * s, -2, 2 * s), 'z', .34 * s); y = p[:, 1]; r = np.hypot(p[:, 0], p[:, 2]); prof = 6.6 - 5 * np.clip((y + 1) / 8, 0, 1) ** 2
        m.add(np.maximum(r - prof, np.maximum(-15 - y, y - 7)) * .8, 1., np.where(y > -10, .4, 0), t=np.where(y > -10, 1, 0)); m.add(cap(p, (0, 6, 0), (0, 17, 0), 1.3), 1., t=0); m.add(cyl(p - V(0, 18, 0), 5.6, .9) - .4, 1., t=0)
    for x, y, r in ((0, -19, 1.8), (-5, -20, 1.2), (5, -21, 1.3)): m.add(sph(P, (x, y, 0), r), 1., .9, t=1)
def god_mode(m, P):
    p = rot(P, 'x', .3); an = np.arctan2(p[:, 0], p[:, 2]); r = np.hypot(p[:, 0], p[:, 2]); u = np.abs((an / (2 * pi) * 7) % 1 - .5) * 2; top = -13 + 13 * (1 - u) ; q = r - 14.5 - (-p[:, 1]) * .1
    m.add(np.maximum(np.abs(q) - 1.4, np.maximum(p[:, 1] - 11, top - p[:, 1])) * .55, 1., t=0); m.add(torus(p - V(0, 10, 0), 14, 2.3, 1), 1., t=0)
    for i in range(7): a = (i + .5) / 7 * 2 * pi; m.add(sph(p, (16 * np.sin(a + pi / 7), -14, 16 * np.cos(a + pi / 7)), 2.6), 1., t=2)
    for i in range(7): a = i / 7 * 2 * pi; m.add(sph(p, (14 * np.sin(a), 3.5, 14 * np.cos(a)), 3), 1., .4, t=1)
def nuke(m, P):
    p = rot(P, 'z', .55); q = p - V(0, 3, 0); y = q[:, 1]; m.add(ell(q, (0, 0, 0), (10.8, 15.5, 10.8)), .95, t=0); m.add(np.maximum(ell(q, (0, 0, 0), (11.4, 16.1, 11.4)), np.abs(y + 1) - 2.6), 1., .25, t=1)
    m.add(np.maximum(ell(q, (0, 0, 0), (11.2, 15.9, 11.2)), 10 - y), 1., t=1); m.add(cyl(p - V(0, -14, 0), 8.2, 1.7) - .4, 1., t=2)
    for i in range(4): s = rot(p, 'y', i * pi / 2 + .5); m.add(box(s, (5, -13, 0), (5.4, 6, .9), .3), 1., t=2)
def time_warp(m, P):
    p = rot(P, 'y', -.25); r = np.hypot(p[:, 0], p[:, 1]); an = np.arctan2(p[:, 1], p[:, 0]); m.add(cyl(p, 10.5, 2.4, 2), 1., t=0)
    m.add(cap(p, (0, 0, 3), (0, -7, 3), 1.3), .15, t=0); m.add(cap(p, (0, 0, 3), (5, 2.4, 3), 1.3), .15, t=0); m.add(torus(p, 10.6, 1.8), 1., t=2)
    m.add(np.maximum(np.maximum(np.abs(r - 16.4) - 2, np.abs(p[:, 2]) - 2), np.where((an > -2.75) & (an < -1.75), 3., -9.)) * .7, 1., .4, t=1); m.add(slab(poly(p - V(-15.6, -6.2, 0), [(-6.4, 1), (6.4, 1), (0, -9.5)]) , p[:, 2], 3, .8), 1., .4, t=1)
def phoenix(m, P):
    q = mir(P); W = [(2, -4), (8, -11), (15, -17), (21, -18), (19.6, -10), (18, -9), (17.6, -3), (15.4, -3.4), (13.8, 2), (11.4, 1), (9, 6), (3, 6)]
    m.add(slab(poly(q, W), P[:, 2] + (q[:, 0] - 2) * .22, 2.4, .8) * .85, .62, .2, t=0); m.add(slab(poly(q * V(1.25, 1.3, 1) + V(0, -1, 0), W), P[:, 2] - 1.6 + (q[:, 0] - 2) * .22, 2.2, .8) * .7, .85, .45, t=0)
    m.add(ell(P, (0, 1, 1), (4.8, 9.5, 5)), 1., t=1); m.add(sph(P, (0, -10, 3), 4.2), 1., t=1); m.add(cap(P, (0, -10, 6), (0, -6.4, 9), 1.8, .5), 1., t=0)
    for a in (-.55, 0, .55): m.add(cap(P, (0, 8, 0), (np.sin(a) * 14, 8 + np.cos(a) * 12, 0), 2.6, .8), 1., .5, t=0)
    m.add(cap(P, (0, -13, 2), (0, -19, 0), 1.6, .5), 1., .6, t=0)
def storm(m, P):
    for c, r in (((-9, -6, 0), 7.4), ((1, -11, 0), 8.6), ((10, -6, 0), 7.4), ((0, -4, 3), 7.6)): m.add(sph(P, c, r), 1., k=2.4, t=0)
    bolt(m, P, (-1, 8, 6), .68); bolt(m, P, (12, 8, 0), .42); bolt(m, P, (-12.5, 8, 0), .42)

_R = dict(shield=(AQUA, IVORY, GOLD), speed_boost=(STEEL, GOLD, IVORY), triple_shot=(STEEL, GOLD, GOLD), frag_bomb=(STEEL, GOLD, IVORY), rapid_fire=(STEEL, GOLD, VIOLET), heal=(GREEN, IVORY, IVORY), spread_shot=(GREEN, GOLD, STEEL),
 homing=(AQUA, GOLD, IVORY), missile_salvo=(IVORY, GOLD, VIOLET), tractor_beam=(VIOLET, IVORY, GOLD), laser=(GREEN, STEEL, GOLD), magnetic_field=(AQUA, GOLD, IVORY), clone=(IVORY, AQUA, GOLD), time_slow=(STEEL, GOLD, IVORY), piercing=(GREEN, STEEL, IVORY),
 overcharge=(STEEL, GOLD, IVORY), drone=(IVORY, VIOLET, GOLD), black_hole=(VIOLET, GOLD, COAL), emp=(STEEL, GOLD, AQUA), rain_of_fire=(COAL, GOLD, IVORY), chain_lightning=(VIOLET, GOLD, IVORY), vortex=(STEEL, GOLD, VIOLET), snowball=(ramp('2f4f86', '84b1df', 'e4f3ff', 'ffffff'), AQUA, IVORY),
 orbit_garland=(GREEN, GOLD, VIOLET), midnight_fireworks=(VIOLET, GOLD, AQUA), stellar_toast=(ramp('2f4f86', '84b1df', 'e4f3ff', 'ffffff'), GOLD, IVORY), god_mode=(GOLD, VIOLET, IVORY), nuke=(COAL, GOLD, STEEL), time_warp=(IVORY, GOLD, VIOLET), phoenix=(GOLD, IVORY, IVORY), storm=(VIOLET, GOLD, IVORY))
ICONS = {k: (scene(globals()[k]), r) for k, r in _R.items()}
def bake(i): fn, r = list(ICONS.values())[i]; return toimg(render(fn, 44, 44, 4, zt=34), r, .8, outline=(8, 13, 36), expo=1.25)
