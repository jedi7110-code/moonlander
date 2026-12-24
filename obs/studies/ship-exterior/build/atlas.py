"""The one sheet of surface detail both craft share: 2048 px across = 10.67 m of ship (5.33 m of lander).

Everything is drawn as a height field in millimetres; the normal map, the shading of the grooves,
where dirt settles and where paint chips are all derived from that same height.

  detail.webp  R paint brightness, G dirt threshold, B chip threshold   (tint comes from the vertices)
  normal.webp  R,G surface normal, B roughness change
"""
import math
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SIZE, HEIGHT, OVER = 2048, 1280, 2
N, TALL = SIZE * OVER, HEIGHT * OVER
CELL = 256                                  # one panel design, 1.333 m of ship
M = CELL / 192                              # metres across a cell at ship scale
MM = M * 1000 / (CELL * OVER)               # millimetres per working pixel
# Rows of the sheet, in output pixels: (first, last)
BANDS = dict(paint=(256, 512), metal=(512, 768), foil=(768, 1024), tubes=(1024, 1056), flange=(1056, 1088), mesh=(1088, 1120),
             cable=(1120, 1152), hazard=(1152, 1184), fins=(1184, 1216), tread=(1216, 1248), wrap=(1248, 1280))
DESIGNS = ['grid', 'ribs', 'ribs2', 'plain', 'cross', 'louvre', 'hatch', 'door']


POOL, FIELDS = ThreadPoolExecutor(8), {}


def noise(shape, scale, seed, octaves=4, gain=.5, stretch=(1, 1)):
    """Periodic noise from filtered white noise; `scale` is the largest feature in pixels."""
    return FIELDS.pop(seed).result() if seed in FIELDS else field(shape, scale, seed, octaves, gain, stretch)


def prepare():
    for seed, args in {3: (700, 2), 5: (5, 2), 7: (60, 4, .7, (.04, 1)), 8: (90, 4, .7, (.05, 1)), 20: (330, 1), 21: (170, 1), 22: (84, 1), 23: (40, 1),
                       41: (24, 3), 50: (26, 5, .75), 51: (340, 5, .62), 52: (260, 4, .6, (.12, 1)), 60: (34, 5, .85), 61: (210, 3)}.items():
        FIELDS[seed] = POOL.submit(field, (TALL, N), args[0], seed, *args[1:])


def field(shape, scale, seed, octaves=4, gain=.5, stretch=(1, 1)):
    rng, out = np.random.default_rng(seed), np.zeros(shape, np.float32)
    fy, fx = np.fft.fftfreq(shape[0])[:, None] * stretch[1], np.fft.rfftfreq(shape[1])[None] * stretch[0]
    f = np.sqrt(fx * fx + fy * fy)
    for o in range(octaves):
        c = 1 / (scale / 2 ** o)
        band = np.exp(-((f - c) / (c * .55)) ** 2)
        layer = np.fft.irfft2(np.fft.rfft2(rng.standard_normal(shape)) * band, shape)
        out += (gain ** o * layer / layer.std()).astype(np.float32)
    return out / out.std()


def blur(a, r):
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (math.pi * r) ** 2 * (fx * fx + fy * fy)), a.shape).astype(np.float32)


step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


