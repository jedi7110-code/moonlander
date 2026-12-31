"""Milo's berth built into the wall of LEVEL 2: a lined recess behind a rounded opening, the bed in it, drawers below.

Metres: x from the middle of the berth, y up from the deck, z the cabin's own (the viewer at +z, the wall's face at -1.606).
Head end at -x, as in the capsule before it. The bedding comes from bedding.py, the photographs from src/obs/wall-prints.js.
The blanket moves: it is a file of its own (blanket.py).
"""
import os
import sys
OWN = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(OWN, '../../fittings/build'))
from soft import *
from joinery import between, card, catch, recess as cubby, screws, side, under
shop.kit.FINISH.update(
    lining=(0xaea893, 0, .56, .06, .03), surround=(0x9f9983, 0, .48, .18, .05), lip=(0x272a26, 0, .72, 0, .06),
    hide=(0x6b5039, 0, .56, 0, .04), hidedeep=(0x5b4431, 0, .60, 0, .04), hideseam=(0x37291f, 0, .66, 0, .02), oak=(0x73583f, 0, .55, .04, .04), oakdeep=(0x594532, 0, .62, 0, .05),
    drape=(0x685a48, 0, .97, 0, .03), drapeband=(0x4b4034, 0, .97, 0, .03), sheet=(0xc2bcab, 0, .95, 0, .02), pillowslip=(0xcbc6b6, 0, .95, 0, .02),
    wool=(0x54563f, 0, .97, 0, .04), woolback=(0x6b6b54, 0, .97, 0, .04), woolstripe=(0x9c8d60, 0, .97, 0, .03), mattress=(0xa9a490, 0, .95, 0, .03),
    bookred=(0x7a3529, 0, .72, .03, .03), bookblue=(0x2f4658, 0, .72, .03, .03), bookochre=(0x9c7a38, 0, .72, .03, .03), bookgreen=(0x41523f, 0, .72, .03, .03), pages=(0xcfc8b2, 0, .95, 0, .03),
    clockcase=(0x34393a, 0, .40, .05, .03), gilt=(0xa88b4e, 1, .34, 0, .08), glassdark=(0x141a1a, 0, .14, 0, 0), enamelware=(0xb9bcb2, 0, .26, .05, .02), shellpink=(0xc9a58c, 0, .40, 0, .03), strip=(0xffffff, 0, .5, 0, 0))
shop.kit.NAMES[:] = list(shop.kit.FINISH)
REACH = .55
WALL, REAR = -1.606, -2.680
OPEN = dict(w=2.100, y0=.5635, y1=1.680, r=.160)         # the opening; his head passes 8 cm under it when he sits
RIM = dict(w=2.264, y0=.551, y1=1.742, r=.215)           # the outer edge of the frame round it
IN = dict(x=1.160, y0=.360, y1=1.760)                    # the recess behind it
PAD = 1.022                                              # top of the padding
CUBBY = (.150, .800, 1.130, 1.440)                       # the shelf let into the rear wall


def outline(d, k=0., n=9):
    return rounded(d['w'] + 2 * k, d['y1'] - d['y0'] + 2 * k, d['r'] + k, n, (0, (d['y0'] + d['y1']) / 2))


def channels(b, m, w, h, n, deep, finish, rows=7, turns=8):
    """Padding sewn in upright channels: every channel a soft half round, all drawn in at the top and at the foot."""
    P, F, U = [], [], []
    lo, hi = BANDS['paint']
    us = [(i + k / turns) / n for i in range(n) for k in range(turns)] + [1.]
    vs = [0., .012, .05, .16, .5, .84, .95, .988, 1.][:rows + 2]
    for v in vs:
        end = min(v, 1 - v) * h
        full = min(1., math.sqrt(max(0., 1 - (1 - min(1, end / .036)) ** 2)))
        for u in us:
            k = (u * n) % 1 if u < 1 else 0.
            bulge = math.sqrt(max(0., 1 - (2 * k - 1) ** 2)) ** .82
            swell = 1 + .05 * math.sin(int(u * n) * 2.3 + v * 4)
            P.append(((u - .5) * w, (v - .5) * h, .004 + deep * (.12 + .88 * bulge) * full * swell))
    c = len(us)
    for i in range(len(vs) - 1):
        for j in range(c - 1):
            F.append((i * c + j, i * c + j + 1, (i + 1) * c + j + 1, (i + 1) * c + j))
            U.append(np.array([(30 + us[jj] * w * 384, lo + 8 + vs[ii] * h * 384 % (hi - lo - 16)) for ii, jj in ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))]))
    b.add((np.array(P), F, U), finish, m, wear=.05)
    b.add(box(w, h, .010, .002, base=True), 'hideseam', m)


