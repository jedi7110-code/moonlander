"""BARRAMUNDI: the lander, its boarding ladder, and the port it hangs from. Metres, y up, the door towards +z.

Fixed by the film and the flight code: the eight control jets, the engine mouth, the docking plane, the ladder's slides, the four feet.
"""
import json
import math
import os
import numpy as np
import armour as armour_
import kit
import skin
from armour import Shell, plate as armour, sheet
from fittings import UP, around, box, dish, lamp, strut, wheel
from kit import A, Body, circle, drum, frame, inset, lathe, move, plate, rect, torus, tube, turn, unit
from tarairon import lug, pane, panel, _ccw

HERE = os.path.dirname(os.path.abspath(__file__))
L = json.load(open(os.path.join(HERE, 'layout.json')))
REACH = 1.1
FINE = 384.                                             # sheet pixels per metre: the lander is seen from close by
# height, half depth (z), half width (x), corner cut
CABIN = [(2.50, 1.56, 1.76, .60), (3.05, 1.60, 1.80, .62), (4.05, 1.46, 1.66, .56), (4.92, 1.20, 1.38, .46), (5.30, .92, 1.02, .34)]
BASE = [(1.18, 1.62, 1.78, .62), (2.42, 1.62, 1.78, .62)]
STAND = np.array([[0, 0, 1, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])      # shell x (height), y (front), z (right) to the lander's y, z, x


def ring_at(table):
    def at(h):
        h = min(max(h, table[0][0]), table[-1][0])
        for a, b in zip(table, table[1:]):
            if h <= b[0]:
                t = (h - a[0]) / (b[0] - a[0])
                d, w, c = [p + (q - p) * t for p, q in zip(a[1:], b[1:])]
                return [(d, w - c), (d - c, w), (-d + c, w), (-d, w - c), (-d, -w + c), (-d + c, -w), (d - c, -w), (d, -w + c)]
    return at


HULL = Shell(ring_at(CABIN), .10, [q[0] for q in CABIN[1:-1]])
STAGE = Shell(ring_at(BASE), .10)


class Upright(Body):
    """Takes parts drawn on a shell (lying down) and stands them up."""

    def stand(self):
        self.points = [np.concatenate(self.points) @ STAND[:3, :3].T]
        return self

    def join(self, other):
        off = self.count
        self.points += other.points
        self.count += other.count
        self.faces += [tuple(i + off for i in f) for f in other.faces]
        self.part += [k + self.parts for k in other.part]
        self.parts += other.parts
        for name in ('uvs', 'finish', 'tint', 'dirt', 'wear', 'glow'):
            getattr(self, name).extend(getattr(other, name))
        return self


def lining(b, shell, h0, h1, h, design='ribs2', finish='dark', facets=range(8)):
    for j in facets:
        P = []
        for x in (h0, h1):
            q = skin.ring_offset(shell.ring_at(x), h)
            P += [(x, *q[j]), (x, *q[(j + 1) % 8])]
        P = np.array(P)
        f = (0, 2, 3, 1)
        if np.cross(P[2] - P[0], P[1] - P[0]) @ (P.mean(0) * [0, 1, 1]) < 0:
            f = f[::-1]
        b.add((P, [f], None), finish)


def out(shell, h, u, off=0., spin=0):
    """Seat on the standing lander: x up the wall, z outwards."""
    return STAND @ shell.seat(h, u, off, spin)


def cabin():
    c = Upright('lander', seed=61)
    T, D = .05, -.10
    for a, e in zip(CABIN, CABIN[1:]):
        lining(c, HULL, a[0], min(e[0], 5.18), D)            # low enough for the docking claws to swing over
    w = lambda h, j: float(HULL.widths(h)[j % 8])
    fine = dict(corner=.03, edge=.014, cell=.42, wear=.02)

    def put(line, holes=(), finish='hull', studs=True, both=False, **more):
        side = lambda q: [(x, 15 - u) for x, u in q]
        for k, h in ((line, holes),) + (((side(line), [side(p) for p in holes]),) if both else ()):
            armour(c, HULL, k, T, D - .012, holes=h, finish=finish, **{**fine, **more})
            if studs:
                cx, cu = np.mean([p[0] for p in k]), np.mean([p[1] for p in k])
                for x, u in k:
                    d = A(cx - x, (cu - u) * w(x, int(u) % 8))
                    d = unit(A(math.copysign(1, d[0]), math.copysign(1, d[1]))) * .085
                    m = HULL.seat(x + d[0], u + d[1] / w(x, int(u) % 8), T - .003)
                    c.add(lug(.014, 7), 'steel', m @ UP)
    # Front corners: one plate each, cut for a big window.
    for s in (1, -1):
        k = (lambda u: 8 + u) if s > 0 else (lambda u: 7 - u)
        u0, u1 = .02, 1.10
        line = [(2.58, k(u0)), (4.86, k(u0 + .02)), (4.86, k(u1)), (2.58, k(u1 - .02))]
        lo, hi, a, e = 3.92, 4.62, .20, .82
        hole = [(lo, k(a)), (hi, k(a + .05)), (hi, k(e - .05)), (lo, k(e))]
        put(line, [hole], studs=True, bend_steps=3)
        m = HULL.seat((lo + hi) / 2, k(.51), 0)
        q = [((np.array(HULL.point(x, u)) - m[:3, 3]) @ m[:3, :3])[:2] for x, u in hole]
        q = np.array(q) if _ccw(q) else np.array(q)[::-1]
        pane(c, m, [tuple(p) for p in inset(q, .055)], rim=.05, deep=.05, proud=.075, step=.17)
    # Sides and back, the back with a lid for the crew's air supply.
    for s in (1, -1):
        k = (lambda u: u) if s > 0 else (lambda u: 7 - u)
        put([(2.58, k(1.18)), (4.86, k(1.18)), (4.86, k(2.45)), (2.58, k(2.45))], [[(2.78, k(1.27)), (3.44, k(1.27)), (3.44, k(1.73)), (2.78, k(1.73))]])
    put([(2.58, 2.55), (4.86, 2.55), (4.86, 4.45), (2.58, 4.45)])
    # Roof slope: four plates running up to the docking ring.
    for u0, u1 in ((6.56, 8.44), (.56, 2.44), (2.56, 4.44), (4.56, 6.44)):
        armour(c, HULL, [(4.98, u0), (5.17, u0), (5.17, u1), (4.98, u1)], T, D - .012, finish='hull', **fine)
    for h, lo, hi in ((2.50, D, .07), (4.92, D, .012)):
        skin.hoop(c, HULL.ring_at, [(h - .05, lo), (h - .05, hi - .012), (h - .038, hi), (h + .038, hi), (h + .05, hi - .012), (h + .05, lo)], 'iron', 'metal')
    b = Upright('lander', seed=62)
    b.join(c.stand())
    door(b)
    # Corner lines from the control jets down to the tanks.
    for s in (-1, 1):
        for h0, h1, u, r in ((2.6, 4.8, 1.14, .020), (2.6, 4.8, 2.50, .020)):
            v = (lambda u: u) if s > 0 else (lambda u: 7 - u)
            b.add(tube([(STAND @ np.r_[HULL.point(h, v(u), -.03), 1])[:3] for h in np.linspace(h0, h1, 5)], r, 6, caps=False, steps=1), 'copper')
    return b


def door(b):
    """Front hatch: coaming, thick leaf, porthole, and a small porch above the ladder."""
    z = lambda y: float(np.interp(y, [q[0] for q in CABIN], [q[1] for q in CABIN]))
    y0, y1 = 2.70, 4.70
    lean = math.degrees(math.atan2(z(3.05) - z(4.70), 1.65))
    m = move(0, 3.70, z(3.70) + .012) @ turn('x', -lean)
    b.add(plate(rect(1.12, 2.14, .20), .24, .02, holes=[rect(.82, 1.84, .14)]), 'iron', m @ move(0, 0, -.14), wear=.1)
    panel(b, m, rect(.84, 1.86, .15), .06, -.12, 'patch', [circle(.135, 18, (0, .56))], cell=.32, edge=.015, wear=.04)
    b.add(plate(rect(.66, .62, .08), .022, .008), 'patch', m @ move(0, -.50, .06), wear=.1, tint=1.03)
    b.add((np.array([(*q, .02) for q in circle(.14, 18, (0, .56))]), [tuple(range(18))], [np.full((18, 2), [100., 380.])]), 'glass', m)
    b.add(torus(.155, .022, 24, 6), 'steel', m @ move(0, .56, .064) @ UP)
    wheel(b, m @ move(.20, .10, .06), .085)
    for y in (-.62, .62):
        b.add(box(.20, .10, .045, .01), 'steel', m @ move(-.42, y, .07))
        b.add(drum(.16, .030, .005, 10, start=-.08), 'bright', m @ move(-.50, y, .11) @ turn('z', 90))
    for y in (-.55, 0, .55):
        b.add(box(.11, .075, .05, .01), 'steel', m @ move(.46, y, .07))
    for q in around(1.12, 2.14, .26, .065, .20):
        b.add(lug(.012, 6), 'steel', m @ move(*q, .098) @ UP)
    # Porch: grating between the sill and the ladder head, rails to hold on the way out.
    front = z(2.62) + .06
    b.add(box(1.18, .05, 2.40 - front, .012), 'iron', move(0, 2.655, front), band='paint')
    for k in range(7):
        b.add(box(1.10, .016, .035, .004), 'steel', move(0, 2.688, front + .03 + k * (2.36 - front) / 7))
    b.add(box(1.18, .06, .012, .003), 'ochre', move(0, 2.655, 2.40), band='hazard')
    for x in (-.60, .60):
        b.add(tube([(x, 2.66, 2.36), (x, 3.42, 2.30), (x, 3.52, z(3.52) + .16), (x, 3.52, z(3.52) + .04)], .020, 8, 'paint', .09, 4, False), 'ochre', wear=.2)
        b.add(tube([(x, 3.08, 2.33), (x, 3.08, z(3.08) + .04)], .014, 6, 'paint', caps=False), 'ochre', wear=.2)


def port_ring(b):
    """Top: a pressure roof and the docking ring, with six catches the ship's claws close on."""
    # The roof stays low under the ring: the claws' toes swing through that gap (joints.py turns them through it).
    lid = [(q[1], q[0]) for q in skin.ring_offset(HULL.ring_at(5.17), -.03)]
    b.add(plate(lid if _ccw(lid) else lid[::-1], .035, .008, closed=True), 'dark', move(0, 5.16, 0) @ turn('x', -90))
    b.add(lathe([(5.10, 1.04), (5.19, 1.02), (5.225, .96), (5.225, .80)], 32, 'paint'), 'hull', turn('z', 90))
    b.add(lathe([(5.16, .70), (5.16, .80), (5.52, .80), (5.52, .98), (5.545, 1.02), (5.625, 1.02), (5.65, .99), (5.65, .80), (5.635, .79), (5.635, .69), (5.65, .68), (5.65, .61), (5.10, .60)], 40), 'steel', turn('z', 90))
    b.add(torus(.74, .022, 40, 6, centre=5.645), 'rubber', turn('z', 90))
    for i in range(6):
        m = turn('y', -i * 60)
        b.add(box(.20, .24, .118, .012), 'iron', m @ move(.90, 5.408, 0) @ np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]]))
        b.add(box(.10, .045, .10, .01), 'ochre', m @ turn('y', 30) @ move(1.0, 5.585, 0) @ turn('y', 90), wear=.3)
    for i in range(18):
        b.add(lug(.014, 6), 'steel', turn('y', i * 20 + 10) @ move(.89, 5.223, 0) @ turn('z', 90))


