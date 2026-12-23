"""Thin the sculpt, unwrap it, paint it, hang it on the old rig and write a GLB."""
import functools
import json
import os
import struct
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from coarse import coarse
import coat
import fit_cat as cat
import sit_cat as sit
from detail import Mesh
from sculpt import V, lerp, smoothstep

HERE = os.path.dirname(os.path.abspath(__file__))
RIG = os.path.join(HERE, '../../public/assets/obs/lucy/lucy-cabin.glb')
TRIS, HEAD_TEXELS = 33000, 2.0
TAILS = {'pelvis': 'Bone.001', 'Bone.001': 'Bone.002', 'Bone.002': 'Bone.004', 'Bone.004': 'nose', 'tail1': 'tail2', 'tail2': 'tail3', 'tail3': 'tail4', 'tail4': 'tail5', 'tail5': 'tailTip'}
for _n in 'LR':
    TAILS.update({f'leg1_{_n}': f'leg2_{_n}', f'leg2_{_n}': f'leg3_{_n}', f'leg3_{_n}': f'feet_{_n}', f'feet_{_n}': f'toe_{_n}', f'paw1_{_n}': f'paw2_{_n}', f'paw2_{_n}': f'paw3_{_n}', f'paw3_{_n}': f'claw_{_n}'})
to = lambda p: Vector((float(p[0]), float(-p[2]), float(p[1])))


