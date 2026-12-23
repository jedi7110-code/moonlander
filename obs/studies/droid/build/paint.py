"""Shop finishes for the droid and their bake into one set of images.

Enamel over red primer, chipped to steel along the edges; sand-cast iron; ground
steel; hose. Lengths are metres in each joint's own space (`local`), so the grain
has the same size on every part.
"""
import os
import subprocess
import numpy as np
import bpy
from shapes import FINISH

LOGO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/obs/tarairon-logo.svg')
PAGE = .22  # its page ends below this height, in Blender's units
FONT = '/System/Library/Fonts/Supplemental/DIN Condensed Bold.ttf'


def rgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return tuple(np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)) + (1.,)


# ------------------------------------------------------------- a small node language
class Socket:
    def __init__(self, g, s):
        self.g, self.s = g, s

    def _m(self, op, *o, clamp=False):
        return self.g.math(op, self, *o, clamp=clamp)
    __add__ = __radd__ = lambda a, b: a._m('ADD', b)
    __mul__ = __rmul__ = lambda a, b: a._m('MULTIPLY', b)
    __sub__ = lambda a, b: a._m('SUBTRACT', b)
    __rsub__ = lambda a, b: a.g.math('SUBTRACT', b, a)
    __pow__ = lambda a, b: a._m('POWER', b)
    __gt__ = lambda a, b: a._m('GREATER_THAN', b)
    __lt__ = lambda a, b: a._m('LESS_THAN', b)

    def step(self, a, b):
        n = self.g.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.g.into(n.inputs['Value'], self)
        for k, v in (('From Min', a), ('From Max', b), ('To Min', 0), ('To Max', 1)):
            n.inputs[k].default_value = v
        return Socket(self.g, n.outputs['Result'])


