"""The galley, in the measures of src/obs/galley.js: worktop, basin, hob, taps and door fronts lie where hands expect them.

After the first picture of the ship: cream cupboards above, green fronts below, tins and tools within reach. Origin on the
floor under the middle of the galley, z as in the cabin.
"""
import math
import numpy as np
import dress
from joinery import *

TOP, W, BACK, FRONT = 1.035, 3.06, -1.0625, .166
SINK = (.75, -.36, .82, .56, .785)                       # middle x, z, width, depth, bottom


def worktop(b):
    """One sheet of steel with a real hole; a low front edge, an upstand at the back."""
    sx, sz, sw, sd, bottom = SINK
    m = top(0, TOP, 0)
    hole = rect(sw, sd, .045, (sx, -sz))
    panel(b, m, between(-1.53, 1.53, -.185, 1.085), 0, -.030, 'counter', [hole], corner=0, edge=.002, cell=.12, wear=.0, rim=.10, dirt=.02)
    span(b, (-1.53, TOP - .019, .187), (1.53, TOP - .019, .187), [(.006, -.019), (-.012, -.019), (-.018, -.013), (-.018, .011), (-.010, .0185), (.006, .0190)], 'counter', step=.25, wear=.05)
    for s in (-1, 1):
        b.add(box(.012, .034, 1.27, .003, base=True), 'counter', move(s * 1.526, TOP - .018, -.450))
    b.add(box(3.02, .085, .016, .004), 'counter', move(0, TOP + .040, BACK - .002))
    ring = lambda f, y: [(sx + px * f, y, sz - py * f) for px, py in rect(sw, sd, .045)]
    P, F, _ = loft([[(px - sx, y, pz - sz) for px, y, pz in ring(f, h)] for f, h in ((1.0, TOP + .001), (.985, TOP - .012), (.93, TOP - .12), (.90, bottom + .040), (.86, bottom + .008), (.80, bottom))], closed=False)
    b.add((P, [f[::-1] for f in F], None), 'stainless', move(sx, 0, sz), dirt=.02)
    panel(b, top(sx, bottom, sz), rect(sw * .80 + .004, sd * .80 + .004, .036), 0, -.006, 'stainless', corner=0, edge=.002, cell=.12, rim=.1)
    b.add(plate(rect(sw + .05, sd + .05, .060), .005, .002, [rect(sw - .004, sd - .004, .044)], closed=True), 'stainless', top(sx, TOP - .001, sz), wear=.05)
    b.add(lathe([(-.004, 0), (-.004, .050), (.004, .050), (.006, .044), (.001, .038), (.001, 0)], 22), 'bright', move(sx + .17, bottom, sz - .055) @ dress.HOOK)
    b.add(lathe([(.001, 0), (.001, .034), (.0025, .034), (.0025, 0)], 16, 'paint'), 'black', move(sx + .17, bottom, sz - .055) @ dress.HOOK)
    for k in range(5):                                   # draining grooves beside the basin
        b.add(box(.006, .0016, .42, .0006, base=True), 'bright', move(1.245 + k * .050, TOP + .0004, sz))


def hob(b):
    m = top(-.75, TOP, -.36)
    b.add(plate(rect(1.02, .72, .03), .031, .006, closed=True), 'black', m, dirt=.05)
    b.add(plate(rect(1.04, .74, .035), .012, .004, [rect(1.00, .70, .03)], closed=True), 'stainless', m, wear=.05)
    for x in (-1.06, -.51):
        for z in (-.58, -.17):
            q = top(x, TOP + .031, z)
            b.add(lathe([(-.002, .172), (.005, .172), (.007, .168), (.005, .160), (-.002, .160)], 40), 'iron', q @ UP)
            b.add(lathe([(-.002, .085), (.004, .085), (.005, .082), (.004, .076), (-.002, .076)], 28), 'iron', q @ UP)
    for x in (-1.27, -.23):                              # rails that keep pans from sliding
        b.add(tube([(x, TOP + .02, -.68), (x, TOP + .060, -.68), (x, TOP + .060, -.015), (x, TOP + .02, -.015)], .009, 8, radius=.020, caps=False), 'bright')
    for k in range(4):
        b.add(lathe([(0, 0), (0, .020), (.004, .020), (.006, .016), (.018, .014), (.020, 0)], 16, 'fins'), 'bezel', move(-.99 + k * .155, TOP + .031, -.045) @ dress.HOOK, wear=.1)


