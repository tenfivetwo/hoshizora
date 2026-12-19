// 日本語・英語の切り替え
//  言語は起動時に決める（設定で選んだもの → なければスマホの言語）。設定で切り替えると、ページを読み込み直す
//  T(日本語, 英語) で、いまの言語の文字を返す。データ（星・星座など）の英語は、英語のときだけ下でデータに上書きする
const LANG = (() => {
  try { const s = localStorage.getItem('hoshizora.lang'); if (s === 'ja' || s === 'en') return s; } catch (e) { }
  return /^ja/i.test(navigator.language || '') ? 'ja' : 'en';
})();
const T = (ja, en) => (LANG === 'en' ? en : ja);
document.documentElement.lang = LANG;

// ---- 星の名前（英語） ----
const STAR_NAME_EN = {
  ori_a: 'Betelgeuse', ori_b: 'Rigel', ori_g: 'Bellatrix', ori_d: 'Mintaka', ori_e: 'Alnilam', ori_z: 'Alnitak', ori_k: 'Saiph', ori_l: 'Meissa',
  tau_a: 'Aldebaran', tau_b: 'Elnath', gem_a: 'Castor', gem_b: 'Pollux', gem_g: 'Alhena', cma_a: 'Sirius', cma_b: 'Mirzam', cma_e: 'Adhara', cma_d: 'Wezen',
  cmi_a: 'Procyon', cmi_b: 'Gomeisa', aur_a: 'Capella', aur_b: 'Menkalinan', per_a: 'Mirfak', per_b: 'Algol', cas_a: 'Schedar', cas_b: 'Caph',
  and_a: 'Alpheratz', and_b: 'Mirach', and_g: 'Almach', peg_a: 'Markab', peg_b: 'Scheat', peg_g: 'Algenib', peg_e: 'Enif',
  uma_a: 'Dubhe', uma_b: 'Merak', uma_g: 'Phecda', uma_d: 'Megrez', uma_e: 'Alioth', uma_z: 'Mizar', uma_h: 'Alkaid', umi_a: 'Polaris (North Star)', umi_b: 'Kochab',
  leo_a: 'Regulus', leo_b: 'Denebola', leo_g: 'Algieba', vir_a: 'Spica', boo_a: 'Arcturus', boo_e: 'Izar', crb_a: 'Alphecca', oph_a: 'Rasalhague',
  lyr_a: 'Vega', cyg_a: 'Deneb', cyg_g: 'Sadr', cyg_b: 'Albireo', aql_a: 'Altair', sco_a: 'Antares', sco_l: 'Shaula', sgr_e: 'Kaus Australis', sgr_s: 'Nunki',
  hya_a: 'Alphard', dra_a: 'Thuban', ari_a: 'Hamal', cet_b: 'Diphda', cet_a: 'Menkar', cet_o: 'Mira',
  cru_a: 'Acrux', cru_b: 'Mimosa', cru_g: 'Gacrux', cen_a: 'Rigil Kentaurus', cen_b: 'Hadar', cen_th: 'Menkent',
  car_a: 'Canopus', car_b: 'Miaplacidus', car_e: 'Avior', eri_a: 'Achernar', psa_a: 'Fomalhaut', pav_a: 'Peacock', gru_a: 'Alnair', tra_a: 'Atria', phe_a: 'Ankaa',
};

