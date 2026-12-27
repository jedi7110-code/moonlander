"""Lucy's fore paws after two photographs of cats' paws: one round bun, not a bunch of fingers.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/lucy-ginger/paws.py

What the photographs show: the paw swells out right under the wrist, a quarter wider than the leg over it and not quite
two thirds as high as it is wide. Its back is one smooth dome. The toes are only told by three thin partings of the hair
low down in front, the middle one the longest; the two middle toes are broad, the outer ones narrow and set back.

Run after face.py, which lays the old body into ../lucy/local/mixed. Always starts from the old body in ../lucy/local/third.
Points move, none are added. Only the fore paws below the wrist stir: legs, hind paws and joints stay. Axes as in face.py.
The places where a paw touches the floor are told to the ship by hand: SOLE in lucy-ginger-motion.js, STAIR.toe in lucy-ginger-stairs.js.
"""
import os
import sys
import numpy as np
import bpy
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build
import calico
from calico import lerp, linear, smoothstep, srgb, unit
from face import OLD, NEW, read

# In metres, seen from the paw's joint; heights from the floor of the model.
SHORT = {'root': -.0045, 'long': .78}                                         # first the old paw is drawn back, so that its points lie where they are wanted
BUN = {'middle': (0, .0092, .0050), 'wide': .0146, 'front': .0172, 'back': .0112, 'up': .0142, 'down': .0088, 'round': 2.35}
# The partings: where across the paw (in half widths), how high they reach (share of the height), how deep, how wide.
PARTS = [(0, .90, .0014, .0020), (-.58, .60, .0012, .0018), (.58, .60, .0012, .0018)]
LOFT = .0036                                                                  # length of the hair on the back of the paw


def radius(way):
    """How far the bun reaches from its middle in each direction."""
    z = np.where(way[:, 2] > 0, BUN['front'], BUN['back'])
    y = np.where(way[:, 1] > 0, BUN['up'], BUN['down'])
    k = BUN['round']
    return ((np.abs(way[:, 0]) / BUN['wide']) ** k + (np.abs(way[:, 1]) / y) ** k + (np.abs(way[:, 2]) / z) ** k) ** (-1 / k)


def parting(d, y):
    """0..1 in each of the three partings, and how deep they are there. d: from the joint."""
    c = np.array(BUN['middle'])
    out, deep = np.zeros(len(d)), np.zeros(len(d))
    ahead = smoothstep(.004, .010, d[:, 2])
    for at, high, depth, wide in PARTS:
        fan = at * BUN['wide'] * (.82 + .18 * smoothstep(.022, .004, y))
        k = smoothstep(wide, .1 * wide, np.abs(d[:, 0] - fan)) * ahead * smoothstep(high * 1.15, high * .60, y / (c[1] + BUN['up']))
        out, deep = np.maximum(out, k), np.maximum(deep, k * depth)
    return out, deep


