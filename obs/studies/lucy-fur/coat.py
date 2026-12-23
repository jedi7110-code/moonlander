"""Fur: how long it is, which way it lies and what colour it is.

p is a point of her skin, c the same point on the untouched sculpt (fit_cat's
rest pose). The body is painted by p, the face by c, so that lids, nose and lips
keep their marks whatever the fitting does. Both in sculpt units.
"""
import numpy as np
from detail import fbm, noise
from sculpt import V, lerp, smoothstep
import fit_cat as cat

rgb = lambda *c: np.array(c, np.float32)
WHITE, GINGER, BLACK = rgb(.66, .635, .585), rgb(.42, .152, .038), rgb(.0125, .0125, .0135)
PINK, LEATHER = rgb(.66, .40, .33), rgb(.36, .135, .115)
PAD = rgb(.47, .225, .205)
J = cat.JOINTS


def along(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1), t


def places(p, n, c):
    """Soft masks for the parts of the body that need their own treatment."""
    y, z = p[:, 1], p[:, 2]
    cx, cy, cz = c.T
    ax = np.abs(cx)
    m = {'head': smoothstep(.52, .80, cat.nape(c)), 'tail': smoothstep(-.50, -.66, z) * smoothstep(1.35, 1.5, y)}
    m['ear'] = smoothstep(2.66, 2.76, cy + 1.1 * (ax - .30)) * smoothstep(1.70, 1.80, cz) * smoothstep(.13, .19, ax)
    m['earIn'] = np.zeros(len(p), np.float32)
    for s in (-1, 1):
        f = V(s * .55, .05, .83)
        m['earIn'] = np.maximum(m['earIn'], (cx * s > 0) * m['ear'] * smoothstep(-.05, .40, n @ (f / np.linalg.norm(f))) * smoothstep(2.62, 2.72, cy))
    # Nose leather: a rounded wedge, its foot running into the split of the lip.
    half = np.interp(cy, [2.308, 2.322, 2.336, 2.350, 2.356], [.007, .027, .056, .046, .034])
    m['nose'] = smoothstep(-.004, .006, half - ax) * smoothstep(2.358, 2.350, cy) * smoothstep(2.306, 2.314, cy) * smoothstep(2.48, 2.50, cz)
    split = smoothstep(.0065, .0015, ax) * smoothstep(2.238, 2.246, cy) * smoothstep(2.322, 2.312, cy) * smoothstep(2.46, 2.48, cz)
    ends = np.array(cat.MOUTH, np.float32)
    q = np.stack([ax, cy, 0 * cz], 1)
    d = np.min([along(q, u, v)[0] for u, v in zip(ends[:-1], ends[1:])], 0)
    m['lip'] = np.maximum(.7 * split, smoothstep(.012, .003, d) * smoothstep(2.28, 2.36, cz) * smoothstep(.150, .110, ax))
    m['rim'], m['eye'] = np.zeros(len(p), np.float32), np.zeros(len(p), np.float32)
    for s in (-1, 1):
        d = np.linalg.norm(c - cat.REST_EYE * V(s, 1, 1), axis=1) - cat.REST_EYE_R
        front = cz > 2.33
        m['rim'] = np.maximum(m['rim'], front * smoothstep(.020, .007, d))
        m['eye'] = np.maximum(m['eye'], front * smoothstep(.075, .012, d))
    # The dark of the lids runs from the inner corner down beside the nose.
    tear, _ = along(np.stack([ax, cy, 0 * cz], 1), V(.088, 2.463, 0), V(.072, 2.437, 0))
    m['tear'] = smoothstep(.014, .002, tear) * smoothstep(2.32, 2.38, cz)
    # Pads under the feet.
    # One broad pad with a notched back, four toes in an arch before it.
    px, pz = np.abs(p[:, 0]) - .28, np.where(z > .7, z - 1.485, z + .105)
    spot = lambda a, b, ra, rb: np.hypot((px - a) / ra, (pz - b) / rb)
    pads = np.minimum(np.maximum(spot(0, 0, .066, .056), 1.75 - spot(0, -.085, .034, .034)), spot(0, .012, .046, .040))
    for a, b in ((-.074, .052), (-.027, .094), (.027, .094), (.074, .052)):
        pads = np.minimum(pads, spot(a, b, .0215, .031))
    m['pad'] = smoothstep(1.08, .86, pads) * smoothstep(-.30, -.60, n[:, 1]) * smoothstep(.10, .07, y)
    m['paw'] = smoothstep(.34, .20, y)
    m['tip'] = smoothstep(-2.42, -2.58, z)
    return m


