"""Anatomy of the Curtis creature as an implicit surface.

Coordinates follow three.js: x to the creature's left, y up, z forward, metres.
The creature's right arm (x < 0) is the one that was injured on the Moon, so
the mutation is furthest along there; the left side keeps more of the man.
"""
import numpy as np

V = lambda *a: np.array(a, dtype=np.float32)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- skeleton
# One table drives the sculpt, the rig and the skin weights.
JOINTS = {
    'pelvis': V(0, 1.13, -.66), 'spine1': V(0, 1.34, -.47), 'spine2': V(0, 1.56, -.20),
    'chest': V(0, 1.68, .10), 'neck': V(0, 1.70, .46), 'head': V(0, 1.62, .70), 'headTip': V(0, 1.50, 1.02),
    # right arm: overgrown
    'R_clavicle': V(-.16, 1.72, .28), 'R_shoulder': V(-.52, 1.60, .30), 'R_elbow': V(-.80, .98, .16),
    'R_wrist': V(-.66, .36, .60), 'R_knuckle': V(-.64, .185, .68), 'R_tip': V(-.64, .09, .98),
    # left arm: long and lean, still a man's arm
    'L_clavicle': V(.14, 1.72, .30), 'L_shoulder': V(.44, 1.60, .32), 'L_elbow': V(.68, 1.06, .10),
    'L_wrist': V(.54, .33, .44), 'L_knuckle': V(.53, .165, .50), 'L_tip': V(.53, .09, .72),
    'R_hip': V(-.19, 1.05, -.64), 'R_knee': V(-.42, .66, -.22), 'R_ankle': V(-.40, .17, -.70), 'R_ball': V(-.46, .055, -.42),
    'L_hip': V(.19, 1.05, -.64), 'L_knee': V(.42, .66, -.26), 'L_ankle': V(.40, .17, -.78), 'L_ball': V(.46, .055, -.50),
}

# Half the width across the knuckles, finger radius, and the three phalanges.
HANDS = {'R_': (.121, .0335, (.150, .100, .078)), 'L_': (.088, .0238, (.112, .074, .056))}


def fingers():
    """Fingers are modelled open; the walk curls them into the fist."""
    out = {}
    for p, (w, girth, bones) in HANDS.items():
        s, K, W = (-1 if p == 'R_' else 1), JOINTS[p + 'knuckle'], JOINTS[p + 'wrist']
        for j in range(4):
            u = (j - 1.5) / 1.5                  # -1 .. 1 across the hand, along x
            outer = u * s                        # +1 at the little finger
            size = {-1: .93, 1: .80}.get(round(outer), 1. if outer < 0 else .95)
            at, yaw = K + V(u * w, .022 * (1 - u * u), .012 * (1 - u * u)), u * .15
            out[f'{p}f{j}a'] = at
            for k, (length, pitch) in enumerate(zip(bones, (-6, -19, -35))):
                a = np.radians(pitch)
                at = at + size * length * V(np.sin(yaw) * np.cos(a), np.sin(a), np.cos(yaw) * np.cos(a))
                out[f'{p}f{j}{"bct"[k]}'] = at
        at = W + V(-s * w * .62, -.045, .012)
        for name, step in zip('abct', (V(0, 0, 0), V(-s * w * .55, -.55 * w, .50 * w), V(-s * w * .22, -.34 * w, .62 * w), V(0, -.16 * w, .52 * w))):
            at = at + step
            out[f'{p}t{name}'] = at
    return out


JOINTS.update(fingers())


