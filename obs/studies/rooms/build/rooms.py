"""Fittings and furniture of the single rooms, one body each. Metres, y up, the viewer at +z.

This file: the lounge console, and what every piece needs for its bake and its check. cabinets.py, machines.py, kitchen.py: the rest.
"""
import math
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../stair-tower/build'))
import shop
import tower
from kit import A, box, circle, drum, frame, lathe, move, nut, plate, rect, torus, tube, turn
from shop import FINE, UP, Body, loft, panel, rope
from tower import rivets, span
shop.kit.FINISH.update(case=(0x9d9886, 0, .58, .16, .10), shell=(0x596059, .05, .52, .14, .10), bezel=(0x2a2f2c, .05, .50, .12, .08), key=(0xb9b39c, 0, .52, .10, .10), keydark=(0x4b514c, 0, .55, .10, .10), wine=(0x55201a, 0, .56, .30, .20), hull2=(0x5b5a50, .10, .62, .36, .30))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
import joinery                                          # noqa: E402  (its finishes come after these)
REACH = .5
HAB = 3.392

# Lounge console: centre on the wall, and the three screens let into it (x, y from the centre, width, height).
# src/obs/room-plates.js lays the lit pictures into the same openings.
CONSOLE = (4.06, HAB + 1.52, -1.335)
SCREENS = ((-.215, .225, .640, .392), (.445, .345, .250, .153), (.445, .110, .250, .153))


def hood(b, m, x, y, w, h, deep, rim, finish='shell'):
    """Picture tube in its housing: sloped cheeks from the wall plate out to a rolled frame, a dark reveal down to the glass."""
    q = m @ move(x, y, 0)
    a, c = (w + 2 * rim + .07, h + 2 * rim + .07), (w + 2 * rim, h + 2 * rim)
    ring = lambda s, z, cut=.02: [(px, py, z) for px, py in rect(s[0], s[1], cut)]
    b.add(loft([ring(a, -.004, .03), ring(a, .018, .03), ring(c, deep - .012, .03)], closed=False), finish, q, wear=.05)
    b.add(plate(rect(c[0], c[1], .03), .016, min(.006, (rim - .015) * .28), holes=[rect(w + .030, h + .030, .025)]), finish, q @ move(0, 0, deep - .014), wear=.12)
    inner = [ring((w + .030, h + .030), deep - .004, .025), ring((w + .002, h + .002), deep - .036, .012)]
    P, F, _ = loft(inner, closed=False)
    b.add((P, [f[::-1] for f in F], None), 'bezel', q)
    b.add(box(w + .012, h + .012, deep - .036, .002, base=True), 'black', q @ move(0, 0, (deep - .042) / 2 - .003))
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(nut(.0085, .006), 'steel', q @ move(sx * (c[0] / 2 - .018), sy * (c[1] / 2 - .018), deep + .002))


def handset(b, m):
    """Intercom receiver on its cradle, cord hanging in coils."""
    b.add(box(.115, .30, .030, .010), 'shell', m, wear=.15)
    for y in (-.085, .085):
        b.add(box(.080, .030, .034, .008), 'bezel', m @ move(0, y, .028), wear=.2)
    rings = []
    for t in np.linspace(-1, 1, 15):
        thick = .020 + .014 * abs(t) ** 5
        rings.append([(.024 * (1 + .55 * abs(t) ** 6) * math.cos(k * math.tau / 12), t * .125, .086 - .030 * abs(t) ** 4 + thick * math.sin(k * math.tau / 12)) for k in range(12)])
    b.add(loft(rings), 'bezel', m, wear=.12)
    for y in (-.108, .108):
        b.add(lathe([(0, 0), (0, .031), (.016, .033), (.024, .028), (.024, 0)][::1], 16, 'paint'), 'bezel', m @ move(0, y, .066) @ turn('y', 90))
    pts = []
    for k in range(150):
        t = k / 149
        cx, cy = -.115 * t + .010 * math.sin(t * math.tau), -.142 - .24 * (1 - abs(2 * t - 1) ** 2.4)
        a = t * math.tau * 26
        pts.append((cx + .011 * math.cos(a), cy + .004 * math.sin(a), .024 + .020 * math.sin(math.pi * t) + .011 * math.sin(a)))
    b.add(rope(pts, .0032, 5), 'bezel', m)


