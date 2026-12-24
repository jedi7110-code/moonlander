"""One work boot: the stitched-down hiker in the reference photographs (smooth leather round the
foot, woven nylon at the sides, a padded leather collar, lugged rubber under a stitched welt), with
the harder heel counter and the speed hooks of a duty boot. No maker's mark is copied.

Everything is written in the boot's own space of the cabin's rig, for his left foot: the ankle joint is
0, y up, z ahead, +x outward, in metres. The ground is y = -.107 and the sole keeps the outline the
walk, the stairs and the ladder have always been measured with.

Each part is a sheet: a function (u, v) -> place, how far its form stands off it, and the finer relief,
the colour, the roughness and the metal at every point of its picture. shape() gives the light mesh the
cabin draws; paint() the pictures, with the relief as a normal map made for that mesh.
"""
import numpy as np

SIZE = 2048
GROUND, TOP = -.107, .064
HEEL_UP, TOE_UP = -.0700, -.0865    # the welt: the sole is thick under the heel and thins to the toe
welt = lambda z: HEEL_UP + (TOE_UP - HEEL_UP) * (z + .0885) / .259
A = np.array
clip = lambda v, a=0., b=1.: np.minimum(b, np.maximum(a, v))
lerp = lambda a, b, t: a + (b - a) * t


def smooth(a, b, v):
    t = clip((v - a) / (b - a))
    return t * t * (3 - 2 * t)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def through(points, n=1600):
    """A smooth curve through points, n steps of one length."""
    p = np.asarray(points, float)
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        k = [0]
        for s, t in ((a, b), (b, c), (c, d)):
            k.append(k[-1] + max(1e-9, np.linalg.norm(t - s)) ** .5)
        t = np.linspace(k[1], k[2], 200, endpoint=i == len(q) - 3)[:, None]
        x = (k[1] - t) / (k[1] - k[0]) * a + (t - k[0]) / (k[1] - k[0]) * b
        y = (k[2] - t) / (k[2] - k[1]) * b + (t - k[1]) / (k[2] - k[1]) * c
        z = (k[3] - t) / (k[3] - k[2]) * c + (t - k[2]) / (k[3] - k[2]) * d
        xy = (k[2] - t) / (k[2] - k[0]) * x + (t - k[0]) / (k[2] - k[0]) * y
        yz = (k[3] - t) / (k[3] - k[1]) * y + (t - k[1]) / (k[3] - k[1]) * z
        out.append((k[2] - t) / (k[2] - k[1]) * xy + (t - k[1]) / (k[2] - k[1]) * yz)
    c = np.concatenate(out)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    at = np.linspace(0, s[-1], n)
    return np.stack([np.interp(at, s, c[:, j]) for j in range(c.shape[1])], 1)


def curve(points):
    """A smooth function through (x, value) points."""
    c = through(points)
    o = np.argsort(c[:, 0], kind='stable')
    return lambda x: np.interp(x, c[o, 0], c[o, 1])


# --------------------------------------------------------------------------- noise
_rng = np.random.default_rng(3817)
_LATTICE = _rng.random((64, 64, 64)).astype(np.float32)


def noise(p, scale, seed=0.):
    """Smooth noise 0..1 at `scale` lumps a metre."""
    q = p * scale + A([seed * 7.3, seed * 3.1, seed * 5.7])
    i = np.floor(q).astype(int)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = np.abs(1 - dx - f[..., 0]) * np.abs(1 - dy - f[..., 1]) * np.abs(1 - dz - f[..., 2])
                out = out + w * _LATTICE[(i[..., 0] + dx) & 63, (i[..., 1] + dy) & 63, (i[..., 2] + dz) & 63]
    return out


def layers(p, scale, n=3, seed=0.):
    out, w, k = 0, .5, 0
    for j in range(n):
        out = out + w * noise(p, scale * 2 ** j, seed + j)
        k += w
        w *= .5
    return out / k


# --------------------------------------------------------------------------- the last
# Side view: over the toe, up the instep to the collar; and up the heel. (z, y)
# Measured off the side view in the photographs, whose sole is as long as ours (.284): the toe's leather ends
# at 17% of the length and the collar's front stands at 41% from the heel, 45% of the length above the welt.
# Between them the instep is one hollow curve, nearly flat where the lacing begins and steep at the collar: the
# line the user drew on our own picture (4280 px to the metre, the collar's front corner at 665, 180).
DRAWN = [(1134, 609), (1090, 596.5), (1030, 577.5), (970, 551.5), (910, 519), (870.5, 492), (834.5, 462), (803.5, 432), (778, 402),
         (756, 372), (737.5, 342), (721.5, 312), (707.5, 282), (695.5, 252), (686.5, 222), (677.5, 192)]
FRONT = through([(.1705, TOE_UP), (.1745, -.0755), (.1738, -.0645), (.1690, -.0550), (.1605, -.0478), (.1495, -.0432), (.1380, -.0395)]
                + [(.0175 + (x - 665) / 4280, .064 - (y - 180) / 4280) for x, y in DRAWN] + [(.0197, TOP)], 4000)
BACK = through([(-.0885, HEEL_UP), (-.0932, -.055), (-.0945, -.037), (-.0932, -.016), (-.0895, .004), (-.0868, .021), (-.0862, .038), (-.0878, .054), (-.0880, TOP)], 4000)
FOOTPRINT = [(0, -.098), (.018, -.0945), (.03, -.082), (.036, -.06), (.0385, -.03), (.043, .012), (.05, .044), (.053, .074), (.05, .106), (.0415, .138), (.028, .161), (.009, .177),
             (-.011, .179), (-.03, .166), (-.043, .142), (-.049, .108), (-.0475, .072), (-.039, .03), (-.033, -.014), (-.0335, -.045), (-.029, -.076), (-.016, -.094)]


def closed(points, n=2400):
    p = np.asarray(points, float)
    c = through(np.concatenate([p[-3:], p, p[:4]]), 9000)
    # one turn, from the heel
    d = np.linalg.norm(c - p[0], axis=1)
    a = np.argmin(np.where(np.arange(9000) < 4500, d, 9))
    b = np.argmin(np.where(np.arange(9000) >= 4500, d, 9))
    c = c[a:b + 1]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    at = np.linspace(0, s[-1], n + 1)
    return np.stack([np.interp(at, s, c[:, j]) for j in (0, 1)], 1), s[-1]


SOLE, ROUND = closed(FOOTPRINT)          # x, z round the sole, from the heel over the outside
_t = unit(np.gradient(SOLE, axis=0))
OUTWARD = np.stack([_t[:, 1], -_t[:, 0]], 1)
_half = np.argmax(SOLE[:, 1])


