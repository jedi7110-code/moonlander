"""Where the three pressure suits are stowed: one padded berth each, closed in by a cast front with eight-sided openings.

Metres. x from the middle suit (9.05 in the cabin), y up from the deck, z the cabin's own. The suits themselves are
public/assets/obs/eva/gear.bin and stand where src/obs/eva.js hangs them: soles .35 above the deck, their hook over the
rail. Every pad, claw and boot mat here is laid against the measured outline of that suit; tests/obs-suit-rack.test.js
keeps the two apart.
"""
import json
from slidedoor import *
from armour import fillet
from kit import _area, bend
shop.kit.FINISH.update(berthpad=(0x3a3c33, 0, .66, 0, .04), berthseam=(0x24261f, 0, .74, 0, .03), webbing=(0x6d6a55, 0, .92, 0, .08), mat=(0x222423, 0, .88, 0, .22))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

PITCH, STALLS = 1.20, (-1.20, 0., 1.20)
X0, X1 = -1.731, 1.850                                   # the airlock's door case on the left, the rifle rack on the right
SOLE = .350
OPEN, MIDY = (1.030, 1.955, .130), 1.3225                 # a berth's opening: .345 to 2.300 above the deck
FRONT, SKIN = -.360, .070                                 # the cast front's outer face and its thickness
HALF, REAR, BACK = .530, -1.165, .330                     # inside of a berth: side walls, rear wall, half of the rear wall's width
TOP = 2.315                                               # under the hood; cables of the ceiling sag to 2.34 behind it
RAIL = (2.62, -1.04, .046)
WALLZ = -1.605
STAND = turn('x', -90)                                    # an outline given as (x, -z) stands up along y

flip = lambda q: q if _area(q) > 0 else q[::-1]
plan = lambda points: flip([(x, -z) for x, z in points])


def niche(by=0.):
    """The berth's inside from its left front edge round the back to the right, `by` further in."""
    h, r, b = HALF - by, REAR + by, BACK - by * .45
    return [(-h, FRONT - SKIN + .004), (-h, -.930 + by * .4), (-b, r), (b, r), (h, -.930 + by * .4), (h, FRONT - SKIN + .004)]


def berth(b, cx):
    at = lambda x=0, y=0, z=0: move(cx + x, y, z)
    inner, t = niche(), .022
    outer = [(-HALF - t, FRONT - SKIN + .004), (-HALF - t, -.940), (-BACK - t * .6, REAR - t), (BACK + t * .6, REAR - t), (HALF + t, -.940), (HALF + t, FRONT - SKIN + .004)]
    b.add(plate(plan(inner + outer[::-1]), TOP - .002, .002, closed=True), 'leafdark', at() @ STAND, dirt=.06)
    quilt(b, cx)
    plinth(b, cx)
    dock(b, cx)
    waist(b, cx)
    shoulders(b, cx)
    umbilical(b, cx)
    # Guides and the last slat of the shutter that rolls up into the hood.
    for s in (-1, 1):
        b.add(plate(flip([(0, 0), (s * .018, 0), (s * .018, .034), (s * .014, .034), (s * .014, .005), (0, .005)]), 1.93, .001, closed=True), 'steel', at(s * .5115, .362, -.4360) @ STAND, wear=.10)
    for k, (y, z) in enumerate(((2.292, -.4500), (2.332, -.4515))):
        b.add(box(1.0535, .038, .011, .0035, base=True), 'stainless', at(0, y, z), wear=.10)
    b.add(box(.996, .010, .018, .003, base=True), 'rubber', at(0, 2.2700, -.4535))
    for s in (-1, 1):
        b.add(tube([(cx + s * .30 - .055, 2.288, -.447), (cx + s * .30 - .055, 2.288, -.414), (cx + s * .30 + .055, 2.288, -.414), (cx + s * .30 + .055, 2.288, -.447)], .0065, 8, 'paint', radius=.012, steps=3, caps=False), 'rail', wear=.16)


