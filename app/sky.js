// 星の位置の計算（時刻・緯度経度 → 地平座標）
// 座標の向き: ENU = [東, 北, 上]
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

function julianDay(date) { return date.getTime() / 86400000 + 2440587.5; }

// グリニッジ恒星時（度）
function gmstDeg(jd) {
  let g = (280.46061837 + 360.98564736629 * (jd - 2451545)) % 360;
  return g < 0 ? g + 360 : g;
}

// 赤経（時）・赤緯（度）→ 赤道座標の単位ベクトル
function eqVec(raH, decD) {
  const a = raH * 15 * D2R, d = decD * D2R;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}

// 赤道座標 → ENU の変換行列（地方恒星時 lst、緯度 lat、ともに度）
function eqToEnuMatrix(lstDeg, latDeg) {
  const t = lstDeg * D2R, p = latDeg * D2R;
  const st = Math.sin(t), ct = Math.cos(t), sp = Math.sin(p), cp = Math.cos(p);
  return [
    [-st, ct, 0],
    [-sp * ct, -sp * st, cp],
    [cp * ct, cp * st, sp],
  ];
}

// 歳差：2000年の星の位置（J2000）→ その日の空の向き（地球の首振りで1年に約0.014°ずつずれる。2026年で約0.36°）
// IAU 1976 の式（Meeus『Astronomical Algorithms』21章）。v_その日 = P · v_J2000
function precessionMatrix(jd) {
  const T = (jd - 2451545) / 36525, a = x => x / 3600 * D2R;
  const z0 = a(2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3), z = a(2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3), th = a(2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3);
  const cz0 = Math.cos(z0), sz0 = Math.sin(z0), cz = Math.cos(z), sz = Math.sin(z), ct = Math.cos(th), s = Math.sin(th);
  return [[cz0 * ct * cz - sz0 * sz, -sz0 * ct * cz - cz0 * sz, -s * cz], [cz0 * ct * sz + sz0 * cz, -sz0 * ct * sz + cz0 * cz, -s * sz], [cz0 * s, -sz0 * s, ct]];
}
function mulMM(A, B) { return A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])); }
const transpose = A => [0, 1, 2].map(i => [A[0][i], A[1][i], A[2][i]]);

function mulMV(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}

// 黄道座標（度）→ 赤道座標ベクトル
function eclToEq(lamDeg, betDeg, epsDeg) {
  const l = lamDeg * D2R, b = betDeg * D2R, e = epsDeg * D2R;
  const x = Math.cos(b) * Math.cos(l), y = Math.cos(b) * Math.sin(l), z = Math.sin(b);
  return [x, y * Math.cos(e) - z * Math.sin(e), y * Math.sin(e) + z * Math.cos(e)];
}

// 太陽（簡易式・誤差 0.01度程度）
function sunPosition(jd) {
  const n = jd - 2451545;
  const L = 280.460 + 0.9856474 * n;
  const g = (357.528 + 0.9856003 * n) * D2R;
  const lam = L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g);
  const eps = 23.439 - 0.0000004 * n;
  return { vec: eclToEq(lam, 0, eps), lam: ((lam % 360) + 360) % 360 };
}

// 月（簡易式・誤差 0.3度程度。地表から見たずれ（最大約1度）は入れていない）
function moonPosition(jd) {
  const T = (jd - 2451545) / 36525;
  const s = d => Math.sin(d * D2R);
  const lam = 218.32 + 481267.881 * T
    + 6.29 * s(135.0 + 477198.87 * T) - 1.27 * s(259.3 - 413335.36 * T)
    + 0.66 * s(235.7 + 890534.22 * T) + 0.21 * s(269.9 + 954397.74 * T)
    - 0.19 * s(357.5 + 35999.05 * T) - 0.11 * s(186.5 + 966404.03 * T);
  const bet = 5.13 * s(93.3 + 483202.02 * T) + 0.28 * s(228.2 + 960400.89 * T)
    - 0.28 * s(318.3 + 6003.15 * T) - 0.17 * s(217.6 - 407332.21 * T);
  const eps = 23.439 - 0.0130 * T;
  return { vec: eclToEq(lam, bet, eps), lam: ((lam % 360) + 360) % 360 };
}

