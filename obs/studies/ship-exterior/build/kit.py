"""Workshop shapes for both craft: folded plate, turned parts, pipe, castings, fasteners. Metres throughout.

A shape is (points, faces, uvs). `uvs` holds one array of sheet pixels per face, or None to lay the
sheet on by the face's own direction. `Body` collects shapes with a finish; `pack` writes them out.
"""
import math
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from atlas import BANDS, DESIGNS, HEIGHT

PX, SHEET, CELL = 192., 2048, 256
A = lambda *v: np.array(v, float)
# colour, metalness, roughness, how easily it chips, how dirty it runs
FINISH = dict(
    hull=(0xaea68d, 0, .60, .26, .15), habitat=(0x938b73, 0, .64, .26, .18), patch=(0xc6bfa8, 0, .58, .24, .14), beak=(0x757a70, 0, .58, .26, .15),
    seam=(0x4a4d47, 0, .85, 0, .30), dark=(0x2b302d, .1, .72, .30, .30), black=(0x131616, 0, .85, 0, .10), rubber=(0x1c1e1e, 0, .80, 0, .20),
    steel=(0x86857d, 1, .46, 0, .34), iron=(0x55574f, 1, .56, 0, .40), bright=(0xb4b2a8, 1, .34, 0, .20), copper=(0x9c7350, 1, .42, 0, .30),
    ochre=(0xa58b52, 0, .60, .46, .32), red=(0x79554a, 0, .62, .42, .32), blanket=(0xb0ac9c, 0, .88, 0, .30), foil=(0xc0924a, 1, .34, 0, .14), bell=(0x6f675e, 1, .48, 0, .30),
    glass=(0x24363b, .62, .09, 0, .02))
NAMES = list(FINISH)


# ---------------------------------------------------------------- placing things
def move(x=0, y=0, z=0):
    m = np.eye(4)
    m[:3, 3] = x, y, z
    return m


def turn(axis, degrees):
    c, s, m = math.cos(math.radians(degrees)), math.sin(math.radians(degrees)), np.eye(4)
    i, j = dict(x=(1, 2), y=(2, 0), z=(0, 1))[axis]
    m[i, i], m[i, j], m[j, i], m[j, j] = c, -s, s, c
    return m


unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)


def frame(origin, x, z):
    """Seat a part: its z along `z` (outwards), its x as near `x` as that allows."""
    z = unit(z)
    x = unit(np.asarray(x, float) - z * (np.asarray(x, float) @ z))
    m = np.eye(4)
    m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, np.cross(z, x), z, origin
    return m


def along(a, b):
    """Carries +x onto the line from a to b."""
    d = unit(A(*b) - A(*a))
    side = A(0, 1, 0) if abs(d[1]) < .9 else A(0, 0, 1)
    return frame(a, d, np.cross(d, np.cross(side, d)))


