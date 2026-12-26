"""The rifles beside the pressure suits: three long berths one over the other, a rifle lying in each, drawers underneath.

`gunRack`: x from the middle of the cabinet (11.745 in the cabin), y up from the deck, z the cabin's own.
`gunSlot`: the inside of one berth, seen from its rifle: x towards the muzzle, y up, z to the room. The rifle is the one of
public/assets/obs/eva/gear.bin, turned a quarter so that its grip hangs down; tests/obs-suit-rack.test.js keeps the two apart.
"""
from suitrack import *
import suitrack

HALFW, FACE_, SKIN_ = .825, -.850, .070
ROWS, DEPTH = (2.005, 1.495, .985), -1.080               # the rifles' axes, and how far back they lie
SLOT, DROP = (1.400, .450, .075), -.0055                 # opening; its middle lies a little under the axis
BACKZ = -.155
PLACE = 11.745 - 9.05                                    # from the suit rack's middle to this one's


def slot():
    b = Body('gunSlot', FINE, 181)
    lip = FACE_ - DEPTH - SKIN_
    c = move(0, DROP, 0)
    ring(b, c, SLOT, .0005, .020, BACKZ - .010, lip + .004, 'leafdark', .002, dirt=.05)
    b.add(plate(octagon(*grown(SLOT, .018)), .0115, .002, closed=True), 'sage', c @ move(0, 0, BACKZ - .0115), wear=.05, dirt=.04)
    # Pressed ribs in the back, so that the sheet does not drum.
    for y in (-.155, -.078, .0, .078, .155):
        b.add(loft([[(x, DROP + y - w, BACKZ - .001), (x, DROP + y - w * .5, BACKZ + h), (x, DROP + y + w * .5, BACKZ + h), (x, DROP + y + w, BACKZ - .001)] for x, w, h in ((-.60, .006, .000), (-.58, .013, .007), (.58, .013, .007), (.60, .006, .000))]), 'sage', wear=.06)
    butt(b)
    rest(b, .200, -.1185)
    fork(b)
    strap_(b)
    return b


def butt(b):
    """A rubber-lined shoe the butt is pushed into."""
    b.add(box(.110, .250, .016, .004), 'olivedark', move(-.610, -.014, BACKZ - .001), wear=.10)
    for y in (-.122, .094):
        b.add(nut(.0085, .007), 'steel', move(-.575, y, BACKZ + .014))
    b.add(plate(between(-.106, .080, -.118, .056, .010), .016, .003, closed=True), 'olivedark', frame((-.6450, 0, 0), (0, 1, 0), (1, 0, 0)) @ turn('z', 0) @ move(-.003, .0, 0) @ np.diag([1., 1., 1., 1.]), wear=.10)
    b.add(box(.012, .172, .092, .003), 'rubber', move(-.6245, -.0135, -.040))
    b.add(box(.022, .176, .110, .003), 'olivedark', move(-.638, -.0135, BACKZ + .010))
    for y, s in ((-.1125, -1), (.0835, 1)):
        b.add(box(.082, .011, .205, .003), 'olivedark', move(-.604, y, BACKZ + .010), wear=.10)
    b.add(box(.034, .200, .010, .003), 'rail', move(-.628, -.0145, .0510), wear=.18)


def rest(b, x, y):
    """A padded bracket under the barrel, turned up in front."""
    b.add(box(.110, .074, .014, .003), 'olivedark', move(x, y - .046, BACKZ - .001), wear=.08)
    for s in (-1, 1):
        b.add(nut(.0075, .006), 'steel', move(x + s * .040, y - .066, BACKZ + .012))
    prof = [(BACKZ + .004, y - .010), (.090, y - .010), (.090, y + .030), (.098, y + .030), (.098, y - .018), (.030, y - .018), (BACKZ + .004, y - .066)]
    b.add(plate(flip([(-z, v) for z, v in prof]), .070, .002, closed=True), 'olivedark', frame((x - .035, 0, 0), (0, 0, -1), (1, 0, 0)), wear=.12)
    b.add(box(.082, .010, .170, .003, base=True), 'rubber', move(x, y - .0058, -.001))


