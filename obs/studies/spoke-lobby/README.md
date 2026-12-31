# 連絡梯子の間（観察モードの部屋）

2026-12-27に新設。操作盤の「観察モード」から、マイロたちを一人ずつ見るときの背景。以前は真っ暗な中に立っていた。

## どこにある部屋か

- 回転する居住区は3つあり、クルーが暮らしているのはそのうちの1つ。ここは**別の区画（HAB / 03）の最上階（LEVEL 1）**。生活エリアとは別の部屋（2026-12-27、ユーザー指示）。
- 奥の梯子は船体の中心軸へ続き、その先に操縦席がある。中心軸は回っていないので**無重力**。今はまだ登れない。将来、梯子から船体の主要部へ移れるようにするための伏線として置いた。
- 梯子の壁の数字は、その高さでの重さ。上ほど軽い。値は `src/obs/habitat-rotation.js` の半径と `layout.js` の床の高さから計算しているので、手で書き換えない。
- 左のモニターには、無人の操縦席が実際に描かれて映る。席が2つ、マグと本が漂っている。

## 見せ方

- カメラが回ると**部屋のほうが付いて回る**。足元の回転台とキャラは回らない。どの向きから見ても、奥に梯子とモニターが来る。手前の壁が邪魔になることもない。
- ルーシーとネズミは小さいので、高さ86 cmの台に載せる。足の高さは常に y=0 で、部屋のほうを下げている。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/lobby.py` | 形。部屋 `lobby`、回転台 `lobbyDial`、台 `lobbyTable` と `tableDial`、操縦席 `bridge` ほか |
| `build/build.py` | `public/assets/obs/lobby/lobby.bin`（約1 MB）へ書き出す。`--check` で浮いた部品と裏返しを検査 |
| `src/obs/spoke-lobby.js` | 材質、照明、文字、モニターの映像 |
| `src/character-viewer.js` | 観察モードのキャラの画面 |
| `src/obs/observation-nav.js` | 宇宙船とキャラを行き来するボタン。両方の画面で同じものを使う |
| `src/obs/curtis-form.js` | カーティスの「変身」と「元に戻す」。映像は本編と同じ `creature-change.js` |
| `src/obs/change-seen.js` | 本編で変身を見た記録。「変身」のボタンは、記録があるときだけ出る |

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。陰の計算は、空いているパソコンで2分半ほど。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/spoke-lobby/build/build.py -- $W --check
$B -b --factory-startup --python studies/spoke-lobby/build/build.py -- $W --shade
node --test tests/obs-spoke-lobby.test.js tests/obs-curtis-form.test.js tests/obs-character-viewer.test.js
```

気をつけること：

- 照明は本物の光源ではなく、この部屋の材質の中だけで計算している。照明器具を動かすときは、`lobby.py` の位置と `spoke-lobby.js` の `CEILING`・`RIBS` をそろえる。看板と戸口の高さも両方にある。
- 形を変えたら必ず `--shade` を付ける。付けないと、点の数が変わった部品の陰が消える。
- Claude Code のサンドボックスの中では Blender が起動時に落ちる。サンドボックスの外で動かす。
