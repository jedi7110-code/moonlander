"""The cargo hoist, and the switch boxes and parts cases that hang on the walls of every deck.

Hoist: origin on LEVEL 3's floor under the hook, z = 0 in the plane of its chains. Boxes: origin in the middle of their
back, on the wall; their lit caps and lamps are put in by src/obs/furniture.js (SWITCHES there has the same places).
"""
import math
import numpy as np
import dress
from joinery import *

shop.kit.FINISH.update(chainsteel=(0x2c2d2b, .72, .34, 0, .30), polished=(0x8b8a84, .85, .28, 0, .06), hoistyellow=(0xb98a22, 0, .50, .34, .10), boxenamel=(0x868679, 0, .54, .22, .04), boxdark=(0x3d443f, .05, .56, .24, .06))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

# ------------------------------------------------------------------ hoist
WIRE, PITCH, OUTER = .0125, .076, .045                   # chain: half the wire, inside length of a link, half its width
FALLS, BLOCK = .088, .790                                # half the distance between the two falls; axle of the bottom block's sheave


def link(b, m, spin, rng):
    """One link, long axis along m's y: two half rounds and two straights, brighter where its neighbours rub."""
    r, half = OUTER - WIRE, PITCH / 2 + WIRE - (OUTER - WIRE)
    path = [(r * math.cos(a), half + r * math.sin(a)) for a in np.linspace(0, math.pi, 8)] + [(r * math.cos(a), -half + r * math.sin(a)) for a in np.linspace(math.pi, 2 * math.pi, 8)]
    n, sides, P, F = len(path), 7, [], []
    q = m @ turn('y', spin + rng.uniform(-5, 5)) @ turn('z', rng.uniform(-1.5, 1.5))
    for i, (x, y) in enumerate(path):
        t = np.array(path[(i + 1) % n]) - np.array(path[i - 1])
        t = t / np.linalg.norm(t)
        side_ = np.array([t[1], -t[0]])
        for k in range(sides):
            a = k * math.tau / sides
            P.append((x + side_[0] * WIRE * math.cos(a), y + side_[1] * WIRE * math.cos(a), WIRE * math.sin(a)))
    for i in range(n):
        for k in range(sides):
            j, l = (i + 1) % n, (k + 1) % sides
            F.append((i * sides + k, i * sides + l, j * sides + l, j * sides + k)[::-1])
    tint = []
    for i in range(n):
        y = abs((path[i][1] + path[(i + 1) % n][1]) / 2)
        for k in range(sides):
            inner = math.cos((k + .5) * math.tau / sides) < -.3           # the side that looks into the link
            tint.append(2.3 if y > half + r * .62 and inner else 1.1)
    shape = (np.array(P), F, None)
    if shop.kit.check(shape)[0] < 0:
        shape = (np.array(P), [f[::-1] for f in F], None)
    b.add(shape, 'chainsteel', q, tint=tint)


def fall(b, x, y0, y1, rng):
    n = int(round((y1 - y0) / PITCH))
    for i in range(n):
        link(b, move(x, y0 + (y1 - y0) * (i + .5) / n, 0), 90 * (i % 2) + 4, rng)


