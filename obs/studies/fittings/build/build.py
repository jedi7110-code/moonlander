"""Shapes to public/assets/obs/fittings/fittings.bin, inside Blender. --shade also bakes how closed-in every point is (Cycles).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/fittings/build/build.py -- WORK [--shade | --check]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import soft                                             # first: it adds its finishes to the shared kit
import kit
import pack
import cases
import medarms
import quarantine
import sofa
from kit import box, move, turn

REACH = .45


def rooms_():
    """What stands round a piece while its shade is baked and its joints are checked: the floor and wall it belongs to."""
    out = {}
    for name, parts in dict(floor=[((6, .10, 4), (7.4, -.0505, 0))], shelfwall=[((3, 3, .10), (0, 0, -.330))], stand=[((3, .10, 3), (0, -.090, 0))], roof=[((5, .10, 3), (0, 2.922, 0))]).items():
        b = kit.Body(name, soft.FINE, 9)
        for (w, h, d), at in parts:
            b.add(box(w, h, d, .004, base=True), 'girder', move(*at))
        out[name] = b
    return out


BESIDE = dict(sofa=['floor', 'sofaLeather'], sofaLeather=['floor', 'sofa'], caseLounge=['stand'], caseGym=[], medCarrier=['roof'])


def scene(named):
    # (what is carried about or swings takes no shadow of its surroundings along)
    return [(name, [(other, np.eye(4)) for other in BESIDE.get(name, [])]) for name in named if name not in ('floor', 'shelfwall', 'stand', 'roof')]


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
    bodies = [b for module in (cases, medarms, sofa, quarantine) for b in module.bodies()]
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    if '--check' in args:
        import joints
        bad = len(turned)
        print('inside out:', len(turned), turned[:10])
        for b in bodies:                                # each piece has to hold together by itself, the sofa as one
            if b.name == 'sofaLeather':
                continue
            parts, report = joints.loose([(q, np.eye(4)) for q in bodies if q is b or (b.name, q.name) == ('sofa', 'sofaLeather')], .003)
            print(f'{b.name}: {parts} parts, {len(report)} not joined')
            for n, name, lo, hi, near in report[:12]:
                print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
            bad += len(report)
        print('faults', bad)
        sys.exit(1 if bad else 0)
    kept = os.path.join(work, 'fittings-shade.npz')
    if '--shade' in args:
        import shade
        shades = {name: .30 + .70 * value ** .50 for name, value in shade.bake([*bodies, *rooms_().values()], sys.modules['__main__']).items()}
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/fittings')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'fittings.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
