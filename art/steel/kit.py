"""Hard-surface kit: machines modelled in Blender (pip install bpy) and rendered from above.

One sun (upper left), a cold sky, real metal: panels, worn edges, dirt in the corners.
x = right, y = nose/up on screen, z = towards the camera. Units: 1 = one game pixel.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

TAU = math.pi * 2


def reset(samples=48, sun=4.2, sky=0.55, sun_color=(1, 0.95, 0.86), rim=True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5; sc.render.film_transparent = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', 4))
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'; sc.view_settings.exposure = 0.35
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links; bg = n['Background']
    # a sky with a bright band: metal needs something to reflect
    tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); ramp = n.new('ShaderNodeValToRGB'); add = n.new('ShaderNodeMath'); add.operation = 'MULTIPLY_ADD'; add.inputs[1].default_value = -0.35; l.new(tc.outputs['Generated'], sep.inputs[0]); l.new(sep.outputs['X'], add.inputs[0]); l.new(sep.outputs['Y'], add.inputs[2]); l.new(add.outputs[0], ramp.inputs[0]); l.new(ramp.outputs[0], bg.inputs[0])
    e = ramp.color_ramp.elements; e[0].position = 0.0; e[0].color = (0.012, 0.018, 0.035, 1); e[1].position = 1; e[1].color = (0.05, 0.07, 0.11, 1)
    for p, c in ((0.42, (0.05, 0.07, 0.12, 1)), (0.55, (0.75, 0.82, 0.95, 1)), (0.66, (0.12, 0.16, 0.24, 1))): q = e.new(p); q.color = c
    bg.inputs[1].default_value = sky
    def light(rot, energy, color, angle=0.03):
        d = bpy.data.lights.new('s', 'SUN'); d.energy = energy; d.color = color; d.angle = angle; o = bpy.data.objects.new('s', d); o.rotation_euler = rot; sc.collection.objects.link(o)
    light((math.radians(-38), math.radians(-40), 0), sun, sun_color)
    if rim: light((math.radians(62), math.radians(48), 0), sun * 0.22, (0.45, 0.62, 1.0), 0.2)
    return sc


# ── Materials ────────────────────────────────────────────────────────────────
_mats = {}
def metal(name, color, rough=0.42, metallic=0.85, panel=14.0, wear=0.5, dirt=0.75, seed=0.0, line=0.014, row=0.62):
    key = name
    if key in _mats and name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); _mats[key] = m; m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (seed, seed * 1.7, 0); l.new(tc.outputs['Object'], mp.inputs[0])
    br = n.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1 / panel; br.inputs['Mortar Size'].default_value = line; br.inputs['Mortar Smooth'].default_value = 0.1; br.inputs['Row Height'].default_value = row; br.inputs['Brick Width'].default_value = 1.0
    br.inputs['Color1'].default_value = (0.84, 0.84, 0.84, 1); br.inputs['Color2'].default_value = (1.08, 1.08, 1.08, 1); br.inputs['Mortar'].default_value = (0.34, 0.34, 0.35, 1); br.offset = 0.31; br.offset_frequency = 3; br.squash = 0.6; br.squash_frequency = 2; l.new(mp.outputs[0], br.inputs[0])
    def mix(t, f, a, b):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = t
        if isinstance(f, (int, float)): x.inputs[0].default_value = f
        else: l.new(f, x.inputs[0])
        for i, v in ((6, a), (7, b)):
            if isinstance(v, tuple): x.inputs[i].default_value = v
            else: l.new(v, x.inputs[i])
        return x.outputs[2]
    b2 = n.new('ShaderNodeTexBrick'); b2.inputs['Scale'].default_value = 1 / (panel * 0.37); b2.inputs['Mortar Size'].default_value = 0.02; b2.inputs['Brick Width'].default_value = 1.7; b2.inputs['Row Height'].default_value = 0.8; b2.offset = 0.43; b2.offset_frequency = 2; b2.inputs['Color1'].default_value = (0.93, 0.93, 0.93, 1); b2.inputs['Color2'].default_value = (1.04, 1.04, 1.04, 1); b2.inputs['Mortar'].default_value = (0.66, 0.66, 0.67, 1); l.new(mp.outputs[0], b2.inputs[0])
    col = mix('MULTIPLY', 1.0, (*color, 1), br.outputs['Color']); col = mix('MULTIPLY', 0.8, col, b2.outputs['Color'])
    # blotches and streaks along the flight direction
    ms = n.new('ShaderNodeMapping'); ms.inputs['Scale'].default_value = (0.35, 0.05, 0.2); l.new(tc.outputs['Object'], ms.inputs[0])
    ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.0; ns.inputs['Detail'].default_value = 6; l.new(ms.outputs[0], ns.inputs[0])
    rs = n.new('ShaderNodeValToRGB'); rs.color_ramp.elements[0].position = 0.35; rs.color_ramp.elements[0].color = (0.62, 0.6, 0.57, 1); rs.color_ramp.elements[1].position = 0.65; rs.color_ramp.elements[1].color = (1.05, 1.05, 1.05, 1); l.new(ns.outputs[0], rs.inputs[0])
    col = mix('MULTIPLY', 0.7, col, rs.outputs[0])
    # dirt where surfaces meet
    ao = n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 7; ao.samples = 6
    ra = n.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].position = 0.25; ra.color_ramp.elements[0].color = (0.10, 0.085, 0.07, 1); ra.color_ramp.elements[1].position = 0.85; l.new(ao.outputs['Color'], ra.inputs[0])
    col = mix('MULTIPLY', dirt, col, ra.outputs[0])
    # bare metal on the edges, broken up by noise
    bv = n.new('ShaderNodeBevel'); bv.samples = 4; bv.inputs['Radius'].default_value = 0.9; ge = n.new('ShaderNodeNewGeometry'); dt = n.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; l.new(bv.outputs[0], dt.inputs[0]); l.new(ge.outputs['True Normal'], dt.inputs[1])
    iv = n.new('ShaderNodeMath'); iv.operation = 'SUBTRACT'; iv.inputs[0].default_value = 1; l.new(dt.outputs['Value'], iv.inputs[1])
    nn = n.new('ShaderNodeTexNoise'); nn.inputs['Scale'].default_value = 0.35; nn.inputs['Detail'].default_value = 5; l.new(tc.outputs['Object'], nn.inputs[0])
    mu = n.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; l.new(iv.outputs[0], mu.inputs[0]); l.new(nn.outputs[0], mu.inputs[1]); re = n.new('ShaderNodeValToRGB'); re.color_ramp.elements[0].position = 0.03; re.color_ramp.elements[1].position = 0.12; l.new(mu.outputs[0], re.inputs[0])
    wf = n.new('ShaderNodeMath'); wf.operation = 'MULTIPLY'; wf.inputs[1].default_value = wear; l.new(re.outputs[0], wf.inputs[0])
    col = mix('MIX', wf.outputs[0], col, (0.62, 0.64, 0.66, 1))
    l.new(col, p.inputs['Base Color']); p.inputs['Metallic'].default_value = metallic
    rr = n.new('ShaderNodeMath'); rr.operation = 'MULTIPLY_ADD'; rr.inputs[1].default_value = 0.35; rr.inputs[2].default_value = rough - 0.17; l.new(nn.outputs[0], rr.inputs[0]); l.new(rr.outputs[0], p.inputs['Roughness'])
    bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 0.35; bu.inputs['Distance'].default_value = 0.5; iv2 = n.new('ShaderNodeMath'); iv2.operation = 'SUBTRACT'; iv2.inputs[0].default_value = 1; l.new(br.outputs['Fac'], iv2.inputs[1]); l.new(iv2.outputs[0], bu.inputs['Height']); l.new(bu.outputs[0], p.inputs['Normal'])
    return m


def glow(name, color, strength=8):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Emission Color'].default_value = (*color, 1); p.inputs['Emission Strength'].default_value = strength
    return m


def glass(name='glass', color=(0.02, 0.05, 0.09)):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Metallic'].default_value = 0.3; p.inputs['Roughness'].default_value = 0.06; p.inputs['Coat Weight'].default_value = 1
    return m


def hazard(name='hazard', a=(0.62, 0.40, 0.05), b=(0.02, 0.02, 0.02), w=0.16):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = n['Principled BSDF']; tc = n.new('ShaderNodeTexCoord'); wv = n.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'DIAGONAL'; wv.inputs['Scale'].default_value = w; r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; r.color_ramp.elements[0].color = (*a, 1); r.color_ramp.elements[1].position = 0.5; r.color_ramp.elements[1].color = (*b, 1); l.new(tc.outputs['Object'], wv.inputs[0]); l.new(wv.outputs[0], r.inputs[0]); l.new(r.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.6
    return m


# ── Shapes ───────────────────────────────────────────────────────────────────
ROOT = None
def root(name='ship'):
    global ROOT; ROOT = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(ROOT); return ROOT


def _obj(bm, mat, bevel=0.6, smooth=True, seg=2, name='p'):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
    if smooth:
        for f in me.polygons: f.use_smooth = True
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(32); b.harden_normals = False
    if smooth:
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL'); w.keep_sharp = True
    if ROOT: o.parent = ROOT
    return o


def _both(fn, mirror):
    a = fn(1); return [a, fn(-1)] if mirror else [a]


def loft(secs, mat, n=20, x=0, mirror=False, bevel=0, power=2.4, cap=True):
    """secs: (y, half width, z low, z high[, x offset])"""
    def make(s):
        bm = bmesh.new(); rings = []
        for q in secs:
            y, w, z0, z1 = q[:4]; ox = q[4] if len(q) > 4 else 0; ring = []
            for i in range(n):
                a = i / n * TAU; c, d = math.cos(a), math.sin(a); u = math.copysign(abs(c) ** (2 / power), c); v = math.copysign(abs(d) ** (2 / power), d)
                ring.append(bm.verts.new((s * (x + ox + u * w), y, (z0 + z1) / 2 + v * (z1 - z0) / 2)))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        if cap: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
        return _obj(bm, mat, bevel)
    return _both(make, mirror)


def plate(pts, z0, z1, mat, mirror=False, bevel=0.6, taper=0, dz=None):
    """a flat polygon with thickness; dz(x, y) bends it (dihedral); taper shrinks the top"""
    def make(s):
        bm = bmesh.new(); cx = sum(p[0] for p in pts) / len(pts); cy = sum(p[1] for p in pts) / len(pts)
        lo = [bm.verts.new((s * x, y, z0 + (dz(x, y) if dz else 0))) for x, y in pts]; hi = [bm.verts.new((s * (x + (cx - x) * taper), y + (cy - y) * taper, z1 + (dz(x, y) if dz else 0))) for x, y in pts]
        bm.faces.new(lo); bm.faces.new(hi); k = len(pts)
        for i in range(k): bm.faces.new((lo[i], lo[(i + 1) % k], hi[(i + 1) % k], hi[i]))
        return _obj(bm, mat, bevel)
    return _both(make, mirror)


def box(x, y, z, w, h, d, mat, mirror=False, bevel=0.5, rot=0, taper=0):
    c, s_ = math.cos(rot), math.sin(rot); pts = [(x + a * c - b * s_, y + a * s_ + b * c) for a, b in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
    return plate(pts, z, z + d, mat, mirror, bevel, taper)


def tube(x, y0, y1, z, r, mat, mirror=False, r1=None, n=20, bevel=0.3, hole=None):
    """a barrel along y; hole = material of the dark mouth at y1"""
    r1 = r if r1 is None else r1; out = loft([(y0, r, z - r, z + r), (y1, r1, z - r1, z + r1)], mat, n, x, mirror, bevel, power=2)
    if hole: out += loft([(y1 - 0.2, r1 * 0.66, z - r1 * 0.66, z + r1 * 0.66), (y1 + 0.15, r1 * 0.66, z - r1 * 0.66, z + r1 * 0.66)], hole, n, x, mirror, 0, power=2)
    return out


def drum(x, y, z, r, d, mat, mirror=False, r1=None, n=32, bevel=0.5):
    """a cylinder standing up towards the camera"""
    r1 = r if r1 is None else r1
    def make(s):
        bm = bmesh.new(); lo = [bm.verts.new((s * x + math.cos(i / n * TAU) * r, y + math.sin(i / n * TAU) * r, z)) for i in range(n)]; hi = [bm.verts.new((s * x + math.cos(i / n * TAU) * r1, y + math.sin(i / n * TAU) * r1, z + d)) for i in range(n)]
        bm.faces.new(lo); bm.faces.new(hi)
        for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        return _obj(bm, mat, bevel)
    return _both(make, mirror)


def ring(x, y, z, r, t, d, mat, mirror=False, n=48, bevel=0.4):
    def make(s):
        bm = bmesh.new(); v = [[bm.verts.new((s * x + math.cos(i / n * TAU) * q, y + math.sin(i / n * TAU) * q, h)) for i in range(n)] for q, h in ((r, z), (r, z + d), (r - t, z + d), (r - t, z))]
        for k in range(4):
            a, b = v[k], v[(k + 1) % 4]
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        return _obj(bm, mat, bevel)
    return _both(make, mirror)


# ── Camera ───────────────────────────────────────────────────────────────────
def shoot(path, w, h, scale=3, tilt=0, cx=0, cy=0, spin=0, bank=0):
    """renders w x h game pixels at `scale`; spin turns the ship, bank rolls it round its axis"""
    sc = bpy.context.scene
    if sc.camera is None: c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o
    o = sc.camera; o.data.ortho_scale = max(w, h); o.data.clip_end = 4000; o.location = (cx, cy - math.tan(tilt) * 900, 900); o.rotation_euler = (tilt, 0, 0)
    sc.render.resolution_x = round(w * scale); sc.render.resolution_y = round(h * scale); sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    if ROOT: ROOT.rotation_euler = (0, bank, spin)
    so = sys.stdout.fileno(); keep = os.dup(so); nul = os.open(os.devnull, os.O_WRONLY); os.dup2(nul, so)
    try: bpy.ops.render.render(write_still=True)
    finally: os.dup2(keep, so); os.close(nul)