class Field:
    """Truncated distance grid; every volume only touches its own box."""

    def __init__(self, lo, hi, voxel):
        self.lo, self.voxel = V(*lo), voxel
        self.shape = tuple(int(np.ceil((h - l) / voxel)) + 1 for l, h in zip(lo, hi))
        self.d = np.full(self.shape, .12, np.float32)

    def box(self, lo, hi):
        a = np.maximum(np.floor((lo - self.lo) / self.voxel).astype(int), 0)
        b = np.minimum(np.ceil((hi - self.lo) / self.voxel).astype(int) + 1, self.shape)
        if np.any(b <= a):
            return None, None
        axes = [self.lo[i] + self.voxel * np.arange(a[i], b[i], dtype=np.float32) for i in range(3)]
        return (slice(a[0], b[0]), slice(a[1], b[1]), slice(a[2], b[2])), np.meshgrid(*axes, indexing='ij', sparse=True)

    def add(self, sdf, lo, hi, k):
        s, g = self.box(lo - k - .06, hi + k + .06)
        if s is None:
            return
        a, b = self.d[s], sdf(*g)
        h = np.maximum(k - np.abs(a - b), 0) / k
        self.d[s] = np.minimum(a, b) - h * h * k * .25

    def cut(self, sdf, lo, hi, k):
        s, g = self.box(lo - k - .06, hi + k + .06)
        if s is None:
            return
        a, b = self.d[s], -sdf(*g)
        h = np.maximum(k - np.abs(a - b), 0) / k
        self.d[s] = np.maximum(a, b) + h * h * k * .25

    def blur(self, passes=1):
        for _ in range(passes):
            for ax in range(3):
                d = self.d
                n = np.moveaxis(d, ax, 0)
                m = n.copy()
                m[1:-1] = .25 * n[:-2] + .5 * n[1:-1] + .25 * n[2:]
                self.d = np.moveaxis(m, 0, ax).copy()


def curve(points, n=9):
    """Catmull-Rom through the control points."""
    p = np.array(points, np.float32)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None].astype(np.float32)
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for t in np.linspace(0, len(p) - 1, n):
        i = min(int(t), len(p) - 2)
        u = t - i
        a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out, np.float32)


def strand(field, points, radii, k=.03, flat=None, ratio=1., n=0, cut=False):
    """A muscle belly, bone or finger: a swept round section with its own
    radius profile. `flat` thins the section along one direction."""
    if not n:
        # Enough segments that the belly of a muscle never shows a facet.
        span = np.linalg.norm(np.diff(np.array(points, np.float32), axis=0), axis=1).sum()
        n = int(np.clip(span / .022, 9, 30))
    p = curve(points, n)
    r = curve([(q, 0, 0) for q in radii], n)[:, 0].clip(min(radii) * .8)
    f = None if flat is None else (np.array(flat, np.float32) / np.linalg.norm(flat)).astype(np.float32)

    def sdf(x, y, z):
        best = None
        for i in range(len(p) - 1):
            a, ab = p[i], p[i + 1] - p[i]
            L = float(ab @ ab) + 1e-9
            t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / L, 0, 1)
            dx, dy, dz = x - a[0] - ab[0] * t, y - a[1] - ab[1] * t, z - a[2] - ab[2] * t
            if f is not None:
                s = (dx * f[0] + dy * f[1] + dz * f[2]) * (1 / ratio - 1)
                dx, dy, dz = dx + f[0] * s, dy + f[1] * s, dz + f[2] * s
            d = np.sqrt(dx * dx + dy * dy + dz * dz) - (r[i] + (r[i + 1] - r[i]) * t)
            best = d if best is None else np.minimum(best, d)
        return best * (1 if f is None else max(.55, ratio))
    m = float(r.max())
    (field.cut if cut else field.add)(sdf, p.min(0) - m, p.max(0) + m, k)


def ball(field, c, radii, k=.04, axes=None, cut=False):
    c, radii = np.array(c, np.float32), np.array(radii, np.float32)
    R = np.eye(3, dtype=np.float32) if axes is None else np.array(axes, np.float32)

    def sdf(x, y, z):
        q = [(x - c[0]) * R[i][0] + (y - c[1]) * R[i][1] + (z - c[2]) * R[i][2] for i in range(3)]
        k0 = np.sqrt(sum((q[i] / radii[i]) ** 2 for i in range(3)))
        k1 = np.sqrt(sum((q[i] / radii[i] ** 2) ** 2 for i in range(3))) + 1e-6
        return k0 * (k0 - 1) / k1
    m = float(radii.max())
    (field.cut if cut else field.add)(sdf, c - m, c + m, k)


