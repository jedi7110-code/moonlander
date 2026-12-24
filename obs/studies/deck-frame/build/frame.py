"""What carries the three decks: riveted edge beams, ceilings with their services, the keel, the roof edge, two great posts.

Metres, x along the cabin, y up, the viewer at +z. The floors, the aisle, the ladder and the sloped window wall in front
of it stay as they are: nothing here comes below y+2.40 in the aisle or in front of that wall's inner face.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../stair-tower/build'))
import shop
import tower
from kit import A, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, flange, panel, strip, wheel
from tower import channel, hat, rivets, span, under
shop.kit.FINISH.update(ceil=(0x8d8979, 0, .72, .22, .16), hull2=(0x5b5a50, .10, .62, .36, .30), wine=(0x55201a, 0, .56, .30, .20), vessel=(0x7e7a6a, .15, .56, .44, .30))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

REACH = .9
DECK, EDGE, FACE = 3.392, 2.55, 2.84                    # storey height, floor edge, front of the edge beams
front = lambda x, y, z=FACE: frame((x, y, z), (1, 0, 0), (0, 0, 1))


# ------------------------------------------------------------------ edge beams
def louvre(b, m, w, h, n=6):
    b.add(box(w + .01, h + .01, .004, .001), 'black', m @ move(0, 0, -.0095))
    for k in range(n):
        b.add(box(w, h / n * .92, .004, .001), 'hull2', m @ move(0, -h / 2 + (k + .5) * h / n, .002) @ turn('x', 40))


def beam(b, stops, kinds, y, h=.38, z=FACE, back=2.62, lip=True):
    """Box beam in long painted panels with bolted straps over the joints. kinds: what each panel carries."""
    x0, x1, mid = stops[0], stops[-1], y - .015 - h / 2
    b.add(box(x1 - x0, h - .02, z - .035 - back, .004, base=True), 'girder', move((x0 + x1) / 2, mid, (z - .035 + back) / 2))
    for dy, t, out in ((h / 2 - .017, .034, .012), (-h / 2 + .016, .032, .020)):
        span(b, (x0, mid + dy, z - .025), (x1, mid + dy, z - .025), [(-.030 - out, -t / 2), (.030, -t / 2), (.030, t / 2), (-.030 - out, t / 2)], 'girder', step=.35, wear=.50 if dy > 0 else .25)
    if lip:                                             # cover plate from the floor edge out to the beam
        strip(b, frame(((x0 + x1) / 2, y - .017, (EDGE + z) / 2 + .002), (1, 0, 0), (0, 1, 0)), x1 - x0, z - EDGE + .02, .008, 'deck', 'metal', max(6, int((x1 - x0) / .5)), lambda t: .2)
    tall, m = h - .078, front(0, mid, z - .030)
    for i, (a, c) in enumerate(zip(stops, stops[1:])):
        w, q, kind = c - a - .104, m @ move((a + c) / 2, 0, 0), kinds[i] if i < len(kinds) else ''
        holes = {'grip': [rect(.24, .060, .022, (0, 0))], 'vent': [rect(.52, .17, .02, (0, 0))], 'grips': [rect(.24, .060, .022, (-w * .33, 0)), rect(.24, .060, .022, (w * .33, 0))]}.get(kind, [])
        panel(b, q, rect(w, tall), .016, -.002, 'fascia', holes, corner=.0, edge=.007, cell=.46, wear=.10, rim=.55, dirt=.05, tint=1 + .05 * math.sin(a * 3.7 + y))
        n = max(2, round(w / .24))
        rivets(b, q @ move(0, 0, .016), [(-w / 2 + .034 + (w - .068) * k / n, s * (tall / 2 - .027)) for k in range(n + 1) for s in (-1, 1)], .012)
        for hole in holes:
            cx, cy = np.mean(hole, 0)
            if kind == 'vent':
                louvre(b, q @ move(cx, cy, .004), .50, .15)
            else:
                b.add(box(.25, .070, .004, .001, base=True), 'pit', q @ move(cx, cy, -.001))
                b.add(tube([(-.10, 0, .003), (.10, 0, .003)], .0085, 7, caps=False), 'steel', q @ move(cx, cy, .005))
        if kind == 'door':                              # service lid with four quarter-turn locks
            panel(b, q @ move(w * .22, 0, .016), rect(.62, tall - .10), .010, -.002, 'fascia', corner=.02, edge=.005, cell=.2, wear=.14, rim=.6, tint=.94)
            for sx in (-1, 1):
                for sy in (-1, 1):
                    p = q @ move(w * .22 + sx * .27, sy * (tall / 2 - .085), .026)
                    b.add(drum(.006, .017, .002, 12), 'steel', p @ UP)
                    b.add(box(.024, .005, .003, .0005), 'black', p @ move(0, 0, .006) @ turn('z', 30 * sx * sy))
        if kind == 'patch':                             # an old repair, riveted on and never painted to match
            panel(b, q @ move(-w * .18, -.01, .016) @ turn('z', -1.2), rect(.46, tall - .09), .006, -.002, 'ceil', corner=.02, edge=.003, cell=.2, wear=.12, rim=.5)
            rivets(b, q @ move(-w * .18, -.01, .022) @ turn('z', -1.2), [(sx * (.23 - .025) * f, sy * (tall / 2 - .07)) for sx in (-1, 1) for sy in (-1, 1) for f in (.33, 1)], .009)
    for k, x in enumerate(stops):
        x_ = x + (.050 if k == 0 else -.050 if k == len(stops) - 1 else 0)
        panel(b, m @ move(x_, 0, 0), rect(.094, tall + .016), .028, -.002, 'fascia', corner=.006, edge=.006, cell=.2, wear=.20, rim=.65, tint=.96)
        for dy in (-.36, -.12, .12, .36):
            b.add(nut(.0165, .012), 'steel', m @ move(x_, dy * tall, .028) @ turn('z', k * 23 + dy * 90))


def runner(b, x0, x1, y, saddles, r=.085, z=2.95, finish='vessel'):
    """The big line under an edge beam. Both ends turn up behind it; cast saddles hang it from the beam."""
    yy, s = y - .492, 1 if x1 > x0 else -1
    b.add(tube([(x0, y - .32, 2.76), (x0, yy, 2.80), (x0 + s * .20, yy, z), (x1 - s * .20, yy, z), (x1, yy, 2.80), (x1, y - .32, 2.76)], r, 18, 'metal', radius=.13, steps=5, caps=False), finish, wear=.10, dirt=.10)
    for i, x in enumerate(saddles):
        m = move(x, yy, z)
        b.add(lathe([(-.066, r + .001), (-.060, r + .013), (-.046, r + .013), (-.040, r + .007), (-.014, r + .007), (-.008, r + .018), (.008, r + .018), (.014, r + .007), (.040, r + .007), (.046, r + .013), (.060, r + .013), (.066, r + .001)], 18), 'girder', m, wear=.2)
        b.add(box(.15, .040, .10, .006, base=True), 'girder', m @ move(0, r + .012, 0), wear=.2)
        b.add(plate([(-.075, 0), (.075, 0), (.075, .22), (.045, .27), (-.045, .27), (-.075, .22)], .016, .003, closed=True), 'girder', m @ move(0, r + .005, -.095), wear=.25)
        for sx in (-1, 1):
            b.add(nut(.013, .010), 'steel', m @ move(sx * .045, r + .20, -.079))
            b.add(nut(.013, .010), 'steel', m @ move(sx * .050, r + .032, .025) @ UP @ turn('y', 90))
    for a, c in zip(saddles, saddles[1:]):              # bolted joints, one between every second pair of saddles
        if int(round(a * 7)) % 2:
            flange(b, frame(((a + c) / 2, yy, z), (1, 0, 0), (0, 0, 1)), r, 'girder', 8, .020)


def deckedge(b, y, left, right, kinds, lines):
    beam(b, left, kinds[0], y)
    beam(b, right, kinds[1], y)
    # Across the ladder the beam steps back and carries the deck's name.
    beam(b, [left[-1] - .02, right[0] + .02], ['name'], y, h=.34, z=2.76)
    for x0, x1, saddles in lines:
        runner(b, x0, x1, y, saddles)


# -------------------------------------------------------------------- ceilings
BAYS = [x for x in (-11.8 + 1.52 * k for k in range(16)) if x < 12.5 and abs(x) >= 1.265]
LAMPS = [-10.3, -7.35, -4.4, -1.65, 1.75, 4.3, 7.6, 10.9]


def lamphouse(b, x, y, hung):
    """Tray round the work light: sloped cheeks, rolled frame, three guard bars. The lens itself is lit by the cabin."""
    top, z = y + 2.876, .37
    ring = lambda w, d, h: [(sx * w / 2, h, sz * d / 2) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    b.add(shop.loft([[(x + p[0], p[1], z + p[2]) for p in ring(w, d, h)] for w, d, h in ((.62, .28, top), (.66, .32, top - .05), (.88, .50, y + 2.735))], closed=False), 'fascia', wear=.12)
    b.add(box(.64, .012, .30, .002, base=True), 'girder', move(x, top - .004, z))
    m = under(x, y + 2.735, z)
    b.add(plate(rect(.93, .55, .03), .042, .008, holes=[rect(.735, .345, .015)], closed=True), 'fascia', m, wear=.30)
    for dx in (-.27, 0, .27):
        b.add(tube([(x + dx, y + 2.688, z - .19), (x + dx, y + 2.668, z - .15), (x + dx, y + 2.668, z + .15), (x + dx, y + 2.688, z + .19)], .008, 7, radius=.02), 'steel')
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.add(nut(.010, .007), 'steel', m @ move(sx * .41, sz * .225, .042))
    if hung:
        for dx in (-.24, .24):
            b.add(tube([(x + dx, top - .01, z), (x + dx, y + hung, z)], .010, 7, caps=False), 'steel')
    else:
        b.add(tube([(x + .10, top - .02, z - .10), (x + .10, y + 2.850, z - .20), (x + .10, y + 2.850, -.62)], .010, 7, 'paint', radius=.04), 'girder')


def festoon(b, x0, x1, y, z, sag, count=7, seed=1, boxes=True):
    """Heavy cables slung in one bundle between two cast glands: every one a little longer than the last."""
    rng = np.random.default_rng(seed)
    sizes = [.034, .029, .036, .026, .031, .022, .028, .019][:count]
    looks = ['rubber', 'rubber', 'rubber', 'rubber', 'wine', 'rubber', 'dark', 'rubber']
    for i, r in enumerate(sizes):
        a0, ring, extra = i * 2.4 + rng.uniform(-.3, .3), .030 + .013 * i, rng.uniform(.0, .11) + .012 * i
        pts = []
        for t in np.linspace(0, 1, 13):
            hang = (sag + extra) * (1 - (2 * abs(t - .5)) ** 2.1)
            grip = min(1, min(t, 1 - t) * 6)
            pts.append((x0 + (x1 - x0) * t, y - hang + ring * grip * math.sin(a0 + 2.6 * t), z + ring * grip * math.cos(a0 + 2.6 * t)))
        b.add(shop.rope(pts, r, 8), looks[i], tint=1.5 if looks[i] == 'rubber' else 1)
    for t in (.22, .43, .64, .83):
        hang = (sag + .06) * (1 - (2 * abs(t - .5)) ** 2.1)
        d = A(x1 - x0, -(sag + .06) * (-4.2 * abs(2 * t - 1) ** 1.1 * math.copysign(1, t - .5)), 0)
        b.add(torus(.088, .008, 12, 4, 'paint'), 'girder', frame((x0 + (x1 - x0) * t, y - hang, z), d, (0, 0, 1)))
    if boxes:
        for x, s in ((x0, 1), (x1, -1)):
            m = move(x - s * .06, y + .01, z)
            b.add(box(.17, .22, .22, .018, base=True), 'fascia', m, wear=.22)
            b.add(lathe([(0, .098), (.030, .098), (.045, .086), (.075, .080), (.075, 0)], 16, 'paint'), 'girder', m @ move(s * .080, -.01, 0) @ (np.eye(4) if s > 0 else turn('y', 180)))
            for dy in (-.07, .07):
                for dz in (-.07, .07):
                    b.add(nut(.009, .007), 'steel', m @ move(0, dy, .110) @ move(dz, 0, 0))


def services(b, y, slab, seed):
    """The strip of ceiling along the front: one big line, two small ones, a tray of cables, all on common hangers."""
    main, z = y + 2.935, 1.80
    for s in (-1, 1):
        ends = (s * .80, s * 12.93)
        b.add(tube([(ends[0], y + slab + .01, z), (ends[0], main, z), (ends[1], main, z)], .100, 20, 'metal', radius=.17, steps=6, caps=False), 'vessel', wear=.08, dirt=.08)
        for x in np.arange(2.2, 12.6, 2.88):
            flange(b, frame((s * x, main, z), (1, 0, 0), (0, 0, 1)), .100, 'girder', 6, .020)
        for dz, dy, r, finish in ((-.20, .045, .032, 'signal'), (-.29, .045, .032, 'teal'), (.215, .070, .016, 'copper'), (.255, .070, .012, 'steel')):
            b.add(tube([(s * .92, y + slab + .01, z + dz), (s * .92, main + dy, z + dz), (s * 12.86, main + dy, z + dz), (s * 12.86, y + slab + .01, z + dz)], r, 8, 'paint' if finish in ('signal', 'teal') else 'metal', radius=.08, steps=4, caps=False), finish, wear=.08)
        for x in np.arange(1.45, 12.7, 2.24):           # hangers: a channel under the lines, two rods up to the slab
            span(b, (s * x, main - .118, z - .37), (s * x, main - .118, z + .33), [(-.022, -.016), (.022, -.016), (.022, .016), (-.022, .016)], 'girder', step=.4, wear=.2)
            for dz in (-.35, .31):
                b.add(tube([(s * x, main - .15, z + dz), (s * x, y + slab + .004, z + dz)], .009, 6, caps=False), 'steel')
                b.add(nut(.016, .012), 'steel', under(s * x, main - .134, z + dz))
            b.add(torus(.106, .010, 16, 4), 'girder', move(s * x, main, z))


def ceiling(b, y, slab, beams, seed):
    top = y + 2.876
    for i, x in enumerate(BAYS):
        vent = (i + seed) % 5 == 2
        hole = [rect(.70, .34, .03, (0, 1.10))] if vent else []
        m = under(x, top, -.25)
        panel(b, m, rect(1.43, 3.12), .0, -.028, 'ceil', hole, corner=.0, edge=.008, cell=.72, wear=.05, rim=.35, dirt=.04, tint=1 + .04 * math.sin(i * 2.3 + seed))
        for sx in (-1, 1):
            for sz in (-1, 1):
                b.add(lathe([(-.002, .021), (.005, .019), (.007, .012), (.010, 0)], 8), 'steel', m @ move(sx * .655, sz * 1.48, 0) @ UP)
        if vent:
            louvre(b, m @ move(0, 1.10, -.002), .68, .32, 8)
    for x0, x1 in ((BAYS[0] - .73, BAYS[7 if len(BAYS) > 14 else 6] + .73), (BAYS[7] - .73, BAYS[-1] + .73)):
        # Behind the plates, and the angle that closes their front edge up to the slab.
        deep = 3.066 - 2.906 if slab < 3.2 else .14
        b.add(box(x1 - x0, deep, 3.12, .002, base=True), 'pit', move((x0 + x1) / 2, top + .030 + deep / 2, -.25))
        if slab > 3.2:                                  # the top deck's ceiling hangs lower than its roof
            for x in np.linspace(x0 + .3, x1 - .3, 5):
                b.add(box(.05, slab - 3.03, .05, .004, base=True), 'girder', move(float(x), y + (slab + 3.034) / 2, 1.24))
        span(b, (x0, top + .072, 1.306), (x1, top + .072, 1.306), [(-.012, -.075), (.0, -.075), (.0, .115), (-.012, .115)], 'fascia', step=.4, wear=.18)
    for x in beams:
        span(b, (x, top - .034, -.95), (x, top - .034, 1.33), [(-.045, -.034), (.045, -.034), (.045, -.024), (.006, -.024), (.006, .036), (-.006, .036), (-.006, -.024), (-.045, -.024)], 'girder', step=.45, wear=.14)
    # Underside of the slab in front of the plates.
    for x0, x1, n in ((-13.0, -.62, 5), (.62, 13.0, 5)):
        w = (x1 - x0) / n
        for k in range(n):
            panel(b, under(x0 + (k + .5) * w, y + slab - .004, 1.94), rect(w - .02, 1.20), .0, -.010, 'hull2', corner=.0, edge=.005, cell=.80, wear=.04)
    for x in LAMPS:
        lamphouse(b, x, y, slab if x in (-1.65, 7.6) else 0)
    services(b, y, slab, seed)


def rearlines(b, y, galley=False):
    """Red return and steel supply along the rear wall, behind the ladder, on brackets from the ceiling."""
    for r, finish, z, rear, low in ((.055, 'signal', -1.25, -1.92, -1.54), (.075, 'vessel', -.94, -1.72, -1.24)):
        yy = y + 2.6
        path = [(-12.80, yy, z)]
        if galley:
            path += [(-12.2, yy, z), (-11.95, yy, low), (-8.15, yy, low), (-7.9, yy, z)]
        path += [(-.95, yy, z), (-.78, yy, rear), (.78, yy, rear), (.95, yy, z), (12.80, yy, z)]
        b.add(tube(path, r, 12, 'paint' if finish == 'signal' else 'metal', radius=.12, steps=4, caps=False), finish, wear=.07, dirt=.05)
    for x in np.arange(-12.0, 12.1, 2.4):
        if abs(x) < .8:
            continue
        hidden = galley and -11.7 < x < -8.4
        a, c = (-1.62, -1.12) if hidden else (-1.36, -.80)
        m = move(float(x), y + 2.6, 0)
        b.add(box(.040, .022, c - a, .003, base=True), 'girder', m @ move(0, -.088, (a + c) / 2), wear=.2)
        for z, r in ((-1.54 if hidden else -1.25, .055), (-1.24 if hidden else -.94, .075)):
            b.add(torus(r + .005, .007, 14, 4), 'girder', m @ move(0, 0, z))
        for z in (a + .025, c - .025):
            b.add(tube([(float(x), y + 2.50, z), (float(x), y + 2.872, z)], .008, 6, caps=False), 'steel')
            b.add(nut(.013, .010), 'steel', under(float(x), y + 2.501, z))


def cabletray(b, x, y, seed):
    """Between the ribs at the back: a louvred service box with two short leads looped below it."""
    m = frame((x, y + 2.745, -1.13), (1, 0, 0), (0, 0, 1))
    b.add(box(1.04, .25, .28, .012, base=True), 'ceil', m, wear=.12, dirt=.06, tint=.92)
    panel(b, m @ move(0, 0, .140), rect(1.00, .21), .010, -.002, 'ceil', [rect(.50, .12, .015, (-.18, 0))], corner=.015, edge=.004, cell=.2, wear=.14, rim=.5)
    louvre(b, m @ move(-.18, 0, .150), .48, .11, 4)
    for dx in (.20, .33):
        b.add(drum(.012, .016, .002, 10), 'steel' if dx < .3 else 'signal', m @ move(dx, .02, .150) @ UP)
    rng = np.random.default_rng(seed)
    for k in range(3):
        dx, sag, z = .46 - .035 * k, .15 + .045 * k + rng.uniform(0, .03), -1.17 + .040 * k
        pts = [(x - dx + .012 * k, y + 2.64, z)] + [(x + dx * u, y + 2.60 - sag * (1 - abs(u) ** 2.6), z + .012 * math.sin(3 * u + k)) for u in np.linspace(-1, 1, 11)] + [(x + dx - .012 * k, y + 2.64, z)]
        b.add(shop.rope(pts, .019 - .002 * k, 7), 'rubber' if k != 1 else 'dark', tint=1.5 if k != 1 else 1)
    for s in (-1, 1):
        b.add(box(.14, .05, .13, .008, base=True), 'girder', move(x + s * .42, y + 2.61, -1.135), wear=.2)


# ------------------------------------------------------------------------ keel
def vessel(b, x, length, finish, y=-.91, z=.74, r=.28):
    """Service tank slung under the lowest deck. Between the straps it keeps its old girth: the caution stencil lies on it."""
    k = length / 2
    m = move(x, y, z)
    b.add(lathe([(-k - .10, 0), (-k - .095, r * .42), (-k - .05, r * .78), (-k + .02, r * .97), (-k + .06, r), (-k * .33, r), (k * .33, r), (k - .06, r), (k - .02, r * .97), (k + .05, r * .78), (k + .095, r * .42), (k + .10, 0)], 32, 'paint'), finish, m, wear=.10, dirt=.10)
    for s in (-1, 1):
        q = m @ move(s * length * .34, 0, 0)
        b.add(lathe([(-.050, r + .002), (-.046, r + .014), (.046, r + .014), (.050, r + .002)], 32, 'metal'), 'girder', q, wear=.2)
        for dz in (-.24, .24):                          # strap up to the deck beams
            b.add(box(.085, .46, .014, .003, base=True), 'girder', q @ move(0, .36, dz * 1.16), wear=.15)
            b.add(box(.11, .018, .09, .003, base=True), 'girder', q @ move(0, .578, dz * 1.10), wear=.15)
        b.add(lathe([(-k + .064, r + .001), (-k + .07, r + .008), (-k + .085, r + .008), (-k + .09, r + .001)], 32, 'metal'), 'steel', m if s < 0 else m @ turn('y', 180))
        e = m @ move(s * (k + .09), 0, 0) @ (np.eye(4) if s > 0 else turn('y', 180))
        b.add(drum(.07, .055, .004, 14), 'iron', e)
        flange(b, e @ move(.085, 0, 0), .045, 'girder', 6, .016)
        b.add(tube([(.09, 0, 0), (.20, 0, 0), (.20, .57, 0)], .040, 12, 'metal', radius=.10, steps=5, caps=False), 'copper', e)
    p = m @ move(length * .20, 0, 0) @ turn('x', 62)
    b.add(drum(.05, .035, .004, 12), 'iron', p @ move(0, 0, r - .01) @ UP)
    wheel(b, p @ move(0, 0, r + .035), .075, 'signal')


def radiator(b, x, y=-.84, z=.80):
    m = move(x, y, z)
    b.add(box(1.0, .60, .52, .02, base=True), 'hull2', m, wear=.12, dirt=.08)
    panel(b, m @ move(0, 0, .26), rect(1.0, .60), .024, -.002, 'fascia', [rect(.80, .40, .02)], corner=.03, edge=.007, cell=.25, wear=.14, rim=.6)
    b.add(box(.82, .42, .008, .001), 'black', m @ move(0, 0, .255))
    for k in range(17):
        b.add(box(.007, .40, .040, .001, base=True), 'steel', m @ move(-.38 + k * .0475, 0, .276))
    for s in (-1, 1):
        b.add(box(.06, .24, .05, .006, base=True), 'girder', m @ move(s * .40, .40, 0))
    for r, drop, dz in ((.030, .36, .12), (.022, .28, .02)):
        b.add(tube([(x - .50, y + .06, z + dz), (x - .72, y + .04, z + dz), (x - .60, y - drop, z + dz), (x + .60, y - drop, z + dz), (x + .72, y + .04, z + dz), (x + .50, y + .06, z + dz)], r, 9, 'paint', radius=.22, steps=6), 'rubber', tint=1.5)


def keel(b):
    """Under LEVEL 3: tanks and coolers in a light truss, so the ship ends in structure and not in loose pipes."""
    tanks = ((-10.6, 2.6, 'vessel'), (-6.7, 2.8, 'sage'), (3.3, 2.4, 'vessel'), (7.45, 2.5, 'lagging'))
    for x, length, finish in tanks:
        vessel(b, x, length, finish)
    for x in (-3.9, 10.4):
        radiator(b, x)
    for z in (.22, 1.26):
        span(b, (-12.75, -1.34, z), (12.75, -1.34, z), hatless(.075, .085), 'fascia', step=.6, wear=.18)
    posts = (-12.62, -8.62, -4.98, -1.6, 1.62, 5.42, 9.14, 12.62)
    for i, x in enumerate(posts):
        for z in (.22, 1.26):
            span(b, (x, -1.30, z), (x, -.32, z), hatless(.060, .060), 'fascia', up=(0, 0, 1), step=.5, wear=.15)
            b.add(plate([(-.13, 0), (.13, 0), (.05, .17), (-.05, .17)], .012, .002, closed=True), 'girder', move(x, -1.30, z + .030), wear=.2)
            for dx in (-.07, .07):
                b.add(nut(.013, .010), 'steel', move(x + dx, -1.27, z + .042))
        span(b, (x, -1.34, .22), (x, -1.34, 1.26), hatless(.055, .055), 'fascia', step=.6, wear=.15)
        if i + 1 < len(posts):
            c = posts[i + 1]
            a_, b_ = ((x, -1.29, .20), (c, -.36, .20)) if i % 2 else ((x, -.36, .20), (c, -1.29, .20))
            b.add(tube([a_, b_], .022, 8, 'paint', caps=False), 'girder', wear=.1)
    # Two mains feed the tanks from side to side.
    for z, y, r, finish in ((1.50, -.52, .055, 'signal'), (1.64, -.56, .040, 'teal')):
        b.add(tube([(-12.70, -.32, z), (-12.70, y, z), (12.70, y, z), (12.70, -.32, z)], r, 12, 'paint', radius=.14, steps=5, caps=False), finish, wear=.10, dirt=.10)
    for x in np.arange(-11.9, 12.3, 1.98):
        b.add(box(.045, .020, .30, .003, base=True), 'girder', move(float(x), -.625, 1.57), wear=.2)
        for z in (1.43, 1.71):
            b.add(tube([(float(x), -.62, z), (float(x), -.32, z)], .008, 6, caps=False), 'steel')
    b.add(box(25.4, .014, 1.72, .002, base=True), 'hull2', move(0, -.334, .92))


hatless = lambda w, h: [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]


# ------------------------------------------------------------- roof edge and posts
def crown(b):
    """The edge of the roof, one beam from end to end."""
    stops = [-17.98, -15.9, -13.02, -10.2, -7.1, -4.0, -.60, .60, 3.7, 6.8, 9.9, 13.02, 15.9, 17.98]
    kinds = ['', 'grip', '', 'vent', '', '', '', '', '', 'vent', '', 'grip', '']
    beam(b, stops, kinds, 10.60, h=.42, z=2.63, back=2.535, lip=False)
    for s in (-1, 1):
        strip(b, frame((s * 8.98, 10.584, 2.565), (1, 0, 0), (0, 1, 0)), 17.95, .13, .010, 'girder', 'metal', 24, lambda t: .25)


def gable(b, s):
    """A great post where cabin and stair tower meet, flared where each deck hangs on it, with the trunk cables strapped to its face."""
    x, z = s * 13.0, 2.62
    m = lambda y, dz=0.: front(x, y, z + dz)
    b.add(box(.30, 12.02, .20, .012, base=True), 'girder', move(x, 4.60, z + .10))
    for low, high in ((-.98 + .0, -.62), (.42, 2.76), (3.81, 6.15), (7.20, 9.55)):
        panel(b, m((low + high) / 2, .20), rect(.31, high - low), .030, -.002, 'fascia', [rect(.09, min(.46, (high - low) * .5), .03, (0, dy)) for dy in (((high - low) * .27, -(high - low) * .27) if high - low > 1 else (0,))], corner=.02, edge=.010, cell=.26, wear=.12, rim=.6, dirt=.05)
        b.add(box(.12, high - low - .1, .004, .001), 'pit', m((low + high) / 2, .199))
    for y in (0, DECK, 2 * DECK, 3 * DECK + .02):
        c = y - .20 if y < 10 else 10.19
        cap = y > 10
        low = -.62 if y > 0 else -.44
        shape = [(-.165, low - .36), (.165, low - .36), (.175, low), (.36, -.30), (.36, .15), (.18, .42), (.165, .62), (-.165, .62), (-.18, .42), (-.36, .15), (-.36, -.30), (-.175, low)]
        if cap:
            shape = [(-.165, -.98), (.165, -.98), (.175, -.64), (.36, -.30), (.36, .40), (-.36, .40), (-.36, -.30), (-.175, -.64)]
        panel(b, m(c, .20), shape, .062, -.02, 'fascia', corner=.05, edge=.014, cell=.22, wear=.15, rim=.65, dirt=.05)
        panel(b, m(c - .06, .262), rect(.42, .34), .022, -.002, 'fascia', corner=.05, edge=.009, cell=.2, wear=.14, rim=.65, tint=1.04)
        for px, py in ((-.29, -.24), (.29, -.24), (-.29, .10), (.29, .10), (-.115, .34), (.115, .34), (-.105, -.50), (.105, -.50)):
            b.add(nut(.026, .020), 'steel', m(c, .262) @ move(px, py, 0) @ turn('z', px * 190 + y * 40))
        for px in (-.15, .15):
            for py in (-.18, .06):
                b.add(nut(.017, .013), 'steel', m(c, .284) @ move(px, py, 0) @ turn('z', py * 300))
    # Trunk cables on the outer half of the face, under clamp plates.
    for i, (r, finish) in enumerate(((.027, 'rubber'), (.022, 'rubber'), (.030, 'rubber'), (.018, 'wine'), (.024, 'rubber'))):
        dx = s * (.02 + i * .046) - s * .075
        pts = [(x + dx + .008 * math.sin(k * 1.9 + i * 2), -1.30 + 11.5 * k / 16, z + .318 + .006 * math.sin(k * 1.3 + i)) for k in range(17)]
        b.add(shop.rope(pts, r, 8), finish, tint=1.5 if finish == 'rubber' else 1)
    for y in (-1.0, .62, 1.62, 2.58, 4.02, 5.02, 5.98, 7.42, 8.42, 9.36):
        q = m(y, .345) @ move(s * .017, 0, 0)
        b.add(box(.30, .070, .014, .004, base=True), 'girder', q, wear=.35)
        b.add(box(.30, .070, .012, .003, base=True), 'girder', q @ move(0, 0, -.062))
        for dx in (-.128, .128):
            b.add(drum(.072, .010, .002, 8, start=-.068), 'steel', q @ move(dx, 0, 0) @ UP)
            b.add(nut(.015, .011), 'steel', q @ move(dx, 0, .007))
            b.add(box(.030, .050, .10, .004, base=True), 'girder', q @ move(dx, 0, -.10))


def padeye(b, x, y, z=2.896):
    """Lug on a post's joint that a chain can really hang from."""
    m = front(x, y, z)
    b.add(box(.12, .15, .016, .005), 'girder', m, wear=.3)
    b.add(plate([(.0, -.050), (.105, -.044), (.146, -.020), (.146, .020), (.105, .044), (.0, .050)], .024, .003, holes=[circle(.017, 9, (.104, .001))], closed=True), 'girder', m @ move(.012, 0, .010) @ turn('y', -90), wear=.35)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(nut(.011, .009), 'steel', m @ move(sx * .042, sy * .055, .016))


