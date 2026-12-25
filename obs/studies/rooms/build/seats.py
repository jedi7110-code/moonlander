"""Where a body goes: the pilots' seats and the exercise machine.

Both are drawn round the body that uses them. Seat: origin on the floor under the sitter's hips, looking to +z; the
sitter's weight lies at SIT, his calves come down in front of z = .27 (src/obs/characters.js, action 'console').
Machine: src/obs/gym-pose.js gives saddle, cranks and grips; the rider looks to +z and the viewer sees its -x side.
"""
import math
import numpy as np
import dress
from joinery import *

shop.kit.FINISH.update(hide=(0x3d2d22, 0, .56, .10, .06), jacketcloth=(0x2c3638, 0, .92, 0, .08), ribbing=(0x6b5f49, 0, .96, 0, .06), webbing=(0x23271f, 0, .90, 0, .10), seatshell=(0x5d625a, .05, .54, .24, .06), tubing=(0x33362f, .10, .52, .24, .10),
                       bikeframe=(0xa49f8b, 0, .48, .22, .02), flywheel=(0x53554f, .55, .40, .06, .12), mat=(0x23262a, 0, .92, 0, .10))
shop.kit.NAMES[:] = list(shop.kit.FINISH)

SIT = .600                                               # where the sitter's weight lies


def roll(b, stations, finish, n=26, power=3.2, **more):
    """Upholstery: a skin over stations (centre, half width, half thickness, x direction, thickness direction)."""
    rings = []
    for c, hw, ht, u, v in stations:
        ring = []
        for k in range(n):
            a = k * math.tau / n
            p, q = math.copysign(abs(math.cos(a)) ** (2 / power), math.cos(a)), math.copysign(abs(math.sin(a)) ** (2 / power), math.sin(a))
            ring.append(A(*c) + A(*u) * hw * p + A(*v) * ht * q)
        rings.append(ring)
    b.add(loft(rings), finish, **more)


# ------------------------------------------------------------- pilot's seat
lean = lambda y: -.150 - (y - .66) * .085                # the front of the back cushions
UPRIGHT = (0, -.085, -1)


blunt = lambda d, r: (1 - (1 - min(1, max(0, d) / r)) ** 2.4) ** (1 / 2.4)            # rounding of an end over a length r


def backpad(b, y0, y1, half, thick, rolls):
    """Stitched in rolls across the back; the edge falls away all round."""
    out, steps = [], max(rolls * 7, 18)
    n = np.array(UPRIGHT) / np.linalg.norm(UPRIGHT)
    for i in range(steps + 1):
        t = i / steps
        edge = blunt(min(t, 1 - t) * (y1 - y0), .030)
        puff = .80 + .20 * abs(math.sin(t * rolls * math.pi)) ** .55
        y = y0 + (y1 - y0) * t
        ht = max(thick / 2 * edge * puff, .004)
        out.append(((0, y, lean(y) - thick / 2 + (0 if edge >= 1 else 0)), half * (.93 + .07 * edge), ht, (1, 0, 0), tuple(-n)))
    roll(b, out, 'hide', wear=.05, dirt=.02)


