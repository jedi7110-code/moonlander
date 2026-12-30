"""Which place of Curtis every point of the creature's skin was: the second half of making `from-curtis.bin`.

  node studies/curtis-creature/human-state.mjs WORK
  Blender -b --factory-startup --python studies/curtis-creature/from-curtis.py -- WORK

The change (src/obs/creature-change.js) begins with the hide lying on his own skin, in his colours, and draws it from there.
For that every point of the hide needs its place on him. His face and the creature's come from one scan: the creature's was
bent by the formulas in head.py, so a point of it is traced back through them to the scan, and from there to his own head.
Eyes, nostrils and lips thus go over into the ones they become. The rest is laid on the nearest skin of the same limb, evenly:
first by what a wide neighbourhood agrees on, then closer and closer.
"""
import json
import os
import struct
import subprocess
import sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import head as sculpted

WORK = sys.argv[sys.argv.index('--') + 1]
PUBLIC = os.path.join(HERE, '../../public/assets/obs')
info = json.load(open(os.path.join(WORK, 'state.json')))
read = lambda name, kind, k=1: (lambda a: a.reshape(-1, k) if k > 1 else a)(np.fromfile(os.path.join(WORK, name + '.bin'), kind)).copy()
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def normals(p, f):
    n = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]])
    return unit(np.stack([sum(np.bincount(f[:, j], n[:, k], len(p)) for j in range(3)) for k in range(3)], 1))


def welded(p):
    return np.unique(np.round(p, 5), axis=0, return_inverse=True)[1].reshape(-1)


class Skin:
    """A surface to lie on; `keep` says which of its triangles count."""
    def __init__(self, p, f, keep):
        self.p, self.f, self.ids = p, f, np.flatnonzero(keep)
        self.tree = BVHTree.FromPolygons([tuple(v) for v in p], [tuple(int(i) for i in t) for t in f[self.ids]]) if len(self.ids) else None

    def near(self, at, way, reach):
        """The nearest place that faces the same way: (triangle, place) or None."""
        best = None
        q, n, i, d = self.tree.find_nearest(at, reach)
        if i is None:
            return None
        if n.dot(way) > .1:
            return int(self.ids[i]), q
        for q, n, i, d in self.tree.find_nearest_range(at, min(reach, d * 1.6 + .02)):
            if n.dot(way) > .1 and (best is None or d < best[2]):
                best = int(self.ids[i]), q, d
        return best and best[:2]


# ------------------------------------------------------------------------ what there is
hide, rest, way0, tri = read('hide-position', '<f4', 3).astype(float), read('hide-rest', '<f4', 3).astype(float), read('hide-normal', '<f4', 3).astype(float), read('hide-index', '<u4', 3).astype(int)
bone, weight = read('hide-bones', '<u2', 4).astype(int), read('hide-weights', '<f4', 4)
main = bone[np.arange(len(bone)), weight.argmax(1)]
names = info['bones']
body, bodyRest, bodyTri, bodyMain = read('body-position', '<f4', 3).astype(float), read('body-rest', '<f4', 3).astype(float), read('body-index', '<u4', 3).astype(int), read('body-main', '<u2').astype(int)
face, faceTri, faceUv, faceRest = read('head-position', '<f4', 3).astype(float), read('head-index', '<u4', 3).astype(int), read('head-uv', '<f4', 2), read('head-rest', '<f4', 3).astype(float)
one = welded(rest)
n1 = one.max() + 1
first = np.unique(one, return_index=True)[1]
g = one[tri]
e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
e = e[e[:, 0] != e[:, 1]]
A, B = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
deg = np.maximum(np.bincount(A, minlength=n1), 1)[:, None]
around = lambda v: np.stack([np.bincount(A, v[B, k], n1) for k in range(v.shape[1])], 1) / deg
P, R = hide[first], rest[first]
who = np.array([names[i] for i in main])[first]
print('>> hide', len(hide), 'points,', n1, 'places')

