"""Cupboards of the crew deck, the water station, the sick bay's wall and couch, the doors of the washrooms.

Every front lies where the plain one lay: posters, hands, mugs and passers-by keep their places (tests/obs-furniture.test.js).
"""
import math
import numpy as np
import dress
from joinery import *


# ------------------------------------------------------------------ lockers
def locker(b, x, y, w, h, front, finish='olive', seed=0):
    """Two tall doors. The posters hang on their fields, so those stay calm."""
    carcass(b, x, y, w, h, front - .004, finish)
    e, kick, gap = .026, .10, .004
    surround(b, x, y, w, h, front - .004, finish, [(-w / 2 + e, w / 2 - e, kick + e, h - e)])
    lw, lh = (w - 2 * e - 3 * gap) / 2, h - kick - 2 * e - 2 * gap
    for s in (-1, 1):
        m = move(x + s * (lw + gap) / 2, y + kick + e + gap + lh / 2, front)
        leaf(b, m, lw, lh, finish, hinge=s, slots=[(0, -lh / 2 + .19, lw * .52, .15, 5), (0, lh / 2 - .13, lw * .30, .06, 2)], hinges=3)
        if s > 0:
            paddle(b, m @ move(-lw / 2 + .075, -.02, -.006))
        card(b, m @ move(0, lh / 2 - .235, -.006))
    b.add(box(.012, .16, .010, .003), 'steel', move(x - gap, y + 1.18, front), wear=.3)                    # cover strip where the doors meet
    screws(b, move(x, y, front - .004), [(sx * (w / 2 - .013), hy) for sx in (-1, 1) for hy in (.16, h * .5, h - .05)], .006)


def bedroll(b, m, l=.52, r=.082, finish='blanketwool'):
    rings = []
    for t in np.linspace(-1, 1, 9):
        rings.append([(t * l / 2, r * (1 - .06 * abs(t) ** 4) * (1 + .03 * math.sin(k * 5 + t * 6)) * math.sin(k * math.tau / 18) * .92, r * math.cos(k * math.tau / 18)) for k in range(18)])
    b.add(loft(rings), finish, m)
    for t in (-.30, .28):
        b.add(torus(r * .97, .006, 22, 6, 'paint'), 'leather', m @ move(t * l, 0, 0))
        b.add(box(.026, .020, .010, .003, base=True), 'steel', m @ move(t * l, 0, r + .004))
    for s in (-1, 1):                                    # the roll's end: turns of cloth
        for f in (.72, .45, .20):
            b.add(torus(r * f, .005, 18, 5, 'paint'), finish, m @ move(s * l / 2, 0, 0), tint=.8)


def lockers():
    b = Body('lockerHab', FINE, 71)
    locker(b, 2.1, HAB, 1.54, 2.31, -.696)
    dress.crate(b, dress.at(1.78, HAB + 2.31, -1.16, 4), .46, .15, .34, 'plastic')
    out = [b]
    b = Body('lockerLounge', FINE, 72)
    locker(b, 11.55, HAB, 1.35, 2.35, -.666)
    bedroll(b, move(11.40, HAB + 2.35 + .074, -1.10) @ turn('y', 5))
    return out + [b]


# ------------------------------------------------------------ drinking water
WATER_X, WATER_FRONT = -3.784, -.586


def tap(b, m, knob):
    """Push-lever tap: m on the back of the niche's lintel, the spout reaching forward."""
    b.add(box(.062, .070, .030, .008), 'stainless', m)
    b.add(tube([(0, 0, .02), (0, 0, .150), (0, -.052, .150)], .0125, 10, radius=.030, steps=5), 'bright', m)
    b.add(lathe([(-.012, 0), (-.012, .017), (.014, .017), (.016, .013), (.016, 0)], 12), 'stainless', m @ move(0, -.045, .150) @ turn('z', -90))
    b.add(lathe([(0, .010), (.020, .010), (.022, .018), (.034, .018), (.037, .012), (.037, 0)], 14, 'paint'), knob, m @ move(0, .010, .095) @ turn('z', 90), wear=.2)


