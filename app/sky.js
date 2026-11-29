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
