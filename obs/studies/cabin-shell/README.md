# 部屋の壁と床

2026-12-24に作り直し。以前の壁は同じ大きさの板を1.52 m間隔で並べただけ、床は同じ升目の板の繰り返しだった。
目標は [reference-first-concept.webp](../cabin/reference-first-concept.webp)。

新旧の比較（左が以前）: [全体](review/before-after-wide.jpg)、[居住区の左](review/before-after-left.jpg)、[本人視点の寝台前](review/before-after-bunk.jpg)、[操縦席](review/before-after-ops.jpg)

比較の「以前」は、焼き込んだ形を読まずに組んだ船内。階段室や天井も以前の姿になっている。

## 変えていないもの

壁の面の位置（z = -1.606）、床の高さ、通路の幅、ハシゴの穴、各部屋の開口、手前のヘキサ型の壁。壁に掛かった物と床に置いた物は動かしていない。

## 形の考え方

- 板は大きく、継ぎ目は家具や扉に合わせる。等間隔に並べない。
- 階ごとに塗りを変える。1階（操縦・医務）は画面が目立つ暗い灰緑、2階（居住）はクリーム、3階（生命維持・貨物）は階段室から続く緑の腰板。
- 壁に掛かった物の電源は、天井近くの配線ダクトから降りてくる。途中で切れた線を作らない。
- 奥まっていた3か所は、設備の納まるくぼみにした（浴室の間の配電盤とケース、寝台の脇、補給ハッチ横の冷却管）。
- 縦の柱は穴のあいた深い骨。上の穴を配管が通る。寝台側の1本はトイレの扉枠を避けて壁から離し、温室の中に立つ1本は省いた。
- 床の格子は理由のある所だけ。厨房と温室の前、浴室の前、コーヒー台の前は排水、機関と宇宙服の前は換気と塵。
- 人の歩く筋は塗装が薄く、壁ぎわと足元は汚れが濃い。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/shell.py` | 形。割り付けは `rooms1`〜`rooms3` と `FLOORS` |
| `build/blockers.mjs` | 本編の家具の形を書き出す。家具が壁と床に落とす陰を焼き込むため |
| `build/build.py` | `public/assets/obs/shell/shell.bin` へ書き出す。`--check` で浮いた部品と裏返しを検査 |
| `src/obs/cabin-shell.js` | 本編に置く。床は階の文字と足元灯を受ける専用の材質 |
| `src/obs/cabin-plate.js` | 読み込みと材質 |

`shell.bin` が読めないときは、`ship.js` と `metal-deck.js` の以前の形に戻る。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。約1分。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
node studies/cabin-shell/build/blockers.mjs $W
$B -b --factory-startup --python studies/cabin-shell/build/build.py -- $W --shade
$B -b --factory-startup --python studies/cabin-shell/build/build.py -- $W --check
node --test tests/obs-cabin-shell.test.js
```

気をつけること：

- **家具を動かしたら焼き直す。** 陰は形に焼き込まれているので、家具だけ動かすと元の場所に陰が残る。
- `blockers.mjs` は見えない物を除く。クリック判定の透明な箱を数えたとき、通路の真ん中に四角い暗がりができた。
- ポスターと写真は、以前は壁の塗装に刷り込んでいた。今は壁の3 mm手前の紙（`wall-prints.js`）。
- 灯りが点いたあとの床と壁では、非常灯の橙色の照り返しをほぼ無色にしている（`startup-lighting.js` の `BAKED_SPILL`）。暗い起動時は橙色のまま。
- 検査で交点（Raycaster の結果）をそのまま `assert.equal` に渡さない。落ちたときに船全体を文字にしようとして止まる。
