# The restrained cargo

Three transport cases on a steel pallet beside the stairs of LEVEL 3, held by a net and two ratchet belts. Built in Blender
(`build/stack.py`) in the places and colours of the plain stack in `src/obs/cargo-bay.js`, which stays for when the file is
missing. It all goes to `public/assets/obs/cargo/cargo.bin`; `src/obs/cargo.js` puts it in, `cargo-bay.js` adds the labels.

```sh
B="/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 3 --python"
$B studies/cargo/build/net.py                    # hangs belts and net over the cases (about 15 s), keeps build/net.npz
$B studies/cargo/build/build.py -- WORK --check  # joints: nothing may float, nothing may be inside out
$B studies/cargo/build/build.py -- WORK --shade  # shapes, and how closed-in each point is
```

- The straps are worked out, not drawn: chains of points that do not stretch, pulled down by their weight, that may not enter
  what `solids()` in `stack.py` lists. Whoever changes a case, a latch or a label holder has to change its box there and
  run `net.py` again.
- The net is sewn to the belts on top of the uppermost lid and hooked to the pallet at its foot. Without the first it slides
  off the lid, without the second it gathers on the deck.
- A strap that twists needs points close together (`thin` in `webbing.py`): over a long flat piece its back comes through
  its face and shows as a dark patch.
- Labels lie in the black holders: their front at z -.1405, the holder's at -.1484.
- The dark case on its bracket above belongs to `studies/fittings`. Between it and the uppermost lid there are 4 cm.

Test: `tests/obs-cargo.test.js`.
