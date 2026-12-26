"""Shapes to public/assets/obs/wall/wall.bin, inside Blender. --shade also bakes how closed-in every point is.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/near-wall/build/build.py -- WORK [--shade | --check]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import wall                                             # first: it adds its finishes to the shared kit
import common
import kit
import pack
from kit import box, move, turn

REACH = .75


def room():
    """Deck, ceiling and the hull's dark inside while the shade is baked."""
    b = kit.Body('room', common.FINE, 9)
    for (w, h, d), at in (((8, .10, 3), (0, -.050, 2.1)), ((8, .10, 3), (0, 3.350, 2.1)), ((8, 3.6, .05), (0, 1.6, -.30))):
        b.add(box(w, h, d, .004, base=True), 'girder', move(*at))
    return b


def beside(name):
    """What stands round a piece while its shade is baked."""
    if name in ('wallPipes', 'wallService', 'wallMonitor'):
        y = 1.503 if name == 'wallPipes' else 1.54
        return [('wallPipework', move(0, -y, 0))]
    ribs = [('wallRib', move(s * .76, 0, 0)) for s in (-1, 1)]
    if name == 'wallRib':
        return [('room', np.eye(4)), ('wallPipework', move(-.76, 0, 0)), ('wallHatch', move(.76, 0, 0))]
    if name.startswith(('wallEnd', 'wallPost')):
        side = 'Left' if name.endswith('Left') else 'Right'
        return [('room', np.eye(4)), ('wallRib', np.eye(4)), (('wallPost' if 'End' in name else 'wallEnd') + side, np.eye(4))]
    return [('room', np.eye(4)), *ribs]


def scene(named):
    return [(n, beside(n)) for n in named if n != 'room']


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
    bodies = wall.bodies(work)[0]
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    if '--check' in args:
        import joints
        named, bad = {b.name: b for b in bodies}, len(turned)
        print('inside out:', len(turned), turned[:10])
        I = np.eye(4)
        for name, others in [(n, []) for n in named if n not in ('wallRib', 'wallEndLeft', 'wallEndRight', 'wallPostLeft', 'wallPostRight', 'wallPostLock')] + [('wallRib', []), ('wallEndLeft', ['wallRib']), ('wallEndRight', ['wallRib']), *((n, []) for n in ('wallPostLeft', 'wallPostRight', 'wallPostLock'))]:
            parts, report = joints.loose([(named[n], I) for n in (name, *others)], .006)
            print(f'{name}: {parts} parts, {len(report)} not joined')
            for n, who, lo, hi, near in report[:12]:
                print('   ', n, 'part(s)', who, lo, hi, 'nearest', near)
            bad += len(report)
        print('faults', bad)
        sys.exit(1 if bad else 0)
    kept = os.path.join(work, 'wall-shade.npz')
    if '--shade' in args:
        import shade
        shades = {name: .26 + .74 * value ** .55 for name, value in shade.bake([*bodies, room()], sys.modules['__main__'], 64).items()}
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/wall')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'wall.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
