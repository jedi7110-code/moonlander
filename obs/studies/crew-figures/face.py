"""Topology of the crew's heads: finer triangles where the camera goes, and lids and lips that open.

The scan's eyes and mouth are closed, but its lids and lips are real folds with a thickness and
a pouch behind them. So the closed pose of a blink is the scan itself, and the open pose only
turns the two lids round the eyeball.
"""
import numpy as np
from scan import MID, load
from sculpting import lerp

# The closed line between the lids and between the lips, on the scan.
SLITS = {
    'R': [(-1.035, 1.655), (-.95, 1.614), (-.87, 1.598), (-.79, 1.592), (-.72, 1.597), (-.65, 1.610), (-.58, 1.636), (-.51, 1.668), (-.41, 1.712)],
    'L': [(.215, 1.698), (.29, 1.662), (.35, 1.641), (.41, 1.624), (.48, 1.611), (.55, 1.605), (.62, 1.607), (.69, 1.616), (.80, 1.644)],
    'mouth': [(-.52, .378), (-.42, .412), (-.31, .438), (-.21, .448), (-.11, .452), (0., .449), (.12, .440), (.25, .422), (.375, .398)],
}


def line(slit, x):
    q = np.array(slit)
    # A smooth curve through the points.
    return np.interp(x, q[:, 0], q[:, 1]) if len(q) < 3 else _spline(q[:, 0], q[:, 1], x)


def _spline(a, b, x):
    h = np.diff(a)
    d = np.diff(b) / h
    m = np.r_[d[0], (d[:-1] * h[1:] + d[1:] * h[:-1]) / (h[:-1] + h[1:]), d[-1]]
    i = np.clip(np.searchsorted(a, x) - 1, 0, len(a) - 2)
    t = np.clip((x - a[i]) / h[i], 0, 1)
    return (2 * t ** 3 - 3 * t * t + 1) * b[i] + (t ** 3 - 2 * t * t + t) * h[i] * m[i] + (3 * t * t - 2 * t ** 3) * b[i + 1] + (t ** 3 - t * t) * h[i] * m[i + 1]


def edges(f):
    e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True)
    return u, inv.reshape(3, -1).T


def refine(p, f, uv, size, passes=1):
    """Loop subdivision of the edges longer than `size`, a function of the points."""
    for _ in range(passes):
        want = size(p)
        e, fe = edges(f)
        split = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1) > np.maximum(want[e[:, 0]], want[e[:, 1]])
        new = np.full(len(e), -1)
        new[split] = len(p) + np.arange(split.sum())
        # Edge points lean towards the two opposite corners; the old points relax to match.
        far = np.zeros((len(e), 3))
        hit = np.zeros(len(e))
        for k, opp in ((0, 2), (1, 0), (2, 1)):
            np.add.at(far, fe[:, k], p[f[:, opp]])
            np.add.at(hit, fe[:, k], 1)
        mid = np.where((hit == 2)[:, None], (p[e[:, 0]] + p[e[:, 1]]) * .375 + far * .125, (p[e[:, 0]] + p[e[:, 1]]) / 2)
        n = np.bincount(e.ravel(), minlength=len(p))
        ring = np.zeros_like(p)
        np.add.at(ring, e[:, 0], p[e[:, 1]])
        np.add.at(ring, e[:, 1], p[e[:, 0]])
        beta = (5 / 8 - (3 / 8 + np.cos(2 * np.pi / np.maximum(n, 3)) / 4) ** 2) / np.maximum(n, 1)
        whole = np.ones(len(p), bool)
        whole[e[~split].ravel()] = False
        whole[e[hit != 2].ravel()] = False
        q = np.where(whole[:, None], p * (1 - n * beta)[:, None] + ring * beta[:, None], p)
        out, ouv = [], []
        m = new[fe]
        um = (uv + np.roll(uv, -1, 1)) / 2
        count = (m >= 0).sum(1)

        def put(k, *corners):
            tri, tuv = [], []
            for c in corners:
                tri.append(f[k, c] if c < 3 else m[k, c - 3])
                tuv.append(uv[k, c] if c < 3 else um[k, c - 3])
            out.append(np.stack(tri, 1))
            ouv.append(np.stack(tuv, 1))
        put(count == 0, 0, 1, 2)
        for c in ((0, 3, 5), (3, 1, 4), (5, 4, 2), (3, 4, 5)):
            put(count == 3, *c)
        for r in range(3):
            a, b, c = r, (r + 1) % 3, (r + 2) % 3
            one = (count == 1) & (m[:, a] >= 0)
            put(one, a, a + 3, c)
            put(one, a + 3, b, c)
            two = (count == 2) & (m[:, a] < 0)          # edges b and c are split
            put(two, a, b, b + 3)
            put(two, a, b + 3, c + 3)
            put(two, b + 3, c, c + 3)
        p, f, uv = np.vstack([q, mid[split]]), np.vstack(out), np.vstack(ouv)
    return p, f, uv