class Graph:
    def __init__(self, material):
        material.use_nodes = True
        self.t = material.node_tree
        self.t.nodes.clear()
        a = self.node('ShaderNodeAttribute', attribute_name='local')
        self.local = Socket(self, a.outputs['Vector'])
        s = self.node('ShaderNodeSeparateXYZ')
        self.into(s.inputs[0], self.local)
        self.x, self.y, self.z = (Socket(self, s.outputs[i]) for i in range(3))
        self.joint = Socket(self, self.node('ShaderNodeAttribute', attribute_name='joint').outputs['Fac'])
        self.normal = Socket(self, self.node('ShaderNodeNewGeometry').outputs['Normal'])

    def node(self, kind, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def into(self, slot, value):
        if isinstance(value, Socket):
            self.t.links.new(value.s, slot)
        else:
            slot.default_value = value

    def math(self, op, *values, clamp=False):
        n = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate(values):
            self.into(n.inputs[i], v)
        return Socket(self, n.outputs[0])

    def vector(self, x, y, z):
        n = self.node('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)):
            self.into(n.inputs[i], v)
        return Socket(self, n.outputs[0])

    def mix(self, k, a, b):
        n = self.node('ShaderNodeMix', data_type='RGBA', clamp_factor=True)
        self.into(n.inputs[0], k)
        self.into(n.inputs[6], a)
        self.into(n.inputs[7], b)
        return Socket(self, n.outputs[2])

    def noise(self, scale, detail=3., rough=.55, at=None, stretch=None, seed=0.):
        at = at or self.local
        if stretch or seed:
            n = self.node('ShaderNodeVectorMath', operation='MULTIPLY_ADD')
            self.into(n.inputs[0], at)
            n.inputs[1].default_value = stretch or (1, 1, 1)
            n.inputs[2].default_value = (seed, seed * 1.7, -seed)
            at = Socket(self, n.outputs[0])
        n = self.node('ShaderNodeTexNoise', noise_dimensions='3D')
        self.into(n.inputs['Vector'], at)
        n.inputs['Scale'].default_value, n.inputs['Detail'].default_value, n.inputs['Roughness'].default_value = scale, detail, rough
        return Socket(self, n.outputs['Fac'])

    def cavity(self, distance, samples=12, inside=False):
        n = self.node('ShaderNodeAmbientOcclusion', samples=samples, inside=inside)
        n.inputs['Distance'].default_value = distance
        return Socket(self, n.outputs['AO'])

    def edge(self, reach):
        """Nearness of an outside corner: looking into the steel, its other face is close.

        Reach stays under the thickness of the sheet. (The Bevel node returns the plain
        normal on Metal, so it cannot find corners here.)
        """
        return 1 - self.cavity(reach, 16, True)

    def facing(self, x=0, y=0, z=0):
        d = self.node('ShaderNodeVectorMath', operation='DOT_PRODUCT')
        self.into(d.inputs[0], self.normal)
        d.inputs[1].default_value = (x, y, z)
        return Socket(self, d.outputs['Value'])

    def picture(self, image, u, v):
        n = self.node('ShaderNodeTexImage', image=image, extension='CLIP', interpolation='Linear')
        self.into(n.inputs[0], self.vector(u, v, 0.))
        return Socket(self, n.outputs['Color'])


# ----------------------------------------------------------------------- stencils
def stencil(name, objects, cut='', width=1024):
    """White on black, drawn from filled curves: one image of everything given."""
    p, faces, n = [], [], 0
    graph = bpy.context.evaluated_depsgraph_get()
    for o in objects:
        me = o.evaluated_get(graph).to_mesh()
        me.calc_loop_triangles()
        p += [(o.matrix_world @ v.co)[:2] for v in me.vertices]
        faces += [[n + i for i in t.vertices] for t in me.loop_triangles]
        n = len(p)
    p = np.array(p)
    lo, hi = p.min(0), p.max(0)
    scale = width / (hi[0] - lo[0])
    h = int(round((hi[1] - lo[1]) * scale))
    q, out = (p - lo) * scale, np.zeros((h, width), np.float32)
    for t in faces:
        a, b, d = q[t]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), d)).astype(int).clip(0)
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), d)).astype(int)
        X, Y = np.meshgrid(np.arange(x0, min(x1 + 1, width)) + .5, np.arange(y0, min(y1 + 1, h)) + .5)
        e = lambda u, v: (v[0] - u[0]) * (Y - u[1]) - (v[1] - u[1]) * (X - u[0])
        s = np.stack([e(a, b), e(b, d), e(d, a)])
        inside = (s >= -1e-6).all(0) | (s <= 1e-6).all(0)
        out[y0:y0 + inside.shape[0], x0:x0 + inside.shape[1]][inside] = 1
    # The bridges a cardboard stencil needs to hold the counters of 3 and 8.
    cell = width / max(1, len(cut))
    for i, ch in enumerate(cut):
        if ch in '380':
            m = int((i + .5) * cell)
            out[:, m - int(cell * .05):m + int(cell * .05)] = 0
    im = bpy.data.images.new(name, width, h, is_data=True)
    im.pixels.foreach_set(np.repeat(out.ravel()[:, None], 4, 1).ravel())
    im.pack()
    for o in objects:
        bpy.data.objects.remove(o)
    return im, h / width


def lettering(name, text, cut=False):
    c = bpy.data.curves.new(name, 'FONT')
    c.body, c.font = text, bpy.data.fonts.load(FONT, check_existing=True)
    c.space_character = 1.10 if cut else 1.04
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    bpy.context.view_layer.update()
    return stencil(name, [o], text if cut else '')


def logo():
    """The ship maker's own emblem and wordmark, from the file the cabin uses."""
    bpy.ops.preferences.addon_enable(module='io_curve_svg')
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=LOGO)
    drawn = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    # The file keeps a spare emblem above its page.
    top = lambda o: max((o.matrix_world @ v.co).y for v in o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh().vertices)
    spare = [o for o in drawn if top(o) > PAGE]
    for o in spare:
        bpy.data.objects.remove(o)
    return stencil('logo', [o for o in drawn if o not in spare])


