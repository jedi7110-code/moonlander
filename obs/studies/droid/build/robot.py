"""Droid 3817 in working gear: castings and hoses with bolted pressed-steel guards.

The joints and link lengths are the ones src/obs/droid-model.js animates; only the
shapes are made here. Limbs are built for the side at +x and mirrored in the browser.
"""
import math
from functools import lru_cache
import numpy as np
from shapes import (A, Joint, Sheet, block, bolt, box, circle, bends, curve, drum, ease, euler, flat, frame, hinge_cover, lerp, limb, move, plate,
                    rod, rounded, torus, tube, turned)

UPPER_ARM, FOREARM, THIGH, LINK, SHIN = .31, .295, .34, .29, .35
SHOULDER, SHOULDER_Y, HIP = .175, .47, .125
# Where the visible parts of the browser model are seated.
HEAD = (0, .098, .030)
NECK = (0, .542, -.015)
ROTOR = (0, .155, .108)
FACE = dict(at=(0, .000, .0905), size=(.124, .1025))
BATTERY = (.042, .344, .1572)
RAMS = dict(
    arm=dict(a=(0, -.100, -.042), b=(0, .012, -.047), housing=.135, rod=.135, r=.0125),
    thigh=dict(a=(0, -.085, -.044), b=(0, -.100, -.034), housing=.145, rod=.145, r=.0150),
    shank=dict(a=(0, -.120, 0), b=(0, -.060, .040), housing=.098, rod=.098, r=.0130))


def bolts(j, sheet, spots, r=.0048, finish='steel', kind=bolt):
    for i, (s, t) in enumerate(spots):
        j.add(sheet.on(kind(r), s, t, spin=i * 23), finish, share=f'{kind.__name__}{r}{finish}')


def hub(j, r, a, b, finish='cast'):
    """A sealed joint: grooved housing, bearing cap and its ring of screws."""
    m = (a + b) / 2
    j.add(turned([(a, r * .82), (a + .004, r * .95), (a + .012, r * .95), (a + .014, r), (m - .008, r), (m - .006, r * .945), (m + .004, r * .945), (m + .006, r),
                  (b - .009, r), (b - .005, r * .95), (b - .004, r * .86)], seg=18), finish)
    j.add(turned([(b - .008, r * .84), (b + .001, r * .84), (b + .003, r * .78), (b + .003, r * .60), (b - .001, r * .56), (b - .001, r * .34), (b + .004, r * .30), (b + .006, r * .22)], seg=18), 'steel')
    for i in range(6):
        t = i * math.tau / 6 + .26
        j.add(move(bolt(.0034, .0026), (b + .0025, r * .69 * math.sin(t), r * .69 * math.cos(t)), euler(z=-90)), 'steel', share='bolt.0034')
    j.add(turned([(b + .003, r * .17), (b + .009, r * .17), (b + .011, r * .11)], seg=6), 'brass')


def clip(j, p, d, r, finish='steel'):
    j.add(move(turned(drum(-.006, .006, r, .0015), 'y', seg=10), p, np.array(frame(d))), finish)


def hose(j, points, r, finish, ends=True, sides=8, n=5):
    j.add(tube(points, r, sides, n), finish)
    if ends:
        for p, q in ((points[0], points[1]), (points[-1], points[-2])):
            d = A(*q) - A(*p)
            j.add(move(turned([(-.003, r * 1.25), (.006, r * 1.45), (.012, r * 1.45), (.016, r * 1.15)], 'y', seg=6), p, np.array(frame(d))), 'brass')


# ------------------------------------------------------------------------ arms
def upper_arm():
    j = Joint('upperArm')
    hub(j, .045, -.030, .037)
    # Pauldron: rolled over the hinge so that it turns with the arm and clears the chest.
    roof = Sheet(hinge_cover((0, 0, 0), .058, 0, curl=(.030, .017), start=196),
                 [(-.017, .000), (.040, .006), (.062, .050), (.062, .172), (.040, .216), (-.017, .222)], (.008, .012, .020, .020, .012, .008),
                 thick=.004, raise_=.0032, flange=.009, ramp=.005)
    j.add(roof.build(), 'paint')
    j.add(roof.bead((.008, .055), (.008, .167), .010, .0032, 12), 'paint')
    bolts(j, roof, [(-.009, .018), (-.009, .111), (-.009, .204), (.048, .062), (.048, .160)], .0042)
    # The web that carries it.
    j.add(turned([(-.014, .044), (-.013, .054), (-.006, .054), (-.005, .044)]), 'cast')
    # Humerus: a cast box beam with a rib on each face.
    j.add(move(block((.042, .235, .050), .009, 1, top=(1.0, 1.0), bottom=(.78, .80)), (-.004, -.155, 0)), 'cast')
    j.add(move(block((.050, .150, .014), .004, 1, bottom=(.8, 1)), (-.004, -.150, 0)), 'cast')
    j.add(move(block((.012, .150, .058), .004, 1, bottom=(1, .8)), (-.004, -.150, 0)), 'cast')
    j.add(move(turned(drum(-.016, .016, .031, .003), 'y'), (-.002, -.052, 0)), 'cast')
    # Outer guard on two stand-offs.
    skin = limb(-.066, 8, bends((0, .049), (.10, .051), (.18, .043)), bends((0, .047), (.10, .049), (.18, .042)), .84, (-.002, 0))
    w = skin.mean
    g = Sheet(skin, [(-.060, .010), (-.040, 0), (.040, 0), (.064, .020), (.064, .130), (.044, .180), (-.040, .180), (-.060, .160)], .013,
              thick=.0042, raise_=.0042, flange=.0095, ramp=.006)
    j.add(g.build(), 'paint')
    for t in (.100, .122):
        j.add(g.bead((-.026, t), (.030, t), .010, .0034, 8), 'paint')
    bolts(j, g, [(-.046, .014), (.050, .024), (-.051, .090), (.055, .080), (-.044, .166), (.040, .170)])
    for y in (-.092, -.212):
        j.add(move(block((.034, .020, .040), .004), (.028, y, 0)), 'cast')
    # Elbow fork.
    for x in (-.031, .031):
        j.add(move(plate(rounded([(-.030, .040), (.030, .040), (.024, -.034), (-.024, -.034)], (.006, .006, .023, .023)), .013, .003), (x, -.300, 0), euler(y=90)), 'cast')
        j.add(turned([(x - .001 * np.sign(x), .017), (x + .010 * np.sign(x), .017), (x + .012 * np.sign(x), .012)], at=(0, -UPPER_ARM, 0), seg=16), 'steel')
    j.add(move(block((.074, .018, .042), .005), (0, -.262, 0)), 'cast')
    # Ram bracket behind, hoses inside.
    j.add(move(block((.020, .030, .026), .004), (0, -.098, -.034)), 'cast')
    j.add(rod((-.013, -.100, -.042), (.013, -.100, -.042), .006), 'steel')
    hose(j, [(-.030, -.022, -.030), (-.037, -.075, -.036), (-.035, -.165, -.034), (-.033, -.250, -.028)], .0062, 'red')
    hose(j, [(-.034, -.020, .022), (-.038, -.090, .026), (-.036, -.180, .024), (-.034, -.252, .020)], .0052, 'rubber')
    for y in (-.120, -.205):
        j.add(move(block((.010, .012, .070), .003), (-.034, y, -.004)), 'steel')
    return j


