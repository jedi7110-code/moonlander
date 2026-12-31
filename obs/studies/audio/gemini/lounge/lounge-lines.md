# ラウンジの会話 6本 ── Google AI Studio 用

マイロとカーティスがラウンジで並んで座ったときに話す、短い会話です。声は英語、字幕は画面の言語になります。

**録音は全部で12本。** 会話1本につき、マイロの分とカーティスの分を1本ずつ録ります。1人分のセリフを続けて録り、セリフごとの切り分けはこちらでします。

---

## A. 声を用意する

**先に、前の声が使えるか確かめます。** 右上の鍵のマークで、プロジェクト **Moonlander** のキー（末尾が `xiXg`）を選び、声の一覧を開きます。12月28日に作ったマイロとカーティスの声が出てきたら、それを使ってください。**この A は飛ばして、B に進めます。**

出てこないときだけ、下の手順で2つ作ります。声は、そのとき選んでいるプロジェクトに保存されるので、作るときも録るときも同じキーを使ってください。

デスクトップの「今の声_聞き比べ用」に、今船内で使っている声を入れました。**同じ人に聞こえる候補**を選んでください。変身や戦闘の場面には、今の声がそのまま残るためです。

### マイロ（名前は `milo`）

**Create new voice** の説明欄:

```text
A 34-year-old American man, an astronaut on a long mission. Natural baritone, medium-low pitch, warm but slightly rough and husky. Neutral American accent. Understated and masculine. He speaks at a normal conversational volume, clearly voiced, never whispering. Unhurried by default, with short, plain phrasing and slightly soft consonants. He holds his feelings back, but the voice can tighten into real fear, crack a little, or break into a hard shout. Not a narrator, not an announcer, not cheerful, no vocal fry, no theatrical growl. Dry studio recording, no echo, no background sound.
```

試し聞きの文（見本の1つ目と同じセリフなので、聞き比べやすい）:

```text
Curtis? What's wrong? Is it your arm?
```

### カーティス（名前は `curtis`）

**Create new voice** の説明欄:

```text
A Black American man in his early forties, a ship's crewman. Natural African American voice: deep, warm, resonant bass-baritone with a slightly gravelly edge, clearly lower and heavier than a young man's voice. Calm, relaxed everyday conversation at an easy pace, as if talking to a friend over coffee. Plain and friendly, with quiet confidence and a little dry humor. Relaxed American accent, no exaggerated slang, not a caricature. Clear full sentences, steady breathing, no gasping, no groaning, no whispering. Not a narrator, not an announcer. Dry studio recording, no echo, no background sound.
```

試し聞きの文:

```text
You think that island's real? First thing I do when we get home. Three days on that beach. Not moving.
```

カーティスの見本は叫び声だけなので、声の低さと太さで選んでください。

---

## B. 会話を録る

- 「入力欄」と「Style」をそれぞれ貼り付けます。入力欄の空いた行は、相手が話すあいだの間です。そのまま貼ってください。
- 気に入ったものは、**次を作る前に Download で保存**します（履歴が残りません）。
- ファイル名は自動で付いた名前のままで構いません。置き場所はデスクトップです。
- 迷ったら2つとも残してください。間が短くても、セリフがつながっていなければ切り分けられます。
- 音楽、効果音、響きは入れません。
- まず「5. 腕」の2本だけ録って、2人の声が合うか聞いてみるのがおすすめです。

### 1. 金曜の映画

| | 字幕 | 英語 |
|---|---|---|
| カーティス | 金曜の映画、もう決めたぞ。 | Friday's movie? Already picked it. |
| マイロ | 頼むから、サメはやめてくれ。 | Please. Not another shark. |
| カーティス | サメじゃない。……ワニだ。 | It's not a shark. ... It's a crocodile. |
| マイロ | 宇宙まで来て、ワニか。 | We come all the way out here... for a crocodile. |
| カーティス | 宇宙で見るから、安心なんだろ。 | That's the whole point. It can't get us up here. |

**1-カーティス**（`film-curtis`）

入力欄:

```text
Friday's movie? Already picked it.

It's not a shark. ... It's a crocodile.

That's the whole point. It can't get us up here.
```

Style:

```text
Normal conversational volume, clearly voiced. Relaxed on a couch with his best friend, very pleased with himself. A proud little pause before "It's a crocodile." Dry humor, never announcing. About three seconds of silence between the lines.
```

**1-マイロ**（`film-milo`）

入力欄:

```text
Please. Not another shark.

We come all the way out here... for a crocodile.
```

Style:

```text
Normal conversational volume, clearly voiced. Tired but fond of his friend. Deadpan: he has suffered through these movies before. The second line is a slow, flat disbelief. About three seconds of silence between the lines.
```

### 2. 階段の勝負

