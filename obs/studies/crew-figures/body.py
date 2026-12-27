"""The body the two of them share: a real man on bones in human proportion.

The surface keeps the points, the skin weights and the hands of the figure the cabin has always
used (first-body.json.gz), so every grip and every motion still fits. Everything else is drawn
onto a real man (man.py), stood in the pose the arms hang in, with the palms facing in.

  Blender -b --factory-startup --python studies/crew-figures/body.py
"""
import gzip
import json
import os
import re
import sys
import numpy as np
sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import likeness
import man
import people
import scan
from sculpting import smoothstep, lerp, unit, relax, normals

HERE = os.path.dirname(os.path.abspath(__file__))
STEPS = 70
# As in src/obs/figure-size.js
SHOULDER, UPPER_ARM, FOREARM = (.186, 1.500), .322, .258
ELBOW, WRIST = SHOULDER[1] - UPPER_ARM, SHOULDER[1] - UPPER_ARM - FOREARM
OLD = dict(x=.207, shoulder=1.488, elbow=1.178, wrist=.934)
HAND = dict(z=-.025, scale=(1.16, 1.05, 1.08))
# height, share of the hand's turn and of its fold, the middle of the forearm there (src/obs/milo-forearm.js)
JOINTS = {'fore1': (1.050, .25, 0, (.0107, -.0287)), 'fore2': (1.000, .50, 0, (.0118, -.0160)),
          'wrist1': (.950, .75, 0, (.0107, -.0047)), 'wrist2': (.915, .90, .5, (.0115, -.0012))}
WRIST_MIDDLE = .012


def first():
    d = json.load(gzip.open(os.path.join(HERE, 'first-body.json.gz'), 'rt'))
    out = {k: np.array(v) for k, v in d.items() if k != 'bones'}
    for k, n in dict(position=3, uv=2, skinIndex=4, skinWeight=4, tattooUv=2, bruiseUv=2, index=3, inverse=3).items():
        out[k] = out[k].reshape(-1, n)
    out['bones'] = [b.replace('Milo skin ', '') for b in d['bones']]
    # Below the armpit an arm hangs on its own bones alone; a trace of the chest's pull is dropped.
    trunk_ = np.isin(out['skinIndex'], [i for i, b in enumerate(out['bones']) if b in ('body', 'chest')])
    fade = smoothstep(.90, .95, out['armRegion']) * smoothstep(1.32, 1.28, out['position'][:, 1])
    w = out['skinWeight'] * np.where(trunk_, 1 - fade[:, None], 1)
    out['skinWeight'] = w / w.sum(1, keepdims=True)
    # Round the armpit neighbours hung on the chest and on the arm outright: share them out, so that
    # the skin there gives over a few centimetres when the arm goes up.
    full = np.zeros((len(w), len(out['bones'])))
    np.add.at(full, (np.arange(len(w))[:, None], out['skinIndex']), out['skinWeight'])
    y, r = out['position'][:, 1], out['armRegion']
    pit = smoothstep(1.250, 1.285, y) * smoothstep(1.47, 1.42, y) * smoothstep(.0, .08, r) * smoothstep(1.0, .985, r) * .9
    soft = relax(full, out['index'], pit, 40)
    k = pit > 0
    top = np.argsort(-soft[k], 1)[:, :4]
    share = np.take_along_axis(soft[k], top, 1)
    out['skinIndex'], out['skinWeight'] = out['skinIndex'].copy(), out['skinWeight'].copy()
    out['skinIndex'][k], out['skinWeight'][k] = top, share / share.sum(1, keepdims=True)
    return out