def kept(name):
    return np.load(os.path.join(OWN, f'bedding-{name}.npz'))


def woven(b, points, nu, nv, finish, back=None, thick=.006, skip=lambda c: False, tint=1., stripes=()):
    """A cloth from bedding.py: only the sides one can see, so that a blanket is not drawn twice over."""
    p = np.asarray(points, float).reshape(nu + 1, nv + 1, 3)
    n = np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0))
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    if n[..., 1].mean() < 0:
        n = -n
    lo, hi = BANDS['paint'][0] + 6, BANDS['paint'][1] - 6
    size, at = (nu + 1) * (nv + 1), lambda i, j: i * (nv + 1) + j
    uv = lambda i, j: (i / nu * 600 + 40, lo + j / nv * (hi - lo))
    for s, colour, band in ((1, finish, False), (-1, back or finish, False), *([(1, 'woolstripe', True)] if stripes else [])):
        F, U = [], []
        for i in range(nu):
            if any(k == i for k in stripes) != band and s > 0:
                continue
            for j in range(nv):
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
                up = np.mean([n[k][1] for k in q]) * s
                c = np.mean([p[k] for k in q], 0)
                if up < -.80 or skip(c):
                    continue
                f = [at(*k) for k in q]
                a = np.cross(p[q[1]] - p[q[0]], p[q[3]] - p[q[0]])
                if a @ n[i, j] * s < 0:
                    f, q = f[::-1], q[::-1]
                F.append(tuple(f))
                U.append(np.array([uv(*k) for k in q]))
        if F:
            used = sorted({k for f in F for k in f})
            new = {k: i for i, k in enumerate(used)}
            b.add(((p + n * s * thick / 2).reshape(size, 3)[used], [tuple(new[k] for k in f) for f in F], U), colour, tint=tint)


def folded(b, g, finish, thick=.0036):
    """A cloth in tight folds, both its sides drawn. Where it doubles back on itself its points no longer say which side of
    a face they are on: every corner takes the side that face looks to, or the inside would show through in dark flecks."""
    nu, nv, size = g.shape[0] - 1, g.shape[1] - 1, g.shape[0] * g.shape[1]
    n = np.cross(np.gradient(g, axis=0), np.gradient(g, axis=1))
    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-9)
    P = np.concatenate([(g + n * thick / 2).reshape(-1, 3), (g - n * thick / 2).reshape(-1, 3)])
    lo, hi = BANDS['paint'][0] + 6, BANDS['paint'][1] - 6
    at, uv = lambda i, j: i * (nv + 1) + j, lambda i, j: (i / nu * 500 + 40, lo + j / nv * (hi - lo))
    F, U = [], []
    for i in range(nu):
        for j in range(nv):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            a = np.cross(g[q[1]] - g[q[0]], g[q[3]] - g[q[0]]) + np.cross(g[q[3]] - g[q[2]], g[q[1]] - g[q[2]])
            out = [n[k] @ a >= 0 for k in q]
            F.append(tuple(at(*k) + (0 if o else size) for k, o in zip(q, out)))
            U.append(np.array([uv(*k) for k in q]))
            F.append(tuple(at(*k) + (size if o else 0) for k, o in zip(q, out))[::-1])
            U.append(np.array([uv(*k) for k in q])[::-1])
    rim = [(i, 0) for i in range(nu)] + [(nu, j) for j in range(nv)] + [(i, nv) for i in range(nu, 0, -1)] + [(0, j) for j in range(nv, 0, -1)]
    for a, c in zip(rim, rim[1:] + rim[:1]):
        F.append((at(*a) + size, at(*c) + size, at(*c), at(*a)))
        U.append(np.array([uv(*a), uv(*c), uv(*c), uv(*a)]))
    b.add((P, F, U), finish)


