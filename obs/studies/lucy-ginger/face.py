"""Lucy's face after two photographs of young cats: wide-set large eyes, a tapering face, a small quiet mouth, tall ears.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/lucy-ginger/face.py [-- all]

She wears somewhat larger eyes, a broader nose and a mouth that stands farther out: the user liked the rest of her old face better. `all` makes the whole new face, as it was tried.

Reads the head that open.mjs took out of the third trial (../lucy/local/third) and writes the new one to ../lucy/local/mixed,
where pack.mjs and the check pages look for it. Points move, none are added: bones, unwraps and the join in the neck stay
as they are. Axes follow three.js: x to her left, y up, z forward, in metres; the lists below are in millimetres.
"""
import json
import os
import shutil
import struct
import sys
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build
import calico
from calico import V, blur, lerp, linear, noise, smoothstep, srgb, unit

LOCAL = os.path.join(HERE, '../lucy/local')
OLD, NEW = os.path.join(LOCAL, 'third'), os.path.join(LOCAL, 'mixed')
MID = -.0007                                                                  # her middle lies a little off nought
ROOT, ALONG, CUT, HOLD, FREE = build.ROOT, build.ALONG, build.CUT, build.HOLD, build.FREE      # along the neck


def read(path):
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[:4])[0]
    head = json.loads(b[4:4 + n])
    table = head.pop('arrays')
    return head, {k: np.frombuffer(b, t['type'], t['count'] * t['size'], 4 + n + t['at']).reshape(-1, t['size']).squeeze().copy() for k, t in table.items()}


# ---- the shape ----
# Where a ray meets her old skin, and how far that point goes (to her left, up, forward). From the front: x, y; from her
# left side: y, z; from above and below: x, z. All but those on the middle line stand for both sides.
FRONT = [
    (0, 272, 0, 4.5, -.5), (0, 262, 0, 3.0, -1.0), (0, 254, 0, .5, .2), (0, 246, 0, -3.0, 1.5), (0, 243.4, 0, -3.0, 1.5), (5.5, 245.5, -.6, -3.0, 1.2), (0, 237, 0, -2.6, .6), (0, 234, 0, -1.8, -.2),
    (0, 229, 0, -1.4, -.2), (0, 225.5, 0, -1.2, .2), (7, 226, -1.6, .2, -1.0), (7, 238.5, -.4, -1.6, 1.0), (12, 239, -1.2, -.4, .4),
    (6, 232.6, -.6, -.8, 0), (10, 230.6, -1.2, 1.1, -.2), (13.6, 227.6, -2.6, 4.6, -1.0), (17, 236, -2.2, .8, -.8), (20, 230, -3.8, 3.4, -2.0), (26, 238, -3.0, 1.4, -1.6),
    (33, 272, .5, 3.6, 0), (30, 250, .4, 1.0, -.4), (12, 280, .4, 5.4, 0),
]
SIDE = [
    (250, 105, -1.0, 0, 0), (240, 105, -3.8, 0, 0), (230, 105, -5.0, 0, 0), (222, 112, -4.8, 0, 0), (262, 112, .8, 2.4, 0), (240, 128, -4.0, .8, 0), (250, 132, -1.0, 1.0, 0), (230, 130, -5.0, 1.6, 0),
    (255, 78, 0, 0, 0), (240, 84, -2.0, 0, 0), (225, 96, -2.0, 0, 0), (270, 82, 0, 1.2, 0),
]
ABOVE = [(0, 122, 0, 6, .8), (0, 104, 0, 6, 0), (0, 84, 0, 4, 0), (0, 66, 0, 1.2, 0), (17, 106, -.2, 6.4, 0)]
BELOW = [(0, 146, 0, -.8, .2), (0, 130, 0, -.6, 0), (12, 140, -2.0, 0, 0), (0, 116, 0, 0, 0)]
# The ears, by place: tip, front edge half way, rear edge half way, and the two ends of the root.
EARS = [((48.6, 311, 103), (-1.4, 12.5, .5)), ((33, 282, 112), (-1.2, 7.5, 1.0)), ((47, 290, 98), (-1.0, 9.8, 0)), ((43, 268, 100), (-.6, 8.0, 0)), ((30, 296, 104), (-2.0, 8.4, 0))]
ALL = 'all' in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else False
EYE = {'move': (2.4, 4.4, -1.0), 'grow': 1.17, 'tilt': 5, 'open': 1.10}       # millimetres, times, degrees: outer corner up, taller than wide


