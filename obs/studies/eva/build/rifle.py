"""The laser rifle, written as it stands in the rack: muzzle up (+y), grip to the right (+x), its left side to the viewer (+z).

A deep box of a gun: dark machined body, scarred ivory armour bolted over it in a few large pieces, a round pump
light behind, a row of charge windows sunk between two armour strips, a finned back and an eight-sided muzzle.
"""
import math
import numpy as np
from kit import A, Node, Sheet, bar, block, bolt, circle, euler, flat, move, plate, rod, rounded, smooth, torus, tube, turned
from suit import hose, wound

DEEP = .058  # half the thickness of the dark body


def face(side, x, y, z):
    return flat((x, y, side * z), (side, 0, 0), (0, -1, 0), (0, 0))


def guard(n, outline, z, at, radii=.010, seats=(), finish='armour', both=True, **k):
    """A folded armour plate on the side: outline in (x, towards the butt) about `at`; the same on the far side."""
    for side in (1, -1) if both else (1,):
        o = [(side * x, t) for x, t in outline][::side]
        r = radii if np.isscalar(radii) else list(radii)[::side]
        g = Sheet(face(side, at[0], at[1], z), o, r, **{**dict(thick=.0080, raise_=.0050, flange=.0085, ramp=.0070), **k})
        n.add(g.build(), finish)
        for s, t in seats:
            n.add(g.on(bolt(.0042), side * s, t), 'cast', 'bolt.0042cast')


def slab(points, depth, z=0., r=.004, corner=.008, holes=()):
    return move(plate(rounded(points, corner, 3), depth, r, holes), (0, 0, z))


def across(points, thick, y, r=.003, corner=.010):
    """A plate lying across the barrel: outline in (x, z)."""
    return move(plate(rounded([(x, z) for x, z in points], corner, 3), thick, r), (0, y, 0), euler(x=90))


OCT = lambda a, b, c: [(-a + c, -b), (a - c, -b), (a, -b + c), (a, b - c), (a - c, b), (-a + c, b), (-a, b - c), (-a, -b + c)]


