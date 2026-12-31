"""What the rooms are lined with: the rear wall and the walking surface of all three decks.

Metres, x along the cabin, y up, the viewer at +z. The face of the wall and the top of the floor lie exactly where the
plain ones lie (WALL, y = 0): everything that hangs or stands there, and everybody's feet, keep their places.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../stair-tower/build'))
import shop
import tower
from atlas import BANDS
from kit import A, SHEET, box, circle, drum, frame, lathe, move, nut, plate, rect, tube, turn
from shop import FINE, UP, Body, loft, panel, strip
from tower import post, rivets
shop.kit.FINISH.update(ops=(0x5f645c, 0, .62, .20, .06), opsdark=(0x474b46, 0, .64, .20, .08), wall=(0xaaa591, 0, .68, .20, .07), dado=(0x6d7b6c, 0, .62, .26, .08), kickplate=(0x43463f, .05, .60, .10, .16), band=(0x969080, 0, .62, .34, .08), nose=(0x969080, 0, .58, .40, .12), hull2=(0x5b5a50, .10, .62, .36, .30), floor=(0x4a453b, .40, .60, .16, .14), treadplate=(0x5a5449, .60, .46, .30, .30),
                       duct=(0x8d8979, 0, .62, .22, .12), line=(0xb08f3a, 0, .58, .50, .30))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

REACH = .9
DECK, WALL, NICHE = 3.392, -1.606, -1.869
BACK, WELL, FRONT = -1.80, -1.706, 2.545                 # floor: under the wall, edge of the ladder shaft, edge of the deck
LADDER = .795                                            # from here to the other side the wall belongs to studies/ladder-bay
TOP = {0: 3.045, 1: 3.045, 2: 3.380}                     # just under the ceiling of each storey, counted from below
KICK, SPLIT = .155, 2.555                                # tops of the kick strip and of the main plates
up = lambda y, z=WALL: frame((0, y, z), (1, 0, 0), (0, 0, 1))
flat = lambda y: frame((0, y, 0), (1, 0, 0), (0, 1, 0))  # its local y runs away from the viewer: t = -z


def span_of(x0, x1, y0, y1, c=0.):
    return rect(x1 - x0, y1 - y0, c, ((x0 + x1) / 2, (y0 + y1) / 2))


def mark(b, first, wear=None, dirt=None):
    """Wear and dirt that follow the place, not the part: f(points) for every corner added since `first`."""
    P = np.concatenate(b.points)
    for i in range(first, len(b.faces)):
        p = P[list(b.faces[i])]
        if wear is not None:
            b.wear[i] = b.wear[i] + wear(p)
        if dirt is not None:
            b.dirt[i] = b.dirt[i] + dirt(p)


def bar(w, h, d):
    """Plain bar standing on z=0, four sides and a top: there are hundreds in a grating."""
    x, y = w / 2, h / 2
    P = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, d), (x, -y, d), (x, y, d), (-x, y, d)]
    return np.array(P), [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], None


# ------------------------------------------------------------------ fittings
def louvre(b, m, w, h, n=5):
    """Pressed air grille in a rolled frame."""
    b.add(plate(rect(w + .05, h + .05, .012), .010, .003, holes=[rect(w, h, .006)], closed=True), 'frame', m, wear=.2)
    b.add(box(w + .01, h + .01, .003, .001), 'black', m)
    for k in range(n):
        b.add(box(w, h / n * .95, .003, .001), 'hull2', m @ move(0, -h / 2 + (k + .5) * h / n, .006) @ turn('x', 38))
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(nut(.006, .004), 'steel', m @ move(sx * (w / 2 + .013), sy * (h / 2 + .013), .010))


def hatch(b, m, w, h, finish, hand=1):
    """Service door: rolled frame, a plate standing in it, two hinges, two quarter-turn locks with worn paint round them."""
    b.add(plate(rect(w + .07, h + .07, .035), .012, .004, holes=[rect(w, h, .028)], closed=True), finish, m, wear=.28)
    b.add(box(w, h, .003, .001), 'black', m)
    panel(b, m, rect(w - .012, h - .012), .008, -.002, finish, corner=.028, edge=.004, cell=.20, wear=.10, rim=.40)
    for sy in (-1, 1):
        b.add(drum(.075, .010, .002, 8), 'girder', m @ move(-hand * (w / 2 + .012), sy * h * .30 - .037, .016) @ turn('z', 90), wear=.2)
        q = m @ move(hand * (w / 2 - .045), sy * h * .30, .008)
        b.add(lathe([(0, 0), (0, .022), (.004, .022), (.007, .018), (.007, 0)], 14), 'steel', q @ UP)
        b.add(box(.034, .007, .006, .0015), 'girder', q @ move(0, 0, .010) @ turn('z', 20 + 50 * sy))


def clip(b, m, r):
    b.add(box(r * 5.2, .016, .003, .001), 'steel', m)
    b.add(plate([(-r * 1.5, 0), (r * 1.5, 0), (r * 1.5, r * 1.6), (r * .8, r * 2.5), (-r * .8, r * 2.5), (-r * 1.5, r * 1.6)], .014, .002, closed=True), 'steel', m @ move(0, .007, 0) @ turn('x', 90))


def conduit(b, y, x, y0, y1, z=WALL, r=.0095, finish='steel'):
    """One pipe down the wall, from the duct to the thing it feeds. Heights over the deck y."""
    y0, y1 = y + y0, y + y1
    b.add(tube([(x, y0, z + r * 1.4), (x, y1, z + r * 1.4)], r, 8, caps=False), finish)
    n = max(1, round((y1 - y0) / .62))
    for i in range(n):
        clip(b, frame((x, y0 + (y1 - y0) * (i + .5) / n, z), (1, 0, 0), (0, 0, 1)), r)


def outlet(b, m):
    """Twin socket under a spring lid, somebody's scratches all round it."""
    b.add(box(.115, .080, .026, .006), 'plastic', m, wear=.2)
    for sx in (-1, 1):
        b.add(lathe([(0, .021), (.004, .021), (.004, .015), (-.004, .015), (-.004, 0)], 14, 'paint'), 'black', m @ move(sx * .028, 0, .026) @ UP)
    b.add(box(.105, .010, .012, .003), 'steel', m @ move(0, .041, .020))


