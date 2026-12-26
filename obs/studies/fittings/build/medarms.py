"""The two diagnostic arms over the examination couch, and the carrier they hang from.

A link runs from its joint at the origin along +y to the next joint at LINK; all its pins lie along z, so the arm folds in
one plane. src/obs/medical-rig.js places the links, the turrets and the heads; nothing there has moved.
"""
from soft import *

LINK = .98


def tower_(b, rows, finish, n=4, at=(0., 0.), **more):
    """A casting along y: rows (y, width, depth, corner)."""
    rings = [[(at[0] + x, y, at[1] - z) for x, z in rounded(w, d, r, n)] for y, w, d, r in rows]
    b.add(loft(rings), finish, **more)


def pin(b, y, r, half, cap='medgrey', x=0.):
    """What shows of a joint: a bearing cap each side, its ring of screws."""
    for s in (-1, 1):
        m = frame((x, y, s * half), (1, 0, 0), (0, 0, s))
        b.add(lathe([(-.004, 0), (-.004, r), (.006, r), (.010, r * .93), (.010, r * .60), (.005, r * .56), (.005, 0)], 30, 'paint'), cap, m @ UP, wear=.12)
        b.add(lathe([(.004, r * .34), (.011, r * .34), (.013, r * .28), (.013, 0)], 20), 'steel', m @ UP, wear=.1)
        for k in range(6):
            a = k * math.tau / 6 + .3
            b.add(nut(r * .075, r * .06), 'steel', m @ move(r * .77 * math.cos(a), r * .77 * math.sin(a), .0095) @ turn('z', k * 25))


def tongue(b, y, r, thick, finish='medwhite'):
    """The single eye that sits in the fork of the next part."""
    b.add(drum(thick, r, .008, 30, 'paint', start=-thick / 2), finish, move(0, y, 0) @ turn('y', 90), wear=.10)


def fork(b, y, r, inner, thick, way, finish='medwhite', neck=.12):
    """Two cheeks round a pin; `way`: where the rest of the part lies (+1 up its y, -1 down)."""
    arc = [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(math.radians(-12), math.radians(192), 17)]
    line = [(-r * .74, neck), (r * .74, neck)]
    outline = [(x, -h) for x, h in arc][::1] + [(-r * .72, neck), (r * .72, neck)]
    if way < 0:
        outline = [(x, -h) for x, h in outline][::-1]
    for s in (-1, 1):
        z = s * (inner + thick / 2)
        b.add(plate(outline, thick, .006, closed=True), finish, move(0, y, z - thick / 2), wear=.10)
    root = y + way * neck
    lo, hi = sorted((root - way * .012, root + way * .022))
    tower_(b, [(lo, r * 1.44, 2 * (inner + thick), .016), (hi, r * 1.40, 2 * (inner + thick), .016)], finish, wear=.08)


def cover(b, y0, y1, w, d, badge):
    """Moulded housing in two halves, a service lid in front, a seam and screws at the sides."""
    tower_(b, [(y0, w * .80, d * .80, .022), (y0 + .010, w * .94, d * .94, .026), (y0 + .028, w, d, .028), (y1 - .028, w, d, .028), (y1 - .010, w * .94, d * .94, .026), (y1, w * .80, d * .80, .022)], 'medwhite', 5, wear=.08, dirt=.02)
    mid, high = (y0 + y1) / 2, y1 - y0
    for s in (-1, 1):
        m = frame((0, mid, s * d / 2), (s, 0, 0), (0, 0, s))
        b.add(plate(rounded(w - .034, high - .080, .012, 3), .0045, .002, closed=True), 'medwhite', m @ move(0, 0, -.0005), wear=.16)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.add(nut(.0052, .0036), 'steel', m @ move(sx * (w / 2 - .027), sy * (high / 2 - .052), .0038) @ turn('z', sy * 40 + sx * 13))
        b.add(plate(rounded(w - .048, .026, .004, 2), .0022, .0008, closed=True), badge, m @ move(0, high * .22, .0036), wear=.15)
        for k in range(4):                               # breathing slots
            b.add(box(w - .062, .0052, .0012, .0004), 'black', m @ move(0, -high * .22 + k * .012, .0036))
        q = frame((s * w / 2, mid, 0), (0, 0, -s), (s, 0, 0))
        b.add(box(.0028, high - .050, .0010, .0003), 'black', q @ move(0, 0, -.0004))


def hose(b, points, r=.0105, clips=()):
    b.add(tube(points, r, 9, 'cable', radius=.05, steps=6, caps=False), 'rubber', tint=1.6)
    for x, y, z in clips:
        m = move(x, y, z)
        b.add(torus(r + .0022, .0030, 14, 5), 'steel', m @ turn('z', 90))
        b.add(box(.030, .012, .010, .002, base=True), 'medgrey', m @ move(.012, 0, -r - .003))


