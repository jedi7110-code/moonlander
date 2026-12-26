"""The wall behind the viewer's back in the side view, seen only through the characters' eyes: hull ribs, plating with
pressure windows, lights and pipes over it, a duct along the ceiling.

Drawn as its onlooker sees it: x to the right, y up from the deck, z towards the reader, the upright plate at z = 0
(faceZ in src/obs/viewing-wall-profile.js; the measures below are that file's). One bay is 1.52 wide round x = 0.
"""
import os
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../rear-rooms/build'))
from common import *
from tower import rivets

BAY, KNEE_, SHOULDER, BOTTOM_, TOP_, OUT_ = 1.52, .70, 2.34, .146, 3.02, .65      # the slopes stand out .65 at deck and ceiling
WINDOW_ = (1.02, 1.12, .12)
WINDOW_Y = 1.52
RIB_ = .705                                              # half of the plate between two ribs
GLASS = -.145
face = frame((0, 0, 0), (1, 0, 0), (0, 0, 1))
_low, _up = math.hypot(KNEE_ - BOTTOM_, OUT_), math.hypot(TOP_ - SHOULDER, OUT_)
LOW = frame((0, (BOTTOM_ + KNEE_) / 2, OUT_ / 2), (1, 0, 0), (0, OUT_ / _low, (KNEE_ - BOTTOM_) / _low))
HIGH = frame((0, (TOP_ + SHOULDER) / 2, OUT_ / 2), (1, 0, 0), (0, -OUT_ / _up, (TOP_ - SHOULDER) / _up))
n1, n2, n3 = A(OUT_ / _low, (KNEE_ - BOTTOM_) / _low), A(0, 1), A(-OUT_ / _up, (TOP_ - SHOULDER) / _up)     # (y, z)


def section(d):
    """The wall's outline `d` towards the room, as (-z, y)."""
    knee, shoulder = (n1 + n2) / (1 + n1 @ n2), (n3 + n2) / (1 + n3 @ n2)
    pts = [A(BOTTOM_, OUT_) + n1 * d, A(KNEE_, 0) + knee * d, A(SHOULDER, 0) + shoulder * d, A(TOP_, OUT_) + n3 * d]
    return [(-z, y) for y, z in pts]


def grown(size, by):
    w, h, cut = size
    return w + 2 * by, h + 2 * by, cut + by * (2 - math.sqrt(2))


def ring(b, m, size, inner, outer, z0, z1, finish, c=.008, **more):
    b.add(plate(rect(*grown(size, outer)), z1 - z0, c, [rect(*grown(size, inner))], closed=True), finish, m @ move(0, 0, z0), **more)


def around(size, by, step):
    p, out = rect(*grown(size, by)), []
    for (x0, y0), (x1, y1) in zip(p, p[1:] + p[:1]):
        n = max(1, round(math.hypot(x1 - x0, y1 - y0) / step))
        out += [(x0 + (x1 - x0) * (k + .5) / n, y0 + (y1 - y0) * (k + .5) / n) for k in range(n)]
    return out


def edge_screws(b, m, x0, x1, y0, y1, step=.27, r=.0075, inset=.026):
    nx, ny = max(1, round((x1 - x0) / step)), max(1, round((y1 - y0) / step))
    xs, ys = np.linspace(x0 + inset, x1 - inset, nx + 1), np.linspace(y0 + inset, y1 - inset, ny + 1)
    screws(b, m, [(x, y) for x in xs for y in (ys[0], ys[-1])] + [(x, y) for x in (xs[0], xs[-1]) for y in ys[1:-1]], r)


