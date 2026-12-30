"""Curtis as he is drawn: the points and the skin of the borrowed person (curtis_head.py), with his own colour, brows,
goatee and hair. The counterpart of portrait.py, whose tools it uses."""
import numpy as np
import curtis_head
import flesh
import hair as cut
from hair import scalp, goatee
from scan import MID
from sculpting import smoothstep, lerp, unit, noise, fbm
from surface import Surface, raster, dilate, blur

person = curtis_head.P
portrait = curtis_head.own('portrait', person=person)
MM = person.MM
# How bright and how warm he stands beside his own arms and neck: linear, the median over the face. (His arms are #694836,
# src/obs/curtis-model.js; the face he had before was the same.)
ARMS = (.1440, .0660, .0375)
# (in the cabin a face stands in more shade than the neck: it is painted a fifth brighter, as Milo's is)
FACE = tuple(1.20 * v for v in ARMS)


class Drawn(portrait.Drawn):
    who = 'curtis'
    bite = np.array([0, 0, .060])                        # his teeth follow the lips, which stand further forward than Milo's

    def more(self):
        return dict(scan=curtis_head.on_scan())

    def afro(self, head):
        return cut.afro(head)

    def whiskers(self, head):
        """His moustache and goatee, rooted so that they go with the jaw."""
        return cut.whiskers(head, 'curtis', 5200)


def brows(face):
    """The line of his brows over the pupils: out from the middle, height, half thickness. Full, a little arched, set
    higher over the lids than Milo's, ending at the bony edge of the socket."""
    up = np.mean([e.c[1] for e in face.eyes.values()])
    q = np.array([(12.5, 12.2, 2.4), (20, 13.6, 3.5), (30, 15.4, 3.6), (40, 16.6, 3.1), (49, 15.6, 2.2), (57, 13.0, .9)]) * MM
    return q + [0, up, 0]


