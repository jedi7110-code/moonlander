"""Finishes of the suits and rifles and their bake into one set of images.

Same workshop as the droid (studies/droid/build/paint.py): enamel over primer, chipped to
steel at the edges, cast iron, ground steel; here also quilted canvas and moulded rubber.
"""
import os
import subprocess
import sys
import bpy
from kit import FINISH
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../droid/build'))
from paint import Graph, Socket, lettering, logo, rgb

RIFLE_LOGO = (-.012, -.166, .072)  # where its maker's mark goes: x, y, width

# (light, dark, worn thin), what shows under it
SHELL = dict(white=('#8f8c84', '#7b7870', '#a3a097', '#393631'), red=('#5f1c17', '#48130f', '#7a3329', '#2a1412'))
HELMET = dict(white=('#a09d95', '#918e86', '#adaaa2', '#4a4740'), red=('#6b1914', '#57120e', '#7e2b23', '#2a1210'))
CLOTH = dict(white=('#7f7c74', '#706d65', '#94918a', '#45423b'), red=('#571713', '#430f0d', '#732e27', '#260e0c'))
PATCH = dict(white='#5a5954', red='#38201d')
OTHER = dict(armour=('#8b8982', '#74716a', '#a09d95', '#33312c'), gun=('#2c2e2d', '#222423', '#3b3d3b', '#6d6e69'), yellow=('#96691f', '#7a5318', '#a67f38', '#3c271d'))


