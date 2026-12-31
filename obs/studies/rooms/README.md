# 部屋の備品と家具

`public/assets/obs/rooms/rooms.bin`（約1.8 MB）に、ラウンジの壁コンソール、3階分の家具、貨物の巻き上げ機、壁のスイッチ箱と部品棚が入る。

## 家具

2026-12-24に作り直し。以前は平らな板と真っ黒な箱を漫画風に塗っただけだった。
目標は [reference-first-concept.webp](../cabin/reference-first-concept.webp)。クリーム色の上の戸棚、緑の前板、手の届く所の道具はここから取った。

新旧の比較（左が以前）: [全体](review/before-after-wide.jpg)、[厨房](review/before-after-galley.jpg)、[本人視点の厨房](review/before-after-povGalley.jpg)、[水耕栽培と給水機](review/before-after-growing.jpg)、[冷却タンク](review/before-after-coolant.jpg)、[補給ハッチ](review/before-after-supply.jpg)、[操縦席](review/before-after-desks.jpg)、[医務](review/before-after-medbay.jpg)、[浴室の扉](review/before-after-wetrooms.jpg)、[寝台](review/before-after-berth.jpg)、[操縦席の椅子](review/before-after-seats.jpg)、[運動用の自転車](review/before-after-machine.jpg)、[貨物の巻き上げ機](review/before-after-hoist.jpg)、[壁の箱](review/before-after-boxes.jpg)

### 変えていないもの

置き場所、大きさ、手の触れる点（天板・流し・蛇口・受け皿・扉の面）、画面の位置、寝る面の高さ、扉の動き、人の通る幅。`tests/obs-furniture.test.js` が、焼き込んだ形そのもので確かめる。

### 形の考え方

- 色は3つにしぼる。食べ物と水と医務はクリームか白、しまう物は緑、機械は灰色。
- 汚れは控えめ。最初の版は扉の縁が黒ずみ、かびのように見えた。`rooms.py` の `shaded` と、塗装の剥げを半分にする行で抑えている。
- 管とケーブルは必ずどこかへつなぐ。冷却の管は壁、焼却炉は煙突、昇降台は油圧のホースまで壁へ入る。
- 補給ハッチの台は、荷物を受ける昇降台にした。以前の箱は床から浮いて見えた。
- タオルは布の計算で掛けてある（`../stair-tower/build/towels.py`、[新旧の比較](review/before-after-towel.jpg)）。取っ手や棚を動かしたら `tests/obs-towels.test.js` が当たりを見つける。
- 役目の分からない物は外した（戸棚の脇の黒い箱、冷却タンクの裏の茶色い管）。

### 椅子と自転車

2026-12-25に作り直し。使う人の体に合わせて作ってある（[座った所](review/seat-with-milo.jpg)、[こいでいる所](review/machine-with-milo.jpg)）。

- 真ん中の椅子は、マイロが配送を注文するときに座る。以前は椅子の中心から23 cm横に座り、座面に約10 cm沈んでいた。注文に行く場所（`layout.js` の `CONSOLE_SEAT`）を椅子の中心に合わせ、座面の高さを体の高さにした。椅子は彼が座る向きに回してある。
- 左の椅子には上着、右の椅子にはヘッドセットが掛かっている。
- 真ん中の椅子の座面は回る（2026-12-28、ユーザーの指摘「座る時に足が椅子に貫通する、座面を回転させてから座る立つで」）。土台 `seatBase` は動かさない。
  - マイロが通路で背を向ける間に座面が通路側へ回り、小さく4歩下がって腰を下ろし、座ったまま机へ回る。立つときは逆。流れは `src/obs/console-visit.js`、姿勢は `src/obs/console-pose.js`。途中でやめても、来た道を戻る。
  - 立つ位置は椅子の中心から33 cm。座った姿勢の足の位置と同じなので、足は床で滑らない。座る高さや足の位置を変えたら `CONSOLE_SEATING.stand` も合わせる。
  - LEVEL 1 の通路は3脚の後ろへふくらむ（`cabin-walkway.js` の `CONSOLE_PASSAGE`）。以前は椅子の真上を通っていた。ここはロボの通り道と重なるので、マイロが通る間と座る・立つ間はロボが外で待つ。座って机を向いている間は通れる。
- 自転車のサドル・ペダル・握りの位置は `gym-pose.js` が決める。脚が車輪をまたぐので、サドルと前の柱の間には何も置かない。
- 以前はペダルが車輪の覆いに食い込み、マットに足が沈んでいた。車輪を薄くし、マットを5 mmにした。

### 操縦席の操作面

2026-12-25、「座ったときに胸の高さになってしまっている」と指摘があり、操作面を床から1.21 mの所から0.785 mへ下げた。画面の高さは変えず、間の面に計器、ブレーカー、小物入れを置いた。高さは `machines.py` の `DESK` と `layout.js` の `CONSOLE_DESK` を同じ値にする。手は `characters.js` がキーの上へ運ぶ。

### 巻き上げ機と壁の箱

2026-12-25に作り直し（`cargo.py`）。「鎖とフックのクオリティを改善」「これ系のパネルも周りから浮いている」という指摘による。

