"""The last room before open space: wall, floor, ceiling and fittings of the EVA ready room, and the heavy door in its end wall.

Metres, x along the ship, y up from the room's own floor, the viewer at +z. The eight-sided section, the window, the bench,
the stand pad and the door keep the measures of src/obs/eva-ready-room.js: people and the door's own motion rely on them.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
for place in ('rooms', 'cabin-shell', 'deck-frame', 'stair-tower'):
    sys.path.insert(0, os.path.join(HERE, f'../../{place}/build'))
import shop
import tower
import dress
import shell
import frame as deckframe
import rooms
import joinery
from kit import A, along, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, flange, gauge, loft, panel, strip
from tower import rivets, span
shop.kit.FINISH.update(
    lockgrey=(0x5f645c, 0, .62, .22, .07), casting=(0x8f8a78, .05, .58, .40, .14), leafpaint=(0x6d7466, .05, .54, .42, .12), leafdark=(0x4b524a, .05, .56, .34, .12),
    tankpaint=(0x9d9a8c, 0, .50, .22, .10), seatpad=(0x552820, 0, .60, 0, .08), seatseam=(0x2c1511, 0, .70, 0, .04), dusty=(0x4a453b, .40, .62, .20, .22))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

REACH = .9
OPS = 6.784                                              # LEVEL 1
LEFT, RIGHT, MID = 13.185, 17.50, (13.185 + 17.50) / 2
WALL, FRONT, LANE = -1.62, 2.55, .70                     # rear wall, edge of the deck, middle of the two doors
TOE, KNEE, SHOULDER, LINER = .62, .74, 2.40, 3.16
WINDOW = (2.30, 1.30, .36, 1.57)                         # width, height, corner, middle above the floor
PAD = .72
SEAT = MID - .25                                        # middle of the bench: the open door reaches as far as x = 16.06
DOOR = (17.545, 1.33)                                    # the outer hatch: x of its frame, middle above the floor
FACE = .045                                              # in the door's own frame: inner face of the end wall
OUT = FACE - .475                                        # and the skin of the ship
RIBS = ((13.268, 13.398), (17.360, 17.490))

REAR = frame((0, 0, WALL), (1, 0, 0), (0, 0, 1))
_low, _up = math.hypot(TOE, KNEE - .02), math.hypot(TOE, LINER - SHOULDER)
LOW = frame((0, .02, WALL + TOE), (1, 0, 0), (0, TOE / _low, (KNEE - .02) / _low))              # y runs up the slope
HIGH = frame((0, SHOULDER, WALL), (1, 0, 0), (0, -TOE / _up, (LINER - SHOULDER) / _up))
END = frame((RIGHT, 0, 0), (0, 0, 1), (-1, 0, 0))                                              # x is the cabin's z
DECK_ = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))                                                 # y runs away from the viewer
LID = frame((0, LINER, 0), (1, 0, 0), (0, -1, 0))                                              # y is the cabin's z
HATCH = frame((DOOR[0], DOOR[1], LANE), (0, 0, 1), (-1, 0, 0))
box_of = lambda x0, x1, y0, y1, c=0.: rect(x1 - x0, y1 - y0, c, ((x0 + x1) / 2, (y0 + y1) / 2))
spot = lambda m, *p: (m @ np.r_[p, 1.])[:3]


class At:
    """A body seen from a frame of its own: everything added lands there."""

    def __init__(self, body, m):
        self.body, self.m, self.rng = body, m, body.rng

    def add(self, shape, finish='steel', at=None, *more, **kw):
        self.body.add(shape, finish, self.m if at is None else self.m @ at, *more, **kw)
        return self


def octagon(w, h, cut, at=(0, 0)):
    return rect(w, h, cut, at)


def grown(size, by):
    """The same eight sides, `by` further out."""
    w, h, cut = size
    return w + 2 * by, h + 2 * by, cut + by * (2 - math.sqrt(2))


def ring(b, m, size, inner, outer, z0, z1, finish, c=.008, at=(0, 0), **more):
    b.add(plate(octagon(*grown(size, outer), at), z1 - z0, c, [octagon(*grown(size, inner), at)], closed=True), finish, m @ move(0, 0, z0), **more)


def around(size, by, step):
    """Places evenly along the eight sides."""
    p, out = octagon(*grown(size, by)), []
    for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):
        n = max(1, round(math.hypot(x1 - x0, y1 - y0) / step))
        out += [(x0 + (x1 - x0) * (k + .5) / n, y0 + (y1 - y0) * (k + .5) / n) for k in range(n)]
    return out


# ------------------------------------------------------------------- the lining
def floor(b):
    b.add(box(RIGHT - LEFT - .01, .004, FRONT + 1.25, .001, base=True), 'pit', move(MID, -.0335, (FRONT - 1.25) / 2 - .004))
    a, c = MID - PAD - .13, MID + PAD + .13
    z0, z1 = LANE - PAD - .13, LANE + PAD + .13
    lay = lambda x0, x1, za, zb, holes=(), **more: panel(b, DECK_, box_of(x0 + .003, x1 - .003, -zb + .003, -za - .003), 0, -.034, 'floor', holes, corner=.010, edge=.003, cell=.24, rim=.30, dirt=.04, **more)
    for x0, x1 in ((LEFT, a), (a, c), (c, RIGHT)):
        lay(x0, x1, -1.24, z0, wear=.04)
    lay(LEFT, a, z0, z1, wear=.16)
    lay(a, c, z0, z1, [octagon(*grown((2 * PAD, 2 * PAD, PAD * .586), .004), (MID, -LANE))], wear=.14)
    lay(c, RIGHT, z0, z1, wear=.18)
    lay(LEFT, 15.02, z1, FRONT - .004, wear=.06)
    lay(15.02, RIGHT, z1, FRONT - .004, wear=.08)
    for x in (LEFT + .09, a - .06, a + .06, c - .06, c + .06, RIGHT - .16):
        for z in (z0 - .055, z0 + .055, z1 - .055, z1 + .055):
            b.add(lathe([(0, 0), (0, .014), (.0012, .0135), (.0012, 0)], 10), 'steel', DECK_ @ move(x, -z, 0) @ UP)
    # Where the crew stands to be brushed down: a grille over the dust trap, inside a painted ring.
    m = DECK_ @ move(MID, -LANE, 0)
    size = (2 * PAD, 2 * PAD, PAD * .586)
    b.add(plate(octagon(*size), .030, .002, [octagon(*grown(size, -.070))], closed=True), 'line', m @ move(0, 0, -.0290), wear=.22, dirt=.06)
    inside = PAD - .070
    half = lambda t: min(inside, inside * math.sqrt(2) - abs(t))
    n = 34
    for k in range(n):
        t = (k + .5) / n * 2 * inside - inside
        b.add(shell.bar(2 * half(t) + .012, .0095, .0275), 'grip', m @ move(0, t, -.0285), tint=.8, dirt=.10)
    for t in np.linspace(-inside, inside, 9)[1:-1]:
        b.add(shell.bar(.010, 2 * half(t) + .010, .0215), 'girder', m @ move(t, 0, -.0290))
    # Hazard strip a stride before the door.
    q = frame((RIGHT - .30, 0, LANE), (0, 0, 1), (0, 1, 0))
    strip(b, q, 1.56, .15, .0022, 'rail', 'hazard', 14, lambda t: .18 + .45 * math.exp(-((t - .5) / .22) ** 2), dirt=.10)


def bolted(b, m, corners_, r=.009):
    for x, y in corners_:
        b.add(lathe([(-.002, r * 1.9), (.004, r * 1.8), (.006, r * 1.1), (.009, 0)], 9), 'steel', m @ move(x, y, 0) @ UP)


def lining(b):
    g = .005
    skin = lambda m, q, finish='wall', holes=(), **more: panel(b, m, q, 0, -.036, finish, holes, corner=.022, edge=.006, cell=.20, rim=.28, **more)
    x0, x1 = LEFT + .010, RIGHT - .006
    w, h, cut, mid = WINDOW
    # Dark sheets behind every joint.
    for m, low, high in ((LOW, 0, _low), (HIGH, 0, _up)):
        b.add(box(x1 - x0, high - low, .006, .001, base=True), 'pit', m @ move((x0 + x1) / 2, (low + high) / 2, -.037))
    b.add(plate(box_of(x0 + .003, x1 - .003, KNEE - .02, SHOULDER + .02), .006, .001, [octagon(*grown((w, h, cut), .03), (MID, mid))], closed=True), 'pit', REAR @ move(0, 0, -.039))
    b.add(box(x1 - x0, FRONT - WALL - TOE - .04, .006, .001, base=True), 'pit', LID @ move((x0 + x1) / 2, (FRONT + WALL + TOE - .06) / 2, -.037))
    # Lower slope: cream plates over a scuffed kick strip.
    for a, c in ((x0, 14.22), (14.22, 16.46), (16.46, x1)):
        skin(LOW, box_of(a + g, c - g, .118, _low - .004), wear=.03, dirt=.02)
        panel(b, LOW, box_of(a + .003, c - .003, .004, .112), .010, -.036, 'kickplate', corner=0, edge=.006, cell=.30, wear=.10, rim=.4, dirt=.06)
        bolted(b, LOW, [(a + .045, .165), (c - .045, .165), (a + .045, _low - .05), (c - .045, _low - .05)])
    # Rear wall: dark plates, so that the window leads.
    a, c = MID - w / 2 - .19, MID + w / 2 + .19
    skin(REAR, box_of(x0, a - g, KNEE + .006, SHOULDER - .006), 'lockgrey')
    skin(REAR, box_of(a + g, c - g, KNEE + .006, SHOULDER - .006), 'lockgrey', [octagon(*grown((w, h, cut), .05), (MID, mid))])
    skin(REAR, box_of(c + g, x1, KNEE + .006, SHOULDER - .006), 'lockgrey')
    for y, d in ((KNEE, .30), (SHOULDER, -.30)):
        span(b, (x0, y, WALL + .004), (x1, y, WALL + .004), [(-.022, -.020), (.022, -.020), (.022, .020), (-.022, .020)], 'frame', up=(0, 1, d), step=.4, wear=.22)
    # Upper slope.
    for a, c in ((x0, 15.02), (15.02, 15.665), (15.665, x1)):
        skin(HIGH, box_of(a + g, c - g, .006, _up - .010))
        bolted(b, HIGH, [(a + .045, .05), (c - .045, .05), (a + .045, _up - .05), (c - .045, _up - .05)])
    # Ceiling between two beams, an air grille in the middle plate.
    for a, c in ((x0, 14.62), (14.62, 16.06), (16.06, x1)):
        q = [rect(.80, .32, .03, ((a + c) / 2, 1.62))] if a == 14.62 else []
        panel(b, LID, box_of(a + .010, c - .010, WALL + TOE + .012, 2.44), 0, -.036, 'ceil', q, corner=.02, edge=.007, cell=.34, wear=.02, rim=.30, dirt=.03)
        if q:
            deckframe.louvre(b, LID @ move((a + c) / 2, 1.62, -.003), .78, .30, 7)
        bolted(b, LID, [(a + .06, WALL + TOE + .08), (c - .06, WALL + TOE + .08), (a + .06, 2.37), (c - .06, 2.37)])
    for x in (14.62, 16.06):
        span(b, (x, LINER - .034, WALL + TOE + .02), (x, LINER - .034, 2.45), [(-.050, -.036), (.050, -.036), (.050, -.026), (.007, -.026), (.007, .038), (-.007, .038), (-.007, -.026), (-.050, -.026)], 'girder', step=.45, wear=.16)
    for x in (14.02, 16.70):
        deckframe.lamphouse(b, x, LINER - 2.876, 0)


def sectionline(by):
    """Eight-sided section, `by` metres inside the lining: (depth behind z = 0, height)."""
    p = [(-WALL - TOE - .02, -.03), (-WALL, KNEE - .02), (-WALL, SHOULDER + .02), (-WALL - TOE, LINER + .02), (-2.47, LINER + .02)]
    lines = []
    for (x0, y0), (x1, y1) in zip(p, p[1:]):
        d = np.array([x1 - x0, y1 - y0]) / math.hypot(x1 - x0, y1 - y0)
        lines.append((np.array([x0, y0]) + np.array([-d[1], d[0]]) * by, d))
    meet = lambda s, t: s[0] + s[1] * (np.cross(t[0] - s[0], t[1]) / np.cross(s[1], t[1]))
    ground, front = (np.array([0., -.03]), np.array([1., 0.])), (np.array([-2.47, 0.]), np.array([0., 1.]))
    return [tuple(meet(lines[0], ground)), *[tuple(meet(s, t)) for s, t in zip(lines, lines[1:])], tuple(meet(lines[-1], front))]


def rib(b, x0, x1, s):
    """Cast hoop that takes the load round a door: a thick web, a flange towards the room, bolted splices at its bends. s: the side the room is on."""
    np.seterr(all='ignore')
    q = frame((x0, 0, 0), (0, 0, -1), (1, 0, 0))
    outer, inner, lip = sectionline(-.004), sectionline(.105), sectionline(.135)
    t = x1 - x0
    b.add(plate([*outer, *inner[::-1]], t, .010, closed=True), 'casting', q, wear=.10, dirt=.04)
    b.add(plate([*sectionline(.090), *lip[::-1]], t * .52, .008, closed=True), 'casting', q @ move(0, 0, t * .24), wear=.30)
    # Bolts down the room side of the web, splice plates across the bends.
    side_ = q @ move(0, 0, t) if s > 0 else q @ np.diag([1., 1, -1, 1])
    path = sectionline(.045)
    for k, (p, r) in enumerate(zip(path, path[1:])):
        p, r = np.array(p), np.array(r)
        n = max(2, round(np.linalg.norm(r - p) / .24))
        for i in range(n):
            c = p + (r - p) * (i + .5) / n
            b.add(nut(.0125, .010), 'steel', side_ @ move(c[0], c[1], 0) @ turn('z', i * 23 + k * 11))
    for k in (1, 2, 3):
        c, u, v = np.array(lip[k]), np.array(lip[k - 1]), np.array(lip[k + 1])
        for to in (u, v):
            d = (to - c) / np.linalg.norm(to - c)
            m = q @ frame((*(c + d * .105), t / 2), (*d, 0), (*(np.array([-d[1], d[0]]) if np.array([-d[1], d[0]]) @ (np.array([0., 1.4]) - c) > 0 else np.array([d[1], -d[0]])), 0))
            b.add(plate(rect(.135, .115, .018), .012, .004, closed=True), 'frame', m @ move(0, 0, -.002), wear=.25)
            for sx in (-.042, .042):
                for sy in (-.034, .034):
                    b.add(nut(.0105, .008), 'steel', m @ move(sx, sy, .010) @ turn('z', sx * 900))


def endwall(b):
    """The bulkhead the door stands in, and the cut edge of the ship beside it."""
    size = (1.56, 2.42, .30)
    hole = octagon(*grown(size, -.09), (LANE, DOOR[1]))
    rear = [(WALL + TOE, .004), (1.74, .004), (1.74, LINER), (WALL + TOE, LINER), (WALL, SHOULDER), (WALL, KNEE)]
    panel(b, END, rear, 0, -.026, 'wall', [hole], corner=.012, edge=.006, cell=.20, wear=.02, rim=.3, dirt=.02)
    panel(b, END, box_of(1.752, 2.50, .004, LINER), 0, -.026, 'wall', corner=.012, edge=.006, cell=.20, wear=.03, rim=.3)
    panel(b, END, [(WALL + TOE + .02, .006), (LANE - .84, .006), (LANE - .84, .16), (WALL + TOE - .10, .16)], .010, -.004, 'kickplate', corner=0, edge=.005, cell=.3, wear=.1, rim=.4)
    panel(b, END, box_of(LANE + .84, 2.49, .006, .16), .010, -.004, 'kickplate', corner=0, edge=.005, cell=.3, wear=.1, rim=.4)
    rivets(b, END, [(1.70, y) for y in np.arange(.30, 3.1, .31)] + [(1.79, y) for y in np.arange(.30, 3.1, .31)], .008)
    # The edge towards the viewer: a riveted post on the lining, then the open frame that runs on up from the stair tower.
    m = frame((17.642, 0, 2.518), (1, 0, 0), (0, 0, 1))
    slots = [box_of(-.045, .045, y - .19, y + .19, .03) for y in (.72, 1.70, 2.66)]
    panel(b, m, box_of(-.148, .148, -.02, 3.39), .034, -.004, 'fascia', slots, corner=.012, edge=.009, cell=.24, wear=.12, rim=.6, dirt=.05)
    b.add(box(.12, 2.6, .004, .001, base=True), 'pit', m @ move(0, 1.70, .002))
    rivets(b, m @ move(0, 0, .034), [(s * .122, y) for y in np.arange(.12, 3.35, .205) for s in (-1, 1)], .009)
    tower.edgewall(At(b, np.diag([-1., 1, 1, 1])), -.33, 3.396, skin=False)
    # The same at the other end, over the edge of the sliding door's housing, and what shows beside that housing.
    m = frame((13.128, 0, 2.532), (1, 0, 0), (0, 0, 1))
    panel(b, m, box_of(-.144, .144, -.005, LINER - .02), .020, -.003, 'fascia', corner=.006, edge=.006, cell=.24, wear=.12, rim=.6)
    q = frame((LEFT, 0, 0), (0, 0, -1), (1, 0, 0))
    panel(b, q, [(1.14, .19), (-WALL, KNEE), (-WALL, SHOULDER), (1.14, 2.98)], .008, -.004, 'lockgrey', corner=0, edge=.003, cell=.25)
    b.add(box(.06, .080, 3.46, .004, base=True), 'girder', move(LEFT + .040, LINER - .036, .76))
    # Edge of the ceiling.
    m = frame((0, 0, 2.452), (1, 0, 0), (0, 0, 1))
    stops = [LEFT - .015, 14.62, 16.06, RIGHT - .008]
    for i, (a, c) in enumerate(zip(stops, stops[1:])):
        q = [rect(.20, .055, .02, ((a + c) / 2, 3.27))] if i != 1 else []
        panel(b, m, box_of(a + .036, c - .036, LINER - .010, 3.392), .034, -.010, 'fascia', q, corner=.012, edge=.007, cell=.24, wear=.10, rim=.55, dirt=.05)
        if q:
            b.add(box(.21, .065, .004, .001, base=True), 'pit', m @ move((a + c) / 2, 3.27, .012))
        n = round((c - a) / .18)
        rivets(b, m @ move(0, 0, .034), [(a + .07 + (c - a - .14) * k / n, y) for k in range(n + 1) for y in (LINER + .012, 3.368)], .009)
    for x in stops:
        x = min(max(x, LEFT + .018), RIGHT - .042)
        panel(b, m, box_of(x - .034, x + .034, LINER - .014, 3.394), .042, -.004, 'fascia', corner=.004, edge=.004, cell=.2, wear=.18, rim=.6)
        for y in (3.20, 3.35):
            b.add(nut(.013, .010), 'steel', m @ move(x, y, .042) @ turn('z', x * 90))


# --------------------------------------------------------------------- the window
def window(b):
    w, h, cut, mid = WINDOW
    size, m = (w, h, cut), REAR @ move(MID, mid, 0)
    ring(b, m, size, .0, .155, -.030, .034, 'casting', .012, wear=.12, dirt=.05)
    ring(b, m, size, .0, .062, .030, .066, 'casting', .010, wear=.34)
    for k, (x, y) in enumerate(around(size, .108, .178)):
        b.add(lathe([(0, 0), (0, .023), (.004, .023), (.004, 0)], 12), 'steel', m @ move(x, y, .033) @ UP)
        b.add(nut(.0155, .013), 'steel', m @ move(x, y, .037) @ turn('z', k * 37))
    # The tube through the hull, its two gaskets and the clamp of the inner pane.
    rows = [[(x, y, z) for x, y in octagon(*size)] for z in (-.028, -.080, -.220, -.372)]
    P, F, _ = loft(rows, closed=False)
    b.add((P, [f[::-1] for f in F] if np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ (np.array([0, 0, 0]) - P[F[0][0]]) < 0 else F, None), 'girder', m, dirt=.05)
    ring(b, m, size, -.040, .004, -.125, -.098, 'rubber', .006)
    ring(b, m, size, -.028, .004, -.098, -.082, 'steel', .004, wear=.1)
    for x, y in around(size, -.013, .215):
        b.add(nut(.0075, .006), 'steel', m @ move(x, y, -.082))
    ring(b, m, size, -.045, .004, -.330, -.300, 'rubber', .006)
    # Hold on to it: a bar worn bright under the sill.
    for s in (-1, 1):
        b.add(tube([(s * .66, -h / 2 - .062, .034), (s * .66, -h / 2 - .062, .092), (s * .18, -h / 2 - .062, .092), (s * .18, -h / 2 - .062, .034)], .0125, 9, 'paint', radius=.03, steps=4, caps=False), 'rail', m, wear=.45)


# ---------------------------------------------------------------- gas and pressure
TANKS = ((13.58, 14.80, 1, 'ochre'), (15.88, 17.10, -1, 'teal'))
T_S, T_H, T_R = .415, .205, .152
MAINS = ((.835, .062, .024, 'steel'), (.915, .055, .016, 'rail'))


def tanks(b):
    H = lambda x, s, h: spot(HIGH, x, s, h)
    for x0, x1, way, band in TANKS:
        m, r, n = HIGH @ move(0, T_S, T_H), T_R, (x1 - x0) / 2
        prof = [(-n, 0), (-n, r * .30), (-n + .012, r * .62), (-n + .040, r * .88), (-n + .085, r), (n - .085, r), (n - .040, r * .88), (n - .012, r * .62), (n, r * .30), (n, 0)]
        b.add(lathe(prof, 30, 'paint'), 'tankpaint', m @ move((x0 + x1) / 2, 0, 0), wear=.05, dirt=.04)
        for x in (x0 + .088, (x0 + x1) / 2, x1 - .088):   # welds
            b.add(torus(r + .0005, .0034, 30, 5), 'steel', m @ move(x, 0, 0), tint=.8)
        x = (x0 + x1) / 2 - way * .34
        b.add(lathe([(-.050, r + .0004), (-.050, r + .0016), (.050, r + .0016), (.050, r + .0004)], 30, 'paint'), band, m @ move(x, 0, 0), wear=.10)
        for x in (x0 + .235, x1 - .235):                  # saddle on two feet, a strap with its tension bolt
            b.add(plate([(-.150, 0), (.150, 0), (.128, .070), (.070, .096), (0, .104), (-.070, .096), (-.128, .070)][::1], .055, .006, closed=True), 'girder', HIGH @ move(x - .0275, T_S, 0) @ frame((0, 0, 0), (0, 1, 0), (1, 0, 0)), wear=.14)
            for s in (-1, 1):
                b.add(box(.075, .050, .010, .003), 'girder', HIGH @ move(x, T_S + s * .155, 0), wear=.2)
                b.add(nut(.011, .009), 'steel', HIGH @ move(x, T_S + s * .160, .010))
            b.add(lathe([(-.022, r), (-.022, r + .005), (.022, r + .005), (.022, r)], 30), 'steel', m @ move(x, 0, 0), wear=.1)
            b.add(box(.050, .022, .030, .004, base=True), 'iron', m @ turn('x', -62) @ move(x, r + .013, 0))
            b.add(drum(.060, .0055, .001, 7, start=-.030), 'bright', m @ turn('x', -62) @ move(x, r + .016, 0) @ turn('y', 90))
        # Valve, regulator and gauge at the inner end, and the line up to the main.
        x = x1 if way > 0 else x0
        q = m @ move(x, 0, 0) @ (np.eye(4) if way > 0 else turn('y', 180))
        b.add(lathe([(-.010, .048), (.010, .048), (.016, .030), (.052, .030), (.056, .038), (.098, .038), (.102, .026), (.120, .020), (.120, 0)], 16), 'iron', q)
        joinery.handwheel(b, q @ move(.150, 0, 0) @ turn('y', 90), .052, 'signal')
        b.add(drum(.050, .011, .002, 8), 'copper', q @ move(.077, 0, .030) @ UP)
        gauge(b, q @ move(.077, 0, .078), .036)
        at = x + way * .077
        s, h, *_ = MAINS[0]
        b.add(tube([H(at, T_S + .030, T_H), H(at, .655, T_H), H(at, .655, h), H(at, s, h)], .0125, 9, radius=.045, steps=5, caps=False), 'copper')
        b.add(box(.060, .060, .060, .010, base=True), 'iron', HIGH @ move(at, s, h))
    # Two mains from hoop to hoop, clamped to the slope.
    for s, h, r, finish in MAINS:
        b.add(tube([H(RIBS[0][1] - .02, s, h), H(MID, s, h), H(RIBS[1][0] + .02, s, h)], r, 14, 'metal' if finish == 'steel' else 'paint', caps=False), finish, wear=.10, dirt=.04)
    for x in (13.50, 14.40, 15.18, 15.51, 16.40, 17.26):
        b.add(box(.034, .175, .010, .002), 'girder', HIGH @ move(x, .875, 0), wear=.2)
        for s, h, r, _ in MAINS:
            b.add(box(.026, .030, h, .003), 'girder', HIGH @ move(x, s, 0))
            b.add(torus(r + .003, .0055, 16, 5), 'steel', HIGH @ move(x, s, h))
    for x in (14.95, 15.735):
        flange(b, HIGH @ move(x, MAINS[0][0], MAINS[0][1]), MAINS[0][2], 'iron', 6, .012)
    # Door to the crossover valve between the tanks.
    shell.hatch(b, HIGH @ move((15.02 + 15.665) / 2, .40, 0), .36, .40, 'wall')
    # Right of the tanks: the lamp and heater breakers.
    m = HIGH @ move(17.235, .42, 0)
    b.add(box(.190, .34, .085, .010), 'shell', m, wear=.12)
    b.add(plate(rect(.150, .30, .014), .006, .002, closed=True), 'case', m @ move(0, 0, .084), wear=.08)
    for k in range(4):
        b.add(box(.080, .030, .012, .003), 'bezel', m @ move(0, .095 - k * .060, .089))
        b.add(box(.026, .015, .014, .003), 'key' if k != 1 else 'ochre', m @ move(-.012 if k != 1 else .014, .095 - k * .060, .098))
    for dx in (-.045, .045):
        b.add(tube([spot(m, dx, .165, .040), spot(m, dx, .26, .040), spot(m, dx, .26, .004)], .011, 8, radius=.03, caps=False), 'steel')


PANEL = (13.722, 1.600, .56, .90)                        # equalisation panel: middle, width, height


def equaliser(b):
    """Where the room is let down to vacuum and back: three gauges, two valves, a selector, and somebody's list."""
    x, y, w, h = PANEL
    m = frame((x, y, WALL + .096), (1, 0, 0), (0, 0, 1))
    b.add(box(w - .03, h - .03, .108, .010, base=True), 'hull2', m @ move(0, 0, -.0445), wear=.1)
    panel(b, m, rect(w, h), .012, -.012, 'case', corner=.03, edge=.008, cell=.14, wear=.03, rim=.42)
    joinery.screws(b, m @ move(0, 0, .012), joinery.corners(w, h, .028), .0085)
    f = m @ move(0, 0, .012)
    b.add(plate(rect(.50, .205, .02), .008, .003, closed=True), 'shell', f @ move(0, .295, 0), wear=.12)
    for k, dx in enumerate((-.158, 0, .158)):
        gauge(b, f @ move(dx, .300, .007) @ turn('z', (0, 62, 118)[k]), .064)
    for k, (dx, finish) in enumerate(((-.140, 'signal'), (.140, 'teal'))):
        b.add(lathe([(0, 0), (0, .058), (.006, .058), (.010, .036), (.030, .030), (.030, 0)], 18), 'iron', f @ move(dx, -.045, 0) @ UP)
        joinery.handwheel(b, f @ move(dx, -.045, .062), .078, finish)
    q = f @ move(0, -.265, 0)                             # selector: a stirrup lever over a cast quadrant
    b.add(lathe([(0, 0), (0, .072), (.008, .072), (.012, .062), (.012, 0)], 26), 'steel', q @ UP, wear=.1)
    b.add(plate([(-.020, -.030), (.020, -.030), (.013, .100), (-.013, .100)], .014, .004, closed=True), 'rail', q @ move(0, 0, .012) @ turn('z', -38), wear=.35)
    b.add(lathe([(0, 0), (0, .016), (.034, .019), (.040, .014), (.040, 0)], 14, 'paint'), 'bezel', q @ turn('z', -38) @ move(0, .090, .020) @ UP)
    for dx in (-.190, .190):
        joinery.card(b, f @ move(dx, -.245, 0), .105, .040)
    # From the main down to the panel, from the panel down to the bottles.
    s, top, *_ = MAINS[0]
    a = x - .205
    b.add(tube([spot(HIGH, a, s, top), spot(HIGH, a, .10, .040), (a, SHOULDER - .10, WALL + .048), (a, y + h / 2 - .03, WALL + .048)], .0145, 10, radius=.07, steps=5, caps=False), 'steel')
    b.add(box(.060, .062, .062, .010, base=True), 'iron', HIGH @ move(a, s, top))
    b.add(lathe([(0, .026), (.016, .026), (.020, .020), (.020, .010)], 12), 'iron', frame((a, y + h / 2 - .008, WALL + .048), (0, 1, 0), (0, 0, 1)))
    for k, (bx, r) in enumerate(BOTTLES):
        ex = x + (-.075, .075)[k]
        top_ = spot(LOW, bx, .115 + .655, r + .042)
        b.add(tube([top_, spot(LOW, bx, .85, r + .055), (ex, .93, WALL + .075), (ex, y - h / 2 + .03, WALL + .050)], .0115, 9, 'cable', radius=.10, steps=6, caps=False), 'rubber', tint=1.5)
        b.add(lathe([(-.022, .017), (.012, .017), (.012, 0)], 8), 'copper', frame((ex, y - h / 2 + .002, WALL + .052), (0, 1, 0), (0, 0, 1)))


