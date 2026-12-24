"""Shapes to public/assets/obs/deck/frame.bin, inside Blender. --shade also bakes how closed-in every point is (Cycles).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/deck-frame/build/build.py -- WORK [--shade | --check]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import frame                                            # first: it adds its finishes to the shared kit
import kit
import pack


def inside_out():
    turned, plain = [], kit.Body.add

    def watched(self, shape, finish='steel', at=None, *args, **more):
        volume, open_edges, _ = kit.check(shape)
        if volume < -1e-9 and open_edges == 0:
            turned.append((self.name, finish, len(shape[1])))
        return plain(self, shape, finish, at, *args, **more)
    kit.Body.add = watched
    return turned


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    t0, work = time.time(), args[0]
    turned = inside_out() if '--check' in args else None
    bodies = frame.bodies()
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, sum(b.triangles() for b in bodies), flush=True)
    if '--count' in args:
        import collections
        for b in bodies:
            tally = collections.Counter()
            for f, k in zip(b.faces, b.finish):
                tally[kit.NAMES[k]] += len(f) - 2
            print(b.name, tally.most_common(6))
        sys.exit()
    if '--check' in args:
        import joints
        parts, report = joints.loose([(b, np.eye(4)) for b in [frame.standins(), *bodies]], .006)
        print('inside out:', len(turned), turned[:10])
        print(f'{parts} parts, {len(report)} not joined')
        for n, name, lo, hi, near in report[:40]:
            print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
        sys.exit(1 if turned or report else 0)
    kept = os.path.join(work, 'frame-shade.npz')
    if '--shade' in args:
        import shade
        shades = {name: value ** .62 for name, value in shade.bake(bodies, frame).items()}
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/deck')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'frame.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
