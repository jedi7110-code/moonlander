"""What cupboards, machines and doors in the rooms have in common. Metres, y up, the viewer at +z; `m` sits on a face, z out of it."""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../stair-tower/build'))
import shop
import dress
from kit import A, along, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, cloth, flange, gauge, loft, panel, rope, wheel
from tower import rivets, span
# colour, metalness, roughness, how easily it chips, how dirty it runs
shop.kit.FINISH.update(
    cab=(0xa49f8b, 0, .56, .22, .01), olive=(0x5b6250, .05, .54, .28, .03), olivedark=(0x3f463a, .05, .58, .26, .08), clinic=(0x9b9b90, 0, .50, .14, 0),
    stainless=(0x8f908a, .45, .40, 0, .06), counter=(0x84857f, .40, .42, 0, .06), vessel2=(0x565a53, .30, .50, .24, .26), oxblood=(0x6b2a25, .05, .52, .34, .10),
    skid=(0x3c3f38, .10, .62, .30, .22), yellow=(0xb58b2c, 0, .54, .40, .12), tabledeck=(0x55564f, .30, .56, .12, .16), canvas=(0x8c8774, 0, .90, 0, .10), firebrick=(0x4a3d33, 0, .92, 0, .40), upholstery=(0x3f6661, 0, .72, .06, .08),
    linen=(0xbfbbad, 0, .94, 0, .06), blanketwool=(0x59604a, 0, .96, 0, .06), padding=(0x24261f, 0, .74, .10, .10), amberglass=(0x7a4a1c, .3, .22, 0, .02), pill=(0xc9c2ac, 0, .60, 0, .04))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
HAB, OPS, WALL = 3.392, 6.784, -1.606
RED = 'signal'


def side(x, y, z, s):
    """Seat on a face that looks to the right (s = 1) or left: local x runs along the depth, y up."""
    return frame((x, y, z), (0, 0, -s), (s, 0, 0))


top = lambda x, y, z: frame((x, y, z), (1, 0, 0), (0, 1, 0))          # local y runs away from the viewer
under = lambda x, y, z: frame((x, y, z), (1, 0, 0), (0, -1, 0))


def between(x0, x1, y0, y1, cut=0.):
    return rect(x1 - x0, y1 - y0, cut, ((x0 + x1) / 2, (y0 + y1) / 2))


def carcass(b, x, y, w, h, z1, finish, z0=WALL, kick=.10, wear=.05, inside=.062):
    """The case behind the doors, its front edge at z1: two sides, a lid, a toe space, a dark inside (`inside` behind the front: deeper than any recess)."""
    d, mid = z1 - z0, (z0 + z1) / 2
    b.add(box(w - .06, kick + .012, d - .06, .003, base=True), 'black', move(x, y + kick / 2 + .006, mid - .03))
    for s in (-1, 1):
        panel(b, side(x + s * w / 2, y, mid, s), rect(d, h - kick, 0, (0, kick + (h - kick) / 2)), 0, -.018, finish, corner=0, edge=.004, cell=.28, wear=wear, rim=.30)
    panel(b, top(x, y + h, mid), rect(w, d), 0, -.018, finish, corner=0, edge=.004, cell=.40, wear=wear, rim=.20, dirt=.12)
    b.add(box(w - .03, h - kick - .03, .012, .002), 'black', move(x, y + kick + (h - kick) / 2, z1 - inside))
    b.add(box(w - .036, .016, d - .03, .003, base=True), 'black', move(x, y + kick + .008, mid - .015))


def surround(b, x, y, w, h, z, finish, holes, kick=.10, wear=.12):
    """Welded front frame, the doors standing in its openings. holes: (x0, x1, y0, y1) from the middle of the foot."""
    b.add(plate(between(-w / 2, w / 2, kick, h, .008), .030, .004, [between(*q, .010) for q in holes], closed=True), finish, move(x, y, z - .030), wear=wear)


def leaf(b, m, w, h, finish, hinge=-1, slots=(), ring=.030, inset=.006, wear=.08, hinges=2):
    """Pressed door: a folded edge standing round a field that lies a little deeper. Its front edge is at m's z = 0."""
    b.add(plate(rect(w, h, .012), .024, .004, [rect(w - 2 * ring, h - 2 * ring, .022)], closed=True), finish, m @ move(0, 0, -.024), wear=wear + .10)
    panel(b, m @ move(0, 0, -inset), rect(w - 2 * ring + .006, h - 2 * ring + .006), 0, -.014, finish, corner=0, edge=.002, cell=.17, wear=wear, rim=.30)
    for (lx, ly, lw, lh, n) in slots:
        for k in range(n):                               # louvres pressed out of the sheet
            q = m @ move(lx, ly + (k - (n - 1) / 2) * lh / max(n, 1), -inset)
            b.add(loft([[(px, 0, 0), (px, lh / n * .20, .010 * f), (px, lh / n * .62, 0)] for px, f in ((-lw / 2, .1), (-lw / 2 + .02, 1), (lw / 2 - .02, 1), (lw / 2, .1))]), finish, q, wear=.12)
            b.add(box(lw - .03, lh / n * .16, .0016, .0004), 'black', q @ move(0, -lh / n * .06, 0))
    for k in range(hinges):
        hy = (h * .36) * (2 * k / max(hinges - 1, 1) - 1)
        b.add(drum(.080, .009, .002, 8), 'girder', m @ move(hinge * (w / 2 + .001), hy - .040, .003) @ turn('z', 90), wear=.25)


