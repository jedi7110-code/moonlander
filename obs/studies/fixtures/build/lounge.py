"""The lounge table and what lies on it: the top in its aluminium rim, the column that locks at height, the bolted foot; the
mug, the glazed ashtray, the headphones, the cat's feather on its cane, the pad.

Metres. Each piece in the frame its plain one has in src/obs (lounge-table-frame.js, lounge-table-props.js, lounge-ashtray.js,
leisure.js, cat-teaser.js, pad-terminal.js): hands, the falling table and the resting places count on the outer measures there.
"""
from slidedoor import *
from joinery import screws
from kit import _area, inset, unit
from shop import extrude
shop.kit.FINISH.update(
    laminate=(0x9d957e, 0, .46, .22, .16), tablerim=(0xc3c3bb, 1, .52, 0, .12), tabletube=(0x9c9d96, .30, .42, 0, .06), pinline=(0x4c5a4d, 0, .45, 0, 0), glazeochre=(0xa87a30, 0, .24, 0, .03), glazefoot=(0x8a6d49, 0, .80, 0, .02), ash=(0x77746d, 0, .98, 0, 0), ashdark=(0x37342f, 0, .98, 0, 0),
    cigpaper=(0xd2ccba, 0, .88, 0, .03), corktip=(0xa9713a, 0, .84, 0, .02), earpad=(0x211f1d, 0, .56, 0, .03), earcloth=(0x121414, 0, .95, 0, 0), phoneshell=(0x5c6b58, 0, .46, .12, .05), brass=(0xb08a46, 1, .34, 0, .12),
    cane=(0xa07a3e, 0, .50, 0, .08), whipping=(0x8c2b22, 0, .82, 0, .02), grip=shop.kit.FINISH['grip'], feather=(0xa32c1f, 0, .78, 0, 0), featherdark=(0x6b1a14, 0, .80, 0, 0),
    padshell=(0x465354, .20, .58, .22, .05), padedge=(0x8f958e, 1, .42, 0, .14), padrubber=(0x202725, 0, .86, 0, .06), padkey=(0x5a665e, 0, .70, 0, .04), padamber=(0xb98f47, 0, .58, 0, .04))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

WIDE, DEEP, THICK = 1.51, .80, .08
POST = .692                                              # from the foot plate to the underside of the top
FLAT = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))            # drawn on the table: x to the right, y away from the sofa's front (-z)
Y = turn('z', 90)                                        # a lathe's axis upright


def level(outline, y):
    return [(x, y, -z) for x, z in outline]


def wrapped(b, rings, finish, m=None, band='paint', **more):
    """A ring-shaped solid: rings of points round its section, the last joined to the first."""
    b.add(loft([*rings, rings[0]], closed=False, band=band), finish, m, **more)


