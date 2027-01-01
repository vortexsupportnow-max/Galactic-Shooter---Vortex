"""The objects of the home and of the exchange: the lunar base, the pilot's ship seen close, the hangar icon, coins and token.
Baked by bake_game.py (python3 art/bake_game.py homeBase big_selene coin1 ...)."""
from bosses import *
import props
def dome(m, p, c, r, ribs=12):
    q = p - V(*c); an = np.arctan2(q[:, 0], q[:, 2]); win = np.cos(an * ribs) < .55
    m.add((np.maximum(ln(q * V(1, 1.08, 1)) - r, q[:, 1] - 1) - .5 * (np.cos(an * ribs) > .93)) * .85, .95, t=2)
    m.add(np.maximum(np.abs(np.hypot(q[:, 0], q[:, 2]) - r * .93) - .8, np.abs(q[:, 1] + r * .3) - 1.5), np.where(win, 1., .3), np.where(win, .92, 0), t=1)      # lit windows
    m.add(np.maximum(np.hypot(q[:, 0], q[:, 2]) - r - 1.4, np.abs(q[:, 1] - 1) - 1.6), .7, t=2)
def base(P):
    p = rot(P - V(0, 10, 0), 'x', -.42); m = M(len(p))
    dome(m, p, (-16, 8, 0), 21); dome(m, p, (20, 9, 12), 13, 10); dome(m, p, (24, 6, -16), 10, 8)
    m.add(cap(p, (-4, 6, 6), (16, 7, 10), 3.6), .75, t=2); m.add(cap(p, (0, 6, -4), (22, 5, -14), 3), .75, t=2)
    m.add(cap(p, (-16, -13, 0), (-16, -30, 0), 1., .5), .9, t=2); m.add(sph(p, (-16, -31, 0), 1.6), 1., 1., t=1)
    q = rot(p - V(24, -6, -16), 'z', -.6); m.add(np.maximum(np.abs(ln(q - V(0, -8, 0)) - 7.5) - .6, -q[:, 1] - 5) * .8, 1., t=2); m.add(cap(p, (24, -2, -16), (25, -8, -16), .8), .8, t=2)
    m.add(box(p, (-16, 6, 21), (4.4, 4.5, 2.5), .6), .9, t=2); m.add(box(p, (-16, 7, 23.4), (2.6, 3, .6), .2), 1., .95, t=1); return m
def hangar(P):
    p = rot(P - V(0, 10, 0), 'x', -.40); m = M(len(p)); r = np.hypot(p[:, 0], (p[:, 1] - 10) * 1.12)
    shell = np.maximum(np.maximum(np.maximum(r - 38, -(r - 34)), p[:, 1] - 10), np.abs(p[:, 2]) - 26); m.add((shell - .9 * (np.abs(((p[:, 2] + 26) / 8.7) % 1 - .5) > .36)) * .7, .95, t=2)
    m.add(np.maximum(np.maximum(r - 34, p[:, 1] - 10), np.abs(p[:, 2] + 20) - 2), .5, .1, t=0)
    m.add(np.maximum(np.maximum(np.abs(r - 36.4) - 2.4, p[:, 1] - 10), np.abs(p[:, 2] - 26.4) - 1.4) * .8, 1., t=1)
    m.add(box(p, (0, 12, 10), (44, 1.8, 40), .6), .72, t=2)
    for z in (30, 40): m.add(box(p, (0, 10.4, z), (1.2, .8, 2.6), .2), 1., .9, t=1)
    for x in (-22, -11, 0, 11, 22): m.add(cap(p, (x, -22 + abs(x) * .25, 24), (x, -22 + abs(x) * .25, 0), 1.2), 1., 1., t=1)
    s = ship(0)(rot(p - V(0, 2, 16), 'x', 1.15) * .95); m.add(s.d, np.where(s.a < .3, .35, 1.), t=2); return m
def pile(cols):
    def S(P):
        p = rot(P - V(0, 14, 0), 'x', -.62); m = M(len(p))
        for x, z, n in cols:
            for i in range(n):
                q = p - V(x + .9 * np.sin(i * 2.1 + x), -i * 4.5, z + .8 * np.cos(i * 1.7 + z)); r = np.hypot(q[:, 0], q[:, 2]); y = np.abs(q[:, 1])
                m.add(np.maximum(r - 13 - .35 * np.sign(np.sin(np.arctan2(q[:, 2], q[:, 0]) * 18)), y - 2.1) * .85, .95, t=1); m.add(np.maximum(np.abs(r - 11.6) - .9, y - 2.6), 1., t=1)
                m.add(np.maximum(np.maximum(r - 7, -(np.hypot(q[:, 0] - 3.6, q[:, 2] + 2) - 6)), y - 2.7), .5, t=1)      # a crescent on each face
        return m
    return S
def token(P):
    p = rot(rot(P, 'x', -.25), 'y', .35); m = M(len(p)); q = np.abs(p); hx = np.maximum(q[:, 0] * .866 + q[:, 1] * .5, q[:, 1])
    m.add(np.maximum(hx - 20, q[:, 2] - 3.2) * .85, .9, t=2); m.add(np.maximum(np.abs(hx - 18.6) - 1.6, q[:, 2] - 4.2) * .85, 1., t=1)
    for dy in (-5, 4): m.add(np.maximum(np.maximum(np.abs(p[:, 1] - dy - np.abs(p[:, 0]) * .75 + 3) - 2.1, q[:, 0] - 10), q[:, 2] - 4.6) * .75, 1., .5, t=1)
    return m
GOLD = hexs('2a1606 5a3410 8f5a18 c48425 e9ab38 ffc24d ffdd85 fff6d2')
#          model, scale, w, h
SPR = dict(homeBase=(base, 3.4, 326, 258), coin1=(pile([(0, 0, 3), (15, 16, 1)]), 1., 64, 70), coin2=(pile([(-13, 0, 5), (14, 2, 3), (0, 22, 1)]), 1., 76, 72),
           coin3=(pile([(-24, 0, 6), (2, -6, 9), (27, 0, 4), (-9, 24, 2), (18, 24, 1)]), 1., 100, 92), token=(token, 1.25, 62, 62))
def bake_home(k, E3):
    fn, z, w, h = SPR[k]; big = w > 150
    im = toimg(render(scaled(fn, z), w, h, 2 if big else 3, zt=160 if big else 60, steps=90), E3 if big else [E3[0], GOLD, E3[2]], .8, expo=1.25); return im.crop(im.getbbox())
def bake_ship(hull, model, IDX):      # the hull strips' tones (material + light level), four times as big
    if hull == 'selene': fn, z = props.i_ship, 7.
    else: fn, z = model, 4.6
    return toimg(render(scaled(fn, z), 226, 264, 2, zt=120, steps=90), list(IDX), .8, outline=(0, 0, 0), expo=1.2)