def paddle(b, m, w=.070, h=.140):
    """Sunk paddle latch: a frame, a dark well, a lever polished by thumbs."""
    b.add(plate(rect(w, h, .012), .007, .002, [rect(w - .020, h - .022, .008)], closed=True), 'steel', m, wear=.2)
    b.add(box(w - .016, h - .018, .0020, .0005), 'black', m)
    b.add(box(w - .030, h * .58, .010, .003), 'bright', m @ move(0, -h * .12, .0025) @ turn('x', -7), wear=.2)
    b.add(lathe([(0, 0), (0, .008), (.004, .008), (.005, .006), (.003, .004), (.003, 0)], 10), 'steel', m @ move(0, h * .30, .002) @ UP)


def pull(b, m, w=.15, r=.007, deep=.034, finish='bright'):
    """Bent bar handle on two feet."""
    b.add(tube([(-w / 2, 0, 0), (-w / 2, 0, deep), (w / 2, 0, deep), (w / 2, 0, 0)], r, 9, radius=.016, steps=4, caps=False), finish, m)
    for s in (-1, 1):
        b.add(lathe([(0, 0), (0, r * 2.1), (.004, r * 2.1), (.006, r * 1.2), (.006, 0)], 10), 'steel', m @ move(s * w / 2, 0, 0) @ UP)


def card(b, m, w=.090, h=.046):
    """Card holder; the words are drawn by src/obs/furniture.js."""
    b.add(plate(rect(w, h, .004), .004, .001, [rect(w - .012, h - .012, .002)], closed=True), 'steel', m, wear=.1)
    b.add(box(w - .010, h - .010, .0012, .0003), 'paper', m)


def catch(b, m, finish=RED):
    """Quarter-turn keeper that holds a drawer when the ship moves."""
    b.add(lathe([(0, 0), (0, .016), (.008, .016), (.010, .012), (.010, 0)], 12), 'steel', m @ UP)
    b.add(plate([(-.013, .014), (-.013, -.052), (-.006, -.060), (.006, -.060), (.013, -.052), (.013, .014)], .009, .003, closed=True), finish, m @ move(0, 0, .008), wear=.25)


def recess(b, m, w, h, deep, finish, back=None, cut=.018, rows=3, dirt=.05):
    """A lined opening: cheeks going in from m's z = 0 and a back wall."""
    ring = lambda z: [(px, py, z) for px, py in rect(w, h, cut)]
    P, F, _ = loft([ring(z) for z in np.linspace(0, -deep, rows)], closed=False)
    b.add((P, [f[::-1] for f in F], None), finish, m, dirt=dirt)
    panel(b, m @ move(0, 0, -deep), rect(w + .004, h + .004, cut), 0, -.010, back or finish, corner=0, edge=.002, cell=.12, rim=0, dirt=dirt)


def screws(b, m, points, r=.0065, finish='steel'):
    for x, y in points:
        b.add(nut(r, r * .7), finish, m @ move(x, y, 0) @ turn('z', (x * 977 + y * 641) % 60))


def corners(w, h, inset=.018):
    return [(sx * (w / 2 - inset), sy * (h / 2 - inset)) for sx in (-1, 1) for sy in (-1, 1)]


def tin(b, m, r=.040, h=.10, finish='steel', lid='steel'):
    b.add(lathe([(0, 0), (0, r * .96), (.003, r), (h - .016, r), (h - .014, r * 1.03), (h, r * 1.03), (h + .002, r * .95), (h + .002, 0)], 18, 'metal' if finish == 'steel' else 'paint'), finish, m @ dress.HOOK, wear=.06)
    b.add(lathe([(h, 0), (h, r * .30), (h + .010, r * .34), (h + .013, r * .2), (h + .013, 0)], 10, 'paint'), lid, m @ dress.HOOK)


def jar(b, m, r=.032, h=.11, finish='amberglass', lid='bezel'):
    b.add(lathe([(0, 0), (0, r * .9), (.004, r), (h * .72, r), (h * .82, r * .72), (h * .84, r * .70), (h * .84, 0)], 16, 'paint'), finish, m @ dress.HOOK)
    b.add(lathe([(h * .82, 0), (h * .82, r * .82), (h, r * .82), (h + .002, r * .74), (h + .002, 0)], 14, 'paint'), lid, m @ dress.HOOK)
    b.add(lathe([(h * .18, r * 1.01), (h * .18, r * 1.02), (h * .58, r * 1.02), (h * .58, r * 1.01)], 16, 'paint'), 'paper', m @ dress.HOOK)


def packet(b, m, w=.09, h=.12, d=.05, finish='pill', band='teal'):
    b.add(box(w, h, d, .002, base=True), finish, m @ move(0, h / 2, 0))
    b.add(box(w * .999, h * .22, d + .0012, .0004, base=True), band, m @ move(0, h * .66, 0))


def handwheel(b, m, r=.085, finish='signal'):
    """Valve wheel facing m's z, on its stem."""
    b.add(torus(r, r * .11, 28, 8, 'paint'), finish, m @ move(0, 0, .0) @ UP, wear=.2)
    for k in range(4):
        b.add(tube([(0, 0, -.004), (r * math.cos(k * math.pi / 2 + .4), r * math.sin(k * math.pi / 2 + .4), 0)], r * .075, 6, 'paint', caps=False), finish, m, wear=.1)
    b.add(lathe([(-.060, 0), (-.060, r * .13), (.010, r * .13), (.012, r * .22), (.020, r * .22), (.022, 0)], 12), 'steel', m @ UP)


def pipe(b, points, r, finish='steel', joints=(), radius=None, sides=14, **more):
    """A run of pipe with bolted joints at the given points: ((x, y, z), direction)."""
    b.add(tube(points, r, sides, 'paint' if shop.kit.FINISH[finish][1] < .5 else 'metal', radius=radius or r * 2.4, steps=6, caps=False), finish, **more)
    for at, way in joints:
        flange(b, along(at, A(*at) + A(*way)), r, 'iron', 6, r * .30)