def hook_shape(b, m):
    """Forged hook hanging from m: a round shank, a deep bowl that is thickest at the bottom, a blunt nose, a sprung latch."""
    c, R = (.004, -.170), .058
    line, size = [(0, .030, .0165, .0165), (0, -.020, .0165, .0165), (0, -.050, .0175, .0175), (.012, -.080, .020, .019), (.040, -.108, .024, .020)], None
    for a in np.linspace(38, -205, 22):
        t = (38 - a) / 243
        thick = .026 + .012 * math.sin(math.pi * min(1, t * 1.35)) - .013 * max(0, (t - .62) / .38) ** 1.3
        line.append((c[0] + (R + thick * .35) * math.cos(math.radians(a)), c[1] + (R + thick * .35) * math.sin(math.radians(a)), thick, thick * .74))
    line += [(c[0] - .079, c[1] + .050, .0135, .0125), (c[0] - .082, c[1] + .060, .0085, .0085)]
    rings = []
    for i, (x, y, w, d) in enumerate(line):
        p, q = line[max(i - 1, 0)], line[min(i + 1, len(line) - 1)]
        t = np.array([q[0] - p[0], q[1] - p[1]])
        t = t / np.linalg.norm(t)
        nrm = np.array([-t[1], t[0]])
        rings.append([(x + nrm[0] * w * math.copysign(abs(math.cos(a)) ** .85, math.cos(a)), y + nrm[1] * w * math.copysign(abs(math.cos(a)) ** .85, math.cos(a)), d * math.copysign(abs(math.sin(a)) ** .85, math.sin(a))) for a in np.linspace(0, math.tau, 16, endpoint=False)])
    b.add(loft(rings, band='metal'), 'chainsteel', m, tint=1.45, wear=.2)
    worn = []                                            # where slings have run
    for a in np.linspace(-20, -160, 13):
        t = (38 - a) / 243
        thick = .026 + .012 * math.sin(math.pi * min(1, t * 1.35)) - .013 * max(0, (t - .62) / .38) ** 1.3
        r = R - thick * .65 + .0068
        worn.append((c[0] + r * math.cos(math.radians(a)), c[1] + r * math.sin(math.radians(a)), 0))
    b.add(rope(worn, .0085, 8, 'metal'), 'polished', m)
    a, e = A(-.018, -.074, 0), A(-.066, -.116, 0)       # latch: a sprung steel tongue on a pin through the neck, shut against the nose from inside
    b.add(drum(.042, .0060, .0015, 12, start=-.021), 'polished', m @ move(*a) @ turn('y', 90))
    b.add(box(.030, .020, .024, .005, base=True), 'chainsteel', m @ move(-.010, -.070, 0), tint=1.45)
    for s in (-1, 1):
        b.add(drum(.010, .0095, .001, 12, start=-.005), 'steel', m @ move(a[0], a[1], s * .017) @ turn('y', 90))
    q = along(a, e)
    for s in (-1, 1):
        b.add(box(.026, .012, .003, .001, base=True), 'signal', m @ q @ move(.008, .001, s * .0135), wear=.12)
    b.add(box(float(np.linalg.norm(e - a)) * .90, .005, .030, .0015, base=True), 'signal', m @ q @ move(float(np.linalg.norm(e - a)) * .60, .007, 0), wear=.12)