def edge(b, line, r, finish):
    """A hem: a thin roll along the edge of a cloth."""
    b.add(rope(line, r, 5), finish)


def lining(b):
    d, zm = WALL - REAR, (WALL + REAR) / 2
    x, y0, y1, r = IN['x'], IN['y0'], IN['y1'], .085
    # Ceiling and ends in one bent sheet, coved where they meet.
    arc = [(x - r + r * math.sin(a), y1 - r + r * math.cos(a)) for a in np.linspace(math.pi / 2, 0, 7)]
    sec = [(x, y0), (x, .75), (x, 1.05), (x, 1.38), *arc, *[(q, y1) for q in np.linspace(x - r, -x + r, 9)[1:-1]], *[(-px, py) for px, py in arc[::-1]], (-x, 1.38), (-x, 1.05), (-x, .75), (-x, y0)]
    zs = np.linspace(WALL - .012, REAR, 8)
    P = np.array([(px, py, z) for z in zs for px, py in sec])
    n, F = len(sec), []
    for i in range(len(zs) - 1):
        F += [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for j in range(n - 1)]
    c = A(0, 1.0, zm)
    F = [f if np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]) @ (c - P[f[0]]) > 0 else f[::-1] for f in F]
    b.add((P, F, None), 'lining', dirt=.01)
    # Rear wall: a dark sheet behind three pressed plates, the shelf let into the one at the foot.
    m = move(0, 0, REAR)
    q = CUBBY
    for px0, px1, py0, py1 in ((-x - .01, q[0] - .01, y0, y1), (q[1] + .01, x + .01, y0, y1), (q[0] - .01, q[1] + .01, y0, q[2] - .01), (q[0] - .01, q[1] + .01, q[3] + .01, y1)):
        b.add(box(px1 - px0, py1 - py0, .010, .001, base=True), 'black', move((px0 + px1) / 2, (py0 + py1) / 2, REAR - .024))
    hole = between(*q, .020)
    for x0, x1, holes in ((-x, -.395, []), (-.395, .060, []), (.060, x, [hole])):
        panel(b, m, between(x0 + .003, x1 - .003, PAD - .06, y1 + .004), 0, -.020, 'lining', holes, corner=.012, edge=.004, cell=.17, rim=.20, dirt=.01)
        screws(b, m, [(px, py) for px in (x0 + .026, x1 - .026) for py in (PAD + .062, y1 - .055)], .0052)
    panel(b, m, between(-x, x, y0, PAD - .05), -.004, -.02, 'lining', corner=0, edge=.001, cell=.30, rim=0)
    # The shelf: oak all round, a lip that keeps things on it.
    f = move((q[0] + q[1]) / 2, (q[2] + q[3]) / 2, REAR)
    w, h, deep = q[1] - q[0], q[3] - q[2], .175
    cubby(b, f, w - .004, h - .004, deep, 'oak', 'oakdeep', cut=.016)
    ring = [rounded(w + 2 * k, h + 2 * k, .020 + k, 4) for k in (0., .024)]
    b.add(plate(ring[1], .013, .004, [ring[0]], closed=True), 'oak', f, wear=.06)
    b.add(tube([(-w / 2 - .004, -h / 2 + .040, .009), (-w / 2 + .012, -h / 2 + .040, .020), (w / 2 - .012, -h / 2 + .040, .020), (w / 2 + .004, -h / 2 + .040, .009)], .0045, 8, radius=.010), 'bright', f)
    # Padding along the wall and at the head, under a ledge of oak.
    tall = PAD - .585
    channels(b, move(0, .585 + tall / 2, REAR), 2 * x - .010, tall, 19, .040, 'hide')
    channels(b, side(-x, .585 + tall / 2, (WALL - .075 + REAR) / 2 + .015, 1), WALL - .075 - REAR - .035, tall, 8, .036, 'hidedeep')
    b.add(plate(between(-x + .002, x - .002, PAD, PAD + .020, .004), .054, .005, closed=True), 'oak', m, wear=.08)
    b.add(plate(between(-.480, .480, PAD, PAD + .020, .004), .034, .005, closed=True), 'oak', side(-x, 0, zm - .010, 1), wear=.08)


