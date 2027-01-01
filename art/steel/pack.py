"""Packs the renders of bake.py and fire.py into assalto/art: two atlases (ships, effects), a small one for shadows, and the big pictures."""
import glob, json, os, sys, re
from PIL import Image, ImageFilter
IN = os.environ.get('OUT', '/tmp/steel'); ST = os.environ.get('SKY', '/tmp/st'); D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assalto/art'); os.makedirs(D, exist_ok=True)
names = {}
for f in sorted(glob.glob(IN + '/*.png')):
    b = os.path.basename(f)[:-4]; m = re.match(r'(.+)_(\d\d)$', b); n, i = (m[1], int(m[2])) if m else (b, 0)
    if n in ('nave', 'eclissi') or re.match('x1', n): continue
    names.setdefault(n, {})[i] = f
def pack(items, width, out, q=90):
    """items: (name, index, image). Shelf packing, trimmed; every frame keeps its offset from the centre"""
    L = []
    for n, i, im in items: bb = im.getchannel('A').point(lambda v: 255 if v > 3 else 0).getbbox() or (0, 0, 1, 1); L.append((n, i, im.crop(bb), bb[0] - im.width / 2, bb[1] - im.height / 2))
    L.sort(key=lambda t: -t[2].height); x = y = h = 0; pos = []
    for n, i, im, ox, oy in L:
        if x + im.width + 2 > width: x = 0; y += h + 2; h = 0
        pos.append((x, y)); x += im.width + 2; h = max(h, im.height)
    A = Image.new('RGBA', (width, y + h)); J = {}
    for (n, i, im, ox, oy), (px, py) in zip(L, pos): A.paste(im, (px, py)); J.setdefault(n, {})[i] = [px, py, im.width, im.height, ox, oy]
    A.save(f'{D}/{out}.webp', quality=q, method=6); print(out, A.size, os.path.getsize(f'{D}/{out}.webp') // 1024, 'KB'); return {n: [v[k] for k in sorted(v)] for n, v in J.items()}
fxn = lambda n: re.match(r'(e\d|b_|p_|g_)', n); op = lambda f: Image.open(f).convert('RGBA'); J = {}
J['ships'] = pack([(n, i, op(f)) for n, v in names.items() if not fxn(n) for i, f in v.items()], 2048, 'navi')
J['fx'] = pack([(n, i, op(f)) for n, v in names.items() if fxn(n) for i, f in v.items()], 2048, 'effetti', 86)
def shade(f, k=4, b=2.2): im = op(f); a = Image.new('L', (im.width + 48, im.height + 48)); a.paste(im.getchannel('A'), (24, 24)); a = a.resize((a.width // k, a.height // k), Image.BOX).filter(ImageFilter.GaussianBlur(b)); z = Image.new('RGBA', a.size, (0, 2, 8, 0)); z.putalpha(a.point(lambda v: int(v * .62))); return z
J['shade'] = pack([(n, i, shade(f)) for n, v in names.items() if re.match('falco|zanzara|falce|corvo0|mastino|ariete|drone|razzo|emissile|torretta', n) for i, f in v.items()], 512, 'ombre', 80)
for s, t, q, sz in ((f'{IN}/nave_00.png', 'nave', 86, None), (f'{ST}/luna.png', 'luna', 88, None), (f'{ST}/terra.png', 'terra', 88, (420, 420)), (f'{ST}/spazio.png', 'spazio', 84, None), (f'{IN}/eclissi.png', 'eclissi', 84, (1200, 1200))):
    im = Image.open(s); im = im.resize(sz, Image.LANCZOS) if sz else im; im = im.convert('RGB') if t == 'spazio' else im; im.save(f'{D}/{t}.webp', quality=q, method=6); print(t, im.size, os.path.getsize(f'{D}/{t}.webp') // 1024, 'KB')
json.dump(J, open(f'{D}/atlas.json', 'w'), separators=(',', ':'))
