"""Blender entry point: shapes -> one atlas -> bake -> files for the browser.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
      --python studies/droid/build/build.py -- OUT_DIR [--size 2048]
"""
import json
import os
import struct
import sys
import time
import numpy as np
import bpy
import bmesh
from mathutils import Vector
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import paint
import robot
from shapes import FINISH

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
SIZE = int(args[args.index('--size') + 1]) if '--size' in args else 2048
PUBLIC = os.path.join(HERE, '../../../public/assets/obs/droid')
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
os.makedirs(OUT, exist_ok=True)


def assemble(joints):
    """Two objects: every distinct shape, and the repeats that borrow its texture."""
    data = {k: dict(p=[], f=[], fin=[], jnt=[], loc=[], key=[]) for k in ('first', 'again')}
    seen, borrowed = {}, []
    for ji, j in enumerate(joints):
        away = np.array([(ji % 5) * 1.2, 0, (ji // 5) * 1.2])
        for p, f, finish, share in j.bits:
            key = (j.name, share, len(f)) if share else None
            if share and share.startswith(('bolt', 'rivet')):
                key = (share, len(f))
            kind = 'again' if key and key in seen else 'first'
            d = data[kind]
            if kind == 'again':
                borrowed.append((sum(map(len, d['f'])), seen[key], len(f)))
            elif key:
                seen[key] = sum(map(len, d['f']))
            base = sum(map(len, d['p']))
            d['p'].append(p + away)
            d['loc'].append(p)
            d['f'].append([tuple(i + base for i in q) for q in f])
            d['fin'].append(np.full(len(f), finish))
            d['jnt'].append(np.full(len(p), ji))
    out = []
    for kind, d in data.items():
        p, loc, jnt, fin = (np.concatenate(d[k]) for k in ('p', 'loc', 'jnt', 'fin'))
        me = bpy.data.meshes.new(kind)
        me.from_pydata(p.tolist(), [], [f for part in d['f'] for f in part])
        o = bpy.data.objects.new(kind, me)
        bpy.context.collection.objects.link(o)
        me.polygons.foreach_set('material_index', fin.astype(np.int32))
        me.attributes.new('local', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', loc.astype(np.float32).ravel())
        me.attributes.new('joint', 'INT', 'POINT').data.foreach_set('value', jnt.astype(np.int32))
        shade(o)
        out.append(o)
    return out, borrowed


def only(*objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[-1]


def shade(o):
    """Smooth over the broken edges, with the large faces kept flat."""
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


def area(o, uv):
    o.data.calc_loop_triangles()
    q = uv[np.array([t.loops[:] for t in o.data.loop_triangles])]
    a, b = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    return np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2


def unwrap(o, joints):
    share = np.array([dict(tray=.25, head=1.35).get(j.name, 1.) for j in joints])
    v = np.empty(len(o.data.loops), np.int32)
    o.data.loops.foreach_get('vertex_index', v)
    which = np.empty(len(o.data.vertices), np.int32)
    o.data.attributes['joint'].data.foreach_get('value', which)
    room = share[which[v]]
    only(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=0, area_weight=.4, margin_method='ADD')
    bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(o.data.loops) * 2, np.float32)
    layer = o.data.uv_layers.active.data
    layer.foreach_get('uv', uv)
    # The study's tray needs few pixels, the face and chest deserve more.
    uv = uv.reshape(-1, 2) * room[:, None]
    layer.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=1.6 / SIZE, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.uv_layers.active.data.foreach_get('uv', uv.reshape(-1))
    log('atlas filled', round(float(area(o, uv)), 3))
    return uv


def borrow(first, again, borrowed, uv):
    """Give each repeat the texture coordinates of the first of its kind."""
    out = np.zeros((len(again.data.loops), 2), np.float32)
    a, b = first.data.polygons, again.data.polygons
    for start, source, n in borrowed:
        for k in range(n):
            p, q = b[start + k], a[source + k]
            assert p.loop_total == q.loop_total
            out[p.loop_start:p.loop_start + p.loop_total] = uv[q.loop_start:q.loop_start + q.loop_total]
    return out


def corners(o, uv):
    """Triangles with position, normal and uv at every corner, by joint."""
    me = o.data
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    tri, vert, face = np.empty(n * 3, np.int32), np.empty(len(me.loops), np.int32), np.empty(n, np.int32)
    me.loop_triangles.foreach_get('loops', tri)
    me.loop_triangles.foreach_get('polygon_index', face)
    me.loops.foreach_get('vertex_index', vert)
    normal = np.empty(len(me.loops) * 3, np.float32)
    me.corner_normals.foreach_get('vector', normal)
    loc, jnt, fin = np.empty(len(me.vertices) * 3, np.float32), np.empty(len(me.vertices), np.int32), np.empty(len(me.polygons), np.int32)
    me.attributes['local'].data.foreach_get('vector', loc)
    me.attributes['joint'].data.foreach_get('value', jnt)
    me.polygons.foreach_get('material_index', fin)
    v = vert[tri]
    return loc.reshape(-1, 3)[v], normal.reshape(-1, 3)[tri], uv[tri], jnt[v], np.repeat(fin[face], 3)


def write(joints, parts, path):
    p, n, uv, jnt, fin = (np.concatenate([q[k] for q in parts]) for k in range(5))
    q = p.reshape(-1, 3, 3)
    face = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    size = np.linalg.norm(face, axis=1)
    wrong = (face * n.reshape(-1, 3, 3).mean(1)).sum(1) < -.2 * size
    wrong &= size > 2e-7
    for i in np.flatnonzero(wrong)[:12]:
        log('face turned away', joints[jnt[i * 3]].name, FINISH[fin[i * 3]], q[i].mean(0).round(3), 'area mm2', round(float(size[i]) * 5e5, 1))
    log('faces turned away', int(wrong.sum()))
    P, N, U = np.round(p * 32000).astype(np.int16), np.round(np.clip(n, -1, 1) * 32767).astype(np.int16), np.round(np.clip(uv * [1, -1] + [0, 1], 0, 1) * 65535).astype(np.uint16)
    head, blobs, at, tris = [], [], 0, 0
    for i, j in enumerate(joints):
        m = jnt == i
        row = np.concatenate([P[m].view(np.uint16), N[m].view(np.uint16), U[m]], 1)
        uniq, index = np.unique(row, axis=0, return_inverse=True)
        index = index.reshape(-1, 3)
        index = index[(index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])]
        assert len(uniq) < 65536, j.name
        # Triangle order of first use keeps the file and the vertex cache friendly.
        order = np.full(len(uniq), -1)
        flat = index.ravel()
        _, firsts = np.unique(flat, return_index=True)
        seq = flat[np.sort(firsts)]
        order[seq] = np.arange(len(seq))
        uniq, index = uniq[seq], order[index]
        columns = [uniq[:, 0:3], uniq[:, 3:6], uniq[:, 6:8]] + [index.astype(np.uint16)]
        blob = b''.join(np.ascontiguousarray(c).astype('<u2').tobytes() for c in columns)
        blob += b'\0' * (-len(blob) % 4)
        head.append(dict(name=j.name, vertices=len(uniq), triangles=len(index), at=at))
        blobs.append(blob)
        at += len(blob)
        tris += len(index)
    spec = dict(parts=head, head=robot.HEAD, face=robot.FACE, battery=robot.BATTERY, rotor=robot.ROTOR, rams=robot.RAMS)
    text = json.dumps(spec, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sI', b'DR17', len(text)) + text + b''.join(blobs))
    log('wrote', os.path.basename(path), os.path.getsize(path) // 1024, 'KB', {h['name']: h['triangles'] for h in head})
    count = {h['name']: h['triangles'] for h in head}
    pairs = sum(2 * count[k] for k in ('upperArm', 'forearm', 'hand', 'thumb', 'thigh', 'link', 'shin', 'foot')) + 8 * sum(count['finger' + c] for c in 'abc')
    pairs += 2 * sum(count[k + e] for k in robot.RAMS for e in ('Barrel', 'Rod')) + count['chassis'] + count['neck'] + count['head'] + count['cradle'] + 2 * count['rotor']
    log('triangles on the robot', pairs, 'stored', tris)


for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
joints = robot.robot()
log('shaped', len(joints), 'joints')
(first, again), borrowed = assemble(joints)
log('assembled', len(first.data.polygons), 'faces and', len(again.data.polygons), 'repeats')
uv = unwrap(first, joints)
paint.bake(first, again, joints, OUT, SIZE, log)
os.makedirs(PUBLIC, exist_ok=True)
write(joints, [corners(first, uv), corners(again, borrow(first, again, borrowed, uv))], os.path.join(PUBLIC, 'droid.bin'))
paint.pack(OUT, PUBLIC, log)
