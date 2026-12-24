"""Blender: the cabin's mouse as one light skin. args: OUT_DIR

    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/mouse/build.py -- OUT_DIR
    sh studies/mouse/pack.sh OUT_DIR

One mesh, one material, two pictures: the whole animal, eyes and whiskers
included, is a single draw. rig.py must have run once before (local/cache).
"""
import json
import os
import struct
import sys
import time
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape
from shape import V, lerp, smooth

TRIANGLES, SIZE = 5200, 1024
METRES = .165 / 77.8                                                           # her length on board stays what it was
START = time.time()


def log(*a):
    print('>> %.1f' % (time.time() - START), *a, flush=True)


def lighten(p, t, uv, w, names, eye):
    """Thin the skin where it is plain, not on face and feet."""
    me = bpy.data.meshes.new('mouse')
    me.from_pydata((p / 10).tolist(), [], t.tolist())
    layer = me.uv_layers.new(name='uv')
    layer.data.foreach_set('uv', uv.reshape(-1, 2).astype(np.float32).ravel())
    o = bpy.data.objects.new('mouse', me)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    for i, n in enumerate(names):
        g = o.vertex_groups.new(name=n)
        for k in np.flatnonzero(w[:, i] > .004):
            g.add([int(k)], float(w[k, i]), 'REPLACE')
    k = {n: i for i, n in enumerate(names)}
    dear = .35 * w[:, k['head']] * smooth(24, 34, p[:, 2]) + .30 * sum(w[:, k[f'{b}_{s}']] for b in ('paw', 'foot', 'ear') for s in 'LR') + .10
    for s in (1, -1):                                                         # the rim of the eye is looked at more than anything
        dear = np.maximum(dear, .92 * smooth(6.5, 3.6, np.linalg.norm(p - p[eye == s].mean(0), axis=1)))
    dear[eye != 0] = .62
    g = o.vertex_groups.new(name='dear')
    for i, v in enumerate(np.clip(dear, 0, 1)):
        g.add([i], float(1 - v), 'REPLACE')
    d = o.modifiers.new('d', 'DECIMATE')
    d.ratio, d.vertex_group, d.vertex_group_factor, d.use_collapse_triangulate = TRIANGLES / len(t), 'dear', 1., True
    bpy.ops.object.modifier_apply(modifier=d.name)
    me = o.data
    q = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', q)
    f = np.empty(len(me.polygons) * 3, np.int32)
    me.loops.foreach_get('vertex_index', f)
    c = np.empty(len(me.loops) * 2, np.float32)
    me.uv_layers[0].data.foreach_get('uv', c)
    hold = np.zeros((len(me.vertices), len(names)), np.float32)
    for v in me.vertices:
        for g in v.groups:
            if g.group < len(names):
                hold[v.index, g.group] = g.weight
    return q.reshape(-1, 3).astype(float) * 10, f.reshape(-1, 3), c.reshape(-1, 3, 2), hold / np.maximum(hold.sum(1, keepdims=True), 1e-6)


def whiskers(J):
    """Sixteen stiff hairs, each a three-sided needle. Returns points, triangles and how shiny they are."""
    rng = np.random.default_rng(4)
    P, T = [], []
    root = J['nose'] + V(0, -.6, -4.2)
    for s in (1, -1):
        for row in range(3):
            for i in range(3 if row < 2 else 2):
                a = root + V(s * (2.9 + .35 * i), 1.0 - 1.1 * row, -1.4 * i)
                long = 17 + 4 * i + 3 * rng.random()
                way = V(s * .84, .34 - .20 * row + .08 * rng.random(), -.10 - .22 * i)
                way /= np.linalg.norm(way)
                b, e = a + way * long * .55 + V(0, .8, .5), a + way * long + V(0, -1.0, -2.2)
                side = np.cross(way, V(0, 1, 0))
                side /= np.linalg.norm(side)
                up = np.cross(side, way)
                base = len(P)
                for c, r in ((a, .13), (b, .085)):
                    P += [c + r * (np.cos(k * 2.0944) * side + np.sin(k * 2.0944) * up) for k in range(3)]
                P.append(e)
                for k in range(3):
                    n = (k + 1) % 3
                    T += [(base + k, base + n, base + 3 + k), (base + n, base + 3 + n, base + 3 + k), (base + 3 + k, base + 3 + n, base + 6)]
    return np.array(P), np.array(T)


