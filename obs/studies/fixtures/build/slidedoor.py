"""The airlock's sliding door: a cassette with two pockets, and the two leaves that run into them.

Metres, in the door's own frame: x across, y up from the middle of the opening, +z the side seen first; the cabin sets it
up 1.10 times as large. The measures are those of src/obs/pressure-hatch.js: the leaves pass between the two covers with
1.5 mm to spare, the screw of the lock is where the crew's tool goes, the pane is where its glass is.
"""
import os
import sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
for place in ('fittings', 'ready-room'):
    sys.path.insert(0, os.path.join(HERE, f'../../{place}/build'))
import soft
import ready
import shell
import joinery
from kit import _area, bend
from ready import around, grown, octagon, ring
from joinery import between, corners, screws
from soft import *
shop.kit.FINISH.update(
    firered=(0x96281f, 0, .36, .12, .03), beans=(0x2a170d, 0, .42, 0, 0), enamel2=(0xb9b5a4, 0, .40, .14, .01), chrome=(0xa9aaa6, 1, .24, 0, .04), handle=(0x15181a, 0, .40, 0, .02), rockwool=(0x8b7f55, 0, .96, 0, .10), basket=(0x20251f, 0, .70, 0, .05), pebble=(0x6e3f28, 0, .92, 0, .04), tray2=(0xaaa793, 0, .58, .08, .06))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

W, H, CUT = 1.08, 2.16, .10
HOLE = (W, H, CUT)
CASE, LIFT = (3.30, 2.79, .06), .265                    # the cassette and how far its middle lies above the opening's
INSIDE, FACE = .118, .166                               # the covers' inner side, and their skins
SEAM = [(0, H / 2), (0, .61), (.15, .42), (.15, -.40), (0, -.59), (0, -H / 2)]
FOLD = .1165                                            # half the thickness of a leaf at its rim
faces = lambda: ((1, np.eye(4)), (-1, turn('y', 180)))


def seam(y):
    ys, xs = [q[1] for q in SEAM][::-1], [q[0] for q in SEAM][::-1]
    return float(np.interp(y, ys, xs))


def slab(side, y0, y1, outer=0., inner=.004):
    """The part of a leaf between two heights, anticlockwise: `outer` in from its cut-cornered rim, `inner` away from the seam."""
    w, h, cut = grown(HOLE, -outer)
    a = [(side * (w / 2 - max(0, abs(y) - (h / 2 - cut))), y) for y in sorted({y0, y1, *[q for q in (-h / 2 + cut, h / 2 - cut) if y0 < q < y1]})]
    b = [(seam(y) + side * inner, y) for y in sorted({y0, y1, *[q for _, q in SEAM if y0 + .004 < q < y1 - .004]})]
    line = a + b[::-1]
    return line if _area(line) > 0 else line[::-1]


def pane(grow=0.):
    """The window's opening: src/obs/pressure-hatch.js, paneOutline."""
    up, down = (.42 - .61) / .15, (-.40 + .59) / .15
    left, right = -.075 - grow, .085 + grow
    high = lambda x: .23 + up * (x - .085) + grow * math.hypot(1, up)
    low = lambda x: -.25 + down * (x - .085) - grow * math.hypot(1, down)
    line = [(left, low(left)), (right, low(right)), (right, high(right)), (left, high(left))]
    return line if _area(line) > 0 else line[::-1]


def seen(s, line):
    """An outline of the door drawn on the side one looks at."""
    line = [(s * x, y) for x, y in line]
    return line if _area(line) > 0 else line[::-1]


def case():
    b = Body('hatchCase', FINE, 141)
    at = move(0, LIFT, 0)
    ring(b, at, CASE, -.020, -.003, -INSIDE, INSIDE, 'girder', .002)
    # The wall is cut a little larger: a gasket laps the joint where the wall ends, front and back. It stands on the floor.
    foot = LIFT - CASE[1] / 2 - .004
    for z0, z1 in ((.037, .060), (-.166, -.139)):
        w, h = CASE[0] / 2, CASE[1] / 2 + LIFT
        b.add(plate(between(-w - .014, w + .014, foot, h + .014, .06), z1 - z0, .005, [between(-w + .012, w - .012, foot + .018, h - .012, .05)], closed=True), 'rubber', move(0, 0, z0))
    for s, m in faces():
        cover(b, m, s)
    # Sill and head between the covers: the leaves hang in the upper rail and are led by the lower.
    for y, k in ((-H / 2 - .032, 1), (H / 2 + .032, -1)):
        b.add(box(3.22, .034, 2 * INSIDE + .004, .003, base=True), 'girder', move(0, y - k * .002, 0))
        for z in (-.045, .045):
            b.add(box(3.20, .006, .014, .002, base=True), 'bright', move(0, y + k * .0165, z), wear=.1)
    return b


