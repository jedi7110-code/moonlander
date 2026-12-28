"""The two rooms behind the sliding doors of the crew deck: the shower and the toilet, and the ring round their windows.

Metres: x from the middle of the room, y up from the deck, z the cabin's own (the viewer at +z). The plain box of the room
(createBathroom in src/obs/ship.js) stays round it: side walls at x = +-.78, rear wall at z = -3.74, ceiling at 2.49.
Kept from the plain rooms: one stands at (0, .05, -2.8), the rain head hangs over that place, the shelf with the bottles is on
the right behind it, the bowl's front ends at z = -3.10. The door slides back to z = -2.05 before it goes into the left wall.
"""
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../fittings/build'))
from soft import *
from joinery import corners, screws, top, under
shop.kit.FINISH.update(
    tile=(0xc3bfae, 0, .24, 0, .05), tileband=(0x40625e, 0, .24, 0, .04), grout=(0x77766c, 0, .92, 0, .16), washwhite=(0xb9b6a7, 0, .38, .10, .04), washsage=(0x76857c, 0, .42, .12, .05),
    porcelain=(0xd2d0c6, 0, .14, 0, .02), seatdark=(0x23282a, 0, .36, 0, .03), teak=(0x66523c, 0, .58, 0, .10), chrome=(0xa9aaa6, 1, .22, 0, .05), mirror=(0xb9bfbf, 1, .10, 0, .02),
    floorrubber=(0x3d4644, 0, .74, 0, .14), bottleteal=(0x406d69, 0, .34, 0, .02), bottlecream=(0xcfc8b2, 0, .34, 0, .02), bottleamber=(0xa4622a, 0, .36, 0, .02), soap=(0xd6bf8c, 0, .46, 0, .02),
    paperroll=(0xcfccc0, 0, .95, 0, .01), towel=(0x86604c, 0, .97, 0, .03), towelpale=(0xbcb6a4, 0, .97, 0, .03), water=(0x2b4144, 0, .06, 0, 0), nozzle=(0x596466, 0, .60, 0, .05))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

REACH = .60
X, BACK = .755, -3.725                                  # the lining's face at the sides and at the rear
LINED, SHUT = -2.085, -1.637                            # it begins behind the door; the threshold ends at the door frame's own
FLOOR, HIGH = .050, 2.486
WINDOW = dict(w=.98, h=1.08, y=1.61)
Y = turn('z', 90)                                       # a lathe's axis upwards


def wall(s, y, z, out=0.):
    """On the side wall (s = 1 right, -1 left): local x runs along the wall, y up, z into the room."""
    return frame((s * (X - out), y, z), (0, 0, s), (-s, 0, 0))


def octagon(w, h, cut, y=WINDOW['y']):
    return rect(w, h, cut, (0, y))


# ------------------------------------------------------------- the room itself
def tiles(b, m, x0, x1, y0, y1, w, h, finish, skip=lambda x, y: False, gap=.0045, high=.0050, seed=1):
    """Glazed tiles in m's plane, on their grout; finish(row) names the colour of a row."""
    nx, ny, rng = round((x1 - x0) / w), round((y1 - y0) / h), np.random.default_rng(seed)
    w, h = (x1 - x0) / nx, (y1 - y0) / ny
    lots = {}
    for j in range(ny):
        for i in range(nx):
            cx, cy = x0 + (i + .5) * w, y0 + (j + .5) * h
            if skip(cx, cy):
                continue
            P, F, T = lots.setdefault(finish(j), ([], [], []))
            n, lean = len(P), rng.normal(0, .00022, 2)
            for z, d in ((-.0010, 0), (high - .0022, 0), (high, .0024)):
                for px, py in rect(w - gap - 2 * d, h - gap - 2 * d):
                    P.append((cx + px, cy + py, z + (lean[0] * px / w + lean[1] * py / h if z > 0 else 0)))
            tone = float(np.clip(rng.normal(.985, .022), .92, 1.03))
            for a in (0, 4):
                F += [(n + a + k, n + a + (k + 1) % 4, n + a + 4 + (k + 1) % 4, n + a + 4 + k) for k in range(4)]
            F.append((n + 8, n + 9, n + 10, n + 11))
            T += [tone] * 9
    for name, (P, F, T) in lots.items():
        b.add((np.array(P), F, None), name, m, tint=T, dirt=.03)


def shell_(b):
    """What both rooms share: base, corners, the plates beside the door with the slot it slides into, the ceiling, the threshold."""
    b.add(box(1.55, .010, 2.17, .002, base=True), 'girder', move(0, .005, -2.655))
    for s in (-1, 1):
        q = wall(s, 1.268, -1.838, -.0265)
        b.add(plate(rect(.478, 2.440), .0070, .0010, closed=True), 'girder', q, wear=.10)
        b.add(plate(rect(.170, 2.400), .0012, .0003, closed=True), 'black', q @ move(-s * .122 * s, 0, .0070))
        for u in (-.030, -.214):
            b.add(box(.007, 2.400, .0040, .0008), 'rubber', q @ move(u, 0, .0068))
        b.add(box(.012, HIGH - .066, .030, .002), 'stainless', wall(s, (HIGH + .066) / 2, LINED, -.026) @ move(.004, 0, 0), wear=.06)
        b.add(rope([(s * (X - .003), y, BACK + .003) for y in np.linspace(.066, HIGH, 13)], .0070, 6), 'grout')
    # ceiling: one sheet between the lamps, with an air grille
    vent = rect(.300, .095, .006, (0, .560))
    q = under(0, 2.470, -2.87)
    panel(b, q, rect(1.336, 1.456, .010), 0, -.0215, 'washwhite', [vent], corner=.010, edge=.002, cell=.16, wear=.03, rim=.10)
    screws(b, q, corners(1.336, 1.456, .030), .0060)
    b.add(box(.310, .105, .0020, .0004), 'black', q @ move(0, .560, -.013))
    b.add(plate(rect(.330, .125, .010), .0040, .0014, [rect(.286, .081, .004)], closed=True), 'stainless', q @ move(0, .560, 0))
    for k in range(6):
        b.add(box(.292, .0125, .0012, .0003, base=True), 'stainless', q @ move(0, .5275 + k * .013, -.0030) @ turn('x', 35))
    # threshold: ribbed steel, level with the floor
    deep = SHUT - LINED - .006
    q = top(0, FLOOR - .0020, (SHUT + LINED) / 2)
    panel(b, q, rect(1.540, deep), 0, -.040, 'stainless', corner=0, edge=.002, cell=.14, wear=.12, dirt=.10)
    for k in range(11):
        strip(b, q @ move(0, (k - 5) * .038, -.0002), 1.460, .010, .0021, 'stainless', n=6, wear=lambda t: .3 * math.sin(t * math.pi))