def bun(q, n, d, net, hold):
    """q: welded points, n: their old normals, d: from the joint of their own paw, hold: which may move."""
    c = np.array(BUN['middle'])
    y = q[:, 1]
    e = np.vstack([net[:, [0, 1]], net[:, [1, 2]], net[:, [2, 0]]])
    many = np.maximum(np.bincount(e[:, 0], minlength=len(q)), 1)[:, None]
    p = np.c_[d[:, 0], y, d[:, 2]]
    z = np.maximum(p[:, 2] - SHORT['root'], 0)
    p[:, 2] += hold * smoothstep(.030, .014, y) * z * (SHORT['long'] - 1)
    start = p.copy()
    sole = smoothstep(-.45, -.80, n[:, 1]) * smoothstep(.0065, .0045, y)      # the pads stay flat on the floor
    for turn in range(14):
        v = p - c
        r = np.linalg.norm(v, axis=1)
        want = radius(v / np.maximum(r, 1e-9)[:, None])
        soft = .0012                                                          # leg and bun flow into each other
        over = np.maximum(want - r, 0) ** 2 / (np.maximum(want - r, 0) + soft)
        out = lerp(r + over, want, smoothstep(.0045, .0085, v[:, 2] + c[2]) * smoothstep(.031, .024, p[:, 1]))
        near = c + v * (out / np.maximum(r, 1e-9))[:, None]
        w = hold * (1 - sole) * smoothstep(.031, .022, start[:, 1]) * smoothstep(-.013, -.003, start[:, 2])      # the heel keeps its own round
        p = lerp(p, near, w[:, None])
        if turn < 11:                                                         # the old toes are ironed out: points spread evenly over the bun
            mean = np.stack([np.bincount(e[:, 0], p[e[:, 1], j], len(p)) for j in range(3)], 1) / many
            p = p + (mean - p) * (.6 * w * smoothstep(.029, .020, p[:, 1]) * smoothstep(-.013, -.007, p[:, 2]))[:, None]
    _, deep = parting(p, p[:, 1])
    v = unit(p - c)
    p = p - v * (deep * hold * (1 - .6 * sole))[:, None]
    p[:, 1] = np.maximum(p[:, 1], lerp(p[:, 1], y.min(), hold))               # never through the floor
    return p - np.c_[d[:, 0], y, d[:, 2]]


