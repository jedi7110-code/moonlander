"""The creature's head: Curtis's own face scan, pulled apart.

The visitor in the cabin wears the CC BY 3.0 "Infinite" head scan by Lee
Perry-Smith (see public/assets/obs/head/ATTRIBUTION.txt). Bending that same
face keeps him recognisable in what he becomes.
"""
import json
import os
import struct
import numpy as np
import openvdb
from sculpt import V, ball, strand, smoothstep, curve, lerp

SCAN = os.path.join(os.path.dirname(__file__), '../../public/assets/obs/head/LeePerrySmith.glb')
SCALE, MID, PIVOT, GAPE = .093, -.11, (.95, .15), np.radians(25)
CENTRE, PLACE, PITCH = V(MID, 1.4, .2), V(.0, 1.60, .90), np.radians(9)
# Opening of the mouth past the lips, torn further on the injured side.
MOUTH = {-1: 1.02, 1: .74}
EYES = {-1: V(-.76, 1.70, 1.55), 1: V(.50, 1.67, 1.57)}
EYE_RADIUS = {-1: .335, 1: .285}


def load():
    b = open(SCAN, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, data = json.loads(b[20:20 + n]), b[28 + n:]

    def read(i, kind, width):
        a = j['accessors'][i]
        o = j['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(data, kind, a['count'] * width, o).reshape(-1, width)
    prim = j['meshes'][0]['primitives'][0]
    p, f = read(prim['attributes']['POSITION'], '<f4', 3), read(prim['indices'], '<u2', 1).reshape(-1, 3).astype(int)
    # Weld the texture seams, drop the shoulders and cap the neck.
    _, first, inv = np.unique(np.round(p, 4), axis=0, return_index=True, return_inverse=True)
    p, f = p[first].astype(np.float64), inv.reshape(-1)[f]
    f = f[(p[f][:, :, 1] > -1.35).all(1)]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    known = set(map(tuple, e.tolist()))
    rim = [(a, b) for a, b in e.tolist() if (b, a) not in known]
    p = np.vstack([p, p[[a for a, _ in rim]].mean(0)])
    f = np.vstack([f, [(b, a, len(p) - 1) for a, b in rim]])
    return p, f


def subdivide(p, f):
    e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1)
    u, inv = np.unique(e, axis=0, return_inverse=True)
    m, n = inv.reshape(3, -1) + len(p), len(f)
    mid = p[u].mean(1)
    # Relax the old vertices slightly so facets do not survive the sculpt.
    return np.vstack([p, mid]), np.vstack([np.stack(t, 1) for t in ((f[:, 0], m[0], m[2]), (f[:, 1], m[1], m[0]), (f[:, 2], m[2], m[1]), (m[0], m[1], m[2]))])


def relax(p, f, passes, amount=.5):
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    count = np.bincount(np.r_[e[:, 0], e[:, 1]], minlength=len(p))[:, None]
    for _ in range(passes):
        s = np.zeros_like(p)
        for ax in range(3):
            s[:, ax] = np.bincount(np.r_[e[:, 0], e[:, 1]], np.r_[p[e[:, 1], ax], p[e[:, 0], ax]], len(p))
        p = p + (s / np.maximum(count, 1) - p) * amount
    return p


def drop(p, w):
    """Swing points round the jaw hinge by the weight w."""
    a = GAPE * w
    y, z = p[:, 1] - PIVOT[0], p[:, 2] - PIVOT[1]
    q = p.copy()
    q[:, 1] = PIVOT[0] + y * np.cos(a) - z * np.sin(a)
    q[:, 2] = PIVOT[1] + y * np.sin(a) + z * np.cos(a)
    return q


def warp(p):
    p = p.copy()
    u, y, z = p[:, 0] - MID, p[:, 1].copy(), p[:, 2].copy()
    side = np.where(u < 0, -1, 1)
    # A low, long skull: the forehead slopes back into the hump.
    up = smoothstep(1.9, 4., y)
    p[:, 1] -= up * (y - 1.9) * .30
    p[:, 2] -= up * .55 * smoothstep(-.5, 2.2, z)
    # Swollen brow, cheekbones and jaw corners; sunk temples and cheeks.
    g = lambda cx, cy, cz, r: np.exp(-((np.abs(u) - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / r ** 2)
    p[:, 2] += .30 * g(.62, 2.14, 2.0, .42) + .16 * g(0, 2.05, 2.2, .35)
    p[:, 0] += side * (.22 * g(1.25, 1.15, 1.45, .50) + .38 * g(1.35, -.05, .5, .75) - .16 * g(1.55, 2.0, 1.1, .5) - .20 * g(1.0, .55, 1.65, .38))
    p[:, 1] += -.10 * g(1.2, 1.2, 1.5, .5)
    # The nose collapses towards the skull.
    nose = np.exp(-(u / .36) ** 2 - ((y - 1.12) / .42) ** 2) * smoothstep(2.0, 2.45, z)
    p[:, 2] -= .30 * nose
    p[:, 0] += u * .45 * nose
    # Chin and lower jaw grow forward.
    chin = smoothstep(.42, -.35, y) * smoothstep(.6, 1.8, z)
    p[:, 2] += .34 * chin
    p[:, 1] -= .10 * chin
    # Part the lips; the cheeks stretch beyond the torn corners.
    lip = .45 - np.minimum(np.abs(u), .8) ** 2 * .20
    width = np.where(u < 0, MOUTH[-1], MOUTH[1])
    band = .035 + .75 * smoothstep(width - .12, width + .55, np.abs(u))
    w = smoothstep(lip + band, lip - band, y) * smoothstep(-.7, .5, z)
    neck = smoothstep(-1.7, -.7, y)
    p = drop(p, w * lerp(1, neck, smoothstep(1.2, .2, z)))
    # Tuck the scan's neck up inside the creature's own throat.
    tuck = smoothstep(-.55, -1.25, y)
    p[:, 0] = MID + (p[:, 0] - MID) * (1 - .45 * tuck)
    p[:, 2] = lerp(p[:, 2], -.35 + p[:, 2] * .35, tuck)
    p[:, 1] += .35 * tuck
    # The injured side is a size larger and has slipped.
    bad = smoothstep(.25, -1.5, u)
    p[:, 0] -= .16 * bad
    p[:, 1] -= .12 * bad * smoothstep(-.5, 1.2, z)
    p[:, 2] += .06 * bad * smoothstep(.5, 1.5, z)
    return p


def place(p):
    q = (np.asarray(p, np.float64) - CENTRE) * SCALE
    c, s = np.cos(PITCH), np.sin(PITCH)
    return np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1) + PLACE


def at(*p):
    return place(np.array([p], np.float64))[0].astype(np.float32)


def jaw(*p):
    return place(drop(np.array([p], np.float64) + [0, -.10, .34], np.ones(1)))[0].astype(np.float32)


def skull(F):
    p, f = load()
    p, f = subdivide(relax(p, f, 1, .4), f)
    p = place(relax(warp(p), f, 2, .4))
    v = F.voxel
    g = openvdb.FloatGrid.createLevelSetFromPolygons(
        points=((p - F.lo) / v).astype(np.float32), triangles=f[:, ::-1].astype(np.uint32), halfWidth=9)
    d = np.full(F.shape, 9, np.float32)
    g.copyToArray(d)
    if (d < 0).mean() > .4:
        raise RuntimeError('head scan did not close')
    lo, hi = p.min(0).astype(np.float32), p.max(0).astype(np.float32)
    s, _ = F.box(lo - .06, hi + .06)
    a, b, k = F.d[s], d[s] * v, .035
    h = np.maximum(k - np.abs(a - b), 0) / k
    F.d[s] = np.minimum(a, b) - h * h * k * .25
    r = SCALE
    for side in (-1, 1):
        x = lambda u: MID + side * u
        # Masseter and temporalis: something has to drive that jaw.
        strand(F, [at(x(1.42), 1.25, .55), at(x(1.55), .45, .45), jaw(x(1.15), -.10, .55)], [.022, .040, .030], .022)
        strand(F, [at(x(1.30), 2.60, .2), at(x(1.52), 2.0, .55), at(x(1.45), 1.3, .60)], [.020, .034, .018], .02)
        # Brow shelf and orbital rim.
        strand(F, [at(x(1.36), 1.80, 1.15), at(x(1.00), 2.10, 1.75), at(x(.50), 2.05, 2.16), at(x(.12), 1.82, 2.26)], [.014, .026, .025, .016], .016)
        strand(F, [at(x(1.40), 1.45, .90), at(x(1.12), 1.18, 1.52), at(x(.62), 1.18, 1.92)], [.018, .020, .012], .018)
        e, er = EYES[side], EYE_RADIUS[side]
        ball(F, at(*(e + V(0, 0, .36))), (er * r * 1.02, er * r * .66, er * r * .95), .010, cut=True)
        # Tear trough.
        strand(F, [at(x(.36), 1.42, 2.02), at(x(.70), 1.28, 2.02), at(x(1.0), 1.36, 1.80)], [.004, .006, .004], .010, cut=True)
    # The mouth: a wedge between the parted jaws, deeper on the torn side.
    a = GAPE * .5
    axes = [[1, 0, 0], [0, np.cos(a + PITCH), np.sin(a + PITCH)], [0, -np.sin(a + PITCH), np.cos(a + PITCH)]]
    axes = np.array([[1, 0, 0], [0, np.cos(a - PITCH), np.sin(a - PITCH)], [0, -np.sin(a - PITCH), np.cos(a - PITCH)]])
    mid = (at(MID, .43, 1.5) + jaw(MID, .43, 1.5)) / 2
    ball(F, mid + V(-.010, 0, 0), (.091, .037, .132), .010, axes, cut=True)
    ball(F, mid + V(0, 0, -.05), (.066, .050, .094), .015, axes, cut=True)
    # Floor of the mouth and throat pouch, tied back to the chest.
    strand(F, [jaw(MID, -.50, 1.55), jaw(MID, -.62, .75), V(0, 1.47, .72), V(0, 1.40, .52)], [.018, .046, .072, .08], .035)
    # Nostrils: two slits.
    for side in (-1, 1):
        strand(F, [at(MID + side * .15, .98, 2.32), at(MID + side * .22, 1.10, 2.12)], [.0065, .008], .008, cut=True)


def mouth(F):
    """Gums, teeth and tongue, kept as separate shells with their own skins."""
    rng = np.random.default_rng(11)
    gums, teeth = [], []
    for upper in (True, False):
        pos = at if upper else jaw
        arch = lambda a, r=1.: (MID + .70 * r * np.sin(a), 1.02 + .93 * r * np.cos(a) + (.05 if upper else -.10))
        ridge = []
        for a in np.linspace(-1.45, 1.45, 15):
            x, z = arch(a)
            ridge.append(pos(x, .60 if upper else .20, z))
        gums.append((ridge, .0165))
        a = -1.42
        while a < 1.42:
            w = rng.uniform(.075, .125) * (1.15 if abs(a) > .8 else 1)
            x, z = arch(a + w, 1.0)
            long = rng.uniform(.20, .30) + .20 * np.exp(-((abs(a + w) - .62) / .20) ** 2) * rng.uniform(.6, 1.2)
            if rng.random() < .10:
                a += 2 * w
                continue
            lean = rng.normal(0, .045, 2)
            top = (.53, .27)[not upper]
            sign = -1 if upper else 1
            root = pos(x, top - sign * .10, z)
            belly = pos(x + lean[0] * .4, top + sign * long * .45, z + .035 + lean[1] * .4)
            tip = pos(x + lean[0], top + sign * long, z + lean[1] - .03)
            teeth.append((root, belly, tip, w * SCALE * .98))
            a += 2 * w + rng.uniform(0, .05)
    return gums, teeth


def lids(dense=True):
    """Four lids as thin rolled shells round the eyeballs. Each turns on its own
    bone through the centre of the eye. Returns (name, points, quads, margin, fold)."""
    rows, cols, out = (72, 120, []) if dense else (18, 26, [])
    for side in (-1, 1):
        c, r = EYES[side] + V(0, 0, .10), EYE_RADIUS[side]
        for name, open_, sweep, sign in (('up', 23 if side < 0 else 25, 74, 1), ('low', 19 if side < 0 else 17, 60, -1)):
            th = np.radians(np.linspace(-84, 84, cols))
            edge = np.radians(open_) * np.cos(th) ** .75
            # Round the section: out over the front, over the rolled margin, back inside.
            t = np.linspace(0, 1, rows)
            front = np.clip(1 - t / .62, 0, 1)                       # 1 deep in the socket .. 0 at the margin
            back = np.clip((t - .72) / .28, 0, 1)
            roll = np.clip((t - .62) / .10, 0, 1)
            phi = edge[:, None] + np.radians(sweep) * (front ** 1.1 + .8 * back) - np.radians(2.6) * np.sin(np.pi * roll)
            fold = np.exp(-((front - .30) / .05) ** 2) + .6 * np.exp(-((front - .46) / .035) ** 2) + .4 * np.exp(-((front - .15) / .025) ** 2)
            wave = 1 + .25 * np.sin(np.linspace(0, 19, cols))[:, None]
            rad = r * (1.035 + (.135 + .05 * front) * (1 - roll) - .030 * fold * wave * (1 - roll))
            q = np.stack([np.sin(th)[:, None] * np.cos(phi), sign * np.sin(phi), np.cos(th)[:, None] * np.cos(phi)], -1) * rad[..., None] + c
            i, j = np.meshgrid(np.arange(cols - 1), np.arange(rows - 1), indexing='ij')
            a = (i * rows + j).ravel()
            f = np.stack([a, a + 1, a + rows + 1, a + rows], 1)
            if sign < 0:
                f = f[:, ::-1]
            margin = np.broadcast_to(np.exp(-((t - .66) / .09) ** 2), (cols, rows))
            out.append((('R_' if side < 0 else 'L_') + name, place(q.reshape(-1, 3)).astype(np.float32), f, margin.ravel().astype(np.float32),
                        np.broadcast_to(fold * wave * (1 - roll), (cols, rows)).ravel().astype(np.float32)))
    return out
