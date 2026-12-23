"""Workshop shapes for the service droid: pressed sheet, castings, turned parts, hose, bolts.

Everything is written in the joint's own space of the browser model:
x across the hinge, y up the link, z to the front, in metres.
Each shape is a closed shell: (points, faces). `Joint` collects them with a finish.
"""
import math
import bmesh
import numpy as np
from mathutils import Matrix, Vector

FINISH = ('paint', 'cast', 'steel', 'rubber', 'red', 'yellow', 'brass', 'weld', 'black')
A = lambda *v: np.array(v, float)
lerp = lambda a, b, t: a + (b - a) * t


def ease(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def curve(*knots):
    """Smooth function through (x, value) knots, flat outside them."""
    xs, ys = zip(*knots)

    def f(x):
        if x <= xs[0]:
            return ys[0]
        for a, b, p, q in zip(xs, xs[1:], ys, ys[1:]):
            if x <= b:
                return lerp(p, q, ease(a, b, x))
        return ys[-1]
    return f


class Joint:
    def __init__(self, name):
        self.name, self.bits = name, []

    def add(self, shape, finish, share=None):
        points, faces = shape
        self.bits.append((np.asarray(points, float), faces, FINISH.index(finish), share))
        return self


def _shell(bm):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.index_update()
    out = np.array([v.co[:] for v in bm.verts]), [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    return out


def move(shape, at=(0, 0, 0), turn=None, scale=None):
    p = np.asarray(shape[0], float)
    if scale is not None:
        p = p * np.asarray(scale, float)
    if turn is not None:
        p = p @ np.array(Matrix.Identity(3) if turn is None else turn).T
    return p + np.asarray(at, float), shape[1]


def euler(x=0, y=0, z=0):
    return Matrix.Rotation(math.radians(z), 3, 'Z') @ Matrix.Rotation(math.radians(y), 3, 'Y') @ Matrix.Rotation(math.radians(x), 3, 'X')


def frame(direction):
    """Rotation that carries +y onto a direction."""
    d = Vector(direction).normalized()
    return Vector((0, 1, 0)).rotation_difference(d).to_matrix()


# --------------------------------------------------------------------- castings
def block(size, r=.006, seg=1, top=(1, 1), bottom=(1, 1), lean=(0, 0)):
    """A cast block with rounded edges; either end can taper, the top can lean."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = top if v.co.y > 0 else bottom
        v.co = Vector((v.co.x * size[0] * k[0] + (lean[0] if v.co.y > 0 else 0), v.co.y * size[1],
                       v.co.z * size[2] * k[1] + (lean[1] if v.co.y > 0 else 0)))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(r, min(size) * .49), segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    return _shell(bm)


def rounded(points, radii, arc=3):
    """Corner-rounded outline of a convex polygon, arc+1 points a corner."""
    n, out = len(points), []
    radii = [radii] * n if np.isscalar(radii) else radii
    for i in range(n):
        p, a, b = (A(*points[j % n]) for j in (i, i - 1, i + 1))
        u, w = (a - p) / np.linalg.norm(a - p), (b - p) / np.linalg.norm(b - p)
        half = math.acos(max(-1, min(1, float(u @ w)))) / 2
        reach = min(np.linalg.norm(a - p), np.linalg.norm(b - p)) * .49
        r = max(1e-5, min(radii[i], reach * math.tan(half)))
        c = p + (u + w) / np.linalg.norm(u + w) * (r / math.sin(half))
        s, e = p + u * (r / math.tan(half)) - c, p + w * (r / math.tan(half)) - c
        sweep = math.atan2(s[0] * e[1] - s[1] * e[0], float(s @ e))
        for k in range(arc + 1):
            t = sweep * k / arc
            out.append(c + A(s[0] * math.cos(t) - s[1] * math.sin(t), s[0] * math.sin(t) + s[1] * math.cos(t)))
    return out


def plate(outline, depth, r=.0025, holes=(), seg=1):
    """Flame-cut plate: a flat outline in x/y, `depth` thick around z=0, its edges broken."""
    bm = bmesh.new()
    loops = []
    for line in (outline, *holes):
        verts = [bm.verts.new((p[0], p[1], depth / 2)) for p in line]
        loops.append([bm.edges.new((verts[i], verts[(i + 1) % len(verts)])) for i in range(len(verts))])
    if holes:
        bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=[e for loop in loops for e in loop])
    else:
        bm.faces.new([v for v in bm.verts])
    faces = list(bm.faces)
    extruded = bmesh.ops.extrude_face_region(bm, geom=faces, use_keep_orig=True)
    for v in extruded['geom']:
        if isinstance(v, bmesh.types.BMVert):
            v.co.z -= depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if r:
        rim = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6 and e.calc_face_angle(0) > .8]
        bmesh.ops.bevel(bm, geom=rim, offset=r, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
    return _shell(bm)


def circle(r, n=20, at=(0, 0), start=0):
    return [(at[0] + r * math.cos(start + i * math.tau / n), at[1] + r * math.sin(start + i * math.tau / n)) for i in range(n)]


# ----------------------------------------------------------------- turned parts
def turned(profile, axis='x', at=(0, 0, 0), seg=18):
    """Lathe work: (distance along the axis, radius) pairs from end to end."""
    pts, faces, rows = [], [], []
    profile = list(profile)
    if profile[0][1] > 1e-6:
        profile.insert(0, (profile[0][0], 0))
    if profile[-1][1] > 1e-6:
        profile.append((profile[-1][0], 0))
    for h, r in profile:
        if r < 1e-6:
            rows.append([len(pts)] * seg)
            pts.append((h, 0, 0))
        else:
            rows.append(list(range(len(pts), len(pts) + seg)))
            pts += [(h, r * math.cos(i * math.tau / seg), r * math.sin(i * math.tau / seg)) for i in range(seg)]
    for a, b in zip(rows, rows[1:]):
        for i in range(seg):
            f = [a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]]
            f = [v for k, v in enumerate(f) if v != f[k - 1]]
            if len(f) > 2:
                faces.append(tuple(f))
    p = np.array(pts, float)
    if axis == 'y':
        p = p[:, [2, 0, 1]]
    if axis == 'z':
        p = p[:, [1, 2, 0]]
    bm = bmesh.new()
    vs = [bm.verts.new(q) for q in p]
    for f in faces:
        bm.faces.new([vs[i] for i in f])
    q, f = _shell(bm)
    return q + np.asarray(at, float), f


def drum(a, b, r, chamfer=.0025):
    """Profile of a plain cylinder with broken edges."""
    return [(a, r - chamfer), (a + chamfer, r), (b - chamfer, r), (b, r - chamfer)]


def torus(R, r, axis='x', at=(0, 0, 0), seg=20, ring=6):
    pts = [((R + r * math.cos(j * math.tau / ring)), r * math.sin(j * math.tau / ring)) for j in range(ring)]
    p, f = [], []
    for i in range(seg):
        a = i * math.tau / seg
        p += [(h, q * math.cos(a), q * math.sin(a)) for q, h in pts]
    for i in range(seg):
        for j in range(ring):
            k, m = (i + 1) % seg, (j + 1) % ring
            f.append((i * ring + j, k * ring + j, k * ring + m, i * ring + m))
    p = np.array(p, float)
    p = p[:, [2, 0, 1]] if axis == 'y' else p[:, [1, 2, 0]] if axis == 'z' else p
    return p + np.asarray(at, float), f


# ------------------------------------------------------------------------- hose
def smooth(points, n=6):
    P = [A(*p) for p in points]
    P = [2 * P[0] - P[1], *P, 2 * P[-1] - P[-2]]
    out = []
    for a, b, c, d in zip(P, P[1:], P[2:], P[3:]):
        for i in range(n):
            t = i / n
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [P[-2]]


def tube(points, r, sides=7, n=4, straight=False):
    path = [A(*p) for p in points] if straight else smooth(points, n)
    tang = [path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)] for i in range(len(path))]
    tang = [t / np.linalg.norm(t) for t in tang]
    side = np.cross(tang[0], A(0, 0, 1) if abs(tang[0][2]) < .9 else A(1, 0, 0))
    p, f = [], []
    for i, (c, t) in enumerate(zip(path, tang)):
        side = side - t * (side @ t)
        side /= np.linalg.norm(side)
        up = np.cross(t, side)
        k = r(i / (len(path) - 1)) if callable(r) else r
        p += [c + k * (math.cos(j * math.tau / sides) * side + math.sin(j * math.tau / sides) * up) for j in range(sides)]
    for i in range(len(path) - 1):
        for j in range(sides):
            m = (j + 1) % sides
            f.append((i * sides + j, i * sides + m, (i + 1) * sides + m, (i + 1) * sides + j))
    f.append(tuple(range(sides))[::-1])
    f.append(tuple(range((len(path) - 1) * sides, len(path) * sides)))
    return np.array(p), f


def rod(a, b, r, sides=12, chamfer=.002):
    a, b = A(*a), A(*b)
    length = float(np.linalg.norm(b - a))
    return move(turned(drum(0, length, r, min(chamfer, r * .4)), 'y', seg=sides), a, frame(b - a))


# ------------------------------------------------------------------- fasteners
def bolt(r=.005, head=.0035):
    """Hexagon head on a washer, seated at the origin and pointing up y; open underneath."""
    if r < .0043:
        n, at = 6, [(-.0012, 1.05), (head * .7, 1.0), (head, .74)]
        p = [(r * k * math.cos(i * math.tau / n), y, r * k * math.sin(i * math.tau / n)) for y, k in at for i in range(n)]
        return np.array(p), [(a + i, a + 6 + i, a + 6 + (i + 1) % 6, a + (i + 1) % 6) for a in (0, 6) for i in range(6)] + [tuple(range(12, 18))[::-1]]
    rows, out, faces = [(-.0012, 1.55, 9), (.0012, 1.42, 9), (.0012, 1.0, 6), (head * .74 + .001, 1.0, 6), (head + .001, .78, 6)], [], []
    for y, k, n in rows:
        out.append([(r * k * math.cos(i * math.tau / n), y, r * k * math.sin(i * math.tau / n)) for i in range(n)])
    start = np.r_[0, np.cumsum([len(q) for q in out])]
    ring = lambda k: list(range(start[k], start[k + 1]))
    for a, b in ((0, 1), (2, 3), (3, 4)):
        A_, B_, n = ring(a), ring(b), len(out[a])
        faces += [(A_[i], B_[i], B_[(i + 1) % n], A_[(i + 1) % n]) for i in range(n)]
    faces += [tuple(ring(1)[::-1]), tuple(ring(4)[::-1])]
    return np.array([p for q in out for p in q]), faces


# --------------------------------------------------------------- pressed sheet
def inset(points, d):
    """Move every edge of a convex, counter-clockwise polygon inwards."""
    n, lines, out = len(points), [], []
    for i in range(n):
        a, b = A(*points[i]), A(*points[(i + 1) % n])
        t = (b - a) / np.linalg.norm(b - a)
        lines.append((a + A(-t[1], t[0]) * d, t))
    for i in range(n):
        (p, u), (q, w) = lines[i - 1], lines[i]
        k = ((q[0] - p[0]) * w[1] - (q[1] - p[1]) * w[0]) / (u[0] * w[1] - u[1] * w[0])
        out.append(tuple(p + u * k))
    return out


def corners_of(path, tolerance):
    """Indices that keep a polyline (rows, any number of columns) within tolerance."""
    keep, todo = {0, len(path) - 1}, [(0, len(path) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        line = path[b] - path[a]
        k = np.clip((path[a:b + 1] - path[a]) @ line / max(line @ line, 1e-12), 0, 1)
        gap = path[a:b + 1] - path[a] - k[:, None] * line
        d = np.sqrt((gap.reshape(len(gap), -1, 3) ** 2).sum(2).max(1))
        m = int(d.argmax())
        if d[m] > tolerance and 0 < m < b - a:
            keep.add(a + m)
            todo += [(a, a + m), (a + m, b)]
    return sorted(keep)


class Sheet:
    """Pressed steel: an outline in (s, t) folded onto a surface `place(s, t, height)`.

    A flat bolting flange runs round the edge, the middle is raised by the press.
    The flat pattern is cut only where the surface bends, so the faces stay flat.
    """

    def __init__(self, place, outline, radii=.014, thick=.004, raise_=.004, flange=.011, ramp=.006, tolerance=.0005):
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1]))
        self.outline = outline if area > 0 else outline[::-1]
        self.radii = [radii] * len(outline) if np.isscalar(radii) else (list(radii) if area > 0 else list(radii)[::-1])
        self.place, self.thick, self.height, self.flange, self.ramp, self.tolerance = place, thick, raise_, flange, ramp, tolerance

    def ring(self, d):
        return rounded(inset(self.outline, d) if d else self.outline, [max(r - d, .0015) for r in self.radii], 3)

    def raised(self, s, t):
        """Height of the pressed face at a point (for whatever is mounted on it)."""
        d = min((lambda a, b, e: ((s - a[0]) * -e[1] + (t - a[1]) * e[0]) / math.hypot(*e))(a, b, (b[0] - a[0], b[1] - a[1]))
                for a, b in zip(self.outline, self.outline[1:] + self.outline[:1]))
        return self.height * ease(self.flange, self.flange + self.ramp, d)

    def folds(self):
        """Where the surface bends: lines of constant s, and of constant t."""
        (s0, t0), (s1, t1) = np.min(self.outline, 0), np.max(self.outline, 0)
        S, T = np.linspace(s0, s1, 260), np.linspace(t0, t1, 260)
        few = lambda a, b: np.linspace(a, b, 6)[1:-1]
        across = np.stack([np.concatenate([self.place(s, t, 0) for t in few(t0, t1)]) for s in S])
        down = np.stack([np.concatenate([self.place(s, t, 0) for s in few(s0, s1)]) for t in T])
        return [S[i] for i in corners_of(across, self.tolerance)[1:-1]], [T[i] for i in corners_of(down, self.tolerance)[1:-1]]

    def build(self):
        r, th, H, f, w = min(.0014, self.thick * .35), self.thick, self.height, self.flange, self.ramp
        rows = [(self.ring(d), h) for d, h in ([(f + w, H), (f, 0)] if H else []) + [(r, 0)]]
        rows += [(self.ring(0), -r), (self.ring(r), -th)]
        bm, n = bmesh.new(), len(rows[0][0])
        # Heights ride along as z while the flat pattern is cut. The back lies aside so
        # that front and back never share a vertex before folding.
        v = [[bm.verts.new((s, t, h)) for s, t in ring] for ring, h in rows]
        bm.faces.new(v[0])
        bm.faces.new(v[-1][::-1])
        for a, b in zip(v, v[1:]):
            for j in range(n):
                bm.faces.new((a[j], b[j], b[(j + 1) % n], a[(j + 1) % n]))
        for axis, lines in enumerate(self.folds()):
            for x in lines:
                co, no = Vector((0, 0, 0)), Vector((0, 0, 0))
                co[axis], no[axis] = x, 1
                bmesh.ops.bisect_plane(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces), dist=2e-5, plane_co=co, plane_no=no)
        for q in bm.verts:
            q.co = self.place(*q.co)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        gaps = [e for e in bm.edges if len(e.link_faces) != 2]
        assert not gaps, ('open sheet', len(gaps), [tuple(round(c, 4) for c in e.verts[0].co) for e in gaps[:6]])
        return _shell(bm)

    def spot(self, s, t, extra=0.):
        """Seat on the outer face: position and outward normal."""
        h = self.raised(s, t) + extra
        p, e = A(*self.place(s, t, h)), 1e-4
        u, v = A(*self.place(s + e, t, h)) - p, A(*self.place(s, t + e, h)) - p
        n = np.cross(u, v)
        assert np.linalg.norm(n) > 1e-14, ('no normal', s, t, p, u, v)
        n /= np.linalg.norm(n)
        out = A(*self.place(s, t, h + e)) - p
        return p, n if n @ out > 0 else -n

    def on(self, shape, s, t, extra=0., spin=0.):
        p, n = self.spot(s, t, extra)
        return move(shape, p, np.array(frame(n)) @ np.array(Matrix.Rotation(math.radians(spin), 3, 'Y')))

    def bead(self, a, b, width=.010, height=.0035, n=8):
        """A stiffening swage pressed between two points of the sheet."""
        a, b = A(*a), A(*b)
        d = b - a
        length = np.linalg.norm(d)
        d /= length
        q = A(-d[1], d[0])
        ring = [(b, math.pi / 2 - math.pi * k / 3) for k in range(4)] + [(a, -math.pi / 2 - math.pi * k / 3) for k in range(4)]
        rows = []
        for scale, h in ((1.0, -.0012), (.72, height * .72), (.36, height)):
            row = []
            for i, (c, ang) in enumerate(ring):
                row.append(c + (width / 2 * scale) * (math.cos(ang) * d + math.sin(ang) * q))
                if i in (3, 7):
                    e = ring[(i + 1) % 8]
                    nxt = e[0] + (width / 2 * scale) * (math.cos(e[1]) * d + math.sin(e[1]) * q)
                    row += [lerp(row[-1], nxt, k / n) for k in range(1, n)]
            rows.append((row, h))
        p, faces, m = [], [], len(rows[0][0])
        for row, h in rows:
            p += [self.place(s, t, self.raised(s, t) + h) for s, t in row]
        for i in range(len(rows) - 1):
            faces += [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for j in range(m)]
        # Close the crown across its long middle, strip by strip.
        top = [(len(rows) - 1) * m + j for j in range(m)]
        order = top[2:] + top[:2]
        i, j = 0, m - 1
        while j - i > 1:
            faces.append((order[i], order[i + 1], order[j - 1], order[j]) if j - i > 2 else (order[i], order[i + 1], order[j]))
            i, j = i + 1, j - 1
        bm = bmesh.new()
        vs = [bm.verts.new(x) for x in p]
        for f in faces:
            if len(set(f)) > 2:
                bm.faces.new([vs[k] for k in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        # The bead is open underneath; make sure it faces away from the sheet.
        _, normal = self.spot(*((a + b) / 2))
        if sum((f.normal.dot(Vector(normal)) for f in bm.faces)) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.verts.index_update()
        out = np.array([v.co[:] for v in bm.verts]), [tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        return out


def folded(c, q, a, b, corner=.84, sharp=15):
    """Distance to an eight-sided, brake-formed section in the direction (c, q).

    a and b are its half widths; `corner` sets how much the diagonal faces cut off,
    `sharp` how tight the bends are.
    """
    d = corner * math.hypot(a, b) / math.sqrt(2) * 1.18
    k = math.sqrt(.5)
    faces = (c / a, -c / a, q / b, -q / b, (c + q) * k / d, (c - q) * k / d, (q - c) * k / d, (-c - q) * k / d)
    return sum(max(0, f) ** sharp for f in faces) ** (-1 / sharp)


def limb(y0, az, a, b, corner=.84, at=(0, 0), radius=None):
    """Surface round a limb: s runs across (towards the front), t down the link.

    Flat faces joined by bends, like plate off a press brake; a and b are the
    half widths across and front to back, as functions of t.
    """
    a, b = (f if callable(f) else (lambda t, k=f: k) for f in (a, b))
    mean = radius or (a(.1) + b(.1)) / 2
    az = math.radians(az)

    def place(s, t, h):
        ang = az + s / mean
        c, q = math.cos(ang), math.sin(ang)
        r = folded(c, q, a(t), b(t), corner)
        return at[0] + (r + h) * c, y0 - t, at[1] + (r + h) * q
    place.mean = mean
    return place


def bends(*knots, r=.006):
    """Straight runs between (x, value) knots with a small radius at each knot."""
    def f(x):
        def line(x):
            if x <= knots[0][0]:
                return knots[0][1]
            for (a, p), (b, q) in zip(knots, knots[1:]):
                if x <= b:
                    return lerp(p, q, (x - a) / (b - a))
            return knots[-1][1]
        return (line(x - r) + 2 * line(x - r / 2) + 2 * line(x) + 2 * line(x + r / 2) + line(x + r)) / 8
    return f


def hinge_cover(centre, radius, x0, curl=None, start=0.):
    """Surface round a hinge along x: s is measured across from x0, t round the hinge.

    `start` is the angle of t=0 from the front (+z) upwards, and t runs down over the front.
    Beyond `curl` = (distance, bend radius) the sheet turns down over the hub's face.
    """
    def place(s, t, h):
        ang = math.radians(start) - t / radius
        x, r = s, radius * folded(math.cos(ang), math.sin(ang), 1, 1, .87, 13) + h
        if curl and s > curl[0]:
            k = min((s - curl[0]) / curl[1], math.pi / 2)
            rest = max(0, s - curl[0] - curl[1] * math.pi / 2)
            x = curl[0] + (curl[1] + h) * math.sin(k)
            r = r - h - curl[1] + (curl[1] + h) * math.cos(k) - rest
        return centre[0] + x0 + x, centre[1] + r * math.sin(ang), centre[2] + r * math.cos(ang)
    return place


def flat(at, right, down, bulge=(0, 0)):
    """A nearly flat face; it can crown by `bulge` over the half sizes given."""
    at, right, down = A(*at), A(*right), A(*down)
    normal = np.cross(down, right)

    def place(s, t, h):
        crown = -(s * s * bulge[0] + t * t * bulge[1])
        return tuple(at + right * s + down * t + normal * (h + crown))
    return place


def box(w, h, x=0, y=0):
    """Rectangle outline centred at (x, y)."""
    return [(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)]
