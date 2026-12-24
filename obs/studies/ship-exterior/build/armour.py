"""Big calm plates: an outline drawn on the unrolled hull, folded over its corners, with thickness and rounded edges.

`Shell` is the hull as a rounded eight-sided tube: x along the ship in metres, u round it in facets
(0-1 upper starboard slope, 1-2 starboard side, 2-3 lower slope, 3-4 belly, ... 7-8 back).
Runs inside Blender: the flat pattern is triangulated by its constrained Delaunay routine.
"""
import math
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from atlas import BANDS
from kit import A, PX, SHEET, inset, unit

mirror = lambda line: [(x, 7 - u) for x, u in line]


class Shell:
    def __init__(self, ring_at, bend=.55, creases=()):
        self.ring_at, self.bend, self.creases, self.kept, self.known = ring_at, bend, creases, {}, {}

    def ring(self, x):
        if x not in self.kept:
            self.kept[x] = np.asarray(self.ring_at(x), float)
        return self.kept[x]

    def flat(self, x, u):
        """Point and outward direction in the cross-section."""
        if (x, u) not in self.known:
            self.known[x, u] = self._flat(x, u)
        return self.known[x, u]

    def _flat(self, x, u):
        c = self.ring(x)
        u = u % 8
        k = round(u) % 8                                       # nearest corner
        a, p, b = c[k - 1], c[k], c[(k + 1) % 8]
        la, lb = np.linalg.norm(a - p), np.linalg.norm(b - p)
        da, db = (a - p) / la, (b - p) / lb
        half = math.acos(max(-1, min(1, float(da @ db)))) / 2
        t = self.bend / math.tan(half)
        t = min(t, la * .4, lb * .4)
        r = t * math.tan(half)
        f = u - k if u - k < 4 else u - k - 8                  # -0.5 .. 0.5
        middle = c.mean(0)

        def normal(d):
            n = A(-d[1], d[0])
            return n if n @ (p - middle) > 0 else -n
        ta, tb = t / la, t / lb
        if f <= -ta:
            return p + da * (-f * la), normal(da)
        if f >= tb:
            return p + db * (f * lb), normal(db)
        w = (f + ta) / (ta + tb)
        na, nb = normal(da), normal(db)
        centre = p + unit(da + db) * (r / math.sin(half))
        n = unit(na * (1 - w) + nb * w)
        return centre + n * r, n

    def point(self, x, u, h=0.):
        q, _ = self.flat(x, u)
        p = A(x, *q)
        return p + self.normal(x, u) * h

    def normal(self, x, u, e=.01):
        q, n = self.flat(x, u)
        slope = (self.flat(x + e, u)[0] - self.flat(x - e, u)[0]) @ n / (2 * e)
        return unit(A(-slope, *n))

    def seat(self, x, u, h=0., spin=0):
        """Frame for equipment: x towards the bow, z off the hull."""
        from kit import frame, turn
        m = frame(self.point(x, u, h), (1, 0, 0), self.normal(x, u))
        return m @ turn('z', spin) if spin else m

    def widths(self, x):
        c = np.asarray(self.ring_at(x), float)
        return np.linalg.norm(np.roll(c, -1, 0) - c, axis=1)


def fillet(line, r, steps=3):
    """Round the corners of any simple outline, inward or outward."""
    p, out = np.asarray(line, float), []
    radii = r if isinstance(r, (list, tuple)) else [r] * len(p)
    for i, q in enumerate(p):
        a, b = p[i - 1] - q, p[(i + 1) % len(p)] - q
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        half = math.acos(max(-1, min(1, float(a @ b)))) / 2
        if radii[i] <= 0 or half > math.radians(86):
            out.append(q)
            continue
        cut = min(radii[i] / math.tan(half), la * .45, lb * .45)
        s, e = q + a * cut, q + b * cut
        out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * q + t * t * e for t in np.linspace(0, 1, steps + 1)]
    return np.array(out)


def _area(p):
    q = np.roll(p, -1, 0)
    return float((p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum()) / 2


def _inside(p, loops):
    hit = False
    for q in loops:
        for a, b in zip(q, np.roll(q, -1, 0)):
            if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]:
                hit = not hit
    return hit


def _gap(p, loops):
    best = 1e9
    for q in loops:
        a, b = q, np.roll(q, -1, 0)
        d = b - a
        t = np.clip(((p - a) * d).sum(1) / np.maximum((d * d).sum(1), 1e-12), 0, 1)
        best = min(best, float(np.linalg.norm(a + d * t[:, None] - p, axis=1).min()))
    return best


