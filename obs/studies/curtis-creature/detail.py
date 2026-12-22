"""Second pass: plates, folds, tears and veins, plus the painted masks."""
import numpy as np
from sculpt import JOINTS, V, curve, lerp, smoothstep


# ------------------------------------------------------------------- noise
_rng = np.random.default_rng(7)
_LATTICE = _rng.random((64, 64, 64), np.float32)
_JITTER = _rng.random((32, 32, 32, 3), np.float32)


def noise(p, scale, seed=0):
    """Value noise in -1..1; `scale` is the feature size in metres."""
    q = p / scale + 17.3 + seed * 5.77
    i = np.floor(q).astype(np.int32)
    f = (q - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    x, y, z = (i[:, k] & 63 for k in range(3))
    X, Y, Z = ((i[:, k] + 1) & 63 for k in range(3))
    L, (u, v, w) = _LATTICE, f.T
    a = lerp(lerp(L[x, y, z], L[X, y, z], u), lerp(L[x, Y, z], L[X, Y, z], u), v)
    b = lerp(lerp(L[x, y, Z], L[X, y, Z], u), lerp(L[x, Y, Z], L[X, Y, Z], u), v)
    return lerp(a, b, w) * 2 - 1


def fbm(p, scale, octaves=3, seed=0):
    return sum(noise(p, scale / 2 ** o, seed + o) / 2 ** o for o in range(octaves)) / (2 - 2 ** (1 - octaves))


def ridged(p, scale, seed=0):
    return 1 - np.abs(noise(p, scale, seed))


def cells(p, scale, chunk=400000):
    """Distance to the nearest cell wall, 0 at the crack and 1 in the middle."""
    out = np.empty(len(p), np.float32)
    offs = np.array([(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1)], np.int32)
    for s in range(0, len(p), chunk):
        q = (p[s:s + chunk] / scale + 9.1).astype(np.float32)
        i = np.floor(q).astype(np.int32)
        f = q - i
        f1 = np.full(len(q), 9, np.float32)
        f2 = f1.copy()
        for o in offs:
            c = (i + o) & 31
            d = ((o + _JITTER[c[:, 0], c[:, 1], c[:, 2]] - f) ** 2).sum(1)
            near = d < f1
            f2 = np.where(near, f1, np.minimum(f2, d))
            f1 = np.where(near, d, f1)
        out[s:s + chunk] = np.sqrt(f2) - np.sqrt(f1)
    return np.clip(out * 1.6, 0, 1)


# -------------------------------------------------------------------- mesh
class Mesh:
    def __init__(self, p, quads):
        self.p, self.q = p.astype(np.float32), quads
        e = np.sort(np.vstack([quads[:, [0, 1]], quads[:, [1, 2]], quads[:, [2, 3]], quads[:, [3, 0]]]), 1)
        self.e = np.unique(e[:, 0].astype(np.int64) * len(p) + e[:, 1])
        self.a, self.b = (self.e // len(p)).astype(np.int32), (self.e % len(p)).astype(np.int32)
        self.count = np.bincount(np.r_[self.a, self.b], minlength=len(p)).astype(np.float32)

    def mean(self, v):
        """One pass of neighbour averaging for a scalar or a vector."""
        v = v.reshape(len(v), -1)
        out = np.stack([(np.bincount(self.a, v[self.b, k], len(v)) + np.bincount(self.b, v[self.a, k], len(v))) / self.count for k in range(v.shape[1])], 1)
        return out.astype(np.float32).squeeze()

    def smooth(self, v, passes):
        for _ in range(passes):
            v = .5 * v + .5 * self.mean(v)
        return v

    def normals(self):
        p, q = self.p, self.q
        n = np.cross(p[q[:, 2]] - p[q[:, 0]], p[q[:, 3]] - p[q[:, 1]])
        out = np.stack([sum(np.bincount(q[:, c], n[:, k], len(p)) for c in range(4)) for k in range(3)], 1)
        return (out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)).astype(np.float32)

    def curvature(self, passes=0):
        """Positive on ridges, negative in creases (metres per ring)."""
        c = ((self.p - self.mean(self.p)) * self.normals()).sum(1)
        return self.smooth(c, passes) if passes else c

    def subdivide(self):
        """Catmull-Clark style split, keeping the surface smooth."""
        n, q = len(self.p), self.q
        lo, hi = np.minimum(q, np.roll(q, -1, 1)), np.maximum(q, np.roll(q, -1, 1))
        edge = np.searchsorted(self.e, lo.astype(np.int64) * n + hi) + n
        face = np.arange(len(q)) + n + len(self.e)
        fp = self.p[q].mean(1)
        p = np.vstack([self.p, .5 * (self.p[self.a] + self.p[self.b]), fp])
        nq = np.vstack([np.stack([q[:, k], edge[:, k], face, edge[:, k - 1]], 1) for k in range(4)])
        return Mesh(p, nq)


def segment(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * ab, axis=1), t


# ----------------------------------------------------------------- regions
def regions(p, n):
    """Where each kind of tissue belongs, all 0..1."""
    J = JOINTS
    x, y, z = p.T
    r = {}
    rua, t1 = segment(p, J['R_shoulder'], J['R_elbow'])
    rfa, t2 = segment(p, J['R_elbow'], J['R_wrist'])
    rha, _ = segment(p, J['R_wrist'], J['R_tip'])
    lua, t3 = segment(p, J['L_shoulder'], J['L_elbow'])
    lfa, t4 = segment(p, J['L_elbow'], J['L_wrist'])
    lha, _ = segment(p, J['L_wrist'], J['L_tip'])
    r['rArm'] = np.maximum(smoothstep(.24, .15, rua) * smoothstep(-.40, -.52, x), smoothstep(.20, .13, rfa))
    r['rHand'] = smoothstep(.27, .19, rha) * smoothstep(.47, .40, y)
    r['lArm'] = np.maximum(smoothstep(.19, .12, lua) * smoothstep(.34, .46, x), smoothstep(.14, .09, lfa))
    r['lHand'] = smoothstep(.21, .14, lha) * smoothstep(.44, .36, y)
    r['head'] = smoothstep(.56, .70, z) * smoothstep(1.24, 1.32, y) * smoothstep(.30, .22, np.abs(x))
    legs = [segment(p, J[s + a], J[s + b])[0] for s in ('R_', 'L_') for a, b in (('hip', 'knee'), ('knee', 'ankle'), ('ankle', 'ball'))]
    r['leg'] = smoothstep(.24, .15, np.minimum.reduce(legs)) * smoothstep(1.12, .92, y)
    r['foot'] = smoothstep(.20, .12, y) * (z < -.15)
    # Distance from the back line, measured down the flanks.
    line = curve([(0, 1.20, -.90), (0, 1.40, -.78), (0, 1.68, -.50), (0, 1.94, -.14), (0, 2.04, .14), (0, 1.97, .42), (0, 1.88, .66), (0, 1.80, .86)], 40)
    d = np.min([np.linalg.norm(p - c, axis=1) for c in line], 0)
    r['spine'] = d
    away = np.maximum.reduce([r['lArm'], r['lHand'], r['leg'] * .9])
    # The plates stop above the waistband.
    away = np.maximum(away, smoothstep(.17, .09, (p - J['pelvis']) @ V(0, .68, .73)))
    back = smoothstep(.46, .22, d + .10 * smoothstep(-.1, .3, x)) * smoothstep(-.05, .45, n[:, 1] - .35 * n[:, 2]) * (1 - away)
    # The right shoulder cap and the outer edge of that arm.
    cap = smoothstep(.30, .17, np.linalg.norm((p - (J['R_shoulder'] + V(-.03, .06, -.01))) * (1, .85, 1), axis=1)) * smoothstep(-.1, .35, -.75 * n[:, 0] + .55 * n[:, 1] - .15 * n[:, 2])
    outer = np.maximum(smoothstep(.24, .16, rua) * smoothstep(.15, .45, t1), smoothstep(.20, .12, rfa) * smoothstep(1.0, .70, t2))
    ridge = outer * smoothstep(.10, .55, -.72 * n[:, 0] - .62 * n[:, 2] + .15 * n[:, 1])
    crown = smoothstep(1.70, 1.78, y) * smoothstep(1.02, .86, z) * smoothstep(.62, .74, z) * smoothstep(.10, -.10, x - .03)
    r['plates'] = np.maximum.reduce([back, cap, ridge * .95, crown * .8])
    r['t2'], r['t1'], r['t4'], r['t3'] = t2, t1, t4, t3
    pads = np.zeros(len(p), np.float32)
    for s, girth in (('R_', .034), ('L_', .024)):
        for j in range(4):
            d, t = segment(p, J[f'{s}f{j}b'], J[f'{s}f{j}c'])
            pads = np.maximum(pads, smoothstep(girth * 1.7, girth * 1.1, d) * smoothstep(-.1, .45, n[:, 1] + .3 * n[:, 2]))
    r['callus'] = pads
    return r


def scatter(p, weight, size, tries=60000, seed=5):
    """Uneven plates: each takes the room its own size asks for."""
    rng = np.random.default_rng(seed)
    pick = np.flatnonzero(weight > .35)
    pick = rng.permutation(pick)[:tries]
    pick = pick[np.argsort(-size[pick] + rng.normal(0, .010, len(pick)))]
    keep, rad = np.empty((0, 3), np.float32), np.empty(0, np.float32)
    for i in pick:
        if len(keep) and np.any(((keep - p[i]) ** 2).sum(1) < (.92 * (rad + size[i])) ** 2):
            continue
        keep, rad = np.vstack([keep, p[i]]), np.append(rad, size[i])
    return keep, rad


def carve(mesh):
    """Displace the dense mesh and return the masks used for painting."""
    p, n = mesh.p.copy(), mesh.normals()
    r = regions(p, n)
    x, y, z = p.T
    # ---- bony plates
    w = np.clip(r['plates'] + .22 * noise(p, .16, 3) * (r['plates'] > .02), 0, 1)
    size = lerp(.026, .078, smoothstep(.40, .05, r['spine']) ** 1.4) * (1 + .22 * noise(p, .11, 9))
    size = np.maximum(size, .050 * smoothstep(.3, 0, np.linalg.norm(p - JOINTS['R_shoulder'], axis=1)))
    size = np.where(r['head'] > .3, .024, size)
    seeds, rad = scatter(p, w, size)
    idx = np.flatnonzero(w > .02)
    border, inside, rank, tiltv = (np.zeros(len(p), np.float32) for _ in range(4))
    wob = np.stack([noise(p[idx], .045, 20 + k) for k in range(3)], 1) * .009
    tail = V(0, -.55, -.84)
    for s in range(0, len(idx), 60000):
        i = idx[s:s + 60000]
        q = p[i] + wob[s:s + 60000]
        d = np.sqrt(((q[:, None] - seeds[None]) ** 2).sum(2)) - rad
        a = d.argmin(1)
        da = d[np.arange(len(i)), a]
        d[np.arange(len(i)), a] = 9
        border[i] = .5 * (d.min(1) - da)
        inside[i] = np.clip(-da / rad[a], -1, 1)
        rank[i] = rad[a]
        tiltv[i] = ((q - seeds[a]) @ tail) / rad[a]
    onto = smoothstep(.22, .48, w)
    body = smoothstep(.0, .010, border - .0035)
    dome = np.clip(border / np.maximum(rank, .02), 0, 1.2)
    rings = .5 + .5 * np.sin(border * 1150 + 5 * noise(p, .05, 31))
    lift = rank * (.17 + .20 * np.sqrt(dome) + .15 * np.clip(tiltv, -1, 1)) * body
    lift += rank * .10 * smoothstep(.35, 0, np.abs(noise(p, .055, 40))) * body * dome
    lift += body * (.0010 * rings * smoothstep(.030, .004, border) + .0022 * fbm(p, .030, 3, 44) - .0022 * smoothstep(.45, .75, noise(p, .012, 47)))
    crack = onto * (1 - smoothstep(0, .006, border))
    h = onto * (lift - .0065 * (1 - smoothstep(0, .008, border)))
    plate = onto * body
    # ---- tears: hide split over wet muscle, mostly on the injured side
    # Fibres run along the nearest limb; across it they stay fine.
    axis = np.zeros_like(p)
    for a, b, m in (('R_shoulder', 'R_elbow', r['rArm']), ('R_elbow', 'R_wrist', smoothstep(.1, .3, r['t2']) * r['rArm']), ('L_shoulder', 'L_elbow', r['lArm']), ('L_elbow', 'L_wrist', smoothstep(.1, .3, r['t4']) * r['lArm'])):
        u = JOINTS[b] - JOINTS[a]
        axis = lerp(axis, u / np.linalg.norm(u), m[:, None])
    trunk = 1 - np.clip(np.linalg.norm(axis, axis=1), 0, 1)
    axis += trunk[:, None] * (np.array([[.55, .25, .8]]) * [1, 1, 1]) * np.stack([np.sign(x), np.ones_like(x), np.ones_like(x)], 1)
    axis /= np.linalg.norm(axis, axis=1, keepdims=True)
    along = (p * axis).sum(1, keepdims=True)
    fibre = p - axis * along * .90
    # The fibre coordinate also shortens the tears across a limb.
    slit = noise(p - axis * along * .62, .062, 60) + .35 * noise(p, .05, 63)
    where = np.clip(r['rArm'] * .95 + .16 * smoothstep(-.1, -.5, x) * (1 - r['leg']) + .10 * r['lArm'] - .30 * r['lHand'] - .55 * r['head'] - .8 * r['rHand'] + .10 * r['leg'] * (x < 0), 0, 1)
    near = smoothstep(.02, .20, w) * smoothstep(.60, .30, w)       # skin gives way next to the plates
    cut = slit + .42 * where + .34 * near * (.45 + where) - .55 * (1 - np.clip(where * 2.2 + .7 * near, 0, 1))
    tear = smoothstep(.80, .88, cut) * (1 - onto)
    rim = smoothstep(.66, .80, cut) * (1 - smoothstep(.80, .86, cut)) * (1 - onto)
    strands = .5 + .5 * np.sin(noise(fibre, .011, 70) * 9 + noise(fibre, .030, 71) * 7)
    h += rim * .0040 - tear * (.0075 - .0042 * strands)
    # ---- hide: folds, polygonal creases, veins
    skin = (1 - onto) * (1 - tear)
    stretch = p + np.stack([noise(p, .09, 80 + k) for k in range(3)], 1) * .016
    creased = cells(stretch * (1, 1.25, 1), .0230)
    fine = cells(stretch, .0095)
    human = np.clip(r['lHand'] * .9 + r['lArm'] * .75 + r['head'] * .72, 0, 1)
    rough = skin * lerp(1, .32, human)
    h += rough * (.0019 * smoothstep(0, .55, creased) + .00075 * smoothstep(0, .6, fine))
    folds = ridged(stretch * (1, 1.9, 1), .085, 90) ** 5
    soft = np.clip(.35 + .8 * smoothstep(.62, .45, z) * smoothstep(1.3, 1.05, y) + .9 * r['foot'], 0, 1)
    h += skin * .0050 * (folds - .25) * soft * lerp(1, .35, human)
    # Neck, elbow and wrist creases run round the limb.
    for a, b, c, m in (('R_elbow', 'R_wrist', .96, 'rArm'), ('L_elbow', 'L_wrist', .95, 'lArm'), ('R_shoulder', 'R_elbow', .98, 'rArm'), ('L_shoulder', 'L_elbow', .98, 'lArm')):
        d, t = segment(p, JOINTS[a], JOINTS[b])
        near_joint = np.exp(-((np.linalg.norm(p - lerp(JOINTS[a], JOINTS[b], c), axis=1)) / .085) ** 2)
        h -= skin * near_joint * .0024 * smoothstep(.55, .95, np.sin(t * 95 + 2.2 * noise(p, .06, 95)))
    vein = np.zeros(len(p), np.float32)
    for s, amp in ((.17, 1.), (.105, .7)):
        warped = p + np.stack([noise(p, .07, 100 + k) for k in range(3)], 1) * .030
        line = smoothstep(.055, .012, np.abs(noise(warped - axis * along * .55, s, 104 + int(s * 100))))
        vein = np.maximum(vein, line * amp)
    vascular = np.clip(r['rArm'] + .8 * r['lArm'] + .7 * r['rHand'] + .6 * r['lHand'] + .55 * r['head'] + .35 * smoothstep(.1, .5, n[:, 2]) + .3 * r['leg'], 0, 1)
    vein *= skin * vascular * smoothstep(-.35, .25, noise(p, .20, 120))
    h += vein * .0032
    # ---- the face he still has: worry lines, and the folds a snarl cuts
    q = scan_space(p)
    u, up, deep = q[:, 0] + .11, q[:, 1], q[:, 2]
    front = r['head'] * (1 - onto) * smoothstep(.8, 1.4, deep)
    lines = smoothstep(.55, 1., np.sin(up * 24 + 1.6 * noise(p, .035, 130) + .9 * np.abs(u))) * smoothstep(2.05, 2.25, up) * smoothstep(3.0, 2.6, up)
    frown = smoothstep(.35, 1., np.sin(np.abs(u) * 27 + .8 * noise(p, .02, 131))) * smoothstep(.34, .10, np.abs(u)) * np.exp(-((up - 1.98) / .20) ** 2)
    nose = smoothstep(.45, 1., np.sin(up * 38 - np.abs(u) * 14)) * np.exp(-((np.abs(u) - .22) / .15) ** 2 - ((up - 1.52) / .24) ** 2)
    bend = np.abs(u) - (.36 + .46 * smoothstep(1.20, .20, up))
    smile = np.exp(-(bend / .050) ** 2) * smoothstep(-.05, .30, up) * smoothstep(1.30, 1.05, up)
    crow = smoothstep(.3, 1., np.sin(np.arctan2(up - 1.70, np.abs(u) - .98) * 11)) * np.exp(-((np.abs(u) - 1.18) / .16) ** 2 - ((up - 1.66) / .26) ** 2)
    pores = smoothstep(.35, .85, noise(p, .0042, 133))
    h -= front * (.0017 * lines + .0021 * frown + .0014 * nose + .0036 * smile + .0011 * crow + .0005 * pores)
    h += front * .0020 * np.exp(-((bend + .085) / .06) ** 2) * smoothstep(0, .30, up) * smoothstep(1.30, 1.05, up)
    mesh.p = p + n * h[:, None].astype(np.float32)
    # Let the plates' under-edges and tears settle without losing their lips.
    mesh.p = .7 * mesh.p + .3 * mesh.mean(mesh.p)
    print('plates', len(seeds), 'tear', round(float(tear.mean()), 3))
    return dict(r, plate=plate, crack=crack, tear=tear, rim=rim, vein=vein, creased=creased, fine=fine, border=border, dome=dome, rank=rank, rings=rings * body,
                strands=strands, human=human, onto=onto, rest=p)


def r_foot(m):
    return m['foot'].astype(np.float32)


def scan_space(p):
    from head import CENTRE, PLACE, PITCH, SCALE
    q = p.astype(np.float64) - PLACE
    c, s = np.cos(-PITCH), np.sin(-PITCH)
    q = np.stack([q[:, 0], q[:, 1] * c - q[:, 2] * s, q[:, 1] * s + q[:, 2] * c], 1)
    return (q / SCALE + CENTRE).astype(np.float32)


def rgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32)


