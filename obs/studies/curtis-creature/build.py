"""Blender entry point: sculpt -> detail -> low mesh -> bake -> rigged GLB.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
      --python studies/curtis-creature/build.py -- OUT_DIR [--quick] [--views q,face]
"""
import hashlib
import os
import sys
import time
import numpy as np
import bpy
from mathutils import Vector
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import openvdb
import sculpt
import detail
import head

args = sys.argv[sys.argv.index('--') + 1:]
OUT, QUICK = args[0], '--quick' in args
VIEWS = args[args.index('--views') + 1].split(',') if '--views' in args else []
T0 = time.time()
DRAPE = 2                                       # bump after changing the cloth settings
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
blender = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def surface(F):
    g = openvdb.FloatGrid(.12)
    g.copyFromArray(F.d)
    pts, quads = g.convertToQuads(0.0)
    return (np.array(pts) * F.voxel + F.lo).astype(np.float32), np.array(quads).astype(np.int64)


def main_body(p, q):
    """Drop crumbs: keep the largest connected shell only."""
    lab = np.arange(len(p))
    e = np.vstack([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 3]]])
    while True:
        new = lab.copy()
        np.minimum.at(new, e[:, 0], lab[e[:, 1]])
        np.minimum.at(new, e[:, 1], lab[e[:, 0]])
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    keep = lab == np.bincount(lab).argmax()
    ren = np.cumsum(keep) - 1
    return p[keep], ren[q[keep[q].all(1)]]


def add(name, p, faces, smooth=True):
    me = bpy.data.meshes.new(name)
    n, k = len(faces), faces.shape[1]
    me.vertices.add(len(p))
    me.vertices.foreach_set('co', blender(p).astype(np.float32).ravel())
    me.loops.add(n * k)
    me.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
    me.polygons.add(n)
    me.polygons.foreach_set('loop_start', np.arange(0, n * k, k, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.full(n, smooth))
    me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def attribute(o, name, v):
    if v.ndim == 1:
        v = np.repeat(v[:, None], 3, 1)
    a = o.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.c_[v, np.ones(len(v))].astype(np.float32).ravel())


def mouth_parts():
    gums, teeth = head.mouth(None)
    out = []
    for kind in ('gums', 'teeth', 'tongue'):
        F = sculpt.Field((-.16, 1.26, .74), (.16, 1.74, 1.14), .0022 if not QUICK else .003)
        if kind == 'gums':
            for ridge, r in gums:
                sculpt.strand(F, ridge, [r * .8, r, r, r, r * .8], .008, n=30)
            for root, belly, tip, w in teeth:
                sculpt.strand(F, [root * 1.25 - belly * .25, sculpt.lerp(root, belly, .55)], [w * 1.25, w * 1.0], .006)
        elif kind == 'teeth':
            for root, belly, tip, w in teeth:
                sculpt.strand(F, [root, belly, tip], [w * .95, w * .92, w * .26], .0005, n=12)
        else:
            J, M = head.jaw, head.MID
            sculpt.strand(F, [J(M, .10, .55), J(M, .42, 1.1), J(M - .06, .40, 1.62), J(M - .10, .22, 1.95)], [.026, .034, .028, .012], .01, (0, 1, .3), .55)
        p, q = surface(F)
        me = detail.Mesh(p, q)
        me.p = me.smooth(me.p, 2)
        n = me.normals()
        k = .5 + .5 * detail.fbm(me.p, .012, 3, 5)
        if kind == 'gums':
            c = sculpt.lerp(detail.rgb('#2a0808'), detail.rgb('#5b1a1a'), k[:, None])
        elif kind == 'teeth':
            # Stained at the root, chipped and paler at the tip.
            near = np.min([np.linalg.norm(me.p - t[2], axis=1) for t in teeth], 0)
            t = sculpt.smoothstep(.030, .004, near)[:, None]
            c = sculpt.lerp(detail.rgb('#5a4028'), detail.rgb('#b9a581'), np.clip(t * .8 + .25 * k[:, None], 0, 1))
        else:
            me.p += n * (.0010 * detail.noise(me.p, .004, 3))[:, None]
            c = sculpt.lerp(detail.rgb('#36100f'), detail.rgb('#6d2a2a'), k[:, None])
        o = add('Creature ' + kind, me.p, me.q)
        attribute(o, 'paint', c)
        out.append((o, kind))
    return out