class Hang:
    """From the skin's bind pose to the pose it is modelled in: standing, arms hanging, palms in.

    The bind pose is the one the skin has always had: arms 20.7 cm out, palms turned forward along
    the forearm. All grips and garments are written in it, so it stays; the joints it hangs on are
    the new ones. Every point is carried by its bones, a linear map that can be undone."""

    def __init__(self, d, side):
        turn, fold, along, dx, dy, dz = [], [], [], [], [], []
        for b in d['bones']:
            m = re.search(r'_(arm|elbow|fore\d|wrist\d|hand|finger|thumb)', b)
            k = m and m.group(1)
            t = (0, 0, 0) if k in (None, 'arm', 'elbow') else (JOINTS[k][1], JOINTS[k][2], min(1, (1.178 - JOINTS[k][0]) / .274)) if k in JOINTS else (1, 1, 1)
            turn.append(t[0]), fold.append(t[1]), along.append(t[2])
            # The forearm rolls about its own middle and leans over with the wrist, as updateForearm has it.
            leanx = leanz = 0
            if k in JOINTS:
                (mx, mz), a = JOINTS[k][3], JOINTS[k][1] * np.pi / 2
                leanx = mx - (mx * np.cos(a) + mz * np.sin(a)) - t[2] * WRIST_MIDDLE
                leanz = mz - (mz * np.cos(a) - mx * np.sin(a)) - t[2] * WRIST_MIDDLE
            dx.append(0 if k is None else SHOULDER[0] - OLD['x'] + leanx), dz.append(leanz)
            dy.append(0 if k in (None, 'arm', 'elbow') else WRIST - OLD['wrist'])
        w, i = d['skinWeight'], d['skinIndex']
        total = lambda v: (w * v).sum(1)
        turn, fold, along, dx, dy, dz = (np.array(v)[i] for v in (turn, fold, along, dx, dy, dz))
        sx, sy, sz = HAND['scale']
        c, s = np.cos(turn * side[:, None] * np.pi / 2), np.sin(turn * side[:, None] * np.pi / 2)
        x, y, z = (1 + (v - 1) * fold for v in (sx, sy, sz))
        self.a, self.b, self.c, self.d, self.sy = total(c * x), total(s * z), total(-s * x), total(c * z), total(y)
        # what is left when the point itself lies on the axis of the arm at the wrist
        self.pivot = OLD['x'] * side
        self.move = np.stack([total(dx) * side, total(dy), total(HAND['z'] * along + dz)], 1)

    def hang(self, p):
        x, z = p[:, 0] - self.pivot, p[:, 2]
        return np.stack([self.pivot + self.a * x + self.b * z, OLD['wrist'] + (p[:, 1] - OLD['wrist']) * self.sy, self.c * x + self.d * z], 1) + self.move

    def bind(self, q):
        x, y, z = (q - self.move).T
        x = x - self.pivot
        k = self.a * self.d - self.b * self.c
        return np.stack([self.pivot + (self.d * x - self.b * z) / k, OLD['wrist'] + (y - OLD['wrist']) / self.sy, (self.a * z - self.c * x) / k], 1)


def crotch(p):
    """How far the old figure's crotch is raised, to where the legs of a man of 1.82 m part."""
    return .042 * np.exp(-(p[:, 0] / .085) ** 2) * smoothstep(.62, .84, p[:, 1]) * smoothstep(1.06, .90, p[:, 1])