def seat():
    b = Body('pilotSeat', FINE, 101)
    # Cushion: level under the hips, falling away under the thighs, a low bolster each side.
    rings = []
    for z in np.linspace(-.185, .262, 19):
        t = (z + .185) / .447
        edge = min(1, min(t, 1 - t) / .06) ** .5 if 0 < t < 1 else 0
        crown = SIT - .095 * max(0, (z - .02) / .242) ** 1.8 - (1 - edge) * .040
        groove = .010 * (abs(math.sin(t * 5 * math.pi)) ** .5 - 1)
        ring = []
        for k in range(30):
            a = k * math.tau / 30
            x = .245 * (.95 + .05 * edge) * math.copysign(abs(math.cos(a)) ** .55, math.cos(a))
            up_ = crown + groove + .026 * (abs(x) / .245) ** 5 if math.sin(a) > 0 else crown - .10
            mid = crown - .050
            ring.append((x, mid + (up_ - mid) * abs(math.sin(a)) ** .45, z))
        rings.append(ring)
    b.add(loft(rings), 'hide', wear=.05, dirt=.02)
    # Pan: pressed tray under it, side rails, the pivot plate.
    tray = [(-.200, .495), (.210, .470), (.250, .440), (.235, .415), (-.190, .425), (-.215, .450)]
    b.add(loft([[(x, y, z) for z, y in tray] for x in np.linspace(-.262, .262, 7)]), 'seatshell', wear=.16)
    for s in (-1, 1):
        b.add(loft([[(s * (.262 + dx), y + dy, z) for dx, dy in ((0, -.028), (.022, -.028), (.022, .040), (.012, .050), (0, .050))] for z, y in ((-.225, .470), (.05, .470), (.205, .455), (.236, .440))]), 'seatshell', wear=.20)
        b.add(nut(.013, .010), 'steel', move(s * .284, .470, .10) @ turn('y', 90 * s))
        b.add(nut(.013, .010), 'steel', move(s * .284, .470, -.10) @ turn('y', 90 * s))
    b.add(box(.30, .030, .30, .008, base=True), 'tubing', move(0, .404, .00), wear=.1)
    # Two back cushions and a head cushion on its posts.
    backpad(b, .625, 1.000, .218, .095, 4)
    backpad(b, 1.012, 1.330, .236, .085, 3)
    backpad(b, 1.395, 1.560, .150, .090, 1)
    for s in (-1, 1):
        b.add(tube([(s * .080, 1.30, lean(1.30) - .075), (s * .080, 1.43, lean(1.43) - .066)], .010, 9, caps=False), 'bright')
        # Wings hold the shoulders: narrow rolls standing forward of the cushions' edge.
        roll(b, [((s * (.252 + .005 * math.sin(t * math.pi)), .72 + .52 * t, lean(.72 + .52 * t) + .008 * math.sin(t * math.pi) + .002), .025 * (.25 + .75 * blunt(min(t, 1 - t), .10)), .043 * (.25 + .75 * blunt(min(t, 1 - t), .10)), (1, 0, 0), (0, 0, 1)) for t in (0, .01, .03, .06, .10, .2, .35, .5, .65, .8, .90, .94, .97, .99, 1)], 'hide', n=16, power=2.6, wear=.08)
    # The shell, bent round the back: one calm plate with a pressed field. The viewer of the cutaway looks at this side.
    behind = lambda s, t: lean(t) - .118 + .085 * max(0, (abs(s) - .12) / .17) ** 2
    place = lambda s, t, h: A(-s, t, behind(s, t) - h)
    line = [(-.215, .565), (.215, .565), (.262, .640), (.284, .82), (.284, 1.12), (.255, 1.27), (.165, 1.365), (-.165, 1.365), (-.255, 1.27), (-.284, 1.12), (-.284, .82), (-.262, .640)]
    field = [(-.150, .700), (.150, .700), (.185, .780), (.185, 1.130), (.150, 1.205), (-.150, 1.205), (-.185, 1.130), (-.185, .780)]
    panel(b, place, line, 0, -.024, 'seatshell', [field], corner=.03, edge=.010, cell=.070, wear=.10, rim=.30, folds=(), creases=())
    grown = [(x * 1.02, .9525 + (y - .9525) * 1.012) for x, y in field]
    panel(b, lambda s, t, h: place(s, t, h - .012), grown, 0, -.010, 'seatshell', corner=.0, edge=.003, cell=.060, wear=.03, rim=.22)
    screws(b, frame((0, 0, 0), (-1, 0, 0), (0, 0, -1)), [], .008)
    for x, y in ((-.232, .70), (.232, .70), (-.252, .93), (.252, .93), (-.240, 1.18), (.240, 1.18), (-.10, 1.318), (.10, 1.318)):
        b.add(nut(.011, .008), 'steel', frame(place(-x, y, 0), (-1, 0, 0), (0, 0, -1)))
    # Frame of bent tube that carries shell, head cushion and harness; hands grab its top going past.
    def rail(y, x, off=.026):
        return (x, y, behind(-x, y) - off)
    for s in (-1, 1):
        b.add(tube([(s * .215, .440, -.120), (s * .215, .505, -.262), rail(.62, s * .205), rail(.90, s * .205), rail(1.20, s * .200), rail(1.33, s * .165), (s * .105, 1.452, behind(0, 1.40) - .030), (0, 1.468, behind(0, 1.40) - .030)], .0135, 10, 'paint', radius=.085, steps=5, caps=False), 'tubing', wear=.16)
        for y in (.735, 1.165):
            q = frame(rail(y, s * .205, .012), (-1, 0, 0), (0, 0, -1))
            b.add(box(.054, .036, .020, .005), 'steel', q, wear=.1)
        b.add(drum(.060, .038, .006, 18, 'paint', start=-.030), 'tubing', move(s * .240, .470, -.205), wear=.2)          # recliner joint
        b.add(nut(.017, .012), 'steel', move(s * .270, .470, -.205) @ turn('y', 90 * s))
    # Pouch across the back, with what a pilot reads when nothing happens.
    pocket = lambda u, v: (-.150 + .300 * u, .735 + .205 * v, behind(0, .735 + .205 * v) - .020 - .040 * math.sin(math.pi * u) ** .45 * (.62 + .38 * math.sin(math.pi * min(1, v * 1.15) * .5 + .4)) - .003 * math.sin(u * 17 + v * 5))
    cloth(b, pocket, 18, 8, 'webbing', .005, tint=1.35)
    b.add(rope([pocket(u, 1.0) for u in np.linspace(0, 1, 18)], .0052, 6), 'webbing', tint=1.6)
    for x, w, h, c, a in ((-.045, .150, .235, 'oxblood', 3), (.055, .118, .200, 'paper', -5)):
        b.add(box(w, h, .010 if c != 'paper' else .003, .002, base=True), c, move(x, .855 + .055, behind(0, .92) - .012 - (.009 if c == 'paper' else 0)) @ turn('z', a) @ turn('x', 5))
    b.add(plate(rect(.128, .060, .010), .003, .001, closed=True), 'case', frame((0, 1.085, behind(0, 1.085) + .012 - .001), (-1, 0, 0), (0, -.085, -1)), wear=.1)
    # Harness: reel behind the shoulders, two straps over the top, lap belts left lying on the seat.
    q = frame((0, 1.250, behind(0, 1.25) - .001), (-1, 0, 0), (0, -.085, -1))
    b.add(box(.150, .062, .036, .010), 'tubing', q, wear=.14)
    b.add(box(.110, .010, .006, .002), 'black', q @ move(0, .010, .034))
    for s in (-1, 1):
        over = [(s * .046, 1.262, behind(0, 1.26) - .030), (s * .052, 1.352, behind(0, 1.35) - .024), (s * .060, 1.366, lean(1.36) - .050), (s * .068, 1.335, lean(1.33) + .006), (s * .088, 1.12, lean(1.12) + .010), (s * .102, .90, lean(.90) + .011), (s * .098, .735, lean(.735) + .014)]
        pts = np.array(over)
        dense = [tuple(p) for p in shop.kit.bend(over, .035, 4)]
        P = [[(x + dx, y, z) if abs(dx) else (x, y, z) for dx in (-.021, .021)] for x, y, z in dense]
        strip_ = lambda u, v, P=P: tuple(np.array(P[min(int(round(u * (len(P) - 1))), len(P) - 1)][0]) * (1 - v) + np.array(P[min(int(round(u * (len(P) - 1))), len(P) - 1)][1]) * v)
        cloth(b, strip_, len(P) - 1, 2, 'webbing', .0034, tint=1.5)
        e = move(s * .098, .725, lean(.725) + .020)
        b.add(box(.054, .062, .010, .004, base=True), 'steel', e, wear=.1)
        belt = lambda u, v, s=s: (s * (.235 - .205 * u), SIT + .020 * (1 - u) ** 3 + .006 + .003 * math.sin(u * 9), -.075 + .050 * u + .042 * (v - .5) + .012 * math.sin(u * 5 + s))
        cloth(b, belt, 14, 2, 'webbing', .0034, tint=1.5)
    b.add(lathe([(0, 0), (0, .034), (.010, .036), (.016, .030), (.018, 0)], 20), 'steel', move(.012, SIT + .008, -.026) @ dress.HOOK)
    b.add(box(.030, .008, .014, .003, base=True), RED, move(.012, SIT + .029, -.026) @ turn('y', 25))
    # Arm rests: a cast arm from the back's joint, a pad worn at the edge. Forearms pass inside them.
    for s in (-1, 1):
        x = s * .352
        arm = [(-.215, .700), (-.165, .690), (-.110, .800), (.10, .842), (.205, .846), (.218, .872), (-.150, .872), (-.215, .800)]
        b.add(plate([(z, y) for z, y in arm], .026, .006, closed=True), 'seatshell', frame((x + s * .013 - (0 if s > 0 else 0), 0, 0), (0, 0, 1), (-1, 0, 0)) @ move(0, 0, 0 if s > 0 else -.0), wear=.2)
        b.add(drum(.115, .026, .004, 16, 'paint', start=-.115 if s > 0 else 0), 'tubing', move(x + s * .018, .742, -.185), wear=.16)
        b.add(tube([(s * .250, .742, -.185), (s * .222, .742, -.245)], .016, 10, 'paint', caps=False), 'tubing')
        roll(b, [((x - s * .004, .893, z), .038 * f, .024 * f, (1, 0, 0), (0, 1, 0)) for z, f in ((-.165, .25), (-.158, .80), (-.140, 1), (-.02, 1), (.12, 1), (.205, 1), (.226, .80), (.234, .25))], 'hide', n=18, power=3, wear=.10)
    q = move(.352, .846, .205)                           # buttons under the right hand
    b.add(box(.060, .036, .070, .008, base=True), 'bezel', q @ move(0, .002, .040), wear=.1)
    for k, c in enumerate((RED, 'key', 'key')):
        b.add(lathe([(0, 0), (0, .0075), (.005, .0075), (.006, 0)], 10, 'paint'), c, q @ move(-.018 + k * .018, .019, .046) @ dress.HOOK)
    # Levers beside the pan: height on the right, recline on the left.
    b.add(tube([(.285, .455, .02), (.318, .455, .05), (.318, .470, .165)], .0075, 8, radius=.03), 'steel')
    b.add(drum(.050, .013, .004, 12, 'paint', start=0), 'oxblood', move(.318, .470, .160) @ turn('y', -90), wear=.2)
    b.add(tube([(-.285, .490, -.14), (-.322, .500, -.12), (-.322, .545, -.02)], .0075, 8, radius=.03), 'steel')
    b.add(drum(.050, .013, .004, 12, 'paint', start=0), 'oxblood', move(-.322, .540, -.030) @ turn('y', -90) @ turn('z', 25), wear=.2)
    return b


