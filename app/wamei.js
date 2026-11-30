// 星の和名（日本で昔から使われてきた呼び名）と、その由来・言い伝え
// キーは「種類:id」。星の説明を開いたときに「和名」の欄として出し、検索でも和名で探せるようにする
// 文はこのアプリ独自のもの（各地の呼び名についての一般的な知識をもとに作成。呼び名は地方によって違いがあります）
// name: 和名 / yomi: 読み / en: 英語での見出し（ローマ字と意味） / ja・den: 説明（日本語・英語）
const WAMEI = {
  'star:ori_a': {
    name: '平家星', yomi: 'へいけぼし', en: 'Heike-boshi — "the Heike star"',
    ja: 'ベテルギウスの赤い色を、源平の戦いで平家が掲げた赤い旗に見立てた呼び名です。オリオンの反対の角にある白いリゲルは「源氏星」と呼ばれ、2つで源平の対決を表します。岐阜県などで伝わってきた名前です。',
    den: 'Its red color was likened to the red banners of the Heike clan in the 12th-century Genpei War. The white star Rigel, at the opposite corner of Orion, is the "Genji star", so the two stand for the rival clans facing each other.',
  },
  'star:ori_b': {
    name: '源氏星', yomi: 'げんじぼし', en: 'Genji-boshi — "the Genji star"',
    ja: 'リゲルの青白い色を、源氏の白い旗に見立てた呼び名です。赤いベテルギウスの「平家星」と、オリオンの対角でにらみ合っています。',
    den: 'Rigel\'s bluish-white light was likened to the white banners of the Genji clan. It faces the red "Heike star" Betelgeuse across Orion.',
  },
  'star:ori_d': {
    name: '三つ星', yomi: 'みつぼし', en: 'Mitsu-boshi — "the three stars"',
    ja: 'オリオンのベルトの3つの星は、日本でも「三つ星」と呼ばれて親しまれてきました。下の小さな3つの星（小三つ星）と合わせて、田畑を耕す道具に見立てた「唐鋤星（からすきぼし）」という呼び名もあります。夜明け前や夕方の三つ星の位置は、種まきや漁の時期の目安にされました。',
    den: 'Orion\'s Belt has long been called "the three stars" in Japan. Together with the small stars below it, it was also seen as a karasuki, a kind of plough. Where the three stars stood at dawn or dusk told farmers and fishers when to sow and when to fish.',
  },
  'star:tau_a': {
    name: '後星', yomi: 'あとぼし', en: 'Ato-boshi — "the star that follows"',
    ja: 'すばるのすぐ後を追うように東の空から昇ってくることから、「すばるの後星」と呼ばれました。赤い色から「赤星」と呼ぶ地方もあります。',
    den: 'Because it rises in the east just after the Pleiades, as if chasing them, it was called "the star that follows (Subaru)". Some regions called it simply "the red star".',
  },
  'deep:M45': {
    name: 'すばる', yomi: 'すばる（昴）・むつらぼし（六連星）', en: 'Subaru / Mutsura-boshi — "gathered together" / "six linked stars"',
    ja: '「すばる」は、ばらばらのものが一つにまとまる「統ばる（すばる）」という古い言葉から来たといわれます。肉眼で6つほどの星が見えることから「六連星（むつらぼし）」とも呼ばれました。平安時代の随筆にも、星の中でまずすばるが挙げられています。',
    den: 'The name Subaru is said to come from an old word meaning "to gather into one". Because about six stars can be seen with the naked eye, it was also called Mutsura-boshi, "six linked stars". A Heian-period essayist named it first among the stars she loved.',
  },
  'star:gem_a': {
    name: '銀星', yomi: 'ぎんぼし', en: 'Gin-boshi — "the silver star"',
    ja: '並んで光るふたご座の2つの星を、少し黄色いポルックスを「金星（きんぼし）」、白いカストルを「銀星」と呼び分けました。2つを合わせて「かにの目」「めがね星」と呼ぶ地方もあります。',
    den: 'The twin stars of Gemini were told apart by color: yellowish Pollux was the "gold star" and white Castor the "silver star". In some regions the pair was called "the crab\'s eyes" or "the spectacles".',
  },
  'star:gem_b': {
    name: '金星', yomi: 'きんぼし', en: 'Kin-boshi — "the gold star"',
    ja: '少し黄色みがかった色から「金星（きんぼし）」、隣の白いカストルは「銀星（ぎんぼし）」。惑星の金星（きんせい）とは別のものです。',
    den: 'Its slightly golden color earned it the name "gold star", while white Castor beside it is the "silver star". (Not to be confused with the planet Venus, whose Japanese name uses the same characters.)',
  },
  'star:cma_a': {
    name: '青星', yomi: 'あおぼし', en: 'Ao-boshi — "the blue star"',
    ja: '冬の夜空でいちばん明るく、青白く鋭くまたたく様子から「青星」と呼ばれました。「大星（おおぼし）」と呼ぶ地方もあります。',
    den: 'The brightest star of winter nights, twinkling a sharp bluish white, it was called "the blue star". Some regions called it simply "the big star".',
  },
  'star:boo_a': {
    name: '麦星', yomi: 'むぎぼし', en: 'Mugi-boshi — "the wheat star"',
    ja: '麦の刈り入れどきの初夏、夕方の空高くにオレンジ色に輝くことから「麦星」と呼ばれました。梅雨のころに見えることから「五月雨星（さみだれぼし）」という呼び名もあります。',
    den: 'It shines high and orange in the early-summer evening sky when wheat and barley are harvested, hence "the wheat star". It was also called "the early-summer-rain star", since it is seen during the rainy season.',
  },
  'star:vir_a': {
    name: '真珠星', yomi: 'しんじゅぼし', en: 'Shinju-boshi — "the pearl star"',
    ja: '白く澄んだ穏やかな光を、真珠にたとえた呼び名です。オレンジ色の「麦星」アークトゥルスと並ぶ姿から、2つを夫婦に見立てた「夫婦星（めおとぼし）」という言い方もあります。',
    den: 'Its calm, pure white light was likened to a pearl. Paired with orange Arcturus, "the wheat star", the two are sometimes called "the married couple stars".',
  },
  'star:lyr_a': {
    name: '織姫星', yomi: 'おりひめぼし（織女・しょくじょ）', en: 'Orihime-boshi — "the weaver princess"',
    ja: '七夕の織姫。天の川の西岸で機（はた）を織る天帝の娘とされ、川の向こうの彦星（アルタイル）と年に一度、7月7日の夜にだけ会えると伝えられます。中国から伝わった話が、日本の「棚機（たなばた）」の行事と結びつきました。',
    den: 'Orihime, the weaver princess of the Tanabata legend. She weaves on the west bank of the Milky Way and may meet Hikoboshi (Altair) across the river only once a year, on the night of July 7. The story came from China and merged with an old Japanese weaving festival.',
  },
  'star:aql_a': {
    name: '彦星', yomi: 'ひこぼし（牽牛・けんぎゅう）', en: 'Hikoboshi — "the cowherd"',
    ja: '七夕の彦星。天の川の東岸で牛を飼う若者で、織姫（ベガ）と年に一度だけ会えます。両側に並ぶ2つの星と合わせて「河鼓（かこ）」とも呼ばれ、この3つ星を天秤棒をかつぐ姿に見立てた地方もあります。',
    den: 'Hikoboshi, the cowherd of the Tanabata legend, who lives on the east bank of the Milky Way and may meet Orihime (Vega) once a year. With the two stars on either side, the line of three was sometimes seen as a man carrying a shoulder pole.',
  },
  'star:sco_a': {
    name: '赤星', yomi: 'あかぼし', en: 'Aka-boshi — "the red star"',
    ja: '夏の南の低い空で赤く光ることから「赤星」。赤い顔に見立てて「酒酔い星（さかよいぼし）」とも呼ばれました。両脇の2つの星と合わせた3つ星は「親担ぎ星（おやにないぼし）」：年老いた両親を天秤棒の籠に乗せて運ぶ孝行息子の姿とされ、赤いアンタレスが顔を真っ赤にして担ぐ息子です。',
    den: 'Glowing red low in the southern summer sky, it was called "the red star", and also "the drunkard star" for its flushed face. With the two stars beside it, it forms "the star carrying his parents": a dutiful son bearing his elderly parents in baskets on a shoulder pole, red-faced from the effort.',
  },
  'star:car_a': {
    name: '南極老人星', yomi: 'なんきょくろうじんせい', en: 'Nankyoku Rōjin-sei — "the Old Man of the South Pole"',
    ja: '日本からは南の地平線すれすれにしか昇らず、めったに見られないため、見ると長生きできるおめでたい星とされました。七福神の寿老人・福禄寿はこの星の化身ともいわれます。千葉県の布良（めら）の漁師の間では、海で亡くなった仲間の魂が現れたものとして「布良星（めらぼし）」と呼ばれました。',
    den: 'From Japan it barely clears the southern horizon and is rarely seen, so catching sight of it was believed to bring long life; two of the Seven Lucky Gods are said to be its incarnations. Fishers of Mera in Chiba called it "the Mera star" and saw in it the souls of comrades lost at sea.',
  },
  'star:umi_a': {
    name: '子の星', yomi: 'ねのほし', en: 'Ne-no-hoshi — "the star of the Rat (north)"',
    ja: '方角を十二支で表すと北は「子（ね）」。いつも北の空の同じ場所にあることから「子の星」と呼ばれ、船乗りや旅人の目印になりました。「一つ星」「北の明星」とも。妙見信仰では、北極星は国土や人を守る神さまとしてまつられています。',
    den: 'In the old system of naming directions after the twelve zodiac animals, north is the Rat (ne), so the star that never moves from the northern sky was "the star of the Rat" — a guide for sailors and travelers. In Myōken worship, the Pole Star is revered as a protective deity.',
  },
  'ast:big_dipper': {
    name: '七つ星・ひしゃく星', yomi: 'ななつぼし・ひしゃくぼし', en: 'Nanatsu-boshi / Hishaku-boshi — "the seven stars" / "the ladle"',
    ja: '形から「ひしゃく星」、7つの星から「七つ星」。ひしゃくの四角を「四」、柄の3つを「三」として、さいころの目に見立てた「四三の星（しそうのほし）」という呼び名もあります。柄の向きで季節や時刻を知る目安にもされました。',
    den: 'Called "the ladle" for its shape and "the seven stars" for its count. Its four-star bowl and three-star handle were also read as a four and a three on dice, giving the name "the four-three stars". The direction of the handle was used to tell the season and the hour.',
  },
  'ast:nanto': {
    name: '南斗六星', yomi: 'なんとろくせい', en: 'Nanto Rokusei — "the Southern Dipper"',
    ja: '中国から伝わった呼び名で、北斗七星と対になる南のひしゃくです。古い言い伝えでは、北斗が人の死を、南斗が人の生（寿命）をつかさどるとされました。',
    den: 'A name that came from China: the southern counterpart of the Big Dipper. In old belief, the Northern Dipper governed death and the Southern Dipper governed life and its span.',
  },
  'cons:ori': {
    name: '鼓星', yomi: 'つづみぼし', en: 'Tsuzumi-boshi — "the hand-drum stars"',
    ja: 'オリオンの4つの星と三つ星がつくる形を、まん中がくびれた鼓（つづみ）に見立てた呼び名です。四角の部分を酒を量る枡に見立てて「酒枡星（さかますぼし）」と呼ぶ地方もあります。',
    den: 'The outline of Orion — four corner stars pinched in at the Belt — was seen as a tsuzumi, an hourglass-shaped hand drum. Some regions saw the four-star box as a sake measuring cup instead.',
  },
  'cons:tau': {
    name: '釣鐘星', yomi: 'つりがねぼし', en: 'Tsurigane-boshi — "the temple-bell stars"',
    ja: 'おうしの顔にあたるV字の星の集まり（ヒアデス星団）を、お寺の釣鐘に見立てた呼び名です。すばると後星（アルデバラン）とともに、冬の夜空の目印でした。',
    den: 'The V of stars forming the bull\'s face (the Hyades) was likened to a hanging temple bell. Together with Subaru and Ato-boshi (Aldebaran), it was a landmark of the winter sky.',
  },
  'cons:cas': {
    name: '山形星・錨星', yomi: 'やまがたぼし・いかりぼし', en: 'Yamagata-boshi / Ikari-boshi — "the mountain stars" / "the anchor stars"',
    ja: 'W字の形を、山が連なる「山形」や、船の錨（いかり）に見立てた呼び名です。北斗七星の反対側にあり、北極星を見つける目印にもなります。',
    den: 'Its W shape was seen as a row of mountain peaks, or as a ship\'s anchor. It lies opposite the Big Dipper and is another guide to finding the Pole Star.',
  },
  'cons:sco': {
    name: '魚釣り星', yomi: 'うおつりぼし', en: 'Uotsuri-boshi — "the fishhook stars"',
    ja: 'S字に曲がった星の並びを、釣り針に見立てた呼び名です。瀬戸内海などの漁師の間では「鯛釣り星（たいつりぼし）」とも呼ばれました。',
    den: 'The curving S of stars was seen as a fishhook. Fishers around the Seto Inland Sea called it "the sea-bream fishhook".',
  },
  'planet:venus': {
    name: '明けの明星・宵の明星', yomi: 'あけのみょうじょう・よいのみょうじょう', en: 'Ake-no-myōjō / Yoi-no-myōjō — "the morning star" / "the evening star"',
    ja: '夜明け前の東の空に見えるときは「明けの明星」、夕方の西の空に見えるときは「宵の明星」。古くは「明星（あかぼし）」「夕づつ（ゆうづつ）」とも呼ばれ、平安時代の随筆にも星の名として出てきます。',
    den: 'Before dawn in the east it is "the morning star"; after sunset in the west, "the evening star". Older names include aka-boshi ("the bright star") and yūzutsu ("the evening star"), which appear in Heian-period writing.',
  },
  'planet:jupiter': {
    name: '歳星', yomi: 'さいせい', en: 'Saisei — "the year star"',
    ja: '約12年で星座の間をひと回りし、1年ごとに十二支の場所を1つずつ進むことから「歳星」と呼ばれました。中国から伝わった呼び名で、暦や占いに使われました。',
    den: 'It circles the zodiac in about 12 years, moving one of the twelve "branches" each year, so it was called "the year star". The name came from China and was used in calendars and divination.',
  },
  'planet:mars': {
    name: '熒惑', yomi: 'けいこく（なつひぼし）', en: 'Keikoku / Natsuhi-boshi — "the dazzling deceiver" / "the summer-sun star"',
    ja: '赤く光り、明るさや動きが大きく変わって人を惑わせることから「熒惑（けいこく）」と呼ばれ、わざわいの前ぶれとされることもありました。和語では「夏日星（なつひぼし）」という古い呼び名が伝わっています。',
    den: 'Its red glow and its changing brightness and wandering path earned it the Chinese-derived name Keikoku, "the dazzling deceiver", and it was sometimes taken as an omen of trouble. An old native name is natsuhi-boshi, "the summer-sun star".',
  },
};
// 和名で探せるように、名前に別の書き方を足しておく（星の検索で使う）
const WAMEI_EXTRA = {
  'star:ori_d': '唐鋤星 からすきぼし',
  'star:tau_a': '赤星',
  'star:cma_a': '大星 おおぼし',
  'star:boo_a': '五月雨星 さみだれぼし',
  'star:vir_a': '夫婦星 めおとぼし',
  'star:sco_a': '酒酔い星 さかよいぼし 親担ぎ星 おやにないぼし',
  'star:car_a': '布良星 めらぼし 寿老人',
  'star:umi_a': '一つ星 ひとつぼし 妙見',
  'ast:big_dipper': '四三の星 しそうのほし',
  'cons:ori': '酒枡星 さかますぼし',
  'cons:sco': '鯛釣り星 たいつりぼし',
  'cons:gem': '金星銀星 かにの目 めがね星',
  'planet:venus': '明星 あかぼし 夕づつ ゆうづつ',
};
