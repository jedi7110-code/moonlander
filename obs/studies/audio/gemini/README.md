# マイロのセリフ（AI Studio で作る音声の置き場所）

**ラウンジの会話（2027-01-01）の録音は [lounge/](lounge/) にある。** 指示書は [lounge/lounge-lines.md](lounge/lounge-lines.md)、組み込みは `../lounge-talk.py`。6本（film・mugs・island・itch・aliens・thanks）を組み込み済み、残り2本（stairs・dream）は録音待ち。

**8つは 2026-12-28、`wait` は 12-29、戦闘中の追加と倒した後の独白は 12-30 にユーザーが作った。`lucy`（ルーシー！）、`dead`、`hatch`、`sealed` 以外は船内に組み込み済み。** 「マイロのルーシー呼びかけはいらない」との指示で、`lucy` は声も字幕も使わない（録音は残してある）。

**カーティスの叫び2つも同じ日にユーザーが作り、組み込み済み**（`curtis/arm.wav`「AAGH! My arm! It HURTS!」、`curtis/swelling.wav`「It's swelling! My pulse, it's POUNDING! It's BURNING!」）。動画は [preview/change.mp4](preview/change.mp4)。変身が始まってからは、録音の叫びのまま。

**変身後のカーティスのセリフ4つは 12-31 にユーザーが作り、組み込み済み**（入力欄と Style は [curtis/awake-lines.md](curtis/awake-lines.md)）。ユーザーの指示で、セリフ全体を怪物の声に寄せ、「Milo... HELP... me」の叫びは途中から怪物の声と混ぜてある。

- 強さは `gemini-lines.py` の `BEAST`（0〜1、セリフごと）。聞き比べは [preview/curtis-voice-compare.mp4](preview/curtis-voice-compare.mp4)。本人の声そのものを低くすると言葉が聞き取れなくなるので、元の声は残し、その下に低い声・震え・喉の濁りを重ねている。
- 叫びが怪物に変わる所は `BREAKS`、間の詰め方は `PIECES`。声の入れ物は `incident-voices.mp3`（約90秒）。

- 声の説明は「普段の話し方」で作り、痛みは Style に書く。声の説明に痛みを入れると、うめき声しか出ない。セリフは `...` だと静かに読まれるので `!` にする。
- **声、響き、場面はこの形でユーザーが確定**（2026-12-28「音量全体下げて、これで」）。音量は場面全体で約4 dB下げてある（声は `sound-library.js` の `gain`、効果音は `incident-audio.js` の `SCENE`。バランスを保つため、変えるときは両方を同じ割合で）。
- **2つ目の叫びからルーシーの逃走までは1カット**（ユーザーの指示、同日）。カメラは高い位置に固定し、向きだけでカーティスから足元のルーシーへ下り、走る姿を追う。並走で追わない。揺らさず、ゆっくり寄るだけにする（`src/obs/incident-scene.js` の `answer`／`cat`）。
- **「カーティス？　どうした」のマイロは、口だけでなく演技をする**（ユーザーの指示、同日）。怪訝そうな顔で近づき、背中にそっと手を寄せるが、触れない。手はカーティスの動きに連動させず、空中の決まった所で止める（`src/obs/incident-concern.js`、表情は `crew-expression.js`）。
- **字幕に話し手の名前は出さない**（同日）。
- **ルーシーは鳴いて、怯えて逃げるだけ。** 声は船内の猫の実録（`cat-meow.wav`）を少し速くしたもので2回（`incident-audio.js` の `lucy`）。
- 2つの叫びのあいだ、場面の時計がゆっくりになり、変身場面は約6.3秒長い（`src/obs/curtis-incident.js` の `HOLDS`・`ANSWER`）。声の長さを変えたら、ここと `incident-lines.js` の時刻を合わせる。

差し替えるときは、同じ名前で上書きして、`obs` で次を実行する。

```bash
python3 studies/audio/gemini-lines.py /tmp/milo-lines --cabin
```

