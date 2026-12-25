"""Heavy things: coolant loop, supply hatch with its lifting table, incinerator, pilots' desks, the berth.

Every pipe leads to another machine or into the wall; nothing ends in the air.
"""
import math
import numpy as np
import dress
from joinery import *


# ------------------------------------------------------------- coolant loop
COOL_X, TANK_Z, TANK_R = 5.65, -.42, .50


def pump(b, m):
    """Motor and volute on one shaft along m's x, feet on the skid: m on the skid's top."""
    c = m @ move(0, .185, 0)
    b.add(lathe([(-.34, 0), (-.34, .085), (-.33, .115), (-.255, .125), (-.25, .118), (-.02, .118), (-.015, .130), (.02, .130), (.025, 0)], 26, 'paint'), 'olive', c, wear=.16, dirt=.08)
    for k in range(18):                                  # cooling fins run along the motor
        a = k * 20
        b.add(box(.20, .020, .006, .001, base=True), 'olive', c @ turn('x', a) @ move(-.135, .124, 0), wear=.12)
    b.add(box(.11, .060, .090, .010, base=True), 'olivedark', c @ move(-.14, .160, 0), wear=.2)
    b.add(drum(.09, .030, .004, 14, start=.02), 'steel', c)
    b.add(box(.085, .10, .11, .006, base=True), 'yellow', c @ move(.065, 0, 0), wear=.3)                   # coupling guard
    b.add(lathe([(.11, 0), (.11, .110), (.125, .150), (.205, .150), (.220, .110), (.235, .070), (.260, .070), (.260, 0)], 26, 'paint'), 'vessel2', c, wear=.2)
    for i in range(8):
        a = i * 45
        b.add(nut(.012, .010), 'steel', c @ turn('x', a) @ move(.206, .132, 0) @ turn('y', 90))
    for x in (-.26, -.06, .16):
        b.add(plate([(-.13, 0), (.13, 0), (.08, .10), (-.08, .10)], .030, .004, closed=True), 'skid', m @ move(x, 0, 0) @ turn('y', 90) @ move(0, 0, -.015), wear=.2)


