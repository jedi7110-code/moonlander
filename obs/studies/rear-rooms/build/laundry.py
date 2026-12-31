"""LEVEL 2: washing, wardrobe and washbasin. Doors, drum, docks and basket keep their places: droid and crew reach for them."""
import clothes
from common import *

MACHINES = (-.46, .14, -4.72)
CLOSET = (.51, .14, -4.77)
BASKET = (.84, .13, -3.45)


def tumbler(b, c, z, turned):
    """The drum: chromed sheet, a rolled lip, a perforated wall, three lifters, two rings pressed into its back round a hub.
    It is drawn like all other plate, at no cost of its own: the slopes of the rings catch the lamps, and what a turned
    chrome sheet throws back in fans round its middle is painted into its faces."""
    hard, seg = b.hard, 40
    first = hard.count
    P, F, U = lathe([(z - .006, .234), (z - .050, .226), (z - .060, .238), (z - .340, .238), (z - .352, .222), (z - .352, .204), (z - .339, .184), (z - .339, .172), (z - .352, .152),
                     (z - .352, .124), (z - .339, .104), (z - .339, .092), (z - .352, .072), (z - .352, .054), (z - .336, .040), (z - .330, 0)], seg)
    rng, streak, tint = np.random.default_rng(12), [], []
    for i in range(seg):
        a = (i + .5) * 360 / seg + turned
        fan = lambda at, wide: math.exp(-(((a - at + 180) % 360 - 180) / wide) ** 2)
        streak.append(.54 + .60 * max(fan(20, 35), fan(200, 35)) + .26 * max(fan(110, 18), fan(290, 18)) + rng.uniform(-.025, .025))
    for f in F:
        x, y, w = P[list(f)].mean(0)
        i = int(math.degrees(math.atan2(w, y)) % 360 / 360 * seg) % seg
        wall = math.hypot(y, w) > .228                   # (seen along its length: brighter below, darker overhead)
        tint.append(.92 - .20 * y / .238 if wall else streak[i])
    b.add((P, F, U), 'drumchrome', c @ turn('y', -90), tint=tint)
    for k in range(3):
        q = c @ turn('z', 30 + k * 120) @ move(.236, 0, z - .200)
        b.add(loft([[(x, y, zz) for x, y in ((.004, -.030), (.004, .030), (-.030, .012), (-.036, 0), (-.030, -.012))] for zz in (-.125, .125)], band='metal'), 'drumchrome', q)
    hard.bright = [*getattr(hard, 'bright', []), (first, hard.count)]    # build.py: no grime in its corners