# ---------------------------------------------------------------- the table
def table_top():
    b = Body('tableTop', FINE, 211)
    # One drawn aluminium section runs round it: three grooves, a lip that holds the laminate in.
    section = [(.0000, .0045), (.0022, .0008), (.0040, 0), (.0160, 0), (.0172, .0022), (.0200, .0022), (.0212, 0), (.0370, 0), (.0382, .0022), (.0410, .0022), (.0422, 0), (.0580, 0), (.0592, .0022), (.0620, .0022), (.0632, 0), (.0762, 0), (.0790, .0009), (.0800, .0030), (.0800, .0110), (.0786, .0118), (.0740, .0118)]
    b.add(loft([level(rounded(WIDE - 2 * d, DEEP - 2 * d, .055 - d, 8), y) for y, d in section], closed=False, band='metal'), 'tablerim', dirt=.03)
    for sx in (-1, 1):                                   # the corners are pieces of their own, pinned to the straight runs
        for sz in (-1, 1):
            b.add(box(.0011, THICK - .008, .0016, .0003, base=True), 'black', move(sx * (WIDE / 2 - .060), THICK / 2 - .001, sz * (DEEP / 2 - .0004)))
            b.add(box(.0016, THICK - .008, .0011, .0003, base=True), 'black', move(sx * (WIDE / 2 - .0004), THICK / 2 - .001, sz * (DEEP / 2 - .060)))
            for q in (frame((sx * (WIDE / 2 - .080), .0290, sz * DEEP / 2), (1, 0, 0), (0, 0, sz)), frame((sx * WIDE / 2, .0290, sz * (DEEP / 2 - .080)), (0, 0, 1), (sx, 0, 0))):
                b.add(lathe([(-.001, 0), (-.001, .0052), (.0008, .0048), (.0014, .0030), (.0014, 0)], 12), 'steel', q @ UP)
                b.add(box(.0068, .0012, .0006, .0001), 'black', q @ move(0, 0, .0012) @ turn('z', 40 * sx + 25 * sz))
    # Laminate, worn at the rim; a dark line let into it; four flush eyes to lash things to when the ship turns.
    eyes = [(sx * .675, sz * .315) for sx in (-1, 1) for sz in (-1, 1)]
    hole = [circle(.0235, 20, q) for q in eyes]
    panel(b, FLAT, rect(WIDE - .0244, DEEP - .0244), THICK, .072, 'laminate', holes=hole, corner=.0425, edge=.0008, cell=.13, wear=.07, rim=.20, dirt=.08)
    line = lambda d: rounded(WIDE - 2 * d, DEEP - 2 * d, .055 - d * .6, 6)
    b.add(plate(line(.0270), .0010, .0002, [line(.0300)], closed=True), 'pinline', FLAT @ move(0, 0, THICK - .00050))
    for x, z in eyes:
        m = FLAT @ move(x, z, 0)
        b.add(lathe([(.0600, 0), (.0600, .0242), (.0796, .0242), (.0801, .0236), (.0801, .0206), (.0788, .0192), (.0660, .0168), (.0650, 0)], 24), 'tablerim', m @ UP)
        b.add(lathe([(.0650, 0), (.0650, .0166), (.0656, .0160), (.0658, 0)], 20, 'paint'), 'pit', m @ UP)
        b.add(tube([(-.0185, 0, .0744), (.0185, 0, .0744)], .0024, 8), 'bright', m @ turn('z', 45 if x * z > 0 else -45))
    # Underneath: a painted pan, two long channels, three cross ones, the casting that takes the column.
    b.add(plate(rounded(WIDE - .012, DEEP - .012, .050, 6), .004, .001, closed=True), 'girder', move(0, .0040, 0) @ turn('x', 90), wear=.04)
    down = turn('x', 90)                                 # z of the plate downwards
    for z in (-.245, .245):
        extrude(b, move(-.64, 0, z) @ turn('y', 90), [(-.022, .002), (.022, .002), (.022, -.0135), (.017, -.0135), (.017, -.0015), (-.017, -.0015), (-.017, -.0135), (-.022, -.0135)], 1.28, 'sofabase', .0008, wear=.10)
    for x in (-.52, 0, .52):
        extrude(b, move(x, 0, -.223), [(-.020, .002), (.020, .002), (.020, -.0115), (.015, -.0115), (.015, -.0015), (-.015, -.0015), (-.015, -.0115), (-.020, -.0115)], .446, 'sofabase', .0008, wear=.10)
    b.add(plate(rounded(.30, .24, .035, 5), .0165, .004, closed=True), 'sofacast', move(0, .001, 0) @ down, wear=.08)
    b.add(lathe([(-.0440, 0), (-.0440, .0590), (-.0420, .0660), (-.0300, .0700), (-.0220, .0780), (-.0150, .0980), (-.0150, 0)], 32), 'sofacast', Y, band='metal', wear=.06)
    for k in range(4):
        q = turn('y', 45 + 90 * k)
        b.add(plate([(.060, -.0140), (.142, -.0140), (.142, -.0180), (.072, -.0400), (.060, -.0400)], .0090, .002, closed=True), 'sofacast', q @ move(0, 0, -.0045), wear=.08)
    for x in (-.125, .125):
        for z in (-.095, .095):
            b.add(nut(.0092, .0062), 'steel', move(x, -.0148, z) @ down)
    for x in (-.60, .60):
        for z in (-.245, .245):
            b.add(nut(.0062, .0040), 'steel', move(x, .0020, z) @ down)
    return b


def table_post():
    """Origin at half height. An outer tube, a clamp, the bright inner tube with its marks for the height."""
    b, h = Body('tablePost', FINE, 212), POST / 2
    b.add(lathe([(-h, 0), (-h, .0600), (-h + .006, .0612), (-h + .020, .0612), (-h + .026, .0580), (-h + .034, .0560), (.044, .0560), (.044, 0)], 36), 'sofacast', Y, band='metal', dirt=.03, wear=.05)
    b.add(lathe([(.036, 0), (.036, .0585), (.040, .0625), (.052, .0630), (.056, .0605), (.060, .0605), (.064, .0630), (.078, .0630), (.084, .0600), (.088, .0500), (.088, 0)], 36), 'tablerim', Y)
    b.add(lathe([(.080, 0), (.080, .0465), (h, .0465), (h, 0)], 36), 'tabletube', Y)
    for i in range(9):                                   # marks every two centimetres, longer at every fifth
        y = .110 + i * .020
        wide = 50 if i % 4 == 0 else 24
        b.add(tube([(.04665 * math.sin(math.radians(a)), y, .04665 * math.cos(math.radians(a))) for a in np.linspace(-wide / 2, wide / 2, 7)], .00055, 4, caps=False), 'black')
    # the clamp's split, its bolt, its lever folded down along the column
    b.add(box(.0040, .046, .012, .0006, base=True), 'black', move(.0600, .060, 0))
    for z in (-1, 1):
        b.add(box(.0200, .040, .0100, .003, base=True), 'tablerim', move(.0680, .060, z * .0076))
    b.add(drum(.038, .0040, .0008, 12, start=-.019), 'steel', move(.0690, .060, 0) @ turn('y', 90))
    b.add(nut(.0080, .0060), 'steel', move(.0690, .060, -.0124) @ turn('x', 180))
    b.add(tube([(.0690, .060, .0170), (.0700, .052, .0215), (.0690, .020, .0230), (.0660, -.030, .0215)], lambda t: .0052 - .0010 * math.sin(t * math.pi), 10, radius=.010), 'bright')
    b.add(lathe([(-.0010, 0), (-.0010, .0062), (.0040, .0078), (.0400, .0078), (.0450, .0050), (.0455, 0)], 14, 'paint'), 'handle', move(.0668, -.0120, .0218) @ turn('z', -93))
    return b


