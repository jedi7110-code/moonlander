"""The smokers' place left of the shower: a steel shelf with the red can of sand clamped to it, a hood that draws the smoke
down to a filter box, the sign; and what a smoker holds: cigarette and lighter.

The fixed part: x from the middle of the can (ASHTRAY.x in src/obs/layout.js), y from the deck, z the ship's own; the wall is
at WALL. The shelf keeps the measures of the plain one: Milo walks round it, stands before it and stubs out at the can's middle,
.018 below its rim. Cigarette and lighter: the frames of src/obs/smoking-props.js, his fingers are fitted to those.
"""
from lounge import *
from kit import _area
from joinery import WALL, screws, side, top
shop.kit.FINISH.update(canred=(0x7c2118, 0, .40, .20, .08), sand=(0x9d8b69, 0, .97, 0, .04), nicotine=(0x9b9784, 1, .42, 0, .34), packcream=(0xcbc4ae, 0, .52, 0, .03), packred=(0x98291f, 0, .46, 0, .02), foil=(0xb9b8b0, 1, .34, 0, 0), matchwood=(0xb79762, 0, .85, 0, 0), striker=(0x4a2a22, 0, .95, 0, 0),
                       signwhite=(0xb9b39f, 0, .42, .24, .08), lightersteel=(0xa2a49f, 1, .30, 0, .06), lighterdark=(0x35352f, .8, .55, 0, .10))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

SHELF, FRONT, RIM, MIDDLE = .8325, -.725, 1.130, -.990


def shelf(b):
    """One folded sheet with a rolled lip, on two pressed brackets; scorched and grey round the can."""
    d = FRONT - WALL
    panel(b, top(0, SHELF, (WALL + FRONT) / 2), rect(.622, d - .012, .012), 0, -.012, 'stainless', corner=.010, edge=.003, cell=.09, wear=.05, rim=.16, dirt=.10)
    b.add(box(.606, .0040, d - .016, .001), 'girder', move(0, SHELF - .0135, WALL + .003), dirt=.08)
    path = [(-.311, WALL + .004), (-.311, FRONT - .018), (-.297, FRONT - .004), (.297, FRONT - .004), (.311, FRONT - .018), (.311, WALL + .004)]
    b.add(rope([(x, SHELF - .0045, z) for x, z in spaced_open(path, .03)], .0068, 8, 'metal'), 'stainless')
    b.add(box(.594, .030, .010, .003), 'stainless', move(0, SHELF - .026, FRONT - .016), wear=.06)
    for s in (-1, 1):
        b.add(box(.010, .030, d - .030, .003), 'stainless', move(s * .304, SHELF - .026, WALL + .002), wear=.06)
        # brackets: a pressed web with a lightening hole, folded flanges, a plate on the wall
        web = [(0, -.012), (.790, -.012), (.790, -.034), (.056, -.292), (0, -.292)]
        q = side(s * .222 + .003, SHELF, WALL, 1) @ np.diag([-1., 1, 1, 1])
        b.add(plate(web, .006, .0015, [[(.070, -.050), (.070, -.225), (.330, -.133), (.330, -.050)], circle(.022, 14, (.470, -.064)), circle(.014, 12, (.600, -.052))], closed=True), 'girder', q, wear=.12)
        b.add(tube([(s * .222, SHELF - .034, WALL + .790), (s * .222, SHELF - .292, WALL + .056)], .0075, 8, 'paint'), 'girder', wear=.16)
        b.add(plate(rect(.066, .330, .010), .007, .002, closed=True), 'girder', move(s * .222, SHELF - .165, WALL), wear=.12)
        screws(b, move(s * .222, SHELF - .165, WALL + .007), [(x, y) for x in (-.021, .021) for y in (-.140, .140)], .0075)
        for z in (WALL + .30, WALL + .70):
            b.add(lathe([(-.0005, 0), (-.0005, .0080), (.0014, .0074), (.0030, .0045), (.0034, 0)], 12), 'steel', move(s * .222, SHELF, z) @ Y)


def spaced_open(line, step):
    p, out = [np.asarray(q, float) for q in line], []
    for a, c in zip(p, p[1:]):
        n = max(1, math.ceil(np.linalg.norm(c - a) / step))
        out += [tuple(a + (c - a) * k / n) for k in range(n)]
    return out + [tuple(p[-1])]


