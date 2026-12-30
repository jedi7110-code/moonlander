"""Milo and Curtis from the shoulders up, from the scan to the files the cabin loads.

  Blender -b --factory-startup --python studies/crew-figures/build.py -- WORK milo|curtis [--skip-paint | --draft]
"""
import os
import sys
import time
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
import export
import hair
import heads
import skin
import studio

args = sys.argv[sys.argv.index('--') + 1:]
OUT, WHO = args[:2]
T0 = time.time()
log = lambda *a: print('>>', WHO, round(time.time() - T0, 1), *a, flush=True)


def occlusion(head, parts, size=1024):
    """Sky light reaching each place of the skin, under its hair, baked to the head's own texture."""
    s = bpy.context.scene
    s.cycles.samples = 48
    s.world.light_settings.distance = 1.1
    o = studio.mesh('head', head.open, head.f, head.uv, studio.clay())
    others = [studio.mesh('part', p, f) for p, f in parts]
    im = bpy.data.images.new('ao', size, size, is_data=True)
    t = o.data.materials[0].node_tree
    n = t.nodes.new('ShaderNodeTexImage')
    n.image = im
    t.nodes.active = n
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    s.render.bake.margin = 8
    bpy.ops.object.bake(type='AO')
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    for x in (o, *others):
        bpy.data.objects.remove(x)
    return a.reshape(size, size, 4)[..., 0]


studio.fresh()
head = heads.Head(WHO)
log('shaped', len(head.open), len(head.f))
if WHO == 'milo':
    import portrait
else:
    import curtis_skin as portrait
drawn = portrait.Drawn(head)
log('dressed', len(drawn.open), len(drawn.f))
if WHO == 'milo':
    # What he measures, beside what the books give for such men: kept with the sources, and held to by a test.
    import json
    import measures
    import person
    took = measures.take(drawn.person, iris=float(np.arcsin(person.IRIS / person.BALL)))
    rows = {k: dict(value=round(v, 2), **(dict(mean=measures.NORMS[k][0], sd=measures.NORMS[k][1], source=measures.NORMS[k][2]) if k in measures.NORMS else {})) for k, v in took.items()}
    json.dump(rows, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'milo-measures.json'), 'w'), indent=1)
else:
    import json
    import curtis_head
    took = curtis_head.table(drawn.person)
    rows = {k: dict(value=round(v, 2), **(dict(mean=curtis_head.NORMS[k][0], sd=curtis_head.NORMS[k][1]) if k in curtis_head.NORMS else {})) for k, v in took.items()}
    json.dump(rows, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'curtis-measures.json'), 'w'), indent=1)
if '--skip-paint' not in args:
    size = 1024 if '--draft' in args else 2048
    known, rough, stub, sf = portrait.paint(drawn, head, OUT, size)
    log('painted')
    balls = [studio.mesh('eye', *skin.ball(e)) for e in drawn.eyes.values()]
    ao = occlusion(drawn, [])
    for o in balls:
        bpy.data.objects.remove(o)
    ao = skin.bicubic(ao[..., None], rough.shape[0])[..., 0]
    if WHO == 'milo':                                  # the lamps overhead shade the root of his nose enough by themselves
        x, y, z = np.moveaxis(sf, -1, 0)
        ao = skin.lerp(ao, 1., .75 * skin.between(np.abs(x - skin.MID), y, z))
    studio.save(os.path.join(OUT, f'{WHO}-orm.png'), np.stack([ao, rough, stub], -1), False)
    export.pictures(OUT, WHO)
    log('pictures')
log('exported', *export.run(head, OUT, drawn))
for kind in ('straight', 'curly') if WHO == 'milo' else ():
    path = os.path.join(OUT, f'hair-{kind}.png')
    studio.save(path, hair.sheet(kind), False)
    export.webp(path, f'hair-{kind}.webp', 80)
