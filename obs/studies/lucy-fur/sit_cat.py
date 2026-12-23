"""How she stands, sits and lies: where every bone goes, and the shape her skin takes there.

Drawn after photographs of real cats (measure/photos.md). A seated cat keeps her
shoulders as high as when she stands and hangs the back from them in one curve,
steep at the rump; the hocks lie on the floor and the thighs are round masses
that hide the knees. A cat on her chest rests on the floor from elbow to paw,
breast, belly and rump; her back is one shallow arch. Units and axes are those of fit_cat.
"""
import json
import os

import numpy as np
from fit_cat import JOINTS, near, trim, bend as lay
from sculpt import V, lerp, smoothstep

# Every joint that is placed by hand (x is mirrored for the right side), the pitch of the
# flesh on the trunk in degrees, and the way elbows and knees bend.
SEAT = {
    'trunk': {'pelvis': (V(0, .62, -.06), 54), 'Bone.001': (V(0, 1.35, .44), 37), 'Bone.002': (V(0, 1.75, 1.03), 22), 'Bone.004': (V(0, 2.12, 1.36), -2)},
    'fore': (V(.265, 1.42, 1.13), V(.205, .12, 1.15), V(.12, 0, -1)),
    'hind': (V(.27, .50, .07), V(.33, .165, .20), V(.30, .085, .54), V(.22, .25, 1)),
    'tail': (.19, (-4, -2, 0, 4, 8)),
    # Middle, radii and tilt of the masses: thigh, belly, rump.
    'masses': [((.265, .40, .24), (.235, .41, .57), 6), ((0, .66, .68), (.33, .50, .37), 0), ((0, .44, -.15), (.36, .42, .38), 0)],
    'top': (1.15, 1.50),
    # Her front, drawn by the user on the picture of her: height, how far forward, skin only.
    'breast': [(.861, 1.205), (.914, 1.280), (.980, 1.345), (1.080, 1.410), (1.199, 1.460), (1.331, 1.492), (1.463, 1.505), (1.595, 1.505)],
    # And how the throat runs into it from under the chin, with the point inside the neck that sees it all.
    'throat': ([(1.750, 1.740), (1.722, 1.670), (1.675, 1.600), (1.615, 1.548), (1.545, 1.520), (1.470, 1.506), (1.390, 1.497), (1.300, 1.481), (1.200, 1.455), (1.080, 1.405), (.980, 1.340), (.900, 1.262)], (1.95, 1.25)),
    'rounds': 2,
    'hem': ((.36, .86, .70), .34),
    'lap': ((0, .66, .82), (.42, .52, .60)),
    'folded': False,
}
LIE = {
    'trunk': {'pelvis': (V(0, .64, -.14), 34), 'Bone.001': (V(0, .96, .67), 6), 'Bone.002': (V(0, .97, 1.38), 7), 'Bone.004': (V(0, 1.31, 1.73), -2)},
    'fore': (V(.290, .69, 1.56), V(.270, .105, 1.84), V(.30, -1, -.9)),
    'hind': (V(.27, .47, -.05), V(.40, .135, .10), V(.40, .085, .42), V(.35, .55, 1)),
    'tail': (.36, (-30, -10, 4, 6, 8)),
    # Thigh, breast, belly, rump, and the back over them, so that no hollow is left behind the shoulders.
    'masses': [((.30, .43, .22), (.235, .43, .56), 4), ((0, .50, 1.42), (.30, .50, .48), 0), ((0, .47, .70), (.40, .47, .78), 0), ((0, .42, -.22), (.36, .42, .36), 0), ((0, .62, .62), (.36, .43, 1.02), 0)],
    'top': (1.30, 1.60),
    'throat': ([(.918, 2.040), (.893, 1.985), (.855, 1.935), (.805, 1.895), (.745, 1.865), (.680, 1.845), (.600, 1.832), (.510, 1.825), (.420, 1.815)], (1.15, 1.55)),
    'rounds': 1,
    # Height of her underside from rump to breast: she touches down just before the tail.
    'under': [(-.70, .34), (-.56, .20), (-.42, .06), (-.30, .012), (1.50, .012), (1.66, .05), (1.80, .16)],
    # Lying, thigh and shank fold flat on each other and both show: keep them, only close the cleft.
    'hem': ((.36, .80, .52), .26),
    'folded': True,
}
# Standing: from the elbow the forearms run in and a little forward, seven degrees each.
# Sideways, forwards, and how far the shoulder sinks so that the elbow stays where it is.
STAND = {'paw': (-.060, .095, .014), 'foot': (-.034, 0, 0)}


