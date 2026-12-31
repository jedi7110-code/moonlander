"""TARAIRON: the detailed outside, in metres at the adopted hull scale. Positions come from layout.json."""
import json
import math
import os
import numpy as np
from atlas import BANDS
from fittings import UP, around, bolts, dish, lamp, strut, wheel
from kit import A, Body, PX, along, bend, box, circle, drum, frame, inset, lathe, lit_pane, move, nut, plate, rect, torus, tube, turn, unit
from armour import Shell, mirror, plate as armour, sheet
from skin import hoop, ring_offset, tile

HERE = os.path.dirname(os.path.abspath(__file__))
L = json.load(open(os.path.join(HERE, 'layout.json')))
S = 2.6
PRESSURE = [(-15.5, 4.85, 8.5), (-11.8, 4.95, 8.3), (-8.8, 3.45, 3.45), (-5.9, 3.25, 3.25), (6.1, 3.25, 3.25), (9.0, 3.0, 3.1)]
FORWARD = [(8.8, -2.8, 2.8, 3.08, .9), (11, -2.65, 2.4, 3.0, .85), (13.4, -2.2, 2.05, 2.85, .75), (15.6, -1.7, 1.5, 2.2, .65), (17.3, -1.15, 1.0, 1.45, .45)]
COMMAND = [(9.3, 1.2, 2.4, 1.95, .30), (10.4, 1.15, 3.15, 2.3, .40), (12.8, 1.15, 3.3, 2.3, .48), (14.25, 1.05, 2.95, 2.05, .40), (15.6, .95, 2.45, 1.65, .35)]


def between(table, x):
    x = min(max(x, table[0][0]), table[-1][0])
    for a, b in zip(table, table[1:]):
        if x <= b[0]:
            t = (x - a[0]) / (b[0] - a[0])
            return [p + (q - p) * t for p, q in zip(a[1:], b[1:])]


def octagon(x):
    ry, rz = between(PRESSURE, x / S)
    return [(math.cos(math.radians(45 * j + 22.5)) * ry * S, math.sin(math.radians(45 * j + 22.5)) * rz * S) for j in range(8)]


def boxed(table, x):
    lo, hi, w, c = between(table, x / S)
    return [(y * S, z * S) for y, z in ((hi, w - c), (hi - c, w), (lo + c, w), (lo, w - c), (lo, -w + c), (lo + c, -w), (hi - c, -w), (hi, -w + c))]


forward, command = (lambda x: boxed(FORWARD, x)), (lambda x: boxed(COMMAND, x))


