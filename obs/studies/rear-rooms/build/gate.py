"""The eight-sided frame round the way into the rear rooms: the outline, the measures and the stripes of
src/obs/gate-frame-finish.js, made as a thing of its own. x from the gate's middle, y from its deck, z the cabin's.
"""
from common import *
shop.kit.FINISH.update(gateivory=(0xe8dfcb, 0, .62, .16, .05), gatered=(0xc0402a, 0, .60, .16, .05), revealpale=(0xbcae93, .08, .50, .10, .05), revealdark=(0x8e806a, .08, .50, .10, .05),
                       topPale=(0xf4e6cd, .04, .55, .08, .04), topDark=(0xd9c5a6, .04, .55, .08, .04), footPale=(0x55575a, .20, .50, .10, .05), footDark=(0x3e4043, .20, .50, .10, .05))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

WIDE, HIGH_, BOTTOM, MIDDLE, SCALE_ = 1.82, 2.42, .10, 1.31, .97      # bulkhead-gate-layout.js; the frame is set in at 97 %
FRONT_, BACK_, PITCH = -1.340, -1.980, .48
SEAT = move(0, MIDDLE, 0) @ np.diag([SCALE_, SCALE_, 1., 1.])


def outline(width, height, bottom):
    cut, w, lo = min(width * .19, height * .18), width / 2, bottom - MIDDLE
    hi = lo + height
    return [(-w + cut, lo), (w - cut, lo), (w, lo + cut), (w, hi - cut), (w - cut, hi), (-w + cut, hi), (-w, hi - cut), (-w, lo + cut)]


OPEN_ = outline(WIDE, HIGH_, BOTTOM)
OUTER = outline(WIDE + .30, HIGH_ + .24, BOTTOM - .12)
SEAL = outline(WIDE + .09, HIGH_ + .09, BOTTOM - .045)


def halves(poly, level, value):
    """A polygon cut by a line: what lies below, what lies above."""
    low, high = [], []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        a, c = value(p) - level, value(q) - level
        (low if a <= 0 else high).append(p)
        if a * c < 0:
            cut = tuple(np.asarray(p) + (np.asarray(q) - np.asarray(p)) * (a / (a - c)))
            low.append(cut)
            high.append(cut)
    return low, high


def frame_(b):
    """One folded sheet with a rolled outer edge; its stripes are cut into it, so that the paint ends sharply and chips like paint."""
    outer, opening = np.array(OUTER), np.array(OPEN_)
    rows = [(0, -.070, .10), (0, -.0090, .26), (.012, -.0030, .34), (.045, 0, .24), (.20, 0, .03), (.45, 0, .0), (.74, 0, .06)]
    made = dict(gateivory=([], [], [], []), gatered=([], [], [], []))
    stripe = lambda p: p[0] - (p[1] + MIDDLE)
    rng = np.random.default_rng(4)
    for k in range(8):
        a, c = k, (k + 1) % 8
        long = float(np.linalg.norm(outer[c] - outer[a]))
        n, shift = max(2, round(long / .16)), rng.integers(0, 380)
        band = np.r_[0, np.cumsum([math.hypot((s1 - s0) * .15, z1 - z0) for (s0, z0, _), (s1, z1, _) in zip(rows, rows[1:])])]
        def at(i, j):                                    # x, y, z, along, across, wear
            s, z, w = rows[j]
            p, q = outer[a] + (opening[a] - outer[a]) * s, outer[c] + (opening[c] - outer[c]) * s
            return (*(p + (q - p) * i / n), FRONT_ + z, long * i / n * 384 + shift, 270 + band[j] * 384, w)
        for i in range(n):
            for j in range(len(rows) - 1):
                todo = [[at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]]
                while todo:
                    q = todo.pop()
                    lo, hi = min(map(stripe, q)), max(map(stripe, q))
                    level = (math.floor(lo / (PITCH / 2) + 1e-7) + 1) * PITCH / 2
                    if level < hi - 1e-7:
                        todo += [h for h in halves(q, level, stripe) if len(h) > 2]
                        continue
                    red = math.floor((lo + hi) / 2 / (PITCH / 2)) % 2 == 0
                    P, F, U, W = made['gatered' if red else 'gateivory']
                    F.append(tuple(range(len(P), len(P) + len(q))))
                    P += [p[:3] for p in q]
                    U.append(np.array([p[3:5] for p in q]))
                    W.append(np.array([p[5] for p in q]))
    for finish, (P, F, U, W) in made.items():
        P, back = np.unique(np.round(np.array(P), 6), axis=0, return_inverse=True)
        back = back.ravel()
        b.add((P, [tuple(int(back[i]) for i in f) for f in F], U), finish, SEAT, wear=W, dirt=.02)


