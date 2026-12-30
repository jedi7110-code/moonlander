"""Curtis on the same ground as Milo: the person of person.py, brought to another man's measures.

Milo's workshop (person.py, portrait.py, rebase.py) is loaded a second time with Curtis's numbers in it, so that nothing
here can move a point of Milo. What is Curtis's own, the broad round nose, the full lips, the high cheekbones and the
long face, is set below; his skin, scalp and brows are painted in curtis_skin.py.

How large he is goes by the book (NORMS): the U.S. survey of 2003 measured 255 Black men of 30 to 44. He is 1.88 m, so
he may lie a little over the mean. The cabin draws him 1.033 times as large as Milo (figure-scale.js): BIG.

Units are the scan's (1 = 55 mm, x to his left from MID, y up, z forward), as everywhere here.
"""
import importlib.util
import os
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scan import MID
from sculpting import smoothstep, lerp, unit, normals

HERE = os.path.dirname(os.path.abspath(__file__))
BIG = 1.88 / 1.82


def own(name, **numbers):
    """One of Milo's files, loaded a second time with other numbers in it."""
    spec = importlib.util.spec_from_file_location(name + '_curtis', os.path.join(HERE, name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    for k, v in numbers.items():
        assert hasattr(module, k), k
        setattr(module, k, v)
    return module


# What is published for Black men in the United States: mean, standard deviation, in millimetres on the living man.
# NIOSH: the 2003 survey of respirator users (Bradtmiller & Friess 2004, table 11), men of 30-44, n=255;
# https://nap.nationalacademies.org/resource/11815/Anthrotech_report.pdf
NORMS = {
    'head breadth, greatest': (153.0, 6.1), 'head length g-op': (199.1, 7.1), 'bizygomatic breadth, greatest': (144.4, 6.6),
    'bigonial breadth, greatest': (121.3, 11.4), 'forehead breadth ft-ft': (106.3, 5.8), 'face length sellion-menton': (124.7, 7.1),
    'nose length sellion-subnasale': (50.1, 4.1), 'nose breadth al-al': (43.0, 3.8), 'mouth breadth ch-ch': (54.3, 3.7),
    'between the pupils': (67.9, 3.7),
}
MM = 1 / 52.47                                           # as in person.py: a millimetre on a man of 1.82 m
LEVEL = 1.7476                                           # where the eyes of the borrowed head are laid
EYE = 1.700                                              # and where his are: the long face lies below them

P = own('person',
        FORM='curtis-form.npz',
        INNER=(.322, EYE - .004), OUTER=(.892, EYE + .010), EYE=EYE + .003, DROP=(LEVEL - EYE) / MM,
        # Lids at rest: the upper one covers the top of the iris, the lower one just touches it. (He stared before: white
        # showed all round the iris.)
        LIDS={1: dict(height=.0960, skew=.92, round=1.0), -1: dict(height=-.0660, skew=1.25, round=.70)},
        PUPIL=(.515, 1.5), BALL=24.8, IRIS=11.6, HERTEL=16.0,        # (eyes stand out further than in white men: 18.2 mm against 16.5, Migliori & Gladstone 1984)
        # (the lips here as the borrowed man has them: _lips makes them fuller)
        PLACES={'n': (0, 1.900, 0), 'prn': (0, 1.130, 0), 'sn': (0, .885, 0), 'al': (.390, 1.040, 0), 'ls': (0, .588, 0), 'sto': (0, .450, 0),
                'li': (0, .295, 0), 'ch': (.500, .440, 0), 'sl': (0, .010, 0), 'pg': (0, -.170, 0), 'gn': (0, -.440, 0)},
        # a strong but rounded ridge of the brow, high cheekbones that stand forward
        BONES=[((28, 15, 13), (19, 6, 14), (0, 0, 1.6)), ((48, -15, 0), (15, 9, 14), (.8, .8, 2.2)), ((68, -20, -48), (14, 13, 26), (-.6, 0, 0))],
        TEMPLE=((63, 14, -36), (9, 24, 20, 13), 3.2))

# Where his places go, whatever the borrowed head had there: out from the middle, up, forward; None: as it lies.
AT = {
    'n': (0, 1.880, 2.070), 'se': (0, 1.840, 2.062), 'g': (0, 2.140, 2.165), 'sn': (0, .885, 2.300),
    'sto': (0, .450, 2.215), 'sl': (0, .010, 2.180), 'pg': (0, -.190, 2.225), 'gn': (0, -.450, 2.110), 'me': (0, -.505, 2.000), 'ch': (.500, .440, 1.955),
    'kas_ic': (.330, 1.960, 2.090), 'kas_orta': (.720, 2.040, 2.070), 'kas_tepe': (.900, 2.040, 1.930), 'kas_dis': (1.100, 1.960, 1.610),
    'zy': (1.270, 1.380, None), 'go': (1.030, .180, None), 'eu': (1.375, None, None), 'ft': (.985, None, None), 'op': (None, None, -1.480),
    'elmacik': (.975, 1.400, 1.765),
}
# His nose: broad and low at the root, a round tip, wings that flare to 43 mm, nostrils that lie across.
NOSE = {
    'prn': (0, 1.130, 2.545), 'supratip': (0, 1.250, 2.480), 'infratip': (0, 1.000, 2.505), 'c': (0, .940, 2.425), 'sn': (0, .885, 2.300), 'rhi': (0, 1.500, 2.245),
    'al': (.402, 1.050, 2.030), 'kanat_ust': (.368, 1.170, 2.120), 'ac': (.392, .995, 1.985), 'sbal': (.240, .915, 2.155), 'uc_nokta': (.158, 1.140, 2.480),
    'delik_on': (.185, 1.022, 2.360), 'delik_dis': (.318, .988, 2.215), 'delik_arka': (.240, .940, 2.170), 'delik_ic': (.092, .966, 2.300),
    'sirt_kenar': (.170, 1.480, 2.120), 'burun_koku': (.215, 1.760, 1.930),
}


class Curtis(P.Person):
    def _likeness(self):
        super()._likeness(how=.62)

    def _to(self, goes, still, soft=.01):
        """Named places taken where they belong, the rest carried along; `still` hold."""
        A, B = [], []
        for name, to in {**{n: (None, None, None) for n in still if n not in goes}, **goes}.items():
            for s, e in (((0, ''),) if name in self.places else ((1, '_L'), (-1, '_R'))):
                p = self.where(name + e)
                A.append(p)
                B.append([MID + s * to[0] if to[0] is not None else p[0], *(p[k] if to[k] is None else to[k] for k in (1, 2))])
        A, B = np.array(A, float), np.array(B, float)
        return P._rbf(A, B - A, soft)

    def _cover(self):
        self.open = self.open + self._to(AT, (
            'en', 'ex', 'ps', 'pi', 'torba', 'torba_alt', 'yanak_tepe', 'boyun_yan', 'scm_orta', 'goz_cukuru_ust', 'k_t', 'k_sa', 'k_sba', 'k_pa', 'mastoid', 'masseter', 'yan_tepe',
            'v', 'met', 'supg', 'tiroid', 'krikoid', 'ense_cukuru', 'tac', 'C'))(self.open)

    def _mean(self):
        """Every point's neighbours' mean, points at a seam counted once."""
        n, g = self.one_.max() + 1, self.one_[self.f]
        e = np.unique(np.sort(np.vstack([g[:, [0, 1]], g[:, [1, 2]], g[:, [2, 0]]]), 1), axis=0)
        e = e[e[:, 0] != e[:, 1]]
        a, b = np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]]
        deg = np.maximum(np.bincount(a, minlength=n), 1)[:, None]
        return n, lambda q: np.stack([np.bincount(a, q[b, k], n) for k in range(3)], 1) / deg

    def _nose(self):
        p = self.open
        u = np.abs(p[:, 0] - MID)
        # 1 on the nose, 0 a little way into cheeks and lip
        w = smoothstep(1.12, .72, np.sqrt((u / np.interp(p[:, 1], [.8, 1.1, 1.35, 1.6, 1.95], [.58, .62, .54, .42, .34])) ** 2 + (np.maximum(np.abs(p[:, 1] - 1.36) - .22, 0) / .42) ** 2)) * smoothstep(1.55, 1.8, p[:, 2])
        carry = self._to(NOSE, ('en', 'elmacik', 'nlo_orta', 'cph', 'gozyasi_oluk', 'torba', 'yanak_tepe', 'ust_dudak_orta', 'ls', 'n', 'filtrum', 'g'), .004)
        k = np.flatnonzero(w > 0)
        self.open = p.copy()
        self.open[k] += carry(p[k]) * w[k, None]
        # (the floor of the nostrils and the foot of the wing laid smooth, as on Milo)
        n, mean = self._mean()
        q = np.zeros((n, 3))
        q[self.one_] = self.open
        floor = [c for e in 'LR' for i, j, m in (('delik_ic', 'delik_arka', 5), ('delik_arka', 'sbal', 3), ('sbal', 'ac', 4)) for c in np.linspace(self.where(f'{i}_{e}'), self.where(f'{j}_{e}'), m)]
        h = .5 * np.max([np.exp(-(np.linalg.norm(q - c, axis=1) / (3.8 * MM)) ** 4) for c in floor], 0)[:, None]
        for _ in range(24):
            q += (mean(q) - q) * h
        self.open = q[self.one_]

    def _bones(self):
        was = self.open.copy()
        super()._bones()
        # Milo's forehead leans back; his stands: high, broad and rounded.
        y, z = (self.open[:, 1] - LEVEL) / MM, (self.open[:, 2] - 1.813) / MM
        u = np.abs(self.open[:, 0] - MID) / MM
        lean = np.interp(y, [28, 40, 55, 72, 84, 95, 105, 112], [0, -1.8, -3.8, -7.4, -8.4, -6.4, -2.6, 0]) * smoothstep(76, 26, u) * smoothstep(-60, -5, z)
        self.open[:, 2] -= lean * MM
        self.open[:, 2] += 5.0 * MM * np.exp(-((y - 62) / 26) ** 2 - (u / 52) ** 4) * smoothstep(-40, 0, z)

    def _lips(self):
        """Full lips, the lower one the fuller, standing forward over their whole breadth."""
        super()._lips(upper=1.55, lower=1.42, reach=13.)
        p = self.open

        def line(*names):
            q = np.vstack([p[self.curve[n]] for n in names])
            x = np.linspace(q[:, 0].min(), q[:, 0].max(), 60)
            y = np.array([np.average(q[:, 1], weights=np.exp(-((q[:, 0] - v) / (.9 * MM)) ** 2) + 1e-12) for v in x])
            return lambda v: np.interp(v, x, y)
        mid, top, low = line('dudak_ust_ic', 'dudak_alt_ic'), line('dudak_ust_sinir'), line('dudak_alt_sinir')
        x, d = p[:, 0], p[:, 1] - mid(p[:, 0])
        ends = p[self.curve['dudak_ust_sinir']][:, 0]
        w = smoothstep(ends.min(), ends.min() + 12 * MM, x) * smoothstep(ends.max(), ends.max() - 12 * MM, x) * smoothstep(1.5, 1.8, p[:, 2])
        move = np.zeros(len(p))
        for sign, edge, much in ((1, top, 2.4), (-1, low, 2.6)):
            v = sign * d / np.maximum(sign * (edge(x) - mid(x)), 1.5 * MM)      # 0 where the lips meet, 1 at the edge of the red
            roll = smoothstep(-.10, .45, v) * smoothstep(2.6, .75, v)
            move += np.where(sign * d > -1.5 * MM, much * roll, 0) * MM
        self.open = p.copy()
        self.open[:, 2] += move * w


