"""Hair as ribbons of strands rooted in the scalp.

Every ribbon has two shapes along the same roots: fresh from the clippers (or the razor) and
fifteen days later. The cabin blends between them, so Milo's hair and beard really grow.
"""
import numpy as np
from mathutils.bvhtree import BVHTree
from mathutils import Vector
from scan import MID
from sculpting import smoothstep, lerp, unit, noise, fbm
from surface import Surface

# Height of the hairline round the head: degrees from the front, height on the scan.
# Milo's at the temple, as the user drew it over a picture (2026-12-29: "nobody's grows in a straight line"): from the
# corner of the forehead it rounds back in a bay, drops steeply to a corner over the outer end of the brow, steps back
# along a nearly level edge, and only then runs down as the sideburn, which ends by the middle of the ear.
# The books on restoring hairlines describe the same line (Shapiro, "Hairline design"; Mayer & Perez-Meza 2002, "Temporal
# points", Hair Transplant Forum Int 12:147; Park 2015, PRS Glob Open 3:e589): a bare bay whose deepest place lies over
# the outer corner of the eye, a tongue of hair pointing forward at the temple with some 100 degrees at its tip, a hollow
# under it, and the sideburn; drawn straight it looks like a doll's. The sideburn stands 16 to 20 mm before the ear and
# leaves a bare strip of 8 mm in front of it (men have one: Brissett & Hilger 2005); it was 6 mm wide and lay on the ear.
LINE = {
    'milo': [(0, 2.76), (10, 2.77), (20, 2.82), (29, 2.88), (37, 2.89), (44, 2.87), (50, 2.82), (54, 2.74), (56.5, 2.64), (59, 2.52), (60.6, 2.40), (61.3, 2.22), (61.6, 2.10),
             (64.5, 2.03), (67.5, 1.96), (70.2, 1.90), (71.2, 1.72), (72.2, 1.50), (73.2, 1.24), (76, 1.19), (79.3, 1.21), (80.5, 1.46), (82.5, 1.80), (84.5, 1.97), (97, 2.00), (104, 1.74), (110, 1.18), (120, .52), (135, .08), (150, -.10), (180, -.18)],
    'curtis': [(0, 2.80), (12, 2.81), (24, 2.84), (33, 2.80), (39, 2.50), (46, 2.24), (54, 2.05), (62, 1.90), (67, 1.66), (70, .98), (78, .92), (81, 1.55), (84, 1.97), (97, 2.00), (104, 1.74), (110, 1.18), (120, .55), (135, .15), (150, .0), (180, -.06)],
}
SEGMENTS = 4
STATIONS = 10          # pieces along one of Milo's hairs: enough for the waves of a grown one


def azimuth(p):
    return np.degrees(np.arctan2(np.abs(p[:, 0] - MID), p[:, 2] - .15))


def scalp(who, p, edge=.10):
    """1 well inside the hair, 0 outside the hairline; the edge is a little ragged."""
    q = np.array(LINE[who], float)
    h = np.interp(azimuth(p), q[:, 0], q[:, 1])
    rag = .035 * noise(p, .07, 3) + .02 * noise(p, .03, 9)
    return smoothstep(-edge * .3, edge, p[:, 1] - h + rag) * (p[:, 1] > -.5)


def within(p):
    """How far inside Milo's hairline a point is; the line itself wanders, as a grown one does."""
    q = np.array(LINE['milo'], float)
    face = smoothstep(84, 74, azimuth(p))
    return p[:, 1] - np.interp(azimuth(p), q[:, 0], q[:, 1]) + (.035 + .035 * face) * noise(p, .13, 3) + (.02 + .035 * face) * noise(p, .045, 9)


def thickness(p):
    """How thick Milo's hair stands: it begins hair by hair outside the line and is full a finger's breadth in."""
    d, face = within(p), smoothstep(84, 74, azimuth(p))
    return lerp(smoothstep(-.03, .10, d), .08 * smoothstep(-.09, -.01, d) + .92 * smoothstep(-.05, .20, d), face) * (p[:, 1] > -.5)


class Skull:
    def __init__(self, p, f):
        self.tree = BVHTree.FromPolygons([tuple(q) for q in p], [tuple(int(i) for i in t) for t in f])

    def keep_out(self, p, gap):
        """Push points that sank into the head back out to `gap` above it."""
        out = p.copy()
        for i, q in enumerate(p):
            at, n, _, d = self.tree.find_nearest(Vector(q))
            if at is None:
                continue
            n = np.array(n)
            h = (q - np.array(at)) @ n
            if h < gap[i]:
                out[i] = q + n * (gap[i] - h)
        return out


    def lay(self, path, gap, keep):
        """Hair that lies on the head follows it round: of what stands off farther than `gap`, `keep` is left."""
        out = path.copy()
        for i in range(len(path)):
            for k in range(1, path.shape[1]):
                at, n, _, d = self.tree.find_nearest(Vector(path[i, k]))
                if d > gap[i]:
                    out[i, k] += (np.array(at) - path[i, k]) * ((d - gap[i]) * (1 - keep[i]) / d)
        return out