def stage(b):
    """Descent stage: an open frame of box beams, blankets stretched inside it, four pressure spheres at the corners."""
    c = Upright('lander', seed=63)
    lining(c, STAGE, 1.20, 2.42, -.10, finish='foil')
    for u0 in (7, 1, 3, 5):
        line = [(1.32, u0 + .04), (2.28, u0 + .04), (2.28, u0 + .96), (1.32, u0 + .96)]
        armour(c, STAGE, line, -.03, -.112, finish='foil', corner=.05, edge=.02, cell=.40, band='foil')
    for h in (1.24, 2.36):
        skin.hoop(c, STAGE.ring_at, [(h - .085, -.12), (h - .085, .035), (h - .07, .05), (h + .07, .05), (h + .085, .035), (h + .085, -.12)], 'iron', 'metal', dirt=.04)
    c.stand()
    b.join(c)
    ring = lambda h, k: (STAND @ np.r_[h, *STAGE.ring_at(h)[k], 1])[:3]
    for k in range(8):
        p, q = ring(1.24, k), ring(2.36, k)
        b.add(box(.13, .13, float(np.linalg.norm(q - p)), .02), 'iron', frame(p, (1, 0, 0), q - p) @ move(0, 0, 0))
        n = unit(A(p[0], 0, p[2]))
        for h in (1.24, 2.36):
            m = frame(ring(h, k) + n * .052, (0, 1, 0), n)
            b.add(plate(rect(.30, .30, .07), .02, .006), 'steel', m)
            for g in ((-.09, -.09), (-.09, .09), (.09, -.09), (.09, .09)):
                b.add(lug(.013, 6), 'steel', m @ move(*g, .018) @ UP)
    # Deck under the frame and the plate that shields it from the engine.
    deck = [(q[1], q[0]) for q in STAGE.ring_at(1.2)]
    deck = deck if _ccw(deck) else deck[::-1]
    lay = lambda y: move(0, y, 0) @ turn('x', -90)
    b.add(plate(inset(deck, -.02), .10, .02, closed=True), 'iron', lay(1.08), dirt=.1)
    b.add(plate(inset(deck, .24), .24, .03, closed=True), 'dark', lay(.86), dirt=.2)
    b.add(plate(inset(deck, .0), .06, .015, closed=True), 'iron', lay(2.42))
    # Spheres, each held by a cradle ring and two straps to the corner posts.
    for x in (-1, 1):
        for z in (-1, 1):
            o = move(x * 1.48, 1.86, z * 1.42)
            r = .64
            b.add(lathe([(r * math.sin(a), r * math.cos(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 15)], 28, 'foil'), 'foil', o @ turn('z', 90), dirt=.02)
            d = unit(A(x, 0, z))
            for tilt in (0, 90):
                b.add(lathe([(-.035, r - .01), (-.03, r + .014), (.03, r + .014), (.035, r - .01)], 32), 'steel', o @ frame((0, 0, 0), A(0, 1, 0) if tilt == 0 else d, A(d[2], 0, -d[0])))
            b.add(drum(.10, .085, .012, 14, start=r - .02), 'bright', o @ turn('z', 90))
            for v in (-1, 1):
                side = A(d[2], 0, -d[0]) * v
                strut(b, o[:3, 3] + side * r * .97 + A(0, -.05, 0), o[:3, 3] - d * .42 + side * .66 + A(0, -.52, 0), .035, 'steel', 8, False)
    # Equipment on the four flat sides.
    for x in (-1, 1):
        m = frame((x * 1.735, 1.80, 0), (0, 0, -x), (x, 0, 0))
        b.add(plate(rect(1.20, .92, .08), .05, .012), 'iron', m)
        for k in range(9):
            b.add(box(.030, .74, .14, .006), 'steel', m @ move(-.46 + k * .058, 0, .05))
        b.add(box(.52, .74, .20, .03), 'patch', m @ move(.28, 0, .05))
        b.add(plate(rect(.44, .64, .06), .02, .007), 'patch', m @ move(.28, 0, .25), tint=1.04, wear=.05)
        for g in around(.44, .64, .20, .04, .06):
            b.add(lug(.011, 6), 'steel', m @ move(.28 + g[0], g[1], .27) @ UP)
        b.add(tube([(.28, -.38, .16), (.28, -.62, .16), (.05, -.66, .10), (.05, -.66, -.1)], .028, 7, caps=False), 'rubber', m)
    m = frame((0, 1.80, 1.585), (1, 0, 0), (0, 0, 1))
    b.add(plate(rect(1.50, .90, .10), .05, .012), 'iron', m)
    panel(b, m, rect(1.32, .74, .08), .10, .02, 'patch', cell=.35, edge=.014, wear=.03)
    # Back: two air bottles and the exchanger that serves them.
    for x in (-.42, .42):
        q = move(x, 0, -1.86)
        b.add(lathe([(2.62, 0), (2.62, .10), (2.68, .19), (2.80, .245), (3.98, .245), (4.10, .19), (4.16, .10), (4.16, 0)], 20, 'paint'), 'patch', q @ turn('z', 90), wear=.04)
        for h in (2.95, 3.85):
            b.add(lathe([(h - .04, .243), (h - .035, .262), (h + .035, .262), (h + .04, .243)], 20), 'iron', q @ turn('z', 90))
            b.add(box(.34, .09, .34, .015), 'iron', move(x, h, -1.42) @ turn('x', 180))
        b.add(drum(.10, .045, .006, 10, start=4.15), 'bright', q @ turn('z', 90))
        b.add(tube([(x, 4.24, -1.86), (x, 4.34, -1.86), (x * .35, 4.36, -1.70), (x * .35, 4.36, -1.30)], .022, 7, 'metal', .06, 4, False), 'copper')
    b.add(box(1.50, .10, .16, .02), 'iron', move(0, 2.62, -1.62) @ turn('x', 180), band='paint')


def legs(b):
    """Like a forestry machine: a boxed arm from the frame, a shock strut through its end, two rods that stop it swinging."""
    for x in (-1, 1):
        for z in (-1, 1):
            hip, knee, foot = A(x * 1.12, 1.00, z * 1.02), A(x * 2.34, 1.30, z * 2.09), A(x * 2.95, .36, z * 2.65)
            d = unit(knee - hip)
            n = float(np.linalg.norm(knee - hip))
            side = unit(np.cross(A(0, 1, 0), d))
            m = frame(hip, d, np.cross(d, side))
            arm = [(0, -.21), (n * .55, -.17), (n - .10, -.13), (n - .10, .13), (n * .55, .17), (0, .21)]
            b.add(plate(arm, .30, .035, closed=True), 'hull', m @ move(0, 0, -.15), wear=.14, dirt=.05)
            b.add(plate([(.14, -.13), (n * .52, -.10), (n * .52, .10), (.14, .13)], .03, .008), 'hull', m @ move(0, 0, .15), wear=.12, tint=1.03)
            b.add(box(.34, .52, .46, .04, True), 'iron', m @ move(-.02, 0, 0))
            b.add(drum(.62, .085, .012, 14, start=-.31), 'bright', m @ move(.06, 0, 0) @ turn('z', 90))
            # Shock strut: cylinder clamped in the arm's end, bright rod down to the ball in the pad.
            t = unit(foot - knee)
            q = frame(knee, t, np.cross(t, side))
            b.add(lathe([(-.52, 0), (-.52, .10), (-.48, .125), (-.20, .125), (-.19, .16), (.20, .16), (.21, .125), (.44, .125), (.45, .150), (.54, .150), (.555, .10), (.555, .08)], 20), 'iron', q)
            b.add(box(.30, .40, .40, .035, True), 'steel', q)
            b.add(lathe([(.50, .078), (1.19, .078), (1.19, 0)], 18), 'bright', q, dirt=-.15)
            b.add(tube([q[:3, 3] + q[:3, :3] @ A(-.40, .13, 0), q[:3, 3] + q[:3, :3] @ A(-.40, .24, 0), q[:3, 3] + q[:3, :3] @ A(.10, .26, 0), m[:3, 3] + m[:3, :3] @ A(n * .55, .12, .17), m[:3, 3] + m[:3, :3] @ A(.10, .12, .20)], .020, 7, 'metal', .10, 4, False), 'rubber')
            low = knee + t * .50
            for v in (-1, 1):
                root = A(x * (1.52 if v > 0 else .62), .98, z * (.50 if v > 0 else 1.44))
                strut(b, root, low + side * .0, .036, 'steel', 9)
                b.add(box(.18, .18, .16, .02, True), 'iron', frame(root, low - root, (0, 1, 0)))
            b.add(drum(.24, .175, .02, 18, start=.40), 'iron', q)
            # Pad: spun dish with ribs, free to tilt on its ball.
            o = move(*foot)
            b.add(lathe([(.10 * math.sin(a), .10 * math.cos(a)) for a in np.linspace(-1.3, 1.5, 8)], 16), 'bright', o @ turn('z', 90))
            pad = move(foot[0], 0, foot[2]) @ turn('z', 90)
            b.add(lathe([(.115, 0), (.115, .34), (.15, .47), (.215, .555), (.255, .565), (.255, .53), (.205, .50), (.185, .34), (.185, .17), (.30, .14), (.31, .11), (.31, 0)], 32), 'iron', pad, dirt=.15)
            for k in range(8):
                a = k * math.tau / 8
                b.add(plate([(.15, 0), (.50, 0), (.50, .045), (.15, .115)], .025, .005, closed=True), 'steel', move(foot[0], .185, foot[2]) @ turn('y', math.degrees(a)) @ move(0, 0, -.0125))


def drive(b):
    """Descent engine on its gimbal, and the eight cold-gas jets exactly where the flight code fires them."""
    down = turn('z', -90)
    seg = 40
    prof = [(-.98, .19), (-.86, .185), (-.74, .30), (-.62, .43), (-.50, .55), (-.42, .64), (-.38, .70)]
    at = lambda x: float(np.interp(x, [p[0] for p in prof], [p[1] for p in prof]))
    b.add(lathe(prof, seg, 'tubes', 110), 'bell', down, dirt=.1)
    b.add(lathe([(x, r - .022) for x, r in prof[::-1]], seg), 'bell', down, tint=.62, dirt=.4)
    b.add(lathe([(-.40, .67), (-.40, .73), (-.375, .735), (-.375, .67)], seg), 'steel', down, dirt=.1)
    for x in (-.70, -.56, -.46):
        b.add(lathe([(x - .012, at(x) - .01), (x - .012, at(x) + .032), (x + .012, at(x) + .036), (x + .012, at(x) - .01)], seg), 'steel', down)
    b.add(lathe([(-1.10, .30), (-1.04, .30), (-1.0, .24), (-.96, .20), (-.86, .205)], 24), 'iron', down)
    b.add(lathe([(-.885, .50), (-.875, .78), (-.855, .80), (-.84, .78), (-.84, .46)], seg), 'iron', down, dirt=.15)
    for j in L['jets']:
        if not j['nozzle']:
            continue
        p, d = A(*j['position']), unit(A(*j['direction']))
        m = frame(p, np.cross(d, A(0, 0, 1) if abs(d[2]) < .8 else A(1, 0, 0)), d)
        b.add(lathe([(-.20, .040), (-.17, .040), (-.13, .034), (-.06, .068), (0, .088), (.004, .083), (-.05, .060), (-.12, .022), (-.13, 0)], 16), 'bell', m @ UP, dirt=.2)
        b.add(drum(.10, .062, .01, 12, start=-.29), 'iron', m @ UP)
        if j['kind'] == 'brake':
            # An arm off the cabin's foot ring carries each braking jet above the spheres.
            back, root = p - d * .29, A(j['side'] * 1.20, 2.56, j['front'] * 1.08)
            q = frame(back, A(j['side'], 0, j['front']), d)
            b.add(box(.24, .24, .12, .025), 'patch', q @ move(0, 0, -.10), dirt=.1)
            e = back - d * .06
            b.add(box(.15, .13, float(np.linalg.norm(e - root)), .02), 'iron', frame(root, (0, 1, 0), e - root))
        else:
            continue
    for x in (-1, 1):
        # Side pods: gas valves behind one lid, seated in the opening of the side plate.
        m = frame((x * 1.69, 3.10, 0), (0, 0, -x), (x, 0, 0))
        b.add(box(1.34, .60, .14, .03), 'iron', m @ move(0, 0, -.08))
        b.add(plate(rect(.62, .50, .07), .09, .02), 'patch', m @ move(0, 0, .05), wear=.05)
        for g in around(.62, .50, .22, .05, .07):
            b.add(lug(.012, 6), 'steel', m @ move(*g, .138) @ UP)


def rigging(b):
    """Cassette for the ladder, the dish, the beacon mast."""
    for x in (-1, 1):
        b.add(plate([(-.17, 0), (.17, 0), (.17, .86), (.10, 1.0), (-.17, 1.0)], .07, .012, closed=True), 'hull', move(x * .66 + .035, 1.68, 2.22) @ turn('y', -90) @ np.diag([1., 1, 1, 1]), wear=.12)
        b.add(box(.12, .14, .50, .02), 'iron', move(x * .66, 1.80, 1.58))
        b.add(box(.12, .14, .50, .02), 'iron', move(x * .66, 2.40, 1.58))
        b.add(box(.08, .16, .035, .008), 'ochre', move(x * .66, 1.80, 2.39), wear=.3)
    b.add(drum(1.18, .045, .006, 12, start=-.59), 'bright', move(0, 2.60, 2.25))
    b.add(box(.22, .14, .18, .02), 'dark', move(.44, 2.55, 2.02))
    # Dish: a bracket on the right-hand wall, elevation pin, reflector.
    p = A(1.94, 4.95, -.68)
    wall = out(HULL, 4.52, 1.62, .05)
    b.add(plate(rect(.34, .34, .07), .03, .008), 'iron', wall)
    for g in ((-.12, -.12), (-.12, .12), (.12, -.12), (.12, .12)):
        b.add(lug(.014, 6), 'steel', wall @ move(*g, .028) @ UP)
    o = wall[:3, 3] + wall[:3, 2] * .02
    pin = p - A(0, math.cos(.55), math.sin(.55)) * .13
    for v in (-.10, .10):
        strut(b, o + wall[:3, 0] * v, pin, .026, 'steel', 8, False)
    b.add(drum(.20, .045, .006, 12, start=-.10), 'iron', move(*pin))
    m = move(*p) @ turn('x', math.degrees(.55)) @ turn('x', -90)
    b.add(drum(.10, .07, .01, 14, start=-.14), 'iron', m @ UP)
    dish(b, m, .38, .13)
    foot = A(-1.02, 4.88, -.66)
    b.add(lathe([(-.03, .09), (.02, .09), (.03, .05), (.12, .035), (.12, 0)], 14), 'iron', move(*foot) @ turn('z', 90))
    b.add(tube([foot, foot + A(-.06, .55, 0), foot + A(-.06, 1.26, 0)], lambda t: .024 - .012 * t, 7, radius=.1, steps=2), 'steel')
    b.add(drum(.09, .034, .008, 12, start=1.25), 'red', move(foot[0] - .06, foot[1], foot[2]) @ turn('z', 90))
    for u in (.24, 6.76):
        lamp(b, out(HULL, 2.72, u, .046), .055)


def ladder(k):
    b = Body(f'ladder{k + 1}', seed=70 + k)
    w = 1.08 - k * .14
    for s in (-1, 1):
        b.add(box(.045, .88, .085, .010, True), 'steel', move(s * w / 2, -.44, 0))
        b.add(box(.075, .13, .11, .012, True), 'iron', move(s * w / 2, -.08, 0))
        b.add(box(.060, .05, .10, .010, True), 'rubber', move(s * w / 2, -.86, 0))
    for r in range(3):
        y = -.15 - r * .28
        b.add(tube([(-w / 2, y, 0), (w / 2, y, 0)], .023, 8, caps=False), 'steel')
        b.add(box(w - .12, .016, .085, .004, True), 'ochre', move(0, y + .026, .012), wear=.35)
    return b


def dock():
    """The ship's side: a thrust ring let into the belly, a neck on six legs, claw pivots round the mating face."""
    b = Body('dock', seed=81)
    v = turn('z', 90)
    b.add(lathe([(7.55, 2.66), (7.00, 2.66), (6.93, 2.58), (6.93, 1.98), (7.00, 1.90), (7.30, 1.84), (7.42, 1.70), (7.42, .78)][::-1], 56), 'iron', v, dirt=.1)
    for i in range(24):
        b.add(lug(.045, 7), 'steel', turn('y', i * 15) @ move(2.28, 6.935, 0) @ turn('z', -90))
    b.add(lathe([(5.65, .61), (5.65, .68), (5.665, .69), (5.665, .79), (5.65, .80), (5.65, .99), (5.675, 1.02), (5.755, 1.02), (5.78, .98), (5.78, .84), (5.95, .82), (6.10, .82), (6.12, .90), (6.38, .90), (6.40, .82), (7.20, .82), (7.30, .95), (7.45, .98)], 44), 'steel', v, dirt=.05)
    b.add(lathe([(7.60, .65), (5.80, .65), (5.70, .612), (5.65, .610)], 40, 'paint'), 'patch', v)
    b.add(torus(.74, .022, 40, 6, centre=5.655), 'rubber', v)
    for x in (-1, 1):
        b.add(tube([(x * .66, 5.90, 0), (x * .622, 5.94, 0), (x * .622, 7.22, 0), (x * .66, 7.26, 0)], .015, 7, 'paint', .03, 2, False), 'ochre')
    q = L['capture']
    for i in range(6):
        m = turn('y', -i * 60)
        b.add(box(.52, .40, .22, .03), 'iron', m @ move(.98, 6.18, 0) @ np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]]))
        for s in (-1, 1):
            cheek = [(-.15, -.10), (.10, -.12), (.15, 0), (.12, .24), (-.15, .24)]
            b.add(plate(cheek, .07, .010, closed=True), 'steel', m @ move(q['pivotRadius'], q['pivotY'], s * .165 - .035), wear=.05)
        b.add(drum(.50, .055, .008, 12, start=-.25), 'bright', m @ move(q['pivotRadius'], q['pivotY'], 0) @ turn('y', 90))
        b.add(plate([(.80, 6.30), (1.10, 6.30), (1.43, 6.44), (1.43, 6.57), (1.27, 6.60), (.80, 6.78)], .16, .02, closed=True), 'iron', m @ move(0, 0, -.08))
        b.add(drum(.30, .045, .006, 12, start=-.15), 'bright', m @ move(1.35, 6.50, 0) @ turn('y', 90))
        # Legs between the claws take the push of docking up into the ring.
        k = turn('y', -i * 60 - 30)
        p = lambda r, y, z: (k @ A(r, y, z, 1))[:3]
        for z in (-.24, .24):
            strut(b, p(2.10, 7.00, z * 2.2), p(.92, 6.25, z * .6), .062, 'steel', 9)
        b.add(box(.42, 1.30, .10, .02), 'iron', k @ move(2.12, 7.00, 0) @ turn('x', 90) @ turn('z', 0))
    for a in (30, 210):
        lamp(b, turn('y', a) @ move(2.42, 6.94, 0) @ turn('x', 90), .12)
    b.add(tube([(1.9, 7.0, 1.0), (1.55, 6.55, .85), (1.05, 6.45, .60), (.68, 6.5, .38)], .045, 8, 'metal', .3, 5), 'rubber')
    b.add(tube([(-1.9, 7.0, -1.0), (-1.5, 6.5, -.9), (-1.05, 6.42, -.66), (-.68, 6.5, -.38)], .035, 8, 'metal', .3, 5), 'ochre')
    return b