def within(ring, p):
    """How deep a (y, z) point lies inside a convex ring (negative outside)."""
    q = np.asarray(ring, float)
    e = np.roll(q, -1, 0) - q
    n = np.stack([-e[:, 1], e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]
    d = ((np.asarray(p) - q) * n).sum(1)
    return d.min() if ((q.mean(0) - q) * n).sum() > 0 else (-d).min()


PRESS, BOW, HEAD = Shell(octagon, .7, [q[0] * S for q in PRESSURE[1:-1]]), Shell(forward, .6, [q[0] * S for q in FORWARD[1:-1]]), Shell(command, .35, [q[0] * S for q in COMMAND[1:-1]])
SKIN, DEEP = .12, -.62                                  # outer face of the armour, and the hull behind it


def edge(shell, x, k, side, w=1.5):
    """Where armour stops beside service channel k (on slope facet k)."""
    return k + .5 + side * w / 2 / float(shell.widths(x * S)[k % 8])


def slab(shell, x0, x1, k0, k1, cuts=(.5, .5, .5, .5), steps=6, w=1.5):
    """Outline between two channels, corners cut at 45 degrees by the given metres (aft-low, fore-low, fore-high, aft-high)."""
    xs = np.linspace(x0, x1, steps + 1)
    low = [(x, edge(shell, x, k0, 1, w)) for x in xs]
    high = [(x, edge(shell, x, k1, -1, w)) for x in xs]

    def chop(line, start, end, sign):
        width = lambda x: float(shell.widths(x * S)[round(line[0][1]) % 8 - (1 if sign < 0 else 0)])
        out = list(line)
        if end:
            x, u = out[-1]
            out[-1:] = [(x - end / S, np.interp(x - end / S, [p[0] for p in line], [p[1] for p in line])), (x, u + sign * end / width(x))]
        if start:
            x, u = out[0]
            out[:1] = [(x, u + sign * start / width(x)), (x + start / S, np.interp(x + start / S, [p[0] for p in line], [p[1] for p in line]))]
        return out
    line = chop(low, cuts[0], cuts[1], 1) + chop(high, cuts[3], cuts[2], -1)[::-1]
    # Drop points that lie on a straight run: only real corners are rounded.
    keep = []
    for i, p in enumerate(line):
        a, b = A(*line[i - 1]), A(*line[(i + 1) % len(line)])
        d1, d2 = A(*p) - a, b - A(*p)
        if abs(d1[0] * d2[1] - d1[1] * d2[0]) > 1e-4 * np.linalg.norm(d1) * np.linalg.norm(d2):
            keep.append(p)
    return [(x * S, u) for x, u in keep]


def port(shell, x0, x1, u0, u1, cut=.5):
    """A cut-out with chopped corners."""
    w = float(shell.widths((x0 + x1) / 2 * S)[int((u0 + u1) / 2) % 8])
    c, d = cut, cut / w
    x0, x1 = x0 * S, x1 * S
    return [(x0 + c, u0), (x1 - c, u0), (x1, u0 + d), (x1, u1 - d), (x1 - c, u1), (x0 + c, u1), (x0, u1 - d), (x0, u0 + d)]


def lining(b, shell, x0, x1, h=DEEP, design='grid', finish='dark', facets=range(8)):
    """The real hull behind the armour: waffled plate, seen only down the joints."""
    n = max(1, round((x1 - x0) * S / 2.6))
    for j in facets:
        k = max(1, round(float(shell.widths((x0 + x1) / 2 * S)[j]) / 2.6))
        xs, us = np.linspace(x0 * S, x1 * S, n + 1), np.linspace(j, j + 1, k + 1)
        ring = lambda x, u: A(x, *(lambda c: c[j] + (c[(j + 1) % 8] - c[j]) * (u - j))(ring_offset(shell.ring_at(x), h)))
        P = np.array([ring(x, u) for x in xs for u in us])
        F = [(i * (k + 1) + m, (i + 1) * (k + 1) + m, (i + 1) * (k + 1) + m + 1, i * (k + 1) + m + 1) for i in range(n) for m in range(k)]
        n0 = np.cross(P[F[0][1]] - P[F[0][0]], P[F[0][3]] - P[F[0][0]])
        flip = n0 @ (P.mean(0) * [0, 1, 1]) < 0
        U = [tile(design, [(0, 0), (1, 0), (1, 1), (0, 1)], 0)] * len(F)
        b.add((P, [f[::-1] for f in F] if flip else F, [u[::-1] for u in U] if flip else U), finish)


def frames(b, shell, x, h0=DEEP, h1=-.12, w=.34, finish='iron'):
    c = x * S
    hoop(b, shell.ring_at, [(c - w, h0), (c - w, h1 - .04), (c - w + .04, h1), (c + w - .04, h1), (c + w, h1 - .04), (c + w, h0)], finish, 'metal')
    for j in range(8):
        for t in (.22, .41, .59, .78):
            # The hoop runs straight between its two edges, whatever the hull does under it.
            p, q = shell.point(c - w + .04, j + t, h1), shell.point(c + w - .04, j + t, h1)
            b.add(nut(.07, .06), 'steel', frame((p + q) / 2 - shell.normal(c, j + t) * .006, q - p, shell.normal(c, j + t)))


def channel(b, shell, x0, x1, k, seed):
    """One service channel: two pipes, a line and a cable tray on cross members, and boxes where something branches off."""
    rng = np.random.default_rng(seed)
    n = max(1, round((x1 - x0) * S / 3.6))
    xs = sorted({*np.linspace(x0 * S, x1 * S, n + 1), *[c for c in shell.creases if x0 * S < c < x1 * S]})
    width = lambda x: float(shell.widths(x)[k % 8])
    side = 1 if k in (0, 2) else -1
    lane = lambda x, v, h: shell.point(x, k + .5 + side * v / width(x), h)
    runs = ((-.42, .15, 'steel', -.30, 10), (-.05, .10, 'ochre', -.34, 8), (.16, .065, 'copper', -.38, 6))
    for v, r, finish, h, sides in runs:
        b.add(tube([lane(x, v, h) for x in xs], r, sides, 'metal' if finish != 'ochre' else 'paint', .4, 1, False), finish, dirt=.05)
    b.add(tube([lane(x, .50, -.40) for x in xs], .15, 6, 'cable', .3, 1, False), 'rubber', dirt=-.1)
    for x, e in zip(np.linspace(x0 * S, x1 * S, n + 1)[:-1], np.linspace(x0 * S, x1 * S, n + 1)[1:]):
        m = shell.seat((x + e) / 2, k + .5, -.62)
        b.add(box(.14, 1.62, .13, .015), 'iron', m)
        for v, r, _, h, sides in runs:
            b.add(box(.10, r * 2.6, h + .60, .012), 'iron', m @ move(0, side * v, .02))
            b.add(lathe([(-.07, r), (-.07, r * 1.3), (.07, r * 1.3), (.07, r)], sides), 'iron', m @ move(0, side * v, h + .62))
        b.add(box(.10, .40, .40, .012), 'iron', m @ move(0, side * .50, .02))
    for x in rng.choice(xs[1:-1], max(1, len(xs) // 5), replace=False) if len(xs) > 2 else ():
        m = shell.seat(x + 1.2, k + .5 + side * .28 / width(x), -.55)
        b.add(box(.85, .62, .40, .03), 'patch', m)
        b.add(plate(rect(.72, .50, .06), .03, .012), 'patch', m @ move(0, 0, .40), tint=1.05)
        b.add(tube([(.42, side * .1, .2), (.62, side * .1, .2), (.75, side * .22, .22)], .045, 5, caps=False), 'rubber', m)
    for x, d in ((x0 * S, 1), (x1 * S, -1)):
        for v, r, _, h, sides in runs[:2]:
            b.add(drum(.12, r * 1.8, .015, 12), 'iron', frame(lane(x, v, h), shell.normal(x, k + .5), (d, 0, 0)) @ UP)


def lug(r, sides=8):
    """Captive bolt: washer and domed head, one turned piece."""
    return lathe([(-.01, r * 1.9), (.018, r * 1.75), (.02, r), (r * .75, r * .9), (r * .8, 0)], sides)


def lugs(b, shell, outline, h=SKIN, r=.075, step=4.2, inset_=.34):
    """A few large captive bolts, only where a plate is actually held."""
    q = [(x, u) for x, u in outline]
    n = len(q)
    cx, cu = sum(p[0] for p in q) / n, sum(p[1] for p in q) / n
    for i in range(n):
        a, c = q[i], q[(i + 1) % n]
        w = float(shell.widths(a[0])[int(a[1]) % 8])
        length = math.hypot(c[0] - a[0], (c[1] - a[1]) * w)
        k = int(length / step)
        for m in range(k):
            t = (m + .5) / k
            x, u = a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t
            d = A(cx - x, (cu - u) * w)
            along_ = unit(A(c[0] - a[0], (c[1] - a[1]) * w))
            d = d - along_ * (d @ along_)
            d = unit(d) * inset_
            m2 = shell.seat(x + d[0], u + d[1] / w, h - .012)
            b.add(lug(r), 'steel', m2 @ UP)


def hull():
    b = Body('hull', seed=11)
    b.cuts = 2
    s = S
    done = []

    def put(shell, line, finish='hull', holes=(), both=False, bolts_=True, **more):
        for q, h in ((line, holes), (mirror(line), [mirror(k) for k in holes])) if both else ((line, holes),):
            armour(b, shell, q, SKIN, DEEP - .04, holes=h, finish=finish, **more)
            if bolts_:
                lugs(b, shell, q)
            done.append((shell, q))
    # ---- what lies behind
    for x0, x1 in ((-15.5, -11.8), (-11.8, -8.8), (-8.8, -5.9), (-5.9, 6.1), (6.1, 8.8)):
        lining(b, PRESS, x0, x1)                          # one tube from stern to bow, straight through the turning hub
    for x0, x1 in ((8.8, 11), (11, 13.4), (13.4, 15.6), (15.6, 17.3)):
        lining(b, BOW, x0, x1)
    # The bow section is wider than the neck: a thick bulkhead joins the two.
    wall = [(z, y) for y, z in ring_offset(forward(8.8 * s), -.40)]
    b.add(plate(wall if _ccw(wall) else wall[::-1], .40, .05, closed=True), 'iron', np.array([[0, 0, 1, 8.8 * s - .2], [0, 1, 0, 0], [-1, 0, 0, 0], [0, 0, 0, 1.]]) @ np.diag([-1., 1, -1, 1]) @ move(0, 0, -.40))
    for x in (-15.2, -11.82, -8.82, -3.80, .60, 5.65):
        frames(b, PRESS, x)
    for x in (8.95, 13.3):
        frames(b, BOW, x)
    # ---- service channels, stern to bow
    for k in (0, 2, 4, 6):
        for i, (x0, x1) in enumerate(((-15.0, -12.05), (-11.6, -9.0), (-8.6, -4.0), (.8, 5.45), (5.85, 8.75))):
            channel(b, PRESS, x0, x1, k, k * 10 + i)
        channel(b, BOW, 9.15, 13.1, k, k * 10 + 7)
        if k in (2, 4):
            channel(b, BOW, 15.4, 17.0, k, k * 10 + 8)
    # ---- armour: back, sides, belly
    P = lambda *a, **k: slab(PRESS, *a, **k)
    B = lambda *a, **k: slab(BOW, *a, **k)
    top, side, belly = (6, 8), (0, 2), (2, 4)
    put(PRESS, P(-15.35, -12.0, *top, (1.6, .7, .7, 1.6)))
    put(PRESS, P(-15.35, -12.0, *belly, (1.6, .7, .7, 1.6)))
    put(PRESS, P(-15.35, -12.0, *side, (1.6, .7, .7, 1.6)), holes=[port(PRESS, -15.0, -12.42, 1.03, 1.47, .55)], both=True)
    for k in (top, belly):
        put(PRESS, P(-11.62, -9.02, *k, (.7, 1.3, 1.3, .7)))
    put(PRESS, P(-11.62, -9.02, *side, (.7, 1.3, 1.3, .7)), both=True)
    put(PRESS, P(-8.60, -4.02, *top, (1.1, .5, .5, 1.1)))
    put(PRESS, P(-8.60, -4.02, *belly, (1.1, .5, .5, 1.1)))
    put(PRESS, P(-8.60, -4.02, *side, (1.1, .5, .5, 1.1)), holes=[port(PRESS, -6.98, -4.42, 1.20, 1.66, .35)], both=True)
    put(PRESS, P(.80, 5.45, *top, (.5, 1.1, 1.1, .5)))
    put(PRESS, P(.80, 5.45, *belly, (.5, 1.1, 1.1, .5)))
    put(PRESS, P(.80, 2.72, *side, (.5, .9, .9, .5)), both=True)
    put(PRESS, P(2.90, 5.45, *side, (.5, .9, .9, .5)), holes=[port(PRESS, 3.11, 4.89, 1.015, 1.985, .62)], both=True, bolts_=False)
    for k in (top, belly, side):
        put(PRESS, P(5.85, 8.72, *k, (1.1, .5, .5, 1.1)), both=k is side)
    put(BOW, B(9.12, 13.1, *side, (.5, 1.0, 1.0, .5)), holes=[port(BOW, 10.85, 12.75, 1.12, 1.88, .45)], both=True)
    dock = [(10.4 * s + 2.60 * math.cos(a), 3.5 + 2.60 * math.sin(a) / float(BOW.widths(10.4 * s)[3])) for a in np.linspace(0, math.tau, 24, endpoint=False)]
    put(BOW, B(9.12, 13.1, *belly, (.5, 1.0, 1.0, .5)), holes=[dock], corner=.05)
    put(BOW, B(13.5, 17.12, *belly, (1.0, .5, .5, 1.0)), 'beak')
    low = [q for q in B(13.5, 17.12, 0, 2, (.4, .4, .5, 1.0)) if q[1] > 1.2]
    put(BOW, [(13.5 * s, .30), (13.5 * s + .5, .10), (16.95 * s, .10), (17.12 * s, .32)] + sorted(low, key=lambda q: -q[0]), 'beak', holes=[port(BOW, 14.05, 15.0, .30, .72, .3)], both=True)
    put(BOW, [(q[0], q[1]) for q in slab(BOW, 15.78, 17.12, 6, 8, (.35, .5, .5, .35))], 'beak')
    nose(b)
    head(b)
    windows(b)
    return b


def nose(b):
    """One thick bow plate with a round sensor well: nothing horizontal that could read as a mouth."""
    s, x = S, 17.3 * S
    m = frame((x, 0, 0), (0, 0, 1), (1, 0, 0))
    ring = ((np.array([(x, y, z) for y, z in forward(x)]) - m[:3, 3]) @ m[:3, :3])[:, :2]
    ring = ring if _ccw(ring) else ring[::-1]
    b.add((np.column_stack([inset(ring, .1), np.full(8, -.45)]), [tuple(range(8))], None), 'dark', m)
    from armour import fillet
    line = fillet(inset(ring, .16), .45, 4)
    well = circle(1.05, 36)
    panel(b, m, [tuple(q) for q in inset(ring, .16)], .17, -.45, 'beak', [well], cell=1.1, edge=.07, corner=.3, wear=.02)
    b.add(plate(circle(1.09, 36), .06, .02), 'iron', m @ move(0, 0, -.42))
    b.add(lathe([(-.36, .98), (-.02, .98), (.02, .90), (.02, .80), (-.30, .74)], 36), 'steel', m @ UP)
    b.add(lathe([(-.34, .77), (-.10, .76), (.04, .58), (.12, .40), (.15, .18), (.155, 0)], 28), 'glass', m @ UP)
    bolts(b, m, circle(.89, 12), .035, .03, .02)
    for a in range(4):
        t = math.radians(45 + 90 * a)
        q = m @ move(1.75 * math.cos(t), 1.75 * math.sin(t), .17)
        b.add(plate(circle(.13, 14), .03, .01), 'iron', q)
        b.add(nut(.075, .055), 'steel', q @ move(0, 0, .03))


def head(b):
    """Command module: three folded hoods over a dark pressure shell."""
    s = S
    for x0, x1 in ((9.3, 10.4), (10.4, 12.8), (12.8, 14.25)):
        lining(b, HEAD, x0, x1, -.30, 'ribs', facets=(0, 1, 5, 6, 7))
    for x in (10.45, 12.86):
        frames(b, HEAD, x, -.30, -.02, .16)
    for x0, x1, c in ((9.45, 10.33, .5), (10.57, 12.74, .4), (12.98, 14.17, .3)):
        lo, hi = 1.93, 5.07
        c /= s
        line = [(x0 + c, hi - 8), (x1 - c, hi - 8), (x1, hi - 8 + .12), (x1, lo - .12), (x1 - c, lo), (x0 + c, lo), (x0, lo - .12), (x0, hi - 8 + .12)]
        armour(b, HEAD, [(x * s, u) for x, u in line], .10, -.34, finish='hull')


def _ccw(p):
    p = np.asarray(p, float)
    q = np.roll(p, -1, 0)
    return (p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum() > 0


BRIDGE_LIGHT = -.5                                      # the browser takes -.7 and below for the cabin, the rest for the bridge


def pane(b, m, opening, rim=.13, deep=.11, proud=.06, step=.42, light=0.):
    """Pressure window: bolted rim, sloped reveal, dark seal, glass set back from the light. `light`: the room behind it."""
    o = np.asarray(opening, float)
    o = o if _ccw(o) else o[::-1]
    outer = inset(o, -rim)
    b.add(plate(outer, proud + deep, .02, holes=[o]), 'iron', m @ move(0, 0, -deep), dirt=-.05)
    seal = inset(o, .035)
    b.add(plate(inset(o, -.01), .035, .012, holes=[seal]), 'rubber', m @ move(0, 0, -deep))
    P = np.column_stack([seal, np.full(len(seal), -deep + .012)])
    spot = lit_pane(P, m, (0, 1, 0))[0] if light else np.full((len(seal), 2), [100., 380.])
    b.add((P, [tuple(range(len(seal)))], [spot]), 'glass', m, glow=light)
    mid = inset(o, -rim * .52)
    for a, c in zip(mid, np.roll(mid, -1, 0)):
        n = max(1, round(np.linalg.norm(c - a) / step))
        bolts(b, m, [tuple(a + (c - a) * i / n) for i in range(n)], .022, .018, proud)


def panes(spacing, width, height, cut, taper=0, outer=0):
    out = []
    for i in range(4):
        left, right = i == 0, i == 3
        edge = -1 if left else 1 if right else 0
        c, w = (i - 1.5) * spacing + edge * outer / 2, width + abs(edge) * outer
        w, h, k = w - .13, height - .17, cut - .04
        l, r, lo, hi = c - w / 2, c + w / 2, -h / 2, h / 2
        if taper:
            shift = lambda y: (y + height / 2) * taper
            out.append([(l + left * shift(lo), lo), (r - right * shift(lo), lo), (r - right * shift(hi), hi), (l + left * shift(hi), hi)])
        else:
            q = [(l, lo), (r, lo)] + ([(r, hi - k), (r - k, hi)] if right else [(r, hi)]) + ([(l + k, hi), (l, hi - k)] if left else [(l, hi)])
            out.append(q)
    return [[(x * S, y * S) for x, y in q] for q in out]


def windows(b):
    s = S
    x0, x1 = 14.25 * s, 15.6 * s
    # Casting plates between the panes, one to a facet.
    slope = math.atan2(-.50, 1.35)
    roof = frame((14.925 * s, 2.70 * s, 0), (0, 0, 1), (-math.sin(slope), math.cos(slope), 0))
    roof[:3, 1] = np.cross(roof[:3, 2], roof[:3, 0])
    sign = 1 if roof[0, 1] > 0 else -1
    taper = ((2.05 - .40) - (1.65 - .35)) / 1.35 * math.cos(slope)
    sky = [[(x, y * sign) for x, y in q] for q in panes(.69, .60, 1.25, .22, taper, .18)]
    front = panes(.74, .64, .78, .22)
    nose = frame((15.6 * s, 1.95 * s, 0), (0, 0, 1), (1, 0, 0))
    up = 1 if nose[1, 1] > 0 else -1
    front = [[(x, y * up) for x, y in q] for q in front]
    for m, holes, ring in ((roof, sky, [(x0, *command(x0)[7]), (x0, *command(x0)[0]), (x1, *command(x1)[0]), (x1, *command(x1)[7])]),
                           (nose, front, [(x1, *q) for q in command(x1)])):
        q = (np.array(ring) - m[:3, 3]) @ m[:3, :3]
        line = q[:, :2] if _ccw(q[:, :2]) else q[::-1, :2]
        if m is nose:
            line = np.array([(x, y if y * up > -.45 * s else -.45 * s * up) for x, y in line])
            keep = [i for i in range(len(line)) if np.linalg.norm(line[i] - line[i - 1]) > 1e-3]
            line = line[keep]
        grown = [inset(h if _ccw(h) else h[::-1], -.09) for h in holes]
        b.add(plate(inset(line, .0), .195, .02, holes=grown), 'hull', m @ move(0, 0, -.14), wear=.12)
        b.add((np.column_stack([line, np.full(len(line), -.13)]), [tuple(range(len(line)))], None), 'black', m)
        for h in holes:
            pane(b, m, h, rim=.12, light=BRIDGE_LIGHT)
    for w in L['commandWindows']:
        m = np.eye(4)
        m[:3] = np.array(w['matrix']).reshape(3, 4)
        m[:3, 3] *= s
        opening = [(x * s, y * s) for x, y in w['opening']]
        side = w['side']
        j = {('side', -1): 5, ('chamfer', -1): 6, ('chamfer', 1): 0, ('side', 1): 1}[w['face'], side]
        ring = [(x0, *command(x0)[j]), (x1, *command(x1)[j]), (x1, *command(x1)[(j + 1) % 8]), (x0, *command(x0)[(j + 1) % 8])]
        if w['face'] == 'side':
            # The plate ends inside the thickness of the bow's armour: any lower and it hangs into the pocket below the window.
            sill = {x0: 4.33, x1: 3.50}
            ring = [(x, max(y, sill[x]), z) for x, y, z in ring]
        q = (np.array(ring) - m[:3, 3]) @ m[:3, :3]
        line = q[:, :2] if _ccw(q[:, :2]) else q[::-1, :2]
        o = opening if _ccw(opening) else opening[::-1]
        b.add(plate(inset(line, .0), .195, .02, holes=[inset(o, -.09)]), 'hull', m @ move(0, 0, -.14), wear=.12)
        b.add((np.column_stack([line, np.full(len(line), -.13)]), [tuple(range(len(line)))], None), 'black', m)
        pane(b, m, o, rim=.12, light=BRIDGE_LIGHT)



# ------------------------------------------------------------------ equipment
def panel(b, m, outline, top, base, finish, holes=(), cell=.7, edge=.03, corner=0, **more):
    """A flat plate with points across its face, seated by a frame."""
    sheet(b, lambda p, q, h: m[:3, 3] + m[:3, :3] @ A(p, q, h), outline, top, base, finish, holes, corner=corner, edge=edge, cell=cell, **more)


def casing(b, m, wide=1.25, cut=.30, lid=.50):
    """The white box: a cast housing with one lid."""
    b.add(plate(rect(1.45, wide, cut), .50, .14 if wide > 1 else .10), 'patch', m @ move(0, 0, .03), dirt=.12)
    b.add(plate(rect(.62, lid, .1), .04, .012), 'patch', m @ move(0, 0, .52))


def fitting(b, at, r):
    """A flange with its union nut."""
    b.add(drum(.06, r * 1.55, .012, 16), 'iron', at)
    b.add(drum(.05, r * 1.28, .010, 6, start=.055), 'steel', at)


def junction(b, m, side):
    """Where the bow's lines meet, in its pocket beside the bridge: the white box with a white main and an ochre return.
    Aft they come along the plate on two clips, from the frame in the open joint where the hull's service lines run;
    forward they go in through the armour. A thin feed dives to the hull at either end. Turned parts and pipe only: they
    take no turn at the dice, so every other plate keeps its own scratches."""
    # The pocket is 1.08 m wide and follows the taper of the bow: turned with it, the box stands clear by 12 cm on both sides.
    casing(b, m @ turn('z', side * 1.9), .86, .14, .38)
    plate_, frame_ = SKIN + .30, .165                   # the faces of the armour and of the frame, seen from this seat
    for aft in (False, True):
        q = m @ turn('z', 180 if aft else 0)
        for y, z, r, far, finish in ((.125, .25, .09, 1.80, 'patch'), (-.085, .21, .05, 1.55, 'ochre')):
            y *= side
            over, end, face = plate_ + r + .06, 3.10 if aft else far, frame_ if aft else plate_
            b.add(tube([(.60, y, z), (.88, y, z), (1.20, y, over), (end, y, over), (end, y, face - .08)], r, 14 if r > .07 else 10, 'paint', r * 1.9, 4, False),
                  finish, q, dirt=.16, wear=.12, tint=.86 if finish == 'patch' else .92)
            for at in (q @ move(.715, y, z), q @ move(end, y, face - .03) @ UP):
                fitting(b, at, r)
            for x in (1.62, 2.42) if aft else ():
                b.add(drum(.08, r + .022, .008, 14, start=x), 'iron', q @ move(0, y, over))
                b.add(drum(.10, .045, .008, 10, start=-.03), 'iron', q @ move(x + .04, y, plate_) @ UP)
        b.add(tube([(.60, -.225 * side, .27), (.93, -.225 * side, .27), (.93, -.225 * side, -.40)], .036, 8, 'metal', .08, 4, False), 'copper', q)
        b.add(drum(.05, .054, .010, 12, start=.715), 'iron', q @ move(0, -.225 * side, .27))


def low_junction(b, m, side, line):
    """The second box, under the bow in the open groove between the plates: at either end a steel elbow and a copper feed
    dive to the hull, and an ochre return runs on along the groove, forward to `line` (the end of the groove's own ochre
    pipe), aft into the frame. Turned parts and pipe only, for the same reason as above."""
    # The groove runs 2.8 degrees off the box's seat: turned with it, the box stands clear by 13 cm on both sides.
    casing(b, m @ move(0, side * .035, 0) @ turn('z', side * -2.8))
    floor = -.25                                        # the bare hull, seen from this seat
    for aft in (False, True):
        q = m @ turn('z', 180 if aft else 0)
        for y, z, r, x, finish in ((.15, .30, .105, 1.0, 'steel'), (-.265, .29, .045, .93, 'copper')):
            b.add(tube([(.60, y * side, z), (x, y * side, z), (x, y * side, floor - .12)], r, 12 if r > .1 else 8, 'metal', r * 1.9, 5, False), finish, q, dirt=.05)
            fitting(b, q @ move(.715, y * side, z), r)
            b.add(drum(.06, r * 1.5, .010, 14, start=-.03), 'iron', q @ move(x, y * side, floor) @ UP)
        y, r = -.10 * side, .065
        x1, y1, z1 = (2.98, y, .02) if aft else line
        b.add(tube([(.60, y, .22), (1.05, y, .22), (1.42, y1, z1), (x1, y1, z1)], r, 10, 'paint', .16, 4, False), 'ochre', q, dirt=.05, wear=.1)
        fitting(b, q @ move(.715, y, .22), r)
        # The collar on the first straight, the clip on the long one, and the bush where the pipe leaves the groove.
        b.add(drum(.09, r * 1.45, .012, 14, start=.90), 'rubber', q @ move(0, y, .22))
        b.add(drum(.08, r + .022, .008, 14, start=1.96), 'iron', q @ move(0, y1, z1))
        b.add(drum(z1 - floor, .04, .008, 10, start=-.02), 'iron', q @ move(2.0, y1, floor) @ UP)
        b.add(drum(.12, r * 1.6, .012, 14, start=2.78 if aft else x1 - .10), 'rubber' if aft else 'iron', q @ move(0, y1, z1))


def quad(b, m):
    """Attitude thrusters: four bells on one pod, each pointing clear of the hull."""
    b.add(plate(rect(2.5, 2.1, .5), .05, .02), 'iron', m, dirt=.35)
    casing(b, m)
    bell = [(0, .08), (.08, .08), (.13, .10), (.24, .165), (.36, .20), (.36, .175), (.24, .14), (.14, .08), (.10, .05), (.10, 0)]
    for a, tip in ((0, 0), (180, 0), (90, 18), (-90, 18)):
        q = m @ move(0, 0, .32) @ turn('z', a) @ move(.66 if a % 180 == 0 else .56, 0, 0) @ turn('y', -tip)
        b.add(drum(.20, .15, .02, 12, start=-.06), 'iron', q)
        b.add(lathe(bell, 16), 'bell', q @ move(.12, 0, 0), dirt=.2)


def door(b, side):
    """Cargo door: a thick leaf in a bolted coaming, dogs down one edge, hinges down the other, a man-sized door in its corner."""
    m = frame((4. * S, .02 * S, side * PRESS.flat(4. * S, 1.5)[0][1]), (side, 0, 0), (0, 0, side))
    b.add(plate(rect(4.56, 6.18, .60), .62, .05, holes=[rect(3.62, 5.30, .46)]), 'iron', m @ move(0, 0, -.46), wear=.15)
    b.add(plate(rect(3.70, 5.40, .4), .02, .005), 'rubber', m @ move(0, 0, -.30))
    panel(b, m, rect(3.48, 5.16, .42), .10, -.28, 'hull', wear=.03, tint=1.02)
    b.add(plate(rect(3.48, 5.16, .42), .10, .03, holes=[rect(2.86, 4.52, .30)]), 'hull', m @ move(0, 0, .095), wear=.12, tint=1.04)
    for y in (1.05,):
        b.add(box(2.90, .26, .11, .03), 'hull', m @ move(0, y, .095), wear=.12, tint=1.04)
    b.add(box(.26, 1.2, .11, .03), 'hull', m @ move(-.45, 1.65, .095), wear=.12, tint=1.04)
    for x, y in around(4.56, 6.18, 1.05, .235, .60):
        b.add(lug(.055), 'steel', m @ move(x, y, .16) @ UP)
    for y in (-1.75, 0, 1.75):
        b.add(box(1.05, .40, .13, .03), 'steel', m @ move(-1.62, y, .17))
        b.add(drum(.78, .15, .02, 12, start=-.39), 'iron', m @ move(-2.02, y, .27) @ turn('z', 90))
        b.add(drum(.90, .07, .01, 10, start=-.45), 'bright', m @ move(-2.02, y, .27) @ turn('z', 90))
        b.add(box(.74, .34, .14, .03), 'steel', m @ move(1.86, y, .15))
        b.add(drum(.44, .09, .015, 10, start=-.22), 'bright', m @ move(1.70, y, .33) @ turn('z', 90))
    # The small door: 1.2 by 1.86 m, with a sill to stand on.
    p = m @ move(.74, -1.24, .10)
    b.add(plate(rect(1.50, 2.18, .24), .17, .03, holes=[rect(1.26, 1.92, .18)]), 'iron', p, wear=.1)
    b.add(plate(rect(1.20, 1.86, .17), .12, .03, holes=[circle(.15, 16, (0, .52))]), 'patch', p, wear=.08)
    b.add((np.array([(*q, .03) for q in circle(.16, 16, (0, .52))]), [tuple(range(16))], [np.full((16, 2), [100., 380.])]), 'glass', p)
    b.add(torus(.18, .026, 18, 6), 'steel', p @ move(0, .52, .125) @ UP)
    wheel(b, p @ move(.22, -.12, .12), .15)
    for y in (-.6, .6):
        b.add(drum(.26, .045, .008, 8, start=-.13), 'steel', p @ move(-.66, y, .17) @ turn('z', 90))
    for x in (-.90, .90):
        b.add(tube([(x, -.45, -.03), (x, -.45, .20), (x, .62, .20), (x, .62, -.03)], .024, 6, 'paint', .06, 2, False), 'ochre', p, wear=.25)
    b.add(box(1.56, .07, .46, .015), 'iron', p @ move(0, -1.17, 0), band='paint')
    b.add(box(1.50, .10, .02, .004), 'ochre', p @ move(0, -1.17, .455), band='hazard')
    lamp(b, p @ move(0, 1.36, 0), .10)


def cooling(b, m, w, h, n, fins, deep=.34):
    """Radiator block behind a cut-out: cores side by side between two headers."""
    b.add(box(w + .1, h + .1, .06, .01), 'black', m @ move(0, 0, -.52))
    cw = w / n
    for i in range(n):
        q = m @ move((i + .5) * cw - w / 2, 0, -.46)
        b.add(box(cw * .90, h * .97, .16, .02), 'dark', q)
        for k in range(fins):
            y = ((k + .5) / fins - .5) * h * .90
            b.add(box(cw * .80, h * .9 / fins * .34, deep, .008), 'iron', q @ move(0, y, .10) @ turn('x', 14), dirt=-.05)
        for x in (-1, 1):
            b.add(box(.09, h * .97, deep + .12, .015), 'steel', q @ move(x * cw * .43, 0, .02))
    for y in (-1, 1):
        b.add(tube([(-w / 2, y * h * .455, -.10), (w / 2, y * h * .455, -.10)], .10, 8, caps=False), 'steel', m)


def tanks(b):
    s = S
    x, r, half = -12.65 * s, .70 * s, 2.55 * s
    prof = [(-half, 0), (-half, r * .42), (-half + .10, r * .62), (-half + .34, r * .84), (-half + .72, r * .97), (-half + 1.05, r)]
    prof += [(-1.5, r), (1.5, r)] + [(-p, q) for p, q in prof[::-1]]
    for up in (1, -1):
        turnover = np.diag([1., up, up, 1.]) if up < 0 else np.eye(4)
        for z in (-1.7 * s, 0, 1.7 * s):
            m = turnover @ move(x, 5.50 * s, z)
            b.add(lathe(prof, 28, 'paint'), 'patch', m, dirt=.04, wear=.05)
            for c in (-half + 1.05, half - 1.05, 0):
                b.add(lathe([(c - .05, r), (c - .035, r + .018), (c + .035, r + .018), (c + .05, r)], 28), 'steel', m)
            for c in (-1.7 * s, 1.7 * s):
                b.add(lathe([(c - .17, r), (c - .16, r + .055), (c + .16, r + .055), (c + .17, r)], 28), 'iron', m)
                b.add(box(.40, .42, .16, .03), 'steel', m @ move(c, 0, r) @ turn('x', 0))
                top = m[1, 3] * up
                floor = octagon(x + c)[0][0] + SKIN
                # Cradle: a shaped web under the strap, standing on a bolted foot.
                web = [(-1.05, floor), (1.05, floor), (1.76, 5.5 * s - r * .66), *[((r + .05) * math.cos(a), 5.5 * s + (r + .05) * math.sin(a)) for a in np.linspace(math.radians(-34), math.radians(-146), 11)], (-1.76, 5.5 * s - r * .66)]
                q = np.array([[0, 0, 1, x + c - .10], [0, 1, 0, 0], [-1, 0, 0, z], [0, 0, 0, 1.]])
                b.add(plate(web, .20, .02, closed=True), 'iron', turnover @ q)
                b.add(box(.74, 2.50, .10, .02), 'steel', turnover @ np.array([[1, 0, 0, x + c], [0, 0, 1, floor - .02], [0, -1, 0, z], [0, 0, 0, 1.]]))
                for dx in (-.26, .26):
                    for dz in (-1.08, 1.08):
                        b.add(lug(.06), 'steel', turnover @ move(x + c + dx, floor + .08, z + dz) @ turn('z', 90))
                del top
            # Feed: from the aft end down through the engine frame.
            y0 = 5.5 * s
            b.add(drum(.30, .30, .03, 14, start=-half - .26), 'steel', m)
            b.add(tube([(x - half - .2, y0, z), (x - half - .85, y0, z), (x - half - .85, 4.35 * s, z)], .13, 10, 'metal', .5, 4, False), 'steel', turnover, dirt=.05)
            b.add(drum(.16, .24, .02, 14, start=-.08), 'iron', turnover @ move(x - half - .85, 5.05 * s, z) @ turn('z', 90))
            b.add(drum(.24, .34, .03, 14, start=0), 'iron', turnover @ move(x - half - .85, 4.62 * s, z) @ turn('z', 90))


def aerial(b, x, z, r, tilt, height=1.35):
    """Steerable dish: turntable, yoke, trunnion, drive."""
    y = PRESS.flat(x, 7.5)[0][0] + SKIN
    m = np.array([[1, 0, 0, x], [0, 0, 1, y], [0, -1, 0, z], [0, 0, 0, 1.]])
    k = r / 1.8
    b.add(plate(circle(.95 * k, 20), .07, .02), 'iron', m)
    for q in circle(.80 * k, 8):
        b.add(lug(.045 * k), 'steel', m @ move(*q, .07) @ UP)
    b.add(lathe([(.06, .66 * k), (.24 * k, .62 * k), (.26 * k, .70 * k), (.42 * k, .70 * k), (.44 * k, .62 * k), (.44 * k, 0)], 20), 'steel', m @ UP)
    h = height * k
    cheek = [(-.42 * k, 0), (.42 * k, 0), (.17 * k, h), (0, h + .16 * k), (-.17 * k, h)]
    for side in (-1, 1):
        b.add(plate(cheek, .10 * k, .015 * k, closed=True), 'hull', m @ move(side * .46 * k - .05 * k, 0, .42 * k) @ np.array([[0, 0, 1, 0], [1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1.]]))
    c = m @ move(0, 0, .42 * k + h)
    b.add(drum(1.2 * k, .11 * k, .01, 14, start=-.6 * k), 'steel', c)
    b.add(box(.30 * k, .34 * k, .42 * k, .03 * k, True), 'dark', c @ move(.70 * k, 0, 0))
    d = c @ turn('x', -math.degrees(tilt))
    b.add(box(.62 * k, .40 * k, .40 * k, .04 * k, True), 'iron', d)
    dish(b, d @ move(0, 0, .22 * k + .16 * r), r, r * .30)


def machinery():
    b = Body('machinery', seed=23)
    s = S
    for side in (1, -1):
        door(b, side)
        k = (lambda u: u) if side > 0 else (lambda u: 7 - u)
        q = PRESS.seat(-13.71 * s, k(1.25), 0)
        cooling(b, q, 2.58 * s - .16, .44 * 9.65 - .16, 4, 15)
        q = BOW.seat(11.8 * s, k(1.5), 0)
        cooling(b, q, 1.90 * s - .16, .76 * float(BOW.widths(11.8 * s)[1]) - .16, 3, 18)
        # Spare lubrication and coolant bottles for the bearing, in their own bay beside it.
        q = PRESS.seat(-5.70 * s, k(1.43), 0)
        w, h = 2.56 * s, .46 * float(PRESS.widths(-5.7 * s)[1])
        b.add(box(w, h, .05, .01), 'black', q @ move(0, 0, -.60))
        for i in range(5):
            c = q @ move((i - 2) * w / 5.3, 0, -.24) @ turn('z', 90)
            b.add(lathe([(-h * .40, 0), (-h * .40, .16), (-h * .34, .36), (-h * .28, .43), (h * .28, .43), (h * .34, .36), (h * .40, .16), (h * .40, 0)], 16, 'paint'), 'ochre' if i == 2 else 'patch', c)
            for e in (-.17, .17):
                b.add(lathe([(h * e - .05, .43), (h * e - .05, .465), (h * e + .05, .465), (h * e + .05, .43)], 16), 'iron', c)
            b.add(tube([(h * .38, 0, 0), (h * .47, 0, 0), (h * .47, 0, -.3)], .05, 6, caps=False), 'steel', c)
        junction(b, BOW.seat(14.52 * s, k(.51), -.30), side)
        low, end = BOW.seat(14.52 * s, k(2.5), -.34), 15.4 * s
        line = np.linalg.inv(low) @ np.append(BOW.point(end, k(2.5) - side * .05 / float(BOW.widths(end)[2]), -.34), 1)
        low_junction(b, low, side, tuple(line[:3]))
        for u in (.80, 2.20):
            quad(b, PRESS.seat(-13.9 * s, k(u), SKIN))
    tanks(b)
    aerial(b, 6.9 * s, .55 * s, 1.82, .5)
    aerial(b, 8.15 * s, -1.0 * s, .94, .5)
    return b


# ----------------------------------------------------------------- engines
ENGINES = [e['position'] for e in L['engines']]


def stern(b):
    """Thrust frame: a thick dark collar, a plate with seven openings, box beams that carry the push into the hull."""
    s = S
    ring = [tuple(q) for q in ring_offset(octagon(-15.5 * s), .16)]
    tail = Shell(lambda x: ring, .7)
    lining(b, Shell(lambda x: ring, .7), -16.6, -15.45, -.5, 'ribs')
    for k in ((6, 8), (0, 2), (2, 4), (4, 6)):
        line = slab(tail, -16.68, -15.50, *k, (.5, .2, .2, .5))
        armour(b, tail, line, .16, -.54, finish='dark', edge=.06, wear=.03)
        lugs(b, tail, line, .16, .09, 5.0, .42)
    x = -16.7 * s
    face = inset(np.array([(-z, y) for y, z in ring]), .30)
    m = frame((x, 0, 0), (0, 0, -1), (-1, 0, 0))
    face = ((np.array([(x, y, z) for y, z in ring]) - m[:3, 3]) @ m[:3, :3])[:, :2]
    face = face if _ccw(face) else face[::-1]
    holes = [circle((4.75 if i == 0 else 3.05), 40, tuple(((A(x, e[1] * s, e[2] * s) - m[:3, 3]) @ m[:3, :3])[:2])) for i, e in enumerate(ENGINES)]
    sheet(b, lambda p, q, h: m[:3, 3] + m[:3, :3] @ A(p, q, h), [tuple(q) for q in inset(face, .25)], .0, -.35, 'dark', holes, corner=.05, edge=.08, cell=3.2, dirt=.25)
    b.add((np.column_stack([inset(face, .3), np.full(8, -1.5)]), [tuple(range(8))], None), 'black', m)
    for i, e in enumerate(ENGINES):
        c = m @ move(*((A(x, e[1] * s, e[2] * s) - m[:3, 3]) @ m[:3, :3])[:2], 0)
        r = 4.75 if i == 0 else 3.05
        b.add(lathe([(-.30, r - .02), (.05, r - .02), (.20, r + .10), (.20, r + .42), (.12, r + .50), (0, r + .50)][::-1], 48), 'iron', c @ UP, dirt=.1)
        n = 24 if i == 0 else 18
        for q in circle(r + .27, n):
            b.add(lug(.075, 6), 'steel', c @ move(*q, .19) @ UP)
        if i:
            d = unit(A(*c[:3, 3]) - A(x, 0, 0))
            inner, outer = A(x, 0, 0) + d * 5.4, c[:3, 3] - d * 3.65
            length = float(np.linalg.norm(outer - inner))
            q = frame((inner + outer) / 2, d, (-1, 0, 0))
            for v in (-.55, .55):
                b.add(box(length, .30, .42, .04), 'iron', q @ move(0, v, 0))
            for t in np.linspace(-.35, .35, max(2, round(length / 1.6))):
                b.add(box(.16, .95, .26, .02), 'iron', q @ move(length * t, 0, 0))
            b.add(tube([(-length / 2, 0, .14), (length / 2, 0, .14)], .11, 8, caps=False), 'ochre', q)


def curve(points, xs):
    """Smooth monotone curve through a bell's control points."""
    x, y = np.array([p[0] for p in points], float), np.array([p[1] for p in points], float)
    d = np.diff(y) / np.diff(x)
    t = np.r_[d[0], [2 * a * b / (a + b) if a * b > 0 else 0 for a, b in zip(d, d[1:])], d[-1]]
    out = []
    for q in xs:
        i = min(max(np.searchsorted(x, q) - 1, 0), len(d) - 1)
        h = x[i + 1] - x[i]
        w = (q - x[i]) / h
        out.append((2 * w ** 3 - 3 * w * w + 1) * y[i] + (w ** 3 - 2 * w * w + w) * h * t[i] + (-2 * w ** 3 + 3 * w * w) * y[i + 1] + (w ** 3 - w * w) * h * t[i + 1])
    return np.array(out)


def engine(name, r, length, seg, big):
    """Bell of brazed tubes held by bands, a powerhead with two pumps, a gimbal with two actuators. +x is forward; the lip is aft."""
    b = Body(name, seed=5 + big)
    s = S
    x0, r, L_ = -1.2 * s, r * s, length * s
    ctrl = [(0, .34), (.55 * s, .335), (1.05 * s, .47), (1.65 * s, .66), (1.65 * s + (L_ - 1.65 * s) * .25, .79), (1.65 * s + (L_ - 1.65 * s) * .6, .92), (L_, 1.)]
    q = np.r_[np.linspace(0, .55, 3) * s, .55 * s + (L_ - .55 * s) * np.linspace(0, 1, 13)[1:] ** 1.25]
    R = curve([(a, v * r) for a, v in ctrl], q)
    at = lambda d: float(curve([(a, v * r) for a, v in ctrl], [d])[0])
    tubes_ = 260 if big else 170
    heat = [(.86, .84, .98), (.92, .80, .84), (1.08, .90, .74), (1.06, .95, .82), (1, .96, .90)]
    prof = [(x0 - a, v) for a, v in zip(q, R)]
    shape = lathe(prof[::-1], seg, 'tubes', tubes_)
    rows = len(prof) - 1
    tint = []
    for k in range(rows):
        t = 1 - (k + .5) / rows
        c = np.array(heat)
        w = t * (len(c) - 1)
        i = min(int(w), len(c) - 2)
        tint += [tuple(c[i] + (c[i + 1] - c[i]) * (w - i))] * seg
    # `lathe` lists the rows from the lip forward, `heat` runs from the throat aft.
    b.add(shape, 'bell', tint=tint, dirt=.05)
    # The throat narrows to the ignition ring and the hot disc of the working model, which stay lit inside this bell.
    ease = lambda a: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (a - .60 * s) / (.75 * s))))
    inner = [(x0 - .40 * s, 0), (x0 - .40 * s, r * .262)] + [(x0 - a, r * .262 + (v - .10 - r * .262) * ease(a)) for a, v in zip(q[2:], R[2:])]
    glow = [1, 1] + [max(0, 1 - i / 4.) ** 2 for i in range(len(inner) - 2)]
    shape = lathe(inner, seg, 'metal')
    glows = [np.ones(3) if inner[k][1] == 0 else np.array([glow[k], glow[k + 1], glow[k + 1], glow[k]])[::-1] for k in range(len(inner) - 1) for _ in range(seg)]
    b.add(shape, 'bell', tint=.62, dirt=.45, glow=glows)
    lip = x0 - L_
    b.add(lathe([(lip + .25, r - .01), (lip + .25, r - .17), (lip - .02, r - .16), (lip - .10, r - .02), (lip - .10, r + .16), (lip + .02, r + .24), (lip + .34, r + .20), (lip + .42, r - .06)][::-1], seg), 'steel', dirt=.2)
    for i in range(7 if big else 5):
        d = .95 * s + (L_ - 1.6 * s) * ((i + .3) / (7 if big else 5)) ** 1.05
        v, w = at(d), .13 if big else .10
        x = x0 - d
        b.add(lathe([(x - w, v + .01), (x - w, v + .15), (x + w, at(d - w) + .15), (x + w, at(d - w) + .01)], seg), 'steel', dirt=.12)
    # Coolant mains run down the bell, clipped at every band.
    for a in (35, 155, 275):
        path = [(x0 - d, *(np.array([math.cos(math.radians(a)), math.sin(math.radians(a))]) * (at(d) + .32))) for d in np.linspace(.35 * s, L_ - .25, 9)]
        b.add(tube(path, .13 if big else .10, 8, 'metal', 3., 1), 'steel', dirt=.1)
    # Powerhead.
    c = r * .47
    b.add(lathe([(x0 - .35 * s, r * .36), (x0 + .02, r * .345), (x0 + .10, r * .46), (x0 + .32, r * .46), (x0 + .36, c * .92), (x0 + 1.15, c), (x0 + 1.22, c * 1.12), (x0 + 1.45, c * 1.12), (x0 + 1.50, c * .96), (x0 + 1.95, c * .72), (x0 + 2.2, c * .40), (x0 + 2.6, c * .34), (x0 + 2.6, 0)], 32), 'steel', dirt=.12)
    for p in range(20):
        a = p * math.tau / 20
        b.add(lug(.06, 6), 'bright', move(x0 + 1.47, c * 1.06 * math.cos(a), c * 1.06 * math.sin(a)))
    b.add(torus(r * .50, r * .062, 40, 10, centre=x0 - .20 * s), 'steel', dirt=.1)
    for i in range(8):
        a = math.radians(i * 45 + 10)
        b.add(tube([(x0 - .20 * s, r * .33 * math.cos(a), r * .33 * math.sin(a)), (x0 - .20 * s, r * .47 * math.cos(a), r * .47 * math.sin(a))], r * .028, 6, caps=False), 'iron')
    for a in (20, 200):
        k = np.eye(4)
        k[1:3, 1:3] = turn('x', a)[1:3, 1:3]
        p = r * .74
        pump = k @ move(x0 + .30, p, 0)
        b.add(lathe([(-.95, 0), (-.95, r * .085), (-.70, r * .12), (-.55, r * .165), (.05, r * .165), (.12, r * .20), (.40, r * .20), (.48, r * .15), (.95, r * .13), (1.05, r * .10), (1.05, 0)], 20), 'iron', pump, dirt=.08)
        b.add(torus(r * .175, r * .055, 24, 8, centre=.27), 'steel', pump)
        for e in (-.36, .72):
            b.add(lathe([(e - .05, r * .11), (e - .05, r * .185), (e + .05, r * .185), (e + .05, r * .11)], 20), 'bright', pump)
        # Suction from the hull through a bellows, delivery to the dome, turbine exhaust into the manifold.
        b.add(tube([(1.0, 0, 0), (1.9, 0, 0)], r * .075, 14, 'tubes', caps=False), 'steel', pump)
        b.add(tube([(.27, -r * .10, r * .16), (.9, -r * .20, r * .16), (1.35, -r * .42, r * .08), (1.45, -r * .56, 0)], r * .042, 10, 'metal', r * .10, 4), 'steel', pump)
        b.add(tube([(-.9, 0, 0), (-1.25, 0, 0), (-1.25, -r * .18, 0), (-.82, -r * .24, 0)], r * .055, 12, 'metal', r * .10, 4), 'copper', pump, dirt=.15)
        b.add(box(.62, r * .13, r * .10, .02), 'iron', pump @ move(-.15, -r * .26, -r * .05))
    # Thrust goes through four pinned frames; two actuators swing the bell.
    for a in (65, 155, 245, 335):
        k = np.eye(4)
        k[1:3, 1:3] = turn('x', a)[1:3, 1:3]
        foot = (x0 + 2.45, r * .80, 0)
        for z in (-r * .13, r * .13):
            strut(b, (k @ A(foot[0], foot[1], z, 1))[:3], (k @ A(x0 + 1.34, c * 1.06, z * .35, 1))[:3], r * .034, 'steel', 8)
        b.add(box(r * .16, r * .44, .20, .03), 'iron', k @ frame((x0 + 2.55, r * .80, 0), (0, 1, 0), (-1, 0, 0)))
    for a in (110, 290):
        k = np.eye(4)
        k[1:3, 1:3] = turn('x', a)[1:3, 1:3]
        p, e = (k @ A(x0 + 2.35, r * .86, 0, 1))[:3], (k @ A(x0 - .98 * s, at(.98 * s) + .24, 0, 1))[:3]
        d = unit(e - p)
        n = float(np.linalg.norm(e - p))
        b.add(lathe([(0, 0), (0, r * .030), (.3, r * .030), (.32, r * .058), (n * .62, r * .058), (n * .63, r * .046), (n * .66, r * .046), (n * .66, 0)], 14), 'iron', along(p, e))
        b.add(drum(n * .42, r * .032, .01, 12, start=n * .58), 'bright', along(p, e), dirt=-.2)
        # The rod ends in an eye on a pin, the pin sits in a bracket on the first band of the bell.
        q = frame(e, d, k[:3, 1])
        b.add(drum(r * .15, r * .050, .02, 12, start=-r * .075), 'iron', q @ turn('z', 90))
        b.add(box(r * .13, r * .15, .23, .03), 'iron', q @ move(0, 0, -.255))
    return b


# ------------------------------------------------------------- what turns
HUB_R, HUB_HALF = 3.72 * S, 1.825 * S
RING_R, RAIL_X, SPAR_X, PIN_R = L['mount']['ringRadius'], 2.15, 1.75 * S, L['mount']['supportRadius']


def about(angle):
    """Turn a part round the ship's axis: 0 is straight up (+y)."""
    return turn('x', angle)


def bearing(b):
    """Fixed half of the joint, on the hull: two housings, their roller blocks and the drive motors."""
    s = S
    for c, d in ((-3.60 * s, 1), (.40 * s, -1)):
        b.add(lathe([(c - .95, 6.9), (c - .95, 9.0), (c - .70, 9.75), (c + .25, 9.95), (c + .38, 9.80), (c + .38, 6.9)] if d > 0 else [(c - .38, 6.9), (c - .38, 9.80), (c - .25, 9.95), (c + .70, 9.75), (c + .95, 9.0), (c + .95, 6.9)], 72), 'iron', dirt=.08)
        b.add(lathe([(c - .16, 9.9), (c - .16, 10.12), (c + .16, 10.12), (c + .16, 9.9)], 72), 'bright')
        for i in range(16):
            m = about(i * 22.5 + 11.25) @ move(c + d * -.28, 9.80, 0) @ turn('x', -90)
            motor = i % 4 == 2
            b.add(box(1.0, 1.25 if not motor else 1.7, .48, .07), 'patch' if not motor else 'dark', m, dirt=.1)
            b.add(plate(rect(.70, .85, .1), .04, .012), 'patch' if not motor else 'dark', m @ move(0, 0, .48), tint=1.05)
            for x in (-.38, .38):
                for y in (-.50, .50):
                    b.add(lug(.05, 6), 'steel', m @ move(x, y, .48) @ UP)
            if motor:
                b.add(drum(1.25, .36, .05, 18, start=-.62 - d * .55), 'ochre', m @ move(0, 0, .62))
                b.add(tube([(-d * .2, .5, .3), (-d * .75, .62, .3), (-d * 1.05, .62, -.3)], .07, 6), 'rubber', m)


def hub():
    """Turning half: a drum between two races, load keys all round, three seats for the spokes."""
    b = Body('hub', seed=31)
    h = HUB_HALF
    b.add(lathe([(-h, 8.7), (-h, 10.05), (-h + .10, 10.22), (-h + .52, 10.22), (-h + .62, 10.05), (-h + .74, 9.52), (h - .74, 9.52), (h - .62, 10.05), (h - .52, 10.22), (h - .10, 10.22), (h, 10.05), (h, 8.7)], 72), 'iron', dirt=.08)
    for i in range(48):
        for x in (-h + .31, h - .31):
            b.add(lug(.075, 6), 'steel', about(i * 7.5 + 2) @ move(x, 10.21, 0) @ turn('z', 90))
    for i in range(24):
        a = i * 15
        if min(abs((a - k * 120 + 180) % 360 - 180) for k in range(3)) < 8:
            continue
        m = about(a) @ move(0, 9.50, 0) @ turn('x', -90)
        b.add(plate(rect(6.4, .95, .22), .40, .06), 'ochre', m, wear=.22, dirt=.1)
        for x in (-2.75, -.95, .95, 2.75):
            b.add(lug(.085, 6), 'steel', m @ move(x, 0, .39) @ UP)
        b.add(box(5.2, .34, .16, .03), 'dark', about(a + 7.5) @ move(0, 9.50, 0) @ turn('x', -90))
    for k in range(3):
        m = about(k * 120) @ move(0, 9.45, 0) @ turn('x', -90)
        for x in (-3.05, 3.05):
            b.add(box(3.2, 3.1, .62, .10), 'iron', m @ move(x, 0, 0), dirt=.05)
        b.add(box(3.3, 2.9, 1.0, .12), 'hull', m, wear=.1)
        for x in (-SPAR_X + .35, SPAR_X - .35):
            for y in (-1.25, 1.25):
                b.add(lug(.11), 'steel', m @ move(x - math.copysign(1.0, x), y, .61) @ UP)
            for y in (-.62, .62):
                b.add(plate([(-.95, 0), (.95, 0), (.52, 1.05), (-.52, 1.05)], .20, .03, closed=True), 'steel', m @ move(math.copysign(3.95, x), y - .10, .55) @ np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]]))
    return b