def warp(centres, moves):
    """The smoothest movement of all space that takes every centre along its move (biharmonic)."""
    n = len(centres)
    far = lambda a: np.linalg.norm(a[:, None] - centres[None], axis=2)
    A = np.zeros((n + 4, n + 4))
    A[:n, :n] = far(centres) - np.eye(n) * 2e-4
    A[:n, n], A[:n, n + 1:] = 1, centres
    A[n:, :n] = A[:n, n:].T
    w = np.linalg.solve(A, np.r_[moves, np.zeros((4, 3))])
    return lambda q: np.vstack([far(b) @ w[:n] + w[n] + b @ w[n + 1:] for b in np.array_split(q, max(1, len(q) // 2000))])


class Face:
    def __init__(self):
        self.facts, self.a = read(os.path.join(OLD, 'lucy-mixed-head.bin'))
        self.body = read(os.path.join(OLD, 'lucy-mixed-body.bin'))[1]
        self.tri = self.a['index'].reshape(-1, 3).astype(int)
        self.old = self.a['position'].astype(float)
        _, self.first, self.own = np.unique(np.round(self.old * 1e6).astype(int), axis=0, return_index=True, return_inverse=True)
        self.own = self.own.ravel()
        self.net = self.own[self.tri]
        self.tree = BVHTree.FromPolygons(self.old.tolist(), self.tri.tolist())

    def hit(self, at, way):
        p = self.tree.ray_cast(Vector(at), Vector(way))[0]
        assert p is not None, at
        return np.array(p)

    def eye(self, s):
        e = self.facts['eyes']['L' if s > 0 else 'R']
        c, m = np.array(e['at']), np.array(EYE['move']) / 1000 * (s, 1, 1)
        a = np.radians(EYE['tilt']) * s
        turn = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
        def go(q):
            d = (q - c) * EYE['grow']
            d = d * (1, 1 + (EYE['open'] - 1) * 1, 1)
            return c + m + d @ turn.T
        return c, e['r'], c + m, go

    def shape(self):
        at, to = [], []
        def put(p, d):
            for s in ((1,) if abs(p[0] - MID) < .0004 else (1, -1)):
                q = np.array([MID + s * (p[0] - MID), p[1], p[2]])
                near = self.tree.find_nearest(Vector(q))[0]                   # her two sides are not quite alike
                at.append(np.array(near))
                to.append(np.array(d) / 1000 * (s, 1, 1))
        mm = lambda *v: tuple(x / 1000 for x in v)
        for x, y, *d in FRONT:
            put(self.hit((x / 1000 + MID, y / 1000, .3), (0, 0, -1)), d)
        for y, z, *d in SIDE:
            put(self.hit((.2, y / 1000, z / 1000), (-1, 0, 0)), d)
        for x, z, *d in ABOVE:
            put(self.hit((x / 1000 + MID, .4, z / 1000), (0, -1, 0)), d)
        for x, z, *d in BELOW:
            put(self.hit((x / 1000 + MID, .1, z / 1000), (0, 1, 0)), d)
        for p, d in EARS:
            put(np.array(p) / 1000 + (MID, 0, 0), d)
        # The neck does not move.
        reach = lambda q: (q - ROOT) @ ALONG
        P = self.old[self.first]
        s = reach(P)
        for low in (.060, .078):
            ring = P[np.abs(s - low) < .003]
            a = np.arctan2(ring[:, 0], (ring - ROOT) @ np.array([0, .728, -.685]))
            for k in np.linspace(-np.pi, np.pi, 13)[:-1]:
                at.append(ring[np.abs((a - k + np.pi) % (2 * np.pi) - np.pi).argmin()])
                to.append(np.zeros(3))
        # Round each eye all goes along with the ball.
        balls = [self.eye(1), self.eye(-1)]
        for c, r, _, go in balls:
            for up in (-1.15, -.6, 0, .6, 1.15):
                for side in (-1.2, -.6, 0, .6, 1.2):
                    if abs(up) + abs(side) < .7 or np.hypot(up, side) > 1.4:
                        continue
                    q = self.tree.ray_cast(Vector(c + (side * r, up * r, .05)), Vector((0, 0, -1)))[0]
                    if q is None or np.linalg.norm(np.array(q) - c) > 1.7 * r:
                        continue
                    at.append(np.array(q))
                    to.append(go(np.array(q)[None])[0] - np.array(q))
        self.at, self.to = np.array(at), np.array(to)
        far = warp(self.at, self.to)

        def go(q):
            d = far(q) * smoothstep(HOLD + .004, FREE - .018, reach(q))[:, None]
            if not ALL:                                                       # and nothing at all stirs farther from eyes and mouth
                eyes = smoothstep(3.0, 1.9, np.min([np.linalg.norm(q - c, axis=1) / r for c, r, *_ in balls], 0))
                mouth = smoothstep(.034, .024, np.linalg.norm(q - (MID, .236, .156), axis=1))
                d = d * np.maximum(eyes, mouth)[:, None]
            for c, r, _, near in balls:
                w = smoothstep(1.55, 1.15, np.linalg.norm(q - c, axis=1) / r)[:, None]
                d = lerp(d, near(q) - q, w)
            if not ALL:
                k = q - (np.array(NOSE['at']) / 1000 + (MID, 0, 0))
                near, far_ = np.array(NOSE['reach']) / 1000
                size = np.linalg.norm(k, axis=1)[:, None]                    # past the nose itself the push grows no more, or the blaze would swell with it
                d = d + k * np.minimum(1, near / np.maximum(size, 1e-9)) * (np.array(NOSE['grow']) - 1) * smoothstep(far_, near, size)
            return q + d
        self.go = go
        return go

    def even(self, p, soft, rounds):
        """Irons welded points p where soft says so; there and nearly back, so that nothing shrinks."""
        e = np.vstack([self.net[:, [0, 1]], self.net[:, [1, 2]], self.net[:, [2, 0]]])
        many = np.maximum(np.bincount(e[:, 0], minlength=len(p)), 1)[:, None]
        for k in range(rounds):
            mean = np.stack([np.bincount(e[:, 0], p[e[:, 1], j], len(p)) for j in range(3)], 1) / many
            p = p + (mean - p) * ((.55 if k % 2 == 0 else -.50) * soft)[:, None]
        return p

    def normals(self, p):
        f = self.net
        c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
        return unit(np.stack([sum(np.bincount(f[:, i], c[:, k], len(p)) for i in range(3)) for k in range(3)], 1))


if not ALL:                                                                   # the eyes stay at their old height; all other places stay where they are
    EYE = {**EYE, 'move': (1.3, .4, -.4), 'grow': 1.09}
    # The mouth after a photograph from the side: nose and upper lip stand farther out, the chin comes forward under
    # them instead of falling back, and the line of the lips runs back nearly level.
    FRONT = [(0, 272, 0, 0, 0), (33, 272, 0, 0, 0), (30, 250, 0, 0, 0), (12, 280, 0, 0, 0), (26, 238, 0, 0, 0),
             (0, 260, 0, 0, .6), (0, 254, 0, 0, 1.0), (0, 250, 0, -.3, 1.9), (0, 246, 0, -.9, 3.2), (0, 243.4, 0, -.8, 3.2), (5.5, 245.5, 0, -.8, 2.7),
             (0, 237, 0, -.2, 3.0), (7, 238.5, 0, -.2, 2.6), (12, 239, 0, 0, 1.7), (17, 236, 0, .2, .7), (0, 234, 0, 0, 2.5), (6, 232.6, 0, .3, 2.4), (10, 230.6, 0, 1.0, 1.8), (13.6, 227.6, 0, 2.2, .8),
             (20, 230, 0, .8, 0), (0, 229.5, 0, -.2, 2.9), (0, 226.5, 0, -.5, 3.0), (6, 227.5, 0, -.3, 2.5)]
    SIDE, ABOVE = ([(*v[:2], 0, 0, 0) for v in k] for k in (SIDE, ABOVE))
    BELOW = [(0, 155, 0, -1.0, 1.9), (0, 150, 0, -1.3, 1.3), (0, 142, 0, -.8, .4), (12, 140, 0, 0, 0), (0, 130, 0, 0, 0), (0, 116, 0, 0, 0)]
    EARS = [(p, (0, 0, 0)) for p, _ in EARS]
# The bare nose, with its wings and nostrils: middle, times wider and taller, and how far off (mm) the skin still gives way.
NOSE = {'at': (0, 245.6, 162), 'grow': (1.30, 1.20, 1.0), 'reach': (5.5, 12.5)}


# ---- the coat ----
def save(pic, on, c):
    """Writes the picture; colours are carried past the edges of the islands."""
    size = pic.shape[0]
    out = np.zeros_like(pic)
    out[on] = srgb(c)
    known = on.copy()
    for _ in range(8):
        total, count = np.zeros_like(out), np.zeros((size, size), np.float32)
        for ax_, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, way, ax_)
            total += np.roll(out, way, ax_) * k[..., None]
            count += k
        fresh = ~known & (count > 0)
        out[fresh] = total[fresh] / count[fresh][:, None]
        known |= fresh
    a = np.ones((size, size, 4), np.float32)
    a[..., :3] = out
    im = bpy.data.images.new('coat', size, size)
    im.pixels.foreach_set(a.ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format, s.quality, s.color_mode = 'WEBP', 92, 'RGB'
    bpy.context.scene.view_settings.view_transform = 'Standard'
    im.save_render(os.path.join(NEW, 'lucy-mixed-head-coat.webp'))


def coat(f, tri_uv, new, normal):
    """Her own patches on the new face; within the ginger, finer marks after the photographs."""
    im = bpy.data.images.load(os.path.abspath(os.path.join(OLD, 'lucy-mixed-head-coat.webp')))
    size = im.size[0]
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    pic = a.reshape(size, size, 4)[..., :3].copy()
    t = f.tri
    at = calico.picture(tri_uv, new[t].astype(np.float32), normal[t].astype(np.float32), f.old[t].astype(np.float32), size)
    on = at['on']
    bare = calico.picture(tri_uv, new[t].astype(np.float32), normal[t].astype(np.float32), np.repeat(f.a['coat'][t][..., 2:] / np.float32(255), 3, 2), size)['lie'][on][:, 0]
    lin = linear(pic).astype(np.float32)
    lum = (lin @ V(.30, .55, .15))[..., None]
    p, n, q = at['p'][on] - V(MID, 0, 0), unit(at['n'][on]), at['lie'][on] - V(MID, 0, 0)      # q: where this bit of skin was on the old face
    c = lin[on]
    fine, near, broad = lum[on][:, 0], blur(lum, on, 4)[on][:, 0], blur(lum, on, 60)[on][:, 0]
    fine = (fine / np.maximum(blur(lum, on, 3)[on][:, 0], .004)).clip(.5, 1.7)
    red = c[:, 0] / np.maximum(c[:, 2], 1e-3)
    e = np.array(f.facts['eyes']['L']['at'], np.float32) - V(MID, 0, 0)
    r = f.facts['eyes']['L']['r']
    x, y = (np.abs(p[:, 0]) - e[0]) / r, (p[:, 1] - e[1]) / r                  # from the middle of the eye, in its radii; x outwards
    away = np.sqrt((((np.abs(p[:, 0]) - e[0]) ** 2 + (p[:, 1] - e[1]) ** 2 + (p[:, 2] - e[2]) ** 2))) / r
    head = smoothstep(.088, .108, (q - ROOT) @ ALONG)
    ear = calico.smoothstep(.0305, .0365, q[:, 1] - .2595) * smoothstep(.024, .029, np.abs(q[:, 0]))
    ginger = smoothstep(2.6, 4.6, red) * smoothstep(.035, .075, near)
    work = head * ginger * (1 - ear) * smoothstep(1.02, 1.12, away)
    # Her ginger as one even colour with the single hairs in it: the heavy strokes of the old cheeks go.
    middle = np.median(c[(work > .9)], 0)
    pale, deep = middle * V(1.42, 1.85, 2.6), middle * V(.50, .36, .30)
    even = (near / np.median(near[work > .9])).clip(.4, 1.6) ** .12
    g = middle * 1.10 * (even * fine ** .8)[:, None]
    ticks = noise(np.c_[p[:, 0] * 1.0, p[:, 1] * .30, p[:, 2] * .5], .0011, 61)
    g = g * (1 + .16 * ticks)[:, None]
    wave = noise(p, .009, 62) * .5 + noise(p, .004, 63) * .3
    # Marks: each a thin line that swells, breaks and frays.
    mark = np.zeros(len(p), np.float32)
    def stroke(u, v, line, half, ends, soft=.45, strength=1.):
        nonlocal mark
        us, vs = zip(*line)
        d = np.abs(v + .16 * wave - np.interp(u, us, vs)) / (half * (1 + .55 * wave))
        k = smoothstep(1 + soft, 1 - soft, d) * smoothstep(ends[0], ends[0] + .35, u) * smoothstep(ends[1], ends[1] - .5, u)
        mark = np.maximum(mark, strength * k * (.80 + .35 * wave).clip(.35, 1))
    front = smoothstep(.104, .114, p[:, 2])
    ax = np.abs(p[:, 0]) / r
    # The M over the eyes: upright lines from the brows to the crown, closer together at the top.
    for foot, crown, half, low, high, s in ((.62, .42, .085, 1.35, 3.9, .75), (1.12, .86, .10, 1.28, 4.0, 1), (1.66, 1.30, .10, 1.36, 3.9, .95), (2.24, 1.78, .09, 1.40, 3.5, .8)):
        stroke(y, ax, [(1.2, foot), (4.0, crown)], half * 1.15, (low - .1, high), strength=s)
    # From the outer corner of the eye back over the cheek, and a second line below it.
    back = x + .55 * (e[2] - p[:, 2]).clip(0) / r
    stroke(back, y, [(.9, .16), (1.6, .10), (2.6, -.30), (4.2, -.75), (6, -.8)], .13, (.95, 5.2))
    stroke(back, y, [(.6, -1.55), (1.6, -1.45), (3.0, -1.95), (4.6, -2.2)], .10, (.9, 4.6), strength=.7)
    stroke(back, y, [(1.2, 1.05), (2.4, .85), (4.0, .55)], .09, (1.3, 4.2), strength=.55)
    # The old marks stay a little on the sides and the nape, where the photographs are striped, too.
    mark = np.maximum(mark, .42 * smoothstep(.115, .095, p[:, 2]) * smoothstep(1.0, .55, near / np.maximum(broad, .01)))
    # Pale hair round the eyes: over the inner corner, under the eye, and thinning out down the cheek to the muzzle.
    light = .95 * np.exp(-(((x + .55) / .75) ** 2 + ((y - 1.28) / .34) ** 2)) + .85 * np.exp(-(((x - .1) / 1.1) ** 2 + ((y + 1.30) / .42) ** 2)) + .55 * smoothstep(-1.3, -2.9, y) * front
    light = (light * front * (1 + .5 * wave)).clip(0, .85)
    g = lerp(g, pale * (fine ** .8)[:, None], light[:, None])
    g = lerp(g, deep * (fine ** .9)[:, None], (.90 * mark.clip(0, 1))[:, None])
    c = lerp(c, g.astype(np.float32), work[:, None])
    # White runs up over the jaw: ginger hanging down there made her jowls look heavy.
    frayed = .0016 * noise(p, .010, 65) + .0011 * noise(p * (1, .35, 1), .0016, 66)
    edge = np.interp(p[:, 2], [.070, .085, .100, .115, .130, .145], [.203, .219, .2265, .2315, .2380, .2430]) + frayed
    white = (head > .9) & (red < 1.25) & (near > .35)
    snow = np.quantile(c[white], .62, 0) * (fine ** .6)[:, None]
    jaw = smoothstep(.060, .072, (q - ROOT) @ ALONG) * (1 - ear) * smoothstep(1.25, 1.55, red) * smoothstep(.0008, -.0008, p[:, 1] - edge) * smoothstep(.02, .05, near)
    c = lerp(c, snow, jaw[:, None])
    # On her left the blaze broke up into crumbs beside the nose: one clean border.
    line = np.interp(y, [-2.0, -1.25, -.42, 0, .5], [.0165, .0124, .0074, .0060, .0050]) + .8 * frayed
    by = smoothstep(.0070, .0050, np.abs(p[:, 0] - line)) * smoothstep(-2.0, -1.7, y) * smoothstep(.45, .15, y) * smoothstep(1.10, 1.16, away) * smoothstep(.140, .146, p[:, 2]) * (bare < .05)
    c = lerp(c, lerp(snow, g, smoothstep(-.0006, .0006, p[:, 0] - line)[:, None]), by[:, None])
    if not ALL:
        c = lin[on]
    # The rim of the lids, drawn out at both corners as if with a pencil.
    rim = smoothstep(1.14, 1.04, away) * smoothstep(-.6, .1, p[:, 2] - e[2] + .004)
    corner = np.maximum(np.exp(-(((x + 1.02) / .17) ** 2 + ((y + .22 - .5 * (x + 1.02)) / .10) ** 2)), np.exp(-(((x - 1.04) / .24) ** 2 + ((y - .20) / .09) ** 2)))
    c = lerp(c, V(.013, .008, .006), (np.maximum(.95 * rim, .85 * corner * smoothstep(.75, .95, away)) * head)[:, None])
    if not ALL:
        return save(pic, on, c)
    # Nose: brick red, darker at its edge, as on both photographs.
    tip = smoothstep(.150, .156, q[:, 2])
    leather, inner = smoothstep(.08, .40, bare) * tip * smoothstep(1.3, 1.6, away), smoothstep(.55, .95, bare)
    dark = smoothstep(.045, .02, lum[on][:, 0])                                # the nostrils stay
    brick = V(.36, .125, .085) * (.9 + .1 * noise(p, .0011, 51))[:, None]
    c = lerp(c, lerp(brick * V(.36, .30, .32), brick, inner[:, None]), (.92 * leather * (1 - dark))[:, None])
    # The split of the lip and the mouth: one thin line, level, its ends turned up a little.
    lip = np.interp(np.abs(q[:, 0]), [0, .003, .006, .010, .0138, .017], [.2331, .2326, .2314, .2296, .2272, .2256])
    mouth = smoothstep(.0008, .0002, np.abs(q[:, 1] - lip)) * smoothstep(.0165, .0125, np.abs(q[:, 0]))
    split = smoothstep(.0007, .0002, np.abs(q[:, 0])) * smoothstep(.2425, .2415, q[:, 1]) * smoothstep(.2326, .2332, q[:, 1])
    c = lerp(c, V(.060, .032, .026), (.80 * np.maximum(mouth, split) * tip.clip(0, 1) + .70 * mouth * smoothstep(.142, .150, q[:, 2]) * (1 - tip)).clip(0, .85)[:, None])
    save(pic, on, c)


def main():
    f = Face()
    go = f.shape()
    a, own = f.a, f.own
    P = go(f.old[f.first])
    moved = np.linalg.norm(P - f.old[f.first], axis=1)
    n = f.normals(P)
    w = smoothstep(.0002, .0010, moved)[own][:, None]
    normal = unit(lerp(a['normal'], n[own], w))
    # The hair lies as before on the skin that carries it.
    lie = go(f.old + a['comb'] * .0005) - go(f.old)
    lie = unit(lie - (lie * normal).sum(1, keepdims=True) * normal)
    comb = unit(lerp(a['comb'], lie, w))
    a['position'], a['normal'], a['comb'] = P[own], normal, comb
    # What the sky reaches has changed with the shape: under chin and brows, in the ears.
    reach = lambda q: (q - ROOT) @ ALONG
    body, legs = f.body['position'], f.body['index'].reshape(-1, 3).astype(int)
    legs = legs[reach(body)[legs].mean(1) < CUT - .004]
    dark = build.shade(P, n, np.vstack([body, P]), np.vstack([legs, f.net + len(body)]))[own]
    open_ = a['coat'][:, 1] / 255
    a['coat'][:, 1] = (lerp(open_, dark, smoothstep(FREE - .020, FREE, reach(a['position'])) if ALL else w[:, 0]) * 255).round()
    for side, s in (('L', 1), ('R', -1)):
        _, r, at, _ = f.eye(s)
        f.facts['eyes'][side] = {'at': at.round(6).tolist(), 'r': round(r * EYE['grow'], 6)}
        k = np.array(f.facts['whiskers'][side])
        q = go(k[:, :3])
        f.facts['whiskers'][side] = np.c_[q, unit(go(k[:, :3] + k[:, 3:] * .0005) - q)].round(5).tolist()
    # Long hair grows from the inner edge of each ear out over its opening.
    q, inside = a['position'], a['coat'][:, 2] / 255
    for side, s in (('L', 1), ('R', -1)) if ALL else ():
        x = (q[:, 0] - MID) * s
        i = np.flatnonzero((x > .020) & (q[:, 1] > .283) & (q[:, 1] < .311) & (inside > .10) & (normal[:, 2] > -.2))
        near = [x[i][np.abs(q[i, 1] - h) < .003] for h in np.linspace(.285, .309, 9)]
        line = np.array([[h, lerp(k.min(), k.max(), .30)] for h, k in zip(np.linspace(.285, .309, 9), near) if len(k)])
        i = i[x[i] < np.interp(q[i, 1], *line.T)]
        pick = [i[q[i, 1].argmin()]]
        while len(pick) < min(34, len(i)):                                    # well spread along the edge
            pick.append(i[np.min([np.linalg.norm(q[i] - q[j], axis=1) for j in pick], 0).argmax()])
        f.facts['tufts'][side] = np.c_[q[pick], np.tile(unit(np.array([s * .92, .05, .32])), (len(pick), 1))].round(5).tolist()
    os.makedirs(NEW, exist_ok=True)
    build.write(os.path.join(NEW, 'lucy-mixed-head.bin'), f.facts, a)
    for name in ('body.bin', 'body-coat.webp'):
        shutil.copy(os.path.join(OLD, 'lucy-mixed-' + name), os.path.join(NEW, 'lucy-mixed-' + name))
    uv = a['uv'] * (1, -1) + (0, 1)
    coat(f, uv[f.tri], P[own], normal)
    print('>> written; the farthest point moved', (moved.max() * 1000).round(1), 'mm; ear root now at', go(np.array([[.0345, .278, .104]])).round(4))


if __name__ == '__main__':
    main()