_ends = SOLE[:, 1].min(), SOLE[:, 1].max()
_middle = lambda z: SOLE[_half, 0] * smooth(.095, SOLE[_half, 1], z) ** 2      # the toe's tip lies a little inward


def _breadth(part):
    o = np.argsort(part[:, 1], kind='stable')
    z = lerp(-.0885, .1705, (part[o, 1] - _ends[0]) / (_ends[1] - _ends[0]))
    x = np.abs(part[o, 0] - _middle(part[o, 1])) * .905
    z, x = np.unique(z, return_index=True)[0], x[np.unique(z, return_index=True)[1]]
    lo, hi, heel, toe = -.0885, .1705, .0016, .0045          # (the same two points for either side)

    def at(q):
        # both sides meet in one point at either end, and round it (worked out, not read off: a line between
        # two points of the outline would pinch the leather there)
        x_ = np.interp(np.clip(q, lo + heel, hi - toe), z, x)
        return x_ * np.sqrt(clip((q - lo) / heel)) * np.sqrt(clip((hi - q) / toe))
    return at


OUTER, INNER = _breadth(SOLE[:_half + 1]), _breadth(SOLE[_half:])
_i = np.argmax(FRONT[:, 0])
_top = FRONT[_i:][::-1]
# the top of the foot at z; where the shaft stands on it there is none
HEIGHT = lambda z: np.interp(z, _top[:, 0], _top[:, 1]) + .8 * smooth(.042, .020, z) ** 2
_wide = curve([(-.080, .0335), (-.064, .0335), (-.03, .0340), (.0, .0335), (.017, .0335), (.034, .0360), (.050, .0385), (TOP, .0390)])
# how full a slice across the foot is: square where the shaft stands on it, a ridge on the instep, a dome at the toe
# (in hundredths, so that both sides of the curve have one scale)
_shape = lambda points: (lambda f: lambda z: 100 * f(z))(curve([(z, v / 100) for z, v in points]))
_full = _shape([(-.10, 8), (-.03, 7.8), (.01, 6.8), (.04, 4.6), (.07, 2.9), (.095, 2.15), (.12, 2.1), (.15, 2.7), (.18, 2.8)])
_round = _shape([(-.10, 2.6), (.02, 2.45), (.07, 1.95), (.10, 1.78), (.15, 2.25), (.18, 2.25)])
backAt = lambda y: np.interp(y, BACK[:, 1], BACK[:, 0])
frontAt = lambda y: np.interp(y, FRONT[:, 1], FRONT[:, 0])


def width(z, y, outside):
    """Half the thickness of the boot at a place of its side view."""
    # (below the nose of the toe the outline closes the front, above it the dome: both at once would pinch it)
    nose = FRONT[_i]
    low = np.where(y < nose[1], frontAt(y), nose[0] + .0012 * smooth(nose[1], nose[1] + .004, y))
    k = smooth(.02, -.05, z)
    ahead = smooth(.10, .16, z)
    foot = z - (backAt(y) + .0885) * k - (low - .1705) * ahead
    h = np.maximum(y - welt(z), 0)
    r = clip(h / np.maximum(HEIGHT(z) - welt(z), 1e-6))
    a, b = _full(z), _round(z)
    dome = (1 - r ** a) ** (1 / b)
    belly = 1 + .055 * np.sin(np.pi * clip(h / .040)) * smooth(-.09, -.04, z)
    sole = np.where(outside, OUTER(foot), INNER(foot)) * belly * dome
    s = clip((z - backAt(y)) / np.maximum(frontAt(y) - backAt(y), 1e-6))
    shaft = _wide(y) * (1 - np.abs(2 * s - 1) ** 2.25) ** (1 / 2.25)
    k = smooth(-.040, .018, y)         # (all shaft before the height is lifted, or the front would not close)
    return lerp(sole, shaft, k), _middle(lerp(*_ends, (foot + .0885) / .259)) * .905 * (1 - k)


def last(phi, t):
    """The boot's skin: phi round it from the heel over the outside, t up it from the welt to the collar."""
    a = phi * 2 * np.pi
    s = ((1 - np.cos(a)) / 2)[..., None]
    f = np.stack([np.interp(t, np.linspace(0, 1, 4000), FRONT[:, j]) for j in (0, 1)], -1)
    b = np.stack([np.interp(t, np.linspace(0, 1, 4000), BACK[:, j]) for j in (0, 1)], -1)
    zy = b + (f - b) * s
    outside = np.sin(a) >= 0
    half, middle = width(zy[..., 0], zy[..., 1], outside)
    x = middle + half * np.where(outside, 1, -1)
    return np.stack([x, zy[..., 1], zy[..., 0]], -1)


FRONT_LENGTH = np.linalg.norm(np.diff(FRONT, axis=0), axis=1).sum()
THROAT = np.interp(-.1265, -FRONT[_i:, 0], np.linspace(0, FRONT_LENGTH, 4000)[_i:])     # where the lacing begins
OPEN = lambda s: .0098 * np.sqrt(clip((s - THROAT) / .012)) + .030 * np.maximum(0, s - THROAT)
PAIRS = np.linspace(THROAT + .0125, np.interp(TOP - .0085, FRONT[2000:, 1], np.linspace(0, FRONT_LENGTH, 4000)[2000:]), 8)
STAY = .0235                                                            # the eyelet stay's breadth

# The pieces of the upper, as lines of the side view.
_rand = curve([(-.10, -.0405), (-.04, -.0415), (-.014, -.0425), (.030, -.0485), (.079, -.0530), (.098, -.0535), (.1110, -.0512), (.1200, -.0455), (.1262, -.0370), (.1310, -.0250), (.140, .005), (.20, .09)])
_counter = curve([(-.085, -.008), (-.072, -.009), (-.054, -.014), (-.036, -.0295), (-.021, -.0520), (-.003, -.0705), (.0235, -.0775), (.060, -.0800), (.13, -.0800)])
_collar = lambda z: .0405 + .150 * z

# --------------------------------------------------------------------------- finish
KINDS = {
    'brown': dict(leather=(.105, .040, .0170), pale=(.215, .098, .045), burnt=(.036, .013, .007), cloth=((.245, .165, .052), (.150, .108, .040)), thread=(.045, .020, .010), lace=((.36, .200, .062), (.085, .034, .012)),
                  metal=(.58, .385, .150), welt=(.30, .135, .060), cord=(.70, .60, .44), rubber=(.020, .019, .018), middle=(.026, .023, .020), tongue=(.095, .034, .014)),
    'black': dict(leather=(.0150, .0138, .0130), pale=(.060, .052, .045), burnt=(.005, .005, .005), cloth=((.030, .031, .033), (.015, .016, .017)), thread=(.045, .045, .045), lace=((.022, .022, .023), (.010, .010, .011)),
                  metal=(.20, .20, .205), welt=(.020, .018, .017), cord=(.085, .082, .078), rubber=(.0150, .0145, .0140), middle=(.017, .0165, .016), tongue=(.0135, .0125, .012)),
}
rgb = lambda c, like: np.broadcast_to(A(c, float), like.shape + (3,))
over = lambda under, c, k: under + (np.asarray(c, float) - under) * k[..., None]