def console(b):
    x0, y0, z0 = CONSOLE
    m = frame((x0, y0, z0), (1, 0, 0), (0, 0, 1))
    w, h = 1.36, 1.26
    b.add(box(w - .05, h - .05, .262, .012, base=True), 'hull2', m @ move(0, 0, -.140), wear=.10)       # case back to the wall lining
    face = [rect(.30, .10, .012, (-.42, -.515)), rect(.30, .10, .012, (-.05, -.515))]
    panel(b, m, rect(w, h), .016, -.012, 'case', face, corner=.03, edge=.008, cell=.30, wear=.02, rim=.40)
    rivets(b, m @ move(0, 0, .016), [(s * (w / 2 - .024), -h / 2 + .05 + (h - .10) * k / 7) for k in range(8) for s in (-1, 1)] + [(-w / 2 + .14 + (w - .28) * k / 6, s * (h / 2 - .022)) for k in range(7) for s in (-1, 1)], .009)
    for hole in face:                                   # cooling slots at the foot
        cx, cy = np.mean(hole, 0)
        b.add(box(.31, .11, .004, .001), 'black', m @ move(cx, cy, -.0085))
        for k in range(5):
            b.add(box(.295, .017, .003, .001), 'hull2', m @ move(cx, cy - .040 + k * .020, .004) @ turn('x', 40))
    (mx, my, mw, mh), *small = SCREENS
    hood(b, m @ move(0, 0, .014), mx, my, mw, mh, .150, .048)
    for sx, sy, sw, sh in small:
        hood(b, m @ move(0, 0, .014), sx, sy, sw, sh, .085, .034, 'bezel')
    # Sloped key deck across the whole width, on two cheeks.
    d = m @ move(0, -.235, .016)
    tilt = d @ move(0, 0, .072) @ turn('x', -52)
    prof = [(-.090, 0), (.075, 0), (.075, .012), (-.012, .160), (-.090, .118)]
    P = [[(sx, py, pz) for py, pz in prof] for sx in np.linspace(-.63, .63, 5)]
    b.add(loft(P), 'shell', d, wear=.07)
    s, e = A(0, .075, .012), A(0, -.012, .160)
    run = e - s
    n = np.cross(A(1, 0, 0), run)
    n = n / np.linalg.norm(n)
    n = n if n[2] > 0 else -n
    o = (d @ np.r_[(s + e) / 2, 1])[:3]
    k_ = frame(o, (1, 0, 0), n)                         # x right, y up the slope, z off it
    up = -1 if k_[1, 1] < 0 else 1
    b.add(box(1.215, .150, .004, .001), 'bezel', k_ @ move(0, 0, -.001), wear=.1)
    for r, (y, count, size, start) in enumerate(((.042, 14, .030, -.575), (.004, 14, .030, -.565), (-.034, 13, .030, -.555))):
        for k in range(count):
            wide = size * (2.1 if (r, k) in ((2, 5), (1, 13)) else 1)
            finish = 'signal' if (r, k) == (0, 13) else 'ochre' if (r, k) in ((0, 12), (2, 0)) else 'teal' if (r, k) in ((1, 0), (2, 12)) else 'keydark' if k in (3, 7, 10) and r == 0 else 'key'
            x = start + k * .040 + (.018 if (r, k) == (2, 5) else 0) + (.040 * .9 if r == 2 and k > 5 else 0)
            b.add(box(wide, .029, .015, .004), finish, k_ @ move(x, y * up, .003), wear=.05)
    ball = k_ @ move(.150, .004, .002)
    b.add(torus(.036, .006, 22, 6, 'paint'), 'shell', ball @ UP)
    b.add(lathe([(-.012, .030), (.004, .029), (.016, .022), (.023, .012), (.026, 0)], 18, 'paint'), 'wine', ball @ UP)
    for k in range(3):                                  # guarded toggles
        q = k_ @ move(.270 + k * .058, .018 * up, .003)
        b.add(lathe([(0, .012), (.004, .012), (.006, .006), (.030, .0036), (.034, 0)], 9), 'bright', q @ turn('x', (-16, 14, -16)[k]) @ UP)
        for dx in (-.020, .020):
            b.add(tube([(dx, -.026, 0), (dx, -.020, .024), (dx, .020, .024), (dx, .026, 0)], .0026, 5, radius=.008, steps=2), 'signal' if k == 1 else 'steel', q)
    for k in range(3):                                  # ribbed knobs
        q = k_ @ move(.460 + k * .062, .012 * up, .002)
        b.add(lathe([(0, .025), (.004, .025), (.006, .020), (.022, .018), (.025, .014), (.025, 0)], 14, 'fins'), 'bezel', q @ UP, wear=.15)
        b.add(box(.003, .016, .002, .0005), 'cream', q @ turn('z', (-40, 25, 80)[k]) @ move(0, .008, .025))
    # Speaker, breakers and the handset below the deck.
    q = m @ move(.265, -.500, .016)
    b.add(lathe([(-.002, .070), (.006, .070), (.009, .064), (.004, .060), (.004, 0)], 26), 'steel', q @ UP, wear=.1)
    for r, count in ((0, 1), (.018, 6), (.036, 12), (.052, 18)):
        for k in range(count):
            a = k * math.tau / count
            b.add((np.array([(r * math.cos(a) + px, r * math.sin(a) + py, .0052) for px, py in circle(.0055, 7)]), [tuple(range(7))], None), 'black', q)
    handset(b, m @ move(.535, -.475, .016))
    for k in range(4):
        q = m @ move(-.555 + k * .050, -.408, .016)
        b.add(box(.036, .052, .012, .003), 'bezel', q)
        b.add(box(.018, .024, .014, .003), 'key' if k != 2 else 'ochre', q @ move(0, .006 if k != 2 else -.006, .008))
    # Two conduits up behind the service lines, and a lead to the small tubes.
    for dx, r in ((-.42, .020), (-.34, .014)):
        b.add(tube([(x0 + dx, y0 + h / 2 - .02, z0 - .05), (x0 + dx, y0 + 1.03, z0 - .05), (x0 + dx, y0 + 1.03, z0 - .30)], r, 9, radius=.06, steps=4, caps=False), 'steel')
        b.add(lathe([(0, r * 1.7), (.022, r * 1.7), (.028, r * 1.2), (.028, 0)], 10), 'girder', move(x0 + dx, y0 + h / 2 - .008, z0 - .05) @ turn('z', 90))
    b.add(box(.15, .030, .060, .004), 'girder', move(x0 - .38, y0 + .90, z0 - .09), wear=.1)
    # Notes somebody taped to the hood, a pencil on a string.
    b.add(box(.074, .074, .0010, .0003), 'ochre', m @ move(mx - .285, my + mh / 2 + .048, .166) @ turn('z', 4))
    b.add(box(.115, .080, .0010, .0003), 'paper', m @ move(.435, -.085, .017) @ turn('z', -3))
    b.add(tube([(.615, .02, .020), (.618, -.06, .028), (.612, -.125, .026)], .0014, 4, caps=False), 'oat', m)
    b.add(drum(.12, .0042, .001, 7, 'paint'), 'ochre', m @ move(.612, -.125, .026) @ turn('z', -86))


