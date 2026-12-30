"""Skin that is not one colour: how much melanin, blood and oxygen each place holds, and the net of fine lines over it.

The colour model (two layers, 31 wavelengths) and the amounts for each part of a face follow "Nobody" by Ediz Ege
Mercan, https://github.com/EddizEge/nobody (src/cizici/renk.ts), MIT licence, see NOTICE.md. The absorption of blood and
melanin is Scott Prahl's and Steven Jacques's published data (omlc.org).
"""
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scan import MID
from sculpting import smoothstep, lerp, noise, fbm, hash3

HBO2 = np.array([266232, 466840, 480360, 246072, 102580, 62816, 44480, 33209.2, 26629.2, 23684.4, 20932.8, 20035.2, 24202.4, 39956.8, 53236, 43016, 32613.2, 44496, 50104, 14400.8, 3200, 1506, 942, 610, 442, 368, 319.6, 294, 277.6, 276, 290])
HB = np.array([223296, 303956, 407560, 528600, 413280, 103292, 23388.8, 16156.4, 14550, 16684, 20862, 25773.6, 31589.6, 39036.4, 46592, 53412, 53788, 45072, 37020, 28324.4, 14677.2, 9443.6, 6509.6, 5148.8, 4345.2, 3750.12, 3226.56, 2795.12, 2407.92, 2051.96, 1794.28])
CIE = np.array([
    [.01431, .04351, .13438, .2839, .34828, .3362, .2908, .19536, .09564, .03201, .0049, .0093, .06327, .1655, .2904, .43345, .5945, .7621, .9163, 1.0263, 1.0622, 1.0026, .85445, .6424, .4479, .2835, .1649, .0874, .04677, .0227, .01136],
    [.000396, .00121, .004, .0116, .023, .038, .06, .09098, .13902, .20802, .323, .503, .71, .862, .954, .99495, .995, .952, .87, .757, .631, .503, .381, .265, .175, .107, .061, .032, .017, .00821, .0041],
    [.06785, .2074, .6456, 1.3856, 1.74706, 1.77211, 1.6692, 1.28764, .81295, .46518, .272, .1582, .07825, .04216, .0203, .00875, .0039, .0021, .00165, .0011, .0008, .00034, .00019, .00005, .00002, 0, 0, 0, 0, 0, 0]])
D65 = np.array([82.7549, 91.486, 93.4318, 86.6823, 104.865, 117.008, 117.812, 114.861, 115.923, 108.811, 109.354, 107.802, 104.79, 107.689, 104.405, 104.046, 100, 96.3342, 95.788, 88.6856, 90.0062, 89.5991, 87.6987, 83.2886, 83.6992, 80.0268, 80.2146, 82.2778, 78.2842, 69.7213, 71.6091])
RGB = np.array([[3.2404542, -1.5371385, -.4985314], [-.969266, 1.8760108, .041556], [.0556434, -.2040259, 1.0572252]])
WAVE = 400 + 10. * np.arange(31)
BASE, MELANIN, SCATTER = 7.84e7 * WAVE ** -3.255, 6.6e10 * WAVE ** -3.33, 2.3 * (WAVE / 500) ** -1.421
LEAST, MOST, STEPS = np.log([.004, .001]), np.log([.16, .16]), 64


def reflect(mel, blood, oxygen):
    """Linear sRGB of skin with these shares of melanin and blood; arrays of one shape."""
    mel, blood, oxygen = (np.asarray(a, float)[..., None] for a in (mel, blood, oxygen))
    ke = 1.6 * (mel * MELANIN + (1 - mel) * BASE)
    kd = 1.6 * (blood * 5.356e-4 * (oxygen * HBO2 + (1 - oxygen) * HB) + (1 - blood) * BASE)
    f = 1 + kd / SCATTER
    under = f - np.sqrt(f * f - 1)
    a = 1 + ke / SCATTER
    q = np.sqrt(a * a - 1)
    x = q * SCATTER * .06
    p = a * np.sinh(x) + q * np.cosh(x)
    r, t = np.sinh(x) / p, q / p
    back = r + t * t * under / (1 - r * under)
    back = .47 * back / (1 - .53 * back)
    white = RGB @ ((CIE * D65).sum(1) / (CIE[1] * D65).sum())
    return np.maximum((back * D65) @ CIE.T / (CIE[1] * D65).sum() @ RGB.T / white, 0)