def grow(roots, first, comb, length, stiff, fall, skull, lift, curl=0., rng=None, steps=SEGMENTS):
    """Walk each hair out from its root: it leaves along `first`, bends towards `comb` and
    down as it gets longer, and never enters the head."""
    n = len(roots)
    p, d = roots.copy(), unit(first)
    out = [p.copy()]
    ds = (length / steps)[:, None]
    phase = rng.uniform(0, 6.28, n)
    for k in range(steps):
        s = (k + 1) / steps
        pull = comb * (1 - stiff)[:, None] + np.array([0, -1., 0]) * (fall * length)[:, None] * s
        d = unit(d + pull * ds * 1.6)
        side = unit(np.cross(d, comb + np.array([.01, .02, .03])))
        wave = side * (curl * np.sin(phase + s * 5.0))[:, None] if np.ndim(curl) or curl else 0
        p = skull.keep_out(p + unit(d + wave) * ds, lift * (.35 + .65 * s))
        d = unit(lerp(d, unit(p - out[-1]), .5))
        out.append(p.copy())
    return np.stack(out, 1)                                       # ribbon, station, xyz


def pack(short, long, facing, width, wide, normal, tile, shade):
    """What the cabin builds its ribbons from: both centre lines, which way each faces, how wide it is,
    the direction it is lit from, its tile in the strand sheet and its brightness."""
    return dict(short=short, long=long, facing=facing, width=width, wide=wide, normal=normal, tile=tile, shade=shade)


def tangential(v, n):
    return unit(v - n * (v * n).sum(1, keepdims=True))


def style(roots, ways, length, skull, lift, steps):
    """Walk each hair out from its root through three directions: as it leaves the skin, half way, at the tip."""
    p, out = roots.copy(), [roots.copy()]
    for k in range(steps):
        s = (k + .5) / steps
        d = unit(ways[0] * (1 - s) ** 2 + ways[1] * 2 * s * (1 - s) + ways[2] * s ** 2)
        p = skull.keep_out(p + d * (length / steps)[:, None], lift * (.4 + .6 * (k + 1) / steps))
        out.append(p.copy())
    return np.stack(out, 1)


def gather(path, lock, locks, pull):
    """Hairs of a lock close up towards their tips."""
    n = np.maximum(np.bincount(lock, minlength=locks), 1)[:, None, None]
    mean = np.zeros((locks, *path.shape[1:]))
    np.add.at(mean, lock, path)
    s = np.linspace(0, 1, path.shape[1])[None, :, None]
    return path + ((mean / n)[lock] - path) * pull[:, None, None] * s ** 1.6


def wave(path, nrm, high, long, phase, skull, lift, start=.12, off=.45):
    """Lay a wave into hairs that were walked out smoothly. A European hair is oval, half as wide again one
    way as the other: it bends over its flat side, so that it swings to and fro rather than winding up, and
    more freely the farther it is from the root. `high`: how far it swings; `long`: from crest to crest;
    `off`: how much of the swing leads away from the head."""
    step = np.linalg.norm(np.diff(path, axis=1), axis=2)
    run = np.concatenate([np.zeros((len(path), 1)), np.cumsum(step, 1)], 1)
    along = unit(np.gradient(path, axis=1).reshape(-1, 3)).reshape(path.shape)
    flat = np.cross(along, nrm[:, None])
    flat /= np.maximum(np.linalg.norm(flat, axis=2, keepdims=True), .2)
    up = np.cross(flat, along)
    s = np.linspace(0, 1, path.shape[1])[None]
    free = (smoothstep(start, .75, s) * high[:, None])[..., None]
    turn = (run / long[:, None] * 2 * np.pi + phase[:, None])[..., None]
    out = path + free * (flat * np.sin(turn) + up * off * np.cos(turn))
    for k in range(1, path.shape[1]):
        out[:, k] = skull.keep_out(out[:, k], lift * (.4 + .6 * k / (path.shape[1] - 1)))
    return out


def longer(short, long, loose):
    """No hair gets shorter as it grows: one that its lock draws in too far keeps to itself, or grows on as it was."""
    size = lambda p: np.linalg.norm(np.diff(p, axis=1), axis=2).sum(1)
    out = np.where((size(long) > 1.12 * size(short))[:, None, None], long, loose)
    more = np.maximum(1.12 * size(short) / size(out), 1)[:, None, None]
    return out[:, :1] + (out - out[:, :1]) * more


