"""Explosions: a white flash, puffs of fire that fly apart and cool from gold to
violet smoke, a ring and sparks.   python3 art/blast.py   (then art/bake_game.py)
No red on purpose: on the field red means enemy bullet."""
import os
import numpy as np
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
# hot to cold
HEAT = np.array([[int(h[i:i+2], 16) for i in (0, 2, 4)] for h in 'fffdf0 fff0b4 ffd368 f2a93c b9793a 77609c 4c4690 2f3470'.split()], np.uint8)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - .47

def blast(size, frames, puffs, reach, seed):
    rnd = np.random.RandomState(seed); c = (size - 1) / 2
    yy, xx = np.mgrid[0:size, 0:size].astype(float); dith = np.tile(BAYER, (size // 4 + 1,) * 2)[:size, :size]
    ang = np.arange(puffs) * 2.399 + rnd.rand(puffs) * .5; far = np.sqrt((np.arange(puffs) + .6) / puffs) * (.8 + rnd.rand(puffs) * .3)
    fat = .75 + rnd.rand(puffs) * .5; late = rnd.rand(puffs) * .18; sp = rnd.rand(14, 3); strip = []
    for f in range(frames):
        t = (f + .6) / frames; out = 1 - (1 - t) ** 3.2; z = np.full((size, size), -1e9); idx = np.full((size, size), -1)
        for i in range(puffs):
            k = np.clip((t - late[i] * .5) / (1 - late[i]), 0, 1)
            r = reach * .4 * fat[i] * min(1, .35 + k * 4) * max(0, 1 - max(0, k - .22) / .74) ** .75
            if r < .8: continue
            x = c + np.cos(ang[i]) * far[i] * reach * out * .98; y = c + np.sin(ang[i]) * far[i] * reach * out * .98
            dx, dy = (xx - x) / r, (yy - y) / r; q = 1 - dx * dx - dy * dy; h = np.sqrt(np.maximum(q, 0)) * r + i * .01
            lit = -(dx * .55 + dy * .65) * .55 + np.sqrt(np.maximum(q, 0)) * .55                       # sun upper left, like everything else
            heat = k * 8.6 + late[i] * 6 - .5 + far[i] * 1.6 - .8 - lit * 2.1 + dith * .8
            m = (q > 0) & (h > z); z[m] = h[m]; idx[m] = np.clip(np.round(heat), 0, 7).astype(int)[m]
        rr = np.hypot(xx - c, yy - c)
        if t < (.5 if size > 100 else .32):                                                                                 # the ring runs ahead of the fire
            R = reach * (.35 + 1.25 * (1 - (1 - t * 2) ** 2)); w = (2.4 if size > 100 else 1.3) * (1 - t * 2) + .4
            m = (abs(rr - R) < w) & (idx < 0) & (dith > t * 2 - .75); idx[m] = 1 if t < .2 else 2
        for a, d, s in sp:                                                                         # sparks
            if t > .35 + s * .5: continue
            R = reach * (.4 + d * 1.1) * (1 - (1 - t) ** 2.4) * 1.25; px, py = int(round(c + np.cos(a * 6.283) * R)), int(round(c + np.sin(a * 6.283) * R)); n = 2 if size > 100 or t < .3 else 1
            idx[max(0, py):max(0, py + n), max(0, px):max(0, px + n)] = 0 if t < .4 else 2
        im = np.zeros((size, size, 4), np.uint8); m = idx >= 0; im[m, :3] = HEAT[idx[m]]; im[m, 3] = 255; strip.append(im)
    return Image.fromarray(np.concatenate(strip, 1))

if __name__ == '__main__':
    blast(76, 16, 9, 22, 4).save(f'{OUT}/blast.png'); blast(200, 22, 22, 60, 11).save(f'{OUT}/blastL.png')