# Out from the middle, up, forward (on the finished head); melanin and blood in per cent, share of oxygen. (Nose, cheekbones and
# ears are ruddier than in the source.)
PLACES = [
    ((0, 2.55, 2.0), 3.0, 2.3, .70), ((.75, 2.45, 1.7), 3.0, 2.2, .70), ((1.30, 2.05, 1.0), 2.8, 1.8, .70), ((0, 2.0, 2.25), 2.9, 2.6, .70),
    ((.55, 1.48, 1.90), 2.8, 2.8, .48), ((1.10, 1.62, 1.35), 2.7, 2.2, .65), ((0, 1.55, 2.40), 2.8, 3.5, .70), ((0, 1.12, 2.65), 2.1, 5.6, .70),
    ((.30, 1.02, 2.25), 1.8, 5.8, .70), ((.90, 1.28, 1.70), 2.0, 4.2, .75), ((1.10, .75, 1.20), 2.0, 2.3, .75), ((.58, .80, 1.95), 2.1, 2.7, .72),
    ((.15, .72, 2.30), 2.1, 2.3, .65), ((0, -.08, 2.20), 2.1, 2.0, .65), ((.95, .10, 1.05), 2.1, 1.9, .65), ((0, -.55, 1.50), 2.4, 2.1, .68),
    ((0, -1.4, .80), 3.1, 2.7, .70), ((.9, -1.3, 0), 3.1, 2.6, .70), ((1.60, 1.25, 0), 1.6, 5.4, .75), ((.60, 1.78, 1.90), 2.8, 2.8, .52), ((0, 3.4, 0), 2.8, 1.9, .70), ((1.1, 2.6, -1.), 2.8, 1.9, .70),
]


def parts(job, *arrays, n=6):
    """`job` done on strips of the arrays side by side: a sheet of skin is four million places."""
    cut = [np.array_split(a, n) for a in arrays]
    with ThreadPoolExecutor(n) as pool:
        out = list(pool.map(lambda k: job(*(c[k] for c in cut)), range(n)))
    return tuple(np.concatenate(o) for o in zip(*out)) if isinstance(out[0], tuple) else np.concatenate(out)


def amounts(u, y, z, P):
    """Melanin, blood, oxygen over the head: by place, then in patches of every size."""
    total, out = 0, [0, 0, 0]
    for (a, b, c), *has in PLACES:
        w = np.exp(-((u - a) ** 2 + (y - b) ** 2 + (z - c) ** 2) / .34 ** 2) + 1e-4 / (.05 + (u - a) ** 2 + (y - b) ** 2 + (z - c) ** 2)
        total = total + w
        out = [o + w * h for o, h in zip(out, has)]
    mel, blood, oxygen = (o / total for o in out)
    P = P.astype(np.float32)
    patch, blot, vein, speck = fbm(P, .40, 2, 71), fbm(P, .13, 3, 72), fbm(P, .050, 3, 73), fbm(P, .020, 2, 74)
    ruddy = np.exp(-((u - .85) ** 2 + (y - 1.2) ** 2) / .5 ** 2) + np.exp(-(u ** 2 + (y - 1.15) ** 2) / .4 ** 2)
    blood = blood * np.exp(.30 * patch + (.34 + .20 * ruddy) * blot + (.34 + .24 * ruddy) * vein + .20 * speck)
    mel = mel * np.exp(.16 * fbm(P, .34, 3, 75) + .24 * fbm(P, .10, 3, 76) + .20 * fbm(P, .034, 2, 77))
    return mel / 100, blood / 100, np.clip(oxygen + .06 * fbm(P, .22, 2, 78), .3, .95)


def colour(mel, blood, oxygen):
    """`reflect` for millions of places, read from a table."""
    ax = [np.exp(np.linspace(LEAST[k], MOST[k], STEPS)) for k in range(2)]
    table = np.stack([reflect(*np.meshgrid(ax[0], ax[1], indexing='ij'), np.full((STEPS, STEPS), o)) for o in (.3, .62, .95)]).astype(np.float32)
    g = [np.clip((np.log(np.maximum(v, 1e-5)) - LEAST[k]) / (MOST[k] - LEAST[k]), 0, .9999) * (STEPS - 1) for k, v in enumerate((mel, blood))]
    h = np.where(oxygen < .62, (oxygen - .3) / .32, 1 + (oxygen - .62) / .33).clip(0, 1.9999)
    i, j, k = (v.astype(int) for v in (*g, h))
    a, b, c = (v - n for v, n in zip((*g, h), (i, j, k)))
    out = 0
    for q in range(8):
        d = q & 1, q >> 1 & 1, q >> 2
        w = np.where(d[0], a, 1 - a) * np.where(d[1], b, 1 - b) * np.where(d[2], c, 1 - c)
        out = out + w[..., None].astype(np.float32) * table[k + d[2], i + d[0], j + d[1]]
    return out


def cells(p, size, seed=0):
    """How far a place is from the border of its cell, 0 on the line, about 1 in the middle: skin's own little fields."""
    q = p / size + seed * 7.13
    q = q + .22 * np.stack([noise(p, size * 2.3, seed + 90 + k) for k in range(3)], -1)
    i = np.floor(q - .5)
    near, next_ = np.full(len(q), 9., np.float32), np.full(len(q), 9., np.float32)
    for c in range(8):
        n = i + [c & 1, c >> 1 & 1, c >> 2]
        jit = np.stack([hash3(n + s) for s in ([0, 0, 0], [37, 11, 5], [7, 53, 29])], -1)
        d = np.linalg.norm(q - n - .15 - .7 * jit, axis=1)
        next_ = np.where(d < near, near, np.minimum(next_, d))
        near = np.minimum(near, d)
    return np.clip((next_ - near) * 2.2, 0, 1).astype(np.float32)