def fork(b):
    """Jaws round the neck behind the muzzle, and the latch that shuts across them."""
    x, h = .469, .0120
    jaw = [(-.092, -.080), (.092, -.080), (.092, .052), (.082, .062), (.0650, .062), (.0650, -.034), (.042, -.0550), (-.042, -.0550), (-.0650, -.034), (-.0650, .062), (-.082, .062), (-.092, .052)]
    q = frame((x - h, 0, 0), (0, 1, 0), (1, 0, 0))          # its x is up, its y towards the room
    b.add(plate(flip(jaw), 2 * h, .003, closed=True), 'olivedark', q, wear=.08)
    b.add(box(.030, .110, .080, .005), 'olivedark', move(x, 0, BACKZ + .008))
    b.add(box(.090, .200, .014, .004), 'olivedark', move(x, 0, BACKZ - .001), wear=.10)
    for y in (-.080, .080):
        for s in (-1, 1):
            b.add(nut(.0075, .006), 'steel', move(x + s * .030, y, BACKZ + .012))
    b.add(box(.030, .206, .012, .004), 'rail', move(x, 0, .0630), wear=.16)
    b.add(drum(.044, .0085, .002, 12, start=-.022), 'steel', move(x, .086, .0660), wear=.05)
    b.add(box(.040, .032, .020, .004), 'steel', move(x, -.084, .0625), wear=.08)
    b.add(lathe([(0, 0), (0, .009), (.012, .009), (.014, .0125), (.024, .0125), (.027, .010), (.027, 0)], 14, 'paint'), 'signal', move(x, -.084, .081) @ UP, wear=.08)


def strap_(b):
    """Webbing over the stock with a buckle one opens with a glove on."""
    x = -.420
    line = [(.150, BACKZ + .010), (.108, .020), (.092, .0510), (.060, .0560), (0, .0570), (-.070, .0560), (-.108, .0500), (-.124, .020), (-.160, BACKZ + .010)]
    p = fillet([(y, z) for y, z in line] + [(-.1601, BACKZ + .0099)], .012, 2)[:-1]
    rings = []
    for i, q in enumerate(p):
        d = unit2(np.array(p[min(i + 1, len(p) - 1)]) - np.array(p[max(i - 1, 0)]))
        n = np.array([-d[1], d[0]])
        n = n if n @ (np.array(q) - np.array([0, -.10])) > 0 else -n
        rings.append([(x + e, q[0] + n[0] * o, q[1] + n[1] * o) for e, o in ((-.019, 0), (.019, 0), (.019, .0028), (-.019, .0028))])
    b.add(loft(rings), 'webbing')
    for y in (.150, -.160):
        b.add(box(.060, .034, .016, .004), 'steel', move(x, y, BACKZ - .001), wear=.05)
    b.add(box(.052, .056, .012, .004), 'steel', move(x, .010, .0575), wear=.08)
    b.add(box(.028, .028, .006, .002), 'signal', move(x, .010, .0690), wear=.10)