def machine(b, m, dryer):
    """Front-loader: an enamelled front with the drum behind it, a fascia with programme knob and drawer. Its door is a part of its own."""
    z = .392
    b.add(plate(between(-.440, .440, .012, .900, .020), .030, .010, [circle(.236, 40, (0, .36)), rect(.780, .125, .012, (0, .752))], closed=True), 'washer', m @ move(0, 0, z - .030), wear=.10, dirt=.02)
    for s in (-1, 1):
        panel(b, m @ side(s * .438, .455, 0, s), rect(.740, .880), 0, -.006, 'washer', corner=.01, edge=.003, cell=.25, rim=.2)
    b.add(box(.86, .020, .74, .004, base=True), 'washer', m @ move(0, .890, 0))
    b.add(box(.86, .020, .74, .004, base=True), 'rackdark', m @ move(0, .020, 0))
    c = m @ move(0, .36, 0)
    tumbler(b, c, z, 0 if dryer else 25)
    for _ in range(200):                                 # (the stains of all that follows stay where they were)
        b.hard.lay(np.zeros((3, 3)), 'paint')
    for k in range(20):
        for j in range(6):
            a = (k + .5 * (j % 2)) * math.tau / 20
            q = c @ turn('z', math.degrees(a)) @ frame((.2372, 0, z - .095 - j * .043), (0, 0, 1), (-1, 0, 0))
            b.add((np.array([(x, y, 0) for x, y in circle(.0052, 6)]), [tuple(range(6))], None), 'black', q)
    b.add(torus(.232, .0125, 40, 9, 'paint'), 'rubber', c @ move(0, 0, z - .004) @ UP, tint=1.5)
    # Fascia.
    f = m @ move(0, .752, z - .022)
    b.add(box(.790, .134, .012, .002), 'rackdark', f @ move(0, 0, -.006))
    panel(b, f @ move(0, 0, .006), rect(.768, .113), .010, -.006, 'shell', corner=.010, edge=.003, cell=.10, wear=.05, rim=.3)
    q = f @ move(.250, 0, .016)
    b.add(lathe([(0, .046), (.003, .046), (.005, .037), (.028, .034), (.032, .028), (.032, 0)], 30, 'fins'), 'chrome', q @ UP)
    b.add(box(.004, .026, .003, .001), 'signal', q @ turn('z', -40 if dryer else 65) @ move(0, .016, .031))
    for k in range(12):
        a = k * math.tau / 12
        b.add(box(.0022, .007, .001, .0003), 'cream', q @ turn('z', math.degrees(a)) @ move(0, .0530, 0))
    b.add(plate(rect(.170, .052, .006), .006, .002, [rect(.154, .036, .004)], closed=True), 'bezel', f @ move(.080, .012, .0155))
    b.add(box(.156, .038, .0016, .0004), 'black', f @ move(.080, .012, .0158))
    for k in range(4):
        b.add(box(.026, .015, .007, .003), 'key' if k != 1 else 'teal', f @ move(.022 + k * .038, -.034, .0155))
    if not dryer:                                        # powder drawer
        b.add(plate(rect(.200, .082, .008), .008, .003, closed=True), 'washer', f @ move(-.255, 0, .0155), wear=.10)
        b.add(box(.120, .014, .007, .002), 'black', f @ move(-.255, -.026, .0205))
    else:
        for k in range(7):
            b.add(box(.200, .0045, .003, .001), 'black', f @ move(-.255, -.034 + k * .0115, .0155))


def door(b):
    """Round the hinge, as in the ship: x = 0 the hinge, the middle of the glass at x = .28."""
    c = move(.28, 0, 0)
    b.add(lathe([(-.022, .218), (-.022, .262), (-.014, .272), (.010, .274), (.022, .266), (.028, .248), (.024, .226), (.006, .216)], 48, 'paint'), 'washer', c @ UP, wear=.14)
    b.add(torus(.249, .0060, 48, 7), 'chrome', c @ move(0, 0, .0265) @ UP)
    b.add(torus(.216, .0105, 44, 8, 'paint'), 'rubber', c @ move(0, 0, -.004) @ UP, tint=1.5)
    b.add(plate([(.500, -.062), (.538, -.050), (.548, -.030), (.548, .030), (.538, .050), (.500, .062), (.512, 0)], .026, .006, closed=True), 'chrome', move(0, 0, .010), wear=.1)
    b.add(box(.018, .072, .010, .003), 'black', move(.517, 0, .032))
    for s in (-1, 1):
        b.add(box(.060, .034, .020, .005), 'steel', move(.012, s * .110, -.004))
        b.add(drum(.050, .0095, .002, 12, start=-.025), 'chrome', move(-.004, s * .110, .012) @ turn('z', 90))


def machines(b):
    m = move(*MACHINES)
    for i in range(2):
        machine(b, m @ move(0, i * .94, 0), i == 1)
    # The carrier both stand in.
    w, h = .952, 2.100
    for s in (-1, 1):
        for z in (-.395, .444):
            b.add(box(.038, h, .038, .005), 'rackpaint', m @ move(s * (w / 2 - .019), h / 2, z - .019), wear=.2)
    for sx in (-1, 1):
        for z in (-.395, .425):
            b.add(box(.070, .034, .070, .006, base=True), 'girder', m @ move(sx * (w / 2 - .035), -.012, z), wear=.3)
    for y in (.006, .946):
        b.add(box(w - .02, .012, .82, .003, base=True), 'rackpaint', m @ move(0, y, .010))
    for y in (.0, .926, 1.900, 2.070):
        b.add(box(w - .070, .030, .034, .004, base=True), 'rackpaint', m @ move(0, y + .015, .444), wear=.25)
    b.add(box(w - .02, .016, .84, .003, base=True), 'rackpaint', m @ move(0, h - .008, .024), wear=.15)
    panel(b, m @ move(0, 1.998, .440), rect(w - .084, .146), .006, -.008, 'case', corner=.010, edge=.003, cell=.14, wear=.05, rim=.4)
    for s in (-1, 1):
        for y in (.945, 1.945):
            catch(b, m @ move(s * .36, y + .012, .460 if y < 1 else .4445))
    # Soap and pegs on top.
    q = m @ move(-.300, h, .26) @ turn('y', 12)
    b.add(box(.150, .110, .080, .002, base=True), 'pill', q @ move(0, .055, 0))
    b.add(box(.1514, .024, .0814, .0004, base=True), 'teal', q @ move(0, .073, 0))
    tin(b, m @ move(-.110, h, .24), .045, .095, 'oxblood')
    # Hoses and the drain, down the gap to the closet.
    for k, finish in enumerate(('signal', 'teal')):
        b.add(tube([(w / 2 + .012, .30 + k * .06, .10), (w / 2 + .012, 1.2, .10 + k * .035), (w / 2 + .012, 2.05, .10 + k * .035), (w / 2 + .012, 2.12 + k * .034, -.10), (w / 2 + .012, 2.12 + k * .034, -.838)], .0105, 8, 'paint', radius=.06, caps=False), finish, m)


