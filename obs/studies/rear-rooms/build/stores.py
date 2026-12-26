"""LEVEL 3: the store. One wide rack against the rear wall; the right side stays free for what the droid brings in."""
from common import *
from laundry import Split

RACK = move(0, 0, -5.130)                                # the rack's back; its shelves as in rear-room-furnishings.js
SHELVES = (.1935, .7035, 1.2135, 1.7235)


def ration(b, m, finish):
    """Transit crate with two ratchet straps; its printed label goes between them."""
    dress.crate(b, m, .770, .330, .560, finish, wear=.08)
    for x in (-.270, .270):
        loop = [(x, -.001, .283), (x, .352, .283), (x, .352, -.283), (x, -.001, -.283)]
        for p, q in zip(loop, loop[1:]):
            b.add(box(.034, float(np.linalg.norm(A(*q) - A(*p))) + .003, .003, .0008), 'ochre', m @ frame((A(*p) + A(*q)) / 2, (1, 0, 0), (0, p[1] + q[1] - .35, p[2] + q[2])), wear=.04, dirt=.06)
        b.add(box(.046, .070, .014, .004, base=True), 'steel', m @ move(x, .200, .289), wear=.15)
        b.add(drum(.050, .0055, .001, 9, start=-.025), 'iron', m @ move(x, .222, .298))


def canister(b, m, finish='teal'):
    """Five litres of cleaner: blow-moulded, a handle through its shoulder, a screw cap."""
    w, d = .182, .270
    ring = lambda y, k, r: [(x, y, z) for x, z in rounded(w * k, d * k, r, 4)]
    b.add(loft([ring(0, .90, .030), ring(.008, .97, .034), ring(.020, 1., .036), ring(.120, 1., .036), ring(.126, .975, .034), ring(.176, .975, .034), ring(.182, 1., .036), ring(.268, 1., .036), ring(.300, .93, .036), ring(.316, .74, .034)]), finish, m, wear=.05)
    b.add(tube([(0, .296, -.100), (0, .372, -.082), (0, .372, .020), (0, .306, .040)], .0145, 10, 'paint', radius=.030, steps=5), finish, m)
    b.add(lathe([(.300, 0), (.300, .029), (.330, .029), (.332, .033), (.366, .032), (.370, .027), (.370, 0)], 22, 'fins'), 'cream', m @ move(0, 0, .072) @ turn('z', 90))


def paperroll(b, m, r=.105, long=.30):
    """Lying along z, seen end on: wound layers, the core, a loose sheet."""
    prof = [(-long / 2, 0), (-long / 2, r * .28), (-long / 2 + .002, r)]
    b.add(lathe([(-long / 2, .030), (-long / 2, r - .002), (-long / 2 + .002, r), (long / 2 - .002, r), (long / 2, r - .002), (long / 2, .030)], 34, 'paint'), 'roll', m @ UP)
    for k in range(4):
        b.add(torus(.044 + k * .0150, .0009, 34, 4, 'paint'), 'roll', m @ move(0, 0, long / 2) @ UP, tint=.88 + .02 * (k % 3))
    b.add(lathe([(-long / 2, .029), (-long / 2, .031), (long / 2, .031), (long / 2, .029), (long / 2 - .16, .029), (long / 2 - .16, 0)], 20, 'paint'), 'kraft', m @ UP)


def fill(b):
    m = move(0, 0, -4.700)
    for y, finish in zip(SHELVES[:3], ('olive', 'olive', 'plastic')):
        ration(b, m @ move(-.480, y, .040), finish)
    # Top left: tins, two deep, nothing in front of them but a bar.
    for row, z in enumerate((.300, .130)):
        for i in range(4 if row == 0 else 4):
            x = -.800 + i * .212
            if row == 0:
                tin(b, m @ move(x, SHELVES[3], z - .180), .077, .280, 'steel' if i % 2 else 'shell')
            else:
                tin(b, m @ move(x, SHELVES[3], z - .200), .070, .240, 'shell')
    b.add(tube([(-.985, SHELVES[3] + .150, .385), (.020, SHELVES[3] + .150, .385)], .0070, 9, caps=False), 'chrome', m)
    # Right, from the foot: cleaner, linen, paper, boxes.
    for i, finish in enumerate(('teal', 'teal', 'signal')):
        canister(b, m @ move(.250 + i * .240, SHELVES[0], .040), finish)
    for x, z, items in ((.300, .120, (('towelsage', .062), ('whitecloth', .050), ('towelsage', .060), ('whitecloth', .052), ('towelsand', .060))), (.700, .110, (('whitecloth', .046), ('navycloth', .058), ('towelrust', .060), ('whitecloth', .050)))):
        y = SHELVES[1]
        for k, (finish, t) in enumerate(items):
            folded(b, m @ move(x, y, z) @ turn('y', (k * 53 + 7) % 7 - 3), .345, .420, t, finish, 3, seed=20 + k + int(x * 10))
            y += t + .001
    r, pitch = .105, .236
    rise = math.sqrt((2 * r) ** 2 - (pitch / 2) ** 2)
    for row in range(2):
        for col in range(3 - row):
            paperroll(b, m @ move(.268 + col * pitch + row * pitch / 2, SHELVES[2] + r + row * rise, .100) @ turn('z', col * 40 + row * 25), r)
    for i in range(2):
        q = m @ move(.300 + i * .400, SHELVES[3], .040)
        w, h, d = .340, .350, .520
        b.add(box(w, h, d, .004), 'kraft', q @ move(0, h / 2, -d / 2), wear=.02)
        b.add(box(.050, .0010, d + .002, .0003, base=True), 'oat', q @ move(0, h + .0003, 0))
        b.add(box(.050, .090, .0010, .0003), 'oat', q @ move(0, h - .090, d / 2))


