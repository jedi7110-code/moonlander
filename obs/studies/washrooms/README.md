# The shower and the toilet

The two rooms behind the sliding doors of the crew deck, built in Blender (`build/wash.py`): `showerRoom`, `toiletRoom`, and
`washWindow`, the ring round the window that both have. All three go to `public/assets/obs/wash/wash.bin`; `src/obs/washrooms.js`
puts them in and letters them. Without the file the plain fittings of `createBathroom` (`src/obs/ship.js`) stay.

```sh
B="/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 3 --python studies/washrooms/build/build.py --"
$B WORK --check 0     # joints of the shower (1 toilet, 2 window ring; run them side by side): nothing may float
$B WORK --shade       # shapes and how closed-in each point is, about 20 s
$B WORK               # shapes only, with the shade kept in WORK if the points are still the same ones
```

Measures that others rely on (metres, from the middle of the room's floor; z is the cabin's):

- One stands on a floor at y .050. Milo stops at z -2.80, the droid at -2.74 (toilet) and -3.22 (shower).
- Nothing comes nearer to the middle than x .47 in front of z -3.05, or lower than y 2.30.
- The door leaf slides back and then into the left wall, so the lining begins behind it (z -2.085). In front of that there are only thin plates.
- Bowl: front at z -3.10, rim at y .45, opening z -3.17 to -3.45, water at y .29. The droid's brush goes round in there
  (`scrub-toilet` in `droid-service.js`), over the rim first and then down. Its sponge lies on the window pane at z -3.848.
- The ceiling lamps (`bathroom-lighting.js`) are not part of the file; the ceiling sheet stays between them.

A room is only drawn while its door is open or somebody is inside (`animateBathroom`). Test: `tests/obs-washrooms.test.js`.
