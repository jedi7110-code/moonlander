"""The stair towers at both ends of the cabin: pressure wall, stairs, landings, service trunk. Metres, y up, the viewer at +z.

Everything is drawn for the left tower; the right one is the same two lower decks in a mirror.
Walkers, cat and droid follow src/obs/stair-route.js, so treads, rails, landings and floors keep its measures.
"""
import math
import numpy as np
import dress
from armour import fillet
from kit import A, along, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn, unit
from shop import FINE, KNOCK, UP, Body, bar, bolts, extrude, flange, gauge, loft, lying, panel, strip, wheel

REACH = 1.0                                             # how far closed-in corners look for light
XR, XL, OUT, WALL, FRONT = -13.3, -15.91, -17.695, -1.62, 2.55
ZF, ZB, HALF = 1.6, -.3, .70                            # centre lines of the two flights, half their width
RISE, TREAD, DECK = .1696, .29, 3.392
MID, RUN, SLOPE = RISE * 10, TREAD * 9, RISE / TREAD
RAIL, RAIL_R, RAIL_Z = .96, .028, .735
CABIN = -12.88                                          # left edge of the cabin's own deck plates
PIT = -1.86                                             # back of the service trunk
TRUNK = (-14.58, -13.46)

# ------------------------------------------------------------ the wall as one ribbon
START, COVE = -12.64, .50
FLAT, ARC = START - (OUT + COVE), COVE * math.pi / 2


def wall(s, y, h=0.):
    """Along the rear wall, round the corner, along the outer wall; h into the room."""
    if s <= FLAT:
        return A(START - s, y, WALL + h)
    if s <= FLAT + ARC:
        a = (s - FLAT) / COVE
        return A(OUT + COVE - (COVE - h) * math.sin(a), y, WALL + COVE - (COVE - h) * math.cos(a))
    return A(OUT + h, y, WALL + COVE + s - FLAT - ARC)


at_x = lambda x: START - x
at_z = lambda z: FLAT + ARC + z - WALL - COVE
BENDS = [FLAT + ARC * k / 4 for k in range(5)]
rear = lambda x, y, h=0.: frame((x, y, WALL + h), (1, 0, 0), (0, 0, 1))
outer = lambda z, y, h=0.: frame((OUT + h, y, z), (0, 0, -1), (1, 0, 0))
floor = lambda x, y, z: frame((x, y, z), (1, 0, 0), (0, 1, 0))        # local y runs away from the viewer
under = lambda x, y, z: frame((x, y, z), (1, 0, 0), (0, -1, 0))


def skin(b, outline, top=0., base=-.035, finish='ivory', **more):
    lo, hi = min(p[0] for p in outline), max(p[0] for p in outline)
    panel(b, wall, outline, top, base, finish, creases=[c for c in BENDS if lo < c < hi], **more)


def span(b, a, c, outline, finish, up=(0, 1, 0), step=.45, band='paint', **more):
    """Rolled section from a to c. outline is (sideways, up) seen along the run."""
    a, c = A(*a), A(*c)
    d = unit(c - a)
    v = unit(A(*up) - d * (A(*up) @ d))
    u = np.cross(v, d)
    n = max(1, math.ceil(np.linalg.norm(c - a) / step))
    b.add(loft([[a + (c - a) * i / n + u * p + v * q for p, q in outline] for i in range(n + 1)], band=band), finish, **more)


def channel(w, h, t=.012, r=.006):
    """Channel open towards +sideways: web at 0, flanges to w, centred on its height."""
    k = h / 2
    return [tuple(p) for p in fillet([(0, -k), (w, -k), (w, -k + t), (t, -k + t), (t, k - t), (w, k - t), (w, k), (0, k)], r, 1)]


def hat(w, d, foot=.05, t=.012):
    k = w / 2
    return [tuple(p) for p in fillet([(-k - foot, 0), (k + foot, 0), (k + foot, t), (k, t), (k - .012, d), (-k + .012, d), (-k, t), (-k - foot, t)], [0, 0, 0, .01, .016, .016, .01, 0], 2)]


def post(b, m, height, w=.15, d=.12, finish='frame', slots=()):
    """Pressed frame standing on a wall: m's y runs up it, z into the room."""
    o, y, x, z = m[:3, 3], m[:3, 1], m[:3, 0], m[:3, 2]
    n = max(1, math.ceil(height / .4))
    b.add(loft([[o + y * height * i / n + x * p + z * q for p, q in hat(w, d)] for i in range(n + 1)]), finish, wear=.05)
    for h in slots:                                     # pressed pockets with a rolled lip
        q = m @ move(0, h, d - .001)
        b.add(plate(rect(w * .56, .30, .03), .006, .003, holes=[rect(w * .40, .24, .025)], closed=True), finish, q, wear=.2)
        b.add((np.array([(x_, y_, .001) for x_, y_ in rect(w * .41, .25, .025)]), [tuple(range(8))], None), 'pit', q)
    count = max(2, round(height / .55))
    for i in range(count):
        for s in (-1, 1):
            b.add(nut(.013, .010), 'steel', m @ move(s * (w / 2 + .026), .10 + (height - .20) * i / (count - 1), .012) @ turn('z', i * 17))


