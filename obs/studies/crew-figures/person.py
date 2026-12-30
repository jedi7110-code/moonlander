"""Milo's face from a whole person: the head of "Nobody" at thirty-four, brought to Milo's measures.

The head, its skin and its lids come from https://github.com/EddizEge/nobody (MIT, see NOTICE.md), taken out by
nobody/head.mjs and nobody/bake. It is a man who does not exist, measured down to the pores. His points are carried to
what was agreed for Milo: how wide the eyes are, how far apart, the line of the lids, the profile, the width of nose and
mouth. Everything between those places stays his, which is why it looks alive.

Units are the scan's (1 = 55 mm, x to his left from MID, y up, z forward), as everywhere here.
"""
import heapq
import json
import os
import numpy as np
import people
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scan import MID
from sculpting import smoothstep, lerp, unit, normals

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get('NOBODY', os.path.join(HERE, 'nobody'))
MM = 1 / 52.47                                           # his millimetres in our units
# Turn (a nod, degrees) and place that lay his face on Milo's.
NOD, PLACE = -.88, None

# The eyes by the book (measures.NORMS; the user, 2026-12-29: "is the eyeball not too small?"). The corners, out from the
# middle and up: 32 mm between the inner ones, 90 between the outer, the outer hardly higher (0.3 mm: with 1.6 they
# slanted up more than on the covers, the user, 2026-12-29). Before, the opening was
# 32.7 mm long where the books give 29 seen from the front, and no eyeball fills that.
# They stand 3 mm lower in the face than they did, the brows and the ridge under them with them (the user, 2026-12-29:
# "the height of the eyes some millimetres down"; on the covers the eyes lie nearer the base of the nose and the brow
# close over them). The head is still laid, and cheekbones, jaw and forehead are still counted, from where they stood: LEVEL.
LEVEL, DROP = 1.7476, 3.0
INNER, OUTER = (.306, 1.7446 - DROP * MM), (.858, 1.7506 - DROP * MM)
EYE = (INNER[1] + OUTER[1]) / 2
LIDS = {1: dict(height=.1029, skew=.90, round=1.06), -1: dict(height=-.0648, skew=1.28, round=.70)}     # upper and lower margin over the line of the corners
PUPIL = .527, 1.6                                        # where the pupil stands between the corners, and millimetres above their line
BALL, IRIS = 25.2, 11.8                                  # millimetres across: a grown eye is 24, its iris 11.7 (drawn a twentieth larger)
HERTEL = 14.6                                            # the top of the cornea before the outer rim of the socket, millimetres: men measure 16.5 +- 2.6, his eyes lie deep
LID = 1.1                                                # how thick the edge of a lid lies on the ball
# Where his named places go: out from the middle, up; None leaves that measure his own. Last, forward in millimetres.
PLACES = {
    'n': (0, 1.925, 0), 'prn': (0, 1.135, 0), 'sn': (0, .820, 0),
    'al': (.300, 1.075, 0), 'ls': (0, .600, 0), 'sto': (0, .490, 0), 'li': (0, .372, 0), 'ch': (.485, .505, 0),
    'sl': (0, .150, 0), 'pg': (0, -.045, 0), 'gn': (0, -.270, 0),
}
# What makes him the man on the covers and in the family pictures (the user, 2026-12-28: "he has drifted away from them"),
# seen from the covers' own angle (nobody/cover.py): lean cheeks, a square chin, a jaw with an edge, brows low over the
# eyes, ears of a common length. Out, up, forward in millimetres.
COVER = {
    'k_sba': (-2.8, 4.3, 0), 'k_obi': (-2.6, 3.4, 0), 'k_arka_alt': (-3.0, 2.5, 0), 'k_sa': (-3.0, -.5, 0),
    'elmacik_alti': (-3.6, 0, -2.0), 'yanak_alt': (-3.4, 0, -1.8), 'nlo_alt': (-.6, 0, -.6), 'masseter': (-1.6, 0, 0), 'marionet': (0, 0, -.4),
    'go': (1.6, -2.2, .6), 'cene_kenar': (2.4, -1.4, 1.2), 'cene_yan': (2.0, -.4, 1.2), 'cene_yumru': (2.6, -1.4, .8), 'gerdan_onu': (3.4, -1.6, .6), 'gerdan': (1.0, .8, 0),
    'pg': (0, -1.0, .4), 'gn': (0, -2.4, .4), 'me': (0, -2.4, 0), 'cenealti': (0, .6, 0),
    'kas_ic': (0, -1.2, .4), 'kas_orta': (0, -2.6, 1.5), 'kas_tepe': (0, -3.2, 1.7), 'kas_dis': (-.8, -1.4, 1.0), 'ch': (.6, 1.3, 0),
    # a narrower skull (the user, the same evening): from the temples up and back, the ears with it
    # (5 mm a side was taken off its upper half and only 2.5 mm off its height, and the user, 2026-12-29: "isn't the crown
    # drawn out like a conehead's?" The side of the crown has 3.6 mm of that back and the widest place 2 mm: 80 mm over
    # the eyes the head is 134 mm broad where it was 128, and 48 mm over them 147 where it was 144. The greatest
    # breadth, which is taken lower, over the ears, stays 149 mm, and the top stays where it was.)
    'eu': (-3.0, 0, 0), 'yan_tepe': (-1.4, -.5, 0), 'ft': (-4.4, 0, 0), 'sakak_cukuru': (-2.2, 0, 0), 'sac_sakak': (-3.4, 0, 0), 'alin_yumrusu': (-2.2, 0, 0), 'dis_kenar': (-1.6, 0, 0), 'zy': (-2.4, 0, 0),
    'k_pa': (-3.0, 0, -2.4), 'k_t': (-2.6, 0, 0), 'kulak_onu': (-2.6, 0, 0), 'mastoid': (-2.6, 0, 0), 'k_skafa': (-3.0, 0, 0), 'ense_yan': (-3.6, 0, 0),
}
# Towards the head the user chose as the direction (2026-12-28, late: "the last one has something Eastern European and a
# little Asian in it"), by proportions measured off its pictures at an equal height of head: eyes set deep under the brow,
# the root of the nose high, the hollow over the lids, a longer lower face, ears lower. The crown stays nearly where it was: he is 1.82 m. Comes on top of COVER.
# (The brows go down the 3 mm of the eyes, DROP, and their tails 1 mm only: the user, 2026-12-29, "raise the ends of the
# brows a little"; the skin over the lids follows the lids.)
DEEP = 0.                                                # (the eyes were set back 2.9 mm for a while: deeper than men's are)
GOAL = {
    **{k: (0, 0, DEEP) for k in ('ex', 'ps', 'pi', 'ust_dis', 'alt_dis')}, 'en': (0, 0, DEEP - 1.6), 'ust_ic': (0, 0, DEEP - .6), 'alt_ic': (0, 0, DEEP - .6),
    'kapak_oluk': (0, -1.2, DEEP - .6), 'sarkik_kapak': (0, -.9, DEEP - .4), 'torba': (0, 0, -.6), 'gozyasi_oluk': (0, 0, -.4),
    'n': (0, 0, -2.6), 'g': (0, -3.1, .2), 'burun_koku': (-1.0, 0, -.8), 'kas_ic': (0, -7.4, .8), 'kas_orta': (0, -7.4, 1.2), 'kas_tepe': (0, -6.1, 1.2), 'kas_dis': (0, -3.3, .6), 'goz_cukuru_ust': (0, -6.2, .5),
    'elmacik': (0, 1.8, 0),                              # (the cheekbone is not to come down with the eyes)
    'filtrum': (0, -2.4, -.6), 'cph': (0, -3.0, -1.2), 'ls': (0, -3.2, -1.4), 'sto': (0, -3.2, -1.0), 'li': (0, -3.4, .2), 'ch': (-4.9, -4.3, .4), 'ust_dudak_orta': (-1.0, -3.2, -.9), 'alt_dudak_orta': (-1.0, -3.4, 0), 'sl': (0, -1.2, -1.9),
    # (the chin 3 mm shorter than this head had it, the fold over it 1 mm higher: the user, 2026-12-29, "the chin seems long too:
    # some millimetres shorter". Nose root to chin is then 124 mm, which is what Farkas gives for such men.)
    'pg': (0, -5.4, -.2), 'gn': (0, -6.8, .4), 'me': (0, -6.6, 1.2), 'cene_yumru': (-.6, -5.8, 0), 'cene_yan': (-1.4, -4.8, .2), 'gerdan_onu': (-1.6, -5.8, .4), 'gerdan': (-3.0, -4.4, 0), 'cene_kenar': (-4.4, -2.4, 0), 'marionet': (-1.2, -3.0, 0),
    'nlo_alt': (-.8, -2.0, 0), 'cenealti': (0, -5.0, 0), 'go': (-1.4, 4.6, 3.5), 'yanak_alt': (-.8, -1.0, 0),
    'v': (0, -3.0, 0), 'bregma': (0, -1.6, 0), 'tepe_arka': (0, -5.0, 1.0), 'tac': (0, -5.4, 4.0), 'lambda': (0, -2.4, 5.5), 'op': (0, 0, 6.0), 'inion': (0, 0, 4.0), 'tr': (0, -1.6, 0), 'yan_tepe': (0, -3.0, 0), 'eu': (0, -2.0, 0),
    **{k: (0, -8.0, 0) for k in ('k_sa', 'k_pa', 'k_sba', 'k_obi', 'k_t', 'k_skafa', 'k_arka_alt', 'k_arka_ust', 'k_kok', 'k_konka', 'k_obs')}, 'kulak_onu': (0, -3.0, 0), 'mastoid': (0, -4.0, 0),
}
# Bones under the skin: where (out, up, ahead of the eye), how far it reaches, which way it stands out. Millimetres.
# (The body of the cheekbone is set back, not out: the user, 2026-12-29, "it stands out too far, some millimetres back".)
BONES = [
    ((26, 14, 13), (19, 6, 14), (0, 0, 2.1)), ((47, 12.5, 4), (9, 6, 12), (.3, 0, .9)), ((0, 21, 18), (9, 7, 12), (0, 0, 1.2)),
    ((53, -17, -4), (15, 10, 14), (0, 0, -2.2)), ((68, -20, -48), (14, 13, 26), (.5, 0, 0)), ((56, -47, -18), (15, 17, 20), (-.5, 0, -.2)),
]
# The hollow of the temple, behind the outer rim of the socket and over the cheekbone's arch (the user, 2026-12-29: "it
# bothers me that the temples have no hollow"). The skin there bulged 2 to 3 mm over a straight edge laid from that rim
# to the side of the head. Physicians grade temples from rounded through flat to hollow (Carruthers et al. 2016), and
# the rounded grade was added for Asian patients: white subjects begin at flat. No one gives a depth in millimetres for
# healthy men, so his is set between flat and the first hollow grade, a lean man of 34: 1 to 2 mm under that edge.
# Its middle (out, up, ahead of the eye), how far it reaches forward, back, up and down, and how deep. Millimetres.
TEMPLE = ((63, 14, -36), (9, 24, 20, 13), 5.0)
EVEN = .22                                               # how much of his own lopsidedness stays
FORM = 'milo-form.npz'                                   # whose build is followed (curtis_head.py has another)