class Panel:
    """One cell in millimetres, origin at its middle."""
    W = M * 1000

    def __init__(self, seed):
        k = (np.arange(CELL * OVER) + .5) * MM - self.W / 2
        self.x, self.y = np.meshgrid(k, k)
        self.h = np.zeros_like(self.x, np.float32)
        self.dark = np.zeros_like(self.h)
        self.rough = np.zeros_like(self.h)
        self.rng = np.random.default_rng(seed)

    def box(self, w, h, r=40, at=(0, 0)):
        """Signed distance to a rounded rectangle (negative inside)."""
        qx, qy = np.abs(self.x - at[0]) - w / 2 + r, np.abs(self.y - at[1]) - h / 2 + r
        return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

    def line(self, a, b):
        ax, ay, bx, by = *a, *b
        dx, dy = bx - ax, by - ay
        t = np.clip(((self.x - ax) * dx + (self.y - ay) * dy) / (dx * dx + dy * dy), 0, 1)
        return np.hypot(self.x - ax - t * dx, self.y - ay - t * dy)

    def groove(self, d, w=7, depth=6):
        g = 1 - step(w * .5, w * 1.1, np.abs(d))
        self.h -= depth * g
        self.dark = np.maximum(self.dark, g * .55)
        return self

    def raise_(self, d, height, slope=10):
        """Everything inside the distance field pressed up (or down)."""
        self.h += height * (1 - step(-slope, 0, d))
        return self

    def bead(self, a, b, w=26, height=9):
        d = self.line(a, b) / w
        self.h += height * np.clip(1 - d * d, 0, 1)
        return self

    def studs(self, points, r=13, height=7, slot=False):
        for px, py in points:
            d = np.hypot(self.x - px, self.y - py)
            near = d < r * 2.2
            dome = np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1)) * height
            self.h += np.where(d < r, dome * .6 + height * .4, 0) - 1.6 * np.exp(-((d - r * 1.35) / (r * .3)) ** 2) * near
            self.dark = np.maximum(self.dark, .45 * np.exp(-((d - r * 1.2) / (r * .28)) ** 2) * near)
            if slot:
                a = self.rng.random() * math.pi
                s = np.abs((self.x - px) * math.cos(a) + (self.y - py) * math.sin(a))
                self.h -= np.where((d < r * .9) & (s < 3.2), 4, 0)
        return self

    def ring_of(self, w, h, step_, inset=0):
        """Fastener positions along the edge of a rectangle."""
        a, b = w / 2 - inset, h / 2 - inset
        nx, ny = max(1, round(2 * a / step_)), max(1, round(2 * b / step_))
        return [(-a + 2 * a * i / nx, s * b) for i in range(nx + 1) for s in (-1, 1)] + [(s * a, -b + 2 * b * i / ny) for i in range(1, ny) for s in (-1, 1)]

    def edge(self, fasteners=True, spacing=167, r=13):
        # Two sheets meet on the border of the cell, so each cell draws half of the joint.
        d = self.W / 2 - np.maximum(np.abs(self.x), np.abs(self.y))
        self.h -= 5 * (1 - step(2.5, 8, d))
        self.dark = np.maximum(self.dark, .5 * (1 - step(1.5, 8, d)))
        if fasteners:
            self.studs(self.ring_of(self.W, self.W, spacing, 46), r)
        return self


def design(name, seed):
    p, W = Panel(seed), Panel.W
    q = W / 2
    if name.startswith('plain'):
        p.edge(r=13 if name == 'plain' else 11, spacing=167 if name == 'plain' else 222)
    elif name.startswith('cross'):
        # Pressed stiffeners of a shield plate: a diagonal cross that stops short of a middle boss.
        p.edge(spacing=333, r=17)
        for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            p.bead((sx * 120, sy * 120), (sx * 480, sy * 480), 30, 11)
        if name == 'cross2':
            p.raise_(p.box(230, 230, 60), 6, 14).studs([(0, 0)], 22, 8)
        else:
            p.studs([(0, 0)], 26, 9)
    elif name.startswith('ribs'):
        p.edge(spacing=222)
        for i in range(-2, 3):
            y = i * (205 if name == 'ribs' else 150)
            p.bead((-450, y), (450, y), 27, 11)
    elif name == 'door':
        d = p.box(980, 940, 90)
        p.edge(False).raise_(d, 5, 12).groove(d, 9, 9).studs(p.ring_of(980, 940, 235, 62), 19, 6, True)
        for y in (-260, 260):
            p.raise_(p.box(70, 190, 16, (-512, y)), 16, 8)
        p.groove(p.box(210, 90, 40, (330, 0)), 6, 7).raise_(p.box(190, 70, 30, (330, 0)), -14, 10)
    elif name == 'louvre':
        p.edge(spacing=222)
        d = p.box(1000, 1000, 50)
        p.groove(d, 7, 6)
        inside = d < -40
        t = np.mod(p.y + 460, 115) / 115
        p.h += np.where(inside, -26 + 34 * np.clip(t / .72, 0, 1) * (t < .78), 0)
        p.dark = np.maximum(p.dark, np.where(inside & (t > .74), .92, 0))
    elif name == 'grid':
        # Machined waffle: pockets between ribs.
        p.edge(spacing=333, r=15)
        for i in range(3):
            for j in range(3):
                p.raise_(p.box(345, 345, 60, ((i - 1) * 400, (j - 1) * 400)), -13, 16)
    elif name == 'hatch':
        d = p.box(1120, 1120, 200)
        p.edge(False).raise_(d, 13, 16).groove(d, 11, 10).studs(p.ring_of(1120, 1120, 187, 80), 17, 8)
        p.raise_(p.box(700, 700, 110), -9, 16)
        p.bead((-210, 0), (210, 0), 34, 26)
    return p


