"""The sets of the film scenes (campaign): python3 art/cinema.py [name …] writes src/cine_*.png, then packs
public/js/cinema_art.js. Chapter 1, opening: Selene at night, the Vortex, the hangar, the pilot's visor."""
import base64, io, os, sys
from multiprocessing import Pool
from film import *
from models import ship, pi
from terrain import fbm
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, 'src')
def flat(q, y): return q[:, 1] - y
def cyl(q, c, r, h, ax=1): o = [i for i in range(3) if i != ax]; p = q - V(*c); return np.maximum(np.hypot(p[:, o[0]], p[:, o[1]]) - r, np.abs(p[:, ax]) - h)

# ── Selene, seen from the plain ─────────────────────────────────────────────
#            hull              dark metal        glass/dark      regolith        gold trim
BASE = [(.80, .80, .84, .3, 0), (.24, .27, .36, .3, 0), (.05, .07, .13, .9, 0), (.62, .56, .54, 0, 0), (.95, .62, .20, .4, 0), (1, .58, .20, 0, 1.7), (.55, .95, .95, 0, 1.6)]
def base(lit):
    win = 5 if lit else 2
    def S(P):
        s = Set(len(P)); x, y, z = P[:, 0], P[:, 1], P[:, 2]
        g = y + 1.2 * np.sin(x * .045 + 1) * np.sin(z * .06) + .35 * np.sin(x * .21 + z * .13) * np.sin(z * .27) + .12 * np.sin(x * 1.3 + z) * np.sin(z * 1.7 - x * .6)
        for cx, cz, r in ((-150, 34, 17), (-58, 84, 13), (118, 78, 16), (34, 118, 12), (-112, 112, 15), (52, 74, 5), (-30, 62, 4), (-86, 58, 5), (10, 96, 4), (170, 30, 10), (-8, 140, 7), (76, 140, 9), (-64, 142, 6)):      # craters: a bowl and its rim
            k = np.hypot(x - cx, z - cz) / r; g = g + np.where(k < 1, (1 - k * k) * r * .22, 0) - .10 * r * np.exp(-((k - 1.05) / .22) ** 2)
        s.add(g * .72, 3)
        for cx, cz, r in ((-40, 104, 1.6), (22, 70, 1.2), (96, 108, 2), (-128, 82, 1.8), (-76, 118, 1), (60, 128, 1.3), (-2, 122, .9), (140, 52, 1.7)): s.add(ell(P, (cx, .3, cz), (r * 1.3, r, r)), 3)
        for cx, cz, r in ((-60, -6, 30), (4, -30, 21), (-104, -26, 17)):                                  # domes: ribs, a ring of windows, a lantern
            d = sph(P, (cx, -2, cz), r); an = np.arctan2(z - cz, x - cx); rib = np.abs(((an * 7 / pi) % 1) - .5) * r * pi / 7; s.add(d, np.where(rib < .8, 1, 0)); ring = np.abs(y - r * .36) < r * .075
            s.m = np.where((np.abs(d) < .3) & ring & (rib > 1.4), win, s.m); s.add(cyl(P, (cx, r * .98 - 1, cz), r * .15, 2), 4); s.add(cyl(P, (cx, 1.5, cz), r * 1.04, 2.4), 1)
        s.add(cap(P, (-60, 5, -6), (4, 5, -30), 5.4), 0); s.add(cap(P, (-60, 5, -6), (-104, 4, -26), 4.4), 0); s.add(cap(P, (4, 5, -30), (62, 6, -22), 5.2), 0)
        h = np.maximum(np.maximum(np.hypot(x - 84, y * 1.12) - 32, np.abs(z + 20) - 34), -y); rb = np.abs((z + 20) % 11 - 5.5) < .9; s.add(h * .9, np.where(rb, 1, 0))            # hangar: a ribbed vault
        gate = np.maximum(np.hypot(x - 84, y * 1.12) - 26, np.abs(z - 14) - 1.2); s.add(gate, np.where(np.abs(((x - 84) % 8.6) - 4.3) < .5, 2, 1)); s.add(box(P, (84, 26.5, 15.5), (9, 1, .8)), win); s.add(box(P, (84, .6, 40), (24, .6, 26)), 1)
        for lx in (62, 106): 
            for lz in (22, 42, 62): s.add(sph(P, (lx, 1.8, lz), 1.1), 6 if lit else 1)
        s.add(cyl(P, (32, 22, -52), 4.2, 26), 0); s.add(cyl(P, (32, 50, -52), 9, 4.5), 0); s.m = np.where((np.abs(cyl(P, (32, 50, -52), 9, 4.5)) < .3) & (np.abs(y - 50.5) < 2.2) & (np.abs((np.arctan2(z + 52, x - 32) * 5) % 1 - .5) < .42), win, s.m)      # control tower
        s.add(cap(P, (32, 54, -52), (32, 78, -52), .8, .4), 1); s.add(sph(P, (32, 79, -52), 1.2), 5 if lit else 1)
        q = rot(P - V(-140, 25, -40), 'x', -.9); q = rot(q, 'z', .3); r = np.hypot(q[:, 0], q[:, 1]); s.add(np.maximum(np.abs(q[:, 2] - r * r / 46) - .7, r - 19) * .7, 0); s.add(cap(q, (0, 0, 0), (0, 0, 15), .6), 1); s.add(sph(q, (0, 0, 15), 1.7), 4); s.add(cap(P, (-140, 0, -44), (-140, 24, -44), 2.4), 1)
        for k in range(3): c = (138 + k * 27, 9, -30 + k * 8); q = rot(P - V(*c), 'x', .7); s.add(box(q, (0, 0, 0), (11, 7.5, .5)), np.where((np.abs(q[:, 0] % 5.5 - 2.75) < .4) | (np.abs(q[:, 1] % 5 - 2.5) < .35), 0, 2)); s.add(cap(P, (c[0], 0, c[2]), (c[0], 8, c[2]), .8), 1)
        s.add(cap(P, (-22, 0, 46), (-22, 17, 46), .75, .55), 1); s.add(cap(P, (-22, 17, 46), (-17, 18.6, 46), .5), 1); s.add(box(P, (-15.6, 17.8, 46), (2, .7, 1.1), .3), 5 if lit else 1)            # the first lamp
        return s
    return S
