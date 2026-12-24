"""The suit: sewn cloth on a real man (cloth.py, worn.py), a smooth helmet with a wide dark visor, a chest rig and
pack in hard shell, gloves, boots, and only a little armour on shoulders, forearms, knees and shins.

Metres, y up from the soles, z to the front. Limb parts are written at +x and mirrored.
Everything is one node; the red suit is the same shape in another set of colours.
"""
import math
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from helmet import helmet
from worn import ARM, AT, FORM, QUADS, FORE, SHIN, THIGH, TRUNK, Y, cloth, glove, over, strap
from kit import (A, Node, Sheet, bar, block, bolt, circle, drum, euler, flat, frame, inset, lerp, lifted, loft, move, plate, resample, rod, rounded, sleeve,
                 smooth, stack, torus, trim, tube, turned)

RAIL = (0, 2.27, -.31)  # the rod they hang from
at = lambda shape, seat, off=(0, 0, 0): move(move(shape, off), seat[0], seat[1])


def hose(n, points, r, finish='black', ends='cast', both=False, sides=9, k=6):
    add = n.both if both else n.add
    add(tube(points, r, sides, k), finish)
    if ends:
        for p, q in ((points[0], points[1]), (points[-1], points[-2])):
            d = A(*q) - A(*p)
            add(move(turned([(-.004, r * 1.25), (.004, r * 1.45), (.016, r * 1.45), (.020, r * 1.2), (.028, r * 1.2), (.030, r * 1.05)], 'y', seg=12), p, np.array(frame(d))), ends)


def wound(n, points, r, finish='rubber', both=False, pitch=.0135):
    """Breathing hose with a wound rib."""
    path = np.array(smooth(points, 24))
    k = max(6, int(np.linalg.norm(np.diff(path, axis=0), axis=1).sum() / pitch))
    (n.both if both else n.add)(sleeve(points, lambda v, g: r, out=(1, .02, .03), rows=k * 3, sides=9, n=24, puff=lambda v, g, q: r * .11 * math.cos(q * k * math.tau)), finish)


def port(put, seat, r, glass='lens', rim='cast', off=(0, 0, 0)):
    """A round instrument or union: rim, inner step, glass. z is outwards."""
    put(at(turned([(-.010, r * 1.10), (.004, r * 1.10), (.007, r * 1.02), (.007, r * .80), (.003, r * .77)], 'z', seg=26), seat, off), rim)
    put(at(turned([(-.004, r * .77), (.0036, r * .77), (.0046, r * .60)], 'z', seg=22), seat, off), glass)


def buckle(put, seat, w, h, finish='cast', bar_='black'):
    put(at(block((w, h, .010), .003), seat, (0, 0, .002)), finish)
    put(at(block((w * .60, h * .42, .006), .0018), seat, (0, 0, .007)), bar_)


def _neckline():
    """Radius and height of the cloth's upper end, round from the front."""
    seen = {}
    for q in QUADS:
        for i in range(4):
            k = tuple(sorted((int(q[i]), int(q[(i + 1) % 4]))))
            seen[k] = seen.get(k, 0) + 1
    p = FORM[sorted({i for k, c in seen.items() if c == 1 for i in k})]
    p = p[p[:, 1] > 1.55]
    c = A(0, 0, (p[:, 2].min() + p[:, 2].max()) / 2)
    g = np.degrees(np.arctan2(p[:, 0], p[:, 2] - c[2])) % 360
    at_, r, y = np.arange(0, 360, 15), [], []
    for a in at_:
        near = np.abs((g - a + 180) % 360 - 180) < 14
        r.append(np.hypot(p[near, 0], p[near, 2] - c[2]).max())
        y.append(p[near, 1].mean())
    r, y = (np.convolve(np.r_[v[-2:], v, v[:2]], [.1, .2, .4, .2, .1], 'valid') for v in (r, y))
    return c[2], np.r_[at_, 360], np.r_[r, r[0]], np.r_[y, y[0]]


_NECK = _neckline()


def COLLAR(g, out=0., up=0.):
    a = math.degrees(g) % 360
    r = np.interp(a, _NECK[1], _NECK[2]) + out
    return A(r * math.sin(g), np.interp(a, _NECK[1], _NECK[3]) + up, _NECK[0] + r * math.cos(g))


