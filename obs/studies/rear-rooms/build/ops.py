"""LEVEL 1, behind the bridge: the watch room. A chart desk under the window, instruments and records along the walls."""
from common import *

WINDOW = (1.20, .82, 1.51)                               # opening in the rear wall: width, height, middle over the deck


def window(b):
    w, h, y = WINDOW
    m = rear @ move(0, y, 0)
    line = rect(w - .014, h - .014, .12)[::-1]
    size = lambda by: rect(w + 2 * by, h + 2 * by, .12 + by * .586)
    b.add(plate(size(.150), .072, .012, [size(-.012)], closed=True), 'casting', m @ move(0, 0, -.012), wear=.14, dirt=.05)
    b.add(plate(size(.058), .030, .009, [size(-.012)], closed=True), 'nose', m @ move(0, 0, .056), wear=.32)
    ring = spaced(size(.104), .165)
    for k, (x, v) in enumerate(ring):
        b.add(lathe([(0, 0), (0, .019), (.0035, .019), (.0035, 0)], 12), 'steel', m @ move(x, v, .059) @ UP)
        b.add(nut(.0130, .011), 'steel', m @ move(x, v, .062) @ turn('z', k * 31))
    b.add(plate(size(.004), .016, .004, [size(-.040)], closed=True), 'rubber', m @ move(0, 0, -.018))


def binder(b, m, h=.235, t=.045, d=.19, finish='navy'):
    b.add(box(t, h, d, .004), finish, m @ move(0, h / 2, -d), wear=.05)
    b.add(box(t * .72, h * .34, .0010, .0003), 'paper', m @ move(0, h * .68, 0))
    b.add(torus(.009, .0016, 12, 5), 'chrome', m @ move(0, h * .16, .0004) @ UP)


def recorder(b, m, w, h, d):
    """Rack instrument: a front plate with a drum recorder, two meters and knobs."""
    b.add(box(w - .02, h - .01, d, .006, base=True), 'rackdark', m @ move(0, h / 2, -d / 2))
    panel(b, m @ move(0, h / 2, 0), rect(w, h - .008), .004, -.006, 'case', corner=.006, edge=.002, cell=.12, wear=.05, rim=.35)
    for s in (-1, 1):
        pull(b, m @ move(s * (w / 2 - .022), h / 2, .004) @ turn('z', 90), h * .56, .0045, .026, 'chrome')
    f = m @ move(-w * .20, h / 2, .004)
    b.add(plate(rect(w * .36, h * .66, .008), .010, .003, [rect(w * .31, h * .50, .005)], closed=True), 'bezel', f)
    b.add(box(w * .31, h * .50, .002, .0005), 'paper', f)
    pts = [(-w * .15 + w * .30 * t, h * .10 * math.sin(t * 19) * math.exp(-((t - .5) / .3) ** 2) + .003 * math.sin(t * 60), .0026) for t in np.linspace(0, 1, 60)]
    b.add(rope(pts, .0010, 4), 'signal', f)
    for k in range(2):
        gauge(b, m @ move(w * (.10 + .14 * k), h * .62, .002), min(.034, h * .24))
    for k in range(4):
        q = m @ move(w * (.075 + .075 * k), h * .25, .004)
        b.add(lathe([(0, .0125), (.002, .0125), (.003, .0095), (.015, .0085), (.017, .006), (.017, 0)], 12, 'fins'), 'bezel', q @ UP)
        b.add(box(.0018, .008, .001, .0003), 'cream', q @ turn('z', k * 50 - 60) @ move(0, .004, .017))