def tilt(deg):
    """Rotation about x: positive lifts the front (z) of the volume."""
    a = np.radians(deg)
    return [[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]


def lerp(a, b, t):
    return a + (b - a) * t


# ------------------------------------------------------------------ trunk
def trunk(F):
    J = JOINTS
    # Rib cage, abdomen and pelvis: a deep barrel hanging from the spine.
    ball(F, (0, 1.40, .10), (.40, .37, .50), .08, tilt(14))
    ball(F, (0, 1.24, -.20), (.33, .29, .40), .10, tilt(18))
    ball(F, (0, 1.10, -.58), (.27, .22, .27), .10)
    # A belly pulled tight under the ribs.
    ball(F, (0, 1.05, -.18), (.22, .15, .34), .10, tilt(16))
    for s in (-1, 1):
        big = 1.14 if s < 0 else 1.
        # Erector columns either side of the spine.
        strand(F, [(s * .075, 1.28, -.72), (s * .10, 1.55, -.46), (s * .125, 1.80, -.12), (s * .12, 1.90, .16), (s * .08, 1.84, .46)],
               [.05, .085, .10, .10, .07], .035)
        # Trapezius: spine -> shoulder, and up to the skull. It makes the hump.
        strand(F, [(s * .05, 1.90, .02), (s * .24, 1.89, .20), (s * .46, 1.74, .30)], [.10, .13 * big, .10], .05, (0, 1, .1), .75)
        strand(F, [(s * .06, 1.90, .22), (s * .12, 1.86, .46), (s * .10, 1.76, .68)], [.11, .11, .075], .05)
        # Scapula plate and infraspinatus over the ribs.
        strand(F, [(s * .16, 1.74, -.20), (s * .34, 1.70, .02), (s * .47, 1.66, .22)], [.09, .135 * big, .09], .04, (s * .5, .8, -.4), .62)
        strand(F, [(s * .20, 1.56, -.26), (s * .38, 1.54, -.02), (s * .50, 1.56, .20)], [.07, .11 * big, .08], .035, (s, .3, -.4), .6)
        # Latissimus: a broad sheet from the loins into the armpit.
        for j, (y0, z0) in enumerate([(1.36, -.60), (1.26, -.50), (1.16, -.36)]):
            strand(F, [(s * .17, y0, z0), (s * (.35 + .015 * j), y0 + .08, z0 + .28), (s * .47, 1.46 - .03 * j, .16)],
                   [.05, .085, .055], .05, (s, .1, -.2), .6)
        # Serratus fingers over the ribs, below the armpit.
        for j in range(1, 5):
            z = .30 - j * .115
            strand(F, [(s * .24, 1.17 + j * .012, z + .10), (s * .37, 1.25 + j * .02, z), (s * .40, 1.40 + j * .015, z - .06)],
                   [.022, .040, .028], .022, (s, 0, 0), .6)
        # Pectorals, two heads, hanging forward.
        strand(F, [(s * .07, 1.31, .49), (s * .25, 1.36, .49), (s * .46, 1.50, .38)], [.08, .112 * big, .08], .030, (0, -.35, 1), .62)
        strand(F, [(s * .06, 1.44, .55), (s * .24, 1.50, .55), (s * .45, 1.60, .42)], [.07, .11 * big, .075], .026, (0, .2, 1), .7)
        # Clavicle under tight skin.
        strand(F, [(s * .05, 1.52, .58), (s * .24, 1.62, .54), (s * .46, 1.68, .38)], [.026, .024, .034], .03)
        # Obliques and rectus blocks.
        strand(F, [(s * .28, 1.16, .02), (s * .29, 1.06, -.26), (s * .22, 1.02, -.50)], [.06, .085, .06], .05, (s, -.3, 0), .6)
        for j in range(4):
            ball(F, (s * .072, 1.055 - .012 * j + .018 * abs(j - 1.5), .16 - .15 * j), (.072, .045, .068), .028, tilt(12))
        # Glutes and iliac crest.
        ball(F, (s * .17, 1.12, -.76), (.17, .19, .18), .05)
        strand(F, [(s * .12, 1.33, -.68), (s * .25, 1.25, -.60), (s * .29, 1.14, -.48)], [.035, .042, .035], .04)
        # Sternomastoid and scalenes: the throat reads as cords, not a tube.
        strand(F, [(s * .045, 1.50, .55), (s * .12, 1.56, .66), (s * .135, 1.66, .74)], [.034, .040, .034], .022)
        strand(F, [(s * .16, 1.58, .46), (s * .16, 1.64, .60), (s * .12, 1.72, .70)], [.045, .05, .04], .03)
        # Supraspinatus and levator: fill the well between neck and shoulder.
        strand(F, [(s * .10, 1.72, .50), (s * .27, 1.74, .38), (s * .45, 1.68, .27)], [.13, .13 * big, .11], .06)
        strand(F, [(s * .12, 1.62, .52), (s * .30, 1.62, .42), (s * .46, 1.60, .32)], [.12, .12, .10], .06)
        strand(F, [(s * .20, 1.62, -.02), (s * .30, 1.62, .18), (s * .40, 1.60, .32)], [.15, .14 * big, .10], .06)
    ball(F, (0, 1.62, .06), (.30, .30, .42), .10, tilt(20))
    # The loins: solid flesh under the erectors and lats, no gaps.
    strand(F, [(0, 1.20, -.74), (0, 1.40, -.50), (0, 1.58, -.18)], [.20, .235, .28], .06, (0, 1, .6), .8)
    for q in (-1, 1):
        strand(F, [(q * .13, 1.24, -.62), (q * .20, 1.38, -.38), (q * .22, 1.50, -.10)], [.15, .17, .20], .05)
    strand(F, [(0, 1.70, .30), (0, 1.69, .54), (0, 1.66, .78)], [.21, .18, .135], .06)
    strand(F, [(0, 1.44, .56), (0, 1.50, .68), (0, 1.52, .80)], [.05, .05, .045], .03)
    # Ribs, standing proud where the hide is stretched thin.
    for q in (-1, 1):
        for j in range(2, 7):
            z = .40 - .115 * j
            strand(F, [(q * .20, 1.76 - .055 * j, z - .28), (q * (.385 - .012 * j), 1.55 - .05 * j, z - .12), (q * (.37 - .010 * j), 1.30 - .03 * j, z + .02), (q * .22, 1.17 - .010 * j, z + .02)],
                   [.016, .027, .030, .016], .022)
    # Deep grooves: chest from shoulder, chest from ribs, breastbone.
    for q in (-1, 1):
        strand(F, [(q * .36, 1.76, .53), (q * .435, 1.60, .52), (q * .47, 1.40, .44)], [.008, .016, .010], .035, cut=True)
        strand(F, [(q * .08, 1.20, .60), (q * .27, 1.23, .56), (q * .43, 1.37, .38)], [.006, .014, .008], .040, cut=True)
    strand(F, [(0, 1.52, .68), (0, 1.34, .66), (0, 1.18, .58)], [.010, .018, .010], .030, cut=True)
    # The spine itself only shows as a low, uneven ridge under the plates.
    line = curve([(0, 1.33, -.80), (0, 1.62, -.52), (0, 1.88, -.17), (0, 2.00, .12), (0, 1.94, .40), (0, 1.84, .60)], 60)
    for t in np.linspace(.02, .98, 17):
        c, size = line[int(t * 59)], .6 + .6 * np.sin(np.pi * t)
        ball(F, c + (.014 * np.sin(t * 41), -.012, 0), (.050 * size, .046 * size, .040 * size), .045)


# -------------------------------------------------------------------- limbs
def finger(F, pts, r, k=.012):
    """Phalanges with knuckle swellings and a pad."""
    strand(F, pts, r, k, n=2 * len(pts) + 5)
    for p, q in zip(pts[1:-1], r[1:-1]):
        ball(F, p, (q * 1.13,) * 3, k)


def hand(F, side, claw):
    """An open hand: tendons over the back, free fingers, nails or claws."""
    p, s = 'R_' if side < 0 else 'L_', side
    w, girth, _ = HANDS[p]
    J, wrist = JOINTS, JOINTS[p + 'wrist']
    palm = []
    for j in range(4):
        a, b, c, t = (J[f'{p}f{j}{n}'] for n in 'abct')
        x = a[0] - J[p + 'knuckle'][0]
        strand(F, [wrist + V(x * .45, 0, 0), lerp(wrist, a, .55) + V(x * .18, 0, .012), a], [girth * 1.30, girth * 1.20, girth * 1.34], .030)
        ball(F, a + V(0, girth * .16, 0), (girth * 1.36, girth * 1.24, girth * 1.36), .018)
        # The tendon that fans over the back of the hand.
        strand(F, [wrist + V(x * .35, 0, girth * 1.2), lerp(wrist, a, .6) + V(x * .16, .0, girth * 1.42), a + V(0, girth * .5, girth * .95)], [.010, .011, .010], .014)
        up = np.cross(t - c, V(1, 0, 0)); up /= np.linalg.norm(up)
        up = up if up[1] > 0 else -up
        finger(F, [a, lerp(a, b, .5) + up * girth * .08, b, lerp(b, c, .5), c, lerp(c, t, .62)],
               [girth * 1.16, girth * .98, girth * 1.10, girth * .92, girth * .96, girth * .74], .009)
        # Pads under each phalanx.
        for q, r in ((lerp(a, b, .52), .80), (lerp(b, c, .5), .74), (lerp(c, t, .45), .72)):
            ball(F, q - up * girth * .46, (girth * r,) * 3, .012)
        if claw:
            strand(F, [lerp(c, t, .34) + up * girth * .56, lerp(c, t, .95) + up * girth * .40, t + (t - c) * .52 - up * girth * .55],
                   [girth * .50, girth * .44, girth * .10], .005, up, .72)
        else:
            strand(F, [lerp(c, t, .42) + up * girth * .60, lerp(c, t, 1.02) + up * girth * .34], [girth * .62, girth * .48], .004, up, .34)
        palm.append(a)
    base, m1, m2, tip = (J[f'{p}t{n}'] for n in 'abct')
    strand(F, [wrist + V(-s * w * .30, -.01, .0), base, m1], [girth * 1.2, girth * 1.52, girth * 1.18], .022)
    finger(F, [base, m1, m2, lerp(m2, tip, .7)], [girth * 1.30, girth * 1.16, girth * 1.06, girth * .78], .014)
    up = V(-s * .25, .75, .55)
    strand(F, [lerp(m2, tip, .4) + up * girth * .6, lerp(m2, tip, 1.05 if not claw else 1.4) + up * girth * .25], [girth * .58, girth * (.40 if not claw else .12)], .005, up, .45)
    ball(F, lerp(wrist, J[p + 'knuckle'], .55) + V(0, -.004, -.020), (w * .95, .075, .040), .03)
    # Heel of the hand and the mound on the little-finger side.
    ball(F, lerp(wrist, J[p + 'knuckle'], .42) + V(s * w * .55, -.01, -.022), (w * .34, .060, .034), .025)


def right_arm(F):
    J = JOINTS
    S, E, W, K, T = (J['R_' + n] for n in ('shoulder', 'elbow', 'wrist', 'knuckle', 'tip'))
    # Deltoid in three heads: this shoulder carries the mass of the figure.
    strand(F, [S + V(.12, .11, .06), S + V(-.05, .06, .13), lerp(S, E, .52) + V(-.03, 0, .07)], [.09, .135, .05], .035)
    strand(F, [S + V(.03, .14, -.02), S + V(-.13, .03, -.01), lerp(S, E, .55) + V(-.08, 0, 0)], [.10, .145, .05], .035)
    strand(F, [S + V(.10, .10, -.12), S + V(-.05, .01, -.14), lerp(S, E, .50) + V(-.05, 0, -.07)], [.085, .125, .05], .035)
    strand(F, [S, E], [.12, .095], .05)
    # Triceps, long and lateral, then the biceps group.
    strand(F, [S + V(.04, -.05, -.12), lerp(S, E, .48) + V(.05, 0, -.13), lerp(S, E, .95) + V(0, .02, -.06)], [.07, .115, .045], .028)
    strand(F, [S + V(-.09, -.08, -.08), lerp(S, E, .52) + V(-.10, 0, -.09), lerp(S, E, .94) + V(-.03, .02, -.05)], [.05, .095, .04], .025)
    strand(F, [S + V(.05, -.08, .08), lerp(S, E, .55) + V(.05, 0, .115), lerp(E, W, .07) + V(.03, 0, .04)], [.055, .10, .035], .025)
    strand(F, [S + V(-.02, -.12, .10), lerp(S, E, .60) + V(-.045, 0, .10), lerp(E, W, .08) + V(-.02, 0, .04)], [.05, .085, .035], .022)
    # Forearm: swollen and corded, tapering late into the wrist.
    strand(F, [E, lerp(E, W, .5), W], [.095, .105, .066], .05)
    strand(F, [lerp(S, E, .80) + V(-.07, 0, .04), lerp(E, W, .24) + V(-.085, .02, .055), lerp(E, W, .80) + V(-.03, .02, .03)], [.045, .092, .032], .022)
    strand(F, [E + V(-.06, .0, -.02), lerp(E, W, .32) + V(-.105, -.02, -.02), lerp(E, W, .86) + V(-.045, -.01, .0)], [.045, .080, .028], .020)
    strand(F, [E + V(.05, -.01, -.01), lerp(E, W, .30) + V(.085, -.01, .0), lerp(E, W, .84) + V(.035, -.01, .01)], [.045, .092, .030], .022)
    strand(F, [E + V(.02, -.03, -.05), lerp(E, W, .34) + V(.02, -.055, -.055), lerp(E, W, .88) + V(.01, -.02, -.02)], [.045, .085, .028], .020)
    # Olecranon and the ulna, breaking out as a blunt spur.
    strand(F, [E + V(-.02, -.04, -.03), E + V(-.035, .05, -.155), E + V(-.045, .14, -.235)], [.065, .050, .016], .030)
    strand(F, [E + V(-.03, -.02, -.07), lerp(E, W, .45) + V(-.04, -.05, -.085), lerp(E, W, .95) + V(-.03, -.01, -.03)], [.030, .030, .022], .022)
    ball(F, W, (.088, .070, .066), .035)
    ball(F, W + V(-.075, .015, -.01), (.030, .034, .032), .02)
    hand(F, -1, True)


def left_arm(F):
    J = JOINTS
    S, E, W, K, T = (J['L_' + n] for n in ('shoulder', 'elbow', 'wrist', 'knuckle', 'tip'))
    strand(F, [S + V(-.10, .09, .05), S + V(.04, .04, .10), lerp(S, E, .54) + V(.02, 0, .05)], [.075, .105, .035], .03)
    strand(F, [S + V(-.02, .11, -.02), S + V(.10, .02, -.01), lerp(S, E, .58) + V(.055, 0, 0)], [.08, .112, .035], .03)
    strand(F, [S + V(-.08, .08, -.10), S + V(.04, .0, -.11), lerp(S, E, .52) + V(.03, 0, -.05)], [.07, .098, .035], .03)
    strand(F, [S, E], [.088, .066], .04)
    strand(F, [S + V(-.03, -.05, -.09), lerp(S, E, .46) + V(-.03, 0, -.090), lerp(S, E, .95) + V(0, .02, -.045)], [.05, .078, .028], .022)
    strand(F, [S + V(.07, -.08, -.06), lerp(S, E, .50) + V(.068, 0, -.062), lerp(S, E, .93) + V(.02, .02, -.035)], [.036, .062, .026], .020)
    strand(F, [S + V(-.03, -.08, .06), lerp(S, E, .56) + V(-.012, 0, .080), lerp(E, W, .06) + V(-.01, 0, .030)], [.040, .070, .022], .020)
    strand(F, [E, lerp(E, W, .5), W], [.062, .060, .044], .035)
    strand(F, [lerp(S, E, .82) + V(.04, 0, .03), lerp(E, W, .20) + V(.050, .01, .035), lerp(E, W, .74) + V(.018, .01, .018)], [.028, .054, .018], .016)
    strand(F, [E + V(.035, 0, -.01), lerp(E, W, .26) + V(.058, -.01, -.016), lerp(E, W, .82) + V(.024, 0, 0)], [.028, .046, .016], .014)
    strand(F, [E + V(-.035, 0, 0), lerp(E, W, .24) + V(-.052, 0, .004), lerp(E, W, .80) + V(-.020, 0, .008)], [.028, .054, .017], .016)
    strand(F, [E + V(0, -.02, -.03), lerp(E, W, .30) + V(0, -.02, -.046), lerp(E, W, .86) + V(0, -.01, -.012)], [.028, .046, .016], .014)
    strand(F, [E + V(.0, -.03, -.01), E + V(.01, .025, -.075)], [.045, .032], .022)
    ball(F, W, (.058, .050, .046), .028)
    ball(F, W + V(.050, .012, -.008), (.021, .024, .022), .014)
    hand(F, 1, False)


def leg(F, side):
    J, s, p = JOINTS, side, 'R_' if side < 0 else 'L_'
    H, N, A, B = (J[p + n] for n in ('hip', 'knee', 'ankle', 'ball'))
    out = lambda x, y, z: V(s * x, y, z)
    strand(F, [H, N], [.13, .085], .06)
    # Quadriceps.
    strand(F, [H + out(.02, .06, .13), lerp(H, N, .50) + out(.02, .10, .05), lerp(H, N, .95) + out(0, .055, .03)], [.075, .115, .045], .028)
    strand(F, [H + out(.12, .04, .04), lerp(H, N, .50) + out(.105, .03, -.01), lerp(H, N, .92) + out(.05, .03, .01)], [.075, .105, .042], .026)
    strand(F, [H + out(-.02, -.05, .12), lerp(H, N, .62) + out(-.075, .01, .045), lerp(H, N, .97) + out(-.045, .01, .02)], [.055, .095, .045], .026)
    # Hamstrings and adductors.
    strand(F, [H + out(.05, -.08, -.14), lerp(H, N, .46) + out(.05, -.11, -.07), N + out(.05, -.05, -.09)], [.085, .100, .034], .030)
    strand(F, [H + out(-.05, -.09, -.10), lerp(H, N, .46) + out(-.06, -.11, -.05), N + out(-.045, -.05, -.08)], [.080, .092, .032], .030)
    strand(F, [H + out(-.10, -.08, .02), lerp(H, N, .40) + out(-.08, -.05, .03)], [.075, .08], .04)
    # Patella.
    ball(F, N + out(0, .035, .062), (.052, .058, .036), .028, tilt(30))
    strand(F, [N, A], [.066, .046], .045)
    strand(F, [N + out(0, -.03, .055), lerp(N, A, .45) + out(-.012, .02, .052), lerp(N, A, .92) + out(-.008, .015, .035)], [.028, .024, .022], .024)
    # Calf: two heads high on the shin, then the tendon.
    strand(F, [N + out(.045, -.03, -.075), lerp(N, A, .32) + out(.055, -.045, -.075), lerp(N, A, .66) + out(.018, -.045, -.055)], [.036, .078, .028], .022)
    strand(F, [N + out(-.045, -.03, -.075), lerp(N, A, .36) + out(-.050, -.050, -.070), lerp(N, A, .70) + out(-.016, -.045, -.052)], [.038, .083, .028], .022)
    strand(F, [lerp(N, A, .60) + out(0, -.04, -.050), A + out(0, .02, -.062), A + out(0, -.07, -.072)], [.042, .026, .046], .030)
    strand(F, [lerp(N, A, .06) + out(.055, 0, .02), lerp(N, A, .40) + out(.056, .01, .012), lerp(N, A, .85) + out(.035, .01, 0)], [.024, .040, .018], .018)
    # Foot: heel, arch, a broad ball and five splayed toes.
    ball(F, A, (.056, .060, .066), .035)
    ball(F, A + out(.048, -.008, -.006), (.020, .026, .024), .016)
    ball(F, A + out(-.048, .006, .004), (.020, .026, .024), .016)
    ball(F, V(A[0], .074, A[2] - .058), (.060, .072, .080), .045)
    ball(F, V(A[0], .080, A[2] + .03), (.060, .070, .110), .045)
    strand(F, [A + out(0, -.03, .02), lerp(A, B, .5) + out(0, .025, 0), B + out(0, .014, 0)], [.062, .056, .046], .035, (0, 1, .2), .8)
    strand(F, [V(A[0], .062, A[2]), V(lerp(A, B, .5)[0], .066, lerp(A, B, .5)[2]), B + out(0, .006, 0)], [.060, .054, .048], .04)
    strand(F, [V(A[0] + s * .035, .046, A[2] - .03), lerp(A, B, .6) * V(1, 0, 1) + out(.052, .044, 0), B + out(.062, -.005, -.01)], [.038, .036, .036], .03)
    for j in range(5):
        u = j / 4                                # 0 big toe (inside) .. 1 little
        x = lerp(-.075, .085, u)
        r = lerp(.036, .023, min(1, u * 1.6))
        root = B + out(x, .004 - .010 * u, .012 - .060 * u * u)
        far = root + out(.18 * (x + .02), .012, .085 - .020 * u)
        tip = far + out(.10 * (x + .02), -.024 + .004 * u, .058 - .016 * u)
        strand(F, [lerp(A, B, .55) + out(x * .5, .038, 0), root], [.030, r * 1.02], .03)
        finger(F, [root, far, tip], [r * 1.06, r * 1.0, r * .86], .014)
        strand(F, [tip + V(0, r * .25, .0), tip + V(0, r * .05, r * 1.05)], [r * .62, r * .30], .006, (0, 1, 0), .5)


def figure(voxel=.008):
    F = Field((-1.18, -.03, -1.12), (.98, 2.20, 1.42), voxel)
    trunk(F)
    right_arm(F)
    left_arm(F)
    leg(F, -1)
    leg(F, 1)
    F.blur(1)
    from head import skull
    skull(F)
    return F