BOTTLES = ((13.560, .092), (13.835, .092))


def bottles(b):
    for k, (x, r) in enumerate(BOTTLES):
        dress.bottle(b, LOW @ move(x, .130, r + .042) @ turn('y', 25 - 60 * k), .66, r, ('ochre', 'oxblood')[k])
        for s in (.255, .540):
            b.add(torus(r + .005, .0065, 24, 6), 'steel', LOW @ move(x, s, r + .042) @ turn('z', 90), wear=.1)
            b.add(box(.130, .040, .050, .005), 'girder', LOW @ move(x, s, 0), wear=.12)
            b.add(box(.030, .026, .034, .004, base=True), 'iron', LOW @ move(x + r * .72, s, r + .042 + r * .76))
    b.add(box(.60, .030, .230, .005), 'girder', LOW @ move((BOTTLES[0][0] + BOTTLES[1][0]) / 2, .118, -.004), wear=.35)


# --------------------------------------------------------------------- the crew's
def bench(b):
    """Four pads on a tube frame: wide enough for a suited pair, worn where they slide off."""
    w, front, back, top = 2.02, WALL + .705, WALL + .335, .432
    for z in (front, back):
        b.add(tube([(SEAT - w / 2, top, z), (SEAT, top, z), (SEAT + w / 2, top, z)], .0175, 12, 'paint'), 'leafdark', wear=.25)
    for x in np.linspace(-w / 2 + .10, w / 2 - .10, 4):
        x = SEAT + x
        b.add(tube([(x, top, front), (x, top, back), (x, top, spot(LOW, x, .60, 0)[2] - .03)], .0135, 9, 'paint', caps=False), 'leafdark')
        m = LOW @ move(x, .585, 0)
        b.add(plate(rect(.110, .130, .016), .010, .003, closed=True), 'girder', m, wear=.2)
        bolted(b, m @ move(0, 0, .010), [(-.036, -.045), (.036, -.045), (-.036, .045), (.036, .045)], .007)
    for x in (SEAT - w / 2 + .10, SEAT, SEAT + w / 2 - .10):
        b.add(tube([(x, top, front - .004), (x, .012, front - .055)], .0165, 10, 'paint', caps=False), 'leafdark', wear=.2)
        b.add(lathe([(-.001, .046), (.007, .046), (.013, .026), (.040, .021), (.040, 0)], 14, 'paint'), 'girder', frame((x, 0, front - .056), (0, 1, 0), (0, 0, 1)), wear=.25)
    for i in range(4):
        x, n = SEAT + (i - 1.5) * .505, 9
        rows = []
        for s in np.linspace(-1, 1, n):                   # sprung in the middle, tucked at the ends
            pull = 1 - abs(s) ** 6
            sag = -.010 * (1 - s * s) * (1 if i in (1, 2) else .6)
            rows.append([(x + s * .246, top + .016 + py * (.60 + .40 * pull) + (sag if py > .03 else 0), (front + back) / 2 + pz * (.965 + .035 * pull)) for pz, py in
                         [(-.205, .004), (.205, .004), (.222, .018), (.222, .040), (.205, .058), (.10, .064), (0, .065), (-.10, .064), (-.205, .058), (-.222, .040), (-.222, .018)]])
        b.add(loft(rows), 'seatpad', wear=.10, tint=(1, .94, 1.06, .98)[i])
        b.add(box(.47, .012, .40, .003, base=True), 'leafdark', move(x, top + .017, (front + back) / 2))
        for pz in (-.10, .10):                            # stitched channels
            b.add(tube([(x - .215, top + .0805 - .0045, (front + back) / 2 + pz), (x, top + .0805 - .0110 * (1 if i in (1, 2) else .6), (front + back) / 2 + pz), (x + .215, top + .0805 - .0045, (front + back) / 2 + pz)], .0028, 5, 'paint', radius=.2, caps=False), 'seatseam')
    # Two lockers let into the slope below, a blanket and a book for the wait. (The boots: src/obs/spare-boots.js.)
    for x in (SEAT - .52, SEAT + .52):
        shell.hatch(b, LOW @ move(x, .335, 0), .62, .26, 'sage')
    y = top + .078
    for k, (t, d) in enumerate(((.026, .0), (.024, .004), (.022, -.003))):
        b.add(box(.33, t, .27, .009, base=True), 'navy', move(SEAT - .76 + d, y + .012 + k * .023, (front + back) / 2 + d) @ turn('y', 2 * k - 3))
    b.add(box(.135, .022, .195, .003, base=True), 'teal', move(SEAT + .72, y + .010, (front + back) / 2 + .02) @ turn('y', -24))
    b.add(box(.129, .017, .190, .001, base=True), 'paper', move(SEAT + .7215, y + .010, (front + back) / 2 + .021) @ turn('y', -24))