def length(p, n, c, m):
    """Loft of the coat in sculpt units (one unit is 18 cm on board)."""
    x, y, z = p.T
    out = np.full(len(p), .050, np.float32)
    out += .018 * smoothstep(-.35, -.8, n[:, 1]) * smoothstep(.8, 1.0, y)            # belly
    out = lerp(out, .022, smoothstep(1.0, .5, y))                                 # legs
    out = lerp(out, .046, m['tail'])
    out = lerp(out, .034, m['tip'])
    head = .030 + .034 * smoothstep(2.36, 2.10, c[:, 2]) * smoothstep(2.60, 2.35, c[:, 1])      # cheeks
    head = lerp(head, .008, smoothstep(2.32, 2.48, c[:, 2]) * smoothstep(-.80, -.45, n[:, 1]))          # short on the face, not under the chin
    out = lerp(out, head, m['head'])
    out = lerp(out, .007, m['eye'])
    out = lerp(out, .011, m['ear'])
    out = lerp(out, .009, m['earIn'])
    out = lerp(out, .013, m['paw'])
    for k in ('nose', 'lip', 'rim', 'pad', 'tear'):
        out = out * (1 - np.minimum(1.5 * m[k], 1))
    return out


def comb(p, n, m, names, w):
    """Lie of the coat: nose to tail along the body, down every leg."""
    flow = np.tile(V(0, -.22, -1), (len(p), 1))
    k = {n_: i for i, n_ in enumerate(names)}
    for s in 'LR':
        for bones, d in ((('leg1_', 'leg2_'), V(0, -1, -.55)), (('leg3_', 'feet_'), V(0, -1, .25)), (('paw1_',), V(0, -.8, -.6)), (('paw2_',), V(0, -1, -.12)), (('paw3_',), V(0, -.7, .7))):
            g = sum(w[:, k[b + s]] for b in bones)
            flow += (g * 1.5)[:, None] * d
    away = p - (m['muzzle'] + V(0, .02, .08))
    away /= np.linalg.norm(away, axis=1, keepdims=True)
    away += V(0, -.10, 0)
    flow = lerp(flow, away, m['head'][:, None])
    up = np.zeros_like(p)
    for s in (-1, 1):
        up += (p[:, :1] * s > 0) * V(s * .3, 1, 0)
    flow = lerp(flow, up, m['ear'][:, None])
    flow = lerp(flow, np.tile(V(0, 0, -1), (len(p), 1)), m['tail'][:, None])
    flow -= (flow * n).sum(1, keepdims=True) * n
    return (flow / np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-6)).astype(np.float32)


def lean(m):
    """How far the hairs lie over. At the end of the tail they stand, or they would draw it out to a point."""
    return (1 - .30 * m['tail'] - .62 * m['tip'] - .25 * m['paw']).clip(.05, 1).astype(np.float32)


def streak(p, lie, scale, seed, reach=.05, steps=9):
    """Noise dragged along the hair, so it reads as locks and not as spots."""
    return sum(noise(p + lie * (reach * (t - .5)), scale, seed) for t in np.linspace(0, 1, steps)) / steps * 1.9