def table_foot():
    b = Body('tableFoot', FINE, 213)
    b.add(plate(rounded(.340, .300, .030, 6), .0240, .0050, closed=True), 'sofacast', FLAT @ move(0, 0, 0), wear=.12, dirt=.06)
    b.add(lathe([(.020, 0), (.020, .1220), (.0270, .1180), (.0300, .0960), (.0345, .0780), (.0365, .0720), (.0365, .0622), (.0280, .0615), (.0280, 0)], 40), 'sofacast', Y, band='metal', wear=.08, dirt=.05)
    for x in (-.12, .12):
        for z in (-.10, .10):
            m = FLAT @ move(x, z, .0236)
            b.add(lathe([(0, 0), (0, .0225), (.0030, .0215), (.0044, .0200), (.0044, 0)], 20), 'steel', m @ UP)
            b.add(nut(.0142, .0092), 'steel', m @ move(0, 0, .0040) @ turn('z', 17 + x * 200 + z * 90))
            b.add(lathe([(.0120, 0), (.0120, .0066), (.0158, .0066), (.0170, .0054), (.0170, 0)], 14), 'iron', m @ UP)
    for z in (-.128, .128):                              # the slot a pry bar goes in
        b.add(box(.070, .0030, .0026, .0005), 'black', FLAT @ move(0, z, .0222))
    return b


# ---------------------------------------------------------------- the mug (glazed by the browser)
def mug():
    cup, ear = Body('mugCup', FINE, 214), Body('mugEar', FINE, 215)
    outside = [(.0012, 0), (.0012, .0262), (0, .0272), (0, .0312), (.0012, .0330), (.0045, .0362), (.0100, .0410), (.0200, .0419), (.0450, .0432), (.0700, .0446), (.0950, .0458), (.1200, .0470), (.1275, .0471)]
    lip = [(.1306, .0463), (.1320, .0447), (.1322, .0430), (.1314, .0413), (.1290, .0401)]
    inside = [(.1200, .0392), (.0950, .0382), (.0600, .0364), (.0300, .0344), (.0180, .0318), (.0130, .0260), (.0118, .0140), (.0116, 0)]
    cup.add(lathe(outside + lip + inside, 64, 'paint'), 'cream', Y)
    # an ear drawn like a strap: broad and flat, spreading where it was pressed on to the wall
    way = [np.array(q) for q in ((.0405, .1010), (.0520, .1045), (.0700, .1060), (.0880, .0990), (.0985, .0820), (.1000, .0630), (.0920, .0450), (.0780, .0345), (.0600, .0300), (.0400, .0300))]
    knots = np.linspace(0, 1, len(way))
    spline = lambda t: catmull(way, t)
    rings, n = [], 26
    for i in range(n + 1):
        t = i / n
        p, q = spline(t), spline(min(1, t + .004)) - spline(max(0, t - .004))
        q = q / np.linalg.norm(q)
        side_ = np.array([-q[1], q[0]])
        spread = 1 + 1.0 * max(0, 1 - t / .13) ** 2 + 1.0 * max(0, 1 - (1 - t) / .13) ** 2
        flat, broad = .0044 * (1 + .55 * (spread - 1)), .0080 * (1 + .40 * (spread - 1))
        rings.append([(p[0] + side_[0] * flat * c, p[1] + side_[1] * flat * c, broad * s) for c, s in ((math.copysign(abs(math.cos(a)) ** .8, math.cos(a)), math.copysign(abs(math.sin(a)) ** .8, math.sin(a))) for a in np.linspace(0, math.tau, 14, endpoint=False))])
    ear.add(loft(rings), 'cream')
    return cup, ear


def catmull(points, t):
    n = len(points) - 1
    i = min(int(t * n), n - 1)
    u = t * n - i
    a, b_, c, d = points[max(i - 1, 0)], points[i], points[i + 1], points[min(i + 2, n)]
    return .5 * (2 * b_ + (c - a) * u + (2 * a - 5 * b_ + 4 * c - d) * u * u + (3 * b_ - a - 3 * c + d) * u ** 3)


# ---------------------------------------------------------------- the ashtray (set up at .6 of these measures)
def butt(b, m, length=.026, r=.0044, bent=0., seed=0):
    """A stubbed-out end along m's x: cork tip, what is left of the paper, pressed and black at the tip."""
    rng, tip = np.random.default_rng(seed), length * .72
    ring = lambda x, k, dy=0., n=10: [(x, dy + r * k * math.cos(a) * (1 + .10 * rng.uniform(-1, 1) * (k < .99)), r * k * math.sin(a) * (1 + .16 * rng.uniform(-1, 1) * (k < .99))) for a in np.linspace(0, math.tau, n, endpoint=False)]
    b.add(loft([ring(0, .96), ring(.0008, 1.), ring(tip * .5, 1.), ring(tip, 1.)]), 'corktip', m)
    b.add(lathe([(tip * .90, r * 1.015), (tip * .94, r * 1.015)], 10, 'paint'), 'brass', m)
    b.add(loft([ring(tip - .0002, 1.004), ring(tip + (length - tip) * .45, .97, bent * .3), ring(tip + (length - tip) * .8, 1.06, bent * .8)]), 'cigpaper', m)
    b.add(loft([ring(tip + (length - tip) * .78, 1.03, bent * .8), ring(length * .985, .98, bent), ring(length + r * .3, .55, bent * 1.1)]), 'ashdark', m)


