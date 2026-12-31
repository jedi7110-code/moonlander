"""Milo's bedding by Blender's cloth: the sheet, the wool blanket tucked in and folded down, the pillow with the hollow of a head,
and the curtain drawn back to the foot and held there by a strap.

  Blender -b --factory-startup --python studies/bunk-recess/build/bedding.py -- NAME     (sheet, blanket, pillow or curtain; about a minute each,
  best side by side. Writes bedding-NAME.npz beside this file)

Metres, in the berth's own directions: x from its middle, y up from the deck, z the cabin's. The head end is at -x.
"""
import math
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../rear-rooms/build'))
from drape import add, fabric, fresh, solid

TOP = .566                                               # the mattress
X, Z0, Z1 = 1.110, -1.668, -2.636                        # half its length, its front and rear edge
PILLOW = (-.855, -2.150, .430, .680)                     # where its middle lies, its size along x and along z
PUFF = float(os.environ.get('PUFF', 12))                  # how hard the pillow is stuffed
RAIL = dict(y=1.708, z=-1.712)                           # the top of the curtain
TIE = dict(x0=1.030, x1=1.118, y=1.010, deep=.030)       # the bundle the strap holds, by the wall at the foot
KEPT = os.path.join(HERE, 'bedding-{}.npz')


def grid(nu, nv, place):
    P = np.array([place(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)], float)
    F = [(i * (nv + 1) + j, i * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j + 1, (i + 1) * (nv + 1) + j) for i in range(nu) for j in range(nv)]
    return P, F


def mattress(top=TOP):
    """What the cloth lies on: a block with soft edges."""
    zm, w, r = (Z0 + Z1) / 2, (Z0 - Z1) / 2, .045
    rows = [(0., -.20), (0., -r)] + [(r - r * math.cos(a), -r + r * math.sin(a)) for a in np.linspace(.3, math.pi / 2, 5)]
    P, F, n = [], [], 28
    for d, h in rows:
        for k in range(n):
            a = k * math.tau / n
            c, s = math.cos(a), math.sin(a)
            q = max(abs(c) / (X - d), abs(s) / (w - d))
            P.append((c / q, top + h, zm + s / q))
    for i in range(len(rows) - 1):
        F += [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for k in range(n)]
    F.append(tuple(range((len(rows) - 1) * n, len(rows) * n)))
    return P, [f[::-1] for f in F]


def beside():
    """The padded sill in front of the mattress and the wall behind it: cloth goes down between them, not through."""
    zs, r = [(-1.616 + .049 * math.cos(a), .5635 + .0275 * math.sin(a)) for a in np.linspace(0, math.pi, 9)], 1.3
    line = [(-1.567, .30), *zs, (-1.665, .30)]
    P = [(s * r, y, z) for s in (-1, 1) for z, y in line]
    n = len(line)
    solid(add('sill', P, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]), .002, 10)
    solid(add('wall', [(-r, .3, -2.642), (r, .3, -2.642), (r, 1., -2.642), (-r, 1., -2.642)], [(0, 1, 2, 3)]), .002, 10)


def poses(ob, keys):
    """Shape keys [(frame, points)] one after the other: the pinned points follow them."""
    ob.shape_key_add(name='rest', from_mix=False)
    made = []
    for frame, p in keys:
        k = ob.shape_key_add(name=f'at {frame}', from_mix=False)
        k.data.foreach_set('co', np.asarray(p, np.float32).ravel())
        made.append((frame, k))
    for i, (frame, k) in enumerate(made):
        around = ([(made[i - 1][0], 0.)] if i else [(1, 0.)]) + [(frame, 1.)] + ([(made[i + 1][0], 0.)] if i + 1 < len(made) else [])
        for f, v in around:
            k.value = v
            k.keyframe_insert('value', frame=f)


def play(scene, ob, frames, start=1):
    import bpy
    for f in range(start, frames + 1):
        scene.frame_set(f)
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(float)


