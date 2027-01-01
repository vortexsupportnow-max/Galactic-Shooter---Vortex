"""Far things: the Moon (craters grown one by one on a sphere), the Earth, stars and dust. numpy only."""
import numpy as np, sys
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/st'
def fbm(h, w, base, octaves=6, seed=0, gain=0.5):
    r = np.random.default_rng(seed); o = np.zeros((h, w)); a = 1
    for k in range(octaves):
        n = base * 2 ** k; g = r.normal(size=(n + 3, max(2, round(n * w / h)) + 3)); y = np.linspace(0, n, h); x = np.linspace(0, g.shape[1] - 3, w); o += a * map_coordinates(g, np.meshgrid(y, x, indexing='ij'), order=3, mode='nearest'); a *= gain
    return (o - o.mean()) / o.std()
def ball(n, pad=1.0):
    y, x = np.mgrid[0:n, 0:n]; x = (x + .5) / n * 2 - 1; y = 1 - (y + .5) / n * 2; x, y = x * pad, y * pad; r2 = x * x + y * y; z = np.sqrt(np.clip(1 - r2, 0, 1)); return x, y, z, np.clip((1 - np.sqrt(r2)) * n / 2 / pad + .5, 0, 1)
def moon(n=1100, seed=7, sun=(-.62, .5, .36)):
    r = np.random.default_rng(seed); x, y, z, m = ball(n, 1.004); h = np.zeros((n, n)); ray = np.zeros((n, n)); P = np.stack([x, y, z], -1)
    k = 5200; rad = np.clip(.0042 * (r.pareto(1.75, k) + 1), 0, .17); rad = np.sort(rad)[::-1]
    c = r.normal(size=(k, 3)); c /= np.linalg.norm(c, axis=1)[:, None]; c[:, 2] = np.abs(c[:, 2])
    for i in range(k):
        q, R = c[i], rad[i]; e = R * 2.3; px, py = (q[0] / 1.004 + 1) / 2 * n, (1 - q[1] / 1.004) / 2 * n; b = e / 2 * n + 2; x0, x1, y0, y1 = int(max(0, px - b)), int(min(n, px + b)), int(max(0, py - b)), int(min(n, py + b))
        if x1 <= x0 or y1 <= y0: continue
        d = np.linalg.norm(P[y0:y1, x0:x1] - q, axis=-1) / R; depth = R * .20 * (1 if R < .05 else .55)
        bowl = np.where(d < 1, np.maximum((d * d - 1), -.72 if R > .03 else -1) * depth, 0); rim = np.exp(-((d - 1.02) / .17) ** 2) * depth * .42 + np.where(d > 1, np.exp(-(d - 1) * 3.2), 0) * depth * .16
        peak = np.exp(-(d / .16) ** 2) * depth * .45 if R > .035 else 0; age = r.uniform(.35, 1); h[y0:y1, x0:x1] = h[y0:y1, x0:x1] * np.where(d < 1, .35, 1) + (bowl + rim + peak) * age
    for i in r.choice(np.where((rad > .012) & (rad < .04) & (c[:, 2] > .45))[0], 5, False):    # young craters throw bright rays
        v = P - c[i]; d = np.linalg.norm(v, axis=-1); a = np.arctan2(v[..., 1], v[..., 0]); s = sum(np.cos(a * f + r.uniform(0, 7)) * w for f, w in ((7, .5), (13, .6), (23, .5), (37, .35))); ray += np.clip(s, 0, 2) * np.exp(-d / (rad[i] * 7)) * .5 + np.exp(-(d / rad[i] / 1.5) ** 2) * .7
    big = fbm(n, n, 2, 5, seed + 1, .55); sea = 1 / (1 + np.exp(-(big - .35) * 3.6)); h = h * (1 - .62 * sea) + fbm(n, n, 24, 5, seed + 2, .6) * .00075
    gy, gx = np.gradient(h, 2.008 / n); f = np.clip(z, .16, 1); N = P + np.stack([-gx * f, gy * f, np.zeros_like(h)], -1); N /= np.linalg.norm(N, axis=-1)[..., None]; L = np.array(sun) / np.linalg.norm(sun)
    mu0 = np.clip((N * L).sum(-1), 0, 1); soft = np.clip((P * L).sum(-1) * 5 + .55, 0, 1); lit = (2 * mu0 / (mu0 + np.clip(z, .08, 1))) * .52 * soft + mu0 * .5 * soft
    alb = .62 - .30 * sea + .035 * fbm(n, n, 30, 5, seed + 3) + .19 * np.clip(ray, 0, 1.3); col = np.stack([alb * 1.0, alb * .975, alb * .93], -1) * lit[..., None] * 1.28; col += np.array([.010, .016, .030]) * (.5 + .5 * z[..., None]) * (alb[..., None] * 1.6)
    return np.dstack([np.clip(col, 0, 1) ** (1 / 1.9), m])
