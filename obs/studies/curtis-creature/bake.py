"""Low mesh, texture bake, skeleton and GLB for the browser."""
import os
import numpy as np
import bpy
from mathutils import Vector, kdtree
import head
from sculpt import JOINTS, V, smoothstep

SIZE = 4096
DENSE = .9
PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/obs/creature')
TRIS = {'hide': 54000, 'gums': 2200, 'teeth': 4600, 'tongue': 900, 'jeans': 9000, 'shirt': 6500, 'lid': 620}
TREE = [('pelvis', None, 'spine1'), ('spine1', 'pelvis', 'spine2'), ('spine2', 'spine1', 'chest'), ('chest', 'spine2', 'neck'), ('neck', 'chest', 'head'), ('head', 'neck', 'headTip')]
for s in ('R_', 'L_'):
    TREE += [(s + 'clavicle', 'chest', s + 'shoulder'), (s + 'shoulder', s + 'clavicle', s + 'elbow'), (s + 'elbow', s + 'shoulder', s + 'wrist'), (s + 'wrist', s + 'elbow', s + 'knuckle')]
    for f in ('f0', 'f1', 'f2', 'f3', 't'):
        TREE += [(s + f + 'a', s + 'wrist', s + f + 'b'), (s + f + 'b', s + f + 'a', s + f + 'c'), (s + f + 'c', s + f + 'b', s + f + 't')]
    TREE += [(s + 'hip', 'pelvis', s + 'knee'), (s + 'knee', s + 'hip', s + 'ankle'), (s + 'ankle', s + 'knee', s + 'ball'), (s + 'ball', s + 'ankle', None)]
# Bones that act on the face and throat; their weights are painted by formula.
# centre and reach in units of the face scan, strength, parent
FACE = {}
for s, q in (('R_', -1), ('L_', 1)):
    FACE[s + 'brow'] = ((head.MID + q * .66, 2.06, 2.0), (.52, .30, .60), .85)
    FACE[s + 'cheek'] = ((head.MID + q * .92, .48, 1.55), (.36, .42, .60), .85)
FACE['sneer'] = ((head.MID, 1.02, 2.2), (.46, .34, .55), .80)
LIDS = [s + n for s in ('R_', 'L_') for n in ('up', 'low')]
THROAT = (V(0, 1.42, .66), V(.17, .13, .17), .85)
to = lambda p: Vector((float(p[0]), float(-p[2]), float(p[1])))


def only(*objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[-1]


def strip(o):
    for n in ('paint', 'rough', 'flesh'):
        a = o.data.color_attributes.get(n)
        if a:
            o.data.color_attributes.remove(a)


def lower(o, kind, tris):
    c = o.copy()
    c.data = o.data.copy()
    c.name = 'low ' + kind
    bpy.context.collection.objects.link(c)
    c.data.materials.clear()
    strip(c)
    only(c)
    t = c.modifiers.new('t', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier=t.name)
    size = np.ptp(points(c), axis=0)
    if len(c.data.polygons) > tris * 7:
        # Thin evenly first. Weighted thinning alone would keep every fine
        # triangle of the face and pay for it with the rest of the body.
        even = c.modifiers.new('even', 'DECIMATE')
        even.ratio = tris * 6 / len(c.data.polygons)
        bpy.ops.object.modifier_apply(modifier=even.name)
    d = c.modifiers.new('d', 'DECIMATE')
    d.ratio = min(1, tris / len(c.data.polygons))
    if kind == 'hide':
        # Spend the triangles where the camera goes: the face and the hands.
        p = points(c)
        near = lambda a, b, r: smoothstep(r * 1.4, r, np.linalg.norm(p - a - np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)[:, None] * (b - a), axis=1))
        keep = smoothstep(.62, .74, p[:, 2]) * smoothstep(.34, .26, np.abs(p[:, 0])) * smoothstep(1.24, 1.32, p[:, 1])
        for s in ('R_', 'L_'):
            keep = np.maximum(keep, .75 * near(JOINTS[s + 'knuckle'], JOINTS[s + 'tip'], .16))
        g = c.vertex_groups.new(name='dense')
        for level in np.linspace(.1, 1, 10):
            g.add(np.flatnonzero(np.abs(keep - level) <= .05).tolist(), float(level), 'REPLACE')
        d.vertex_group, d.invert_vertex_group, d.vertex_group_factor = 'dense', True, DENSE
    bpy.ops.object.modifier_apply(modifier=d.name)
    lost = np.abs(np.ptp(points(c), axis=0) - size).max()
    assert lost < .03 and len(c.data.polygons) < tris * 1.12, (kind, 'was thinned badly', len(c.data.polygons), lost)
    c.vertex_groups.clear()
    c.data.polygons.foreach_set('use_smooth', np.ones(len(c.data.polygons), bool))
    return c