def picture(t, uv, values, size):
    """Lay values given at the points out over the unwrap."""
    out, done = np.zeros((size, size, values.shape[1]), np.float32), np.zeros((size, size), bool)
    for corner, v in zip(uv * size - .5, values[t]):
        lo, hi = np.floor(corner.min(0) - 1).astype(int).clip(0, size - 1), np.ceil(corner.max(0) + 1).astype(int).clip(0, size - 1)
        e1, e2 = corner[1] - corner[0], corner[2] - corner[0]
        det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        dx, dy = X - corner[0, 0], Y - corner[0, 1]
        b, c = (dx * e2[1] - dy * e2[0]) / det, (dy * e1[0] - dx * e1[1]) / det
        a = 1 - b - c
        inside = (a >= -.02) & (b >= -.02) & (c >= -.02)
        on = inside | ((a > -.8) & (b > -.8) & (c > -.8) & ~done[Y, X])
        out[Y[on], X[on]] = np.stack([a, b, c], -1)[on] @ v
        done[Y[inside], X[inside]] = True
    return out, np.abs(out).sum(2) > 0


def load(name, size):
    im = bpy.data.images.load(os.path.join(shape.SOURCE, 'textures', name))
    im.colorspace_settings.name = 'Non-Color'
    im.scale(size, size)
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(size, size, 4)[::-1, :, :3].copy()                        # first row on top, as glTF counts


def blur(a, r):
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([np.take(a, range(-r - 1, 0), ax), a, np.take(a, range(r), ax)], ax), ax, dtype=np.float64)
        n = a.shape[ax]
        a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(n), ax)) / (2 * r + 1)).astype(np.float32)
    return a


def spread(a, on, rings):
    """Carry the colours past the edge of every island."""
    on = on.copy()
    for _ in range(rings):
        total, count = np.zeros_like(a), np.zeros(on.shape, np.float32)
        for ax, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(on, way, ax)
            total += np.roll(a, way, ax) * k[..., None]
            count += k
        new = ~on & (count > 0)
        a[new] = total[new] / count[new][:, None]
        on |= new
    return a


