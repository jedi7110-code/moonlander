"""Who the two of them are: every number that makes one head Milo and the other Curtis.

Sculpting is done on the points of the opened scan (1 unit = 55 mm, x to his left, y up, z
forward) after the landmarks have moved. `u` is the distance from the middle of the face.
"""
import numpy as np
from scan import MID
from sculpting import smoothstep, lerp

# half opening of each lid, in scan units (.01 is about half a millimetre)
EYES = {
    'milo': dict(
        centre=.54, deep=-.004, radius=.286,                     # (large enough for its white to reach the corner by the nose)
        upper=dict(height=.1125, skew=.70, taper=.30, round=1.06, tall=.29, hold=.06, crease=.020, crease_at=.19, crease_width=.06, roll=.026, roll_at=.14, roll_width=.13),
        lower=dict(height=-.057, skew=1.20, round=.70, tall=.24, hold=.05, crease=.010, crease_at=.55, crease_width=.14, roll=.012, roll_at=-.32, roll_width=.14)),
    'curtis': dict(
        centre=.50, deep=.004, radius=.236,
        upper=dict(height=.074, skew=.80, round=.66, tall=.30, hold=.08, crease=.024, crease_at=.44, crease_width=.09, roll=.026, roll_at=.17, roll_width=.15),
        lower=dict(height=-.060, skew=1.25, round=.70, tall=.25, hold=.05, crease=.012, crease_at=.55, crease_width=.12, roll=.016, roll_at=-.26, roll_width=.13)),
}

# Curtis has no picture to measure: these are the proportions that set him apart from Milo and
# from the scan. A long face, wide-set heavy-lidded eyes, a broad rounded nose, a wide mouth with
# a full lower lip, high cheekbones and a long chin. Offsets in millimetres (out, up, forward).
CURTIS = {
    'eye_out': (2.0, -1.0, .5), 'eye_in': (1.6, .4, 1.0), 'pupil': (1.8, 0, .6),
    'brow_in': (.5, 1.5, 1.0), 'brow_mid': (1.5, 3.0, .5), 'brow_out': (2.5, .5, .5),
    'nasion': (0, 0, -1.5), 'tip': (0, -3.0, -5.0), 'subnasale': (0, -2.5, -.5), 'alar': (5.6, -2.2, .4), 'nostril': (2.8, -2.0, -.8),
    'mouth': (4.2, -4.0, 0), 'stomion': (0, -4.2, 2.6), 'bow': (0, -2.6, 3.4), 'lip_low': (0, -7.0, 3.6), 'crease': (0, -8.0, .4),
    'menton': (0, -11.0, 1.5), 'ear_top': (-1.0, 1.0, 0), 'ear_back': (-2.0, 0, 0), 'ear_low': (-1.0, 0, 0),
}


def _axes(p):
    x = p[:, 0] - MID
    return np.abs(x), np.where(x < 0, -1., 1.), p[:, 1], p[:, 2]


def _spot(u, y, z, cu, cy, cz, ru, ry, rz):
    return np.exp(-((u - cu) / ru) ** 2 - ((y - cy) / ry) ** 2 - ((z - cz) / rz) ** 2)


def _push(p, side, w, out=0., up=0., fwd=0.):
    p[:, 0] += side * w * out
    p[:, 1] += w * up
    p[:, 2] += w * fwd


