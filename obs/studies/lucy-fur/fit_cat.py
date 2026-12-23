"""Lucy's body: a licensed cat sculpt hung on her joints and drawn to the measure of real cats.

The surface starts from "Domestic cat (rigged)" by Pawel Walasiewicz (BlenderKit,
Royalty Free), the model her skeleton already comes from. Nothing is taken from
the Free3D cat she wears today. The outlines were then fitted to photographs;
measure/measure.py lays them over each other.

Axes follow three.js: x to her left, y up, z forward. One unit is a tenth of the
model unit. "Rest" is the sculpt as its author made it; every mark on the face
is given there, so it follows whatever the fitting does to the skin.
"""
import numpy as np
from detail import Mesh
from sculpt import V, curve, lerp, smoothstep

SCALE = 10
JOINTS = {
    'pelvis': V(0, 1.65, -.08), 'Bone.001': V(0, 1.78, .80), 'Bone.002': V(0, 1.73, 1.51), 'Bone.004': V(0, 1.94, 1.96), 'nose': V(0, 1.78, 2.70),
    'tail1': V(0, 1.74, -.60), 'tail2': V(0, 1.71, -1.02), 'tail3': V(0, 1.69, -1.42), 'tail4': V(0, 1.68, -1.82), 'tail5': V(0, 1.67, -2.22), 'tailTip': V(0, 1.66, -2.60),
}
for _s, _n in ((-1, 'R'), (1, 'L')):
    JOINTS.update({
        'leg1_' + _n: V(_s * .27, 1.47, -.10), 'leg2_' + _n: V(_s * .215, .86, .085), 'leg3_' + _n: V(_s * .335, .39, -.295), 'feet_' + _n: V(_s * .27, .09, -.22), 'toe_' + _n: V(_s * .27, .05, .02),
        'paw1_' + _n: V(_s * .30, 1.45, 1.44), 'paw2_' + _n: V(_s * .31, .80, 1.39), 'paw3_' + _n: V(_s * .27, .12, 1.40), 'claw_' + _n: V(_s * .27, .05, 1.62),
    })
CHAIN = {'pelvis': 'Bone.001', 'Bone.001': 'Bone.002', 'Bone.002': 'Bone.004', 'tail1': 'tail2', 'tail2': 'tail3', 'tail3': 'tail4', 'tail4': 'tail5', 'tail5': 'tailTip'}
for _n in 'LR':
    CHAIN.update({f'leg1_{_n}': f'leg2_{_n}', f'leg2_{_n}': f'leg3_{_n}', f'leg3_{_n}': f'feet_{_n}', f'paw1_{_n}': f'paw2_{_n}', f'paw2_{_n}': f'paw3_{_n}'})

# Where the skin's own axis runs: the legs stand straight under her seen from behind.
AXIS = dict(JOINTS)
for _s, _n in ((-1, 'R'), (1, 'L')):
    AXIS.update({'leg1_' + _n: V(_s * .25, 1.47, -.10), 'leg2_' + _n: V(_s * .265, .86, .085), 'leg3_' + _n: V(_s * .285, .39, -.295)})

GIRTH = .90                                   # one scale across every bone
HEAD, PITCH, NOSE = .85, 5, V(0, 1.690, 2.585)      # size of the skull, how far the nose is tipped down, where it ends
REST_NOSE, REST_EYE, REST_EYE_R = V(0, 2.342, 2.558), V(.1462, 2.4765, 2.331), .0915
GAZE, ROLL = (.20, .06, 1), .10                                              # how far the eyes look aside, how high their outer corners sit
# Half widths of the face, sculpt and Lucy. Real cats: 2.5 eye distances across the cheeks, a nose .36 wide.
FACE = [(0, 0), (.05, .056), (.08, .0885), (.146, .157), (.22, .230), (.30, .305), (.41, .392), (.60, .55)]
EYE_SHIFT, EYE_TURN, EYE_LEVEL = V(0, .020, -.050), 8, 5                                # deeper than the sculpt's: seen from the side they lie well behind the nose
MOUTH = [(0, 2.245, 0), (.053, 2.232, 0), (.084, 2.212, 0), (.110, 2.195, 0), (.141, 2.179, 0)]      # the crease between the lips, from the front