class Sheet:
    """One picture's rectangle, and the light mesh that carries it."""

    def __init__(self, name, box, round_=False):
        self.name, self.box, self.round = name, box, round_

    def grid(self):
        x, y, w, h = self.box
        return np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h)

    def uv(self, u, v):
        x, y, w, h = self.box
        # (half a point in from the rim, so that no neighbour shines in)
        return np.stack([(x + .5 + u * (w - 1)) / SIZE, (y + .5 + v * (h - 1)) / SIZE], -1)

    def slopes(self, P):
        if self.round:
            du = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) / 2
        else:
            du = np.gradient(P, axis=1)
        return du * SIZE, np.gradient(P, axis=0) * SIZE     # by the picture's own u and v

    def relief(self, B, N, height):
        """The normal map three.js expects for a smooth sheet B with normals N and this relief on it."""
        pu, pv = self.slopes(B)
        qu, qv = self.slopes(B + N * height[..., None])
        n = unit(np.cross(qu, qv))
        n = n * np.sign((n * N).sum(-1, keepdims=True))
        e, f, g = (pu * pu).sum(-1), (pu * pv).sum(-1), (pv * pv).sum(-1)
        most = np.sqrt(np.maximum(e, g) / np.maximum(e * g - f * f, 1e-20))
        nn = np.maximum((n * N).sum(-1), .12)
        a, b = -(-(n * pu).sum(-1)) / nn * most, (n * pv).sum(-1) / nn * most
        return unit(np.stack([a, b, np.ones_like(a)], -1))


def mesh_of(sheet, P, N, us, vs):
    """Points on a net of the sheet -> positions, normals, uv, triangles."""
    U, V = np.meshgrid(us, vs)
    p, n = P(U, V), N(U, V)
    if sheet.round:
        p[:, -1], n[:, -1] = p[:, 0], n[:, 0]          # one seam, no crack
    c = len(us)
    q = [(j * c + i, j * c + i + 1, (j + 1) * c + i + 1, (j + 1) * c + i) for j in range(len(vs) - 1) for i in range(c - 1)]
    t = A([f for a, b, d, e in q for f in ((a, b, d), (a, d, e))])
    return turned_out(p.reshape(-1, 3), n.reshape(-1, 3), sheet.uv(U, V).reshape(-1, 2), t)


def sample(grid, round_, u, v):
    """Read an array over a sheet's picture at (u, v)."""
    h, w = grid.shape[:2]
    x, y = u * w - .5, clip(v * h - .5, 0, h - 1)
    if not round_:
        x = clip(x, 0, w - 1)
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - i, y - j
    if grid.ndim == 3:
        fx, fy = fx[..., None], fy[..., None]
    a, b = (i % w, (i + 1) % w) if round_ else (np.minimum(i, w - 1), np.minimum(i + 1, w - 1))
    c = np.minimum(j + 1, h - 1)
    return (grid[j, a] * (1 - fx) + grid[j, b] * fx) * (1 - fy) + (grid[c, a] * (1 - fx) + grid[c, b] * fx) * fy


# --------------------------------------------------------------------------- leather, cloth, thread
def grain(p):
    pores = noise(p, 900, 1) * .55 + noise(p, 1700, 2) * .45
    folds = 1 - np.abs(2 * layers(p, 330, 2, 5) - 1)
    return -.000075 * folds ** 3 - .000050 * pores


def whole(n):
    """Unit normals; where a sheet comes to a point it takes its neighbours'."""
    size = np.linalg.norm(n, axis=-1)
    bad = size < np.median(size) * .02
    n = unit(n)
    for _ in range(12):
        if not bad.any():
            break
        around = sum(np.roll(np.where(bad[..., None], 0, n), k, ax) for k in (-3, 3) for ax in (0, 1))
        n = np.where(bad[..., None], unit(around), n)
        bad = bad & (np.linalg.norm(around, axis=-1) < 1e-6)
    return n


def stitches(d, q, at, period=.0034, thick=.00042):
    """A row of stitches `at` this far inside an edge: height, where the thread is, where its hole is."""
    k = (q / period) % 1
    run = clip(1 - np.abs(k - .5) / .39)
    across = np.exp(-((d - at) / thick) ** 2)
    thread = across * smooth(0, .25, run)
    hole = np.exp(-((d - at) / (thick * 1.25)) ** 2) * smooth(.16, .0, np.minimum(k, 1 - k))
    groove = np.exp(-((d - at) / (thick * 2.6)) ** 2)
    return thread * thick * .95 * np.sqrt(clip(run * 1.6)) - hole * .00030 - groove * .00014, thread, hole