def crop(head, count=11000):
    """Milo's hair: scissor-cut short round the sides and the nape, a finger's length on top, parted on his
    left and laid across, with a little lift over the forehead."""
    rng = np.random.default_rng(7)
    sf = Surface(head.scan, head.f, head.uv, 64)
    sf.rng = rng
    # Where the clipped sides give way to the top: at the corner of the forehead in front, at the crown behind.
    ridge = lambda q: np.maximum(smoothstep(-.30, .34, q[:, 1] - lerp(3.62, 2.86, smoothstep(-1.2, .9, q[:, 2]))), smoothstep(44, 33, azimuth(q)) * (q[:, 1] > 2))
    # 1 along the edge of the face, where the hair is fine, short and single.
    edge = lambda q: smoothstep(.36, .0, within(q)) * smoothstep(84, 74, azimuth(q))
    t, q, _, _ = sf.scatter(count, lambda q: thickness(q) * (1 - .30 * ridge(q)) * (.38 + .62 * edge(q)))
    # The same places on Milo's own head.
    a, b, c = (head.scan[head.f[t][:, k]] for k in range(3))
    bary = np.linalg.solve(np.stack([a, b, c], 2) + np.eye(3) * 1e-9, q[..., None])[..., 0]
    bary /= bary.sum(1, keepdims=True)
    P, N = head.open, head.normals()
    root = np.einsum('nk,nkj->nj', bary, P[head.f[t]])
    nrm = unit(np.einsum('nk,nkj->nj', bary, N[head.f[t]]))
    n, locks = len(root), 520
    T, az, x = ridge(q)[:, None], azimuth(q), (q[:, :1] - MID)
    fore = smoothstep(.1, 1.5, q[:, 2:3]) * T                    # 1 along the forehead
    seeds = q[rng.choice(n, locks, replace=False)]
    lock = np.argmin(((q[:, None] - seeds[None]) ** 2).sum(-1), 1)
    lean = rng.normal(0, 1, (locks, 3))[lock]
    stray = rng.normal(0, 1, (n, 3))
    X, Y, Z = np.eye(3)
    # On top it was combed straight back from the forehead, and the user asked why the short hair grows backwards,
    # against itself (2026-12-29). Hair of 5 cm does not lie against the way it grows: on the front of the head that
    # is forward (the transplant surgeons: "hair should point forward from one fronto-temporal angle to the other"),
    # round the crown away from the whorl, at the temples down and back. So it comes forward and up out of the
    # forehead, turns aside at the part and lies across the head; only from the crown on does it go back, and along
    # the edge of the top it turns down and back into the sides.
    part = x - .48 - .09 * noise(q, .30, 31)[:, None]            # (the part stays where it is as the hair grows)
    aside = lerp(-1., 1., smoothstep(-.10, .10, part)) * X       # to his right of the part, to his left of it
    long_ = smoothstep(.10, -.10, part)                          # 1 on the long side of the part, his right
    aft = smoothstep(-.10, -1.10, q[:, 2:3])                     # 1 from the crown on, where the part ends
    outer = smoothstep(.45, 1.25, np.abs(x))                     # 1 where the top goes over into the side
    brim = smoothstep(.75, 1.55, q[:, 2:3]) * T                  # 1 where it comes out of the forehead

    def lay(back, down):
        back = lerp(back, back - .25, brim)                      # (in front it leans forward rather than back)
        flat = lerp(aside * .65 - Z * (.55 + back) - Y * (.25 + down), aside - Z * back - Y * down, long_)   # the short side goes down and back
        return tangential(lerp(lerp(flat, aside * .45 - Z * .85 - Y * (.45 + down), outer), -Z - Y * (.20 + down), aft), nrm)
    rise = unit(nrm * .55 + Z * .30 + Y * .60 + aside * .25)
    top = [nrm * .28 + lerp(lay(.20, 0.) * .85, rise, brim),
           nrm * lerp(.04, .12, brim) + lay(.08, .10),
           lay(.28, .15) - nrm * lerp(.12, .16, brim)]
    # Round the sides: flat, down and back.
    back = smoothstep(95, 150, az)[:, None]
    down = tangential(-Y - Z * lerp(.85, .10, back) - x * X * .10 * back, nrm)
    side = [nrm * .42 + down, nrm * .16 + down, nrm * .05 + down]
    ways = [unit(lerp(unit(s), unit(t_), T) + lean * lerp(lerp(.10, .13, T), .025, fore) + stray * lerp(.11, .05, T)) for s, t_ in zip(side, top)]
    fade = smoothstep(-.1, 2.3, q[:, 1])
    rim = edge(q)
    single = rng.random(n) < rim * 1.15                        # hairs that stand alone
    size = (1 - rim * rng.uniform(.10, .75, n)) * (1 - .38 * T[:, 0] * smoothstep(.55, 1.15, np.abs(x[:, 0]))) * lerp(lerp(.085, .31, fade) + .15 * smoothstep(1.9, 3.3, q[:, 1]), lerp(.62, 1.25, smoothstep(-1.1, 1.5, q[:, 2])), T[:, 0]) * rng.uniform(.80, 1.12, n)
    lift = lerp(.012, .05, T[:, 0]) + rng.uniform(0, .05, n) * T[:, 0]
    skull = Skull(P, head.f)
    short = skull.lay(style(root, ways, size, skull, lift, STATIONS), lift + lerp(.05, .08, T[:, 0]), lerp(1., .46, T[:, 0]))
    short = gather(short, lock + locks * (part[:, 0] > 0), 2 * locks, lerp(.08, .36, T[:, 0]) * (1 - .85 * rim))   # (no lock reaches across the part)
    # Grown out. The hair is fine and wavy: it stands up only at the root, lies over under its own weight, swings to
    # and fro in locks, and turns away from the head where it meets the ears and the collar.
    # The cut: a long fringe, parted with the fingers. From the crown forward hair grows towards the forehead, so it
    # comes down in front; the hand divides it a little to his left of the middle, not in a clean line, and it falls to
    # both sides, across the forehead to the brow and past the temple, more of it on his right.
    line = x - .48 - .09 * noise(q, .30, 31)[:, None] - .05 * lean[:, :1]
    way = lerp(-1., 1., smoothstep(-.07, .07, line))           # to his left of the part, to his right beyond it
    outer = smoothstep(.35, 1.25, np.abs(x))                   # 1 where the top falls over the side
    front = smoothstep(-.35, 1.05, q[:, 2:3]) * T              # 1 where it comes forward, 0 behind the crown
    near = np.exp(-(line / .28) ** 2) * front                  # beside the part it rises over the fingers' track
    fringe = smoothstep(.95, 1.75, q[:, 2:3]) * T              # 1 at the forehead itself
    falls = ((rng.random(locks) < .10)[lock][:, None] & ~single[:, None]) * fringe * smoothstep(.95, .60, np.abs(x)) * smoothstep(.10, .30, np.abs(line))   # a lock that hangs loose
    heavy = [unit(nrm * lerp(.34, .40, front) + nrm * .30 * near + way * X * lerp(.30, .55, front) + Z * lerp(-.35, lerp(-.05, .22, fringe), front) + Y * .14 * fringe + lean * .06),
             unit(way * X * lerp(.55, 1.0, front) * (1 - .68 * outer) + Z * lerp(-.75, lerp(-.06, .22, fringe), front) * (1 - outer) - Y * lerp(.75 * outer, .16 + .85 * outer, front) + lean * .09),
             unit(way * X * lerp(.30, .34, front) * (1 - .85 * outer) - Z * lerp(.45, lerp(.16, .20, fringe), front) - Y * lerp(lerp(.50, 1.20, outer), 1.15, front) - nrm * .22 * (1 - front) + lean * .10)]
    heavy[1] = unit(lerp(heavy[1], unit(way * X * .62 + Z * .30 - Y * .55 + lean * .10), falls))
    heavy[2] = unit(lerp(heavy[2], unit(way * X * .12 - Y * 1.2 + lean * .10), falls))
    low = smoothstep(1.9, .5, q[:, 1:2])                       # 1 at the nape
    ears = smoothstep(2.9, 2.2, q[:, 1:2]) * smoothstep(110, 92, az)[:, None]
    flick = np.maximum(.60 * low, .40 * ears) * rng.uniform(.35, 1.3, locks)[lock][:, None]
    loose = [unit(nrm * .26 + down + lean * .06), unit(nrm * .0 + down - Z * .30 * ears + lean * .10),
             unit(nrm * (flick - .12) + down * (1 - .55 * np.clip(flick, 0, 1)) - Z * .35 * ears + Y * .35 * flick * low + lean * .13)]
    ways2 = [unit(lerp(unit(s), unit(t_), T) + stray * .06) for s, t_ in zip(loose, heavy)]
    size2 = lerp(lerp(.60, 1.30, fade), lerp(1.55, 2.80 + .20 * fringe[:, 0], front[:, 0]) * (1 - .30 * falls[:, 0]), T[:, 0]) * rng.uniform(.80, 1.10, n) * (1 - .45 * rim * single) * rng.uniform(.88, 1.10, locks)[lock]
    lift2 = lerp(.030, .055, T[:, 0]) + rng.uniform(0, .055, n)
    long = style(root, ways2, size2, skull, lift2, STATIONS)
    for _ in range(3):                                         # no corners where it turns over the temple
        long[:, 1:-1] = .25 * long[:, :-2] + .5 * long[:, 1:-1] + .25 * long[:, 2:]
    pair, both = lock + locks * (line[:, 0] > 0), 2 * locks   # no lock reaches across the part
    # Neighbours swing together: a crest lies at one place on the head, whichever hair passes there, and wanders.
    flow = unit(long[:, -1] - long[:, 0])
    flow = unit(np.stack([np.bincount(pair, flow[:, k], both) for k in range(3)], 1))[pair]
    crest = lerp(1.02, 1.45, front[:, 0]) * (1 + .14 * lean[:, 0].clip(-1.5, 1.5))              # 45-68 mm from crest to crest, longer and looser in front
    phase = (root * flow).sum(1) / crest * 2 * np.pi + 1.5 * noise(q, .55, 21) + .55 * lean[:, 1] + rng.normal(0, .22, n)
    swing = lerp(.110, lerp(.160, .125, front[:, 0]), T[:, 0]) * (1 + .28 * lean[:, 2].clip(-1.5, 1.5)) * rng.uniform(.8, 1.2, n)
    long = wave(long, nrm, swing, crest, phase, skull, lift2, off=.20)
    long = skull.lay(long, lift2 + .05, lerp(lerp(.22, .30, T), .34, front)[:, 0])
    long = longer(short, gather(long, pair, both, lerp(.45, lerp(.72, .62, front[:, 0]), T[:, 0]) * (1 - .7 * rim)), long)
    # What is clipped short stands as single hairs, not as tufts.
    width = np.minimum(lerp(.030, .054, T[:, 0]), .16 * size) * rng.uniform(.75, 1.3, n) 
    width = np.where(single, rng.uniform(.016, .030, n), width * (1 - .5 * rim))
    soft = unit(nrm + .30 * lean * lerp(.4, 1, T) + rng.normal(0, .10, (n, 3)))
    tone = rng.uniform(.80, 1.16, locks)[lock] ** T[:, 0] * rng.uniform(.80, 1.20, n) * lerp(1.25, .92, T[:, 0]) * (1 + .45 * rim)
    return pack(short, long, nrm, width, width * lerp(lerp(1.9, 1.4, T[:, 0]) * lerp(2., 1., np.clip(size / .25, 0, 1)), .85, rim), soft, np.where(single, 6 + rng.integers(0, 2, n), rng.integers(0, 6, n)), tone)