# The outline from the side, skin only (the coat adds .03 to .05): z, back, belly.
BACK = [(-.62, 1.95), (-.45, 1.985), (-.20, 1.985), (.15, 1.970), (.55, 1.945), (.95, 1.915), (1.30, 1.89), (1.55, 1.895), (1.80, 1.945), (2.00, 2.03)]
BELLY = [(-.15, 1.00), (.10, .92), (.35, .855), (.70, .805), (1.05, .795), (1.30, .82)]
WIDE = [(-.55, .27), (-.30, .37), (0, .415), (.30, .42), (.70, .425), (1.05, .405), (1.40, .395), (1.65, .35), (1.90, .30)]
TAIL = [(0, .180), (.20, .140), (.45, .118), (.90, .107), (1.45, .098), (1.80, .088), (2.1, .074)]             # radius along the tail


def ramp(table, x):
    a = np.array(table)
    return np.interp(x, a[:, 0], a[:, 1])


def smooth_ramp(table, x, wide=.09):
    """The same without corners."""
    return sum(ramp(table, x + wide * k) * w for k, w in ((-2, .1), (-1, .2), (0, .4), (1, .2), (2, .1)))


def near(p, c, r):
    """1 at c, falling smoothly to 0 at the radii r."""
    return np.clip(1 - (((p - V(*c)) / V(*r)) ** 2).sum(1), 0, 1) ** 2


def both(p, c, r):
    return near(p, c, r), near(p, (-c[0], c[1], c[2]), r)


def partner(p, cell=.03):
    """For every vertex the one across the middle, or itself."""
    grid = {}
    for i, k in enumerate(map(tuple, np.floor(p / cell).astype(int))):
        grid.setdefault(k, []).append(i)
    flip = p * V(-1, 1, 1)
    out = np.arange(len(p))
    for i, k in enumerate(np.floor(flip / cell).astype(int)):
        c = [j for a in (-1, 0, 1) for b in (-1, 0, 1) for e in (-1, 0, 1) for j in grid.get((k[0] + a, k[1] + b, k[2] + e), ())]
        if c:
            d = np.linalg.norm(p[c] - flip[i], axis=1)
            out[i] = c[d.argmin()]
    return out


def rotate(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def across(x):
    """How far from the middle a point of the head ends up: a narrow face with the eyes well apart."""
    return np.sign(x) * smooth_ramp(FACE, np.abs(x), .015)


def expression(p, mesh):
    """From a stern studio cat to Lucy, by the measures of real faces (measure/face.md). Rest pose, head only."""
    p = p.copy()
    off_eye = np.min([np.linalg.norm(p - REST_EYE * V(s, 1, 1), axis=1) for s in (-1, 1)], 0)
    clear = smoothstep(.105, .165, off_eye)                                   # the sculpted lids keep their edge
    # Melt the frown between the brows; lids, nose and lips stay as sculpted.
    soft = np.maximum.reduce([near(p, (0, 2.60, 2.42), (.30, .15, .30)), *both(p, (.17, 2.62, 2.36), (.17, .10, .18)), *(.5 * k for k in both(p, (.09, 2.40, 2.46), (.10, .11, .12))), *(1.2 * k for k in both(p, (.245, 2.30, 2.28), (.10, .20, .20)))]).clip(0, 1)
    soft = (soft * smoothstep(.100, .150, off_eye))[:, None]
    for _ in range(14):
        p = p + (mesh.mean(p) - p) * soft * .8
    fold = (np.maximum(*both(p, (.240, 2.30, 2.29), (.13, .20, .20))) * clear)[:, None]
    for _ in range(40):                                                       # the sculpt has a crease between muzzle and cheek
        p = p + (mesh.mean(p) - p) * np.minimum(1.6 * fold, .8)
    was, move = p, np.zeros_like(p)
    for s in (-1, 1):
        side = lambda c, r: near(was, (s * c[0], c[1], c[2]), r)
        move += side((.142, 2.180, 2.42), (.13, .085, .17))[:, None] * V(-s * .006, .042, .010)      # corners of the mouth
        move += side((.085, 2.265, 2.51), (.095, .075, .13))[:, None] * V(s * .006, .000, .014)       # whisker pads
        move += side((.36, 2.28, 2.20), (.20, .22, .30))[:, None] * V(0, -.012, .010)                # cheeks
    move += near(was, (0, 2.165, 2.45), (.16, .10, .17))[:, None] * V(0, -.022, .012)                 # a chin that stands under the lip
    move += near(was, (0, 2.485, 2.43), (.13, .13, .14))[:, None] * V(0, .004, .014)
    move += near(was, (0, 2.740, 2.20), (.24, .14, .26))[:, None] * V(0, .016, 0)                    # the crown is domed
    p = p + move * clear[:, None]
    # Ears: upright, their inner edges nearer the crown, as in the photographs.
    ear = smoothstep(2.70, 2.80, p[:, 1] + .25 * (np.abs(p[:, 0]) - .30))
    p[:, 1] -= ear * np.maximum(p[:, 1] - 2.76, 0) * .03
    p[:, 0] -= np.sign(p[:, 0]) * ear * (np.maximum(p[:, 1] - 2.72, 0) * .17 + .16 * np.maximum(.33 - np.abs(p[:, 0]), 0))
    face = smoothstep(1.55, 1.92, p[:, 2])                                    # as far back as the ears, or the face stands before the head like a disc
    q = p.copy()
    q[:, 0] = lerp(p[:, 0], across(p[:, 0]), face * (1 - .45 * ear))
    temple = (np.maximum(*both(p, (.38, 2.45, 2.12), (.17, .36, .30))) * (1 - ear) * smoothstep(.16, .24, off_eye))[:, None]
    for _ in range(18):
        q = q + (mesh.mean(q) - q) * np.minimum(1.6 * temple, .8)
    for s in (-1, 1):                                                         # cheeks: widest a little below the eyes
        q += near(p, (s * .37, 2.36, 2.14), (.22, .24, .34))[:, None] * V(s * .026, 0, .006)
    # Each eye moves as one piece, so that the lids still fit the ball: back, up and turned a little outwards.
    for s in (-1, 1):
        c = REST_EYE * V(s, 1, 1)
        t = np.radians(EYE_TURN) * s
        R = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]])
        a = np.radians(EYE_LEVEL) * s                                         # and the outer corner comes down: friendlier
        R = R @ np.array([[np.cos(a), np.sin(a), 0], [-np.sin(a), np.cos(a), 0], [0, 0, 1]])
        d = p - c
        d[:, 1] *= np.where(d[:, 1] > 0, 1.27, 1.08)
        q = lerp(q, d @ R.T + eye_at(s), smoothstep(.30, .10, np.linalg.norm(p - c, axis=1))[:, None])
    return q