# -------------------------------------------------------------------- stairs
def flight(b, y, half):
    """Nine treads between two channel stringers, a hoop rail each side. `d` runs uphill from the first riser."""
    sign, z0, x0, base = (-1, ZF, XR, y) if half == 0 else (1, ZB, XL, y + MID)
    P = lambda d, h, z: A(x0 + sign * d, base + h, z0 + z)
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = (sign, 0, 0), (0, 1, 0), (0, 0, sign), P(0, 0, 0)       # x uphill, y up, z across
    foot = half == 0 and y == 0
    for s in (-1, 1):
        web = [(-.03, 0), (.36, 0), (RUN, RUN * SLOPE - .21), (RUN, RUN * SLOPE + .10), (-.03, .082)]
        # The web is seen from both sides.
        face = m @ move(0, 0, HALF * s + .010 * s)
        back = face @ np.diag([-1., 1, -1, 1])
        panel(b, face, web, .006, 0, 'frame', corner=0, edge=.002, cell=.30, wear=.08, rim=.35)
        panel(b, back, [(-x_, y_) for x_, y_ in web], .006, 0, 'frame', corner=0, edge=.002, cell=.30, wear=.08, rim=.35)
        flat = [(-.029, -.006), (.029, -.006), (.029, .006), (-.029, .006)]
        for e, (h0, h1, d0) in enumerate(((.082, RUN * SLOPE + .10, -.03), (0, RUN * SLOPE - .21, .36))):
            span(b, P(d0, h0, s * (HALF + .045)), P(RUN, h1, s * (HALF + .045)), flat, 'frame', step=.3, wear=.5 if e == 0 else .1)
        # End plates, bolted to the floor below and to the landing beam above.
        b.add(box(.16, .012, .10, .003, base=True), 'girder', m @ move(.10, .006, s * (HALF + .055)), wear=.2)
        for d in (.05, .15):
            b.add(nut(.014, .011), 'steel', m @ move(d, .012, s * (HALF + .075)) @ turn('x', -90))
        b.add(box(.012, .27, .085, .003, base=True), 'girder', m @ move(RUN - .008, RUN * SLOPE - .055, s * (HALF + .045)), wear=.2)
        for h in (-.13, .02):
            b.add(nut(.014, .011), 'steel', m @ move(RUN - .014, RUN * SLOPE + h, s * (HALF + .058)) @ turn('y', -90))
        # The rail is one bent tube: up from the stringer, along the slope, down to the stringer again.
        z = s * RAIL_Z
        lo, hi = .055, RUN - .055
        line = lambda d, h=0.: P(d, SLOPE * d + RAIL - h, z)
        # Hands wear its slope; its two feet, the posts and the bars between them only get knocked.
        bar(b, [P(lo, SLOPE * lo + .09, z), *[line(lo + (hi - lo) * k / 5) for k in range(6)], P(hi, SLOPE * hi + .09, z)], RAIL_R, 12, lying, radius=.13, steps=6)
        for d in (.90, 1.74):
            bar(b, [P(d, SLOPE * d + .09, z), line(d, RAIL_R * .8)], .019, 8, seam=(0, 0, -1))
            b.add(lathe([(0, 0), (0, .034), (.010, .034), (.020, .024), (.05, .021), (.05, 0)], 10, 'paint'), 'rail', frame(P(d, SLOPE * d + .098, z), (0, 1, 0), (0, 0, 1)), wear=KNOCK)
        for h in (.33, .64):
            b.add(tube([line(lo, h), line(hi, h)], .011, 8, 'paint', caps=False), 'rail', wear=.04)
        for d in (lo, hi):
            b.add(lathe([(0, 0), (0, .046), (.012, .046), (.026, .033), (.06, .030), (.06, 0)], 12, 'paint'), 'rail', frame(P(d, SLOPE * d + (.086 if d == lo else .098), z), (0, 1, 0), (0, 0, 1)), wear=KNOCK)
    tread = [(0, 0), (TREAD - .006, 0), (TREAD - .006, -.050), (TREAD - .012, -.050), (TREAD - .012, -.007), (.012, -.007), (.012, -.052), (0, -.052)]
    # Boots land right of the middle going up and coming down: two worn lanes that meet.
    worn = lambda t: .16 + .46 * math.exp(-((t - .5) / .27) ** 2)
    for i in range(1, 10):
        q = m @ move((i - 1) * TREAD, i * RISE - .006, 0)
        extrude(b, q @ move(0, 0, -HALF + .002), tread, 2 * HALF - .004, 'girder', .0012, wear=.10, dirt=.05)
        top = q @ move(0, 0, 0)
        lie = np.eye(4)
        lie[:3, 0], lie[:3, 1], lie[:3, 2] = (0, 0, 1), (1, 0, 0), (0, 1, 0)                       # strip's x across the stair, its y uphill, up
        for k, (d, w) in enumerate(((.105, .070), (.182, .070), (.252, .054))):
            strip(b, top @ move(d, 0, 0) @ lie, 2 * HALF - .10, w, .006, 'grip', 'tread', 8, worn, dirt=.10)
        strip(b, top @ move(.030, 0, 0) @ lie, 2 * HALF - .03, .050, .0065, 'rail', 'paint', 8, lambda t: worn(t) * 1.25)
        strip(b, q @ move(-.0005, -.024, 0) @ np.array([[0, 0, -1, 0], [0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1.]]), 2 * HALF - .03, .040, .003, 'rail', 'paint', 4, lambda t: .25)
        for s in (-1, 1):
            b.add(box(.17, .045, .010, .002, base=True), 'girder', q @ move(.145, -.030, s * (HALF - .008)))
            for d in (.09, .20):
                b.add(nut(.011, .008), 'steel', q @ move(d, -.030, s * (HALF + .016)) @ turn('y', 0 if s > 0 else 180) @ turn('z', i * 23 + d * 90))


