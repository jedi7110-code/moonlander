# 左右の階段室

2026-12-24に作り直し。以前は角材・棒・円柱だけの骨組みで、右は左の鏡写しだった。
目標の雰囲気は、ユーザーが示した最初期の生成イメージ [reference-first-concept.webp](../cabin/reference-first-concept.webp)（使い込んだクリーム色の厚板、リベット、暗めで温かい光、生活の跡）。

新旧の比較（左が以前）: [左の全体](review/before-after-left.jpg)、[右の全体](review/before-after-right.jpg)、[左の入口](review/before-after-leftEntry.jpg)、[左の2階](review/before-after-leftMiddle.jpg)

## 変えていないもの

段の高さ・幅・踏面、手すりの高さと位置、踊り場、各階の床、入口の広さ、手前のヘキサ型の壁、ガード付きの直管ライト。寸法の元は `src/obs/stair-route.js`。`tests/obs-stair-tower-body.test.js` が、焼き込んだ形そのもので確かめる。

## 形の考え方

- 壁は大きく静かな板。奥の角は丸い（気密壁）。細部は配管の溝に集める。
- 腰の高さの塗り分けと壁の手すりは、床・階段・踊り場を歩く高さに沿って続く。
- 床の前縁はリベット留めのクリーム色の箱桁、柱との継ぎ目は大きな鋳物。参考画像から取った。
- 船内で宙に切れていた配管とケーブルは、溝か箱につないだ。
- 左は厨房と温室の隣で「暮らしの階段」（ルーシーの箱、ギター、苗、掲示板）。右は貨物と運動場所の隣で「作業の階段」（ケース、ボンベ、台車、マット）。

## 手すりの塗装の剥げ

前と今（左が以前）: [左の2階](review/handrail-left.jpg)、[右の2階](review/handrail-right.jpg)

- 塗装が剥げるのは、手が滑る所だけ。階段の斜めの部分、最上部の柵の横棒、壁の手すり。手のひらが乗る上側ほど地金が出て、下側は塗装が残る（2026-12-30 の指示。それまでは一本まるごと同じ量だけ剥げていた）。
- 縦に立つ部分、支柱、間の細い棒、根元の輪、足元の板は握らないので、物が当たった小さな傷だけにする。境目は曲がりの途中でなだらかに消える。
- 決まりは `shop.py` の `bar`。`held` に「どこを握るか」を渡すと、それ以外は当て傷（`KNOCKS`）になる。横や斜めの手すりは `lying` を使う。平らな部品の当て傷は `KNOCK`。
- 模様は縦横同じ縮尺で貼る。`tube` のままだと長さ方向に引き伸ばされ、欠けではなく筋になる。縦の棒だけは模様を90度回し、汚れが上から下へ垂れるようにしてある（回さないと横縞になる）。そのため縦の部分の中ほどに輪が1つ要る（`bar` が足す）。
- 待機室のハッチ脇のつかまり棒（`studies/ready-room/build/ready.py` の `GRASP`）も `bar` を使う。`bar` を変えたら `tower.bin` と `ready.bin` の両方を作り直す。

## 仕組み

| ファイル | 役割 |
|---|---|
| `build/shop.py` | 船の道具（`../ship-exterior/build/kit.py`）に足した室内用の色と形 |
| `build/tower.py` | 壁・階段・踊り場・配管の溝・天井 |
| `build/dress.py` | 置いてある物、掛けてある物 |
| `build/towels.py` | 船内のタオル7枚を布の計算で掛けて `towels.npz` に残す。`dress.py` の `hung()` が縫い付ける |
| `build/blanket.py` | ルーシーの箱の毛布を、布の計算で箱に押し込んで `blanket.npz` に残す。`dress.py` の `carton()` が使う |
| `build/build.py` | 形を `public/assets/obs/stairs/tower.bin` へ書き出す |
| `build/check.py` | 浮いた部品と裏返しの形の検査。0件になるまで直す |
| `look.js` | 決まった角度の撮影、描画時間の測定、新旧の並べ比べ |
| `src/obs/stair-tower-body.js` | 階段室の形を本編に置く |
| `src/obs/cabin-plate.js` | 船内の焼き込んだ形すべての読み込みと材質。模様の画像2枚は船の外観と共用 |
| `src/obs/stair-tower-signs.js` | 番号・案内板・札・掲示板の文字 |

右は左の下2階分の鏡写し（小道具と最上部だけ別）。文字は右でも正しく読める向きに描く。
`tower.bin` が読めないときは、`stair-tower.js` の以前の形に戻る。

## 作り直し方

`obs/` で実行する。Blender 4.4 が必要。約40秒。

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender; W=作業用フォルダー
$B -b --factory-startup --python studies/stair-tower/build/build.py -- $W --shade
$B -b --factory-startup --python studies/stair-tower/build/check.py
node --test tests/obs-stair-tower-body.test.js tests/obs-stair-tower-fit.test.js tests/obs-right-stair-tower.test.js
```

気をつけること：

- 取っ手・フック・輪を動かしたら、`towels.py` の寸法も直して掛け直す（`$B -b --factory-startup --python studies/stair-tower/build/towels.py -- 名前`。名前なしで全部、約1分）。計算に入れていない物が近くにないかは `node --test tests/obs-towels.test.js` で確かめる。立てかけたほうきと給水機の棚受けが、これで見つかった。
- ルーシーの箱の寸法や入口を変えたら、`blanket.py` の寸法も直して押し込み直す（引数なし、約10秒）。毛布は箱の内側に収まり、入口から角が1つ垂れるだけ。以前は幅いっぱいの布が前板を突き抜けて宙に浮き、底板も縦に立っていた（2026-12-31 の指摘、[新旧の比較](review/before-after-carton.jpg)）。
- `box()` は `base=True` を付けないと奥行きが手前へ伸びる。寝かせる板は回さずに `base=True` で置く。
- 掲示板の紙の位置は `dress.py` の `NOTICES` と `stair-tower-signs.js` の `NOTES` の両方にある。
- 標準の材質（MeshStandardMaterial）のままだと、壁が画面を占めたとき描画時間が倍になる。`cabin-plate.js` の軽い照明計算を外さない。
- 灯りの色を壁にそのまま掛けない。船内の漫画風の塗りは光の強さだけを使うので、階段だけ黄色く染まって見える（ユーザー指摘「明かりが着色っぽすぎる」）。色味は2割だけ残し、直管の管は白に近くしてある。
- 開発用ページは、ほかの作業がファイルを保存すると再読み込みされる。撮影と測定は `look.js` の `stage()` を使う。