- 音量、強すぎる「s」、長い間、口の時刻が合わせられ、`incident-voices.mp3` と `src/obs/milo-voice.js` が書き換わる。最後に出る長さを `src/obs/sound-library.js` の `incidentVoices` に入れる。
- 口の時刻は `gemini-lines.py` の `READ` に、今の録音から読み取ったものが入っている。録音を替えたセリフは、その行を消すと自動で割り出される。短いセリフ（`stop` など）は、ずれやすいので波形と見比べる。
- 船内の響きは音声に焼き込まず、再生するときに付く（`src/obs/cabin-room.js`、マイロの声とカーティスのうめきの両方）。強さは `ROOM_LEVEL` だけで変えられる。聞き比べは [preview/room-compare.mp4](preview/room-compare.mp4)。
- 「TOO LONG」と出たら、`src/obs/incident-lines.js` の字幕の時間に収まっていない。

Google AI Studio の音声生成（TTS）で作り、このフォルダーに置く。8つとも同じ声を選び、1つずつ別のファイルにする。

- ファイル名は下の見出しのとおり（例 `hurt.wav`）。案が複数あれば `hurt-1.wav`、`hurt-2.wav`。
- 形式は WAV でも MP3 でもよい。前後の無音は切らなくてよい。
- 音楽、効果音、響きは入れない。
- 上限の秒数は、前後の無音を除いた長さ。少し超えたら、組み込むときに調整する。

## hurt（2.3秒まで）

カーティス？ どうした、痛むのか？ ── 心配して早口

```text
Read only the transcript, as a film actor, not a narrator.
Voice: Milo, a 34-year-old American astronaut. Low, slightly rough, natural.
Close microphone. No music, no sound effects, no echo.
Direction: worried and quick. He has just seen his friend clutch his arm in pain.
Transcript: Curtis? What's wrong? Is it your arm?
```

## lucy（1.1秒まで）

ルーシー！ ── 逃げる猫へ、とっさに叫ぶ

```text
Read only the transcript, as a film actor, not a narrator.
Voice: Milo, a 34-year-old American astronaut. Low, slightly rough, natural.
Close microphone. No music, no sound effects, no echo.
Direction: a sudden shout after his cat, who is running away in fright.
Transcript: Lucy!
```

## curtis（1.3秒まで）

……カーティス？ ── 弱々しく呼びかける（戦闘中に使う）

```text
Read only the transcript, as a film actor, not a narrator.
Voice: Milo, a 34-year-old American astronaut. Low, slightly rough, natural.
Close microphone. No music, no sound effects, no echo.
Direction: hushed and uncertain. His friend is turning into something else in front of him.
Transcript: Curtis?
```

## wait（2.9秒まで）── 組み込み済み（2026-12-29）

おいおいおい、なんだ！？　待て、待て！ ── 変わっていくカーティスから、両手を前に出して後ずさりする（`src/obs/incident-panic.js`）

「変身中に Stop は変。おいおいおい、なんだ、まてまて、みたいな焦り」との指示で、`stop` と差し替えた。このあと無言でにらみ合い、カーティスが殴りかかる瞬間に `stop`（よせ！）と叫ぶ（ユーザーの指示）。変身の叫びに重なるので、マイロが話すあいだだけ叫びを小さくし（`incident-audio.js` の `UNDER`）、小さい声は持ち上げてある（`gemini-lines.py` の `EVEN`）。

- **入力欄**：`Whoa, whoa, WHOA! What the hell?! Wait, wait, WAIT!`
- **Style**：`Panicking, fast, words tumbling over each other. Backing away from a friend who is turning into a monster. Shock, then disbelief, then pleading. No pauses.`

## stop（1.0秒まで）と curtis（1.3秒まで）── 戦闘中にも使う（2026-12-29から）

言う場面は `src/obs/incident-battle.js` の `CALLS`。