// ---- 星の説明（英語） ----
const STAR_INFO_EN = {
  ori_a: `A red supergiant more than 700 times the Sun's diameter. Its brightness varies, and it is expected to explode as a supernova someday. About 500–700 light-years away (estimates vary).`,
  ori_b: `The brightest star in Orion, a blue-white supergiant. It is about 860 light-years away yet still shines brilliantly.`,
  ori_g: `The blue-white star at Orion's left shoulder (upper right as we see it). About 250 light-years away.`,
  ori_d: `One of the three stars of Orion's Belt (the westernmost). It lies almost on the celestial equator, rising due east and setting due west.`,
  ori_e: `The middle star of Orion's Belt, a blue-white supergiant about 2,000 light-years away.`,
  ori_z: `One of the three stars of Orion's Belt (the easternmost). The Horsehead Nebula lies close by.`,
  ori_k: `The star at Orion's right knee (lower left as we see it).`,
  ori_l: `The star marking Orion's head.`,
  tau_a: `An orange giant marking the bull's red eye, about 65 light-years away. It appears among the V-shaped Hyades cluster but is actually much closer.`,
  tau_b: `The star at the tip of the bull's horn, also forming a corner of Auriga's pentagon.`,
  gem_a: `The first twin. A telescope reveals a system of six stars. About 51 light-years away.`,
  gem_b: `The second twin and the brightest star in Gemini, an orange giant about 34 light-years away with a known planet.`,
  gem_g: `A white star at the feet of the twins.`,
  cma_a: `The brightest star in the night sky (magnitude −1.5). Only 8.6 light-years away, it has a white-dwarf companion, Sirius B. Part of the Winter Triangle.`,
  cma_b: `Its name means "the herald" — it rises just before Sirius.`,
  cma_e: `The second-brightest star in Canis Major.`,
  cma_d: `A yellow-white supergiant at the dog's hindquarters.`,
  cmi_a: `Its name means "before the dog" — it rises before Sirius. About 11 light-years away. Part of the Winter Triangle.`,
  cmi_b: `The second-brightest star in Canis Minor.`,
  aur_a: `A yellow first-magnitude star — actually two giant stars orbiting each other — about 43 light-years away. On winter nights in Japan it shines nearly overhead.`,
  aur_b: `The second-brightest star in Auriga.`,
  per_a: `The brightest star in Perseus, a yellow-white supergiant surrounded by many fainter stars.`,
  per_b: `An eclipsing binary: every 2.9 days it fades from magnitude 2 to 3 as one star passes in front of the other. Its name means "the demon's head".`,
  cas_a: `The brightest star in Cassiopeia, orange in color.`,
  cas_b: `The star at one end of Cassiopeia's W.`,
  and_a: `A corner of the Great Square of Pegasus, though it belongs to Andromeda.`,
  and_b: `An orange star. Following the stars north from here leads to the Andromeda Galaxy.`,
  and_g: `In a telescope it is a beautiful orange-and-blue double star.`,
  peg_a: `A corner of the Great Square of Pegasus.`,
  peg_b: `A corner of the Great Square of Pegasus, a reddish giant.`,
  peg_g: `A corner of the Great Square of Pegasus.`,
  peg_e: `An orange supergiant marking the horse's nose.`,
  uma_a: `A pointer star at the end of the Big Dipper's bowl. Extend the line from Merak through Dubhe five times to find Polaris.`,
  uma_b: `With Dubhe, one of the two "pointer stars" leading to Polaris.`,
  uma_g: `The star at the bottom of the Big Dipper's bowl.`,
  uma_d: `The faintest star of the Big Dipper, where the bowl meets the handle.`,
  uma_e: `The brightest star of the Big Dipper.`,
  uma_z: `The middle star of the Big Dipper's handle. Its faint companion Alcor was once used as an eyesight test.`,
  uma_h: `The star at the end of the Big Dipper's handle.`,
  umi_a: `Only about 0.7° from the north celestial pole, it barely moves and marks true north. About 430 light-years away.`,
  umi_b: `The second-brightest star in Ursa Minor, orange in color.`,
  leo_a: `The blue-white heart of the lion. It sits almost on the ecliptic and is sometimes hidden by the Moon. About 79 light-years away.`,
  leo_b: `The star at the tip of the lion's tail, part of the Spring Triangle.`,
  leo_g: `A star in the lion's mane; a telescope shows a golden double star.`,
  vir_a: `A blue-white first-magnitude star — two stars orbiting each other every 4 days. Part of the Spring Triangle, about 250 light-years away.`,
  boo_a: `An orange first-magnitude star, the brightest star in the northern celestial hemisphere. About 37 light-years away. Part of the Spring Triangle.`,
  boo_e: `A telescope reveals a lovely orange and blue-green double star.`,
  crb_a: `The brightest star in Corona Borealis, the jewel of the crown.`,
  oph_a: `The brightest star in Ophiuchus, marking the serpent bearer's head.`,
  lyr_a: `The Weaver Princess of the Tanabata legend, about 25 light-years away and part of the Summer Triangle. In about 12,000 years it will be near the north celestial pole.`,
  cyg_a: `A white supergiant at the swan's tail. It is more than 1,400 light-years away yet still appears as a first-magnitude star. Part of the Summer Triangle.`,
  cyg_g: `The star at the center of the Northern Cross.`,
  cyg_b: `The star at the swan's beak; a telescope shows a stunning orange-and-blue double.`,
  aql_a: `The Cowherd of the Tanabata legend, about 17 light-years away. It spins so fast that it is flattened. Part of the Summer Triangle.`,
  sco_a: `A red supergiant at the scorpion's heart. Its name means "rival of Mars (Ares)". About 550 light-years away.`,
  sco_l: `The star at the scorpion's stinger.`,
  sgr_e: `The brightest star in Sagittarius, at the bottom corner of the Teapot.`,
  sgr_s: `The second-brightest star in Sagittarius, part of the Milk Dipper.`,
  hya_a: `Its name means "the solitary one" — it stands alone with no bright stars nearby.`,
  dra_a: `About 5,000 years ago, when the Egyptian pyramids were built, this was the pole star.`,
  ari_a: `The brightest star in Aries, orange in color.`,
  cet_b: `The brightest star in Cetus, prominent in the autumn southern sky.`,
  cet_a: `A red star at the whale's head.`,
  cet_o: `A variable star that swings from magnitude 2 to an invisible 10 over about 330 days. Its name means "wonderful".`,
  cru_a: `The star at the foot of the Southern Cross, about 320 light-years away.`,
  cru_b: `The star at the left arm of the Southern Cross.`,
  cru_g: `The red star at the head of the Southern Cross, about 88 light-years away.`,
  cen_a: `The nearest star system to the Sun, about 4.4 light-years away, and the third-brightest star in the sky. Proxima Centauri, even closer, is nearby.`,
  cen_b: `The second-brightest star in Centaurus. With Rigil Kentaurus it points to the Southern Cross.`,
  cen_th: `The third-brightest star in Centaurus.`,
  car_a: `The second-brightest star in the night sky (magnitude −0.7). From Japan it barely rises above the southern horizon; seeing it is said to bring long life.`,
  car_b: `The second-brightest star in Carina.`,
  car_e: `A corner of the False Cross, formed by stars of Carina and Vela.`,
  eri_a: `The star at the end of the river Eridanus. It spins so fast that it is noticeably flattened.`,
  psa_a: `The lone bright star of the autumn southern sky, about 25 light-years away.`,
  pav_a: `The brightest star in Pavo.`,
  gru_a: `The brightest star in Grus.`,
  tra_a: `The brightest star in Triangulum Australe, orange in color.`,
  phe_a: `The brightest star in Phoenix.`,
};