CAM = ((-8, 19, 235), (-4, 26, 0), 25)
OFF = BASE[:5] + [BASE[2], BASE[1]]
def selene(_):                   # night, the first lamp, then the whole base awake
    lamps = [('sun', (-.55, .55, .35), (.17, .28, .52)), ('sun', (.7, .25, -.6), (.10, .10, .30)), ((-15.6, 15.5, 46.5), (4.2, 2.3, .85), 20),
             ((-60, 14, 32), (1.5, .85, .36), 16), ((4, 10, -4), (1.3, .75, .32), 13), ((84, 22, 24), (2.4, 1.4, .6), 20), ((-104, 9, -4), (1.1, .65, .28), 11), ((84, 3, 52), (.35, 1.0, 1.0), 24), ((32, 56, -40), (.9, .55, .25), 14)]
    amb = (.06, .085, .20); sky = {0: 1, 1: 1}
    Cs, A = shoot(base(1), BASE, 560, 190, *CAM[:2], CAM[2], lamps, mixes=[(OFF, amb, sky), (OFF, amb, {**sky, 2: 1}), (BASE, amb, None)])
    return {k: pixels(tone(C, 1.35), A, n, 14) for k, C, n in zip(('night', 'lamp', 'alive'), Cs, (30, 34, 44))}

