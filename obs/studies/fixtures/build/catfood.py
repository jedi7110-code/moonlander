"""Lucy's meals: the steel bowl on its mat, dry food in it, the pouch it comes in (full and empty), the delivery's cardboard box.

Bowl, mat and food: y from the deck, round the bowl's middle (CAT_BOWL in src/obs/layout.js). Pouch and box round their own
middle, with the outer measures of src/obs/cat-food-package.js: the droid's grip and the hoist count on them.
"""
import math
import numpy as np
import soft
import kit
from kit import A, Body, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn, unit
from shop import FINE, UP, rope, strip
from joinery import screws

kit.FINISH.update(kibbleA=(0x8a5a30, 0, .86, 0, .06), kibbleB=(0x734522, 0, .88, 0, .06), kibbleC=(0x9a6b3a, 0, .86, 0, .06), crumbs=(0x4a2d17, 0, .95, 0, 0), bowlsteel=(0xb4b8b6, 1, .30, 0, .06), matrubber=(0x35403c, 0, .82, 0, .14), carton=(0xa9854f, 0, .92, 0, .10), cartonedge=(0x7c5f38, 0, .95, 0, .10), tapebrown=(0xb48a4a, 0, .34, 0, .03))
kit.NAMES[:] = list(kit.FINISH)
Y = turn('z', 90)                                        # a lathe's axis upright


def bowl():
    b = Body('catBowl', FINE, 81)
    # A mat with a raised rim, held to the deck; the bowl is turned into a rubber ring on it.
    ground = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))
    b.add(plate(rect(.470, .420, .045), .0050, .0018, closed=True), 'matrubber', ground @ move(0, 0, -.0005), dirt=.06)
    b.add(plate(rect(.466, .416, .044), .0050, .0016, [rect(.440, .390, .036)], closed=True), 'matrubber', ground @ move(0, 0, .0035))
    for i in range(7):
        for z in (-1, 1):
            b.add(plate(rect(.034, .007, .003), .0014, .0006, closed=True), 'matrubber', ground @ move((i - 3) * .052, -z * .182, .0040), tint=1.15)
    for x in (-1, 1):
        for z in (-1, 1):
            b.add(lathe([(-.001, 0), (-.001, .0085), (.0014, .0080), (.0022, .0050), (.0024, 0)], 12), 'steel', move(x * .205, .0044, z * .180) @ Y)
    b.add(lathe([(.0035, .150), (.0035, .1990), (.0100, .2000), (.0165, .1975), (.0190, .1900), (.0190, .150)], 48, 'paint'), 'rubber', Y)
    # Spun from one sheet: flared outside so that it does not tip, a rolled rim, a smooth hollow.
    outside = [(.0170, .1930), (.0300, .1905), (.0600, .1840), (.0900, .1785), (.1140, .1755), (.1210, .1758)]
    rim = [(.1275, .1735), (.1300, .1695), (.1285, .1655)]
    inside = [(.1220, .1635), (.1050, .1590), (.0800, .1480), (.0620, .1300), (.0540, .1000), (.0520, .0500), (.0515, 0)]
    b.add(lathe(outside + rim + inside, 56), 'bowlsteel', Y, dirt=.02)
    for y, r in ((.0400, .1886), (.0440, .1878)):       # two rings pressed into the wall
        b.add(torus(r - .0004, .0011, 56, 5), 'bowlsteel', move(0, y, 0) @ Y)
    return b


def grain(kind, s):
    """One piece of dry food: a cushion with a hollow, a rounded triangle, a small loaf."""
    n = 9
    P, F = [], []
    rings = [(.55, -.34), (.95, -.16), (1., .06), (.80, .30), (.42, .33)]
    for r, z in rings:
        for k in range(n):
            g = k * math.tau / n
            w = r * (1 if kind == 0 else 1 + .15 * math.cos(3 * g) if kind == 1 else 1.)
            P.append((w * math.cos(g) * (1.22 if kind == 2 else 1), w * math.sin(g) * (.80 if kind == 2 else 1), z * (1.25 if kind == 2 else 1)))
    for j in range(len(rings) - 1):
        F += [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for k in range(n)]
    P += [(0, 0, -.36), (0, 0, .20 if kind == 0 else .36)]
    F += [(len(P) - 2, (k + 1) % n, k) for k in range(n)] + [(len(P) - 1, (len(rings) - 1) * n + k, (len(rings) - 1) * n + (k + 1) % n) for k in range(n)]
    return np.array(P) * s, F, None