def only(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o:
        x.select_set(True)
    bpy.context.view_layer.objects.active = o[-1]


def points(o):
    p = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


def thin(o, eye):
    t = o.modifiers.new('t', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier=t.name)
    size = np.ptp(points(o), axis=0)
    # Evenly first: weighted thinning alone would spend everything on the face.
    e = o.modifiers.new('e', 'DECIMATE')
    e.ratio = min(1, TRIS * 4.5 / len(o.data.polygons))
    bpy.ops.object.modifier_apply(modifier=e.name)
    p = points(o)
    x, y, z = p.T
    keep = .55 * smoothstep(1.95, 2.10, z + .3 * (y - 1.9))
    keep = np.maximum(keep, smoothstep(2.34, 2.46, z) * smoothstep(1.50, 1.60, y))
    for s in (-1, 1):
        keep = np.maximum(keep, smoothstep(.24, .15, np.linalg.norm(p - eye * V(s, 1, 1), axis=1)))
    keep = np.maximum(keep, .60 * smoothstep(.30, .20, y))
    keep = np.maximum(keep, .34 * smoothstep(1.0, .8, y))                      # a leg is a thin column: every facet shows on its edge
    keep = np.maximum(keep, .65 * smoothstep(-.55, -.70, z))                     # the tail must stay round
    keep = np.maximum(keep, .16)                                               # the back bends when she sits
    d = o.modifiers.new('d', 'DECIMATE')
    d.ratio = TRIS / len(o.data.polygons)
    g = o.vertex_groups.new(name='dense')
    for level in np.linspace(.1, 1, 10):
        g.add(np.flatnonzero(np.abs(keep - level) <= .05).tolist(), float(level), 'REPLACE')
    d.vertex_group, d.invert_vertex_group, d.vertex_group_factor = 'dense', True, .9
    bpy.ops.object.modifier_apply(modifier=d.name)
    o.vertex_groups.clear()
    lost = np.abs(np.ptp(points(o), axis=0) - size).max()
    assert lost < .03 and len(o.data.polygons) < TRIS * 1.05, ('thinned badly', len(o.data.polygons), lost)


def folded(tri_uv, size=1400):
    """Faces that lie on top of another face in the picture."""
    owner = np.full((size, size), -1, np.int32)
    out = np.zeros(len(tri_uv), bool)
    for i, t in enumerate(tri_uv * size - .5):
        lo, hi = np.floor(t.min(0)).astype(int).clip(0, size - 1), np.ceil(t.max(0)).astype(int).clip(0, size - 1)
        e1, e2 = t[1] - t[0], t[2] - t[0]
        det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        dx, dy = X - t[0, 0], Y - t[0, 1]
        v, w = (dx * e2[1] - dy * e2[0]) / det, (dy * e1[0] - dx * e1[1]) / det
        on = np.minimum(np.minimum(v, w), 1 - v - w) > .04
        there = owner[Y[on], X[on]]
        if (there >= 0).any():
            out[i] = True
        else:
            owner[Y[on], X[on]] = i
    return out


def lifted(uv, among, turn):
    """The faces, among those lifted so far, that still lie on another one."""
    out, i = np.zeros(len(among), bool), np.flatnonzero(among)
    out[i] = folded(uv.reshape(-1, 3, 2)[i] - np.array((4 * turn, 0)))
    return out


def unwrap(o):
    """uv: the picture, with extra texels on the head. hair: even density for the strands."""
    me = o.data
    me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=.0025, area_weight=.2)
    bpy.ops.object.mode_set(mode='OBJECT')
    n = len(me.loops)
    vert, uv = np.empty(n, np.int32), np.empty(n * 2, np.float32)
    me.loops.foreach_get('vertex_index', vert)
    me.uv_layers['uv'].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    p = points(o)
    tri = p[vert].reshape(-1, 3, 3)
    t2 = uv.reshape(-1, 3, 2)
    area = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1).sum()
    a, b = t2[:, 1] - t2[:, 0], t2[:, 2] - t2[:, 0]
    density = float(np.sqrt(area / np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum()))      # sculpt units per uv unit
    hair = uv.copy()
    # A projected island can fold over itself: lift what lies on top into islands of its own.
    top = np.ones(len(vert) // 3, bool)
    for turn in range(1, 5):
        top = lifted(uv, top, turn - 1)
        if not top.any():
            break
        uv[np.repeat(top, 3)] += (4, 0)
    # Grow the islands of the head, then pack again without touching their sizes.
    ids = np.unique(np.round(np.c_[vert, uv * 1e5]).astype(np.int64), axis=0, return_inverse=True)[1].ravel()
    lab = np.arange(ids.max() + 1)
    f = ids.reshape(-1, 3)
    for _ in range(200):
        new = lab.copy()
        for i, j in ((0, 1), (1, 2), (2, 0)):
            np.minimum.at(new, f[:, i], lab[f[:, j]])
            np.minimum.at(new, f[:, j], lab[f[:, i]])
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    isle = lab[ids]
    z = p[vert, 2]
    mean = np.bincount(isle, z) / np.maximum(np.bincount(isle), 1)
    big = (mean[isle] > 2.04)[:, None]
    uv = np.where(big, uv * HEAD_TEXELS, uv)
    me.uv_layers['uv'].data.foreach_set('uv', uv.ravel())
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=.004, rotate=True, scale=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers['uv'].data.foreach_get('uv', uv := np.empty(n * 2, np.float32))
    left = int(folded(uv.reshape(-1, 3, 2)).sum())
    assert left < 12, f'{left} faces share their place in the picture'
    return vert, uv.reshape(-1, 2), hair, density


def heat(o):
    a = bpy.data.armatures.new('rig')
    r = bpy.data.objects.new('rig', a)
    bpy.context.collection.objects.link(r)
    only(r)
    bpy.ops.object.mode_set(mode='EDIT')
    for n, t in TAILS.items():
        b = a.edit_bones.new(n)
        b.head, b.tail = to(cat.JOINTS[n]), to(cat.JOINTS[t])
    bpy.ops.object.mode_set(mode='OBJECT')
    only(o, r)
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names = [g.name for g in o.vertex_groups]
    w = np.zeros((len(o.data.vertices), len(names)), np.float32)
    for v in o.data.vertices:
        for g in v.groups:
            w[v.index, g.group] = g.weight
    return names, w


def tune(p, c, w, names, mesh):
    k = {n: i for i, n in enumerate(names)}
    x, y, z = p.T
    # The skull is one bone: nothing on the face may stretch.
    head = smoothstep(.40, .74, cat.nape(c))
    w *= (1 - head)[:, None]
    w[:, k['Bone.004']] += head
    # The blade slides under the skin with the leg; this rig drives it from the shoulder.
    for s, n in ((-1, 'R'), (1, 'L')):
        d, t = coat.along(p, V(s * .14, 1.88, 1.16), V(s * .32, 1.46, 1.46))
        g = smoothstep(.34, .10, d) * lerp(.55, .9, t) * smoothstep(0, .10, x * s) * (1 - head)
        g = np.maximum(g - w[:, k['paw1_' + n]] - w[:, k['paw2_' + n]], 0)
        w *= (1 - g)[:, None]
        w[:, k['paw1_' + n]] += g
        # Wrist to toes, and hock to toes, stay firm.
        for foot, top, front in (('paw3_', .25, .6), ('feet_', .16, -.8)):
            on = (x * s > 0) & ((z > .7) if front > 0 else (z < .7)) & (y < .6)
            band = .12 if front > 0 else .055                                 # the wrist folds right over in the walk: spread the bend
            g = on * smoothstep(top + band, top - band, y)
            w *= (1 - g)[:, None]
            w[:, k[foot + n]] += g
    # Back and belly go with the spine, not with the legs, and bend over a long stretch of it: with
    # the legs' share left in, a gallop or a stretch breaks the back behind the shoulders.
    ax = np.abs(x)
    back = smoothstep(1.50, 1.80, y) * smoothstep(.34, .06, ax)
    belly = smoothstep(.32, .10, ax) * smoothstep(1.42, 1.15, y) * smoothstep(.66, .80, y) * smoothstep(.25, .60, z) * smoothstep(1.55, 1.25, z)
    core = np.maximum(back, belly) * smoothstep(-.45, -.10, z) * smoothstep(2.02, 1.72, z) * (1 - head)
    at = np.array([.10, .92, 1.74])                                           # where pelvis, loin and chest each rule alone
    spot = np.interp(z, at, np.arange(3))
    spine = np.stack([np.where(np.abs(spot - i) < .5, .75 - (spot - i) ** 2, .5 * np.maximum(0, 1.5 - np.abs(spot - i)) ** 2) for i in range(3)], 1)
    spine /= spine.sum(1, keepdims=True)
    w *= (1 - core)[:, None]
    for i, name in enumerate(('pelvis', 'Bone.001', 'Bone.002')):
        w[:, k[name]] += core * spine[:, i]
    for _ in range(3):
        w = .5 * w + .5 * mesh.mean(w)
    # Loose skin round the elbow and the flank gives way over a wide band.
    loose = (.5 * (1 - head) * smoothstep(.62, .85, y))[:, None]
    for _ in range(12):
        w = w * (1 - loose) + mesh.mean(w) * loose
    # The tail bends as one curve: hand over evenly from joint to joint.
    chain = ['pelvis', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5']
    at = np.array([-.20, -.80, -1.22, -1.62, -2.02, -2.42])                   # middle of each bone
    on = smoothstep(-.42, -.62, z) * smoothstep(1.40, 1.52, y)
    share = np.zeros((len(p), len(chain)), np.float32)
    spot = np.interp(-z, -at, np.arange(len(at)))
    for i in range(len(chain)):
        d = np.abs(spot - i)                                                 # a quadratic spline: no knuckle shows at a joint
        share[:, i] = np.where(d < .5, .75 - d * d, .5 * np.maximum(0, 1.5 - d) ** 2)
    w *= (1 - on)[:, None]
    for i, name in enumerate(chain):
        w[:, k[name]] += on * share[:, i]
    return w / np.maximum(w.sum(1, keepdims=True), 1e-6)


def shade(o, p, n):
    """Ambient occlusion per vertex; the ground is not counted."""
    tree = BVHTree.FromPolygons([tuple(v) for v in p.tolist()], [tuple(f.vertices) for f in o.data.polygons])
    rng = np.random.default_rng(3)
    d = rng.normal(size=(40, 3))
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    out = np.empty(len(p), np.float32)
    for i in range(len(p)):
        q = Vector((p[i] + n[i] * .012).tolist())
        c = d @ n[i]
        hit = sum(c[j] for j in range(40) if c[j] > .05 and tree.ray_cast(q, Vector(d[j].tolist()), .7)[0] is not None)
        out[i] = 1 - hit / max(1e-6, c[c > .05].sum())
    return out


def picture(tri_uv, tri_p, tri_n, tri_c, tri_r, size):
    """Rasterise the unwrap: position, normal, hair direction and place on the rest pose for every texel."""
    pos, nor, lie, rest = (np.zeros((size, size, 3), np.float32) for _ in range(4))
    done = np.zeros((size, size), bool)
    for uv, a, b, c, r in zip(tri_uv * size - .5, tri_p, tri_n, tri_c, tri_r):
        lo, hi = np.floor(uv.min(0) - 1.5).astype(int).clip(0, size - 1), np.ceil(uv.max(0) + 1.5).astype(int).clip(0, size - 1)
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        e1, e2 = uv[1] - uv[0], uv[2] - uv[0]
        det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-9:
            continue
        dx, dy = X - uv[0, 0], Y - uv[0, 1]
        v, w = (dx * e2[1] - dy * e2[0]) / det, (dy * e1[0] - dx * e1[1]) / det
        u = 1 - v - w
        inside = (u >= 0) & (v >= 0) & (w >= 0)
        slack = 1.6 / np.sqrt(abs(det))
        near = (u > -slack) & (v > -slack) & (w > -slack) & ~done[Y, X]
        on = inside | near
        k = np.stack([u, v, w], -1)[on]
        yy, xx = Y[on], X[on]
        pos[yy, xx], nor[yy, xx], lie[yy, xx], rest[yy, xx] = k @ a, k @ b, k @ c, k @ r
        done[Y[inside], X[inside]] = True
    return pos, nor, lie, rest, np.abs(pos).sum(2) > 0


def bleed(art, on, rings):
    """Carry the colours out past the edge of every island, or the seams show as pale dots."""
    known = on.copy()
    for _ in range(rings):
        total, count = np.zeros(art.shape[:2] + (3,), np.float32), np.zeros(art.shape[:2], np.float32)
        for ax, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, way, ax)
            total += np.roll(art[..., :3], way, ax) * k[..., None]
            count += k
        new = ~known & (count > 0)
        art[new, :3] = total[new] / count[new][:, None]
        known |= new


def glb(path, attrs, index, extras, morphs, far):
    kinds = {np.dtype(np.float32): 5126, np.dtype(np.uint8): 5121, np.dtype(np.uint16): 5123, np.dtype(np.int16): 5122}
    out, views, acc = bytearray(), [], []

    def put(a, name, target):
        size = a.shape[1] * a.itemsize if a.ndim > 1 else a.itemsize
        pad = (-size) % 4 if target == 34962 else 0
        raw = np.ascontiguousarray(a).view(np.uint8).reshape(len(a), size)
        raw = np.c_[raw, np.zeros((len(a), pad), np.uint8)] if pad else raw
        while len(out) % 4:
            out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': raw.size, 'target': target, **({'byteStride': size + pad} if target == 34962 else {})})
        out.extend(raw.tobytes())
        e = {'bufferView': len(views) - 1, 'componentType': kinds[a.dtype], 'count': len(a), 'type': 'SCALAR' if a.ndim == 1 else f'VEC{a.shape[1]}'}
        if a.dtype != np.float32 and name not in ('JOINTS_0', 'INDEX'):
            e['normalized'] = True
        if name in ('POSITION', 'SHIFT'):
            e['min'], e['max'] = a.min(0).tolist(), a.max(0).tolist()
        acc.append(e)
        return len(acc) - 1
    prim = {'attributes': {k: put(v, k, 34962) for k, v in attrs.items()}, 'indices': put(index, 'INDEX', 34963),
            'targets': [{'POSITION': put(d, 'SHIFT', 34962), 'NORMAL': put(n, 'TILT', 34962)} for d, n in morphs.values()]}
    light = {'attributes': {'POSITION': prim['attributes']['POSITION']}, 'indices': put(far, 'INDEX', 34963)}
    while len(out) % 4:
        out.append(0)
    j = {'asset': {'version': '2.0', 'generator': 'lucy-fur'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [0, 1]}],
         'nodes': [{'name': 'Lucy body', 'mesh': 0, 'extras': extras}, {'name': 'Lucy body far', 'mesh': 1}], 'meshes': [{'primitives': [prim], 'weights': [0] * len(morphs), 'extras': {'targetNames': list(morphs)}}, {'primitives': [light]}], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
    t = json.dumps(j, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))