class Upper(Sheet):
    EDGE = .845                   # the share of the picture below the collar's rim; the rest goes over it and down inside
    ROLL = .0036

    def __init__(self):
        super().__init__('upper', (0, 0, SIZE, 1030), True)

    def base(self, u, v):
        t = np.minimum(v / self.EDGE, 1)
        p = last(u, t)
        k = clip((v - self.EDGE) / (1 - self.EDGE))
        if np.any(k > 0):
            rim = last(u, np.ones_like(t))
            c = np.stack([np.zeros_like(u), np.full_like(u, TOP), np.full_like(u, -.035)], -1)
            out = unit((rim - c) * A([1.6, 0, 1]))
            turn = clip(k / .16) * np.pi
            roll = rim + out * ((np.cos(turn) - 1) * self.ROLL)[..., None]
            roll[..., 1] += np.sin(turn) * self.ROLL
            d = clip((k - .16) / .84)
            deep = last(u, 1 - .20 * d) - out * 2 * self.ROLL
            deep[..., 0] *= 1 - .16 * d
            deep[..., 2] = lerp(deep[..., 2], np.minimum(deep[..., 2], .020), d)      # (clear of the instep)
            # it closes over the foot, out of sight
            shut = smooth(.80, 1, d)[..., None]
            mid = np.broadcast_to(A([0, -.004, -.035]), deep.shape)
            deep = deep + (mid - deep) * shut
            p = np.where((k > .16)[..., None], deep, np.where((k > 0)[..., None], roll, p))
        return p

    def build(self):
        u, v = self.grid()
        B = self.base(u, v)
        pu, pv = self.slopes(B)
        N = whole(np.cross(pv, pu))
        inside = v > self.EDGE
        x, y, z = B[..., 0], B[..., 1], B[..., 2]
        t = np.minimum(v / self.EDGE, 1)
        s = t * FRONT_LENGTH
        # along each ring from the middle of the front
        step = np.linalg.norm(pu, axis=-1) / SIZE
        run = np.cumsum(step, 1)
        middle = self.box[2] // 2
        a = np.abs(run - run[:, middle:middle + 1])
        E, F, G = (pu * pu).sum(-1), (pu * pv).sum(-1), (pv * pv).sum(-1)

        def inside_of(f):
            """How far inside the line f = 0 a point lies, measured on the leather."""
            fu = (np.roll(f, -1, 1) - np.roll(f, 1, 1)) / 2 * SIZE
            fv = np.gradient(f, axis=0) * SIZE
            return f / np.sqrt(np.maximum((G * fu ** 2 - 2 * F * fu * fv + E * fv ** 2) / np.maximum(E * G - F * F, 1e-20), 1e-4))

        gap = OPEN(s)
        laced = smooth(THROAT - .001, THROAT + .001, s)
        rand = inside_of(_rand(z) - y)
        counter = inside_of(_counter(y) - z)
        collar = inside_of(y - _collar(z))
        stay = np.minimum(np.minimum(a - gap, gap + STAY - a), (s - THROAT + .006) * 1.)
        form = np.zeros_like(x)
        fine = np.zeros_like(x)
        leather = np.zeros_like(x)
        rim = np.zeros_like(x)
        thread = np.zeros_like(x)
        hole = np.zeros_like(x)
        arc = lambda f, lo, hi: (lambda g: np.interp(g[1], g[0], np.r_[0, np.cumsum(np.hypot(np.diff(g[0]), np.diff(f(g[0]))))]))((np.linspace(lo, hi, 3000), None))

        def lay(d, thick, along, rows=(.0023, .0047)):
            """Lay a piece of leather on what is there, its edge cut and sewn."""
            nonlocal form, fine, leather, rim, thread, hole
            on = smooth(-.00035, .00055, d)
            form = form + (thick + .30 * spread(form, 9) - form) * on     # (what lies under it shows softly)
            fine = fine * (1 - on) - .00035 * np.exp(-(np.abs(d + .0004) / .0009) ** 2) * (1 - on)
            leather = leather * (1 - on) + on
            rim = rim * (1 - on) + np.exp(-(clip(d - .0002, 0) / .0009) ** 2) * on
            thread, hole = thread * (1 - on), hole * (1 - on)
            for at in rows:
                h, th, ho = stitches(d, along, at)
                fine += h * on
                thread = np.maximum(thread, th * on)
                hole = np.maximum(hole, ho * on)

        zs = np.linspace(-.11, .20, 4000)
        along_rand = np.interp(z, zs, np.r_[0, np.cumsum(np.hypot(np.diff(zs), np.diff(_rand(zs))))])
        ys = np.linspace(-.085, .13, 4000)
        along_counter = np.interp(y, ys, np.r_[0, np.cumsum(np.hypot(np.diff(ys), np.diff(_counter(ys))))])
        # The collar is padded: a soft roll, drawn in where it is sewn, with the folds a walk leaves.
        pad = clip((y - _collar(z)) / (TOP - _collar(z)))
        lay(collar, .0012, a, rows=(.0022,))
        soft = np.sin(np.pi * clip(pad * .86 + .04)) ** .75 * smooth(0, .004, collar)
        form += .0052 * soft * (1 - .75 * smooth(gap + STAY + .016, gap + STAY, a))
        crease = np.sin(a * 330 + 5 * noise(B, 70, 9) + 2.4) * noise(B, 55, 4)
        fine += .00055 * crease * soft * smooth(.05, .10, a)
        lay(rand, .0017, along_rand)
        lay(counter, .0023, along_counter)
        lay(stay * laced + (laced - 1), .0017, s, rows=(.0021,))
        # between the stays lies the tongue
        open_ = smooth(0, .0011, gap - a) * laced
        form = lerp(form, -.0016 + .0009 * np.cos(np.pi * clip(a / np.maximum(gap, 1e-4))), open_)
        fine *= 1 - open_
        leather, rim, thread, hole = lerp(leather, 1., open_), rim * (1 - open_), thread * (1 - open_), hole * (1 - open_)
        # the vamp breaks across the ball of the foot
        up = smooth(.45, .85, (y - welt(z)) / np.maximum(HEIGHT(z) - welt(z), .01)) * smooth(.104, .114, z) * smooth(.158, .146, z)
        for k, (at, deep) in enumerate(((.1150, .5), (.1220, .6), (.1295, .75), (.1370, .6), (.1440, .30))):
            wander = at + .0045 * (noise(B, 60, 20 + k) - .5) + .10 * x * (.5 - k * .1) * np.sign(x) * .3
            fine -= .00075 * deep * np.exp(-((z - wander) / .0011) ** 2) * up * (.4 + noise(B, 90, 30 + k)) * (1 - open_) * leather
            fine += .00045 * deep * np.exp(-((z - wander - .0024) / .0020) ** 2) * up * (1 - open_) * leather
        # smooth leather, woven nylon
        weave_u, weave_v = a / .00155, s / .00155
        cu, cv = np.floor(weave_u), np.floor(weave_v)
        warp = (cu + cv) % 2 == 0
        fu, fv = weave_u - cu - .5, weave_v - cv - .5
        yarn = np.where(warp, np.cos(np.pi * fu) * (1 - .55 * (2 * fv) ** 2), np.cos(np.pi * fv) * (1 - .55 * (2 * fu) ** 2))
        cloth = 1 - leather
        fine += cloth * .00020 * yarn + leather * grain(B) * (1 - .8 * thread)
        fine += .00035 * (layers(B, 60, 2, 11) - .5) * leather
        lining = smooth(self.EDGE + .02, self.EDGE + .035, v)
        self.B, self.N, self.form, self.fine = B, N, form * (1 - inside), np.where(inside, 0, fine)
        self.low = spread(self.form, 14)      # as much of the form as the light mesh can carry; the picture has the rest
        self.masks = dict(leather=leather, rim=rim, thread=thread, hole=hole, tongue=open_, warp=warp, yarn=yarn, lining=lining, cloth=cloth, pad=soft, up=up, a=a, s=s)
        return self

    def paint(self, kind):
        c, m, B = KINDS[kind], self.masks, self.B
        x, y, z = B[..., 0], B[..., 1], B[..., 2]
        broad, mottle = layers(B, 26, 3, 40), layers(B, 210, 3, 41)
        skin = rgb(c['leather'], x) * (.80 + .42 * mottle)[..., None]
        # waxed leather pales where it is bent and rubbed, and darkens where it is handled
        rubbed = clip(smooth(.146, .172, z) * .75 + smooth(-.082, -.092, z) * smooth(.02, -.04, y) * .55 + .35 * (broad - .45))
        skin = over(skin, c['pale'], clip(rubbed * (.35 + .5 * mottle)) * .62)
        skin = over(skin, c['burnt'], clip(m['rim'] * .62 + .45 * smooth(.010, .0, y - welt(z)) + .16 * smooth(.45, .75, broad)))
        relief = clip(-self.fine / .0006)
        skin = over(skin, c['burnt'], relief * .55 * m['leather'])
        skin = over(skin, c['pale'], clip(self.fine / .0005) * .22 * m['up'])
        skin = over(skin, rgb(c['tongue'], x) * (.8 + .4 * mottle)[..., None], m['tongue'])
        yarn = np.where(m['warp'][..., None], c['cloth'][0], c['cloth'][1]) * (.62 + .55 * clip(m['yarn']) + .16 * (mottle - .5))[..., None]
        yarn = yarn * (1 - .28 * smooth(.40, .8, broad) - .30 * smooth(.02, -.035, y))[..., None]
        colour = yarn * (1 - m['leather'])[..., None] + skin * m['leather'][..., None]
        colour = over(colour, rgb(c['thread'], x) * (.8 + .5 * mottle)[..., None], m['thread'])
        colour = over(colour, c['burnt'], m['hole'] * .9)
        # scuffs: short pale scratches low on toe and heel
        rub = B + .0016 * (np.stack([layers(B, 300, 2, 52 + k) for k in range(3)], -1) - .5)
        scratch = smooth(.74, .84, noise(rub * A([.35, 3.2, .35]), 900, 50)) * smooth(.55, .75, layers(B, 70, 2, 51)) * smooth(-.030, -.066, y) * m['leather']
        colour = over(colour, A(c['pale']) * 1.15, scratch * .38)
        colour = over(colour, A([.030, .027, .024]), m['lining'])
        rough = lerp(.92, .47 + .20 * (mottle - .5) + .16 * relief + .14 * scratch - .06 * m['pad'], m['leather'])
        rough = lerp(lerp(rough, .80, m['thread']), .95, m['lining'])
        return colour, rough, np.zeros_like(x)

    def shape(self, us=None):
        us = np.linspace(0, 1, 73) if us is None else us
        vs = np.r_[np.linspace(0, self.EDGE, 41), self.EDGE + (1 - self.EDGE) * A([.05, .10, .16, .45, .80, 1.])]
        form = lambda u, v: sample(self.low, True, u, v)
        N = lambda u, v: unit(sample(self.N, True, u, v))
        return mesh_of(self, lambda u, v: self.base(u, v) + N(u, v) * form(u, v)[..., None], N, us, vs)

    def place(self, s, side, off):
        """The point of the leather beside the lacing: at this height along the front, `off` from the opening's edge."""
        j = int(round(s / FRONT_LENGTH * self.EDGE * self.box[3]))
        want = OPEN(s) + off
        a = self.masks['a'][j]
        w, mid = self.box[2], self.box[2] // 2
        i = mid + side * np.argmax((a[mid:] if side > 0 else a[mid::-1]) > want)
        return self.B[j, i] + self.N[j, i] * self.form[j, i], self.N[j, i]