def milo(p):
    p = p.copy()
    u, s, y, z = _axes(p)
    # A square jaw: corners out and low, a flat line from corner to chin, a broad chin with a dent.
    _push(p, s, _spot(u, y, z, 1.18, .02, .95, .42, .42, .62), out=.085, up=-.02)
    _push(p, s, _spot(u, y, z, .55, -.42, 2.0, .34, .26, .55), out=.05)
    _push(p, s, _spot(u, y, z, 0, -.28, 2.3, .055, .16, .5), fwd=-.022)
    # Seen from the side the chin stays behind the lips. The whole lower jaw goes back a little,
    # more the nearer the front, and shortens with it; the skin under it follows.
    jaw = smoothstep(.34, -.34, y) * smoothstep(-1.25, -.45, y) * smoothstep(.55, 2.05, z)
    _push(p, s, jaw, up=.075, fwd=-.115)
    # Lean cheeks under high cheekbones, and the fold from nose to mouth he smiles with.
    _push(p, s, _spot(u, y, z, 1.02, 1.22, 1.70, .30, .22, .5), out=.045, fwd=.035)
    _push(p, s, _spot(u, y, z, 1.00, .55, 1.65, .28, .36, .5), out=-.075, fwd=-.035)
    # A strong level brow over deep eyes; a straight nose with a clear bridge.
    _push(p, s, _spot(u, y, z, .62, 1.97, 2.0, .46, .13, .5), fwd=.075, up=-.025)
    _push(p, s, _spot(u, y, z, .0, 2.02, 2.1, .30, .14, .5), fwd=.030)
    _push(p, s, _spot(u, y, z, .0, 1.45, 2.35, .13, .30, .5), fwd=.045)
    _push(p, s, _spot(u, y, z, .16, 1.10, 2.45, .12, .13, .3), out=-.018)
    # Fuller lips than the scan's.
    _push(p, s, _spot(u, y, z, .0, .55, 2.25, .34, .07, .25), fwd=.030)
    _push(p, s, _spot(u, y, z, .0, .33, 2.22, .32, .08, .25), fwd=.045)
    # The mouth at rest: its corners tuck in, neither up nor down; a little cheek above them.
    _push(p, s, _spot(u, y, z, .56, .45, 2.0, .16, .14, .4), fwd=-.02)
    _push(p, s, _spot(u, y, z, .78, .78, 1.9, .20, .22, .4), fwd=.025)
    # The cap of the scan is a touch wide over the ears.
    top = smoothstep(1.9, 2.7, y) * smoothstep(-1.4, -.2, z)
    p[:, 0] -= (p[:, 0] - MID) * .045 * top
    return p


def curtis(p):
    p = p.copy()
    u, s, y, z = _axes(p)
    # A long narrow head with a high forehead.
    p[:, 0] -= (p[:, 0] - MID) * .055 * smoothstep(-.6, .4, y)
    _push(p, s, smoothstep(2.1, 3.2, y) * smoothstep(-.4, 1.4, z), up=.10, fwd=.06)
    # High, wide cheekbones; the cheek falls in below them.
    _push(p, s, _spot(u, y, z, 1.02, 1.28, 1.70, .32, .22, .55), out=.10, fwd=.09)
    _push(p, s, _spot(u, y, z, 1.02, .52, 1.60, .30, .36, .55), out=-.06, fwd=-.05)
    # Full pads either side of a deep fold from the nose to the mouth.
    _push(p, s, _spot(u, y, z, .72, .92, 1.98, .20, .24, .4), fwd=.070)
    # Broad low bridge, round tip, flared wings.
    _push(p, s, _spot(u, y, z, .0, 1.45, 2.3, .20, .28, .5), fwd=-.05)
    _push(p, s, _spot(u, y, z, .13, 1.12, 2.45, .16, .15, .3), out=.055, fwd=.01)
    _push(p, s, _spot(u, y, z, .42, .98, 2.20, .14, .14, .3), out=.045, fwd=.035)
    # Heavy brow bone with fuller lids under it, and pouches below the eyes.
    _push(p, s, _spot(u, y, z, .66, 2.06, 2.0, .44, .12, .5), fwd=.060)
    _push(p, s, _spot(u, y, z, .66, 1.38, 1.86, .26, .06, .3), fwd=.030)
    # Full lips, the lower one the fuller.
    _push(p, s, _spot(u, y, z, .0, .55, 2.25, .40, .09, .3), fwd=.075, up=.03)
    _push(p, s, _spot(u, y, z, .0, .24, 2.22, .38, .11, .3), fwd=.105, up=-.03)
    # Jaw: long, not wide.
    _push(p, s, _spot(u, y, z, 1.15, -.05, .95, .42, .42, .62), out=.02, up=-.08)
    _push(p, s, _spot(u, y, z, .30, -.50, 2.15, .36, .26, .5), out=.02, fwd=.05, up=-.05)
    top = smoothstep(1.9, 2.7, y) * smoothstep(-1.4, -.2, z)
    p[:, 0] -= (p[:, 0] - MID) * .02 * top
    return p


