"""Milo as he is drawn: the person's own points and skin (person.py), with Milo's hair, brows and beard on them."""
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import flesh
import person
from hair import scalp, trimmed, within, azimuth
from scan import MID
from sculpting import smoothstep, lerp, unit, normals, noise, fbm
from surface import Surface, raster, dilate, blur

MM = person.MM
# How bright and how warm he stands beside his own arms and neck: linear, the mean over the face.
FACE = (.500, .262, .182)


class Lid:
    def __init__(self, c, radius, inner, outer):
        self.c, self.radius, self.inner, self.outer = c, radius, inner, outer


class Drawn:
    """The person's points, dressed for the ship: his neck goes into Milo's collar, his scalp knows Milo's haircut."""
    who = 'milo'

    def __init__(self, head):
        q = self.person = person.milo()
        self.names, self.places = q.names, q.places
        old = BVHTree.FromPolygons([tuple(p) for p in head.open], [tuple(int(i) for i in t) for t in head.f])
        one = np.unique(q.one)                            # (points at a seam are there twice)
        f = q.f[(q.open[q.f].mean(1)[:, 1] > -1.75)]
        used = np.unique(f)
        back = -np.ones(len(q.open), int)
        back[used] = np.arange(len(used))
        self.f, self.uv = back[f], q.uv[f]
        p, c = q.open[used].copy(), q.shut[used].copy()
        self.part, self.weight, self.one = q.part[used], q.jaw[used], np.unique(q.one[used], return_inverse=True)[1]
        # (the test of an open mouth: nose, eyes and skull hold still)
        self.weight = self.weight * smoothstep(1.52, 1.22, p[:, 1]) * (1 - smoothstep(.98, .80, np.abs(p[:, 0] - MID)) * smoothstep(1.1, 1.3, p[:, 2]) * smoothstep(.82, 1.02, p[:, 1]))
        self.calm, self.brow, self.young = q.calm[used], q.brow[used], q.young[used]
        self.scan = np.empty_like(p)
        neck, move = smoothstep(-.42, -.95, p[:, 1]), np.zeros_like(p)
        for i in range(len(p)):
            at, n, t, _ = old.find_nearest(Vector(p[i]))
            a, b, d = head.open[head.f[t]]
            m = np.linalg.lstsq(np.stack([b - a, d - a], 1), np.array(at) - a, rcond=None)[0]
            self.scan[i] = np.array([1 - m.sum(), *m]) @ head.scan[head.f[t]]
            if neck[i] > 0:
                move[i] = np.array(at) - p[i]
        # He is brought to Milo's own neck, for which the collar was cut: by what the places round about agree on, for the
        # nearest place alone jumps from one fold to the next.
        g = self.one[self.f]
        e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
        e = e[e[:, 0] != e[:, 1]]
        a, b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        n = self.one.max() + 1
        deg = np.maximum(np.bincount(a, minlength=n), 1)[:, None]
        collar = smoothstep(-.70, -1.0, p[:, 1])           # (there it has to be that neck to the millimetre)
        for turns, much in ((220, neck), (120, neck), (50, collar), (22, collar), (12, collar), (6, collar)):
            v = np.zeros((n, 3))
            v[self.one] = move
            on = np.zeros(n)
            on[self.one] = neck > 0
            for _ in range(turns):
                v = on[:, None] * np.stack([np.bincount(a, v[b, j], n) for j in range(3)], 1) / np.maximum(np.bincount(a, on[b], n), 1)[:, None]
            step = v[self.one] * much[:, None]
            p += step
            c += step
            for i in np.flatnonzero(neck > 0):
                move[i] = np.array(old.find_nearest(Vector(p[i]))[0]) - p[i]
        self.open, self.closed = p, c
        self.curve = {n: back[i] for n, i in q.curve.items()}
        self.eyes, self.rims = {}, {}
        for e, (at, r) in q.eyes.items():
            row = p[self.curve['kapak_ust_on_' + e]]
            inner, outer = (row[0], row[-1]) if abs(row[0, 0] - MID) < abs(row[-1, 0] - MID) else (row[-1], row[0])
            self.eyes[e] = Lid(at, r, inner, outer)
            self.rims[e] = {1: [self.curve['kapak_ust_on_' + e]], -1: [self.curve['kapak_alt_on_' + e]]}

    def is_(self, *names):
        return np.isin(self.part, [self.names.index(n) for n in names])

    def normals(self, p=None):
        """Even across the seams of the pictures."""
        p = self.open if p is None else p
        n = self.one.max() + 1
        q = np.zeros((n, 3))
        q[self.one] = p
        return normals(q, self.one[self.f])[self.one]