P.Person = Curtis
person = P


def curtis():
    return P.milo()                                      # (the second workshop's only man)


def table(q, own_size=True):
    """His measures on the living man beside the book's."""
    import measures
    took = measures.take(q, iris=float(np.arcsin(P.IRIS / P.BALL)))
    big = BIG if own_size else 1
    return {k: v if 'degrees' in k else v * big for k, v in took.items()}


# ---------------------------------------------------------------- the scan's points, for the roots of hair and beard
def shrunk(p):
    """The old Curtis at his new size: he was a size too large (257 mm from crown to chin, 227 from brow to nape, where men
    measure 240 and 199). The breadth stays, height and depth come down about the eyes; the neck keeps to its collar."""
    p = np.array(p, float)
    k = smoothstep(-.95, -.35, p[..., 1])
    ahead = p[..., 2] - 2.196
    p[..., 1] = lerp(p[..., 1], 1.700 + (p[..., 1] - 1.672) * .945, k)
    p[..., 2] = lerp(p[..., 2], 2.155 + ahead * np.where(ahead > 0, .86, .90), k)
    return p


# The same places on him as he was, shrunk (out from the middle, y), and by name on the head he gets.
rebase = own('rebase', person=P, MARKS=[
    ((0, 1.821), 'n'), ((0, 1.065), 'prn'), ((0, .918), 'sn'), ((.420, 1.000), 'al'), ((0, .666), 'ls'), ((0, .470), 'sto'), ((0, .236), 'li'),
    ((0, .078), 'sl'), ((0, -.277), 'pg'), ((0, -.447), 'gn'), ((.496, .415), 'ch'), ((.325, 1.738), 'en'), ((.909, 1.660), 'ex'), ((.72, 2.104), 'kas_orta')])