def eye_at(s=1):
    """Where the ball sits once the face is set."""
    return (V(across(REST_EYE[:1])[0], REST_EYE[1], REST_EYE[2]) + EYE_SHIFT) * V(s, 1, 1)


def eye_frame(s, roll=ROLL):
    """Right, up and forward of one eye, rolled so the outer corner sits high."""
    f = V(s * GAZE[0], GAZE[1], GAZE[2]) / np.linalg.norm(GAZE)
    r = np.cross(V(0, 1, 0), f)
    r /= np.linalg.norm(r)
    u = np.cross(f, r)
    c, k = np.cos(roll), s * np.sin(roll)
    return r * c + u * k, u * c - r * k, f


def nape(p):
    """0 at the shoulders, 1 on the skull, measured along the neck of the rest pose."""
    s = (p[:, 1] - 2.0) * .447 + (p[:, 2] - 1.35) * .894 - .5 * np.maximum(0, 2.0 - p[:, 1])
    return smoothstep(.10, .74, s)


def hang(p, w, names, bones):
    """Pose the sculpt with its author's weights so its joints fall on hers."""
    w = w.copy()
    k = names.index('Bone.004')
    w[:, k] = 0                                                               # its own hand-over at the neck is too short for her reach
    w /= np.maximum(w[:, [i for i, b in enumerate(names) if b in JOINTS]].sum(1, keepdims=True), 1e-6)
    head = nape(p)
    w *= 1 - head[:, None]
    w[:, k] = head
    T = {}
    for b in names:
        if b not in JOINTS or b not in bones:
            continue
        a, e = bones[b] * SCALE
        a, e = a * V('_' in b, 1, 1), e * V('_' in b, 1, 1)
        if b == 'Bone.004':
            c, s = np.cos(np.radians(PITCH)), np.sin(np.radians(PITCH))
            M = HEAD * np.array([[1, 0, 0], [0, c, -s], [0, s, c]])           # nose down
            T[b] = M, NOSE - M @ REST_NOSE
        elif b in CHAIN:
            to = AXIS[CHAIN[b]] - AXIS[b]
            u = (e - a) / np.linalg.norm(e - a)
            M = rotate(e - a, to) @ (GIRTH * np.eye(3) + (np.linalg.norm(to) / np.linalg.norm(e - a) - GIRTH) * np.outer(u, u))
            T[b] = M, AXIS[b] - M @ a
        else:
            T[b] = GIRTH * np.eye(3), AXIS[b] - GIRTH * a
    k = [names.index(b) for b in T]
    w = w[:, k] / w[:, k].sum(1, keepdims=True)
    return sum(w[:, i:i + 1] * (p @ M.T + t) for i, (M, t) in enumerate(T.values())), dict(zip(T, w.T)), T