def pedestal():
    """The seat turns on it. Within the space the sitter's heels leave free."""
    b = Body('seatBase', FINE, 102)
    b.add(lathe([(0, 0), (0, .238), (.010, .246), (.026, .246), (.036, .236), (.040, .150), (.060, .118), (.072, .110), (.072, 0)], 40, 'paint'), 'tubing', dress.HOOK, wear=.24)
    for k in range(8):
        a = k * 45 + 12
        b.add(nut(.015, .012), 'steel', turn('y', a) @ move(.198, .037, 0) @ turn('x', -90))
    prof = [(.068, .092)]
    for k in range(6):                                   # rubber bellows over the lift
        y = .075 + k * .040
        prof += [(y, .088), (y + .012, .104 - k * .003), (y + .022, .104 - k * .003), (y + .036, .086 - k * .002)]
    b.add(lathe([(.066, 0), *prof[1:], (.318, 0)], 30, 'paint'), 'rubber', dress.HOOK)
    b.add(lathe([(.312, 0), (.312, .060), (.350, .060), (.356, .125), (.392, .130), (.400, .120), (.400, 0)], 34, 'paint'), 'tubing', dress.HOOK, wear=.16)
    b.add(tube([(-.09, .350, -.05), (-.150, .300, -.110), (-.150, .10, -.130), (-.110, .042, -.105)], .009, 8, 'paint', radius=.05, steps=5), 'rubber')
    return b