def kibble():
    b, rng = Body('catKibble', FINE, 82), np.random.default_rng(12)
    top = lambda r: .1210 - .0165 * (r / .150) ** 2.2    # middle of the uppermost layer
    b.add(lathe([(top(r) - .0060, r) for r in (.1520, .135, .110, .080, .045, 0)], 32, 'paint'), 'crumbs', Y)
    spots = []
    for layer, (count, gap, lift) in enumerate(((900, .0190, 0.), (300, .0265, .0098))):
        here = []
        for _ in range(count * 9):
            r, g = (.139 if layer == 0 else .105) * math.sqrt(rng.random()), rng.random() * math.tau
            p = A(r * math.cos(g), 0, r * math.sin(g))
            if all(np.linalg.norm(p - q) > gap for q in here):
                here.append(p)
        spots += [(p, layer, lift) for p in (here if layer == 0 else here[:52])]
    for p, layer, lift in spots:
        r = math.hypot(p[0], p[2])
        kind, s = int(rng.choice(3, p=(.5, .3, .2))), rng.uniform(.0118, .0140)
        q = move(p[0], top(r) + lift + rng.uniform(-.0025, .0025), p[2]) @ turn('y', rng.uniform(0, 360)) @ turn('x', rng.normal(-90, 26 if layer == 0 else 34)) @ turn('z', rng.uniform(0, 360))
        b.add(grain(kind, s), 'kibble' + 'ABC'[int(rng.choice(3, p=(.5, .28, .22)))], q, tint=float(rng.uniform(.80, 1.02)))
    return b


def pouch(empty):
    """A foil-lined bag: sealed top and bottom, sides folded in; the printed picture runs over it fold for fold."""
    b = Body('foodPouchEmpty' if empty else 'foodPouch', FINE, 84)
    rng = np.random.default_rng(6 if empty else 5)
    half, nu, vs = (.025 if empty else .070), 26, np.r_[0, .012, .024, .036, .048, .060, np.linspace(.085, .885, 25), .912, .924, .936, .948, .960, .972, .984, 1.]
    folds = [(rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0, math.pi), rng.uniform(.03, .10), rng.uniform(.3, 1)) for _ in range(30 if empty else 9)]
    full = lambda v: (np.clip((v - .055) / .30, 0, 1) * (2 - np.clip((v - .055) / .30, 0, 1))) ** .62 * (np.clip((.915 - v) / .42, 0, 1) * (2 - np.clip((.915 - v) / .42, 0, 1))) ** .72
    def z(u, v, side):
        s = 2 * u - 1
        body = half * full(v) * (.60 + .40 * (1 - abs(s) ** 2.4))
        seal = .0024 + .0006 * (round(v / .012) % 2) if v < .05 or v > .92 else .0024
        # Creases run off the seals where the bag begins to fill, a few cross the front.
        near = math.exp(-abs(v - .90) / .075) + .8 * math.exp(-abs(v - .07) / .055)
        body -= half * full(v) ** .5 * (.16 if empty else .115) * near * (abs(math.sin(u * 17 + side + 2.1 * math.sin(v * 5))) ** .6)
        for x0, y0, g, w, k in folds:
            d = (u - x0) * math.cos(g) + (v - y0) * math.sin(g)
            along = -(u - x0) * math.sin(g) + (v - y0) * math.cos(g)
            body -= k * (.010 if empty else .0032) * full(v) * math.exp(-abs(d) / (w * .22)) * math.exp(-(along / .30) ** 2)
        return max(seal, body)
    wide = lambda v: .115 - (.004 if empty else .0065) * full(v)
    us, faces = np.linspace(0, 1, nu + 1), []
    Z = {side: np.array([[z(u, v, side) for v in vs] for u in us]) for side in (1, -1)}
    for side in (1, -1):                                 # keeps to the outer measure the hands know
        Z[side] = np.where(Z[side] > .004, .003 + (Z[side] - .003) * (half - .003) / (Z[side].max() - .003), Z[side])
    n = len(vs)
    for side in (1, -1):
        P = [((2 * u - 1) * wide(v) * (1), -.125 + .25 * v, side * Z[side][i, j]) for i, u in enumerate(us) for j, v in enumerate(vs)]
        uv = lambda i, j: ((us[i] * .498 + .001 if side > 0 else .999 - us[i] * .498) * 2048, (.001 + .998 * vs[j]) * 1280)
        F, U = [], []
        for i in range(nu):
            for j in range(n - 1):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)][::side]
                F.append(tuple(i_ * n + j_ for i_, j_ in q))
                U.append(np.array([uv(*c) for c in q]))
        b.add((np.array(P), F, U), 'paper')
    for s in (-1, 1):                                    # the sides, folded inwards
        i = nu if s > 0 else 0
        P = []
        for j, v in enumerate(vs):
            a, c = Z[1][i, j], Z[-1][i, j]
            tuck = min(.55 * (a + c) / 2, .016)
            P += [(s * wide(v), -.125 + .25 * v, a), (s * (wide(v) - tuck), -.125 + .25 * v, (a - c) / 2), (s * wide(v), -.125 + .25 * v, -c)]
        F, U = [], []
        for j in range(n - 1):
            for k in range(2):
                q = [(j, k), (j, k + 1), (j + 1, k + 1), (j + 1, k)][::s]
                F.append(tuple(j_ * 3 + k_ for j_, k_ in q))
                U.append(np.array([((.497 if s > 0 else .003) * 2048, (.001 + .998 * vs[j_]) * 1280) for j_, k_ in q]))
        b.add((np.array(P), F, U), 'paper')
    for j, turn_ in ((0, 1), (n - 1, -1)):               # the cut edges of the seals
        P = [((2 * u - 1) * wide(vs[j]), -.125 + .25 * vs[j], side * Z[side][i, j]) for side in (1, -1) for i, u in enumerate(us)]
        F = [(i, i + nu + 1, i + nu + 2, i + 1)[::turn_] for i in range(nu)]
        b.add((np.array(P), F, [np.full((4, 2), (.75 * 2048, .97 * 1280)) for _ in F]), 'paper')
    return b


