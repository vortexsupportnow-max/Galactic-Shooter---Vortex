"""The fleet, modelled with kit.py. Every function builds one machine, nose towards +y."""
from kit import *

def mats(k=1):
    """k: size of the plating; big machines have big plates"""
    global WHITE, BLUE, DARK, GUN, OLIVE, RUST, STEEL, GL, HAZ, FLAME, AMBER, VIO, BLACK, LAMP
    ln = 0.014 / k ** 0.8
    def M(name, c, rough, met, panel, wear, dirt, seed=0): return metal(name, c, rough, met, panel * k, wear, dirt, seed, ln)
    WHITE = M('white', (0.62, 0.66, 0.70), 0.40, 0.55, 11, 0.55, 0.8)
    BLUE = M('blue', (0.045, 0.12, 0.27), 0.38, 0.6, 9, 0.6, 0.7, 3)
    DARK = M('dark', (0.055, 0.06, 0.07), 0.45, 0.9, 7, 0.55, 0.6, 5)
    GUN = M('gun', (0.17, 0.18, 0.19), 0.44, 0.9, 12, 0.6, 0.8, 7)
    OLIVE = M('olive', (0.145, 0.15, 0.095), 0.55, 0.45, 13, 0.55, 0.9, 11)
    STEEL = M('steel', (0.34, 0.35, 0.36), 0.36, 0.95, 10, 0.5, 0.8, 13)
    RUST = M('rust', (0.20, 0.085, 0.04), 0.62, 0.4, 12, 0.5, 0.9, 17)
    BLACK = M('black', (0.012, 0.012, 0.014), 0.5, 0.6, 9, 0.25, 0.3, 19)
    GL = glass(); HAZ = hazard(); FLAME = glow('flame', (0.35, 0.75, 1.0), 14); AMBER = glow('amber', (1.0, 0.55, 0.12), 9); VIO = glow('vio', (0.55, 0.28, 1.0), 9); LAMP = glow('lamp', (0.9, 0.97, 1.0), 10)