def surround(b):
    """The frame of the opening: a deep moulded ring with a rubber lip, and the padded sill he sits on."""
    hole, out = outline(OPEN), outline(RIM)
    f = move(0, 0, WALL)
    rows = [(.074, -.058), (.030, -.060), (.012, -.044), (.004, .010), (.000, .024), (.010, .035), (.030, .040), (.055, .038), (.076, .029), (.0825, .012), (.0835, -.010)]
    ring = []
    for i, (k, z) in enumerate(rows):
        if i <= 4:
            line = outline(OPEN, -k) if z > 0 else outline(OPEN, k)
        else:
            t = min(1., k / .0825)
            line = [tuple(np.array(p) * (1 - t) + np.array(q) * t) for p, q in zip(hole, out)]
        ring.append([(px, py, z) for px, py in line])
    P, F, U = loft(ring, closed=False)
    q, face = np.array(P), F[len(hole) * 6 + 2]
    if np.cross(q[face[1]] - q[face[0]], q[face[2]] - q[face[0]])[2] < 0:
        F, U = [g[::-1] for g in F], [u[::-1] for u in U]
    b.add((P, F, U), 'surround', f, wear=.10)
    # A flat plate under it closes the corners down to the drawers.
    apron = [(-1.124, .545), (1.124, .545), *[(px, py) for px, py in outline(RIM, -.006) if py > 1.2], ]
    apron = [apron[0], apron[1], *sorted(apron[2:], key=lambda p: math.atan2(p[1] - 1.2, p[0]))]
    b.add(plate(apron, .012, .003, [outline(RIM, -.030)], closed=True), 'surround', f @ move(0, 0, -.006), wear=.08)
    lip = outline(OPEN, -.004)
    b.add(rope([(px, py, WALL + .021) for px, py in [*lip, lip[0], lip[1]]], .0085, 7), 'lip')
    for px, py in [(s * v, yy) for s in (-1, 1) for v, yy in ((1.092, 1.40), (1.092, .84), (.78, 1.711), (.26, 1.711))]:
        b.add(nut(.0065, .0045), 'steel', f @ move(px, py, .0375))
    card(b, f @ move(-.52, 1.711, .0365), .110, .036)
    # Sill: a roll of hide, soft at both ends, seams where the pieces meet.
    cy, cz, r = .5635, WALL - .010, (.0265, .048)
    rolls = []
    for px in (*[-.925 + .040 * (1 - math.cos(a)) for a in np.linspace(.35, math.pi / 2, 5)], *np.linspace(-.885, .885, 13)[1:-1], *[.925 - .040 * (1 - math.cos(a)) for a in np.linspace(math.pi / 2, .35, 5)]):
        k = math.sqrt(max(.02, 1 - max(0., (abs(px) - .885) / .0415) ** 2))
        rolls.append([(px, cy + r[0] * k * math.sin(a), cz + r[1] * k * math.cos(a)) for a in np.linspace(0, math.tau, 18, endpoint=False)])
    b.add(loft(rolls), 'hide', wear=.10)
    for px in (-.45, .45):
        b.add(rope([(px, cy + (r[0] + .001) * math.sin(a), cz + (r[1] + .001) * math.cos(a)) for a in np.linspace(-.5, math.pi + .5, 14)], .0022, 5), 'hideseam')
    b.add(rope([(px, cy - .002, cz + r[1] + .0005) for px in np.linspace(-.885, .885, 9)], .0030, 6), 'hideseam')


