"""Straps sewn along what net.py worked out: woven bands with a thickness, their stitching, and the hardware at their ends."""
import math
import numpy as np
import stack as cargo
from stack import *
import net as solver

T, WEB, HEM, BELT = .0024, .026, .044, .050              # thickness of a strap; widths of the lattice, its border, the belts


def frames(p, uv):
    """The way the net faces at every point, from how it lies round about."""
    out = np.zeros_like(p)
    for i in range(len(p)):
        d = uv - uv[i]
        r = (d * d).sum(1)
        k = r < .11 ** 2
        w = np.exp(-r[k] / .045 ** 2)
        D = np.c_[np.ones(k.sum()), d[k]]
        J = np.linalg.lstsq(D * w[:, None], p[k] * w[:, None], rcond=None)[0]
        n = np.cross(J[1], J[2])
        out[i] = n / max(np.linalg.norm(n), 1e-9)
    return out


def thin(c, p, n, keep, err=.0007, twist=.985):
    """Leave out the points a straight piece does not need (a strap that turns needs them: its back would come through its face)."""
    out = [0]
    marks = sorted({0, len(c) - 1, *[i for i, k in enumerate(c) if k in keep]})

    def split(a, b):
        if b - a < 2:
            return [b]
        q, r = p[a + 1:b], p[b] - p[a]
        t = np.clip(((q - p[a]) @ r) / max(r @ r, 1e-12), 0, 1)
        d = np.linalg.norm(q - p[a] - t[:, None] * r, axis=1)
        k = int(d.argmax())
        if (n[a:b + 1] @ n[a]).min() < twist or (n[a:b + 1] @ n[b]).min() < twist:
            k = (a + b) // 2
            return split(a, k) + split(k, b)
        if d[k] < err and np.linalg.norm(r) < .16:
            return [b]
        k = a + 1 + k if d[k] >= err else (a + b) // 2
        return split(a, k) + split(k, b)
    for a, b in zip(marks, marks[1:]):
        out += split(a, b)
    return out


def band(b, p, n, width, finish, thick=T, tint=1., clear=.0007, seed=0):
    """A strap along points p, its face turned to n; the edges a little darker, like a selvedge."""
    p, n = np.asarray(p, float), np.asarray(n, float)
    n = n / np.linalg.norm(n, axis=1)[:, None]
    P_, N_ = [p[0]], [n[0]]
    for i in range(len(p) - 1):
        k = max(1, math.ceil(math.acos(np.clip(n[i] @ n[i + 1], -1, 1)) / .20)) if clear is not None else 1
        P_ += [p[i] + (p[i + 1] - p[i]) * j / k for j in range(1, k + 1)]
        N_ += [n[i] + (n[i + 1] - n[i]) * j / k for j in range(1, k + 1)]
    p, n = np.array(P_), np.array(N_)
    way = np.gradient(p, axis=0)
    way /= np.maximum(np.linalg.norm(way, axis=1), 1e-9)[:, None]
    n = n - way * (n * way).sum(1)[:, None]
    n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
    across = np.cross(n, way)
    rows = ((-width / 2, -thick / 2), (-width / 2 + .0012, thick / 2), (width / 2 - .0012, thick / 2), (width / 2, -thick / 2))
    P = np.stack([p + across * u + n * h for u, h in rows], 1)
    if clear is not None:
        P = solver.outside(P.reshape(-1, 3).copy(), clear).reshape(P.shape)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))] * 384 + 61 * seed % 700
    lo = BANDS['paint'][0] + 30 + 17 * seed % 90
    F, U, tones, m = [], [], [], len(rows)
    for i in range(len(p) - 1):
        for j in range(m):
            k = (j + 1) % m
            F.append((i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j))
            v = [lo + rows[q][0] * 384 for q in (j, k)]
            U.append(np.array([(run[i], v[0]), (run[i], v[1]), (run[i + 1], v[1]), (run[i + 1], v[0])]))
            tones.append(tint * (1. if j == 1 else .72))
    for s, flip in ((0, False), ((len(p) - 1) * m, True)):
        f = tuple(range(s, s + m))
        F.append(f[::-1] if flip else f)
        U.append(np.array([(run[0] + 3 * q, lo + 3) for q in range(m)]))
        tones.append(tint * .8)
    Q = P.reshape(-1, 3)
    # Every face outwards, by what it was laid out as (a thin strap's volume says little).
    for i, f in enumerate(F):
        if i >= len(F) - 2:
            out = -way[0] if i == len(F) - 2 else way[-1]
        else:
            k = i // m
            out = [-across, n, across, -n][i % m][k:k + 2].sum(0)
        q = Q[list(f)]
        if np.cross(q[2] - q[0], q[3] - q[1]) @ out < 0:
            F[i], U[i] = f[::-1], U[i][::-1]
    b.add((Q, F, U), finish, tint=tones)


def tack(b, at, along_, n, w, finish='stitch'):
    """A short row of thread across a strap."""
    m = frame(at, along_, n)
    b.add(box(w, .0022, .0011, .0004, base=True), finish, m)


def loop(b, bar, end, width_way, width, finish, r):
    """A strap round a bar and back on itself: both layers end at `end`."""
    bar, end = np.asarray(bar, float), np.asarray(end, float)
    d = shop.unit(end - bar)
    n = shop.unit(np.cross(d, width_way))
    k = r + T * .5 + .0004
    p = [end + n * T * .55, bar + d * k * 1.6 + n * k * .92]
    p += [bar + k * (math.cos(a) * n - math.sin(a) * d) for a in np.linspace(0, math.pi, 8)]
    p += [bar + d * k * 1.6 - n * k * .92, end - n * T * .55]
    p = np.array(p)
    way = np.gradient(p, axis=0)
    face = np.cross(way, np.broadcast_to(np.asarray(width_way, float), way.shape))
    band(b, p, face, width, finish, clear=None)