# Where hands have rubbed the paint of a hand hold through: metres along the bar from its middle, upward. They close
# round it between hip and chest, which is its upper two thirds; the bends and the foot nobody holds.
GRIP = ((-.197, 0), (-.160, .15), (-.098, .44), (-.020, .50), (.100, .50), (.197, .44), (.235, 0))
KNOCKS = (.055, .075)                                    # the paint elsewhere: only chipped where something struck it, mostly on the side of the room


def grab(b, x, y, h=.46, z=WALL):
    """Hand hold beside a hatch: paint gone where hands close round it, lower down only the chips of knocks."""
    sides, r = 10, .0155
    rng = np.random.default_rng([int(round(abs(v) * 1e4)) for v in (x, y, z)] + [int(x > 0)])
    foot = rng.uniform(0, .015)                           # no two are worn down to the same height
    grip = [(t + foot * (0 < i < 3), w) for i, (t, w) in enumerate(GRIP)]
    rings = [t for t, _ in grip if abs(t) < h / 2 - .068]    # nearer the ends a point would pull the bends tighter
    pts = [(x, y - h / 2, z), (x, y - h / 2, z + .068), *[(x, y + t, z + .068) for t in rings], (x, y + h / 2, z + .068), (x, y + h / 2, z)]
    P, F, U = tube(pts, r, sides, 'paint', radius=.045, steps=4, caps=False)
    P = np.asarray(P, float)
    centres = P.reshape(-1, sides, 3).mean(1)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(centres, axis=0), axis=1))]
    held = np.interp(run - run[-1] / 2, *zip(*grip)) * rng.uniform(.94, 1.04)
    room = np.clip((P - np.repeat(centres, sides, 0))[:, 2] / r, -1, 1) * .5 + .5
    # A hand does not stop at a line: the edge of the bare part wanders round the bar.
    worn = np.maximum(KNOCKS[0] + KNOCKS[1] * room, np.repeat(held, sides) * rng.uniform(.80, 1.20, len(P)))
    # The sheet lies on the bar at one scale both ways (a pipe stretches it fourteen times along itself: streaks, no chips),
    # and every bar takes a place of its own in it, or each would be chipped in the same spots.
    lo, hi = BANDS['paint']
    at, across = rng.uniform(0, SHEET * 2.5), rng.uniform(lo + 46, hi - 46)
    U = [np.column_stack([at + u[:, 0] * 3, across + (u[:, 1] - (lo + hi) / 2) / 3]) for u in U]
    b.add((P, F, U), 'rail', wear=[worn[list(f)] for f in F])
    for s in (-1, 1):
        q = frame((x, y + s * h / 2, z), (1, 0, 0), (0, 0, 1))
        b.add(lathe([(0, 0), (0, .036), (.007, .036), (.013, .020), (.013, 0)], 12, 'paint'), 'rail', q @ UP, wear=.25)


# ---------------------------------------------------------------------- wall
def main(b, x0, x1, y, finish, y0=KICK + .015, y1=SPLIT, holes=(), dado=None, notch=None, cell=.24):
    """One big plate, floor to duct. `dado`: painted differently up to there. `holes` in cabin x and height over the deck."""
    m, g = up(y), .006
    if dado:
        low = [q for q in holes if max(p[1] for p in q) < dado]
        panel(b, m, span_of(x0 + g, x1 - g, y0, dado - g), 0, -.041, 'dado', low, corner=.022, edge=.006, cell=cell, wear=.05, rim=.34)
        panel(b, m, span_of(x0 + g, x1 - g, dado + g, y1), 0, -.041, finish, [q for q in holes if q not in low], corner=.022, edge=.006, cell=cell, rim=.26)
        return
    panel(b, m, notch or span_of(x0 + g, x1 - g, y0, y1), 0, -.041, finish, holes, corner=.022, edge=.006, cell=cell, rim=.26)