# ------------------------------------------------------------------------ his face, by the scan
s0, sf = sculpted.load()
s0, sf = sculpted.subdivide(sculpted.relax(s0, sf, 1, .4), sf)
bent = sculpted.place(sculpted.relax(sculpted.warp(s0), sf, 2, .4))
tree = BVHTree.FromPolygons([tuple(v) for v in bent], [tuple(int(i) for i in t) for t in sf])
o, x, y, z = (np.array(v) for v in info['scan'])
onHim = o + s0 @ np.stack([x - o, y - o, z - o])
bentWay = normals(bent, sf)
facial = {i for i, n in enumerate(names) if n in ('head', 'jaw', 'sneer') or n.split('_')[-1] in ('up', 'low', 'brow', 'cheek')}
share = np.isin(bone, list(facial)).astype(float)
share = (share * weight).sum(1)[first]
q = R - sculpted.PLACE
c, s = np.cos(-sculpted.PITCH), np.sin(-sculpted.PITCH)
inScan = np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1) / sculpted.SCALE + sculpted.CENTRE
to, deep, onFace = P.copy(), np.zeros(n1), np.zeros(n1)
way = normals(P, g)
for i in np.flatnonzero(share > 0):
    at, m, t, d = tree.find_nearest(Vector(R[i]))
    a, b_, c_ = bent[sf[t]]
    w = np.linalg.lstsq(np.stack([b_ - a, c_ - a], 1), np.array(at) - a, rcond=None)[0]
    w = np.clip(np.array([1 - w.sum(), *w]), 0, 1)
    w /= w.sum()
    # (nape and throat go with the neck: told by where they were on the scan, whose mouth is shut)
    s_ = w @ s0[sf[t]]
    onFace[i] = share[i] * smooth(-1.6, -.6, s_[2]) * smooth(-1.05, -.55, s_[1])
    to[i] = P[i] + (w @ onHim[sf[t]] - P[i]) * onFace[i]
    # (inside the mouth: how far behind the lips it is nearest to)
    if abs(s_[0] - sculpted.MID) < .85 and .10 < s_[1] < .80:
        deep[i] = max(0., float((np.array(at) - R[i]) @ unit(w @ bentWay[sf[t]])))
print('>> on his face by the scan:', int((onFace > .5).sum()), 'places; inside the mouth', int((deep > .004).sum()))

# ------------------------------------------------------------------------ the limbs that belong together
limb = lambda n: 'LR'[n[0] == 'R'] + ':' + n[2:] if n[:2] in ('R_', 'L_') else n
pair = {}
for s_, rows in info['fingers'].items():
    for its, his in rows:
        pair[its] = his[0].rsplit(' ', 1)[0]                                                # 'R_f2' -> 'L held finger3'
humans = info['body']['bones']
isArm = lambda n, side: n.startswith(f'Milo skin {side}') and any(k in n for k in ('_arm', '_elbow', '_hand', '_fore', '_wrist', 'finger', 'thumb'))
isLeg = lambda n, side: n.startswith(f'Milo skin {side}_') and any(k in n for k in ('_leg', '_knee', '_boot'))
digits = lambda n: 'finger' in n or 'thumb' in n
corner = bodyMain[bodyTri]
SETS = {}


def triangles(test):
    ok = np.array([test(n) for n in humans])
    return ok[corner].sum(1) >= 2


# (the neck of the body stops at the collar; from there the head's own skin goes on)
collar = (bodyRest[:, 1] < 1.546 - .30 * bodyRest[:, 2] + .012)[bodyTri].all(1)
for side, his in (('R', 'L'), ('L', 'R')):                                                 # (his right arm is called L there)
    SETS[side + 'hand'] = triangles(lambda n: isArm(n, his) and not (n.endswith('_arm') or '_arm_' in n))
    SETS[side + 'arm'] = triangles(lambda n: isArm(n, his) and not digits(n))
    SETS[side + 'shoulder'] = triangles(lambda n: not digits(n) and not isArm(n, side) and not any(k in n for k in ('_hand', '_wrist', '_fore1', '_leg', '_knee', '_boot'))) & collar
    SETS[side + 'leg'] = triangles(lambda n: isLeg(n, his) or n == 'Milo skin body')
    for f in ('f0', 'f1', 'f2', 'f3'):
        word = pair[f'{side}_{f}'].split(' ')[-1]                                         # finger3
        SETS[f'{side}{f}'] = triangles(lambda n, word=word: n.startswith(f'Milo skin {his}') and (word in n))
    SETS[side + 't'] = triangles(lambda n: n.startswith(f'Milo skin {his}') and 'thumb' in n)
SETS['trunk'] = triangles(lambda n: not digits(n) and not any(k in n for k in ('_elbow', '_hand', '_wrist', '_fore', '_knee', '_boot'))) & collar