def paint(q, t, uv, w, names, eye, J):
    k = {n: i for i, n in enumerate(names)}
    W = lambda *b: sum(w[:, k[n]] for n in b)
    n = shape.normals(t, q)
    ear, feet, tail = W('ear_L', 'ear_R'), W('paw_L', 'paw_R', 'foot_L', 'foot_R'), W('tail2', 'tail3', 'tail4', 'tail5', 'tail6') + .5 * W('tail1')
    data, on = picture(t, uv, np.c_[q, n, ear, feet, tail, W('fore_L', 'fore_R', 'shin_L', 'shin_R'), W('head'), (eye != 0) * 1.], SIZE)
    x, y, z = data[..., 0], data[..., 1], data[..., 2]
    ny, ear, feet, tail, shank, head, ball = data[..., 4], *(data[..., i] for i in range(6, 12))
    old = load('street_rat_diff_2k.jpg', SIZE) ** 2.2
    light = old @ np.array([.30, .59, .11], np.float32)
    lock = np.clip(light / np.maximum(blur(light, 7), 1e-4), .45, 1.9)        # the source's painted hair, without its colours
    rough = np.clip(light / np.maximum(blur(light, 90), 1e-4), .5, 1.8)
    c = lambda *a: np.array(a, np.float32)
    mix = lambda a, b, m: a + (b - a) * np.clip(m, 0, 1)[..., None]
    back, flank, belly, pink, sail = c(.092, .069, .049), c(.165, .118, .078), c(.380, .325, .255), c(.46, .28, .24), c(.27, .175, .148)
    low = np.interp(z, [-36, -15, 10, 24, 40], [15, 15, 15.5, 16, 13.5])         # where the darker back gives way to the sides
    art = mix(np.broadcast_to(flank, old.shape), back, smooth(low, low + 13, y + .6 * (rough - 1)) * smooth(-.2, .7, ny))
    art = mix(art, belly, smooth(low - 3, low - 9, y + 3.0 * (lock - 1)) * smooth(.45, -.15, ny))
    art = mix(art, flank * 1.35, head * smooth(3.4, 1.0, np.abs(np.hypot(np.abs(x) - np.abs(q[eye == 1, 0]).mean(), 0) + np.hypot(y - q[eye == 1, 1].mean(), z - q[eye == 1, 2].mean()) - 2.6)) * .55)
    art = art * (.40 + .60 * lock ** 1.15)[..., None] * (.93 + .07 * rough)[..., None]
    skin = np.clip(light / np.maximum(blur(light, 40), 1e-4), .6, 1.5)[..., None]
    nose = head * smooth(J['nose'][2] - 1.5, J['nose'][2] - .5, z)
    art = mix(art, sail * skin, smooth(.62, .97, ear))
    art = mix(art, pink * .92 * skin, np.maximum(smooth(.55, .92, feet), smooth(.75, 1.0, shank) * smooth(5.5, 3.2, y)))
    art = mix(art, mix(np.broadcast_to(c(.27, .175, .145), old.shape), c(.12, .083, .066), smooth(-.3, .6, ny)) * skin, smooth(.55, 1.0, tail) * smooth(-37, -40, z))
    art = mix(art, c(.34, .165, .145) * skin, nose)
    art = mix(art, np.broadcast_to(c(.0045, .0040, .0038), old.shape), smooth(.3, .7, ball))
    # Dark lids round the eye.
    for s in (1, -1):
        e = q[eye == s].mean(0)
        r = np.ptp(q[eye == s], axis=0)[2] / 2
        d = np.sqrt((x - e[0]) ** 2 + (y - e[1]) ** 2 + (z - e[2]) ** 2)
        art = mix(art, np.broadcast_to(c(.018, .013, .010), old.shape), smooth(r * 1.34, r * 1.08, d) * (ball < .3) * .9)
    art *= lerp(1, load('street_rat_arm_2k.jpg', SIZE)[..., 0], .55)[..., None]
    art = spread(np.clip(art, 0, 1).astype(np.float32), on, 6)
    # One plain corner of the sheet, off every island, colours the whiskers.
    free = blur(on.astype(np.float32), 6)
    j, i = np.unravel_index(free.argmin(), free.shape)
    art[max(0, j - 4):j + 5, max(0, i - 4):i + 5] = c(.40, .37, .32)
    bump = load('street_rat_nor_gl_2k.jpg', SIZE // 2)
    small = on[::2, ::2]
    bump[~small] = (.5, .5, 1)
    bump = spread(bump, small, 4)
    bump[max(0, j // 2 - 3):j // 2 + 4, max(0, i // 2 - 3):i // 2 + 4] = (.5, .5, 1)
    return art, bump, ((i + .5) / SIZE, (j + .5) / SIZE)


def save(a, path, linear):
    a = np.clip(a, 0, 1)
    if linear:
        a = np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)
    h, w = a.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h)
    im.colorspace_settings.name = 'Non-Color' if not linear else 'sRGB'
    im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    im.filepath_raw, im.file_format = path, 'PNG'
    im.save()


def glb(path, attrs, index, order, J, extras):
    out, views, acc = bytearray(), [], []

    def put(a, kind, target=None, **more):
        while len(out) % 4:
            out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': a.nbytes, **({'target': target} if target else {})})
        out.extend(np.ascontiguousarray(a).tobytes())
        acc.append({'bufferView': len(views) - 1, 'componentType': {'float32': 5126, 'uint16': 5123, 'uint8': 5121, 'int8': 5120, 'int16': 5122}[a.dtype.name], 'count': len(a) if a.ndim > 1 else a.size, 'type': kind, **more})
        return len(acc) - 1
    prim = {'attributes': {}, 'indices': None}
    for name, (a, norm) in attrs.items():
        more = {'normalized': True} if norm else {}
        if name == 'POSITION':
            more.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        prim['attributes'][name] = put(a, {2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[a.shape[1]], 34962, **more)
    prim['indices'] = put(index, 'SCALAR', 34963)
    inverse = np.tile(np.eye(4, dtype=np.float32), (len(order), 1, 1))
    nodes = []
    for i, n in enumerate(order):
        inverse[i, 3, :3] = -J[n] * METRES                                     # column major: the last row is the shift
        up = shape.PARENT[n]
        nodes.append({'name': n, 'translation': ((J[n] - (J[up] if up else 0)) * METRES).round(6).tolist(), 'children': [order.index(k) for k in order if shape.PARENT[k] == n]})
    for n in nodes:
        if not n['children']:
            del n['children']
    skin = put(inverse.reshape(-1, 16), 'MAT4')
    nodes.append({'name': 'Mouse skin', 'mesh': 0, 'skin': 0, 'extras': extras})
    j = {'asset': {'version': '2.0', 'generator': 'studies/mouse'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': [order.index('pelvis'), len(nodes) - 1]}],
         'nodes': nodes, 'meshes': [{'primitives': [prim]}], 'skins': [{'joints': list(range(len(order))), 'inverseBindMatrices': skin}], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(out)}]}
    text = json.dumps(j, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    while len(out) % 4:
        out.append(0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(out)) + struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))