def line(p, on, lo, hi, n=64, top=True):
    """Outline of the middle of the body: its highest or lowest skin for every z."""
    z = np.linspace(lo, hi, n)
    out = np.full(n, np.nan)
    q = p[on]
    for i, c in enumerate(z):
        m = np.abs(q[:, 2] - c) < (hi - lo) / n
        if m.any():
            out[i] = q[m, 1].max() if top else q[m, 1].min()
    ok = ~np.isnan(out)
    return z, np.interp(z, z[ok], out[ok])


def trunk(p, w, rest):
    """Draw back, belly and flanks to the measured outline."""
    x, y, z = p.T
    limb = sum(w[b] for b in w if b[:4] in ('leg2', 'leg3', 'feet', 'paw2', 'paw3'))
    skull, tail = nape(rest), sum(w[b] for b in w if b.startswith('tail'))
    torso = np.clip(1.25 - tail, 0, 1) * smoothstep(1, .55, skull) * smoothstep(-.85, -.60, z)
    mid = (np.abs(x) < .10) & (limb < .3)
    zs, top = line(p, mid, -.60, 2.0)
    zb, low = line(p, mid & (z < 1.36) & (z > -.2) & (y < 1.6), -.15, 1.32, top=False)
    up = smooth_ramp(BACK, z) - np.interp(z, zs, top)
    down = (smooth_ramp(BELLY, z) - np.interp(z, zb, low)) * smoothstep(-.35, 0, z) * smoothstep(1.62, 1.25, z)
    t = np.clip((y - np.interp(z, zb, low)) / (np.interp(z, zs, top) - np.interp(z, zb, low)), 0, 1)
    move = lerp(down * smoothstep(.62, .95, y), up, smoothstep(0, 1, t))
    q = p.copy()
    q[:, 1] += move * torso * (1 - .85 * limb)
    # Width, by the fullest part of each slice.
    zw = np.linspace(-.55, 1.95, 60)
    body = (y > 1.05) & (tail < .3) & (skull < .5)
    have = np.array([np.abs(x[body & (np.abs(z - c) < .05)]).max(initial=.01) for c in zw])
    have = np.convolve(np.pad(have, 3, 'edge'), np.ones(7) / 7, 'valid')
    k = smooth_ramp(WIDE, z) / np.interp(z, zw, have)
    q[:, 0] *= lerp(1, k, torso * smoothstep(.55, 1.05, y) * (1 - .6 * limb))
    return q


def flesh(p, w):
    """The hams fill the line from tail to hock."""
    p = p.copy()
    p += near(p, (0, 1.42, 2.16), (.36, .26, .36))[:, None] * V(0, .06, 0)          # no pouch under the jaw
    for s in (-1, 1):
        p += near(p, (s * .25, .92, -.22), (.34, .52, .38))[:, None] * V(0, 0, -.22)
    return p


def supple(p, w, rest, mesh):
    """Skin over the frame: take out the folds the new pose left in it. Head, feet and tail keep theirs."""
    neck = smoothstep(.0, .25, nape(rest)) * smoothstep(1.0, .75, nape(rest))
    limb = sum(w[b] for b in w if b[:4] in ('leg3', 'feet', 'paw2', 'paw3'))
    tail = sum(w[b] for b in w if b[:4] == 'tail' and b != 'tail1')
    body = (1 - smoothstep(.0, .5, nape(rest))) * np.clip(1 - limb - tail, 0, 1)
    on = np.clip(neck + .75 * body, 0, .95)[:, None]
    for _ in range(3):
        on = np.minimum(on, .5 * on + .5 * mesh.mean(on)[:, None])
    for i in range(90):                                                       # smooth, then puff back out what smoothing shrank
        p = p + (mesh.mean(p) - p) * on * (.62 if i % 2 == 0 else -.56)
    for _ in range(14):
        p = p + (mesh.mean(p) - p) * on * .8
    under = smoothstep(.02, .20, nape(rest)) * smoothstep(1.02, .84, nape(rest)) * smoothstep(2.22, 2.02, rest[:, 1])
    throat = (under * smoothstep(.40, .15, np.abs(p[:, 0])))[:, None]
    for _ in range(140):
        p = p + (mesh.mean(p) - p) * throat * .8
    return p


