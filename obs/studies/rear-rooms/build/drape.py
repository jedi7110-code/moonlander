"""Garments cut flat, sewn front to back and hung on a hanger by Blender's cloth: every fold comes from the cut and the weight.

  Blender -b --factory-startup --python studies/rear-rooms/build/drape.py -- WORK [names…]     (keeps WORK/hung-NAME.npz)

Metres, y up, the wearer's front towards +z. The origin is the middle of the neck, level with the tops of the shoulders.
"""
import math
import os
import sys
import time
import numpy as np

STEP = .0165                                             # how far apart the points of the cloth lie
HANGER = (.200, .050)                                    # half its width, how far its ends hang below its middle


def curve(a, b, c, n=8):
    """Points from a to c, pulled towards b (without c itself)."""
    a, b, c = (np.array(p, float) for p in (a, b, c))
    return [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c) for t in np.linspace(0, 1, n, endpoint=False)]


def mirrored(right):
    """right: [(point, kind of the edge that follows)] from the neck down to the middle of the hem."""
    pts, kinds = [p for p, _ in right], [k for _, k in right]
    left = [(-x, y) for x, y in pts[::-1] if abs(x) > 1e-9]
    back = kinds[:-1][::-1] if abs(pts[-1][0]) < 1e-9 else kinds[::-1]
    return pts + left, kinds[:len(pts)][:-1] + back if abs(pts[-1][0]) < 1e-9 else kinds + back


# neck half-width and depth at the front, the outline of one half from the neck to the middle of the hem
def shirt(neck, drop, chest, length, sleeve, tail=0.):
    (tx, ty), (bx, by) = sleeve
    side = [((neck, 0.), 'seam'), ((.150, -.020), 'seam'), ((.222, -.046), 'seam'), ((tx, ty), 'open'), ((bx, by), 'seam'), ((chest - .004, -.262), 'seam'), ((chest, -.300), 'seam'), ((chest + .004, -.52), 'seam')]
    if tail:
        hem = [((chest + .002, -length + tail), 'open'), *[(p, 'open') for p in curve((chest + .002, -length + tail), (chest - .02, -length - .004), (.12, -length), 6)[1:]], ((.0, -length), 'open')]
    else:
        hem = [((chest + .002, -length), 'open'), ((0., -length), 'open')]
    return dict(neck=neck, drop=drop, side=side + hem, chest=chest, length=length, sleeve=sleeve)


def ribbed(cut, top, under, hem):
    side, out = cut['side'], []
    for (p, k), (q, _) in zip(side, side[1:] + [side[-1]]):
        out.append((p, k))
        for r in (top, under, (cut['chest'] + .0025, hem)):
            d, e = np.subtract(q, p), np.subtract(r, p)
            if np.hypot(*d) > 1e-9 and abs(d[0] * e[1] - d[1] * e[0]) / np.hypot(*d) < .0016 and .02 < (d @ e) / (d @ d) < .98:
                out.append((r, k))
    cut['side'] = out
    cut['ribs'] = [(top, under), ((-top[0], top[1]), (-under[0], under[1])), ((-cut['chest'] - .0025, hem), (cut['chest'] + .0025, hem))]
    return cut


GARMENTS = dict(
    tee=dict(cut=shirt(.088, .098, .262, .715, ((.392, -.172), (.300, -.306))), bend=.5, mass=.19, stretch=18, squeeze=.262, seed=3),
    work=dict(cut=shirt(.078, .078, .272, .775, ((.404, -.190), (.306, -.330)), tail=.075), bend=2.2, mass=.28, stretch=28, squeeze=.272, seed=8),
    # (ribs: lines across cuff and hem, kept as edges of the cloth so that the knit changes along a clean seam)
    sweat=dict(cut=ribbed(shirt(.090, .082, .282, .690, ((.606, -.500), (.532, -.574))), (.56376, -.45006), (.48788, -.51981), -.632), bend=3.5, mass=.45, stretch=22, squeeze=.318, seed=5))


