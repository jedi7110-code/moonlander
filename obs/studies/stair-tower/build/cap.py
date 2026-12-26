"""A baseball cap of six sewn panels: the one on the sofa's arm and the two on the stairs (src/obs/lounge-cap.js).

y up, the bill towards +z; the hem is an oval of .102 by .108 at y = .010, the button at .110. It is sewn from pale cloth:
the page dyes it. `wear` is how much the sun and the wash have taken out, along the seams and the edges first.
"""
import math
import numpy as np
from kit import A, FINISH, NAMES, box, frame, lathe, move, plate, rect, torus, tube, turn, unit
from shop import FINE, UP, Body, rope

FINISH.update(capcloth=(0xc6c6c6, 0, .95, 0, 0), capthread=(0xffffff, 0, .92, 0, 0), capband=(0x6e6a62, 0, .96, 0, 0))
NAMES[:] = list(FINISH)
HEM, HIGH, PX = .010, .100, 384.
ARCH = (.40, .47)                                        # half-width (radians) and height of the opening at the back
SEAMS = [k * math.pi / 3 for k in range(6)]
wrapped = lambda a: (a + math.pi) % math.tau - math.pi


def crown(a, v, out=0., soft=1.):
    """A point of the crown: a round the head (0 = over the bill), v from the hem to the button."""
    r = max(math.cos(v * math.pi / 2), 0.) ** (.55 - .07 * math.cos(a))
    swell = math.sin(math.pi * v) ** .6 if 0 < v < 1 else 0.
    near = min(abs(wrapped(a - s)) for s in SEAMS) * r * .105   # metres to the next seam
    dent = .0026 * (1 - math.exp(-near / .007)) * swell - .0011 * swell                     # panels stand up between the seams
    dent += .00055 * math.exp(-near / .006) * math.sin(v * 70 + a * 3) * swell              # and pucker along them
    # Washed and sat upon: one long fold over the left front, a flat behind, a hollow on the right.
    dent -= soft * .0062 * math.exp(-((wrapped(a - .95) - .55 * (v - .5)) / .23) ** 2 - ((v - .56) / .24) ** 2)
    dent -= soft * .0048 * math.exp(-(wrapped(a + 1.75) / .34) ** 2 - ((v - .50) / .22) ** 2)
    dent -= soft * .0036 * math.exp(-(wrapped(a - 2.45) / .30) ** 2 - ((v - .64) / .2) ** 2)
    p = A(.102 * math.sin(a) * r, HEM + HIGH * v - .003 * soft * math.sin(a) * math.sin(v * math.pi), .108 * math.cos(a) * r - .005 * v)
    n = unit(A(math.sin(a) * (1 - v * .7), .25 + 1.3 * v * v, math.cos(a) * (1 - v * .7)))
    return p + n * (dent + out)


def bill(x, v, out=0.):
    """x from -1 to 1 along the hem, v from the crown to the edge."""
    c = math.sqrt(max(0., 1 - x * x))
    a = math.asin(max(-1., min(1., x)))
    root = A(.102 * math.sin(a), HEM, .108 * math.cos(a))
    bend, shoulder = v * (.55 + .45 * v), math.sqrt(max(0., 1 - x ** 4))
    tip = .167 * c * (1 + .42 * x * x)
    warp = .0022 * math.sin(x * 2.4 + .6) * v
    return A(root[0] * (1 - .11 * v * c), root[1] - .014 * v * shoulder - .128 * x ** 4 * c * bend + warp * c + out, root[2] + v * (tip - root[2]))


arch = lambda a: ARCH[1] * math.sqrt(max(0., 1 - (abs(wrapped(a - math.pi)) / ARCH[0]) ** 2))      # how high the opening reaches there


