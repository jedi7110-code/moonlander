"""What the suits need beyond the droid's workshop shapes: cloth, webbing, lofts, window trim.

The pressed sheet, castings, turned parts, hose and bolts come from studies/droid/build/shapes.py,
so the suits, the rifles and the droid are made the same way.
"""
import math
import os
import sys
import numpy as np
from mathutils import Vector, noise
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../droid/build'))
from shapes import (A, Sheet, _shell, block, bolt, box, circle, bends, curve, drum, ease, euler, flat, folded, frame, hinge_cover,  # noqa: F401
                    inset, lerp, limb, move, plate, rod, rounded, smooth, torus, tube, turned)
import bmesh

FINISH = ('cloth', 'plain', 'shell', 'helmet', 'leather', 'armour', 'gun', 'cast', 'steel', 'brass', 'yellow', 'rubber', 'black', 'glove', 'sole', 'web', 'lens', 'tag')
MIRROR = A(-1, 1, 1)
_bolt = bolt


def bolt(r=.005, head=None):
    """Washers only on the big ones: three suits carry several hundred of these."""
    if r >= .0060:
        return _bolt(r, head or r * .72)
    p, f = _bolt(.0042, .0032)
    return p * (r * 1.22 / .0042), f



class Node:
    """One thing the browser places: its shells, each with a finish.

    A shell can borrow the texture of an earlier one: by `share`, or as its mirror image.
    """

    def __init__(self, name):
        self.name, self.bits = name, []

    def add(self, shape, finish, share=None, uv=None, sew=None):
        self.bits.append(dict(sew=sew, p=np.asarray(shape[0], float), f=list(shape[1]), uv=shape[2] if len(shape) > 2 else uv,
                              finish=FINISH.index(finish), share=share, mirror=None))
        return self

    def both(self, shape, finish, share=None):
        """The part at +x and its twin at -x."""
        self.add(shape, finish, share)
        self.bits.append(dict(sew=None, p=self.bits[-1]['p'] * MIRROR, f=[q[::-1] for q in self.bits[-1]['f']], uv=None,
                              finish=FINISH.index(finish), share=None, mirror=len(self.bits) - 1))
        return self


class Limb:
    """Parts written along a limb: x outwards, y up the limb, z to the front."""

    def __init__(self, node, top, bottom, out=(1, 0, 0), pair=True):
        up = A(*top) - A(*bottom)
        self.length = float(np.linalg.norm(up))
        up /= self.length
        x = A(*out) - up * (A(*out) @ up)
        x /= np.linalg.norm(x)
        self.R, self.o, self.node, self.pair = np.stack([x, up, np.cross(x, up)], 1), A(*top), node, pair

    def at(self, *p):
        return self.R @ A(*p) + self.o

    def add(self, shape, finish, share=None, one=False):
        p = np.asarray(shape[0], float) @ self.R.T + self.o
        (self.node.add if one or not self.pair else self.node.both)((p, *shape[1:]), finish, share)
        return self


def bolts(to, sheet, spots, r=.0056, finish='steel', **k):
    for i, (s, t) in enumerate(spots):
        to.add(sheet.on(bolt(r), s, t, spin=i * 23), finish, share=f'bolt{r}{finish}', **k)


# ------------------------------------------------------------------------ lofts
def loft(rings, closed=False):
    """A skin over equal rings of points, capped at both ends (or joined into a hoop)."""
    n, m = len(rings[0]), len(rings)
    p = np.concatenate([np.asarray(r, float) for r in rings])
    f = []
    for i in range(m if closed else m - 1):
        a, b = i * n, (i + 1) % m * n
        f += [(a + j, a + (j + 1) % n, b + (j + 1) % n, b + j) for j in range(n)]
    if not closed:
        f += [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))]
    bm = bmesh.new()
    vs = [bm.verts.new(q) for q in p]
    for q in f:
        bm.faces.new([vs[i] for i in q])
    return _shell(bm)


def section(a, b, corner=.84, n=40, sharp=15, at=(0, 0), grow=0.):
    """Eight-sided, brake-formed ring in (x, z)."""
    out = []
    for i in range(n):
        g = (i + .5) * math.tau / n
        r = folded(math.cos(g), math.sin(g), a, b, corner, sharp) + grow
        out.append((at[0] + r * math.cos(g), at[1] + r * math.sin(g)))
    return out


def stack(rows, n=40):
    """Horizontal sections from bottom to top: (y, half width, half depth, z offset, corner)."""
    return loft([[(x, y, z) for x, z in section(a, b, k, n, at=(0, dz))] for y, a, b, dz, k in rows])


def bar(path, width, thick, up, chamfer=.25, closed=False):
    """Webbing or flat bar swept along a path; `up` is the way its flat face looks (vector or function)."""
    path = [A(*p) for p in path]
    m, rings = len(path), []
    c = thick * chamfer
    prof = [(-width / 2 + c, thick / 2), (width / 2 - c, thick / 2), (width / 2, thick / 2 - c), (width / 2, -thick / 2 + c),
            (width / 2 - c, -thick / 2), (-width / 2 + c, -thick / 2), (-width / 2, -thick / 2 + c), (-width / 2, thick / 2 - c)]
    for i, p in enumerate(path):
        a, b = (path[(i - 1) % m], path[(i + 1) % m]) if closed else (path[max(i - 1, 0)], path[min(i + 1, m - 1)])
        t = (b - a) / np.linalg.norm(b - a)
        u = A(*(up(p) if callable(up) else up))
        u = u - t * (u @ t)
        u /= np.linalg.norm(u)
        w = np.cross(t, u)
        rings.append([p + w * x + u * y for x, y in prof])
    return loft(rings, closed)


