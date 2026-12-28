"""The crew's baseball cap, cut and sewn: six gores with a pressed front, a curved bill, a strap and its buckle.

  Blender -b --factory-startup --python studies/cap/build.py -- WORK

Shape: the gores are sewn on a head-sized oval, then let go: the cloth is a little longer than the shape it hangs on and
settles under its own weight, the pressed front less than the soft back. Stitches, seams, eyelets and the rows on the bill
are a drawing in relief (cap-normal.webp), measured in millimetres on the flat pieces, so that a stitch is a stitch
everywhere. cap-marks.webp holds the shade in the folds, how far the dye has gone, and the thread. The page dyes it.
y up, the bill towards +z.
"""
import json
import math
import os
import struct
import subprocess
import sys
import numpy as np
import bpy
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../crew-figures'))
from export import File
from sculpting import smoothstep, lerp, unit

WORK = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(HERE, '../../public/assets/obs/cap')
rng = np.random.default_rng(11)
tau = 2 * math.pi
# Cut for Milo's head, measured where the hem goes round it: 62 cm of skin, and 5 mm at the least for short hair, the band
# and the cloth. Half axes of the hem, how much wider it is behind than in front, the crown over it, the hem's height.
WIDE, DEEP, EGG, HIGH, HEM = 0.0906, 0.1162, 0.068, .105, .010
COLS, ROWS, FINE = 14, 20, 3                             # squares of one gore; the cloth is let fall on a grid this much finer
ARCH_W, ARCH_H = .43, .050                                # the opening behind: half its width in radians, its height in metres
SHEET, PX = (2048, 1024), .34                             # the sheet, and millimetres to a pixel
SW, SH = SHEET[0] * PX, SHEET[1] * PX
wrap = lambda a: (np.asarray(a) + math.pi) % tau - math.pi


# ---------------------------------------------------------------------------- the head it is cut for
# How it is worn: its place from the joint of the head, in metres, and how far the bill is tipped up. (cap.js: CAP_WORN)
WORN, TIP, ROOM = (0.0018, .111, -0.0061), .065, .0075        # ROOM: from the skin to the cloth, at the least


def skull():
    """The skin of Milo's head as the page has it, seen from the cap on it: the part over the hem."""
    b = open(os.path.join(HERE, '../../public/assets/obs/crew/milo.bin'), 'rb').read()
    n = struct.unpack('<I', b[4:8])[0]
    a = next(q for q in json.loads(b[8:8 + n])['meshes']['head'] if q['name'] == 'position')
    p = np.frombuffer(b, dict(u16='<u2', i16='<i2', f32='<f4')[a['type']], a['count'] * 3, 8 + n + a['at']).reshape(-1, 3)
    p = (p * np.array(a.get('step', 1.)) + np.array(a.get('low', 0.))) * .055 - WORN     # (crew-head.js: HEAD_SCALE)
    c, s = math.cos(TIP), math.sin(TIP)
    p = np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * s, p[:, 1] * s + p[:, 2] * c], -1)
    return p[p[:, 1] > HEM - .012]


def shaped(g):
    """Worn, a cap takes the shape of the head: cloth that fell nearer to the skin than ROOM is pushed out again."""
    middle = np.array([0, HEM, 0])
    skin = skull() - middle
    far = np.linalg.norm(skin, axis=1)
    skin = skin / far[:, None]
    q = g.reshape(-1, 3) - middle
    r = np.linalg.norm(q, axis=1)
    way = q / r[:, None]
    need = np.empty(len(q))
    for i in range(0, len(q), 1024):
        w = np.exp((way[i:i + 1024] @ skin.T - 1) / .0009)      # skin within about two degrees
        need[i:i + 1024] = (w @ far) / np.maximum(w.sum(1), 1e-9) * (w.sum(1) > 1e-6)
    short = (need + ROOM - r).reshape(g.shape[:2])
    push = .002 * np.log1p(np.exp(np.clip(short / .002, -40, 40)))
    for _ in range(3):
        push[:, 1:-1] = .5 * push[:, 1:-1] + .125 * (np.roll(push, 1, 0) + np.roll(push, -1, 0))[:, 1:-1] + .125 * (push[:, 2:] + push[:, :-2])
    print('>> the head pushed out %.0f%% of the cloth, by %.1f mm at most' % (100 * (short > 0).mean(), 1000 * push.max()))
    return g + (way * push.reshape(-1, 1)).reshape(g.shape)


