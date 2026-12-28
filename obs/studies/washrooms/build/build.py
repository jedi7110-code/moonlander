"""Shapes to public/assets/obs/wash/wash.bin, inside Blender. --shade also bakes how closed-in every point is.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 3 --python studies/washrooms/build/build.py -- WORK [--shade | --check]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import wash                                             # first: it adds its finishes to the shared kit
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
                p = np.asarray(shape[0], float)
                p = p if at is None else p @ at[:3, :3].T + at[:3, 3]
                turned.append((self.name, finish, len(shape[1]), p.mean(0).round(2).tolist()))
            return plain(self, shape, finish, at, *more, **kw)
        kit.Body.add = watched
    # (--check 0, 1 or 2: one of the three alone, so that they can run side by side)
    one = args[args.index('--check') + 1:] if '--check' in args else []
    bodies = [make() for make in ([wash.shower, wash.toilet, wash.ring][int(one[0])],)] if one else wash.bodies()
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    if '--check' in args:
        import joints
        bad = len(turned)
        print('inside out:', len(turned), turned[:12])
        for b in bodies:                                # each room has to hold together by itself
            parts, report = joints.loose([(b, np.eye(4)), (wash.company(), np.eye(4))], .0035, .06)
            print(f'{b.name}: {parts} parts, {len(report)} not joined')
            for n, name, lo, hi, near in report[:30]:
                print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
            bad += len(report)
        print('faults', bad)
        sys.exit(1 if bad else 0)
    kept = os.path.join(work, 'wash-shade.npz')
    if '--shade' in args:
        import shade
        shades = {name: .30 + .70 * value ** .52 for name, value in shade.bake([*bodies, wash.company()], wash).items()}
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/wash')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'wash.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