def material(o, kind, nodes_only=False):
    m = bpy.data.materials.new('Creature ' + kind)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes['Principled BSDF']
    a = t.nodes.new('ShaderNodeVertexColor')
    a.layer_name = 'paint'
    t.links.new(a.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = {'gums': .16, 'teeth': .24, 'tongue': .22}.get(kind, .5)
    if kind == 'hide':
        r = t.nodes.new('ShaderNodeVertexColor')
        r.layer_name = 'rough'
        t.links.new(r.outputs['Color'], b.inputs['Roughness'])
        # Pores and hairline creases below the size of the mesh.
        co = t.nodes.new('ShaderNodeTexCoord')
        v = t.nodes.new('ShaderNodeTexVoronoi')
        v.feature = 'DISTANCE_TO_EDGE'
        v.inputs['Scale'].default_value = 330
        n = t.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 420
        n.inputs['Detail'].default_value = 5
        w = t.nodes.new('ShaderNodeTexNoise')
        w.inputs['Scale'].default_value = 60
        add_ = t.nodes.new('ShaderNodeVectorMath')
        add_.operation = 'MULTIPLY_ADD'
        add_.inputs[1].default_value = (.012, .012, .012)
        t.links.new(co.outputs['Object'], w.inputs['Vector'])
        t.links.new(w.outputs['Color'], add_.inputs[0])
        t.links.new(co.outputs['Object'], add_.inputs[2])
        t.links.new(add_.outputs[0], v.inputs['Vector'])
        t.links.new(add_.outputs[0], n.inputs['Vector'])
        ramp = t.nodes.new('ShaderNodeMath')
        ramp.operation = 'MULTIPLY_ADD'
        ramp.inputs[1].default_value = 1.6
        ramp.use_clamp = True
        t.links.new(v.outputs['Distance'], ramp.inputs[0])
        t.links.new(n.outputs['Fac'], ramp.inputs[2])
        bump = t.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .42
        bump.inputs['Distance'].default_value = .0012
        t.links.new(ramp.outputs[0], bump.inputs['Height'])
        t.links.new(bump.outputs[0], b.inputs['Normal'])
        b.inputs['Subsurface Weight'].default_value = .12
        b.inputs['Subsurface Radius'].default_value = (.02, .006, .003)
    o.data.materials.append(m)
    return m


def drape(piece, hold, kind, body, frames):
    """Hang the cut cloth on the body with Blender's cloth solver."""
    key = hashlib.sha1(piece.p.tobytes() + hold.tobytes() + str((kind, frames, DRAPE)).encode()).hexdigest()[:16]
    cache = os.path.join(OUT, f'drape-{kind}-{key}.npy')
    if os.path.exists(cache):
        log('drape from cache', kind)
        return detail.Mesh(np.load(cache), piece.q)
    o = add('drape ' + kind, piece.p, piece.q)
    g = o.vertex_groups.new(name='hold')
    for i in np.flatnonzero(hold > .01):
        g.add([int(i)], float(hold[i]), 'REPLACE')
    c = o.modifiers.new('cloth', 'CLOTH')
    s = c.settings
    s.vertex_group_mass, s.pin_stiffness = 'hold', 1.
    s.quality, s.mass, s.air_damping = 8, .35 if kind == 'jeans' else .18, 2.
    s.tension_stiffness = s.compression_stiffness = 25 if kind == 'jeans' else 15
    s.shear_stiffness, s.bending_stiffness = 12, (1.1 if kind == 'jeans' else .30)
    s.tension_damping = s.compression_damping = 8
    # A little more fabric than the shape needs is what makes folds.
    s.shrink_min = -.085 if kind == 'jeans' else -.10
    k = c.collision_settings
    k.collision_quality, k.distance_min = 3, .006
    k.use_self_collision, k.self_distance_min = True, .004
    c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    scene = bpy.context.scene
    scene.frame_start, scene.frame_end = 1, frames
    for f in range(1, frames + 1):
        scene.frame_set(f)
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    p = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)
    move = np.linalg.norm(p - piece.p, axis=1)
    log('draped', kind, len(p), 'moved', round(float(move.mean()), 4), round(float(move.max()), 4))
    bpy.data.objects.remove(o)
    out = detail.Mesh(p, piece.q)
    out.p = out.smooth(out.p, 1)
    np.save(cache, out.p)
    return out