def form(S):
    """His old build at his new size, for the borrowed head to follow (_likeness): the face only, so the neck goes along."""
    p = np.array(S, float)
    ahead = p[:, 2] - 2.196
    p[:, 1], p[:, 2] = 1.700 + (p[:, 1] - 1.672) * .945, 2.155 + ahead * np.where(ahead > 0, .86, .90)
    return p


def laid(S, f, part):
    """The scan's points as Curtis was, on the head he gets; and the way there for anything else (his teeth)."""
    kept = os.path.join(P.DATA, P.FORM)
    if not os.path.exists(kept):                         # (made once; after a change in people.curtis, throw it away)
        np.savez_compressed(kept, p=form(S).astype(np.float32), f=f.astype(np.int32))
    q, field, _ = rebase.laid(shrunk(S), f, part)
    return q, lambda p: (lambda a: a + field(a))(shrunk(p))


def on_scan():
    """How the raw scan lies on him: size, the place on the scan it is counted from, and where that goes (as SETTLED in
    crew-head.js). The creature's skull is made from that scan: eyes, nose, mouth and chin must meet as the one skin
    gives way to the other."""
    from scan import settle, FORWARD
    q = P.milo()
    here = [((-.72, 1.69, 1.90), 'R'), ((.50, 1.69, 1.90), 'L'), ((MID, 1.12, 2.62), 'prn'), ((MID, .89, 2.40), 'sn'), ((MID, .447, 2.21), 'sto'), ((MID, -.10, 2.28), 'pg'), ((-1.52, 1.35, .30), 'k_t_R'), ((1.30, 1.35, .30), 'k_t_L')]
    A = np.array([a for a, _ in here], float)
    B = np.array([q.eyes[n][0] + [0, 0, q.eyes[n][1]] if n in 'LR' else q.where(n) for _, n in here])
    B = settle(B) + [0, 0, -FORWARD]
    a, b = A.mean(0), B.mean(0)
    size = float(((A - a) * (B - b)).sum() / ((A - a) ** 2).sum())
    off = np.linalg.norm((A - a) * size + b - B, axis=1) * 55 * BIG
    print('>> the scan on him: size', round(size, 4), 'places off by, mm', dict(zip([n for _, n in here], off.round(1))))
    return dict(size=size, about=[float(v) for v in a], to=[float(v) for v in b])
