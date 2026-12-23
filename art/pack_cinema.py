"""Packs the film frames (art/src/cine_*.png, made by cinema.py) for the game: python3 art/pack_cinema.py
→ public/cinema/*.png, one strip per set with the frames one under the other, loaded only when a scene plays."""
import os
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/../public/cinema'
SETS = {'selene': ('selene', ('night', 'lamp', 'alive'), 160), 'rift': ('rift', range(12), 24), 'hall': ('hall', ('dark', 'lit', 'open'), 160), 'visor': ('visor', ('dark', 'lit'), 96), 'glass': ('glass', (0,), 2), 'away': ('away', range(8), 48)}
def ground(a, top=121):          # the far ground breaks into streaks at the horizon: close them from below
    for x in range(a.shape[1]):
        last = None
        for y in range(a.shape[0] - 1, top - 1, -1):
            if a[y, x, 3]: last = a[y, x].copy()
            elif last is not None: a[y, x] = last
    return a
os.makedirs(OUT, exist_ok=True)
for name, (src, frames, colors) in SETS.items():
    fr = [np.array(Image.open(f'{HERE}/src/cine_{src}_{i}.png').convert('RGBA')) for i in frames]
    if name == 'selene': fr = [ground(a) for a in fr]
    if name == 'hall': fr[2][:, 200:352] = ground(fr[2][:, 200:352], 156); fr[2][150:156, 200:352, 3] = np.where(fr[2][150:156, 200:352, 3].min(0) > 0, 255, 0)      # the edge of the apron
    if name == 'away':           # only the ship: where it is and how wide, for the page to move it smoothly
        box = []
        for a in fr: y, x = np.where(a[..., 3] > 0); box.append((int(x.min()), int(y.min()), int(x.max()) + 1, int(y.max()) + 1))
        print('away', box)
    im = Image.fromarray(np.concatenate(fr)); im = im.quantize(colors, method=2, dither=0); im.save(f'{OUT}/{name}.png', optimize=True); print(name, im.size, os.path.getsize(f'{OUT}/{name}.png') // 1024, 'KB')
