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
        centre=.50, deep=-.004, radius=.236,
        upper=dict(height=.057, skew=.86, round=.62, tall=.29, hold=.06, crease=.026, crease_at=.36, crease_width=.09, roll=.034, roll_at=.17, roll_width=.15),
        lower=dict(height=-.052, skew=1.18, round=.70, tall=.24, hold=.05, crease=.006, crease_at=.42, crease_width=.12, roll=.010, roll_at=-.20, roll_width=.10)),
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
    # The start of a smile: the corners of the mouth go up and in, the cheeks fill above them.
    _push(p, s, _spot(u, y, z, .56, .45, 2.0, .16, .14, .4), up=.045, fwd=-.02)
    _push(p, s, _spot(u, y, z, .78, .78, 1.9, .20, .22, .4), fwd=.035, up=.02)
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


SCULPT = {'milo': milo, 'curtis': curtis}