def instruments(b):
    """Left wall: what records the ship's voyage, over two drawers of spares."""
    w, h, d = 1.32, 1.810, .380
    m = frame((-1.096, FLOOR, -3.79), (0, 0, -1), (1, 0, 0))
    ys = (.440, .780, 1.120, 1.440)
    rack(b, m, w, h, d, ys, lip=.040)
    inner = w - .10
    b.add(box(w - .07, .372, d - .046, .003, base=True), 'rackdark', m @ move(0, .232, (d - .046) / 2 + .012))
    for k in range(2):
        x = (k - .5) * inner / 2
        joinery.leaf(b, m @ move(x, .235, d - .012), inner / 2 - .012, .350, 'olive', slots=(), hinges=0, ring=.022, wear=.08)
        pull(b, m @ move(x, .300, d - .014), .15)
        card(b, m @ move(x, .225, d - .0155), .100, .042)
        catch(b, m @ move(x + .22, .330, d - .014))
    f = d - .020
    recorder(b, m @ move(-.300, ys[0] - .008, f), .600, .270, .28)
    recorder(b, m @ move(.310, ys[0] - .008, f), .580, .270, .28)
    for k, (t, finish) in enumerate(((.050, 'navy'), (.050, 'navy'), (.036, 'wine'), (.055, 'olive'), (.050, 'navy'), (.040, 'khaki'), (.052, 'wine'))):
        binder(b, m @ move(-.560 + k * .058, ys[1], f - .012 - .006 * (k % 3)), finish=finish, t=t)
    binder(b, m @ move(-.112, ys[1] + .004, f - .02) @ turn('z', 16), finish='olive', t=.05)
    dress.case(b, m @ move(.330, ys[1], f - .155), .500, .250, .290, 'khaki')
    for k, (r, long) in enumerate(((.034, .27), (.034, .27), (.034, .27), (.034, .27), (.034, .27))):      # rolled charts end on
        x, y = -.560 + (k % 3) * .074 + (.037 if k > 2 else 0), ys[2] + .036 + (.059 if k > 2 else 0)
        q = m @ move(x, y, f - .02 - .012 * (k % 2)) @ turn('y', 90)
        b.add(lathe([(-long, r), (0, r), (0, r * .86), (-.03, r * .84), (-.03, 0)][::1], 20, 'paint'), ('paper', 'cream', 'paper', 'paper', 'cream')[k], q)
    dress.crate(b, m @ move(-.115, ys[2], f - .145), .280, .230, .280, 'plastic')
    recorder(b, m @ move(.330, ys[2] - .008, f), .540, .260, .28)
    for k in range(4):
        dress.crate(b, m @ move(-.468 + k * .312, ys[3], f - .145), .290, .235, .285, ('olive', 'cab', 'cab', 'olive')[k], wear=.06)
        card(b, m @ move(-.468 + k * .312, ys[3] + .110, f - .0045), .110, .046)