# ------------------------------------------------------------------- flat plate
def _area(p):
    p = np.asarray(p, float)
    q = np.roll(p, -1, 0)
    return float((p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum()) / 2


def inset(line, d):
    """Move the edges of a counter-clockwise outline inwards."""
    p = np.asarray(line, float)
    e = np.roll(p, -1, 0) - p
    n = np.stack([-e[:, 1], e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]
    m = np.roll(n, 1, 0)
    return p + (n + m) * (d / np.maximum(1 + (n * m).sum(1), .15))[:, None]


def triangulate(outline, holes=()):
    """Ear clipping with the holes bridged in (outline counter-clockwise, holes clockwise); indices run through outline, then each hole."""
    pts = np.concatenate([np.asarray(outline, float)] + [np.asarray(h, float) for h in holes])
    loop, at = list(range(len(outline))), len(outline)
    turnof = lambda a, b, c: (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0])

    def crosses(a, b, c, d):
        if {a, b} & {c, d}:
            return False
        return turnof(a, b, c) * turnof(a, b, d) < 0 and turnof(c, d, a) * turnof(c, d, b) < 0
    rings = []
    for h in holes:
        rings.append(list(range(at, at + len(h))))
        at += len(h)
    for ring in sorted(rings, key=lambda r: -max(pts[i][0] for i in r)):
        edges = [(loop[i], loop[(i + 1) % len(loop)]) for i in range(len(loop))] + [(r[i], r[(i + 1) % len(r)]) for r in rings for i in range(len(r))]
        best = min((float(np.hypot(*(pts[a] - pts[b]))), i, j) for i, a in enumerate(loop) for j, b in enumerate(ring)
                   if not any(crosses(a, b, c, d) for c, d in edges))
        _, i, j = best
        loop = loop[:i + 1] + ring[j:] + ring[:j + 1] + loop[i:]
    out = []
    while len(loop) > 3:
        n, found = len(loop), None
        for i in range(n):
            a, b, c = loop[i - 1], loop[i], loop[(i + 1) % n]
            if turnof(a, b, c) <= 1e-12:
                continue
            if any(k not in (a, b, c) and turnof(a, b, k) >= -1e-12 and turnof(b, c, k) >= -1e-12 and turnof(c, a, k) >= -1e-12 for k in loop):
                continue
            q = [np.hypot(*(pts[u] - pts[v])) for u, v in ((a, b), (b, c), (c, a))]
            quality = turnof(a, b, c) / (sum(x * x for x in q))
            if found is None or quality > found[0]:
                found = (quality, i, (a, b, c))
        assert found, 'outline crosses itself'
        out.append(found[2])
        loop.pop(found[1])
    return out + [tuple(loop)]


def rect(w, h, cut=0, at=(0, 0)):
    a, b, c = w / 2, h / 2, cut
    p = [(-a, -b), (a, -b), (a, b), (-a, b)] if not c else [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]
    return [(x + at[0], y + at[1]) for x, y in p]


def circle(r, n=24, at=(0, 0)):
    return [(at[0] + r * math.cos(i * math.tau / n), at[1] + r * math.sin(i * math.tau / n)) for i in range(n)]


def plate(outline, depth, c=.02, holes=(), closed=False):
    """Cut plate lying on z=0, its upper edges broken by a chamfer. Holes go right through."""
    line = list(outline) if _area(outline) > 0 else list(outline)[::-1]
    c = min(c, depth * .6)
    P, F = [], []
    tops, bases = [], []

    def ring(points, z):
        start = len(P)
        P.extend((x, y, z) for x, y in points)
        return list(range(start, start + len(points)))
    for k, loop in enumerate([line] + [list(h) if _area(h) > 0 else list(h)[::-1] for h in holes]):
        if k:
            loop = loop[::-1]                       # holes run the other way, so "inwards" is into the metal
        rows = [ring(inset(loop, c), depth), ring(loop, depth - c), ring(loop, 0)]
        for a, b in zip(rows, rows[1:]):
            F += [(b[i], b[(i + 1) % len(b)], a[(i + 1) % len(a)], a[i]) for i in range(len(a))]
        tops.append(rows[0])
        bases.append(rows[-1])
    for rows, flip in ((tops, False), (bases, True)) if closed else ((tops, False),):
        ids = [i for r in rows for i in r]
        for t in triangulate(*(lambda q: (q[0], q[1:]))([[P[i][:2] for i in r] for r in rows])):
            f = tuple(ids[k] for k in t)
            F.append(f[::-1] if flip else f)
    return np.array(P, float), F, None


def box(w, h, d, c=.015, base=False):
    """Block standing on z=0 unless `base` centres it; every edge broken."""
    x, y, z = w / 2, h / 2, d / 2
    c = min(c, min(x, y, z) * .7)
    P, ids = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for k, p in enumerate(((x, y - c, z - c), (x - c, y, z - c), (x - c, y - c, z))):
                    ids[sx, sy, sz, k] = len(P)
                    P.append((sx * p[0], sy * p[1], sz * p[2] + (0 if base else z)))
    F = []
    for s in (-1, 1):
        for k in range(3):
            i, j = (k + 1) % 3, (k + 2) % 3
            q = []
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                key = [0, 0, 0]
                key[k], key[i], key[j] = s, a, b
                q.append(ids[(*key, k)])
            F.append(tuple(q if s > 0 else q[::-1]))
    centre = A(0, 0, 0 if base else z)
    P = np.array(P, float)

    def face(q):
        p = P[list(q)]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        F.append(tuple(q) if n @ (p.mean(0) - centre) > 0 else tuple(q)[::-1])
    for k in range(3):
        i, j = (k + 1) % 3, (k + 2) % 3
        for a in (-1, 1):
            for b in (-1, 1):
                q = []
                for s, who in ((-1, i), (1, i), (1, j), (-1, j)):
                    key = [0, 0, 0]
                    key[k], key[i], key[j] = s, a, b
                    q.append(ids[(*key, who)])
                face(q)
    for corner in {key[:3] for key in ids}:
        face([ids[(*corner, k)] for k in range(3)])
    return P, F, None


# --------------------------------------------------------- turned parts and pipe
def lathe(profile, seg=24, band='metal', count=None, arc=(0, 360)):
    """Turn (x, radius) pairs round the x axis; outside is to the left of the travel along +x."""
    lo, hi = BANDS[band]
    full = arc == (0, 360)
    ang = [math.radians(arc[0] + (arc[1] - arc[0]) * i / seg) for i in range(seg + 1)]
    n = seg if full else seg + 1
    P, rows = [], []
    for x, r in profile:
        if r < 1e-6:
            rows.append([len(P)] * (seg + 1))
            P.append((x, 0, 0))
        else:
            start = len(P)
            P += [(x, r * math.cos(a), r * math.sin(a)) for a in ang[:n]]
            rows.append([start + i % n if full else start + i for i in range(seg + 1)])
    reach = np.r_[0, np.cumsum([math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(profile, profile[1:])])]
    big = max(r for _, r in profile)
    v = lo + 2 + reach * min(PX, (hi - lo - 4) / max(reach[-1], 1e-6))
    wide = count * 8 if count else min(big * math.tau * PX, SHEET * 3.9)
    F, U = [], []
    for k in range(len(profile) - 1):
        for i in range(seg):
            f = [rows[k][i], rows[k + 1][i], rows[k + 1][i + 1], rows[k][i + 1]]
            t = [(wide * i / seg, v[k]), (wide * i / seg, v[k + 1]), (wide * (i + 1) / seg, v[k + 1]), (wide * (i + 1) / seg, v[k])]
            keep = [j for j in range(4) if f[j] != f[j - 1]]
            if len(keep) > 2:
                F.append(tuple(f[j] for j in keep)[::-1])
                U.append(np.array([t[j] for j in keep])[::-1])
    return np.array(P, float), F, U


def drum(length, r, c=.015, seg=16, band='metal', start=0):
    """Solid cylinder along +x from `start`, ends closed, edges broken."""
    c = min(c, r * .4, length * .4)
    return lathe([(start, 0), (start, r - c), (start + c, r), (start + length - c, r), (start + length, r - c), (start + length, 0)], seg, band)


def torus(R, r, seg=48, ring=8, band='metal', count=None, arc=(0, 360), centre=0):
    lo, hi = BANDS[band]
    full = arc == (0, 360)
    n = seg if full else seg + 1
    P, F, U = [], [], []
    for i in range(n):
        a = math.radians(arc[0] + (arc[1] - arc[0]) * i / seg)
        for j in range(ring):
            b = j * math.tau / ring
            q = R + r * math.cos(b)
            P.append((centre + r * math.sin(b), q * math.cos(a), q * math.sin(a)))
    wide = count * 8 if count else min(R * math.radians(arc[1] - arc[0]) * PX, SHEET * 3.9)
    v = lambda j: lo + 2 + (hi - lo - 4) * j / ring
    for i in range(seg):
        for j in range(ring):
            k, m = (i + 1) % n, (j + 1) % ring
            F.append((i * ring + j, k * ring + j, k * ring + m, i * ring + m))
            U.append(np.array([(wide * i / seg, v(j)), (wide * (i + 1) / seg, v(j)), (wide * (i + 1) / seg, v(j + 1)), (wide * i / seg, v(j + 1))]))
    return np.array(P, float), F, U


def bend(points, radius, steps=4):
    """Replace the corners of a route by arcs: pipe is bent, never folded."""
    p, out = [A(*q) for q in points], []
    for i, q in enumerate(p):
        if i in (0, len(p) - 1):
            out.append(q)
            continue
        a, b = p[i - 1] - q, p[i + 1] - q
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        half = math.acos(max(-1, min(1, float(a @ b)))) / 2
        if half > math.radians(88):
            out.append(q)
            continue
        cut = min(radius / math.tan(half), la * .48, lb * .48)
        s, e = q + a * cut, q + b * cut
        out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * q + t * t * e for t in np.linspace(0, 1, steps + 1)]
    return out