def ashes(b, m, r, seed, lumps=26, spare=0., ground=lambda x, y: 0.):
    """A drift of ash and crumbs, thin in the middle."""
    rng = np.random.default_rng(seed)
    for k in range(lumps):
        a, q = rng.uniform(0, math.tau), r * math.sqrt(rng.uniform(spare, 1))
        s = rng.uniform(.0016, .0046)
        turned = m @ move(q * math.cos(a), q * math.sin(a), ground(q * math.cos(a), q * math.sin(a)) - .0004) @ turn('z', rng.uniform(0, 360))
        w = [rng.uniform(.6, 1.1) for _ in range(7)]
        flat = [(s * w[i] * 1.5 * math.cos(i * math.tau / 7), s * w[i] * math.sin(i * math.tau / 7)) for i in range(7)]
        low = [(x * .55, y * .55) for x, y in flat]
        h = s * rng.uniform(.25, .6)
        b.add(loft([[(x, y, 0) for x, y in flat], [(x, y, h * .7) for x, y in flat], [(x, y, h) for x, y in low]]), 'ash' if rng.uniform() < .72 else 'ashdark', turned, tint=rng.uniform(.75, 1.25))


def ashtray():
    b = Body('tableAshtray', FINE, 216)
    dense = [math.radians(a) for a in np.arange(-26, 26.1, 1.0)]
    wide = [math.radians(a) for a in np.arange(31, 150, 6.)]
    ang = dense + wide + [a + math.pi for a in dense] + [a + math.pi for a in wide]

    def edge(a):
        """The dish's round rim, drawn out on two sides into a rest."""
        c, s = abs(math.cos(a)), abs(math.sin(a))
        k = max(0, 1 - max(0, abs(.108 * s) - .026) / .020)
        k = k * k * (3 - 2 * k) if c > .5 else 0
        return .108 * (1 - k) + min(.1260 / max(c, 1e-6), .136) * k

    def ring(f, y, groove=0.):
        out = []
        for a in ang:
            r = f(a)
            x, z = r * math.cos(a), r * math.sin(a)
            cut = 0
            if groove and abs(x) > .06:
                d = min(abs(z - q) for q in (-.021, 0, .021))
                cut = groove * math.sqrt(max(0, 1 - (d / .0074) ** 2))
            out.append((x, y - cut, z))
        return out
    mix = lambda k, r: lambda a: edge(a) * k + r * (1 - k)
    b.add(loft([ring(lambda a: .070, .0018), ring(lambda a: .072, 0), ring(lambda a: .080, 0), ring(mix(.55, .080), .0022), ring(mix(.92, .080), .0070), ring(edge, .0120), ring(edge, .0180, .0004), ring(mix(.965, .090), .0232, .0030), ring(mix(.86, .090), .0268, .0058), ring(mix(.62, .086), .0280, .0066),
                ring(mix(.30, .083), .0276, .0064), ring(lambda a: .0805, .0258, .0046), ring(lambda a: .0765, .0215, .0010), ring(lambda a: .0715, .0150), ring(lambda a: .0650, .0106), ring(lambda a: .0560, .0092), ring(lambda a: .0300, .0088), ring(lambda a: .0080, .0088)]), 'glazeochre', dirt=.02)
    b.add(lathe([(-.0002, .0690), (-.0002, .0790), (.0010, .0800), (.0010, .0690), (-.0002, .0690)], 40, 'paint'), 'glazefoot', move(0, .0003, 0) @ Y)
    for x in (-.0150, -.0050, .0050, .0150):             # ribs in the well, to put it out on
        b.add(loft([[(x + .0019 * c * k, .0086 + max(0, s) * .0018 * k, z) for c, s in ((math.cos(a), math.sin(a)) for a in np.linspace(0, math.tau, 8, endpoint=False))] for z, k in ((-.0195, .3), (-.0175, .9), (.0175, .9), (.0195, .3))]), 'glazeochre', tint=.92)
    well = frame((0, .0091, 0), (1, 0, 0), (0, 1, 0))
    b.add(plate([(.047 * k * math.cos(a), .047 * k * math.sin(a)) for a, k in zip(np.linspace(0, math.tau, 26, endpoint=False), np.random.default_rng(4).uniform(.80, 1.06, 26))], .0005, .0002, closed=True), 'ash', well @ move(0, 0, -.0002), tint=.80)
    ashes(b, well @ move(0, 0, .0003), .054, 5, 34, .10)
    r = .0044 / .6
    for x, z, yaw, tilt, seed in ((-.040, .026, 128, 4, 1), (.043, .018, 71, 5, 2), (.012, -.050, 8, 3, 3)):
        butt(b, move(x, .0098 + r, z) @ turn('y', yaw) @ turn('z', tilt) @ move(-.018, 0, 0), .040, r, -.002, seed)
    return b


