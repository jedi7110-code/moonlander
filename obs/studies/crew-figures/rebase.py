"""The scan's points laid on the head Milo gets (person.py).

The head that is drawn has its own points. What was made on the scan's still needs them: the roots of hair and beard, the
places along the scalp, the neck that fits the collar. So every point of the scan gets a place on the new head.

Units are the scan's (1 = 55 mm, x to his left from MID, y up, z forward).
"""
import os
import numpy as np
import person
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scan import MID
from sculpting import smoothstep, lerp, unit, noise, normals

HERE = os.path.dirname(os.path.abspath(__file__))

# The same places on both heads: on Milo as he was (out from the middle, y), and by name on the head he gets.
MARKS = [
    ((0, 1.92), 'n'), ((0, 1.17), 'prn'), ((0, .840), 'sn'), ((.300, 1.130), 'al'), ((0, .600), 'ls'), ((0, .480), 'sto'), ((0, .360), 'li'),
    ((0, .140), 'sl'), ((0, -.030), 'pg'), ((0, -.300), 'gn'), ((.530, .508), 'ch'), ((.350, 1.671), 'en'), ((.900, 1.654), 'ex'), ((.62, 1.97), 'kas_orta'),
]


def _rbf(c, d, soft=.02):
    n, P = len(c), np.c_[np.ones(len(c)), c]
    K = np.linalg.norm(c[:, None] - c[None], axis=2)
    A = np.block([[-K - soft * np.eye(n), P], [P.T, np.zeros((4, 4))]])
    w = np.linalg.solve(A, np.vstack([d, np.zeros((4, 3))]))

    def field(p):
        out = np.empty((len(p), 3))
        for a in range(0, len(p), 20000):
            q = p[a:a + 20000]
            out[a:a + 20000] = -np.linalg.norm(q[:, None] - c[None], axis=2) @ w[:-4] + np.c_[np.ones(len(q)), q] @ w[-4:]
        return out
    return field


def _both(rows):
    """Marks off the middle count on either side."""
    return np.array([(MID + s * u, y, z) for u, y, z in rows for s in ((1,) if u == 0 else (-1, 1))])


def _front(tree, u, y):
    hit = tree.ray_cast(Vector((MID + u, y, 5.)), Vector((0, 0, -1)))[0]
    assert hit is not None, (u, y)
    return hit.z


def new_head():
    """The skin of the head Milo gets (person.py), without what lies inside; and where the marks are on it."""
    q = person.milo()
    inside = np.array([n in ('agizici', 'burunici', 'kapakici') for n in q.names])[q.part]
    there = []
    for _, name in MARKS:
        p = [q.where(name + e) for e in (('',) if name in q.at else ('_L', '_R'))]
        there.append((0. if len(p) == 1 else np.mean([abs(v[0] - MID) for v in p]), np.mean([v[1] for v in p]), np.mean([v[2] for v in p])))
    return q.open, q.f[~inside[q.f].any(1)], there


def _normals(q, f):
    n = np.zeros_like(q)
    m = np.cross(q[f[:, 1]] - q[f[:, 0]], q[f[:, 2]] - q[f[:, 0]])
    for k in range(3):
        n += np.stack([np.bincount(f[:, k], m[:, j], len(q)) for j in range(3)], 1)
    return unit(n)


class Skin:
    """Who neighbours whom: moves are shared out over it."""

    def __init__(self, f, n):
        e = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
        self.a, self.b, self.n = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]], n
        self.deg = np.maximum(np.bincount(self.a, minlength=n), 1)[:, None]

    def mean(self, v):
        return np.stack([np.bincount(self.a, v[self.b, k], self.n) for k in range(v.shape[1])], 1) / self.deg

    def fill(self, d, sure, stiff, turns):
        """A smooth field that follows `d` where sure (0..1) and carries on across the rest; stiffer: smoother."""
        v = d * sure[:, None]
        w = sure[:, None] / (sure[:, None] + stiff)
        for r in range(turns):
            v = w * d + (1 - w) * self.mean(v)
        return v


