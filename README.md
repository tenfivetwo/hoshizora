# 星空ビュー（Hoshizora View）

スマホを空に向けると、その方向の星空を、現在地・時刻・スマホの向きから計算して表示する Web アプリです。
昼でも、地面の下（地球の反対側）の星も見られます。ブラウザだけで動き、インストールは要りません。

**開く：** https://tenfivetwo.github.io/hoshizora/

ホーム画面に追加すると、アプリのように使えます。一度開いておけば、電波のない場所でも開けます。

## できること

- スマホの向きに合わせた星空（約8,900個の星、拡大すると9等星まで約8万個）、星座、惑星、月、太陽
- 天体をタップすると説明（写真・図つき）。写真は押すと画面いっぱいで見られ、2本指で広げられる。星の和名と言い伝えも
- 拡大すると、星雲・星団・銀河が写真の形で見える（メシエ天体・コールドウェル天体など230個）
- カメラの映像に星を重ねる。方角と画角はカメラを見ながら合わせられる
- 方角は、明るい星・惑星・月をカメラで画面のまん中に重ねて合わせられる（天体の説明の「この天体で方角を合わせる」。コンパスに頼らない）。手で合わせた北は固定され、画面を消して戻ったときや開き直したときも、コンパスを少し読んでからその北に戻る（iPhone はスマホを一度水平に近づける）
- 今夜の見どころ、これからの天文現象（月食・日食・惑星の接近・流星群など）
- 流星群：検索で探すと放射点へ案内。説明に見られる期間・次の極大・月明かり・1時間の数の目安・放射点が昇る時刻。出ている時期は空に放射点の印
- 国際宇宙ステーション（ISS）の今の位置・道筋と、これから7日の見える通過（軌道データを取ってくるときだけ通信。そのあとは電波がなくても使える）
- 彗星：公開した日の軌道データ（明るくなりうる約200個）をアプリに入れて配る（「見どころ」→「彗星」の「更新する」で最新の約1,000個も取ってこられる。ISS と同じく「電波のあるときに自動で更新する」をオンにすると、開いたときと電波が戻ったときに、データが1日より古ければ取ってくる）。いま見える明るさの彗星（予想12等まで）を空に尾つきの印で出し、検索・案内・説明ができる。これから1年で明るくなりそうな彗星も一覧に出る。明るさは予想で、よく外れる
- 星座絵：「表示」を長押しして出る「星座絵」で、ステラリウム（Stellarium）の星座絵（85星座）を星に合わせて空に重ねる。絵は見えたときに読み込み、一度見たものは電波がなくても出る。地平線より下の絵も、星や線と同じく地面ごしにうっすら見える
- 星座の線と名前：88星座すべて（主な30星座はこのアプリ独自の線、残りの58星座はステラリウムの線）。押すと説明と「神話・言い伝え」（88星座、`app/cons-myth.js`）が出る。検索・記録もできる（58星座の説明は `app/cons-desc.js` にこのアプリ独自の文で書いた）
- 見た天体の記録（このスマホの中だけに保存。方角の補正・カメラの画角といっしょにファイルに書き出して、別のスマホへ移せる）
- 拡大すると木星の4つの衛星と土星の環（その日の並び・傾き）。いまの画面を画像で保存・共有
- 天体の検索、時間を動かす、日本語・英語の切り替え

## 安全のために

立ち止まって使ってください。歩いているときは画面が暗くなります。本物の太陽は、絶対に直接見ないでください。
表示される天体の位置や情報は目安です。

## 著作権

© 2026 tenfivetwo

このアプリのプログラム・画面・説明文・図・和名と言い伝えの文の著作権は tenfivetwo にあります（著作権は放棄していません。詳しくは `LICENSE`）。
ただし、同梱しているデータ・写真は、それぞれの作者と条件に従います（下の「データと写真の出典」を参照）。特に `app/stars-core.js`・`app/stars-deep.json`（HYG を加工したもの）と `app/deep.js`（OpenNGC を加工した星雲・銀河の位置と大きさ）は CC BY-SA 4.0 です。

## データと写真の出典