# ------------------------------------------------------------------------ body
def body(n):
    # Collar: the cloth ends in a low clamped ring; the helmet's bellows starts inside it.
    level = lambda rows: loft([[COLLAR(k * math.tau / 48, out, up) for k in range(48)] for up, out in rows])
    n.add(level([(-.020, .000), (-.016, .0050), (-.004, .0052), (.004, .0030), (.006, -.006)]), 'plain')
    n.add(level([(.000, -.010), (.002, .0010), (.010, .0010), (.012, -.004), (.012, -.012)]), 'cast')
    # Waistband of the jacket, with its two buckles.
    n.add(TRUNK.hoop(Y(1.128), [(-.026, .001), (-.024, .009), (.022, .009), (.024, .001), (.024, -.010), (-.026, -.010)], 60), 'plain')
    n.add(TRUNK.hoop(Y(1.128) + .026, [(-.004, .000), (-.003, .0075), (.003, .0075), (.004, .000), (.004, -.008), (-.004, -.008)], 60), 'web')
    for g in (52, 128, 232, 308):
        s = TRUNK.frame(Y(1.127), g, .010)
        n.add(at(block((.058, .032, .012), .005, 2), s), 'shell')
        n.add(at(block((.022, .014, .006), .002), s, (.010 if g in (52, 232) else -.010, 0, .006)), 'cast')
        n.add(at(block((.008, .018, .005), .0015), s, (-.016 if g in (52, 232) else .016, 0, .006)), 'black')
    # Cuffs and wrist rings.
    L = np.linalg.norm(AT['wrist'] - AT['elbow'])
    n.both(FORE.hoop(L - .052, [(-.013, -.004), (-.012, .0045), (-.008, .006), (.008, .006), (.012, .0045), (.013, -.004), (.013, -.014), (-.013, -.014)], 36), 'plain')
    n.both(FORE.hoop(L - .030, [(-.009, -.008), (-.008, .0015), (.007, .0015), (.009, -.002), (.009, -.016), (-.009, -.016)], 36), 'cast')
    n.both(FORE.hoop(L - .014, [(-.009, -.011), (-.008, -.004), (.007, -.0065), (.010, -.014), (.010, -.022), (-.009, -.022)], 36), 'rubber')
    n.both(glove_shell(), 'glove')
    hand(n)


def glove_shell():
    p, f = glove()
    side = p[[q[0] for q in f]][:, 0] > 0
    f = [q for q, s in zip(f, side) if s]
    used = sorted({i for q in f for i in q})
    new = {k: i for i, k in enumerate(used)}
    return p[used], [tuple(new[i] for i in q) for q in f]


def hand(n):
    """A stiffened back, padded knuckles and a wrist strap, laid on the glove."""
    p, f = glove_shell()
    tree = BVHTree.FromPolygons(p.tolist(), f)
    d = AT['wrist'] - AT['elbow']
    d /= np.linalg.norm(d)
    along = (p - AT['wrist']) @ d
    N = np.zeros_like(p)
    for q in f:
        v = np.cross(p[q[2]] - p[q[0]], p[q[3]] - p[q[1]])
        for i in q:
            N[i] += v
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    there = (along > .045) & (along < .080) & (N[:, 0] > .75)
    c, z = p[there].mean(0), N[there].mean(0)
    z /= np.linalg.norm(z)
    y = -d + z * (d @ z)
    y /= np.linalg.norm(y)
    x = np.cross(y, z)

    def on(s, t, h):
        o = c + x * s - y * t + z * .08
        hit = tree.ray_cast(Vector(o), Vector(-z), .16)
        q = A(*hit[0]) if hit[0] is not None else o - z * .085
        return q + z * h
    lift = lambda s, t, h: tuple(on(s, t, 0) * .4 + (on(s - .006, t, 0) + on(s + .006, t, 0) + on(s, t - .006, 0) + on(s, t + .006, 0)) * .15 + z * (h + .0042))
    back = Sheet(lift, [(-.024, -.030), (.024, -.030), (.031, -.014), (.030, .014), (-.030, .014), (-.031, -.014)], .008, thick=.0045, raise_=.0025, flange=.005, ramp=.004, tolerance=.0008)
    n.both(back.build(), 'cast')
    for i in range(4):
        s = -.0270 + i * .0180
        q = on(s, .029 - (abs(i - 1.4)) * .0022, .0020)
        n.both(move(block((.0150, .022, .0085), .0036, 2), q, np.stack([x, y, z], 1)), 'rubber')