def build():
    d = first()
    P, f, region = d['position'], d['index'], d['armRegion']
    side = np.where(P[:, 0] < 0, -1., 1.)
    # The old skin on the new bones is where it starts; from there it is drawn onto the real man.
    q = Hang(d, side).hang(P)
    q[:, 1] += np.where(region < .5, crotch(q), 0)
    m, quads, w = man.stand()
    share = w[quads].mean(1)
    whole = man.Surface(m, quads)
    trunk = man.Surface(m, quads, share[:, [1, 2, 5, 6]].sum(1) < .5)
    arms = {s: man.Surface(m, quads, share[:, [k, k + 1]].sum(1) > .3) for s, k in ((-1, 1), (1, 5))}
    # Each thigh has a form of its own, so that the two do not run together below the crotch.
    thigh = {s: man.Surface(m, quads, share[:, [k, k + 1]].sum(1) > .3) for s, k in ((-1, 3), (1, 7))}
    # The hands, the feet in their boots and the neck inside the collar stay as they are.
    hold = np.where(region > .5, 1 - smoothstep(WRIST - .010, WRIST + .100, q[:, 1]), 0)
    move = (1 - hold) * smoothstep(.10, .18, q[:, 1]) * smoothstep(1.600, 1.575, q[:, 1])
    go = np.flatnonzero(move > 0)
    for step in range(STEPS):
        x, own = q[go], region[go] > .5
        joined = smoothstep(1.355, 1.41, x[:, 1])
        apart = smoothstep(.935, .890, x[:, 1]) * ~own
        dd, g = np.zeros(len(go)), np.zeros((len(go), 3))
        for surface, share_ in ((whole, joined), (trunk, (1 - joined) * ~own * (1 - apart)),
                                *((arms[s], (1 - joined) * own * (side[go] == s)) for s in arms), *((thigh[s], (1 - joined) * apart * (side[go] == s)) for s in thigh)):
            i = np.flatnonzero(share_ > 0)
            di, gi = surface(x[i])
            dd[i] += di * share_[i]
            g[i] += gi * share_[i][:, None]
        n = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), .2)
        last = step >= STEPS - 8
        q[go] = x - n * np.clip(dd, -.012, .012)[:, None] * (move[go] * (.95 if last else .6))[:, None]
        if not last:
            # Keep the net even while it slides over the form.
            r = relax(q, f, 1.) - q
            m_ = normals(q, f)
            r -= m_ * (r * m_).sum(1, keepdims=True) * .85
            q = q + r * (move * .45)[:, None]
    # Where arm and trunk, or thigh and trunk, part, the skin lies in one soft fold.
    x, y, z = q.T
    # (on the arm only round the armpit itself: lower down this would thin it, and the biceps under it would stand out like a ball)
    pit = np.where(region > .5, smoothstep(1.335, 1.385, y), smoothstep(1.27, 1.33, y)) * smoothstep(1.46, 1.39, y) * smoothstep(.115, .140, abs(x)) * smoothstep(.215, .190, abs(x))
    groin = smoothstep(.050, .015, abs(x)) * smoothstep(.80, .85, y) * smoothstep(1.02, .96, y)
    q = relax(q, f, np.maximum(pit * .5, groin * .6), 26)
    q = collar(q, f, region)
    # The seam between the drawn forearm and the kept hand.
    seam = np.where(region > .5, smoothstep(WRIST - .030, WRIST - .005, q[:, 1]) * smoothstep(WRIST + .085, WRIST + .045, q[:, 1]), 0)
    q = relax(q, f, seam * .5, 24)
    q, digit = fingers(d, q, f, side, region)
    return d, q, f, side, region, digit


def collar(q, f, region):
    """Round the root of the neck the body runs just inside the head's own skin, which comes out of
    the shirt there: the scan goes on down over the man's real shoulders."""
    p, tri, _ = scan.load()
    marks = likeness.on_scan(p, tri)
    p = scan.settle(people.SCULPT['milo'](likeness.warp(p, marks, likeness.solve(marks)[0]))) * .055 + [0, scan.HEAD_Y, -.009]
    n = normals(p, tri)
    near = np.flatnonzero((np.hypot(p[:, 0], p[:, 2]) < .19) & (p[:, 1] < 1.62))
    r = np.hypot(q[:, 0], q[:, 2] + .012)
    w = smoothstep(.150, .092, r) * smoothstep(1.465, 1.515, q[:, 1]) * (region < .5)
    i = np.flatnonzero(w > 0)
    k = near[((q[i][:, None] - p[near][None]) ** 2).sum(-1).argmin(1)]
    onto = q[i] - n[k] * (((q[i] - p[k]) * n[k]).sum(1) + .0025)[:, None]
    q = q.copy()
    q[i] = lerp(q[i], onto, w[i][:, None])
    return relax(q, f, smoothstep(.17, .12, r) * smoothstep(1.45, 1.50, q[:, 1]) * smoothstep(1.565, 1.545, q[:, 1]) * .4, 6)


