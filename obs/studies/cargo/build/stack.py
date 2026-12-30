"""The restrained cargo beside the stairs of LEVEL 3: three transport cases on a steel pallet, posts, net and belts.

Metres in the stack's own frame: x from its middle (11.78 in the cabin), y up from the deck, z the cabin's own (the viewer at +z).
Places, sizes and colours are those of the plain stack in src/obs/cargo-bay.js, which stays for when the file is missing; the
labels are put on by that file. What the net and the belts lie on is listed in `solids()`: net.py hangs them over that.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../fittings/build'))
from soft import *
from joinery import screws, side, top
shop.kit.FINISH.update(
    caserations=(0x5c5f51, .04, .60, .16, .06), casewater=(0x35544b, .04, .58, .16, .06), caseparts=(0x665c45, .04, .60, .16, .06), casedark=(0x2a2d29, .10, .58, .12, .12), well=(0x121513, 0, .85, 0, .10),
    palletsteel=(0x31342d, .14, .60, .16, .16), poststeel=(0x2c2f2b, .15, .56, .12, .10), hardware=(0x70716a, 1, .44, 0, .16), buckleblack=(0x272a27, .55, .46, .04, .10),
    netweb=(0x857a5c, 0, .95, 0, .02), beltweb=(0x453d2b, 0, .95, 0, .02), stitch=(0xa1956f, 0, .95, 0, .02))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
REACH = .45

FRONT = -.152                                            # the painted face of all three cases
CASES = [dict(name='rations', w=1.235, d=.840, finish='caserations'), dict(name='water', w=1.235, d=.920, finish='casewater'), dict(name='parts', w=1.080, d=.815, finish='caseparts')]
for k_, c_ in enumerate(CASES):
    c_['y'] = .323 + k_ * .435                           # the middle; foot at y - .195, top of the lid at y + .2065
FOOT, SEAM, LIDTOP = -.195, .150, .2065
DECK, BEARER = .1075, .1288                              # top of the pallet, top of the two bearers on it
POST = dict(x=.788, z=-.610, y0=.045, y1=1.545)
TIES = (.150, .790, 1.435)                               # where the net is hooked to the posts
RING = dict(r=.0300, wire=.0055, jaw=-.525, pull=(-.545, .838))   # hangs in its jaw at that z, drawn towards the net (x, z)
BELTS = [dict(x=-.427, buckle=.650), dict(x=.427, buckle=.970)]
LATCH, HANDLE, LABEL = (.33, .135), (.265, .066, .090), (.346, .181, -.071)


def solids():
    """Rounded boxes (lowest corner, highest corner, radius) the webbing may not enter."""
    out = []
    for c in CASES:
        y, w, back = c['y'], c['w'], FRONT - c['d']
        out.append(((-w / 2 - .005, y + FOOT, back), (w / 2 + .005, y + SEAM, FRONT + .005), .022))
        out.append(((-w / 2 - .013, y + SEAM + .004, back - .010), (w / 2 + .013, y + LIDTOP, FRONT + .011), .016))
        for s in (-1, 1):
            out.append(((s * w * LATCH[0] - .038, y + LATCH[1] - .062, FRONT - .02), (s * w * LATCH[0] + .038, y + LATCH[1] + .058, FRONT + .0195), .006))
        out.append(((-LABEL[0] / 2, y + LABEL[2] - LABEL[1] / 2, FRONT - .02), (LABEL[0] / 2, y + LABEL[2] + LABEL[1] / 2, FRONT + .0125), .003))
    out.append(((-.785, 0, -1.190), (.785, DECK, -.110), .006))
    return out


# -------------------------------------------------------------------- the cases
def dented(m, dents):
    """A flat sheet somebody has set things against: soft dents (x, y, how wide, how deep)."""
    def place(s, t, h):
        z = h - sum(d * math.exp(-((s - x) ** 2 + (t - y) ** 2) / r ** 2) for x, y, r, d in dents)
        return m[:3, 3] + m[:3, :3] @ A(s, t, z)
    return place


def swage(b, m, w, h, high, finish, **more):
    """A rib pressed out of the sheet, soft at its ends."""
    r = min(w, h) / 2
    n = min(w, h)
    stack(b, m, [(-.002, w + .006, h + .006, r + .002), (high * .45, w - .002, h - .002, r - .001), (high * .88, w - n * .38, h - n * .38, n * .30), (high, w - n * .70, h - n * .70, n * .14)], finish, 3, **more)


def post_guard(b, w, y, s, z, finish='casedark'):
    """Folded steel angle over an upright edge, riveted to both faces."""
    h, m = SEAM - FOOT - .006, y + (SEAM + FOOT) / 2
    x, t = s * w / 2, .0045
    # its section in x, z: along the front, round the corner, back along the side
    line = [(x - s * .062, FRONT), (x - s * .062, FRONT + t), (x - s * .012, FRONT + t)] + [(x - s * (.012 - (.012 + t) * math.sin(a)), FRONT - .012 + (.012 + t) * math.cos(a)) for a in np.linspace(.3, math.pi / 2 - .3, 4)] + [(x + s * t, FRONT - .012), (x + s * t, FRONT - .058), (x, FRONT - .058), (x - s * .010, FRONT - .010)]
    rings = [[(px, yy, pz) for px, pz in line] for yy in (m - h / 2, m - h / 2 + .10, m, m + h / 2 - .10, m + h / 2)]
    b.add(loft(rings), finish, wear=.104, dirt=.05)
    for k in range(4):
        yy = m + (k - 1.5) * h * .27
        for q in (move(x - s * .040, yy, FRONT + t), side(x + s * t, yy, FRONT - .036, s)):
            b.add(lathe([(-.001, .0060), (.0012, .0058), (.0032, 0)], 7), 'hardware', q @ UP)


def latch(b, x, y, finish):
    """Draw latch across the seam: a dished plate, the lever, its loop over the keeper on the lid."""
    m = move(x, y + LATCH[1], FRONT)
    b.add(plate(rounded(.074, .076, .010, 3, (0, -.022)), .0062, .0016, closed=True), 'casedark', m, wear=.1)
    for sx in (-1, 1):
        b.add(box(.0050, .050, .012, .0018), 'hardware', m @ move(sx * .0245, -.020, .003))
        for sy in (-.050, .006):
            b.add(lathe([(0, .0042), (.0012, .0040), (.0027, 0)], 6), 'hardware', m @ move(sx * .0315, sy, .0060) @ UP)
    b.add(drum(.054, .0032, .0008, 8, start=-.027), 'hardware', m @ move(0, -.002, .0105))
    rows = []
    for py, lift in ((-.0560, .0050), (-.0530, .0052), (-.040, .0066), (-.020, .0086), (-.004, .0100), (.004, .0098)):
        rows.append([(px, py, lift + pz) for px, pz in ((-.0205, 0), (-.0195, .0032), (-.010, .0046), (.010, .0046), (.0195, .0032), (.0205, 0))])
    b.add(loft(rows), 'hardware', m, tint=1.0, wear=.04)
    b.add(plate(rounded(.022, .009, .004, 3, (0, -.044)), .0016, .0004, closed=True), 'well', m @ move(0, 0, .0092) @ turn('x', 6))
    b.add(tube([(-.017, -.004, .0125), (-.017, .036, .0135), (.017, .036, .0135), (.017, -.004, .0125)], .0024, 7, radius=.007, steps=3), 'hardware', m)
    k = move(x, y + SEAM + .031, FRONT + .009)                # keeper on the lid's lip
    b.add(plate(rounded(.052, .034, .006, 3), .0036, .0012, closed=True), 'casedark', k, wear=.12)
    b.add(loft([[(px, py, pz) for py, pz in ((-.010, .002), (-.004, .0075), (.0040, .0100), (.0075, .0080), (.0050, .002))] for px in (-.014, .014)]), 'hardware', k)


def grip_well(b, m, w, h, finish, deep=.044):
    """A sunk grip: a pressed rim, dark walls, a bar with a sleeve worn smooth."""
    b.add(plate(rounded(w + .026, h + .026, .022, 4), .0046, .0020, [rounded(w, h, .014, 4)], closed=True), finish, m @ move(0, 0, -.0006), wear=.096)
    ring = lambda z, k=0.: [(px, py, z) for px, py in rounded(w - k, h - k, .014, 4)]
    P, F, _ = loft([ring(.003), ring(-.012), ring(-.030, .004), ring(-deep, .014)], closed=False)
    b.add((P, [f[::-1] for f in F], None), finish, m, tint=.80, dirt=.10)
    b.add(plate(rounded(w - .010, h - .010, .010, 4), .002, .0004, closed=True), finish, m @ move(0, 0, -deep - .0016), tint=.62, dirt=.12)
    half, bar = w * .36, -.0105
    for s in (-1, 1):
        b.add(box(.016, .026, .030, .004), 'hardware', m @ move(s * (half + .006), 0, -deep), wear=.04)
    b.add(drum(half * 2 + .010, .0062, .001, 10, start=-half - .005), 'hardware', m @ move(0, 0, bar - .004))
    b.add(lathe([(-half + .010, .0062), (-half + .012, .0098), (-half + .026, .0108), (0, .0114), (half - .026, .0108), (half - .012, .0098), (half - .010, .0062)], 12, 'paint'), 'rubber', m @ move(0, 0, bar - .004), tint=1.3)


def case(b, c, seed):
    rng = np.random.default_rng(seed)
    w, d, y, finish = c['w'], c['d'], c['y'], c['finish']
    mid, back = FRONT - d / 2, FRONT - d
    up = frame((0, 0, mid), (1, 0, 0), (0, 1, 0))
    low, high = y + FOOT, y + SEAM
    # The box inside its skin, and a dark gasket in the seam.
    hw, hh = HANDLE[0], HANDLE[1]
    b.add(box(w - .030, high - low - .008, d - .120, .006, base=True), 'casedark', move(0, (low + high) / 2, mid - .030))
    stack(b, up, [(high - .006, w - .008, d - .008, .024), (high + .012, w - .008, d - .008, .024)], 'well', 4)
    # Front sheet with the hole for the grip.
    tall, cy = high - low, (high + low) / 2
    hole = rounded(hw, hh, .014, 4, (0, y + HANDLE[2] - cy))
    dents = [(rng.uniform(-w * .42, w * .42), rng.uniform(-tall * .40, tall * .25), rng.uniform(.018, .042), rng.uniform(.0012, .0032)) for _ in range(5)]
    dents = [q for q in dents if abs(q[0]) > LABEL[0] / 2 + .05]
    panel(b, dented(move(0, cy, FRONT), dents), rect(w - .008, tall - .002), 0, -.020, finish, [hole], corner=.010, edge=.003, cell=.070, wear=.04, rim=.187, dirt=.02)
    grip_well(b, move(0, y + HANDLE[2], FRONT), hw, hh, finish)
    # Rails folded out of the sheet along the foot and under the seam; pressed ribs between.
    for s in (-1, 1):
        inner = hw / 2 + .020
        for (x0, x1, yy, hy) in ((inner, w / 2 - .064, y + SEAM - .017, .024),):
            strip(b, move(s * (x0 + x1) / 2, yy, FRONT - .0005), x1 - x0, hy, .0052, finish, 'paint', 8, wear=lambda t: .10 + .06 * math.sin(t * 9))
        for dx in (-.026, .026):
            swage(b, move(s * (w * .23 + dx), y - .058, FRONT), .026, .205, .0085, finish, wear=.104)
    strip(b, move(0, low + .017, FRONT - .0005), w - .126, .032, .0056, finish, 'paint', 14, wear=lambda t: .17 + .07 * math.sin(t * 13 + seed), dirt=.10)
    # Holder of the label: a tray on four rivets.
    q = move(0, y + LABEL[2], FRONT)
    b.add(plate(rounded(LABEL[0] + .030, LABEL[1] + .022, .010, 3), .0040, .0014, closed=True), 'casedark', q @ move(0, 0, -.0004), wear=.08)
    # Ends: a sheet with a grip of its own, ribs beside it.
    for s in (-1, 1):
        e = side(s * w / 2, cy, mid, s)
        dents = [(rng.uniform(-d * .36, d * .36), rng.uniform(-tall * .35, tall * .3), rng.uniform(.020, .045), rng.uniform(.0014, .0034)) for _ in range(3)]
        gh = (.190, .070)
        panel(b, dented(e, dents), rect(d - .010, tall - .002), 0, -.018, finish, [rounded(*gh, .014, 4, (0, .070))], corner=.010, edge=.003, cell=.100, wear=.04, rim=.187, dirt=.03)
        grip_well(b, e @ move(0, .070, 0), *gh, finish, .040)
        for dx in (-.235, -.180, .180, .235):
            swage(b, e @ move(dx, -.010, 0), .026, .225, .0060, finish, wear=.104)
        strip(b, e @ move(0, -tall / 2 + .017, -.0005), d - .124, .032, .0050, finish, 'paint', 10, wear=lambda t: .15 + .06 * math.sin(t * 11), dirt=.10)
        post_guard(b, w, y, s, FRONT)
        # (the rear angle: only its side can be seen)
        b.add(box(.0060, tall - .006, .058, .0012), 'casedark', move(s * (w / 2 + .0030), cy, back + .030), wear=.104)
    panel(b, frame((0, cy, back), (-1, 0, 0), (0, 0, -1)), rect(w - .008, tall - .002), 0, -.018, finish, corner=.010, edge=.003, cell=.30)
    b.add(plate(rect(w - .010, d - .010, .010), .004, .001, closed=True), 'casedark', frame((0, low + .004, mid), (1, 0, 0), (0, -1, 0)))
    # Lid: a deep drawn tray with a rolled lip, a stacking ridge and ribs along its top.
    lw, ld, t0 = w + .026, d + .021, y + SEAM + .004
    lm = frame((0, 0, mid + .0005), (1, 0, 0), (0, 1, 0))
    top_ = y + LIDTOP - .0060
    stack(b, lm, [(t0, lw - .004, ld - .004, .026), (t0 + .001, lw + .000, ld + .000, .028), (t0 + .012, lw, ld, .028), (t0 + .0145, lw - .0050, ld - .0050, .026), (top_ - .012, lw - .0060, ld - .0060, .026), (top_ - .0035, lw - .0125, ld - .0125, .024), (top_ - .0004, lw - .0235, ld - .0235, .021), (top_ - .0080, lw - .030, ld - .030, .018)], finish, 5, wear=.02, dirt=.02)
    tm = top(0, top_, mid + .0005)
    dents = [(rng.uniform(-w * .4, w * .4), rng.uniform(-d * .42, d * .42), rng.uniform(.025, .055), rng.uniform(.0015, .0040)) for _ in range(6)]
    panel(b, dented(tm, dents), rect(lw - .024, ld - .024), .0004, -.004, finish, corner=.018, edge=.001, cell=(ld - .024) / 8 + 1e-5, wear=.048, rim=.066, dirt=.05)
    ridge = lambda k: rounded(lw - .070 - 2 * k, ld - .070 - 2 * k, .040 - k, 5)
    b.add(plate(ridge(0), .0060, .0030, [ridge(.018)], closed=True), finish, tm, wear=.16)
    for k in range(4):
        swage(b, tm @ move(0, (k - 1.5) * ld * .19, 0), lw * .66, .030, .0055, finish, wear=.136)
    for s in (-1, 1):
        latch(b, s * w * LATCH[0], y, finish)
        for yy in (-1, 1):                               # runners that stand between the ridges of the case below
            if low > .2:
                b.add(box(.070, .0390, d * .30, .005, base=True), 'casedark', move(s * w * .30, low - .0150, mid + yy * d * .28), wear=.12)


# -------------------------------------------------------------- pallet and posts
def pallet(b):
    w, d, z = 1.570, 1.080, -.650
    fork = [rounded(.180, .056, .010, 3, (s * .300, .000)) for s in (-1, 1)]
    for m in (move(0, .055, z + d / 2), frame((0, .055, z - d / 2), (-1, 0, 0), (0, 0, -1))):
        panel(b, m, rect(w - .150, .098), 0, -.012, 'palletsteel', fork, corner=0, edge=.003, cell=.060, wear=.136, rim=.275, dirt=.10)
        for s in (-1, 1):                                # sleeves for the forks
            ring = lambda k: [(px, py, k) for px, py in rounded(.180, .056, .010, 3, (s * .300, 0))]
            P, F, _ = loft([ring(-.001), ring(-.05), ring(-.16)], closed=False)
            b.add((P, [f[::-1] for f in F], None), 'palletsteel', m, tint=.8, dirt=.2)
            b.add(plate(rect(.196, .070), .002, .0004, closed=True), 'well', m @ move(s * .300, 0, -.160))
    for s in (-1, 1):
        panel(b, side(s * w / 2, .055, z, s), rect(d - .150, .098), 0, -.012, 'palletsteel', corner=0, edge=.003, cell=.080, wear=.136, rim=.275, dirt=.10)
        for t in (-1, 1):                                # cast corners
            stack(b, frame((s * (w / 2 - .0375), .003, z + t * (d / 2 - .0375)), (1, 0, 0), (0, 1, 0)), [(0, .074, .074, .012), (.004, .080, .080, .015), (.098, .080, .080, .015), (.1060, .072, .072, .012)], 'palletsteel', 3, tint=1.08, wear=.2, dirt=.06)
    panel(b, top(0, DECK - .002, z), rect(w - .012, d - .012), 0, -.010, 'palletsteel', corner=.012, edge=.002, cell=.075, wear=.088, rim=.165, dirt=.12)
    treads = []                                          # raised in what can be seen of the deck
    for row, zz in enumerate(np.arange(-.1235, -.150, -.0125)):
        treads += [(x, zz, i + row) for i in range(60) if abs(x := -.742 + i * .0252 + (row % 2) * .0126) < .728]
    for s in (-1, 1):
        treads += [(s * (.690 + col * .0215), zz, i + col) for i in range(34) for col in range(4) if abs((zz := -.200 - i * .0262 - (col % 2) * .0131) - POST['z']) > .075 and zz > -1.14]
    P, F = [], []
    for x, zz, k in treads:
        c = math.sqrt(.5) * (1 if k % 2 else -1)
        n = len(P)
        for u, v, h in ((.0085, .0024, -.0004), (.0062, .0009, .0020)):
            P += [(x + c * (a * u - e * v), zz + math.sqrt(.5) * (a * u + e * v) * 1. if c > 0 else zz + (-c) * (-a * u - e * v), DECK - .002 + h) for a, e in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        F += [(n + j, n + (j + 1) % 4, n + 4 + (j + 1) % 4, n + 4 + j) for j in range(4)] + [(n + 4, n + 5, n + 6, n + 7)]
    P = np.array(P)[:, [0, 2, 1]]                        # (x, z, y) as they were laid out
    F = [f if np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]) @ (P[f[0]] - P[[4 * (f[0] // 8) * 2 + q for q in range(8)]].mean(0) + (0, .001, 0)) > 0 else f[::-1] for f in F]
    b.add((P, F, None), 'palletsteel', wear=.28)
    for x in (-.48, .48):
        panel(b, top(x, BEARER, z), rect(.075, .890), 0, -.022, 'hardware', corner=0, edge=.003, cell=.12, wear=.08, dirt=.1, band='metal')


def lashing(b, m):
    """Folding ring in a pan, on m's face."""
    b.add(plate(rounded(.064, .046, .008, 3), .0050, .0018, closed=True), 'hardware', m @ move(0, 0, -.001), wear=.08)
    for s in (-1, 1):
        b.add(nut(.0055, .0040), 'hardware', m @ move(s * .024, -.014, .004))
    b.add(box(.030, .012, .012, .003), 'hardware', m @ move(0, -.006, .003))