def bed(b):
    x, z0, z1 = 1.110, -1.668, -2.636
    zm, w = (z0 + z1) / 2, z0 - z1
    top = .566
    b.add(box(2 * x + .10, .030, w + .060, .004, base=True), 'girder', move(0, .400, zm))
    r = lambda d, y: [(px, y, zm + pz) for px, pz in rounded(2 * x - 2 * d, w - 2 * d, .07, 4)]
    b.add(loft([r(.030, .415), r(.004, .430), r(0, .460), r(0, top - .045), r(.010, top - .016), r(.040, top)]), 'mattress')
    s = kept('sheet')
    nu, nv = s['size']
    p = s['points'].reshape(nu + 1, nv + 1, 3)
    woven(b, p, nu, nv, 'sheet', thick=.003)
    s = kept('pillow')
    nu, nv = s['size']
    P, faces = np.asarray(s['points'], float), s['faces']
    c = P.mean(0)
    keep = []
    for f in faces:
        q = P[f]
        n = np.cross(q[2] - q[0], q[3] - q[1])
        if n @ (q.mean(0) - c - [0, -.03, 0]) < 0:
            f, n = f[::-1], -n
        if n[1] / max(np.linalg.norm(n), 1e-12) > -.75:
            keep.append(tuple(int(i) for i in f))
    used = sorted({k for f in keep for k in f})
    new = {k: i for i, k in enumerate(used)}
    lo, hi = BANDS['paint'][0] + 6, BANDS['paint'][1] - 6
    uv = lambda q: (40 + (q[0] + 1.3) * 384, lo + ((q[2] + 2.6) * 384 + q[1] * 200) % (hi - lo))
    b.add((P[used], [tuple(new[k] for k in f) for f in keep], [np.array([uv(P[k]) for k in f]) for f in keep]), 'pillowslip')
    seam = [k for k in np.where(s['rim'])[0]]
    seam = sorted(seam, key=lambda k: math.atan2(P[k][2] - c[2], P[k][0] - c[0]))
    edge(b, [tuple(P[k]) for k in [*seam, seam[0], seam[1]]], .0034, 'pillowslip')


def drawers(b):
    f = WALL + .012
    w, y0, y1 = 2.246, .134, .540                         # over the edge of the hole in the wall
    b.add(box(w - .02, y1 - y0 - .02, .010, .002, base=True), 'black', move(0, (y0 + y1) / 2, WALL - .085))
    panel(b, move(0, 0, f), between(-w / 2, w / 2, y0, y1), 0, -.045, 'olive', [between(s * .545 - .505, s * .545 + .505, .176, .498, .016) for s in (-1, 1)], corner=.016, edge=.006, cell=.16, wear=.12, rim=.24)
    for s in (-1, 1):
        q = move(s * .545, .337, f + .003)
        panel(b, q, rect(.996, .308, .014), 0, -.040, 'olive', [rect(.230, .066, .012, (0, .070))], corner=.004, edge=.004, cell=.13, wear=.13, rim=.28)
        b.add(box(.236, .070, .003, .001), 'black', q @ move(0, .070, -.030))
        for t in (-1, 1):                                # its sides, back into the dark
            b.add(box(.012, .270, .070, .001, base=True), 'black', q @ move(t * .4935, 0, -.068))
        b.add(tube([(-.085, .070, -.026), (-.085, .070, .003), (.085, .070, .003), (.085, .070, -.026)], .0065, 8, radius=.012, caps=False), 'bright', q)
        for k in (-1, 1):
            catch(b, q @ move(k * .440, .070, 0) @ np.diag([.8, .8, .8, 1.]))
        card(b, q @ move(-.300, .070, 0), .110, .044)
        for k in range(5):                               # air for the mattress, pressed in the lower half
            swell = q @ move(0, -.030 - k * .024, 0)
            b.add(loft([[(px, 0, -.001), (px, .005, .008 * g), (px, .015, -.001)] for px, g in ((-.20, .1), (-.18, 1), (.18, 1), (.20, .1))]), 'olive', swell, wear=.10)
            b.add(box(.34, .0040, .0016, .0004), 'black', swell @ move(0, -.0010, 0))


