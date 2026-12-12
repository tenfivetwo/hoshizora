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
- 今夜の見どころ、これからの天文現象（月食・日食・惑星の接近・流星群など）
- 流星群：検索で探すと放射点へ案内。説明に見られる期間・次の極大・月明かり・1時間の数の目安・放射点が昇る時刻。出ている時期は空に放射点の印
- 国際宇宙ステーション（ISS）の今の位置・道筋と、これから7日の見える通過（軌道データを取ってくるときだけ通信。そのあとは電波がなくても使える）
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
- 惑星の位置：JPL の近似軌道要素（E. M. Standish, "Keplerian Elements for Approximate Positions of the Major Planets"）から計算
- 磁気の北のずれ（方角の補正）：World Magnetic Model 2025（NOAA NCEI / British Geological Survey）から計算
- 月食・日食・月の接近：J. Meeus『Astronomical Algorithms』の月の式（主な項）から計算
- 流星群の期間・極大・放射点・1時間あたりの目安（ZHR）：国際流星機構（IMO）の流星群一覧のおおよその値（`app/showers.js`）
- 木星の衛星・土星の環：J. Meeus『Astronomical Algorithms』の簡易法と、IAU の自転軸の向きから計算

---

# Hoshizora View (English)

Point your phone at the sky to see the stars in that direction, calculated from your location, the time and the phone's orientation. Works in the browser — no installation needed.

**Open:** https://tenfivetwo.github.io/hoshizora/

© 2026 tenfivetwo. The program, screens, descriptions, diagrams and texts on Japanese star names are copyright tenfivetwo (see `LICENSE`). Bundled data and images remain under the terms of their own authors (see the credits above): the star data derived from the HYG Database and the nebula data derived from OpenNGC are licensed under CC BY-SA 4.0.