def girdle(y, a, b, dz, prof, corner=.84, n=40):
    """A stiff hoop round the body: (height, offset) pairs over an eight-sided section."""
    return loft([[(x, y + h, z) for x, z in section(a, b, corner, n, at=(0, dz), grow=g)] for h, g in prof])


def trim(place, outline, radii, prof, n=5):
    """A retaining frame round a window: (offset across, height) pairs carried round an outline."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1]))
    if area < 0:
        outline, radii = outline[::-1], radii[::-1]
    rings = []
    for d, h in prof:
        ring = rounded(inset(outline, d) if d else outline, [max(r - d, .002) for r in radii], 5)
        fine = []
        for a, b in zip(ring, ring[1:] + ring[:1]):
            fine += [lerp(a, b, k / n) for k in range(n)] if np.linalg.norm(b - a) > .02 else [a]
        rings.append(fine)
    count = min(map(len, rings))
    if any(len(r) != count for r in rings):
        # Corners shrink differently when offset: carry every ring at the same shares of its length.
        rings = [resample(r, 160) for r in rings]
    return loft([[place(s, t, h) for s, t in ring] for ring, (d, h) in zip(rings, prof)], closed=True)


def resample(ring, n):
    p = np.array([*ring, ring[0]])
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    at = np.linspace(0, run[-1], n, endpoint=False)
    return np.stack([np.interp(at, run, p[:, k]) for k in range(p.shape[1])], 1)


def lifted(place, d):
    return lambda s, t, h: place(s, t, h + d)


# ------------------------------------------------------------------------ cloth
def ridge(x, y, z, seed=0.):
    """Creases: sharp along their crest, soft between them."""
    n = noise.noise(Vector((x + seed, y - seed * 1.3, z + seed * .7)))
    m = noise.noise(Vector((x * 2.1 - seed, y * 2.1, z * 2.1 + seed)))
    return max(0., 1 - abs(n) * 2.6) ** 2 + .45 * max(0., 1 - abs(m) * 2.6) ** 2


def padding(v, pitch, depth, sharp=.55):
    """Quilted rows: full in the middle, pulled in along the stitches."""
    return depth * (abs(math.sin(math.pi * v / pitch)) ** sharp - .6)


def sleeve(points, radius, out=(1, 0, 0), rows=60, sides=44, n=10, puff=None):
    """Cloth round a limb. `radius(v, ang)` with v = metres from the start, ang = 0 outwards, 90 at the front.

    `puff(v, ang, share)` moves the surface; share runs 0..1 along the sleeve. It brings its own flat pattern
    (texture coordinates in metres), so that folds do not break it into scraps.
    """
    path = np.array(smooth(points, n))
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
    at = np.linspace(0, run[-1], rows + 1)
    path = np.stack([np.interp(at, run, path[:, k]) for k in range(3)], 1)
    tang = np.gradient(path, axis=0)
    tang /= np.linalg.norm(tang, axis=1)[:, None]
    p, f, uv, mean = [], [], [], 0
    for i, (c, t) in enumerate(zip(path, tang)):
        x = A(*out) - t * (A(*out) @ t)
        x /= np.linalg.norm(x)
        z = np.cross(x, -t)
        for j in range(sides):
            g = j * math.tau / sides
            r = radius(at[i], g)
            if puff:
                r += puff(at[i], g, i / rows)
            mean += r
            p.append(c + (x * math.cos(g) + z * math.sin(g)) * r)
    circ = mean / len(p) * math.tau
    for i in range(rows):
        for j in range(sides):
            k = (j + 1) % sides
            f.append((i * sides + j, i * sides + k, (i + 1) * sides + k, (i + 1) * sides + j))
            u, w, v0, v1 = j / sides * circ, (j + 1) / sides * circ, at[i], at[i + 1]
            uv.append([(u, v0), (w, v0), (w, v1), (u, v1)])
    for base, turn in ((0, -1), (rows * sides, 1)):
        ring = list(range(base, base + sides))[::turn]
        f.append(tuple(ring))
        uv.append([(.001 * math.cos(q * math.tau / sides), .001 * math.sin(q * math.tau / sides)) for q in range(sides)])
    p = np.array(p)
    # Outward faces, whichever way the path runs.
    a, b, c_ = p[f[0][0]], p[f[0][1]], p[f[0][2]]
    if np.cross(b - a, c_ - a) @ (a - path[0]) < 0:
        f, uv = [q[::-1] for q in f], [q[::-1] for q in uv]
    return p, f, uv


def oval(*knots):
    """Radius of an oval sleeve: (distance, half width, half depth) knots."""
    a, b = curve(*[(v, x) for v, x, _ in knots]), curve(*[(v, z) for v, _, z in knots])

    def r(v, g):
        p, q = a(v), b(v)
        return p * q / math.hypot(q * math.cos(g), p * math.sin(g))
    return r


def ribs(pitch, depth, sharp=.62):
    """Moulded bellows, dying out at both ends."""
    def f(v, g, k):
        return depth * (abs(math.sin(math.pi * v / pitch)) ** sharp - .5) * min(1, k * 14 + .25, (1 - k) * 14 + .25)
    return f


def quilt(pitch, depth, crease=.004, seed=0., loose=None):
    """Padded rows with creases across them; `loose(k)` says where the cloth bunches."""
    def f(v, g, k):
        w = loose(k) if loose else 1.
        c = ridge(math.cos(g) * .9, math.sin(g) * .9, v * 11, seed)
        return padding(v + .006 * math.sin(g * 2 + seed), pitch, depth) + crease * w * c
    return f