def toe(b):
    """Room for the feet under the drawers, dark and as deep as the bed: the mouse of the opening comes out from under it."""
    w, h, z0, z1 = 1.90, .128, WALL - .028, -2.430
    d = z0 - z1
    b.add(box(w + .024, .012, d, .001), 'black', move(0, -.009, z1))
    b.add(box(w + .024, .034, d, .001), 'black', move(0, h + .017, z1))
    b.add(box(w + .024, h + .024, .012, .001), 'black', move(0, h / 2, z1))
    for s in (-1, 1):
        b.add(box(.012, h + .024, d, .001), 'black', move(s * (w / 2 + .006), h / 2, z1))


def book(b, m, w, h, d, finish, bands=2):
    """Upright, its back to the room: covers a little proud of the pages, gilt lines across the back."""
    b.add(box(w - .005, h - .008, d - .003, .001, base=True), 'pages', m @ move(0, h / 2, -.002))
    for s in (-1, 1):
        b.add(box(.0028, h, d, .0008, base=True), finish, m @ move(s * (w / 2 - .0014), h / 2, 0), wear=.08)
    b.add(loft([[(px, y, z) for px, z in ((-w / 2, d / 2 - .004), (-w * .36, d / 2 + .0015), (0, d / 2 + .0035), (w * .36, d / 2 + .0015), (w / 2, d / 2 - .004))] for y in (0., h)]), finish, m, wear=.10)
    for k in range(bands):
        b.add(box(w * .74, .0035, .0016, .0004, base=True), 'gilt', m @ move(0, h * (.84 - .10 * k), d / 2 + .0030))