def hoist():
    from machines import hazard
    b, rng = Body('hoist', FINE, 111), np.random.default_rng(8)
    # Rail under the deck's edge beam, end stops on it; a trolley on four wheels.
    rail = [(-.052, 0), (.052, 0), (.052, .010), (.006, .016), (.006, .074), (.052, .080), (.052, .090), (-.052, .090), (-.052, .080), (-.006, .074), (-.006, .016), (-.052, .010)]
    y = 2.905
    b.add(loft([[(x, y + q, -p) for p, q in rail] for x in np.linspace(-.72, .72, 7)]), 'skid', wear=.25)
    for x in (-.60, .60):
        b.add(box(.10, .034, .15, .006, base=True), 'girder', move(x, y + .105, 0), wear=.2)
        b.add(box(.022, .085, .110, .004, base=True), 'signal', move(x * 1.12, y + .045, 0), wear=.3)
    for s in (-1, 1):
        b.add(plate([(-.150, -.075), (.150, -.075), (.170, -.040), (.150, .062), (-.150, .062), (-.170, -.040)], .012, .004, closed=True), 'girder', move(0, y, s * .066 - (.012 if s < 0 else 0)), wear=.2)
        for x in (-.090, .090):
            b.add(lathe([(0, 0), (0, .034), (.006, .036), (.014, .030), (.024, .030), (.024, 0)], 20), 'steel', move(x, y + .041, s * .068) @ turn('y', 90 * s))
            b.add(nut(.013, .010), 'bright', move(x, y + .041, s * (.078)) @ (np.eye(4) if s > 0 else turn('y', 180)))
    b.add(drum(.160, .015, .003, 14, start=-.080), 'bright', move(0, y - .048, 0) @ turn('y', 90))
    b.add(box(.070, .100, .052, .008, base=True), 'girder', move(0, y - .080, 0), wear=.2)
    # Body: gear case in the middle, motor to the right, brake to the left, all on one line.
    top_, low, mid = 2.800, 2.460, 2.630
    case_ = [(-.128, low + .040), (-.090, low), (.090, low), (.128, low + .040), (.128, top_ - .045), (.085, top_), (-.085, top_), (-.128, top_ - .045)]
    P = [[(x * f, mid + (yy - mid) * f, z) for x, yy in case_] for z, f in ((-.125, .90), (-.112, 1), (.112, 1), (.125, .90))]
    b.add(loft(P), 'hoistyellow', wear=.16)
    hazard(b, move(0, mid - .062, .1252), .200, .070, pitch=.082, lean=.9)
    b.add(plate(rect(.176, .078, .010), .003, .001, closed=True), 'case', move(0, mid + .062, .1245), wear=.1)
    screws(b, move(0, mid, .1245), corners(.216, .290, .012), .009)
    c = move(.128, mid + .020, 0)
    b.add(lathe([(0, 0), (0, .112), (.012, .118), (.020, .112), (.022, .098), (.200, .098), (.202, .110), (.214, .114), (.236, .108), (.250, .080), (.252, 0)], 30, 'paint'), 'boxdark', c, wear=.18)
    for k in range(20):                                  # fins along the motor
        b.add(box(.176, .022, .005, .001, base=True), 'boxdark', c @ turn('x', k * 18 + 4) @ move(.112, .106, 0), wear=.12)
    b.add(box(.100, .064, .070, .008, base=True), 'boxdark', c @ move(.110, .128, 0), wear=.2)
    b.add(lathe([(0, 0), (0, .098), (-.014, .104), (-.074, .104), (-.092, .094), (-.100, .060), (-.100, 0)][::-1], 30, 'paint'), 'hoistyellow', move(-.128, mid + .020, 0), wear=.18)
    for k in range(6):
        a = k * 60
        b.add(nut(.009, .007), 'steel', move(-.128, mid + .020, 0) @ turn('x', a) @ move(-.092, .080, 0) @ turn('y', -90))
    # Guide where the chain goes in, and the bucket that takes its slack.
    b.add(loft([[(x * f, yy, z * f) for x, z in rect(.250, .110, .020)] for yy, f in ((low + .012, 1), (low - .030, 1), (low - .046, .90))]), 'girder', wear=.2)
    for s in (-1, 1):
        b.add(box(.044, .012, .062, .004, base=True), 'black', move(s * FALLS, low - .044, 0))
    bucket_ = move(.300, 2.285, 0)
    b.add(loft([[(x * f, yy, z * f) for x, z in rect(.180, .150, .035)] for yy, f in ((0, .80), (.012, .86), (.200, 1.), (.212, 1.04), (.222, 1.04))]), 'boxdark', bucket_, wear=.2)
    b.add((np.array([(x * .92, .2225, z * .92) for x, z in rect(.180, .150, .035)])[::-1], [tuple(range(8))], None), 'black', bucket_)
    for s in (-1, 1):
        b.add(box(.012, .150, .030, .003, base=True), 'steel', move(.300 + s * .082, 2.535, 0), wear=.2)
    for k in range(7):                                   # slack lying in it, and running down to it
        link(b, bucket_ @ move(rng.uniform(-.048, .048), .222 + rng.uniform(0, .012), rng.uniform(-.036, .036)) @ turn('x', 90 + rng.uniform(-22, 22)) @ turn('z', rng.uniform(0, 180)), 0, rng)
    loop = [A(.150, 2.431, 0), A(.196, 2.417, 0), A(.240, 2.455, 0), A(.262, 2.515, 0)]
    b.add(box(.060, .040, .060, .006, base=True), 'girder', move(.138, 2.447, 0), wear=.2)
    for i in range(3):
        p, q = loop[i], loop[i + 1]
        link(b, along(tuple((p + q) / 2), tuple(q)) @ turn('z', -90), 90 * (i % 2), rng)
    # Both falls run down to one block: no end hangs free.
    fall(b, -FALLS, BLOCK + .030, low - .036, rng)
    fall(b, FALLS, BLOCK + .030, low - .036, rng)
    m = move(0, BLOCK, 0)
    for s in (-1, 1):
        cheek = [(-.118, .030), (-.085, -.070), (-.040, -.108), (.040, -.108), (.085, -.070), (.118, .030), (.092, .078), (-.092, .078)]
        panel(b, m if s > 0 else m @ turn('y', 180), cheek, .043, .029, 'hoistyellow', corner=.010, edge=.004, cell=.030, wear=.22)
        b.add(lathe([(0, 0), (0, .030), (.006, .030), (.012, .020), (.016, .012), (.016, 0)], 18), 'steel', m @ move(0, 0, s * .043) @ turn('y', -90 * s))
        for x, yy in ((-.072, .052), (.072, .052), (-.034, -.088), (.034, -.088)):
            b.add(nut(.009, .007), 'steel', m @ move(x, yy, s * .043) @ (np.eye(4) if s > 0 else turn('y', 180)))
    b.add(lathe([(-.022, 0), (-.022, .096), (-.016, .100), (-.008, .080), (.008, .080), (.016, .100), (.022, .096), (.022, 0)], 34), 'steel', m @ turn('y', 90))
    for a in np.linspace(195, 345, 6):                   # chain lying in the sheave
        q = m @ move(.090 * math.cos(math.radians(a)), .090 * math.sin(math.radians(a)), 0) @ turn('z', a)
        link(b, q, 90 * (round(a / 30) % 2), rng)
    hazard(b, m @ move(0, -.060, .0428), .128, .028, pitch=.040, lean=.9, depth=.0012)
    s = m @ move(0, -.108, 0)
    b.add(lathe([(-.034, 0), (-.034, .024), (-.026, .034), (-.006, .034), (.006, .040), (.018, .040), (.018, 0)], 20), 'steel', s @ dress.HOOK, wear=.1)
    hook_shape(b, s @ move(0, -.030, 0))
    return b


