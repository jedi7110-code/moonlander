"""Round the grow beds, and small things on the walls: cable drops, the smokers' shelf, the weights.

The beds themselves, their back wall and lamps stay with src/obs/plants.js: they are lit by the grow lamps, which baked
plate does not see. Origin of the rack on the floor under its middle, z as in the cabin.
"""
import math
import numpy as np
import dress
from joinery import *


def rack():
    b = Body('growRack', FINE, 95)
    hose = lambda points, r, **more: b.add(tube(points, r, 8, 'paint', radius=.07, steps=6, caps=False), 'rubber', **more)
    for s in (-1, 1):                                    # posts: folded plate with a hem in front
        panel(b, side(s * 1.4425, 0, -.760, s), rect(.53, 2.46, 0, (0, 1.27)), 0, -.020, 'olive', corner=0, edge=.003, cell=.22, wear=.05, rim=.26)
        panel(b, side(s * 1.3975, 0, -.760, -s), rect(.53, 2.46, 0, (0, 1.27)), 0, -.020, 'olive', corner=0, edge=.003, cell=.22, wear=.05, rim=.26)
        b.add(box(.058, 2.47, .030, .006), 'olive', move(s * 1.420, 1.270, -.510), wear=.10)
        b.add(box(.12, .012, .56, .003, base=True), 'girder', move(s * 1.42, .040, -.76))
        b.add(box(.045, .040, .50, .004, base=True), 'rubber', move(s * 1.42, .020, -.76))
    # Hood over the lamps: it draws the damp air in through three long mouths.
    prof = [(-1.03, 2.480), (-.345, 2.480), (-.330, 2.495), (-.330, 2.600), (-.375, 2.640), (-1.03, 2.640)]
    b.add(loft([[(x, y, z) for z, y in prof] for x in np.linspace(-1.450, 1.450, 9)]), 'olive', wear=.10)
    for x, w in ((-.93, .86), (0, .86), (.93, .86)):
        q = move(x, 2.548, -.330)
        b.add(plate(rect(w + .04, .076, .012), .007, .002, [rect(w, .040, .008)], closed=True), 'olive', q, wear=.12)
        b.add(box(w + .01, .050, .003, .001), 'black', q)
        for k in range(1, 4):
            b.add(box(.008, .044, .006, .002), 'steel', q @ move(-w / 2 + k * w / 4, 0, .001))
    b.add(plate(rect(2.62, .200, .012), .030, .005, closed=True), 'bezel', move(0, 2.380, -.3355), wear=.10)
    for s in (-1, 1):
        b.add(box(.030, .13, .16, .004, base=True), 'olive', move(s * 1.29, 2.425, -.415))
    # Lamp troughs over each bed, level gauges beside them.
    for i in range(3):
        y = 1.80 - i * .62
        b.add(loft([[(x, y + q, z) for z, q in ((-.900, .452), (-.415, .452), (-.402, .440), (-.402, .478), (-.430, .496), (-.900, .496))] for x in np.linspace(-1.320, 1.000, 7)]), 'cab', wear=.06)
        for x in (-1.36, 1.19):
            b.add(box(.10 if x < 0 else .40, .024, .10, .004, base=True), 'olive', move(x, y + .474, -.80))
        q = move(1.20, y + .200, -.6125)
        b.add(box(.176, .460, .044, .012), 'bezel', q, wear=.12)
        b.add(plate(rect(.128, .350, .010), .004, .001, [rect(.112, .332, .006)], closed=True), 'steel', q @ move(0, -.025, .042))
        b.add(lathe([(0, 0), (0, .046), (.006, .046), (.008, .038), (.002, .036), (.002, 0)], 18), 'steel', q @ move(0, .225 - .0, .034) @ UP)
        b.add(box(.060, .040, .346, .004, base=True), 'olive', move(1.20, y + .10, -.780))
    # Feed pipes down both posts and into the tank.
    for s in (-1, 1):
        b.add(tube([(s * 1.350, 2.43, -.860), (s * 1.350, .165, -.860), (s * .800, .165, -.860), (s * .600, .230, -.860)], .021, 9, 'paint', radius=.09, steps=6, caps=False), 'rubber')
        for y in (.62, 1.24, 1.86, 2.30):
            b.add(box(.070, .030, .060, .004, base=True), 'steel', move(s * 1.365, y, -.865))
    # Tank, its lid clamped down, a level window and a drain cock.
    t = move(0, .235, -.590)
    b.add(loft([[(px, .065 + py, pz) for px, pz in [(x_ * f, -.800 + z_ * f) for x_, z_ in rect(1.24, .42, .04)]] for py, f in ((0, .96), (.012, 1.), (.150, 1.), (.285, 1.))]), 'upholstery', wear=.10, dirt=.04)
    b.add(loft([[(px, y, pz) for px, pz in [(x_ * f, -.800 + z_ * f) for x_, z_ in rect(1.28, .45, .05)]] for y, f in ((.350, .985), (.356, 1.), (.382, 1.), (.392, .985))]), 'upholstery', wear=.16)
    for x in (-.575, .575):
        b.add(box(.046, .070, .014, .004), 'steel', move(x, .352, -.582), wear=.1)
    for x in (-.52, .52):
        b.add(box(.10, .070, .36, .006, base=True), 'rubber', move(x, .034, -.80))
    b.add(tube([(.575, .110, -.60), (.575, .110, -.545)], .012, 8, caps=False), 'copper')
    b.add(box(.012, .044, .012, .003, base=True), RED, move(.575, .130, -.555))
    # Recovery cabinet: duct in, fan in a round mouth, trays and instruments screwed to one calm door.
    x0, front_ = 2.030, -.785
    b.add(box(.90, .10, .22, .004, base=True), 'black', move(x0, .050, -.915))
    for s in (-1, 1):
        panel(b, side(x0 + s * .465, 0, (-1.606 + front_) / 2, s), rect(front_ + 1.606, 2.42, 0, (0, 1.30)), 0, -.020, 'olive', corner=0, edge=.004, cell=.24, wear=.05, rim=.28)
    panel(b, top(x0, 2.510, (-1.606 + front_) / 2), rect(.93, front_ + 1.606), 0, -.020, 'olive', corner=0, edge=.004, cell=.30, dirt=.05)
    panel(b, move(x0, 0, front_), between(-.465, .465, .09, 2.510), 0, -.030, 'olive', [circle(.236, 28, (0, 2.180)), rect(.70, .055, .015, (0, .215))], corner=.010, edge=.006, cell=.14, wear=.03, rim=.26)
    b.add(box(.71, .065, .004, .001), 'black', move(x0, .215, front_ - .024))
    screws(b, move(x0, 0, front_), [(sx * .436, y) for sx in (-1, 1) for y in (.13, .86, 1.62, 2.47)], .008)
    q = move(x0, 2.180, front_)
    ring = [(-.070, .234), (.120, .234), (.140, .238), (.150, .250), (.140, .262), (.010, .272), (0, .290), (-.004, .290)]
    b.add(lathe(ring[::-1], 36, 'paint'), 'olivedark', q @ UP, wear=.14)
    b.add(lathe([(-.073, .2345), (-.069, .2345), (-.069, 0)], 30, 'paint'), 'black', q @ UP)
    for k in range(5):
        h = math.sqrt(max(.236 ** 2 - ((k - 2) * .085) ** 2, 0))
        b.add(tube([(-h, (k - 2) * .085, .1965 - .06), (h, (k - 2) * .085, .1965 - .06)], .0055, 6, caps=False), 'steel', q)
    b.add(tube([(0, -.236, .1255), (0, .236, .1255)], .0065, 6, caps=False), 'steel', q)
    pipe(b, [(1.30, 2.560, -.92), (x0 - .10, 2.560, -.92), (x0 - .10, 2.500, -.92)], .046, 'olivedark', [])
    b.add(lathe([(0, .10), (.03, .10), (.036, .06), (.036, 0)], 18, 'paint'), 'olivedark', move(x0 - .10, 2.505, -.92) @ dress.HOOK)
    # Condensate tray on two brackets; the water in it belongs to the page.
    b.add(plate(rect(.65, .37, .03), .055, .005, [rect(.60, .32, .02)], closed=True), 'stainless', top(x0, 1.8475, -.600), wear=.06)
    b.add(box(.62, .030, .34, .004, base=True), 'stainless', move(x0, 1.8640, -.600))
    for s in (-1, 1):
        b.add(plate([(0, 0), (.33, 0), (.33, -.014), (.02, -.120), (0, -.120)], .012, .003, closed=True), 'stainless', side(x0 + s * .27, 1.850, front_, 1) @ np.diag([-1., 1, 1, 1]))
    b.add(box(.420, .310, .080, .008, base=True), 'olivedark', move(2.16, 1.050, front_ + .030), wear=.1)
    b.add(box(.400, .290, .290, .016, base=True), 'bezel', move(2.16, 1.050, -.590), wear=.10)
    b.add(box(.650, .280, .200, .014, base=True), 'bezel', move(2.10, .660, -.620), wear=.10)
    screws(b, move(2.16, 1.05, -.445), corners(.40, .29, .018), .006)
    b.add(box(.72, .022, .28, .004, base=True), 'stainless', move(2.01, .150, -.650), wear=.1)
    # Hoses, each from one instrument to the next.
    hose([(1.73, .500, -.530), (1.73, .400, -.560), (1.70, .320, -.740), (.560, .320, -.760)], .024)
    hose([(2.03, 1.870, -.700), (2.18, 1.810, -.700), (2.18, 1.750, -.540)], .018)
    hose([(2.18, 1.300, -.540), (2.18, 1.180, -.560)], .018)
    hose([(2.02, .980, -.540), (1.73, .960, -.530), (1.73, .860, -.530)], .018)
    for x in (1.87, 2.17):
        hose([(x, .450, -.570), (x, .505, -.600), (x - .02, .52, -.700), (x - .02, .56, -.80)], .009)
    return b


