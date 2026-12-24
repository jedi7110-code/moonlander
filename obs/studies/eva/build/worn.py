"""The clothed man of cloth.py as something to fasten gear to.

`Round` is the smooth shape of trunk or limb as radii about an axis: t metres along it, angle 0 outwards, 90 in front.
Plates and belts are laid on that shape; where one lies, the cloth beneath is pressed flat so that no fold shows through.
"""
import math
import os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from kit import A, bar, loft

D = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'body.npz'))
AT = {k[3:]: D[k].astype(float) for k in D.files if k.startswith('at_')}
FORM, QUADS, PART = D['form'].astype(float), D['quads'], D['part']
SKIN = BVHTree.FromPolygons(FORM.tolist(), QUADS.tolist())
unit = lambda v: v / np.linalg.norm(v)
STEPS = 96


class Round:
    def __init__(self, part, a, b, out, before=.0, after=.0):
        self.part, self.a, self.pressed = part, A(*a), []
        self.down = unit(A(*b) - self.a)
        self.x = unit(A(*out) - self.down * (A(*out) @ self.down))
        self.z = np.cross(self.x, -self.down)
        faces = QUADS[(PART[QUADS] == part).any(1) & ((FORM[QUADS].mean(1)[:, 0] > -.004) if part else True)]
        tree = BVHTree.FromPolygons(FORM.tolist(), faces.tolist())
        length = float(np.linalg.norm(A(*b) - self.a))
        self.t = np.arange(-before, length + after + .005, .010)
        R = np.full((len(self.t), STEPS), np.nan)
        for i, t in enumerate(self.t):
            for j in range(STEPS):
                g = j * math.tau / STEPS
                hit = tree.ray_cast(Vector(self.axis(t)), Vector(self.way(g)), .4)
                if hit[0] is not None:
                    R[i, j] = hit[3]
        for i in range(len(R)):  # (armholes and the open ends: carry the neighbours across)
            ok = ~np.isnan(R[i])
            if ok.sum() > 8:
                k = np.flatnonzero(ok)
                R[i] = np.interp(np.arange(STEPS), np.r_[k - STEPS, k, k + STEPS], np.tile(R[i, k], 3))
        for j in range(STEPS):
            ok = ~np.isnan(R[:, j])
            R[:, j] = np.interp(np.arange(len(R)), np.flatnonzero(ok), R[ok, j])
        for _ in range(6):
            R = .5 * R + .25 * (np.roll(R, 1, 1) + np.roll(R, -1, 1))
            R[1:-1] = .5 * R[1:-1] + .25 * (R[2:] + R[:-2])
        self.R = R

    def axis(self, t):
        return self.a + self.down * t

    def way(self, g):
        return self.x * math.cos(g) + self.z * math.sin(g)

    def r(self, t, g):
        u = min(max((t - self.t[0]) / .010, 0), len(self.t) - 1.001)
        v = (g % math.tau) / math.tau * STEPS
        i, j = int(u), int(v) % STEPS
        u, v, k = u - i, v - int(v), (j + 1) % STEPS
        R = self.R
        return (1 - u) * ((1 - v) * R[i, j] + v * R[i, k]) + u * ((1 - v) * R[i + 1, j] + v * R[i + 1, k])

    def point(self, t, g, h=0.):
        return self.axis(t) + self.way(g) * (self.r(t, g) + h)

    def sheet(self, t0, az, gap, size=None):
        """A surface to press plates on: s across (towards growing angle), t down the limb. `size` presses the cloth under it."""
        az = math.radians(az)
        mean = self.r(t0 + (size[1] / 2 if size else 0), az)
        if size:
            self.press(t0, t0 + size[1], az - size[0] / 2 / mean, az + size[0] / 2 / mean, gap - .009)

        def place(s, t, h):
            g = az + s / mean
            return tuple(self.point(t0 + t, g, gap + h))
        return place

    def press(self, t0, t1, g0, g1, h):
        self.pressed.append((t0, t1, g0, g1, h))

    def belt(self, t, gap, width, thick, start=0, end=360, tilt=None, n=40):
        """Webbing round it, all the way or from one angle to another; `tilt(angle)` lets it run aslant."""
        closed = end - start >= 360
        g = np.radians(np.linspace(start, end, n, endpoint=not closed))
        at = [t + (tilt(math.degrees(q)) if tilt else 0) for q in g]
        self.press(min(at) - width / 2, max(at) + width / 2, g[0], g[-1] if not closed else g[0] + math.tau, gap - thick / 2 - .002)
        way = {tuple(np.round(self.point(u, q, gap), 9)): self.way(q) for u, q in zip(at, g)}
        path = [self.point(u, q, gap) for u, q in zip(at, g)]
        return bar(path, width, thick, lambda p: way[tuple(np.round(p, 9))], closed=closed)

    def hoop(self, t, prof, n=48):
        """A stiff ring: (distance along, height over the cloth) pairs."""
        lo, hi = min(p[0] for p in prof), max(p[0] for p in prof)
        self.press(t + lo - .004, t + hi + .004, 0, math.tau, min(max(p[1] for p in prof) - .006, .004))
        g = np.linspace(0, math.tau, n, endpoint=False)
        return loft([[self.point(t + a, q, h) for q in g] for a, h in prof])

    def frame(self, t, g, h=0.):
        """Where something stands on it, and how: x to the side, y up the limb, z outwards."""
        g = math.radians(g)
        e = 1e-3
        p = self.point(t, g, h)
        u, v = self.point(t - e, g, h) - self.point(t + e, g, h), self.point(t, g + e / .1, h) - self.point(t, g - e / .1, h)
        n = np.cross(u, v)
        n = unit(n if n @ self.way(g) > 0 else -n)
        u = unit(u - n * (u @ n))
        return p, np.stack([np.cross(u, n), u, n], 1)


