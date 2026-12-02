# OBS 本編の動き：不変条件とプロパティテストの索引

OBS 本編（`obs.html` → `boot.js` → `main.js`）の動きについて、次の3つの作業をまとめた場所。

- 使われていないコードと古い版の削除
- これまでに直したバグのプロパティベーステスト化
- 暗黙の不変条件の洗い出しと、証明または反例

対象は、マイロ（クルー）、カーティス、ロボット、ルーシー（猫）とネズミ、階段とハシゴ。

## 資料

| 資料 | 範囲 |
| --- | --- |
| [crew.md](crew.md) | マイロ: `CrewMotion`、歩行（`milo-gait.js`）、ブレイン、各訪問 |
| [stairs-ladder.md](stairs-ladder.md) | 階段（経路・通行・歩み）とハシゴ |
| [droid-curtis.md](droid-curtis.md) | ロボットとカーティス |
| [cat-mouse.md](cat-mouse.md) | ルーシー、壁の通路、ネズミの追いかけ |
| [cabin.md](cabin.md) | 4者を本番構成でいっしょに動かしたときの、互いに対する不変条件（船内ソーク） |

## 不変条件の状態の分け方

| 状態 | 意味 |
| --- | --- |
| PROVED | 全入力について、資料に書いた論証で成り立つ |
| EXHAUSTIVE | 有限の定義域を全部調べて成り立つ |
| PROPERTY-TESTED | ランダム生成の入力で確かめただけ（証拠であって証明ではない） |
| COUNTEREXAMPLE-FIXED | 反例が見つかり、コードを直した |
| COUNTEREXAMPLE-ACCEPTED | 反例が見つかったが、意図どおりの振る舞いとして受け入れ、テストで固定した |

各領域の表の行数（一つの不変条件に複数の状態が付く行は、最初の状態で数えた）:

| 領域 | 件数 | PROVED | EXHAUSTIVE | PROPERTY-TESTED | FIXED | ACCEPTED |
| --- | --- | --- | --- | --- | --- | --- |
| crew | 23 | 5 | 1 | 4 | 10 | 3 |
| cat-mouse | 29 | 14 | 2 | 2 | 9 | 2 |
| droid-curtis | 25 | 8 | 0 | 5 | 10 | 2 |
| stairs-ladder | 29 | 9 | 2 | 5 | 4 | 9 |
| 計 | 106 | 36 | 5 | 16 | 33 | 16 |

これとは別に、船内全体の不変条件が10個ある（cabin.md）。例外、NaN、60秒待ち、60秒停止、相互待ち、体の間隔、瞬間移動、ハシゴの排他、階段の間隔、用事の完了。2026-12-02 の時点で（「ハシゴが使用中なら階段へ」の変更とその修正のあとも）、10個すべてが次の条件で成り立つ。

- 64シード × 30分
- 修正に使っていない別の64シード × 30分
- 17シード × 120分

## テスト

- プロパティテストの道具: `tests/support/property.js`（依存なし、Hypothesis 方式の縮小つき）。
  失敗すると、シードと縮小後の入力を表示する。`PBT_SEED=<seed> PBT_RUNS=1` で再現できる。
- バグのプロパティ: `tests/obs-pbt-*.test.js`。ほとんどは、バグを戻すと落ちることを確かめてある（各資料の表を参照）。
- 不変条件: `tests/obs-invariants-*.test.js`。
- 船内全体: `tests/obs-cabin-invariants.test.js`（短いソークと、見つかった反例の再現）。
  長いソークは `node scripts/motion-soak.mjs --seeds 1..64 --minutes 30 --jobs 8` で回す。

## 残っている `todo`

`tests/obs-pbt-stairs-ladder-crew.test.js` の WALK-04 と WALK-05（`milo-gait.js` の歩き出しや目標変更で、根の速さが1ティックで最大 0.32〜0.42 m/s 変わる）。見た目への影響は小さく、直すと歩行の作りに手が入るので、今回は反例として残した。詳細は stairs-ladder.md。
