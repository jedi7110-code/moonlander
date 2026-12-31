"""Milo's English lines and Curtis's as made in Google AI Studio (studies/audio/gemini/), fitted for the cabin.

  python3 studies/audio/gemini-lines.py <out> [line ...]     fit the lines, to be listened to
  python3 studies/audio/gemini-lines.py <out> --cabin        ... and put all of them into the cabin

For every line there is a file for: the silence round it goes, his voice gets as loud as in the line it replaces, a sharp s
is softened, and the mouth gets its times. Nobody tells when which sound is heard, but the same words spoken by Kokoro came with that
(milo-lines/reference-en.*): the two recordings are laid over each other phrase by phrase, and the marks move with them.
Writes <out>/<line>.f32 (24 kHz) and <out>/lines.json. --cabin puts them behind the cries in incident-voices.mp3 and
their times into src/obs/milo-voice.js; the length it prints belongs into sound-library.js.
"""
import json
import pathlib
import subprocess
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from tension import pitch
OBS = HERE.parents[1]
RATE = 24000
CRIES = 21.45  # s of recorded cries at the head of the reel (incident-audio.js)
ROOM = {'hurt': 2.31, 'curtis': 1.39, 'wait': 2.90, 'stop': 1.40, 'sorry': 1.81,  # s: incident-lines.js
        'itsme': 3.00, 'back': 1.95, 'dont1': 1.50, 'dont2': 1.60, 'run': 3.00,  # (called out in the fight: incident-battle.js)
        'name': .75, 'why': 2.10, 'moon': 4.10, 'infected': 1.70, 'leave': 1.60, 'out': 3.10, 'fit': 4.05}

# Lines Kokoro never spoke: as loud as this one of his. Their marks are all read by hand (READ).
LIKE = {'wait': 'stop', 'itsme': 'stop', 'back': 'stop', 'dont1': 'stop', 'dont2': 'stop', 'run': 'stop', 'name': 'dead', 'why': 'dead', 'moon': 'dead', 'infected': 'dead', 'leave': 'dead', 'out': 'dead', 'fit': 'dead'}
# Where a line lies in its recording, if that holds more than the line [file, from, to] (s): the pauses between what
# he says over Curtis are the film's (incident-lines.js), and the breath before a shout goes.
PART = {'dont2': ('dont2', .30, None), 'name': ('after', 0, 1.30), 'why': ('after', 2.60, 5.60), 'moon': ('after', 7.40, 12.60), 'infected': ('after', 14.80, None),
        'leave': ('leave', 0, 2.20), 'out': ('leave', 2.70, None)}
# Said over Curtis's cry, or hardly aloud: the soft words of it brought up toward the loud ones, by up to so many dB.
EVEN = {'wait': 14, 'name': 7, 'why': 7, 'moon': 9, 'infected': 7, 'leave': 7, 'out': 7, 'fit': 7}
# Half of it is breath, and the tone alone says too little of how loud it is: brought up to the lines that follow it.
LOUDER = {'name': 1.15, 'why': 1.20, 'moon': 1.32, 'infected': 1.13, 'leave': 1.20, 'out': 1.12, 'fit': 1.26}
# Curtis (gemini/curtis/): how loud the tone of his voice becomes, and the longest a line may be (s).
CURTIS, HIS_LOUD = {'arm': 2.70, 'swelling': 5.00, 'inhere': 3.40, 'cantstop': 2.40, 'killme': 7.20, 'helpme1': 4.90, 'helpme2': 5.60}, .20
# What he gets out as the creature (incident-waking.js, incident-battle.js): parts of the recordings [file, from, to], a number: s of
# silence. He breathes heavily between the words; one breath is kept where it leads into a word, the long waits go. `killme` is two
# recordings, one said after the other (the user, 2026-12-31).
PIECES = {
    'inhere': [('inhere', 0, 1.02), .06, ('inhere', 1.40, 2.26), .16, ('inhere', 2.90, 3.24), .02, ('inhere', 3.40, 4.33)],
    'cantstop': [('cantstop', .06, .74), .42, ('cantstop', 1.66, 2.80)],
    'killme': [('killme-1', .05, .74), .10, ('killme-1', 1.42, 2.08), .06, ('killme-1', 3.42, 4.62), .10, ('killme-1', 6.04, 7.02), .16, ('killme-1', 7.46, 8.12),
               .22, ('killme-2', 0, .60), .16, ('killme-2', 1.72, 2.56), .34, ('killme-2', 3.50, 4.36)],
    'helpme1': [('helpme-1', .48, 1.52), .05, ('helpme-1', 2.04, 2.84), .06, ('helpme-1', 2.92, 3.18), .04, ('helpme-1', 3.28, 4.89)],
    'helpme2': [('helpme-2', .22, 1.03), .05, ('helpme-2', 1.66, 3.01), .05, ('helpme-2', 3.38, 5.76)]}