def ring():
    """The pressure window's own frame: cast ring, gasket, clamps all round, hinge of the storm cover."""
    b, w, h, y = Body('washWindow', FINE, 263), WINDOW['w'], WINDOW['h'], WINDOW['y']
    z = -3.744
    q = move(0, 0, z)
    b.add(plate(octagon(w + .22, h + .22, .180), .040, .008, [octagon(w + .060, h + .060, .150)], closed=True), 'stainless', q, wear=.10, dirt=.10)
    b.add(plate(octagon(w + .130, h + .130, .162), .062, .010, [octagon(w - .020, h - .020, .115)], closed=True), 'girder', q @ move(0, 0, .001), wear=.03, dirt=.06)
    line = spaced(octagon(w - .036, h - .036, .110), .06)
    b.add(rope([(*p, z + .046) for p in [*line, line[0], line[1]]], .0150, 8), 'rubber')
    # clamps on the outer ring: washer, bolt, a dog that reaches over the inner one
    a, c = w / 2 + .088, h / 2 + .088
    spots = [(-.30, c, 0), (0, c, 0), (.30, c, 0), (-.30, -c, 180), (0, -c, 180), (.30, -c, 180), *[(s * a, dy, -90 * s) for s in (-1, 1) for dy in (-.33, 0, .33)]]
    for dx, dy, angle in spots:
        d = q @ move(dx, y + dy, .040) @ turn('z', angle)
        b.add(plate([(-.017, -.044), (.017, -.044), (.021, .012), (.012, .018), (-.012, .018), (-.021, .012)], .030, .005, closed=True), 'steel', d @ move(0, 0, -.001), wear=.12)
        b.add(drum(.0030, .0145, .0008, 14), 'iron', d @ move(0, 0, .0285) @ UP)
        b.add(nut(.0110, .0100), 'steel', d @ move(0, 0, .0312) @ turn('z', dx * 90 + dy * 50))
    for sx in (-1, 1):                                   # corner bolts
        for sy in (-1, 1):
            b.add(nut(.0085, .0060), 'iron', q @ move(sx * (w / 2 + .012), y + sy * (h / 2 + .012), .0395) @ turn('z', 20 * sx + 11 * sy))
    return b


# ------------------------------------------------------------------ the shower
def rainhead(b):
    m = under(0, 2.470, -2.8)
    b.add(lathe([(-.001, 0), (-.001, .058), (.004, .058), (.010, .050), (.014, .026), (.020, .017), (.020, 0)], 24), 'chrome', m @ UP)
    b.add(drum(.050, .0110, .001, 16, start=.010), 'chrome', m @ UP)
    b.add(lathe([(.040, 0), (.040, .0150), (.044, .0210), (.052, .0230), (.060, .0200), (.063, .0300), (.066, .0420), (.066, 0)], 20), 'chrome', m @ UP)
    stack(b, m @ move(0, 0, .0630), [(0, .440, .440, .030), (.0020, .540, .540, .030), (.0060, .574, .574, .026), (.0120, .580, .580, .024), (.0220, .580, .580, .024), (.0270, .574, .574, .022), (.0280, .566, .566, .020)], 'chrome', 5, band='metal')
    f = m @ move(0, 0, .0910)
    b.add(plate(rounded(.548, .548, .016, 4), .0016, .0006, closed=True), 'stainless', f @ move(0, 0, -.0004))
    for i in range(9):
        for j in range(9):
            b.add(lathe([(0, .0052), (.0030, .0040), (.0042, .0026), (.0036, 0)], 6, 'paint'), 'nozzle', f @ move((i - 4) * .058, (j - 4) * .058, .0009) @ UP)


def bottle(b, at, yaw, w, d, h, finish, cap, label):
    """A pump bottle with an oval shoulder; `at` is where it stands."""
    m = top(*at) @ turn('z', yaw)
    r = d * .42
    stack(b, m, [(0, w * .88, d * .84, r * .8), (.003, w * .97, d * .96, r), (.008, w, d, r), (h * .74, w, d, r), (h * .82, w * .93, d * .94, r), (h * .89, w * .70, d * .82, r * .9), (h * .94, .036, .036, .0175), (h, .033, .033, .0160)], finish, 5)
    b.add(plate(rounded(w * .56, h * .46, .003, 3), .0008, .0002, closed=True), label, m @ frame((0, -d / 2 + .0004, h * .40), (1, 0, 0), (0, -1, 0)))
    b.add(box(w * .40, h * .055, .0005, .0001), 'seatdark', m @ frame((0, -d / 2 - .0003, h * .53), (1, 0, 0), (0, -1, 0)))
    for k in range(3):
        b.add(box(w * (.34 - .05 * k), .0022, .0005, .0001), 'grey', m @ frame((0, -d / 2 - .0003, h * (.40 - .05 * k)), (1, 0, 0), (0, -1, 0)))
    b.add(lathe([(h - .004, 0), (h - .004, .0180), (h + .014, .0180), (h + .017, .0150), (h + .017, 0)], 16, 'paint'), cap, m @ UP)
    b.add(drum(.024, .0046, .0006, 10, start=h + .014), 'chrome', m @ UP)
    b.add(lathe([(h + .034, 0), (h + .034, .0110), (h + .044, .0120), (h + .047, .0090), (h + .047, 0)], 14, 'paint'), cap, m @ UP)
    b.add(tube([(0, 0, h + .040), (0, -.034, h + .041), (0, -.040, h + .034)], .0042, 8, 'paint', radius=.004), cap, m)