def image(name, colour):
    im = bpy.data.images.new(name, SIZE, SIZE, float_buffer=False, is_data=not colour)
    im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    return im


def armature():
    a = bpy.data.armatures.new('Creature rig')
    o = bpy.data.objects.new('Creature rig', a)
    bpy.context.collection.objects.link(o)
    only(o)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, parent, tail in TREE:
        b = a.edit_bones.new(name)
        b.head = to(JOINTS[name])
        b.tail = to(JOINTS[tail]) if tail else to(JOINTS[name] + V(0, -.02, .14))
        b.parent = a.edit_bones[parent] if parent else None
    j = a.edit_bones.new('jaw')
    j.head, j.tail, j.parent = to(head.at(head.MID, *head.PIVOT)), to(head.jaw(head.MID, -.4, 1.9)), a.edit_bones['head']
    for n in LIDS:
        e = a.edit_bones.new(n)
        c = head.at(*(head.EYES[-1 if n[0] == 'R' else 1] + V(0, 0, .10)))
        e.head, e.tail, e.parent = to(c), to(c + V(0, 0, .04)), a.edit_bones['head']
    for n, (c, _, _) in FACE.items():
        e = a.edit_bones.new(n)
        e.head, e.tail, e.parent = to(head.at(*c)), to(head.at(*c) + V(0, 0, .04)), a.edit_bones['head']
    e = a.edit_bones.new('throat')
    e.head, e.tail, e.parent = to(THROAT[0]), to(THROAT[0] + V(0, 0, .05)), a.edit_bones['neck']
    for n in [*LIDS, *FACE, 'throat']:
        a.edit_bones[n].use_deform = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return o


def points(o):
    p = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


def scanspace(p):
    """Inverse of head.place: back to the units of the face scan."""
    q = p.astype(np.float64) - head.PLACE
    c, s = np.cos(-head.PITCH), np.sin(-head.PITCH)
    q = np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1)
    return q / head.SCALE + head.CENTRE


def weights(o):
    names = [g.name for g in o.vertex_groups]
    w = np.zeros((len(o.data.vertices), len(names)), np.float32)
    for v in o.data.vertices:
        for g in v.groups:
            w[v.index, g.group] = g.weight
    return names, w


def assign(o, names, w):
    o.vertex_groups.clear()
    keep = np.argsort(-w, 1)[:, :4]
    top = np.take_along_axis(w, keep, 1)
    top /= np.maximum(top.sum(1, keepdims=True), 1e-6)
    groups = [o.vertex_groups.new(name=n) for n in names]
    for i in range(len(w)):
        for k in range(4):
            if top[i, k] > .002:
                groups[keep[i, k]].add([i], float(top[i, k]), 'REPLACE')


