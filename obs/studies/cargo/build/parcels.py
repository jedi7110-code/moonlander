"""What the supply ship brings: a tank of drinking water and the padded packs of rations (two of them on one another).

Metres round the middle of the foot, y up, the front at +z. Outer measures as in src/obs/ship.js: the droid's hands take the
water at x = +-.265 and the packs at +-.305, and the three deliveries stand on one another in the stores .65 m apart.
"""
from stack import *
import webbing

shop.kit.FINISH.update(watertank=(0x2c584f, 0, .46, 0, .04), watertankdeep=(0x24493f, 0, .50, 0, .05), capblue=(0x23464f, 0, .42, 0, .03), sightstrip=(0x9fb5ac, 0, .30, 0, .02), sealred=(0x9c3a2a, 0, .52, 0, .04),
                       packcloth=(0x4f5540, 0, .95, 0, .02), packtrim=(0x33382b, 0, .95, 0, .02), packstrap=(0x2a2c25, 0, .95, 0, .02))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
UPRIGHT = frame((0, 0, 0), (1, 0, 0), (0, 1, 0))         # a moulding's own z upwards


def water():
    """Blown from one piece: ribs against the pressure, a waist for each band, a well on top for cap and grip."""
    b = Body('deliveryWater', FINE, 230)
    W, D, r = .530, .400, .056
    s = lambda y, by, c=0.: (y, W - 2 * by, D - 2 * by, r - by * .5 + c)
    rows = [s(.000, .042), s(.003, .030), s(.012, .016), s(.028, .006), s(.050, .001)]
    for y in (.105, .205, .405, .505):                   # ribs running round
        rows += [s(y - .030, .000), s(y - .016, .0010), s(y - .008, .0065), s(y + .008, .0065), s(y + .016, .0010), s(y + .030, .000)]
    rows += [s(.552, .001), s(.572, .006), s(.587, .017), s(.594, .031), s(.5955, .050)]
    stack(b, UPRIGHT, rows, 'watertank', 7, dirt=.03)
    # The label's field, raised a little out of the ribs on both broad faces.
    for q in (move(0, .300, D / 2), frame((0, .300, -D / 2), (-1, 0, 0), (0, 0, -1))):
        stack(b, q, [(-.012, .398, .236, .022), (-.0008, .394, .232, .021), (.0016, .386, .224, .018)], 'watertank', 5, tint=1.03)
    stack(b, move(0, .305, D / 2), [(.0010, .352, .186, .010), (.0034, .350, .184, .010), (.0042, .344, .178, .008)], 'casedark', 3)
    # A strip one can see the level through, with marks every ten litres.
    q = move(.2085, .300, D / 2 - .0002)
    stack(b, q, [(-.010, .017, .330, .008), (.0012, .016, .328, .008), (.0022, .011, .322, .005)], 'sightstrip', 4)
    for k in range(11):
        b.add(box(.0105 if k % 5 else .0165, .0021, .0010, .0003), 'casedark', move(.1915 - (.003 if k % 5 == 0 else 0), .150 + k * .030, D / 2 + (.0014 if .19 < .150 + k * .030 < .41 else -.0002)))
    # Moulded grips in the ends.
    for t in (-1, 1):
        e = side(t * W / 2, .300, 0, t)
        b.add(plate(rounded(.190, .094, .026, 5), .0040, .0018, [rounded(.156, .060, .018, 5)], closed=True), 'watertank', e @ move(0, 0, -.0030), tint=1.05)
        b.add(plate(rounded(.160, .064, .019, 5), .0016, .0004, closed=True), 'watertankdeep', e @ move(0, 0, -.0026), tint=.55)
    # Two steel bands with their crimped seals.
    for x in (-.148, .148):
        out = [(x, y, z) for y, z in ((.030, .1962), (.050, .2004), (.075, .2008), (.300, .2030), (.540, .2008), (.556, .1994), (.574, .1946), (.5890, .1826), (.5962, .1690), (.5975, .1450))]
        path = out + [(x, .5975, 0.)] + [(a, y, -z) for a, y, z in out[::-1]]
        path = [(x, -.0002, .120), (x, .0004, .164), (x, .011, .1862)] + path + [(x, .011, -.1862), (x, .0004, -.164), (x, -.0002, -.120)]
        p = np.array(path, float)
        way = np.gradient(p, axis=0)
        face = np.cross(np.broadcast_to(A(1., 0, 0), way.shape), way)
        face *= np.sign((face * (p - (x, .300, 0))).sum(1))[:, None]
        webbing.band(b, p, face, .019, 'grommet', thick=.0014, clear=None)
        b.add(box(.026, .034, .0030, .0010), 'grommet', move(x, .528, .2005) @ turn('x', 3))
        for k in (-1, 1):
            b.add(box(.027, .0022, .0036, .0006), 'casedark', move(x, .528 + k * .008, .2006) @ turn('x', 3))
    # On top: the filler with its screw cap and seal, a vent, the folding bow.
    c = move(.165, .5940, .075) @ turn('z', 90)
    b.add(lathe([(-.004, .050), (.004, .050), (.007, .046), (.010, .046), (.010, .030)], 26, 'paint'), 'watertank', c)
    grip = [(r_ * math.cos(a), r_ * math.sin(a)) for k in range(18) for r_, a in ((.0415, k * math.tau / 18), (.0385, (k + .5) * math.tau / 18))]
    b.add(plate(grip, .026, .003, closed=True), 'capblue', move(.165, .6030, .075) @ turn('x', -90))
    b.add(plate(circle(.031, 22), .0022, .0010, closed=True), 'capblue', move(.165, .6288, .075) @ turn('x', -90), tint=1.15)
    b.add(rope([(.165 + .0465 * math.cos(a), .6125 + .0040 * math.sin(3 * a), .075 + .0465 * math.sin(a)) for a in np.linspace(0, math.tau, 25)], .0014, 5), 'sealred')
    b.add(plate(rounded(.016, .026, .003, 2), .0020, .0006, closed=True), 'sealred', move(.165, .6050, .1225))
    v = move(-.185, .5940, .085) @ turn('z', 90)
    b.add(lathe([(-.004, .020), (.006, .020), (.008, .016), (.020, .016), (.023, .012), (.023, 0)], 18, 'paint'), 'capblue', v)
    for x in (-.088, .088):
        b.add(box(.030, .026, .040, .005, base=True), 'capblue', move(x, .604, 0))
    b.add(tube([(-.088, .612, 0), (-.088, .634, 0), (.088, .634, 0), (.088, .612, 0)], .0078, 10, 'paint', radius=.018, steps=4), 'capblue')
    b.add(lathe([(-.058, .0085), (-.056, .0108), (.056, .0108), (.058, .0085)], 12, 'paint'), 'rubber', move(0, .634, 0), tint=1.4)
    return b