def coolant():
    b, x, z, r = Body('coolant', FINE, 81), COOL_X, TANK_Z, TANK_R
    # Skid: two channels on rubber feet, cross members, a drip tray between them.
    z0, z1, h = -1.16, .47, .20
    for zz in (z0, z1):
        s = 1 if zz > 0 else -1
        span(b, (x - 1.06, .13, zz), (x + 1.06, .13, zz), [(s * p, q) for p, q in ((0, -.07), (.065, -.07), (.065, -.056), (.014, -.056), (.014, .056), (.065, .056), (.065, .07), (0, .07))][:: s], 'skid', wear=.28)
    for xx in (-1.03, -.36, .36, 1.03):
        b.add(box(.075, .10, z1 - z0 - .03, .008, base=True), 'skid', move(x + xx, .125, (z0 + z1) / 2), wear=.2)
    for xx in (-.98, .98):
        for zz in (z0 + .05, z1 - .05):
            b.add(lathe([(0, 0), (0, .062), (.028, .066), (.034, .040), (.064, .034), (.064, 0)], 16, 'paint'), 'rubber', move(x + xx, 0, zz) @ dress.HOOK)
    panel(b, top(x, h + .004, (z0 + z1) / 2), rect(2.10, z1 - z0 - .02, .02), 0, -.012, 'vessel2', corner=.01, edge=.005, cell=.16, wear=.16, rim=.30, dirt=.10)
    b.add(plate(rect(2.12, z1 - z0, .02), .022, .004, [rect(2.07, z1 - z0 - .05, .02)], closed=True), 'skid', top(x, h - .004, (z0 + z1) / 2), wear=.3)
    # Vessel: skirt, barrel in two courses with a bolted joint, domed ends, weld beads.
    c = move(x, h - .002, z) @ dress.HOOK
    b.add(lathe([(0, r * .90), (0, r * .96), (.012, r * .96), (.012, r * .92), (.20, r * .92), (.20, r * .90)], 44, 'paint'), 'skid', c, wear=.25)
    dome = lambda base, s: [(base + s * .20 * math.sin(a), r * math.cos(a) ** .72) for a in np.linspace(0, math.pi / 2, 9)]
    low, high = .24, 1.80
    prof = [*dome(low, -1)[::-1], (low + .30, r), (low + .62, r), (1.18, r), (1.50, r), *dome(high, 1)]
    prof[0], prof[-1] = (prof[0][0], 0), (prof[-1][0], 0)
    b.add(lathe(prof, 56, 'paint'), 'vessel2', c, wear=.12, dirt=.16)
    for yy in (low + .01, .66, high - .01):              # welds
        b.add(torus(r + .001, .006, 56, 6, 'metal', centre=yy), 'iron', c)
    for yy in (1.145, 1.175):                            # the joint between the courses
        b.add(lathe([(yy, r - .01), (yy, r + .052), (yy + .003, r + .055), (yy + .024, r + .055), (yy + .027, r + .052), (yy + .027, r - .01)], 56, 'metal'), 'iron', c, dirt=.1)
    for i in range(26):
        a = i * 360 / 26 + 4
        for yy, f in ((1.202, 1), (1.145, -1)):
            b.add(nut(.013, .012), 'steel', c @ turn('x', a) @ move(yy, r + .032, 0) @ turn('y', 90 * f))
    # Lagging over the cold end, held by three bands: the frost stays inside.
    b.add(lathe([(1.30, r), (1.30, r + .030), (1.31, r + .038), (1.73, r + .038), (1.74, r + .030), (1.74, r)], 48, 'paint'), 'canvas', c, dirt=.04)
    for yy in (1.36, 1.66):
        b.add(torus(r + .038, .006, 48, 5, 'metal', centre=yy), 'steel', c)
        b.add(box(.05, .030, .018, .003), 'steel', c @ turn('x', 58) @ move(yy, 0, r + .036) @ turn('z', 90))
    # Manhole on its hinge, name plate, sight glass, gauges.
    face = lambda deg, yy, d=0.: move(x, h - .002 + yy, z) @ turn('y', deg) @ move(0, 0, r + d)
    q = face(-26, .74)
    b.add(lathe([(-.03, .150), (.030, .150), (.034, .146), (.034, 0)], 30, 'paint'), 'vessel2', q @ UP, wear=.2)
    b.add(lathe([(.034, 0), (.034, .195), (.038, .199), (.060, .199), (.064, .193), (.066, .12), (.076, .06), (.078, 0)], 30, 'paint'), 'vessel2', q @ UP, wear=.25)
    for i in range(10):
        a = i * 36
        b.add(nut(.014, .014), 'steel', q @ turn('z', a) @ move(0, .172, .064))
    b.add(tube([(-.05, 0, .076), (-.05, 0, .112), (.05, 0, .112), (.05, 0, .076)], .009, 8, radius=.02, caps=False), 'steel', q)
    b.add(box(.36, .235, .006, .002), 'case', face(20, .905, .014), wear=.1)
    for sx in (-1, 1):
        b.add(box(.024, .20, .062, .003, base=True), 'steel', face(20, .905, -.014) @ move(sx * .15, 0, 0))
    q = face(46, .90)
    for yy in (-.46, .34):
        b.add(tube([(0, yy, -.02), (0, yy, .060)], .014, 9, caps=False), 'copper', q)
        b.add(box(.044, .050, .044, .006, base=True), 'copper', q @ move(0, yy, .062))
    b.add(tube([(0, -.44, .062), (0, .32, .062)], .011, 10, 'paint', caps=False), 'glass', q)
    b.add(tube([(0, -.44, .062), (0, .02, .062)], .0118, 10, 'paint', caps=False), 'teal', q)
    for sx in (-1, 1):
        b.add(tube([(sx * .020, -.45, .070), (sx * .020, .33, .070)], .0035, 6, caps=False), 'steel', q)
    # Pipework. Flow: out of the wall, down into the pump, up through the filter side into the crown of the vessel, back into the wall.
    R = .062
    wall_at = lambda px, py, rr: b.add(lathe([(0, 0), (0, rr * 2.1), (.014, rr * 2.1), (.022, rr * 1.3), (.050, rr * 1.2), (.050, 0)], 22, 'paint'), 'girder', move(px, py, WALL - .004) @ UP, wear=.2)
    px, pz, axis = x + .70, .02, h + .185               # pump: shaft along x, inlet at its right end, outlet upwards
    pump(b, move(px - .12, h, pz))
    inlet = px - .12 + .26
    pipe(b, [(inlet, axis, pz), (x + 1.00, axis, pz), (x + 1.00, axis, -.80), (x + 1.00, 1.42, -.80), (x + 1.00, 1.42, WALL)], R, 'vessel2',
         [((inlet + .02, axis, pz), (1, 0, 0)), ((x + 1.00, .72, -.80), (0, 1, 0)), ((x + 1.00, 1.42, -1.36), (0, 0, 1))], dirt=.12, wear=.16)
    wall_at(x + 1.00, 1.42, R)
    v = move(x + 1.00, .98, -.80)                        # gate valve in the riser
    b.add(lathe([(-.11, 0), (-.11, .088), (-.07, .098), (.07, .098), (.11, .088), (.11, 0)], 18, 'paint'), 'vessel2', v @ dress.HOOK, wear=.22)
    b.add(drum(.17, .040, .006, 14, start=.05), 'vessel2', v @ UP, wear=.2)
    handwheel(b, v @ move(0, 0, .275), .115)
    out = px - .12 + .165
    pipe(b, [(out, axis + .12, pz), (out, 1.62, pz), (out, 1.62, pz)][:2] + [(out, 2.38, pz), (x + .02, 2.38, z), (x + .02, 2.18, z)], R, 'vessel2',
         [((out, axis + .20, pz), (0, 1, 0)), ((out, 1.50, pz), (0, 1, 0)), ((x + .02, 2.25, z), (0, 1, 0))], dirt=.12, wear=.16)
    b.add(lathe([(2.10, .13), (2.195, .13), (2.205, .11), (2.205, 0)], 24, 'paint'), 'vessel2', move(x + .02, 0, z) @ dress.HOOK)
    for yy, f in ((.92, 'oxblood'), (1.86, 'oxblood')):              # flow bands
        b.add(lathe([(-.045, R + .0005), (-.045, R + .002), (.045, R + .002), (.045, R + .0005)], 20, 'paint'), f, move(out, yy, pz) @ dress.HOOK, wear=.2)
    b.add(box(.030, .035, .46, .004, base=True), 'girder', move(out - .0, 1.30, pz - .24), wear=.2)       # stay from the riser to the vessel's joint
    b.add(torus(R + .008, .008, 18, 6, 'metal'), 'girder', move(out, 1.30, pz) @ dress.HOOK)
    # Return line, low on the left, through a filter pot into the wall.
    fx, fz = x - .78, .02
    pipe(b, [(x - .30, h + .16, z + .28), (x - .30, h + .16, fz), (fx, h + .16, fz), (fx, h + .30, fz)][0:1] + [(x - .52, h + .16, fz), (fx + .02, h + .16, fz)], .046, 'vessel2', [((x - .52, h + .16, fz), (1, 0, 0))], dirt=.12, wear=.16)
    q = move(fx, h, fz) @ dress.HOOK
    b.add(lathe([(0, 0), (0, .10), (.03, .10), (.05, .135), (.40, .135), (.42, .165), (.445, .165), (.448, .160), (.448, 0)], 30, 'paint'), 'olive', q, wear=.16, dirt=.06)
    b.add(lathe([(.448, 0), (.448, .165), (.470, .165), (.486, .145), (.505, .060), (.505, 0)], 30, 'paint'), 'olive', q, wear=.22)
    for i in range(8):
        a = i * 45 + 20
        b.add(nut(.012, .012), 'steel', q @ turn('x', a) @ move(.470, .150, 0) @ turn('y', 90))
    pipe(b, [(fx, h + .40, fz - .10), (fx, h + .40, -.70), (fx, 1.42, -.70), (fx, 1.42, WALL)], .046, 'vessel2', [((fx, .92, -.70), (0, 1, 0)), ((fx, 1.42, -1.30), (0, 0, 1))], dirt=.12, wear=.16)
    wall_at(fx, 1.42, .046)
    b.add(lathe([(-.05, R * .8), (-.05, R * .77), (.05, R * .77), (.05, R * .8)], 18, 'paint'), 'teal', move(fx, 1.16, -.70) @ dress.HOOK, wear=.2)
    gauge(b, move(fx, h + .62, fz + .005), .062)
    b.add(tube([(fx, h + .50, fz), (fx, h + .62, fz)], .012, 8, caps=False), 'copper')
    # Starter box on a post, its lead in a loop down to the motor.
    q = move(x - .96, h, .36)
    b.add(box(.045, .70, .045, .006, base=True), 'skid', q @ move(0, .35, 0), wear=.2)
    b.add(box(.12, .012, .12, .003, base=True), 'skid', q @ move(0, .006, 0))
    q = q @ move(.02, .80, -.02)
    b.add(box(.26, .32, .115, .012), 'olive', q, wear=.14)
    b.add(plate(rect(.235, .295, .015), .006, .002, closed=True), 'olive', q @ move(0, 0, .115), wear=.2)
    for k, c in enumerate((RED, 'teal')):
        b.add(lathe([(0, 0), (0, .022), (.006, .022), (.008, .017), (.020, .016), (.022, 0)], 14, 'paint'), c, q @ move(-.055 + k * .070, -.035, .121) @ UP, wear=.1)
    b.add(box(.018, .050, .022, .004), 'bright', q @ move(.082, -.035, .121) @ turn('z', -30))
    b.add(tube([(x - .97, h + .64, .32), (x - .97, h + .40, .26), (x - .86, h + .04, .20), (x + .02, h + .03, .24), (x + .32, h + .06, .20), (x + .44, h + .20, .10)], .012, 8, 'paint', radius=.10, steps=6, caps=False), 'rubber')
    # A rag over the riser's flange and the log on its hook.
    fold = lambda u, v_: A(x + 1.00 + (u - .5) * .15 + .010 * math.sin(v_ * 9), .775 + .035 * math.cos((v_ - .5) * math.pi) - .34 * max(0, abs(v_ - .42) - .13), -.80 + (v_ - .42) * .16 + .10 * math.tanh((v_ - .42) * 9) + .012 * math.sin(u * 11 + v_ * 4))
    cloth(b, fold, 10, 18, 'denim', .006)
    q = move(x - .94, h + .52, .382)
    b.add(box(.165, .225, .006, .002), 'wood', q)
    b.add(box(.148, .195, .0016, .0004), 'paper', q @ move(0, -.008, .006))
    b.add(box(.070, .024, .014, .003), 'steel', q @ move(0, .100, .006))
    return b