def skin(body, others, rig, log):
    only(body, rig)
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    names, w = weights(body)
    extra = [*LIDS, *FACE, 'throat']
    names, w = names + extra, np.c_[w, np.zeros((len(w), len(extra)), np.float32)]
    empty = (w.sum(1) < 1e-4).sum()
    log('heat weights', len(names), 'unweighted', int(empty))
    p = points(body)
    # The skull is rigid; only the hinge moves the lower jaw.
    s = scanspace(p)
    face = smoothstep(.62, .76, p[:, 2]) * smoothstep(.34, .26, np.abs(p[:, 0])) * smoothstep(1.22, 1.32, p[:, 1])
    angle = np.degrees(np.arctan2(s[:, 1] - head.PIVOT[0], s[:, 2] - head.PIVOT[1]))
    lower_ = face * smoothstep(-20, -34, angle) * smoothstep(-.1, .5, s[:, 2]) * smoothstep(-1.5, -.7, s[:, 1])
    h, j = names.index('head'), names.index('jaw')
    w *= (1 - face)[:, None]
    w[:, h] += face * (1 - lower_)
    w[:, j] += lower_
    paint = {n: np.exp(-(((s - np.array(c)) / np.array(r)) ** 2).sum(1)) * a * face for n, (c, r, a) in FACE.items()}
    paint['throat'] = np.exp(-(((p - THROAT[0]) / THROAT[1]) ** 2).sum(1)) * THROAT[2] * smoothstep(-.5, -.1, -s[:, 1] + .1)
    for n, g in paint.items():
        g = np.where(g > .03, g, 0).astype(np.float32)
        w *= (1 - g)[:, None]
        w[:, names.index(n)] += g
    e = np.empty(len(body.data.edges) * 2, np.int32)
    body.data.edges.foreach_get('vertices', e)
    a, b = e.reshape(-1, 2).T
    n = np.bincount(np.r_[a, b], minlength=len(p))[:, None]
    for _ in range(4):
        m = np.stack([np.bincount(np.r_[a, b], np.r_[w[b, k], w[a, k]], len(p)) for k in range(w.shape[1])], 1) / n
        w = .5 * w + .5 * m
    assign(body, names, w)
    tree = kdtree.KDTree(len(p))
    for i, q in enumerate(p):
        tree.insert(q, i)
    tree.balance()
    for o, kind in others:
        q = points(o)
        if kind.startswith('lid'):
            v = np.zeros((len(q), len(names)), np.float32)
            v[:, names.index(kind.split()[1])] = 1
        elif kind in ('gums', 'teeth', 'tongue', 'eye', 'hair'):
            v = np.zeros((len(q), len(names)), np.float32)
            if kind in ('eye', 'hair'):
                v[:, h] = 1
            else:
                t = scanspace(q)
                down = np.degrees(np.arctan2(t[:, 1] - head.PIVOT[0], t[:, 2] - head.PIVOT[1])) < -27
                v[:, j], v[:, h] = down | (kind == 'tongue'), ~(down | (kind == 'tongue'))
        else:
            near = [tree.find_n(c, 5) for c in q]
            idx = np.array([[k[1] for k in r] for r in near])
            d = 1 / (np.array([[k[2] for k in r] for r in near]) + .004)
            v = (w[idx] * (d / d.sum(1, keepdims=True))[:, :, None]).sum(1)
        assign(o, names, v)
        o.parent = rig
        m = o.modifiers.new('rig', 'ARMATURE')
        m.object = rig


