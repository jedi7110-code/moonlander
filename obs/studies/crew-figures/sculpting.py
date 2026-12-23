"""Helpers shared by the sculpting scripts."""
import numpy as np


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


lerp = lambda a, b, t: a + (b - a) * t


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def normals(p, f):
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    out = np.zeros_like(p)
    for k in range(3):
        np.add.at(out, f[:, k], n)
    return unit(out)


def relax(p, f, amount, passes=1, keep=None):
    """Laplacian smoothing, weighted per point."""
    e = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
    n = np.maximum(np.bincount(e.ravel(), minlength=len(p)), 1)[:, None]
    amount = np.broadcast_to(np.asarray(amount, float), (len(p),))[:, None]
    for _ in range(passes):
        s = np.zeros_like(p)
        np.add.at(s, e[:, 0], p[e[:, 1]])
        np.add.at(s, e[:, 1], p[e[:, 0]])
        p = p + (s / n - p) * amount
    return p


def hash3(i):
    """Repeatable white noise in 0..1 from integer lattice points."""
    i = i.astype(np.int64)
    h = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / float(0xffffff)


def noise(p, size, seed=0):
    """Smooth value noise in -1..1."""
    q = p / size + seed * 17.31
    i = np.floor(q)
    t = q - i
    t = t * t * (3 - 2 * t)
    out = 0
    for c in range(8):
        d = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        w = np.prod(np.where(d, t, 1 - t), -1)
        out = out + w * hash3(i + d)
    return out * 2 - 1


def fbm(p, size, octaves=4, seed=0):
    out, a, s = 0, 1., 0
    for k in range(octaves):
        out = out + a * noise(p, size / 2 ** k, seed + k)
        s += a
        a *= .5
    return out / s