# --------------------------------------------------------------------------- under the foot
OUT = .0028                       # the rubber stands this far outside the footprint
LUG, HIGH = .0165, .0088          # one lug and its gap round the edge; how high the gaps reach


def edge(u):
    q = u * (len(SOLE) - 1)
    return tuple(np.stack([np.interp(q, np.arange(len(SOLE)), a[:, j]) for j in (0, 1)], -1) for a in (SOLE, OUTWARD))


arch = lambda z: smooth(-.041, -.030, z) * (1 - smooth(.012, .026, z))
bottom = lambda z: GROUND + .0085 * arch(z)
_count = int(round(ROUND / LUG))


def gaps(u):
    """1 in the gaps between the lugs."""
    k = (u * _count + .5) % 1
    z = edge(u)[0][..., 1]
    return ((np.abs(k - .5) < .18) & (arch(z) < .02)).astype(float)


class Side(Sheet):
    def __init__(self):
        super().__init__('side', (0, 1034, SIZE, 250), True)

    # down it: the welt, the foot of the light midsole, the rubber, where the gaps begin, the ground
    ROWS = (0, .20, .24, .60, .62, 1)

    def y(self, u, v):
        z = edge(u)[0][..., 1]
        top, k = welt(z) - .0004, self.ROWS
        mid = lerp(top - .0052, GROUND + HIGH + .004, .0)
        at = [top, mid, mid - .0008, np.full_like(z, GROUND + HIGH + .0002), np.full_like(z, GROUND + HIGH - .0002), bottom(z)]
        out = at[0]
        for a, b, p, q in zip(k, k[1:], at, at[1:]):
            out = np.where(v > a, lerp(p, q, clip((v - a) / (b - a))), out)
        return out

    def form(self, u, v):
        return -.0010 * (v > .22) - .0068 * gaps(u) * (v > .61) - .0022 * arch(edge(u)[0][..., 1]) * smooth(.35, .75, v)

    def base(self, u, v):
        p, n = edge(u)
        q = p + n * OUT
        return np.stack([q[..., 0], self.y(u, v), q[..., 1]], -1)

    def build(self):
        u, v = self.grid()
        self.B = self.base(u, v)
        n = edge(u)[1]
        self.N = np.stack([n[..., 0], np.zeros_like(u), n[..., 1]], -1)
        y, q = self.B[..., 1], u * ROUND
        fine = -.0011 * np.exp(-((v - .22) / .022) ** 2) - .0006 * np.exp(-((v - .545) / .016) ** 2)
        ribs = np.abs(np.sin(np.pi * q / .0026)) * smooth(.28, .31, v) * smooth(.45, .42, v)
        self.fine = fine + .00055 * ribs + .00012 * layers(self.B, 700, 2, 60) + .0003 * (layers(self.B, 90, 2, 61) - .5)
        return self

    def paint(self, kind):
        c, B = KINDS[kind], self.B
        y, dust = B[..., 1], layers(B, 45, 3, 62)
        col = rgb(c['rubber'], y) * (.85 + .4 * dust)[..., None]
        col = over(col, c['middle'], smooth(.23, .21, self.grid()[1]))
        col = over(col, A([.115, .100, .080]) * (.5 if kind == 'black' else .8), clip(smooth(-.092, -.107, y) * .55 * dust + .22 * smooth(.55, .8, dust)))
        return col, .86 - .10 * dust, np.zeros_like(y)

    def nets(self):
        k = np.arange(_count)
        cuts = np.concatenate([(k + f) / _count for f in (-.1805, -.1795, .1795, .1805, .5)])
        us = np.unique(np.round(np.r_[0, 1, cuts[(cuts > 0) & (cuts < 1)]], 6))
        return us, A(self.ROWS)

    def shape(self):
        us, vs = self.nets()
        P = lambda u, v: self.base(u, v) + (lambda n: np.stack([n[..., 0], np.zeros_like(u), n[..., 1]], -1))(edge(u)[1]) * self.form(u, v)[..., None]
        p, n, uv, t = mesh_of(self, P, lambda u, v: (lambda n: np.stack([n[..., 0], np.zeros_like(u), n[..., 1]], -1))(edge(u)[1]), us, vs)
        return creased(p, uv, t, 40)