def fingers(d, q, f, side, region):
    """Knuckles, tendons and finger ends on the kept hands, a millimetre at most, and where each point
    lies on its finger: how far along (0 at the knuckle, 1 at the tip), how far round to the back of
    the finger (1) or its pad (-1), and how far to one side. (The nails and creases are drawn from nails(), which goes by the real joints.)"""
    digit = np.zeros((len(q), 4))
    n = normals(q, f)
    out = np.zeros(len(q))
    for s, prefix in ((-1, 'L_'), (1, 'R_')):
        heads = []
        for name in ('finger0', 'finger1', 'finger2', 'finger3', 'thumb'):
            ids = [i for i, b in enumerate(d['bones']) if b.startswith(prefix + name)]
            w = np.where(np.isin(d['skinIndex'], ids), d['skinWeight'], 0).sum(1)
            k = np.flatnonzero((w > .30) & (region > .9) & (side == s))
            strong = k[w[k] > .75]
            tip = strong[np.argmin(q[strong, 1])]
            # The middle line, from slices square to the finger.
            axis = unit(q[tip] - q[k[w[k] < .5]].mean(0))
            for _ in range(3):
                t = (q[k] - q[tip]) @ axis
                cuts = np.linspace(t.min(), 0, 9)
                line = np.array([q[k[np.abs(t - c) < .006]].mean(0) if (np.abs(t - c) < .006).any() else q[tip] + axis * c for c in cuts])
                axis = unit(line[-2] - line[1])
            size = -t.min()
            along = 1 + t / size
            mid = np.stack([np.interp(t, cuts, line[:, j]) for j in range(3)], 1)
            back = np.array([s * .55, .30, .78]) if name == 'thumb' else np.array([s, 0, 0.])
            back = unit(back - axis * (back @ axis))
            across = np.cross(axis, back)
            r = q[k] - mid
            rr = np.maximum(np.linalg.norm(r - (r @ axis)[:, None] * axis, axis=1), 1e-5)
            up, over = r @ back / rr, r @ across / rr
            digit[k] = np.stack([np.clip(along, 0, 1), up, over, np.full(len(k), name == 'thumb')], 1) * (w[k] > .45)[:, None]
            joints = (.50, .80) if name != 'thumb' else (.55,)
            fat = sum(np.exp(-((along - j) / .055) ** 2) for j in joints)
            # Only on the back: the pads and the sides are what the grips were fitted with.
            bump = .0011 * fat * smoothstep(.05, .55, up)
            # The back of the tip is flat, for the nail.
            end = smoothstep(.80, .92, along)
            bump -= end * .0013 * np.clip(up, 0, 1) ** 2
            out[k] += bump * smoothstep(.30, .70, w[k])
            heads.append((line[0], w))
            if name != 'thumb':
                # Knuckle, and the cord that runs from it over the back of the hand.
                c = line[0] + np.array([s * .006, .004, 0])
                hand = np.flatnonzero((region > .9) & (side == s) & (q[:, 1] < WRIST + .01))
                v = q[hand] - c
                faces = np.clip(n[hand, 0] * s, 0, 1)
                out[hand] += .0016 * np.exp(-(v[:, 1] / .009) ** 2 - (v[:, 2] / .0075) ** 2) * faces
                root = np.array([c[0], WRIST - .012, lerp(-.026, c[2], .35)])
                g = np.clip((q[hand, 1] - c[1]) / (root[1] - c[1]), 0, 1)
                z = lerp(c[2], root[2], g)
                out[hand] += .0010 * np.exp(-((q[hand, 2] - z) / .0032) ** 2) * faces * smoothstep(0, .15, g) * smoothstep(1, .7, g)
                out[hand] -= .0007 * np.exp(-((q[hand, 2] - z - .008) / .004) ** 2) * faces * smoothstep(0, .15, g) * smoothstep(1, .6, g)
    return q + n * np.clip(out, -.0018, .0022)[:, None], digit


# Knuckle, middle joint, end joint and tip of each finger, little finger first, and root, knuckle, end joint and tip of
# the thumb, on the right hand as the cabin has it: x to the thumb, -y along the fingers, z to the back of the hand
# (HAND_JOINTS in src/obs/held-hand.js).
HAND_JOINTS = np.array([
    [[-.0400, -.0900, .0070], [-.0468, -.1275, .0000], [-.0503, -.1420, -.0070], [-.0530, -.1560, -.0110]],
    [[-.0230, -.0940, .0090], [-.0257, -.1400, .0090], [-.0279, -.1620, .0015], [-.0287, -.1830, -.0030]],
    [[-.0075, -.0955, .0085], [-.0053, -.1435, .0088], [-.0038, -.1690, .0045], [-.0040, -.1940, -.0003]],
    [[.0105, -.0940, .0070], [.0183, -.1405, -.0015], [.0228, -.1640, -.0085], [.0250, -.1870, -.0115]],
    [[.0180, -.0420, -.0100], [.0385, -.0800, -.0210], [.0465, -.1090, -.0300], [.0492, -.1340, -.0350]]])


