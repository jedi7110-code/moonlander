"""Nothing floats, and no shape is inside out.

  Blender -b --factory-startup --python studies/stair-tower/build/check.py
"""
import os
import sys
import numpy as np
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shop
import kit
import tower
import joints

I, turned = np.eye(4), []
plain = kit.Body.add


def watched(self, shape, finish='steel', at=None, *args, **more):
    p, faces, _ = shape
    volume, open_edges, _ = kit.check(shape)
    if volume < -1e-9 and open_edges == 0:
        turned.append((self.name, finish, len(faces), np.round(np.asarray(p if at is None else np.asarray(p) @ at[:3, :3].T + at[:3, 3]).mean(0), 2).tolist()))
    return plain(self, shape, finish, at, *args, **more)


if __name__ == '__main__':
    kit.Body.add = watched
    made = {b.name: b for b in tower.bodies()}
    print('inside out:', len(turned), turned[:12])
    bad = len(turned)
    for title, names in (('left tower', ('base', 'leftMiddle', 'leftTop', 'dressLeft')), ('right tower', ('base', 'rightTop', 'dressRight'))):
        parts, report = joints.loose([(made[n], I) for n in names], .006)
        print(f'{title}: {parts} parts, {len(report)} not joined')
        for n, name, lo, hi, near in report[:30]:
            print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
        bad += len(report)
    sys.exit(1 if bad else 0)