def sheet(body, place, outline, top, base, finish='hull', holes=(), corner=.14, edge=.05, cell=1.7, folds=(), creases=(), wear=.0, rim=.30, up=None, **more):
    """A plate over any surface: place(s, t, h) in metres; `folds` are the t lines and `creases` the s lines it bends along."""
    loops = [fillet(q, corner if k == 0 else min(corner, .12)) for k, q in enumerate([outline, *holes])]
    loops = [q if (_area(q) > 0) == (k == 0) else q[::-1] for k, q in enumerate(loops)]
    # The outline must run anticlockwise seen from outside.
    m = loops[0].mean(0)
    n = np.cross(place(m[0] + .01, m[1], 0) - place(m[0], m[1], 0), place(m[0], m[1] + .01, 0) - place(m[0], m[1], 0))
    if n @ (place(*m, .1) - place(*m, 0)) < 0:
        flip = True
        loops = [q[::-1] for q in loops]
    else:
        flip = False
    grow = -1 if flip else 1
    lo, hi = loops[0].min(0), loops[0].max(0)

    def lines(a, b, fixed):
        stops = sorted({a, b, *[f for f in fixed if a + .02 < f < b - .02]})
        out = []
        for p, q in zip(stops, stops[1:]):
            k = max(1, math.ceil((q - p) / cell - .01))
            out += [p + (q - p) * i / k for i in range(k)]
        return out + [b]
    S, T = lines(lo[0], hi[0], creases), lines(lo[1], hi[1], folds)
    bends_s, bends_t = [s for s in creases if lo[0] < s < hi[0]], [t for t in folds if lo[1] < t < hi[1]]
    tops = [inset(q, edge * grow) for q in loops]
    # Points where the edge crosses a bend or a grid line, so that nothing hangs between two triangles.
    rings = []
    for q, t in zip(loops, tops):
        o_, t_ = [], []
        for i in range(len(q)):
            j = (i + 1) % len(q)
            a, b = t[i], t[j]
            f = {0.}
            for k, marks in ((0, S), (1, T)):
                if abs(b[k] - a[k]) > 1e-6:
                    f |= {w for w in ((v - a[k]) / (b[k] - a[k]) for v in marks) if .02 < w < .98}
            for w in sorted(f):
                t_.append(a + (b - a) * w)
                o_.append(q[i] + (q[j] - q[i]) * w)
        rings.append((np.array(o_), np.array(t_)))
    flat, edges = [], []
    for _, t in rings:
        at = len(flat)
        flat += [tuple(p) for p in t]
        edges += [(at + i, at + (i + 1) % len(t)) for i in range(len(t))]
    border = len(flat)
    inner = [t for _, t in rings]
    grid = {}
    for i, s in enumerate(S):
        for j, t in enumerate(T):
            p = A(s, t)
            tight = .03 if any(abs(t - f) < 1e-9 for f in bends_t) or any(abs(s - f) < 1e-9 for f in bends_s) else cell * .28
            if _inside(p, inner) and _gap(p, inner) > tight:
                grid[i, j] = len(flat)
                flat.append((s, t))
    # A second row of points just inside every edge: the shade then falls off beside the edge, not across the plate.
    for q in inner:
        near = inset(q, .38 * grow)
        run = np.r_[0, np.cumsum(np.linalg.norm(np.roll(near, -1, 0) - near, axis=1))]
        for w in np.linspace(0, run[-1], max(4, int(run[-1] / .95)), endpoint=False):
            i = min(int(np.searchsorted(run, w, 'right')) - 1, len(near) - 1)
            p = near[i] + (near[(i + 1) % len(near)] - near[i]) * ((w - run[i]) / max(run[i + 1] - run[i], 1e-9))
            if _inside(p, inner) and _gap(p, inner) > .30 and min(np.hypot(f[0] - p[0], f[1] - p[1]) for f in flat[border:] or [(1e9, 1e9)]) > .32 and not any(abs(p[1] - t) < .06 for t in bends_t):
                flat.append(tuple(p))
    # Bends are kept as edges.
    for j, t in enumerate(T):
        if any(abs(t - f) < 1e-9 for f in bends_t):
            on = sorted((flat[k][0], k) for k in range(len(flat)) if abs(flat[k][1] - t) < 1e-6)
            edges += [(a[1], b[1]) for a, b in zip(on, on[1:]) if _inside(((a[0] + b[0]) / 2, t + 1e-5), inner) and _inside(((a[0] + b[0]) / 2, t - 1e-5), inner)]
    for i, s in enumerate(S):
        if any(abs(s - f) < 1e-9 for f in bends_s):
            on = sorted((flat[k][1], k) for k in range(len(flat)) if abs(flat[k][0] - s) < 1e-6)
            edges += [(a[1], b[1]) for a, b in zip(on, on[1:]) if _inside((s + 1e-5, (a[0] + b[0]) / 2), inner) and _inside((s - 1e-5, (a[0] + b[0]) / 2), inner)]
    v, _, faces, _, _, _ = delaunay_2d_cdt([Vector(p) for p in flat], edges, [], 0, 1e-6)
    v = [A(*p) for p in v]
    faces = [tuple(f) for f in faces if _inside(sum(v[i] for i in f) / len(f), inner)]
    P, F, U, W = [], [], [], []
    shift = body.rng.integers(0, SHEET, 2)
    band = more.pop('band', None) or 'paint'
    b0, b1 = BANDS[band]
    room = b1 - b0 - 8

    def lay(q):
        """The sheet is 1.3 m tall: fold it back and forth so no seam shows."""
        x = (q[0] * PX * .5 + shift[0]) % 1e9
        y = q[1] * PX * .5 + shift[1]
        z = y % (2 * room)
        return x, b0 + 4 + (z if z < room else 2 * room - z)
    start = [min(p[0] for p in v)]
    pts = [place(*p, top) for p in v]
    P += pts
    level = lambda q: np.array([lay((p[0] - start[0], p[1])) for p in q])
    for f in faces:
        if np.cross(pts[f[1]] - pts[f[0]], pts[f[2]] - pts[f[0]]) @ (place(*v[f[0]], top + .1) - pts[f[0]]) < 0:
            f = f[::-1]
        u = level([v[i] for i in f])
        u[:, 0] -= 2048 * math.floor(u[:, 0].min() / 2048)
        F.append(f)
        U.append(u)
        W.append(np.full(len(f), wear))
    # Rounded edge: face, two steps of the round, then the side down to the base.
    steps = [(1, 0), (.30, .30), (0, 1)]
    for (o, t) in rings:
        rows = []
        for inward, down in steps:
            q = o + (t - o) * inward
            rows.append([len(P) + i for i in range(len(q))])
            P += [place(*p, top - edge * down) for p in q]
        rows.append([len(P) + i for i in range(len(o))])
        P += [place(*p, base) for p in o]
        run = np.r_[0, np.cumsum(np.linalg.norm(np.roll(o, -1, 0) - o, axis=1))] * PX * .5
        for r, (a, b) in enumerate(zip(rows, rows[1:])):
            for i in range(len(o)):
                j = (i + 1) % len(o)
                f = (b[i], b[j], a[j], a[i])
                want = place(*o[i], 0) - place(*(o[i] + (t[i] - o[i]) * 3), 0)
                want = want + (place(*o[i], .1) - place(*o[i], 0)) * (.5 if r < 2 else 0)
                x0, x1 = run[i] % 2048, run[i] % 2048 + (run[i + 1] - run[i])
                y0, y1 = b0 + 20 + r * 8, b0 + 28 + r * 8 + (40 if r == 2 else 0)
                u = np.array([(x0, y1), (x1, y1), (x1, y0), (x0, y0)])
                w = np.array([rim * .8, rim * .8, rim * .7, rim * .7]) if r < 2 else np.array([0, 0, rim * .5, rim * .5])
                if np.cross(P[f[1]] - P[f[0]], P[f[3]] - P[f[0]]) @ want < 0:
                    f, u, w = f[::-1], u[::-1], w[::-1]
                F.append(f)
                U.append(u)
                W.append(w)
    # The top ring was made twice (face and edge): weld it, or the light would break there.
    P = np.array(P)
    key, back = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_inverse=True)
    first = np.full(len(key), -1)
    for i, k in enumerate(back.ravel()):
        if first[k] < 0:
            first[k] = i
    F = [tuple(int(k) for k in back.ravel()[list(f)]) for f in F]
    keep = [i for i, f in enumerate(F) if len(set(f)) > 2]
    good = []
    for i in keep:
        f = F[i]
        sel = [k for k in range(len(f)) if f[k] != f[k - 1]]
        good.append((tuple(f[k] for k in sel), U[i][sel], W[i][sel]))
    body.add((P[first], [g[0] for g in good], [g[1] for g in good]), finish, wear=[g[2] for g in good], **more)
    return loops


