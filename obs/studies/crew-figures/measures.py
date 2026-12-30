"""Milo's head measured the way the literature measures heads, so that it can be held against published norms.

`take(person)` gives millimetres and degrees by the usual names of the landmarks (Farkas 1994; the U.S. head-and-face
surveys; soft-tissue cephalometry). `NORMS` holds what is published for adult White men in North America, each with its
source; `table()` sets the two side by side. Breadths are taken between the landmarks unless they are called "greatest".
"""
import numpy as np
from scan import MID

MM = 52.47                                               # one unit of the head in millimetres


def take(q, iris=None):
    p, names = q.open, np.array(q.names)[q.part]
    mid = lambda n: (q.where(n) - [MID, 0, 0]) * MM                                   # x from the middle, y up, z forward
    both = lambda n: np.array([(q.where(n + e) - [MID, 0, 0]) * MM for e in ('_L', '_R')])
    pair = lambda n: np.mean(np.abs(both(n)[:, :1]) * [[1]], 0).tolist() + both(n)[:, 1:].mean(0).tolist()   # out, up, forward
    P = lambda n: np.array(pair(n)) if (n + '_L') in q.places else mid(n)
    far = lambda a, b: float(np.linalg.norm(np.asarray(a) - np.asarray(b)))
    wide = lambda n: float(2 * P(n)[0])
    outer = ~np.isin(names, ('agizici', 'burunici', 'kapakici', 'govde'))
    x, y, z = np.abs(p[:, 0] - MID) * MM, p[:, 1] * MM, p[:, 2] * MM

    def greatest(parts, low, high):
        k = outer & np.isin(names, parts) & (y > low) & (y < high)
        return float(2 * x[k].max())

    def angle(a, b, c, plane=(1, 2)):
        u, v = (np.asarray(a) - b)[list(plane)], (np.asarray(c) - b)[list(plane)]
        return float(np.degrees(np.arccos(u @ v / np.linalg.norm(u) / np.linalg.norm(v))))
    m = {}
    eyes = np.array([[abs(c[0] - MID) * MM, c[1] * MM, (c[2] + 1.075 * r) * MM, r * MM] for c, r in q.eyes.values()]).mean(0)
    pupil, r = eyes[:3], eyes[3]                          # the top of the cornea
    # ---- head
    m['head breadth, greatest'] = greatest(('kafaderisi', 'sakak', 'alin'), pupil[1] + 5, 1e9)
    m['head length g-op'] = float(mid('g')[2] - z[outer & (y > mid('g')[1] - 60)].min())
    m['head height v-n'] = float(y[outer].max() - mid('n')[1])
    m['head and face height v-gn'] = float(y[outer].max() - mid('gn')[1])
    m['forehead breadth ft-ft'] = wide('ft')
    m['forehead height tr-n'] = far(mid('tr')[1:], mid('n')[1:])
    # ---- face
    m['face breadth zy-zy'] = wide('zy')
    m['bizygomatic breadth, greatest'] = greatest(('elmacik', 'yanak', 'sakak', 'kazayagi', 'gozalti'), P('zy')[1] - 12, P('zy')[1] + 12)
    m['jaw breadth go-go'] = wide('go')
    m['bigonial breadth, greatest'] = greatest(('yanak', 'cene'), P('go')[1] - 8, P('go')[1] + 14)
    m['bitragion breadth t-t'] = wide('k_t')
    m['face height n-gn'] = far(mid('n')[1:], mid('gn')[1:])
    m['face length sellion-menton'] = far(mid('se')[1:], mid('me')[1:])
    m['upper face height n-sto'] = far(mid('n')[1:], mid('sto')[1:])
    m['lower face height sn-gn'] = far(mid('sn')[1:], mid('gn')[1:])
    m['subnasale-menton'] = far(mid('sn')[1:], mid('me')[1:])
    m['jaw height sto-gn'] = far(mid('sto')[1:], mid('gn')[1:])
    m['chin height sl-gn'] = far(mid('sl')[1:], mid('gn')[1:])
    for label, n in (('root of the nose t-n', 'n'), ('base of the nose t-sn', 'sn'), ('chin t-gn', 'gn')):
        m['ear before the ' + label] = far(P('k_t'), [0, *mid(n)[1:]])
    # ---- eyes
    en, ex = P('en'), P('ex')
    m['between the inner corners en-en'] = float(2 * en[0])
    m['between the outer corners ex-ex'] = float(2 * ex[0])
    m['eye fissure length en-ex'] = far(en, ex)
    lids = [[q.open[q.curve[f'kapak_{h}_on_{e}']] for h in ('ust', 'alt')] for e in 'LR']
    high = []
    for up, low in lids:
        xs = np.linspace(max(np.abs(up[:, 0] - MID).min(), np.abs(low[:, 0] - MID).min()), min(np.abs(up[:, 0] - MID).max(), np.abs(low[:, 0] - MID).max()), 60)
        line = lambda c: np.interp(xs, *zip(*sorted(zip(np.abs(c[:, 0] - MID), c[:, 1]))))
        high.append([(line(up) - line(low)).max() * MM, np.interp(pupil[0] / MM, xs, line(up)) * MM - pupil[1], pupil[1] - np.interp(pupil[0] / MM, xs, line(low)) * MM])
    high = np.mean(high, 0)
    m['eye fissure height ps-pi'] = float(high[0])
    m['upper lid over the pupil (MRD1)'] = float(high[1])
    m['lower lid under the pupil (MRD2)'] = float(high[2])
    m['slant of the eye fissure, degrees'] = float(np.degrees(np.arctan2(ex[1] - en[1], ex[0] - en[0])))
    m['outer corner of the eye over the inner'] = float(ex[1] - en[1])
    m['between the pupils'] = float(2 * pupil[0])
    m['eyeball diameter'] = float(2 * r)
    if iris:
        m['iris diameter'] = float(2 * r * np.sin(iris))
    m['pupil to outer corner, from the front'] = float(ex[0] - pupil[0])
    m['pupil to inner corner, from the front'] = float(pupil[0] - en[0])
    off = []
    for (c, rr), e in zip(q.eyes.values(), q.eyes):
        for h in ('ust', 'alt'):
            w = q.open[q.curve[f'kapak_{h}_arka_{e}']]
            t = np.abs(w[:, 0] - MID)
            t = (t - t.min()) / (t.max() - t.min())
            d = (np.linalg.norm(w - c, axis=1) - rr) * MM
            off.append(np.abs(d[(t > .2) & (t < .85)]).max())
    m['lids off the ball at most, between the corners'] = float(max(off))
    m['front of the eye before the outer rim of the socket'] = float(pupil[2] - P('dis_kenar')[2])
    m['front of the eye behind the root of the nose'] = float(mid('n')[2] - pupil[2])
    m['front of the eye behind the brow, glabella'] = float(mid('g')[2] - pupil[2])
    m['outer corner behind the front of the eye'] = float(pupil[2] - ex[2])
    m['brow over the pupil, its middle'] = float(P('kas_orta')[1] - pupil[1])
    # ---- nose
    m['nose height n-sn'] = far(mid('n')[1:], mid('sn')[1:])
    m['nose length sellion-subnasale'] = far(mid('se')[1:], mid('sn')[1:])
    m['bridge of the nose n-prn'] = far(mid('n')[1:], mid('prn')[1:])
    m['nose breadth al-al'] = wide('al')
    m['root of the nose, breadth'] = wide('burun_koku')
    m['tip of the nose sn-prn'] = far(mid('sn')[1:], mid('prn')[1:])
    m['nostril across, each'] = float(np.mean([abs(q.where('delik_dis' + e)[0] - q.where('delik_ic' + e)[0]) for e in ('_L', '_R')]) * MM)
    # ---- mouth
    m['mouth breadth ch-ch'] = wide('ch')
    m['upper lip sn-sto'] = far(mid('sn')[1:], mid('sto')[1:])
    m['skin of the upper lip sn-ls'] = far(mid('sn')[1:], mid('ls')[1:])
    m['red of the upper lip ls-sto'] = float(mid('ls')[1] - mid('sto')[1])
    m['red of the lower lip sto-li'] = float(mid('sto')[1] - mid('li')[1])
    m['lower lip sto-sl'] = float(mid('sto')[1] - mid('sl')[1])
    # ---- ears
    m['ear length sa-sba'] = far(P('k_sa'), P('k_sba'))
    m['ear breadth pra-pa'] = far(P('k_pra'), P('k_pa'))
    # ---- the profile as he holds his head (the plumb line of soft-tissue cephalometry is taken so)
    tilt = np.arctan2(P('or')[1] - P('k_delik')[1], P('or')[2] - P('k_delik')[2])
    m['ear-eye plane rises to the front, degrees'] = float(np.degrees(tilt))
    turn = lambda a: np.asarray(a, float)
    T = lambda n: turn(P(n))
    before = lambda n: float(T(n)[2] - T('sn')[2])        # before a plumb line through subnasale
    for label, n in (('glabella', 'g'), ('lower rim of the socket', 'or'), ('cheekbone', 'elmacik'), ('base of the wing of the nose', 'ac'), ('tip of the nose', 'prn'), ('upper lip', 'ls'), ('lower lip', 'li'), ('fold over the chin', 'sl'), ('chin', 'pg')):
        m['before the plumb line through subnasale: ' + label] = before(n)
    m['forehead leans back, degrees'] = float(np.degrees(np.arctan2(T('g')[2] - T('tr')[2], T('tr')[1] - T('g')[1])))
    m['angle brow-root-tip of the nose, degrees'] = angle(T('g'), T('n'), T('prn'))
    m['angle columella-upper lip, degrees'] = angle(T('c'), T('sn'), T('ls'))
    m['angle lip-fold-chin, degrees'] = angle(T('li'), T('sl'), T('pg'))
    m['convexity glabella-subnasale-chin, degrees'] = 180 - angle(T('g'), T('sn'), T('pg'))
    m['jaw angle: before the ear, angle, chin, degrees'] = angle(T('kulak_onu'), T('go'), np.array([0, *turn(mid('me'))[1:]]))
    m['lower edge of the jaw against the ear-eye plane, degrees'] = float(np.degrees(np.arctan2(T('go')[1] - turn(mid('me'))[1], turn(mid('me'))[2] - T('go')[2]) + tilt))
    m['jaw angle under the pupils'] = float(pupil[1] - P('go')[1])
    return m


