"""Where the covers' camera stood for the head as it is now, and how far each of its places lies from the pictures."""
import sys, json, numpy as np
sys.dont_write_bytecode = True
sys.path.insert(0, '/Users/abedaisuke/sites/moon/obs/studies/crew-figures')
import likeness, person
from scan import MID, settle
q = person.milo()
W = sys.argv[-1]
two = lambda n: np.mean([[abs(q.where(n + e)[0] - MID), *q.where(n + e)[1:]] for e in ('_L', '_R')], 0)
one = lambda n: np.array([0, *q.where(n)[1:]])
import portrait
class F: person = q
line = portrait.brows(F)
def brow(u):
    y = np.interp(u, line[:, 0], line[:, 1])
    k = np.argmin(np.hypot(np.abs(q.open[:, 0] - MID) - u, q.open[:, 1] - y) + 9 * (q.open[:, 2] < 1.2)); return np.array([u, y, q.open[k, 2]])
eye = np.mean([[abs(c[0] - MID), c[1], c[2] + r] for c, r in q.eyes.values()], 0)
M = dict(eye_out=two('ex'), eye_in=two('en'), pupil=eye, brow_in=brow(line[1, 0] - .05), brow_mid=brow(line[2, 0] + .10), brow_out=brow(line[-1, 0] - .03), nasion=one('n'), tip=one('prn'), subnasale=one('sn'), alar=two('al'), nostril=two('delik_on'),
         mouth=two('ch'), stomion=one('sto'), bow=one('ls'), lip_low=one('li'), crease=one('sl'), menton=one('gn') * .4 + one('me') * .6, hairline=one('tr'), ear_top=two('k_sa'), ear_back=two('k_pa'), ear_low=two('k_sba'))
marks = {k: settle(v + [MID, 0, 0]) for k, v in M.items() if k in likeness.POINTS or k in likeness.EARS}
D, cams, err = likeness.solve(marks, 400, .35)
print('fit, mm:', [np.round(np.median(e) * 55, 1) for e in err])
for k, d in D.items(): print(f'{k:10s}', (d * 55).round(1), 'mm  (out, up, forward)')
out = {}
for (name, v), (R, c, t) in zip(likeness.VIEWS.items(), cams): out[name] = dict(R=R.tolist(), c=float(c), t=t.tolist())
json.dump(dict(cams=out, marks={k: v.tolist() for k, v in marks.items()}, D={k: v.tolist() for k, v in D.items()}), open(W + '/cover.json', 'w'))