def headset():
    """Hung over the corner of a seat by its band; the lead runs down to the arm. In the seat's own place."""
    b = Body('headset', FINE, 103)
    m = move(-.150, 1.408, lean(1.40) - .128) @ turn('y', 18) @ turn('x', -6)
    b.add(torus(.088, .0055, 30, 7, 'paint', arc=(-10, 190)), 'tubing', m @ move(0, -.075, 0) @ UP @ turn('x', 90))
    b.add(torus(.094, .009, 22, 7, 'paint', arc=(45, 135)), 'padding', m @ move(0, -.075, 0) @ UP @ turn('x', 90))
    for s in (-1, 1):
        q = m @ move(s * .086, -.090, 0) @ turn('y', 90 * s)
        b.add(lathe([(-.030, 0), (-.030, .032), (-.012, .036), (-.004, .034), (.012, .026), (.014, 0)], 20, 'paint'), 'bezel', q @ UP, wear=.12)
        b.add(torus(.028, .010, 20, 7, 'paint'), 'padding', q @ move(0, 0, -.032) @ UP)
    b.add(tube([m[:3, :3] @ A(-.094, -.100, 0) + m[:3, 3], m[:3, :3] @ A(-.100, -.165, .030) + m[:3, 3], m[:3, :3] @ A(-.070, -.205, .060) + m[:3, 3]], .0030, 6, radius=.03), 'steel')
    b.add(drum(.022, .0075, .003, 10, 'paint'), 'black', m @ move(-.074, -.200, .056) @ turn('z', -35))
    start = m[:3, :3] @ A(.090, -.120, 0) + m[:3, 3]
    end = A(-.240, .765, -.262)
    pts = [start * (1 - t) + end * t + A(-.030 * math.sin(math.pi * t) + .008 * math.cos(t * math.tau * 14), -.05 * math.sin(math.pi * t), -.035 * math.sin(math.pi * t) + .008 * math.sin(t * math.tau * 14)) for t in np.linspace(0, 1, 110)]
    b.add(rope(pts, .0026, 5), 'black')
    return b