# How far the creature speaks with him in it (beastly(); the user, 2026-12-31: "make the lines sound like the monster as well").
BEAST = {'inhere': .7, 'cantstop': (.55, 1), 'killme': .7, 'helpme1': (.6, .8), 'helpme2': (.6, .8)}
# Where the word breaks and the creature screams on with him [file, s], and for how long (the user: "mix the end with the monster").
BREAKS = {'helpme1': (4.12, 1.75), 'helpme2': (4.25, 1.90)}
# Read off the recordings themselves (loudness, tone and hiss every 30 ms): in a word or two there is too little to lay over.
# They hold for the files as they are; a new take of a line needs its marks read again, or taken out here.
READ = {
    'hurt': '0.02c 0.11x 0.24c 0.28i 0.33c 0.43. 0.84u 0.90a 0.95c 1.03u 1.08o 1.20n 1.28. 1.65i 1.71c 1.77i 1.82c 1.86u 1.92x 2.01a 2.13m 2.20.',
    'curtis': '0.02c 0.07x 0.30c 0.36i 0.45c 0.58.',
    'stop': '0.02c 0.27a 0.53m 0.72.',
    'wait': '0.02o 0.10. 0.18o 0.26. 0.38u 0.44o 0.60. 0.71u 0.76o 0.86. 1.08x 1.13. 1.24u 1.28a 1.32c 1.37x 1.42e 1.56x 1.64. 1.76x 1.83. '
            '1.91u 1.96e 2.01i 2.05c 2.12. 2.33u 2.38e 2.42c 2.47. 2.55u 2.60e 2.65i 2.69c 2.76.',
    'itsme': '0.04c 0.08x 0.29c 0.33i 0.38c 0.55. 1.32i 1.37c 1.45m 1.55i 1.70. 2.17i 2.33c 2.40m 2.50a 2.60i 2.67c 2.73o 2.87.',
    'back': '0.04c 0.22e 0.30i 0.34m 0.37a 0.57c 0.70. 1.27c 1.30e 1.38c 1.42m 1.50a 1.75c 1.84.',
    'dont1': '0.04c 0.08o 0.16c 0.24m 0.33e 0.40i 0.45c 0.52m 0.59i 0.70c 0.82u 0.99c 1.03i 1.15c 1.36.',
    'dont2': '0.04c 0.08o 0.20n 0.30m 0.43e 0.51i 0.56c 0.62m 0.70i 0.81c 0.92u 1.11c 1.15i 1.28c 1.49.',
    'run': '0.04c 0.08u 0.16c 0.26i 0.42. 1.25c 1.29o 1.38c 1.50a 1.57m 1.61e 1.65c 1.67i 1.73c 1.82o 1.95c 2.04x 2.14. 2.44u 2.50a 2.66n 2.80.',
    'name': '0.04c 0.09x 0.29c 0.34i 0.43c 0.60.',
    'why': '0.05x 0.45a 0.61u 0.74c 0.78i 0.85c 0.90i 0.95c 1.08a 1.18m 1.31c 1.34u 1.42c 1.50i 1.68c 1.88.',
    'moon': '0.03c 0.06e 0.15c 0.36i 0.50c 0.64. 1.31a 1.40c 1.46x 1.50m 1.60u 1.76c 1.85. '
            '2.57x 2.66f 2.79u 3.10n 3.19c 3.36i 3.41c 3.59e 3.66i 3.74f 3.78i 3.88m 3.97.',
    'infected': '0.03i 0.15u 0.21x 0.26c 0.38i 0.42n 0.46f 0.58e 0.68c 0.81i 0.87c 0.92o 1.08c 1.15x 1.23c 1.32o 1.53n 1.62.',
    'leave': '0.05a 0.13i 0.21c 0.28a 0.42n 0.51c 0.56x 0.65i 0.86f 0.94i 1.01m 1.09i 1.28x 1.42.',
    'out': '0.08a 0.18i 0.24a 0.38f 0.45c 0.48u 0.53m 0.62u 0.71c 0.74i 0.79m 0.88a 0.99u 1.07. 2.12c 2.20u 2.29c 2.34x 2.41a 2.62c 2.79.',
    'fit': '0.02m 0.06x 0.19c 0.34. 0.97i 1.14u 1.27o 1.42n 1.48f 1.69i 1.79c 2.00. 3.15n 3.21a 3.31c 3.36x 3.41a 3.47i 3.52c 3.63i 3.74c 3.88.',
    'arm': '0.05a 0.40. 0.44m 0.48a 0.57i 0.65a 1.00x 1.14m 1.24. 1.70i 1.77c 1.82x 2.10c 2.39.',
    'swelling': '0.04x 0.14. 0.62i 0.66c 0.79u 0.84e 1.02i 1.10n 1.16. 1.36x 1.50. 1.74m 1.78a 1.90i 1.97m 2.04o 2.16c 2.28i 2.36c 2.42. 2.54x 2.64. '
                '2.68i 2.76c 3.04m 3.10a 3.28n 3.36i 3.50. 3.64x 3.80. 3.86i 3.92c 4.08m 4.14x 4.28n 4.36i 4.52. 4.76x 4.92.',
    'inhere': '0.02a 0.12e 0.19m 0.27x 0.37. 1.14c 1.56e 1.74n 1.87. 2.54e 2.63n 2.71e 2.85c 2.91e 3.04a 3.31.',
    'cantstop': '0.04a 0.18c 0.31a 0.58n 0.64. 1.14c 1.68a 1.79m 1.87e 2.02c 2.16.',
    'killme': '0.04m 0.08a 0.25n 0.32o 0.56. 0.84n 1.28. 1.55e 1.64a 1.88c 2.13. 2.79c 2.83e 2.98n 3.20. 3.58m 3.65e 3.95. '
              '4.35a 4.92. 5.15c 5.18e 5.42n 5.80. 6.34m 6.50e 6.80x 7.02.',
    'helpme1': '0.26m 0.33a 0.62n 0.68o 0.96. 1.07n 1.30. 1.46x 1.50e 1.62n 1.70m 1.80. 2.28m 2.55e 2.78a 3.10a 3.60a 4.10x 4.66.',
    'helpme2': '0.04m 0.10a 0.30n 0.38o 0.72. 1.31x 1.35e 1.52n 1.62m 1.76m 1.90e 2.14. 2.34m 2.42x 2.74e 3.08a 3.60a 4.20x 4.80.',
    'sorry': '0.02x 0.14. 0.72a 0.80m 0.90c 1.04o 1.16x 1.24i 1.41.',
}