def outline(cut, front):
    """The closed outline of one layer, anticlockwise, with what each edge is."""
    pts, kinds = [p for p, _ in cut['side']], [k for _, k in cut['side']]
    depth = cut['drop'] if front else .018
    w = cut['neck']
    neck = curve((-w, 0), (-w * .92, -depth * 1.04), (0, -depth), 7) + curve((0, -depth), (w * .92, -depth * 1.04), (w, 0), 7)
    left = [((-x, y), None) for x, y in pts[::-1] if x > 1e-9]
    lk = kinds[:-1][::-1]                                # the edge after a mirrored point is the one before it
    line = [(p, 'open') for p in neck] + list(zip(pts[:-1], kinds[:-1])) + [(pts[-1], kinds[-2] if pts[-1][0] < 1e-9 else kinds[-1])] + [(p, k) for (p, _), k in zip(left, lk[1:] + [None])]
    line = [(p, k) for p, k in line if not (abs(p[0] + w) < 1e-9 and abs(p[1]) < 1e-9 and k is None)]
    out, tags = [], []
    for i, (p, k) in enumerate(line):                    # points at even distances
        q = line[(i + 1) % len(line)][0]
        n = max(1, round(math.dist(p, q) / STEP))
        for j in range(n):
            out.append((p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n))
            tags.append(k)
    return np.array(out)[::-1], tags


def inside(p, line):
    x, y = p[:, 0], p[:, 1]
    hit = np.zeros(len(p), bool)
    for a, b in zip(line, np.roll(line, -1, 0)):
        c = (a[1] > y) != (b[1] > y)
        with np.errstate(all='ignore'):
            hit ^= c & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
    return hit


def gap(p, line):
    best = np.full(len(p), 9.)
    for a, b in zip(line, np.roll(line, -1, 0)):
        d = b - a
        t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)
        best = np.minimum(best, np.linalg.norm(p - a - t[:, None] * d, axis=1))
    return best


def layer(line, rng, ribs=()):
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    lo, hi = line.min(0), line.max(0)
    rows = np.arange(lo[1], hi[1], STEP * .87)
    grid = np.array([(x + (STEP / 2 if j % 2 else 0), y) for j, y in enumerate(rows) for x in np.arange(lo[0], hi[0], STEP)])
    grid = grid + rng.uniform(-.0022, .0022, grid.shape)
    grid = grid[inside(grid, line)]
    grid = grid[gap(grid, line) > STEP * .55]
    n = len(line)
    edges, extra = [(i, (i + 1) % n) for i in range(n)], []
    for a, c in ribs:
        a, c = np.array(a), np.array(c)
        k = max(2, round(float(np.hypot(*(c - a))) / STEP))
        ends = [int(np.hypot(*(line - q).T).argmin()) for q in (a, c)]
        assert max(np.hypot(*(line[i] - q)) for i, q in zip(ends, (a, c))) < 1e-6, 'a rib has to end on the outline'
        ids = [ends[0], *[n + len(extra) + j for j in range(k - 1)], ends[1]]
        extra += [a + (c - a) * (j + 1) / k for j in range(k - 1)]
        edges += list(zip(ids, ids[1:]))
        d = c - a
        t = np.clip(((grid - a) @ d) / (d @ d), 0, 1)
        grid = grid[np.linalg.norm(grid - a - t[:, None] * d, axis=1) > STEP * .55]
    pts = np.concatenate([line, *([np.array(extra)] if extra else []), grid])
    v, _, faces, _, _, _ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 0, 1e-7)
    v = np.array([tuple(p) for p in v])
    faces = np.array([f for f in faces if len(f) == 3])
    mid = v[faces].mean(1)
    faces = faces[inside(mid, line)]
    a, b, c = (v[faces[:, k]] for k in range(3))
    turned = (b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0] < 0
    faces[turned] = faces[turned][:, ::-1]
    return v, faces