def desk(b):
    """Under the window: a chart under glass, an anglepoise, what the last watch left."""
    z, y, w, d = -5.170, .908, 1.30, .72
    m = move(0, 0, z)
    b.add(box(w, .040, d, .008, base=True), 'tabledeck', m @ move(0, y - .020, 0), wear=.10, dirt=.05)
    b.add(plate([(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)], .010, .003, [between(-w / 2 + .030, w / 2 - .030, -d / 2 + .030, d / 2 - .030)], closed=True), 'chrome', m @ frame((0, y - .001, 0), (1, 0, 0), (0, 1, 0)), wear=.2)
    paper(b, m @ frame((-.215, y + .0012, .03), (1, 0, .03), (0, 1, 0)), .78, .54, 'paper')
    for s in (-1, 1):
        for zz in (-.300, .300):
            b.add(tube([(s * .600, y - .030, z + zz), (s * .600, FLOOR + .012, z + zz)], .0175, 12, 'paint', caps=False), 'rackpaint', wear=.12)
            b.add(lathe([(-.002, .034), (.008, .034), (.013, .021), (.030, .019), (.030, 0)], 14, 'paint'), 'girder', frame((s * .600, FLOOR, z + zz), (0, 1, 0), (0, 0, 1)), wear=.2)
        b.add(tube([(s * .600, .300, z - .300), (s * .600, .300, z + .300)], .0130, 10, 'paint', caps=False), 'rackpaint', wear=.25)
        panel(b, side(s * .592, .690, z, s), rect(.56, .30), .004, -.006, 'olive', corner=.01, edge=.002, cell=.16, wear=.04, rim=.3)
    b.add(tube([(-.600, .300, z - .300), (.600, .300, z - .300)], .0130, 10, 'paint', caps=False), 'rackpaint')
    b.add(box(1.16, .100, .54, .006, base=True), 'rackdark', m @ move(0, y - .092, -.02))
    for k in range(2):                                   # two shallow chart drawers
        q = m @ move((k - .5) * .580, y - .094, .272)
        joinery.leaf(b, q, .570, .098, 'olive', ring=.014, hinges=0, wear=.10)
        pull(b, q @ move(0, .004, -.004), .13, .0055, .026)
        catch(b, q @ move(.225, .018, -.004))
    # Lamp: weighted foot, two arms, a shade turned to the chart.
    o = A(.500, y, z - .230)
    b.add(lathe([(0, 0), (0, .062), (.010, .064), (.018, .050), (.026, .014), (.050, .012), (.050, 0)], 22, 'paint'), 'signal', move(*o) @ turn('z', 90), wear=.1)
    j = [o + A(0, .045, 0), o + A(.070, .270, .010), o + A(-.110, .420, .070)]
    for p, q in zip(j, j[1:]):
        for dz in (-.010, .010):
            b.add(tube([p + A(0, 0, dz), q + A(0, 0, dz)], .0042, 7), 'chrome')
        b.add(drum(.034, .012, .003, 12, start=-.017), 'bezel', move(*q) @ turn('y', 90))
    shade = along(j[2] + A(.02, .01, -.01), j[2] + A(-.080, -.070, .060))
    b.add(lathe([(-.030, .020), (.012, .026), (.050, .046), (.110, .072), (.110, .066), (.052, .040), (.014, .018), (.014, 0)], 24, 'paint'), 'signal', shade, wear=.08)
    b.add(rope([o + A(-.045, .010, -.02), o + A(-.05, .003, -.07), o + A(-.02, .003, -.105)], .0035, 6), 'rubber')
    # A mug, dividers, pencils, a logbook, the headset.
    q = move(.480, y + .002, z + .150)
    b.add(lathe([(0, 0), (0, .036), (.003, .039), (.088, .039), (.090, .036), (.010, .034), (.010, 0)], 24, 'paint'), 'cream', q @ turn('z', 90), wear=.04)
    b.add(torus(.024, .0048, 18, 7, 'paint', arc=(-100, 100)), 'cream', q @ move(.037, .046, 0) @ turn('y', 90) @ turn('z', 0) @ turn('x', 90))
    b.add(lathe([(.070, 0), (.070, .0335), (.0702, 0)], 20, 'paint'), 'soil', q @ turn('z', 90))
    q = move(-.500, y + .002, z + .020) @ turn('y', 17)
    b.add(box(.170, .024, .235, .003, base=True), 'wine', q @ move(0, .012, 0), wear=.05)
    b.add(box(.163, .018, .230, .001, base=True), 'paper', q @ move(.004, .012, .001))
    for k, (x, zz, a) in enumerate(((-.26, .22, 24), (-.23, .19, 31), (-.30, -.13, -40))):
        b.add(drum(.150, .0036, .001, 6, 'paint'), ('ochre', 'signal', 'ochre')[k], move(x, y + .0062, z + zz) @ turn('y', a), wear=.02)
    for s in (-1, 1):
        b.add(tube([(-.14, y + .006, z + .02), (-.14 + s * .030, y + .006, z + .150)], .0022, 6), 'chrome')
    b.add(lathe([(0, 0), (0, .007), (.006, .008), (.010, 0)], 10), 'chrome', frame((-.14, y + .003, z + .018), (0, 1, 0), (0, 0, 1)))
    # A small brass telescope on its stand, for the hours when nothing happens.
    # Pushed into the corner: the place in the middle is the terminal's.
    c = A(-.545, y, z - .235)
    for k in range(3):
        a = math.radians(90 + k * 120)
        b.add(tube([c + A(0, .150, 0), c + A(.085 * math.cos(a), .004, .085 * math.sin(a))], .0052, 8, 'paint'), 'darkwood')
    b.add(drum(.080, .010, .003, 14), 'copper', move(*(c + A(-.008, .140, 0))) @ turn('z', 90))
    t = along(c + A(.040, .172, .150), c + A(-.060, .250, -.130))
    b.add(lathe([(0, 0), (0, .013), (.018, .015), (.020, .0115), (.090, .0115), (.092, .015), (.190, .015), (.192, .0195), (.300, .0195), (.303, .0225), (.322, .0225), (.322, .0185), (.310, .0180), (.310, 0)], 22), 'copper', t, wear=.1)


