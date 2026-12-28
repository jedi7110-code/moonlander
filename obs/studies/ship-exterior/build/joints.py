"""Nothing may float: every part has to touch another, and every chain of parts has to end at the hull.

  Blender -b --factory-startup --python studies/ship-exterior/build/joints.py
"""
import os
import sys
import time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def assemble(placed):
    P, F, owner, names, n = [], [], [], [], 0
    for body, m in placed:
        p = np.concatenate(body.points) @ m[:3, :3].T + m[:3, 3]
        base, off = len(names), n
        F += [tuple(int(i) + off for i in f) for f in body.faces]
        owner += [base + k for k in body.part]
        names += [f'{body.name}#{k}' for k in range(body.parts)]
        P.append(p)
        n += len(p)
    return np.concatenate(P), F, np.array(owner), names


def loose(placed, gap, reach=3.):
    P, F, owner, names = assemble(placed)
    tree = BVHTree.FromPolygons([tuple(q) for q in P], F)
    up = list(range(len(names)))

    def root(k):
        while up[k] != k:
            up[k] = up[up[k]]
            k = up[k]
        return k

    def tie(a, b):
        up[root(int(a))] = root(int(b))
    for a, b in tree.overlap(tree):
        if owner[a] != owner[b]:
            tie(owner[a], owner[b])
    # Seated flush is as good as sunk in: look a hair around each part that is still on its own.
    size = np.bincount([root(k) for k in range(len(names))], minlength=len(names))
    main = int(size.argmax())
    faces_of = {}
    for i, k in enumerate(owner):
        faces_of.setdefault(int(k), []).append(i)
    for _ in range(3):
        main = root(main)
        for k in range(len(names)):
            if root(k) == root(main):
                continue
            pts = P[sorted({i for f in faces_of[k] for i in F[f]})]
            for q in pts[::max(1, len(pts) // 60)]:
                for _, _, f, _ in tree.find_nearest_range(Vector(q), gap):
                    if owner[f] != k:
                        tie(k, owner[f])
    out = {}
    for k in range(len(names)):
        if root(k) != root(main):
            out.setdefault(root(k), []).append(k)
    report = []
    for group in out.values():
        pts = P[sorted({i for k in group for f in faces_of[k] for i in F[f]})]
        near = min((tree.find_nearest_range(Vector(q), reach) and min((d for _, _, f, d in tree.find_nearest_range(Vector(q), reach) if root(int(owner[f])) != root(group[0])), default=9.)) or 9. for q in pts[::max(1, len(pts) // 25)])
        report.append((len(group), names[group[0]], pts.min(0).round(2).tolist(), pts.max(0).round(2).tolist(), round(float(near), 3)))
    return len(names), sorted(report, key=lambda r: -r[0])


def swing(boat, capture):
    """Turn a claw through its whole travel: it may touch its own hinge, never the lander or the ship's ring."""
    import math
    from kit import move, turn
    hook, worst = boat['claw'], []
    shape = np.concatenate(hook.points)
    others = [('lander', *assemble([(boat['lander'], np.eye(4))])[:2]), ('dock', *assemble([(boat['dock'], np.eye(4))])[:2])]
    trees = [(n, P, BVHTree.FromPolygons([tuple(q) for q in P], F)) for n, P, F in others]
    axle = np.array([capture['pivotRadius'], capture['pivotY']])
    for step in range(25):
        a = capture['openAngle'] * (1 - step / 24) + capture['closedAngle'] * (step / 24)
        for i in range(6):
            m = turn('y', -i * 60) @ move(capture['pivotRadius'], capture['pivotY'], 0) @ turn('z', math.degrees(a))
            tree = BVHTree.FromPolygons([tuple(q) for q in shape @ m[:3, :3].T + m[:3, 3]], hook.faces)
            for name, P, other in trees:
                for f, _ in tree.overlap(other):
                    local = shape[list(hook.faces[f])].mean(0)
                    if name == 'dock' and local[1] > -.30:
                        continue                         # inside its own hinge
                    worst.append((name, i, round(math.degrees(a), 1), local.round(2).tolist()))
    return worst


if __name__ == '__main__':
    import barramundi
    import tarairon
    t0, bad = time.time(), 0
    ship = {b.name: b for b in tarairon.bodies()}
    boat = {b.name: b for b in barramundi.bodies()}
    from kit import move
    I, S = np.eye(4), tarairon.S
    turnover = lambda k: tarairon.about(k * 120)
    hang = move(10.4 * S, -2.65 * S - 7.25, 0)
    fixed = [(ship['hull'], I), (ship['machinery'], I), (boat['dock'], hang)] + [(ship['engineMain' if i == 0 else 'engineSmall'], move(*[v * S for v in e])) for i, e in enumerate(tarairon.ENGINES)]
    seat = move(0, tarairon.MOUNT['podRadius'], -tarairon.MID_Z)
    spin = [(ship['hub'], I)] + [(ship[n], turnover(k) @ (seat if n == 'pod' else I)) for k in range(3) for n in ('ring', 'spoke', 'pod')]
    lander = [(boat['lander'], I)] + [(boat[f'ladder{k + 1}'], move(0, 2.65, 2.25 + k * .10)) for k in range(3)]
    for title, placed, gap in (('fixed hull, engines and dock', fixed, .02), ('hub, ring, spokes and gravity sections', spin, .02), ('lander and ladder', lander, .006)):
        parts, report = loose(placed, gap)
        print(f'{title}: {parts} parts, {len(report)} not joined')
        for n, name, lo, hi, near in report[:40]:
            print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
        bad += len(report)
    hits = swing(boat, barramundi.L['capture'])
    print('claws through their travel:', len(hits), 'collisions', sorted({h[:3] for h in hits})[:8])
    bad += len(hits)
    print('checked in', round(time.time() - t0, 1), 's')
    sys.exit(1 if bad else 0)
