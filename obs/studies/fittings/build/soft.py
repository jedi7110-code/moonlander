"""Shapes the three workshops here share: rounded mouldings and things stuffed and sewn. Metres, y up, the viewer at +z."""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
for place in ('stair-tower', 'cabin-shell', 'rooms'):
    sys.path.insert(0, os.path.join(HERE, f'../../{place}/build'))
import shop
import joinery
from armour import fillet
from atlas import BANDS
from kit import A, along, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, gauge, loft, panel, rope, strip
shop.kit.FINISH.update(
    polymer=(0x565c4e, 0, .60, 0, .05), polymeryellow=(0xb0842a, 0, .58, 0, .04), polymerdark=(0x4a4f47, 0, .62, 0, .05), latch=(0x2f332f, 0, .55, 0, .05), grommet=(0x9a988f, 1, .40, 0, .14),
    medwhite=(0xa8a89d, 0, .46, .10, .01), medgrey=(0x6f766f, .05, .50, .14, .04), medteal=(0x3c7069, 0, .50, .14, .02),
    leather=(0x4a4833, 0, .50, 0, .05), leatherdeep=(0x3d3c2b, 0, .47, 0, .05), piping=(0x2a291c, 0, .56, 0, .04), thread=(0x8f8462, 0, .80, 0, .04), sofacast=(0x7c7d72, .10, .54, .16, .10), sofabase=(0x434a41, .05, .58, .26, .14))
shop.kit.NAMES[:] = list(shop.kit.FINISH)


def rounded(w, h, r, n=4, at=(0., 0.)):
    """Rounded rectangle, anticlockwise, n steps to a corner."""
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            out.append((at[0] + cx + r * math.cos(a), at[1] + cy + r * math.sin(a)))
    return out


def stack(b, m, rows, finish, n=4, **more):
    """A moulding: rounded rectangles one over the other along m's z. rows: (z, width, height, corner[, x, y])."""
    b.add(loft([[(x, y, z) for x, y in rounded(w, h, r, n, tuple(at) or (0., 0.))] for z, w, h, r, *at in rows]), finish, m, **more)


def spaced(line, step):
    """The same closed outline with a point at least every `step`."""
    out = []
    p = [np.asarray(q, float) for q in line]
    for a, c in zip(p, p[1:] + p[:1]):
        n = max(1, math.ceil(np.linalg.norm(c - a) / step))
        out += [a + (c - a) * k / n for k in range(n)]
    return np.array(out)


def flat_sheet(P, F, seed=0, density=384.):
    """The grain laid straight across a pad, seen from the front: following its rings it would run to the middle like a star."""
    lo, hi = BANDS['paint']
    x0, y0 = P[:, 0].min(), P[:, 1].min()
    fold = lambda v: (lambda z, room: z if z < room else 2 * room - z)(v % (2 * (hi - lo - 8)), hi - lo - 8)
    return [np.array([((P[i][0] - x0) * density + 40 + 97 * seed % 900, lo + 4 + fold((P[i][1] - y0 + P[i][2] * .7) * density)) for i in f]) for f in F]


def puff(b, m, outline, high, finish, r=.045, seed=0, welt='piping', step=.034, pucker=.05):
    """A stuffed pad sewn down along its outline: steep at the seam, nearly flat on top, drawn in between the stitches."""
    line = spaced(fillet(outline, r, 4), step)
    c = line.mean(0)
    rings = []
    for k, h in ((.995, -.05), (1.0, .12), (1.004, .38), (.985, .66), (.94, .84), (.84, .94), (.64, .985), (.36, 1.0)):
        ring = []
        for j, p in enumerate(line):
            wave = pucker * (math.sin(j * 2.1 + seed) + .6 * math.sin(j * .83 + 2 * seed)) * max(0, k - .60) * 1.6 * (h > .1)
            q = c + (p - c) * k
            ring.append((q[0], q[1], high * (h + wave)))
        rings.append(ring)
    P, F, _ = loft(rings)
    b.add((P, F, flat_sheet(P, F, seed)), finish, m, wear=.05)
    if welt:
        loop = c + (line - c) * 1.012
        b.add(rope([(*p, .0035) for p in [*loop, loop[0], loop[1]]], .0050, 6), welt, m)


def stitches(b, m, points, every=.016, finish='thread'):
    """Short raised threads along a line on m's face."""
    p = [np.asarray(q, float) for q in points]
    run = np.r_[0, np.cumsum([np.linalg.norm(c - a) for a, c in zip(p, p[1:])])]
    at = lambda s: np.array([np.interp(s, run, [q[i] for q in p]) for i in range(len(p[0]))])
    for k in range(int(run[-1] / every)):
        a, c = at((k + .2) * every), at((k + .8) * every)
        a, c = [np.r_[q, 0.] if len(q) == 2 else q for q in (a, c)]
        b.add(tube([a + [0, 0, .0002], (a + c) / 2 + [0, 0, .0016], c + [0, 0, .0002]], .0011, 4, 'paint', caps=False), finish, m)
