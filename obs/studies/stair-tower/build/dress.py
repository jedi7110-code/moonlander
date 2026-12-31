"""What people have left on the stairs. Nothing here stands where anyone walks (tests/obs-stair-tower-body.test.js checks it).

A piece is drawn in its own frame: x to the viewer's right, y up, z towards the viewer, its foot or its hook at the origin.
"""
import math
import os
import numpy as np
from kit import A, along, box, circle, drum, frame, inset, lathe, move, nut, plate, rect, torus, tube, turn, unit
from shop import FINE, UP, Body, cloth, ellipse, gauge, loft, panel, strip

HUNG = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'towels.npz'))
WOOL = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'blanket.npz'))['blanket']

HOOK = turn('z', 90)                                    # carries the lathe's +x axis onto +y
at = lambda x, y, z, yaw=0: move(x, y, z) @ turn('y', yaw)


# ---------------------------------------------------------------- boxes and drums
def crate(b, m, w=.56, h=.32, d=.38, finish='plastic', lid=True, wear=.10):
    """Stacking transit crate: recessed sides between ribs, rolled rims, a hand hole each end."""
    b.add(box(w - .030, h - .02, d - .030, .012, base=True), finish, m @ move(0, h / 2, 0), dirt=.05, tint=.86)
    for y, t in ((.018, .036), (h - .022, .044)):
        b.add(box(w, t, d, .010, base=True), finish, m @ move(0, y, 0), wear=wear)
    for s in (-1, 1):
        for x in (-w / 2 + .028, -w * .17, w * .17, w / 2 - .028):
            b.add(box(.026, h - .05, .012, .004, base=True), finish, m @ move(x, h / 2, s * (d / 2 - .010)), wear=wear)
        for z in (-d / 2 + .028, d / 2 - .028):
            b.add(box(.012, h - .05, .026, .004, base=True), finish, m @ move(s * (w / 2 - .010), h / 2, z), wear=wear)
        b.add(box(.006, .034, .11, .004, base=True), 'black', m @ move(s * (w / 2 - .0145), h * .70, 0))
        b.add(box(.045, .05, .012, .004, base=True), 'steel', m @ move(s * w * .17, h - .050, d / 2 + .002), wear=.1)
    if lid:
        b.add(box(w - .02, .018, d - .02, .008, base=True), finish, m @ move(0, h + .006, 0), wear=wear, tint=1.08)
        b.add(box(w - .12, .010, d - .12, .006, base=True), finish, m @ move(0, h + .018, 0), wear=wear, tint=1.08)


def case(b, m, w=.62, h=.30, d=.42, finish='khaki'):
    """Hard equipment case with aluminium edges and butterfly latches."""
    for y, t in ((h * .31, h * .60), (h * .82, h * .34)):
        b.add(box(w, t, d, .012, base=True), finish, m @ move(0, y, 0), wear=.10, dirt=.05)
    for y in (h * .595, h * .635):
        b.add(box(w + .010, .016, d + .010, .003, base=True), 'steel', m @ move(0, y, 0), wear=.2)
    for sx in (-1, 1):
        for sy in (0, 1):
            for sz in (-1, 1):
                b.add(box(.050, .050, .050, .012, base=True), 'steel', m @ move(sx * (w / 2 - .020), .020 + sy * (h - .045), sz * (d / 2 - .020)))
    for x in (-w * .27, w * .27):
        b.add(box(.075, .085, .012, .006, base=True), 'steel', m @ move(x, h * .61, d / 2 + .006), wear=.1)
        b.add(box(.030, .045, .010, .004, base=True), 'iron', m @ move(x, h * .61, d / 2 + .016))
    b.add(tube([(-.075, h * .40, d / 2), (-.075, h * .40, d / 2 + .030), (.075, h * .40, d / 2 + .030), (.075, h * .40, d / 2)], .008, 7, radius=.018), 'steel', m)


def barrel(b, m, r=.20, h=.58, finish='teal', band='paint'):
    """Nutrient drum: two rolled hoops, a clamped lid with its bung."""
    prof = [(0, 0), (0, r * .95), (.012, r), (h * .32, r), (h * .345, r * 1.045), (h * .37, r), (h * .64, r), (h * .665, r * 1.045), (h * .69, r), (h - .03, r), (h - .025, r * 1.05), (h, r * 1.05), (h + .004, r * .95), (h - .012, r * .92), (h - .012, 0)]
    b.add(lathe(prof, 26, band), finish, m @ HOOK, wear=.12, dirt=.06)
    b.add(drum(.020, .030, .004, 10), 'steel', m @ move(r * .5, h - .014, 0) @ HOOK)
    b.add(box(.05, .035, .025, .005, base=True), 'steel', m @ move(0, h - .010, r * 1.06))


