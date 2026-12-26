"""Three crops under the lamps, three plants of each, and the beds they stand in.

A leaf is one curved sheet, laid out along its midrib; veins, blisters and colour are painted by leafprint.py on a sheet of
three columns, one a crop. The plants are lit by the browser's grow lamps with a material of their own (src/obs/greens.js);
beds and back wall are plate like the rest of the ship. Origin of a plant: where it leaves its pot.
"""
from slidedoor import *
from joinery import dress, card, top
from kit import SHEET
from pack import HEIGHT
STAND = dress.HOOK
CROPS = ('lettuce', 'pakchoi', 'redleaf')
COLUMNS = len(CROPS)
# how wide the blade is along its length, as a part of its widest
FORMS = dict(
    lettuce=([0, .06, .18, .34, .52, .70, .84, .93, .98, 1], [.13, .13, .20, .44, .76, .97, 1, .82, .52, .22]),
    pakchoi=([0, .10, .30, .44, .50, .60, .74, .86, .95, 1], [.30, .27, .23, .24, .40, .82, 1, .88, .52, .12]),
    redleaf=([0, .06, .18, .34, .52, .70, .84, .93, .98, 1], [.13, .13, .19, .40, .72, .95, 1, .84, .56, .24]))
SPEC = dict(                                            # leaves, longest, half width, how upright (inner, outer), ruffle, cup
    lettuce=dict(leaves=17, long=.220, wide=.078, lean=(6, 48), droop=(12, 62), ruffle=.0115, waves=3.3, cup=.16, rows=23, across=8),
    pakchoi=dict(leaves=12, long=.255, wide=.054, lean=(4, 24), droop=(10, 58), ruffle=.0028, waves=2.2, cup=.30, rows=17, across=6),
    redleaf=dict(leaves=17, long=.205, wide=.074, lean=(6, 50), droop=(14, 66), ruffle=.0135, waves=3.9, cup=.14, rows=23, across=8))


def blade(rng, crop, age):
    """One leaf, growing up from the origin and leaning to +z. age: 0 the outermost, 1 the heart."""
    q = SPEC[crop]
    rows, across = q['rows'], q['across']
    long = q['long'] * (1 - .52 * age ** 1.25) * rng.uniform(.92, 1.08)
    wide = q['wide'] * (1 - .40 * age ** 1.2) * rng.uniform(.90, 1.10)
    lean, droop = (math.radians(q[k][1] + (q[k][0] - q[k][1]) * age ** .75 + rng.uniform(-5, 5)) for k in ('lean', 'droop'))
    phase, turns, twist, bow = rng.uniform(0, math.tau, 2), q['waves'] * rng.uniform(.85, 1.2), rng.uniform(-.25, .25), rng.uniform(-.10, .10)
    ruffle, cup = q['ruffle'] * rng.uniform(.75, 1.2) * (1 - .3 * age), q['cup'] + .30 * age
    lobes = rng.uniform(.10, .20) if crop == 'redleaf' else .045 if crop == 'lettuce' else 0
    ts = np.linspace(0, 1, rows + 1) ** .92
    P, y, z, was = [], 0., 0., 0.
    for t in ts:
        a = lean + droop * t ** 2.1
        y, z, was = y + math.cos(a) * (t - was) * long, z + math.sin(a) * (t - was) * long, t
        up, out = np.array([0, math.cos(a), math.sin(a)]), np.array([0, math.sin(a), -math.cos(a)])     # along the leaf, and off its upper face
        w = wide * float(np.interp(t, *FORMS[crop]))
        blade_ = max(0, min(1, (t - (.44 if crop == 'pakchoi' else .16)) / .30))
        for k in range(across + 1):
            s = 2 * k / across - 1
            e = abs(s)
            edge = 1 + lobes * blade_ * math.sin(turns * 1.7 * math.tau * t + phase[int(s > 0)]) * e ** 2
            wave = math.sin(turns * math.tau * t + phase[int(s > 0)]) + .45 * math.sin(turns * 2.3 * math.tau * t + 1.7 * phase[int(s < 0)])
            x = s * w * edge
            lift = cup * e ** 1.7 * w * (1.6 if blade_ == 0 else 1) + ruffle * blade_ * e ** 2.6 * wave * math.sin(math.pi * min(1, t * 1.02) ** .8 * .92 + .12) + twist * s * w * t
            p = np.array([x + bow * t * t * long, y, z]) + out * lift
            # the margin curls back a little where the ruffle runs over it
            P.append(p - up * (.10 * w * e ** 2 * (1 - t)))
    F, U = [], []
    col = CROPS.index(crop)
    uv = lambda i, k: ((col + .5 + (k / across - .5) * .96) / COLUMNS * SHEET, (1 - (.012 + ts[i] * .976)) * HEIGHT)
    for i in range(rows):
        for k in range(across):
            c = [(i, k), (i + 1, k), (i + 1, k + 1), (i, k + 1)]
            F.append(tuple(r * (across + 1) + n for r, n in c))
            U.append(np.array([uv(*n) for n in c]))
    return np.array(P), F, U