def jacket():
    """Thrown over the back of a seat: the collar in front, the back hanging down behind."""
    b = Body('jacket', FINE, 104)
    top_ = 1.392

    def hang(u, v):
        x = (u - .5) * (.47 + .05 * v - .10 * max(0, .16 - v) / .16)
        front, over = .17, .11
        s = v * (front + over + .56)
        ripple = math.sin(u * 15 + 1.2) * .011 + math.sin(u * 31 + v * 3) * .005
        z0, z1 = lean(1.33) + .016, lean(1.33) - .165
        if s < front:                                    # over the cushion
            return (x * .94, top_ - (front - s), z0 + .006 + ripple * .5)
        if s < front + over:                             # across the top
            t = (s - front) / over
            return (x, top_ + .020 * math.sin(math.pi * t) - .010 * abs(u - .5) * 2, z0 * (1 - t) + z1 * t)
        d = s - front - over
        return (x + ripple * .4, top_ - d, z1 - .010 - .020 * min(1, d / .1) - ripple * (.4 + 1.6 * d) + .085 * d - .05 * (abs(u - .5) * 2) ** 3 * -1)
    cloth(b, hang, 26, 34, 'jacketcloth', .009)
    hem = lambda u, v: tuple(A(*hang(u, .945 + .055 * v)) + A(0, 0, -.006))
    cloth(b, hem, 26, 3, 'ribbing', .008)
    for s in (-1, 1):                                    # sleeves
        arm = []
        for t in np.linspace(0, 1, 12):
            cx, cy = s * (.225 + .020 * math.sin(t * 2.4)), top_ - .020 - .60 * t
            cz = lean(1.33) - .170 - .030 * math.sin(t * 3) + .045 * t
            r = .054 - .012 * t
            arm.append([(cx + r * (1 + .15 * math.sin(k * 3 + t * 10 + s)) * math.cos(k * math.tau / 12), cy, cz + r * .72 * math.sin(k * math.tau / 12) * (1 + .12 * math.sin(t * 15))) for k in range(12)])
        b.add(loft(arm), 'jacketcloth', tint=.95)
        cuff = [[(p[0] + (p[0] - np.mean([q[0] for q in arm[-1]])) * .12, p[1] - dy, p[2] + (p[2] - np.mean([q[2] for q in arm[-1]])) * .12) for p in arm[-1]] for dy in (-.050, .006)]
        b.add(loft(cuff), 'ribbing')
    collar = lambda u, v: ((u - .5) * .30, top_ - .150 + .075 * v - .02 * math.cos((u - .5) * 5) * v, lean(1.33) + .030 + .014 * v + .010 * math.sin(u * 9))
    cloth(b, collar, 12, 4, 'ribbing', .008)
    return b


# --------------------------------------------------------- exercise machine
SADDLE, CRANK, HUB, GRIP, ARM = .950, (.43, .32), (.38, .66), (1.35, .55), .155        # y, z as in gym-pose.js