def calm(p, F, rounds=2, hold=.5):
    n = len(p)
    e = np.unique(np.sort(np.array([(f[k], f[(k + 1) % len(f)]) for f in F for k in range(len(f))]), 1), axis=0)
    for _ in range(rounds):
        total, count = np.zeros_like(p), np.zeros(n)
        for a, b in ((0, 1), (1, 0)):
            np.add.at(total, e[:, a], p[e[:, b]])
            np.add.at(count, e[:, a], 1)
        inner = count >= 4
        p = np.where(inner[:, None], p * hold + total / count[:, None] * (1 - hold), p)
    return p


def sheet(frames=60):
    """Drawn over the mattress and tucked in: a little too long, so that it lies in creases where he turns over."""
    nu, nv = 78, 40
    zm, w = (Z0 + Z1) / 2, Z0 - Z1
    P, F = grid(nu, nv, lambda u, v: (-1.150 + u * 2.30, TOP + .020 + .004 * math.sin(u * 46 + v * 5) * math.sin(v * 17 + u * 9), zm + (.5 - v) * (w + .20)))
    scene = fresh(frames)
    solid(add('mattress', *mattress()), .002, 25)
    beside()
    ob = add('sheet', P, F)
    rim = [i * (nv + 1) + j for i in range(nu + 1) for j in range(nv + 1) if j in (0, nv) or i in (0, nu)]
    tucked = P.copy()
    for i in rim:
        x, y, z = P[i]
        u, v = i // (nv + 1), i % (nv + 1)
        if v in (0, nv):
            tucked[i] = (x * .985, TOP - .075, zm + math.copysign(w / 2 + .006, z - zm))
        else:
            tucked[i] = (math.copysign(1.118, x), TOP - .075, zm + (z - zm) * .93)
    poses(ob, [(18, tucked)])
    fabric(ob, dict(mass=.16, stretch=22, bend=.6), frames, rim)
    ob.modifiers['cloth'].settings.shrink_min = -.045
    return dict(points=calm(play(scene, ob, frames), F, 2, .6), size=(nu, nv))


# The wool blanket: 1.80 m along the bed, 1.42 m across it.
WOOL = dict(x0=-.620, x1=1.175, wide=1.420)
FOLD = ((.200, Z0), (-.150, Z1))                          # the line it is folded back over: at the front of the bed and at the wall
# Its threads: one runs along that fold, two along the edges of the mattress, others along the stripes.
STRAIGHT = (.550, .590, .630, .675, .720, .755, .790, .815, .840, .880, .920, .960, 1.000, 1.040, 1.075, 1.105, 1.140, 1.175)
STRIPES = ((.720, .790), (.815, .840))
CLEAR = -2.405                                           # thrown back it lies behind this, clear of where he lies
OPENING, COVERING = (30, 108), (122, 214)                # the frames of the two ways it goes
MILO = -.100                                             # where his hips lie along the bed (lying.npy is measured from them)
LUCY = (.230, -2.160, .848)                              # where she lies rolled up on him: along the bed, across it, how high
LYING = (-1.1, -2.72, .0125)                             # the corner of that picture and the size of its cells


def lying():
    """Milo as he lies there, seen from above: heights over the bed on a grid, written by lying.mjs."""
    x, z, cell = LYING
    return np.load(os.path.join(HERE, 'lying.npy')).astype(float), x + MILO, z, cell


def threads():
    """Where the points of the flat blanket lie: along the bed (by i and j) and across it (by j, from the front)."""
    zm, w = (Z0 + Z1) / 2, Z0 - Z1
    out = (WOOL['wide'] - w) / 2
    half = np.r_[np.linspace(0, w / 2 - .022, 15), w / 2, w / 2 + out * .30, w / 2 + out * .65, w / 2 + out]
    Z = zm + np.r_[half[::-1], -half[1:]]
    (xa, za), (xb, zb) = FOLD
    fold = xa + (Z - za) / (zb - za) * (xb - xa)
    head, mid = np.linspace(0, 1, 17)[:-1], np.linspace(0, 1, 13)[:-1]
    X = np.array([*[WOOL['x0'] * (1 - t) + fold * t for t in head], *[fold * (1 - t) + STRAIGHT[0] * t for t in mid], *[np.full(len(Z), x) for x in STRAIGHT]])
    return X, Z