# ------------------------------------------------------------ switch boxes
def case_(b, w, h, deep=.046, finish='boxenamel', gland=0.):
    """Folded steel case with a face standing in it; a gland on top where the wall's conduit comes in. Returns the face's frame."""
    ring = lambda d, z: [(x, y, z) for x, y in rect(w - 2 * d, h - 2 * d, .016)]
    b.add(loft([ring(.006, -.004), ring(.006, .004), ring(0, .008), ring(0, deep - .011), ring(.006, deep - .005)]), finish, wear=.18)
    b.add(plate(rect(w - .010, h - .010, .014), .011, .002, [rect(w - .048, h - .048, .010)], closed=True), finish, move(0, 0, deep - .007), wear=.24)
    b.add(plate(rect(w - .046, h - .046, .009), .006, .001, closed=True), 'boxdark', move(0, 0, deep - .006), wear=.06)
    screws(b, move(0, 0, deep + .004), corners(w, h, .0175), .0062)
    b.add(lathe([(-.004, .015), (.014, .015), (.018, .020), (.030, .020), (.034, .013), (.034, 0)], 14, 'metal'), 'steel', move(gland, h / 2, deep * .40) @ dress.HOOK)
    return move(0, 0, deep)


def nameplate(b, m, w, h=.030):
    b.add(plate(rect(w, h, .004), .0024, .0008, closed=True), 'case', m, wear=.1)
    for s in (-1, 1):
        b.add(nut(.0028, .0012), 'steel', m @ move(s * (w / 2 - .007), 0, .0024))


def bezel(b, m, w, h, deep=.012):
    """Collar round a lit cap; the cap itself belongs to the page."""
    b.add(plate(rect(w + .020, h + .020, .006), deep, .003, [rect(w + .003, h + .003, .003)], closed=True), 'bezel', m, wear=.16)
    b.add(box(w + .006, h + .006, .003, .0006), 'black', m)


def rocker(b, m, on=True):
    b.add(plate(rect(.036, .052, .005), .008, .002, [rect(.024, .040, .002)], closed=True), 'bezel', m, wear=.12)
    b.add(box(.023, .039, .010, .003), 'key', m @ move(0, 0, .001) @ turn('x', 11 if on else -11), wear=.12)


def toggle_(b, m, up_=True):
    b.add(lathe([(0, 0), (0, .013), (.004, .013), (.006, .008), (.010, .007), (.010, 0)], 12), 'steel', m @ UP)
    b.add(lathe([(0, .0036), (.020, .0036), (.026, .0055), (.032, .0050), (.034, 0)], 9), 'polished', m @ move(0, 0, .006) @ turn('x', -20 if up_ else 20) @ UP)


def knob(b, m, r=.022, angle=0):
    b.add(lathe([(0, 0), (0, r * 1.35), (.003, r * 1.35), (.005, r), (.022, r * .88), (.025, r * .70), (.025, 0)], 20, 'fins'), 'bezel', m @ UP, wear=.12)
    b.add(box(.0032, r * .75, .002, .0005), 'cream', m @ turn('z', angle) @ move(0, r * .42, .025))