def quilt(b, cx):
    """Channel-stitched cushions round the berth, so that a suit swinging in a manoeuvre touches nothing hard."""
    line = [np.array(p) for p in niche(.0015)]
    line[0], line[-1] = line[0] + [0, -.030], line[-1] + [0, -.030]
    path, n = [], len(line)
    for i, p in enumerate(line):                          # rounded corners
        if i in (0, n - 1):
            path.append(p)
            continue
        a, c = unit2(line[i - 1] - p), unit2(line[i + 1] - p)
        path += [(1 - u) ** 2 * (p + a * .07) + 2 * u * (1 - u) * p + u * u * (p + c * .07) for u in (0, .33, .67, 1)]
    normal = []
    for i, p in enumerate(path):
        d = unit2(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        normal.append(np.array([-d[1], d[0]]))
    normal = [q if q @ (np.array([0, -.75]) - p) > 0 else -q for p, q in zip(path, normal)]
    y0, y1, rows = .600, 2.262, 15
    step = (y1 - y0) / rows
    for k in range(rows):
        y, h = y0 + (k + .5) * step, step / 2 - .0012
        fat = .0235 + .0015 * math.sin(k * 2.3 + cx * 3)
        rings = []
        for i, (p, q) in enumerate(zip(path, normal)):
            f = fat * (.55 if i in (0, len(path) - 1) else 1)
            rings.append([(cx + p[0] + q[0] * d, y + e, p[1] + q[1] * d) for d, e in ((-.002, -h), (f * .55, -h * .93), (f * .92, -h * .55), (f, 0), (f * .92, h * .55), (f * .55, h * .93), (-.002, h))])
        b.add(loft(rings), 'berthpad', tint=.95 + .10 * ((k * 7 + round(cx)) % 3) / 2)
    # Bound edges above and below, screwed down.
    for y in (y0 - .012, y1 + .012):
        b.add(loft([[(cx + p[0] + q[0] * d, y + e, p[1] + q[1] * d) for d, e in ((-.002, -.012), (.009, -.012), (.011, 0), (.009, .012), (-.002, .012))] for p, q in zip(path, normal)]), 'steel', wear=.08)


unit2 = lambda v: v / np.linalg.norm(v)


def plinth(b, cx):
    """The suit stands: a block with a mat and a kerb for each boot, and a bar that closes over the insteps."""
    at = lambda x=0, y=0, z=0: move(cx + x, y, z)
    foot = [(-HALF + .001, FRONT - SKIN - .001), (-HALF + .001, -.930), (-BACK + .001, REAR + .001), (BACK - .001, REAR + .001), (HALF - .001, -.930), (HALF - .001, FRONT - SKIN - .001)]
    b.add(plate(plan(foot), .034, .003, closed=True), 'dusty', at(0, .300, 0) @ STAND, wear=.10, dirt=.10)
    for s in (-1, 1):
        x = s * .201
        toe = [(-.079, -.140), (.079, -.140), (.083, .080), (.060, .150), (.020, .172), (-.020, .172), (-.060, .150), (-.083, .080)]
        q = at(x, .3335, -.7065) @ turn('y', s * 5)
        b.add(plate(flip([(u, -v) for u, v in toe]), SOLE - .3335 - .0008, .002, closed=True), 'mat', q @ STAND)
        # Kerb round heel and sides, open to the front: a boot is backed in.
        kerb = [(.103, .040), (.103, -.110), (.078, -.168), (-.078, -.168), (-.103, -.110), (-.103, .040)]
        path = fillet(kerb + [(-.1032, .042)], .03, 3)[:-1]
        b.add(loft([[(u * k, y, v * k) for k, y in ((1.0, -.002), (1.0, .050), (1.035, .056), (1.09, .052), (1.10, -.002))] for u, v in path]), 'olivedark', q, wear=.14)
        # Instep bar: two posts and a padded roller that locks down.
        for e in (-1, 1):
            b.add(tube([(e * .112, -.002, .085), (e * .112, .118, .085), (e * .112, .148, .074)], .0085, 8, 'metal', radius=.03, steps=3), 'steel', q, wear=.06)
            b.add(lathe([(0, 0), (0, .017), (.006, .017), (.010, .011), (.010, 0)], 10), 'steel', q @ move(e * .112, -.001, .085) @ turn('z', 90))
            b.add(box(.018, .040, .034, .005), 'rail', q @ move(e * .112, .148, .061), wear=.18)
        b.add(drum(.206, .0125, .003, 12, start=-.103), 'rubber', q @ move(0, .148, .078))
    b.add(plate(rect(.105, .150, .014), .012, .003, closed=True), 'bezel', at(0, .3335, -.690) @ STAND, wear=.08)
    b.add(tube([(cx - .030, .345, -.690), (cx - .030, .372, -.690), (cx + .030, .372, -.690), (cx + .030, .345, -.690)], .0060, 8, 'paint', radius=.012, steps=3, caps=False), 'rail', wear=.2)


def dock(b, cx):
    """The life-support pack backs into this frame: buffers behind, a cheek on either side, the recharge line below."""
    at = lambda x=0, y=0, z=0: move(cx + x, y, z)
    b.add(plate(rect(.460, .560, .040), .046, .006, closed=True), 'olive', at(0, 1.790, REAR + .002), wear=.12)
    screws(b, at(0, 1.790, REAR + .047), corners(.46, .56, .030), .008)
    for y in (1.640, 1.920):
        stack(b, at(0, y, REAR + .046), [(0, .240, .070, .012), (.076, .240, .070, .012), (.088, .222, .052, .010)], 'rubber')
    for s in (-1, 1):
        b.add(plate(flip([(s * .176, -REAR - .040), (s * .176, .925), (s * .186, .905), (s * .214, .925), (s * .224, -REAR - .040)]), .330, .004, closed=True), 'casting', at(0, 1.640, 0) @ STAND, wear=.04)
        b.add(box(.007, .270, .080, .003), 'rubber', at(s * .1735, 1.805, -.985))
        for y in (1.690, 1.900):
            b.add(nut(.010, .008), 'steel', at(s * .222, y, -1.020) @ turn('y', 90 * s))
    b.add(tube([(cx - .14, 1.520, REAR + .020), (cx - .14, 1.480, -1.090), (cx - .06, 1.470, -1.085)], .012, 9, 'paint', radius=.03, steps=4), 'rubber')


def waist(b, cx):
    """Two sprung claws round the waist ring, tied across the front by a strap."""
    y = 1.335
    for s in (-1, 1):
        b.add(box(.070, .110, .102, .008), 'olive', move(cx + s * .290, y, REAR + .003), wear=.12)
        b.add(drum(.128, .016, .003, 12, start=-.064), 'steel', move(cx + s * .272, y, -1.085) @ turn('z', 90), wear=.05)
        path = [np.array(q) for q in fillet([(.272, -1.085), (.262, -.930), (.204, -.850), (.201, -.705), (.176, -.640), (.110, -.6105), (.1099, -.6104)], .06, 4)][:-1]
        rings = []
        for i, p in enumerate(path):
            d = unit2(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
            n = np.array([-d[1], d[0]])
            n = n if n @ (p - np.array([0, -.75])) > 0 else -n
            e = .027 if i < len(path) - 1 else .021
            rings.append([(cx + s * (p[0] + n[0] * o), y + v, p[1] + n[1] * o) for o, v in ((0, -e), (.008, -e), (.0135, -e + .006), (.0135, e - .006), (.008, e), (0, e))])
        b.add(loft(rings), 'rail', wear=.12)
        for f in (.46, .72):                             # rubber where it bears on the suit
            i = round(f * (len(path) - 1))
            d = unit2(path[i + 1] - path[i - 1])
            n = np.array([-d[1], d[0]])
            n = n if n @ (path[i] - np.array([0, -.75])) > 0 else -n
            m = frame((cx + s * path[i][0], y, path[i][1]), (s * d[0], 0, d[1]), (-s * n[0], 0, -n[1]))
            b.add(box(.060, .042, .010, .004), 'rubber', m)
        b.add(box(.030, .058, .012, .004), 'steel', move(cx + s * .118, y, -.6015) @ turn('y', s * 16), wear=.06)
    b.add(loft([[(cx + x, y - .019, z), (cx + x, y - .019, z + .003), (cx + x, y + .019, z + .003), (cx + x, y + .019, z)] for x, z in ((-.112, -.5945), (-.06, -.5890), (0, -.5870), (.06, -.5890), (.112, -.5945))]), 'webbing')
    b.add(box(.058, .050, .012, .004), 'steel', move(cx + .020, y, -.5845), wear=.08)
    b.add(box(.030, .026, .006, .002), 'signal', move(cx + .020, y, -.5730), wear=.10)


def shoulders(b, cx):
    """Arms that swing down over the shoulders and lock."""
    for s in (-1, 1):
        x = cx + s * .231
        b.add(box(.060, .090, .088, .008), 'olive', move(x, 2.110, REAR + .003), wear=.12)
        b.add(drum(.076, .014, .003, 12, start=-.038), 'steel', move(x, 2.120, -1.085))
        b.add(tube([(x, 2.120, -1.085), (x, 2.150, -.960), (x, 2.115, -.815), (x - s * .005, 1.906, -.788)], .0135, 10, 'paint', radius=.07, steps=5), 'rail', wear=.14)
        m = move(x - s * .006, 1.885, -.785) @ turn('z', -s * 26)
        stack(b, m @ turn('x', -90) @ move(0, 0, -.012), [(0, .088, .140, .020), (.022, .092, .144, .022), (.040, .078, .130, .020)], 'rubber')
        b.add(plate(rect(.070, .118, .016), .008, .002, closed=True), 'steel', m @ turn('x', -90) @ move(0, 0, .027), wear=.08)
        b.add(lathe([(0, 0), (0, .020), (.018, .016), (.018, 0)], 12), 'steel', move(x - s * .005, 1.910, -.788) @ turn('z', 90), wear=.06)


def umbilical(b, cx):
    """Air and charge while the suit is stowed: from a panel in the side wall to the lowest socket on the chest."""
    side = move(cx + HALF - .004, 1.905, -.560) @ turn('y', -90)
    b.add(plate(rect(.120, .200, .016), .030, .004, closed=True), 'bezel', side, wear=.05)
    screws(b, side @ move(0, 0, .030), corners(.12, .20, .013), .0055)
    b.add(lathe([(0, 0), (0, .034), (.010, .034), (.013, .028), (.034, .028), (.038, .023), (.038, 0)], 18), 'steel', side @ move(0, -.030, .029) @ UP)
    b.add(torus(.026, .005, 20, 6), 'signal', side @ move(0, .052, .033))
    at = np.array([cx + HALF - .066, 1.875, -.560])
    line = np.array(bend([at, at + [-.050, -.010, .012], (cx + .335, 1.690, -.505), (cx + .235, 1.535, -.488), (cx + .095, 1.545, -.496), (cx + .012, 1.632, -.520), (cx, 1.650, -.556)], .13, 7))
    b.add(rope(line, .0150, 10), 'rubber')
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    for u in np.arange(.030, run[-1] - .030, .0105):      # corrugations
        p = np.array([np.interp(u, run, line[:, k]) for k in range(3)])
        q = np.array([np.interp(u + .004, run, line[:, k]) for k in range(3)])
        b.add(torus(.0152, .0030, 10, 4), 'rubber', frame(p, *axes(q - p)))
    plug = move(cx, 1.650, -.5885)
    b.add(lathe([(0, 0), (0, .026), (.010, .026), (.012, .021), (.030, .021), (.033, .017), (.046, .017), (.046, 0)], 18), 'steel', plug @ UP, wear=.06)
    b.add(torus(.0215, .0032, 20, 6), 'rail', plug @ move(0, 0, .020))


def axes(t):
    """x and z of a frame whose z runs along t."""
    t = t / np.linalg.norm(t)
    side = np.cross(t, (0, 0, 1) if abs(t[2]) < .9 else (0, 1, 0))
    return side / np.linalg.norm(side), t


def face(b):
    """One casting across all three: openings, raised lips, bolts, and on each mullion what belongs to its berth."""
    holes = [octagon(*grown(OPEN, .004), (cx, MIDY)) for cx in STALLS]
    b.add(plate(rect(X1 - X0, TOP - .003, .004, ((X0 + X1) / 2, (TOP + .003) / 2)), SKIN, .005, holes, closed=True), 'cab', move(0, 0, FRONT - SKIN), wear=.04, dirt=.05)
    for cx in STALLS:
        ring(b, move(0, 0, 0), OPEN, 0, .030, FRONT - SKIN - .006, FRONT + .022, 'casting', .009, at=(cx, MIDY), wear=.03, dirt=.05)
        ring(b, move(0, 0, 0), OPEN, -.007, .006, FRONT - .030, FRONT - .006, 'rubber', .004, at=(cx, MIDY))
        for y in (.55, .95, 1.35, 1.75, 2.12):
            for s in (-1, 1):
                b.add(nut(.0075, .006), 'steel', move(cx + s * .5300, y, FRONT + .0215) @ turn('z', y * 900 + s * 20))
        # Below the opening: louvres that air the boots, behind the step.
        shell.louvre(b, move(cx, .245, FRONT), .62, .072, 3)
    for k, x in enumerate((-.600, .600, 1.788)):
        mullion(b, x, k)


def mullion(b, x, k):
    m = move(x, 0, FRONT)
    b.add(plate(rect(.092, .470, .014), .020, .004, closed=True), 'bezel', m @ move(0, 1.585, -.001), wear=.06)
    screws(b, m @ move(0, 1.585, .019), corners(.092, .47, .012), .0045)
    gauge(b, m @ move(0, 1.745, .018), .036)
    for y in (1.655, 1.610):                             # lamp seats: src/obs/eva.js puts the lamps in
        b.add(lathe([(0, .0085), (0, .015), (.007, .015), (.010, .012), (.010, .0085)], 14), 'steel', m @ move(-.022, y, .018) @ UP)
    b.add(plate(rect(.060, .012, .002), .004, .001, closed=True), 'black', m @ move(0, 1.565, .018))
    # Release lever in its quadrant.
    b.add(lathe([(0, 0), (0, .022), (.008, .022), (.012, .015), (.012, 0)], 14), 'steel', m @ move(0, 1.470, .018) @ UP)
    b.add(loft([[(-w, y, z), (w, y, z), (w, y, z + .008), (-w, y, z + .008)] for y, w, z in ((1.462, .010, .026), (1.500, .009, .034), (1.548, .008, .046))]), 'steel', m, wear=.05)
    b.add(lathe([(-.026, 0), (-.026, .010), (-.020, .0135), (.020, .0135), (.026, .010), (.026, 0)], 12, 'paint'), 'signal', m @ move(0, 1.552, .051), wear=.08)
    # Conduit up into the hood.
    for dx, r in ((-.018, .0085), (.016, .0065)):
        b.add(tube([(dx, 1.815, .010), (dx, 1.850, .017), (dx, 2.330, .017)], r, 8, 'metal', radius=.02, steps=3, caps=False), 'steel', m)
    for y in (1.95, 2.18):
        b.add(box(.070, .016, .016, .003, base=True), 'girder', m @ move(0, y, .008))
    # A bar to steady oneself by while backing into the suit.
    b.add(tube([(0, .830, -.002), (0, .830, .050), (0, 1.230, .050), (0, 1.230, -.002)], .0115, 10, 'paint', radius=.028, steps=5, caps=False), 'rail', m, wear=.24)
    for y in (.830, 1.230):
        b.add(lathe([(0, 0), (0, .027), (.005, .027), (.009, .016), (.009, 0)], 14, 'paint'), 'rail', m @ move(0, y, -.001) @ UP, wear=.10)


SLOPE = frame((0, 2.3965, -.3155), (1, 0, 0), (0, -.3197, .9475))   # the hood's face, leaning out over the reader


def hood(b):
    run = frame((X0, 0, 0), (0, 0, -1), (1, 0, 0))
    b.add(plate(flip([(.345, TOP - .001), (.2895, 2.479), (.300, 2.491), (.950, 2.491), (.950, 2.352), (.470, 2.352), (.445, TOP - .001)]), X1 - X0, .004, closed=True), 'cab', run, wear=.05)
    for cx in STALLS:
        c = cx if cx < 1 else cx + .010
        panel(b, SLOPE, between(c - .555 if cx > -1 else -1.690, c + .555, -.066, .066), .006, -.010, 'olive', corner=.020, edge=.005, cell=.22, wear=.10, rim=.40)
        for x in (c - .530 if cx > -1 else -1.665, c + .530):
            for y in (-.046, .046):
                b.add(nut(.0075, .006), 'steel', SLOPE @ move(x, y, .0055) @ turn('z', x * 700 + y * 900))
        # Lamp over the berth, in the hood's underside, behind the shutter.
        b.add(plate(rect(.560, .110, .020), .016, .004, [rect(.500, .056, .010)], closed=True), 'bezel', move(cx, 2.352, -.570) @ turn('x', 90))
    # Rail and what carries it: the suits' hooks run on it when they are hoisted out.
    y, z, r = RAIL
    b.add(drum(X1 - X0 - .030, r, .004, 20, start=X0 + .015), 'steel', move(0, y, z), dirt=.06)
    b.add(box(.050, .290, .060, .006, base=True), 'girder', move(X1 - .060, 2.432, z), wear=.12)
    b.add(plate(circle(.066, 16), .012, .003, closed=True), 'girder', move(X1 - .0665, y, z) @ turn('y', 90))
    b.add(plate(circle(.074, 18), .014, .003, closed=True), 'girder', move(X0 + .004, y, z) @ turn('y', 90))


def carcass(b):
    """Right flank, the cap behind the berths, and the step."""
    b.add(box(.046, TOP - .006, FRONT - SKIN - WALLZ - .002, .004, base=True), 'cab', move(X1 - .024, TOP / 2 - .001, (FRONT - SKIN + WALLZ) / 2), wear=.05, dirt=.04)
    flank = frame((X1 - .001, 0, -1.0175), (0, 0, -1), (1, 0, 0))
    panel(b, flank, between(-.570, -.195, 1.235, 2.250), .008, -.004, 'cab', corner=.024, edge=.005, cell=.26, wear=.05, rim=.34)
    shell.hatch(b, flank @ move(-.3825, .720, -.002), .26, .46, 'sage')
    shell.louvre(b, flank @ move(-.3825, 2.020, .007), .22, .20, 6)        # (further back stands the rifles' cabinet)
    b.add(box(X1 - X0 - .060, .010, -1.135 - WALLZ, .003, base=True), 'girder', move((X0 + X1) / 2 - .012, TOP + .002, (-1.135 + WALLZ) / 2))
    # The step: one stride up, with a worn nosing.
    x0, x1, top = X0 + .012, X1 - .012, .176
    zf, zb = -.086, FRONT - .002
    mid, deep = (x0 + x1) / 2, zf - zb
    b.add(box(x1 - x0, .030, deep, .004, base=True), 'girder', move(mid, top - .025, (zf + zb) / 2), wear=.16, dirt=.08)
    b.add(box(x1 - x0 - .060, top - .040, .016, .003, base=True), 'opsdark', move(mid, (top - .040) / 2, zf - .040), wear=.18, dirt=.14)
    for x in (x0 + .012, *[(p + q) / 2 for p, q in zip(STALLS, STALLS[1:])], x1 - .012):
        b.add(box(.020, top - .040, deep - .020, .003, base=True), 'girder', move(x, (top - .040) / 2, (zf + zb) / 2 - .010), wear=.12)
    for cx in STALLS:
        w = 1.060
        c = cx + (.022 if cx < -1 else 0)
        b.add(box(w, .0024, .170, .0006), 'pit', move(c, top - .0102, -.245))
        for k in range(28):
            b.add(shell.bar(.0085, .168, .0128), 'grip', move(c - w / 2 + (k + .5) * w / 28, top - .0102, -.245) @ turn('x', -90), dirt=.10)
        strip(b, frame((c, top - .0102, -.122), (1, 0, 0), (0, 1, 0)), w + .06, .042, .0135, 'rail', 'hazard', 14, lambda t: .10 + .45 * math.exp(-((t - .5) / .22) ** 2), dirt=.10)


def gear(*names):
    """Points and faces of parts of the crew's gear, as the cabin loads them."""
    data = open(os.path.join(HERE, '../../../public/assets/obs/eva/gear-light.bin'), 'rb').read()
    size = int.from_bytes(data[4:8], 'little')
    spec = json.loads(data[8:8 + size])
    for part in spec['parts']:
        if part['name'] in names:
            wide, n = 4 if part['wide'] else 2, part['triangles'] * 3
            at = 8 + size + part['at']
            index = np.frombuffer(data, '<u4' if wide == 4 else '<u2', n, at).reshape(-1, 3)
            points = np.frombuffer(data, '<i2', part['vertices'] * 3, at + -(-n * wide // 4) * 4).reshape(-1, 3) / spec['unit']
            yield points, [tuple(int(i) for i in f) for f in index]


def stowed():
    """The three suits as they stand in there, to shade the berths by."""
    b = Body('suitsStowed', FINE, 9)
    for points, faces in gear('suit', 'glass'):
        for cx in STALLS:
            b.add((points, faces, None), 'dark', move(cx, SOLE, -.73))
    return b


def bodies():
    b = Body('suitRack', FINE, 171)
    carcass(b)
    face(b)
    hood(b)
    one = Body('suitBerth', FINE, 172)                   # set up three times
    berth(one, 0.)
    return [b, one]
