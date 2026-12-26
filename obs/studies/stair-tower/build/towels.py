"""Towels hung by Blender's cloth: over a bar, on a hook, through a ring. What they hang on and the wall behind are solid.

  Blender -b --factory-startup --python studies/stair-tower/build/towels.py            (keeps towels.npz beside this file)

Metres, in the towel's own frame: the middle of the bar, or of the bend of the hook, is the origin; y up, z off the wall.
dress.hung() sews them on. Whoever moves a bar or a hook has to change its measures here and hang the towel again.
"""
import math
import os
import sys
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../rear-rooms/build'))
from drape import add, fabric, fresh, run, solid

THICK, CLEAR = .0034, .0022                              # the cloth, and how far its middle stays off anything solid
bar = lambda r, half, wall: dict(r=r, path=[(-half, 0, -wall), (-half, 0, -.012), (-half + .012, 0, 0), *[(x, 0, 0) for x in np.linspace(-half + .02, half - .02, 9)], (half - .012, 0, 0), (half, 0, -.012), (half, 0, -wall)])
prong = lambda dy, dz: dict(r=.0055, path=[(0, -.018 + dy, .018 + dz), (0, -.034 + dy, .040 + dz), (0, -.033 + dy, .050 + dz), (0, -.012 + dy, .058 + dz)])
ring_ = lambda R, r: dict(r=r, path=[(R * math.sin(a), R - R * math.cos(a), 0) for a in np.linspace(-1.5, 1.5, 33)])
TOWELS = dict(
    # over the upper drawer's handle: short enough to end above the handle of the drawer below
    drawer=dict(w=.200, front=.300, back=.262, at=.030, on=[bar(.0085, .150, .040)], wall=.034, seed=2, near=[dict(r=.0085, path=[(-.15, -.380, 0), (.15, -.380, 0)])]),
    water=dict(w=.170, front=.330, back=.290, at=.0, on=[bar(.006, .130, .050)], wall=.048, seed=4),
    ring=dict(w=.110, front=.215, back=.185, at=.0, on=[ring_(.070, .005)], wall=.034, seed=9, gather=.80, between=.052),
    tools=dict(w=.230, long=.370, wall=.066, seed=7, squeeze=.090),
    hookA=dict(w=.340, long=.600, wall=.068, seed=1, squeeze=.074, on=[prong(-.014, -.068)]),
    hookB=dict(w=.340, long=.655, wall=.068, seed=5, squeeze=.074, on=[prong(-.014, -.068)]),
    stairs=dict(w=.340, long=.560, wall=.068, seed=3, squeeze=.110, on=[prong(-.014, -.068)]))
STEP = .0100                                             # (towels on a hook: a quarter wider, they bend less sharply)


def tube_mesh(path, r, sides=10):
    """A closed round bar along the path, whichever way that runs."""
    path = np.asarray(path, float)
    P, F, u = [], [], np.array([.31, .87, .39])
    for i, c in enumerate(path):
        d = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        u = u - d * (u @ d)
        u /= np.linalg.norm(u)
        w = np.cross(d, u)
        P += [c + r * (math.cos(k * math.tau / sides) * u + math.sin(k * math.tau / sides) * w) for k in range(sides)]
    for i in range(len(path) - 1):
        F += [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for k in range(sides)]
    return np.array(P), F + [tuple(range(sides))[::-1], tuple(range((len(path) - 1) * sides, len(path) * sides))]


def grid(spec):
    """Cloth as it is put there, before its weight pulls it down, and how large it is when flat."""
    rng = np.random.default_rng(spec['seed'])
    a, c, e = rng.uniform(0, 6, 3)
    step = STEP * (1.25 if 'long' in spec else 1)
    nu = round(spec['w'] / step)
    if 'long' in spec:                                   # by a loop in the middle of its upper hem
        nv = round(spec['long'] / step)
        P = np.array([[((u - .5) * spec['w'] * (.93 + .05 * math.sin(v * 3 + a)), -.013 - v * spec['long'] * .985, .007 + .010 * math.sin(u * 15 + a) * (.3 + v) + .004 * math.sin(u * 31 + c)) for v in np.linspace(0, 1, nv + 1)] for u in np.linspace(0, 1, nu + 1)])
        return P, nu, nv, spec['long']
    R = max(q['r'] for q in spec['on']) + THICK / 2 + CLEAR + (.0045 if 'gather' in spec else .0015)
    total, bend = spec['front'] + spec['back'], math.pi * R
    nv, g = round(total / STEP), spec.get('gather', .97)
    P = np.zeros((nu + 1, nv + 1, 3))
    for i, u in enumerate(np.linspace(-.5, .5, nu + 1)):
        for j, s in enumerate(np.linspace(0, total, nv + 1)):
            x, s_ = u * spec['w'] * g, s - (spec['front'] - bend / 2)
            t = np.clip(s_ / bend, 0, 1) * math.pi
            y, z = R * math.sin(t) + min(0, s_) + min(0, bend - s_), R * math.cos(t)
            low = np.clip(-y / .12, 0, 1)
            wave = (.006 * math.sin(u * 13 + a) + .003 * math.sin(u * 29 + c + s * 6)) * low
            if g < .9:                                   # in a ring it lies in the round of it
                y += .070 - math.sqrt(max(.070 ** 2 - min(abs(x), .069) ** 2, 0))
            P[i, j] = x + spec['at'], y, z + (abs(wave) if z > 0 else -min(abs(wave), max(0, spec['wall'] - R - .006)))
    return P, nu, nv, total