def trimmed(q):
    """How thick Milo's beard stands: 1 and more round the mouth and on the chin, thinner along the jaw,
    loose on the cheeks and the throat."""
    from skin import beard
    u, y, z = np.abs(q[:, 0] - MID), q[:, 1], q[:, 2]
    lip = smoothstep(.585, .635, y) * smoothstep(.98, .84, y) * smoothstep(.72, .54, u) * lerp(.72, 1, smoothstep(.03, .13, u))
    corner = np.exp(-((u - .66) / .17) ** 2) * smoothstep(.98, .72, y) * smoothstep(-.35, .0, y)
    chin = smoothstep(.19, .07, y) * smoothstep(-.72, -.45, y) * smoothstep(.95, .62, u)
    soul = smoothstep(-.02, .06, y) * smoothstep(.22, .15, y) * smoothstep(.17, .08, u)
    round_ = np.maximum.reduce([lip, corner, chin, soul]) * smoothstep(1.0, 1.5, z)
    edge = lerp(.24, 1.02, smoothstep(.62, 1.42, u))            # the jaw's band climbs to the ears
    jaw = np.exp(-(np.maximum(y - edge, 0) / .26) ** 2) * smoothstep(-.95, -.45, y)
    patchy = .85 + .30 * noise(q, .14, 11)
    lobe = smoothstep(1.38, 1.48, u) * smoothstep(.25, .5, y)
    cheek = 1 - smoothstep(1.08, 1.24, y) * smoothstep(1.40, 1.26, u)      # an inch below the eye the cheek is bare
    return beard(q[:, 0], y, z) * (1 - lobe) * cheek * np.maximum(round_ * (1 + .7 * lip), (.08 + .62 * jaw) * patchy)