def ring():
    """A third of the connecting ring: a walk-through tunnel braced between two rails."""
    b = Body('ring', seed=37)
    arc = (0, 120)
    p = lambda x, r, a: (x, r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
    b.add(torus(RING_R, .46, 40, 12, 'paint', arc=arc), 'habitat', wear=.05)
    for x in (-RAIL_X, RAIL_X):
        b.add(torus(RING_R, .17, 40, 8, arc=arc, centre=x), 'iron')
        b.add(torus(RING_R + .60, .075, 40, 6, arc=arc, centre=x), 'copper')
    for i in range(16):
        a = i * 7.5
        m = about(a) @ move(0, RING_R, 0)
        b.add(lathe([(-.11, .45), (-.11, .56), (.11, .56), (.11, .45)], 14), 'iron', m @ turn('y', 90))
        b.add(tube([(-RAIL_X, 0, 0), (-.5, 0, 0)], .085, 6, caps=False), 'steel', m)
        b.add(tube([(.5, 0, 0), (RAIL_X, 0, 0)], .085, 6, caps=False), 'steel', m)
        for x in (-RAIL_X, RAIL_X):
            b.add(box(.46, .46, .46, .06, True), 'iron', m @ move(x, 0, 0))
            b.add(box(.12, .62, .12, .02), 'iron', m @ move(x, .30, -.06))
        up = i % 2
        b.add(tube([p(-RAIL_X if up else RAIL_X, RING_R, a), p(-.42 if up else .42, RING_R, a + 6.0)], .06, 6, caps=False), 'steel')
        b.add(tube([p(.42 if up else -.42, RING_R, a + 1.5), p(RAIL_X if up else -RAIL_X, RING_R, a + 7.5)], .06, 6, caps=False), 'steel')
    return b


def spoke():
    """Two box spars take the pull; the shaft between them is only a lift and a ladder."""
    b = Body('spoke', seed=41)
    y0, y1 = 10.35, PIN_R
    n = y1 - y0
    up = lambda x, y, z=0: move(x, y, z) @ np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]])
    for x in (-SPAR_X, SPAR_X):
        b.add(box(.46, .78, n - 1.35, .05), 'iron', up(x, y0 + .15), dirt=.04)
        for k in range(2):
            length = (n - 1.9) / 2 - .16
            for z in (-1, 1):
                b.add(plate(rect(.60, length, .10), .12, .03), 'hull', move(x, y0 + .45 + length / 2 + k * (length + .16), z * .37) @ (np.eye(4) if z > 0 else turn('y', 180)), wear=.12)
        for y in (y0 - .05, y1 - .95):
            b.add(box(.86, 1.06, .34, .05), 'steel', up(x, y))
        b.add(plate([(-.40, 0), (.40, 0), (.34, .80), (.16, 1.02), (-.16, 1.02), (-.34, .80)], .52, .05, closed=True), 'steel', move(x, y1 - .72, -.26))
    bays = 4
    for k in range(bays + 1):
        y = y0 + .55 + k * (n - 2.0) / bays
        b.add(box(2 * SPAR_X - .4, .22, .26, .03, True), 'iron', move(0, y, 0))
        if k < bays:
            z = y + (n - 2.0) / bays
            for s_ in (-1, 1):
                strut(b, (s_ * (SPAR_X - .25), y + .15, 0), (s_ * 1.15, z - .15, 0), .085, 'steel', 8, False)
    shaft = [(-.98, -.42), (-.62, -.78), (.62, -.78), (.98, -.42), (.98, .42), (.62, .78), (-.62, .78), (-.98, .42)]
    m = up(0, y0 - .5)
    P = np.array([(x, y, z) for z in np.linspace(0, n + .15, 6) for x, y in shaft])
    F = [(8 * r + i, 8 * r + (i + 1) % 8, 8 * r + 8 + (i + 1) % 8, 8 * r + 8 + i) for r in range(5) for i in range(8)]
    b.add((P, F, None), 'habitat', m, wear=.02)
    grown = lambda k: [(x * k, y * k) for x, y in shaft]
    for z in np.linspace(.35, n - .3, 6):
        b.add(plate(grown(1.10), .16, .03, closed=True), 'iron', m @ move(0, 0, z))
    for x, r, f in ((-.55, .09, 'copper'), (-.30, .06, 'steel'), (.52, .10, 'rubber')):
        b.add(tube([(x, y0 - .4, .90), (x, y1 - .5, .90)], r, 7, caps=False), f)
        for y in np.linspace(y0 + .4, y1 - 1.2, 4):
            b.add(box(r * 3.2, .10, .20, .012), 'iron', move(x, y, .74))
    return b


