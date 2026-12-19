'use strict';
// 今夜の見どころ・これからの天文現象・見たものの記録・はじめての案内（app.js のあとに読み込む）
// 計算はすべてこのスマホの中で行う（ネットを使うのは、ISS と彗星の軌道データを取ってくるときだけ：iss.js・comets.js）。時刻・方角は目安

// ---- 月（くわしい式：Meeus『Astronomical Algorithms』47章の主な項。誤差は約0.01°） ----
// 天文現象（月食・日食・接近）を探すのに使う。黄経・黄緯は J2000 の分点にそろえる（惑星の位置と比べるため）
function moonPrecise(jd) {
  const T = (jd - 2451545) / 36525, r = D2R;
  const Lp = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T;
  const Mp = 134.9633964 + 477198.8675055 * T, F = 93.2720950 + 483202.0175233 * T, E = 1 - 0.002516 * T;
  const A1 = 119.75 + 131.849 * T, A2 = 53.09 + 479264.290 * T, A3 = 313.45 + 481266.484 * T;
  const s = x => Math.sin(x * r), c = x => Math.cos(x * r);
  // [D, M, M', F の係数, 黄経(1e-6度), 距離(1e-3 km)]
  const LR = [[0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968], [0, 0, 2, 0, 213618, -569925],
    [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149], [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733],
    [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743], [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321],
    [0, 0, 1, 2, -12528, 0], [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210], [4, 0, -2, 0, 8548, -21636],
    [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824], [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
    [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403], [0, 1, -2, 0, -2689, -7003], [2, 0, -1, 2, -2602, 0],
    [2, -1, -2, 0, 2390, 10056], [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884]];
  // [D, M, M', F の係数, 黄緯(1e-6度)]
  const B = [[0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271],
    [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324], [2, 0, 1, 1, 4200],
    [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463], [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870], [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794]];
  let sl = 0, sr = 0, sb = 0;
  for (const [d, m, mp, f, l, dr] of LR) {
    const a = d * D + m * M + mp * Mp + f * F, e = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1;
    sl += l * e * s(a); sr += dr * e * c(a);
  }
  for (const [d, m, mp, f, b] of B) { const e = Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1; sb += b * e * s(d * D + m * M + mp * Mp + f * F); }
  sl += 3958 * s(A1) + 1962 * s(Lp - F) + 318 * s(A2);
  sb += -2235 * s(Lp) + 382 * s(A3) + 175 * s(A1 - F) + 175 * s(A1 + F) + 127 * s(Lp - Mp) - 115 * s(Lp + Mp);
  const lam = Lp + sl / 1e6 - 1.3969713 * T, bet = sb / 1e6, dist = 385000.56 + sr / 1000;
  return { lam: ((lam % 360) + 360) % 360, bet, dist, vec: eclToEq(lam, bet, 23.4392911) };
}
// 太陽（J2000 の分点にそろえる）と距離（au）
function sunPrecise(jd) {
  const n = jd - 2451545, T = n / 36525, g = (357.528 + 0.9856003 * n) * D2R;
  const lam = 280.460 + 0.9856474 * n + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g) - 1.3969713 * T;
  return { lam: ((lam % 360) + 360) % 360, vec: eclToEq(lam, 0, 23.4392911), au: 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g) };
}
const sepDeg = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) * R2D;
const jdOf = date => julianDay(date), dateOf = jd => new Date((jd - 2440587.5) * 86400000);
// その時刻・その場所での高さ（度）。v は赤道座標の単位ベクトル
// （J2000 の向き → 歳差でその日の向き → 地平の向き。画面の星と同じ計算）
const enuM = jd => mulMM(eqToEnuMatrix(gmstDeg(jd) + st.lon, st.lat), precessionMatrix(jd));
function altAt(v, jd) { return azAlt(mulMV(enuM(jd), v)).alt; }
function azAltAt(v, jd) { return azAlt(mulMV(enuM(jd), v)); }
const sunAlt = jd => altAt(sunPrecise(jd).vec, jd);
function planetVec(id, jd) { const e = helioPos('earth', jd); return geoFromHelio(helioPos(id, jd), e).vec; }
// 地表（この場所）から見た月の向き（地球の中心から見るのと最大約1°ちがう）
function moonTopo(jd) {
  const m = moonPrecise(jd), th = (gmstDeg(jd) + st.lon) * D2R, la = st.lat * D2R, R = 6378.14;
  // 観測地の位置はその日の向きで出るので、月（J2000）にそろえる
  const o = mulMV(transpose(precessionMatrix(jd)), [R * Math.cos(la) * Math.cos(th), R * Math.cos(la) * Math.sin(th), R * Math.sin(la) * 0.99665]);
  const p = [m.vec[0] * m.dist - o[0], m.vec[1] * m.dist - o[1], m.vec[2] * m.dist - o[2]], d = Math.hypot(...p);
  return { vec: [p[0] / d, p[1] / d, p[2] / d], dist: d };
}
// 月の満ち欠けの角度（0 = 新月、180 = 満月）
const elong = jd => ((moonPrecise(jd).lam - sunPrecise(jd).lam) % 360 + 360) % 360;
// f(jd) が 0 をまたぐ時刻を二分法で求める
function bisect(f, a, b) { let fa = f(a); for (let i = 0; i < 40; i++) { const m = (a + b) / 2, fm = f(m); if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m; } return (a + b) / 2; }
// 区間 [a, b] で f が最小になる時刻（細かく区切って探す）
function minimize(f, a, b, step) { let best = a, bv = Infinity; for (let t = a; t <= b; t += step) { const v = f(t); if (v < bv) { bv = v; best = t; } } return { t: best, v: bv }; }
// 夜（太陽の高さ −10°以下）で、ねらう天体がいちばん高くなる時刻（around の前後 hours 時間の中）。見えなければ null
function bestNight(vecFn, aroundJd, hours = 12, minAlt = 8) {
  let best = null, bestAlt = minAlt;
  for (let t = aroundJd - hours / 24; t <= aroundJd + hours / 24; t += 1 / 48) {
    if (sunAlt(t) > -10) continue;
    const a = altAt(vecFn(t), t); if (a > bestAlt) { bestAlt = a; best = t; }
  }
  return best;
}

