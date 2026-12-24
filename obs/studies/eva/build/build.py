"""Blender entry point for the suits, the laser rifle and its cradle: shapes -> one atlas -> bake -> browser files.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/eva/build/build.py -- WORK_DIR [--size 2048]
"""
import json
import os
import struct
import sys
import time
import numpy as np
import bpy
import bmesh
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit
import shapes
shapes.FINISH = kit.FINISH
import coat
import rifle
import suit
from kit import FINISH

args = sys.argv[sys.argv.index('--') + 1:]
OUT, SIZE = args[0], int(args[args.index('--size') + 1]) if '--size' in args else 2048
PUBLIC = os.path.join(HERE, '../../../public/assets/obs/eva')
UNIT = 13000  # steps in a metre
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
os.makedirs(OUT, exist_ok=True)
PLAIN = ('glass', 'glow')  # drawn in a colour of their own, without the images
# Where each stands while it is baked: together with what shades it, apart from what it replaces.
PLACE = dict(tag2=4, tag3=5, rifle=7, glow=7, cradle=7)
FINER = dict(rifle=1.5, tag1=1.4, tag2=1.4, tag3=1.4)


def assemble(nodes):
    """Two objects: every distinct shell, and those that borrow its texture (repeats and mirror images)."""
    data = {k: dict(p=[], f=[], fin=[], node=[], loc=[], uv=[], sew=[]) for k in ('first', 'again')}
    count = dict(first=[0, 0], again=[0, 0])  # points, faces
    seen, borrowed = {}, []

    def put(kind, b, node, away):
        d, (points, faces) = data[kind], count[kind]
        d['p'].append(b['p'] + [away, 0, 0])
        d['loc'].append(b['p'])
        d['f'] += [tuple(i + points for i in q) for q in b['f']]
        d['fin'].append(np.full(len(b['f']), b['finish']))
        d['node'].append(np.full(len(b['p']), node))
        d['uv'].append(b['uv'])
        d['sew'].append(b['sew'] if b['sew'] is not None else np.zeros((len(b['p']), 5)))
        count[kind] = [points + len(b['p']), faces + len(b['f'])]
        return faces
    for ni, n in enumerate(nodes):
        home = {}
        for bi, b in enumerate(n.bits):
            away = PLACE.get(n.name, 0)
            key = (b['share'], len(b['f'])) if b['share'] else None
            if n.name in PLAIN:
                put('again', b, ni, away)
            elif b['mirror'] is not None:
                source, flip = home[b['mirror']]
                borrowed.append((put('again', b, ni, away), source, len(b['f']), not flip))
            elif key and key in seen:
                home[bi] = (seen[key], False)
                borrowed.append((put('again', b, ni, away), seen[key], len(b['f']), False))
            else:
                home[bi] = (put('first', b, ni, away), False)
                if key:
                    seen[key] = home[bi][0]
    out = []
    for kind, d in data.items():
        p, loc, node, fin = (np.concatenate(d[k]) for k in ('p', 'loc', 'node', 'fin'))
        me = bpy.data.meshes.new(kind)
        me.from_pydata(p.tolist(), [], d['f'])
        o = bpy.data.objects.new(kind, me)
        bpy.context.collection.objects.link(o)
        me.polygons.foreach_set('material_index', fin.astype(np.int32))
        me.attributes.new('local', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', loc.astype(np.float32).ravel())
        me.attributes.new('joint', 'INT', 'POINT').data.foreach_set('value', node.astype(np.int32))
        sew = np.concatenate(d['sew']).astype(np.float32)
        me.attributes.new('sew', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', sew[:, :3].copy().ravel())
        me.attributes.new('rows', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.c_[sew[:, 3:5], 0 * sew[:, 0]].astype(np.float32).ravel())
        shade(o)
        out.append(o)
    patterns = []
    at = 0
    for uv, n in zip(data['first']['uv'], map(len, data['first']['fin'])):
        if uv is not None:
            patterns.append((at, uv))
        at += n
    return out, borrowed, patterns


def only(*objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[-1]


def shade(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = bool(len(e.link_faces) == 2 and e.calc_face_angle(0) < np.radians(58))
    bm.to_mesh(o.data)
    bm.free()
    only(o)
    m = o.modifiers.new('n', 'WEIGHTED_NORMAL')
    m.mode, m.weight, m.keep_sharp = 'FACE_AREA_WITH_ANGLE', 60, True
    bpy.ops.object.modifier_apply(modifier=m.name)


def flat_area(o, uv, chosen=None):
    o.data.calc_loop_triangles()
    tris = [t for t in o.data.loop_triangles if chosen is None or chosen[t.polygon_index]]
    q = uv[np.array([t.loops[:] for t in tris])]
    a, b = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    return np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2, sum(t.area for t in tris)


def unwrap(o, names, patterns):
    me = o.data
    cloth = np.zeros(len(me.polygons), bool)
    for at, uv in patterns:
        cloth[at:at + len(uv)] = True
    only(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    me.polygons.foreach_set('select', ~cloth)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=0, area_weight=.4, margin_method='ADD')
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(me.loops) * 2, np.float32)
    layer = me.uv_layers.active.data
    layer.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    drawn, real = flat_area(o, uv, ~cloth)
    scale = (drawn / real) ** .5
    for at, patch in patterns:
        for k, corners in enumerate(patch):
            q = me.polygons[at + k]
            uv[q.loop_start:q.loop_start + q.loop_total] = np.array(corners) * scale
    v, which = np.empty(len(me.loops), np.int32), np.empty(len(me.vertices), np.int32)
    me.loops.foreach_get('vertex_index', v)
    me.attributes['joint'].data.foreach_get('value', which)
    uv = uv * np.array([FINER.get(k, 1.) for k in names])[which[v]][:, None]
    uv = uv.astype(np.float32)
    layer.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=1.6 / SIZE, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    out = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers.active.data.foreach_get('uv', out)
    out = out.reshape(-1, 2)
    drawn, real = flat_area(o, out)
    log('atlas filled', round(float(drawn), 3), 'texels in a millimetre', round((drawn / real) ** .5 * SIZE / 1000, 2))
    return out


def borrow(first, again, borrowed, uv):
    out = np.zeros((len(again.data.loops), 2), np.float32)
    a, b = first.data.polygons, again.data.polygons
    for start, source, n, flip in borrowed:
        for k in range(n):
            p, q = b[start + k], a[source + k]
            assert p.loop_total == q.loop_total
            part = uv[q.loop_start:q.loop_start + q.loop_total]
            out[p.loop_start:p.loop_start + p.loop_total] = part[::-1] if flip else part
    return out


def corners(o, uv):
    me = o.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    tri, vert = np.empty(n * 3, np.int32), np.empty(len(me.loops), np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    me.loops.foreach_get('vertex_index', vert)
    normal, loc, node = np.empty(len(me.loops) * 3, np.float32), np.empty(len(me.vertices) * 3, np.float32), np.empty(len(me.vertices), np.int32)
    me.corner_normals.foreach_get('vector', normal)
    me.attributes['local'].data.foreach_get('vector', loc)
    me.attributes['joint'].data.foreach_get('value', node)
    v = vert[tri]
    return loc.reshape(-1, 3)[v], normal.reshape(-1, 3)[tri], uv[tri], node[v]


def write(nodes, parts, path):
    p, n, uv, node = (np.concatenate([q[k] for q in parts]) for k in range(4))
    q = p.reshape(-1, 3, 3)
    face = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    size = np.linalg.norm(face, axis=1)
    wrong = ((face * n.reshape(-1, 3, 3).mean(1)).sum(1) < -.2 * size) & (size > 2e-7)
    log('faces turned away', int(wrong.sum()), [q[i].mean(0).round(3).tolist() for i in np.flatnonzero(wrong)[:8]])
    assert np.abs(p).max() * UNIT < 32767
    P = np.round(p * UNIT).astype(np.int16)
    N = np.round(n / np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None] * 127).astype(np.int8)
    U = np.round(np.clip(uv * [1, -1] + [0, 1], 0, 1) * 65535).astype(np.uint16)
    head, blobs, at = [], [], 0
    for i, k in enumerate(nodes):
        m = node == i
        row = np.concatenate([P[m].astype(np.int32), N[m].astype(np.int32), U[m].astype(np.int32)], 1)
        uniq, index = np.unique(row, axis=0, return_inverse=True)
        index = index.reshape(-1, 3)
        index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])]
        order, flat = np.full(len(uniq), -1), index.ravel()
        _, firsts = np.unique(flat, return_index=True)
        seq = flat[np.sort(firsts)]
        order[seq] = np.arange(len(seq))
        uniq, index = uniq[seq], order[index]
        wide = len(uniq) > 65535
        blob = b''
        for c, t in ((index, '<u4' if wide else '<u2'), (uniq[:, 0:3], '<i2'), (uniq[:, 6:8], '<u2'), (uniq[:, 3:6], 'i1')):
            blob += np.ascontiguousarray(c).astype(t).tobytes()
            blob += b'\0' * (-len(blob) % 4)
        lo, hi = p[m].min(0).round(3).tolist(), p[m].max(0).round(3).tolist()
        head.append(dict(name=k.name, vertices=len(uniq), triangles=len(index), wide=wide, at=at, min=lo, max=hi))
        blobs.append(blob)
        at += len(blob)
    text = json.dumps(dict(unit=UNIT, parts=head), separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sI', b'EVA3', len(text)) + text + b''.join(blobs))
    log('wrote', os.path.getsize(path) // 1024, 'KB')
    for h in head:
        log(h)


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
nodes = suit.suit() + rifle.rifle()
names = [n.name for n in nodes]
log('shaped', names)
for n in nodes:
    tally = {}
    for b in n.bits:
        tally[FINISH[b['finish']]] = tally.get(FINISH[b['finish']], 0) + sum(len(q) - 2 for q in b['f'])
    log(n.name, sum(tally.values()), tally)
(first, again), borrowed, patterns = assemble(nodes)
log('assembled', len(first.data.polygons), 'faces and', len(again.data.polygons), 'repeats')
uv = unwrap(first, names, patterns)
plates = {n.name: (float(n.p[0]), float(n.p[1])) for n in nodes if hasattr(n, 'R')}
coat.bake(first, again, names, plates, OUT, SIZE, log)
os.makedirs(PUBLIC, exist_ok=True)
write(nodes, [corners(first, uv), corners(again, borrow(first, again, borrowed, uv))], os.path.join(PUBLIC, 'gear.bin'))
coat.pack(OUT, PUBLIC, log)