def upper(b):
    """Shoulder eye, a tapered neck, the motor housing, the elbow's fork. Cable down the outside."""
    tongue(b, 0, .066, .078)
    tower_(b, [(.045, .098, .074, .018), (.110, .082, .080, .020), (.180, .090, .092, .022)], 'medgrey', wear=.10)
    cover(b, .165, .665, .118, .124, 'medteal')
    tower_(b, [(.650, .092, .098, .022), (.720, .078, .094, .020), (.790, .092, .110, .018)], 'medgrey', wear=.10)
    fork(b, LINK, .070, .043, .020, -1, neck=.175)
    pin(b, LINK, .062, .063)
    for y in (.180, .655):
        tower_(b, [(y - .007, .124, .130, .028), (y + .007, .124, .130, .028)], 'steel', wear=.1)
    hose(b, [(.020, .060, .050), (.074, .150, .050), (.074, .420, .040), (.074, .740, .040), (.092, .880, .020), (.070, .985, .078)], clips=((.074, .240, .046), (.074, .590, .040)))


def lower(b):
    """Slimmer: elbow eye, a gas spring over a polished tube, the wrist's small housing and fork."""
    tongue(b, 0, .066, .078)
    tower_(b, [(.045, .094, .074, .018), (.120, .076, .080, .020), (.260, .080, .084, .022)], 'medwhite', wear=.10)
    tower_(b, [(.252, .096, .098, .024), (.264, .102, .104, .026), (.300, .102, .104, .026), (.312, .092, .094, .024)], 'medgrey', wear=.14)
    b.add(drum(.400, .0330, .002, 22, start=.30), 'bright', turn('z', 90), dirt=.02)
    for y in (.44, .56):                                 # scale rings on the tube
        b.add(torus(.0332, .0022, 22, 5), 'steel', move(0, y, 0) @ turn('z', 90))
    b.add(lathe([(.300, .0130), (.560, .0130), (.564, .0100), (.566, .0062), (.700, .0062)], 12, 'metal'), 'medgrey', move(0, 0, .058) @ turn('z', 90))
    for y in (.306, .700):
        b.add(box(.026, .030, .060, .005, base=True), 'medgrey', move(0, y, .040))
    cover(b, .660, .850, .092, .096, 'medteal')
    tower_(b, [(.838, .074, .078, .018), (.880, .066, .080, .016)], 'medgrey', wear=.10)
    fork(b, LINK, .052, .032, .016, -1, neck=.100)
    pin(b, LINK, .046, .048)
    hose(b, [(.070, -.004, .078), (.084, .090, .050), (.066, .220, .036), (.060, .420, .026), (.060, .680, .034), (.060, .860, .030), (.044, .950, .062)], .0090, clips=((.060, .500, .028),))
    b.add(box(.044, .012, .010, .002, base=True), 'medgrey', move(.044, .500, .020))


def turret(b):
    """Under the carrier: slewing ring, a cast yoke, the shoulder's two cheeks. Its pin is the origin."""
    b.add(lathe([(-.100, .148), (-.084, .148), (-.080, .140), (-.080, .118), (-.050, .110), (-.050, 0)][::-1], 40, 'paint'), 'medgrey', turn('z', -90), wear=.12)
    for k in range(12):
        a = k * math.tau / 12
        b.add(nut(.0085, .0065), 'steel', move(.130 * math.cos(a), .0795, .130 * math.sin(a)) @ turn('x', 90) @ turn('z', k * 13))
    for s in (-1, 1):
        cheek = [(.070 * math.cos(a), .070 * math.sin(a)) for a in np.linspace(math.radians(190), math.radians(350), 13)] + [(.082, .060), (-.082, .060)]
        b.add(plate(cheek, .024, .006, closed=True), 'medwhite', move(0, 0, s * .056 - .012), wear=.12)
    pin(b, 0, .060, .068)
    hose(b, [(-.100, .075, .060), (-.092, .020, .064), (-.040, .012, .092), (.020, .055, .062)], .0100)


def scanner(b):
    """Broad flat head: a line of light leaves the window on its underside."""
    tongue(b, 0, .044, .058)
    tower_(b, [(-.075, .070, .062, .016), (-.030, .058, .056, .016), (.010, .050, .054, .014)], 'medgrey', wear=.10)
    rows = [(-.118, .262, .292, .040), (-.112, .282, .312, .048), (-.092, .290, .320, .050), (-.074, .282, .312, .050), (-.058, .220, .250, .046), (-.052, .120, .130, .034)]
    tower_(b, rows, 'medwhite', 6, wear=.10, dirt=.02)
    tower_(b, [(-.104, .2935, .3235, .051), (-.096, .2935, .3235, .051)], 'medteal', 6, wear=.18)
    m = frame((0, -.118, 0), (1, 0, 0), (0, -1, 0))
    b.add(plate(rounded(.232, .200, .022, 4), .008, .003, [rounded(.206, .050, .008, 3)], closed=True), 'medgrey', m @ move(0, 0, -.003), wear=.12)
    b.add(box(.210, .054, .002, .0005), 'black', m @ move(0, 0, -.0005))
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(nut(.0060, .004), 'steel', m @ move(sx * .098, sy * .082, .005))
        # A steel bow each side to pull the head over by hand.
        b.add(tube([(sx * .138, -.084, -.085), (sx * .182, -.084, -.085), (sx * .182, -.084, .085), (sx * .138, -.084, .085)], .0085, 9, radius=.026, steps=4, caps=False), 'bright')
    b.add(plate(rounded(.060, .024, .004, 2), .002, .0008, closed=True), 'latch', frame((0, -.078, .1585), (1, 0, 0), (0, 0, 1)))


