"""The grain of the sofa's leather: one small sheet that repeats without a seam. Red and green: slope, blue: height.

  Blender -b --factory-startup --python studies/fittings/build/leather.py -- [OUT.webp]
"""
import os
import sys
import numpy as np
SIZE, CELLS = 512, 52                                    # the sheet is laid 20 cm wide: pebbles of just under 4 mm


def pebbles(cells, seed, stretch=0.):
    """Distance to the nearest furrow between irregular cells, on a sheet that repeats."""
    rng = np.random.default_rng(seed)
    jx, jy, tall = rng.uniform(.08, .92, (cells, cells)), rng.uniform(.08, .92, (cells, cells)), rng.uniform(.55, 1, (cells, cells))
    g = (np.arange(SIZE) + .5) / SIZE * cells
    x, y = np.meshgrid(g, g)
    cx, cy = np.floor(x).astype(int), np.floor(y).astype(int)
    first, second, high = np.full(x.shape, 9.), np.full(x.shape, 9.), np.zeros(x.shape)
    for i in range(-2, 3):
        for j in range(-2, 3):
            u, v = (cx + i) % cells, (cy + j) % cells
            d = np.hypot((cx + i + jx[v, u] - x), (cy + j + jy[v, u] - y) * (1 + stretch))
            near = d < first
            second = np.where(near, first, np.minimum(second, d))
            high = np.where(near, tall[v, u], high)
            first = np.where(near, d, first)
    edge = np.clip((second - first) / .42, 0, 1)
    return edge * edge * (3 - 2 * edge) * high


def smooth(seed, scale):
    """Periodic soft noise, features about `scale` of the sheet."""
    f = np.hypot(np.fft.fftfreq(SIZE)[:, None], np.fft.rfftfreq(SIZE)[None]) * SIZE * scale
    n = np.fft.irfft2(np.fft.rfft2(np.random.default_rng(seed).standard_normal((SIZE, SIZE))) * np.exp(-(f - 1) ** 2 * 2), (SIZE, SIZE))
    return n / n.std()


def sheet():
    swell = smooth(3, .30)
    grain = pebbles(CELLS, 1) * (.80 + .16 * swell) + .30 * pebbles(17, 2, .5)
    crease = np.exp(-(smooth(5, .22) / .10) ** 2) * np.clip(.55 + .5 * smooth(6, .5), 0, 1)       # fine lines where it was bent
    h = grain - .55 * crease + .10 * smooth(8, .012)
    h = (h - h.min()) / np.ptp(h)
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.6, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.6
    n = np.sqrt(1 + dx * dx + dy * dy)
    return np.stack([.5 - dx / n / 2, .5 - dy / n / 2, h], 2)


if __name__ == '__main__':
    import bpy
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = args[0] if args and args[0].endswith('.webp') else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/obs/fittings/leather.webp')
    px = np.ones((SIZE, SIZE, 4), np.float32)
    px[..., :3] = sheet()
    image = bpy.data.images.new('leather', SIZE, SIZE, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(px[::-1].ravel())
    image.file_format, image.filepath_raw = 'WEBP', os.path.abspath(out)
    image.save(quality=86)
    print('leather', os.path.getsize(out) // 1024, 'KB')
