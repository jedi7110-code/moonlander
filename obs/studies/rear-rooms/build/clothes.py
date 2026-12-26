"""The garments on their hangers, finished: collars, plackets, pockets, ribs and seams laid on the cloth drape.py has hung."""
import os
from common import *


class Hung:
    """One simulated garment. at(x, y, h): the place on its front (or back) that was at x, y when it lay flat, h over the cloth."""

    def __init__(self, work, name):
        d = np.load(os.path.join(work, f'hung-{name}.npz'))
        self.p, self.t, self.n, self.flat = d['points'], d['tris'], int(d['fronts']), d['flat']
        c = np.cross(self.p[self.t[:, 1]] - self.p[self.t[:, 0]], self.p[self.t[:, 2]] - self.p[self.t[:, 0]])
        n = np.zeros_like(self.p)
        for k in range(3):
            np.add.at(n, self.t[:, k], c)
        self.normal = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

    def at(self, x, y, h=0., front=True):
        t = self.t[:self.n] if front else self.t[self.n:]
        a, b, c = (self.flat[t[:, k]] for k in range(3))
        det = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
        det = np.where(abs(det) < 1e-12, 1e-12, det)
        u = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / det
        v = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / det
        w = 1 - u - v
        i = int(np.minimum(np.minimum(u, v), w).argmax())
        k = np.clip([u[i], v[i], w[i]], 0, 1)
        k = k / k.sum()
        n = k @ self.normal[t[i]]
        return k @ self.p[t[i]] + n / np.linalg.norm(n) * h

    def seat(self, x, y, h=0.):
        """Frame on the cloth: x to the reader's right, z off it."""
        o = self.at(x, y, h)
        return frame(o, self.at(x + .006, y, h) - o, self.at(x, y, h + .01) - o)

    def cloth(self, b, m, finishes):
        """finishes: [(finish, which triangles by their middle when flat)], the first that fits."""
        mid = self.flat[self.t].mean(1)
        done = np.zeros(len(self.t), bool)
        for finish, where in finishes:
            pick = ~done & where(mid[:, 0], mid[:, 1])
            done |= pick
            t = self.t[pick]
            if not len(t):
                continue
            used, back = np.unique(t, return_inverse=True)
            faces = back.reshape(-1, 3)
            uv = self.flat[used] * 384 + [600, 520]
            b.add((self.p[used], [tuple(int(i) for i in f) for f in faces], [uv[f] for f in faces]), finish, m)

    def neck(self):
        """Closed line round the neck opening: down the front, up the back."""
        def edge(front):
            t = self.t[:self.n] if front else self.t[self.n:]
            seen = {}
            for q in t:
                for i, j in ((q[0], q[1]), (q[1], q[2]), (q[2], q[0])):
                    seen[min(i, j), max(i, j)] = seen.get((min(i, j), max(i, j)), 0) + 1
            pts = sorted({i for k, c in seen.items() if c == 1 for i in k}, key=lambda i: self.flat[i][0])
            return [i for i in pts if abs(self.flat[i][0]) <= .0915 and self.flat[i][1] > -.115]
        f, k = edge(True), edge(False)
        return self.p[f], self.p[k][::-1]


def hanger(b, m, finish='wood', wire=False, bare=False):
    """Shaped shoulders, a turned neck, the hook over the rail (its top 115 mm over the shoulders)."""
    # (under the cloth there is none: the smoothed shoulders are thinner than the bar the cloth was hung on)
    line = lambda x: -.013 - .050 * (abs(x) / .200) ** 1.9
    rows = []
    for x in np.linspace(-1, 1, 19) * (.200 if bare else .086):
        r = .0045 if wire else .0066 * (1 - .35 * (abs(x) / .200) ** 6)
        rows.append([(x, line(x) + r * 1.05 * math.sin(a), r * 1.15 * math.cos(a)) for a in np.linspace(0, math.tau, 9, endpoint=False)])
    b.add(loft(rows), finish, m)
    b.add(lathe([(-.018, 0), (-.018, .008), (.004, .009), (.010, .005), (.014, .0030), (.014, 0)], 12, 'paint'), finish, m @ turn('z', 90))
    hook = [(0, .010, 0), (0, .070, 0), (0, .092, -.012), (0, .112, .004), (0, .110, .024), (0, .092, .030)]
    b.add(tube(hook, .0021, 7, radius=.012, steps=4), 'chrome', m)