def hood(b):
    """Splash plate, flat duct behind the can, the hood over it, the filter box under the shelf with its hose to the wall."""
    panel(b, move(0, 1.060, WALL), rect(.500, .440), .012, .0, 'nicotine', corner=.012, edge=.002, cell=.11, wear=.04, rim=.10, dirt=.14)
    screws(b, move(0, 1.060, WALL + .012), corners(.500, .440, .020), .0060)
    b.add(box(.176, .640, .072, .006), 'sage', move(0, 1.010, WALL + .004), wear=.10, dirt=.05)
    for y in (.880, 1.150):                              # clamp bands with their bolts
        b.add(box(.188, .022, .080, .004), 'steel', move(0, y, WALL + .003), wear=.10)
        for s in (-1, 1):
            b.add(box(.012, .022, .040, .002), 'steel', move(s * .098, y, WALL + .012))
            b.add(nut(.0062, .0050), 'iron', move(s * .1000, y, WALL + .052))
    # hood, in section: wall, brow, lip; its underside open over slats
    line = [(0, 1.300), (.330, 1.300), (.338, 1.308), (.338, 1.332), (.326, 1.344), (.110, 1.462), (0, 1.462)]
    solid = [(z, y) for z, y in line]
    b.add(plate(solid if _area(solid) > 0 else solid[::-1], .520, .005, closed=True), 'sage', frame((.260, 0, WALL + .001), (0, 0, -1), (1, 0, 0)) @ move(0, 0, -.520) @ np.diag([-1., 1, 1, 1]), wear=.16, dirt=.08)
    under = frame((0, 1.300, WALL + .176), (1, 0, 0), (0, -1, 0))
    b.add(plate(rect(.490, .296, .010), .010, .002, [rect(.446, .252, .006)], closed=True), 'stainless', under @ move(0, 0, -.001), wear=.08)
    b.add(plate(rect(.450, .256), .0020, .0004, closed=True), 'pit', under @ move(0, 0, -.0005))
    for k in range(9):
        b.add(box(.448, .0240, .0018, .0005, base=True), 'nicotine', under @ move(0, -.112 + k * .028, .0070) @ turn('x', 28), wear=.05, dirt=.12)
    # on the brow: a plate for the lamp and the switch
    slope = math.degrees(math.atan2(1.462 - 1.344, .326 - .110))
    brow = frame((0, 1.403, WALL + .219), (1, 0, 0), (0, math.cos(math.radians(slope)), math.sin(math.radians(slope))))
    b.add(plate(rounded(.150, .062, .008, 4), .0044, .0016, closed=True), 'handle', brow @ move(.150, 0, 0))
    screws(b, brow @ move(.150, 0, .0044), [(-.066, 0), (.066, 0)], .0034)
    b.add(lathe([(.002, 0), (.002, .0100), (.0090, .0100), (.0100, .0080), (.0100, 0)], 18), 'chrome', brow @ move(.112, .004, 0) @ UP)
    b.add(lathe([(.0080, 0), (.0080, .0074), (.0128, .0064), (.0150, .0036), (.0156, 0)], 16, 'paint'), 'padamber', brow @ move(.112, .004, 0) @ UP, glow=.6)
    b.add(lathe([(.002, 0), (.002, .0105), (.0080, .0105), (.0080, 0)], 6), 'chrome', brow @ move(.180, .004, 0) @ UP)
    b.add(tube([(.180, .004, .006), (.180, .011, .026)], lambda t: .0030 + .0016 * t, 10, radius=.001), 'chrome', brow)
    for s in (-1, 1):
        for y in (1.330, 1.440):
            b.add(box(.030, .020, .0040, .001), 'steel', move(s * .273, y, WALL + .000))
            b.add(nut(.0050, .0040), 'iron', move(s * .279, y, WALL + .0040))
    # filter box
    b.add(plate(rounded(.310, .236, .014, 4), .150, .006, closed=True), 'sage', move(0, .640, WALL + .001), wear=.14, dirt=.06)
    b.add(plate(rounded(.270, .150, .010, 4), .0100, .0030, closed=True), 'stainless', move(0, .660, WALL + .149), wear=.10)
    b.add(plate(rounded(.250, .020, .004, 3), .0050, .0010, closed=True), 'pit', move(0, .560, WALL + .1475))
    for k in range(12):
        b.add(box(.0040, .0200, .0070, .001), 'sage', move(-.110 + k * .020, .560, WALL + .1490))
    b.add(tube([(-.045, .636, WALL + .156), (-.045, .636, WALL + .182), (.045, .636, WALL + .182), (.045, .636, WALL + .156)], .0052, 10, radius=.012), 'handle')
    for s in (-1, 1):                                    # toggles on either side of the drawer
        b.add(box(.018, .046, .0080, .002), 'steel', move(s * .1450, .660, WALL + .149))
        b.add(tube([(s * .1450, .676, WALL + .160), (s * .1450, .650, WALL + .166), (s * .1450, .640, WALL + .163)], .0030, 8), 'chrome')
    b.add(box(.130, .050, .0010, .0002), 'signwhite', move(0, .698, WALL + .1587))
    way = catline([(-.080, .530, WALL + .075), (-.080, .470, WALL + .078), (-.074, .420, WALL + .060), (-.070, .398, WALL + .006)], 34)
    b.add(tube(way, lambda t: .0215 + .0022 * math.cos(t * 34 * math.pi), 14, 'paint', radius=.0001, steps=1), 'rubber')
    b.add(lathe([(-.002, 0), (-.002, .0260), (.018, .0260), (.018, 0)], 20), 'steel', move(-.080, .526, WALL + .075) @ turn('z', -90))
    b.add(plate(circle(.042, 24, (-.070, .398)), .008, .002, closed=True), 'steel', move(0, 0, WALL))
    screws(b, move(-.070, .398, WALL + .008), [(.033 * math.cos(a), .033 * math.sin(a)) for a in (.8, 2.37, 3.94, 5.5)], .0048)


