"""Bodies to a file for the browser: quantised, split into pieces of under 65,536 points, gzipped."""
import gzip
import json
import math
import struct
import numpy as np
from atlas import HEIGHT
from kit import FINISH, NAMES, SHEET, normals


def corners(body, shade=None):
    """One row per triangle corner: position, normal, sheet pixels, tint, shade, metal, rough, dirt, wear, glow."""
    P = np.concatenate(body.points)
    n = normals(P, body.faces)
    size = np.array([len(f) for f in body.faces])
    first = np.r_[0, np.cumsum(size)[:-1]]
    flat = np.concatenate([np.asarray(f) for f in body.faces])
    uv = np.concatenate(body.uvs)
    fan = [first[k] + np.array([(0, i, i + 1) for i in range(1, size[k] - 1)]).ravel() for k in range(len(size))]
    pick = np.concatenate(fan)
    face = np.repeat(np.arange(len(size)), (size - 2) * 3)
    colour = np.array([[(FINISH[k][0] >> s & 255) / 255 for s in (16, 8, 0)] for k in NAMES])
    rest = np.array([FINISH[k][1:] for k in NAMES])
    fin = np.array(body.finish)[face]
    tint = np.clip(colour[fin] * np.array([np.broadcast_to(t, 3) for t in body.tint], float)[face], 0, 1)
    ao = shade[flat[pick]] if shade is not None else np.ones(len(pick))
    dirt = np.concatenate(body.dirt)[pick] + rest[fin, 3]
    wear = np.concatenate(body.wear)[pick] + rest[fin, 2] * .35
    return dict(p=P[flat[pick]], n=n[pick], uv=uv[pick], tint=tint, ao=ao, metal=rest[fin, 0], rough=rest[fin, 1], dirt=dirt, wear=wear * (rest[fin, 2] > 0), glow=np.concatenate(body.glow)[pick])


def pieces(c, limit=60000, cuts=0):
    """Split along the longest side until every piece fits a 16-bit index (and stays worth culling)."""
    q = np.concatenate([np.clip(np.round(c['uv'] / [SHEET, HEIGHT] * 2048) * 4, -32767, 32767).astype(np.int16).view(np.uint16)], 1)
    assert np.abs(c['uv']).max() < SHEET * 4, 'sheet coordinates out of range'
    byte = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
    nor = np.round(np.concatenate([c['n'], np.clip(c['glow'], -1, 1)[:, None]], 1) * 127).astype(np.int8)
    tint = byte(np.column_stack([c['tint'], np.round(c['ao'] * 63) / 63]))
    surf = byte(np.column_stack([c['metal'], c['rough'], c['dirt'], c['wear']]))
    todo, out = [(np.arange(len(q) // 3), cuts)], []
    while todo:
        tri, left = todo.pop()
        rows = (tri[:, None] * 3 + np.arange(3)).ravel()
        p = c['p'][rows]
        lo, hi = p.min(0), p.max(0)
        centre, scale = (lo + hi) / 2, float((hi - lo).max()) / 2 or 1e-3
        pos = (np.round((p - centre) / scale * 8191) * 4).astype(np.int16)
        row = np.concatenate([pos.view(np.uint8).reshape(len(rows), 6), nor[rows].view(np.uint8), q[rows].view(np.uint8).reshape(len(rows), 4), tint[rows], surf[rows]], 1)
        key = np.ascontiguousarray(row).view(np.dtype((np.void, row.shape[1]))).ravel()
        _, firsts, index = np.unique(key, return_index=True, return_inverse=True)
        if len(firsts) > limit or left > 0:
            m = p.reshape(-1, 3, 3).mean(1)
            axis = int((hi - lo).argmax())
            order = np.argsort(m[:, axis], kind='stable')
            half = len(order) // 2
            todo += [(tri[order[half:]], left - 1), (tri[order[:half]], left - 1)]
            continue
        # Number the points in order of use: friendlier to the vertex cache and to gzip.
        rank = np.empty(len(firsts), np.int64)
        _, use = np.unique(index, return_index=True)
        order = np.argsort(use)
        rank[order] = np.arange(len(order))
        keep = firsts[order]
        index = rank[index].reshape(-1, 3)
        index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])]
        out.append(dict(centre=centre, scale=scale, half=(hi - lo) / 2 / scale, radius=float(np.linalg.norm(p - centre, axis=1).max()), pos=pos[keep], nor=nor[rows][keep], uv=q[rows][keep], tint=tint[rows][keep], surf=surf[rows][keep], index=index.astype(np.uint16)))
    return out


def split_bytes(a):
    """Differences between neighbours, low and high bytes apart: gzip then finds the repeats."""
    a = np.ascontiguousarray(a).view(np.uint16).astype(np.int32)
    d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int32)).astype(np.int64) & 0xffff
    d = d.T.astype('<u2')
    return (d & 255).astype(np.uint8).tobytes() + (d >> 8).astype(np.uint8).tobytes()


def write(path, bodies, shades, extra, log=print):
    head, blob, tris, verts = [], b'', {}, 0
    for body in bodies:
        entry = dict(name=body.name, pieces=[])
        for q in pieces(corners(body, shades.get(body.name)), cuts=getattr(body, 'cuts', 0)):
            entry['pieces'].append(dict(points=len(q['pos']), corners=int(q['index'].size), at=len(blob), centre=[round(float(v), 5) for v in q['centre']], scale=round(q['scale'], 6), radius=round(q['radius'], 4), half=[round(float(v), 4) for v in q['half']]))
            planes = lambda a: np.ascontiguousarray(a).view(np.uint8).reshape(len(a), -1).T.tobytes()
            blob += split_bytes(q['pos']) + split_bytes(q['uv']) + planes(q['nor']) + planes(q['tint']) + planes(q['surf']) + split_bytes(q['index'].reshape(-1, 1))
            verts += len(q['pos'])
        tris[body.name] = sum(p['corners'] for p in entry['pieces']) // 3
        head.append(entry)
    text = json.dumps(dict(nodes=head, **extra), separators=(',', ':')).encode()
    raw = struct.pack('<4sI', b'CRFT', len(text)) + text + blob
    with open(path, 'wb') as f:
        f.write(gzip.compress(raw, 9, mtime=0))
    import os
    log(os.path.basename(path), os.path.getsize(path) // 1024, 'KB from', len(raw) // 1024, 'KB', verts, 'points', tris)
    return tris
