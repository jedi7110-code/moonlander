"""The helmet, to the outline of the reference: a tall smooth egg, its lower edge rising to the back, a peaked brow,
and a high dark window that swells forward between a white shell seen all round it.

Everything is measured from the middle of the dome (metres; y up, z to the front). `SECTION` gives the shell level by
level; the surface is then addressed by azimuth and elevation, so that window, brow and fittings lie on it exactly.
"""
import math
import numpy as np
from kit import A, Sheet, block, bolt, euler, lerp, lifted, loft, move, torus, trim, tube, turned

HEAD = A(0, 1.800, -.042)
# height: half width, front, back
SECTION = np.array([
    (.0100, .1250, .1385, -.1430), (-.0200, .1250, .1410, -.1435), (-.0500, .1238, .1425, -.1405),
    (-.0800, .1215, .1425, -.1350), (-.1100, .1175, .1410, -.1290), (-.1400, .1115, .1375, -.1240), (-.1700, .1035, .1310, -.1200), (-.2000, .0940, .1220, -.1160)])[::-1]
R0 = .140             # the radius by which angles are turned into metres of (s, t)
CHIN, RISE = -.176, .392  # the lower edge: height under the chin, and how it climbs towards the back
edge = lambda z: CHIN + (.134 - z) * RISE

_y = np.linspace(-.200, .1465, 700)


TOP = .1465


def _level(k):
    """One column of SECTION, smoothed; above the ears the levels close into a round crown set a little forward."""
    low = np.interp(_y, SECTION[:, 0], SECTION[:, k])
    pad = np.r_[2 * low[0] - low[60:0:-1], low, np.full(60, low[-1])]
    w = np.hanning(61)
    low = np.convolve(pad, w / w.sum(), 'same')[60:-60]
    up = np.clip(_y / TOP, 0, 1)
    crown = (1 - up ** 2.2) ** (1 / 2.2)
    return low * crown + (0 if k == 1 else .010 * up ** 1.5)


_w, _f, _b = (_level(k) for k in (1, 2, 3))
AZ, EL = np.linspace(0, math.pi, 91), np.linspace(-1.30, math.pi / 2, 121)


def _table():
    """Distance to the shell in every direction, from its levels."""
    T = np.zeros((len(EL), len(AZ)))
    r = np.linspace(.02, .30, 2800)
    for i, e in enumerate(EL):
        y = r * math.sin(e)
        ok = (y < TOP - 1e-5) & (y > -.1999)
        w, f, b = (np.interp(y, _y, q) for q in (_w, _f, _b))
        for j, a in enumerate(AZ):
            x, z = r * math.cos(e) * math.sin(a), r * math.cos(e) * math.cos(a)
            q = (np.abs(x) / np.maximum(w, 1e-5)) ** 2.12 + (np.abs(z - (f + b) / 2) / np.maximum((f - b) / 2, 1e-5)) ** 2.12
            out = np.flatnonzero((q > 1) | ~ok)
            k = out[out > 0][0]
            T[i, j] = r[k]
    for _ in range(5):
        T[1:-1] = .5 * T[1:-1] + .25 * (T[2:] + T[:-2])
        P = np.c_[T[:, 1], T, T[:, -2]]
        T = .5 * T + .25 * (P[:, 2:] + P[:, :-2])
        T[-1] = T[-1].mean()
    return T


T = _table()


def _r(a, e):
    a = abs((a + math.pi) % math.tau - math.pi)
    u, v = min(max((e - EL[0]) / (EL[1] - EL[0]), 0), len(EL) - 1.001), min(a / (AZ[1] - AZ[0]), len(AZ) - 1.001)
    i, j = int(u), int(v)
    u, v = u - i, v - j
    return (1 - u) * ((1 - v) * T[i, j] + v * T[i, j + 1]) + u * ((1 - v) * T[i + 1, j] + v * T[i + 1, j + 1])


def _at(s, t):
    a, e = s / R0, -t / R0
    r = _r(a, e)
    return A(r * math.cos(e) * math.sin(a), r * math.sin(e), r * math.cos(e) * math.cos(a))


def helm(s, t, h=0.):
    """The shell: s round it from the front, t down from the middle of the dome, h outwards."""
    p, d = _at(s, t), 4e-3
    n = np.cross(_at(s + d, t) - _at(s - d, t), _at(s, t + d) - _at(s, t - d))
    m = np.linalg.norm(n)
    n = p / np.linalg.norm(p) if m < 1e-12 else n / m
    return HEAD + p + (n if n @ p > 0 else -n) * h


def on(az, y):
    """(s, t) of the place on the shell at an azimuth (degrees) and a height."""
    a = math.radians(az)
    lo, hi = EL[0], 1.45
    for _ in range(40):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if _r(a, m) * math.sin(m) < y else (lo, m)
    return a * R0, -lo * R0


def rim(az, d=0.):
    """(s, t) on the lower edge at an azimuth, d above it."""
    a = math.radians(az)
    lo, hi = EL[0], .3
    f = lambda e: (lambda p: p[1] - edge(p[2]) - d)(_at(a * R0, -e * R0))
    for _ in range(40):
        m = (lo + hi) / 2
        lo, hi = (m, hi) if f(m) < 0 else (lo, m)
    return a * R0, -lo * R0