# What the pictures give Milo is a chin too long for his nose, a wide mouth and slack skin from chin to
# throat. These places on the finished face are drawn to better proportions; the rest follows smoothly.
# (out from the middle, y, z), then the move in millimetres (out, up, forward).
REFIT = [
    ((0, -.25, 2.17), (0, 6, 1.5)), ((0, -.53, 2.08), (0, 9, 0)),                                # chin
    ((.35, -.20, 2.05), (0, 5, 1)), ((.38, -.42, 1.95), (0, 7.5, 0)),
    ((0, -.66, 1.75), (0, 12, 0)), ((0, -.80, 1.45), (0, 13.5, -1)), ((0, -.95, 1.05), (0, 12, -3)),   # under it, to the throat
    ((.50, -.60, 1.20), (0, 12, -1)), ((.85, -.42, .62), (-3, 8, -3)), ((1.05, -.32, .50), (-4, 4, -2)), ((0, -1.15, .95), (0, 2, -2)),
    ((.65, -.38, 1.60), (-4, 5, 0)), ((.90, -.18, 1.30), (-6, 1, 0)), ((1.20, .22, .60), (-3, 0, 0)),  # the edge of the jaw
    ((1.05, .40, 1.55), (-4, 0, 0)), ((1.05, .70, 1.60), (-.3, 0, .2)), ((1.25, .62, 1.20), (0, 0, 0)),   # the cheek: firm, not hollow
    ((1.12, 1.22, 1.70), (2, 2, 2)), ((.85, 1.25, 1.87), (.5, 1.5, 1.8)), ((1.25, 1.25, 1.47), (2, 1.5, 1.2)),   # cheekbone
    ((.57, .52, 2.00), (-4.5, -1.2, 1)), ((0, .12, 2.15), (0, 1.5, 0)), ((0, 1.71, 2.16), (0, 4, 0)), ((.34, 1.01, 2.18), (-1.3, 0, 0)),   # mouth, fold over the chin, nose
    ((.30, 1.96, 2.14), (0, 2.4, .5)), ((.63, 1.98, 2.10), (0, 1.8, .8)), ((1.07, 1.94, 1.71), (.8, .5, 1.2)),   # brow: level, over deep eyes
    ((.95, 1.69, 1.74), (1.45, -1.4, 0)),                                                         # outer corner of the eye: a little lower than the inner
] + [(at, (0, 0, 0)) for at in (
    (.31, 1.68, 1.87), (.62, 1.71, 1.92), (0, 2.1, 2.2),
    (0, 1.15, 2.59), (0, .86, 2.32), (0, .47, 2.20), (0, .63, 2.30), (0, .27, 2.27),
    (1.42, .81, .33), (1.62, 1.89, .10), (1.71, 1.39, -.20), (0, 3, 1.9), (1.2, 2.9, .4), (0, 3.9, .1), (0, 2.6, -1.8),
    (0, -1.45, .87), (.70, -1.40, .65), (1.12, -1.2, .10), (1.05, -.70, .15), (0, .5, -1.35), (1, .4, -.8), (0, -1.2, -1.3), (1.9, -1.8, -.4), (0, -2.2, .2))]