# --------------------------------------------------------------- rig on the chest
def rig(n, tags):
    # The plate, laid on the breast; its lower corners run out into the side straps.
    top, w = Y(1.480), .205
    place = TRUNK.sheet(top, 90, .016, (.25, .235))
    front = Sheet(place, [(-.070, .000), (.070, .000), (.110, .034), (.122, .120), (.098, .226), (-.098, .226), (-.122, .120), (-.110, .034)], (.010, .010, .014, .02, .016, .016, .02, .014),
                  thick=.012, raise_=.0050, flange=.0130, ramp=.008)
    n.add(front.build(), 'shell')
    def seat(s, t, h=0.):
        p, d = front.spot(s, t, h)
        up = A(0, 1, 0) - d * d[1]
        up /= np.linalg.norm(up)
        return p, np.stack([np.cross(up, d), up, d], 1)
    for s, t in ((-.090, .034), (.090, .034), (-.111, .118), (.111, .118), (-.088, .214), (.088, .214)):
        n.add(front.on(bolt(.0040), s, t), 'cast', 'bolt.004cast')
    q = seat(0, .070)
    n.add(at(block((.092, .024, .008), .003), q, (0, 0, .001)), 'cast')
    n.add(at(block((.080, .013, .006), .0015), q, (0, 0, .003)), 'brass')
    for s, t, r, glass in ((.036, .116, .0200, 'lens'), (-.036, .116, .0200, 'plain'), (0, .170, .0215, 'lens')):
        port(n.add, seat(s, t), r, glass, off=(0, 0, .002))
    n.add(at(block((.0020, .013, .0015), .0004), seat(.036, .116), (.002, .004, .0065)), 'yellow')
    n.add(at(block((.0020, .014, .0015), .0004), seat(0, .170), (-.003, .004, .0065)), 'yellow')
    q = seat(-.082, .156)
    n.add(at(block((.018, .036, .006), .002), q, (0, 0, .001)), 'brass')
    p, R = seat(.079, .078)
    for t in tags:
        t.add(at(plate(rounded([(-.022, -.0135), (.022, -.0135), (.022, .0135), (-.022, .0135)], .003, 3), .004, .001), (p, R)), 'tag')
        t.p, t.R = p, R
    # Shoulder straps in shell, jointed, over to the pack.
    for shape, finish in shoulder():
        n.both(shape, finish)
    # Webbing round the ribs, and the two big hoses.
    for t0, slope, w in ((Y(1.355), -.055, .030), (Y(1.262), .045, .026)):
        lean = lambda g, s=slope: s * (1 - (g + 62) / 100)
        n.both(TRUNK.belt(t0, .010, w, .006, -72, 46, lean, 26), 'web')
        n.both(at(block((.034, w * 1.25, .012), .003), TRUNK.frame(t0 + lean(14), 14, .013)), 'cast')
    for g in (47,):
        s = TRUNK.frame(Y(1.205), g, .010)
        n.both(at(turned([(-.012, .030), (.004, .030), (.008, .026), (.008, .020), (.016, .019), (.020, .015)], 'z', seg=24), s), 'cast')
        n.both(at(turned([(.016, .013), (.030, .013), (.032, .010)], 'z', seg=6), s), 'steel')
        o = lambda y, a, h: tuple(TRUNK.point(Y(y), math.radians(a), h))
        q = s[0] + s[1] @ A(.0, 0, .030)
        wound(n, [tuple(q), tuple(q + s[1] @ A(.018, -.018, .020)), o(1.172, 22, .034), o(1.176, -8, .034), o(1.196, -38, .036), (.112, 1.232, -.232)], .0135, 'rubber', both=True)