def main(folder):
    os.makedirs(folder, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    p, t, uv, eye = shape.source()
    held = np.load(os.path.join(shape.HERE, 'local', 'cache', 'weights.npz'))
    names, w = [str(n) for n in held['names']], held['w'].astype(float)
    q, J = shape.mouse(p, w, names, eye, shape.Mesh(t, len(p)))
    log('shaped')
    art, bump, spare = paint(q, t, uv, w, names, eye, J)
    save(art, os.path.join(folder, 'mouse-coat.png'), True)
    save(bump, os.path.join(folder, 'mouse-normal.png'), False)
    log('painted')
    P, T, C, H = lighten(q, t, uv, w, names, eye)
    N = shape.normals(T, P)
    shiny = np.zeros(len(P))
    for s in (1, -1):
        c = q[eye == s].mean(0)
        shiny[(np.linalg.norm(P - c, axis=1) < np.linalg.norm(q[eye == s] - c, axis=1).max() * 1.01) & (np.abs(P[:, 0]) > 0)] = 1
    # The eyeballs are loose parts: whatever hangs together with a point near their centre.
    link = np.arange(len(P))
    while True:
        low = link[T].min(1)
        new = link.copy()
        np.minimum.at(new, T.ravel(), low.repeat(3))
        if (new == link).all():
            break
        link = new
    ids, count = np.unique(link, return_counts=True)
    shiny = (~np.isin(link, ids[count == count.max()])).astype(float)
    a, b = whiskers(J)
    hair = np.zeros((len(a), len(names)), np.float32)
    hair[:, names.index('head')] = 1
    T = np.vstack([T, b + len(P)])
    C = np.concatenate([C, np.tile(np.float32(spare), (len(b), 3, 1))])
    P, N, H, shiny = np.vstack([P, a]), np.vstack([N, shape.normals(b, a)]), np.vstack([H, hair]), np.r_[shiny, np.full(len(a), .35)]
    corner = T.ravel()
    key = np.c_[corner, np.round(C.reshape(-1, 2) * 65535)].astype(np.int64)
    _, first, index = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = corner[first]
    order = [n for n in shape.PARENT]                                          # parents before children
    full = np.zeros((len(P), len(order)))
    for i, n in enumerate(names):
        full[:, order.index(n)] = H[:, i]
    top = np.argsort(-full, 1)[:, :4]
    tw = np.take_along_axis(full, top, 1)
    tw /= tw.sum(1, keepdims=True)
    q8 = np.floor(tw * 255 + .5).astype(np.int32)
    q8[np.arange(len(q8)), 0] += 255 - q8.sum(1)
    unit = np.c_[np.round(N * 127), np.zeros(len(N))].astype(np.int8)
    extras = {'joints': {n: (J[n] * METRES).round(6).tolist() for n in J}}
    glb(os.path.join(folder, 'mouse.glb'), {'POSITION': ((P[v] * METRES).astype(np.float32), False), 'NORMAL': (unit[v], True), 'TEXCOORD_0': (np.round(C.reshape(-1, 2)[first].clip(0, 1) * 65535).astype(np.uint16), True),
                                            'COLOR_0': (np.round(np.c_[np.ones((len(v), 3)), 1 - shiny[v]] * 255).astype(np.uint8), True), 'JOINTS_0': (top[v].astype(np.uint8), False), 'WEIGHTS_0': (q8[v].astype(np.uint8), True)}, index.ravel().astype(np.uint16), order, J, extras)
    log('wrote', len(T), 'triangles,', len(first), 'rows,', len(order), 'bones,', os.path.getsize(os.path.join(folder, 'mouse.glb')) // 1024, 'KB')


main(sys.argv[sys.argv.index('--') + 1])