FAR = 11000                                                                    # triangles for small pictures


def joints():
    b = open(RIG, 'rb').read()
    j = json.loads(b[20:20 + struct.unpack('<I', b[12:16])[0]])
    return [j['nodes'][i]['name'] for i in j['skins'][0]['joints']]


def carry(m, p):
    """Where the points p of the thinned skin lie on the rest pose."""
    tri = np.vstack([m.q[:, :3], m.q[:, [0, 2, 3]]])
    tree = BVHTree.FromPolygons([tuple(v) for v in m.p.tolist()], [tuple(t) for t in tri.tolist()])
    out = np.empty((len(p), 3), np.float32)
    for i, v in enumerate(p.tolist()):
        at, _, f, _ = tree.find_nearest(v)
        a, b, c = m.p[tri[f]].astype(float)
        e, g, h = b - a, c - a, np.array(at) - a
        ee, eg, gg, he, hg = e @ e, e @ g, g @ g, h @ e, h @ g
        det = max(ee * gg - eg * eg, 1e-18)
        s, t = (gg * he - eg * hg) / det, (ee * hg - eg * he) / det
        out[i] = np.array((1 - s - t, s, t)) @ m.body['rest'][tri[f]]
    return out


def roots(m):
    """Where whiskers, brows and the fringe of the ears grow: points of the skin with their normals."""
    rest = m.body['rest']
    n = m.normals()
    def at(*c):
        i = np.linalg.norm(rest - V(*c), axis=1).argmin()
        return [round(float(v), 6) for v in (*(m.p[i] / 10), *n[i])]
    out = {}
    for s, side in ((1, 'L'), (-1, 'R')):
        out[side] = {'whiskers': [at(s * (.082 + .024 * k), 2.300 - .024 * j - .004 * k, 2.52 - .030 * k) for j in range(3) for k in range(3)],
                     'brows': [at(s * (.135 + .028 * k), 2.605 + .004 * k, 2.36 - .02 * k) for k in range(2)],
                     'ears': [at(s * (.265 + .06 * u), 2.69 + .05 * u + .05 * v, 2.12 - .03 * u) for u in (.2, .4, .6, .8) for v in (0, 1, 2)]}
    return out