def sew(spec):
    rng = np.random.default_rng(spec['seed'])
    cut = spec['cut']
    front, tags = outline(cut, True)
    back, _ = outline(cut, False)
    fv, ft = layer(front, rng, cut.get('ribs', ()))
    bv, bt = layer(back, rng, cut.get('ribs', ()))
    # Seam points have the same place in both layers: there the two are one.
    hems = []
    for p, k in cut['side']:
        hems.append((p, k))
    seams = []
    for (p, k), (q, _) in zip(cut['side'], cut['side'][1:]):
        if k == 'seam':
            seams += [(np.array(p), np.array(q)), (np.array(p) * [-1, 1], np.array(q) * [-1, 1])]

    def on_seam(v):
        d = np.full(len(v), 9.)
        for a, b in seams:
            e = b - a
            t = np.clip(((v - a) @ e) / (e @ e), 0, 1)
            d = np.minimum(d, np.linalg.norm(v - a - t[:, None] * e, axis=1))
        return d
    df, db = on_seam(fv), on_seam(bv)
    known = {tuple(np.round(p * 2e4).astype(int)): i for i, p in enumerate(fv) if df[i] < 1e-5}
    index, extra = np.empty(len(bv), int), []
    for i, p in enumerate(bv):
        j = known.get(tuple(np.round(p * 2e4).astype(int))) if db[i] < 1e-5 else None
        if j is None:
            j = len(fv) + len(extra)
            extra.append(i)
        index[i] = j
    flat = np.concatenate([fv, bv[extra]])
    away = np.r_[df, db[extra]]
    puffed = .021 * np.sqrt(np.clip(away / .045, 0, 1))
    z = puffed * np.r_[np.ones(len(fv)), -np.ones(len(extra))]
    z += .004 * np.sin(flat[:, 0] * 41 + spec['seed']) * np.sin(flat[:, 1] * 9) * np.clip(-flat[:, 1] / .3, 0, 1)
    P = np.c_[flat, z]
    return P, np.concatenate([ft, index[bt][:, ::-1]]), len(ft), flat, df


def hanger_line(x):
    return -.013 - HANGER[1] * (abs(x) / HANGER[0]) ** 1.9


def tube_mesh(path, r, sides=10):
    path = np.asarray(path, float)
    P, F = [], []
    for i, c in enumerate(path):
        d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        u = np.cross(d, [0, 0, 1.])
        u /= np.linalg.norm(u)
        w = np.cross(d, u)
        P += [c + r * (math.cos(k * math.tau / sides) * u + math.sin(k * math.tau / sides) * w) for k in range(sides)]
    for i in range(len(path) - 1):
        for k in range(sides):
            F.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k))
    F += [tuple(range(sides))[::-1], tuple(range((len(path) - 1) * sides, len(path) * sides))]
    return np.array(P), F


def add(name, P, F):
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(P).tolist(), [], [tuple(int(i) for i in f) for f in F])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


def solid(ob, outer=.003, friction=20):
    ob.modifiers.new('solid', 'COLLISION')
    c = ob.collision
    c.thickness_outer, c.thickness_inner, c.cloth_friction, c.use_culling = outer, .02, friction, False


def fabric(ob, spec, frames, pins=None):
    m = ob.modifiers.new('cloth', 'CLOTH')
    s = m.settings
    s.quality, s.mass, s.air_damping = 8, spec['mass'], 2.2
    s.tension_stiffness = s.compression_stiffness = spec['stretch']
    s.shear_stiffness, s.bending_stiffness = spec['stretch'] * .35, spec['bend']
    s.tension_damping = s.compression_damping = 10
    s.shear_damping, s.bending_damping = 10, .8
    if pins is not None:
        g = ob.vertex_groups.new(name='pin')
        g.add([int(i) for i in pins], 1., 'REPLACE')
        s.vertex_group_mass = 'pin'
    c = m.collision_settings
    c.collision_quality, c.distance_min, c.use_self_collision, c.self_distance_min, c.self_friction = 4, .003, True, .0028, 6
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames


def fresh(frames):
    import bpy
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    s = bpy.context.scene
    s.gravity = (0, -9.81, 0)
    s.frame_start, s.frame_end, s.render.fps = 1, frames, 24
    return s


def run(scene, ob, frames):
    import bpy
    for f in range(1, frames + 1):
        scene.frame_set(f)
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    a = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(float)


def hang(name, frames=110):
    spec = GARMENTS[name]
    scene = fresh(frames)
    P, T, fronts, flat, _ = sew(spec)
    ob = add(name, P, T)
    xs = np.linspace(-HANGER[0], HANGER[0], 25)
    solid(add('hanger', *tube_mesh([(x, hanger_line(x), 0) for x in xs], .0085)))
    # What hangs beside it presses the sides in a little: that is where the long folds come from.
    for s in (-1, 1):
        wall = add('neighbour', [(0, -1.1, -.4), (0, -.36, -.4), (0, -.36, .4), (0, -1.1, .4)], [(0, 1, 2, 3)])
        solid(wall, .004, 2)
        wall.location = (s * .66, 0, 0)
        wall.keyframe_insert('location', frame=1)
        wall.location = (s * spec['squeeze'], 0, 0)
        wall.keyframe_insert('location', frame=int(frames * .55))
    top = [i for i, (x, y) in enumerate(flat) if spec['cut']['neck'] - .001 <= abs(x) < .150 and abs(P[i, 2]) < 1e-6 and y > -.03]
    fabric(ob, spec, frames, top)
    out = run(scene, ob, frames)
    return dict(points=calm(out, T, flat), tris=T, fronts=fronts, flat=flat)