# ------------------------------------------------------------- gravity section
ENV, WIN, MOUNT = L['envelope'], L['windows'], L['mount']
POD_Z, RIBS = MOUNT['centerZ'], (-11.50, -5.60, -.80, 2.64, 7.20, 11.80)
FRONT, BACK = -3.62, 6.18                               # outer faces of the two window walls


def section(x):
    """Cross-section of the gravity section about its own axis, drawn in towards both ends."""
    k = min(1, max(0, (abs(x) - 13.90) / 1.80))
    y, z, cy, cz = 7.02 - 1.75 * k, (BACK - FRONT) / 2 - .12 - 1.15 * k, 1.75 - .30 * k, 1.55 - .25 * k
    return [(q[0], q[1]) for q in ((y, z - cz), (y - cy, z), (-y + cy, z), (-y, z - cz), (-y, -z + cz), (-y + cy, -z), (y - cy, -z), (y, -z + cz))]


POD = Shell(section, .55, (-13.90, 13.90))
MID_Z = (FRONT + BACK) / 2


def pod():
    """Three decks behind four long plates. Only the joint at each end shows; the frames in between stay under the skin."""
    b = Body('pod', seed=53)
    b.cuts = 1
    c = Body('pod', seed=53)                             # drawn about its own axis, then moved
    ribs = [-13.62, 13.62]
    w = lambda x, j: float(POD.widths(x)[j])
    y_u = lambda y, x=0.: 1 + (section(x)[1][0] - y) / w(x, 1)        # height on the rear wall
    y_f = lambda y, x=0.: 5 + (y - section(x)[4][0] - 1.75) / w(x, 5)  # height on the window wall
    for x0, x1 in zip(ribs, ribs[1:]):
        lining(c, POD, x0 / S, x1 / S, -.52, 'ribs2', facets=(0, 2, 3, 4, 5, 6, 7))
    # The rear wall is deep: its inner plate is cut through for the windows too.
    deep = []
    for q in WIN:
        if q['face'] == 'rear':
            dx, du = q['width'] / 2 + .17, (q['height'] / 2 + .17) / w(0, 1)
            deep.append([(q['x'] - dx, y_u(q['y']) - du), (q['x'] + dx, y_u(q['y']) - du), (q['x'] + dx, y_u(q['y']) + du), (q['x'] - dx, y_u(q['y']) + du)])
    armour(c, POD, [(ribs[0], .97), (ribs[-1], .97), (ribs[-1], 2.03), (ribs[0], 2.03)], -.50, -.58, holes=deep, finish='dark', cell=3.0, corner=0)
    for x in ribs:
        hoop(c, section, [(x - .24, -.6), (x - .24, .17), (x - .19, .24), (x + .19, .24), (x + .24, .17), (x + .24, -.6)], 'iron', 'metal', dirt=.04)
        for j in range(8):
            for t in (.10, .90):
                c.add(lug(.075, 6), 'steel', POD.seat(x, j + t, .235) @ UP)
    # One plate from rib to rib, folded round the floor edge and the roof edge; windows are cut in it.
    top, low = 7.28, 4.80
    for i, (x0, x1) in enumerate(zip(ribs[:-1], ribs[1:])):
        a, e = x0 + .30, x1 - .30
        k = .32 if e - a > 2 else .16
        ku = lambda j: k / w(0, j)
        for wall, u0, u1 in (('corridor', 4.42, 6.58), ('rear', .42, 2.58)):
            j0, j1 = int(u0) % 8, int(u1) % 8
            line = [(a + k, u0), (e - k, u0), (e, u0 + ku(j0)), (e, u1 - ku(j1)), (e - k, u1), (a + k, u1), (a, u1 - ku(j1)), (a, u0 + ku(j0))]
            holes = []
            for q in WIN:
                if q['face'] == wall and a < q['x'] < e:
                    u = (y_f if wall == 'corridor' else y_u)(q['y'])
                    dx, du = q['width'] / 2 + .20, (q['height'] / 2 + .20) / w(0, 5)
                    cut, cu = .20, .20 / w(0, 5)
                    x = q['x']
                    holes.append([(x - dx + cut, u - du), (x + dx - cut, u - du), (x + dx, u - du + cu), (x + dx, u + du - cu), (x + dx - cut, u + du), (x - dx + cut, u + du), (x - dx, u + du - cu), (x - dx, u - du + cu)])
            armour(c, POD, line, .12, -.56, holes=holes, finish='habitat', cell=1.5)
        # Floor (outwards) and roof (towards the hub).
        for floor, u0, u1 in ((True, 6.66, 8.34), (False, 2.66, 4.34)):
            line = [(a + k, u0), (e - k, u0), (e, u0 + ku(7)), (e, u1 - ku(7)), (e - k, u1), (a + k, u1), (a, u1 - ku(7)), (a, u0 + ku(7))]
            hole = []
            if floor:
                # Two long radiators in the floor, and the red service lid between them.
                for g0, g1, red in ((-10.6, -3.1, False), (3.1, 10.6, False), (-1.35, 1.35, True)):
                    v0, v1 = (7.16, 7.84) if not red else (7.24, 7.76)
                    hole.append([(g0, v0), (g1, v0), (g1, v1), (g0, v1)])
                    m = POD.seat((g0 + g1) / 2, 7.5, 0)
                    if red:
                        panel(c, m, rect(g1 - g0 - .12, (v1 - v0) * w(0, 7) - .12, .2), .06, -.56, 'red', cell=1.0, wear=.04)
                    else:
                        cooling(c, m, g1 - g0 - .10, (v1 - v0) * w(0, 7) - .10, 3, 9)
            armour(c, POD, line, .12, -.56, holes=hole, finish='habitat', cell=1.8, corner=.10)
    for side in (-1, 1):
        x0, x1 = side * 13.91, side * 15.55
        lining(c, POD, min(side * 13.60, x1) / S, max(side * 13.60, x1) / S, -.40, 'ribs2')
        for u0, u1 in ((4.42, 6.58), (.42, 2.58), (6.66, 8.34), (2.66, 4.34)):
            armour(c, POD, [(x0, u0), (x1, u0), (x1, u1), (x0, u1)], .12, -.44, finish='habitat', cell=1.6, corner=.12)
        # End wall with the way out.
        m = frame((side * 15.62, 0, 0), (0, 0, -side), (side, 0, 0))
        q = ((np.array([(side * 15.62, y, z) for y, z in section(15.70)]) - m[:3, 3]) @ m[:3, :3])[:, :2]
        q = q if _ccw(q) else q[::-1]
        up = 1 if m[1, 1] > 0 else -1
        way = rect(2.02, 2.78, .34, (0, -.5 * up))
        panel(c, m, [tuple(p) for p in inset(q, .02)], .10, -.40, 'habitat', [way], cell=1.5, edge=.05, corner=.12)
        d = m @ move(0, -.5 * up, 0) @ (turn('z', 180) if up > 0 else np.eye(4))      # feet outwards: the spin is their gravity
        c.add(plate(rect(2.10, 2.86, .36), .22, .03, holes=[rect(1.62, 2.38, .26)]), 'iron', d @ move(0, 0, -.08), wear=.1)
        panel(c, d, rect(1.64, 2.40, .27), .06, -.22, 'patch', [circle(.16, 16, (0, .62))], cell=.6, wear=.05)
        c.add((np.array([(*p, .0) for p in circle(.17, 16, (0, .62))]), [tuple(range(16))], [np.full((16, 2), [100., 380.])]), 'glass', d)
        wheel(c, d @ move(.34, -.10, .06), .17)
        for y in (-.75, .75):
            c.add(drum(.34, .06, .01, 8, start=-.17), 'steel', d @ move(-.88, y, .16) @ turn('z', 90))
        for x in (-1.22, 1.22):
            c.add(tube([(x, -.8, .10), (x, -.8, .30), (x, .9, .30), (x, .9, .10)], .03, 6, 'paint', .07, 2, False), 'ochre', d, wear=.2)
        c.add(box(2.1, .10, .55, .02), 'iron', d @ move(0, -1.52, .06), band='paint')
        c.add(box(2.0, .14, .02, .004), 'ochre', d @ move(0, -1.52, .605), band='hazard')
        lamp(c, d @ move(0, 1.78, .10), .13)
    # Windows: glass where the cabin has it, a reveal out to the skin, a rim to bolt it to.
    for q in WIN:
        front = q['face'] == 'corridor'
        d = -1 if front else 1
        skin = FRONT if front else BACK
        m = frame((q['x'], q['y'], skin), (d, 0, 0), (0, 0, d))
        o = rect(q['width'], q['height'], q['cut'])
        depth = abs(skin - q['z'])
        b.add(plate(rect(q['width'] + .40, q['height'] + .40, .20), depth + .06, .03, holes=[o]), 'iron', m @ move(0, 0, -depth), dirt=.05)
        glass = np.column_stack([np.array(o), np.full(8, -depth + .02)])
        # Every deck is lit, no two rooms quite alike. Heads point at the hub: the spin is their gravity.
        light = -1 + (q['x'] * 7.3 + q['level'] * 3.1) % 1 * .236
        b.add((glass, [tuple(range(8))], lit_pane(glass, m, (0, -1, 0))), 'glass', m, glow=light)
        for p in around(q['width'] + .40, q['height'] + .40, .45, .10, .20):
            b.add(lug(.028, 6), 'steel', m @ move(*p, .058) @ UP)
    P = np.concatenate(c.points) + [0, 0, MID_Z]
    c.points = [P]
    for store in ('faces', 'uvs', 'finish', 'tint', 'dirt', 'wear', 'glow'):
        off = b.count if store == 'faces' else 0
        getattr(b, store).extend([tuple(i + off for i in f) for f in c.faces] if store == 'faces' else getattr(c, store))
    b.part += [k + b.parts for k in c.part]
    b.parts += c.parts
    b.points.append(P)
    b.count += len(P)
    mount(b)
    return b