def bike():
    b = Body('bikeFrame', FINE, 105)
    # Mat: thin, for whoever steps on at the side stands on the floor beside and on it.
    b.add(plate(rect(1.02, 1.76, .06), .0045, .002, closed=True), 'mat', top(0, 0, .30), dirt=.05)
    for x in (-.40, .40):
        b.add(box(.018, 1.60, .0012, .0004), 'mat', top(x, .0044, .30), tint=1.7)
    # Feet: two cross beams on rubber blocks, wheels in front to push it away on.
    for z in (-.26, .91):
        b.add(box(.86, .058, .082, .012, base=True), 'bikeframe', move(0, .072, z), wear=.16)
        for s in (-1, 1):
            b.add(box(.105, .078, .100, .012, base=True), 'rubber', move(s * .400, .070, z), wear=.1)
            b.add(lathe([(0, 0), (0, .034), (.016, .036), (.022, .020), (.046, .016), (.046, 0)], 16, 'paint'), 'rubber', move(s * .300, .004, z) @ dress.HOOK)
    # Main beam from foot to foot, split round the flywheel into two flat stays.
    span(b, (0, .118, -.27), (0, .118, .300), [(-.040, -.036), (.040, -.036), (.046, -.030), (.046, .030), (.040, .036), (-.040, .036), (-.046, .030), (-.046, -.030)], 'bikeframe', step=.20, wear=.10)
    for s in (-1, 1):
        x = s * .037
        b.add(loft([[(x + dx, y + dy, z) for dx, dy in rect(.012, .064, .003)] for z, y in ((.262, .118), (.60, .098), (.92, .098))]), 'bikeframe', wear=.12)
        # Stay from the crank housing to the hub and on down to the front foot.
        stay = [(.300, .470), (.345, .474), (.640, .425), (.700, .420), (.935, .105), (.880, .095), (.655, .345), (.330, .392)]
        b.add(plate(stay, .010, .003, [[(z, y) for z, y in circle(.024, 14, (.66, .385))]], closed=True), 'bikeframe', frame((x + .005, 0, 0), (0, 0, 1), (-1, 0, 0)), wear=.14)
    b.add(box(.110, .050, .060, .006, base=True), 'bikeframe', move(0, .112, .285), wear=.1)
    # Seat tube, with its clamp and a post that slides in it; saddle on springs.
    foot, head = A(0, .125, -.235), A(0, .770, -.040)
    d = shop.kit.unit(head - foot)
    b.add(tube([foot, head], .034, 16, 'paint', caps=False), 'bikeframe', wear=.08)
    b.add(plate([(-.262, .150), (-.165, .150), (-.198, .268), (-.232, .268)], .050, .004, closed=True), 'bikeframe', frame((.025, 0, 0), (0, 0, 1), (-1, 0, 0)), wear=.1)
    b.add(lathe([(0, .036), (0, .042), (.050, .042), (.054, .036)], 18, 'paint'), 'tubing', along(head - d * .040, head), wear=.2)
    b.add(lathe([(-.003, .0240), (-.003, .0405), (.004, .0405), (.006, .0380), (.006, .0240)], 18, 'paint'), 'tubing', along(head, head + d), wear=.1)
    b.add(tube([head - d * .10, A(0, .862, -.018)], .0245, 14, caps=False), 'bright')
    for k in range(5):
        b.add(torus(.0246, .0011, 16, 4, 'paint'), 'black', along(head + d * (.016 + k * .013), head + d * .2))
    q = move(-.036, .748, -.047)
    b.add(tube([(0, 0, 0), (-.030, 0, 0), (-.046, -.010, .052)], .0065, 8, radius=.018), 'steel', q)
    b.add(drum(.046, .012, .004, 12, 'paint'), 'oxblood', q @ move(-.046, -.010, .030) @ turn('y', -90), wear=.1)
    b.add(box(.090, .018, .150, .005, base=True), 'tubing', move(0, .866, -.030), wear=.1)
    for s in (-1, 1):
        for z in (-.105, -.020):
            coil_ = [(s * .062 + .016 * math.cos(t * math.tau * 4), .868 + .036 * t, z + .016 * math.sin(t * math.tau * 4)) for t in np.linspace(0, 1, 40)]
            b.add(rope(coil_, .0034, 5, 'metal'), 'steel')
        b.add(tube([(s * .062, .868, -.105), (s * .040, .866, .020), (s * .016, .878, .110)], .0055, 7, radius=.06), 'steel')
    rings = []
    for z in np.linspace(-.190, .150, 20):               # wide behind, a nose in front
        t = (z + .190) / .340
        half = .128 * (1 - .82 * max(0, (t - .28) / .72) ** .85) * min(1, (t + .012) / .10) ** .5
        thick = .058 * min(1, (t + .02) / .12) ** .5 * min(1, (1.03 - t) / .10) ** .5
        crown = SADDLE + .006 * math.sin(t * math.pi) - .012 * t
        ring = []
        for k in range(24):
            a = k * math.tau / 24
            c, s_ = math.copysign(abs(math.cos(a)) ** .75, math.cos(a)), math.sin(a)
            drop = .018 * abs(c) ** 3
            ring.append((half * c, (crown - drop if s_ > 0 else crown - thick) + (0 if abs(s_) > .25 else (-drop * .2)) if False else crown - thick / 2 + thick / 2 * math.copysign(abs(s_) ** .7, s_) - (drop if s_ > 0 else 0), z))
        rings.append(ring)
    b.add(loft(rings), 'hide', wear=.08)
    # Crank housing on the beam, chain case along the viewer's side, wheel guard with its brake and tension screw.
    y, z = CRANK
    b.add(lathe([(-.064, 0), (-.064, .046), (-.058, .052), (.058, .052), (.064, .046), (.064, 0)], 24, 'paint'), 'bikeframe', move(0, y, z), wear=.1)
    span(b, (0, .150, .175), (0, y - .02, z - .02), [(-.030, -.030), (.030, -.030), (.030, .030), (-.030, .030)], 'bikeframe', up=(0, 0, 1), step=.12, wear=.08)
    span(b, (0, .520, -.110), (0, y + .012, z - .02), [(-.026, -.026), (.026, -.026), (.026, .026), (-.026, .026)], 'bikeframe', up=(0, 1, 0), step=.12, wear=.08)
    case_ = []
    for k in range(13):
        a = math.pi / 2 + k * math.pi / 12
        case_.append((z + .082 * math.cos(a), y + .082 * math.sin(a)))
    for k in range(11):
        a = -math.pi / 2 + k * math.pi / 10
        case_.append((HUB[1] + .048 * math.cos(a), HUB[0] + .048 * math.sin(a)))
    b.add(plate(case_, .016, .004, closed=True), 'olive', frame((-.046, 0, 0), (0, 0, 1), (-1, 0, 0)), wear=.14)
    screws(b, frame((-.062, 0, 0), (0, 0, 1), (-1, 0, 0)), [(z - .060, y + .020), (z + .050, y - .055), (HUB[1] + .028, HUB[0] + .012)], .006)
    b.add(lathe([(0, 0), (0, .020), (.008, .020), (.010, .014), (.010, 0)], 14), 'steel', move(-.062, HUB[0], HUB[1]) @ turn('y', 180))
    b.add(lathe([(0, 0), (0, .026), (.018, .026), (.020, .018), (.026, .012), (.026, 0)], 16), 'steel', move(.042, HUB[0], HUB[1]))
    R = .292
    arc = lambda r, a0, a1, n: [(HUB[1] + r * math.cos(math.radians(a)), HUB[0] + r * math.sin(math.radians(a))) for a in np.linspace(a0, a1, n)]
    guard = [[(x, py, pz) for (x, r) in ((-.042, R - .040), (-.046, R - .004), (-.040, R + .004), (.040, R + .004), (.046, R - .004), (.042, R - .040), (.038, R - .040), (.038, R - .006), (-.038, R - .006), (-.038, R - .040)) for pz, py in [(HUB[1] + r * math.cos(math.radians(a)), HUB[0] + r * math.sin(math.radians(a)))]] for a in np.linspace(38, 158, 19)]
    b.add(loft(guard), 'bikeframe', wear=.14)
    for a in (52, 146):                                  # its stays come up from the hub
        c_, s_ = math.cos(math.radians(a)), math.sin(math.radians(a))
        for s in (-1, 1):
            b.add(tube([(s * .044, HUB[0] + .045 * s_, HUB[1] + .045 * c_), (s * .044, HUB[0] + (R - .020) * s_, HUB[1] + (R - .020) * c_)], .0055, 7, caps=False), 'steel')
    q = move(0, HUB[0] + R + .002, HUB[1])
    b.add(box(.060, .024, .080, .005, base=True), 'tubing', q @ move(0, .010, 0), wear=.1)
    b.add(drum(.052, .008, .002, 10), 'bright', q @ dress.HOOK)
    b.add(lathe([(.050, 0), (.050, .027), (.058, .030), (.072, .030), (.078, .024), (.078, 0)], 20, 'fins'), RED, q @ dress.HOOK, wear=.1)
    # Uprights, bar and grips: these lie where the rider's hands and toes expect them.
    b.add(tube([(-.22, .150, .790), (.22, .150, .790)], .024, 12, 'paint'), 'bikeframe', wear=.1)
    for s in (-1, 1):
        b.add(box(.036, .070, .130, .006, base=True), 'bikeframe', move(s * .037, .120, .840), wear=.1)
        b.add(tube([(s * .22, .150, .7615), (s * .22, 1.190, .710), (s * .22, GRIP[0], GRIP[1])], .0245, 14, 'paint', radius=.09, steps=7, caps=False), 'bikeframe', wear=.08)
        b.add(lathe([(-.020, .026), (-.020, .031), (.020, .031), (.020, .026)], 16, 'paint'), 'tubing', along((s * .22, 1.02, .7184), (s * .22, 1.19, .710)), wear=.2)
        b.add(tube([(s * .105, *GRIP), (s * .350, *GRIP)], .0275, 14, 'fins'), 'rubber', wear=.1)
        b.add(lathe([(0, 0), (0, .030), (.006, .030), (.010, .024), (.010, 0)], 14, 'paint'), 'rubber', move(s * .348, *GRIP) @ (np.eye(4) if s > 0 else turn('y', 180)))
    b.add(tube([(-.22, *GRIP), (.22, *GRIP)], .0185, 12, 'paint'), 'bikeframe')
    b.add(tube([(-.22, 1.19, .710), (.22, 1.19, .710)], .0175, 12, 'paint'), 'bikeframe', wear=.05)
    # The clock on its stalk, turned to the rider; a bottle clipped to the outside of an upright.
    b.add(tube([(0, 1.190, .710), (0, 1.385, .735)], .016, 10, 'paint', caps=False), 'tubing')
    k_ = frame((0, 1.455, .722), (-1, 0, 0), (0, .30, -1))
    b.add(box(.250, .165, .050, .014, base=True), 'shell', k_ @ move(0, 0, -.012), wear=.12)
    b.add(plate(rect(.225, .140, .012), .006, .002, [rect(.110, .050, .006, (-.045, .030))], closed=True), 'bezel', k_ @ move(0, 0, .012), wear=.05)
    b.add(box(.112, .052, .002, .0005), 'glass', k_ @ move(-.045, .030, .0125))
    gauge(b, k_ @ move(.065, .012, .010), .036)
    for i, c in enumerate(('key', 'key', RED)):
        b.add(box(.024, .016, .008, .003), c, k_ @ move(-.085 + i * .032, -.038, .018))
    q = move(-.262, .560, .752) @ turn('x', 3)
    b.add(lathe([(0, 0), (0, .030), (.004, .034), (.110, .034), (.122, .030), (.134, .034), (.175, .034), (.186, .026), (.188, .020), (.206, .020), (.208, .012), (.222, .011), (.224, 0)], 20, 'paint'), 'upholstery', q @ dress.HOOK, wear=.04)
    b.add(lathe([(.186, .0265), (.186, .0285), (.205, .0285), (.205, .0205)], 18, 'paint'), 'cream', q @ dress.HOOK)
    for yy in (.030, .150):
        b.add(torus(.0365, .0028, 20, 5, 'metal', centre=yy), 'steel', q @ dress.HOOK)
    b.add(box(.010, .150, .016, .003, base=True), 'steel', q @ move(.0375, .090, 0))
    return b


