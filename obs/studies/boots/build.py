"""Blender entry point: the shape and the pictures of the crew's boots (boot.py), the shadows baked in,
written where the cabin loads them (src/obs/crew-boots.js).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/boots/build.py -- WORK
"""
import os
import sys
import time
import numpy as np
import bpy
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '../crew-figures')]
import boot
import export

WORK = sys.argv[sys.argv.index('--') + 1]
export.PUBLIC = os.path.join(HERE, '../../public/assets/obs/crew')
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
os.makedirs(WORK, exist_ok=True)
B = boot.Boot()
parts = B.shape()
log('shaped', {k: len(v[3]) for k, v in parts.items()}, 'triangles', sum(len(v[3]) for v in parts.values()))


def shadows(size=1024):
    """How much of the room each point sees. Laces and brass share one picture each, so they get none."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.world = bpy.data.worlds.new('w')
    scene.world.light_settings.distance = .05
    made = {}
    for name, (p, n, uv, t) in parts.items():
        me = bpy.data.meshes.new(name)
        me.from_pydata(p.tolist(), [], t.tolist())
        layer = me.uv_layers.new(name='uv')
        layer.data.foreach_set('uv', np.stack([uv[t.ravel(), 0], 1 - uv[t.ravel(), 1]], 1).astype(np.float32).ravel())
        me.shade_smooth()
        o = made[name] = bpy.data.objects.new(name, me)
        bpy.context.collection.objects.link(o)
    ground = bpy.data.meshes.new('ground')
    ground.from_pydata([(-1, boot.GROUND - .0005, -1), (1, boot.GROUND - .0005, -1), (1, boot.GROUND - .0005, 1), (-1, boot.GROUND - .0005, 1)], [], [(0, 3, 2, 1)])
    bpy.context.collection.objects.link(bpy.data.objects.new('ground', ground))
    image = bpy.data.images.new('ao', size, size, float_buffer=True)
    image.generated_color = (1, 1, 1, 1)
    mat = bpy.data.materials.new('ao')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    mat.node_tree.nodes.active = node
    for k, name in enumerate(('upper', 'side', 'welt')):
        o = made[name]
        o.data.materials.append(mat)
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', margin=6, use_clear=k == 0)
    a = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)[::-1, :, 0]
    out = np.ones((size, size))
    f = size / boot.SIZE
    for s in B.sheets:
        if s.name in ('upper', 'side', 'welt'):
            x, y, w, h = (int(round(q * f)) for q in s.box)
            out[y:y + h, x:x + w] = a[y:y + h, x:x + w]
    return np.repeat(np.repeat(out, boot.SIZE // size, 0), boot.SIZE // size, 1)


def png(name, a, srgb=False):
    a = np.clip(a, 0, 1)
    if srgb:
        a = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a[::-1], np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    path = im.filepath_raw = os.path.join(WORK, name + '.png')
    im.file_format = 'PNG'
    im.save()
    return path


ao = shadows()
log('shadows', ao.min().round(2), ao.mean().round(2))
rm = None
for kind in boot.KINDS:
    colour, rm = B.pictures(kind)
    # the deepest corners are a little darker than a lamp's shade alone would have them
    export.webp(png(f'boots-{kind}', colour * (.62 + .38 * ao)[..., None], True), f'boots-{kind}.webp', 84, '-sharp_yuv')
export.webp(png('boots-orm', np.stack([ao, rm[..., 0], rm[..., 1]], -1)), 'boots-orm.webp', 82)
export.webp(png('boots-normal', B.normals() * .5 + .5), 'boots-normal.webp', 86)
log('painted')
file = export.File(about='The crew\'s boots, his left; studies/boots')
n = 0
P, N, UV, T = [], [], [], []
for p, m, uv, t in parts.values():
    P.append(p), N.append(m), UV.append(uv), T.append(t + n)
    n += len(p)
P, N, UV, T = (np.concatenate(k) for k in (P, N, UV, T))
file.array('boot', 'position', P)
file.array('boot', 'normal', N, 'd')
file.array('boot', 'uv', UV)
file.array('boot', 'index', T.ravel(), 'i')
file.save(os.path.join(export.PUBLIC, 'boots.bin'))
log('points', len(P), 'triangles', len(T), 'low', P.min(0).round(4), 'high', P.max(0).round(4), 'file', os.path.getsize(os.path.join(export.PUBLIC, 'boots.bin')) // 1024, 'KB')
