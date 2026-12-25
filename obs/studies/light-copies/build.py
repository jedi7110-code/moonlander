"""Light copies of finished models, for the views in which their detail is smaller than a pixel.

  Blender -b --factory-startup --python studies/light-copies/build.py -- WORK [eva] [boots] [droid] [milo] [curtis]

Reads the originals the cabin already has and leaves them as they are. Writes beside them the pictures at half the
width and height, `<name>-light-*.webp`, and of the EVA gear and the boots the same parts with fewer triangles,
`<name>-light.bin`. made-from.json keeps a mark of every original, so that a test can tell when one was changed
and this was not run.
"""
import hashlib
import json
import os
import struct
import subprocess
import sys
import time
import zlib
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '../../public/assets/obs')
argv = sys.argv[sys.argv.index('--') + 1:]
WORK, ONLY = argv[0], argv[1:]
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
TYPES = dict(u8='u1', i8='i1', u16='<u2', i16='<i2', u32='<u4')

# How far a light copy may lie off the original, in metres: half a pixel at the closest zoom the cabin allows
# (some 520 pixels to a metre); single points up to four times that. Every separate piece gives up as many
# triangles as this lets it: smooth cloth most of them, ribbed hoses and round knobs hardly any.
WITHIN = dict(eva=.0010, boots=.0004)
RATIOS = (.10, .14, .20, .28, .40, .56, .75)
# name: folder, and the pictures with the quality they are written in
PICTURES = dict(eva=('eva', 'gear', dict(colour=84, red=82, normal=88, orm=80)),
                boots=('crew', 'boots', dict(brown=84, black=84, normal=88, orm=82)),
                droid=('droid', 'droid', dict(colour=84, normal=88, orm=82)),
                milo=('crew', 'milo', dict(colour=86, normal=88, orm=82)),
                curtis=('crew', 'curtis', dict(colour=86, normal=88, orm=82)))


# --------------------------------------------------------------------------- shapes
def reduced(p, uv, t, ratio):
    """Blender's own reduction: points, triangles, and a place in the picture for every corner."""
    me = bpy.data.meshes.new('piece')
    me.from_pydata(p.tolist(), [], t.tolist())
    me.uv_layers.new(name='uv').data.foreach_set('uv', uv.astype(np.float32).ravel())
    ob = bpy.data.objects.new('piece', me)
    bpy.context.collection.objects.link(ob)
    ob.modifiers.new('fewer', 'DECIMATE').ratio = ratio
    out = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    out.calc_loop_triangles()
    q = np.array([v.co[:] for v in out.vertices], float).reshape(-1, 3)
    tri = np.array([a.vertices[:] for a in out.loop_triangles], int).reshape(-1, 3)
    loops = np.array([a.loops[:] for a in out.loop_triangles], int).reshape(-1, 3)
    w = np.empty(len(out.loops) * 2, np.float32)
    out.uv_layers[0].data.foreach_get('uv', w)
    w = w.reshape(-1, 2)[loops].astype(float)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    whole = np.linalg.norm(np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]]), axis=1) > 1e-11
    return q, tri[whole], w[whole]


def surface(p, t):
    return BVHTree.FromPolygons([Vector(v) for v in p], [tuple(map(int, a)) for a in t])


def off(tree, points):
    return np.array([tree.find_nearest(Vector(v))[3] for v in points])


def pieces(p, t):
    """The triangles of every piece that hangs together."""
    root = np.arange(len(p))
    while True:                                         # the lowest number in reach, until nothing changes
        low = root[t].min(1)
        new = root.copy()
        for c in range(3):
            np.minimum.at(new, t[:, c], low)
        new = new[new]
        if (new == root).all():
            break
        root = new
    own = root[t[:, 0]]
    order = np.argsort(own, kind='stable')
    return np.split(order, np.flatnonzero(np.diff(own[order])) + 1)


