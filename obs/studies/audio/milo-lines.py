"""Milo's lines in the incident, spoken by Kokoro-82M (Apache-2.0), a phrase at a time.

  PYTHONPATH=<onnxruntime> python3.11 studies/audio/milo-lines.py <folder with kokoro-v1.0.onnx, voices-v1.0.bin> <out>

Since 2026-12-28 the cabin has the lines the user made in Google AI Studio instead (gemini-lines.py), in English only.
This one stays for the way they were made before, and for reference-en.*; run, it would put the old voice back.

Files: github.com/thewh1teagle/kokoro-onnx, release model-files-v1.1. Phonemes are written by hand, so that no
reading of kanji or English spelling can go wrong. The model also tells how long every sound lasts: from that Milo's
mouth is moved. Writes <out>/lines.wav, puts it behind the cries in incident-voices.mp3 and the times into
src/obs/milo-voice.js. (Phrases already spoken are kept in <out>.)
"""
import hashlib
import json
import pathlib
import subprocess
import sys

import numpy as np
import onnxruntime

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from tension import pressed, repitch

OBS = pathlib.Path(__file__).resolve().parents[2]
RATE = 24000
VOCAB = {c: i for i, c in {
    1: ';', 2: ':', 3: ',', 4: '.', 5: '!', 6: '?', 9: '—', 10: '…', 16: ' ', 18: 'ʣ', 19: 'ʥ', 20: 'ʦ', 21: 'ʨ', 24: 'A', 25: 'I', 31: 'O',
    43: 'a', 44: 'b', 46: 'd', 47: 'e', 48: 'f', 50: 'h', 51: 'i', 52: 'j', 53: 'k', 54: 'l', 55: 'm', 56: 'n', 57: 'o', 58: 'p', 61: 's',
    62: 't', 63: 'u', 64: 'v', 65: 'w', 68: 'z', 69: 'ɑ', 72: 'æ', 75: 'β', 76: 'ɔ', 77: 'ɕ', 81: 'ð', 82: 'ʤ', 83: 'ə', 86: 'ɛ', 87: 'ɜ',
    92: 'ɡ', 101: 'ɨ', 102: 'ɪ', 110: 'ɯ', 112: 'ŋ', 114: 'ɲ', 115: 'ɴ', 118: 'ɸ', 119: 'θ', 123: 'ɹ', 125: 'ɾ', 131: 'ʃ', 133: 'ʧ', 135: 'ʊ',
    138: 'ʌ', 148: 'ʔ', 156: 'ˈ', 157: 'ˌ', 158: 'ː', 164: 'ʲ', 171: '→', 172: '↗', 173: '↘', 177: 'ᵻ'}.items()}
HOP = 600  # samples in one of the model's units of duration
REEL = 21.45  # s of cries before the lines
VOICES = {'ja': {'jm_kumo': 1.}, 'en': {'am_michael': 1.}}
# line: loudness (dB), [(phrase, pace, s of pause after it) ...]
JA = {
    'hurt': (0, [('kaːtʲisɨ?', 1.2, .10), ('doː ɕita,', 1.25, .04), ('itamɯ no ka?', 1.22, 0)]),
    'lucy': (4, [('ɾɯːɕiː!', .85, 0)]),
    'curtis': (-1, [('kaːtʲisɨ?', .88, 0)]),
    'stop': (5, [('jose!', .85, 0)]),
    'dead': (-3, [('kaːtʲisɨ.', .95, 0)]),
    'hatch': (-1, [('kono mama ʥa,', 1.22, .05), ('haʔʨi o toːɾanai.', 1.22, 0)]),
    'sealed': (-1, [('miʔʦɨ ɲi βaketa.', 1.15, .16), ('ʣembɯ,', 1.15, .03), ('mʲiʔpɯː ɕita.', 1.12, 0)]),
    'sorry': (-3, [('sɨmanai.', .82, 0)]),
}
EN = {
    'hurt': (0, [('kˈɜɹtᵻs?', 1.2, .06), ('wˌʌts ɹˈɔŋ?', 1.22, .03), ('ɪz ɪt jʊɹ ˈɑɹm?', 1.22, 0)]),
    'lucy': (4, [('lˈusi!', .85, 0)]),
    'curtis': (-1, [('kˈɜɹtᵻs?', .85, 0)]),
    'stop': (5, [('stˈɑp!', .8, 0)]),
    'dead': (-3, [('kˈɜɹtᵻs.', .85, 0)]),
    'hatch': (-1, [('hi wˈOnt fˈɪt θɹu ðə hˈæʧ.', 1.05, 0)]),
    'sealed': (-1, [('θɹˈi pˈisᵻz.', 1.0, .22), ('ˈɔl sˈild.', 1.0, 0)]),
    'sorry': (-3, [('ˌIm sˈɔɹi.', .88, 0)]),
}
# How tense he sounds: Hz (he talks at TALKS), times livelier, times faster, force, breath.
TALKS = {'ja': 95, 'en': 113}
TONES = {
    'low': dict(hertz={'ja': 118, 'en': 138}, lively=1.15, faster=1.12, effort=.45, air=.10, tremor=.012),
    'urgent': dict(hertz={'ja': 148, 'en': 165}, lively=1.35, faster=1.10, effort=.75, air=.05, tremor=.012),
    'panic': dict(hertz={'ja': 180, 'en': 190}, lively=1.55, faster=1.12, effort=1.0, air=.06, tremor=.018),
}
CHOSEN = 'urgent'  # the one in the cabin
# How much of that goes into a line: less once it is over.
SHARE = {'hurt': 1, 'lucy': 1.4, 'curtis': .85, 'stop': 1.4, 'dead': .4, 'hatch': .5, 'sealed': .4, 'sorry': .35}
# What the mouth does for a sound: a vowel, m shut, f nearly shut, c teeth close together, . silent.
MOUTH = {}
for shape, sounds in {'a': 'aɑæʌ', 'i': 'iɪᵻj', 'u': 'ɯɨuʊwβ', 'e': 'eɛ', 'x': 'əɜɹ', 'o': 'oɔO', 'n': 'ɴŋ', 'm': 'mbp', 'f': 'fvɸ',
                      'c': 'kɡszʣɕʥʦʨtdnɲlɾhðθʃʧʤʔ', '.': ',.!?…—;:'}.items():
    MOUTH.update({c: shape for c in sounds})


