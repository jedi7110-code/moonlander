"""How the folds of the trousers catch the light, and where the cloth is rubbed pale: a picture on the flat pattern.

  python3 studies/clothes/creases.py WORK            -> public/assets/obs/milo/trouser-creases.webp

The folds themselves are in the cloth: drape.py lets it fall, WORK/trousers.npz holds it. But the cabin is lit from all sides,
and there even a deep fold hardly shows. So the slopes of those same folds are written down on the pattern, and
src/obs/trouser-creases.js paints them lighter where they turn up to the lamps and darker where they turn down. It is made anew
whenever the trousers are.
Four pieces side by side: front left, front right, back left, back right. Red and green: how steeply the cloth rises to u (out
from the inseam's side) and to y (up). Blue: rubbed pale on what stands out, dark in the hollows.
"""
import os
import struct
import subprocess
import sys
import zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('CREASES_OUT') or os.path.join(HERE, '../../public/assets/obs/milo/trouser-creases.webp')
SIZE = 1024                                               # both ways
TOP, LOW = .05, -1.01                                     # heights of the pattern the picture covers, 0 under the waistband
FRONT, BACK = (.53, .89), (1.05, 1.54)                    # and breadths, as in src/obs/trouser-creases.js
KNEE = -.505
STEEP = .8                                                # the slope that fills a colour


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(x, seed):
    """Smooth, about -1 to 1, one bend to a unit."""
    r = np.random.default_rng(seed).uniform(-1, 1, 64)
    i = np.floor(x).astype(int)
    f = x - i
    f = f * f * (3 - 2 * f)
    return r[i % 64] * (1 - f) + r[(i + 1) % 64] * f


def folds(work):
    """How far each point of the draped cloth stands out from the leg it would be without folds, in metres."""
    z = np.load(os.path.join(work, 'trousers.npz'), allow_pickle=True)
    x, f = z['pose_rest'], z['tris']
    e = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
    a, b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
    n = len(x)
    deg = np.maximum(np.bincount(a, minlength=n), 1)

    def even(v, turns):
        v = v.reshape(n, -1)
        for _ in range(turns):
            v = v + (np.stack([np.bincount(a, v[b, k], n) for k in range(v.shape[1])], 1) / deg[:, None] - v) * .5
        return v
    m = np.cross(x[f[:, 1]] - x[f[:, 0]], x[f[:, 2]] - x[f[:, 0]])
    leg = even(x, 60)                                      # folds of up to a hand's breadth evened out
    out = np.zeros_like(x)
    m = np.cross(leg[f[:, 1]] - leg[f[:, 0]], leg[f[:, 2]] - leg[f[:, 0]])
    for k in range(3):
        np.add.at(out, f[:, k], m)
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)
    high = ((x - leg) * out).sum(1)
    high = high - even(high, 90)[:, 0]                     # (evening a round leg out draws it in all over: that is no fold)
    names = z['names'][z['piece']]
    return high[z['to']], np.abs(z['flat'][:, 0]), z['flat'][:, 1], z['cut'], names


def piece(work, name, span, seed):
    high, u, y, cut, names = work
    width = round(SIZE * (span[1] - span[0]) / (2 * (FRONT[1] - FRONT[0] + BACK[1] - BACK[0])))
    du, dy = (span[1] - span[0]) / width, (LOW - TOP) / SIZE
    a, known = np.zeros((SIZE, width)), np.zeros((SIZE, width), bool)
    for t in cut[names[cut[:, 0]] == name]:
        p = np.stack([(u[t] - span[0]) / du - .5, (y[t] - TOP) / dy - .5], 1)
        lo, hi = np.maximum(np.floor(p.min(0)).astype(int), 0), np.minimum(np.ceil(p.max(0)).astype(int) + 1, [width, SIZE])
        if (hi <= lo).any():
            continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
        d0, d1 = p[1] - p[0], p[2] - p[0]
        den = d0[0] * d1[1] - d1[0] * d0[1]
        if abs(den) < 1e-9:
            continue
        qx, qy = gx - p[0, 0], gy - p[0, 1]
        v, w = (qx * d1[1] - d1[0] * qy) / den, (d0[0] * qy - qx * d0[1]) / den
        on = (v >= -.02) & (w >= -.02) & (v + w <= 1.02)
        a[gy[on], gx[on]] = (high[t[0]] * (1 - v - w) + high[t[1]] * v + high[t[2]] * w)[on]
        known[gy[on], gx[on]] = True
    for _ in range(40):                                    # carried on a little past the seams
        edge = ~known
        s, c = np.zeros_like(a), np.zeros_like(a)
        for ax, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            r = np.roll(known, step, ax)
            s += np.where(r, np.roll(a, step, ax), 0)
            c += r
        new = edge & (c > 0)
        a[new] = s[new] / c[new]
        known |= new
    a = soft(a, 5.)                                        # (the triangles are 15 mm wide: their edges are not to show)
    U, Y = np.meshgrid(span[0] + (np.arange(width) + .5) * du, TOP + (np.arange(SIZE) + .5) * dy)
    blot = noise(U / .021 + seed, 77) * noise(Y / .024 + seed, 78) + .6 * noise((U + .6 * Y) / .011, 79) * noise((Y - .5 * U) / .012, 80)
    rub = lambda cu, cy, ru, ry, much: much * (1 + .28 * blot) * np.exp(-np.abs((U - cu) / ru) ** 2.2 - np.abs((Y - cy) / ry) ** 2.2)
    tone = np.tanh(a / .0042)
    tone = np.where(tone > 0, .35, .6) * tone
    if name.startswith('front'):
        tone = tone + rub(.715, KNEE, .080, .105, .42) + rub(.705, -.300, .070, .120, .14)
    else:
        tone = tone + rub(1.350, -.160, .095, .085, .22)
    return np.stack([np.gradient(a, du, axis=1), np.gradient(a, dy, axis=0)], -1), np.tanh(tone)


def soft(a, wide):
    n = int(3 * wide) + 1
    k = np.exp(-(np.arange(-n, n + 1) / wide) ** 2 / 2)
    k /= k.sum()
    a = np.pad(a, n, mode='edge')
    a = np.apply_along_axis(np.convolve, 0, a, k, 'valid')
    return np.apply_along_axis(np.convolve, 1, a, k, 'valid')


def png(path, a):
    a = np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
    rows = b''.join(b'\0' + r.tobytes() for r in a)
    part = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>2I5B', a.shape[1], a.shape[0], 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(rows, 6)) + part(b'IEND', b''))


if __name__ == '__main__':
    work = sys.argv[1]
    cloth = folds(work)
    made = [piece(cloth, n, s, k) for k, (n, s) in enumerate((('frontR', FRONT), ('frontL', FRONT), ('seatR', BACK), ('seatL', BACK)))]
    slope, tone = np.concatenate([m[0] for m in made], 1), np.concatenate([m[1] for m in made], 1)
    print('folds up to %.1f mm, slopes up to %.2f' % (np.abs(cloth[0]).max() * 1000, np.abs(slope).max()))
    a = np.concatenate([np.clip(slope / STEEP, -1, 1), tone[..., None]], -1) * .5 + .5
    a += np.random.default_rng(1).uniform(-.5, .5, a.shape) / 255 * (np.abs(a - .5) > .002)   # (or gentle slopes show their steps as rings)
    path = os.path.join(work, 'trouser-creases.png')
    png(path, a)
    subprocess.run(['cwebp', '-quiet', '-near_lossless', '60', '-m', '6', path, '-o', OUT], check=True)
    print(os.path.getsize(OUT), 'bytes')