def paint(mesh, m):
    """Linear base colour, roughness and wetness per vertex."""
    p, x, y, z = m['rest'], *m['rest'].T
    mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[:, None]
    big, mid, small = fbm(p, .30, 3, 200), fbm(p, .09, 3, 210), noise(p, .010, 220)
    cavity = smoothstep(.0002, -.0011, mesh.curvature(1))
    ridge = smoothstep(.0002, .0011, mesh.curvature(1))
    # Curtis's own brown skin survives on the left arm and the face.
    man = mix(rgb('#583b2b'), rgb('#76513b'), .5 + .6 * mid)
    man = mix(man, rgb('#6b3a30'), .22 * m['head'] * smoothstep(-.2, .5, mid))
    hide = mix(rgb('#3d3a30'), rgb('#5d5847'), .5 + .8 * mid)
    hide = mix(hide, rgb('#2a302b'), smoothstep(-.1, .6, big))
    belly = smoothstep(.1, -.6, mesh.normals()[:, 1]) * (1 - m['leg'])
    hide = mix(hide, rgb('#8d7a66'), .55 * belly)
    keep = np.clip(1.15 * m['human'] + .35 * smoothstep(.15, .55, x) - .55 * smoothstep(.0, -.25, x) + .45 * big + .10 * mid - .10, 0, 1)
    col = mix(hide, man, smoothstep(.30, .62, keep))
    # Bruised, congested tissue where the two meet and around the tears.
    front = np.exp(-((keep - .46) / .13) ** 2)
    col = mix(col, rgb('#4a2430'), .55 * front)
    col = mix(col, rgb('#5a1f1c'), .75 * np.clip(m['rim'], 0, 1))
    col = mix(col, rgb('#2b2c3a'), .55 * m['vein'])
    col = mix(col, rgb('#1d1714'), .60 * np.maximum(cavity, .6 * (1 - smoothstep(0, .30, m['creased'])) * (1 - .7 * m['human'])))
    col = mix(col, rgb('#a08a70'), .22 * ridge * (1 - m['human']))
    callus = np.clip(m['callus'] + r_foot(m) * smoothstep(.10, .03, y), 0, 1)
    col = mix(col, rgb('#241d19'), .7 * callus)
    # Muscle: dark and glazed, paler along the raised strands.
    meat = mix(rgb('#3a0b0b'), rgb('#5e1d19'), m['strands'])
    meat = mix(meat, rgb('#94705f'), .45 * smoothstep(.82, 1., m['strands']))
    col = mix(col, meat, m['tear'])
    claw = np.zeros(len(p), np.float32)
    for s, g in (('R_', .034), ('L_', .024)):
        for j in 'f0', 'f1', 'f2', 'f3', 't':
            a, b = (JOINTS[f'{s}{j}{k}'] for k in ('ct' if j != 't' else 'bt'))
            d = b - a
            far = ((p - a) @ d) / (d @ d)
            top = smoothstep(-.25, .25, ((p - a - far[:, None] * d) @ V(0, 1, .25)) / g)
            claw = np.maximum(claw, smoothstep(.50, .62, far) * np.maximum(top, smoothstep(1.0, 1.12, far)) * (np.linalg.norm(p - b, axis=1) < g * 3.2))
    nail = mix(rgb('#6d5a48'), rgb('#2a2422'), np.clip(m['rHand'] + .25 * small, 0, 1))
    col = mix(col, nail, .92 * claw)
    q = scan_space(p)
    scalp = m['head'] * smoothstep(1.60, 1.68, y - .10 * smoothstep(.95, .75, z)) * smoothstep(-.03, .04, x) * smoothstep(1.045, .99, z) * (1 - m['onto'])
    col = mix(col, rgb('#15100d'), .85 * scalp)
    rim = np.zeros(len(p), np.float32)
    for c in ((-.76, 1.70, 1.65), (.50, 1.67, 1.67)):
        rim = np.maximum(rim, smoothstep(.62, .34, np.linalg.norm((q - np.array(c)) * (1, 1.25, .8), axis=1)))
    col = mix(col, rgb('#3a1210'), .55 * rim * m['head'])
    # Horn: charcoal at the root, worn and yellowed on the crown.
    horn = mix(rgb('#17171a'), rgb('#3b3a37'), .35 + .5 * m['dome'] + .5 * mid)
    horn = mix(horn, rgb('#8a7a5e'), .75 * smoothstep(.35, .95, ridge + .35 * m['dome'] + .3 * small - .1))
    horn = mix(horn, rgb('#0d0c0d'), .30 * m['rings'])
    col = mix(col, horn, m['plate'])
    col = mix(col, rgb('#3d0f0e'), .85 * m['crack'] * (1 - .5 * m['plate']))
    col *= (1 + .16 * small)[:, None]
    rough = np.full(len(p), .62, np.float32)
    rough += .08 * mid - .10 * m['human'] - .10 * smoothstep(.2, .7, big)
    rough = lerp(rough, .24, np.clip(m['tear'] + .7 * m['crack'] + .5 * m['rim'], 0, 1))
    rough = lerp(rough, .46 + .16 * small, m['plate'])
    rough = lerp(rough, .80, .6 * callus)
    rough = lerp(rough, .34, claw)
    rough = lerp(rough, .45, .7 * rim * m['head'])
    # How much light bleeds through: flesh most, horn hardly any.
    flesh = np.clip(.45 + .35 * m['human'] + .5 * m['tear'] + .25 * belly - .9 * m['plate'], 0, 1)
    return np.clip(col, 0, 1).astype(np.float32), np.clip(rough, .12, 1).astype(np.float32), flesh.astype(np.float32)


