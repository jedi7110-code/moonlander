# 宇宙服の部屋（船外へ出る前の部屋）

2026-12-26に作り直し。以前は真っ黒な天井と床に水色の光る線が走り、金具は板に描いただけで、作り直した隣の区画から浮いていた。
目標は [reference-first-concept.webp](../cabin/reference-first-concept.webp)。

新旧の比較（左が以前）: [全体](review/before-after-ready.jpg)、[船外への扉](review/before-after-door.jpg)、[本人視点の窓](review/before-after-povReady.jpg)、[エアロック側](review/before-after-back.jpg)

## 変えていないもの

八角形の断面、窓の大きさと位置、床の八角の立ち位置、扉の大きさと開く動き、通路の幅。寸法の元は `src/obs/eva-ready-room.js` の `READY_ROOM`。
ベンチだけ25 cm左へ寄せた。開いた扉の先がベンチの右端に重なっていたため。

## 形の考え方

- 部屋の両端に鋳物の枠、窓に厚い締め付け枠。壁の板は大きく、継ぎ目を枠と窓に合わせる。
- 光る線はやめ、ほかの部屋と同じガード付きの照明を2つ付けた。
- 八角の立ち位置は、宇宙服の塵を吸う床格子。そばに吸い込み口のホースとブラシがある。
- 管は必ずどこかへつなぐ。タンクは天井の主管へ、主管は圧力の操作盤へ、小さいボンベは操作盤の下へ入る。
- 右端の骨組みは、下の階段室の `edgewall`（`tower.py`）をそのまま上へ続けた。
- 生活の跡は、出る前の確認表、「NO CAT」の貼り紙、船外に出た回数の印。
- **固定していない物を置かない**（2026-12-26、ユーザー指示）。船外への扉が開くと外へ飛び出すため。ベンチの毛布・本と、床の脱いだブーツは外した。
- ハッチ脇のつかまり棒の塗装は、手で握る高さ（床から約1.05〜1.55 m。`ready.py` の `GRASP`）だけ剥げる。上下の端と根元は小さな当て傷だけ（2026-12-30 の指示）。描き方は階段の手すりと同じ `bar`（`studies/stair-tower/README.md`）。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/ready.py` | 形。部屋 `readyRoom` と、動く扉 `hatchLeaf` |
| `build/build.py` | `public/assets/obs/ready/ready.bin`（約1 MB）へ書き出す。`--check` で浮いた部品と裏返しを検査 |
| `src/obs/ready-room-body.js` | 材質、照明、文字 |
| `src/obs/eva-ready-room.js` | 本編に置く。窓の奥の星、照明のレンズ、扉の上のランプもここ |

`ready.bin` が読めないときは、`eva-ready-room.js` に残した以前の形に戻る。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。検査5秒、書き出し7秒。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/ready-room/build/build.py -- $W --check
$B -b --factory-startup --python studies/ready-room/build/build.py -- $W --shade
node --test tests/obs-ready-room-body.test.js tests/obs-eva-ready-room.test.js
```

気をつけること：

- 部屋の照明は本物の光源ではなく、この部屋の材質の中だけで計算している（`READY_LAMPS`）。船の灯りは10 m先にあり、それだけでは天井と床が黒く沈む。照明を動かすときは `ready.py` の位置とそろえる。
- 扉 `hatchLeaf` は枠に触れさせない。枠・受け金具・ちょうつがいのピンは部屋の側に置く。`ship.js` が、名前に `lamp` などが入る部品を壁に残し、ほかを扉と一緒に動かす。
- Claude Code のサンドボックスの中では Blender が起動時に落ちる（GPUが見えないため）。サンドボックスの外で動かす。
- 撮影は `../stair-tower/look.js` の `ready`・`readyIn`・`readyBack`・`readyHatch`・`povReady`・`povReadyOut`。

左のエアロックの引き戸は[別に作り直した](../fixtures/README.md)。