class Tread(Sheet):
    """The underside, laid out flat."""

    def __init__(self):
        super().__init__('tread', (0, 1360, 1180, 580))

    def flat(self, p):
        return clip((p[..., 2] + .104) / .290), clip((p[..., 0] + .0715) / .1425)

    def build(self):
        u, v = self.grid()
        z, x = u * .290 - .104, v * .1425 - .0715
        self.B = np.stack([x, bottom(z), z], -1)
        self.N = np.broadcast_to(A([0, -1., 0]), self.B.shape)
        # rows of crosses between the lugs of the rim
        a, b = z / .021, x / .019 + .5 * (np.floor(z / .021) % 2)
        fa, fb = np.abs(a % 1 - .5), np.abs(b % 1 - .5)
        cross = np.maximum(smooth(.17, .13, fa) * smooth(.42, .38, fb), smooth(.17, .13, fb) * smooth(.42, .38, fa))
        cross = cross * (1 - arch(z))
        d = np.min([np.hypot(x - q[0], z - q[1]) for q in SOLE[::24]], 0)
        rimmed = smooth(.0165, .0150, d) * (1 - arch(z))
        self.top = np.maximum(cross, rimmed)
        self.fine = .0019 * self.top + .00010 * layers(self.B, 600, 2, 64)
        return self

    def paint(self, kind):
        c = KINDS[kind]
        dust = layers(self.B, 60, 3, 65)
        col = rgb(c['rubber'], dust) * (.45 + .55 * self.top + .3 * dust)[..., None]
        return over(col, A([.12, .105, .085]), .28 * dust * self.top), .88 - .1 * dust, np.zeros_like(dust)

    def shape(self, side):
        us, vs = side.nets()
        n = edge(us)[1]
        rim = side.base(us, np.ones_like(us)) + np.stack([n[..., 0], np.zeros_like(us), n[..., 1]], -1) * side.form(us, np.ones_like(us) * .999)[..., None]
        p = []
        for k in (0, .45, .80, 1.):
            mid = np.stack([np.interp(rim[:, 2], [-.1, -.03, .06, .18], [0, 0, .002, -.003]), rim[:, 1], clip(rim[:, 2], -.060, .125)], 1)
            q = rim + (mid - rim) * k
            q[:, 1] = bottom(q[:, 2]) if k else q[:, 1]
            p.append(q)
        c = len(us)
        p = np.concatenate(p)
        t = A([f for j in range(3) for i in range(c - 1) for f in ((j * c + i, j * c + i + 1, (j + 1) * c + i + 1), (j * c + i, (j + 1) * c + i + 1, (j + 1) * c + i))])
        area = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1)
        t = t[area > 1e-9]
        face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        t = np.where((face[:, 1] > 0)[:, None], t[:, ::-1], t)
        u, v = self.flat(p)
        return p, np.broadcast_to(A([0, -1., 0]), p.shape), self.uv(u, v), t


class Welt(Sheet):
    """The leather turned out over the sole and sewn down to it."""

    def __init__(self):
        super().__init__('welt', (0, 1288, SIZE, 66), True)

    OVER = .80                    # the share of the picture on top; the rest goes down its edge

    def base(self, u, v):
        p, n = edge(u)
        inner = last(u_of(p), np.zeros_like(u)) - np.stack([n[..., 0], np.zeros_like(u), n[..., 1]], -1) * .002
        q = p + n * (OUT + .0004)
        k = clip(v / self.OVER)
        outer = np.stack([q[..., 0], np.zeros_like(u), q[..., 1]], -1)
        out = inner + (outer - inner) * k[..., None]
        out[..., 1] = welt(out[..., 2]) + .0018 - .0008 * k ** 3 - .0022 * clip((v - self.OVER) / (1 - self.OVER))
        return out

    def build(self):
        u, v = self.grid()
        self.B = self.base(u, v)
        self.N = self.away(u, v)
        q = u * ROUND
        wide = np.linalg.norm(self.base(u, np.full_like(u, self.OVER)) - self.base(u, np.zeros_like(u)), axis=-1)
        d = (self.OVER - v) / self.OVER * wide
        k = (q / .0056) % 1
        run = clip(1 - np.abs(k - .5) / .40)
        self.cord = np.exp(-((d - .0034 - .0006 * (k - .5)) / .00078) ** 2) * smooth(0, .3, run)
        self.fine = .0011 * self.cord * np.sqrt(clip(run * 1.7)) - .0005 * np.exp(-((d - .0034) / .0016) ** 2) + grain(self.B)
        return self

    def away(self, u, v):
        n = edge(u)[1]
        k = smooth(self.OVER - .10, self.OVER + .04, v)[..., None]
        return unit(np.stack([n[..., 0], np.zeros_like(u), n[..., 1]], -1) * k + A([0, 1., 0]) * (1 - k))

    def paint(self, kind):
        c = KINDS[kind]
        m = layers(self.B, 220, 3, 70)
        col = rgb(c['welt'], m) * (.75 + .5 * m)[..., None]
        u, v = self.grid()
        col = over(col, c['burnt'], .75 * smooth(.45, .0, v) + .45 * smooth(self.OVER - .02, self.OVER + .03, v))
        col = over(col, rgb(c['cord'], m) * (.75 + .45 * m)[..., None], clip(self.cord * 1.3))
        return col, lerp(.62, .85, clip(self.cord)), np.zeros_like(m)

    def shape(self):
        return mesh_of(self, self.base, self.away, np.linspace(0, 1, 73), A([0, self.OVER, 1.]))