# ------------------------------------------------------------ what he wore
def cloth(mesh, kind):
    """Rags cut from the body's own surface, bridged and lifted off it."""
    J, p, n = JOINTS, mesh.p, mesh.normals()
    r = regions(p, n)
    x, y, z = p.T
    fray = .075 * noise(p, .075, 300) + .035 * noise(p, .022, 301) + .012 * noise(p, .009, 302)
    if kind == 'jeans':
        up = V(0, .68, .73)
        waist = .235 + .03 * np.sin(x * 9) - (p - J['pelvis']) @ up
        edge = np.full(len(p), -1., np.float32)
        for s, stop in (('R_', .62), ('L_', 1.02)):
            d, t = segment(p, J[s + 'hip'], J[s + 'knee'])
            low, _ = segment(p, J[s + 'knee'], J[s + 'ankle'])
            ab = J[s + 'knee'] - J[s + 'hip']
            along = ((p - J[s + 'hip']) @ ab) / (ab @ ab)
            mine = (np.sign(x) == np.sign(J[s + 'hip'][0])) | (np.abs(x) < .02)
            edge = np.where(mine & (d < .50), np.maximum(edge, (stop - along) * .43), edge)
        w = np.minimum(waist + .25 * fray, edge + fray)
        w = np.where((z > -.02) | (r['lHand'] > .1) | (r['rHand'] > .1) | (r['rArm'] > .3) | (r['lArm'] > .3), -1, w)
        lift, passes = .016, 16
    else:
        _, t = segment(p, J['L_shoulder'], J['L_elbow'])
        sleeve = np.minimum((.62 - t) * .6, .20 - segment(p, J['L_shoulder'], J['L_elbow'])[0])
        drape = np.minimum.reduce([x - .135 - .10 * smoothstep(1.5, 1.2, y), y - 1.20, z + .30, .54 - z])
        w = np.maximum(sleeve, drape) + fray * 1.15 - .16 * smoothstep(.25, .6, r['plates']) - .4 * r['head']
        lift, passes = .013, 11
    keep = w > 0
    faces = mesh.q[keep[mesh.q].all(1)]
    used = np.unique(faces)
    ren = np.full(len(p), -1)
    ren[used] = np.arange(len(used))
    piece = Mesh(p[used], ren[faces])
    # Only the largest scraps survive.
    lab = np.arange(len(used))
    while True:
        new = lab.copy()
        np.minimum.at(new, piece.a, lab[piece.b])
        np.minimum.at(new, piece.b, lab[piece.a])
        new = new[new]
        if (new == lab).all():
            break
        lab = new
    big = np.bincount(lab, minlength=len(lab)) > 300
    faces = piece.q[big[lab[piece.q]].all(1)]
    use2 = np.unique(faces)
    ren = np.full(len(used), -1)
    ren[use2] = np.arange(len(use2))
    piece = Mesh(piece.p[use2], ren[faces])
    body = piece.p.copy()
    normal = piece.normals()
    piece.p = piece.smooth(piece.p, passes)
    # Cloth never sinks below the skin it covers.
    under = ((piece.p - body) * normal).sum(1)
    piece.p = piece.p + normal * np.maximum(lift - under, 0)[:, None]
    piece.p = piece.smooth(piece.p, 3)
    q = piece.p
    if kind == 'jeans':
        # The waistband holds; everything below it hangs.
        hold = smoothstep(.075, .030, .235 + .03 * np.sin(q[:, 0] * 9) - (q - J['pelvis']) @ V(0, .68, .73))
    else:
        hold = .55 * smoothstep(1.66, 1.78, q[:, 1]) * smoothstep(.20, .34, q[:, 0])
    return piece, hold.astype(np.float32)