def earth(tex, n=620, lon=10, sun=(-.62, .5, .36)):
    T = np.asarray(Image.open(tex).convert('RGB')) / 255.; H, W = T.shape[:2]; x, y, z, m = ball(n, 1.09); R = np.sqrt(x * x + y * y); m = np.clip((1 - R) * n / 2.18 + .5, 0, 1); t = np.radians(23); xx, yy = x * np.cos(t) - y * np.sin(t), x * np.sin(t) + y * np.cos(t)
    lat = np.arcsin(np.clip(yy, -1, 1)); lo = np.arctan2(xx, z) + np.radians(lon); u = (lo / (2 * np.pi) + .5) % 1 * (W - 1); v = (.5 - lat / np.pi) * (H - 1); c = np.stack([map_coordinates(T[..., i], [v, u], order=1, mode='wrap') for i in range(3)], -1) ** 2.0
    cl = fbm(n, n, 5, 7, 5, .62); cl = np.clip((cl - .25) * .75, 0, 1)[..., None]; c = c * 1.5 * (1 - cl) + cl * np.array([.86, .9, .95]); L = np.array(sun) / np.linalg.norm(sun); d = np.clip(x * L[0] + y * L[1] + z * L[2] + .06, 0, 1)[..., None]; c = c * d * 1.25; fr = (1 - z[..., None]) ** 3; c = c * (1 - fr * .5) + fr * d * np.array([.22, .48, .95]) * .95
    halo = np.clip(1 - (R - 1) / .085, 0, 1) ** 2.6 * (R > .995) * np.clip((x * L[0] + y * L[1]) * 1.1 + .45, 0, 1); a = np.maximum(m, halo * .8); c = np.where(m[..., None] > .5, c, np.array([.14, .36, .80])); return np.dstack([np.clip(c, 0, 1) ** (1 / 2.0), a])
def space(w=960, h=2048, seed=11):
    """tiles from top to bottom"""
    r = np.random.default_rng(seed); n = fbm(h, w, 3, 6, seed, .55); n2 = fbm(h, w, 2, 6, seed + 1, .6); f = np.minimum(np.arange(h), np.arange(h)[::-1])[:, None] / 300.; f = np.clip(f, 0, 1); n, n2 = n * f, n2 * f
    d = np.clip(n * .5 + .35, 0, 2)[..., None] ** 2 * np.array([.012, .019, .034]) + np.clip(n2 * .5, 0, 2)[..., None] ** 2 * np.array([.022, .018, .020]) + np.array([.004, .006, .012]); s = np.zeros((h, w))
    for cnt, lo, hi, b in ((2600, .05, .3, .55), (420, .3, .9, .7), (46, 1.2, 2.4, 1.05)): q = np.zeros((h, w)); q[r.integers(0, h, cnt), r.integers(0, w, cnt)] = r.uniform(lo, hi, cnt) * b * b * 7; s += gaussian_filter(q, b, mode='wrap')
    return np.clip(d + s[..., None] * np.array([.92, .96, 1]), 0, 1) ** (1 / 2.0)
def save(a, name): Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).save(f'{OUT}/{name}.png')
if __name__ == '__main__':
    save(moon(), 'luna'); save(space(), 'spazio')
    if len(sys.argv) > 2: save(earth(sys.argv[2]), 'terra')
