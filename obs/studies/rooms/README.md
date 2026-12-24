# 部屋の備品

## ラウンジ横の壁コンソール

2026-12-24。ユーザーの指摘「ラウンジ横の壁のロゴダサいのでいらないですね、モニター系の壁コンセールのほうがいい」で、TARAIRON のロゴ板を外して置いた。

- 大きい画面は船内時刻、気温、気圧、静粛時間、食料・水・猫餌の残り、伝言。小さい画面は地球との通信と船外カメラ。
- 時刻・気温・気圧・残量・荷物の状態は本編の値で、1秒ごとに描き直す。伝言、手紙の数、通信の遅れは飾り。
- 上の2本の管は天井近くの配管の裏へ上がり、受話器のコードは本体の下へ戻る。

| ファイル | 役割 |
|---|---|
| `build/rooms.py` | 形。中心 `CONSOLE` と画面の位置 `SCREENS` |
| `build/build.py` | `public/assets/obs/rooms/rooms.bin` へ書き出す。`--check` で浮いた部品と裏返しを検査 |
| `src/obs/room-plates.js` | 本編に置く。位置 `LOUNGE_CONSOLE` は `rooms.py` と同じ値にする |
| `src/obs/console-screens.js` | 画面の絵。操縦席の3枚と共用 |

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/rooms/build/build.py -- $W --shade
$B -b --factory-startup --python studies/rooms/build/build.py -- $W --check
node --test tests/obs-room-plates.test.js tests/obs-console-screens.test.js tests/obs-signs.test.js
```

塗装の剥げは控えめにする。最初の版は剥げと汚れが多く、画面より壁の模様が目立った。
