"""The lounge's coffee machine: an enamelled ship's machine with two bean hoppers, a brew group and a hot water arm.

Origin under its middle, 1.12 m in front of the cabin's own; the wall is at z = -.486. Curtis draws his coffee here
(src/obs/curtis-view.js): the grate is at y = .185, the coffee falls at (-.065, .22) from y = .43, his finger meets the
left key at (-.219, .80, .363). Display, dials, keys and plaques are printed by src/obs/coffee-machine.js.
"""
from slidedoor import *
from joinery import dress, recess, side, top, under
from kit import _area
STAND = dress.HOOK


def cheek(b, s):
    """Side casting in one sweep: foot, waist beside the cup bay, brow over the controls."""
    line = [(-.345, .045), (-.300, .0), (.300, .0), (.352, .030), (.362, .075), (.362, .185), (.335, .225), (.215, .300), (.185, .345), (.185, .600), (.215, .655), (.315, .715), (.345, .760), (.345, 1.330), (.310, 1.395), (.250, 1.425), (-.345, 1.425)]
    line = fillet_(line, .050)
    q = frame((s * .452, 0, 0), (0, 0, -s), (s, 0, 0))
    seen_ = [(-s * z, y) for z, y in line]
    b.add(plate(seen_ if _area(seen_) > 0 else seen_[::-1], .056, .012, closed=True), 'enamel2', q, wear=.05, dirt=.02)
    # a raised trim following the sweep, and the cover's screws
    inner = kit_inset(line, .030)
    b.add(rope([(s * .5085, y, z) for z, y in [*inner, inner[0]]], .0032, 6), 'chrome')
    for z, y in ((-.285, .075), (.295, .105), (-.285, 1.360), (.275, 1.330)):
        b.add(lathe([(0, 0), (0, .0125), (.004, .0115), (.0055, .008), (.0055, 0)], 12), 'chrome', q @ move(-s * z, y, .0555) @ UP)
        b.add(box(.015, .0026, .0010, .0002), 'black', q @ move(-s * z, y, .0608) @ turn('z', 37 + y * 90))


def fillet_(line, r):
    from armour import fillet
    return [tuple(p) for p in fillet(line, r, 5)]


def kit_inset(line, d):
    from kit import inset
    line = line if _area(line) > 0 else line[::-1]
    return [tuple(p) for p in inset(line, d)]


def hopper(b, x):
    """Beans behind smoked glass (the glass itself is the browser's), a steel foot with its slide, a black lid."""
    z = -.075
    m = move(x, 1.435, z) @ STAND
    b.add(lathe([(-.006, 0), (-.006, .128), (.010, .128), (.018, .121), (.040, .121), (.044, .117), (.044, 0)], 32), 'chrome', m)
    b.add(box(.070, .012, .040, .003, base=True), 'handle', move(x, 1.457, z + .134))
    b.add(lathe([(.040, 0), (.040, .109), (.128, .1095), (.136, .100), (.145, .060), (.148, 0)], 30, 'paint'), 'beans', m, tint=.55)
    rng = np.random.default_rng(int(1000 + x * 100))
    bean = lambda q, k: b.add(loft([[(px, .0052 * f * math.cos(a), .0040 * f * math.sin(a)) for a in np.linspace(0, math.tau, 6, endpoint=False)] for px, f in ((-.0088, .35), (-.0045, .95), (.0045, .95), (.0088, .35))]), 'beans', q, tint=(.8 + .7 * k, .8 + .6 * k, .8 + .5 * k))
    for i in range(170):
        if i < 125:
            a, h = rng.uniform(-1.9, 1.9), rng.uniform(.046, .130)
            p, n = (.1095 * math.sin(a), h, .1095 * math.cos(a)), (math.sin(a), .1, math.cos(a))
        else:
            a, r = rng.uniform(0, math.tau), .098 * math.sqrt(rng.uniform())
            p, n = (r * math.sin(a), .1465 - .30 * max(0, r - .055) ** 1 * .9, r * math.cos(a)), (.2 * math.sin(a), 1, .2 * math.cos(a))
        way = np.cross(n, rng.normal(size=3))
        bean(move(x, 1.435, z) @ frame(p, way, n) , rng.uniform())
    for k in range(3):                                   # three ties hold the lid; the glass stands inside them
        a = math.pi + (k - 1) * 1.15
        b.add(drum(.200, .0032, .0006, 8, start=.012), 'chrome', move(x + .1215 * math.sin(a), 1.435, z + .1215 * math.cos(a)) @ STAND)
    b.add(lathe([(.200, 0), (.200, .1185), (.206, .1245), (.222, .1245), (.229, .118), (.236, .060), (.236, 0)], 32, 'paint'), 'handle', m)
    b.add(lathe([(.234, 0), (.234, .022), (.246, .019), (.252, .024), (.262, .024), (.267, .018), (.267, 0)], 20), 'chrome', m)