def sheet_height():
    """How high the sheet lies, for what comes to lie on it."""
    k = np.load(KEPT.format('sheet'))
    p, cell = k['points'].astype(float), .03
    n, m = int(2.4 / cell), int(1.1 / cell)
    top = np.full((n + 1, m + 1), TOP)
    for x, y, z in p:
        i, j = int((x + 1.2) / cell), int((z + 2.70) / cell)
        for a in (i, i + 1):
            for b in (j, j + 1):
                if 0 <= a <= n and 0 <= b <= m:
                    top[a, b] = max(top[a, b], y)
    return lambda x, z: top[min(n, max(0, round((x + 1.2) / cell))), min(m, max(0, round((z + 2.70) / cell)))]


def blanket(frames=218):
    """One piece of cloth through three states: made up, its corner folded back; thrown open against the wall; drawn over him to the waist.
    Its rim is led by the hand, all the rest falls as it will. Keeps a row of moments on both ways."""
    import bpy
    x0, x1, wide = (WOOL[k] for k in ('x0', 'x1', 'wide'))
    X, Z = threads()
    nu, nv = X.shape[0] - 1, X.shape[1] - 1
    zm, w = (Z0 + Z1) / 2, Z0 - Z1
    P, F = grid(nu, nv, lambda u, v: (0, 0, 0))
    for i in range(nu + 1):
        for j in range(nv + 1):
            P[i * (nv + 1) + j] = (X[i, j], TOP + .050 + .004 * math.sin(X[i, j] * 13 + Z[j] * 6) * math.sin(Z[j] * 11 + X[i, j] * 3), Z[j])
    linen = sheet_height()
    at = lambda i, j: i * (nv + 1) + j
    rim = {k: 1. for k in [*[at(i, 0) for i in range(nu)], *[at(0, j) for j in range(nv)], *[at(i, nv) for i in range(nu)], *[at(nu, j) for j in range(nv + 1)]]}
    top, hx, hz, cell = lying()
    height = lambda x, z: float(top[min(top.shape[0] - 1, max(0, round((x - hx) / cell))), min(top.shape[1] - 1, max(0, round((z - hz) / cell)))])

    def tucked(x, z):
        """Down between the mattress and what is beside it."""
        over = abs(z - zm) - w / 2
        return (x, TOP - over, zm + math.copysign(w / 2 + .010, z - zm)) if over > 0 else (x, linen(x, z) + .012, z)

    def foot(z, made_up=False):
        return (1.118, TOP - (.085 if made_up else .020), zm + (z - zm) * .66)

    # 1. Made up. The end at his head lies folded back over a slanting line, further back at the front, where he sits down.
    a, c = (np.array(q) for q in FOLD)
    d = (c - a) / np.linalg.norm(c - a)

    def made(x, z):
        q = np.array([x, z]) - a
        off = q - d * (q @ d)
        if off[0] < -1e-6:                               # on the head's side of the line
            m = a + d * (q @ d) - off
            return (m[0], linen(m[0], m[1]) + .034, min(Z0 - .018, max(Z1 + .02, m[1])))
        t = tucked(min(x, X_FOOT), z)
        deep = min(1., max(0., off[0] / .10))            # drawn out of the crevice little by little towards the fold
        return (t[0], t[1] * deep + (linen(x, Z0 - .02) + .020) * (1 - deep), t[2] * deep + min(Z0 - .012, max(Z1 + .012, t[2])) * (1 - deep))

    # 2. Thrown open: all of it behind CLEAR.
    def opened(x, z):
        u, v = (x - x0) / (x1 - x0), (zm + wide / 2 - z) / wide
        px = -.045 + u * 1.163
        if v > .999 and u > .30:
            return tucked(px, z)
        return (px, TOP + .030 + (1 - v) * (.105 + .020 * math.sin(u * 21)), Z1 + .018 + (1 - v) * (CLEAR - Z1 - .045) + .010 * math.sin(u * 15 + 1))

    # 3. Over him to the waist: along a line stretched over him at that place, as far as the cloth reaches.
    def section(px):
        zs = np.arange(Z1 + .004, Z0 - .02, .012)
        ys = np.array([max(linen(px, z) + .010, height(px, z) + .014) for z in zs])
        hull = []
        for q in zip(zs, ys):
            while len(hull) > 1 and (hull[-1][1] - hull[-2][1]) * (q[0] - hull[-1][0]) <= (q[1] - hull[-1][1]) * (hull[-1][0] - hull[-2][0]):
                hull.pop()
            hull.append(q)
        hull = np.array(hull)
        ys = .55 * np.interp(zs, hull[:, 0], hull[:, 1]) + .45 * ys
        ys = np.maximum(ys, [height(px, z) + .012 for z in zs])
        return zs, ys, np.r_[0, np.cumsum(np.hypot(np.diff(zs), np.diff(ys)))]

    def covered(x, z):
        u, v = (x - x0) / (x1 - x0), (zm + wide / 2 - z) / wide
        px = -.225 + u * 1.335
        if v > .999 and u > .25:
            return tucked(px, z)
        zs, ys, run = section(px)
        s = (1 - v) * wide * .975 - (wide - w) / 2 * min(1., u / .25)
        if s >= run[-1]:
            return (px, linen(px, zs[-1]) + .012, zs[-1])
        s = max(0., s)
        return (px, float(np.interp(s, run, ys)), float(np.interp(s, run, zs)))

    X_FOOT = 1.110
    rest, keys = P.copy(), []
    states = {}
    for name, f in (('made', made), ('opened', opened), ('covered', covered)):
        q = P.copy()
        for k in rim:
            i, j = divmod(k, nv + 1)
            q[k] = foot(Z[j], name == 'made') if i == nu else f(X[i, j], Z[j])
            if i > nu - 4 and i < nu:                    # the corners at the foot stay where they are tucked in
                t = (i - (nu - 4)) / 4
                q[k] = q[k] * (1 - t) + np.array(foot(Z[j], name == 'made')) * t
        states[name] = q

    def way(a, c, t, high, late):
        """The rim from one state to the next, lifted on its way; each point sets off a little after the one the hand has."""
        p = a.copy()
        for k in rim:
            i, j = divmod(k, nv + 1)
            wait = late(i, j)
            s = min(1., max(0., (t * (1 + .45) - wait * .45)))
            s = s * s * (3 - 2 * s)
            lift = high * math.sin(math.pi * s) * min(1., np.linalg.norm(c[k] - a[k]) / .35)
            p[k] = a[k] * (1 - s) + c[k] * s + (0, lift, 0)
        return p
    # Folding it back first of all.
    for f, t in ((8, .0), (13, .35), (18, .75), (22, 1.)):
        p = states['made'].copy()
        for k in rim:
            i, j = divmod(k, nv + 1)
            q0 = np.array(tucked(min(X[i, j], X_FOOT), Z[j])) if i < nu else states['made'][k]
            p[k] = q0 * (1 - t) + states['made'][k] * t + (0, .26 * math.sin(math.pi * t) * (np.linalg.norm(states['made'][k] - q0) > .1), 0)
        keys.append((f, p))
    keys.append((OPENING[0], states['made']))
    near = lambda i, j: abs(X[i, j] - .25) / 1.0
    for n in range(1, 11):
        keys.append((OPENING[0] + round(n * 5.2), way(states['made'], states['opened'], n / 10, .30, near)))
    keys.append((COVERING[0], states['opened']))
    along_ = lambda i, j: (X[i, j] - x0) / (x1 - x0)
    for n in range(1, 13):
        keys.append((COVERING[0] + round(n * 4.8), way(states['opened'], states['covered'], n / 12, .42, along_)))
    scene = fresh(frames)
    solid(add('mattress', *mattress(TOP - .004)), .003, 30)
    k = np.load(KEPT.format('sheet'))                    # it lies on the creases of the sheet as they are
    m, n = (int(v) for v in k['size'])
    solid(add('sheet', k['points'].astype(float), [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(m) for j in range(n)]), .0045, 30)
    solid(add('sill', [(-1.3, .2, -1.650), (1.3, .2, -1.650), (1.3, .588, -1.650), (-1.3, .588, -1.650)], [(0, 1, 2, 3)]), .002, 10)
    solid(add('wall', [(-1.3, .2, -2.642), (1.3, .2, -2.642), (1.3, 1.1, -2.642), (-1.3, 1.1, -2.642)], [(0, 1, 2, 3)]), .004, 10)
    # Something to push it back with, only for the count: a plate that comes from the front and lifts away again.
    plate = add('plate', [(-.60, .575, 0), (1.03, .575, 0), (1.03, 1.45, 0), (-.60, 1.45, 0)], [(0, 1, 2, 3)])
    solid(plate, .004, 1)
    for f, (y, z) in ((1, (3., -1.5)), (OPENING[0] + 14, (3., -1.5)), (OPENING[0] + 16, (0., -1.60)), (OPENING[0] + 60, (0., CLEAR)), (COVERING[0] - 6, (0., CLEAR)), (COVERING[0] - 1, (1.2, CLEAR)), (COVERING[0], (3., CLEAR))):
        plate.location = (0, y, z)
        plate.keyframe_insert('location', frame=f)
    # And one from the side, to keep the foot of the bed clear for his boots.
    side = add('side plate', [(0, .575, CLEAR + .01), (0, .575, -1.60), (0, 1.45, -1.60), (0, 1.45, CLEAR + .01)], [(0, 1, 2, 3)])
    solid(side, .004, 1)
    for f, (x, y) in ((1, (.45, 3.)), (OPENING[0] + 40, (.45, 3.)), (OPENING[0] + 42, (.50, 0.)), (OPENING[0] + 72, (.915, 0.)), (COVERING[0] - 6, (.915, 0.)), (COVERING[0] - 1, (.915, 1.2)), (COVERING[0], (.915, 3.))):
        side.location = (x, y, 0)
        side.keyframe_insert('location', frame=f)
    # Milo himself, brought up through the bed while the blanket is out of the way.
    n, m = top.shape
    B = [(hx + i * cell, (top[i, j] if top[i, j] > .5 else .30), hz + j * cell) for i in range(0, n, 2) for j in range(0, m, 2)]
    ni, mj = len(range(0, n, 2)), len(range(0, m, 2))
    body = add('Milo', B, [(i * mj + j, i * mj + j + 1, (i + 1) * mj + j + 1, (i + 1) * mj + j) for i in range(ni - 1) for j in range(mj - 1)])
    solid(body, .005, 12)
    for f, y in ((1, -1.), (COVERING[0] + 26, -1.), (COVERING[0] + 28, -.36), (COVERING[0] + 52, 0.)):
        body.location = (0, y, 0)
        body.keyframe_insert('location', frame=f)
    # Lucy's weight, where she lies rolled up on him (CAT_BERTH in src/obs/layout.js).
    n_ = 20
    weight = add('Lucy', [(LUCY[0] + .165 * math.cos(q * math.tau / n_), y, LUCY[1] + .165 * math.sin(q * math.tau / n_)) for y in (0., .12) for q in range(n_)], [tuple(range(n_)), *[(q, (q + 1) % n_, n_ + (q + 1) % n_, n_ + q) for q in range(n_)]])
    solid(weight, .003, 20)
    for f, y in ((1, 3.), (COVERING[0] + 60, 3.), (COVERING[0] + 62, 1.05), (COVERING[0] + 80, LUCY[2])):
        weight.location = (0, y, 0)
        weight.keyframe_insert('location', frame=f)
    for ob in (plate, side, body, weight):
        for curve in ob.animation_data.action.fcurves:
            for q in curve.keyframe_points:
                q.interpolation = 'LINEAR'
    ob = add('blanket', P, F)
    poses(ob, keys)
    for curve in ob.data.shape_keys.animation_data.action.fcurves:
        for q in curve.keyframe_points:
            q.interpolation = 'LINEAR'
    fabric(ob, dict(mass=.40, stretch=24, bend=1.3), frames, [])
    g = ob.vertex_groups['pin'] if 'pin' in ob.vertex_groups else ob.vertex_groups.new(name='pin')
    for k, weight in rim.items():
        g.add([k], weight, 'REPLACE')
    s = ob.modifiers['cloth'].settings
    s.vertex_group_mass, s.shrink_min, s.quality, s.air_damping = 'pin', -.012, 7, 3.
    ob.modifiers['cloth'].collision_settings.self_distance_min = .004
    wanted = [OPENING[0] - 1, *[round(f) for f in np.linspace(OPENING[0] + 5, OPENING[1], 11)], *[round(f) for f in np.linspace(COVERING[0] + 3, frames, 14)]]
    kept = []
    for f in range(1, frames + 1):
        scene.frame_set(f)
        if f in wanted:
            me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            q = np.empty(len(me.vertices) * 3, np.float32)
            me.vertices.foreach_get('co', q)
            q = calm(q.reshape(-1, 3).astype(float), F, 1, .6)
            on = (q[:, 2] < Z0 - .015) & (q[:, 2] > Z1 + .015) & (q[:, 0] < 1.085) & (q[:, 1] > TOP - .02)
            under = np.array([linen(x, z) for x, _, z in q])
            q[:, 1] = np.where(on, np.maximum(q[:, 1], under + .0055), q[:, 1])
            if f > COVERING[0]:                          # never into him, also while it is still on its way over him
                over = np.array([max(height(x + a, z + b) for a in (-.022, 0, .022) for b in (-.022, 0, .022)) for x, _, z in q])
                q[:, 1] = np.where(over > .5, np.maximum(q[:, 1], over + .013), q[:, 1])
            kept.append(q)
    marks = [min(1., (f - OPENING[0] + 1) / (OPENING[1] - OPENING[0] + 1)) if f <= OPENING[1] else 1 + (f - COVERING[0]) / (frames - COVERING[0]) for f in wanted]
    return dict(points=np.array(kept), size=(nu, nv), marks=np.array(marks), flat=np.stack([X, np.broadcast_to(Z, X.shape)], -1).reshape(-1, 2))