def coat(tri_uv, old, new, joints):
    """The dark of the old clefts goes, thin partings come."""
    im = bpy.data.images.load(os.path.abspath(os.path.join(OLD, 'lucy-mixed-body-coat.webp')))
    size = im.size[0]
    a = np.empty(size * size * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)
    pic = a[..., :3].copy()
    use = np.min([np.abs(old[..., 0] - j[0]).max(1) + 10 * np.maximum(old[..., 1].max(1) - .034, 0) + 10 * np.maximum(np.abs(old[..., 2] - j[2]).max(1) - .036, 0) for j in joints], 0) < .022
    at = calico.picture(tri_uv[use], old[use].astype(np.float32), new[use].astype(np.float32), new[use].astype(np.float32), size)
    on = at['on']
    p, q, c = at['p'][on], at['n'][on], linear(pic[on]).astype(np.float32)
    feet = calico.toes(old.reshape(-1, 3), np.zeros((old.shape[0] * 3, 3)))[1]
    was = calico.groove(p, [f for f in feet if f[2] > 0])
    c = c / (1 - .50 * was)[:, None]
    # What is left of the old lines goes with the detail: on the paw the hair is one even white.
    paw = smoothstep(.027, .020, q[:, 1]) * smoothstep(.0035, .0065, q[:, 1])
    pale = c.min(1) > .25
    even = np.median(c[pale & (paw > .5)], 0)
    grain = (1 + .10 * calico.noise(q, .0016, 61) + .05 * calico.noise(q, .006, 62))[:, None]
    c = lerp(c, even * grain, (.85 * paw)[:, None])
    for j in joints:
        d = q - np.array([j[0], 0, j[2]])
        k = parting(d, q[:, 1])[0] ** 1.5 * (np.abs(d[:, 0]) < .02) * smoothstep(.0015, .004, q[:, 1])
        c = c * (1 - .62 * k)[:, None]
    a[on, :3] = srgb(c)
    out = bpy.data.images.new('coat', size, size)
    out.pixels.foreach_set(a.ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format, s.quality, s.color_mode = 'WEBP', 92, 'RGB'
    bpy.context.scene.view_settings.view_transform = 'Standard'
    out.save_render(os.path.join(NEW, 'lucy-mixed-body-coat.webp'))


def main():
    facts, a = read(os.path.join(OLD, 'lucy-mixed-body.bin'))
    joints = [np.array(b[2:]) for b in facts['bones'] if b[0].startswith('paw3_')]
    old = a['position'].astype(float)
    _, first, own = np.unique(np.round(old * 1e6).astype(int), axis=0, return_index=True, return_inverse=True)
    own = own.ravel()
    tri = a['index'].reshape(-1, 3).astype(int)
    net, P0 = own[tri], old[first]

    def normals(p):
        c = np.cross(p[net[:, 1]] - p[net[:, 0]], p[net[:, 2]] - p[net[:, 0]])
        return unit(np.stack([sum(np.bincount(net[:, i], c[:, k], len(p)) for i in range(3)) for k in range(3)], 1))
    n0, P = normals(P0), P0.copy()
    for j in joints:
        d = P0 - j
        hold = smoothstep(.024, .019, np.abs(d[:, 0])) * smoothstep(-.030, -.024, d[:, 2]) * smoothstep(.045, .038, d[:, 2]) * smoothstep(.036, .030, P0[:, 1])
        P = P + bun(P0, n0, d, net, hold)
    moved = np.linalg.norm(P - P0, axis=1)
    n = normals(P)
    w = smoothstep(.0001, .0008, moved)[own][:, None]
    normal = unit(lerp(a['normal'], n[own], w))
    # The hair on the paw lies forward and down over it.
    lie = a['comb'] - (a['comb'] * normal).sum(1, keepdims=True) * normal
    fall = np.array([0, -.55, .85]) - (normal @ np.array([0, -.55, .85]))[:, None] * normal
    ahead = smoothstep(-.004, .004, np.max([np.where(np.abs(P[:, 0] - j[0]) < .024, P[:, 2] - j[2], -1) for j in joints], 0))[own][:, None]
    a['comb'] = unit(lerp(a['comb'], unit(lie + .8 * fall), w * ahead))      # not at the heel: there it would hang below the floor
    a['position'], a['normal'] = P[own], normal
    # What the sky reaches, and how long the hair is, where the clefts were.
    near = np.flatnonzero(moved > .0001)
    some = np.isin(net, near).any(1) | (P[net][:, :, 1].min(1) < .08)
    dark = np.ones(len(P))
    dark[near] = build.shade(P[near], n[near], P, net[some])
    a['coat'][:, 1] = (lerp(a['coat'][:, 1] / 255, dark[own], w[:, 0]) * 255).round()
    y, up = P[own][:, 1], normal[:, 1]
    grown = w[:, 0] * ahead[:, 0] * smoothstep(.003, .008, y) * smoothstep(-.75, -.30, up) * (a['coat'][:, 2] < 60)
    long_ = a['coat'][:, 0] / 255 * facts['loft']
    # In the partings the hair is short, or it would close over them.
    cleft = np.max([parting(P - j, P[:, 1])[0] * (np.abs(P[:, 0] - j[0]) < .02) * (np.abs(P[:, 2] - j[2]) < .03) for j in joints], 0)[own] * w[:, 0]
    a['coat'][:, 0] = (lerp(long_, np.maximum(long_, LOFT), grown) * (1 - .70 * cleft) / facts['loft'] * 255).round().clip(0, 255)
    build.write(os.path.join(NEW, 'lucy-mixed-body.bin'), facts, a)
    uv = a['uv'] * (1, -1) + (0, 1)
    coat(uv[tri], old[tri], P[own][tri], joints)
    for j in joints:
        for name, q in (('before', P0), ('now', P)):
            k = q[(np.abs(q[:, 0] - j[0]) < .022) & (q[:, 1] < .024) & (np.abs(q[:, 2] - j[2]) < .036)] * 1000
            leg = q[(np.abs(q[:, 0] - j[0]) < .022) & (np.abs(q[:, 1] - .038) < .005) & (np.abs(q[:, 2] - j[2]) < .030)] * 1000
            print('>> fore paw', name, 'long', np.ptp(k[:, 2]).round(1), 'wide', np.ptp(k[:, 0]).round(1), 'leg', np.ptp(leg[:, 0]).round(1), 'lowest', k[:, 1].min().round(2), 'tips', (k[:, 2].max() - j[2] * 1000).round(1), 'mm ahead of the joint')
    print('>> points moved', int((moved > 1e-5).sum()), 'at most', (moved.max() * 1000).round(1), 'mm')


if __name__ == '__main__':
    main()
