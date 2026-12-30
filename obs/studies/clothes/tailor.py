"""Paper patterns of the two shirts and the trousers.

Every piece is cut flat, as a tailor cuts it, in metres: x across; y up, on the shirts from the
point where the shoulder seam meets the neck, on the trousers from the seam under the waistband. The edges have names; SEAMS says which edges are sewn together.
Between two edges of a seam the longer one is eased in evenly. The cloth remembers its flat
shape, so all the folds in the shirt come from the cut and from the body under it.
"""
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

P = lambda *a: np.array(a, float)


def curve(a, b, c, d, n=80):
    t = np.linspace(0, 1, n)[:, None]
    return a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3


def straight(*points):
    return np.array(points, float)


def size(c):
    return np.linalg.norm(np.diff(c, axis=0), axis=1).sum()


def even(c, n):
    """n steps of one length along a curve."""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    t = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(t, s, c[:, k]) for k in range(2)], 1)


mirror = lambda c: c[::-1] * [-1, 1]


def body(neck, shoulder, armpit, hem, drop, hold, across):
    """A front or a back, both halves: neck and shoulder points, armhole, side seam, hem."""
    n = curve(P(neck, 0), P(neck * .98, -drop * .62), P(neck * .62, -drop), P(0, -drop))
    s = straight(P(neck, 0), P(*shoulder))
    a = curve(P(*shoulder), P(shoulder[0] - hold, shoulder[1] - .085), P(across, armpit[1] + .004), P(*armpit))
    side = straight(P(*armpit), P(*hem))
    return dict(neck=np.concatenate([n, mirror(n)[1:]]), shoulderR=mirror(s)[::-1], armR=mirror(a)[::-1], sideR=mirror(side)[::-1],
                hem=straight(P(-hem[0], hem[1]), P(*hem)), sideL=side[::-1], armL=a[::-1], shoulderL=s[::-1])


def sleeve(hole, cap, length, cuff, ease=1.015):
    """The sleeve that fits an armhole of this length (front, back). x > 0 is the front half."""
    def half(w):
        return curve(P(w, -cap), P(w * .60, -cap), P(w * .52, 0), P(0, 0))
    lo, hi = .10, .40
    for _ in range(40):
        w = (lo + hi) / 2
        lo, hi = (w, hi) if size(half(w)) * 2 < sum(hole) * ease else (lo, w)
    f, c = half(w), cuff / 2
    return dict(capF=f, capB=mirror(f), underB=straight(P(-w, -cap), P(-c, -length)), hem=straight(P(-c, -length), P(c, -length)), underF=straight(P(c, -length), P(w, -cap)))


def shoulders_and_sides(front, back):
    # (piece, edge), (piece, edge), run the second one backwards
    out = [((front, e), (back, e), False) for e in ('shoulderR', 'shoulderL', 'sideR', 'sideL')]
    return out + [((s, 'underB'), (s, 'underF'), True) for s in ('sleeveL', 'sleeveR')]


def tee():
    front = body(.096, (.214, -.050), (.288, -.270), (.262, -.610), .078, .024, .200)
    back = body(.096, (.214, -.044), (.288, -.270), (.262, -.610), .026, .012, .210)
    arm = sleeve((size(front['armL']), size(back['armL'])), .108, .243, .400)
    seams = shoulders_and_sides('front', 'back')
    seams += [(('front', 'armL'), ('sleeveL', 'capF'), False), (('back', 'armL'), ('sleeveL', 'capB'), True),
              (('front', 'armR'), ('sleeveR', 'capF'), True), (('back', 'armR'), ('sleeveR', 'capB'), False)]
    return dict(front=front, back=back, sleeveL=arm, sleeveR=arm), seams


YOKE = -.105
# Where each piece lies on the bolt, for what is printed or drawn on it (milo-clothes.js reads these).
BOLT = dict(back=0., front=.7, left=.7, right=.7, yoke=-1.4, sleeveL=1.4, sleeveR=-.7,
            band=0., frontL=.6, frontR=-.6, seatL=1.2, seatR=-1.2)