# ---------------------------------------------------------------- headphones: worn, y up, the ears at x = -+.111
def oval(x, ry, rz, n=36, power=2.35, y=-.012):
    return [(x, y + ry * math.copysign(abs(math.sin(a)) ** (2 / power), math.sin(a)), rz * math.copysign(abs(math.cos(a)) ** (2 / power), math.cos(a))) for a in np.linspace(0, math.tau, n, endpoint=False)]


def arch(b, a, h, thick, wide, start, finish, n=30, puffed=0., band='paint', **more):
    """A band over the head: ellipse a by h, from `start` degrees to its mirror, `wide` along z."""
    rings = []
    for i in range(n + 1):
        t = math.radians(start + (180 - 2 * start) * i / n)
        p, u = np.array([a * math.cos(t), h * math.sin(t)]), np.array([math.cos(t) / a, math.sin(t) / h])
        u /= np.linalg.norm(u)
        end = min(1, .35 + 3.2 * min(i, n - i) / n) if puffed else 1
        k = thick / 2 * end * (1 + puffed * math.cos(i * math.pi))
        w = wide / 2 * (end ** .35)
        rings.append([(*(p + u * k * s), w * c) for c, s in ((math.copysign(abs(math.cos(q)) ** .55, math.cos(q)), math.copysign(abs(math.sin(q)) ** .8, math.sin(q))) for q in np.linspace(0, math.tau, 14, endpoint=False))])
    b.add(loft(rings, band=band), finish, **more)


def phones():
    b = Body('headphones', FINE, 217)
    arch(b, .1205, .1525, .0024, .0200, 14, 'tablerim', 36, band='metal')              # spring steel
    arch(b, .1165, .1480, .0070, .0270, 24, 'earpad', 34)                              # leather over it, stitched
    arch(b, .1120, .1420, .0095, .0240, 33, 'earpad', 34, puffed=.07)                  # and the pad below
    for z in (-1, 1):
        way = [(.1202 * math.cos(math.radians(t)), .1517 * math.sin(math.radians(t)), z * .0112) for t in np.linspace(26, 154, 90)]
        for k in range(0, 88, 2):
            b.add(tube([way[k], way[k + 1]], .00065, 4, 'paint', caps=False), 'thread')
    for s in (-1, 1):
        m = np.diag([float(s), 1, 1, 1])
        # the ear pad: a stuffed ring, creased where it is drawn in
        ring = []
        for i in range(12):
            t = i * math.tau / 12
            ring.append(oval(.0975 - .0145 * math.sin(t), .0465 + .0135 * math.cos(t), .0350 + .0130 * math.cos(t), 40))
        for i, q in enumerate(ring):
            ring[i] = [(x + (.0006 * math.sin(j * 2.6 + i) if i in (1, 2, 3, 4) else 0), y, z) for j, (x, y, z) in enumerate(q)]
        wrapped(b, ring, 'earpad', m)
        b.add(loft([oval(.1010, .0400, .0290), oval(.0985, .0395, .0285), oval(.0975, .0330, .0230)]), 'earcloth', m)
        # the housing, its bright ring, the grille with a turned boss
        b.add(loft([oval(.1085, .0530, .0410), oval(.1110, .0560, .0440), oval(.1220, .0560, .0440), oval(.1300, .0530, .0410), oval(.1345, .0460, .0345), oval(.1350, .0400, .0290)]), 'phoneshell', m, wear=.12)
        wrapped(b, [oval(x, ry, rz) for x, ry, rz in ((.1120, .0566, .0446), (.1132, .0574, .0454), (.1150, .0574, .0454), (.1162, .0566, .0446), (.1150, .0550, .0430), (.1130, .0550, .0430))], 'tablerim', m, band='metal')
        b.add(loft([oval(.1344, .0345, .0245, 32), oval(.1392, .0340, .0240, 32), oval(.1400, .0325, .0225, 32)]), 'handle', m)
        b.add(loft([oval(.1396, .0300, .0205, 28), oval(.1412, .0285, .0195, 28), oval(.1412, .0270, .0180, 28)]), 'earcloth', m)
        for k in range(-3, 4):
            half = .0195 * math.sqrt(max(0, 1 - (k * .0074 / .0300) ** 2))
            b.add(box(.0028, .0024, half * 2, .0006, base=True), 'phoneshell', m @ move(.1418, -.012 + k * .0074, 0))
        b.add(lathe([(.1395, 0), (.1395, .0088), (.1440, .0082), (.1450, .0066), (.1450, 0)], 20), 'brass', m @ move(0, -.012, 0))
        # the fork that carries it, on two pivots, and the slide with its notches
        for z in (-1, 1):
            b.add(lathe([(-.0010, 0), (-.0010, .0062), (.0036, .0062), (.0046, .0050), (.0046, 0)], 14), 'steel', m @ frame((.1175, -.012, z * .0436), (1, 0, 0), (0, 0, z)) @ UP)
            b.add(tube([(.1180, -.012, z * .0470), (.1185, .018, z * .0465), (.1190, .0500, z * .0330), (.1190, .0570, z * .0120), (.1190, .0575, 0)], .0026, 8, radius=.018, steps=6), 'chrome', m)
        b.add(box(.0070, .0180, .0190, .0022, base=True), 'handle', m @ move(.1165, .0590, 0) @ turn('z', 14))
        b.add(box(.0022, .0420, .0090, .0006, base=True), 'chrome', m @ move(.1092, .0790, 0) @ turn('z', 24))
        for k in range(4):
            b.add(box(.0026, .0010, .0092, .0002, base=True), 'black', m @ move(.1092, .0790, 0) @ turn('z', 24) @ move(.0004, -.0020 + k * .0042, 0))
    # a wheel for loudness on the right, a socket under the left, the small lamp that says it is paired
    b.add(lathe([(-.0030, 0), (-.0030, .0068), (.0030, .0068), (.0030, 0)], 18), 'steel', move(.1215, -.0600, .0140) @ turn('y', 90) @ turn('x', 90))
    b.add(box(.0060, .0030, .0110, .0010, base=True), 'black', move(-.1215, -.0676, 0))
    b.add(drum(.0012, .0016, .0004, 10), 'medteal', move(-.1398, .0170, .0110) @ turn('y', 180), glow=.7)
    return b