def lower(b):
    b.add(box(3.00, .125, 1.17, .004, base=True), 'black', move(0, .0625, -.46))
    b.add(box(2.98, .86, .052, .002), 'black', move(0, .565, FRONT - .086))
    frame_ = [(-1.476, -.774, .175, .925), (-.738, -.024, .175, .925), (.012, .698, .175, .545), (.012, .698, .565, .925), (.740, 1.476, .175, .925)]
    b.add(plate(between(-1.525, 1.525, .122, 1.006, .006), .036, .005, [between(*q, .008) for q in frame_], closed=True), 'olivedark', move(0, 0, FRONT - .040), wear=.22)
    for i, (x0, x1, y0, y1) in enumerate(frame_):
        w, h = x1 - x0 - .008, y1 - y0 - .008
        m = move((x0 + x1) / 2, (y0 + y1) / 2, FRONT)
        vent = [(0, -h / 2 + .135, w * .62, .11, 3)] if i in (0, 1, 4) else []
        leaf(b, m, w, h, 'olive', hinge=-1 if i != 4 else 1, slots=vent, ring=.026, wear=.12, hinges=0 if i in (2, 3) else 2)
        pull(b, m @ move(0, h / 2 - .100, -.006), .22 if i in (0, 1, 4) else .30, .0085, .040)
        card(b, m @ move(-w / 2 + .105, h / 2 - .185 if i in (0, 1, 4) else -h / 2 + .080, -.006))
        for s in ((-1, 1) if i < 2 else (1,)):
            catch(b, move((x0 + x1) / 2 + s * (w / 2 - .050), y1 + .022, FRONT - .003))
    for s in (-1, 1):                                    # side panels down to the toe space
        panel(b, side(s * 1.528, 0, -.46, s), rect(1.20, .884, 0, (0, .564)), 0, -.030, 'olive', corner=.004, edge=.005, cell=.18, wear=.08, rim=.28)
    dress.hung(b, move(.355, .821, FRONT + .034), 'drawer', 'oat', 'navy')