def shelf(b):
    """Drip tray on two brackets with a rail round it; what stands there keeps the plain bottles' places."""
    z0, z1, deep, y = -3.51, -2.89, .235, 1.280
    mid, x = (z0 + z1) / 2, X - deep / 2
    slots = [rect(.150, .008, .003, (0, (k - 4) * .062)) for k in range(9)]
    b.add(plate(rounded(deep, z1 - z0, .018, 4), .0040, .0010, slots, closed=True), 'stainless', top(x, y - .0040, mid), wear=.06)
    way = [(X - .002, z0 + .008), (X - deep + .020, z0 + .008), (X - deep + .006, z0 + .022), (X - deep + .006, z1 - .022), (X - deep + .020, z1 - .008), (X - .002, z1 - .008)]
    line = [p for a, c in zip(way, way[1:]) for p in [tuple(np.array(a) + (np.array(c) - a) * t) for t in np.linspace(0, 1, 6)[:-1]]] + [way[-1]]
    for up, r in ((.052, .0042), (.026, .0028), (-.004, .0036)):
        b.add(rope([(px, y + up, pz) for px, pz in line], r, 8, 'metal'), 'chrome')
    for px, pz in ((X - deep + .006, z0 + .15), (X - deep + .006, mid), (X - deep + .006, z1 - .15), (X - .09, z0 + .008), (X - .09, z1 - .008)):
        b.add(drum(.058, .0030, .0005, 8), 'chrome', move(px, y - .005, pz) @ Y)
    for pz in (-3.42, -2.98):
        q = frame((X, y - .004, pz - .003), (-1, 0, 0), (0, 0, 1))
        web = [(0, 0), (.200, 0), (.200, .018), (.022, .115), (0, .115)]
        b.add(plate(web, .006, .0015, [circle(.011, 12, (.036, .036))], closed=True), 'stainless', q, wear=.06)
        b.add(plate(rounded(.036, .140, .006, 3), .0050, .0015, closed=True), 'stainless', wall(1, y - .074, pz))
        screws(b, wall(1, y - .074, pz, .0050), [(0, -.055), (0, .055)], .0050)
    bottle(b, (.640, y, -3.400), 78, .088, .058, .188, 'bottlecream', 'seatdark', 'bottleteal')
    bottle(b, (.645, y, -3.275), 98, .084, .056, .176, 'bottleteal', 'seatdark', 'paper')
    # a tube standing on its cap, soap in its dish
    m = top(.655, y, -3.165) @ turn('z', 70)
    b.add(lathe([(0, 0), (0, .0165), (.002, .0180), (.024, .0180), (.026, .0165), (.026, 0)], 16, 'paint'), 'seatdark', m @ UP)
    b.add(loft([[(px * w, py * d, z) for px, py in circle(1, 18)] for z, w, d in ((.024, .0190, .0190), (.034, .0230, .0220), (.080, .0255, .0170), (.120, .0275, .0070), (.136, .0280, .0022), (.146, .0280, .0020))]), 'bottleamber', m)
    m = top(.640, y, -3.010) @ turn('z', 84)
    stack(b, m, [(0, .090, .058, .014), (.004, .104, .070, .018), (.018, .122, .084, .022), (.020, .120, .082, .021), (.018, .112, .074, .019), (.008, .098, .062, .015)], 'porcelain', 5)
    for k in range(5):
        b.add(box(.0050, .056, .0040, .001), 'porcelain', m @ move((k - 2) * .018, 0, .0068))
    stack(b, m @ turn('z', 7) @ move(.002, 0, .0104), [(0, .066, .038, .016), (.004, .078, .048, .021), (.012, .082, .052, .023), (.019, .076, .046, .020), (.022, .060, .032, .013)], 'soap', 6)


def mixer(b):
    """Thermostatic bar valve: water on at one end, its heat at the other."""
    m = wall(1, 1.100, -2.560)
    for s in (-1, 1):
        q = m @ move(s * .075, 0, 0)
        b.add(lathe([(-.001, 0), (-.001, .036), (.003, .036), (.012, .028), (.015, .0165), (.045, .0165), (.045, 0)], 24), 'chrome', q @ UP)
    bar = m @ move(0, 0, .060)
    b.add(lathe([(-.105, 0), (-.105, .0215), (-.100, .0235), (-.060, .0235), (-.055, .0215), (.055, .0215), (.060, .0235), (.100, .0235), (.105, .0215), (.105, 0)], 28), 'chrome', bar)
    for s, mark in ((-1, 'bottleteal'), (1, 'signal')):
        q = bar if s > 0 else bar @ turn('y', 180)
        b.add(lathe([(.105, .0190), (.109, .0190), (.109, 0)], 20, 'paint'), 'seatdark', q)
        n = 20
        grip = lambda x, r, f: [(x, (r - (f if k % 2 else 0)) * math.cos(k * math.pi / n), (r - (f if k % 2 else 0)) * math.sin(k * math.pi / n)) for k in range(2 * n)]
        b.add(loft([grip(.108, .0225, 0), grip(.111, .0245, .0014), grip(.142, .0245, .0014), grip(.146, .0225, 0)], band='metal'), 'chrome', q)
        b.add(lathe([(.1455, 0), (.1455, .0150), (.1475, .0140), (.1475, 0)], 18, 'paint'), mark, q)
        b.add(tube([(.127, .018, 0), (.127, .052, .004)], lambda t: .0055 - .0010 * t, 10, radius=.002), 'chrome', q @ turn('x', 24))
    b.add(plate(rounded(.090, .046, .006, 3), .0012, .0004, closed=True), 'seatdark', m @ move(0, .085, 0))


def rail(b, m, half, out=.058, r=.0150, finish='bright', turnwise=False):
    """Grab rail along local x (or y), on two roses."""
    pts = [(-half, 0, 0), (-half, 0, out), (half, 0, out), (half, 0, 0)]
    if turnwise:
        pts = [(y, x, z) for x, y, z in pts]
    b.add(tube(pts, r, 14, radius=.032, steps=6, caps=False), finish, m)
    for x, y, _ in (pts[0], pts[3]):
        b.add(lathe([(0, 0), (0, r * 2.5), (.004, r * 2.5), (.009, r * 2.1), (.012, r * 1.12), (.012, 0)], 24), 'stainless', m @ move(x, y, 0) @ UP)
        screws(b, m @ move(x, y, .0052), [(r * 2.0 * math.cos(a), r * 2.0 * math.sin(a)) for a in (.5, 2.6, 4.7)], .0036)