def scruff(head, count):
    """Milo's beard: kept to one short length, a little fuller on the chin; and what it becomes when he lets it go."""
    rng = np.random.default_rng(17)
    sf = Surface(head.scan, head.f, head.uv, 64)
    sf.rng = rng
    # (hairs stand where it is full; on cheeks and throat most of it is stubble, which the skin's own picture shows)
    full = lambda q: smoothstep(1.02, .62, np.abs(q[:, 0] - MID) + .55 * np.maximum(q[:, 1] - .55, 0)) * smoothstep(-.62, -.28, q[:, 1])
    t, q, _, _ = sf.scatter(count, lambda q: trimmed(q) * lerp(.62, 1., full(q)))
    # None on the inside of the lips, which lies behind the face at the same place.
    from face import front
    u = np.abs(q[:, 0] - MID)
    near = np.flatnonzero((u < .75) & (q[:, 1] > .0) & (q[:, 1] < .9))
    out = np.ones(len(q), bool)
    out[near] = front(head.scan, head.f, q[near, 0], q[near, 1]) - q[near, 2] < .03
    t, q = t[out], q[out]
    a, b, c = (head.scan[head.f[t][:, k]] for k in range(3))
    bary = np.linalg.solve(np.stack([a, b, c], 2) + np.eye(3) * 1e-9, q[..., None])[..., 0]
    bary /= bary.sum(1, keepdims=True)
    root = np.einsum('nk,nkj->nj', bary, head.open[head.f[t]])
    nrm = unit(np.einsum('nk,nkj->nj', bary, head.normals()[head.f[t]]))
    # The scan has a second wall inside the jaw: only what grows on the skin itself is kept.
    import rebase
    P, Q, _ = rebase.new_head()
    skin = Skull(P, Q).tree
    here = np.array([(skin.find_nearest(Vector(p))[3] or 0) < .05 for p in root])
    t, q, bary, root, nrm = (v[here] for v in (t, q, bary, root, nrm))
    n, locks = len(root), 420
    u, y = np.abs(q[:, 0] - MID), q[:, 1]
    s = np.sign(q[:, 0] - MID)[:, None]
    lock = np.argmin(((q[:, None] - q[rng.choice(n, locks, replace=False)][None]) ** 2).sum(-1), 1)
    X, Y, Z = np.eye(3)
    lip = smoothstep(.50, .66, y) * smoothstep(.90, .55, u) * smoothstep(1.4, 1.8, q[:, 2])
    chin = smoothstep(.16, -.05, y) * smoothstep(.85, .45, u) * smoothstep(1.0, 1.5, q[:, 2])
    L, C = lip[:, None], chin[:, None]
    down = tangential(-Y + s * X * lerp(-.10, .50, L) * (1 - .6 * C) + Z * .12, nrm)
    stray = rng.normal(0, 1, (n, 3)) * .20 + rng.normal(0, 1, (locks, 3))[lock] * .16
    stand = lerp(.42, .72, C) * (1 - .15 * L)
    bow = unit(np.cross(nrm, down)) * (rng.normal(0, .38, n))[:, None]              # each hair has a bend of its own
    ways = [unit(nrm * stand * 1.5 + down + stray), unit(nrm * stand * .7 + down + bow + stray), unit(nrm * .06 + down * (1 - .2 * C) - Y * .45 * C - bow * .6 + stray)]
    size = np.maximum(lerp(.078, .180, chin), .190 * lip) * lerp(.70, 1., np.clip(trimmed(q) * 1.6, 0, 1)) * rng.uniform(.62, 1.25, n)
    skull, lift = Skull(head.open, head.f), np.full(n, .010)
    short = gather(style(root, ways, size, skull, lift, 4), lock, locks, .45 * chin)
    # A hair of the beard is twice as thick as one of the head and lopsided: grown, it kinks, each in its own way,
    # and the whole hangs from the cheeks and stands off the chin.
    ways2 = [ways[0], unit(ways[1] + s * X * .35 * L - Y * .25 * (1 - L)), unit(nrm * lerp(.10, .30, C) + down * .8 + s * X * .8 * L - Y * lerp(.55, .35, C) * (1 - L) - bow * .8 * (1 - .6 * L) + stray * lerp(1.3, .8, L))]
    long = style(root, ways2, size * lerp(2.05, 1.6, lip), skull, lift, 4)
    long = wave(long, nrm, lerp(.024, .034, chin) * (1 - .45 * lip) * rng.uniform(.4, 1.5, n), rng.uniform(.17, .30, n), rng.uniform(0, 6.28, n), skull, lift, 0)
    long = longer(short, gather(long, lock, locks, .20 + .30 * chin), long)
    # The moustache is kept off the mouth: a hair that would hang over the lips stays as short as that takes.
    over = lambda p: ((p[..., 1] < .515) & (np.abs(p[..., 0] - MID) < .38)).any(1) & (root[:, 1] > .48)
    for _ in range(18):
        short = np.where(over(short)[:, None, None], root[:, None] + (short - root[:, None]) * .85, short)
    long = np.where(over(long)[:, None, None], root[:, None] + (short - root[:, None]) * 1.04, long)
    width = rng.uniform(.8, 1.3, n) * lerp(.0078, .019, np.maximum(chin, .75 * lip))
    soft = unit(nrm + rng.normal(0, .22, (n, 3)))
    return dict(pack(short, long, nrm, width, width * lerp(1.7, 1.15, chin), soft, 6 + rng.integers(0, 2, n), rng.uniform(.75, 1.45, n) * lerp(1, .86, lip)), rooted=(t, bary))