def upper(b):
    """Four cupboards on one rail, two machines under them on the left, an open shelf and a tool rail on the right."""
    z = -.225
    panel(b, move(0, 0, BACK), between(-1.505, 1.505, TOP + .08, 2.27), 0, -.030, 'cab', corner=.002, edge=.004, cell=.17, wear=.0, rim=.12)
    for s in (-1, 1):
        x = s * 1.528
        line = [(p * -s, q) for p, q in ((-1.09, TOP), (-.66, TOP), (-.61, TOP + .06), (-.61, 2.18), (-.56, 2.24), (.02, 2.24), (.02, 2.80), (-1.09, 2.80))]
        line = line if s < 0 else line[::-1]
        panel(b, side(x, 0, 0, s), line, 0, -.040, 'cab', corner=.006, edge=.006, cell=.17, wear=.08, rim=.26)
        inner = [(-p, q) for p, q in line][::-1]
        panel(b, side(x - s * .042, 0, 0, -s), inner, 0, -.006, 'cab', corner=.006, edge=.003, cell=.20, wear=.05, rim=.26)
    b.add(box(3.02, .022, .84, .004, base=True), 'cab', move(0, 2.262, -.645), wear=.08)
    b.add(box(3.02, .012, .80, .003, base=True), 'cab', move(0, 2.252, -.66))
    panel(b, top(0, 2.815, -.44), rect(3.06, 1.27, .01), 0, -.020, 'cab', corner=.004, edge=.005, cell=.40, wear=.05, dirt=.15)
    b.add(box(2.98, .49, .012, .002), 'black', move(0, 2.525, z - .070))
    cells = [(-1.480, -.752), (-.738, -.010), (.010, .738), (.752, 1.480)]
    b.add(plate(between(-1.500, 1.500, 2.268, 2.800, .006), .034, .005, [between(a, c, 2.292, 2.776, .010) for a, c in cells], closed=True), 'cab', move(0, 0, z - .038), wear=.16)
    for i, (a, c) in enumerate(cells):
        w, h = c - a - .008, 2.776 - 2.292 - .008
        m = move((a + c) / 2, 2.534, z)
        leaf(b, m, w, h, 'cab', hinge=-1 if i % 2 == 0 else 1, ring=.026, wear=.08)
        pull(b, m @ move(0, -h / 2 + .080, -.006), .16, .0075, .034)
        card(b, m @ move(0, h / 2 - .100, -.006), .15, .050)
        catch(b, m @ move((1 if i % 2 == 0 else -1) * (w / 2 - .060), -h / 2 + .085, -.006))
    # Oven, with a window in its door; the cold box beside it.
    x, y, w, h, f = -1.02, 1.945, .92, .60, -.556
    b.add(box(w, h, BACK * -1 + f - .02, .008, base=True), 'stainless', move(x, y, (BACK + f - .02) / 2), wear=.04)
    b.add(plate(rect(w, h, .012), .024, .005, closed=True), 'stainless', move(x, y, f - .024), wear=.05)
    b.add(plate(rect(w - .24, .345, .020), .018, .005, [rect(w - .36, .225, .020)], closed=True), 'bezel', move(x - .095, y - .080, f), wear=.12)
    b.add(box(w - .35, .235, .004, .001), 'glass', move(x - .095, y - .080, f + .002))
    pull(b, move(x - .095, y + .130, f - .001), .56, .010, .040)
    b.add(box(.60, .070, .006, .002), 'bezel', move(x - .095, y + .235, f), wear=.05)
    for k in range(3):
        b.add(lathe([(0, 0), (0, .032), (.005, .032), (.008, .025), (.026, .022), (.028, 0)], 18, 'fins'), 'bezel', move(x + .370, y + .165 - k * .150, f) @ UP, wear=.1)
        b.add(box(.004, .018, .002, .0005), 'cream', move(x + .370, y + .165 - k * .150, f + .028) @ turn('z', (30, -65, 0)[k]) @ move(0, .010, 0))
    x, w, f = -.13, .78, -.577
    b.add(box(w, h, BACK * -1 + f - .03, .008, base=True), 'cab', move(x, y, (BACK + f - .03) / 2), wear=.05)
    b.add(plate(rect(w, h, .012), .020, .004, [rect(w - .050, h - .050, .012)], closed=True), 'cab', move(x, y, f - .036), wear=.12)
    b.add(box(w - .04, h - .04, .004, .001), 'rubber', move(x, y, f - .026))
    leaf(b, move(x, y, f), w - .062, h - .062, 'cab', hinge=-1, slots=[(0, -.205, .44, .08, 2)])
    b.add(tube([(.27, -.10, -.009), (.27, -.10, .044), (.27, .12, .044), (.27, .12, -.009)], .010, 9, radius=.018, caps=False), 'bright', move(x, y, f))
    card(b, move(x - .10, y + .19, f - .006), .15, .050)
    # The shelf over the basin: tins behind a rail, mugs, and tools hanging under it.
    x0, x1, ys, d = .315, 1.480, 1.840, .185
    b.add(box(x1 - x0, .016, d, .003, base=True), 'stainless', move((x0 + x1) / 2, ys - .008, BACK + d / 2), wear=.05)
    b.add(box(x1 - x0, .034, .010, .003), 'stainless', move((x0 + x1) / 2, ys - .006, BACK + d - .010), wear=.05)
    b.add(tube([(x0 + .01, ys, BACK + d - .012), (x0 + .01, ys + .062, BACK + d - .012), (x1 - .01, ys + .062, BACK + d - .012), (x1 - .01, ys, BACK + d - .012)], .0055, 8, radius=.012, caps=False), 'bright')
    for x in (x0 + .16, x1 - .16):
        b.add(plate([(0, 0), (d - .02, 0), (d - .02, -.012), (.014, -.120), (0, -.120)], .010, .002, closed=True), 'stainless', side(x + .005, ys - .014, BACK, 1) @ np.diag([-1., 1, 1, 1]))
    q = lambda px, dz=0.: move(px, ys, BACK + .085 + dz)
    tin(b, q(.395), .050, .150, 'olive')
    tin(b, q(.505), .050, .125, 'steel')
    tin(b, q(.605, .008), .042, .095, 'wool', 'steel')
    jar(b, q(.700), .040, .135, 'amberglass', 'steel')
    jar(b, q(.790, -.01), .036, .110, 'oat', 'wood')
    packet(b, q(.895, .010), .100, .165, .060, 'card', 'olive')
    dress.books(b, q(1.075) @ turn('y', 90) @ turn('x', 90) @ move(0, -.09, -.10) @ np.diag([.62, .62, .62, 1.]), 8, 4)
    dress.mug(b, q(1.255, .010) @ turn('y', -50), 'teal')
    dress.mug(b, q(1.375, .006) @ turn('y', 30), 'ochre')
    yr = 1.705
    b.add(tube([(.37, yr, BACK), (.37, yr, BACK + .045), (1.43, yr, BACK + .045), (1.43, yr, BACK)], .007, 9, radius=.015, caps=False), 'bright')
    hook = lambda px: b.add(tube([(px, yr - .010, BACK + .036), (px, yr + .011, BACK + .046), (px, yr - .012, BACK + .058), (px, yr - .046, BACK + .056), (px, yr - .052, BACK + .070), (px, yr - .036, BACK + .078)], .0028, 6, radius=.010, steps=3), 'steel')
    for i, (px, l) in enumerate(((.44, .25), (.53, .27), (.62, .24))):                                     # ladle, slice, whisk
        hook(px)
        h0 = yr - .040
        zt = BACK + .064
        b.add(plate([(-.007, 0), (.007, 0), (.005, -l + .014), (-.005, -l + .014)], .0035, .001, [circle(.0045, 8, (0, -.012))], closed=True), 'steel', move(px, h0 + .012, zt))
        if i == 0:
            b.add(lathe([(-.004, 0), (.004, .020), (.018, .036), (.036, .041), (.036, .038), (.020, .033), (.007, .018), (0, 0)], 18), 'steel', move(px, h0 - l + .004, zt + .041) @ turn('z', 90))
        elif i == 1:
            b.add(plate(rect(.076, .098, .012), .0022, .0008, [rect(.007, .060, 0, (k * .017, 0)) for k in (-1, 0, 1)], closed=True), 'steel', move(px, h0 - l - .008, zt))
        else:
            for a in (0, 60, 120):
                loop = [(.026 * math.sin(t) * math.cos(math.radians(a)), h0 - l + .040 - .055 * (1 - math.cos(t)), .026 * math.sin(t) * math.sin(math.radians(a))) for t in np.linspace(0, math.tau, 19)]
                b.add(rope(loop, .0013, 4), 'bright', move(px, 0, zt))
    hook(1.300)
    dress.hung(b, move(1.300, yr - .052, BACK + .067), 'tools', 'denim', loop=.0075)
    hook(.93)
    b.add(lathe([(0, .080), (.040, .086), (.043, .088), (.043, .084), (.003, .076), (.003, 0)], 26, 'metal'), 'iron', move(.93, yr - .185, BACK + .060) @ UP, dirt=.1)
    b.add(plate([(-.010, 0), (.010, 0), (.008, .10), (-.008, .10)], .006, .002, closed=True), 'iron', move(.93, yr - .108, BACK + .062))