const PLANET_LIST = ['mercury', 'venus', 'mars', 'jupiter', 'saturn'];
const PLANET_NAME = id => (planetById[id] || {}).name || id;
const fmtDay = d => LANG === 'en' ? d.toLocaleDateString('en', { month: 'short', day: 'numeric', weekday: 'short' }) : `${d.getMonth() + 1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）`;
const fmtHM = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// ---- これからの天文現象 ----
// 流星群の一覧は showers.js
// 極大の夜（翌日2時）の月明かり
function showerMoonText(late) {
  const illum = (1 - Math.cos(elong(late) * D2R)) / 2, mAlt = altAt(moonPrecise(late).vec, late);
  return illum < 0.3 || mAlt < 0 ? T('月明かりは少なめ', 'little moonlight') : T(`月明かりあり（${Math.round(illum * 100)}%）`, `moonlit (${Math.round(illum * 100)}%)`);
}
// 流星群の説明（app.js の showInfo から呼ぶ）。date は表示している日時
function showerInfo(id, date) {
  const s = showerById[id], w = showerWindow(s, date), md = a => LANG === 'en' ? new Date(2001, a[0] - 1, a[1]).toLocaleDateString('en', { month: 'short', day: 'numeric' }) : `${a[0]}/${a[1]}`;
  const ymd = d => LANG === 'en' ? d.toLocaleDateString('en', { year: 'numeric', month: 'short', day: 'numeric' }) : `${d.getFullYear()}年${d.getMonth() + 1}/${d.getDate()}`;
  const days = Math.round((new Date(w.peak.getFullYear(), w.peak.getMonth(), w.peak.getDate()) - new Date(date.getFullYear(), date.getMonth(), date.getDate())) / 86400000);
  const lines = [];
  lines.push(T(`見られる期間 ${md(s.from)}〜${md(s.to)}ごろ・極大 ${md(s.peak)}ごろ`, `Active ${md(s.from)}–${md(s.to)} · peak around ${md(s.peak)}`));
  if (w.active) lines.push(days > 0 ? T(`<b>いま出ている時期です</b>（極大まであと${days}日）`, `<b>Active now</b> (${days} day${days > 1 ? 's' : ''} to peak)`)
    : days === 0 ? T('<b>今夜が極大ごろです</b>', '<b>Peak is around tonight</b>') : T(`<b>いま出ている時期です</b>（極大から${-days}日すぎ）`, `<b>Active now</b> (${-days} day${-days > 1 ? 's' : ''} after peak)`));
  else lines.push(T(`次の極大は ${ymd(w.peak)}ごろ（あと${days}日）`, `Next peak around ${ymd(w.peak)} (in ${days} days)`));
  const late = jdOf(new Date(w.peak.getFullYear(), w.peak.getMonth(), w.peak.getDate() + 1, 2, 0));
  lines.push(T(`${w.peak.getFullYear()}年の極大の夜：${showerMoonText(late)}`, `Peak night ${w.peak.getFullYear()}: ${showerMoonText(late)}`));
  lines.push(T(`1時間に見える数の目安：多いときで約${s.zhr}個（暗い空での理想の数。実際はその半分〜数分の一）`, `Hourly rate: up to about ${s.zhr} at best (ideal dark-sky figure; you will usually see a half to a few times fewer)`));
  // 放射点がいつ昇るか（表示している日時からの24時間で）
  const jd0 = jdOf(date), alt = t => altAt(s.v, t);
  let rise = null, hi = -90, lo = 90;
  for (let t = jd0; t <= jd0 + 1; t += 1 / 96) { const a = alt(t); hi = Math.max(hi, a); lo = Math.min(lo, a); if (rise == null && t > jd0 && alt(t - 1 / 96) < 0 && a >= 0) rise = bisect(alt, t - 1 / 96, t); }
  const nowAlt = alt(jd0);
  lines.push(hi < 0 ? T('放射点：この場所からは地平線の上に昇りません', 'Radiant: never rises from here')
    : lo > 0 ? T('放射点：この場所では一日じゅう沈みません', 'Radiant: never sets from here')
    : nowAlt >= 0 ? T('放射点：いま地平線の上にあります', 'Radiant: above the horizon now')
    : rise ? T(`放射点が昇るのは ${fmtHM(dateOf(rise))}ごろ`, `Radiant rises around ${fmtHM(dateOf(rise))}`) : '');
  lines.push(T(`母天体（ちりのもと）：${s.parent[0]}`, `Parent body: ${s.parent[1]}`));
  return {
    kind: T('流星群', 'Meteor shower') + (s.big ? T('・三大流星群のひとつ', ' · one of the big three') : ''),
    title: T(s.ja, s.en),
    meta: lines.filter(Boolean).join('<br>'),
    text: T(s.dja + '流れ星は放射点から四方に、空のどこにでも流れます。放射点だけを見つめず、街明かりの少ない場所で空全体をながめましょう。目が暗さに慣れるまで15分ほどかかります。',
      s.den + ' Meteors fly out from the radiant in every direction and can appear anywhere in the sky. Do not stare at the radiant: find a dark spot and watch the whole sky. Your eyes need about 15 minutes to adapt to the dark.'),
  };
}
let EV_CACHE = null;
function computeEvents(days = 120) {
  const key = `${st.lat.toFixed(1)},${st.lon.toFixed(1)}`, now = Date.now();
  if (EV_CACHE && EV_CACHE.key === key && now - EV_CACHE.at < 3600000) return EV_CACHE.list;
  const j0 = jdOf(new Date(now)), j1 = j0 + days, out = [];
  const push = (jd, viewJd, kind, title, text, target) => { if (jd >= j0 - 0.5 && jd <= j1) out.push({ jd, viewJd: viewJd ?? jd, kind, title, text, target }); };

  // 新月・満月と、月食・日食
  const wrap = x => ((x + 540) % 360) - 180;
  for (let t = j0 - 1; t < j1; t += 1) {
    for (const [goal, isFull] of [[180, true], [0, false]]) {
      const f = jd => wrap(elong(jd) - goal);
      const a = f(t), b = f(t + 1);
      if (a < 0 && b >= 0 && b - a < 90) {
        const jd = bisect(f, t, t + 1);
        if (isFull) {
          const view = bestNight(j => moonPrecise(j).vec, jd, 12, 5);
          push(jd, view, 'moon', T('満月', 'Full Moon'), T(`${fmtHM(dateOf(jd))}ごろ`, `around ${fmtHM(dateOf(jd))}`), { kind: 'moon', id: 'moon' });
          lunarEclipse(jd, push);
        } else {
          push(jd, null, 'moon', T('新月', 'New Moon'), T('月明かりがなく、星を見るのによい夜です', 'No moonlight — a good night for stars'), null);
          solarEclipse(jd, push);
        }
      }
    }
  }
  // 月と惑星・明るい星の接近（4°以内）、惑星どうし（2°以内）
  const STARS4 = ['tau_a', 'leo_a', 'vir_a', 'sco_a', 'gem_b'];   // 月の通り道の近くの1等星
  const pairs = [];
  for (const p of PLANET_LIST) if (p !== 'mercury') pairs.push(['moon', p, 4]);
  for (const id of STARS4) if (starById[id]) pairs.push(['moon', 'star:' + id, 2.5]);
  if (deepById.M45) pairs.push(['moon', 'deep:M45', 2.5]);
  for (let i = 0; i < PLANET_LIST.length; i++) for (let k = i + 1; k < PLANET_LIST.length; k++) pairs.push([PLANET_LIST[i], PLANET_LIST[k], 2]);
  const vecOf = (id, jd) => id === 'moon' ? moonPrecise(jd).vec : id.startsWith('star:') ? starById[id.slice(5)].v : id.startsWith('deep:') ? deepById[id.slice(5)].v : planetVec(id, jd);
  const nameOf = id => id === 'moon' ? T('月', 'the Moon') : id.startsWith('star:') ? starById[id.slice(5)].name : id.startsWith('deep:') ? deepById[id.slice(5)].name : PLANET_NAME(id);
  const targetOf = id => id === 'moon' ? { kind: 'moon', id: 'moon' } : id.startsWith('star:') ? { kind: 'star', id: id.slice(5) } : id.startsWith('deep:') ? { kind: 'deep', id: id.slice(5) } : { kind: 'planet', id };
  for (const [a, b, lim] of pairs) {
    const step = a === 'moon' ? 1 / 12 : 1;
    let prev2 = Infinity, prev = Infinity;
    for (let t = j0; t < j1; t += step) {
      const s = sepDeg(vecOf(a, t), vecOf(b, t));
      if (prev < prev2 && prev <= s && prev < lim) {
        const m = minimize(x => sepDeg(vecOf(a, x), vecOf(b, x)), t - 2 * step, t, step / 24);
        const view = bestNight(x => vecOf(a, x), m.t, a === 'moon' ? 10 : 36, 8);
        if (view != null) {
          const sv = sepDeg(vecOf(a, view), vecOf(b, view));
          // 太陽に近すぎる（夕方・明け方の低い空でも見つけにくい）ものは入れない
          // 見ごろの時刻にはなれてしまった（月は1時間に約0.5°動く）ものも入れない
          if (sepDeg(vecOf(a, view), sunPrecise(view).vec) > 18 && sv < lim + 1)
            push(m.t, view, 'conj', T(`${nameOf(a)}と${nameOf(b)}が接近`, `${nameOf(a)} near ${nameOf(b)}`.replace(/^the/, 'The')),
              T(`見ごろ ${fmtHM(dateOf(view))}ごろ・間は約${sv.toFixed(1)}°（指${Math.max(1, Math.round(sv / 1.5))}本分）`, `Best around ${fmtHM(dateOf(view))} · about ${sv.toFixed(1)}° apart`), targetOf(b === 'moon' ? a : a === 'moon' ? b : a));
        }
      }
      prev2 = prev; prev = s;
    }
  }
  // 衝（火星・木星・土星がいちばん見やすい時期）と、金星・水星の最大離角
  for (const id of ['mars', 'jupiter', 'saturn', 'venus', 'mercury']) {
    const e = jd => sepDeg(planetVec(id, jd), sunPrecise(jd).vec);
    let p2 = 0, p1 = 0;
    for (let t = j0 - 2; t < j1; t += 1) {
      const v = e(t);
      if (p1 > p2 && p1 >= v) {
        const m = minimize(x => -e(x), t - 2, t, 1 / 24), jd = m.t, el = -m.v;
        const east = wrap(eclLam(planetVec(id, jd)) - sunPrecise(jd).lam) > 0;
        if (['mars', 'jupiter', 'saturn'].includes(id) && el > 170) {
          push(jd, bestNight(x => planetVec(id, x), jd, 12, 10), 'planet', T(`${PLANET_NAME(id)}が衝`, `${PLANET_NAME(id)} at opposition`), T('一晩じゅう見えて、いちばん明るく大きく見える時期です', 'Up all night and at its brightest'), { kind: 'planet', id });
        } else if ((id === 'venus' && el > 40) || (id === 'mercury' && el > 17)) {
          push(jd, bestNight(x => planetVec(id, x), jd, 14, 3), 'planet', T(`${PLANET_NAME(id)}が最大離角（${east ? '夕方の西の空' : '明け方の東の空'}）`, `${PLANET_NAME(id)} at greatest elongation (${east ? 'evening, west' : 'morning, east'})`),
            T(`太陽から約${Math.round(el)}°はなれて、見つけやすい時期です`, `About ${Math.round(el)}° from the Sun — easiest to spot`), { kind: 'planet', id });
        }
      }
      p2 = p1; p1 = v;
    }
  }
  // 流星群
  const y0 = dateOf(j0).getFullYear();
  for (const y of [y0, y0 + 1]) for (const s of SHOWERS) {
    const peak = new Date(y, s.peak[0] - 1, s.peak[1], 23, 0), jd = jdOf(peak);
    if (jd < j0 - 1 || jd > j1) continue;
    const late = jdOf(new Date(y, s.peak[0] - 1, s.peak[1] + 1, 2, 0)), moonTxt = showerMoonText(late);
    push(jd, late, 'meteor', T(`${s.ja}（極大ごろ）`, `${s.en} (near peak)`),
      T(`${s.big ? '三大流星群のひとつ。' : ''}夜半から明け方が見ごろ・${moonTxt}。空全体をながめます`, `${s.big ? 'One of the big three. ' : ''}Best after midnight · ${moonTxt}. Watch the whole sky`), { kind: 'shower', id: s.id });
  }
  out.sort((a, b) => a.jd - b.jd);
  EV_CACHE = { key, at: now, list: out };
  return out;
}
function eclLam(v) { const e = 23.4392911 * D2R; const y = v[1] * Math.cos(e) + v[2] * Math.sin(e); return ((Math.atan2(y, v[0]) * R2D) + 360) % 360; }

