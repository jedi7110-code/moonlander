"""Lucy's blanket, pushed into her carton by hand: Blender's cloth lies on the carton's floor while its sides close in.

  Blender -b --factory-startup --python studies/stair-tower/build/blanket.py            (keeps blanket.npz beside this file)

Metres, in the carton's own frame (dress.carton): x to the viewer's right, y up, the door towards +z, the middle of its foot
is the origin. The blanket lies cornerwise, so that one corner fits through the door and hangs out over the deck.
Whoever changes the carton's measures has to change them here and push the blanket in again.
"""
import math
import os
import sys
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../rear-rooms/build'))
from drape import add, fabric, fresh, run, solid

INSIDE, FLOOR = (.244, .204), .006                       # half its width, half its depth, the top of its floor
DOOR, FRONT = .120, .210                                 # half the door's width, the outer face of the front
THICK, SKIN = .008, .0010                                # how thick it is; how far a board's skin reaches
SIDE, N = .560, 36                                       # how large the blanket is, how fine its points
BACK = .105                                              # how far its middle lies behind the carton's: the rest hangs out


def start():
    """Flat and cornerwise, a little rumpled, so that it knows which way to fold."""
    P = []
    for i in range(N + 1):
        for j in range(N + 1):
            u, v = (i / N - .5) * SIDE, (j / N - .5) * SIDE
            x, z = (u - v) * math.sqrt(.5), (u + v) * math.sqrt(.5) - BACK
            calm = min(1, max(0, (FRONT - .03 - z) / .10))
            low = THICK / 2 + SKIN + .0005 + (.001 if z > FRONT + .02 else FLOOR + .001)
            low += .006 * math.sin(x * 38 + .6) ** 2 * (z > FRONT)
            P.append((x, low + calm * (.024 + .014 * math.sin(x * 23 + 1.1 + z * 9) + .010 * math.sin(z * 31 + .4 - x * 7)), z))
    return np.array(P)


def push(frames=80):
    scene = fresh(frames)
    P = start()
    at = lambda i, j: i * (N + 1) + j
    F = [(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) for i in range(N) for j in range(N)]
    T = [t for q in F for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))]
    ob = add('blanket', P, T)
    r = 1.2
    solid(add('floor', [(-r, FLOOR, -r), (r, FLOOR, -r), (r, FLOOR, FRONT), (-r, FLOOR, FRONT)], [(0, 1, 2, 3)]), SKIN, 8)
    solid(add('deck', [(-r, FLOOR, FRONT), (r, FLOOR, FRONT), (r, 0, FRONT + .02), (-r, 0, FRONT + .02), (r, 0, r), (-r, 0, r)], [(0, 1, 2, 3), (3, 2, 4, 5)]), SKIN, 8)
    done = int(frames * .62)
    for axis, way, a, b in ((0, -1, .47, INSIDE[0]), (0, 1, .47, INSIDE[0]), (2, -1, .50, INSIDE[1])):
        q = [(0, -.05, -r), (0, .6, -r), (0, .6, r), (0, -.05, r)] if axis == 0 else [(-r, -.05, 0), (r, -.05, 0), (r, .6, 0), (-r, .6, 0)]
        wall = add('side', q, [(0, 1, 2, 3)])
        solid(wall, SKIN, 3)
        for f, d in ((1, a), (done, b)):
            wall.location[axis] = way * d
            wall.keyframe_insert('location', frame=f)
    for s in (-1, 1):                                    # the front, left and right of the door
        x0, x1 = sorted((s * DOOR, s * .6))
        solid(add('front', [(x0, -.05, INSIDE[1]), (x1, -.05, INSIDE[1]), (x1, .6, INSIDE[1]), (x0, .6, INSIDE[1])], [(0, 1, 2, 3)]), SKIN, 3)
    tip = [k for k, p in enumerate(P) if p[2] > FRONT + .012]                    # a hand holds the corner that hangs out
    fabric(ob, dict(mass=.34, stretch=20, bend=3.2), frames, tip)
    c = ob.modifiers['cloth'].collision_settings
    ob.modifiers['cloth'].settings.quality = 6
    c.collision_quality, c.distance_min, c.self_distance_min = 4, THICK / 2, .006
    out = run(scene, ob, frames)
    g = out.reshape(N + 1, N + 1, 3)
    for _ in range(2):                                   # takes the last flutter out
        e = np.pad(g, ((1, 1), (1, 1), (0, 0)), 'edge')
        g = g * .5 + (e[:-2, 1:-1] + e[2:, 1:-1] + e[1:-1, :-2] + e[1:-1, 2:]) * .125
    return tuck(g)


def tuck(g):
    """Down on the floor, and every point clear of the board it lies against, whatever the pushing left."""
    g, need = g.copy(), THICK / 2 + .0008
    x, y, z = g[..., 0], g[..., 1], g[..., 2]
    within = z < FRONT
    y -= min(y[within].min() - FLOOR, y[~within].min()) - need
    y[:] = np.maximum(y, np.where(z < FRONT + .010, FLOOR, 0) + need)
    x[within] = np.clip(x[within], -INSIDE[0] + need, INSIDE[0] - need)
    z[:] = np.maximum(z, -INSIDE[1] + need)
    beside = np.abs(x) > DOOR - need                     # nobody gets through the board beside the door
    z[beside] = np.minimum(z[beside], INSIDE[1] - need)
    return g


if __name__ == '__main__':
    g = push()
    e = np.r_[np.linalg.norm(np.diff(g, axis=0), axis=2).ravel(), np.linalg.norm(np.diff(g, axis=1), axis=2).ravel()] / (SIDE / N)
    print('blanket', g.shape, 'box', g.reshape(-1, 3).min(0).round(3).tolist(), g.reshape(-1, 3).max(0).round(3).tolist(), 'stretch', np.percentile(e, [2, 50, 98]).round(2).tolist(), 'out of the door', int((g[..., 2] > FRONT).sum()), flush=True)
    np.savez_compressed(os.path.join(HERE, 'blanket.npz'), blanket=g.astype(np.float32))
