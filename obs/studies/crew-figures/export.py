"""Everything the cabin needs of one head, in one file, and its pictures as WebP.

The file is a JSON list of arrays followed by the arrays, quantised; src/obs/crew-head.js reads it.
"""
import json
import os
import struct
import subprocess
import numpy as np
import face
import hair
from scan import MID, SHRINK, FORWARD, HEAD_Y, settle
from sculpting import smoothstep, lerp, unit, normals

PUBLIC = os.environ.get('CREW_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/obs/crew')

class File:
    def __init__(self, **info):
        self.info, self.blob, self.meshes = info, b'', {}

    def array(self, mesh, name, a, kind='f'):
        """kind: f positions (16 bit over their box), n directions, d rough directions, i indices, b bytes 0..1"""
        a = np.asarray(a)
        k = a.shape[1] if a.ndim > 1 else 1
        flat = a.reshape(len(a), k)
        e = dict(name=name, size=k, count=len(a))
        if kind == 'f':
            lo, hi = flat.min(0), flat.max(0)
            s = np.maximum(hi - lo, 1e-9) / 65535
            raw = np.round((flat - lo) / s).astype('<u2')
            e.update(type='u16', low=[float(v) for v in lo], step=[float(v) for v in s])
        elif kind == 'n':
            raw = np.round(np.clip(flat, -1, 1) * 32767).astype('<i2')
            e.update(type='i16', low=[0] * k, step=[1 / 32767] * k)
        elif kind == 'd':
            raw = np.round(np.clip(flat, -1, 1) * 127).astype('<i1')
            e.update(type='i8', low=[0] * k, step=[1 / 127] * k)
        elif kind == 'b':
            raw = np.round(np.clip(flat, 0, 1) * 255).astype('u1')
            e.update(type='u8', low=[0] * k, step=[1 / 255] * k)
        else:
            raw = flat.astype('<u2' if flat.max() < 65536 else '<u4')
            e.update(type='u16' if flat.max() < 65536 else 'u32')
        self.blob += b'\0' * (-len(self.blob) % 4)
        e['at'] = len(self.blob)
        self.blob += raw.tobytes()
        self.meshes.setdefault(mesh, []).append(e)

    def save(self, path):
        head = json.dumps(dict(self.info, meshes=self.meshes), separators=(',', ':')).encode()
        head += b' ' * (-len(head) % 4)
        open(path, 'wb').write(b'CREW' + struct.pack('<I', len(head)) + head + self.blob)


def jaw(head):
    """How the points move when the mouth opens: the lower lip, teeth and chin swing about the hinge."""
    s, p = head.scan, head.open
    u = np.abs(s[:, 0] - MID)
    away = smoothstep(.42, 1.30, u)
    line = lerp(.45 - .20 * np.minimum(u, .5) ** 2, .80, away)
    band = .012 + .42 * away
    w = smoothstep(line + band, line - band, s[:, 1])
    lips = (head.part['mouth'] != 0) & (u < .47)
    w[lips] = np.where(head.part['mouth'][lips] < 0, 1, 0) * lerp(1, w[lips], smoothstep(.40, .47, u[lips]))
    w *= smoothstep(-1.45, -.55, s[:, 1]) * smoothstep(-.2, .9, s[:, 2])
    return swing(p, w) - p


def swing(p, w, angle=np.radians(9)):
    c = np.array([.95, .15])
    y, z = p[:, 1] - c[0], p[:, 2] - c[1]
    a = angle * w
    q = p.copy()
    q[:, 1], q[:, 2] = c[0] + y * np.cos(a) - z * np.sin(a), c[1] + y * np.sin(a) + z * np.cos(a)
    return q