def claws():
    hook = Body('claw', seed=91)
    line = [(-.09, .09), (.09, .09), (.115, 0), (.10, -.60), (.02, -.72), (-.29, -.72), (-.31, -.70), (-.31, -.655), (-.10, -.645), (-.075, -.60)]
    hook.add(plate(line, .22, .018, closed=True), 'steel', move(0, 0, -.11), wear=.1)
    hook.add(plate([(-.03, -.10), (.055, -.10), (.045, -.54), (-.03, -.54)], .016, .005), 'iron', move(0, 0, .11))
    hook.add(plate([(-.03, -.10), (.055, -.10), (.045, -.54), (-.03, -.54)], .016, .005), 'iron', move(0, 0, -.11) @ turn('y', 180) @ np.diag([-1., 1, 1, 1]))
    hook.add(box(.20, .012, .20, .003), 'ochre', move(-.19, -.648, -.10), wear=.4)
    barrel = Body('clawBarrel', seed=92)
    barrel.add(lathe([(-.145, 0), (-.145, .065), (-.13, .088), (.09, .088), (.10, .098), (.135, .098), (.145, .07), (.145, 0)], 16), 'iron', turn('z', 90))
    rod = Body('clawRod', seed=93)
    rod.add(lathe([(-.5, 0), (-.5, .036), (.5, .036), (.5, 0)], 12), 'bright', turn('z', 90))
    return [hook, barrel, rod]


