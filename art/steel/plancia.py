"""The launch station under the menu and the parts of every other panel: real switches, seen straight on.
python plancia.py <wide|tall|parti> [base] [sprites]   x right, y up, 1 unit = 1 pixel at design size. The layout is shared with the page: see LAY.
"""
import sys, os, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit; from kit import *
OUT = os.environ.get('OUT', '/tmp/ponte'); Q = float(os.environ.get('Q', 2)); N = int(os.environ.get('SAMPLES', 40)); fmt, want = sys.argv[1], sys.argv[2:]; R = math.radians; PI = math.pi
# centre x, centre y (from the bottom), then sizes. The selectors point at -54, 0, +54 degrees
LAY = {'wide': {'w': 1500, 'h': 300, 'all': 2400, 'arm': (-590, 142, 292, 232, 54), 'scr': (-238, 142, 388, 232), 'lev': (110, 142, 284, 232, 54), 'key': (338, 142, 150, 232), 'go': (530, 142, 212, 232), 'aud': (694, 142, 94, 232)},
       'tall': {'w': 390, 'h': 388, 'all': 760, 'scr': (0, 318, 374, 120), 'arm': (-95, 196, 184, 112, 29), 'lev': (95, 196, 184, 112, 29), 'key': (0, 110, 374, 48), 'go': (-42, 43, 290, 74), 'aud': (149, 43, 76, 74)}}
sc = reset(N, 3.1, 0.75, (1, 0.96, 0.9)); sc.view_settings.exposure = 0.35
def M(n, c, r, m, p, w, d, s, ln=0.004): return metal(n, c, r, m, p, w, d, s, ln)
BASE = M('base', (0.075, 0.082, 0.088), 0.55, 0.5, 340, 0.55, 0.9, 1, 0.0015); PLT = M('plt', (0.155, 0.170, 0.175), 0.5, 0.45, 9000, 0.7, 0.9, 1000, 0.0); RUB = M('rub', (0.018, 0.019, 0.021), 0.75, 0.05, 9000, 0.25, 0.5, 1000, 0.0); ST = M('st', (0.42, 0.43, 0.44), 0.33, 0.95, 9000, 0.5, 0.8, 1000, 0.0); BK = M('bk', (0.03, 0.032, 0.035), 0.42, 0.3, 9000, 0.8, 0.6, 1000, 0.0); HAZ = hazard('hz', w=0.055); GLS = glass('scr', (0.008, 0.014, 0.012))
WH = glow('wh', (0.9, 0.95, 1.0), 1.3)
def lamp(n, c, e): return glow(n, c, e)
def screw(x, y, z, r=3.4, a=0.4): drum(x, y, z, r, 1.5, ST, n=18, bevel=0.5); box(x, y, z + 1.1, r * 1.7, 1.0, 0.6, BK, bevel=0, rot=a)
def sub(cx, cy, w, h, t=4, r=9, mat=PLT):
    c = 9; x, y = w / 2, h / 2; plate([(cx - x + c, cy - y), (cx + x - c, cy - y), (cx + x, cy - y + c), (cx + x, cy + y - c), (cx + x - c, cy + y), (cx - x + c, cy + y), (cx - x, cy + y - c), (cx - x, cy - y + c)], 0, t, mat, bevel=1.4)
    for i, (a, b) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))): screw(cx + a * (x - r), cy + b * (y - r), t, 3.6 if h > 90 else 2.6, 0.3 + i * 1.1)
def panel(cx, W, H, lip=True):
    box(cx, H / 2 - 6, -8, W, H, 8, BASE, bevel=0)
    if lip:
        loft([(H - 15, W / 2, 0, 9), (H - 11, W / 2, -6, 15), (H - 3, W / 2, -6, 15), (H, W / 2, 0, 8)], RUB, 8, cx, bevel=0, power=6)
        for x in range(-1100, 1101, 200): box(x, H - 7.5, 12, 26, 9, 5, ST, bevel=1); screw(x - 8, H - 7.5, 16.6, 2.6); screw(x + 8, H - 7.5, 16.6, 2.6, 1.3)