# What is published for grown White men of North America: mean, standard deviation, where from.
#   3DFN  FaceBase "3D Facial Norms" (Weinberg et al. 2016, Cleft Palate Craniofac J 53:e185): men of European descent in
#         the United States, measured 2010-13, here the ages 30 to 40 pooled (about 150 men);
#         https://www.facebase.org/resources/human/facial_norms/summary/
#   F94   Farkas 1994, Anthropometry of the Head and Face, North American Caucasian men of 19-25 (n=109, Canada,
#         1973-86, by caliper), as given again in Weinberg 2019, Am J Orthod Dentofacial Orthop, supplement
#   F07   Farkas, Katic & Forrest 2007, Ann Plast Surg 59:692, as quoted in Virdi et al. 2019
#   ANSUR U.S. Army survey of 2012 (ANSUR II), men, n=4082
#   ARNETT Arnett et al. 1999, Am J Orthod Dentofacial Orthop 116:239, 20 white men, head held naturally: how far the
#         profile stands before or behind a plumb line through subnasale
#   HWANG Hwang, Kim & McNamara 2002, Angle Orthod 72:72, 15 European-American men of 18-33 with balanced faces
#   Eyes: Barretto & Mathog 1999, Laryngoscope 109:1051 (how far the eye stands out, white men; Migliori & Gladstone 1984
#         give 16.5); Bekerman 2014 (the eyeball by CT); Ruefer 2005, Cornea 24:259 (the cornea across, 242 men);
#         Rana 2023 (height of the fissure and the lids over and under the pupil, 165 men); van den Bosch 1999,
#         Br J Ophthalmol 83:347 (the outer corner over the inner, 160 Dutch men); Byrd & Hobar 1993 (root of the nose)
#   NIOSH the 2003 survey of U.S. respirator users (Bradtmiller & Friess 2004; Zhuang & Bradtmiller 2005, J Occup Environ
#         Hyg 2:567), White men of 30-44, n=611; https://nap.nationalacademies.org/resource/11815/Anthrotech_report.pdf
# Where 3DFN and Farkas differ, both are kept: by caliper the eye fissure and the mouth come out longer than on a 3D picture.
NORMS = {
    'head breadth, greatest': (152.1, 6.2, '3DFN eu-eu'),
    'head length g-op': (198.9, 7.9, '3DFN'),
    'forehead breadth ft-ft': (110.2, 9.5, '3DFN (F07: 115.9)'),
    'face breadth zy-zy': (138.9, 6.7, '3DFN (F07: 139.1)'),
    'jaw breadth go-go': (104.5, 8.6, '3DFN (F07: 105.6)'),
    'bitragion breadth t-t': (148.7, 6.0, '3DFN (F94: 146.8)'),
    'face height n-gn': (128.6, 6.8, '3DFN (F94: 124.7)'),
    'upper face height n-sto': (79.5, 4.6, '3DFN (F94: 76.6)'),
    'lower face height sn-gn': (74.2, 5.6, '3DFN (F94: 72.6)'),
    'jaw height sto-gn': (48.0, 4.0, 'F07 (spread not given: taken as 4)'),
    'chin height sl-gn': (33.1, 3.5, 'F07 (spread not given: taken as 3.5)'),
    'between the inner corners en-en': (32.7, 3.1, '3DFN (F94: 33.3)'),
    'between the outer corners ex-ex': (88.7, 4.0, '3DFN (F94: 91.2)'),
    'eye fissure length en-ex': (28.7, 2.0, '3DFN (F94: 31.3 by caliper)'),
    'between the pupils': (64.0, 3.4, 'ANSUR'),
    'nose height n-sn': (57.0, 4.0, '3DFN (F94: 54.8)'),
    'bridge of the nose n-prn': (50.4, 3.9, '3DFN (F94: 50.0)'),
    'nose breadth al-al': (36.2, 2.9, '3DFN (F94: 34.9)'),
    'tip of the nose sn-prn': (21.0, 2.0, '3DFN (F94: 19.5)'),
    'mouth breadth ch-ch': (51.2, 3.9, '3DFN (F94: 54.5 by caliper)'),
    'upper lip sn-sto': (23.7, 2.5, '3DFN (F94: 22.3)'),
    'skin of the upper lip sn-ls': (17.7, 2.4, '3DFN (F94: 15.9)'),
    'red of the upper lip ls-sto': (7.2, 1.7, '3DFN (F94: 8.0)'),
    'red of the lower lip sto-li': (8.3, 2.6, '3DFN (F94: 9.3)'),
    'lower lip sto-sl': (19.8, 2.9, '3DFN (F94: 19.7)'),
    'ear length sa-sba': (62.4, 3.7, 'Farkas, as quoted'),
    'ear breadth pra-pa': (36.1, 3.0, 'ANSUR (greatest breadth across the long axis)'),
    'bizygomatic breadth, greatest': (142.2, 6.3, 'NIOSH'),
    'bigonial breadth, greatest': (119.2, 9.9, 'NIOSH (the most lateral points of the angles, on the skin)'),
    'face length sellion-menton': (122.7, 6.9, 'NIOSH'),
    'nose length sellion-subnasale': (52.3, 3.9, 'NIOSH'),
    'ear before the root of the nose t-n': (127.6, 4.9, '3DFN (F94: 126.6)'),
    'ear before the base of the nose t-sn': (133.7, 4.9, '3DFN (F94: 133.0)'),
    'ear before the chin t-gn': (152.7, 6.4, '3DFN (F94: 148.5)'),
    'angle brow-root-tip of the nose, degrees': (130.3, 7.4, 'F07'),
    'angle columella-upper lip, degrees': (99.8, 11.8, 'F07'),
    'angle lip-fold-chin, degrees': (133.3, 11.8, 'HWANG (F07: 113.5 +- 20.7)'),
    'before the plumb line through subnasale: glabella': (-8.0, 2.5, 'ARNETT'),
    'before the plumb line through subnasale: lower rim of the socket': (-22.4, 2.7, 'ARNETT'),
    'before the plumb line through subnasale: cheekbone': (-25.2, 4.0, 'ARNETT (set back on purpose: the user, 2026-12-29)'),
    'before the plumb line through subnasale: base of the wing of the nose': (-15.0, 1.7, 'ARNETT'),
    'before the plumb line through subnasale: tip of the nose': (17.4, 1.7, 'ARNETT'),
    'before the plumb line through subnasale: upper lip': (3.3, 1.7, 'ARNETT'),
    'before the plumb line through subnasale: lower lip': (1.0, 2.2, 'ARNETT'),
    'before the plumb line through subnasale: fold over the chin': (-7.1, 1.6, 'ARNETT'),
    'before the plumb line through subnasale: chin': (-3.5, 1.8, 'ARNETT'),
    'front of the eye before the outer rim of the socket': (17.0, 2.65, 'Barretto & Mathog 1999 (Migliori & Gladstone 1984: 16.5)'),
    'eyeball diameter': (24.2, 1.9, 'Bekerman 2014'),
    'iris diameter': (11.8, .4, 'Ruefer 2005'),
    'eye fissure height ps-pi': (9.0, 1.2, 'Rana 2023 (Price 2009: 9.4)'),
    'upper lid over the pupil (MRD1)': (3.5, .8, 'Rana 2023'),
    'lower lid under the pupil (MRD2)': (5.5, .9, 'Rana 2023'),
    'outer corner of the eye over the inner': (2.0, 1.5, 'van den Bosch 1999 (kept low on purpose: the covers, the user 2026-12-29)'),
    'front of the eye behind the root of the nose': (11.5, 2.5, 'Byrd & Hobar 1993: 9 to 14 mm'),
}


def table(m, norms=None):
    norms = NORMS if norms is None else norms
    rows = []
    for k, v in m.items():
        if k in norms:
            mean, sd, src = norms[k]
            rows.append(f'{k:58s} {v:7.1f}   {mean:6.1f} ± {sd:4.1f}   {(v - mean) / sd:+5.1f}   {src}')
        else:
            rows.append(f'{k:58s} {v:7.1f}')
    return '\n'.join(rows)
