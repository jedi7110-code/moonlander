"""Fire extinguisher: bottle with its valve, the hose in its clip, the cradle on the wall.

The bottle leaves the wall in Milo's hands (src/obs/incident-extinguisher.js): cradle and hose are pieces of their own, the
lever stays at .634 above the foot, the hose leaves the valve at (.028, .586, -.005).
"""
from slidedoor import *
from joinery import dress
STAND = dress.HOOK                                      # a turned part along +x stands up along +y


def bottle():
    b = Body('extinguisher', FINE, 151)
    r = .116
    dome = [(.425 + .098 * math.sin(a), .030 + .086 * math.cos(a)) for a in np.linspace(0, math.pi / 2 * .97, 9)]
    foot = [(.052 - .046 * math.sin(a), .070 + .046 * math.cos(a)) for a in np.linspace(math.pi / 2, 0, 6)]
    b.add(lathe([(.006, 0), *foot, (.052, r), (.240, r), *dome, (.535, .031), (.560, .031), (.560, 0)], 40, 'paint'), 'firered', STAND, wear=.03)
    b.add(torus(r - .0002, .0016, 40, 5), 'firered', STAND @ move(.0545, 0, 0))
    # Rubber boot, weld at the shoulder, a steel collar with the neck nut.
    b.add(lathe([(0, 0), (0, .098), (.006, .108), (.030, .1195), (.050, .1205), (.053, .1185), (.053, .110)], 36, 'paint'), 'rubber', STAND)
    b.add(torus(.1165, .0014, 40, 5), 'firered', STAND @ move(.428, 0, 0))
    b.add(lathe([(.528, .030), (.528, .043), (.533, .045), (.549, .045), (.553, .041), (.553, .030)], 24), 'steel', STAND)
    b.add((lambda p: (p[0] * [1, 1, 1], p[1], p[2]))(nut(.040, .018)), 'bright', move(0, .551, 0) @ turn('x', -90))
    # Valve: turned body, side outlet for the hose, the gauge's stub in front.
    b.add(lathe([(.565, 0), (.565, .026), (.571, .029), (.590, .029), (.596, .024), (.612, .022), (.616, 0)], 20), 'bright', STAND)
    b.add(box(.046, .040, .036, .006, base=True), 'bright', move(-.004, .612, 0))
    b.add(lathe([(.004, 0), (.004, .0165), (.030, .0165), (.032, .0195), (.041, .0195), (.043, .014), (.043, 0)], 14), 'bright', move(0, .586, -.005) @ turn('y', 8))
    b.add(tube([(0, .572, .018), (0, .548, .040), (0, .542, .062)], .0085, 9, caps=False), 'bright')
    b.add(lathe([(0, 0), (0, .030), (.006, .0365), (.022, .0365), (.027, .0350), (.027, .0322), (.0225, .0318), (.0225, 0)], 28), 'bright', move(0, .542, .060) @ UP)
    # Carrying handle below, squeeze lever above: folded strip, both with rounded edges.
    grip_ = lambda path, w: [[(x + nx * h, y + ny * h, z) for z, h in ((-w, 0), (-w, .0032), (-w + .003, .0052), (w - .003, .0052), (w, .0032), (w, 0), (w - .004, -.0110), (w - .0055, -.0110), (w - .0055, 0), (-w + .0055, 0), (-w + .0055, -.0110), (-w + .004, -.0110))] for x, y, nx, ny in path]

    def folded(points, w, finish, wear):
        p = [np.array(q, float) for q in bend([(*q, 0) for q in points], .030, 4)]
        path = []
        for i, q in enumerate(p):
            t = p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]
            t = t / np.linalg.norm(t)
            path.append((q[0], q[1], -t[1], t[0]))
        b.add(loft(grip_(path, w)), finish, wear=wear)
    folded([(-.030, .606), (.020, .612), (.062, .612), (.118, .624), (.131, .616)], .0165, 'steel', .10)
    folded([(-.034, .636), (-.006, .643), (.050, .641), (.118, .660), (.136, .658)], .0150, 'firered', .08)
    b.add(drum(.042, .0052, .001, 10, start=-.021), 'bright', move(-.018, .633, 0) @ turn('y', 90))
    # Safety pin through both, its ring, a plastic seal.
    b.add(drum(.052, .0027, .0006, 8, start=-.026), 'bright', move(.022, .628, 0) @ turn('y', 90))
    b.add(torus(.0165, .0019, 24, 6), 'bright', move(.022, .6115, .0275) @ turn('y', 12) @ turn('y', 90) @ turn('x', 0))
    b.add(tube([(.022, .628, .020), (.030, .616, .026), (.016, .600, .024), (.004, .606, .024), (.010, .624, .022)], .0012, 5, 'paint', caps=False), 'rail')
    b.add(box(.012, .009, .004, .001, base=True), 'rail', move(.014, .600, .0255))
    # The clip that keeps the hose at the bottle's side.
    b.add(lathe([(.196, .1162), (.196, .1178), (.216, .1178), (.216, .1162)], 40), 'steel', STAND)
    b.add(plate([(-.012, -.026), (.060, -.026), (.072, -.018), (.072, -.012), (.056, -.018), (.0, -.018), (.0, .018), (.056, .018), (.072, .012), (.072, .018), (.060, .026), (-.012, .026)], .018, .002, closed=True), 'steel', move(.122, .197, .012) @ turn('y', 6) @ turn('x', -90))
    return b


