"""Milo's berth built into the wall of LEVEL 2: a lined recess with a rounded opening, the bed in it, drawers below.

Metres: x from the middle of the berth, y up from the deck, z the cabin's own (the viewer at +z, the wall's face at -1.606).
Head end at -x, as in the capsule before it.
"""
import os
import sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../fittings/build'))
from soft import *
from joinery import between, card, catch, screws, side, top, under
from shop import cloth
shop.kit.FINISH.update(
    lining=(0xb9b5a4, 0, .52, .06, .02), surround=(0xa5a08e, 0, .46, .18, .04), lip=(0x272a26, 0, .72, 0, .06), quilt=(0x46615b, 0, .90, 0, .02), quiltdeep=(0x3a534e, 0, .92, 0, .02),
    curtain=(0x5c6350, 0, .97, 0, .02), sheet=(0xc4c0b2, 0, .95, 0, .01), wool=(0x5a5f48, 0, .97, 0, .02), woolstripe=(0x9a8a5c, 0, .97, 0, .02), mattress=(0xa9a490, 0, .95, 0, .02), oakshelf=(0x7b5a3a, 0, .55, .04, .03),
    bookred=(0x7a3529, 0, .72, .03, .02), bookblue=(0x2f4658, 0, .72, .03, .02), bookochre=(0x9c7a38, 0, .72, .03, .02), pages=(0xcfc8b2, 0, .95, 0, .02), clockcase=(0x34393a, 0, .40, .05, .02), brassy=(0xa88b4e, 1, .34, 0, .08), glassdark=(0x141a1a, 0, .14, 0, 0))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
REACH = .60
WALL, REAR = -1.606, -2.680
OPEN = dict(w=2.100, y0=.585, y1=1.610, r=.150)          # the opening
IN = dict(x=1.160, y0=.360, y1=1.690)                    # the recess behind it
BED = dict(x=1.115, z0=-1.660, z1=-2.620, top=.620)
HOLE = dict(x=1.115, y0=.128, y1=1.668)                  # what has to be cut out of the wall's plate


def opening(k=0.):
    w, h = OPEN['w'] + 2 * k, OPEN['y1'] - OPEN['y0'] + 2 * k
    return rounded(w, h, OPEN['r'] + k, 8, (0, (OPEN['y0'] + OPEN['y1']) / 2))


