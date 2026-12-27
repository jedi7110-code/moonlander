# ネズミの作り直し（2026-12-23・本編に接続）

確認ページ: 開発サーバーの `/obs/mouse-study.html`。今のネズミと試作を同じ動きで並べる。

- 元の形: Poly Haven「Street Rat」（CC0）。`local/source/street-rat/` に置く（git には入れない）。
- `shape.py` ドブネズミをハツカネズミの比率に直す。根拠は `measure.md`。
- `rig.py` Blender で骨の影響範囲を求める。`build.py` 面を減らし、色を塗り、`mouse.glb` を書く。
- `pack.sh` `public/assets/obs/mouse/` に置く形へ圧縮する。
- 実行時: `src/obs/mouse-body.js`（体）、`src/obs/mouse-gait.js` の `mouseSteps` と `mouseGather`（足運び）。
- テスト: `tests/obs-mouse-body.test.js`

## 重さの決まり

今のネズミより重くしない。メッシュ1つ・材質1つ・6,000三角形以下・合計330 KB以下で、テストが見張っている。毛の層は重ねない。

## 本編とのつながり

- `view.js` の `prepareMouse` が、最初の画面が出たあとに読み込む。読み終わるまで `CabinMouseChase.enabled` が false で、ネズミは現れない（ルーシーが見えない相手を追わないように）。読み込みに失敗したら、その回はネズミなしで続ける。
- `MouseChase` が走り始めの距離を `mouse.runFrom` に入れる（見つかった瞬間の `mouse.distance`、追い越しでは 0）。`mouseSteps` はこれで歩きから跳び走りへ移る。
- 走る速さ `MOUSE_RUN_SPEED` は 1.93 m/s（1秒に10歩）。以前は 2.83 m/s で14.6歩だった。揺らぎも走り出しも10歩を超えない。途中で一瞬ゆるむが、宙で止まって見えるので完全には止めない。
- 後から加わるものを船内の灯りに入れるには `CabinStartupLighting.addRoots` と `CabinEmergencyLighting.addRoots` を使う。
- 船内の灯りは強く暖色なので、毛色を `CABIN_TONE` で暗くして、確認ページと同じ灰茶に見せている。

以前のネズミ（`src/obs/mouse.js`）は、確認ページの比較用とルーシーの追いかけの試作ページにだけ残っている。

## 膝とひじ

曲げる向きは空間の固定方向ではなく、体を横切る蝶番で決める。固定方向だと、脚を後ろへ蹴り上げたときに膝が一瞬で裏返る。60コマで見ると速い足と区別できないので、テストは1,920分の1秒刻みで調べる。

## 後ろ脚で立つ姿（2026-12-27）

ユーザーの「立ちすがたの重心が前すぎ」を受けて直した。体の重心は、前はつま先より約6 mm前にあり、今は足裏の中ほどの上にある。値は `src/obs/mouse-body.js` の `SIT`（背骨の傾き `tip`、腰の高さ `low`、後ろへ引く量 `back`）。`tests/obs-mouse-body.test.js` が重心と足裏の位置を見張る。`review/standing.jpg`。