def shoulder():
    """One strap, from the plate over the shoulder to the pack."""
    way = [(.092, 1.452, .110), (.100, 1.500, .085), (.108, 1.545, .040), (.112, 1.580, -.020), (.112, 1.590, -.080), (.108, 1.570, -.140), (.100, 1.520, -.190)]
    P, N = over(smooth(way, 6), .013)
    look = {tuple(np.round(p, 9)): v for p, v in zip(P, N)}
    up = lambda p: look[tuple(np.round(p, 9))]
    m = len(P)
    out = [(bar(list(P[:13]), .050, .012, up, .3), 'shell'), (bar(list(P[14:27]), .052, .012, up, .3), 'shell'), (bar(list(P[28:]), .050, .012, up, .3), 'shell')]
    Q = P - N * .005
    look.update({tuple(np.round(p, 9)): v for p, v in zip(Q, N)})
    out.append((bar(list(Q), .036, .006, up), 'web'))
    for i, f in ((13, 'cast'), (27, 'cast')):
        t = P[i + 1] - P[i - 1]
        t /= np.linalg.norm(t)
        out.append((move(block((.058, .016, .014), .004), P[i], np.stack([np.cross(t, N[i]), t, N[i]], 1)), f))
    for i in (6, 21):
        t = P[i + 1] - P[i - 1]
        t /= np.linalg.norm(t)
        R = np.stack([np.cross(t, N[i]), t, N[i]], 1)
        out.append((move(block((.026, .034, .008), .003), P[i] + N[i] * .007, R), 'cast' if i == 6 else 'shell'))
        out.append((move(block((.014, .018, .005), .0015), P[i] + N[i] * .012, R), 'brass' if i == 6 else 'black'))
    return out


# --------------------------------------------------------------- the little armour
def armour(n):
    def guard(R, t0, az, gap, outline, radii, seats=(), finish='shell', **k):
        o = np.array(outline)
        g = Sheet(R.sheet(t0, az, gap, (np.ptp(o[:, 0]), o[:, 1].max())), outline, radii, **{**dict(thick=.0060, raise_=.0050, flange=.0100, ramp=.007), **k})
        n.both(g.build(), finish)
        # Its padding fills the room down to the cloth.
        c = o.mean(0)
        pad = Sheet(lifted(R.sheet(t0, az, gap), -.0045), [tuple(c + (q - c) * .90) for q in o], radii, thick=gap + .001, raise_=0, flange=.004, ramp=.003)
        n.both(pad.build(), 'web')
        for s, t in seats:
            n.both(g.on(bolt(.0040), s, t), 'cast', 'bolt.004cast')
        return g
    # Shoulder caps, over the grey patch.
    guard(ARM, -.006, 6, .013, [(-.050, .010), (-.030, 0), (.034, 0), (.054, .012), (.058, .070), (.036, .106), (-.036, .106), (-.056, .070)], (.012, .012, .012, .012, .02, .018, .018, .02), [(-.045, .064), (.047, .064), (0, .097)])
    s = ARM.frame(.142, 8, .004)
    port(n.both, s, .0195)
    # Forearm: a bracer on two straps with the instrument let into it.
    g = guard(FORE, .078, 4, .012, [(-.040, .012), (-.026, 0), (.026, 0), (.040, .012), (.036, .098), (.024, .108), (-.024, .108), (-.036, .098)], .010, [(-.031, .014), (.031, .014), (-.028, .095), (.028, .095)])
    p, d = g.spot(0, .054)
    up = -FORE.down - d * (-FORE.down @ d)
    up /= np.linalg.norm(up)
    q = (p, np.stack([np.cross(up, d), up, d], 1))
    n.both(at(block((.048, .062, .014), .005, 2), q, (0, 0, .005)), 'shell')
    n.both(at(block((.038, .040, .006), .002), q, (0, .006, .0105)), 'cast')
    n.both(at(block((.031, .033, .004), .001), q, (0, .006, .0125)), 'lens')
    for i in range(3):
        n.both(at(block((.008, .006, .005), .0015), q, (-.012 + i * .012, -.022, .012)), ('cast', 'brass', 'cast')[i])
    for t in (.098, .166):
        n.both(FORE.belt(t, .004, .014, .005, 30, 338, n=26), 'web')
    # Knee cup and a narrow shin plate below it.
    K = float(np.linalg.norm(AT['knee'] - AT['hip']))
    cup = guard(SHIN, -.052, 80, .020, [(-.044, .014), (-.026, 0), (.026, 0), (.044, .014), (.046, .070), (.026, .098), (-.026, .098), (-.046, .070)], (.012, .012, .012, .012, .02, .014, .014, .02), [(-.035, .020), (.035, .020), (0, .089)], raise_=.0075, ramp=.010)
    guard(SHIN, .092, 80, .014, [(-.036, .008), (-.024, 0), (.024, 0), (.036, .008), (.032, .110), (.018, .130), (-.018, .130), (-.032, .110)], .010, [(-.024, .010), (.024, .010), (0, .121)])
    for R, t in ((SHIN, .008), (SHIN, .190)):
        n.both(R.belt(t, .006, .020, .005, 116, 402, n=32), 'web')
    # Thigh: the small unit above the knee, outside.
    s = THIGH.frame(K - .085, 22, .012)
    n.both(at(block((.034, .078, .014), .005, 2), s), 'cast')
    n.both(at(block((.022, .050, .010), .003), s, (0, 0, .005)), 'shell')
    for y in (-.030, .030):
        n.both(at(block((.022, .010, .008), .002), s, (0, y, .006)), 'black')
    # Calf pocket with its flap and strap.
    s = SHIN.frame(.205, -14, .006)
    n.both(at(block((.082, .122, .034), .011, 3, top=(1.0, .80)), s, (0, 0, .004)), 'plain')
    n.both(at(block((.088, .044, .012), .005, 2), s, (0, .042, .0215)), 'plain')
    n.both(at(block((.016, .028, .006), .002), s, (0, .036, .028)), 'brass')