MODULES = ('cabinets', 'machines', 'kitchen', 'garden', 'seats', 'cargo')


def bodies(modules=MODULES):
    import importlib
    b = Body('loungeConsole', FINE, 61)
    console(b)
    out = [piece for name in modules for piece in importlib.import_module(name).bodies()]
    for piece in out:                                   # lived with, not neglected: paint goes at the edges only
        piece.wear = [w * .5 for w in piece.wear]
    return [b, *out]


# How dark the corners get. What is wiped every day keeps cleaner corners than what stands in a drip tray.
WIPED = ('locker', 'water', 'wash', 'med', 'galley', 'bunk', 'pilot', 'ash', 'seat', 'headset', 'jacket', 'bike', 'switch', 'cabinet', 'parts')


def shaded(name, value):
    if name == 'loungeConsole':
        return value ** .62
    return .36 + .64 * value ** .50 if name.startswith(WIPED) else .18 + .82 * value ** .58


# Drawn round their own foot: placed (or moved about) by src/obs/furniture.js. With where the first of each stands.
LOCAL = dict(washDoor=(-10.855, HAB, -1.72), washFrame=(-10.12, HAB, 0), medFeet=(4.664, 2 * HAB, -.22), medCouch=(4.664, 2 * HAB, -.22), supplyDoor=(8.17, 0, -1.67),
             incinerator=(-12.10, 0, -.39), incineratorDoor=(-12.10, .245, .076), pilotDesk=(-8.57, 2 * HAB, 0), bunkBase=(-4.18, HAB, 0), bunkBed=(-4.18, HAB, 0), galley=(-10.05, 0, 0),
             growRack=(-6.93, 0, 0), cableDrop=(4.98, HAB, -1.606), cableDropChase=(7.86, 0, -1.869),
             pilotSeat=(-8.57, 2 * HAB, .80), seatBase=(-8.57, 2 * HAB, .80), headset=(-8.57, 2 * HAB, .80), jacket=(-8.57, 2 * HAB, .80),
             bikeFrame=(3.08, 0, .30), bikeWheel=(3.08, .38, .96), bikeCrank=(3.08, .43, .62), bikePedal=(3.22, .43, .775),
             hoist=(11.36, 0, 2.86), switchBus=(-5.74, 2 * HAB + 2.23, -1.605), switchDoor=(-3.63, 2 * HAB + 1.90, -1.605), switchDimmer=(1.06, 2 * HAB + 2.22, -1.605),
             switchCabin=(-6.00, HAB + 1.45, -1.869), switchPump=(7.47, 1.56, -1.869), switchCargo=(10.75, 2.05, -1.605),
             cabinetWide=(-12.02, 2 * HAB + 1.7, -1.606), cabinetSlim=(-5.74, 2 * HAB + 1.42, -1.606),
             partsRack=(6.37, HAB + 1.60, -1.605), partsDoor=(-4.20, HAB + 1.95, -1.605), partsManifold=(1.90, 1.95, -1.605))


