"""The heavy sounds of the incident: capsules set down on the trolley and locked, the steps of what Curtis has become, and the
service robot he breaks, with the sparks it throws, his own voice where he comes to himself for a moment, and the cables he gets up into.

  python3 studies/audio/incident-effects.py            writes public/assets/obs/audio/incident-effects.mp3 and src/obs/incident-effects.js

Built from recordings that are in the cabin already (CC0, public/assets/obs/audio/CREDITS.md): boots on a metal deck, a hard case
coming down, rubber soles, a lock, a tray sliding, spoons, dry food poured out, a hair clipper. Played slower they are what a far larger weight does to the same deck.
Under them lie the thump of that weight and the ringing of the plate it falls on. Seeded: the same every time.
"""
import pathlib
import subprocess
import sys
import tempfile

import numpy as np

OBS = pathlib.Path(__file__).resolve().parents[2]
AUDIO = OBS / 'public/assets/obs/audio'
RATE = 44100
rng = np.random.default_rng(30)


def ffmpeg(*arguments, data=None):
    return subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, arguments)], check=True, capture_output=True, input=data).stdout


def recorded(name, speed=1., low=None, high=None):
    """A recording of the cabin at another speed, as loud as 1; only what lies between low and high (Hz)."""
    a = np.frombuffer(ffmpeg('-i', AUDIO / (name if '.' in name else f'{name}.wav'), '-f', 'f32le', '-ar', RATE, '-ac', 1, '-'), '<f4').astype(float)
    a = np.interp(np.arange(0, len(a) - 1, speed), np.arange(len(a)), a)
    return band(a / np.abs(a).max(), low, high)


def band(a, low=None, high=None):
    f, x = np.fft.rfftfreq(2 * len(a), 1 / RATE), np.fft.rfft(a, 2 * len(a))
    if low:
        x = x / (1 + (low / np.maximum(f, 1e-3)) ** 4) ** .5
    if high:
        x = x / (1 + (f / high) ** 4) ** .5
    return np.fft.irfft(x)[:len(a)]


def thump(seconds, start, end, dies, attack=.004):
    """The weight itself: a tone that falls as the deck gives way under it."""
    t = np.arange(int(seconds * RATE)) / RATE
    f = end + (start - end) * np.exp(-t / .035)
    return np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.exp(-t / dies) * np.minimum(1, t / attack)


def plate(seconds, tones, longest, shortest, contact=.004):
    """Sheet steel struck by something soft: its own tones, the low ones longest."""
    t = np.arange(int(seconds * RATE)) / RATE
    out = np.zeros(len(t))
    for i, f in enumerate(tones):
        u = i / (len(tones) - 1)
        f *= rng.uniform(.975, 1.025)
        dull = 1 / (1 + (f * contact * 2.2) ** 2)
        for split in (1, 1.013):                         # (two of them a little apart: it beats, as a real sheet does)
            out += dull * (1 - .45 * u) * np.sin(2 * np.pi * f * split * t + rng.uniform(0, 6.28)) * np.exp(-t / (longest * (shortest / longest) ** u))
    return out * np.minimum(1, t / .002) / np.abs(out).max()


def mixed(seconds, *layers):
    out = np.zeros(int(seconds * RATE))
    for at, gain, a in layers:
        i = int(at * RATE)
        n = min(len(a), len(out) - i)
        out[i:i + n] += gain * a[:n]
    return out


