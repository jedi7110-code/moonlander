"""The spoke lobby of the third gravity section, on its uppermost deck (LEVEL 1): where its crew changes over to the ladder up to the ship's axis, and
where one of those on board is stood on a turntable to be looked at (src/character-viewer.js).

Metres from the middle of the turntable, y up, the viewer at +z. Up is towards the axis: weight falls off that way and is
gone at the bridge, 25 m above this floor. The cabin the crew lives in is another section.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
for place in ('ready-room', 'rooms', 'cabin-shell', 'deck-frame', 'stair-tower'):
    sys.path.insert(0, os.path.join(HERE, f'../../{place}/build'))
import shop
import dress
import shell
import frame as deckframe
import rooms
import cabinets
import machines
import seats
from ready import At, bolted
from kit import A, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, flange, gauge, loft, panel, strip
from tower import rivets, span
shop.kit.FINISH.update(wellgrey=(0x767c72, 0, .62, .24, .08), hoop=(0x8f8a78, .05, .60, .13, .10), dial=(0x4c4f49, .10, .60, .20, .08), dialmark=(0xd9d5c1, 0, .62, .30, .06), bridgewall=(0x565c57, 0, .62, .16, .06), dash=(0x34393a, 0, .60, .14, .06))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

REACH = .9
HALF, WALL, LINER, FRONT = 4.0, -2.60, 3.16, 7.0         # half the width, rear wall, ceiling, how far floor and ceiling come forward
DADO = 1.02
DISC = 1.25                                              # turntable
LADDER = 1.82                                            # middle of the well
WELL = (.61, -3.42, 2.12, 4.10)                          # half width, back, top of its doorway, top
RUNGS = dict(half=.36, z=-3.06, step=.28, r=.028)        # src/obs/ladder-pose.js: LADDER
MONITOR = (-1.82, 1.50, WALL + .27)
RIBS = (-2.80, -.84, .84, 2.80)
TABLE = .86
rooms.CONSOLE = MONITOR
rooms.SCREENS = ((-.170, .235, .800, .490), (.500, .345, .185, .140), (.500, .110, .185, .140))

REAR = frame((0, 0, WALL), (1, 0, 0), (0, 0, 1))
DECK_ = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))           # y runs away from the viewer
LID = frame((0, LINER, 0), (1, 0, 0), (0, -1, 0))        # y is z
facing_right = lambda x: frame((x, 0, 0), (0, 0, -1), (1, 0, 0))                                 # x is -z
facing_left = lambda x: frame((x, 0, 0), (0, 0, 1), (-1, 0, 0))                                  # x is z
box_of = lambda x0, x1, y0, y1, c=0.: rect(x1 - x0, y1 - y0, c, ((x0 + x1) / 2, (y0 + y1) / 2))
band = lambda r0, r1, h, c=.003: lathe([(0, r1), (h - c, r1), (h, r1 - c), (h, r0 + c), (h - c, r0), (0, r0)], 72, 'paint')      # a flat ring; `plate` takes half a minute over one
ROWS = (WALL, -1.62, 1.62, 3.40, 5.20, FRONT)


def doorway(by=0., foot=-.02):
    w, top = WELL[0] + by, WELL[2] + by
    return [(LADDER - w, foot), (LADDER + w, foot), (LADDER + w, top - .15), (LADDER + w - .15, top), (LADDER - w + .15, top), (LADDER - w, top - .15)]


# --------------------------------------------------------------------- lining
def floor(b):
    b.add(plate(box_of(-HALF - .1, HALF + .1, -FRONT, -WALL + .05), .004, .001, closed=True), 'pit', DECK_ @ move(0, 0, -.036))
    xs = (-HALF, -1.62, 1.62, HALF)
    for i, (z0, z1) in enumerate(zip(ROWS, ROWS[1:])):
        for x0, x1 in zip(xs, xs[1:]):
            middle = i == 1 and x0 == -1.62
            panel(b, DECK_, box_of(x0 + .003, x1 - .003, -z1 + .003, -z0 - .003), 0, -.034, 'floor', [circle(DISC + .112, 64)] if middle else [], corner=.010, edge=.003, cell=.26, rim=.30, wear=.10 if middle else .05, dirt=.04)
            for x in (x0 + .07, x1 - .07):
                for z in (z0 + .07, z1 - .07):
                    b.add(lathe([(0, 0), (0, .014), (.0012, .0135), (.0012, 0)], 10), 'steel', DECK_ @ move(x, -z, 0) @ UP)
    # The fixed ring the turntable runs in, with its index mark towards the viewer.
    b.add(band(DISC + .008, DISC + .108, .036), 'line', DECK_ @ move(0, 0, -.034) @ UP, wear=.20, dirt=.05)
    for k in range(24):
        a = math.radians(k * 15 + 7.5)
        b.add(nut(.011, .004), 'steel', DECK_ @ move((DISC + .058) * math.cos(a), (DISC + .058) * math.sin(a), .0018) @ turn('z', k * 31))
    b.add(plate([(-.045, -DISC - .10), (.045, -DISC - .10), (0, -DISC - .022)], .0016, .0004, closed=True), 'signal', DECK_ @ move(0, 0, .0016), wear=.2)
    # Before the ladder: stand clear.
    machines.hazard(b, DECK_ @ move(LADDER, -(WALL + .16), .0002), 1.58, .13)


def dial(name, r, thick, marks, finish='dial'):
    """What turns under the feet: its top at y = 0, a tick every fifteen degrees."""
    b = Body(name, FINE, 411)
    b.add(drum(thick, r, .003, 72, 'paint'), finish, DECK_ @ move(0, 0, -thick) @ UP, wear=.10, dirt=.05)
    s = r / 1.245
    for k in range(24):
        long = .17 if k % 6 == 0 else .10 if k % 3 == 0 else .055
        b.add(box(long * s, .014 * s, .0010, .0002), 'dialmark', DECK_ @ turn('z', k * 15) @ move((1.20 - long / 2) * s, 0, 0), wear=.16)
    for q in marks:
        b.add(band((q - .010) * s, q * s, .0010, .0002), 'dialmark', DECK_ @ UP, wear=.16)
    return b


def ceiling(b):
    b.add(plate(box_of(-HALF - .1, HALF + .1, WALL, FRONT), .004, .001, closed=True), 'pit', LID @ move(0, 0, -.040))
    xs = (-HALF, *RIBS, HALF)
    for z0, z1 in zip(ROWS, ROWS[1:]):
        for x0, x1 in zip(xs, xs[1:]):
            panel(b, LID, box_of(x0 + .008, x1 - .008, z0 + .008, z1 - .008), 0, -.036, 'ceil', corner=.02, edge=.007, cell=.36, wear=.02, rim=.28, dirt=.03)
    for x in (-LADDER, LADDER):
        deckframe.lamphouse(b, x, LINER - 2.876, 0)


def rib(b, x):
    """Cast frame: up the wall, round the corner, along under the ceiling."""
    q, w, d = facing_left(x + .065), .13, .115
    line = lambda by: [(WALL + by, -.03), (WALL + by, LINER - .52), (WALL + .15 + by * .75, LINER - .20 - by * .55), (WALL + .52, LINER - by), (FRONT - .02, LINER - by)]
    b.add(plate([*line(-.01), *line(d)[::-1]], w, .010, closed=True), 'hoop', q, wear=.10, dirt=.04)
    b.add(plate([*line(d - .02), *line(d + .022)[::-1]], w * .54, .008, closed=True), 'hoop', q @ move(0, 0, w * .23), wear=.12)
    for h in np.arange(.22, LINER - .6, .46):
        for s in (0, 1):
            b.add(nut(.012, .010), 'steel', q @ move(WALL + .055, h, w if s else 0) @ (turn('y', 180) if not s else np.eye(4)) @ turn('z', h * 90))


def wall(b):
    w, back, top, _ = WELL
    b.add(plate([(-HALF - .1, -.03), *[doorway(.02, -.03)[k] for k in (0, 5, 4, 3, 2, 1)], (HALF + .1, -.03), (HALF + .1, LINER + .03), (-HALF - .1, LINER + .03)], .006, .001, closed=True), 'pit', REAR @ move(0, 0, -.044))
    skin = lambda x0, x1, y0, y1, finish, **more: panel(b, REAR, box_of(x0 + .006, x1 - .006, y0 + .005, y1 - .005), 0, -.041, finish, corner=.022, edge=.006, cell=.22, rim=.28, **more)
    for x0, x1 in ((-HALF, RIBS[0]), (RIBS[0], RIBS[1]), (RIBS[1], RIBS[2]), (RIBS[3], HALF)):
        panel(b, REAR, box_of(x0 + .003, x1 - .003, .004, .150), .010, -.036, 'kickplate', corner=0, edge=.006, cell=.30, wear=.10, rim=.4, dirt=.06)
        skin(x0, x1, .155, DADO, 'dado', wear=.05)
        skin(x0, x1, DADO, 2.50, 'wall')
        skin(x0, x1, 2.50, LINER, 'wall', dirt=.04)
        bolted(b, REAR, [(x + s * .13, y) for x, s in ((x0, 1), (x1, -1)) for y in (.24, DADO - .08, DADO + .09, 2.42)])
    # A rub rail where the two paints meet, worn by hands and trolleys.
    for x0, x1 in ((-HALF, RIBS[0] - .07), (RIBS[1] + .07, RIBS[2] - .07), (RIBS[3] + .07, HALF)):
        span(b, (x0, DADO, WALL), (x1, DADO, WALL), [(-.003, -.030), (.018, -.024), (.024, 0), (.018, .024), (-.003, .030)], 'girder', step=.35, wear=.10)
    # The bay of the well: plates round its doorway, then its cast frame.
    x0, x1 = RIBS[2] + .006, RIBS[3] - .006
    d = doorway(.05, .004)
    panel(b, REAR, [(x0, .004), d[0], d[5], d[4], d[3], d[2], d[1], (x1, .004), (x1, LINER - .005), (x0, LINER - .005)], 0, -.041, 'wall', corner=.012, edge=.006, cell=.22, rim=.28)
    outer = doorway(.145, -.03)
    inner = doorway(0, -.03)
    b.add(plate([outer[0], *inner[:1], *inner[:1:-1], inner[1], *outer[1:]], .075, .010, closed=True), 'hoop', REAR @ move(0, 0, -.004), wear=.14, dirt=.04)
    for k in range(8):
        for s in (-1, 1):
            b.add(nut(.013, .011), 'steel', REAR @ move(LADDER + s * (w + .075), .16 + k * .255, .071) @ turn('z', k * 23))
    for k in range(4):
        b.add(nut(.013, .011), 'steel', REAR @ move(LADDER - .36 + k * .24, top + .075, .071) @ turn('z', k * 23))
    # Housing of the lit sign over it (its face is drawn by src/obs/spoke-lobby.js).
    m = REAR @ move(LADDER, 2.400, 0)
    b.add(box(1.36, .250, .095, .012, base=True), 'shell', m @ move(0, 0, .030), wear=.12)
    b.add(plate(rect(1.36, .250, .016), .016, .005, [rect(1.28, .180, .010)], closed=True), 'shell', m @ move(0, 0, .074), wear=.22)
    # Hand holds both sides of the doorway.
    for s in (-1, 1):
        shell.grab(b, LADDER + s * (w + .075), 1.20, .46, WALL + .068)


def well(b):
    """The shaft towards the axis: lit from above, a ladder up its back."""
    w, back, top, high = WELL
    x0, x1 = LADDER - w, LADDER + w
    tiles = (-.004, 1.18, 2.34, 3.30, high)
    for y0, y1 in zip(tiles, tiles[1:]):
        for m, a, c in ((frame((0, 0, back), (1, 0, 0), (0, 0, 1)), x0, x1), (facing_right(x0), -WALL + .002, -back), (facing_left(x1), back, WALL - .002)):
            panel(b, m, box_of(a + .003, c - .003, y0 + .004, y1 - .004), 0, -.036, 'wellgrey', corner=.014, edge=.005, cell=.20, wear=.05, rim=.34)
    b.add(box(2 * w + .16, high + .1, .02, .002, base=True), 'pit', move(LADDER, high / 2, back - .046))
    for s in (-1, 1):
        b.add(box(.02, high + .1, WALL - back + .02, .002, base=True), 'pit', move(LADDER + s * (w + .046), high / 2, (WALL + back) / 2 - .035))
    b.add(box(2 * w + .1, high - top, .03, .002, base=True), 'girder', move(LADDER, (high + top) / 2 + .03, WALL - .062))
    panel(b, DECK_, box_of(x0 + .002, x1 - .002, -WALL + .003, -back - .002), 0, -.034, 'treadplate', corner=.01, edge=.003, cell=.2, wear=.22, rim=.3)
    b.add(box(2 * w + .1, .02, WALL - back + .1, .002, base=True), 'pit', move(LADDER, -.044, (WALL + back) / 2))
    # Collars on the way up; the last one is the hatch, open, with the light of the spoke behind it.
    lid = frame((LADDER, high, (WALL + back) / 2 - .02), (1, 0, 0), (0, -1, 0))
    b.add(plate(rect(2 * w + .02, WALL - back + .02, .02), .05, .008, [circle(.345, 24)], closed=True), 'hoop', lid, wear=.1)
    b.add(torus(.355, .030, 40, 10, 'paint'), 'signal', lid @ move(0, 0, .055) @ UP, wear=.2)
    r, z, step = RUNGS['half'], RUNGS['z'], RUNGS['step']
    for s in (-1, 1):
        b.add(tube([(LADDER + s * r, -.004, z), (LADDER + s * r, high + .02, z)], RUNGS['r'], 14, 'paint', caps=False), 'rail', wear=.10)
        b.add(lathe([(0, 0), (0, .058), (.008, .058), (.016, .036), (.016, 0)], 16), 'steel', move(LADDER + s * r, 0, z) @ dress.HOOK)
        for y in (.62, 1.74, 2.86, 3.70):
            b.add(tube([(LADDER + s * r, y, z), (LADDER + s * r, y, back - .004)], .016, 10, 'paint', caps=False), 'girder')
            b.add(lathe([(0, 0), (0, .045), (.008, .045), (.014, .026), (.014, 0)], 14), 'steel', frame((LADDER + s * r, y, back), (1, 0, 0), (0, 0, 1)) @ UP)
    for k in range(1, int(high / step) + 1):
        b.add(tube([(LADDER - r, k * step, z), (LADDER + r, k * step, z)], .0165, 12, caps=False), 'grip', wear=.35)
        for s in (-1, 1):
            b.add(drum(.022, .025, .004, 14, 'paint', start=-.011), 'rail', move(LADDER + s * (r - .030), k * step, z), wear=.2)
    # The travelling line one clips on to, a hook and its strap left on it.
    x = LADDER + .50
    b.add(tube([(x, .10, back + .10), (x, high, back + .10)], .006, 7, caps=False), 'bright')
    for y in (.12, 2.10):
        b.add(box(.06, .05, .115, .008, base=True), 'girder', move(x, y, back + .055), wear=.2)
    b.add(torus(.034, .006, 20, 6), 'bright', move(x, 1.22, back + .125) @ turn('y', 90))
    b.add(box(.10, .055, .055, .010, base=True), 'signal', move(x, 1.275, back + .10), wear=.2)
    dress.strap(b, move(x, 1.18, back + .078), 'signal', .54)
    for q in (.075, .125):                              # services that go the same way
        shell.conduit(b, 0, x0 + q, .02, high, back, .014, 'steel')


def ducts(b):
    """Everything that comes down the spoke is shared out from here."""
    z, y = WALL + .30, 2.86
    b.add(tube([(-HALF - .02, y, z), (.52, y, z), (.52, LINER + .02, z)], .105, 20, 'wrap', radius=.20, steps=7, caps=False), 'lagging')
    for x in (-3.42, -1.82, 0):
        b.add(torus(.108, .010, 24, 6), 'steel', move(x, y, z))
        b.add(tube([(x, y + .10, z), (x, LINER, z)], .010, 7, caps=False), 'steel')
    b.add(tube([(-HALF - .02, 2.66, WALL + .215), (.62, 2.66, WALL + .215), (.62, 2.66, WALL - .02)], .034, 14, 'paint', radius=.09, steps=6, caps=False), 'teal', wear=.12)
    for x in (-3.42, -1.0, .30):
        flange(b, move(x, 2.66, WALL + .215), .034)
    for x in (-3.05, -.50):
        b.add(box(.035, .035, .222, .004, base=True), 'girder', move(x, 2.66, WALL + .105))
        b.add(torus(.038, .008, 18, 6), 'steel', move(x, 2.66, WALL + .215))
    for k, r in enumerate((.017, .013, .015)):
        b.add(shop.rope([(-HALF, 2.56 - .036 * k, WALL + .035), *[(xx, 2.56 - .036 * k - .008 * math.sin(xx * 5 + k), WALL + .035) for xx in np.linspace(-3.8, 1.02, 30)], (1.10, 2.60, WALL + .035), (1.16, 2.62, WALL + .030)], r, 7), 'rubber' if k != 1 else 'oxblood', tint=1.5)
    for x in np.arange(-3.6, .8, .62):
        b.add(box(.030, .135, .060, .004, base=True), 'steel', move(x, 2.522, WALL + .026))


def lamps(b):
    """Caged lights on the two middle ribs; the lens is drawn by the page."""
    for x in (RIBS[1], RIBS[2]):
        m = REAR @ move(x, 2.18, .132)
        b.add(plate(rect(.125, .33, .030), .030, .006, closed=True), 'shell', m, wear=.2)
        for s in (-1, 0, 1):
            b.add(tube([(-.050, s * .085, .026), (-.050, s * .085, .092), (.050, s * .085, .092), (.050, s * .085, .026)], .0050, 7, radius=.028, steps=4, caps=False), 'steel', m)
        b.add(tube([(0, -.155, .026), (0, -.135, .096), (0, .135, .096), (0, .155, .026)], .0050, 7, radius=.03, steps=4, caps=False), 'steel', m)
        b.add(tube([(0, .160, .012), (0, .40, .012)], .010, 8, caps=False), 'steel', m)


def console(b):
    rooms.console(b)
    x, y, z = MONITOR
    # Under it: a cabinet with louvres, its cable down, somebody's stool pushed in.
    q = At(b, move(0, 0, WALL + 1.606))
    from joinery import carcass, surround, leaf, paddle, screws
    front = -1.606 + .30
    carcass(q, x, 0, 1.30, .74, front - .004, 'cab')
    surround(q, x, 0, 1.30, .74, front - .004, 'cab', [(-.62, -.005, .13, .71), (.005, .62, .13, .71)])
    for s in (-1, 1):
        m = move(x + s * .3125, .42, front)
        leaf(q, m, .607, .572, 'cab', hinge=s, slots=[(0, -.15, .36, .12, 4)])
        paddle(q, m @ move(-s * .225, .06, -.006))
    for dx in (-.42, .30):
        b.add(tube([(x + dx, .73, WALL + .16), (x + dx, .90, WALL + .16)], .020, 9, caps=False), 'steel')
    dress.stool(b, dress.at(x + .30, 0, WALL + .86, 20), 'oxblood')
    b.add(box(.030, .014, .010, .001, base=True), 'cream', move(x - .455, y + .235 + .245 + .030, z + .163))      # tape over somebody's note


def sides(b):
    for m, s in ((facing_right(-HALF), -1), (facing_left(HALF), 1)):
        for z0, z1 in zip(ROWS, ROWS[1:]):
            a, c = (-z1, -z0) if s < 0 else (z0, z1)
            for y0, y1, finish in ((.004, DADO, 'dado'), (DADO, 2.50, 'wall'), (2.50, LINER, 'wall')):
                panel(b, m, box_of(a + .006, c - .006, y0 + .004, y1 - .004), 0, -.041, finish, corner=.022, edge=.006, cell=.30, wear=.03, rim=.28)
        b.add(box(FRONT - WALL + .1, LINER + .06, .006, .001, base=True), 'pit', m @ move((FRONT + WALL) / 2 * (1 if s > 0 else -1), LINER / 2, -.045))
    # Left: lockers for what is worn up there. Right: hose, lines, crates waiting for the hoist.
    q = At(b, move(0, 0, WALL + 1.606))
    cabinets.locker(q, -3.43, 0, .98, 2.12, -1.606 + .50, 'olive')
    dress.crate(b, dress.at(-3.36, 2.12, WALL + .26, 3), .52, .20, .36, 'plastic')
    m = REAR @ move(3.40, 1.60, 0)
    dress.hosereel(b, m)
    dress.crate(b, dress.at(3.36, 0, WALL + .42, -4), .80, .42, .56, 'teal')
    dress.crate(b, dress.at(3.40, .445, WALL + .40, 5), .60, .32, .42, 'plastic')
    m = facing_left(HALF) @ move(-1.30, 1.92, 0)
    dress.hooks(b, m, 5, .20)
    dress.strap(b, m @ move(-.40, 0, 0), 'signal', .70)
    dress.coil(b, m @ move(-.20, .02, .02), .16, 5)
    dress.coat(b, m @ move(.20, .01, .05), .80, .42, 'navy', seed=2)
    m = facing_right(-HALF) @ move(.35, 1.72, 0)
    dress.board(b, m, 1.05, .66, 'cork', [(-.30, .05, .21, .28, 3, 'paper'), (.02, .08, .26, .19, -2, 'paper'), (.32, -.06, .18, .24, 4, 'ochre')])


def lobby():
    b = Body('lobby', FINE, 401)
    floor(b)
    ceiling(b)
    wall(b)
    for x in RIBS:
        rib(b, x)
    well(b)
    ducts(b)
    lamps(b)
    console(b)
    sides(b)
    return b


# ----------------------------------------------------------- for the small ones
def table():
    """A pedestal that stands on the turntable; its own plate turns on top of it. Origin on the floor."""
    b = Body('lobbyTable', FINE, 402)
    b.add(lathe([(0, 0), (0, .375), (.012, .385), (.034, .385), (.046, .370), (.052, .20), (.085, .135), (.115, .118), (.115, 0)], 48, 'paint'), 'hoop', dress.HOOK, wear=.18)
    for k in range(8):
        b.add(nut(.016, .013), 'steel', turn('y', k * 45 + 12) @ move(.315, .047, 0) @ turn('x', -90))
    prof = [(.10, 0), (.10, .095)]
    for k in range(9):                                   # rubber bellows over the lift
        y = .115 + k * .058
        prof += [(y, .094), (y + .018, .116), (y + .032, .116), (y + .050, .094)]
    b.add(lathe([*prof, (.650, 0)], 36, 'paint'), 'rubber', dress.HOOK)
    b.add(lathe([(.640, 0), (.640, .125), (.660, .135), (.700, .150), (.745, .30), (.775, .520), (.790, .600), (TABLE - .030, .620), (TABLE - .006, .620), (TABLE - .002, .612), (TABLE - .002, .566), (TABLE - .020, .564), (TABLE - .020, 0)], 72, 'paint'), 'shell', dress.HOOK, wear=.16)
    b.add(torus(.620, .012, 72, 8, 'paint'), 'rubber', move(0, TABLE - .030, 0) @ dress.HOOK)
    m = turn('y', 24)                                    # height lever and its lamp
    b.add(tube([(.0, .69, .13), (.0, .675, .40), (.0, .690, .60)], .009, 8, radius=.05), 'steel', m)
    b.add(drum(.075, .015, .004, 12, 'paint'), 'oxblood', m @ move(0, .690, .59) @ turn('y', -90), wear=.2)
    return b


# ----------------------------------------- what the monitor shows: the bridge
def bridge():
    """Seen from behind the two seats (seats.py; +z is ahead). Only ever a small picture: large shapes, few parts."""
    b = Body('bridge', FINE, 403)
    b.add(box(4.4, .05, 4.2, .01, base=True), 'floor', move(0, -.026, -.2))
    # Nose: five windows between heavy struts, leaning back over the desk.
    low, high = [(-1.95, 1.02, .75), (-1.12, .98, 1.62), (-.40, .96, 1.86), (.40, .96, 1.86), (1.12, .98, 1.62), (1.95, 1.02, .75)], [(-1.55, 2.12, .30), (-.90, 2.20, .98), (-.33, 2.22, 1.16), (.33, 2.22, 1.16), (.90, 2.20, .98), (1.55, 2.12, .30)]
    for p, q in zip(low, high):
        b.add(tube([p, q], .058, 10, 'paint', caps=False), 'hoop', wear=.2)
    for line in (low, high):
        b.add(tube(line, .070, 10, 'paint', radius=.05, steps=3), 'hoop', wear=.2)
    # Desk below, roof above, cheeks.
    sect = lambda p: [(p[0], .02, p[2]), (p[0] * .90, .02, p[2] - .10), (p[0] * .82, .70, p[2] - .20), (p[0] * .74, .74, p[2] - .56), (p[0] * .76, .82, p[2] - .56), (p[0] * .93, 1.02, p[2] - .10), (p[0], 1.02, p[2])]
    b.add(loft([sect(p) for p in low]), 'dash', wear=.08)
    roof = lambda p: [(p[0], p[1], p[2]), (p[0], p[1] + .14, p[2]), (p[0], p[1] + .20, -2.2), (p[0], p[1] + .06, -2.2)]
    b.add(loft([roof(p) for p in high]), 'bridgewall', wear=.06)
    for s in (-1, 1):
        side_ = [(s * 1.95, 0, .75), (s * 1.95, 1.02, .75), (s * 1.55, 2.14, .30), (s * 1.55, 2.14, -2.2), (s * 1.95, 1.02, -2.2), (s * 1.95, 0, -2.2)]
        b.add(loft([[(x + s * d, y, z) for x, y, z in side_] for d in (0, .05)]), 'bridgewall', wear=.06)
        b.add(box(.36, .10, 1.5, .02, base=True), 'dash', move(s * 1.74, .92, -.30), wear=.1)
        for k in range(5):
            b.add(box(.20, .012, .13, .003, base=True), ('key', 'keydark', 'ochre')[k % 3], move(s * 1.72, .974, -.90 + k * .27), glow=.5 if k == 2 else 0)
    # Instruments: a row of lit screens on the desk, switches overhead, the engines' levers between the seats.
    for x, w, g in ((-1.02, .34, .8), (-.56, .40, 1.), (0, .46, .7), (.56, .40, 1.), (1.02, .34, .8)):
        z = 1.80 - .62 - abs(x) ** 1.6 * .30
        m = frame((x, .895, z + .22 - (-.03 if x == 0 else 0)), (-1, 0, 0), (0, .80, -.60))
        b.add(box(w, .20, .03, .006, base=True), 'bezel', m, wear=.1)
        b.add(box(w - .05, .15, .006, .001, base=True), 'glass', m @ move(0, 0, .016), glow=g)
    b.add(box(1.0, .06, .80, .015, base=True), 'dash', move(0, 2.24, .35))
    for i in range(9):
        for k in range(5):
            b.add(box(.045, .02, .045, .004, base=True), ('key', 'key', 'signal', 'ochre')[(i * 3 + k) % 4], move(-.40 + i * .10, 2.205, .06 + k * .14), glow=.7 if (i + 2 * k) % 7 == 0 else 0)
    b.add(box(.34, .62, .86, .03, base=True), 'dash', move(0, .31, .56), wear=.1)
    for k, x in enumerate((-.09, 0, .09)):
        b.add(tube([(x, .60, .55), (x, .80, .62 + .05 * k)], .010, 8), 'bright')
        b.add(drum(.075, .020, .006, 12, 'paint', start=-.0375), 'signal' if k == 1 else 'cream', move(x, .81, .62 + .05 * k))
    return b


def drifting():
    """A mug and a checklist nobody has put away: up there they stay where they are let go."""
    a, c = Body('bridgeMug', FINE, 404), Body('bridgeBook', FINE, 405)
    dress.mug(a, move(0, -.05, 0), 'signal')
    c.add(box(.21, .012, .28, .003, base=True), 'navy', wear=.2)
    c.add(box(.19, .016, .26, .002, base=True), 'paper', move(0, .012, 0) @ turn('z', 4))
    return [a, c]


def bodies():
    return [lobby(), dial('lobbyDial', 1.245, .034, (1.02, .52)), table(), dial('tableDial', .560, .018, (1.02, .52)), bridge(), *drifting(), seats.seat(), seats.pedestal()]


def company():
    b = Body('housing', FINE, 9)
    b.add(drum(.02, DISC + .03, .002, 48), 'girder', DECK_ @ move(0, 0, -.022) @ UP)
    return b


def scene(named):
    here = np.eye(4)
    return [('lobby', [('housing', here)]), ('lobbyDial', []), ('lobbyTable', [('lobbyDial', here)]), ('tableDial', []),
            ('bridge', [('pilotSeat', move(.62, 0, .0)), ('pilotSeat', move(-.62, 0, .0))]), ('bridgeMug', []), ('bridgeBook', []), ('pilotSeat', [('seatBase', here)]), ('seatBase', [('pilotSeat', here)])]


SEATS = move(0, 0, -20)


def placed(made):
    at = dict(lobbyTable=move(0, 0, 0), tableDial=move(0, TABLE, 0), bridge=SEATS, pilotSeat=SEATS @ move(.62, 0, 0), seatBase=SEATS @ move(.62, 0, 0))
    return [(b, at.get(b.name, np.eye(4))) for b in made if not b.name.startswith('bridgeM') and b.name != 'bridgeBook']


def standins():
    """For the check only: what the lining is fixed to."""
    b = Body('hull', FINE, 9)
    b.add(box(8.6, .10, 11.6, .004, base=True), 'girder', move(0, -.088, 1.8))
    b.add(box(8.6, .10, 10.2, .004, base=True), 'girder', move(0, LINER + .092, 2.4))
    b.add(plate([(-4.3, -.1), *[doorway(.06, -.1)[k] for k in (0, 5, 4, 3, 2, 1)], (4.3, -.1), (4.3, 3.3), (-4.3, 3.3)], .10, .002, closed=True), 'girder', REAR @ move(0, 0, -.146))
    for s in (-1, 1):
        b.add(box(.10, 3.4, 10.2, .004, base=True), 'girder', move(s * (HALF + .096), 1.6, 2.2))
        b.add(box(.10, 4.4, 1.1, .004, base=True), 'girder', move(LADDER + s * (WELL[0] + .098), 2.1, -3.1))
    b.add(box(1.5, 4.4, .10, .004, base=True), 'girder', move(LADDER, 2.1, WELL[1] - .096))
    b.add(box(8., .05, 20., .004, base=True), 'girder', move(0, -.07, -12))
    return b