def crew_neck(b, g, m, finish, high=.020):
    """A knitted band standing round the neck."""
    f, k = g.neck()
    loop = np.concatenate([f, k])
    keep = [loop[0]]
    for p in loop[1:]:
        if np.linalg.norm(p - keep[-1]) > .004:
            keep.append(p)
    loop = np.array(keep)
    c = loop.mean(0) + [0, .03, 0]
    rows = []
    n = len(loop)
    for i in range(n + 1):
        p, q, r = loop[i % n], loop[(i + 1) % n], loop[i - 1]
        way = q - r
        way = way / np.linalg.norm(way)
        inn = c - p
        inn = inn - way * (inn @ way)
        inn = inn / np.linalg.norm(inn)
        out = np.cross(way, inn)
        rows.append([p + inn * a * high + out * e * .0034 for a, e in ((-.45, .9), (.1, 1.2), (.6, 1.1), (1., .3), (1., -.3), (.6, -1.1), (.1, -1.2), (-.45, -.9))])
    b.add(loft(rows, closed=False), finish, m)


def clear(g, p, gap):
    """p, moved out of the cloth until it lies `gap` over it, and which way is out."""
    for _ in range(3):
        d = np.linalg.norm(g.p - p, axis=1)
        near = np.argsort(d)[:7]
        w = 1 / (d[near] + .002)
        w = w / w.sum()
        n = w @ g.normal[near]
        n = n / np.linalg.norm(n)
        h = (p - w @ g.p[near]) @ n
        if h > gap or d[near[0]] > .040:
            break
        p = p + n * (gap - h)
    return p, n


def collar(b, g, m, finish, seam):
    """Shirt collar: a stand round the neck, a fall turned down over it, its two points in front."""
    f, k = g.neck()
    mid = len(f) // 2
    ring = np.concatenate([f[mid:], k, f[:mid + 1]])         # from the middle of the front round the back and home
    keep = [ring[0]]
    for p in ring[1:]:
        if np.linalg.norm(p - keep[-1]) > .008:
            keep.append(p)
    ring = np.array(keep)
    n, c = len(ring), ring.mean(0)
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(ring, axis=0), axis=1))]
    run = run / run[-1]
    stand, fall = [], []
    for i, p in enumerate(ring):
        away = p - c
        away[1] = 0
        away = away / max(np.linalg.norm(away), 1e-6)
        end = min(run[i], 1 - run[i])                        # 0 at the front edge
        rise = .030 * min(1, .35 + end * 5)
        top = p + A(0, rise, 0) - away * .004
        stand.append([p - away * .0052, p - away * .0030, top - away * .0020, top - away * .0044])
        long = .046 + .030 * math.exp(-(end / .055) ** 2)    # the points
        lean = .020 + .016 * math.exp(-(end / .10) ** 2)
        crest = top + A(0, .004, 0) + away * .004
        hem = crest + away * lean - A(0, long, 0)
        if end < .10:
            side_ = 1 if run[i] < .5 else -1
            hem = hem + A(side_ * .016 * (1 - end / .10), 0, .012 * (1 - end / .10))
        leaf = [crest + (hem - crest) * t + away * .006 * 4 * t * (1 - t) for t in (.25, .5, .75, 1)]
        leaf = [clear(g, q, .0050) for q in leaf]
        fall.append([top - away * .001, crest, *[q + n_ * .0014 for q, n_ in leaf], *[q - n_ * .0010 for q, n_ in leaf[::-1]]])
    b.add(loft(stand), finish, m)
    b.add(loft(fall), finish, m)
    b.add(rope([q[5] + (q[4] - q[5]) * .22 + A(0, 0, .0006) for q in fall], .0009, 5), 'threadpale', m)


