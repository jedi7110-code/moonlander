"""The suit's cloth: a loose skin round a real man, let fall into folds. Writes body.npz beside this file.

  Blender -b --factory-startup --python studies/eva/build/cloth.py

The man is the scan-based reference of studies/crew-figures (Blender Studio Human Base Meshes, CC0), standing as
he was made: arms a little out, feet apart. The cloth starts as his own surface moved out and smoothed, is told
that it was cut longer and wider than he is, and is held at neck, waist, wrists and ankles.
"""
import os, sys, time
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../crew-figures'))
import man
T0 = time.time()
log = lambda *a: print('>>', round(time.time() - T0, 1), *a, flush=True)
G, LIFT = man.GROW, .045
EXTRA, BEND, ROUNDS = float(os.environ.get('EXTRA', '1')), float(os.environ.get('BEND', '.32')), int(os.environ.get('ROUNDS', '400'))
SLIP = float(os.environ.get('SLIP', '.012'))
OUT = os.environ.get('OUT', os.path.join(HERE, 'body.npz'))
C, S = np.cos(man.UPRIGHT), np.sin(man.UPRIGHT)


def stand(q):
    q = np.asarray(q) * G + [0, LIFT, 0]
    y, z = q[..., 1] - .97, q[..., 2]
    return np.stack([q[..., 0], .97 + y * C + z * S, z * C - y * S - .035], -1)