def closet(b, prints, work):
    """Open locker: a drawer, a linen shelf, the rail; a lamp nobody ever fixed stays off."""
    m = move(*CLOSET)
    w, h, back, front = .946, 2.040, -.405, .377
    d, mid = front - back, (front + back) / 2
    for s in (-1, 1):
        panel(b, m @ side(s * w / 2, h / 2, mid, s), rect(d, h), 0, -.016, 'cab', corner=0, edge=.004, cell=.30, wear=.05, rim=.3)
        panel(b, m @ side(s * (w / 2 - .018), h / 2, mid, -s), rect(d - .02, h - .02), 0, -.003, 'cab', corner=0, edge=.001, cell=.18, rim=0, dirt=.02)
        b.add(box(.040, h, .030, .005), 'cab', m @ move(s * (w / 2 - .020), h / 2, front - .026), wear=.24)
    panel(b, m @ move(0, h / 2, back + .016), rect(w - .03, h - .02), 0, -.012, 'olivedark', corner=0, edge=.001, cell=.22, rim=0)
    b.add(box(w - .02, .020, d, .004, base=True), 'cab', m @ move(0, h - .010, mid), wear=.15)
    panel(b, m @ move(0, 1.962, front - .010), rect(w - .076, .150), .012, -.010, 'cab', corner=.010, edge=.004, cell=.16, wear=.08, rim=.4)
    b.add(box(w - .05, .070, d - .06, .003, base=True), 'black', m @ move(0, .035, mid - .01))
    # Drawer below, the linen shelf with its rail over it.
    q = m @ move(0, .208, front - .004)
    joinery.leaf(b, q, w - .090, .262, 'olive', ring=.024, hinges=0, wear=.09)
    pull(b, q @ move(0, .030, -.005), .18)
    b.add(plate(rect(.110, .046, .004), .004, .001, [rect(.098, .034, .002)], closed=True), 'steel', q @ move(0, -.045, -.0055), wear=.1)
    b.add(box(.100, .036, .0012, .0003), 'paper', q @ move(0, -.045, -.0049))
    for s in (-1, 1):
        catch(b, q @ move(s * .350, .060, -.005))
    b.add(box(w - .030, .018, d - .02, .003, base=True), 'tray', m @ move(0, .361, mid), wear=.1)
    b.add(tube([(-w / 2 + .03, .440, front - .022), (w / 2 - .03, .440, front - .022)], .0075, 9, caps=False), 'chrome', m)
    for x, z, items in ((-.215, .115, (('towelsage', .060), ('towelsand', .056), ('towelsage', .058))), (.215, .110, (('whitecloth', .042), ('whitecloth', .040), ('navycloth', .046), ('whitecloth', .040)))):
        y = .370
        for k, (finish, t) in enumerate(items):
            folded(b, m @ move(x, y, z) @ turn('y', (k * 37 + 11) % 7 - 3), .350 - .008 * k, .330, t, finish, 3, seed=k + int(x * 100))
            y += t + .001
    clothes.rail(b, prints, work, m @ move(0, 1.760, .020))
    # Shoe tray under Milo's boots (storedBoots in rear-room-furnishings.js), clear of the drain's frame.
    q = frame((.480, FLOOR - .001, -3.960), (1, 0, 0), (0, 1, 0))
    b.add(plate(rounded(.400, .330, .020, 3), .0030, .001, closed=True), 'rubber', q, tint=1.7)
    b.add(plate(rounded(.400, .330, .020, 3), .012, .003, [rounded(.380, .310, .014, 3)], closed=True), 'rubber', q, tint=1.9)