# --------------------------------------------------------------- supply hatch
HATCH_X, SILL = 9.02, .6725


def hazard(b, m, w, h, pitch=.30, lean=.9, depth=.0016):
    """Black and yellow, painted on: slanted plates a hair thick, cut off at the ends of the band."""
    b.add(plate(rect(w, h), depth * .6, .0004, closed=True), 'black', m, wear=.2)
    s = h * lean
    k = -w / 2 - s
    while k < w / 2:
        quad = [(k, -h / 2), (k + pitch / 2, -h / 2), (k + pitch / 2 + s, h / 2), (k + s, h / 2)]
        for edge, keep in ((-w / 2, 1), (w / 2, -1)):    # clip against both ends
            out = []
            for i, p in enumerate(quad):
                q = quad[(i + 1) % len(quad)]
                a, c = (p[0] - edge) * keep, (q[0] - edge) * keep
                if a >= 0:
                    out.append(p)
                if a * c < 0:
                    t = a / (a - c)
                    out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
            quad = out
            if len(quad) < 3:
                break
        if len(quad) >= 3 and abs(sum(quad[i][0] * quad[(i + 1) % len(quad)][1] - quad[(i + 1) % len(quad)][0] * quad[i][1] for i in range(len(quad)))) > 4e-4:
            b.add(plate(quad, depth, .0004, closed=True), 'yellow', m, wear=.34)
        k += pitch