def catline(points, n):
    return [tuple(catmull([np.array(p, float) for p in points], i / n)) for i in range(n + 1)]


def sign(b):
    """Enamelled plate over the hood; the words are the browser's, the burning cigarette is inlaid here."""
    y = 1.566
    b.add(plate(rounded(.430, .150, .014, 4), .0050, .0018, closed=True), 'signwhite', move(0, y, WALL + .001), wear=.10, dirt=.06)
    b.add(plate(rounded(.414, .134, .010, 4), .0008, .0002, [rounded(.406, .126, .008, 4)], closed=True), 'black', move(0, y, WALL + .0058))
    screws(b, move(0, y, WALL + .0058), [(-.201, .061), (.201, .061), (-.201, -.061), (.201, -.061)], .0046)
    b.add(tube([(.236, 1.440, WALL + .010), (.236, 1.500, WALL + .008), (.200, 1.520, WALL + .006)], .0045, 8, 'paint'), 'rubber')
    f = move(-.150, y - .022, WALL + .0060)
    b.add(plate(rect(.022, .0130, .001), .0008, .0002, closed=True), 'corktip', f @ move(-.0360, 0, 0))
    b.add(plate(rect(.054, .0130, .001), .0008, .0002, closed=True), 'black', f @ move(.0040, 0, 0))
    b.add(plate(rect(.008, .0130, .001), .0008, .0002, closed=True), 'packred', f @ move(.0372, 0, 0))
    for x, k in ((.030, 1.), (.043, .8)):
        way = [(x + .0060 * math.sin(t * 5.2 + x * 90), .0120 + t * .050 * k, .0004) for t in np.linspace(0, 1, 13)]
        b.add(tube(way, .0019, 6, 'paint', radius=.0001, steps=1), 'black', f)