def resting(moved, flesh, p, n, w, names, mesh, f):
    """What to add to skin and normals in the bind pose so that the pose carries its flesh."""
    q, A = sit.pose(p.astype(np.float64), w.astype(np.float64), names, moved)
    to = flesh(p, q, w, names, mesh)
    # Undo the pose point by point; where the skin folded flat its own matrix hardly has an inverse.
    U, S, Vt = np.linalg.svd(A)
    back = lambda v: np.einsum('nji,nj->ni', Vt, np.einsum('nji,nj->ni', U, v) / np.maximum(S, .35))
    shift = back(to - q)
    cross = np.cross(to[f[:, 1]] - to[f[:, 0]], to[f[:, 2]] - to[f[:, 0]])
    nq = np.stack([sum(np.bincount(f[:, c], cross[:, k], len(p)) for c in range(3)) for k in range(3)], 1)
    nq /= np.maximum(np.linalg.norm(nq, axis=1, keepdims=True), 1e-9)
    for _ in range(4):                                                        # soft flesh: no tendons drawn by the light
        nq = .5 * nq + .5 * mesh.mean(nq)
    nq = back(nq / np.maximum(np.linalg.norm(nq, axis=1, keepdims=True), 1e-9))
    nq /= np.maximum(np.linalg.norm(nq, axis=1, keepdims=True), 1e-9)
    return shift.astype(np.float32), ((nq - n) / 2).astype(np.float32)      # halved: the difference of two unit vectors reaches 2


