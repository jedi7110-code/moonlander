"""The leaves' colour and relief, painted from nothing: midrib, side veins, the net between them, blisters, blush.

  Blender -b --factory-startup --python studies/fixtures/build/leafprint.py
Three columns side by side: lettuce, pak choi, red leaf. The foot of the leaf is at the bottom, its midrib in the middle.
"""
import math
import os
import numpy as np
WIDE, TALL = 512, 1024
rng = np.random.default_rng(77)


def noise(scale, seed, octaves=3):
    """Smooth noise by enlarging small random grids."""
    r, out, amp, total = np.random.default_rng(seed), np.zeros((TALL, WIDE)), 1., 0.
    for o in range(octaves):
        n = scale / 2 ** o
        gh, gw = int(TALL / n) + 3, int(WIDE / n) + 3
        g = r.random((gh, gw))
        y, x = np.arange(TALL)[:, None] / n, np.arange(WIDE)[None] / n
        i, j = y.astype(int), x.astype(int)
        fy, fx = (lambda t: t * t * (3 - 2 * t))(y - i), (lambda t: t * t * (3 - 2 * t))(x - j)
        out += amp * ((g[i, j] * (1 - fx) + g[i, j + 1] * fx) * (1 - fy) + (g[i + 1, j] * (1 - fx) + g[i + 1, j + 1] * fx) * fy)
        total += amp
        amp *= .5
    return out / total


def cells(size, seed, warp=0.):
    """Distance to the border between the two nearest of many scattered points, and to the nearest: the net of small veins."""
    r = np.random.default_rng(seed)
    gh, gw = int(TALL / size) + 4, int(WIDE / size) + 4
    py, px = r.random((gh, gw)), r.random((gh, gw))
    y = np.arange(TALL)[:, None] / size + warp * (noise(60, seed + 1) - .5) + 1
    x = np.arange(WIDE)[None] / size + warp * (noise(60, seed + 2) - .5) + 1
    i, j = np.floor(y).astype(int), np.floor(x).astype(int)
    a = np.full((TALL, WIDE), 9.)
    c = a.copy()
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            u, v = np.clip(i + di, 0, gh - 1), np.clip(j + dj, 0, gw - 1)
            d = np.hypot(y - (i + di) - py[u, v], x - (j + dj) - px[u, v])
            c = np.minimum(c, np.maximum(a, d))
            a = np.minimum(a, d)
    return c - a, a


step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
mix = lambda a, b, t: a * (1 - t[..., None]) + np.asarray(b, float) * t[..., None]
rgb = lambda h: np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255