# ---------------------------------------------------------------------------- the crown as it is sewn
def oval(a, off=0.):
    """The hem seen from above: x, z."""
    a = np.asarray(a, float)
    return np.stack([(WIDE + off) * np.sin(a) * (1 - EGG * np.cos(a)), (DEEP + off) * np.cos(a)], -1)


# How the crown leaves the hem and closes over the head: in front, at the sides, behind. The front lies back from the hem on,
# along the line the user drew on its picture (within 2 mm for the lower two thirds; the top is higher, to be worn deep); a smaller LEAN or SLOPE stands it up like a bucket.
LEAN, RISE, SLOPE = (.66, .565, .66), (1.04, .975, 1.02), (.04, 0, 0)


def hem_y(a):
    return HEM + .0035 * np.cos(a)


def _meridian(a, n=400):
    f = np.linspace(0, math.pi / 2, n)
    c = math.cos(a)
    lean, rise, slope = (lerp(k[1], k[0], smoothstep(0, 1, c)) if c > 0 else lerp(k[1], k[2], -c) for k in (LEAN, RISE, SLOPE))
    r = np.maximum(np.cos(f), 0) ** lean * (1 - slope * np.sin(2 * f))
    y = hem_y(a) + (HEM + HIGH - hem_y(a)) * np.sin(f) ** rise
    gore = 1 + .011 * np.sin(f * 2) * np.cos(3 * a) * -1    # fuller between the seams
    x, z = oval(a)
    p = np.stack([x * r * gore, y, z * r * gore - .004 * np.sin(f)], 1)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return p, run


def crown(a, s):
    """a round the head (0 over the bill), s along the cloth from the hem (0) to the button (1)."""
    p, run = _meridian(a)
    return np.stack([np.interp(np.asarray(s) * run[-1], run, p[:, k]) for k in range(3)], -1)


def length(a):
    return _meridian(a)[1][-1]


def arch(a):
    """How far up the cloth the opening reaches."""
    return ARCH_H / length(a) * math.sqrt(max(0., 1 - (abs(float(wrap(a - math.pi))) / ARCH_W) ** 2))


def let_fall(n, m):
    """The crown on a grid of n round and m up, after the cloth has settled. The first row is the hem and the opening."""
    ang = np.arange(n) / n * tau
    P = np.array([crown(a, lerp(arch(a), 1, np.linspace(0, 1, m + 1))) for a in ang])
    v = P[:, :-1].reshape(-1, 3)
    top = len(v)
    v = np.vstack([v, P[:, -1].mean(0)])
    f = [(i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + j + 1, i * m + j + 1) for i in range(n) for j in range(m - 1)]
    f += [(i * m + m - 1, ((i + 1) % n) * m + m - 1, top) for i in range(n)]
    s = np.tile(np.arange(m) / m, n)
    a = np.repeat(ang, m)
    # Worn and sat upon: a soft fold over the left front, a flat behind, a hollow on the right.
    out = unit(v[:-1] - [0, .03, 0])
    dent = .0075 * np.exp(-((wrap(a - .95) - .5 * (s - .5)) / .26) ** 2 - ((s - .62) / .22) ** 2)
    dent += .0085 * np.exp(-(wrap(a + 1.9) / .38) ** 2 - ((s - .55) / .20) ** 2) + .0080 * np.exp(-(wrap(a - 2.5) / .34) ** 2 - ((s - .66) / .2) ** 2)
    v[:-1] -= out * dent[:, None]
    v[:-1] += rng.normal(0, .0004, (top, 3))
    me = bpy.data.meshes.new('crown')
    me.from_pydata(v.tolist(), [], f)
    ob = bpy.data.objects.new('crown', me)
    bpy.context.collection.objects.link(ob)
    front = np.clip(np.cos(a), 0, 1) ** .5 * (np.abs(wrap(a)) < 1.06)      # the two gores with buckram behind them
    seam = np.exp(-(np.abs(wrap(a * 6 / 1)) / 6 * .1 / .005) ** 2)         # four layers of cloth along a seam hold it up
    hold = np.clip(.17 + .40 * front * (1 - .30 * s) + .14 * seam, 0, 1)
    hold[s < .5 / m] = 1
    hold = np.r_[hold, .8]
    group = ob.vertex_groups.new(name='hold')
    for i, w in enumerate(hold):
        group.add([i], float(w), 'REPLACE')
    scene = bpy.context.scene
    scene.gravity = (0, -9.81, 0)
    c = ob.modifiers.new('cloth', 'CLOTH')
    q = c.settings
    q.quality, q.mass, q.air_damping = 9, .32, 2.
    q.tension_stiffness = q.compression_stiffness = 40
    q.shear_stiffness, q.bending_stiffness = 20, 2.2
    q.tension_damping = q.compression_damping = 12
    q.vertex_group_mass, q.pin_stiffness, q.shrink_min = 'hold', .80, -.024
    c.collision_settings.use_self_collision = False
    c.point_cache.frame_end = 70
    for frame in range(1, 71):
        scene.frame_set(frame)
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    q = np.array([x.co[:] for x in e.vertices])
    print('>> settled: moved %.1f mm on the average, %.1f at most' % tuple(1000 * k(np.linalg.norm(q - v, axis=1)) for k in (np.mean, np.max)))
    g = np.empty((n, m + 1, 3))
    g[:, :-1], g[:, -1] = q[:-1].reshape(n, m, 3), q[-1]
    for _ in range(2):
        g[:, 1:-1] = .5 * g[:, 1:-1] + .125 * (np.roll(g, 1, 0) + np.roll(g, -1, 0))[:, 1:-1] + .125 * (g[:, 2:] + g[:, :-2])
    return shaped(g)


