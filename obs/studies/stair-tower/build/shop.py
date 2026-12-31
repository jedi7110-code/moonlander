"""Shapes for the inside of the ship, on top of the workshop kit both craft were built with. Metres, y up, the room towards +z."""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '../../ship-exterior/build'))
import kit
from armour import sheet
from atlas import BANDS
from fittings import UP, bolts, strut, wheel
from kit import A, Body, along, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn, unit

# colour, metalness, roughness, how easily it chips, how dirty it runs
ROOM = dict(
    ivory=(0xaeac9e, 0, .70, .22, .10), fascia=(0x918a75, 0, .60, .62, .28), sage=(0x6d7b6c, 0, .62, .34, .20), rail=(0xc39a35, 0, .50, .46, .16), frame=(0x6a6c62, .05, .62, .32, .30),
    girder=(0x3d403a, .10, .66, .34, .28), deck=(0x50473d, .45, .62, .30, .36), grip=(0x77756b, 1, .50, 0, .34), pit=(0x232725, 0, .85, 0, .30),
    signal=(0xa9402c, 0, .54, .34, .16), teal=(0x3f6b66, 0, .60, .34, .18), lagging=(0xb7b2a2, 0, .86, 0, .30), navy=(0x34465a, 0, .90, 0, .10),
    khaki=(0x8a7c58, 0, .92, 0, .12), denim=(0x46566a, 0, .92, 0, .14), wool=(0x9c4a38, 0, .96, 0, .06), oat=(0xc8bda2, 0, .95, 0, .10),
    card=(0xa98a5f, 0, .92, 0, .12), wood=(0x9a6a3c, 0, .56, 0, .10), darkwood=(0x4a2e1c, 0, .48, 0, .08), leather=(0x5a3f2a, 0, .62, 0, .20),
    plastic=(0x55615c, 0, .58, .10, .18), grey=(0x8d8f88, 0, .60, .14, .18), leaf=(0x4f7a3a, 0, .70, 0, 0), soil=(0x33271c, 0, .96, 0, 0), paper=(0xd9d4c2, 0, .92, 0, .04),
    cork=(0xa8825a, 0, .95, 0, .06), cream=(0xe0d8c0, 0, .40, 0, .06))
kit.FINISH.update(ROOM)
kit.NAMES[:] = list(kit.FINISH)

SCALE = 4.                          # the ship's plates are drawn four times as large as a room's
FINE = 2.                           # sheet pixels: 384 a metre
CHIPS = 576.                        # and on a bar in the hand, where the chips are small


def panel(b, place, outline, top=.0, base=-.04, finish='ivory', holes=(), corner=.03, edge=.008, cell=.40, wear=.0, rim=.22, folds=(), creases=(), **more):
    """A plate with points across its face, over any surface: place(s, t, h)."""
    k = SCALE
    if isinstance(place, np.ndarray):
        m = place
        place = lambda s, t, h: m[:3, 3] + m[:3, :3] @ A(s, t, h)
    # The sheet is laid back and forth to hide its seam; a plate needs an edge wherever it turns back.
    state = b.rng.bit_generator.state
    shift = b.rng.integers(0, kit.SHEET, 2)[1]
    b.rng.bit_generator.state = state
    lo, hi, room = min(p[1] for p in outline), max(p[1] for p in outline), BANDS['paint'][1] - BANDS['paint'][0] - 8
    first = math.ceil((lo * 384 + shift) / room)
    turns = [(n * room - shift) / 384 for n in range(first, first + 40) if (n * room - shift) / 384 < hi]
    folds = [*folds, *[t for t in turns if t > lo and all(abs(t - f) > .02 for f in folds)]]
    sheet(b, lambda s, t, h: place(s / k, t / k, h / k), [(x * k, y * k) for x, y in outline], top * k, base * k, finish, [[(x * k, y * k) for x, y in q] for q in holes],
          corner=corner * k, edge=edge * k, cell=cell * k, wear=wear, rim=rim, folds=[f * k for f in folds], creases=[c * k for c in creases], **more)


# The paint where nobody takes hold: chipped only where something carried past has struck it.
KNOCK, KNOCKS = .06, (.045, .140)


def smooth(a, c, x):
    t = min(1, max(0, (x - a) / (c - a)))
    return t * t * (3 - 2 * t)


def lying(place, way, end):
    """Hands run along the lying part of a rail and let go in the bend, where it turns down."""
    return 1 - smooth(.80, .985, abs(way[1]))