def pitch(deg):
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    return np.array([[1, 0, 0], [0, c, s], [0, -s, c]])


def turn(a, b):
    """The shortest rotation that lays direction a on b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def bend(a, c, la, lc, way):
    """The middle joint of a limb from a to c, bending towards `way`."""
    d = c - a
    n = min(np.linalg.norm(d), (la + lc) * .9995)
    u = d / np.linalg.norm(d)
    k = (la * la - lc * lc + n * n) / (2 * n)
    side = way - (way @ u) * u
    return a + u * k + side / np.linalg.norm(side) * np.sqrt(max(la * la - k * k, 0))


def moves(P):
    """Every bone's move from the bind pose, as a 3x4 matrix in sculpt units."""
    out = {}

    def put(name, R, at):
        out[name] = np.c_[R, at - R @ JOINTS[name]]
    for b, (at, deg) in P['trunk'].items():
        put(b, pitch(deg), at)
    for s, n in ((-1, 'R'), (1, 'L')):
        m = V(s, 1, 1)
        J = lambda b: JOINTS[b + n].astype(float)
        long = lambda a, b: np.linalg.norm(J(b) - J(a))
        a, c, way = (v * m for v in P['fore'])
        e = bend(a, c, long('paw1_', 'paw2_'), long('paw2_', 'paw3_'), way)
        put('paw1_' + n, turn(J('paw2_') - J('paw1_'), e - a), a)
        put('paw2_' + n, turn(J('paw3_') - J('paw2_'), c - e), e)
        put('paw3_' + n, np.eye(3), c)
        a, c, f, way = (v * m for v in P['hind'])
        k = bend(a, c, long('leg1_', 'leg2_'), long('leg2_', 'leg3_'), way)
        put('leg1_' + n, turn(J('leg2_') - J('leg1_'), k - a), a)
        put('leg2_' + n, turn(J('leg3_') - J('leg2_'), c - k), k)
        put('leg3_' + n, turn(J('feet_') - J('leg3_'), f - c), c)
        put('feet_' + n, np.eye(3), f)
    return out


def tails(P):
    """The tail for judging the shape only: on board the clip moves it."""
    out, base = {}, moves(P)['pelvis']
    at = base[:, :3] @ JOINTS['tail1'] + base[:, 3]
    low, bends = P['tail']
    at[1] = max(at[1], low)
    for i, a in enumerate(bends):
        n = f'tail{i + 1}'
        R = pitch(-a)
        out[n] = np.c_[R, at - R @ JOINTS[n]]
        at = R @ (JOINTS[f'tail{i + 2}'] if i < 4 else JOINTS['tailTip']) + out[n][:, 3]
    return out


def pose(p, w, names, moved):
    """Skin p; also hand back each point's own 3x3, to undo the pose with."""
    A = sum(w[:, i, None, None] * moved[b][None] for i, b in enumerate(names) if b in moved)
    return np.einsum('nij,nj->ni', A[:, :, :3], p) + A[:, :, 3], A[:, :, :3]


def swell(q, c, r, on, tilt=0., soft=.05):
    """Fill the skin out to an ellipsoid; what already stands outside it stays."""
    R = pitch(tilt)
    a = (q - c) @ R / r
    k = np.maximum(np.linalg.norm(a, axis=1), 1e-3)
    g = np.linalg.norm(a / r, axis=1)
    depth = -k * (k - 1) / np.maximum(g, 1e-3)                                # how far inside, near enough
    out = (a / r / np.maximum(g, 1e-6)[:, None]) @ R.T
    push = soft * np.log1p(np.exp(np.clip(depth / soft, -30, 30)))
    return q + out * (np.minimum(push, .45) * on)[:, None]


