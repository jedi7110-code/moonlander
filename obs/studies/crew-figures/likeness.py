"""Milo's face, measured off his own pictures in the cabin.

The same landmarks are read off three pictures (two magazine covers, one family photo), and a
single symmetric 3D shape is solved that fits all three: cameras and shape in turn. The result is
one offset per landmark, from the scan to Milo, which `warp` spreads over the whole head.
"""
import numpy as np
from scan import MID

# x and y on the scan (1 unit = 55 mm); depth is read off its surface. None in x means the midline.
POINTS = {
    'eye_out': (-1.03, 1.655), 'eye_in': (-.41, 1.71), 'pupil': (-.72, 1.66),
    'brow_in': (-.44, 2.00), 'brow_mid': (-.80, 2.06), 'brow_out': (-1.22, 1.93),
    'nasion': (None, 1.80), 'tip': (None, 1.12), 'subnasale': (None, .89), 'alar': (-.44, .97), 'nostril': (-.26, .95),
    'mouth': (-.53, .385), 'stomion': (None, .447), 'bow': (None, .625), 'lip_low': (None, .25), 'crease': (None, .10),
    'menton': (None, -.38), 'hairline': (None, 2.95),
}
# Ears are read off the side view: x, y, z.
EARS = {'ear_top': (-1.73, 1.88, .12), 'ear_back': (-1.88, 1.43, -.22), 'ear_low': (-1.52, .647, .37)}
PAIRED = [k for k, v in POINTS.items() if v[0] is not None] + list(EARS)

# Pixels in the enlarged crops; R is his right (left in the picture).
VIEWS = {
    'newsweek': dict(flat=1., R=dict(eye_out=(302, 674), eye_in=(488, 668), pupil=(403, 655), brow_in=(505, 590), brow_mid=(405, 570), brow_out=(285, 608),
                             alar=(476, 822), nostril=(525, 824), mouth=(404, 976), ear_top=(100, 706), ear_back=(58, 830), ear_low=(142, 980)),
                     L=dict(eye_out=(830, 703), eye_in=(655, 681), pupil=(742, 677), brow_in=(645, 598), brow_mid=(755, 603), brow_out=(868, 638),
                             alar=(666, 830), nostril=(618, 830), mouth=(701, 996), ear_top=(962, 750), ear_back=(980, 850), ear_low=(893, 1016)),
                     M=dict(nasion=(583, 650), tip=(572, 775), subnasale=(570, 858), stomion=(560, 968), bow=(562, 930), lip_low=(560, 1016), crease=(556, 1076), menton=(556, 1242), hairline=(560, 300))),
    'time': dict(flat=1., R=dict(eye_out=(405, 580), eye_in=(575, 636), pupil=(480, 594), brow_in=(640, 565), brow_mid=(520, 508), brow_out=(385, 508),
                         alar=(540, 806), nostril=(600, 797), mouth=(412, 930), ear_top=(100, 580), ear_back=(26, 760), ear_low=(95, 870)),
                 L=dict(eye_out=(897, 744), eye_in=(742, 690), pupil=(808, 692), brow_in=(757, 603), brow_mid=(855, 618), brow_out=(955, 678),
                         alar=(736, 838), nostril=(690, 832), mouth=(727, 1022), ear_low=(870, 1105)),
                 M=dict(nasion=(690, 660), tip=(692, 762), subnasale=(652, 862), stomion=(598, 966), bow=(603, 914), lip_low=(590, 1016), crease=(585, 1060), menton=(590, 1300), hairline=(640, 240))),
    'family': dict(flat=1., R=dict(eye_out=(400, 602), eye_in=(563, 660), pupil=(473, 626), brow_in=(605, 590), brow_mid=(505, 543), brow_out=(385, 543),
                           alar=(525, 832), nostril=(576, 833), mouth=(405, 928), ear_top=(150, 515), ear_back=(70, 680), ear_low=(140, 812)),
                   L=dict(eye_out=(868, 753), eye_in=(712, 708), pupil=(780, 716), brow_in=(712, 624), brow_mid=(800, 645), brow_out=(920, 694),
                           alar=(690, 862), nostril=(660, 867), mouth=(706, 1020), ear_low=(853, 1020)),
                   M=dict(nasion=(650, 680), tip=(612, 800), subnasale=(612, 884), stomion=(565, 984), bow=(572, 938), lip_low=(556, 1036), crease=(550, 1078), menton=(522, 1256), hairline=(590, 262))),
}
# (the hair hides where the forehead ends: its line is drawn by eye, not solved)
WEIGHT = {'hairline': .002, 'ear_top': .5, 'ear_back': .5, 'ear_low': .5, 'menton': .5, 'nasion': .3, 'tip': .6, 'crease': .4}


def depth(p, f, x, y):
    """The front-most surface of the head at (x, y)."""
    a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
    d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    d = np.where(np.abs(d) < 1e-12, 1e-12, d)
    u = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (y - a[:, 1])) / d
    v = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (x - a[:, 0]) * (b[:, 1] - a[:, 1])) / d
    k = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return (a[:, 2] + u * (b[:, 2] - a[:, 2]) + v * (c[:, 2] - a[:, 2]))[k].max()