# ------------------------------------------------------------------- what every bay has
def plating(b, x0, x1, hole=None, vents=True):
    """Upright plate and the two slopes; the duct under the ceiling; the sill at the deck; the hand rail."""
    g = .004
    lo, hi = KNEE_ + .006, SHOULDER - .006
    panel(b, face, between(x0, x1, lo, hi), 0, -.041, 'ivory', [hole] if hole else (), corner=.024, edge=.005, cell=.26, wear=.02, rim=.30)
    edge_screws(b, face, x0, x1, lo, hi)
    panel(b, LOW, between(x0, x1, -_low / 2 + .004, _low / 2 - .008), 0, -.041, 'ivory', corner=.024, edge=.005, cell=.26, wear=.04, rim=.40)
    edge_screws(b, LOW, x0, x1, -_low / 2 + .030, _low / 2 - .008, .34)
    panel(b, HIGH, between(x0, x1, -_up / 2 + .008, _up / 2 - .004), 0, -.041, 'ivory', corner=.024, edge=.005, cell=.26, wear=.02, rim=.26)
    edge_screws(b, HIGH, x0, x1, -_up / 2 + .008, _up / 2 - .110, .34)
    w, mid = x1 - x0, (x0 + x1) / 2
    # Where the plates bend, a cover strip; at the deck, a steel toe worn by shoes.
    for m, y in ((LOW, _low / 2 - .012), (HIGH, -_up / 2 + .012)):
        b.add(box(w, .040, .0095, .002), 'ivory', m @ move(mid, y, -.001), wear=.08)
    b.add(plate(between(x0, x1, -.035, .035, .004), .007, .002, closed=True), 'grip', LOW @ move(0, -_low / 2 + .034, -.001), wear=.1, dirt=.10)
    screws(b, LOW @ move(0, -_low / 2 + .034, .006), [(x, 0) for x in np.linspace(x0 + .06, x1 - .06, max(2, round(w / .34)))], .0065)
    # Hand rail along the hull, bright where it is held.
    y, z, r = .800, .060, .0150
    b.add(tube([(x0 - .035, y, z), (x1 + .035, y, z)], r, 10, 'paint', caps=False), 'rail', wear=.13)
    for x in ([mid - w * .30, mid + w * .30] if w > .6 else [mid]):
        b.add(tube([(x, y - .034, 0), (x, y - .034, z * .80), (x, y - .006, z)], .0085, 7, radius=.014, steps=3, caps=False), 'steel')
        b.add(lathe([(-.001, 0), (-.001, .0250), (.0045, .0250), (.0070, .0140), (.0070, 0)], 14), 'steel', move(x, y - .034, 0) @ UP)
        b.add(lathe([(-.022, r + .0002), (-.022, r + .0030), (.022, r + .0030), (.022, r + .0002)], 12), 'steel', move(x, y, z))
    # The duct: folded sheet from bay to bay, a seam flange at each end, straps, a lead clipped under its lip.
    q = frame((x0 - .055 + .002, 0, 0), (0, 0, -1), (1, 0, 0))
    duct = [(-.560, 2.927), (-.735, 2.927), (-.768, 2.960), (-.768, 3.205), (-.738, 3.235), (-.560, 3.235)]
    long = w + .11 - .004
    b.add(plate(duct, long, .004, closed=True), 'sage', q, wear=.05, dirt=.05)
    for x in (.0, long - .030):
        b.add(plate([(-.560, 2.919), (-.739, 2.919), (-.776, 2.956), (-.776, 3.209), (-.742, 3.243), (-.560, 3.243)], .030, .003, closed=True), 'frame', q @ move(0, 0, x), wear=.10)
    front = frame((mid, 3.082, .768), (1, 0, 0), (0, 0, 1))
    n = max(1, round(w / .46))
    for k in range(n):
        x = (k + .5) / n * w - w / 2
        b.add(plate(rect(w / n - .10, .150, .020), .005, .002, closed=True), 'sage', front @ move(x, 0, -.001), wear=.08)
        screws(b, front @ move(x, 0, .004), corners(w / n - .10, .150, .020), .0055)
    b.add(tube([(x0 - .054, 2.912, .700), (x1 + .054, 2.912, .700)], .0110, 8, 'paint', caps=False), 'rubber')
    for x in np.linspace(x0 + .12, x1 - .12, max(2, n + 1)):
        b.add(box(.018, .036, .034, .003, base=True), 'steel', move(x, 2.915, .700), wear=.1)