# ---------------------------------------------------------------------------- the flat pieces on the sheet, in millimetres
GORE_H = max(length(a) for a in np.linspace(0, tau, 24)) * 1000
GORE_W = [1000 * sum(np.linalg.norm(crown(k * tau / 6 + (i + 1) * tau / 6 / 60, 0) - crown(k * tau / 6 + i * tau / 6 / 60, 0)) for i in range(60)) for k in range(6)]
GORE_X = np.cumsum([3] + [w + 5 for w in GORE_W])[:6]
BILL_Y, BILL_X, BILL_W, BILL_H = GORE_H + 8, (4, 200), 188, 80
PLAIN = (400, BILL_Y + 2)                                 # an empty length of cloth: the strap, the hem's roll, the edge of the bill
assert GORE_X[-1] + GORE_W[-1] < SW and BILL_Y + BILL_H < SH, (GORE_X, GORE_W, GORE_H, SW, SH)
uv = lambda x, y: np.stack([np.asarray(x) / SW, np.asarray(y) / SH], -1)


def half(k, s):
    """Half the width of a gore at s, in millimetres."""
    c = (k + .5) * tau / 6
    d = np.linspace(-.5, .5, 25) * tau / 6
    s = np.atleast_1d(s)
    p = np.array([crown(c + x, s) for x in d])
    return np.linalg.norm(np.diff(p, axis=0), axis=2).sum(0) * 500


# ---------------------------------------------------------------------------- the bill
REACH, SPAN = .0765, 1.34                                  # beyond the hem in the middle; how far round the hem it is sewn


def plan(x, t):
    """Seen from above: x from -1 to 1 along the hem, t from the crown to the edge."""
    x, t = np.asarray(x, float), np.asarray(t, float)
    a = x * SPAN
    root, end = oval(a), oval(SPAN)
    c = np.maximum(np.cos(x * math.pi / 2), 0)
    edge = np.stack([(end[0] + .004 * c) * np.sin(x * math.pi / 2) , end[1] + (DEEP + REACH - end[1]) * c ** .74], -1)
    return root + (edge - root) * t[..., None], a


def bill(x, t, down=0.):
    x, t = np.broadcast_arrays(np.asarray(x, float), np.asarray(t, float))
    p, a = plan(x, t)
    c = np.maximum(np.cos(x * math.pi / 2), 0)        # (the wings run out into the crown)
    roll = t * (.62 + .38 * t) * c
    p = p * lerp(.972, 1., smoothstep(0, .10, t))[..., None]     # its root goes up inside the crown
    X = p[..., 0]
    y = hem_y(a) + .0016 * (1 - smoothstep(0, .12, t)) - .0012 - roll * (X ** 2 / .128 + .0085) + .0014 * np.sin(x * 2.3 + .5) * t * c     # (pressed curved, and since bent a little by hand)
    return np.stack([X * (1 - .07 * roll * (X / WIDE) ** 2), y - down * c, p[..., 1] - .004 * roll], -1)


def bill_uv(x, t, under=0):
    p, _ = plan(x, t)
    root, _ = plan(x, np.zeros_like(np.asarray(t, float)))
    return uv(BILL_X[under] + BILL_W / 2 + p[..., 0] * 1000, BILL_Y + 2 + (p[..., 1] - root[..., 1]) * 1000)