// ---- 星座（英語） ----
const CONS_EN = {
  ori: ['Orion', `The great winter constellation of the hunter Orion, marked by red Betelgeuse, blue-white Rigel and the three stars of his Belt. The Orion Nebula lies below the Belt.`],
  tau: ['Taurus', `The bull's face is the V-shaped Hyades cluster, with red Aldebaran as its eye. The Pleiades sit on the bull's shoulder.`],
  gem: ['Gemini', `The twin brothers Castor and Pollux, two bright stars side by side. Home of the Geminid meteor shower in mid-December.`],
  cma: ['Canis Major', `Orion's hunting dog, home of Sirius, the brightest star in the night sky. Sirius, Procyon and Betelgeuse form the Winter Triangle.`],
  cmi: ['Canis Minor', `A small constellation drawn with just two stars, Procyon and Gomeisa. Procyon is part of the Winter Triangle.`],
  aur: ['Auriga', `The charioteer, marked by a pentagon that includes yellow Capella, high overhead on winter evenings.`],
  per: ['Perseus', `The hero who slew Medusa. It contains Algol, whose brightness drops every 2.9 days, and is home to the Perseid meteor shower in August.`],
  cas: ['Cassiopeia', `Five stars in a W (or M) shape. It helps you find Polaris and, from Japan, never sets.`],
  and: ['Andromeda', `The chained princess. Nearby lies the Andromeda Galaxy, a distant object visible to the naked eye.`],
  peg: ['Pegasus', `The winged horse, marked by the large Great Square of autumn.`],
  uma: ['Ursa Major', `The great bear. The seven stars of its back and tail form the Big Dipper; extend the two stars at the end of the bowl five times to find Polaris.`],
  umi: ['Ursa Minor', `The little bear. The tip of its tail is Polaris, the North Star.`],
  leo: ['Leo', `The lion of spring. Its head and mane form a backward question mark called the Sickle. Home of the Leonid meteor shower in November.`],
  vir: ['Virgo', `The goddess holding an ear of wheat, marked by blue-white Spica, which forms the Spring Triangle with Arcturus and Denebola.`],
  boo: ['Boötes', `The herdsman, marked by orange Arcturus along the Spring Arc that curves down from the Big Dipper's handle.`],
  crb: ['Corona Borealis', `About seven stars in a small, charming semicircle — the crown of Princess Ariadne.`],
  her: ['Hercules', `The hero of Greek myth, marked by a four-star Keystone. The great globular cluster M13 is nearby.`],
  lyr: ['Lyra', `The lyre, home of Vega (the Weaver Princess), part of the Summer Triangle. A small parallelogram forms the instrument.`],
  cyg: ['Cygnus', `The swan flying along the Milky Way, also called the Northern Cross. Deneb at its tail is part of the Summer Triangle.`],
  aql: ['Aquila', `The eagle, home of Altair (the Cowherd), facing Vega across the Milky Way.`],
  sco: ['Scorpius', `An S-shaped summer constellation with red Antares at its heart. In Japan it was once called the "fishhook star".`],
  sgr: ['Sagittarius', `The centaur archer. Its stars form a "Teapot", and the center of our Milky Way lies in this direction.`],
  crv: ['Corvus', `Four stars in a small trapezoid, found to the lower right of Spica in the spring southern sky.`],
  lib: ['Libra', `The scales, a modest constellation between Scorpius and Virgo.`],
  cep: ['Cepheus', `The king of ancient Ethiopia, shaped like a pentagon resembling a house with a pointed roof.`],
  ari: ['Aries', `The ram with the golden fleece, a zodiac constellation of three stars in a bent line.`],
  cru: ['Crux', `The smallest constellation, the Southern Cross, a guide to direction in the Southern Hemisphere. From Japan it appears low in spring only from the far south, such as Okinawa.`],
  cen: ['Centaurus', `The centaur, home of Rigil Kentaurus, the nearest star system to the Sun (about 4.4 light-years). Most of it is hard to see from Japan.`],
  car: ['Carina', `The keel of a ship, home of Canopus, the second-brightest star in the night sky.`],
  tra: ['Triangulum Australe', `A small triangle of three stars in the southern sky.`],
};