# ---------------------------------------------------------------- on the walls
def cables(name, height, seed):
    """Four leads out of a wall box, up to the duct (or into the lid of a recess). Origin on the floor at the wall's face."""
    b = Body(name, FINE, seed)
    b.add(box(.270, .150, .062, .010), 'shell', move(0, .400, -.002), wear=.12)
    b.add(plate(rect(.236, .116, .010), .005, .002, closed=True), 'shell', move(0, .400, .060), wear=.12)
    screws(b, move(0, .400, .065), corners(.236, .116, .014), .006)
    rng = np.random.default_rng(seed)
    for i in range(4):
        x, r = (i - 1.5) * .054, (.018, .021, .015, .020)[i]
        f = [rng.uniform(-.004, .004) for _ in range(6)]
        pts = [(x + (0 if k in (0, 5) else f[k]), .47 + (height - .47) * k / 5, .034) for k in range(6)]
        b.add(rope([tuple(np.array(pts[j]) * (1 - u) + np.array(pts[j + 1]) * u) for j in range(5) for u in (0, .33, .66)] + [pts[-1]], r, 9), ('rubber', 'rubber', 'wine', 'rubber')[i])
        for y, s in ((.470, 1), (height, -1)):
            b.add(lathe([(-.006, r * 1.5), (.016, r * 1.5), (.024, r * 1.15), (.030, r)], 12, 'paint'), 'bezel', move(x, y, .034) @ (dress.HOOK if s > 0 else turn('z', -90)))
    for y in (.98, 1.52, 2.20):
        b.add(box(.250, .034, .064, .006), 'steel', move(0, y, -.002), wear=.08)
        screws(b, move(0, y, .062), [(-.108, 0), (.108, 0)], .007)
    b.add(box(.260, .030, .066, .005), 'shell', move(0, height - .004, -.002), wear=.1)
    return b


