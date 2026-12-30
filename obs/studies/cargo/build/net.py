"""The net and the belts pulled over the load by a small rope solver: straps that do not stretch, their weight, what they lie on.

  Blender -b --factory-startup --python studies/cargo/build/net.py      (keeps net.npz beside this file; about 20 s)

The straps are chains of points at even distances. In every step each point falls, then the distances along the straps are
put right again and again while nothing may enter the cases (`solids()` in stack.py). The belts come first, drawn tight;
the net lies under them. Metres, in the stack's own frame.
"""
import math
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import stack as cargo

PITCH, SLOPE = .258, 1.07                                # the diamonds: height, and how steep the straps run
HALF, TALL = .960, 1.500                                 # the net laid flat: half its width, its height at the middle
STEP = .0185
NET_OFF, BELT_OFF = .0042, .0094                         # how far the middle of a strap stays off what it lies on
SIDE_Z, FOOT_Y = -.452, .158
HEAD_Z = -.352                                           # how far back on the topmost lid the net's upper border is sewn to the belts
HOOKS = (-.560, -.165, .165, .560)                       # where its foot is hooked to the pallet
solids = [(np.array(lo), np.array(hi), r) for lo, hi, r in cargo.solids()]


def outside(p, off):
    """Moves points out of the load; only to the front, the sides or upwards."""
    for lo, hi, r in solids:
        lo_, hi_ = lo - off, hi + off
        inn = np.all((p > lo_) & (p < hi_), 1)
        if not inn.any():
            continue
        q, R = p[inn], r + off
        c, h = (lo_ + hi_) / 2, (hi_ - lo_) / 2 - R
        d = q - c
        e = np.maximum(np.abs(d) - h, 0)                 # beyond the flat part: in the round of an edge or corner
        n = np.linalg.norm(e, axis=1)
        many = (e > 1e-9).sum(1) > 1
        k = many & (n < R)
        out = q.copy()
        out[k] = c + np.sign(d[k]) * (np.minimum(np.abs(d[k]), h) + e[k] / n[k][:, None] * R)
        flat = ~many
        if flat.any():
            f = q[flat]
            ways = np.stack([hi_[2] - f[:, 2], hi_[1] - f[:, 1], hi_[0] - f[:, 0], f[:, 0] - lo_[0]], 1)
            w = ways.argmin(1)
            g = f.copy()
            for i, (axis, value) in enumerate(((2, hi_[2]), (1, hi_[1]), (0, hi_[0]), (0, lo_[0]))):
                g[w == i, axis] = value
            out[flat] = g
        p[inn] = out
    return p


def solve(p, links, rest, fixed, off, extra=None, grip=.0, steps=260, rounds=26, weight=1., soft=()):
    """links: pairs that keep their distance `rest` (soft ones: pairs with rest and strength that hold a strap straight)."""
    a, b = links.T
    n = len(p)
    held = np.zeros(n, bool)
    held[list(fixed)] = True
    w = np.where(held, 0., 1.)
    share = w[a] + w[b]
    share = np.where(share > 0, share, 1)
    # Links that share no point can be put right at the same time.
    colour, used = np.zeros(len(a), int), [set() for _ in range(n)]
    for i, (u, v) in enumerate(zip(a, b)):
        c = 0
        while c in used[u] or c in used[v]:
            c += 1
        colour[i] = c
        used[u].add(c)
        used[v].add(c)
    groups = [np.flatnonzero(colour == c) for c in range(colour.max() + 1)]
    old, home = p.copy(), p[held].copy()
    for s in range(steps):
        g = 9.81 * weight * .008 ** 2 * (1 if s < steps * .75 else .6)
        v = (p - old) * (.965 if s < steps * .6 else .90)
        old = p.copy()
        p = p + v
        p[:, 1] -= g * w
        for k in range(rounds):
            for i in groups:
                d = p[b[i]] - p[a[i]]
                l = np.maximum(np.linalg.norm(d, axis=1), 1e-9)
                m = (d * ((l - rest[i]) / l / share[i])[:, None])
                p[a[i]] += m * w[a[i]][:, None]
                p[b[i]] -= m * w[b[i]][:, None]
            for (u, v_), r_, strength in soft:           # only pushes apart what folds too sharply
                d = p[v_] - p[u]
                l = np.maximum(np.linalg.norm(d, axis=1), 1e-9)
                m = d * (np.minimum(l - r_, 0) / l * .5 * strength)[:, None]
                np.add.at(p, u, m * w[u][:, None])
                np.add.at(p, v_, -m * w[v_][:, None])
            if k % 3 == 2 or k == rounds - 1:
                free = p.copy()
                p = outside(p, off)
                if grip:                                 # what rests on something does not slide freely
                    push = p - free
                    size = np.linalg.norm(push, axis=1)
                    on = size > 1e-7
                    n_ = push[on] / size[on][:, None]
                    slid = p[on] - old[on]
                    slid -= n_ * (slid * n_).sum(1)[:, None]
                    p[on] -= slid * grip
                mid = (p[a] + p[b]) / 2                  # and no strap cuts a corner between two of its points
                push = outside(mid.copy(), off) - mid
                if np.abs(push).max() > 1e-6:
                    np.add.at(p, a, push * w[a][:, None])
                    np.add.at(p, b, push * w[b][:, None])
                if extra is not None:
                    p = extra(p)
                p[held] = home
    return p