def tube(points, r, sides=8, band='metal', radius=None, steps=4, caps=True):
    path = bend(points, radius if radius is not None else r * 3.2, steps)
    lo, hi = BANDS[band]
    tang = [unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]) for i in range(len(path))]
    side = unit(np.cross(tang[0], A(0, 0, 1) if abs(tang[0][2]) < .9 else A(1, 0, 0)))
    P, F, U, run = [], [], [], 0
    us = []
    for i, (c, t) in enumerate(zip(path, tang)):
        side = unit(side - t * (side @ t))
        up = np.cross(t, side)
        k = r(i / (len(path) - 1)) if callable(r) else r
        P += [c + k * (math.cos(j * math.tau / sides) * side + math.sin(j * math.tau / sides) * up) for j in range(sides)]
        run += np.linalg.norm(c - path[i - 1]) * PX if i else 0
        us.append(min(run, SHEET * 3.9))
    v = lambda j: lo + 2 + (hi - lo - 4) * j / sides
    for i in range(len(path) - 1):
        for j in range(sides):
            m = (j + 1) % sides
            F.append((i * sides + j, i * sides + m, (i + 1) * sides + m, (i + 1) * sides + j))
            U.append(np.array([(us[i], v(j)), (us[i], v(j + 1)), (us[i + 1], v(j + 1)), (us[i + 1], v(j))]))
    if caps:
        mid = np.array([(20 + 8 * math.cos(j * math.tau / sides), BANDS['metal'][0] + 20 + 8 * math.sin(j * math.tau / sides)) for j in range(sides)])
        F += [tuple(range(sides))[::-1], tuple(range((len(path) - 1) * sides, len(path) * sides))]
        U += [mid[::-1], mid]
    return np.array(P, float), F, U