def finishes(names, plates, colour):
    index = {k: i for i, k in enumerate(names)}
    maker, k_maker = logo()
    text = {f'tag{i}': lettering(f'tag{i}', f'0{i}', True) for i in (1, 2, 3)}
    out = []
    for kind in FINISH:
        m = bpy.data.materials.new('finish ' + kind)
        g = Graph(m)
        of = lambda name: g.math('COMPARE', g.joint, float(index[name]), .1)
        tight, edge = g.cavity(.020), g.edge(.0040)
        worn = edge.step(.04, .42) * tight.step(.40, .66)
        broad, grain, fine = g.noise(7, 4), g.noise(70, 4, .62), g.noise(420, 3, .6)
        grime = (1 - tight).step(.08, .72) * (.62 + .6 * broad)
        height = fine * 0.

        def stamp(c, image, ratio, where, at, w, tone, axis=1, wear=.40):
            """A stencil laid on from the front (or back) of a node."""
            u, v = (g.x - at[0]) * (axis / w) + .5, (g.y - at[1]) * (1 / (w * ratio)) + .5
            here = where * (g.facing(z=axis) > .55) * ((g.z * axis) > at[2])
            return g.mix(g.picture(image, u, v) * here * g.noise(150, 4, .7, seed=11.).step(.26, wear), c, rgb(tone))

        if kind in ('cloth', 'plain', 'leather'):
            light, dark, thin, deep = map(rgb, CLOTH[colour])
            c = g.mix(broad.step(.30, .72), dark, light)
            c = g.mix(g.noise(13, 5, .7, seed=6.).step(.54, .80) * .26, c, deep)
            c = g.mix(g.noise(28, 3, .6, stretch=(1, .12, 1), seed=7.).step(.56, .80) * .18, c, deep)
            # Rubbed pale on the crests.
            c = g.mix(tight.step(.86, 1.) * grain.step(.35, .7) * .34, c, thin)
            c = g.mix(worn * .5, c, thin)
            weave = g.noise(300, 2, .5, stretch=(1, .25, 1)) + g.noise(300, 2, .5, stretch=(.25, 1, .25), seed=4.)
            rough, metal = .88 + grain * .08, fine * 0.
            crumple = g.noise(26, 5, .62, stretch=(1, 1.9, 1), seed=2.)
            height = weave * .35 + crumple * (2.6 if kind != 'leather' else 1.0)
            if kind == 'cloth':
                sew, rows = (g.node('ShaderNodeSeparateXYZ') for _ in range(2))
                for n, k in ((sew, 'sew'), (rows, 'rows')):
                    g.into(n.inputs[0], Socket(g, g.node('ShaderNodeAttribute', attribute_name=k).outputs['Vector']))
                size = lambda s: g.math('ABSOLUTE', s)
                long, across, patch = (Socket(g, sew.outputs[i]) for i in range(3))
                count, strong = (Socket(g, rows.outputs[i]) for i in range(2))
                inside = 1 - patch.step(-.0006, .0006)
                # Grey reinforcing cloth with a raised mesh.
                net = g.math('SINE', g.x * 780.) * g.math('SINE', g.y * 780.) + g.math('SINE', g.z * 780.) * .5
                c = g.mix(inside * .80, c, g.mix(net.step(-.4, .8), rgb(PATCH[colour]), thin))
                height = height + inside * net.step(-.6, .9) * .7
                # Quilted rows: full between their stitches.
                row = g.math('ABSOLUTE', g.math('SINE', count * 3.14159))
                height = height + strong.step(.18, .55) * g.math('POWER', row, .55) * 3.4
                c = g.mix(strong.step(.18, .55) * (1 - row.step(.0, .38)) * .55, c, deep)
                # Seams: a sunk line, drawn dark along the limb, with stitches on either side.
                for d, ink, w in ((long, .85, .0016), (across, .50, .0011), (patch, .75, .0012)):
                    a = size(d)
                    c = g.mix((1 - a.step(w * .6, w * 1.6)) * ink, c, rgb('#24211c') if colour == 'white' else rgb('#1c0908'))
                    height = height - (1 - a.step(.0004, .0040)) * 2.2
                    beside = 1 - size(a - .0046).step(.0004, .0011)
                    dash = g.math('SINE', (g.x + g.y * 1.3 + g.z) * 900.) > -.2
                    c = g.mix(beside * dash * .45, c, deep)
            if kind == 'leather':
                c = g.mix(broad.step(.4, .7) * .5, c, thin)
                rough = .62 + grain * .14
        elif kind in ('shell', 'helmet', 'armour', 'gun', 'yellow'):
            light, dark, thin, under = map(rgb, dict(shell=SHELL[colour], helmet=HELMET[colour], **OTHER)[kind])
            smooth = kind == 'helmet'
            c = g.mix(broad.step(.32, .70), dark, light)
            c = g.mix(g.noise(22, 5, .7, seed=3.).step(.56, .74) * (.20 if smooth else .42), c, thin)
            c = g.mix(g.noise(30, 3, .6, stretch=(1, .10, 1), seed=7.).step(.56, .80) * (.14 if smooth else .30), c, under)
            if kind == 'shell':
                ink = '#24221e' if colour == 'white' else '#a39c8b'
                c = stamp(c, maker, k_maker, of('suit'), (0, 1.4440, 0), .066, ink)
            if kind == 'armour':
                c = stamp(c, maker, k_maker, of('rifle'), (RIFLE_LOGO[0], RIFLE_LOGO[1], .01), RIFLE_LOGO[2], '#24221e')
            chip = worn * .90 + grain * .62 + fine * .26 + g.noise(11, 3, .6, seed=8.) * .34
            spots, scratch = g.noise(34, 6, .72, seed=5.), g.noise(60, 4, .7, stretch=(.10, 1, 1), seed=9.)
            soft = .16 if smooth else 0.
            bare = g.math('MAXIMUM', chip.step(1.04 + soft, 1.10 + soft), spots.step(.720, .735) * (0. if smooth else .9))
            if kind == 'armour':
                bare = g.math('MAXIMUM', bare, scratch.step(.68, .72) * .8)
            primer = g.math('MAXIMUM', chip.step(.94 + soft, .99 + soft), spots.step(.700, .715) * (0. if smooth else 1.))
            steel = g.mix(g.noise(120, 4, .7, seed=2.).step(.42, .66), rgb('#77776f'), rgb('#4a4038'))
            c = g.mix(bare, g.mix(primer, c, under), steel)
            rough = (.30 if smooth else .52) + broad * (.08 if smooth else .12) - bare * .12 + grime * .2
            metal = bare * .7 + (.35 if kind == 'gun' else 0.)
            height = (fine * .10 + grain * .06) * (.3 if smooth else 1.) - primer * .25 - bare * .22
        elif kind == 'cast':
            c = g.mix(grain.step(.3, .72), rgb('#242523'), rgb('#353632'))
            shine = (worn * .75 + grain * .35).step(.46, 1.0)
            c = g.mix(shine * .6, c, rgb('#7c7d77'))
            rough, metal = .60 - shine * .14 + grime * .1, .30 + shine * .4
            height = fine * .40
        elif kind in ('steel', 'brass'):
            tone = (rgb('#8c908d'), rgb('#6d716f')) if kind == 'steel' else (rgb('#5e3719'), rgb('#432611'))
            c = g.mix(broad.step(.35, .7), *tone)
            c = g.mix(g.noise(60, 5, .7, seed=4.).step(.58, .78) * .5, c, rgb('#33291f'))
            shine = worn.step(.2, .8)
            c = g.mix(shine * .6, c, rgb('#b9bcb8') if kind == 'steel' else rgb('#8a5a2e'))
            rough, metal = .40 + grain * .22 + grime * .25 - shine * .08, (.82 if kind == 'steel' else .45) - grime * .4
            height = grain * .10 + fine * .08
        else:
            tone = dict(rubber=('#191b1a', '#242625'), black=('#141616', '#1f2120'), glove=('#1b1c18', '#272822'), sole=('#34332a', '#454338'), web=('#1f1e17', '#2c2a21'), lens=('#0b1512', '#101d19'), tag=('#23262a', '#2c3034'))[kind]
            c = g.mix(grain.step(.35, .7), rgb(tone[0]), rgb(tone[1]))
            pale = dict(glove='#45443b', sole='#6a6656', web='#59564a').get(kind, '#51504a')
            c = g.mix((worn + g.noise(50, 5, .7, seed=6.) * .5).step(.55, 1.1) * .5, c, rgb(pale))
            if kind in ('glove', 'sole'):
                c = g.mix(tight.step(.75, 1.) * broad.step(.3, .7) * .35, c, rgb(pale))
            rough, metal = (.58 if kind == 'glove' else .78) + grain * .12, fine * 0.
            height = fine * .22
            if kind == 'glove':
                height = height + g.noise(48, 5, .65, stretch=(1, 1.6, 1)) * 2.2
            if kind == 'web':
                height = height + g.math('SINE', (g.x + g.y + g.z) * 1500.) * .3
            if kind == 'lens':
                rough = .14 + grain * .08
            if kind == 'tag':
                for i in (1, 2, 3):
                    c = stamp(c, *text[f'tag{i}'], of(f'tag{i}'), (*plates[f'tag{i}'], 0), .022, '#e0dac6', wear=.36)
        c = g.mix(grime * (.86 if kind != 'lens' else .3), c, rgb('#17140f'))
        if kind not in ('helmet', 'lens'):
            c = g.mix(g.facing(y=1).step(.55, 1.) * broad.step(.35, .75) * .18, c, rgb('#5f5b4f'))
        ao = g.cavity(.12, 16)
        orm = g.node('ShaderNodeCombineColor')
        for i, v in enumerate((ao, rough, metal)):
            g.into(orm.inputs[i], v)
        bump = g.node('ShaderNodeBump')
        bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 1., .0009
        g.into(bump.inputs['Height'], height)
        bsdf, emit, end = g.node('ShaderNodeBsdfDiffuse'), g.node('ShaderNodeEmission'), g.node('ShaderNodeOutputMaterial')
        g.t.links.new(bump.outputs[0], bsdf.inputs['Normal'])
        slot = g.node('ShaderNodeTexImage')
        g.t.nodes.active = slot
        out.append((m, dict(t=g.t, slot=slot, colour=c.s, orm=orm.outputs[0], emit=emit, bsdf=bsdf, end=end.inputs['Surface'])))
    return out