// 月食：満月のころ、月が地球の影（本影）にかかるか。地球のどこかで起きて、ここで月が出ている間に見られるもの
function lunarEclipse(jdFull, push) {
  const geo = jd => { const m = moonPrecise(jd), s = sunPrecise(jd); const anti = [-s.vec[0], -s.vec[1], -s.vec[2]];
    const pm = Math.asin(6378.14 / m.dist) * R2D, ss = 0.2666 / s.au, ps = 0.002443 / s.au, sm = Math.asin(1737.4 / m.dist) * R2D;
    return { sep: sepDeg(m.vec, anti), umb: 1.02 * (pm - ss + ps), sm, vec: m.vec }; };
  const mn = minimize(jd => geo(jd).sep, jdFull - 0.25, jdFull + 0.25, 1 / 1440), g = geo(mn.t);
  if (g.sep >= g.umb + g.sm) return;   // 本影にかからない（半影月食は暗くならないので出さない）
  const total = g.sep < g.umb - g.sm, mag = (g.umb + g.sm - g.sep) / (2 * g.sm);
  // 本影に入っている時間（欠け始め〜終わり）
  const inside = jd => { const x = geo(jd); return x.umb + x.sm - x.sep; };
  const t1 = bisect(inside, mn.t - 0.2, mn.t), t2 = bisect(x => -inside(x), mn.t, mn.t + 0.2);
  let up = 0; for (let t = t1; t <= t2; t += 1 / 288) if (altAt(geo(t).vec, t) > 0) up++;
  if (!up) return;
  const allUp = altAt(geo(t1).vec, t1) > 0 && altAt(geo(t2).vec, t2) > 0;
  push(mn.t, mn.t, 'eclipse', total ? T('皆既月食', 'Total lunar eclipse') : T(`部分月食（最大で約${Math.round(Math.min(mag, 1) * 100)}%欠ける）`, `Partial lunar eclipse (up to ${Math.round(Math.min(mag, 1) * 100)}%)`),
    T(`欠け始め ${fmtHM(dateOf(t1))}・最大 ${fmtHM(dateOf(mn.t))}・終わり ${fmtHM(dateOf(t2))}${allUp ? '' : '（月が地平線の下の時間もある）'}。肉眼で見られます`, `Begins ${fmtHM(dateOf(t1))} · max ${fmtHM(dateOf(mn.t))} · ends ${fmtHM(dateOf(t2))}${allUp ? '' : ' (Moon partly below the horizon)'}. Safe to watch with the naked eye`), { kind: 'moon', id: 'moon' });
}
// 日食：新月のころ、この場所から見て太陽が月に隠されるか（地表から見た月の位置で調べる）
function solarEclipse(jdNew, push) {
  if (Math.abs(moonPrecise(jdNew).bet) > 1.6) return;
  const f = jd => { const m = moonTopo(jd), s = sunPrecise(jd); const sm = Math.asin(1737.4 / m.dist) * R2D, ss = 0.2666 / s.au; return { sep: sepDeg(m.vec, s.vec), sm, ss }; };
  const mn = minimize(jd => f(jd).sep, jdNew - 0.3, jdNew + 0.3, 1 / 720);
  const g = f(mn.t); if (g.sep >= g.sm + g.ss) return;
  const inside = jd => { const x = f(jd); return x.sm + x.ss - x.sep; };
  const t1 = bisect(inside, mn.t - 0.15, mn.t), t2 = bisect(x => -inside(x), mn.t, mn.t + 0.15);
  let up = 0; for (let t = t1; t <= t2; t += 1 / 288) if (sunAlt(t) > 0) up++;
  if (!up) return;
  const mag = (g.sm + g.ss - g.sep) / (2 * g.ss);
  const kind = g.sep < g.sm - g.ss ? T('皆既日食', 'Total solar eclipse') : g.sep < g.ss - g.sm ? T('金環日食', 'Annular solar eclipse') : T(`部分日食（最大で約${Math.round(mag * 100)}%欠ける）`, `Partial solar eclipse (up to ${Math.round(mag * 100)}%)`);
  push(mn.t, mn.t, 'eclipse', kind,
    T(`欠け始め ${fmtHM(dateOf(t1))}・最大 ${fmtHM(dateOf(mn.t))}・終わり ${fmtHM(dateOf(t2))}（時刻は数分ずれることがあります）。必ず日食グラスで見てください。肉眼や望遠鏡・このアプリのカメラで太陽を直接見てはいけません`,
      `Begins ${fmtHM(dateOf(t1))} · max ${fmtHM(dateOf(mn.t))} · ends ${fmtHM(dateOf(t2))} (times may be off by a few minutes). Use proper eclipse glasses only — never look at the Sun directly or through a camera or telescope`), { kind: 'sun', id: 'sun' });
}

