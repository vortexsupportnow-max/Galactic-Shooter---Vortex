"""The launch deck behind the menu: the carrier's tunnel, Falco on the catapult, the three weapons on their carts.
python ponte.py <wide|tall> <shot>...   shots: base (Falco, no spot), vuoto (no Falco), falco (matte), arm0 arm1 arm2 (one cart lit)
"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, ships; from kit import *
OUT = os.environ.get('OUT', '/tmp/ponte'); SKY = os.environ.get('SKY', '/tmp/st'); Q = float(os.environ.get('Q', 1)); N = int(os.environ.get('SAMPLES', 96)); FONT = os.environ.get('FONT', '/tmp/stencil.ttf'); os.makedirs(OUT, exist_ok=True)
fmt, shots = sys.argv[1], sys.argv[2:]; wide = fmt == 'wide'; R = math.radians
sc = reset(N, 0, 0.0, rim=False); sc.render.film_transparent = False; sc.cycles.max_bounces = 6; sc.cycles.sample_clamp_indirect = 3; sc.view_settings.exposure = 0.95
for o in list(sc.collection.objects): bpy.data.objects.remove(o)
ships.mats(1); W_, B_, GUN, STEEL, DARK, BLACK, OL = ships.WHITE, ships.BLUE, ships.GUN, ships.STEEL, ships.DARK, ships.BLACK, ships.OLIVE
DECK = metal('deck', (0.085, 0.092, 0.10), 0.34, 0.75, 46, 0.35, 0.8, 2, 0.006, 1.0); WALL = metal('wall', (0.12, 0.135, 0.15), 0.5, 0.6, 30, 0.45, 0.95, 4, 0.010); RIB = metal('rib', (0.20, 0.215, 0.225), 0.45, 0.7, 22, 0.6, 0.95, 9, 0.010); CART = metal('cart', (0.42, 0.27, 0.035), 0.5, 0.35, 16, 0.7, 0.9, 6)
COOL = glow('cool', (0.72, 0.87, 1.0), 16); DIM = glow('dim', (0.72, 0.87, 1.0), 5); AMB = glow('amb', (1.0, 0.5, 0.09), 26); GRN = glow('grn', (0.2, 1.0, 0.45), 10)
def paint(name, c, rough=0.6):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']; p.inputs['Roughness'].default_value = rough
    tc = n.new('ShaderNodeTexCoord'); ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 0.22; ns.inputs['Detail'].default_value = 9; ns.inputs['Roughness'].default_value = 0.72; l.new(tc.outputs['Object'], ns.inputs[0]); r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = 0.36; r.color_ramp.elements[0].color = tuple(v * 0.22 for v in c) + (1,); r.color_ramp.elements[1].position = 0.47; r.color_ramp.elements[1].color = (*c, 1); l.new(ns.outputs[0], r.inputs[0]); l.new(r.outputs[0], p.inputs['Base Color']); return m
PW = paint('pw', (0.66, 0.68, 0.66)); PY = paint('py', (0.72, 0.44, 0.03))
def text(s, size, loc, rot, mat, ex=0.05, al='CENTER'):
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.font = bpy.data.fonts.load(FONT, check_existing=True); c.size = size; c.extrude = ex; c.align_x = al; c.align_y = 'CENTER'; o = bpy.data.objects.new('t', c); o.location = loc; o.rotation_euler = rot; sc.collection.objects.link(o); o.data.materials.append(mat); return o
def area(loc, rot, sx, sy, e, c, spread=2.2):
    d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size = sx; d.size_y = sy; d.energy = e; d.color = c; d.spread = spread; o = bpy.data.objects.new('a', d); o.location = loc; o.rotation_euler = rot; sc.collection.objects.link(o); return o
def spot(loc, aim, e, c, deg, blend=0.35, r=3):
    d = bpy.data.lights.new('s', 'SPOT'); d.energy = e; d.color = c; d.spot_size = R(deg); d.spot_blend = blend; d.shadow_soft_size = r; o = bpy.data.objects.new('s', d); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); return o
def side(pts, y0, y1, mat, mirror=True, bevel=1.0):
    """a profile in x,z drawn out along y"""
    def make(s):
        bm = bmesh.new(); a = [bm.verts.new((s * x, y0, z)) for x, z in pts]; b = [bm.verts.new((s * x, y1, z)) for x, z in pts]; bm.faces.new(a); bm.faces.new(b); k = len(pts); [bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i])) for i in range(k)]; return kit._obj(bm, mat, bevel)
    return kit._both(make, mirror)

# ── The tunnel ───────────────────────────────────────────────────────────────
HW, TOP, Y0, Y1, STEP = 172, 176, -420, 1010, 110
box(0, (Y0 + Y1) / 2, -14, HW * 2 + 30, Y1 - Y0, 14, DECK, bevel=0)
side([(HW, 0), (HW + 16, 0), (HW + 16, 96), (HW - 34, TOP + 14), (HW - 44, TOP), (HW, 88)], Y0, Y1, WALL, bevel=0); box(0, (Y0 + Y1) / 2, TOP, 2 * HW, Y1 - Y0, 10, WALL, bevel=0)
side([(HW - 26, 0), (HW, 0), (HW, 16), (HW - 20, 16)], Y0, Y1, RIB, bevel=1.2)            # kerb along the walls
for z, r, m in ((62, 4.2, GUN), (71, 2.6, STEEL), (77, 2.6, CART), (50, 2.0, GUN)): tube(HW - r - 1, Y0, Y1, z, r, m, True, bevel=0)
for i, y in enumerate(range(Y0 + 40, Y1, STEP)):
    side([(HW - 15, 0), (HW + 2, 0), (HW + 2, 92), (HW - 38, TOP + 2), (HW - 62, TOP + 2), (HW - 62, TOP - 10), (HW - 46, TOP - 10), (HW - 15, 84)], y - 9, y + 9, RIB, bevel=1.4); box(0, y, TOP - 13, 2 * (HW - 50), 15, 13, RIB, bevel=1.4)
    box(HW - 20, y, 22, 6, 11, 34, DARK, True, 0.8); box(HW - 23.4, y, 27, 1, 2.2, 24, COOL, True, 0); box(64, y - 8, TOP - 15.5, 46, 2.4, 2.4, COOL, True, 0.3)
    box(HW - 9, y + STEP / 2, 18, 10, 52, 26, [GUN, WALL, OL][i % 3], True, 1.5); box(HW - 15, y + STEP / 2 - 12, 22, 3, 16, 15, DARK, True, 0.6); box(HW - 16.8, y + STEP / 2 + 14, 34, 0.8, 3, 1.6, AMB if i % 2 else GRN, True, 0)
    if y > -200: area((0, y, TOP - 18), (0, 0, 0), 190, 12, 5200, (0.78, 0.89, 1.0))
# ── Deck: catapult, paint, lamps ─────────────────────────────────────────────
box(0, 340, -0.4, 9, 1330, 0.9, BLACK, bevel=0); box(5.6, 340, -0.2, 2.2, 1330, 1.5, STEEL, True, 0.3)
box(16, 340, 0, 2.6, 1330, 0.12, PY, True, 0); box(66, 380, 0, 1.8, 1200, 0.12, PW, True, 0)
for y in range(-120, 1000, 44): drum(21.5, y, 0, 1.9, 1.5, DARK, True); drum(21.5, y, 1.2, 1.1, 0.7, AMB, True)
for y in range(100, 1000, 120): box(42, y, 0, 26, 4, 0.12, PW, True, 0)
text('01', 46, (-100, 150, 0.16), (0, 0, 0), PW); text('01', 46, (100, 150, 0.16), (0, 0, 0), PW)
box(0, 16, 0, 8, 14, 3.4, CART, bevel=0.8)                                                  # the shuttle that pulls the ship
# jet blast deflector lowered behind Falco
box(0, -92, 0, 96, 13, 1.6, HZ := ships.HAZ, bevel=0.5)
# ── The mouth and what lies outside ──────────────────────────────────────────
side([(HW - 46, 0), (HW + 4, 0), (HW + 4, TOP), (HW - 90, TOP), (HW - 46, 96)], Y1 - 26, Y1, HZ, bevel=1); box(0, Y1 - 12, TOP - 22, 2 * HW, 24, 24, HZ, bevel=1)
def picture(path, x, z, y, w, h, k, blend=True):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(x, y, z), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (w, h, 1); m = bpy.data.materials.new('pic'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); e = n.new('ShaderNodeEmission'); e.inputs[1].default_value = k; l.new(t.outputs[0], e.inputs[0]); q = n.new('ShaderNodeOutputMaterial'); last = e
    if blend: tr = n.new('ShaderNodeBsdfTransparent'); mx = n.new('ShaderNodeMixShader'); l.new(t.outputs[1], mx.inputs[0]); l.new(tr.outputs[0], mx.inputs[1]); l.new(e.outputs[0], mx.inputs[2]); last = mx
    l.new(last.outputs[0], q.inputs[0]); o.data.materials.append(m)
picture(f'{SKY}/spazio.png', 0, 60, 9000, 5200, 5200, 0.22, False); picture(f'{SKY}/luna.png', 190, 330, 8000, 1180, 1180, 1.5)
area((0, Y1 + 30, 70), (R(-90), 0, 0), 300, 130, 90000, (0.75, 0.86, 1.0), 3.0)
# thin air: far things fade into the light of the mouth
for y in range(240, 980, 120):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, y, 70), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.scale = (400, 200, 1); o.visible_shadow = o.visible_diffuse = o.visible_glossy = False; m = bpy.data.materials.get('fog') or bpy.data.materials.new('fog'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = (0.32, 0.46, 0.66, 1); e.inputs[1].default_value = 0.5; tr = n.new('ShaderNodeBsdfTransparent'); mx = n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = 0.032; q = n.new('ShaderNodeOutputMaterial'); l.new(tr.outputs[0], mx.inputs[1]); l.new(e.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], q.inputs[0]); o.data.materials.append(m)
# ── The name, on the beam over the deck ──────────────────────────────────────
NY, NZ, NS = (20, 139, 40) if wide else (20, 143, 38)
box(0, NY, NZ - 20, 262, 12, 40, RIB, bevel=1.6); box(108, NY, NZ + 14, 7, 7, 40, GUN, True, 1); text('LUNABIT', NS, (0, NY - 6.3, NZ - 0.5), (R(90), 0, 0), PW, 0.25)
spot((0, NY - 75, NZ - 30), (0, NY, NZ), 52000, (1, 0.96, 0.88), 110, 0.8, 8)
# ── Parked wing, and crew for the scale ──────────────────────────────────────
def group(fn, loc, rz=0, k=1):
    r = root('g'); fn(); r.location = loc; r.rotation_euler = (0, 0, rz); r.scale = (k, k, k); kit.ROOT = None; return r
def gear(): tube(0, 22, 23.6, -4.6, 2.2, BLACK); tube(0, 22.3, 23.3, -1, 0.8, STEEL); tube(9, -14, -11.6, -4.4, 2.5, BLACK, True); tube(9, -13.3, -12.3, -1, 0.9, STEEL, True)
def ship(): ships.falco(); gear()
for s, y in ((1, 150), (-1, 150), (1, 265), (-1, 265), (1, 380), (-1, 380)): group(ship, (s * 118, y, 7), s * R(38))
VY = paint('vest', (0.75, 0.5, 0.03)); VG = paint('vestg', (0.06, 0.35, 0.13)); SUIT = paint('suit', (0.035, 0.045, 0.06)); VIS = glass('vis')
def man(vest):
    def f():
        for s in (1, -1): kit.loft([(0, 1, 0, 2)], SUIT) if 0 else drum(s * 0.95, 0, 0, 0.85, 5.2, SUIT, r1=0.95, n=12)
        drum(0, 0, 4.9, 1.85, 4.2, vest, r1=2.1, n=16, bevel=0.7); drum(0, 0, 9.3, 1.45, 2.6, W_, r1=1.1, n=16, bevel=0.7); box(0, 1.1, 10, 1.9, 0.9, 1.2, VIS, bevel=0.3); [drum(s * 2.5, 0.4, 4.6, 0.62, 4.0, SUIT, r1=0.75, n=10) for s in (1, -1)]
    return f
for x, y, v, a in ((-62, 8, VY, -1.5), (66, -20, VG, 1.7), (-88, 82, VG, 0.4), (92, 50, VY, 2.4), (60, 215, VY, 0)): group(man(v), (x, y, 0), a)
# ── Three weapons on their carts ─────────────────────────────────────────────
CY, CX = (-128, 100) if wide else (-126, 62)
def cart(n, w=30):
    box(0, 0, 4.4, w, 42, 3.2, CART, bevel=0.8); [tube(w / 2 - 1, y, y + 4.6, 2.4, 2.3, BLACK, True) for y in (-17, 12)]; box(w / 2 - 3.4, 0, 7.4, 3, 30, 3.4, GUN, True, 0.6); box(0, -21.6, 1.6, w - 4, 1.6, 7.4, DARK, bevel=0.5); text(str(n), 7.4, (0, -22.6, 5.2), (R(90), 0, 0), PW, 0.02).parent = kit.ROOT
def raffica():
    cart(1)
    for x in (-7.4, 7.4):
        loft([(-17, 2.4, 11, 18), (-13, 4.4, 9, 20.4), (2, 4.6, 9, 20.6), (7, 3.4, 10.4, 19)], GUN, 22, x, power=3); drum(x, -5, 20, 2.2, 1.6, STEEL)
        for i in range(6): a = i / 6 * TAU; tube(x + 2 * math.cos(a), 6, 27, 14.7 + 2 * math.sin(a), 0.74, STEEL, hole=BLACK, n=10)
        for y in (12, 19, 25): loft([(y, 3.1, 11.6, 17.8), (y + 1.3, 3.1, 11.6, 17.8)], DARK, 20, x, power=2)
    box(0, -6, 9, 4, 17, 6.4, OL, bevel=0.7)
    for i in range(9): tube(0, -14 + i * 2, -13 + i * 2, 16.2 + (i % 2) * 0.2, 1.1, ships.AMBER if 0 else paint('brass', (0.55, 0.36, 0.08), 0.3) if 'brass' not in bpy.data.materials else bpy.data.materials['brass'], n=10)
def lancia():
    cart(2)
    for s in (1, -1): box(s * 3.2, 5, 11.5, 2.4, 56, 5, W_, bevel=0.7); box(s * 3.2, 31, 11, 3, 5, 6, DARK, bevel=0.5)
    box(0, 4, 13, 2.2, 52, 1.8, glow('coil', (0.15, 1.0, 0.45), 5), bevel=0)
    for y in (-16, -8, 0, 8, 16, 24): box(0, y, 10.4, 12.5, 3, 7.6, GUN, bevel=0.8)
    loft([(-24, 3, 10, 18), (-20, 6.4, 8.6, 21), (-10, 6.4, 8.6, 21), (-6, 4, 10, 18)], GUN, 24, 0, power=3.4); box(0, -15, 20, 6, 7, 2, B_, bevel=0.5); tube(8.6, -18, 6, 11, 1.1, STEEL, True)
def sciame():
    cart(3)
    for x in (-7.6, 7.6):
        for y in (-10, 11):
            loft([(y + 9, 0.5, 13, 15), (y + 5, 2.6, 11, 17.4), (y - 4, 3, 10.6, 18), (y - 8, 1.8, 12, 17)], W_, 20, x, power=2.6); loft([(y + 6.4, 0.9, 15, 17.6), (y + 2, 1.5, 15.6, 19), (y - 1, 0.8, 15.6, 18)], VIS, 14, x)
            for s in (1, -1): plate([(x + s * 2, y + 3), (x + s * 6.6, y - 4), (x + s * 6.6, y - 7), (x + s * 2, y - 5)] if s > 0 else [(x - 2, y + 3), (x - 6.6, y - 4), (x - 6.6, y - 7), (x - 2, y - 5)], 13.6, 14.7, B_, bevel=0.3)
            tube(x, y - 7.6, y - 9.4, 14.5, 1.6, DARK); tube(x, y - 9.2, y - 9.7, 14.5, 1.0, glow('coil', (0.15, 1.0, 0.45), 5))
CARTS = [group(f, ((i - 1) * CX, CY, 0), 0, 1.15 if wide else 1.0) for i, f in enumerate((raffica, lancia, sciame))]
F = group(ship, (0, -28, 9), 0, 1.3); falco = [F] + list(F.children)
spot((-80, -100, 150), (0, -24, 8), 130000, (1.0, 0.93, 0.82), 58, 0.5, 5); spot((90, 40, 150), (0, -24, 8), 60000, (0.6, 0.78, 1.0), 60, 0.6, 6); area((0, -250, 120), (R(55), 0, 0), 260, 60, 30000, (0.7, 0.82, 1.0))
LIT = [spot(((i - 1) * CX, CY - 22, 92), ((i - 1) * CX, CY + 2, 8), 300000, (1.0, 0.88, 0.66), 42 if wide else 32, 0.25, 2) for i in range(3)]
# ── Camera and shots ─────────────────────────────────────────────────────────
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; c.clip_end = 20000; c.sensor_fit = 'HORIZONTAL'
if wide: RX, RY, LOC, AIM, FOV = 2000, 790, (0, -350, 98), (0, 60, 43), 80
else: RX, RY, LOC, AIM, FOV = 1000, 1250, (0, -350, 98), (0, 60, 48), 47
c.angle = R(FOV); cam.location = LOC; cam.rotation_euler = (Vector(AIM) - Vector(LOC)).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x = round(RX * Q); sc.render.resolution_y = round(RY * Q); sc.render.image_settings.file_format = 'PNG'
from bpy_extras.object_utils import world_to_camera_view as wv
bpy.context.view_layer.update(); pt = lambda v: [round(wv(sc, cam, Vector(v)).x, 4), round(1 - wv(sc, cam, Vector(v)).y, 4)]
print('VP', pt((0, 1e5, 12)), 'engines', pt((11.4, -73.9, 13.5)), pt((-11.4, -73.9, 13.5)), 'carts', [pt(((i - 1) * CX, CY - 22, 0)) for i in range(3)], [pt(((i - 1) * CX, CY, 20)) for i in range(3)], 'depth', -74 - LOC[1])
import json; json.dump({'vp': pt((0, 1e5, 12)), 'eng': [pt((11.4, -73.9, 13.5)), pt((-11.4, -73.9, 13.5))], 'depth': -74 - LOC[1], 'fw': round(9.1 / (2 * 276 * math.tan(R(FOV) / 2)), 4)}, open(f'{OUT}/{fmt}.json', 'w'))
vis = lambda L, on: [setattr(o, 'hide_render', not on) for o in L]
BOX = {'vuoto': (0.38, 0.62, 0.2, 0.95)} if wide else {'vuoto': (0.24, 0.76, 0.22, 0.85)}
for i in range(3): BOX[f'arm{i}'] = (i / 3, (i + 1) / 3, 0.0, 0.48)      # left, right, bottom, top
for s in shots:
    r = sc.render; r.use_border = s in BOX; r.use_crop_to_border = True
    if s in BOX: r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = BOX[s]
    for i, l in enumerate(LIT): l.hide_render = s != f'arm{i}'
    vis(falco, s != 'vuoto'); sc.render.film_transparent = s == 'falco'; sc.cycles.samples = 8 if s == 'falco' else N
    others = [o for o in sc.objects if o.type in ('MESH', 'FONT') and o not in falco]; vis(others, s != 'falco'); sc.render.image_settings.color_mode = 'RGBA' if s == 'falco' else 'RGB'; sc.render.filepath = f'{OUT}/{fmt}_{s}.png'; bpy.ops.render.render(write_still=True)