# The window from the reference's side view: level brow, a tall back edge by the temple, the step at the jaw, the chin.
_half = [(18, .0655), (40, .0565), (61, .0375), (80, .0080), (83, -.0320), (71, -.0820), (61, -.1120), (32, -.1385)]
WINDOW = [on(a, y) for a, y in _half[::-1]] + [on(-a, y) for a, y in _half]
_round = [.120, .110, .090, .045, .040, .032, .034, .060]
CORNERS = _round[::-1] + _round


def sink(s):
    """The glass sits between the cheeks of the shell, deeper the further it runs back."""
    k = min(1, max(0, (abs(s) / R0 - .45) / .85))
    return .0125 * k * k * (3 - 2 * k)


def swell(s, t):
    """How far the glass bows forward: most in front of the mouth."""
    q = (s / R0 / math.radians(86)) ** 2 + ((-t / R0 + .31) / .82) ** 2
    return .0300 * max(0., 1 - q) ** .80


_poly = np.array(WINDOW)


def within(s, t):
    """How far inside the window a place is (negative outside)."""
    p, best, odd = A(s, t), 9., False
    for a, b in zip(_poly, np.roll(_poly, -1, 0)):
        d = b - a
        best = min(best, np.linalg.norm(p - a - d * min(1, max(0, (p - a) @ d / (d @ d)))))
        if (a[1] > t) != (b[1] > t) and s < a[0] + (t - a[1]) / (b[1] - a[1]) * (b[0] - a[0]):
            odd = not odd
    return best if odd else -best


def seat(s, t, h=0.):
    p, q = helm(s, t, h), helm(s, t, h + .01)
    z = (q - p) / np.linalg.norm(q - p)
    u = helm(s, t - .002, h) - helm(s, t + .002, h)
    u -= z * (u @ z)
    u /= np.linalg.norm(u)
    return p, np.stack([np.cross(u, z), u, z], 1)


put_at = lambda shape, q, off=(0, 0, 0): move(move(shape, off), q[0], q[1])