# -------------------------------------------------------------------- belts
def belt(x):
    """From the ring at the pallet's front edge up over the load and down behind it, drawn tight."""
    top = cargo.CASES[2]['y'] + cargo.LIDTOP
    way = [(.100, -.0985), (.170, -.120), (top - .02, -.120), (top + .03, -.160), (top + .03, -.960), (top - .06, -1.010), (.60, -1.115), (.118, -1.150)]
    way = [np.array([x, y, z]) for y, z in way]
    run = np.r_[0, np.cumsum([np.linalg.norm(v - u) for u, v in zip(way, way[1:])])]
    n = round(run[-1] / STEP)
    p = np.stack([np.interp(np.linspace(0, run[-1], n + 1), run, [w[i] for w in way]) for i in range(3)], 1)
    links = np.array([(i, i + 1) for i in range(n)])
    p = outside(p, BELT_OFF)
    p = solve(p, links, np.full(n, run[-1] / n * .86), (0, n), BELT_OFF, steps=120, rounds=60, weight=.4)
    p[:, 0] = x
    return p


# ---------------------------------------------------------------------- net
def wrap(u, t):
    """Where the net is laid before it is let go: u across, t from its foot, both along the net."""
    s, au = math.copysign(1, u), abs(u) / HALF
    side = max(0, abs(u) - .636)
    edge = np.clip((abs(u) - .50) / (HALF - .50), 0, 1)
    edge = edge * edge * (3 - 2 * edge)
    long = TALL * (1 - edge) + (1.435 - FOOT_Y + .012) * edge   # shorter at the sides, where it goes straight up to the posts
    y = FOOT_Y + t / TALL * long
    turn_ = 1.417
    over = max(0, y - turn_) * (1 - edge)
    y = min(y, turn_ + .018 * edge)
    x = s * min(abs(u), .636 + side * .33)
    z = -.128 - side * 1.0 - over
    return np.array([x, y, max(z, -.452) if edge > .999 else z])


