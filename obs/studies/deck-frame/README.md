# 床の前縁・天井・船底・柱

2026-12-24に作り直し。以前は前縁も天井もほぼ黒い角材で、断面の絵の中で黒い帯に見えていた。
目標は [reference-first-concept.webp](../cabin/reference-first-concept.webp) の、使い込んだクリーム色の箱桁、太い配管、束ねた黒いケーブル。

新旧の比較（左が以前）: [全体](review/before-after-wide.jpg)、[前縁と天井](review/before-after-band.jpg)、[通路の天井](review/before-after-aisle.jpg)

比較の「以前」は、焼き込んだ形を読まずに組んだ船内。ラウンジ横の壁は、実際の以前の版ではロゴが付いていた。

## 変えていないもの

床の面と高さ、通路の幅、ハシゴ、手前のヘキサ型の壁、作業灯の位置と明るさ、各階の階高。

## 形の考え方

- 前縁は長い塗装板をボルト止めの帯でつないだ箱桁。板の長さはそろえず、換気口・取っ手・点検扉は間隔を空けて置く。
- 桁の下の太い管は鋳物の受けで桁から吊る。両端は桁の裏へ上がる。
- 天井の配管は1本が太く、細い2本とケーブル棚が共通の吊り金具に載る。黒い束のケーブルは両端の口金から垂れる。
- 船底は細いトラスにタンクと放熱器を収める。
- 船室と階段室の境は大きな柱。ここだけは断面を見る人のための物で、本人視点（手前のヘキサ型の壁が出ているとき）は隠れる。
- 以前から左の柱の前に下がっていた2本の鎖は外した（ユーザー指摘「外にあるのが謎」）。船の外側に、役目の分からない物を下げない。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/frame.py` | 形。道具は `../stair-tower/build/shop.py` と共用 |
| `build/build.py` | `public/assets/obs/deck/frame.bin` へ書き出す。`--check` で浮いた部品と裏返しを検査 |
| `src/obs/deck-frame.js` | 本編に置く。階の名前などの文字も |
| `src/obs/cabin-plate.js` | 読み込みと材質 |

`region` が付いた形は、まとめたあとも別の部品として残る。`cutaway` は本人視点で隠れ、影を落とさない。
`frame.bin` が読めないときは、`industrial.js` と `ship.js` の以前の形に戻る。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/deck-frame/build/build.py -- $W --shade
$B -b --factory-startup --python studies/deck-frame/build/build.py -- $W --check
node --test tests/obs-deck-frame.test.js
```

気をつけること：

- 通路の上は床から2.35 mより下へ何も出さない。ケーブルのたるみ `drop` を増やすとテストで落ちる。
- 天井は灯りに近く、白く飛びやすい。`cabin-plate.js` の `plateLight` が近くの光を抑えている。
- タンクの注意書きは `SERVICE_TANKS` と `TANK_LINE` の位置に貼る。`frame.py` の `vessel` を動かしたら両方直す。
- タンクの注意書きは丸い面に沿う薄いシート（`equipment-labels.js` の `addTankCaution`）。面の数と太さを `vessel` と同じにする。2026-12-25まで、32面のタンクに16面のシートを貼っていて、文字が帯状に隠れていた。