def keycap(w, d, h=.0062, e=.0021):
    P = [(sx * (w / 2 - k), sy * (d / 2 - k) + k * .3, y) for y, k in ((0, 0), (h, e)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return np.array(P), [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], None


TERMINAL = move(.150, .908, -5.170 + .045) @ turn('y', -7)            # LAPTOP in src/obs/rear-rooms-body.js lays the picture on its screen
LID_ = TERMINAL @ move(0, .0335, -.1235) @ turn('x', -17)


def terminal(b):
    """The watch's portable terminal, standing open: a thick case that has been carried about, real keys, a ball to steer with."""
    w, d = .384, .268
    m = TERMINAL
    b.add(box(w, .0210, d, .005, base=True), 'case', m @ move(0, .0140, 0), wear=.16, dirt=.03)
    b.add(box(w - .010, .0060, d - .010, .002, base=True), 'bezel', m @ move(0, .0275, 0), wear=.10)
    for sx in (-1, 1):
        for sz in (-1, 1):
            b.add(lathe([(-.0005, 0), (-.0005, .0100), (.0040, .0110), (.0045, 0)], 12, 'paint'), 'rubber', m @ move(sx * .160, 0, sz * .100) @ turn('z', 90))
            b.add(box(.030, .0265, .030, .007, base=True), 'rubber', m @ move(sx * (w / 2 - .012), .0142, sz * (d / 2 - .012)))
    top_ = m @ frame((0, .0304, 0), (1, 0, 0), (0, 1, 0))               # its y runs away from the reader
    b.add(plate(rect(.334, .112, .006), .0012, .0004, closed=True), 'black', top_ @ move(0, .032, -.0002))
    pitch = .01905
    for r, (count, first) in enumerate(((16, 1.), (15, 1.5), (15, 1.75), (14, 2.25))):
        x, y = -.1605, .0745 - r * pitch
        for k in range(count + 1):
            wide = first if k == 0 else 1.
            if x + pitch > .1655:
                break
            last = x + pitch * (wide + 1) > .1655
            wide = (.1645 - x) / pitch if last else wide
            finish = 'signal' if (r, k) == (0, 0) else 'grey' if k == 0 or last or r == 0 and 5 <= k <= 8 else 'cream'
            b.add(keycap(pitch * wide - .0024, pitch - .0026), finish, top_ @ move(x + pitch * wide / 2, y, .0008), wear=.03)
            x += pitch * wide
    for x, wide, finish in ((-.1395, 2.1, 'grey'), (-.0930, 2.4, 'grey'), (.0095, 7.9, 'cream'), (.1095, 2.2, 'grey'), (.1475, 1.6, 'grey')):
        b.add(keycap(pitch * wide - .0024, pitch - .0026), finish, top_ @ move(x, .0745 - 4 * pitch, .0008), wear=.03)
    # Ball and its two buttons in the hand rest, status lamps over the keys.
    b.add(lathe([(-.001, .0205), (.0018, .0205), (.0026, .0180), (.0010, .0150), (.0010, 0)], 24), 'steel', top_ @ move(0, -.074, 0) @ UP)
    b.add(lathe([(0, .0130), (.0050, .0125), (.0095, .0085), (.0115, .0040), (.0120, 0)], 20, 'paint'), 'signal', top_ @ move(0, -.074, .0004) @ UP)
    for s in (-1, 1):
        b.add(plate(rect(.044, .017, .004), .0036, .0012, closed=True), 'grey', top_ @ move(s * .050, -.074, -.0004), wear=.08)
    for k in range(4):
        b.add(box(.0095, .0036, .0016, .0005), 'rail' if k == 0 else 'leaf', top_ @ move(.108 + k * .0145, .1010, 0), glow=.55)
    b.add(plate(rect(.084, .0135, .002), .0014, .0005, closed=True), 'steel', top_ @ move(-.118, .1010, -.0002))
    # Sockets on its right side and the lead to the wall.
    for z in (-.055, -.020, .018):
        b.add(plate(rect(.026, .0095, .002), .0018, .0005, closed=True), 'black', m @ frame((w / 2, .0140, z), (0, 0, -1), (1, 0, 0)) @ move(0, 0, -.0006))
    b.add(box(.020, .013, .026, .003, base=True), 'bezel', m @ move(.110, .0145, -d / 2 - .012))
    b.add(rope([(m @ np.r_[p, 1])[:3] for p in ((.110, .0145, -d / 2 - .022), (.112, .0075, -d / 2 - .055), (.150, .0045, -.200), (.170, .0045, -.235))] + [(.290, .9130, -5.170 - .3480), (.292, .9000, -5.170 - .3690), (.292, .800, -5.170 - .3730)], .0032, 7), 'rubber')
    # The lid: two barrels to turn on, a deep frame round the glass, a latch, a handle on top.
    q = LID_
    for s in (-1, 1):
        b.add(drum(.070, .0095, .002, 14, start=-.035), 'bezel', m @ move(s * .120, .0330, -.1250), wear=.12)
    b.add(plate(rect(w, .262, .012, (0, .1400)), .0190, .005, closed=True), 'case', q @ move(0, 0, -.0130), wear=.16, dirt=.03)
    b.add(plate(rect(w - .016, .246, .010, (0, .1400)), .0060, .002, [rect(.3080, .2060, .006, (0, .1460))], closed=True), 'bezel', q @ move(0, 0, .0045), wear=.08)
    b.add(box(.3100, .2080, .0016, .0004), 'black', q @ move(0, .1460, .0052))
    for s in (-1, 1):
        for y in (.030, .252):
            b.add(nut(.0036, .0020), 'steel', q @ move(s * .1720, y, .0100))
    b.add(plate(rect(.060, .0095, .002), .0012, .0004, closed=True), 'steel', q @ move(0, .0300, .0100))
    b.add(tube([(-.070, .2690, -.004), (-.070, .2880, -.004), (.070, .2880, -.004), (.070, .2690, -.004)], .0058, 9, 'paint', radius=.010, steps=4, caps=False), 'rubber', q)


def stool(b):
    """Tucked under the desk."""
    m = move(.250, FLOOR, -5.120)
    b.add(lathe([(.470, 0), (.470, .155), (.476, .165), (.498, .168), (.512, .158), (.518, .120), (.514, 0)], 26, 'paint'), 'seatpad', m @ turn('z', 90), wear=.05)
    b.add(lathe([(.455, 0), (.455, .140), (.470, .140), (.470, 0)], 22, 'paint'), 'rackdark', m @ turn('z', 90))
    for k in range(4):
        a = math.radians(45 + k * 90)
        b.add(tube([(.110 * math.cos(a), .458, .110 * math.sin(a)), (.175 * math.cos(a), .004, .175 * math.sin(a))], .0120, 9, 'paint'), 'rackpaint', m, wear=.15)
    b.add(torus(.150, .0085, 30, 7, 'paint'), 'rackpaint', m @ move(0, .175, 0) @ turn('z', 90), wear=.45)


def bench(b):
    """Right wall: a long cabinet; the shortwave set and a tool case on it, the star chart over it."""
    w, h, d = 1.74, .770, .470
    m = frame((1.092, FLOOR, -3.87), (0, 0, 1), (-1, 0, 0))
    b.add(box(w - .06, .090, d - .06, .003, base=True), 'black', m @ move(0, .045, d / 2 - .02))
    for s in (-1, 1):
        panel(b, m @ side(s * w / 2, h / 2 + .04, d / 2, s), rect(d, h - .08), 0, -.018, 'cab', corner=0, edge=.004, cell=.22, wear=.05, rim=.3)
    b.add(plate(between(-w / 2, w / 2, .080, h, .006), .024, .004, [between(-w / 2 + .030 + k * (w - .03) / 3, -w / 2 + (k + 1) * (w - .03) / 3, .110, h - .035, .008) for k in range(3)], closed=True), 'cab', m @ move(0, 0, d - .024), wear=.14)
    b.add(box(w - .030, h - .12, .010, .002), 'black', m @ move(0, h / 2 + .04, d - .037))
    for k in range(3):
        x = -w / 2 + .015 + (k + .5) * (w - .03) / 3
        q = m @ move(x, .422, d - .004)
        joinery.leaf(b, q, (w - .03) / 3 - .036, .615, 'olive', hinge=-1 if k < 2 else 1, slots=((0, -.210, .24, .075, 5),), wear=.08)
        paddle(b, q @ move((.190 if k < 2 else -.190), .090, -.004))
        card(b, q @ move(0, .205, -.0055), .110, .046)
    b.add(box(w + .03, .028, d + .020, .005, base=True), 'counter', m @ move(0, h + .010, d / 2 + .004), wear=.12, dirt=.05)
    b.add(box(w, .026, .012, .003), 'chrome', m @ move(0, h + .036, .006))
    top_ = h + .024
    # Shortwave receiver: a grey case, a dial behind glass, the speaker, its key and headphones.
    q = m @ move(-.42, top_, .300)
    b.add(box(.52, .270, .270, .012), 'shell', q @ move(0, .134, -.270), wear=.14)
    f = q @ move(0, .134, .0)
    panel(b, f, rect(.485, .240), .006, -.008, 'case', corner=.012, edge=.003, cell=.10, wear=.06, rim=.4)
    b.add(plate(rect(.200, .085, .010), .010, .003, [rect(.180, .066, .006)], closed=True), 'bezel', f @ move(-.110, .055, .005))
    b.add(box(.182, .068, .002, .0005), 'cream', f @ move(-.110, .055, .006))
    for k in range(17):
        b.add(box(.0012, .020 if k % 4 == 0 else .011, .0008, .0002), 'black', f @ move(-.190 + k * .010, .062, .008))
    b.add(box(.0018, .050, .0010, .0003), 'signal', f @ move(-.082, .055, .0085))
    b.add(lathe([(0, .036), (.004, .036), (.006, .030), (.024, .028), (.027, .023), (.027, 0)], 26, 'fins'), 'bezel', f @ move(-.110, -.058, .006) @ UP)
    b.add(lathe([(-.001, .062), (.006, .062), (.009, .056), (.004, .052), (.004, 0)], 28), 'chrome', f @ move(.130, .030, .006) @ UP)
    for r, count in ((0, 1), (.016, 6), (.032, 12)):
        for k in range(count):
            a = k * math.tau / count
            b.add((np.array([(r * math.cos(a) + px, r * math.sin(a) + py, .0114) for px, py in circle(.0048, 7)]), [tuple(range(7))], None), 'black', f @ move(.130, .030, 0))
    for k in range(4):
        b.add(lathe([(0, .013), (.002, .013), (.003, .010), (.015, .009), (.017, 0)], 12, 'fins'), 'bezel', f @ move(-.010 + k * .056, -.080, .006) @ UP)
    b.add(tube([(.16, .262, -.24), (.16, .328, -.24), (-.16, .328, -.24), (-.16, .262, -.24)], .008, 8, radius=.02), 'bezel', q)
    band = [(.255 + .070 * math.cos(a), .012 + .010 * abs(math.sin(a)), .080 + .070 * math.sin(a)) for a in np.linspace(0, math.pi, 14)]
    b.add(rope(band, .0055, 7), 'bezel', q)
    for s in (-1, 1):
        b.add(lathe([(0, 0), (0, .034), (.010, .037), (.024, .033), (.028, 0)], 18, 'paint'), 'rubber', q @ move(.255 + s * .070, .002, .078) @ turn('z', 90), tint=1.5)
    # Tool case, thermos, two field books.
    dress.case(b, m @ move(.400, top_, .235), .500, .270, .340, 'khaki')
    q = m @ move(.075, top_, .180)
    b.add(lathe([(0, 0), (0, .043), (.004, .046), (.020, .046), (.022, .044), (.205, .044), (.212, .040), (.214, .046), (.222, .047), (.282, .045), (.288, .038), (.288, 0)], 26, 'paint'), 'teal', q @ turn('z', 90), wear=.10)
    dress.books(b, m @ move(.765, top_, .230) @ turn('y', 90), 7, 4)
    # The chart, pinned to the lining.
    w_ = wall(-1) @ move(-3.87, 1.640, .0005)
    b.add(plate(rect(1.180, .780, .006), .010, .003, [rect(1.140, .740, .004)], closed=True), 'darkwood', w_, wear=.06)
    b.add(box(1.145, .745, .0014, .0004), 'paper', w_ @ move(0, 0, .0006))


def bodies(work):
    b = Body('rearRoom1', FINE, 121)
    w, h, y = WINDOW
    room(b, 'ops', 'opsdark', window=rect(w + .20, h + .20, .17, (0, y)))
    window(b)
    f = Body('rearRoom1Fit', FINE, 122)
    instruments(f)
    desk(f)
    terminal(f)
    stool(f)
    bench(f)
    return [b, f], {}
