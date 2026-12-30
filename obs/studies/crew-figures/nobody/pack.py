"""What Milo needs of the head and its skin, small enough to keep."""
import json, sys, numpy as np
D, SKIN, OUT = sys.argv[1:]
f = lambda n, t: np.fromfile(f'{D}/{n}', t)
m = json.load(open(D + '/meta.json'))
np.savez_compressed(OUT + '/head.npz', open=f('open.f32', np.float32).reshape(-1, 3), uv=np.round(f('uv.f32', np.float32).reshape(-1, 2) * 65535).astype(np.uint16), f=f('ucgen.u32', np.uint32).reshape(-1, 3),
                    part=f('bolge.u8', np.uint8), jaw=np.round(f('cene.f32', np.float32) * 255).astype(np.uint8), one=f('asil.u32', np.uint32), brow=np.round(np.maximum(f('maske-kas_L.f32', np.float32), f('maske-kas_R.f32', np.float32)) * 255).astype(np.uint8))
json.dump({k: m[k] for k in ('BOLGELER', 'nokta', 'goz', 'egri', 'shown', 'age')}, open(OUT + '/places.json', 'w'), separators=(',', ':'))
a = np.load(SKIN, mmap_mode='r'); N = a.shape[0] // 2
half = lambda k: (lambda v: v.reshape(N, 2, N, 2).mean((1, 3)))(np.nan_to_num(np.asarray(a[..., k], np.float32)))
names = 'mel blood oxygen beard slope_u slope_v height hollow rough_1 rough_2 oil shine'.split()
# Each sheet in eight bits between its own ends, the small amounts by their root.
span = dict(mel=(0, .15, .5), blood=(0, .15, .5), oxygen=(.3, 1, 1), beard=(0, 1, 1), slope_u=(-.6, .6, 1), slope_v=(-.6, .6, 1), hollow=(.5, 2, 1), rough_1=(0, 1, .5), rough_2=(0, 1, .5), shine=(0, 4, .5))
out = {}
for k, (lo, hi, g) in span.items():
    v = np.clip((half(names.index(k)) - lo) / (hi - lo), 0, 1) ** g
    out[k] = np.round(v * 255).astype(np.uint8)
np.savez_compressed(OUT + '/skin.npz', span=json.dumps(span), **out)