# What makes him himself, after the pictures (the user's word: something of Ryan Gosling, nothing of a boxer). It goes by
# traits, not by anybody's portrait: a long, rather narrow face with a clean but not a square jaw, a slim straight nose,
# eyes a little close together that slope softly, a brow without a step, a quiet mouth.
HERO = [
    ((1.22, .04, .75), (1.6, -1.6, .8)), ((.92, -.24, 1.45), (.4, -1.6, -.8)), ((.42, -.36, 2.0), (1.0, -1.4, -5.4)),   # the edge of the jaw
    # The lower lip and the front of the chin, set back to the line the user drew on his profile (2026-12-28).
    ((0, .34, 2.27), (0, 0, -4.0)), ((0, .24, 2.25), (0, 0, -4.4)), ((.27, .29, 2.18), (0, 0, -3.4)), ((0, .12, 2.10), (0, 0, .6)),
    ((0, -.04, 2.16), (0, -.4, -1.4)), ((0, -.22, 2.20), (0, -.8, -5.4)), ((0, -.36, 2.14), (0, -.4, -9.0)), ((0, -.50, 2.03), (0, 1.0, -12.0)),                                           # chin
    ((.50, -.62, 1.20), (0, 4.5, -1)), ((.95, -.42, .80), (-1, 2.5, -1)), ((0, -.76, 1.42), (0, 3.6, -3)), ((0, -.95, 1.05), (0, 1.5, -2)),                # drawn up under it
    ((.98, .60, 1.62), (-2.6, 0, -1.4)), ((.74, .55, 1.95), (-.6, 0, -.6)), ((.62, .85, 2.02), (0, 0, 1.0)), ((1.15, 1.25, 1.60), (-1.6, .2, -1.2)), ((.85, 1.25, 1.87), (-.4, .2, -.5)),   # cheek: its bone held back (the user, 2026-12-28: it stood out too much)
    ((.30, 1.96, 2.14), (-.4, -1.0, -2.2)), ((.63, 1.98, 2.10), (-.4, -1.3, -.2)), ((0, 1.95, 2.14), (0, .4, -2.6)), ((.15, 1.84, 2.08), (0, 0, 2.0)), ((1.07, 1.94, 1.71), (-.4, -.8, .7)),   # brow
    ((.90, 1.86, 1.86), (-1.8, -.4, 1.0)), ((.36, 1.84, 1.98), (-.6, 0, 1.2)), ((.62, 1.86, 1.98), (-.7, .3, .6)),            # the fold over the lids
    ((.98, 1.67, 1.75), (-4.2, -.2, 1.2)), ((.31, 1.69, 1.87), (1.9, -.2, .5)), ((.62, 1.70, 1.92), (-1.0, -.2, 0)),              # the eyes a little closer, and cut shorter at both corners
    ((1.24, 1.66, 1.50), (-1.0, 0, .4)), ((.14, 1.66, 2.02), (0, 0, .4)),
    ((.62, 1.46, 1.92), (0, .5, 2.6)), ((.42, 1.42, 2.00), (0, 0, 1.8)), ((.85, 1.48, 1.80), (0, 0, 1.8)),            # and the hollow under the eye filled
    ((0, 1.75, 2.12), (0, 0, 3.4)), ((0, 1.50, 2.32), (0, 0, 1.8)), ((.17, 1.66, 2.08), (-1.2, 0, 1.2)), ((.20, 1.40, 2.24), (-1.4, 0, .2)),   # a slim straight nose that comes down from the brow without a step
    ((0, 1.15, 2.59), (0, -.4, -1.4)), ((.17, 1.12, 2.50), (-1.4, 0, -.4)), ((.40, .98, 2.25), (-2.4, 0, -.4)), ((0, .86, 2.32), (0, -.2, 0)),
    ((.57, .47, 2.02), (1.6, 2.0, .2)), ((0, .63, 2.30), (0, 0, 0)), ((0, .47, 2.21), (0, 0, -.4)),    # mouth
    ((0, 3.9, .1), (0, 1, 0)), ((1.30, 2.70, .3), (-1.6, 0, 0)), ((1.22, 2.10, .95), (-1.4, 0, 0)),                  # temples
] + [(at, (0, 0, 0)) for at in (
    (0, 2.6, 2.05), (0, 3, 1.9),
    (1.62, 1.89, .10), (1.71, 1.39, -.20), (1.42, .81, .33), (0, 2.6, -1.8),
    (0, -1.45, .87), (.70, -1.40, .65), (1.12, -1.2, .10), (0, .5, -1.35), (1, .4, -.8), (0, -1.2, -1.3), (1.9, -1.8, -.4), (0, -2.2, .2))]

def _refit(REFIT=REFIT):
    c, d = [], []
    for (u, y, z), move in REFIT:
        for s in ((-1, 1) if u else (0,)):
            c.append((MID + s * u, y, z))
            d.append((s * move[0] / 55, move[1] / 55, move[2] / 55))
            if (u, y) == (.57, .52):                  # the scan's mouth sits a little to his left, and hangs on his right
                d[-1] = (d[-1][0] - 1.4 / 55, d[-1][1] + (1.6 / 55 if s < 0 else 0), d[-1][2])
    c, d = np.array(c, float), np.array(d, float)
    n, P = len(c), np.c_[np.ones(len(c)), c]
    A = np.block([[-np.linalg.norm(c[:, None] - c[None], axis=2) - .02 * np.eye(n), P], [P.T, np.zeros((4, 4))]])
    return c, np.linalg.solve(A, np.vstack([d, np.zeros((4, 3))]))


def refit(p, field=_refit()):
    c, w = field
    out = np.empty_like(p)
    for a in range(0, len(p), 20000):
        q = p[a:a + 20000]
        out[a:a + 20000] = q - np.linalg.norm(q[:, None] - c[None], axis=2) @ w[:-4] + np.c_[np.ones(len(q)), q] @ w[-4:]
    return out


HEROIC = _refit(HERO)
SCULPT = {'milo': lambda p: refit(refit(milo(p)), HEROIC), 'curtis': curtis}
