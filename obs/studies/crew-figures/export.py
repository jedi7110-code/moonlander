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

PUBLIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/obs/crew')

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
            n = 90 if half > 0 else 24
            size = .058 if half > 0 else .020
            s = np.clip(np.sort(rng.uniform(.06, .97, n)), 0, 1) * (face.ACROSS - 1)
            i = np.minimum(s.astype(int), face.ACROSS - 2)
            t = (s - i)[:, None]
            jit = rng.normal(0, .16, (n, 3))
            long = size * rng.uniform(.65, 1.1, n) * np.sin(np.clip(s / (face.ACROSS - 1) * 1.15, .15, 1) * np.pi * .86) ** .5
            for pose, out, tilt in ((head.open, A, 30 if half > 0 else -45), (head.closed, B, -34 if half > 0 else -58)):
                m = pose[grid[0]]
                at = m[i] * (1 - t) + m[i + 1] * t
                along = unit(m[i + 1] - m[i])
                r = unit(at - eye.c)
                up = unit(np.cross(r, along)) * np.sign(np.cross(r, along)[:, 1:2])
                a = np.radians(tilt)
                way = unit(r * np.cos(a) + up * np.sin(a) + jit + (at - eye.c) * [1.6, 0, 0])
                bend = unit(way + np.array([0, .55 if half > 0 else -.25, 0]))
                mid = at + way * (long * .55)[:, None]
                tip = mid + bend * (long * .5)[:, None]
                w = along * .0022
                out.append(np.stack([at - w, at + w, mid - w * .6, mid + w * .6, tip], 1))
    a, b = np.concatenate(A), np.concatenate(B)
    n = len(a)
    f = (np.arange(n)[:, None, None] * 5 + np.array([[0, 1, 3], [0, 3, 2], [2, 3, 4]])[None]).reshape(-1, 3)
    return a.reshape(-1, 3), f, b.reshape(-1, 3) - a.reshape(-1, 3)


def run(head, out):
    who = head.who
    os.makedirs(PUBLIC, exist_ok=True)
    eyes = [dict(side=k, centre=[float(v) for v in settle(e.c)], radius=float(e.radius * (1 - SHRINK))) for k, e in head.eyes.items()]
    mouth = settle(head.shape(np.array([[MID, .447, 2.21]])))[0]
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
            wet[grid[1]] = np.maximum(wet[grid[1]], .55 * along)
            wet[grid[2:]] = along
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
        cards('beard', hair.scruff(head, 8000))
    else:
        core, curls = hair.afro(head)
        mesh('core', core['p'], core['f'], normal=(normals(settle(core['p']), core['f']), 'n'), edge=(core['edge'], 'b'))
        cards('hair', curls)
        cards('beard', hair.whiskers(head, who, 2400))
    file.save(os.path.join(PUBLIC, who + '.bin'))
    return len(v), len(index)


def webp(source, name, quality, *more):
    os.makedirs(PUBLIC, exist_ok=True)
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(quality), *more, source, '-o', os.path.join(PUBLIC, name)], check=True)


def pictures(out, who):
    for name, quality in (('colour', 86), ('normal', 84), ('orm', 84)):
        webp(os.path.join(out, f'{who}-{name}.png'), f'{who}-{name}.webp', quality, *(['-sharp_yuv'] if name == 'colour' else []))