def forearm():
    j = Joint('forearm')
    j.add(turned([(-.023, .026), (-.021, .031), (-.008, .031), (-.006, .0285), (.006, .0285), (.008, .031), (.021, .031), (.023, .026)], seg=18), 'cast')
    # Lever behind the elbow for the ram.
    j.add(move(block((.026, .052, .030), .006), (0, -.006, -.034)), 'cast')
    j.add(rod((-.019, .012, -.047), (.019, .012, -.047), .0058), 'steel')
    # Two bones: a cast ulna and a bright radius that takes the wrist's turn.
    j.add(move(block((.034, .225, .036), .008, 1, bottom=(.80, .84)), (-.003, -.140, -.008)), 'cast')
    j.add(rod((-.003, -.040, .022), (-.003, -.258, .016), .0075), 'steel')
    for y in (-.075, -.235):
        j.add(move(block((.030, .018, .052), .005), (-.003, y, .004)), 'cast')
    skin = limb(-.040, -12, bends((0, .053), (.055, .056), (.20, .040)), bends((0, .049), (.055, .053), (.20, .038)), .84, (-.002, 0))
    g = Sheet(skin, [(-.066, .012), (-.044, 0), (.030, 0), (.062, .038), (.062, .150), (.046, .200), (-.050, .200), (-.066, .178)], (.012, .012, .016, .022, .016, .012, .012, .012),
              thick=.0042, raise_=.0046, flange=.0100, ramp=.0065)
    j.add(g.build(), 'paint')
    j.add(g.bead((-.004, .060), (-.004, .150), .013, .0040, 8), 'paint')
    j.add(g.bead((-.030, .060), (-.030, .150), .011, .0036, 8), 'paint')
    bolts(j, g, [(-.050, .016), (.028, .014), (-.057, .098), (.053, .092), (-.050, .186), (.040, .187)])
    for y in (-.080, -.205):
        j.add(move(block((.034, .018, .034), .004), (.028, y, -.004)), 'cast')
    # Wrist swivel.
    j.add(turned([(-.300, .020), (-.296, .025), (-.284, .025), (-.282, .029), (-.268, .029), (-.264, .024), (-.246, .021)], 'y', seg=18), 'steel')
    j.add(torus(.0268, .0030, 'y', (0, -.262, 0), 24, 6), 'rubber')
    hose(j, [(-.022, -.026, -.020), (-.033, -.085, -.024), (-.031, -.180, -.022), (-.021, -.254, -.014)], .0054, 'red')
    hose(j, [(-.022, -.026, .010), (-.031, -.090, .010), (-.029, -.185, .010), (-.021, -.254, .006)], .0046, 'rubber')
    return j


def hand():
    j = Joint('hand')
    j.add(turned(drum(-.026, .026, .0205, .003), seg=18), 'steel')
    j.add(move(block((.072, .066, .028), .008, 1, top=(.80, .92)), (0, -.042, -.001)), 'cast')
    j.add(move(block((.060, .044, .007), .003), (0, -.044, .0145)), 'rubber')
    # Knuckle guard on the back of the hand.
    back = Sheet(flat((0, -.040, -.0165), (-1, 0, 0), (0, -1, 0), (2.2, 1.2)), [(-.026, -.030), (.026, -.030), (.037, -.012), (.037, .028), (-.037, .028), (-.037, -.012)], .007,
                 thick=.003, raise_=.0032, flange=.006, ramp=.004)
    j.add(back.build(), 'yellow')
    bolts(j, back, [(-.028, .022), (.028, .022), (-.020, -.024), (.020, -.024)], .0030)
    for i in range(4):
        j.add(turned(drum(-.0085, .0085, .0098, .0018), at=((i - 1.5) * .020, -.076, 0), seg=14), 'steel', share='knuckle')
    return j


def finger(k):
    length = (.027, .023, .019)[k]
    j = Joint('finger' + 'abc'[k])
    w, d = (.0160, .0152, .0142)[k], (.0172, .0160, .0148)[k]
    j.add(move(block((w, length - .002, d), .0042, 1, bottom=(.94, .92)), (0, -length / 2 - .001, -.0008)), 'cast' if k < 2 else 'rubber')
    if k < 2:
        j.add(turned(drum(-w * .40, w * .40, d * .52, .0014), at=(0, -length, 0), seg=12), 'steel')
        j.add(move(block((w * .84, length * .56, .004), .0014), (0, -length * .5, -d * .5 - .0006)), 'steel')
    return j


def thumb():
    j = Joint('thumb')
    j.add(turned(drum(-.0095, .0095, .0098, .002), at=(0, -.004, .004), seg=14), 'steel')
    j.add(move(block((.0185, .032, .0185), .005, 1, bottom=(.92, .92)), (.002, -.022, .008), euler(x=-14)), 'cast')
    j.add(move(block((.0165, .024, .0165), .005, 1, bottom=(.84, .84)), (.006, -.045, .015), euler(x=-20)), 'rubber')
    return j