// 天の川：銀河面に沿って点を並べる（銀河座標 → 赤道座標）
const GAL_TO_EQ = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.4448296300, 0.7469822445],
  [-0.8676661490, -0.1980763734, 0.4559837762],
];
function galToEq(lDeg, bDeg) {
  const l = lDeg * D2R, b = bDeg * D2R;
  const g = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
  const M = GAL_TO_EQ;
  return [
    M[0][0] * g[0] + M[1][0] * g[1] + M[2][0] * g[2],
    M[0][1] * g[0] + M[1][1] * g[1] + M[2][1] * g[2],
    M[0][2] * g[0] + M[1][2] * g[1] + M[2][2] * g[2],
  ];
}
function makeMilkyWay(n) {
  let seed = 12345;
  const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gauss = () => (r() + r() + r() + r() - 2) * 0.85;
  const pts = [];
  for (let i = 0; i < n; i++) {
    let l = r() < 0.55 ? r() * 360 : gauss() * 45;   // 銀河の中心（いて座の方向）ほど濃く
    l = ((l % 360) + 360) % 360;
    const near = Math.cos((l > 180 ? l - 360 : l) * D2R * 0.5); // 中心に近いほど 1
    const b = gauss() * (3 + 5 * near) + (l < 60 || l > 330 ? (r() < 0.3 ? 2.5 : 0) : 0);
    pts.push({ v: galToEq(l, b), a: 0.10 + 0.28 * near * near * r() + 0.06 * r() });
  }
  return pts;
}

// B-V の色指数 → 表示色
function bvColor(bv) {
  if (bv < -0.1) return '170,195,255';
  if (bv < 0.25) return '215,228,255';
  if (bv < 0.6) return '255,250,235';
  if (bv < 1.0) return '255,228,185';
  if (bv < 1.4) return '255,200,145';
  return '255,168,115';
}

// 方位（度）→ 8方位の名前
const DIR8 = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'];
function dirName(azDeg) { return DIR8[Math.round((((azDeg % 360) + 360) % 360) / 45) % 8]; }

// ENU ベクトル → 方位・高さ（度）
function azAlt(v) {
  let az = Math.atan2(v[0], v[1]) * R2D; if (az < 0) az += 360;
  return { az, alt: Math.asin(Math.max(-1, Math.min(1, v[2]))) * R2D };
}