def taps(b):
    m = move(.75, TOP, -.794)
    b.add(lathe([(0, 0), (0, .046), (.006, .046), (.010, .034), (.095, .030), (.100, .024), (.100, 0)], 20), 'stainless', m @ dress.HOOK)
    b.add(tube([(.75, TOP + .09, -.794), (.75, TOP + .315, -.794), (.75, TOP + .315, -.41), (.75, TOP + .265, -.41)], .019, 12, radius=.075, steps=7), 'bright')
    b.add(lathe([(0, 0), (0, .024), (.040, .024), (.044, .020), (.044, 0)], 16), 'stainless', move(.75, TOP + .234, -.41) @ dress.HOOK)
    b.add(tube([(.75, TOP + .070, -.780), (.75, TOP + .076, -.735), (.75, TOP + .100, -.680)], .0075, 8, radius=.03), 'bright')
    b.add(lathe([(0, 0), (0, .040), (.010, .040), (.014, .030), (.034, .028), (.036, 0)], 18), 'stainless', move(.955, 1.265, BACK) @ UP)
    b.add(box(.074, .020, .014, .005), 'bright', move(.955, 1.265, BACK + .034) @ turn('z', -20))


def bits(b):
    """Between washing up and the next meal: a board drying against the wall, soap, a brush in its pot."""
    b.add(plate(rect(.245, .330, .030), .018, .004, [circle(.012, 12, (0, .130))], closed=True), 'wood', move(.215, TOP + .165, BACK + .052) @ turn('x', -7), wear=.0)
    b.add(plate(rect(.200, .270, .025), .012, .003, closed=True), 'darkwood', move(.300, TOP + .137, BACK + .086) @ turn('x', -9))
    q = move(1.395, TOP, -.905)
    b.add(lathe([(0, 0), (0, .030), (.004, .033), (.110, .033), (.122, .020), (.126, .011), (.138, .011), (.138, 0)], 18, 'paint'), 'teal', q @ dress.HOOK)
    b.add(tube([(0, .136, 0), (0, .165, 0), (0, .165, .040)], .0045, 7, radius=.012), 'cream', q)
    q = move(1.300, TOP, -.960)
    b.add(lathe([(0, 0), (0, .034), (.003, .037), (.085, .037), (.085, .032), (.010, .031), (.010, 0)], 18), 'steel', q @ dress.HOOK)
    b.add(tube([(0, .012, 0), (-.018, .200, -.010)], .0055, 7, 'paint'), 'wood', q)
    b.add(lathe([(.150, 0), (.150, .012), (.185, .019), (.190, 0)], 12, 'wrap'), 'oat', q @ turn('z', 5) @ dress.HOOK)


