"""What the three rooms behind the gates share: the lining, hoops, lamps, services, racks and folded linen.

A room is drawn round x = 0, y from its deck, z as in the ship (the gate at -1.4, the rear wall at -5.6), the viewer at +z.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
for place in ('rooms', 'cabin-shell', 'deck-frame', 'stair-tower', 'fittings'):
    sys.path.insert(0, os.path.join(HERE, f'../../{place}/build'))
import shop
import tower
import dress
import shell
import joinery
import soft
import rooms as furniture                              # noqa: F401  (finishes)
import frame as deckframe                               # noqa: F401  (finishes)
from soft import puff, rounded, spaced, stack, stitches
from armour import fillet
from joinery import card, catch, corners, pull, screws, tin, jar, packet, handwheel, leaf, carcass, side, between, paddle
from kit import A, along, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, flange, gauge, loft, panel, rope, strip
from tower import rivets, span
shop.kit.FINISH.update(
    casting=(0x8f8a78, .05, .58, .40, .14), seatpad=(0x552820, 0, .60, 0, .08), rackpaint=(0x84867a, .05, .56, .24, .08), rackdark=(0x4b504a, .05, .58, .22, .12), tray=(0x8c8d85, .35, .46, .08, .10), washer=(0x9f9d91, 0, .46, .10, .03), chrome=(0xb9b7ae, 1, .26, 0, .08), drumchrome=(0xdcdddb, .74, .16, 0, 0),
    kraft=(0x9c7c54, 0, .92, 0, .10), teabox=(0x6d7d62, 0, .84, 0, .08), whitecloth=(0xbdb9ac, 0, .95, 0, 0), browncloth=(0x6d5a3d, 0, .95, 0, 0), brownseam=(0x4a3c28, 0, .95, 0, 0), navycloth=(0x26304a, 0, .95, 0, 0), navyrib=(0x1d2539, 0, .95, 0, 0),
    denimcloth=(0x465a72, 0, .95, 0, 0), towelsage=(0x8a9478, 0, .96, 0, 0), towelsand=(0xb09f7e, 0, .96, 0, 0), towelrust=(0x8f5238, 0, .96, 0, 0), button=(0x3a2f22, 0, .50, 0, 0), threadpale=(0x9d957c, 0, .9, 0, 0), roll=(0xc7c4b8, 0, .97, 0, .02))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

shop.kit.FINISH.update(rearcase=(0x918c7d, 0, .60, .14, .10))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
X, FLOOR, TOP, KNEE = 1.100, .1125, 2.655, 2.350         # inside of the lining, floor, ceiling, where the ceiling slopes begin
FRONT, BACK, SLOPE = -1.990, -5.555, .280                # behind the gate's reveal, the rear wall, width of a slope
_run = math.hypot(SLOPE, TOP - KNEE)


class At:
    """A body seen from a frame of its own."""

    def __init__(self, body, m):
        self.body, self.m, self.rng = body, m, body.rng

    def add(self, shape, finish='steel', at=None, *more, **kw):
        self.body.add(shape, finish, self.m if at is None else self.m @ at, *more, **kw)
        return self


wall = lambda s: side(-s * X, 0, 0, s)                   # s = 1: the left wall (its x is -z), -1: the right one (its x is z)
rear = frame((0, 0, BACK), (1, 0, 0), (0, 0, 1))
ground = lambda y=FLOOR: frame((0, y, 0), (1, 0, 0), (0, 1, 0))      # y runs away from the viewer
lid = frame((0, TOP, 0), (1, 0, 0), (0, -1, 0))                      # y is z


def slope(s):
    """Seat on the slope between a wall and the ceiling: x along the room (like that wall's), y up the slope."""
    n = np.array([s * (TOP - KNEE), -SLOPE, 0]) / _run
    return frame((-s * X, KNEE, 0), (0, 0, -s), n)


def zone(s, z0, z1, y0, y1, g=.004):
    return between(*((-z1 + g, -z0 - g) if s > 0 else (z0 + g, z1 - g)), y0 + g, y1 - g)


def lining(b, upper, lower, stops=(-3.42, -4.50), split=1.02, window=None, drain=False):
    skin = lambda m, q, finish, holes=(), **more: panel(b, m, q, 0, -.010, finish, holes, corner=.016, edge=.005, cell=.22, rim=.26, **more)
    zs = [FRONT - .02, *stops, BACK + .004]
    for s in (1, -1):
        b.add(box(-BACK + FRONT, TOP, .003, .001, base=True), 'pit', wall(s) @ move(-s * (FRONT + BACK) / 2 * 1, TOP / 2, -.0085))
        b.add(box(-BACK + FRONT, _run, .003, .001, base=True), 'pit', slope(s) @ move(-s * (FRONT + BACK) / 2, _run / 2, -.0085))
        for z1, z0 in zip(zs, zs[1:]):
            skin(wall(s), zone(s, z0, z1, FLOOR + .118, split), lower, wear=.02, dirt=.02)
            skin(wall(s), zone(s, z0, z1, split, KNEE), upper)
            skin(slope(s), zone(s, z0, z1, 0, _run), upper)
            for y in (FLOOR + .17, split - .05, split + .05, KNEE - .06):
                for z in (z0 + .05, z1 - .05):
                    b.add(lathe([(-.002, .012), (.003, .011), (.005, .006), (.006, 0)], 8), 'steel', wall(s) @ move(-s * z, y, 0) @ UP)
        panel(b, wall(s), zone(s, BACK, FRONT - .02, FLOOR, FLOOR + .112), .008, -.010, 'kickplate', corner=0, edge=.004, cell=.4, wear=.08, rim=.4, dirt=.05)
        b.add(box(-BACK + FRONT, .022, .012, .003), 'rackdark', wall(s) @ move(-s * (FRONT + BACK) / 2, split, -.002), wear=.25)
    b.add(box(2 * (X - SLOPE), -BACK + FRONT, .003, .001, base=True), 'pit', lid @ move(0, (FRONT + BACK) / 2, -.0085))
    for z1, z0 in zip(zs, zs[1:]):
        for x0, x1 in ((-X + SLOPE, 0), (0, X - SLOPE)):
            skin(lid, between(x0 + .004, x1 - .004, z0 + .004, z1 - .004), 'ceil', dirt=.02)
    # Rear wall.
    b.add(plate(between(-X, X, .10, TOP), .003, .001, [window] if window else [], closed=True), 'pit', rear @ move(0, 0, -.010))
    if window:
        ys = [p[1] for p in window]
        skin(rear, between(-X + .004, X - .004, FLOOR + .118, .90), lower)
        panel(b, rear, between(-X + .004, X - .004, .908, KNEE - .004), 0, -.010, upper, [window], corner=.012, edge=.005, cell=.20, rim=.26)
    else:
        for x0, x1 in ((-X, 0), (0, X)):
            skin(rear, between(x0 + .004, x1 - .004, FLOOR + .118, split - .004), lower)
            skin(rear, between(x0 + .004, x1 - .004, split + .004, KNEE - .004), upper)
    skin(rear, [(-X + .006, KNEE + .004), (X - .006, KNEE + .004), (X - SLOPE - .004, TOP - .004), (-X + SLOPE + .004, TOP - .004)], upper)
    panel(b, rear, between(-X + .004, X - .004, FLOOR, FLOOR + .112), .008, -.010, 'kickplate', corner=0, edge=.004, cell=.4, wear=.08, rim=.4)
    # Floor: three lengths of plate, the lane between them trodden bare.
    b.add(box(2 * X, -BACK + FRONT, .0010, .0002, base=True), 'pit', ground(FLOOR - .0014) @ move(0, -(FRONT + BACK) / 2, 0))
    fz = [FRONT - .004, -3.16, -4.34, BACK + .012]
    for k, (z1, z0) in enumerate(zip(fz, fz[1:])):
        for x0, x1 in ((-X, -.42), (-.42, .42), (.42, X)):
            hole = [rect(.50, .15, .01, (0, 3.92))] if drain and k == 1 and x0 == -.42 else []
            panel(b, ground(), between(x0 + .003, x1 - .003, -z1 + .003, -z0 - .003), 0, -.0012, 'floor', hole, corner=.008, edge=.0006, cell=.22, wear=.20 if x0 == -.42 else .05, rim=.2, dirt=.05)
            for x in (x0 + .045, x1 - .045):
                for z in (z0 + .05, z1 - .05):
                    b.add(lathe([(0, 0), (0, .013), (.0012, .0125), (.0012, 0)], 9), 'steel', ground() @ move(x, -z, 0) @ UP)
    if drain:
        b.add(plate(rect(.52, .17, .012), .003, .001, [rect(.47, .12, .008)], closed=True), 'tray', ground() @ move(0, 3.92, -.0008), wear=.2)
        for k in range(17):
            b.add(box(.012, .124, .0030, .0008), 'tray', ground() @ move((k - 8) * .0285, 3.92, -.0010), wear=.3)


def hoops(b, zs=(-5.470,), beam=-3.90):
    """Frames of the hull: one behind the gate, one at the rear wall, a beam between them under the ceiling."""
    line = [(X + .004, FLOOR - .002), (X + .004, KNEE), (X - SLOPE, TOP + .004), (-X + SLOPE, TOP + .004), (-X - .004, KNEE), (-X - .004, FLOOR - .002)]

    def inner(d):
        k = d * math.tan(math.atan2(SLOPE, TOP - KNEE) / 2)
        q = d * math.tan(math.atan2(TOP - KNEE, SLOPE) / 2)
        return [(X - d, FLOOR - .002), (X - d, KNEE - k), (X - SLOPE - q, TOP - d), (-X + SLOPE + q, TOP - d), (-X + d, KNEE - k), (-X + d, FLOOR - .002)]
    for z in zs:
        b.add(plate([*line, *inner(.075)[::-1]], .070, .008, closed=True), 'nose', move(0, 0, z - .035), wear=.12, dirt=.04)
        b.add(plate([*inner(.062), *inner(.094)[::-1]], .036, .006, closed=True), 'nose', move(0, 0, z - .018), wear=.30)
        for s in (-1, 1):
            for y in np.arange(.32, 2.3, .33):
                b.add(nut(.0115, .009), 'steel', move(s * (X - .035), float(y), z + .035) @ turn('z', float(y) * 90))
            b.add(box(.150, .012, .130, .004, base=True), 'girder', move(s * (X - .062), FLOOR + .006, z), wear=.3)
        for x in np.linspace(-.7, .7, 6):
            b.add(nut(.0115, .009), 'steel', move(float(x), TOP - .036, z + .035) @ turn('z', float(x) * 200))
    q = inner(.052)
    b.add(plate([line[1], line[2], line[3], line[4], q[4], q[3], q[2], q[1]], .060, .007, closed=True), 'nose', move(0, 0, beam - .030), wear=.14)


def sleeve(b, z0=-2.302, z1=-1.975):
    """Lines the cut edge of the wall inside the gate, and frames the opening towards the room."""
    w, h, foot = 1.82, 2.42, .10
    c = min(w * .19, h * .18)
    line = lambda d: [(x, y + foot + h / 2) for x, y in rect(w - 2 * d, h - 2 * d, c - d * .586)]
    rows = [[(x, y, z) for x, y in line(.006)] for z in np.linspace(z0 - .012, z1, 4)]
    P, F, _ = loft(rows, closed=False)
    b.add((P, [f[::-1] for f in F] if np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ (A(0, 1.3, z0) - P[F[0][0]]) < 0 else F, None), 'rearcase', wear=.10, dirt=.04)
    m = frame((0, 0, z0 - .002), (-1, 0, 0), (0, 0, -1))
    b.add(plate([(-x, y) for x, y in line(-.115)][::-1], .022, .008, [[(-x, y) for x, y in line(.006)][::-1]], closed=True), 'rearcase', m, wear=.10)
    # What is left of the wall round that frame, out to the room's lining.
    hole, cut = line(-.060), []                           # as far up as it stands over the floor
    for (x0, y0), (x1, y1) in zip(hole, hole[1:] + hole[:1]):
        if (y0 > FLOOR) != (y1 > FLOOR):
            cut.append((x0 + (x1 - x0) * (FLOOR - y0) / (y1 - y0), FLOOR))
        if y1 > FLOOR:
            cut.append((x1, y1))
    k = next(i for i in range(len(cut)) if cut[i][1] == FLOOR and cut[i - 1][1] == FLOOR)
    cut = cut[k:] + cut[:k]                               # from one foot over the top to the other
    if cut[0][0] < 0:
        cut = cut[::-1]
    room = [(-X, FLOOR), (-X, KNEE), (-X + SLOPE, TOP), (X - SLOPE, TOP), (X, KNEE), (X, FLOOR)]
    b.add(plate((room + cut)[::-1], .008, .002, closed=True), 'rearcase', m, wear=.03)
    for x, y in spaced([(-x, y) for x, y in line(-.060)][::-1], .30):
        b.add(nut(.0125, .010), 'steel', m @ move(x, y, .022) @ turn('z', x * 200))


def lamp(b, z):
    """Tray round a work light; its lens (71 x 25 cm, 2.375 m up) is lit by the page."""
    ring = lambda w, d, y: [(sx * w / 2, y, z + sz * d / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b.add(loft([ring(.56, .20, TOP + .002), ring(.60, .23, TOP - .06), ring(.84, .37, 2.420)], closed=False), 'rearcase', wear=.03)
    m = frame((0, 2.424, z), (1, 0, 0), (0, -1, 0))
    b.add(plate(rounded(.880, .410, .022, 3), .058, .008, [rounded(.700, .238, .012, 3)], closed=True), 'rearcase', m, wear=.10)
    for x in (-.24, 0, .24):
        b.add(tube([(x, 2.368, z - .135), (x, 2.350, z - .105), (x, 2.350, z + .105), (x, 2.368, z + .135)], .0065, 7, radius=.016), 'steel')
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(nut(.009, .007), 'steel', m @ move(sx * .400, sy * .170, .058))


def services(b, z0=-5.43, z1=-2.12):
    """Along the slopes: a cable duct on the left, a pipe and a return on the right, from hoop to hoop."""
    n = 3
    for k in range(n):
        a, c = z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n
        b.add(box(c - a - .004, .090, .055, .006), 'duct', slope(1) @ move(-(a + c) / 2, .175, 0), wear=.12)
        if k:
            b.add(box(.040, .100, .061, .005), 'frame', slope(1) @ move(-a, .175, 0), wear=.2)
    for y, r, h, finish in ((.110, .030, .060, 'steel'), (.215, .020, .050, 'signal'), (.290, .012, .040, 'copper')):
        p, q = [(slope(-1) @ np.array([z, y, h, 1.]))[:3] for z in (z0, z1)]
        b.add(tube([p, (p + q) / 2, q], r, 12, 'paint' if finish == 'signal' else 'metal', caps=False), finish, wear=.08, dirt=.04)
    for z in (-2.50, -3.30, -4.30, -5.05):
        b.add(box(.030, .260, .008, .002), 'girder', slope(-1) @ move(z, .195, 0), wear=.2)
        for y, r, h in ((.110, .030, .060), (.215, .020, .050), (.290, .012, .040)):
            b.add(torus(r + .003, .005, 16, 5), 'steel', slope(-1) @ move(z, y, h))
            b.add(box(.022, .022, h, .003), 'girder', slope(-1) @ move(z, y, 0))


def room(b, upper, lower, **more):
    lining(b, upper, lower, **more)
    hoops(b)
    sleeve(b)
    for z in (-2.85, -4.70):
        lamp(b, z)
    services(b)


# ------------------------------------------------------------------- furniture
def post(b, m, h, w=.042):
    """Slotted angle, its two faces outwards."""
    b.add(plate([(-w / 2, -w / 2), (w / 2, -w / 2), (w / 2, w / 2), (-w / 2, w / 2)], h, .003, closed=True), 'rackpaint', m @ turn('x', -90), wear=.18)
    for k in range(int(h / .09)):
        y = .05 + k * .09
        b.add((np.array([(x, y + v, w / 2 + .0006) for x, v in rounded(.012, .034, .005, 2)]), [tuple(range(12))], None), 'black', m)


def rack(b, m, w, h, d, levels, back='rackdark', lip=.052, ends='rackpaint'):
    """Welded store rack: posts, end sheets, pressed trays with a lip that keeps things in. m: middle of its foot, at the back."""
    for sx in (-1, 1):
        for z in (.021, d - .021):
            post(b, m @ move(sx * (w / 2 - .021), 0, z), h)
        panel(b, m @ side(sx * (w / 2 - .004), h / 2, d / 2, sx), rect(d - .07, h - .08), 0, -.004, ends, corner=.01, edge=.002, cell=.25, wear=.06, rim=.3)
        panel(b, m @ side(sx * (w / 2 - .010), h / 2, d / 2, -sx), rect(d - .07, h - .08), 0, -.004, ends, corner=.01, edge=.002, cell=.25, rim=.1)
        b.add(box(.070, .012, .070, .003, base=True), 'girder', m @ move(sx * (w / 2 - .021), .006, d - .021), wear=.3)
    if back:
        panel(b, m @ move(0, h / 2, .010), rect(w - .06, h - .04), 0, -.006, back, corner=.01, edge=.002, cell=.28, rim=.1)
    b.add(box(w, .040, d, .005, base=True), 'rackpaint', m @ move(0, h - .020, d / 2), wear=.2)
    for y in levels:                                     # y: what stands on the tray stands at this height
        b.add(box(w - .084, .012, d - .024, .002, base=True), 'tray', m @ move(0, y - .006, d / 2), wear=.10, dirt=.04)
        b.add(plate(rect(w - .084, lip, .006), .006, .002, closed=True), 'rackpaint', m @ move(0, y - .012 + lip / 2 - .012, d - .008), wear=.30)
        b.add(box(w - .10, .026, .020, .003, base=True), 'rackpaint', m @ move(0, y - .024, d * .5))
        for sx in (-1, 1):
            b.add(nut(.0085, .007), 'steel', m @ move(sx * (w / 2 - .021), y - .010, d + .0005))


def folded(b, m, w, d, h, finish, layers=3, seed=0):
    """A folded cloth lying down: round folds towards the viewer, soft edges at the sides. m: middle of its foot."""
    rng = np.random.default_rng(abs(seed) + (seed < 0) * 1000)
    t = h / layers
    for k in range(layers):
        dx, dz, grow = rng.uniform(-.004, .004), rng.uniform(-.005, .003), rng.uniform(.985, 1.)
        rows = []
        for u in np.linspace(-1, 1, 9):
            tuck = 1 - .42 * max(0, (abs(u) - .86) / .14) ** 2
            wave = .0016 * math.sin(u * 5 + k + seed)
            prof = [(-d / 2, .06), (-d / 2, .94), (-d * .25, 1.02), (d * .22, 1.0), (d / 2 - t * .5, .98), (d / 2 - t * .15, .86), (d / 2, .50), (d / 2 - t * .15, .14), (d / 2 - t * .5, .02), (0, 0)]
            rows.append([(dx + u * w / 2 * grow, t * (k + .5 + (y - .5) * tuck) + wave, dz + z) for z, y in prof])
        b.add(loft(rows), finish, m, tint=.96 + .06 * rng.uniform())


def paper(b, m, w, h, tone='paper'):
    b.add(box(w, h, .0012, .0003), tone, m)