// ---- 今夜の見どころ ----
const SHOWCASE_DEEP = ['M45', 'M42', 'M31', 'M44', 'NGC869', 'C41', 'M13', 'M8', 'M7', 'M22', 'M11', 'M57', 'M27', 'M35', 'M81', 'M51', 'NGC5139', 'NGC104', 'LMC', 'NGC3372', 'NGC4755', 'IC2602', 'M6', 'M4', 'M33', 'NGC7000'];
const SHOWCASE_CONS = ['ori', 'sco', 'cyg', 'leo', 'cas', 'uma', 'tau', 'gem', 'lyr', 'sgr', 'peg', 'boo', 'vir', 'cma', 'aql', 'cru', 'cen', 'and', 'per', 'aur'];
function tonightTime() {
  const j = jdOf(new Date());
  if (sunAlt(j) < -10) return { jd: j, now: true };
  for (let t = j; t < j + 1; t += 1 / 144) if (sunAlt(t) < -12) return { jd: t + 1 / 48, now: false };
  return { jd: j, now: true };   // 白夜など
}
function computeTonight() {
  const { jd, now } = tonightTime(), items = [];
  const where = v => { const { az, alt } = azAltAt(v, jd); return { az, alt, txt: T(`${dirName(az)}の空・高さ${Math.round(alt)}°`, `${dirName(az)} · alt ${Math.round(alt)}°`) }; };
  // 月
  const m = moonPrecise(jd), mw = where(m.vec), ph = elong(jd), illum = (1 - Math.cos(ph * D2R)) / 2;
  if (mw.alt > 5) items.push({ score: 90, target: { kind: 'moon', id: 'moon' }, name: T(`月（${moonPhaseName(ph)}）`, `The Moon (${moonPhaseName(ph)})`), text: (illum > 0.85 ? T('明るいので、暗い星や星雲は見えにくい夜です。', 'Bright moonlight washes out faint stars tonight. ') : illum < 0.6 && illum > 0.05 ? T('欠けぎわのクレーターが、双眼鏡でよく見えます。', 'Craters along the edge of light look great in binoculars. ') : '') + mw.txt });
  // 惑星
  const PB = { venus: 100, jupiter: 95, mars: 80, saturn: 75, mercury: 60 };
  for (const id of PLANET_LIST) {
    const v = planetVec(id, jd), w = where(v);
    if (w.alt > (id === 'mercury' || id === 'venus' ? 3 : 10) && sepDeg(v, sunPrecise(jd).vec) > 12)
      items.push({ score: PB[id], target: { kind: 'planet', id }, name: PLANET_NAME(id), text: { venus: T('とても明るく光る星。', 'Shining very brightly. '), jupiter: T('明るく光る星。双眼鏡で4つの衛星が見えることも。', 'Bright; binoculars may show its four moons. '), mars: T('赤っぽく光る星。', 'A reddish point of light. '), saturn: T('少し黄色っぽい星。望遠鏡なら環が見えます。', 'Yellowish; a small telescope shows the rings. '), mercury: T('見られる機会の少ない惑星。低い空を探してみて。', 'A rare chance — look low in the sky. ') }[id] + w.txt });
  }
  // 月と惑星の接近（今夜）
  for (const id of PLANET_LIST) { const s = sepDeg(m.vec, planetVec(id, jd)); if (s < 5 && mw.alt > 5) items.push({ score: 99, target: { kind: 'planet', id }, name: T(`月と${PLANET_NAME(id)}が接近`, `The Moon near ${PLANET_NAME(id)}`), text: T(`間は約${s.toFixed(1)}°。並んだ姿をながめてみて。`, `About ${s.toFixed(1)}° apart. `) + mw.txt }); }
  // 星雲・星団（高く上がっているもの）
  const dark = illum < 0.5 || mw.alt < 0;
  const deeps = SHOWCASE_DEEP.map(id => deepById[id]).filter(Boolean).map(o => ({ o, w: where(o.v) })).filter(x => x.w.alt > 30).sort((a, b) => SHOWCASE_DEEP.indexOf(a.o.id) - SHOWCASE_DEEP.indexOf(b.o.id)).slice(0, 2);
  deeps.forEach((x, i) => items.push({ score: 70 - i * 5 + (dark ? 10 : 0), target: { kind: 'deep', id: x.o.id }, name: x.o.name, text: T('2本指で広げると、写真で形が見えます。', 'Pinch to zoom in and see it in a photo. ') + x.w.txt }));
  // 星座（いちばん高いもの）
  const cons = SHOWCASE_CONS.map(id => consById[id]).filter(Boolean).map(c => ({ c, w: where(c.v) })).filter(x => x.w.alt > 25).sort((a, b) => b.w.alt - a.w.alt)[0];
  if (cons) items.push({ score: 50, target: { kind: 'cons', id: cons.c.id }, name: cons.c.name, text: T('今夜いちばん高く上がっている星座のひとつ。', 'One of the highest constellations tonight. ') + cons.w.txt });
  // ISS の見える通過（これから12時間）
  const ps = issPasses().find(p => p.t1 < jdOf(new Date()) + 0.5 && p.topAlt >= 20);
  if (ps) items.push({ score: 98, target: { kind: 'iss', id: 'iss' }, pass: ps, name: T(`ISS（国際宇宙ステーション）が通過 ${fmtHM(dateOf(ps.t1))}`, `ISS pass at ${fmtHM(dateOf(ps.t1))}`), text: issPassText(ps) });
  // 彗星（予想8等より明るく、空の暗い時間に高さ10°より上・太陽から20°より離れているもの）
  for (const c of brightComets(jd, 8)) {
    const g = cometGeo(c, jd), w = where(g.vec);
    if (w.alt > 10 && sepDeg(g.vec, sunPrecise(jd).vec) > 20) items.push({ score: 97 - g.mag, target: { kind: 'comet', id: c.id }, name: T(c.ja, c.en), text: T(`彗星。予想 約${g.mag.toFixed(1)}等（${cometSeeText(g.mag)}）。`, `A comet, predicted about ${g.mag.toFixed(1)} mag (${cometSeeText(g.mag)}). `) + w.txt });
  }
  items.sort((a, b) => b.score - a.score);
  // 同じ天体が2回出ないように（接近と惑星）
  const seen = new Set(), list = [];
  for (const it of items) { const k = it.target.kind + ':' + it.target.id; if (seen.has(k) && !it.name.includes(T('接近', 'near'))) continue; seen.add(k); list.push(it); }
  return { jd, now, list: list.slice(0, 6) };
}