def shelf():
    """For the smokers beside the shower: a folded steel shelf on two brackets, scorched where the can stands."""
    b, x, y = Body('ashShelf', FINE, 98), -11.89, HAB + .8325
    d0, d1 = WALL, -.725
    panel(b, top(x, y, (d0 + d1) / 2), rect(.63, d1 - d0 - .010, .02), 0, -.016, 'stainless', corner=.004, edge=.005, cell=.11, wear=.05, rim=.16, dirt=.08)
    b.add(box(.63, .044, .012, .004), 'stainless', move(x, y - .021, d1 - .012), wear=.08)
    b.add(box(.63, .070, .010, .003), 'stainless', move(x, y + .030, d0 - .002), wear=.05)
    for s in (-1, 1):
        b.add(plate([(0, 0), (.80, 0), (.80, -.020), (.030, -.300), (0, -.300)], .014, .004, [[(.06, -.050), (.06, -.215), (.42, -.090), (.50, -.050)]], closed=True), 'girder', side(x + s * .235 + .007, y - .014, d0, 1) @ np.diag([-1., 1, 1, 1]), wear=.12)
        b.add(plate(rect(.060, .34, .010), .008, .002, closed=True), 'girder', move(x + s * .235, y - .165, d0), wear=.12)
        screws(b, move(x + s * .235, y - .165, d0 + .008), [(-.018, .13), (.018, .13), (-.018, -.13), (.018, -.13)], .008)
    return b