def rags(base, skin):
    out = []
    form = add('collider', base.p, base.q)
    form.modifiers.new('hit', 'COLLISION')
    form.collision.thickness_outer, form.collision.cloth_friction = .006, 18
    loose = []
    for kind in ('jeans', 'shirt'):
        piece, hold = detail.cloth(base, kind)
        piece = drape(piece, hold, kind, form, 30)
        loose.append(detail.threads(piece, 150 if kind == 'jeans' else 70))
        piece, colour, rough = detail.dye(piece, kind)
        o = add('Creature ' + kind, piece.p, piece.q)
        attribute(o, 'paint', colour)
        attribute(o, 'rough', rough)
        m = material(o, kind)
        t = m.node_tree
        b = t.nodes['Principled BSDF']
        r = t.nodes.new('ShaderNodeVertexColor')
        r.layer_name = 'rough'
        t.links.new(r.outputs['Color'], b.inputs['Roughness'])
        co = t.nodes.new('ShaderNodeTexCoord')
        paint = b.inputs['Base Color'].links[0].from_socket
        weave = t.nodes.new('ShaderNodeTexWave')
        weave.inputs['Scale'].default_value = 190
        weave.bands_direction = 'DIAGONAL'
        t.links.new(co.outputs['Object'], weave.inputs['Vector'])
        bump = t.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = .10
        bump.inputs['Distance'].default_value = .0004
        t.links.new(weave.outputs['Fac'], bump.inputs['Height'])
        t.links.new(bump.outputs[0], b.inputs['Normal'])
        # Mix nodes carry one socket set per type; 6, 7 and output 2 are colour.
        mul = t.nodes.new('ShaderNodeMix')
        mul.data_type, mul.blend_type = 'RGBA', 'MULTIPLY' if kind == 'jeans' else 'SCREEN'
        if kind == 'jeans':
            # Diagonal twill shows as pale threads.
            mul.inputs[0].default_value = .10
            t.links.new(paint, mul.inputs[6])
            t.links.new(weave.outputs['Color'], mul.inputs[7])
        else:
            # The same drifting-astronaut print he came aboard in.
            im = t.nodes.new('ShaderNodeTexImage')
            im.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/obs/curtis-space-print-no-rockets.png'))
            sep, uv = t.nodes.new('ShaderNodeSeparateXYZ'), t.nodes.new('ShaderNodeCombineXYZ')
            t.links.new(co.outputs['Object'], sep.inputs[0])
            for axis, expr in (('X', ((sep.outputs['X'], 2.0), (sep.outputs['Y'], 2.7))), ('Y', ((sep.outputs['Z'], 2.7), (sep.outputs['X'], -.8)))):
                n = [t.nodes.new('ShaderNodeMath') for _ in range(3)]
                for k in (0, 1):
                    n[k].operation = 'MULTIPLY'
                    n[k].inputs[1].default_value = expr[k][1]
                    t.links.new(expr[k][0], n[k].inputs[0])
                    t.links.new(n[k].outputs[0], n[2].inputs[k])
                t.links.new(n[2].outputs[0], uv.inputs[axis])
            t.links.new(uv.outputs[0], im.inputs['Vector'])
            gain = t.nodes.new('ShaderNodeMix')
            gain.data_type, gain.blend_type = 'RGBA', 'SUBTRACT'
            gain.inputs[0].default_value = 1
            gain.inputs[7].default_value = (.026, .026, .028, 1)
            gain.clamp_result = True
            t.links.new(im.outputs['Color'], gain.inputs[6])
            mul.inputs[0].default_value = .62
            t.links.new(paint, mul.inputs[6])
            t.links.new(gain.outputs[2], mul.inputs[7])
        t.links.new(mul.outputs[2], b.inputs['Base Color'])
        out.append((o, kind))
    bpy.data.objects.remove(form)
    for (p, q), name in zip(loose, ('jeans', 'shirt')):
        o = add('Creature threads ' + name, p, q)
        attribute(o, 'paint', np.tile(detail.rgb('#8d8f8c' if name == 'jeans' else '#4a4a4b'), (len(p), 1)))
        material(o, 'threads')
        out.append((o, 'threads'))
    p, q = detail.curls(skin)
    o = add('Creature hair', p, q)
    attribute(o, 'paint', np.tile(detail.rgb('#17120e'), (len(p), 1)))
    material(o, 'hair')
    out.append((o, 'hair'))
    return out


def lids():
    out = []
    for name, p, q, margin, fold in head.lids():
        me = detail.Mesh(p, q)
        mid = detail.noise(p, .02, 7)
        man = np.broadcast_to(detail.rgb('#583b2b' if name[0] == 'L' else '#4a3a2c'), (len(p), 3))
        c = man * (1 + .18 * mid)[:, None]
        c = sculpt.lerp(c, detail.rgb('#2b1511'), .55 * np.clip(fold, 0, 1)[:, None])
        c = sculpt.lerp(c, detail.rgb('#5a1d18'), .80 * margin[:, None])
        me.p = p + me.normals() * (.0004 * detail.fbm(p, .006, 3, 9) * (1 - margin))[:, None]
        o = add('Creature lid ' + name, me.p, me.q)
        attribute(o, 'paint', np.clip(c, 0, 1).astype(np.float32))
        attribute(o, 'rough', (.50 - .28 * margin).astype(np.float32))
        attribute(o, 'flesh', (.75 + .2 * margin).astype(np.float32))
        material(o, 'hide')
        out.append((o, 'lid ' + name))
    return out