def on_scan(p, f):
    """Landmarks on the scan, made symmetric about its middle: {name: (|x|, y, z)}."""
    out = {}
    for k, (x, y) in POINTS.items():
        if x is None:
            out[k] = np.array([0, y, depth(p, f, MID, y)])
        else:
            h = MID - x
            out[k] = np.array([h, y, (depth(p, f, MID - h, y) + depth(p, f, MID + h, y)) / 2])
    for k, (x, y, z) in EARS.items():
        out[k] = np.array([MID - x, y, z])
    return out


def solve(marks, rounds=400, stiffness=.35):
    """{name: offset} that makes the scan's landmarks fit the pictures."""
    names = list(marks)
    S = np.array([marks[k] for k in names])
    D = np.zeros_like(S)
    obs = []
    for view in VIEWS.values():
        rows = []
        for side, s in (('R', -1), ('L', 1), ('M', 0)):
            for k, (x, y) in view[side].items():
                rows.append((names.index(k), s, x, -y, WEIGHT.get(k, 1.)))
        obs.append(np.array(rows, float))
    cams = []
    # Neighbouring landmarks should move together: a smooth offset field.
    gap = np.linalg.norm(S[:, None] - S[None], axis=2)
    K = np.exp(-(gap / .8) ** 2)
    L = np.diag(K.sum(1)) - K
    for r in range(rounds):
        X = S + D
        cams = []
        for o in obs:
            i, s, w = o[:, 0].astype(int), o[:, 1], o[:, 4]
            P = X[i] * np.c_[np.where(s == 0, 0, s), np.ones(len(i)), np.ones(len(i))]
            q = o[:, 2:4]
            pm, qm = (P * w[:, None]).sum(0) / w.sum(), (q * w[:, None]).sum(0) / w.sum()
            A = np.linalg.lstsq((P - pm) * np.sqrt(w)[:, None], (q - qm) * np.sqrt(w)[:, None], rcond=None)[0].T
            # Nearest scaled rotation: two rows of equal length at right angles.
            u, e, vt = np.linalg.svd(A, full_matrices=False)
            cams.append((u @ vt, e.mean(), qm - e.mean() * (u @ vt) @ pm))
        # Shape: weighted least squares over all pictures, in units of the scan.
        n = len(names)
        H, g = np.kron(L * .25 + np.eye(n) * .02, np.diag([1., 1., 1.6])) * stiffness, np.zeros(n * 3)
        for o, (R, c, t) in zip(obs, cams):
            for i, s, x, y, w in o:
                i = int(i)
                J = R @ np.diag([s, 1, 1])
                res = (np.array([x, y]) - t) / c - J @ S[i]
                a = slice(i * 3, i * 3 + 3)
                H[a, a] += w * J.T @ J
                g[a] += w * J.T @ res
        for i, k in enumerate(names):
            if k not in PAIRED:
                H[i * 3, i * 3] += 1e4
        D = np.linalg.solve(H, g).reshape(n, 3)
        # Size and place are the scan's own.
        B = S + D
        c = 1 / np.sqrt(((B[:, 1:] - B[:, 1:].mean(0)) ** 2).sum() / ((S[:, 1:] - S[:, 1:].mean(0)) ** 2).sum())
        D = (B - B.mean(0) * [0, 1, 1]) * c + S.mean(0) * [0, 1, 1] - S
    err = []
    for o, (R, c, t) in zip(obs, cams):
        i, s = o[:, 0].astype(int), o[:, 1]
        q = (S + D)[i] * np.c_[s, np.ones(len(i)), np.ones(len(i))] @ R.T * c + t
        err.append(np.hypot(*(q - o[:, 2:4]).T) / c)
    return dict(zip(names, D)), cams, err


def warp(p, marks, offsets, reach=1.):
    """Spread the landmark offsets over a point cloud: a biharmonic field held still far from the face."""
    keys = [k for k in offsets if k != 'hairline']
    c, d = [], []
    for k in keys:
        for s in ((-1, 1) if k in PAIRED else (0,)):
            c.append(marks[k] * [s, 1, 1] + [MID, 0, 0])
            d.append(offsets[k] * [s if s else 1, 1, 1] * [abs(s), 1, 1])
    # The back of the skull and the root of the neck stay the scan's.
    for x, y, z in ((0, 3.9, .1), (0, 3.2, 1.7), (1.2, 3.1, .4), (0, 2.6, -1.8), (1.1, 2.2, -1.1), (0, .6, -1.35), (1., .4, -.8), (1.05, -.9, -.2), (0, -1.0, 1.0), (.8, -.9, .8), (0, -1.2, -1.3), (1.9, -1.8, -.4), (0, -2.2, .2)):
        for s in ((-1, 1) if x else (0,)):
            c.append([MID + s * x, y, z])
            d.append([0, 0, 0])
    c, d = np.array(c, float), np.array(d, float)
    K = np.linalg.norm(c[:, None] - c[None], axis=2)
    n = len(c)
    P = np.c_[np.ones(n), c]
    A = np.block([[-K + np.eye(n) * -.02, P], [P.T, np.zeros((4, 4))]])
    w = np.linalg.solve(A, np.vstack([d, np.zeros((4, 3))]))
    out = np.empty_like(p)
    for a in range(0, len(p), 20000):
        q = p[a:a + 20000]
        out[a:a + 20000] = q + (-np.linalg.norm(q[:, None] - c[None], axis=2) @ w[:n] + np.c_[np.ones(len(q)), q] @ w[n:]) * reach
    return out