def whiskers(head, who, count):
    """Curtis's kept moustache and goatee."""
    rng = np.random.default_rng(17)
    sf = Surface(head.scan, head.f, head.uv, 64)
    sf.rng = rng
    t, q, _, _ = sf.scatter(count, goatee)
    a, b, c = (head.scan[head.f[t][:, k]] for k in range(3))
    bary = np.linalg.solve(np.stack([a, b, c], 2) + np.eye(3) * 1e-9, q[..., None])[..., 0]
    bary /= bary.sum(1, keepdims=True)
    root = np.einsum('nk,nkj->nj', bary, head.open[head.f[t]])
    nrm = unit(np.einsum('nk,nkj->nj', bary, head.normals()[head.f[t]]))
    n = len(root)
    u = np.abs(q[:, 0] - MID)
    s = np.sign(q[:, 0] - MID)
    lip = smoothstep(.55, .66, q[:, 1]) * smoothstep(.65, .5, u)
    way = np.stack([s * lerp(.10, .75, lip), -np.ones(n), .10 * np.ones(n)], 1)
    comb = tangential(way + rng.normal(0, .22, (n, 3)), nrm)
    up = np.radians(rng.uniform(18, 46, n))
    full = lerp(.30, .20, lip) * lerp(.50, 1.0, smoothstep(1.4, .3, u)) * rng.uniform(.50, 1.15, n) * .55 * lerp(.45, 1, smoothstep(.10, .60, goatee(q)))     # shorter towards its edges
    skull = Skull(head.open, head.f)
    long = grow(root, nrm * np.sin(up)[:, None] + comb * np.cos(up)[:, None], comb, full, np.full(n, .5), np.full(n, .8), skull, np.full(n, .012), .7, rng, 2)
    width = rng.uniform(.014, .027, n)
    soft = unit(nrm + rng.normal(0, .2, (n, 3)))
    return dict(pack(long, long, nrm, width, width, soft, 6 + rng.integers(0, 2, n), rng.uniform(.42, .95, n) * lerp(1, .92, lip)), rooted=(t, bary))