def heard(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'], check=True, capture_output=True).stdout
    return np.frombuffer(raw, '<f4').astype(float)


def phrases(a, gap=.10):
    """Where he speaks, in seconds: parts with at least `gap` of silence between them."""
    n = RATE // 100
    level = np.array([np.sqrt(np.mean(a[i:i + n] ** 2)) for i in range(0, len(a) - n + 1, n)])
    on = level > .035 * level.max()
    out, i = [], 0
    while i < len(on):
        if on[i]:
            j = i
            while j < len(on) and on[j:j + int(gap * 100)].any():
                j += 1
            while not on[j - 1]:
                j -= 1
            if j - i > 5:
                out.append([i / 100, j / 100])
            i = j
        i += 1
    return out


def features(a):
    """The sound every 10 ms: a cepstrum of 13 and how it changes, each to the same scale; how loud, and whether voiced."""
    whole = a
    size, hop = 600, RATE // 100
    a = np.pad(a, size // 2)
    power = np.array([np.abs(np.fft.rfft(a[i:i + size] * np.hanning(size), 1024)) ** 2 for i in range(0, len(a) - size + 1, hop)])
    mel = lambda f: 2595 * np.log10(1 + f / 700)
    edge, at = np.linspace(mel(80), mel(7600), 34), mel(np.fft.rfftfreq(1024, 1 / RATE))
    bank = np.array([np.clip(np.minimum((at - edge[i]) / (edge[i + 1] - edge[i]), (edge[i + 2] - at) / (edge[i + 2] - edge[i + 1])), 0, 1) for i in range(32)])
    c = np.log(power @ bank.T + 1e-7 * power.max()) @ np.cos(np.pi / 32 * np.outer(np.arange(13), np.arange(32) + .5)).T
    c = (c - c.mean(0)) / (c.std(0) + 1e-6)
    level = 10 * np.log10(power.sum(1) / power.sum(1).max() + 1e-5)
    f = pitch(whole, RATE)                                   # (every 5 ms)
    voiced = np.array([float((f[max(0, 2 * i - 1):2 * i + 2] > 0).any()) for i in range(len(c))])
    return np.hstack([c, 1.5 * np.gradient(c, axis=0), np.clip(level, -35, 0)[:, None] / 6, 5 * voiced[:, None]])


def breath(a, part):
    """Air drawn in before he speaks: short, soft and without a tone."""
    piece = a[int(part[0] * RATE):int(part[1] * RATE)]
    return part[1] - part[0] < .35 and np.abs(piece).max() < .35 * np.abs(a).max() and not (pitch(piece, RATE) > 0).any()


def shorter(a, most):
    """Its longest pause cut down until the line fits, but never below a third of a second."""
    parts = phrases(a)
    over = len(a) / RATE - most
    if over <= 0 or len(parts) < 2:
        return a
    k = max(range(len(parts) - 1), key=lambda k: parts[k + 1][0] - parts[k][1])
    pause = parts[k + 1][0] - parts[k][1]
    cut = min(over + .05, pause - .33)
    if cut <= 0:
        return a
    first, n = int((parts[k][1] + (pause - cut) / 2) * RATE), int(.02 * RATE)
    last, u = first + int(cut * RATE), np.linspace(0, 1, n)
    return np.concatenate([a[:first], a[first:first + n] * (1 - u) + a[last:last + n] * u, a[last + n:]])


def laid_over(x, y):
    """For each moment of x the one of y that sounds the same."""
    d = np.linalg.norm(x[:, None] - y[None], axis=2)
    n, m = d.shape
    cost = np.full((n + 1, m + 1), 1e9)
    cost[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            cost[i, j] = d[i - 1, j - 1] + min(cost[i - 1, j - 1], cost[i - 1, j] + .6, cost[i, j - 1] + .6)
    i, j, path = n, m, []
    while i > 0 and j > 0:
        path.append((i - 1, j - 1))
        k = int(np.argmin([cost[i - 1, j - 1], cost[i - 1, j], cost[i, j - 1]]))
        i, j = (i - 1, j - 1) if k == 0 else (i - 1, j) if k == 1 else (i, j - 1)
    path = np.array(path[::-1])
    return np.array([path[path[:, 0] == i, 1].mean() for i in range(n)]) / 100


def mouth(old, marks, new):
    """The marks of the old recording, moved to where the same sounds are in the new one."""
    said = [[]]
    for mark in marks.split():
        t, sound = float(mark[:-1]), mark[-1]
        if sound == '.':
            said.append([])
        else:
            said[-1].append((t, sound))
    ends = [float(m[:-1]) for m in marks.split() if m[-1] == '.']
    said = [s for s in said if s]
    parts = phrases(new)
    if len(parts) > 1 and breath(new, parts[0]):
        parts = parts[1:]
    while len(parts) > len(said):                       # a pause that is no end of a phrase
        k = min(range(len(parts) - 1), key=lambda k: parts[k + 1][0] - parts[k][1])
        parts[k:k + 2] = [[parts[k][0], parts[k + 1][1]]]
    if len(parts) < len(said):                          # spoken in one breath
        said, ends, parts = [sum(said, [])], ends[-1:], [[parts[0][0], parts[-1][1]]]
    out = []
    for sounds, end, (a, b) in zip(said, ends, parts):
        first = max(0, sounds[0][0] - .03)
        x, y = (features(w[int(p * RATE):int(q * RATE)]) for w, p, q in ((old, first, end + .03), (new, a, b)))
        to = laid_over(x, y)
        for t, sound in sounds:
            at = a + to[min(len(to) - 1, max(0, int(round((t - first) * 100))))]
            out.append((max(at, out[-1][0] + .03 if out else 0), sound))
        out.append((max(b - .03, out[-1][0] + .04), '.'))
    return ' '.join(f'{t:.2f}{s}' for t, s in out)


def tone(a):
    """How loud his voice is where it has a tone, without the hiss of an s: three quarters of those moments are softer."""
    f, n = pitch(a, RATE), RATE // 200
    v = np.array([np.sqrt(np.mean(a[i * n:i * n + 2 * n] ** 2)) for i in range(len(f) - 2) if f[i] > 0])
    return np.percentile(v, 75)


def softer_s(a, most=1.2, burst=1.9):
    """An s no more than `most` times as loud as his voice: only what lies above 3 kHz is taken down, only while it is.
    And nothing at all more than `burst` times as loud."""
    limit, size, hop = most * tone(a), 480, 120
    w, f = np.hanning(size + 1)[:-1], np.fft.rfftfreq(size, 1 / RATE)
    high = np.clip((f - 2500) / 1000, 0, 1)
    pad = np.pad(a, size)
    out, weight = np.zeros(len(pad)), np.zeros(len(pad))
    for i in range(0, len(pad) - size + 1, hop):
        x = np.fft.rfft(pad[i:i + size] * w)
        hiss = np.sqrt(2 * np.sum(np.abs(x * high) ** 2) / size / np.sum(w ** 2))
        x = x * (1 - high * (1 - min(1, limit / max(hiss, 1e-9))))
        whole = np.sqrt(2 * np.sum(np.abs(x) ** 2) / size / np.sum(w ** 2))
        out[i:i + size] += np.fft.irfft(x * min(1, limit / most * burst / max(whole, 1e-9)), size) * w
        weight[i:i + size] += w ** 2
    return (out / np.maximum(weight, 1e-3))[size:size + len(a)]


def evened(a, most):
    """What he says softly brought up toward what he shouts: three quarters of the way, never the silence between."""
    n = int(.05 * RATE)
    level = np.sqrt(np.convolve(a ** 2, np.hanning(n) / np.hanning(n).sum(), 'same')) + 1e-9
    down = 20 * np.log10(level / level.max())
    lift = np.clip(-.75 * down, 0, most) * np.clip((down + 36) / 10, 0, 1)
    n = int(.09 * RATE)
    return a * 10 ** (np.convolve(lift, np.hanning(n) / np.hanning(n).sum(), 'same') / 20)


def fitted(a, loud, most, even=0):
    """Without the silence round it, as loud as the line it replaces. Dry: the cabin is put to it as it plays (cabin-room.js)."""
    parts = phrases(a)
    first, last = max(0, int((parts[0][0] - .04) * RATE)), min(len(a), int((parts[-1][1] + .08) * RATE))
    a = shorter(a[first:last], most).copy()
    n = RATE // 100
    a[:n] *= np.linspace(0, 1, n)
    a[-4 * n:] *= np.linspace(1, 0, 4 * n)
    if even:
        a = evened(a, even)
    a = softer_s(a)
    a = a / tone(a) * loud
    return np.tanh(a * 1.6) / 1.6


def joined(pieces):
    """Parts of recordings one after the other, and where in it a moment of a recording has come to lie."""
    out, places, at, k = [], [], 0, int(.012 * RATE)
    for piece in pieces:
        if isinstance(piece, tuple):
            file, first, last = piece
            a = heard(HERE / f'gemini/curtis/{file}.wav')[int(first * RATE):int(last * RATE)].copy()
            a[:k] *= np.linspace(0, 1, k)
            a[-2 * k:] *= np.linspace(1, 0, 2 * k)
            places.append((file, first, last, at / RATE))
        else:
            a = np.zeros(int(piece * RATE))
        out.append(a)
        at += len(a)
    return np.concatenate(out), lambda file, t: next(at + t - first for f, first, last, at in places if f == file and first <= t <= last)


def lower(a, ratio):
    """The same at the same pace from a larger throat: played slower, and then closed up again, piece by piece, each where it goes
    on smoothly from the last."""
    slow = np.interp(np.arange(0, len(a) - 1, ratio), np.arange(len(a)), a)
    size, hop, reach = int(.044 * RATE), int(.022 * RATE), int(.011 * RATE)
    slow, w = np.pad(slow, (reach, 2 * size + reach)), np.hanning(size + 1)[:-1]
    out, at = np.zeros(len(a) + 2 * size), 0
    for i in range(0, len(a), hop):
        want = int(i / ratio) + reach
        if i:
            goes_on = slow[at + hop:at + hop + size]
            near = slow[want - reach:want + reach + size]
            want += int(np.argmax(np.correlate(near, goes_on, 'valid'))) - reach
        at = min(want, len(slow) - 2 * size)
        out[i:i + size] += slow[at:at + size] * w
    return out[:len(a)]


def band(a, low=None, high=None):
    f, x = np.fft.rfftfreq(2 * len(a), 1 / RATE), np.fft.rfft(a, 2 * len(a))
    if low:
        x = x / (1 + (low / np.maximum(f, 1e-3)) ** 6) ** .5
    if high:
        x = x / (1 + (f / high) ** 6) ** .5
    return np.fft.irfft(x)[:len(a)]


def beastly(a, how):
    """The creature speaks with him: how much of it, 0 to 1, or [from, to] in the course of the line. His own voice stays what is
    understood (played deeper itself, or under more than this, the words are lost); below it the same from a chest twice his size, and
    from one deeper still, cords that flutter some thirty times a second, and air that rasps past them."""
    n = len(a)
    how, t = np.interp(np.linspace(0, 1, n), [0, 1], np.broadcast_to(how, 2)), np.arange(n) / RATE
    k = int(.03 * RATE)
    level = np.sqrt(np.convolve(a ** 2, np.hanning(k) / np.hanning(k).sum(), 'same'))
    turns = np.cumsum(31 + 6 * np.sin(2 * np.pi * 1.3 * t) + 4 * np.sin(2 * np.pi * 3.1 * t + 1)) / RATE
    flutter = .5 - .5 * np.cos(2 * np.pi * turns)
    air = band(np.random.default_rng(31).standard_normal(n), 80, 600)
    rasp = air / np.sqrt(np.mean(air ** 2)) * level * flutter
    deep = (1.43 * band(lower(a, .55), None, 900) + 1.17 * band(lower(a, .42), None, 600)) * (1 - (.4 + .3 * how) * flutter)
    out = a + how * (deep + .6 * rasp)
    out *= np.sqrt(np.mean(a ** 2) / np.mean(out ** 2))
    return np.tanh(out * 1.7) / 1.7


def possessed(a, breaks, lasts):
    """From `breaks` on (s) something else screams with him, and goes on when he has no breath left: his own voice, ever deeper, and
    under it the cries of the creature (the head of the reel), slowed down as in its roar (incident-effects.py)."""
    n = int((breaks + lasts) * RATE)
    a = np.pad(a, (0, max(0, n - len(a))))
    t = np.arange(len(a)) / RATE - breaks
    cries = heard(OBS / 'public/assets/obs/audio/incident-voices.mp3')
    def cry(start, seconds, speed):
        x = cries[int(start * RATE):int((start + seconds) * RATE)]
        x = np.interp(np.arange(0, len(x) - 1, speed), np.arange(len(x)), x)
        return x / np.sqrt(np.mean(x ** 2))
    beast = np.zeros(len(a))
    for start, seconds, speed, after, loud in ((7.87, 1.06, .56, -.26, 1), (4.95, 1.05, .60, -.05, .7), (7.87, .85, .43, -.20, .55)):
        x, at = cry(start, seconds, speed) * loud, int((breaks + after) * RATE)
        x = x[:len(a) - at]
        x[-int(.12 * RATE):] *= np.linspace(1, 0, int(.12 * RATE))
        beast[at:at + len(x)] += x
    beast *= (1 - .35 * (.5 + .5 * np.sin(2 * np.pi * 27 * t)) * np.exp(-np.maximum(t, 0) / 1.2)) * np.interp(t, [-.26, .12, lasts - .75, lasts], [0, 1, .9, 0])
    beast *= HIS_LOUD * 1.05 / np.sqrt(np.mean(beast[(t > .1) & (t < lasts - .7)] ** 2))
    his = a * np.interp(t, [0, .45], [1, .72])
    deeper = (.75 * lower(a, .70) + .55 * lower(a, .50)) * np.interp(t, [-.55, 0, .3], [0, .8, 1])
    louder = np.interp(t, [-.45, .25], [1, 1.25])           # (what he said was hardly a voice; this is heard on every deck)
    return np.tanh((his + deeper + beast) * louder * 1.1) / 1.1


def cabin(out, table):
    """The cries stay frame by frame what they were; the lines come behind them, a moment apart."""
    def ffmpeg(*arguments):
        return subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, arguments)], check=True, capture_output=True).stdout
    shipped, cries, said, both = OBS / 'public/assets/obs/audio/incident-voices.mp3', out / 'cries.mp3', out / 'said.mp3', out / 'both.mp3'
    reel, begins, at = [], {}, 0
    for line in [*ROOM, *CURTIS]:
        a = np.frombuffer((out / f'{line}.f32').read_bytes(), '<f4')
        begins[line] = at / RATE
        reel += [a, np.zeros(int(.15 * RATE), '<f4')]
        at += len(a) + len(reel[-1])
    reel = np.concatenate(reel)
    assert np.abs(reel).max() < .98
    (out / 'said.f32').write_bytes(reel.astype('<f4').tobytes())
    ffmpeg('-i', shipped, '-t', CRIES, '-c', 'copy', cries)
    ffmpeg('-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', out / 'said.f32', '-c:a', 'libmp3lame', '-b:a', '96k', said)
    (out / 'list.txt').write_text(f"file '{cries}'\nfile '{said}'\n")
    ffmpeg('-f', 'concat', '-safe', 0, '-i', out / 'list.txt', '-c', 'copy', '-map_metadata', -1, '-id3v2_version', 3, both)
    whole = np.frombuffer(ffmpeg('-i', both, '-f', 'f32le', '-ar', RATE, '-ac', 1, '-'), '<f4')
    # (where the lines came to lie: by the place they fit best)
    probe = reel[:2 * RATE]
    start = max(range(int((CRIES - .1) * RATE), int((CRIES + .3) * RATE)), key=lambda i: float(np.dot(whole[i:i + len(probe)], probe))) / RATE
    rows = lambda lines: ''.join(f"  {line}:{{at:{start + begins[line]:.3f},seconds:{table[line]['seconds']:.3f},mouth:'{table[line]['mouth']}'{table[line].get('breaks','')}}},\n" for line in lines)
    (OBS / 'src/obs/milo-voice.js').write_text("// Written by studies/audio/gemini-lines.py. Where the lines lie in incident-voices.mp3, and what the mouth does\n"
        '// from when on: a i u e o x n vowels, m shut, f nearly shut, c the teeth close together, . silent.\n'
        'export const MILO_VOICE={\n' + rows(ROOM) + '};\nexport const CURTIS_VOICE={\n' + rows(CURTIS) + '};\n')
    shipped.write_bytes(both.read_bytes())
    print('lines from', round(start, 3), 'reel', round(len(whole) / RATE, 3), 's', both.stat().st_size, 'bytes')