- **よせ！**（`stop`）：変身場面で殴りかかられた瞬間に必ず1回。戦闘中は攻撃されたときに、たまに言う（殴られたうめきのあとに半分くらい、襲いかかられた瞬間に2割くらい。次までは6秒以上）。
- **……カーティス？**（`curtis`、弱々しい声）：変身場面では言わず、戦闘中に1回だけ（ユーザーの指示）。体力が残り1になったとき、またはカーティスを殴って怯ませたとき。背を向けていれば、肩越しに顔を向ける。
- 見本は [preview/battle.mp4](preview/battle.mp4)。

## 戦闘中の追加のセリフ ── 組み込み済み（2026-12-30）

言う場面は `src/obs/incident-battle.js` の `CALLS`。見本は [preview/battle-and-after.mp4](preview/battle-and-after.mp4)（戦闘、続けて倒した後の独白。船内の音つき）。

| ファイル | 字幕 | いつ言うか | 入力欄 | Style |
|---|---|---|---|---|
| `itsme.wav` | カーティス！　俺だ！　マイロだ！ | 最初に襲われたとき（1回） | `Curtis! It's me! It's MILO!` | `Shouting desperately at a friend who no longer knows him, pleading, voice cracking, out of breath` |
| `run.wav` | ルーシー、こっちに来るな！　逃げろ！！ | ルーシーが鳴いた直後（1回）。隠れている階に着いたとき、行かなければ7秒を過ぎた攻撃の合間 | `Lucy! Don't come any closer! RUN!` | `Shouting in panic at his cat in the middle of a fight, desperate to save her. Fast, breathless, the last word a full-throated scream. No pauses.` |
| `back.wav` | 来るな！　下がれ！ | 消火器を噴射したとき（半分くらい） | `Stay back! Get BACK!` | `Shouting a warning in the middle of a fight, frightened but forceful, breathing hard` |
| `dont1.wav`・`dont2.wav` | こんなこと、させないでくれ！ | 殴ってカーティスの体力が残り3か2になったとき（1回、2つの録音のどちらか） | `Don't make me do this!` | `Anguished, close to tears, shouting at a friend he is forced to hurt, exhausted` |

- 1回だけのセリフは、半分も言わないうちに殴られて切れたら、もう一度だけ言い直す。
- 噴射の音は、マイロが話すあいだだけ下げる（`incident-audio.js` の `UNDER.spray`）。
- ルーシーに叫ぶときは、顔をカーティスではなくルーシーのいるほうへ向ける。戦闘が始まった時点では、ルーシーはまだ下の階へ階段を下りている。

## カーティスを倒した後の独白 ── 組み込み済み（2026-12-30）

録音は1本（`after.wav`、約17秒）。声だけを4つに区切り（`gemini-lines.py` の `PART`）、間は場面側で決める（`incident-lines.js` の `OVER_HIM`・`MOURNING`）。このあとの `leave`・`out`・`fit` まで続けて話し、最後の一言のすぐ後に暗転する。そのぶん、倒した後の場面は約28秒長い。前の「……カーティス。」（`dead`）は、名前を2回続けて呼ばないように外した（録音は残してある）。

| 声 | 字幕 | 演技とカメラ（`incident-mourning.js`、`incident-disposal.js`） |
|---|---|---|
| `name` | カーティス…… | 言いながらかがみ、消火器を足元の床に置く（ユーザーの指示） |
| `why` | なんでこんな事に…… | 体を起こしながら言う。カメラがゆっくり顔へ寄り、言い終わりに小さく首を振る |
| `moon` | 月面で、あの怪物にやられた傷口から…… | 「傷口」で、床すれすれの低い視点からのカーティスの寄りに切り替わる（ユーザーの指示。カメラを振って見せない） |
| `infected` | 感染していたのか…… | 顔を上げて言い、言い終えて目を閉じる |

入力欄は `Curtis... How did it come to this...?` と `That thing on the Moon... the wound it gave him... He was infected all along...` を続けたもの。Style は次の2つ。