def seat(b):
    """The seat folded up against the left wall: teak slats on a steel frame, held by a strap."""
    m = wall(-1, .690, -3.230)
    for s in (-1, 1):
        q = m @ move(s * .150, 0, 0)
        b.add(plate(rounded(.046, .190, .008, 3), .0060, .0018, closed=True), 'stainless', q @ move(0, -.170, 0))
        screws(b, q @ move(0, -.170, .0060), [(0, -.075), (0, .075)], .0055)
        for u in (-.014, .014):
            b.add(box(.0050, .046, .036, .0015), 'stainless', q @ move(u, -.205, .0040))
        b.add(drum(.044, .0062, .001, 10, start=-.022), 'chrome', q @ move(0, -.205, .0290))
        b.add(box(.018, .450, .012, .002), 'stainless', q @ move(0, .010, .0240), wear=.08)
    for k in range(6):
        strip(b, m @ move(0, -.160 + k * .074, .0355), .400, .064, .018, 'teak', 'paint', 6, dirt=.05)
        b.add(box(.396, .060, .0060, .001), 'teak', m @ move(0, -.160 + k * .074, .0320), tint=.8)
        for s in (-1, 1):
            b.add(lathe([(0, 0), (0, .0052), (.0010, .0046), (.0012, 0)], 10), 'chrome', m @ move(s * .150, -.160 + k * .074, .0534) @ UP)
    q = m @ move(0, .262, 0)
    b.add(plate(rounded(.060, .036, .006, 3), .0050, .0015, closed=True), 'stainless', q)
    b.add(tube([(0, 0, .003), (0, .002, .045), (0, -.018, .062), (0, -.040, .057)], .0065, 8, 'paint', radius=.010), 'seatdark', q)


def squeegee(b):
    m = wall(-1, 1.420, -2.800)
    b.add(plate(circle(.020, 20), .0040, .0012, closed=True), 'stainless', m)
    b.add(tube([(0, 0, .002), (0, 0, .030), (0, .014, .034)], .0040, 8, radius=.008), 'chrome', m)
    b.add(rope([(.012 * math.sin(a), -.006 + .013 * math.cos(a), .024) for a in np.linspace(0, math.tau, 17)], .0030, 6), 'seatdark', m)
    b.add(tube([(0, -.018, .024), (0, -.100, .026), (0, -.200, .021)], lambda t: .0080 + .0028 * math.sin(t * math.pi), 10, 'paint', radius=.05), 'seatdark', m)
    b.add(box(.250, .022, .014, .004), 'stainless', m @ move(0, -.208, .013))
    b.add(box(.256, .026, .0030, .0008), 'rubber', m @ move(0, -.230, .0185))


def shower():
    b = Body('showerRoom', FINE, 261)
    shell_(b)
    band = lambda j: 'tileband' if j in (10,) else 'tile'
    long = LINED - BACK
    for s in (-1, 1):
        q = wall(s, 0, (LINED + BACK) / 2, -.0050)
        b.add(plate(between_(-long / 2, long / 2, .012, HIGH), .018, .001, closed=True), 'grout', q @ move(0, 0, -.018))
        tiles(b, q, -long / 2 + .004, long / 2, .066, HIGH, .204, .1008, band, seed=5 + s)
    q = move(0, 0, BACK - .0050)
    b.add(plate(between_(-X, X, .012, HIGH), .010, .001, [octagon(1.10, 1.20, .150)], closed=True), 'grout', q @ move(0, 0, -.010))
    inside = lambda x, y: .873 < y < 2.284
    tiles(b, q, -X, X, .066, HIGH, .2157, .1008, band, inside, seed=9)
    panel(b, q @ move(0, 0, .0050), between_(-X + .003, X - .003, .876, 2.282, .010), 0, -.008, 'washwhite', [octagon(1.12, 1.22, .155)], corner=.008, edge=.002, cell=.12, wear=.04, rim=.10)
    # floor: a steel tray, a channel along the rear wall, a deck of teak on top
    panel(b, top(0, .0140, (LINED + BACK) / 2), rect(1.504, long - .010), 0, -.006, 'stainless', corner=0, edge=.001, cell=.18, dirt=.24)
    for s in (-1, 1):
        b.add(box(.012, .052, long - .012, .003, base=True), 'stainless', move(s * (X - .004), .040, (LINED + BACK) / 2), dirt=.10)
    for k in range(47):
        b.add(box(.0180, .0050, .076, .0012, base=True), 'stainless', move((k - 23) * .0318, FLOOR - .0025, -3.676), dirt=.14)
    for s in (-1, 1):
        b.add(box(1.470, .034, .004, .001, base=True), 'stainless', move(0, .029, -3.676 + s * .037))
    n, z0, z1 = 21, -3.628, -2.096
    pitch = (z1 - z0) / n
    rng = np.random.default_rng(4)
    for k in range(n):
        strip(b, top(0, .0300, z0 + (k + .5) * pitch), 1.474, pitch - .011, .0200, 'teak', 'paint', 10, tint=float(rng.uniform(.88, 1.06)), dirt=.08)
    for x in (-.60, -.20, .20, .60):
        b.add(box(.034, .0185, z1 - z0 - .010, .002, base=True), 'teak', move(x, .0222, (z0 + z1) / 2), tint=.7)
        for k in range(0, n, 2):
            b.add(lathe([(-.0020, 0), (-.0020, .0050), (.0004, .0050), (.0010, .0040), (.0010, 0)], 8), 'chrome', move(x, FLOOR, z0 + (k + .5) * pitch) @ Y)
    rainhead(b)
    shelf(b)
    mixer(b)
    rail(b, wall(-1, 1.250, -2.380), .330, turnwise=True)
    seat(b)
    squeegee(b)
    return b


