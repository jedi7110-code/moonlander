"""Lucy on the body of a licensed cat, in that cat's own proportions: standing trials.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
      --python studies/lucy-ginger/build.py -- ginger|domestic|mixed

mixed joins the domestic cat's head and neck to the ginger cat's body.

Reads a .blend from ../lucy/local/source and writes lucy-NAME.bin and
lucy-NAME-coat.webp to ../lucy/local/NAME. All of them stay out of git: the
licence does not let the model be handed on by itself.

Nothing is bent towards Lucy's old joints. Axes follow three.js: x to her left,
y up, z forward, in metres.
"""
import json
import os
import struct
import sys
import time
from types import SimpleNamespace
import numpy as np
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import calico

LOCAL = os.path.join(HERE, '../lucy/local')
# ahead: the way the file looks; size: brings every trunk to one length.
CATS = {
    'ginger': {'file': 'ginger-cat.blend', 'mesh': 'cat.001', 'rig': 'Armature', 'ahead': 'x', 'size': 1, 'photo': 'cat_color', 'mitts': True,
               'guides': ('hair_body', 'hair_legs', 'hair_head'), 'whiskers': 'ParticleSystem'},
    'domestic': {'file': 'domestic-cat-rigged.blend', 'mesh': 'sculpt.001', 'rig': 'Armature.001', 'ahead': '-y', 'size': 1.01, 'photo': 'CAT_TEX_C.002', 'mitts': False, 'eyes': 'Eye1',
                 'guides': ('BODY', 'HEAD/PAWS', 'FACE'), 'whiskers': 'whiskers'},
}
NAME = (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['ginger'])[0]
OUT = os.path.abspath(os.path.join(LOCAL, NAME))
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
three = lambda a: a @ AXES.T * CAT['size']
# The bones that carry her, each hung on the one named after it.
BONES = {'pelvis': None, 'Bone.001': 'pelvis', 'Bone.002': 'Bone.001', 'neck': 'Bone.002', 'Bone.004': 'neck', 'tail1': 'pelvis', 'tail2': 'tail1', 'tail3': 'tail2', 'tail4': 'tail3', 'tail5': 'tail4'}
for _n in 'LR':
    BONES.update({f'paw1_{_n}': 'Bone.002', f'paw2_{_n}': f'paw1_{_n}', f'palm_{_n}': f'paw2_{_n}', f'paw3_{_n}': f'palm_{_n}', f'leg1_{_n}': 'pelvis', f'leg2_{_n}': f'leg1_{_n}', f'leg3_{_n}': f'leg2_{_n}', f'feet_{_n}': f'leg3_{_n}'})
# The author's control bones hold a little skin of their own: it goes with the bone they steer.
STEERS = {'leg3_control_L': 'feet_L', 'leg3_control_R': 'feet_R', 'paw_control_L': 'paw3_L', 'paw_control_R': 'paw3_R', 'CONTROLLER': 'pelvis'}
CAT = AXES = None


def use(name):
    global CAT, AXES
    CAT = CATS[name]
    AXES = np.array({'x': [[0, 1, 0], [0, 0, 1], [1, 0, 0]], '-y': [[1, 0, 0], [0, 0, 1], [0, -1, 0]]}[CAT['ahead']], float)      # file axes, z up, to three.js


lerp = lambda a, b, t: a + (b - a) * t
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# The tail carried up in one curve: degrees added at each joint.
TAIL = {'tail1': 28, 'tail2': 32, 'tail3': 28, 'tail4': 14, 'tail5': 10}


def paws(o):
    """The author's paws are smooth mitts: give them enough faces to carry toes."""
    bpy.ops.object.mode_set(mode='OBJECT')
    M = o.matrix_world
    near = [(M @ v.co).z < .020 for v in o.data.vertices]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for f in o.data.polygons:
        f.select = all(near[i] for i in f.vertices)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_mode(type='FACE')
    bpy.ops.mesh.subdivide(number_cuts=2, smoothness=.6)
    bpy.ops.mesh.select_all(action='SELECT')


def evaluated(o):
    bpy.context.view_layer.update()
    return o.evaluated_get(bpy.context.evaluated_depsgraph_get())