def brows(face):
    """The line of his brows over the pupils: out from the middle, height, half thickness. On the ridge of the brow, as a man's lie:
    twelve millimetres over the pupil, seven thick, close over the lids as on the covers, nearly straight, rising a little to the tail, which ends 2 mm higher than the head (the user, 2026-12-29: "raise the ends of the brows a little"; it hung 2 mm lower before); they begin eleven millimetres from the middle and end at the bony
    edge of the socket by the temple, 54 mm out (the user, 2026-12-29: "too long"; they ran to 61)."""
    up = np.mean([e.c[1] if hasattr(e, 'c') else e[0][1] for e in (face.eyes if hasattr(face, 'eyes') else face.person.eyes).values()])
    q = np.array([(11.5, 10.0, 2.5), (20, 11.0, 3.6), (30, 11.7, 3.8), (40, 12.6, 3.4), (48, 12.8, 2.5), (54, 12.3, 1.0)]) * MM
    return q + [0, up, 0]


def paint(face, head, out, size=2048):
    import studio
    from skin import srgb, rgb, hairs
    sf = Surface(face.open, face.f, face.uv, size, 3)
    rest = Surface(face.scan, face.f, face.uv, size)
    tri, bary = raster(face.f, face.uv, size)
    known = tri >= 0
    t, w = face.f[tri[known]], np.c_[1 - bary[known].sum(1), bary[known]].astype(np.float32)

    def at(v):
        a = np.zeros((size, size, *v.shape[1:]), np.float32)
        a[known] = np.einsum('nk,nk...->n...', w, v[t].astype(np.float32))
        return a
    P, R = at(face.open), at(face.scan)
    dilate([P, R], known, 10)
    x, y, z = np.moveaxis(P, -1, 0)
    rx, ry, rz = np.moveaxis(R, -1, 0)
    u, ru = np.abs(x - MID), np.abs(rx - MID)
    step = 2048 // size
    mel, blood, oxygen, under, su, sv, r1, r2, hollow = (v[::step, ::step] for v in person.sheets('mel', 'blood', 'oxygen', 'beard', 'slope_u', 'slope_v', 'rough_1', 'rough_2', 'hollow'))
    # ---------------------------------------------------------------- colour
    col = flesh.parts(lambda *a: flesh.colour(*a), mel, blood, oxygen).astype(np.float32)
    front = known & (z > 1.0) & (y > -.2) & (y < 2.7)
    mean = np.median(col[front], 0)
    print('>> his skin, linear', mean.round(4), flush=True)
    col *= (np.array(FACE) / mean).astype(np.float32)
    # (sun-spots and patches broader than a thumb are mostly evened out)
    broad = blur(col, 34 * size / 2048)
    level = np.median(broad[front], 0) / np.maximum(broad, 1e-3)
    col *= (np.clip(level, .6, 1.6) ** (.72 * smoothstep(.0, .5, y) * smoothstep(-.1, .4, z) * smoothstep(1.66, 1.52, u))[..., None]).astype(np.float32)
    # (and single spots the size of a finger's tip, at the temple and beside the eye, taken out)
    spot = np.clip(blur(col, 26 * size / 2048) / np.maximum(blur(col, 5 * size / 2048), 1e-3), .7, 1.8)
    col *= (spot ** (.9 * np.clip(at(face.young), 0, 1) * smoothstep(.9, 1.1, y))[..., None]).astype(np.float32)
    # (his nose is a good deal redder than Milo's)
    nose = np.exp(-((u / .62) ** 4 + ((y - 1.10) / .40) ** 4)) * smoothstep(1.5, 1.8, z)
    even = np.array(FACE) * (col.mean(-1, keepdims=True) / np.mean(FACE)) ** .8
    col = lerp(col, even, np.maximum(.45 * nose, .34 * blur(at(face.is_('dudak').astype(float)), 3))[..., None]).astype(np.float32)      # (and his lips)
    col *= np.clip(hollow, .75, 1.05)[..., None]
    col = lerp(col, np.array([.05, .055, .065], np.float32) * 2, (.16 * under)[..., None])
    # (his neck has creases of its own, that Milo's does not fold in)
    throat = smoothstep(-.35, -.75, y)[..., None].astype(np.float32)
    col = lerp(col, blur(col, 26 * size / 2048) * (1 + .10 * fbm(P, .10, 3, 5))[..., None], .85 * throat).astype(np.float32)
    inside = at(face.is_('burunici').astype(float))
    col = lerp(col, np.array([.030, .010, .008], np.float32), (.97 * smoothstep(.04, .55, inside))[..., None].astype(np.float32))
    # The roots of the lashes: a fine dark line along the edge of the upper lid, a trace along the lower.
    for e in 'LR':
        for name, strong in (('kapak_ust_on_', .80), ('kapak_alt_on_', .28)):
            q = face.open[face.curve[name + e]]
            o = np.argsort(q[:, 0])
            off = np.hypot(y - np.interp(x, q[o, 0], q[o, 1]), .6 * (z - np.interp(x, q[o, 0], q[o, 2]))) / MM
            ends = smoothstep(q[:, 0].min() + .02, q[:, 0].min() + .12, x) * smoothstep(q[:, 0].max() - .02, q[:, 0].max() - .12, x)
            col = lerp(col, rgb('#1d130d').astype(np.float32), (strong * ends * np.exp(-(off / .48) ** 2))[..., None].astype(np.float32))
    # Brows, hair by hair over a soft shadow.
    line = brows(face)
    mask = lambda u, y, z: (np.clip(1.25 - np.abs(y - np.interp(u, line[:, 0], line[:, 1])) / np.maximum(np.interp(u, line[:, 0], line[:, 2], left=0, right=0), 1e-3), 0, 1) * (u > line[0, 0]) * (u < line[-1, 0]) * (z > .9) * smoothstep(line[0, 0], line[0, 0] + .09, u))
    # (only on the ridge: none on the skin that lies folded under it, nor on what comes down with the lid)
    down = face.normals()[:, 1]
    ridge = smoothstep(-.96, -.72, down) * (1 - face.is_('kapak').astype(float)) * smoothstep(1.8, .5, np.linalg.norm(face.closed - face.open, axis=1) / MM)
    brow = (mask(u, y, z) * blur(at(ridge), 3)).astype(np.float32)
    n = 5200
    tt, q, _, uv = sf.scatter(n, lambda q: mask(np.abs(q[:, 0] - MID), q[:, 1], q[:, 2]) ** .5 * ridge[face.f].min(1))
    uu, s = np.abs(q[:, 0] - MID), np.sign(q[:, 0] - MID)
    along = np.interp(uu, [line[0, 0], .45, .8, line[-1, 0]], [0, .5, .85, 1])
    below = np.clip((np.interp(uu, line[:, 0], line[:, 1]) - q[:, 1]) / np.maximum(np.interp(uu, line[:, 0], line[:, 2]), .01), -1, 1)
    rise = np.radians(lerp(72, -18, along) + 22 * below + sf.rng.normal(0, 9, n))
    ink = sf.strokes(tt, uv, np.stack([s * np.cos(rise), np.sin(rise), -.35 * np.cos(rise)], 1), sf.rng.uniform(5, 9.5, n) * MM * lerp(1, .5, along ** 2), np.full(n, .17 * MM), sf.rng.uniform(.5, 1.1, n), curl=-s * .12)
    dark = rgb('#291c13').astype(np.float32)
    col = lerp(col, dark, (brow * .32)[..., None])
    col = lerp(col, dark, np.clip(ink, 0, .84)[..., None])
    # The scalp under the hair, shaded strand by strand so that no skin shines through between the locks.
    strands = hairs('milo', rest, face)
    flat = R.reshape(-1, 3)
    base = scalp('milo', flat, .12).reshape(size, size).astype(np.float32) * (1 - blur(at(face.is_('kulak').astype(float)), 2))      # (none on the ears)
    top = smoothstep(2.3, 3.2, ry)
    soft = scalp('milo', flat, .55).reshape(size, size).astype(np.float32)
    cover = base * lerp(lerp(.12, .68, smoothstep(-.1, 1.3, ry)) * lerp(soft, 1, smoothstep(.8, 1.6, ry)), .88, top)
    inward = smoothstep(-.02, .32, within(flat)).reshape(size, size).astype(np.float32)
    cover = cover * lerp(inward, 1, smoothstep(74, 84, azimuth(flat)).reshape(size, size))
    col = lerp(col, lerp(rgb('#4d3b2a'), rgb('#2a1d13'), top[..., None]).astype(np.float32), np.clip(cover + strands * lerp(.35, .55, smoothstep(-.1, 1.3, ry)), 0, .96)[..., None])
    # ---------------------------------------------------------------- relief: his own, in millimetres to the millimetre
    calm = at(face.calm)
    k = (1 - .75 * calm) * (1 - .8 * base) * (1 - .70 * throat[..., 0])
    # (what is broader than a pore is the relief of his years: a young man has the pores without the lines)
    age = np.clip(at(face.young), 0, 1)
    su, sv = ((v - .8 * age * blur(v, 7 * size / 2048)) * (1 - .30 * age) for v in (su, sv))
    slope = np.stack([su * k, sv * k], -1)
    normal = unit(np.concatenate([-slope, np.ones((size, size, 1), np.float32)], -1)).astype(np.float32)
    # ---------------------------------------------------------------- roughness and stubble
    rough = 1.22 * np.sqrt(.6 * r1 + .4 * r2) + .25 * base + .30 * inside + .05 * brow
    stub = np.zeros((size, size), np.float32)
    n = 70000
    where = trimmed(flat).reshape(size, size)
    tt, q, _, uv = rest.scatter(n, trimmed)
    way = np.stack([.25 * np.sign(q[:, 0] - MID), -np.ones(n), -.15 * np.ones(n)], 1) + rest.rng.normal(0, .28, (n, 3))
    rest.strokes(tt, uv, way, rest.rng.uniform(.25, .8, n) * MM, np.full(n, .11 * MM), rest.rng.uniform(.4, 1.1, n), into=stub, steps=5)
    stub = np.clip(stub * .95 + where * (.22 + .08 * smoothstep(.58, .66, ry) * smoothstep(.98, .86, ry) * smoothstep(.75, .55, ru)), 0, 1).astype(np.float32)
    rough = np.clip(rough, .25, 1).astype(np.float32)
    for m in (col, normal, rough, stub):
        dilate([m], known, 12)
    studio.save(f'{out}/milo-colour.png', srgb(np.clip(col, 0, 1)))
    studio.save(f'{out}/milo-normal.png', normal * .5 + .5, False)
    return known, rough, stub, P