def between_(x0, x1, y0, y1, cut=0.):
    return rect(x1 - x0, y1 - y0, cut, ((x0 + x1) / 2, (y0 + y1) / 2))


# ------------------------------------------------------------------ the toilet
CASE = -3.555                                            # front of the boxing that hides tank and pump


def egg(w, back, front, y, n=36, square=2.0):
    """The plan of bowl, seat and lid: blunt behind, a long oval in front."""
    mid = back + (front - back) * .40
    out = []
    for k in range(n):
        a = k * math.tau / n
        c, s = math.cos(a), math.sin(a)
        p = square if s > 0 else 3.4
        px, pz = math.copysign(abs(c) ** (2 / p), c), math.copysign(abs(s) ** (2 / p), s)
        out.append((w * px, y, mid + pz * ((front - mid) if s > 0 else (mid - back))))
    return out


def bowl(b):
    rows = [(.112, -3.548, -3.245, .046), (.120, -3.550, -3.232, .050), (.120, -3.550, -3.232, .062), (.108, -3.550, -3.250, .085), (.104, -3.550, -3.252, .160), (.112, -3.551, -3.238, .220), (.134, -3.552, -3.198, .285),
            (.160, -3.553, -3.148, .345), (.176, -3.553, -3.118, .395), (.181, -3.553, -3.108, .425), (.180, -3.552, -3.107, .438), (.174, -3.548, -3.112, .4455),
            (.146, -3.500, -3.142, .4455), (.138, -3.490, -3.150, .440), (.136, -3.488, -3.152, .425), (.140, -3.492, -3.148, .412), (.136, -3.486, -3.154, .380), (.118, -3.466, -3.178, .320), (.088, -3.432, -3.222, .262), (.066, -3.404, -3.262, .228), (.058, -3.392, -3.276, .180)]
    b.add(loft([egg(*r) for r in rows]), 'porcelain')
    b.add((np.array([(0, .2900, -3.330), *egg(.106, -3.454, -3.194, .2900)]), [(0, 1 + (k + 1) % 36, 1 + k) for k in range(36)], None), 'water')
    for s in (-1, 1):                                    # caps over the floor bolts
        b.add(lathe([(-.001, 0), (-.001, .0130), (.006, .0115), (.011, .0070), (.012, 0)], 12, 'paint'), 'porcelain', move(s * .134, .050, -3.420) @ Y)
        b.add(box(.060, .010, .060, .003, base=True), 'porcelain', move(s * .118, .053, -3.420))
    # seat: a cushion of dark plastic all round, open in front of nothing
    out, inn = (.186, -3.500, -3.100), (.112, -3.452, -3.176)
    line = lambda t, y, grow=0.: egg(*[a + (c - a) * t for a, c in zip((out[0] + grow, out[1] - grow, out[2] + grow), inn)], y)
    prof = [(.00, .4530), (-.0, .4600), (.05, .4680), (.18, .4735), (.45, .4750), (.75, .4720), (.93, .4650), (1.0, .4560), (.97, .4505), (.80, .4490), (.20, .4490), (.04, .4500)]
    rings = [line(t, y) for t, y in prof]
    P, F, n = np.concatenate(rings), [], 36
    for i in range(len(rings)):
        j = (i + 1) % len(rings)
        F += [(i * n + k, j * n + k, j * n + (k + 1) % n, i * n + (k + 1) % n) for k in range(n)]
    b.add((P, F, None), 'seatdark')
    for x, z in ((-.112, -3.20), (.112, -3.20), (-.150, -3.40), (.150, -3.40)):
        b.add(box(.018, .0060, .030, .002, base=True), 'rubber', move(x, .4475, z))
    # hinge, and the lid thrown back against the boxing
    b.add(drum(.230, .0080, .001, 12, start=-.115), 'chrome', move(0, .4620, -3.5180))
    for s in (-1, 1):
        b.add(lathe([(0, 0), (0, .0160), (.010, .0160), (.014, .0130), (.014, 0)], 16), 'chrome', move(s * .082, .4440, -3.5180) @ Y)
        b.add(box(.026, .022, .024, .005, base=True), 'chrome', move(s * .082, .4620, -3.5180))
    m = move(0, .4660, -3.5140) @ turn('x', -3.0)        # drawn lying on its back, y up along the boxing
    face = lambda w, high, z: [(px, -.004 + (pz + 3.55) / .45 * high, z) for px, _, pz in egg(w, -3.55, -3.10, 0)]
    b.add(loft([face(.172, .404, -.0135), face(.180, .412, -.0110), face(.183, .415, -.0040), face(.181, .413, .0020), face(.174, .406, .0050), face(.160, .392, .0056), face(.150, .380, .0030)]), 'seatdark', m)
    for s in (-1, 1):
        b.add(lathe([(0, 0), (0, .0075), (.0045, .0065), (.0055, 0)], 10, 'paint'), 'rubber', m @ move(s * .118, .300, .0035) @ UP)