def rifle():
    n, glow = Node('rifle'), Node('glow')
    both = lambda f: [f(s) for s in (1, -1)]
    # ---- dark body, stock and butt
    n.add(slab([(-.078, -.315), (.058, -.315), (.074, -.270), (.080, .440), (-.080, .440), (-.084, -.250)], DEEP * 2, r=.007, corner=.012), 'gun')
    n.add(slab([(-.064, -.592), (.092, -.592), (.088, -.500), (.050, -.345), (.052, -.290), (-.074, -.290)], .068, r=.007, corner=.012), 'gun')
    n.add(move(block((.172, .026, .062), .009, 2), (.014, -.600, 0)), 'rubber')
    for i in range(5):
        n.add(move(block((.019, .010, .066), .003), (-.050 + i * .032, -.612, 0)), 'rubber', 'shoe')
    guard(n, [(-.052, -.110), (.018, -.110), (.034, -.080), (.062, .078), (.054, .094), (-.046, .094), (-.056, .080)], .0345, (0, -.462), .010, [(-.042, -.099), (.014, -.099), (.048, .083), (-.044, .083)])
    for z in (1, -1):
        for y, w in ((-.415, .042), (-.452, .050), (-.489, .058)):
            n.add(move(block((w, .017, .006), .0025), (.000 + (w - .042) * .3, y, z * .0425)), 'black')
    n.add(move(block((.030, .150, .046), .008, 2), (-.074, -.440, 0)), 'armour')
    for y in (-.500, -.380):
        n.add(move(block((.016, .012, .050), .003), (-.080, y, 0)), 'cast')
    # ---- rear armour with the pump light
    guard(n, [(-.076, -.128), (.030, -.128), (.066, -.090), (.070, .030), (.044, .108), (.000, .134), (-.076, .134)], DEEP + .0095, (0, -.140), (.012, .014, .018, .020, .018, .012, .010),
          [(-.064, -.116), (.026, -.116), (.058, .026), (-.064, .122), (-.002, .122)], thick=.0110, raise_=.0060, flange=.0100)
    for z in (1, -1):
        o = (.004, -.092, z * (DEEP + .0150))
        ring = lambda p: [(h * z, r) for h, r in p]
        n.add(turned(ring([(-.006, .042), (.005, .042), (.009, .038), (.009, .033), (.0035, .031)]), 'z', o, 32), 'cast')
        n.add(torus(.0355, .0024, 'z', (o[0], o[1], o[2] + z * .0088), 30, 6), 'steel')
        glow.add(turned(ring([(-.002, .0312), (.0050, .0300), (.0085, .0215), (.0095, .0080)]), 'z', o, 30), 'lens')
        for i in range(8):
            g = i * math.tau / 8 + .2
            n.add(move(block((.0040, .0080, .0040), .0012), (o[0] + .0385 * math.cos(g), o[1] + .0385 * math.sin(g), o[2] + z * .0080), euler(z=math.degrees(g) - 90)), 'black', 'tooth')
        # Service slots and a warning tab on the plate.
        for i in range(3):
            n.add(move(block((.036, .0065, .006), .002), (-.036 + .006 * i, -.206 - i * .0135, z * (DEEP + .0150))), 'black', 'vent')
        n.add(move(block((.016, .030, .006), .002), (.040, -.196, z * (DEEP + .0145))), 'brass')
        n.add(move(block((.022, .013, .008), .003), (-.050, -.034, z * (DEEP + .0150))), 'cast')
    # ---- front armour: two strips with the charge windows between them
    guard(n, [(-.032, -.205), (.016, -.205), (.026, -.190), (.026, .150), (.012, .176), (-.032, .176)], DEEP + .0095, (-.046, .226), (.010, .010, .010, .014, .012, .010),
          [(-.022, -.195), (.015, -.186), (.015, .110), (-.022, .166), (-.022, -.020)], thick=.0110, raise_=.0055)
    guard(n, [(-.016, -.205), (.024, -.205), (.024, .120), (.010, .168), (-.018, .168), (-.018, -.190)], DEEP + .0095, (.054, .226), (.010, .010, .016, .012, .010, .010),
          [(.014, -.195), (-.009, -.186), (.014, .070), (-.008, .158)], thick=.0110, raise_=.0055)
    for z in (1, -1):
        n.add(move(block((.062, .372, .010), .003), (.008, .238, z * (DEEP + .0005))), 'black')
        for i in range(5):
            y = .118 + i * .034
            glow.add(move(plate(rounded([(-.0175, -.0165), (.0175, -.0085), (.0175, .0165), (-.0175, .0085)], .003, 2), .007, .0016), (.0085, y, z * (DEEP + .0060))), 'lens')
            n.add(move(block((.044, .0045, .010), .0015), (.0085, y + .0170, z * (DEEP + .0060)), euler(z=13)), 'cast', 'webs')
        for i in range(5):
            n.add(move(block((.040, .0085, .012), .0025), (.0085, .310 + i * .0215, z * (DEEP + .0045))), 'gun', 'gill')
        for y in (.085, .410):
            n.add(move(block((.052, .012, .016), .004), (.008, y, z * (DEEP + .0040))), 'cast')
    # ---- back of the gun: fins between two armour rails
    n.add(move(block((.030, .420, .060), .005), (-.088, .215, 0)), 'gun')
    for i in range(21):
        n.add(move(block((.030, .0085, .074), .0025), (-.092, .030 + i * .0185, 0)), 'cast', 'fin')
    for z in (1, -1):
        n.add(move(block((.026, .405, .017), .005, 2), (-.093, .218, z * .0465)), 'armour')
        for y in (.045, .215, .392):
            n.add(move(move(bolt(.0042), (0, 0, 0), euler(z=90)), (-.106, y, z * .0465)), 'cast', 'bolt.0042cast')
    n.add(move(block((.034, .180, .092), .010, 2), (-.082, -.130, 0)), 'armour')
    n.add(move(block((.012, .120, .050), .004), (-.101, -.130, 0)), 'cast')
    # ---- sight on its mount
    for y in (-.176, -.086):
        n.add(move(block((.034, .018, .030), .004), (-.114, y, 0)), 'cast')
    n.add(turned([(-.252, .0165), (-.246, .0205), (-.222, .0205), (-.216, .0160), (-.046, .0160), (-.040, .0215), (.006, .0230), (.012, .0230), (.014, .0205), (.006, .0190)], 'y', (-.143, 0, 0), 24), 'gun')
    n.add(turned([(.002, .0190), (.0080, .0190), (.0105, .0080)], 'y', (-.143, 0, 0), 22), 'lens')
    n.add(turned([(-.200, .0185), (-.196, .0205), (-.074, .0205), (-.070, .0185)], 'y', (-.143, 0, 0), 24), 'armour')
    for y in (-.176, -.086):
        n.add(turned([(y - .008, .0215), (y - .006, .0235), (y + .006, .0235), (y + .008, .0215)], 'y', (-.143, 0, 0), 22), 'cast')
    n.add(turned([(-.176, .0085), (-.164, .0085), (-.162, .0065)], 'x', (0, -.131, 0), 12), 'steel')
    # ---- grip and trigger
    n.add(move(plate(rounded([(.050, -.262), (.158, -.306), (.180, -.262), (.164, -.238), (.060, -.196)], .012, 4), .038, .010, seg=3), (0, 0, 0)), 'rubber')
    for i in range(5):
        n.add(move(block((.0065, .046, .0425), .002), (.092 + i * .015, -.2535 - i * .0062, 0), euler(z=-22)), 'black', 'gripband')
    n.add(move(block((.012, .054, .044), .005), (.173, -.284, 0), euler(z=-24)), 'gun')
    n.add(bar(smooth([(.060, -.186, 0), (.106, -.188, 0), (.120, -.160, 0), (.114, -.112, 0), (.096, -.096, 0), (.060, -.094, 0)], 5), .018, .0055, lambda p: (p[0] - .077, p[1] + .14, 0)), 'cast')
    n.add(tube([(.058, -.152, 0), (.080, -.156, 0), (.092, -.168, 0)], .0052, 8, 5), 'steel')
    # ---- belly: battery and the ribbed fore-end
    n.add(move(block((.050, .120, .078), .009, 2), (.092, -.018, 0)), 'armour')
    n.add(move(block((.012, .076, .050), .004), (.116, -.018, 0)), 'cast')
    n.add(move(block((.040, .250, .070), .010, 2), (.092, .190, 0)), 'gun')
    for i in range(9):
        n.add(move(block((.022, .0120, .076), .004), (.105, .086 + i * .026, 0)), 'rubber', 'rib')
    n.add(move(block((.046, .060, .086), .010, 2), (.082, .362, 0)), 'armour')
    hose(n, [(.112, .024, .022), (.128, .046, .030), (.112, .068, .038), (.090, .082, .040)], .0068, 'black')
    hose(n, [(.060, -.330, .026), (.094, -.352, .040), (.092, -.388, .040), (.066, -.408, .030)], .0072, 'black')
    # ---- neck and muzzle
    n.add(across(OCT(.0642, .0536, .022), .080, .468), 'cast')
    for y in (.4485, .4895):
        n.add(across(OCT(.070, .060, .024), .012, y), 'gun')
    n.add(across(OCT(.088, .074, .032), .040, .516, .006), 'gun')
    n.add(across(OCT(.080, .067, .029), .078, .562, .005), 'cast')
    for sx in (1, -1):
        for sz in (1, -1):
            t = np.array(euler(y=45 * (1 if sx * sz > 0 else -1)))
            n.add(move(block((.046, .092, .014), .005, 2, top=(.80, 1)), (sx * .0705, .556, sz * .0585), t), 'armour')
            n.add(move(move(bolt(.0042), (0, 0, 0), euler(x=90 * sz)), (sx * .0757, .530, sz * .0637), t), 'cast')
    for sz in (1, -1):
        n.add(move(block((.044, .060, .012), .004), (0, .556, sz * .0700)), 'armour')
        n.add(move(block((.024, .010, .006), .002), (0, .556, sz * .0765)), 'black')
    n.add(across(OCT(.084, .070, .031), .020, .600, .005), 'gun')
    n.add(turned([(.600, .0540), (.612, .0540), (.618, .0500), (.618, .0430), (.606, .0400)], 'y', seg=36), 'steel')
    n.add(turned([(.603, .0405), (.6085, .0400), (.6085, .0310), (.6060, .0290)], 'y', seg=32), 'black')
    n.add(turned([(.604, .0295), (.6110, .0290), (.6125, .0250), (.6080, .0200)], 'y', seg=28), 'brass')
    glow.add(turned([(.605, .0202), (.6090, .0180), (.6105, .0060)], 'y', seg=24), 'lens')
    return [n, glow, cradle()]