def weights():
    """Three pairs' worth of iron on a wall rack, the lightest worn brightest."""
    b, x, y = Body('weights', FINE, 99), 2.2414, .970
    for s in (-1, 1):
        b.add(plate(rect(.070, .93, .012), .026, .005, closed=True), 'olive', move(x + s * .105, y, WALL), wear=.14)
        screws(b, move(x + s * .105, y, WALL + .026), [(0, -.42), (0, .42)], .010)
    for h in (-.40, .40):
        b.add(box(.30, .050, .018, .004), 'olive', move(x, y + h, WALL + .002), wear=.14)
    for i, (r, l) in enumerate(((.092, .100), (.080, .084), (.066, .070))):
        yy, z = .69 + i * .28, -1.28
        for s in (-1, 1):                                # cradles
            b.add(tube([(x + s * .105, yy - .0215, WALL + .020), (x + s * .105, yy - .0215, z + .034), (x + s * .105, yy + .012, z + .040)], .012, 8, 'paint', radius=.016, steps=4), 'olive', wear=.18)
        c = move(x, yy, z)
        b.add(lathe([(-.150, .016), (-.090, .0165), (0, .019), (.090, .0165), (.150, .016)], 14), 'bright', c)
        for s in (-1, 1):
            hexa = [(px * r, py * r) for px, py in [(math.cos(k * math.pi / 3 + .26), math.sin(k * math.pi / 3 + .26)) for k in range(6)]]
            q = c @ move(s * .150, 0, 0) @ turn('y', 90 * s)
            b.add(plate(shop.kit.inset(hexa, 0.), l, .014, closed=True), 'rubber', q, wear=.1, dirt=.05)
            b.add(plate(hexa, .012, .010, closed=True), 'rubber', q @ move(0, 0, -.010))
            b.add(lathe([(l - .004, 0), (l - .004, r * .46), (l + .003, r * .46), (l + .004, r * .40), (l + .001, r * .36), (l + .001, 0)], 20, 'paint'), 'steel', q @ UP)
    return b


def bodies():
    return [rack(), cables('cableDrop', 2.598, 96), cables('cableDropChase', 3.03, 97), shelf(), weights()]