def ring_lamp(b, m, r=.009):
    b.add(lathe([(0, r), (.005, r), (.007, r * 1.5), (.004, r * 1.9), (0, r * 1.9)][::-1], 14), 'steel', m @ UP)
    b.add(box(r * 2, r * 2, .001, .0003), 'black', m)


def boxes():
    out = []

    def start(name, w, h, seed, **more):
        b = Body(name, FINE, seed)
        out.append(b)
        return b, case_(b, w, h, **more), w, h
    # AUX BUS: a row of breakers under an ammeter.
    b, f, w, h = start('switchBus', .60, .35, 121, gland=.14)
    nameplate(b, f @ move(-.130, .118, .000), .230)
    gauge(b, f @ move(.190, .060, -.002), .062)
    for k in range(6):
        rocker(b, f @ move(-.235 + k * .054, .030, 0), k != 4)
        nameplate(b, f @ move(-.235 + k * .054, -.016, 0), .038, .014)
    for k in range(3):
        toggle_(b, f @ move(-.225 + k * .066, -.092, 0), k != 1)
    knob(b, f @ move(.030, -.090, 0), .024, 35)
    for k in range(3):
        ring_lamp(b, f @ move(.130 + k * .052, -.092, 0))
    # DOOR: two big caps, one over the other, a key switch, two toggles.
    b, f, w, h = start('switchDoor', .30, .58, 122)
    nameplate(b, f @ move(0, .228, 0), .200)
    for y in (.122, -.004):
        bezel(b, f @ move(0, y, 0), .150, .082)
    q = f @ move(-.062, -.112, 0)
    b.add(lathe([(0, 0), (0, .024), (.006, .024), (.009, .018), (.009, 0)], 20), 'steel', q @ UP, wear=.1)
    b.add(box(.005, .018, .002, .0004), 'black', q @ move(0, 0, .009))
    b.add(plate([(-.004, 0), (.004, 0), (.004, .020), (.013, .026), (.013, .040), (-.013, .040), (-.013, .026), (-.004, .020)], .0024, .0008, closed=True), 'polished', q @ move(0, 0, .010) @ turn('x', 72) @ turn('z', 0))
    toggle_(b, f @ move(.022, -.112, 0))
    toggle_(b, f @ move(.082, -.112, 0), False)
    for k in range(3):
        ring_lamp(b, f @ move(-.066 + k * .066, -.182, 0))
    nameplate(b, f @ move(0, -.222, 0), .216, .022)
    # SICK BAY: three dimmers, three rockers.
    b, f, w, h = start('switchDimmer', .42, .40, 123, gland=.04)
    nameplate(b, f @ move(-.050, .140, 0), .220)
    ring_lamp(b, f @ move(.140, .140, 0))
    for k, a in enumerate((-60, 20, 95)):
        q = f @ move(-.120 + k * .120, .042, 0)
        knob(b, q, .030, a)
        for t in range(9):
            g = math.radians(225 - t * 33.75)
            b.add(box(.0026, .009, .0012, .0003), 'cream', q @ turn('z', math.degrees(g) - 90) @ move(0, .052, 0))
        rocker(b, f @ move(-.120 + k * .120, -.072, 0), k != 1)
        nameplate(b, f @ move(-.120 + k * .120, -.128, 0), .070, .016)
    # CABIN: speaker, call button, two light rockers.
    b, f, w, h = start('switchCabin', .32, .58, 124, gland=.07)
    nameplate(b, f @ move(0, .232, 0), .200)
    q = f @ move(0, .118, 0)
    b.add(lathe([(-.001, .078), (.005, .078), (.008, .072), (.004, .068), (.004, 0)], 30), 'steel', q @ UP, wear=.1)
    for r, count in ((0, 1), (.018, 6), (.036, 12), (.054, 18)):
        for k in range(count):
            a = k * math.tau / count
            b.add((np.array([(r * math.cos(a) + x, r * math.sin(a) + y, .0052) for x, y in circle(.0054, 7)]), [tuple(range(7))], None), 'black', q)
    for x in (-.066, .066):
        bezel(b, f @ move(x, -.024, 0), .076, .056)
    for k in range(3):
        rocker(b, f @ move(-.075 + k * .075, -.118, 0), k != 0)
        nameplate(b, f @ move(-.075 + k * .075, -.166, 0), .054, .014)
    knob(b, f @ move(-.075, -.222, 0), .020, -40)
    nameplate(b, f @ move(.040, -.222, 0), .120, .024)
    # PUMPS: run and stop for two of them, their pressure, one red mushroom for both.
    b, f, w, h = start('switchPump', .40, .62, 125)
    nameplate(b, f @ move(-.040, .250, 0), .220)
    ring_lamp(b, f @ move(.140, .250, 0))
    for x in (-.085, .085):
        gauge(b, f @ move(x, .150, -.002), .056)
        bezel(b, f @ move(x, .040, 0), .092, .050)
        bezel(b, f @ move(x, -.040, 0), .092, .050)
        nameplate(b, f @ move(x, -.092, 0), .110, .018)
    q = f @ move(-.085, -.190, 0)
    b.add(lathe([(0, 0), (0, .060), (.004, .060), (.006, .054), (.006, 0)], 30, 'paint'), 'yellow', q @ UP, wear=.1)
    b.add(lathe([(.004, 0), (.004, .022), (.024, .022), (.026, .040), (.034, .042), (.042, .034), (.045, 0)], 28, 'paint'), RED, q @ UP, wear=.2)
    toggle_(b, f @ move(.050, -.178, 0))
    toggle_(b, f @ move(.120, -.178, 0), False)
    nameplate(b, f @ move(.085, -.230, 0), .130, .018)
    # CARGO: four caps, four lamps.
    b, f, w, h = start('switchCargo', .38, .58, 126)
    nameplate(b, f @ move(0, .232, 0), .240)
    for x in (-.076, .076):
        for y in (.120, -.014):
            bezel(b, f @ move(x, y, 0), .102, .084)
    for k in range(4):
        ring_lamp(b, f @ move(-.108 + k * .072, -.142, 0))
    knob(b, f @ move(-.100, -.212, 0), .022, 60)
    toggle_(b, f @ move(-.018, -.212, 0))
    nameplate(b, f @ move(.086, -.212, 0), .120, .028)
    return out


