"""What takes Curtis out: three sealed transit capsules and the low powered trolley they are pushed to the outer door on.

Measures of props() in src/obs/incident-disposal.js: a capsule is 1.05 x .394 x .67 round its middle, the three lie 414 mm
apart; the trolley's deck rises on its column, its wheels turn on the deck of the ship, hands close round the bar at (-.71, 1.103).
"""
from soft import *
shop.kit.FINISH.update(capsule=(0x8d9088, .05, .50, .18, .10), capsuledark=(0x4c534e, .10, .54, .26, .12), hazard=(0xa85d2c, 0, .54, .13, .12), clampsteel=(0x9a9a92, 1, .38, 0, .14), cartpaint=(0x565d55, .08, .56, .34, .16), deckrubber=(0x2a2d2b, 0, .82, 0, .16))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
W, H, D = 1.05, .394, .67
endwise = lambda x, s: frame((x, 0, 0), (0, 0, -s), (s, 0, 0))      # seat on an end: its x runs along the depth


def section(x, w, h, r, n=5):
    return [(x, y, z) for z, y in rounded(w, h, r, n)]


def capsule(b):
    """Two pressure shells that close on a seal at half height, ribbed, in end frames that lock into the next one on top."""
    body = [(-.452, .54, .270, .090), (-.440, .592, .318, .108), (-.420, .610, .336, .112), (.420, .610, .336, .112), (.440, .592, .318, .108), (.452, .54, .270, .090)]
    b.add(loft([section(x, d, h, r) for x, d, h, r in body]), 'capsule', wear=.06, dirt=.05)
    for x in (-.215, 0, .215):                            # pressed hoops
        b.add(loft([section(x + dx, .610 + 2 * g, .336 + 2 * g, .112 + g) for dx, g in ((-.022, -.002), (-.016, .008), (.016, .008), (.022, -.002))]), 'capsule', wear=.22)
    # The seal: two flanges and what shows of the gasket between them.
    for y, t, finish, g in ((.0095, .011, 'capsuledark', .016), (-.0095, .011, 'capsuledark', .016), (0, .010, 'deckrubber', .011)):
        P, F, U = loft([[(x, y + dy, z) for x, z in rounded(.900 + 2 * g, .612 + 2 * g, .100, 5)] for dy in (-t / 2, t / 2)])
        b.add((P, F, U), finish, wear=.20 if g > .012 else 0)
    # End frames: castings with corner feet, a window over the dished end, lashing eyes.
    for s in (-1, 1):
        m = endwise(s * .432, s)
        b.add(plate(rounded(D, H - .012, .070, 4), .074, .012, [rounded(D - .150, H - .150, .070, 4)], closed=True), 'capsuledark', m, wear=.24, dirt=.05)
        b.add(plate(rounded(D - .020, H - .032, .060, 4), .020, .007, [rounded(D - .130, H - .130, .064, 4)], closed=True), 'hazard', m @ move(0, 0, .072), wear=.10)
        b.add(loft([[(z, y, h) for z, y in rounded((D - .16) * k, (H - .16) * k, .070 * k, 4)] for h, k in ((.012, 1.), (.030, .97), (.046, .86), (.054, .62), (.057, .30))]), 'capsule', m, wear=.05)
        for sz in (-1, 1):
            for sy in (-1, 1):
                stack(b, move(s * .468, 0, 0) @ frame((0, sy * (H / 2 - .013), sz * (D / 2 - .064)), (1, 0, 0), (0, sy, 0)), [(-.030, .088, .096, .016), (.004, .088, .096, .016), (.011, .076, .084, .013)], 'capsuledark', 3, wear=.35)
                b.add(nut(.0125, .009), 'steel', m @ move(sz * (D / 2 - .052), sy * (H / 2 - .058), .092) @ turn('z', sz * 20 + sy * 7))
            b.add(tube([(sz * (D / 2 - .040), -.052, .066), (sz * (D / 2 - .040), -.052, .096), (sz * (D / 2 - .040), .052, .096), (sz * (D / 2 - .040), .052, .066)], .0075, 8, radius=.016), 'clampsteel', m)
        # Relief valve and its cap on the near end, a pressure gauge on the other.
        if s > 0:
            b.add(lathe([(0, .030), (.010, .030), (.013, .022), (.026, .020), (.030, .026), (.036, .025), (.038, 0)], 20), 'clampsteel', m @ move(0, 0, .055) @ UP)
        else:
            gauge(b, m @ move(0, 0, .052), .034)
    # Over-centre clamps along both sides, a lead seal through each.
    for sz in (-1, 1):
        for x in (-.330, -.110 if sz < 0 else -.352, .110 if sz < 0 else .352, .330):
            if sz > 0 and abs(x) < .34:
                continue
            q = frame((x, 0, sz * .319), (sz, 0, 0), (0, 0, sz))
            for y in (.030, -.030):
                b.add(box(.044, .026, .022, .004, base=True), 'capsuledark', q @ move(0, y, .004), wear=.2)
            stack(b, q @ move(0, -.004, .010), [(0, .034, .066, .007), (.007, .034, .066, .007), (.010, .028, .058, .005)], 'hazard', 3, wear=.28)
            b.add(tube([(-.012, .036, .012), (-.012, .004, .017), (.012, .004, .017), (.012, .036, .012)], .0028, 7, radius=.006), 'clampsteel', q)
    # Webbing right round, a ratchet on the near side.
    for x in (-.262, .262):
        line = rounded(.610 + .052, .336 + .020, .122, 6)
        inner = rounded(.610 + .044, .336 + .012, .118, 6)
        rows = [[(x + dx, y, z) for z, y in q] for dx, q in ((-.0245, line), (.0245, line), (.0245, inner), (-.0245, inner))]
        P = np.concatenate([np.array(r) for r in rows])
        n = len(line)
        F = [(i * n + j, i * n + (j + 1) % n, ((i + 1) % 4) * n + (j + 1) % n, ((i + 1) % 4) * n + j) for i in range(4) for j in range(n)]
        vol = sum(np.dot(P[f[0]], np.cross(P[f[k]], P[f[k + 1]])) for f in F for k in (1, 2))
        b.add((P, [f[::-1] for f in F] if vol < 0 else F, None), 'hazard', wear=.05, dirt=.10)
        for dx in (-.026, .026):                          # chocks carry it over the seal's flange
            b.add(box(.006, .050, .030, .002, base=True), 'capsuledark', move(x + dx, 0, .318))
        q = move(x, .072, .327)
        b.add(box(.060, .070, .012, .004, base=True), 'clampsteel', q @ move(0, 0, .004), wear=.1)
        b.add(drum(.066, .0090, .002, 12, start=-.033), 'iron', q @ move(0, .008, .011))
        b.add(plate([(-.022, -.034), (.022, -.034), (.026, .020), (-.026, .020)], .0055, .002, closed=True), 'clampsteel', q @ move(0, -.006, .0125), wear=.1)
    # Plate for the printed number and the lamp that says it is shut (src/obs/incident-disposal.js).
    b.add(plate(rounded(.545, .150, .014, 3), .016, .004, closed=True), 'capsuledark', move(0, .010, .3225), wear=.18)
    b.add(plate(rounded(.545, .150, .014, 3), .0045, .0015, [rounded(.520, .126, .008, 3)], closed=True), 'clampsteel', move(0, .010, .3375), wear=.1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(nut(.0050, .0035), 'steel', move(sx * .2655, .010 + sy * .0685, .3418))


def trolley(b):
    """The part that stays down: frame, motors, wheels, bumpers, the bar with its two dead-man grips."""
    b.add(plate(rounded(1.300, .700, .060, 4), .062, .010, [rounded(.800, .500, .040, 4)], closed=True), 'cartpaint', frame((0, .196, 0), (1, 0, 0), (0, 1, 0)), wear=.22, dirt=.06)
    for z in (-1, 1):
        panel(b, frame((0, .232, z * .354), (z, 0, 0), (0, 0, z)), rect(1.180, .096, .012), .012, -.010, 'cartpaint', corner=.012, edge=.004, cell=.16, wear=.14, rim=.5, dirt=.05)
        strip(b, frame((0, .232, z * .366), (z, 0, 0), (0, 0, z)), 1.150, .046, .0022, 'hazard', 'hazard', 14, lambda t: .10)
        for x in np.linspace(-.56, .56, 7):
            b.add(nut(.0085, .007), 'steel', frame((float(x), .268, z * .365), (z, 0, 0), (0, 0, z)))
    for s in (-1, 1):                                     # rubber bumpers, the battery and drive cases
        b.add(loft([[(s * (.648 + dx), .226 + y, z) for dx, y in ((0, -.034), (.026, -.030), (.036, -.012), (.036, .012), (.026, .030), (0, .034))] for z in np.linspace(-.330, .330, 5)]), 'deckrubber', tint=1.4)
        b.add(box(.200, .120, .420, .014, base=True), 'capsuledark', move(s * .200, .196, 0), wear=.12)
        for k in range(5):
            b.add(box(.120, .006, .003, .001), 'black', frame((s * .200, .160 + k * .016, .2105), (1, 0, 0), (0, 0, 1)))
    b.add(box(.500, .040, .540, .006, base=True), 'cartpaint', move(0, .250, 0), wear=.1)          # foot of the column
    for x in (-.46, .46):
        for z in (-1, 1):
            m = move(x, .119, z * .320)
            axle = m @ turn('y', -90 * z)
            b.add(lathe([(-.044, .060), (-.044, .098), (-.038, .110), (-.024, .1185), (.024, .1185), (.038, .110), (.044, .098), (.044, .060)], 34, 'paint'), 'deckrubber', axle, tint=1.3, dirt=.10)
            for k in range(17):                           # cleats
                b.add(box(.074, .012, .0035, .001, base=True), 'deckrubber', axle @ turn('x', k * 360 / 17) @ move(0, 0, .1180), tint=1.2)
            b.add(lathe([(-.040, 0), (-.040, .064), (.036, .064), (.040, .058), (.034, .052), (.026, .030), (.044, .024), (.048, .018), (.048, 0)], 26), 'clampsteel', axle)
            for k in range(5):
                a = k * math.tau / 5
                b.add(nut(.0065, .006), 'iron', axle @ move(.030, .043 * math.cos(a), .043 * math.sin(a)) @ turn('y', 90))
            b.add(plate([(-.052, .010), (.052, .010), (.040, -.070), (.020, -.104), (-.020, -.104), (-.040, -.070)], .012, .003, closed=True), 'cartpaint', frame((x, .212, z * .262 - .006), (1, 0, 0), (0, 0, 1)), wear=.2)
    # Handle: two raked posts, a brace, the bar, a small box with the key and the stop.
    foot, head = A(-.570, .240, 0), A(-.710, 1.103, 0)
    for z in (-.274, .274):
        o = A(0, 0, z)
        b.add(tube([foot + o, head + o], .0215, 14, 'paint'), 'cartpaint', wear=.16)
        b.add(lathe([(0, .044), (.012, .044), (.020, .030), (.052, .026), (.052, .0215)], 16, 'paint'), 'capsuledark', along(foot + o, head + o))
    for t in (.36, .74, .90):
        p = foot + (head - foot) * t
        b.add(tube([p + A(0, 0, -.274), p + A(0, 0, .274)], .0120, 10, 'paint', caps=False), 'cartpaint', wear=.12)
    b.add(tube([head + A(0, 0, -.330), head, head + A(0, 0, .330)], .0170, 14), 'clampsteel')
    for z in (-1, 1):
        q = move(-.710, 1.103, z * .211) @ turn('y', 90)
        b.add(lathe([(-.075, .017), (-.073, .0275), (-.060, .0285), (.060, .0285), (.073, .0275), (.075, .017)], 20, 'fins'), 'deckrubber', q, tint=1.5)
        b.add(lathe([(0, .017), (.004, .031), (.012, .031), (.015, .017)], 18, 'paint'), 'hazard', q @ move(z * -.102, 0, 0))
        b.add(tube([(-.702, 1.096, z * .128), (-.668, 1.080, z * .146), (-.660, 1.084, z * .211), (-.668, 1.080, z * .276), (-.702, 1.096, z * .294)], .0060, 8, radius=.03), 'hazard', wear=.1)
    c = foot + (head - foot) * .90
    m = frame(c + A(.028, .008, 0), (0, 0, -1), (.985, .16, 0))
    b.add(box(.200, .120, .050, .010, base=True), 'capsuledark', m, wear=.12)
    panel(b, m @ move(0, 0, .025), rect(.180, .100, .010), .003, -.004, 'capsule', corner=.008, edge=.002, cell=.08, rim=.3)
    b.add(lathe([(0, .020), (.006, .020), (.010, .015), (.018, .019), (.026, .017), (.028, 0)], 20, 'paint'), 'signal', m @ move(.052, .008, .028) @ UP)
    b.add(lathe([(0, .013), (.004, .013), (.006, .009), (.012, .009), (.012, 0)], 16), 'clampsteel', m @ move(-.050, .012, .028) @ UP)
    b.add(rope([A(-.690, .985, .080), A(-.700, .800, .170), A(-.650, .520, .226), A(-.612, .330, .230), A(-.612, .220, .220)], .0065, 7), 'deckrubber', tint=1.5)


def deck(b):
    """The lifting deck, round its own middle: ribbed plate with a rubber mat, stops at its ends, sockets for the capsules' feet."""
    # (it ends short of the raked posts of the handle, which it passes on its way up)
    b.add(plate(rounded(1.229, .810, .030, 3), .022, .005, closed=True), 'cartpaint', frame((.0605, -.0115, 0), (1, 0, 0), (0, 1, 0)), wear=.40, dirt=.06)
    for z in (-.300, 0, .300):
        b.add(box(1.110, .026, .050, .004, base=True), 'cartpaint', move(.0605, -.022, z), wear=.1)
    for k in range(15):
        b.add(box(.0085, .0035, .700, .001, base=True), 'deckrubber', move(-.448 + k * .064, .0118, 0), tint=1.5)
    for sx in (-1, 1):
        for sz in (-1, 1):
            q = frame((sx * .468, .0100, sz * .271), (1, 0, 0), (0, 1, 0))
            b.add(plate(rounded(.128, .136, .022, 3), .0100, .003, [rounded(.096, .104, .017, 3)], closed=True), 'hazard', q, wear=.18)
            b.add(box(.092, .100, .0225, .002, base=True), 'deckrubber', q, tint=1.3)
        for z in (-.374, .374):
            b.add(tube([(sx * .380 - .020, .008, z), (sx * .380 - .020, .032, z), (sx * .380 + .020, .032, z), (sx * .380 + .020, .008, z)], .0060, 8, radius=.010), 'clampsteel')
    b.add(plate(rounded(.420, .050, .010, 3), .016, .004, closed=True), 'cartpaint', frame((.640, .030, 0), (0, 0, 1), (1, 0, 0)), wear=.35)


def bellows(b):
    """The folded skirt round the lifting column, one unit high: the page draws it out as the deck goes up."""
    n, rows = 9, []
    for k in range(2 * n + 1):
        g = -.030 if k % 2 else 0
        rows.append([(x, k / (2 * n) - .5, z) for x, z in rounded(.480 + 2 * g, .400 + 2 * g, .050 + g * .5, 3)])
    b.add(loft(rows), 'deckrubber', tint=1.4, dirt=.05)


def bodies():
    out = []
    for k, (name, make) in enumerate(dict(transitCapsule=capsule, transitTrolley=trolley, transitDeck=deck, transitBellows=bellows).items()):
        b = Body(name, FINE, 170 + k)
        make(b)
        out.append(b)
    return out
