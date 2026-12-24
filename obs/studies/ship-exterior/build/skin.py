"""Frames round the hull, and the pressed designs of the plate behind the armour."""
import math
import numpy as np
from atlas import BANDS, DESIGNS
from kit import CELL, PX


def tile(name, corners, spin):
    """Sheet pixels for a panel design; corners run round the unit square."""
    k = DESIGNS.index(name)
    q = np.asarray(corners, float) - .5
    if spin & 1:
        q = q * [-1, 1]
    if spin & 2:
        q = q * [1, -1]
    if spin & 4 and name not in ('louvre', 'ribs', 'ribs2', 'strap', 'slots'):
        q = q[:, ::-1]
    return (q * .992 + .5 + [k % 8, k // 8]) * CELL


def ring_offset(ring, d):
    """Push a closed ring of (y, z) corners outwards by d, corners mitred."""
    p = np.asarray(ring, float)
    centre = p.mean(0)
    e = np.roll(p, -1, 0) - p
    n = np.stack([e[:, 1], -e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]
    if ((p + np.roll(p, -1, 0)) / 2 - centre)[0] @ n[0] < 0:
        n = -n
    m = np.roll(n, 1, 0)
    return p + (n + m) * (d / (1 + (n * m).sum(1)))[:, None]


def hoop(body, ring_at, profile, finish='steel', band='paint', facets=None, **more):
    """A frame round the hull. `profile` is (x, height off the skin); each facet is its own flat piece."""
    rows = [np.column_stack([np.full(8, x), ring_offset(ring_at(x), h)]) for x, h in profile]
    lo, hi = BANDS[band]
    reach = np.r_[0, np.cumsum([math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(profile, profile[1:])])]
    v = lo + 1 + reach / reach[-1] * (hi - lo - 2) if band not in ('paint', 'metal') else lo + 4 + reach * min(PX, (hi - lo - 8) / reach[-1])
    for j in facets if facets is not None else range(8):
        a, b = j, (j + 1) % 8
        length = float(np.linalg.norm(rows[0][b] - rows[0][a])) * PX
        P = np.array([row[k] for row in rows for k in (a, b)])
        F = [(2 * r, 2 * r + 2, 2 * r + 3, 2 * r + 1) for r in range(len(rows) - 1)]
        U = [np.array([(0, v[r]), (0, v[r + 1]), (length, v[r + 1]), (length, v[r])]) for r in range(len(rows) - 1)]
        middle = P.mean(0) * [0, 1, 1]
        n = np.cross(P[F[len(F) // 2][1]] - P[F[len(F) // 2][0]], P[F[len(F) // 2][2]] - P[F[len(F) // 2][0]])
        if n @ middle < 0:
            F, U = [f[::-1] for f in F], [u[::-1] for u in U]
        body.add((P, F, U), finish, **more)