def cover(b, m, s):
    b.add(plate(octagon(*grown(CASE, -.008), (0, LIFT)), .032, .003, [octagon(*grown(HOLE, .014))], closed=True), 'girder', m @ move(0, 0, INSIDE + .001), dirt=.05)
    ring(b, m, CASE, -.052, 0, INSIDE, .172, 'casting', .010, at=(0, LIFT), wear=.02, dirt=.05)
    # The jamb: a heavy cast frame, bolted, its inner edge polished by shoulders and gloves.
    ring(b, m, HOLE, 0, .072, INSIDE, .186, 'casting', .015, wear=.02, dirt=.06)
    ring(b, m, HOLE, .066, .092, .146, .1705, 'leafdark', .006, wear=.10)
    for k, (x, y) in enumerate(around(HOLE, .044, .176)):
        if y > -1.04:
            b.add(lathe([(0, 0), (0, .0165), (.003, .0165), (.003, 0)], 12), 'steel', m @ move(x, y, .1855) @ UP)
            b.add(nut(.0115, .0095), 'steel', m @ move(x, y, .188) @ turn('z', k * 41))
    for x in (-1, 1):                                    # keep out of the way of the closing leaves
        for y in (-.80, .80):
            strip(b, m @ move(x * (W / 2 + .121), y, .1655) @ turn('z', 90), .42, .034, .0025, 'rail', 'hazard', 5, lambda t: .15)
    # Skins over the pockets, in three plates a side with their joints showing.
    for x in (-1, 1):
        c, w = x * 1.133, .912
        for y0, y1, finish in ((-1.075, -.215, 'cab'), (-.200, .990, 'cab'), (1.005, 1.600, 'cab')):
            panel(b, m, between(c - w / 2, c + w / 2, y0, y1), FACE, .147, finish, corner=.022, edge=.005, cell=.26, wear=.05, rim=.34)
            for px, py in corners(w, y1 - y0, .030):
                b.add(nut(.0085, .006), 'steel', m @ move(c + px, (y0 + y1) / 2 + py, FACE) @ turn('z', px * 900 + py * 700))
        shell.hatch(b, m @ move(c, -.640, FACE - .002), .52, .46, 'sage', hand=x)
        # Pressed stiffeners either side of a lifting eye.
        for dx in (-.27, .27):
            b.add(loft([[(px, y, 0), (px * .62, y, .013 * f), (-px * .62, y, .013 * f), (-px, y, 0)] for px in (.036,) for y, f in ((-.12, .05), (-.07, 1), (.12, 1), (.30, 1), (.35, .05))]), 'cab', m @ move(c + dx, .10, FACE - .0012), wear=.05)
        shell.louvre(b, m @ move(c, .800, FACE), .54, .200, 6)
        b.add(plate(rect(.36, .115, .012), .005, .0015, closed=True), 'bezel', m @ move(c, .575, FACE - .001), wear=.05)
        screws(b, m @ move(c, .575, FACE + .004), corners(.36, .115, .013), .0045)
        # Track over the opening: the drive's belt runs behind it.
        b.add(box(w - .10, .060, .016, .005), 'olivedark', m @ move(c, 1.215, FACE - .002), wear=.18)
        for k in range(5):
            b.add(nut(.0085, .006), 'steel', m @ move(c + (k - 2) * .185, 1.215, FACE + .0135) @ turn('z', k * 23))
        b.add(plate(rect(.44, .200, .016), .006, .002, closed=True), 'olive', m @ move(c, 1.435, FACE - .001), wear=.12)
        screws(b, m @ move(c, 1.435, FACE + .005), corners(.44, .200, .018), .006)
    # Header with the door's name, two lamps' worth of conduit, the junction box.
    panel(b, m, between(-.655, .655, 1.190, 1.600), FACE + .006, .147, 'olive', corner=.030, edge=.008, cell=.22, wear=.08, rim=.40)
    for px, py in corners(1.31, .41, .034):
        b.add(nut(.0105, .008), 'steel', m @ move(px, 1.395 + py, FACE + .0055) @ turn('z', px * 700))
    b.add(box(.150, .120, .030, .006), 'iron', m @ move(.520, 1.330, FACE + .004), wear=.14)
    screws(b, m @ move(.520, 1.330, FACE + .034), corners(.150, .120, .016), .005)
    for k, dy in enumerate((-.022, .022)):
        b.add(tube([(.592, 1.330 + dy, FACE + .020), (.660 + k * .022, 1.330 + dy, FACE + .020), (.660 + k * .022, 1.110, FACE + .020), (.660 + k * .022, 1.080, .150)], .0075, 8, 'metal', radius=.022, steps=4, caps=False), 'steel', m)
    b.add(box(.075, .018, .030, .003), 'girder', m @ move(.671, 1.185, FACE - .001))