def group(b):
    """Brew group: a chromed bell over the cup, the filter holder locked into it, one spout."""
    x, z = -.065, .205
    b.add(plate(rect(.190, .180, .030), .235, .010, closed=True), 'enamel2', move(x, .640, -.070), wear=.04)
    m = move(x, 0, z) @ STAND
    b.add(lathe([(.540, 0), (.540, .062), (.546, .070), (.566, .070), (.572, .064), (.640, .060), (.676, .068), (.690, .082), (.724, .086), (.724, 0)], 36), 'chrome', m)
    b.add(lathe([(.4860, 0), (.4860, .050), (.494, .0625), (.524, .0645), (.532, .0685), (.544, .0685), (.546, .060), (.546, 0)], 36), 'chrome', m)
    for k in range(3):
        a = .5 + k * math.tau / 3
        b.add(box(.030, .012, .018, .003, base=True), 'chrome', move(x + .071 * math.sin(a), .537, z + .071 * math.cos(a)) @ turn('y', math.degrees(a)))
    # handle to the right front, out of the way of the hand that brings the cup
    a = math.radians(48)
    q = frame((x, .512, z), (math.sin(a), -.12, math.cos(a)), (0, 1, 0))
    b.add(lathe([(.056, 0), (.056, .0125), (.078, .0105), (.084, .0145), (.092, .0145), (.092, 0)], 16), 'chrome', q)
    b.add(lathe([(.090, 0), (.090, .0125), (.104, .0150), (.135, .0140), (.170, .0165), (.196, .0170), (.206, .0125), (.209, 0)], 18, 'paint'), 'handle', q)
    # spout: straight down over the middle of the cup, .22 out
    b.add(tube([(x, .492, z), (x, .470, z), (x, .458, .220), (x, .424, .220)], .0125, 12, radius=.014, steps=4, caps=False), 'chrome')
    b.add(lathe([(.424, 0), (.424, .0088), (.426, .0125), (.436, .0145), (.452, .0135), (.452, 0)], 16), 'chrome', move(x, 0, .220) @ STAND)
    b.add(drum(.002, .0070, .0003, 12), 'black', move(x, .4232, .220) @ STAND)