# ------------------------------------------------------------------ the cabinet
def cabinet():
    b = Body('gunRack', FINE, 182)
    w, at = 2 * HALFW, move(0, 0, FACE_)
    holes = [octagon(*grown(SLOT, .004), (0, y + DROP)) for y in ROWS]
    b.add(plate(rect(w, TOP - .100, .004, (0, (TOP + .100) / 2)), SKIN_, .005, holes, closed=True), 'cab', at @ move(0, 0, -SKIN_), wear=.04, dirt=.05)
    for k, y in enumerate(ROWS):
        c = at @ move(0, y + DROP, 0)
        ring(b, c, SLOT, 0, .024, -SKIN_ - .004, .020, 'casting', .008, wear=.03, dirt=.05)
        ring(b, c, SLOT, -.006, .005, -.030, -.006, 'rubber', .004)
        for x in (-.52, -.26, 0, .26, .52):
            b.add(nut(.0070, .0055), 'steel', at @ move(x, y + DROP + SLOT[1] / 2 + .0125, .0195) @ turn('z', x * 900 + k * 17))
        # Beside each: seat of the lamp (src/obs/eva-equipment.js puts it in), and the release for that latch.
        q = at @ move(.7755, y + DROP, 0)
        b.add(plate(rect(.078, .250, .012), .018, .004, closed=True), 'bezel', q @ move(0, 0, -.001), wear=.06)
        screws(b, q @ move(0, 0, .017), corners(.078, .25, .011), .0042)
        b.add(lathe([(0, .0085), (0, .015), (.007, .015), (.010, .012), (.010, .0085)], 14), 'steel', q @ move(0, .072, .016) @ UP)
        b.add(plate(rect(.050, .076, .008), .006, .002, closed=True), 'olive', q @ move(0, -.048, .0165), wear=.08)
        b.add(tube([(-.016, -.070, .020), (-.016, -.070, .042), (.016, -.070, .042), (.016, -.070, .020)], .0050, 8, 'paint', radius=.010, steps=3, caps=False), 'rail', q, wear=.18)
        b.add(drum(.046, .0060, .0015, 10, start=-.023), 'steel', q @ move(0, -.030, .0255))
    # Drawers: spare cells and what keeps the rifles clean. A lipped pull, a lock each.
    for x in (-.402, .402):
        q = at @ move(x, .418, 0)
        b.add(plate(rect(.770, .520, .020), .006, .002, closed=True), 'bezel', q @ move(0, 0, -.001))
        for y in (-.129, .129):
            panel(b, q, between(-.375, .375, y - .121, y + .121), .024, .003, 'olive', corner=.016, edge=.006, cell=.24, wear=.09, rim=.40)
            b.add(plate(rect(.270, .058, .012), .006, .002, [rect(.246, .034, .008)], closed=True), 'steel', q @ move(0, y - .030, .0225), wear=.06)
            b.add(box(.244, .032, .0020, .0005), 'black', q @ move(0, y - .030, .0230))
            b.add(tube([(-.112, 0, .0), (-.112, 0, .030), (.112, 0, .030), (.112, 0, .0)], .0060, 8, 'paint', radius=.014, steps=3, caps=False), 'rail', q @ move(0, y - .030, .0225), wear=.18)
            b.add(lathe([(0, 0), (0, .0135), (.004, .0135), (.006, .011), (.006, 0)], 14), 'steel', q @ move(.320, y - .030, .0235) @ UP)
            b.add(box(.0145, .0030, .0014, .0004), 'black', q @ move(.320, y - .030, .0292) @ turn('z', 30 if x * y > 0 else 0))
            for sx in (-1, 1):
                for sy in (-1, 1):
                    b.add(nut(.0060, .0045), 'steel', q @ move(sx * .355, y + sy * .101, .0235))
    # Foot, body, right flank.
    b.add(box(w - .030, .104, .020, .003, base=True), 'opsdark', move(0, .052, FACE_ - .050), wear=.16, dirt=.14)
    deep = FACE_ - SKIN_ - WALLZ - .002
    for s in (-1, 1):
        b.add(box(.030, TOP - .008, deep, .003, base=True), 'cab', move(s * (HALFW - .0155), TOP / 2 - .002, WALLZ + .001 + deep / 2), wear=.05, dirt=.04)
    b.add(box(w - .008, .012, deep, .003, base=True), 'girder', move(0, TOP - .008, WALLZ + .001 + deep / 2))
    flank = frame((HALFW - .001, 0, -1.250), (0, 0, -1), (1, 0, 0))
    panel(b, flank, between(-.300, .300, 1.200, 2.240), .008, -.004, 'cab', corner=.024, edge=.005, cell=.26, wear=.05, rim=.34)
    panel(b, flank, between(-.300, .300, .130, 1.180), .008, -.004, 'cab', corner=.024, edge=.005, cell=.26, wear=.06, rim=.34)
    for y0, y1 in ((1.200, 2.240), (.130, 1.180)):
        for x, y in corners(.60, y1 - y0, .030):
            b.add(nut(.0080, .006), 'steel', flank @ move(x, (y0 + y1) / 2 + y, .0070) @ turn('z', x * 700 + y * 500))
    shell.louvre(b, flank @ move(0, 2.020, .007), .36, .20, 6)
    # Hood, in one line with the suits'.
    d = FRONT - FACE_
    run = frame((-HALFW, 0, 0), (0, 0, -1), (1, 0, 0))
    b.add(plate(flip([(.345 + d, TOP - .001), (.2895 + d, 2.479), (.300 + d, 2.491), (1.030, 2.491), (1.030, 2.352), (.960, 2.352), (.935, TOP - .001)]), w, .004, closed=True), 'cab', run, wear=.05)
    face_ = move(0, 0, -d) @ SLOPE
    panel(b, face_, between(-.785, .785, -.066, .066), .006, -.010, 'olive', corner=.020, edge=.005, cell=.22, wear=.10, rim=.40)
    for x in (-.760, .760):
        for y in (-.046, .046):
            b.add(nut(.0075, .006), 'steel', face_ @ move(x, y, .0055) @ turn('z', x * 700 + y * 900))
    return b


def stowed():
    """A rifle as it lies in there, to shade its berth by."""
    b = Body('rifleStowed', FINE, 9)
    for points, faces in suitrack.gear('rifle', 'glow'):
        b.add((points, faces, None), 'dark', turn('z', -90))
    return b


def bodies():
    return [cabinet(), slot()]