def u_of(p):
    """Where round the upper a point of the sole's edge belongs."""
    z = clip((p[..., 1] + .098) / (.179 + .098))
    a = np.arccos(clip(1 - 2 * z, -1, 1)) / (2 * np.pi)
    return np.where(p[..., 0] >= np.interp(p[..., 1], [-.098, .095, .179], [0, 0, SOLE[_half, 0]]), a, 1 - a)


# --------------------------------------------------------------------------- laces and brass
class Cord(Sheet):
    def __init__(self):
        super().__init__('cord', (1190, 1360, 420, 64), False)

    def build(self):
        u, v = self.grid()
        a = v * 2 * np.pi
        self.B = np.stack([u * .045, .0018 * np.cos(a), .0018 * np.sin(a)], -1)
        self.N = np.stack([np.zeros_like(u), np.cos(a), np.sin(a)], -1)
        # a round braid: two sets of strands over and under each other
        p, q = u * 17 + v * 4, u * 17 - v * 4
        one = (np.floor(p) + np.floor(q)) % 2 == 0
        self.strand = np.where(one, 1 - np.abs(2 * (p % 1) - 1), 1 - np.abs(2 * (q % 1) - 1))
        self.fleck = (np.floor(p) % 4 == 0) & one | (np.floor(q) % 4 == 2) & ~one
        self.fine = .00030 * np.sqrt(self.strand)
        return self

    def paint(self, kind):
        c = KINDS[kind]['lace']
        col = np.where(self.fleck[..., None], c[1], c[0]) * (.55 + .55 * self.strand)[..., None]
        return col, np.full(self.strand.shape, .82), np.zeros(self.strand.shape)

    def tube(self, path, r=.00175, rings=9, sides=6, squash=1.):
        c = through(path, 200)[np.linspace(0, 199, rings).astype(int)]
        t = unit(np.gradient(c, axis=0))
        up = unit(np.cross(t, unit(np.cross(A([0, .5, 1.]), t))))
        side = np.cross(t, up)
        a = np.linspace(0, 2 * np.pi, sides + 1)
        n = up[:, None] * np.cos(a)[None, :, None] + side[:, None] * np.sin(a)[None, :, None]
        p = c[:, None] + n * r * (1 if squash == 1 else np.stack([np.ones(sides + 1)] * 3, -1)[None])
        long = np.linalg.norm(np.diff(c, axis=0), axis=1).sum() / .045
        U, V = np.meshgrid(np.linspace(0, min(1, long), rings), a / (2 * np.pi), indexing='ij')
        k = sides + 1
        f = A([q for i in range(rings - 1) for j in range(sides) for q in ((i * k + j, i * k + j + 1, (i + 1) * k + j + 1), (i * k + j, (i + 1) * k + j + 1, (i + 1) * k + j))])
        p, n = p.reshape(-1, 3), n.reshape(-1, 3)
        return turned_out(p, n, self.uv(U, V).reshape(-1, 2), f)


class Brass(Sheet):
    """A rolled eyelet, seen from above: its hole in the middle of the picture's lower edge."""

    def __init__(self):
        super().__init__('brass', (1620, 1360, 192, 96), True)

    RINGS = ((0, -.0004), (.0020, -.0004), (.0026, .0008), (.0036, .0014), (.0046, .0009), (.0051, -.0002))

    def build(self):
        u, v = self.grid()
        a, r = u * 2 * np.pi, v * .0051
        z = np.interp(r, [q[0] for q in self.RINGS], [q[1] for q in self.RINGS])
        self.B = np.stack([r * np.cos(a), r * np.sin(a), z], -1)
        self.N = np.broadcast_to(A([0, 0, 1.]), self.B.shape)
        self.r, self.fine = r, .00003 * layers(self.B, 3000, 2, 80)
        return self

    def paint(self, kind):
        c = KINDS[kind]
        hole = smooth(.0024, .0018, self.r)
        worn = layers(self.B, 900, 2, 81)
        col = over(rgb(c['metal'], hole) * (.72 + .4 * worn)[..., None], A([.006, .005, .004]), hole)
        return col, lerp(.30 + .22 * worn, .95, hole), lerp(1., 0., hole)

    def ring(self, at, n):
        x = unit(np.cross(A([0, 1., .3]), n))
        y = np.cross(n, x)
        a = np.linspace(0, 2 * np.pi, 11)
        p, m, U, V = [], [], [], []
        for k, (r, h) in enumerate(self.RINGS):
            if k == 0:
                continue
            d = x[None] * np.cos(a)[:, None] + y[None] * np.sin(a)[:, None]
            slope = {1: -.2, 2: -.7, 3: .15, 4: .8, 5: 1.1}[k]
            p.append(at + d * r + n * h)
            m.append(unit(n + d * slope))
            U.append(a / (2 * np.pi))
            V.append(np.full(11, r / .0051))
        c = 11
        f = [q for j in range(4) for i in range(10) for q in ((j * c + i, j * c + i + 1, (j + 1) * c + i + 1), (j * c + i, (j + 1) * c + i + 1, (j + 1) * c + i))]
        f += [(i, i + 1, len(p) * c) for i in range(10)]
        p = np.concatenate(p + [(at - n * .0004)[None]])
        m = np.concatenate(m + [n[None]])
        return turned_out(p, m, self.uv(np.r_[np.concatenate(U), .5], np.r_[np.concatenate(V), 0]), A(f))

    def hook(self, at, n, out, along):
        """A speed hook: a tongue of brass bent up and back over the lace. out: away from the lacing."""
        path = [at - out * .0045 + n * .0004, at + n * .0008, at + out * .0030 + n * .0022, at + out * .0046 + n * .0050, at + out * .0036 + n * .0074, at + out * .0012 + n * .0080]
        c = through(path, 100)[np.linspace(0, 99, 8).astype(int)]
        t = unit(np.gradient(c, axis=0))
        w = A([.0036, .0038, .0036, .0033, .0032, .0031, .0028, .0018])[:, None]
        b = unit(np.cross(t, along))
        p, m = [], []
        for s, h in ((-1, 1), (1, 1), (1, -1), (-1, -1)):
            p.append(c + along * w * s + b * .0005 * h)
            m.append(unit(b * h + along * s * .25))
        p, m = np.stack(p, 1), np.stack(m, 1)
        f = [q for i in range(7) for j in range(4) for q in ((i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) * 4 + (j + 1) % 4), (i * 4 + j, (i + 1) * 4 + (j + 1) % 4, (i + 1) * 4 + j))]
        f += [(28, 29, 30), (28, 30, 31), (0, 1, 2), (0, 2, 3)]
        p, m = p.reshape(-1, 3), m.reshape(-1, 3)
        U = np.tile([.1, .35, .6, .85], 8)
        return turned_out(p, m, self.uv(U, np.full(32, .74)), A(f))