# The corners of the eyes, out from the middle and up: larger and closer together than on the new head (the user,
# 2026-12-28), the outer one 0.9 mm lower than the inner. 31.5 mm wide, 31.5 mm apart.
INNER, OUTER = (.300, 1.771), (.900, 1.755)


def cornered(q, f, rims):
    """Both closed eyes the same, their corners exactly there; the skin round about follows."""
    skin = Skin(f, len(q))
    rows = {k: rim[1][0] for k, rim in rims.items()}
    t = np.linspace(0, 1, len(next(iter(rows.values()))))
    sag = []
    for k, row in rows.items():
        p = q[row]
        if abs(p[0, 0] - MID) > abs(p[-1, 0] - MID):      # from the nose outwards
            p = p[::-1]
        sag.append(p[:, 1] - lerp(p[0, 1], p[-1, 1], (p[:, 0] - p[0, 0]) / (p[-1, 0] - p[0, 0])))
    sag = (sag[0] + sag[1]) / 2
    d, sure = np.zeros_like(q), np.zeros(len(q))
    for k, row in rows.items():
        p, turned = q[row], abs(q[row[0], 0] - MID) > abs(q[row[-1], 0] - MID)
        s = np.sign(p[:, 0].mean() - MID)
        go = np.abs(p[:, 0] - p[-1 if turned else 0, 0]) / abs(p[-1, 0] - p[0, 0])
        x, y = MID + s * lerp(INNER[0], OUTER[0], go), lerp(INNER[1], OUTER[1], go) + (sag[::-1] if turned else sag)
        d[row, 0], d[row, 1] = x - p[:, 0], y - p[:, 1]
        sure[row] = 1
    u = np.abs(q[:, 0] - MID)
    sure[(((u - .600) / .50) ** 2 + ((q[:, 1] - 1.775) / .34) ** 2 > 1) | (q[:, 2] < 1.1)] = 1
    v = skin.fill(d, sure, 1e-6, 700)
    out = q + v
    for k, rim in rims.items():
        for grid in rim.values():
            for row in grid[1:]:
                out[row] = q[row] + v[grid[0]]
    return out