def finishes(joints):
    index = {j.name: i for i, j in enumerate(joints)}
    number, k_number = lettering('number', '3817', True)
    maker, k_maker = logo()
    caution, k_caution = lettering('caution', 'HOT SURFACE')
    out = []
    for kind in FINISH:
        m = bpy.data.materials.new('finish ' + kind)
        g = Graph(m)
        tight, edge = g.cavity(.018), g.edge(.0037)
        # A sharp outside corner bends the rounded normal; an inside corner does too, but is occluded.
        worn = edge.step(.04, .42) * tight.step(.40, .66)
        broad, grain, fine = g.noise(9, 4), g.noise(70, 4, .62), g.noise(420, 3, .6)
        grime = (1 - tight).step(.10, .85) * (.55 + .6 * broad)
        height, rust = fine * 0., None
        if kind in ('paint', 'yellow'):
            light, dark, thin = (rgb('#565f4b'), rgb('#474f3d'), rgb('#6a715b')) if kind == 'paint' else (rgb('#bd8d31'), rgb('#a07425'), rgb('#c69c4a'))
            c = g.mix(broad.step(.32, .70), dark, light)
            # Handling marks: paler where hands and sleeves polish it, runs down the plate.
            c = g.mix((g.noise(26, 5, .7, seed=3.)).step(.56, .74) * .40, c, thin)
            c = g.mix(g.noise(34, 3, .6, stretch=(1, .10, 1), seed=7.).step(.56, .80) * .34, c, rgb('#4c4a3c'))
            ink = None
            for image, ratio, joint, at, w, axis, tone in (
                    (number, k_number, 'chassis', (-.0300, .3560), .0660, 1, '#d8d3c0'),
                    (maker, k_maker, 'chassis', (0, .4235), .0800, 1, '#d8d3c0'),
                    (number, k_number, 'chassis', (.0360, .4365), .0400, -1, '#d8d3c0'),
                    (caution, k_caution, 'chassis', (-.0310, .4365), .0520, -1, '#c9992f')):
                u, v = (g.x - at[0]) * (axis / w) + .5, (g.y - at[1]) * (1 / (w * ratio)) + .5
                here = g.math('COMPARE', g.joint, float(index[joint]), .1) * (g.facing(z=axis) > .6)
                mask = g.picture(image, u, v) * here * g.noise(150, 4, .7, seed=11.).step(.30, .46)
                c = g.mix(mask, c, rgb(tone))
            if kind == 'paint':
                # Hazard chevrons on the bar under the radiator.
                here = g.math('COMPARE', g.joint, float(index['chassis']), .1) * (g.y > .164) * (g.y < .204) * (g.z < -.138)
                bars = g.math('FRACT', (g.math('ABSOLUTE', g.x) + g.y) * 34.) > .5
                c = g.mix(here, c, g.mix(bars, rgb('#b98a2e'), rgb('#1d1e1c')))
            chip = worn * .90 + grain * .62 + fine * .26 + g.noise(13, 3, .6, seed=8.) * .34
            bare = chip.step(1.04, 1.10)
            primer = chip.step(.95, 1.00)
            spots = g.noise(38, 6, .72, seed=5.).step(.705, .725)
            bare, primer = g.math('MAXIMUM', bare, spots * .9), g.math('MAXIMUM', primer, g.noise(38, 6, .72, seed=5.).step(.685, .700))
            steel = g.mix(g.noise(120, 4, .7, seed=2.).step(.42, .66), rgb('#8d8e88'), rgb('#5c4a3c'))
            c = g.mix(primer, c, rgb('#5a3a2c'))
            c = g.mix(bare, c, steel)
            rough = .62 + broad * .12 - bare * .20 + grime * .15
            metal = bare * .80
            height = fine * .10 + grain * .06 - primer * .30 - bare * .25
        elif kind in ('cast', 'weld'):
            c = g.mix(grain.step(.3, .72), rgb('#474a4b'), rgb('#5f6261'))
            c = g.mix(g.noise(17, 5, .7, seed=9.).step(.54, .76) * .55, c, rgb('#5b4334'))
            shine = (worn * .75 + grain * .35).step(.46, 1.0)
            c = g.mix(shine * .7, c, rgb('#7d817f'))
            rough = .74 - shine * .18 + grime * .1
            metal = .35 + shine * .4
            height = fine * .55 + g.noise(900, 2, .5) * .35
        elif kind in ('steel', 'brass'):
            tone = (rgb('#8c908d'), rgb('#6d716f')) if kind == 'steel' else (rgb('#92733a'), rgb('#6b5229'))
            c = g.mix(broad.step(.35, .7), *tone)
            c = g.mix(g.noise(60, 5, .7, seed=4.).step(.58, .78) * .6, c, rgb('#4a3d31'))
            shine = worn.step(.2, .8)
            c = g.mix(shine * .6, c, rgb('#b9bcb8') if kind == 'steel' else rgb('#c2a264'))
            rough = .40 + grain * .22 + grime * .25 - shine * .08
            metal = .82 - grime * .5
            height = grain * .10 + fine * .08
        else:
            tone = dict(rubber=('#202322', '#2c2f2d'), red=('#6d2519', '#85301f'), black=('#17191a', '#232627'))[kind]
            c = g.mix(grain.step(.35, .7), rgb(tone[0]), rgb(tone[1]))
            c = g.mix((worn + g.noise(50, 5, .7, seed=6.) * .5).step(.55, 1.1) * .5, c, rgb('#55544d'))
            rough = .78 + grain * .12
            metal = fine * 0.
            height = fine * .22
        c = g.mix(grime * .82, c, rgb('#15130f'))
        # Dust settles on what faces up.
        c = g.mix(g.facing(y=1).step(.55, 1.) * broad.step(.35, .75) * .22, c, rgb('#8d8878'))
        ao = g.cavity(.10, 16)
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