def bodies():
    before = kit.PX, armour_.PX, skin.PX
    for m in (kit, armour_, skin):
        m.PX = FINE
    try:
        b = cabin()
        port_ring(b)
        stage(b)
        legs(b)
        drive(b)
        rigging(b)
        body = Body('lander')
        body.__dict__.update({k: v for k, v in b.__dict__.items()})
        return [body, *[ladder(k) for k in range(3)], dock(), *claws()]
    finally:
        kit.PX, armour_.PX, skin.PX = before


def scene(b):
    rungs = [(f'ladder{k + 1}', move(0, 2.65, 2.25 + k * .10)) for k in range(3)]
    return [('lander', rungs), *[(n, [('lander', np.linalg.inv(m))]) for n, m in rungs], ('dock', []), ('claw', []), ('clawBarrel', []), ('clawRod', [])]


def spec():
    marks = []

    def put(key, node, m, width, x=0, y=0):
        q = m @ move(x, y, 0)
        marks.append(dict(key=key, on=node, width=width, at=[round(float(v), 5) for v in q[:3].ravel()]))
    upright = lambda h, u: (lambda m: frame(m[:3, 3], np.cross(A(0, 1, 0), m[:3, 2]), m[:3, 2]))(out(HULL, h, u, .0505))
    for u in (1.5, 5.5):
        put('barramundi', 'lander', upright(3.80, u + (.10 if u < 4 else -.10)), 1.12)
    put('rcs', 'lander', upright(2.70, 1.5), .30)
    put('rcs', 'lander', upright(2.70, 5.5), .30)
    put('service', 'lander', upright(4.45, 3.5), .34)
    put('pressure', 'lander', upright(3.62, 0.5), .30)
    put('connector', 'lander', frame((0, 1.92, 1.686), (1, 0, 0), (0, 0, 1)), .34)
    return dict(marks=marks)