def supply():
    b, x = Body('supplyHatch', FINE, 82), HATCH_X
    # Coaming: heavy cast jambs in front of the leaf, a header that houses the lamp.
    for s in (-1, 1):
        q = [(px * s, pz) for px, pz in ((.905, -.070), (1.075, -.070), (1.075, .055), (1.030, .100), (.930, .100), (.905, .075))]
        b.add(loft([[(x + px, y, -1.535 + pz) for px, pz in q] for y in np.linspace(.60, 2.12, 7)]), 'girder', wear=.18, dirt=.05)
        b.add(box(.022, 1.44, .020, .004), 'rubber', move(x + s * .905, 1.38, -1.500))
        for y in (.92, 1.42, 1.92):
            b.add(box(.165, .13, .030, .008), 'steel', move(x + s * .985, y, -1.440), wear=.15)
            screws(b, move(x + s * .985, y, -1.410), [(-.045, 0), (.045, 0)], .013)
    lid = [(-.085, 0), (.100, 0), (.135, .030), (.135, .285), (.090, .325), (-.085, .325)]
    b.add(loft([[(px, 2.115 + py, -1.535 + pz) for pz, py in lid] for px in np.linspace(x - 1.09, x + 1.09, 9)]), 'girder', wear=.14)
    b.add(plate(rect(1.60, .150, .012), .008, .003, closed=True), 'case', move(x, 2.332, -1.401), wear=.16)
    screws(b, move(x, 2.332, -1.393), corners(1.60, .150, .018), .007)
    b.add(plate(rect(.70, .095, .012), .010, .003, [rect(.63, .050, .008)], closed=True), 'steel', move(x, 2.192, -1.401), wear=.1)
    # Lifting table. Its top carries two tracks of small wheels out of the hatch; calm plate between them.
    y1, half, z0, z1 = SILL, 1.13, -1.60, .74
    mid = (z0 + z1) / 2
    tracks = (-.52, .52)
    edges = (-half + .03, tracks[0] - .095, tracks[0] + .095, tracks[1] - .095, tracks[1] + .095, half - .03)
    for a, c in ((edges[0], edges[1]), (edges[2], edges[3]), (edges[4], edges[5])):
        panel(b, top(x, y1, mid), between(a, c, -(z1 - .035) + mid, -(z0) + mid), 0, -.012, 'tabledeck', corner=.004, edge=.003, cell=.15, wear=.10, rim=.22, dirt=.02)
    for t in tracks:
        b.add(box(.186, .010, z1 - z0 - .04, .002, base=True), 'pit', move(x + t, y1 - .050, mid))
        for s in (-1, 1):
            b.add(box(.010, .046, z1 - z0 - .036, .002, base=True), 'steel', move(x + t + s * .090, y1 - .024, mid), wear=.2)
        for k in range(17):
            z = z0 + .10 + k * (z1 - z0 - .20) / 16
            for s in (-1, 1):
                b.add(drum(.070, .021, .004, 12, start=-.035), 'bright', move(x + t + s * .043, y1 - .022, z))
    for s in (-1, 1):                                    # guard edges, plate frame below
        b.add(box(.032, .086, z1 - z0, .006, base=True), 'yellow', move(x + s * (half - .014), y1 - .027, mid), wear=.38)
        b.add(box(.060, .125, z1 - z0 - .05, .006, base=True), 'skid', move(x + s * (half - .075), y1 - .100, mid - .015), wear=.2)
    span(b, (x - half + .02, y1 - .060, z1 - .036), (x + half - .02, y1 - .060, z1 - .036), [(.028, -.070), (-.022, -.070), (-.034, -.056), (-.034, .040), (-.022, .056), (.028, .056)], 'skid', step=.25, wear=.32)
    hazard(b, move(x, y1 - .066, z1 - .0025), 2 * half - .10, .088)
    # Scissors: two crossed pairs of legs that turn on one pin; rollers at one end, eyes at the other.
    lo, hi, reach = .135, y1 - .165, .92
    for z, f in ((z1 - .16, 1), (z0 + .30, 1)):
        for k, (a, c) in enumerate((((-reach, lo), (reach, hi)), ((-reach, hi), (reach, lo)))):
            zz = z + (k - .5) * .052
            d = np.hypot(c[0] - a[0], c[1] - a[1])
            m = along((x + a[0], a[1], zz), (x + c[0], c[1], zz))
            b.add(box(d + .07, .085, .040, .010, base=True), 'olive', m @ move(d / 2, 0, 0) @ turn('x', 0), wear=.26, dirt=.06)
            for t in (0, d):
                b.add(drum(.075, .030, .004, 14, start=-.0375), 'steel', m @ move(t, 0, 0) @ turn('y', 90))
        b.add(drum(.15, .034, .005, 16, start=-.075), 'steel', move(x, (lo + hi) / 2, z) @ turn('y', 90))
        b.add(nut(.030, .022), 'bright', move(x, (lo + hi) / 2, z + .075))
    for s in (-1, 1):
        b.add(drum(z1 - z0 - .46, .026, .003, 12, start=0), 'steel', move(x + s * .30, lo + (hi - lo) * (.5 + s * .30 / reach / 2), z1 - .16) @ turn('y', 90))
    ram = along((x - .55, .155, -.36), (x + .30, lo + (hi - lo) * (.5 + .30 / reach / 2) - .012, -.36))      # hydraulic ram
    b.add(lathe([(0, 0), (0, .050), (.50, .050), (.505, .056), (.545, .056), (.548, 0)], 20, 'paint'), 'yellow', ram, wear=.25)
    b.add(drum(.42, .024, .003, 14, start=.50), 'bright', ram)
    # Base frame bolted to the deck, control pendant on the corner, hoses into the wall.
    for zz in (z1 - .10, z0 + .24):
        b.add(box(2.14, .070, .085, .008, base=True), 'skid', move(x, .036, zz), wear=.3)
    for s in (-1, 1):
        b.add(box(.085, .070, z1 - z0 - .34, .008, base=True), 'skid', move(x + s * 1.03, .036, mid - .0), wear=.25)
        for zz in (z1 - .10, z0 + .24):
            b.add(plate(rect(.17, .15, .02), .012, .003, closed=True), 'skid', top(x + s * 1.00, .070, zz), wear=.3)
            screws(b, top(x + s * 1.00, .082, zz), [(-.055, 0), (.055, 0)], .015)
    b.add(box(1.9, .30, .010, .002), 'black', move(x, .31, -1.50))
    b.add(tube([(x - .57, .17, -.36), (x - .72, .10, -.50), (x - .80, .12, -1.10), (x - .80, .20, WALL)], .014, 8, 'paint', radius=.12, steps=6, caps=False), 'rubber')
    q = move(x + half - .19, y1 - .184, z1 - .100)
    b.add(box(.17, .115, .075, .010), 'yellow', q, wear=.25)
    for k, c in enumerate((RED, 'black', 'black')):
        b.add(lathe([(0, 0), (0, .017), (.005, .017), (.007, .013), (.014, .012), (.016, 0)], 12, 'paint'), c, q @ move(-.050 + k * .050, .010, .075) @ UP, wear=.1)
    b.add(tube([(.06, -.055, .040), (.06, -.12, .036), (-.10, -.20, -.02), (-.30, -.17, -.10)], .008, 7, 'paint', radius=.06, steps=5, caps=False), 'rubber', q)
    return b


