"""Shapes to public/assets/obs/fixtures/fixtures.bin, inside Blender. --shade also bakes how closed-in every point is (Cycles).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/fixtures/build/build.py -- WORK [--shade | --check]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import slidedoor                                        # first: it adds its finishes to the shared kit
import soft
import kit
import pack
import extinguisher
import coffee
import greens
import suitrack
import gunrack
import catfood
import cap
from kit import box, move, turn

REACH = .45


MODULES = [slidedoor, extinguisher, coffee, greens, suitrack, gunrack, catfood, cap]


def rooms_():
    """What stands round a piece while its shade is baked: the wall it hangs on, the machine it stands in."""
    out = {}
    for name, parts in dict(bulkhead=[((8, .10, 4), (0, -1.180, 0))], coffeewall=[((4, 4, .10), (0, .8, -.537))], extwall=[((3, 3, .10), (0, 0, -.2505))], catfloor=[((3, .10, 3), (0, -.0995, 0))]).items():
        b = kit.Body(name, soft.FINE, 9)
        for (w, h, d), at in parts:
            b.add(box(w, h, d, .004, base=True), 'girder', move(*at))
        out[name] = b
    out['suitsStowed'], out['rifleStowed'] = suitrack.stowed(), gunrack.stowed()
    return out


BESIDE = dict(catBowl=['catfloor', 'catKibble'], catKibble=['catBowl'], foodCartonPrint=['foodCarton'], foodCarton=['foodCartonPrint'], capCloth=['capMetal'], capMetal=['capCloth'], capLogo=['capCloth'], hatchCase=['bulkhead'], extinguisherMount=['extwall'], coffeeMachine=['coffeewall'], suitBerth=['suitsStowed', 'suitRack'],
              suitRack=['suitsStowed', *[('suitBerth', move(x, 0, 0)) for x in suitrack.STALLS], ('gunRack', move(gunrack.PLACE, 0, 0))],
              gunSlot=['rifleStowed', ('gunRack', move(0, -gunrack.ROWS[1], -gunrack.DEPTH))],
              gunRack=[('suitRack', move(-gunrack.PLACE, 0, 0)), *[(name, move(0, y, gunrack.DEPTH)) for y in gunrack.ROWS for name in ('gunSlot', 'rifleStowed')]])


def scene(named):
    # (what slides or is taken off the wall carries no shadow of its surroundings along)
    return [(name, [other if isinstance(other, tuple) else (other, np.eye(4)) for other in BESIDE.get(name, [])]) for name in named if name not in ('bulkhead', 'coffeewall', 'extwall', 'catfloor', 'suitsStowed', 'rifleStowed')]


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
    bodies = [b for module in MODULES for b in module.bodies()]
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    if '--check' in args:
        import joints
        bad = len(turned)
        print('inside out:', len(turned), turned[:10])
        for b in bodies:                                # each piece has to hold together by itself
            if b.name in ('foodCartonPrint', 'capLogo', 'capMetal', 'foodPouch', 'foodPouchEmpty', 'catKibble'):   # lies on another piece, or is one skin
                continue
            parts, report = joints.loose([(q, np.eye(4)) for q in bodies if q is b], .0035)
            print(f'{b.name}: {parts} parts, {len(report)} not joined')
            for n, name, lo, hi, near in report[:12]:
                print('   ', n, 'part(s)', name, lo, hi, 'nearest', near)
            bad += len(report)
        print('faults', bad)
        sys.exit(1 if bad else 0)
    kept = os.path.join(work, 'fixtures-shade.npz')
    if '--shade' in args:
        import shade
        shades = {name: .30 + .70 * value ** .50 for name, value in shade.bake([*bodies, *rooms_().values()], sys.modules['__main__']).items()}
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/fixtures')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'fixtures.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