def main(out, *only):
    out, only = pathlib.Path(out), [line for line in only if line != '--cabin']
    out.mkdir(parents=True, exist_ok=True)
    marks, old = json.loads((HERE / 'milo-lines/reference-en.json').read_text()), heard(HERE / 'milo-lines/reference-en.mp3')
    table = {}
    for line, ref in marks.items():
        if line not in ROOM:                                # (his call for Lucy and his bare "Curtis." are no longer in the film)
            continue
        files = sorted(p for p in (HERE / 'gemini').glob(line + '*') if p.suffix in ('.wav', '.mp3', '.m4a'))
        for path in files if not only or line in only else []:
            now = old[int(ref['at'] * RATE):int((ref['at'] + ref['seconds']) * RATE)]
            said = fitted(heard(path), tone(now), ROOM[line])
            seconds = len(said) / RATE
            table[path.stem] = dict(line=line, seconds=round(seconds, 3), mouth=READ.get(path.stem) or mouth(now, ref['mouth'], said))
            (out / f'{path.stem}.f32').write_bytes(said.astype('<f4').tobytes())
            print(path.name, f'{seconds:.2f} s of {ROOM[line]:.2f}', 'TOO LONG' if seconds > ROOM[line] + .01 else 'fits', '| peak %.2f |' % np.abs(said).max(), table[path.stem]['mouth'])
    for line, like in LIKE.items():
        if only and line not in only:
            continue
        ref = marks[like]
        file, first, last = PART.get(line, (line, 0, None))
        take = heard(HERE / f'gemini/{file}.wav')[int(first * RATE):last and int(last * RATE)]
        said = fitted(take, tone(old[int(ref['at'] * RATE):int((ref['at'] + ref['seconds']) * RATE)]) * LOUDER.get(line, 1), ROOM[line], EVEN.get(line, 0))
        table[line] = dict(line=line, seconds=round(len(said) / RATE, 3), mouth=READ.get(line, ''))
        (out / f'{line}.f32').write_bytes(said.astype('<f4').tobytes())
        print(line, f'{len(said) / RATE:.2f} s of {ROOM[line]:.2f}', '| peak %.2f |' % np.abs(said).max())
    for line, most in CURTIS.items():
        if only and line not in only:
            continue
        take, place = joined(PIECES.get(line, [(line, 0, 60)]))
        said, breaks = fitted(take, HIS_LOUD, most), {}
        if line in BEAST:
            said = beastly(said, BEAST[line])
        if line in BREAKS:                                  # (fitted() takes off what is silent before him, but .04 s)
            file, (at, lasts) = PIECES[line][0][0], BREAKS[line]
            at = place(file, at) - max(0, phrases(take)[0][0] - .04)
            said, breaks = possessed(said, at, lasts), dict(breaks=f',breaks:{at - .12:.2f}')
        table[line] = dict(line=line, seconds=round(len(said) / RATE, 3), mouth=READ.get(line, ''), **breaks)
        (out / f'{line}.f32').write_bytes(said.astype('<f4').tobytes())
        print('Curtis', line, f'{len(said) / RATE:.2f} s of {most:.2f}', '| peak %.2f |' % np.abs(said).max(), table[line]['mouth'])
    (out / 'lines.json').write_text(json.dumps(table, indent=1))
    return out, table


if __name__ == '__main__':
    fitted_lines = main(*sys.argv[1:])
    if '--cabin' in sys.argv:
        cabin(*fitted_lines)