def walls(b):
    """Left: the stock list on its board, an apron, a hand scoop. Right, over the droid's stack: a net rolled up."""
    q = wall(1) @ move(2.640, 1.560, 0)
    b.add(plate(rect(.330, .440, .012), .010, .003, closed=True), 'wood', q, wear=.06)
    b.add(box(.292, .380, .0016, .0004), 'paper', q @ move(0, -.016, .0098))
    b.add(box(.120, .030, .016, .004), 'chrome', q @ move(0, .194, .010))
    b.add(tube([(.150, .190, .012), (.166, .03, .018), (.158, -.110, .015)], .0013, 4, radius=.1, caps=False), 'oat', q)
    b.add(drum(.120, .0042, .001, 7, 'paint'), 'ochre', q @ move(.158, -.105, .015) @ turn('z', -86))
    h = wall(1) @ move(3.110, 1.660, 0)
    dress.hooks(b, h, 2, .180)
    f = lambda u, v: (h @ np.r_[-.090 + (u - .5) * (.13 + .25 * min(1, v * 2.4)), -.020 - .74 * v, .050 + .016 * math.sin(u * 15 + v * 2) * (.3 + v) + .010 * math.sin(u * 6), 1])[:3]
    shop.cloth(b, f, 18, 14, 'denimcloth', .005)
    b.add(tube([(.090, .040, .080), (.090, -.110, .060), (.090, -.190, .052)], .0070, 8, 'paint'), 'wood', h)
    b.add(loft([[(.090 + .052 * k * math.cos(a), y, .052 + .020 * k * math.sin(a)) for a in np.linspace(0, math.pi, 9)] for y, k in ((-.190, .5), (-.230, 1.), (-.330, 1.05), (-.345, .9))]), 'tray', h)
    n = wall(-1) @ move(-3.700, 1.960, 0)
    for s in (-1, 1):
        b.add(plate([(-.014, 0), (.014, 0), (.014, .150), (.006, .162), (-.006, .162), (-.014, .150)], .010, .003, closed=True), 'girder', n @ move(s * .300, -.060, .0) @ frame((0, 0, 0), (0, 1, 0), (s, 0, 0)), wear=.2)
    b.add(rope([(x, -.030 + .004 * math.sin(x * 22), .085 + .004 * math.cos(x * 17)) for x in np.linspace(-.42, .42, 30)], .058, 12, 'wrap'), 'khaki', n, dirt=.05)
    for x in (-.22, .22):
        b.add(torus(.061, .007, 20, 6, 'paint'), 'signal', n @ move(x, -.030, .085))


def bodies(work):
    b, f, soft_ = (Body(n, FINE, 150 + k) for k, n in enumerate(('rearRoom3', 'rearRoom3Fit', 'rearRoom3Cloth')))
    room(b, 'wall', 'dado')
    both = Split(f, soft_)
    w, d = 2.040, .835
    m = RACK @ move(0, FLOOR, 0)
    rack(both, m, w, 2.127, d, [y - FLOOR for y in SHELVES], lip=.060)
    b_ = both
    for h0, h1 in zip((SHELVES[0], SHELVES[1], SHELVES[2], SHELVES[3]), (SHELVES[1], SHELVES[2], SHELVES[3], 2.200)):
        b_.add(box(.030, h1 - h0 - .012, d - .05, .003), 'rackpaint', RACK @ move(.045, h0, .012 + 0), wear=.12)
    for k, y in enumerate(SHELVES):                       # card holders on the lips
        for x in (-.480, .530):
            card(both, RACK @ move(x, y - .008, d - .0015), .110, .040)
    fill(both)
    walls(both)
    return [b, f, soft_], {}