def selector(cx, cy, r, pos):
    ring(cx, cy, 4, r * 1.24, r * 0.1, 2.4, ST); drum(cx, cy, 4, r * 1.1, 2, BK, n=64)
    for i in (-1, 0, 1): a = PI / 2 - i * R(54); q = r * 1.42; box(cx + math.cos(a) * q, cy + math.sin(a) * q, 4, 2.2, r * 0.2, 0.9, WH, bevel=0, rot=a - PI / 2)
    k = root('knob'); drum(0, 0, 0, r * 0.92, 12, BK, r1=r * 0.86, n=64, bevel=1.5)
    for i in range(28): a = i / 28 * TAU; drum(math.cos(a) * r * 0.9, math.sin(a) * r * 0.9, 0, r * 0.055, 11, BK, n=8, bevel=0.2)
    box(0, 0, 11, r * 0.44, r * 1.86, 15, BK, bevel=2.6, taper=0.12); box(0, r * 0.6, 25.6, r * 0.09, r * 0.5, 0.8, WH, bevel=0); k.location = (cx, cy, 5); k.rotation_euler = (0, 0, -(pos - 1) * R(54)); kit.ROOT = None
def button(cx, cy, w, h, mat, z=4, down=False, cap=None):
    """a key in its bezel; the lit cap is the material"""
    c = 3; box(cx, cy, z, w + 9, h + 9, 5, BK, bevel=1.6); d = 3 if down else 7.5; box(cx, cy, z + 4, w, h, d, cap or BK, bevel=2.2); box(cx, cy, z + 4 + d - 0.6, w - 7, h - 7, 1.0, mat, bevel=0.6)
CAP = {'off': M('coff', (0.17, 0.185, 0.19), 0.42, 0.1, 9000, 0.35, 0.6, 1000, 0.0), 'hot': M('chot', (0.30, 0.325, 0.33), 0.42, 0.1, 9000, 0.3, 0.6, 1000, 0.0), 'on': lamp('on', (0.62, 0.63, 0.55), 0.25), 'amb': lamp('camb', (0.90, 0.20, 0.0), 0.10), 'ambh': lamp('cambh', (1.0, 0.23, 0.0), 0.20), 'grn': lamp('cgrn', (0.02, 0.45, 0.10), 0.10)}
def toggle(cx, cy, r, up):
    drum(cx, cy, 4, r * 1.35, 3, ST, n=6, bevel=0.6); drum(cx, cy, 6, r, 4, BK, n=40, bevel=1); s = 1 if up else -1
    tube(cx, cy, cy + s * r * 1.75, 16, r * 0.30, ST, r1=r * 0.44, bevel=0); drum(cx, cy + s * r * 1.75, 10, r * 0.5, 11, ST, n=24, bevel=3)
def station(L, st):
    """st: arm 0..2, lev 0..2, key lit, key free, go off/hot/down, audio"""
    H = L['h']; panel(0, L['all'], H); big = fmt == 'wide'
    for k in ('arm', 'lev'): cx, cy, w, h, r = L[k]; sub(cx, cy, w, h); selector(cx, cy - (20 if big else 12), r, st[k])
    cx, cy, w, h = L['scr']; sub(cx, cy, w, h, 6); m = 15 if big else 10; x, y = w / 2 - m, h / 2 - m; kit.ROOT = None
    for a, b, ww, hh in ((0, y + 2, w - 2 * m + 8, 5), (0, -y - 2, w - 2 * m + 8, 5), (x + 2, 0, 5, h - 2 * m), (-x - 2, 0, 5, h - 2 * m)): box(cx + a, cy + b, 6, ww, hh, 6, RUB, bevel=1.5)
    box(cx, cy, 5.6, w - 2 * m, h - 2 * m, 1, GLS, bevel=0)
    cx, cy, w, h = L['key']; sub(cx, cy, w, h)
    for i in range(4):
        kx, ky, kw, kh = (cx, cy + 62 - i * 45, 116, 31) if big else (cx - 134 + i * 89.4, cy, 78, 30); button(kx, ky, kw, kh, CAP['on' if st['key'] == i else 'off'] if i < st['free'] else BK)
    cx, cy, w, h = L['go']; sub(cx, cy, w, h, 4, mat=HAZ); q = (150, 104, -24) if big else (248, 42, 0); box(cx, cy + q[2], 4, q[0] + 26, q[1] + 22, 3, PLT, bevel=1.5); button(cx, cy + q[2], q[0], q[1], CAP[{'off': 'amb', 'hot': 'ambh', 'down': 'amb'}[st['go']]], 7, st['go'] == 'down')
    if big:   # the guard, open
        box(cx, cy + 62, 6, 164, 42, 14, PLT, bevel=3); box(cx, cy + 86, 6, 120, 9, 18, ST, bevel=2); [box(cx + s * 64, cy + 86, 6, 14, 12, 20, BK, bevel=2) for s in (1, -1)]
    cx, cy, w, h = L['aud']; sub(cx, cy, w, h); toggle(cx, cy - (4 if big else 3), 20 if big else 12, st['aud'])