def lighter(name, p, uv, n, t, within):
    """The same shape with fewer triangles. Places in the picture are carried along; the directions of the
    surface are read off the original, so that the light on it stays the same."""
    same, back = np.unique(np.round(p * 1e6).astype(np.int64), axis=0, return_inverse=True)
    back = back.ravel()
    solid = back[t]
    good = (solid[:, 0] != solid[:, 1]) & (solid[:, 1] != solid[:, 2]) & (solid[:, 0] != solid[:, 2])
    t, solid = t[good], solid[good]
    at = np.zeros((len(same), 3))
    at[back] = p
    P, N, W, T, far, kept = [], [], [], [], [], 0
    for own in pieces(at, solid):
        used, tri = np.unique(solid[own], return_inverse=True)
        tri, q, corner = tri.reshape(-1, 3), at[used], t[own]
        tree = surface(q, tri)
        for ratio in RATIOS if len(own) > 24 else ():
            a, b, w = reduced(q, uv[corner], tri, ratio)
            if len(b) < 8 or len(b) > .9 * len(own):
                continue
            d = np.concatenate([off(surface(a, b), q), off(tree, a[b].mean(1))])
            if np.percentile(d, 99) < within and d.max() < 4 * within:
                break
        else:
            i, k = np.unique(corner, return_inverse=True)
            T.append(k.reshape(-1, 3) + len(P))
            P += list(p[i])
            N += list(n[i])
            W += list(uv[i])
            kept += len(own)
            continue
        far.append(d)
        face, middle = unit(np.cross(a[b[:, 1]] - a[b[:, 0]], a[b[:, 2]] - a[b[:, 0]])), a[b].mean(1)
        side = unit(np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]]))
        # corners that meet in one point, in the picture too, share a direction unless there is an edge between them
        meet, index = {}, np.zeros_like(b)
        for k in range(len(b)):
            for c in range(3):
                v = Vector(a[b[k, c]] * .94 + middle[k] * .06)
                near = tree.find_nearest_range(v, .004) or [tree.find_nearest(v)]
                spot, _, f, _ = min(near, key=lambda r: r[3] + .004 * (1 - side[r[2]] @ face[k]))
                x, y, z = q[tri[f]]
                e, g, h = y - x, z - x, np.array(spot) - x
                den = (e @ e) * (g @ g) - (e @ g) ** 2 or 1e-18
                s, u = ((g @ g) * (h @ e) - (e @ g) * (h @ g)) / den, ((e @ e) * (h @ g) - (e @ g) * (h @ e)) / den
                way = unit(np.array([1 - s - u, s, u]) @ n[corner[f]])
                key = (b[k, c], *np.round(w[k, c] * 65535).astype(int))
                for i in meet.setdefault(key, []):
                    if unit(N[i]) @ way > .82:
                        N[i] = N[i] + way
                        break
                else:
                    i = len(P)
                    P.append(a[b[k, c]])
                    N.append(way)
                    W.append(w[k, c])
                    meet[key].append(i)
                index[k, c] = i
        T.append(index)
    P, N, W, T = np.array(P), unit(np.array(N)), np.array(W), np.concatenate(T)
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    far = np.concatenate(far) * 1000 if far else np.zeros(1)
    log(f'{name}: {len(t)} -> {len(T)} triangles ({kept} in pieces left whole), {len(p)} -> {len(P)} points;',
        'off by %.2f mm (half), %.2f (99%%), %.2f (most)' % tuple(np.percentile(far, [50, 99, 100])))
    return P, W, N, T


def sources(name):
    """A mark of every original the light copy was made from."""
    folder, stem, kinds = PICTURES[name]
    files = [stem + '.bin'] * (name in SHAPES) + [f'{stem}-{k}.webp' for k in kinds]
    return {f: hashlib.sha256(open(os.path.join(ASSETS, folder, f), 'rb').read()).hexdigest()[:16] for f in files}