def positions(ev):
    a = np.empty(len(ev.data.vertices) * 3, np.float32)
    ev.data.vertices.foreach_get('co', a)
    M = np.array(ev.matrix_world)
    return three(a.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])


def combed(o):
    """The author's own grooming: roots and directions of every guide hair at rest."""
    ev = evaluated(o)
    M = np.array(ev.matrix_world)
    mods = [m for m in ev.modifiers if m.type == 'PARTICLE_SYSTEM']
    out = {}
    for ps, md in zip(ev.particle_systems, mods):
        if ps.name not in (*CAT['guides'], CAT['whiskers']):
            continue
        k = np.array([[tuple(p.hair_keys[j].co_object(ev, md, p)) for j in (0, len(p.hair_keys) // 2, len(p.hair_keys) - 1)] for p in ps.particles if len(p.hair_keys) > 2])
        out['whiskers' if ps.name == CAT['whiskers'] else ps.name] = three(k @ M[:3, :3].T + M[:3, 3])
    return out


def normals(p, f):
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    return unit(np.stack([sum(np.bincount(f[:, i], c[:, k], len(p)) for i in range(3)) for k in range(3)], 1)).astype(np.float32)


def nearest(points, at, k):
    tree = KDTree(len(points))
    for i, v in enumerate(points.tolist()):
        tree.insert(v, i)
    tree.balance()
    hit = [tree.find_n(v, k) for v in at.tolist()]
    return np.array([[h[1] for h in r] for r in hit]), np.array([[h[2] for h in r] for r in hit])


def shade(p, n, whole, f):
    """How open the sky is over each point of p among all that stands there; the floor is not counted."""
    tree = BVHTree.FromPolygons([tuple(v) for v in whole.tolist()], [tuple(t) for t in f.tolist()])
    d = unit(np.random.default_rng(3).normal(size=(36, 3)))
    out = np.ones(len(p), np.float32)
    for i in range(len(p)):
        q, c = Vector((p[i] + n[i] * .0012).tolist()), d @ n[i]
        hit = sum(c[j] for j in range(len(d)) if c[j] > .05 and tree.ray_cast(q, Vector(d[j].tolist()), .07)[0] is not None)
        out[i] = 1 - hit / max(1e-6, c[c > .05].sum())
    return out


def ball(p):
    """Centre and radius of the sphere through these points."""
    A = np.c_[2 * p, np.ones(len(p))]
    s = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None)[0]
    return s[:3], float(np.sqrt(s[3] + s[:3] @ s[:3]))


def write(path, head, arrays):
    out, table = bytearray(), {}
    for k, a in arrays.items():
        a = a.astype(np.float32) if a.dtype.kind == 'f' else a
        out.extend(b'\0' * (-len(out) % 4))
        table[k] = {'at': len(out), 'type': a.dtype.name, 'size': 1 if a.ndim == 1 else a.shape[1], 'count': len(a)}
        out.extend(np.ascontiguousarray(a).tobytes())
    t = json.dumps({**head, 'arrays': table}, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    with open(path, 'wb') as h:
        h.write(struct.pack('<I', len(t)) + t + bytes(out))


def read(name):
    """One cat, standing: her skin, her coat's lie and where the pattern goes."""
    use(name)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(LOCAL, 'source', CAT['file']), load_ui=False, use_scripts=False)
    o, arm = bpy.data.objects[CAT['mesh']], bpy.data.objects[CAT['rig']]
    arm.data.pose_position = 'REST'
    hair = combed(o)                                                          # before the mesh changes: the guides hang on its faces
    # A second unwrap of even density, for the strands of the coat.
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    o.data.uv_layers.active = o.data.uv_layers.new(name='hair')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)                        # half of the author's faces look inwards
    if CAT['mitts']:
        paws(o)
    bpy.ops.uv.smart_project(angle_limit=np.radians(75), island_margin=.002, area_weight=0)
    bpy.ops.object.mode_set(mode='OBJECT')
    for m in o.modifiers:
        if m.type == 'SUBSURF':
            m.levels = 1
    for m in o.modifiers:
        if m.type == 'PARTICLE_SYSTEM':
            m.show_viewport = False
    ev = evaluated(o)
    me = ev.data
    rest = positions(ev)
    nl = len(me.loops)
    lv, start, total, mat = np.empty(nl, np.int32), *(np.empty(len(me.polygons), np.int32) for _ in range(3))
    me.loops.foreach_get('vertex_index', lv)
    me.polygons.foreach_get('loop_start', start)
    me.polygons.foreach_get('loop_total', total)
    me.polygons.foreach_get('material_index', mat)
    assert (total == 4).all() and (start == np.arange(len(start)) * 4).all()
    uv, uv1 = (np.empty(nl * 2, np.float32) for _ in range(2))
    me.uv_layers['UVMap'].data.foreach_get('uv', uv)
    me.uv_layers['hair'].data.foreach_get('uv', uv1)
    uv, uv1 = uv.reshape(-1, 2), uv1.reshape(-1, 2)
    names = [g.name for g in o.vertex_groups]
    w = np.zeros((len(rest), len(names)), np.float32)
    for v in me.vertices:
        for g in v.groups:
            w[v.index, g.group] = g.weight
    g = {n: w[:, i] for i, n in enumerate(names)}
    # Stand: her rest pose as it is, with the tail up.
    arm.data.pose_position = 'POSE'
    for b in arm.pose.bones:
        b.matrix_basis = Matrix()
    for n, a in TAIL.items():
        b = arm.pose.bones[n]
        b.rotation_mode = 'QUATERNION'
        axis = b.bone.matrix_local.to_3x3().inverted() @ Vector(AXES[0].tolist())     # up is a turn about the axis to her left
        b.rotation_quaternion = Matrix.Rotation(np.radians(a), 3, axis).to_quaternion()
    ev = evaluated(o)
    p = positions(ev)
    bones = [b for b in arm.pose.bones if b.bone.use_deform and b.name in g]
    turn = np.stack([np.array((b.matrix @ b.bone.matrix_local.inverted()).to_3x3()) for b in bones])
    share = np.stack([g[b.name] for b in bones], 1)
    share /= np.maximum(share.sum(1, keepdims=True), 1e-6)
    hold = np.stack([g[n] + sum(g[a] for a, b in STEERS.items() if b == n and a in g) if n in g else 0 * w[:, 0] for n in BONES], 1)
    M = np.array(arm.matrix_world)
    joint = lambda v: three(np.array(v) @ M[:3, :3].T + M[:3, 3])
    joints = {n: joint(arm.pose.bones[n].head) for n in BONES if n in arm.pose.bones}
    joints['tail6'] = joint(arm.pose.bones['tail5'].tail)
    turn = np.einsum('ij,njk,lk->nil', AXES, turn, AXES)
    turn = np.einsum('nb,bij->nij', share, turn)
    log('posed', len(p), 'points', 'moved', np.abs(p - rest).max().round(3))

    quads = np.arange(nl).reshape(-1, 4)
    loops = np.vstack([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]])
    kind = np.r_[mat, mat]
    f = lv[loops]
    skin, eye = f[kind == 0], f[kind == 1]
    # The eyeballs: where they are, and which way the painted pupils look.
    eyes = {}
    for side, s in (('L', 1), ('R', -1)):
        q = positions(evaluated(bpy.data.objects[CAT['eyes']])) if 'eyes' in CAT else p[np.unique(eye)]
        at, r = ball(q[q[:, 0] * s > 0].astype(float))
        eyes[side] = {'at': at.round(6).tolist(), 'r': round(r, 6)}
    if name == 'ginger':
        land = calico.landmarks(rest, skin, eyes)
        shift = calico.refine(rest, land)                                     # head and paws only: they do not move with the pose
        p, rest = p + shift, rest + shift
        shift, land['paws'] = calico.toes(rest, normals(rest, skin))
        p, rest = p + shift, rest + shift
        if NAME == 'mixed':
            shift = calico.belly(rest, g)
            p, rest = p + shift, rest + shift
        plan, shrink = rest, np.ones(len(rest), np.float32)
        place = lambda q: q
    else:                                                                     # the pattern is drawn on the ginger cat: find each point's place there
        shift = calico.heel(rest, g)
        p, rest = p + shift, rest + shift
        plan, land, shrink, place = calico.onto(rest, skin, eyes, g)
    n, rn = normals(p, skin), normals(rest, skin)
    log('eyes', eyes, 'nose', land['nose'], 'eye', land['eye'], land['r'])

    # Every point of the skin takes the lie of the hairs that grow round it.
    roots = np.vstack([hair[k][:, 0] for k in CAT['guides']])
    lie = np.vstack([unit(hair[k][:, 1] - hair[k][:, 0]) for k in CAT['guides']])
    near, far = nearest(roots, rest, 14)
    k = 1 / (far + .002) ** 2 * (np.einsum('nki,ni->nk', lie[near], rn) > -.3)
    comb = unit((lie[near] * k[..., None]).sum(1))
    comb -= (comb * rn).sum(1, keepdims=True) * rn
    comb = unit(comb)
    img = bpy.data.images[CAT['photo']]
    size = img.size[0]
    a = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(a)
    photo = a.reshape(size, size, 4)[..., :3].copy()
    x, y = (uv * size).astype(int).clip(0, size - 1).T
    seen = np.stack([np.bincount(lv, photo[y, x, i], len(p)) for i in range(3)], 1) / np.maximum(np.bincount(lv, minlength=len(p)), 1)[:, None]
    turn = np.einsum('nij,nj->ni', turn, comb)
    log(name, 'read, coat from', len(roots), 'guide hairs')
    return SimpleNamespace(name=name, p=p, rest=rest, n=n, rn=rn, comb=comb, lie=turn, g=g, lv=lv, uv=uv, uv1=uv1, tri=loops[kind == 0], land=land, plan=plan, shrink=shrink, place=place,
                           photo=photo, seen=seen, whiskers=hair['whiskers'], eyes=eyes, hold=hold, joints=joints)


def loft(c):
    c.marks = calico.marks(c.plan, c.rn, c.land, c.seen)
    c.long = calico.length(c.plan, c.rn, c.g, c.marks, c.land) * c.shrink


# The author's elbow lies halfway down the leg and he gave her no wrist: she would bend in the shin, as at a knee. On
# photographs the elbow is level with the breast, and the wrist a quarter of the way up to it. Her shoulder joint goes a
# little up and forward with them, or the upper arm would be too short to fold. Height over the floor and how far
# forward, in metres; x runs down the middle of the leg.
NECK = np.array([0, .195, .046])
SHOULDER, ELBOW, WRIST = (.150, .060), (.036, .103, .027), (.033, .028, .035)


def foreleg(c):
    """Puts elbow and wrist where a cat has them, and deals the skin of the leg out to upper arm, forearm, palm and toes."""
    names, floor = list(BONES), float(c.rest[np.unique(c.lv[c.tri]), 1].min())
    middle = (c.joints['paw1_L'][0] + c.joints['paw1_R'][0]) / 2
    for s, n in ((1, 'L'), (-1, 'R')):
        up, elbow, wrist, ball = c.joints['paw1_' + n], *(np.array([middle + s * (v[0] + .0015), v[1] + floor, v[2]]) for v in (ELBOW, WRIST)), c.joints['paw3_' + n]
        up = c.joints['paw1_' + n] = np.array([up[0], SHOULDER[0] + floor, SHOULDER[1]])
        i = [names.index(b + n) for b in ('paw1_', 'paw2_', 'palm_', 'paw3_')]
        leg = c.hold[:, i].sum(1)
        # Each joint parts the skin along the line that halves its angle: the point of the elbow goes with the forearm.
        side = lambda a, j, b, soft: calico.smoothstep(soft, -soft, (c.rest - j) @ unit(unit(a - j) - unit(b - j)))
        axis = lerp(elbow[0], wrist[0], ((elbow[1] - c.rest[:, 1]) / (elbow[1] - wrist[1])).clip(0, 1))
        fore = side(up, elbow, wrist, .013) * calico.smoothstep(.026, .019, np.abs(c.rest[:, 0] - axis))      # the breast beside it stays with the shoulder
        palm = side(elbow, wrist, ball, .009)
        toes = calico.smoothstep(-.010, .006, c.rest[:, 2] - ball[2]) * calico.smoothstep(wrist[1] + .004, wrist[1] - .008, c.rest[:, 1])
        toes = np.maximum(toes, calico.smoothstep(ball[1] + .006, ball[1] - .002, c.rest[:, 1]))
        for k, share in zip(i, (1 - fore, fore * (1 - palm), fore * palm * (1 - toes), fore * palm * toes)):
            c.hold[:, k] = leg * share
        c.joints['paw2_' + n], c.joints['palm_' + n] = elbow, wrist
        log('foreleg', n, *(round(float(np.linalg.norm(a - b)) * 1000, 1) for a, b in ((up, elbow), (elbow, wrist), (wrist, ball))), 'mm')


def settle(c, at):
    """Clean weights: every point on its bones, the skull as one piece, no hard steps between neighbours.
    at: her points where the joined cat has them. Done on the whole skin, before anything is cut from it."""
    names = list(BONES)
    e = c.lv[c.tri]
    e = np.vstack([e[:, [0, 1]], e[:, [1, 2]], e[:, [2, 0]]])
    many = np.maximum(np.bincount(e[:, 0], minlength=len(c.p)), 1)[:, None]
    mean = lambda w: np.stack([np.bincount(e[:, 0], w[e[:, 1], j], len(w)) for j in range(w.shape[1])], 1) / many
    w = c.hold.astype(np.float64)
    bare = w.sum(1) < 1e-3
    for _ in range(200):
        if not bare.any():
            break
        w[bare] = mean(w)[bare]
        bare &= w.sum(1) < 1e-3
    w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
    # The author's breast and neck are one bone: when she lowers her head the breast would tip over with it. The neck
    # becomes a bone of its own, from the withers and the point of the shoulder forward.
    chest, neck = names.index('Bone.002'), names.index('neck')
    t = calico.smoothstep(.018, .060, (at - NECK) @ np.array([0, .45, .89]) + .032)
    w[:, neck] = w[:, chest] * t
    w[:, chest] *= 1 - t
    for _ in range(4):
        w = .5 * w + .5 * mean(w)
    # The loose skin of throat and breast gives way over a long stretch, or it ripples when she sits up.
    n = normals(c.rest, c.lv[c.tri])
    loose = (.55 * calico.smoothstep(.040, .075, at[:, 2]) * calico.smoothstep(.085, .115, at[:, 1]) * calico.smoothstep(.245, .200, at[:, 1]) * calico.smoothstep(-.1, .4, n[:, 2] - .3 * n[:, 1]))[:, None]
    for _ in range(60):
        w = w + (mean(w) - w) * loose
    skull = calico.smoothstep(.60, .92, w[:, names.index('Bone.004')])[:, None]
    w *= 1 - skull
    w[:, names.index('Bone.004')] += skull[:, 0]
    c.hold = w / np.maximum(w.sum(1, keepdims=True), 1e-6)


def grips(w):
    """The four strongest bones of every point, in 255ths that add up."""
    i = np.argsort(-w, 1)[:, :4]
    a = np.take_along_axis(w, i, 1)
    a = a / np.maximum(a.sum(1, keepdims=True), 1e-9) * 255
    k = np.floor(a).astype(int)
    k[:, 0] += 255 - k.sum(1)
    return i.astype(np.uint8), k.astype(np.uint8)


def dress(c, out, whole, face=True, rig=None):
    """Paint one cat, or one part of her, and write it down. whole: everything that casts shade on her."""
    skin, size = c.lv[c.tri], c.photo.shape[0]
    dark = shade(c.p, c.n, *whole)
    if hasattr(c, 'thin'):
        under = .66 / calico.lerp(1, .66, calico.smoothstep(.02, .08, c.long / .02))
        dark = np.where(c.thin, ((under * (.34 + .66 * dark) - .34) / .66).clip(0, 1), dark)
    pic = calico.picture(c.uv[c.tri], c.plan[skin], c.rn[skin], c.comb[skin], size)
    a = np.ones((size, size, 4), np.float32)
    a[..., :3] = calico.paint(c.photo, pic, c.land, c.name == 'ginger', getattr(c, 'tone', None), rig is not None)
    im = bpy.data.images.new('coat', size, size)
    im.pixels.foreach_set(a.ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format, s.quality, s.color_mode = 'WEBP', 92, 'RGB'
    bpy.context.scene.view_settings.view_transform = 'Standard'
    os.makedirs(OUT, exist_ok=True)
    im.save_render(out + '-coat.webp')
    # One vertex per corner of the two unwraps, for the faces that are kept.
    used = np.unique(c.tri)
    key = np.c_[c.lv[used], np.round(c.uv[used] * 1e5), np.round(c.uv1[used] * 1e5)].astype(np.int64)
    _, first, back = np.unique(key, axis=0, return_index=True, return_inverse=True)
    index = np.zeros(len(c.lv), np.uint32)
    index[used] = back.ravel()
    first = used[first]
    v = c.lv[first]
    comb = unit(c.lie - (c.lie * c.n).sum(1, keepdims=True) * c.n)
    t = c.rest[skin]
    u = c.uv1[c.tri]
    e, d = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]
    dens = np.sqrt(np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum() / np.abs(e[:, 0] * d[:, 1] - e[:, 1] * d[:, 0]).sum())
    facts = {'floor': round(float(whole[0][np.unique(whole[1]), 1].min()), 6), 'metresPerHairUv': round(float(dens), 6), 'loft': .02}
    if face:
        facts.update({'eyes': c.eyes, 'head': round(float(c.shrink.min()), 4), 'whiskers': calico.whiskers(c.whiskers, c.land, c.place), 'tufts': calico.tufts(c.plan, c.n, c.land, c.p)})
    coat = np.stack([c.long / .02, dark, c.marks['bare']], 1)
    more = {}
    if rig:
        facts['bones'] = [[n, list(BONES).index(up) if up else -1, *np.round(rig[n], 6).tolist()] for n, up in BONES.items()]
        facts['tailTip'] = np.round(rig['tail6'], 6).tolist()
        more['skinIndex'], more['skinWeight'] = grips(c.hold[v])
    write(out + '.bin', facts,
          {**more, 'position': c.p[v].astype(np.float32), 'normal': c.n[v].astype(np.float32), 'uv': c.uv[first] * (1, -1) + np.float32((0, 1)), 'uv1': c.uv1[first], 'comb': comb[v].astype(np.float32),
           'coat': (coat[v].clip(0, 1) * 255).round().astype(np.uint8), 'index': index[c.tri]})
    log('written', len(v), 'vertices', len(c.tri), 'triangles', out)


# Where head and body meet: along the neck from inside the breast, in metres. Up to HOLD both skins are one
# surface; from there to FREE the neck goes over into the domestic cat's own.
ROOT, ALONG = np.array([0, .165, .030]), unit(np.array([0, .685, .728]))
CUT, HOLD, FREE = .020, .052, .100
GROW, FROM, TO = 1.06, np.array([0, .230, .183]), np.array([0, .238, .086])


def join(body, head):
    """Sets the head of one cat on the other: moves it there and brings the foot of its neck onto the body's skin."""
    move = lambda v: (v - FROM) * GROW + TO
    reach = lambda v: (v - ROOT) @ ALONG
    v = move(head.rest)
    foreleg(body)
    body.joints['neck'] = np.array([body.joints['Bone.002'][0], *NECK[1:]])
    settle(body, body.rest)
    settle(head, v)
    s = reach(v)
    faces = body.lv[body.tri]
    tree = BVHTree.FromPolygons([tuple(q) for q in body.rest.tolist()], [tuple(t) for t in faces.tolist()])
    up = np.cross([1, 0, 0], ALONG) * -1
    t = calico.smoothstep(HOLD, FREE, s)
    far = 0
    for i in np.flatnonzero((s > CUT - .012) & (s < FREE)):
        c = ROOT + ALONG * s[i] + up * .005
        d = v[i] - c
        hit = tree.ray_cast(Vector(c.tolist()), Vector(d.tolist()))[0]
        if hit is None:
            continue
        far = max(far, np.linalg.norm(np.array(hit) - v[i]) * t[i])
        v[i] = np.array(hit) + (v[i] - np.array(hit)) * t[i]
    keep = (s[head.lv[head.tri]] > CUT).any(1)
    head.tri = head.tri[keep]
    # Iron the stretch between the two: from the chin to the breast runs one line without a step.
    e = head.lv[head.tri]
    e = np.vstack([e[:, [0, 1]], e[:, [1, 2]], e[:, [2, 0]]])
    many = np.maximum(np.bincount(e[:, 0], minlength=len(v)), 1)[:, None]
    soft = calico.smoothstep(HOLD - .002, HOLD + .010, s) * calico.smoothstep(FREE + .012, FREE - .020, s) * (s > CUT)
    before = v.copy()
    for k in range(260):
        mean = np.stack([np.bincount(e[:, 0], v[e[:, 1], j], len(v)) for j in range(3)], 1) / many
        v = v + (mean - v) * ((.55 if k % 2 == 0 else -.50) * soft)[:, None]      # there and nearly back, so that the neck keeps its girth
    log('ironed by up to', round(float(np.linalg.norm(v - before, axis=1).max() * 1000), 1), 'mm')
    body.tri = body.tri[(reach(body.rest)[faces] < HOLD).any(1)]
    at_body = reach(body.rest)[faces].mean(1)
    head.p = head.rest = v.astype(np.float32)
    n = normals(head.p, head.lv[head.tri])
    near, gap = nearest(body.rest, head.rest, 6)
    share = 1 / (gap + 1e-4) ** 2
    share /= share.sum(1, keepdims=True)
    there = lambda a: np.einsum('nk,nk...->n...', share, a[near])
    mix = lambda a, b: there(a) + (b - there(a)) * (t if b.ndim == 1 else t[:, None])
    head.n = head.rn = unit(mix(body.n, n)).astype(np.float32)
    head.hold = mix(body.hold, head.hold)
    head.comb = head.lie = unit(mix(body.comb, head.comb)).astype(np.float32)
    head.long = mix(body.long, head.long * GROW)
    # Each coat thins out where its own skin ends under the other's. The page draws bare skin lighter than skin
    # under hair: worn thin here, it must stay as dark as before.
    body.thin, head.thin = reach(body.rest) > HOLD - .012, s < CUT + .028
    head.long = head.long * calico.smoothstep(CUT + .001, CUT + .026, s)
    body.long = body.long * calico.smoothstep(HOLD + .001, HOLD - .010, reach(body.rest))
    head.tone = calico.linear(body.photo[(body.photo.sum(2) > .3)][::50]).mean(0)
    head.plan = mix(body.plan, head.plan).astype(np.float32)
    head.plan[t == 0] = head.rest[t == 0]                                     # on the body's skin the pattern is simply the body's
    # Neither edge may show: each skin dives under the other before it ends.
    dive = .0004 * (1 - calico.smoothstep(HOLD - .004, HOLD + .004, s)) + .0040 * calico.smoothstep(CUT + .020, CUT, s)
    head.p = head.p - head.n * dive[:, None]
    low = reach(body.rest)
    body.p = body.p - body.n * (.0040 * calico.smoothstep(HOLD - .012, HOLD + .002, low) * (low < HOLD + .02))[:, None]
    head.shrink = head.shrink * GROW
    head.whiskers = move(head.whiskers)
    head.place = lambda q, old=head.place: old((q - TO) / GROW + FROM)
    for e in head.eyes.values():
        e['at'], e['r'] = move(np.array(e['at'])).round(6).tolist(), round(e['r'] * GROW, 6)
    # What shades each part: all of its own skin, and the other's only from where its own ends. Counted twice, the
    # two would darken each other where they lie together.
    mine, hers = faces[at_body < HOLD], head.lv[head.tri]
    whole = np.vstack([body.p, head.p])
    body.casts = whole, np.vstack([mine, hers[s[hers].mean(1) > HOLD + .008] + len(body.p)])
    head.casts = whole, np.vstack([mine[at_body[at_body < HOLD] < CUT - .004], hers + len(body.p)])
    log('joined: the neck was drawn over by up to', round(float(far * 1000), 1), 'mm;', len(body.tri), '+', len(head.tri), 'triangles')


def main():
    out = os.path.join(OUT, f'lucy-{NAME}')
    if NAME != 'mixed':
        c = read(NAME)
        loft(c)
        return dress(c, out, (c.p, c.lv[c.tri]))
    body, head = read('ginger'), read('domestic')
    loft(body)
    loft(head)
    join(body, head)
    dress(body, out + '-body', body.casts, face=False, rig=body.joints)
    dress(head, out + '-head', head.casts, rig=body.joints)


if __name__ == '__main__':
    main()
