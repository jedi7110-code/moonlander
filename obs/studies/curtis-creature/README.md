# カーティス変異体の造形

本編の怪物の形と画像を作るフォルダーです。2026-12-22に試作を仕上げ、本編へつなぎました。

確認画面：`moon-obs-dev`（ポート5173）を起動して開きます。

- 怪物だけを見る：<http://localhost:5173/obs/creature-study.html>
- 船内で変身から戦闘まで：<http://localhost:5173/obs/obs.html?preview=curtis-infection>
- 勝ったあとの切断と搬出：`?preview=curtis-disposal`
- 負けたあとの捕食と徘徊：`?preview=curtis-roam`

船内の画像：[変身から戦闘まで](review/transformation-in-cabin.jpg)、[近くで見た姿](review/close-up-in-cabin.jpg)、[切断](review/disposal-in-cabin.jpg)、[捕食](review/feeding-in-cabin.jpg)

[作り直す前の怪物との比較](review/current-vs-prototype.png)と[マイロと並べた画像](review/prototype-with-milo.png)は、試作の時点のものです。

## 形の考え方

- 月で傷を負った右腕から変異が進みます。右腕は太く長く、背中から右肩と腕の外側へ角質の板が生えています。左腕は細長く伸びただけで、カーティスの肌が残っています。
- 顔は、本編のカーティスと同じ顔スキャンを歪めたものです。右目は琥珀色に変わり、左目は人の目のままです。
- 宇宙飛行士柄のアロハシャツが左肩に、ジーンズが腰に、髪が左の側頭部に残ります。
- 骨、筋肉、皮膚の順に形を積み、板の縁では皮膚が裂けて盛り上がります。

## ファイル

| ファイル | 役割 |
|---|---|
| `sculpt.py` | 関節の位置と、骨・筋肉の形 |
| `head.py` | 顔スキャンの変形、眼窩、まぶた、口、歯 |
| `detail.py` | 角質の板、しわ、裂け目、血管、色、服、髪 |
| `build.py` | Blenderでの組み立てと静止画 |
| `bake.py` | 軽い形への変換、画像への焼き付け、骨と重み、GLB書き出し |
| `pack.py` | 本編用の圧縮。`public/assets/obs/creature/` へ書き出す |
| `src/obs/creature-model.js` | 読み込み、皮膚と目の質感、関節の操作 |
| `src/obs/creature-motion.js` | 歩行、階段、攻撃、被弾、噴射よけ、転倒、捕食の動き |
| `src/obs/creature-change.js` | カーティスから怪物への変身 |

## 作り直し方

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python build.py -- 出力先フォルダー --bake
```

出力先フォルダーには圧縮前のデータが入り、続けて本編用のファイルが上書きされます。圧縮には `cwebp` が必要です。
`--quick` を付けると粗い形になります。`--views q,back,face` で静止画も出ます。

`sculpt.py` の関節の位置を変えたときは、`tests/obs-creature-motion.test.js`、`tests/obs-creature-change.test.js`、`tests/obs-creature-endings.test.js`、`tests/obs-incident-fall.test.js` を必ず流してください。手足の接地と、攻撃が届く位置を、実際の皮膚の表面で測っています。

## 本編での大きさと重さ

- 11万ポリゴン、描画の単位は15、骨は63本。
- 読み込むデータは、パソコンで約10.4 MB、スマートフォンとタブレットで約6.7 MB。タッチ操作の端末には2048四方の画像を使います。

## 変身の作り方

カーティスの関節から怪物の関節へ、1つの骨格が移っていきます。皮膚が裂ける境目が、傷のある右腕から胴、脚、左腕、頭の順に進み、境目の手前は人の皮膚と服、後ろは怪物の皮膚になります。
頭が最後です。両方の顔が同じスキャンから作られているので、目鼻の位置が動かずに皮膚だけが変わります。

境目が来る時刻は `creature-change.js` の `FRONT` で決めています。

## 切断面

転倒した体は中が空洞なので、切ったときに奥の内側が見えてしまいます。`incident-cut.js` では、内側の面に、切断面の位置で見えるはずの筋と脂を描いています。
切る位置は、襟の下と腰です。体の置き方を変えたときは `CUTS` と、`incident-disposal.js` の刃の高さを合わせ直してください。

## 倒れる姿勢

左腕は前へ伸ばし、右腕は手を顔の横に残してひじを脇へたたみます。床は手前の端（`CABIN_AISLE.deckFront`、z=2.55 m）で切れているので、腕を横へ広げると手が外へ出ます。体の幅は中心から左右に約0.94 mです。
通路が狭い場所では、`incident-path.js` の `fallShift()` の分だけ体を奥へ寄せて倒します。姿勢の幅を変えたら、この値も合わせてください。`tests/obs-creature-endings.test.js` が、3つの階のどの幅でも端を越えないことを見張ります。

## 動きの元にした値

- 歩行はゴリラのナックル歩行の計測に合わせています。同じ側の手は、後ろ足より0.525周期遅れて着き、周期の60%の間、床についています（[力学](https://www.nature.com/articles/s41598-025-21780-2)、[運動](https://www.ebi.ac.uk/europepmc/webservices/rest/PMC13781622/fullTextXML)）。
- 打撃は、時間の約7割を振りかぶりに使い、振り下ろしは約0.23秒です。
- まばたきは1分に29回です。まぶたの閉じ方の細かい形は推定です。
- 類人猿の疾走、類人猿の階段の上り下り、倒れるときの関節ごとの時間は、使える計測が見つかりませんでした。映像と物理から作った調整値です。

## 素材

- 顔：Lee Perry-Smith / Infinite-Realities の頭部スキャン（CC BY 3.0）を変形。
- シャツの柄：本編の `curtis-space-print-no-rockets.png`。
- ほかの形と色は、このフォルダーのスクリプトで作っています。