def lighter(face, triangles):
    """The same skin with fewer points, most of them where it is most bent: places, triangles, picture places."""
    n = face.one.max() + 1
    p = np.zeros((n, 3))
    p[face.one] = face.open
    g = face.one[face.f]
    ok = (g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 2] != g[:, 0])
    g, uv = g[ok], face.uv[ok]
    me = bpy.data.meshes.new('lighter')
    me.from_pydata(p.tolist(), [], g.tolist())
    layer = me.uv_layers.new(name='uv')
    layer.data.foreach_set('uv', uv.reshape(-1).astype(np.float32))
    o = bpy.data.objects.new('lighter', me)
    bpy.context.scene.collection.objects.link(o)
    keep = np.full(n, .25)
    u, y, z = np.abs(p[:, 0] - MID), p[:, 1], p[:, 2]
    for c in face.eyes.values():
        keep = np.maximum(keep, np.exp(-(np.linalg.norm((p - c.c - [0, .02, c.radius]) / [.42, .30, .5], axis=1)) ** 4))
    keep = np.maximum(keep, np.exp(-((u / .60) ** 4 + ((y - .49) / .22) ** 4)) * (z > 1.2))
    keep = np.maximum(keep, .95 * np.exp(-((u / .48) ** 4 + ((y - 1.05) / .24) ** 4)) * (z > 1.6))
    group = o.vertex_groups.new(name='less')
    for i, v in enumerate(1 - .93 * keep):
        group.add([i], float(v), 'REPLACE')
    m = o.modifiers.new('less', 'DECIMATE')
    m.ratio, m.vertex_group, m.vertex_group_factor = triangles / len(g), 'less', 1.
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    e.calc_loop_triangles()
    q = np.empty(len(e.vertices) * 3)
    e.vertices.foreach_get('co', q)
    f, l = np.empty(len(e.loop_triangles) * 3, int), np.empty(len(e.loop_triangles) * 3, int)
    e.loop_triangles.foreach_get('vertices', f)
    e.loop_triangles.foreach_get('loops', l)
    t = np.empty(len(e.loops) * 2, np.float32)
    e.uv_layers[0].data.foreach_get('uv', t)
    q, f, t = q.reshape(-1, 3), f.reshape(-1, 3), t.reshape(-1, 2)[l].reshape(-1, 3, 2).astype(float)
    bpy.data.objects.remove(o)
    t, count = mended(q, f, t, p, g, uv)
    print(f'>> the light skin: {len(f)} triangles, {count} corners given their place in the picture again')
    return q, f, t


