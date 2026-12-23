"""Lay outlines of the finished cat over real cats.

  /Applications/Blender.app/Contents/Resources/4.4/python/bin/python3.11 measure.py face OUT.jpg SHOT.jpg nx,ny ex,ey
  ... measure.py body OUT.jpg SHOT.jpg

A SHOT is the study page seen from her left (she faces left) from far off, on a
magenta ground, without floor and whiskers. nx,ny is the tip of the nose and
ex,ey the middle of the visible eye, in pixels. The photographs and their
cut-outs (cutout.swift makes them with macOS Vision) stay out of git, in
../../lucy/local/references/commons; photos.md says where they come from.
"""
import os
import sys
import numpy as np
import OpenImageIO as oiio
from OpenImageIO import ImageBuf

PHOTOS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../lucy/local/references/commons')
# Heads: crop (fractions), mirrored, then nose and eye in that crop scaled to 500 px across.
HEADS = {'000': ((.4, 0, 1, 1), 1, (122, 365), (183, 300)), '010': ((.1, 0, .75, 1), 1, (48, 310), (127, 228)), '016': ((.25, 0, 1, 1), 0, (36, 272), (158, 203)), '029': ((0, 0, .75, 1), 1, (53, 240), (200, 110)),
         '037': ((.35, 0, 1, 1), 0, (28, 329), (170, 194)), '009': ((.2, .1, 1, .8), 0, (77, 269), (143, 206)), '032': ((0, .1, 1, .75), 0, (58, 350), (208, 289))}
# Bodies: mirrored, then breast, buttock and height of the back midway, on the cut-out scaled to 640 px across.
BODIES = {'walking_046': (1, 118, 628, 220), 'standing_002': (0, 110, 585, 30), 'walking_023': (0, 115, 517, 66), 'own_im': (0, 100, 512, 26), 'walking_008': (0, 85, 462, 8)}
COLOURS = [(.55, .7, .95), (.95, .7, .5), (.6, .85, .6), (.85, .6, .85), (.7, .7, .4), (.5, .8, .85), (.8, .55, .55)]
LEVEL = np.radians(44)                          # the eye lies this far above the nose in a level head


def read(path):
    return ImageBuf(path).get_pixels(oiio.FLOAT)


def edges(m):
    b = np.pad(m > .5, 1)
    e = b & ~(np.roll(b, 1, 0) & np.roll(b, -1, 0) & np.roll(b, 1, 1) & np.roll(b, -1, 1))
    y, x = np.nonzero(e)
    return np.stack([x, y], 1) - 1.


def face(p, nose, eye):
    v = np.subtract(eye, nose, dtype=float)
    long, turn = np.hypot(*v), LEVEL - np.arctan2(-v[1], v[0])
    q = (p - nose) / long * (1, -1)
    c, s = np.cos(turn), np.sin(turn)
    return np.stack([q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c], 1)


def real_head(k):
    crop, flip, nose, eye = HEADS[k]
    m = read(f'{PHOTOS}/headside_{k}.mask.png')[..., 0]
    x0, y0, x1, y1 = (int(f * n) for f, n in zip(crop, (m.shape[1], m.shape[0]) * 2))
    m = m[y0:y1, x0:x1][:, ::-1 if flip else 1]
    return face(edges(m), np.multiply(nose, m.shape[1] / 500), np.multiply(eye, m.shape[1] / 500))


def real_body(k):
    flip, a, b, y = BODIES[k]
    m = read(f'{PHOTOS}/{k}.mask.png')[..., 0]
    Y, X = np.nonzero(m > .5)
    m = m[max(0, Y.min() - 2):Y.max() + 3, X.min():X.max() + 1][:, ::-1 if flip else 1]
    return (edges(m) * 640 / m.shape[1] - (a, y)) / (b - a) * (1, -1)


def body(m):
    """Body length, breast to buttock, is 1; the middle of the back is the origin's height."""
    H, W = m.shape
    ground = np.nonzero(m)[0].max()
    top = ground - int(.155 * W)
    breast = min(np.nonzero(m[r])[0].min() for r in range(top - int(.06 * W), top - int(.015 * W)))
    rump = max(np.nonzero(m[r])[0].max() for r in range(top - int(.10 * W), top - int(.04 * W)))
    c = np.nonzero(m[:, (breast + rump) // 2])[0]
    print('depth of the trunk %.3f, height of the back %.3f body lengths' % ((c.max() - c.min()) / (rump - breast), (ground - c.min()) / (rump - breast)))
    return (edges(m) - (breast, c.min())) / (rump - breast) * (1, -1)


def draw(sets, path, span, size=950):
    k = size / (span[1] - span[0])
    im = np.ones((int((span[3] - span[2]) * k), size, 3), np.float32)
    for p, colour, w in sets:
        X, Y = ((p[:, 0] - span[0]) * k).astype(int), ((span[3] - p[:, 1]) * k).astype(int)
        for dx in range(-w, w + 1):
            for dy in range(-w, w + 1):
                on = (X + dx >= 0) & (X + dx < size) & (Y + dy >= 0) & (Y + dy < len(im))
                im[Y[on] + dy, X[on] + dx] = colour
    ImageBuf(np.ascontiguousarray(im)).write(path, 'uint8')


if __name__ == '__main__':
    kind, out, shot = sys.argv[1:4]
    m = np.abs(read(shot)[..., :3] - (1, 0, 1)).sum(2) > .55
    if kind == 'body':
        draw([(real_body(k), c, 1) for k, c in zip(BODIES, COLOURS)] + [(body(m), (0, 0, 0), 1)], out, (-.42, 1.30, -.98, .95))
    else:
        nose, eye = (tuple(map(float, a.split(','))) for a in sys.argv[4:6])
        heads, hers = [real_head(k) for k in HEADS], face(edges(m), nose, eye)
        ys = np.linspace(-.6, 1.9, 40)                     # from the chin to the foot of the ears
        front = lambda q: np.array([q[(np.abs(q[:, 1] - y) < .05) & (q[:, 0] < 1.8), 0].min(initial=np.inf) for y in ys])
        a = np.where(np.isinf(r := np.array([front(q) for q in heads])), np.nan, r)
        off, mid = front(hers), np.nanmedian(a, 0)
        other = np.mean([np.nanmean(np.abs(a[i] - np.nanmedian(np.delete(a, i, 0), 0))) for i in range(len(a))])
        print('off the middle of the photographs: mean %.3f, worst %.3f (one real cat against the rest: %.3f)' % (np.nanmean(np.abs(off - mid)), np.nanmax(np.abs(off - mid)), other))
        draw([(q, c, 1) for q, c in zip(heads, COLOURS)] + [(hers, (0, 0, 0), 2)], out, (-.4, 2.6, -1.6, 2.4), 700)
