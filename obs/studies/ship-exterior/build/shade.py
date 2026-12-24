"""How closed-in every point is, baked by Cycles into the points themselves."""
import bpy
import numpy as np


def _object(name, P, faces):
    me = bpy.data.meshes.new(name)
    size = np.array([len(f) for f in faces])
    me.vertices.add(len(P))
    me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    me.loops.add(int(size.sum()))
    me.loops.foreach_set('vertex_index', np.concatenate([np.asarray(f) for f in faces]).astype(np.int32))
    me.polygons.add(len(size))
    me.polygons.foreach_set('loop_start', np.r_[0, np.cumsum(size)[:-1]].astype(np.int32))
    me.uv_layers.new(name='uv')
    me.update(calc_edges=True)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def _lift(v, me, reach):
    """A point that happens to lie under a bolt goes black and stains the whole plate round it: give it its neighbours' shade."""
    e = np.empty(len(me.edges) * 2, np.int32)
    me.edges.foreach_get('vertices', e)
    e = e.reshape(-1, 2)
    p = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    length = np.linalg.norm(p[e[:, 0]] - p[e[:, 1]], axis=1)
    far = length > reach * .09
    total, count = np.zeros(len(v)), np.zeros(len(v))
    for a, b in ((0, 1), (1, 0)):
        np.add.at(total, e[far, a], v[e[far, b]])
        np.add.at(count, e[far, a], 1)
    round_ = total / np.maximum(count, 1)
    stained = (count >= 4) & (v < round_ * .62) & (round_ > .45)
    return np.where(stained, round_ * .92, v)


def setup(samples, reach):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        s.cycles.device = 'GPU'
    except Exception as error:
        print('no GPU:', error)
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    if s.world is None:
        s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = reach
    s.render.bake.target = 'VERTEX_COLORS'


def bake(bodies, module, samples=96):
    """`module.scene(bodies)` gives [(names to shade, [(body, matrix), ...] standing round them)]; alone if absent."""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    setup(samples, getattr(module, 'REACH', 4.))
    named, out = {b.name: b for b in bodies}, {}
    made = {n: _object(n, np.concatenate(b.points), b.faces) for n, b in named.items()}
    rounds = module.scene(named) if hasattr(module, 'scene') else [(n, []) for n in named]
    from mathutils import Matrix
    for name, company in rounds:
        for o in bpy.data.objects:
            o.hide_render = True
        target, extra = made[name], []
        target.hide_render = False
        for other, m in company:
            o = bpy.data.objects.new(other + ' beside', made[other].data)
            o.matrix_world = Matrix(np.asarray(m).tolist())
            bpy.context.collection.objects.link(o)
            extra.append(o)
        me = target.data
        if 'shade' not in me.color_attributes:
            me.color_attributes.new('shade', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = me.color_attributes['shade']
        bpy.ops.object.select_all(action='DESELECT')
        target.select_set(True)
        bpy.context.view_layer.objects.active = target
        bpy.ops.object.bake(type='AO')
        v = np.empty(len(me.vertices) * 4, np.float32)
        me.color_attributes['shade'].data.foreach_get('color', v)
        out[name] = _lift(np.clip(v[::4], 0, 1), me, getattr(module, 'REACH', 4.))
        print('  shade', name, 'mean', round(float(out[name].mean()), 3), flush=True)
        for o in extra:
            bpy.data.objects.remove(o)
    return out
