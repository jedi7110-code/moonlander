# 手持ちケース・医療アーム・ソファー・置いてあるブーツ・隔離カプセルと台車

2026-12-26に作り直し。

新旧の比較（左が以前）: [ソファー](review/before-after-sofa.jpg)、[医療アーム](review/before-after-arms.jpg)、[手持ちケース](review/before-after-case.jpg)、[黄色いケース](review/before-after-case-yellow.jpg)。近くから: [革](review/leather.jpg)、[ブーツ](review/boots-ready-room.jpg)（宇宙服の部屋に置いていた頃。今はここには置かない）

カーティスを船外へ出す場面のカプセル3つと台車: [新旧の比較](review/before-after-transit.jpg)、[結末の場面](review/film-disposal.jpg)

## 決まったこと

- **船内に置く靴は、本人が履いているブーツそのもの**（ユーザー指示）。似せた小道具を作らない。`src/obs/spare-boots.js` に、だれの物をどこに置くかの一覧がある。洗濯室の靴は `rear-room-furnishings.js`。
- **革に鋼板の模様を使わない。** 船の共通の材質は錆だれと塗装の剥げを描く。ソファーの背で「テクスチャが違和感」と指摘された。革は `fittings.js` の `leather()` を使う。
- **樹脂のケースに塗装の剥げを出さない。** `soft.py` の色の4番目の数字（剥げやすさ）を0にする。

## 変えていないもの

- ケースの大きさと置き場所、上に立つスプレー缶、ラベル。
- アームの関節の位置と動き。ただし右の先端だけ13 cm手前へずらした。走査する左の先端と、すれ違うときに重なっていたため。
- カプセルの大きさ（1.05 × 0.39 × 0.67 m）と積む間隔、台車の車輪・持ち手の高さ（1.103 m）・荷台が上がる幅。マイロの手とカメラがこの寸法に合わせてある。
- ソファーの座面の高さ（0.48 m）、前の縁、背の傾き、六角の意匠、ひじ掛けの高さ。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/soft.py` | 共通の形（丸い樹脂成形、詰め物、縫い目）と色 |
| `build/cases.py` | ケース4個。黄色と貨物室のものは壁の受け金具つき |
| `build/medarms.py` | アーム。腕は関節から次の関節（0.98 m）まで、軸はすべて z 向き |
| `build/sofa.py` | ソファー。革 `sofaLeather` と金属 `sofa` に分ける |
| `build/quarantine.py` | 隔離カプセル、台車、上がる荷台、その下の蛇腹。使うのは `src/obs/incident-disposal.js` |
| `build/weave.py` | 布の織り目の絵 `fittings/weave.webp`（[奥の部屋](../rear-rooms/README.md)の服に使う） |
| `build/leather.py` | 革のしぼの絵 `fittings/leather.webp`（継ぎ目なし、20 cm四方） |
| `build/build.py` | `public/assets/obs/fittings/fittings.bin`（約590 KB）へ書き出す |
| `src/obs/fittings.js` | 読み込みと革の材質 |

`fittings.bin` が読めないときは、以前の形に戻る。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。約20秒。サンドボックスの外で動かす。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/fittings/build/build.py -- $W --check
$B -b --factory-startup --python studies/fittings/build/build.py -- $W --shade
$B -b --factory-startup --python studies/fittings/build/leather.py       # しぼを変えたときだけ
node --test tests/obs-fittings.test.js tests/obs-medical-rig.test.js tests/obs-lounge-finish.test.js
```

気をつけること：

- 詰め物の模様は正面からまっすぐ貼る（`flat_sheet`）。輪に沿って貼ると、筋が中心へ放射状に集まる。
- 広い面を1枚の多角形で閉じると、ふちの陰が全体に広がって汚れて見える。上に `panel` を重ねる。
- 荷台は、斜めに立つ持ち手の柱の手前で切ってある。広げると、上がる途中で柱を突き抜ける。
- 右のアームは軸を反転して付ける。同じ向きだと、配線が折りたたんだ内側で挟まれる。