# ---------------------------------------------------------------- the feather on a cane
def teaser():
    b = Body('teaserStick', FINE, 218)
    m = move(0, .0120, 0)
    b.add(lathe([(0, 0), (0, .0078), (.0014, .0096), (.0070, .0098), (.0084, .0090), (.0084, 0)], 18), 'brass', m)
    cork = [(.0080, .0094), (.0100, .0110), (.0200, .0118), (.0400, .0120), (.0600, .0117), (.0740, .0105), (.0800, .0090)]
    b.add(lathe([(.0080, 0), *cork, (.0800, 0)], 20, 'paint'), 'cork', m)
    for x in (.0140, .0700):
        for k in range(4):
            b.add(torus(float(np.interp(x + k * .0012, *zip(*cork))) + .0001, .0007, 18, 5, 'paint', centre=x + k * .0012), 'whipping', m)
    b.add(lathe([(.0790, 0), (.0790, .0088), (.0830, .0074), (.0870, .0058), (.0870, 0)], 16), 'brass', m)
    # cane: joints at uneven lengths, thinner towards the tip
    knots, prof = [.0850, .1420, .2060, .2680, .3260, .3740], []
    radius = lambda x: .0054 - .0026 * (x - .085) / .295
    for a, c in zip(knots, knots[1:]):
        prof += [(a + .0002, radius(a) * .94), (a + .0022, radius(a) * 1.17), (a + .0044, radius(a) * 1.02), ((a + c) / 2, radius((a + c) / 2) * .95), (c - .0026, radius(c) * 1.02)]
    lean = turn('z', math.degrees(math.atan2(-.0034, .295)))
    q = move(.0850, .0114, 0) @ lean @ move(-.0850, 0, 0)
    b.add(lathe([(.0840, 0), *prof, (.3740, radius(.374)), (.3740, 0)], 12, 'paint'), 'cane', q)
    b.add(lathe([(.3690, 0), (.3690, .0036), (.3770, .0034), (.3790, .0020), (.3790, 0)], 12), 'brass', q)
    for k in range(5):
        b.add(torus(.0034, .0007, 12, 5, 'paint', centre=.3620 + k * .0012), 'whipping', q)
    b.add(torus(.0020, .0006, 12, 5), 'brass', move(.3800, .0080, 0) @ turn('y', 90))
    lure = Body('teaserLure', FINE, 219)
    # A ball wound of wool with a bell's brass cap where the cord goes in, and six feathers tied under it.
    ball = lambda d: [(-.0150 * math.cos(t), .0150 * math.sin(t) * d) for t in np.linspace(0, math.pi, 12)]
    z_ = turn('y', -90)                                  # a lathe's axis on to +z
    lure.add(lathe([(x, max(0, r)) if 0 < i < 11 else (x, 0) for i, (x, r) in enumerate(ball(1.))], 18, 'paint'), 'feather', z_)
    rng = np.random.default_rng(3)
    for k in range(13):
        axis = unit(rng.normal(size=3))
        side_ = unit(np.cross(axis, (0, 1, .3)))
        up = np.cross(axis, side_)
        off, r = rng.uniform(-.0065, .0065), .0152
        rr = math.sqrt(r * r - off * off)
        way = [axis * off + rr * (side_ * math.cos(t) + up * math.sin(t)) for t in np.linspace(0, math.tau, 19)]
        lure.add(tube(way, .0009, 5, 'paint', radius=.0001, steps=1, caps=False), 'feather' if k % 3 else 'featherdark', tint=rng.uniform(.8, 1.2))
    lure.add(lathe([(-.0182, 0), (-.0182, .0030), (-.0165, .0060), (-.0130, .0078), (-.0110, .0080), (-.0110, 0)], 14), 'brass', turn('y', -90))
    lure.add(torus(.0085, .0014, 16, 6, 'paint'), 'whipping', move(0, -.0040, .0118) @ turn('y', 90))
    for yaw, length, width, sag, tone in ((-38, .046, .0050, 0, 1.0), (-23, .057, .0056, .0008, .84), (-8, .053, .0054, .0016, 1.12), (6, .062, .0058, .0004, .92), (20, .055, .0056, .0012, 1.05), (35, .049, .0050, .0002, .80)):
        plume(lure, move(0, -.0040, .0100) @ turn('y', yaw), length, width, sag, tone, int(yaw + 50))
    return b, lure


