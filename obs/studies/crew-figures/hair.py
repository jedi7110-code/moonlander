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
LINE = {
    'milo': [(0, 2.88), (10, 2.89), (20, 2.96), (29, 3.03), (37, 2.82), (45, 2.46), (53, 2.14), (61, 1.94), (68, 1.72), (72, 1.24), (78, 1.20), (81, 1.60), (84, 1.97), (97, 2.00), (104, 1.74), (110, 1.18), (120, .52), (135, .08), (150, -.10), (180, -.18)],
    'curtis': [(0, 2.80), (12, 2.81), (24, 2.84), (33, 2.80), (39, 2.50), (46, 2.24), (54, 2.05), (62, 1.90), (67, 1.66), (70, .98), (78, .92), (81, 1.55), (84, 1.97), (97, 2.00), (104, 1.74), (110, 1.18), (120, .55), (135, .15), (150, .0), (180, -.06)],
}
SEGMENTS = 4


def azimuth(p):
    return np.degrees(np.arctan2(np.abs(p[:, 0] - MID), p[:, 2] - .15))


def scalp(who, p, edge=.10):
    """1 well inside the hair, 0 outside the hairline; the edge is a little ragged."""
    q = np.array(LINE[who], float)
    h = np.interp(azimuth(p), q[:, 0], q[:, 1])
    rag = .035 * noise(p, .07, 3) + .02 * noise(p, .03, 9)
    return smoothstep(-edge * .3, edge, p[:, 1] - h + rag) * (p[:, 1] > -.5)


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


def crop(head, count=6400):
    """Milo's hair: short at the sides, a rough thumb's length on top, forward and up."""
    rng = np.random.default_rng(7)
    sf = Surface(head.scan, head.f, head.uv, 64)
    sf.rng = rng
    top_ = lambda q: smoothstep(2.35, 3.15, q[:, 1])
    t, q, _, _ = sf.scatter(count, lambda q: scalp('milo', q) * (.62 + .38 * top_(q)))
    keep = scalp('milo', q) > .25
    t, q = t[keep], q[keep]
    # The same places on Milo's own head.
    a, b, c = (head.scan[head.f[t][:, k]] for k in range(3))
    bary = np.linalg.solve(np.stack([a, b, c], 2) + np.eye(3) * 1e-9, q[..., None])[..., 0]
    bary /= bary.sum(1, keepdims=True)
    P, N = head.open, head.normals()
    root = np.einsum('nk,nkj->nj', bary, P[head.f[t]])
    nrm = unit(np.einsum('nk,nkj->nj', bary, N[head.f[t]]))
    n = len(root)
    T, az = top_(q), azimuth(q)
    frontal = smoothstep(60, 15, az) * T
    # Locks: neighbours lean the same way and meet at their tips.
    seeds = q[rng.choice(n, 230, replace=False)]
    lock = np.argmin(((q[:, None] - seeds[None]) ** 2).sum(-1), 1)
    lean = unit(rng.normal(0, 1, (230, 3)))[lock]
    middle = np.stack([np.bincount(lock, root[:, k], 230) for k in range(3)], 1) / np.maximum(np.bincount(lock, minlength=230), 1)[:, None]
    crown = q - np.array([MID + .12, 3.55, -.95])
    whorl = np.cross(crown, [0, 1, 0]) * np.exp(-(crown ** 2).sum(1) / .5)[:, None]
    ahead = np.stack([-.25 * np.ones(n), .1 * np.ones(n), np.ones(n)], 1)
    down = np.stack([.0 * np.ones(n), -np.ones(n), -.45 * smoothstep(100, 40, az)], 1)
    comb = tangential(lerp(down, ahead, T[:, None]) + whorl * 1.5 + lean * .55 * T[:, None] + rng.normal(0, .16, (n, 3)), nrm)
    skull = Skull(P, head.f)
    # Fresh from the clippers.
    up = np.radians(lerp(16, 52, T) + 14 * frontal + rng.normal(0, 7, n))
    first = nrm * np.sin(up)[:, None] + comb * np.cos(up)[:, None] + lean * .30 * T[:, None]
    fade = smoothstep(.0, 1.4, q[:, 1])
    size = lerp(lerp(.13, .25, fade), .62, T ** 1.2) * rng.uniform(.78, 1.12, n) * (1 - .22 * frontal)
    lift = lerp(.030, .055, T) + rng.uniform(0, .05, n)
    short = grow(root, first, comb, size, np.full(n, .55), np.full(n, .10), skull, lift, .10 * T, rng)
    short += ((middle[lock] - root) * (.35 * T)[:, None])[:, None] * (np.linspace(0, 1, SEGMENTS + 1) ** 2)[None, :, None]
    # Two weeks on: heavier, over the ears and the collar, falling across the forehead.
    rng = np.random.default_rng(8)
    comb2 = tangential(lerp(down * [1, 1, .4], ahead + np.array([-.45, 0, -.2]) + np.sign(q[:, :1] - MID - .25) * np.array([.75, 0, 0]), T[:, None] * .9) + whorl + lean * .40 + rng.normal(0, .12, (n, 3)), nrm)
    up2 = np.radians(lerp(24, 46, T) + rng.normal(0, 8, n))
    size2 = lerp(lerp(.62, 1.02, fade), 1.55, T) * rng.uniform(.80, 1.10, n) * (1 - .18 * frontal)
    lift2 = lerp(.06, .11, T) + rng.uniform(0, .13, n)
    first2 = nrm * np.sin(up2)[:, None] + comb2 * np.cos(up2)[:, None] + lean * .22
    long = grow(root, first2, comb2, size2, np.full(n, .35), np.full(n, .95), skull, lift2, .28, rng)
    long += ((middle[lock] - root) * .45)[:, None] * (np.linspace(0, 1, SEGMENTS + 1) ** 2)[None, :, None]
    width = lerp(.070, .092, T) * rng.uniform(.75, 1.3, n)
    soft = unit(nrm + .35 * lean + rng.normal(0, .12, (n, 3)))
    return pack(short, long, nrm, width, width * 1.5, soft, rng.integers(0, 6, n), rng.uniform(.75, 1.25, n) * lerp(.92, 1.06, T))


