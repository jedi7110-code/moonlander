"""Skin for a head: colour, normal and (occlusion, roughness, stubble), painted over the scan's own.

The scan gives the pores, the fine creases and the mottling. Its stubble and brows are taken out,
because the beard grows and each man has his own brows.
"""
import os
import numpy as np
import studio
from scan import MID, FILE
from sculpting import smoothstep, lerp, fbm, noise, unit
from surface import Surface, blur, dilate, raster
from hair import scalp, goatee
from face import front, line, SLITS

HERE = os.path.dirname(FILE)
lin = lambda c: np.where(np.asarray(c, float) <= .04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
rgb = lambda h: lin([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
MM = 1 / 55

TONE = {
    'milo': dict(base='#bd8f76', blood='#b26552', pale='#cba88c', shade='#85604f', lip='#a5645a', lip_low='#b06d62', spot='#80503a', hair='#20150e', contrast=1.05, lips=.88),
    'curtis': dict(base='#694836', blood='#69392d', pale='#805c46', shade='#3a261c', lip='#5f342a', lip_low='#7a463b', spot='#3a2116', hair='#0b0807', contrast=1.1, lips=.72),
}
# Brow line on the finished face: distance from the middle, height, half thickness.
BROWS = {
    'milo': [(.27, 1.932, .044), (.40, 1.948, .058), (.60, 1.975, .060), (.86, 2.000, .046), (1.05, 1.963, .027), (1.16, 1.915, .010)],
    'curtis': [(.24, 1.930, .046), (.40, 1.975, .068), (.62, 2.035, .066), (.84, 2.045, .050), (1.04, 1.975, .028), (1.14, 1.920, .010)],
}


def bicubic(a, size):
    """Enlarge a square image smoothly."""
    n = a.shape[0]
    t = (np.arange(size) + .5) * n / size - .5
    i = np.floor(t).astype(int)
    u = (t - i)[:, None]
    w = np.concatenate([-.5 * u + u ** 2 - .5 * u ** 3, 1 - 2.5 * u ** 2 + 1.5 * u ** 3, .5 * u + 2 * u ** 2 - 1.5 * u ** 3, -.5 * u ** 2 + .5 * u ** 3], 1).astype(np.float32)
    k = np.clip(i[:, None] + np.arange(-1, 3), 0, n - 1)
    b = np.einsum('ij,ijyc->iyc', w, a[k])
    return np.einsum('ij,yijc->yic', w, b[:, k])


def beard(x, y, z):
    """Where a beard grows, 0..1: cheeks, jaw, chin, throat and lip, clear of the lips themselves."""
    p = np.stack([x, y, z], -1).astype(np.float64)
    u = np.abs(x - MID) + .035 * noise(p, .16, 4)
    line = lerp(.60, 1.42, smoothstep(.50, 1.42, u)) + .04 * noise(p, .10, 6)   # its upper edge climbs to the ears
    jaw = smoothstep(line + .16, line - .24, y) * smoothstep(-1.10, -.55, y) * smoothstep(.10, .60, z)
    lips = smoothstep(.17, .25, y) * smoothstep(.68, .62, y) * smoothstep(.56, .47, u) * smoothstep(1.4, 1.8, z)
    lip = smoothstep(.59, .66, y) * smoothstep(.95, .82, y) * smoothstep(.74, .50, u) * smoothstep(1.6, 1.9, z)
    corner = smoothstep(.0, .15, y) * smoothstep(.86, .62, y) * np.exp(-((u - .63) / .15) ** 2) * smoothstep(1.3, 1.7, z)
    return np.clip(np.maximum(np.maximum(jaw * (1 - lips), lip), corner), 0, 1)


def paint(head, out, size=2048):
    who, tone = head.who, {k: rgb(v) if isinstance(v, str) else v for k, v in TONE[head.who].items()}
    sf = Surface(head.open, head.f, head.uv, size, 3 if who == 'milo' else 5)
    known, P, N = sf.maps()
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    u = np.abs(x - MID)
    # Landmarks move with the likeness, so masks about the lips use the scan's own coordinates.
    rest = Surface(head.scan, head.f, head.uv, size)
    _, R, _ = rest.maps()
    rx, ry, rz = R[..., 0], R[..., 1], R[..., 2]
    ru = np.abs(rx - MID)
    grow = beard(rx, ry, rz)
    c = lin(bicubic(studio.pixels(os.path.join(HERE, 'Map-COL.jpg'))[..., :3], size)).astype(np.float32)
    # The red of the lips: the scan's own outline, and on Curtis a fuller one round it.
    box = smoothstep(.74, .66, ry) * smoothstep(.12, .20, ry) * smoothstep(.54, .46, ru) * smoothstep(1.80, 1.95, rz)
    vermilion = smoothstep(.20, .34, blur((c[..., 0] - c[..., 1]) / (c[..., 0] + c[..., 1] + .02), 2)) * box
    if who == 'curtis':
        full = smoothstep(.685, .625, ry + .04 * smoothstep(.0, .05, .06 - ru) + .55 * ru ** 2) * smoothstep(.185, .25, ry - .42 * ru ** 2) * smoothstep(.46, .36, ru)
        vermilion = np.maximum(vermilion, full * box)
    if who == 'milo':                                  # it narrows to nothing at the corners, the same on both sides
        a, b = SLITS['mouth'][0][0], SLITS['mouth'][-1][0]
        t = np.clip(np.abs(rx - (a + b) / 2) / ((b - a) / 2 + .015), 0, 1)
        off = ry - line(SLITS['mouth'], np.clip(rx, a, b))
        room = np.where(off > 0, .215, .235) * (1 - t ** 2.2) ** .8
        vermilion = vermilion * smoothstep(-.012, .035, room - np.abs(off))
    vermilion = blur(vermilion.astype(np.float32), 3)
    brow = brow_mask(who, u, y, z)
    # ---------------------------------------------------------------- colour
    hairy = np.clip(np.maximum(grow * 1.4, smoothstep(.02, .3, np.exp(-((ry - 2.0) / .20) ** 2) * smoothstep(1.35, 1.2, ru) * smoothstep(1.2, 1.5, rz))), 0, 1)
    L = c.mean(-1)
    # Pores and mottling, kept as a ratio to their surroundings; hairs are left out of it.
    even = blur(L, 14 * size / 2048, 1.001 - hairy * .97)
    fine = np.clip(L / np.maximum(even, .02), .55, 1.45)
    fine = lerp(fine, 1 + (fbm(P, 1.1 * MM, 3, 4) * .10).astype(np.float32), np.clip(hairy * 1.2, 0, 1))
    fine = 1 + (fine - 1) * tone['contrast']
    col = np.broadcast_to(tone['base'], (*x.shape, 3)).astype(np.float32).copy()

    def tint(colour, w):
        col[...] = lerp(col, colour, np.clip(w, 0, 1)[..., None])
    spot = lambda cu, cy, cz, r: np.exp(-((u - cu) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / r ** 2)
    patch = .5 + .5 * fbm(P, .55, 3, 21)
    tint(tone['pale'], .35 * patch + .30 * spot(0, 2.6, 1.9, .8))
    # Blood shows at the nose, the cheeks, the ears and round the eyes.
    tint(tone['blood'], .42 * spot(0, 1.10, 2.5, .30) + .34 * spot(.85, 1.15, 1.9, .45) * (.5 + patch) + .45 * smoothstep(1.42, 1.62, u) * smoothstep(.5, .8, y) * smoothstep(2.1, 1.9, y)
         + .30 * spot(.60, 1.66, 1.85, .34) + .18 * spot(0, -.35, 2.2, .35) + .10 * (fbm(P, .16, 2, 8) > .25))
    tint(tone['shade'], .30 * spot(.55, 1.47, 1.88, .20) + .30 * spot(.30, 1.72, 1.85, .14) + .25 * spot(.58, 1.90, 1.95, .16))
    tint(tone['shade'], .16 * grow * (1 if who == 'milo' else .8))                # the shadow a shaved beard leaves
    col *= fine[..., None]
    # Lips
    lines = 1 + .16 * noise(np.stack([P[..., 0] * 1.0, P[..., 1] * .12, P[..., 2] * .1], -1), .022, 5)
    low = smoothstep(.46, .40, ry)
    lip = lerp(tone['lip'], tone['lip_low'], low[..., None]) * lines[..., None] * (1 + .10 * fbm(P, .06, 2, 3))[..., None]
    col = lerp(col, lip.astype(np.float32), (vermilion * tone['lips'])[..., None])
    col = lerp(col, col * .50, (np.exp(-((ry - .447) / .012) ** 2) * smoothstep(.50, .40, ru) * (rz > 1.9))[..., None] * .8)
    # Freckles and a few moles
    face = lambda q: smoothstep(-.3, .3, q[:, 1]) * smoothstep(.6, 1.4, q[:, 2])
    ink = np.zeros((size, size), np.float32)
    n = 1500 if who == 'milo' else 260
    t, _, _, uv = sf.scatter(n, lambda q: face(q) * (.25 + np.exp(-((q[:, 1] - 1.25) / .5) ** 2)))
    sf.strokes(t, uv, np.tile([1., 0, 0], (n, 1)), np.full(n, .004), sf.rng.uniform(.10, .55, n) ** 1.5 * MM * 1.6, sf.rng.uniform(.15, .60, n), into=ink, steps=3)
    col = lerp(col, tone['spot'].astype(np.float32), ink[..., None])
    ink = np.zeros((size, size), np.float32)
    n = 14
    t, _, _, uv = sf.scatter(n, face)
    sf.strokes(t, uv, np.tile([1., 0, 0], (n, 1)), np.full(n, .006), sf.rng.uniform(.5, 1.1, n) * MM, np.full(n, .75), into=ink, steps=3)
    col = lerp(col, tone['spot'].astype(np.float32) * .55, ink[..., None])
    # Brows, hair by hair over a soft shadow
    hair = tone['hair'].astype(np.float32)
    col = lerp(col, hair, (brow * .62)[..., None])
    ink = brow_hairs(who, sf)
    col = lerp(col, hair * .9, np.clip(ink, 0, .95)[..., None])
    # The scalp under the hair, shaded strand by strand so that no skin shines through between the locks.
    under = hairs(who, rest, head)
    base = scalp(who, R.reshape(-1, 3), .12).reshape(size, size).astype(np.float32)
    col = lerp(col, hair * (1.15 if who == 'milo' else 1.0), np.clip(base * (.86 if who == 'milo' else .90) + under * .8, 0, .96)[..., None])
    # Inside the mouth
    deep = np.zeros(len(head.scan))
    i = np.flatnonzero((head.part['mouth'] != 0) & (np.abs(head.scan[:, 0] - MID) < .60))
    deep[i] = smoothstep(.05, .14, front(head.scan, head.f, head.scan[i, 0], head.scan[i, 1]) - head.scan[i, 2])
    tri, bary = raster(head.f, head.uv, size)
    w = np.concatenate([1 - bary.sum(-1, keepdims=True), bary], -1)
    inner = np.where(tri >= 0, (w * deep[head.f[np.maximum(tri, 0)]]).sum(-1), 0).astype(np.float32)
    col = lerp(col, np.array([.085, .018, .014], np.float32) * (1 + .3 * fbm(P, .05, 2, 3))[..., None].astype(np.float32), inner[..., None])
    # ---------------------------------------------------------------- relief, in scan units
    h = creases(who, P, rx, ry, rz)
    pore = np.abs(fbm(P, 1.5 * MM, 2, 31))
    h -= (.05 * MM * (1 - smoothstep(0, .22, pore)) * (1 + spot(0, 1.1, 2.4, .5) + .6 * spot(.6, 1.0, 2.1, .4))).astype(np.float32)
    h += .06 * MM * fbm(P, .9 * MM, 2, 12) * (1 - vermilion)
    h += vermilion * .16 * MM * (lines - 1) / .16
    h += brow * .25 * MM + ink * .20 * MM
    nrm = studio.pixels(os.path.join(HERE, 'Infinite-Level_02_Tangent_SmoothUV.jpg'), False)[..., :3]
    nrm = bicubic(nrm, size) * 2 - 1
    slope = nrm[..., :2] / np.maximum(nrm[..., 2:], .3)
    # The scan's closed lids and brow hairs do not belong on the open eye.
    keep = 1 - np.clip(1.3 * np.exp(-(((ru - .60) / .46) ** 4 + ((ry - 1.70) / .30) ** 4)) * smoothstep(1.2, 1.6, rz) + brow, 0, 1)
    keep = keep * (1 - .65 * smoothstep(1.36, 1.50, ru) * smoothstep(.5, .7, ry) * smoothstep(2.05, 1.9, ry))      # (the scan's ears are noisy)
    slope = slope * (keep * (.9 if who == 'milo' else 1.1))[..., None]
    du = np.gradient(P, axis=1)
    dv = np.gradient(P, axis=0)
    gu = np.gradient(h, axis=1) / np.maximum(np.linalg.norm(du, axis=-1), 1e-5)
    gv = np.gradient(h, axis=0) / np.maximum(np.linalg.norm(dv, axis=-1), 1e-5)
    slope = slope - np.clip(np.stack([gu, gv], -1), -1.2, 1.2)
    normal = unit(np.concatenate([slope, np.ones((*x.shape, 1))], -1)).astype(np.float32)
    # ---------------------------------------------------------------- roughness and stubble
    oily = .5 * spot(0, 2.4, 2.1, .7) + spot(0, 1.2, 2.5, .35) + .5 * spot(0, -.3, 2.2, .3) + .3 * spot(.9, 1.3, 1.8, .4)
    rough = .60 + .25 * base - .25 * inner - .17 * np.clip(oily, 0, 1) + .06 * fbm(P, .05, 2, 17) + .10 * (1 - smoothstep(0, .2, pore)) - .20 * vermilion
    if who == 'curtis':
        rough -= .05
    stub = np.zeros((size, size), np.float32)
    n = 34000
    where = beard(rx, ry, rz) if who == 'milo' else goatee(R.reshape(-1, 3)).reshape(size, size)
    t, q, _, uv = rest.scatter(n, (lambda q: beard(q[:, 0], q[:, 1], q[:, 2])) if who == 'milo' else (lambda q: goatee(q) + .05 * beard(q[:, 0], q[:, 1], q[:, 2])))
    way = np.stack([.25 * np.sign(q[:, 0] - MID), -np.ones(n), -.15 * np.ones(n)], 1) + rest.rng.normal(0, .28, (n, 3))
    rest.strokes(t, uv, way, rest.rng.uniform(.7, 1.7, n) * MM, np.full(n, .14 * MM), rest.rng.uniform(.55, 1.2, n), into=stub, steps=6)
    stub = np.clip(stub * .95 + where * .26, 0, 1)
    for m in (col, normal, rough, stub):
        dilate([m], known, 12)
    np.savez_compressed(os.path.join(out, f'{who}-paint.npz'), known=known)
    studio.save(os.path.join(out, f'{who}-colour.png'), srgb(np.clip(col, 0, 1)))
    studio.save(os.path.join(out, f'{who}-normal.png'), normal * .5 + .5, False)
    return known, rough.astype(np.float32), stub, sf


def hairs(who, rest, head):
    """Short strokes over the scalp, along the way the hair is combed."""
    ink = np.zeros((rest.size, rest.size), np.float32)
    n = 42000 if who == 'milo' else 16000
    t, q, _, uv = rest.scatter(n, lambda c: scalp(who, c, .10))
    top = smoothstep(2.4, 3.2, q[:, 1])[:, None]
    way = lerp(np.array([0, -1., -.35]), np.array([-.2, .1, 1.]), top) + rest.rng.normal(0, .30, (n, 3))
    size = lerp(2.2, 5., top[:, 0]) * lerp(.55, 1, smoothstep(.0, 1.3, q[:, 1]))
    rest.strokes(t, uv, way, rest.rng.uniform(.6, 1.2, n) * size * MM, np.full(n, .15 * MM), rest.rng.uniform(.5, 1.1, n), into=ink, steps=9)
    return ink


def ball(eye):
    """A plain eyeball, so that the lids are shaded as they are with the eye in place."""
    a, b = np.meshgrid(np.linspace(0, np.pi, 13), np.linspace(0, 2 * np.pi, 25), indexing='ij')
    p = np.stack([np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)], -1).reshape(-1, 3) * eye.radius + eye.c
    i = np.arange(13 * 25).reshape(13, 25)
    return p, np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)


def brow_mask(who, u, y, z):
    q = np.array(BROWS[who])
    mid = np.interp(u, q[:, 0], q[:, 1])
    half = np.interp(u, q[:, 0], q[:, 2], left=.0, right=.0)
    return (np.clip(1.25 - np.abs(y - mid) / np.maximum(half, 1e-3), 0, 1) * (half > 0) * (z > 1.0) * smoothstep(q[0, 0] - .02, q[0, 0] + .06, u)).astype(np.float32)


def brow_hairs(who, sf):
    n = 2600
    t, q, _, uv = sf.scatter(n, lambda q: brow_mask(who, np.abs(q[:, 0] - MID), q[:, 1], q[:, 2]) ** .5)
    k = np.array(BROWS[who])
    u, s = np.abs(q[:, 0] - MID), np.sign(q[:, 0] - MID)
    along = np.interp(u, [k[0, 0], .45, .8, k[-1, 0]], [0, .5, .85, 1])
    below = np.clip((np.interp(u, k[:, 0], k[:, 1]) - q[:, 1]) / np.maximum(np.interp(u, k[:, 0], k[:, 2]), .01), -1, 1)
    rise = np.radians(lerp(72, -18, along) + 22 * below + sf.rng.normal(0, 9, n))
    way = np.stack([s * np.cos(rise), np.sin(rise), -.35 * np.cos(rise)], 1)
    return sf.strokes(t, uv, way, sf.rng.uniform(4, 8, n) * MM, np.full(n, .19 * MM), sf.rng.uniform(.75, 1.3, n), curl=-s * .12)


def creases(who, P, rx, ry, rz):
    """Lines worn into the face, as depth in scan units. Drawn on the finished face, symmetric about its middle."""
    h = np.zeros(P.shape[:2], np.float32)
    u, y, z = np.abs(P[..., 0] - MID), P[..., 1], P[..., 2]
    front = smoothstep(1.0, 1.5, z)
    age = {'milo': .45, 'curtis': 1.}[who]

    def groove(points, depth, width, fade=.12):
        """A crease along (u, y) points; depth and width in millimetres."""
        q = np.array(points, float)
        best, end = np.full(u.shape, 9., np.float32), np.zeros(u.shape, np.float32)
        total = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
        for i in range(len(q) - 1):
            a, b = q[i], q[i + 1] - q[i]
            t = np.clip(((u - a[0]) * b[0] + (y - a[1]) * b[1]) / (b @ b), 0, 1)
            d = np.hypot(u - a[0] - b[0] * t, y - a[1] - b[1] * t)
            s = total[i] + t * np.hypot(*b)
            k = d < best
            best[k], end[k] = d[k], np.minimum(s, total[-1] - s)[k]
        w = width * MM
        prof = np.exp(-(best / w) ** 2) - .35 * np.exp(-((best - 2.0 * w) / (1.2 * w)) ** 2)
        h[...] -= depth * MM * prof * smoothstep(0, fade, end + .02) * front
    wave = lambda ys, a, k: [(v, ys + a * np.sin(v * 5 + k)) for v in np.linspace(0, .95, 12)]
    for i, (yy, d) in enumerate(((2.42, .30), (2.62, .42), (2.82, .34), (3.0, .2))):
        groove(wave(yy, .022, i * 1.7), d * age, 1.0)
    groove([(.13, 1.86), (.115, 2.02), (.15, 2.17)], .55 * age + .10, .9)                    # frown
    groove([(.42, 1.02), (.56, .82), (.68, .58), (.73, .36)], .75 * age + .22, 1.5, .25)      # nose to mouth
    groove([(.66, .30), (.70, .14), (.68, .0)], .40 * age, 1.3)
    for a, d in (((1.03, 1.70), .3), ((1.05, 1.64), .4), ((1.04, 1.58), .3)):                 # crow's feet
        groove([a, (a[0] + .13, a[1] + (a[1] - 1.64) * 1.0), (a[0] + .24, a[1] + (a[1] - 1.64) * 2.6)], d * age + .06, .55)
    groove([(.32, 1.60), (.46, 1.50), (.64, 1.47), (.82, 1.52)], .35 * age + .15, .9)          # under the eye
    groove([(.34, 1.52), (.50, 1.38), (.70, 1.34)], .30 * age, 1.2)
    groove([(.0, .08), (.20, .10), (.34, .06)], .25, 1.6)                                     # above the chin
    return h