def mended(q, f, w, p, g, uv, reach=.03, far=12.):
    """Taking points out now and then leaves a corner with a place in the picture that belongs to another part of the
    head: on 2026-12-29 that drew a dark six-sided patch on the temple, where the day before there was none. Such a
    corner shows in its triangle: both edges that meet in it are drawn out in the picture, `far` times as long for
    their length on the head as edges are, and the edge across from it is not. It gets the place of the fine skin it
    lies on, the one nearest the other two corners, if that ends the stretch. (Not every corner whose place is far
    from the skin under it is wrong: along the seam down the back of the head the points wander a millimetre or two
    to one side and keep, rightly, the place of the other.) Gives the places and how many were put right."""
    edge = lambda a: np.linalg.norm(a - np.roll(a, -1, 1), axis=2)             # from corner k to the next
    limit = far * np.median(edge(w) / np.maximum(edge(q[f]), 1e-9))
    long = edge(w) / np.maximum(edge(q[f]), 1e-9) > limit
    odd = long & np.roll(long, 1, 1) & ~np.roll(long, -1, 1)
    if not odd.any():
        return w, 0
    tree = BVHTree.FromPolygons([tuple(v) for v in p], [tuple(int(i) for i in t) for t in g])

    def place(at, k):
        a, b, c = p[g[k]]
        v0, v1, v2 = b - a, c - a, np.array(at) - a
        d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1
        den = d00 * d11 - d01 * d01 or 1e-30
        m0, m1 = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den
        return (1 - m0 - m1) * uv[k][0] + m0 * uv[k][1] + m1 * uv[k][2]
    w, count = w.copy(), 0
    for i, k in zip(*np.nonzero(odd)):
        here, rest = q[f[i, k]], [(k + 1) % 3, (k + 2) % 3]
        c = np.array([place(at, j) for at, _, j, _ in tree.find_nearest_range(Vector(here), tree.find_nearest(Vector(here))[3] + reach)])
        best = c[np.argmin(np.linalg.norm(c - w[i][rest].mean(0), axis=1))]
        if all(np.linalg.norm(best - w[i, r]) / max(np.linalg.norm(here - q[f[i, r]]), 1e-9) < limit for r in rest):
            w[i, k], count = best, count + 1
    return w, count