def louvre(b, m, w, h, n):
    """Pressed grille with a rolled frame, real blades and a dark well."""
    b.add(plate(rect(w + .066, h + .066, .020), .0130, .004, [rect(w, h, .008)], closed=True), 'frame', m @ move(0, 0, -.001), wear=.10)
    b.add(box(w + .010, h + .010, .0030, .001), 'black', m)
    for k in range(n):
        b.add(shell.bar(w, h / n * 1.02, .0026), 'hull2', m @ move(0, -h / 2 + (k + .5) * h / n, .0035) @ turn('x', 34), wear=.10)
    for x in (-w / 6, w / 6):
        b.add(box(.008, h, .0060, .001), 'frame', m @ move(x, 0, .0085))
    screws(b, m @ move(0, 0, .012), corners(w + .066, h + .066, .0165), .0062)


# --------------------------------------------------------------------- three kinds of bay
def window(b):
    """Pressure window: cast ring bolted through the plate, two gaskets, the tube to the outer pane; a guarded lamp above, a grille below."""
    m = move(0, WINDOW_Y, 0)
    size = WINDOW_
    plating(b, -RIB_, RIB_, [(x, y + WINDOW_Y) for x, y in rect(*grown(size, .050))])
    ring(b, m, size, .0, .118, -.030, .028, 'casting', .011, wear=.04, dirt=.05)
    ring(b, m, size, -.012, .046, .024, .058, 'casting', .010, wear=.12)
    for k, (x, y) in enumerate(around(size, .083, .185)):
        b.add(lathe([(0, 0), (0, .0200), (.0035, .0200), (.0035, 0)], 12), 'steel', m @ move(x, y, .0272) @ UP)
        b.add(nut(.0135, .0115), 'steel', m @ move(x, y, .0305) @ turn('z', k * 37))
    rows = [[(x, y, z) for x, y in rect(*grown(size, -.010))] for z in (.030, -.040, -.100, -.200)]
    P, F, _ = loft(rows, closed=False)
    inward = np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][2]] - P[F[0][0]]) @ (-P[F[0][0]] * A(1, 1, 0)) < 0
    b.add((P, [f[::-1] for f in F] if inward else F, None), 'girder', m, dirt=.05)
    ring(b, m, size, -.052, -.008, GLASS + .002, GLASS + .034, 'rubber', .006)
    ring(b, m, size, -.036, -.008, GLASS + .032, GLASS + .050, 'steel', .004, wear=.1)
    for x, y in around(size, -.022, .25):
        b.add(nut(.0068, .0055), 'steel', m @ move(x, y, GLASS + .050))
    louvre(b, LOW @ move(0, .020, 0), 1.060, .200, 7)
    # Lamp in the slope: a cast tray, rods before the diffuser (viewing-wall.js lights it).
    q = HIGH @ move(0, .0, 0)
    b.add(plate(rect(1.200, .450, .045), .0440, .012, [rect(1.050, .312, .022)], closed=True), 'casting', q @ move(0, 0, -.002), wear=.06, dirt=.04)
    b.add(box(1.060, .322, .0030, .001), 'black', q)
    for k in range(9):
        b.add(tube([((k - 4) * .118, -.176, .030), ((k - 4) * .118, -.176, .056), ((k - 4) * .118, .176, .056), ((k - 4) * .118, .176, .030)], .0060, 7, radius=.012, steps=3, caps=False), 'steel', q, wear=.12)
    for y in (-.080, .080):
        b.add(tube([(-.530, y, .0615), (.530, y, .0615)], .0050, 7, caps=False), 'steel', q)
    screws(b, q @ move(0, 0, .042), [(x, y) for x in (-.560, -.19, .19, .560) for y in (-.196, .196)], .0085)