def water():
    b, x, w, h, F = Body('waterStation', FINE, 73), WATER_X, 1.25, 2.35, WATER_FRONT
    carcass(b, x, 0, w, h, F - .004, 'cab', inside=.40)
    m = move(x, 0, F)
    niche, bay, dial = (0, 1.395, .74, .60), (.300, .565, .46, .70), (0, 1.905, .42, .150)
    hole = lambda q: rect(q[2], q[3], .018, (q[0], q[1]))
    door = (-.285, .565, .56, .84)
    panel(b, m, between(-w / 2, w / 2, .10, h), 0, -.030, 'cab', [hole(niche), hole(bay), hole(dial), rect(door[2] + .008, door[3] + .008, .012, door[:2])], corner=.010, edge=.005, cell=.17, wear=.05, rim=.26)
    screws(b, m, [(sx * (w / 2 - .022), hy) for sx in (-1, 1) for hy in (.15, 1.04, 1.76, 2.30)], .007)
    # The niche: lined in stainless, a drip tray standing out of it where the mug has always stood.
    q = m @ move(niche[0], niche[1], -.002)
    recess(b, q, niche[2], niche[3], .27, 'stainless', cut=.018, rows=4)
    b.add(plate(rect(niche[2] + .05, niche[3] + .05, .030), .012, .004, [rect(niche[2], niche[3], .018)], closed=True), 'stainless', q @ move(0, 0, .001), wear=.1)
    b.add(box(.66, .085, .10, .012, base=True), 'stainless', q @ move(0, niche[3] / 2 - .045, -.20))
    for s, knob in ((-1, 'teal'), (1, RED)):
        tap(b, q @ move(s * .15, .195, -.150), knob)
    t = move(x, 1.046, -.400)
    b.add(plate(rect(.78, .42, .02), .024, .004, [rect(.72, .36, .012)], closed=True), 'stainless', top(x, 1.046, -.400), wear=.1)
    b.add(box(.74, .006, .38, .002, base=True), 'pit', t @ move(0, .001, 0))
    for k in range(9):
        b.add(box(.722, .014, .012, .003, base=True), 'steel', t @ move(0, .012, -.160 + k * .040))
    for s in (-1, 1):
        b.add(plate([(0, 0), (.30, 0), (.30, -.016), (.022, -.150), (0, -.150)], .012, .003, closed=True), 'stainless', side(x + s * .30 + .006, 1.046, F, 1) @ np.diag([-1., 1, 1, 1]) @ move(0, 0, 0))
    # Display behind glass.
    q = m @ move(dial[0], dial[1], -.002)
    recess(b, q, dial[2], dial[3], .022, 'bezel', 'glass', cut=.014, rows=2, dirt=0)
    b.add(plate(rect(dial[2] + .044, dial[3] + .044, .024), .012, .004, [rect(dial[2], dial[3], .014)], closed=True), 'bezel', q @ move(0, 0, .001), wear=.15)
    # Filters where anyone can see that they need changing, their pipework, a pressure gauge.
    q = m @ move(bay[0], bay[1], -.002)
    recess(b, q, bay[2], bay[3], .26, 'olivedark', cut=.018, rows=4)
    b.add(plate(rect(bay[2] + .05, bay[3] + .05, .030), .012, .004, [rect(bay[2], bay[3], .018)], closed=True), 'cab', q @ move(0, 0, .001), wear=.2)
    for i, fx in enumerate((-.110, .050)):
        c = q @ move(fx, -.24, -.115)
        b.add(lathe([(0, 0), (0, .046), (.010, .056), (.030, .058), (.330, .058), (.345, .062), (.365, .062), (.370, .050), (.370, 0)], 20, 'paint'), ('linen', 'upholstery')[i], c @ dress.HOOK, dirt=.06)
        b.add(lathe([(.366, 0), (.366, .064), (.405, .066), (.412, .058), (.420, .030), (.420, 0)], 20), 'stainless', c @ dress.HOOK)
        b.add(lathe([(.08, .0585), (.08, .0592), (.25, .0592), (.25, .0585)], 20, 'paint'), 'paper', c @ dress.HOOK)
    b.add(tube([(-.215, -.34, -.115), (-.215, .235, -.115), (-.110, .235, -.115), (-.110, .17, -.115)], .011, 9, radius=.03, caps=False), 'copper', q)
    b.add(tube([(-.055, .145, -.115), (-.005, .145, -.115)], .011, 9, caps=False), 'copper', q)
    b.add(tube([(.050, .17, -.115), (.050, .262, -.115), (.050, .345, -.170)], .011, 9, radius=.03, caps=False), 'copper', q)
    b.add(tube([(.108, .145, -.115), (.170, .145, -.115), (.170, .145, -.060)], .007, 8, radius=.02, caps=False), 'copper', q)
    gauge(b, q @ move(.170, .145, -.062), .040)
    d = m @ move(door[0], door[1], 0)
    leaf(b, d, door[2], door[3], 'cab', hinge=-1, slots=[(0, -.29, .30, .10, 3)])
    paddle(b, d @ move(.205, .06, -.006))
    card(b, d @ move(0, .30, -.006))
    # Between the two brackets of the tray: the towel nobody admits to.
    b.add(tube([(-.265, 1.018, 0), (-.265, 1.018, .050), (-.005, 1.018, .050), (-.005, 1.018, 0)], .006, 8, radius=.014, caps=False), 'bright', m)
    dress.hung(b, m @ move(-.135, 1.018, .050), 'water', 'oat', 'teal')
    return [b]