def corners(face, side):
    """What lies behind the lids beside the eyeball, from corner to corner, eye open and shut: no look goes past the ball
    into the head. By the nose it swells into the small red flesh of the corner."""
    s = 1 if side == 'L' else -1
    out = []
    across, up = 25, 7
    for pose in (face.open, face.closed):
        rows = [pose[face.curve[f'kapak_{h}_arka_{side}']] for h in ('alt', 'ust')]
        rows = [r if abs(r[0, 0] - MID) < abs(r[-1, 0] - MID) else r[::-1] for r in rows]
        a, b = abs(rows[0][0, 0] - MID), abs(rows[0][-1, 0] - MID)
        q = np.empty((across, up, 3))
        for i, t in enumerate(np.linspace(0, 1, across)):
            x = lerp(a, b, t)
            d, e = (x - a) / MM, (b - x) / MM                 # from either corner, in millimetres
            low, high = (np.array([np.interp(x, np.abs(r[:, 0] - MID), r[:, k]) for k in (1, 2)]) for r in rows)
            for j, v in enumerate(np.linspace(0, 1, up)):
                y, z = lerp(low, high, v)
                y += (v - .5) * 1.4 * MM                      # its rims lie behind the lids
                rim = abs(v - .5) * 2
                q[i, j] = MID + s * x, y, z - (.35 + .20 * min(d, e) + .55 * rim ** 3) * MM + .8 * MM * np.exp(-((d - 1.8) / 1.4) ** 2) * np.sin(np.pi * v)
        out.append(q.reshape(-1, 3))
    i = np.arange(across * up).reshape(across, up)
    t = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    t = np.vstack([t[:, [0, 1, 2]], t[:, [0, 2, 3]]])
    d = np.repeat(np.linspace(0, 1, across), up) * (b - a) / MM
    white = smoothstep(2.6, 5.2, d) * smoothstep(.2, 1.4, (b - a) / MM - d)      # flesh by the nose, the white of the eye beside the ball
    return out[0], out[1], t if s > 0 else t[:, ::-1], .5 + .5 * white