def can(b):
    """Enamelled drum with two rolled beads and a foot, strapped down; a turned steel collar with four rests, sand inside."""
    m, h = move(0, RIM, MIDDLE), RIM - SHELF
    prof = [(-h, 0), (-h, .1080), (-h + .004, .1110), (-h + .014, .1110), (-h + .018, .1085), (-h + .024, .1085), (-h + .030, .1110)]
    for y in (-.205, -.095):
        prof += [(y - .008, .1115), (y - .005, .1142), (y, .1156), (y + .005, .1142), (y + .008, .1115)]
    prof += [(-.030, .1115), (-.018, .1115), (-.018, .0930), (-.045, .0930), (-.045, 0)]
    b.add(lathe(prof, 48, 'paint'), 'canred', m @ Y, wear=.10, dirt=.05)
    # collar: a rolled rim, four grooves to rest a cigarette in
    ang = np.linspace(0, math.tau, 144, endpoint=False)

    def ring(r, y, cut):
        out = []
        for a in ang:
            d = r * abs(math.sin((a - math.pi / 4 + math.pi / 4) % (math.pi / 2) - math.pi / 4))
            out.append((r * math.sin(a + math.pi / 4), y - cut * math.sqrt(max(0, 1 - (d / .0068) ** 2)), r * math.cos(a + math.pi / 4)))
        return out
    wrapped(b, [ring(r, y, c) for r, y, c in ((.1105, -.0215, 0), (.1150, -.0205, 0), (.1172, -.0150, 0), (.1172, -.0040, .0010), (.1160, .0030, .0050), (.1130, .0066, .0074), (.1080, .0078, .0080), (.1020, .0074, .0078), (.0975, .0050, .0062), (.0945, .0005, .0025), (.0925, -.0060, 0), (.0905, -.0300, 0), (.0925, -.0310, 0), (.0940, -.0220, 0))], 'chrome', m, band='metal', dirt=.12)
    # the sand: raked by nothing but fingers and butts; hollow in the middle, where one stubs out
    rng = np.random.default_rng(21)
    # (none where his hand comes in, from the front and the right)
    stubs = [(.070, 2.15, 66), (.046, 2.55, 60), (.069, 2.95, 74), (.045, 3.45, 82), (.071, 3.80, 38), (.042, 4.45, 70), (.072, 4.70, 54), (.052, 5.35, 26), (.075, 5.75, 48)]
    pits = [(r * math.sin(a), r * math.cos(a)) for r, a, _ in stubs]

    def height(x, z):
        r = math.hypot(x, z)
        y = -.0255 + .0040 * (r / .09) ** 2 - .0030 * math.exp(-(r / .014) ** 2) + .0008 * math.sin(x * 260 + 1.3) * math.sin(z * 310) + .0006 * math.sin(x * 610 + z * 420)
        for px, pz in pits:
            d = math.hypot(x - px, z - pz)
            y += .0024 * math.exp(-((d - .0095) / .0040) ** 2) - .0010 * math.exp(-(d / .005) ** 2)
        return y
    P, F, n = [(0, height(0, 0), 0)], [], 48
    radii = np.linspace(.006, .0915, 15)
    for r in radii:
        P += [(r * math.sin(a), height(r * math.sin(a), r * math.cos(a)), r * math.cos(a)) for a in np.linspace(0, math.tau, n, endpoint=False)]
    F += [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
    for i in range(len(radii) - 1):
        F += [(1 + i * n + k, 1 + (i + 1) * n + k, 1 + (i + 1) * n + (k + 1) % n, 1 + i * n + (k + 1) % n) for k in range(n)]
    b.add((np.array(P), F, None), 'sand', m)
    for k, ((r, a, tilt), (x, z)) in enumerate(zip(stubs, pits)):
        long = rng.uniform(.021, .029)
        yaw = rng.uniform(0, 360)
        q = m @ move(x, height(x, z), z) @ turn('y', yaw) @ turn('z', tilt)
        # cork end up; the burnt end is in the sand
        butt(b, q @ move(long * .74, 0, 0) @ turn('y', 180), long, .0044, .0006, 30 + k)
    ashes(b, m @ frame((0, 0, 0), (1, 0, 0), (0, 1, 0)), .078, 22, 60, .05, lambda x, y: height(x, -y))
    ashes(b, frame((-.02, SHELF + .0004, MIDDLE + .02), (1, 0, 0), (0, 1, 0)), .150, 23, 14, .62)
    # wire handle hanging down behind, in two ears
    for s in (-1, 1):
        b.add(box(.0070, .030, .020, .002, base=True), 'steel', m @ move(s * .1140, -.050, 0))
        b.add(drum(.012, .0052, .001, 12), 'steel', m @ move(s * .1140, -.050, 0) @ turn('y', 0 if s > 0 else 180))
    wire = [(.1215 * math.cos(t), -.050 - .100 * math.sin(t) ** .9 if math.sin(t) > 0 else -.050, -.1235 * math.sin(t)) for t in np.linspace(0, math.pi, 27)]
    b.add(rope(wire, .0026, 8, 'metal'), 'steel', m)
    b.add(rope([w for w in wire if abs(w[0]) < .045], .0062, 10), 'handle', m)
    # strap and toggle, two feet screwed to the shelf
    b.add(lathe([(-h + .046, .1100), (-h + .046, .1128), (-h + .062, .1128), (-h + .062, .1100), (-h + .046, .1100)], 48), 'steel', m @ Y, wear=.08)
    for a in (-52, 52):
        q = m @ turn('y', a)
        b.add(box(.034, .0030, .040, .0008, base=True), 'steel', q @ move(0, -h + .0016, .1280))
        b.add(box(.034, .062, .0030, .0008, base=True), 'steel', q @ move(0, -h + .0310, .1140))
        b.add(nut(.0066, .0052), 'iron', q @ frame((0, -h + .0028, .1330), (1, 0, 0), (0, 1, 0)))
        b.add(lathe([(0, 0), (0, .0048), (.0016, .0040), (.0022, 0)], 10), 'iron', q @ move(0, -h + .054, .1150) @ UP)
    q = m @ move(0, -h + .054, .1125)
    b.add(box(.052, .020, .0050, .0014), 'steel', q)
    b.add(tube([(-.020, 0, .0050), (-.010, 0, .0100), (.016, 0, .0105), (.024, 0, .0070)], .0032, 8, radius=.004), 'chrome', q)
    # a white band for the words
    a = np.linspace(-46, 46, 25)
    wide = [[(r * math.sin(math.radians(t)), y, r * math.cos(math.radians(t))) for r, y in ((.1106, -.176), (.11185, -.1755), (.11185, -.1245), (.1106, -.124))] for t in a]
    b.add(loft(wide), 'signwhite', m, wear=.14, dirt=.06)


def smokes(b):
    """Someone's packet, open, and a box of matches."""
    m = move(-.222, SHELF + .0002, -.862) @ turn('y', 24)
    w, h, d = .0560, .0760, .0230
    b.add(plate(rounded(w, d, .0030, 3), h, .0008, closed=True), 'packcream', m @ frame((0, 0, 0), (1, 0, 0), (0, 1, 0)))
    b.add(plate(rounded(w + .0010, d + .0010, .0033, 3), .0250, .0002, closed=True), 'packred', m @ frame((0, .0130, 0), (1, 0, 0), (0, 1, 0)))
    b.add(plate(rounded(w - .0030, d - .0030, .0020, 3), .0060, .0008, closed=True), 'foil', m @ frame((0, h - .001, 0), (1, 0, 0), (0, 1, 0)))
    b.add(box(.0140, .0050, .0240, .0006, base=True), 'packred', m @ move(-.0080, h - .0010, 0), tint=.8)
    for x, z, up, lean in ((.0120, .0040, .0170, 6), (.0195, -.0035, .0110, 9), (.0040, .0045, .0060, 2)):
        q = m @ move(x, h, z) @ turn('z', -lean)
        b.add(lathe([(-.010, 0), (-.010, .0040), (up, .0040), (up, 0)], 12, 'paint'), 'corktip', q @ Y)
        b.add(lathe([(up - .0004, 0), (up - .0004, .0034), (up + .0003, .0032), (up + .0003, 0)], 10, 'paint'), 'cigpaper', q @ Y)
    q = move(-.236, SHELF + .0002, -1.050) @ turn('y', -31)
    b.add(box(.0520, .0150, .0350, .0010), 'packred', q @ move(0, .0076, -.0175))
    b.add(box(.0510, .0112, .0362, .0004), 'striker', q @ move(0, .0076, -.0181), tint=.9)
    b.add(box(.0380, .0004, .0250, .0001), 'packcream', q @ move(0, .0154, -.0125))
    b.add(plate(rect(.0300, .0320), .0110, .0002, [rect(.0280, .0300)], closed=True), 'packcream', q @ frame((.0230, .0018, 0), (1, 0, 0), (0, 1, 0)))
    b.add(box(.0290, .0010, .0310, .0002, base=True), 'packcream', q @ move(.0230, .0024, 0))
    rng = np.random.default_rng(8)
    for k in range(9):
        z = -.0125 + k * .0031
        b.add(box(.0260, .0017, .0017, .0002, base=True), 'matchwood', q @ move(.0225, .0052 + .0014 * (k % 2), z) @ turn('y', rng.uniform(-3, 3)))
        b.add(lathe([(-.0022, 0), (-.0014, .0013), (0, .0017), (.0016, .0013), (.0022, 0)], 8, 'paint'), 'packred', q @ move(.0350, .0052 + .0014 * (k % 2), z))
    q = move(-.150, SHELF + .0012, -.800)                # a dead match
    b.add(box(.0380, .0017, .0017, .0002, base=True), 'matchwood', q @ turn('y', 57))
    b.add(lathe([(-.0080, 0), (-.0060, .0011), (0, .0013), (.0020, .0010), (.0024, 0)], 8, 'paint'), 'ashdark', q @ turn('y', 57) @ move(.0190, 0, 0))


def held():
    """What Milo's hands hold: the cigarette along +z from its cork end, the lighter head down in its own frame."""
    c, e = Body('cigarette', FINE, 232), Body('cigaretteEmber', FINE, 233)
    z = turn('y', -90)                                   # a lathe's axis on to +z
    r = .0044
    c.add(lathe([(.0006, 0), (.0004, .0034), (0, .0037), (.0002, r), (.0240, r), (.0240, 0)], 16, 'paint'), 'corktip', z)
    c.add(lathe([(-.0001, 0), (-.0001, .0034), (.0002, 0)], 12, 'paint'), 'cigpaper', z, tint=.8)
    for k in (.0212, .0226):
        c.add(torus(r - .0001, .0002, 16, 4, 'paint', centre=k), 'brass', z)
    c.add(lathe([(.0230, 0), (.0230, r * .985), (.0760, r * .985), (.0785, r * .93), (.0785, 0)], 16, 'paint'), 'cigpaper', z)
    c.add(lathe([(.0770, 0), (.0770, r * .97), (.0792, r * .95), (.0802, r * .86), (.0802, 0)], 16, 'paint'), 'ashdark', z)
    rng = np.random.default_rng(5)
    rough = lambda x, k: [(r * k * math.cos(a) * rng.uniform(.90, 1.04), r * k * math.sin(a) * rng.uniform(.90, 1.04), x) for a in np.linspace(0, math.tau, 12, endpoint=False)]
    e.add(loft([rough(.0796, .86), rough(.0808, .94), rough(.0822, .88), rough(.0834, .66), rough(.0840, .30)]), 'ash')

    body, lid, wheel_ = Body('lighterBody', FINE, 234), Body('lighterLid', FINE, 235), Body('lighterWheel', FINE, 236)
    # drawn on its flat side, y down to the flame: the shell within .034 x .045 x .014, where the fingers are fitted
    flat = move(0, -.0750, -.0400)
    shell_ = lambda w, h, d, r: [(z0, w - 2 * i, h - 2 * i, r) for z0, i in ((-d / 2, .0012), (-d / 2 + .0004, .0005), (-d / 2 + .0013, 0), (d / 2 - .0013, 0), (d / 2 - .0004, .0005), (d / 2, .0012))]
    stack(body, flat, shell_(.0340, .0450, .0140, .0022), 'lightersteel', 4, wear=.05)
    for s in (-1, 1):                                    # engraved: a double frame and the ship's mark
        q = flat if s > 0 else flat @ turn('y', 180)
        for i in (.0024, .0034):
            body.add(plate(rounded(.0340 - 2 * i, .0450 - 2 * i, .0016, 3), .00016, .00004, [rounded(.0340 - 2 * i - .0005, .0450 - 2 * i - .0005, .0014, 3)], closed=True), 'lighterdark', q @ move(0, 0, .0070))
        for k in range(3):
            body.add(plate([(-.0075 + k * .0020, -.0040 + k * .0036), (.0075 - k * .0020, -.0040 + k * .0036), (.0065 - k * .0020, -.0022 + k * .0036), (-.0065 + k * .0020, -.0022 + k * .0036)], .00016, .00004, closed=True), 'lighterdark', q @ turn('z', 180) @ move(0, 0, .0070))
    body.add(box(.0300, .0020, .0110, .0006, base=True), 'lighterdark', move(0, -.0980, -.0400))
    # the insert and its chimney: real holes in both walls
    body.add(plate(rounded(.0305, .0115, .0020, 3), .0040, .0006, closed=True), 'chrome', frame((0, -.0968, -.0400), (1, 0, 0), (0, -1, 0)))
    holes = [circle(.00135, 10, (-.0045 + i * .0045, -.0045 + j * .0045)) for i in range(3) for j in range(3)]
    for s in (-1, 1):
        body.add(plate(rounded(.0165, .0215, .0014, 3), .0007, .0002, holes, closed=True), 'chrome', move(.0012, -.1105, -.0400) @ (np.eye(4) if s > 0 else turn('y', 180)) @ move(0, 0, .0051))
        body.add(box(.0007, .0215, .0100, .0002, base=True), 'chrome', move(.0012 + s * .0080, -.1105, -.0400))
    body.add(box(.0140, .0170, .0070, .0006, base=True), 'black', move(.0012, -.1085, -.0400))
    body.add(tube([(.0020, -.1160, -.0400), (.0022, -.1215, -.0398), (.0017, -.1255, -.0401)], .0014, 8, 'paint'), 'ashdark')
    for s in (-1, 1):
        body.add(plate([(-.0165, -.1000), (-.0085, -.1000), (-.0095, -.1050), (-.0130, -.1066), (-.0160, -.1045)], .0008, .0002, closed=True), 'chrome', move(0, 0, -.0400 + s * .0044 - .0004))
    body.add(tube([(-.0138, -.0995, -.0400), (-.0162, -.1050, -.0400), (-.0150, -.1100, -.0400)], .0010, 6), 'steel')
    for z0 in (-.0445, -.0355):                          # knuckles of the hinge
        body.add(drum(.0032, .0013, .0003, 10, start=-.0016), 'chrome', move(.0168, -.0975, z0) @ turn('y', 90))
    # the wheel turns about x, round its own middle
    n, rings = 22, []
    for x in (-.0038, -.0030, .0030, .0038):
        rings.append([(x, (.0048 - (.0008 if k % 2 else 0) - (.0006 if abs(x) > .0035 else 0)) * math.cos(k * math.pi / n), (.0048 - (.0008 if k % 2 else 0) - (.0006 if abs(x) > .0035 else 0)) * math.sin(k * math.pi / n)) for k in range(2 * n)])
    wheel_.add(loft(rings, band='metal'), 'lighterdark')
    wheel_.add(drum(.0092, .0013, .0003, 10, start=-.0046), 'chrome')
    # the lid about its hinge: hollow, its mouth at y = 0
    cap_, inner = [(.0000, 0), (-.0150, 0), (-.0178, .0008), (-.0190, .0026)], .0008
    ring = lambda y, i: [(-.0170 + x, y, z1) for x, z1 in rounded(.0340 - 2 * i, .0150 - 2 * i, max(.0004, .0022 - i * .3), 4)]
    lid.add(loft([ring(-.0002, .0009), ring(-.0168, .0009), ring(-.0175, .0018)][::-1] + [ring(-.0002, .0009), ring(0, .0003), *[ring(y, i) for y, i in cap_[1:]]], band='metal'), 'lightersteel', wear=.05)
    lid.add(drum(.0050, .0013, .0003, 10, start=-.0025), 'chrome', move(-.0002, 0, 0) @ turn('y', 90))
    lid.add(box(.0050, .0100, .0014, .0004, base=True), 'steel', move(-.0060, -.0100, 0) @ turn('z', 14))
    return c, e, body, lid, wheel_


def bodies():
    b = Body('smokingPoint', FINE, 231)
    shelf(b)
    hood(b)
    sign(b)
    can(b)
    smokes(b)
    return [b, *held()]