// ---- 見たものの記録（このスマホの中だけに残す） ----
const LOG_KEY = 'hoshizora.log';
let LOG = {};
try { LOG = JSON.parse(localStorage.getItem(LOG_KEY) || '{}') || {}; } catch (e) { LOG = {}; }
const saveLog = () => { try { localStorage.setItem(LOG_KEY, JSON.stringify(LOG)); } catch (e) { toast(T('記録を保存できませんでした', 'Could not save your log')); } };
const LOGGABLE = ['star', 'planet', 'moon', 'deep', 'cons', 'ast', 'iss', 'comet'];
function nameForHit(h) {
  switch (h.kind) {
    case 'star': return starById[h.id]?.name || h.id; case 'planet': return PLANET_NAME(h.id); case 'moon': return T('月', 'Moon');
    case 'iss': return T('国際宇宙ステーション（ISS）', 'International Space Station (ISS)');
    case 'comet': return cometById[h.id] ? T(cometById[h.id].ja, cometById[h.id].en) : T(`彗星 ${cometIdName(h.id)}`, `Comet ${cometIdName(h.id)}`);
    case 'deep': return deepById[h.id]?.name || h.id; case 'cons': return consById[h.id]?.name || h.id; case 'ast': return astById[h.id]?.name || h.id;
  }
  return h.id;
}
function onSheetShown(hit) {
  const b = $('sheetSeen'); if (!b) return;
  if (!LOGGABLE.includes(hit.kind)) { b.classList.add('hide'); return; }
  b.classList.remove('hide'); updateSeenBtn(hit);
}
function updateSeenBtn(hit) {
  const b = $('sheetSeen'), r = LOG[hit.kind + ':' + hit.id];
  b.classList.toggle('on', !!r);
  b.textContent = r ? T(`✓ 見た（${fmtDay(new Date(r.t))}）`, `✓ Seen (${fmtDay(new Date(r.t))})`) : T('☆ 見た！と記録する', '☆ Mark as seen');
}
$('sheetSeen').addEventListener('click', () => {
  const h = st.selected; if (!h) return;
  const k = h.kind + ':' + h.id;
  if (LOG[k]) { if (!confirm(T('この記録を消しますか？', 'Remove this from your log?'))) return; delete LOG[k]; }
  else { LOG[k] = { t: new Date().toISOString(), lat: +st.lat.toFixed(2), lon: +st.lon.toFixed(2) }; if (navigator.vibrate) navigator.vibrate(30); }
  saveLog(); updateSeenBtn(h); if (tab === 'log') renderTab();
});