def shut(p, n, eye, eye_r, f):
    """Closed eyes: the furred lids themselves slide over the balls and meet a little below the middle."""
    to = p.astype(np.float64).copy()
    for s in (-1, 1):
        R = np.array(cat.eye_frame(s))                                        # right, up, forward
        d = (p - eye * V(s, 1, 1)) @ R.T / eye_r
        x, up, fw = d.T
        far = np.linalg.norm(d, axis=1)
        on = (far < 2.1) & (fw > -.2)
        e = np.degrees(np.arctan2(up, fw))
        arch = np.clip(1 - (x / np.where(x * s > 0, 1.08, .96)) ** 2, 0, 1) ** .55                        # the opening, corner to corner
        seam = -22 * arch
        u = np.clip((far - 1.2) / .75, 0, 1)                                  # 0 at the edge of the lid, 1 where the brow or cheek stays put
        rest = smoothstep(0, 1, u)
        top = e > seam
        turn = np.where(top, -(31 * arch - seam) , seam + 47 * arch) * (1 - rest)
        over = np.where(top, 1.055, 1.035) + .10 * u
        away = np.where(far > .99, lerp(np.minimum(far, over), far, smoothstep(.30, 1, u)), far)
        away = lerp(far, away, smoothstep(0, .35, arch))
        flat = np.sqrt(np.maximum(away ** 2 - x ** 2, 1e-4))
        a = np.radians(e + turn)
        new = np.stack([x, flat * np.sin(a), flat * np.cos(a)], 1)
        to[on] = (new[on] * eye_r) @ R + eye * V(s, 1, 1)
    shift = to - p
    cross = np.cross(to[f[:, 1]] - to[f[:, 0]], to[f[:, 2]] - to[f[:, 0]])
    nq = np.stack([sum(np.bincount(f[:, c], cross[:, k], len(p)) for c in range(3)) for k in range(3)], 1)
    nq /= np.maximum(np.linalg.norm(nq, axis=1, keepdims=True), 1e-9)
    moved = np.zeros(len(p), bool)
    moved[f[(np.linalg.norm(shift, axis=1) > 1e-6)[f].any(1)].ravel()] = True
    return shift.astype(np.float32), (np.where(moved[:, None], nq - n, 0) / 2).astype(np.float32)