def tail(p, w, mesh):
    """Round, almost even in girth, and blunt at the end."""
    a = np.array([AXIS['tail1'] + V(0, 0, .16)] + [AXIS[b] for b in ('tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tailTip')])
    s = np.interp(-p[:, 2], -a[:, 2], np.r_[0, np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))])
    centre = np.stack([np.zeros(len(p)), np.interp(-p[:, 2], -a[:, 2], a[:, 1])], 1)
    want = smooth_ramp(TAIL, s, .05)
    end = p[p[:, 2].argmin(), 2]
    u = np.clip((p[:, 2] - end) / .15, 0, 1)
    want = want * np.clip(1 - (1 - u) ** 2.2, 0, 1) ** .55
    on = (smoothstep(.10, .52, s) * smoothstep(.35, .9, sum(w[b] for b in w if b.startswith('tail'))))[:, None]
    q = p.copy()
    for _ in range(30):                                                       # the sculpt's tail is creased underneath: iron it out
        q[:, :2] = lerp(q[:, :2], mesh.mean(q)[:, :2], on)
        off = q[:, :2] - centre
        q[:, :2] = centre + off * lerp(1, (want / np.maximum(np.linalg.norm(off, axis=1), 1e-3))[:, None], on)
    root = (smoothstep(-.35, -.50, p[:, 2]) * smoothstep(-1.05, -.75, p[:, 2]) * smoothstep(1.35, 1.5, p[:, 1]))[:, None]
    for _ in range(40):
        q = q + (mesh.mean(q) - q) * root * .8
    q[:, 2] += (a[-1, 2] - end) * smoothstep(.3, 0, p[:, 2] - end)
    return q


def swell(p, w, bones, a, b, table):
    """Scale a limb about its own axis, by its place t between two points."""
    ab = b - a
    t = ((p - a) @ ab) / (ab @ ab)
    k = np.interp(t, [r[0] for r in table], [r[1] for r in table])
    c = a + np.clip(t, -.2, 1.2)[:, None] * ab
    on = np.clip(sum(w[x] for x in bones), 0, 1)
    return p + (p - c) * V(1, .35, 1) * ((k - 1) * on)[:, None]


# The foreleg from wrist to elbow: height, depth from front to back, width. Side views of real
# cats: at the elbow it is twice as deep as at the wrist, and runs on into the chest.
FORELEG = [(.14, .175, .17), (.25, .180, .17), (.40, .220, .195), (.55, .310, .245), (.70, .440, .305), (.80, .530, .350), (.95, .620, .400)]


def forelegs(p, w, mesh):
    """Draw the forelegs as long wedges: most of the extra flesh hangs behind and outside."""
    p = p.copy()
    for s, n in ((-1, 'R'), (1, 'L')):
        arm = w['paw1_' + n] + w['paw2_' + n] + w['paw3_' + n]
        own = (arm > .5) & (p[:, 0] * s > 0)
        ys = np.linspace(.14, .80, 23)
        ends = []
        for y in ys:
            q = p[own & (np.abs(p[:, 1] - y) < .035)]
            ends.append((q[:, 2].min(), q[:, 2].max(), (q[:, 0] * s).min(), (q[:, 0] * s).max()))
        back, front, inner, outer = (np.interp(p[:, 1], ys, e) for e in np.array(ends).T)
        deep, wide = smooth_ramp([r[:2] for r in FORELEG], p[:, 1], .03), smooth_ramp([(r[0], r[2]) for r in FORELEG], p[:, 1], .03)
        on = np.clip(1.25 * arm, 0, 1) * smoothstep(1.30, .98, p[:, 1]) * smoothstep(.13, .22, p[:, 1]) * (p[:, 0] * s > 0)
        for ax, lo, hi, want, share in ((2, back, front, deep, .72), (0, inner, outer, wide, .42)):
            v = p[:, ax] * (s if ax == 0 else 1)
            more = want - (hi - lo)
            new = lo - share * more + (v - lo) * want / np.maximum(hi - lo, .05)
            p[:, ax] = lerp(v, new, on) * (s if ax == 0 else 1)
    root = np.clip(sum(w[b + n] for b in ('paw1_', 'paw2_') for n in 'LR'), 0, 1) * smoothstep(.55, .75, p[:, 1]) * smoothstep(1.55, 1.25, p[:, 1])
    for _ in range(6):
        root = np.maximum(root * .98, mesh.mean(root))
    for i in range(60):                                                       # blend into the chest without wasting away
        p = p + (mesh.mean(p) - p) * np.clip(root, 0, 1)[:, None] * (.66 if i % 2 == 0 else -.62)
    for _ in range(5):
        p = p + (mesh.mean(p) - p) * np.clip(root, 0, 1)[:, None] * .7
    return p


