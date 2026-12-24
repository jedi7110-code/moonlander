"""Quick look at the shapes in flat workshop colours, before painting: preview.py -- OUT.png what [az el tx ty tz span w h]..."""
import math, os, sys
import numpy as np
import bpy
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, shapes
shapes.FINISH = kit.FINISH
args = sys.argv[sys.argv.index('--') + 1:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
import suit, rifle
kind = args[1]
nodes = suit.suit() if kind != 'rifle' else rifle.rifle()
nodes = [q for q in nodes if q.name not in ('tag2', 'tag3')]
TONE = dict(cloth=(.50, .47, .41), plain=(.52, .49, .43), shell=(.60, .57, .50), helmet=(.66, .64, .58), leather=(.50, .47, .41), armour=(.55, .53, .47), gun=(.05, .053, .055), cast=(.07, .072, .07), steel=(.36, .37, .37),
            brass=(.20, .10, .035), yellow=(.55, .30, .04), rubber=(.018, .02, .02), black=(.012, .013, .014), glove=(.06, .058, .05), sole=(.07, .065, .05), web=(.05, .048, .04), lens=(.012, .02, .016), tag=(.05, .05, .05))
METAL = dict(steel=.9, brass=.6, cast=.4, gun=.4)
mats = []
for f in kit.FINISH:
    m = bpy.data.materials.new(f); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*TONE[f], 1); b.inputs['Metallic'].default_value = METAL.get(f, 0)
    b.inputs['Roughness'].default_value = .06 if f == 'lens' else .28 if f == 'helmet' else .45 if f in METAL else .75
    mats.append(m)
total = 0
for q in nodes:
    P, F, I, n = [], [], [], 0
    for b in q.bits:
        P.append(b['p']); F += [tuple(i + n for i in f) for f in b['f']]; I += [b['finish']] * len(b['f']); n += len(b['p'])
    if not P:
        continue
    p = np.concatenate(P)
    p = p[:, [0, 2, 1]] * [1, -1, 1]   # to Blender's z-up
    me = bpy.data.meshes.new(q.name); me.from_pydata(p.tolist(), [], F)
    o = bpy.data.objects.new(q.name, me); bpy.context.collection.objects.link(o)
    for m in mats: me.materials.append(m)
    me.polygons.foreach_set('material_index', np.array(I, np.int32))
    me.polygons.foreach_set('use_smooth', [True] * len(F))
    me.set_sharp_from_angle(angle=math.radians(50))
    t = sum(len(f) - 2 for f in F); total += t
    size = p.max(0) - p.min(0)
    by = {}
    for b in q.bits: by[kit.FINISH[b['finish']]] = by.get(kit.FINISH[b['finish']], 0) + sum(len(f) - 2 for f in b['f'])
    print('>>', q.name, by, 'triangles', t, 'min', p.min(0).round(3), 'max', p.max(0).round(3))
print('>> total', total)
s = bpy.context.scene
s.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
for d in pr.devices: d.use = True
s.cycles.device = 'GPU'; s.cycles.samples = 24; s.cycles.use_denoising = True
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.35, .38, .42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
for at, e, size, c in (((-2.5, -3.5, 4.5), 260, 1.6, (1, .93, .82)), ((3.5, -2, 2.2), 70, 1.5, (.8, .9, 1)), ((1.5, 3.5, 3.5), 160, 1.2, (1, .95, .9))):
    l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size, l.color = e, size, c
    o = bpy.data.objects.new('l', l); o.location = at; bpy.context.collection.objects.link(o)
    from mathutils import Vector
    o.rotation_euler = (Vector((0, 0, 1)) - o.location).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); s.camera = co
s.view_settings.view_transform = 'AgX'
files, views = [], np.array(list(map(float, args[2:]))).reshape(-1, 8)
for i, (az, el, tx, ty, tz, span, W, H) in enumerate(views):
    from mathutils import Vector
    a, e = math.radians(az), math.radians(el)
    t = Vector((tx, -tz, ty)); d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    cam.lens_unit, cam.angle = 'FOV', math.radians(24)
    co.location = t + d * (span / 2 / math.tan(math.radians(12))); co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    s.render.resolution_x, s.render.resolution_y = int(W), int(H)
    f = args[0].replace('.png', f'-{i}.png'); s.render.filepath = f; bpy.ops.render.render(write_still=True); files.append(f)
print('>> done', files)