# ------------------------------------------------------------------------ legs
def thigh():
    j = Joint('thigh')
    hub(j, .048, -.036, .044)
    j.add(move(block((.052, .235, .058), .010, 1, bottom=(.84, .86)), (0, -.165, 0)), 'cast')
    j.add(move(block((.062, .160, .016), .004, 1, bottom=(.8, 1)), (0, -.160, 0)), 'cast')
    j.add(move(block((.014, .165, .068), .004, 1, bottom=(1, .8)), (0, -.160, 0)), 'cast')
    j.add(move(turned(drum(-.014, .014, .036, .003), 'y'), (0, -.052, 0)), 'cast')
    # The big guard: front and outside, open to the rear and to the other leg.
    skin = limb(-.050, 34, bends((0, .056), (.060, .063), (.150, .063), (.215, .052)), bends((0, .060), (.060, .070), (.150, .068), (.215, .055)), .83, (0, .002))
    g = Sheet(skin, [(-.090, .030), (-.052, 0), (.066, 0), (.094, .026), (.094, .150), (.070, .216), (-.052, .216), (-.090, .160)], (.020, .016, .016, .016, .022, .018, .018, .026),
              thick=.0046, raise_=.0052, flange=.0115, ramp=.0075)
    j.add(g.build(), 'paint')
    for s in (-.030, .002, .034):
        j.add(g.bead((s, .058), (s, .150), .013, .0042, 8), 'paint')
    bolts(j, g, [(-.050, .016), (.012, .0075), (.074, .018), (-.078, .092), (.085, .088), (-.054, .200), (.012, .2075), (.068, .200)], .0054)
    for y in (-.085, -.235):
        j.add(move(block((.040, .022, .034), .004), (.030, y, .010)), 'cast')
        j.add(move(block((.030, .022, .036), .004), (.004, y, .034)), 'cast')
    # Knee knuckle and the hoop that shields it. The hoop follows the hinge's own circle.
    j.add(turned([(-.030, .034), (-.027, .040), (.027, .040), (.030, .034)], at=(0, -THIGH, 0), seg=18), 'cast')
    j.add(move(block((.050, .060, .060), .010), (0, -.302, 0)), 'cast')
    knee = Sheet(hinge_cover((0, -THIGH, 0), .0560, 0, start=62), [(-.040, .012), (-.026, 0), (.036, 0), (.050, .012), (.050, .096), (.034, .118), (-.024, .118), (-.040, .096)], .010,
                 thick=.0046, raise_=.0040, flange=.0095, ramp=.006)
    j.add(knee.build(), 'paint')
    j.add(knee.bead((.005, .034), (.005, .086), .018, .0045, 8), 'paint')
    bolts(j, knee, [(-.030, .014), (.040, .014), (-.030, .102), (.040, .102)], .0046)
    for x in (-.024, .030):
        j.add(move(block((.010, .056, .014), .003), (x, -.292, .038), euler(x=-14)), 'cast')
    # Ram bracket and hoses at the back.
    j.add(move(block((.022, .032, .030), .004), (0, -.083, -.036)), 'cast')
    j.add(rod((-.015, -.085, -.044), (.015, -.085, -.044), .0066), 'steel')
    hose(j, [(-.030, -.040, -.030), (-.040, -.110, -.036), (-.038, -.215, -.032), (-.026, -.300, -.036)], .0074, 'red')
    hose(j, [(.026, -.044, -.036), (.034, -.120, -.043), (.032, -.220, -.038), (.022, -.300, -.038)], .0062, 'rubber')
    for y in (-.140, -.225):
        j.add(move(block((.084, .012, .010), .003), (-.003, y, -.034)), 'steel')
    return j


def link():
    j = Joint('link')
    # Two flame-cut cheeks carry both hinges.
    outline = rounded([(-.041, .041), (.041, .041), (.034, -.145), (.036, -LINK - .036), (-.036, -LINK - .036), (-.034, -.145)], (.040, .040, .10, .035, .035, .10), 6)
    cut = [rounded(box(.036, .070, 0, -.098), .010, 3), rounded(box(.032, .066, 0, -.194), .010, 3)]
    for x in (-.041, .041):
        j.add(move(plate(outline, .013, .003, cut), (x, 0, 0), euler(y=90)), 'cast')
    for x, y in ((1, 0), (1, -LINK), (-1, 0), (-1, -LINK)):
        s = x * .0475
        j.add(turned([(s - x * .002, .030), (s + x * .005, .030), (s + x * .007, .026), (s + x * .007, .018), (s + x * .003, .016), (s + x * .003, .010), (s + x * .009, .009), (s + x * .010, .006)], at=(0, y, 0), seg=18), 'steel')
    for y, z in ((-.060, .016), (-.145, -.018), (-.238, .012)):
        j.add(rod((-.040, y, z), (.040, y, z), .0085), 'steel')
        for x in (-.0485, .0485):
            j.add(move(bolt(.0068, .0048), (x, y, z), euler(z=-90 if x > 0 else 90)), 'steel', share='bolt.0068')
    # Pressed cover on the outer cheek.
    g = Sheet(flat((.0568, -.145, 0), (0, 0, -1), (0, -1, 0), (4, .4)), [(-.020, -.094), (.020, -.094), (.034, -.066), (.031, .066), (.018, .092), (-.018, .092), (-.031, .066), (-.034, -.066)], .012,
              thick=.0042, raise_=.0050, flange=.0090, ramp=.006)
    j.add(g.build(), 'paint')
    for t in (-.022, .000, .022):
        j.add(g.bead((-.013, t), (.013, t), .010, .0034, 4), 'paint')
    bolts(j, g, [(-.0155, -.084), (.0155, -.084), (-.026, 0), (.026, 0), (-.0135, .083), (.0135, .083)], .0044)
    for y in (-.080, -.210):
        j.add(move(block((.010, .022, .030), .003), (.0500, y, 0)), 'cast')
    # Ram eyes.
    j.add(rod((-.036, -.100, -.034), (.036, -.100, -.034), .0062), 'steel')
    j.add(rod((-.036, -.120, 0), (.036, -.120, 0), .0062), 'steel')
    hose(j, [(-.018, -.030, -.044), (-.020, -.100, -.050), (-.020, -.200, -.050), (-.018, -.268, -.044)], .0072, 'red')
    hose(j, [(.018, -.030, -.046), (.020, -.110, -.052), (.020, -.205, -.052), (.018, -.268, -.046)], .0060, 'rubber')
    return j