def niche(b, x0, x1, y0, y1, y, finish, z=NICHE):
    """The recess behind a hole in the plate: rolled cheeks and a back wall. Returns the hole."""
    q = [tuple(p) for p in shop.kit.rect(x1 - x0, y1 - y0, .05, ((x0 + x1) / 2, (y0 + y1) / 2))]
    ring = lambda d, h: [A(px + d * np.sign(px - (x0 + x1) / 2), y + py + d * np.sign(py - (y0 + y1) / 2), h) for px, py in q]
    n, P, F = len(q), [], []
    for d, h in ((.012, WALL + .004), (0., WALL + .004), (0., z)):        # a lip on the plate, then in
        P += ring(d, h)
    P += ring(.012, WALL - .02)
    for i in range(3):
        for j in range(n):
            k = (j + 1) % n
            F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j) if i < 2 else (3 * n + j, 3 * n + k, k, j))
    c = np.mean(P[:n], 0)
    f = F[n]                                             # cheeks look inwards
    nrm = np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]])
    if nrm @ (c - P[f[0]]) < 0:
        F = [f[::-1] for f in F]
    b.add((np.array(P), F, None), finish, wear=.12)
    panel(b, up(y, z), span_of(x0 - .01, x1 + .01, y0 - .01, y1 + .01), 0, -.03, finish, corner=0, edge=.004, cell=.22, rim=.0, dirt=.05)
    return q


def kick(b, runs, y):
    """Dark strip along the foot of the wall, where boots, carts and mops meet it."""
    for x0, x1 in runs:
        n = max(1, math.ceil((x1 - x0) / 3.3))
        for i in range(n):
            a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            panel(b, up(y), span_of(a + .004, c - .004, .004, KICK), .014, -.041, 'kickplate', corner=.0, edge=.008, cell=.30, wear=.03, rim=.36, dirt=.04)


def upper(b, runs, y, top, finish='band'):
    """The band over the duct, behind the service lines."""
    for x0, x1 in runs:
        panel(b, up(y), span_of(x0 + .006, x1 - .006, SPLIT + .012, top), 0, -.041, finish, corner=.02, edge=.006, cell=.42, rim=.22)


def duct(b, x0, x1, y, h=2.632):
    """Cable duct along the wall under a snap-on lid, in lengths: what hangs on the wall gets its power from here."""
    n = max(1, round((x1 - x0) / 2.3))
    for i in range(n):
        a, c = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
        b.add(box(c - a - .004, .074, .046, .005), 'duct', move((a + c) / 2, y + h, WALL), wear=.12)
        b.add(box(.036, .084, .052, .005), 'frame', move(c, y + h, WALL), wear=.2)


def rib(b, x, y, top, front, foot=True, finish='nose', deep=None):
    """Web frame of the hull: a deep plate with lightening holes, a pressed flange on its nose. The service lines run through its top hole."""
    t, d = .014, -front
    q = frame((x - t / 2, y, 0), (0, 0, -1), (1, 0, 0))
    deep = deep or -WALL + .012
    line = [(d, 0), (deep, 0), (deep, top + .02), (d, top + .02)]
    holes = [rect(deep - d - .22, .46, .07, ((d + deep) / 2 + .01, h)) for h in (.62, 1.32, 1.98)] if deep - d > .7 else [rect(.24, .40, .06, ((d + deep) / 2, h)) for h in (.62, 1.98)]
    holes.append([(d + .05, 2.46), (deep - .16, 2.46), (deep - .10, 2.52), (deep - .10, 2.74), (deep - .16, 2.80), (d + .05, 2.80)])
    b.add(plate(line, t, .002, holes, closed=True), 'girder', q, wear=.12, dirt=.05)
    # Rolled rims round the holes keep a thin web stiff.
    for h in holes[:-1]:
        c = np.mean(h, 0)
        for s in (0, 1):
            m = q @ move(0, 0, t if s else 0) @ (np.eye(4) if s else np.diag([1., 1, -1, 1]))
            b.add(plate([tuple(c + (np.array(p) - c) * 1.10) for p in h], .010, .004, [h], closed=True), 'girder', m, wear=.25)
    m = frame((x, y, front), (1, 0, 0), (0, 0, 1))
    post(b, m, top, .115, .036, finish)
    b.add(plate(rect(.235, .30, .02), .010, .003, closed=True), 'frame', m @ move(0, 1.62, .036), wear=.25)          # splice
    for sx in (-.082, .082):
        for dy in (-.11, 0, .11):
            b.add(nut(.012, .010), 'steel', m @ move(sx, 1.62 + dy, .046) @ turn('z', 13 * dy * 100))
    if foot:
        b.add(box(.27, .014, .20, .004, base=True), 'girder', move(x, y + .007, front - .045), wear=.3)
        for sx in (-.105, .105):
            b.add(nut(.013, .010), 'steel', move(x + sx, y + .014, front + .020) @ turn('x', -90))


