"""The lounge sofa: seat, reclined back with its hexagons, cast ends. Measures of src/obs/lounge-sofa-finish.js: whoever
sits, sleeps or jumps up there finds the same heights and fronts. Origin on the lounge's floor, x as in the cabin.
"""
from soft import *

MIDDLE, HALF, TOP = 7.405, 1.985, .480
PIVOT, LEAN = (7.4, .42, -.34), -10
ENDS = (5.32, 9.49)
# the seat in profile (depth, height), from the back over the top and round the front edge
EDGE = [(-.40, .335), (-.40, .462), (-.385, .478), (-.30, .480), (-.18, .480), (-.06, .480), (.06, .480), (.17, .480), (.255, .4785), (.302, .468), (.332, .447), (.347, .418), (.351, .385), (.343, .345), (.326, .306), (.305, .283), (.280, .276), (.262, .290), (.258, .318), (.255, .335)]


def seat(b, metal):
    w = 2 * HALF / 3
    for i in range(3):
        x0, n, rows = MIDDLE - HALF + (i + .5) * w, 26, []
        for s in np.linspace(-1, 1, n):
            tuck = max(0, (abs(s) - .945) / .055) ** 2       # the ends round down into the seam
            row = []
            for j, (z, y) in enumerate(EDGE):
                soft = (1 - s * s) * math.exp(-((z + .10) / .17) ** 2) * (y > .46)
                crease = .0013 * math.sin(s * 9 + i * 2 + z * 17) * math.sin(z * 23 + 1.3 * s + i) * (y > .44)
                mid_y, mid_z = .400, -.03
                row.append((x0 + s * (w / 2 - .003), min(TOP, y + (mid_y - y) * .10 * tuck - .0035 * soft - abs(crease)), z + (mid_z - z) * .035 * tuck))
            rows.append(row)
        b.add(loft(rows), 'leather', wear=.10, tint=(1., .96, 1.03)[i], dirt=.02)
        for s in (-1, 1):                                    # welt where two cushions meet
            x = x0 + s * (w / 2 - .0055)
            b.add(rope([(x, y - .0035 if y > .47 else y, z + (.0005 if z > .2 else 0)) for z, y in EDGE[1:18]], .0045, 6), 'piping')
        # The front roll is sewn on: one seam along the edge, a double row of thread beside it.
        line = [(x0 + t * (w / 2 - .012), .4755, .262) for t in np.linspace(-1, 1, 12)]
        b.add(rope(line, .0030, 5), 'piping')
        m = frame((x0, .4788, .236), (1, 0, 0), (0, 1, 0))
        stitches(b, m, [(-w / 2 + .03, 0), (w / 2 - .03, 0)], .024)
    # Somebody tore it on a tool belt and mended it.
    m = frame((MIDDLE - HALF + .40, .4795, .10), (1, 0, .12), (0, 1, 0))
    b.add(plate(rounded(.115, .085, .012, 3), .0022, .0010, closed=True), 'leatherdeep', m @ move(0, 0, -.0015))
    patch = rounded(.100, .070, .008, 2)
    stitches(b, m @ move(0, 0, .0006), [*patch, patch[0]], .013)
    # The pan it lies on.
    metal.add(box(2 * HALF - .02, .016, .62, .004, base=True), 'sofabase', move(MIDDLE, .3305, -.075), wear=.1)


