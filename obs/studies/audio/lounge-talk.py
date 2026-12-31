"""What Milo and Curtis say to each other on the lounge sofa, from the recordings made in Google AI Studio
(studies/audio/gemini/lounge/, a file to a man and a conversation) to one clip a conversation for the cabin.

  python3 studies/audio/lounge-talk.py <out>            the clips, to be listened to
  python3 studies/audio/lounge-talk.py <out> --cabin    ... and into the cabin: public/assets/obs/audio/lounge-talk-*.mp3
                                                        and src/obs/lounge-voices.js (who speaks when, and what his mouth does)

TALKS says where in a recording a line lies and how long one waits for it: the timing between them is made here, not in the studio.
WORDS are the words of a line where the Mac's own recogniser heard them (s in the recording); SOUNDS is what the mouth does in
each. No room is baked in: that is put to them as they play (src/obs/cabin-room.js).
"""
import importlib.util
import pathlib
import subprocess
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('gemini_lines', HERE / 'gemini-lines.py')
G = importlib.util.module_from_spec(spec)
spec.loader.exec_module(G)
RATE, OBS = G.RATE, HERE.parents[1]
C, M = 'CURTIS', 'MILO'
LOUD = .135                                              # how loud the tone of either voice becomes: they sit side by side and talk

# A line: who, the silence before it (s; less than nothing: he comes in on the other's last word), and its parts in his recording [from, to]
# or a number, s of silence between two parts. A sigh and a breath of a laugh are kept where they belong to what he says.
TALKS = {
    'film': [(C, 0, (.14, 1.10), .42, (1.70, 2.62)), (M, .55, (.20, .96), .45, (1.50, 2.84)), (C, .50, (5.38, 6.86), .95, (8.28, 9.72)),
             (M, .60, (4.72, 5.18), .30, (6.42, 8.14), .62, (9.04, 10.37)), (C, .70, (11.80, 12.98), .50, (13.88, 15.22))],
    'mugs': [(C, 0, (.18, 2.98)), (M, .45, (0, 1.24)), (C, .85, (3.56, 4.26), .55, (5.10, 6.42)), (M, .50, (4.80, 5.57)), (C, 1.00, (8.02, 9.58), .45, (10.02, 11.22))],
    'island': [(C, 0, (0, 1.50)), (M, .70, (0, 1.36)), (C, .80, (2.94, 4.86), .50, (5.38, 7.60), .34, (7.94, 9.00)), (M, .45, (2.66, 3.24), .22, (3.68, 4.24), .45, (4.92, 6.47)),
               (C, 1.10, (9.70, 11.36), .80, (12.88, 13.91))],
    'itch': [(M, 0, (0, 1.22)), (C, .60, (.12, .98), .45, (1.68, 3.02)), (M, .45, (6.20, 7.26)), (C, .60, (4.40, 5.14), .45, (6.10, 6.62), .30, (6.98, 8.14), .50, (8.98, 9.72)),
             (M, .80, (9.58, 10.91)), (C, .70, (11.60, 12.16), .40, (12.74, 13.38))],
    'aliens': [(C, 0, (.24, 2.34)), (M, 1.10, (0, .92), .50, (1.46, 2.82), .32, (3.92, 5.72)), (C, .95, (3.60, 5.06), .45, (5.78, 8.19)),
               (M, .70, (8.32, 8.78), .32, (9.22, 10.08), .75, (10.96, 12.27)), (C, 1.10, (9.12, 9.98), .70, (10.82, 11.96))],
    'thanks': [(C, 0, (0, 1.34)), (M, .65, (0, .72)), (C, .90, (2.42, 3.08), .60, (4.08, 5.62), .42, (6.26, 7.32)), (M, .55, (1.80, 2.30), .14, (2.40, 3.50)),
               (C, .80, (8.02, 9.64), .45, (10.54, 11.90)), (M, 1.20, (4.46, 4.96), .70, (6.40, 7.68))],
}
WORDS = {
    ('film', C): "friday's .22 movie .63 i 1.76 already 1.82 picked 2.10 it 2.38 | it's 5.46 not 5.80 a 6.18 shark 6.27 | it's 8.36 a 8.90 crocodile 9.00 | that's 11.92 the 12.15 whole 12.27 point 12.50 | it 13.96 can't 14.12 get 14.46 us 14.68 up 14.79 here 14.93",
    ('film', M): "please .36 | not 1.60 another 1.80 shark 2.13 | (sigh) | we 6.50 come 6.74 all 7.00 the 7.14 way 7.22 out 7.44 here 7.60 | for 9.18 a 9.44 crocodile 9.52",
    ('mugs', C): "thirty .24 eight .62 seventeen's .82 counting 1.58 the 1.98 mugs 2.07 again 2.44 | well 3.66 | it's 5.18 not 5.36 in 5.54 my 5.66 room 5.88 | okay 8.10 two 8.92 | there's 10.10 two 10.52",
    ('mugs', M): "that's .02 because .24 one's .62 missing .82 | i 4.86 didn't 4.96 ask 5.24",
    ('island', C): "you .02 think .13 that .35 island .56 is .95 real 1.03 | first 3.02 thing 3.38 i 3.62 do 3.76 when 3.96 we 4.10 get 4.28 home 4.46 | three 5.46 days 5.78 on 6.48 that 6.70 beach 6.92 | not 8.02 moving 8.34 | soon 9.80 as 10.10 this 10.20 arm 10.42 heals 10.74 up 11.06 | i 12.98 wanna 13.08 swim 13.34",
    ('island', M): "it's .06 gotta .34 be .62 somewhere .74 | (laugh) | you 3.76 | sit 4.98 still 5.24 for 5.60 three 5.78 days 6.00",
    ('itch', C): "no .22 | it 1.78 just 2.04 itches 2.36 | i 4.48 hope 4.54 so 4.80 | (breath) | it 7.06 runs 7.24 hot 7.44 though 7.80 | at 9.10 night 9.24 | yeah 11.68 | tomorrow 12.86",
    ('itch', M): "that .02 arm .34 still .56 hurting .82 | means 6.28 it's 6.60 healing 6.82 | we'll 9.66 take 9.84 another 10.00 look 10.24 tomorrow 10.40",
    ('aliens', C): "what .36 the .60 hell .75 were 1.11 those 1.42 things 1.70 | right 3.68 under 3.99 our 4.26 feet 4.44 | we 5.88 slept 6.02 on 6.39 top 6.57 of 6.87 them 7.00 for 7.11 two 7.26 days 7.56 | yeah 9.18 well 9.54 | they 10.90 could've 11.02 mentioned 11.31 it 11.76",
    ('aliens', M): "beats .04 me .46 | i 1.54 kept 1.66 shooting 1.94 | and 3.98 they 4.14 kept 4.30 coming 4.50 up 4.71 out 4.84 of 4.96 the 5.04 ground 5.14 | (breath) | command 9.30 knew 9.74 | they 11.02 knew 11.14 something 11.31 was 11.62 down 11.76 there 11.98",
    ('thanks', C): "i .06 never .20 said .46 thank .70 you .98 | the 2.50 moon 2.62 | you 4.16 came 4.30 down 4.56 there 4.82 for 5.02 us 5.24 | for 6.36 her 6.50 and 6.78 me 6.90 | two 8.10 days 8.30 without 8.74 a 9.04 signal 9.12 | anybody 10.62 else 11.02 would've 11.26 given 11.46 up 11.70",
    ('thanks', M): "for .04 what .26 | (breath) | those 2.46 were 2.66 my 2.78 orders 2.92 | well 4.52 | we 6.48 still 6.60 had 6.80 a 6.94 movie 6.98 to 7.16 watch 7.24",
}
SOUNDS = {k: v for k, v in (w.split(':') for w in """friday's:fcaiceic movie:mufi i:ai already:ocecui picked:mic it:ic it's:ic not:nac a:x shark:cac crocodile:cacxcaic that's:cac the:cx whole:uoc point:moinc
can't:canc get:cec us:xc up:xm here:cix please:mcic another:xnxcx we:ui come:cxm all:oc way:uei out:auc for:fo thirty:cxci eight:eic seventeen's:cefxncinc counting:caunxin mugs:mxc again:xcen
because:mixc one's:uxnc missing:micin well:uec in:in my:mai room:cum didn't:cicnc ask:ac okay:ocei two:cu there's:cexc you:cu think:cinc that:cac island:aicxnc is:ic real:cixc gotta:cacx be:mi
somewhere:cxmuex first:fxc thing:cin do:cu when:uen home:com three:cci days:ceic on:an beach:mic moving:mufin soon:cun as:ac this:cic arm:am heals:ixc wanna:uanx swim:cuim sit:cic still:cic
no:nou just:cxc itches:icic hope:om so:co runs:cxnc hot:ac though:co at:ac night:naic yeah:iex tomorrow:cxmoco hurting:xcin means:minc healing:ixcin we'll:uic take:ceic look:cuc
what:uac hell:ec were:ux those:coc things:cinc right:uaic under:xncx our:aux feet:fic slept:cemc top:cam of:xf them:cem they:cei could've:cucxf mentioned:mencxnc beats:mic me:mi kept:cemc shooting:cucin coming:cxmin
and:anc ground:cuaunc command:cxmanc knew:nu something:cxmcin was:uxc down:caun there:cex never:nefx said:cec thank:canc moon:mun came:ceim her:cx without:uicauc signal:cicnxc anybody:enimaci else:ec
would've:ucxf given:cifxn orders:ocxc had:cac to:cu watch:uac""".split())}
LASTS = {**{v: 1.7 for v in 'aiueox'}, 'x': 1.1, 'c': .8, 'n': .8, 'm': .75, 'f': .75}