def shin():
    j = Joint('shin')
    j.add(turned([(-.031, .033), (-.028, .039), (.028, .039), (.031, .033)], seg=18), 'cast')
    j.add(move(block((.046, .270, .050), .009, 1, bottom=(.80, .80)), (0, -.170, 0)), 'cast')
    j.add(move(block((.056, .190, .014), .004, 1, bottom=(.8, 1)), (0, -.180, 0)), 'cast')
    j.add(rod((0, -.050, -.036), (0, -.310, -.030), .0080), 'steel')
    for y in (-.078, -.190, -.296):
        j.add(move(block((.030, .020, .030), .005), (0, y, -.026)), 'cast')
    # Shin guard, cut back at the top so that the leg can fold in a crouch.
    skin = limb(-.100, 62, bends((0, .049), (.065, .054), (.20, .041)), bends((0, .043), (.065, .059), (.20, .044)), .82)
    g = Sheet(skin, [(-.084, .000), (-.056, 0), (.050, .038), (.082, .060), (.082, .150), (.060, .198), (-.058, .198), (-.084, .150)], (.014, .020, .026, .020, .024, .016, .016, .024),
              thick=.0046, raise_=.0050, flange=.0110, ramp=.007)
    j.add(g.build(), 'paint')
    j.add(g.bead((-.006, .060), (-.006, .158), .016, .0048, 9), 'paint')
    bolts(j, g, [(-.070, .018), (-.030, .020), (.066, .062), (-.073, .100), (.071, .120), (-.052, .184), (.002, .189), (.052, .184)], .0050)
    for y in (-.150, -.262):
        j.add(move(block((.030, .020, .030), .004), (.026, y, .006)), 'cast')
        j.add(move(block((.026, .020, .034), .004), (0, y, .032)), 'cast')
    # Ram bracket in front of the upper end, ankle fork at the lower.
    j.add(move(block((.022, .036, .030), .004), (0, -.062, .026)), 'cast')
    j.add(rod((-.015, -.060, .040), (.015, -.060, .040), .0060), 'steel')
    for x in (-.027, .027):
        j.add(move(plate(rounded([(-.026, .044), (.026, .044), (.024, -.028), (-.024, -.028)], (.006, .006, .022, .022)), .012, .003), (x, -.340, 0), euler(y=90)), 'cast')
        s = np.sign(x)
        j.add(turned([(x + .005 * s, .017), (x + .009 * s, .017), (x + .011 * s, .012)], at=(0, -SHIN, 0), seg=16), 'steel')
    j.add(move(block((.066, .020, .046), .006), (0, -.300, 0)), 'cast')
    j.add(torus(.028, .0050, 'y', (0, -.318, 0), 20, 6), 'rubber')
    hose(j, [(-.024, -.036, -.022), (-.034, -.100, -.028), (-.032, -.210, -.026), (-.024, -.306, -.020)], .0060, 'red')
    return j


def foot():
    j = Joint('foot')
    # Sole, heel casting, two safety toe caps and an instep guard, in the old footprint.
    sole = rounded([(-.062, -.106), (.062, -.106), (.072, -.020), (.072, .160), (.052, .181), (-.052, .181), (-.072, .160), (-.072, -.020)], (.020, .020, .05, .020, .020, .020, .020, .05), 4)
    j.add(move(plate([(x, -z) for x, z in sole][::-1], .016, .004), (0, -.0905, 0), euler(x=-90)), 'rubber')
    for i in range(7):
        z = -.082 + i * .040
        j.add(move(block((.150 if -.03 < z < .15 else .136, .010, .012), .003), (0, -.0925, z)), 'rubber', share='tread' if -.03 < z < .15 else 'tread2')
    j.add(move(block((.122, .030, .118), .012, 1, top=(.84, .84)), (0, -.068, -.040)), 'cast')
    j.add(move(block((.060, .056, .064), .012, 1, top=(.72, .80)), (0, -.032, -.004)), 'cast')
    j.add(turned([(-.020, .021), (-.018, .025), (.018, .025), (.020, .021)], seg=18), 'steel')
    for x in (-.0365, .0365):
        cap = Sheet(lambda s, t, h, x=x: toe(x, s, t, h), [(-.047, 0), (.047, 0), (.047, .128), (-.047, .128)], (.006, .006, .012, .012), thick=.004, raise_=.0030, flange=.007, ramp=.005)
        j.add(cap.build(), 'paint')
        bolts(j, cap, [(-.018, .010), (.018, .010)], .0040)
        j.add(move(block((.054, .024, .100), .006), (x, -.070, .108)), 'cast')
    j.add(rod((-.066, -.066, .052), (.066, -.066, .052), .0085), 'steel')
    g = Sheet(lambda s, t, h: instep(s, t, h), [(-.034, 0), (.034, 0), (.052, .040), (.052, .074), (-.052, .074), (-.052, .040)], .009, thick=.004, raise_=.0034, flange=.008, ramp=.005)
    j.add(g.build(), 'paint')
    bolts(j, g, [(-.026, .010), (.026, .010), (-.042, .064), (.042, .064)], .0044)
    for s in (-1, 1):
        j.add(rod((s * .030, .004, -.014), (s * .050, -.052, -.078), .0085), 'steel')
        j.add(move(turned(drum(-.007, .007, .0125, .002), seg=12), (s * .050, -.052, -.078)), 'cast')
    return j


def toe(x0, s, t, h):
    """Steel toe cap: across the toe in s, from the instep over the nose in t."""
    k = min(1, t / .092)
    half, crown = .0325 - .003 * max(0, k - .6), lerp(-.036, -.055, max(0, k - .30) / .70)
    # A round-shouldered arch across; the last stretch rolls down over the nose.
    ang = s / .047 * math.radians(88)
    c, q = math.sin(ang), math.cos(ang)
    r = (abs(c) ** 7 + abs(q) ** 7) ** (-1 / 7)
    height = crown + .086
    x, y = (half + h) * r * c, -.086 + (height + h) * r * q
    z = .056 + min(t, .100)
    if t > .100:
        roll = min((t - .100) / .028, 1) * math.pi / 2
        z = .156 + (.023 + h) * math.sin(roll)
        y = -.086 + (height + h) * r * q * (.10 + .90 * math.cos(roll))
        x *= .88 + .12 * math.cos(roll)
    return x0 + x, y, z