def wheel_():
    """Flywheel, turning round x at the hub: heavy rim, five holes, a steel band the brake has polished."""
    b = Body('bikeWheel', FINE, 106)
    r = .272
    holes = [[(.150 * math.cos(math.radians(k * 72)) + p, .150 * math.sin(math.radians(k * 72)) + q) for p, q in circle(.052, 18)] for k in range(5)]
    for s in (-1, 1):
        b.add(plate(circle(r - .030, 48), .012, .003, [circle(.026, 16), *holes], closed=True), 'flywheel', frame((0, 0, 0), (0, 0, 1), (s, 0, 0)))
    b.add(lathe([(-.026, r - .046), (-.026, r - .006), (-.020, r), (.020, r), (.026, r - .006), (.026, r - .046), (.018, r - .050), (-.018, r - .050)][::1] + [(-.026, r - .046)], 56, 'metal'), 'flywheel')
    b.add(lathe([(-.018, r + .0004), (-.018, r + .0012), (.018, r + .0012), (.018, r + .0004)], 56, 'metal'), 'bright')
    b.add(lathe([(-.030, 0), (-.030, .030), (-.024, .038), (.024, .038), (.030, .030), (.030, 0)], 24), 'steel')
    b.add(box(.004, .050, .016, .001, base=True), 'yellow', move(-.0275, r - .028, 0))
    return b


