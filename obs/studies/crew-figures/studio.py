"""Small Blender helpers for looking at a mesh from numpy arrays (three.js axes)."""
import os
import numpy as np
import bpy
from mathutils import Vector

blender = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
to = lambda p: Vector((float(p[0]), float(-p[2]), float(p[1])))


def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'METAL'
    p.get_devices()
    for d in p.devices:
        d.use = True
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'GPU', 24, True
    s.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .36, .40, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = .8


def lights(centre, size=1., gain=1.):
    c = to(centre)
    for loc, r, e, col in (((-1.6, -2.4, 1.9), 1.0, 60, (1, .95, .88)), ((2.4, -1.4, .6), 1.4, 22, (.80, .90, 1)), ((1.2, 2.6, 1.8), .8, 50, (.9, .95, 1))):
        l = bpy.data.lights.new('l', 'AREA')
        l.size, l.energy, l.color = r * size, e * size * size * gain, col
        a = bpy.data.objects.new('l', l)
        bpy.context.collection.objects.link(a)
        a.location = c + Vector(loc) * size
        a.rotation_euler = (c - a.location).to_track_quat('-Z', 'Y').to_euler()


def mesh(name, p, f, uv=None, material=None, smooth=True):
    me = bpy.data.meshes.new(name)
    f = np.asarray(f)
    n, k = f.shape
    me.vertices.add(len(p))
    me.vertices.foreach_set('co', blender(np.asarray(p)).astype(np.float32).ravel())
    me.loops.add(n * k)
    me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel())
    me.polygons.add(n)
    me.polygons.foreach_set('loop_start', np.arange(0, n * k, k, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.full(n, smooth))
    if uv is not None:
        me.uv_layers.new(name='uv').data.foreach_set('uv', np.asarray(uv, np.float32).reshape(-1))
    me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if material:
        me.materials.append(material)
    return o


def clay(colour=(.62, .46, .38), roughness=.55, bump=None):
    m = bpy.data.materials.new('clay')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*colour, 1)
    b.inputs['Roughness'].default_value = roughness
    return m


def shoot(path, target, direction, w=700, h=860, ortho=None, distance=None, lens=70, up=None):
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = w, h
    c = bpy.data.cameras.new('c')
    o = bpy.data.objects.new('c', c)
    bpy.context.collection.objects.link(o)
    d = Vector((direction[0], -direction[2], direction[1])).normalized()
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', ortho * max(1, h / w) if h > w else ortho
        distance = distance or 20 * ortho
    else:
        c.lens = lens
    c.clip_start, c.clip_end = 1e-3, 1e4
    o.location = to(target) + d * distance
    o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    s.camera = o
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)


def pixels(path, colour=True):
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], 4)


def save(path, a, colour=True):
    h, w = a.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), w, h, alpha=a.shape[2] == 4, float_buffer=False, is_data=not colour)
    b = np.ones((h, w, 4), np.float32)
    b[..., :a.shape[2]] = a
    im.pixels.foreach_set(np.clip(b, 0, 1).ravel())
    im.file_format = 'PNG'
    im.filepath_raw = path
    im.save()
    bpy.data.images.remove(im)
