# Moonlander 開発メモ

## 開発環境（必読）

`index.html` は ES Modules (`<script type="module" src="js/main.js">`) を使用しているため、`file://` プロトコルでは動かない。**必ずローカル HTTP サーバ経由で開く**。

```bash
cd /path/to/moon
python3 -m http.server 8080
# → http://localhost:8080/ をブラウザで開く
```

Claude Code 上では `preview_start` で `.claude/launch.json` の `moon-dev` を起動。

## ゲーム展開ロードマップ

### Stage 1: 月面着陸 ✅
- 宇宙船を操作してデブリを避けながらゴールに着陸
- 水平＋低速で着地するとクリア

### Stage 2: 宇宙飛行士降下 ✅
- 着陸成功後、宇宙飛行士がハシゴを降りてくる演出
- `player-f / player-l / player-r` アセット

### Stage 3: 地上戦アクション ✅
- 左右移動＋ジャンプ（押し時間で強弱）
- スペースでビーム発射（向きに追従・3段階威力）
- ビーム残量ゲージ、宇宙船の下でチャージ
- 地底人（alien）が地面からランダム出現→主人公を追撃
- 5体撃破ごとにボス出現（大型・HP高・低速）
- 接触で爆発ゲームオーバー

### Stage 4: クルー救出ミッション ✅（基本実装済み）
- 着陸後ハシゴ降下→月面で大破した月面探査車に近づく→仲間が降りてくる
- 仲間は車から「ぴょんと」バウンドして降下、地面着地後に追従開始（着地まで捕獲対象外）
- プレイヤー追従中、エイリアン接触で「Rescue Failed」、宇宙船に戻ると登って脱出
- 仲間モーションはプレイヤーと同じ8フレーム歩行＋振り向き＋ジャンプ固定ポーズ
- ハシゴ登り中・待機列も捕獲判定あり（誰かが捕まると全員停止）

#### 残タスク／検討事項
- 岩陰に隠す要素は未実装（現状は車から直接出現）
- 連れている時のペナルティ（速度/ビーム威力）未実装
- 周回ごとの仲間数増加は実装済み（1週目2人、2週目3人...）

### Stage 5: 母艦帰還ミッション
- 月面脱出後、母艦ステーションへ戻る
- 宇宙飛行シーケンス（Stage 1 の要素を応用？）

### Stage 6: 母艦での謎解きパート
- 到着後はアクションから謎解きアドベンチャーへ転換
- 月で集めた情報／仲間の証言を元にステーション内を調査
- 月の先住種族と失踪事件の真相に迫る

## 世界観メモ

- 月の地下に潜む先住種族と、行方不明になっていた仲間
- 救出した仲間の台詞で月の謎が断片的に明かされる演出を検討
- 最終的にはステーションで全てが繋がる謎解きに収束

### インスピレーション（全部入り）

#### 映画・小説（世界観・演出）
- **『星を継ぐもの』** — 月で見つかる古代の謎、科学的考察
- **『プロジェクト・ヘイルメアリー』** — 孤独な宇宙飛行士、異星知性との交流、パズル解明
- **『エイリアン』** — 地底から湧く脅威、閉所の恐怖
- **『2001年宇宙の旅』** — 静謐で荘厳な空気、謎めいたモノリス的存在
- **『月に囚われた男』(Moon 2009)** — 月面基地の孤独、アイデンティティの謎
- **『ゼロ・グラビティ』** — 無重力サバイバル、帰還への執念
- **『インターステラー』** — 宇宙スケールの謎、時間・次元の歪み
- **『エリジウム』** — 軌道ステーションの格差・閉鎖空間

#### ゲーム（操作感・モーション）
- **Another World** — ロトスコープ風の滑らかで重みのあるアニメ、映画的な演出、静寂と緊張
- **Prince of Persia (初代)** — 慣性のある歩き／走り／ジャンプ、フレームごとに意味がある動き

→ Stage 3 以降の宇宙飛行士モーションは、チカチカしたドット絵ではなく**重量感のある滑らかな動き**を目指す。ジャンプ・着地・走り・しゃがみなどフレーム数を多めに。

## 直近のセッションで実装済み（2026-04-25〜26）

### 演出・UI
- **CRTフィルター**: SVG (posterize 64階調) + スキャンライン + RGB サブピクセル + ブルーム発光（CSS filter, GeometryMask と互換）
- **ガイドUI**: ハシゴ降下後に「Go rescue the crew」、仲間出現時に「Return to the ship」を矢印 `>>>` と共に表示。仲間出現時はカメラ 4.2 ズームイン → ラベル消滅と同期で 2.7 へ復帰
- **画面四隅の角丸**: `border-radius: 18px` を `#game-container` に
- **OGP/favicon**: 設定済み

### モーション
- プレイヤー＆仲間: 5方向 (B, BL, L, FL, F, FR, R, BR) + 歩行3フレーム
- 振り向きアニメ: ハシゴ降下後 B→BL→L→FL→F、登る時は逆。横移動の左右切替時は FL↔FR の短いトランジション
- ジャンプ中は L2（開脚）固定、捕獲時は anims.stop()