def nut(r=.04, h=.03):
    """Hexagon head seated on z=0, open underneath."""
    P = [(r * k * math.cos(i * math.tau / 6), r * k * math.sin(i * math.tau / 6), z) for z, k in ((0, 1), (h * .75, 1), (h, .8)) for i in range(6)]
    F = [(a + i, a + (i + 1) % 6, a + 6 + (i + 1) % 6, a + 6 + i) for a in (0, 6) for i in range(6)] + [tuple(range(12, 18))]
    return np.array(P, float), F, None


# -------------------------------------------------------------------- collecting
class Body:
    """Everything that moves as one piece."""

    def __init__(self, name, density=1., seed=1):
        self.name, self.density, self.rng = name, density, np.random.default_rng(seed)
        self.points, self.count = [], 0
        self.faces, self.uvs, self.finish, self.tint, self.dirt, self.wear, self.glow = [], [], [], [], [], [], []
        self.part, self.parts = [], 0                   # which `add` each face came from: the joint check walks these

    def lay(self, p, band):
        """Sheet pixels for a face with none of its own: seen from the side it faces."""
        n = np.zeros(3)
        for i in range(1, len(p) - 1):
            n += np.cross(p[i] - p[0], p[i + 1] - p[0])
        k = int(np.abs(n).argmax())
        q = p[:, [(2, 1), (0, 2), (0, 1)][k]] * PX * self.density
        q = q - q.min(0)
        lo, hi = BANDS[band]
        room = hi - lo - 4
        if q[:, 1].max() > room and q[:, 0].max() < q[:, 1].max():
            q = q[:, ::-1]
        q[:, 1] *= min(1, room / max(q[:, 1].max(), 1e-9))
        q[:, 0] = np.minimum(q[:, 0], SHEET * 2.9)
        return q + [self.rng.integers(0, SHEET), lo + 2 + self.rng.random() * (room - q[:, 1].max())]

    def add(self, shape, finish='steel', at=None, band=None, tint=1., dirt=0., wear=0., glow=0.):
        # `glow` above zero is hot metal; below zero a lit room stands behind the glass (see `lit_pane`).
        p, faces, uvs = shape
        p = np.asarray(p, float)
        band = band or ('metal' if FINISH[finish][1] >= .5 else 'paint')
        uvs = [self.lay(p[list(f)], band) for f in faces] if uvs is None else [np.asarray(u, float) for u in uvs]
        flip = False
        if at is not None:
            p = p @ at[:3, :3].T + at[:3, 3]
            flip = np.linalg.det(at[:3, :3]) < 0
        fin, each = NAMES.index(finish), lambda v, i, f: np.broadcast_to(np.asarray(v[i] if isinstance(v, list) else v, float), len(f))
        for i, f in enumerate(faces):
            s = slice(None, None, -1 if flip else 1)
            self.faces.append(tuple(k + self.count for k in f)[s])
            self.uvs.append(uvs[i][s])
            self.finish.append(fin)
            self.tint.append(tint[i] if isinstance(tint, list) else tint)
            for store, value in ((self.dirt, dirt), (self.wear, wear), (self.glow, glow)):
                store.append(each(value, i, f)[s])
        self.part += [self.parts] * len(faces)
        self.parts += 1
        self.points.append(p)
        self.count += len(p)
        return self

    def triangles(self):
        return sum(len(f) - 2 for f in self.faces)


