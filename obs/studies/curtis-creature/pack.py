"""Shrink the baked creature for the web: a leaner GLB and WebP textures.

Runs at the end of a bake, or alone:  python3 pack.py BAKE_DIR PUBLIC_DIR
"""
import json
import os
import struct
import subprocess
import sys
import numpy as np

KINDS = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
CODES = {np.dtype(v): k for k, v in KINDS.items()}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def shrink(name, a):
    """KHR_mesh_quantization: smaller numbers three.js reads without a decoder."""
    if name in ('NORMAL', 'TANGENT'):
        return np.round(np.clip(a, -1, 1) * 32767).astype(np.int16), True
    if name.startswith('TEXCOORD'):
        return np.round(np.clip(a, 0, 1) * 65535).astype(np.uint16), True
    if name.startswith('WEIGHTS'):
        q = np.floor(a * 255 + .5).astype(np.int32)
        q[np.arange(len(q)), q.argmax(1)] += 255 - q.sum(1)
        return q.astype(np.uint8), True
    if name.startswith('JOINTS'):
        return a.astype(np.uint8), False
    return a, False


def glb(source, target):
    b = open(source, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, data = json.loads(b[20:20 + n]), b[28 + n:]

    def read(i):
        a = j['accessors'][i]
        v, kind, w = j['bufferViews'][a['bufferView']], KINDS[a['componentType']], WIDTH[a['type']]
        return np.frombuffer(data, kind, a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    out, views, accessors, done = bytearray(), [], [], {}

    def write(i, name, target_=None):
        if (i, name) in done:
            return done[i, name]
        old, (a, unit) = j['accessors'][i], shrink(name, read(i))
        size = a.shape[1] * a.itemsize
        stride = (size + 3) // 4 * 4 if target_ == 34962 else size
        raw = np.zeros((len(a), stride), np.uint8)
        raw[:, :size] = np.ascontiguousarray(a).view(np.uint8).reshape(len(a), size)
        while len(out) % 4:
            out.append(0)
        view = {'buffer': 0, 'byteOffset': len(out), 'byteLength': raw.size}
        if target_:
            view['target'] = target_
        if stride != size:
            view['byteStride'] = stride
        out.extend(raw.tobytes())
        views.append(view)
        acc = {'bufferView': len(views) - 1, 'componentType': CODES[a.dtype], 'count': len(a), 'type': old['type']}
        if unit:
            acc['normalized'] = True
        if name == 'POSITION':
            acc['min'], acc['max'] = a.min(0).tolist(), a.max(0).tolist()
        accessors.append(acc)
        done[i, name] = len(accessors) - 1
        return done[i, name]
    for m in j['meshes']:
        for p in m['primitives']:
            p['attributes'] = {k: write(v, k, 34962) for k, v in p['attributes'].items()}
            p['indices'] = write(p['indices'], 'INDEX', 34963)
    for s in j.get('skins', []):
        s['inverseBindMatrices'] = write(s['inverseBindMatrices'], 'IBM')
    while len(out) % 4:
        out.append(0)
    j.update(bufferViews=views, accessors=accessors, buffers=[{'byteLength': len(out)}], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
    t = json.dumps(j, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    with open(target, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))


def run(asset, public, log=print):
    os.makedirs(public, exist_ok=True)
    glb(os.path.join(asset, 'creature.glb'), os.path.join(public, 'creature.glb'))
    jobs = []
    for name, big, small in (('colour', 86, 82), ('normal', 90, 86), ('orf', 78, 74)):
        src = os.path.join(asset, f'creature-{name}.png')
        flags = ['-m', '6', '-sharp_yuv'] if name != 'colour' else ['-m', '6']
        if name != 'orf':
            jobs.append(['cwebp', '-quiet', '-q', str(big), *flags, src, '-o', os.path.join(public, f'creature-{name}.webp')])
        jobs.append(['cwebp', '-quiet', '-q', str(small), *flags, '-resize', '2048', '2048', src, '-o', os.path.join(public, f'creature-{name}-2k.webp')])
    path = os.environ['PATH'] + ':/opt/homebrew/bin'
    for p in [subprocess.Popen(c, env={**os.environ, 'PATH': path}) for c in jobs]:
        if p.wait():
            raise RuntimeError('cwebp failed')
    log('packed', {f: os.path.getsize(os.path.join(public, f)) // 1024 for f in sorted(os.listdir(public))}, 'KB')


if __name__ == '__main__':
    run(*sys.argv[1:3])
