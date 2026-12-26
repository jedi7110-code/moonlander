"""The crew's carrying cases: moulded shells that close on a gasket, double latches, a handle that folds down.

Origin as in src/obs/cabin-dressing.js: middle of the foot, x along the case, its lid towards +z.
"""
from soft import *

BACK, SPLIT, LID = -.151, .072, .166                     # back wall, where body and lid meet, face of the lid
# name: width, height, finish, how far behind the origin the wall is it hangs on (None: it stands on feet)
CASES = dict(caseLounge=(.83, .43, 'polymer', None), caseBath=(.66, .46, 'polymeryellow', -.180), caseCargo=(.60, .30, 'polymerdark', -.280), caseGym=(.94, .48, 'polymer', None))


def shell(b, w, h, finish):
    r, top = .040, h + .012                              # (the top of the body lies 6 mm over h: a spray can stands there)
    mid = move(0, h / 2, 0)
    s = lambda z, by, c=r: (z, w + 2 * by, top + 2 * by, c + by)
    stack(b, mid, [s(BACK, -.016), s(BACK + .005, -.007), s(BACK + .016, -.001), s(-.02, 0), s(SPLIT - .026, .001), s(SPLIT - .022, .010), s(SPLIT - .006, .011), s(SPLIT - .003, .008)], finish, 5, wear=.10, dirt=.04)
    stack(b, mid, [s(SPLIT - .010, .0035), s(SPLIT + .010, .0035)], 'black', 5)
    stack(b, mid, [s(SPLIT + .003, .008), s(SPLIT + .006, .011), s(SPLIT + .020, .010), s(SPLIT + .024, .002), s(LID - .018, -.001), s(LID - .006, -.007), s(LID, -.018)], finish, 5, wear=.12, dirt=.04)
    face = mid @ move(0, 0, LID)
    # The lid: a frame standing round a field, stacking ribs beside it.
    inner = (w - .185, h - .150)
    panel(b, face, rounded(w - .040, top - .040, .024, 4), .0010, -.004, finish, corner=0, edge=.001, cell=.12, rim=0)
    b.add(plate(rounded(inner[0] + .040, inner[1] + .040, .030, 4), .0075, .003, [rounded(*inner, .020, 4)], closed=True), finish, face @ move(0, -.022, -.001), tint=1.06)
    for sx in (-1, 1):
        for k in (0, 1):                                 # double ribs run on over lid, top and foot
            x = sx * (w / 2 - .030 - .026 * k)
            stack(b, face @ move(x, 0, -.004), [(0, .017, h - .070, .007), (.010, .016, h - .074, .007), (.0135, .010, h - .082, .004)], finish, 2, tint=1.08)
        x = sx * (w / 2 - .043)
        for y, s_ in ((top / 2, 1), (-top / 2, -1)):
            q = mid @ frame((x, y, -.046), (1, 0, 0), (0, s_, 0))
            for dx in (-.013, .013):
                stack(b, q @ move(dx, 0, -.004), [(0, .017, .170, .007), (.0085, .015, .166, .006), (.0105, .009, .158, .004)], finish, 2, tint=1.08)
        # Ends: a sunk hand hold between two bumpers.
        q = mid @ frame((sx * w / 2, 0, -.040), (0, 0, -sx), (sx, 0, 0))
        b.add(plate(rounded(.130, h * .46, .022, 4), .009, .003, [rounded(.094, h * .46 - .036, .014, 4)], closed=True), finish, q @ move(0, 0, -.001), wear=.26)
        b.add(box(.096, h * .46 - .034, .002, .0005), 'polymerdark' if finish != 'polymerdark' else 'latch', q @ move(0, 0, .0002))
        for sy in (-1, 1):                               # corners take the knocks
            stack(b, mid @ frame((sx * (w / 2 - .034), sy * (h / 2 - .034), LID - .010), (1, 0, 0), (0, 0, 1)), [(0, .062, .062, .024), (.012, .058, .058, .022), (.0155, .046, .046, .016)], finish, 4, tint=1.10)
    return face


def latch(b, h, x):
    """Two-stage latch over the seam: a hinged lever, its hook, the pin; a padlock eye with a steel lining beside it."""
    m = frame((x, h + .006, SPLIT), (1, 0, 0), (0, 1, 0))   # its y runs back over the body, z up
    for s in (-1, 1):
        b.add(box(.012, .092, .020, .004), 'latch', m @ move(s * .040, .004, -.001), wear=.2)
    b.add(drum(.092, .0055, .001, 9, start=-.046), 'grommet', m @ move(0, -.030, .011))
    stack(b, m @ move(0, .006, .006), [(0, .064, .096, .010), (.010, .064, .096, .010), (.0145, .056, .088, .008)], 'latch', 3, wear=.28)
    b.add(plate(rounded(.044, .040, .008, 3), .003, .001, closed=True), 'latch', m @ move(0, .022, .0198), wear=.3)
    for k in range(4):
        b.add(box(.040, .0035, .0022, .0008), 'latch', m @ move(0, .010 + k * .008, .0224), wear=.4)
    # The lever comes down over the front of the lid, where a thumb gets under it.
    f = move(x, h - .030, LID)
    stack(b, f, [(-.010, .064, .092, .012), (.012, .064, .092, .012), (.018, .055, .083, .009)], 'latch', 3, wear=.28)
    b.add(box(.046, .014, .006, .002), 'black', f @ move(0, -.032, .0145))
    for k in range(3):
        b.add(box(.044, .0040, .0025, .0009), 'latch', f @ move(0, .016 - k * .011, .0175), wear=.4)