def _load():
    z, m = np.load(os.path.join(DATA, 'head.npz')), json.load(open(os.path.join(DATA, 'places.json')))
    return dict(m, open=z['open'].astype(float) * 1000, uv=z['uv'] / 65535., f=z['f'].astype(int), part=z['part'], jaw=z['jaw'] / 255., one=z['one'].astype(int), brow=z['brow'] / 255.)


def sheets(*names):
    """The skin's sheets, rows from the bottom up: melanin, blood, oxygen, slopes in mm to the mm, and so on."""
    z = np.load(os.path.join(DATA, 'skin.npz'))
    span = json.loads(str(z['span']))
    back = lambda v, lo, hi, g: lo + (hi - lo) * (v.astype(np.float32) / 255) ** (1 / g)
    return [back(z[n], *span[n]) for n in names]


def margin(t, half):
    """The agreed line of a lid, over the line between the corners; t from the nose outwards."""
    k = LIDS[1 if half > 0 else -1]
    u = np.clip(t, 0, 1) ** k['skew']
    return k['height'] * (4 * u * (1 - u)) ** k['round']


def _rbf(c, d, soft):
    n, P = len(c), np.c_[np.ones(len(c)), c]
    K = np.linalg.norm(c[:, None] - c[None], axis=2)
    w = np.linalg.solve(np.block([[-K - soft * np.eye(n), P], [P.T, np.zeros((4, 4))]]), np.vstack([d, np.zeros((4, 3))]))

    def field(p):
        out = np.empty((len(p), 3))
        for a in range(0, len(p), 20000):
            q = p[a:a + 20000]
            out[a:a + 20000] = -np.linalg.norm(q[:, None] - c[None], axis=2) @ w[:-4] + np.c_[np.ones(len(q)), q] @ w[-4:]
        return out
    return field