def eyes():
    out = []
    for side in (-1, 1):
        e, r = head.EYES[side], head.EYE_RADIUS[side] * head.SCALE
        c = head.at(*(e + sculpt.V(0, 0, .10)))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=28, ring_count=20, radius=r, location=blender(c[None])[0].tolist())
        o = bpy.context.object
        o.name = 'Creature eye ' + ('R' if side < 0 else 'L')
        bpy.ops.object.shade_smooth()
        m = bpy.data.materials.new(o.name)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (.55, .20, .03, 1) if side < 0 else (.35, .30, .25, 1)
        b.inputs['Roughness'].default_value = .06
        o.data.materials.append(m)
        out.append(o)
    return out


def studio():
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'METAL'
    p.get_devices()
    for d in p.devices:
        d.use = True
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'GPU', 24, True
    s.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    s.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.045, .055, .065, 1)
    for loc, size, e, col in (((-2.6, -3.4, 4.0), 1.0, 330, (1, .93, .84)), ((3.4, 2.2, 3.2), 1.0, 480, (.62, .80, 1)), ((2.8, -3.6, 1.0), 2.0, 60, (1, .8, .7)), ((-3.6, 2.4, 2.2), .6, 200, (.8, .9, 1))):
        l = bpy.data.lights.new('l', 'AREA')
        l.size, l.energy, l.color = size, e, col
        a = bpy.data.objects.new('l', l)
        bpy.context.collection.objects.link(a)
        a.location = loc
        a.rotation_euler = (Vector((0, -.2, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=14)
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.03, .03, .032, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .4
    bpy.context.object.data.materials.append(m)


CAMERAS = {
    'q': ((-3.4, -4.2, 1.7), (-.05, -.05, 1.02), 58), 'l': ((3.5, -3.8, 1.4), (0, 0, 1.0), 56), 'side': ((-6, 0, 1.2), (0, 0, 1.05), 62),
    'back': ((-2.6, 3.9, 3.2), (0, .1, 1.2), 58), 'face': ((-.78, -2.45, 1.62), (-.02, -.95, 1.58), 68), 'face2': ((.95, -2.4, 1.50), (0, -.95, 1.57), 68),
    'arm': ((-3.0, -1.6, 1.3), (-.66, -.3, .95), 66), 'hand': ((-1.75, -2.1, .75), (-.62, -.80, .2), 78), 'lhand': ((1.7, -2.0, .75), (.53, -.58, .2), 82), 'rear': ((-1.9, 1.9, 1.2), (0, .6, .8), 58), 'eyes': ((-.35, -2.2, 1.66), (-.01, -1.0, 1.63), 130), 'low': ((-1.1, -3.1, .5), (0, -.2, 1.25), 38),
}


def render(prefix, names, w=900, h=830):
    s = bpy.context.scene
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
        s.render.filepath = os.path.join(OUT, f'{prefix}_{n}.png')
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True)
    F = sculpt.figure(.0075 if QUICK else .0052)
    p, q = main_body(*surface(F))
    del F
    m = detail.Mesh(p, q)
    m.p = m.smooth(m.p, 2)
    log('sculpt', len(p))
    base_p, base_q = m.p.copy(), m.q
    m = m.subdivide()
    m.p = m.smooth(m.p, 1)
    masks = detail.carve(m)
    log('carved', len(m.p))
    # The low mesh starts from the carved surface, so plates keep their outline.
    plated = detail.Mesh(m.p[:len(base_p)].copy(), base_q)
    plated.p = plated.smooth(plated.p, 1)
    colour, rough, flesh = detail.paint(m, masks)
    high = add('Creature high', m.p, m.q)
    attribute(high, 'paint', colour)
    attribute(high, 'rough', rough)
    attribute(high, 'flesh', flesh)
    material(high, 'hide')
    log('painted')
    parts = mouth_parts()
    for o, kind in parts:
        material(o, kind)
    parts += [(o, 'eye') for o in eyes()]
    parts += lids()
    cast = detail.Mesh(*main_body(*surface(sculpt.figure(.0095))))
    cast.p = cast.smooth(cast.p, 2)
    parts += rags(cast, detail.Mesh(base_p, base_q))
    log('parts')
    if VIEWS:
        studio()
        render('high', VIEWS)
        log('rendered')
    if '--bake' in args:
        import bake
        bake.run(high, plated.p, base_q, parts, OUT, QUICK, log)
