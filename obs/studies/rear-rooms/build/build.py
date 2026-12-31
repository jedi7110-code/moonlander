"""Shapes to public/assets/obs/rear/rear.bin, inside Blender. First hang the clothes: drape.py. --shade also bakes how closed-in every point is.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/rear-rooms/build/build.py -- WORK [--shade | --check]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import common                                           # first: it adds its finishes to the shared kit
import kit
import pack
import ops
import laundry
import stores
import gate
from kit import box, move, turn

REACH = .75
PRINTS = ('printSweat', 'patchLeft', 'patchRight')
VANITY = move(-.86, .11, -3.22) @ turn('y', 90)          # VANITY in src/obs/grooming.js
DOORS = [move(-.46 - .28, .14 + i * .94 + .36, -4.72 + .425) for i in (0, 1)]


def beside(name):
    """What stands round a piece while its shade is baked."""
    I = np.eye(4)
    rooms = {'1': [('rearRoom1', I), ('rearRoom1Fit', I)], '2': [('rearRoom2', I), ('rearRoom2Fit', I), ('rearRoom2Cloth', I), ('vanity', VANITY)], '3': [('rearRoom3', I), ('rearRoom3Fit', I), ('rearRoom3Cloth', I)]}
    if name.startswith('rearRoom'):
        return [(n, m) for n, m in rooms[name[8]] if n != name]
    if name == 'gateFrame':
        return [('rearRoom1', I)]
    if name == 'vanity':
        return [(n, np.linalg.inv(VANITY) @ m) for n, m in rooms['2'] if n == 'rearRoom2']
    return []


def scene(named):
    return [(n, beside(n)) for n in named if n not in PRINTS]


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    t0, work, turned = time.time(), args[0], []
    if '--check' in args:
        plain = kit.Body.add

        def watched(self, shape, finish='steel', at=None, *more, **kw):
            volume, open_edges, _ = kit.check(shape)
            if volume < -1e-9 and open_edges == 0:
                turned.append((self.name, finish, len(shape[1])))
            return plain(self, shape, finish, at, *more, **kw)
        kit.Body.add = watched
    bodies = [b for module in (ops, laundry, stores, gate) for b in module.bodies(work)[0]]
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    if '--check' in args:
        import joints
        hull = kit.Body('hull', common.FINE, 9)
        for w, h, d, x, y, z in ((2.6, .10, 4.0, 0, .060, -3.75), (2.6, .10, 4.0, 0, 2.735, -3.75), (.10, 2.9, 4.0, -1.165, 1.4, -3.75), (.10, 2.9, 4.0, 1.165, 1.4, -3.75), (.7, 2.9, .10, -1.0, 1.4, -5.62), (.7, 2.9, .10, 1.0, 1.4, -5.62), (2.6, .9, .10, 0, .5, -5.62)):
            hull.add(box(w, h, d, .004, base=True), 'girder', move(x, y, z))
        named, bad = {b.name: b for b in bodies}, len(turned)
        print('inside out:', len(turned), turned[:10])
        for k in '123':
            here = [(hull, np.eye(4)), *[(b, np.eye(4)) for b in bodies if b.name.startswith('rearRoom' + k)]]
            if k == '2':
                here += [(named['vanity'], VANITY)]
            parts, report = joints.loose(here, .006)
            print(f'room {k}: {parts} parts, {len(report)} not joined')
            for n, name, lo, hi, near in report[:16]:
                print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
            bad += len(report)
        parts, report = joints.loose([(named['gateFrame'], np.eye(4))], .006)
        print(f'gate: {parts} parts, {len(report)} not joined', report[:6])
        bad += len(report)
        print('faults', bad)
        sys.exit(1 if bad else 0)
    kept = os.path.join(work, 'rear-shade.npz')
    if '--shade' in args:
        import shade
        shades = {name: .26 + .74 * value ** .55 for name, value in shade.bake(bodies, sys.modules['__main__'], 64).items()}
        for b in bodies:                                 # polished sheet: shade darkens it a little and brings no dirt
            for start, end in getattr(b, 'bright', ()):
                shades[b.name][start:end] = .82 + .18 * shades[b.name][start:end]
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/rear')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'rear.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