def deckplates(b, x0, x1, z0, z1, y, nx, nz, seed=0, wear=.16, finish='deck'):
    """Bolted floor plates; their joints stay closed enough for a cat's paw."""
    w, d, gap = (x1 - x0) / nx, (z1 - z0) / nz, .004
    for i in range(nx):
        for j in range(nz):
            a, c = x0 + i * w, z0 + j * d
            m = floor(a + w / 2, y, c + d / 2)
            panel(b, m, rect(w - gap, d - gap), 0, -.034, finish, corner=.012, edge=.003, cell=.34, wear=wear, rim=.30, tint=1 + .05 * math.sin(i * 5.1 + j * 2.7 + seed), dirt=.05)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    if min(w, d) > .45:
                        b.add(lathe([(0, 0), (0, .015), (.0012, .0145), (.0012, 0)], 10), 'steel', m @ move(sx * (w / 2 - .055), sz * (d / 2 - .055), 0) @ UP)


def slab(b, x0, x1, z0, z1, y, depth=.294, finish='girder'):
    b.add(box(x1 - x0, depth, z1 - z0, .006, base=True), finish, move((x0 + x1) / 2, y - .036 - depth / 2, (z0 + z1) / 2))


def rivets(b, m, points, r=.010):
    for x, y in points:
        b.add(lathe([(-.002, r), (r * .42, r * .80), (r * .72, 0)], 7), 'fascia', m @ move(x, y, 0) @ UP, wear=.35)


def girder(b, x0, x1, y, z=FRONT, depth=.31, cuts=(.30, .62), hatch=1):
    """The front edge of a deck: a painted box beam in a few long panels, riveted straps between them, a lifting eye let into one."""
    h, mid = depth - .012, y - .012 - (depth - .012) / 2
    m = frame((0, mid, z - .030), (1, 0, 0), (0, 0, 1))
    b.add(box(x1 - x0, h - .01, .030, .003, base=True), 'girder', move((x0 + x1) / 2, mid, z - .046))
    for dy, t in ((h / 2 - .016, .032), (-h / 2 + .014, .028)):                 # steel lips, worn bright above
        span(b, (x0, mid + dy, z - .030), (x1, mid + dy, z - .030), [(-.030, -t / 2), (.030, -t / 2), (.030, t / 2), (-.030, t / 2)], 'girder', step=.3, wear=.55 if dy > 0 else .2)
    stops = [x0, *[x0 + (x1 - x0) * c for c in cuts], x1]
    tall = h - .066
    for i, (a, c) in enumerate(zip(stops, stops[1:])):
        w, at_ = c - a - .076, (a + c) / 2
        hole = [rect(.20, .055, .02, (0, 0))] if i == hatch else []
        panel(b, m @ move(at_, 0, 0), rect(w, tall), .013, -.002, 'fascia', hole, corner=.014, edge=.006, cell=.26, wear=.10, rim=.55, dirt=.05)
        n = max(2, round(w / .17))
        rivets(b, m @ move(at_, 0, .013), [(-w / 2 + .03 + (w - .06) * k / n, s * (tall / 2 - .024)) for k in range(n + 1) for s in (-1, 1)])
        if hole:
            b.add(box(.21, .065, .004, .001, base=True), 'pit', m @ move(at_, 0, -.001))
            b.add(tube([(-.085, 0, .002), (.085, 0, .002)], .007, 7, caps=False), 'steel', m @ move(at_, 0, .004))
    for k, x in enumerate(stops):                       # straps over the joints
        x_ = x + (.036 if k == 0 else -.036 if k == len(stops) - 1 else 0)
        panel(b, m @ move(x_, 0, 0), rect(.066, tall + .012), .021, -.002, 'fascia', corner=.004, edge=.004, cell=.2, wear=.18, rim=.6)
        for dy in (-.32, 0, .32):
            b.add(nut(.014, .010), 'steel', m @ move(x_, dy * tall, .021) @ turn('z', k * 19))