def nails(d, p, side, region):
    """Where each point lies on its finger, for the nails and creases to be drawn from: how far along (middle joint
    .5, end joint .8, tip 1), how far round to the back (1) or the pad (-1), and how far to the side of the middle
    line, 1 being the edge of the finger's end. The last is a plain distance, so that a nail keeps its shape across
    the facets."""
    digit = np.zeros((len(p), 4))
    ids = [i for i, b in enumerate(d['bones']) if re.search('finger|thumb', b)]
    w = np.where(np.isin(d['skinIndex'], ids), d['skinWeight'], 0).sum(1)
    for s in (-1, 1):
        k = np.flatnonzero((w > .45) & (region > .9) & (side == s))
        at = (p[k] - [s * .207, .934, 0]) * [-s, 1, 1]
        found = []
        for i, line in enumerate(HAND_JOINTS):
            a, way = line[:-1], np.diff(line, axis=0)
            size = np.linalg.norm(way, axis=1)
            axis = way / size[:, None]
            t = np.stack([(at - a[j]) @ axis[j] / size[j] for j in range(3)], 1)
            on = np.stack([a[j] + np.clip(t[:, j], 0, 1)[:, None] * way[j] for j in range(3)], 1)
            far = np.linalg.norm(at[:, None] - on, axis=2)
            near = far.argmin(1)
            r = at - on[np.arange(len(at)), near]
            back = np.array([.78, .30, .55]) if i == 4 else np.array([0, 0, 1.])
            back = unit(back - axis[2] * (back @ axis[2]))
            across = np.cross(axis[2], back)
            aside = (at - a[2]) @ across
            along = np.clip(t, 0, 1) @ [.5, .3, .2]
            up = r @ back / np.maximum(np.hypot(r @ back, r @ across), 1e-5)
            found.append((far.min(1), along, up, aside))
        nearest = np.argmin([v[0] for v in found], 0)
        for i, (_, along, up, aside) in enumerate(found):
            own = nearest == i
            end = own & (along > .86) & (along < .96)
            width = np.abs(aside[end]).max()
            digit[k[own]] = np.stack([along, up, np.clip(aside / width, -2, 2), np.full(len(k), i == 4)], 1)[own]
    return digit


def lean(q, f, region):
    """Curtis is the slighter of the two: a few millimetres less muscle everywhere but on the bones."""
    n = normals(q, f)
    y = q[:, 1]
    arm_ = np.where(region > .5, smoothstep(WRIST + .02, WRIST + .10, y), 0)
    less = arm_ * lerp(.0035, .0058, smoothstep(ELBOW, 1.36, y)) + (region <= .5) * .006 * smoothstep(1.50, 1.42, y) * smoothstep(.5, .7, y)
    bone = np.exp(-((y - ELBOW) / .035) ** 2)
    return -n * (less * (1 - .6 * bone))[:, None]




# Where the forearm's turn sets in below the elbow, where it is in full swing, how much of it the skin has there and
# how fast it grows (per metre): from there to the wrist it runs evenly.
TURN = dict(top=1.135, even=1.036, share=.325, slope=5.3)


def turning(y):
    """The share of the hand's turn that the skin of the forearm takes at a height, coming in gently."""
    span = TURN['top'] - TURN['even']
    u = np.clip((TURN['top'] - y) / span, 0, 1)
    return TURN['share'] * (3 * u ** 2 - 2 * u ** 3) + TURN['slope'] * span * (u ** 3 - u ** 2)


def ease_turn(d, y, region, side):
    """Hang the upper forearm between elbow and turning joints by that share. Set in within two centimetres, the turn
    folds the skin over into a step, and the arm looks bent in its middle."""
    new = smoothstep(TURN['even'] - .006, TURN['even'] + .014, y) * smoothstep(.90, .95, region) * (y < 1.16)
    share = turning(y)
    for s, letter in ((-1, 'L_'), (1, 'R_')):
        elbow, fore1, fore2 = (d['bones'].index(letter + b) for b in ('elbow', 'fore1', 'fore2'))
        for i in np.flatnonzero((new > 0) & (side == s)):
            w = np.zeros(len(d['bones']))
            np.add.at(w, d['skinIndex'][i], d['skinWeight'][i])
            below = [k for k, b in enumerate(d['bones']) if re.match(letter + r'(elbow|fore\d|wrist\d)$', b)]
            held, t = w[below].sum(), share[i]
            w[below] *= 1 - new[i]
            first, second = (t / .25, 0) if t <= .25 else (2 - t / .25, t / .25 - 1)
            for k, v in ((elbow, 1 - first - second), (fore1, first), (fore2, second)):
                w[k] += held * new[i] * v
            top = np.argsort(-w)[:4]
            d['skinIndex'][i], d['skinWeight'][i] = top, w[top] / w[top].sum()


