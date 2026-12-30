"""Milo's English lines and Curtis's two as made in Google AI Studio (studies/audio/gemini/), fitted for the cabin.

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
ROOM = {'hurt': 2.31, 'curtis': 1.39, 'wait': 2.90, 'stop': 1.40, 'dead': .99, 'hatch': 1.94, 'sealed': 2.72, 'sorry': 1.81}  # s: incident-lines.js

# Lines Kokoro never spoke: as loud as this one of his. Their marks are all read by hand (READ).
LIKE = {'wait': 'stop'}
# Said over Curtis's cry: the soft words of it brought up toward the loud ones, by up to so many dB.
EVEN = {'wait': 14}
# Curtis (gemini/curtis/): how loud the tone of his voice becomes, and the longest a line may be (s).
CURTIS, HIS_LOUD = {'arm': 2.70, 'swelling': 5.00}, .20
# Read off the recordings themselves (loudness, tone and hiss every 30 ms): in a word or two there is too little to lay over.
# They hold for the files as they are; a new take of a line needs its marks read again, or taken out here.
READ = {
    'hurt': '0.02c 0.11x 0.24c 0.28i 0.33c 0.43. 0.84u 0.90a 0.95c 1.03u 1.08o 1.20n 1.28. 1.65i 1.71c 1.77i 1.82c 1.86u 1.92x 2.01a 2.13m 2.20.',
    'curtis': '0.02c 0.07x 0.30c 0.36i 0.45c 0.58.',
    'stop': '0.02c 0.27a 0.53m 0.72.',
    'wait': '0.02o 0.10. 0.18o 0.26. 0.38u 0.44o 0.60. 0.71u 0.76o 0.86. 1.08x 1.13. 1.24u 1.28a 1.32c 1.37x 1.42e 1.56x 1.64. 1.76x 1.83. '
            '1.91u 1.96e 2.01i 2.05c 2.12. 2.33u 2.38e 2.42c 2.47. 2.55u 2.60e 2.65i 2.69c 2.76.',
    'dead': '0.01c 0.05x 0.24c 0.28i 0.40c 0.54.',
    'hatch': '0.22c 0.29i 0.39u 0.47o 0.59c 0.69f 0.80i 0.90c 1.00x 1.07u 1.14c 1.19x 1.26a 1.49c 1.74.',
    'sealed': '0.03c 0.14x 0.18i 0.28m 0.38i 0.54c 0.66i 0.78c 1.00. 1.92o 2.12c 2.30i 2.43c 2.53.',
    'arm': '0.05a 0.40. 0.44m 0.48a 0.57i 0.65a 1.00x 1.14m 1.24. 1.70i 1.77c 1.82x 2.10c 2.39.',
    'swelling': '0.04x 0.14. 0.62i 0.66c 0.79u 0.84e 1.02i 1.10n 1.16. 1.36x 1.50. 1.74m 1.78a 1.90i 1.97m 2.04o 2.16c 2.28i 2.36c 2.42. 2.54x 2.64. '
                '2.68i 2.76c 3.04m 3.10a 3.28n 3.36i 3.50. 3.64x 3.80. 3.86i 3.92c 4.08m 4.14x 4.28n 4.36i 4.52. 4.76x 4.92.',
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
    rows = lambda lines: ''.join(f"  {line}:{{at:{start + begins[line]:.3f},seconds:{table[line]['seconds']:.3f},mouth:'{table[line]['mouth']}'}},\n" for line in lines)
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
        if line not in ROOM:                                # (his call for Lucy is no longer in the film)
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
        said = fitted(heard(HERE / f'gemini/{line}.wav'), tone(old[int(ref['at'] * RATE):int((ref['at'] + ref['seconds']) * RATE)]), ROOM[line], EVEN.get(line, 0))
        table[line] = dict(line=line, seconds=round(len(said) / RATE, 3), mouth=READ[line])
        (out / f'{line}.f32').write_bytes(said.astype('<f4').tobytes())
        print(line, f'{len(said) / RATE:.2f} s of {ROOM[line]:.2f}', '| peak %.2f |' % np.abs(said).max())
    for line, most in CURTIS.items():
        if only and line not in only:
            continue
        said = fitted(heard(HERE / f'gemini/curtis/{line}.wav'), HIS_LOUD, most)
        table[line] = dict(line=line, seconds=round(len(said) / RATE, 3), mouth=READ.get(line, ''))
        (out / f'{line}.f32').write_bytes(said.astype('<f4').tobytes())
        print('Curtis', line, f'{len(said) / RATE:.2f} s of {most:.2f}', '| peak %.2f |' % np.abs(said).max(), table[line]['mouth'])
    (out / 'lines.json').write_text(json.dumps(table, indent=1))
    return out, table


if __name__ == '__main__':
    fitted_lines = main(*sys.argv[1:])
    if '--cabin' in sys.argv:
        cabin(*fitted_lines)