def tethers(b):
    """Safety lines on a rail beside the window, the ship's telephone under them."""
    x, y, z = 17.000, 2.085, WALL + .088
    b.add(tube([(x - .285, y, WALL), (x - .285, y, z), (x + .285, y, z), (x + .285, y, WALL)], .0135, 10, 'paint', radius=.03, caps=False), 'rail', wear=.35)
    for s in (-1, 1):
        b.add(lathe([(0, 0), (0, .034), (.006, .034), (.012, .018), (.012, 0)], 12, 'paint'), 'girder', frame((x + s * .285, y, WALL), (1, 0, 0), (0, 0, 1)) @ UP, wear=.2)
    for k, dx in enumerate((-.185, 0, .185)):
        m = move(x + dx, y, z)
        b.add(tube([(0, -.030, .006), (0, .012, -.018), (0, .021, .0), (0, .010, .020), (0, -.036, .018)], .0045, 7, radius=.014, steps=4), 'bright', m)
        b.add(plate([(-.020, 0), (.020, 0), (.026, -.030), (.026, -.075), (.014, -.092), (-.014, -.092), (-.026, -.075), (-.026, -.030)], .010, .003, [[(-.012, -.026), (.012, -.026), (.015, -.040), (.015, -.068), (-.015, -.068), (-.015, -.040)]], closed=True), 'bright', m @ move(0, -.022, .006))
        rng = np.random.default_rng(20 + k)
        for i in range(4):
            r = .078 + rng.uniform(-.006, .006)
            b.add(torus(r * (1 if i % 2 else .96), .0072, 24, 6, 'wrap'), ('rail', 'rail', 'signal')[k], m @ move(rng.uniform(-.005, .005), -.085 - r - .012, -.018 + i * .0125) @ turn('x', rng.uniform(-4, 4)) @ turn('y', 90) @ np.diag([1., 1.22, 1, 1]))
        b.add(torus(.017, .007, 12, 6, 'wrap'), ('rail', 'rail', 'signal')[k], m @ move(0, -.300 + .0, 0) @ turn('z', 0) @ move(0, .008, 0))
    rooms.handset(b, frame((x + .10, 1.20, WALL), (1, 0, 0), (0, 0, 1)) @ move(0, .08, 0))
    b.add(tube([(x + .10, 1.42, WALL + .012), (x + .10, 1.60, WALL + .012), (x + .30, 1.60, WALL + .012), (x + .30, SHOULDER, WALL + .012)], .0085, 7, radius=.04, caps=False), 'steel')