def boxing(b):
    """The casing across the rear wall: three covers, a slab with a rail on it, the plate that works the pump."""
    foot, high = .066, .917
    for x0, x1 in ((-X + .003, -.262), (-.258, .258), (.262, X - .003)):
        q = move(0, 0, CASE)
        panel(b, q, between_(x0, x1, foot, high, .004), 0, -.014, 'washsage', corner=.006, edge=.003, cell=.13, wear=.08, rim=.14)
        w, h = x1 - x0, high - foot
        screws(b, q @ move((x0 + x1) / 2, (foot + high) / 2, 0), corners(w, h, .024), .0055)
    b.add(box(1.508, high - .02, .006, .001), 'black', move(0, (high + .02) / 2, CASE - .022))
    panel(b, top(0, .945, (CASE + .010 + BACK) / 2), rect(1.508, CASE + .010 - BACK, .004), 0, -.028, 'washwhite', corner=.004, edge=.004, cell=.09, wear=.10)
    front = CASE + .004
    b.add(rope([(x, .985, front) for x in np.linspace(-.735, .735, 15)], .0050, 8, 'metal'), 'chrome')
    for x in (-.735, -.37, 0, .37, .735):
        b.add(lathe([(-.001, 0), (-.001, .0110), (.003, .0100), (.005, .0052), (.040, .0052), (.040, 0)], 12), 'chrome', move(x, .945, front) @ Y)
    # flush: a plate with a large and a small button
    q = move(.400, .760, CASE)
    b.add(plate(rounded(.190, .130, .012, 4), .0080, .0026, closed=True), 'stainless', q, wear=.04)
    for x, r in ((-.036, .034), (.052, .022)):
        b.add(lathe([(.0075, r + .005), (.0095, r + .004), (.0095, r + .0010), (.0070, r + .0008), (.0070, 0)], 28), 'chrome', q @ move(x, .008, 0) @ UP)
        b.add(lathe([(.0065, 0), (.0065, r), (.0110, r), (.0128, r * .92), (.0120, r * .4), (.0118, 0)], 28), 'bright', q @ move(x, .008, 0) @ UP)
    # what stands on the slab
    roll(b, move(-.560, .9455, -3.612) @ Y, .054, .100, 0)
    roll(b, move(-.560, 1.0465, -3.612) @ Y, .053, .100, 0)
    m = top(-.420, .945, -3.606)
    b.add(lathe([(0, 0), (0, .0240), (.003, .0262), (.118, .0262), (.126, .0230), (.130, .0190), (.130, 0)], 20, 'paint'), 'bottleteal', m @ UP)
    b.add(lathe([(.030, .0264), (.030, .0267), (.086, .0267), (.086, .0264)], 20, 'paint'), 'paper', m @ UP)
    b.add(lathe([(.128, 0), (.128, .0205), (.160, .0190), (.164, .0150), (.164, 0)], 18, 'paint'), 'bottlecream', m @ UP)
    for k, (w, d, h, f) in enumerate(((.210, .124, .026, 'towelpale'), (.206, .120, .024, 'towel'), (.204, .121, .025, 'towelpale'))):
        y = .9455 + (.0, .0258, .0496)[k]
        q = top(.500, y, -3.614) @ turn('z', (1.5, -2, .8)[k])
        for i in range(2):                               # folded over: two layers, round at the front
            stack(b, q @ move(0, 0, i * h / 2), [(0, w - .006, d - .008, .008), (.002, w, d, .010), (h / 2 - .002, w, d, .010), (h / 2 - .0002, w - .006, d - .008, .008)], f, 3)


def roll(b, m, r, long, start=0.):
    """A roll of paper along m's x."""
    core = .021
    b.add(lathe([(start, core), (start, r - .002), (start + .002, r), (start + long - .002, r), (start + long, r - .002), (start + long, core), (start, core)], 30, 'paint'), 'paperroll', m)
    for x, s in ((start, -1), (start + long, 1)):
        for k in (.40, .66, .86):
            q = core + (r - core) * k
            ring_ = [(x - s * .0002, q), (x + s * .0004, q + .0006), (x - s * .0002, q + .0012)]
            b.add(lathe(ring_ if s < 0 else ring_[::-1], 24, 'paint'), 'grout', m, tint=1.2)
    b.add(lathe([(start + .001, core - .0012), (start + .001, core + .0004), (start + long - .001, core + .0004), (start + long - .001, core - .0012), (start + .001, core - .0012)], 20, 'paint'), 'card', m)


def paper(b):
    """The holder on the right: a cheek at either end, a hood, a sheet hanging down in front."""
    m = wall(1, .780, -3.150)
    b.add(plate(rounded(.176, .110, .010, 4), .0060, .0018, closed=True), 'stainless', m)
    screws(b, m @ move(0, 0, .0060), [(-.066, .040), (.066, .040), (-.066, -.040), (.066, -.040)], .0042)
    c = (-.022, .068)                                    # the roll's middle: down, out
    for s in (-1, 1):
        line = [(.004, .046), (.050, .046), (.092, .012), (.104, -.022), (.092, -.044), (.004, -.044)]
        b.add(plate([(z, y) for z, y in line], .0040, .0010, closed=True), 'stainless', m @ frame((s * .064 + .002, 0, 0), (0, 0, 1), (-1, 0, 0)) if False else m @ np.array([[0, 0, 1, s * .064 - .002], [0, 1, 0, 0], [-1, 0, 0, 0], [0, 0, 0, 1.]]) @ np.diag([-1., 1, 1, 1]))
    q = m @ move(0, c[0], c[1])
    b.add(drum(.136, .0110, .001, 14, start=-.068), 'chrome', q)
    q = q @ move(0, -.0087, 0)                           # its core hangs on the rod
    roll(b, q, .046, .100, -.050)
    arc = [(-.060, .0510 * math.sin(a), .0510 * math.cos(a)) for a in np.linspace(math.radians(165), math.radians(28), 13)]
    b.add(loft([[(x, y * k, z * k) for x, k in ((-.060, 1), (.060, 1), (.060, 1.028), (-.060, 1.028))] for _, y, z in arc]), 'stainless', q @ move(0, .0087, 0), wear=.05)
    # the loose end comes off the front of the roll and is torn a little askew
    sheet_ = [(.0462 * math.sin(a), .0462 * math.cos(a)) for a in np.linspace(.42, 0, 5)] + [(-.030, .0470), (-.060, .0480), (-.088, .0500)]
    b.add(loft([[(-.050, y - .004 * (i == 7), z), (.050, y + .003 * (i == 7), z), (.050, y + .003 * (i == 7), z + .0007), (-.050, y - .004 * (i == 7), z + .0007)] for i, (y, z) in enumerate(sheet_)]), 'paperroll', q)