def paint(p, n, lie, c):
    x, y, z = p.T
    m = places(p, n, c)
    lock, fine = streak(p, lie, .034, 3, .13), streak(p, lie, .010, 5, .06)
    # Hair crosses a colour border in locks, not along a clean line.
    q = p + lie * (.075 * lock + .035 * fine)[:, None]
    wander = .11 * noise(p, .42, 11) + .05 * noise(p, .17, 12)

    def patch(c, r, soft=.045):
        d = np.sqrt((((q - V(*c)) / V(*r)) ** 2).sum(1)) + wander
        return smoothstep(1 + soft, 1 - soft, d)
    ginger = np.maximum(patch((.45, 1.58, .80), (.62, .60, .70)), patch((-.46, 1.60, -.18), (.60, .62, .62)))
    black = np.maximum(patch((.40, 1.86, -.32), (.56, .60, .60)), patch((-.42, 1.72, 1.12), (.54, .52, .66)))
    tail = smoothstep(-.46, -.56, q[:, 2])
    ginger = np.maximum(ginger, tail)
    black = np.maximum(black * (1 - tail), smoothstep(-1.75, -1.9, q[:, 2] + .15 * wander))
    # The mask: ginger with a black ear on her right, a white blaze and muzzle. The
    # pattern was drawn on a face with a shorter nose: by and bx measure on that one.
    drift = (.075 * lock + .035 * fine)[:, None] * lie
    qx, qy, qz = (c + drift).T
    old = lambda h: 1.878 + (h - cat.REST_EYE[1]) * np.where(h < cat.REST_EYE[1], .73, 1)
    ox, oy = .9 * c[:, 0], old(c[:, 1])
    bx, by = lerp(ox, .9 * qx, .3), lerp(oy, old(qy), .3)              # hair parts round the eyes: follow it less, or the blaze forks
    blaze = smoothstep(.062, .044, np.abs(bx + .012 * np.sin(by * 9)) - .060 * smoothstep(1.93, 1.79, by) + .022 * smoothstep(1.93, 2.12, by) + .09 * wander + .010 * lock)
    muzzle = smoothstep(1.826, 1.782, by + .03 * np.maximum(0, np.abs(bx) - .12) + .10 * (2.49 - c[:, 2]).clip(0, .5) + .085 * smoothstep(2.36, 2.16, c[:, 2]) * smoothstep(1.80, 2.02, c[:, 2]) + .30 * wander + .012 * lock)
    mask = np.maximum(blaze, muzzle) * (1 - m['ear'])
    dark = smoothstep(-.085, -.135, .9 * qx + .10 * wander) * smoothstep(2.00, 2.09, old(qy) - .35 * (np.abs(.9 * qx) - .2) + .25 * wander + .04 * lock)
    face_g, face_k = (1 - mask), dark * (1 - mask)
    # A white collar and bib behind the mask.
    face = smoothstep(.56, .68, cat.nape(c + .8 * drift) + .10 * wander)
    ginger, black = lerp(ginger, face_g, face), lerp(black, face_k, face)
    # Ginger hair always carries a ghost of tabby.
    stripe = np.sin(z * 15 + 2.2 * noise(p, .5, 21) + 1.3 * np.abs(x)) * smoothstep(1.1, 1.5, y)
    stripe = lerp(stripe, np.sin(np.abs(ox) * 46 + 2 * (oy - 2)) * smoothstep(1.98, 2.06, oy), m['head'])
    stripe = lerp(stripe, np.sin(z * 24), tail)
    orange = GINGER * (1 + .16 * fine + .12 * lock)[:, None]
    orange = lerp(orange, GINGER * rgb(.62, .50, .40), (.50 * smoothstep(.15, .85, stripe + .35 * lock))[:, None])
    orange = lerp(orange, GINGER * rgb(1.35, 1.75, 2.4), (.45 * smoothstep(1.35, 1.0, y) * (1 - m['head']))[:, None])
    # Paler round the eyes, and the line every tabby wears from the outer corner across the cheek.
    orange = lerp(orange, GINGER * rgb(1.45, 1.95, 2.7), (.50 * m['eye'] * m['head'])[:, None])
    side = np.stack([0 * z, c[:, 1], c[:, 2]], 1)
    lines = np.min([along(side, V(0, 2.470, 2.30), V(0, 2.395, 2.06))[0], along(side, V(0, 2.385, 2.28), V(0, 2.300, 2.08))[0] + .004], 0) + .016 * lock
    orange = lerp(orange, GINGER * rgb(.55, .42, .32), (.60 * smoothstep(.030, .010, lines) * smoothstep(.17, .22, np.abs(c[:, 0])) * m['head'])[:, None])
    white = WHITE * (1 + .10 * fine + .10 * lock - .05)[:, None]
    coal = BLACK * (1 + .55 * fine + .35 * lock)[:, None]
    rest, c = c, lerp(lerp(white, orange, ginger[:, None]), coal, black[:, None])
    # Rows of dots where the whiskers grow.
    dots = np.min([np.hypot(np.abs(rest[:, 0]) - (.082 + .024 * k), rest[:, 1] - (2.300 - .024 * j - .004 * k)) for j in range(3) for k in range(4)], 0)
    c = c * (1 - .38 * smoothstep(.0075, .003, dots) * smoothstep(2.36, 2.42, rest[:, 2]))[:, None]
    # Bare skin.
    inside = 1.45 * lerp(PINK, PINK * .85, smoothstep(2.86, 2.62, rest[:, 1])[:, None])
    c = lerp(c, inside * (1 + .1 * lock)[:, None], ((.80 - .45 * black) * m['earIn'])[:, None])
    c = lerp(c, LEATHER * (1 + .14 * fbm(p, .012, 2, 8))[:, None], m['nose'][:, None])
    nostril = np.hypot((np.abs(rest[:, 0]) - .031) * .8, (rest[:, 1] - 2.336) * 1.5) + (rest[:, 2] < 2.49)
    c = lerp(c, rgb(.05, .018, .016), smoothstep(.016, .007, nostril)[:, None])
    c = lerp(c, rgb(.095, .045, .038), (.80 * m['lip'] * (1 - m['nose']))[:, None])
    c = lerp(c, rgb(.040, .020, .015), np.maximum(m['rim'], .55 * m['tear'])[:, None])
    c = lerp(c, PAD, m['pad'][:, None])
    return np.clip(c, 0, 1).astype(np.float32)
