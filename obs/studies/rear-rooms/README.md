# 奥の3部屋と、掛かっている服

2026-12-26に作り直し。門の奥にある、当直室（LEVEL 1）・洗濯室（LEVEL 2）・貯蔵室（LEVEL 3）。

新旧の比較（左が以前）: [入り口の枠](review/before-after-gate.jpg)、[当直室の机](review/before-after-desk.jpg)、[当直室](review/before-after-rear1.jpg)、[洗濯室](review/before-after-rear2.jpg)、[掛かっている服](review/before-after-closetTop.jpg)、[貯蔵室](review/before-after-rear3.jpg)

## 決まったこと

- **服は布の計算で吊るす**（ユーザー指示「簡略化されすぎなのでリアルに」）。型紙どおりに切った平らな布を縫い合わせ、ハンガーに掛けて重さで垂らす。しわは手で作らない。
- 棚の靴はマイロが履いているブーツそのもの（[手持ちケースなどの決まり](../fittings/README.md)と同じ）。左右を2 cm 弱まで寄せてそろえ、紐と横の布が正面から見えるように斜めに置く（2026-12-31 の指示、[新旧の比較](review/before-after-boots.jpg)）。置き方は `rear-room-furnishings.js` の `storedBoots`、下のトレーは `laundry.py`。トレーは床の排水溝の枠に重ねない。
- **奥の部屋の入り口の八角枠は、形と色を変えない**（ユーザー指示）。2026-12-27に作り直したのは厚み、ボルト、ゴム、内側の鋼の3段だけ。縞の幅と角度、白 `#eeeae0`、橙 `#b33c28` は以前の値。
- **乾燥機と洗濯機のドラムはクロームの金属**（2027-01-01 の指示「金属風、処理は重くしない」、[新旧の比較](review/before-after-drum.jpg)）。専用の材質や映り込みの計算は足さない。`laundry.py` の `tumbler` が、奥の同心円のプレスで天井灯を拾い、扇形の光は面の色に塗ってある。金属を1にすると暗い船内では黒く、0.6 以下だとアルミに見える（今は0.74）。`build.py` は磨いた面（`bright`）の陰を浅くする。深いままだと、陰のぶん汚れの染みが出る。
- **乾燥機と洗濯機のメーカーは MASHIMOTO**（2027-01-01 の指示。小説でミラが同期検査を受けるマシモト基建から）。右下に銘板の形で付ける。2つの M は2連アーチの高架橋。形は `src/obs/mashimoto-logo.js` にあり、[赤いマーク付き](logo/mashimoto-mark.svg)・[文字だけ](logo/mashimoto-word.svg)・[銘板](logo/mashimoto-plate.svg)の3種。機械には銘板を右下に付ける。[付けた所](review/mashimoto-plate.jpg)
  - ほかに付けた所（2027-01-01 の指示、[まとめ](review/mashimoto-places.jpg)）：エスプレッソマシンの受け皿の右端（`coffee-machine.js`）、給水機の右下（`furniture.js`）、母艦の両舷の「T / 03」の下（`exterior-craft-marks.js` の `MAKER`、文字だけの版を同じ塗料で）。どれも元からある印刷シートの空きに描き、描画回数は増やさない。船体の剥げは専用の細かいもの。ほかの文字と同じ大きさで剥がすと、O が G に見える。
- **当直室の机には、画面を開いたノート型の端末。** 望遠鏡、鉛筆、定規は左の端に寄せる（ユーザー指示）。
- **タオルは布の計算で掛ける**（ユーザー指示「貫通しないように」）。`../stair-tower/build/towels.py`。
- 布には鋼板の錆や剥げを出さない。`rear-rooms-body.js` の布の材質が、織り目 `fittings/weave.webp` を使う。

## 変えていないもの

- 部屋の大きさ、門、星の窓、鏡の位置と大きさ。
- 洗濯機の扉のちょうつがい、中で回る洗濯物、かご、ロボが荷物を置く場所、猫のえさの置き場所、カーティスが立つ場所。
- 作業灯2つの位置。船の照明は手前の1つだけを数えるので、奥の1つは部屋の材質が自分で計算する。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/drape.py` | 服4種（Tシャツ、作業シャツ、トレーナー、かごの洗濯物）を布の計算で吊るし、`作業用フォルダー/hung-*.npz` に残す |
| `build/clothes.py` | 襟、前立て、ポケット、縫い目、ハンガー、ジーンズ、胸の印刷 |
| `build/common.py` | 内張り、梁、門の内側の縁、灯りの覆い、配管、棚、たたんだ布 |
| `build/ops.py`・`laundry.py`・`stores.py` | それぞれの部屋の家具と小物 |
| `build/gate.py` | 入り口の八角枠 `gateFrame`。`src/obs/gate-frame-finish.js` が置く |
| `build/build.py` | `public/assets/obs/rear/rear.bin`（約1.7 MB）へ書き出す |
| `src/obs/rear-rooms-body.js` | 読み込み、材質、文字。`rear.bin` が読めないときは以前の形に戻る |

動く物（洗濯機の扉など）と印刷ラベルは `src/obs/rear-room-furnishings.js`、洗面台は `src/obs/grooming.js`、門と灯りは `src/obs/bulkhead-gate.js`。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。サンドボックスの外で動かす。最初の1行は服の形を変えたときだけ（全部で約1分半。名前を付ければその服だけ）。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/rear-rooms/build/drape.py -- $W
$B -b --factory-startup --python studies/rear-rooms/build/build.py -- $W --check
$B -b --factory-startup --python studies/rear-rooms/build/build.py -- $W --shade
node --test tests/obs-rear-rooms-body.test.js tests/obs-rear-rooms.test.js tests/obs-gate.test.js tests/obs-towels.test.js
```

気をつけること：

- 作業用フォルダーに `hung-*.npz` がないと `build.py` は動かない。別のMacでは `drape.py` から始める。
- 布の下のハンガーは描かない。ならした肩は計算に使った棒より薄く、棒が布から透けて出る。
- 色が変わる境目（トレーナーのリブ）は、型紙の線として布に入れる（`ribbed`）。あとから塗り分けると、境目がぎざぎざになる。
- 襟やポケットの厚みは布の外向きに付ける。横向きに付けると、表と裏が重なってちらつく。