// ---- 星の並び（英語） ----
const AST_EN = {
  winter_tri: ['Winter Triangle', `A nearly equilateral triangle of Betelgeuse (Orion), Sirius (Canis Major) and Procyon (Canis Minor) — the first thing to look for in the winter southern sky.`],
  summer_tri: ['Summer Triangle', `A triangle of Vega (Lyra), Deneb (Cygnus) and Altair (Aquila). The Milky Way flows between Vega and Altair.`],
  spring_tri: ['Spring Triangle', `A triangle of Arcturus (Boötes), Spica (Virgo) and Denebola (Leo).`],
  autumn_sq: ['Great Square of Pegasus', `A large square of three stars of Pegasus and Alpheratz in Andromeda — the starting point for finding the autumn constellations.`],
  winter_dia: ['Winter Hexagon', `A large hexagon of six first-magnitude stars: Sirius, Rigel, Aldebaran, Capella, Pollux and Procyon.`],
  big_dipper: ['Big Dipper', `Seven stars of Ursa Major forming a ladle. Extend the line between the two stars at the end of the bowl (Dubhe and Merak) five times to find Polaris.`],
  nanto: ['Milk Dipper', `Six stars of Sagittarius forming a small ladle. In ancient China it was called the Southern Dipper, as a counterpart to the Big Dipper.`],
  spring_curve: ['Spring Arc', `Follow the curve of the Big Dipper's handle to Arcturus in Boötes, then on to Spica in Virgo — "arc to Arcturus, speed on to Spica".`],
};