def finished(a, drive, fade=.12, low=52):
    """Without what no loudspeaker gives; pressed as a loud thing presses the ear: the low tones get overtones that a small loudspeaker can show."""
    a = band(band(a, low), low * .8)
    a = np.tanh(drive * a / np.abs(a).max()) / np.tanh(drive)
    n, k = int(fade * RATE), int(.0015 * RATE)
    a[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    a[:k] *= np.linspace(0, 1, k)
    return a / np.abs(a).max()


def weight(a):
    """How loud it is to an ear (A), the loudest tenth of a second."""
    f = np.fft.rfftfreq(len(a), 1 / RATE) ** 2
    curve = 12194 ** 2 * f ** 2 / ((f + 20.6 ** 2) * np.sqrt((f + 107.7 ** 2) * (f + 737.9 ** 2)) * (f + 12194 ** 2)) * 1.2589
    b, n = np.fft.irfft(np.fft.rfft(a) * curve, len(a)) ** 2, int(.1 * RATE)
    return np.sqrt(np.convolve(b, np.ones(n) / n, 'valid').max())


# A capsule comes down the last two centimetres: one end first, then the other, and the trolley gives and creaks under it.
def load(k):
    s = (1, .94)[k]
    return finished(mixed(1.75,
        (0, .62, thump(.9, 92 * s, 52 * s, .20)), (.004, .55, thump(.7, 158 * s, 97 * s, .13)),
        (0, .62, plate(1.6, np.array([49, 73, 101, 139, 187, 252, 334, 421, 548, 702]) * s, .46, .13)),
        (.002, 1.35, recorded('metal', .44 * s, 80, 3400)), (.010, .95, recorded('metal', .66 * s, 140, 5200)),
        (.006, 1.0, recorded('step-metal-boots-2', .50 * s, 90, 3200)),
        (.014, .20, recorded('latch', .62)), (.052, .15, recorded('latch', .80)),
        (.082, .40, thump(.5, 104 * s, 60 * s, .10)), (.082, 1.0, recorded('metal', .52 * s, 90, 4200)), (.086, .70, recorded('step-metal-boots-3', .58, 110, 3400)),
        (.215, .11, recorded('latch', .70)), (.34, .07, recorded('latch', .57)),
        (.17, .16, recorded('bed-slide', .62, 70, 900)[int(.9 * RATE):int(1.9 * RATE)] * np.hanning(RATE))), 2.1, .35)


# The clamps go over: one takes hold, then all of them home, and what air is left goes out.
def lock(k):
    s = (1, .95)[k]
    return finished(mixed(.95,
        (0, .45, recorded('latch', .50 * s)), (0, .55, recorded('appliance-lid', .62 * s, 60)),
        (.135, .80, thump(.4, 126 * s, 71 * s, .075)), (.135, .95, recorded('metal', .62 * s, 80, 5200)), (.138, .55, recorded('latch', .42 * s)), (.141, .45, recorded('appliance-lid', .50 * s, 50)),
        (.135, .30, plate(.7, np.array([83, 128, 197, 291, 433, 611, 884]) * s, .22, .06, .002)),
        (.19, .10, recorded('door-close-air-motor', .72, 500, 4200))), 1.7, .2)


# Claws touch first, then the pad with all that weight behind it, and the deck booms; the hand rolls on over its edge and tears free.
def claws(n, first, gain):
    return [(max(0, first + i * rng.uniform(.005, .011)), gain * rng.uniform(.5, 1), recorded('latch', rng.uniform(.78, 1.15), 1500)[:int(.045 * RATE)] * np.linspace(1, 0, int(.045 * RATE)) ** 2) for i in range(n)]


def step(k):
    s, pad, deck = (1, .93, 1.05, .97)[k], (1, 2, 3, 1)[k], (3, 1, 2, 2)[k]
    return finished(mixed(.92, *claws(4, 0, .20),
        (.024, .55, thump(.5, 112 * s, 60 * s, .095)), (.024, 1.35, recorded(f'step-rubber-{pad}', .58 * s, 80, 3200)),
        (.026, 1.25, recorded(f'step-metal-boots-{deck}', .54 * s, 90, 4000)),
        (.024, .34, plate(.85, np.array([61, 88, 124, 166, 218, 291, 377, 472, 613]) * s, .30, .07, .006)),
        (.092, .70, recorded(f'step-rubber-{pad % 3 + 1}', .52 * s, 90, 2400)), (.092, .20, thump(.3, 90 * s, 58 * s, .06)),
        (.27 + .02 * k, .13, recorded('bed-slide', 1.7, 1100, 5200)[int(.15 * RATE):int(.33 * RATE)] * np.hanning(int(.33 * RATE) - int(.15 * RATE)))), 1.9)


# The same on an open steel step: less boom, more ring, and the frame of the stairs answers.
def tread(k):
    s, deck = (1, .92, 1.06)[k], (2, 3, 1)[k]
    return finished(mixed(1.0, *claws(3, 0, .26),
        (.020, .42, thump(.4, 128 * s, 70 * s, .075)), (.020, .85, recorded(f'step-rubber-{deck}', .60 * s, 80, 2600)),
        (.021, 1.45, recorded(f'step-metal-boots-{deck}', .64 * s, 100, 5400)),
        (.020, .52, plate(.95, np.array([97, 143, 201, 268, 356, 481, 652, 890, 1190]) * s, .36, .10, .002)),
        (.085, .26, recorded(f'step-metal-boots-{deck % 3 + 1}', .72 * s, 120, 4200))), 1.8)


# Up the stairs he hauls himself: claws rake over the edge and take hold.
def scrape(k):
    s = (1, 1.12)[k]
    rake = recorded('bed-slide', 1.35 * s, 700, 6000)[int(.1 * RATE):int(.42 * RATE)]
    return finished(mixed(.80, (0, .85, rake * np.linspace(.3, 1, len(rake)) ** 1.5 * np.minimum(1, np.linspace(6, 0, len(rake)))), *claws(4, .20, .34),
        (.27, .40, thump(.35, 118 * s, 66 * s, .07)), (.27, 1.2, recorded(f'step-metal-boots-{k + 1}', .66 * s, 100, 5000)), (.27, .40, recorded('step-rubber-2', .60, 80, 2200))), 1.6)


def struck(name, *how):
    """The same from where it is struck: played slowly, a recording has a gap before that."""
    a = recorded(name, *how)
    return a[max(0, int(np.argmax(np.abs(a) > .22)) - int(.002 * RATE)):]


def run_down(name, seconds, start, end, low, high):
    """A motor that has lost its current: slower and slower, and it stands."""
    a = np.frombuffer(ffmpeg('-i', AUDIO / f'{name}.wav', '-f', 'f32le', '-ar', RATE, '-ac', 1, '-'), '<f4').astype(float)
    u = np.linspace(0, 1, int(seconds * RATE))
    b = np.interp(np.cumsum(start * (end / start) ** u) % (len(a) - 1), np.arange(len(a)), a)
    return band(b / np.abs(b).max(), low, high) * (1 - u) ** 1.3 * np.minimum(1, u / .02)


# He brings both fists down on the robot. By the picture (incident-droid.js, seconds from the blow): the casing gives and the
# neck tears at once, the trunk is on the deck at .38 and once more at .56; the head at .46 and .72, and it rolls until 1.08.
def smash(k):
    crumple = [(.012 + .20 * u ** 1.4 + rng.uniform(0, .012), rng.uniform(.35, .75) * (1 - .55 * u), struck(rng.choice(['metal', 'chop', 'step-ladder-boots-2', 'step-metal-boots-3']), rng.uniform(.48, .95), 140, 5200)) for u in np.linspace(0, 1, 11)]
    tear = np.tanh(3.2 * recorded('bed-slide', .52, 180, 3600)[int(.35 * RATE):int(.78 * RATE)])
    tear = tear * np.interp(np.arange(len(tear)), np.linspace(0, len(tear), 7), [.1, .9, .45, 1, .5, .8, 0])
    fall = lambda at, g, s: [(at, .62 * g, thump(.8, 106 * s, 54 * s, .18)), (at, .40 * g, thump(.5, 171 * s, 102 * s, .11)), (at + .002, 1.25 * g, struck('metal', .45 * s, 80, 3600)),
        (at + .004, 1.15 * g, struck('step-metal-boots-2', .47 * s, 90, 3600)), (at + .019, .60 * g, struck('step-ladder-boots-3', .55 * s, 90, 3400)), (at, .50 * g, plate(1.3, np.array([53, 79, 112, 151, 206, 283, 377, 498, 655, 851]) * s, .42, .11)),
        (at + .034, .42 * g, struck('metal', .72 * s, 200, 6000))]
    head = lambda at, g, s: [(at, .55 * g, struck('meal-cutlery-2', .40 * s, 250, 6000)), (at, .70 * g, struck('metal', .86 * s, 150, 6000)), (at, .30 * g, thump(.3, 188 * s, 118 * s, .05)),
        (at, .30 * g, plate(.8, np.array([318, 467, 702, 981, 1386, 1933]) * s, .20, .06, .001))]
    roll = [(at, .20 * (1 - .75 * i / 7), struck(f'step-ladder-boots-{i % 3 + 1}', rng.uniform(.85, 1.1), 180, 5000)) for i, at in enumerate(.76 + .34 * np.linspace(0, 1, 8) ** .85)]
    bits = [(at, .17 * np.exp(-at / .8) * rng.uniform(.4, 1), struck(rng.choice(['latch', 'meal-cutlery-1', 'meal-cutlery-3', 'metal']), rng.uniform(.7, 1.5), 500)) for at in np.sort(rng.uniform(.16, 1.55, 17))]
    return finished(mixed(2.3,
        (0, .80, thump(1.1, 98, 45, .26)), (0, .55, thump(.8, 163, 92, .15)), (0, .62, plate(2.0, np.array([44, 67, 93, 128, 171, 233, 312, 405, 529, 688, 905]), .55, .12)),
        (.001, 1.55, struck('metal', .34, 80, 3400)), (.004, 1.20, struck('metal', .53, 120, 5400)), (.003, 1.30, struck('step-metal-boots-1', .42, 80, 3400)), (0, .85, struck('metal', .92, 300, 9000)), (.002, .40, struck('latch', .70, 700)), (.001, .45, struck('chop', .60, 200, 9000)), (.008, .80, struck('step-ladder-boots-1', .46, 80, 3000)),
        *crumple, (.035, .46, tear), (.10, .50, struck('latch', .40)), (.118, .34, struck('meal-cutlery-3', .34, 300, 6000)),
        *fall(.38, .92, 1), *fall(.56, .40, 1.12), *head(.46, .60, 1), *head(.72, .38, 1.07), *roll, *bits,
        (.05, .17, run_down('hair-clipper', 1.35, 1.05, .16, 110, 3200))), 2.4, .45)


# The current in its neck, laid open: it cracks across, spits and buzzes, and the sparks rain on the deck. They are seen for
# .6 s (incident-droid.js) and heard no longer than the last of them takes to go out.
def sparks(k):
    n = int(1.15 * RATE)
    t = np.arange(n) / RATE
    burning = np.exp(-t / .27) * np.minimum(1, t / .001)
    # The arc strikes and breaks off, never evenly, and each time anew with every half wave of the supply.
    held, at = np.zeros(n), 0.
    while at < .60:
        on = rng.uniform(.012, .060)
        held[int(at * RATE):int((at + on) * RATE)] = rng.uniform(.45, 1)
        at += on + rng.uniform(.006, .020 + .09 * at)
    held = np.convolve(held, np.hanning(66) / np.hanning(66).sum(), 'same')
    wave = np.abs(np.sin(2 * np.pi * 57 * t + k)) ** .6
    buzz = lambda name, speed, low, high: band(np.tanh(5 * np.resize(recorded(name, speed), n)), low, high)
    arc = (.55 * buzz('hair-clipper', 2.2, 1300, 9500) + .42 * buzz('electric-shaver', 1.45, 500, 7000) + .55 * band(rng.standard_normal(n) * .5, 2200, 12500)) * wave * held * burning
    hum = buzz('electric-shaver', .42, 110, 1100) * held * burning
    # Single discharges, thick at first; each a crack of a millisecond or less.
    spits = np.zeros(n)
    at = 0.
    while at < .85:
        m = int(rng.uniform(.0006, .0040) * RATE * 4)
        i = int(at * RATE)
        m = min(m, n - i)
        spits[i:i + m] += rng.lognormal(-.6, .7) * np.exp(-at / .34) * rng.standard_normal(m) * np.exp(-np.arange(m) / (m / 5))
        at += rng.exponential(.0042 + .030 * at ** 1.3)
    spits = band(spits / np.abs(spits).max(), 1100, 13500)
    rain = recorded('kibble-pour', (1.75, 1.95)[k], 2300, 12500)[int((.10, .55)[k] * RATE):][:n]
    rain = rain / np.abs(rain).max() * np.interp(np.arange(len(rain)) / RATE, [0, .05, .20, .45, .75, 1.1], [0, .35, 1, .75, .28, 0])
    crack = lambda s: mixed(.12, (0, 1, band(rng.standard_normal(int(.05 * RATE)) * np.exp(-np.arange(int(.05 * RATE)) / (.0055 * RATE)), 700, 13000) * .5), (0, .8, recorded('chop', 1.7 * s, 400)[:int(.1 * RATE)]), (.001, .7, recorded('latch', 1.6 * s, 900)[:int(.09 * RATE)]))
    again = (.155, .172)[k]
    return finished(mixed(1.15, (0, .95, crack(1)), (again, .55, crack(1.12)), (again + .19, .34, crack(.94)), (.53, .22, crack(1.2)),
        (0, .85, arc), (0, .26, hum), (0, .80, spits), (.02, .42, rain)), 1.9, .3, 95)


# Curtis, for a moment himself (incident-waking.js). His own recorded cries: the two groans over his arm, and the scream with
# which he changed, up to where it stops being his. Slower, and shaken by what holds him.
def voice(name, start, seconds, speed, low=110, high=6500):
    a = recorded(name, speed, low, high)[int(start / speed * RATE):int((start + seconds) / speed * RATE)]
    n, k = int(.10 * RATE), int(.012 * RATE)
    a[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    a[:k] *= np.linspace(0, 1, k)
    return a / np.abs(a).max()


def shaken(a, deep, rate=9.6):
    t = np.arange(len(a)) / RATE
    return a * (1 - deep * (.5 + .5 * np.sin(2 * np.pi * rate * t + 1.3 * np.sin(2 * np.pi * 1.7 * t))))


def gasp(k):
    return finished(mixed(1.05, (0, 1, shaken(voice('curtis-groan.mp3', 1.0, .70, .74), .35)), (.02, .35, voice('curtis-groan.mp3', 1.0, .60, .60, 90, 1500))), 1.3, .15, 90)


def strain(k):
    a = shaken(voice('curtis-groan.mp3', .04, .80, .58, 130, 3800), .72)
    return finished(mixed(1.6, (0, 1, a), (.10, .30, shaken(voice('curtis-groan.mp3', .10, .60, .47, 90, 1300), .6, 11.4))), 1.2, .25, 90)


def cry(k):
    a = shaken(voice('incident-voices.mp3', 2.02, 1.10, .76), .28, 11)
    under = voice('incident-voices.mp3', 2.02, .80, .52, 90, 2400)
    return finished(mixed(1.6, (0, 1, a), (.12, .42, under)), 1.5, .45, 90)


def breath(k):
    return finished(mixed(.95, (0, 1, shaken(voice('curtis-groan.mp3', (.02, 1.02)[k], .55, .63, 160, 3000), .55))), 1.1, .3, 100)


# And it has him again: his cry breaks, and what comes after is none of his.
def roar(k):
    t = np.arange(int(2.0 * RATE)) / RATE
    beast = mixed(2.0, (0, 1, voice('incident-voices.mp3', 7.87, 1.06, .56, 60, 6000)), (.06, .70, voice('incident-voices.mp3', 4.95, 1.05, .60, 60, 5200)), (.02, .55, voice('incident-voices.mp3', 7.87, .85, .43, 50, 1800)))
    beast *= 1 - .35 * (.5 + .5 * np.sin(2 * np.pi * 27 * t)) * np.exp(-t / 1.2)
    return finished(mixed(2.1, (0, .55, voice('incident-voices.mp3', 2.62, .30, .86)), (.13, 1, beast), (.13, .30, thump(.9, 118, 61, .25))), 2.0, .4, 60)


# His head heaves up a bundle of power cables, copper in rubber: they give by fits and starts and groan in their glands, and
# the clamps shift on them.
def heave(k):
    n = int(1.75 * RATE)
    t = np.arange(n) / RATE
    catch = np.convolve(np.repeat(rng.uniform(.15, 1, 1 + n // 2600), 2600)[:n], np.hanning(1500) / np.hanning(1500).sum(), 'same')
    groan = np.resize(recorded('bed-slide', .30, 95, 1500)[int(1.2 * RATE):int(3.4 * RATE)], n)
    groan = np.tanh(2.6 * groan / np.abs(groan).max()) * catch * np.interp(t, [0, .25, .9, 1.35, 1.75], [0, .75, 1, .55, 0])
    rub = lambda i, s, at, g: (at, g, recorded(f'step-rubber-{i}', s, 130, 2200))
    return finished(mixed(1.75, (0, .85, groan), rub(1, .34, .02, .95), rub(3, .31, .55, .60), rub(2, .36, 1.05, .38),
        *[(at, g, struck('latch', s, 200, 4200)) for at, g, s in ((.05, .30, .44), (.42, .17, .52), (.98, .13, .47))]), 1.5, .3, 85)


# And they drop back into the way they hang: a dull weight, the clamps knock once, and that is all.
def slump(k):
    return finished(mixed(1.0, (0, .60, thump(.5, 96, 54, .10)), (0, 1.0, struck('step-rubber-2', .40, 80, 2400)), (.012, .55, struck('metal', .40, 90, 2600)),
        (.016, .42, struck('latch', .46, 200, 5200)), (.13, .30, struck('step-rubber-1', .46, 90, 2000)), (.145, .20, struck('latch', .54, 220, 4600)), (.34, .07, struck('latch', .50, 220, 4000))), 1.7, .3, 70)


TAKES = {'load': (load, 2, .080), 'lock': (lock, 2, .052), 'stomp': (step, 4, .036), 'tread': (tread, 3, .038), 'scrape': (scrape, 2, .030),
         'smash': (smash, 1, .115), 'sparks': (sparks, 2, .088),
         'gasp': (gasp, 1, .050), 'strain': (strain, 1, .040), 'cry': (cry, 1, .085), 'breath': (breath, 2, .028), 'roar': (roar, 1, .100), 'heave': (heave, 1, .048), 'slump': (slump, 1, .055)}   # how loud (weight)


def main():
    reel, table, at = [np.zeros(int(.1 * RATE))], {}, .1
    for name, (make, n, loud) in TAKES.items():
        for k in range(n):
            a = make(k)
            a = a / weight(a) * loud
            table.setdefault(name, []).append([at, len(a) / RATE])
            reel += [a, np.zeros(int(.08 * RATE))]
            at = sum(map(len, reel)) / RATE
            f, P = np.fft.rfftfreq(len(a), 1 / RATE), np.abs(np.fft.rfft(a)) ** 2
            shares = [10 * np.log10(P[(f >= lo) & (f < hi)].sum() / P.sum()) for lo, hi in ((20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 8000))]
            print(f'{name} {k + 1}: {len(a) / RATE:.2f} s, peak {np.abs(a).max():.2f}, by octaves from 20/60/120/250/500/1k/2k', ' '.join(f'{x:.0f}' for x in shares))
    reel = np.concatenate(reel)
    assert np.abs(reel).max() < .98, np.abs(reel).max()
    with tempfile.TemporaryDirectory() as folder:
        target = pathlib.Path(folder) / 'reel.mp3'
        ffmpeg('-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', -1, target, data=reel.astype('<f4').tobytes())
        back = np.frombuffer(ffmpeg('-i', target, '-f', 'f32le', '-ar', RATE, '-ac', 1, '-'), '<f4')
        probe = reel[int(.1 * RATE):int(.6 * RATE)]
        late = max(range(-2400, 2400), key=lambda d: float(np.dot(back[int(.1 * RATE) + d:int(.1 * RATE) + d + len(probe)], probe))) / RATE
        (AUDIO / 'incident-effects.mp3').write_bytes(target.read_bytes())
    rows = ''.join(f"  {name}:{str([[round(t + late, 3), round(s, 3)] for t, s in takes]).replace(' ', '')},\n" for name, takes in table.items())
    (OBS / 'src/obs/incident-effects.js').write_text('// Written by studies/audio/incident-effects.py. Where each take lies in incident-effects.mp3 [from, seconds].\nexport const EFFECTS={\n' + rows + '};\n')
    print('late', round(late, 4), 'reel', round(len(back) / RATE, 3), 's', (AUDIO / 'incident-effects.mp3').stat().st_size, 'bytes')
    if '--raw' in sys.argv:
        pathlib.Path(sys.argv[-1]).write_bytes(reel.astype('<f4').tobytes())


main()