| | 字幕 | 英語 |
|---|---|---|
| カーティス | 日曜の飯、お前の番だな。 | Sunday dinner's on you. |
| マイロ | 階段は、俺が勝っただろ。 | I won on the stairs, remember? |
| カーティス | ルーシーを抱えてた。あれは反則だ。 | You were carrying Lucy. That's cheating. |
| マイロ | あいつが勝手に乗ってきたんだ。 | She jumped on me. I didn't ask her to. |
| カーティス | じゃあ、勝ったのはルーシーだ。 | Then I guess Lucy won. |

**2-カーティス**（`stairs-curtis`）

入力欄:

```text
Sunday dinner's on you.

You were carrying Lucy. That's cheating.

Then I guess Lucy won.
```

Style:

```text
Normal conversational volume, clearly voiced. Teasing his friend with a straight face, like a judge reading a verdict. The last line is quietly triumphant. About three seconds of silence between the lines.
```

**2-マイロ**（`stairs-milo`）

入力欄:

```text
I won on the stairs, remember?

She jumped on me. I didn't ask her to.
```

Style:

```text
Normal conversational volume, clearly voiced. Mildly offended, defending himself, half laughing by the end of the second line. About three seconds of silence between the lines.
```

### 3. マグカップ

| | 字幕 | 英語 |
|---|---|---|
| カーティス | 3817のやつ、またマグカップを数えてたぞ。 | Thirty-eight seventeen's counting the mugs again. |
| マイロ | 一つ足りないからだ。 | That's because one's missing. |
| カーティス | ……俺の部屋にはない。 | Well... it's not in my room. |
| マイロ | まだ何も聞いてないぞ。 | I didn't ask. |
| カーティス | ……二つある。 | Okay... two. There's two. |

**3-カーティス**（`mugs-curtis`）

入力欄:

```text
Thirty-eight seventeen's counting the mugs again.

Well... it's not in my room.

Okay... two. There's two.
```

Style:

```text
Normal conversational volume, clearly voiced. The first line is casual gossip. The second is a little too innocent. The last is a sheepish confession, one word at a time. About three seconds of silence between the lines.
```

**3-マイロ**（`mugs-milo`）

入力欄:

```text
That's because one's missing.

I didn't ask.
```

Style:

```text
Normal conversational volume, clearly voiced. Matter-of-fact, not looking up. The second line is short and dry: he has caught him. About three seconds of silence between the lines.
```

### 4. ポスターの島

| | 字幕 | 英語 |
|---|---|---|
| カーティス | あの島、本当にあると思うか。 | You think that island's real? |
| マイロ | どこかにはあるだろ。 | It's got to be somewhere. |
| カーティス | 帰ったら行く。砂浜で、三日は動かない。 | First thing I do when we get home. Three days on that beach. Not moving. |
| マイロ | お前が、三日もじっとしていられるのか。 | You? Sit still for three days? |
| カーティス | ……腕が治ったら、泳ぎたいんだ。 | Soon as this arm heals up... I want to swim. |

**4-カーティス**（`island-curtis`）

入力欄:

```text
You think that island's real?

First thing I do when we get home. Three days on that beach. Not moving.

Soon as this arm heals up... I want to swim.
```

Style:

```text
Normal conversational volume, clearly voiced, easy pace. Looking at a beach poster on the wall and dreaming out loud. The last line is softer in feeling, not in volume: he really means it. About three seconds of silence between the lines.
```

**4-マイロ**（`island-milo`）

入力欄:

```text
It's got to be somewhere.

You? Sit still for three days?
```

Style:

```text
Normal conversational volume, clearly voiced. Warm and unhurried. The second line is a gentle tease with a smile in the voice. About three seconds of silence between the lines.
```

### 5. 腕

| | 字幕 | 英語 |
|---|---|---|
| マイロ | 腕、まだ痛むか。 | That arm still hurting? |
| カーティス | いや。ただ、かゆい。 | No. It just itches. |
| マイロ | 治りかけだろ。 | Means it's healing. |
| カーティス | だといいが。……夜になると、熱いんだ。 | Hope so. ... It runs hot, though. At night. |
| マイロ | 明日、もう一度診よう。 | We'll take another look tomorrow. |
| カーティス | ああ。明日な。 | Yeah. Tomorrow. |

**5-マイロ**（`itch-milo`）

入力欄:

```text
That arm still hurting?

Means it's healing.

We'll take another look tomorrow.
```

Style:

```text
Normal conversational volume, clearly voiced. Caring but casual, a man who does not like to show he is worried. The last line is a calm promise. About three seconds of silence between the lines.
```

**5-カーティス**（`itch-curtis`）

入力欄:

```text
No. It just itches.

Hope so. ... It runs hot, though. At night.

Yeah. Tomorrow.
```

Style:

```text
Normal conversational volume, clearly voiced. Playing it down so his friend will not worry. A short hesitation before "It runs hot". "Yeah. Tomorrow." is light, as if it were nothing. About three seconds of silence between the lines.
```