def instep(s, t, h):
    y, z = lerp(-.008, -.040, ease(0, .078, t)), lerp(.030, .076, t / .074)
    fall = max(0, abs(s) - .026) / .026
    return s * (1 + h * 2), y - .020 * fall + h * .85, z + h * .55


# ----------------------------------------------------------------------- torso
CHEST_TOP = .466
chest_w = bends((0, .104), (.070, .128), (.170, .128), (.250, .110))
chest_z = bends((0, .080), (.075, .132), (.170, .146), (.250, .118))


@lru_cache(None)
def chest_section(w, z):
    """Half of the breastplate from above: a flat front, a slanted cheek, then the flank."""
    line = [A(-.02, z), A(.070, z), A(w, z - .046), A(w + .001, -.060)]
    path = rounded([*line, A(-.02, -.060)], [0, .012, .012, 0, 0], 6)[7:]
    path = [A(0, z)] + [p for p in path[:14]] + [A(w + .001, -.060)]
    run = np.r_[0, np.cumsum([np.linalg.norm(b - a) for a, b in zip(path, path[1:])])]
    return np.array(path), run


def chest_front(s, t, h):
    path, run = chest_section(round(chest_w(t), 6), round(chest_z(t), 6))
    q = abs(s)
    x, z = np.interp(q, run, path[:, 0]), np.interp(q, run, path[:, 1])
    dx, dz = np.interp(q + .003, run, path[:, 0]) - np.interp(max(0, q - .003), run, path[:, 0]), np.interp(q + .003, run, path[:, 1]) - np.interp(max(0, q - .003), run, path[:, 1])
    n = math.hypot(dx, dz)
    x, z = x - h * dz / n, z + h * dx / n
    return x if s >= 0 else -x, CHEST_TOP - t, z


def chassis():
    j = Joint('chassis')
    # Spine: a cast column above, rubber-cushioned vertebrae at the waist.
    j.add(move(block((.070, .270, .062), .010), (0, .350, -.038)), 'cast')
    for i in range(5):
        y = .088 + i * .027
        j.add(move(turned([(-.010, .030), (-.006, .037), (.006, .037), (.010, .030)], 'y', seg=18), (0, y, -.036)), 'cast', share='vertebra')
        j.add(move(turned(drum(-.005, .005, .031, .001), 'y', seg=18), (0, y + .0135, -.036)), 'rubber', share='cushion')
    # Shoulder beam and the ring it carries each arm on.
    j.add(move(block((.232, .060, .076), .010, 1, top=(.90, .74)), (0, SHOULDER_Y - .002, -.008)), 'cast')
    for x in (-.074, .074):
        j.add(move(block((.012, .068, .084), .004, 1, top=(1, .70)), (x, SHOULDER_Y - .001, -.008)), 'cast')
    j.add(turned(drum(-.146, .146, .024, .003), at=(0, SHOULDER_Y - .004, 0)), 'cast')
    for s in (-1, 1):
        j.add(turned([(s * .118, .036), (s * .121, .043), (s * .132, .043), (s * .135, .038), (s * .141, .034)], at=(0, SHOULDER_Y, 0), seg=18), 'cast')
        # Roll cage: from the hips up the flanks to the beam.
        j.add(tube([(s * .070, .070, -.050), (s * .104, .130, -.046), (s * .124, .230, -.034), (s * .126, .360, -.030), (s * .108, .452, -.030)], .0105, 10, 6), 'cast')
        j.add(tube([(s * .066, .075, .020), (s * .100, .140, .010), (s * .116, .205, .014), (s * .118, .240, .040)], .0090, 10, 6), 'cast')
        j.add(rod((s * .121, .300, -.032), (s * .104, .300, .050), .0085), 'cast')
        j.add(rod((s * .122, .400, -.030), (s * .102, .405, .050), .0085), 'cast')
        # Filter canister behind the breastplate's side.
        j.add(move(turned([(-.066, .014), (-.062, .022), (-.050, .024), (.044, .024), (.052, .021), (.056, .012), (.066, .012)], 'y', seg=18), (s * .090, .330, .004)), 'steel')
        for y in (.292, .362):
            j.add(move(turned(drum(-.005, .005, .0262, .001), 'y', seg=18), (s * .090, y, .004)), 'black', share='band')
        # Lifting eye on the beam.
        j.add(torus(.0125, .0042, 'x', (s * .098, .503, -.026), 18, 8), 'yellow')
        j.add(move(turned([(-.008, .011), (-.002, .011), (.002, .007)], 'y', seg=12), (s * .098, .494, -.026)), 'steel')
        # Service hoses, looping out of the flank as they always have.
        hose(j, [(s * .070, .452, -.066), (s * .118, .470, -.076), (s * .143, .400, -.062), (s * .144, .290, -.050), (s * .124, .180, -.040), (s * .076, .098, -.044)], .0085, 'red', n=6)
        hose(j, [(s * .060, .440, -.074), (s * .105, .440, -.090), (s * .131, .370, -.084), (s * .130, .260, -.074), (s * .102, .150, -.058), (s * .058, .090, -.050)], .0070, 'rubber', n=6)
        hose(j, [(s * .110, .226, .020), (s * .124, .172, .040), (s * .108, .112, .046), (s * .070, .072, .036)], .0060, 'yellow', n=6)
    # Breastplate: brake-formed plate with a bolted flange.
    plate_ = Sheet(chest_front, [(-.118, .004), (-.094, 0), (.094, 0), (.118, .004), (.196, .094), (.196, .200), (.160, .246), (-.160, .246), (-.196, .200), (-.196, .094)],
                   (.010, .014, .014, .010, .020, .018, .018, .018, .018, .020), thick=.0052, raise_=.0058, flange=.0150, ramp=.0075)
    j.add(plate_.build(), 'paint')
    bolts(j, plate_, [(-.098, .0095), (-.034, .0080), (.034, .0080), (.098, .0095), (-.158, .0625), (.158, .0625), (-.1865, .147), (.1865, .147),
                      (-.168, .218), (.168, .218), (-.110, .2378), (-.037, .2378), (.037, .2378), (.110, .2378)], .0066)
    # Swages under the number on one side, louvres below the gauge on the other.
    for k in range(3):
        t = .150 + k * .023
        j.add(plate_.bead((-.056, t), (-.006, t), .0135, .0050, 6), 'paint')
    for t in (.186, .208):
        j.add(plate_.bead((.018, t), (.062, t), .0150, .0075, 6), 'paint')
        j.add(plate_.on(block((.036, .0070, .0062), .0012, 1), .040, t + .0078, .0002), 'black', share='louvre')
    # Side straps tie the plate back to the roll cage.
    for s in (-1, 1):
        for y in (.268, .372):
            j.add(move(block((.0080, .026, .062), .0025), (s * .1275, y, .008)), 'cast')
            j.add(move(bolt(.0056), (s * .1312, y, -.012), euler(z=-90 * s)), 'steel', share='bolt.0056s')
    # Battery gauge in a cast bezel.
    bx, by, bz = BATTERY
    j.add(move(plate(rounded(box(.050, .104), .009, 4), .016, .003, [rounded(box(.0275, .0755), .003, 3)]), (bx, by, bz - .0045)), 'cast')
    j.add(move(block((.038, .088, .008), .001, 1), (bx, by, bz - .0042)), 'black')
    for x, y in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        j.add(move(bolt(.0032, .0024), (bx + x * .0185, by + y * .0450, bz + .0036), euler(x=90)), 'steel', share='bolt.0032g')
    # Pelvis: cast yoke, axle, and a bolted apron that turns under.
    j.add(move(block((.158, .088, .100), .014, 1, bottom=(.80, .84)), (0, .032, -.004)), 'cast')
    j.add(turned([(-.088, .032), (-.085, .036), (-.074, .036), (-.071, .031), (.071, .031), (.074, .036), (.085, .036), (.088, .032)], seg=18), 'steel')
    front = Sheet(apron, [(-.060, 0), (.060, 0), (.074, .020), (.066, .100), (.036, .168), (-.036, .168), (-.066, .100), (-.074, .020)], (.012, .012, .014, .03, .016, .016, .03, .014),
                  thick=.0046, raise_=.0050, flange=.0110, ramp=.007)
    j.add(front.build(), 'paint')
    bolts(j, front, [(-.050, .010), (.050, .010), (-.064, .040), (.064, .040), (-.047, .120), (.047, .120), (0, .160)], .0050)
    j.add(front.bead((-.026, .046), (.026, .046), .012, .0042, 6), 'paint')
    j.add(front.bead((-.026, .068), (.026, .068), .012, .0042, 6), 'paint')
    rear = Sheet(lambda s, t, h: (s, .078 - t, -.056 - h - .012 * ease(.02, .06, t) + .020 * (s / .07) ** 2), box(.128, .100, 0, .050), .014, thick=.0044, raise_=.0044, flange=.0095, ramp=.006)
    j.add(rear.build(), 'paint')
    bolts(j, rear, [(-.054, .010), (.054, .010), (-.054, .090), (.054, .090)], .0046)
    # Rotor bay: two flame-cut shelves on corner posts, tied to the spine.
    for y in (.0965, .2135):
        shelf = rounded([(-.088, .150), (-.060, .182), (.060, .182), (.088, .150), (.088, .030), (.044, -.010), (-.044, -.010), (-.088, .030)][::-1], .014, 4)
        j.add(move(plate(shelf, .009, .0025, [circle(.034, 20, (0, ROTOR[2]))]), (0, y, 0), euler(x=90)), 'cast')
    for s in (-1, 1):
        for z in (.048, .150):
            j.add(rod((s * .0800, .097, z), (s * .0800, .213, z), .0066), 'cast')
            for y, turn in ((.2195, 0), (.0905, 180)):
                j.add(move(bolt(.0058), (s * .0800, y, z), euler(x=turn)), 'steel', share='bolt.0058r')
    # A bar across the front keeps knees and crates off the wheels.
    j.add(tube([(-.0800, .155, .146), (-.074, .155, .172), (-.050, .155, .189), (.050, .155, .189), (.074, .155, .172), (.0800, .155, .146)], .0062, 8, 4), 'yellow')
    mounted = len(j.bits)
    backpack(j)
    # Seat the pack so that its back rests on the dock's charging contacts.
    for k in range(mounted, len(j.bits)):
        j.bits[k][0][:, 2] += .012
    neck_base(j)
    return j