// ---- 画面（右上の「見どころ」ボタンと、3つの見出しのパネル） ----
let tab = 'tonight';
function openHighlights(which) {
  const open = $('tonightPanel').classList.contains('hide') || which;
  closePanels(); hideSheet(); $('tonightCard').classList.add('hide');
  if (!open) return;
  if (which) tab = which;
  $('tonightPanel').classList.remove('hide'); $('bTonight').classList.add('on'); renderTab();
}
$('bTonight').addEventListener('click', () => openHighlights());
document.querySelectorAll('#tonightPanel [data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; renderTab(); }));
// 他のパネルを開いたときは閉じる
const _closePanels = closePanels;
closePanels = function () { _closePanels(); $('tonightPanel').classList.add('hide'); $('bTonight').classList.remove('on'); };

function goTo(target, jd, label) {
  // 時刻を合わせる（いまなら合わせない）、天体を矢印で示す
  if (jd != null && Math.abs(jd - jdOf(new Date())) > 1 / 48) {
    setOffset(Math.round((dateOf(jd) - Date.now()) / 60000));
    toast(T(`時刻を ${fmtDay(dateOf(jd))} ${fmtHM(dateOf(jd))} にしました<br>「時間」→「いまに戻す」で戻ります`, `Time set to ${fmtDay(dateOf(jd))} ${fmtHM(dateOf(jd))}<br>Use Time → Now to return`));
  } else if (st.timeOffset) setOffset(0);
  if (!target) { closePanels(); return; }
  const s = SEARCH.find(x => x.kind === target.kind && x.id === target.id) || { kind: target.kind, id: target.id, name: label || nameForHit(target) };
  startSeek(s);
}
// ISS の通過：始まりの時刻に合わせて案内する（いま見えている途中なら合わせない）。時刻は1分きざみなので、始まりのすぐあとになる
function goToPass(p) {
  const now = jdOf(new Date()), m = Math.ceil((p.t1 - now) * 1440);
  setOffset(now < p.t1 ? m : 0);
  if (now < p.t1) { const d = new Date(Date.now() + m * 60000); toast(T(`時刻を ${fmtDay(d)} ${fmtHM(d)} にしました<br>「時間」→「いまに戻す」で戻ります`, `Time set to ${fmtDay(d)} ${fmtHM(d)}<br>Use Time → Now to return`)); }
  startSeek(SEARCH.find(x => x.kind === 'iss'));
}
// データが古くなったときの知らせ（取ってきたことのある人だけに出す）
const issStale = () => iss.el && issAge(jdOf(new Date())) >= ISS_WARN_DAYS;
const issStaleText = () => T(`ISS の軌道データが約${Math.floor(issAge(jdOf(new Date())))}日前のものです。更新してください`, `ISS orbit data is about ${Math.floor(issAge(jdOf(new Date())))} days old. Please update it`);
function onIssUpdated() { if (!$('tonightPanel').classList.contains('hide') && tab !== 'log') renderTab(); }
async function issGet() {
  const p = fetchIss(); renderTab();
  const r = await p;
  const min = Math.ceil(issWaitLeft() / 60000), left = min >= 60 ? T(`約${Math.ceil(min / 60)}時間`, `about ${Math.ceil(min / 60)} h`) : T(`約${min}分`, `about ${min} min`);
  toast({ ok: T('ISS の軌道データを取ってきました', 'ISS orbit data updated'),
    wait: T(`続けて取りに行くことはできません。あと${left}お待ちください`, `Please wait ${left} before requesting again`),
    offline: T('つながりませんでした。電波のあるところで、もう一度押してください', 'Could not connect. Please try again when you are online'),
    down: T('取得先（CelesTrak）が混み合っているか、不具合が起きているようです。20分ほどたってから、もう一度押してください', 'The source (CelesTrak) is busy or having problems. Please try again in about 20 minutes'),
    bad: T('データを受け取れませんでした。2時間ほどたってから、もう一度押してください', 'Could not get valid data. Please try again in about 2 hours'), busy: '' }[r] || '');
  if (tab === 'iss' && !$('tonightPanel').classList.contains('hide')) renderTab();
}
function renderIss(box, note) {
  const has = !!iss.el, stale = issStale();
  if (has) {
    const list = issPasses();
    if (list.length) note(T('肉眼で見える ISS の通過（これから7日。押すとその時刻の空で案内します）', 'Visible ISS passes (next 7 days; tap to be guided)'));
    if (stale) { const d = document.createElement('div'); d.className = 'tnote hotnote'; d.textContent = issStaleText(); box.append(d); }
    for (const p of list) {
      const b = row(`${issRate(p)} ${fmtDay(dateOf(p.t1))} ${fmtHM(dateOf(p.t1))}`, '', T(`約${Math.max(1, Math.round((p.t2 - p.t1) * 1440))}分間`, `${Math.max(1, Math.round((p.t2 - p.t1) * 1440))} min`), () => goToPass(p));
      const x = document.createElement('div'); x.className = 'tdesc'; x.textContent = issPassText(p) + (p.age > ISS_OLD_DAYS ? T('（データが古くなるため、時刻が数分ずれることがあります）', ' (time may be off by a few minutes)') : p.age > ISS_WARN_DAYS ? T('（時刻が少しずれることがあります）', ' (time may be slightly off)') : '');
      if (p.age > ISS_OLD_DAYS) b.classList.add('oldrow');
      b.querySelector('span').append(x); box.append(b);
    }
    if (!list.length) note(issAge(jdOf(new Date())) > ISS_MAX_DAYS ? T('データが14日より古いため、計算できません。更新してください', 'The data is more than 14 days old. Please update it') : T('この7日間に、この場所から見える通過はありません。日がたつと、また見える時期が来ます', 'No visible passes from here in the next 7 days. Check again later'));
    if (list.length) note(T('◎ 高く上がって見やすい　○ 見やすい　△ 低い空', '◎ high, easy to see　○ easy　△ low in the sky') + T('。飛行機とちがい、点滅せずに動きます', '. Unlike a plane, it does not blink'));
  } else note(T('国際宇宙ステーション（ISS）がいつどこを通るかを、このスマホの中で計算します。そのための「軌道データ」を、電波のあるところで取ってきてください。取ってきたあとは、電波がなくても使えます', 'This app computes when and where the International Space Station (ISS) passes. First get the orbit data while you are online; after that it works offline'));
  const io = document.createElement('div'); io.className = 'logio';
  const b = document.createElement('button'); b.disabled = iss.busy;
  b.textContent = iss.busy ? T('取ってきています…', 'Getting data…') : has ? T('軌道データを更新する', 'Update orbit data') : T('軌道データを取ってくる', 'Get orbit data');
  b.addEventListener('click', issGet); io.append(b); box.append(io);
  const lab = document.createElement('label'); lab.className = 'chk'; const c = document.createElement('input'); c.type = 'checkbox'; c.checked = issAuto;
  c.addEventListener('change', () => { issAuto = c.checked; try { localStorage.setItem(ISS_AUTO_KEY, issAuto ? 'on' : 'off'); } catch (e) { } issAutoUpdate(); });
  lab.append(c, T(' 電波のあるときに自動で更新する', ' Update automatically when online')); box.append(lab);
  note((has ? T('いまのデータ：', 'Current data: ') + issAgeText() + T('。', '. ') : '') + T('データは CelesTrak（celestrak.org）から取ってきます。あなたの場所は送りませんが、ふつうのサイトを見るときと同じように、相手には IP アドレスなどが伝わります。取りに行けるのは2時間に1回までです。時刻は目安で、ISS が軌道を変えるとずれます', 'Data comes from CelesTrak (celestrak.org). Your location is not sent, but as with any website your IP address is visible to it. Data can be requested once every 2 hours. Times are estimates and shift when the ISS changes its orbit'));
}
// ---- 彗星（comets.js のデータから） ----
function onCometsChanged() { if (typeof tab !== 'undefined' && !$('tonightPanel').classList.contains('hide') && tab !== 'log') renderTab(); }
async function cometGet() {
  const p = fetchComets(); renderTab();
  const r = await p;
  const min = Math.ceil(cometWaitLeft() / 60000), left = min >= 60 ? T(`約${Math.ceil(min / 60)}時間`, `about ${Math.ceil(min / 60)} h`) : T(`約${min}分`, `about ${min} min`);
  toast({ ok: T(`彗星の軌道データを取ってきました（${comets.list.length}個）`, `Comet orbit data updated (${comets.list.length} comets)`),
    wait: T(`続けて取りに行くことはできません。あと${left}お待ちください`, `Please wait ${left} before requesting again`),
    offline: T('つながりませんでした。電波のあるところで、もう一度押してください', 'Could not connect. Please try again when you are online'),
    down: T('取得先（小惑星センター）が混み合っているか、不具合が起きているようです。20分ほどたってから、もう一度押してください', 'The source (Minor Planet Center) is busy or having problems. Please try again in about 20 minutes'),
    bad: T('データを受け取れませんでした。しばらくたってから、もう一度押してください', 'Could not get valid data. Please try again later'), busy: '' }[r] || '');
  if (tab === 'comet' && !$('tonightPanel').classList.contains('hide')) renderTab();
}
// その日の夜で、彗星がいちばん高く見える時刻（空が暗い間。なければ薄明の間、それもなければ null）
function cometNight(c, jd) {
  const d = dateOf(jd), j0 = jdOf(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 16, 0));
  let best = null;
  for (const lim of [-12, -6]) {
    for (let t = j0; t < j0 + 16 / 24; t += 1 / 48) {
      if (sunAlt(t) > lim) continue;
      const a = azAltAt(cometGeo(c, t).vec, t).alt;
      if (a > 5 && (!best || a > best.alt)) best = { jd: t, alt: a };
    }
    if (best) return best.jd;
  }
  return null;
}
function renderComets(box, note) {
  const jd = jdOf(new Date()), has = comets.list.length > 0;
  const desc = (b, t) => { const x = document.createElement('div'); x.className = 'tdesc'; x.textContent = t; b.querySelector('span').append(x); };
  if (has && cometUsable(jd)) {
    const now = brightComets(jd), sun = sunPrecise(jd).vec;
    note(now.length ? T('いま見える明るさの彗星（明るさは予想。押すと矢印で案内します）', 'Comets bright enough to see now (predicted brightness; tap to be guided)') : T('いま、予想で12等より明るい彗星はありません', 'No comets are predicted to be brighter than magnitude 12 right now'));
    for (const c of now) {
      const g = cometGeo(c, jd), w = azAltAt(g.vec, jd), near = sepDeg(g.vec, sun) < 25;
      const b = row(`${cometRate(g.mag)} ${T(c.ja, c.en)}`, '', T(`約${g.mag.toFixed(1)}等`, `~${g.mag.toFixed(1)} mag`), () => goTo({ kind: 'comet', id: c.id }));
      desc(b, cometSeeText(g.mag) + T('・', ' · ') + (w.alt > 0 ? T(`いま${dirName(w.az)}の空・高さ${Math.round(w.alt)}°`, `now ${dirName(w.az)}, alt ${Math.round(w.alt)}°`) : T('いまは地平線の下', 'now below the horizon')) + (near ? T('・太陽に近く、見えにくい', ' · close to the Sun, hard to see') : ''));
      box.append(b);
    }
    const soon = upcomingComets(jd).filter(x => !now.includes(x.c) && x.jd > jd + 3);
    if (soon.length) {
      note(T('これから1年で明るくなりそうな彗星（いちばん明るくなるころ。押すとその夜の空で案内します）', 'Comets that may brighten within a year (around their brightest; tap to be guided on that night)'));
      for (const x of soon) {
        const b = row(`${cometRate(x.mag)} ${T(x.c.ja, x.c.en)}`, '', T(`${fmtDay(dateOf(x.jd))}ごろ`, `around ${fmtDay(dateOf(x.jd))}`), () => { const t = cometNight(x.c, x.jd); if (t == null) toast(T('その夜は、空が暗い間に地平線の上に出てきません', 'It does not rise above the horizon while the sky is dark that night')); goTo({ kind: 'comet', id: x.c.id }, t == null ? x.jd : t); });
        desc(b, T(`予想 約${x.mag.toFixed(1)}等`, `predicted about ${x.mag.toFixed(1)} mag`) + (x.elong < 25 ? T('・そのころは太陽に近く、見えにくい', ' · close to the Sun then, hard to see') : ''));
        box.append(b);
      }
    }
    note(T('◎ 空の暗い所なら肉眼でも　○ 双眼鏡で　△ 望遠鏡で。彗星の明るさの予想はよく外れます（数等明るくなることも、暗いままのことも）', '◎ naked eye under dark skies　○ binoculars　△ telescope. Comet brightness predictions are often off by several magnitudes'));
  } else if (has) note(cometNoData());
  else note(T('いま空にある彗星（ほうき星）の位置と明るさの予想を、このスマホの中で計算します。そのための「軌道データ」（約1,000個分・約170KB）を、電波のあるところで取ってきてください。取ってきたあとは、電波がなくても使えます', 'This app computes where comets are and how bright they may be. First get the orbit data (about 1,000 comets, about 170 KB) while you are online; after that it works offline'));
  if (has && cometAge() >= COMET_WARN_DAYS) { const d = document.createElement('div'); d.className = 'tnote hotnote'; d.textContent = T(`彗星の軌道データが約${Math.floor(cometAge())}日前のものです。新しく見つかった彗星を入れるため、更新してください`, `Comet data is about ${Math.floor(cometAge())} days old. Update it to include newly found comets`); box.append(d); }
  const io = document.createElement('div'); io.className = 'logio';
  const b = document.createElement('button'); b.disabled = comets.busy;
  b.textContent = comets.busy ? T('取ってきています…', 'Getting data…') : has ? T('軌道データを更新する', 'Update orbit data') : T('軌道データを取ってくる', 'Get orbit data');
  b.addEventListener('click', cometGet); io.append(b); box.append(io);
  const lab = document.createElement('label'); lab.className = 'chk'; const c = document.createElement('input'); c.type = 'checkbox'; c.checked = cometAuto;
  c.addEventListener('change', () => { cometAuto = c.checked; try { localStorage.setItem(COMET_AUTO_KEY, cometAuto ? 'on' : 'off'); } catch (e) { } cometAutoUpdate(); });
  lab.append(c, T(' 電波のあるときに自動で更新する', ' Update automatically when online')); box.append(lab);
  note((has ? T('いまのデータ：', 'Current data: ') + cometAgeText() + T('。', '. ') : '') + (comets.src === 'bundle' ? T('新しく見つかった彗星を入れたいときは「更新する」を押すと、最新のデータを取ってきます。', 'Tap Update to get the latest data, including newly found comets. ') : '') + T('データは国際天文学連合の小惑星センター（minorplanetcenter.net）のものです。取ってくるときは、あなたの場所は送りませんが、ふつうのサイトを見るときと同じように、相手には IP アドレスなどが伝わります。取りに行けるのは6時間に1回までです', 'Data is from the IAU Minor Planet Center (minorplanetcenter.net). When fetching, your location is not sent, but as with any website your IP address is visible to it. Data can be requested once every 6 hours'));
}
function row(name, sub, small, onClick) {
  const b = document.createElement('button');
  const left = document.createElement('span'); left.textContent = name;
  if (sub) { const em = document.createElement('em'); em.textContent = sub; left.append(em); }
  b.append(left);
  if (small) { const sm = document.createElement('small'); sm.textContent = small; b.append(sm); }
  if (onClick) b.addEventListener('click', onClick);
  return b;
}
function renderTab() {
  document.querySelectorAll('#tonightPanel [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const box = $('tnBody'); box.textContent = '';
  const note = t => { const d = document.createElement('div'); d.className = 'tnote'; d.textContent = t; box.append(d); };
  if (tab === 'iss') renderIss(box, note);
  else if (tab === 'comet') renderComets(box, note);
  else if (tab === 'tonight') {
    const r = computeTonight();
    if (issStale()) box.append(row(issStaleText(), '', '', () => { tab = 'iss'; renderTab(); }));
    note(r.now ? T('いま見やすいもの（押すと矢印で案内します）', 'Easy to see now (tap to be guided)') : T(`今夜 ${fmtHM(dateOf(r.jd))}ごろ見やすいもの（押すとその時刻の空で案内します）`, `Easy to see tonight around ${fmtHM(dateOf(r.jd))} (tap to be guided)`));
    if (!r.list.length) note(T('高い空に目立つものが少ない時間です。「これから」も見てみてください', 'Not much high in the sky right now — check “Coming up”'));
    for (const it of r.list) { const b = row(it.name, '', '', () => it.pass ? goToPass(it.pass) : goTo(it.target, r.now ? null : r.jd)); const p = document.createElement('div'); p.className = 'tdesc'; p.textContent = it.text; b.querySelector('span').append(p); box.append(b); }
  } else if (tab === 'events') {
    note(T('この場所から見られる、これから4か月の天文現象（計算による目安）', 'Sky events visible from here in the next 4 months (calculated estimates)'));
    const list = computeEvents();
    for (const ev of list) {
      const d = dateOf(ev.jd), b = row(ev.title, '', fmtDay(d), () => goTo(ev.target, ev.viewJd));
      const p = document.createElement('div'); p.className = 'tdesc'; p.textContent = ev.text; b.querySelector('span').append(p);
      if (ev.kind === 'eclipse') b.classList.add('hot');
      box.append(b);
    }
  } else {
    const keys = Object.keys(LOG);
    const cnt = (kind, pred) => keys.filter(k => k.startsWith(kind + ':') && pred(k.slice(kind.length + 1))).length;
    const mDone = cnt('deep', id => /^M\d+$/.test(id)), cDone = keys.filter(k => k.startsWith('deep:') && deepById[k.slice(5)]?.cw).reduce((n, k) => n + deepById[k.slice(5)].cw.length, 0);
    const pDone = cnt('planet', () => true), sDone = cnt('cons', () => true);
    const stats = document.createElement('div'); stats.className = 'tstats';
    for (const [lab, n, all] of [[T('メシエ天体', 'Messier'), mDone, 110], [T('コールドウェル', 'Caldwell'), cDone, 109], [T('惑星', 'Planets'), pDone, 7], [T('星座', 'Constellations'), sDone, CONSTELLATIONS.length]]) {
      const d = document.createElement('div'); d.innerHTML = `<b>${n}</b><span>/ ${all}</span><i>${lab}</i>`; stats.append(d);
    }
    box.append(stats);
    if (!keys.length) note(T('天体を押して説明を出し、「☆ 見た！と記録する」を押すと、ここにたまっていきます。記録はこのスマホの中だけに残ります', 'Tap an object, then “Mark as seen”. Your log stays on this phone only'));
    keys.sort((a, b) => LOG[b].t.localeCompare(LOG[a].t)).forEach(k => {
      const [kind, ...rest] = k.split(':'), id = rest.join(':'), h = { kind, id };
      box.append(row(nameForHit(h), '', fmtDay(new Date(LOG[k].t)), () => { closePanels(); showInfo(h); }));
    });
    // 書き出し・読み込み（機種変更やブラウザのデータを消すときのため）
    const io = document.createElement('div'); io.className = 'logio';
    const bOut = document.createElement('button'); bOut.textContent = T('記録を書き出す', 'Export log');
    const bIn = document.createElement('button'); bIn.textContent = T('記録を読み込む', 'Import log');
    bOut.addEventListener('click', exportLog); bIn.addEventListener('click', () => logFile.click());
    io.append(bOut, bIn); box.append(io);
    note(T('書き出したファイルは、新しいスマホで「記録を読み込む」から戻せます。ファイルには見た日時と、だいたいの場所（約1km単位）、方角の補正とカメラの画角が入ります', 'Restore the file on a new phone with “Import log”. The file contains when you saw each object and roughly where (to about 1 km), plus the heading correction and camera field of view'));
  }
}

// ---- 記録の書き出し・読み込み ----
// 形式：{ app: 'hoshizora', type: 'log', version: 1, exported: 日時, log: { 'deep:M42': { t, lat, lon }, ... }, adjust: { heading: 方角の補正（度）, camFov: カメラの画角（度） } }
function exportLog() {
  const data = { app: 'hoshizora', type: 'log', version: 1, exported: new Date().toISOString(), adjust: { heading: st.headingOffset, camFov: st.camFov }, log: LOG };
  const d = new Date(), name = `hoshizora-log-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.json`;
  saveOrShare(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), name, T('星空ビューの記録', 'Hoshizora View log'));
}
const LOG_KEY_RE = /^(star|planet|moon|deep|cons|ast|iss|comet):[A-Za-z0-9_\-]{1,40}$/;
function importLog(text) {
  let data; try { data = JSON.parse(text); } catch (e) { data = null; }
  if (!data || data.app !== 'hoshizora' || data.type !== 'log' || typeof data.log !== 'object' || !data.log) { toast(T('星空ビューの記録のファイルではないようです', 'This does not look like a Hoshizora View log file')); return; }
  let added = 0, skipped = 0;
  for (const [k, r] of Object.entries(data.log)) {
    const t = r && typeof r.t === 'string' ? new Date(r.t) : null;
    if (!LOG_KEY_RE.test(k) || !t || isNaN(t)) { skipped++; continue; }
    const rec = { t: t.toISOString(), lat: Number.isFinite(+r.lat) ? +(+r.lat).toFixed(2) : 0, lon: Number.isFinite(+r.lon) ? +(+r.lon).toFixed(2) : 0 };
    if (!LOG[k]) { LOG[k] = rec; added++; }
    else if (rec.t < LOG[k].t) LOG[k] = rec;   // 両方にあるときは、早く見たほうを残す
  }
  saveLog(); if (tab === 'log') renderTab();
  const adj = importAdjust(data.adjust);
  toast(T(`記録を読み込みました（新しく ${added} 件${skipped ? `、読めなかったもの ${skipped} 件` : ''}）`, `Log imported (${added} new${skipped ? `, ${skipped} skipped` : ''})`) + (adj ? '<br>' + T('方角の補正とカメラの画角も入れました', 'Heading correction and field of view restored') : ''));
}
// 方角の補正・カメラの画角：スマホごとに合う値がちがうので、いまの値とちがうときは聞いてから入れる（昔のファイルには入っていない）
function importAdjust(a) {
  const okNum = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
  if (!a || !okNum(a.heading, -180, 180) || !okNum(a.camFov, 35, 95)) return false;
  if (a.heading === st.headingOffset && a.camFov === st.camFov) return false;
  if (!confirm(T(`方角の補正とカメラの画角も、ファイルの値にしますか？

いま：方角 ${fmtDeg(st.headingOffset)}・画角 ${st.camFov}°
ファイル：方角 ${fmtDeg(a.heading)}・画角 ${a.camFov}°

別の機種で書き出したファイルなら、合わないことがあります`,
    `Also use the heading correction and field of view from the file?

Now: heading ${fmtDeg(st.headingOffset)}, field of view ${st.camFov}°
File: heading ${fmtDeg(a.heading)}, field of view ${a.camFov}°

Values from a different phone model may not fit`))) return false;
  setHeadingOffset(a.heading); setCamFov(a.camFov); return true;
}
const logFile = document.createElement('input');
logFile.type = 'file'; logFile.accept = '.json,application/json'; logFile.style.display = 'none'; document.body.append(logFile);
logFile.addEventListener('change', () => {
  const f = logFile.files[0]; logFile.value = ''; if (!f) return;
  if (f.size > 2e6) { toast(T('ファイルが大きすぎます', 'File is too large')); return; }
  f.text().then(importLog).catch(() => toast(T('ファイルを読めませんでした', 'Could not read the file')));
});