### エフェクト
- **ビームチャージ**: 銃口前方の扇形リング状に明滅粒子、長押し進行で銃口寄りに集中
- **エネミー出現**: 砂埃の煙（dustWhite, グレー）+ 小石（chargeParticle, 0.5-1.5px）の2系統。地面ラインで消滅
- **着陸時**: 燃料ゲージ ポップイン（Back.easeOut）、開始時は宇宙船を画面外から Back.easeOut で「ビヨーン」着地

### フォント
- Google Fonts **Barlow Condensed** (weight 400/600) を全テキストに適用
- italic と weight 700 は使わない
- SVG＋addBase64ではなく **Canvas2D 描画 → toDataURL → addBase64** でテクスチャ化（@font-face 反映のため）
- `document.fonts.load` を Promise.all で全 weights 待機してからテクスチャ生成

### バグ修正
- ハシゴ登り中に捕獲されるとプレイヤーが地中から復活して登りtweenが進むバグ → `astronautGameOver` チェックと `tweens.killTweensOf` で全人間モーション停止
- Phaser 3.55 の `maxParallelDownloads=32` で全アセットがロードされない問題 → config に `loader: { maxParallelDownloads: 100 }` 追加
- SVG `text` 要素の `>` `<` がパースエラーで緑四角になる → `&amp; &lt; &gt;` エスケープ
- SVG data URI がブラウザサンドボックスで @font-face を参照できない → Canvas2D 方式に変更

## 既知の不具合 / 技術メモ

### 8bit PostFX パイプラインと GeometryMask の干渉 → CSS filter で解決済み
- 旧: `setPostPipeline('PixelArt')` だと `createGeometryMask()` の clipping が効かない
- 現状: **CSS filter (SVG posterize + scanline overlay + bloom)** で 8bit/CRT 風効果を実現
- WebGL マスク処理は通常通り動作（地中引きずり込み演出も正常）
- `PixelArt` パイプラインは登録だけ残してあるが未使用

## ファイル分割の検討メモ

### 現状（2026-04-24 時点）
- `index.html` 単一ファイル、約 2415 行
- うちJSが 2200+ 行
- ビルドツールなし、静的ホスティング (paxcreation.com/moon)
- 個人開発、機能追加継続中

### 分割するか？の判断材料

**メリット:**
- ファイル探索が速くなる（キャプチャ系、影系、UI系をすぐ見つけられる）
- 機能追加時の影響範囲が明確
- gitのdiffが見やすくなる
- 同じファイルを複数Macで編集する時のコンフリクト減

**デメリット:**
- 初回の分割作業が手間（バグ混入リスク）
- ロード順を守る必要（モジュール使えば解決）

### 3つの選択肢

**A. 現状維持**
- 2415行はまだ「Cmd+F で乗り切れる」サイズ
- 3000-4000行になったら再検討

**B. プレーンな複数 `<script>` タグ**
```html
<script src="js/audio.js"></script>
<script src="js/shadows.js"></script>
<script src="js/main.js"></script>
```
- ビルド不要、最小変更
- ロード順に注意が必要

**C. ES Modules（推奨）**
```html
<script type="module" src="js/main.js"></script>
```
```js
// js/audio.js
export function fadeStopSound(...) { ... }
// js/main.js
import { fadeStopSound } from './audio.js';
```
- モダンブラウザはネイティブ対応、ビルド不要
- 依存関係が明示的、ロード順自動解決
- Vercel/静的ホスティングでも問題なし

### 推奨分割（C案の場合）
```
js/
├── main.js          (シーン設定・update ループ)
├── audio.js         (fadeStopSound, startSoundCancelFade)
├── shadows.js       (createGroundShadow, spawnDissolveStain)
├── player.js        (astronaut の移動・ジャンプ・捕獲)
├── enemies.js       (敵スポーン・移動)
├── crews.js         (仲間の追従・登り)
├── ladder.js        (ハシゴ伸長・降下/登り演出)
├── ui.js            (燃料/ビームゲージ)
└── animations.js    (anims.create 系)
```

### 推奨方針
- **今のうちに C案で分割**しておくのがオススメ
- 理由: 機能追加を続けるならコスト回収が早い、ES Modules の学習コストほぼゼロ、一度分割すれば「あの機能どこ？」のストレスが消える
- やるなら段階的に：最初に `audio.js` と `shadows.js`（純粋関数だけ）を切り出してテストし、問題なければ進める

## コード診断と修正（2026-06-10）

全 js / index.html / assets を診断し、以下を修正済み:

