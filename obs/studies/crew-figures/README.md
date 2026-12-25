# マイロとカーティスの体・顔・髪（2026-12-23）

2人の顔、頭、体、骨格、髪、ヒゲを作り直したときの、作り方と注意です。

![歩き・立ち姿と船内](figures.jpg)

![船内](cabin.jpg)

![髪とヒゲの伸び方。左から、散髪したて、伸びかけ、中ほど、15日後](growth.jpg)

## 決まっていること

- 身長は、はだしでマイロ182 cm、カーティス188 cm（ユーザーの指定）。
- マイロの顔は、ラウンジのロッカーに貼ってある雑誌の表紙（TIME、Newsweek）と家族写真の顔。髪とヒゲは15日かけて伸び、散髪と髭剃りで戻る。
- マイロの顎は、横から見て唇より前に出さない（ユーザーの指摘「顎が出過ぎ」）。
- 首を前に出さない（ユーザーの指摘「スマホの見すぎ首」）。立ち姿で、首の付け根（C7）から耳への角度は54°（標準は50〜55°）、耳は肩の前2.4 cm。歩くときは顔をほぼ水平に保つ。位置は `scan.py` の `FORWARD` と `src/obs/head.js`、歩きの視線は `mocap-walk.js` の `WALK_GAZE` で決める。
- 体の形は、実在の人のスキャンをもとにした人体モデルから取る（ユーザーの指摘「背中がえぐれている」）。背中は、肩甲骨の高さが首の付け根と腰の両方より後ろへ張り出す。球や筒を組み合わせて体を作らない。
- カーティスはサミュエル・L・ジャクソンに似た雰囲気。本人の写真は使わず、面長、広い額、高い頬骨、丸く広い鼻、厚い下唇、口ひげとあごひげという特徴だけで作っている。

## 作り方

| ファイル | 役割 |
|---|---|
| `scan.py` | もとの頭部スキャン（Lee Perry-Smith、CC BY 3.0）の読み込みと、体への載せ方 |
| `likeness.py` | 写真3枚で同じ部位の点を取り、3枚に同時に合う立体の顔を計算する |
| `people.py` | 2人の違い（骨格、目、彫りの量）。顔を直すときは、まずここ |
| `face.py` `lids.py` | まぶたと口を開閉できる形にする |
| `skin.py` `surface.py` | 肌の色、しわ、毛穴、眉、ヒゲの影を2048ピクセルの画像に描く |
| `hair.py` | 髪とヒゲ。1本の房ごとに「切りたて」と「15日後」の2つの形を持つ |
| `reference-man.npz` | 体のもとにした男性。Blender Studio「Human Base Meshes」v1.4.1の `GEO-body_male_realistic`（CC0） |
| `man.py` | その男性をまっすぐ立たせ、腕と脚を2人の骨格に合わせて曲げる |
| `body.py` | 以前の体の表面（点の並び、手、動きの割り当て）を、その男性の形へ張り付ける |
| `export.py` `build.py` | 本編が読む `public/assets/obs/crew/` のファイルに書き出す |

頭（Blender 4.4。1人約55秒。形だけなら `--skip-paint` で4秒、画像を粗く作るなら `--draft`）:

```bash
Blender -b --factory-startup --python studies/crew-figures/build.py -- WORK milo
```

```bash
Blender -b --factory-startup --python studies/crew-figures/build.py -- WORK curtis
```

体（約15秒）:

```bash
Blender -b --factory-startup --python studies/crew-figures/body.py
```

体の形を変えたら、[服](../clothes/README.md)も着せ直します。

見た目の確認は、`look.js`（頭だけ）、`cabin.js`（本編の船内）、`../human-rebuild/sheet.js`（動作のコマ撮り）です。

## 本編側

- 本編が最初に読む顔の絵は [軽い版](../light-copies/README.md)。`build.py` で作り直したら、軽い版も必ず作り直す。
- `src/obs/figure-size.js`：骨格の寸法と身長。肩、ひじ、手首、首の位置はここだけで決める。
- `src/obs/figure-scale.js`：188 cmのカーティス。姿勢は182 cmで計算し、靴と手が触れている場所を動かさずに全身を大きくする。
- `src/obs/crew-head.js` `crew-eyes.js` `crew-hair.js` `crew-skin.js`：頭、目、髪、肌の描画。
- `src/obs/crew-face.js`：まばたきと視線。寝台では目を閉じる。
- 2人は陰影を段階に分けず、船内のほかの物と同じ輪郭線だけを付ける（`milo-toon.js`）。照明の近くで白く飛ばないよう、明るさに上限がある。

## 注意

- 体の点の並びと手の形は以前のまま（`first-body.json.gz`）。物を握る位置がこれに合わせてあるので、指の腹と側面は動かさない。関節のふくらみと爪だけを足している。
- 体の「動かす前の姿勢」では、腕は昔の位置（中心から20.7 cm）にある。実際の肩幅は骨の位置で決まる。
- 首の付け根は、どの動作でも胴体についたままで、頭との間だけが曲がる（`milo-neck.js`）。頭を動かす処理を姿勢の計算の後に足したら、最後に `updateMiloNeck(root)` を呼ぶ。
- 参考モデルは股下が短い体型だったので、股を5.8 cm上げてある（股下は身長の48%）。前に4.5°傾いて立っていたので、まっすぐに直してある。首の後ろから肩の線は、頭部スキャンと5 mm以内で一致する。
- 袖の中の腕と襟の中の首は、布の奥にあるものとして描く。布から肌が出るのを防ぐため。
- 四肢の長さは、身長に対する比率（Drillis & Contini、ANSUR）と比べてテストしている（`tests/obs-figure-height.test.js`）。