def machine():
    b = Body('coffeeMachine', FINE, 161)
    for s in (-1, 1):
        cheek(b, s)
    # Case between the cheeks: back, top, the brow with the controls, the foot.
    b.add(box(.910, 1.400, .050, .004, base=True), 'enamel2', move(0, .720, -.310))
    b.add(box(.910, .640, .420, .006, base=True), 'enamel2', move(0, 1.085, -.090))
    panel(b, move(0, 0, .300), between(-.450, .450, .738, 1.402), .020, -.010, 'stainless', corner=.020, edge=.006, cell=.20, wear=.03, rim=.15)
    b.add(box(.900, .055, .220, .010, base=True), 'enamel2', move(0, .762, .200))
    panel(b, top(0, 1.418, -.010), rect(.900, .640), .012, -.010, 'stainless', corner=.02, edge=.005, cell=.22)
    # Frames for the plaque, the display, two dials, two keys: what is printed lies inside them.
    f = move(0, 0, .3195)
    b.add(plate(rect(.838, .118, .014, (0, 1.345)), .012, .004, [rect(.804, .100, .008, (0, 1.345))], closed=True), 'chrome', f)
    b.add(box(.812, .108, .0035, .0006), 'handle', f @ move(0, 1.345, 0))
    b.add(plate(rect(.505, .345, .030, (-.150, 1.090)), .032, .010, [rect(.440, .260, .012, (-.150, 1.090))], closed=True), 'handle', f)
    b.add(plate(rect(.452, .272, .016, (-.150, 1.090)), .034, .0015, [rect(.440, .260, .012, (-.150, 1.090))], closed=True), 'chrome', f)
    b.add(box(.450, .270, .0100, .0006), 'black', f @ move(-.150, 1.090, 0))
    for y, r in ((1.185, .086), (.980, .070)):
        b.add(lathe([(0, 0), (0, r), (.008, r), (.016, r - .006), (.016, 0)], 36), 'chrome', f @ move(.315, y, 0) @ UP)
    b.add(lathe([(.012, 0), (.012, .078), (.050, .076), (.060, .072), (.062, .0665), (.053, .0655), (.053, 0)], 36), 'chrome', f @ move(.315, 1.185, 0) @ UP)
    knob = move(.315, .980, .3355)
    rows = []
    for zz, r in ((0, .053), (.004, .0555), (.034, .0535), (.040, .049)):
        rows.append([((r - (.0028 if k % 2 else 0)) * math.cos(k * math.tau / 48), (r - (.0028 if k % 2 else 0)) * math.sin(k * math.tau / 48), zz) for k in range(48)])
    b.add(loft(rows), 'handle', knob)
    b.add(lathe([(.039, 0), (.039, .036), (.0415, .034), (.0415, 0)], 28), 'chrome', knob @ UP)
    b.add(box(.0065, .026, .0022, .0005), 'signal', knob @ turn('z', -28) @ move(0, .026, .0405))
    for k in range(7):
        t = math.radians(-120 + 40 * k)
        b.add(box(.0035, .010, .0012, .0003), 'handle', f @ move(.315 + .0775 * math.sin(t) * .97, .980 + .0775 * math.cos(t) * .97, .0005) @ turn('z', -math.degrees(t)))
    for x in (-.219, .219):
        soft.stack(b, move(x, .800, 0), [(.310, .424, .156, .016), (.326, .424, .156, .016), (.330, .418, .150, .014)], 'handle')
        soft.stack(b, move(x, .800, 0), [(.322, .408, .142, .014), (.352, .408, .142, .014), (.3600, .400, .134, .012), (.3615, .392, .130, .011)], 'chrome')
    # The cup bay: a ribbed back that shines a little, its ceiling dark round the lamp.
    b.add(loft([[(x, .160, z), (x, .745, z), (x, .745, -.292), (x, .160, -.292)] for x, z in [(-.446 + .892 * k / 48, -.100 + (.0045 if k % 4 in (1, 2) else 0)) for k in range(49)]], band='metal'), 'stainless', dirt=.04)
    b.add(box(.890, .020, .330, .003, base=True), 'handle', move(0, .738, .070))
    b.add(plate(rect(.560, .050, .010), .012, .003, [rect(.534, .026, .004)], closed=True), 'chrome', under(0, .7285, .070))
    group(b)
    # Hot water arm on its ball joint, a rubber sleeve to swing it by.
    b.add(lathe([(0, 0), (0, .030), (.010, .030), (.016, .020), (.016, 0)], 20), 'chrome', under(.265, .7285, .110) @ UP)
    b.add(lathe([(.006, 0), (.010, .014), (.018, .0185), (.028, .0185), (.036, .012), (.038, 0)], 16), 'chrome', under(.265, .7285, .110) @ UP)
    b.add(tube([(.265, .700, .110), (.265, .610, .128), (.265, .500, .210), (.265, .412, .210)], .0085, 12, radius=.050, steps=6, caps=False), 'chrome')
    b.add(rope([(.265, .600, .1354), (.265, .580, .1504), (.265, .555, .1690)], .0135, 12), 'rubber')
    b.add(lathe([(.402, 0), (.402, .0080), (.404, .0110), (.424, .0118), (.428, .0085), (.428, 0)], 16), 'chrome', move(.265, 0, .210) @ STAND)
    # Drip tray: a deep drawer with a lip to pull it by, the grate of round bars.
    b.add(box(.910, .110, .560, .006, base=True), 'enamel2', move(0, .067, -.010))
    soft.stack(b, move(0, .098, 0), [(.270, .892, .134, .018), (.356, .892, .134, .018), (.366, .878, .120, .014)], 'stainless', wear=.06)
    b.add(tube([(-.36, .146, .352), (-.36, .158, .378), (.36, .158, .378), (.36, .146, .352)], .0075, 9, radius=.016, steps=4, caps=False), 'chrome')
    b.add(plate(rect(.455, .080, .010, (0, .107)), .0045, .0015, closed=True), 'handle', move(0, 0, .3655))
    b.add(box(.880, .004, .430, .001, base=True), 'pit', move(0, .1615, .115))
    b.add(plate(rect(.890, .452, .024), .022, .005, [rect(.850, .412, .014)], closed=True), 'chrome', top(0, .1615, .115))
    for i in range(27):
        b.add(tube([(-.416 + i * .032, .1805, -.095), (-.416 + i * .032, .1805, .325)], .0045, 7, caps=False), 'chrome')
    for z in (-.030, .115, .260):
        b.add(box(.862, .010, .008, .002, base=True), 'chrome', move(0, .1735, z))
    # Hoppers, and the low rail round the cup warmer.
    for x in (-.225, .225):
        hopper(b, x)
    b.add(tube([(-.420, 1.428, -.270), (-.420, 1.478, -.270), (-.420, 1.478, .255), (.420, 1.478, .255), (.420, 1.478, -.270), (.420, 1.428, -.270)], .0065, 9, radius=.045, steps=5, caps=False), 'chrome')
    for x, z in ((-.420, 0), (.420, 0), (-.375, .255), (0, .255), (.375, .255)):
        b.add(tube([(x, 1.426, z), (x, 1.478, z)], .0050, 8, caps=False), 'chrome')
        b.add(lathe([(0, 0), (0, .012), (.004, .012), (.006, .006), (.006, 0)], 12), 'chrome', move(x, 1.429, z) @ STAND)
    # On the wall: two rails, a gusset under each, water in, waste out.
    for s in (-1, 1):
        x = s * .330
        b.add(box(.075, 1.260, .160, .005, base=True), 'girder', move(x, .700, -.410), wear=.06)
        b.add(plate([(-.486, .010), (.240, .010), (.240, -.014), (-.330, -.105), (-.486, -.105)][::1], .012, .002, closed=True), 'girder', frame((x - .006, 0, 0), (0, 0, 1), (-1, 0, 0)) , wear=.1)
        b.add(box(.075, .012, .700, .003, base=True), 'girder', move(x, .004, -.120))
    for x, r, finish in ((.150, .011, 'copper'), (.200, .016, 'rubber')):
        b.add(tube([(x, .020, -.250), (x, -.050, -.250), (x, -.050, -.490)], r, 10, 'paint' if finish == 'rubber' else 'metal', radius=.040, steps=5, caps=False), finish)
        b.add(lathe([(0, 0), (0, r * 2.0), (.006, r * 2.0), (.010, r * 1.3), (.010, 0)], 14), 'steel', move(x, -.050, -.4868) @ UP)
    # Warm air leaves by the right cheek.
    shell.louvre(b, side(.5075, 1.090, -.060, 1), .260, .180, 6)
    return b


def bodies():
    return [machine()]
