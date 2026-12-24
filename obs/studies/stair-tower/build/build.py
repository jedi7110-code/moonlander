"""Shapes to public/assets/obs/stairs/tower.bin, inside Blender. --shade also bakes how closed-in every point is (Cycles).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/stair-tower/build/build.py -- WORK [--shade]
"""
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import shop                                             # first: it adds the room's finishes to the shared kit
import tower
import pack

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    t0, work = time.time(), args[0]
    bodies = tower.bodies()
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    kept = os.path.join(work, 'tower-shade.npz')
    if '--shade' in args:
        import shade
        shades = shade.bake(bodies, tower)
        # The room is open towards the viewer and full of lamps: corners stay dark, but nothing goes black.
        shades = {name: value ** .62 for name, value in shades.items()}
        np.savez(kept, **shades)
    else:
        old = np.load(kept) if os.path.exists(kept) else {}
        shades = {b.name: old[b.name] for b in bodies if b.name in old and len(old[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/stairs')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, 'tower.bin'), bodies, shades, {})
    print('done', round(time.time() - t0, 1), 's')
