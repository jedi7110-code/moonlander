"""Lucy's calico over the photographed coat of the ginger cat.

Ginger stays the photograph. White and black keep its light and shade, hair by
hair, and change only the colour. All places are given on the rest pose.
"""
import numpy as np

V = lambda *a: np.array(a, np.float32)
lerp = lambda a, b, t: a + (b - a) * t
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


_LATTICE = np.random.default_rng(7).random((64, 64, 64), np.float32)


def noise(p, scale, seed=0):
    """Value noise in -1..1; scale is the size of a feature in metres."""
    q = p / scale + 17.3 + seed * 5.77
    i = np.floor(q).astype(np.int32)
    f = (q - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    (x, y, z), (X, Y, Z) = (i & 63).T, ((i + 1) & 63).T
    u, v, w = f.T
    L = _LATTICE
    a = lerp(lerp(L[x, y, z], L[X, y, z], u), lerp(L[x, Y, z], L[X, Y, z], u), v)
    b = lerp(lerp(L[x, y, Z], L[X, y, Z], u), lerp(L[x, Y, Z], L[X, Y, Z], u), v)
    return lerp(a, b, w) * 2 - 1


def landmarks(rest, skin, eyes):
    q = rest[np.unique(skin)]
    mid = q[np.abs(q[:, 0]) < .004]
    e = np.array(eyes['L']['at'], np.float32)
    return {'eye': V(abs(e[0]), e[1], e[2]), 'r': eyes['L']['r'], 'nose': mid[mid[:, 2].argmax()], 'top': float(q[:, 1].max())}


HEAD = 1.13                                                                   # the ginger cat's head beside the domestic cat's
NOSE = V(-.0006, .2509, .1596)                                                # where the ginger cat's nose ends
# Tail tip, tail root, hip, shoulder, throat: along the domestic cat (trunks of one length) and along the ginger cat.
ALONG = ([-.279, -.0808, -.0455, .1667, .201], [-.436, -.185, -.137, .052, .092])


def heel(p, g):
    """Takes the knob off the domestic cat's hocks: the back of each hind leg becomes one even line."""
    out = np.zeros_like(p)
    for s, n in ((-1, 'R'), (1, 'L')):
        i = np.flatnonzero((p[:, 0] * s > 0) & (g['leg2_' + n] + g['leg3_' + n] + g['feet_' + n] > .5) & (p[:, 1] > .018) & (p[:, 1] < .128))
        y, z = p[i, 1], p[i, 2]
        at = np.linspace(.020, .126, 40)
        near = [np.abs(y - a) < .004 for a in at]
        have = np.array([k.any() for k in near])
        edge = np.interp(at, at[have], [z[k].min() for k in near if k.any()])
        even = np.polyval(np.polyfit(at, edge, 3, w=1 - .85 * np.exp(-((at - at[edge[8:32].argmin() + 8]) / .012) ** 2)), at)
        move = np.maximum(np.interp(y, at, even - edge), 0) * smoothstep(.018, .032, y) * smoothstep(.128, .112, y)
        out[i, 2] += move * smoothstep(.022, .002, z - np.interp(y, at, edge))
    print('>> heels drawn in by up to', out[:, 2].max().round(4))
    return out.astype(np.float32)


def belly(p, g):
    """From elbow to groin her underside is one gentle bow, not a hollow behind the elbow."""
    legs = sum(g[b + n] for b in ('paw1_', 'paw2_', 'leg1_', 'leg2_') for n in 'LR').clip(0, 1)
    out = np.zeros_like(p)
    out[:, 1] = -.0085 * smoothstep(.022, -.026, p[:, 2]) * smoothstep(-.118, -.050, p[:, 2]) * smoothstep(.160, .112, p[:, 1]) * (1 - legs)
    return out


def onto(p, skin, eyes, g):
    """The place of every point of the domestic cat on the ginger cat, on which the pattern is drawn."""
    q = p[np.unique(skin)]
    mid = q[np.abs(q[:, 0]) < .003]
    nose = mid[mid[:, 2].argmax()]
    back = q[(np.abs(q[:, 0]) < .01) & (np.abs(q[:, 2] - .06) < .02), 1].max()
    trunk = (np.abs(q[:, 2] - .06) < .07) & (q[:, 1] > .10)
    wide = .060 / np.abs(q[trunk, 0]).max()
    place = lambda v: NOSE + (v - nose) * HEAD
    w = smoothstep(.25, .75, g['Bone.004'])[:, None]
    body = np.stack([p[:, 0] * wide, p[:, 1] * .207 / back, np.interp(p[:, 2], *ALONG)], 1)
    d = lerp(body, place(p), w).astype(np.float32)
    e = place(np.array(eyes['L']['at'], np.float32))
    land = {'eye': V(abs(e[0]), e[1], e[2]), 'r': eyes['L']['r'] * HEAD, 'nose': NOSE, 'paws': [], 'hollow': True}
    print('>> back', back.round(3), 'girth', wide.round(2), 'nose', nose)
    return d, land, lerp(1, 1 / HEAD, w[:, 0]), place


def refine(p, land):
    """Corrections against photographs: fuller cheeks, ears that end in a point, outer corners of the eyes above the inner ones."""
    ex, ey, ez = land['eye']
    out = np.zeros_like(p)
    x, y, z = p.T
    ax = np.abs(x)
    cheek = smoothstep(ey - .046, ey - .026, y) * smoothstep(ey + .026, ey + .002, y) * smoothstep(.050, .080, z) * smoothstep(ez + .016, ez - .002, z)
    out[:, 0] += np.sign(x) * .30 * (ax - ex - .006).clip(0) * cheek
    for s in (-1, 1):
        i = (x * s > 0) & (y > ey + .024) & (z > .03)
        tip = p[i][y[i].argmax()]
        t = smoothstep(ey + .030, tip[1], y) * (x * s > .008) * (z > .03)
        foot = V(tip[0] - s * .006, ey + .028, tip[2] + .004)
        axis = foot + (tip - foot) * ((y - foot[1]) / (tip[1] - foot[1]))[:, None]
        out += ((axis - p) * V(1, 0, 1) * (.34 * t ** 2.2)[:, None] + V(s * .0010, .0036, 0) * (t ** 2)[:, None])
        d = p - land['eye'] * V(s, 1, 1)
        turn = s * np.radians(8) * smoothstep(.023, .012, np.linalg.norm(d, axis=1)) * (d[:, 2] > -.004)
        c, k = np.cos(turn), np.sin(turn)
        out[:, 0] += d[:, 0] * (c - 1) - d[:, 1] * k
        out[:, 1] += d[:, 0] * k + d[:, 1] * (c - 1)
        # The upper lid rests a little lower, sliding over the ball.
        d = d + np.stack([d[:, 0] * (c - 1) - d[:, 1] * k, d[:, 0] * k + d[:, 1] * (c - 1), 0 * k], 1)
        far = np.linalg.norm(d, axis=1)
        a = np.radians(9) * smoothstep(.0175, .0112, far) * smoothstep(.0, .0035, d[:, 1]) * (d[:, 2] > 0)
        c, k = np.cos(a), np.sin(a)
        out[:, 1] += d[:, 1] * (c - 1) - d[:, 2] * k
        out[:, 2] += d[:, 1] * k + d[:, 2] * (c - 1)
    # The corners of the mouth hang less.
    across, up = grid(p, land)
    out[:, 1] += .0028 * smoothstep(.20, .95, np.abs(across)) * smoothstep(1.75, 1.25, np.abs(across)) * smoothstep(-1.95, -1.30, up) * smoothstep(-.35, -.75, up) * smoothstep(land['nose'][2] - .036, land['nose'][2] - .022, z)
    return out.astype(np.float32)


def groove(p, feet):
    """1 in the clefts between the toes. feet: middle, half width and front of every paw."""
    out = np.zeros(len(p), np.float32)
    for x0, half, front in feet:
        near = (np.abs(p[:, 0] - x0) < 1.3 * half) & (p[:, 2] < front + .004) & (p[:, 2] > front - .034)
        fan = (p[:, 0] - x0) / half / (1 + .22 * smoothstep(front - .014, front, p[:, 2]))
        d = np.min([np.abs(fan - c) for c in (-.47, 0, .47)], 0) * half
        out = np.maximum(out, near * smoothstep(.0026, .0004, d) * smoothstep(front - .0165, front - .0075, p[:, 2]) * smoothstep(.0185, .0135, p[:, 1]))
    return out


def toes(p, n):
    feet = []
    for s in (-1, 1):
        for fore in (True, False):
            i = (p[:, 0] * s > 0) & (p[:, 1] < .012) & ((p[:, 2] > -.02) == fore)
            q = p[i]
            front = q[:, 2].max()
            q = q[q[:, 2] > front - .014]
            feet.append((float((q[:, 0].min() + q[:, 0].max()) / 2), float(np.ptp(q[:, 0]) / 2), float(front)))
    g = groove(p, feet)
    swell = np.zeros(len(p), np.float32)
    for x0, half, front in feet:                                                # each toe a small ball of its own
        near = (np.abs(p[:, 0] - x0) < 1.3 * half) & (p[:, 2] < front + .004)
        fan = (p[:, 0] - x0) / half
        ball = np.max([np.clip(1 - ((fan - c) / .25) ** 2, 0, 1) for c in (-.72, -.24, .24, .72)], 0)
        swell = np.maximum(swell, near * ball * smoothstep(front - .013, front - .004, p[:, 2]) * smoothstep(.016, .009, p[:, 1]) * smoothstep(-.7, -.2, n[:, 1]))
    return (n * (.0011 * swell - .0017 * g)[:, None]).astype(np.float32), feet


def leather(a, b):
    """The bare nose: a rounded wedge over the split of the lip."""
    half = np.interp(b, [-.34, -.26, -.12, .02, .16, .27, .33], [.02, .07, .24, .36, .36, .24, .0])
    return smoothstep(-.025, .025, half - np.abs(a)) * smoothstep(-.36, -.31, b) * smoothstep(.35, .29, b)


def tufts(d, n, land, p):
    """Points inside the ears where the long pale hairs start."""
    ex, ey, _ = land['eye']
    out = {}
    for side, s in (('L', 1), ('R', -1)):
        i = np.flatnonzero((d[:, 0] * s > ex * .95) & (d[:, 0] * s < ex * 1.9) & (d[:, 1] > ey + .027) & (d[:, 1] < ey + .044) & (n @ unit(V(s * .25, .05, 1)) > .55) & (d[:, 2] > .05))
        i = i[np.argsort(d[i, 0] * s)][::max(1, len(i) // 16)][:18]
        out[side] = np.c_[p[i], n[i]].round(5).tolist()
    return out


def grid(p, land):
    """Across and up the face: the eye is at (1, 1), the tip of the nose at (0, 0)."""
    return p[:, 0] / land['eye'][0], (p[:, 1] - land['nose'][1]) / (land['eye'][1] - land['nose'][1])


def pink(c):
    """Bare skin in the photograph: red, but not the yellow red of ginger hair."""
    r, g, b = np.maximum(c, 1e-3).T
    return smoothstep(1.18, 1.38, r / g) * smoothstep(.84, .98, b / g)


def from_eye(p, land):
    return np.min([np.linalg.norm(p - land['eye'] * V(s, 1, 1), axis=1) for s in (-1, 1)], 0) - land['r']


# The hollow of the domestic cat's ear, seen from the front and a little from the side, in eye radii from the eye:
# height, front edge, rear edge. It goes down to the root of the ear, well below where the ear itself stands free.
EAR = [(.30, 4.60, 4.72), (.62, 4.36, 4.98), (1.16, 4.04, 5.42), (1.70, 3.84, 5.80), (2.47, 3.68, 5.92), (3.44, 3.56, 5.90), (4.42, 3.62, 5.50), (5.29, 3.86, 5.02), (5.80, 4.20, 4.82)]


def hollow(p, n, land, soft=.16):
    """1 inside the ears, and how deep down in them (1 at the root)."""
    e, r = land['eye'], land['r']
    v, front, rear = np.array(EAR, np.float32).T
    x, y, z = np.abs(p[:, 0]) - e[0], p[:, 1] - e[1], p[:, 2] - e[2]
    u, h = (.78 * x - .62 * z) / r, y / r
    facing = n @ unit(V(.62, .1, .78)) if n.ndim == 1 else (n * V(.62, .1, .78)[None] * np.c_[np.sign(p[:, 0]), np.ones(len(p)), np.ones(len(p))]).sum(1)
    inside = smoothstep(-soft, soft, u - np.interp(h, v, front)) * smoothstep(-soft, soft, np.interp(h, v, rear) - u) * smoothstep(.30, .85, h) * smoothstep(5.95, 5.50, h)
    return inside * smoothstep(-.45, .0, facing), smoothstep(3.2, 1.0, h)


def pads(p, land):
    """The bare pads under each paw: one broad one and four small."""
    out = np.zeros(len(p), np.float32)
    for x0, half, front in land['paws']:
        u, w = (p[:, 0] - x0) / half, p[:, 2] - front
        d = np.hypot(u / .60, (w + .0245 + .0022 * np.cos(np.clip(u, -1, 1) * 5.2)) / .0078)
        for c, at in ((-.68, -.0135), (-.25, -.0078), (.25, -.0078), (.68, -.0135)):
            d = np.minimum(d, np.hypot((u - c) / .205, (w - at) / .0042))
        out = np.maximum(out, smoothstep(1.08, .90, d) * (np.abs(u) < 1.3) * (w > -.040))
    return out


def marks(p, n, land, colour):
    a, b = grid(p, land)
    front = smoothstep(land['nose'][2] - .018, land['nose'][2] - .008, p[:, 2])
    nose = leather(a, b) * front
    lids = smoothstep(.0016, .0006, from_eye(p, land))
    ear = smoothstep(land['eye'][1] + .030, land['eye'][1] + .038, p[:, 1]) * smoothstep(.72, .98, np.abs(a))
    ear_in = hollow(p, n, land)[0] if land.get('hollow') else ear * smoothstep(.05, .45, n @ unit(V(0, .05, 1))) * np.maximum(pink(colour), .35)
    under = smoothstep(-.55, -.85, n[:, 1]) * smoothstep(.007, .004, p[:, 1])
    sole = under * pads(p, land)
    return {'nose': nose, 'lids': lids, 'ear': np.maximum(ear, ear_in), 'earIn': ear_in, 'under': under, 'sole': sole, 'bare': np.maximum.reduce([nose, lids, (.70 if land.get('hollow') else .45) * ear_in, sole])}


def length(p, n, g, m, land):
    """Loft of the coat in metres."""
    leg = smoothstep(.105, .070, p[:, 1]) * smoothstep(-.19, -.17, p[:, 2])
    out = np.full(len(p), .0088, np.float32)
    out += .0026 * smoothstep(-.4, -.8, n[:, 1]) * smoothstep(.085, .10, p[:, 1])               # belly
    out = lerp(out, .0044, leg)
    out = lerp(out, .0026, smoothstep(.026, .014, p[:, 1]))
    tail = smoothstep(-.185, -.215, p[:, 2])
    out = lerp(out, .0085, tail)
    head = smoothstep(.45, .85, g['Bone.004'])
    a, b = grid(p, land)
    short = lerp(.0055, .0020, smoothstep(land['nose'][2] - .055, land['nose'][2] - .022, p[:, 2]))
    short = lerp(short, .0060, smoothstep(-.35, -.75, n[:, 1]) * smoothstep(land['nose'][2] - .010, land['nose'][2] - .028, p[:, 2]))      # under the chin
    out = lerp(out, short, head)
    out = lerp(out, .0014, m['ear'])
    out = np.minimum(out, lerp(.0008, .02, smoothstep(.0008, .0085, from_eye(p, land))))
    out = lerp(out, .0008, m['under'])
    out = out * (1 - .45 * groove(p, land['paws']))
    return out * (1 - np.minimum(1.3 * np.maximum.reduce([m['nose'], m['lids'], m['sole']]), 1)) * (1 - .4 * m['earIn'])


def picture(tri_uv, tri_p, tri_n, tri_c, size):
    """Position, normal and hair direction for every texel of the unwrap."""
    out = np.zeros((3, size, size, 3), np.float32)
    done, on = (np.zeros((size, size), bool) for _ in range(2))
    for t, *v in zip(tri_uv * size - .5, tri_p, tri_n, tri_c):
        lo, hi = np.floor(t.min(0) - 2).astype(int).clip(0, size - 1), np.ceil(t.max(0) + 2).astype(int).clip(0, size - 1)
        e, d = t[1] - t[0], t[2] - t[0]
        det = e[0] * d[1] - e[1] * d[0]
        if abs(det) < 1e-9:
            continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        x, y = X - t[0, 0], Y - t[0, 1]
        b, c = (x * d[1] - y * d[0]) / det, (y * e[0] - x * e[1]) / det
        k = np.stack([1 - b - c, b, c], -1)
        low, slack = k.min(-1), 2 / np.sqrt(abs(det))
        use = (low >= 0) | ((low > -slack) & ~done[Y, X])
        yy, xx, k = Y[use], X[use], k[use]
        for i in range(3):
            out[i, yy, xx] = k @ v[i]
        on[yy, xx] = True
        done[Y[low >= 0], X[low >= 0]] = True
    return {'p': out[0], 'n': out[1], 'lie': out[2], 'on': on}


def blur(a, on, r):
    """Box blur, three passes, that never mixes in what lies off the islands."""
    w = on.astype(np.float32)
    a = a * w[..., None]
    for ax in (0, 1):
        for _ in range(3):
            pad = [(0, 0)] * 3
            pad[ax] = (r + 1, r)
            s, t = np.cumsum(np.pad(a, pad), ax), np.cumsum(np.pad(w, pad[:2]), ax)
            cut = lambda c, i, j: np.take(c, np.arange(i, j), ax)
            m = a.shape[ax]
            a, w = (cut(s, 2 * r + 1, 2 * r + 1 + m) - cut(s, 0, m)), (cut(t, 2 * r + 1, 2 * r + 1 + m) - cut(t, 0, m))
            a, w = a / (2 * r + 1), w / (2 * r + 1)
    return a / np.maximum(w, 1e-4)[..., None]


def linear(c):
    return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


# Patches: centre, half axes. x to her left, y up, z forward; hip -.14, shoulder +.05.
GINGER = [((.058, .172, -.010), (.075, .058, .066)), ((.040, .200, -.052), (.050, .030, .040)), ((-.058, .165, -.112), (.070, .062, .062)), ((-.050, .118, -.060), (.030, .020, .026))]
BLACK = [((.050, .200, -.128), (.066, .058, .056)), ((-.052, .188, .030), (.072, .050, .062)), ((-.030, .206, -.030), (.040, .024, .040))]


# Her ginger is as deep as today's Lucy's in the ship's light (README, 船内の灯り).
GINGER_TONE = V(.70, .495, .47)


def paint(photo, pic, land, ginger_photo=True, tone=None, sits=False):
    size = photo.shape[0]
    on = pic['on']
    out = np.zeros_like(photo)
    lin = linear(photo).astype(np.float32)
    lum = (lin @ V(.30, .55, .15))[..., None]
    fine = (lum / np.maximum(blur(lum, on, 5), .02))[on][:, 0]                  # single hairs
    lock = (blur(lum, on, 3) / np.maximum(blur(lum, on, 26), .02))[on][:, 0]    # locks and folds
    base = lin[on]
    if not ginger_photo:                                                      # a grey tabby: her stripes in the ginger cat's own colours
        t = blur(lum, on, 2)[on][:, 0]
        t = np.interp(t, np.quantile(t, [.03, .25, .6, .97]), [0, .30, .70, 1])[:, None]
        base = (lerp(V(.50, .185, .046), V(.78, .42, .165), t) * (fine ** .6).clip(.6, 1.4)[:, None]).astype(np.float32)
        if tone is not None:                                                  # on another cat's body: her ginger moves towards that one's
            base = base * lerp(1, tone / base.mean(0), .65).astype(np.float32)
        fine, lock = fine ** .50, lock ** .25                                 # her stripes are far darker than the ginger cat's: keep them out of the white
    p, n, lie = pic['p'][on], unit(pic['n'][on]), unit(pic['lie'][on])
    a, b = grid(p, land)
    if ginger_photo:                                                          # bare spots of belly and groin in the photograph: hair like the rest
        trunk = smoothstep(.085, .060, p[:, 2])
        plain = np.median(base[(trunk > .9)][::20], 0)
        base = lerp(base, plain * (fine * lock ** .35).clip(.5, 1.5)[:, None], (trunk * smoothstep(.62, .95, photo[on][:, 2] / np.maximum(photo[on][:, 1], .05)))[:, None]).astype(np.float32)
    # A border runs with the hair: long tongues along it, and a slow wander of its own.
    tongue = noise(p - lie * (p * lie).sum(1, keepdims=True) * .82, .0045, 3) + .5 * noise(p - lie * (p * lie).sum(1, keepdims=True) * .8, .0020, 4)
    q = p + lie * (.0050 * tongue + .012 * (fine - 1).clip(-.5, .5))[:, None]
    wander = .34 * noise(p, .038, 11) + .13 * noise(p, .018, 12) + .03 * noise(p, .008, 13)

    def patch(sets):
        d = np.min([np.sqrt((((q - V(*c)) / V(*r)) ** 2).sum(1)) for c, r in sets], 0) + wander
        return smoothstep(1.035, .965, d)
    ginger, black = patch(GINGER[:-1] if sits else GINGER), patch(BLACK)      # the last patch lies in the fold of the flank: seated, it would be drawn out over the thigh
    tail = smoothstep(-.180, -.196, q[:, 2] + .010 * wander)
    ginger = np.maximum(ginger, tail)
    black = np.maximum(black * (1 - tail), smoothstep(-.350, -.362, q[:, 2] + .012 * wander))
    # Legs and belly stay white.
    # Lying, the skin before her right knee folds up: ginger there would hang down as a strip.
    fold = sits * smoothstep(0, -.012, p[:, 0]) * smoothstep(-.074, -.058, p[:, 2]) * smoothstep(-.006, -.022, p[:, 2])
    low = smoothstep(.098, .118, p[:, 1] - .016 * sits * smoothstep(-.150, -.120, p[:, 2]) * smoothstep(-.050, -.075, p[:, 2]) - .050 * fold + .020 * wander + .0045 * tongue)
    ginger, black = ginger * np.maximum(low, tail), black * np.maximum(low, tail)

    # The mask: ginger, a black patch over her right ear, a blaze that widens to a white muzzle.
    qa, qb = grid(q, land)
    qa, qb = lerp(a, qa, .6), lerp(b, qb, .6)
    drift = .05 * noise(p, .010, 31) + .035 * noise(p, .004, 32)
    half = np.interp(qb, [-1, .1, .55, 1.0, 1.6, 2.4, 3.4], [1.0, .72, .42, .27, .19, .06, -.4])
    blaze = smoothstep(.045, -.045, np.abs(qa - .03) - half + drift)
    line = .20 - .95 * (np.abs(qa) - .55).clip(0, 2) - 11 * (land['nose'][2] - .014 - p[:, 2]).clip(0, .06)
    muzzle = smoothstep(.10, -.10, qb - line + 2.2 * drift)
    white = np.maximum(blaze * smoothstep(land['nose'][2] - .075, land['nose'][2] - .055, p[:, 2]), muzzle)
    dark = smoothstep(.06, -.06, qa + .62 + 2.5 * drift) * smoothstep(1.75, 1.95, qb + 2.5 * drift + .25 * (np.abs(qa) - 1))
    behind = land['nose'][2] - .092 + .010 * noise(p, .020, 41) + .006 * tongue * .5
    face = smoothstep(behind - .002, behind + .002, p[:, 2] + .55 * (p[:, 1] - land['eye'][1]).clip(-.08, .02)) * smoothstep(land['nose'][1] - .055, land['nose'][1] - .045, p[:, 1])
    ginger, black = lerp(ginger, 1 - white, face), lerp(black, dark * (1 - white), face)

    colour = np.empty_like(base)
    d = from_eye(p, land)
    ring = smoothstep(.0170, .0095, d) * smoothstep(land['nose'][2] - .060, land['nose'][2] - .045, p[:, 2])
    near = (d > .014) & (d < .024) & (np.abs(a) > .9) & (b > .2) & (b < 1.6)
    around = np.median(base[near], 0) if near.any() else np.zeros(3, np.float32)      # a body without a face has no eyes to paint round
    g = lerp(base, around * (fine * lock ** .35).clip(.5, 1.5)[:, None], (.80 * ring)[:, None]) * GINGER_TONE
    grey = (g @ V(.3, .55, .15))[:, None]
    g = grey + (g - grey) * 1.10
    shadow = (fine ** .9 * lock ** .75).clip(.35, 1.6)[:, None]
    calm = 1 if ginger_photo else .30
    clean = (fine ** (.75 * calm) * lock ** (.16 * calm)).clip(.45, 1.35)[:, None]
    w = V(.70, .672, .62) * (.22 + .78 * clean.clip(0, 1.15)) * (1 + .035 * noise(p, .03, 21))[:, None]
    k = V(.0125, .0115, .0115) * shadow ** 1.5 + V(.0055, .0028, .0012) * (.5 + .5 * noise(p, .035, 22))[:, None] * shadow
    colour = lerp(lerp(w, g, ginger[:, None]), k, black[:, None])
    colour = colour * (1 - .50 * groove(p, land['paws']))[:, None]
    # Bare skin keeps the photograph; the nose a little deeper, the lids lined in dark brown.
    front = smoothstep(land['nose'][2] - .018, land['nose'][2] - .008, p[:, 2])
    nose = leather(a, b) * front
    colour = lerp(colour, V(.46, .185, .165) * (.86 + .14 * shadow + .10 * noise(p, .0011, 51)[:, None]), nose[:, None])
    slit = front * smoothstep(.10, .045, lum[on][:, 0]) * smoothstep(.62, .50, np.abs(a)) * smoothstep(.22, .10, b) if ginger_photo else front * smoothstep(1, .55, np.hypot((np.abs(a) - .25) / .10, (b + .06) / .09))
    colour = lerp(colour, V(.03, .014, .012), slit[:, None])
    # The line from the nose down to the lips.
    split = front * smoothstep(.035, .012, np.abs(a)) * smoothstep(-.24, -.30, b) * smoothstep(-.80, -.70, b)
    colour = lerp(colour, V(.10, .055, .045), (.75 * split)[:, None])
    if land.get('hollow'):                                                    # bare pink skin, deeper and darker towards the root
        inner, deep = hollow(p, n, land)
        skin = lerp(V(.60, .345, .285), V(.34, .150, .115), deep[:, None])
    else:
        ear = smoothstep(land['eye'][1] + .030, land['eye'][1] + .038, p[:, 1]) * smoothstep(.72, .98, np.abs(a)) * smoothstep(.05, .45, n @ unit(V(0, .05, 1)))
        inner, skin = ear * smoothstep(land['eye'][1] + .062, land['eye'][1] + .046, p[:, 1]) * smoothstep(.022, .044, p[:, 1] - land['eye'][1] + .006 * drift / .05 * .5), V(.52, .27, .22)
    colour = lerp(colour, skin * (.75 + .25 * shadow) * lerp(1, .62, black)[:, None], (.88 * inner)[:, None])
    colour = lerp(colour, V(.022, .014, .011), smoothstep(.0021, .0007, d)[:, None])
    colour = lerp(colour, np.maximum(colour, V(.46, .30, .17) * shadow), (.30 * smoothstep(.0052, .0032, d) * smoothstep(.0019, .0027, d) * (1 - black))[:, None])
    colour = lerp(colour, V(.50, .235, .20), (smoothstep(-.55, -.85, n[:, 1]) * smoothstep(.007, .004, p[:, 1]) * pads(p, land))[:, None])
    out[on] = srgb(colour)
    # Carry the colours past the edges of the islands.
    known = on.copy()
    for _ in range(8):
        total, count = np.zeros_like(out), np.zeros((size, size), np.float32)
        for ax, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(known, way, ax)
            total += np.roll(out, way, ax) * r[..., None]
            count += r
        new = ~known & (count > 0)
        out[new] = total[new] / count[new][:, None]
        known |= new
    return out.astype(np.float32)


def whiskers(k, land, place, each=13):
    """A few of the author's whiskers on each side: roots well apart, with the way they point."""
    size = np.linalg.norm(k[:, -1] - k[:, 0], axis=1)
    at = place(k[:, 0])
    out = {}
    for side, s in (('L', 1), ('R', -1)):
        i = np.flatnonzero((at[:, 0] * s > .003) & (size > np.quantile(size, .55 if len(k) > 100 else 0)) & (at[:, 1] < land['eye'][1]) & (at[:, 1] > land['nose'][1] - .016 * (1 if len(k) > 100 else 2)))
        pick = [i[np.argmax(size[i])]]
        while len(pick) < min(each, len(i)):
            d = np.min([np.linalg.norm(k[i, 0] - k[j, 0], axis=1) for j in pick], 0)
            pick.append(i[d.argmax()])
        out[side] = [[*k[j, 0].round(6).tolist(), *unit(k[j, -1] - k[j, 0]).round(4).tolist()] for j in pick]
    return out