def clean(): [bpy.data.objects.remove(o) for o in list(sc.objects) if o.type == 'MESH' or o.type == 'EMPTY']
D0 = dict(arm=0, lev=0, key=-1, free=4, go='off', aud=True)
def cuts(L):
    """every control in each of its positions: name -> (state, centre x, centre y, w, h)"""
    big = fmt == 'wide'; C = {}
    for c in ('arm', 'lev'):
        cx, cy, w, h, r = L[c]
        for i in range(3): C[f'{c}{i}'] = ({c: i}, cx, cy - (20 if big else 12), r * 3.3, r * 3.3)
    cx, cy, w, h = L['key']
    for i in range(4):
        q = (cx, cy + 62 - i * 45, 125, 40) if big else (cx - 134 + i * 89.4, cy, 87, 39); C[f'key{i}on'] = (dict(key=i), *q); C[f'key{i}off'] = ({}, *q); C[f'key{i}no'] = (dict(free=0), *q)
    cx, cy, w, h = L['go']
    for n in ('off', 'hot', 'down'): C['go' + n] = (dict(go=n), *((cx, cy - 24, 176, 126) if big else (cx, cy, 274, 64)))
    cx, cy, w, h = L['aud']; C['audon'] = ({}, cx, cy, w - 26, h - 26); C['audoff'] = (dict(aud=False), cx, cy, w - 26, h - 26); return C
if __name__ == '__main__':
    if fmt in LAY:
        L = LAY[fmt]; C = cuts(L); json.dump({n: [L['w'] / 2 + x - w / 2, L['h'] - y - h / 2, w, h] for n, (_, x, y, w, h) in C.items()}, open(f'{OUT}/c_{fmt}.json', 'w')); last = None
        for n in want or ['base', 'sprites']:
            if n in ('base', 'sprites'):
                if n == 'base': clean(); kit.ROOT = None; station(L, D0); last = {}; shoot(f'{OUT}/p_{fmt}.png', L['all'], L['h'], Q, cy=L['h'] / 2); print(n, flush=True)
                for n in (C if n == 'sprites' else ()):
                    st, x, y, w, h = C[n]
                    if st != last: clean(); kit.ROOT = None; station(L, {**D0, **st}); last = st
                    shoot(f'{OUT}/c_{fmt}_{n}.png', w, h, Q, cx=x, cy=y)
    else:
        # loose parts for the other screens, cut in nine by the page
        def parts():
            yield 'targa', 200, 200, lambda: sub(0, 0, 196, 196, 5, 12)
            for k in ('off', 'hot', 'on', 'amb', 'ambh', 'grn'): yield 'tasto_' + k, 120, 72, lambda k=k: button(0, 0, 104, 56, CAP[k], 0)
            yield 'tasto_giu', 120, 72, lambda: button(0, 0, 104, 56, CAP['off'], 0, True)
            def slot(): sub(0, 0, 196, 76, 5, 10); box(0, 0, 4.9, 150, 46, 0.5, GLS, bevel=0); [box(a, b, 5, w, h, 5, RUB, bevel=1.4) for a, b, w, h in ((0, 25, 160, 5), (0, -25, 160, 5), (77, 0, 5, 50), (-77, 0, 5, 50))]
            yield 'finestra', 200, 80, slot
        for n, w, h, f in parts():
            if want and n not in want: continue
            clean(); kit.ROOT = None; f(); shoot(f'{OUT}/{n}.png', w, h, Q); print(n, flush=True)