def sew(stack, made):
    b = Body('cargoNet', FINE, 77)
    p, uv = made['points'].astype(float), made['flat'].astype(float)
    n = frames(p, uv)
    knots, pins = set(made['knots'].tolist()), made['pins'].tolist()
    straps = np.split(made['straps'], made['straps_at'][:-1])
    border = np.split(made['border'], made['border_at'][:-1])
    rows = lambda q: [round((q[1] - w * solver.SLOPE * q[0] + .009) / solver.PITCH) for w in (1, -1)]
    parity = {k: 1 if sum(rows(uv[k])) % 2 else -1 for k in knots}
    # The lattice: one over, one under, and tacked where two cross.
    for s, (c, way) in enumerate(zip(straps, made['ways'])):
        c = c.tolist()
        q = p[c]
        at = [i for i, k in enumerate(c) if k in knots]
        lift = np.interp(np.arange(len(c)), at, [parity[c[i]] * way for i in at]) if at else np.zeros(len(c))
        q = q + n[c] * (np.sin(lift * math.pi / 2) * T * .72)[:, None]
        k = thin(c, q, n[c], knots)
        band(b, q[k], n[c][k], WEB, 'netweb', seed=s, tint=.94 + .10 * ((s * 37) % 10) / 10)
        for i in at:
            if parity[c[i]] * way > 0 and 0 < i < len(c) - 1:
                d = shop.unit(q[i + 1] - q[i - 1])
                side_ = np.cross(n[c[i]], d)
                for t in (-.0085, .0085):
                    tack(b, q[i] + d * t + n[c[i]] * (T * .5 + .0001), side_, n[c[i]], .018)
        for i, j in ((0, 2), (-1, -3)):                  # sewn into the border
            d = shop.unit(p[c[j]] - p[c[i]])
            for t in (.004, .012):
                tack(b, p[c[i]] + d * t + n[c[i]] * (.0031 + .0001), np.cross(n[c[i]], d), n[c[i]], .017)
    for s, c in enumerate(border):
        c = c.tolist()
        q = p[c].copy()
        k = thin(c, q, n[c], set(pins), .0005)
        q, m = q[k], n[c][k]
        q = np.concatenate([[q[0] - shop.unit(q[1] - q[0]) * HEM * .42], q[1:-1], [q[-1] + shop.unit(q[-1] - q[-2]) * HEM * .42]])
        band(b, q, m, HEM, 'beltweb', thick=.0060 + .0004 * (s % 2), seed=40 + s)
    # At the posts: a loop of strap through each ring.
    for s in (-1, 1):
        for y in cargo.TIES:
            bar, end = cargo.ring_touch(s, y), np.array([s * .7405, y, solver.SIDE_Z])
            loop(b, bar, end, (0, 1, 0), .034, 'beltweb', cargo.RING['wire'])
    # Along the foot: hooks in rings at the pallet's edge.
    for x in solver.HOOKS:
        cargo.lashing(stack, move(x, .052, -.1100))
        a, c = A(x, .060, -.1010), A(x, solver.FOOT_Y - .006, -.1265)
        m = frame(a, (1, 0, 0), np.cross((1, 0, 0), c - a))
        cargo.hook(stack, m)
        loop(b, a + shop.unit(c - a) * .046 + m[:3, 2] * .0032, c, (1, 0, 0), .040, 'beltweb', .0045)
    # The belts, each with its ratchet and a loose end.
    for q, spec in zip(made['belts'].astype(float), cargo.BELTS):
        x = spec['x']
        way = np.gradient(q, axis=0)
        face = np.cross(np.broadcast_to(A(1., 0, 0), way.shape), way)
        face /= np.linalg.norm(face, axis=1)[:, None]
        k = thin(list(range(len(q))), q, face, {0, len(q) - 1}, .0005)
        band(b, q[k], face[k], BELT, 'beltweb', thick=.0030, seed=60 + int(x > 0), clear=None, tint=1.06)
        cargo.lashing(stack, move(x, .046, -.1100))
        a = A(x, .054, -.1010)
        cargo.hook(stack, frame(a, (1, 0, 0), np.cross((1, 0, 0), q[0] - a)))
        i = int(np.argmin(np.abs(q[:len(q) // 3, 1] - spec['buckle'])))
        up = shop.unit(q[i + 2] - q[i - 2])
        m = frame(q[i], np.cross(up, face[i]), face[i])
        if m[:3, 1] @ up < 0:
            m = m @ turn('z', 180)
        cargo.ratchet(stack, m @ move(0, 0, .0010))
        # The loose end comes out over the drum and hangs down in front, turned up a little where it was folded for months.
        t = np.linspace(0, 1, 15)
        long = .235
        drop = np.stack([.006 * np.sin(t * 2.4) * (1 if x > 0 else -1), -.062 - long * t, .0125 + .010 * np.sin(np.minimum(t * 3.2, math.pi)) + .030 * np.clip(t - .72, 0, 1) ** 1.5 * 2.2], 1)
        w = drop @ m[:3, :3].T + m[:3, 3]
        g = np.gradient(w, axis=0)
        fn = np.cross(np.broadcast_to(m[:3, 0], g.shape), g)
        fn *= np.sign((fn @ m[:3, 2]).sum())
        band(b, w, fn, BELT * .97, 'beltweb', thick=.0028, seed=70 + int(x > 0), clear=.0008, tint=1.10)
    return b