def pipes_above(b, lines):
    """A tray in the slope with pipes across it: saddles, unions, one valve."""
    q = HIGH
    b.add(plate(rect(1.250, .500, .050), .0220, .006, [rect(1.160, .420, .026)], closed=True), 'frame', q @ move(0, 0, -.002), wear=.10)
    b.add(box(1.170, .430, .0030, .001), 'black', q)
    screws(b, q @ move(0, 0, .020), [(x, y) for x in (-.602, -.20, .20, .602) for y in (-.230, .230)], .0080)
    for y, r, finish, join in lines:
        z = .024 + r
        b.add(tube([(-.560, y, -.004), (-.560, y, z), (.560, y, z), (.560, y, -.004)], r, 14, 'paint' if finish not in ('steel', 'copper') else 'metal', radius=r * 1.9, steps=5, caps=False), finish, q, wear=.14, dirt=.04)
        for x in (-.380, .380):
            b.add(lathe([(-.016, r), (-.016, r + .0045), (.016, r + .0045), (.016, r)], 14), 'steel', q @ move(x, y, z), wear=.1)
            b.add(box(.040, 2 * r + .040, z * .5 + .003, .003), 'girder', q @ move(x, y, -.001))
            for s in (-1, 1):
                b.add(nut(.0065, .0050), 'steel', q @ move(x, y + s * (r + .012), z * .5 + .002))
        if join is not None:
            b.add(lathe([(-.034, r), (-.034, r * 1.32), (-.026, r * 1.40), (-.006, r * 1.40), (-.003, r * 1.24), (.003, r * 1.24), (.006, r * 1.40), (.026, r * 1.40), (.034, r * 1.32), (.034, r)], 14), 'steel', q @ move(join, y, z), wear=.1)


def bay_a(b):
    plating(b, -RIB_, RIB_)
    louvre(b, LOW @ move(0, .020, 0), 1.060, .200, 7)
    pipes_above(b, ((-.130, .036, 'lagging', None), (-.020, .024, 'signal', .150), (.066, .019, 'steel', -.160), (.140, .024, 'teal', .060)))


def bay_b(b):
    """The way behind the plating: a hatch low down, a junction box and cables above."""
    plating(b, -RIB_, RIB_)
    shell.hatch(b, LOW @ move(-.205, .010, 0), .620, .420, 'ivory')
    louvre(b, LOW @ move(.430, .010, 0), .330, .300, 9)
    q = HIGH
    louvre(b, q @ move(-.330, 0, 0), .560, .330, 9)
    b.add(box(.360, .240, .070, .010), 'hull2', q @ move(.340, .020, -.001), wear=.20)
    b.add(plate(rect(.336, .216, .014), .006, .002, closed=True), 'ivory', q @ move(.340, .020, .068), wear=.08)
    screws(b, q @ move(.340, .020, .074), corners(.336, .216, .020), .0070)
    for k, (x, finish) in enumerate(((.230, 'rubber'), (.290, 'signal'), (.350, 'rubber'), (.410, 'rubber'))):
        b.add(lathe([(0, 0), (0, .0165), (.014, .0165), (.020, .0120), (.020, 0)], 10), 'steel', q @ move(x, .140, .036) @ turn('z', 90))
        b.add(rope([(x, .152, .036), (x, .190, .038), (x + .010 * (k - 1), .250, .034), (x + .024 * (k - 1), .330, .022), (x + .030 * (k - 1), .420, .014)], .0082, 7), finish, q)
    b.add(box(.260, .020, .036, .003), 'steel', q @ move(.330, .300, -.001), wear=.1)
    b.add(lathe([(0, 0), (0, .0230), (.0060, .0230), (.0075, .0200), (.0075, 0)], 16, 'paint'), 'signal', q @ move(.445, -.030, .073) @ UP)
    b.add(tube([(.505, -.080, -.004), (.505, -.080, .060), (.505, .120, .060), (.505, .120, -.004)], .0105, 8, radius=.020, steps=4, caps=False), 'rail', q @ move(.075, 0, 0), wear=.4)


