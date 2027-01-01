"""Explosions, smoke, bullets, flames and the eclipse: numpy only. Blasts are a small ray-marched ball of hot gas.
Fire is white to pale straw with dark smoke, never red: red on the field is only an enemy bullet."""
import numpy as np, sys, os
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, zoom
OUT = os.environ.get('OUT', '/tmp/steel')
def save(a, n): Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(f'{OUT}/{n}.png')
TILT = np.linalg.qr(np.array([[.8, .5, .3], [-.4, .8, .45], [.3, -.5, .8]]))[0]
def noise3(seed, N=40):
    r = np.random.default_rng(seed); return zoom(r.random((N, N, N)), 3, order=3, mode='grid-wrap', grid_mode=True).astype('f4')
def fb(v, p, oct=5):
    o = 0; a = .5; q = p.copy()
    for k in range(oct): o = o + a * map_coordinates(v, q.reshape(3, -1) * 3, order=1, mode='grid-wrap').reshape(q.shape[1:]); q = q * 2.03 + 11.3; a *= .46
    return o
def blast(name, n=128, frames=18, seed=1, steps=26, chunks=1):
    v = noise3(seed); y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 2 - 1; y = (y + .5) / n * 2 - 1; r = np.random.default_rng(seed)
    lobes = [(r.normal(size=3) * (.20 if i else 0), r.uniform(.5, .8) if i else 1) for i in range(1 + 3 * chunks)]
    for f in range(frames):
        t = f / (frames - 1); grow = 1 - (1 - t) ** 3.2; R = .16 + .60 * grow; heat = max(0, 1 - t * 1.55) ** 1.1; C = np.zeros((n, n, 3)); T = np.ones((n, n))
        for z in np.linspace(.9, -.9, steps):
            P = np.stack([x, y, np.full_like(x, z)]); q = np.tensordot(TILT, P, 1) / (R + .12) * 3.1 + np.array([seed * 3.1, seed * 7.7 - t * 2.4, t * 3.2])[:, None, None]; d = np.full((n, n), 9.)
            for c, s in lobes: d = np.minimum(d, np.sqrt(((P - (c * grow * 1.5)[:, None, None]) ** 2).sum(0)) / (R * s))
            m = (d < 1.5) & (T > .02)
            if not m.any(): continue
            k = np.zeros((n, n)); k[m] = fb(v, q[:, m][:, None, :])[0]
            den = np.clip((1.02 - d) * 3.0 + (k - .46) * 5.4 - t * 1.5, 0, 1) * (1 - t) ** .5; temp = np.clip(heat * 1.3 + (k - .5) * 2.4 * (1 - t) - d * .55 + .12, 0, 1.4)
            a = 1 - np.exp(-den * 9 * 1.8 / steps * 2.2); lit = np.clip(.5 - (x * .5 + y * .5) / R * .6 + z * .35, .1, 1)[..., None]
            smoke = np.array([.105, .108, .118]) * lit * (1 + .5 * k[..., None]); hot = np.stack([np.clip(temp * 1.9, 0, 1.6), np.clip(temp * 1.85 - .14, 0, 1.55), np.clip(temp * 1.85 - .40, 0, 1.5)], -1); c = smoke + hot * np.clip(temp * 2.2 - .35, 0, 1)[..., None] * 1.15; C += (T * a)[..., None] * c; T *= 1 - a
        A = 1 - T; rgb = np.where(A[..., None] > 1e-3, C / np.maximum(A, 1e-3)[..., None], 0); save(np.dstack([np.clip(rgb, 0, 1) ** (1 / 1.5), np.clip(A * 1.08, 0, 1)]), f'{name}_{f:02d}')