def gate():
    b = Body('gateFrame', FINE, 211)
    frame_(b)
    m = SEAT @ move(0, 0, FRONT_)
    # The gasket: a round-shouldered rubber with a lip towards the opening.
    b.add(plate(SEAL, .0275, .009, [OPEN_], closed=True), 'rubber', m @ move(0, 0, -.0035))
    mid = [tuple((np.array(p) + np.array(q)) / 2) for p, q in zip(OUTER, SEAL)]
    for i in range(8):
        p, q = np.array(mid[i]), np.array(mid[(i + 1) % 8])
        for t in (.18, .82):
            c = m @ move(*(p + (q - p) * t), 0)
            b.add(lathe([(-.001, 0), (-.001, .0330), (.0030, .0330), (.0042, .0315), (.0042, 0)], 20), 'steel', c @ UP, wear=.05)
            b.add(nut(.0240, .0185), 'steel', c @ move(0, 0, .0040) @ turn('z', i * 37 + t * 50))
            b.add(lathe([(0, .0125), (.0065, .0125), (.0082, .0108), (.0082, 0)], 12), 'steel', c @ move(0, 0, .0205) @ UP)
    # Hand holds, one each side.
    for s in (-1, 1):
        c = m @ move(s * .930, -.050, 0)
        b.add(plate(rect(.078, .672, .014), .030, .006, closed=True), 'bezel', c @ move(0, 0, -.001), wear=.16)
        b.add(plate(rect(.050, .560, .010), .006, .002, closed=True), 'black', c @ move(0, 0, .0285))
        b.add(tube([(0, -.205, .030), (0, -.205, .082), (0, .205, .082), (0, .205, .030)], .0150, 12, 'metal', radius=.026, steps=5, caps=False), 'steel', c, wear=.10)
        for y in (-.205, .205):
            b.add(lathe([(0, 0), (0, .0240), (.0050, .0240), (.0080, .0165), (.0080, 0)], 16), 'steel', c @ move(0, y, .0340) @ UP)
        for y in (-.312, .312):
            b.add(nut(.0085, .006), 'steel', c @ move(0, y, .0285) @ turn('z', y * 200))
    # The cut through the wall: three bands of metal, a dark joint between them.
    depth = (FRONT_ - BACK_ - .004) / 3
    big = lambda by: outline(WIDE + 2 * by, HIGH_ + 2 * by, BOTTOM - by)
    b.add(plate(big(.024), FRONT_ - BACK_ - .012, .001, [big(.0055)], closed=True), 'black', SEAT @ move(0, 0, BACK_ + .006))
    for k in range(3):
        z0 = BACK_ + k * depth
        shape = plate(big(.018), depth - .0075, .0030, [OPEN_], closed=True)
        up = [np.cross(shape[0][f[1]] - shape[0][f[0]], shape[0][f[2]] - shape[0][f[0]]) for f in shape[1]]
        # Overhead it catches the lamps, under foot it has gone dull and grey, as it always was.
        up = [n[1] / np.linalg.norm(n) for n in up]
        for kind, lo, hi in (('foot', .5, 2), ('reveal', -.5, .5), ('top', -2, -.5)):
            pick = [i for i, u in enumerate(up) if lo < u <= hi]
            b.add((shape[0], [shape[1][i] for i in pick], None), kind + (('Dark', 'dark') if k == 1 else ('Pale', 'pale'))[kind == 'reveal'], SEAT @ move(0, 0, z0 + (.004 if k else 0)), wear=.03, tint=[.80 if kind == 'top' and up[i] > -.9 else 1. for i in pick])
        for i in range(8):
            p, q = np.array(OPEN_[i]), np.array(OPEN_[(i + 1) % 8])
            d = (q - p) / np.linalg.norm(q - p)
            n = max(2, round(float(np.linalg.norm(q - p)) / .30))
            for j in range(n):
                c = p + (q - p) * (j + .5) / n
                for z in (.026, depth - .034):
                    b.add(lathe([(0, 0), (0, .0068), (.0011, .0058), (.0014, 0)], 8), 'steel', SEAT @ frame((*c, z0 + z), (*d, 0), (-d[1], d[0], 0)) @ UP)
    return b


def bodies(work):
    return [gate()], {}