def distance(P, q):
    """Of points from a round bar's surface."""
    path = np.asarray(q['path'], float)
    best = np.full(len(P), 9.)
    way = np.zeros_like(P)
    for a, b in zip(path, path[1:]):
        d = b - a
        t = np.clip(((P - a) @ d) / max(d @ d, 1e-12), 0, 1)
        off = P - a - t[:, None] * d
        l = np.linalg.norm(off, axis=1)
        k = l < best
        best[k], way[k] = l[k], off[k]
    return best - q['r'], way / np.maximum(best, 1e-9)[:, None]


def hang(name, frames=130):
    spec = TOWELS[name]
    scene = fresh(frames)
    P, nu, nv, long = grid(spec)
    at = lambda i, j: i * (nv + 1) + j
    F = [(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) for i in range(nu) for j in range(nv)]
    T = [t for q in F for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))]
    ob = add(name, P.reshape(-1, 3), T)
    things = [*spec.get('on', []), *spec.get('near', [])]
    for q in things:
        solid(add('bar', *tube_mesh(q['path'], q['r'])), .0022, 24)
    solid(add('wall', [(-.5, -1, -spec['wall']), (.5, -1, -spec['wall']), (.5, .3, -spec['wall']), (-.5, .3, -spec['wall'])], [(0, 1, 2, 3)]), .0022, 6)
    pins = None
    if 'squeeze' in spec:
        for s in (-1, 1):                                # folds come from less room than it is wide
            side = add('side', [(0, -1, -.3), (0, .1, -.3), (0, .1, .3), (0, -1, .3)], [(0, 1, 2, 3)])
            solid(side, .0022, 2)
            side.location = (s * .22, 0, 0)
            side.keyframe_insert('location', frame=1)
            side.location = (s * spec['squeeze'], 0, 0)
            side.keyframe_insert('location', frame=int(frames * .55))
        mid = nu // 2
        pins = [at(i, 0) for i in (mid - 1, mid, mid + 1)]
    for s in (-1, 1) if 'between' in spec else ():
        solid(add('side', [(s * spec['between'], -1, -.3), (s * spec['between'], .1, -.3), (s * spec['between'], .1, .3), (s * spec['between'], -1, .3)], [(0, 1, 2, 3)]), .0022, 2)
    fabric(ob, dict(mass=.20, stretch=22, bend=.9), frames, pins)
    c = ob.modifiers['cloth'].collision_settings
    c.collision_quality, c.distance_min = 8, .0022
    out = run(scene, ob, frames)
    for _ in range(2):                                   # takes the last flutter out
        g = out.reshape(nu + 1, nv + 1, 3)
        e = np.pad(g, ((1, 1), (1, 1), (0, 0)), 'edge')
        out = (g * .5 + (e[:-2, 1:-1] + e[2:, 1:-1] + e[1:-1, :-2] + e[1:-1, 2:]) * .125).reshape(-1, 3)
    need = THICK / 2 + .0006
    for _ in range(30):
        for q in things:
            d, way = distance(out, q)
            out = out + way * np.maximum(need - d, 0)[:, None]
        out[:, 2] = np.maximum(out[:, 2], -spec['wall'] + need)
    closest = min([distance(out, q)[0].min() for q in things] + [out[:, 2].min() + spec['wall']]) - THICK / 2
    e = np.linalg.norm(np.diff(out.reshape(nu + 1, nv + 1, 3), axis=1), axis=2)
    print(name, (nu + 1, nv + 1), 'box', out.min(0).round(3).tolist(), out.max(0).round(3).tolist(), 'free of everything by', round(closest * 1000, 2), 'mm  stretch', np.percentile(e / (long / nv), [2, 50, 98]).round(2).tolist(), flush=True)
    assert closest > 0
    return out.reshape(nu + 1, nv + 1, 3).astype(np.float32)


if __name__ == '__main__':
    kept = os.path.join(HERE, 'towels.npz')              # (names after -- : hang these again, keep the others)
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    made = dict(np.load(kept)) if names else {}
    made.update({name: hang(name) for name in names or TOWELS})
    np.savez_compressed(kept, **made)