def landing(b, y):
    """Half landing: plates on joists in a channel frame, hung off the pressure wall by gussets."""
    top, z1, z0 = y + MID, ZF + HALF + .10, WALL
    deckplates(b, OUT, XL, z0 - .0, z1, top, 1, 3, seed=y)
    edge = channel(.05, .24)
    span(b, (XL - .050, top - .156, z0), (XL - .050, top - .156, z1), [(p, q) for p, q in edge], 'girder', wear=.12)
    span(b, (OUT, top - .156, z1 - .050), (XL, top - .156, z1 - .050), [(-p, q) for p, q in edge][::-1], 'girder', wear=.12, dirt=.05)
    for z in (-1.0, -.35, .30, .95, 1.6):
        span(b, (OUT, top - .125, z), (XL - .045, top - .125, z), [(q, p) for q, p in [(-.035, -.09), (.035, -.09), (.035, -.08), (.006, -.08), (.006, .088), (-.006, .088), (-.006, -.08), (-.035, -.08)]], 'girder', step=.5)
    for z in (-.70, .65, 2.0):                          # triangular brackets under the joists, on the outer wall
        tri = [(0, 0), (0, -.52), (.05, -.52), (.46, -.05), (.46, 0)]
        m = np.eye(4)
        m[:3, 3] = OUT + .012, top - .276, z - .008
        b.add(plate(tri, .016, .003, holes=[circle(.055, 14, (.115, -.13))], closed=True), 'girder', m, wear=.15)
        b.add(box(.10, .56, .014, .003), 'girder', outer(z, top - .276 - .26, 0), wear=.12)
        for h in (-.05, -.24, -.46):
            for s in (-1, 1):
                b.add(nut(.013, .010), 'steel', outer(z + s * .034, top - .276 + h, .014))
    strip(b, floor(XL - .030, top, (z0 + z1) / 2) @ turn('z', 90), z1 - z0 - .02, .05, .004, 'rail', 'paint', 12, lambda t: .30 + .3 * math.sin(t * 9) ** 2)
    # Kick plate along the open front edge.
    b.add(box(XL - OUT - .02, .11, .010, .003, base=True), 'rail', move((XL + OUT) / 2, top + .055, z1 - .012), wear=.10)
    strip(b, frame(((XL + OUT) / 2, top + .055, z1 - .007), (1, 0, 0), (0, 0, 1)), XL - OUT - .04, .09, .002, 'rail', 'hazard', 8, lambda t: .10)


# ---------------------------------------------------------------------- walls
def gusset(b, m, w=.20, h=.20):
    b.add(plate([(0, 0), (w, 0), (w, .03), (.03, h), (0, h)], .012, .002, closed=True), 'girder', m, wear=.15)


def walls(b, y, height, stairs, first=False, lower=None):
    """Pressure wall of one deck. `stairs`: a landing half way up; `lower`: the flight below arrives here along the wall."""
    top, g = y + height, .007
    s0, s1, s2, s3 = at_x(START), at_x(TRUNK[1]), at_x(TRUNK[0]), at_x(XL)
    end = at_z(2.32)
    dark = [(s0, y - .33), (s1 - .01, y - .33), (s1 - .01, top), (s0, top)]
    skin(b, dark, -.036, -.05, 'pit', corner=0, edge=.002, cell=.8)
    skin(b, [(s2 + .01, y - .33), (at_z(FRONT - .012), y - .33), (at_z(FRONT - .012), top), (s2 + .01, top)], -.036, -.05, 'pit', corner=0, edge=.002, cell=.8)
    low = y + .012
    skin(b, [(s0 + g, low), (s1 - .05, low), (s1 - .05, top - .012), (s0 + g, top - .012)])
    if stairs:
        mid = y + MID
        skin(b, [(s2 + .05, low), (s3 - g, low), (s3 - g, top - .012), (s2 + .05, top - .012)])
        half = at_z(.42)
        for lo, hi in ((low, mid - .30), (mid + .010, top - .012)):
            skin(b, [(s3 + g, lo), (half - g, lo), (half - g, hi), (s3 + g, hi)])
            skin(b, [(half + g, lo), (end - .05, lo), (end - .05, hi), (half + g, hi)])
    else:
        half = at_z(.42)
        skin(b, [(s2 + .05, low), (s3 + .55, low), (s3 + .55, top - .012), (s2 + .05, top - .012)])
        skin(b, [(s3 + .55 + 2 * g, low), (half - g, low), (half - g, top - .012), (s3 + .55 + 2 * g, top - .012)])
        skin(b, [(half + g, low), (end - .05, low), (end - .05, top - .012), (half + g, top - .012)])


def ringbeam(b, y, end):
    """Where a deck meets the pressure wall: one rolled band, bolted, so the wall reads as built deck by deck."""
    s0 = at_x(TRUNK[0]) + .05
    skin(b, [(s0, y - .320), (end, y - .320), (end, y - .004), (s0, y - .004)], .022, -.03, 'frame', corner=0, edge=.006, wear=.08)
    for s in np.arange(s0 + .18, end, .62):
        for h in (-.262, -.062):
            p, q = wall(s, y + h, .022), wall(s, y + h, .1)
            b.add(nut(.015, .011), 'steel', frame(p, (0, 1, 0), q - p))


def gland(b, y):
    """The cabin's hanging cables end here: a cast box under the landing, with one conduit on into the trunk."""
    m = move(-12.985, y, 2.36)
    b.add(box(.20, .30, .20, .02, base=True), 'frame', m, wear=.15)
    b.add(box(.012, .24, .15, .004, base=True), 'girder', m @ move(-.104, 0, 0), wear=.15)
    for dy in (-.09, .09):
        for dz in (-.05, .05):
            b.add(nut(.010, .008), 'steel', m @ move(-.110, dy, dz) @ turn('y', -90))
    for k in range(4):
        b.add(drum(.045, .032, .004, 10), 'steel', m @ move(.09, .10 - k * .06, .01))
    b.add(box(.10, .10, .10, .006, base=True), 'girder', m @ move(0, .19, 0))