# ----------------------------------------------------------------------- boots
FOOT = AT['ankle'] * [1, 0, 1] + A(.004, 0, 0)
TOE_OUT = 9


def boot(n):
    turn = np.array(euler(y=TOE_OUT))
    put = lambda shape, finish, share=None: n.both(move(shape, FOOT, turn), finish, share)

    def ring(y, w, heel, toe, k=2.5, m=44, flare=0.):
        """One level of the last: a rounded outline, broader at the ball than at the heel."""
        out = []
        for i in range(m):
            g = i * math.tau / m
            u, v = math.cos(g), math.sin(g)
            q = (abs(u) ** k + abs(v) ** k) ** (-1 / k)
            z = (heel + toe) / 2 + (toe - heel) / 2 * v * q
            wide = w * (1 + flare * math.sin(max(0, min(1, (z - heel) / (toe - heel))) * math.pi * .92 + .1) - flare * .55)
            out.append((wide * u * q + .004 * max(0, z) / .19, y, z))
        return out
    n_ = [(.030, .050, -.080, .182, .10), (.046, .0525, -.081, .185, .10), (.062, .0515, -.080, .180, .09), (.078, .049, -.079, .166, .07), (.092, .0475, -.078, .144, .05), (.106, .047, -.077, .118, .03),
          (.122, .0475, -.076, .094, .0), (.142, .0465, -.070, .072, .0), (.166, .041, -.056, .054, .0), (.190, .037, -.043, .043, .0), (.215, .034, -.036, .040, .0), (.218, .030, -.032, .036, .0)]
    put(loft([ring(y, w, a, b, 2.4, flare=f) for y, w, a, b, f in n_]), 'leather')
    # Toe cap, heel counter, and the tongue shield under the straps.
    put(loft([ring(y, w + .003, a, b + .003, 2.4, flare=f) for y, w, a, b, f in ((.030, .0505, .090, .1835, .0), (.048, .0500, .094, .1850, .0), (.062, .0470, .100, .1800, .0), (.074, .0420, .106, .1690, .0), (.0785, .0300, .114, .1560, .0))]), 'shell')
    put(loft([ring(y, w + .0035, -.084, b, 2.6, m=36) for y, w, b in ((.030, .050, -.028), (.070, .0485, -.030), (.096, .0470, -.040), (.108, .0440, -.050))]), 'shell')
    # Sole: welt, thick walking sole, lugs.
    put(loft([ring(y, w, a, b, 2.5, flare=.12) for y, w, a, b in ((.006, .0530, -.084, .186), (.010, .0560, -.088, .191), (.028, .0570, -.088, .193), (.036, .0545, -.085, .190))]), 'sole')
    half = lambda z: .0575 * max(.02, 1 - abs((z - .0525) / .1405) ** 2.5) ** .4 * (.934 + .12 * math.sin(max(0, min(1, (z + .088) / .281)) * math.pi * .92 + .1))
    for i in range(9):
        z = -.070 + i * .0302
        for s in (-1, 1):
            put(move(block((half(z) * .80, .013, .019), .0035), (s * half(z) * .56 + .004 * max(0, z) / .19, .0065, z), euler(y=s * 9)), 'sole')
    for i in range(5):
        for s in (-1, 1):
            put(move(block((.010, .016, .018), .003), (s * (half(-.044 + i * .044) - .002) + .004 * max(0, -.044 + i * .044) / .19, .021, -.044 + i * .044)), 'sole', 'grip')
    # Straps over the instep, one at the ankle, one to close the trouser leg.
    for y0, z0, y1, z1, w in ((.052, .070, .1190, .100, .018), (.060, .036, .1440, .072, .018)):
        x = .0545
        arch = [(-x, y0, z0), (-x * .97, y0 + .024, z0 + .004), (-x * .66, y1 - .006, z1 - .004), (0, y1 + .003, z1), (x * .66, y1 - .006, z1 - .004), (x * .97, y0 + .024, z0 + .004), (x, y0, z0)]
        put(bar(smooth(arch, 5), w, .005, lambda p: (p[0], (p[1] - .05) * 1.1, .5 * (p[2] - .02))), 'web')
        put(move(block((.024, w * 1.2, .010), .003), (.020, y1, z1), euler(x=-52, z=-14)), 'cast')
    L = float(np.linalg.norm(AT['ankle'] - AT['knee']))
    n.both(SHIN.hoop(L - .062, [(-.014, -.002), (-.013, .008), (.013, .008), (.014, -.002), (.014, -.010), (-.014, -.010)], 40), 'web')
    n.both(SHIN.hoop(L - .026, [(-.012, -.004), (-.011, .004), (.010, .005), (.012, .001), (.012, -.012), (-.012, -.012)], 40), 'plain')
    s = SHIN.frame(L - .062, 40, .010)
    n.both(at(block((.030, .034, .010), .003), s), 'cast')
    n.both(at(block((.016, .018, .006), .002), s, (0, 0, .006)), 'steel')