def spoken(model, style, text, pace, out):
    """The phrase without the silence round it, and when each of its sounds begins."""
    key = hashlib.sha1(json.dumps([text, pace, style[1]]).encode()).hexdigest()[:12]
    kept = out / f'{key}.npz'
    if not kept.exists():
        ids = [VOCAB[c] for c in text]
        audio, length = model().run(None, {'input_ids': np.array([[0, *ids, 0]], np.int64), 'speed': np.array([pace], np.float32),
                                           'style': style[0][len(ids)].astype(np.float32)})
        np.savez(kept, audio=audio.astype(np.float32).ravel(), length=length.ravel())
    kept = np.load(kept)
    a, length = kept['audio'], kept['length'].astype(float)
    assert abs(length.sum() * HOP - len(a)) <= HOP, (length.sum() * HOP, len(a))
    n = RATE // 100
    level = np.array([np.sqrt(np.mean(a[i:i + n] ** 2)) for i in range(0, len(a) - n, n)])
    loud = np.flatnonzero(level > .05 * level.max())
    first, last = max(0, (loud[0] - 2) * n), min(len(a), (loud[-1] + 6) * n)
    begins, marks = np.cumsum(length) * HOP, []
    for i, c in enumerate(text):
        at = (begins[i] - first) / RATE
        for shape, late in ((MOUTH.get(c), 0), ('i' if c == 'I' else None, .6 * length[i + 1] * HOP / RATE)):
            shape = 'a' if c == 'I' and not late else shape
            if shape and not (marks and marks[-1][1] == shape):
                marks.append((max(0., at + late), shape))
    marks = [m for m in marks if m[0] < (last - first) / RATE - .06]
    a = a[first:last].copy()
    ramp = np.linspace(0, 1, n)
    a[:n] *= ramp
    a[-3 * n:] *= np.linspace(1, 0, 3 * n)
    return a, marks


def room(a, db):
    """At its loudness, a little driven when he shouts, with the two short reflections his cries have."""
    a = a / np.sqrt(np.mean(a[np.abs(a) > .02 * np.abs(a).max()] ** 2)) * .085 * 10 ** (db / 20)
    a = np.tanh(a * 1.6) / 1.6
    wet = np.concatenate([a, np.zeros(int(.06 * RATE))])
    for late, share in ((.027, .10), (.052, .06)):
        wet[int(late * RATE):int(late * RATE) + len(a)] += a * share
    return wet


def tense(a, tone, share, language):
    talks = TALKS[language]
    a = repitch(a, RATE, talks * (tone['hertz'][language] / talks) ** share, 1 + (tone['lively'] - 1) * share, tone['tremor'] * share)
    return pressed(a, RATE, tone['effort'] * min(1.2, share), tone['air'] * share)