def kettle(b):
    """Enamel, blackened from below; its handle folds over the lid."""
    m = move(.02, TOP, -.26)
    b.add(lathe([(0, 0), (0, .118), (.006, .128), (.030, .132), (.110, .126), (.165, .104), (.200, .070), (.206, .060), (.206, 0)], 34, 'paint'), 'upholstery', m @ dress.HOOK, wear=.10, dirt=.02)
    b.add(lathe([(.204, 0), (.204, .064), (.210, .066), (.220, .050), (.226, .014), (.238, .010), (.244, .018), (.256, .017), (.260, 0)], 26, 'paint'), 'upholstery', m @ dress.HOOK, wear=.12)
    b.add(torus(.1295, .004, 34, 6, 'metal', centre=.012), 'black', m @ dress.HOOK)
    b.add(tube([(.105, .085, 0), (.165, .120, 0), (.205, .190, 0)], lambda t: .021 - .009 * t, 10, 'paint', radius=.06, steps=5), 'upholstery', m)
    b.add(tube([(-.092, .175, 0), (-.105, .290, 0), (-.050, .335, 0), (.050, .335, 0), (.105, .290, 0), (.092, .175, 0)], .0055, 8, radius=.05, steps=5, caps=False), 'steel', m)
    b.add(drum(.110, .0125, .004, 12, 'paint', start=-.055), 'wood', m @ move(0, .334, 0))


def bodies():
    b = Body('galley', FINE, 91)
    worktop(b)
    hob(b)
    lower(b)
    upper(b)
    taps(b)
    bits(b)
    kettle(b)
    return [b]