def marks(talk, who, parts):
    """What his mouth does in the parts of one line, by the time within the line."""
    phrases, ends = [], G.phrases(G.heard(HERE / f'gemini/lounge/{talk}-{who.lower()}.wav'), .16)
    for phrase in WORDS[talk, who].split('|'):
        w = phrase.split()
        if len(w) > 1:
            phrases.append([(w[i], float(w[i + 1])) for i in range(0, len(w), 2)])
    out, at = [], 0
    for part in parts:
        if not isinstance(part, tuple):
            at += part
            continue
        for words in phrases:
            if not part[0] - .01 <= words[0][1] < part[1]:
                continue
            last = max([b for a, b in ends if a < part[1] and b <= part[1] + .03 and b > words[-1][1]] or [part[1] - .10])
            for (word, begins), until in zip(words, [t for _, t in words[1:]] + [min(last, part[1] - .04)]):
                sounds = SOUNDS[word]
                share = np.cumsum([0] + [LASTS[s] for s in sounds])
                for s, k in zip(sounds, share[:-1] / share[-1]):
                    out.append((at + begins - part[0] + k * (until - begins), s))
            out.append((at + min(last, part[1] - .04) - part[0], '.'))
        at += part[1] - part[0]
    kept = []                                            # nothing shorter than a mouth can do, and no sound twice
    for t, s in out:
        if kept and s == kept[-1][1] and s != '.':
            continue
        t = max(t, .02 if not kept else kept[-1][0] + (.045 if s != '.' else .04))
        kept.append((t, s))
    return ' '.join(f'{t:.2f}{s}' for t, s in kept)


