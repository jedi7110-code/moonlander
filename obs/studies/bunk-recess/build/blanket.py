"""The wool blanket for the page: the moments of its two ways (bedding.py) with its colours, in one small file (src/obs/berth-blanket.js)."""
import gzip
import json
import math
import os
import struct
import numpy as np
import bedding
import berth
from atlas import BANDS, HEIGHT
from berth import kept
from kit import FINISH, SHEET

SCALE = 8000                                             # an eighth of a millimetre
# The points his hands take it by: where he throws it open as he sits, and the end he draws over himself, first with
# the hand by the wall and then with the other.
# (along the bed and across it, on the flat cloth)
GRIPS = dict(fold=(.300, -1.690), wall=(-.585, -2.110), front=(-.585, -1.830))


def eased(P, nu, nv, rounds=6):
    """Wool this thick does not crease like paper: where the cloth bends sharply from one thread to the next it is drawn a
    little towards the threads beside it, the more the sharper; everything else stays where it was."""
    G = P.reshape(len(P), nu + 1, nv + 1, 3).astype(float)
    for _ in range(rounds):
        pull = np.zeros(G.shape[:3])
        mean = np.zeros_like(G)
        ways = np.zeros(G.shape[:3])
        for axis in (1, 2):
            g = np.moveaxis(G, axis, 1)
            a, b = g[:, 1:-1] - g[:, :-2], g[:, 2:] - g[:, 1:-1]
            la, lb = np.linalg.norm(a, axis=-1), np.linalg.norm(b, axis=-1)
            c = (a * b).sum(-1) / np.maximum(la * lb, 1e-9)
            bent = np.clip((math.cos(math.radians(38)) - c) / (math.cos(math.radians(38)) - math.cos(math.radians(100))), 0, 1)
            bent[(la < 1e-4) | (lb < 1e-4)] = 1
            w, m, n = (np.moveaxis(t, axis, 1) for t in (pull, mean, ways))
            w[:, 1:-1] = np.maximum(w[:, 1:-1], bent)
            m[:, 1:-1] += (g[:, :-2] + g[:, 2:]) / 2
            n[:, 1:-1] += 1
        G += .55 * pull[..., None] * (mean / np.maximum(ways, 1)[..., None] - G) * (ways > 0)[..., None]
    return G.reshape(P.shape)


def write(path):
    s = kept('blanket')
    nu, nv = [int(v) for v in s['size']]
    P, flat = eased(s['points'], nu, nv), s['flat'].astype(float)
    grips = {k: int(np.linalg.norm(flat - at, axis=1).argmin()) for k, at in GRIPS.items()}
    column = lambda x: int(np.abs(flat.reshape(nu + 1, nv + 1, 2)[:, 0, 0] - x).argmin())
    lo, hi = BANDS['paint'][0] + 6, BANDS['paint'][1] - 6
    unit = lambda q: [q[0] / SHEET * 8192 / 32767, q[1] / HEIGHT * 8192 / 32767]
    wool = lambda name: [*[(FINISH[name][0] >> k & 255) for k in (16, 8, 0)], 238]
    q = np.round(P * SCALE).astype(np.int16)
    steps = np.diff(q, axis=0, prepend=np.zeros((1, *q.shape[1:]), np.int16)).astype(np.int16)
    head = json.dumps(dict(nu=nu, nv=nv, scale=1 / SCALE, marks=[round(float(m), 4) for m in s['marks']], grips=grips, thick=.010, stripes=[[column(a), column(c)] for a, c in bedding.STRIPES],
                           uv=[unit((40, lo)), unit((40 + 384, lo + 384))], high=unit((0, hi - lo - 8))[1], tint=dict(top=wool('wool'), back=wool('woolback'), stripe=wool('woolstripe')), surface=[0, 247, 10, 0])).encode()
    head += b' ' * (-(8 + len(head)) % 4)
    blob = b'WOOL' + struct.pack('<I', len(head)) + head + np.ascontiguousarray(steps.transpose(2, 0, 1)).astype('<i2').tobytes() + np.round((flat - flat.min(0)) * 8000).astype('<i2').tobytes()
    data = gzip.compress(blob, 9, mtime=0)
    open(path, 'wb').write(data)
    print('blanket.bin', len(data) // 1024, 'KB', q.shape, 'moments, points')