- **.vercelignore**: `.claude/`・`NOTES.md`・`stargate.html` を追加（本番URLで CLAUDE.md のネタバレが読めていた。次回 push で反映）
- **?v 不一致**: cockpit.js が create.js 側 v=98 / update.js 側 v=101 で二重ロードされていた → 統一。**ルール: 同一モジュールの ?v は全 import 箇所で必ず同じ値にする**
- **restart 残留フラグ**: ハシゴ登降・帰還・転倒(tippingOver)系のフラグが create.js の初期化リストに無く、捕獲リスタート後にソフトロックし得た → 一式追加
- **gameover.js**: `explosionPlaying` をモジュール変数→scene プロパティ化（固着でgameOver無効化するバグ）、setTimeout→`scene.time.delayedCall`（二重restart防止）
- **爆発アニメ**: `end: 64`→`63`（explosion.png は 8x8=64 フレーム）。無効だった onUpdate/onComplete 設定を削除
- **捕獲後レーザー2倍速**: gameOver専用の前進ブロックと通常ブロックが二重に走っていた → 通常ブロック側でゲートに統一
- **documentリスナー蓄積**: audio unlock ×4 とコナミ keydown がリスタート毎に複製登録 → ページにつき1回に（コナミの `window.__testMode` 引き継ぎ動作は不変・意図仕様）
- **背景の二重描画**・**zoomchange 内の未定義変数 `title`**（発火すれば即クラッシュの地雷）を削除

### 診断で見つかった将来課題（未着手）

1. **初回ロード約45MB**: alien-b 連番PNG 18枚≒12MB、無圧縮WAV計12MB など。着陸フェーズ必須分のみ preload → 残りは着陸成功後に遅延ロード。WebP/スプライトシート化、WAV→OGG で 1/10 級の削減余地
2. **フレームレート依存**: 燃料消費・傾き・カメラ lerp がフレーム固定値。iOS Safari は rAF 60Hz 上限なので実機では問題ないが、高リフレッシュモニタ＋Chrome では燃料が倍速で減る。
   - **方針（2026-06-10 決定）: 現状維持**。「60Hz固定」案も検討したが、Phaser 3.55 で固定するには `forceSetTimeOut`（setTimeout ループ化）しかなく、vsync 非同期になり現行60Hz端末にジャダーが出るため却下
   - 実害報告が出たら update の delta 補正で対応。Phaser 3.60+ へ上げる機会があれば `fps: { limit: 60 }` 一行で済む（ただし 3.60 はパーティクル API 全面変更につき移行コスト大）
3. **update.js 2,579行の分割**: 着陸判定/ステージ2セットアップ/エンディングの関数抽出。捕獲シーケンス約120行×2の重複統合、ハシゴ定数の一元化
4. **コックピットHUD**: 毎フレーム offsetWidth 読み（強制リフロー）+ 無条件DOM書き込み → 寸法キャッシュ＋差分書き込みへ
5. **CRT軽量化の逃げ道未配線**: style.css の `body.no-crt` がどこからも付与されていない。低性能端末向けトグルを配線する
6. **preload の未使用ロード**: `landPointG`(1.3MB)・`cockpitTitle`(426KB)・`spacemy` は参照ゼロ。削除可
7. **未使用アセット約520KB**: ogp.jpg / background01.jpg / flag.png / flag-flash.png / spaceshipshadow.png（spaceman.png は Stage 2 構想用につき保留）

## 別の Mac で OBS の続きをするとき（2026-12-25）

### 始め方
1. `git pull github main`（Bitbucket には上げていないので、`origin` からは取れない）
2. `cd obs && npm ci && npm run dev`（Node.js 24以降）
3. 形を作り直すときだけ Blender 4.4 を入れる。遊ぶ・コードを直すだけなら要らない。

### git に入っていないもの（要るときは手でコピーする）
| 場所 | 大きさ | 無いとできないこと |
|---|---|---|
| `obs/studies/lucy/local/` | 約100 MB | 猫の形の作り直し（`pack.mjs` も）、猫の確認ページ（`lucy-ginger-study.html`・`lucy-ginger-cabin.html`）を開くこと |
| `obs/studies/mouse/local/` | 約9 MB | ネズミの形の作り直し |

本編はどちらも無くても動く。

### いまの状態
- 公開版（`obs/dist`）は `6f6282c` の内容。その後に本編へ入れた新しいルーシー（試作3）は、まだ公開版に入っていない。
- 船内で以前の作りのまま残っている所：エアロックの引き戸。2026-12-26に、宇宙服の部屋（`obs/studies/ready-room/README.md`）、手持ちケース・医療アーム・ソファー・隔離カプセルと台車（`obs/studies/fittings/README.md`）、奥の3部屋と掛かっている服（`obs/studies/rear-rooms/README.md`）を作り直した。作り方と決まりは `obs/studies/rooms/README.md` と `obs/studies/cabin-shell/README.md`。
- 猫は 2026-12-25 に試作3へ入れ替えた（`?cat=fur` で前の体）。残りは `obs/studies/lucy-ginger/README.md` の「まだのこと」。
- 全テストのうち2件は以前から失敗する：`obs-ship-exterior`（船の外観の部品数の上限）と `obs-pbt-droid-curtis`（CURTIS-08）。

### 決まりごと
- プッシュは `git push github main` だけ。
- 公開版は、作業フォルダではなく `git archive HEAD` で書き出した場所でビルドし、`obs/dist` へ写してコミットする。作りかけの変更が混ざらないようにするため。ソースをプッシュしただけでは公開版は変わらない。
- 全テスト・Blender・3Dの撮影は同時に走らせない（Mac が動かなくなったことがある）。