def plant(crop, n):
    b = Body(f'{crop}{n}', FINE, 180 + n)
    rng = np.random.default_rng(4100 + 97 * CROPS.index(crop) + 13 * n)
    q, start = SPEC[crop], rng.uniform(0, 360)
    count = q['leaves'] + int(rng.integers(-1, 2))
    stem = [((CROPS.index(crop) + .5) / COLUMNS * SHEET, .955 * HEIGHT)]
    p, f, _ = lathe([(-.012, 0), (-.012, .008), (.004, .0095), (.014, .006), (.018, 0)], 8)
    b.add((p, f, [np.array(stem * len(k)) for k in f]), 'leaf', STAND)
    for i in range(count):
        age = i / (count - 1)
        shape = blade(rng, crop, age)
        off = .0085 * (1 - .8 * age)
        tone = rng.uniform(.86, 1.08) * (1 + .10 * age)
        b.add(shape, 'leaf', turn('y', start + i * 137.5 + rng.uniform(-14, 14)) @ move(0, .001 + .009 * age, off), tint=(tone * rng.uniform(.95, 1.05), tone, tone * rng.uniform(.92, 1.05)))
    return b


SPOTS = [-1.08 + .37 * p for p in range(6)]
Z = -.59


def beds():
    """Three channels with lids; in each lid six baskets of rockwool. Behind them the wall that throws the light back."""
    b = Body('growBeds', FINE, 171)
    # Back wall: three fields between ribs, pale but not white.
    b.add(box(2.80, 2.42, .106, .004, base=True), 'girder', move(0, 1.270, -1.010))
    for y0, y1 in ((.095, .870), (.885, 1.490), (1.505, 2.440)):
        for x0, x1 in ((-1.385, -.008), (.008, 1.385)):
            panel(b, move(0, 0, -.952), between(x0, x1, y0, y1), .006, -.012, 'cab', corner=.018, edge=.004, cell=.24, wear=.03, rim=.24, dirt=.03)
            for px, py in corners(x1 - x0, y1 - y0, .030):
                b.add(nut(.0075, .005), 'steel', move((x0 + x1) / 2 + px, (y0 + y1) / 2 + py, -.9462) @ turn('z', px * 500))
    for i in range(3):
        y = 1.80 - .62 * i
        # trough: folded plate, deeper in the middle, a rolled lip in front
        prof = [(-.930, -.055), (-.900, -.072), (-.420, -.072), (-.396, -.050), (-.388, .040), (-.380, .048), (-.380, .060), (-.392, .066), (-.930, .066)]
        b.add(loft([[(x, y + h, z) for z, h in prof] for x in np.linspace(-1.320, 1.000, 9)]), 'tray2', wear=.10, dirt=.04)
        for x in (-1.322, 1.002):
            b.add(loft([[(x + d, y + h * 1.04, z + (.0 if z < -.6 else .003)) for z, h in prof] for d in (-.008, .008)]), 'olive', wear=.10)
        for x in (-.90, -.16, .58):                      # hangers to the back wall
            b.add(box(.030, .030, .090, .003, base=True), 'steel', move(x, y - .060, -.915))
        # lid with its six holes, two finger notches
        lid = plate(between(-1.306, .986, -.905, -.402, .012), .010, .003, [circle(.0445, 22, (x, Z)) for x in SPOTS], closed=True)
        b.add(lid, 'tray2', move(0, y + .065, 0) @ np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]]) @ np.diag([1, -1, 1, 1.]), wear=.06, dirt=.05)
        for k, x in enumerate(SPOTS):
            pot(b, move(x, y + .075, Z), 40 * i + k)
        # feed: a thin line along the back with a drop to every basket
        b.add(tube([(-1.290, y + .092, -.840), (.965, y + .092, -.840)], .0085, 9, 'paint', caps=True), 'basket')
        for x in SPOTS:
            b.add(box(.018, .024, .022, .003, base=True), 'basket', move(x + .020, y + .0875, -.840))
            b.add(tube([(x + .020, y + .092, -.838), (x + .020, y + .112, -.790), (x + .016, y + .108, -.680), (x + .010, y + .086, -.612)], .0028, 6, 'paint', radius=.03, steps=4, caps=False), 'basket')
        card(b, move(-1.130, y - .004, -.3905) @ turn('x', -4.5), .150, .062)
        for x in (-1.24, .92):
            b.add(nut(.0075, .006), 'steel', move(x, y - .004, -.3905) @ turn('x', -4.5))
    return b