def comforts(b):
    """What he has about him: books, a clock, his mug and a shell in the shelf, the lamp, the switches, the curtain."""
    rear = REAR
    y, z = CUBBY[2] + .0035, rear - .085
    x = CUBBY[0] + .022
    for w, h, d, c, lean_ in ((.030, .205, .132, 'bookred', 0), (.024, .186, .124, 'bookblue', 0), (.038, .222, .138, 'bookochre', 0), (.022, .178, .120, 'bookgreen', 0), (.028, .200, .130, 'bookblue', 0), (.026, .192, .126, 'bookred', 12)):
        book(b, move(x + w / 2 + (.034 if lean_ else 0), y, z + (.006 if lean_ else (h * 73 % .01) - .005)) @ turn('z', lean_), w, h, d, c)
        x += w + .0015
    # Two lying flat, the shell from a beach on top of them.
    for k, (w, h, d, c, a) in enumerate(((.190, .030, .132, 'bookgreen', 4), (.170, .024, .120, 'bookochre', -6))):
        q = move(.470, y + (0 if k == 0 else .030) + h / 2, z + .004) @ turn('y', a)
        b.add(box(w - .004, h - .005, d - .003, .001, base=True), 'pages', q @ move(.002, 0, -.002))
        for s in (-1, 1):
            b.add(box(w, .0028, d, .0008, base=True), c, q @ move(0, s * (h / 2 - .0014), 0), wear=.08)
        b.add(box(w, h, .0030, .0010, base=True), c, q @ move(0, 0, d / 2), wear=.10)
    rings = []
    for k in range(30):                                  # a whelk: one turn after the other round a leaning axis
        t = k / 29
        a, grow = t * math.tau * 3.1, .0022 + .021 * t ** 1.7
        cx, cy_, cz = math.cos(a) * grow * .95, .050 * (1 - t ** 1.15), math.sin(a) * grow * .95
        u, v = A(math.cos(a), 0, math.sin(a)), A(0, 1, 0)
        rings.append([A(cx, cy_, cz) + grow * (.92 * math.cos(e) * u + 1.05 * math.sin(e) * v) for e in np.linspace(0, math.tau, 9, endpoint=False)])
    b.add(loft(rings), 'shellpink', move(.462, y + .079, z + .012) @ turn('z', 62) @ turn('y', 30))
    # Clock with a dark face, an enamel mug with a blue rim.
    q = move(.632, y, z + .012) @ turn('y', -9)
    stack(b, q @ frame((0, .046, -.040), (1, 0, 0), (0, 0, 1)), [(0, .122, .078, .016), (.060, .128, .084, .018), (.068, .122, .078, .016)], 'clockcase', 4)
    b.add(plate(rounded(.106, .054, .008, 3), .0016, .0005, closed=True), 'glassdark', q @ move(0, .048, .0275))
    for s in (-1, 1):
        b.add(box(.020, .006, .020, .002, base=True), 'lip', q @ move(s * .040, .003, -.006))
    q = move(.744, y, z + .018)
    b.add(lathe([(0, 0), (0, .033), (.003, .036), (.078, .037), (.080, .0355), (.078, .034), (.008, .033), (.008, 0)], 22, 'paint'), 'enamelware', q @ turn('z', 90))
    b.add(torus(.0362, .0016, 22, 6, 'paint'), 'bookblue', q @ move(0, .079, 0) @ turn('z', 90))
    b.add(tube([(-.030, .064, .018), (-.052, .062, .030), (-.052, .028, .030), (-.030, .024, .018)], .0042, 7, 'paint', radius=.012), 'enamelware', q)
    # Reading lamp over the pillow, on a neck that bends.
    a = A(-.985, 1.395, rear)
    b.add(lathe([(0, 0), (0, .036), (.010, .036), (.017, .028), (.017, 0)], 20, 'paint'), 'girder', move(*a) @ UP)
    p = [a + A(0, 0, .014), a + A(0, .012, .080), a + A(.020, .075, .150), a + A(.085, .100, .200), a + A(.150, .058, .235)]
    b.add(tube(p, .0062, 9, 'paint', radius=.055, steps=6), 'lip')
    d = shop.unit(A(.34, -.86, .22))
    q = along(p[-1], p[-1] + d)
    b.add(lathe([(-.034, 0), (-.034, .013), (-.012, .019), (.004, .024), (.030, .040), (.058, .050), (.060, .0475), (.032, .036), (.006, .020), (.002, 0)], 24, 'paint'), 'surround', q, wear=.08)
    b.add(torus(.0495, .0022, 24, 6, 'paint'), 'girder', q @ move(.059, 0, 0))
    # Switches within reach of the pillow: two rockers, a dial, the speaker.
    q = move(-.640, 1.265, rear)
    b.add(plate(rounded(.270, .140, .014, 4), .012, .004, closed=True), 'girder', q, wear=.10)
    for k, c in enumerate(('paper', 'teal')):
        b.add(plate(rounded(.036, .056, .004, 2), .0030, .001, closed=True), 'lip', q @ move(-.096 + k * .044, .014, .0118))
        b.add(box(.024, .042, .011, .004), c, q @ move(-.096 + k * .044, .014, .0128) @ turn('x', -7 if k else 7))
    b.add(lathe([(0, 0), (0, .020), (.004, .020), (.006, .016), (.016, .0145), (.018, .011), (.018, 0)], 20, 'paint'), 'lip', q @ move(-.004, .014, .0118) @ UP)
    b.add(box(.0028, .013, .0020, .0006), 'paper', q @ move(-.004, .021, .0296))
    for i in range(6):
        for j in range(6):
            if (i - 2.5) ** 2 + (j - 2.5) ** 2 < 8.6:
                b.add(lathe([(0, .0036), (.0010, .0034), (.0010, 0)], 6, 'paint'), 'black', q @ move(.046 + i * .0125, .038 - j * .0125, .0118) @ UP)
    # Fresh air in the ceiling over his knees.
    c = under(.420, IN['y1'] - .0005, -2.12)
    b.add(plate(rounded(.320, .130, .012, 3), .006, .002, [rounded(.284, .094, .006, 2)], closed=True), 'surround', c)
    b.add(box(.290, .100, .0020, .0004), 'black', c)
    for k in range(6):
        b.add(box(.286, .0125, .0014, .0003, base=True), 'surround', c @ move(0, -.040 + k * .016, .0035) @ turn('x', 35))
    # Housing of the light, high on the rear wall: its glass is a body of its own (berthStrip).
    q = move(-.170, 1.640, rear)
    b.add(plate(rounded(1.000, .062, .014, 4), .020, .005, closed=True), 'surround', q, wear=.05)
    for s in (-1, 1):
        stack(b, q @ move(s * .478, 0, .012), [(0, .036, .050, .010), (.032, .034, .048, .010), (.038, .026, .040, .010)], 'girder', 3)
    curtain(b)