def basket(b, work):
    """Moulded bin on four feet, slots in its sides, the week's washing in it."""
    m = move(*BASKET)
    w, d, h = .418, .478, .318
    wallline = lambda by, y: [(x, y, z) for x, z in rounded(w + 2 * by, d + 2 * by, .050 + by, 4)]
    b.add(loft([wallline(-.030, 0), wallline(-.026, .010), wallline(-.004, h - .030), wallline(.010, h - .026), wallline(.014, h - .010), wallline(.008, h), wallline(-.004, h), wallline(-.010, h - .014), wallline(-.032, .016), wallline(-.040, .012)]), 'polymer', m, wear=.05)
    for s, n in ((1, 7), (-1, 7)):
        for k in range(n):
            q = m @ frame(((k - 3) * .046, .165, s * (d / 2 - .0165)), (s, 0, 0), (0, .085 * 1, s))
            b.add((np.array([(x, y, .0018) for x, y in rounded(.018, .150, .008, 3)]), [tuple(range(16))], None), 'black', q)
    for s in (-1, 1):
        for k in range(8):
            q = m @ frame((s * (w / 2 - .0165), .155, (k - 3.5) * .046), (0, 0, -s), (s, .085, 0))
            b.add((np.array([(x, y, .0018) for x, y in rounded(.018, .130, .008, 3)]), [tuple(range(16))], None), 'black', q)
        q = m @ frame((s * (w / 2 + .010), h - .035, 0), (0, 0, -s), (s, 0, 0))
        b.add(tube([(-.060, .010, 0), (-.060, -.014, .026), (.060, -.014, .026), (.060, .010, 0)], .008, 8, 'paint', radius=.016), 'polymer', q)
    g = np.load(os.path.join(work, 'hung-heap.npz'))
    p, t, flat = g['points'], g['tris'], g['flat']
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.add(lathe([(-.0190, 0), (-.0190, .016), (-.016, .018), (.006, .020), (.006, 0)], 12, 'paint'), 'rubber', m @ move(sx * .130, 0, sz * .160) @ turn('z', 90), tint=1.5)
    p = p * [1.0, 1.24, 1.0] + [0, .010, 0]
    for k, finish in enumerate(('towelsand', 'whitecloth', 'towelrust', 'denimcloth')):
        n = len(p) // 4
        pick = (t[:, 0] >= k * n) & (t[:, 0] < (k + 1) * n)
        q = t[pick] - k * n
        uv = flat[k * n:(k + 1) * n] * 384 + [500 - k * 260, 480]
        b.add((p[k * n:(k + 1) * n], [tuple(int(i) for i in f) for f in q], [uv[f] for f in q]), finish, m)


def linenwall(b):
    """Right wall by the door: towels on hooks, a peg bag, the iron's board folded away."""
    q = wall(-1) @ move(-2.640, 1.640, .0)
    dress.hooks(b, q, 3, .155)
    dress.hung(b, q @ move(-.155, .014, .068), 'hookA', 'towelrust', 'whitecloth', loop=.0075)
    dress.hung(b, q @ move(.0, .014, .068), 'hookB', 'towelsand', 'towelsage', loop=.0075)
    m = wall(-1) @ move(-4.020, 0, .0)                    # board, on its two brackets
    line = [(-.150, .36), (.150, .36), (.150, 1.36), (.120, 1.58), (.060, 1.72), (0, 1.76), (-.060, 1.72), (-.120, 1.58), (-.150, 1.36)]
    b.add(plate(fillet(line, .03, 2).tolist(), .026, .010, closed=True), 'towelsage', m @ move(0, 0, .034))
    for y in (.62, 1.30):
        b.add(box(.360, .030, .034, .004), 'steel', m @ move(0, y, .0), wear=.1)
        b.add(box(.030, .034, .070, .004), 'signal', m @ move(.172, y, .0), wear=.1)


