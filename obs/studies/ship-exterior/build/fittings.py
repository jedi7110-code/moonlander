"""Hardware used all over both craft. Each piece is seated by a frame whose z points away from the hull."""
import math
import numpy as np
from kit import A, along, box, drum, lathe, move, nut, torus, tube, turn

UP = turn('y', -90)                                     # carries +x (the lathe axis) onto +z


def bolts(b, at, points, r=.035, h=.028, z=0., finish='steel'):
    for x, y in points:
        b.add(nut(r, h), finish, at @ move(x, y, z) @ turn('z', (x * 37 + y * 91) % 60))


def around(w, h, step, inset, cut=0):
    """Fastener places along the edge of a plate; none hang over a cut corner."""
    a, c = w / 2 - inset, h / 2 - inset
    nx, ny = max(1, round(2 * a / step)), max(1, round(2 * c / step))
    every = [(-a + 2 * a * i / nx, s * c) for i in range(nx + 1) for s in (-1, 1)] + [(s * a, -c + 2 * c * i / ny) for i in range(1, ny) for s in (-1, 1)]
    return [(x, y) for x, y in every if (w / 2 - abs(x)) + (h / 2 - abs(y)) - cut > inset * 1.1 or not cut]






def wheel(b, at, r=.16, finish='red'):
    """Valve hand wheel on its stem."""
    b.add(drum(r * .9, r * .13, .004, 8), 'bright', at @ UP)
    top = at @ move(0, 0, r * .85)
    b.add(torus(r, r * .10, 16, 6, 'paint'), finish, top @ UP, wear=.3)
    for k in range(3):
        a = k * math.tau / 3
        b.add(tube([(0, 0, 0), (r * math.cos(a), r * math.sin(a), 0)], r * .065, 5, 'paint', caps=False), finish, top)





def lamp(b, m, r=.10):
    """Work light on a yoke."""
    b.add(box(r * 1.4, r * 1.4, .02, .005), 'iron', m)
    b.add(tube([(0, -r * 1.06, .01), (0, -r * 1.06, r * 2.5)], r * .14, 5, caps=False), 'steel', m)
    b.add(tube([(0, r * 1.06, .01), (0, r * 1.06, r * 2.5)], r * .14, 5, caps=False), 'steel', m)
    b.add(lathe([(-r, 0), (-r, r * .55), (r * .5, r), (r * .75, r), (r * .75, r * .84), (r * .5, r * .8), (r * .45, 0)], 14), 'dark', m @ move(0, 0, r * 1.7) @ UP)


def dish(b, m, radius, depth, finish='patch'):
    """Paraboloid on m's +z: skin, rim, back ribs, feed on three legs."""
    prof = [(depth * (k / 8) ** 2, radius * k / 8) for k in range(9)]
    skin = .02 + radius * .012
    b.add(lathe([(x, r) for x, r in prof[::-1]], 36, 'paint'), finish, m @ UP, dirt=-.1)
    b.add(lathe([(x - skin, r) for x, r in prof], 36, 'paint'), finish, m @ UP)
    b.add(torus(radius, skin * .8, 36, 6, centre=depth - skin / 2), 'steel', m @ UP)
    for k in range(8):
        a = k * math.tau / 8
        rib = [((radius * t) * math.cos(a), (radius * t) * math.sin(a), depth * t * t - skin - radius * .035) for t in (.18, .45, .7, .94)]
        b.add(tube(rib, radius * .02, 5, caps=False, radius=.2, steps=2), 'steel', m)
    b.add(torus(radius * .55, radius * .022, 28, 5, centre=depth * .3 - skin - radius * .05), 'steel', m @ UP)
    focus = radius * radius / (4 * depth)
    for k in range(3):
        a = k * math.tau / 3 + .5
        b.add(tube([(radius * .97 * math.cos(a), radius * .97 * math.sin(a), depth), (radius * .05 * math.cos(a), radius * .05 * math.sin(a), focus + radius * .16)], radius * .016, 5, caps=False), 'steel', m)
    b.add(lathe([(focus, 0), (focus, radius * .10), (focus + radius * .12, radius * .065), (focus + radius * .26, radius * .065), (focus + radius * .26, 0)], 14), 'dark', m @ UP)
    b.add(drum(radius * .16, radius * .2, .01, 16, start=-skin - radius * .16), 'iron', m @ UP)



def strut(b, a, c, r, finish='steel', sides=10, ends=True, band='metal'):
    """Tube with necked, pinned ends: it carries load along its length only."""
    a, c = A(*a), A(*c)
    length = float(np.linalg.norm(c - a))
    m = along(a, c)
    n = min(r * 3.2, length * .2)
    b.add(lathe([(0, 0), (0, r * .55), (n * .55, r * .55), (n, r), (length - n, r), (length - n * .55, r * .55), (length, r * .55), (length, 0)], sides, band), finish, m)
    if ends:
        for x in (n * 1.05, length - n * 1.05 - r * .5):
            b.add(drum(r * .5, r * 1.16, r * .08, sides, start=x), 'iron', m)