def gate_notch(x, y1, x0, x1, g=.006):
    """Outline of the plate round an eight-sided gate, tucked 2 cm under the gate's own frame."""
    w, h, lo = 2.12 - .04, 2.66 - .02, -.02
    cut = min(2.12 * .19, 2.66 * .18)
    a, c = x - w / 2, x + w / 2
    return [(x0 + g, .004), (a + cut - .02, .004), (a, lo + cut), (a, lo + h - cut), (a + cut, lo + h), (c - cut, lo + h), (c, lo + h - cut), (c, lo + cut), (c - cut + .02, .004), (x1 - g, .004), (x1 - g, y1), (x0 + g, y1)]


GATE = (-3.43, -LADDER)


def around_gate(b, y, finish, top):
    x = -1.88
    panel(b, up(y), gate_notch(x, top, *GATE), 0, -.041, finish, corner=.0, edge=.006, cell=.24, wear=.02, rim=.24)
    grab(b, -3.27, y + 1.18)
    rivets(b, up(y), [(px, py) for px, py in [(-3.36, .35), (-3.36, 2.35), (-3.02, 2.92)]], .009)


def casing(b, x0, x1, y):
    """Pressed frame round a cabin door: it covers the ends of the cubicle's own walls."""
    a, c, lid = x0 - .03, x1 + .03, 2.55
    line = [(a - .105, .004), (a, .004), (a, lid), (c, lid), (c, .004), (c + .105, .004), (c + .105, lid + .085), (a - .105, lid + .085)]
    b.add(plate(line, .062, .010, closed=True), 'nose', up(y, WALL - .008), wear=.12)
    rivets(b, up(y, WALL + .054), [(x, h) for x in (a - .052, c + .052) for h in (.30, 1.28, 2.26)], .009)


def backing(b, x0, x1, y, top, gaps):
    """Dark sheets behind the joints, left out where something opens: gaps = (x0, x1, y0, y1)."""
    at = x0
    for a, c, lo, hi in [*sorted(gaps), (x1, x1, 0, 0)]:
        for u, v, p, q in ((at, a, 0, top), (a, c, 0, lo), (a, c, hi, top)):
            if v - u > .01 and q - p > .01:
                b.add(box(v - u, q - p, .008, .001), 'pit', move((u + v) / 2, y + (p + q) / 2, WALL - .044))
        at = c


GAP = (-2.90, -.86, 0, 2.60)
SHAFT = (-LADDER, LADDER, 0, 4.)
END = 12.63
CHASE = (7.20, 7.985)                                    # LEVEL 3: the coolant risers beside the supply hatch stand in a recess
OPEN = (8.02, 10.02, 2.21)                               # the supply hatch itself
BATHS = ((-10.925, -9.315), (-7.845, -6.235))            # LEVEL 2: shower and toilet doors
KIT = (-9.10, -8.02, .20, 2.42)                          # LEVEL 2: the switchboard and the case between them
BERTH = (-4.65, 2.236, .128, 1.728, .200)                 # LEVEL 2: Milo's berth in the wall (studies/bunk-recess): middle, width, foot, top, its upper corners

TOE = .95                                                # half the width of the room for the feet under it

def berth_hole(k=0.):
    """What the berth's frame and its drawers cover: square at the foot, round above, 1 cm inside the edge of the frame."""
    x, w, y0, y1, c = BERTH
    a = [math.radians(90 * i / 8) for i in range(9)]
    right = [(x + w / 2 - c + c * math.cos(t), y1 - c + c * math.sin(t)) for t in a]
    return [(x - w / 2, y0), (x + w / 2, y0), *right, *[(2 * x - px, py) for px, py in right[::-1]]]