def vanity(b):
    """In the washbasin's own frame (src/obs/grooming.js): x along the wall, z out from it, its floor at 0."""
    m = np.eye(4)
    b.add(box(.820, .100, .340, .003, base=True), 'black', move(0, .050, 0))
    for s in (-1, 1):
        panel(b, side(s * .420, .485, 0, s), rect(.430, .840), 0, -.014, 'cab', corner=0, edge=.004, cell=.22, wear=.05, rim=.3)
    b.add(plate(between(-.420, .420, .070, .905, .006), .022, .004, [between(-.396, -.010, .098, .868, .008), between(.010, .396, .098, .868, .008)], closed=True), 'cab', move(0, 0, .200), wear=.12)
    b.add(box(.822, .78, .010, .002), 'black', move(0, .49, .166))
    for s in (-1, 1):
        q = move(s * .203, .483, .222)
        joinery.leaf(b, q, .372, .756, 'olive', hinge=s, slots=((0, -.285, .19, .070, 5),), wear=.07)
        paddle(b, q @ move(-s * .135, .200, -.004))
    # Worktop with the opening for the basin, notched at the gate's side.
    line = [(-.46, -.27), (.46, -.27), (.46, .27), (-.37, .27), (-.37, .20), (-.46, .20)]
    top_ = [(x, -y) for x, y in line][::-1]
    hole = [(.262 * math.cos(a), -.020 + .180 * math.sin(a)) for a in np.linspace(0, math.tau, 40, endpoint=False)]
    b.add(plate(top_, .034, .006, [hole], closed=True), 'counter', frame((0, .939, 0), (1, 0, 0), (0, 1, 0)), wear=.10, dirt=.03)
    b.add(box(.90, .070, .014, .004), 'counter', move(0, .973 - .0, -.262), wear=.06)
    prof = [(-.150, 0), (-.150, .055), (-.140, .100), (-.100, .165), (-.030, .222), (.020, .244), (.034, .252), (.038, .262), (.034, .272), (.028, .272)]
    outer = [(h, r) for h, r in prof]
    inner_ = [(.028, .272), (.034, .272), (.038, .262), (.034, .250), (.018, .238), (-.030, .214), (-.098, .156), (-.134, .092), (-.142, .030), (-.142, 0)]
    P, F, U = lathe([*outer[:-1], *inner_[1:]], 44)
    b.add((P * [1, 1, 1], F, U), 'tray', move(0, .943, .020) @ np.diag([1., 1, .69, 1]) @ turn('z', 90), dirt=.02)
    b.add(lathe([(0, 0), (0, .026), (.004, .026), (.005, .018), (.002, .016), (.002, 0)], 20), 'chrome', move(0, .802, .020) @ turn('z', 90))
    # Mixer tap: a base, a bent spout, two cross heads.
    b.add(box(.190, .022, .050, .010, base=True), 'chrome', move(0, .984, -.200))
    b.add(tube([(0, .985, -.200), (0, 1.190, -.200), (0, 1.205, -.100), (0, 1.150, -.045)], .0125, 14, radius=.055, steps=7), 'chrome')
    b.add(lathe([(0, .0125), (.012, .0155), (.018, .0155), (.018, 0)], 16), 'chrome', along(A(0, 1.150, -.045), A(0, 1.120, -.030)))
    for s in (-1, 1):
        q = move(s * .072, .995, -.200)
        b.add(lathe([(0, .013), (.020, .012), (.024, .017), (.032, .017), (.034, 0)], 16), 'chrome', q @ turn('z', 90))
        for a in (0, 90):
            b.add(drum(.054, .0055, .002, 9, start=-.027), 'chrome', q @ move(0, .028, 0) @ turn('y', a + 20))
        b.add(lathe([(0, 0), (0, .007), (.002, .006), (.002, 0)], 12, 'paint'), 'signal' if s < 0 else 'teal', q @ move(0, .034, 0) @ turn('z', 90))
    for x in (0, .30):                                    # charging cradles: clipper and shaver stand in them
        stack(b, frame((x, .970, .220), (1, 0, 0), (0, 1, 0)), [(0, .094, .104, .016), (.024, .090, .100, .015), (.032, .078, .088, .012)], 'latch', 4, wear=.1)
        b.add(box(.046, .003, .044, .001, base=True), 'black', move(x, 1.0015, .220))
        b.add(lathe([(0, 0), (0, .0035), (.002, .0030), (.002, 0)], 10, 'paint'), 'teal', move(x + .030, 1.002, .252) @ turn('z', 90))
    # What two men leave beside a basin.
    b.add(lathe([(0, 0), (0, .030), (.004, .033), (.092, .035), (.092, .032), (.008, .030), (.008, 0)], 20, 'paint'), 'cream', move(-.345, .974, -.170) @ turn('z', 90))
    for k, (finish, a, c) in enumerate((('teal', 14, 20), ('signal', -12, 60))):
        q = move(-.345 + (k - .5) * .02, .985, -.170) @ turn('y', c) @ turn('z', a)
        b.add(box(.009, .170, .006, .002), finish, q @ move(0, .080, 0))
        b.add(box(.010, .028, .012, .002), 'cream', q @ move(0, .150, .006))
    b.add(box(.088, .010, .060, .004, base=True), 'chrome', move(.345, .979, -.165))
    b.add(loft([[(x, y, z) for x, z in rounded(.066 * k, .042 * k, .016 * k, 3)] for y, k in ((.985, .9), (.989, 1.), (.999, 1.), (1.005, .82))]), 'towelsage', move(.345, 0, -.165))
    jar(b, move(-.250, .974, -.205), .026, .115, 'amberglass')
    # The mirror's frame on its cabinet, a shelf under it, a lamp housing over it, the towel ring.
    b.add(box(.800, .990, .030, .008, base=True), 'cab', move(0, 1.630, -.206), wear=.06)
    b.add(plate(rounded(.800, .980, .020, 3), .034, .007, [rounded(.704, .874, .008, 3)], closed=True), 'cab', move(0, 1.630, -.196), wear=.16)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.add(nut(.0075, .006), 'steel', move(sx * .376, 1.630 + sy * .463, -.163))
    b.add(loft([[(x, y, z) for x, z in ((-.375 * k, -.228), (.375 * k, -.228), (.375 * k, -.228 + deep), (-.375 * k, -.228 + deep))] for y, k, deep in ((2.200, .96, .080), (2.186, 1., .118), (2.162, 1., .122))]), 'fascia', wear=.12)
    b.add(box(.56, .090, .016, .003, base=True), 'girder', move(0, 2.140, -.214))
                                                          # ring and hand towel on the end of the cabinet
    r = side(.420, .700, .040, 1)
    b.add(torus(.070, .0050, 26, 7), 'chrome', r @ move(0, -.030, .036) @ UP)
    b.add(lathe([(-.001, .022), (.006, .022), (.010, .010), (.040, .009), (.040, 0)], 14), 'chrome', r @ move(0, .040, 0) @ UP)
    dress.hung(b, r @ move(0, -.100, .036), 'ring', 'towelsand', 'whitecloth')