def basin(b):
    """A small hand basin on the right wall, cast in one, with its taps, trap, mirror and soap."""
    z, rim = -2.460, .860
    m = top(X, rim, z)                                   # local x across the room, y away from the viewer, z up
    out = lambda y, d, w, r, back=0.: (y, d, w, r, -d / 2 - back, 0)
    rows = [out(-.175, .080, .110, .030), out(-.170, .104, .140, .040), out(-.140, .176, .240, .056), out(-.110, .218, .306, .068), out(-.060, .250, .356, .078), out(-.016, .262, .372, .080), out(-.004, .264, .376, .080), out(.000, .258, .370, .078),
            out(.000, .174, .322, .066, .068), out(-.004, .166, .314, .064, .071), out(-.030, .158, .304, .062, .074), out(-.070, .138, .270, .058, .082), out(-.088, .104, .206, .046, .098), out(-.098, .056, .110, .026, .121), out(-.100, .030, .040, .014, .134)]
    stack(b, m, rows, 'porcelain', 6)
    b.add(lathe([(-.102, 0), (-.102, .0170), (-.0965, .0170), (-.0955, .0140), (-.0980, .0110), (-.0980, 0)], 20), 'chrome', m @ move(-.149, 0, 0) @ UP)
    b.add(lathe([(0, .0085), (.0020, .0085), (.0020, .0060), (0, .0060)], 14), 'chrome', m @ move(-.0735, 0, -.028) @ turn('y', 180))
    # taps: one spout, two levers, red and blue
    s = m @ move(-.036, 0, 0)
    b.add(lathe([(-.001, 0), (-.001, .0230), (.004, .0230), (.008, .0170), (.050, .0140), (.050, 0)], 20), 'chrome', s @ UP)
    b.add(tube([(0, 0, .045), (0, 0, .125), (-.105, 0, .125), (-.110, 0, .092)], .0095, 12, radius=.040, steps=8), 'chrome', s)
    for k, mark in ((1, 'signal'), (-1, 'bottleteal')):
        q = s @ move(0, k * .098, 0)
        b.add(lathe([(-.001, 0), (-.001, .0200), (.004, .0200), (.007, .0130), (.030, .0130), (.032, .0165), (.046, .0165), (.049, .0130), (.049, 0)], 18), 'chrome', q @ UP)
        b.add(lathe([(.0485, 0), (.0485, .0095), (.0500, .0085), (.0500, 0)], 14, 'paint'), mark, q @ UP)
        b.add(tube([(0, 0, .039), (-.050, 0, .043)], lambda t: .0060 - .0012 * t, 10, radius=.002), 'chrome', q @ turn('z', -k * 14))
    # waste: down, round, into the wall
    q = m @ move(-.052, 0, 0)
    b.add(tube([(0, 0, -.168), (0, 0, -.290), (.0, .052, -.290), (.0, .052, -.225), (.052, .052, -.225)], .0140, 12, radius=.024, steps=6), 'chrome', q)
    b.add(lathe([(-.215, .0140), (-.215, .0200), (-.190, .0200), (-.190, .0140)], 18), 'chrome', q @ UP)
    b.add(lathe([(0, 0), (0, .0300), (.004, .0290), (.007, .0150), (.007, 0)], 20), 'chrome', wall(1, rim - .225, z - .052) @ UP)
    # mirror: polished steel, as on any ship
    g = wall(1, 1.530, z)
    b.add(plate(rounded(.400, .560, .030, 5), .0120, .0040, [rounded(.352, .512, .020, 5)], closed=True), 'stainless', g, wear=.06)
    b.add(plate(rounded(.364, .524, .022, 5), .0060, .0010, closed=True), 'mirror', g)
    screws(b, g @ move(0, 0, .0120), [(sx * .188, sy * .180) for sx in (-1, 1) for sy in (-1, 1)], .0044)
    # soap in a box on the wall
    g = wall(1, 1.130, -2.760)
    stack(b, g, [(0, .096, .180, .012), (.004, .100, .184, .014), (.070, .098, .180, .016), (.084, .084, .164, .018), (.088, .070, .148, .016)], 'washwhite', 4, wear=.04)
    b.add(plate(rounded(.016, .080, .006, 4), .0015, .0004, closed=True), 'water', g @ move(0, .025, .0875))
    b.add(plate(rounded(.066, .034, .008, 4), .0120, .0040, closed=True), 'seatdark', g @ move(0, -.060, .0830) @ turn('x', 14))
    b.add(tube([(0, -.086, .050), (0, -.104, .050)], .0062, 10, 'paint', radius=.002), 'seatdark', g)


def towelrail(b):
    """A hand towel over a rail on the left: one cloth, front and back hanging clear of the bar and of the wall."""
    m, out, r = wall(-1, 1.260, -2.480), .072, .0085
    b.add(drum(.420, r, .001, 14, start=-.210), 'chrome', m @ move(0, 0, out))
    for s in (-1, 1):
        b.add(tube([(s * .205, 0, 0), (s * .205, 0, out)], .0070, 10, radius=.002), 'chrome', m)
        b.add(lathe([(0, 0), (0, .0220), (.004, .0215), (.009, .0120), (.009, 0)], 18), 'chrome', m @ move(s * .205, 0, 0) @ UP)
        b.add(lathe([(-.013, 0), (-.013, .0110), (-.008, .0135), (.008, .0135), (.013, .0110), (.013, 0)], 14), 'chrome', m @ move(s * .205, 0, out))
    lie, n, half = r + .0042, 26, .140
    way = [(-y, -1) for y in np.linspace(.300, .012, 13)] + [(a, 0) for a in np.linspace(180, 0, 9)] + [(-y, 1) for y in np.linspace(.012, .390, 17)]

    def at(u, k):
        v, part = way[k]
        x = (u * 2 - 1) * half
        if part == 0:
            return m[:3, 3] + m[:3, :3] @ A(x, lie * math.sin(math.radians(v)), out + lie * math.cos(math.radians(v)))
        hang = min(1., -v / .22)                         # it falls into soft folds, always away from the bar's own plane
        fold = .0085 * hang * (.5 + .5 * math.sin(u * 15.5 + (1.1 if part > 0 else 2.4))) + .0030 * hang * math.sin(u * 31 + 1)
        narrow = 1 - .045 * hang
        return m[:3, 3] + m[:3, :3] @ A(x * narrow, v, out + part * (lie + max(0., fold)))
    cloth(b, lambda u, v: at(u, int(round(v * (len(way) - 1)))), n, len(way) - 1, 'towel', .0052)
    for y in (.330, .345):                               # a woven stripe near its hem
        k = [i for i, (v, p) in enumerate(way) if p == 1]
        def on(u, up):
            v = [(-way[i][0], i) for i in k]
            j = min(range(len(v) - 1), key=lambda q: abs((v[q][0] + v[q + 1][0]) / 2 - up))
            t = (up - v[j][0]) / (v[j + 1][0] - v[j][0])
            return at(u, v[j][1]) * (1 - t) + at(u, v[j + 1][1]) * t
        lift = m[:3, :3] @ A(0, 0, .0030)
        b.add(loft([[on(u, y - .003) + lift, on(u, y + .003) + lift, on(u, y + .003) + lift * .5, on(u, y - .003) + lift * .5] for u in np.linspace(.004, .996, 27)]), 'towelpale')