def post(b, s):
    x, z, y0, y1 = s * POST['x'], POST['z'], POST['y0'], POST['y1']
    h = y1 - y0
    slots = [rounded(.0150, .046, .0070, 3, (0, yy)) for yy in np.arange(-h / 2 + .065, h / 2 - .04, .1000)]
    m = move(x, (y0 + y1) / 2, z)
    panel(b, m @ move(0, 0, .035), rounded(.052, h, .004, 2), 0, -.0045, 'poststeel', slots, corner=0, edge=.0012, cell=.10, wear=.12, rim=.22, dirt=.06)
    for t in (-1, 1):
        panel(b, m @ frame((t * .026, 0, 0), (0, 0, -t), (t, 0, 0)), rect(.068, h), 0, -.0045, 'poststeel', corner=0, edge=.0012, cell=.12, wear=.104, rim=.22, dirt=.06)
    b.add(box(.044, h - .010, .003, .0008), 'well', m @ move(0, 0, .010))
    b.add(box(.050, .006, .066, .0015, base=True), 'poststeel', move(x, y1 - .003, z), wear=.16)
    # A foot welded to the pallet's side, with two bolts.
    b.add(box(.013, .090, .150, .003, base=True), 'poststeel', move(s * .7895, .055, z), wear=.12)
    for t in (-1, 1):
        b.add(nut(.0105, .0085), 'hardware', side(s * .796, .055, z + t * .057, s))