def write(path):
    """The file the cabin loads: the body in its bind pose."""
    d, q, f, side, region, digit = build()
    # Round the elbow (milo-elbow.js: heights 1.095 to 1.275) the skin goes with the arm alone, wherever on it a
    # point came from: the chest has no share there, and the forearm's turning part only what ease_turn gives it.
    y = q[:, 1]
    named = lambda pattern: np.isin(d['skinIndex'], [i for i, b in enumerate(d['bones']) if re.search(pattern, b)])
    for pattern, bone, share in ((r'_(fore|wrist)\d', 'elbow', smoothstep(1.080, 1.094, y) * (region > .5)), (r'^(body|chest)$', 'arm', smoothstep(1.288, 1.276, y) * (region > .95))):
        stray = named(pattern)
        for s, letter in ((-1, 'L_'), (1, 'R_')):
            to = d['bones'].index(letter + bone)
            for i in np.flatnonzero((share > 0) & (side == s) & (stray & (d['skinWeight'] > 0)).any(1)):
                j, w = d['skinIndex'][i], d['skinWeight'][i]
                given = np.where(stray[i], w * share[i], 0)
                k = np.flatnonzero(j == to)
                k = k[0] if len(k) else np.argmin(w)
                if j[k] != to:
                    given[k], j[k] = w[k], to
                w[:] = w - given
                w[k] += given.sum()
    ease_turn(d, y, region, side)
    turn = Hang(d, side)
    n = normals(q, f)
    m = np.zeros((len(q), 3, 3))
    m[:, 0, 0], m[:, 0, 2], m[:, 2, 0], m[:, 2, 2], m[:, 1, 1] = turn.a, turn.b, turn.c, turn.d, turn.sy
    bound = unit(np.linalg.solve(m, n[..., None])[..., 0])
    p = turn.bind(q)
    digit = nails(d, p, side, region)
    slight = turn.bind(q + lean(q, f, region)) - p
    # Blood under the thin skin of knuckles, elbows and finger ends; the palm is another colour again.
    hand = (region > .9) * smoothstep(WRIST + .02, WRIST - .03, q[:, 1])
    palm = hand * smoothstep(-.10, .55, -n[:, 0] * side)
    along, up = digit[:, 0], digit[:, 1]
    red = np.maximum.reduce([.9 * smoothstep(.80, 1, along), .8 * np.exp(-((along - .50) / .07) ** 2) * np.clip(up, 0, 1) * (along > 0), .6 * np.exp(-((along - .80) / .05) ** 2) * np.clip(up, 0, 1),
                             .55 * palm, .8 * np.exp(-((q[:, 1] - ELBOW) / .030) ** 2 - ((q[:, 2] + .094) / .016) ** 2) * (region > .9),
                             .7 * hand * (along < .12) * (along > 0) * np.clip(up, 0, 1)])
    # (the shoulder joint itself is taken up to its new height, so that no skin stretches round the elbow)
    bones = [dict(name=name, target=[round(float(v), 5) + 0. for v in (-at[0], SHOULDER[1] if name.endswith('_arm') else -at[1], -at[2])]) for name, at in zip(d['bones'], d['inverse'])]
    flat = lambda a, k: [round(float(v), k) + 0. for v in np.asarray(a).ravel()]
    out = dict(source='studies/crew-figures/body.py', bones=bones, positions=flat(p, 5), normals=flat(bound, 3), uvs=flat(d['uv'], 4), indices=[int(v) for v in f.ravel()],
               joints=[int(v) for v in d['skinIndex'].ravel()], weights=flat(d['skinWeight'], 4), armRegions=flat(region, 3),
               lean=[int(v) for v in np.round(slight * 1e5).ravel()], digits=flat(digit[:, :3], 4), tones=flat(np.stack([red, palm, digit[:, 3]], 1), 2),
               tattooUvs=flat(d['tattooUv'], 4), tattooMasks=flat(d['tattooMask'], 3), bruiseUvs=flat(d['bruiseUv'], 3), bruiseMasks=flat(d['bruiseMask'], 3))
    json.dump(out, open(path, 'w'), separators=(',', ':'))
    print('>> body', len(p), 'points', os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    write(os.path.join(HERE, '../../public/assets/obs/milo/body.json'))