// ---- 起動したときの「今夜の見どころ」の小さなカード ----
let cardOn = true;
try { cardOn = localStorage.getItem('hoshizora.card') !== 'off'; } catch (e) { }
$('setCard').checked = cardOn;
$('setCard').addEventListener('change', e => { cardOn = e.target.checked; try { localStorage.setItem('hoshizora.card', cardOn ? 'on' : 'off'); } catch (err) { } });
function showTonightCard() {
  if (!cardOn) return;
  const r = computeTonight(); if (!r.list.length) return;
  const c = $('tonightCard'), ul = $('tcList'); ul.textContent = '';
  $('tcTitle').textContent = r.now ? T('いま見やすいもの', 'Easy to see now') : T(`今夜 ${fmtHM(dateOf(r.jd))}ごろの見どころ`, `Tonight around ${fmtHM(dateOf(r.jd))}`);
  for (const it of r.list.slice(0, 3)) { const b = document.createElement('button'); b.textContent = it.name; b.addEventListener('click', () => { c.classList.add('hide'); it.pass ? goToPass(it.pass) : goTo(it.target, r.now ? null : r.jd); }); ul.append(b); }
  if (issStale()) { const b = document.createElement('button'); b.textContent = issStaleText(); b.addEventListener('click', () => openHighlights('iss')); ul.append(b); }
  c.classList.remove('hide');
}
$('tcClose').addEventListener('click', () => $('tonightCard').classList.add('hide'));
$('tcMore').addEventListener('click', () => openHighlights('tonight'));

