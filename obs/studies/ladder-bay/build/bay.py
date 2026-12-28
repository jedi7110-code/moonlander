"""The ladder between the three decks, in a shaft behind the rear wall, with a doorway to it on each deck.

It takes after the spoke lobby (studies/spoke-lobby): the same cast frame with its cut corners, hand holds, grey-green
well, yellow ladder. Metres, x along the cabin with the ladder at 0, y up, the viewer at +z; WALL is the face of the rear wall.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../spoke-lobby/build'))
import lobby                                            # noqa: F401  (finishes, and the paths of the workshops it uses)
import dress
import machines
import shell
import tower
from kit import A, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, flange, panel
from tower import rivets, span

REACH = .9
DECK, WALL = shell.DECK, shell.WALL
HALF, TOP = .59, 2.10                                    # the doorway: half its width, its height
CUT, CAST = .15, .145                                    # its upper corners; width of the cast frame round it
SIGN = 2.312                                             # middle of the lit sign, let into the head of the frame
BAY = .795                                               # half the width of wall that is renewed
EDGE, RUNGS, BACK = -1.706, -2.616, -2.976               # wellEdge, depth and rearPanelZ of ACCESS_LADDER in src/obs/layout.js: everybody climbs by them
RUNG = dict(half=.36, z=RUNGS, step=.28, first=.12, r=.0165)
ROOF, CROWN = 10.575, 13.30                              # upper face of the roof, end of the trunk
WELLTOP = 13.20
up, flat, area = shell.up, shell.flat, shell.span_of
facing_right = lambda x: frame((x, 0, 0), (0, 0, -1), (1, 0, 0))
facing_left = lambda x: frame((x, 0, 0), (0, 0, 1), (-1, 0, 0))


def doorway(by=0., foot=-.02):
    w, top = HALF + by, TOP + by
    return [(-w, foot), (w, foot), (w, top - CUT), (w - CUT, top), (-w + CUT, top), (-w, top - CUT)]


def around(x0, x1, y0, y1, by=.05):
    """A piece of wall from y0 to y1 with the doorway left out: one outline, open at the foot."""
    d = [p for p in doorway(by, y0)]
    if y1 < TOP + by:                                    # beside the doorway only: two pieces
        return [[(x0, y0), (-HALF - by, y0), (-HALF - by, y1), (x0, y1)], [(HALF + by, y0), (x1, y0), (x1, y1), (HALF + by, y1)]]
    return [[(x0, y0), d[0], d[5], d[4], d[3], d[2], d[1], (x1, y0), (x1, y1), (x0, y1)]]


def bay(k, y, top, finish, dado):
    b = Body(f'bay{3 - k}', FINE, 431 + k)
    m = up(y)
    # Wall: foot, dado where the deck has one, plate round the doorway, the band overhead. The joints meet those of the old wall.
    skin = lambda line, paint, **more: panel(b, m, line, 0, -.041, paint, corner=.0, edge=.006, cell=.20, **more)
    for line in around(-BAY, BAY, .004, shell.KICK):
        panel(b, m, line, .014, -.041, 'kickplate', corner=0, edge=.008, cell=.2, wear=.05, rim=.36, dirt=.04)
    foot = shell.KICK + .015
    if dado:
        for line in around(-BAY, BAY, foot, dado - .006):
            skin(line, 'dado', wear=.05, rim=.34)
        foot = dado + .006
    for line in around(-BAY, BAY, foot, shell.SPLIT):
        skin(line, finish, rim=.26)
    skin(area(-BAY, BAY, shell.SPLIT + .012, top), 'band' if finish == 'wall' else finish, rim=.22)
    b.add(plate([(-BAY, .0), *[doorway(.03, 0)[i] for i in (0, 5, 4, 3, 2, 1)], (BAY, .0), (BAY, top), (-BAY, top)], .006, .001, closed=True), 'pit', m @ move(0, 0, -.050))
    # The cast frame. Its head is deep enough to hold a lit sign.
    outer, inner, head = doorway(CAST, -.004), doorway(0, -.004), TOP + CAST + .20
    ring = [outer[0], inner[0], inner[5], inner[4], inner[3], inner[2], inner[1], outer[1], (HALF + CAST, head - .11), (HALF + CAST - .11, head), (-HALF - CAST + .11, head), (-HALF - CAST, head - .11)]
    b.add(plate(ring, .078, .010, [rect(1.10, .190, .018, (0, SIGN))], closed=True), 'hoop', m @ move(0, 0, -.004), wear=.14, dirt=.04)
    b.add(plate(rect(1.15, .240, .024, (0, SIGN)), .016, .005, [rect(1.075, .165, .010, (0, SIGN))], closed=True), 'shell', m @ move(0, 0, .072), wear=.22)
    b.add(box(1.12, .21, .02, .002, base=True), 'shell', m @ move(0, SIGN, .036))
    # What one sees of the frame's thickness, going in.
    edge = doorway(.0, 0)
    b.add(plate([doorway(.05, 0)[i] for i in (0,)] + [edge[0], edge[5], edge[4], edge[3], edge[2], edge[1], doorway(.05, 0)[1]] + [doorway(.05, 0)[i] for i in (2, 3, 4, 5)], .10, .004, closed=True), 'girder', m @ move(0, 0, -.102))
    for s in (-1, 1):
        for h in range(8):
            b.add(nut(.013, .011), 'steel', m @ move(s * (HALF + .075), .15 + h * .255, .074) @ turn('z', h * 23 + k * 11))
        for x in (.245, .57):
            b.add(nut(.011, .010), 'steel', m @ move(s * x, TOP + .055, .074) @ turn('z', x * 90))
        shell.grab(b, s * (HALF + .075), y + 1.20, .46, WALL + .072)
    # The threshold: a worn nosing over the edge of the well.
    b.add(box(2 * HALF - .004, .19, .010, .003, base=True), 'treadplate', flat(y) @ move(0, -EDGE - .095, -.0085), wear=.30)
    b.add(box(2 * HALF - .004, .012, .012, .003, base=True), 'signal', frame((0, y - .004, EDGE - .002), (1, 0, 0), (0, 1, 0)), wear=.30)
    for s in (-1, 1):
        for x in (.12, .36, .53):
            b.add(lathe([(0, 0), (0, .011), (.0012, .0105), (.0012, 0)], 10), 'steel', flat(y) @ move(s * x, -WALL - .055, -.0002) @ UP)
    # Before it, across the floor: one band, as before the ladder of the spoke lobby.
    machines.hazard(b, flat(y) @ move(0, -(WALL + .16), .0002), 1.58, .13)
    return b


def well():
    """One shaft from the lowest deck to the roof and on, the ladder up its back."""
    b = Body('well', FINE, 441)
    front = EDGE
    tiles = [0]
    while tiles[-1] < WELLTOP - .1:
        tiles.append(min(WELLTOP, tiles[-1] + DECK / 3))
    for y0, y1 in zip(tiles, tiles[1:]):
        for m, a, c in ((frame((0, 0, BACK), (1, 0, 0), (0, 0, 1)), -HALF, HALF), (facing_right(-HALF), -front, -BACK), (facing_left(HALF), BACK, front)):
            panel(b, m, area(a + .003, c - .003, y0 + .004, y1 - .004), 0, -.030, 'wellgrey', corner=.014, edge=.005, cell=.22, wear=.05, rim=.34)
            for x in (a + .055, c - .055):
                for h in (y0 + .06, y1 - .06):
                    b.add(nut(.010, .007), 'steel', m @ move(x, h, 0) @ turn('z', h * 70))
    high, middle = WELLTOP, (front + BACK) / 2
    b.add(box(2 * HALF + .10, high, .012, .002, base=True), 'pit', move(0, high / 2, BACK - .040))
    for s in (-1, 1):
        b.add(box(.012, high, front - BACK, .002, base=True), 'pit', move(s * (HALF + .036), high / 2, middle))
    panel(b, flat(0), area(-HALF + .002, HALF - .002, -EDGE + .003, -BACK - .002), 0, -.034, 'treadplate', corner=.01, edge=.003, cell=.2, wear=.22, rim=.3)
    # The inside of the front, from the head of each doorway to the next sill.
    for k, y in enumerate((0, DECK, 2 * DECK)):
        y1 = (k + 1) * DECK - .09 if k < 2 else high
        b.add(box(2 * HALF + .04, y1 - y - TOP - .02, .012, .002, base=True), 'wellgrey', move(0, (y1 + y + TOP + .02) / 2, front - .012))
        # A collar where the shaft goes through a deck.
        if k:
            for s in (-1, 1):
                b.add(box(.030, .16, front - BACK, .006, base=True), 'hoop', move(s * (HALF - .008), y - .14, middle), wear=.12)
            b.add(box(2 * HALF, .16, .030, .006, base=True), 'hoop', move(0, y - .14, BACK - .002), wear=.12)
    r, z = RUNG['half'], RUNG['z']
    for s in (-1, 1):
        b.add(tube([(s * r, -.004, z), (s * r, high, z)], .028, 16, 'paint', caps=False), 'rail', wear=.10)
        b.add(lathe([(0, 0), (0, .058), (.008, .058), (.016, .036), (.016, 0)], 16), 'steel', move(s * r, 0, z) @ dress.HOOK)
        for h in np.arange(.68, high - .2, DECK / 3):
            b.add(tube([(s * r, h, z), (s * r, h, BACK - .004)], .016, 10, 'paint', caps=False), 'girder')
            b.add(lathe([(0, 0), (0, .045), (.008, .045), (.014, .026), (.014, 0)], 14), 'steel', frame((s * r, h, BACK), (1, 0, 0), (0, 0, 1)) @ UP)
    n = 0
    while RUNG['first'] + n * RUNG['step'] < high - .05:
        h = RUNG['first'] + n * RUNG['step']
        n += 1
        b.add(tube([(x, h, z) for x in (-r, -r + .05, -.15, .15, r - .05, r)], RUNG['r'], 12, caps=False), 'grip', wear=.35)
        for s in (-1, 1):
            b.add(drum(.022, .025, .004, 14, 'paint', start=-.011), 'rail', move(s * (r - .030), h, z), wear=.2)
    # The travelling line one clips on to; services that go the same way.
    b.add(tube([(.50, .10, BACK + .10), (.50, high, BACK + .10)], .006, 7, caps=False), 'bright')
    for h in np.arange(.12, high, DECK / 2):
        b.add(box(.06, .05, .115, .008), 'girder', move(.50, h, BACK - .002), wear=.2)
    for q in (.060, .105):
        shell.conduit(b, 0, -HALF + q, .02, high, BACK, .014, 'steel')
    # A work light over every doorway, on the inside: seen only from below, it washes the ladder.
    for y in (0, DECK, 2 * DECK):                          # (LADDER_LIGHT_LAYOUT in src/obs/lighting.js: their light)
        q = frame((0, y + TOP + .26, front - .012), (1, 0, 0), (0, 0, -1))
        b.add(box(.62, .12, .070, .010, base=True), 'shell', q, wear=.15)
    return b


def trunk():
    """Over the roof the shaft goes on towards the axis in a cast trunk."""
    b = Body('trunk', FINE, 451)
    w, z0, z1 = .72, BACK - .10, WALL + .14
    # What it stands on: a plate bolted to the roof.
    m = flat(ROOF)
    b.add(plate([(-.90, -z1 - .30), (.90, -z1 - .30), (.90, -z0 + .10), (-.90, -z0 + .10)], .026, .006, closed=True), 'fascia', m @ move(0, 0, -.004), wear=.2, dirt=.06)
    for x in np.linspace(-.85, .85, 9):
        b.add(nut(.014, .010), 'steel', m @ move(float(x), -z1 - .25, .022) @ turn('z', x * 130))
    for s in (-1, 1):
        for z in np.linspace(z0 - .04, z1 + .08, 5):
            b.add(nut(.014, .010), 'steel', m @ move(s * .85, -float(z), .022) @ turn('z', z * 130))
    y0, y1 = ROOF - .05, CROWN
    joints = [y0, y0 + .92, y0 + 1.84, y1]
    for s in (-1, 1):                                    # dark behind the joints
        b.add(box(.006, y1 - y0, z1 - z0 - .05, .001, base=True), 'pit', move(s * (w - .040), (y0 + y1) / 2, (z0 + z1) / 2))
    b.add(box(2 * w - .08, y1 - y0, .006, .001, base=True), 'pit', move(0, (y0 + y1) / 2, z0 + .040))
    for a, c in zip(joints, joints[1:]):
        for m, u, v in ((up(0, z1), -w, w), (facing_left(-w), z0, z1), (facing_right(w), -z1, -z0)):
            hole = [rect(.26, .40, .08, (0, (a + c) / 2))] if u == -w and a == joints[1] else []
            panel(b, m, area(u + .004, v - .004, a + .006, c - .006), 0, -.030, 'fascia', hole, corner=.02, edge=.010, cell=.22, wear=.12, rim=.5, dirt=.05)
    for i, h in enumerate(joints):
        b.add(plate(rect(2 * w + .16, z1 - z0 + .16, .06), .075, .012, closed=True), 'hoop', frame((0, h - .0375 + (.0 if i else .05), (z0 + z1) / 2), (1, 0, 0), (0, 1, 0)), wear=.18, dirt=.05)
        for x in np.linspace(-.66, .66, 7):
            b.add(nut(.016, .012), 'steel', up(h + (.0 if i else .05), z1 + .080) @ move(float(x), 0, 0) @ turn('z', x * 130))
    # A porthole, so that one sees the light in it; a hand rail up its side.
    m = up((joints[1] + joints[2]) / 2, z1)
    b.add(plate(rect(.40, .54, .13), .040, .010, [rect(.24, .38, .075)], closed=True), 'hoop', m, wear=.2)
    for a in range(8):
        t = math.radians(a * 45 + 22.5)
        b.add(nut(.012, .010), 'steel', m @ move(.165 * math.copysign(1, math.cos(t)) if abs(math.cos(t)) > .5 else .06 * math.copysign(1, math.cos(t)), .235 * math.copysign(1, math.sin(t)) if abs(math.sin(t)) > .5 else .09 * math.copysign(1, math.sin(t)), .040))
    for s, r, paint in ((-1, .036, 'teal'), (1, .030, 'signal')):
        b.add(tube([(s * .56, y0, z1 + .075), (s * .56, y1, z1 + .075)], r, 12, 'paint', caps=False), paint, wear=.12)
        for h in (y0 + .46, y0 + 1.38, y0 + 2.28):
            b.add(box(.13, .05, .075, .005, base=True), 'girder', move(s * .56, h, z1 - .002), wear=.2)
            b.add(torus(r + .004, .009, 18, 6), 'steel', move(s * .56, h, z1 + .075) @ turn('z', 90))
    return b


def bodies():
    return [bay(0, 0., shell.TOP[0], 'wall', tower.DADO), bay(1, DECK, shell.TOP[1], 'wall', None), bay(2, 2 * DECK, shell.TOP[2], 'ops', None), well(), trunk()]


def company():
    b = Body('nothing', FINE, 9)
    b.add(box(.01, .01, .01, .001, base=True), 'girder', move(0, -9, 0))
    return b


def scene(named):
    here = np.eye(4)
    return [('bay3', [('well', here)]), ('bay2', [('well', here), ('bay3', here)]), ('bay1', [('well', here), ('bay2', here)]), ('well', [(f'bay{k}', here) for k in (1, 2, 3)]), ('trunk', [])]