def group(n):
    if n[:2] in ('R_', 'L_'):
        s, r = n[0], n[2:]
        if r in ('up', 'low', 'brow', 'cheek'):
            return 'face'
        if r[0] == 'f' or r[0] == 't':
            return s + (r[:2] if r[0] == 'f' else 't')
        return {'wrist': s + 'hand', 'elbow': s + 'arm', 'shoulder': s + 'shoulder', 'clavicle': 'trunk', 'hip': s + 'leg', 'knee': s + 'leg', 'ankle': '', 'ball': ''}[r]
    return 'face' if n in ('head', 'jaw', 'sneer') else 'neck' if n in ('neck', 'throat') else 'trunk'


kind = np.array([group(n) for n in who])
kind[onFace > .5] = 'face'
kind[(kind == 'face') & (onFace <= .5)] = 'neck'
skins = {k: Skin(body, bodyTri, keep) for k, keep in SETS.items()}
# (what of his neck lies inside the collar is not skin one sees)
bodyWay = normals(body, bodyTri)


def under(p):
    at, m, t, d = skins['trunk'].tree.find_nearest(Vector(p), .08)
    return at is not None and (Vector(p) - at).dot(m) < .001


sunk = np.array([under(p) if p[1] < face[:, 1].min() + .22 else False for p in face])
bare = BVHTree.FromPolygons([tuple(v) for v in face], [tuple(int(i) for i in t) for t in faceTri])
mid, out = face[faceTri].mean(1), unit(np.cross(face[faceTri[:, 1]] - face[faceTri[:, 0]], face[faceTri[:, 2]] - face[faceTri[:, 0]]))
eyes = np.array(info['head']['eyes'])
ahead = np.array(onHim[s0[:, 2].argmax()]) - eyes.mean(0)                                # (the tip of his nose, from between his eyes)
inside = np.zeros(len(faceTri), bool)
for i in np.flatnonzero((np.linalg.norm(mid - eyes.mean(0) - ahead, axis=1) < .075)):
    a_ = [bare.ray_cast(Vector(mid[i] + out[i] * .0006), Vector(unit(out[i] + d)), .020)[0] is not None for d in (np.zeros(3), .5 * np.array([1, 0, 0]), .5 * np.array([-1, 0, 0]), .5 * np.array([0, 1, 0]), .5 * np.array([0, -1, 0]))]
    inside[i] = sum(a_) >= 3
print('>> inside his nostrils and lips', int(inside.sum()), 'triangles')
whole = Skin(face, faceTri, ~sunk[faceTri].any(1) & ~inside)
joined = Skin(np.vstack([face, body]), np.vstack([faceTri, bodyTri + len(face)]), np.r_[~sunk[faceTri].any(1) & ~inside, SETS['trunk']])
print('>> places on each part:', {str(k): int((kind == k).sum()) for k in np.unique(kind)})

# ------------------------------------------------------------------------ laid on him, closer and closer
trunkish = kind == 'trunk'
kind[trunkish & (P[:, 1] > np.quantile(P[trunkish, 1], .55))] = 'neck'                   # (the shoulders by the collar as well)
free = kind == ''                                                                         # feet: in his boots he has none
hit = [None] * n1
for turns in (90, 50, 26, 12, 5, 2, *[-2] * 14, -1, -1, -1, -1, 0):
    if turns == -2:                                                                       # (its neck is short, his is long: its points are drawn out along it)
        to += np.where((kind == 'neck')[:, None], (around(to) - to) * .9, 0)
    if turns == -1:                                                                         # spread evenly over it
        to += np.where(free[:, None], 0, (around(to) - to) * np.where(kind == 'face', .35, .55)[:, None])
    step = np.zeros((n1, 3))
    way = normals(to, g)
    for i in np.flatnonzero(~free):
        at, w = Vector(to[i]), Vector(way[i])
        if kind[i] == 'face':
            got = whole.near(at, w, .25)
            got = got and (1, *got)
        elif kind[i] == 'neck':
            got = joined.near(at, w, .4)
            got = got and ((1, *got) if got[0] < len(faceTri) else (0, got[0] - len(faceTri), got[1]))
        else:
            got = skins[kind[i]].near(at, w, .6)
            got = got and (0, *got)
        if got:
            step[i], hit[i] = np.array(got[2]) - to[i], got
        elif turns <= 0:                                                                   # (nothing there faces its way: the nearest at all)
            onto = whole if kind[i] == 'face' else joined if kind[i] == 'neck' else skins[kind[i]]
            q_, _, t_, _ = onto.tree.find_nearest(at)
            t_ = int(onto.ids[t_])
            hit[i] = (1, t_, q_) if kind[i] == 'face' or kind[i] == 'neck' and t_ < len(faceTri) else (0, t_ - (len(faceTri) if kind[i] == 'neck' else 0), q_)
            step[i] = np.array(q_) - to[i]
    for _ in range(max(0, turns)):
        step = np.where(free[:, None], 0, .5 * step + .5 * around(step))
    to += step
    print('>> turns', turns, 'still off by', round(float(np.linalg.norm(step, axis=1)[~free].mean()) * 1120, 2), 'mm', flush=True)