def goatee(q):
    """Moustache, the corners of the mouth and the chin; full sideburns come with the hair."""
    u = np.abs(q[:, 0] - MID)
    y, z = q[:, 1], q[:, 2]
    lip = smoothstep(.62, .69, y) * smoothstep(.88, .80, y) * smoothstep(.60, .50, u)
    corner = smoothstep(-.30, -.12, y) * smoothstep(.80, .66, y) * np.exp(-((u - lerp(.50, .60, smoothstep(-.10, .25, y))) / .085) ** 2)
    chin = smoothstep(.12, .02, y) * smoothstep(-.52, -.36, y) * smoothstep(.56, .42, u + .25 * np.abs(y + .1))
    soul = smoothstep(.02, .10, y) * smoothstep(.20, .14, y) * smoothstep(.12, .06, u)
    ragged = .30 * noise(q, .085, 23) + .22 * noise(q, .035, 24)                # (it is trimmed, not cut out with a stencil)
    return np.clip(np.maximum.reduce([lip, corner, chin, soul]) * (1.12 + ragged) - .10, 0, 1) * smoothstep(1.5, 1.8, z)


def afro(head, count=10500):
    """Curtis's hair: a dark rounded mass that closes on the hairline, under a coat of curls."""
    rng = np.random.default_rng(27)
    P, N, S = head.open, head.normals(), head.scan
    inside = scalp('curtis', S, .16)
    az = azimuth(S)
    centre = np.array([MID, 2.05, .10])
    # How far a point is inside the hairline decides how thick the hair stands there.
    q = np.array(LINE['curtis'], float)
    depth = np.maximum(S[:, 1] - np.interp(az, q[:, 0], q[:, 1]), 0)
    thick = lerp(.56, .86, smoothstep(2.4, 3.6, S[:, 1])) * np.clip(depth / .75, 0, 1) ** .66 * inside     # (it rises from the skin by degrees, or it sits on him like a cap)
    thick *= lerp(1, .80, smoothstep(70, 86, az) * smoothstep(2.3, 1.9, S[:, 1]))
    out = unit(P - centre)
    out = unit(out + N * .4)
    f = head.f[(inside[head.f] > .02).any(1)]
    used = np.unique(f)
    back = np.full(len(P), -1)
    back[used] = np.arange(len(used))
    bump = 1 + .07 * fbm(P[used], .30, 3, 2)
    core = P[used] + out[used] * (thick[used] * .84 * bump)[:, None] + N[used] * .012
    core_f = back[f]
    # Curls stand on the mass and break its outline.
    sf = Surface(core, core_f, np.zeros((len(core_f), 3, 2)), 8)
    sf.rng = rng
    t, r, n, _ = sf.scatter(count, lambda c: np.ones(len(c)))
    ends = np.clip(depth[used] / .22, 0, 1) * inside[used]
    held = ends[core_f[t]].min(1) > .10
    t, r, n = t[held], r[held], n[held]
    th = thick[used][core_f[t][:, 0]]
    k = len(r)
    way = unit(n + rng.normal(0, .55, (k, 3)))
    size = lerp(.060, .150, smoothstep(.05, .5, th)) * rng.uniform(.70, 1.45, k)
    start = r - n * (size * .45)[:, None]
    s = np.linspace(0, 1, 3)[None, :, None]
    path = start[:, None] + way[:, None] * size[:, None, None] * s * 1.25
    face = unit(np.cross(way, rng.normal(0, 1, (k, 3))))
    cards = pack(path, path, face, size * 1.15, size * 1.15, unit(n + .35 * rng.normal(0, 1, (k, 3))), rng.integers(0, 4, k), rng.uniform(.7, 1.35, k))
    return dict(p=core, f=core_f, edge=np.clip(depth[used] / .22, 0, 1) * inside[used]), cards