# ------------------------------------------------------- auxiliary cabinets
def cabinet(name, w, seed):
    """Distribution cabinet: a door on hinges with a window over the breakers, a red isolator, vents, a gland for the feed."""
    b, h, deep = Body(name, FINE, seed), 1.09, .150
    ring = lambda d, z: [(x, y, z) for x, y in rect(w - 2 * d, h - 2 * d, .022)]
    b.add(loft([ring(.004, -.006), ring(0, 0), ring(0, deep - .030), ring(.004, deep - .026)]), 'boxenamel', wear=.14)
    b.add(box(w - .020, h - .020, .010, .002), 'black', move(0, 0, deep - .034))
    window = rect(w - .200, .150, .016, (0, .180))
    d = move(0, 0, deep)
    b.add(plate(rect(w - .006, h - .006, .022), .022, .006, [rect(w - .080, h - .080, .022)], closed=True), 'boxenamel', d @ move(0, 0, -.022), wear=.20)
    panel(b, d @ move(0, 0, -.007), rect(w - .076, h - .076), 0, -.012, 'boxenamel', [window], corner=0, edge=.002, cell=.12, wear=.05, rim=.26)
    q = d @ move(0, .180, -.009)
    recess(b, q, w - .200, .150, .012, 'boxdark', cut=.016, rows=2)
    b.add(plate(rect(w - .160, .190, .024), .010, .003, [rect(w - .200, .150, .016)], closed=True), 'bezel', q @ move(0, 0, .002), wear=.12)
    n = 8 if w > .55 else 5
    for r in range(1):
        for k in range(n):
            rocker(b, q @ move((k - (n - 1) / 2) * .046, .026, -.012), k != n - 2)
            nameplate(b, q @ move((k - (n - 1) / 2) * .046, -.030, -.012), .034, .014)
    nameplate(b, d @ move(0, .400, -.006), min(.340, w - .160), .060)
    gauge(b, d @ move(-w * .20, -.015, -.008), .056)
    q = d @ move(w * .17, -.030, -.007)                  # isolator: red handle on a yellow plate
    b.add(plate(rect(.130, .150, .014), .006, .002, closed=True), 'yellow', q, wear=.16)
    b.add(lathe([(0, 0), (0, .040), (.014, .040), (.018, .034), (.018, 0)], 24, 'paint'), 'bezel', q @ move(0, 0, .006) @ UP, wear=.1)
    b.add(box(.028, .080, .022, .007), RED, q @ move(0, .006, .018), wear=.26)
    for y in (-.210, -.290):
        for k in range(3):
            ring_lamp(b, d @ move(-w * .24 + k * .052, y, -.007))
    for k in range(3):
        toggle_(b, d @ move(w * .08 + k * .052, -.210, -.007), k != 2)
    v = rect(w - .200, .080, .010)
    b.add(plate(rect(w - .170, .110, .014), .006, .002, [v], closed=True), 'boxenamel', d @ move(0, -.420, -.007), wear=.14)
    b.add(box(w - .196, .084, .002, .0005), 'black', d @ move(0, -.420, -.008))
    for k in range(3):
        b.add(box(w - .200, .024, .0024, .0008), 'hull2', d @ move(0, -.446 + k * .026, -.004) @ turn('x', 38))
    for y in (-.36, .36):
        b.add(drum(.090, .010, .002, 9), 'girder', d @ move(-w / 2 + .001, y - .045, -.010) @ turn('z', 90), wear=.2)
    paddle(b, d @ move(w / 2 - .066, .020, -.006), .046, .110)
    if w > .55:                                          # several feeds come in side by side: one trough takes them all
        b.add(box(.540, .034, .060, .006), 'boxdark', move(0, h / 2 + .014, -.004), wear=.2)
    else:
        b.add(lathe([(-.004, .015), (.016, .015), (.020, .022), (.034, .022), (.040, .013), (.040, 0)], 16), 'steel', move(0, h / 2, .016) @ dress.HOOK)
    return b


