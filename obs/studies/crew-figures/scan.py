"""The CC BY 3.0 "Infinite" head scan by Lee Perry-Smith, as arrays.

Units are the scan's own (1 = 55 mm at the figures' scale); x to his left, y up, z forward.
The scan has closed eyes and a bald cap, which suits a sculpt: lids and scalp are real.
"""
import json
import os
import struct
import numpy as np
from sculpting import smoothstep, lerp

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/obs/head/LeePerrySmith.glb')
MID = -.11


def load():
    b = open(FILE, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, data = json.loads(b[20:20 + n]), b[28 + n:]

    def read(i, kind, width):
        a = j['accessors'][i]
        o = j['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(data, kind, a['count'] * width, o).reshape(-1, width)
    prim = j['meshes'][0]['primitives'][0]
    at = prim['attributes']
    p = read(at['POSITION'], '<f4', 3).astype(np.float64)
    uv = read(at['TEXCOORD_0'], '<f4', 2).astype(np.float64)
    f = read(prim['indices'], '<u2', 1).reshape(-1, 3).astype(int)
    _, first, inv = np.unique(np.round(p, 4), axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    g = inv[f]
    ok = (g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 2] != g[:, 0])
    return p[first], g[ok], uv[f[ok]]          # points, triangles, uv per corner


HEAD_Y = 1.649                    # the head's pivot over the deck, as HEAD_AT in src/obs/figure-size.js
SHRINK = .045                     # the scan is a large man; the figures are 1.82 m
FORWARD = -.012 / .055             # where the skull sits over the neck: the ear 2 cm ahead of the shoulder, 54 degrees up from C7


def settle(p):
    """From the sculpt to the figure: the middle of the face at x = 0, the head a size smaller, and
    set back over its neck."""
    p = np.asarray(p, float)
    q = np.array([MID, -.95, .2])
    k = smoothstep(-1.7, -.5, p[..., 1])[..., None]
    out = q + (p - q) * (1 - SHRINK * k)
    y, z = out[..., 1], out[..., 2]
    ahead = smoothstep(.5, 1.6, z)
    w = lerp(smoothstep(-1.25, .55, y), smoothstep(-1.25, -.55, y), ahead)
    out[..., 2] += FORWARD * w
    out[..., 0] -= MID
    return out