def flat_net():
    """The lattice cut to the net's outline: points, the straps as lists of point numbers, the border as one closed list."""
    lines = {}
    for way in (-1, 1):
        for row in range(-14, 24):
            b, s = row * PITCH - .009, way * SLOPE
            ends = [(u, s * u + b) for u in (-HALF, HALF) if 0 <= s * u + b <= TALL] + [((t - b) / s, t) for t in (0, TALL) if -HALF < (t - b) / s < HALF]
            if len(ends) == 2 and math.dist(*ends) > .10:
                lines[way, row] = sorted(ends)
    points, index = [], {}

    def point(u, t):
        key = (round(u * 2e4), round(t * 2e4))
        if key not in index:
            index[key] = len(points)
            points.append((u, t))
        return index[key]

    def chain(stops):
        out = []
        for a, c in zip(stops, stops[1:]):
            n = max(1, round(math.dist(a, c) / STEP))
            out += [point(a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n) for k in range(n)]
        return out + [point(*stops[-1])]
    straps, knots = [], []
    for (way, row), (a, c) in lines.items():
        b, stops = row * PITCH - .009, [a]
        for (other, r2), _ in lines.items():
            if other != way:
                u = (r2 * PITCH - .009 - b) / (way * SLOPE - other * SLOPE)
                t = way * SLOPE * u + b
                if a[0] + 1e-6 < u < c[0] - 1e-6 and 1e-6 < t < TALL - 1e-6 and abs(u) < HALF - 1e-6:
                    stops.append((u, t))
        stops = sorted(stops) + [c]
        straps.append((way, chain(stops)))
        if way == 1:
            knots += [point(*q) for q in stops[1:-1]]
    ends = [q for pair in lines.values() for q in pair]
    foot = sorted({(u, t) for u, t in ends if t == 0} | {(-HALF, 0), (HALF, 0)} | {(h, 0) for h in HOOKS})
    head = sorted({(u, t) for u, t in ends if t == TALL} | {(-HALF, TALL), (HALF, TALL)} | {(q['x'], TALL) for q in cargo.BELTS})
    hooks = [(y - FOOT_Y) / (1.435 - FOOT_Y + .012) * TALL for y in cargo.TIES[1:2]]
    left = sorted({(u, t) for u, t in ends if u == -HALF} | {(-HALF, 0), (-HALF, TALL)} | {(-HALF, t) for t in hooks}, key=lambda q: q[1])
    right = [(HALF, t) for _, t in sorted({(u, t) for u, t in ends if u == HALF} | {(HALF, 0), (HALF, TALL)} | {(HALF, t) for t in hooks}, key=lambda q: q[1])]
    border = [chain(foot), chain(right), chain(head)[::-1], chain(left)[::-1]]
    pins = {point(h, 0): np.array([h, FOOT_Y - .006, -.1265]) for h in HOOKS}
    lid = cargo.CASES[2]['y'] + cargo.LIDTOP
    pins.update({point(q['x'], TALL): np.array([q['x'], lid + NET_OFF, HEAD_Z]) for q in cargo.BELTS})
    for s in (-1, 1):
        for y, t in zip(cargo.TIES, (0, hooks[0], TALL)):
            pins[point(s * HALF, t)] = np.array([s * .7405, y, SIDE_Z])
    return np.array(points), straps, knots, border, pins