def hose():
    b = Body('extinguisherHose', FINE, 152)
    line = bend([(.036, .586, -.006), (.110, .586, -.018), (.176, .540, -.012), (.180, .400, -.002), (.178, .270, .006)], .060, 6)
    b.add(rope(line, .0118, 10), 'rubber')
    for a, c, r in ((0, 2, .0150),):                     # crimped sleeve at the valve
        b.add(rope([(.040, .5862, -.0062), (.050, .5865, -.0078), (.066, .5865, -.0105)], r, 14), 'steel')
    m = frame((.178, .285, .005), (0, 0, 1), (-.02, -1, .05)) @ UP
    b.add(lathe([(-.012, 0), (-.012, .0125), (.004, .0165), (.020, .0165), (.026, .0135), (.080, .0150), (.128, .0215), (.133, .0228), (.138, .0215), (.138, .0185), (.120, .0140), (.120, 0)], 20, 'paint'), 'rubber', m)
    b.add(torus(.0212, .0017, 20, 5), 'steel', m @ move(.131, 0, 0))
    return b


def mount():
    b = Body('extinguisherMount', FINE, 153)
    b.add(plate(between(-.072, .072, -.030, .560, .020), .008, .003, [between(-.030, .030, .200, .330, .012)], closed=True), 'olivedark', move(0, 0, -.200), wear=.04)
    for s in (-1, 1):
        b.add(box(.007, .56, .026, .002, base=True), 'olivedark', move(s * .0690, .265, -.186), wear=.05)
        b.add(nut(.0085, .007), 'steel', move(s * .044, .520, -.192))
        b.add(nut(.0085, .007), 'steel', move(s * .044, .150, -.192))
    # Shelf the boot stands on, turned up in front.
    seat = [(.131 * math.cos(t), .131 * math.sin(t)) for t in np.linspace(math.pi, 2 * math.pi, 25)] + [(.131, .204), (-.131, .204)]
    b.add(plate(seat, .006, .002, closed=True), 'olivedark', move(0, -.0065, .006) @ turn('x', -90), wear=.04)
    lip = [(.112 * math.sin(a), .112 * math.cos(a)) for a in np.linspace(-1.0, 1.0, 15)]
    b.add(loft([[(x * 1.105, -.004, z * 1.105 + .006), (x * 1.140, -.004, z * 1.140 + .006), (x * 1.140, .026, z * 1.140 + .006), (x * 1.105, .026, z * 1.105 + .006)] for x, z in lip]), 'olivedark', wear=.06)
    # Two spring arms, open in front: pulled forwards, the bottle comes free.
    for y in (.150, .404):
        r0, r1 = .1185, .1235
        sweep = np.linspace(math.radians(50), math.radians(310), 34)
        line = [(math.sin(a), math.cos(a)) for a in sweep]
        b.add(loft([[(x * r0, y - .013, z * r0), (x * r1, y - .013, z * r1), (x * r1, y + .013, z * r1), (x * r0, y + .013, z * r0)] for x, z in line], band='metal'), 'steel', wear=.1)
        b.add(box(.052, .036, .076, .004, base=True), 'olivedark', move(0, y, -.158), wear=.12)
        for s in (-1, 1):
            x, z = s * .1215 * math.sin(math.radians(50)), .1215 * math.cos(math.radians(50))
            b.add(drum(.030, .0068, .002, 10, start=-.015), 'rubber', move(x, y, z) @ turn('z', 90))
    return b


def bodies():
    return [bottle(), hose(), mount()]
