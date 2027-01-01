"""Packs ponte.py and plancia.py into assalto/art/menu: pictures of the deck, the two stations, the parts, and menu.json (where everything is)."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
IN = os.environ.get('OUT', '/tmp/ponte'); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assalto/art/menu'); os.makedirs(D, exist_ok=True); src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'plancia.py')).read(); LAY = eval(src[src.index('LAY = ') + 6:src.index('\nsc = ')]); J = {'lay': LAY, 'at': {f: json.load(open(f'{IN}/{f}.json')) for f in LAY}}
def save(im, n, q=86): im.save(f'{D}/{n}.webp', quality=q, method=6); print(n, im.size, os.path.getsize(f'{D}/{n}.webp') // 1024, 'KB')
def feather(im, top, side=26):
    """soft edges, so a lit part sits on the picture without a border"""
    a = Image.new('L', im.size, 0); w, h = im.size; a.paste(255, (side, top, w - side, h)); im = im.convert('RGBA'); im.putalpha(a.filter(ImageFilter.GaussianBlur(side / 2.2))); return im
MOUTH = {'wide': [(890, 321), (890, 236), (917, 186), (1083, 186), (1111, 236), (1111, 321)], 'tall': [(394, 568), (394, 500), (425, 437), (577, 437), (607, 500), (607, 568)]}   # of 2000x790 and 1000x1250
def space(im, f, x0=0, y0=0):
    """the thin air of the tunnel also veils what is outside: take it off there, so space is black"""
    k = (2000 if f == 'wide' else 1000); m = Image.new('L', im.size, 0); q = S['w'] / k; ImageDraw.Draw(m).polygon([(x * q - x0, y * q - y0) for x, y in MOUTH[f]], 255); m = np.asarray(m.filter(ImageFilter.GaussianBlur(0.8)), float)[..., None] / 255; a = np.asarray(im.convert('RGB'), float); h = np.array([44, 62, 86.0]); return Image.fromarray(np.uint8(np.clip(a * (1 - m) + m * np.clip((a - h) * 255 / (255 - h), 0, 255) * 1.02, 0, 255)))
for f, box in (('wide', (0.38, 0.62, 0.2, 0.95)), ('tall', (0.24, 0.76, 0.22, 0.85))):
    b = Image.open(f'{IN}/{f}_base.png').convert('RGB'); W, H = b.size; S = J[f] = {'w': W, 'h': H}; b = space(b, f); save(b, f'{f}_base', 84)
    v = Image.open(f'{IN}/{f}_vuoto.png').convert('RGB'); S['vuoto'] = [box[0], 1 - box[3], v.width / W, v.height / H]; v = space(v, f, box[0] * W, (1 - box[3]) * H); save(v, f'{f}_vuoto', 80)
    # Falco cut out of the full picture with its own matte
    m = Image.open(f'{IN}/{f}_falco.png').getchannel('A'); bb = m.point(lambda p: 255 if p > 8 else 0).getbbox(); c = b.crop(bb).convert('RGBA'); c.putalpha(m.crop(bb)); save(c, f'{f}_falco', 88); S['falco'] = [bb[0] / W, bb[1] / H, c.width / W, c.height / H]
    for i in range(3):
        a = Image.open(f'{IN}/{f}_arm{i}.png').convert('RGB'); x0 = round(i / 3 * W); y0 = H - a.height; d = np.asarray(a, float).sum(2) - np.asarray(b.crop((x0, y0, x0 + a.width, H)), float).sum(2); print(f, i, 'light added', round(d.mean(), 1)); save(feather(a, 60), f'{f}_arm{i}', 80); S[f'arm{i}'] = [x0 / W, y0 / H, a.width / W, a.height / H]
for f, L in LAY.items():
    s0 = Image.open(f'{IN}/p_{f}.png').convert('RGB'); save(s0, f'p_{f}', 84); parts = {n: (Image.open(f'{IN}/c_{f}_{n}.png').convert('RGB'), r) for n, r in json.load(open(f'{IN}/c_{f}.json')).items()}; k = s0.width / L['all']
    x = y = row = 0; WW = 1400; pos = {}
    for n, (im, r) in sorted(parts.items(), key=lambda t: -t[1][0].height):
        if x + im.width + 2 > WW: x = 0; y += row + 2; row = 0
        pos[n] = (x, y); x += im.width + 2; row = max(row, im.height)
    A = Image.new('RGB', (WW, y + row)); [A.paste(parts[n][0], p) for n, p in pos.items()]; save(A, f'c_{f}', 86); J[f]['cut'] = {n: [round(v / k, 2) for v in pos[n]] + [round(v, 2) for v in parts[n][1]] for n in parts}; J[f]['sheet'] = [round(A.width / k, 2), round(A.height / k, 2)]
for n in ('targa', 'finestra', 'tasto_off', 'tasto_hot', 'tasto_on', 'tasto_amb', 'tasto_ambh', 'tasto_grn', 'tasto_giu'): save(Image.open(f'{IN}/{n}.png').convert('RGBA'), n, 88)
json.dump(J, open(f'{D}/menu.json', 'w'), separators=(',', ':'))