# ---------------------------------------------------------------------------- shapes
class Mesh:
    def __init__(self):
        self.p, self.n, self.uv, self.part, self.tone, self.f, self.count = [], [], [], [], [], [], 0

    def add(self, p, n, w, part, tone, f):
        k = len(p)
        self.p.append(p), self.n.append(n), self.uv.append(w), self.part.append(np.full(k, part)), self.tone.append(np.broadcast_to(tone, k).astype(float)), self.f.append(np.asarray(f) + self.count)
        self.count += k

    def sheet(self, P, W, part, tone=1., flip=False, N=None):
        a, b = P.shape[:2]
        i = np.arange(a * b).reshape(a, b)
        q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
        f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        f = f[:, ::-1] if flip else f
        flat = P.reshape(-1, 3)
        if N is None:
            N = np.zeros_like(flat)
            c = np.cross(flat[f[:, 1]] - flat[f[:, 0]], flat[f[:, 2]] - flat[f[:, 0]])
            for k in range(3):
                np.add.at(N, f[:, k], c)
            N = unit(N + 1e-12)
        keep = np.linalg.norm(np.cross(flat[f[:, 1]] - flat[f[:, 0]], flat[f[:, 2]] - flat[f[:, 0]]), axis=1) > 1e-10
        self.add(flat, N.reshape(-1, 3), W.reshape(-1, 2), part, np.broadcast_to(tone, (a, b)).reshape(-1), f[keep])


CLOTH, BAND, ROLL = 0, 1, 2
def tube(path, r, side, sides=5):
    """A round edge along a path; `side`: which way is off the cloth."""
    t = unit(np.gradient(path, axis=0))
    s = unit(side - t * (side * t).sum(1, keepdims=True))
    b = np.cross(t, s)
    g = np.linspace(0, tau, sides + 1)
    N = s[:, None] * np.cos(g)[None, :, None] + b[:, None] * np.sin(g)[None, :, None]
    return path[:, None] + N * r, N