def notices(b):
    """Behind the door: the list everybody goes through, on its board."""
    m = END @ move(-.555, 1.560, 0)
    b.add(plate(rect(.245, .345, .014), .008, .002, closed=True), 'wood', m, wear=.08)
    b.add(box(.212, .285, .0016, .0004), 'paper', m @ move(0, -.018, .0078))
    b.add(box(.100, .026, .014, .004), 'steel', m @ move(0, .146, .008), wear=.1)
    b.add(tube([(.115, .150, .010), (.128, .02, .016), (.120, -.095, .013)], .0013, 4, radius=.1, caps=False), 'oat', m)
    b.add(drum(.115, .0040, .001, 7, 'paint'), 'signal', m @ move(.120, -.090, .013) @ turn('z', -84))
    b.add(box(.150, .115, .0012, .0003), 'paper', END @ move(-.560, 1.265, .0005) @ turn('z', 3))


def dustbox(b):
    """On the near side: suction for the grey dust that comes back on every suit, its hose, and a brush."""
    m = END @ move(2.130, .915, 0)
    b.add(box(.36, .44, .150, .014), 'shell', m, wear=.12, dirt=.04)
    panel(b, m @ move(0, 0, .150), rect(.33, .41), .006, -.006, 'case', corner=.03, edge=.005, cell=.13, wear=.05, rim=.4)
    shell.louvre(b, m @ move(-.045, -.115, .155), .19, .09, 4)
    b.add(lathe([(0, 0), (0, .024), (.012, .024), (.016, .017), (.016, 0)], 14, 'fins'), 'bezel', m @ move(.105, -.115, .156) @ UP)
    b.add(lathe([(-.004, .050), (.012, .050), (.016, .042), (.050, .038), (.050, .028), (.004, .028), (.004, 0)], 18), 'iron', m @ move(-.070, .090, .156) @ UP)
    for dx in (-.13, .13):
        b.add(box(.045, .030, .018, .004), 'steel', m @ move(dx, .205, .140), wear=.1)
    hook = END @ move(2.130, 1.945, 0)                    # the hose: ribbed, in three turns over a saddle
    b.add(plate([(-.075, -.060), (.075, -.060), (.075, .020), (.045, .050), (-.045, .050), (-.075, .020)], .010, .003, closed=True), 'girder', hook, wear=.2)
    b.add(loft([[(.070 * math.cos(a), .052 * math.sin(a) - .010, z) for a in np.linspace(0, math.pi, 9)] + [(-.060, -.022, z), (.060, -.022, z)] for z in (.008, .150)]), 'girder', hook, wear=.2)
    b.add(box(.15, .085, .008, .003), 'girder', hook @ move(0, .005, .148), wear=.3)
    pts, turns = [], 2.86
    for t in np.linspace(0, 1, 96):
        a = math.pi / 2 + t * turns * math.tau
        r = .182 + .012 * math.sin(3 * a) * .4
        pts.append(spot(hook, r * math.cos(a) * .92, .034 - .182 + r * math.sin(a) * 1.02, .038 + t * .085))
    start = spot(m, -.070, .090, .200)
    tail = pts[-1]
    drop = [tail, tail + A(0, -.14, .04), start + A(-.10, .18, 0), start + A(-.075, .04, 0), start]
    path = [(1 - u) ** 3 * drop[0] + 3 * (1 - u) ** 2 * u * drop[1] + 3 * (1 - u) * u * u * drop[2] + u ** 3 * drop[4] for u in np.linspace(.05, 1, 22)]
    b.add(shop.rope([*pts, *path], .0205, 10, 'fins'), 'rubber', tint=1.6)
    # The nozzle in its clip, the brush on its nail.
    q = END @ move(2.355, 1.62, 0)
    b.add(box(.045, .055, .030, .004), 'girder', q, wear=.2)
    b.add(loft([[(.017 * math.cos(a) * wx, y, .046 + .017 * math.sin(a) * wz) for a in np.linspace(0, math.tau, 12, endpoint=False)] for y, wx, wz in ((.13, 1, 1), (.0, 1, 1), (-.12, 1.05, 1), (-.19, 2.6, .75), (-.215, 2.8, .70))]), 'bezel', q, wear=.15)
    q = END @ move(1.880, 1.665, 0)
    b.add(drum(.060, .0045, .001, 7), 'steel', q @ UP)
    b.add(plate([(-.013, .010), (.013, .010), (.016, -.090), (.030, -.120), (.030, -.250), (-.030, -.250), (-.030, -.120), (-.016, -.090)], .018, .003, [circle(.005, 8, (0, -.004))], closed=True), 'wood', q @ move(0, 0, .020), wear=.1)
    b.add(loft([[(x * f, y, z) for x, y in ((-.027, -.128), (.027, -.128), (.027, -.243), (-.027, -.243))] for z, f in ((.037, 1), (.060, 1.06), (.074, 1.14))], band='wrap'), 'soil', q, tint=1.7)