INSIDE_OUT = ('back', 'yoke', 'sleeveL', 'seatL', 'seatR')


def jacket():
    """The open shirt: a yoke over the shoulders, a full back with a pleat's width eased into it, two fronts."""
    whole = body(.112, (.234, -.050), (.318, -.295), (.308, -.655), .026, .010, .230)
    # The yoke ends straight across; the armhole is parted there.
    a = whole['armL'][::-1]
    cut = np.argmax(a[:, 1] < YOKE)
    at = a[cut - 1] + (a[cut] - a[cut - 1]) * (YOKE - a[cut - 1, 1]) / (a[cut, 1] - a[cut - 1, 1])
    top, low = np.concatenate([a[:cut], [at]]), np.concatenate([[at], a[cut:]])
    full = 1.07                                                # the back is fuller than the yoke it hangs from
    wide = lambda c: c * [1, 1] + np.stack([(full - 1) * at[0] * np.clip((c[:, 1] + .295) / (.295 + YOKE), 0, 1) * np.sign(c[:, 0]), 0 * c[:, 0]], 1)
    yoke = dict(neck=whole['neck'], shoulderR=whole['shoulderR'], armR=mirror(top)[::-1], base=straight(P(-at[0], YOKE), P(*at)), armL=top[::-1], shoulderL=whole['shoulderL'])
    low = wide(low)
    back = dict(top=straight(low[0], P(-low[0][0], YOKE)), armR=mirror(low)[::-1], sideR=whole['sideR'], hem=whole['hem'], sideL=whole['sideL'], armL=low[::-1])
    # Worn open: each front ends at the line its lapel folds back on.
    f = body(.112, (.234, -.056), (.318, -.295), (.308, -.655), .10, .030, .216)
    fold = curve(P(.112, 0), P(.104, -.050), P(.072, -.105), P(.052, -.165))
    left = dict(neck=fold[::-1], open=straight(P(.052, -.655), P(.052, -.165)), hem=straight(P(.052, -.655), P(.308, -.655)), sideL=f['sideL'], armL=f['armL'], shoulderL=f['shoulderL'])
    left = {k: left[k] for k in ('hem', 'sideL', 'armL', 'shoulderL')} | dict(neck=fold, open=straight(P(.052, -.165), P(.052, -.655)))
    right = dict(hem=mirror(left['hem']), open=mirror(left['open']), neck=mirror(left['neck']), shoulderR=mirror(left['shoulderL']), armR=mirror(left['armL']), sideR=mirror(left['sideL']))
    arm = sleeve((size(f['armL']), size(whole['armL'])), .105, .300, .445)
    # The back of the cap is parted where the yoke seam meets it.
    b, share = arm.pop('capB'), size(top) / (size(top) + size(low))
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(b, axis=0), axis=1))]
    k = np.argmax(s > share * s[-1])
    at = b[k - 1] + (b[k] - b[k - 1]) * (share * s[-1] - s[k - 1]) / (s[k] - s[k - 1])
    arm = dict(capF=arm['capF'], capY=np.concatenate([b[:k], [at]]), capB=np.concatenate([[at], b[k:]]), underB=arm['underB'], hem=arm['hem'], underF=arm['underF'])
    seams = [(('left', 'shoulderL'), ('yoke', 'shoulderL'), False), (('right', 'shoulderR'), ('yoke', 'shoulderR'), False),
             (('left', 'sideL'), ('back', 'sideL'), False), (('right', 'sideR'), ('back', 'sideR'), False), (('yoke', 'base'), ('back', 'top'), True),
             (('sleeveL', 'underB'), ('sleeveL', 'underF'), True), (('sleeveR', 'underB'), ('sleeveR', 'underF'), True),
             (('left', 'armL'), ('sleeveL', 'capF'), False), (('yoke', 'armL'), ('sleeveL', 'capY'), True), (('back', 'armL'), ('sleeveL', 'capB'), True),
             (('right', 'armR'), ('sleeveR', 'capF'), True), (('yoke', 'armR'), ('sleeveR', 'capY'), False), (('back', 'armR'), ('sleeveR', 'capB'), False)]
    return dict(left=left, right=right, yoke=yoke, back=back, sleeveL=arm, sleeveR=arm), seams