# -------------------------------------------------------------------- rations
PACK = (.606, .270, .428)


def pack_side(h, a, seed, pull):
    """Where the cloth of a pack lies: h 0..1 from its foot, a round it (0 at the middle of the front)."""
    w, tall, d = PACK
    full = math.sin(math.pi * np.clip(h, 0, 1)) ** .34   # stuffed: straight up its sides, drawn in at the seams
    hx, hz, p = w / 2 * (.955 + .045 * full), d / 2 * (.945 + .055 * full), 7.5 - 2.5 * (1 - full)
    s, c = math.sin(a), math.cos(a)
    k = (abs(s) ** p + abs(c) ** p) ** (-1 / p)
    x, z = hx * k * s, hz * k * c
    wave = .0016 * math.sin(a * 11 + seed + 3 * h) * math.sin(h * 7 + seed) + .0011 * math.sin(a * 23 + 2 * seed) * math.sin(h * 13 + 1)
    seam = .0030 * abs(math.sin(a * 17 + seed)) * (max(0, 1 - h / .16) + max(0, 1 - (1 - h) / .16))   # gathered by the stitching
    n = max(abs(x) / hx, abs(z) / hz)
    drawn = sum(.0042 * math.exp(-((x - q) / .026) ** 2) for q in pull) * (abs(z) / hz > .9)       # the straps cut in
    m = 1 - (abs(wave) + seam + drawn) / .25 * n
    return A(x * m, h * tall, z * m)