def sheet():
    prepare()
    H, dark, rough = (np.zeros((TALL, N), np.float32) for _ in range(3))
    s = CELL * OVER
    for i, name in enumerate(DESIGNS):
        p = design(name, 100 + i)
        r, c = i // 8 * s, i % 8 * s
        H[r:r + s, c:c + s], dark[r:r + s, c:c + s] = p.h, p.dark
    Y = (np.arange(TALL)[:, None] + .5) / OVER
    X = (np.arange(N)[None] + .5) / OVER
    row = lambda name: slice(BANDS[name][0] * OVER, BANDS[name][1] * OVER)
    v = lambda name: (Y[row(name)] - BANDS[name][0]) / (BANDS[name][1] - BANDS[name][0])
    paint = np.ones((TALL, N), np.float32)

    # Hand-finished sheet is never dead flat: a faint waviness that only the highlights show.
    H += noise((TALL, N), 700, 3, 2) * 1.1 * (Y < 768)
    H += noise((TALL, N), 5, 5, 2) * .10
    # Bare metal keeps the marks of the machine that turned it.
    m = row('metal')
    H[m] += noise((TALL, N), 60, 7, 4, .7, (.04, 1))[m] * .35
    paint[m] += noise((TALL, N), 90, 8, 4, .7, (.05, 1))[m] * .05
    # Thermal foil: sharp creases between facets, sewn seams and tape.
    f = row('foil')
    fold = sum(a * np.abs(noise((TALL, N), w, 20 + i, 1)[f]) for i, (w, a) in enumerate(((330, 24), (170, 13), (84, 6.5), (40, 2.6))))
    H[f] += fold * 1.25
    seam = np.abs(np.mod(X, 256) - 128)
    H[f] -= 14 * np.exp(-(seam / 3.2) ** 2)
    stitches = np.exp(-(seam / 1.6) ** 2) * (np.mod(Y[f], 9) < 5)
    H[f] += 7 * stitches
    crease = blur(H, 7)[f] - H[f]
    paint[f] = 1 - np.clip(crease / 30, -.10, .34)
    # Trims, 16.7 cm tall, made to run along u.
    t = row('tubes')
    a = np.abs(np.mod(X, 8) / 8 - .5) * 2
    H[t] = 11 * np.sqrt(np.clip(1 - a * a, 0, 1)) * np.ones_like(H[t])
    paint[t] = (.45 + .55 * step(0, .55, 1 - a)) * np.ones_like(H[t])
    t = row('flange')
    H[t] = 0
    for c in range(16, SIZE, 32):
        d = np.hypot(X - c, Y[t] - BANDS['flange'][0] - 16) * 5.2
        H[t] += 12 * step(42, 36, d) + 13 * step(27, 22, d)
        paint[t] *= 1 - .5 * np.exp(-((d - 46) / 9) ** 2)
    t = row('mesh')
    gx, gy = np.abs(np.mod(X + Y[t], 8) - 4), np.abs(np.mod(X - Y[t], 8) - 4)
    wire = np.maximum(step(2.2, 3.4, gx), step(2.2, 3.4, gy))
    H[t] = 10 * wire
    paint[t] = .22 + .78 * wire
    t = row('cable')
    a = np.abs(np.mod(v('cable') * 5, 1) - .5) * 2
    H[t] = 17 * np.sqrt(np.clip(1 - a * a, 0, 1)) * np.ones_like(H[t])
    tie = np.exp(-(np.abs(np.mod(X, 85.333) - 42) / 3) ** 4)
    H[t] = np.maximum(H[t], 19 * tie)
    paint[t] = np.where(tie > .5, 1.1, .35 + .65 * step(0, .6, 1 - a))
    t = row('hazard')
    H[t] = 0
    paint[t] = .16 + .84 * step(-.5, .5, np.abs(np.mod(X + Y[t], 32) - 16) - 8)
    t = row('fins')
    a = np.mod(X, 16) / 16
    H[t] = np.where(a < .3, 0, -30) * np.ones_like(H[t])
    paint[t] = np.where((a > .02) & (a < .28), 1, .16 + .3 * step(.3, .9, a)) * np.ones_like(H[t])
    t = row('tread')
    k = np.mod(np.floor(X / 8) + np.floor(Y[t] / 8), 2)
    ax, ay = np.mod(X, 8) - 4, np.mod(Y[t], 8) - 4
    d = np.where(k > 0, np.hypot((ax + ay) * .32, (ax - ay) * .9), np.hypot((ax - ay) * .32, (ax + ay) * .9))
    H[t] = 5 * step(1.9, 1.0, d)
    t = row('wrap')
    a = np.mod(X + Y[t] * .35, 20) / 20
    H[t] = 9 * a + 5 * noise((TALL, N), 24, 41, 3)[t] * .5
    paint[t] = .72 + .28 * step(0, .16, a)

    # From the height: normals, closed-in corners, dirt that collects low, paint that goes first on high edges.
    low = lambda a: a.reshape(HEIGHT, OVER, SIZE, OVER).mean((1, 3))
    H2 = low(H)
    mm = MM * OVER
    gx = (np.roll(H2, -1, 1) - np.roll(H2, 1, 1)) / (2 * mm)
    gy = (np.roll(H2, -1, 0) - np.roll(H2, 1, 0)) / (2 * mm)
    n = np.dstack([-gx, -gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    hollow = np.clip((blur(H, 9 * OVER / 2) - H) / 14, -1, 1)
    grain, stain, streak = noise((TALL, N), 26, 50, 5, .75), noise((TALL, N), 340, 51, 5, .62), noise((TALL, N), 260, 52, 4, .6, (.12, 1))
    bright = paint * (1 - .62 * dark) * (1 - .20 * np.clip(hollow, 0, 1)) * (1 + .012 * grain + .018 * stain)
    dirt = .5 + .085 * stain + .075 * grain + .12 * streak - .34 * np.clip(hollow, -.3, 1) - .22 * dark
    speck = noise((TALL, N), 34, 60, 5, .85)
    chip = .5 + .15 * speck + .05 * noise((TALL, N), 210, 61, 3) - .42 * np.clip(-hollow, 0, 1) + .1 * dark
    # A few long scratches and pits from dust.
    rng = np.random.default_rng(9)
    scratch = np.zeros((TALL, N), np.float32)
    for _ in range(820):
        y, x, ln, a = rng.integers(0, 768 * OVER), rng.integers(0, N), 8 + 190 * rng.random() ** 4, rng.normal(0, .5) + (math.pi / 2 if rng.random() < .2 else 0)
        k = np.arange(0, ln, .7)
        yy, xx = np.mod(y + k * math.sin(a), 768 * OVER).astype(int), np.mod(x + k * math.cos(a), N).astype(int)
        scratch[yy, xx] = np.maximum(scratch[yy, xx], rng.uniform(.25, 1))
    chip -= .3 * scratch
    bright *= 1 + .05 * scratch
    rough = .5 + .07 * stain + .05 * grain - .10 * scratch + .16 * dark
    f = row('foil')
    rough[f] = .5 + .05 * grain[f]
    detail = np.dstack([low(bright) * .8, low(dirt), low(chip)])
    normal = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, low(rough)])
    return np.clip(detail, 0, 1), np.clip(normal, 0, 1)


def save(name, image, folder, quality):
    """Portable pixmap out, WebP in."""
    ppm = os.path.join(folder, name + '.ppm')
    data = np.round(image * 255).astype(np.uint8)
    with open(ppm, 'wb') as f:
        f.write(b'P6\n%d %d\n255\n' % (image.shape[1], image.shape[0]) + data.tobytes())
    return ppm, quality


if __name__ == '__main__':
    work, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for name, image, q in zip(('detail', 'normal'), sheet(), (76, 86)):
        ppm, _ = save(name, image, work, q)
        target = os.path.join(out, f'craft-{name}.webp')
        subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '6', '-sharp_yuv', ppm, '-o', target], check=True)
        print(target, os.path.getsize(target) // 1024, 'KB')