# ----------------------------------------------------------------- the outer door
LEAF, COAMING = (1.24, 2.10, .25), (1.56, 2.42, .30)
REACHES = ((1, 0), (-1, 0), (0, 1), (0, -1))


def across(dx, dy, along_, z):
    """Seat on the door: x outwards along one of the four lock bars."""
    return frame((dx * along_, dy * along_, z), (dx, dy, 0), (0, 0, 1))


def coaming(b):
    """What stays when the door swings: frame, keepers, hinge pins, the sill, and the same on the outside."""
    f, bore = FACE, (1.16, 2.02, .22)
    ring(b, np.eye(4), COAMING, -.20, 0, f - .030, f + .046, 'casting', .014, wear=.14, dirt=.05)
    ring(b, np.eye(4), COAMING, -.150, -.070, f + .040, f + .096, 'casting', .012, wear=.34)
    ring(b, np.eye(4), bore, 0, .058, f + .010, f + .034, 'rubber', .008)
    for k, (x, y) in enumerate(around(COAMING, -.036, .168)):
        if abs(y) > .10 and abs(x) > .10 and not (x < 0 and .46 < abs(y) < .86):
            b.add(lathe([(0, 0), (0, .022), (.004, .022), (.004, 0)], 12), 'steel', move(x, y, f + .045) @ UP)
            b.add(nut(.0155, .013), 'steel', move(x, y, f + .049) @ turn('z', k * 41))
    for dx, dy in REACHES:                                # keepers: two cheeks and a bridge, the bar shoots between them
        reach = (LEAF[0] if dx else LEAF[1]) / 2
        q = across(dx, dy, reach + .088, f + .040)
        for s in (-1, 1):
            b.add(box(.115, .036, .222, .007), 'iron', q @ move(0, s * .050, 0), wear=.15)
        b.add(box(.115, .136, .020, .006), 'iron', q @ move(0, 0, .218), wear=.3)
        for sx in (-.034, .034):
            for sy in (-.050, .050):
                b.add(nut(.0115, .009), 'steel', q @ move(sx, sy, .237))
        b.add(box(.115, .066, .012, .003), 'bright', q @ move(0, 0, .172), wear=.1)
    for y in (-.66, .66):
        x = -LEAF[0] / 2 - .07
        b.add(drum(.115, .046, .006, 18, start=-.165), 'iron', move(x, y, f + .150) @ turn('z', 90), wear=.15)
        b.add(drum(.115, .046, .006, 18, start=.050), 'iron', move(x, y, f + .150) @ turn('z', 90), wear=.15)
        b.add(drum(.372, .017, .003, 12, start=-.186), 'bright', move(x, y, f + .150) @ turn('z', 90))
        for dy in (-.1075, .1075):
            b.add(box(.105, .105, .130, .010), 'iron', move(x, y + dy, f + .040), wear=.12)
    # Grab rails to either side.
    for s in (-1, 1):
        x = s * .890
        b.add(tube([(x, -.40, f), (x, -.40, f + .072), (x, .42, f + .072), (x, .42, f)], .0165, 10, 'paint', radius=.045, steps=4, caps=False), 'rail', wear=.45)
        for y in (-.40, .42):
            b.add(lathe([(0, 0), (0, .037), (.007, .037), (.013, .021), (.013, 0)], 12, 'paint'), 'rail', move(x, y, f) @ UP, wear=.25)
    # Raised sill, its edge kicked bare; the lamp housing over the door.
    foot = -DOOR[1]
    bottom = -COAMING[1] / 2
    b.add(box(COAMING[0] - .12, bottom - foot - .004, .165, .010, base=True), 'girder', move(0, (bottom + foot) / 2 - .002, f + .052), wear=.12)
    strip(b, move(0, bottom - .028, f + .134), COAMING[0] - .15, .046, .0022, 'rail', 'hazard', 10, lambda t: .2 + .3 * math.exp(-((t - .5) / .25) ** 2))
    b.add(box(.40, .150, .078, .010, base=True), 'girder', move(0, COAMING[1] / 2 + .130, f + .036), wear=.18)
    b.add(plate(rect(.375, .125, .014), .008, .003, [rect(.105, .072, .012, (-.095, 0)), rect(.105, .072, .012, (.095, 0))], closed=True), 'case', move(0, COAMING[1] / 2 + .130, f + .074), wear=.10)
    for s in (-1, 1):
        b.add(box(.110, .078, .0016, .0004), 'black', move(s * .095, COAMING[1] / 2 + .130, f + .0745))
        b.add(tube([(s * .30, COAMING[1] / 2 + .130, f + .012), (s * .19, COAMING[1] / 2 + .130, f + .012)], .010, 8, caps=False), 'steel')
        b.add(tube([(s * .30, COAMING[1] / 2 + .130, f + .012), (s * .30, LINER - DOOR[1], f + .012)], .010, 8, caps=False), 'steel')
        b.add(box(.034, .034, .026, .005), 'iron', move(s * .30, COAMING[1] / 2 + .130, f - .002))
    # Outside: a second frame, two long grab bars, a step.
    ring(b, np.eye(4), bore, 0, .135, OUT - .060, OUT + .004, 'girder', .014, wear=.2)
    for x, y in around(bore, .075, .20):
        b.add(nut(.017, .013), 'steel', move(x, y, OUT - .060) @ turn('y', 180))
    for s in (-1, 1):
        x = s * (COAMING[0] / 2 + .06)
        b.add(tube([(x, -.45, OUT), (x, -.45, OUT - .090), (x, .45, OUT - .090), (x, .45, OUT)], .0175, 10, 'paint', radius=.04, caps=False), 'rail', wear=.3)
        for y in (-.45, .45):
            b.add(lathe([(-.004, 0), (-.004, .036), (.008, .036), (.014, .020), (.014, 0)], 10), 'girder', move(x, y, OUT) @ turn('y', 180) @ UP)
    b.add(box(COAMING[0] - .20, .045, .150, .008, base=True), 'girder', move(0, -COAMING[1] / 2 - .05, OUT - .075), wear=.3)