def recess(b):
    d, zm = WALL - REAR, (WALL + REAR) / 2
    x, y0, y1 = IN['x'], IN['y0'], IN['y1']
    # Lining: ceiling, ends and rear wall in smooth cream, coved where they meet.
    r = .085
    sec = [(x - r + r * math.sin(a), y1 - r + r * math.cos(a)) for a in np.linspace(math.pi / 2, 0, 7)] + [(-x + r - r * math.sin(a), y1 - r + r * math.cos(a)) for a in np.linspace(0, math.pi / 2, 7)]
    sec = [(x, y0), (x, .75), (x, 1.05), (x, 1.35), *sec[:7], *[(q, y1) for q in np.linspace(x - r, -x + r, 9)[1:-1]], *sec[7:], (-x, 1.35), (-x, 1.05), (-x, .75), (-x, y0)]
    zs = np.linspace(WALL - .012, REAR, 8)
    P = [(px, py, z) for z in zs for px, py in sec]
    n, F = len(sec), []
    for i in range(len(zs) - 1):
        F += [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for j in range(n - 1)]
    P = np.array(P)
    c = A(0, 1.0, zm)
    F = [f if np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]) @ (c - P[f[0]]) > 0 else f[::-1] for f in F]
    b.add((P, F, None), 'lining', dirt=.01)
    panel(b, move(0, 0, REAR), between(-x, x, y0, y1), .001, -.02, 'lining', corner=0, edge=.001, cell=.20, rim=0)
    # The rear wall is padded to above the head; so is the head end.
    m = move(0, 0, REAR + .001)
    for k in range(6):
        w = .372
        puff(b, m @ move((k - 2.5) * (w + .008), .830, 0), rounded(w, .360, .030, 3), .034, 'quilt', r=.02, seed=k, welt=None, pucker=.03)
    b.add(plate(between(-1.120, 1.120, 1.020, 1.052, .006), .020, .005, closed=True), 'surround', m, wear=.10)
    e = side(-x, .830, zm - .02, 1)
    for k in (-1, 1):
        puff(b, e @ move(k * .235, 0, .001), rounded(.460, .360, .030, 3), .034, 'quiltdeep', r=.02, seed=9 + k, welt=None, pucker=.03)
    # Frame round the opening: a deep moulded ring and a rubber lip; screws, a grab rail over the edge.
    w, h, cy = OPEN['w'], OPEN['y1'] - OPEN['y0'], (OPEN['y0'] + OPEN['y1']) / 2
    out, hole = rounded(2.262, 1.090, .180, 8, (0, 1.1175)), opening()
    f = move(0, 0, WALL)
    rows = [(.030, -.100), (.012, -.050), (.004, .012), (.000, .024), (.010, .034), (.030, .038), (.055, .036), (.074, .028), (.080, .012), (.082, -.010)]
    ring = []
    for k, z in rows:
        t = min(1, max(0, k / .082))
        p = np.array(opening(0)) * (1 - t) + np.array(out) * t if k > .012 else np.array(opening(-k if z < 0 else k))
        ring.append([(px, py, z) for px, py in p])
    P, F, U = loft(ring, closed=False)
    q = np.array(P)
    test = F[len(hole) * 5 + 2]
    if np.cross(q[test[1]] - q[test[0]], q[test[2]] - q[test[0]])[2] < 0:
        F, U = [g[::-1] for g in F], [u[::-1] for u in U]
    b.add((P, F, U), 'surround', f, wear=.10)
    lip = opening(-.004)
    b.add(rope([(px, py, WALL + .020) for px, py in [*lip, lip[0], lip[1]]], .0085, 7), 'lip')
    for px, py in [(s * v, yy) for s in (-1, 1) for v, yy in ((1.092, 1.36), (1.092, .86), (.72, 1.638), (.20, 1.638))]:
        b.add(nut(.0065, .0045), 'steel', f @ move(px, py, .026))
    # Sill: a padded roll one sits on without feeling the frame.
    line = [(s_, .5935 + .0265 * math.sin(a), WALL - .010 + .046 * math.cos(a)) for s_ in (0,) for a in np.linspace(0, math.tau, 16, endpoint=False)]
    rolls = [[(px, yy if abs(px) < .90 else yy, z) for _, yy, z in line] for px in np.linspace(-.900, .900, 13)]
    b.add(loft(rolls), 'leather', wear=.10)
    for px in (-.45, 0, .45):
        b.add(rope([(px, .5935 + .0275 * math.sin(a), WALL - .010 + .047 * math.cos(a)) for a in np.linspace(-.4, math.pi + .4, 12)], .0022, 5), 'piping')