def bodies(work):
    prints = {n: Body(n, FINE, 140 + k) for k, n in enumerate(('printSweat', 'patchLeft', 'patchRight'))}
    b, f, v, d, cloth_ = (Body(n, FINE, 130 + k) for k, n in enumerate(('rearRoom2', 'rearRoom2Fit', 'vanity', 'washerDoor', 'rearRoom2Cloth')))
    room(b, 'wall', 'wall', drain=True)
    both = Split(f, cloth_)
    machines(both)
    closet(both, prints, work)
    basket(both, work)
    linenwall(both)
    vanity(Split(v, v))
    door(d)
    return [b, f, cloth_, v, d, *prints.values()], {}


SOFT = {'whitecloth', 'browncloth', 'brownseam', 'navycloth', 'navyrib', 'denimcloth', 'towelsage', 'towelsand', 'towelrust', 'threadpale', 'button', 'leather', 'oat', 'wool', 'roll'}


class Split:
    """Sends what is woven to a body of its own: it has another material on the page."""

    def __init__(self, hard, woven):
        self.hard, self.woven, self.rng = hard, woven, hard.rng

    def add(self, shape, finish='steel', at=None, *more, **kw):
        (self.woven if finish in SOFT else self.hard).add(shape, finish, at, *more, **kw)
        return self
