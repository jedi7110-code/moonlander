"""Opening the scan's closed eyes: both lids turn round an eyeball set behind them."""
import numpy as np
from face import _spline
from sculpting import smoothstep, lerp


class Eye:
    """One eye of one person, in scan units. `inner`/`outer` are the corners, medial and lateral."""

    def __init__(self, side, slit, look, surface, lid=.036):
        radius = look['radius']
        self.side, self.slit, self.look, self.radius = side, slit, look, radius
        out = slit[0] if side == 'R' else slit[-1]
        inn = slit[-1] if side == 'R' else slit[0]
        self.outer, self.inner = out, inn
        x = look['centre'] * inn[0] + (1 - look['centre']) * out[0]
        y = lerp(out[1], inn[1], (x - out[0]) / (inn[0] - out[0])) + look.get('lift', 0)
        # As far forward as the closed lid allows, which is its bulge less its thickness.
        ys = np.linspace(y - .06, y + .13, 9)
        z = np.array([surface(x, v) for v in ys]) - np.sqrt((radius + lid) ** 2 - (ys - y) ** 2)
        self.c = np.array([x, y, np.median(z) + look.get('deep', 0)])

    def closed(self, x):
        q = self.slit
        return np.stack([x, _curve(q[:, 0], q[:, 1], x), _curve(q[:, 0], q[:, 2], x)], 1)

    def margin(self, x, upper):
        """Height of the open margin above the line between the two corners."""
        a, b = self.inner, self.outer
        t = np.clip((x - a[0]) / (b[0] - a[0]), 0, 1)          # 0 at the nose, 1 at the temple
        k = self.look['upper' if upper else 'lower']
        # A fuller curve towards the nose above, towards the temple below, as in every eye.
        u = t ** k['skew']
        return a[1] + (b[1] - a[1]) * t + k['height'] * (4 * u * (1 - u)) ** k['round']

    def open(self, p, part, amount=1.):
        """Points of the head with this eye opened."""
        p = p.copy()
        i = np.flatnonzero(part != 0)
        q, up = p[i], part[i] > 0
        r = q - self.c
        x = np.clip(q[:, 0], *sorted((self.inner[0], self.outer[0])))
        s = self.closed(x)
        rs = s - self.c
        reach = np.hypot(rs[:, 1], rs[:, 2])
        t0 = np.arctan2(rs[:, 1], rs[:, 2])
        t = np.arctan2(r[:, 1], r[:, 2])
        d = np.hypot(r[:, 1], r[:, 2])
        beyond = np.abs(q[:, 0] - x)
        side = np.exp(-(beyond / .05) ** 2)
        for upper in (True, False):
            k = self.look['upper' if upper else 'lower']
            m = up == upper
            goal = np.arcsin(np.clip((self.margin(x, upper) - self.c[1]) / np.maximum(reach, self.radius), -.9, .9))
            swing = (goal - t0) * side * amount
            # How far up the lid, from its margin to where the brow or the cheek holds still.
            w = np.maximum((q[:, 1] - s[:, 1]) * (1 if upper else -1), 0) / k['tall']
            g = 1 - smoothstep(k['hold'], 1., w)
            # Behind the margin the lining turns with it.
            g = np.where(r[:, 2] < 0, 0, g)
            turn = swing * g
            groove = k['crease'] * np.exp(-((w - k['crease_at']) / k['crease_width']) ** 2) * side
            roll = k['roll'] * np.exp(-((w - k['crease_at'] - k['roll_at']) / k['roll_width']) ** 2) * side
            if 'taper' in k:                                       # no fold in the very corner by the nose, where it would break open
                run = np.clip((x - self.inner[0]) / (self.outer[0] - self.inner[0]), 0, 1)
                groove, roll = groove * smoothstep(.04, k['taper'], run), roll * smoothstep(.04, k['taper'], run)
            outside = smoothstep(self.radius + .005, self.radius + .03, d)
            dd = d + (roll - groove) * outside * np.clip(np.abs(swing) / .35, 0, 1)
            tt = t + turn
            p[i[m], 1] = (self.c[1] + np.sin(tt) * dd)[m]
            p[i[m], 2] = (self.c[2] + np.cos(tt) * dd)[m]
        return p

    def hem(self, p, rim, thick=.030):
        """The margin's own thickness, then a lining that disappears behind the lid."""
        p = p.copy()
        for half, grid in rim.items():
            edge = p[grid[0]]
            r = edge - self.c
            d = np.linalg.norm(r, axis=1, keepdims=True)
            n = r / d
            up = np.array([0, half, 0]) - n * (n[:, 1:2] * half)
            up /= np.linalg.norm(up, axis=1, keepdims=True)
            taper = np.sin(np.linspace(0, np.pi, len(edge)))[:, None] ** .4
            inner = np.maximum(self.radius + .003, d - .20)
            for row, (deep, turn) in enumerate(((0, 0), (.5, 0), (1, .02), (1, .25), (1, .8))):
                if row:
                    a = turn * taper
                    p[grid[row]] = self.c + (n * np.cos(a) + up * np.sin(a)) * lerp(d, np.minimum(inner, d - .006), deep)
        return p

    def clear(self, p, part, lid=.034):
        """Keep the outer skin of the lids off the eyeball by the thickness of a lid."""
        p = p.copy()
        i = np.flatnonzero(part != 0)
        r = p[i] - self.c
        d = np.linalg.norm(r, axis=1)
        least, soft = self.radius + lid, .012
        want = np.where(r[:, 2] > 0, least + soft * np.logaddexp(0, (d - least) / soft), d)
        p[i] = self.c + r * (np.maximum(want, d) / np.maximum(d, 1e-6))[:, None]
        return p


def _curve(a, b, x):
    o = np.argsort(a)
    return _spline(a[o], b[o], np.asarray(x, float))

