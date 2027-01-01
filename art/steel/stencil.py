"""Russo One cut like a stencil (a bridge through every closed letter), for paint on decks and plates.
Modified version of an OFL font, so it has its own name: LUNABIT Stencil."""
import sys
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools import subset
import pathops
src, out = sys.argv[1:3]; f = TTFont(src); gs = f.getGlyphSet(); cm = f.getBestCmap(); keep = [c for c in cm if c < 0x250]; U = f['head'].unitsPerEm
for c in keep:
    n = cm[c]; p = pathops.Path(); gs[n].draw(p.getPen(glyphSet=gs)); p.simplify(fix_winding=True, keep_starting_points=False); cs = list(p.contours); ar = [k.area * (1 if k.clockwise else -1) for k in cs]
    if not cs: continue
    big = max(ar, key=abs); inner = [k for k, a in zip(cs, ar) if (a > 0) != (big > 0)]
    if not inner or chr(c) in '%@&#': continue
    L, B, R, T = p.bounds; xs = [(k.bounds[0] + k.bounds[2]) / 2 for k in inner]; x = sum(xs) / len(xs); w = U * 0.032; bar = pathops.Path(); q = bar.getPen(); q.moveTo((x - w, B - 20)); q.lineTo((x - w, T + 20)); q.lineTo((x + w, T + 20)); q.lineTo((x + w, B - 20)); q.closePath()
    r = pathops.op(p, bar, pathops.PathOp.DIFFERENCE)
    g = TTGlyphPen(None); r.draw(Cu2QuPen(g, 1.0)); f['glyf'][n] = g.glyph()
for r in f['name'].names:
    if r.nameID in (1, 3, 4, 6, 16): r.string = 'LUNABITStencil' if r.nameID in (3, 6) else 'LUNABIT Stencil'
o = subset.Options(); o.name_IDs = ['*']; s = subset.Subsetter(o); s.populate(unicodes=keep); s.subset(f); f.flavor = None; f.save(out + '.ttf'); f.flavor = 'woff2'; f.save(out + '.woff2')