// ---- 惑星（英語） ----
const PLANET_EN = {
  mercury: ['Mercury', `The planet closest to the Sun. Always near the Sun, it is seen only low in the west after sunset or in the east before dawn. It orbits the Sun in 88 days.`],
  venus: ['Venus', `After the Moon, the brightest object in the night sky — the "evening star" or "morning star". Wrapped in thick clouds, its surface is about 460 °C.`],
  mars: ['Mars', `The red planet. It orbits the Sun in about 687 days and comes close to Earth about every 26 months, when it shines brightly. Rovers explore its surface.`],
  jupiter: ['Jupiter', `The largest planet in the solar system, made mostly of gas. Binoculars show its four large Galilean moons lined up beside it.`],
  saturn: ['Saturn', `The planet with beautiful rings, visible even in a small telescope. It takes about 29 years to orbit the Sun.`],
  uranus: ['Uranus', `A blue-green planet that spins on its side. At about magnitude 6, it is barely visible to the naked eye. It orbits the Sun in about 84 years.`],
  neptune: ['Neptune', `The outermost planet, taking about 165 years to orbit the Sun. At about magnitude 8, a telescope is needed.`],
};

// ---- 探査機（英語）：名前・打ち上げ・いまの状態・説明 ----
const PROBE_EN = {
  voyager1: ['Voyager 1', 'September 1977', 'Still in contact with Earth (instruments are being switched off as power declines)', `The most distant human-made object. After studying Jupiter and Saturn, it left the heliosphere — the region filled by the solar wind — in 2012 and now travels through interstellar space. It carries the Golden Record of sounds and images from Earth.`],
  voyager2: ['Voyager 2', 'August 1977', 'Still in contact with Earth (instruments are being switched off as power declines)', `The only spacecraft to have visited all four giant planets: Jupiter, Saturn, Uranus and Neptune. It left the heliosphere in 2018 and also carries a Golden Record.`],
  pioneer10: ['Pioneer 10', 'March 1972', 'Contact was lost in 2003', `The first spacecraft to cross the asteroid belt and fly past Jupiter. It is now heading toward Aldebaran in Taurus, carrying a metal plaque with a message from humankind.`],
  pioneer11: ['Pioneer 11', 'April 1973', 'Contact was lost in 1995', `The first spacecraft to fly past Saturn. It is now heading toward the constellation Scutum and carries the same plaque as Pioneer 10.`],
  newhorizons: ['New Horizons', 'January 2006', 'Still making observations', `In 2015 it flew past Pluto and photographed its heart-shaped plain in detail. In 2019 it visited Arrokoth, a small, even more distant world.`],
  parker: ['Parker Solar Probe', 'August 2018', 'Orbiting the Sun every 88 days', `A probe that flies through the Sun's outer atmosphere, the corona. It passes within about 6.1 million km of the surface at about 190 km/s, the fastest human-made object. In the sky it always stays close to the Sun.`],
  solarorbiter: ['Solar Orbiter', 'February 2020', 'Orbiting the Sun while observing it', `A Sun-watching mission by ESA and NASA. Using Venus's gravity, it gradually tilts its orbit to photograph the Sun's poles, which are hard to see from Earth. In the sky it stays near the Sun.`],
};

// ---- 88星座（英語：学名） ----
const CON_EN = {
  And: 'Andromeda', Ant: 'Antlia', Aps: 'Apus', Aqr: 'Aquarius', Aql: 'Aquila', Ara: 'Ara', Ari: 'Aries', Aur: 'Auriga', Boo: 'Boötes', Cae: 'Caelum', Cam: 'Camelopardalis',
  Cnc: 'Cancer', CVn: 'Canes Venatici', CMa: 'Canis Major', CMi: 'Canis Minor', Cap: 'Capricornus', Car: 'Carina', Cas: 'Cassiopeia', Cen: 'Centaurus', Cep: 'Cepheus',
  Cet: 'Cetus', Cha: 'Chamaeleon', Cir: 'Circinus', Col: 'Columba', Com: 'Coma Berenices', CrA: 'Corona Australis', CrB: 'Corona Borealis', Crv: 'Corvus', Crt: 'Crater',
  Cru: 'Crux', Cyg: 'Cygnus', Del: 'Delphinus', Dor: 'Dorado', Dra: 'Draco', Equ: 'Equuleus', Eri: 'Eridanus', For: 'Fornax', Gem: 'Gemini', Gru: 'Grus', Her: 'Hercules',
  Hor: 'Horologium', Hya: 'Hydra', Hyi: 'Hydrus', Ind: 'Indus', Lac: 'Lacerta', Leo: 'Leo', LMi: 'Leo Minor', Lep: 'Lepus', Lib: 'Libra', Lup: 'Lupus', Lyn: 'Lynx',
  Lyr: 'Lyra', Men: 'Mensa', Mic: 'Microscopium', Mon: 'Monoceros', Mus: 'Musca', Nor: 'Norma', Oct: 'Octans', Oph: 'Ophiuchus', Ori: 'Orion', Pav: 'Pavo', Peg: 'Pegasus',
  Per: 'Perseus', Phe: 'Phoenix', Pic: 'Pictor', Psc: 'Pisces', PsA: 'Piscis Austrinus', Pup: 'Puppis', Pyx: 'Pyxis', Ret: 'Reticulum', Sge: 'Sagitta', Sgr: 'Sagittarius',
  Sco: 'Scorpius', Scl: 'Sculptor', Sct: 'Scutum', Ser: 'Serpens', Sex: 'Sextans', Tau: 'Taurus', Tel: 'Telescopium', Tri: 'Triangulum', TrA: 'Triangulum Australe',
  Tuc: 'Tucana', UMa: 'Ursa Major', UMi: 'Ursa Minor', Vel: 'Vela', Vir: 'Virgo', Vol: 'Volans', Vul: 'Vulpecula',
};
const conName = abbr => T((typeof CON_JA !== 'undefined' && CON_JA[abbr]) || abbr, CON_EN[abbr] || abbr);
const SEASON_EN = { 冬: 'winter', 春: 'spring', 夏: 'summer', 秋: 'autumn', 南の空: 'southern' };
const DIR8_EN = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