def bodies():
    out = []

    def body(name, seed):
        b = Body(name, FINE, seed)
        out.append(b)
        return b
    E = 12.84                                           # the beams end behind the posts
    plans = [
        ('edge3', 0., [-E, -10.3, -7.2, -5.9, -3.1, -.70], [.70, 3.4, 5.0, 8.1, 10.6, E], (['grip', '', 'vent', 'door', ''], ['', 'grip', '', 'patch', 'grip']), []),
        ('edge2', DECK, [-E, -11.2, -8.4, -5.2, -2.3, -.70], [.70, 2.4, 5.6, 7.0, 10.0, E], (['', 'grips', '', 'door', ''], ['', 'grip', 'vent', '', 'grips']),
         [(-12.55, -3.45, [-12.1, -10.0, -7.6, -5.3, -3.95]), (1.15, 10.62, [1.75, 3.9, 6.2, 8.9, 10.05])]),
        ('edge1', 2 * DECK, [-E, -9.9, -8.5, -5.6, -2.8, -.70], [.70, 3.8, 6.4, 9.3, 10.7, E], (['door', 'vent', '', 'grip', ''], ['grip', '', 'patch', 'vent', '']),
         [(-12.55, -3.45, [-12.1, -10.4, -8.15, -5.9, -4.0]), (1.15, 12.55, [1.75, 4.25, 7.1, 9.6, 12.25])]),
    ]
    for k, (name, y, left, right, kinds, lines) in enumerate(plans):
        deckedge(body(name, 31 + k), y, left, right, kinds, lines)
    for k, (name, y, slab, beams) in enumerate((('ceil3', 0., 3.062, (-11.04, -8.0, -4.96, 2.64, 5.68, 8.72, 11.66)), ('ceil2', DECK, 3.062, (-11.04, -8.0, -4.96, 2.64, 11.66)), ('ceil1', 2 * DECK, 3.396, (-11.04, -8.0, -4.96)))):
        b = body(name, 41 + k)
        ceiling(b, y, slab, beams, k)
        rearlines(b, y, galley=k == 0)
        for i, x in enumerate((-10.4, -7.25, -3.35, 2.13, 5.24, 8.37, 11.47)):
            cabletray(b, x, y, 7 * k + i)
        drop = .27 - .025 * k
        z = 2.27
        for i, (x0, x1, s) in enumerate(((-12.55, -9.35 + k * .3, drop), (-6.15, -3.37 - k * .23, drop * .8), (3.39 + k * .19, 7.0, drop), (10.62 - k * .13, 12.5, drop * .8))):
            festoon(b, x0, x1, y + 2.90, z, s, 7 if i % 2 == 0 else 5, seed=50 + 10 * k + i)
            for x in (x0 - .06, x1 + .06):              # each gland hangs from the slab
                b.add(box(.10, slab - 2.90 - .09, .07, .004, base=True), 'girder', move(x, y + (slab + 2.99) / 2, z), wear=.1)
    keel(body('keel', 51))
    crown(body('crown', 52))
    b = body('gables', 53)
    for s in (-1, 1):
        gable(b, s)
    padeye(b, -12.77, DECK - .22)                        # the two chains that hang in front of the left stairs
    padeye(b, -12.68, 9.99)
    return out


def scene(named):
    I = np.eye(4)
    names = [n for n in named if n != 'gables']
    order = ['crown', 'ceil1', 'edge1', 'ceil2', 'edge2', 'ceil3', 'edge3', 'keel']
    rounds = []
    for n in names:
        i = order.index(n)
        rounds.append((n, [(o, I) for o in order[max(0, i - 1):i + 2] if o != n]))
    return rounds + [('gables', [(o, I) for o in ('edge1', 'edge2', 'edge3', 'crown')])]


def standins():
    """For the check only: the slabs of the ship that carry these parts."""
    b = Body('slabs', FINE, 9)
    for y in (0, DECK, 2 * DECK):
        b.add(box(26.3, .30, 4.45, .004, base=True), 'girder', move(0, y - .18, .415))
    b.add(box(36., .40, 4.47, .004, base=True), 'girder', move(0, 10.38, .315))
    return b