# ------------------------------------------------------------- parts cases
def tray(b, w, h, deep, finish='boxenamel', wall_=.034):
    """Open steel case on the wall: a back, four sides with a turned edge, bolts in its corners. Returns the frame of its back."""
    ring = lambda d, z: [(x, y, z) for x, y in rect(w - 2 * d, h - 2 * d, .018)]
    b.add(loft([ring(.006, -.004), ring(.006, .004), ring(0, .008), ring(0, .030), ring(.006, .034)]), finish, wear=.14)
    b.add(plate(rect(w - .004, h - .004, .017), deep - .026, .004, [rect(w - 2 * wall_, h - 2 * wall_, .012)], closed=True), finish, move(0, 0, .026), wear=.22)
    panel(b, move(0, 0, .040), rect(w - 2 * wall_ + .004, h - 2 * wall_ + .004), 0, -.010, 'shell', corner=0, edge=.002, cell=.12, rim=.12, dirt=.10)
    screws(b, move(0, 0, deep), corners(w, h, .017), .0065)
    return move(0, 0, .040)


def parts_rack():
    """Three cases side by side in a tray, each held by two keepers and pulled out by its handle."""
    w, h, deep = 1.25, .50, .128
    b = Body('partsRack', FINE, 141)
    tray(b, w, h, deep)
    for k, finish in enumerate(('olive', 'cab', 'olive')):
        x, cw, ch = (k - 1) * .390, .366, .400
        q = move(x, -.010, .038)
        ring = lambda d, z: [(px, py, z) for px, py in rect(cw - 2 * d, ch - 2 * d, .026)]
        b.add(loft([ring(.004, 0), ring(0, .006), ring(0, .070), ring(.006, .078)]), finish, q, wear=.12)
        f = q @ move(0, 0, .078)
        b.add(plate(rect(cw - .010, ch - .010, .022), .010, .004, [rect(cw - .070, ch - .070, .018)], closed=True), finish, f @ move(0, 0, -.002), wear=.24)
        panel(b, f, rect(cw - .068, ch - .068), .002, -.006, finish, corner=0, edge=.001, cell=.08, wear=.05, rim=.20)
        for s in (-1, 1):                                # ribs pressed into the lid, and the keepers over its top edge
            b.add(box(.012, .150, .007, .003), finish, f @ move(s * .118, -.080, .001), wear=.2)
            catch(b, f @ move(s * .118, ch / 2 + .006, .006) @ np.diag([.72, .72, .72, 1.]))
            b.add(box(.030, .040, .070, .003), 'girder', q @ move(s * .118, ch / 2 + .010, .012), wear=.2)
        pull(b, f @ move(0, .060, .002), .130, .0062, .028)
        card(b, f @ move(0, -.070, .002), .150, .052)
    return b