def lit_pane(points, m, up):
    """Sheet places for a pane with a lit room behind it: metres from its middle, across and up, for the browser to
    work out what is seen through it (`ROOMS` in exterior-craft-body.js). `up` is where the heads are in that room."""
    p = np.asarray(points, float) @ m[:3, :3].T + m[:3, 3]
    n = unit(m[:3, 2])
    v = unit(A(*up) - n * (A(*up) @ n))
    p = p - p.mean(0)
    return [np.column_stack([p @ np.cross(v, n) * SHEET, p @ v * HEIGHT])]


def normals(points, faces, limit=50):
    """Corner normals: neighbours within `limit` degrees share, big faces lead, so broken edges read round and plates flat."""
    n = np.zeros((len(faces), 3))
    size = np.array([len(f) for f in faces])
    flat = np.concatenate([np.asarray(f) for f in faces])
    owner, first = np.repeat(np.arange(len(faces)), size), np.r_[0, np.cumsum(size)[:-1]]
    p = points[flat]
    q = p[np.arange(len(flat)) + 1 - np.where(np.arange(len(flat)) + 1 == (first + size)[owner], size[owner], 0)]
    np.add.at(n, owner, np.cross(p - p[first[owner]], q - p[first[owner]]))
    area = np.linalg.norm(n, axis=1)
    u = n / np.maximum(area, 1e-12)[:, None]
    order = np.argsort(flat, kind='stable')
    vert, start, valence = np.unique(flat[order], return_index=True, return_counts=True)
    out = np.zeros((len(flat), 3))
    for k in np.unique(valence):
        c = order[start[valence == k][:, None] + np.arange(k)]           # corners round each point
        w = u[owner[c]]
        near = np.einsum('aic,ajc->aij', w, w) > math.cos(math.radians(limit))
        out[c] = np.einsum('aij,aj,ajc->aic', near, area[owner[c]], w)
    return out / np.maximum(np.linalg.norm(out, axis=1), 1e-12)[:, None]


def check(shape):
    """Volume of a shell (positive: faces look outwards) and how many edges have only one side."""
    p, faces, _ = shape
    p = np.asarray(p, float)
    vol, edges = 0, {}
    for f in faces:
        for i in range(1, len(f) - 1):
            vol += np.dot(p[f[0]], np.cross(p[f[i]], p[f[i + 1]])) / 6
        for a, b in zip(f, f[1:] + f[:1]):
            edges[a, b] = edges.get((a, b), 0) + 1
    return vol, sum(1 for (a, b) in edges if (b, a) not in edges), max(edges.values())


if __name__ == '__main__':
    trials = dict(box=box(1, .6, .4), plate=plate(rect(2, 1, .2), .1, closed=True), holed=plate(rect(2, 1), .1, holes=[circle(.2, 12, (.5, 0)), rect(.3, .3, 0, (-.5, 0))], closed=True),
                  drum=drum(1, .3), torus=torus(1, .1), tube=tube([(0, 0, 0), (1, 0, 0), (1, 1, 0), (1, 1, 1)], .05), nut=nut())
    want = dict(box=.24, plate=.192, holed=.2 - .1 * (.12 + .09), drum=math.pi * .09, torus=2 * math.pi ** 2 * .01, tube=math.pi * .0025 * 2.8, nut=None)
    for name, shape in trials.items():
        volume, open_edges, twice = check(shape)
        n = normals(shape[0], shape[1])
        assert np.isfinite(n).all() and twice == 1, name
        print(f'{name:6} volume {volume:.4f} want {want[name] if want[name] is None else round(want[name], 4)} open edges {open_edges}')
        assert volume > 0 and (name == 'nut' or open_edges == 0), name