def pot(b, m, seed):
    rng = np.random.default_rng(seed)
    b.add(lathe([(-.050, 0), (-.050, .030), (.001, .0425), (.001, .0500), (.004, .0510), (.0065, .0495), (.0065, .0410), (-.008, .0395), (-.008, 0)], 22, 'paint'), 'basket', m @ STAND)
    # a plug of rockwool, clay pebbles round it
    ring_ = [(.0165 * math.cos(a), .0165 * math.sin(a)) for a in np.linspace(0, math.tau, 10, endpoint=False)]
    b.add(loft([[(x * f + rng.uniform(-.0012, .0012), h, -z * f + rng.uniform(-.0012, .0012)) for x, z in ring_] for h, f in ((-.012, 1), (.004, 1.), (.009, .86))]), 'rockwool', m, tint=(.86, .95, .74))
    for k in range(17):
        a, r = k * math.tau / 11 + rng.uniform(-.2, .2), .0305 if k < 11 else .0235
        s = rng.uniform(.0052, .0076)
        b.add(lathe([(-s, 0), (-s * .6, s * .85), (s * .3, s), (s, 0)], 6, 'paint'), 'pebble', m @ move(r * math.cos(a), -.004 + (.0045 if k > 10 else 0) + rng.uniform(0, .002), r * math.sin(a)) @ turn('y', rng.uniform(0, 360)) @ turn('z', rng.uniform(0, 180)), tint=rng.uniform(.75, 1.25))


def crate():
    """What the harvest is carried in: a shallow slotted box, gripped by its ends at .06 above its floor."""
    b = Body('produceTray', FINE, 172)
    w, d = .432, .296
    b.add(plate(soft.rounded(w - .012, d - .012, .022), .006, .001, closed=True), 'basket', top(0, 0, 0))
    ring_ = soft.rounded(w, d, .028, 4)
    wall = lambda f, y: [(x * f, y, z * f) for x, z in ring_]
    skin = lambda a, c, t: loft([wall(1, a), wall(1, c), wall(1 - t, c), wall(1 - t, a), wall(1, a)], closed=False)
    b.add(skin(.0, .022, .030), 'basket')
    b.add(skin(.060, .080, .034), 'basket')
    for k, (x, z) in enumerate(soft.spaced(ring_, .036)):
        b.add(box(.012, .044, .012, .002, base=True), 'basket', move(x * .984, .041, z * .984))
    return b


def bodies():
    return [*[plant(crop, n) for crop in CROPS for n in range(3)], beds(), crate()]
