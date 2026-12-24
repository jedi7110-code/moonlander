"""The mouse's body: a scanned-looking rat drawn to the measure of a house mouse.

Source: "Street Rat" by Sean Buckley, Poly Haven, CC0 (local/source/, not in Git).
Measures come from photographs seen from the side (measure.md): with the length from
nose to rump as 1, the eye lies .18 behind the nose and is .065 across, an ear is
.19 high, the root of the tail .04 thick.

Units are the source's millimetres, axes three.js's: x to her left, y up, z forward.
"""
import json
import os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SOURCE = os.path.join(HERE, 'local', 'source', 'street-rat')
V = lambda *a: np.array(a, float)
LENGTH = 73.                                                                   # nose to rump

# Joints of the source as it stands. Left side; the right is its mirror.
MIDDLE = {'pelvis': V(0, 20, -22), 'loin': V(0, 23, -9), 'chest': V(0, 20, 5), 'neck': V(0, 18, 13), 'head': V(0, 17.5, 19), 'nose': V(0, 12, 41),
          'tail1': V(0, 14, -33), 'tail2': V(0, 9, -41), 'tail3': V(0, 5.3, -53), 'tail4': V(0, 3.2, -67), 'tail5': V(0, 1.7, -81), 'tail6': V(0, .9, -94), 'tip': V(0, .5, -107)}
SIDE = {'arm': V(7.6, 14.5, 9.5), 'fore': V(9.2, 5.6, 4.6), 'paw': V(6.9, 2.4, 12.6), 'claw': V(5.6, .8, 21),
        'thigh': V(7.8, 19, -21), 'shin': V(12.4, 11.5, -12.5), 'foot': V(8.5, 3.0, -25), 'toe': V(9.2, .9, -13), 'ear': V(6.2, 22.6, 19.2), 'lobe': V(8.6, 29.6, 17.4)}
CHAIN = [('pelvis', 'loin'), ('loin', 'chest'), ('chest', 'neck'), ('neck', 'head'), ('head', 'nose'), ('tail1', 'tail2'), ('tail2', 'tail3'), ('tail3', 'tail4'), ('tail4', 'tail5'), ('tail5', 'tail6'), ('tail6', 'tip')]
LIMBS = [('arm', 'fore'), ('fore', 'paw'), ('paw', 'claw'), ('thigh', 'shin'), ('shin', 'foot'), ('foot', 'toe'), ('ear', 'lobe')]
PARENT = {'pelvis': None, 'loin': 'pelvis', 'chest': 'loin', 'neck': 'chest', 'head': 'neck', 'tail1': 'pelvis', 'tail2': 'tail1', 'tail3': 'tail2', 'tail4': 'tail3', 'tail5': 'tail4', 'tail6': 'tail5'}
for _s in 'LR':
    PARENT.update({f'ear_{_s}': 'head', f'arm_{_s}': 'chest', f'fore_{_s}': f'arm_{_s}', f'paw_{_s}': f'fore_{_s}', f'thigh_{_s}': 'pelvis', f'shin_{_s}': f'thigh_{_s}', f'foot_{_s}': f'shin_{_s}'})


def joints():
    out = {k: v.copy() for k, v in MIDDLE.items()}
    for k, v in SIDE.items():
        out[k + '_L'], out[k + '_R'] = v.copy(), v * V(-1, 1, 1)
    return out