def tie(b, s, y):
    """Fitting locked into the slots, a ring in its jaw."""
    x, z = s * POST['x'], POST['z'] + .035
    stack(b, move(x, y, z), [(-.001, .066, .112, .010), (.012, .066, .112, .010), (.020, .056, .100, .009), (.040, .044, .060, .008), (.062, .034, .040, .008), (.066, .028, .034, .006)], 'buckleblack', 3, wear=.12)
    for t in (-1, 1):
        b.add(nut(.0085, .0065), 'hardware', move(x, y + t * .042, z + .0165))
    b.add(plate(rounded(.020, .030, .004, 2, (0, .040)), .010, .003, closed=True), 'signal', move(x, y, z + .018) @ turn('x', -12) @ move(0, -.008, 0), tint=.86)
    # The ring hangs through the jaw, upright, in the plane it is pulled in.
    c = (ring_touch(s, y) + A(x, y, RING['jaw'])) / 2
    b.add(torus(RING['r'], RING['wire'], 26, 8), 'hardware', frame(c, (RING['pull'][1], 0, -s * RING['pull'][0]), (0, 1, 0)))


def ring_touch(s, y):
    """Where a loop of strap lies in the ring of a post."""
    return A(s * (POST['x'] + 2 * RING['r'] * RING['pull'][0]), y, RING['jaw'] + 2 * RING['r'] * RING['pull'][1])