def sheet(b, m, at, us, vs, finish, worn, flip=False, shift=(0, 262)):
    """A cloth surface over a grid; its weave follows the length along it."""
    P = np.array([[at(u, v) for v in vs] for u in us])
    along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[:, len(vs) // 4], axis=0), axis=1))] * PX
    up = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P[len(us) // 3], axis=0), axis=1))] * PX
    n, F, U, W = len(vs), [], [], []
    for i in range(len(us) - 1):
        for j in range(n - 1):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            q = [c for k, c in enumerate(q) if np.linalg.norm(P[c] - P[q[k - 1]]) > 1e-7]
            if len(q) < 3:
                continue
            q = q[::-1] if flip else q
            F.append(tuple(i_ * n + j_ for i_, j_ in q))
            U.append(np.array([(shift[0] + along[i_], shift[1] + up[j_]) for i_, j_ in q]))
            W.append(np.array([worn(us[i_], vs[j_]) for i_, j_ in q]))
    b.add((P.reshape(-1, 3), F, U), finish, m, wear=W)


def sewn(b, m, at, long, every=.0036, r=.00042, finish='capthread'):
    """Single stitches along a line: at(t) gives a point and the way off the cloth."""
    fine = np.linspace(0, 1, 160)
    pts = np.array([at(k)[0] for k in fine])
    run = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    P, F = [], []
    for k in range(int(run[-1] / every)):
        s0, s1 = (np.interp((k + e) * every, run, fine) for e in (.16, .84))
        (p, n), (q, _) = at(s0), at(s1)
        side = unit(np.cross(q - p, n)) * r
        i = len(P)
        P += [p - side, p + side, p + n * r * 1.5 + (q - p) * .2, q - side, q + side, q + n * r * 1.5 - (q - p) * .2]
        F += [(i, i + 2, i + 5, i + 3), (i + 1, i + 4, i + 5, i + 2), (i, i + 1, i + 2), (i + 3, i + 5, i + 4)]
    b.add((np.array(P), F, None), finish, m)


def cap(b, metal, m):
    """Cloth into `b`, the buckle into `metal`."""
    # Points gather at the seams and at the opening's sides.
    a0 = math.pi - ARCH[0]
    us = sorted({round(float(a), 5) for s in SEAMS for a in (*(wrapped(s) + d for d in (-.035, 0, .035)), *(wrapped(s) + k * math.pi / 3 / 9 for k in range(1, 9)))})
    us = sorted({round(wrapped(a), 5) for a in us} | {round(s * (a0 + d), 5) for s in (-1, 1) for d in (0, .02, .06)})
    us = [u for i, u in enumerate(us) if i == 0 or u - us[i - 1] > .008]
    us = np.array([*us, us[0] + math.tau])
    vs = np.r_[np.linspace(0, .86, 17), .915, .955, .983, 1.]
    lift = lambda a, v: arch(a) + (1 - arch(a)) * v
    faded = lambda a, v: float(np.clip(.55 * math.exp(-min(abs(wrapped(a - s)) for s in SEAMS) * .10 / .0022) + .6 * math.exp(-v * 100 / 2.2) + .30 * v ** 2 + .1, 0, 1))
    sheet(b, m, lambda a, v: crown(a, lift(a, v)), us, vs, 'capcloth', faded)
    sheet(b, m, lambda a, v: crown(a, lift(a, v * .985), -.0042), us[::2] if len(us) % 2 else np.r_[us[::2], us[-1]], vs[::2], 'capcloth', lambda a, v: 0., True)
    # The hem turned over a cord, round the head and up over the opening.
    hem = [crown(a, lift(a, 0) + .006, -.0008) for a in us]
    b.add(rope(hem, .0013, 6), 'capcloth', m, wear=.5)
    # The band inside.
    sheet(b, m, lambda a, v: crown(a, .02 + .27 * v, -.0036 - .0006 * math.sin(a * 23) * v), np.linspace(-a0 + .02, a0 - .02, 41), np.linspace(0, 1, 4), 'capband', lambda a, v: 0., True)
    for s in SEAMS:
        low = arch(s) + .012 if arch(s) else .012
        off = lambda t, d: (lambda v: (crown(s + d / (.105 * max(math.cos(v * math.pi / 2) ** .55, .10)), v, .0001), unit(A(math.sin(s) * (1 - v * .7), .2 + v, math.cos(s) * (1 - v * .7)))))(low + t * (.955 - low))
        for d in (-.0032, .0032):
            sewn(b, m, lambda t, d=d: off(t, d), 1)
    around = lambda a, v, h: (crown(a, v, h), A(math.sin(a), .2, math.cos(a)))
    sewn(b, m, lambda t: around(-a0 + .03 + t * 2 * (a0 - .03), .085, .0001), 1)
    sewn(b, m, lambda t: (lambda a: around(a, min(arch(a) + .055, .9), .0001))(a0 + t * 2 * ARCH[0]), 1)
    for k in range(6):                                   # one worked eyelet a panel
        a, v = (k + .5) * math.pi / 3, .665
        if abs(wrapped(a - math.pi)) < .2:
            continue
        p, q, r_ = crown(a, v), crown(a + .02, v), crown(a, v + .02)
        n = unit(np.cross(q - p, r_ - p))
        c = frame(p + n * .0002, q - p, n if n @ A(math.sin(a), .5, math.cos(a)) > 0 else -n)
        b.add(torus(.0036, .0011, 14, 5, 'paint'), 'capthread', c @ UP)
        b.add((np.array([(.0030 * math.cos(g), .0030 * math.sin(g), .0004) for g in np.linspace(0, math.tau, 10, endpoint=False)]), [tuple(range(10))], None), 'capband', c, tint=.25)
    b.add(lathe([(-.0010, 0), (-.0010, .0078), (.0006, .0082), (.0024, .0068), (.0034, .0035), (.0036, 0)], 16, 'paint'), 'capcloth', m @ move(0, HEM + HIGH, -.005) @ turn('z', 90), wear=.6)
    # The bill: a stiff board between two cloths, rows of stitching, a bound edge.
    xs = np.sin(np.linspace(-math.pi / 2, math.pi / 2, 41))
    rows = np.linspace(0, 1, 9)
    ribs = lambda v: .00016 * math.sin(v * math.pi * 7) ** 2 * min(1, 8 * v)
    sheet(b, m, lambda x, v: bill(x, v, ribs(v) * math.sqrt(max(0, 1 - x * x))), xs, np.linspace(0, 1, 22), 'capcloth', lambda x, v: float(np.clip(.15 + .7 * math.exp((v - 1) / .035) + .12 * v, 0, 1)), True)
    sheet(b, m, lambda x, v: bill(x, v, -.0034 * min(1., 6 * math.sqrt(max(0, 1 - x * x)))), xs, rows, 'capcloth', lambda x, v: .1)
    b.add(rope([bill(x, 1.0, -.0015 * min(1., 6 * math.sqrt(max(0, 1 - x * x)))) for x in xs[1:-1]], .0021, 7), 'capcloth', m, wear=.85)
    for v in np.arange(1, 7) / 7:
        lim = .985 - .03 * v
        sewn(b, m, lambda t, v=v: (bill((2 * t - 1) * lim, v, .0001), A(0, 1, .1)), 1)
    # Strap and buckle across the back.
    band = lambda a, v: crown(a, 0) * A(1, 0, 1) * (1 + .010 * math.cos((a - math.pi) * 3)) + A(0, HEM + .001 + .0175 * v, 0) + A(math.sin(a), 0, math.cos(a)) * .0006
    span = np.linspace(math.pi - .50, math.pi + .50, 21)
    sheet(b, m, band, span, np.linspace(0, 1, 4), 'capcloth', lambda a, v: .35 + .4 * abs(2 * v - 1) ** 4)
    sheet(b, m, lambda a, v: band(a, v) - A(math.sin(a), 0, math.cos(a)) * .0018, span, np.linspace(0, 1, 3), 'capcloth', lambda a, v: 0., True)
    for v in (.12, .88):
        sewn(b, m, lambda t, v=v: (band(math.pi - .48 + .96 * t, v) + A(0, 0, -.0001), A(0, 0, -1.)), 1)
    c = band(math.pi + .07, .5)
    metal.add(plate(rect(.0200, .0235, .003), .0016, .0005, [rect(.0130, .0165, .002)], closed=True), 'steel', m @ frame(c + A(0, 0, .0003), (-1, 0, 0), (0, 0, -1)))
    metal.add(tube([(0, -.0085, .0014), (0, .0085, .0014)], .0011, 6, 'metal'), 'steel', m @ frame(c + A(0, 0, .0003), (-1, 0, 0), (0, 0, -1)))


def logo(m):
    """Where the embroidery lies: points, faces, and its picture's own coordinates."""
    P, U, F, nx, ny = [], [], [], 20, 10
    for j in range(ny + 1):
        for i in range(nx + 1):
            v = .30 + .40 * j / ny
            r = math.cos(v * math.pi / 2) ** .48
            P.append((m @ np.r_[crown(math.asin((i / nx - .5) * .076 / (.102 * r)), v, .0012), 1])[:3])
            U.append((i / nx * 2048, j / ny * 1280))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            F.append((a, a + 1, a + nx + 2, a + nx + 1))
    U = np.array(U)
    return np.array(P), F, [U[list(f)] for f in F]


def bodies():
    cloth, metal, print_ = Body('capCloth', FINE, 71), Body('capMetal', FINE, 72), Body('capLogo', FINE, 73)
    I = np.eye(4)
    cap(cloth, metal, I)
    print_.add(logo(I), 'capthread')
    return [cloth, metal, print_]