class Under:
    """What the fine skin has at a place of the light one: any numbers by its points."""

    def __init__(self, face, p, uv=None):
        """`uv`: where the places lie in the picture. Lips and lids touch: only that tells which of the two a place belongs to."""
        tree = BVHTree.FromPolygons([tuple(q) for q in face.open], [tuple(int(i) for i in t) for t in face.f])
        self.t, self.w = np.zeros((len(p), 3), int), np.zeros((len(p), 3))
        for i in range(len(p)):
            at, _, k, far = tree.find_nearest(Vector(p[i]))
            weigh = lambda at, k: np.linalg.lstsq(np.stack([face.open[face.f[k][1]] - face.open[face.f[k][0]], face.open[face.f[k][2]] - face.open[face.f[k][0]]], 1), np.array(at) - face.open[face.f[k][0]], rcond=None)[0]
            m = weigh(at, k)
            if uv is not None:
                off = lambda k, m: np.linalg.norm((1 - m.sum()) * face.uv[k][0] + m[0] * face.uv[k][1] + m[1] * face.uv[k][2] - uv[i])
                least = far + 6 * off(k, m)
                if off(k, m) > .004:
                    for at_, _, k_, far_ in tree.find_nearest_range(Vector(p[i]), far + .05):
                        m_ = weigh(at_, k_)
                        if far_ + 6 * off(k_, m_) < least:
                            least, k, m = far_ + 6 * off(k_, m_), k_, m_
            self.t[i], self.w[i] = face.f[k], (1 - m.sum(), *m)

    def __call__(self, v):
        return np.einsum('nk,nk...->n...', self.w, np.asarray(v, float)[self.t])