def through(*points, n=24):
    """One smooth line through the points."""
    p = np.array(points, float)
    m = np.gradient(p, np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))], axis=0)
    out = [p[:1]]
    for a, b, u, v in zip(p, p[1:], m, m[1:]):
        t, d = np.linspace(0, 1, n)[1:, None], np.linalg.norm(b - a)
        out.append(a * (2 * t**3 - 3 * t**2 + 1) + u * d * (t**3 - 2 * t**2 + t) + b * (3 * t**2 - 2 * t**3) + v * d * (t**3 - t**2))
    return np.concatenate(out)


BAND, LENGTH = (.952, .038), .912      # the waistband: once round, and its height; from there to the hem, which ends above the ankle
TURNUP = .046                          # the hem is turned up twice: how high the turn-up stands


def trousers():
    """Work trousers with room in them, as the user's five pictures show them (2026-12-29): .61 m round at the knee, .51 at the
    hem, the fork 2 cm lower than it need be; turned up above the ankle, so no cloth is left over to lie in folds on the boot; two fronts, two seats and a waistband. x is 0 on the middle seam, the
    wearer's left has x > 0. The seat is cut wider, higher at the back and deeper in the fork."""
    def half(top, rise, fork, inner, outer):
        side = through(*outer)
        inseam = through(fork, *inner)
        return dict(hem=straight(inseam[-1], side[0]), side=side, top=straight(side[-1], top), rise=np.concatenate([straight(top, rise), curve(rise, P(rise[0] * .4, fork[1] * .92), P(fork[0] * .45, fork[1]), fork)[1:]]), inseam=inseam)
    front = half(P(0, 0), P(0, -.084), P(-.056, -.172), [P(-.042, -.28), P(-.026, -.505), P(-.005, -LENGTH)], [P(.220, -LENGTH), P(.256, -.505), P(.278, -.225), P(.270, -.115), P(.233, 0)])
    seat = half(P(.040, .040), P(.008, -.088), P(-.132, -.188), [P(-.084, -.29), P(-.040, -.505), P(-.015, -LENGTH)], [P(.270, -LENGTH), P(.292, -.505), P(.325, -.225), P(.320, -.115), P(.294, 0)])
    other = lambda k: {e: mirror(k[e]) for e in ('hem', 'inseam', 'rise', 'top', 'side')}
    w, h = BAND[0] / 2, BAND[1]
    f = w * size(front['top']) / (size(front['top']) + size(seat['top']))
    band = dict(seatR=straight(P(-w, 0), P(-f, 0)), frontR=straight(P(-f, 0), P(0, 0)), frontL=straight(P(0, 0), P(f, 0)), seatL=straight(P(f, 0), P(w, 0)),
                endL=straight(P(w, 0), P(w, h)), top=straight(P(w, h), P(-w, h)), endR=straight(P(-w, h), P(-w, 0)))
    seams = [((a + s, e), (b + s, e), False) for s in 'LR' for a, b in (('front', 'seat'),) for e in ('side', 'inseam')]
    seams += [(('frontL', 'rise'), ('frontR', 'rise'), True), (('seatL', 'rise'), ('seatR', 'rise'), True), (('band', 'endL'), ('band', 'endR'), True)]
    seams += [(('band', k), (k, 'top'), k.startswith('front')) for k in ('frontL', 'frontR', 'seatL', 'seatR')]
    return dict(frontL=front, frontR=other(front), seatL=seat, seatR=other(seat), band=band), seams


