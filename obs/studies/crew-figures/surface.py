"""A textured mesh as pixels, and places on it as strokes: what the painting is done with."""
import numpy as np
from sculpting import unit


def raster(f, uv, size):
    """Which triangle covers each texel, and where in it. v runs up from the last row."""
    tri = np.full((size, size), -1, np.int32)
    bary = np.zeros((size, size, 2), np.float32)
    q = uv * size - .5
    lo = np.clip(np.floor(q.min(1)).astype(int), 0, size - 1)
    hi = np.clip(np.ceil(q.max(1)).astype(int), 0, size - 1)
    a, b, c = q[:, 0], q[:, 1], q[:, 2]
    d = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (c[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1])
    for i in range(len(f)):
        if abs(d[i]) < 1e-9:
            continue
        x = np.arange(lo[i, 0], hi[i, 0] + 1)
        y = np.arange(lo[i, 1], hi[i, 1] + 1)[:, None]
        u = ((x - a[i, 0]) * (c[i, 1] - a[i, 1]) - (c[i, 0] - a[i, 0]) * (y - a[i, 1])) / d[i]
        v = ((b[i, 0] - a[i, 0]) * (y - a[i, 1]) - (x - a[i, 0]) * (b[i, 1] - a[i, 1])) / d[i]
        k = (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1 + 1e-4)
        if k.any():
            s = (slice(lo[i, 1], hi[i, 1] + 1), slice(lo[i, 0], hi[i, 0] + 1))
            tri[s][k] = i
            bary[s][k] = np.stack([u, v], -1)[k]
    return tri, bary


def dilate(maps, known, rounds=24):
    """Bleed the painted texels outwards over the empty ones."""
    known = known.copy()
    for _ in range(rounds):
        if known.all():
            break
        n = np.zeros(known.shape, np.float32)
        s = [np.zeros_like(m) for m in maps]
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, sh, ax)
            n += k
            for t, m in zip(s, maps):
                t += np.roll(m, sh, ax) * (k if m.ndim == 2 else k[..., None])
        new = ~known & (n > 0)
        for t, m in zip(s, maps):
            m[new] = t[new] / (n[new] if m.ndim == 2 else n[new][:, None])
        known |= new
    return maps


def blur(a, r, weight=None):
    """Three box passes, about a gaussian of sigma r texels; optional weights ignore some texels."""
    if weight is not None:
        w = weight if a.ndim == 2 else weight[..., None]
        return blur(a * w, r) / np.maximum(blur(np.broadcast_to(w, a.shape).astype(np.float32), r), 1e-5)
    n = max(1, int(round(r)))
    out = a.astype(np.float32)
    for _ in range(3):
        for ax in (0, 1):
            m = np.moveaxis(out, ax, 0)
            m = np.concatenate([np.repeat(m[:1], n + 1, 0), m, np.repeat(m[-1:], n, 0)])
            c = np.cumsum(m, 0, dtype=np.float64)
            out = np.moveaxis(((c[2 * n + 1:] - c[:-2 * n - 1]) / (2 * n + 1)).astype(np.float32), 0, ax)
    return out


class Surface:
    def __init__(self, p, f, uv, size, seed=1):
        self.p, self.f, self.uv, self.size = p, f, uv, size
        self.rng = np.random.default_rng(seed)
        a, b, c = (p[f[:, k]] for k in range(3))
        self.area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
        n = np.zeros_like(p)
        for k in range(3):
            np.add.at(n, f[:, k], np.cross(b - a, c - a))
        self.n = unit(n)
        # From a step on the surface to a step in the texture.
        e = np.stack([b - a, c - a], 2)
        d = np.stack([uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]], 2)
        g = np.einsum('nij,nik->njk', e, e) + np.eye(2) * 1e-9
        self.J = d @ np.linalg.inv(g) @ e.transpose(0, 2, 1)

    def maps(self):
        tri, bary = raster(self.f, self.uv, self.size)
        known = tri >= 0
        t, w = tri[known], np.c_[1 - bary[known].sum(1), bary[known]]
        P = np.zeros((*tri.shape, 3), np.float32)
        N = np.zeros_like(P)
        P[known] = np.einsum('nk,nkj->nj', w, self.p[self.f[t]])
        N[known] = unit(np.einsum('nk,nkj->nj', w, self.n[self.f[t]]))
        return known, *dilate([P, N], known, 10)

    def scatter(self, n, density):
        """n random places, denser where density(points) is near 1: triangle, point, normal, uv."""
        c = self.p[self.f].mean(1)
        w = self.area * np.clip(density(c), 0, 1)
        t = self.rng.choice(len(self.f), n, p=w / w.sum())
        r = np.sqrt(self.rng.random(n))
        s = self.rng.random(n)
        b = np.stack([1 - r, r * (1 - s), r * s], 1)
        at = lambda a: np.einsum('nk,nkj->nj', b, a)
        return t, at(self.p[self.f[t]]), unit(at(self.n[self.f[t]])), at(self.uv[t])

    def strokes(self, t, uv, way, length, width, strength, curl=None, into=None, steps=14):
        """Tapered hairs lying on the skin. `way` is their direction, widths and lengths in scan units."""
        ink = np.zeros((self.size, self.size), np.float32) if into is None else into
        J = self.J[t]
        n = unit(np.cross(self.p[self.f[t][:, 1]] - self.p[self.f[t][:, 0]], self.p[self.f[t][:, 2]] - self.p[self.f[t][:, 0]]))
        way = unit(way - n * (way * n).sum(1, keepdims=True))
        across = np.cross(n, way)
        scale = np.sqrt(np.abs(np.linalg.det(J[:, :, :] @ np.stack([way, across], 2)))) * self.size
        q = uv * self.size - .5
        for k in range(steps):
            s = k / (steps - 1)
            bend = 0 if curl is None else curl[:, None] * s * s
            step = (way * s + across * bend) * np.asarray(length)[:, None]
            c = q + np.einsum('nij,nj->ni', J, step) * self.size
            r = np.maximum(np.asarray(width) * scale * (1 - s) ** .6, .35)
            a = strength * np.minimum(1, np.asarray(width) * scale * 1.6) * (1 - .5 * s)
            i = np.floor(c).astype(int)
            for dx in (-1, 0, 1, 2):
                for dy in (-1, 0, 1, 2):
                    x, y = i[:, 0] + dx, i[:, 1] + dy
                    d = np.hypot(x - c[:, 0], y - c[:, 1])
                    v = a * np.clip(1.15 - d / np.maximum(r, .8), 0, 1)
                    ok = (x >= 0) & (x < self.size) & (y >= 0) & (y < self.size)
                    np.maximum.at(ink, (y[ok], x[ok]), v[ok].astype(np.float32))
        return ink