def falco():
    """the player's fighter: 62 wide, 78 long"""
    # fuselage: needle nose, shoulders, flat back between two engines
    loft([(39, 0.4, 2, 3), (33, 1.7, 1, 5), (24, 3.2, 0, 7.4), (12, 4.6, -1, 9.2), (2, 5.8, -2, 9.6), (-12, 6.4, -2, 8.6), (-24, 5.2, -1, 7)], WHITE, 28)
    tube(0, 36, 43, 2.6, 0.35, STEEL)
    loft([(23, 0.9, 5.6, 8.2), (18, 2.1, 6, 10.6), (11, 2.7, 6, 12), (3, 2.2, 6, 11.4), (-4, 0.8, 6, 10)], GL, 24)
    for y in (17.2, 10.5, 4.4): box(0, y, 8.6, 5.2, 0.55, 3.0 if y == 10.5 else 2.2, BLUE, bevel=0.2)
    box(0, -12, 7.6, 1.6, 22, 2.6, BLUE, bevel=0.5)
    # air intakes and engines
    loft([(14, 2.4, 0, 6, 0.5), (4, 3.3, -1, 7.4), (-14, 3.9, -1, 8), (-29, 3.5, 0, 7.2)], WHITE, 22, 8.6, True, power=3.2)
    loft([(14.4, 1.9, 0.8, 5.2, 0.5), (13.4, 1.9, 0.8, 5.2, 0.5)], BLACK, 20, 8.6, True, power=3.2)
    tube(8.8, -28, -35, 3.5, 3.5, DARK, True, 2.9); tube(8.8, -34.5, -35.3, 3.5, 2.1, FLAME, True)
    for y in (-24, -19.5, -15): box(8.6, y, 7.4, 5.4, 1.1, 0.9, DARK, True, 0.25)
    # main wing with leading edge extension, folded slightly down
    dz = lambda x, y: -0.06 * max(0, x - 8)
    plate([(4, 20), (7, 15), (12, 6), (30.5, -11), (31, -19), (26, -18), (13, -17), (8, -14)], 1.2, 3.6, WHITE, True, 0.7, dz=dz)
    plate([(24.5, -5.6), (30.6, -11.2), (31.1, -19.1), (27, -18.2)], 1.1, 3.9, BLUE, True, 0.5, dz=dz)
    plate([(13.5, -12.4), (23.5, -13.6), (23.5, -17.4), (13.5, -16.6)], 3.0, 3.9, STEEL, True, 0.3, dz=dz)
    plate([(12.6, 5.0), (15.0, 2.6), (20, -11), (17.6, -11)], 3.0, 3.75, BLUE, True, 0.2, dz=dz)
    # canards and tail
    plate([(4, 17), (11.5, 11.4), (11.5, 8.8), (4.4, 10.6)], 5.2, 6.4, STEEL, True, 0.4)
    plate([(11, -20), (20.5, -30), (20, -34.4), (11.6, -30)], 2.4, 4.0, WHITE, True, 0.5)
    plate([(18, -27.4), (20.6, -30), (20.1, -34.5), (17.7, -33.2)], 2.3, 4.3, BLUE, True, 0.3)
    for s in (1, -1):
        bm = bmesh.new(); p = [(s * 11.6, -14, 7), (s * 11.9, -30, 7), (s * 15.6, -33.4, 15), (s * 15.1, -26.6, 15)]; q = [bm.verts.new(v) for v in p] + [bm.verts.new((v[0] + s * 1.1, v[1], v[2])) for v in p]; bm.faces.new(q[:4]); bm.faces.new(q[4:]); [bm.faces.new((q[i], q[(i + 1) % 4], q[4 + (i + 1) % 4], q[4 + i])) for i in range(4)]; _o = __import__('kit')._obj(bm, BLUE, 0.3)
    # guns
    tube(5.6, 12, 26, 2.2, 0.9, DARK, True, hole=BLACK); tube(21.5, -8, 5.5, 0.6, 1.25, DARK, True, hole=BLACK); loft([(-4, 1.2, -1.4, 2.2), (-8, 1.9, -1.8, 3), (-17, 1.5, -1.2, 2.4)], STEEL, 16, 21.5, True)
    drum(31, -15, 1.6, 0.7, 1.2, AMBER); drum(-31, -15, 1.6, 0.7, 1.2, LAMP)


def zanzara():
    """the smallest: a one-engine interceptor, 34 wide, 34 long; its nose looks down the field"""
    loft([(17, 0.5, 1, 3), (11, 2.2, 0, 5.4), (2, 3.6, -1, 7), (-9, 3.2, -1, 6.4), (-14, 2.4, 0, 5.4)], GUN, 22)
    loft([(9, 0.7, 4, 6), (5, 1.7, 4, 7.9), (-1, 1.1, 4, 7.4)], GL, 18)
    plate([(2.6, 6), (16.5, -7), (16.9, -12), (9, -9.4), (3, -10)], 1, 3, OLIVE, True, 0.6)
    plate([(12.6, -3.4), (16.5, -7), (16.9, -12), (14, -11.2)], 0.8, 3.3, RUST, True, 0.3)
    tube(6.8, -3, 9.6, 1.2, 0.95, DARK, True, hole=BLACK); tube(0, -13, -17.6, 2.8, 2.5, DARK, r1=2.0); tube(0, -17.4, -18, 2.8, 1.5, VIO)
    plate([(1, -7), (1, -15), (7.4, -17.6), (7.0, -14.4)], 4, 5.2, GUN, True, 0.3)


