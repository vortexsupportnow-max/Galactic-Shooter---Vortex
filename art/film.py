"""Camera and light for the campaign's film scenes: unlike the sprites (orthographic, one sun) a set
is seen in perspective and lit in colour by several lamps, then brought down to a small palette."""
import numpy as np
from PIL import Image
from sdf import V, ln, sph, ell, cap, box, rot, mir, smin
f = np.float32
class Set:                       # accumulates (distance, material)
    def __init__(s, n): s.d = np.full(n, 1e3, f); s.m = np.zeros(n, np.int16)
    def add(s, d, m): k = d < s.d; s.m = np.where(k, m, s.m); s.d = np.minimum(s.d, d)
    def cut(s, d): s.d = np.maximum(s.d, -d)
def unit(v): v = np.asarray(v, f); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-6)
def march(scene, O, D, far, steps, eps=.05, k=.85):
    t = np.zeros(len(O), f); hit = np.zeros(len(O), bool); act = np.arange(len(O))
    for _ in range(steps):
        d = scene(O[act] + D[act] * t[act][:, None]).d; near = d < np.maximum(eps, t[act] * .0016); hit[act[near]] = True; t[act] += np.where(near, 0, d * k); act = act[~near & (t[act] < far)]
        if not len(act): break
    for _ in range(3): t[hit] += scene(O[hit] + D[hit] * t[hit][:, None]).d      # settle on the surface
    return t, hit
def shoot(scene, mats, w, h, cam, at, fov, lamps, amb=(.02, .03, .06), ss=2, far=900, steps=130, mixes=None):
    """World: x right, y up, z toward the camera side. lamps: (position, colour, reach) or ('sun', direction, colour).
    mats: rows of (r, g, b, shine, glow). Returns colour (h, w, 3) and cover (h, w); with `mixes`, a list of
    (mats, ambient, {lamp index: strength}) of the same view, a list of colours: each lamp is traced only once."""
    W, H = w * ss, h * ss; cam = V(*cam); fw = unit(V(*at) - cam); rt = unit(np.cross(fw, V(0, 1, 0))); up = np.cross(rt, fw); k = np.tan(np.radians(fov) / 2)
    y, x = np.mgrid[0:H, 0:W].astype(f); u = ((x + .5) / W * 2 - 1) * k * w / h; v = -((y + .5) / H * 2 - 1) * k
    D = unit(fw + u[..., None] * rt + v[..., None] * up).reshape(-1, 3).astype(f); O = np.broadcast_to(cam, D.shape).astype(f)
    t, hit = march(scene, O, D, far, steps); I = np.where(hit)[0]; Q = O[I] + D[I] * t[I][:, None]; S = scene(Q); mixes_ = mixes or [(mats, amb, None)]; Ts = [np.asarray(m, f)[S.m] for m, _, _ in mixes_]; T = Ts[0]
    N = np.zeros_like(Q); e = .08
    for i in range(3): o = np.zeros(3, f); o[i] = e; N[:, i] = scene(Q + o).d - scene(Q - o).d
    N = unit(N); ao = np.clip(scene(Q + N * 3).d / 3, 0, 1) * .6 + .4 * np.clip(scene(Q + N * 9).d / 9, 0, 1); Cs = [T_[:, :3] * np.asarray(m[1], f) * ao[:, None] * (.6 + .4 * N[:, 1:2]) for T_, m in zip(Ts, mixes_)]
    for li, (a, b, c) in enumerate(lamps):
        if isinstance(a, str): L = np.broadcast_to(unit(V(*b)), Q.shape); dist = np.full(len(Q), 160, f); att = np.ones(len(Q), f); col = V(*c)
        else: L = V(*a) - Q; dist = ln(L); L = L / np.maximum(dist, 1e-3)[:, None]; att = 1 / (1 + (dist / c) ** 2); col = V(*b)
        nl = np.clip((N * L).sum(1), 0, 1); R = Q + N * .4; st = np.full(len(Q), .4, f); lit = (nl * att > .004).astype(f); act = np.where(lit > 0)[0]
        for _ in range(44):
            d = scene(R[act] + L[act] * st[act][:, None]).d; lit[act] = np.minimum(lit[act], np.clip(d * 9 / st[act] * 2, 0, 1)); st[act] += np.maximum(d * .9, .3); act = act[(lit[act] > .02) & (st[act] < dist[act] - 1.5)]
            if not len(act): break
        hv = unit(L - D[I]); sp = np.clip((N * hv).sum(1), 0, 1) ** (12 + 60 * T[:, 3]) * T[:, 3]
        add = (T[:, :3] * nl[:, None] + sp[:, None] * .9 * (nl > 0)[:, None]) * (lit * att)[:, None] * col
        for C, m in zip(Cs, mixes_): C += add * (1 if m[2] is None else m[2].get(li, 0))
    A = hit.astype(f); r = lambda z: z.reshape(h, ss, w, ss, -1).mean((1, 3)); out = []
    for C, T_ in zip(Cs, Ts): o = np.zeros((W * H, 3), f); o[I] = C + T_[:, :3] * T_[:, 4:5]; out.append(r(o) / np.maximum(r(A), .01))
    return (out if mixes else out[0]), r(A)[..., 0]
B4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - .47
def tone(C, expo=1.): return (1 - np.exp(-C * expo)) ** (1 / 1.9)
def pixels(C, A=None, colors=40, dith=20):      # colour in 0..1 to a small palette with an ordered dither
    h, w = C.shape[:2]; b = np.tile(B4, (h // 4 + 1, w // 4 + 1))[:h, :w, None]; q = np.clip(C * 255, 0, 255).astype(np.uint8)
    solid = q if A is None else q[A > .5][None]
    pal = Image.fromarray(solid).quantize(colors, method=2, dither=0); d = np.clip(C * 255 + b * dith, 0, 255).astype(np.uint8)
    o = np.array(Image.fromarray(d).quantize(palette=pal, dither=0).convert('RGB')); im = np.zeros((h, w, 4), np.uint8); im[..., :3] = o; im[..., 3] = 255 if A is None else (A > .5) * 255
    return Image.fromarray(im)