def bake(first, again, joints, out, size, log):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = 'GPU'
    scene.world = bpy.data.worlds.new('dark')
    made = finishes(joints)
    for o in (first, again):
        index = np.empty(len(o.data.polygons), np.int32)
        o.data.polygons.foreach_get('material_index', index)
        for m, _ in made:
            o.data.materials.append(m)
        o.data.polygons.foreach_set('material_index', index)
    b = scene.render.bake
    b.margin, b.margin_type, b.use_clear = max(3, size // 512), 'EXTEND', True
    bpy.ops.object.select_all(action='DESELECT')
    first.select_set(True)
    bpy.context.view_layer.objects.active = first
    scene.render.image_settings.file_format = 'PNG'
    for name, samples in (('colour', 24), ('orm', 24), ('normal', 8)):
        im = bpy.data.images.new('droid-' + name, size, size, alpha=False, is_data=name != 'colour')
        im.colorspace_settings.name = 'sRGB' if name == 'colour' else 'Non-Color'
        scene.cycles.samples = samples
        for _, n in made:
            n['slot'].image = im
            if name != 'normal':
                n['t'].links.new(n[name], n['emit'].inputs['Color'])
            n['t'].links.new((n['bsdf'] if name == 'normal' else n['emit']).outputs[0], n['end'])
        bpy.ops.object.bake(type='NORMAL' if name == 'normal' else 'EMIT', normal_space='TANGENT')
        im.filepath_raw, im.file_format = os.path.join(out, f'droid-{name}.png'), 'PNG'
        im.save()
        log('baked', name)


def pack(source, public, log):
    path = os.environ['PATH'] + ':/opt/homebrew/bin'
    jobs = []
    for name, quality in (('colour', 84), ('normal', 86), ('orm', 78)):
        jobs.append(subprocess.Popen(['cwebp', '-quiet', '-m', '6', '-q', str(quality), *(['-sharp_yuv'] if name != 'colour' else []),
                                      os.path.join(source, f'droid-{name}.png'), '-o', os.path.join(public, f'droid-{name}.webp')], env={**os.environ, 'PATH': path}))
    assert not any(p.wait() for p in jobs), 'cwebp failed'
    log('packed', {f: os.path.getsize(os.path.join(public, f)) // 1024 for f in sorted(os.listdir(public))}, 'KB')