def spoken(talk, who, parts):
    whole, out, k = G.heard(HERE / f'gemini/lounge/{talk}-{who.lower()}.wav'), [], int(.012 * RATE)
    for part in parts:
        if isinstance(part, tuple):
            a = whole[int(part[0] * RATE):int(part[1] * RATE)].copy()
            a[:k] *= np.linspace(0, 1, k)
            a[-3 * k:] *= np.linspace(1, 0, 3 * k)
        else:
            a = np.zeros(int(part * RATE))
        out.append(a)
    return np.concatenate(out)


def clip(talk):
    # Each voice as loud as the other by what he says in the whole of it: his soft lines stay softer than his loud ones, a little.
    level = {who: G.tone(np.concatenate([spoken(talk, who, parts) for w, _, *parts in TALKS[talk] if w == who])) for who in (C, M)}
    at, lines, sound = 0, [], []
    for who, wait, *parts in TALKS[talk]:
        a = spoken(talk, who, parts) / level[who]
        a = G.softer_s(a / G.tone(a) ** .6)
        at += wait
        lines.append(dict(who=who, at=at, seconds=len(a) / RATE, mouth=marks(talk, who, parts)))
        sound.append((int(at * RATE), np.tanh(a * LOUD * 1.6) / 1.6))
        at += len(a) / RATE
    whole = np.zeros(int((at + .12) * RATE))
    for i, a in sound:
        whole[i:i + len(a)] += a
    return whole, lines


def main(out, cabin=False):
    out = pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    rows = []
    for talk in TALKS:
        a, lines = clip(talk)
        path = out / f'lounge-talk-{talk}.mp3'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', '-id3v2_version', '3', str(path)],
                       input=a.astype('<f4').tobytes(), check=True)
        back = G.heard(path)
        # (what the encoder puts before the sound, a fortieth of a second or so)
        n = RATE
        late = max(range(0, int(.09 * RATE)), key=lambda i: float(np.dot(back[i:i + n], a[:n]))) / RATE
        print(f'{talk}: {len(a) / RATE:.2f} s, peak {np.abs(a).max():.2f}, {path.stat().st_size} bytes, late by {late * 1000:.0f} ms')
        for l in lines:
            print('  ', l['who'], f"{l['at']:.2f}-{l['at'] + l['seconds']:.2f}", l['mouth'])
        rows.append(f"  {talk}:{{seconds:{len(back) / RATE:.3f},lines:[\n" + ',\n'.join(f"    {{who:'{l['who']}',at:{l['at'] + late:.3f},seconds:{l['seconds']:.3f},mouth:'{l['mouth']}'}}" for l in lines) + ']}')
        if cabin:
            (OBS / 'public/assets/obs/audio' / path.name).write_bytes(path.read_bytes())
    if cabin:
        (OBS / 'src/obs/lounge-voices.js').write_text('// Written by studies/audio/lounge-talk.py. The conversations on the lounge sofa: how long each clip is, who speaks from when on in it,\n'
            '// and what his mouth does (as in milo-voice.js). The words on the screen stand in lounge-talk.js.\nexport const LOUNGE_VOICES={\n' + ',\n'.join(rows) + '\n};\n')


if __name__ == '__main__':
    main(sys.argv[1], '--cabin' in sys.argv)