def probe(b):
    """Narrow head with two feelers that never touch the patient."""
    tongue(b, 0, .044, .058)
    tower_(b, [(-.070, .064, .062, .016), (-.030, .056, .056, .016), (.010, .050, .054, .014)], 'medgrey', wear=.10)
    tower_(b, [(-.118, .160, .190, .034), (-.110, .182, .212, .042), (-.080, .190, .220, .044), (-.060, .176, .206, .044), (-.050, .100, .110, .030)], 'medwhite', 6, wear=.10, dirt=.02)
    tower_(b, [(-.106, .1885, .2185, .044), (-.098, .1910, .2210, .044)], 'medteal', 6, wear=.18)
    m = frame((0, -.118, 0), (1, 0, 0), (0, -1, 0))
    b.add(plate(rounded(.142, .170, .020, 4), .006, .002, [rounded(.070, .104, .010, 3)], closed=True), 'medgrey', m @ move(0, 0, -.002), wear=.12)
    b.add(box(.074, .108, .002, .0005), 'black', m @ move(0, 0, -.0005))
    for x in (-.060, .060):
        b.add(lathe([(-.004, .015), (.010, .015), (.013, .010), (.030, .0085), (.034, .0050), (.040, .0050), (.042, 0)], 16), 'bright', m @ move(x, -.068, .003) @ UP)
    b.add(tube([(.066, -.074, .098), (.066, -.044, .140), (-.066, -.044, .140), (-.066, -.074, .098)], .0075, 9, radius=.024, steps=4, caps=False), 'bright')


def carrier(b):
    """Folded tray bolted up to the ceiling, two rails under it, the three lamp housings, conduits into the ceiling."""
    y, z = 2.690, -.10
    q = frame((0, y, z), (1, 0, 0), (0, -1, 0))          # its face looks down; y runs towards the viewer
    panel(b, q, rect(3.36, .52, .03), .0, -.060, 'medwhite', corner=.02, edge=.008, cell=.34, wear=.03, rim=.35)
    b.add(box(3.30, .050, .522, .004, base=True), 'medgrey', move(0, y + .040, z))
    for s in (-1, 1):
        b.add(box(3.36, .070, .014, .004, base=True), 'medwhite', move(0, y + .022, z + s * .262), wear=.20)
        for x in np.linspace(-1.56, 1.56, 9):
            b.add(nut(.0075, .006), 'steel', frame((float(x), y + .022, z + s * .269), (1, 0, 0), (0, 0, s)))
    for x in (-1.45, -.50, .50, 1.45):                    # stand-offs up to the plates of the ceiling
        b.add(box(.10, .012, .34, .003, base=True), 'girder', move(x, y + .069, z), wear=.1)
        for dz in (-.12, .12):
            b.add(tube([(x, y + .070, z + dz), (x, 2.872, z + dz)], .012, 8, caps=False), 'steel')
            b.add(nut(.020, .012), 'steel', frame((x, y + .075, z + dz), (1, 0, 0), (0, 1, 0)))
    for rz in (-.32, .13):
        b.add(drum(3.22, .0190, .003, 14, start=-1.61), 'bright', move(0, 2.662, rz), dirt=.04)
        for x in np.linspace(-1.55, 1.55, 6):
            b.add(box(.050, .030, .034, .004, base=True), 'medgrey', move(float(x), 2.678, rz), wear=.15)
    for x in (-1.2, 0., 1.2):                             # lamp housings; the lenses are lit by the page
        m = frame((x, 2.676, .20), (1, 0, 0), (0, -1, 0))
        b.add(plate(rounded(.40, .20, .022, 4), .020, .006, [rounded(.316, .126, .010, 3)], closed=True), 'medwhite', m @ move(0, 0, -.010), wear=.16)
        for sx in (-1, 1):
            b.add(nut(.0065, .005), 'steel', m @ move(sx * .180, 0, .009))
    for s in (-1, 1):                                     # power and gas from the ceiling
        b.add(box(.13, .070, .10, .008, base=True), 'medgrey', move(s * 1.52, y + .030, z - .305), wear=.12)
        b.add(tube([(s * 1.52, y + .060, z - .305), (s * 1.52, 2.872, z - .305)], .020, 10, caps=False), 'steel')
        b.add(tube([(s * 1.46, y + .030, z - .350), (s * 1.30, y + .015, z - .350), (s * 1.18, y + .012, z - .270)], .012, 8, radius=.05, caps=False), 'rubber', tint=1.6)


def bodies():
    out = []
    for k, (name, make) in enumerate(dict(medCarrier=carrier, medTurret=turret, medUpper=upper, medLower=lower, medScanner=scanner, medProbe=probe).items()):
        b = Body(name, FINE, 90 + k)
        make(b)
        out.append(b)
    return out