def falce():
    """a swept fighter with two cannons, 60 wide, 50 long"""
    loft([(24, 0.6, 1, 4), (17, 2.8, 0, 7.6), (4, 5.0, -2, 10), (-10, 5.4, -2, 9.4), (-19, 3.8, -1, 7.6)], OLIVE, 26)
    loft([(16, 0.9, 6, 8.6), (11, 2.1, 6, 11.4), (3, 1.5, 6, 11)], GL, 20)
    plate([(4, 8), (14, 4), (27.5, 15), (29.6, 13.4), (22, -6), (12, -13), (5, -12)], 1.5, 4.4, OLIVE, True, 0.8)
    plate([(20, 3.4), (27.6, 15.1), (29.7, 13.4), (22.2, -5.6)], 1.3, 4.8, GUN, True, 0.4)
    plate([(14, 2.4), (17, 4.4), (17, -9), (14, -11.4)], 3.8, 5.0, RUST, True, 0.3)
    for y in (-3, -7): box(9.5, y, 4, 5, 1.6, 1.1, DARK, True, 0.3)
    tube(18, -2, 18, 2.4, 1.7, DARK, True, hole=BLACK); loft([(3, 1.8, 0, 5), (-2, 2.9, -1, 6), (-10, 2.2, 0, 5)], GUN, 16, 18, True)
    tube(5.6, -17, -24, 3.6, 3.0, DARK, True, 2.4); tube(5.6, -23.6, -24.4, 3.6, 1.8, VIO, True); box(0, -12, 8.4, 2.2, 13, 2.2, STEEL)


def corvo(turn=0):
    """a gunship on two ducted rotors, 104 wide, 76 long"""
    loft([(37, 2.4, 1, 7), (29, 7, -1, 12), (14, 10.4, -3, 15), (-8, 10.6, -3, 15), (-24, 7.4, -2, 12), (-35, 3.4, 0, 9)], OLIVE, 28, power=3)
    loft([(32, 1.6, 7, 10), (26, 4.6, 8, 15.4), (18, 4.9, 9, 16.6), (12, 2.6, 10, 16)], GL, 22, power=3); box(0, 22, 13.6, 10.4, 1.0, 2.4, GUN, bevel=0.3); box(0, 24, 12.4, 0.9, 13, 3.4, GUN, bevel=0.3)
    plate([(9, 12), (26, 9), (26, -9), (9, -12)], 2, 7, GUN, True, 1); box(16, 0, 6.6, 8, 15, 1.6, HAZ, True, 0.3)
    for s in (1,):
        ring(35, 0, -1, 17, 3.4, 10, OLIVE, True, bevel=1.1); ring(35, 0, 7.6, 15.8, 1.3, 2.4, STEEL, True); drum(35, 0, -1, 14, 1.2, BLACK, True); drum(35, 0, 0, 4.2, 9, GUN, True, 3.2)
        for i in range(6):
            a = i / 6 * TAU + 0.3 + turn
            for m in (1, -1): box(m * 35 + math.cos(a) * 8.4, math.sin(a) * 8.4, 4.4, 9.4, 2.6, 0.9, DARK, bevel=0.2, rot=a)
    box(0, -10, 14, 11, 14, 3.4, GUN, bevel=0.9); drum(0, -10, 17, 4.2, 2, STEEL); box(0, -24, 10, 4, 12, 4.6, RUST)
    tube(5.4, 26, 41, 1.6, 1.5, DARK, True, hole=BLACK); tube(15, 2, 23, 0, 2.3, DARK, True, hole=BLACK); loft([(8, 2.6, -3, 3), (0, 3.6, -4, 4), (-9, 2.6, -3, 3)], STEEL, 18, 15, True)
    plate([(3, -28), (14, -35), (14, -39.6), (3, -37)], 3, 5, OLIVE, True, 0.5); drum(0, 4, 14.6, 1.7, 1.6, AMBER)