def apron(s, t, h):
    """Down the front of the pelvis, then under it."""
    r, straight = .042, .088
    if t < straight:
        y, z, ny, nz = .096 - t, .072 + .012 * ease(0, .05, t), 0, 1
    else:
        k = min((t - straight) / r, 1.75)
        y, z, ny, nz = .096 - straight - r * math.sin(k), .084 - r + r * math.cos(k), -math.sin(k), math.cos(k)
    side = .010 * abs(s / .07) ** 3
    return s * (1 + 1.2 * h), y + (h - side) * ny, z + (h - side) * nz


def backpack(j):
    """Radiator and power pack: cast body, finned core, corner bars. Its flat back meets the dock."""
    j.add(move(block((.214, .262, .060), .018, 3), (0, .310, -.142)), 'cast')
    for y in (.205, .410):
        j.add(move(block((.100, .040, .076), .008), (0, y, -.092)), 'cast')
    # Pressed frame round the core.
    for s in (-1, 1):
        side = Sheet(lambda a, t, h, s=s: pack_side(s, a, t, h), box(.082, .276, .041, .138), .016, thick=.0046, raise_=.0050, flange=.0100, ramp=.007)
        j.add(side.build(), 'paint')
        bolts(j, side, [(.011, .012), (.070, .012), (.011, .138), (.070, .264), (.011, .264)], .0050)
        for k in range(3):
            t = .100 + k * .038
            j.add(side.bead((.030, t), (.058, t), .012, .0040, 5), 'paint')
    for y, h in ((.436, .036), (.184, .036)):
        j.add(move(block((.150, h, .030), .007), (0, y, -.1805)), 'paint')
        for x in (-.060, .060):
            j.add(move(bolt(.0050), (x, y, -.1952), euler(x=-90)), 'steel', share='bolt.005b')
    for i in range(13):
        j.add(move(block((.150, .0062, .032), .0016, 1), (0, .2125 + i * .0162, -.178)), 'cast', share='fin')
    j.add(move(block((.156, .220, .010), .002, 1), (0, .310, -.166)), 'black')
    # Grab bars over the corners.
    for s in (-1, 1):
        j.add(tube([(s * .092, .438, -.118), (s * .096, .468, -.122), (s * .096, .478, -.146), (s * .094, .466, -.170), (s * .090, .438, -.176)], .0066, 8, 5), 'yellow')
    # Filler cap and exhaust.
    j.add(move(turned([(-.010, .021), (.006, .021), (.008, .025), (.018, .025), (.021, .020)], 'y', seg=16), (-.034, .446, -.140)), 'steel')
    j.add(move(turned([(-.010, .014), (.020, .014), (.022, .016), (.028, .016), (.028, .011), (.012, .011)], 'y', seg=16), (.036, .446, -.140)), 'cast')
    # Accumulator slung under the pack.
    j.add(turned([(-.074, .010), (-.070, .021), (-.058, .027), (.058, .027), (.070, .021), (.074, .010)], at=(0, .146, -.122), seg=18), 'steel')
    for x in (-.040, .040):
        j.add(turned(drum(-.006, .006, .0292, .001), at=(x, .146, -.122), seg=18), 'black', share='strap')
        j.add(move(block((.012, .034, .012), .002), (x, .176, -.122)), 'cast')