# ------------------------------------------------------------------- back, hanger
def pack(n):
    """Hard-shell life support: a cast frame, a hexagonal centre with its window, two wings, ports below."""
    z = -.224
    n.add(move(block((.190, .420, .050), .012, 2, bottom=(.70, 1)), (0, 1.425, z - .002)), 'cast')
    face = z - .058
    B = lambda x, y, zz=face: flat((x, y, zz), (-1, 0, 0), (0, -1, 0), (0, 0))
    centre = Sheet(B(0, 1.440), [(-.072, -.178), (.072, -.178), (.098, -.130), (.098, .070), (.060, .176), (-.060, .176), (-.098, .070), (-.098, -.130)], (.012, .012, .016, .02, .016, .016, .02, .016), thick=.034, raise_=.0050, flange=.011, ramp=.007)
    n.add(centre.build(), 'shell')
    # Window with its grille.
    w = [(-.046, -.128), (.046, -.128), (.050, -.120), (.050, -.022), (.046, -.014), (-.046, -.014), (-.050, -.022), (-.050, -.120)]
    n.add(trim(lambda s, t, h: B(0, 1.440)(s, t, h + .005), w, [.006] * 8, [(-.009, -.004), (-.008, .0045), (-.002, .0050), (.001, .0020), (.001, -.004)]), 'shell')
    n.add(move(block((.098, .112, .008), .002), (0, 1.511, face - .0035)), 'black')
    for i in range(6):
        n.add(move(block((.040, .0050, .005), .0012), (-.018, 1.479 + i * .0115, face - .0085)), 'cast', 'grille')
    n.add(move(block((.026, .070, .004), .001), (.026, 1.508, face - .0080)), 'lens')
    for s, t in ((-.062, -.168), (.062, -.168), (-.089, -.060), (.089, -.060), (-.089, .060), (.089, .060), (-.052, .164), (.052, .164)):
        n.add(centre.on(bolt(.0040), s, t), 'cast', 'bolt.004cast')
    # Ports: two valves, one big round lens, a small one below.
    back = lambda x, y: ((x, y, face - .004), np.array(euler(y=180)))
    for x in (-.066, .066):
        n.add(at(turned([(-.004, .021), (.008, .021), (.011, .018), (.011, .014), (.026, .013), (.029, .010)], 'z', seg=22), back(x, 1.392)), 'cast')
        n.add(at(turned([(.024, .0085), (.033, .0085), (.035, .006)], 'z', seg=6), back(x, 1.392)), 'steel')
    port(n.add, back(0, 1.372), .026)
    port(n.add, back(0, 1.306), .017, 'plain')
    # Wings: the plate folds forward on both sides to meet the harness.
    c, s_ = math.cos(math.radians(38)), math.sin(math.radians(38))
    wing = Sheet(flat((.098, 1.440, face + .004), (-c, 0, -s_), (0, -1, 0), (0, 0)), [(-.070, -.118), (-.004, -.140), (-.004, .086), (-.036, .112), (-.070, .060)], (.014, .010, .010, .016, .016), thick=.014, raise_=.0045, flange=.0100, ramp=.007)
    n.both(wing.build(), 'shell')
    for a, t in ((-.060, -.106), (-.013, -.120), (-.060, .052), (-.014, .074)):
        n.both(wing.on(bolt(.0040), a, t), 'cast', 'bolt.004cast')
    n.both(wing.on(block((.030, .008, .074), .003), -.036, -.040), 'cast')
    # Yoke across the shoulders where straps, hoses and the lifting lug come together.
    n.add(move(block((.236, .046, .056), .010, 2), (0, 1.612, z - .010)), 'shell')
    n.add(move(block((.110, .020, .060), .005), (0, 1.630, z - .008)), 'cast')
    n.both(move(block((.040, .052, .030), .006), (.100, 1.590, z + .012)), 'cast')
    n.both(move(block((.030, .200, .040), .006), (.092, 1.420, z + .008)), 'cast')
    n.both(move(block((.044, .034, .036), .008), (.098, 1.238, z - .004)), 'cast')
    n.both(move(block((.060, .030, .044), .008), (.068, 1.246, z - .010)), 'cast')