# ------------------------------------------------------------------------ colours of his head, at every point
im = os.path.join(WORK, 'colour.png')
subprocess.run(['sips', '-s', 'format', 'png', os.path.join(PUBLIC, 'crew/curtis-light-colour.webp'), '--out', im], check=True, capture_output=True)
pic = bpy.data.images.load(im)
pic.colorspace_settings.name = 'Non-Color'
W, H = pic.size
a = np.empty(W * H * 4, np.float32)
pic.pixels.foreach_get(a)
a = a.reshape(H, W, 4)[..., :3]
a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)                          # linear
# (a point stands for some two millimetres of skin)
k = max(1, W // 512)
a = a[:H // k * k, :W // k * k].reshape(H // k, k, W // k, k, 3).mean((1, 3))
SKIN = np.array([0x69, 0x48, 0x36]) / 255
SKIN = ((SKIN + .055) / 1.055) ** 2.4 * .82                                              # (measured: as bright then as his own arm beside it)

# ------------------------------------------------------------------------ written out
NONE = 0xffffffff
out_t, out_w, out_o, out_c = np.full(n1, NONE, '<u4'), np.zeros((n1, 2), '<u2'), np.zeros(n1, 'i1'), np.zeros((n1, 3), 'u1')
off = np.zeros(n1)
for i in range(n1):
    colour = SKIN
    if hit[i] and not free[i]:
        onHead, t, at = hit[i]
        p, f = (face, faceTri) if onHead else (body, bodyTri)
        a0, b0, c0 = p[f[t]]
        w = np.linalg.lstsq(np.stack([b0 - a0, c0 - a0], 1), np.array(at) - a0, rcond=None)[0]
        w = np.clip(w, 0, 1)
        w /= max(1, w.sum())
        out_t[i] = t | (onHead << 31)
        out_w[i] = np.round(w * 65535)
        if w.sum() * 65535 > 65534:
            out_w[i] = np.floor(w / w.sum() * 65533)
        if deep[i] > .004:                                                                # behind the skin, not on it
            off[i] = -min(.030, .003 + deep[i] * .5)
        if onHead:
            uv = (np.array([1 - w.sum(), *w]) @ faceUv[f[t]])
            colour = a[np.clip(int(uv[1] * a.shape[0]), 0, a.shape[0] - 1), np.clip(int(uv[0] * a.shape[1]), 0, a.shape[1] - 1)]       # (rows from the bottom up, as v runs)
            if at[1] > eyes[:, 1].mean() + .045 or at[2] < eyes[:, 2].mean() - .095:       # (his scalp is skin too, a little darker)
                colour = np.maximum(colour, SKIN * .62)
    out_c[i] = np.round(np.sqrt(np.clip(colour, 0, 1)) * 255)
out_o[:] = np.clip(np.round(off * 1000 * 2), -127, 127)
headline = json.dumps(dict(count=len(hide), body=len(body), head=len(face)), separators=(',', ':')).encode()
headline += b' ' * (-len(headline) % 4)
blob = b'MTCH' + struct.pack('<I', len(headline)) + headline + out_t[one].tobytes() + out_w[one].tobytes() + out_o[one].tobytes() + out_c[one].tobytes()
path = os.path.join(PUBLIC, 'creature/from-curtis.bin')
open(path, 'wb').write(blob)
np.savez(os.path.join(WORK, 'match.npz'), to=to[one], P=hide, g=tri, kind=kind[one], colour=out_c[one])
# How evenly it lies: triangles turned over, and how much they were squeezed or stretched.
n0, n2 = np.cross(P[g[:, 1]] - P[g[:, 0]], P[g[:, 2]] - P[g[:, 0]]), np.cross(to[g[:, 1]] - to[g[:, 0]], to[g[:, 2]] - to[g[:, 0]])
print('>> triangles turned over', int(((n0 * n2).sum(1) < 0).sum()), 'of', len(g), '| bytes', len(blob))