def carton():
    """Corrugated board, .61 by .272 by .43: flaps meeting under tape, a printed sheet pasted on front and back, two holds."""
    b, p = Body('foodCarton', FINE, 86), Body('foodCartonPrint', FINE, 87)
    W, H, D = .610, .272, .430
    t = .0008
    b.add(box(W - 2 * t, H - .0044, D - 2 * t, .0045, base=True), 'carton', move(0, -.0018, 0), dirt=.04)
    lid = frame((0, H / 2 - .0040, 0), (1, 0, 0), (0, 1, 0))
    for s in (-1, 1):                                    # the outer flaps, a finger's breadth of play between them
        b.add(plate(rect(W - 2 * t - .002, D / 2 - .0030, .003, (0, s * (D / 4 - .0004))), .0036, .0011, closed=True), 'carton', lid, tint=1.03)
    b.add(plate(rect(W - .01, .006, 0), .0010, .0002, closed=True), 'cartonedge', lid @ move(0, 0, -.0002))
    tape = [(-W / 2 - .0001 + t, .062), (-W / 2 + t - .0001, .128), (-W / 2 + .004, .1357), (W / 2 - .004, .1357), (W / 2 - t + .0001, .128), (W / 2 - t + .0001, .062)]          # (ends above the holds)
    P, F, U = [], [], []
    run = 0
    for k, (x, y) in enumerate(tape):
        run += 0 if k == 0 else math.hypot(x - tape[k - 1][0], y - tape[k - 1][1])
        out = A(-1, 0, 0) if k < 2 else A(1, 0, 0) if k > 3 else A(0, 1, 0)
        P += [A(x, y, z) + out * .0003 for z in (-.030, .030)]
        U += [(run * 384, 270), (run * 384, 270 + .06 * 384)]
    U = np.array(U)
    for k in range(len(tape) - 1):
        F.append((2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2))
    b.add((np.array(P), F, [U[list(f)] for f in F]), 'tapebrown')
    for s in (-1, 1):                                    # hold: a slot through the board
        q = frame((s * (W / 2 - t), .040, 0), (0, 0, -s), (s, 0, 0))
        b.add(plate(rect(.098, .034, .0165), .0006, .0002, closed=True), 'cartonedge', q @ move(0, -.012, -.0002))
        b.add(plate(rect(.084, .022, .0108), .0006, .0002, closed=True), 'pit', q @ move(0, -.012, .0006))
    def pasted(m, w, h, u0, v0, u1, v1, nx=10, ny=5, curl=.0004):
        P, U, F = [], [], []
        for j in range(ny + 1):
            for i in range(nx + 1):
                x, y = i / nx, j / ny
                lift = curl * (1 if i in (0, nx) and j in (0, ny) else .35 * abs(math.sin(i * 2.1 + j * 1.7)))
                P.append((m @ A((x - .5) * w, (y - .5) * h, .0002 + lift, 1))[:3])
                U.append(((u0 + (u1 - u0) * x) * 2048, (v0 + (v1 - v0) * y) * 1280))
        for j in range(ny):
            for i in range(nx):
                a = j * (nx + 1) + i
                F.append((a, a + 1, a + nx + 2, a + nx + 1))
        U = np.array(U)
        p.add((np.array(P), F, [U[list(f)] for f in F]), 'paper')
    front, back = frame((0, -.0030, D / 2 - t), (1, 0, 0), (0, 0, 1)), frame((0, -.0030, -D / 2 + t), (-1, 0, 0), (0, 0, -1))
    for m in (front, back):
        pasted(m, W - .014, H - .018, .001, .001, .999, .999, 20, 9)
    pasted(frame((W / 2 - t, -.070, .110), (0, 0, -1), (1, 0, 0)), .110, .066, .852, .035, .992, .235, 4, 3)
    pasted(frame((-W / 2 + t, -.070, -.110), (0, 0, 1), (-1, 0, 0)), .110, .066, .852, .035, .992, .235, 4, 3)
    pasted(frame((-.170, H / 2 - .0004, .118), (1, 0, -.05), (0, 1, 0)), .190, .0850, .085, .775, .425, .985, 5, 3)
    return [b, p]


def bodies():
    return [bowl(), kibble(), pouch(False), pouch(True), *carton()]