# ---------------------------------------------------------------- washrooms
def washdoor():
    """Sliding leaf, drawn round the middle of its face like the plain one: 1.47 x 2.46, front at z = .094."""
    b, w, h = Body('washDoor', FINE, 74), 1.47, 2.46
    m = move(.735, 1.30, .094)
    b.add(box(w - .02, h - .02, .118, .004, base=True), 'girder', m @ move(0, 0, -.083))
    b.add(plate(rect(w, h, .020), .034, .006, [rect(w - .14, h - .14, .06)], closed=True), 'clinic', m @ move(0, 0, -.034), wear=.16)
    # One big field, deeper than its edge; a sill of bare steel where feet and trolleys knock.
    vent = rect(.80, .17, .02, (0, -.93))
    panel(b, m @ move(0, 0, -.012), rect(w - .134, h - .134, .06), 0, -.016, 'clinic', [vent], corner=0, edge=.002, cell=.20, wear=.04, rim=.26)
    b.add(plate(rect(w - .16, .30, .02), .004, .0015, [rect(.80, .17, .02)], closed=True), 'stainless', m @ move(0, -.93, -.012), wear=.1)
    b.add(box(.81, .18, .003, .001), 'black', m @ move(0, -.93, -.030))
    for k in range(4):
        b.add(box(.80, .036, .003, .001), 'stainless', m @ move(0, -.93 - .063 + k * .042, -.018) @ turn('x', 40))
    screws(b, m @ move(0, -.93, -.008), corners(w - .16, .30, .020), .007)
    # A bar to pull in a plate of its own, the bolt's thumb turn, the lamp's rim (the lamp itself changes colour).
    q = m @ move(.560, -.13, -.012)
    b.add(plate(rect(.115, .46, .020), .008, .003, [rect(.070, .40, .016)], closed=True), 'stainless', q, wear=.15)
    b.add(box(.080, .41, .003, .001), 'black', q @ move(0, 0, -.001))
    b.add(tube([(0, -.165, 0), (0, -.165, .046), (0, .165, .046), (0, .165, 0)], .011, 10, radius=.022, caps=False), 'bright', q)
    q = m @ move(.550, .32, -.012)
    b.add(plate(rect(.120, .135, .016), .010, .003, closed=True), 'girder', q, wear=.2)
    b.add(lathe([(.008, .030), (.018, .030), (.020, .025), (.012, .022), (.012, 0)], 18), 'steel', q @ move(0, .018, 0) @ UP)
    b.add(box(.045, .012, .012, .004), 'bright', q @ move(0, -.040, .009) @ turn('z', 25))
    for sy in (-1, 1):                                   # guide shoes
        for sx in (-1, 1):
            b.add(box(.12, .040, .022, .005), 'girder', m @ move(sx * .56, sy * (h / 2 - .035), 0), wear=.2)
    return b