def leaf(b):
    """The plug itself, in the door's own frame. It moves: nothing here may touch the frame round it."""
    f = FACE
    b.add(plate(octagon(*LEAF), .102, .012, closed=True), 'leafpaint', move(0, 0, f + .036), wear=.12, dirt=.03)
    ring(b, np.eye(4), LEAF, -.105, -.012, f + .134, f + .162, 'leafpaint', .010, wear=.30)
    # Four pressed cushions between the arms of a cross.
    for sx in (-1, 1):
        for sy in (-1, 1):
            q = [(sx * .070, sy * .070), (sx * .500, sy * .070), (sx * .500, sy * .735), (sx * .300, sy * .930), (sx * .070, sy * .930)]
            panel(b, move(0, 0, f + .138), q, .013, -.004, 'leafpaint', corner=.030, edge=.011, cell=.14, wear=.04, rim=.45)
    for w, h in ((.105, 2.10 - .22), (1.24 - .22, .105)):
        b.add(box(w, h, .027, .006), 'leafdark', move(0, 0, f + .134), wear=.22)
    # Lock bars, their guides, and the red mark that must have gone into the keeper.
    for dx, dy in REACHES:
        reach = (LEAF[0] if dx else LEAF[1]) / 2
        q = across(dx, dy, 0, f + .226)
        a, c = .085, reach + .068
        b.add(box(c - a, .050, .022, .005), 'steel', q @ move((a + c) / 2, 0, 0), wear=.1, dirt=.05)
        b.add(box(.046, .0525, .0245, .005), 'signal', q @ move(reach - .040, 0, -.0012), wear=.35)
        for at in ((.36, reach - .125) if dy else (reach - .125,)):
            g = q @ move(at, 0, -.068)
            for s in (-1, 1):
                b.add(box(.080, .030, .095, .005), 'iron', g @ move(0, s * .043, 0), wear=.12)
            b.add(box(.080, .118, .014, .004), 'iron', g @ move(0, 0, .092), wear=.25)
            for s in (-1, 1):
                b.add(nut(.0115, .009), 'steel', g @ move(0, s * .043, .106))
    # Gear case under the wheel.
    case = (.315, .315, .092)
    b.add(plate(octagon(*case), .070, .012, closed=True), 'iron', move(0, 0, f + .150), wear=.14, dirt=.05)
    b.add(plate(octagon(*grown(case, -.034)), .026, .008, closed=True), 'iron', move(0, 0, f + .218), wear=.28)
    for k in range(8):
        a = (k + .5) * math.tau / 8
        b.add(nut(.0105, .009), 'steel', move(.139 * math.cos(a), .139 * math.sin(a), f + .220) @ turn('z', k * 17))
    b.add(lathe([(.0, .048), (.020, .048), (.024, .030), (.062, .028), (.062, .040), (.078, .040), (.082, .030), (.084, 0)], 18), 'bright', move(0, 0, f + .242) @ UP)
    r = .23
    b.add(torus(r, .0185, 44, 10, 'paint'), 'rail', move(0, 0, f + .290) @ UP, wear=.42)
    for k in range(5):
        a = math.pi / 2 + k * math.tau / 5
        b.add(tube([(.030 * math.cos(a), .030 * math.sin(a), f + .312), (.12 * math.cos(a), .12 * math.sin(a), f + .306), (r * math.cos(a), r * math.sin(a), f + .290)], .0115, 8, 'paint', caps=False), 'rail', wear=.18)
    # Hinge arms: broad at the pin, bolted down along the leaf.
    for y in (-.66, .66):
        x = -LEAF[0] / 2 - .07
        b.add(drum(.092, .046, .005, 18, start=-.046), 'iron', move(x, y, f + .150) @ turn('z', 90), wear=.15)
        arm = [(x, -.043), (x + .20, -.043), (x + .44, -.026), (x + .475, 0), (x + .44, .026), (x + .20, .043), (x, .043)]
        b.add(plate(arm, .036, .008, closed=True), 'iron', move(0, y, f + .160), wear=.18)
        for dx in (.155, .275, .395):
            b.add(nut(.0125, .010), 'steel', move(x + dx, y, f + .196) @ turn('z', dx * 200))
    # A pressure gauge and the little bleed valve one opens first.
    gauge(b, move(.300, .400, f + .150), .056)
    q = move(.300, -.400, f + .150)
    b.add(lathe([(0, 0), (0, .046), (.006, .046), (.010, .028), (.032, .024), (.032, 0)], 16), 'iron', q @ UP)
    joinery.handwheel(b, q @ move(0, 0, .066), .050, 'signal')
    # Through the wall to its outer face, and the wheel the walkers use to get back in.
    b.add(plate(octagon(1.136, 1.996, .212), f + .040 - (OUT - .026), .010, closed=True), 'girder', move(0, 0, OUT - .026), dirt=.05)
    out = move(0, 0, OUT - .024) @ turn('y', 180)
    ring(b, out, (1.136, 1.996, .212), -.100, -.014, 0, .024, 'leafpaint', .008, wear=.35)
    for y in (-.56, .56):
        b.add(box(.94, .075, .030, .008), 'leafpaint', out @ move(0, y, 0), wear=.3)
    b.add(plate(octagon(.24, .24, .07), .040, .008, closed=True), 'iron', out, wear=.2)
    b.add(drum(.080, .022, .004, 12, start=.030), 'bright', out @ UP)
    b.add(torus(r * .74, .0165, 32, 8, 'paint'), 'rail', out @ move(0, 0, .096) @ UP, wear=.35)
    for k in range(3):
        a = math.pi / 2 + k * math.tau / 3
        b.add(tube([(0, 0, .100), (r * .74 * math.cos(a), r * .74 * math.sin(a), .096)], .0115, 7, 'paint', caps=False), 'rail', out, wear=.15)