# Edges of her side view that the user drew on pictures of her, skin only, in the bind pose: height, how far forward.
# From the throat to the foreleg she runs down and back in one slant, without a bulge on the way;
# behind, the foreleg sweeps from the belly to the wrist; below the hock the leg slants straight to the heel.
BREAST = [(0.8, 1.587), (0.882, 1.619), (0.992, 1.752), (1.135, 1.869), (1.292, 1.96), (1.4, 2.007), (1.48, 2.055)]
ELBOW = [(0.15, 1.297), (0.253, 1.299), (0.47, 1.273), (0.679, 1.241), (0.809, 1.19), (0.86, 1.15)]
HEEL = [(0.03, -0.243), (0.08, -0.256), (0.188, -0.283), (0.348, -0.315), (0.456, -0.334), (0.557, -0.336)]


def trim(p, line, on, mesh, way=1, reach=.85, wide=.42):
    """Draw an edge of the side view back to a line; what already lies behind it stays. way: 1 a front edge, -1 a rear one."""
    p = p * V(1, 1, way)
    lo, hi = line[0][0], line[-1][0]
    ys = np.linspace(lo, hi, 26)
    own = (np.abs(p[:, 0]) < wide) & (on > .5)
    edge = np.array([p[own & (np.abs(p[:, 1] - y) < .035), 2].max() for y in ys])
    edge = np.interp(p[:, 1], ys, np.convolve(np.pad(edge, 2, 'edge'), np.ones(5) / 5, 'valid'))
    back = np.minimum(way * smooth_ramp(line, p[:, 1], .02) - edge, 0)
    ends = smoothstep(lo - .06, lo + .04, p[:, 1]) * smoothstep(hi + .10, hi - .02, p[:, 1])
    p = p + V(0, 0, 1) * (back * ends * smoothstep(reach, 0, edge - p[:, 2]) * on)[:, None]
    skin = (ends * smoothstep(.53 * reach, .12 * reach, edge + back - p[:, 2]) * on)[:, None]
    for i in range(24):
        p = p + (mesh.mean(p) - p) * skin * (.62 if i % 2 == 0 else -.56)
    return p * V(1, 1, way)


def gap(p, line):
    """How far the front of her has to move to lie on the line, fading out to the sides and into the depth."""
    ys = np.linspace(line[0][0], line[-1][0], 26)
    edge = np.array([p[(np.abs(p[:, 0]) < .08) & (np.abs(p[:, 1] - y) < .04), 2].max() for y in ys])
    edge = np.interp(p[:, 1], ys, np.convolve(np.pad(edge, 1, 'edge'), np.ones(3) / 3, 'valid'))
    off = np.clip(smooth_ramp(line, p[:, 1], .02) - edge, -.2, .2)
    return off * smoothstep(.95, 1.10, p[:, 1]) * smoothstep(line[-1][0] + .02, line[-1][0] - .14, p[:, 1]) * smoothstep(.60, 0, edge - p[:, 2]) * smoothstep(.46, .05, np.abs(p[:, 0]))


# From under the chin into the breast, one bend: height, how far forward.
THROAT = [(1.575, 2.38), (1.545, 2.26), (1.495, 2.155), (1.430, 2.075), (1.355, 2.010), (1.270, 1.950), (1.185, 1.895), (1.100, 1.825), (1.020, 1.755), (.940, 1.680), (.870, 1.622)]


# Under the jaw she runs back from the chin and rounds off into the throat, as the user drew it: how far forward, height.
JAW = [(1.99, 1.375), (2.045, 1.432), (2.090, 1.468), (2.138, 1.500), (2.190, 1.530), (2.247, 1.555), (2.305, 1.572), (2.365, 1.583), (2.430, 1.590)]