def cloth(b, place, nu, nv, finish, thick):
    shop.cloth(b, place, nu, nv, finish, thick)


def floorthings(b):
    """Brush in its pot on the left, a pedal bin on the right."""
    m = move(-.610, FLOOR, -3.440) @ Y
    b.add(lathe([(0, 0), (0, .0480), (.004, .0510), (.130, .0540), (.136, .0540), (.138, .0510), (.136, .0480), (.030, .0460), (.030, 0)], 28, 'paint'), 'porcelain', m)
    b.add(lathe([(.029, 0), (.029, .0300), (.060, .0350), (.108, .0350), (.118, .0260), (.118, 0)], 16, 'paint'), 'towelpale', m, tint=.95)
    b.add(lathe([(.110, 0), (.110, .0140), (.128, .0110), (.150, .0075), (.330, .0065), (.340, .0095), (.420, .0105), (.430, .0080), (.432, 0)], 14), 'chrome', m)
    m = move(.585, FLOOR, -3.420) @ Y
    b.add(lathe([(0, 0), (0, .0900), (.016, .0920), (.018, .0880), (.240, .0880), (.242, .0900), (.250, .0900), (.250, 0)], 32), 'stainless', m, wear=.05)
    b.add(lathe([(.250, 0), (.250, .0910), (.262, .0910), (.276, .0800), (.286, .0520), (.290, 0)], 32, 'paint'), 'seatdark', m)
    b.add(box(.044, .008, .050, .003, base=True), 'seatdark', move(.585, FLOOR + .014, -3.318))
    b.add(box(.012, .008, .020, .002, base=True), 'steel', move(.585, FLOOR + .014, -3.338))


def toilet():
    b = Body('toiletRoom', FINE, 262)
    shell_(b)
    mid, long, low = (LINED + BACK) / 2, LINED - BACK, 1.060
    for s in (-1, 1):
        q = wall(s, 0, mid)
        b.add(plate(between_(-long / 2, long / 2, .012, HIGH), .004, .001, closed=True), 'black', q @ move(0, 0, -.024))
        for k in (-1, 1):
            for y0, y1, finish in ((.066, low, 'washsage'), (low + .030, HIGH, 'washwhite')):
                x0, x1 = sorted((k * .002, k * (long / 2 - .004)))
                panel(b, q, between_(x0, x1, y0, y1, .004), 0, -.021, finish, corner=.006, edge=.003, cell=.15, wear=.05, rim=.12)
                screws(b, q @ move((x0 + x1) / 2, (y0 + y1) / 2, 0), corners(x1 - x0, y1 - y0, .026), .0052)
        strip(b, q @ move(0, low + .015, -.004), long - .008, .036, .0130, 'stainless', n=8, wear=lambda t: .05)
        strip(b, q @ move(0, .058, -.004), long - .008, .040, .0110, 'stainless', n=8, dirt=.12)
    q = move(0, 0, BACK)
    panel(b, q, between_(-X + .003, X - .003, .940, HIGH, .004), 0, -.012, 'washwhite', [octagon(1.12, 1.22, .155)], corner=.006, edge=.002, cell=.12, wear=.05, rim=.10)
    # studded rubber
    z0, z1 = CASE - .02, LINED - .001
    panel(b, top(0, FLOOR - .0022, (z0 + z1) / 2), rect(1.508, z1 - z0), 0, -.040, 'floorrubber', corner=0, edge=.001, cell=.12, dirt=.10)
    P, F = [], []
    step = .068
    for i in range(22):
        for j in range(22):
            x, z = (i - 10.5) * step, z1 - .040 - j * step
            if abs(x) > .73 or z < CASE + .020 or (abs(x) < .150 and z < -3.215) or math.hypot(x + .610, z + 3.440) < .075 or math.hypot(x - .585, z + 3.420) < .115:
                continue
            n = len(P)
            for r, y in ((.0180, FLOOR - .0026), (.0150, FLOOR)):
                P += [(x + r * math.sin(a), y, z + r * math.cos(a)) for a in np.arange(8) * math.tau / 8]
            F += [(n + k, n + (k + 1) % 8, n + 8 + (k + 1) % 8, n + 8 + k) for k in range(8)] + [tuple(range(n + 8, n + 16))]
    b.add((np.array(P), F, None), 'floorrubber', tint=1.12)
    boxing(b)
    bowl(b)
    paper(b)
    basin(b)
    towelrail(b)
    rail(b, wall(-1, .800, -3.200), .270, .068)
    floorthings(b)
    return b


def company():
    """The plain room round the lining, and the leaf of the door pushed aside."""
    b = Body('plainRoom', FINE, 9)
    for s in (-1, 1):
        b.add(box(.10, 2.59, 2.18, .004, base=True), 'girder', move(s * .830, 1.29, -2.66))
    b.add(box(1.56, .10, 2.18, .004, base=True), 'girder', move(0, 2.543, -2.66))
    b.add(plate(rect(1.56, 2.48, 0, (0, 1.29)), .12, .004, [octagon(.98, 1.08, .12)], closed=True), 'girder', move(0, 0, -3.862))
    return b


def scene(named):
    here = np.eye(4)
    return [('showerRoom', [('plainRoom', here), ('washWindow', here)]), ('toiletRoom', [('plainRoom', here), ('washWindow', here)]), ('washWindow', [('plainRoom', here)])]


def bodies():
    return [shower(), toilet(), ring()]