def rations(which):
    """One pack: quilted cloth over cartons, piped seams, a zip under a flap, two straps with buckles."""
    hard, soft_, y0, seed = which
    straps = (-.196, .196)
    w, tall, d = PACK
    turns = 72
    rows = [0., .015, .05, .11, .20, .32, .45, .58, .70, .80, .89, .95, .985, 1.]
    ring = lambda h: [A(0, y0, 0) + pack_side(h, i * math.tau / turns, seed, straps) for i in range(turns)]
    rings = [ring(h) for h in rows]
    mid = lambda r_, k, y: [A(p[0] * k, y, p[2] * k) for p in r_]
    crown = [mid(rings[-1], .985, y0 + tall + .0012), mid(rings[-1], .90, y0 + tall + .0030), mid(rings[-1], .60, y0 + tall + .0042), mid(rings[-1], .25, y0 + tall + .0036)]
    soft_.add(loft([mid(rings[0], .92, y0 + .0006), *rings, *crown]), 'packcloth')
    for h in (.012, .988):                               # piping round both seams
        r_ = ring(h)
        r_ = [p + A(p[0], 0, p[2]) * .0055 for p in r_]
        soft_.add(rope([*r_, r_[0], r_[1]], .0040, 6), 'packtrim')
    # Zip along the front, half under its flap, and a puller on a loop.
    x = np.linspace(-.255, .255, 23)
    def at(px, h, out):
        """On the front at px across."""
        lo, hi = -.9, .9
        for _ in range(30):
            q = (lo + hi) / 2
            lo, hi = (q, hi) if pack_side(h, q, seed, straps)[0] < px else (lo, q)
        return A(0, y0, out) + pack_side(h, lo, seed, straps)
    p = np.array([at(q, .855, .0012) for q in x])
    webbing.band(soft_, p, np.broadcast_to(A(0, 0, 1.), p.shape), .017, 'packtrim', thick=.0022, clear=None)
    p = np.array([at(q, .905, .0030) for q in x])
    webbing.band(soft_, p, np.broadcast_to(A(0, -.12, 1.), p.shape), .020, 'packcloth', thick=.0020, clear=None, tint=1.08)
    z = at(-.235, .800, .0012)
    hard.add(box(.0070, .022, .0024, .0008), 'grommet', move(*z))
    # Straps round it, the loose ends through their keepers.
    for sx in straps:
        front = [at(sx, h, .0016) for h in (.02, .10, .22, .36, .50, .64, .78, .90, .985)]
        zf = front[0][2]
        way = [A(sx, y0 - .0002, zf - .050), *front, A(sx, y0 + tall + .0040, zf - .014), A(sx, y0 + tall + .0058, zf - .050), A(sx, y0 + tall + .0062, 0)]
        back = [A(q[0], q[1], -q[2]) for q in way[:-1]][::-1]
        p = np.array(way + back)
        g = np.gradient(p, axis=0)
        face = np.cross(np.broadcast_to(A(1., 0, 0), g.shape), g)
        face *= np.sign((face * (p - (sx, y0 + tall / 2, 0))).sum(1))[:, None]
        webbing.band(soft_, p, face, .036, 'packstrap', thick=.0024, clear=None)
        c = at(sx, .50, .0046)
        m = move(*c)
        stack(hard, m, [(-.0025, .048, .058, .008), (.0050, .048, .058, .008), (.0085, .041, .051, .006)], 'buckleblack', 4)
        for k in (-1, 1):
            hard.add(box(.0070, .030, .0060, .0020), 'buckleblack', m @ move(k * .0262, 0, .0014))
        hard.add(plate(rounded(.022, .020, .005, 3), .0016, .0006, closed=True), 'latch', m @ move(0, .002, .0080), tint=1.5)
        t = np.linspace(0, 1, 7)
        tail = np.array([c + A(.002 * math.sin(3 * q), -.029 - .060 * q, .0014 + .004 * q * q) for q in t])
        webbing.band(soft_, tail, np.broadcast_to(A(0, .05, 1.), tail.shape), .034, 'packstrap', thick=.0022, clear=None, tint=1.10)
    # A clear pocket for the label, bound with tape.
    c = at(0, .44, 0)
    lift = c[2] - .0010
    stack(hard, move(0, c[1], lift), [(-.004, .244, .128, .008), (.0028, .242, .126, .008), (.0034, .238, .122, .007)], 'casedark', 3)
    return lift + .0034


def bodies():
    hard, cloth_ = Body('deliveryRations', FINE, 231), Body('deliveryRationsCloth', FINE, 232)
    fronts = [rations((hard, cloth_, y0, seed)) for y0, seed in ((.0010, 1.3), (.2828, 4.1))]
    print('label pockets of the packs end at z', [round(float(v), 4) for v in fronts])
    return [water(), hard, cloth_]