def main(files, out, trial='', only='ja'):
    """trial: one of TONES, in one language, only to be listened to: writes <out>/<trial>-<language>.f32 and .json and
    leaves the cabin alone."""
    files, out = pathlib.Path(files), pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    held, tone = [], TONES[trial or CHOSEN]

    def model():
        if not held:
            held.append(onnxruntime.InferenceSession(str(files / 'kokoro-v1.0.onnx')))
        return held[0]
    styles = np.load(files / 'voices-v1.0.bin')
    reel, table, at = [], {}, 0
    for language, lines in (('ja', JA), ('en', EN)):
        if trial and language != only:
            continue
        style = (sum(w * styles[v] for v, w in VOICES[language].items()), sorted(VOICES[language].items()))
        for line, (db, phrases) in lines.items():
            parts, marks, now = [], [], 0
            for text, pace, pause in phrases:
                pace = round(pace * tone['faster'] ** min(1, SHARE[line]), 3)
                pause *= .7
                text = text.replace('?', '!?') if SHARE[line] > .8 else text
                a, sounds = spoken(model, style, text, pace, out)
                marks += [(now + t, shape) for t, shape in sounds] + [(now + len(a) / RATE - .05, '.')]
                a = np.concatenate([a, np.zeros(int(pause * RATE))])
                parts.append(a)
                now += len(a) / RATE
            a = room(tense(np.concatenate(parts), tone, SHARE[line], language), db)
            table.setdefault(line, {})[language] = (at / RATE, len(a) / RATE, marks)
            reel += [a, np.zeros(int(.15 * RATE))]
            at += len(a) + len(reel[-1])
    reel = np.concatenate(reel)
    assert np.abs(reel).max() < .98
    if trial:
        (out / f'{trial}-{only}.f32').write_bytes(reel.astype('<f4').tobytes())
        (out / f'{trial}-{only}.json').write_text(json.dumps(table))
        return
    (out / 'lines.f32').write_bytes(reel.astype('<f4').tobytes())
    # Behind the cries, frame by frame, so that those stay exactly what they were.
    def ffmpeg(*arguments):
        return subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, arguments)], check=True, capture_output=True).stdout
    shipped, cries, said, both = OBS / 'public/assets/obs/audio/incident-voices.mp3', out / 'cries.mp3', out / 'lines.mp3', out / 'both.mp3'
    if not cries.exists():
        ffmpeg('-i', shipped, '-t', REEL, '-c', 'copy', cries)
    ffmpeg('-f', 'f32le', '-ar', RATE, '-ac', 1, '-i', out / 'lines.f32', '-c:a', 'libmp3lame', '-b:a', '96k', said)
    (out / 'list.txt').write_text(f"file '{cries}'\nfile '{said}'\n")
    ffmpeg('-f', 'concat', '-safe', 0, '-i', out / 'list.txt', '-c', 'copy', '-map_metadata', -1, '-id3v2_version', 3, both)
    heard = np.frombuffer(ffmpeg('-i', both, '-f', 'f32le', '-ar', RATE, '-ac', 1, '-'), '<f4')
    # (where the lines came to lie: by the place they fit best)
    probe, around = reel[:RATE], range(int((REEL - .1) * RATE), int((REEL + .3) * RATE))
    start = max(around, key=lambda i: float(np.dot(heard[i:i + RATE], probe))) / RATE
    entry = lambda v: '{at:%.3f,seconds:%.3f,mouth:%r}' % (start + v[0], v[1], ' '.join(f'{t:.2f}{c}' for t, c in v[2]))
    rows = [f"  {line}:{{\n    ja:{entry(by['ja'])},\n    en:{entry(by['en'])}}}," for line, by in table.items()]
    (OBS / 'src/obs/milo-voice.js').write_text('// Written by studies/audio/milo-lines.py. Where Milo\'s lines lie in incident-voices.mp3, and what his mouth does\n'
        '// from when on: a i u e o x n vowels, m shut, f nearly shut, c the teeth close together, . silent.\n'
        'export const MILO_VOICE={\n' + '\n'.join(rows) + '\n};\n')
    shipped.write_bytes(both.read_bytes())
    print('lines from', round(start, 3), 'reel', round(len(heard) / RATE, 3), 's', both.stat().st_size, 'bytes', hashlib.sha256(both.read_bytes()).hexdigest())
    for line, by in table.items():
        print(line, {k: f'{v[1]:.2f} s' for k, v in by.items()}, ' '.join(f'{t:.2f}{c}' for t, c in by['ja'][2]))


if __name__ == '__main__':
    main(*sys.argv[1:5])