DADO = 1.04


def dado(b, line, thick=.012, finish='sage'):
    """Painted kick plates that follow the walking surface: line = [(s, y of the floor)...], with the rub rail along their top."""
    g = .005
    for (a, ya), (c, yc) in zip(line, line[1:]):
        lift = .03 if ya == yc else .10
        skin(b, [(a + g, ya + lift), (c - g, yc + lift), (c - g, yc + DADO), (a + g, ya + DADO)], thick, -.004, finish, corner=.0, edge=.004, wear=.10, rim=.45, dirt=.04)


def wallrail(b, line, ends=True):
    """The hand rail on the wall: one bent tube on cast brackets, its ends turned into the wall."""
    path = []
    for (a, ya), (c, yc) in zip(line, line[1:]):
        n = max(1, math.ceil((c - a) / .20))
        path += [(a + (c - a) * i / n, ya + (yc - ya) * i / n) for i in range(n)]
    path.append(line[-1])
    pts = [wall(s, y + .93, .075) for s, y in path]
    pts = [wall(path[0][0], path[0][1] + .93, .0)] + pts + [wall(path[-1][0], path[-1][1] + .93, .0)]
    bar(b, pts, .021, 10, lambda place, way, end: min(1, max(0, (end - .06) / .12)), radius=.05, steps=3, caps=False)
    run, last = 0, None
    for (s, y), (s1, y1) in zip(path, path[1:]):
        if last is None or run > .85:
            p, q = wall(s + .02, y + .93, 0), wall(s + .02, y + .93, .075)
            m = frame(p, (0, 1, 0), q - p)
            b.add(lathe([(0, 0), (0, .036), (.008, .036), (.016, .018), (.050, .012), (.066, .016), (.066, 0)], 10, 'paint'), 'frame', m @ UP, wear=.15)
            run, last = 0, s
        run += math.hypot(s1 - s, y1 - y)


def trunk(b, y, height, seed=0, valves=True):
    """The groove where the services climb: pit, cheeks, pipes on clamp bars, a cable ladder, a louvred cover at the foot."""
    x0, x1 = TRUNK
    low, high = y - .33, y + height
    back = frame(((x0 + x1) / 2, (low + high) / 2, PIT), (1, 0, 0), (0, 0, 1))
    panel(b, back, rect(x1 - x0 + .06, high - low), 0, -.02, 'pit', corner=0, edge=.002, cell=.35)
    for x, s in ((x0, 1), (x1, -1)):
        side = frame((x, (low + high) / 2, (PIT + WALL) / 2), (0, 0, -s), (s, 0, 0))
        panel(b, side, rect(WALL - PIT, high - low), 0, -.03, 'frame', corner=0, edge=.002, cell=.35)
        post(b, rear(x - s * .055, y + .002, -.002), height - .010, .085, .075, 'frame')
    z = -1.745
    runs = [(-13.62, .062, 'lagging', 'foil'), (-13.80, .044, 'signal', 'paint'), (-13.94, .044, 'teal', 'paint'), (-14.065, .028, 'copper', 'metal'), (-14.135, .020, 'steel', 'metal')]
    for x, r, finish, band in runs:
        b.add(tube([(x, low, z + (.062 - r) * -.5), (x, y + height * .5, z + (.062 - r) * -.5), (x, high, z + (.062 - r) * -.5)], r, 14 if r > .03 else 9, 'paint' if finish == 'lagging' else band, caps=False), finish, wear=.06)
        if finish == 'lagging':
            for h in np.arange(y + .10, high, .42):
                b.add(torus(r + .001, .004, 18, 5), 'steel', frame((x, h, z), (0, 1, 0), (0, 0, 1)))
    for h in (y + 1.32, y + 2.34):                      # clamp bars from cheek to cheek carry every pipe
        span(b, (x0, h, PIT + .045), (x1, h, PIT + .045), [(-.02, -.022), (.02, -.022), (.02, .022), (-.02, .022)], 'frame', up=(0, 1, 0), step=.4)
        for x, r, *_ in runs:
            b.add(torus(r + .006, .007, 14, 5, arc=(0, 360)), 'steel', frame((x, h, z + (.062 - r) * -.5), (0, 1, 0), (0, 0, 1)))
            b.add(box(.018, .034, .06, .002), 'steel', move(x, h, PIT + .06))
    # Cable ladder: two rails, rungs, five cables tied to them.
    for x in (-14.22, -14.50):
        span(b, (x, low, PIT + .05), (x, high, PIT + .05), [(-.008, -.02), (.008, -.02), (.008, .02), (-.008, .02)], 'steel', up=(0, 0, 1), step=.6, band='metal')
    for h in np.arange(y + .16, high - .05, .30):
        b.add(box(.27, .022, .012, .002), 'steel', move(-14.36, h, PIT + .05))
    for i, (finish, r) in enumerate((('rubber', .021), ('rubber', .016), ('grey', .014), ('rubber', .024), ('ochre', .012), ('rubber', .015))):
        x = -14.265 - i * .038
        sway = [(x + .006 * math.sin(k * 2.1 + i * 1.7 + seed), low + (high - low) * k / 7, PIT + .066 + r + .004 * math.sin(k * 1.3 + i)) for k in range(8)]
        b.add(tube(sway, r, 7, 'cable' if i in (0, 3) else 'paint', caps=False, radius=.3, steps=2), finish)
    if valves:
        for x, r, h, s in ((-13.80, .044, y + 1.78, 1), (-13.94, .044, y + 1.98, -1)):
            m = frame((x, h, z - .009), (0, 1, 0), (0, 0, 1))
            b.add(lathe([(-.085, r), (-.075, r * 1.15), (-.03, r * 1.55), (.03, r * 1.55), (.075, r * 1.15), (.085, r)], 16, 'metal'), 'iron', m)
            for k in (-.10, .10):
                flange(b, m @ move(k, 0, 0), r)
            b.add(drum(.09, .024, .004, 10), 'iron', m @ move(0, 0, r) @ UP)
            wheel(b, m @ move(0, 0, r + .075), .072, 'signal' if s > 0 else 'teal')
        q = move(-13.62, y + 2.02, z + .055)
        b.add(drum(.05, .014, .002, 8), 'copper', q @ UP)
        gauge(b, q @ move(0, 0, .045), .058)
    cover = [(x0 + .015, y + .02), (x1 - .015, y + .02), (x1 - .015, y + 1.12), (x0 + .015, y + 1.12)]
    m = frame(((x0 + x1) / 2, y + .57, WALL - .030), (1, 0, 0), (0, 0, 1))
    louvres = [rect(.38, .30, .02, (dx, -.24)) for dx in (-.27, .27)]
    panel(b, m, rect(x1 - x0 - .02, 1.12), .020, 0, 'sage', louvres, corner=.02, edge=.005, cell=.28, wear=.14, rim=.4)
    for dx in (-.27, .27):
        b.add(box(.40, .32, .006, .001), 'black', m @ move(dx, -.24, -.012))
        for k in range(6):
            b.add(box(.38, .040, .004, .001), 'frame', m @ move(dx, -.24 - .125 + k * .05, .006) @ turn('x', 38))
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(lathe([(-.004, .020), (.006, .019), (.008, .012), (.012, .010), (.012, 0)], 12), 'steel', m @ move(sx * .50, sy * .50, .020) @ UP)
    b.add(tube([(-.09, .34, .018), (-.09, .34, .055), (.09, .34, .055), (.09, .34, .018)], .008, 7, radius=.02), 'steel', m)