def rooms3(b):
    """LEVEL 3: life support, galley, gym, cargo. The green kick paint of the stairs runs on through."""
    y, top, d = 0., TOP[0], tower.DADO
    m = up(y)
    backing(b, -END, END, y, top, [GAP, SHAFT, (*CHASE, 0, top), (OPEN[0], OPEN[1], 0, OPEN[2])])
    for x0, x1 in ((-END, -8.40), (-8.40, -5.02), (-5.02, GATE[0])):
        main(b, x0, x1, y, 'wall', dado=d)
    around_gate(b, y, 'wall', SPLIT)
    for x0, x1 in ((LADDER, 1.34), (1.34, 3.62), (3.62, CHASE[0]), (OPEN[1] + .17, END)):
        main(b, x0, x1, y, 'wall', dado=d)
    # Over and beside the supply hatch.
    panel(b, m, [(CHASE[1] + .006, .004), (OPEN[0], .004), (OPEN[0], OPEN[2]), (OPEN[1], OPEN[2]), (OPEN[1], .004), (OPEN[1] + .164, .004), (OPEN[1] + .164, SPLIT), (CHASE[1] + .006, SPLIT)], 0, -.041, 'wall', corner=0, edge=.006, cell=.24, rim=.3)
    # The recess of the coolant risers, open from floor to ceiling.
    panel(b, up(y, NICHE), span_of(CHASE[0] - .02, CHASE[1] + .02, .0, top), 0, -.03, 'opsdark', corner=0, edge=.004, cell=.22, rim=0, dirt=.12)
    for x, s in ((CHASE[0], 1), (CHASE[1], -1)):
        q = frame((x, y, (WALL + NICHE) / 2), (0, 0, -s), (s, 0, 0))
        panel(b, q, span_of(-.143, .143, 0, top), .004, -.012, 'frame', corner=0, edge=.003, cell=.30, wear=.1, rim=.4)
    kick(b, [(-END, GATE[0]), (LADDER, CHASE[0]), (OPEN[1] + .17, END)], y)
    upper(b, [(-END, -9.6), (-9.6, -6.1), (-6.1, GATE[0]), (LADDER, 2.2), (2.2, 4.9), (4.9, CHASE[0]), (CHASE[1], 10.4), (10.4, END)], y, top)
    panel(b, m, span_of(GATE[0] + .006, GATE[1] - .006, SPLIT + .1, top), 0, -.041, 'band', corner=.02, edge=.006, cell=.42, rim=.22)
    duct(b, 1.36, CHASE[0] - .1, y)
    duct(b, CHASE[1] + .06, END - .1, y)
    duct(b, -END + .15, GATE[0] - .02, y)
    hatch(b, m @ move(3.32, .60, 0), .30, .52, 'sage')
    louvre(b, m @ move(11.15, .40, 0), .66, .20)
    outlet(b, m @ move(1.58, .37, 0))
    outlet(b, m @ move(-3.62, 1.20, 0))
    conduit(b, y, 1.58, .41, 2.60)
    conduit(b, y, -3.62, 1.245, 2.60)
    conduit(b, y, 10.75, 2.34, 2.60)
    conduit(b, y, 7.47, 1.87, 3.0, NICHE)
    for x in (-END + .01, 3.12, END - .02):              # (the plants stand where the one at -6.24 would)
        rib(b, x, y, top, -.83)
    rib(b, -3.10, y, top, -1.02)
    rib(b, 7.10, y, top, -1.02)


def rooms2(b):
    """LEVEL 2: cream throughout. Shower and toilet doors, between them a recess for switchboard and case, the bunk in its own."""
    y, top = DECK, TOP[1]
    m = up(y)
    backing(b, -END, END, y, top, [GAP, SHAFT, *[(x0, x1, 0, SPLIT - .02) for x0, x1 in BATHS], KIT, (BERTH[0] - BERTH[1] / 2 - .05, BERTH[0] + BERTH[1] / 2 + .05, 0, 1.80)])
    for s in (-1, 1):                                    # behind the joint over the kick strip, beside its feet
        b.add(box(.080, .20, .008, .001), 'pit', move(BERTH[0] + s * (BERTH[1] / 2 + .025), y + .16, WALL - .044))
    main(b, -END, BATHS[0][0], y, 'wall')
    q = niche(b, *KIT, y, 'opsdark')
    main(b, BATHS[0][1], BATHS[1][0], y, 'wall', holes=[q])
    main(b, BATHS[1][1], GATE[0], y, 'wall', holes=[berth_hole()])
    around_gate(b, y, 'wall', SPLIT)
    for x0, x1 in ((LADDER, 1.30), (1.30, 3.12), (3.12, 5.24), (5.24, 7.14), (7.14, 9.24), (9.24, END)):
        main(b, x0, x1, y, 'wall')
    kick(b, [(-END, BATHS[0][0]), (BATHS[0][1], BATHS[1][0]), (BATHS[1][1], BERTH[0] - TOE), (BERTH[0] + TOE, GATE[0]), (LADDER, END)], y)
    upper(b, [(-END, -10.1), (-10.1, -7.05), (-7.05, GATE[0]), (LADDER, 2.9), (2.9, 6.3), (6.3, 9.9), (9.9, END)], y, top)
    panel(b, m, span_of(GATE[0] + .006, GATE[1] - .006, SPLIT + .1, top), 0, -.041, 'band', corner=.02, edge=.006, cell=.42, rim=.22)
    duct(b, -END + .15, GATE[0] - .02, y)
    duct(b, 1.36, END - .1, y)
    hatch(b, m @ move(-11.42, .58, 0), .36, .46, 'wall')
    outlet(b, m @ move(8.96, 1.24, 0))
    conduit(b, y, 8.96, 1.285, 2.60)
    for x in (-8.80, -8.68, -8.36):                       # the switchboard's feeds, up through the recess
        conduit(b, y, x, 2.19, 2.42, NICHE)
    conduit(b, y, -5.885, 1.70, 2.60)                    # the switches between the toilet door and the berth
    conduit(b, y, -5.36, 1.738, 2.60)                     # power for the berth
    for x0, x1 in BATHS:
        casing(b, x0, x1, y)
    for x in (-END + .01, 3.12, END - .02):
        rib(b, x, y, top, -.83)
    rib(b, -6.24, y, top, -.83, deep=1.40)               # clear of the toilet's door frame
    rib(b, -3.10, y, top, -1.02)


