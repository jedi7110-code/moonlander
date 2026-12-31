# 変身後のカーティスの声とセリフ 4つ ── Google AI Studio 用

**2026-12-31：4つとも録音済みで、船内に組み込み済み。追加で録るものはない**（「ネコ……オイシイ……」は使わないことになった）。 `killme` は2本を続けて1つのセリフに、`helpme` は2本とも使う（どちらかを言う）。

先に「変身後の声」を1つ作り、その声で4つのセリフを録る。変身前の叫び2つ（`arm.wav`、`swelling.wav`）は、今の録音のまま使う。

## A. 声を作る（Voice Design）

1. 右上の鍵のマークで、これから使い続けるキーを選ぶ（声は、そのとき選んでいるプロジェクトに保存される）。
2. **Create new voice** を開き、説明の欄に次を貼り付ける。

```text
A Black American man in his early forties, a ship's crewman, whose body has grown to twice its size. Natural African American voice, but far deeper and heavier than before: an enormous chest, a thick throat, and a rough gravel rattle under every word. Relaxed American accent, still clearly a human being. He speaks slowly, in clear, complete, easy-to-understand sentences, at a strong, full volume. A powerful, wide emotional range: he can beg, shout, scream and break his voice. No growling instead of words, no gasping, no groaning, no whispering. Not a demon, not a cartoon monster, not a narrator. Dry studio recording, no echo, no effects, no background sound.
```

3. 試し聞きの文を入れる欄があれば、次を使う。

```text
Milo, it's me, Curtis. Can you hear me? I'm still here.
```

4. 候補から、**一番低くて重く、言葉が聞き取れる声**を選び、**Use voice** を押す。名前は `curtis creature` にする。

- 前のカーティスの声が一覧に出ているなら、**Remix a voice** でその声を選び、次を足して作るほうが、同じ人に聞こえやすい。

```text
Same man, but his body has grown to twice its size: far deeper and heavier, with a thick throat and a rough gravel rattle under every word. Slow, clear words at full volume. He can beg, shout, scream and break his voice.
```

- 苦しさは声の説明に書かない（書くと、うめき声ばかりになる）。苦しさは下の Style に入れてある。
- 作り物の怪物の声に聞こえるときは、`a rough gravel rattle under every word` を `a slight gravel in the throat` に替える。足りない濁りは、組み込むときに重ねられる。

## B. セリフを録る

- 4つとも `curtis creature` の声で、1つずつ別のファイルにする。「入力欄」と「Style」をそれぞれ貼り付ける。
- 気に入ったものは、次を作る前に **Download** で保存する（履歴が残らない）。
- 音楽、効果音、響きは入れない。前後の無音は切らなくてよい。
- 秒数は目安。少し長くても合わせられる。迷ったら2つとも残す。

| ファイル名 | 字幕 | いつ言うか | 長さ |
|---|---|---|---|
| `inhere.wav` | まだ……　ここに……　いる…… | 自我が出る場面（目が合ったとき） | 2.0秒 |
| `cantstop.wav` | 止め……　られ……　ナイ…… | 自我が出る場面（怪物に戻る直前） | 2.2秒 |
| `killme-1.wav`＋`killme-2.wav` | マイロ……　苦しい……　ころ……　して……／ころ……　して……！ | 半分ダメージ後の戦闘中、ランダム | 7秒 |
| `helpme-1.wav`・`helpme-2.wav` | マイロ……　タスケ……　てぇえぇぇあぁがぁがぁ！ | 半分ダメージ後の戦闘中、ランダム | 3.5秒 |

### 1. inhere.wav

入力欄:

```text
I'm STILL... in HERE!
```

Style:

```text
Loud, full voice, shaking. He forces the words out one at a time through a locked jaw, desperate for his friend to recognize him.
```

### 2. cantstop.wav

入力欄:

```text
I can't... STOP IT!
```

Style:

```text
Loud, full voice, terrified of his own body. The words are broken apart by spasms, close to sobbing, the last word choked off.
```

### 3. killme.wav

入力欄:

```text
It HURTS! Kill... ME!
```

Style:

```text
Loud, raw, trembling voice, in unbearable pain. "It hurts" bursts out, then "kill" and "me" come slowly, one at a time, begging his best friend.
```

作れないと表示されたら、入力欄を `It HURTS! End... IT!` に替える（字幕はこちらで合わせる）。

### 4. helpme.wav

入力欄:

```text
Milo! HELP... meeeEEEAAAAAGH!
```

Style:

```text
Loud, desperate, reaching for his friend. "Milo" is clear and human. In the middle of "me" he loses control: the word stretches, cracks, and turns into a raw scream at full volume.
```

叫びがうまく崩れないときは、`Milo! HELP... meeee!` と `AAAAARGH!` の2つに分けて作り、`helpme-1.wav`、`helpme-2.wav` にする（つなぎます）。

---

できたファイルはデスクトップに置けばよい。ファイル名は自動で付いた名前のままでもよい。