def base(b):
    """Welded plinth set back under the seat, three drawers with latches, a rail for heels."""
    back, face, top = -.66, .105, .324
    b.add(box(2 * HALF - .02, top - .012, face - back - .020, .006, base=True), 'sofabase', move(MIDDLE, (top + .012) / 2, (face + back) / 2 - .010), wear=.1)
    w = 2 * HALF / 3
    q = lambda x: frame((x, 0, face - .010), (1, 0, 0), (0, 0, 1))
    b.add(plate([(-HALF + .01, .010), (HALF - .01, .010), (HALF - .01, top), (-HALF + .01, top)], .012, .003, [rounded(w - .10, .205, .014, 3, (k * w, .172)) for k in (-1, 0, 1)], closed=True), 'sofabase', q(MIDDLE), wear=.22, dirt=.05)
    for k in (-1, 0, 1):
        m = q(MIDDLE + k * w) @ move(0, .172, .0135)
        b.add(box(w - .11, .195, .004, .001), 'black', m @ move(0, 0, -.0125))
        joinery.leaf(b, m, w - .112, .193, 'olivedark', slots=((-w * .30, 0, .20, .080, 5),), ring=.024, hinges=0, wear=.10)
        joinery.pull(b, m @ move(.10, .020, -.004), .16, .0065, .028)
        joinery.catch(b, m @ move(w * .5 - .105, .030, -.004))
        joinery.card(b, m @ move(.10, -.050, -.0065), .100, .040)
    for s in (-1, 0, 1):
        x = MIDDLE + s * (HALF - .05)
        b.add(plate([(-.10, .010), (-.190, .034), (-.196, .052), (-.186, .064), (-.10, .070)], .012, .003, closed=True), 'sofabase', frame((x - .006, 0, 0), (0, 0, -1), (1, 0, 0)), wear=.2)
    b.add(drum(2 * HALF - .06, .0150, .003, 14, start=-HALF + .03), 'steel', move(MIDDLE, .052, .184), wear=.1)


def back(b, metal):
    lean = move(*PIVOT) @ turn('x', LEAN) @ move(*[-v for v in PIVOT])
    m = lean @ frame((7.4, .82, -.34), (1, 0, 0), (0, 0, 1))
    hw, hh, cut = 4.03 / 2, .84 / 2, .20
    outline = [(-hw, -hh), (hw, -hh), (hw, hh - cut), (hw - cut, hh), (-hw + cut, hh), (-hw, hh - cut)]
    line = np.array(spaced(fillet(outline, .045, 3), .16))
    c = np.array([0., 0.])
    ring = lambda by, z: [(p[0] - np.sign(p[0]) * by, p[1] - np.sign(p[1]) * by, z) for p in line]
    # Upholstered shell: hard at the back, rolled over at the front edge.
    b.add(loft([ring(.012, -.360), ring(0, -.348), ring(0, -.052), ring(.004, -.028), ring(.014, -.010), ring(.032, -.0015), ring(.052, 0)]), 'leather', m, wear=.08, dirt=.01)
    panel(b, m, [(x * .974, y * .876) for x, y in outline], .0012, -.004, 'leather', corner=.05, edge=.002, cell=.20, rim=0)
    loop = [(p[0] * 1.0015, p[1] * 1.004, -.060) for p in line]
    b.add(rope([*loop, loop[0], loop[1]], .0055, 6), 'piping', m)
    metal.add(plate(fillet([(x * .985, y * .94) for x, y in outline], .03, 3).tolist(), .010, .003, closed=True), 'sofabase', m @ move(0, 0, -.368), wear=.2)
    # Three hexagons and what fills up between them, stuffed and welted.
    hexagon = [(x * .690, y * .570) for x, y in ((-.27, .5), (.27, .5), (.5, .10), (.23, -.5), (-.23, -.5), (-.5, .10))]
    f = m @ move(0, 0, -.002)
    at = lambda pts, dx: [(x + dx, y - .82) for x, y in pts][::-1]
    for i in range(3):
        puff(b, f @ move((i - 1) * 1.25, .050, 0), hexagon[::-1], .066, 'leatherdeep', .060, seed=i)
        for k in range(1):
            b.add(lathe([(0, .0165), (.004, .0160), (.008, .0110), (.009, 0)], 14, 'paint'), 'piping', f @ move((i - 1) * 1.25, .050, .0635) @ UP)
    for i in (-1, 1):
        puff(b, f, at([(-.235, 1.128), (.235, 1.128), (.120, .945), (-.120, .945)], i * .625), .050, 'leatherdeep', .034, seed=4 + i)
        puff(b, f, at([(-.140, .835), (.140, .835), (.250, .580), (-.250, .580)], i * .625), .054, 'leatherdeep', .034, seed=7 + i)
        for pts, seed in (([(-1.735, 1.136), (-1.552, 1.136), (-1.700, .985), (-1.890, .985)], 11), ([(-1.892, .842), (-1.682, .842), (-1.525, .580), (-1.878, .580)], 13)):
            q = [(x * i, y) for x, y in pts]
            puff(b, f, at(q, 0) if i < 0 else at(q, 0)[::-1], .048, 'leatherdeep', .032, seed=seed + i)
    # Brackets that carry the back on the ends.
    for x in (-1.955, 1.955):
        metal.add(box(.060, .30, .10, .008, base=True), 'sofacast', lean @ move(7.4 + x, .52, -.62), wear=.15)