def bake(first, again, names, plates, out, size, log):
    """white: colour, shading and relief; red: the same suit's colour again."""
    import numpy as np
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = 'GPU'
    scene.world = bpy.data.worlds.new('dark')
    b = scene.render.bake
    b.margin, b.margin_type, b.use_clear = max(3, size // 512), 'EXTEND', True
    scene.render.image_settings.file_format = 'PNG'
    index = {}
    for o in (first, again):
        index[o] = np.empty(len(o.data.polygons), np.int32)
        o.data.polygons.foreach_get('material_index', index[o])
    bpy.ops.object.select_all(action='DESELECT')
    first.select_set(True)
    bpy.context.view_layer.objects.active = first
    for colour, jobs in (('white', (('colour', 16), ('orm', 16), ('normal', 8))), ('red', (('red', 16),))):
        made = finishes(names, plates, colour)
        for o in (first, again):
            o.data.materials.clear()
            for m, _ in made:
                o.data.materials.append(m)
            o.data.polygons.foreach_set('material_index', index[o])
        for name, samples in jobs:
            im = bpy.data.images.new('gear-' + name, size, size, alpha=False, is_data=name not in ('colour', 'red'))
            im.colorspace_settings.name = 'sRGB' if name in ('colour', 'red') else 'Non-Color'
            scene.cycles.samples = samples
            for _, n in made:
                n['slot'].image = im
                if name != 'normal':
                    n['t'].links.new(n['colour' if name == 'red' else name], n['emit'].inputs['Color'])
                n['t'].links.new((n['bsdf'] if name == 'normal' else n['emit']).outputs[0], n['end'])
            bpy.ops.object.bake(type='NORMAL' if name == 'normal' else 'EMIT', normal_space='TANGENT')
            im.filepath_raw, im.file_format = os.path.join(out, f'gear-{name}.png'), 'PNG'
            im.save()
            log('baked', name)


def pack(source, public, log):
    path = os.environ['PATH'] + ':/opt/homebrew/bin'
    jobs = [subprocess.Popen(['cwebp', '-quiet', '-m', '6', '-q', str(q), *(['-sharp_yuv'] if name not in ('colour', 'red') else []), os.path.join(source, f'gear-{name}.png'), '-o',
                              os.path.join(public, f'gear-{name}.webp')], env={**os.environ, 'PATH': path}) for name, q in (('colour', 84), ('red', 82), ('normal', 84), ('orm', 76))]
    assert not any(p.wait() for p in jobs), 'cwebp failed'
    log('packed', {f: os.path.getsize(os.path.join(public, f)) // 1024 for f in sorted(os.listdir(public)) if f.startswith('gear')}, 'KB')