def laid(S, f, part, hems=None, turns=9):
    """The scan's points `S` (as Milo was) on the new head: their places, and the field that takes anything else along."""
    P, Q, there = new_head()
    tree = BVHTree.FromPolygons([tuple(q) for q in P], [tuple(int(i) for i in q) for q in Q])
    own = BVHTree.FromPolygons([tuple(q) for q in S], [tuple(int(i) for i in q) for q in f])
    a, b = _both([(*old, _front(own, *old)) for old, _ in MARKS]), _both(there)
    still = _both([(1.62, 1.75, .1), (1.60, 1.0, .05), (1.70, 1.4, -.25), (0, -1.6, .8), (1.2, -1.5, .1), (0, -1.4, -1.5)])
    skull = _both([(0, 3.985, .35), (1.45, 2.8, .2), (0, 2.6, -2.1)])
    field = _rbf(np.vstack([a, still, skull]), np.vstack([b - a, np.zeros_like(still), np.zeros_like(skull)]))
    skin, q = Skin(f, len(S)), S + field(S)
    lips = part['mouth'] != 0
    for turn in range(turns):                            # nearer and nearer, first as a whole, then in detail
        n = _normals(q, f)
        u, y, z = np.abs(q[:, 0] - MID), q[:, 1], q[:, 2]
        goal, sure = q.copy(), np.zeros(len(q))
        near = lerp(.40, .16, turn / (turns - 1))
        for i in range(len(q)):
            hit = tree.find_nearest(Vector(q[i]), near)
            if hit[0] is not None:
                like = hit[1].x * n[i, 0] + hit[1].y * n[i, 1] + hit[1].z * n[i, 2]
                if like > .5:
                    goal[i], sure[i] = hit[0], min(1., (like - .5) / .3)
        # Not sure of: ears and what is behind them, the neck, the lids, the inside of the mouth.
        sure *= 1 - smoothstep(1.28, 1.42, u) * smoothstep(.35, .60, y) * smoothstep(2.35, 2.10, y) * smoothstep(1.0, .75, z) * smoothstep(-1.1, -.85, z)
        sure *= np.where(y > -.62 - .25 * smoothstep(1.6, .6, z), 1., 0.)
        sure *= smoothstep(1., 1.35, np.where(z > 1.2, ((u - .605) / .360) ** 2 + ((y - 1.795) / .195) ** 2, 9.))
        for i in np.flatnonzero(lips):
            hit = tree.ray_cast(Vector((q[i, 0], q[i, 1], 4.)), Vector((0, 0, -1)))[0]
            if hit is not None and hit.z - q[i, 2] > .030:
                sure[i] = 0
        stiff = 14. * (.022 / 14.) ** (turn / (turns - 1))
        v = skin.fill(goal - q, sure, stiff, 260 if turn < turns - 1 else 420)
        v[y < -1.2] = 0
        q = q + v
    # The scan's own lids are creased and fused: even out what lies round the closed line; lids.py draws the folds.
    u, y, z = np.abs(q[:, 0] - MID), q[:, 1], q[:, 2]
    k = smoothstep(1.15, .75, ((u - .605) / .375) ** 2 + ((y - 1.795) / .220) ** 2) * (z > 1.2)
    k = np.where(hems, 0, k)[:, None] if hems is not None else k[:, None]
    soft = smoothstep(1.15, .75, ((u - .605) / .375) ** 2 + ((y - 1.795) / .220) ** 2) * (z > 1.2)
    for _ in range(18):
        m = skin.mean(q)
        q = q + (m - q) * .5 * k
        if hems is not None:                             # the closed line itself keeps its course and evens out in depth
            q[hems, 2] += ((m[hems, 2] - q[hems, 2]) * .5 * soft[hems])
    return q, field, sure


LAST = {}                                                # (what the last call worked with, for looking it over)