class Cut:
    """All pieces as one set of flat points and triangles, with the pairs of points that are sewn."""

    def __init__(self, pieces, seams, step):
        count = {}
        for (a, b, _) in seams:
            n = max(2, round((size(pieces[a[0]][a[1]]) + size(pieces[b[0]][b[1]])) / 2 / step))
            # (an edge sewn twice over, or two seams that share one, keep one count)
            count[a] = count[b] = max(n, count.get(a, 0), count.get(b, 0))
        self.flat, self.piece, self.tris, self.edge, self.names = [], [], [], {}, list(pieces)
        for k, (name, edges) in enumerate(pieces.items()):
            rim, start = [], len(self.flat)
            for e, c in edges.items():
                q = even(np.asarray(c, float), count.get((name, e)) or max(2, round(size(np.asarray(c, float)) / step)))
                self.edge[name, e] = [start + len(rim) + i for i in range(len(q))]
                rim += list(q[:-1])
            n = len(rim)
            self.edge.update({(name, e): [start + (i - start) % n for i in self.edge[name, e]] for e in edges})
            rim = np.array(rim)
            grid = self.inside(rim, step)
            v, _, t, *_ = delaunay_2d_cdt([Vector(p) for p in np.concatenate([rim, grid])], [], [list(range(n))], 1, 1e-6)
            if len(v) != n + len(grid):
                raise ValueError(f'{name}: the outline crosses itself ({len(v)} for {n + len(grid)})')
            v, t = np.array([tuple(p) for p in v]), np.array(t)
            area = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            t = np.where((area < 0)[:, None], t[:, ::-1], t)[abs(area) > 1e-9]
            self.flat += list(v)
            self.piece += [k] * len(v)
            # The right side of the cloth is outside: these are laid out seen from the inside.
            if name in INSIDE_OUT:
                t = t[:, ::-1]
            self.tris += [tuple(i + start for i in f) for f in t.tolist()]
        self.flat, self.piece, self.tris = np.array(self.flat), np.array(self.piece), np.array(self.tris)
        self.sewn = sorted({(min(i, j), max(i, j)) for a, b, back in seams for i, j in zip(self.edge[a], self.edge[b][::-1] if back else self.edge[b]) if i != j})
        self.seams = seams

    @staticmethod
    def inside(rim, step):
        lo, hi = rim.min(0), rim.max(0)
        rows = np.arange(lo[1], hi[1], step * .866)
        g = np.array([(x + (step / 2 if j % 2 else 0), y) for j, y in enumerate(rows) for x in np.arange(-round(-lo[0] / step) * step, hi[0], step)])
        a, b = rim, np.roll(rim, -1, 0)
        d = b - a
        t = np.clip(((g[:, None] - a) * d).sum(-1) / (d * d).sum(-1), 0, 1)
        far = np.linalg.norm(g[:, None] - a - d * t[..., None], axis=-1).min(1)
        up = (a[:, 1] > g[:, None, 1]) != (b[:, 1] > g[:, None, 1])
        x = a[:, 0] + (g[:, None, 1] - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]) * (b[:, 0] - a[:, 0])
        return g[((up & (g[:, None, 0] < x)).sum(1) % 2 == 1) & (far > step * .62)]

    def of(self, name):
        return self.piece == self.names.index(name)

    def welded(self):
        """One number for all points that are sewn into one, and that number for each point."""
        root = np.arange(len(self.flat))
        for _ in range(8):
            for i, j in self.sewn:
                root[i] = root[j] = min(root[i], root[j])
        return np.unique(root, return_inverse=True)

    def laid_out(self, where):
        """The flat points with every piece in a place of its own on the bolt (x moved by where[piece])."""
        return self.flat + np.stack([np.array([where[self.names[k]] for k in self.piece]), 0 * self.flat[:, 0]], 1)

    def seam_distance(self):
        """From every point, over its own piece, to the nearest seam."""
        out = np.full(len(self.flat), 9.)
        for name in self.names:
            own = np.flatnonzero(self.of(name))
            for a, b, _ in self.seams:
                for n, e in (a, b):
                    if n == name:
                        q = self.flat[self.edge[n, e]]
                        s, d = q[:-1], np.diff(q, axis=0)
                        t = np.clip(((self.flat[own][:, None] - s) * d).sum(-1) / np.maximum((d * d).sum(-1), 1e-12), 0, 1)
                        out[own] = np.minimum(out[own], np.linalg.norm(self.flat[own][:, None] - s - d * t[..., None], axis=-1).min(1))
        return out