# ── The Vortex: a wound in the sky, twelve frames that loop ─────────────────
def rift(i, n=12, w=260, h=150):
    rng = np.random.default_rng(4); T = 512; nz = [fbm(T, T, rng, 1.9, 3), fbm(T, T, rng, 1.6, 8)]; ph = i / n
    y, x = np.mgrid[0:h, 0:w]; X = (x + .5 - w / 2) / (w / 2); Y = (y + .5 - h / 2) / (h / 2); a = np.radians(-14); X, Y = X * np.cos(a) - Y * np.sin(a) * h / w, X * np.sin(a) * w / h + Y * np.cos(a)
    r = np.hypot(X, Y * 1.25); th = np.arctan2(Y * 1.25, X); u = np.log(np.maximum(r, .02)); sw = th + u * 2.1
    def layer(k, arms): return nz[k][((u * .16 + ph * (1 if k == 0 else 2) * .25) * T * 4).astype(int) % T, ((sw / (2 * pi) * arms) % 1 * T).astype(int) % T]
    v = .55 + .26 * layer(0, 1) + .14 * layer(1, 2); arm = .5 + .5 * np.cos(sw * 2 + 2 * pi * ph); v = v * (.55 + .75 * arm); v *= np.clip((1 - r) / .8, 0, 1) ** .7 * (.8 + .5 * np.clip((r - .3) / .3, 0, 1)); v += 1.5 * np.exp(-((r - .17) / .05) ** 2) + .35 * np.exp(-((r - .17) / .16) ** 2); v = np.where(r < .15, v * np.clip((r - .06) / .1, 0, 1) ** 2, v)
    P = np.array([[10, 16, 40], [30, 22, 84], [66, 40, 150], [112, 78, 206], [170, 140, 240], [222, 206, 255], [255, 246, 226]], f) / 255; g = np.clip(v, 0, 1.15) / 1.15 * 6; k = np.clip(g.astype(int), 0, 5); C = P[k] + (P[k + 1] - P[k]) * (g - k)[..., None]
    A = np.clip((1.02 - r) * 3 - .5 + .5 * nz[1][:h, :w], 0, 1); b = np.tile(B4, (h // 4 + 1, w // 4 + 1))[:h, :w]; A = np.where(np.clip(v * 2.3, 0, 1) * A + b * .9 > .42, 1, 0) * (r < 1); A = np.where(r < .2, 1, A)
    return pixels(C, A, 14, 26)

# ── The hangar: the last ship seen from behind, the gate in front of it ─────
#            wall            rib              floor             ship hull        ship dark        ship trim        lamp           wreck          line           nozzle
HANG = [(.30, .34, .46, .1, 0), (.20, .23, .33, .3, 0), (.26, .28, .36, .55, 0), (.88, .84, .78, .45, 0), (.10, .12, .18, .8, 0), (.94, .60, .20, .5, 0), (1, .86, .62, 0, 2.2), (.32, .29, .30, .2, 0), (.95, .66, .24, 0, .12), (.35, .95, .60, 0, 0)]
_ship = ship(0)
def craft(P, c, k=1.25):         # the game's own ship model, laid flat with its nose to the gate
    q = (P - V(*c)) / k; p = np.stack([q[:, 0], q[:, 2], q[:, 1]], -1); near = (np.abs(p) - V(24, 32, 11)).max(1); d = np.maximum(near, .5) * k; m = np.full(len(P), 3); I = np.where(near < 3)[0]
    if len(I): s = _ship(p[I].astype(f)); d[I] = s.d * k * .9; a = s.a; y = p[I][:, 1]; m[I] = np.where(a < .2, 4, np.where(a < .5, 5, 3)); m[I] = np.where((a < .06) & (y > 14), 9, m[I])
    return d, m
def hangar(gate=True, wrecks=True, ship_=True):
    def S(P):
        s = Set(len(P)); x, y, z = P[:, 0], P[:, 1], P[:, 2]; ax = np.abs(x)
        s.add(y, np.where((np.abs(ax - 26) < .9) & (z % 14 < 9), 8, 2)); s.add(np.maximum(82 - np.hypot(x, y * 1.18), -1e3) * .8, 0)
        rb = np.abs((z + 7) % 34 - 17) - 2.6; s.add(np.maximum(np.maximum(76 - np.hypot(x, y * 1.18), rb) * .8, -1e3), 1)
        wall = np.maximum(np.abs(z + 92) - 4, 50 - np.hypot(x, y * 1.05)); s.add(wall * .9, 0); s.add(np.maximum(np.abs(z + 87) - 2, np.abs(np.hypot(x, y * 1.05) - 51.5) - 1.8) * .9, 5)
        if gate: g = np.abs(np.abs(y - 6) % 12 - 6); s.add(np.maximum(np.abs(z + 93) - 1.6, np.hypot(x, y * 1.05) - 52), np.where((g < .7) | (ax < .5), 4, 1))
        for lz in (-60, -26, 8): s.add(box(P, (0, 64, lz), (17, .9, 1.8), .4), 6); s.add(cap(np.stack([ax, y, z], -1), (13, 64, lz), (13, 72, lz), .5), 1)
        if wrecks:                                                                                        # what is left of the others
            for wx, wz, a, b in ((-52, -34, .9, .5), (54, -46, -1.1, -.4), (-58, 16, .4, -.3), (57, 6, -.6, .6)):
                q = rot(rot(P - V(wx, 9, wz), 'y', a), 'z', b); d = cap(q, (0, 0, -17), (0, 0, 12), 1.6, 5); d = np.minimum(d, box(q, (8, 0, 4), (11, .9, 5), .4)); d = np.maximum(d, -sph(q, (3, 4, 6), 6)); d = np.minimum(d, cap(q, (-5, -2, 2), (-6, -2, 15), 2.6)); s.add(np.maximum(d, -y - .2) * .8, 7)
                s.add(box(q, (-3, -7, 0), (8, 3, 7), .5), 1)
            for bx, bz, r in ((-34, -66, 4), (37, -70, 5), (-41, 34, 4.6), (45, 38, 3.8)): s.add(box(P, (bx, r, bz), (r, r, r), .6), np.where(np.abs(y - r) < .8, 5, 1))
        s.d = np.where(z < -97, np.maximum(s.d, np.where(y < 0, np.maximum(y, -(z + 128)), -(z + 97))), s.d)      # nothing but a short apron outside the gate
        s.add(cyl(P, (0, .5, -6), 33, .9), 1); s.add(np.maximum(np.abs(np.hypot(x, z + 6) - 30) - .7, np.abs(y - 1.4) - .4), 8)
        if ship_:
            d, m = craft(P, (0, 13, -6)); s.add(d, m)
            for c in ((0, -26), (-13, 6), (13, 6)): s.add(cap(P, (c[0], 1, c[1]), (c[0], 12, c[1]), .8), 1)
        return s
    return S
HCAM = ((13, 30, 104), (0, 21, -20), 44)
LAMPS = [((0, 61, z), (1.25, .92, .60), 40) for z in (-60, -26, 8)]; COLD = ((-40, 50, 70), (.16, .26, .55), 60)
def hall(kind):
    if kind == 'shut':           # in the dark, then with the lamps on
        dim = HANG[:6] + [(.1, .1, .14, .3, 0)] + HANG[7:]
        Cs, A = shoot(hangar(), HANG, 520, 270, *HCAM, LAMPS + [COLD, ((44, 40, 60), (.10, .12, .34), 50)], mixes=[(dim, (.05, .07, .16), {3: 1, 4: 1}), (HANG, (.05, .06, .12), {0: 1, 1: 1, 2: 1, 3: 1})])
        return {'dark': pixels(tone(Cs[0], 1.7), None, 26, 12), 'lit': pixels(tone(Cs[1], 1.7), None, 48, 14)}
    # gate open: the light of the Earth comes in; what is outside stays transparent
    earth = [((-30, 60, -190), (2.3, 2.7, 3.3), 95)]
    C, A = shoot(hangar(gate=False, ship_=False), HANG, 520, 270, *HCAM, LAMPS[1:] + earth, amb=(.05, .07, .13), far=700); 
    y, x = np.mgrid[0:270, 0:520]; return pixels(tone(C, 1.7), A, 48, 14)
def outside(i):                  # the ship alone from the same camera: lifting, then away through the gate
    dz, dy = ((0, 0), (-1, 5), (-10, 8), (-34, 10), (-80, 13), (-160, 20), (-290, 34), (-470, 58))[i]
    def S(P): s = Set(len(P)); d, m = craft(P, (0, 13 + dy, -6 + dz)); s.add(d, m); return s
    mats = list(HANG); mats[9] = (.45, 1., .70, 0, 1.6 if i else 0)
    C, A = shoot(S, mats, 520, 270, *HCAM, LAMPS[1:] + [((-30, 60, -190), (2.3, 2.7, 3.3), 95)], amb=(.09, .11, .18), far=1200, steps=200); return pixels(tone(C, 1.7), A, 32, 12)

# ── The pilot: a visor filling the frame, the hangar lamps in it ────────────
FACE = [(.84, .84, .88, .5, 0), (.16, .19, .28, .4, 0), (.04, .08, .16, 1., 0), (.92, .60, .20, .5, 0), (.30, .36, .54, .1, 0)]
def pilot(P):
    s = Set(len(P)); x, y, z = P[:, 0], P[:, 1], P[:, 2]; q = mir(P)
    h = ell(P, (0, 6, 0), (30, 33, 32)); v = np.maximum(ell(P, (0, 4, 4), (29, 25, 31.5)), np.abs(y - 5) - 14 + .010 * x * x); s.add(np.maximum(h, -np.maximum(np.abs(y - 5) - 15.4 + .010 * x * x, 6 - z)), np.where((np.abs(x) < 2.4) & (y > 20), 3, 0)); s.add(v, 2)
    s.add(cyl(q, (30, 3, -1), 8, 3.4, 0), 1); s.add(cyl(q, (33, 3, -1), 4.6, 1.6, 0), 3); s.add(cap(q, (27, -14, 12), (12, -21, 26), 2.1), 1); s.add(cap(q, (0, -22, 27), (8, -21.5, 26.4), 2.4), 1)
    s.add(np.hypot(np.hypot(x, z) - 21, (y + 27)) - 4.6, 1); s.add(ell(q, (30, -48, -6), (34, 17, 20)), 4); s.add(ell(P, (0, -46, 0), (32, 20, 22)), 4); s.add(box(q, (15, -44, 20.5), (6, 2.4, 1.6), .5), 3); s.add(cap(q, (20, -30, 14), (31, -62, 17), 2.2), 1); return s
PCAM = ((-26, -2, 150), (3, -3, 0), 27)
def visor(_):
    amb = (.07, .09, .20); Cs, A = shoot(pilot, FACE, 520, 270, *PCAM, [((-70, 60, 60), (.20, .34, .80), 90), ((90, 10, -40), (.30, .26, .70), 70), ((60, 90, 110), (1.9, 1.35, .82), 110)], mixes=[(FACE, amb, {0: 1, 1: 1}), (FACE, amb, None)])
    return {k: pixels(tone(C, 1.5), A, 40, 12) for k, C in zip(('dark', 'lit'), Cs)}
def visorglass(_):               # where the glass is: the page draws the reflections there
    C, A = shoot(pilot, [(0, 0, 0, 0, 0)] * 2 + [(1, 1, 1, 0, 1)] + [(0, 0, 0, 0, 0)] * 2, 520, 270, *PCAM, [], amb=(0, 0, 0)); g = C[..., 0] > .5; o = np.zeros((270, 520, 4), np.uint8); o[g] = 255; return Image.fromarray(o)
JOBS = {'selene': (selene, [0]), 'rift': (rift, list(range(12))), 'hall': (hall, ['shut', 'open']), 'away': (outside, list(range(8))), 'visor': (visor, [0]), 'glass': (visorglass, [0])}
def one(a): k, i = a; return k, i, JOBS[k][0](i)
if __name__ == '__main__':
    todo = [(k, i) for k in JOBS if len(sys.argv) < 2 or k in sys.argv[1:] for i in JOBS[k][1]]
    with Pool(4) as p:
        for k, i, im in p.imap_unordered(one, todo, 1):
            for n, m in (im.items() if isinstance(im, dict) else [(i, im)]): m.save(f'{SRC}/cine_{k}_{n}.png'); print(k, n, flush=True)