def mastino():
    """a missile boat, 74 wide, 118 long"""
    loft([(58, 3, 0, 6), (48, 9, -3, 11), (28, 14, -5, 14), (-12, 15.5, -5, 15), (-42, 12.5, -4, 13), (-54, 9, -2, 11)], GUN, 28, power=3.6)
    plate([(12, 34), (26, 20), (34, 8), (35, -30), (28, -42), (13, -44)], 0, 7, OLIVE, True, 1.3, 0.05); plate([(26.4, 16), (34.4, 6), (35.4, -30), (31, -35.5)], -0.6, 8, GUN, True, 0.8)
    for y in (12, 3, -6, -15, -24):                       # launch cells
        box(23, y, 7, 12, 7, 1.4, DARK, True, 0.4)
        for k in (-3, 3): drum(23 + k, y, 7.8, 2.2, 1.5, RUST if (y // 3) % 2 else STEEL, True, 1.3)
    box(0, 2, 13.4, 17, 20, 6.5, OLIVE, bevel=1.4, taper=0.12); box(0, 7.6, 19, 11, 4.2, 3.4, GL, bevel=0.6); box(0, -2, 19.4, 8, 8, 3, GUN, bevel=0.6); ring(0, -2, 22.4, 3.4, 0.9, 1, STEEL); box(0, 2, 22, 9, 1.1, 1.3, STEEL, bevel=0.2, rot=0.5)
    drum(0, 34, 12, 8.4, 4, STEEL); loft([(41, 4.6, 14, 20), (34, 6.2, 14, 22.4), (27, 5, 14, 21)], OLIVE, 20, power=3.4); tube(2.5, 39, 57, 18, 1.5, DARK, True, hole=BLACK)
    box(0, -26, 14, 15, 18, 2.6, DARK, bevel=0.6); [box(0, -20 - i * 4, 16.4, 13, 1.7, 1.1, STEEL, bevel=0.2) for i in range(4)]
    tube(7, -52, -61, 4.6, 5.2, DARK, True, 4.2); tube(7, -60.6, -61.6, 4.6, 3.3, VIO, True); box(0, -43, 12.4, 20, 4.4, 1.4, HAZ, bevel=0.2)


def torretta():
    """deck gun: a base that stays still"""
    drum(0, 0, 0, 20, 4, GUN, n=8, bevel=1.2); ring(0, 0, 4, 17, 2, 1.6, STEEL); drum(0, 0, 3, 15, 1.6, BLACK)
    for i in range(8): a = (i + 0.5) / 8 * TAU; drum(math.cos(a) * 17.6, math.sin(a) * 17.6, 4, 0.9, 1, STEEL, n=8, bevel=0.1)


def cannone():
    """the part of the deck gun that turns"""
    drum(0, 0, 0, 12.5, 6, OLIVE, r1=10.5, bevel=1.2); loft([(13, 5.5, 3, 11), (4, 8.6, 3, 14), (-9, 8, 3, 13), (-13, 5, 4, 10)], OLIVE, 22, power=3.6)
    tube(4, 9, 31, 7.4, 2.0, DARK, True, hole=BLACK); tube(4, 24, 31.5, 7.4, 2.7, STEEL, True, hole=BLACK); box(0, -4, 12.4, 7, 8, 1.8, GUN); drum(-3.4, 3, 12.6, 1.5, 1.4, AMBER); plate([(8, 9), (11, 6), (11, -8), (8, -10)], 2, 12, GUN, True, 0.6)


def nave(seed=3, L=1500, W=330):
    """the battleship that passes under the fight: 330 wide, 1500 long. Turret places are in NAVE_GUNS"""
    import random; r = random.Random(seed); h = L / 2
    hull = metal('hull', (0.060, 0.068, 0.080), 0.5, 0.75, 34, 0.45, 0.85, 23); deck = metal('deck', (0.088, 0.096, 0.104), 0.58, 0.6, 22, 0.35, 0.9, 29)
    plate([(0, h), (46, h - 120), (96, h - 330), (150, h - 420), (165, h - 560), (165, -h + 260), (140, -h + 150), (96, -h + 110), (92, -h), (0, -h)], -60, -8, hull, True, 5)
    plate([(0, h - 60), (30, h - 160), (72, h - 350), (72, -h + 60), (0, -h + 60)], -9, 4, deck, True, 2.5)
    plate([(84, h - 400), (140, h - 450), (152, h - 570), (152, -h + 280), (130, -h + 180), (84, -h + 150)], -9, 0, deck, True, 2.5)
    for y in range(int(-h + 190), int(h - 420), 96): box(78, y, -8, 9, 70, 7, BLACK, True, 0.6); box(78, y + 30, -4, 9, 3, 6, STEEL, True, 0.4); box(78, y - 20, -4, 9, 3, 6, STEEL, True, 0.4)
    # long spine, bridge, hangar, missile fields, pipes
    box(0, 40, 4, 44, 560, 12, hull, bevel=3); box(0, 210, 16, 62, 96, 22, deck, bevel=4, taper=0.1); box(0, 236, 38, 44, 40, 16, hull, bevel=3, taper=0.12); box(0, 252, 46, 34, 7, 5, GL, bevel=0.8); drum(0, 200, 38, 15, 6, STEEL); ring(0, 200, 44, 13, 3, 3, GUN); box(0, 200, 46, 30, 3.4, 4, STEEL, rot=0.6)
    for y in (150, 128): box(0, y, 16, 20, 9, 8, GUN, bevel=1.5)
    for k in range(6):
        for j in range(2): box(26 + 22 * j, -60 - k * 24, 4, 17, 18, 5, GUN, True, 1); drum(26 + 22 * j, -60 - k * 24, 8.4, 5.6, 2.4, RUST if (k + j) % 3 == 0 else DARK, True)
    plate([(0, -300), (40, -300), (40, -470), (0, -470)], 3.4, 5.4, BLACK, True, 0.5)
    for y in range(-460, -300, 22): box(0, y, 5, 80, 2, 1, STEEL, bevel=0.2); 
    for m in (1, -1): box(m * 43, -385, 4, 6, 178, 5, HAZ, bevel=0.6)
    for s in (1, -1):
        for i in range(3): tube(s * (50 + i * 6), -290, -40 + i * 20, 7, 2.1, [STEEL, RUST, GUN][i], bevel=0)
    for _ in range(150):                                 # boxes, hatches, vents: nothing is ever bare
        x = r.choice((r.uniform(50, 70), r.uniform(92, 146))); y = r.uniform(-h + 190, h - 470); w, d = r.uniform(4, 15), r.uniform(4, 26); box(x, y, 1, w, d, r.uniform(2, 8), r.choice((GUN, deck, hull, STEEL, DARK, OLIVE)), r.random() < 0.7, 0.8, taper=r.choice((0, 0, 0.15)))
    for _ in range(40): x = r.choice((r.uniform(50, 68), r.uniform(95, 145))); drum(x, r.uniform(-h + 190, h - 470), 1, r.uniform(2, 6), r.uniform(2, 7), r.choice((GUN, STEEL, DARK, RUST)), True)
    for i in range(13): y = -h + 300 + i * 62; drum(149, y, 0.5, 1.6, 1.4, AMBER if i % 4 else LAMP, True, n=10)
    for x in (26, 62, 118): tube(x, -h + 120, -h - 10, -20, 20, DARK, True, 23); tube(x, -h - 9, -h - 12, -20, 17, VIO, True)
    for y in (h - 300, h - 220): box(0, y, 4, 24, 34, 8, hull, bevel=2)
    drum(0, h - 360, 3, 34, 7, hull, n=10, bevel=2)


# ── The first boss: "ARIETE", an assault platform, 330 wide, 210 long, nose down the field ──
ARIETE = dict(pod=(118, -6), gun=(62, 30), core=(0, 44))
def ariete():
    """body only: the two missile pods and the two big guns are separate pieces, so they can be shot off"""
    loft([(96, 10, -6, 12), (78, 26, -10, 20), (40, 36, -12, 26), (-30, 38, -12, 28), (-74, 30, -10, 24), (-98, 20, -6, 16)], GUN, 32, power=4)
    plate([(30, 62), (58, 74), (92, 52), (150, 26), (162, -8), (150, -38), (96, -56), (30, -66)], -4, 9, OLIVE, True, 2, 0.03)   # wings of armour
    plate([(60, 72), (93, 51), (90, 40), (58, 58)], 6, 14, STEEL, True, 1); plate([(140, 24), (162, -8), (150, -38), (140, -34)], -5, 11, GUN, True, 1)
    plate([(34, 40), (54, 48), (54, -44), (34, -54)], 8, 15, GUN, True, 1.6, 0.04)
    plate([(96, -52), (132, -42), (126, -78), (104, -84)], -2, 8, GUN, True, 1.4); plate([(104, -62), (124, -56), (120, -74), (107, -78)], 7, 9.5, RUST, True, 0.5)
    # ram: two armoured horns in front with a gun port between them
    loft([(132, 3, 0, 10, 7), (112, 9, -4, 17, 4), (80, 13, -6, 22, 0), (40, 12, -4, 22, 0)], OLIVE, 24, 26, True, power=3.6); box(26, 92, 18, 15, 3, 3.6, GUN, True, 0.5); box(26, 78, 21, 17, 3, 3.6, GUN, True, 0.5); plate([(20, 64), (33, 64), (33, 54), (20, 54)], 21, 24, HAZ, True, 0.4)
    tube(0, 66, 112, 6, 7, DARK, hole=BLACK, n=28); tube(0, 88, 100, 6, 8.6, STEEL, n=28); tube(7.5, 70, 100, 12, 1.5, STEEL, True)
    # reactor behind an armoured ring: the heart
    drum(0, 30, 22, 25, 6, OLIVE, n=12, bevel=1.5); ring(0, 30, 27, 17.5, 4.4, 5, STEEL, bevel=1.1); drum(0, 30, 24, 14, 2, BLACK); drum(0, 30, 25, 10.5, 3, VIO, r1=8)
    for i in range(8): a = i / 8 * TAU; box(math.cos(a) * 13, 30 + math.sin(a) * 13, 26, 8, 2.2, 4, DARK, bevel=0.3, rot=a)
    # bridge, antennas, exhaust stacks
    box(0, -18, 26, 34, 30, 11, GUN, bevel=2.4, taper=0.12); box(0, -7, 36, 24, 7, 4, GL, bevel=0.8); box(0, -24, 36, 16, 14, 5, OLIVE, bevel=1.2); ring(0, -24, 41, 6, 1.6, 2, STEEL); box(0, -24, 42, 17, 2, 2.4, STEEL, bevel=0.3, rot=0.55)
    for i in range(5): box(0, -46 - i * 7, 24, 30, 3.4, 3, DARK, bevel=0.5)
    for y in (-50, -62, -74): drum(24, y, 20, 4.4, 5, STEEL, True); drum(24, y, 24, 3.2, 1.4, BLACK, True)
    for x in (10, 29): tube(x, -94, -110, 4, 8, DARK, True, 6.4); tube(x, -109, -111, 4, 5.2, VIO, True)
    for s, (x, y) in ((1, ARIETE['pod']), (-1, ARIETE['pod'])): box(s * x, y, 8, 30, 44, 3, BLACK, bevel=0.6); drum(s * x, y, 9, 11, 3, STEEL); [box(s * x + dx, y + dy, 10, 5, 5, 3, RUST, bevel=0.5) for dx, dy in ((-10, 14), (9, -13), (-8, -12), (10, 12))]
    ring(ARIETE['gun'][0], ARIETE['gun'][1], 13, 15, 3, 3, STEEL, True); drum(ARIETE['gun'][0], ARIETE['gun'][1], 13, 13.4, 1.6, BLACK, True)
    import random; r = random.Random(5)
    for _ in range(46): x, y = r.uniform(58, 140), r.uniform(-46, 40); box(x, y, 8, r.uniform(3, 9), r.uniform(3, 12), r.uniform(1.5, 4), r.choice((GUN, STEEL, DARK, OLIVE)), True, 0.5)
    for x, y in ((156, -6), (110, -80), (40, 60)): drum(x, y, 11, 1.8, 1.6, AMBER, True)
    box(92, 8, 8.6, 5, 54, 2, HAZ, True, 0.4)


def ariete_pod():
    """a block of twelve rocket tubes: 40 wide, 58 long"""
    box(0, 0, 0, 36, 50, 12, OLIVE, bevel=2.2, taper=0.05); box(0, 27, 1, 30, 6, 9, GUN, bevel=1); box(0, -27, 1, 26, 6, 9, DARK, bevel=1)
    for i in range(3):
        for j in range(4): drum(-10.5 + i * 10.5, 16 - j * 10.6, 11, 4.3, 2.4, STEEL); drum(-10.5 + i * 10.5, 16 - j * 10.6, 13, 3.1, 0.7, BLACK); drum(-10.5 + i * 10.5, 16 - j * 10.6, 12.6, 1.7, 1.6, RUST, r1=0.5)
    box(0, -22.5, 11, 30, 3, 2, HAZ, bevel=0.4)


def ariete_gun():
    """heavy twin gun, turns: 44 wide, 78 long"""
    drum(0, 0, 0, 16, 8, GUN, r1=14, bevel=1.5); loft([(17, 8, 4, 16), (6, 12.5, 4, 20), (-12, 12, 4, 19), (-19, 7, 5, 14)], OLIVE, 26, power=3.8)
    tube(5.6, 12, 48, 10.5, 2.9, DARK, True, hole=BLACK); tube(5.6, 38, 49, 10.5, 4.1, STEEL, True, hole=BLACK); tube(5.6, 14, 24, 10.5, 4.3, GUN, True)
    box(0, -7, 18.4, 10, 11, 2.6, GUN, bevel=0.7); box(0, 4, 19, 6, 4, 2.6, GL, bevel=0.5); plate([(12, 12), (17, 8), (17, -12), (12, -15)], 3, 17, GUN, True, 0.9); drum(-6, -14, 17, 1.8, 1.6, AMBER)


def rottame():
    """what is left where a part was shot off: torn plates and pipes, 40 x 44"""
    import random; r = random.Random(9)
    for i in range(22): a = r.uniform(0, TAU); q = r.uniform(0, 15); box(math.cos(a) * q, math.sin(a) * q * 1.2, r.uniform(0, 5), r.uniform(4, 15), r.uniform(2, 9), r.uniform(1, 4), r.choice((BLACK, BLACK, DARK, RUST)), bevel=0.3, rot=r.uniform(0, 3))
    for i in range(7): tube(r.uniform(-12, 12), r.uniform(-16, 0), r.uniform(2, 18), 6, r.uniform(0.7, 1.5), r.choice((RUST, DARK)), bevel=0)


def missile(nose=None):
    """18 long"""
    loft([(9, 0.3, 1, 2), (6.5, 1.5, 0, 3), (-6, 1.7, -0.2, 3.2), (-8, 1.3, 0.2, 2.8)], STEEL, 16); loft([(9.1, 0.3, 1, 2), (6.5, 1.6, -0.1, 3.1), (4.4, 1.75, -0.25, 3.25)], nose or BLUE, 16)
    plate([(1, -3), (4.6, -7.4), (4.6, -9), (1, -8)], 1, 2, DARK, True, 0.2); plate([(1, 3), (3, 0.6), (3, -0.6), (1, 0)], 1, 2, DARK, True, 0.2)


def scheggia(seed=0):
    """a torn piece of plating, about 14 wide"""
    import random; r = random.Random(seed); n = r.randint(4, 7); m = (GUN, OLIVE, DARK, STEEL)[seed % 4]
    plate([(math.cos(i / n * TAU) * r.uniform(3, 7.5), math.sin(i / n * TAU) * r.uniform(3, 7.5)) for i in range(n)], 0, 2, m, bevel=0.4); box(r.uniform(-2, 2), r.uniform(-2, 2), 1.6, r.uniform(2, 7), r.uniform(1, 3), 1.6, (RUST, STEEL)[seed % 2], bevel=0.3, rot=r.uniform(0, 3))


def asteroide(seed=0, R=24):
    """rock, about 2R wide"""
    from mathutils import noise; bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=R); o = Vector((seed * 13.7, seed * 5.1, 3))
    import random; r = random.Random(seed); pits = [(Vector((r.gauss(0, 1), r.gauss(0, 1), abs(r.gauss(0, 1)))).normalized(), r.uniform(0.12, 0.42)) for _ in range(16)]
    for v in bm.verts:
        u = v.co.normalized(); d = 1 + 0.34 * noise.noise(u * 1.3 + o) + 0.16 * noise.noise(u * 3 + o) + 0.05 * noise.noise(u * 9 + o)
        for c, q in pits:
            t = (u - c).length / q
            if t < 1.25: d -= (0.16 * q / 0.3) * (1 - t * t) if t < 1 else -0.03 * (1 - abs(t - 1.1) / 0.15)
        v.co = u * R * d; v.co.x *= 1.12
    import kit; kit._obj(bm, metal('roccia', (0.15, 0.14, 0.135), 0.9, 0.0, 900, 0.12, 0.9, 31, 0.0001), 0)


def drone():
    """a gun pod that flies beside the pilot: 20 x 24, nose up"""
    loft([(11, 1.6, 1, 5), (6, 3.6, -1, 7), (-4, 4.2, -1, 7.4), (-9, 2.6, 0, 6)], WHITE, 20, power=3); tube(0, 9, 13.5, 3, 1.4, DARK, hole=BLACK); plate([(3.4, 4), (9.4, -2), (9.4, -7), (3.4, -5)], 2, 4, BLUE, True, 0.4); drum(0, 1, 6.6, 2, 1, FLAME); tube(0, -8.6, -11, 3, 2, DARK); tube(0, -10.9, -11.3, 3, 1.4, FLAME)


def medaglia():
    """what wrecks leave: a worn gold plate, 16 wide"""
    gold = metal('oro', (0.83, 0.58, 0.16), 0.28, 1.0, 60, 0.3, 0.6, 41, 0.001); drum(0, 0, 0, 8, 1.6, gold, n=8, bevel=0.5); ring(0, 0, 1.4, 6.6, 1.2, 1, gold); plate([(math.cos(i / 10 * TAU + PI2) * (4.6 if i % 2 == 0 else 2.0), math.sin(i / 10 * TAU + PI2) * (4.6 if i % 2 == 0 else 2.0)) for i in range(10)], 1.4, 2.8, gold, bevel=0.3)
PI2 = math.pi / 2


def cassa(letter='P'):
    """a supply crate with a letter: P = power, B = bomb"""
    c = BLUE if letter == 'P' else OLIVE if letter == 'B' else GUN; box(0, 0, 0, 20, 20, 5, STEEL, bevel=1.6); box(0, 0, 4, 15.5, 15.5, 2, c, bevel=0.8)
    for x in (-7.6, 7.6):
        for y in (-7.6, 7.6): drum(x, y, 4.6, 1.1, 0.8, DARK, n=10, bevel=0.1)
    L = LAMP
    if letter == 'P': box(-2.6, 0, 6, 2.4, 11, 1, L, bevel=0.1); box(0.6, 4.4, 6, 6, 2.2, 1, L, bevel=0.1); box(0.6, -0.4, 6, 6, 2.2, 1, L, bevel=0.1); box(3.2, 2, 6, 2.2, 6, 1, L, bevel=0.1)
    elif letter == 'V': box(0, 0, 6, 3.2, 12, 1, L, bevel=0.1); box(0, 0, 6, 12, 3.2, 1, L, bevel=0.1)
    else: box(-2.8, 0, 6, 2.4, 11, 1, L, bevel=0.1); [box(0.4, y, 6, 6, 2.2, 1, L, bevel=0.1) for y in (4.4, 0, -4.4)]; box(3.2, 2.2, 6, 2.2, 3, 1, L, bevel=0.1); box(3.2, -2.2, 6, 2.2, 3, 1, L, bevel=0.1)