def mount(b):
    """Where the section hangs: ribs to girders, girders to two pinned shoes, and the ring clamped between."""
    roof, pin = -7.02, MOUNT['pinY']
    down = lambda x, y, z: move(x, y, z) @ np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])
    z0 = MID_Z
    for z in (z0 - 1.45, z0 + 1.45):
        b.add(box(24.2, .30, .52, .04), 'iron', down(0, roof - .20, z), dirt=.05)
        b.add(box(24.2, .74, .12, .03), 'steel', down(0, roof - .70, z))
        for x in (-11.6, -7.6, 7.6, 11.6):
            b.add(box(.62, 1.05, .30, .05), 'steel', down(x, roof - .10, z))
            for v in (-.36, .36):
                b.add(lug(.075), 'steel', down(x, roof - .40, z + v) @ UP)
        for x in np.arange(-10.6, 11, 2.12):
            b.add(box(.10, .66, .50, .02), 'iron', down(float(x), roof - .21, z))
    for x in (-SPAR_X, SPAR_X):
        b.add(box(2.3, 3.9, .34, .06), 'hull', down(x, roof - .74, z0), wear=.12)
        for v in (-.50, .50):
            cheek = [(-1.0, 0), (1.0, 0), (.48, 1.02), (.26, 1.28), (-.26, 1.28), (-.48, 1.02)]
            q = down(x, roof - .92, z0 + v)
            b.add(plate(cheek, .20, .03, closed=True), 'steel', q @ np.array([[1, 0, 0, 0], [0, 0, -1, .10], [0, 1, 0, 0], [0, 0, 0, 1.]]) @ move(0, -.86, 0))
        b.add(drum(1.75, .20, .03, 16, start=-.875), 'bright', move(x, pin, z0) @ turn('y', 90))
        for v in (-.80, .80):
            b.add(drum(.14, .32, .03, 16, start=-.07), 'iron', move(x, pin, z0 + v) @ turn('y', 90))
        for u in (-.85, .85):
            for v in (-1.6, 1.6):
                b.add(lug(.095), 'steel', down(x + u, roof - 1.07, z0 + v) @ UP)
    # The ring passes through; four split clamps hold its rails to the girders.
    ry = RING_R - MOUNT['podRadius']
    for x in (-RAIL_X, RAIL_X):
        for z in (-1.45, 1.45):
            a = math.degrees(math.asin(z / RING_R))
            y = ry - RING_R * (1 - math.cos(math.radians(a)))
            q = move(x, y, z0 + z) @ turn('x', a)
            b.add(lathe([(-.22, .175), (-.22, .33), (.22, .33), (.22, .175)], 14), 'steel', q @ turn('y', 90))
            top = roof - .80
            web = [(-.70, top), (.70, top), (.36, y + .20), (-.36, y + .20)]
            b.add(plate(web[::-1], .22, .03, closed=True), 'hull', move(x, 0, z0 + z - .11), wear=.1)
    # Neck between the ring's tunnel and the roof.
    y0, y1 = ry - .15, roof + .5
    b.add(box(2.10, 1.40, y1 - y0, .16), 'habitat', move(0, y0, z0) @ np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]]))
    for y in (y0 + .22, roof - .55):
        b.add(box(2.36, 1.66, .16, .03), 'iron', move(0, y, z0) @ np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1.]]))

