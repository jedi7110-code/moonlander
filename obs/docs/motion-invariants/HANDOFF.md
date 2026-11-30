# OBS 本編の動き：堅牢化作業の引き継ぎ（2026-11-30 中断）

使用量の都合で中断。翌週に再開する。

## 依頼
「何も壊さずにコードベースの半分を削除する／これまでに修正したすべてのバグをプロパティベーステストにする／暗黙の不変条件をすべて見つけ、形式的に証明するか反例を見つける」。
範囲はユーザーと決定済み：OBS 本編の動きだけ、削除対象は「使われていないコード」と「古い版」、作業は別ブランチで。

## ブランチと作業場所（このMacのローカルのみ。GitHub には未push）
- 本体: `obs-motion-hardening`（worktree `/Users/abedaisuke/Documents/site/moon-motion-hardening`）。head は 1c403224 の上にこの引き継ぎメモ。
  - 第1ラウンドの4領域（crew / stairs-ladder / droid-curtis / cat-mouse）と船内ソーク（cabin-soak）はマージ済み。
- 第2ラウンド（マージ後に船内ソークで出た、人どうしの問題の修正）:
  - `omh-r2-cat`（worktree `../omh-r2-cat`）1ce259c3: 猫がマイロに近づきすぎる（餌皿・立ち止まったクルー・階段の合流）の修正。コミット済み、独立レビューは途中で中断。
  - `omh-r2-droid-curtis`（worktree `../omh-r2-droid-curtis`）d9c64eee: ロボとカーティスが譲り合って永久停止（seed 24, t≈318s）、ロボがマイロをすり抜ける（seed 11）の修正。**途中で中断した WIP。未検証。**
- `obs/node_modules` は main checkout へのシンボリックリンク。git add しない。

## 再開手順
1. `omh-r2-droid-curtis` の WIP を確認して仕上げる。確認方法:
   `cd obs && node scripts/motion-soak.mjs --seeds 24 --minutes 30` と `--seeds 11 --minutes 30`、続けて `--seeds 1..32 --minutes 30 --jobs 8`。
2. `omh-r2-cat` を seeds 65..128 で確認（`--seeds 65..128 --minutes 30 --jobs 8`）。
3. 2本を `obs-motion-hardening` にマージ。
4. `cd obs && npm test`（マージ時点の基準: 1,611件、既知の失敗1件 service equipment…、todo 11件）。
5. ソーク: `--seeds 1..64 --minutes 30 --jobs 8` と `--seeds 1..16 --minutes 120 --jobs 8`。解消した不変条件は `obs/tests/obs-cabin-invariants.test.js` の test.todo を通常のテストへ。
6. 本番ビルド確認（`npm run build`）。
7. 各領域の md を束ねる索引をこのディレクトリに作り、最終報告。
8. main へのマージ・push はユーザーに確認してから。終わったら worktree は `git worktree remove` で片づける（rm -rf は使わない）。

## マージ時点のソーク結果（32 seeds × 30分、第2ラウンド前）
- TELEPORT: 解消。
- WAIT/STALL/MUTUAL-HOLD/VISIT-FINISH: seed 24 でロボとカーティスが永久に譲り合い（約318秒から）、マイロもカーティスの後ろで停止。
- CLEARANCE milo-cat 0.158m（seed 11, t=140.35。seed 6, 16, 20 でも）、milo-droid 0.266m（seed 11, t=1014.767）。
- STAIR-SPACING: 猫がマイロの後ろ 0.633m（seed 17, t=190.817）。
- STALL-60 猫: 60.25秒（seed 28, t=473）。

## ここまでの成果（数値はこの時点）
- 削除: obs/src は 3,145,673 → 3,118,369 バイト（約27KB、0.9%減）。選んだ範囲では「半分」は届かない。
  - 消したもの: 旧手続き型の猫（cat-anatomy/face/groom/hop/walk.js と characters.js の createCat/animateCat）、crew の未使用オプション・重複ヘルパーなど。
- バグのプロパティベーステスト: crew 16、stairs-ladder 28（STAIR-06 は未対応）、droid-curtis 42、cat-mouse 分。ほとんどはバグを戻すとテストが落ちることを確認済み。
- 不変条件の分類（各 md の集計）: PROVED 39、EXHAUSTIVE 11、PROPERTY-TESTED 26、COUNTEREXAMPLE-FIXED 35、COUNTEREXAMPLE-ACCEPTED 19。cabin.md は船内全体のソーク結果。

## 最終報告で必ずユーザーに伝えること
- 旧手続き型の猫の削除は、2026-09-13（1cb175be）の「比較・回帰テスト用に残す」という判断を覆す。確認を取る。戻すなら d3bab75d を revert。
- 範囲を広げる場合の削除候補（提案のみ、未実施）: obs/public の未使用素材 約10MB と dist の写し、reference/moon-2d（425KB）、service-panel.js（未使用）。外観シネマティックの r1〜r8 はシーンカタログが使っているので残す。