def hanger(n):
    """A cast hook over the rail, and the arm that takes the weight at the pack's lifting lug."""
    x, y, z = RAIL
    r = .063
    hook = [(x, y + r * math.sin(g), z + r * math.cos(g)) for g in np.radians(np.linspace(-20, 212, 14))]
    n.add(bar(hook, .052, .030, lambda p: (0, p[1] - y, p[2] - z), .2), 'cast')
    n.add(bar([(x, y + (r - .017) * math.sin(g), z + (r - .017) * math.cos(g)) for g in np.radians(np.linspace(0, 180, 12))], .040, .006, lambda p: (0, p[1] - y, p[2] - z)), 'rubber')
    for s in (-1, 1):
        n.add(bar([(s * .017, 2.262, z - r - .002), (s * .017, 2.150, z - r - .002), (s * .017, 2.080, z - .012), (s * .017, 1.980, z + .012), (s * .017, 1.660, z + .012), (s * .017, 1.600, z + .034)], .034, .011, (1, 0, 0)), 'cast')
    for yy, zz in ((2.226, z - r - .002), (1.960, z + .012), (1.800, z + .012), (1.690, z + .012)):
        n.add(turned([(-.030, .009), (-.027, .012), (.027, .012), (.030, .009)], seg=10, at=(0, yy, zz)), 'steel')
    n.add(move(block((.034, .100, .028), .005), (0, 1.880, z + .012)), 'yellow')
    n.add(move(block((.070, .044, .060), .007), (0, 1.622, z + .042)), 'cast')


def suit():
    n, glass = Node('suit'), Node('glass')
    tags = [Node(f'tag{i}') for i in (1, 2, 3)]
    body(n)
    rig(n, tags)
    armour(n)
    boot(n)
    helmet(n, glass, lambda g: COLLAR(g, -.006, .002))
    pack(n)
    hanger(n)
    # Last, when everything that presses on it is known.
    p, f, uv, sew = cloth()
    n.bits.insert(0, dict(p=p, f=f, uv=uv, sew=sew, finish=0, share=None, mirror=None))
    for b in n.bits[1:]:
        if b['mirror'] is not None:
            b['mirror'] += 1
    return [n, glass, *tags]