def bodies():
    h = hull()
    stern(h)
    bearing(h)
    big, small = L['engines'][0], L['engines'][1]
    return [h, machinery(), engine('engineMain', big['nozzleRadius'], -1.2 - big['nozzleLipX'], 64, 1), engine('engineSmall', small['nozzleRadius'], -1.2 - small['nozzleLipX'], 44, 0), hub(), ring(), spoke(), pod()]


def scene(b):
    """Who stands beside whom while the shade is baked."""
    engines = [('engineMain' if i == 0 else 'engineSmall', move(e[0] * S, e[1] * S, e[2] * S)) for i, e in enumerate(ENGINES)]
    out = [('hull', [('machinery', np.eye(4)), *engines]), ('machinery', [('hull', np.eye(4))])]
    for name, k in (('engineMain', 0), ('engineSmall', 1)):
        e = ENGINES[k]
        out.append((name, [('hull', move(-e[0] * S, -e[1] * S, -e[2] * S))]))
    thirds = [about(k * 120) for k in range(3)]
    seat = move(0, MOUNT['podRadius'], -MID_Z)
    out.append(('hub', [('hull', move(1.6 * S, 0, 0))] + [('spoke', q) for q in thirds]))
    out.append(('ring', [('spoke', np.eye(4)), ('spoke', thirds[1]), ('pod', seat), ('pod', thirds[1] @ seat)]))
    out.append(('spoke', [('ring', q) for q in thirds] + [('hub', np.eye(4)), ('pod', seat)]))
    away = np.linalg.inv(seat)
    out.append(('pod', [('spoke', away)] + [('ring', away @ q) for q in thirds]))
    return out