def supplydoor():
    """The oxblood leaf. Origin at its foot on the left, like the plain one: 1.70 x 1.92 round (.85, 1.15), front at z = .05."""
    b, w, h = Body('supplyDoor', FINE, 83), 1.70, 1.92
    m = move(.85, 1.15, .050)
    b.add(box(w - .02, h - .02, .066, .004, base=True), 'girder', m @ move(0, 0, -.070))
    win = rect(.56, .30, .06, (0, .44))
    b.add(plate(rect(w, h, .06), .046, .012, [rect(w - .20, h - .20, .10)], closed=True), 'oxblood', m @ move(0, 0, -.046), wear=.26)
    panel(b, m @ move(0, 0, -.026), rect(w - .19, h - .19, .10), 0, -.014, 'oxblood', [win], corner=0, edge=.002, cell=.17, wear=.08, rim=.30)
    for y in (.13, -.62):                                # pressed stiffeners across the leaf
        b.add(loft([[(px, y + py, pz) for py, pz in ((-.055, -.026), (-.034, -.004), (.034, -.004), (.055, -.026))] for px in np.linspace(-w / 2 + .11, w / 2 - .11, 9)]), 'oxblood', m, wear=.22)
    b.add(plate(rect(.68, .42, .08), .020, .005, [rect(.54, .28, .05)], closed=True), 'girder', m @ move(0, .44, -.028), wear=.2)
    b.add(box(.56, .30, .004, .001), 'glass', m @ move(0, .44, -.036))
    for px, py in [(sx * .305, sy * .175) for sx in (-1, 1) for sy in (-1, 1)] + [(0, .178), (0, -.178)]:
        b.add(nut(.013, .011), 'steel', m @ move(px, .44 + py, -.008))
    # Lever in a dished plate, four dogs round the edge.
    q = m @ move(0, -.25, -.026)
    b.add(lathe([(0, 0), (0, .150), (.008, .150), (.012, .144), (.008, .120), (.004, .110), (.004, 0)], 30, 'paint'), 'girder', q @ UP, wear=.15)
    b.add(lathe([(.004, 0), (.004, .040), (.024, .036), (.028, .030), (.028, 0)], 18), 'steel', q @ UP)
    b.add(box(.250, .034, .014, .006), 'bright', q @ move(.030, 0, .018) @ turn('z', -4), wear=.1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            k = m @ move(sx * (w / 2 - .050), sy * .58, -.004)
            b.add(box(.060, .15, .020, .006), 'steel', k, wear=.15)
            b.add(nut(.016, .010), 'girder', k @ move(0, 0, .018))
    return b


# ---------------------------------------------------------------- incinerator
WASTE = (.80, .96, .86)


def incinerator():
    """Body and its loading flap, both round the unit's own foot; the flue goes back into the wall."""
    b, (w, h, d) = Body('incinerator', FINE, 84), WASTE
    f = d / 2
    b.add(box(w - .08, .075, d - .10, .004, base=True), 'black', move(0, .0375, -.01))
    for s in (-1, 1):
        panel(b, side(s * w / 2, 0, 0, s), rect(d, h - .095, .02, (0, .075 + (h - .095) / 2)), 0, -.022, 'vessel2', [rect(.40, .20, .02, (.10 * s, .66))], corner=.004, edge=.006, cell=.15, wear=.12, rim=.30)
        q = side(s * w / 2, .66, 0, s) @ move(.10 * s, 0, -.010)
        b.add(box(.41, .21, .004, .001), 'black', q @ move(0, 0, -.006))
        for k in range(5):
            b.add(box(.40, .034, .003, .001), 'vessel2', q @ move(0, -.080 + k * .040, .002) @ turn('x', 40))
    panel(b, top(0, h - .014, 0), rect(w + .012, d + .012, .02), 0, -.030, 'stainless', corner=.010, edge=.010, cell=.14, wear=.05, rim=.24, dirt=.06)
    b.add(box(w - .04, h - .14, .012, .002), 'girder', move(0, .075 + (h - .12) / 2, -f + .002))
    # Front: cast frame round the chamber, brick inside, a foot panel with its switches.
    hole = rect(.62, .60, .03, (0, .555))
    panel(b, move(0, 0, f), between(-w / 2, w / 2, .078, h - .045), 0, -.030, 'vessel2', [hole], corner=.008, edge=.006, cell=.13, wear=.14, rim=.30)
    b.add(plate(rect(.70, .68, .04), .012, .004, [rect(.62, .60, .03)], closed=True), 'iron', move(0, .555, f - .001), wear=.1)
    recess(b, move(0, .555, f - .010), .62, .60, .56, 'firebrick', cut=.03, rows=5, dirt=.3)
    for k in range(6):
        b.add(box(.018, .018, .545, .003, base=True), 'iron', move(-.225 + k * .09, .285, f - .30))
    for s in (-1, 1):                                    # fixed knuckles of the flap's hinge
        for x in (.19, .30):
            b.add(drum(.05, .025, .003, 14, start=-.025), 'iron', move(s * x, .245, f + .036))
            b.add(box(.046, .050, .036, .004), 'iron', move(s * x, .222, f))
    q = move(-.13, .155, f)
    b.add(plate(rect(.44, .085, .012), .006, .002, closed=True), 'bezel', q, wear=.1)
    for k, c in enumerate((RED, 'key', 'key')):
        b.add(box(.034, .034, .012, .004), c, q @ move(-.165 + k * .055, 0, .006), wear=.1)
    b.add(lathe([(0, 0), (0, .026), (.004, .026), (.006, .020), (.020, .018), (.022, 0)], 16, 'fins'), 'bezel', q @ move(.120, 0, .006) @ UP, wear=.1)
    b.add(plate(rect(.115, .085, .012), .006, .002, closed=True), 'bezel', move(.255, .155, f), wear=.1)
    # Flue with a pierced guard as high as a hand could touch it.
    r = .050
    pipe(b, [(0, h - .03, -.24), (0, 1.42, -.24), (0, 1.42, WALL + .39)], r, 'iron', [((0, 1.30, -.24), (0, 1, 0))], dirt=.2)
    b.add(lathe([(0, r), (0, r * 2.0), (.012, r * 2.0), (.020, r * 1.25), (.020, r)], 20), 'iron', move(0, h - .022, -.24) @ dress.HOOK)
    b.add(lathe([(0, 0), (0, r * 2.2), (.012, r * 2.2), (.020, r * 1.3), (.05, r * 1.2), (.05, 0)], 22, 'paint'), 'girder', move(0, 1.42, WALL + .386) @ UP, wear=.2)
    b.add(lathe([(h + .02, r * 1.55), (h + .02, r * 1.62), (1.24, r * 1.62), (1.24, r * 1.55)], 24, 'mesh', count=22), 'steel', move(0, 0, -.24) @ dress.HOOK)
    for yy in (h + .03, 1.23):
        b.add(torus(r * 1.60, .005, 24, 6, 'metal', centre=yy), 'steel', move(0, 0, -.24) @ dress.HOOK)
        for a in (0, 120, 240):
            b.add(box(.036, .010, .006, .001, base=True), 'steel', move(0, yy, -.24) @ turn('y', a) @ move(r * 1.3, 0, 0))
    # The flap turns on its lower edge.
    g = Body('incineratorDoor', FINE, 85)
    g.add(box(.655, .60, .022, .004, base=True), 'girder', move(0, .315, -.010))
    g.add(plate(rect(.685, .63, .03), .026, .006, [rect(.575, .52, .05)], closed=True), 'vessel2', move(0, .315, -.005), wear=.28)
    panel(g, move(0, .315, .013), rect(.58, .525, .05), 0, -.012, 'vessel2', corner=0, edge=.002, cell=.12, wear=.10, rim=.36, dirt=.12)
    pull(g, move(0, .525, .012), .24, .012, .040, 'bright')
    g.add(box(.36, .110, .004, .001), 'bezel', move(-.055, .400, .013), wear=.1)
    for sx in (-1, 1):
        g.add(box(.050, .11, .018, .005), 'iron', move(sx * .295, .50, .020), wear=.1)
        g.add(drum(.054, .025, .003, 14, start=-.027), 'steel', move(sx * .245, 0, 0))
        g.add(box(.046, .060, .022, .004, base=True), 'steel', move(sx * .245, .032, .004))
    screws(g, move(0, .315, .021), corners(.685, .63, .026), .009)
    return [b, g]


# -------------------------------------------------------------- pilots' desks
DESK = .785                                              # top of the control surface: under the elbows of whoever sits at SIT = .60 (seats.py)


def desk():
    """One of three: middle of its foot at x = 0, floor at 0, z as in the cabin. The glass (z -.45) and the switches are not part of it.

    The surface reaches out over the sitter's knees; the instruments stand on a sloped riser between it and the screen.
    """
    b, w = Body('pilotDesk', FINE, 86), 1.56
    under_ = DESK - .083
    side_ = [(1.24, 0), (-.10, 0), (-.16, .05), (-.360, .59), (-.360, under_ + .002), (.350, under_ + .002), (.392, 1.212), (1.24, 1.212)]                  # -z, y
    for s in (-1, 1):                                    # cheeks: cut plate with a rolled edge, a hand hole's worth of holes to save weight
        b.add(plate([(-p, q) for p, q in side_][::-1], .060, .012, [rect(.30, .30, .08, (-.72, .38))], closed=True), 'shell', side(s * (w / 2 - .062), 0, 0, 1) @ np.diag([-1., 1, 1, 1]) if s > 0 else side(-(w / 2 - .062), 0, 0, -1), wear=.16)
    # Set back between the cheeks: kick plate, service covers of unequal size, an air grille, a rail for tired feet.
    z, mid = .060, .480
    big, small, vent = rect(.62, .34, .03, (-.340, mid)), rect(.50, .34, .03, (.400, mid)), rect(.62, .10, .02, (-.340, .225))
    panel(b, move(0, 0, z), between(-.722, .722, .12, under_), 0, -.020, 'case', [big, small, vent], corner=.004, edge=.004, cell=.17, wear=.05, rim=.34)
    b.add(box(1.44, .13, .30, .004, base=True), 'black', move(0, .062, -.12))
    for (cx, cy), (cw, ch) in (((-.340, mid), (.62, .34)), ((.400, mid), (.50, .34))):
        q = move(cx, cy, z)
        b.add(box(cw + .004, ch + .004, .003, .001), 'black', q @ move(0, 0, -.018))
        panel(b, q, rect(cw - .012, ch - .012, .026), .004, -.014, 'shell', corner=.006, edge=.004, cell=.15, wear=.10, rim=.30)
        screws(b, q @ move(0, 0, .004), corners(cw, ch, .038), .010)
    card(b, move(-.50, mid + .100, z + .004))
    q = move(-.340, .225, z - .010)
    b.add(box(.63, .11, .003, .001), 'black', q @ move(0, 0, -.010))
    for k in range(3):
        b.add(box(.62, .031, .003, .001), 'hull2', q @ move(0, -.033 + k * .033, 0) @ turn('x', 40))
    q = move(.400, .235, z)                              # sockets and the leads that go up behind the cover
    b.add(plate(rect(.34, .10, .015), .008, .003, closed=True), 'bezel', q, wear=.12)
    for k in range(4):
        b.add(lathe([(0, 0), (0, .022), (.010, .022), (.012, .017), (.006, .015), (.006, 0)], 14), 'steel', q @ move(-.115 + k * .077, 0, .008) @ UP)
    for k, (c, sag) in enumerate((('rubber', .070), ('wine', .050))):
        b.add(tube([(-.115, 0, .010), (-.115, 0, .060), (-.03, -sag, .070), (.115, -.02, .060), (.115, 0, .010)] if k == 0 else [(-.038, 0, .010), (-.038, 0, .050), (0, -sag, .058), (.039, 0, .050), (.039, 0, .010)], .0085, 7, 'paint', radius=.035, steps=4, caps=False), c, q)
    b.add(drum(1.44, .021, .003, 14, start=-.72), 'bright', move(0, .130, .150))
    # The surface and its padded lip, where wrists rest.
    top_ = [(-1.10, under_), (.330, under_), (.352, under_ + .020), (.352, DESK - .018), (.336, DESK), (-1.10, DESK)]
    b.add(loft([[(x, py, pz) for pz, py in top_] for x in np.linspace(-.80, .80, 9)]), 'bezel', wear=.10)
    lip = [(.352 + .042 * math.cos(a) * (1.0 if math.cos(a) > 0 else .4), (under_ + DESK) / 2 + .001 + .040 * math.sin(a)) for a in np.linspace(0, math.tau, 14, endpoint=False)]
    b.add(loft([[(x, py, pz) for pz, py in lip] for x in np.linspace(-.795, .795, 13)]), 'padding', wear=.05)
    # Riser: gauges, breakers and the intercom's speaker, and a pigeonhole for what must not slide off a desk.
    low, high = A(0, DESK - .004, -.345), A(0, 1.232, -.402)
    n = np.cross(A(1, 0, 0), high - low)
    r = frame((low + high) / 2, (1, 0, 0), n)
    tall = float(np.linalg.norm(high - low))
    nook = (.470, -.010, .40, .270)
    panel(b, r, rect(1.444, tall), 0, -.016, 'case', [rect(nook[2], nook[3], .020, nook[:2])], corner=.004, edge=.004, cell=.15, wear=.04, rim=.28)
    q = r @ move(nook[0], nook[1], -.002)
    recess(b, q, nook[2] + .003, nook[3] + .003, .20, 'olivedark', cut=.020, rows=4)
    b.add(plate(rect(nook[2] + .044, nook[3] + .044, .030), .010, .003, [rect(nook[2], nook[3], .020)], closed=True), 'bezel', q @ move(0, 0, .001), wear=.12)
    b.add(tube([(-nook[2] / 2, -.085, .004), (nook[2] / 2, -.085, .004)], .0055, 8, caps=False), 'bright', q)
    shelf_ = q @ move(0, -nook[3] / 2, -.080)
    dress.mug(b, shelf_ @ move(.105, .001, .015) @ turn('y', -40), 'cream')
    for k, (bw, bh, c) in enumerate(((.026, .205, 'oxblood'), (.020, .190, 'navy'), (.034, .215, 'khaki'), (.016, .180, 'cream'))):
        b.add(box(bw, bh, .145, .002, base=True), c, shelf_ @ move(-.165 + (0, .025, .054, .081)[k], bh / 2 + .001, -.020) @ turn('z', (0, 0, 0, -5)[k]))
    b.add(lathe([(0, 0), (0, .026), (.003, .028), (.080, .028), (.080, .024), (.010, .023), (.010, 0)], 16), 'steel', shelf_ @ move(.010, 0, .010) @ dress.HOOK)
    for a, c in ((-9, 'ochre'), (4, 'signal'), (12, 'black')):
        b.add(drum(.150, .0036, .001, 7, 'paint', start=.012), c, shelf_ @ move(.010, 0, .010) @ turn('z', a) @ turn('x', a * .6) @ dress.HOOK)
    b.add(plate(rect(.455, .205, .018), .008, .003, closed=True), 'bezel', r @ move(-.110, .055, 0), wear=.12)
    for x, rr in ((-.245, .068), (-.090, .068), (.045, .046)):
        gauge(b, r @ move(x, .058, .006), rr)
    for k in range(6):                                   # breakers, one of them out
        e = r @ move(-.285 + k * .052, -.115, 0)
        b.add(box(.036, .052, .012, .003), 'bezel', e)
        b.add(box(.018, .024, .014, .003), 'key' if k != 4 else 'ochre', e @ move(0, .006 if k != 4 else -.007, .008))
    q = r @ move(-.555, .035, 0)
    b.add(lathe([(-.002, .076), (.006, .076), (.009, .070), (.004, .066), (.004, 0)], 28), 'steel', q @ UP, wear=.1)
    for rr, count in ((0, 1), (.018, 6), (.036, 12), (.054, 18)):
        for k in range(count):
            a = k * math.tau / count
            b.add((np.array([(rr * math.cos(a) + px, rr * math.sin(a) + py, .0052) for px, py in circle(.0055, 7)]), [tuple(range(7))], None), 'black', q)
    for k, c in enumerate(('key', RED)):
        b.add(box(.040, .024, .012, .004), c, r @ move(-.582 + k * .054, -.115, 0), wear=.06)
    screws(b, r, corners(1.444, tall, .022), .008)
    # Hood: folded case behind, thick face in front, a deep dark reveal down to the tube.
    ring = lambda ww, y0, y1, zz: [(px, (y0 + y1) / 2 + py, zz) for px, py in rect(ww, y1 - y0, .05)]
    b.add(loft([ring(1.16, 1.21, 2.05, -1.13), ring(1.44, 1.21, 2.17, -.90), ring(1.49, 1.21, 2.20, -.72), ring(1.49, 1.21, 2.20, -.475)]), 'shell', wear=.07)
    b.add(plate(rect(1.51, 1.00, .06, (0, 1.710)), .088, .014, [rect(1.08, .70, .05, (-.10, 1.730))], closed=True), 'case', move(0, 0, -.480), wear=.16)
    screws(b, move(0, 0, -.392), [(sx * .725, yy) for sx in (-1, 1) for yy in (1.28, 1.71, 2.14)] + [(-.45, 2.180), (.25, 2.180)], .010)
    q = move(-.10, 1.730, -.402)
    b.add(plate(rect(1.10, .72, .05), .030, .010, [rect(1.012, .624, .035)], closed=True), 'bezel', q, wear=.14)
    cheek = [[(px, py, zz) for px, py in rect(ww, hh, cc)] for ww, hh, cc, zz in ((1.012, .624, .035, .026), (1.000, .612, .014, -.055))]
    P, F, _ = loft(cheek, closed=False)
    b.add((P, [f[::-1] for f in F], None), 'bezel', q)
    b.add(box(1.02, .63, .010, .002), 'black', q @ move(0, 0, -.058 - .005))
    # Two conduits off the top into the service line, a grab handle, what a pilot sticks to a hood.
    for dx, r in ((-.52, .020), (-.44, .014)):
        b.add(tube([(dx, 2.10, -.86), (dx, 2.60, -.86), (dx, 2.60, -.96)], r, 9, radius=.05, steps=4, caps=False), 'steel')
        b.add(lathe([(0, r * 1.8), (.024, r * 1.8), (.030, r * 1.2), (.030, 0)], 10), 'girder', move(dx, 2.17, -.86) @ dress.HOOK)
    b.add(box(.080, .080, .0012, .0003), 'ochre', move(-.690, 2.055, -.3915) @ turn('z', -5))
    b.add(box(.070, .095, .0012, .0003), 'paper', move(-.700, 1.920, -.3915) @ turn('z', 3))
    return b


# ---------------------------------------------------------------------- berth
BUNK_Z, BUNK_TOP = -.26, .59


def berth():
    """Plinth and brackets of the sleeping capsule, and the bed on its sliding tray. Origin on the floor under the capsule's middle."""
    b, z, l, w = Body('bunkBase', FINE, 87), BUNK_Z, 2.50, 1.36
    b.add(box(l - .14, .06, w - .16, .004, base=True), 'black', move(0, .030, z - .02))
    b.add(box(l - .04, .195, w - .036, .004, base=True), 'black', move(0, .148, z))
    f = z + w / 2
    panel(b, move(0, 0, f), between(-l / 2, l / 2, .045, .256), 0, -.040, 'olive', [rect(1.10, .165, .012, (s * .595, .150)) for s in (-1, 1)], corner=.012, edge=.006, cell=.15, wear=.14, rim=.24)
    for s in (-1, 1):
        q = move(s * .595, .150, f + .004)
        panel(b, q, rect(1.088, .153, .010), 0, -.020, 'olive', [rect(.20, .062, .012, (0, .010))], corner=.004, edge=.004, cell=.14, wear=.16, rim=.30)
        b.add(box(.205, .066, .003, .001), 'black', q @ move(0, .010, -.022))
        b.add(tube([(-.075, .010, -.020), (-.075, .010, .003), (.075, .010, .003), (.075, .010, -.020)], .006, 8, radius=.012, caps=False), 'bright', q)
        for k in (-1, 1):
            catch(b, q @ move(k * .49, .035, 0) @ np.diag([.7, .7, .7, 1.]))
        card(b, q @ move(-.30, .010, 0), .10, .040)
        panel(b, side(s * l / 2, 0, z, s), rect(w - .01, .211, .010, (0, .1505)), 0, -.030, 'olive', corner=.004, edge=.005, cell=.20, wear=.16)
    b.add(box(l - .04, .016, w - .04, .003, base=True), 'girder', move(0, .245, z))
    for x in (-.86, .86):                                # channels the bed's rails run in
        b.add(box(.140, .012, 1.22, .003, base=True), 'steel', move(x, .255, z))
        for s in (-1, 1):
            b.add(box(.010, .058, 1.22, .003, base=True), 'steel', move(x + s * .065, .288, z), wear=.15)
    # Head post and the two lift guides, bolted to the plinth.
    b.add(loft([[(-1.300 + px, y, z + pz * k) for px, pz in rect(.10, .55, .03)] for y, k in ((.050, 1), (.30, 1), (.52, 1), (.615, .86))]), 'girder', wear=.16)
    b.add(box(.030, .16, .34, .006, base=True), 'bezel', move(-1.245, .50, z), wear=.1)
    b.add(tube([(-1.300, .58, z - .22), (-1.300, .640, z - .30), (-1.255, .640, z - .49), (-1.080, .640, z - .49)], .011, 8, radius=.05, steps=5, caps=False), 'steel')      # arm of the reading lamp (bunk.js)
    for s in (-1, 1):
        q = z + s * .72
        b.add(loft([[(-1.21 + px, y, q + pz) for px, pz in rect(.13, .13, .025)] for y in (.05, .30, .60, .640)]), 'girder', wear=.2)
        b.add(plate(rect(.22, .15, .02), .014, .004, closed=True), 'steel', move(-1.16, .150, q + (.066 if s > 0 else -.080)), wear=.2)
        screws(b, move(-1.16, .150, q + .080), [(-.08, -.045), (-.08, .045), (.08, -.045), (.08, .045)] if s > 0 else [], .010)
        b.add(lathe([(.636, .070), (.652, .070), (.656, .060), (.656, .040)], 18), 'steel', move(-1.21, 0, q) @ dress.HOOK)
    # The bed. Its top and the pillow's lie where the plain ones lay: the sleeper sinks no deeper.
    t, top_ = Body('bunkBed', FINE, 88), BUNK_TOP
    t.add(plate(rect(2.40, 1.31, .05), .070, .012, closed=True), 'stainless', top(0, .310, z), wear=.15)
    ml, mw = 2.30, 1.19
    ring = lambda d, y: [(px, y, z + pz) for px, pz in rect(ml - 2 * d, mw - 2 * d, .07)]
    t.add(loft([ring(.030, .378), ring(.004, .395), ring(0, .43), ring(0, .49), ring(.012, .520), ring(.045, .539)]), 'linen')
    for y in (.405, .512):                               # piping round the mattress
        line = [(px, y, z + pz) for px, pz in rect(ml + .004, mw + .004, .07)]
        t.add(rope([*line, line[0]], .005, 6), 'oat')

    def blanket(u, v):
        s, a = u * 1.60 - .48, (v - .5) * 2 * (mw / 2 + .115)
        over = max(0, abs(a) - (mw / 2 - .030))
        c = min(abs(a), mw / 2 + .014 + .006 * math.sin(u * 23 + (a > 0) * 2) * min(1, over * 12)) * np.sign(a)
        lie = top_ - .012 + .009 * math.sin(u * 9 + v * 5) * math.sin(v * 11 + 1) - .010 * (u > .985)
        return (s, lie - .018 * min(1, max(0, abs(a) - mw / 2 + .10) / .07) ** 2 - over * .95, z + c)
    cloth(t, blanket, 34, 30, 'blanketwool', .009)
    turned = lambda u, v: (-.505 + u * .235 + .006 * math.sin(v * 17), top_ + .001 + .005 * math.sin(v * 13 + u * 3) - .012 * (u < .06), z + (v - .5) * (mw - .06))
    cloth(t, turned, 8, 24, 'linen', .008)
    sheet = lambda u, v: (-1.12 + u * .66, .546 + .004 * math.sin(u * 13 + v * 7), z + (v - .5) * (mw - .10))
    cloth(t, sheet, 12, 12, 'linen', .006)
    pillow = [[(-.87 + .235 * f * math.copysign(abs(math.cos(a)) ** .5, math.cos(a)), .515 + y, z + .455 * f * math.copysign(abs(math.sin(a)) ** .5, math.sin(a)) * (1 - .04 * math.sin(a * 3))) for a in np.linspace(0, math.tau, 32, endpoint=False)] for y, f in ((.02, .80), (.050, .97), (.085, 1.), (.120, .96), (.145, .80), (.157, .48), (.160, .20))]
    t.add(loft(pillow), 'linen', tint=1.06)
    return [b, t]


def bodies():
    return [coolant(), supply(), supplydoor(), *incinerator(), desk(), *berth()]