def bones():
    """Name, head, tail of every bone of the source."""
    J = joints()
    return [(a, J[a], J[b]) for a, b in CHAIN] + [(f'{a}_{s}', J[f'{a}_{s}'], J[f'{b}_{s}']) for a, b in LIMBS for s in 'LR']


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def source():
    """Welded points in millimetres, triangles, a uv for every corner, and the loose part each point belongs to."""
    j = json.load(open(os.path.join(SOURCE, 'street_rat_2k.gltf')))
    raw = open(os.path.join(SOURCE, 'street_rat.bin'), 'rb').read()
    prim = j['meshes'][0]['primitives'][0]

    def read(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        kind = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        return np.frombuffer(raw, kind, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
    P, U, F = read(prim['attributes']['POSITION']), read(prim['attributes']['TEXCOORD_0']), read(prim['indices']).reshape(-1, 3).astype(int)
    _, first, inv = np.unique(np.round(P, 7), axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    p, t = P[first].astype(float) * 1000, inv[F]
    eye = np.zeros(len(p), int)                                                # the eyeballs are parts of their own
    link = np.arange(len(p))
    while True:                                                               # spread the smallest number over every part
        low = link[t].min(1)
        new = link.copy()
        np.minimum.at(new, t.ravel(), low.repeat(3))
        if (new == link).all():
            break
        link = new
    ids, count = np.unique(link, return_counts=True)
    for k in ids[count < 1000]:
        on = link == k
        eye[on] = 1 if p[on, 0].mean() > 0 else -1
    return p, t, U[F], eye


class Mesh:
    def __init__(self, t, n):
        e = np.unique(np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0)
        self.a, self.b, self.n = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]], n
        self.t = t
        self.d = np.maximum(np.bincount(self.a, minlength=n), 1)

    def mean(self, v):
        if v.ndim == 1:
            return np.bincount(self.a, v[self.b], self.n) / self.d
        return np.stack([np.bincount(self.a, v[self.b, k], self.n) for k in range(v.shape[1])], 1) / self.d[:, None]

    def normals(self, p):
        return normals(self.t, p)


def normals(t, p):
    f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    n = np.stack([sum(np.bincount(t[:, c], f[:, k], len(p)) for c in range(3)) for k in range(3)], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def about(at, scale=1., pitch=0., yaw=0., roll=0.):
    """Scale and turn about a point. pitch lowers the nose, in degrees."""
    a, b, c = np.radians([pitch, yaw, roll])
    X = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    Y = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    Z = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    M = Y @ X @ Z * np.asarray(scale, float)
    return lambda p: (p - at) @ M.T + at


# Radius of the tail, by distance behind its root.
TAIL = [(0, 5.6), (3, 3.6), (7, 2.15), (13, 1.55), (25, 1.30), (45, .95), (62, .62), (72, .40), (75, .20)]
HEAD, EAR, EYE = 1.17, 1.42, 1.46


def mouse(p, w, names, eye, mesh):
    """The source reshaped. w: how much each bone (by name) holds of every point. Returns points and joints."""
    J = joints()
    W = {n: w[:, i] for i, n in enumerate(names)}
    q = p.copy()
    z = p[:, 2]
    # A finer body: less paunch, narrower behind the ribs.
    trunk = sum(W[b] for b in ('pelvis', 'loin', 'chest'))
    q[:, 0] *= 1 - .07 * trunk
    # Tail: thin and round from the root on, scaly skin rather than a cone of flesh.
    line = np.array([J[b] for b in ('tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tip')])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    far = np.interp(-z, -line[:, 2], s)
    centre = np.stack([np.zeros(len(p)), np.interp(-z, -line[:, 2], line[:, 1])], 1)
    off = q[:, :2] - centre
    have = np.linalg.norm(off, axis=1)
    want = np.interp(far, *np.array(TAIL).T)
    on = smooth(1, 8, far) * smooth(-33.5, -36, z)
    q[:, :2] = centre + off * lerp(1, np.minimum(1.15, want / np.maximum(have, .05)), on)[:, None]
    # Legs: slim below elbow and knee, with a long hind foot.
    for side in 'LR':
        for bone, tip, girth, long in (('fore', 'paw', .80, 1.), ('paw', 'claw', .86, 1.05), ('shin', 'foot', .84, 1.), ('foot', 'toe', .84, 1.18)):
            a, b = J[f'{bone}_{side}'], J[f'{tip}_{side}']
            u = (b - a) / np.linalg.norm(b - a)
            d = p - a
            t = d @ u
            shape = np.outer(t * (long - 1), u) + (d - np.outer(t, u)) * (girth - 1)
            q += shape * W[f'{bone}_{side}'][:, None]
        J[f'toe_{side}'] = J[f'foot_{side}'] + (J[f'toe_{side}'] - J[f'foot_{side}']) * 1.18
    # Head: larger for the body, the snout finer towards the nose.
    head = np.clip(W['head'] + W['ear_L'] + W['ear_R'], 0, 1)
    head[eye != 0] = 1
    grow = smooth(0, 1, np.clip(head + .45 * W['neck'], 0, 1))[:, None]
    snout = smooth(27, 41, z) * head
    axis = np.interp(z, [27, 41], [15.5, 12.2])
    pads = smooth(25, 33, z) * smooth(42.5, 36, z) * head                     # a rat's snout is a wedge; a mouse's is short, deep and blunt
    q[:, 0] *= 1 + .10 * pads - .10 * snout
    q[:, 1] = axis + (q[:, 1] - axis) * (1 + np.where(q[:, 1] > axis, .30, .06) * pads)
    q[:, 2] -= 1.0 * smooth(26, 41, z) * head
    J['nose'][2] -= 1.0
    # Eyes: larger, standing a little out of the fur; the lids go with the ball.
    for side in (1, -1):
        c = p[eye == side].mean(0)
        d = np.linalg.norm(p - c, axis=1)
        near = np.where(eye == side, 1, np.where(eye == 0, smooth(3.6, 1.9, d), 0) * (p[:, 0] * side > 0))
        q += (q - c) * ((EYE - 1) * near)[:, None] + V(side * .30, -.75, -.2) * near[:, None]
    # Ears: thin round sails set at the back of the skull.
    for side, k in (('L', 1), ('R', -1)):
        a = J[f'ear_{side}']
        ear = smooth(.12, .75, W[f'ear_{side}'])[:, None]
        q = lerp(q, about(a, EAR, pitch=-10, roll=-k * 10)(q), ear)
        J[f'lobe_{side}'] = about(a, EAR, pitch=-10, roll=-k * 10)(J[f'lobe_{side}'])
    turn = about(J['neck'], HEAD, pitch=2)
    q = lerp(q, turn(q), grow)
    for b in ('head', 'nose', 'ear_L', 'ear_R', 'lobe_L', 'lobe_R'):
        J[b] = turn(J[b])
    # Where neck and shoulders took up the change, iron the skin.
    seam = (4 * grow[:, 0] * (1 - grow[:, 0]) * (np.abs(eye) == 0) * smooth(6, 10, p[:, 1]))[:, None]
    for k, side in ((1, 'L'), (-1, 'R')):                                      # and the hollow behind each ear
        d = np.linalg.norm((p - (joints()[f'ear_{side}'] + V(k * .8, -2.5, -4.5))) / V(5, 5, 6), axis=1)
        seam = np.maximum(seam, (smooth(1.2, .5, d) * (1 - smooth(.35, .8, W[f'ear_{side}'])))[:, None])
    for _ in range(60):
        q = q + (mesh.mean(q) - q) * .7 * seam
    # The coat is painted, not grown: the skin itself stands where the tips of the hair would be.
    bare = np.clip(sum(W[f'{b}_{s}'] for b in ('ear', 'paw', 'foot') for s in 'LR') + sum(W[f'tail{i}'] for i in range(2, 7)), 0, 1)
    coat = (1 - smooth(.1, .6, bare)) * (eye == 0) * np.min([smooth(1.6, 3.6, np.linalg.norm(q - q[eye == s].mean(0), axis=1)) for s in (1, -1)], 0) * smooth(J['nose'][2] - .5, J['nose'][2] - 6, q[:, 2])
    coat *= 1 - .6 * np.clip(sum(W[f'{b}_{s}'] for b in ('fore', 'shin') for s in 'LR'), 0, 1) - .7 * W['tail1']
    for _ in range(6):
        coat = .5 * coat + .5 * mesh.mean(coat)
    q = q + mesh.normals(q) * (1.0 * coat)[:, None]
    q[:, 1] -= q[:, 1].min()
    # She rolls over the very tips of her toes, claws and all.
    for bone, tip in (('paw', 'claw'), ('foot', 'toe')):
        for s in 'LR':
            on = W[f'{bone}_{s}'] > .6
            end = q[on & (q[:, 2] > q[on, 2].max() - 1.2)]
            J[f'{tip}_{s}'] = V(end[:, 0].mean(), end[:, 1].min(), end[:, 2].max())
    return q, J