def tie(b, y, seed):
    """The cabin's two service lines used to end in mid air beside the doorway: they now turn back into the trunk."""
    for x, r, finish, z in ((-13.62, .055, 'signal', -1.25), (-13.94, .075, 'steel', -.94)):
        b.add(tube([(-12.78, y + 2.6, z), (x, y + 2.6, z), (x, y + 2.6, -1.75)], r, 14, 'paint' if finish == 'signal' else 'metal', radius=.17, steps=6), finish, wear=.05)
        flange(b, frame((-12.95, y + 2.6, z), (1, 0, 0), (0, 0, 1)), r, 'frame')
        b.add(lathe([(-.09, r * 1.12), (-.07, r * 1.3), (.07, r * 1.3), (.09, r * 1.12)], 14, 'metal'), 'iron', frame((x, y + 2.6, -1.74), (0, 1, 0), (0, 0, 1)))


def joint(b, y):
    """Cast joint over the deck line: what the reference picture hangs every deck from."""
    m = frame((-17.81, y - .165, FRONT - .010), (1, 0, 0), (0, 0, 1))
    shape = [(-.18, -.30), (.10, -.30), (.27, -.165), (.27, .165), (.10, .33), (-.18, .33)]
    panel(b, m, shape, .034, -.01, 'fascia', corner=.03, edge=.010, cell=.16, wear=.14, rim=.6, dirt=.05)
    panel(b, m @ move(-.03, 0, .034), rect(.20, .36), .014, -.002, 'fascia', corner=.03, edge=.006, cell=.16, wear=.12, rim=.6)
    for x, y in ((-.14, -.25), (.07, -.25), (-.14, .28), (.07, .28), (.21, -.12), (.21, .12), (.21, 0)):
        b.add(nut(.021, .016), 'steel', m @ move(x, y, .034) @ turn('z', x * 300))


def edgewall(b, low, high, skin=True):
    """Where the hull is cut open for the viewer: outer skin, frame and lining in section. `skin`: False where another room brings its own."""
    h = high - low
    b.add(box(.19, h, .05, .004, base=True), 'girder', move(-17.885, (low + high) / 2, FRONT - .030))
    m = frame((-17.885, low, FRONT - .006), (1, 0, 0), (0, 0, 1))
    n = round(h / .62)
    for i in range(n):
        q = m @ move(0, (i + .5) * h / n, 0)
        b.add(plate(rect(.125, .42, .045), .014, .005, holes=[rect(.075, .36, .032)], closed=True), 'fascia', q, wear=.30)
        b.add((np.array([(x, y, .0015 if skin else .003) for x, y in rect(.078, .364, .032)]), [tuple(range(8))], None), 'pit', q)
    if low > -.4 and skin:
        joint(b, low + .33)
    # Ties between skin and lining, one above and one below.
    for y in (low + .06, high - .06):
        b.add(box(.33, .05, .05, .006, base=True), 'girder', move(-17.84, y, FRONT - .075))
    # The outer skin itself.
    if skin:
        b.add(box(.02, h, FRONT + 1.99, .004, base=True), 'girder', move(-17.980, (low + high) / 2, (FRONT - 1.99) / 2 - .01))