def calm(p, tris, flat, rounds=3):
    """Takes the last flutter out of the cloth; its edges keep their line."""
    e = np.unique(np.sort(np.r_[tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]], 1), axis=0)
    seen = {}
    for t in tris:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            seen[min(a, b), max(a, b)] = seen.get((min(a, b), max(a, b)), 0) + 1
    rim = {i for k, n in seen.items() if n == 1 for i in k}
    still = np.array([i in rim for i in range(len(p))])
    for _ in range(rounds):
        total, count = np.zeros_like(p), np.zeros(len(p))
        for a, b in ((0, 1), (1, 0)):
            np.add.at(total, e[:, a], p[e[:, b]])
            np.add.at(count, e[:, a], 1)
        p = np.where(still[:, None], p, p * .45 + total / count[:, None] * .55)
    return p


def heap(frames=100):
    """Washing thrown into a bin: four pieces of cloth, one on the other."""
    rng = np.random.default_rng(4)
    scene = fresh(frames)
    w, d, n = .185, .215, 36
    P, T, flat, start = [], [], [], 0
    for k in range(4):
        size = (.58, .52, .62, .50)[k]
        a = rng.uniform(0, math.pi)
        for i in range(n):
            for j in range(n):
                u, v = i / (n - 1) - .5, j / (n - 1) - .5
                squash = .74 + .05 * math.sin(k)
                x, z = u * size * squash, v * size * squash * 1.1
                y = .10 + k * .16 + .055 * math.sin(u * 17 + k) * math.cos(v * 13 + 2 * k) + .04 * math.sin((u + v) * 9 + k)
                P.append((x * math.cos(a) - z * math.sin(a), y, x * math.sin(a) + z * math.cos(a)))
                flat.append((u * size + k * .7, v * size))
        for i in range(n - 1):
            for j in range(n - 1):
                q = start + i * n + j
                T += [(q, q + 1, q + n + 1), (q, q + n + 1, q + n)]
        start += n * n
    P = np.array(P)
    P[:, 0], P[:, 2] = np.clip(P[:, 0], -w + .012, w - .012), np.clip(P[:, 2], -d + .012, d - .012)
    ob = add('heap', P, T)
    tall = 1.0
    box_ = [((-w, 0, -d), (w, 0, -d), (w, 0, d), (-w, 0, d)), ((-w, 0, -d), (-w, tall, -d), (w, tall, -d), (w, 0, -d)), ((-w, 0, d), (w, 0, d), (w, tall, d), (-w, tall, d)), ((-w, 0, -d), (-w, 0, d), (-w, tall, d), (-w, tall, -d)), ((w, 0, -d), (w, tall, -d), (w, tall, d), (w, 0, d))]
    for q in box_:
        solid(add('side', q, [(0, 1, 2, 3)]), .004, 12)
    fabric(ob, dict(mass=.24, stretch=14, bend=2.2), frames)
    return dict(points=run(scene, ob, frames), tris=np.array(T), fronts=len(T), flat=np.array(flat))


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    for name in args[1:] or [*GARMENTS, 'heap']:
        t = time.time()
        made = heap() if name == 'heap' else hang(name)
        p = made['points']
        e = np.r_[made['tris'][:, [0, 1]], made['tris'][:, [1, 2]]]
        stretch = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1) / np.maximum(np.linalg.norm(made['flat'][e[:, 0]] - made['flat'][e[:, 1]], axis=1), 1e-6)
        np.savez(os.path.join(args[0], f'hung-{name}.npz'), **made)
        print(name, len(p), 'points', len(made['tris']), 'triangles', round(time.time() - t, 1), 's  box', p.min(0).round(3).tolist(), p.max(0).round(3).tolist(), 'stretch', np.percentile(stretch, [2, 50, 98]).round(3).tolist(), flush=True)
