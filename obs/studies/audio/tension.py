"""A voice under strain, from one that talks calmly: higher, livelier, pressed, while the throat stays the same size.

The pitch is moved period by period (PSOLA), so that the man does not turn into a smaller one, as he would played faster.
"""
import numpy as np


def pitch(a, rate, low=60, high=330):
    """The pitch every 5 ms, 0 where there is none."""
    hop, size = rate // 200, rate // 25
    padded, out = np.pad(a, (size // 2, size)), []
    for i in range(0, len(a), hop):
        w = padded[i:i + size] * np.hanning(size)
        c = np.fft.irfft(np.abs(np.fft.rfft(w, 2 * size)) ** 2)[:size]
        c = c / np.fft.irfft(np.abs(np.fft.rfft(np.hanning(size), 2 * size)) ** 2)[:size]
        k = rate // high + int(np.argmax(c[rate // high:rate // low]))
        loud = np.sqrt(np.mean(w ** 2)) > .04 * np.sqrt(np.mean(a ** 2)) + 1e-6
        out.append(rate / k if loud and c[k] > .5 * c[0] else 0)
    f = np.array(out)
    # (a period mistaken for two, or for half a one)
    middle = np.median(f[f > 0]) if (f > 0).any() else 0
    f = np.where(f > 1.8 * middle, f / 2, np.where((f > 0) & (f < .55 * middle), f * 2, f))
    for i in range(2, len(f) - 2):
        near = f[i - 2:i + 3]
        f[i] = np.median(near[near > 0]) if (near > 0).sum() >= 3 else 0
    return f


def repitch(a, rate, hertz, lively, tremor=0, seed=3):
    """hertz: the middle of his voice; lively: how many times wider the melody swings about its middle."""
    f, hop = pitch(a, rate), rate // 200
    if not (f > 0).any():
        return a
    middle = np.exp(np.mean(np.log(f[f > 0])))
    at = lambda i: f[min(len(f) - 1, int(i) // hop)]
    marks, i = [], 0
    while i < len(a):
        here = at(i)
        if not here:
            marks.append((i, rate // 100, False))
            i += rate // 100
            continue
        period = int(rate / here)
        if marks and marks[-1][2]:  # one period on, where the two look most alike
            before, reach = marks[-1][0], max(2, period // 6)
            piece = a[max(0, before - period // 2):before + period // 2]
            fits = [float(np.dot(piece, np.resize(a[c - (before - max(0, before - period // 2)):][:len(piece)], len(piece))))
                    for c in range(before + period - reach, before + period + reach) if c + period < len(a)]
            i = before + period - reach + int(np.argmax(fits)) if fits else before + period
        else:  # the first: the strongest beat
            i += int(np.argmax(np.abs(a[i:i + period])))
        if i >= len(a):
            break
        marks.append((i, period, True))
        i += period
    out, weight, places = np.zeros(len(a) + rate // 10), np.zeros(len(a) + rate // 10), np.array([m[0] for m in marks])
    t, dice = 0., np.random.default_rng(seed)
    while t < len(a):
        k = int(np.argmin(np.abs(places - t)))
        place, period, voiced = marks[k]
        window = np.hanning(2 * period + 1)
        source = np.zeros(2 * period + 1)
        first, last = max(0, place - period), min(len(a), place + period + 1)
        source[first - place + period:last - place + period] = a[first:last]
        start = int(t) - period
        cut = max(0, -start)
        out[start + cut:start + len(window)] += (source * window)[cut:]
        weight[start + cut:start + len(window)] += window[cut:]
        if voiced:
            # (at the edge of a breath there is no pitch to go by)
            here = at(place) or middle
            wanted = hertz * (here / middle) ** lively * (1 + tremor * dice.standard_normal())
            t += rate / np.clip(wanted, 60, 420)
        else:
            t += period
    return (out / np.maximum(weight, .5))[:len(a)]


def pressed(a, rate, effort, air=0, seed=5):
    """The brighter, denser sound of someone who speaks with force; air: breath over it."""
    f = np.fft.rfftfreq(len(a), 1 / rate)
    tilt = 1 + effort * (1.6 / (1 + ((f - 2700) / 1500) ** 2) - .45 / (1 + (f / 220) ** 4))
    a = np.fft.irfft(np.fft.rfft(a) * tilt, len(a))
    n = rate // 50
    level = np.sqrt(np.convolve(a ** 2, np.hanning(n) / np.hanning(n).sum(), 'same')) + 1e-5
    top = level.max()
    a = a * (np.maximum(level, .06 * top) / top) ** (-.35 * effort)
    if air:
        noise = np.random.default_rng(seed).standard_normal(len(a))
        noise = np.fft.irfft(np.fft.rfft(noise) * np.exp(-((f - 3000) / 2200) ** 2), len(a))
        a = a + noise / noise.std() * level * air
    return a