def turned_out(p, n, uv, f):
    face = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    wrong = (face * n[f].sum(1)).sum(1) < 0
    f = np.where(wrong[:, None], f[:, ::-1], f)
    return p, n, uv, f[np.linalg.norm(face, axis=1) > 1e-11]


def creased(p, uv, t, angle):
    """Corners sharper than this keep an edge; the rest is rounded."""
    t = t[np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1) > 1e-10]
    face = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    fn = unit(face)
    _, same = np.unique(np.round(p, 6), axis=0, return_inverse=True)
    same = same.ravel()
    near = [[] for _ in range(same.max() + 1)]
    for k, f in enumerate(t):
        for i in f:
            near[same[i]].append(k)
    limit = np.cos(np.radians(angle))
    normal = np.zeros((len(t), 3, 3))
    for k, f in enumerate(t):
        for j, i in enumerate(f):
            around = near[same[i]]
            keep = [o for o in around if fn[o] @ fn[k] > limit]
            normal[k, j] = unit(face[keep].sum(0))
    row = np.concatenate([p[t].reshape(-1, 3), normal.reshape(-1, 3), uv[t].reshape(-1, 2)], 1)
    q, i = np.unique(np.round(row, 6), axis=0, return_inverse=True)
    return q[:, :3], q[:, 3:6], q[:, 6:], i.reshape(-1, 3)


# --------------------------------------------------------------------------- the whole boot
class Boot:
    def __init__(self):
        self.upper, self.side, self.tread, self.welt, self.cord, self.brass = (k().build() for k in (Upper, Side, Tread, Welt, Cord, Brass))
        self.sheets = [self.upper, self.side, self.tread, self.welt, self.cord, self.brass]

    def lacing(self):
        """Eyelets, hooks and the lace through them, tied in front."""
        up, parts = self.upper, []
        spots = {}
        for k, s in enumerate(PAIRS):
            for side in (-1, 1):
                at, n = up.place(s, side, .0095)
                mid, m = up.place(s, side, -OPEN(s))
                out = unit((at - mid) - n * ((at - mid) @ n))
                along = np.cross(n, out)
                spots[k, side] = (at, n, out)
                parts.append(self.brass.ring(at + n * .0002, n) if k < 6 else self.brass.hook(at + n * .0002, n, out, along))
        hold = lambda k, side: (lambda at, n, out: at + n * .0016 + out * (.0004 if k < 6 else .0030))(*spots[k, side])
        front = lambda s: up.place(s, 1, -OPEN(s))
        lift = lambda s, h: (lambda p, n: p + n * h)(*front(s))
        parts.append(self.cord.tube([hold(0, -1), lift(PAIRS[0], .0044), hold(0, 1)], rings=6))
        for k in range(7):
            s = (PAIRS[k] + PAIRS[k + 1]) / 2
            for side in (-1, 1):
                first = (k % 2 == 0) == (side > 0)
                a, b = hold(k, side), hold(k + 1, -side)
                mid = lift(s, .0040 if first else .0072)
                parts.append(self.cord.tube([a, (a * .55 + mid * .45) + spots[k, side][1] * .0016, mid, (b * .55 + mid * .45) + spots[k + 1, -side][1] * .0016, b], rings=8))
        # the bow, under the collar's rim
        s = PAIRS[-1] - .004
        c, n = front(s)
        knot = c + n * .0075
        down, across = unit(A([0, -1., .12])), A([1., 0, 0])
        for side in (-1, 1):
            parts.append(self.cord.tube([hold(7, side), (hold(7, side) + knot) / 2 + n * .002, knot], rings=5))
            x = across * side
            parts.append(self.cord.tube([knot, knot + x * .010 + n * .005 - down * .001, knot + x * .021 + n * .004 + down * .011, knot + x * .024 + n * .0015 + down * .024, knot + x * .016 + n * .002 + down * .025,
                                         knot + x * .009 + n * .004 + down * .012, knot + n * .002], rings=12))
            parts.append(self.cord.tube([knot, knot + x * .005 + n * .005 + down * .010, knot + x * .010 + n * .004 + down * .026, knot + x * .009 + n * .003 + down * .040], rings=7))
        parts.append(self.cord.tube([knot - across * .0035 + n * .0012, knot + n * .0030, knot + across * .0035 + n * .0012], r=.0029, rings=5))
        return parts

    def shape(self):
        parts = dict(upper=[self.upper.shape()], side=[self.side.shape()], tread=[self.tread.shape(self.side)], welt=[self.welt.shape()], lacing=self.lacing())
        out = {}
        for name, bits in parts.items():
            n = 0
            p, m, uv, t = [], [], [], []
            for a, b, c, d in bits:
                p.append(a), m.append(b), uv.append(c), t.append(d + n)
                n += len(a)
            out[name] = tuple(np.concatenate(k) for k in (p, m, uv, t))
        return out

    def pictures(self, kind):
        """Linear colour, roughness and metal; the normal map is the same for every kind."""
        colour = np.full((SIZE, SIZE, 3), .02)
        rm = np.zeros((SIZE, SIZE, 2)) + A([.8, 0])
        for s in self.sheets:
            x, y, w, h = s.box
            c, r, m = s.paint(kind)
            colour[y:y + h, x:x + w] = clip(c)
            rm[y:y + h, x:x + w] = clip(np.stack([r, m], -1))
        return colour, rm

    def normals(self):
        out = np.zeros((SIZE, SIZE, 3)) + A([0, 0, 1.])
        for s in self.sheets:
            x, y, w, h = s.box
            # what the light mesh cannot carry of the form is left to the picture
            rest = s.fine if s is not self.upper else s.fine + (s.form - s.low)
            out[y:y + h, x:x + w] = s.relief(s.B, s.N, rest)
        return out


def spread(a, r):
    """Blur, round one way: what a net this coarse still shows."""
    for axis, wrap in ((1, True), (0, False)):
        for _ in range(2):
            q = np.concatenate([np.take(a, range(-r, 0), axis), a, np.take(a, range(r), axis)], axis) if wrap else np.concatenate([np.repeat(np.take(a, [0], axis), r, axis), a, np.repeat(np.take(a, [-1], axis), r, axis)], axis)
            c = np.cumsum(np.concatenate([np.zeros_like(np.take(q, [0], axis)), q], axis), axis)
            n = a.shape[axis]
            a = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis) - np.take(c, range(n), axis)) / (2 * r + 1)
    return a