class Person:
    def __init__(self):
        d = _load()
        self.uv, self.f, self.part, self.jaw, self.one, self.names = d['uv'], d['f'], d['part'], d['jaw'], d['one'], d['BOLGELER']
        a = np.radians(NOD)
        turn = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
        # The eyes and the root of the nose say where the face stands.
        eyes = np.mean([d['open'][d['nokta'][n]] for n in ('en_L', 'en_R', 'ex_L', 'ex_R')], 0)
        there = np.array([MID, LEVEL, 1.700])
        self.lay = lay = lambda p: ((p - eyes) @ turn.T) * MM + there
        P = lay(d['open'])
        at = {n: P[i] for n, i in d['nokta'].items()}
        self.at, self.places, self.brow = at, d['nokta'], d['brow']
        A, B = [], []

        def mark(here, to):
            A.append(here)
            B.append(to)
        for name, (u, y, ahead) in PLACES.items():
            for s, e in (((0, ''),) if name in at else ((1, '_L'), (-1, '_R'))):
                p = at[name + e]
                x = MID + s * u if s else MID
                mark(p, np.array([lerp(x, p[0], EVEN * (1 if s == 0 else .5)), lerp(y, p[1], 0 if s == 0 else .12), p[2] + ahead * MM]))
        for s, e in ((1, 'L'), (-1, 'R')):
            for half, name in ((1, 'kapak_ust_on_'), (-1, 'kapak_alt_on_')):
                row, wet = P[np.array(d['egri'][name + e])], P[np.array(d['egri'][name.replace('_on_', '_arka_') + e])]
                if abs(row[0, 0] - MID) > abs(row[-1, 0] - MID):
                    row, wet = row[::-1], wet[::-1]
                t = np.clip((np.abs(row[:, 0] - MID) - abs(row[0, 0] - MID)) / (abs(row[-1, 0] - MID) - abs(row[0, 0] - MID)), 0, 1)
                for j in range(0, len(row), 6):
                    x, y = lerp(INNER[0], OUTER[0], t[j]), lerp(INNER[1], OUTER[1], t[j]) + margin(t[j], half)
                    to = np.array([MID + s * x, y, row[j, 2]])
                    mark(row[j], to)
                    mark(wet[j], wet[j] + to - row[j])       # the wet edge behind goes with it, or a red band shows
        still = [at[n + e] for n in ('eu', 'zy', 'go', 'masseter', 'mastoid', 'kulak_onu', 'boyun_yan', 'ft') for e in ('_L', '_R')] + [at[n] for n in ('v', 'op', 'met', 'supg', 'tiroid', 'krikoid', 'ense_cukuru', 'tac')]
        for p in still:
            mark(p, p)
        for s, e in ((1, '_L'), (-1, '_R')):             # ears nearer to the head
            for name, closer in (('k_sa', 6.5), ('k_pa', 8.0), ('k_sba', 3.0), ('k_skafa', 6.5), ('k_arka_alt', 6.0), ('k_t', 1.0)):
                p = at[name + e]
                mark(p, p - [s * closer * MM, 0, 0])
        A, B = np.array(A), np.array(B)
        _, first = np.unique(np.round(A, 5), axis=0, return_index=True)
        self.carry = carry = _rbf(A[first], (B - A)[first], .003)
        self.moved = np.linalg.norm(B - A, axis=1).max() / MM
        self.open = P + carry(P)
        self.one_ = np.unique(self.one, return_inverse=True)[1]
        self.curve = {n: np.array(i) for n, i in d['egri'].items()}
        self._likeness()
        self._cover()
        self._nose()
        self._unfrown()
        self._young()
        self._bones()
        self._lips()
        self._even()
        self._balls()
        self._eyes()
        self.shut = self.open.copy()
        for e in 'LR':
            self._close(e)

    def where(self, name):
        return self.open[self.places[name]]

    def _far(self, start, reach):
        """How far each point lies from the points `start`, along the skin."""
        n, g = self.one_.max() + 1, self.one_[self.f]
        if not hasattr(self, '_near'):
            e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
            p = np.zeros((n, 3))
            p[self.one_] = self.open
            at = np.vstack([p[self.one_[self.curve['kapak_ust_on_' + k]]] for k in 'LR'])
            close = np.min([((p - c) ** 2).sum(1) for c in at[::8]], 0) < .75 ** 2
            self._near = {}
            for a, b in e[close[e].all(1)]:
                l = float(np.linalg.norm(p[a] - p[b]))
                self._near.setdefault(a, []).append((b, l))
                self._near.setdefault(b, []).append((a, l))
        far = np.full(n, np.inf)
        heap = [(0., int(i)) for i in self.one_[start]]
        for _, i in heap:
            far[i] = 0
        while heap:
            d, i = heapq.heappop(heap)
            if d > far[i] or d > reach:
                continue
            for j, l in self._near.get(i, ()):
                if d + l < far[j]:
                    far[j] = d + l
                    heapq.heappush(heap, (d + l, int(j)))
        return far[self.one_]

    def _close(self, e, reach=.250):
        """The upper lid drawn down over the ball: what lay folded under the brow comes out and lies smooth."""
        c, r = self.eyes[e]
        p, s = self.open, np.sign(self.eyes[e][0][0] - MID)
        up, low = self._far(self.curve['kapak_ust_on_' + e], reach * 1.15), self._far(self.curve['kapak_alt_on_' + e], reach * 1.15)
        inside = np.array([n == 'kapakici' for n in self.names])[self.part]

        def line(name, j):
            q = p[self.curve[name + e]]
            o = np.argsort(q[:, 0])
            return lambda x: np.interp(x, q[o, 0], q[o, j])
        top, topz, base = line('kapak_ust_on_', 1), line('kapak_ust_on_', 2), line('kapak_alt_on_', 1)
        ends = np.sort(p[self.curve['kapak_ust_on_' + e]][[0, -1], 0])
        # (it comes down a little over the lower lid's edge; beyond the corners the skin only follows)
        down = lambda x: np.maximum(top(x) - base(x) + .30 * MM * np.minimum(1, (top(x) - base(x)) / (.6 * MM)), 0) * np.exp(-(np.maximum(np.maximum(ends[0] - x, x - ends[1]), 0) / (3.2 * MM)) ** 2)
        out = self.shut
        lid = 1.15 * MM
        i = np.flatnonzero((up < low) & (up < reach) & ~inside)
        x = p[i, 0]
        # Where the moving skin is held, under the brow, and how high that is over each place of the edge.
        rim = np.flatnonzero((np.abs(up - reach) < .02) & (up < low) & ~inside & (p[:, 1] > c[1]))
        o = np.argsort(p[rim, 0])
        k = np.arange(-4, 5)
        smooth = lambda v: np.convolve(np.pad(v, 12, 'edge'), np.ones(25) / 25, 'valid')
        hy = lambda x: np.interp(x, p[rim][o, 0], smooth(p[rim][o, 1]))
        t = up[i] / reach
        shift = down(x)
        y0 = top(x) - shift
        y = np.where(shift > 1e-6, lerp(y0, np.maximum(hy(x), p[i, 1]), t), p[i, 1])
        go = smoothstep(.7 * MM, 3.2 * MM, shift)         # (near the corners it is drawn along; between them it comes out of its fold)
        y = lerp(p[i, 1] - shift * (1 - smoothstep(0, 1., t)), lerp(y, p[i, 1], smoothstep(.62, 1., t)), go)
        room = (r + lid) ** 2 - (x - c[0]) ** 2 - (y - c[1]) ** 2
        ball = np.where(room > 0, c[2] + np.sqrt(np.maximum(room, 0)), -9)
        z = np.maximum(ball, lerp(topz(x) - .4 * MM, p[i, 2], smoothstep(.0, 1., t)))
        z = lerp(p[i, 2], lerp(z, p[i, 2], smoothstep(.70, 1., t)), go)
        out[i, 1], out[i, 2] = y, z
        # Lay it smooth, off the ball.
        n, g = self.one_.max() + 1, self.one_[self.f]
        q = np.zeros((n, 3))
        q[self.one_] = out
        w = np.zeros(n)
        w[self.one_[i]] = smoothstep(1.02, .80, t) * smoothstep(0, .06, t) * smoothstep(.02 * MM, .6 * MM, shift)
        moving = np.flatnonzero(w > 0)
        near = [np.array([b for b, _ in self._near[a]]) for a in moving]
        flat, first = np.concatenate(near), np.repeat(np.arange(len(moving)), [len(v) for v in near])
        many = np.bincount(first)[:, None]
        for _ in range(60):
            m = np.stack([np.bincount(first, q[flat, a]) for a in range(3)], 1) / many
            q[moving] += (m - q[moving]) * .55 * w[moving, None]
            v = q[moving] - c
            d = np.linalg.norm(v, axis=1)
            q[moving] = c + v * np.maximum(1, (r + lid) / d)[:, None]
        out[i] = q[self.one_[i]]
        # The wet lining goes with the edge it hangs from, behind it.
        back = np.flatnonzero(inside & (np.minimum(up, low) < reach) & (p[:, 1] - (top(p[:, 0]) + base(p[:, 0])) / 2 > 0) & (np.sign(p[:, 0] - MID) == s))
        dx = down(p[back, 0])
        edge = self.curve['kapak_ust_on_' + e]
        after = out[edge] - p[edge]
        o = np.argsort(p[edge, 0])
        out[back, 1] += np.interp(p[back, 0], p[edge][o, 0], after[o, 1])
        out[back, 2] += np.interp(p[back, 0], p[edge][o, 0], after[o, 2])
        v = out[back] - c
        d = np.linalg.norm(v, axis=1)
        out[back] = c + v * np.maximum(1, (r + .15 * MM) / d)[:, None]

    def _likeness(self, how=.86):
        """Milo's build under this man's skin. The form agreed for Milo (nobody/milo-form.npz: a long face, a narrow
        straight nose, a lean cheek) is followed as far as it is broad; whatever is smaller than that, folds, lids,
        the wings of the nose, the lines of the lips, stays as it grew. Without it he is another man (the user,
        2026-12-28: "he has become a Russian")."""
        z = np.load(os.path.join(DATA, FORM))
        form = BVHTree.FromPolygons([tuple(p) for p in z['p'].astype(float)], [tuple(int(i) for i in t) for t in z['f']])
        n = self.one_.max() + 1
        g = self.one_[self.f]
        outer = np.zeros(n, bool)
        outer[self.one_[~np.isin(self.part, [self.names.index(k) for k in ('agizici', 'burunici', 'kapakici', 'kulak', 'govde')])]] = True
        near = lambda a, b, r: np.exp(-(np.maximum((a ** 2).sum(1)[:, None] + (b ** 2).sum(1)[None] - 2 * a @ b.T, 0)) / r[None] ** 2)
        for wide, fine in ((.32, .16), (.22, .11), (.16, .075), (.16, .06)):   # in units of 55 mm; the second for the nose, whose whole width is one patch
            p = np.zeros((n, 3))
            p[self.one_] = self.open
            nrm = normals(p, g)
            u, y, zz = np.abs(p[:, 0] - MID), p[:, 1], p[:, 2]
            on = lambda q: np.exp(-((np.abs(q[:, 0] - MID) / .40) ** 4 + ((q[:, 1] - 1.35) / .52) ** 4)) * smoothstep(1.6, 1.9, q[:, 2])
            face = outer & ~((u < .44) & (np.abs(y - .98) < .17) & (zz > 1.8)) & (zz > .45) & (y > -.70) & (y < 3.1) & ~(((u - .6) / .40) ** 2 + ((y - EYE - .0324) / .17) ** 2 < 1)
            rng = np.random.default_rng(4)
            some = rng.choice(n, 5200, replace=False, p=face * (1 + 3 * on(p)) / (face * (1 + 3 * on(p))).sum())
            d, ok = np.zeros((len(some), 3)), np.zeros(len(some), bool)
            for i, v in enumerate(some):
                at, m, _, far = form.find_nearest(Vector(p[v]), .40)
                if at is not None and Vector(nrm[v]).dot(m) > .45:
                    d[i], ok[i] = np.array(at) - p[v], True
            some, d = some[ok], d[ok]
            r = lerp(wide, fine, on(p[some]))
            w = near(p[some], p[some], r)
            d = (w @ d) / w.sum(1)[:, None]                # what the neighbours agree on
            wings = np.exp(-((u / .46) ** 4 + ((y - .98) / .20) ** 4)) * (zz > 1.7)
            hold = (1 - wings) * smoothstep(.25, 1.25, zz) * smoothstep(-1.0, -.35, y) * smoothstep(3.25, 2.35, y) * (1 - smoothstep(1.36, 1.50, u) * (zz < 1.0))
            for a_ in range(0, n, 12000):
                w = near(p[a_:a_ + 12000], p[some], r)
                p[a_:a_ + 12000] += how * hold[a_:a_ + 12000, None] * (w @ d) / (w.sum(1)[:, None] + .15)
            self.open = p[self.one_]

    def _cover(self):
        A, B = [], []
        for name in {**COVER, **GOAL}:
            out, up, ahead = np.array(COVER.get(name, (0, 0, 0)), float) + GOAL.get(name, (0, 0, 0))
            for s, e in (((0, ''),) if name in self.places else ((1, '_L'), (-1, '_R'))):
                A.append(self.where(name + e))
                B.append(np.array([s * out, up, ahead]) * MM)
        for n in (k for k in ('en', 'ex', 'ps', 'pi', 'elmacik', 'torba', 'torba_alt', 'nlo_ust', 'yanak_tepe', 'al', 'cph', 'alt_dudak_orta', 'boyun_yan', 'scm_orta', 'goz_cukuru_ust') if k not in COVER and k not in GOAL):
            for e in ('_L', '_R'):
                A.append(self.where(n + e))
                B.append(np.zeros(3))
        for n in (k for k in ('n', 'g', 'supg', 'met', 'v', 'op', 'prn', 'sn', 'ls', 'sto', 'li', 'sl', 'C', 'tiroid', 'krikoid', 'ense_cukuru', 'tac') if k not in COVER and k not in GOAL):
            A.append(self.where(n))
            B.append(np.zeros(3))
        self.open = self.open + _rbf(np.array(A), np.array(B), .01)(self.open)

    def _nose(self):
        """Milo's own nose, whole: narrow, straight, with a small neat tip. The user chose that of the head before this one
        and will not have the other man's bulb (2026-12-28). Only its skin is his."""
        z = np.load(os.path.join(DATA, FORM))
        old = z['p'].astype(float)
        # That nose, its tip a little further forward, its bridge narrower, and its root set back under the brow: brow, root
        # and tip make an angle of some 130 degrees in such men, not a straight line.
        u, y = np.abs(old[:, 0] - MID), old[:, 1]
        old[:, 2] += -.050 * np.exp(-((y - 1.92) / .15) ** 2) * smoothstep(.30, .10, u) + .062 * smoothstep(1.62, 1.22, y)
        old[:, 0] = MID + (old[:, 0] - MID) * (1 - .13 * smoothstep(1.22, 1.42, y) * smoothstep(1.98, 1.82, y) * smoothstep(.42, .22, u))
        old[:, 1] -= .045 * smoothstep(1.75, 1.22, y)
        form = BVHTree.FromPolygons([tuple(p) for p in old], [tuple(int(i) for i in t) for t in z['f']])

        # Turned up, as the drawing the user gave shows it ("Upturned (Celestial)", 2026-12-29): the tip lifted 2.8 mm,
        # and with it the fore part of the nostrils and the columella, which now meets the lip at some 111 degrees where
        # it made 96; the foot of the nose stays. The ridge is hollowed to lie 2 to 3 mm behind the line from root to
        # tip, where it stood 2 mm proud of it. The root keeps its height between the eyes: a low root is another face.
        def upturned(p):
            p = np.array(p, float)
            fore = smoothstep(2.30, 2.50, p[..., 2])
            p[..., 1] += 2.8 * MM * smoothstep(1.75, 1.22, p[..., 1]) * fore
            p[..., 2] -= 3.8 * MM * smoothstep(1.20, 1.36, p[..., 1]) * smoothstep(1.78, 1.50, p[..., 1]) * smoothstep(.30, .10, np.abs(p[..., 0] - MID)) * smoothstep(1.95, 2.10, p[..., 2])
            return p

        # Its tip rounded (the user, 2026-12-29: "the tip looks pointed, like one a surgeon made: adjust it a few
        # mm"). Seen from the side it came to a wedge: ridge and underside ran straight to an apex of 7 mm radius. The
        # apex goes .5 mm back, and ridge and underside, 10 and 9 mm from it, .65 mm forward: a tip of some 9 mm radius.
        # (Twice as much, 11 mm, was tried first; the user: "midway between the one before and this".) Seen from in
        # front its breadth stays. (out, up and ahead of the tip, in mm)
        def rounded(p):
            p = np.array(p, float)
            u, y, z = np.abs(p[..., 0] - MID) / MM, (p[..., 1] - 1.180) / MM, (p[..., 2] - 2.615) / MM
            apex = -.5 * np.exp(-(y / 7.) ** 2) * smoothstep(14., 7., u)
            flanks = .65 * (np.exp(-((y - 10.) / 6.) ** 2) + np.exp(-((y + 9.) / 5.) ** 2)) * smoothstep(12., 6., u)
            p[..., 2] += (apex + flanks) * smoothstep(-15., -9., z) * MM
            return p
        # Out from the middle, up, forward; measured on Milo's head (rim of the nostrils: on, dis, arka, ic).
        # The wings and the rim round the nostrils stay as they grow, closed below by a sill of flesh, as on the covers: only
        # narrower, and set to this tip.
        # (each nostril 9 mm across, where it was 6.6: the user, 2026-12-28; the wings 35 mm apart, as the books give for such men)
        # (inner and outer rim are set .8 mm wider apart than that: laying the floor smooth, below, takes as much back)
        goes = {'prn': (0, 1.160, 2.606), 'supratip': (0, 1.275, None), 'infratip': (0, 1.000, None), 'c': (0, .916, 2.440), 'sn': (0, .882, 2.304), 'rhi': (0, 1.53, None),
                'al': (.334, 1.042, 2.056), 'kanat_ust': (.300, 1.150, 2.150), 'ac': (.332, 1.006, 2.027), 'sbal': (.210, .912, 2.164), 'uc_nokta': (.124, 1.152, None),
                'delik_on': (.158, 1.016, 2.392), 'delik_dis': (.266, .988, 2.262), 'delik_arka': (.200, .950, 2.204), 'delik_ic': (.074, .966, 2.330), 'sirt_kenar': (.132, 1.500, None)}
        A, B = [], []
        for name, (u, y, ahead) in goes.items():
            for s, e in (((0, ''),) if name in self.places else ((1, '_L'), (-1, '_R'))):
                p = self.where(name + e)
                if ahead is None:
                    hit = form.ray_cast(Vector((MID + s * u, y, 5.)), Vector((0, 0, -1)))[0]
                    at = p[2] if hit is None else hit.z
                else:
                    at = ahead
                A.append(p)
                B.append(rounded(upturned(np.array([MID + s * u, y, at]))))
        form = BVHTree.FromPolygons([tuple(p) for p in rounded(upturned(old))], [tuple(int(i) for i in t) for t in z['f']])
        for n in ('en', 'elmacik', 'nlo_orta', 'cph', 'gozyasi_oluk', 'torba', 'burun_koku', 'yanak_tepe', 'ust_dudak_orta'):
            for e in ('_L', '_R'):
                A.append(self.where(n + e))
                B.append(self.where(n + e))
        for n in ('ls', 'n', 'filtrum', 'g'):
            A.append(self.where(n))
            B.append(self.where(n))
        A, B = np.array(A), np.array(B)
        p = self.open
        u = np.abs(p[:, 0] - MID)
        # 1 on the nose, 0 a little way into cheeks and lip
        on = lambda p: smoothstep(1.0, .72, np.sqrt((np.abs(p[:, 0] - MID) / np.interp(p[:, 1], [.8, 1.1, 1.35, 1.6, 1.95], [.50, .52, .46, .34, .26])) ** 2 + (np.maximum(np.abs(p[:, 1] - 1.36) - .22, 0) / .42) ** 2)) * smoothstep(1.55, 1.8, p[:, 2])
        w = on(p)
        k = np.flatnonzero(w > 0)
        p = p.copy()
        p[k] += _rbf(A, B - A, .004)(p[k]) * w[k, None]
        self.open = p
        # Now its surface itself, closer and closer; the inside of the nostrils is taken along.
        n, g = self.one_.max() + 1, self.one_[self.f]
        inner = np.zeros(n, bool)
        inner[self.one_[np.isin(self.part, [self.names.index(v) for v in ('burunici', 'agizici')])]] = True
        upper = lambda p: on(p) * smoothstep(1.08, 1.24, p[:, 1]) * (1 - smoothstep(.15, .25, np.abs(p[:, 0] - MID)) * smoothstep(1.40, 1.24, p[:, 1]))      # bridge and tip
        for r in (.10, .070, .052, .046):
            q = np.zeros((n, 3))
            q[self.one_] = self.open
            nrm = normals(q, g)
            w = upper(q)
            k = np.flatnonzero(w > 0)
            s = k[~inner[k]]
            d, ok = np.zeros((len(s), 3)), np.zeros(len(s), bool)
            for i, v in enumerate(s):
                at, m, _, far = form.find_nearest(Vector(q[v]), .16)
                if at is not None and Vector(nrm[v]).dot(m) > .35:
                    d[i], ok[i] = np.array(at) - q[v], True
            s, d = s[ok], d[ok]
            for a in range(0, len(k), 3000):
                b = k[a:a + 3000]
                near = np.exp(-np.maximum((q[b] ** 2).sum(1)[:, None] + (q[s] ** 2).sum(1)[None] - 2 * q[b] @ q[s].T, 0) / r ** 2)
                q[b] += w[b, None] * (near @ d) / (near.sum(1)[:, None] + .3)
            self.open = q[self.one_]
        # (that head was coarser: its facets are not to show)
        e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
        e = e[e[:, 0] != e[:, 1]]
        a, b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        deg = np.maximum(np.bincount(a, minlength=n), 1)[:, None]
        w = (upper(q) * ~inner)[:, None] * .5
        for _ in range(7):
            q += (np.stack([np.bincount(a, q[b, j], n) for j in range(3)], 1) / deg - q) * w
        # The floor of the nostrils laid smooth. The rims above were taken 7 to 9 mm forward and the base of the nose 3
        # to 6: the creases that lay folded where wing and columella meet the lip came out as thin tabs of skin, 2 mm
        # proud (the user, 2026-12-29: "what sticks out under the nose?"). Inside and outside alike, or a step is left.
        # (and on along the foot of the wing: there the skin lay folded right over on his right side, a fin 3 mm long)
        floor = [c for k in 'LR' for i, j, m in (('delik_ic', 'delik_arka', 5), ('delik_arka', 'sbal', 3), ('sbal', 'ac', 4)) for c in np.linspace(self.where(f'{i}_{k}'), self.where(f'{j}_{k}'), m)]
        w = .5 * np.max([np.exp(-(np.linalg.norm(q - c, axis=1) / (3.8 * MM)) ** 4) for c in floor], 0)[:, None]
        for _ in range(36):
            q += (np.stack([np.bincount(a, q[b, j], n) for j in range(3)], 1) / deg - q) * w
        self.open = q[self.one_]

    def _even(self, good=1):
        """Both halves of the nose alike (the user, 2026-12-30: "the nose is lopsided after all"; shown each half with its
        own mirror image, "matched to the left"). His right half, whose wing stood 1 mm further out, becomes the mirror
        image of his left; that keeps its form, and with it the breadth of 35 mm chosen before. Within 4 mm of the
        middle the halves pass into each other. Outside the nose nothing moves: cheeks, lip and brows are not even in any
        man. Comes last of all that shapes the nose: the steps before go by the lopsided points of the scan."""
        n, g = self.one_.max() + 1, self.one_[self.f]
        p = np.zeros((n, 3))
        p[self.one_] = self.open
        flip = np.array([-1., 1., 1.])
        local = (p - [MID, EYE, 0]) / MM                   # millimetres from the middle and from the eyes
        eye = np.mean([self.where(f'{k}_{e}')[2] for k in ('ex', 'en') for e in 'LR']) / MM
        u, y, z = np.abs(local[:, 0]), local[:, 1], local[:, 2] - eye
        # 1 on the nose, 0 a little way into the cheeks and the lip
        w = smoothstep(28, 20.5, u) * smoothstep(6, -6, y) * smoothstep(-55, -47, y) * (1 - smoothstep(-20, -10, y) * smoothstep(8, 13, u)) * smoothstep(-8, 0, z)
        near = np.flatnonzero((u < 36) & (y < 16) & (y > -64) & (z > -20))
        skin = np.isin(g, near).all(1)
        e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
        e = e[e[:, 0] != e[:, 1]]
        a_, b_ = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        # The fine furrows between the tip and the lip are laid smooth first; what is broader than a finger's edge stays, and
        # so does the tip itself, whose roundness the user has set.
        s = np.exp(-(local[:, 0] / 9.5) ** 4) * smoothstep(-27.5, -31.5, y) * smoothstep(-45, -41, y) * smoothstep(10, 15, z)
        s[g[np.isin(self.part, [self.names.index('burunici')])[self.f].any(1)]] = 0
        long = 1 / np.maximum(np.linalg.norm(local[a_] - local[b_], axis=1), .10)
        total = np.maximum(np.bincount(a_, long, n), 1e-9)[:, None]

        def soften(v, times):
            for _ in range(times):
                v = v + (np.stack([np.bincount(a_, long * v[b_, c], n) for c in range(3)], 1) / total - v) * .6 * s[:, None]
            return v
        was, local = local, soften(local, 30)
        for _ in range(3):                                 # (and what that took off the round form is given back)
            local = local + soften(was - local, 30)
        # First what belongs together: each mark of the one half on the same mark of the other, ...
        marks = ('al', 'kanat_ust', 'ac', 'sbal', 'uc_nokta', 'delik_on', 'delik_dis', 'delik_arka', 'delik_ic', 'sirt_kenar')
        ours, theirs = (np.array([(self.where(f'{k}_{e}') - [MID, EYE, 0]) / MM for k in marks]) for e in ('LR' if good > 0 else 'RL'))
        print('>> nose, half against half, mm:', dict(zip(marks, np.round(theirs * flip - ours, 1).tolist())), flush=True)
        self.lopsided = np.linalg.norm(theirs * flip - ours, axis=1)
        k = np.flatnonzero(w > 0)
        a = local[k] * flip
        rim = local[near][smoothstep(28, 20.5, u[near]) * (y[near] < 6) * (y[near] > -55) == 0][::60] * flip      # (round about nothing moves)
        at = a + _rbf(np.vstack([theirs * flip, rim]), np.vstack([ours - theirs * flip, np.zeros_like(rim)]), .5)(a)
        # ... then the skin on the skin: ever finer, so that no place is folded on its neighbour.
        nrm = normals(local, g)
        form = BVHTree.FromPolygons([tuple(q) for q in local], [tuple(int(i) for i in t) for t in g[skin]])
        back = -np.ones(n, int)
        back[k] = np.arange(len(k))
        inside = (back[a_] >= 0) & (back[b_] >= 0)
        i, j = back[a_[inside]], back[b_[inside]]
        deg = np.maximum(np.bincount(i, minlength=len(k)), 1)[:, None]
        face = nrm[k] * flip
        for turns in (60, 30, 14, 6, 2, 0):
            step = np.zeros_like(at)
            for c in range(len(k)):
                best = None
                for q, m, _, far in form.find_nearest_range(Vector(at[c]), 2.5):
                    if Vector(face[c]).dot(m) > .25 and (best is None or far < best[1]):
                        best = q, far
                if best:
                    step[c] = np.array(best[0]) - at[c]
            for _ in range(turns):
                step = .5 * step + .5 * np.stack([np.bincount(i, step[j, c], len(k)) for c in range(3)], 1) / deg
            at += step
        own = smoothstep(-4, 4, local[k, 0] * good)[:, None]
        q = local.copy()
        q[k] += (at * flip - local[k]) * (1 - own) * w[k, None]
        self.moved_nose = np.linalg.norm(q - was, axis=1).max()
        self.open = (q * MM + [MID, EYE, 0])[self.one_]

    def _balls(self):
        """The eyeballs: of a grown man's size, the pupil where the lids' lines put it, as far forward as a socket holds one."""
        self.eyes = {}
        for s, e in ((1, 'L'), (-1, 'R')):
            r = BALL / 2 * MM
            rim = self.where('dis_kenar_' + e)[2]
            self.eyes[e] = (np.array([MID + s * lerp(INNER[0], OUTER[0], PUPIL[0]), lerp(INNER[1], OUTER[1], PUPIL[0]) + PUPIL[1] * MM, rim + HERTEL * MM - 1.075 * r]), r)

    def _eyes(self):
        """The lids on their lines and on the ball, now that the face has its form; brow and cheek hold still. Between
        the corners the edges of the lids lie on the eyeball; by the corners, where no ball is, they run on to where the
        corners are."""
        A, B = [], []
        for s, e in ((1, 'L'), (-1, 'R')):
            c, r = self.eyes[e]

            def seat(at, was, gap):
                d = np.hypot(at[0] - c[0], at[1] - c[1])
                on = smoothstep(r * .97, r * .80, d)
                return lerp(was, c[2] + np.sqrt(max((r + gap) ** 2 - d ** 2, 0)), on)
            for half, h in ((1, 'ust'), (-1, 'alt')):
                row, wet = (self.open[self.curve[f'kapak_{h}_{k}_{e}']] for k in ('on', 'arka'))
                if abs(row[0, 0] - MID) > abs(row[-1, 0] - MID):
                    row, wet = row[::-1], wet[::-1]
                t = np.clip((np.abs(row[:, 0] - MID) - abs(row[0, 0] - MID)) / (abs(row[-1, 0] - MID) - abs(row[0, 0] - MID)), 0, 1)
                for j in range(0, len(row), 4):
                    to = np.array([MID + s * lerp(INNER[0], OUTER[0], t[j]), lerp(INNER[1], OUTER[1], t[j]) + margin(t[j], half), row[j, 2]])
                    back = wet[j] + to - row[j]
                    to[2], back[2] = seat(to, to[2], LID * MM), seat(back, back[2], .12 * MM)
                    A += [row[j], wet[j]]
                    B += [to, back]
        p = self.open
        u, y = np.abs(p[:, 0] - MID), p[:, 1]
        ring = np.flatnonzero((np.abs(np.hypot((u - .60) / .46, (y - EYE - .0274) / .27) - 1) < .012) & (p[:, 2] > 1.1))
        for i in ring[::max(1, len(ring) // 70)]:
            A.append(p[i])
            B.append(p[i])
        A, B = np.array(A), np.array(B)
        _, first = np.unique(np.round(A, 4), axis=0, return_index=True)
        carry = _rbf(A[first], (B - A)[first], .002)
        w = smoothstep(1.06, .92, np.hypot((u - .60) / .46, (y - EYE - .0274) / .27)) * (p[:, 2] > 1.0)
        k = np.flatnonzero(w > 0)
        self.open = p.copy()
        self.open[k] += carry(p[k]) * w[k, None]
        # No skin lies inside the ball: what would is laid on it.
        skin = ~np.isin(np.array(self.names)[self.part], ('kapakici',))
        for c, r in self.eyes.values():
            v = self.open - c
            d = np.linalg.norm(v, axis=1)
            k = np.flatnonzero((d < r + .35 * MM) & (v[:, 2] > 0) & skin)
            self.open[k] = c + v[k] * ((r + .35 * MM) / d[k])[:, None]
            k = np.flatnonzero((d < r + .10 * MM) & (v[:, 2] > 0) & ~skin)
            self.open[k] = c + v[k] * ((r + .10 * MM) / d[k])[:, None]

    def _unfrown(self):
        """No shade between the brows and no lines across the forehead at rest (the user): smoothed out, not cut off."""
        n = self.one_.max() + 1
        g = self.one_[self.f]
        e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
        e = e[e[:, 0] != e[:, 1]]
        a, b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        deg = np.maximum(np.bincount(a, minlength=n), 1)[:, None]
        p = np.zeros((n, 3))
        p[self.one_] = self.open
        q = p.copy()
        u, y, z = np.abs(p[:, 0] - MID), p[:, 1], p[:, 2]
        w = .9 * np.exp(-((u / .20) ** 4 + ((y - 2.24) / .20) ** 4)) + .40 * smoothstep(2.15, 2.4, y) * smoothstep(3.0, 2.7, y) * smoothstep(1.2, .9, u)
        w = (np.clip(w, 0, 1) * (z > 1.2))[:, None]
        for _ in range(130):
            q += (np.stack([np.bincount(a, q[b, k], n) for k in range(3)], 1) / deg - q) * .6 * w
        self.calm = w[self.one_, 0]
        self.open = self.open + (q - p)[self.one_]

    def _young(self):
        """The folds of a man of forty taken out: crow's feet, the fold from nose to mouth, the hollows of the cheek, the bands
        along the jaw. What is broader than a finger stays (each point goes to the mean of its surroundings, and gets back
        what that mean takes off a round form); lids, lips, the nose and the ears are left as they are."""
        n, g = self.one_.max() + 1, self.one_[self.f]
        e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
        e = e[e[:, 0] != e[:, 1]]
        a, b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        p = np.zeros((n, 3))
        p[self.one_] = self.open
        # (by the length of the edges, or the fine places would hardly move)
        long = np.linalg.norm(p[a] - p[b], axis=1)
        still = np.zeros(n, bool)
        still[self.one_[np.isin(self.part, [self.names.index(k) for k in ('dudak', 'burunucu', 'burunkanadi', 'burunici', 'agizici', 'kapakici', 'kulak', 'govde')])]] = True
        away = lambda names, near, far: smoothstep(near, far, np.min([np.linalg.norm(p - c, axis=1) for c in names], 0))
        lids = np.vstack([p[self.one_[self.curve[f'kapak_{h}_on_{k}']]][::12] for h in ('ust', 'alt') for k in 'LR'])
        lips = np.vstack([p[self.one_[self.curve[k]]][::10] for k in ('dudak_ust_sinir', 'dudak_alt_sinir')])
        u, y, z = np.abs(p[:, 0] - MID), p[:, 1], p[:, 2]
        up = np.mean([c[1] for c in lids])
        beyond = smoothstep(.5 * MM, 3 * MM, u - np.mean([abs(self.where(f'ch_{k}')[0] - MID) for k in 'LR']))       # past the corners of the mouth
        outside = smoothstep(1.0 * MM, 3.5 * MM, u - np.mean([abs(self.where(f'ex_{k}')[0] - MID) for k in 'LR']))     # and of the eyes
        w = np.maximum(away(lids, 5 * MM, 11 * MM), outside) * np.maximum(away(lips, 1.0 * MM, 5 * MM), beyond) * ~still * smoothstep(.0, .6, z) * smoothstep(-1.0, -.5, y)
        w = w * (1 - np.exp(-(np.hypot(u / .42, (y - 1.30) / .62)) ** 6))          # the nose
        w = w * (1 - .75 * np.exp(-((u - .62) / .42) ** 4 - ((y - up - .24) / .13) ** 4))   # the edge of the brow
        w = w * (1 - .6 * np.exp(-(np.hypot(u / .40, (y + .12) / .24)) ** 4))      # the chin
        edge = np.vstack([np.linspace(self.where(f'{i}_{k}'), self.where(f'{j}_{k}'), 9) for k in 'LR' for i, j in (('go', 'cene_kenar'), ('cene_kenar', 'cene_yan'), ('kulak_onu', 'go'))])
        w = w * (.30 + .70 * away(edge, 5 * MM, 14 * MM))                          # the edge of the jaw
        t = 1 / np.maximum(long, .10 * MM)
        total = np.maximum(np.bincount(a, t, n), 1e-9)[:, None]
        mean = lambda q: np.stack([np.bincount(a, t * q[b, k], n) for k in range(3)], 1) / total
        self.young = w[self.one_]

        def soften(q, times):
            for _ in range(times):
                q = q + (mean(q) - q) * .65 * w[:, None]
            return q
        for times in (110, 60):
            low = soften(p, times)
            p = p + (low + soften(p - low, times) - p)
        self.open = p[self.one_]

    def _bones(self):
        """What must show through a young skin: the ridge of the brow, the cheekbone with the hollow under it, the corner of
        the jaw; and a forehead that leans back. Millimetres from the pupils and the front of the eyes."""
        eye = np.array([MID, LEVEL + .002, 1.813])
        # (the fold behind the wings of the nose is opened a little: deep and sharp it catches light where none falls)
        n, g = self.one_.max() + 1, self.one_[self.f]
        e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
        e = e[e[:, 0] != e[:, 1]]
        a, b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        p = np.zeros((n, 3))
        p[self.one_] = self.open
        fold = np.max([np.exp(-(np.linalg.norm(p - c, axis=1) / (3.4 * MM)) ** 4) for k in 'LR' for c in np.linspace(self.where(f'kanat_ust_{k}') + [0, 0, -.06], self.where(f'ac_{k}'), 5)], 0)
        inner = np.zeros(n, bool)
        inner[self.one_[np.isin(self.part, [self.names.index('burunici')])]] = True
        deg = np.maximum(np.bincount(a, minlength=n), 1)[:, None]
        for _ in range(14):
            p += (np.stack([np.bincount(a, p[b, k], n) for k in range(3)], 1) / deg - p) * (.55 * fold * ~inner)[:, None]
        self.open = p[self.one_]
        q = (self.open - eye) / MM
        u, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        s = np.sign(q[:, 0])
        move = np.zeros_like(q)
        for (cu, cy, cz), (ru, ry, rz), (out, up, ahead) in BONES:
            cy -= DROP * (cy > 0)                          # the ridge of the brow goes down with the eyes; cheekbone and jaw stay
            w = np.exp(-((u - cu) / ru) ** 2 - ((y - cy) / ry) ** 2 - ((z - cz) / rz) ** 2)[:, None]
            move += w * np.stack([s * out * smoothstep(0, 8, u), np.full(len(q), float(up)), np.full(len(q), float(ahead))], 1)
        (cu, cy, cz), (fore, aft, over, under), deep = TEMPLE
        dy, dz = y - (cy - DROP), z - cz
        move[:, 0] -= s * deep * np.exp(-(dz / np.where(dz > 0, fore, aft)) ** 2 - (dy / np.where(dy > 0, over, under)) ** 2) * smoothstep(cu - 22, cu - 10, u)
        lean = np.interp(y, [28, 40, 55, 72, 84, 95, 105, 112], [0, -1.8, -3.8, -7.4, -8.4, -6.4, -2.6, 0])
        move[:, 2] += lean * smoothstep(76, 26, u) * smoothstep(-60, -5, z)
        self.open = self.open + move * MM

    def _lips(self, upper=1.0, lower=1.06, reach=9.0):
        """Fuller lips, chiefly the lower one; the line between them and its corners stay."""
        p = self.open

        def line(*names):
            q = np.vstack([p[self.curve[n]] for n in names])
            x = np.linspace(q[:, 0].min(), q[:, 0].max(), 60)
            y = np.array([np.average(q[:, 1], weights=np.exp(-((q[:, 0] - v) / (.9 * MM)) ** 2) + 1e-12) for v in x])
            return lambda v: np.interp(v, x, y)
        mid, top, low = line('dudak_ust_ic', 'dudak_alt_ic'), line('dudak_ust_sinir'), line('dudak_alt_sinir')
        x, d = p[:, 0], p[:, 1] - mid(p[:, 0])
        ends = p[self.curve['dudak_ust_sinir']][:, 0]
        w = smoothstep(ends.min() - 1 * MM, ends.min() + 5 * MM, x) * smoothstep(ends.max() + 1 * MM, ends.max() - 5 * MM, x) * smoothstep(1.2, 1.6, p[:, 2])
        move = np.zeros(len(p))
        for sign, edge, k in ((1, top, upper), (-1, low, lower)):
            h, v = np.maximum(sign * (edge(x) - mid(x)), .2 * MM), sign * d
            grow = np.where(v < h, np.maximum(v, 0), h * (1 - smoothstep(0, reach * MM, v - h))) * (k - 1)
            move += sign * np.where(v > 0, grow, 0)
        self.open = p.copy()
        self.open[:, 1] += move * w


_MILO = []


def milo():
    if not _MILO:
        _MILO.append(Person())
    return _MILO[0]