- `Spent and out of breath after a fight, standing over his dead friend. Quiet, broken, disbelieving. A long pause after the name. Almost a whisper at the end.`
- `Low and slow, thinking aloud. The truth dawns on him piece by piece, with a pause between each part. Horror held back, guilt at the end. Never loud.`

## dead（0.9秒まで）── 2026-12-30 から使わない

……カーティス。 ── 戦いの後、力なく

```text
Read only the transcript, as a film actor, not a narrator.
Voice: Milo, a 34-year-old American astronaut. Low, slightly rough, natural.
Close microphone. No music, no sound effects, no echo.
Direction: spent and hollow. The fight is over and his friend lies dead at his feet.
Transcript: Curtis.
```

## hatch の差し替え ── 組み込み済み（2026-12-30）

「このままじゃ、ハッチを通らない。」は唐突だとのことで、ユーザーの指示で替えた。カーティスをこのまま置いておけない、ハッチから外に捨てなくてはいけない、と先に言い、そのあとで、カプセルに分けて運ぶ理由になる一言を言う。体を切り分ける場面と「三つに分けた。全部、密封した。」（`sealed`）は、ユーザーの指示で外した。見本は [preview/curtis-farewell.mp4](preview/curtis-farewell.mp4)（倒した後の全体、船内の音つき）。

| 声 | 録音 | 字幕 | 演技とカメラ |
|---|---|---|---|
| `leave` | `leave.wav` の前半 | カーティスを、このままにはしておけない…… | 閉じた目を開け、カーティスを見下ろして言う。かすかに首を振る |
| `out` | `leave.wav` の後半 | ハッチから、外に捨てなきゃならない…… | カーティスの側から見た、正面下からの顔の寄り。マイロはカーティスを見ている。カーティスの体は画面から消す（ユーザーが4案から選んだ） |
| `fit` | `fit.wav` | でも……この体じゃ、通らない。 | マイロの肩越しに、カーティスの全身を見下ろす。言い終えて0.5秒で暗転し、カプセルを台車に積む場面へ |

- `leave.wav` の入力欄：`I can't leave him here... I have to put him out... through the hatch.` Style：`Low and heavy, forcing himself to accept it. A long pause after the first sentence. He hates what he has to do. Close to breaking, never loud, never cold.`
- `fit.wav` の入力欄：`But he won't fit... not like this.` 最初の Style（`Barely above a whisper, dreading …`）はヒソヒソしすぎで、ユーザーが不採用にして録り直した。渡し直した Style は、声量を先に指定した `Full, low speaking voice at normal volume, clearly voiced from the chest. Heavy and grim, facing a fact he can't avoid. A short pause between the two sentences. Firm on the first, sinking on the second.`

## hatch（1.8秒まで）── 2026-12-30 から使わない

このままじゃ、ハッチを通らない。 ── 感情を抑え、低く

```text
Read only the transcript, as a film actor, not a narrator.
Voice: Milo, a 34-year-old American astronaut. Low, slightly rough, natural.
Close microphone. No music, no sound effects, no echo.
Direction: low and flat, holding every feeling back, thinking aloud.
Transcript: He won't fit through the hatch.
```

## sealed（2.7秒まで）── 2026-12-30 から使わない

三つに分けた。全部、密封した。 ── 疲れきって淡々と

```text
Read only the transcript, as a film actor, not a narrator.
Voice: Milo, a 34-year-old American astronaut. Low, slightly rough, natural.
Close microphone. No music, no sound effects, no echo.
Direction: exhausted and matter-of-fact, with a short pause between the two sentences.
Transcript: Three pieces. All sealed.
```

## sorry（1.8秒まで）

……すまない。 ── ささやくような別れ

```text
Read only the transcript, as a film actor, not a narrator.
Voice: Milo, a 34-year-old American astronaut. Low, slightly rough, natural.
Close microphone. No music, no sound effects, no echo.
Direction: almost a whisper. A farewell, as he sends his friend out into space.
Transcript: I'm sorry.
```