def eva(path, out):
    raw = open(path, 'rb').read()
    size = struct.unpack('<I', raw[4:8])[0]
    spec = json.loads(raw[8:8 + size])
    head, blob = [], b''
    for part in spec['parts']:
        at = 8 + size + part['at']

        def take(kind, count):
            nonlocal at
            a = np.frombuffer(raw, kind, count, at)
            at += (a.nbytes + 3) // 4 * 4
            return a
        t = take('<u4' if part['wide'] else '<u2', part['triangles'] * 3).reshape(-1, 3).astype(int)
        p = take('<i2', part['vertices'] * 3).reshape(-1, 3) / spec['unit']
        uv = take('<u2', part['vertices'] * 2).reshape(-1, 2) / 65535
        n = unit(take('i1', part['vertices'] * 3).reshape(-1, 3) / 127)
        p, uv, n, t = lighter(part['name'], p, uv, n, t, WITHIN['eva'])
        wide, start = len(p) > 65535, len(blob)
        for a, kind in ((t, '<u4' if wide else '<u2'), (np.round(p * spec['unit']), '<i2'), (np.round(np.clip(uv, 0, 1) * 65535), '<u2'), (np.round(n * 127), 'i1')):
            blob += np.ascontiguousarray(a).astype(kind).tobytes()
            blob += b'\0' * (-len(blob) % 4)
        head.append(dict(part, vertices=len(p), triangles=len(t), wide=wide, at=start))
    text = json.dumps(dict(spec, parts=head), separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    open(out, 'wb').write(raw[:4] + struct.pack('<I', len(text)) + text + blob)


def boots(path, out):
    raw = open(path, 'rb').read()
    size = struct.unpack('<I', raw[4:8])[0]
    info = json.loads(raw[8:8 + size])
    old = {}
    for e in info['meshes']['boot']:
        a = np.frombuffer(raw, TYPES[e['type']], e['count'] * e['size'], 8 + size + e['at']).reshape(e['count'], e['size'])
        old[e['name']] = a * np.array(e['step']) + np.array(e['low']) if 'low' in e else a.astype(int)
    p, uv, n, t = lighter('boot', old['position'], old['uv'], unit(old['normal']), old['index'].reshape(-1, 3), WITHIN['boots'])
    new, blob, list_ = dict(position=p, uv=uv, normal=n, index=t.reshape(-1, 1)), b'', []
    for e in info['meshes']['boot']:
        a = new[e['name']]
        e = dict(e, count=len(a))
        if 'low' in e and e['name'] != 'normal':
            lo, hi = a.min(0), a.max(0)
            e.update(low=lo.tolist(), step=(np.maximum(hi - lo, 1e-9) / 65535).tolist())
        blob += b'\0' * (-len(blob) % 4)
        e['at'] = len(blob)
        if 'low' in e:
            a = np.round((a - np.array(e['low'])) / np.array(e['step']))
        blob += np.ascontiguousarray(a).astype(TYPES[e['type']]).tobytes()
        list_.append(e)
    text = json.dumps(dict(info, meshes=dict(boot=list_)), separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    open(out, 'wb').write(raw[:4] + struct.pack('<I', len(text)) + text + blob)


# --------------------------------------------------------------------------- pictures
def png(path, a):
    h, w, _ = a.shape
    chunk = lambda kind, body: struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body))
    rows = np.concatenate([np.zeros((h, 1), np.uint8), a.reshape(h, -1)], 1).tobytes()
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 3)) + chunk(b'IEND', b''))


def half(source, out, kind, quality):
    im = bpy.data.images.load(os.path.abspath(source))
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)[::-1, :, :3].astype(float)
    colour = kind not in ('normal', 'orm')
    if colour:                                          # light is added up, not its numbers
        a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    if kind == 'normal':
        a = a * 2 - 1
    a = a.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
    if kind == 'normal':
        a = unit(a) * .5 + .5
    if colour:
        a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
    path = os.path.join(WORK, os.path.basename(out) + '.png')
    png(path, np.round(np.clip(a, 0, 1) * 255).astype(np.uint8))
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(quality), '-sharp_yuv', path, '-o', out], check=True,
                   env={**os.environ, 'PATH': os.environ['PATH'] + ':/opt/homebrew/bin'})
    log(os.path.basename(out), f'{w // 2}x{h // 2}', os.path.getsize(source) // 1024, '->', os.path.getsize(out) // 1024, 'KB')


SHAPES = dict(eva=eva, boots=boots)
MARKS = os.path.join(HERE, 'made-from.json')
marks = json.load(open(MARKS)) if os.path.exists(MARKS) else {}
os.makedirs(WORK, exist_ok=True)
for name, (folder, stem, kinds) in PICTURES.items():
    if ONLY and name not in ONLY:
        continue
    at = os.path.join(ASSETS, folder, stem)
    if name in SHAPES:
        SHAPES[name](at + '.bin', at + '-light.bin')
        log(stem + '-light.bin', os.path.getsize(at + '.bin') // 1024, '->', os.path.getsize(at + '-light.bin') // 1024, 'KB')
    for kind, quality in kinds.items():
        half(f'{at}-{kind}.webp', f'{at}-light-{kind}.webp', kind, quality)
    marks[name] = sources(name)
json.dump(dict(sorted(marks.items())), open(MARKS, 'w'), indent=1)