def shapes():
    n, m = 6 * COLS * FINE, ROWS * FINE
    fine = let_fall(n, m)
    du, dv = np.roll(fine, -1, 0) - np.roll(fine, 1, 0), np.gradient(fine, axis=1)
    N = np.cross(du, dv)
    N[:, -1] = [0, 1, 0]
    N = unit(N)
    if N[0, m // 2, 2] < 0:
        N = -N
    # How deep a place lies among its neighbours: folds are darker.
    wide = fine.copy()
    for _ in range(14):
        wide[:, 1:-1] = .5 * wide[:, 1:-1] + .125 * (np.roll(wide, 1, 0) + np.roll(wide, -1, 0))[:, 1:-1] + .125 * (wide[:, 2:] + wide[:, :-2])
    deep = ((wide - fine) * N).sum(-1) * 1000
    tone = np.clip(1 - .16 * np.maximum(deep, 0) + .05 * np.maximum(-deep, 0), .55, 1.08)
    body = Mesh()
    t = np.linspace(0, 1, ROWS + 1)
    for k in range(6):
        i = (np.arange(COLS + 1) + k * COLS) * FINE
        ang = i / n * tau
        P, NN, T = (g[i % n][:, ::FINE] for g in (fine, N, tone))
        W = np.empty((COLS + 1, ROWS + 1, 2))
        for j, a in enumerate(ang):
            s = lerp(arch(a), 1, t)
            W[j] = uv(GORE_X[k] + GORE_W[k] / 2 + (j / COLS * 2 - 1) * half(k, s), 3 + s * GORE_H)
        body.sheet(P, W, CLOTH, T, False, NN)
    # The hem turned over, round the head and up over the opening.
    ring = np.arange(0, n + 1, FINE) % n
    path = fine[ring, 0]
    R, RN = tube(path, .0013, N[ring, 0], 5)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))] * 1000
    body.sheet(R, uv(PLAIN[0] + (run % 180)[:, None] + np.zeros(6), PLAIN[1] + np.linspace(0, 6, 6)[None] + np.zeros((len(ring), 1))), ROLL, 1., True, RN)
    # The band inside, point for point behind the cloth as that fell, so that neither comes through the other.
    c = np.array([i for i in np.arange(-n // 2 + n % 2, n // 2 + 1) if i % FINE == 0 and abs(i / n * tau) < math.pi - ARCH_W - .02])
    rows = np.arange(5) * FINE
    lay = np.stack([fine[c % n, j] - N[c % n, j] * d for j, d in zip(rows, (.0012, .0024, .0026, .0026, .0026))], 1)
    body.sheet(lay, uv(PLAIN[0] + 95 + (c / n * tau)[:, None] * 28 + np.zeros(5), PLAIN[1] + 10 + np.linspace(0, 32, 5)[None] + np.zeros((len(c), 1))), BAND, [.95, .85, .75, .65, .55], True)
    # The bill: cloth over a board, cloth under it, a bound edge.
    x = np.sin(np.linspace(-math.pi / 2, math.pi / 2, 45))
    r = np.linspace(0, 1, 10)
    X, T = np.meshgrid(x, r, indexing='ij')
    body.sheet(bill(X, T), bill_uv(X, T), CLOTH, lerp(.80, 1., smoothstep(0, .12, T)), True)
    r = np.linspace(0, 1, 6)
    X, T = np.meshgrid(x, r, indexing='ij')
    body.sheet(bill(X, T, .0034), bill_uv(X, T, 1), CLOTH, lerp(.55, .85, smoothstep(0, .5, T)), False)
    xs = np.sin(np.linspace(-math.pi / 2 * .985, math.pi / 2 * .985, 49))
    e = (bill(xs, 1.) + bill(xs, 1., .0034)) / 2
    out = e - (bill(xs, .9) + bill(xs, .9, .0034)) / 2
    E_, EN = tube(e, .0024, unit(out + [0, 1e-6, 0]), 6)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e, axis=0), axis=1))] * 1000
    body.sheet(E_, uv(PLAIN[0] + (run % 190)[:, None] + np.zeros(7), PLAIN[1] + np.linspace(0, 8, 7)[None] + np.zeros((49, 1))), ROLL, 1., True, EN)
    # The button.
    g, h = np.linspace(0, tau, 17), np.array([(.0080, -.0018), (.0086, .0004), (.0078, .0026), (.0048, .0042), (0, .0048)])
    top = fine[:, -1].mean(0)
    body.sheet(np.array([[top + [q * math.sin(w), y, q * math.cos(w)] for q, y in h] for w in g]), uv(PLAIN[0] + 200 + 9 + np.outer(np.sin(g), h[:, 0]) * 1000, PLAIN[1] + 12 + np.outer(np.cos(g), h[:, 0]) * 1000), ROLL, [.7, .95, 1.05, 1.08, 1.08], False)
    # The strap across the back, its loose end, the buckle.
    def strap(a, y, off):
        q = oval(a, off)
        return np.stack([q[..., 0] * (1 + .006 * np.cos((a - math.pi) * 3)), HEM - .0035 + .0015 + y, q[..., 1]], -1)
    a, y = np.meshgrid(np.linspace(math.pi - .56, math.pi + .56, 23), np.array([0, .008, .0165]), indexing='ij')
    W = uv(PLAIN[0] + 6 + (a - a.min()) * 98, PLAIN[1] + 46 + y * 1000)
    body.sheet(strap(a, y, .0012 + .0006 * np.sin(a * 9)), W, CLOTH, 1., False)
    a, y = np.meshgrid(np.linspace(math.pi - .40, math.pi + .02, 10), np.array([0, .008, .0165]), indexing='ij')
    lift = .0030 + .0040 * smoothstep(math.pi - .22, math.pi - .40, a)
    body.sheet(strap(a, y, lift), uv(PLAIN[0] + 6 + (a - a.min()) * 98, PLAIN[1] + 46 + y * 1000), CLOTH, 1.02, False)
    metal = Mesh()
    c, ty = strap(np.array(math.pi + .05), np.array(.00825), .0042), np.array([0, 1., 0])
    tx = unit(strap(np.array(math.pi + .1), np.array(.00825), .0042) - c)
    tz = np.cross(tx, ty)
    tz = tz if tz[2] < 0 else -tz
    w, hgt, rad = .0085, .0122, .0028
    corner = [(w - rad, hgt - rad, 0), (-w + rad, hgt - rad, 90), (-w + rad, -hgt + rad, 180), (w - rad, -hgt + rad, 270)]
    loop = np.array([(cx + rad * math.cos(math.radians(d + q)), cy + rad * math.sin(math.radians(d + q))) for cx, cy, d in corner for q in (0, 30, 60, 90)])
    loop = np.vstack([loop, loop[:1]])
    frame = c + loop[:, :1] * tx + loop[:, 1:] * ty
    B, BN = tube(np.vstack([frame[-2:-1], frame, frame[1:2]]), .00115, np.tile(tz, (len(frame) + 2, 1)), 8)
    metal.sheet(B[1:-1], np.zeros((len(frame), 9, 2)), 0, 1., True, BN[1:-1])
    pin = np.array([c - ty * hgt * .98 + tz * .0012, c + tz * .0016, c + ty * hgt * .98 + tz * .0012])
    B, BN = tube(pin, .0009, np.tile(tz, (3, 1)), 6)
    metal.sheet(B, np.zeros((3, 7, 2)), 0, 1., True, BN)
    # Where the embroidery lies: across the seam in front, on the cloth as it fell.
    nx, ny, broad, low, tall = 24, 14, .076, .038, .0475
    P, W = np.empty((nx + 1, ny + 1, 3)), np.empty((nx + 1, ny + 1, 2))
    for i in range(nx + 1):
        for j in range(ny + 1):
            s = (low + tall * j / ny) / length(0.)
            ang = math.asin(max(-1, min(1, (i / nx - .5) * broad / (WIDE * max(np.linalg.norm(crown(math.pi / 2, s)[[0, 2]]) / WIDE, .3)))))
            cf, rf = (ang / tau * n) % n, s * m
            i0, j0 = int(cf), int(rf)
            fu, fv = cf - i0, rf - j0
            pick = lambda g: (g[i0 % n, j0] * (1 - fu) + g[(i0 + 1) % n, j0] * fu) * (1 - fv) + (g[i0 % n, j0 + 1] * (1 - fu) + g[(i0 + 1) % n, j0 + 1] * fu) * fv
            P[i, j], W[i, j] = pick(fine) + unit(pick(N)) * .0010, (i / nx, j / ny)
    logo = Mesh()
    logo.sheet(P, W, 0)
    return body, metal, logo