// ---- はじめて使う人への案内（最初の1回だけ。設定からもう一度見られる） ----
const INTRO = [
  { icon: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><rect x="20" y="18" width="24" height="40" rx="5"/><path d="M32 12V4M24 8l8-6 8 6"/><circle cx="14" cy="10" r="1.8" fill="currentColor"/><circle cx="52" cy="14" r="2.4" fill="currentColor"/><circle cx="48" cy="4" r="1.4" fill="currentColor"/></svg>',
    ja: ['スマホを空に向ける', 'スマホの背中を向けた方向の星空が出ます。昼でも、地面の下（地球の反対側）の星も見られます。'],
    en: ['Point your phone at the sky', 'You see the stars in the direction the back of your phone faces — even in daytime or below the ground.'] },
  { icon: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="22" cy="40" r="7"/><circle cx="42" cy="24" r="7"/><path d="M27 35l10-6M10 54l7-8M54 10l-7 8"/></svg>',
    ja: ['2本指で広げると拡大', '星雲や星団は、拡大すると写真で形が見えます。月は表面まで見られます。'],
    en: ['Pinch to zoom', 'Zoom in on nebulae and clusters to see them in photos. Zoom in on the Moon to see its surface.'] },
  { icon: '<svg viewBox="0 0 64 64" fill="currentColor"><path d="M32 6l7 16 17 2-13 11 4 17-15-9-15 9 4-17L8 24l17-2z" opacity=".9"/></svg>',
    ja: ['押すと説明・右上で見どころ', '天体を押すと説明が出て、「見た！」で記録できます。右上の☆で今夜の見どころとこれからの天文現象、🔍で天体を探せます。'],
    en: ['Tap for details · ☆ for highlights', 'Tap any object for details and mark it as seen. Use ☆ (top right) for tonight’s highlights and upcoming events, and 🔍 to search.'] },
];
let introStep = 0;
function showIntro() {
  introStep = 0; renderIntro(); $('intro').classList.remove('hide');
}
function renderIntro() {
  const s = INTRO[introStep], [h, p] = LANG === 'en' ? s.en : s.ja;
  $('introIcon').innerHTML = s.icon; $('introTitle').textContent = h; $('introText').textContent = p;
  $('introDots').innerHTML = INTRO.map((_, i) => `<i class="${i === introStep ? 'on' : ''}"></i>`).join('');
  $('introNext').textContent = introStep < INTRO.length - 1 ? T('次へ', 'Next') : T('はじめる', 'Start');
  $('introSkip').classList.toggle('hide', introStep === INTRO.length - 1);
}
function endIntro() { $('intro').classList.add('hide'); try { localStorage.setItem('hoshizora.intro', '1'); } catch (e) { } setTimeout(showTonightCard, 400); }
$('introNext').addEventListener('click', () => { if (introStep < INTRO.length - 1) { introStep++; renderIntro(); } else endIntro(); });
$('introSkip').addEventListener('click', endIntro);
$('setIntro').addEventListener('click', () => { closePanels(); showIntro(); });
// 注意画面の「わかりました」のあと：はじめてなら案内、2回目からは見どころのカード
$('go').addEventListener('click', () => {
  let seen = false; try { seen = localStorage.getItem('hoshizora.intro') === '1'; } catch (e) { }
  issAutoUpdate();   // ISS の軌道データ（自動で更新する設定のときだけ）
  cometAutoUpdate();   // 彗星の軌道データ（同じ）
  setTimeout(() => { if (seen) showTonightCard(); else showIntro(); }, 2600);   // 向きのセンサーのお知らせ（約1.8秒）が出終わってから
});