def hang(belts):
    uv, straps, knots, border, pins = flat_net()
    p = np.array([wrap(*q) for q in uv])
    chains = [c for _, c in straps] + border
    links, rest, bend, bend_r = [], [], [], []
    slack = .974                                         # drawn down over the load: a trace shorter than its way
    for c in chains:
        c = np.array(c)
        links += list(zip(c, c[1:]))
        bend += list(zip(c, c[2:]))
    links, bend = np.array(links), np.array(bend)
    # As long as the way it has over the load, and a trace more.
    laid = outside(p.copy(), NET_OFF)
    for _ in range(30):                                  # (first smoothed, or its corners would be sewn into it)
        total, count = np.zeros_like(laid), np.zeros(len(laid))
        for u, v in (links.T, links.T[::-1]):
            np.add.at(total, u, laid[v])
            np.add.at(count, u, 1)
        laid = outside(laid * .5 + total / count[:, None] * .5, NET_OFF)
        for k, q in pins.items():
            laid[k] = q
    rest = np.linalg.norm(laid[links[:, 0]] - laid[links[:, 1]], axis=1)
    even = np.zeros(len(rest))                           # the same slack all along each strap
    at = 0
    for c in chains:
        n = len(c) - 1
        k = np.ones(9) / 9
        r = np.pad(rest[at:at + n], 4, 'edge')
        even[at:at + n] = np.convolve(r, k, 'valid')
        at += n
    tight = np.concatenate([np.full(len(c) - 1, 1.) for _, c in straps] + [np.full(len(c) - 1, k) for c, k in zip(border, (.985, .990, 1.012, .990))])
    mid = (uv[links[:, 0]] + uv[links[:, 1]]) / 2         # what is left over would gather at the foot and beside the load
    ease = lambda v: (lambda q: q * q * (3 - 2 * q))(np.clip(v, 0, 1))
    tight = tight * (1 - .055 * ease((.42 - mid[:, 1]) / .34) - .035 * ease((np.abs(mid[:, 0]) - .62) / .18))
    rest = np.maximum(even, .004) * slack * tight
    seg = {tuple(sorted(l)): r for l, r in zip(links.tolist(), rest)}
    bend_rest = np.array([(seg[tuple(sorted((c[i], c[i + 1])))] + seg[tuple(sorted((c[i + 1], c[i + 2])))]) * .965 for c in chains for i in range(len(c) - 2)])
    for k, q in pins.items():
        p[k] = q

    def under(p):
        """The belts hold the net down."""
        for way in belts:
            near = np.flatnonzero(np.abs(p[:, 0] - way[0, 0]) < .0255 + .010)
            near = near[p[near, 2] > -.62]
            q, line = p[near][:, 1:], way[:, 1:]
            a, d = line[:-1], np.diff(line, axis=0)
            t = np.clip(((q[:, None] - a[None]) * d[None]).sum(2) / (d * d).sum(1)[None], 0, 1)
            c = a[None] + t[..., None] * d[None]
            k = np.linalg.norm(q[:, None] - c, axis=2).argmin(1)
            c, e = c[np.arange(len(q)), k], d[k]
            n = np.stack([-e[:, 1], e[:, 0]], 1) / np.linalg.norm(e, axis=1)[:, None]   # out of the load: (y, z) turned
            over = ((q - c) * n).sum(1) * OUT + (BELT_OFF - NET_OFF)
            move = np.maximum(over, 0)[:, None] * n * OUT
            p[near, 1:] = q - move
        return p
    e = belts[0][len(belts[0]) // 6 + 1, 1:] - belts[0][len(belts[0]) // 6, 1:]
    OUT = 1 if e[0] > 0 else -1                          # going up the front, +z is outwards
    pairs = (bend[:, 0], bend[:, 1])
    p = solve(p, links, rest, list(pins), NET_OFF, under, .25, soft=[(pairs, bend_rest, .35)])
    l = np.linalg.norm(p[links[:, 0]] - p[links[:, 1]], axis=1) / rest
    print('net', len(p), 'points', len(links), 'links; stretched', np.percentile(l, [1, 50, 99, 100]).round(3).tolist(), 'box', p.min(0).round(3).tolist(), p.max(0).round(3).tolist(), flush=True)
    return p, uv, straps, knots, border, pins


if __name__ == '__main__':
    t0 = time.time()
    belts = [belt(q['x']) for q in cargo.BELTS]
    for q in belts:
        print('belt', len(q), 'points', q.min(0).round(3).tolist(), q.max(0).round(3).tolist(), 'enters the load by', round(float(np.abs(outside(q.copy(), .0060) - q).max()) * 1000, 2), 'mm', flush=True)
    p, uv, straps, knots, border, pins = hang(belts)
    print('net enters the load by', round(float(np.abs(outside(p.copy(), .0030) - p).max()) * 1000, 2), 'mm')
    pad = lambda lists: (np.concatenate([np.array(c) for c in lists]), np.cumsum([len(c) for c in lists]))
    s, s_at = pad([c for _, c in straps])
    b, b_at = pad(border)
    np.savez_compressed(os.path.join(HERE, 'net.npz'), points=p.astype(np.float32), flat=uv.astype(np.float32), straps=s, straps_at=s_at, ways=[w for w, _ in straps], border=b, border_at=b_at, knots=knots, pins=list(pins), belts=np.array(belts, np.float32))
    print('done', round(time.time() - t0, 1), 's')