// ---- 惑星（JPL の近似軌道要素 1800〜2050年用。誤差は数分角程度） ----
// [a, e, I, L, 近日点黄経, 昇交点黄経] と 1世紀あたりの変化
const PLANET_EL = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus:   [[0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255], [0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418]],
  earth:   [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0]],
  mars:    [[1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn:  [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  uranus:  [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};
// 太陽を中心にした位置（赤道座標 J2000、単位 au）
function helioPos(name, jd) {
  const T = (jd - 2451545) / 36525, [e0, de] = PLANET_EL[name];
  const a = e0[0] + de[0] * T, e = e0[1] + de[1] * T, I = (e0[2] + de[2] * T) * D2R;
  const L = e0[3] + de[3] * T, wb = e0[4] + de[4] * T, Om = (e0[5] + de[5] * T) * D2R;
  const w = wb * D2R - Om;
  let M = ((L - wb) % 360 + 540) % 360 - 180; M *= D2R;
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(Om), sO = Math.sin(Om), cI = Math.cos(I), sI = Math.sin(I);
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const z = (sw * sI) * xp + (cw * sI) * yp;
  const ep = 23.43928 * D2R;
  return [x, y * Math.cos(ep) - z * Math.sin(ep), y * Math.sin(ep) + z * Math.cos(ep)];
}
// 地球から見た向き（単位ベクトル）と距離（au）
function geoFromHelio(p, earth) {
  const d = [p[0] - earth[0], p[1] - earth[1], p[2] - earth[2]];
  const r = Math.hypot(d[0], d[1], d[2]);
  return { vec: [d[0] / r, d[1] / r, d[2] / r], dist: r };
}

// ---- 探査機（probes.js の JPL Horizons のデータから位置を出す） ----
const GM_SUN = 0.0002959122082855911;  // au^3/日^2
// 太陽中心の位置（ICRF 赤道座標・au）。データの範囲外なら null
function probeHelio(id, jd) {
  const f = PROBE_DATA.far[id];
  if (f) {
    const x = (jd - f.jd0) / f.step, k = Math.floor(x);
    if (k < 0 || k >= f.v.length - 1) return null;
    const t = x - k, a = f.v[k], b = f.v[k + 1], h = f.step;
    // エルミート補間（位置と速度を使う）
    const h00 = 2 * t ** 3 - 3 * t * t + 1, h10 = t ** 3 - 2 * t * t + t, h01 = -2 * t ** 3 + 3 * t * t, h11 = t ** 3 - t * t;
    return [0, 1, 2].map(i => h00 * a[i] + h10 * h * a[i + 3] + h01 * b[i] + h11 * h * b[i + 3]);
  }
  const n = PROBE_DATA.near[id];
  if (n) {
    const k = Math.round((jd - n.jd0) / n.step);
    if (k < 0 || k >= n.el.length) return null;
    const [e, q, inc, Om, w, tp] = n.el[k];
    const a = q / (1 - e), mm = Math.sqrt(GM_SUN / (a * a * a));
    let M = (mm * (jd - tp)) % (2 * Math.PI);
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 30; i++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const I = inc * D2R, O = Om * D2R, W = w * D2R;
    const cw = Math.cos(W), sw = Math.sin(W), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
    return [
      (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      (sw * sI) * xp + (cw * sI) * yp,
    ];
  }
  return null;
}

// ---- 木星のガリレオ衛星（J. Meeus『Astronomical Algorithms』44章の簡易法。ずれは木星の半径の数分の1ほど） ----
// 衛星ごとに X（木星の赤道半径を1、西が＋）、Y（木星の自転軸の北が＋）、behind（木星の向こう側）を返す
function galileanMoons(jd) {
  const s = x => Math.sin(x * D2R), c = x => Math.cos(x * D2R);
  const d = jd - 2451545.0;
  const V = 172.74 + 0.00111588 * d, M = 357.529 + 0.9856003 * d;
  const N = 20.020 + 0.0830853 * d + 0.329 * s(V), J = 66.115 + 0.9025179 * d - 0.329 * s(V);
  const A = 1.915 * s(M) + 0.020 * s(2 * M), B = 5.555 * s(N) + 0.168 * s(2 * N);
  const K = J + A - B;
  const R = 1.00014 - 0.01671 * c(M) - 0.00014 * c(2 * M);
  const r = 5.20872 - 0.25208 * c(N) - 0.00611 * c(2 * N);
  const D = Math.sqrt(r * r + R * R - 2 * r * R * c(K));
  const psi = Math.asin(R / D * s(K)) * R2D;
  const t = d - D / 173;   // 光が届くまでの時間の分だけ前
  const u = [163.8069 + 203.4058646 * t, 358.4140 + 101.2916335 * t, 5.7176 + 50.2345180 * t, 224.8092 + 21.4879800 * t].map(x => x + psi - B);
  const G = 331.18 + 50.310482 * t, H = 87.45 + 21.569231 * t;
  const rr = [5.9057 - 0.0244 * c(2 * (u[0] - u[1])), 9.3966 - 0.0882 * c(2 * (u[1] - u[2])), 14.9883 - 0.0216 * c(G), 26.3627 - 0.1939 * c(H)];
  const du = [0.473 * s(2 * (u[0] - u[1])), 1.065 * s(2 * (u[1] - u[2])), 0.165 * s(G), 0.843 * s(H)];
  const lam = 34.35 + 0.083091 * d + 0.329 * s(V) + B;
  const Ds = 3.12 * s(lam + 42.8);
  const De = Ds - 2.22 * s(psi) * c(lam + 22) - 1.30 * (r - D) / D * s(lam - 100.5);
  return u.map((x, i) => { const ui = x + du[i]; return { X: rr[i] * s(ui), Y: -rr[i] * c(ui) * s(De), behind: c(ui) < 0 }; });
}
// 自転軸（環）の北極の向き（J2000 赤道座標。IAU の値）
const POLE_JUPITER = eqVec(268.0566 / 15, 64.4953), POLE_SATURN = eqVec(40.589 / 15, 83.537);
const AU_KM = 149597870.7;
// 惑星の向き u の場所での、自転軸の北（n）と西（w）の空の上での向き
function planetAxes(u, pole) {
  const k = dot(pole, u), n = norm([pole[0] - k * u[0], pole[1] - k * u[1], pole[2] - k * u[2]]);
  return { n, w: cross(u, n), sinB: -k };   // sinB：惑星から見た地球の緯度（＋なら北側から見ている）
}