def button(b, g, m, x, y, h=.0030, r=.0055):
    q = m @ g.seat(x, y, h)
    b.add(lathe([(-.0008, 0), (-.0008, r), (.0010, r), (.0016, r * .84), (.0010, r * .60), (.0010, 0)], 14, 'paint'), 'button', q @ UP)


def patch(g, m, x, y, w, h, high=.0016, nx=14, ny=8):
    """A printed or sewn-on piece that lies on the cloth: points, faces, and its picture's own coordinates (0 to 1)."""
    P, uv, F = [], [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            q = g.at(x + (i / nx - .5) * w, y + (j / ny - .5) * h, high)
            P.append((m @ np.r_[q, 1])[:3])
            uv.append((i / nx * 2048, j / ny * 1280))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            F.append((a, a + 1, a + nx + 2, a + nx + 1))
    uv = np.array(uv)
    return np.array(P), F, [uv[list(f)] for f in F]


def tee(b, prints, g, m):
    g.cloth(b, m, [('whitecloth', lambda x, y: np.ones(len(x), bool))])
    crew_neck(b, g, m, 'whitecloth', .017)
    for y in (-.700, -.694):
        for front in (True, False):
            b.add(rope([g.at(x, y, .0007, front) for x in np.linspace(-.255, .255, 32)], .0007, 4), 'threadpale', m)
    hanger(b, m, 'steel', wire=True)


def sweat(b, prints, g, m):
    # (the seams of the ribs are edges of the cloth: see `ribbed` in drape.py)
    cuff = lambda x, y: ((-.07588) * (y + .45006) + .06975 * (abs(x) - .56376) > 0) & (abs(x) > .40)
    rib = lambda x, y: (y < -.632) & (abs(x) < .30) & (y > -.72) & ~(abs(x) > .2875) | cuff(x, y)
    g.cloth(b, m, [('navyrib', rib), ('navycloth', lambda x, y: np.ones(len(x), bool))])
    crew_neck(b, g, m, 'navyrib', .023)
    for front in (True, False):
        b.add(rope([g.at(x, -.632, .0012, front) for x in np.linspace(-.280, .280, 34)], .0013, 5), 'navyrib', m)
    prints['printSweat'].add(patch(g, m, 0, -.258, .270, .270 * 1195 / 1366), 'paper')
    hanger(b, m, 'wood')


def work(b, prints, g, m):
    g.cloth(b, m, [('browncloth', lambda x, y: np.ones(len(x), bool))])
    place = lambda s, t, h: g.at(s, t, h)
    lay = lambda q, top, finish, **more: panel(At(b, m), place, q, top, -.0004, finish, corner=.003, edge=.0009, cell=.017, rim=0, **more)
    lay(between(-.0175, .0175, -.752, -.088), .0020, 'browncloth')                     # placket
    for x in (-.0145, .0145):
        b.add(rope([g.at(x, y, .0026) for y in np.linspace(-.745, -.092, 44)], .0008, 4), 'threadpale', m)
    for y in (-.118, -.208, -.298, -.388, -.478, -.568, -.658):
        button(b, g, m, 0, y)
    for s in (-1, 1):
        x = s * .112
        pocket = [(x - .058, -.205), (x - .058, -.322), (x - .040, -.342), (x + .040, -.342), (x + .058, -.322), (x + .058, -.205)][::-1]
        lay(pocket, .0032, 'browncloth')
        inset_ = [(x - .054, -.212), (x - .054, -.320), (x - .038, -.338), (x + .038, -.338), (x + .054, -.320), (x + .054, -.212)]
        b.add(rope([g.at(*p, .0037) for p in spaced(inset_, .012)[:-9]], .0008, 4), 'threadpale', m)
        flap = [(x - .061, -.198), (x + .061, -.198), (x + .061, -.232), (x + .040, -.252), (x - .040, -.252), (x - .061, -.232)][::-1]
        lay(flap, .0058, 'browncloth', tint=.94)
        b.add(rope([g.at(*p, .0063) for p in spaced([(x - .057, -.202), (x - .057, -.230), (x - .038, -.248), (x + .038, -.248), (x + .057, -.230), (x + .057, -.202)], .012)[:-9]], .0008, 4), 'threadpale', m)
        button(b, g, m, x, -.235, .0072)
        # Yoke seam over the chest, hem of the sleeve.
        b.add(rope([g.at(s * t, -.085 - .10 * (t - .078), .0012) for t in np.linspace(.085, .225, 14)], .0010, 4), 'brownseam', m)
    w, h = .104, .104 * 648 / 1574
    prints['patchLeft'].add(patch(g, m, .112, -.165, w, h, .0020), 'paper')
    prints['patchRight'].add(patch(g, m, -.112, -.165, .086, .086 * 544 / 1097, .0020), 'paper')
    collar(b, g, m, 'browncloth', 'brownseam')
    hanger(b, m, 'wood')


def jeans(b, m):
    """Folded once lengthways and hung over the bar of a hanger; m: the middle of the bar, 60 mm under the hook's rail."""
    hanger(b, m @ move(0, .060, 0), 'steel', wire=True, bare=True)
    b.add(tube([(-.196, -.004, 0), (-.150, -.052, 0), (.150, -.052, 0), (.196, -.004, 0)], .0042, 7, radius=.02), 'steel', m)
    for layer, (fall, rise) in enumerate(((.012, 0), (.022, .008))):
        rows = []
        for s in np.linspace(-1, 1, 13):
            wide = .112
            line = []
            for u in np.linspace(0, 1, 30):
                run = (u - .47) * 1.02
                if abs(run) < .03:
                    a = (run / .03) * math.pi / 2
                    y, z = -.050 + fall * math.cos(a) + rise * .2, fall * math.sin(a)
                else:
                    y = -.050 - (abs(run) - .03)
                    z = math.copysign(fall + .010 * math.sin(abs(run) * 5) + .004 * math.sin(s * 4 + run * 9), run)
                taper = 1 - .16 * max(0, -run)
                line.append((s * wide * taper + .003 * math.sin(u * 14 + layer), y, z + .003 * math.sin(s * 6 + u * 5)))
            rows.append(line)
        grid = np.array(rows)
        cloth_ = lambda i, j: grid[int(round(i * 12)), int(round(j * 29))]
        shop.cloth(b, lambda u, v: (m @ np.r_[cloth_(u, v), 1])[:3], 12, 29, 'denimcloth', .0045)
        for s in (.05, .95):
            b.add(rope([(m @ np.r_[cloth_(round(s * 12) / 12, j / 29) + A(0, .0, .0030 if j > 14 else -.0030), 1])[:3] for j in range(1, 29)], .0010, 4), 'threadpale')
    b.add(box(.060, .036, .0020, .0006), 'leather', m @ move(.045, -.500, .036) @ turn('z', 3))


def rail(b, prints, work_dir, m):
    """Everything on the closet's rail; m: the middle of the rail. Each hangs turned towards the door."""
    yaw = turn('y', -40)
    b.add(drum(.860, .0125, .002, 16, start=-.430), 'chrome', m)
    for s in (-1, 1):
        b.add(lathe([(0, .030), (.006, .030), (.012, .019), (.030, .017), (.030, .0125)], 16), 'steel', m @ move(s * .430, 0, 0) @ (turn('y', 180) if s > 0 else np.eye(4)))
    hung = [('work', work, -.205, -34), ('sweat', sweat, .005, -40), ('tee', tee, .185, -46)]
    for name, make, x, a in hung:
        make(b, prints, Hung(work_dir, name), m @ move(x, -.1005, 0) @ turn('y', a))
    jeans(b, m @ move(.335, -.1605, .02) @ turn('y', -62))