def leaf(crop, seed):
    t = 1 - (np.arange(TALL)[:, None] + .5) / TALL                    # 0 at the foot
    s = (np.arange(WIDE)[None] + .5) / WIDE * 2 - 1
    t, s = np.broadcast_to(t, (TALL, WIDE)), np.broadcast_to(s, (TALL, WIDE)) + .016 * (noise(200, seed) - .5)
    e = np.abs(s)
    pak = crop == 'pakchoi'
    foot = .42 if pak else .10                                        # where the blade begins
    # Midrib: broad and pale below, a thread at the tip. In a pak choi the whole lower half is stalk.
    rib_width = np.interp(t, [0, .10, .3, .42, .55, .8, 1], [1.2, 1.1, 1.0, .75, .22, .07, .02] if pak else [1.1, .72, .26, .19, .13, .06, .02])
    rib = 1 - step(.55, 1.05, e / rib_width)
    # Side veins leave it by turns, bending towards the tip.
    side = np.zeros_like(t)
    reach = np.zeros_like(t)
    for sign in (-1, 1):
        n = 7 if pak else 9
        p = (t - foot) / (1 - foot) * n - (.62 * e ** 1.25 * (1.55 if pak else 1.9)) + (.5 if sign > 0 else 0) + .5 * (noise(150, seed + 5 + sign) - .5)
        d = np.abs(p - np.round(p)) / n
        w = .0062 * (1 - .74 * e) + .0010
        on = (s * sign > 0) & (t > foot * .9)
        side = np.where(on, np.maximum(side, 1 - step(w * .5, w * 1.5, d)), side)
        reach = np.where(on, np.abs(p - np.round(p)) * 2, reach)      # 1 midway between two veins
    net, _ = cells(27, seed + 20, 1.6)
    fine, _ = cells(10.5, seed + 30, 1.6)
    net, fine = 1 - step(.03, .13, net), 1 - step(.03, .20, fine)
    inblade = step(foot - .05, foot + .10, t)
    bubble, near = cells(47, seed + 40, 1.2)
    puff = step(.0, .55, bubble) * inblade
    mottle = noise(120, seed + 50, 4)
    base = dict(lettuce=(0x4c7d1e, 0x79a634, 0xc3d489), pakchoi=(0x2c5a20, 0x4a7a2c, 0xd9dfc0), redleaf=(0x4a6a24, 0x6f8e3a, 0xc9c79a))[crop]
    deep, light, pale = map(rgb, base)
    c = mix(np.broadcast_to(deep, (TALL, WIDE, 3)), light, np.clip(.15 + .75 * (mottle - .3) + .35 * puff - .1, 0, 1))
    c = mix(c, light * 1.12, .35 * step(.65, 1, e) * inblade * (0 if pak else 1))
    if crop == 'redleaf':                                             # blush from the margin inwards, veins stay green
        blush = step(.34, .80, .50 * e ** 1.4 + .52 * t ** 1.5 + .55 * (noise(170, seed + 60, 4) - .5))
        c = mix(c, rgb(0x5a1a24) * (.80 + .5 * mottle[..., None]), blush * (.93 - .35 * net * .6))
        c = mix(c, rgb(0x34101b), .45 * blush * puff)
    # pale towards the foot
    c = mix(c, pale, (1 - step(foot * .7, foot + .22, t)) * (.95 if pak else .75))
    c = mix(c, light * 1.18 + .05, .20 * fine * inblade)
    c = mix(c, light * 1.22 + .07, .34 * net * inblade)
    c = mix(c, pale * .92, .62 * side)
    c = mix(c, pale, .88 * rib)
    c *= (1 - .10 * (1 - step(0, .16, reach)) * (1 - side) * inblade)[..., None]
    c *= (.96 + .08 * noise(7, seed + 70, 2))[..., None]
    # a few pin marks, as anything that grew has
    for _ in range(9):
        y0, x0, r = rng.integers(120, 600), rng.integers(60, WIDE - 60), rng.uniform(1.2, 2.8)
        yy, xx = np.ogrid[:TALL, :WIDE]
        c = mix(c, rgb(0x8a7a3c), .5 * np.exp(-((yy - y0) ** 2 + (xx - x0) ** 2) / r ** 2))
    blister = dict(lettuce=1.0, pakchoi=.38, redleaf=1.1)[crop]
    h = blister * (5.2 * puff + 4.0 * np.sin(np.clip(reach, 0, 1) * math.pi / 2) * inblade) - 2.0 * net * inblade - .7 * fine * inblade - 3.4 * side - (1.5 if pak else 4.5) * rib * inblade
    stalk = 1 - inblade
    h += stalk * 1.2 * np.sin(s * 34 + 2 * noise(300, seed + 80)) + .5 * noise(6, seed + 90, 2)
    return np.clip(c, 0, 1), h


def relief(h, strength):
    k = np.array([1, 4, 6, 4, 1]) / 16
    for axis in (0, 1):
        h = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 2, 'edge'), k, 'valid'), axis, h)
    dy, dx = np.gradient(h)
    n = np.dstack([-dx * strength, dy * strength, np.ones_like(h)])
    return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5


def save(name, px, space, quality):
    import bpy
    out = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/obs/fixtures', name))
    tall, wide = px.shape[:2]
    image = bpy.data.images.new(name, wide, tall, alpha=False)
    image.colorspace_settings.name = space
    image.pixels.foreach_set(np.dstack([px, np.ones((tall, wide))]).astype(np.float32)[::-1].ravel())
    image.file_format, image.filepath_raw = 'WEBP', out
    image.save(quality=quality)
    print(name, os.path.getsize(out) // 1024, 'KB')


if __name__ == '__main__':
    made = [leaf(crop, 100 * (k + 1)) for k, crop in enumerate(('lettuce', 'pakchoi', 'redleaf'))]
    save('leaf.webp', np.concatenate([c for c, _ in made], 1), 'sRGB', 84)
    save('leaf-relief.webp', np.concatenate([relief(h, .30) for _, h in made], 1), 'Non-Color', 84)