zc = -.045
TRUNK = Round(0, (0, 1.600, zc), (0, .900, zc), (1, 0, 0))
ARM = Round(1, AT['shoulder'], AT['elbow'], (1, 0, 0), .035, .02)
FORE = Round(1, AT['elbow'], AT['wrist'], (1, 0, 0), .02, .01)
THIGH = Round(2, AT['hip'], AT['knee'], (1, 0, 0), .0, .03)
SHIN = Round(2, AT['knee'], AT['ankle'], (1, 0, 0), .03, .0)
LIMBS = dict(trunk=TRUNK, arm=ARM, fore=FORE, thigh=THIGH, shin=SHIN)
Y = lambda y: 1.600 - y  # height to distance down the trunk


def ease(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def polar(R, p):
    d = p - R.a
    t = d @ R.down
    q = d - t[:, None] * R.down
    return t, np.arctan2(q @ R.z, q @ R.x) % math.tau, np.linalg.norm(q, axis=1)


def cloth():
    """The draped cloth with everything pressed, cut back at the cuffs, and what is sewn into it.

    Per point: distances (metres) to the long seams, the cross seams and the edge of the grey patches (negative inside);
    then the count of quilted rows and how strongly they show."""
    p = D['cloth'].astype(float)
    side = np.where(p[:, 0] < 0, -1., 1.)
    m = p * np.stack([side, np.ones(len(p)), np.ones(len(p))], 1)
    far = np.full(len(p), .2)
    laid = FORM * np.stack([np.where(FORM[:, 0] < 0, -1., 1.), np.ones(len(p)), np.ones(len(p))], 1)  # before it creased: seams are sewn in the flat
    long, across, patch, rows, strong = far.copy(), far.copy(), far.copy(), np.zeros(len(p)), np.zeros(len(p))
    bump = lambda x, at, w: np.exp(-((x - at) / w) ** 2)
    for name, R in LIMBS.items():
        t, g, r = polar(R, m)
        own = PART == R.part
        if name in ('arm', 'fore'):
            own &= (polar(FORE, m)[0] > 0) == (name == 'fore')
        if name in ('thigh', 'shin'):
            own &= (polar(SHIN, m)[0] > 0) == (name == 'shin')
        rim = np.array([R.r(a, b) for a, b in zip(t, g)])
        limit = np.full(len(p), 9.)
        for t0, t1, g0, g1, h in R.pressed:
            half, mid = (g1 - g0) / 2, (g0 + g1) / 2
            d = np.abs((g - mid + math.pi) % math.tau - math.pi)
            # Free again a finger's breadth outside the plate.
            out = np.maximum(np.maximum(t0 - t, t - t1), (d - half) * r if half < 3.1 else -9.)
            limit = np.minimum(limit, rim + h + .05 * ease(.002, .022, out) + 9. * (out > .022))
        cut = own & (r > limit)
        m[cut] -= ((r - limit)[cut, None]) * ((m[cut] - R.a - np.outer(t[cut], R.down)) / r[cut, None])
        t, g, r = polar(R, laid)
        c, s = np.cos(g), np.sin(g)
        w = laid
        if name == 'trunk':
            v = {'long': np.abs(w[:, 0]) - .125, 'across': (w[:, 1] - (1.455 - .30 * np.abs(w[:, 0]))), 'patch': .2 + 0 * t}
            flank = (np.hypot((w[:, 1] - 1.27) / .10, (w[:, 2] + .045) / .050) - 1) * .05 + .2 * (np.abs(w[:, 0]) < .09)
            seat = (np.maximum(np.abs(w[:, 0]) / .100, np.abs(w[:, 1] - .985) / .085) - 1) * .09 + .3 * (w[:, 2] > -.06)
            v['patch'] = np.minimum(flank, seat)
            v['rows'], v['strong'] = w[:, 1] / .014, .5 * (flank < 0)
        else:
            at = dict(arm=20, fore=20, thigh=78, shin=78)[name]
            v = {'long': r * np.sin(g - math.radians(at)), 'patch': .2 + 0 * t, 'rows': t / .0165, 'strong': 0 * t}
            if name == 'arm':
                v['across'] = t - .165
                v['patch'] = (np.maximum(np.abs(t - .045) / .072, np.abs((g + math.pi) % math.tau - math.pi) * r / .062) - 1) * .062
                v['strong'], v['rows'] = bump(t, .290, .055) * ease(-.5, .4, s), (t - .02) / .0165
            if name == 'fore':
                L = np.linalg.norm(AT['elbow'] - AT['shoulder'])
                v['rows'], v['strong'] = (t + L - .02) / .0165, bump(t, .010, .045) * ease(-.5, .4, s)
                v['across'] = t - .120
                v['patch'] = (np.maximum(np.abs(t - .02) / .062, np.abs((g - math.radians(292) + math.pi) % math.tau - math.pi) * r / .050) - 1) * .05
            if name == 'thigh':
                L = np.linalg.norm(AT['knee'] - AT['hip'])
                v['across'], v['strong'] = t - (L - .112), bump(t, L - .062, .030) * ease(-1.1, .1, s)
                v['rows'] = (t - L) / .0150
            if name == 'shin':
                v['across'], v['rows'] = t - .118, t / .0150
                v['strong'] = bump(t, .080, .026) * ease(-1.1, .1, s) + .8 * bump(t, .02, .05) * ease(.2, -.6, s)
        for q, k in ((long, 'long'), (across, 'across'), (patch, 'patch'), (rows, 'rows'), (strong, 'strong')):
            q[own] = v[k][own]
    p = m * np.stack([side, np.ones(len(p)), np.ones(len(p))], 1)
    # Ragged ends lie inside cuffs, boots and collar: leave out the last rows at the wrist.
    t = polar(FORE, m)[0]
    keep = ~((PART[QUADS] == 1).all(1) & (t[QUADS].mean(1) > np.linalg.norm(AT['wrist'] - AT['elbow']) - .042))
    q, uv = QUADS[keep], D['uv'][keep]
    used = np.unique(q)
    back = np.full(len(p), -1)
    back[used] = np.arange(len(used))
    return p[used], [tuple(f) for f in back[q].tolist()], [[tuple(c) for c in f] for f in uv.tolist()], np.stack([long, across, patch, rows, strong], 1)[used]


def glove():
    return D['glove'].astype(float), [tuple(f) for f in D['glove_quads'].tolist()]


def over(points, gap):
    """Lay points on the clothed shape: position and outward normal each."""
    out = []
    for p in points:
        c, n, _, _ = SKIN.find_nearest(Vector(p))
        out.append((A(*c), A(*n)))
    P, N = np.array([q[0] for q in out]), np.array([q[1] for q in out])
    for _ in range(3):
        N[1:-1] = N[1:-1] + .5 * (N[2:] + N[:-2])
        N /= np.linalg.norm(N, axis=1, keepdims=True)
    P = P + N * gap
    for _ in range(3):
        P[1:-1] = .5 * P[1:-1] + .25 * (P[2:] + P[:-2])
    return P, N


def strap(points, gap, width, thick):
    """A strap laid over shoulders and back along a rough path."""
    P, N = over(points, gap)
    look = {tuple(np.round(p, 9)): n for p, n in zip(P, N)}
    return bar(list(P), width, thick, lambda p: look[tuple(np.round(p, 9))])