- 星：HYG Database v4.1（David Nash, https://github.com/astronexus/HYG-Database ）CC BY-SA 4.0。`app/stars-core.js`・`app/stars-deep.json` はこれを加工したもので、同じ CC BY-SA 4.0
- 星雲・銀河の位置と大きさ：OpenNGC（Mattia Verga, https://github.com/mattiaverga/OpenNGC ）CC BY-SA 4.0。`app/deep.js` はこれを加工したもので、同じ CC BY-SA 4.0
- 拡大したときの星雲・銀河の写真：Pan-STARRS1（PS1 Science Consortium / MAST, STScI）と Digitized Sky Survey（STScI/NASA、CC BY-NC-SA＝非営利のみ）。CDS の hips2fits で切り出し
- 月の表面：NASA/GSFC/Arizona State University（LRO、パブリックドメイン）
- 説明の写真：Wikimedia Commons から縮小して使用。ソーラー・オービターの画像は ESA の CC BY-SA 3.0 IGO、ほかはパブリックドメイン（NASA など）。1枚ずつの出典は `app/img/credits.js` と、アプリの説明欄の写真の下に表示
- 探査機の位置：NASA/JPL Horizons System（https://ssd.jpl.nasa.gov/horizons/ ）のデータから計算
- 国際宇宙ステーション（ISS）：軌道データは CelesTrak（https://celestrak.org/ ）。アプリの中で「取ってくる」を押したとき（または自動の更新を入にしたとき）だけ取得。位置は SGP4（Spacetrack Report No.3 と Vallado ほか 2006 で公開されている式）で計算
- 彗星：軌道要素は国際天文学連合 小惑星センター（IAU Minor Planet Center、https://www.minorplanetcenter.net/ の CometEls.txt）。公開の前に `tools/build-comets.mjs` で `app/comets-data.js` に入れる。アプリの中では「更新する」を押したときと、自動の更新をオンにしたときだけ取得（6時間に1回まで）。位置は2体問題（普遍変数）、明るさは軌道要素の係数から予想。This research has made use of data provided by the International Astronomical Union's Minor Planet Center.
- 星座絵：Stellarium の skyculture「modern」の星座絵（作者 Stellarium's team、https://github.com/Stellarium/stellarium/tree/master/skycultures/modern）。絵は Free Art License 1.3（https://artlibre.org/licence/lal/en/）、絵を星に合わせる目印のデータ（index.json）は CC BY-SA 4.0。`tools/build-cons-art.mjs` で、絵を `app/img/cons/` にそのまま写し（説明は `app/img/cons/LICENSE.txt`）、目印の星を HYG の星の位置に置きかえて `app/cons-art.js` を作る。表示するときに回転・拡大・変形し、青い色をつけて半分透かして描く
- 星座の線（58星座）：Stellarium の skyculture「modern」の index.json の線（Stellarium's team、CC BY-SA 4.0）。`tools/build-cons-lines.mjs` で、stars.js に無い星座の線を HYG の星（HIP 番号）で結んで `app/cons-lines.js` を作る。和名は stars-core.js の CON_JA、英語の画面の名前は学名
- 惑星の位置：JPL の近似軌道要素（E. M. Standish, "Keplerian Elements for Approximate Positions of the Major Planets"）から計算
- 磁気の北のずれ（方角の補正）：World Magnetic Model 2025（NOAA NCEI / British Geological Survey）から計算（Android だけで使う。iPhone の方位は真北が基準なので直さない）
- 月食・日食・月の接近：J. Meeus『Astronomical Algorithms』の月の式（主な項）から計算
- 流星群の期間・極大・放射点・1時間あたりの目安（ZHR）：国際流星機構（IMO）の流星群一覧のおおよその値（`app/showers.js`）
- 木星の衛星・土星の環：J. Meeus『Astronomical Algorithms』の簡易法と、IAU の自転軸の向きから計算

---

# Hoshizora View (English)

Point your phone at the sky to see the stars in that direction, calculated from your location, the time and the phone's orientation. Works in the browser — no installation needed.

**Open:** https://tenfivetwo.github.io/hoshizora/

© 2026 tenfivetwo. The program, screens, descriptions, diagrams and texts on Japanese star names are copyright tenfivetwo (see `LICENSE`). Bundled data and images remain under the terms of their own authors (see the credits above): the star data derived from the HYG Database and the nebula data derived from OpenNGC are licensed under CC BY-SA 4.0.