def run(m, OUT, quick, log):
    from build import add
    eye, eye_r = m.body['eye'], m.body['eyeR']
    o = add('Lucy', m.p, m.q)
    only(o)
    thin(o, eye)
    vert, uv, hair, density = unwrap(o)
    log('low', len(o.data.polygons), 'triangles', len(o.data.vertices), 'vertices, uv density', round(density, 3))
    p = points(o)
    c = carry(m, p)
    f = vert.reshape(-1, 3)
    quad = np.c_[f, f[:, 2]]                                    # Mesh works on quads
    mesh = Mesh(p, quad)
    cross = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    n = np.stack([sum(np.bincount(f[:, c], cross[:, k], len(p)) for c in range(3)) for k in range(3)], 1)
    n = (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)).astype(np.float32)
    names, w = heat(o)
    log('heat', len(names), 'unweighted', int((w.sum(1) < 1e-4).sum()))
    w = tune(p, c, w, names, mesh)
    masks = coat.places(p, n, c)
    masks['muzzle'] = m.body['face'](cat.REST_NOSE).astype(np.float32)
    fur = mesh.smooth(coat.length(p, n, c, masks), 1)
    lie = coat.comb(p, n, masks, names, w)
    for _ in range(6):
        lie = mesh.mean(lie)
        lie -= (lie * n).sum(1, keepdims=True) * n
        lie /= np.maximum(np.linalg.norm(lie, axis=1, keepdims=True), 1e-6)
    ao = mesh.smooth(shade(o, p, n), 1)
    ao = lerp(ao, np.maximum(ao, .80), masks['earIn'])                         # light shines through the shell of an ear
    under = smoothstep(.36, .22, np.abs(p[:, 0])) * smoothstep(1.35, 1.10, p[:, 1]) * smoothstep(.62, .72, p[:, 1])
    ao = lerp(ao, np.maximum(ao, .86), under)                                   # the belly lies open once she sits
    log('coat laid; longest hair', round(float(fur.max()), 3), 'ao', round(float(ao.min()), 2))
    size = 1024 if quick else 2048
    pos, nor, lay, rest, on = picture(uv.reshape(-1, 3, 2), p[f], n[f], lie[f], c[f], size)
    log('unwrap covers', round(float(on.mean()), 2))
    P, N, L, R = pos[on], nor[on], lay[on], rest[on]
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
    L /= np.maximum(np.linalg.norm(L, axis=1, keepdims=True), 1e-6)
    parts = [coat.paint(P[i:i + 400000], N[i:i + 400000], L[i:i + 400000], R[i:i + 400000]) for i in range(0, len(P), 400000)]
    art = np.zeros((size, size, 4), np.float32)
    art[..., :3], art[..., 3] = .3, 1
    art[on, :3] = np.vstack(parts)
    bleed(art, on, 5 if quick else 10)
    srgb = np.where(art[..., :3] <= .0031308, art[..., :3] * 12.92, 1.055 * np.maximum(art[..., :3], 1e-9) ** (1 / 2.4) - .055)
    im = bpy.data.images.new('coat', size, size)
    art[..., :3] = srgb
    im.pixels.foreach_set(art.ravel())
    im.filepath_raw, im.file_format = os.path.join(OUT, 'lucy-coat.png'), 'PNG'
    im.save()
    log('painted')
    # One row per corner that differs in position or in either unwrap.
    key = np.c_[vert, np.round(uv * 65535), np.round(hair * 65535)].astype(np.int64)
    _, first, index = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = vert[first]
    order = joints()
    full = np.zeros((len(p), len(order)), np.float32)
    for i, name in enumerate(names):
        full[:, order.index(name)] = w[:, i]
    top = np.argsort(-full, 1)[:, :4]
    tw = np.take_along_axis(full, top, 1)
    tw /= tw.sum(1, keepdims=True)
    q8 = np.floor(tw * 255 + .5).astype(np.int32)
    q8[np.arange(len(q8)), 0] += 255 - q8.sum(1)
    flip = lambda a: np.round(np.c_[a[:, 0], 1 - a[:, 1]].clip(0, 1) * 65535).astype(np.uint16)
    unit = lambda a: np.round(np.clip(a, -1, 1) * 32767).astype(np.int16)
    bare = np.maximum.reduce([masks[k] for k in ('nose', 'rim', 'lip')])
    col = np.round(np.c_[fur / .12, ao, bare, np.ones(len(p))].clip(0, 1) * 255).astype(np.uint8)
    lids = {}
    for s, side in ((1, 'L'), (-1, 'R')):
        fr = cat.eye_frame(s)
        rest_at = np.array([cat.REST_EYE * V(s, 1, 1) + fr[1] * .11 + fr[2] * .06], np.float32)
        at = np.array([m.body['face'](v) for v in rest_at], np.float32)
        lids[side] = {'at': (eye * V(s, 1, 1) / 10).tolist(), 'right': fr[0].tolist(), 'up': fr[1].tolist(), 'forward': fr[2].tolist(), 'colour': coat.paint(at, fr[2][None].astype(np.float32), -fr[1][None].astype(np.float32), rest_at)[0].tolist()}
    extras = {'eyeRadius': eye_r * .985 / 10, 'eyeRoll': cat.ROLL, 'hairs': roots(m), 'eyes': lids, 'furScale': .012, 'hairDensity': density / 10}
    rests = {'Seated': sit.SEAT, 'Lying': sit.LIE}
    shapes = {k: resting({**sit.moves(P), **sit.tails(P)}, functools.partial(sit.settle, P), p, n, w, names, mesh, f) for k, P in rests.items()}
    shapes['Sleeping'] = resting(sit.asleep(), sit.sag, p, n, w, names, mesh, f)
    shapes['Blink'] = shut(p, n, eye, eye_r, f)
    log('rests; skin moves up to', [round(float(np.linalg.norm(d, axis=1).max()), 2) for d, _ in shapes.values()])
    move = lambda M: np.c_[M[:, :3], M[:, 3] / 10].round(6).tolist()
    extras['rests'] = {k: {b: move(M) for b, M in sit.moves(P).items()} for k, P in rests.items()}
    extras['sleep'] = {'drop': sit.SLEEP['drop'] / 10}
    extras['stand'] = {k: [v / 10 for v in d] for k, d in sit.STAND.items()}
    far = np.array(coarse(index.reshape(-1, 3), v, p[v], 1 + 5 * smoothstep(2.0, 2.3, p[v][:, 2]) + 30 * masks['eye'][v] + 3 * smoothstep(.25, .1, p[v][:, 1]), FAR), np.uint16)
    log('light mesh', len(far), 'triangles on', len(np.unique(far)), 'rows')
    glb(os.path.join(OUT, 'lucy-fur.glb'), {'POSITION': (p[v] / 10).astype(np.float32), 'NORMAL': unit(n[v]), 'TEXCOORD_0': flip(uv[first]), 'TEXCOORD_1': flip(hair[first]), 'COLOR_0': col[v], '_COMB': unit((lie * coat.lean(masks)[:, None])[v]), 'JOINTS_0': top[v].astype(np.uint8), 'WEIGHTS_0': q8[v].astype(np.uint8)}, index.ravel().astype(np.uint16), extras, {k: (unit(d[v] / 10), unit(t[v])) for k, (d, t) in shapes.items()}, far.ravel())
    assert len(first) < 65535
    log('wrote', len(first), 'rows', os.path.getsize(os.path.join(OUT, 'lucy-fur.glb')) // 1024, 'KB')
