# エアロックの引き戸・コーヒーマシン・消火器・野菜と栽培棚・宇宙服の格納庫・銃の棚・猫の食器・帽子・ラウンジのテーブル・喫煙所

2026-12-26に、コードで組んでいた箱や円柱の形を Blender で作り直した。宇宙服の格納庫、銃の棚、猫の食器と餌、帽子、ラウンジのテーブルと上の小物、シャワー左の喫煙所は2026-12-27。

新旧の比較（左が以前）: [引き戸](review/before-after-door.jpg)、[コーヒーマシン](review/before-after-coffee.jpg)、[消火器](review/before-after-extinguisher.jpg)、[野菜](review/before-after-greens.jpg)、[宇宙服の格納庫](review/before-after-suitrack.jpg)、[銃の棚](review/before-after-gunrack.jpg)、[猫の食器](review/before-after-catfood.jpg)、[帽子](review/before-after-cap.jpg)、[ラウンジのテーブル](review/before-after-table.jpg)、[喫煙所](review/before-after-smoking.jpg)

動いているところ: [開いた引き戸](review/door-open.jpg)、[カーティスのコーヒー](review/curtis-coffee.jpg)、[噴射](review/spray.jpg)、[育ちきった3段](review/beds.jpg)、[消灯中の格納庫](review/suitrack-dark.jpg)、[テーブルの小物と煙草](review/lounge-in-use.jpg)

## 決まったこと

- **形は Blender で作る**（ユーザー指示）。コードの箱・円柱で備品や野菜を組まない。
- **野菜は3段で3種類。** 上からレタス、パクチョイ、赤葉レタス。1種類につき形が3つあり、向きと大きさを株ごとに変える。葉脈は絵、葉の波打ちは形。
- **塗装の剥げは少なく。** 引き戸の枠と取っ手は、最初の版で剥げが多すぎたため `wear` を下げた。

- **銃は横に寝かせる**（ユーザー指示「盾置きではなく横向きに」）。3段の深い棚に1丁ずつ。銃口は船体側。下は引き出し4つ。
- **帽子は6枚はぎの布を縫った形。** ソファの紺の1つと、階段の下の2つが同じ型紙で、色は `fixtures.js` の `CAP_DYES` で染める。
- **宇宙服はぶら下げず、1着ずつ格納庫に収める**（ユーザー指示）。八角の開口、内張りのクッション、腰の留め具、肩押さえ、背中のパックの受け台、靴の固定具、胸への補給ホース、巻き上げたシャッター。3着とも正面を向ける。
- **テーブルは溝入りのアルミ縁に化粧板、高さを留め具で決める支柱。** 四隅の丸いくぼみは、船が向きを変えるときに物を縛る金具。
- **喫煙所は缶だけでなく一式。** 赤い缶には砂を入れ、口に煙草を置く溝を4つ付ける。缶の上に吸気フード、棚の下にフィルター箱。吸い殻は、マイロの手が入る前側と右側には立てない。

## 変えていないもの

- テーブルの天板の寸法と高さ、支柱の位置、小物5つの置き場。ヘッドホンだけは、両耳とバンドの3点で机に着くよう約15度寝かせた。
- 灰皿2つの位置と、火を消す深さ。棚の幅と奥行き。煙草の長さと太さ、ライターの箱の寸法（マイロの指が合わせてある）。
- パッドの画面・キーの文字・刻印と、マグのロゴは以前と同じ物を JavaScript 側で付ける。