def rooms1(b):
    """LEVEL 1: the bridge, the sick bay, the suits. Dark plates, so that the screens lead."""
    y, top = 2 * DECK, TOP[2]
    m = up(y)
    backing(b, -END, 12.96, y, top, [GAP, SHAFT])
    for x0, x1 in ((-END, -10.98), (-10.98, -7.62), (-7.62, -5.40), (-5.40, GATE[0])):
        main(b, x0, x1, y, 'ops')
    around_gate(b, y, 'ops', SPLIT)
    for x0, x1 in ((LADDER, 1.56), (1.56, 4.30), (4.30, 7.13), (7.13, 9.20), (9.20, 12.96)):
        main(b, x0, x1, y, 'ops')
    kick(b, [(-END, GATE[0]), (LADDER, 12.96)], y)
    upper(b, [(-END, -9.2), (-9.2, -6.0), (-6.0, GATE[0]), (LADDER, 2.6), (2.6, 5.2), (5.2, 7.13), (7.13, 10.6), (10.6, 12.96)], y, top, 'ops')
    panel(b, m, span_of(GATE[0] + .006, GATE[1] - .006, SPLIT + .1, top), 0, -.041, 'ops', corner=.02, edge=.006, cell=.42, rim=.22)
    duct(b, -END + .15, GATE[0] - .02, y)
    duct(b, 1.36, 7.0, y)
    for x in (-12.10, -11.94):
        conduit(b, y, x, 2.25, 2.60)
    conduit(b, y, -5.74, 1.97, 2.06)
    conduit(b, y, -5.60, 2.40, 2.60)
    conduit(b, y, -3.63, 2.19, 2.60)
    conduit(b, y, 1.10, 2.42, 2.90)
    hatch(b, m @ move(-3.86, .62, 0), .34, .46, 'ops')
    for x in (-END + .01, -6.24, 3.12):
        rib(b, x, y, top, -.83)
    rib(b, -3.10, y, top, -1.02)


# --------------------------------------------------------------------- floor
def grating(b, x, z, w, d, y, across=True):
    """Lift-out grating let into the deck: a rolled rim, bearing bars, a dark tray with the dirt of a year in it. Returns its hole."""
    m = flat(y) @ move(x, -z, 0)
    e = .022
    b.add(plate(rect(w, d, .012), .030, .003, holes=[rect(w - 2 * e, d - 2 * e, .006)], closed=True), 'treadplate', m @ move(0, 0, -.0305), wear=.45)
    b.add(box(w - .01, d - .01, .006, .001), 'pit', m @ move(0, 0, -.078), dirt=.2)
    for s in (-1, 1):                                     # walls of the pit
        b.add(box(w, .006, .050, .001), 'pit', m @ move(0, s * (d / 2 - .004), -.077))
        b.add(box(.006, d, .050, .001), 'pit', m @ move(s * (w / 2 - .004), 0, -.077))
    a, c = (w, d) if across else (d, w)
    q = m if across else m @ turn('z', 90)
    n = max(2, round((a - 2 * e) / .036))
    for i in range(1, n):
        b.add(bar(.0055, c - 2 * e + .004, .026), 'grip', q @ move(-a / 2 + e + (a - 2 * e) * i / n, 0, -.0275), wear=.2)
    k = max(1, round((c - 2 * e) / .13))
    for i in range(1, k):
        b.add(bar(a - 2 * e + .004, .006, .010), 'grip', q @ move(0, -c / 2 + e + (c - 2 * e) * i / k, -.0135), wear=.2)
    for sx in (-1, 1):                                    # finger slots of a plate that is lifted out
        b.add(box(.040, .014, .002, .0005), 'black', q @ move(sx * (a / 2 - .075), c / 2 - e / 2 - .001, -.0018))
    return rect(w + .004, d + .004, .012, (x, -z))


