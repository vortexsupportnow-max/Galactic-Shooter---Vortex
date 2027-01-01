"""bake.py <job> : renders one job to OUT (default /tmp/steel), game pixels x2. `python bake.py list` names the jobs."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import ships; from kit import *
OUT = os.environ.get('OUT', '/tmp/steel'); S = 2; os.makedirs(OUT, exist_ok=True); PI = math.pi
# name: (builder, plating, width, height, frames); a frame = (spin, bank); enemies look down the field (spin = pi)
spin = lambda n: [(PI + i / n * TAU, 0) for i in range(n)]
JOBS = {
    'falco': (ships.falco, 1, 72, 88, [(0, b) for b in (-.62, -.4, -.2, 0, .2, .4, .62)]), 'zanzara': (ships.zanzara, 1, 42, 42, spin(24)), 'falce': (ships.falce, 1, 66, 60, [(PI, b) for b in (-.5, -.25, 0, .25, .5)]),
    'corvo0': (lambda: ships.corvo(0), 1.2, 112, 88, [(PI, 0)]), 'corvo1': (lambda: ships.corvo(.35), 1.2, 112, 88, [(PI, 0)]), 'corvo2': (lambda: ships.corvo(.7), 1.2, 112, 88, [(PI, 0)]),
    'mastino': (ships.mastino, 1.5, 84, 132, [(PI, 0)]), 'torretta': (ships.torretta, 1.2, 46, 46, [(PI, 0)]), 'cannone': (ships.cannone, 1.2, 68, 68, spin(32)),
    'nave': (ships.nave, 3.4, 360, 1540, [(0, 0)]), 'ariete': (ships.ariete, 2.3, 350, 270, [(PI, 0)]), 'pod': (ships.ariete_pod, 1.5, 46, 68, [(PI, 0)]), 'agun': (ships.ariete_gun, 1.5, 104, 104, spin(32)),
    'rottame': (ships.rottame, 1.5, 48, 52, [(PI, 0)]), 'missile': (ships.missile, 1, 22, 22, [(i / 24 * TAU, 0) for i in range(24)]), 'emissile': (lambda: ships.missile(glow('er', (1, .03, .04), 5)), 1, 22, 22, [(i / 24 * TAU, 0) for i in range(24)]),
    'drone': (ships.drone, 1, 26, 30, [(i / 16 * TAU, 0) for i in range(16)]), 'medaglia': (ships.medaglia, 1, 22, 22, [(0, b) for b in (0, .55, 1.0, 1.35)]), 'cassaP': (lambda: ships.cassa('P'), 1, 26, 26, [(0, 0)]), 'cassaV': (lambda: ships.cassa('V'), 1, 26, 26, [(0, 0)]), 'cassaB': (lambda: ships.cassa('B'), 1, 26, 26, [(0, 0)]),
    **{f'scheggia{i}': ((lambda i=i: ships.scheggia(i)), 1, 20, 20, [(0, 0)]) for i in range(6)}, **{f'asteroide{i}': ((lambda i=i: ships.asteroide(i, 30)), 1, 84, 84, [(0, 0)]) for i in range(4)},
}
if __name__ == '__main__':
    if sys.argv[1] == 'list': print(*JOBS); sys.exit()
    for j in sys.argv[1:]:
        fn, k, w, h, fr = JOBS[j]; reset(28 if len(fr) < 8 else 20); ships.mats(k); root(); fn()
        for i, (s, b) in enumerate(fr): shoot(f'{OUT}/{j}_{i:02d}.png', w, h, S, spin=s, bank=b)
        print(j, flush=True)