def pillow(frames=70):
    """Two layers sewn together and blown up, then a head laid in it for a while."""
    import bpy
    n, m = 28, 42
    cx, cz, a, c = PILLOW
    puffed = lambda u, v: .030 * (16 * u * (1 - u) * v * (1 - v)) ** .35
    P, F = grid(n, m, lambda u, v: ((u - .5) * a * 1.10, 0., (.5 - v) * c * 1.08))
    U = [i / n for i in range(n + 1) for _ in range(m + 1)]
    V = [j / m for _ in range(n + 1) for j in range(m + 1)]
    h = np.array([puffed(u, v) for u, v in zip(U, V)])
    rim = np.array([u in (0, 1) or v in (0, 1) for u, v in zip(U, V)])
    lower = np.where(rim, np.arange(len(P)), 0)
    inner = np.where(~rim)[0]
    lower[inner] = len(P) + np.arange(len(inner))
    up, dn = P.copy(), P[inner].copy()
    up[:, 1] += h
    dn[:, 1] -= h[inner]
    Q = np.r_[up, dn] + [cx, TOP + .062, cz]
    faces = [f[::-1] for f in F] + [tuple(int(lower[i]) for i in f) for f in F]     # all facing out: the air inside pushes that way
    scene = fresh(frames)
    solid(add('mattress', *mattress(TOP + .004)), .003, 40)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1)
    head = bpy.context.object
    head.scale = (.112, .098, .082)
    solid(head, .003, 10)
    for frame, y in ((1, .98), (26, .98), (44, TOP + .128), (56, TOP + .128), (66, 1.02)):
        head.location = (-.850, y, -2.140)
        head.keyframe_insert('location', frame=frame)
    ob = add('pillow', Q, faces)
    fabric(ob, dict(mass=.20, stretch=20, bend=.9), frames)
    s = ob.modifiers['cloth'].settings
    s.use_pressure, s.uniform_pressure_force, s.air_damping = True, PUFF, 4
    ob.modifiers['cloth'].collision_settings.use_self_collision = False
    return dict(points=play(scene, ob, frames), faces=np.array(faces), size=(n, m), rim=rim)