def crank():
    """One arm, for the right of the rider (+x): from the spindle to the pedal's axle at z = .155."""
    b = Body('bikeCrank', FINE, 107)
    b.add(plate([(-.024, -.020), (-.010, -.026), (.030, -.022), (ARM - .010, -.013), (ARM + .010, -.012), (ARM + .017, 0), (ARM + .010, .012), (ARM - .010, .013), (.030, .022), (-.010, .026), (-.024, .020)], .014, .003, closed=True), 'stainless', frame((.0665, 0, 0), (0, 0, 1), (1, 0, 0)) @ np.diag([1., 1, 1, 1]), wear=.05)
    b.add(lathe([(.040, 0), (.040, .016), (.066, .016), (.082, .018), (.090, .015), (.090, 0)], 16), 'steel')
    b.add(drum(.020, .009, .002, 10, start=.066), 'steel', move(0, 0, ARM))
    return b


def pedal():
    """Turning on its own axle, side .14 from the middle; its top at y = .0175."""
    b = Body('bikePedal', FINE, 108)
    x0, x1 = -.052, .088
    c = (x0 + x1) / 2
    b.add(lathe([(-.066, .008), (x1 - .004, .008), (x1 - .004, 0)][::1], 12), 'steel')
    b.add(box(x1 - x0, .018, .175, .005, base=True), 'black', move(c, .0050, 0), wear=.1)
    for z in (-.080, .080):
        b.add(box(x1 - x0, .029, .014, .004, base=True), 'tubing', move(c, .0030, z), wear=.2)
    for x in (x0 + .012, x1 - .012, c):
        b.add(box(.012, .0060, .150, .002, base=True), 'rubber', move(x, .0145, 0))
    for z in (-.055, .055):
        b.add(box(.030, .006, .012, .002, base=True), 'ochre', move(x1 - .002, .004, z) @ turn('z', 90))
    return b


def bodies():
    return [seat(), pedestal(), headset(), jacket(), bike(), wheel_(), crank(), pedal()]