def lids(q, closed, f, part, eyes, rims):
    """The open lids as they lie on the new head."""
    P, Q, _ = new_head()
    tree = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(int(i) for i in t) for t in Q])
    LAST.update(P=P, Q=Q, before=q.copy())
    # Each point of a closed lid slides up (or down) as far as the opening takes it there, less the nearer it is to brow and
    # cheek, and lies as deep as the sculptor's lid seen from in front: a fold, but nothing tucked under it to break open.
    skin, out = Skin(f, len(q)), q.copy()
    lining = np.zeros(len(q), bool)
    for rim in rims.values():
        for grid in rim.values():
            lining[grid] = True
    for k, eye in eyes.items():
        for half, tall in ((1, .225), (-1, .220)):
            row = rims[k][half][0]
            shut, wide = closed[row], q[row]
            o = np.argsort(shut[:, 0])
            line = lambda x, r, j: np.interp(x, shut[o, 0], r[o, j])
            reach = (closed[:, 0] > shut[:, 0].min() - .20) & (closed[:, 0] < shut[:, 0].max() + .20) & (closed[:, 2] > 1.2)
            i = np.flatnonzero(reach & ~lining & ((closed[:, 1] - line(closed[:, 0], shut, 1)) * half > 0) & (np.abs(closed[:, 1] - 1.80) < .60))
            x, y = closed[i, 0], closed[i, 1]
            v = (y - line(x, shut, 1)) * half / tall
            lift = (line(x, wide, 1) - line(x, shut, 1)) * (1 - np.clip(v, 0, 1)) * smoothstep(1., .80, v)
            # (beyond the corners the skin only follows a little)
            beyond = np.maximum(np.maximum(shut[:, 0].min() - x, x - shut[:, 0].max()), 0)
            lift *= np.exp(-(beyond / .06) ** 2)
            for j, n in enumerate(i):
                if v[j] >= 1:
                    out[n] = closed[n]
                    continue
                yy, z = y[j] + lift[j], None
                for d in (0, .004, .008, .014, .022):
                    hit = tree.ray_cast(Vector((x[j], yy + half * d, 5.)), Vector((0, 0, -1)))[0]
                    if hit is not None and hit.z > 1.45:
                        z = hit.z
                        break
                z = line(x[j], wide, 2) if z is None else z
                z = lerp(line(x[j], wide, 2), z, smoothstep(0., .075, v[j])) if beyond[j] == 0 else lerp(z, closed[n, 2], smoothstep(0, .16, beyond[j]))
                out[n] = (x[j], yy, lerp(z, closed[n, 2], smoothstep(.72, 1., v[j])))
    # Take out what little the rays disagree by from point to point, but leave the fold its edge.
    free = ~lining & (np.linalg.norm(out - closed, axis=1) > 1e-6) & (np.abs(closed[:, 1] - 1.80) < .60) & (closed[:, 2] > 1.2)
    for _ in range(3):
        m = skin.mean(out)
        out[free, 2] += (m[free, 2] - out[free, 2]) * .35
    # Between the fold and the brow the skin is one soft roll: no second line where the moving part ends.
    soft = np.zeros(len(out))
    for k, eye in eyes.items():
        row = q[rims[k][1][0]]
        o = np.argsort(row[:, 0])
        up = out[:, 1] - np.interp(out[:, 0], row[o, 0], row[o, 1])
        out_ = np.abs(out[:, 0] - MID)
        roll = smoothstep(.045, .085, up) * smoothstep(.215, .135, up)
        soft = np.maximum(soft, roll * (np.sign(out[:, 0] - MID) == np.sign(eye.c[0] - MID)) * smoothstep(.20, .34, out_) * smoothstep(1.20, 1.0, out_) * (out[:, 2] > 1.2))
    soft[lining] = 0
    for _ in range(26):
        m = skin.mean(out)
        out[:, 1:] += (m[:, 1:] - out[:, 1:]) * (.55 * soft)[:, None]
    return out


def shut(q, f, eyes, rims, lid=.034):
    """Closed lids: both edges on one line, the skin running smoothly over it, and all of it clear of the eyeball."""
    q = q.copy()
    into, deeper = np.arange(len(q)), np.zeros(len(q), bool)
    for rim in rims.values():
        into[rim[-1][0]] = rim[1][0]                     # the two edges are one line while the eye is shut
        for grid in rim.values():
            for row in grid[1:]:
                deeper[row] = True
    for rim in rims.values():
        for grid in rim.values():
            deeper[grid[0]] = False
    g = into[f[~deeper[f].any(1)]]
    skin = Skin(g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 2] != g[:, 0])], len(q))
    edge = np.zeros(len(q), bool)
    off = np.full(len(q), 9.)
    for k, rim in rims.items():
        edge[rim[1][0]] = True
        row = q[rim[1][0]]
        o = np.argsort(row[:, 0])
        x = np.clip(q[:, 0], row[:, 0].min(), row[:, 0].max())
        off = np.minimum(off, np.where(q[:, 2] > 1.2, np.hypot(q[:, 1] - np.interp(x, row[o, 0], row[o, 1]), q[:, 0] - x), 9.))
    free = (off < .13) & ~deeper & (into == np.arange(len(q)))
    down, along = smoothstep(.13, .05, off) * free * .6, smoothstep(.07, .02, off) * free * ~edge * .45
    for _ in range(45):
        m = skin.mean(q)
        q[:, 2] += (m[:, 2] - q[:, 2]) * down
        q[:, :2] += (m[:, :2] - q[:, :2]) * along[:, None]
        for e in eyes.values():
            under = (e.radius + lid) ** 2 - ((q[:, :2] - e.c[:2]) ** 2).sum(1)
            i = np.flatnonzero(free & (under > 0))
            q[i, 2] = np.maximum(q[i, 2], e.c[2] + np.sqrt(under[i]))
    for k, rim in rims.items():
        q[rim[-1][0]] = q[rim[1][0]]
        q = eyes[k].hem(q, rim)
    return q


