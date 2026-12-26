"""Woven cotton for what hangs, lies folded or is thrown in a bin. Red and green: slope, blue: height. Repeats without a seam.

  Blender -b --factory-startup --python studies/fittings/build/weave.py
"""
import os
import sys
import numpy as np
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from leather import SIZE, smooth
YARNS = 64                                               # the sheet is laid 6 cm wide: yarns of just under a millimetre


def sheet():
    g = (np.arange(SIZE) + .5) / SIZE * YARNS
    x, y = np.meshgrid(g, g)
    x, y = x + .10 * smooth(2, .10), y + .10 * smooth(3, .10)
    over = (np.floor(x).astype(int) + np.floor(y).astype(int)) % 2 == 0
    fx, fy = x % 1 - .5, y % 1 - .5
    warp = np.sqrt(np.clip(1 - (fx / .52) ** 2, 0, 1)) * (.62 + .38 * np.cos(fy * np.pi))
    weft = np.sqrt(np.clip(1 - (fy / .52) ** 2, 0, 1)) * (.62 + .38 * np.cos(fx * np.pi))
    h = np.where(over, warp, weft)
    h = h * (1 + .10 * smooth(5, .03)) + .16 * smooth(7, .008) * .35 + .10 * smooth(9, .2)
    h = np.clip((h - np.percentile(h, .5)) / (np.percentile(h, 99.5) - np.percentile(h, .5)), 0, 1)
    dx, dy = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 1.7, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 1.7
    n = np.sqrt(1 + dx * dx + dy * dy)
    return np.stack([.5 - dx / n / 2, .5 - dy / n / 2, h], 2)


if __name__ == '__main__':
    import bpy
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/obs/fittings/weave.webp')
    px = np.ones((SIZE, SIZE, 4), np.float32)
    px[..., :3] = sheet()
    image = bpy.data.images.new('weave', SIZE, SIZE, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(px[::-1].ravel())
    image.file_format, image.filepath_raw = 'WEBP', os.path.abspath(out)
    image.save(quality=80)
    print('weave', os.path.getsize(out) // 1024, 'KB')
