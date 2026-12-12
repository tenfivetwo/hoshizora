// 主な流星群（毎年ほぼ同じ時期。日付は「ごろ」で、年によって1日くらいずれる）
// 期間・極大・放射点・1時間あたりの目安（ZHR）は国際流星機構（IMO）の一覧のおおよその値
// ZHR は「暗い空で、放射点が真上にあるとしたとき」の理想の数。実際に見える数は、ふつうその半分〜数分の一
// from・to・peak は [月, 日]。しぶんぎ座のように年をまたぐものは、to・peak の月が from より小さい
const SHOWERS = [
  { id: 'qua', ja: 'しぶんぎ座流星群', en: 'Quadrantids', yomi: 'しぶんぎざりゅうせいぐん', big: true, from: [12, 28], to: [1, 12], peak: [1, 4], zhr: 80, ra: 15.3, dec: 49.5,
    parent: ['小惑星 2003 EH1', 'asteroid 2003 EH1'],
    dja: '名前は、いまは使われていない星座「壁面四分儀（へきめんしぶんぎ）座」から。極大の時間が数時間と短く、年によって数が大きく変わります。',
    den: 'Named after a constellation no longer in use, Quadrans Muralis. The peak lasts only a few hours, and rates vary a lot from year to year.' },
  { id: 'lyr', ja: 'こと座流星群', en: 'Lyrids', yomi: 'ことざりゅうせいぐん', from: [4, 14], to: [4, 30], peak: [4, 22], zhr: 18, ra: 18.1, dec: 33.3,
    parent: ['サッチャー彗星', 'Comet Thatcher'],
    dja: '古くから記録のある流星群のひとつで、紀元前7世紀の中国の記録にも出てきます。ふだんは数が少なめですが、まれに多く流れる年があります。',
    den: 'One of the oldest recorded showers, mentioned in Chinese records from the 7th century BC. Usually modest, with occasional outbursts.' },
  { id: 'eta', ja: 'みずがめ座η流星群', en: 'Eta Aquariids', yomi: 'みずがめざいーたりゅうせいぐん', from: [4, 19], to: [5, 28], peak: [5, 6], zhr: 50, ra: 22.5, dec: -1,
    parent: ['ハレー彗星', "Halley's Comet"],
    dja: 'ハレー彗星のちりが流れ星になります。放射点が昇るのが明け方で、日本では低いため、見える数は少なめです。南半球のほうがよく見えます。',
    den: "Dust from Halley's Comet. The radiant rises only before dawn and stays low from mid-northern latitudes, so rates are lower there; it is better seen from the Southern Hemisphere." },
  { id: 'per', ja: 'ペルセウス座流星群', en: 'Perseids', yomi: 'ぺるせうすざりゅうせいぐん', big: true, from: [7, 17], to: [8, 24], peak: [8, 13], zhr: 100, ra: 3.2, dec: 58,
    parent: ['スイフト・タットル彗星', 'Comet Swift–Tuttle'],
    dja: '夏休みの時期で、夜も寒くないので見やすい流星群です。明るい流れ星が多く、ときどき光の筋（痕）を残します。',
    den: 'A summer favorite: warm nights and many bright meteors, some leaving glowing trails.' },
  { id: 'ori', ja: 'オリオン座流星群', en: 'Orionids', yomi: 'おりおんざりゅうせいぐん', from: [10, 2], to: [11, 7], peak: [10, 21], zhr: 20, ra: 6.3, dec: 16,
    parent: ['ハレー彗星', "Halley's Comet"],
    dja: 'みずがめ座η流星群と同じく、ハレー彗星のちりが流れ星になります。速い流れ星が多いのが特徴です。',
    den: "Like the Eta Aquariids, these come from Halley's Comet. The meteors are fast." },
  { id: 'leo', ja: 'しし座流星群', en: 'Leonids', yomi: 'ししざりゅうせいぐん', from: [11, 6], to: [11, 30], peak: [11, 17], zhr: 15, ra: 10.2, dec: 22,
    parent: ['テンペル・タットル彗星', 'Comet Tempel–Tuttle'],
    dja: 'ふだんは数が少なめですが、母天体の彗星が戻ってくるころに、雨のように流れる「流星雨」になったことがあります（1833年・1966年・2001年など）。',
    den: 'Usually modest, but around the return of its parent comet it has produced meteor storms (1833, 1966, 2001 and others).' },
  { id: 'gem', ja: 'ふたご座流星群', en: 'Geminids', yomi: 'ふたござりゅうせいぐん', big: true, from: [12, 4], to: [12, 20], peak: [12, 14], zhr: 150, ra: 7.5, dec: 32.5,
    parent: ['小惑星フェートン', 'asteroid Phaethon'],
    dja: '一年でいちばん数の多い流星群です。放射点が夕方には昇っているので、夜の早いうちから見られます。母天体は彗星ではなく小惑星です。',
    den: 'The richest shower of the year. The radiant is up by evening, so you can watch from early in the night. Its parent is an asteroid, not a comet.' },
];
for (const s of SHOWERS) s.v = eqVec(s.ra, s.dec);   // 放射点の向き（J2000）
const showerById = Object.fromEntries(SHOWERS.map(s => [s.id, s]));

// date を含む（または date のあとで一番近い）出現の期間。active：いま出ている時期か
function showerWindow(s, date) {
  const y = date.getFullYear(), wrap = s.to[0] < s.from[0];
  const span = Y => {
    const start = new Date(Y, s.from[0] - 1, s.from[1]);
    const end = new Date(Y + (wrap ? 1 : 0), s.to[0] - 1, s.to[1], 23, 59);
    const peak = new Date(Y + (s.peak[0] < s.from[0] ? 1 : 0), s.peak[0] - 1, s.peak[1], 23, 0);
    return { start, end, peak };
  };
  for (const Y of [y - 1, y, y + 1]) {
    const w = span(Y);
    if (date >= w.start && date <= w.end) return { ...w, active: true };
    if (date < w.start) return { ...w, active: false };
  }
  return { ...span(y + 1), active: false };
}