# ---------------------------------------------------------------------------- the sheet
def grain(shape, size, seed, octaves=3):
    """Soft noise, about -1 to 1; size in pixels."""
    r, out, amp = np.random.default_rng(seed), np.zeros(shape), 1.
    for o in range(octaves):
        q = max(2., size / 2 ** o)
        g = r.normal(0, 1, (int(shape[0] / q) + 3, int(shape[1] / q) + 3))
        y, x = np.arange(shape[0]) / q, np.arange(shape[1]) / q
        i, j = y.astype(int), x.astype(int)
        u, v = (y - i)[:, None], (x - j)[None]
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        out += amp * ((g[i][:, j] * (1 - v) + g[i][:, j + 1] * v) * (1 - u) + (g[i + 1][:, j] * (1 - v) + g[i + 1][:, j + 1] * v) * u)
        amp *= .5
    return out / 1.6


def blur(a, r):
    k = np.exp(-.5 * (np.arange(-int(3 * r), int(3 * r) + 1) / r) ** 2)
    k /= k.sum()
    a = np.apply_along_axis(np.convolve, 0, np.pad(a, ((len(k) // 2,) * 2, (0, 0)), 'edge'), k, 'valid')
    return np.apply_along_axis(np.convolve, 1, np.pad(a, ((0, 0), (len(k) // 2,) * 2), 'edge'), k, 'valid')


class Sheet:
    def __init__(self):
        w, h = SHEET
        self.h, self.thread, self.gone, self.shade = np.zeros((h, w)), np.zeros((h, w)), np.full((h, w), .10), np.ones((h, w))
        self.x, self.y = np.meshgrid((np.arange(w) + .5) * PX, (np.arange(h) + .5) * PX)       # y up from the bottom row here

    def stitches(self, off, along, where, every=3.4, long=2.4, r=.42, deep=.16):
        """One row: `off` the distance to it, `along` the run of it, both in millimetres."""
        p = np.abs((along % every) - every / 2)
        q = np.hypot(off, np.maximum(p - long / 2 + r, 0))
        bump = np.sqrt(np.maximum(1 - (q / r) ** 2, 0))
        self.h += where * (-deep * np.exp(-(off / .9) ** 2) - .30 * np.exp(-(off / .45) ** 2 - ((p - every / 2) / .40) ** 2) + .46 * bump)
        self.thread = np.maximum(self.thread, where * smoothstep(1.12, .80, q / r))
        self.gone += where * .10 * np.exp(-(off / 1.6) ** 2)


def draw():
    q = Sheet()
    x, y = q.x, q.y
    q.h += .10 * grain(q.h.shape, 40, 1) + .05 * grain(q.h.shape, 9, 2)
    seen = np.zeros(q.h.shape)
    for k in range(6):
        cx = GORE_X[k] + GORE_W[k] / 2
        s = np.linspace(0, 1, 80)
        hw = np.interp((y - 3) / GORE_H, s, half(k, s))
        inside = (np.abs(x - cx) < GORE_W[k] / 2 + 2.4) & (y < GORE_H + 5)
        d = hw - np.abs(x - cx)                                                   # to the seam
        up = y - 3
        w = inside * (d > -2.4)
        seen = np.maximum(seen, w)
        # The seam, and the allowance folded back under the cloth beside it, stitched down on either side.
        q.h += w * (-1.0 * np.exp(-(d / .75) ** 2) + .42 * smoothstep(6.4, 5.2, d))
        pucker = grain(q.h.shape, 15, 20 + k, 2) * np.exp(-((d - 3) / 4.5) ** 2) * .34 + np.sin(up * tau / 3.4 + 1) * .07 * np.exp(-((d - 3.2) / 1.6) ** 2)
        q.h += w * pucker * smoothstep(0, 12, up)
        side = np.sign(x - cx)
        q.stitches(d - 3.2, up + .9 * side + k * .7, w * (up > 12) * (hw > 6))
        # The hem: turned up, two rows through the band behind it.
        a = (k + .5) * tau / 6 + np.clip((x - cx) / np.maximum(hw, 1), -1, 1) * tau / 12
        lift = np.vectorize(arch)(np.linspace(0, tau, 721))
        edge = np.interp(a, np.linspace(0, tau, 721), lift) * GORE_H               # the opening's edge has them too
        e = up - edge
        q.h += w * (.40 * smoothstep(17, 15.6, e))
        q.stitches(e - 2.6, x + k, w * 1.)
        q.stitches(e - 13.6, x + k * 1.3, w * (edge < 1))
        q.gone += w * (.55 * np.exp(-(np.maximum(e, 0) / 1.5) ** 2) + .34 * np.exp(-((d - 5.7) / .9) ** 2) + .30 * np.exp(-((d - .9) / .7) ** 2) + .20 * np.exp(-((e - 16) / .9) ** 2))
        q.shade *= 1 - w * (.55 * np.exp(-(d / .7) ** 2) + .16 * np.exp(-((d - 7) / 1.2) ** 2) + .12 * np.exp(-((e - 17.6) / 1.2) ** 2))
        # One worked eyelet.
        ey = .60 * GORE_H + 3
        r, t = np.hypot(x - cx, y - ey), np.arctan2(y - ey, x - cx)
        ring = np.exp(-((r - 3.35) / 1.0) ** 4)
        q.h = q.h * (1 - ring) + ring * (.62 + .16 * np.sign(np.sin(t * 30)) * np.abs(np.sin(t * 30)) ** .6)
        q.h -= 1.7 * smoothstep(2.35, 1.7, r)
        q.thread = np.maximum(q.thread, ring)
        q.shade *= 1 - .93 * smoothstep(2.45, 1.95, r)
        q.shade *= 1 - .25 * np.exp(-((r - 4.9) / .7) ** 2)
        q.gone += w * .28 * smoothstep(.55, 1, up / GORE_H)
    # The bill: rows of stitching that follow its edge, and the board showing between them.
    ex = np.sin(np.linspace(-math.pi / 2, math.pi / 2, 400))
    edge, _ = plan(ex, np.ones(400))
    for under in (0, 1):
        i = (np.abs(x - BILL_X[under] - BILL_W / 2) < BILL_W / 2 + 3) & (y > BILL_Y - 2) & (y < BILL_Y + BILL_H + 2)
        px = (x[i] - BILL_X[under] - BILL_W / 2) / 1000
        root = np.interp(px, *oval(np.linspace(-SPAN, SPAN, 200)).T)
        pz = root + (y[i] - BILL_Y - 2) / 1000
        dist, run = np.full(px.shape, 9.), np.zeros(px.shape)
        total = np.r_[0, np.cumsum(np.linalg.norm(np.diff(edge, axis=0), axis=1))]
        for j in range(0, 399):
            a, b = edge[j], edge[j + 1] - edge[j]
            t = np.clip(((px - a[0]) * b[0] + (pz - a[1]) * b[1]) / (b @ b), 0, 1)
            g = np.hypot(px - a[0] - b[0] * t, pz - a[1] - b[1] * t)
            k = g < dist
            dist[k], run[k] = g[k], (total[j] + t * np.hypot(*b))[k]
        d, r = np.zeros(x.shape), np.zeros(x.shape)
        d[i], r[i] = dist * 1000, run * 1000
        w = i * 1.
        seen = np.maximum(seen, w)
        fromroot = (y - BILL_Y - 2)
        for j, off in enumerate((4.2, 13.6, 23., 32.4, 41.8, 51.2, 60.6)):
            q.stitches(d - off, r + j * 1.1, w * (fromroot > 3))
        q.h += w * .20 * np.abs(np.cos((d - 4.2) / 9.4 * math.pi / 1 + math.pi / 2)) * (d > 4.2)
        q.h -= w * .8 * smoothstep(2.2, 0, fromroot)
        if not under:
            q.gone += w * (.75 * np.exp(-(d / 2.0) ** 2) + .16 * smoothstep(40, 0, d) + .12 * np.exp(-((d % 9.4 - 8.9) / 1.5) ** 2))
        q.shade *= 1 - w * .45 * np.exp(-(fromroot / 2.2) ** 2)
    i = (x > PLAIN[0]) & (y > PLAIN[1] + 46) & (y < PLAIN[1] + 64)
    e = np.minimum(y - PLAIN[1] - 46, PLAIN[1] + 62.5 - y)
    q.stitches(e - 2.2, x, i * 1.)
    q.gone += i * .5 * np.exp(-(np.maximum(e, 0) / 1.2) ** 2) + ((x > PLAIN[0]) & (y > PLAIN[1]) & (y < PLAIN[1] + 9)) * .50
    # Sun, sweat and the wash take the dye unevenly.
    cloud = grain(q.h.shape, 110, 5, 3)
    fleck = grain(q.h.shape, 5, 6, 2)
    gone = np.clip(q.gone * (1 + .55 * fleck) + .05 * cloud + .02 * fleck, 0, 1)
    low = blur(q.h, 4)
    shade = np.clip(q.shade * (1 - np.clip((low - q.h) * .42, 0, .5)), 0, 1)
    gu, gv = np.gradient(q.h, PX, axis=1), np.gradient(q.h, PX, axis=0)
    k = 1 / np.sqrt(1 + (.85 * gu) ** 2 + (.85 * gv) ** 2)
    normal = np.stack([-.85 * gu * k, -.85 * gv * k, k], -1) * .5 + .5
    return normal, np.stack([shade, gone, q.thread], -1)


def save(name, a, quality):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1))], -1).astype(np.float32).ravel())     # (the first row is the bottom one)
    path = os.path.join(WORK, name + '.png')
    im.filepath_raw, im.file_format = path, 'PNG'
    im.save()
    subprocess.run(['cwebp', '-quiet', '-m', '6', '-q', str(quality), path, '-o', os.path.join(OUT, name + '.webp')], check=True)
    print('>>', name, os.path.getsize(os.path.join(OUT, name + '.webp')) // 1024, 'KB')


def rest(p):
    """Lying on a table: the edge of its outline from below that carries its weight. How far that leans back, and the lift."""
    q = p[np.argsort(p[:, 2])][:, [2, 1]]
    hull = []
    for v in q:
        while len(hull) > 1 and np.cross(hull[-1] - hull[-2], v - hull[-2]) <= 0:
            hull.pop()
        hull.append(v)
    weight = p[:, 2].mean()
    a, b = next((a, b) for a, b in zip(hull, hull[1:]) if a[0] <= weight < b[0])
    t = -math.atan2(b[1] - a[1], b[0] - a[0])
    y = p[:, 1] * math.cos(t) + p[:, 2] * math.sin(t)
    print('>> lies on z %.3f and %.3f; over the table: the bill %.1f mm, the hem behind %.1f mm' % (a[0], b[0], 1000 * (y[p[:, 2] > .05].min() - y.min()), 1000 * (y[p[:, 2] < -.05].min() - y.min())))
    return dict(lean=t, lift=-float(y.min()))


def main():
    os.makedirs(OUT, exist_ok=True), os.makedirs(WORK, exist_ok=True)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    body, metal, logo = shapes()
    p = np.concatenate(body.p + metal.p)
    file = File(what='cap', rest={k: float(v) for k, v in rest(p).items()})
    for name, m in dict(body=body, metal=metal, logo=logo).items():
        file.array(name, 'position', np.concatenate(m.p))
        file.array(name, 'normal', np.concatenate(m.n), 'd')
        if name != 'metal':
            file.array(name, 'uv', np.concatenate(m.uv))
        if name == 'body':
            file.array(name, 'part', np.concatenate(m.part), 'i')
            file.array(name, 'tone', np.concatenate(m.tone) / 1.1, 'b')
        file.array(name, 'index', np.concatenate(m.f).reshape(-1), 'i')
        print('>>', name, m.count, 'points', sum(len(f) for f in m.f), 'triangles')
    file.save(os.path.join(OUT, 'cap.bin'))
    print('>> box', np.round(p.min(0), 4), np.round(p.max(0), 4), file.info, os.path.getsize(os.path.join(OUT, 'cap.bin')) // 1024, 'KB')
    normal, marks = draw()
    save('cap-normal', normal, 82), save('cap-marks', marks, 64)


main()