def deck(b, y, sign=1):
    """An upper deck: the arrival strip behind, the entrance strip in front, the sill that carries the front wall, the ledge at the back."""
    arrive = ZB + HALF + .035
    for x0, x1, z0, z1, nx, nz in ((XR, CABIN, -1.81, arrive, 1, 2), (-13.575, CABIN, arrive, FRONT, 1, 2)):
        deckplates(b, x0, x1, z0, z1, y, nx, nz, seed=y + z0)
        slab(b, x0, -12.915, z0, z1 - (.06 if z1 == FRONT else 0), y)
    b.add(box(-12.915 + 13.575, .294, .012, .003, base=True), 'girder', move((-12.915 - 13.575) / 2, y - .183, FRONT - .066))
    # Sill across the stairwell.
    back = ZF + HALF + .09
    deckplates(b, OUT, -13.575, back, FRONT, y, 3, 1, seed=y, wear=.05)
    slab(b, OUT, -13.575, back, FRONT - .06, y, .22)
    strip(b, floor((OUT - 13.575) / 2, y, back + .028), -13.575 - OUT - .01, .05, .004, 'rail', 'paint', 14, lambda t: .28)
    girder(b, OUT, CABIN, y)
    # Rear ledge between the arriving flight and the wall, on brackets; the pipes pass behind it.
    front = ZB - HALF - .09
    deckplates(b, OUT, XR, WALL, front, y, 3, 1, seed=y + 3, wear=.03)
    span(b, (OUT, y - .125, front - .05), (XR, y - .125, front - .05), [(-p, q) for p, q in channel(.05, .18)][::-1], 'girder', wear=.12)
    for x in (-17.0, -16.0, -14.68, -13.40):
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = (0, 0, 1), (0, -1, 0), (1, 0, 0), (x - .006, y - .036, WALL)
        b.add(plate([(0, 0), (.46, 0), (.46, .05), (.05, .34), (0, .34)], .012, .002, holes=[circle(.045, 12, (.10, .10))], closed=True), 'girder', m, wear=.12)
    # The landing's own edge above the flight that passes under it.
    b.add(box(.012, .30, 2 * HALF + .16, .003, base=True), 'girder', move(XR - .004, y - .186, ZB), wear=.1)


def guard(b, y):
    """Top deck: the same rail closes the edge where no stair goes down."""
    x, z0, z1, h = -13.54, ZB + HALF + .035, 2.30, .98
    bar(b, [(x, y, z1), *[(x, y + h, z1 + (z0 - z1) * k / 4) for k in range(5)], (XR - .03, y + h, z0), (XR - .03, y, z0)], RAIL_R, 12, lying, radius=.13, steps=6)
    for h_ in (.34, .66):
        b.add(tube([(x, y + h_, z1), (x, y + h_, z0), (XR - .03, y + h_, z0)], .011, 8, 'paint', radius=.05, caps=False), 'rail', wear=.04)
    for z in (z0 + .05, 1.05, 1.67):
        bar(b, [(x, y, z), (x, y + h, z)], .019, 8, caps=False, seam=(0, 0, -1))
    for p in ((x, z1), (x, 1.67), (x, 1.05), (x, z0 + .05), (XR - .03, z0)):
        b.add(lathe([(0, 0), (0, .050), (.010, .050), (.022, .034), (.05, .030), (.05, 0)], 12, 'paint'), 'rail', move(p[0], y - .001, p[1]) @ turn('z', 90), wear=KNOCK)
    b.add(box(.010, .11, z1 - z0 - .06, .003, base=True), 'rail', move(x - .03, y + .06, (z0 + z1) / 2), wear=KNOCK)


def ceiling(b, y):
    """Plates between two deep beams, under the roof or under the deck above."""
    z0, z1 = WALL, FRONT - .02
    xs = [OUT + .02, -16.35, -14.70, CABIN]
    for x0, x1 in zip(xs, xs[1:]):
        panel(b, under((x0 + x1) / 2, y - .02, (z0 + z1) / 2), rect(x1 - x0 - .16, z1 - z0 - .06), 0, -.02, 'ivory', corner=.03, edge=.006, cell=.45)
    panel(b, under((OUT + CABIN) / 2, y - .006, (z0 + z1) / 2), rect(CABIN - OUT, z1 - z0), 0, -.004, 'pit', corner=0, edge=.001, cell=.9)
    for x in xs[1:3]:
        span(b, (x, y - .09, z0), (x, y - .09, z1), [(-.06, -.07), (.06, -.07), (.06, -.058), (.008, -.058), (.008, .08), (-.008, .08), (-.008, -.058), (-.06, -.058)], 'girder', step=.5, wear=.1)