def whiskers(head, who, count):
    """The beard. On Milo it starts at nothing; on Curtis it is a kept moustache and goatee."""
    from skin import beard
    rng = np.random.default_rng(17)
    sf = Surface(head.scan, head.f, head.uv, 64)
    sf.rng = rng
    where = (lambda q: beard(q[:, 0], q[:, 1], q[:, 2])) if who == 'milo' else goatee
    t, q, _, _ = sf.scatter(count, where)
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
    full = lerp(.30, .22, lip) * lerp(.50, 1.0, smoothstep(1.4, .3, u)) * rng.uniform(.60, 1.2, n)
    if who == 'curtis':
        full = full * .55
    skull = Skull(head.open, head.f)
    long = grow(root, nrm * np.sin(up)[:, None] + comb * np.cos(up)[:, None], comb, full, np.full(n, .5), np.full(n, .8), skull, np.full(n, .012), .25 if who == 'milo' else .7, rng, 2)
    width = rng.uniform(.022, .040, n)
    short = long if who == 'curtis' else np.broadcast_to(root[:, None], long.shape) - nrm[:, None] * .01
    soft = unit(nrm + rng.normal(0, .2, (n, 3)))
    return pack(np.array(short), long, nrm, width, width, soft, 6 + rng.integers(0, 2, n), rng.uniform(.8, 1.3, n) * lerp(1, .95, lip))


def goatee(q):
    """Moustache, the corners of the mouth and the chin; full sideburns come with the hair."""
    u = np.abs(q[:, 0] - MID)
    y, z = q[:, 1], q[:, 2]
    lip = smoothstep(.62, .69, y) * smoothstep(.88, .80, y) * smoothstep(.60, .50, u)
    corner = smoothstep(.0, .1, y) * smoothstep(.80, .66, y) * np.exp(-((u - .60) / .075) ** 2)
    chin = smoothstep(.12, .02, y) * smoothstep(-.52, -.36, y) * smoothstep(.56, .42, u + .25 * np.abs(y + .1))
    soul = smoothstep(.02, .10, y) * smoothstep(.20, .14, y) * smoothstep(.12, .06, u)
    return np.clip(np.maximum.reduce([lip, corner, chin, soul]), 0, 1) * smoothstep(1.5, 1.8, z)


def afro(head, count=5200):
    """Curtis's hair: a dark rounded mass that closes on the hairline, under a coat of curls."""
    rng = np.random.default_rng(27)
    P, N, S = head.open, head.normals(), head.scan
    inside = scalp('curtis', S, .16)
    az = azimuth(S)
    centre = np.array([MID, 2.05, .10])
    # How far a point is inside the hairline decides how thick the hair stands there.
    q = np.array(LINE['curtis'], float)
    depth = np.maximum(S[:, 1] - np.interp(az, q[:, 0], q[:, 1]), 0)
    thick = lerp(.60, .92, smoothstep(2.4, 3.6, S[:, 1])) * np.sqrt(np.clip(depth / .75, 0, 1)) * inside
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
    held = ends[core_f[t]].min(1) > .16
    t, r, n = t[held], r[held], n[held]
    th = thick[used][core_f[t][:, 0]]
    k = len(r)
    way = unit(n + rng.normal(0, .55, (k, 3)))
    size = lerp(.09, .22, smoothstep(.05, .5, th)) * rng.uniform(.75, 1.35, k)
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