def flank(q, c, r, on, s, tilt=0., soft=.03):
    """Push skin straight out sideways to an ellipsoid. Thigh and shank then lie flush, with no cleft at the knee."""
    a = (q - c) @ pitch(tilt)
    left = 1 - (a[:, 1] / r[1]) ** 2 - (a[:, 2] / r[2]) ** 2
    out = c[0] * s + r[0] * np.sqrt(np.clip(left, 0, 1))
    over = soft * np.log1p(np.exp(np.clip((out - q[:, 0] * s) / soft, -30, 30)))
    q = q.copy()
    q[:, 0] += s * over * on * smoothstep(0, .12, left)
    return q


def settle(P, p, q, w, names, mesh):
    """The posed skin q with the masses of a cat at rest instead of the folds of a bent one."""
    k = {b: i for i, b in enumerate(names)}
    # Belly and back go with the spine alone: thighs and shoulder blades would drag them along.
    spine = np.zeros_like(w)
    for b, z0 in (('pelvis', -.08), ('Bone.001', .80), ('Bone.002', 1.62)):
        spine[:, k[b]] = np.clip(1 - np.abs(p[:, 2] - z0 - (.20 if b == 'pelvis' else 0)) / .80, 0, 1)
    spine[:, k['pelvis']] += np.clip((.1 - p[:, 2]) / .5, 0, 1)
    spine /= np.maximum(spine.sum(1, keepdims=True), 1e-3)
    ax, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    along = smoothstep(-.75, -.45, z) * smoothstep(1.75, 1.45, z)
    belly = smoothstep(.40, .22, ax) * smoothstep(1.45, 1.20, y) * smoothstep(.70, .85, y) * smoothstep(.12, .42, z) * smoothstep(1.60, 1.35, z)
    belly = np.maximum(belly, smoothstep(.24, .10, ax) * smoothstep(1.35, 1.15, y) * smoothstep(.70, .85, y) * smoothstep(-.45, -.20, z) * smoothstep(1.6, 1.35, z))
    back = smoothstep(1.45, 1.68, y)
    hold = np.maximum(belly, back) * along * P['folded']
    for _ in range(26):                                                       # a wide hand-over, or a fold runs along the flank
        hold = .5 * hold + .5 * mesh.mean(hold)
    q = lerp(q, pose(p.astype(np.float64), spine, names, moves(P))[0], hold[:, None])
    part = lambda *b: sum(w[:, k[n + s]] for n in b for s in 'LR')
    feet, arms = part('feet_') + .8 * part('leg3_'), part('paw1_', 'paw2_', 'paw3_')
    tail = sum(w[:, k[f'tail{i}']] for i in range(1, 6))
    head = w[:, k['Bone.004']]
    on = np.clip(1 - 2.2 * arms, 0, 1) * np.clip(1 - 1.5 * feet, 0, 1) * np.clip(1 - 1.3 * tail, 0, 1) * smoothstep(.5, .1, head)
    on *= smoothstep(P['top'][1], P['top'][0], q[:, 1])
    ham = np.clip(part('leg1_', 'leg2_', 'leg3_') * 1.6, 0, 1)
    if P['folded']:
        on *= 1 - .92 * ham
    for _ in range(4):
        on = .5 * on + .5 * mesh.mean(on)
    for (x, y, z), r, tilt in P['masses']:
        for s in ((-1, 1) if x else (1,)):
            q = swell(q, V(s * x, y, z), V(*r), on * (smoothstep(-.06, .06, p[:, 0] * s) if x else 1), tilt)
    if P['folded']:
        outer = mesh.normals()[:, 0]
        (x, y, z), r, tilt = P['masses'][0]
        for s in (-1, 1):
            q = flank(q, V(s * x, y, z), V(*r), ham * np.clip(1 - 1.6 * part('feet_'), 0, 1) * smoothstep(-.35, .10, outer * s) * smoothstep(.10, .20, p[:, 0] * s), s, tilt)
    # Skin lies smooth over it all: iron hardest where it folded.
    fold = np.clip(1 - 1.6 * part('feet_'), 0, 1) * np.clip(part('leg1_', 'leg2_') + .8 * part('leg3_'), 0, 1)
    iron = np.clip(np.maximum(np.maximum(on, .9 * fold), .9 * np.clip(1.6 * arms, 0, 1) * smoothstep(.62, .85, q[:, 1])) * (1 - .9 * head), 0, 1)
    iron = np.maximum(iron, .8 * smoothstep(.9, 1.2, q[:, 1]) * smoothstep(.6, .2, head))[:, None]
    if P['folded']:
        iron *= (1 - .75 * ham)[:, None]
    for i in range(140):
        q = q + (mesh.mean(q) - q) * iron * (.64 if i % 2 == 0 else -.57)
    for _ in range(6):
        q = q + (mesh.mean(q) - q) * iron * .7
    if 'breast' in P:
        q = trim(q, P['breast'], (1 - smoothstep(.45, .75, head)) * np.clip(1 - part('leg1_', 'leg2_', 'leg3_', 'feet_'), 0, 1), mesh)
    line, core = P['throat']
    for _ in range(P['rounds']):
        q = lay(q, line, core, smoothstep(core[1] - .50, core[1] - .25, q[:, 2]) * (1 - np.clip(1.5 * part('paw2_', 'paw3_'), 0, 1)), mesh)
    if P['folded']:
        # The whole underside of the forearm lies on the floor: lower each slice of it until it does.
        for s in 'LR':
            arm = np.clip(1.4 * (w[:, k['paw2_' + s]] + .35 * w[:, k['paw1_' + s]]), 0, 1) * smoothstep(.75, .45, q[:, 1])
            zs = np.linspace(q[arm > .5, 2].min(), q[arm > .5, 2].max(), 24)
            low = np.array([q[(arm > .4) & (np.abs(q[:, 2] - c) < .05), 1].min(initial=9) for c in zs])
            low = np.convolve(np.pad(np.where(low > 1, .012, low), 2, 'edge'), np.ones(5) / 5, 'valid')
            q[:, 1] -= (np.interp(q[:, 2], zs, low) - .012) * arm
        # Belly, rump and haunches come down onto it too: column by column, fading out towards the back.
        a = np.array(P['under'])
        body = np.clip(1 - 2.2 * arms, 0, 1) * np.clip(1 - 1.6 * part('feet_'), 0, 1) * np.clip(1 - 1.3 * (tail - w[:, k['tail1']]), 0, 1)
        # Between the forelegs the breast touches down as well.
        body = np.maximum(body, smoothstep(.34, .20, np.abs(q[:, 0])) * smoothstep(1.0, 1.2, q[:, 2]) * np.clip(1 - 2.5 * part('paw2_', 'paw3_'), 0, 1) * (1 - smoothstep(.2, .6, head)))
        zs, bands, drop = np.linspace(-.65, 1.80, 50), np.array([.08, .26, .44]), []
        for b in bands:
            low = np.array([q[(body > .6) & (np.abs(q[:, 2] - c) < .06) & (np.abs(np.abs(q[:, 0]) - b) < .10), 1].min(initial=9) for c in zs])
            over = np.where(low > .8, 0, low - np.interp(zs, a[:, 0], a[:, 1])).clip(0, None)
            drop.append(np.interp(q[:, 2], zs, np.convolve(np.pad(over, 3, 'edge'), np.ones(7) / 7, 'valid')))
        t = np.interp(np.abs(q[:, 0]), bands, [0, 1, 2])
        i = np.minimum(t.astype(int), 1)
        drop = np.array(drop)
        n = np.arange(len(q))
        q[:, 1] -= lerp(drop[i, n], drop[i + 1, n], t - i) * smoothstep(.72, .10, q[:, 1]) * body
    flesh = np.clip(1 - 2 * feet - part('paw3_'), 0, 1)
    low = .012 + .10 * smoothstep(.0, .5, np.abs(q[:, 0]) - .30) * (1 - P['folded'])      # she rests on the floor, not in it
    q[:, 1] = np.where((q[:, 1] < low) & (flesh > .3), low + .15 * (q[:, 1] - low), q[:, 1])
    if 'lap' in P:                                                            # between the forelegs breast runs into belly without a step
        lap = np.clip(1.8 * near(q, *P['lap']), 0, 1) * np.clip(1 - 1.5 * part('paw2_', 'paw3_'), 0, 1) * np.clip(1 - 1.5 * part('leg3_', 'feet_'), 0, 1)
        lap *= smoothstep(.40, .22, np.abs(q[:, 0]))
        for _ in range(160):
            q = q + (mesh.mean(q) - q) * (.8 * lap)[:, None]
    # Where flank and thigh meet, the skin folds over itself into a sharp hem: iron it round.
    (hx, hy, hz), wide = P['hem']
    hem = np.max([smoothstep(wide, wide * .35, np.linalg.norm(q - V(s * hx, hy, hz), axis=1)) for s in (-1, 1)], 0) * np.clip(1 - 1.0 * arms, 0, 1)
    for _ in range(60):
        q = q + (mesh.mean(q) - q) * (.7 * hem)[:, None]
    return q