def washframe():
    """Fixed channel round the leaf: origin on the floor under the middle of the door, z as in the cabin."""
    b = Body('washFrame', FINE, 75)
    for s in (-1, 1):
        x = s * .787
        b.add(loft([[(x + s * .015 + px, y, -1.53 + pz) for px, pz in rect(.085, .150, .012)] for y in np.linspace(.002, 2.47, 7)]), 'girder', wear=.12)
        b.add(plate(rect(.012, 2.38, .003), .010, .003, closed=True), 'rubber', move(x - s * .030, 1.27, -1.500) @ turn('y', -90 * s))
        for y in (.32, 1.26, 2.19):
            b.add(box(.080, .130, .030, .006), 'steel', move(x + s * .004, y, -1.456 - .006), wear=.12)
            screws(b, move(x + s * .004, y, -1.432), [(0, -.038), (0, .038)], .010)
    lid = [(-.075, -.090), (.085, -.090), (.085, .045), (.050, .075), (-.075, .075)]
    b.add(loft([[(x, 2.545 + py, -1.545 + pz) for pz, py in lid] for x in np.linspace(-.85, .85, 6)]), 'girder', wear=.14)
    b.add(box(.34, .060, .012, .004), 'steel', move(.42, 2.535, -1.461), wear=.1)
    screws(b, move(.42, 2.535, -1.449), [(-.15, 0), (.15, 0)], .007)
    b.add(plate(rect(1.52, .20, .01), .014, .004, closed=True), 'treadstep', top(0, .040, -1.535), wear=.3)
    return b


shop.kit.FINISH['treadstep'] = (0x77766e, 1, .46, 0, .30)
shop.kit.NAMES[:] = list(shop.kit.FINISH)


# ----------------------------------------------------------------- sick bay
MED_X, BED_X, BED_Z, BED_TOP, BED_W, BED_L = 2.14, 4.664, -.22, .62, 1.06, 2.78
MED_WALL = -1.44


def dispensary():
    """Supply cabinet: a closed side with the cross, open shelves behind bars beside it."""
    b, x, y, w, h, F = Body('medCabinet', FINE, 76), MED_X, OPS, 1.28, 2.46, -.314
    carcass(b, x, y, w, h, F - .004, 'clinic', inside=.40)
    e, gap = .026, .030
    half = w / 2 - e - gap / 2                          # each side of the middle post
    lw, left, right = half - .008, -(gap + half) / 2, (gap + half) / 2
    shelf = (right, 1.695, half - .02, 1.34)
    low = (right, .565, lw, .82)
    surround(b, x, y, w, h, F - .004, 'clinic', [(-w / 2 + e, -gap / 2, .10 + e, h - e), (gap / 2, w / 2 - e, .10 + e, .985), (right - shelf[2] / 2, right + shelf[2] / 2, 1.025, 2.365)])
    lh = h - .10 - 2 * e - .008
    m = move(x + left, y + .104 + e + lh / 2, F)
    leaf(b, m, lw, lh, 'clinic', hinge=-1, slots=[(0, -lh / 2 + .17, lw * .5, .10, 3)], hinges=3)
    paddle(b, m @ move(lw / 2 - .075, -.10, -.006))
    q = m @ move(0, .47, -.006)
    b.add(plate(rect(.40, .40, .03), .003, .001, closed=True), 'teal', q, wear=.12)
    b.add(plate([(-.055, -.145), (.055, -.145), (.055, -.055), (.145, -.055), (.145, .055), (.055, .055), (.055, .145), (-.055, .145), (-.055, .055), (-.145, .055), (-.145, -.055), (-.055, -.055)], .003, .001, closed=True), 'cream', q @ move(0, 0, .003), wear=.1)
    m = move(x + low[0], y + low[1], F)
    leaf(b, m, low[2], low[3] - .004, 'clinic', hinge=1, slots=[(0, -.27, lw * .5, .10, 3)])
    paddle(b, m @ move(-lw / 2 + .075, .10, -.006))
    card(b, m @ move(.02, .27, -.006))
    m = move(x + shelf[0], y + shelf[1], F - .006)
    recess(b, m, shelf[2], shelf[3], .30, 'clinic', cut=.010, rows=4)
    rng = np.random.default_rng(12)
    for i, ys in enumerate((-.669, -.235, .165, .455)):
        if i:
            b.add(box(shelf[2] - .004, .014, .285, .003, base=True), 'stainless', m @ move(0, ys - .007, -.150))
        b.add(tube([(-shelf[2] / 2, ys + .055, -.020), (shelf[2] / 2, ys + .055, -.020)], .0055, 8, caps=False), 'bright', m)
        px = -shelf[2] / 2 + .03
        while px < shelf[2] / 2 - .06:
            kind, size = rng.integers(4), rng.uniform(.85, 1.15)
            q = m @ move(0, ys, 0)
            if kind == 0:
                r = .030 * size
                jar(b, q @ move(px + r, 0, -.085 - rng.uniform(0, .03)), r, .115 * size, 'amberglass', 'pill')
                px += 2 * r + .010
            elif kind == 1:
                r = .027 * size
                jar(b, q @ move(px + r, 0, -.085), r, .135 * size, 'pill', 'teal')
                px += 2 * r + .010
            elif kind == 2:
                pw = .085 * size
                packet(b, q @ move(px + pw / 2, 0, -.100), pw, .12 * size, .07, 'pill', ('teal', RED, 'ochre')[int(rng.integers(3))])
                px += pw + .008
            else:
                r = .036 * size
                tin(b, q @ move(px + r, 0, -.095), r, .085 * size, 'steel')
                px += 2 * r + .012
    return b