def handle(b, w, h):
    """Bosses on the body, a bow with a soft grip, folded up as if just put down."""
    half, up = w * .19, h + .006
    for s in (-1, 1):
        x = s * half
        stack(b, frame((x, up, -.040), (1, 0, 0), (0, 1, 0)), [(-.003, .058, .066, .012), (.010, .054, .060, .011), (.014, .046, .052, .008)], 'latch', 3, wear=.2)
        for dx in (-.016, .016):
            b.add(plate([(-.016, 0), (.016, 0), (.013, .026), (.006, .034), (-.006, .034), (-.013, .026)], .008, .002, closed=True), 'latch', move(x + dx - .004, up + .010, -.040) @ frame((0, 0, 0), (0, 0, -1), (1, 0, 0)), wear=.2)
        b.add(drum(.050, .0055, .001, 9, start=-.025), 'grommet', move(x, up + .032, -.040))
    path = [(-half, up + .022, -.040), (-half, up + .078, -.040), (half, up + .078, -.040), (half, up + .022, -.040)]
    b.add(tube(path, .0100, 10, 'paint', radius=.026, steps=5), 'latch', wear=.15)
    span_ = half - .034
    rows = []
    for t in np.linspace(-1, 1, 15):
        fat = 1 + .10 * math.cos(t * math.pi) - .22 * abs(t) ** 12
        rows.append([(t * span_, up + .078 + .0165 * fat * math.sin(a) * (1 + .10 * math.sin(a)), -.040 + .0190 * fat * math.cos(a)) for a in np.linspace(0, math.tau, 14, endpoint=False)])
    b.add(loft(rows), 'latch', wear=.10)
    for k in range(9):                                   # moulded rings under the fingers
        x = (k - 4) * span_ * .19
        b.add(torus(.0188, .0016, 16, 5, 'paint'), 'latch', move(x, up + .078, -.040), wear=.35)


def case(name):
    w, h, finish, wall = CASES[name]
    b = Body(name, FINE, 80 + list(CASES).index(name))
    face = shell(b, w, h, finish)
    for s in (-1, 1):
        latch(b, h, s * w * .30)
    handle(b, w, h)
    # Padlock eyes at the ends of the seam, the valve that lets the air back in, the hinge along the foot.
    for s in (-1, 1):
        q = move(s * (w * .30 + .070), h + .020, SPLIT)
        b.add(plate(rounded(.036, .030, .008, 3), .016, .003, [circle(.0062, 10)], closed=True), finish, q @ move(0, 0, -.008), wear=.25)
        b.add(lathe([(-.0092, .0062), (-.0092, .0095), (.0092, .0095), (.0092, .0062)], 12), 'grommet', q @ UP)
    v = face @ move(w * .38 - .055, -h * .5 + .100, 0)
    b.add(lathe([(-.004, .021), (.004, .021), (.007, .017), (.010, .017), (.012, .013), (.012, 0)], 18, 'paint'), 'latch', v @ UP, wear=.15)
    b.add(box(.020, .0045, .003, .001), 'grommet', v @ move(0, 0, .0115) @ turn('z', 32))
    for k in range(5):
        x = (k - 2) * w * .185
        b.add(drum(w * .120, .0105, .003, 10, start=x - w * .060), finish, move(0, -.0085, SPLIT), wear=.2)
    b.add(drum(w * .90, .0040, .001, 8, start=-w * .45), 'grommet', move(0, -.0085, SPLIT))
    if wall is None:
        for x in (-w * .32, w * .32):
            for z in (-.105, .025):
                b.add(lathe([(-.040, 0), (-.040, .017), (-.036, .020), (-.004, .024), (.0, .024), (.0, 0)], 14, 'paint'), 'rubber', move(x, 0, z) @ turn('z', 90), tint=1.5)
        return b
    # A bracket on the wall: two uprights, a folded shelf with a lip, two hooks over the top edge.
    for x in (-w * .32, w * .32):
        b.add(box(.052, h + .070, .010, .003), 'girder', move(x, h / 2 - .008, wall), wear=.16)
        b.add(plate([(-.030, -.030), (-.030, -.046), (-wall - .004, -.135), (-wall - .004, -.030)], .008, .002, closed=True), 'girder', frame((x - .004, 0, 0), (0, 0, -1), (1, 0, 0)), wear=.16)
        for y in (h + .012, -.100):
            b.add(nut(.010, .008), 'steel', move(x, y, wall + .010))
        b.add(plate([(0, -.010), (.026, -.010), (.026, .010), (0, .010)], .020, .002, closed=True), 'rubber', move(x - .013, h * .35, BACK - .016), tint=1.5)
        b.add(box(.036, .036, BACK - wall - .012, .004), 'girder', move(x, h * .35, wall + .004))
    b.add(box(w * .80, .008, .046 - wall, .002, base=True), 'girder', move(0, -.026, (wall + .046) / 2), wear=.30)
    b.add(box(w * .80, .030, .006, .002, base=True), 'girder', move(0, -.014, .046), wear=.35)
    b.add(box(w * .76, .010, .036 - BACK, .003, base=True), 'rubber', move(0, -.017, (BACK + .036) / 2), tint=1.4)
    return b


def bodies():
    return [case(name) for name in CASES]
