# 本人視点で見える、窓側の壁

2026-12-27に作り直し。横からの画面では手前にあるので描かず、人物の視点に切り替えたときだけ見える壁。以前は平らな板に黒い四角と窓枠が付くだけだった（ユーザー指示「外側の壁のクオリティもあげて」）。

新旧の比較（左が以前）: [通路](review/before-after-user.jpg)、[正面](review/before-after-face.jpg)、[宇宙出口の横](review/before-after-lock.jpg)

## 決まったこと

- 1.52 mごとに船体の肋材。間の板は3種類（窓、配管、点検口）で、窓は以前と同じ並び。
- 色は船内の壁と同じクリーム色。鋼の色は、つなぎ板、通気口、窓枠の内側だけ。最初の版は肋材と窓枠の剥げが強すぎた。
- 上の角は緑のダクトが通る。以前の真っ黒な継ぎ目を隠す。
- 手すりは黄色。床から80 cm。
- 両端は柱で閉じる。以前は LEVEL 1 の宇宙出口の横だけ壁の端が開いていて、奥に宇宙が見えていた。

## 変えていないもの

断面（`src/obs/viewing-wall-profile.js`）、窓の位置と大きさ、足元の灯り、分電箱などの小さな箱、画面の絵、人の通る幅。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/wall.py` | 窓・配管・点検口の板、肋材、両端、柱、縦の配管、通気口付きの点検扉、補助の航法画面 |
| `build/build.py` | `public/assets/obs/wall/wall.bin`（約0.4 MB）へ書き出す |
| `src/obs/viewing-wall-body.js` | 読み込み、並べ方、番号などの文字 |
| `src/obs/viewing-wall.js` | 窓のガラス、灯り、裏の気密壁、星。`wall.bin` が読めないときは以前の壁を描く |

色と部品は `../rear-rooms/build/common.py` と共用。座標は見る人から見た向き（右が x、床から上が y、手前が z、縦の板が z = 0）。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。約20秒。ほかの Blender と同時に動かさない。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/near-wall/build/build.py -- $W --check
$B -b --factory-startup --python studies/near-wall/build/build.py -- $W --shade
node --test tests/obs-window-wall-body.test.js tests/obs-viewing-wall.test.js tests/obs-stair-tower-fit.test.js
```

点検扉の灯りの位置は `wall.py` の `SLOTS` と `viewing-wall-body.js` の `SERVICE_LAMPS`、画面の位置は `monitor()` と `SCREEN_PLACE` をそろえる。