def sickwall():
    """The wall behind the couch and what is screwed to it: monitor, cartridges, gases, scanner."""
    b, y, z = Body('medWall', FINE, 77), OPS, MED_WALL
    edges = (1.63, 2.86, 4.79, 6.67)
    for i, (a, c) in enumerate(zip(edges, edges[1:])):
        panel(b, move(0, y, z), between(a + .003, c - .003, .075, 2.725), 0, -.060, 'clinic', corner=.016, edge=.006, cell=.24, wear=.02, rim=.24)
        screws(b, move(0, y, z), [(px, hy) for px in (a + .035, c - .035) for hy in (.12, 1.05, 2.02, 2.68)], .008)
    for s, x in ((-1, 1.63), (1, 6.67)):
        panel(b, side(x, y, (z + WALL) / 2, s), rect(z - WALL, 2.64, 0, (0, 1.40)), 0, -.012, 'clinic', corner=0, edge=.002, cell=.30)
    panel(b, move(0, y, z), between(1.66, 6.64, 2.415, 2.487), .004, -.002, 'teal', corner=.008, edge=.002, cell=.30, wear=.10)
    # Monitor on its bracket. The picture is drawn by medical.js at z = -.675 into this opening.
    b.add(box(.30, .42, .32, .010, base=True), 'girder', move(3.87, y + 1.80, -1.31), wear=.1)
    ring = lambda w, h, zz: [(3.87 + px, y + 1.81 + py, zz) for px, py in rect(w, h, .05)]
    b.add(loft([ring(1.30, .74, -1.18), ring(1.56, .96, -1.02), ring(1.60, 1.00, -.90), ring(1.60, 1.00, -.752)]), 'shell', wear=.06)
    b.add(plate(rect(1.60, 1.00, .05), .034, .010, closed=True), 'case', move(3.87, y + 1.81, -.752), wear=.14)
    from rooms import hood
    hood(b, move(3.75, y + 1.87, -.720), 0, 0, 1.166, .656, .082, .040, 'bezel')
    f = move(3.87, y + 1.81, -.718)
    for k in range(3):
        q = f @ move(.690, .26 - k * .20, 0)
        b.add(lathe([(0, 0), (0, .042), (.006, .042), (.010, .034), (.034, .031), (.038, .026), (.038, 0)], 20, 'fins'), 'bezel', q @ UP, wear=.15)
        b.add(box(.005, .024, .003, .001), 'cream', q @ turn('z', (-50, 20, 95)[k]) @ move(0, .013, .038))
    for k in range(5):
        b.add(box(.100 if k < 4 else .16, .044, .016, .004), ('key', 'key', 'keydark', 'key', 'teal')[k], f @ move(-.60 + k * .135 + (.03 if k == 4 else 0), -.418, 0), wear=.06)
    b.add(tube([(.36, -.42, -.002), (.36, -.42, .040), (.60, -.42, .040), (.60, -.42, -.002)], .008, 8, radius=.014, caps=False), 'steel', f)
    b.add(tube([(3.60, y + 2.24, -1.05), (3.60, y + 2.60, -1.05), (3.60, y + 2.60, -1.34)], .020, 10, radius=.06, caps=False), 'steel')
    # Two racks of diagnostic cartridges.
    for i, x in enumerate((5.08, 5.48)):
        b.add(plate(rect(.33, .78, .02), .030, .005, closed=True), 'girder', move(x, y + 1.96, z), wear=.1)
        b.add(box(.31, .75, .20, .008), 'shell', move(x, y + 1.96, z + .02), wear=.08)
        for k in range(3):
            q = move(x, y + 2.205 - k * .235, z + .22)
            b.add(box(.272, .205, .060, .008), 'pill', q, wear=.08)
            b.add(box(.150, .034, .004, .001), 'black', q @ move(.040, .050, .060))
            b.add(box(.028, .034, .004, .001), ('teal', 'ochre', 'teal')[(i + k) % 3], q @ move(-.095, .050, .060))
            pull(b, q @ move(0, -.045, .060), .13, .006, .024)
    # Gas outlets on their own rail, a hose for the couch.
    b.add(plate(rect(1.16, .22, .03), .028, .006, closed=True), 'shell', move(4.24, y + 1.16, z), wear=.12)
    for k, c in enumerate(('teal', 'cream', 'ochre', 'cream', RED)):
        q = move(3.80 + k * .22, y + 1.175, z + .028)
        b.add(lathe([(0, 0), (0, .050), (.010, .050), (.016, .040), (.034, .036), (.036, .022), (.022, .018), (.022, 0)], 18, 'paint'), 'steel', q @ UP)
        b.add(torus(.043, .0055, 20, 6, 'paint'), c, q @ move(0, 0, .014) @ UP)
    b.add(tube([(BED_X + .82, y + .060, -.55), (BED_X + .90, y + .030, -.95), (BED_X + .86, y + .10, -1.34), (BED_X + .30, y + .80, -1.375), (4.46, y + .92, -1.375), (4.46, y + 1.175, -1.365), (4.46, y + 1.175, -1.41)], .013, 9, 'paint', radius=.16, steps=7, caps=False), 'rubber')
    # Hand scanner in its charger, the cord back into the box.
    q = move(6.14, y + 1.60, z)
    b.add(box(.46, .84, .150, .020), 'shell', q, wear=.12)
    b.add(plate(rect(.40, .78, .03), .012, .004, [rect(.30, .34, .03, (0, -.12))], closed=True), 'case', q @ move(0, 0, .150), wear=.15)
    b.add(box(.31, .35, .003, .001), 'black', q @ move(0, -.12, .150))
    b.add(loft([[(px * f, py, pz + dz) for px, pz in shop.ellipse(0, 0, .040, .032, 12, 3)] for py, f, dz in ((-.27, .85, .185), (-.255, 1., .190), (-.12, .95, .192), (-.04, 1.3, .200), (.00, 1.6, .205), (.030, 1.5, .200))]), 'clinic', q, wear=.1)
    b.add(box(.092, .050, .006, .003), 'glass', q @ move(0, -.012, .232) @ turn('x', -8))
    coil = [(.055 + .016 * math.cos(t * math.tau * 9), -.285 - .085 * math.sin(math.pi * t) + .004, .175 + .012 * math.sin(t * math.tau * 9)) for t in np.linspace(0, 1, 70)]
    b.add(rope([(p[0] - .055 * (1 - i / 69) + .08 * i / 69, p[1], p[2]) for i, p in enumerate(coil)], .0036, 5), 'bezel', q)
    screws(b, q @ move(0, 0, .162), corners(.40, .78, .022), .007)
    return b