def rib(b):
    """Pressed hull rib over a joint: flanges bolted to the plating, a raised back, plates across its two bends."""
    along_ = lambda t: frame((-t / 2, 0, 0), (0, 0, -1), (1, 0, 0))
    run = lambda d0, d1, t, c, finish, **more: b.add(plate([*section(d0), *section(d1)[::-1]], t, c, closed=True), finish, along_(t), **more)
    run(-.034, .010, .150, .003, 'ivory', wear=.03, dirt=.05)
    run(.004, .054, .066, .012, 'ivory', wear=.05, dirt=.04)
    run(.048, .062, .092, .004, 'ivory', wear=.10)
    for m, long, off in ((LOW, _low, 0), (frame((0, (KNEE_ + SHOULDER) / 2, 0), (1, 0, 0), (0, 0, 1)), SHOULDER - KNEE_, 0), (HIGH, _up, 0)):
        n = max(3, round(long / .19))
        for k in range(n):
            y = -long / 2 + (k + .5) * long / n
            if m is HIGH and y > long / 2 - .11:
                continue
            for x in (-.0590, .0590):
                b.add(nut(.0100, .0080), 'steel', m @ move(x, y, .0098) @ turn('z', k * 29 + x * 300))
    for (y, z), a, c in (((KNEE_, 0), n1, n2), ((SHOULDER, 0), n2, n3)):
        for normal, way in ((a, -1), (c, 1)):
            t = A(normal[1], -normal[0]) * way                             # along the plate, away from the bend (y, z)
            corner = A(y, z) + (a + c) / (1 + a @ c) * .062
            mid = corner + t * .085
            m = frame((0, mid[0], mid[1]), (1, 0, 0), (0, normal[0], normal[1]))
            b.add(plate(rect(.108, .140, .014), .0085, .003, closed=True), 'frame', m @ move(0, 0, -.001), wear=.12)
            screws(b, m @ move(0, 0, .0075), corners(.108, .140, .022), .0085)


def ends():
    left, right = Body('wallEndLeft', FINE, 96), Body('wallEndRight', FINE, 97)
    plating(right, -1.110, -.055)                         # (world -x is the reader's right: the tower on the right lies at its left)
    louvre(right, LOW @ move(-.560, .020, 0), .700, .200, 7)
    louvre(right, HIGH @ move(-.560, 0, 0), .640, .330, 9)
    plating(left, .055, .310)
    return left, right


def post(b, x0, x1, front, side):
    """The pillar that closes the wall against the ship's side: x0..x1, `side` tells which of its flanks looks along the wall."""
    w, deep, y0, y1 = x1 - x0, front + .040, -.150, 3.238
    b.add(box(w, y1 - y0, deep, .006, base=True), 'ivory', move((x0 + x1) / 2, (y0 + y1) / 2, -.040 + deep / 2), wear=.05, dirt=.05)
    flank = frame((x0 if side < 0 else x1, 0, front / 2), (0, 0, -side), (side, 0, 0))
    faces = [(flank, front / 2)] + ([(move((x0 + x1) / 2, 0, front), w / 2)] if w > .2 else [])
    for m, half in faces:
        for lo, hi in ((.170, 1.180), (1.192, 2.880)):
            b.add(plate(between(-half + .016, half - .016, lo, hi, .014), .0060, .002, closed=True), 'ivory', m @ move(0, 0, -.001), wear=.05)
            edge_screws(b, m @ move(0, 0, .0045), -half + .016, half - .016, lo, hi, .30, .0070, .022)
        b.add(plate(between(-half + .004, half - .004, .010, .150, .004), .0075, .002, closed=True), 'grip', m @ move(0, 0, -.001), wear=.08, dirt=.10)


def posts():
    left, right, lock = Body('wallPostLeft', FINE, 101), Body('wallPostRight', FINE, 102), Body('wallPostLock', FINE, 103)
    post(left, .280, .570, .860, -1)
    post(right, -1.370, -1.080, .860, 1)
    post(lock, -1.215, -1.080, .655, 1)                  # by the outer hatch the ship's own side comes further forward
    return left, right, lock