# ------------------------------------------------------------------- strand sheets
def sheet(kind, w=1024, h=512):
    """Red: brightness of each strand. Green: cover. Drawn from the root (bottom row) to the tip."""
    rng = np.random.default_rng(3)
    cover, light = np.zeros((h, w), np.float32), np.full((h, w), .5, np.float32)
    x = np.arange(w)

    def strand(xs, ys, r, tone, a=1.):
        """A polyline of soft dots, dense enough to join."""
        for cx, cy, rr in zip(xs, ys, r):
            x0, x1, y0, y1 = int(cx - rr - 2), int(cx + rr + 3), int(cy - rr - 2), int(cy + rr + 3)
            x0, y0, x1, y1 = max(x0, lo), max(y0, 0), min(x1, hi), min(y1, h)
            if x1 <= x0 or y1 <= y0:
                continue
            d = np.hypot(np.arange(x0, x1)[None] - cx, np.arange(y0, y1)[:, None] - cy)
            v = np.clip(rr + .6 - d, 0, 1) * a
            c = cover[y0:y1, x0:x1]
            light[y0:y1, x0:x1] = np.where(v > c * .6, tone, light[y0:y1, x0:x1])
            cover[y0:y1, x0:x1] = np.maximum(c, v)
    if kind == 'straight':
        tiles = 8
        for t in range(tiles):
            lo, hi = t * w // tiles + 3, (t + 1) * w // tiles - 3
            # From a few steps away only the outline of a tile is left, so each is cut as two or three
            # pointed locks with air between them, not as an even brush.
            few = t >= 6
            locks = np.linspace(lo, hi, 4 if few else rng.integers(3, 5))
            for a0, a1 in zip(locks[:-1], locks[1:]):
                m, half = (a0 + a1) / 2, (a1 - a0) / 2
                tip, top = m + rng.normal(0, half * .5), h * rng.uniform(.78, .99)
                sway = rng.uniform(-9, 9)
                for _ in range(3 if few else 15):
                    a = m + rng.uniform(-1, 1) * half * (.7 if few else .98)
                    s = np.linspace(0, 1, 240)
                    end = lerp(a, tip, rng.uniform(.72, 1.0))
                    xs = lerp(a, end, s ** 1.35) + sway * np.sin(s * 3.1) + rng.uniform(-2, 2) * np.sin(s * 7)
                    strand(xs, s * top * rng.uniform(.80, 1.0), lerp(2.6, .8, s ** 1.4), rng.uniform(.2, .98))
        rng = np.random.default_rng(41)
        for t in range(6):                                 # Milo's hair: single hairs, loosely together, thinning out to the tips
            lo, hi = t * w // tiles + 3, (t + 1) * w // tiles - 3
            cover[:, lo - 3:hi + 3], light[:, lo - 3:hi + 3] = 0, .5
            m, half = (lo + hi) / 2, (hi - lo) / 2
            meet = m + rng.uniform(-.6, .6, 3) * half
            for _ in range(30):
                a = m + rng.uniform(-1, 1) * half * .97
                s = np.linspace(0, 1, 300)
                end = lerp(a, meet[np.argmin(np.abs(meet - a))], rng.uniform(.15, .75))
                xs = lerp(a, end, s ** 1.6) + rng.uniform(-5, 5) * np.sin(s * 3.1) + rng.uniform(-2, 2) * np.sin(s * 7)
                strand(xs, s * h * rng.uniform(.62, .995), lerp(1.25, .45, s ** 1.5), rng.uniform(0, 1) ** 1.4)
    else:
        tiles = 4
        for t in range(tiles):
            lo, hi = t * w // tiles + 6, (t + 1) * w // tiles - 6
            m, half = (lo + hi) / 2, (hi - lo) / 2
            for k in range(9):
                a = m + rng.uniform(-.62, .62) * half
                s = np.linspace(0, 1, 420)
                turns, rad = rng.uniform(2.2, 4.2), rng.uniform(17, 30)
                reach = h * rng.uniform(.45, .93)
                phase = rng.uniform(0, 6.283)
                xs = a + (a - m) * .30 * s + rad * np.sin(s * turns * 6.283 + phase) * lerp(.7, 1, s)
                ys = s * reach + rad * .9 * np.cos(s * turns * 6.283 + phase)
                strand(xs, ys, np.full(420, rng.uniform(4.2, 6.2)), rng.uniform(.15, .98))
    return np.stack([light, cover, np.zeros_like(cover)], -1)