def parts_door():
    """Dry stores for spare parts: one flush leaf, a sunk latch, louvres, a plate and a typed card."""
    w, h, deep = 1.12, .56, .112
    b = Body('partsDoor', FINE, 142)
    ring = lambda d, z: [(x, y, z) for x, y in rect(w - 2 * d, h - 2 * d, .018)]
    b.add(loft([ring(.006, -.004), ring(.006, .004), ring(0, .008), ring(0, deep - .030), ring(.006, deep - .024)]), 'boxenamel', wear=.14)
    b.add(box(w - .020, h - .020, .012, .002), 'black', move(0, 0, deep - .028))
    m = move(0, 0, deep)
    leaf(b, m, w - .012, h - .012, 'boxenamel', slots=[(-.330, -.130, .260, .100, 3)], hinges=2, wear=.08)
    paddle(b, m @ move(.455, 0, -.006), .062, .130)
    nameplate(b, m @ move(-.330, .160, -.006), .270, .052)
    card(b, m @ move(.250, -.150, -.006), .190, .052)
    for s in (-1, 1):
        catch(b, m @ move(.150 * s + .02, h / 2 - .022, -.002) @ np.diag([.6, .6, .6, 1.]))
    return b


def parts_manifold():
    """Air, water and return for the gym: three lines through a tray, each with its valve, on saddles; a cover over the fuses."""
    w, h, deep = 1.25, .62, .150
    b = Body('partsManifold', FINE, 143)
    q = tray(b, w, h, deep)
    inner = w / 2 - .030
    for k, (y, finish, r) in enumerate(((.205, 'case', .017), (.085, 'teal', .017), (-.035, RED, .015))):
        z = .046
        b.add(tube([(-inner, y, z), (inner, y, z)], r, 14, 'paint', caps=False), finish, q, wear=.10)
        for s in (-1, 1):                                # unions where it goes through the case, saddles that carry it
            b.add(lathe([(-.004, r * 1.1), (-.004, r * 1.9), (.012, r * 1.9), (.018, r * 1.5), (.034, r * 1.5), (.036, r)], 8, 'metal'), 'steel', q @ move(s * (inner - .002), y, z) @ (turn('y', 180) if s > 0 else np.eye(4)))
            b.add(box(.030, r * 2 + .020, z + r + .004, .004), 'girder', q @ move(s * .370, y, 0), wear=.2)
            screws(b, q @ move(s * .370, y, z + r + .004), [(0, 0)], .008)
        x = (-.180, .060, .230)[k]                       # valve
        b.add(lathe([(-.050, r), (-.050, r * 1.55), (-.036, r * 1.55), (-.030, r * 1.25), (.030, r * 1.25), (.036, r * 1.55), (.050, r * 1.55), (.050, r)], 12, 'metal'), 'iron', q @ move(x, y, z), wear=.1)
        b.add(lathe([(0, r * 1.2), (.018, r * 1.1), (.026, r * .6), (.050, r * .5), (.050, 0)], 12), 'iron', q @ move(x, y, z) @ UP)
        handwheel(b, q @ move(x, y, z + .052), .040, 'signal' if k == 2 else 'bezel')
        nameplate(b, q @ move(-.480, y - r - .024, 0), .080, .022)
    for x, y in ((.220, .205), (-.020, -.035)):          # gauges, each on a stub off its line
        b.add(lathe([(0, .011), (.044, .011), (.044, 0)], 10), 'steel', q @ move(x, y, .046) @ UP)
        gauge(b, q @ move(x, y, .080), .046)
    c = move(0, -.205, deep - .034)                      # cover over the fuses
    panel(b, c, rect(w - .066, .150, .010), .020, -.030, 'boxenamel', corner=.004, edge=.005, cell=.14, wear=.14, rim=.26)
    screws(b, c @ move(0, 0, .020), corners(w - .066, .150, .018), .007)
    nameplate(b, c @ move(-.400, 0, .020), .250, .046)
    for k in range(5):
        rocker(b, c @ move(-.130 + k * .060, 0, .020), k != 3)
    for k in range(4):
        b.add(box(.200, .009, .002, .0006), 'black', c @ move(.420, -.033 + k * .022, .0195))
    return b


def bodies():
    return [hoist(), *boxes(), cabinet('cabinetWide', .68, 131), cabinet('cabinetSlim', .48, 132), parts_rack(), parts_door(), parts_manifold()]