def run(high, base_p, base_q, parts, OUT, quick, log):
    from build import add
    global SIZE
    if quick:
        SIZE = 2048
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = 'GPU'
    base = add('base', base_p, base_q)
    pairs = [(high, lower(base, 'hide', TRIS['hide']), 'hide')]
    bpy.data.objects.remove(base)
    pairs += [(o, lower(o, k, TRIS[k.split()[0]]), k) for o, k in parts if k.split()[0] in TRIS]
    loose = [(o, k) for o, k in parts if k.split()[0] not in TRIS]
    log('low', {k: len(l.data.polygons) for _, l, k in pairs})
    # One shared atlas: unwrap everything together so texel density matches.
    lows = [l for _, l, _ in pairs]
    only(*lows)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(62), island_margin=.0012, area_weight=.3)
    bpy.ops.object.mode_set(mode='OBJECT')
    log('unwrapped')
    images = {'colour': image('colour', True), 'normal': image('normal', False), 'rough': image('rough', False), 'ao': image('ao', False), 'flesh': image('flesh', False)}
    m = bpy.data.materials.new('atlas')
    m.use_nodes = True
    slot = m.node_tree.nodes.new('ShaderNodeTexImage')
    m.node_tree.nodes.active = slot
    for l in lows:
        l.data.materials.append(m)
    b = scene.render.bake
    b.use_selected_to_active, b.use_clear, b.margin = True, False, 6
    for o, _ in loose:
        o.hide_render = True
    for name, kind, samples in (('normal', 'NORMAL', 4), ('colour', 'DIFFUSE', 4), ('rough', 'ROUGHNESS', 2), ('ao', 'AO', 48), ('flesh', 'EMIT', 2)):
        slot.image = images[name]
        scene.cycles.samples = samples
        if name == 'flesh':
            for hi, _, k in pairs:
                t = hi.data.materials[0].node_tree
                em, a = t.nodes.new('ShaderNodeEmission'), t.nodes.new('ShaderNodeVertexColor')
                a.layer_name = 'flesh'
                if k == 'hide' or k.startswith('lid'):
                    t.links.new(a.outputs['Color'], em.inputs['Color'])
                else:
                    em.inputs['Color'].default_value = (*[{'gums': .9, 'tongue': 1., 'teeth': .35}.get(k, 0)] * 3, 1)
                t.links.new(em.outputs[0], t.nodes['Material Output'].inputs['Surface'])
        for hi, lo, k in pairs:
            for other, l2, _ in pairs:
                l2.hide_render = l2 is not lo
                # Clothes would paint themselves into the skin beside them.
                other.hide_render = other is not hi
            b.cage_extrusion = .014 if k == 'hide' else .003 if k.startswith('lid') else .006
            b.max_ray_distance = .036 if k == 'hide' else .008 if k.startswith('lid') else .02
            only(hi, lo)
            bpy.ops.object.bake(type=kind, pass_filter={'COLOR'} if kind == 'DIFFUSE' else set(), normal_space='TANGENT')
        log('baked', name)
    # AO, roughness and translucency share one file.
    buf = {k: np.empty(SIZE * SIZE * 4, np.float32) for k in ('ao', 'rough', 'flesh')}
    for k, v in buf.items():
        images[k].pixels.foreach_get(v)
    packed = np.ones(SIZE * SIZE * 4, np.float32)
    for c, k in enumerate(('ao', 'rough', 'flesh')):
        packed[c::4] = buf[k][c::4]
    orf = image('orf', False)
    orf.pixels.foreach_set(packed)
    asset = os.path.join(OUT, 'bake')
    os.makedirs(asset, exist_ok=True)
    scene.render.image_settings.file_format = 'PNG'
    for im, name in ((images['colour'], 'colour'), (images['normal'], 'normal'), (orf, 'orf')):
        im.file_format = 'PNG'
        im.filepath_raw = os.path.join(asset, f'creature-{name}.png')
        im.save()
    log('textures saved')
    rig = armature()
    others = [(l, k) for _, l, k in pairs[1:]] + loose
    skin(lows[0], others, rig, log)
    for k in ('eye', 'hair', 'threads'):
        mm = bpy.data.materials.new(k)
        for o, kk in loose:
            if kk == k:
                o.data.materials.clear()
                o.data.materials.append(mm)
    # Rags need their own two-sided material slot.
    rag = m.copy()
    rag.name, rag.use_backface_culling = 'rags', False
    m.use_backface_culling = True
    for _, l, k in pairs:
        if k in ('jeans', 'shirt'):
            l.data.materials[0] = rag
    slot.image = None
    for mat in (m, rag):
        for node in [n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE']:
            mat.node_tree.nodes.remove(node)
    only(*lows, *[o for o, _ in loose], rig)
    for o in bpy.context.selected_objects:
        o.hide_render = False
        if o.type == 'MESH':
            strip(o)
    bpy.ops.export_scene.gltf(filepath=os.path.join(asset, 'creature.glb'), use_selection=True, export_format='GLB', export_animations=False, export_yup=True, export_tangents=True)
    log('exported')
    import pack
    pack.run(asset, PUBLIC, log)