def bed(b):
    x, z0, z1, t = BED['x'], BED['z0'], BED['z1'], BED['top']
    zm, w = (z0 + z1) / 2, z0 - z1
    b.add(box(2 * x + .10, .030, w + .060, .004, base=True), 'girder', move(0, .440, zm))
    r = lambda d, y: [(px, y, zm + pz) for px, pz in rounded(2 * x - 2 * d, w - 2 * d, .07, 4)]
    b.add(loft([r(.030, .455), r(.004, .470), r(0, .500), r(0, .560), r(.008, .588), r(.036, t - .020), r(.20, t - .012)]), 'mattress')
    sheet_ = lambda u, v: (-x + .02 + u * 1.10, t + .0035 + .0030 * math.sin(u * 13 + v * 7) + .0022 * math.sin(v * 21) - .034 * (max(0, abs(v - .5) - .42) / .08) ** 2, zm + (v - .5) * (w - .01))
    cloth(b, sheet_, 14, 18, 'sheet', .006)

    # Wool blanket tucked in at the foot, thrown back a hand's breadth where he got out.
    def blanket(u, v):
        s = -.30 + u * 1.440
        a = (v - .5) * w * 1.02
        lift = .034 + .010 * math.sin(u * 8 + v * 4) * math.sin(v * 9 + 1) + .006 * math.sin(u * 17 + 3 * v)
        fold = .034 * math.exp(-((u - .02) / .035) ** 2)
        kick_ = .030 * math.exp(-((u - .30) / .20) ** 2 - ((v - .72) / .20) ** 2)
        edge = max(0, abs(v - .5) - .44) / .06
        return (s + .05 * math.sin(v * 3 + .5) * (1 - u), t + lift + fold + kick_ - .055 * edge ** 2, zm + a)
    cloth(b, blanket, 40, 26, 'wool', .010)
    for v0 in (.10, .16):
        stripe = lambda u, v, v0=v0: tuple(np.array(blanket(.90 - v0 + .022 * v, u)) + (0, .0062, 0))
        cloth(b, stripe, 26, 1, 'woolstripe', .002)
    def turned(u, v):                                    # the sheet's end laid back over the blanket's
        q = np.array(blanket(max(0., .150 * (u - .22) / .78), v))
        under_ = max(0., 1 - u / .22)
        return tuple(q + (-.030 * math.sin(math.pi * .5 * under_) , .0105 - .030 * under_, 0))
    cloth(b, turned, 9, 26, 'sheet', .007)
    pillow = []
    for y, f in ((.004, .80), (.020, .95), (.052, 1.0), (.086, .95), (.108, .78), (.118, .45)):
        ring = []
        for a in np.linspace(0, math.tau, 36, endpoint=False):
            c, s = math.cos(a), math.sin(a)
            px = .215 * f * math.copysign(abs(c) ** .5, c)
            pz = .355 * f * math.copysign(abs(s) ** .5, s)
            dent = .030 * math.exp(-(px / .13) ** 2 - (pz / .16) ** 2) * (y > .08)
            ring.append((-.865 + px, t - .008 + y - dent + .003 * math.sin(a * 5), zm + pz * (1 - .03 * math.sin(a * 3))))
        pillow.append(ring)
    b.add(loft(pillow), 'sheet', tint=1.05)


def drawers(b):
    f = WALL + .012
    w, y0, y1 = 2 * HOLE['x'] - .012, .134, .548
    b.add(box(w - .02, y1 - y0 - .02, .010, .002), 'black', move(0, (y0 + y1) / 2, WALL - .085))
    panel(b, move(0, 0, f), between(-w / 2, w / 2, y0, y1), 0, -.045, 'olive', [between(s * .545 - .505, s * .545 + .505, .178, .504, .016) for s in (-1, 1)], corner=.016, edge=.006, cell=.16, wear=.12, rim=.24)
    for s in (-1, 1):
        q = move(s * .545, .341, f + .003)
        panel(b, q, rect(.996, .312, .014), 0, -.040, 'olive', [rect(.230, .066, .012, (0, .070))], corner=.004, edge=.004, cell=.13, wear=.13, rim=.28)
        b.add(box(.236, .070, .003, .001), 'black', q @ move(0, .070, -.030))
        b.add(tube([(-.085, .070, -.026), (-.085, .070, .003), (.085, .070, .003), (.085, .070, -.026)], .0065, 8, radius=.012, caps=False), 'bright', q)
        for k in (-1, 1):
            catch(b, q @ move(k * .440, .070, 0) @ np.diag([.8, .8, .8, 1.]))
        card(b, q @ move(-.300, .070, 0), .110, .044)
        for k in range(5):                               # air for the mattress, pressed in the lower half
            swell = q @ move(0, -.030 - k * .024, 0)
            b.add(loft([[(px, 0, 0), (px, .005, .008 * g), (px, .015, 0)] for px, g in ((-.20, .1), (-.18, 1), (.18, 1), (.20, .1))]), 'olive', swell, wear=.10)
            b.add(box(.34, .0040, .0016, .0004), 'black', swell @ move(0, -.0010, 0))