def bodies():
    whole, door = Body('readyRoom', FINE, 71), Body('hatchLeaf', FINE, 72)
    b = At(whole, move(0, OPS, 0))
    floor(b)
    lining(b)
    for (x0, x1), s in zip(RIBS, (1, -1)):
        rib(b, x0, x1, s)
    endwall(b)
    window(b)
    tanks(b)
    equaliser(b)
    bottles(b)
    bench(b)
    tethers(b)
    notices(b)
    dustbox(b)
    coaming(At(whole, move(0, OPS, 0) @ HATCH))
    leaf(door)
    return [whole, door]


LEAF_AT = move(0, OPS, 0) @ HATCH


def company():
    """For the shade: the sliding door's housing at the near end, and the roof."""
    b = Body('housing', FINE, 9)
    b.add(box(.20, 3.06, 3.62, .004, base=True), 'girder', move(13.13, OPS + 1.54, .70))
    b.add(box(4.6, .10, 4.4, .004, base=True), 'girder', move(MID, OPS + 3.44, .40))
    return b


def scene(named):
    # (the leaf swings away: no shadow of its frame may travel with it, and none of its own may stay behind)
    return [('readyRoom', [('housing', np.eye(4))]), ('hatchLeaf', [])]


def placed(made):
    return [(b, LEAF_AT if b.name == 'hatchLeaf' else np.eye(4)) for b in made]


def standins():
    """For the check only: what the lining is fixed to."""
    b = Body('hull', FINE, 9)
    b.add(box(4.9, .10, 4.3, .004, base=True), 'girder', move(MID, OPS - .086, .42))
    b.add(box(4.9, .10, 4.3, .004, base=True), 'girder', move(MID, OPS + 3.446, .42))
    b.add(plate(box_of(12.7, 17.7, -.1, 3.45), .06, .002, [octagon(*grown(WINDOW[:3], .012), (MID, WINDOW[3]))], closed=True), 'girder', move(0, OPS, WALL - .100))
    b.add(box(.10, 3.4, 4.2, .004, base=True), 'girder', move(LEFT - .054, OPS + 1.7, .45))
    m = move(0, OPS, 0) @ END
    b.add(plate(box_of(WALL, 2.52, 0, 3.4), .24, .002, [octagon(1.16, 2.02, .22, (LANE, DOOR[1]))], closed=True), 'girder', m @ move(0, 0, -.270))
    b.add(plate(box_of(WALL, 2.52, 0, 3.4), .19, .002, [octagon(1.16, 2.02, .22, (LANE, DOOR[1]))], closed=True), 'girder', m @ move(0, 0, -.475))
    return b