def teeth(head):
    """Two plain rows, only ever seen behind parted lips."""
    P, F, low = [], [], []
    for upper in (True, False):
        a = np.linspace(-1.25, 1.25, 81)
        tooth = np.abs(np.sin(a / 1.25 * np.pi * 5 + np.pi / 2 * 0))
        rows = []
        for v in np.linspace(0, 1, 5):
            y = lerp(.66, .475, v) if upper else lerp(.24, .425, v)
            r = .90 + .030 * tooth ** .4 - .05 * (v - .3) ** 2
            rows.append(np.stack([MID + .60 * r * np.sin(a), np.full_like(a, y) - (.012 if upper else -.012) * (tooth < .35) * (v > .9), 1.12 + r * np.cos(a)], 1))
        n = sum(map(len, P))
        P.append(np.concatenate(rows))
        i = n + np.arange(5 * 81).reshape(5, 81)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        t = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        F.append(t if upper else t[:, ::-1])
        low.append(np.full(405, 0. if upper else 1.))
    p = head.shape(np.concatenate(P))
    return p, np.vstack(F), swing(p, np.concatenate(low)) - p


def lashes(head):
    """Tapered hairs from each margin, standing where the lid is, open and shut."""
    rng = np.random.default_rng(5)
    A, B = [], []
    for k, eye in head.eyes.items():
        for half, grid in head.rims[k].items():
            fine = head.who == 'milo' or hasattr(head, 'person')      # (both men, since Curtis has such lids too)
            n = (150 if fine else 90) if half > 0 else (64 if fine else 24)
            size = (.062 if fine else .058) if half > 0 else (.026 if fine else .020)
            s = np.clip(np.sort(rng.uniform((.17 if half > 0 else .24) if fine else .06, .97, n)), 0, 1)
            nose = s.copy()                                   # 0 at the nose, 1 at the temple, whichever way the row runs
            if fine and abs(head.open[grid[0][0], 0] - eye.outer[0]) < abs(head.open[grid[0][0], 0] - eye.inner[0]):
                s = 1 - s
            s = s * (len(grid[0]) - 1)
            i = np.minimum(s.astype(int), len(grid[0]) - 2)
            t = (s - i)[:, None]
            jit = rng.normal(0, .16, (n, 3))
            long = size * rng.uniform(.65, 1.1, n) * np.sin(np.clip((nose if fine else s / (len(grid[0]) - 1)) * 1.15, .15, 1) * np.pi * .86) ** .5
            if fine:                                          # short by the nose, longest over the outer third
                long *= lerp(.45, 1.08, smoothstep(.12, .72, nose))
            for pose, out, tilt in ((head.open, A, 30 if half > 0 else -45), (head.closed, B, -34 if half > 0 else -58)):
                m = pose[grid[0]]
                at = m[i] * (1 - t) + m[i + 1] * t
                along = unit(m[i + 1] - m[i])
                r = unit(at - eye.c)
                up = unit(np.cross(r, along)) * np.sign(np.cross(r, along)[:, 1:2])
                a = np.radians(tilt)
                way = unit(r * np.cos(a) + up * np.sin(a) + jit + (at - eye.c) * [1.6, 0, 0])
                lift = .55 if half > 0 else -.25
                if fine and pose is head.closed:              # shut, the lashes lie down over the cheek, those by the corners as well
                    lift = .10 if half > 0 else -.10
                    way = unit(way * [1, 1, 1] + [0, -.35, 0])
                bend = unit(way + np.array([0, lift, 0]))
                mid = at + way * (long * .55)[:, None]
                tip = mid + bend * (long * .5)[:, None]
                w = along * (.0020 if fine else .0022)
                out.append(np.stack([at - w, at + w, mid - w * .6, mid + w * .6, tip], 1))
    a, b = np.concatenate(A), np.concatenate(B)
    n = len(a)
    f = (np.arange(n)[:, None, None] * 5 + np.array([[0, 1, 3], [0, 3, 2], [2, 3, 4]])[None]).reshape(-1, 3)
    return a.reshape(-1, 3), f, b.reshape(-1, 3) - a.reshape(-1, 3)