def helmet(n, glass, neck):
    place = lambda s, t, h: tuple(helm(s, t, h))
    # Shell, one unbroken surface down to the slanting edge.
    m = 108
    low = [rim(k * 360 / m)[1] if k <= m // 2 else rim((m - k) * 360 / m)[1] for k in range(m)]
    top = -math.pi / 2 * R0 + .0035
    def shell(s, t):
        s = (s + math.pi * R0) % (math.tau * R0) - math.pi * R0
        return helm(s, t, -min(1, max(0, (within(s, t) + .0045) / .0060)) * (sink(s) + .006))
    n.add(loft([[shell(k * math.tau * R0 / m, lerp(top, low[k], u)) for k in range(m)] for u in np.linspace(0, 1, 46)]), 'helmet')
    # Glass.
    pane = Sheet(lambda s, t, h: tuple(helm(s, t, .0046 - sink(s) + h) + A(0, 0, swell(s, t))), WINDOW, CORNERS, thick=.003, raise_=0, flange=.010, ramp=.005, tolerance=.0005)
    glass.add(pane.build(), 'lens')
    # White bead, then a thin metal rail and the seal.
    n.add(trim(place, WINDOW, CORNERS, [(-.0115, -.002), (-.0110, .0035), (-.0075, .0068), (-.0025, .0072), (.0006, .0055), (.0010, -.016), (-.0100, -.016)], 6), 'helmet')
    inner = lambda s, t, h: tuple(helm(s, t, h - sink(s)))
    n.add(trim(inner, WINDOW, CORNERS, [(-.0002, -.004), (.0002, .0085), (.0022, .0094), (.0042, .0080), (.0044, -.001)], 6), 'steel')
    n.add(trim(inner, WINDOW, CORNERS, [(.0036, -.004), (.0040, .0076), (.0074, .0080), (.0098, .0064), (.0100, -.004)], 6), 'rubber')
    # Peak: a dark band that stands out over the window and runs back and down to the temples.
    rows = []
    for az in np.linspace(-85, 85, 49):
        k = abs(az) / 85
        y = .0845 - .0450 * k ** 1.7
        out, wide = .0160 * (1 - k ** 1.25) + .0026, .0200 + .0070 * k
        s, t = on(az, y)
        rows.append([helm(s, t - wide * .62, .0005), helm(s, t - wide * .56, .0055), helm(s, t + wide * .28, out + .0020), helm(s, t + wide * .40, out + .0005), helm(s, t + wide * .40, out - .0028), helm(s, t + wide * .20, .0005)])
    n.add(loft(rows), 'cast')
    s, t = on(0, .1010)
    n.add(put_at(block((.013, .0055, .005), .002, 2), seat(s, t, .001)), 'black')
    # Dark band round the lower edge, clasps at the chin.
    ring = lambda d, h: [helm(*rim(k * 6 if k <= 30 else k * 6 - 360, d), h) for k in range(60)]
    n.add(loft([ring(d, h) for d, h in ((-.0040, -.010), (-.0040, .0030), (-.0010, .0062), (.0120, .0058), (.0150, .0020), (.0150, -.004), (.006, -.010))], closed=True), 'cast')
    for az, w in ((0, .040), (-20, .022), (20, .022), (-37, .018), (37, .018)):
        q = seat(*rim(az, .0055), .0058)
        n.add(put_at(block((w, .0130, .0070), .0025, 2), q), 'cast')
        n.add(put_at(block((w * .5, .0050, .0040), .0012), q, (0, 0, .0032)), 'steel')
    # Ear pieces.
    both = n.both
    s, t = on(107.5, .004)
    q = seat(s, t, .000)
    both(put_at(turned([(-.012, .0385), (.0020, .0385), (.0040, .0365), (.0040, .0355), (.0095, .0350), (.0120, .0325), (.0120, .0280), (.0090, .0268)], 'z', seg=40), q), 'cast')
    both(put_at(turned([(-.004, .0270), (.0095, .0270), (.0115, .0245), (.0100, .0185), (.0125, .0170), (.0130, .0090)], 'z', seg=36), q), 'black')
    both(put_at(torus(.0305, .0014, 'z', (0, 0, .0122), 36, 6), q), 'steel')
    for i in range(12):
        g = i * math.tau / 12
        both(put_at(move(block((.0030, .0060, .0026), .0009), (.0218 * math.sin(g), .0218 * math.cos(g), .0112), euler(z=-math.degrees(g))), q), 'cast', 'slot')
    # Latch and vents along the jaw.
    q = seat(*on(94, -.080), .001)
    both(put_at(move(block((.0165, .0260, .0120), .0050, 2), (0, 0, 0), euler(z=-32)), q), 'cast')
    both(put_at(move(block((.0080, .0120, .0050), .0020), (0, .002, .0065), euler(z=-32)), q), 'black')
    for az, y, tall in ((112, -.074, .020), (118, -.070, .014)):
        q = seat(*on(az, y), .0004)
        both(put_at(move(block((.0065, tall, .0040), .0014), (0, 0, 0), euler(z=-30)), q), 'black')
    # Back: a flush service cover below the dome; two hoses come out of it.
    turn = math.pi * R0
    arch = [(-66, -.030), (-52, .028), (-26, .050), (26, .050), (52, .028), (66, -.030)]
    line = [on(a, y) for a, y in arch[::-1]] + [(s, rim(180 - abs(a), .024)[1]) for a, s in ((-60, -math.radians(60) * R0), (-22, -math.radians(22) * R0), (22, math.radians(22) * R0), (60, math.radians(60) * R0))]
    line = [(s, on(180 - abs(math.degrees(s / R0)), y)[1]) for s, y in [(math.radians(a) * R0, y) for a, y in arch]] + line[-4:][::-1]
    cover = Sheet(lambda s, t, h: tuple(helm(s + turn, t, h + .0014)), line, .014, thick=.004, raise_=.0014, flange=.005, ramp=.003, tolerance=.0004)
    n.add(cover.build(), 'helmet')
    for a, y in ((-46, .0265), (46, .0265)):
        s = math.radians(a) * R0
        q = seat(s + turn, on(180 - abs(a), y)[1], .0030)
        n.add(put_at(block((.0120, .0065, .0040), .002, 2), q), 'black')
    x = .0240
    s, t = turn - x / .143 * R0, on(170, .034)[1]
    p, R = seat(s, t, .004)
    both(put_at(turned([(-.006, .0130), (.004, .0130), (.007, .0105), (.012, .0100)], 'z', seg=18), (p, R)), 'steel')
    q = p + R @ A(0, 0, .010)
    both(move(turned([(-.0210, .0075), (-.0170, .0098), (-.004, .0098), (.000, .0115), (.0100, .0115), (.0165, .0080), (.0180, .0040)], 'y', seg=16), q), 'steel')
    both(tube([q + A(0, -.012, 0), (x, q[1] - .060, q[2] - .004), (x, 1.700, -.224), (x, 1.632, -.226)], .0072, 10, 6), 'black')
    both(turned([(1.622, .0105), (1.628, .0120), (1.646, .0120), (1.650, .0100)], 'y', (x, 0, -.226), 14), 'steel')
    # Neck: a black bellows from the collar up into the shell, tall behind where the edge has risen.
    rings = []
    for i in range(29):
        u = i / 28
        row = []
        for k in range(48):
            g = k * math.tau / 48
            a = neck(g)
            az = math.degrees(math.atan2(math.sin(g), math.cos(g)))
            b = helm(*rim(az, .006), -.012 - .010 * (1 - abs(az) / 180))
            c = A(0, 0, -.052)
            p = lerp(a, b, u) + A(0, 0, 0)
            d = A(p[0], 0, p[2]) - c
            d /= np.linalg.norm(d)
            waist = -.012 * math.sin(u * math.pi) + .0040 * math.sin(i * math.pi / 3.5)
            row.append(p + d * waist)
        rings.append(row)
    n.add(loft(rings), 'rubber')