def curtain(frames=120):
    """Gathered on its rail over half a metre, then taken in by the strap: every fold runs slantwise to it, hangs a little slack
    on the way and opens again below. How far down each fold is held follows from its own way from the rail to the strap."""
    nu, nv, folds = 84, 66, 8
    wide, long_ = 1.28, 1.135
    left, right = .640, 1.128
    rng = np.random.default_rng(12)
    # Folds of unequal width, a little deeper towards the open edge.
    share = rng.uniform(.72, 1.30, folds)
    at_ = np.r_[0, np.cumsum(share) / share.sum()]
    phase = lambda u: float(np.interp(u, at_, np.arange(folds + 1))) * math.tau
    step = np.linspace(0, 1, nu + 1)
    ripple = np.array([math.sin(phase(u)) + .22 * math.sin(2 * phase(u) + .7) for u in step])
    along_ = left + (right - left) * step

    def stretch(a):                                      # how deep the folds have to be for this much cloth
        return np.hypot(np.diff(along_), np.diff(ripple * a)).sum() - wide
    lo, hi = .005, .12
    for _ in range(40):
        lo, hi = ((lo + hi) / 2, hi) if stretch((lo + hi) / 2) < 0 else (lo, (lo + hi) / 2)
    deep = ripple * lo
    run = np.r_[0, np.cumsum(np.hypot(np.diff(along_), np.diff(deep)))]
    P, F = grid(nu, nv, lambda u, v: (0, 0, 0))
    k = lambda i, j: i * (nv + 1) + j
    for i in range(nu + 1):
        for j in range(nv + 1):
            v = j / nv
            P[k(i, j)] = (along_[i] + .004 * math.sin(5 * v + i * .3) * v, RAIL['y'] - v * long_, RAIL['z'] + deep[i] * (1 - .10 * v))
    rest = np.array([(run[i], -j / nv * long_, 0.) for i in range(nu + 1) for j in range(nv + 1)])
    # Where the strap takes each thread, and how far down the thread that is.
    tx = TIE['x0'] + (TIE['x1'] - TIE['x0']) * step
    tz = RAIL['z'] + TIE['deep'] * np.clip(ripple, -1, 1)
    ty = TIE['y'] + .030 * (step - .5)
    slack = 1.022 + .022 * np.array([math.sin(phase(u) * .5 + 1) ** 2 for u in step]) + .012 * (1 - step)
    way = np.sqrt((tx - along_) ** 2 + (RAIL['y'] - ty) ** 2 + (tz - RAIL['z'] - deep) ** 2) * slack
    row = np.clip(np.round(way / long_ * nv).astype(int), 1, nv - 1)
    held, strap = [k(i, 0) for i in range(nu + 1)], []
    keys = []
    for frame, t in ((12, .12), (24, .42), (36, .76), (46, 1.)):
        p = P.copy()
        for i in range(nu + 1):
            for d in (-1, 0, 1):
                q = k(i, min(nv, row[i] + d))
                goal = np.array([tx[i], ty[i] - d * long_ / nv, tz[i]])
                p[q] = P[q] * (1 - t) + goal * t
        keys.append((frame, p))
    strap = [k(i, min(nv, row[i] + d)) for i in range(nu + 1) for d in (-1, 0, 1)]
    scene = fresh(frames)
    solid(add('mattress', *mattress(TOP + .030)), .003, 30)
    end = add('end wall', [(1.150, .3, -1.60), (1.150, 1.8, -1.60), (1.150, 1.8, -2.2), (1.150, .3, -2.2)], [(0, 1, 2, 3)])
    solid(end, .002, 5)
    solid(add('frame', [(.4, .3, -1.668), (1.3, .3, -1.668), (1.3, 1.8, -1.668), (.4, 1.8, -1.668)], [(0, 1, 2, 3)]), .002, 5)
    ob = add('curtain', P, F)
    poses(ob, keys)
    cut = ob.shape_key_add(name='cut', from_mix=False)
    cut.data.foreach_set('co', rest.astype(np.float32).ravel())
    fabric(ob, dict(mass=.30, stretch=24, bend=.9), frames, held + strap)
    s = ob.modifiers['cloth'].settings
    s.rest_shape_key, s.air_damping, s.quality = cut, 3.5, 9
    p = play(scene, ob, frames)
    return dict(points=calm(p, F, 2, .6), size=(nu, nv), row=row)


if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for name in names or ['sheet', 'blanket', 'pillow', 'curtain']:
        t = time.time()
        made = globals()[name]()
        p = made['points']
        np.savez_compressed(KEPT.format(os.environ.get('AS', name)), **{k: np.asarray(v, np.float32) if k in ('points', 'flat') else np.asarray(v) for k, v in made.items()})
        p = p.reshape(-1, 3)
        print(name, len(p), 'points', round(time.time() - t, 1), 's  box', p.min(0).round(3).tolist(), p.max(0).round(3).tolist(), flush=True)