def deck(b, y, rows, gratings, grips=(), lifts=()):
    """Plates over the slab, the joints of one row never in line with the next. rows: (z0, z1, stops, finish)."""
    m, g = flat(y), .005
    pits = [(x, z, grating(b, x, z, w, d, y, *more)) for x, z, w, d, *more in gratings]
    for z0, z1, stops, finish in rows:
        for x0, x1 in zip(stops, stops[1:]):
            if x1 - x0 < .02:
                continue
            holes = [q for x, z, q in pits if x0 < x < x1 and z0 < z < z1]
            for x, z in lifts:
                if x0 < x < x1 and z0 < z < z1:
                    holes.append(rect(.105, .046, .014, (x, -z)))
                    b.add(box(.12, .06, .004, .001), 'pit', m @ move(x, -z, -.022))
                    b.add(tube([(x - .034, y - .012, z + .008), (x - .034, y - .006, z - .010), (x + .034, y - .006, z - .010), (x + .034, y - .012, z + .008)], .0042, 6, radius=.012, steps=3), 'steel')
            panel(b, m, span_of(x0 + g, x1 - g, -z1 + g, -z0 - g), 0, -.087, finish, holes, corner=.014, edge=.005, cell=.23, rim=.36)
    for x, z, n, run in grips:                            # worn anti-slip bars where a step begins
        for i in range(n):
            strip(b, frame((x + (i - (n - 1) / 2) * .105, y, z), (0, 0, 1), (0, 1, 0)), run, .062, .0024, 'grip', 'tread', 8, lambda t: .10 + .4 * math.exp(-((t - .5) / .25) ** 2), dirt=.08)


def under(b, y):
    """Dark sheet under the joints, as far as the ladder's shaft."""
    m = flat(y)
    for s in (-1, 1):
        b.add(box(12.32, FRONT - BACK, .006, .001), 'pit', m @ move(s * 6.73, -(FRONT + BACK) / 2, -.034 - .055))
        b.add(box(12.32, .02, .058, .001), 'pit', m @ move(s * 6.73, -FRONT + .012, -.087))
    b.add(box(1.14, FRONT - WELL, .006, .001), 'pit', m @ move(0, -(FRONT + WELL) / 2, -.089))


def boots(p):
    """Bare metal along the lane the crew walk, and in front of the ladder and the gate."""
    x, z = p[:, 0], p[:, 2]
    lane = .17 * np.exp(-((z - .80 - .10 * np.sin(x * 1.3)) / .34) ** 2) * (.72 + .28 * np.sin(x * 2.1 + 1.7) * np.sin(x * .63))
    door = .15 * np.exp(-((x + 1.88) / .62) ** 2 - ((z + .35) / .62) ** 2) + .16 * np.exp(-(x / .60) ** 2 - ((z + 1.05) / .50) ** 2)
    return np.maximum(lane + door - .02, 0)


def grime(p):
    x, z = p[:, 0], p[:, 2]
    return .10 * np.exp(-(z - BACK) / .45) + .05 * (np.sin(x * 1.9 + z * 2.3) * np.sin(x * .7 - z * 1.7) + .3).clip(0) + .10 * np.exp(-(FRONT - z) / .10)