def end(hide, b, x):
    """Cast side frame: a flange all round, two sunk webs with lightening holes, bolts, a leather saddle on top."""
    m = frame((x + .080, 0, 0), (0, 0, 1), (-1, 0, 0))    # its x is the depth, y up, z through it
    profile = [(-.70, .30), (-.70, .66), (-.50, .79), (.27, .79), (.30, .75), (.30, .45), (.10, .24), (.10, .12), (.22, .04), (.22, .0), (-.53, .0), (-.53, .18)]
    pockets = [[(-.590, .415), (-.515, .352), (.055, .352), (.210, .491), (.210, .695), (-.470, .695), (-.590, .606)], [(-.455, .048), (.123, .048), (.045, .113), (.045, .198), (-.455, .198)]]
    holes = [fillet(q, .026, 3).tolist() for q in pockets]
    b.add(plate(fillet(profile, .020, 3).tolist(), .16, .009, holes, closed=True), 'sofacast', m, wear=.10, dirt=.04)
    for k, (q, eyes) in enumerate(zip(pockets, ([(-.405, .515), (-.165, .515), (.075, .515)], []))):
        grown = [tuple(np.mean(q, 0) + (np.array(p) - np.mean(q, 0)) * 1.05) for p in q]
        b.add(plate(fillet(grown, .026, 3).tolist(), .040, .003, [circle(.054, 20, e) for e in eyes], closed=True), 'sofacast', m @ move(0, 0, .060), wear=.08, tint=.86, dirt=.08)
        for e in eyes:                                       # rolled rims stiffen the holes
            for z, s in ((.100, 1), (.060, -1)):
                b.add(lathe([(-.001, .054), (-.001, .069), (.004, .068), (.007, .061), (.006, .054)], 22, 'paint'), 'sofacast', m @ move(*e, z) @ (np.eye(4) if s > 0 else turn('y', 180)) @ UP, wear=.35)
    for z, h in ((-.635, .445), (.248, .526), (-.490, .024), (.160, .018), (.262, .700), (-.655, .620)):
        for zz, s in ((.16, 1), (0, -1)):
            b.add(lathe([(-.002, .0155), (.003, .0150), (.0045, .0110), (.0045, 0)], 12), 'steel', m @ move(z, h, zz) @ (np.eye(4) if s > 0 else turn('y', 180)) @ UP)
    # Saddle: two skirts hang over the casting, the crown is worn by elbows.
    prof = [(-.119, -.128), (-.123, -.100), (-.124, -.040), (-.121, .006), (-.110, .032), (-.088, .046), (-.050, .0515), (0, .053), (.050, .0515), (.088, .046), (.110, .032), (.121, .006), (.124, -.040), (.123, -.100), (.119, -.128), (.060, -.120), (0, -.118), (-.060, -.120)]
    rows = []
    for t in np.linspace(-1, 1, 17):
        end_ = max(0, (abs(t) - .90) / .10)
        k = 1 - .10 * end_ ** 2
        rows.append([(x + px * k, .79 + py * (k if py > 0 else 1) - .0012 * abs(math.sin(t * 11 + px * 40)) - .004 * (1 - t * t) * (py > .04), -.09 + t * .320 - math.copysign(max(0, -.080 - py) * 1.1, t) * (abs(t) > .6)) for px, py in prof])
    hide.add(loft(rows), 'leatherdeep', wear=.12)
    for s in (-1, 1):
        welt = [(x + s * .1245, .79 - .085, -.09 + t) for t in np.linspace(-.300, .300, 9)]
        hide.add(rope(welt, .0040, 6), 'piping')
        g = frame((x + s * .1240, .79 - .070, -.09), (0, 0, -s), (s, 0, 0))
        stitches(hide, g, [(-.285, 0), (.285, 0)], .022)


def bodies():
    # (what is leather has a material of its own on the page: no rust runs down it, no paint comes off)
    hide, metal = Body('sofaLeather', FINE, 101), Body('sofa', FINE, 102)
    seat(hide, metal)
    base(metal)
    back(hide, metal)
    for x in ENDS:
        end(hide, metal, x)
    return [hide, metal]