def plume(b, m, length, width, lift, tone, seed):
    """One feather along +z: quill, two vanes with their barbs parted here and there, bent down to lie on the table."""
    rng, n = np.random.default_rng(seed), 20
    drop = lambda t: -.0122 * min(1, t * 1.6) ** .8 + lift + .0030 * t ** 3
    b.add(tube([(0, drop(t), t * length) for t in np.linspace(0, .97, 9)], lambda t: .0008 - .0006 * t, 5, 'paint', radius=.0001, steps=1), 'cream', m, tint=.8)
    for s in (-1, 1):
        P = []
        for i in range(n + 1):
            t = .12 + .88 * i / n
            w = width * max(0, math.sin(min(1, .06 + t * .95) ** .85 * math.pi)) ** .55 * (1 - .22 * (rng.uniform() > .84))
            for j in range(3):
                u = j / 2
                P.append((s * w * u, drop(t) + .0022 * u * u + .0002, t * length + w * u * 1.1 * (1 - t) ** .5))
        rows = 3
        top = [(x, y, z) for x, y, z in P]
        low = [(x, y - .00035, z) for x, y, z in P]
        F = [(i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1)[::s] for i in range(n) for j in range(rows - 1)]
        N = len(top)
        F += [tuple(N + k for k in f)[::-1] for f in F]
        hull = [i * rows for i in range(n + 1)] + [n * rows + j for j in (1, 2)] + [i * rows + 2 for i in range(n - 1, -1, -1)] + [1]
        F += [(a, c, N + c, N + a)[::-s] for a, c in zip(hull, hull[1:] + hull[:1])]
        b.add((np.array(top + low), F, None), 'feather', m, tint=tone)