JOINT = {k: stand(v) for k, v in man.HIS.items()}
p, quads, parts = man.load()
p = stand(p)
edges = np.unique(np.sort(np.concatenate([quads[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0)


def relax(x, n, k=.5, e=edges, hold=None):
    deg = np.bincount(e.ravel(), minlength=len(x)).astype(float)[:, None]
    deg[deg == 0] = 1
    for _ in range(n):
        m = np.stack([np.bincount(np.r_[e[:, 0], e[:, 1]], np.r_[x[e[:, 1], c], x[e[:, 0], c]], len(x)) for c in range(3)], 1) / deg
        y = x + (m - x) * k
        x = y if hold is None else np.where(hold[:, None], x, y)
    return x


def normals(x, q):
    n = np.cross(x[q[:, 2]] - x[q[:, 0]], x[q[:, 3]] - x[q[:, 1]])
    o = np.zeros_like(x)
    for k in range(4):
        np.add.at(o, q[:, k], n)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


side = np.where(p[:, 0] < 0, -1, 1)
mirror = np.stack([side, np.ones(len(p)), np.ones(len(p))], 1)
m = p * mirror                                  # everything folded onto his +x side
E, W, SH, H, K, AN = (JOINT[k] for k in ('elbow', 'wrist', 'shoulder', 'hip', 'knee', 'ankle'))
unit = lambda v: v / np.linalg.norm(v)
down = lambda x, a, b: (x - a) @ unit(b - a)
# The part of each point: torso 0, arm 1, leg 2 (from the parts of the reference).
own = np.zeros(len(quads), int)
own[np.isin(parts, man.UPPER + man.FORE + man.HAND)] = 1
own[np.isin(parts, man.THIGH + man.SHIN)] = 2
of = np.zeros(len(p), int)
of[quads[own == 2].ravel()] = 2
of[quads[own == 1].ravel()] = 1
fore = np.where(of == 1, down(m, E, W), -9)
shin = np.where(of == 2, down(m, K, AN), -9)
L_fore, L_shin = np.linalg.norm(W - E), np.linalg.norm(AN - K)
hand = fore > L_fore - .025
foot = shin > L_shin - .012
neck = (of == 0) & (p[:, 1] > 1.612 - .10 * (p[:, 2] + .04))
log('joints', {k: v.round(3).tolist() for k, v in JOINT.items()}, 'height', p[:, 1].max().round(3), 'hand', hand.sum(), 'foot', foot.sum(), 'head', neck.sum())

worn = ~(hand[quads].all(1) | foot[quads].all(1) | neck[quads].all(1))
used = np.unique(quads[worn])
back = np.full(len(p), -1)
back[used] = np.arange(len(used))
Q = back[quads[worn]]
e = np.unique(np.sort(np.concatenate([Q[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0)
n0 = normals(relax(p, 12), quads)
skin = relax(p, 25) + n0 * .010                 # what the cloth lies on: his shape without the small muscles
# Room in the suit: more round the chest and thighs, little at wrists and ankles.
room = .024 + .008 * smooth(1.0, 1.25, p[:, 1]) * (of == 0) - .008 * smooth(.10, L_fore, fore) + .004 * smooth(.2, -.1, np.where(of == 2, shin, 9.)) * (of == 2) + .010 * smooth(.02, .26, shin) * (of == 2) - .012 * smooth(L_shin - .09, L_shin - .02, shin) * (of == 2)
form = relax(p, 60, .5) + n0 * room[:, None]
form = relax(form, 30, .5)
X, M, part = form[used], m[used], of[used]
log('cloth', len(X), 'points', len(Q), 'quads', 'edge mm', round(float(np.linalg.norm(X[e[:, 0]] - X[e[:, 1]], axis=1).mean()) * 1000, 1))

# How it was cut: longer along the limb than he is, most of all where it has to bend, and a little wider.
def bump(x, at, w):
    return np.exp(-((x - at) / w) ** 2)


side_, way, long, wide = side[used], np.tile([0., 1., 0.], (len(X), 1)), np.full(len(X), .015), np.full(len(X), .015)
arm_, leg_, torso = part == 1, part == 2, part == 0
t_arm, t_fore, t_leg, t_shin = down(M, SH, E), down(M, E, W), down(M, H, K), down(M, K, AN)
U1, U2, U3, U4 = unit(E - SH), unit(W - E), unit(K - H), unit(AN - K)
blend = smooth(-.05, .05, t_fore)[:, None]
way = np.where(arm_[:, None], (U1 * (1 - blend) + U2 * blend), way)
blend = smooth(-.05, .05, t_shin)[:, None]
way = np.where(leg_[:, None], (U3 * (1 - blend) + U4 * blend), way) * np.stack([side_, np.ones(len(X)), np.ones(len(X))], 1)
way /= np.linalg.norm(way, axis=1, keepdims=True)
inner = smooth(-.3, .8, (n0[used] * [0, 0, 1]).sum(1))      # the front of him
long = np.where(arm_, .016 + .15 * bump(t_fore, .005, .070) * (.35 + .65 * inner) + .09 * bump(t_fore, L_fore - .05, .045) + .045 * bump(t_arm, .12, .05), long)
long = np.where(leg_, .034 + .040 * smooth(.02, -.10, t_shin) + .11 * bump(t_shin, .00, .085) * (1.1 - .5 * inner) + .13 * bump(t_shin, L_shin - .10, .075) + .10 * bump(t_leg, .04, .07) + .05 * bump(t_leg, .20, .05), long)
long = np.where(torso, .006 + .085 * bump(X[:, 1], 1.185, .035) + .05 * bump(X[:, 1], .97, .05), long) * EXTRA
wide = np.where(torso, .004, .026) * EXTRA

uses = {}
faces_of = {}
for i, q in enumerate(Q):
    for j in range(4):
        k = tuple(sorted((int(q[j]), int(q[(j + 1) % 4]))))
        uses[k] = uses.get(k, 0) + 1
        faces_of.setdefault(int(q[j]), set()).add(i)
near = {}
for a, b in e.tolist():
    near.setdefault(a, []).append(b)
    near.setdefault(b, []).append(a)
rim = np.unique([v for k, c in uses.items() if c == 1 for v in k])
belt = np.flatnonzero(torso & (np.abs(X[:, 1] - 1.125) < .020))
free = np.ones(len(X))
free[rim] = free[belt] = 0
ring = set(rim.tolist()) | set(belt.tolist())
for w in (.25, .55, .8):
    ring |= {b for a in ring for b in near[a]}
    for a in ring:
        if free[a] == 1:
            free[a] = w
# Straight on through a point: the two threads that share no face hold the cloth flat, so it cannot crease finely.
through = []
for a, nb in near.items():
    if len(nb) == 4:
        for i in range(3):
            for j in range(i + 1, 4):
                if not {f for f in faces_of[nb[i]] if f in faces_of[a]} & {f for f in faces_of[nb[j]] if f in faces_of[a]}:
                    through.append((nb[i], nb[j]))
through = np.unique(np.sort(np.array(through), 1), axis=0)
cross = np.concatenate([Q[:, [0, 2]], Q[:, [1, 3]]])


def rest(pairs):
    d = X[pairs[:, 1]] - X[pairs[:, 0]]
    l = np.linalg.norm(d, axis=1)
    c2 = (np.abs((d * (way[pairs].mean(1))).sum(1)) / np.maximum(l, 1e-9)).clip(0, 1) ** 2
    return l * np.sqrt(c2 * (1 + long[pairs].mean(1)) ** 2 + (1 - c2) * (1 + wide[pairs].mean(1)) ** 2)


from mathutils import noise as N3
seed = np.array([N3.noise(Vector((q[0] * 16, q[1] * 24, q[2] * 16))) + .5 * N3.noise(Vector((q[0] * 34 + 5, q[1] * 40, q[2] * 34))) for q in X])
nx, base = n0[used], skin[used]
Y = X + nx * (seed * .008 * free)[:, None]
sets = [(e, rest(e), 1.), (cross, rest(cross), .35), (through, rest(through), BEND)]
deg = sum(np.bincount(q.ravel(), minlength=len(X)) * w for q, _, w in sets)[:, None]
V = np.zeros_like(Y)
for it in range(ROUNDS):
    P = Y + V * .90 + np.array([0, -.00003, 0]) * free[:, None]
    for _ in range(3):
        push = np.zeros_like(P)
        for q, l0, w in sets:
            d = P[q[:, 1]] - P[q[:, 0]]
            l = np.linalg.norm(d, axis=1)
            d *= ((l - l0) / np.maximum(l, 1e-9) * .5 * w)[:, None]
            for c in range(3):
                push[:, c] += np.bincount(q[:, 0], d[:, c], len(P)) - np.bincount(q[:, 1], d[:, c], len(P))
        P += push / deg * 1.7 * free[:, None]
        # Outside him, and never further off than a suit would stand.
        off = ((P - base) * nx).sum(1)
        P += nx * (np.clip(off, .004, .052) - off)[:, None]
        # It clings where it lies: slack stays where it was cut and has to rise into folds.
        d = P - X
        slip = d - nx * (d * nx).sum(1)[:, None]
        far = np.linalg.norm(slip, axis=1)
        P -= slip * (1 - np.minimum(1, SLIP / np.maximum(far, 1e-9)) * .985)[:, None]
    V = np.clip(P - Y, -.004, .004)
    Y = P
Y = relax(Y, 1, .35, e)
stretch = np.linalg.norm(Y[e[:, 1]] - Y[e[:, 0]], axis=1) / sets[0][1]
log('draped; moved mm', round(float(np.linalg.norm(Y - X, axis=1).mean()) * 1000, 1), 'threads', stretch.mean().round(3), 'std', stretch.std().round(3))
# Flat pattern: front and back of trunk, sleeves and legs, each laid out by itself (metres).
mid = np.where(arm_, (SH + (E - SH) * smooth(0, 1, t_arm / np.linalg.norm(E - SH))[:, None] + (W - E) * np.clip(t_fore / L_fore, 0, 1)[:, None])[:, 2],
               np.where(leg_, (H + (K - H) * np.clip(t_leg / np.linalg.norm(K - H), 0, 1)[:, None] + (AN - K) * np.clip(t_shin / L_shin, 0, 1)[:, None])[:, 2], -.045))
mid = np.where(arm_, np.where(t_fore > 0, E[2] + (W - E)[2] * np.clip(t_fore / L_fore, 0, 1), SH[2] + (E - SH)[2] * np.clip(t_arm / np.linalg.norm(E - SH), 0, 1)), mid)
cq = X[Q].mean(1)
label = np.stack([part[Q].max(1), cq[:, 0] > 0, cq[:, 2] > mid[Q].mean(1)], 1).astype(int)
label = np.where(label[:, 0] == 0, label[:, 2], 2 + label[:, 0] * 4 + label[:, 1] * 2 + label[:, 2])
# (stray quads take the name of their neighbours)
link = {}
for i, q in enumerate(Q):
    for j in range(4):
        link.setdefault(tuple(sorted((int(q[j]), int(q[(j + 1) % 4])))), []).append(i)
pairs = np.array([v for v in link.values() if len(v) == 2])
for _ in range(12):
    votes = np.zeros((len(Q), 16))
    np.add.at(votes, (pairs[:, 0], label[pairs[:, 1]]), 1)
    np.add.at(votes, (pairs[:, 1], label[pairs[:, 0]]), 1)
    best = votes.argmax(1)
    label = np.where(votes[np.arange(len(Q)), best] >= 3, best, label)
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('flat')
me.from_pydata(Y.tolist(), [], Q.tolist())
o = bpy.data.objects.new('flat', me)
bpy.context.collection.objects.link(o)
bpy.context.view_layer.objects.active = o
for q in me.edges:
    f = link[tuple(sorted(q.vertices))]
    q.use_seam = len(f) == 2 and label[f[0]] != label[f[1]]
o.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0)
bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
uv = np.empty(len(me.loops) * 2, np.float32)
me.uv_layers.active.data.foreach_get('uv', uv)
uv = uv.reshape(-1, 4, 2)
size = lambda a: np.abs((a[:, 2, 0] - a[:, 0, 0]) * (a[:, 3, 1] - a[:, 1, 1]) - (a[:, 3, 0] - a[:, 1, 0]) * (a[:, 2, 1] - a[:, 0, 1])) / 2
real = np.linalg.norm(np.cross(Y[Q[:, 2]] - Y[Q[:, 0]], Y[Q[:, 3]] - Y[Q[:, 1]]), axis=1) / 2
uv *= (real.sum() / size(uv).sum()) ** .5
log('patterns', len(np.unique(label)), 'cloth m2', real.sum().round(2))
# Gloves: his own hands, a little thicker.
keep = fore > L_fore - .055
gq = quads[keep[quads].all(1)]
gu = np.unique(gq)
gb = np.full(len(p), -1)
gb[gu] = np.arange(len(gu))
glove = (relax(p, 3, .5) + normals(p, quads) * .0036)[gu]
np.savez_compressed(OUT, cloth=Y.astype(np.float32), form=X.astype(np.float32), quads=Q.astype(np.int32), part=part.astype(np.int8), glove=glove.astype(np.float32),
                    glove_quads=gb[gq].astype(np.int32), uv=uv, head=p[neck & (p[:, 1] > 1.62)].astype(np.float32), **{'at_' + k: v for k, v in JOINT.items()})
log('saved', os.path.getsize(OUT) // 1024, 'KB; glove quads', len(gq))