// ---- 日本語の名前を控えておく（英語のときも、日本語の名前で検索できるように） ----
const NAME_JA = {};
for (const s of STARS) if (s[5]) NAME_JA['star:' + s[0]] = s[5];
for (const c of CONSTELLATIONS) NAME_JA['cons:' + c.id] = c.name;
for (const a of ASTERISMS) NAME_JA['ast:' + a.id] = a.name;
for (const p of PLANETS) NAME_JA['planet:' + p.id] = p.name;
for (const p of PROBES) NAME_JA['probe:' + p.id] = p.name;

// ---- 英語のときは、データの名前と説明を英語にする ----
if (LANG === 'en') {
  for (const s of STARS) if (s[5]) s[5] = STAR_NAME_EN[s[0]] || s[5];
  for (const k of Object.keys(STAR_INFO)) STAR_INFO[k] = STAR_INFO_EN[k] || STAR_INFO[k];
  for (const c of CONSTELLATIONS) { const e = CONS_EN[c.id]; if (e) { c.name = e[0]; c.desc = e[1]; } else if (c.en) { c.name = c.en; c.desc = c.descEn; } }   // c.en は cons-lines.js で足した星座
  for (const a of ASTERISMS) { const e = AST_EN[a.id]; if (e) { a.name = e[0]; a.desc = e[1]; } }
  for (const p of PLANETS) { const e = PLANET_EN[p.id]; if (e) { p.name = e[0]; p.desc = e[1]; } }
  for (const p of PROBES) { const e = PROBE_EN[p.id]; if (e) { p.name = e[0]; p.launch = e[1]; p.status = e[2]; p.desc = e[3]; } }
  if (typeof DIR8 !== 'undefined') DIR8.splice(0, 8, ...DIR8_EN);
}