def lips(q, f, part):
    """The lips meet: what is left open between them from in front is shared out between the two."""
    tree = BVHTree.FromPolygons([tuple(p) for p in q], [tuple(int(i) for i in t) for t in f])
    xs, ys = np.linspace(-.46, .46, 24), np.arange(.40, .66, .0015)
    mid, half = [], []
    for x in xs:
        z = np.array([(lambda h: -9. if h is None else h.z)(tree.ray_cast(Vector((MID + x, y, 5.)), Vector((0, 0, -1)))[0]) for y in ys])
        front = np.median(z)
        hole = np.flatnonzero(z < front - .22)
        mid.append(ys[hole].mean() if len(hole) else np.nan)
        half.append(len(hole) * .0015 / 2)
    mid, half = np.array(mid), np.array(half)
    seen_ = np.isfinite(mid)
    if not seen_.any():
        return q
    mid = np.interp(xs, xs[seen_], mid[seen_])
    x = q[:, 0] - MID
    m, h = np.interp(x, xs, mid), np.interp(x, xs, half) + .006
    side = np.where(part['mouth'] != 0, np.sign(part['mouth']), np.sign(q[:, 1] - m))
    near = np.exp(-(np.maximum(np.abs(q[:, 1] - m) - .03, 0) / .07) ** 2) * smoothstep(.50, .40, np.abs(x)) * (q[:, 2] > 1.2)
    out = q.copy()
    out[:, 1] -= side * h * near
    print('>> the lips stood', round(float(half.max() * 2 * 52.5), 2), 'mm apart at most')
    return out


def lived(q, f, part):
    """No face is the same on both sides, nor smooth as if cast: half a millimetre here and there, in broad patches."""
    n = normals(q, f)
    u, y, z = np.abs(q[:, 0] - MID), q[:, 1], q[:, 2]
    eyes = np.exp(-(((u - .60) / .52) ** 4 + ((y - 1.80) / .34) ** 4))
    mouth = np.exp(-((u / .62) ** 4 + ((y - .50) / .30) ** 4))
    k = smoothstep(-1.0, -.3, y) * smoothstep(-.2, .6, z) * (1 - eyes) * (1 - .8 * mouth) * (1 - (np.abs(part['mouth']) > 0))
    return q + n * ((.55 * noise(q, .80, 41) + .30 * noise(q, .36, 42) + .13 * noise(q, .16, 43)) / 52.5 * k)[:, None]


def cave(p, f):
    """1 inside the nostrils: where most of what the skin looks at is other skin close by."""
    n = normals(p, f)
    tree = BVHTree.FromPolygons([tuple(q) for q in p], [tuple(int(i) for i in t) for t in f])
    u = np.abs(p[:, 0] - MID)
    k = np.arange(40) + .5
    up, turn = 1 - k / 40, k * 2.399963
    rays = np.stack([np.sqrt(1 - up ** 2) * np.cos(turn), np.sqrt(1 - up ** 2) * np.sin(turn), up], 1)
    out = np.zeros(len(p))
    for i in np.flatnonzero((u < .42) & (p[:, 1] > .95) & (p[:, 1] < 1.45) & (p[:, 2] > 1.55)):
        z = n[i]
        x = unit(np.cross(z, [.3, 1, .2]))
        d = rays[:, :1] * x + rays[:, 1:2] * np.cross(z, x) + rays[:, 2:] * z
        a = Vector(p[i] + z * .006)
        out[i] = np.mean([tree.ray_cast(a, Vector(v), .32)[0] is not None for v in d])
    skin = Skin(f, len(p))
    for _ in range(2):
        out = .6 * out + .4 * skin.mean(out[:, None])[:, 0]
    return smoothstep(.36, .58, out)