def pack_side(s, a, t, h):
    """From the finned core outwards, round the corner and forwards along the side."""
    r, flat_ = .024, .018
    x0, z0 = .078, -.192
    if a < flat_:
        x, z = x0 + a, z0 - h
    elif a < flat_ + r * math.pi / 2:
        k = (a - flat_) / r
        x, z = x0 + flat_ + (r + h) * math.sin(k), z0 + r - (r + h) * math.cos(k)
    else:
        x, z = x0 + flat_ + r + h, z0 + r + (a - flat_ - r * math.pi / 2)
    y = .448 - t
    return s * (x - .006 * ease(.20, .276, t) - .008 * ease(.06, 0, t)), y, z


def neck_base(j):
    j.add(turned([(.488, .046), (.494, .046), (.497, .040), (.505, .038), (.508, .033)], 'y', (0, 0, -.022), 24), 'cast')
    # Rubber gaiter up to the ball the head turns on.
    fold = [(.504, .030)]
    for i in range(4):
        y = .506 + i * .0072
        fold += [(y + .0018, .0325), (y + .0054, .0265)]
    j.add(turned(fold + [(.536, .024)], 'y', (0, 0, -.020), 22), 'rubber')
    for s in (-1, 1):
        j.add(rod((s * .054, .488, -.034), (s * .046, .536, -.030), .0062), 'steel')
        hose(j, [(s * .070, .482, -.052), (s * .078, .520, -.066), (s * .058, .548, -.066), (s * .040, .552, -.052)], .0056, 'red' if s > 0 else 'rubber', ends=False)


def neck():
    j = Joint('neck')
    j.add(turned([(-.018, .012), (-.012, .021), (0, .025), (.012, .021), (.020, .015), (.030, .015)], 'y', seg=18), 'steel')
    return j


def head():
    """About a third smaller each way than the first head, in proportion with the shoulders."""
    j = Joint('head')
    # Cast skull with broad radii.
    j.add(move(block((.152, .142, .172), .030, 4, top=(.95, .95), bottom=(.92, .92)), (0, 0, -.010)), 'cast')
    j.add(move(block((.100, .020, .110), .007), (0, -.074, -.020)), 'cast')
    j.add(turned(drum(-.024, .024, .021, .002), at=(0, -.082, -.030), seg=18), 'steel')
    # Face frame: gasket, bolted ring, recessed glass.
    ring = rounded(box(.160, .134), .030, 6)
    j.add(move(plate(ring, .020, .0045, [rounded(box(.128, .1065), .017, 5)], 3), (0, 0, .087)), 'paint')
    j.add(move(plate(rounded(box(.134, .1125), .019, 5), .012, .001, [rounded(box(.121, .0995), .013, 5)], 1), (0, 0, .0885)), 'rubber')
    j.add(move(block((.132, .110, .008), .001, 1), (0, 0, .0855)), 'black')
    for x, y in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        j.add(move(bolt(.0040), (x * .0665, y * .0535, .0968), euler(x=90, z=x * y * 14)), 'steel', share='bolt.004f')
    # Hood: one pressed sheet over the brow and down the temples, with a drip edge.
    hood = Sheet(hood_place, [(-.118, .018), (-.070, 0), (.070, 0), (.118, .018), (.128, .080), (.106, .178), (.078, .190), (-.078, .190), (-.106, .178), (-.128, .080)],
                 (.018, .03, .03, .018, .03, .02, .02, .02, .02, .03), thick=.0044, raise_=.0044, flange=.0100, ramp=.007)
    j.add(hood.build(), 'paint')
    j.add(hood.bead((0, .040), (0, .160), .016, .0044, 8), 'paint')
    for s in (-1, 1):
        j.add(hood.bead((s * .036, .044), (s * .036, .156), .011, .0036, 8), 'paint')
    bolts(j, hood, [(-.104, .030), (.104, .030), (-.114, .086), (.114, .086), (-.092, .172), (.092, .172), (0, .181)], .0042)
    for s in (-1, 1):
        # Ear housings with their bearing, and the chin bar bolted to them.
        j.add(turned([(s * .066, .040), (s * .080, .040), (s * .084, .037), (s * .084, .029), (s * .081, .027), (s * .081, .019), (s * .088, .017), (s * .093, .011)], at=(0, -.010, -.014), seg=18), 'steel')
        j.add(torus(.0335, .0032, 'x', (s * .0845, -.010, -.014), 28, 6), 'black')
        for i in range(6):
            t = i * math.tau / 6
            j.add(move(bolt(.0024, .0018), (s * .0842, -.010 + .0330 * math.sin(t), -.014 + .0330 * math.cos(t)), euler(z=-90 * s)), 'brass', share=f'ear{s}')
        j.add(move(block((.010, .026, .022), .004), (s * .0845, -.050, .004)), 'cast')
    bar = [(-.0855, -.050, .004), (-.0865, -.060, .050), (-.080, -.071, .092), (-.056, -.078, .114), (0, -.080, .121), (.056, -.078, .114), (.080, -.071, .092), (.0865, -.060, .050), (.0855, -.050, .004)]
    j.add(tube(bar, .0056, 10, 6), 'yellow')
    for s in (-1, 1):
        j.add(rod((s * .044, -.079, .116), (s * .044, -.064, .092), .0042), 'steel')
    # Cooling ribs, connectors and a stub aerial behind.
    for i in range(6):
        j.add(move(block((.104, .0060, .022), .0016, 1), (0, .046 - i * .0135, -.098)), 'cast', share='headfin')
    j.add(move(block((.112, .090, .008), .003), (0, .012, -.0935)), 'black')
    for x in (-.034, 0, .034):
        j.add(move(turned([(-.004, .0095), (.010, .0095), (.012, .0075), (.016, .0075)], 'z', seg=12), (x, -.050, -.094), euler(y=180)), 'brass', share='socket')
    hose(j, [(.034, -.050, -.106), (.040, -.062, -.124), (.034, -.088, -.112), (.022, -.092, -.070)], .0050, 'red', ends=False)
    hose(j, [(-.034, -.050, -.106), (-.040, -.062, -.124), (-.034, -.088, -.112), (-.022, -.092, -.070)], .0044, 'rubber', ends=False)
    j.add(move(turned([(0, .0085), (.010, .0085), (.012, .0048), (.066, .0040), (.070, .0055), (.076, .0055)], 'y', seg=10), (.058, .052, -.080), euler(x=-14, z=-6)), 'black')
    return j


