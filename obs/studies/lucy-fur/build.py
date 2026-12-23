"""Blender entry point: fit, thin, unwrap, paint, weight and write Lucy's body.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
      --python studies/lucy-fur/build.py -- OUT_DIR [--quick] [--views side,front] [--export]
"""
import os
import sys
import time
import numpy as np
import bpy
from mathutils import Vector
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '../curtis-creature')]
import detail
import fit_cat as cat

SOURCE = os.path.join(HERE, '../lucy/local/source/domestic-cat-rigged.blend')
args = sys.argv[sys.argv.index('--') + 1:]
OUT, QUICK = args[0], '--quick' in args
VIEWS = args[args.index('--views') + 1].split(',') if '--views' in args else []
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
blender = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def sculpt(path):
    """Read the licensed sculpt at rest, once, into plain arrays."""
    if os.path.exists(path):
        return
    bpy.ops.wm.open_mainfile(filepath=SOURCE, load_ui=False, use_scripts=False)
    o, arm = bpy.data.objects['sculpt.001'], bpy.data.objects['Armature.001']
    arm.data.pose_position = 'REST'
    for m in o.modifiers:
        if m.type == 'PARTICLE_SYSTEM':
            m.show_viewport = False
        if m.type == 'SUBSURF':
            m.levels = 1
    bpy.context.view_layer.update()
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me, names = ev.data, [g.name for g in o.vertex_groups]
    p = np.array([ev.matrix_world @ v.co for v in me.vertices])
    w = np.zeros((len(p), len(names)), np.float32)
    for v in me.vertices:
        for g in v.groups:
            w[v.index, g.group] = g.weight
    three = lambda a: np.stack([a[..., 0], a[..., 2], -a[..., 1]], -1)
    ends = np.array([[arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local] for b in arm.data.bones])
    np.savez(path, p=three(p), t=np.array([list(f.vertices) for f in me.polygons]), w=w, names=np.array(names), bones=np.array([b.name for b in arm.data.bones]), ends=three(ends))


def add(name, p, faces):
    me = bpy.data.meshes.new(name)
    n, k = len(faces), faces.shape[1]
    me.vertices.add(len(p))
    me.vertices.foreach_set('co', blender(p).astype(np.float32).ravel())
    me.loops.add(n * k)
    me.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
    me.polygons.add(n)
    me.polygons.foreach_set('loop_start', np.arange(0, n * k, k, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(n, bool))
    me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def plain(colour, rough):
    m = bpy.data.materials.new('clay')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value = (*colour, 1), rough
    return m


CAMERAS = {'side': ((10, -.35, 1.35), (0, -.35, 1.25), 74), 'q': ((4.2, -6.6, 2.5), (0, -.35, 1.25), 62), 'front': ((0, -10, 1.6), (0, 0, 1.25), 95), 'back': ((-3.6, 6.4, 3.4), (0, .1, 1.25), 60),
           'face': ((0, -8.4, 1.95), (0, -2.3, 1.98), 185), 'face3': ((3.0, -7.2, 2.2), (.02, -2.25, 1.96), 195), 'faceside': ((6, -2.3, 1.95), (0, -2.2, 1.95), 170), 'top': ((0, .02, 11), (0, -.01, 1), 72),
           'paws': ((2.2, -5.2, 1.1), (.1, -1.4, .25), 110), 'under': ((3.5, -5.5, .3), (0, -.7, .9), 70)}


def render(names, w=900, h=760):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'GPU', 24, True
    world = bpy.data.worlds.new('w')
    s.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (.16, .17, .18, 1)
    for loc, size, e in (((4, -5, 7), 2, 900), ((-5, 3, 5), 2, 500), ((-4, -6, 2), 3, 220)):
        l = bpy.data.lights.new('l', 'AREA')
        l.size, l.energy = size, e
        o = bpy.data.objects.new('l', l)
        bpy.context.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = (Vector((0, -.5, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=30)
    bpy.context.object.data.materials.append(plain((.10, .10, .11), .8))
    s.render.resolution_x, s.render.resolution_y = w, h
    for n in names:
        loc, tg, lens = CAMERAS[n]
        c = bpy.data.cameras.new(n)
        c.lens = lens
        o = bpy.data.objects.new(n, c)
        bpy.context.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = (Vector(tg) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        s.camera = o
        s.render.filepath = os.path.join(OUT, f'clay_{n}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    source = os.path.join(OUT, 'source.npz')
    sculpt(source)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body = cat.shape(source)
    m = detail.Mesh(body['p'], body['q'])
    m.body = body
    log('fitted', len(m.p))
    if VIEWS:
        o = add('body', m.p, m.q)
        o.data.materials.append(plain((.62, .58, .53), .62))
        for s in (-1, 1):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=24, radius=body['eyeR'] * .985, location=blender((body['eye'] * cat.V(s, 1, 1))[None])[0].tolist())
            bpy.ops.object.shade_smooth()
            bpy.context.object.data.materials.append(plain((.05, .07, .02), .1))
        render(VIEWS)
        log('rendered')
    if '--export' in args:
        import export
        export.run(m, OUT, QUICK, log)