- 引き戸の開口・戸袋・動く幅・合わせ目の折れ線、錠のネジの位置。マイロとロボットの点検位置がこの寸法に合わせてある。
- コーヒーマシンの大きさ、カップの置き場、注ぎ口、ボタンの位置。カーティスの手がここへ来る。
- 消火器の太さとラベル、ホースを噴射中だけ隠すしくみ。
- 宇宙服の形と位置（足裏は床から35 cm、フックは高さ2.62 mのレール）、頭上のスポット。フックとレールは格納庫のひさしの裏に隠れる。
- 栽培棚の外枠、灯り、残量計、株の数（6株×3段）、育ち方と揺れ方。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/slidedoor.py` | 引き戸の枠と戸袋 `hatchCase`、左右の扉 `hatchLeafLeft`・`hatchLeafRight`。追加の色もここ |
| `build/coffee.py` | `coffeeMachine` |
| `build/extinguisher.py` | 本体・ホース・壁の受け具を別々に作る。マイロが本体だけを持っていくため |
| `build/greens.py` | 株9つ、栽培棚の受け皿と背板 `growBeds`、収穫かご `produceTray` |
| `build/suitrack.py` | 正面・ひさし・踏み台 `suitRack` と、1着分の内側 `suitBerth`（3回置く）。灯りと文字は `src/obs/eva.js`・`fixtures.js` |
| `build/gunrack.py` | 銃の棚 `gunRack` と1段分の内側 `gunSlot`（3回置く）。銃そのものは `../eva` |
| `build/catfood.py` | 猫の食器、粒、袋（満ちた物と空の物）、段ボール箱。袋の絵は `../cat-food` |
| `build/lounge.py` | テーブルの天板・支柱・足 `tableTop`・`tablePost`・`tableFoot`（格闘で倒れるため別々）、マグ `mugCup`・`mugEar`、灰皿 `tableAshtray`、ヘッドホン `headphones`、猫じゃらし `teaserStick`・`teaserLure`（ひもは動くので JavaScript）、パッド `padBody` |
| `build/smoking.py` | 喫煙所一式 `smokingPoint`、煙草 `cigarette` と火 `cigaretteEmber`、ライター `lighterBody`・`lighterLid`・`lighterWheel` |
| `../stair-tower/build/cap.py` | 帽子の布 `capCloth`、金具 `capMetal`、刺繍の下地 `capLogo` |
| `build/leafprint.py` | 葉の絵 `leaf.webp` と凹凸 `leaf-relief.webp`（3列＝3種類、下が葉の付け根） |
| `build/build.py` | `public/assets/obs/fixtures/fixtures.bin`（約2.1 MB）へ書き出す |
| `src/obs/fixtures.js` | 読み込み、文字、葉の材質 |

文字・画面・ガラス・ランプ・カップは JavaScript 側で付ける。`fixtures.bin` か葉の絵が読めないときは、以前の形に戻る。

`hatch-door-study.html` などの確認ページは `fixtures.bin` を読まないので、以前の形のまま。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。約65秒。サンドボックスの外で動かす。同時に2つ動かさない。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/fixtures/build/build.py -- $W --check
$B -b --factory-startup --python studies/fixtures/build/build.py -- $W --shade
$B -b --factory-startup --python studies/fixtures/build/leafprint.py     # 葉の絵を変えたときだけ
node --test tests/obs-fixtures.test.js tests/obs-fixtures-stowed.test.js tests/obs-fixtures-lounge.test.js tests/obs-suit-rack.test.js
```

撮影は `../stair-tower/look.js` の `slideIn`・`slideOut`・`slideBack`・`slideLock`・`coffee`・`coffeeNear`・`extinguisher`・`greens`・`greensNear`・`greensWall`・`suits`・`suitsNear`。

気をつけること：

- 葉は、焼き込んだ材質ではなく普通の材質にする。栽培灯（RectAreaLight）は焼き込んだ材質を照らさない。灯りが強いので、葉の明るさには `fixtures.js` で上限を付けてある。
- `cabin-fixtures.js` は両面の材質を無地の緑に差し替える。新しい葉は `userData.livingLeaf` で除外する。
- 収穫かごの株は、葉が側面を抜けない向きと大きさに並べてある。傾けるとはみ出す。
- 格納庫の留め具は宇宙服の実寸に当ててある。宇宙服の形や位置を変えたら `obs-suit-rack.test.js` で当たりを確かめる。天井のケーブルが高さ2.34 mまで垂れているので、奥の壁は2.32 mより高くしない。
- 扉の縁（`FOLD`）と戸袋の内側（`INSIDE`）の隙間は 1.5 mm。厚くすると開くときに擦る。
- 色の違う面を0.4 mmより近く重ねると、離れて見たときに明滅する。`obs-fixtures.test.js` が見つける。
- ヘッドホンの形を変えたら、机に置く角度（`lounge-table-props.js`）も計算し直す。`obs-fixtures-lounge.test.js` が浮きと沈みを見る。