def spec():
    """Where words are painted: (what, on which part, seat, width). The page draws them on one sheet."""
    marks = []

    def put(key, node, m, width, x=0, y=0):
        q = m @ move(x, y, 0)
        marks.append(dict(key=key, on=node, width=width, at=[round(float(v), 5) for v in q[:3].ravel()]))

    def wall(x, u, port, h=SKIN):
        """Reading direction runs to the bow on starboard, to the stern on port."""
        return PRESS.seat(x * S, u, h) if not port else PRESS.seat(x * S, 7 - u, h, 180)
    for port_ in (False, True):
        flip = -1 if port_ else 1
        put('wordmark', 'hull', wall(-13.68, 1.76, port_), 7.4)
        put('number', 'hull', wall(7.28, 1.5, port_), 3.0)
        put('rotate', 'hull', wall(-4.22, 1.86, port_), 1.05)
        put('rotate', 'hull', wall(1.05, 1.86, port_), 1.05)
        put('pressure', 'machinery', frame((4. * S, .02 * S, flip * (PRESS.flat(4. * S, 1.5)[0][1] + .101)), (flip, 0, 0), (0, 0, flip)), .92, -.62, .52)
        put('exhaust', 'hull', BOW.seat(16.2 * S, 1.5, SKIN) if not port_ else BOW.seat(16.2 * S, 5.5, SKIN, 180), .9)
    put('dock', 'hull', BOW.seat(11.85 * S, 3.5, SKIN, 90), .9)
    for side in (1, -1):
        for z in (-1.7 * S, 0, 1.7 * S):
            put('tank', 'machinery', frame((-12.65 * S + 2.2, side * (5.5 * S + .70 * S + .004), z), (1, 0, 0), (0, side, 0)), .9)
    # On the gravity sections "up" is towards the hub.
    rear = POD.seat(6.4, 1.5, SKIN)
    rear[2, 3] += MID_Z
    rear = frame(rear[:3, 3], np.cross(A(0, -1, 0), rear[:3, 2]), rear[:3, 2])
    put('hab', 'pod', rear, 6.2)
    for side in (-1, 1):
        n = A(side, 0, 0)
        m = frame((side * (15.62 + .10), -3.55, MID_Z), np.cross(A(0, -1, 0), n), n)
        put('hab', 'pod', m, 2.6)
        put('pressure', 'pod', frame((side * 15.72, -.5, MID_Z), np.cross(A(0, -1, 0), n), n), .8, 1.85, -.1)
    return dict(marks=marks)