- 鎖は1こまずつの形で、2本とも下の滑車へ入る。途中で切れた端はない。余った鎖は巻き上げ機の横の桶に入る。
- スイッチ箱6個は、灰色の鉄の箱に濃い緑の面。以前は黒い板に白と青の光る四角が並ぶだけだった。光るボタンとランプだけは `furniture.js` の `SWITCHES` で足すので、位置を `cargo.py` とそろえる。船が暗くなっても自分で少し光る。
- 配電箱3個と、部品棚4か所（部品の箱、予備品の扉、ジムの配管）も同じ作りにした。
- 主観視点の窓側の壁にも同じ箱が付く。そこには電線管がないので、差し込み口から短いケーブルを壁の中へ入れている（`viewing-wall-dressing.js`）。
- 貨物室の換気ファンは外した（2026-12-25、ユーザー決定）。換気は天井の口が受け持つ。
- ボタンの色を明るくしすぎると、船内の灯りで白く飛ぶ。塗装の色より2段ほど暗くしておく。

### まだ以前のままのもの

この章に残っていたものは、すべて作り直した。エアロックの引き戸、栽培棚の受け皿と背板は[引き戸・コーヒーマシン・消火器・野菜](../fixtures/README.md)。奥の3部屋は[作り直した](../rear-rooms/README.md)。宇宙服の部屋は[作り直した](../ready-room/README.md)。医務の腕・ソファー・手持ちケースも[作り直した](../fittings/README.md)。栽培用の灯りは焼き込んだ材質に映らないので、葉だけは別の材質にしてある。

## ラウンジ横の壁コンソール

2026-12-24。ユーザーの指摘「ラウンジ横の壁のロゴダサいのでいらないですね、モニター系の壁コンセールのほうがいい」で、TARAIRON のロゴ板を外して置いた。

- 大きい画面は船内時刻、気温、気圧、静粛時間、食料・水・猫餌の残り、伝言。小さい画面は地球との通信と船外カメラ。
- 時刻・気温・気圧・残量・荷物の状態は本編の値で、1秒ごとに描き直す。伝言、手紙の数、通信の遅れは飾り。
- 上の2本の管は天井近くの配管の裏へ上がり、受話器のコードは本体の下へ戻る。
- 塗装の剥げは控えめにする。最初の版は剥げと汚れが多く、画面より壁の模様が目立った。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/rooms.py` | 壁コンソール。全部の形の一覧、置き場所 `LOCAL`、陰の濃さ `shaded` |
| `build/joinery.py` | 家具共通の部品（扉、取っ手、くぼみ、管）と色 |
| `build/cabinets.py` | 戸棚、給水機、浴室の扉、医務 |
| `build/machines.py` | 冷却タンク、補給ハッチ、焼却炉、操縦席の台（寝台は [bunk-recess](../bunk-recess/README.md)） |
| `build/kitchen.py` | 厨房 |
| `build/seats.py` | 操縦席の椅子と、その上の上着・ヘッドセット。運動用の自転車 |
| `build/cargo.py` | 貨物の巻き上げ機、壁のスイッチ箱・配電箱・部品棚 |
| `build/garden.py` | 栽培棚の外側、壁のケーブル、灰皿の棚、ダンベル |
| `build/build.py` | `rooms.bin` へ書き出す。`--check` で浮いた部品と裏返しを検査 |
| `src/obs/furniture.js` | 家具を本編に置く。家具に書いてある文字もここ |
| `src/obs/room-plates.js` | 壁コンソール。位置 `LOUNGE_CONSOLE` は `rooms.py` と同じ値にする |
| `src/obs/console-screens.js` | 画面の絵。操縦席の3枚と共用 |

`rooms.bin` が読めないときは、`ship.js` などに残した以前の形に戻る。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。約45秒。ほかの Blender と同時に動かさない（陰の書き出しが黙って抜けたことがある）。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/rooms/build/build.py -- $W --check          # --from=seats を足すと、そのファイルの分だけ検査
$B -b --factory-startup --python studies/rooms/build/build.py -- $W --shade
node --test tests/obs-furniture.test.js tests/obs-console-visit.test.js tests/obs-room-plates.test.js tests/obs-console-screens.test.js tests/obs-gym.test.js tests/obs-gym-transfer.test.js
```

気をつけること：

- **形や置き場所を変えたら、[壁と床](../cabin-shell/README.md)の陰も焼き直す。** 家具が落とす陰は壁と床に焼き込んである。
- くぼみを作ったら `carcass` の `inside` をくぼみより深くする。浅いと内側の黒い板がふさいで真っ黒になる。
- 画面の前をふさがない。操縦席のガラスは z = -0.45。最初の版はフードの裏板が画面を隠した。
- 引き戸の材質は扉ごとに1つ作る（`shutter.js`）。ただの複製では焼き込みの材質が壊れる。
- 文字の位置は `furniture.js` の `LETTERS` に数字で書いてある。部品を動かしたら合わせる。検査が、埋もれた文字と浮いた文字を見つける。
- 同じ高さに2枚の面を重ねない。画面がちらつく。スイッチ箱の最初の版と、それまでの家具4点で起きていた。`tests/helpers/doubled-faces.js` が色の違う面の重なりを探す。