def paint(face, head, out, size=2048):
    import studio
    from skin import srgb, rgb, hairs
    sf = Surface(face.open, face.f, face.uv, size, 5)
    rest = Surface(face.scan, face.f, face.uv, size)
    tri, bary = raster(face.f, face.uv, size)
    known = tri >= 0
    t, w = face.f[tri[known]], np.c_[1 - bary[known].sum(1), bary[known]].astype(np.float32)

    def at(v):
        a = np.zeros((size, size, *v.shape[1:]), np.float32)
        a[known] = np.einsum('nk,nk...->n...', w, v[t].astype(np.float32))
        return a
    P, R = at(face.open), at(face.scan)
    dilate([P, R], known, 10)
    x, y, z = np.moveaxis(P, -1, 0)
    rx, ry, rz = np.moveaxis(R, -1, 0)
    u, ru = np.abs(x - MID), np.abs(rx - MID)
    step = 2048 // size
    mel, blood, oxygen, under, su, sv, r1, r2, hollow = (v[::step, ::step] for v in person.sheets('mel', 'blood', 'oxygen', 'beard', 'slope_u', 'slope_v', 'rough_1', 'rough_2', 'hollow'))
    # ---------------------------------------------------------------- colour
    # Melanin makes his colour: several times what the borrowed skin holds, more on forehead and temples and round the
    # eyes, less on lips, nose and cheeks, and in soft patches of every size. Blood still shows through where it is thin.
    spot = lambda cu, cy, cz, r: np.exp(-((u - cu) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / r ** 2)
    place = 1 + .20 * spot(0, 2.55, 2.0, .75) + .26 * spot(1.15, 1.95, 1.2, .45) + .30 * spot(.60, 1.70, 1.85, .30) + .18 * spot(0, .72, 2.35, .30) + .16 * spot(0, -.15, 2.2, .45) \
        - .16 * spot(.85, 1.20, 1.80, .42) - .12 * spot(0, 1.25, 2.5, .34)
    patch = .16 * fbm(P, .42, 3, 121) + .13 * fbm(P, .13, 3, 122) + .10 * fbm(P, .045, 3, 123)
    own = np.clip(mel / max(float(np.median(mel[known])), 1e-4), .4, 2.5) ** .55
    mel = np.clip(.115 * own * place * np.exp(patch), .02, .40).astype(np.float32)
    col = flesh.parts(lambda *a: flesh.colour(*a), mel, blood, oxygen).astype(np.float32)
    front = known & (z > 1.0) & (y > -.2) & (y < 2.7)
    mean = np.median(col[front], 0)
    print('>> his skin, linear', mean.round(4), flush=True)
    col *= (np.array(FACE) / mean).astype(np.float32)
    broad = blur(col, 34 * size / 2048)
    level = np.median(broad[front], 0) / np.maximum(broad, 1e-3)
    col *= (np.clip(level, .6, 1.6) ** (.45 * smoothstep(.0, .5, y) * smoothstep(-.1, .4, z) * smoothstep(1.66, 1.52, u))[..., None]).astype(np.float32)
    col *= np.clip(hollow, .75, 1.05)[..., None]
    # Lips: browner above, rosier below, fading into the skin.
    red = blur(at(face.is_('dudak').astype(float)), 4 * size / 2048)
    meet = face.person.where('sto')[1]
    low = smoothstep(meet + .02, meet - .06, y)
    lines = 1 + .13 * noise(np.stack([P[..., 0], P[..., 1] * .12, P[..., 2] * .1], -1), .022, 5)
    lip = lerp(np.array(rgb('#5b372e')), np.array(rgb('#74463c')), low[..., None]) * lines[..., None] * (1 + .12 * fbm(P, .06, 2, 3))[..., None]
    col = lerp(col, lip, (.55 * red)[..., None]).astype(np.float32)
    # (the neck comes to the colour of chest and arms, which are one plain colour, well before the collar)
    below = smoothstep(-.05, -.60, y)[..., None].astype(np.float32)
    col *= ((np.array(ARMS) / np.maximum(blur(col, 34 * size / 2048), 1e-3)).clip(.5, 2.) ** (.92 * below)).astype(np.float32)
    throat = smoothstep(-.35, -.75, y)[..., None].astype(np.float32)
    col = lerp(col, blur(col, 26 * size / 2048) * (1 + .10 * fbm(P, .10, 3, 5))[..., None], .85 * throat).astype(np.float32)
    # A few small dark moles, as many men of his colour have on the cheekbones.
    ink = np.zeros((size, size), np.float32)
    n = 34
    tt, _, _, uv = sf.scatter(n, lambda q: smoothstep(.55, .75, np.abs(q[:, 0] - MID)) * smoothstep(1.35, 1.2, np.abs(q[:, 0] - MID)) * smoothstep(.8, 1.0, q[:, 1]) * smoothstep(1.7, 1.5, q[:, 1]) * (q[:, 2] > .9))
    sf.strokes(tt, uv, np.tile([1., 0, 0], (n, 1)), np.full(n, .004), sf.rng.uniform(.22, .62, n) * MM, sf.rng.uniform(.35, .7, n), into=ink, steps=3)
    col = lerp(col, np.array(rgb('#24150f'), np.float32), ink[..., None])
    inside = at(face.is_('burunici').astype(float))
    col = lerp(col, np.array([.014, .005, .004], np.float32), (.97 * smoothstep(.04, .55, inside))[..., None].astype(np.float32))
    black = np.array(rgb('#0b0807'), np.float32)
    for e in 'LR':                                       # the roots of the lashes
        for name, strong in (('kapak_ust_on_', .85), ('kapak_alt_on_', .35)):
            q = face.open[face.curve[name + e]]
            o = np.argsort(q[:, 0])
            off = np.hypot(y - np.interp(x, q[o, 0], q[o, 1]), .6 * (z - np.interp(x, q[o, 0], q[o, 2]))) / MM
            ends = smoothstep(q[:, 0].min() + .02, q[:, 0].min() + .12, x) * smoothstep(q[:, 0].max() - .02, q[:, 0].max() - .12, x)
            col = lerp(col, black, (strong * ends * np.exp(-(off / .50) ** 2))[..., None].astype(np.float32))
    # Brows, hair by hair over a soft shadow.
    line = brows(face)
    mask = lambda u, y, z: (np.clip(1.25 - np.abs(y - np.interp(u, line[:, 0], line[:, 1])) / np.maximum(np.interp(u, line[:, 0], line[:, 2], left=0, right=0), 1e-3), 0, 1) * (u > line[0, 0]) * (u < line[-1, 0]) * (z > .9) * smoothstep(line[0, 0], line[0, 0] + .09, u))
    down = face.normals()[:, 1]
    ridge = smoothstep(-.96, -.72, down) * (1 - face.is_('kapak').astype(float)) * smoothstep(1.8, .5, np.linalg.norm(face.closed - face.open, axis=1) / MM)
    brow = (mask(u, y, z) * blur(at(ridge), 3)).astype(np.float32)
    n = 5600
    tt, q, _, uv = sf.scatter(n, lambda q: mask(np.abs(q[:, 0] - MID), q[:, 1], q[:, 2]) ** .5 * ridge[face.f].min(1))
    uu, s = np.abs(q[:, 0] - MID), np.sign(q[:, 0] - MID)
    along = np.interp(uu, [line[0, 0], .45, .8, line[-1, 0]], [0, .5, .85, 1])
    below = np.clip((np.interp(uu, line[:, 0], line[:, 1]) - q[:, 1]) / np.maximum(np.interp(uu, line[:, 0], line[:, 2]), .01), -1, 1)
    rise = np.radians(lerp(72, -18, along) + 22 * below + sf.rng.normal(0, 14, n))
    ink = sf.strokes(tt, uv, np.stack([s * np.cos(rise), np.sin(rise), -.35 * np.cos(rise)], 1), sf.rng.uniform(3.5, 7, n) * MM * lerp(1, .6, along ** 2), np.full(n, .17 * MM), sf.rng.uniform(.6, 1.15, n), curl=-s * .22)
    col = lerp(col, black, (brow * .42)[..., None])
    col = lerp(col, black, np.clip(ink, 0, .88)[..., None])
    # The scalp under the hair.
    flat = R.reshape(-1, 3)
    base = scalp('curtis', flat, .30).reshape(size, size).astype(np.float32) * (1 - blur(at(face.is_('kulak').astype(float)), 2))
    strands = hairs('curtis', rest, face)
    col = lerp(col, black, np.clip(base * .90 + strands * .8, 0, .96)[..., None])
    # ---------------------------------------------------------------- relief: the borrowed skin's own
    calm = at(face.calm)
    k = (1 - .65 * calm) * (1 - .8 * base) * (1 - .70 * throat[..., 0])
    age = np.clip(at(face.young), 0, 1)
    su, sv = ((v - .8 * age * blur(v, 7 * size / 2048)) * (1 - .25 * age) for v in (su, sv))
    slope = np.stack([su * k, sv * k], -1)
    normal = unit(np.concatenate([-slope, np.ones((size, size, 1), np.float32)], -1)).astype(np.float32)
    # ---------------------------------------------------------------- roughness, and the shade of the goatee
    rough = 1.34 * np.sqrt(.6 * r1 + .4 * r2) + .25 * base + .30 * inside + .05 * brow
    stub = np.zeros((size, size), np.float32)
    n = 34000
    where = goatee(flat).reshape(size, size).astype(np.float32)
    tt, q, _, uv = rest.scatter(n, lambda q: goatee(q))
    way = np.stack([.25 * np.sign(q[:, 0] - MID), -np.ones(n), -.15 * np.ones(n)], 1) + rest.rng.normal(0, .28, (n, 3))
    rest.strokes(tt, uv, way, rest.rng.uniform(.25, .75, n) * MM, np.full(n, .14 * MM), rest.rng.uniform(.45, 1.2, n), into=stub, steps=6)
    stub = np.clip(stub * .95 + where * .30, 0, 1).astype(np.float32)
    rough = np.clip(rough, .25, 1).astype(np.float32)
    for m in (col, normal, rough, stub):
        dilate([m], known, 12)
    studio.save(f'{out}/curtis-colour.png', srgb(np.clip(col, 0, 1)))
    studio.save(f'{out}/curtis-normal.png', normal * .5 + .5, False)
    return known, rough, stub, P