# ------------------------------------------------------------------------ what hangs on it
def bundle(b):
    """Five lines that come out of the hull and go back in: round their middle, 1.23 high."""
    h = .614
    for k, (r, finish) in enumerate(((.0220, 'teal'), (.0220, 'teal'), (.0170, 'steel'), (.0260, 'signal'), (.0170, 'rail'))):
        x = (-.150, -.090, -.034, .030, .092)[k]
        b.add(tube([(x, -h + .012 * k, -.006), (x, -h + .012 * k, .064), (x, h - .012 * k, .064), (x, h - .012 * k, -.006)], r, 12, 'metal' if finish == 'steel' else 'paint', radius=.055, steps=6, caps=False), finish, wear=.12, dirt=.05)
        for y in (-h + .012 * k, h - .012 * k):
            b.add(lathe([(-.001, 0), (-.001, r + .014), (.005, r + .014), (.009, r + .004), (.009, 0)], 14), 'steel', move(x, y, 0) @ UP)
    for y in (-.370, .010, .385):
        b.add(box(.330, .036, .012, .003), 'girder', move(-.028, y, .030), wear=.16)
        b.add(box(.330, .030, .010, .003), 'steel', move(-.028, y, .088), wear=.10)
        for x in (-.183, -.062, .063, .127):
            b.add(drum(.108, .0052, .001, 8, start=0), 'steel', move(x, y, -.003) @ UP)
            b.add(nut(.0095, .0070), 'steel', move(x, y, .0975))
    b.add(lathe([(-.030, .026), (-.030, .036), (-.020, .040), (.020, .040), (.030, .036), (.030, .026)], 14), 'steel', move(.030, .200, .064) @ turn('z', 90))
    b.add(drum(.030, .008, .001, 8), 'steel', move(.030, .200, .098) @ UP)
    b.add(torus(.034, .0060, 20, 7, 'paint'), 'signal', move(.030, .200, .130) @ UP, wear=.2)
    b.add(lathe([(-.008, 0), (-.008, .012), (.008, .012), (.010, .008), (.010, 0)], 12), 'steel', move(.030, .200, .130) @ UP)
    for a in (0, 90):
        b.add(box(.064, .008, .006, .001), 'signal', move(.030, .200, .130) @ turn('z', a))
    gauge(b, move(.092, -.180, .081), .034)


SLOTS = [(x, y, h) for x in (-.042, .042) for y, h in ((-.46, .13), (-.195, .30), (.195, .30), (.46, .13))]


def service(b):
    """Door to the wiring with a grille over and under it, beside it a column of narrow lamps."""
    m = move(.105, 0, 0)
    b.add(plate(rect(.660, 1.230, .030), .0140, .005, closed=True), 'hull2', m @ move(0, 0, -.001), wear=.18)
    shell.hatch(b, m @ move(0, 0, .012), .500, .500, 'ivory')
    for y in (-.440, .440):
        louvre(b, m @ move(0, y, .012), .500, .150, 5)
    screws(b, m @ move(0, 0, .013), corners(.660, 1.230, .020), .0070)
    b.add(tube([(.312, -.13, .010), (.312, -.13, .055), (.312, .13, .055), (.312, .13, .010)], .0080, 8, radius=.016, steps=4, caps=False), 'steel', m @ move(-.010, 0, 0))
    b.add(plate(rect(.190, 1.230, .024), .0560, .010, [rect(.036, h, .008, (x, y)) for x, y, h in SLOTS], closed=True), 'hull2', move(-.375, 0, -.001), wear=.24)
    b.add(box(.170, 1.200, .0040, .001), 'black', move(-.375, 0, .003))
    for y in (-.250, .250):                              # the lead between lamps and door
        b.add(box(.080, .052, .030, .005), 'girder', move(-.252, y, -.001), wear=.2)
    screws(b, move(-.375, 0, .054), [(x, y) for x in (-.076, .076) for y in (-.592, -.360, 0, .360, .592)], .0055)


