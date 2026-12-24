"""Shapes to files, inside Blender. --shade also bakes how closed-in every point is (Cycles).

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python studies/ship-exterior/build/build.py -- tarairon WORK [--shade]
"""
import importlib
import os
import sys
import time
import numpy as np
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pack

if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    name, work = args[:2]
    t0 = time.time()
    module = importlib.import_module(name)
    bodies = module.bodies()
    print('shaped', round(time.time() - t0, 1), 's', {b.name: b.triangles() for b in bodies}, flush=True)
    path = os.path.join(work, name + '-shade.npz')
    if '--shade' in args:
        import shade
        shades = shade.bake(bodies, module)
        np.savez(path, **shades)
        print('shaded', round(time.time() - t0, 1), 's', flush=True)
    else:
        kept = np.load(path) if os.path.exists(path) else {}
        shades = {b.name: kept[b.name] for b in bodies if b.name in kept and len(kept[b.name]) == b.count}
    out = os.path.join(HERE, '../../../public/assets/obs/exterior')
    os.makedirs(out, exist_ok=True)
    pack.write(os.path.join(out, name + '.bin'), bodies, shades, module.spec() if hasattr(module, 'spec') else {})
    print('done', round(time.time() - t0, 1), 's')