// ---- 画面（HTML）の文字（英語のときだけ書き換える） ----
function setFirstText(el, text) {
  if (!el) return;
  const n = [...el.childNodes].find(x => x.nodeType === 3 && x.textContent.trim());
  if (n) n.textContent = text; else el.prepend(text);
}
function applyStaticEnglish() {
  if (LANG !== 'en') return;
  const q = s => document.querySelector(s);
  document.title = 'Sky View (prototype)';
  q('.warn h2').innerHTML = 'Watch your<br>surroundings';
  q('.warn .sub').textContent = 'Shown every time the app starts';
  const li = [
    '<b>Stop walking</b> before you look. Do not use while walking or cycling',
    'Watch out for <b>cars, people and steps</b>. Do not use on roads or train platforms',
    'It is <b>dark underfoot</b> at night. Look from a safe place',
    '<b>Never look directly at the real Sun</b>',
    'Do not enter restricted areas or private property',
  ];
  document.querySelectorAll('.warn li span').forEach((el, i) => { if (li[i]) el.innerHTML = li[i]; });
  q('#disc').textContent = 'The author accepts no responsibility for any accident, injury or damage that occurs while using this app. Positions and information shown are approximate.';
  q('#goText').textContent = 'Please read carefully…';
  q('.warn .note').innerHTML = 'Uses your location and the phone\'s orientation (motion sensors).<br>The camera is used only when you tap “Camera”.';
  const btn = { bView: 'Display', bPause: 'Pause', bCons: 'Constellations', bArt: 'Figures', bNames: 'Star names', bCam: 'Camera', bTime: 'Time', bSet: 'Settings' };
  q('#pausedChip').textContent = 'Paused';
  for (const [id, t] of Object.entries(btn)) { const s = q(`#${id} span`); if (s) s.textContent = t; }
  q('#bSearch').setAttribute('aria-label', 'Search the sky');
  q('#seekClose').setAttribute('aria-label', 'Stop searching');
  q('#sheetClose').setAttribute('aria-label', 'Close');
  q('#ivClose').setAttribute('aria-label', 'Close');
  q('#ivHint').textContent = 'Pinch to zoom in further';
  setFirstText(q('#searchPanel .ptitle'), 'Search the sky');
  q('#searchInput').placeholder = 'Part of a name (e.g. Vega, Jupiter, Voyager, M42)';
  setFirstText(q('#timePanel .ptitle'), 'Change the time ');
  const dt = { '-1440': '−1 day', '-60': '−1 hour', '60': '+1 hour', '1440': '+1 day' };
  document.querySelectorAll('#timePanel [data-dt]').forEach(b => { b.textContent = dt[b.dataset.dt] || b.textContent; });
  q('#timeNow').textContent = 'Now';
  setFirstText(q('#setPanel .ptitle'), 'Settings');
  setFirstText(q('#setOffset').closest('label').querySelector('span'), 'Heading correction ');
  setFirstText(q('#setStab').closest('label').querySelector('span'), 'Shake reduction');
  const so = q('#setStab').options; so[0].text = 'Low (follows motion quickly)'; so[1].text = 'Medium (recommended)'; so[2].text = 'High (best for holding still)';
  setFirstText(q('#setCamFov').closest('label').querySelector('span'), 'Camera field of view ');
  setFirstText(q('#setDiag').closest('label'), ' Show sensor details (for troubleshooting)');
  setFirstText(q('#setWalk').closest('label'), ' Dim the screen while walking');
  setFirstText(q('#setCard').closest('label'), ' Show tonight’s highlights when the app opens');
  q('#setIntro').textContent = 'Show the quick guide again';
  q('#setAdjust').textContent = 'Align heading and field of view with the camera';
  q('#adjTip').textContent = '1) Match a bright star near the center using Heading, then 2) a star near the edge using FOV. If you know where north is, point the phone at the northern horizon and tap the button below. Tap a bright star, planet or the Moon and choose "Align heading with this" to align without relying on the compass';
  q('#adjNorth').textContent = 'I am facing north now (set this as north)';
  q('#adjStarGo').textContent = 'Align'; q('#adjStarX').setAttribute('aria-label', 'Cancel');
  q('#adjOffLab').textContent = 'Head.'; q('#adjFovLab').textContent = 'FOV';
  q('#adjReset').textContent = 'Reset heading'; q('#adjDone').textContent = 'Done';
  q('#bTonight').setAttribute('aria-label', 'Highlights');
  q('#bShot').setAttribute('aria-label', 'Save the screen as an image');
  const tabs = { tonight: 'Tonight', events: 'Coming up', iss: 'ISS', comet: 'Comets', log: 'My log' };
  document.querySelectorAll('#tonightPanel [data-tab]').forEach(b => { b.textContent = tabs[b.dataset.tab]; });
  q('#tcTitle').textContent = 'Tonight’s highlights';
  q('#tcMore').textContent = 'More (upcoming events · my log)';
  q('#tcClose').setAttribute('aria-label', 'Close');
  q('#introSkip').textContent = 'Skip';
  q('#walkTitle').textContent = 'You seem to be walking';
  q('#walkText').innerHTML = 'Please stop before you look.<br>The screen returns when you stand still';
  q('.credits summary').textContent = 'Sources & licenses';
  q('.credits ul').innerHTML = [
    '<li><b>Star data</b>: HYG Database v4.1 (David Nash) <a href="https://github.com/astronexus/HYG-Database" target="_blank" rel="noopener">source</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. The processed data in this app is also CC BY-SA 4.0.</li>',
    '<li><b>Nebula & galaxy positions and sizes</b>: OpenNGC (Mattia Verga) <a href="https://github.com/mattiaverga/OpenNGC" target="_blank" rel="noopener">source</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a></li>',
    '<li><b>Nebula & galaxy images when zoomed</b>: Pan-STARRS1 (PS1 Science Consortium / MAST, STScI); southern sky and bright nebulae from the Digitized Sky Survey (STScI/NASA, <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener">CC BY-NC-SA</a>, non-commercial only). Cutouts via CDS hips2fits</li>',
    '<li><b>Spacecraft positions</b>: computed from NASA/JPL Horizons System data (<a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">ssd.jpl.nasa.gov/horizons</a>)</li>',
    '<li><b>International Space Station (ISS)</b>: orbit data from CelesTrak (<a href="https://celestrak.org/" target="_blank" rel="noopener">celestrak.org</a>), downloaded only when you ask for it under Highlights → ISS. Position computed with SGP4 (published formulas, Spacetrack Report No. 3 and later)</li>',
    '<li><b>Comets</b>: orbital elements from the IAU Minor Planet Center (<a href="https://www.minorplanetcenter.net/" target="_blank" rel="noopener">minorplanetcenter.net</a>), bundled with the app as of its release; the latest data is downloaded only when you tap Update under Highlights → Comets (or, if “Update automatically when online” is on, when the app opens or comes back online and the data is more than a day old). This research has made use of data provided by the International Astronomical Union\'s Minor Planet Center. Positions are two-body orbits (universal variables); brightness is a rough prediction from the magnitude parameters in the data</li>',
    '<li><b>Constellation figures</b>: the “modern” illustrations from Stellarium (by Stellarium’s team, <a href="https://github.com/Stellarium/stellarium/tree/master/skycultures/modern" target="_blank" rel="noopener">source</a>) under the <a href="https://artlibre.org/licence/lal/en/" target="_blank" rel="noopener">Free Art License 1.3</a>. Modified for display: rotated, scaled and warped to fit the stars, tinted blue and shown half-transparent (the image files themselves are unchanged). The anchor data that fits each figure to the stars is also by Stellarium’s team (<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>), with star positions replaced by the star data above</li>',
    '<li><b>Constellation lines</b>: the 30 main constellations are original to this app; the other 58 use Stellarium’s “modern” constellation lines (by Stellarium’s team, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>), drawn between stars from the star data above (the adapted data is also CC BY-SA 4.0)</li>',
    '<li><b>Planet positions</b>: computed from JPL approximate orbital elements (E. M. Standish)</li>',
    '<li><b>Magnetic declination (heading correction)</b>: computed from the World Magnetic Model 2025 (NOAA NCEI / British Geological Survey, <a href="https://www.ncei.noaa.gov/products/world-magnetic-model" target="_blank" rel="noopener">source</a>)</li>',
    '<li><b>Eclipses and lunar conjunctions</b>: computed from the lunar theory in J. Meeus, Astronomical Algorithms (main terms). Times are approximate</li>',
    '<li><b>Jupiter’s moons and Saturn’s rings</b>: computed with the simplified method in J. Meeus, Astronomical Algorithms, and the IAU rotation-axis directions</li>',
    '<li><b>Atmospheric refraction near the horizon</b>: corrected with Sæmundsson’s formula (assuming 10 °C and 1 atm)</li>',
    '<li><b>Descriptions & diagrams</b>: original to this app (written from general knowledge; figures are approximate)</li>',
    '<li><b>Constellation myths & legends</b>: summarized for this app from commonly told stories; versions differ by region and author</li>',
    '<li><b>Japanese star names and folklore</b>: compiled for this app from general knowledge of traditional names; names and stories vary by region</li>',
    '<li><b>Photos</b>: reduced-size images from Wikimedia Commons</li>',
  ].join('');
  q('#copyr span').textContent = 'The program, screens, descriptions, diagrams and Japanese-name texts of this app are copyright tenfivetwo. Bundled data and photos remain under the terms of their own authors (see "Sources & licenses").';
}

applyStaticEnglish();