def grid(w, h, s=4): y, x = np.mgrid[0:h * s, 0:w * s]; return (x + .5) / s - w / 2, (y + .5) / s - h / 2
def down(a, s=2): h, w = a.shape[:2]; p = a.copy(); p[..., :3] *= p[..., 3:]; p = p.reshape(h // s, s, w // s, s, 4).mean((1, 3)); p[..., :3] /= np.maximum(p[..., 3:], 1e-4); return p
def shot(name, w, h, sdf, core=.42, glow=3.2, red=(1, .05, .07)):
    """an enemy round: red body, hot white heart, black ring outside, soft red halo. Nose down."""
    x, y = grid(w, h); d = sdf(x, y); red = np.array(red); depth = np.clip(-d / (-d.min()), 0, 1); body = red * (.55 + .45 * np.clip(depth * 2.2, 0, 1))[..., None]; hot = np.clip((depth - core) / .22, 0, 1)[..., None]; body = body * (1 - hot) + np.array([1, .96, .93]) * hot
    inn = np.clip(.5 - d * 2, 0, 1); out = np.clip(.5 - (d - 1.25) * 2, 0, 1); halo = np.exp(-np.clip(d - .6, 0, 99) / glow) * .55 * (np.minimum.reduce([w / 2 - abs(x), h / 2 - abs(y)]) / 3).clip(0, 1); A = np.maximum(out, halo); rgb = np.where(inn[..., None] > 0, body * inn[..., None] + (1 - inn[..., None]) * np.array([.05, 0, .01]), np.where(out[..., None] > .5, np.array([.05, 0, .01]), red * .9)); save(down(np.dstack([rgb, A])), name)
circ = lambda r: lambda x, y: np.hypot(x, y) - r
def cap(r, L): return lambda x, y: np.hypot(x, y - np.clip(y, -L / 2, L / 2)) - r
def shell(r, L): return lambda x, y: np.where(y < 0, np.maximum(abs(x) - r, -y - L * .45), np.hypot(x / r, y / (L * .62)) * r - r)
def ringy(r, t): return lambda x, y: np.abs(np.hypot(x, y) - r) - t
def star(r): return lambda x, y: np.hypot(x, y) - r * (.72 + .28 * np.cos(4 * np.arctan2(y, x)))
if __name__ == '__main__':
    what = sys.argv[1]
    if what == 'blast': blast(sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), 24, int(sys.argv[6]) if len(sys.argv) > 6 else 1)
    if what == 'shots':
        shot('b_tondo', 20, 20, circ(4.6)); shot('b_grosso', 38, 38, circ(12), .5, 4); shot('b_granata', 18, 30, shell(3.6, 15), .35); shot('b_ago', 14, 32, cap(2.0, 15), .3); shot('b_piccolo', 14, 14, circ(3), .4, 2.4); shot('b_stella', 26, 26, star(8.4), .45)
        x, y = grid(26, 26); d = ringy(7.6, 1.7)(x, y); shot('b_anello', 26, 26, ringy(7.4, 2.1), .45)
        # player's rounds: green, long
        for n, w, h, r, L in (('p_raffica', 12, 36, 1.9, 22), ('p_lancia', 18, 60, 3.2, 42), ('p_pod', 10, 26, 1.5, 15)):
            x, y = grid(w, h); d = cap(r, L)(x, y); k = np.clip(-d / r, 0, 1); tail = np.clip((-y + h * .5) / h, 0, 1); c = np.array([.16, 1, .45]) * (1 - np.clip(k * 1.7 - .5, 0, 1))[..., None] + np.array([.93, 1, .95]) * np.clip(k * 1.7 - .5, 0, 1)[..., None]; A = np.maximum(np.clip(.5 - d * 2, 0, 1), np.exp(-np.clip(d, 0, 99) / 1.7) * .55) * (.35 + .65 * tail) * (np.minimum(w / 2 - abs(x), h / 2 - abs(y)) / 2).clip(0, 1); save(down(np.dstack([c, A])), n)
        for n, r, c in (('g_bianco', 64, (1, 1, 1)), ('g_verde', 48, (.25, 1, .5)), ('g_rosso', 48, (1, .1, .12)), ('g_ambra', 48, (1, .68, .22)), ('g_blu', 48, (.3, .65, 1)), ('g_viola', 48, (.6, .32, 1))):
            x, y = grid(r, r, 2); q = np.clip(1 - np.hypot(x, y) / (r / 2), 0, 1); save(np.dstack([np.ones_like(x)[..., None] * (np.array(c) * (1 - q[..., None] ** 3) + q[..., None] ** 3), q ** 2.2]), n)
    if what == 'eclissi':
        sys.path.insert(0, os.path.dirname(__file__)); from sky import fbm; n = 1400; y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 2 - 1; y = (y + .5) / n * 2 - 1; R = np.hypot(x, y); A = np.arctan2(y, x); r0 = .40; q = np.clip((R - r0) / (1 - r0), 0, 1)
        g = np.random.default_rng(3); rays = sum(np.cos(A * k + g.uniform(0, 7)) * w for k, w in ((2, .5), (3, .35), (5, .3), (9, .2), (17, .14), (31, .10), (53, .07), (97, .05))); rays = .62 + .45 * rays; wisp = fbm(n, n, 7, 5, 9); c = np.exp(-q * 11) * 1.5 + np.exp(-q * 3.4) * .42 * np.clip(rays + wisp * .16, 0, 2); c *= np.clip((1 - R) * 4, 0, 1); rim = np.exp(-np.abs(R - r0) * 170) * 1.2; bead = np.exp(-((x - r0 * .66) ** 2 + (y + r0 * .75) ** 2) / .0011) * 1.6 + np.exp(-((x - r0 * .66) ** 2 + (y + r0 * .75) ** 2) / .03) * .35
        L = np.where(R > r0, c, 0) + rim + bead; col = L[..., None] * np.array([.86, .93, 1.0]) + np.exp(-np.abs(R - r0 - .004) * 130)[..., None] * np.array([.26, .12, .34]); disc = np.clip((r0 - R) * n / 2, 0, 1)[..., None]; col = col * (1 - disc) + disc * (np.array([.010, .013, .020]) + np.clip(fbm(n, n, 20, 5, 4), -1, 1)[..., None] * .0025 + bead[..., None] * .6)
        a = np.maximum(np.clip(col.max(-1) ** .6, 0, 1), disc[..., 0]); save(np.dstack([np.clip(col / np.maximum(a, 1e-3)[..., None], 0, 1) ** (1 / 1.5), a]), 'eclissi')