def jaw(p, mesh):
    """Fill the angle between jaw and neck downwards; chin, lips and cheeks stay as they are."""
    zs, floor = np.linspace(JAW[0][0], JAW[-1][0], 28), p[:, 1].min()             # she is set on the floor only afterwards
    side = np.abs(p[:, 0])
    for n in (3, 3, 2, 2, 2, 1, 1):
        low = np.array([p[(side < .06) & (np.abs(p[:, 2] - z) < .02) & (p[:, 1] < 1.75), 1].min(initial=9) for z in zs])
        low = np.interp(zs, zs[low < 9], low[low < 9])
        low = np.interp(p[:, 2], zs, np.convolve(np.pad(low, 2, 'edge'), np.ones(5) / 5, 'valid'))
        ends = smoothstep(zs[0] - .02, zs[0] + .06, p[:, 2]) * smoothstep(zs[-1] + .02, zs[-1] - .06, p[:, 2])
        under = ends * smoothstep(.36, .06, side) * smoothstep(.20, .03, p[:, 1] - low)
        p = p + V(0, 1, 0) * (np.minimum(smooth_ramp(JAW, p[:, 2], .02) + floor - low, 0) * under)[:, None]
        for _ in range(n):
            p = p + (mesh.mean(p) - p) * (.6 * ends * smoothstep(.42, .30, side) * smoothstep(.16, .04, p[:, 1] - low) * smoothstep(2.42, 2.30, p[:, 2]))[:, None]
    return p


def bend(p, line, core, on, mesh):
    """Lay the outline between chin and breast on a curve, seen from a point `core` (height, forward) inside the neck."""
    c = curve([(0, y, z) for y, z in line], 60)[:, 1:] - np.array(core, np.float32)
    want = np.degrees(np.arctan2(c[:, 0], c[:, 1]))
    o = np.argsort(want)
    at = np.arange(want.min() - 6, want.max() + 6.1, 2.)

    def look(p):
        a, b = p[:, 1] - core[0], p[:, 2] - core[1]
        way, far = np.degrees(np.arctan2(a, b)), np.maximum(np.hypot(a, b), 1e-3)
        skin = np.abs(p[:, 0]) < .07
        now = np.array([far[skin & (np.abs(way - t) < 2.5)].max(initial=0) for t in at])
        now = np.interp(at, at[now > 0], now[now > 0])
        now = np.convolve(np.pad(now, 3, 'edge'), np.ones(7) / 7, 'valid')
        ends = smoothstep(want.min(), want.min() + 10, way) * smoothstep(want.max(), want.max() - 10, way)
        return a, b, way, far, np.interp(way, at, now), ends
    a, b, way, far, now, ends = look(p)
    on = on * smoothstep(1.30, 1.12, far / now)                                # what stands out far beyond it is a foot
    sheet = ends * on * smoothstep(.62, .40, np.abs(p[:, 0])) * smoothstep(.45, .70, far / now)
    for n in (70, 24, 12):                                                    # iron it flat, lay it on, let the sides follow
        for _ in range(n):
            p = p + (mesh.mean(p) - p) * (.7 * sheet)[:, None]
        a, b, way, far, now, ends = look(p)
        k = (np.interp(way, want[o], np.hypot(*c.T)[o]) - now).clip(-.2, .25) * ends * on * smoothstep(.58, .10, np.abs(p[:, 0])) * smoothstep(.30, .90, far / now) / far
        p = p + np.stack([0 * a, a * k, b * k], 1)
    for _ in range(6):
        p = p + (mesh.mean(p) - p) * (.7 * sheet)[:, None]
    return p


def limbs(p, w, mesh):
    # The pad behind the wrist and the point of the hock: soft under fur.
    shaft = smoothstep(.17, .28, p[:, 1]) * smoothstep(1.0, .75, p[:, 1])
    for _ in range(36):
        p = p + (mesh.mean(p) - p) * (.8 * shaft)[:, None]
    for s, n in ((-1, 'R'), (1, 'L')):
        for z, reach in ((1.44, .15), (-.20, .15)):                           # shorter toes, and an instep that runs into the leg
            foot = (p[:, 0] * s > 0) * smoothstep(.36, .20, p[:, 1]) * (np.abs(p[:, 2] - z - .1) < .6)
            p = p - V(0, 0, 1) * (foot * reach * np.maximum(p[:, 2] - z, 0))[:, None]
            slim = foot * smoothstep(.30, .16, p[:, 1])                       # a paw is barely wider than the wrist above it
            p = p - V(1, 0, 0) * (slim * (.20 if z > 1 else .12) * (p[:, 0] - s * .27))[:, None]
            p = p + near(p, (s * .27, .20, z + .13), (.15, .12, .14))[:, None] * V(0, .035, .012)
        p = swell(p, w, ['leg3_' + n], AXIS['leg3_' + n], AXIS['feet_' + n], [(-.1, 1.05), (.3, 1.22), (1, 1.20)])
    return forelegs(p, w, mesh)