ENDX = 12.875
MIDDLE = 2.42                                            # the painted LEVEL sign stays on one plate either side
# Straight before the ladder, plate by plate up to its shaft.
LANDING = [(a, c, [-.565, .565], 'floor') for a, c in ((WELL, -1.02), (-1.02, -.17), (-.17, FRONT))]
FLOORS = {
    'floor3': (0, [
        (BACK, .372, [-ENDX, -11.76, -8.20, -5.04, -2.92, -.565], 'floor'), (BACK, .372, [.565, 2.74, 4.42, 7.02, 10.24, ENDX], 'floor'),
        (.372, 1.660, [-ENDX, -10.30, -7.10, -4.30, -MIDDLE], 'floor'), (1.660, FRONT, [-ENDX, -11.10, -9.20, -5.60, -MIDDLE], 'floor'),
        (.372, FRONT, [-MIDDLE, -.565], 'floor'), *LANDING, (.372, FRONT, [.565, MIDDLE], 'floor'),
        (.372, 1.660, [MIDDLE, 4.72, 6.96, 10.30, ENDX], 'floor'), (1.660, FRONT, [MIDDLE, 3.70, 7.90, 11.05, ENDX], 'floor')],
        [(-10.05, .10, 2.30, .17), (-6.62, .10, 1.70, .17), (5.70, 1.02, 1.50, .66, False), (9.05, 2.10, 1.50, .46)], [(-12.56, 1.60, 4, 1.24), (12.56, 1.60, 4, 1.24)], [(-3.40, 1.02), (11.60, 1.02), (-7.9, 2.10)]),
    'floor2': (1, [
        (BACK, .372, [-ENDX, -11.12, -8.96, -5.90, -3.20, -.565], 'floor'), (BACK, .372, [.565, 3.02, 5.10, 8.60, ENDX], 'floor'),
        (.372, 1.660, [-ENDX, -9.50, -6.70, -4.62, -MIDDLE], 'floor'), (1.660, FRONT, [-ENDX, -10.90, -7.40, -MIDDLE], 'floor'),
        (.372, FRONT, [-MIDDLE, -.565], 'floor'), *LANDING, (.372, FRONT, [.565, MIDDLE], 'floor'),
        (.372, 1.660, [MIDDLE, 5.60, 9.20, ENDX], 'floor'), (1.660, FRONT, [MIDDLE, 4.40, 7.70, 10.70, ENDX], 'floor')],
        [(-10.12, -1.05, 1.30, .15), (-7.04, -1.05, 1.30, .15), (-8.90, 2.10, 1.50, .46), (11.0, .10, 1.50, .15)], [(-12.56, 1.60, 4, 1.24), (12.56, 1.60, 4, 1.24)], [(-5.65, 1.02), (7.4, 1.02), (6.0, 2.10)]),
    'floor1': (2, [
        (BACK, .372, [-ENDX, -10.86, -7.55, -5.44, -3.05, -.565], 'floor'), (BACK, .372, [.565, 2.30, 5.30, 7.14, 10.30, ENDX], 'floor'),
        (.372, 1.660, [-ENDX, -11.20, -7.90, -4.90, -MIDDLE], 'floor'), (1.660, FRONT, [-ENDX, -9.70, -6.10, -MIDDLE], 'floor'),
        (.372, FRONT, [-MIDDLE, -.565], 'floor'), *LANDING, (.372, FRONT, [.565, MIDDLE], 'floor'),
        (.372, 1.660, [MIDDLE, 4.10, 7.14, 9.00, ENDX], 'floor'), (1.660, FRONT, [MIDDLE, 5.50, 7.14, 11.30, ENDX], 'floor')],
        [(-4.40, -.62, 1.20, .26), (-7.90 + .02 - .9, 2.10, 1.50, .46), (10.85, .98, 1.90, .70, False)], [(-12.56, 1.60, 4, 1.24)], [(-6.4, 1.02), (5.4, 1.02), (3.6, 2.10)]),
}


def bodies():
    out = []
    for name, build in (('wall3', rooms3), ('wall2', rooms2), ('wall1', rooms1)):
        b = Body(name, FINE, 71 + len(out))
        build(b)
        base = {'wall3': 0, 'wall2': DECK, 'wall1': 2 * DECK}[name]
        hand = lambda p, y=base: .04 * np.exp(-((p[:, 1] - y - 1.12) / .30) ** 2) * (np.sin(p[:, 0] * 2.7) * .5 + .5) + .06 * np.exp(-(p[:, 1] - y) / .14)
        run = lambda p, y=base: .07 * np.exp(-(p[:, 1] - y) / .30) + .03 * np.exp(-(y + SPLIT - p[:, 1]).clip(0) / .25) + .03 * (np.sin(p[:, 0] * 1.7 + 2) * np.sin(p[:, 0] * .61)).clip(0)
        mark(b, 0, hand, run)
        out.append(b)
    for name, (storey, rows, gratings, grips, lifts) in FLOORS.items():
        b = Body(name, FINE, 81 + len(out))
        y = storey * DECK
        deck(b, y, rows, gratings, grips, lifts)
        under(b, y)
        mark(b, 0, boots, grime)
        out.append(b)
    return out


def company(work):
    """What stands in the rooms, as the game builds it (blockers.mjs): it shades wall and floor, and is not written out."""
    path = os.path.join(work, 'blockers.f32')
    if not os.path.exists(path):
        return []
    p = np.fromfile(path, np.float32).reshape(-1, 3).astype(float)
    b = Body('furniture', FINE, 1)
    b.points, b.count = [p], len(p)
    b.faces = [tuple(f) for f in np.arange(len(p)).reshape(-1, 3).tolist()]
    return [b]


def scene(named):
    if 'furniture' not in named:
        return [(n, []) for n in named]
    own = [n for n in named if n != 'furniture']
    return [(n, [(o, np.eye(4)) for o in ['furniture', *own] if o != n]) for n in own]


def standins():
    """For the check only: the hull and the slabs that carry all this."""
    b = Body('hull', FINE, 9)
    for k in range(3):
        b.add(box(26.6, .24, 4.40, .004, base=True), 'girder', move(0, k * DECK - .09 - .12, .37))
        b.add(box(26.6, 3.39, .30, .004, base=True), 'girder', move(0, k * DECK + 1.69, -2.055))
    b.add(box(26.6, 3.38, .20, .004, base=True), 'girder', move(0, 8.46, -1.754))
    b.add(box(26.6, 2.50, .30, .004, base=True), 'girder', move(0, 1.30, -1.803))
    return b