def leaf(side):
    b = Body('hatchLeafLeft' if side < 0 else 'hatchLeafRight', FINE, 142 if side < 0 else 143)
    left = side < 0
    b.add(plate(slab(side, -H / 2, H / 2), .110, .003, [pane()] if left else [], closed=True), 'leafdark', move(0, 0, -.055), dirt=.05)
    # Folded rim. It reaches behind the covers all round, so no light gets past the leaf.
    ow, oh, oc, iw, ih, ic = W / 2 + .011, H / 2 + .011, CUT + .006, W / 2 - .034, H / 2 - .034, CUT - .020
    rim = [(.0028, -oh), (ow - oc, -oh), (ow, -oh + oc), (ow, oh - oc), (ow - oc, oh), (.0028, oh), (.0028, ih), (iw - ic, ih), (iw, ih - ic), (iw, -ih + ic), (iw - ic, -ih), (.0028, -ih)]
    b.add(plate([(side * x, y) for x, y in rim], 2 * FOLD, .009, closed=True), 'leafpaint', move(0, 0, -FOLD), wear=.03, dirt=.05)
    for y in (-H / 2 + .012, H / 2 - .012):              # soft lip where the two rims meet
        if left:
            b.add(box(.012, .040, 2 * FOLD - .008, .003, base=True), 'rubber', move(-.001, y, 0))
    if left:
        line = [(x - .007, min(max(y, -1.044), 1.044)) for x, y in SEAM] + [(x + .0035, min(max(y, -1.044), 1.044)) for x, y in SEAM[::-1]]
        b.add(plate(line if _area(line) > 0 else line[::-1], .128, .001, closed=True), 'rubber', move(0, 0, -.064))
    for s, m in faces():
        # Steel nose along the seam, worn where the two halves have met ten thousand times.
        nose = [(x + side * .005, min(max(y, -1.044), 1.044)) for x, y in SEAM] + [(x + side * .032, min(max(y, -1.044), 1.044)) for x, y in SEAM[::-1]]
        b.add(plate(seen(s, nose), .022, .004, closed=True), 'stainless', m @ move(0, 0, .050), wear=.2, dirt=.10)
        # Pressed cushions between the lock bars.
        for y0, y1, cell in ((.665, 1.046, .15), (-.455, .625, .14), (-.835, -.495, .15)):
            holes = [seen(s, pane(.034))] if left and y0 < 0 < y1 else []
            line = slab(side, y0 + .022, y1 - .022, .042, .042)
            panel(b, m, seen(s, line), .080, .050, 'leafpaint', holes, corner=.022, edge=.009, cell=cell, wear=.05, rim=.42)
        kick = slab(side, -1.034, -.872, .042, .042)
        b.add(plate(seen(s, kick), .024, .004, closed=True), 'stainless', m @ move(0, 0, .050), wear=.3, dirt=.30)
        for x in (.105, .405):
            for y in (-.905, -.995):
                b.add(nut(.0075, .005), 'steel', m @ move(s * side * x, y, .0735) @ turn('z', x * 700 + y * 300))
        # Lock bars: they shoot into the jamb above and below the middle.
        for y in (.645, -.475):
            a, c = side * (abs(seam(y)) + .055), side * (W / 2 - .042)
            b.add(box(abs(c - a), .024, .022, .004), 'steel', m @ move(s * (a + c) / 2, y, .054), wear=.1, dirt=.06)
            for t in (.16, .84):
                q = m @ move(s * (a + (c - a) * t), y, .050)
                for dy in (-.024, .024):
                    b.add(box(.052, .020, .040, .004), 'bezel', q @ move(0, dy, 0), wear=.02)
                b.add(box(.052, .070, .009, .003), 'bezel', q @ move(0, 0, .0385), wear=.05)
                for dy in (-.024, .024):
                    b.add(nut(.0075, .0055), 'steel', q @ move(0, dy, .0470))
        if left:
            window(b, m, s)
            grip(b, m, (-s * .355, .02), .46)
        else:
            lock(b, m @ move(s * .35, .12, 0))
            grip(b, m, (s * .35, -.265), .19, flat=True)
    return b