# ---------------------------------------------------------------- the pad: +y is the screen, the keys towards +z
def pad():
    """Its picture, its glass, the printing and the three lamps are the browser's (src/obs/pad-terminal.js)."""
    b = Body('padBody', FINE, 220)
    up = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))          # y of a drawing is -z
    body = lambda w, h, c: [(x, -z) for x, z in rect(w, h, c)][::-1]
    case = lambda y, w, h, c: [(x, y, z) for x, z in rect(w, h, c)]
    # two shells with the seal between them
    b.add(loft([case(-.0095, .212, .282, .010), case(-.0090, .2200, .2900, .010), case(-.0060, .2260, .2960, .010), case(.0030, .2260, .2960, .010), case(.0036, .2240, .2940, .010)]), 'padedge', band='metal')
    b.add(loft([case(.0032, .2284, .2984, .0095), case(.0062, .2284, .2984, .0095)]), 'padrubber')
    line = lambda d, c=.009: rect(.230 - 2 * d, .300 - 2 * d, c)
    window = lambda d: rounded(.183 + 2 * d, .223 + 2 * d, .0040 + d, 4, (0, .012))
    b.add(plate(line(0), .0110, .0022, [window(0)], closed=True), 'padshell', up @ move(0, 0, .0060), wear=.10)
    b.add(plate(window(.0040), .0014, .0009, [window(0)], closed=True), 'padshell', up @ move(0, 0, .0164), wear=.16)
    b.add(plate(window(.0012), .0030, .0003, closed=True), 'black', up @ move(0, 0, .0090))
    # corners in rubber, ribbed; a grip down either side
    for x in (-1, 1):
        for z in (-1, 1):
            q = move(x * .1022, 0, z * .1330)
            b.add(loft([[(x * px, y, z * pz) for px, pz in rounded(w, h, r, 4, at)] for y, w, h, r, at in ((-.0150, .0250, .0310, .0050, (0, 0)), (-.0135, .0300, .0350, .0070, (0, 0)), (.0125, .0305, .0355, .0075, (0, 0)), (.0165, .0285, .0335, .0070, (0, 0)), (.0180, .0235, .0285, .0055, (0, 0)))]), 'padrubber', q)
            for k in range(4):
                b.add(box(.0150, .0010, .0022, .0004, base=True), 'padkey', move(x * .1022, .0181, z * (.1230 + k * .0056)), tint=.7)
        b.add(loft([[(x * (.1050 + px), y, pz) for px, pz in rounded(w, .1840, .0030, 3, (w / 2, 0))] for y, w in ((-.0115, .0080), (-.0095, .0115), (.0040, .0115), (.0060, .0085))]), 'padrubber')
        for i in range(15):
            b.add(box(.0024, .0120, .0056, .0010, base=True), 'padrubber', move(x * .1162, -.0025, -.0770 + i * .0110), tint=1.5)
    for x in (-.103, .103):
        for z in (-.108, .011, .104):
            m = up @ move(x, -z, .0168)
            b.add(lathe([(-.001, 0), (-.001, .0034), (.0001, .0034), (.0001, 0)], 14, 'paint'), 'black', m @ UP)
            b.add(lathe([(0, 0), (0, .0029), (.0007, .0027), (.0011, .0018), (.0011, 0)], 14), 'padedge', m @ UP)
            b.add(box(.0040, .0007, .0004, .0001), 'black', m @ move(0, 0, .0009) @ turn('z', 31 * (x > 0) + z * 700))
    # four keys in one pressed well, a lit edge under each
    b.add(plate(rounded(.1560, .0230, .0040, 4), .0016, .0008, [rounded(.1500, .0175, .0026, 4)], closed=True), 'padshell', up @ move(0, -.119, .0164), wear=.14)
    b.add(plate(rounded(.1520, .0190, .0030, 3), .0010, .0002, closed=True), 'black', up @ move(0, -.119, .0165))
    for i in range(4):
        x = -.058 + i * .038
        b.add(loft([[(x + px, y, .119 + pz) for px, pz in rounded(w, h, r, 4)] for y, w, h, r in ((.0165, .0320, .0145, .0020), (.0195, .0318, .0143, .0022), (.0208, .0300, .0125, .0020), (.0212, .0270, .0098, .0016))]), 'padamber' if i == 3 else 'padkey')
        b.add(box(.0070, .0006, .0008, .0002, base=True), 'padkey', move(x, .0213, .1228), tint=1.5)
    b.add(loft([[(px + .1155, y, pz - .0870) for px, pz in rounded(w, h, .0015, 3)] for y, w, h in ((-.0030, .0070, .0180), (.0030, .0070, .0180), (.0046, .0050, .0150))]), 'padamber')
    for i in range(3):                                   # rings round the lamps; slots of the speaker
        b.add(plate(rounded(.0050, .0040, .0010, 2), .0010, .0003, [rounded(.0034, .0024, .0006, 2)], closed=True), 'black', up @ move(.065 + i * .007, -.138, .0168))
    for i in range(7):
        b.add(box(.0016, .0060, .0004, .0001), 'black', up @ move(.034 - i * .0040, -.1385, .0169))
    # the back: a cover on four screws, two finger rests, the battery's hatch with its latch, a folding stand
    dn = frame((0, 0, 0), (1, 0, 0), (0, -1, 0))         # y of a drawing is +z
    b.add(plate(rounded(.1810, .2370, .0080, 4), .0026, .0006, closed=True), 'padrubber', dn @ move(0, 0, .0085))
    b.add(plate(rounded(.1770, .2330, .0070, 4), .0030, .0012, closed=True), 'padshell', dn @ move(0, 0, .0098), wear=.14)
    for x in (-.079, .079):
        for z in (-.105, .105):
            b.add(lathe([(0, 0), (0, .0029), (.0007, .0027), (.0011, .0018), (.0011, 0)], 12), 'padedge', dn @ move(x, z, .0126) @ UP)
    for s in (-1, 1):
        b.add(plate(rounded(.0320, .1430, .0080, 4), .0036, .0014, closed=True), 'padrubber', dn @ move(s * .062, -.010, .0118))
        for i in range(10):
            b.add(box(.0240, .0050, .0010, .0004), 'padrubber', dn @ move(s * .062, -.070 + i * .0133, .0150), tint=1.4)
    b.add(plate(rounded(.0920, .0540, .0040, 3), .0010, .0003, closed=True), 'black', dn @ move(0, .081, .0122))
    b.add(plate(rounded(.0880, .0500, .0034, 3), .0018, .0007, closed=True), 'padedge', dn @ move(0, .081, .0126))
    b.add(plate(rounded(.0300, .0090, .0020, 3), .0008, .0002, closed=True), 'black', dn @ move(0, .099, .0140))
    b.add(plate(rounded(.0140, .0060, .0014, 3), .0018, .0007, closed=True), 'padamber', dn @ move(.005, .099, .0142))
    b.add(plate(rounded(.0700, .0120, .0030, 3), .0022, .0008, closed=True), 'padedge', dn @ move(0, -.092, .0122))
    for x in (-.031, .031):
        b.add(drum(.008, .0021, .0004, 10, start=-.004), 'steel', move(x, -.0142, -.0990))
    # sockets on the lower edge, gold in the middle one
    b.add(box(.0680, .0110, .0050, .0014, base=True), 'padrubber', move(0, -.0005, .1470))
    b.add(box(.0560, .0056, .0010, .0003, base=True), 'black', move(0, -.0005, .1496))
    for i in range(6):
        b.add(box(.0026, .0044, .0012, .0003, base=True), 'brass', move(-.0180 + i * .0072, -.0005, .1499))
    return b


def bodies():
    return [table_top(), table_post(), table_foot(), *mug(), ashtray(), phones(), *teaser(), pad()]