def monitor(b):
    """Auxiliary navigation: a deep case with a round-cornered screen, speaker, three guarded switches, a selector, two lamps."""
    w, h, d = .960, .600, .145
    screen = (.615, .4215, .030, (-.1305, .0262))
    b.add(plate(rect(w, h, .030), d - .012, .010, closed=True), 'hull2', move(0, 0, -.002), wear=.20, dirt=.04)
    b.add(plate(rect(w - .020, h - .020, .026), .018, .005, [rect(*screen)], closed=True), 'bezel', move(0, 0, d - .018), wear=.16)
    b.add(plate(rect(screen[0] + .044, screen[1] + .044, .036, screen[3]), .012, .005, [rect(screen[0] - .006, screen[1] - .006, .030, screen[3])], closed=True), 'black', move(0, 0, d - .002))
    b.add(box(screen[0], screen[1], .0020, .0005), 'black', move(*screen[3], d - .0150))
    for x in (-1, 1):
        b.add(plate(rect(.040, .420, .010), .026, .005, closed=True), 'casting', frame((x * (w / 2 - .001), 0, .070), (0, 0, -x), (x, 0, 0)), wear=.2)
        screws(b, move(0, 0, d), [(x * .455, -.272), (x * .455, .272), (0, x * .272)], .0065)
    right = .330
    louvre(b, move(right, .178, d), .190, .100, 6)
    for k in range(3):
        c = move(right + (k - 1) * .066, .058, d)
        b.add(plate(rect(.046, .088, .008), .007, .002, closed=True), 'black', c @ move(0, 0, -.001))
        b.add(box(.030, .062, .020, .005), 'signal', c @ move(0, 0, .011) @ turn('x', 9 if k == 1 else -9), wear=.10)
        for s in (-1, 1):
            b.add(tube([(s * .021, -.044, .004), (s * .021, -.030, .030), (s * .021, .030, .030), (s * .021, .044, .004)], .0024, 5, radius=.008, steps=2, caps=False), 'steel', c)
    c = move(right - .052, -.082, d)
    b.add(lathe([(-.001, 0), (-.001, .037), (.004, .037), (.006, .034), (.006, 0)], 20), 'steel', c @ UP)
    b.add(lathe([(0, .026), (.018, .024), (.021, .021), (.021, 0)], 16, 'paint'), 'black', c @ move(0, 0, .005) @ UP)
    b.add(box(.050, .013, .013, .003), 'black', c @ move(0, 0, .027) @ turn('z', 38))
    for k in range(2):
        c = move(right + .020 + k * .064, -.082, d)
        b.add(plate(rect(.054, .072, .008), .010, .003, closed=True), 'steel', c @ move(0, 0, -.001))
        b.add(box(.040, .058, .014, .004), ('cream', 'rail')[k], c @ move(0, 0, .010))
    louvre(b, move(right, -.212, d), .190, .066, 4)
    louvre(b, move(0, -.408, 0), .740, .130, 5)
    for x in (-.30, .30):
        b.add(box(.060, .070, .010, .002), 'steel', move(x, -.306, -.001))
    b.add(tube([(-.36, .296, .090), (-.36, .390, .090), (-.36, .440, .050), (-.36, .470, -.010)], .0125, 9, 'paint', radius=.040, steps=4, caps=False), 'rubber')
    b.add(tube([(-.32, .296, .090), (-.32, .380, .090), (-.32, .430, .050), (-.32, .460, -.010)], .0090, 8, 'paint', radius=.036, steps=4, caps=False), 'signal')
    for x, r in ((-.36, .021), (-.32, .016)):
        b.add(lathe([(-.004, 0), (-.004, r), (.018, r), (.026, r * .75), (.026, 0)], 12), 'steel', move(x, .298, .090) @ turn('z', 90))


def bodies(work=None):
    out = []
    for name, make, seed in (('wallWindow', window, 91), ('wallPipework', bay_a, 92), ('wallHatch', bay_b, 93), ('wallRib', rib, 94), ('wallPipes', bundle, 95), ('wallService', service, 98), ('wallMonitor', monitor, 99)):
        b = Body(name, FINE, seed)
        make(b)
        out.append(b)
    return [*out, *ends(), *posts()], {}