def halves(p, f, slit, centre, reach):
    """+1 above the slit, -1 below it, 0 elsewhere: the two lids, or the two lips, inside and out."""
    label = np.zeros(len(p), int)
    x0, x1 = slit[0][0], slit[-1][0]
    g = p[:, 1] - line(slit, np.clip(p[:, 0], x0, x1))
    zone = (np.abs(p[:, 0] - centre[0]) < reach[0]) & (np.abs(p[:, 1] - centre[1]) < reach[1]) & (p[:, 2] > reach[2])
    label[zone & (g > .035)], label[zone & (g < -.035)] = 1, -1
    # The margins meet on the line itself. Each belongs to the half it hangs on, along the surface.
    e, _ = edges(f)
    length = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
    far = np.where(label != 0, 0., 9.)
    for _ in range(60):
        moved = False
        for a, b in ((e[:, 0], e[:, 1]), (e[:, 1], e[:, 0])):
            d = far[a] + length
            order = np.argsort(-d)
            best = np.full(len(p), 9.)
            who = np.zeros(len(p), int)
            best[b[order]], who[b[order]] = d[order], label[a[order]]
            better = zone & (best < far - 1e-9)
            far[better], label[better] = best[better], who[better]
            moved |= better.any()
        if not moved:
            break
    return np.where(zone, label, 0)


ACROSS, DEEP = 37, 5                # points along a lid margin, and rows from the lashes in behind the lid


def front(p, f, x, y):
    """Depth of the front-most surface at each (x, y)."""
    a, b, c = (p[f[:, k]] for k in range(3))
    d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    ok = np.abs(d) > 1e-12
    a, b, c, d = a[ok], b[ok], c[ok], d[ok]
    out = np.full(len(x), -9.)
    for i in range(0, len(x), 256):
        X, Y = x[i:i + 256, None], y[i:i + 256, None]
        u = ((X - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (Y - a[:, 1])) / d
        v = ((b[:, 0] - a[:, 0]) * (Y - a[:, 1]) - (X - a[:, 0]) * (b[:, 1] - a[:, 1])) / d
        z = a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2])
        out[i:i + 256] = np.where((u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6), z, -9).max(1)
    return out


def zip_rows(a, b, p):
    """Triangles between two rows of points that run the same way, taking the shorter diagonal."""
    out, i, j = [], 0, 0
    while i < len(a) - 1 or j < len(b) - 1:
        along = i < len(a) - 1 and (j == len(b) - 1 or np.linalg.norm(p[a[i + 1]] - p[b[j]]) < np.linalg.norm(p[a[i]] - p[b[j + 1]]))
        out.append((a[i], a[i + 1], b[j]) if along else (a[i], b[j + 1], b[j]))
        i, j = (i + 1, j) if along else (i, j + 1)
    return np.array([t for t in out if len(set(t)) == 3])