# ------------------------------------------------------------------- buckles
def ratchet(b, m):
    """Ratchet buckle lying on its belt, m's y along the belt: cheeks, drum, toothed wheels, the lever laid flat."""
    for s in (-1, 1):
        cheek = [(-.076, .002), (.070, .002), (.076, .008), (.070, .020), (.020, .026), (-.030, .026), (-.070, .014)]
        b.add(plate(cheek, .0034, .0008, closed=True), 'buckleblack', m @ frame((s * .0335 - .0017, 0, 0), (0, 1, 0), (1, 0, 0)), wear=.12)
        b.add(lathe([(-.0018, 0), (-.0018, .0165), *[(-.0018 + .0036 * k, .0165) for k in (1,)], (.0018, 0)], 16), 'hardware', m @ move(s * .0290, .030, .016))
        lever = [(-.080, .018), (.034, .020), (.044, .028), (.034, .037), (-.060, .036), (-.082, .030)]
        b.add(plate(lever, .0034, .0008, closed=True), 'buckleblack', m @ frame((s * .0395 - .0017, 0, 0), (0, 1, 0), (1, 0, 0)), wear=.144)
        b.add(nut(.0085, .0048), 'hardware', m @ frame((s * .0412, .030, .027), (0, 1, 0), (s, 0, 0)))
    b.add(drum(.078, .0068, .001, 12, start=-.039), 'hardware', m @ move(0, .030, .016))
    b.add(drum(.060, .0125, .002, 14, 'paint', start=-.030), 'beltweb', m @ move(0, .030, .017))
    b.add(drum(.066, .0050, .001, 9, start=-.033), 'hardware', m @ move(0, -.064, .010))
    # Lever: a folded plate with a grip at its end, the release bar under it.
    b.add(loft([[(px, yy, zz) for px, zz in ((-.0375, .0290), (-.0375, .0345), (-.030, .0370), (.030, .0370), (.0375, .0345), (.0375, .0290))] for yy in (-.062, -.040, -.010, .012)]), 'buckleblack', m, wear=.136)
    b.add(lathe([(-.041, 0), (-.041, .0065), (-.038, .0085), (.038, .0085), (.041, .0065), (.041, 0)], 12, 'paint'), 'buckleblack', m @ move(0, -.076, .0305), wear=.12)
    b.add(plate(rounded(.046, .017, .004, 3), .0032, .001, closed=True), 'hardware', m @ move(0, -.030, .0362), wear=.04)


def hook(b, m):
    """Flat hook on a belt's end; m's y runs up the belt, the ring lies at its origin."""
    b.add(loft([[(px, yy, zz) for px, zz in ((-half, z0), (-half, z0 + .0045), (half, z0 + .0045), (half, z0))] for yy, half, z0 in ((.052, .0310, .0005), (.040, .0310, .0005), (.022, .0200, .0010), (.004, .0165, .0025), (-.010, .0165, .0025), (-.018, .0150, -.0030), (-.016, .0140, -.0090))]), 'hardware', m, wear=.04)
    b.add(drum(.066, .0045, .001, 9, start=-.033), 'hardware', m @ move(0, .046, .0032))


def bodies(net=None):
    b = Body('cargoStack', FINE, 210)
    pallet(b)
    for k, c in enumerate(CASES):
        case(b, c, 31 + k)
    for s in (-1, 1):
        post(b, s)
        for y in TIES:
            tie(b, s, y)
    out = [b]
    if net is not None:
        import webbing
        out.append(webbing.sew(b, net))
    return out