def cradle():
    """What holds it on the wall: a rubber-lined shoe under the butt and a latched fork round the neck of the muzzle."""
    n, wall = Node('cradle'), -.196
    foot = -.617
    n.add(move(block((.230, .110, .022), .006), (.014, foot - .018, wall + .008)), 'cast')
    n.add(move(block((.220, .026, .236), .006), (.014, foot - .030, -.078)), 'gun')
    n.add(move(block((.200, .020, .110), .004), (.014, foot - .0090, 0)), 'rubber')
    for x in (-.094, .122):
        n.add(move(block((.016, .066, .120), .005), (x, foot - .002, 0)), 'cast')
        n.add(move(plate(rounded([(-.090, 0), (.070, 0), (-.090, -.078)], .006, 3), .010, .002), (x, foot - .042, -.100), euler(y=-90)), 'cast')
    n.add(move(block((.208, .044, .012), .004), (.014, foot - .010, .062)), 'yellow')
    y = .4690
    n.add(move(block((.190, .110, .022), .006), (0, y, wall + .008)), 'cast')
    n.add(move(block((.070, .024, .130), .008), (0, y, wall + .070)), 'cast')
    jaw = [(-.090, -.072), (.090, -.072), (.090, .052), (.080, .062), (.0640, .062), (.0640, -.032), (.040, -.0535), (-.040, -.0535), (-.0640, -.032), (-.0640, .062), (-.080, .062), (-.090, .052)]
    n.add(move(plate([(x, z) for x, z in jaw], .024, .003), (0, y, 0), euler(x=90)), 'cast')
    n.add(move(block((.196, .022, .012), .003), (0, y, .068)), 'yellow')
    for x in (-.082, .082):
        n.add(turned([(y - .020, .006), (y - .018, .0085), (y + .018, .0085), (y + .020, .006)], 'y', (x, 0, .062), 12), 'steel')
    for x, yy in ((-.082, y + .042), (.082, y + .042), (-.082, y - .042), (.082, y - .042), (-.082, foot + .020), (.112, foot + .020)):
        n.add(move(bolt(.0070, .005), (x, yy, wall + .019), euler(x=90)), 'steel', 'bolt.007steel')
    return n