### 6. 月の夢

| | 字幕 | 英語 |
|---|---|---|
| カーティス | 月のあれ、夢に出るか。 | That thing on the Moon. You ever dream about it? |
| マイロ | ……たまに。 | Sometimes. |
| カーティス | 俺の夢じゃ、向こうから話しかけてくる。 | In mine... it talks to me. |
| マイロ | 何て。 | What does it say? |
| カーティス | それが、思い出せないんだ。 | That's the thing. I can never remember. |
| マイロ | ……コーヒー、淹れるか。 | Want some coffee? |
| カーティス | 頼む。濃いのを。 | Yeah. Make it strong. |

**6-カーティス**（`dream-curtis`）

入力欄:

```text
That thing on the Moon. You ever dream about it?

In mine... it talks to me.

That's the thing. I can never remember.

Yeah. Make it strong.
```

Style:

```text
Normal conversational volume, clearly voiced, slow. Trying to sound casual about something that scares him. "It talks to me" is flat and serious. The last line is relieved to change the subject. About three seconds of silence between the lines.
```

**6-マイロ**（`dream-milo`）

入力欄:

```text
Sometimes.

What does it say?

Want some coffee?
```

Style:

```text
Normal conversational volume, clearly voiced. Reluctant to talk about it. "What does it say?" comes carefully. The last line is kind, a way out for his friend. About three seconds of silence between the lines.
```

### 追加（2027-01-01）：月面の話 2本

同じ声で、同じように1人1本ずつ録ります。全部で4本です。

### 7. あいつら（月面のエイリアン）

| | 字幕 | 英語 |
|---|---|---|
| カーティス | ……なんだったんだ、あいつらは。 | What the hell were those things? |
| マイロ | さあな。撃っても撃っても、地面から湧いてきた。 | Beats me. I kept shooting, and they kept coming up out of the ground. |
| カーティス | 足の下だぞ。俺たち、あの上で二日も寝てたんだ。 | Right under our feet. We slept on top of them for two days. |
| マイロ | 司令部は知ってたんだ。地面の下に、何かいるって。 | Command knew. They knew something was down there. |
| カーティス | ……先に言えよ、そういうことは。 | Yeah, well... they could've mentioned it. |

**7-カーティス**（`aliens-curtis`）

入力欄:

```text
What the hell were those things?

Right under our feet. We slept on top of them for two days.

Yeah, well... they could've mentioned it.
```

Style:

```text
Normal conversational volume, clearly voiced. Weeks later, on a couch, still trying to make sense of what he saw on the Moon. The first line is honest bewilderment, not a joke. The second creeps him out. The last is dry, bitter humor. About three seconds of silence between the lines.
```

**7-マイロ**（`aliens-milo`）

入力欄:

```text
Beats me. I kept shooting, and they kept coming up out of the ground.

Command knew. They knew something was down there.
```

Style:

```text
Normal conversational volume, clearly voiced, unhurried. A man who does not like to talk about that fight. He states it plainly. "Command knew" is low and flat, with anger held back. About three seconds of silence between the lines.
```

### 8. 礼（救出のあと）

| | 字幕 | 英語 |
|---|---|---|
| カーティス | まだ、礼を言ってなかったな。 | I never said thank you. |
| マイロ | 何の。 | For what? |
| カーティス | 月だよ。俺と彼女を、迎えに来てくれただろ。 | The Moon. You came down there for us. For her and me. |
| マイロ | 命令だったからな。 | Those were my orders. |
| カーティス | 通信が切れて、二日だぞ。普通は諦める。 | Two days without a signal. Anybody else would've given up. |
| マイロ | ……金曜の映画、まだ見てなかったからな。 | Well... we still had a movie to watch. |

**8-カーティス**（`thanks-curtis`）

入力欄:

```text
I never said thank you.

The Moon. You came down there for us. For her and me.

Two days without a signal. Anybody else would've given up.
```

Style:

```text
Normal conversational volume, clearly voiced. A big man who is not good at saying thank you, and means every word. Plain and sincere, never sentimental. About three seconds of silence between the lines.
```

**8-マイロ**（`thanks-milo`）

入力欄:

```text
For what?

Those were my orders.

Well... we still had a movie to watch.
```

Style:

```text
Normal conversational volume, clearly voiced. A little embarrassed to be thanked, brushing it off. The last line is warm, dry understatement with the hint of a smile. About three seconds of silence between the lines.
```

---

## うまくいかないとき

- **ヒソヒソ声になる：** Style の先頭に `Full voice, not a whisper.` を足します。
- **ナレーターのように読む：** Style に `Talking to one friend sitting next to him, not to an audience.` を足します。
- **3817 を変に読む：** 入力欄の `Thirty-eight seventeen` を `Three-eight-one-seven` に替えます。
- **セリフがつながってしまう：** セリフを1つずつ別に録ってください。