def roof(b, y):
    """Ceiling of the left tower: deep beams, plates between them, one ventilation duct with its grille."""
    ceiling(b, y)
    r, yy, zz = .165, y - .33, -1.02
    b.add(tube([(-12.90, yy, zz), (-17.05, yy, zz), (-17.05, yy, .35)], r, 22, 'metal', radius=.36, steps=8), 'steel', dirt=.12)
    for x in (-13.35, -14.70, -16.35):
        b.add(torus(r + .004, .010, 26, 6), 'girder', move(x, yy, zz))
        for s in (-1, 1):
            b.add(tube([(x, yy + .02, zz + s * (r + .006)), (x, y - .03, zz + s * (r + .006))], .007, 6, caps=False), 'steel')
    for x in np.arange(-16.4, -13.0, .92):
        b.add(torus(r + .001, .006, 26, 5), 'steel', move(float(x), yy, zz))
    m = frame((-17.05, yy, .35), (1, 0, 0), (0, 0, 1))
    b.add(plate(rect(.44, .44, .06), .05, .008, holes=[rect(.34, .34, .04)], closed=True), 'frame', m @ move(0, 0, -.02), wear=.1)
    b.add(box(.35, .35, .006, .001), 'black', m @ move(0, 0, -.012))
    for k in range(7):
        b.add(box(.34, .040, .004, .001), 'steel', m @ move(0, -.144 + k * .048, .012) @ turn('x', 35))
    b.add(tube([(-17.05, yy + r, .28), (-17.05, y - .03, .28)], .009, 6, caps=False), 'steel')


def bodies():
    out = []

    def body(name, seed):
        b = Body(name, FINE, seed)
        out.append(b)
        return b
    ground = [(0, 0.), (at_x(TRUNK[1]) - .005, 0.)]
    s2, sl = at_x(TRUNK[0]) + .005, at_x(XL)
    end = at_z(2.27)
    turn_ = lambda y: [(sl, y), (FLAT, y), (FLAT + ARC, y), (end, y)]

    def storey(b, y, height, stairs, arrive):
        walls(b, y, height, stairs)
        trunk(b, y, height, seed=y)
        tie(b, y, y)
        dado(b, [(0, y), (at_x(TRUNK[1]) - .05, y)])
        if not arrive:                                  # bottom deck: the kick plates run round at floor level
            dado(b, [(at_x(TRUNK[0]) + .05, y), (sl, y), (FLAT + ARC, y), (at_z(.42), y), (end, y)])
        if stairs:
            slope = [(at_x(TRUNK[0]) + .05, y + MID + SLOPE * (TRUNK[0] - .05 - XL)), (sl, y + MID)]
            dado(b, slope)
            dado(b, [(sl, y + MID), (at_z(.42), y + MID), (end, y + MID)])
            wallrail(b, [slope[0], *[(s, h) for s, h in turn_(y + MID)]])
            flight(b, y, 0)
            flight(b, y, 1)
            landing(b, y)
        post(b, outer(2.40, y + .002, -.002), height - .010, .13, .11, 'fascia', slots=(height * .30, height * .70))
        gland(b, y + (2.86 if height < 3.2 else 3.18))
        if arrive:
            ringbeam(b, y, at_z(2.36))

    b = body('base', 11)                                # LEVEL 3, both towers
    deckplates(b, OUT, CABIN, WALL - .19, FRONT, 0, 4, 3)
    slab(b, OUT, -12.915, WALL - .19, FRONT - .06, 0)
    girder(b, OUT, CABIN, 0, depth=.34)
    storey(b, 0., 3.062, True, False)
    edgewall(b, -.33, 3.062)

    b = body('leftMiddle', 12)                          # LEVEL 2 of the left tower: the stairs go on
    deck(b, DECK)
    storey(b, DECK, 3.062, True, True)
    edgewall(b, 3.062, 2 * DECK - .33)

    b = body('leftTop', 13)                             # LEVEL 1
    y = 2 * DECK
    deck(b, y)
    guard(b, y)
    storey(b, y, 3.396, False, True)
    roof(b, y + 3.396)
    edgewall(b, y - .33, y + 3.396)

    b = body('rightTop', 14)                            # LEVEL 2 of the right tower: the stairs end, the ready room stands on top
    deck(b, DECK)
    guard(b, DECK)
    storey(b, DECK, 3.062, False, True)
    ceiling(b, DECK + 3.062)
    girder(b, OUT, CABIN, 2 * DECK, z=FRONT + .046)       # the edge of the ready room's floor above
    joint(b, 2 * DECK)
    edgewall(b, 3.062, 2 * DECK - .33)
    out.extend(dress.bodies(__import__(__name__)))
    return out


def scene(named):
    """Who stands round whom when the shade is baked."""
    I = np.eye(4)
    towers = (('base', 'leftMiddle', 'leftTop'), ('base', 'rightTop'))
    rounds = [(n, [(o, I) for o in towers[0] if o != n]) for n in towers[0]] + [('rightTop', [('base', I)])]
    for name, tower in (('dressLeft', towers[0]), ('dressRight', towers[1])):
        if name in named:
            rounds.append((name, [(o, I) for o in tower]))
    return rounds
