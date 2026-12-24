"""Is anything floating? Every shell must touch another, and all of them must hang together from one piece.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/eva/build/joints.py
"""
import os
import sys
import numpy as np
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
import shapes
shapes.FINISH = kit.FINISH
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import rifle
import suit

NEAR = .0012  # as good as touching


def loose(bits):
    trees = [BVHTree.FromPolygons([Vector(p) for p in b['p']], b['f']) for b in bits]
    lo, hi = np.array([b['p'].min(0) for b in bits]) - NEAR, np.array([b['p'].max(0) for b in bits]) + NEAR
    home = list(range(len(bits)))

    def root(i):
        while home[i] != i:
            i = home[i]
        return i

    def touch(a, b):
        if trees[a].overlap(trees[b]):
            return True
        for i, j in ((a, b), (b, a)):
            p = bits[i]['p']
            p = p[((p > lo[j]) & (p < hi[j])).all(1)]
            if any(trees[j].find_nearest(Vector(q), NEAR)[0] is not None for q in p):
                return True
            # Wholly inside the other: buried, not floating.
            q = Vector(bits[i]['p'][0])
            hit, n, _, d = trees[j].find_nearest(q)
            if hit is not None and (q - hit).dot(n) < 0 and ((bits[i]['p'] > lo[j]) & (bits[i]['p'] < hi[j])).all():
                return True
        return False
    for a in range(len(bits)):
        for b in np.flatnonzero(((lo[a] < hi) & (hi[a] > lo)).all(1)):
            if b > a and root(a) != root(int(b)) and touch(a, int(b)):
                home[root(a)] = root(int(b))
    groups = {}
    for i in range(len(bits)):
        groups.setdefault(root(i), []).append(i)
    return sorted(groups.values(), key=len, reverse=True)[1:]


s, r = {n.name: n for n in suit.suit()}, {n.name: n for n in rifle.rifle()}
found = 0
for name, nodes in (('suit', [s['suit'], s['glass'], s['tag1']]), ('rifle', [r['rifle'], r['glow']]), ('rifle in cradle', [r['rifle'], r['cradle']])):
    bits = [b for n in nodes for b in n.bits]
    apart = loose(bits)
    found += len(apart)
    print('>>', name, len(bits), 'parts,', len(apart), 'loose')
    for g in apart:
        c = np.concatenate([bits[i]['p'] for i in g])
        print('>>   ', len(g), kit.FINISH[bits[g[0]]['finish']], bits[g[0]]['share'], 'at', ((c.min(0) + c.max(0)) / 2).round(3), 'size', (c.max(0) - c.min(0)).round(3))
print('>> loose in all:', found)