def shape(source):
    """The fitted skin: points, quads, its rest pose and where the marks of the face ended up."""
    d = np.load(source)
    names, bones = list(d['names']), dict(zip(d['bones'], d['ends'].astype(float)))
    p, q = (d['p'] * SCALE).astype(np.float64), d['t']
    twin = partner(p)
    p = .5 * (p + p[twin] * V(-1, 1, 1))
    mesh = Mesh(p, q)
    w = d['w'].astype(np.float64)
    use = [i for i, b in enumerate(names) if b in JOINTS]
    bare = w[:, use].sum(1) < 1e-4
    while bare.any():                                                         # a few points of the mouth and ears hang on nothing
        m = mesh.mean(w)
        fill = bare & (m[:, use].sum(1) > 1e-6)
        w[fill] = m[fill]
        bare &= ~fill
    for _ in range(10):
        w = .5 * w + .5 * mesh.mean(w)
    rest = p
    p, by, T = hang(expression(p, mesh), w, names, bones)
    p = flesh(p, by)
    p = supple(p, by, rest, mesh)
    p = trunk(p, by, rest)
    p = supple(p, by, rest, mesh)
    p = tail(p, by, mesh)
    p = limbs(p, by, mesh)
    chest = 1 - smoothstep(.40, .66, nape(rest))
    p = trim(p, BREAST[:-2], chest, mesh)
    # Then iron throat and breast as one sheet and lay it on the line, so that no roll or step is left between them.
    front = (smoothstep(.90, 1.06, p[:, 1]) * smoothstep(1.66, 1.44, p[:, 1]) * smoothstep(1.40, 1.70, p[:, 2]) * smoothstep(.86, .58, nape(rest)))[:, None]
    for _ in range(4):
        for _ in range(40):
            p = p + (mesh.mean(p) - p) * front * .7
        p = p + V(0, 0, 1) * (gap(p, BREAST) * front[:, 0])[:, None]
    for _ in range(10):
        p = p + (mesh.mean(p) - p) * front * .7
    p = bend(p, THROAT, (1.78, 1.80), smoothstep(1.44, 1.60, p[:, 2]), mesh)
    p = jaw(p, mesh)
    under = np.maximum(*both(p, (.24, 1.60, 2.13), (.20, .17, .22)))[:, None]  # and a knot where the jaw ends
    for _ in range(30):
        p = p + (mesh.mean(p) - p) * np.minimum(1.6 * under, .8)
    part = lambda *b: np.clip(sum(by[n + s] for n in b for s in 'LR'), 0, 1)
    p = trim(p, ELBOW, np.clip(1.3 * part('paw1_', 'paw2_', 'paw3_'), 0, 1), mesh, -1, .26)
    p = trim(p, HEEL, np.clip(1.3 * part('leg2_', 'leg3_', 'feet_'), 0, 1), mesh, -1, .20)
    p[:, 1] *= 1 - .07 * smoothstep(1.50, 1.58, p[:, 2]) * smoothstep(.20, .14, p[:, 1])      # a flatter fore paw
    p = .5 * (p + p[twin] * V(-1, 1, 1))
    lift = V(0, -p[:, 1].min(), 0)
    p = p + lift
    M, t = T['Bone.004']
    face = lambda c: M @ np.array(c, float) + t + lift
    return {'p': p.astype(np.float32), 'q': q, 'rest': rest.astype(np.float32), 'face': face, 'eye': face(eye_at()), 'eyeR': REST_EYE_R * HEAD}


if __name__ == '__main__':
    import sys
    s = shape(sys.argv[1])
    r = np.linspace(0, 2 * np.pi, 25)[:-1]
    h = np.linspace(0, np.pi, 13)
    ball = np.array([(np.sin(a) * np.cos(b), np.cos(a), np.sin(a) * np.sin(b)) for a in h for b in r])
    f = np.array([(i * 24 + j, i * 24 + (j + 1) % 24, (i + 1) * 24 + (j + 1) % 24, (i + 1) * 24 + j) for i in range(12) for j in range(24)])
    eyes = np.vstack([(s['eye'] * V(k, 1, 1) + ball * s['eyeR'] * .985) / SCALE for k in (-1, 1)])
    np.savez(sys.argv[2], p=s['p'] / SCALE, t=s['q'], eye=eyes, eyet=np.vstack([f, f + len(ball)]))
    print('box', s['p'].min(0).round(3), s['p'].max(0).round(3), 'eye', s['eye'].round(4), round(s['eyeR'], 4))