def run(head, out, drawn=None):
    who = head.who
    if drawn is not None:
        return run_drawn(drawn, head)
    os.makedirs(PUBLIC, exist_ok=True)
    eyes = [dict(side=k, centre=[float(v) for v in settle(e.c)], radius=float(e.radius * (1 - SHRINK))) for k, e in head.eyes.items()]
    mouth = head.shape(np.array([[MID, .447, 2.21]]))
    if who == 'milo':                                  # where his lips meet, on their surface: the deepest place of the line between them
        ys = mouth[0, 1] + np.linspace(-.035, .035, 57)
        zs = face.front(head.open, head.f, np.full(57, MID), ys)
        k = np.argmin(np.where(zs > zs.max() - .15, zs, 9.))
        print('>> mouth moved', ((ys[k] - mouth[0, 1]) * 52.5).round(2), 'mm up', ((zs[k] - mouth[0, 2]) * 52.5).round(2), 'mm forward')
        mouth = np.array([[MID, ys[k], zs[k]]])
    mouth = settle(mouth)[0]
    file = File(who=who, eyes=eyes, forward=FORWARD, mouth=[float(v) for v in mouth])
    # Only the neck goes down into the collar; the scan's shoulders are the body's business.
    p, f, uv = head.open, head.f, head.uv
    c = p[f].mean(1)
    # ... that is, to just under the collar, which slants down to the breastbone (NECKLINE in milo-body.js).
    m = settle(c) * .055 + [0, HEAD_Y, -.009]
    f_keep = (m[:, 1] > 1.546 - .30 * m[:, 2] - .038) & ((c[:, 1] > -.95) | (np.hypot(m[:, 0], m[:, 2] + .012) < .118))
    f, uv = f[f_keep], uv[f_keep]
    # One vertex per place in the texture.
    key = np.c_[f.reshape(-1), np.round(uv.reshape(-1, 2) * 8192).astype(int)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = f.reshape(-1)[first]
    index = inv.reshape(-1, 3)
    whole = lambda q: normals(settle(q), head.f)
    P, C, J = settle(p), settle(head.closed), settle(p + jaw(head))
    N, NC, NJ = whole(p), whole(head.closed), whole(p + jaw(head))
    # What goes down inside the shirt is drawn in, clear of the cloth when the neck bends.
    below = 1.546 - .30 * (P[:, 2] * .055 - .009) - (P[:, 1] * .055 + HEAD_Y)
    tuck = (N * (.0075 * smoothstep(.002, .024, below))[:, None]) / .055
    P, C, J = P - tuck, C - tuck, J - tuck
    wet = np.zeros(len(p))
    for k, rim in head.rims.items():
        for grid in rim.values():
            # (not in the very corners: there the rim comes through thin skin and shows as a red point)
            a, b = head.eyes[k].inner[0], head.eyes[k].outer[0]
            t = (p[grid[0], 0] - a) / (b - a)
            along = smoothstep(.10, .30, t) * smoothstep(1.0, .92, t)
            if who == 'milo':                                  # his lids are modelled right into the corners: wet flesh shows by the nose
                along = smoothstep(.02, .06, t) * smoothstep(1.0, .95, t)
            wet[grid[1]] = np.maximum(wet[grid[1]], .55 * along)
            wet[grid[2:]] = along
            if who == 'milo':
                nose = smoothstep(.0, .035, t) * smoothstep(.24, .13, t)
                wet[grid[1]] = np.maximum(wet[grid[1]], nose)
    file.array('head', 'position', P[v])
    file.array('head', 'normal', N[v], 'n')
    file.array('head', 'uv', uv.reshape(-1, 2)[first])
    file.array('head', 'wet', wet[v], 'b')
    file.array('head', 'index', index.reshape(-1), 'i')
    for name, q, m in (('blink', C, NC), ('jaw', J, NJ)):
        moved = np.flatnonzero((np.abs(q - P)[v] > 2e-5).any(1) | (np.abs(m - N)[v] > 2e-3).any(1))
        file.array('head', name + 'At', moved, 'i')
        file.array('head', name, (q - P)[v][moved])
        file.array('head', name + 'Normal', (m - N)[v][moved] / 2, 'n')

    def mesh(name, q, tri, **more):
        file.array(name, 'position', settle(q))
        file.array(name, 'index', tri.reshape(-1), 'i')
        for k, (a, kind) in more.items():
            file.array(name, k, a, kind)
    q, tri, move = teeth(head)
    mesh('teeth', q, tri, jaw=(settle(q + move) - settle(q), 'f'))
    q, tri, move = lashes(head)
    mesh('lashes', q, tri, blink=(settle(q + move) - settle(q), 'f'))

    def cards(name, g):
        n, m = g['short'].shape[:2]
        file.array(name, 'path', settle(g['short']).reshape(-1, 3))
        if not np.array_equal(g['short'], g['long']):
            file.array(name, 'grown', settle(g['long']).reshape(-1, 3))
        for key in ('facing', 'normal'):
            file.array(name, key, g[key], 'd')
        file.array(name, 'width', np.stack([g['width'], g['wide']], 1) * (1 - SHRINK))
        file.array(name, 'shade', g['shade'] / 2, 'b')
        if 'rooted' in g:                                      # how far the skin under each hair goes with the jaw
            tri, bary = g['rooted']
            root = g['short'][:, 0]
            file.array(name, 'jaw', settle(root + np.einsum('nk,nkj->nj', bary, jaw(head)[head.f[tri]])) - settle(root))
        file.array(name, 'tile', g['tile'], 'i')
    if who == 'milo':
        cards('hair', hair.crop(head))
        cards('beard', hair.scruff(head, 11600))
    else:
        core, curls = hair.afro(head)
        mesh('core', core['p'], core['f'], normal=(normals(settle(core['p']), core['f']), 'n'), edge=(core['edge'], 'b'))
        cards('hair', curls)
        cards('beard', hair.whiskers(head, who, 2400))
    file.save(os.path.join(PUBLIC, who + '.bin'))
    return len(v), len(index)


def run_drawn(face, head):
    """The person's own skin (portrait.py; Curtis's: curtis_skin.py), with the hair, beard and teeth made on the scan's points."""
    import portrait
    os.makedirs(PUBLIC, exist_ok=True)
    q, f, uv = portrait.lighter(face, 70000 if face.who == 'milo' else 52000)      # (the two together stay under 6.5 MB)
    c = q[f].mean(1)
    m = settle(c) * .055 + [0, HEAD_Y, -.009]
    keep = (m[:, 1] > 1.546 - .30 * m[:, 2] - .060) & ((c[:, 1] > -.95) | (np.hypot(m[:, 0], m[:, 2] + .012) < .118))
    f, uv = f[keep], uv[keep]
    where = np.zeros((len(q), 2))
    where[f.reshape(-1)] = uv.reshape(-1, 2)
    under = portrait.Under(face, q, where)
    moved = swing(face.open, face.weight) - face.open
    shut, open_ = under(face.closed - face.open), under(moved)
    P, C, J = settle(q), settle(q + shut), settle(q + open_)
    full = lambda p: under(face.normals(settle(p)))
    N, NC, NJ = (unit(full(p)) for p in (face.open, face.closed, face.open + moved))
    below = 1.546 - .30 * (P[:, 2] * .055 - .009) - (P[:, 1] * .055 + HEAD_Y)
    tuck = (N * (.0075 * smoothstep(.002, .024, below))[:, None]) / .055
    P, C, J = P - tuck, C - tuck, J - tuck
    wet = np.clip(under(face.is_('kapakici').astype(float)), 0, 1)
    key = np.c_[f.reshape(-1), np.round(uv.reshape(-1, 2) * 8192).astype(int)]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v, index = f.reshape(-1)[first], inv.reshape(-1, 3)
    eyes = [dict(side=k, centre=[float(a) for a in settle(e.c)], radius=float(e.radius * (1 - SHRINK))) for k, e in (('R', face.eyes['R']), ('L', face.eyes['L']))]
    # Where the lips meet, on their surface.
    lip = face.person.where('sto')
    ys = lip[1] + np.linspace(-.05, .05, 81)
    zs = frontmost(face.open, face.f, np.full(81, MID), ys)
    k = np.argmin(np.where(zs > zs.max() - .16, zs, 9.))
    mouth = settle(np.array([[MID, ys[k], zs[k]]]))[0]
    who = face.who
    more = face.more() if who != 'milo' else {}
    file = File(who=who, eyes=eyes, forward=FORWARD, mouth=[float(a) for a in mouth], **more)
    skin = dict(P=P[v], N=N[v], C=C[v], NC=NC[v], J=J[v], NJ=NJ[v], uv=uv.reshape(-1, 2)[first], wet=.5 * wet[v])
    # (coloured as the inside of the lids is, near the corner)
    lining = np.flatnonzero(face.is_('kapakici'))
    for k in 'RL':
        a, b, tri, flesh_ = portrait.corners(face, k)
        near = lining[np.argmin(np.linalg.norm(face.open[lining] - face.eyes[k].inner, axis=1))]
        spot = face.uv.reshape(-1, 2)[np.flatnonzero(face.f.reshape(-1) == near)[0]]
        a, b = settle(a), settle(b)
        n, nb = normals(a, tri), normals(b, tri)
        index = np.vstack([index, tri + len(skin['P'])])
        for key_, val in dict(P=a, N=n, C=b, NC=nb, J=a, NJ=n, uv=np.tile(spot, (len(a), 1)), wet=flesh_).items():
            skin[key_] = np.concatenate([skin[key_], val])
    file.array('head', 'position', skin['P'])
    file.array('head', 'normal', skin['N'], 'n')
    file.array('head', 'uv', skin['uv'])
    file.array('head', 'wet', skin['wet'], 'b')
    file.array('head', 'index', index.reshape(-1), 'i')
    for name, a, n in (('blink', skin['C'], skin['NC']), ('jaw', skin['J'], skin['NJ'])):
        go = np.flatnonzero((np.abs(a - skin['P']) > 2e-5).any(1) | (np.abs(n - skin['N']) > 2e-3).any(1))
        file.array('head', name + 'At', go, 'i')
        file.array('head', name, (a - skin['P'])[go])
        file.array('head', name + 'Normal', (n - skin['N'])[go] / 2, 'n')

    def mesh(name, a, tri, **more):
        file.array(name, 'position', settle(a))
        file.array(name, 'index', tri.reshape(-1), 'i')
        for k_, (b, kind) in more.items():
            file.array(name, k_, b, kind)
    a, tri, move = teeth(head)
    a = a + getattr(face, 'bite', 0.)
    mesh('teeth', a, tri, jaw=(settle(a + move) - settle(a), 'f'))
    a, tri, move = lashes(face)
    mesh('lashes', a, tri, blink=(settle(a + move) - settle(a), 'f'))
    if who == 'milo':
        locks = ('hair', hair.crop(head)), ('beard', hair.scruff(head, 11500))
    else:
        core, curls = face.afro(head)
        mesh('core', core['p'], core['f'], normal=(normals(settle(core['p']), core['f']), 'n'), edge=(core['edge'], 'b'))
        locks = ('hair', curls), ('beard', face.whiskers(head))
    for name, g in locks:
        file.array(name, 'path', settle(g['short']).reshape(-1, 3))
        if who == 'milo':
            file.array(name, 'grown', settle(g['long']).reshape(-1, 3))
        elif 'rooted' in g:                                  # (Curtis's goatee neither grows nor is cut, but goes with the jaw: the same numbers twice)
            file.meshes[name].append(dict(file.meshes[name][-1], name='grown'))
        for key_ in ('facing', 'normal'):
            file.array(name, key_, g[key_], 'd')
        file.array(name, 'width', np.stack([g['width'], g['wide']], 1) * (1 - SHRINK))
        file.array(name, 'shade', g['shade'] / 2, 'b')
        if 'rooted' in g:
            root = g['short'][:, 0]
            file.array(name, 'jaw', settle(root + portrait.Under(face, root)(moved)) - settle(root))
        file.array(name, 'tile', g['tile'], 'i')
    file.save(os.path.join(PUBLIC, who + '.bin'))
    return len(skin['P']), len(index)


def frontmost(p, f, x, y):
    """How far forward the skin lies at these places, seen from in front."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons([tuple(a) for a in p], [tuple(int(i) for i in t) for t in f])
    hits = [tree.ray_cast(Vector((a, b, 5.)), Vector((0, 0, -1)))[0] for a, b in zip(x, y)]
    return np.array([-9. if h is None else h.z for h in hits])


def webp(source, name, quality, *more):
    os.makedirs(PUBLIC, exist_ok=True)
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(quality), *more, source, '-o', os.path.join(PUBLIC, name)], check=True)


def pictures(out, who):
    for name, quality in (('colour', 84), ('normal', 82), ('orm', 72)):
        webp(os.path.join(out, f'{who}-{name}.png'), f'{who}-{name}.webp', quality, *(['-sharp_yuv'] if name == 'colour' else []))