def window(b, m, s):
    b.add(plate(seen(s, pane(.046)), .034, .006, [seen(s, pane(.004))], closed=True), 'bezel', m @ move(0, 0, .055), wear=.03)
    b.add(plate(seen(s, pane(.012)), .080, .003, [seen(s, pane(-.006))], closed=True), 'rubber', m @ move(0, 0, .004))
    line = np.array(seen(s, pane(.026)))
    for i, (p, q) in enumerate(zip(line, np.roll(line, -1, 0))):
        n = max(2, round(np.linalg.norm(q - p) / .085))
        for k in range(n):
            x, y = p + (q - p) * (k + .5) / n
            b.add(nut(.0068, .0055), 'steel', m @ move(x, y, .0885) @ turn('z', 31 * i + 17 * k))


def grip(b, m, at, length, flat=False):
    """A bar to haul the leaf by when the drive is dead."""
    q = m @ move(*at, .078) @ (turn('z', 90) if flat else np.eye(4))
    n = length / 2
    b.add(tube([(0, -n, 0), (0, -n, .027), (0, n, .027), (0, n, 0)], .0095, 10, 'paint', radius=.020, steps=4, caps=False), 'rail', q, wear=.26)
    for s in (-1, 1):
        b.add(lathe([(0, 0), (0, .021), (.004, .021), (.007, .013), (.007, 0)], 12, 'paint'), 'rail', q @ move(0, s * n, 0) @ UP, wear=.08)


def lock(b, m):
    """The cartridge the crew services: lever in a dark well, a slot for the lamp, one big screw."""
    b.add(plate(rect(.262, .272, .026), .030, .006, closed=True), 'bezel', m @ move(0, 0, .052), wear=.04)
    b.add(plate(rect(.226, .236, .016), .008, .002, [rect(.172, .050, .012, (0, -.052)), rect(.078, .020, .003, (-.044, .072)), circle(.0195, 16)], closed=True), 'bezel', m @ move(0, 0, .0815), wear=.10)
    b.add(box(.21, .22, .0030, .0008), 'black', m @ move(0, 0, .0812))
    b.add(box(.108, .024, .012, .004), 'signal', m @ move(0, -.052, .0835), wear=.14)
    b.add(drum(.150, .006, .001, 8, start=-.075), 'steel', m @ move(0, -.052, .0855))
    b.add(lathe([(0, 0), (0, .0165), (.004, .0165), (.006, .014), (.0305, .014), (.0325, .0125), (.0325, 0)], 18), 'bright', m @ move(0, 0, .0835) @ UP, wear=.1)
    b.add(box(.020, .0030, .0012, .0003), 'black', m @ move(0, 0, .1155))
    b.add(lathe([(0, 0), (0, .0062), (.003, .0055), (.004, 0)], 10), 'steel', m @ move(.050, .072, .089) @ UP)
    screws(b, m @ move(0, 0, .0895), [(x, y) for x in (-.098, .098) for y in (-.103, .103)], .0052)
    b.add(plate(rect(.232, .094, .010), .010, .002, closed=True), 'bezel', m @ move(0, -.225 + .035, .077), wear=.06)


def bodies():
    return [case(), leaf(-1), leaf(1)]