def couch():
    """The two feet stay; the platform rises with its patient. Both round the couch's own middle on the floor."""
    feet = Body('medFeet', FINE, 78)
    for x in (-.82, .82):
        feet.add(plate(rect(.52, .88, .05), .022, .006, closed=True), 'girder', top(x, .0, 0), wear=.3)
        feet.add(loft([[(x + px, yy, pz) for px, pz in rect(w, d, .04)] for w, d, yy in ((.46, .80, .020), (.42, .72, .080), (.30, .34, .150), (.28, .30, .165))]), 'shell', wear=.18)
        feet.add(lathe([(.150, .130), (.300, .125), (.308, .115), (.308, .092)], 24, 'paint'), 'case', move(x, 0, 0) @ dress.HOOK, wear=.1)
        screws(feet, top(x, .022, 0), corners(.52, .88, .035), .011)
    b, t, w, l = Body('medCouch', FINE, 79), BED_TOP, BED_W, BED_L
    prof = [(-w / 2 + .05, t - .295), (w / 2 - .05, t - .295), (w / 2 + .03, t - .235), (w / 2 + .05, t - .165), (w / 2 + .045, t - .095), (-w / 2 - .045, t - .095), (-w / 2 - .05, t - .165), (-w / 2 - .03, t - .235)]
    b.add(loft([[(x, py, pz * f) for pz, py in prof] for x, f in [(-l / 2 - .06, .93), (-l / 2 - .02, 1), *[(q, 1) for q in np.linspace(-1.05, 1.05, 7)], (l / 2 + .02, 1), (l / 2 + .06, .93)]]), 'case', wear=.10)
    b.add(box(l - .5, .030, w - .25, .004, base=True), 'girder', move(0, t - .305, 0))
    # Upholstery in three lengths, seams between them; the sheet lies where the body lies.
    for a, c in ((-l / 2 + .01, -.62), (-.61, .44), (.45, l / 2 - .01)):
        ring = lambda f, yy: [((a + c) / 2 + px, yy, pz) for px, pz in rect((c - a) - 2 * f, w - .02 - 2 * f, .05)]
        b.add(loft([ring(.012, t - .096), ring(0, t - .075), ring(0, t - .025), ring(.010, t - .006), ring(.030, t)]), 'upholstery', wear=.04)
    sheet = lambda u, v: (-l / 2 + .10 + u * (l - .22), t + .010 + .0018 * math.sin(u * 31) * math.sin(v * 7 + u * 4) - (.060 * max(0, abs(v - .5) * 2 - .94) / .06), (v - .5) * (w - .085))
    cloth(b, sheet, 40, 14, 'linen', .004)
    pillow = [[(-.90 + .235 * f * math.copysign(abs(math.cos(a)) ** .5, math.cos(a)), t + .012 + yy, .39 * f * math.copysign(abs(math.sin(a)) ** .5, math.sin(a))) for a in np.linspace(0, math.tau, 28, endpoint=False)] for yy, f in ((0, .82), (.030, .98), (.062, 1.), (.095, .95), (.115, .78), (.122, .40))]
    b.add(loft(pillow), 'linen', tint=1.05)
    q = move(.76, t - .150, w / 2 + .048)
    b.add(box(.48, .090, .026, .008), 'bezel', q, wear=.12)
    for k, c in enumerate(('key', 'key', 'ochre', 'teal')):
        b.add(box(.060, .038, .012, .004), c, q @ move(-.15 + k * .10, 0, .026), wear=.1)
    for s in (-1, 1):                                    # paper roll at the foot, a grab bar along the front
        b.add(box(.030, .10, .014, .004), 'steel', move(l / 2 + .055, t - .13, s * .30) @ turn('y', 90))
    b.add(drum(.56, .045, .006, 18, 'paint', start=-.28), 'paper', move(l / 2 + .105, t - .115, 0) @ turn('y', 90))
    b.add(tube([(-.95, t - .15, w / 2 + .045), (-.95, t - .15, w / 2 + .085), (.20, t - .15, w / 2 + .085), (.20, t - .15, w / 2 + .045)], .010, 9, radius=.02, caps=False), 'steel')
    z = -w / 2 - .03                                     # rear safety rail
    b.add(tube([(-.60, t - .18, z), (-.60, t + .19, z), (.55, t + .19, z), (.55, t - .18, z)], .021, 10, radius=.07, steps=6, caps=False), 'stainless')
    b.add(tube([(-.60, t + .06, z), (.55, t + .06, z)], .012, 8, caps=False), 'stainless')
    return [feet, b]


def bodies():
    return [*lockers(), *water(), washdoor(), washframe(), dispensary(), sickwall(), *couch()]