def comforts(b):
    """What he has about him: a shelf with books and clock, the lamp, a net, the switch panel, a curtain to draw."""
    rear = REAR + .001
    # Shelf over the padding, at the foot half; a rail keeps things on it.
    y = 1.215
    b.add(box(1.020, .018, .150, .004, base=True), 'oakshelf', move(.520, y, rear + .077), wear=.08)
    for px in (.045, .995):
        b.add(plate([(0, 0), (.140, 0), (.140, -.012), (.020, -.105), (0, -.105)], .010, .002, closed=True), 'girder', frame((px, y - .009, rear), (0, 0, 1), (-1, 0, 0)))
    b.add(tube([(.020, y + .006, rear + .146), (.020, y + .062, rear + .146), (1.020, y + .062, rear + .146), (1.020, y + .006, rear + .146)], .0050, 8, radius=.02), 'bright')
    x = .075
    for w, h, d, c, lean_ in ((.032, .205, .130, 'bookred', 0), (.026, .190, .125, 'bookblue', 0), (.040, .215, .135, 'bookochre', 0), (.022, .180, .120, 'bookblue', 0), (.030, .200, .130, 'bookred', 11)):
        q = move(x + w / 2 + (.020 if lean_ else 0), y + .009, rear + .012 + d / 2) @ turn('z', lean_)
        b.add(box(w, h, d, .003, base=True), c, q @ move(0, h / 2, 0), wear=.06)
        b.add(box(w - .006, h - .008, d - .002, .001, base=True), 'pages', q @ move(0, h / 2 + .0005, -.004))
        b.add(box(w * .72, .006, .0012, .0003, base=True), 'brassy', q @ move(0, h * .82, d / 2 + .0004))
        x += w + .003
    # A clock with a dark face (its figures are lit by the page), a tin mug.
    q = move(.560, y + .009, rear + .080) @ turn('y', -8)
    stack(b, q @ frame((0, .052, -.045), (1, 0, 0), (0, 0, 1)), [(0, .150, .088, .018), (.070, .156, .094, .020), (.078, .150, .088, .018)], 'clockcase', 4)
    b.add(plate(rounded(.128, .062, .008, 3), .0014, .0005, closed=True), 'glassdark', q @ move(0, .054, .0330))
    b.add(lathe([(0, 0), (0, .034), (.004, .037), (.080, .037), (.082, .0355), (.080, .034), (.010, .033), (.010, 0)], 22, 'paint'), 'stainless' if 'stainless' in shop.kit.NAMES else 'steel', move(.760, y + .009, rear + .080) @ turn('z', 90))
    b.add(tube([(.795, y + .068, rear + .080), (.822, y + .066, rear + .080), (.822, y + .030, rear + .080), (.795, y + .028, rear + .080)], .0045, 7, radius=.012), 'steel')
    # Reading lamp on a bent arm over the pillow.
    a = A(-1.085, 1.300, rear)
    b.add(lathe([(0, 0), (0, .038), (.012, .038), (.018, .030), (.018, 0)], 18, 'paint'), 'girder', move(*a) @ UP)
    p = [a + A(0, 0, .015), a + A(0, 0, .090), a + A(.035, .070, .160), a + A(.120, .085, .220), a + A(.190, .040, .265)]
    b.add(tube(p, .0070, 9, 'paint', radius=.06, steps=6), 'lip')
    d = shop.unit(A(.30, -.80, .25))
    b.add(lathe([(-.030, 0), (-.030, .016), (.000, .022), (.030, .036), (.062, .044), (.064, .041), (.034, .032), (.010, .018), (.010, 0)], 20, 'paint'), 'surround', along(p[-1], p[-1] + d), wear=.10)
    # Panel by the pillow: two switches, a dial, a speaker.
    q = move(-.700, 1.290, rear)
    b.add(plate(rounded(.280, .150, .014, 4), .012, .004, closed=True), 'girder', q, wear=.10)
    b.add(plate(rounded(.264, .134, .010, 4), .0030, .001, closed=True), 'lining', q @ move(0, 0, .0112))
    for k, c in enumerate(('signal', 'teal')):
        b.add(box(.024, .040, .012, .004), c, q @ move(-.100 + k * .040, .018, .0135))
    b.add(lathe([(0, 0), (0, .019), (.014, .017), (.016, .012), (.016, 0)], 18, 'paint'), 'lip', q @ move(-.020, .018, .0138) @ UP)
    b.add(box(.0028, .015, .0020, .0006), 'paper', q @ move(-.020, .025, .0300))
    for i in range(5):
        for j in range(5):
            b.add(lathe([(0, .0038), (.0010, .0036), (.0010, 0)], 6, 'paint'), 'black', q @ move(.040 + i * .016, .034 - j * .016, .0140) @ UP)
    # Louvre of the air supply in the ceiling over the feet.
    c = under(.760, IN['y1'] - .0005, -2.10)
    b.add(plate(rounded(.320, .130, .012, 3), .006, .002, [rounded(.284, .094, .006, 2)], closed=True), 'surround', c)
    b.add(box(.290, .100, .0020, .0004), 'black', c)
    for k in range(6):
        b.add(box(.286, .0125, .0014, .0003, base=True), 'surround', c @ move(0, -.040 + k * .016, .0035) @ turn('x', 35))
    # Channel for the light along the front of the ceiling (its tube is put in by the page).
    b.add(plate([(0, 0), (.060, 0), (.060, .010), (.012, .030), (0, .030)], 2.000, .002, closed=True), 'surround', frame((-1.0, IN['y1'], WALL - .060), (0, 0, -1), (1, 0, 0)))
    # Curtain, drawn back to the foot end, on a rail behind the frame.
    b.add(tube([(-1.13, 1.630, WALL - .075), (1.13, 1.630, WALL - .075)], .0075, 8, caps=False), 'steel')
    n = 11

    def hanging(u, v):
        y_ = 1.612 - v * .965
        tied = math.exp(-((v - .60) / .17) ** 2)         # gathered by a strap at the height of the hand
        wide = .310 * (1 - .52 * tied) + .030 * v
        mid = 1.010 - .135 * (1 - tied) * 1. + .015 * v
        deep = .030 * (1 - .30 * tied) * (.55 + .45 * min(1, v * 5))
        phase = u * n * math.pi + .5 * math.sin(v * 5 + u * 9)
        return (mid + (u - .5) * wide - .02 * tied, y_ - .012 * abs(math.sin(phase)) * (v < .02), WALL - .075 + deep * math.sin(phase) + .006 * math.sin(v * 9 + u * 17))
    cloth(b, hanging, 88, 26, 'curtain', .005)
    band_ = [hanging(u, .60) for u in np.linspace(0, 1, 30)]
    lo, hi = min(p_[0] for p_ in band_) - .006, max(p_[0] for p_ in band_) + .006
    ring = rounded(hi - lo, .078, .034, 5, ((lo + hi) / 2, WALL - .075))
    b.add(loft([[(px, 1.612 - .60 * .965 + dy + .03 * (px - lo), pz) for px, pz in ring] for dy in (-.020, -.017, .017, .020)]), 'woolstripe')
    for k in range(9):
        px = .745 + k * .045
        b.add(torus(.0115, .0019, 12, 5, 'metal'), 'steel', move(px, 1.6255, WALL - .075))


def bodies():
    b = Body('berth', FINE, 300)
    recess(b)
    bed(b)
    drawers(b)
    comforts(b)
    return [b]