def curtain(b):
    """Drawn back to the foot on a rail behind the frame (bedding.py), a strap round it that hooks into the end wall."""
    s = kept('curtain')
    nu, nv = s['size']
    p, row = np.asarray(s['points'], float).reshape(nu + 1, nv + 1, 3), s['row']
    high, zc = 1.708, -1.712
    b.add(tube([(-1.150, high + .012, zc), (1.150, high + .012, zc)], .0075, 8, caps=False), 'steel')
    # Its cross threads laid so that one of them runs along the strap from end to end; the smallest crumples smoothed.
    ways = [np.r_[np.linspace(0, r - 1.6, 17), r - .8, r, r + .8, np.linspace(r + 1.6, nv, 10)] for r in row]
    g = np.array([[[np.interp(t, np.arange(nv + 1), p[i, :, k]) for k in range(3)] for t in ways[i]] for i in range(nu + 1)])
    for _ in range(3):
        h = g.copy()
        h[1:-1] = g[1:-1] * .5 + (g[:-2] + g[2:]) * .25
        h[:, 1:-1] = h[:, 1:-1] * .6 + (h[:, :-2] + h[:, 2:]) * .2
        h[:, 0], h[:, 17:20] = g[:, 0], g[:, 17:20]
        g = h
    folded(b, g, 'drape', .0042)
    top = p[:, 0]
    for i in range(1, nu):
        if abs(top[i, 2] - zc) > .012 and (top[i, 2] - top[i - 1, 2]) * (top[i + 1, 2] - top[i, 2]) <= 0:
            b.add(torus(.0115, .0019, 12, 5, 'metal'), 'steel', move(top[i, 0], high + .0085, zc) @ turn('y', 8 * math.sin(i)))
    held = g[:, 17:20].reshape(-1, 3)
    lo, hi = held[:, 0].min() - .007, held[:, 0].max() + .007
    z0, z1, y = held[:, 2].min() - .006, held[:, 2].max() + .006, g[:, 18, 1].mean()
    line = rounded(hi - lo, z1 - z0, min(.030, (z1 - z0) * .48), 6, ((lo + hi) / 2, (z0 + z1) / 2))
    tilt = lambda px: .030 / (hi - lo) * (px - (lo + hi) / 2)
    b.add(loft([[(px, y + dy + tilt(px), pz) for px, pz in line] for dy in (-.024, -.021, .021, .024)]), 'drapeband')
    b.add(tube([(hi - .004, y + tilt(hi), (z0 + z1) / 2), (1.150, y + tilt(hi) + .004, (z0 + z1) / 2)], .0045, 8, caps=False), 'gilt')
    b.add(lathe([(0, 0), (0, .016), (.004, .016), (.007, .009), (.007, 0)], 14), 'gilt', side(IN['x'], y + tilt(hi) + .004, (z0 + z1) / 2, -1) @ UP)


def strip():
    """The glass of the light over the bed: it shines, so it is drawn on its own."""
    b = Body('berthStrip', FINE, 301)
    q = move(-.170, 1.640, REAR + .0195)
    b.add(loft([[(px, .021 * math.cos(a), .026 * math.sin(a)) for a in np.linspace(0, math.pi, 9)] for px in np.linspace(-.462, .462, 3)]), 'strip', q)
    return b


def bulb():
    b = Body('berthBulb', FINE, 302)
    a = A(-.985, 1.395, REAR)
    p, d = a + A(.150, .058, .235), shop.unit(A(.34, -.86, .22))
    b.add(lathe([(.012, 0), (.012, .021), (.026, .025), (.036, .018), (.040, 0)], 16, 'paint'), 'strip', along(p, p + d))
    return b


def bodies():
    b = Body('berth', FINE, 300)
    lining(b)
    surround(b)
    bed(b)
    drawers(b)
    toe(b)
    comforts(b)
    return [b, strip(), bulb()]