def boundary(piece):
    """Vertices along the torn edges."""
    q, n = piece.q, len(piece.p)
    lo, hi = np.minimum(q, np.roll(q, -1, 1)).astype(np.int64), np.maximum(q, np.roll(q, -1, 1)).astype(np.int64)
    e, c = np.unique((lo * n + hi).ravel(), return_counts=True)
    e = e[c == 1]
    return np.unique(np.r_[e // n, e % n])


def dye(piece, kind):
    """Finish the draped cloth: fine creases, wear, dirt and blood."""
    J = JOINTS
    rim = boundary(piece)
    edge = np.zeros(len(piece.p), np.float32)
    edge[rim] = 1
    for _ in range(10):
        edge = np.maximum(edge, .86 * piece.mean(edge) * 1.12).clip(0, 1)
    split = lambda m, v: (m.subdivide(), np.r_[v, .5 * (v[m.a] + v[m.b]), v[m.q].mean(1)])
    piece, e2 = split(Mesh(piece.p, piece.q), edge)
    piece.p = piece.smooth(piece.p, 1)
    fine, e2 = split(piece, e2)
    q, normal = fine.p, fine.smooth(fine.normals(), 2)
    fine.p = q + normal * (.0012 * fbm(q, .022, 3, 330) + .0006 * noise(q, .006, 331))[:, None]
    cav, top = smoothstep(.0003, -.0009, fine.curvature(4)), smoothstep(.0001, .0008, fine.curvature(4))
    dirt = smoothstep(-.1, .6, fbm(q, .16, 3, 340))
    mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[:, None]
    if kind == 'jeans':
        c = mix(rgb('#33404e'), rgb('#566676'), .45 + .6 * fbm(q, .10, 3, 341))
        # Worn pale on the seat, the thighs and every raised crease.
        c = mix(c, rgb('#8d99a1'), .50 * top + .28 * smoothstep(.1, .7, fbm(q, .20, 2, 342)))
        c = mix(c, rgb('#b3b7b4'), .60 * smoothstep(.45, .95, e2))
        for s in ('R_', 'L_'):
            out = V(-1 if s == 'R_' else 1, .25, .15)
            d, t = segment(q, J[s + 'hip'], J[s + 'knee'])
            seam = np.exp(-(((q - J[s + 'hip'] - t[:, None] * (J[s + 'knee'] - J[s + 'hip'])) @ np.cross(out / np.linalg.norm(out), (J[s + 'knee'] - J[s + 'hip']) / np.linalg.norm(J[s + 'knee'] - J[s + 'hip']))) / .0045) ** 2)
            seam *= ((q[:, 0] * out[0]) > .08)
            c = mix(c, rgb('#1c232b'), .55 * seam)
            fine.p += normal * (.0016 * seam)[:, None]
    else:
        c = mix(rgb('#242426'), rgb('#3a3a3c'), .45 + .5 * fbm(q, .10, 3, 341))
        c = mix(c, rgb('#6a6866'), .35 * smoothstep(.55, 1., e2))
    c = mix(c, rgb('#2a211a'), .50 * dirt)
    blood = .25 * smoothstep(.1, -.3, q[:, 0]) if kind == 'jeans' else .30 * smoothstep(.36, .20, q[:, 0])
    c = mix(c, rgb('#2b0d0b'), .70 * smoothstep(.18, .55, fbm(q, .11, 3, 350) + blood))
    c = mix(c, rgb('#0f1012'), .45 * cav)
    return fine, c.astype(np.float32), (.84 + .08 * dirt).astype(np.float32)


def threads(piece, count=150, seed=9):
    """Loose cotton along the torn hems."""
    rng = np.random.default_rng(seed)
    rim, n = boundary(piece), piece.normals()
    inward = piece.smooth(piece.p, 6) - piece.p
    out = [i for i in rng.permutation(rim) if np.linalg.norm(inward[i]) > 1e-4][:count]
    P, Q = [], []
    for i in out:
        d = -inward[i] / np.linalg.norm(inward[i]) + rng.normal(0, .35, 3) + .3 * n[i]
        d /= np.linalg.norm(d)
        length, t = rng.uniform(.012, .042), np.linspace(0, 1, 6)
        side = np.cross(d, n[i]); side /= np.linalg.norm(side)
        c = piece.p[i] + np.outer(t * length, d) + np.outer(np.sin(t * rng.uniform(2, 6)) * length * .22, side)
        c[:, 1] -= .9 * length * t ** 2
        tan = np.gradient(c, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True)
        u = np.cross(tan, n[i]); u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-6)
        v = np.cross(tan, u)
        w = .0011 * (1 - .5 * t)[:, None]
        base = sum(len(o) for o in P)
        P.append(np.concatenate([c + w * (np.cos(g) * u + np.sin(g) * v) for g in (0, 2.094, 4.189)]))
        k = np.arange(5)
        for e in range(3):
            f = (e + 1) % 3
            Q.append(base + np.stack([e * 6 + k, f * 6 + k, f * 6 + k + 1, e * 6 + k + 1], 1))
    return np.vstack(P).astype(np.float32), np.vstack(Q)


def curls(mesh, count=620, seed=3):
    """What is left of the afro, on the side the plates have not reached."""
    rng = np.random.default_rng(seed)
    p, n = mesh.p, mesh.normals()
    r = regions(p, n)
    x, y, z = p.T
    w = r['head'] * smoothstep(1.60, 1.68, y - .10 * smoothstep(.95, .75, z)) * smoothstep(-.03, .05, x) * smoothstep(1.045, .99, z) * smoothstep(.40, .15, r['plates'])
    w = np.maximum(w, .5 * r['head'] * smoothstep(.10, .15, x) * smoothstep(1.56, 1.62, y) * smoothstep(.92, .86, z))
    pick = np.flatnonzero(w > .2)
    pick = pick[rng.random(len(pick)) < w[pick]]
    pick = rng.permutation(pick)[:count]
    P, Q = [], []
    for i in pick:
        d = n[i] + rng.normal(0, .45, 3)
        d = d / np.linalg.norm(d)
        a = np.cross(d, V(0, 1, .3)); a /= np.linalg.norm(a)
        b = np.cross(d, a)
        length, turns, rad = rng.uniform(.014, .046), rng.uniform(1.2, 2.6), rng.uniform(.005, .010)
        ph, t = rng.uniform(0, 6.3), np.linspace(0, 1, 7)
        c = p[i] - n[i] * .004 + np.outer(t * length, d) + rad * np.sqrt(t)[:, None] * (np.outer(np.cos(ph + t * turns * 6.3), a) + np.outer(np.sin(ph + t * turns * 6.3), b))
        c[:, 1] -= .010 * t ** 2
        tan = np.gradient(c, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True)
        u = np.cross(tan, d); u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-6)
        v = np.cross(tan, u)
        w_ = .0042 * (1 - .72 * t ** 2)[:, None]
        base = sum(len(o) for o in P)
        P.append(np.concatenate([c + w_ * (np.cos(g) * u + np.sin(g) * v) for g in (0, 2.094, 4.189)]))
        k = np.arange(6)
        for e in range(3):
            f = (e + 1) % 3
            Q.append(base + np.stack([e * 7 + k, f * 7 + k, f * 7 + k + 1, e * 7 + k + 1], 1))
    return np.vstack(P).astype(np.float32), np.vstack(Q)