def bar(b, points, r, sides, held=None, rub=.48, radius=None, steps=4, caps=True, finish='rail', seam=(0, -1, 0)):
    """A painted bar, its paint rubbed through where hands hold it and chipped by knocks elsewhere.
    held(place, way, end): 0..1 for a point on it, its direction there and the metres to its nearer end. `seam`: the side nobody looks at."""
    points = [A(*q) for q in points]
    for foot, top in ((-1, -2), (0, 1))[len(points) == 2:]:
        rise = points[top] - points[foot]                 # a ring half way up a standing part: see `down` below
        tall = np.linalg.norm(rise)
        if tall > .5 and abs(rise[1]) > .98 * tall:
            points.insert(foot or 1, points[foot] + rise * (tall - (radius or 0)) / 2 / tall)
    P, F, U = tube(points, r, sides, 'paint', radius, steps, caps)
    P = np.asarray(P, float)
    rng = np.random.default_rng([int(round(abs(v) * 1e4)) for q in (points[0], points[-1]) for v in q])
    middle = P.reshape(-1, sides, 3).mean(1)
    n, out = len(middle), (P - np.repeat(middle, sides, 0)) / r
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(middle, axis=0), axis=1))]
    way = [unit(middle[min(i + 1, n - 1)] - middle[max(i - 1, 0)]) for i in range(n)]
    hold = np.array([held(middle[i], way[i], min(run[i], run[-1] - run[i])) if held else 0. for i in range(n)])
    # On a lying rail the palm wears the top bare and the fingers rub less below; an upright one they close round. And a hand does not stop at a line.
    palm = 1 - .325 * (1 - out[:, 1]) * np.repeat([math.hypot(w[0], w[2]) for w in way], sides)
    worn = np.maximum(rng.uniform(*KNOCKS, len(P)), rub * np.repeat(hold * rng.uniform(.84, 1.08, n), sides) * palm * rng.uniform(.86, 1.14, len(P)))
    # The sheet lies on the bar at one scale both ways (`tube` stretches it along the pipe: streaks, no chips),
    # and every bar takes a place of its own in it, or each would be chipped in the same spots.
    (lo, hi), wide = BANDS['paint'], min(240, math.tau * r * CHIPS)
    at, low = rng.uniform(0, kit.SHEET), rng.uniform(lo + 4, hi - 4 - wide)
    first = int((out.reshape(-1, sides, 3)[n // 2] @ A(*seam)).argmax())
    for k in range((n - 1) * sides):
        i, j = divmod(k, sides)
        v = wide * ((j - first) % sides) / sides
        w = v + wide / sides
        if max(hold[i], hold[i + 1]) < .02 and run[i + 1] - run[i] > .2:      # down: dirt runs down a post, not round it; back and forth, so no seam shows
            a, c = (lo + 4, hi - 4)[::1 if i % 2 else -1]
            U[k] = np.array([(at + v, a), (at + w, a), (at + w, c), (at + v, c)])
        else:
            a, c = at + run[i] * CHIPS, at + run[i + 1] * CHIPS
            U[k] = np.array([(a, low + v), (a, low + w), (c, low + w), (c, low + v)])
    b.add((P, F, U), finish, wear=[worn[list(f)] for f in F])


def extrude(b, m, outline, length, finish, c=.002, **more):
    """A rolled section: outline in m's x, y, run along its z."""
    b.add(plate(outline, length, c, closed=True), finish, m, **more)


def strip(b, m, w, d, h, finish, band=None, n=6, wear=lambda t: 0., tint=1., dirt=0.):
    """Thin bar along m's x with points along it, so feet can wear its middle. d is its width along y, h its height."""
    P, F, U, W = [], [], [], []
    lo, hi = BANDS[band or 'metal']
    shift, pixel = b.rng.integers(0, 400), min(384, 7600 / w)
    e = min(h * .8, .0025)
    rows = [(-d / 2, 0), (-d / 2, h - e), (-d / 2 + e, h), (d / 2 - e, h), (d / 2, h - e), (d / 2, 0)]
    for i in range(n + 1):
        P += [((i / n - .5) * w, y, z) for y, z in rows]
    size = len(rows)
    for i in range(n):
        for j in range(size - 1):
            F.append((i * size + j, i * size + j + 1, (i + 1) * size + j + 1, (i + 1) * size + j)[::-1])
            x0, x1 = shift + i / n * w * pixel, shift + (i + 1) / n * w * pixel
            v0, v1 = (lo + 2, hi - 2) if j == 2 else (lo + 2, lo + 6)
            U.append(np.array([(x0, v0), (x0, v1), (x1, v1), (x1, v0)])[::-1])
            a, c = wear(i / n), wear((i + 1) / n)
            W.append(np.array([a, a, c, c])[::-1])
    b.add((np.array(P), F, U), finish, m, wear=W, tint=tint, dirt=dirt)


def loft(rings, closed=True, band='paint', density=384.):
    """Skin over rings of points (each the same length), ends closed."""
    n, P = len(rings[0]), np.concatenate([np.asarray(r, float) for r in rings])
    lo, hi = BANDS[band]
    F, U = [], []
    run = np.r_[0, np.cumsum([np.linalg.norm(np.asarray(q, float).mean(0) - np.asarray(p, float).mean(0)) for p, q in zip(rings, rings[1:])])] * density
    run = run * min(1, 7800 / max(run[-1], 1))           # the sheet repeats, but its coordinates have an end
    round_ = np.r_[0, np.cumsum([np.linalg.norm(np.asarray(rings[0][(j + 1) % n], float) - np.asarray(rings[0][j], float)) for j in range(n)])] * density
    fold = lambda v: lo + 4 + (lambda z, room: z if z < room else 2 * room - z)(v % (2 * (hi - lo - 8)), hi - lo - 8)
    for i in range(len(rings) - 1):
        for j in range(n):
            k = (j + 1) % n
            F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
            U.append(np.array([(run[i], fold(round_[j])), (run[i], fold(round_[j + 1])), (run[i + 1], fold(round_[j + 1])), (run[i + 1], fold(round_[j]))]))
    if closed:
        for start, flip in ((0, True), ((len(rings) - 1) * n, False)):
            f = tuple(range(start, start + n))
            p = P[list(f)]
            c = p - p.mean(0)
            u = np.linalg.svd(c, full_matrices=False)[2]
            q = c @ u[:2].T * density
            F.append(f[::-1] if flip else f)
            q = np.clip(q - q.min(0), 0, hi - lo - 8) + [30, lo + 4]
            U.append(q[::-1] if flip else q)
    v = 0
    for f in F:
        for i in range(1, len(f) - 1):
            v += np.dot(P[f[0]], np.cross(P[f[i]], P[f[i + 1]]))
    if v < 0:
        F, U = [f[::-1] for f in F], [u[::-1] for u in U]
    return P, F, U


def ellipse(cx, cy, rx, ry, n=12, power=2.):
    out = []
    for i in range(n):
        a = i * math.tau / n
        c, s = math.cos(a), math.sin(a)
        out.append((cx + rx * math.copysign(abs(c) ** (2 / power), c), cy + ry * math.copysign(abs(s) ** (2 / power), s)))
    return out


def cloth(b, place, nu, nv, finish, thick=.006, tint=1.):
    """Cloth as a thin closed skin over place(u, v) for u, v in 0..1."""
    P, F, U = [], [], []
    grid = np.array([[place(i / nu, j / nv) for j in range(nv + 1)] for i in range(nu + 1)], float)
    du, dv = np.gradient(grid, axis=0), np.gradient(grid, axis=1)
    n = np.cross(du, dv)
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    size = (nu + 1) * (nv + 1)
    P = np.concatenate([(grid + n * thick / 2).reshape(-1, 3), (grid - n * thick / 2).reshape(-1, 3)])
    at = lambda i, j: i * (nv + 1) + j
    lo, hi = BANDS['wrap']
    lo, hi = BANDS['paint'][0] + 6, BANDS['paint'][1] - 6
    uv = lambda i, j: (i / nu * 300 + 40, lo + j / nv * (hi - lo))
    for i in range(nu):
        for j in range(nv):
            f = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            F.append(tuple(at(*k) for k in f))
            U.append(np.array([uv(*k) for k in f]))
            F.append(tuple(at(*k) + size for k in f)[::-1])
            U.append(np.array([uv(*k) for k in f])[::-1])
    rim = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    for a, c in zip(rim, rim[1:] + rim[:1]):
        F.append((at(*a) + size, at(*c) + size, at(*c), at(*a)))
        U.append(np.array([uv(*a), uv(*c), uv(*c), uv(*a)]))
    b.add((P, F, U), finish, tint=tint)


def flange(b, m, r, finish='iron', bolts_=6, thick=.022):
    """Bolted pipe joint across m's x axis."""
    for x in (-thick * 1.05, thick * .05):
        b.add(drum(thick, r * 1.62, .003, 18, start=x), finish, m)
    for i in range(bolts_):
        a = i * math.tau / bolts_
        for s in (1, -1):
            b.add(nut(r * .17, r * .14), 'steel', m @ move(s * thick * 1.02, r * 1.32 * math.cos(a), r * 1.32 * math.sin(a)) @ turn('y', 90 * s))


def gauge(b, m, r=.055):
    """Pressure gauge facing m's z."""
    b.add(lathe([(0, 0), (0, r * .9), (.012, r), (.036, r), (.040, r * .94), (.040, r * .86), (.030, r * .84), (.030, 0)], 20, 'paint'), 'dark', m @ UP)
    b.add((np.array([(*q, .031) for q in circle(r * .84, 20)]), [tuple(range(20))], None), 'cream', m)
    b.add(box(r * .07, r * .95, .002, .0005), 'signal', m @ turn('z', -38) @ move(0, r * .24, .032))
    for k in range(9):
        a = math.radians(-130 + k * 32.5)
        b.add(box(r * .05, r * .16, .0012, .0003), 'black', m @ turn('z', -math.degrees(a)) @ move(0, r * .70, .0312))


def rope(points, r, sides=8, band='paint'):
    """A cable through many close points: no corners to bend, so no extra rings."""
    p = [A(*q) for q in points]
    out, side = [], None
    for i, c in enumerate(p):
        t = unit(p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)])
        side = np.cross(t, A(0, 0, 1) if abs(t[2]) < .9 else A(1, 0, 0)) if side is None else side - t * (side @ t)
        side = unit(side)
        up = np.cross(t, side)
        out.append([c + r * (math.cos(k * math.tau / sides) * side + math.sin(k * math.tau / sides) * up) for k in range(sides)])
    return loft(out, band=band)