# Asleep on her right side. The clip poses the bones (sleep_pose.json is its settled pose, read off the
# study page: every bone's move from the bind pose, floor at 0); only the flesh is ours.
SLEEP = {'drop': .055, 'clear': .030}


def asleep():
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sleep_pose.json')) as f:
        out = {b: np.array(M) for b, M in json.load(f).items()}
    for M in out.values():
        M[1, 3] -= SLEEP['drop']                                              # the whole cat sinks until her cheek touches
    return out


def sag(p, q, w, names, mesh):
    """Lay the sleeping skin q on the floor: her side spreads on it and the lower paws come up out of it."""
    k = {b: i for i, b in enumerate(names)}
    part = lambda *b: np.clip(sum(w[:, k[n]] for n in b), 0, 1)
    head = part('Bone.004')
    groups = [part('pelvis', 'Bone.001', 'Bone.002', 'leg1_R', 'paw1_R', 'leg1_L', 'paw1_L'), part('paw2_R', 'paw3_R'), part('leg2_R', 'leg3_R', 'feet_R'), part('paw2_L', 'paw3_L'), part('leg2_L', 'leg3_L', 'feet_L')]
    cell, lo = .06, q[:, [0, 2]].min(0) - .3
    size = np.ceil((q[:, [0, 2]].max(0) + .3 - lo) / cell).astype(int) + 1
    at = (q[:, [0, 2]] - lo) / cell
    i = at.astype(int)
    f = at - i
    move = np.zeros(len(q))
    for n, g in enumerate(groups):
        # The lowest skin of this part over every spot of the floor, spread a little so that it has no steps.
        low = np.full(size, 9.)
        on = g > .5
        np.minimum.at(low, tuple(np.round(at[on]).astype(int).T), q[on, 1])
        for _ in range(3):
            pad = np.pad(low, 1, 'edge')
            low = np.min([pad[1 + a:size[0] + 1 + a, 1 + b:size[1] + 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1)], 0)
        have = low < 8
        val, wt = np.where(have, low, 0), have.astype(float)
        for _ in range(8):
            val, wt = (sum(np.pad(v, 1)[1 + a:size[0] + 1 + a, 1 + b:size[1] + 1 + b] for a in (-1, 0, 1) for b in (-1, 0, 1)) / 9 for v in (val, wt))
        low = np.where(wt > 1e-4, val / np.maximum(wt, 1e-4), SLEEP['clear'])
        here = sum(low[i[:, 0] + a, i[:, 1] + b] * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) for a in (0, 1) for b in (0, 1))
        need = SLEEP['clear'] - here
        if n == 0:                                                            # the lower half of the body comes down, the upper half stays
            step = np.clip(need, -.30, 0) * smoothstep(.62, .06, q[:, 1] - here) + np.clip(need, 0, None) * smoothstep(.5, .1, q[:, 1] - here)
        else:
            step = np.clip(need, -.12, .30)
        move += g * step
    move *= 1 - head
    for _ in range(12):
        move = .5 * move + .5 * mesh.mean(move)
    q = q + V(0, 1, 0) * move[:, None]
    q[:, 1] = np.where(head > .5, q[:, 1], np.maximum(q[:, 1], .012))
    soft = (np.clip(part('leg1_R', 'leg1_L', 'leg2_L', 'leg2_R', 'pelvis', 'Bone.001', 'Bone.002', 'paw1_L', 'paw1_R'), 0, 1) * (1 - head) * .8)[:, None]
    for n in range(24):
        q = q + (mesh.mean(q) - q) * soft * (.64 if n % 2 == 0 else -.57)
    return q
