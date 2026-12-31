"""The berth and its blanket to files. Inside Blender: … --python studies/bunk-recess/build/build.py -- WORK OUTFOLDER [--check]"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import berth                                            # first: it adds its finishes to the shared kit
import blanket
import kit
import pack

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    t0, turned = time.time(), []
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
    bodies = berth.bodies()
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    if '--check' in args:
        import joints
        parts, report = joints.loose([(b, np.eye(4)) for b in bodies], .0035, .06)
        print('inside out:', len(turned), turned[:12], f'\n{parts} parts, {len(report)} not joined')
        for r in report[:20]:
            print('   ', *r)
        sys.exit(1 if turned or report else 0)
    import shade
    shades = {name: .30 + .70 * value ** .52 for name, value in shade.bake(bodies, berth).items()}
    pack.write(os.path.join(args[1], 'berth.bin'), bodies, shades, {})
    blanket.write(os.path.join(args[1], 'blanket.bin'))
    print('done', round(time.time() - t0, 1), 's')