def hem(p, f, uv, part):
    """The scan's lid margins are ragged and partly fused. Trim both lids back a millimetre, take
    out the pouch behind them, and sew on an even margin with a lining to slide over the eyeball."""
    rims = {}
    for k in 'RL':
        slit = SLITS[k]
        x0, x1 = slit[0][0], slit[-1][0]
        c = p[f].mean(1)
        zone = (c[:, 0] > x0 - .06) & (c[:, 0] < x1 + .06) & (np.abs(c[:, 1] - line(slit, c[:, 0])) < .45) & (c[:, 2] > .9)
        i = np.flatnonzero(zone)
        hidden = c[i, 2] < front(p, f, c[i, 0], c[i, 1]) - .012
        q = p[f[i]]
        g = np.abs(q[..., 1] - line(slit, np.clip(q[..., 0], x0, x1)))
        beyond = np.maximum(np.maximum(x0 - q[..., 0], q[..., 0] - x1), 0)
        near = (np.hypot(g, beyond) < .024).any(1)
        gone = np.zeros(len(f), bool)
        gone[i[hidden | near]] = True
        f, uv = f[~gone], uv[~gone]
        # The hole's edge, walked once round, after the crumbs of the pouch are out.
        while True:
            e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
            have = set(map(tuple, e.tolist()))
            step = {}
            for a, b in e.tolist():
                if (b, a) not in have and abs(p[a, 1] - line(slit, np.clip(p[a, 0], x0, x1))) < .45 and x0 - .3 < p[a, 0] < x1 + .3 and p[a, 2] > 1.2:
                    step.setdefault(a, []).append(b)
            pinched = [a for a, b in step.items() if len(b) > 1]
            loops, left = [], set(step)
            while left and not pinched:
                a = left.pop()
                loop = [a]
                while (a := step[a][0]) in left:
                    left.discard(a)
                    loop.append(a)
                loops.append(loop)
            loop = max(loops, key=len, default=[])
            scrap = pinched or [a for l in loops if l is not loop for a in l]
            if not scrap:
                break
            bad = np.isin(f, scrap).any(1)
            f, uv = f[~bad], uv[~bad]
        eu = np.vstack([uv[:, [0, 1]], uv[:, [1, 2]], uv[:, [2, 0]]])
        r = int(np.argmin(p[loop, 0]))
        loop = loop[r:] + loop[:r]
        m = int(np.argmax(p[loop, 0]))
        halves_ = [loop[:m + 1], (loop[m:] + loop[:1])[::-1]]
        if p[halves_[0], 1].mean() < p[halves_[1], 1].mean():
            halves_.reverse()
        # New points on the closed line. Their depth and texture place follow the skin beside them.
        ring = np.array(loop)
        tex = {}
        for (a, b), (ua, _) in zip(e.tolist(), eu):
            tex[a] = ua
        t = np.linspace(0, 1, ACROSS)                # a little closer together at the corners
        x = lerp(x0, x1, .5 * t + .25 * (1 - np.cos(np.pi * t)))
        y = line(slit, x)
        fit = np.c_[np.ones(len(ring)), p[ring, 0], p[ring, 1], p[ring, 0] ** 2, p[ring, 0] * p[ring, 1], p[ring, 0] ** 3]
        at = np.c_[np.ones(ACROSS), x, y, x * x, x * y, x ** 3]
        z = at @ np.linalg.lstsq(fit, p[ring, 2], rcond=None)[0]
        w = at @ np.linalg.lstsq(fit, np.array([tex[a] for a in loop]), rcond=None)[0]
        # Only outer skin is left here, so the line alone now tells the lids apart.
        lid = part[k] != 0
        part[k][lid] = np.where(p[lid, 1] > line(slit, np.clip(p[lid, 0], x0, x1)), 1, -1)
        rims[k] = {}
        table = {}
        ends = None
        for half, edge in zip((1, -1), halves_):
            n = len(p)
            grid = n + np.arange(ACROSS * DEEP).reshape(DEEP, ACROSS)
            p = np.vstack([p, np.tile(np.c_[x, y, z], (DEEP, 1))])
            if ends is not None:                    # the corners are shared by both lids
                grid[:, 0], grid[:, -1] = ends
            else:
                ends = grid[:, 0].copy(), grid[:, -1].copy()
            for row in range(DEEP):
                for a, t in zip(grid[row], w):
                    table[a] = t + [0, half * -.0012 * row]
            tri = [zip_rows(edge, grid[0].tolist(), p)]
            for row in range(DEEP - 1):
                a, b = grid[row], grid[row + 1]
                tri += [np.stack([a[:-1], a[1:], b[:-1]], 1), np.stack([a[1:], b[1:], b[:-1]], 1)]
            tri = np.vstack(tri)
            tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 2] != tri[:, 0])]
            if half > 0:
                tri = tri[:, ::-1]
            table.update({a: tex[a] for a in edge})
            f = np.vstack([f, tri])
            uv = np.concatenate([uv, np.array([[table[a] for a in t] for t in tri])])
            rims[k][half] = grid
            for j in part:
                part[j] = np.r_[part[j], np.full(len(p) - len(part[j]), half if j == k else 0)]
    return p, f, uv, rims


def topology(fine=False):
    """The scan with finer triangles on the face, and which points belong to which lid and lip."""
    p, f, uv = load()
    keep = (p[f][:, :, 1] > -2.35).all(1)
    f, uv = f[keep], uv[keep]
    used = np.unique(f)
    back = np.zeros(len(p), int)
    back[used] = np.arange(len(used))
    p, f = p[used], back[f]
    side = lambda q: np.abs(q[:, 0] - MID)
    ball = lambda q, x, y, z, r: ((side(q) - x) / r[0]) ** 2 + ((q[:, 1] - y) / r[1]) ** 2 + ((q[:, 2] - z) / r[2]) ** 2 < 1

    def size(q):
        """Longest edge wanted, in scan units (.1 is 5.5 mm)."""
        s = np.full(len(q), .17)
        s[q[:, 1] < -.9] = 9
        s[(q[:, 2] > .9) & (q[:, 1] > -.7) & (q[:, 1] < 2.4) & (side(q) < 1.45)] = .11
        s[(side(q) > 1.30) & (q[:, 1] > .55) & (q[:, 1] < 2.05) & (np.abs(q[:, 2] - .1) < .6)] = .10
        if fine:                                         # a fold a millimetre deep over the eye needs points for it
            s[ball(q, .61, 1.68, 1.9, (.40, .25, .30))] = .021
            return np.where(s < .022, s, np.where(ball(q, .61, 1.68, 1.9, (.52, .34, .30)) | ball(q, 0, .43, 2.2, (.56, .26, .35)) | ball(q, .2, 1.0, 2.35, (.36, .26, .4)), .055, s))
        s[ball(q, .61, 1.68, 1.9, (.46, .30, .25)) | ball(q, 0, .43, 2.2, (.56, .26, .35)) | ball(q, .2, 1.0, 2.35, (.36, .26, .4))] = .06
        return s
    p, f, uv = refine(p, f, uv, size, 5 if fine else 3)
    part = {k: halves(p, f, SLITS[k], np.array(SLITS[k]).mean(0), (.62, .34, 1.2)) for k in 'RL'}
    p, f, uv, rims = hem(p, f, uv, part)
    part['mouth'] = halves(p, f, SLITS['mouth'], (MID, .44), (.62, .42, 1.2))
    return p, f, uv, part, rims