def carton(b, m, w=.50, h=.36, d=.42):
    """Lucy's: a supply carton with a door cut in it, and the blanket of blanket.py pushed in, one corner out of the door."""
    t = .006
    arch = [(-.12, .001), (.12, .001), (.12, .15)] + [(.12 * math.cos(a), .15 + .11 * math.sin(a)) for a in np.linspace(.25, math.pi - .25, 7)] + [(-.12, .15)]
    front = [(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    cut = [(-w / 2, 0), (-.12, 0), (-.12, .15)] + [(.12 * math.cos(a), .15 + .11 * math.sin(a)) for a in np.linspace(math.pi - .25, .25, 7)] + [(.12, .15), (.12, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]
    b.add(plate(cut, t, .001, closed=True), 'card', m @ move(0, 0, d / 2 - t))
    b.add(plate(front, t, .001, closed=True), 'card', m @ move(0, 0, -d / 2), tint=.8)
    side = [(-d / 2, 0), (d / 2, 0), (d / 2, h), (-d / 2, h)]
    for s in (-1, 1):
        b.add(plate(side, t, .001, closed=True), 'card', m @ move(s * (w / 2 - t / 2) - t / 2, 0, 0) @ turn('y', 90), tint=.92)
    b.add(box(w - .002, t, d - .002, .001, base=True), 'card', m @ move(0, t / 2, 0), tint=.7)
    for s, a in ((-1, 24), (1, 38)):                    # two flaps left standing, two folded shut
        b.add(plate([(0, 0), (d, 0), (d - .01, w * .42), (.01, w * .42)], t, .001, closed=True), 'card', m @ move(s * w / 2, h, d / 2) @ turn('y', 90) @ turn('x', -s * a - 0), tint=1.04)
    b.add(box(w - .01, t, d * .50, .001, base=True), 'card', m @ move(0, h - .004, -d * .23) @ turn('x', 3))
    g = WOOL[::-1].astype(float)                        # (this way round its squares are cut along the folds)
    nu, nv = g.shape[0] - 1, g.shape[1] - 1
    cloth(b, lambda u, v: (m @ np.r_[g[round(u * nu), round(v * nv)], 1])[:3], nu, nv, 'wool', .008)
    b.add(lathe([(-.032, 0), (-.022, .023), (0, .032), (.022, .023), (.032, 0)], 12, 'paint'), 'rail', m @ move(.17, .034, d / 2 + .10))


# ------------------------------------------------------------------ hung on a hook
def hooks(b, m, n=4, step=.17):
    w = step * (n - 1) + .16
    b.add(box(w, .085, .022, .006), 'wood', m, wear=.05)
    for x in (-w / 2 + .04, w / 2 - .04):
        b.add(nut(.010, .008), 'steel', m @ move(x, 0, .022))
    for i in range(n):
        x = (i - (n - 1) / 2) * step
        b.add(tube([(x, .018, .018), (x, .010, .070), (x, .050, .088)], .0065, 7, radius=.018), 'steel', m)
        b.add(tube([(x, -.018, .018), (x, -.035, .046), (x, -.012, .058)], .0055, 7, radius=.012), 'steel', m)


def coat(b, m, length=.82, width=.44, finish='navy', sleeves=True, seed=0, lining=None):
    """A jacket on its loop: gathered at the hook, folds opening towards the hem."""
    rings = []
    for t in np.linspace(0, 1, 13):
        y = .02 - length * t
        wide = width * (.16 + .84 * min(1, t / .16) ** .7) * (1 - .10 * max(0, t - .2)) / 2
        deep = (.045 + .055 * min(1, t / .2) + .015 * t)
        ring = []
        for k in range(28):
            a = k * math.tau / 28
            fold = 1 + (.05 + .34 * t) * math.sin(k * 7 * math.tau / 28 + seed + 1.6 * t + .5 * math.sin(t * 6)) * (.4 + .6 * abs(math.sin(a))) + .05 * t * math.sin(k * 3 * math.tau / 28 + 2 * seed)
            ring.append((wide * math.cos(a) * (1 + .07 * t * math.sin(k * 2.3 + seed)), y - .014 * math.cos(k * 4 * math.tau / 28 + seed) * t, deep * (1 + .9 * math.sin(a) * fold) + .004))
        rings.append(ring)
    b.add(loft(rings), finish, m)
    if sleeves:
        for s in (-1, 1):
            arm = []
            for t in np.linspace(0, 1, 10):
                cx, cy = s * (width * .42 + .035 * math.sin(t * 2.2) + .012 * t), -.115 - .56 * length / .82 * t
                r = .058 - .014 * t
                arm.append([(cx + r * (1 + .16 * math.sin(k * 3 + t * 9 + seed)) * math.cos(k * math.tau / 12), cy, .085 + r * .8 * math.sin(k * math.tau / 12) * (1 + .1 * math.sin(t * 14))) for k in range(12)])
            b.add(loft(arm), finish, m, tint=.95)
            b.add(loft([[(p[0] + (p[0] - s * (width * .42 + .012 + .035 * math.sin(2.2))) * .12, p[1] - dy, p[2]) for p in arm[-1]] for dy in (-.045, .006)]), lining or finish, m, tint=1.1)
    b.add(loft([[(.085 * math.cos(k * math.tau / 14) * f, .005 + dy, .060 + .045 * math.sin(k * math.tau / 14) * f) for k in range(14)] for dy, f in ((-.045, 1.25), (-.005, 1.05), (.022, .92))]), lining or finish, m, tint=1.08)


def hung(b, m, name, finish='oat', stripe=None, loop=None):
    """A towel as the cloth of towels.py has fallen. m: where the bar's middle, or the bend of the hook, is. `stripe`: colour woven in near both ends."""
    g = HUNG[name].astype(float)
    nu, nv = g.shape[0] - 1, g.shape[1] - 1
    thick = .0034
    n = np.cross(np.gradient(g, axis=0), np.gradient(g, axis=1))
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    P = np.concatenate([(g + n * thick / 2).reshape(-1, 3), (g - n * thick / 2).reshape(-1, 3)])
    size, at = (nu + 1) * (nv + 1), lambda i, j: i * (nv + 1) + j
    uv = lambda i, j, k=0: (40 + j * 3.6 + k * 300, 262 + i / nu * 236)
    made = {}
    def face(j, points, sheet_):
        end = min(j, nv - 1 - j)
        made.setdefault(stripe if stripe and end in (4, 5, 8) else finish, []).append((points, np.array(sheet_)))
    for i in range(nu):
        for j in range(nv):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            face(j, tuple(at(*k) for k in q), [uv(*k) for k in q])
            face(j, tuple(at(*k) + size for k in q)[::-1], [uv(*k, 1) for k in q][::-1])
    rim = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    for a, c in zip(rim, rim[1:] + rim[:1]):
        face(min(a[1], c[1], nv - 1), (at(*a) + size, at(*c) + size, at(*c), at(*a)), [uv(*a), uv(*c), uv(*c), uv(*a)])
    for f, rows in made.items():
        b.add((P, [q for q, _ in rows], [u for _, u in rows]), f, m)
    if loop:                                             # the tape it hangs by, over the hook
        c = g[nu // 2, 0]
        b.add(tube([c + A(-.007, -.004, 0), A(-.005, -.001, .001), A(0, loop, 0), A(.005, -.001, .001), c + A(.007, -.004, 0)], .0013, 5, radius=.004, steps=3), finish, m)


def coil(b, m, r=.15, n=5, rope=.011, finish='oat', seed=3):
    rng = np.random.default_rng(seed)
    for i in range(n):
        q = m @ move(rng.uniform(-.008, .008), -r + rng.uniform(-.012, .006), .035 + i * rope * 1.35) @ turn('x', rng.uniform(-3, 3)) @ turn('y', 90)
        b.add(torus(r + rng.uniform(-.010, .010), rope, 26, 6, 'wrap'), finish, q)
    b.add(torus(rope * 3.6, rope * .9, 14, 6, 'wrap'), finish, m @ move(0, -r * 2 + .02, .035 + n * rope * .65) @ turn('z', 0))


def strap(b, m, finish='signal', length=.72):
    """A ratchet strap doubled over its hook."""
    for s, l in ((-1, length), (1, length * .82)):
        b.add(box(.045, l, .006, .001, base=True), finish, m @ move(s * .012, -l / 2 + .03, .045 + s * .008) @ turn('z', s * 1.2), dirt=.1)
    b.add(box(.060, .10, .035, .006, base=True), 'steel', m @ move(-.012, -length + .06, .050), wear=.1)
    b.add(drum(.075, .010, .002, 8, start=-.0375), 'iron', m @ move(-.012, -length + .09, .072))


# ------------------------------------------------------------------ on the floor
def bucket(b, m, mop=True):
    b.add(lathe([(0, 0), (0, .115), (.01, .125), (.25, .155), (.262, .163), (.268, .160), (.262, .150), (.03, .118), (.03, 0)], 24, 'paint'), 'rail', m @ HOOK, dirt=.08)
    b.add((np.array([(*q[::-1], .0) for q in circle(.146, 20)])[:, [0, 2, 1]] + [0, .215, 0], [tuple(range(20))], None), 'pit', m)
    b.add(tube([(.156, .24, 0), (.17, .16, .11), (0, .10, .175), (-.17, .16, .11), (-.156, .24, 0)], .005, 6, radius=.08), 'steel', m)
    b.add(box(.17, .10, .10, .012, base=True), 'plastic', m @ move(0, .275, -.105) @ turn('x', 8), dirt=.1)


def mop(b, foot, head):
    """Handle from the floor to where it leans, strings pressed against the deck."""
    a, c = A(*foot), A(*head)
    m = along(a, c)
    b.add(drum(float(np.linalg.norm(c - a)), .0125, .004, 9, 'paint'), 'wood', m, wear=.2)
    b.add(drum(.10, .024, .006, 10, 'paint', start=.10), 'steel', m)
    rng = np.random.default_rng(5)
    top = a + unit(c - a) * .12
    for i in range(16):
        g = i * math.tau / 16 + rng.uniform(-.15, .15)
        r = rng.uniform(.10, .16)
        b.add(tube([top, a + A(r * .55 * math.cos(g), .055, r * .55 * math.sin(g)), a + A(r * math.cos(g), .012, r * math.sin(g))], .011, 5, 'wrap', radius=.04, steps=2), 'oat', dirt=.18, tint=.85)


def broom(b, foot, head):
    a, c = A(*foot), A(*head)
    m = along(a, c)
    b.add(drum(float(np.linalg.norm(c - a)) - .16, .0125, .004, 9, 'paint', start=.16), 'darkwood', m, wear=.2)
    b.add(box(.06, .055, .26, .012, base=True), 'wood', m @ move(.175, 0, 0))
    b.add(loft([[(x, y * f, z * f2) for y, z in ((-.022, -.125), (.022, -.125), (.022, .125), (-.022, .125))] for x, f, f2 in ((.15, 1, 1), (.08, 1.25, 1.03), (0, 1.55, 1.08))], band='wrap'), 'soil', m, tint=1.5)


def tins(b, m, plants, seed=1):
    """Seedlings from the grow rack in old ration tins."""
    rng = np.random.default_rng(seed)
    for i, (x, r, h, tall, leaves) in enumerate(plants):
        q = m @ at(x, 0, rng.uniform(-.02, .02), rng.uniform(0, 90))
        b.add(lathe([(0, 0), (0, r), (.004, r * 1.02), (h * .3, r), (h * .34, r * .985), (h * .38, r), (h * .6, r), (h * .64, r * .985), (h * .68, r), (h, r * 1.02), (h, r * .94), (h - .02, r * .93), (h - .02, 0)], 20, 'metal' if i % 2 else 'paint'), 'steel' if i % 2 else ('signal', 'teal', 'ochre')[i // 2 % 3], q @ HOOK, wear=.1)
        b.add((np.array([(p[0], h - .018, -p[1]) for p in circle(r * .94, 14)]), [tuple(range(14))], None), 'soil', q)
        plant(b, q @ move(0, h - .02, 0), tall, leaves, rng)


def plant(b, m, tall, leaves, rng):
    stems = max(1, leaves // 9)
    for s in range(stems):
        lean = rng.uniform(-.22, .22, 2) * tall
        path = [A(0, 0, 0), A(lean[0] * .3, tall * .5, lean[1] * .3), A(lean[0], tall * rng.uniform(.85, 1.05), lean[1])]
        b.add(tube(path, .0035, 5, 'paint', radius=.05, steps=2), 'leaf', m, tint=.8)
        for k in range(leaves // stems):
            t = .25 + .75 * k / max(1, leaves // stems - 1)
            p = path[0] + (path[1] - path[0]) * t * 2 if t < .5 else path[1] + (path[2] - path[1]) * (t * 2 - 1)
            yaw, size = rng.uniform(0, 360), rng.uniform(.044, .078) * (1.15 - .5 * t)
            q = m @ move(*p) @ turn('y', yaw) @ turn('z', rng.uniform(5, 40))
            leaf = np.array([(0, 0, 0), (size * .7, .006, size * .42), (size * 1.7, -size * .22, 0), (size * .7, .006, -size * .42), (size * .8, -size * .10, 0)])
            b.add((np.r_[leaf, leaf - [0, .0012, 0]], [(0, 1, 4), (1, 2, 4), (0, 4, 3), (4, 2, 3), (6, 5, 9), (7, 6, 9), (9, 5, 8), (7, 9, 8)], None), 'leaf', q, tint=float(rng.uniform(.85, 1.25)))


def toolbox(b, m, finish='signal'):
    w, h, d = .46, .19, .22
    b.add(box(w, h, d, .008, base=True), finish, m @ move(0, h / 2, 0), wear=.22, dirt=.08)
    b.add(loft([[(x, y, z) for y, z in ((h + .004, -d / 2), (h + .004, d / 2), (h + .045, d / 2 - .012), (h + .075, .035), (h + .075, -.035), (h + .045, -d / 2 + .012))] for x in (-w / 2, 0, w / 2)]), finish, m, wear=.22)
    b.add(tube([(-.11, h + .072, 0), (-.11, h + .112, 0), (.11, h + .112, 0), (.11, h + .072, 0)], .009, 8, radius=.02), 'steel', m)
    for x in (-.14, .14):
        b.add(box(.040, .062, .012, .004, base=True), 'steel', m @ move(x, h + .002, d / 2 + .004), wear=.1)


def bottle(b, m, h=1.02, r=.092, finish='teal'):
    b.add(lathe([(0, 0), (0, r * .9), (.02, r), (h * .80, r), (h * .87, r * .84), (h * .92, r * .42), (h * .94, r * .36), (h * .94, 0)], 22, 'paint'), finish, m @ HOOK, wear=.14, dirt=.05)
    b.add(lathe([(h * .93, 0), (h * .93, .022), (h * .985, .022), (h * .985, 0)], 10), 'copper', m @ HOOK)
    b.add(lathe([(h * .90, r * .46), (h * .90, r * .58), (h * 1.01, r * .58), (h * 1.01, r * .46)], 14, arc=(20, 340)), 'steel', m @ HOOK)
    b.add(drum(.045, .008, .001, 8, start=h * .97), 'bright', m @ HOOK)
    b.add(drum(.012, .024, .003, 12, start=h * .995), 'signal', m @ HOOK)


def books(b, m, seed=2, n=5):
    rng = np.random.default_rng(seed)
    y = 0
    for i in range(n):
        w, t, d = rng.uniform(.13, .20), rng.uniform(.018, .040), rng.uniform(.19, .26)
        q = m @ at(rng.uniform(-.01, .01), y + t / 2, 0, rng.uniform(-14, 14))
        b.add(box(d, t, w, .002, base=True), ('wool', 'navy', 'khaki', 'teal', 'signal', 'darkwood')[int(rng.integers(6))], q)
        b.add(box(d - .008, t - .007, w - .004, .001, base=True), 'paper', q @ move(0, 0, .0045))
        y += t - .002
    return y


def mug(b, m, finish='cream'):
    b.add(lathe([(0, 0), (0, .036), (.004, .040), (.092, .041), (.094, .038), (.012, .036), (.012, 0)], 20, 'paint'), finish, m @ HOOK)
    b.add((np.array([(p[0], .078, -p[1]) for p in circle(.037, 14)]), [tuple(range(14))], None), 'soil', m)
    b.add(tube([(.038, .075, 0), (.070, .070, 0), (.070, .028, 0), (.038, .022, 0)], .005, 7, 'paint', radius=.018), finish, m)


def cushion(b, m, w=.40, t=.075, finish='wool'):
    rings = [[(w / 2 * f * math.copysign(abs(math.cos(a)) ** .45, math.cos(a)), y, w / 2 * f * math.copysign(abs(math.sin(a)) ** .45, math.sin(a))) for a in np.linspace(0, math.tau, 24, endpoint=False)] for y, f in ((0, .82), (t * .2, .97), (t * .5, 1.), (t * .8, .96), (t, .78), (t * 1.05, .35))]
    b.add(loft(rings), finish, m)


def boombox(b, m):
    w, h, d = .52, .25, .13
    b.add(box(w, h, d, .012, base=True), 'grey', m @ move(0, h / 2, 0), wear=.12, dirt=.04, tint=.55)
    for s in (-1, 1):
        q = m @ move(s * .165, .105, d / 2)
        b.add(lathe([(0, .088), (.008, .088), (.008, .076), (-.018, .040), (-.018, .022), (-.006, .018), (-.004, 0)][::-1], 24, 'metal'), 'steel', q @ UP)
        b.add(lathe([(.0015, .074), (-.014, .030), (-.014, 0)][::-1], 20, 'paint'), 'pit', q @ UP)
    b.add(box(.12, .085, .010, .004, base=True), 'black', m @ move(0, .085, d / 2 + .004))
    b.add(box(.10, .040, .004, .002, base=True), 'glass', m @ move(0, .092, d / 2 + .010))
    b.add(box(.46, .030, .006, .002, base=True), 'cream', m @ move(0, .222, d / 2 + .002))
    for k in range(6):
        b.add(box(.016, .012, .012, .002, base=True), 'steel', m @ move(-.050 + k * .020, .146, d / 2 + .006))
    for x in (-.20, -.165, .165, .20):
        b.add(drum(.012, .010, .002, 10), 'steel', m @ move(x, .196, d / 2) @ UP)
    b.add(tube([(-.21, h - .01, 0), (-.21, h + .055, 0), (.21, h + .055, 0), (.21, h - .01, 0)], .009, 8, 'paint', radius=.022), 'black', m)
    b.add(tube([(.22, h, -.04), (.34, h + .36, -.06)], .0026, 5), 'bright', m)


def guitar(b, m):
    """Leaning: foot of the body at the origin, neck up, face to m's z."""
    side = [(0, 0), (.10, .008), (.165, .055), (.190, .125), (.180, .195), (.140, .250), (.118, .285), (.122, .325), (.142, .370), (.140, .425), (.105, .470), (.045, .488), (0, .490)]
    path = [A(*p) for p in side]
    dense = []
    for i in range(len(path) - 1):
        p0, p1, p2, p3 = path[max(i - 1, 0)], path[i], path[i + 1], path[min(i + 2, len(path) - 1)]
        for t in (0, .5):
            dense.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    body = [tuple(p) for p in dense] + [(0, .490)] + [(-p[0], p[1]) for p in dense[:0:-1]]
    hole = circle(.050, 20, (0, .335))
    b.add(plate(body, .095, .004, closed=True), 'darkwood', m, wear=.05)
    b.add(plate(inset(body, .004), .004, .001, holes=[hole]), 'wood', m @ move(0, 0, .095), tint=1.25)
    b.add((np.array([(x, y, .0958) for x, y in circle(.049, 20, (0, .335))]), [tuple(range(20))], None), 'black', m)
    b.add(torus(.056, .0035, 24, 5, 'paint'), 'cream', m @ move(0, .335, .099) @ UP)
    b.add(box(.15, .026, .010, .003), 'darkwood', m @ move(0, .135, .099))
    b.add(plate([(-.027, .30), (.027, .30), (.022, .845), (-.022, .845)], .020, .003, closed=True), 'darkwood', m @ move(0, 0, .094))
    b.add(plate([(-.018, .48), (.018, .48), (.016, .85), (-.016, .85)], .03, .006, closed=True), 'wood', m @ move(0, 0, .070))
    b.add(plate([(-.022, .84), (.022, .84), (.036, .87), (.036, .99), (.012, 1.0), (-.012, 1.0), (-.036, .99), (-.036, .87)], .016, .003, closed=True), 'darkwood', m @ move(0, 0, .088))
    for k in range(10):
        y = .845 - .62 * (1 - 2 ** (-(k + 1) / 12))
        b.add(box(.046, .003, .002, .0005), 'bright', m @ move(0, y, .114))
    for i in range(6):
        x = (i - 2.5) / 2.5
        b.add(tube([(x * .026, .14, .110), (x * .017, .845, .1165)], .0011, 3, caps=False), 'bright', m)
        s = 1 if i > 2 else -1
        b.add(box(.018, .012, .010, .003, base=True), 'cream', m @ move(s * .048, .885 + (i % 3) * .036, .096))


def board(b, m, w=.86, h=.56, face='cork', papers=(), pins=True):
    """Notice board: frame, face, sheets pinned a little crooked. The writing is drawn by stair-tower-signs.js."""
    b.add(box(w, h, .012, .002), face, m, dirt=-.25, tint=1.12)
    for x, y, a, c in ((0, h / 2, w + .036, .030), (0, -h / 2, w + .036, .030), (-w / 2, 0, .030, h), (w / 2, 0, .030, h)):
        b.add(box(a, c, .024, .004), 'wood', m @ move(x, y, 0), wear=.05)
    for x, y, pw, ph, angle, finish in papers:
        q = m @ move(x, y, .0125) @ turn('z', angle)
        b.add(box(pw, ph, .0012, .0003), finish, q)
        if pins:
            b.add(lathe([(0, .003), (.006, .004), (.009, .006), (.011, 0)], 8, 'paint'), 'signal' if (x * 97) % 2 < 1 else 'teal', q @ move(0, ph / 2 - .014, .001) @ UP)


def trolley(b, m):
    """Sack truck: bent frame, two wheels, toe plate; folded flat against the wall."""
    b.add(tube([(-.17, .10, 0), (-.17, 1.16, 0), (-.12, 1.24, .03), (.12, 1.24, .03), (.17, 1.16, 0), (.17, .10, 0)], .015, 10, 'paint', radius=.05), 'signal', m, wear=.22)
    for y in (.16, .42, .70, .98):
        b.add(tube([(-.17, y, 0), (.17, y, 0)], .011, 8, 'paint', caps=False), 'signal', m, wear=.15)
    b.add(box(.40, .008, .20, .002, base=True), 'steel', m @ move(0, .055, .10), wear=.2)
    b.add(box(.36, .12, .008, .002, base=True), 'steel', m @ move(0, .11, .004), wear=.2)
    b.add(drum(.46, .010, .002, 8, start=-.23), 'steel', m @ move(0, .115, -.05))
    for s in (-1, 1):
        q = m @ move(s * .215, .115, -.05)
        b.add(torus(.086, .029, 24, 8, 'cable'), 'rubber', q, dirt=.1)
        b.add(drum(.05, .066, .008, 16, start=-.025), 'grey', q)
        b.add(tube([(s * .17, .30, 0), (s * .17, .115, -.05)], .010, 7, caps=False), 'steel', m)


def matroll(b, m, r=.062, w=.58, finish='teal'):
    b.add(drum(w, r, .006, 20, 'paint', start=-w / 2), finish, m @ move(0, r, 0))
    for s in (-1, 1):
        for k in range(4):
            b.add(torus(r * (.25 + .2 * k), .0022, 18, 4, 'paint'), 'pit', m @ move(s * (w / 2 + .0005), r, 0))
        b.add(torus(r + .001, .006, 20, 5, 'paint'), 'black', m @ move(s * w * .28, r, 0))


def dumbbell(b, m, r=.062):
    b.add(drum(.36, .015, .002, 10, start=-.18), 'bright', m @ move(0, r, 0))
    for s in (-1, 1):
        for k, (x, f) in enumerate(((.090, 1.), (.124, .82))):
            b.add(drum(.030, r * f, .005, 18, 'paint', start=s * x - .015), 'dark', m @ move(0, r, 0), wear=.25)


def kettlebell(b, m, r=.095):
    b.add(lathe([(0, 0), (0, r * .62), (.012, r * .80), (r * .9, r), (r * 1.55, r * .74), (r * 1.8, r * .40), (r * 1.84, 0)], 20, 'paint'), 'dark', m @ HOOK, wear=.2)
    b.add(tube([(-r * .45, r * 1.60, 0), (-r * .62, r * 2.35, 0), (r * .62, r * 2.35, 0), (r * .45, r * 1.60, 0)], .014, 9, 'paint', radius=.035), 'dark', m, wear=.35)


def stool(b, m, finish='signal'):
    b.add(lathe([(.44, 0), (.44, .15), (.448, .165), (.462, .165), (.468, .150), (.460, .02), (.460, 0)], 24, 'paint'), finish, m @ HOOK, wear=.28)
    for k in range(4):
        a = math.radians(45 + k * 90)
        c, s = math.cos(a), math.sin(a)
        b.add(tube([(.125 * c, .445, .125 * s), (.185 * c, .0, .185 * s)], .012, 8, 'paint'), 'frame', m, wear=.15)
        d = math.radians(135 + k * 90)
        b.add(tube([(.160 * c, .20, .160 * s), (.160 * math.cos(d), .20, .160 * math.sin(d))], .008, 6, caps=False), 'steel', m)


def hosereel(b, m):
    """Fire hose on its drum: bracket to the wall, valve below, nozzle hooked at the side."""
    b.add(box(.14, .30, .018, .006), 'frame', m)
    b.add(drum(.222, .030, .004, 12), 'iron', m @ UP)
    q = m @ move(0, 0, .075)
    b.add(lathe([(0, .10), (0, .265), (.010, .275), (.014, .265), (.014, .11), (.125, .11), (.125, .265), (.129, .275), (.139, .265), (.139, .035), (.139, 0)], 32, 'paint'), 'signal', q @ UP, wear=.12)
    for i in range(4):
        for j in range(2):
            b.add(torus(.150 + j * .036, .0165, 32, 7, 'cable'), 'rubber', q @ move(0, 0, .034 + i * .026 - (j % 2) * .004) @ UP, tint=1.6)
    for k in range(5):
        a = k * math.tau / 5
        b.add(plate(circle(.026, 10, (.17 * math.cos(a), .17 * math.sin(a))), .0012, .0002), 'pit', q @ move(0, 0, .1392))
    b.add(tube([(.185, -.05, .10), (.24, -.22, .10), (.20, -.40, .05), (.17, -.30, .05)], .0155, 8, 'cable', radius=.07), 'rubber', m, tint=1.6)
    b.add(lathe([(0, .017), (.05, .017), (.06, .023), (.11, .013), (.15, .019), (.15, 0)], 12), 'copper', m @ move(.17, -.33, .05) @ HOOK)


# ------------------------------------------------------------------ where it all goes
def left(tower):
    """Beside the galley and the grow rack: a stairwell people live in."""
    b = Body('dressLeft', FINE, 21)
    rear, outer, WALL, OUT, DECK, MID, XL = tower.rear, tower.outer, tower.WALL, tower.OUT, tower.DECK, tower.MID, tower.XL
    # LEVEL 3, under the landing: the galley's overflow, and the box nobody may throw away.
    crate(b, at(-17.27, 0, -.42, 88), .60, .34, .42, 'plastic')
    crate(b, at(-17.29, .352, -.40, 93), .60, .34, .42, 'sage')
    crate(b, at(-17.24, 0, .24, 90), .56, .30, .40, 'khaki', lid=False)
    for i, (dx, dz) in enumerate(((-.10, -.13), (-.10, .02), (.07, -.10), (.06, .06), (-.08, .15), (.08, .19))):
        barrel(b, at(-17.24 + dx, .08, .24 + dz), .055, .25, ('oat', 'signal', 'ochre', 'steel', 'teal', 'oat')[i])
    barrel(b, at(-17.33, 0, .86), .20, .60, 'teal')
    barrel(b, at(-17.36, 0, 1.32), .20, .60, 'teal')
    barrel(b, at(-16.97, 0, 1.06), .15, .40, 'oat')
    carton(b, at(-16.62, 0, 1.72, 14))
    hooks(b, rear(-15.54, 1.60), 3, .20)
    coat(b, rear(-15.68, 1.64, .03), .80, .40, 'navy', seed=.4, lining='wool')
    hung(b, rear(-15.34, 1.614, .068), 'stairs', loop=.0075)
    bucket(b, at(-14.98, 0, -1.33, 20))
    mop(b, (-14.86, .0, -1.24), (-14.80, 1.42, WALL + .03))
    broom(b, (-15.20, .0, -1.40), (-15.20, 1.30, WALL + .03))
    # First landing: the quiet corner, with the best echo on board.
    y = MID
    lean = move(-17.26, y + .004, -1.16) @ turn('y', 45) @ turn('x', -9)
    guitar(b, lean)
    crate(b, at(-17.36, y, 1.92, 90), .52, .33, .40, 'khaki')
    cushion(b, at(-17.36, y + .350, 1.92, 4), .39)
    top = books(b, at(-17.40, y, 1.36, 80), 4, 6)
    mug(b, at(-17.39, y + top, 1.38, 200))
    board(b, outer(.52, y + 1.44, .024), .92, .58, 'cork', NOTICES)
    # LEVEL 2, the ledge behind the arriving stair: seedlings under the tube light.
    y = DECK
    tins(b, at(-15.30, y, -1.40), [(-.62, .050, .105, .20, 18), (-.44, .062, .12, .30, 27), (-.24, .048, .10, .16, 14), (-.02, .066, .13, .36, 36), (.20, .050, .105, .22, 18), (.42, .058, .115, .28, 27)], 3)
    toolbox(b, at(-16.62, y, -1.37, 3), 'signal')
    coil(b, rear(-14.83, y + .72, .02), .13, 5, .011, 'oat')
    b.add(tube([(0, .0, -.01), (0, -.01, .09), (0, .03, .10)], .008, 7, radius=.02), 'steel', rear(-14.83, y + .70))
    # Second landing: music, and the thing that got too big for the grow rack.
    y = DECK + MID
    b.add(lathe([(0, 0), (0, .135), (.012, .145), (.26, .175), (.275, .182), (.282, .175), (.262, .160), (.24, 0)], 24, 'paint'), 'plastic', at(-17.28, y, -1.16) @ HOOK, wear=.1)
    b.add((np.array([(p[0], .245, -p[1]) for p in circle(.160, 18)]), [tuple(range(18))], None), 'soil', at(-17.28, y, -1.16))
    rng = np.random.default_rng(8)
    for k in range(5):
        plant(b, at(-17.28 + rng.uniform(-.06, .06), y + .24, -1.16 + rng.uniform(-.06, .06)), rng.uniform(.65, 1.05), 27, rng)
    b.add(tube([(-17.28, y + .20, -1.18), (-17.30, y + 1.18, -1.22)], .008, 6, 'paint'), 'wood')
    crate(b, at(-17.36, y, 1.90, 90), .56, .34, .40, 'sage')
    boombox(b, at(-17.38, y + .361, 1.90, 90))
    board(b, outer(.52, y + 1.44, .024), .92, .58, 'cream', LAPS, pins=False)
    # LEVEL 1: spare line and tools at the door to work.
    y = 2 * DECK
    coil(b, rear(-14.86, y + .72, .02), .13, 6, .012, 'signal', 9)
    b.add(tube([(0, .0, -.01), (0, -.01, .09), (0, .03, .10)], .008, 7, radius=.02), 'steel', rear(-14.86, y + .70))
    toolbox(b, at(-15.62, y, -1.37, -4), 'teal')
    crate(b, at(-16.42, y, -1.37, 2), .50, .28, .34, 'plastic')
    return b


def right(tower):
    """Beside the cargo bay and the exercise corner: a stairwell people work in."""
    b = Body('dressRight', FINE, 22)
    rear, outer, WALL, OUT, DECK, MID = tower.rear, tower.outer, tower.WALL, tower.OUT, tower.DECK, tower.MID
    # LEVEL 3, under the landing: cargo waiting for its place.
    case(b, at(-17.24, 0, -.30, 90), .74, .36, .48, 'khaki')
    case(b, at(-17.26, .362, -.26, 94), .66, .30, .44, 'grey')
    crate(b, at(-17.27, .664, -.28, 88), .52, .26, .38, 'sage')
    for k, z in enumerate((.62, .84, 1.06)):
        bottle(b, at(-17.50, 0, z), 1.02, .092, ('teal', 'teal', 'ochre')[k])
    b.add(tube([(OUT, .74, .50), (-17.39, .74, .50), (-17.39, .74, 1.18), (OUT, .74, 1.18)], .007, 6, 'metal', radius=.05), 'steel')
    for z in (.50, 1.18):
        b.add(box(.05, .06, .012, .003), 'steel', outer(z, .74, .012))
    case(b, at(-16.72, 0, 1.70, 8), .60, .30, .40, 'signal')
    trolley(b, at(-15.22, .0, -1.40, 0) @ turn('x', -7))
    hooks(b, rear(-15.62, 1.60), 3, .15)
    strap(b, rear(-15.77, 1.62, .03), 'signal', .74)
    strap(b, rear(-15.62, 1.62, .03), 'ochre', .62)
    # The landing: stairs are the longest run on board, and this is where they stretch.
    y = MID
    matroll(b, at(-17.34, y, -.95, 62), .066, .60, 'wool')
    matroll(b, at(-17.44, y, -1.08, 62), .060, .60, 'teal')
    kettlebell(b, at(-17.40, y, -.34, 20))
    dumbbell(b, at(-17.42, y, 1.42, 80))
    dumbbell(b, at(-17.27, y, 1.46, 96))
    stool(b, at(-17.38, y, 1.98))
    towel_ = at(-17.38, y + .478, 1.98)
    cloth(b, lambda u, v: (towel_ @ np.r_[(u - .5) * .24, .004 + .006 * math.sin(u * 9) * math.sin(v * 7) - max(0, abs(v - .5) - .30) * 1.1, (v - .5) * .50 * (1 - max(0, abs(v - .5) - .30) * .9), 1])[:3], 8, 14, 'oat', .007)
    board(b, outer(.52, y + 1.44, .024), .92, .58, 'cream', LAPS, pins=False)
    # LEVEL 2: fire hose where everyone can reach it from the lounge.
    y = DECK
    hosereel(b, rear(-15.00, y + .52, .0))
    for i, (x, f) in enumerate(((-17.0, 'khaki'), (-16.45, 'plastic'))):
        crate(b, at(x, y, -1.37, 2 - 5 * i), .50, .28, .34, f)
    return b


# x, y, width, height, angle, finish — the same list is written on by stair-tower-signs.js
NOTICES = [(-.31, .10, .21, .29, 2.0, 'paper'), (-.06, .13, .19, .24, -3.0, 'paper'), (-.09, -.15, .16, .13, 4.0, 'oat'), (.17, .16, .15, .18, 3.0, 'cream'), (.33, .05, .13, .16, -5.0, 'cream'), (.17, -.12, .21, .15, -2.0, 'paper'), (-.34, -.18, .12, .10, -6.0, 'ochre')]
LAPS = []


def bodies(tower):
    return [left(tower), right(tower)]