hood_y = bends((0, .080), (.030, .090), (.128, .090), (.200, .064), r=.008)
hood_w = bends((0, .083), (.030, .0865), (.120, .0865), (.200, .076), r=.008)


@lru_cache(None)
def hood_section(w, y):
    line = [A(-.02, y), A(.050, y), A(w, y - .030), A(w + .001, y - .160)]
    path = rounded([*line, A(-.02, y - .160)], [0, .016, .016, 0, 0], 5)[6:]
    path = [A(0, y)] + path[:12] + [A(w + .001, y - .160)]
    return np.array(path), np.r_[0, np.cumsum([np.linalg.norm(b - a) for a, b in zip(path, path[1:])])]


def hood_place(s, t, h):
    """From the brow (t=0, well ahead of the glass) back over the skull; s folds down the temples."""
    path, run = hood_section(round(hood_w(t), 6), round(hood_y(t), 6))
    q = abs(s)
    at = lambda q, k: float(np.interp(q, run, path[:, k]))
    dx, dy = at(q + .002, 0) - at(max(0, q - .002), 0), at(q + .002, 1) - at(max(0, q - .002), 1)
    n = math.hypot(dx, dy)
    x, y = at(q, 0) - h * dy / n, at(q, 1) + h * dx / n
    return x if s >= 0 else -x, y, .128 - t


# ----------------------------------------------------------------------- rotor
def cradle():
    j = Joint('cradle')
    j.add(turned([(-.050, .009), (-.046, .012), (-.040, .006), (.040, .006), (.046, .012), (.050, .009)], 'y', seg=14), 'steel')
    return j


def rotor():
    j = Joint('rotor')
    # A turned rim, three cast spokes and two brass balance weights.
    n, prof, p, f = 32, [(.0500, -.0060), (.0515, -.0075), (.0670, -.0075), (.0690, -.0050), (.0690, .0050), (.0670, .0075), (.0515, .0075), (.0500, .0060)], [], []
    for i in range(n):
        a = i * math.tau / n
        p += [(r * math.cos(a), y, r * math.sin(a)) for r, y in prof]
    for i in range(n):
        for k in range(8):
            f.append((i * 8 + k, i * 8 + (k + 1) % 8, (i + 1) % n * 8 + (k + 1) % 8, (i + 1) % n * 8 + k))
    j.add((np.array(p), f), 'steel')
    j.add(turned([(-.011, .013), (-.009, .017), (.009, .017), (.011, .013)], 'y', seg=16), 'steel')
    for i in range(3):
        a = i * math.tau / 3
        j.add(tube([(math.cos(a) * .012, 0, math.sin(a) * .012), (math.cos(a + .14) * .034, 0, math.sin(a + .14) * .034), (math.cos(a + .34) * .055, 0, math.sin(a + .34) * .055)], .0050, 6, 3), 'cast')
    for s in (-1, 1):
        j.add(move(block((.013, .019, .026), .0025), (s * .0585, 0, 0)), 'brass')
    return j


def ram(kind):
    """A hydraulic ram in two rigid halves; the rod slides in the barrel."""
    spec = RAMS[kind]
    H, R, r = spec['housing'], spec['rod'], spec['r']
    barrel, shaft = Joint(kind + 'Barrel'), Joint(kind + 'Rod')
    barrel.add(turned(drum(-.008, .008, r * .72, .0015), seg=14), 'cast')
    barrel.add(turned([(.004, r * .55), (.010, r * .92), (.013, r), (H - .016, r), (H - .015, r * 1.16), (H - .002, r * 1.16), (H, r * 1.0), (H, r * .60)], 'y', seg=18), 'steel')
    barrel.add(turned(drum(H * .40, H * .40 + .012, r * 1.12, .001), 'y', seg=18), 'black')
    barrel.add(move(turned([(0, r * .30), (r * .5, r * .30), (r * .6, r * .22)], 'x', seg=6), (r * .86, H * .84, 0)), 'brass')
    shaft.add(turned(drum(-.008, .008, r * .72, .0015), seg=14), 'cast')
    shaft.add(turned([(-R, r * .40), (-R + .002, r * .46), (-.012, r * .46), (-.010, r * .62), (-.002, r * .62)], 'y', seg=14), 'steel')
    return [barrel, shaft]


def tray():
    j = Joint('tray')
    j.add(move(block((.520, .016, .290), .007, 1), (0, 0, 0)), 'steel')
    j.add(move(block((.460, .004, .235), .0015, 1), (0, .010, 0)), 'rubber')
    for s in (-1, 1):
        j.add(tube([(s * .250, .006, -.085), (s * .280, .032, -.085), (s * .283, .034, -.070), (s * .283, .034, 0), (s * .283, .034, .070), (s * .280, .032, .085), (s * .250, .006, .085)], .008, 8, 4), 'black')
    return j


def robot():
    parts = [chassis(), neck(), head(), cradle(), rotor(), tray(), upper_arm(), forearm(), hand(), thumb(), thigh(), link(), shin(), foot()]
    parts += [finger(k) for k in range(3)]
    for kind in RAMS:
        parts += ram(kind)
    return parts