def surroundings():
    """Wall, floors and ceilings: they keep the light off the backs and feet of things."""
    b = Body('surroundings', FINE, 9)
    b.add(box(27., 10.4, .10, .004, base=True), 'girder', move(0, 5.0, -1.656))
    for y in (0, HAB, 2 * HAB, 3 * HAB):
        b.add(box(27., .10, 4.2, .004, base=True), 'girder', move(0, y - .051, .45))
    return b


def scene(named):
    """What stands round each piece while its shade is baked, in the piece's own frame."""
    turned_to = lambda name: move(*[-v for v in LOCAL.get(name, (0, 0, 0))])
    company = {'medFeet': ['medCouch'], 'medCouch': ['medFeet'], 'bunkBase': ['bunkBed'], 'bunkBed': ['bunkBase'], 'washDoor': ['washFrame'], 'supplyDoor': ['supplyHatch'],
               'pilotSeat': ['seatBase'], 'seatBase': ['pilotSeat'], 'headset': ['pilotSeat'], 'jacket': ['pilotSeat'], 'bikeFrame': ['bikeWheel']}
    out = []
    for name in named:
        if name == 'surroundings':
            continue
        here = turned_to(name)
        beside = [(other, here @ move(*LOCAL.get(other, (0, 0, 0)))) for other in company.get(name, [])]
        # (a leaf that slides or swings away must not carry the shadow of its frame along)
        out.append((name, [*([] if name in ('washDoor', 'supplyDoor', 'incineratorDoor') else [('surroundings', here)]), *(beside if name not in ('washDoor', 'supplyDoor') else [])]))
    return out


def placed(bodies_):
    return [(b, move(*LOCAL.get(b.name, (0, 0, 0)))) for b in bodies_]


def standins():
    b = Body('walls', FINE, 9)
    b.add(box(27., 10.2, .10, .004, base=True), 'girder', move(0, 5.0, -1.655))
    for y in (0, HAB, 2 * HAB):
        b.add(box(27., .10, 4.2, .004, base=True), 'girder', move(0, y - .0505, .45))
    b.add(box(.80, 3.2, .10, .004, base=True), 'girder', move(7.60, 1.6, -1.920))                     # recess beside the supply hatch
    b.add(box(.10, 3.2, .34, .004, base=True), 'girder', move(7.15, 1.6, -1.800))
    b.add(box(1.6, 3.2, .26, .004, base=True), 'girder', move(-5.9, HAB + 1.7, -2.000))                # recess by the bunk
    b.add(box(3.0, .30, .190, .004, base=True), 'girder', move(11.4, 3.149, 2.775))                    # edge beam the hoist hangs from
    for w, h, d, x, y, z in ((.1, .1, 4.6, 12.7, 3.20, .50), (.1, 3.2, .5, -5.13, HAB + 1.7, -1.80), (.1, .1, .7, -8.30, 1.30, -1.35)):
        b.add(box(w, h, d, .004, base=True), 'girder', move(x, y, z))                                        # so that all of it is one ship
    b.add(box(2.90, 2.48, .15, .004, base=True), 'girder', move(-6.93, 1.27, -1.030))               # back of the grow rack (plants.js)
    return b