def plate(body, shell, outline, top=.10, base=-.45, holes=(), at=None, bend_steps=4, **more):
    """Armour on a shell. The outline is (x, u): its lines follow the taper of the hull."""
    xs = [p[0] for p in outline]
    mid = at if at is not None else (min(xs) + max(xs)) / 2
    w = shell.widths(mid)
    run = np.r_[0, np.cumsum(np.r_[w, w, w])]
    flat = lambda u: float(np.interp(u + 8, np.arange(25), run))
    back = lambda t: float(np.interp(t, run, np.arange(25))) - 8
    place = lambda s, t, h: shell.point(s, back(t), h)
    us = [p[1] for p in outline]
    folds = []
    for k in range(math.floor(min(us)) - 1, math.ceil(max(us)) + 2):
        c = np.asarray(shell.ring_at(mid), float)
        a, p, b = c[(k - 1) % 8], c[k % 8], c[(k + 1) % 8]
        half = math.acos(max(-1, min(1, float(unit(a - p) @ unit(b - p))))) / 2
        t = shell.bend / math.tan(half)
        for i in range(bend_steps + 1):
            f = -t + 2 * t * i / bend_steps
            folds.append(flat(k) + f)
    line = lambda q: [(x, flat(u)) for x, u in q]
    return sheet(body, place, line(outline), top, base, holes=[line(h) for h in holes], folds=folds, creases=shell.creases, **more)
