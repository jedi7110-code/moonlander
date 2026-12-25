"""Shapes to public/assets/obs/rooms/rooms.bin, inside Blender. --shade also bakes how closed-in every point is (Cycles).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/rooms/build/build.py -- WORK [--shade | --check] [--from=seats,kitchen  (check these files only)]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rooms                                            # first: it adds its finishes to the shared kit
import kit
import pack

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
    some = next((a[7:].split(',') for a in args if a.startswith('--from=')), None)
    bodies = rooms.bodies(some or rooms.MODULES)
    assert not some or '--check' in args, 'the file needs every piece'
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    if '--check' in args:
        import joints
        parts, report = joints.loose([(rooms.standins(), np.eye(4)), *rooms.placed(bodies)], .004)
        print('inside out:', len(turned), turned[:10], f'\n{parts} parts, {len(report)} not joined')
        for n, name, lo, hi, near in report[:30]:
            print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
        sys.exit(1 if turned or report else 0)
    kept = os.path.join(work, 'rooms-shade.npz')
    if '--shade' in args:
        import shade
        shades = {name: rooms.shaded(name, value) for name, value in shade.bake([*bodies, rooms.surroundings()], rooms).items()}
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/rooms')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'rooms.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
