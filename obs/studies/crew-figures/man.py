"""The real man under both figures: his shape, stood up straight on our skeleton.

reference-man.npz is "Body Male - Realistic" of Blender Studio's Human Base Meshes bundle v1.4.1
(CC0; made after scans): points / 18000 m, quads, and the part of the body each quad belongs to.
He stands 1.69 m tall, arms and legs apart and leaning a little forward. Every limb is turned and
stretched onto the joints of src/obs/figure-size.js; between two limbs the skin shares their moves.
"""
import os
import numpy as np
from sculpting import smoothstep, lerp, unit

HERE = os.path.dirname(os.path.abspath(__file__))
GROW, FLOOR = 1.82 / 1.69, .035          # his height to ours; the boots under it
UPRIGHT = np.radians(4.5)                # he leans forward from the ankles by this
HIP = (.96, .016)                        # height and depth of his hip joints, after GROW
# His joints on the +x side (from the middle lines of the limbs), as he stands in the file.
HIS = dict(shoulder=(.158, 1.362, -.018), elbow=(.292, 1.085, -.006), wrist=(.375, .882, .062),
           hip=(.085, .860, .015), knee=(.133, .460, -.010), ankle=(.174, .075, -.055))
# Where they come to be. The flesh of the arm hangs a little behind the joint it turns on.
OURS = dict(shoulder=(.186, 1.500, -.052), elbow=(.190, 1.178, -.058), wrist=(.189, .920, -.026),
            hip=(.100, .970, .000), knee=(.100, .535, -.004), ankle=(.100, .110, -.012))
# Limbs a little lighter than his: he is a trained athlete.
GIRTH = dict(upper=.95, fore=.96, thigh=.95, shin=.95)
UPPER, FORE, HAND = (20, 21), (11, 12), tuple(range(9, 11)) + tuple(range(64, 104))
THIGH, SHIN = (23, 24), (13, 14, 15, 16) + tuple(range(25, 64))


def load():
    z = np.load(os.path.join(HERE, 'reference-man.npz'))
    return z['points'] / 18000., z['quads'].astype(int), z['parts'].astype(int)


def spread(w, quads, steps):
    """Let the shares of neighbouring points run into each other."""
    a = np.concatenate([quads[:, [0, 1]], quads[:, [1, 2]], quads[:, [2, 3]], quads[:, [3, 0]]])
    a = np.concatenate([a, a[:, ::-1]])
    n = np.bincount(a[:, 0], minlength=len(w)).astype(float)
    for _ in range(steps):
        s = np.stack([np.bincount(a[:, 0], w[a[:, 1], k], len(w)) for k in range(w.shape[1])], 1)
        w = .5 * w + .5 * s / n[:, None]
    return w


def turn(a, b):
    """The shortest turn that takes direction a to direction b."""
    a, b = unit(np.array(a, float)), unit(np.array(b, float))
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def stand():
    """-> points, quads, share of each point: trunk, then for -x and +x upper arm, forearm, thigh, shin."""
    p, quads, parts = load()
    side = np.where(p[quads].mean(1)[:, 0] < 0, 0, 1)
    own = np.zeros(len(quads), int)
    for k, sets in enumerate((UPPER, FORE + HAND, THIGH, SHIN)):
        own = np.where(np.isin(parts, sets), 1 + k + 4 * side, own)
    w = np.zeros((len(p), 9))
    np.add.at(w, (quads.ravel(), np.repeat(own, 4)), 1)
    w /= w.sum(1, keepdims=True)
    # Wide at the shoulder and the hip, narrow at the elbow and the knee.
    wide, tight = spread(w, quads, 110), spread(w, quads, 45)
    near = np.zeros(len(p))
    for s in (-1, 1):
        for j, r in (('elbow', .13), ('knee', .15)):
            near = np.maximum(near, smoothstep(r, r * .6, np.linalg.norm(p - np.array(HIS[j]) * [s, 1, 1], axis=1)))
    w = lerp(wide, tight, near[:, None])

    def trunk(q):
        q = np.asarray(q) * GROW + [0, FLOOR, 0]
        y, z = q[..., 1] - HIP[0], q[..., 2] - HIP[1]
        c, s = np.cos(UPRIGHT), np.sin(UPRIGHT)
        return np.stack([q[..., 0], HIP[0] + y * c + z * s, z * c - y * s], -1)

    moved = [trunk(p)]
    for s in (-1, 1):
        for a, b, kind in (('shoulder', 'elbow', 'upper'), ('elbow', 'wrist', 'fore'), ('hip', 'knee', 'thigh'), ('knee', 'ankle', 'shin')):
            f = np.array([s, 1, 1])
            A, B, C, D = (np.array(t[j]) * f for t, j in ((HIS, a), (HIS, b), (OURS, a), (OURS, b)))
            u, v = unit(B - A), unit(D - C)
            along = (p - A) @ u
            across = (p - A) - along[:, None] * u
            stretch = np.linalg.norm(D - C) / np.linalg.norm(B - A)
            moved.append(C + (across * GROW * GIRTH[kind]) @ turn(u, v).T + (along * stretch)[:, None] * v)
    out = np.einsum('kna,nk->na', np.array(moved), w)
    # His legs part lower than those of most men; ours do at .48 of the height, as the hip joints have it.
    x, y, z = out.T
    out[:, 1] += .058 * np.exp(-(x / .058) ** 2) * smoothstep(.62, .84, y) * smoothstep(1.08, .93, y)
    # The cleft and the folds beneath it are too narrow for the figures' skin, and always covered.
    x, y, z = out.T
    fold = smoothstep(.055, .020, abs(x)) * smoothstep(.78, .84, y) * smoothstep(1.04, .98, y) * smoothstep(.02, -.03, z)
    even = spread(out, quads, 60)
    return lerp(out, even, fold[:, None]), quads, w


class Surface:
    """Signed distance to part of him, and the way straight out."""

    def __init__(self, p, quads, keep=None):
        from mathutils.bvhtree import BVHTree
        q = quads if keep is None else quads[keep]
        t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        n = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
        m = np.zeros_like(p)
        for k in range(3):
            np.add.at(m, t[:, k], n)
        self.t, self.p, self.n = t, p, unit(m + 1e-12)
        self.tree = BVHTree.FromPolygons(p.tolist(), t.tolist())

    def __call__(self, x):
        at, f = np.empty_like(x), np.empty(len(x), int)
        for i, v in enumerate(x.tolist()):
            c, _, k, _ = self.tree.find_nearest(v)
            at[i], f[i] = c, k
        a, b, c = (self.p[self.t[f, k]] for k in range(3))
        # the normal at the place itself, shared out between the corners
        v0, v1, v2 = b - a, c - a, at - a
        dot = lambda s, t: (s * t).sum(1)
        d00, d01, d11, d20, d21 = dot(v0, v0), dot(v0, v1), dot(v1, v1), dot(v2, v0), dot(v2, v1)
        den = np.maximum(d00 * d11 - d01 * d01, 1e-18)
        v, w = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
        n = unit(self.n[self.t[f, 0]] * (1 - v - w)[:, None] + self.n[self.t[f, 1]] * v[:, None] + self.n[self.t[f, 2]] * w[:, None])
        away = x - at
        r = np.linalg.norm(away, axis=1)
        sign = np.where(dot(away, n) < 0, -1., 1.)
        # Close to the surface its own normal is the steadier guide.
        g = unit(lerp(n, away * sign[:, None] / np.maximum(r, 1e-9)[:, None], smoothstep(.002, .010, r)[:, None]) + 1e-12)
        return r * sign, g
