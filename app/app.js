'use strict';
const tr = T;   // starFacts など T が別の意味で使われる場所用
// 版の番号（公開する前に node tools/bump-version.mjs で上げる）
const APP_VERSION = '2026-12-19.3';
// 星空ビュー（試作）本体
const $ = id => document.getElementById(id);
const cv = $('sky'), ctx = cv.getContext('2d');
const cc = $('compass'), cctx = cc.getContext('2d');
let W = 0, H = 0, DPR = 1;

const BASEFOV = 60, MINFOV = 1, MAXFOV = 120;   // 拡大は ×60（視野1°）まで（木星の衛星が離れて見えるように。2026-12-02 に ×30 から広げた）
const st = {
  lat: 35.68, lon: 139.77, locSrc: T('仮：東京', 'default: Tokyo'),
  timeOffset: 0,          // 分
  fov: BASEFOV,           // 縦の視野（度）
  showCons: false, showNames: false, showArt: false, camera: false,
  headingOffset: 0, camFov: 65, stab: 'mid',
  decl: 0,                // 磁気の北と真北のずれ（度、東が＋）。現在地から世界磁気モデルで計算する
  sensor: 'none',         // none / abs（北が分かる）/ ios / rel（北が分からない）/ drag（センサーなし）
  drag: { az: 135, alt: 30 },
  selected: null,         // { kind, id }
};

// ---- ベクトル ----
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// ベクトル v を、単位ベクトル k のまわりに ang ラジアン回す
const rotAxis = (v, k, ang) => { const c = Math.cos(ang), s = Math.sin(ang), kv = cross(k, v), d = dot(k, v) * (1 - c); return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d]; };

// ---- データの準備 ----
const starData = STARS.map(s => ({ id: s[0], v: eqVec(s[1], s[2]), mag: s[3], col: bvColor(s[4]), name: s[5], p: null, enu: null }));
const starById = Object.fromEntries(starData.map(s => [s.id, s]));

// HYG の星（stars-core.js は 6.5等まで。stars-deep.json は 9等までを拡大したときに読む）
function unpackStars(P) {
  const n = P.n, v = new Float32Array(n * 3), mag = new Float32Array(n), col = new Array(n);
  for (let i = 0; i < n; i++) {
    const e = eqVec(P.ra[i] / 1e4, P.dec[i] / 1e3);
    v[i * 3] = e[0]; v[i * 3 + 1] = e[1]; v[i * 3 + 2] = e[2];
    mag[i] = P.mag[i] / 100; col[i] = P.ci[i] === 999 ? '255,255,255' : bvColor(P.ci[i] / 100);
  }
  return { n, v, mag, col, ci: P.ci, dist: P.dist, con: P.con, des: P.des || {}, cat: P.cat || [] };
}
// 空を区画に分けておき、見えている区画の星だけを調べる
function buildCells(S) {
  const map = new Map(), cells = [];
  for (let i = 0; i < S.n; i++) {
    const x = S.v[i * 3], y = S.v[i * 3 + 1], z = S.v[i * 3 + 2];
    const band = Math.min(35, Math.floor((Math.asin(z) * R2D + 90) / 5));
    const nb = Math.max(1, Math.round(72 * Math.cos((band * 5 - 87.5) * D2R)));
    const ra = (Math.atan2(y, x) * R2D + 360) % 360, b = Math.min(nb - 1, Math.floor(ra / 360 * nb));
    const key = band * 1000 + b;
    let c = map.get(key);
    if (!c) { const dc = (band * 5 - 87.5) * D2R, rc = (b + 0.5) / nb * 2 * Math.PI; c = { v: [Math.cos(dc) * Math.cos(rc), Math.cos(dc) * Math.sin(rc), Math.sin(dc)], idx: [] }; map.set(key, c); cells.push(c); }
    c.idx.push(i);   // 明るい順に並んでいるので、区画の中も明るい順
  }
  cells.forEach(c => { c.idx = Int32Array.from(c.idx); });
  return cells;
}
const core = unpackStars(CORE);
core.cells = buildCells(core);
const coreToStar = new Map();
for (const s of starData) { const k = STAR_LINK[s.id]; if (k != null) { s.core = k; s.v = [core.v[k * 3], core.v[k * 3 + 1], core.v[k * 3 + 2]]; coreToStar.set(k, s.id); } }
let deep = null, deepLoading = false;
function ensureDeep() {
  if (deep || deepLoading) return;
  deepLoading = true;
  fetch('stars-deep.json?v=2026-12-19.3').then(r => r.json()).then(P => { const S = unpackStars(P); S.cells = buildCells(S); deep = S; })
    .catch(() => { deepLoading = false; });
}
const view = { lim: 5.5, M: null };
// 見えている星を1つずつ fn(S, k, 画面の位置) に渡す
function forVisibleStars(fn) {
  const M = view.M, F = V.F;
  const c = [M[0][0] * F[0] + M[1][0] * F[1] + M[2][0] * F[2], M[0][1] * F[0] + M[1][1] * F[1] + M[2][1] * F[2], M[0][2] * F[0] + M[1][2] * F[1] + M[2][2] * F[2]];
  const ud = Math.hypot(W, H) / 2 / K;
  const rad = (gnomonic ? Math.atan(ud) : 2 * Math.atan(ud)) + 5 * D2R;
  const cosLim = rad >= Math.PI ? -2 : Math.cos(rad);
  for (const S of [core, deep]) {
    if (!S) continue;
    for (const cell of S.cells) {
      if (dot(cell.v, c) < cosLim) continue;
      for (const k of cell.idx) {
        if (S.mag[k] > view.lim) break;
        const e = [S.v[k * 3], S.v[k * 3 + 1], S.v[k * 3 + 2]];
        const p = proj(mulMV(M, e));
        if (onScreen(p, 4)) fn(S, k, p);
      }
    }
  }
}
// 星の性質（色・表面温度・距離）
function starFacts(S, k) {
  const ci = S.ci[k] === 999 ? null : S.ci[k] / 100;
  const T = ci == null ? null : Math.round(4600 * (1 / (0.92 * ci + 1.7) + 1 / (0.92 * ci + 0.62)) / 100) * 100;
  const colorName = T == null ? '' : T > 10000 ? tr('青白い', 'blue-white') : T > 7500 ? tr('白い', 'white') : T > 6000 ? tr('黄色みがかった白', 'yellowish-white') : T > 5200 ? tr('黄色い', 'yellow') : T > 3700 ? tr('オレンジ色の', 'orange') : tr('赤い', 'red');
  return { mag: S.mag[k], ci, T, colorName, distLy: S.dist[k] || null, con: conName(CON_LIST[S.con[k]]), des: starDes(S, k), catNo: starCat(S, k) };
}
// 星の呼び名：バイエル名「オリオン座ε星」・フラムスティード番号「はくちょう座61番星」（英語は「ε Ori」「61 Cyg」）。なければ null
function starDes(S, k) {
  const d = S.des[k]; if (!d) return null;
  const ab = CON_LIST[S.con[k]], ja = CON_JA[ab] || ab;
  return /^\d/.test(d) ? tr(`${ja}${d}番星`, `${d} ${ab}`) : tr(`${ja}${d}星`, `${d} ${ab}`);
}
// カタログの番号：HIP（ヒッパルコス星表）、なければ HD（ヘンリー・ドレイパー星表）
function starCat(S, k) { const c = S.cat[k]; return c > 0 ? 'HIP ' + c : c < 0 ? 'HD ' + (-c) : null; }
const consOf = {};
CONSTELLATIONS.forEach(c => {
  const ids = new Set();
  c.lines.forEach(l => l.forEach(id => { ids.add(id); if (!consOf[id]) consOf[id] = c; }));
  let sum = [0, 0, 0]; ids.forEach(id => { const v = starById[id].v; sum = [sum[0] + v[0], sum[1] + v[1], sum[2] + v[2]]; });
  c.v = norm(sum);
});
const consById = Object.fromEntries(CONSTELLATIONS.map(c => [c.id, c]));
ASTERISMS.forEach(a => {
  const ids = new Set(); a.lines.forEach(l => l.forEach(id => ids.add(id)));
  let sum = [0, 0, 0]; ids.forEach(id => { const v = starById[id].v; sum = [sum[0] + v[0], sum[1] + v[1], sum[2] + v[2]]; });
  a.v = norm(sum);
});
const astById = Object.fromEntries(ASTERISMS.map(a => [a.id, a]));
const planetData = PLANETS.map(p => ({ ...p, p: null, enu: null, dist: 0 }));
const planetById = Object.fromEntries(planetData.map(p => [p.id, p]));
const probeData = PROBES.map(p => ({ ...p, p: null, enu: null, dist: 0, sunDist: 0 }));
const probeById = Object.fromEntries(probeData.map(p => [p.id, p]));
// 距離の表し方（au → km と光の時間）
function distText(au) {
  const km = au * 1.495979e8, sec = au * 499.005;
  const kmT = LANG === 'en' ? (km >= 1e9 ? `about ${(km / 1e9).toFixed(1)} billion km` : `about ${(km / 1e6).toFixed(km >= 1e8 ? 0 : 1)} million km`) : km >= 1e8 ? `約${(km / 1e8).toFixed(km >= 1e9 ? 0 : 1)}億km` : `約${Math.round(km / 1e4).toLocaleString()}万km`;
  const lt = sec < 3600 ? T(`光で約${Math.round(sec / 60)}分`, `${Math.round(sec / 60)} light-minutes`) : sec < 86400 * 2 ? T(`光で約${(sec / 3600).toFixed(1)}時間`, `${(sec / 3600).toFixed(1)} light-hours`) : T(`光で約${(sec / 86400).toFixed(1)}日`, `${(sec / 86400).toFixed(1)} light-days`);
  return T(`地球から ${au.toFixed(au < 10 ? 2 : 1)} au（${kmT}・${lt}）`, `${au.toFixed(au < 10 ? 2 : 1)} au from Earth (${kmT}, ${lt})`);
}
// 拡大すると形が見える天体（deep.js：位置と大きさ、deep-info.js：名前と説明、deep-images.js：写真）
// 呼び名：メシエ番号があればそれ、なければ NGC・IC などのカタログ名（「NGC 7000」のように空ける）。コールドウェル番号は C20 のように添える
const catLabel = s => s ? s.replace(/^(NGC|IC)0*(\d)/, '$1 $2').replace(/\/0*/, '/') : '';
const deepData = DEEP.map(o => {
  const info = DEEP_INFO[o.id] || {}, typeInfo = DEEP_TYPE[o.type] || DEEP_TYPE.Other;
  const v = eqVec(o.ra, o.dec), east = norm(cross([0, 0, 1], v)), north = cross(v, east);
  const isM = /^M\d/.test(o.id), cat = catLabel(o.cat), main = isM ? o.id : (cat || o.id);
  const cw = o.cw ? 'C' + o.cw.join('/') : '';
  const ids = [main, isM && /^(NGC|IC)/.test(o.cat || '') ? cat : '', cw !== main ? cw : ''].filter(Boolean);
  return { ...o, v, east, north, info, typeInfo, main, ids, name: LANG === 'en' ? (info.en || o.en || main) : (info.ja || main), p: null, enu: null, img: null, imgState: 0, drawn: false };
});
const deepById = Object.fromEntries(deepData.map(o => [o.id, o]));
const fmtArc = arcmin => arcmin >= 60 ? `${(arcmin / 60).toFixed(1)}°` : `${Math.round(arcmin)}′`;
// 月の表面の写真（拡大したときだけ読み込む。少し明るくしておく）
let moonPhoto = null, moonPhotoState = 0;
function moonImage() {
  if (moonPhotoState === 2) return moonPhoto;
  if (moonPhotoState === 0 && IMG_CREDITS.moon) {
    moonPhotoState = 1;
    const im = new Image();
    im.onload = () => {
      const S = im.naturalWidth, c = document.createElement('canvas'); c.width = c.height = S;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      x.globalCompositeOperation = 'screen'; x.fillStyle = 'rgb(70,68,62)'; x.fillRect(0, 0, S, S);
      moonPhoto = c; moonPhotoState = 2;
    };
    im.onerror = () => { moonPhotoState = 3; };
    im.src = IMG_CREDITS.moon.src + '?v=' + APP_VERSION;
  }
  return null;
}
// 写真は使うときに読み込み、四角い縁が目立たないよう、まわりをぼかしておく
function deepImage(o) {
  const meta = DEEP_IMAGES[o.id]; if (!meta) return null;
  if (o.imgState === 2) return o.img;
  if (o.imgState === 0) {
    o.imgState = 1;
    const im = new Image();
    im.onload = () => {
      const S = im.naturalWidth, c = document.createElement('canvas'); c.width = c.height = S;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      // 写真の空の明るさ（まん中くらいの明るさ）を差し引き、天体だけが浮かぶようにする
      try {
        const data = x.getImageData(0, 0, S, S), px = data.data, lum = [];
        for (let i = 0; i < px.length; i += 4 * 97) lum.push(px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11);
        lum.sort((p, q) => p - q);
        const bg = lum[(lum.length * 0.5) | 0] * 1.15 + 4, gain = 255 / (255 - bg);
        for (let i = 0; i < px.length; i += 4) { px[i] = (px[i] - bg) * gain; px[i + 1] = (px[i + 1] - bg) * gain; px[i + 2] = (px[i + 2] - bg) * gain; }
        x.putImageData(data, 0, 0);
      } catch (e) { }
      x.globalCompositeOperation = 'destination-in';
      const g = x.createRadialGradient(S / 2, S / 2, S * 0.28, S / 2, S / 2, S * 0.5);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
      o.img = c; o.imgState = 2;
    };
    im.onerror = () => { o.imgState = 3; };
    im.src = meta.file + '?v=' + APP_VERSION;
  }
  return null;
}

// ---- 星座絵（ステラリウムの modern の絵。Stellarium's team、Free Art License） ----
// 絵ごとに目印が3つ（絵の中の画素と、そこに来る星）ある。目印3つのまん中で空に接する平面を考え、
// 絵の画素 → その平面（3点がぴったり重なるアフィン変換）→ 天球の向き、と写す。これで絵のどの点も空の向きが決まる
const ART_ALPHA = 0.5, ART_BELOW = 1, ART_TINT = [150, 182, 255];   // 濃さ・地平線より下の濃さ（空の何倍か）・色
const artData = (typeof CONS_ART === 'undefined' ? [] : CONS_ART).map(([id, file, w, h, an]) => {
  const vs = an.map(a => eqVec(a[2], a[3]));
  const c = norm([vs[0][0] + vs[1][0] + vs[2][0], vs[0][1] + vs[1][1] + vs[2][1], vs[0][2] + vs[1][2] + vs[2][2]]);
  const e1 = norm(cross(Math.abs(c[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1], c)), e2 = cross(c, e1);
  const P = vs.map(v => { const d = dot(v, c); return [dot(v, e1) / d, dot(v, e2) / d]; });
  // 平面の u = a x + b y + e、w = c x + d y + f（x, y は絵の画素）を、目印3つから解く
  const [[x0, y0], [x1, y1], [x2, y2]] = an, det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  const sol = k => {
    const q0 = P[0][k], q1 = P[1][k], q2 = P[2][k];
    const a = ((q1 - q0) * (y2 - y0) - (q2 - q0) * (y1 - y0)) / det, b = ((x1 - x0) * (q2 - q0) - (x2 - x0) * (q1 - q0)) / det;
    return [a, b, q0 - a * x0 - b * y0];
  };
  const o = { id, file, w, h, c, e1, e2, U: sol(0), Wp: sol(1), state: 0, img: null, used: 0, grid: {} };
  // 絵の四すみまでの角度（見えているかの判定に使う）
  o.radius = Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => Math.acos(clamp(dot(artVec(o, x, y), c), -1, 1))));
  return o;
});
function artVec(o, x, y) {
  const u = o.U[0] * x + o.U[1] * y + o.U[2], w = o.Wp[0] * x + o.Wp[1] * y + o.Wp[2];
  return norm([o.c[0] + u * o.e1[0] + w * o.e2[0], o.c[1] + u * o.e1[1] + w * o.e2[1], o.c[2] + u * o.e1[2] + w * o.e2[2]]);
}
// 絵は見えたときに読み込む。白黒の絵の明るさを「透けぐあい」にして、星空になじむ色をつけておく（黒い所は透明になる）
let artFrame = 0;
function artImage(o) {
  o.used = artFrame;
  if (o.state === 2) return o.img;
  if (o.state === 0) {
    o.state = 1;
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      try {
        const data = x.getImageData(0, 0, c.width, c.height), px = data.data;
        for (let i = 0; i < px.length; i += 4) { const l = Math.max(px[i], px[i + 1], px[i + 2]) * px[i + 3] / 255; px[i] = ART_TINT[0]; px[i + 1] = ART_TINT[1]; px[i + 2] = ART_TINT[2]; px[i + 3] = l; }
        x.putImageData(data, 0, 0);
      } catch (e) { o.state = 3; return; }
      o.img = c; o.state = 2;
      // 読み込んだ絵が多くなったら、しばらく（約1秒）画面に出ていないものから手放す（スマホの記憶を使いすぎないように）。
      // いま見えている絵は手放さない（広く見渡すと一度に24枚より多く見えるので、見えている絵まで手放すと、消えては読み直すをくり返してちらつく）
      const held = artData.filter(a => a.state === 2);
      if (held.length > 24) held.filter(a => a.used < artFrame - 60).sort((p, q) => p.used - q.used).slice(0, held.length - 24).forEach(a => { a.img = null; a.state = 0; });
    };
    im.onerror = () => { o.state = 3; };
    im.src = 'img/cons/' + o.file + '?v=' + APP_VERSION;
  }
  return null;
}
// 画面に貼る。小さい絵は目印3つが重なるアフィン変換1回で、大きくてゆがみが目立つ絵は 4×4 に分けた三角形ごとに貼る
// 絵は下書き（artLayer）に描き、半分透かして空に重ねる。地平線より下の絵も、星や線と同じ濃さで描き、上に地面の色が重なってうっすら見える（2026-12-18 利用者の希望）。
// ART_BELOW を 1 より小さくすると、地平線より下だけさらに薄くできる（粗い格子の目かくしを使う）
const artLayer = document.createElement('canvas'), actx = artLayer.getContext('2d');
const artMask = document.createElement('canvas'), amctx = artMask.getContext('2d');
// 分けて貼る絵は、いったん別の下書き（artPiece）に「置きかえ（copy）」で描く。三角形どうしの重なった縁が二重に濃くならず、継ぎ目が見えない
const artPiece = document.createElement('canvas'), apctx = artPiece.getContext('2d');
function drawConsArt(M) {
  artFrame++;
  if (artLayer.width !== cv.width || artLayer.height !== cv.height) { artLayer.width = artPiece.width = cv.width; artLayer.height = artPiece.height = cv.height; }
  actx.setTransform(DPR, 0, 0, DPR, 0, 0); actx.clearRect(0, 0, W, H);
  let drawn = 0;
  const halfDiag = Math.atan(Math.tan(curFov() / 2 * D2R) * Math.hypot(W, H) / H);
  for (const o of artData) {
    const ce = mulMV(M, o.c);
    if (Math.acos(clamp(dot(ce, V.F), -1, 1)) > halfDiag + o.radius) continue;   // 画面の外
    const img = artImage(o); if (!img) continue;
    const at = (x, y) => proj(mulMV(M, artVec(o, x, y)));
    // まず四すみ・まん中の3点だけで、1回のアフィン変換で足りるかを調べる（ずれが2画素未満なら足りる）
    const a = at(0, 0), b = at(o.w, 0), d = at(0, o.h);
    let single = !!(a && b && d);
    if (single) {
      const A = (b[0] - a[0]) / o.w, B = (b[1] - a[1]) / o.w, C = (d[0] - a[0]) / o.h, D = (d[1] - a[1]) / o.h;
      for (const [x, y] of [[o.w, o.h], [o.w / 2, o.h / 2], [o.w / 2, 0], [0, o.h / 2]]) {
        const p = at(x, y); if (!p || Math.hypot(a[0] + A * x + C * y - p[0], a[1] + B * x + D * y - p[1]) > 2) { single = false; break; }
      }
      if (single) {
        actx.save(); actx.transform(A, B, C, D, a[0], a[1]); actx.drawImage(img, 0, 0); actx.restore();
        drawn++; continue;
      }
    }
    const N = 4, dx = o.w / N, dy = o.h / N;
    const g = o.grid[N] || (o.grid[N] = Array.from({ length: (N + 1) * (N + 1) }, (_, k) => artVec(o, (k % (N + 1)) * dx, Math.floor(k / (N + 1)) * dy)));
    const sp = g.map(v => proj(mulMV(M, v)));
    drawn++;
    let bx0 = W, by0 = H, bx1 = 0, by1 = 0;   // この絵を描いた範囲（あとで下書きから写す・消す）
    apctx.setTransform(DPR, 0, 0, DPR, 0, 0); apctx.globalCompositeOperation = 'copy';
    const tri = (p, q, r, sx, sy, A, B, C, D) => {
      // 三角形の内側だけに描く（すき間が出ないよう少しふくらませる）
      const mx = (p[0] + q[0] + r[0]) / 3, my = (p[1] + q[1] + r[1]) / 3, k = pt => { const L = Math.hypot(pt[0] - mx, pt[1] - my) || 1; return [pt[0] + (pt[0] - mx) / L * 0.6, pt[1] + (pt[1] - my) / L * 0.6]; };
      const P = k(p), Q = k(q), R = k(r);
      bx0 = Math.min(bx0, P[0], Q[0], R[0]); by0 = Math.min(by0, P[1], Q[1], R[1]); bx1 = Math.max(bx1, P[0], Q[0], R[0]); by1 = Math.max(by1, P[1], Q[1], R[1]);
      apctx.save(); apctx.beginPath(); apctx.moveTo(P[0], P[1]); apctx.lineTo(Q[0], Q[1]); apctx.lineTo(R[0], R[1]); apctx.closePath(); apctx.clip();
      apctx.transform(A, B, C, D, p[0] - A * sx - C * sy, p[1] - B * sx - D * sy);
      const x0 = Math.max(0, Math.floor(sx - dx - 1)), y0 = Math.max(0, Math.floor(sy - dy - 1)), x1 = Math.min(o.w, Math.ceil(sx + dx + 1)), y1 = Math.min(o.h, Math.ceil(sy + dy + 1));
      apctx.drawImage(img, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      apctx.restore();
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i, p00 = sp[k], p10 = sp[k + 1], p01 = sp[k + N + 1], p11 = sp[k + N + 2];
      if (!p00 || !p10 || !p01 || !p11) continue;
      const xs = [p00[0], p10[0], p01[0], p11[0]], ys = [p00[1], p10[1], p01[1], p11[1]];
      if (Math.max(...xs) < 0 || Math.min(...xs) > W || Math.max(...ys) < 0 || Math.min(...ys) > H) continue;
      if (Math.max(...xs) - Math.min(...xs) > W * 3 || Math.max(...ys) - Math.min(...ys) > H * 3) continue;   // 視点の真後ろ近くで大きく伸びたもの
      const sx = i * dx, sy = j * dy;
      // 左上の三角形（p00・p10・p01）と右下の三角形（p11・p01・p10）
      tri(p00, p10, p01, sx, sy, (p10[0] - p00[0]) / dx, (p10[1] - p00[1]) / dx, (p01[0] - p00[0]) / dy, (p01[1] - p00[1]) / dy);
      const A = (p11[0] - p01[0]) / dx, B = (p11[1] - p01[1]) / dx, C = (p11[0] - p10[0]) / dy, D = (p11[1] - p10[1]) / dy;
      tri(p11, p01, p10, sx + dx, sy + dy, A, B, C, D);
    }
    // 下書きの、この絵を描いた範囲を本番の下書きに重ね、消しておく
    bx0 = Math.max(0, Math.floor(bx0 - 2)); by0 = Math.max(0, Math.floor(by0 - 2)); bx1 = Math.min(W, Math.ceil(bx1 + 2)); by1 = Math.min(H, Math.ceil(by1 + 2));
    if (bx1 > bx0 && by1 > by0) {
      const sx0 = Math.floor(bx0 * DPR), sy0 = Math.floor(by0 * DPR), sw = Math.ceil(bx1 * DPR) - sx0, sh = Math.ceil(by1 * DPR) - sy0;
      actx.save(); actx.setTransform(1, 0, 0, 1, 0, 0); actx.drawImage(artPiece, sx0, sy0, sw, sh, sx0, sy0, sw, sh); actx.restore();
      apctx.setTransform(1, 0, 0, 1, 0, 0); apctx.globalCompositeOperation = 'source-over'; apctx.clearRect(sx0, sy0, sw, sh);
    }
  }
  if (!drawn) return;
  if (ART_BELOW < 1) {
    // 地平線より下は濃さを ART_BELOW 倍に（地面と同じ粗い格子で空か地面かを調べ、なめらかに広げて使う）
    const mw = 64, mh = Math.max(32, Math.round(64 * H / W));
    if (artMask.width !== mw || artMask.height !== mh) { artMask.width = mw; artMask.height = mh; }
    const md = amctx.createImageData(mw, mh), d = md.data;
    for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) {
      const v = unproj((i + 0.5) / mw * W, (j + 0.5) / mh * H);
      d[(j * mw + i) * 4 + 3] = (ART_BELOW + (1 - ART_BELOW) * clamp((v[2] + 0.01) / 0.02, 0, 1)) * 255;
  }
  amctx.putImageData(md, 0, 0);
  actx.save(); actx.setTransform(1, 0, 0, 1, 0, 0); actx.globalCompositeOperation = 'destination-in'; actx.imageSmoothingEnabled = true;
  actx.drawImage(artMask, 0, 0, artLayer.width, artLayer.height); actx.restore();
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = ART_ALPHA; ctx.drawImage(artLayer, 0, 0); ctx.restore();
}
const MW = makeMilkyWay(3600);

// ぼかし用の丸い絵
const blob = document.createElement('canvas'); blob.width = blob.height = 32;
{ const b = blob.getContext('2d'); const g = b.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(190,200,255,1)'); g.addColorStop(1, 'rgba(190,200,255,0)'); b.fillStyle = g; b.fillRect(0, 0, 32, 32); }
// 地面用の小さな下書き
const gcv = document.createElement('canvas'); const gctx = gcv.getContext('2d');

// ---- 画面の大きさ ----
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2.5);
  if (!innerWidth || !innerHeight) return;   // 画面の幅・高さが一瞬 0 になったときは前の大きさのまま
  W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const r = cc.getBoundingClientRect(); cc.width = Math.round(r.width * DPR); cc.height = Math.round(r.height * DPR); cctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  gcv.width = 64; gcv.height = Math.max(32, Math.round(64 * H / W));
}
addEventListener('resize', resize); resize();
// 検索欄の位置と高さを、キーボードに合わせて決める
//  キーボードが出ているとき：方角の表示のすぐ下まで上げ、キーボードのすぐ上までの高さを使う
//  キーボードが出ていないとき：下のボタンにかからない高さにする
const safeProbe = document.createElement('div');
safeProbe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top)';
document.body.append(safeProbe);
function updateVvh() {
  const vv = window.visualViewport, vh = vv ? vv.height : innerHeight, offTop = vv ? vv.offsetTop : 0;
  document.documentElement.style.setProperty('--vvh', vh + 'px');
  const p = $('searchPanel'); if (!p) return;
  const safeTop = parseFloat(getComputedStyle(safeProbe).paddingTop) || 0, land = innerWidth > innerHeight;
  const keyboard = innerHeight - vh > 120;
  const top = safeTop + (keyboard ? (land ? 8 : 64) : (land ? 50 : 120));
  p.style.top = (offTop + top) + 'px';
  p.style.maxHeight = Math.max(140, keyboard ? vh - top - 8 : innerHeight - top - (land ? 10 : 110)) + 'px';
}
if (window.visualViewport) { visualViewport.addEventListener('resize', updateVvh); visualViewport.addEventListener('scroll', updateVvh); }
addEventListener('resize', updateVvh);
document.addEventListener('focusin', () => setTimeout(updateVvh, 300));
document.addEventListener('focusout', () => setTimeout(updateVvh, 300));

// ---- 向き（視線） ----
let V = { R: [1, 0, 0], U: [0, 0, 1], F: [0, 1, 0] };
let target = null;
function orthoView(F, U) { F = norm(F); U = norm([U[0] - F[0] * dot(U, F), U[1] - F[1] * dot(U, F), U[2] - F[2] * dot(U, F)]); return { F, U, R: cross(F, U) }; }

function screenAngle() {
  if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
  return typeof window.orientation === 'number' ? window.orientation : 0;
}

// センサーの値（alpha, beta, gamma）→ 視線の向き
function viewFromEuler(alphaDeg, betaDeg, gammaDeg) {
  const a = alphaDeg * D2R, b = betaDeg * D2R, g = gammaDeg * D2R;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  // R = Rz(alpha)·Rx(beta)·Ry(gamma)：スマホの軸を [東,北,上] で表す
  const c0 = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg];  // スマホの右
  const c1 = [-cb * sa, ca * cb, sb];                                   // スマホの上
  const c2 = [ca * sg + cg * sa * sb, sa * sg - ca * cg * sb, cb * cg];  // 画面から手前
  const th = screenAngle() * D2R, ct = Math.cos(th), s = Math.sin(th);
  const U = [s * c0[0] + ct * c1[0], s * c0[1] + ct * c1[1], s * c0[2] + ct * c1[2]];
  return orthoView([-c2[0], -c2[1], -c2[2]], U);
}
// 方位を d（ラジアン、時計回り）だけ回す
function rotAz(v, d) { const c = Math.cos(d), s = Math.sin(d); return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]]; }
function rotView(view, d) { return orthoView(rotAz(view.F, d), rotAz(view.U, d)); }
// 向きを比べるための方位（真上・真下を向いているときは画面の上方向で比べる）
function refAz(view) { const v = Math.abs(view.F[2]) < 0.8 ? view.F : view.U; return Math.atan2(v[0], v[1]); }
const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));

// 向きの読み方
//  向きはジャイロ中心のセンサー（手で動かしても揺れにくい）で読み、北の方角だけを方位センサー（磁気）でゆっくり合わせる。
//  Android の Chrome では、向きを「回転そのもの（クォータニオン）」で受け取る（RelativeOrientationSensor / AbsoluteOrientationSensor）。
//  3つの角度（alpha・beta・gamma）で受け取る方式は、スマホを立てた姿勢（地平線を見るとき）で値が大きく揺れる（ジンバルロック）ため。
//  クォータニオンが使えない端末（iPhone など）は、3つの角度の方式を使う。
const sens = { rel: null, relT: 0, abs: null, absT: 0, yaw: null, yawT: 0, ios: false, eulerAbs: null, eulerAbsT: 0, northLock: false, lockDelta: null, resync: null, cYaw: null, dHist: [] };
const qs = { on: false, lastT: 0, conv: 0, votes: 0, startT: 0, count: 0 };   // conv: 1 = そのまま, -1 = 逆回転（向きの決まりを最初に確かめる）

// ---- 手で北を合わせたあとの「北の固定」と、磁気の乱れの見張り ----
//  手で方角を合わせたら（「いま北を向いている」・方角のスライダー）、そのあとはコンパスで北を合わせ直さず、ジャイロだけで追う。
//  コンパスが合わせ直すと、合わせた瞬間のジャイロのずれや磁気の乱れの分だけ、合わせた方角が崩れていくため。
//  固定するときに「固定した北が、コンパスだけで求めた北から何度ずれているか」（lockDelta）を覚えておく。
//  画面を消したり、ほかのアプリから戻ってきたりしたときは、ジャイロの基準が変わっていることがある（iPhone で、戻ると方角が大きく狂った）。
//  そこで戻ったら古い北は使わず、コンパスを1秒ほど読めた時点で「コンパスの北＋覚えておいたずれ」に置き直す（resync）。
//  iPhone はスマホを水平に近づけたときしかコンパスを読まないので、読めるまでは「水平にしてください」と出す。
//  固定と覚えたずれはスマホの中に残し（hoshizora.northlock）、アプリを開き直したときも、戻ったときと同じように置き直す。
//  （アプリを閉じるとジャイロの向きは消えるので、開き直した直後の北はコンパスで決めるしかない。コンパスの狂い方が変わっていればずれる）
//  d：コンパスから求めた「北のずれ」。戻り値が true なら、合わせ直してよい
function compassSample(now, d) {
  const h = sens.dHist; h.push({ t: now, d }); while (h.length && now - h[0].t > 4000) h.shift();
  // コンパスだけで求めた北のずれ（cYaw）。固定している間も追い続ける（固定し直すときの lockDelta に使う）
  const dt = Math.min(0.2, (now - (sens.cT || now)) / 1000); sens.cT = now;
  if (sens.cYaw == null) { sens.cYaw = d; sens.c0 = now; }
  else { const tau = now - sens.c0 < 3000 ? 1 : 20; sens.cYaw = wrapPi(sens.cYaw + wrapPi(d - sens.cYaw) * (1 - Math.exp(-dt / tau))); }
  if (sens.resync) {
    const c = sens.resync; if (!c.t0) c.t0 = now;
    c.ds.push(d);
    if (now - c.t0 > 1000 && c.ds.length >= 5) {
      const base = c.ds[0], offs = c.ds.map(x => wrapPi(x - base)).sort((a, b) => a - b);
      const m = wrapPi(base + offs[offs.length >> 1]);   // 読んだ値のまん中（はずれ値に強い）
      sens.resync = null; sens.cYaw = m; sens.c0 = now - 3000;
      if (c.relock) sens.lockDelta = wrapPi(sens.yaw - m);   // 読んでいる途中で手で合わせ直した → いまの北を正として、ずれを覚え直す
      else if (sens.northLock && sens.lockDelta != null) sens.yaw = wrapPi(m + sens.lockDelta);
      else { sens.northLock = false; sens.yaw = m; sens.yaw0 = now - 3000; }
      saveLock();
    }
    return false;
  }
  return !sens.northLock;
}
function lockNorth() {
  if (sens.yaw != null && st.sensor === 'fused') {
    sens.northLock = true;
    if (sens.resync) sens.resync.relock = true;
    else { sens.lockDelta = sens.cYaw != null ? wrapPi(sens.yaw - sens.cYaw) : null; saveLock(); }
  }
}
function unlockNorth() { sens.northLock = false; sens.lockDelta = null; sens.yaw0 = performance.now(); saveLock(); }
function saveLock() {
  try {
    if (sens.northLock && sens.lockDelta != null) localStorage.setItem('hoshizora.northlock', JSON.stringify({ d: sens.lockDelta }));
    else localStorage.removeItem('hoshizora.northlock');
  } catch (e) { }
}
// 前に固定した北を戻す（コンパスを1秒ほど読めたら「コンパスの北＋覚えたずれ」に置く）
try {
  const s = JSON.parse(localStorage.getItem('hoshizora.northlock') || 'null');
  if (s && isFinite(s.d)) { sens.northLock = true; sens.lockDelta = s.d; sens.resync = { ds: [] }; }
} catch (e) { }
const northUnknown = () => st.sensor === 'rel' || (st.sensor === 'fused' && sens.yaw == null);
// 磁気が乱れているか（iPhone はコンパスの誤差、ほかはコンパスの値の揺れ）。乱れていなければ null
function compassTrouble() {
  if (sens.ios && sens.iosAcc != null && (sens.iosAcc < 0 || sens.iosAcc > 20)) return { acc: sens.iosAcc };
  const now = performance.now(), xs = sens.dHist.filter(x => now - x.t < 4000).map(x => x.d * R2D);
  if (xs.length >= 8 && spread(xs) > 12) return { spread: Math.round(spread(xs)) };
  return null;
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  sens.dHist.length = 0; sens.yaw0 = performance.now();
  if (sens.yaw == null) return;
  // 戻ってきたら、コンパスを読み直して北を置き直す（固定していても、ジャイロの基準が変わっていることがあるため）
  sens.resync = { ds: [] };
  clearTimeout(sens.resyncHint);
  sens.resyncHint = setTimeout(() => {
    if (!sens.resync || document.visibilityState !== 'visible') return;
    toast(sens.ios ? T('北を合わせ直しています。スマホを一度、水平に近づけてください', 'Re-aligning north. Please hold the phone closer to flat for a moment')
      : T('北を合わせ直しています。スマホを少しの間、止めてください', 'Re-aligning north. Please hold the phone still for a moment'));
  }, 1500);
});

// ジャイロ（rel）と方位センサー（abs）をまとめて、画面の向きを決める
function fuse(now, fromAbs) {
  // 「北のずれ」を合わせる。最初の3秒は素早く（約1秒）、そのあとは約20秒かけてゆっくり合わせる
  // （磁気の北は揺れやすいので、ゆっくりにして画面が左右に流れないようにする。ジャイロ自体のずれはとても小さい）
  // 方位センサーの傾きがジャイロと3°以上ちがうとき（手を動かしている最中）は使わない
  if (fromAbs && sens.abs && sens.rel && now - sens.relT < 300) {
    const d = wrapPi(refAz(sens.abs) - refAz(sens.rel));
    if (sens.yaw == null) { sens.yaw = d; sens.yawT = now; sens.yaw0 = now; }
    else {
      const a = sens.abs, r = sens.rel;
      const tilt = Math.max(Math.abs(a.F[2] - r.F[2]), Math.abs(a.U[2] - r.U[2]), Math.abs(a.R[2] - r.R[2])) * R2D;
      const dt = Math.min(0.2, (now - (sens.yawT || now)) / 1000); sens.yawT = now;
      const tau = now - sens.yaw0 < 3000 ? 1 : 20;
      if (tilt < 3 && compassSample(now, d)) sens.yaw = wrapPi(sens.yaw + wrapPi(d - sens.yaw) * (1 - Math.exp(-dt / tau)));
    }
  }
  const relOk = sens.rel && now - sens.relT < 500, absOk = sens.abs && now - sens.absT < 500;
  let mode, view;
  if (relOk && sens.yaw != null) { mode = 'fused'; view = rotView(sens.rel, sens.yaw); }
  else if (absOk) { mode = 'abs'; view = sens.abs; }
  else if (relOk) { mode = 'rel'; view = sens.rel; }     // 北が分からない
  else return;
  st.sensor = mode;
  // Android の方位センサーは磁気の北が基準。現在地の偏角で真北に直す（日本では西へ約6〜10°）。
  // iPhone の方位（webkitCompassHeading）は真北が基準なので直さない（2026-12-19、利用者の iPhone で確かめた：
  // 「真北を使用」がオンのコンパスアプリが 0° のとき、スマホを動かさずに受け取った値が 1.0°。偏角を足すと西へ約8°ずれていた）。
  // 北が分からないモード（rel）は方位を使っていないので直さない
  target = rotView(view, (st.headingOffset + declUsed(mode)) * D2R);
}
function declUsed(mode = st.sensor) { return mode === 'rel' || sens.ios ? 0 : st.decl; }

// 3つの角度で受け取る方式
function onOrient(e, isAbs) {
  if (e.beta == null || e.gamma == null) return;
  const now = performance.now();
  sens.eulerCount = (sens.eulerCount || 0) + 1;
  const useEuler = !(qs.on && now - qs.lastT < 500);   // クォータニオンが届いている間は使わない
  if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) {
    // iPhone：1つの値に、ジャイロの向き（alpha は起動時の向きが基準）と方位（webkitCompassHeading）の両方が入っている
    sens.ios = true;
    if (e.alpha == null) return;
    sens.rel = viewFromEuler(e.alpha, e.beta, e.gamma); sens.relT = now;
    // iPhone の方位は「スマホの上端が向いている方位」。スマホを立てる（地平線を見る）と上端が真上を向き、方位が定まらず大きく揺れる。
    // そこで、スマホが水平に近い（上端の傾きが約48°以内）ときだけ北を合わせ、立てている間はジャイロだけで向きを保つ
    const acc = e.webkitCompassAccuracy;
    sens.iosHeading = e.webkitCompassHeading; sens.iosAcc = acc;
    sens.iosUsable = Math.abs(Math.sin(e.beta * D2R)) < 0.75 && (acc == null || (acc >= 0 && acc <= 30));
    if (sens.iosUsable) {
      const a = e.alpha * D2R, cb = Math.cos(e.beta * D2R);
      const topAz = Math.atan2(-cb * Math.sin(a), Math.cos(a) * cb);   // スマホの上端の向き（ジャイロ側）
      const d = wrapPi(e.webkitCompassHeading * D2R - topAz);
      if (sens.yaw == null) { sens.yaw = d; sens.yaw0 = now; }
      else if (compassSample(now, d)) {
        const dt = Math.min(0.2, (now - (sens.yawT || now)) / 1000), tau = now - sens.yaw0 < 3000 ? 1 : 20;
        sens.yaw = wrapPi(sens.yaw + wrapPi(d - sens.yaw) * (1 - Math.exp(-dt / tau)));
      }
      sens.yawT = now;
    }
    fuse(now, false);   // 北のずれは上で合わせたので、ここでは合わせない
  } else if (isAbs || e.absolute === true) {
    if (e.alpha == null) return;
    const v = viewFromEuler(e.alpha, e.beta, e.gamma);
    sens.eulerAbs = v; sens.eulerAbsT = now;
    if (useEuler) { sens.abs = v; sens.absT = now; fuse(now, true); }
  } else {
    if (e.alpha == null || !useEuler) return;
    sens.rel = viewFromEuler(e.alpha, e.beta, e.gamma); sens.relT = now;
    fuse(now, false);
  }
}

// クォータニオンで受け取る方式（referenceFrame: 'screen' なので、画面の向きは自動で反映される）
function quatView(q, inverse) {
  let [x, y, z, w] = q; if (inverse) { x = -x; y = -y; z = -z; }
  const c1 = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)];   // 画面の上
  const c2 = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];   // 画面から手前
  return orthoView([-c2[0], -c2[1], -c2[2]], c1);
}
// 最初に、3つの角度の方式と見比べて、回転の向きの決まりを確かめる。
// 比べるのは「上下方向の成分」だけ（3つの角度の方式でも、立てた姿勢で揺れない部分）。3回続けて合えば決める。
// 2秒たっても決まらなければ、規格どおりの向き（そのまま）を使う
function decideQuat(q) {
  const now = performance.now();
  if (!qs.startT) qs.startT = now;
  if (now - qs.startT > 2000) { qs.conv = 1; qs.decided = T('時間切れ（規格どおり）', 'timed out (standard)'); return; }
  const e = sens.eulerAbs; if (!e || now - sens.eulerAbsT > 300) return;
  const a = quatView(q, false), b = quatView(q, true);
  const errA = Math.abs(a.U[2] - e.U[2]) + Math.abs(a.R[2] - e.R[2]) + Math.abs(a.F[2] - e.F[2]);
  const errB = Math.abs(b.U[2] - e.U[2]) + Math.abs(b.R[2] - e.R[2]) + Math.abs(b.F[2] - e.F[2]);
  if (Math.abs(errA - errB) < 0.3) return;   // 見分けがつかない姿勢
  if (errA < errB && errA < 0.2) { qs.votes = Math.max(0, qs.votes) + 1; if (qs.votes >= 3) { qs.conv = 1; qs.decided = T('確認済み（そのまま）', 'confirmed (normal)'); } }
  else if (errB < errA && errB < 0.2) { qs.votes = Math.min(0, qs.votes) - 1; if (qs.votes <= -3) { qs.conv = -1; qs.decided = T('確認済み（逆向き）', 'confirmed (inverse)'); } }
}
function startQuatSensors() {
  if (!('RelativeOrientationSensor' in window) || !('AbsoluteOrientationSensor' in window)) { qs.error = T('この端末・ブラウザでは使えない', 'not available on this device/browser'); return; }
  try {
    const opt = { frequency: 60, referenceFrame: 'screen' };
    const rel = new RelativeOrientationSensor(opt), abs = new AbsoluteOrientationSensor(opt);
    const stop = ev => { qs.on = false; qs.error = (ev && ev.error && (ev.error.name || ev.error.message)) || T('エラー', 'error'); try { rel.stop(); abs.stop(); } catch (e) { } };
    rel.addEventListener('error', stop); abs.addEventListener('error', stop);
    abs.addEventListener('reading', () => {
      if (!abs.quaternion) return;
      if (!qs.conv) { decideQuat(abs.quaternion); return; }
      const now = performance.now();
      sens.abs = quatView(abs.quaternion, qs.conv < 0); sens.absT = now; qs.on = true; qs.lastT = now; qs.count++;
      fuse(now, true);
    });
    rel.addEventListener('reading', () => {
      if (!rel.quaternion || !qs.conv) return;
      const now = performance.now();
      sens.rel = quatView(rel.quaternion, qs.conv < 0); sens.relT = now; qs.on = true; qs.lastT = now;
      fuse(now, false);
    });
    rel.start(); abs.start();
  } catch (e) { qs.on = false; }
}

// ---- 手ぶれ補正（One Euro フィルター） ----
// 止めて見ているとき（ゆっくりした小さな動き＝手の震え）は強くならし、速く動かしたときはならしを弱めて素早くついていく。
//  min：止まっているときのならし（小さいほど強い。単位 Hz）、beta：速く動かしたときにどれだけならしを弱めるか
//  速く動かしたときの遅れは最大でおよそ 1/(2π·beta) 度（中で約3°）
const STAB = { weak: { min: 2.0, beta: 0.08 }, mid: { min: 0.9, beta: 0.05 }, strong: { min: 0.45, beta: 0.035 } };
const stab = { prev: null, speed: 0, t: 0 };
const angleBetween = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) * R2D;
function smoothFactor(now) {
  const dt = clamp((now - (stab.t || now - 16)) / 1000, 0.004, 0.1); stab.t = now;
  // 目標の向きの変わる速さ（度/秒）。手の震えの細かい上下で速さが跳ねないよう、速さ自体も 1Hz でならす
  let raw = 0;
  if (stab.prev) raw = (angleBetween(stab.prev.F, target.F) + 0.5 * angleBetween(stab.prev.U, target.U)) / dt;
  stab.prev = target;
  const ad = 1 / (1 + 1 / (2 * Math.PI * 1 * dt));
  stab.speed += (raw - stab.speed) * ad;
  let { min, beta } = STAB[st.stab] || STAB.mid;
  const zoom = BASEFOV / curFov();
  if (zoom > 1) min /= Math.sqrt(zoom);                 // 拡大するほど揺れが目立つので、強くならす
  if (st.camera) { min = Math.max(min, 2.5); beta = Math.max(beta, 0.08); }   // カメラ重ねの間は映像とずれないよう弱める
  const cutoff = min + beta * stab.speed;
  return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
}

function updateView() {
  if (st.paused) return;   // 一時停止中は向きを止める（指でなぞったときだけ動かす）
  if (st.sensor === 'fused' || st.sensor === 'abs' || st.sensor === 'rel') {
    if (!target) return;
    const k = smoothFactor(performance.now());
    if (dot(V.F, target.F) < 0.3) V = target;
    else V = orthoView(lerp3(V.F, target.F, k), lerp3(V.U, target.U, k));
  } else {
    const az = st.drag.az * D2R, al = st.drag.alt * D2R;
    const F = [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)];
    const R = [Math.cos(az), -Math.sin(az), 0];
    V = { F, R, U: cross(R, F) };
  }
}

// ---- 投影（画面の位置へ） ----
let K = 1, gnomonic = false, pxPerRad = 1;
function curFov() { return st.camera ? st.camFov : st.fov; }
function setupProj() {
  gnomonic = st.camera;      // カメラに重ねるときは、カメラと同じ写り方
  const h = curFov() / 2 * D2R;
  K = (H / 2) / (gnomonic ? Math.tan(h) : Math.tan(h / 2));
  pxPerRad = gnomonic ? K : K / 2;
}
// 大気の浮き上がり（大気差）：地平線近くの天体は、空気で実際より高く見える（地平線で約0.5°、高さ10°で約0.09°）。
//  Sæmundsson の式（本当の高さ h から、浮き上がりの量を分で出す。気温10℃・1気圧の目安）。地平線より下は −1° の値から −3° にかけて 0 へ。
function refrDeg(h) {
  if (h > 89) return 0;
  const hh = Math.max(h, -1), R = 1.02 / Math.tan((hh + 10.3 / (hh + 5.11)) * D2R) / 60;
  return h >= -1 ? R : R * clamp((h + 3) / 2, 0, 1);
}
function refr(v) {
  if (v[2] > 0.95) return v;   // 高さ72°より上は 0.3分未満なので省く
  const h = Math.asin(clamp(v[2], -1, 1)) * R2D, R = refrDeg(h); if (!R) return v;
  const hz = Math.hypot(v[0], v[1]); if (hz < 1e-9) return v;
  const h2 = (h + R) * D2R, c = Math.cos(h2) / hz;
  return [v[0] * c, v[1] * c, Math.sin(h2)];
}
// 天体は大気の浮き上がりを入れて、地平線・方角は入れずに（projRaw）画面の位置へ
function proj(v) { return projRaw(refr(v)); }
function projRaw(v) {
  const x = dot(v, V.R), y = dot(v, V.U), f = dot(v, V.F);
  let u, w;
  if (gnomonic) { if (f < 0.02) return null; u = x / f; w = y / f; }
  else { if (f < -0.7) return null; u = x / (1 + f); w = y / (1 + f); }
  return [W / 2 + u * K, H / 2 - w * K];
}
function unproj(sx, sy) {
  const u = (sx - W / 2) / K, w = (H / 2 - sy) / K;
  let x, y, f;
  if (gnomonic) { const n = Math.hypot(u, w, 1); x = u / n; y = w / n; f = 1 / n; }
  else { const r2 = u * u + w * w; f = (1 - r2) / (1 + r2); x = 2 * u / (1 + r2); y = 2 * w / (1 + r2); }
  return [x * V.R[0] + y * V.U[0] + f * V.F[0], x * V.R[1] + y * V.U[1] + f * V.F[1], x * V.R[2] + y * V.U[2] + f * V.F[2]];
}
const onScreen = (p, m = 0) => p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;

// ---- 描く ----
const FONT = '"Hiragino Sans","Yu Gothic UI","Meiryo",system-ui,sans-serif';
const picks = [];
let segs = [];
let sunP = null, moonP = null, sunEnu = null, moonEnu = null, moonInfo = null;

let lastM = eqToEnuMatrix(0, 35);   // 説明で使う最新の変換行列（J2000 の向き → 地平の向き）
let precM = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];   // 歳差（J2000 → その日）
function draw(M, jd) {
  lastM = M;
  picks.length = 0; segs = [];
  // 太陽と月の式はその日の向きで出るので、J2000 の向きにそろえる（M に歳差が入っているため）
  const PT = transpose(precM), sun0 = sunPosition(jd), moon0 = moonPosition(jd);
  const sun = { ...sun0, vec: mulMV(PT, sun0.vec) }, moon = { ...moon0, vec: mulMV(PT, moon0.vec) };
  sunEnu = mulMV(M, sun.vec); moonEnu = mulMV(M, moon.vec);
  const sunAlt = Math.asin(sunEnu[2]) * R2D;
  const day = sunAlt > -6;
  const zoom = BASEFOV / curFov();

  // 背景
  if (st.camera) ctx.clearRect(0, 0, W, H);
  else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (day) { g.addColorStop(0, '#10244f'); g.addColorStop(1, '#091538'); } else { g.addColorStop(0, '#030614'); g.addColorStop(1, '#0a1030'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (day) { const p = proj(sunEnu); if (p) { const R = Math.max(W, H) * 0.7; const sg = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], R); sg.addColorStop(0, 'rgba(90,140,230,.5)'); sg.addColorStop(1, 'rgba(90,140,230,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H); } }
  }

  // 天の川
  const mwR = 9 * clamp(zoom, 0.6, 2.5), mwK = st.camera ? 0.45 : 1;
  for (const m of MW) {
    const p = proj(mulMV(M, m.v)); if (!onScreen(p, 20)) continue;
    ctx.globalAlpha = m.a * 0.16 * mwK; ctx.drawImage(blob, p[0] - mwR, p[1] - mwR, mwR * 2, mwR * 2);
    ctx.globalAlpha = m.a * 0.9 * mwK; ctx.fillStyle = '#dfe3ff'; ctx.fillRect(p[0], p[1], 0.8, 0.8);
  }
  ctx.globalAlpha = 1;

  // 星座絵（星・星座の線より下に描く。地平線より下は薄くして、その上に地面を重ねる）
  if (st.showArt) drawConsArt(M);

  // 星雲・星団・銀河：小さく見えるうちは楕円の印、拡大して大きく見えると写真で形を見せる
  for (const o of deepData) {
    o.drawn = false;
    const v = mulMV(M, o.v), p = proj(v); o.p = p; o.enu = v;
    if (!p) continue;
    const sizePx = o.maj / 60 * D2R * pxPerRad;                 // 長径が画面で何ピクセルか
    if (!onScreen(p, sizePx + 40)) continue;
    if (sizePx <= 12 && (o.mag ?? 9) > view.lim + 1.5) continue;   // 小さくて暗いものは出さない
    // 天体の場所での「北」と「東」の画面上の向き（1ラジアンあたりのピクセル）
    const eps = 0.002;
    const pn = proj(mulMV(M, [o.v[0] + o.north[0] * eps, o.v[1] + o.north[1] * eps, o.v[2] + o.north[2] * eps]));
    const pe = proj(mulMV(M, [o.v[0] + o.east[0] * eps, o.v[1] + o.east[1] * eps, o.v[2] + o.east[2] * eps]));
    if (!pn || !pe) continue;
    const ns = [(pn[0] - p[0]) / eps, (pn[1] - p[1]) / eps], es = [(pe[0] - p[0]) / eps, (pe[1] - p[1]) / eps];
    const fade = clamp((sizePx - 12) / 36, 0, 1), meta = DEEP_IMAGES[o.id];
    if (fade > 0 && meta) {
      const im = deepImage(o);
      if (im) {
        // 写真は北が上・東が左。画面の北・東の向きに合わせて回し、空での大きさに合わせて拡大する
        const S = im.width, k = meta.fov * D2R / S;
        const a = -es[0] * k, b = -es[1] * k, c = -ns[0] * k, d = -ns[1] * k;
        ctx.save(); ctx.globalAlpha = fade * (st.camera ? 0.8 : 0.95); ctx.globalCompositeOperation = 'screen';
        ctx.transform(a, b, c, d, p[0] - (a + c) * S / 2, p[1] - (b + d) * S / 2);
        ctx.drawImage(im, 0, 0); ctx.restore();
      }
    }
    if (fade < 1) {
      const majR = Math.max(3, sizePx / 2), minR = Math.max(2.5, majR * (o.min / o.maj)), pa = (o.pa || 0) * D2R;
      const dx = ns[0] * Math.cos(pa) + es[0] * Math.sin(pa), dy = ns[1] * Math.cos(pa) + es[1] * Math.sin(pa);
      ctx.globalAlpha = 1 - fade; ctx.strokeStyle = 'rgba(200,210,255,.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(p[0], p[1], majR, minR, Math.atan2(dy, dx), 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    o.drawn = true;
    picks.push({ kind: 'deep', id: o.id, x: p[0], y: p[1], r: Math.max(sizePx / 2, 12), pri: 2 });
  }

  // 星（HYG の星。拡大するほど暗い星まで出す）
  view.lim = clamp(5.5 + 4 * Math.log10(zoom), 4.5, 9);
  view.M = M;
  if (view.lim > 6.4) ensureDeep();
  forVisibleStars((S, k, p) => {
    const mag = S.mag[k], d = view.lim + 0.5 - mag;
    const r = 0.45 + 0.55 * Math.pow(d, 0.95);
    const col = S.col[k];
    if (mag < 2.3) {
      const gr = r * 4.5; const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], gr);
      g.addColorStop(0, `rgba(${col},.85)`); g.addColorStop(0.25, `rgba(${col},.28)`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], gr, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = clamp(0.25 + (view.lim - mag) * 0.6, 0.25, 1);
    ctx.fillStyle = `rgb(${col})`;
    if (r < 1.1) ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
    else { ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill(); }
  });
  ctx.globalAlpha = 1;
  // 名前のある星・星座の線に使う星（位置だけ計算し、タップで選べるようにする）
  for (const s of starData) {
    s.enu = mulMV(M, s.v); s.p = proj(s.enu);
    if (s.name && onScreen(s.p, 20) && s.mag <= view.lim + 0.5) picks.push({ kind: 'star', id: s.id, x: s.p[0], y: s.p[1], r: 4, pri: 2 });
  }

  // 地面（地平線より下）
  drawGround();

  // 星座の線・星の並び（大三角など）の線
  const sel = st.selected || {};
  const drawFigures = (list, kind, normal, picked, width, dash) => {
    if (!st.showCons && sel.kind !== kind) return;
    ctx.save(); if (dash) ctx.setLineDash(dash);
    for (const c of list) {
      const on = sel.kind === kind && sel.id === c.id; if (!st.showCons && !on) continue;
      ctx.strokeStyle = on ? picked : normal; ctx.lineWidth = on ? width + 1 : width;
      ctx.beginPath();
      for (const [a, b] of c.lines) {
        const pa = starById[a].p, pb = starById[b].p; if (!pa || !pb) continue;
        const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]); if (L > Math.max(W, H) * 1.5 || L < 1) continue;
        const gap = Math.min(6, L / 3), ux = (pb[0] - pa[0]) / L, uy = (pb[1] - pa[1]) / L;
        ctx.moveTo(pa[0] + ux * gap, pa[1] + uy * gap); ctx.lineTo(pb[0] - ux * gap, pb[1] - uy * gap);
        segs.push({ kind, id: c.id, a: pa, b: pb });
      }
      ctx.stroke();
    }
    ctx.restore();
  };
  drawFigures(CONSTELLATIONS, 'cons', 'rgba(130,185,255,.6)', 'rgba(255,211,110,.95)', 1.2, null);
  drawFigures(ASTERISMS, 'ast', 'rgba(255,205,120,.55)', 'rgba(255,225,150,1)', 1.4, [6, 5]);

  // 星の名前
  if (st.showNames) {
    ctx.font = `11px ${FONT}`; ctx.fillStyle = '#ffe7ad';
    for (const s of starData) if (s.name && onScreen(s.p)) ctx.fillText(s.name, s.p[0] + 8, s.p[1] + 4);
    ctx.fillStyle = 'rgba(220,225,255,.85)';
    for (const o of deepData) if (o.drawn && onScreen(o.p)) ctx.fillText(o.name, o.p[0] + 10, o.p[1] + 4);
  }
  // 星座の名前
  if (st.showCons) {
    ctx.font = `bold 13px ${FONT}`; ctx.fillStyle = '#9cc7ff';
    for (const c of CONSTELLATIONS) {
      const p = proj(mulMV(M, c.v)); if (!onScreen(p)) continue;
      const w = ctx.measureText(c.name).width; ctx.fillText(c.name, p[0] - w / 2, p[1]);
      picks.push({ kind: 'cons', id: c.id, x: p[0], y: p[1] - 4, r: Math.max(14, w / 2), pri: 1.5 });
    }
    ctx.font = `bold 12px ${FONT}`; ctx.fillStyle = '#ffd98a';
    for (const a of ASTERISMS) {
      const p = proj(mulMV(M, a.v)); if (!onScreen(p)) continue;
      const w = ctx.measureText(a.name).width; ctx.fillText(a.name, p[0] - w / 2, p[1] + 16);
      picks.push({ kind: 'ast', id: a.id, x: p[0], y: p[1] + 12, r: Math.max(14, w / 2), pri: 1.6 });
    }
  }

  // 太陽
  sunP = proj(sunEnu);
  if (onScreen(sunP, 30)) {
    const r = Math.max(9, 0.27 * D2R * pxPerRad), [x, y] = sunP;
    ctx.fillStyle = '#ffd36e'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * (r + 4), y + Math.sin(a) * (r + 4)); ctx.lineTo(x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10)); ctx.stroke(); }
    ctx.font = `bold 12px ${FONT}`; ctx.fillStyle = '#ffe08a'; ctx.fillText(T('太陽', 'Sun'), x + r + 14, y - 2);
    ctx.font = `10.5px ${FONT}`; ctx.fillText(T('直接見ないで', "Don't look directly"), x + r + 14, y + 12);
    picks.push({ kind: 'sun', id: 'sun', x, y, r: r + 10, pri: 3 });
  }

  // 月（満ち欠けつき）
  const phase = ((moon.lam - sun.lam) % 360 + 360) % 360;
  moonInfo = { age: phase / 360 * 29.53, illum: (1 - Math.cos(phase * D2R)) / 2, phase };
  moonP = proj(moonEnu);
  if (onScreen(moonP, 30)) {
    const r = Math.max(9, 0.26 * D2R * pxPerRad), [x, y] = moonP;
    const toward = proj(norm(lerp3(moonEnu, sunEnu, 0.03)));
    const ang = toward ? Math.atan2(toward[1] - y, toward[0] - x) : 0;
    const k = 1 - 2 * moonInfo.illum;
    // 光っている部分の形（太陽の側に半円＋明暗の境目の楕円）。回転は「太陽の方向が右」
    const litPath = () => {
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      if (k > 0) ctx.ellipse(0, 0, r * k, r, 0, Math.PI / 2, -Math.PI / 2, true);
      else ctx.ellipse(0, 0, r * -k, r, 0, Math.PI / 2, Math.PI * 1.5, false);
    };
    const photo = r >= 14 ? moonImage() : null;   // 拡大して大きく見えるときは月の写真
    const fade = photo ? clamp((r - 14) / 10, 0, 1) : 0;
    if (fade > 0) {
      // 写真は北が上・東が左（地球から見た月）。月の北極はほぼ黄道の北を向くので、黄道の北に合わせて回す
      const mv = moon.vec, ep = 23.439 * D2R, eclPole = [0, -Math.sin(ep), Math.cos(ep)];
      const east = norm(cross(eclPole, mv)), north = cross(mv, east), eps = 0.002;
      const pn = proj(mulMV(M, [mv[0] + north[0] * eps, mv[1] + north[1] * eps, mv[2] + north[2] * eps]));
      const pe = proj(mulMV(M, [mv[0] + east[0] * eps, mv[1] + east[1] * eps, mv[2] + east[2] * eps]));
      if (pn && pe) {
        const nl = Math.hypot(pn[0] - x, pn[1] - y) || 1, el = Math.hypot(pe[0] - x, pe[1] - y) || 1;
        const nu = [(pn[0] - x) / nl, (pn[1] - y) / nl], eu = [(pe[0] - x) / el, (pe[1] - y) / el];
        const S = photo.width, s = r / (0.485 * S);   // 写真の月の半径は幅の約48.5%
        ctx.save(); ctx.globalAlpha = fade;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
        const a = -eu[0] * s, b = -eu[1] * s, c = -nu[0] * s, d = -nu[1] * s;
        ctx.transform(a, b, c, d, x - (a + c) * S / 2, y - (b + d) * S / 2);
        ctx.drawImage(photo, 0, 0);
        ctx.restore();
        // 影の部分を暗くする（いまの満ち欠けどおり）
        ctx.save(); ctx.globalAlpha = fade; ctx.translate(x, y); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(6,8,22,.9)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); litPath(); ctx.fill('evenodd');
        ctx.restore();
      }
    }
    if (fade < 1) {
      ctx.save(); ctx.globalAlpha = 1 - fade; ctx.translate(x, y); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(60,66,90,.9)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#f4efd8'; ctx.beginPath(); litPath(); ctx.fill();
      ctx.restore();
    }
    ctx.font = `bold 12px ${FONT}`; ctx.fillStyle = '#f4efd8'; ctx.fillText(T('月', 'Moon'), x + r + 6, y + 4);
    picks.push({ kind: 'moon', id: 'moon', x, y, r: r + 8, pri: 3 });
  }

  // 惑星
  const earthH = helioPos('earth', jd);
  for (const pl of planetData) {
    const g = geoFromHelio(helioPos(pl.id, jd), earthH);
    pl.enu = mulMV(M, g.vec); pl.dist = g.dist; pl.p = proj(pl.enu);
    if (!onScreen(pl.p, 30)) continue;
    const [x, y] = pl.p;
    let r = pl.r * Math.min(1.6, Math.pow(zoom, 0.25));
    // 木星の衛星を出すときは、衛星が隠れないよう木星を見かけの大きさに近づける（最小2.5ピクセル）
    if (pl.id === 'jupiter' && 26 * 71492 / AU_KM / g.dist * pxPerRad >= 18) r = Math.max(2.5, Math.min(r, 71492 / AU_KM / g.dist * pxPerRad * 1.6));
    // 土星の環：その日の傾きと向きで。奥の半分は本体の前に、手前の半分は本体のあとに描く
    const ring = pl.id === 'saturn' ? saturnRing(g.vec, g.dist, M, pl.p, r) : null;
    if (ring) ring.draw(false, pl.col);
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    gr.addColorStop(0, `rgba(${pl.col},.55)`); gr.addColorStop(1, `rgba(${pl.col},0)`);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, 7); ctx.fill();
    ctx.fillStyle = `rgb(${pl.col})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    if (ring) ring.draw(true, pl.col);
    if (pl.id === 'jupiter') drawJupiterMoons(jd, g.vec, g.dist, M, pl.p);
    ctx.font = `bold 12px ${FONT}`; ctx.fillStyle = `rgb(${pl.col})`; ctx.fillText(pl.name, x + r + 6, y + 4);
    picks.push({ kind: 'planet', id: pl.id, x, y, r: r + 6, pri: 2.5 });
  }

  // 探査機
  for (const pr of probeData) {
    const h = probeHelio(pr.id, jd); pr.p = null; if (!h) { pr.enu = null; continue; }
    const g = geoFromHelio(h, earthH);
    pr.enu = mulMV(M, g.vec); pr.dist = g.dist; pr.sunDist = Math.hypot(h[0], h[1], h[2]); pr.p = proj(pr.enu);
    if (!onScreen(pr.p, 30)) continue;
    const [x, y] = pr.p;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = 'rgba(120,235,255,.25)'; ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeStyle = '#7debff'; ctx.lineWidth = 1.5; ctx.strokeRect(-4.5, -4.5, 9, 9);
    ctx.restore();
    ctx.font = `bold 11px ${FONT}`; ctx.fillStyle = '#7debff'; ctx.fillText(pr.name, x + 10, y - 6);
    picks.push({ kind: 'probe', id: pr.id, x, y, r: 12, pri: 2.4 });
  }

  drawISS(jd);   // 国際宇宙ステーション（iss.js）
  drawComets(jd, M, earthH);   // 彗星（comets.js。データを取ってきたときだけ）

  // 流星群の放射点：出ている時期だけ印を出す（showers.js）
  const dNow = new Date((jd - 2440587.5) * 86400000);
  for (const sh of SHOWERS) {
    if (!showerWindow(sh, dNow).active) continue;
    const p = proj(mulMV(M, sh.v)); if (!onScreen(p, 40)) continue;
    const [x, y] = p;
    ctx.save(); ctx.strokeStyle = 'rgba(255,154,213,.9)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.stroke();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); ctx.lineTo(x + Math.cos(a) * 15, y + Math.sin(a) * 15); ctx.stroke(); }
    ctx.restore();
    ctx.font = `bold 11px ${FONT}`; ctx.fillStyle = '#ff9ad5'; ctx.fillText(T(sh.ja.replace('流星群', '流星群の放射点'), sh.en + ' radiant'), x + 18, y + 4);
    picks.push({ kind: 'shower', id: sh.id, x, y, r: 16, pri: 2.3 });
  }

  // 選んだ天体の印
  drawTarget(); drawAlign();
  const sp = selectedPoint();
  if (onScreen(sp, 40)) {
    ctx.strokeStyle = '#ffd36e'; ctx.lineWidth = 1.6; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.arc(sp[0], sp[1], 16, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }

  return { day, sunAlt };
}

// 惑星の近くの点（u から、空の上で dir の向きに ang ラジアン）の画面の位置
const nearPoint = (M, u, dir, ang) => proj(mulMV(M, norm([u[0] + dir[0] * ang, u[1] + dir[1] * ang, u[2] + dir[2] * ang])));
// 木星の4つの衛星（イオ・エウロパ・ガニメデ・カリスト）。拡大して離れて見えるときだけ描く
const JMOON_NAME = () => [T('イオ', 'Io'), T('エウロパ', 'Europa'), T('ガニメデ', 'Ganymede'), T('カリスト', 'Callisto')];
function drawJupiterMoons(jd, u, dist, M, p) {
  const ar = 71492 / AU_KM / dist;            // 木星の赤道半径の見かけの大きさ（ラジアン）
  const spread = 26 * ar * pxPerRad;          // カリストのいちばん離れたときの画面の距離
  if (spread < 18) return;
  const { n, w } = planetAxes(u, POLE_JUPITER), names = JMOON_NAME();
  ctx.save(); ctx.font = `10.5px ${FONT}`;
  const pts = [];
  galileanMoons(jd).forEach((m, i) => {
    if (m.behind && Math.hypot(m.X, m.Y / 0.935) < 1) return;   // 木星の向こうに隠れている
    const off = [m.X * w[0] + m.Y * n[0], m.X * w[1] + m.Y * n[1], m.X * w[2] + m.Y * n[2]];
    const q = nearPoint(M, u, norm(off), Math.hypot(m.X, m.Y) * ar); if (!q) return;
    ctx.fillStyle = '#f3ead6'; ctx.beginPath(); ctx.arc(q[0], q[1], spread > 60 ? 2.2 : 1.6, 0, 7); ctx.fill();
    if (spread > 90) pts.push({ q, name: names[i] });
  });
  // 名前：重なるときは、あとの衛星の名前を上下に逃がし、それでも重なれば出さない
  const boxes = [];
  ctx.fillStyle = 'rgba(243,234,214,.85)';
  for (const { q, name } of pts) {
    const tw = ctx.measureText(name).width;
    for (const dy of [15, -7, 27, -19]) {
      const b = [q[0] - tw / 2 - 2, q[1] + dy - 11, tw + 4, 14];
      if (boxes.some(o => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3])) continue;
      boxes.push(b); ctx.fillText(name, q[0] - tw / 2, q[1] + dy); break;
    }
  }
  ctx.restore();
}
// 土星の環（外側の端は土星の半径の2.27倍）。見かけより小さいときは、見やすい大きさで向きと傾きだけ合わせる
function saturnRing(u, dist, M, p, r) {
  const { n, w, sinB } = planetAxes(u, POLE_SATURN), eps = 0.001;
  const pw = nearPoint(M, u, w, eps), pn = nearPoint(M, u, n, eps); if (!pw || !pn) return null;
  const rot = Math.atan2(pw[1] - p[1], pw[0] - p[0]);
  const major = Math.max(r * 2.1, 2.27 * 60268 / AU_KM / dist * pxPerRad), minor = Math.max(major * Math.abs(sinB), 0.6);
  // ellipse の 0〜π の側が、土星の北（n）の側かどうか
  const plusSide = (-Math.sin(rot)) * (pn[0] - p[0]) + Math.cos(rot) * (pn[1] - p[1]) > 0;
  const nearIsNorth = sinB < 0;   // 北側から見ているとき（sinB＞0）は、手前の半分は南側に見える
  return {
    sinB,
    draw(front, col) {
      const northHalf = front ? nearIsNorth : !nearIsNorth, a0 = northHalf === plusSide ? 0 : Math.PI;
      ctx.save(); ctx.strokeStyle = `rgba(${col},.9)`; ctx.lineWidth = clamp(major * 0.16, 1.2, 4);
      ctx.beginPath(); ctx.ellipse(p[0], p[1], major, minor, rot, a0, a0 + Math.PI); ctx.stroke(); ctx.restore();
    },
  };
}

function drawGround() {
  const gw = gcv.width, gh = gcv.height, img = gctx.createImageData(gw, gh), d = img.data;
  const base = st.camera ? 0.22 : 0.40;
  const col = [118, 68, 28];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const v = unproj((i + 0.5) / gw * W, (j + 0.5) / gh * H);
    const o = (j * gw + i) * 4;
    if (v[2] < 0) { const a = base * (0.8 + 0.2 * Math.min(1, -v[2] * 3)); d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = a * 255; }
  }
  gctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(gcv, 0, 0, W, H);

  // 地平線と方角
  ctx.strokeStyle = 'rgba(255,190,110,.9)'; ctx.lineWidth = 1.5; ctx.beginPath();
  let prev = null;
  for (let az = 0; az <= 360; az += 2) {
    const p = projRaw([Math.sin(az * D2R), Math.cos(az * D2R), 0]);
    if (p && prev && Math.hypot(p[0] - prev[0], p[1] - prev[1]) < W * 0.8) ctx.lineTo(p[0], p[1]); else if (p) ctx.moveTo(p[0], p[1]);
    prev = p;
  }
  ctx.stroke();
  ctx.font = `bold 12px ${FONT}`;
  for (let i = 0; i < 8; i++) {
    const az = i * 45 * D2R, p = projRaw([Math.sin(az), Math.cos(az), 0]); if (!onScreen(p)) continue;
    const t = DIR8[i], w = ctx.measureText(t).width;
    ctx.fillStyle = i === 0 ? '#ff8a7a' : '#ffc27a'; ctx.fillText(t, p[0] - w / 2, p[1] + 17);
  }
}

function selectedPoint() {
  const s = st.selected; if (!s) return null;
  if (s.kind === 'star') return starById[s.id].p;
  if (s.kind === 'deep') return deepById[s.id].p;
  if (s.kind === 'sun') return sunP;
  if (s.kind === 'moon') return moonP;
  if (s.kind === 'planet') return planetById[s.id].p;
  if (s.kind === 'probe') return probeById[s.id].p;
  if (s.kind === 'iss') return iss.p;
  if (s.kind === 'comet') return cometById[s.id] ? cometById[s.id].p : null;
  if (s.kind === 'cstar' || s.kind === 'dstar') { const S = s.kind === 'cstar' ? core : deep; if (!S) return null; return proj(mulMV(lastM, [S.v[s.id * 3], S.v[s.id * 3 + 1], S.v[s.id * 3 + 2]])); }
  return null;
}

// ---- 上の方角 ----
function drawCompass(az) {
  const w = cc.clientWidth, h = cc.clientHeight; cctx.clearRect(0, 0, w, h);
  const span = 90 / clamp(BASEFOV / curFov(), 0.5, 3);
  cctx.fillStyle = 'rgba(10,14,34,.6)'; cctx.beginPath(); cctx.roundRect ? cctx.roundRect(0, 0, w, h, 8) : cctx.rect(0, 0, w, h); cctx.fill();
  cctx.font = `bold 11px ${FONT}`;
  for (let d = Math.floor((az - span / 2) / 5) * 5; d <= az + span / 2; d += 5) {
    const x = w / 2 + (d - az) / span * w, dd = ((d % 360) + 360) % 360, big = dd % 45 === 0;
    cctx.strokeStyle = big ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.4)'; cctx.lineWidth = 1;
    cctx.beginPath(); cctx.moveTo(x, h); cctx.lineTo(x, h - (big ? 10 : dd % 15 === 0 ? 6 : 3)); cctx.stroke();
    if (big) { const t = DIR8[dd / 45]; cctx.fillStyle = dd === 0 ? '#ff8a7a' : '#fff'; cctx.fillText(t, x - cctx.measureText(t).width / 2, 12); }
  }
  cctx.fillStyle = '#ffd36e'; cctx.beginPath(); cctx.moveTo(w / 2 - 5, h); cctx.lineTo(w / 2 + 5, h); cctx.lineTo(w / 2, h - 7); cctx.fill();
}

// ---- 太陽の注意：太陽（地平線より上）が画面に入ったら知らせる。カメラに重ねているときは赤く目立たせる ----
// 出すのはすぐ、消すのは画面から外れて1.5秒たってから（出たり消えたりをくり返さないように）
let sunWarnState = '', sunOutAt = 0;
function updateSunWarn() {
  let inView = false;
  if (sunEnu && sunEnu[2] > -0.01) {   // 地平線より上（少しだけ余裕をみる）
    const p = proj(sunEnu), m = 30;
    inView = !!p && p[0] > -m && p[0] < W + m && p[1] > -m && p[1] < H + m;
  }
  const now = performance.now();
  if (inView) sunOutAt = 0; else if (!sunOutAt) sunOutAt = now;
  const want = inView || (sunWarnState && now - sunOutAt < 1500) ? (st.camera ? 'cam' : 'on') : '';
  if (want === sunWarnState) return;
  sunWarnState = want; const el = $('sunWarn');
  if (!want) { el.classList.add('hide'); return; }
  el.className = 'sunwarn' + (want === 'cam' ? ' cam' : '');
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg><span></span>';
  el.querySelector('span').innerHTML = want === 'cam'
    ? T('<b>カメラが太陽の方を向いています</b><br>画面の外の本物の太陽は、絶対に直接見ないでください', '<b>The camera is pointing toward the Sun</b><br>Never look directly at the real Sun')
    : T('<b>太陽の方向です</b><br>本物の太陽は直接見ないでください（目を傷めます）', '<b>This is the direction of the Sun</b><br>Do not look directly at the real Sun — it damages your eyes');
}

// ---- 毎フレーム ----
let lastWhere = '', lastBadge = '', lastDir = '';
function frame() {
  requestAnimationFrame(frame);
  if (!W || !H) return;
  updateView(); setupProj();
  const now = st.paused ? st.pauseDate : new Date(Date.now() + st.timeOffset * 60000);   // 一時停止中は時刻も止める
  const jd = julianDay(now);
  // 星・星雲・惑星などは2000年の位置（J2000）なので、歳差で今の空の向きに直してから地平の向きにする
  precM = precessionMatrix(jd);
  const M = mulMM(eqToEnuMatrix(gmstDeg(jd) + st.lon, st.lat), precM);
  const info = draw(M, jd);
  lastNow = now;

  const { az, alt } = azAlt(V.F);
  drawCompass(az);
  const dtext = `${dirName(az)} ${Math.round(az)}°|${alt >= 0 ? '+' : '−'}${Math.abs(Math.round(alt))}`;
  if (dtext !== lastDir) {
    lastDir = dtext;
    $('dirText').textContent = `${dirName(az)} ${Math.round(az)}°`;
    $('altText').textContent = T(`高さ ${alt >= 0 ? '+' : '−'}${Math.abs(Math.round(alt))}°${alt < 0 ? '（地面の下）' : ''}`, `Alt ${alt >= 0 ? '+' : '−'}${Math.abs(Math.round(alt))}°${alt < 0 ? ' (below ground)' : ''}`);
    $('dir').classList.toggle('warm', alt < 0);
  }

  const w = T(`${fmtLat(st.lat)} ${fmtLon(st.lon)}（${st.locSrc}）・ ${fmtTime(now)}${st.timeOffset ? '（' + fmtOffset(st.timeOffset) + '）' : '（いま）'}`, `${fmtLat(st.lat)} ${fmtLon(st.lon)} (${st.locSrc}) · ${fmtTime(now)}${st.timeOffset ? ' (' + fmtOffset(st.timeOffset) + ')' : ' (now)'}`);
  if (w !== lastWhere) { lastWhere = w; $('where').textContent = w; $('where').classList.toggle('shift', !!st.timeOffset); }

  updateSunWarn();

  let b = '';
  const panelOpen = !$('sheet').classList.contains('hide') || !$('timePanel').classList.contains('hide') || !$('setPanel').classList.contains('hide') || !$('searchPanel').classList.contains('hide');
  if (!panelOpen) {
    if (V.F[2] < -0.15) b = T('warm|<b>地面の下を透かして表示中</b><br>地球の反対側の空が見えています', 'warm|<b>Seeing through the ground</b><br>This is the sky on the other side of Earth');
    else if (info.day) b = T('|<b>いまは昼です</b><br>明るくて見えない星を、計算で表示しています', '|<b>It is daytime</b><br>Showing the stars hidden by daylight, by calculation');
  }
  if (b !== lastBadge) {
    lastBadge = b; const el = $('badge');
    if (!b) el.classList.add('hide'); else { const [cls, html] = b.split('|'); el.className = 'badge ' + cls; el.innerHTML = html; }
  }
}

const pad = n => String(n).padStart(2, '0');

// ---- いまの画面を画像で保存・共有（カメラに重ねているときは映像も。下に日時と方角の帯をつける。場所は入れない） ----
let lastNow = new Date();
function saveShot() {
  const w = cv.width, h = cv.height, band = Math.round(50 * DPR), m = Math.round(12 * DPR);
  const c = document.createElement('canvas'); c.width = w; c.height = h + band;
  const x = c.getContext('2d');
  x.fillStyle = '#05081a'; x.fillRect(0, 0, w, h + band);
  const v = $('cam');
  if (st.camera && v.videoWidth) { const k = Math.max(w / v.videoWidth, h / v.videoHeight), vw = v.videoWidth * k, vh = v.videoHeight * k; x.drawImage(v, (w - vw) / 2, (h - vh) / 2, vw, vh); }
  x.drawImage(cv, 0, 0);
  x.fillStyle = '#0c1024'; x.fillRect(0, h, w, band);
  const { az, alt } = azAlt(V.F), d = lastNow;
  x.fillStyle = '#ffd36e'; x.font = `bold ${Math.round(13 * DPR)}px ${FONT}`; x.fillText(T('星空ビュー', 'Hoshizora View'), m, h + Math.round(20 * DPR));
  x.fillStyle = 'rgba(223,228,255,.7)'; x.font = `${Math.round(10 * DPR)}px ${FONT}`;
  const url = 'tenfivetwo.github.io/hoshizora'; x.fillText(url, w - m - x.measureText(url).width, h + Math.round(20 * DPR));
  x.fillStyle = '#dfe4ff'; x.font = `${Math.round(11 * DPR)}px ${FONT}`;
  x.fillText(`${d.getFullYear()}/${fmtTime(d)}${T('　', '  ')}${dirName(az)} ${Math.round(az)}°${T('・高さ ', ' · alt ')}${alt >= 0 ? '+' : '−'}${Math.abs(Math.round(alt))}°`, m, h + Math.round(39 * DPR));
  // 共有の画面は押した直後でないと開けないため、画像はその場で（同期で）作る
  const bin = atob(c.toDataURL('image/jpeg', 0.92).split(',')[1]), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const name = `hoshizora-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.jpg`;
  saveOrShare(new Blob([u8], { type: 'image/jpeg' }), name, T('星空ビュー', 'Hoshizora View'));
  $('bShot').classList.add('on'); setTimeout(() => $('bShot').classList.remove('on'), 300);
}
$('bShot').addEventListener('click', () => { closePanels(); hideSheet(); requestAnimationFrame(() => requestAnimationFrame(saveShot)); });
function fmtTime(d) { return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function fmtOffset(m) { const s = m > 0 ? '＋' : '−'; m = Math.abs(m); const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60; return LANG === 'en' ? s + [d ? d + ' d' : '', h ? h + ' h' : '', mi ? mi + ' min' : ''].filter(Boolean).join(' ') : s + (d ? d + '日' : '') + (h ? h + '時間' : '') + (mi ? mi + '分' : ''); }
function fmtLat(v) { return `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'N' : 'S'}`; }
function fmtLon(v) { return `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'E' : 'W'}`; }

// ---- 天体の説明 ----
function where(v) {
  const { az, alt } = azAlt(v);
  return T(`いま ${dirName(az)} ${Math.round(az)}°・高さ ${alt >= 0 ? '+' : '−'}${Math.abs(Math.round(alt))}°`, `Now ${dirName(az)} ${Math.round(az)}°, alt ${alt >= 0 ? '+' : '−'}${Math.abs(Math.round(alt))}°`) + (alt < 0 ? T('<br>（地平線の下：地球の向こう側にあります）', '<br>(below the horizon — on the other side of Earth)') : '');
}
function factsText(f) {
  const parts = [];
  if (f.distLy) { const ly = f.distLy >= 1000 ? Math.round(f.distLy / 100) * 100 : f.distLy; parts.push(T(`距離 約${ly}光年`, `about ${ly.toLocaleString('en')} light-years away`)); }
  if (f.T) parts.push(T(`${f.colorName}星（表面温度 約${f.T.toLocaleString()}度）`, `${f.colorName} star (surface about ${f.T.toLocaleString('en')} K)`));
  return parts.length ? T('・', ' · ') + parts.join(T('・', ' · ')) : '';
}
// ---- 説明の写真・図 ----
// 放射補正（目に見える光と、全体の光の比）を黒体で近似する。太陽で -0.07 になるようにそろえる
function bcV(T) {
  const f = t => { let s = 0; for (let nm = 400; nm <= 700; nm += 5) { const l = nm * 1e-9; s += Math.exp(-0.5 * ((nm - 545) / 37) ** 2) / (l ** 5 * (Math.exp(0.014388 / (l * t)) - 1)); } return s / t ** 4; };
  return -2.5 * Math.log10(f(T) / f(5772)) - 0.07;
}
// 明るさ・距離・色から、直径が太陽の何倍かを推定する（距離が不確かな星は出さない）
function estRadius(f) {
  if (!f.T || !f.distLy || f.distLy > 5000) return null;
  const Mv = f.mag - 5 * Math.log10(f.distLy / 3.26156 / 10);
  const L = 10 ** ((4.74 - (Mv + bcV(f.T))) / 2.5);
  return Math.sqrt(L) * (5772 / f.T) ** 2;
}
const fmtTimes = x => x < 1 ? x.toFixed(2) : x < 10 ? x.toFixed(1) : Math.round(x).toLocaleString();
function figCanvas(box) {
  const c = document.createElement('canvas'); box.append(c);
  const w = c.clientWidth || 300, h = c.clientHeight || 130, d = Math.min(window.devicePixelRatio || 1, 2.5);
  c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
  return { x, w, h };
}
function figStar(box, f, col, known) {
  // よく知られた星は知られている値、ほかは推定（赤い星は推定が大きくずれるので出さない）
  const R = known || (f.T && f.T >= 4000 ? estRadius(f) : null);
  const { x, w, h } = figCanvas(box), sunR = 9, cy = h / 2;
  x.fillStyle = '#ffd36e'; x.beginPath(); x.arc(32, cy, sunR, 0, 7); x.fill();
  x.font = `10.5px ${FONT}`; x.fillStyle = '#ffe7ad'; x.fillText(T('太陽', 'Sun'), 21, cy + sunR + 15);
  x.fillStyle = `rgb(${col})`;
  if (R == null) {
    x.beginPath(); x.arc(w / 2 + 20, cy, 18, 0, 7); x.fill();
    x.font = `11px ${FONT}`; x.fillStyle = '#cfd6ff'; x.fillText(f.T && f.T < 4000 ? T('赤い星は大きさの推定がむずかしいため省略', 'Size not estimated (unreliable for red stars)') : T('距離が不確かなため、大きさは出せません', 'Size unknown (distance uncertain)'), 62, h - 10);
    return;
  }
  const r = sunR * R, left = 70;
  const g = x.createRadialGradient(left + r, cy, 0, left + r, cy, r);
  g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(0.85, `rgba(${col},.9)`); g.addColorStop(1, `rgba(${col},.55)`);
  x.fillStyle = g; x.beginPath(); x.arc(left + r, cy, Math.max(r, 1.2), 0, 7); x.fill();
  x.font = `bold 12px ${FONT}`; x.fillStyle = '#fff'; x.textAlign = 'right';
  const t1 = T(`直径は太陽の約${fmtTimes(R)}倍`, `About ${fmtTimes(R)}× the Sun's diameter`);
  x.shadowColor = '#000'; x.shadowBlur = 4;
  x.fillText(t1, w - 8, 18); x.font = `10px ${FONT}`; x.fillText(known ? T('（知られているおおよその値）', '(approximate known value)') : T('（明るさ・距離・色からの推定）', '(estimated from brightness, distance and color)'), w - 8, 32);
  if (r > h * 0.45) x.fillText(T('大きすぎて枠に入りきりません →', 'Too large to fit →'), w - 8, h - 10);
}
function figChart(box, lines) {
  const { x, w, h } = figCanvas(box);
  const ids = [...new Set(lines.flat())], vs = ids.map(id => starById[id].v);
  let c = [0, 0, 0]; vs.forEach(v => { c = [c[0] + v[0], c[1] + v[1], c[2] + v[2]]; }); c = norm(c);
  const east = norm(cross([0, 0, 1], c)), north = cross(c, east);
  const pts = {}; let mx = 0, my = 0;
  ids.forEach((id, i) => { const v = vs[i], d = dot(v, c); const px = -dot(v, east) / d, py = dot(v, north) / d; pts[id] = [px, py]; mx = Math.max(mx, Math.abs(px)); my = Math.max(my, Math.abs(py)); });
  const s = Math.min((w / 2 - 16) / (mx || 1), (h / 2 - 14) / (my || 1));
  const P = id => [w / 2 + pts[id][0] * s, h / 2 - pts[id][1] * s];
  x.strokeStyle = 'rgba(130,185,255,.8)'; x.lineWidth = 1.4; x.beginPath();
  for (const [a, b] of lines) { const pa = P(a), pb = P(b); x.moveTo(pa[0], pa[1]); x.lineTo(pb[0], pb[1]); }
  x.stroke();
  for (const id of ids) { const s0 = starById[id], [px, py] = P(id); x.fillStyle = `rgb(${s0.col})`; x.beginPath(); x.arc(px, py, Math.max(1.4, (4.6 - s0.mag) * 0.9), 0, 7); x.fill(); }
  x.font = `9.5px ${FONT}`; x.fillStyle = 'rgba(220,225,255,.6)'; x.fillText(T('↑北  ←東（空を見上げたときの向き）', '↑N  ←E (as seen in the sky)'), 8, h - 8);
}
function figMoon(box) {
  const { x, w, h } = figCanvas(box), r = h * 0.38, cx = w / 2, cy = h / 2, mi = moonInfo;
  x.fillStyle = 'rgba(60,66,90,.95)'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  const k = 1 - 2 * mi.illum, waxing = mi.phase < 180;
  x.save(); x.translate(cx, cy); if (!waxing) x.scale(-1, 1);
  x.fillStyle = '#f4efd8'; x.beginPath(); x.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
  if (k > 0) x.ellipse(0, 0, r * k, r, 0, Math.PI / 2, -Math.PI / 2, true); else x.ellipse(0, 0, r * -k, r, 0, Math.PI / 2, Math.PI * 1.5, false);
  x.fill(); x.restore();
  x.font = `11px ${FONT}`; x.fillStyle = '#ffe7ad'; x.fillText(T(`いまの月（月齢 ${mi.age.toFixed(1)}）`, `The Moon now (age ${mi.age.toFixed(1)} days)`), 8, 16);
}
// 流星群の図：放射点から四方に流れ星が飛ぶようすを描く
function figShower(box) {
  const { x, w, h } = figCanvas(box), cx = w / 2, cy = h / 2;
  const rays = [[-160, 0.55], [-120, 0.8], [-75, 0.6], [-30, 0.9], [15, 0.7], [60, 0.85], [105, 0.6], [150, 0.75], [195, 0.65]];
  for (const [deg, k] of rays) {
    const a = deg * D2R, r0 = h * 0.16 + h * 0.12 * k, r1 = r0 + h * 0.3 * k;
    const g = x.createLinearGradient(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    g.addColorStop(0, 'rgba(255,154,213,0)'); g.addColorStop(1, 'rgba(255,240,250,.95)');
    x.strokeStyle = g; x.lineWidth = 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke();
  }
  x.strokeStyle = '#ff9ad5'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, 5, 0, 7); x.stroke();
  x.font = `11px ${FONT}`; x.fillStyle = '#ffd0ec';
  x.fillText(T('放射点', 'Radiant'), cx + 9, cy + 4);
  x.fillStyle = '#ffe7ad'; x.fillText(T('流れ星は放射点から四方へ（線をのばすと1点に集まる）', 'Meteors fly out from the radiant (trace them back to one point)'), 8, 16);
}
const IMG_KEY = { voyager1: 'voyager', voyager2: 'voyager', pioneer10: 'pioneer', pioneer11: 'pioneer', M31: 'm31', M42: 'm42', M45: 'm45', LMC: 'magellan', SMC: 'magellan' };
function figPhoto(box, key, contain) {
  const c = IMG_CREDITS[IMG_KEY[key] || key]; if (!c) return;
  const img = document.createElement('img'); img.src = c.src; img.alt = ''; img.loading = 'lazy'; if (contain) img.className = 'contain';
  img.onerror = () => { box.textContent = ''; };
  const cred = document.createElement('div'); cred.className = 'cred';
  cred.textContent = T(`写真: ${c.author || '不明'} ／ ${c.license}（Wikimedia Commons）`, `Photo: ${c.author || 'unknown'} / ${c.license} (Wikimedia Commons)`);
  box.append(zoomable(img, cred), cred);
}
function figDeep(box, o) {
  const meta = DEEP_IMAGES[o.id]; if (!meta) return;
  const img = document.createElement('img'); img.src = meta.file + '?v=' + APP_VERSION; img.alt = ''; img.className = 'contain';
  img.onerror = () => { box.textContent = ''; };
  const cred = document.createElement('div'); cred.className = 'cred';
  cred.textContent = T(`写真: ${DEEP_IMG_CREDIT[meta.survey]}（写真の幅 約${fmtArc(meta.fov * 60)}・北が上）`, `Image: ${DEEP_IMG_CREDIT[meta.survey].replace('（', ' (').replace('）', ')')} (width about ${fmtArc(meta.fov * 60)}, north up)`);
  box.append(zoomable(img, cred), cred);
}
// ---- 説明の写真を押すと、画面いっぱいで見る ----
//  2本指で広げる・ずらす、2回続けて押すと拡大／元に戻す、×・写真の外を押す・戻るキー（Esc）で閉じる
function zoomable(img, cred) {
  const wrap = document.createElement('div'); wrap.className = 'zoomhint';
  wrap.innerHTML = '<span class="zbadge"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6"/></svg></span>';
  wrap.prepend(img);
  img.setAttribute('role', 'button'); img.setAttribute('aria-label', T('写真を大きく見る', 'View the photo larger'));
  img.addEventListener('click', () => openImgView(img.src, cred.textContent));
  return wrap;
}
const iv = { s: 1, x: 0, y: 0, pts: new Map(), start: null, lastTap: 0, moved: false };
function ivApply() { $('ivImg').style.transform = `translate(calc(-50% + ${iv.x}px), calc(-50% + ${iv.y}px)) scale(${iv.s})`; }
function ivClamp() {
  iv.s = clamp(iv.s, 1, 6);
  const im = $('ivImg'), mx = Math.max(0, (im.offsetWidth * iv.s - innerWidth) / 2 + 40), my = Math.max(0, (im.offsetHeight * iv.s - innerHeight) / 2 + 40);
  if (iv.s === 1) { iv.x = 0; iv.y = 0; } else { iv.x = clamp(iv.x, -mx, mx); iv.y = clamp(iv.y, -my, my); }
}
function openImgView(src, credit) {
  const im = $('ivImg');
  iv.s = 1; iv.x = 0; iv.y = 0; iv.pts.clear(); iv.start = null; ivApply();
  im.src = src; $('ivCred').textContent = credit || '';
  // 小さな写真は、画面の幅（または高さ）いっぱいまで広げて出す
  const fit = () => { const k = Math.min(innerWidth / im.naturalWidth, (innerHeight - 90) / im.naturalHeight); im.style.width = Math.round(im.naturalWidth * k) + 'px'; im.style.height = Math.round(im.naturalHeight * k) + 'px'; };
  if (im.complete && im.naturalWidth) fit(); else im.onload = fit;
  $('imgView').classList.remove('hide');
}
function closeImgView() { $('imgView').classList.add('hide'); iv.pts.clear(); }
$('ivClose').addEventListener('click', closeImgView);
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('imgView').classList.contains('hide')) closeImgView(); });
addEventListener('resize', () => { if (!$('imgView').classList.contains('hide')) { const im = $('ivImg'); if (im.naturalWidth) { const k = Math.min(innerWidth / im.naturalWidth, (innerHeight - 90) / im.naturalHeight); im.style.width = Math.round(im.naturalWidth * k) + 'px'; im.style.height = Math.round(im.naturalHeight * k) + 'px'; } ivClamp(); ivApply(); } });
{
  const v = $('imgView');
  const pinch = () => { const [a, b] = [...iv.pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };
  const begin = () => { iv.start = { s: iv.s, x: iv.x, y: iv.y, ...(iv.pts.size >= 2 ? pinch() : (([p]) => ({ x0: p.x, y0: p.y }))([...iv.pts.values()])) }; };
  v.addEventListener('pointerdown', e => {
    if (e.target.id === 'ivClose') return;
    v.setPointerCapture(e.pointerId); iv.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (iv.pts.size === 1) { iv.moved = false; iv.downAt = { x: e.clientX, y: e.clientY }; }
    begin();
  });
  v.addEventListener('pointermove', e => {
    if (!iv.pts.has(e.pointerId)) return;
    iv.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (iv.downAt && Math.hypot(e.clientX - iv.downAt.x, e.clientY - iv.downAt.y) > 8) iv.moved = true;
    const s0 = iv.start; if (!s0) return;
    if (iv.pts.size >= 2) {
      // 2本指：指の間の点を中心に広げる
      const p = pinch(), cx0 = s0.cx - innerWidth / 2, cy0 = s0.cy - innerHeight / 2;
      const ns = clamp(s0.s * p.d / Math.max(1, s0.d), 1, 6), k = ns / s0.s;
      iv.s = ns; iv.x = (p.cx - innerWidth / 2) - (cx0 - s0.x) * k; iv.y = (p.cy - innerHeight / 2) - (cy0 - s0.y) * k;
    } else if (iv.s > 1) { const p = [...iv.pts.values()][0]; iv.x = s0.x + p.x - s0.x0; iv.y = s0.y + p.y - s0.y0; }
    ivClamp(); ivApply();
  });
  const up = e => {
    if (!iv.pts.has(e.pointerId)) return;
    iv.pts.delete(e.pointerId);
    if (iv.pts.size) { begin(); return; }
    iv.start = null;
    if (iv.moved || e.type === 'pointercancel') return;
    // 押しただけ：2回続けたら拡大／元に戻す。写真の外を1回なら閉じる
    const now = performance.now(), r = $('ivImg').getBoundingClientRect();
    const onImg = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (now - iv.lastTap < 320) {
      clearTimeout(iv.tapTimer); iv.lastTap = 0;
      if (iv.s > 1) { iv.s = 1; } else { const k = 2.5; iv.s = k; iv.x = -(e.clientX - innerWidth / 2) * (k - 1); iv.y = -(e.clientY - innerHeight / 2) * (k - 1); }
      ivClamp(); ivApply(); return;
    }
    iv.lastTap = now;
    if (!onImg) { clearTimeout(iv.tapTimer); iv.tapTimer = setTimeout(closeImgView, 320); }
  };
  v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
}
function setFigure(hit) {
  const box = $('sheetFig'); box.textContent = '';
  // 説明欄が表示されてから描く（大きさが決まってから）
  requestAnimationFrame(() => {
    if (hit.kind === 'star') { const s = starById[hit.id]; if (s.core != null) figStar(box, starFacts(core, s.core), core.col[s.core], STAR_RADIUS[hit.id]); }
    else if (hit.kind === 'cstar' || hit.kind === 'dstar') { const S = hit.kind === 'cstar' ? core : deep; figStar(box, starFacts(S, hit.id), S.col[hit.id]); }
    else if (hit.kind === 'cons') figChart(box, consById[hit.id].lines);
    else if (hit.kind === 'ast') figChart(box, astById[hit.id].lines);
    else if (hit.kind === 'moon') figMoon(box);
    else if (hit.kind === 'shower') figShower(box);
    else if (hit.kind === 'comet') { }   // 彗星は写真や図を出さない
    else if (hit.kind === 'probe') figPhoto(box, hit.id, true);
    else if (hit.kind === 'deep' && !IMG_CREDITS[IMG_KEY[hit.id]]) figDeep(box, deepById[hit.id]);
    else figPhoto(box, hit.id, false);   // 太陽・惑星・有名な星雲など
  });
}
// 和名（日本の昔からの呼び名）。三つ星は3つとも同じ説明を出す
const WAMEI_ALIAS = { 'star:ori_e': 'star:ori_d', 'star:ori_z': 'star:ori_d' };
function wameiOf(kind, id) { const k = kind + ':' + id; return WAMEI[WAMEI_ALIAS[k] || k] || null; }
function setWamei(hit) {
  const box = $('sheetWamei'), w = wameiOf(hit.kind, hit.id);
  box.textContent = ''; box.classList.toggle('hide', !w); if (!w) return;
  const el = (cls, txt, tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.textContent = txt; return e; };
  const name = el('wn', LANG === 'en' ? w.en : w.name);
  if (LANG !== 'en') name.append(el('wy', w.yomi, 'span'));
  box.append(el('wl', T('和名（日本での昔からの呼び名）', 'Traditional Japanese name')), name, el('wt', T(w.ja, w.den)));
}
// 星座の神話・言い伝え（cons-myth.js）。星座のときだけ、説明の下に出す
function setMyth(hit) {
  const box = $('sheetMyth'), m = hit.kind === 'cons' && typeof CONS_MYTH !== 'undefined' ? CONS_MYTH[hit.id] : null;
  box.textContent = ''; box.classList.toggle('hide', !m); if (!m) return;
  const l = document.createElement('div'); l.className = 'ml'; l.textContent = T('神話・言い伝え', 'Myths & legends');
  const t = document.createElement('div'); t.className = 'mt'; t.textContent = T(m[0], m[1]);
  box.append(l, t);
}
function seasonText(c) { return c.season === '南の空' ? T('日本からは見えにくい南の空の星座', 'A southern constellation, hard to see from Japan') : T(`見ごろは${c.season}の夜`, `Best seen on ${SEASON_EN[c.season] || c.season} evenings`); }

// 見出しに出していない呼び名（バイエル名・カタログの番号）を、説明に1行で足す
function desLine(f, title) {
  const xs = [f.des, f.catNo].filter(x => x && x !== title);
  return xs.length ? '<br>' + T('呼び名：', 'Designation: ') + xs.join(T('・', ' · ')) : '';
}
function showInfo(hit) {
  let kind = '', title = '', meta = '', text = '';
  if (hit.kind === 'star' && hit.id.startsWith('ple_')) hit = { kind: 'deep', id: 'M45' };
  if (hit.kind === 'star') {
    const s = starById[hit.id], c = consOf[hit.id], f = s.core != null ? starFacts(core, s.core) : null;
    kind = c ? T(c.name + 'の星', 'Star in ' + c.name) : T('恒星', 'Star');
    title = s.name || (f && (f.des || f.catNo)) || (c ? T(c.name + 'の星', 'Star in ' + c.name) : T('名前のない星', 'Unnamed star'));
    meta = `${T('明るさ', 'Magnitude')} ${s.mag.toFixed(1)}${T('等', '')}${f ? factsText(f) : ''}${f ? desLine(f, title) : ''}<br>${where(s.enu)}`;
    text = STAR_INFO[hit.id] || (c ? T(`${c.name}をつくる星のひとつです。${c.desc}`, `One of the stars of ${c.name}. ${c.desc}`) : '');
  } else if (hit.kind === 'cstar' || hit.kind === 'dstar') {
    const S = hit.kind === 'cstar' ? core : deep, k = hit.id, f = starFacts(S, k);
    kind = T(`${f.con}の星`, `Star in ${f.con}`); title = f.des || f.catNo || T(`${f.con}の星（呼び名なし）`, `Star in ${f.con} (no designation)`);
    meta = `${T('明るさ', 'Magnitude')} ${f.mag.toFixed(1)}${T('等', '')}${factsText(f)}${desLine(f, title)}<br>${where(mulMV(lastM, [S.v[k * 3], S.v[k * 3 + 1], S.v[k * 3 + 2]]))}`;
    text = f.mag > 6 ? T('肉眼では見えない暗さの星です。双眼鏡や望遠鏡なら見えます。', 'Too faint for the naked eye, but visible in binoculars or a telescope.') : f.mag > 4.5 ? T('空の暗い場所なら肉眼で見える星です。', 'Visible to the naked eye under dark skies.') : '';
    text += T('（データ: HYG Database）', ' (Data: HYG Database)');
  } else if (hit.kind === 'cons') {
    const c = consById[hit.id];
    kind = T('星座', 'Constellation'); title = c.name;
    meta = `${seasonText(c)}<br>${where(mulMV(lastM, c.v))}`;
    text = c.desc;
  } else if (hit.kind === 'planet') {
    const pl = planetById[hit.id];
    kind = T('惑星', 'Planet'); title = pl.name;
    meta = `${distText(pl.dist)}<br>${where(pl.enu)}`;
    text = pl.desc;
    const u = mulMV(transpose(lastM), pl.enu);   // J2000 の向きに戻す
    if (hit.id === 'saturn') {
      const b = Math.asin(planetAxes(u, POLE_SATURN).sinB) * R2D;
      meta += '<br>' + (Math.abs(b) < 1 ? T('環はほぼ真横から見えています（細い線のよう）', 'The rings are almost edge-on (a thin line)')
        : T(`環の傾き：約${Math.abs(b).toFixed(0)}°（${b > 0 ? '北' : '南'}側から見ています）`, `Ring tilt: about ${Math.abs(b).toFixed(0)}° (seen from the ${b > 0 ? 'north' : 'south'})`));
    }
    if (hit.id === 'jupiter') meta += '<br>' + T('×10ほどに拡大すると、4つの大きな衛星のいまの並びが見えます', 'Zoom to about ×10 to see where its four large moons are now');
  } else if (hit.kind === 'probe') {
    const pr = probeById[hit.id];
    kind = T(`探査機（${pr.launch}打ち上げ）`, `Spacecraft (launched ${pr.launch})`); title = pr.name;
    meta = `${distText(pr.dist)}<br>${T('太陽から', 'From the Sun:')} ${pr.sunDist.toFixed(pr.sunDist < 10 ? 2 : 1)} au ${T('・', '·')} ${pr.status}<br>${where(pr.enu)}`;
    text = pr.desc + T('（位置は NASA/JPL の公開データから計算）', ' (Position computed from public NASA/JPL data.)');
  } else if (hit.kind === 'iss') {
    ({ kind, title, meta, text } = issInfo());
  } else if (hit.kind === 'ast') {
    const a = astById[hit.id];
    kind = T('星の並び（星座ではない目印）', 'Asterism (a star pattern, not a constellation)'); title = a.name;
    meta = `${T(`見ごろは${a.season}の夜`, `Best seen on ${SEASON_EN[a.season] || a.season} evenings`)}<br>${where(mulMV(lastM, a.v))}`;
    text = a.desc;
  } else if (hit.kind === 'deep') {
    const o = deepById[hit.id];
    kind = `${T(o.typeInfo.ja, o.typeInfo.en)}${T('・', ' in ')}${conName(o.con)}`;
    // 名前があれば「名前（M1）」、なければ「M2（NGC 7089）」「NGC 5005（C29）」
    const nm = LANG === 'en' ? (o.info.en || o.en) : o.info.ja;
    const rest = nm ? (/^M\d/.test(o.id) ? [o.id] : o.ids) : o.ids.slice(1);
    title = (nm || o.main) + (rest.length ? T(`（${rest.join('・')}）`, ` (${rest.join(', ')})`) : '');
    meta = `${T('明るさ', 'Magnitude')} ${o.mag != null ? o.mag.toFixed(1) + T('等', '') : '—'}${T('・大きさ 約', ' · size about ')}${fmtArc(o.maj)}<br>${where(o.enu || mulMV(lastM, o.v))}`;
    text = T(o.info.dja || o.typeInfo.dja, o.info.den || o.typeInfo.den);
  } else if (hit.kind === 'comet') {
    ({ kind, title, meta, text } = cometInfo(hit.id, julianDay(lastNow)));   // comets.js
  } else if (hit.kind === 'shower') {
    ({ kind, title, meta, text } = showerInfo(hit.id, lastNow));   // events.js
    meta += '<br>' + where(mulMV(lastM, showerById[hit.id].v)).replace(T('いま', 'Now'), T('放射点の位置：いま', 'Radiant now:'));
  } else if (hit.kind === 'sun') {
    kind = T('恒星', 'Star'); title = T('太陽', 'The Sun');
    meta = `${where(sunEnu)}<br><span class="warn-sun">${T('本物の太陽は絶対に直接見ないでください。目を傷めます。', 'Never look directly at the real Sun. It will damage your eyes.')}</span>`;
    text = T('太陽系の中心にある星。地球からの距離は約1億5000万km、光が届くまで約8分20秒かかります。昼の間も、その向こうには星が並んでいます。', 'The star at the center of our solar system, about 150 million km away; its light takes about 8 minutes 20 seconds to reach us. Even in daytime, the stars are still there beyond it.');
  } else if (hit.kind === 'moon') {
    kind = T('地球の衛星', "Earth's satellite"); title = T('月', 'The Moon');
    const mi = moonInfo;
    meta = T(`月齢 ${mi.age.toFixed(1)}（${moonPhaseName(mi.phase)}）・光っている部分 ${Math.round(mi.illum * 100)}%`, `Age ${mi.age.toFixed(1)} days (${moonPhaseName(mi.phase)}) · ${Math.round(mi.illum * 100)}% lit`) + `<br>${where(moonEnu)}`;
    text = T('地球のまわりを約27.3日で回る衛星で、距離は約38万km。太陽の光を反射して光り、満ち欠けは約29.5日でくり返します。いつも同じ面を地球に向けています。', 'Earth\'s satellite, orbiting every 27.3 days about 380,000 km away. It shines by reflecting sunlight, goes through its phases every 29.5 days, and always shows Earth the same face.');
  }
  st.selected = { kind: hit.kind, id: hit.id };
  $('sheetKind').textContent = kind; $('sheetTitle').textContent = title; $('sheetMeta').innerHTML = meta; $('sheetText').textContent = text;
  setWamei(hit); setMyth(hit); setAlignBtn(hit);
  if (typeof onSheetShown === 'function') onSheetShown(hit);   // 「見た！」の記録ボタン（events.js）
  closePanels(); $('sheet').classList.remove('hide'); $('sheet').scrollTop = 0;
  setFigure(hit);
}
function moonPhaseName(p) {
  if (p < 12 || p > 348) return T('新月のころ', 'new moon');
  if (p < 80) return T('三日月〜', 'waxing crescent');
  if (p < 100) return T('上弦のころ', 'first quarter');
  if (p < 170) return T('満月に向かう月', 'waxing gibbous');
  if (p < 190) return T('満月のころ', 'full moon');
  if (p < 260) return T('欠けていく月', 'waning gibbous');
  if (p < 280) return T('下弦のころ', 'last quarter');
  return T('細くなっていく月', 'waning crescent');
}
function hideSheet() { $('sheet').classList.add('hide'); st.selected = null; }
$('sheetClose').addEventListener('click', hideSheet);

function distSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / L2, 0, 1);
  return Math.hypot(px - a[0] - dx * t, py - a[1] - dy * t);
}
function pickAt(x, y) {
  let best = null, bs = 1e9;
  for (const p of picks) {
    const d = Math.hypot(p.x - x, p.y - y), lim = Math.max(p.r + 10, p.pri >= 2 ? 26 : 16);
    if (d < lim) { const s = d - p.pri * 8; if (s < bs) { bs = s; best = p; } }
  }
  // 名前のない星も選べるように、指のいちばん近くの星を探す（明るい星ほど選ばれやすい）
  let star = null, ss = 1e9;
  forVisibleStars((S, k, p) => {
    const d = Math.hypot(p[0] - x, p[1] - y); if (d > 18) return;
    const s = d + S.mag[k] * 1.5; if (s < ss) { ss = s; star = { S, k }; }
  });
  if (star && !best) {
    const named = star.S === core && coreToStar.get(star.k);
    return named ? { kind: 'star', id: named } : { kind: star.S === core ? 'cstar' : 'dstar', id: star.k };
  }
  if (best) return best;
  let bestSeg = null, bd = 12;
  for (const s of segs) { const d = distSeg(x, y, s.a, s.b) - (s.kind === 'ast' ? 1 : 0); if (d < bd) { bd = d; bestSeg = s; } }
  if (bestSeg) return { kind: bestSeg.kind, id: bestSeg.id };
  return null;
}

// ---- 操作（タップ・ピンチ・ドラッグ・ホイール） ----
const ptrs = new Map();
let pinch = null, dragStart = null, tapCand = null, lastEmptyTap = 0;
const canDrag = () => st.sensor === 'none' || st.sensor === 'drag';

cv.addEventListener('pointerdown', e => {
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) { tapCand = { x: e.clientX, y: e.clientY, t: performance.now() }; dragStart = { x: e.clientX, y: e.clientY, az: st.drag.az, alt: st.drag.alt, V0: V }; }
  else if (ptrs.size === 2) { tapCand = null; dragStart = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, fov: st.fov }; }
});
cv.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; setFov(pinch.fov * pinch.d / (Math.hypot(a.x - b.x, a.y - b.y) || 1)); }
  else if (dragStart && ptrs.size === 1) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (tapCand && Math.hypot(dx, dy) > 8) tapCand = null;
    if (canDrag() && !tapCand && !st.paused) { const k = curFov() / H; st.drag.az = dragStart.az - dx * k; st.drag.alt = clamp(dragStart.alt + dy * k, -89, 89); }
    else if (st.paused && !tapCand && dragStart.V0) {
      // 一時停止中：指でなぞった分だけ、止めた向きから見回す（左右は真上の軸、上下は画面の横の軸で回す）
      const k = curFov() / H * D2R, V0 = dragStart.V0, yaw = dx * k, up = [0, 0, 1];
      let F = rotAxis(V0.F, up, yaw), U = rotAxis(V0.U, up, yaw); const R = cross(F, U);
      F = rotAxis(F, R, dy * k); U = rotAxis(U, R, dy * k);
      V = orthoView(F, U);
    }
  }
});
function ptrEnd(e) {
  if (!ptrs.has(e.pointerId)) return;
  if (tapCand && ptrs.size === 1 && performance.now() - tapCand.t < 500) onTap(e.clientX, e.clientY);
  ptrs.delete(e.pointerId); tapCand = null;
  if (ptrs.size < 2) pinch = null;
  if (ptrs.size === 1) { const p = [...ptrs.values()][0]; dragStart = { x: p.x, y: p.y, az: st.drag.az, alt: st.drag.alt, V0: V }; }
  if (ptrs.size === 0) dragStart = null;
}
cv.addEventListener('pointerup', ptrEnd);
cv.addEventListener('pointercancel', e => { tapCand = null; ptrEnd(e); });
cv.addEventListener('wheel', e => { e.preventDefault(); setFov(st.fov * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))); }, { passive: false });

function onTap(x, y) {
  if (!$('timePanel').classList.contains('hide') || !$('setPanel').classList.contains('hide') || !$('searchPanel').classList.contains('hide')) { closePanels(); return; }
  const hit = pickAt(x, y);
  if (hit) { showInfo(hit); return; }
  hideSheet();
  const t = performance.now();
  if (t - lastEmptyTap < 350) { if (!st.camera) { st.fov = BASEFOV; showZoom(); } lastEmptyTap = 0; } else lastEmptyTap = t;
}

let camZoomWarned = false;
function setFov(f) {
  if (st.camera) { if (!camZoomWarned) { camZoomWarned = true; toast(T('カメラ表示中は倍率を変えられません。<br>ずれるときは「設定」でカメラの画角を合わせてください', 'Zoom is fixed while the camera is on.<br>If stars are misaligned, adjust the camera field of view in Settings')); } return; }
  st.fov = clamp(f, MINFOV, MAXFOV); showZoom();
}
let zoomTimer = null;
function showZoom() {
  const z = BASEFOV / curFov();
  $('zoomVal').textContent = '×' + z.toFixed(1);
  $('zoomFov').textContent = T('視野 ', 'FOV ') + Math.round(curFov()) + '°';
  const lo = BASEFOV / MAXFOV, hi = BASEFOV / MINFOV;
  $('zoomKnob').style.top = ((1 - Math.log(z / lo) / Math.log(hi / lo)) * 100) + '%';
  $('zoom').classList.remove('hide'); clearTimeout(zoomTimer);
  zoomTimer = setTimeout(() => { if (Math.abs(st.fov - BASEFOV) < 0.5) $('zoom').classList.add('hide'); }, 2500);
}

// ---- ボタン ----
function closePanels() { $('timePanel').classList.add('hide'); $('setPanel').classList.add('hide'); $('searchPanel').classList.add('hide'); $('bTime').classList.remove('on'); $('bSet').classList.remove('on'); $('bSearch').classList.remove('on'); if (document.activeElement === $('searchInput')) $('searchInput').blur(); }
// 「表示」ボタン：短く押すと星座と星の名前を両方オン・オフ（オフにするときは星座絵も消す）、長押しで上に3つ出して別々に選ぶ
function updateViewButtons() {
  $('bCons').classList.toggle('on', st.showCons); $('bArt').classList.toggle('on', st.showArt); $('bNames').classList.toggle('on', st.showNames);
  $('bView').classList.toggle('on', st.showCons || st.showNames || st.showArt);
}
$('bCons').addEventListener('click', () => { st.showCons = !st.showCons; updateViewButtons(); });
$('bArt').addEventListener('click', () => { st.showArt = !st.showArt; updateViewButtons(); });
$('bNames').addEventListener('click', () => { st.showNames = !st.showNames; updateViewButtons(); });
let viewPress = null, viewLong = false;
$('bView').addEventListener('pointerdown', () => {
  viewLong = false; clearTimeout(viewPress);
  viewPress = setTimeout(() => { viewLong = true; closePanels(); $('viewPop').classList.remove('hide'); if (navigator.vibrate) navigator.vibrate(15); }, 450);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('bView').addEventListener(ev, () => clearTimeout(viewPress)));
$('bView').addEventListener('contextmenu', e => e.preventDefault());
$('bView').addEventListener('click', () => {
  if (viewLong) { viewLong = false; return; }   // 長押しのあとの「クリック」は無視
  const on = !(st.showCons || st.showNames || st.showArt); st.showCons = on; st.showNames = on; if (!on) st.showArt = false; updateViewButtons();
  $('viewPop').classList.add('hide');
});
document.addEventListener('pointerdown', e => { if (!$('viewWrap').contains(e.target)) $('viewPop').classList.add('hide'); });

// 一時停止：向き・時刻・カメラの映像をその瞬間で止める。止めている間も拡大・縮小、タップ、指でなぞって見回すことはできる
function setPaused(on) {
  st.paused = on;
  if (on) st.pauseDate = new Date(Date.now() + st.timeOffset * 60000);
  $('bPause').classList.toggle('on', on);
  $('bPause').querySelector('span').textContent = on ? T('再開', 'Resume') : T('一時停止', 'Pause');
  $('pausedChip').classList.toggle('hide', !on);
  const v = $('cam'); if (st.camera) { if (on) v.pause(); else v.play().catch(() => { }); }
}
$('bPause').addEventListener('click', () => setPaused(!st.paused));
$('bTime').addEventListener('click', () => { const open = $('timePanel').classList.contains('hide'); closePanels(); hideSheet(); if (open) { $('timePanel').classList.remove('hide'); $('bTime').classList.add('on'); } });
$('bSet').addEventListener('click', () => { const open = $('setPanel').classList.contains('hide'); closePanels(); hideSheet(); if (open) { updateSetInfo(); $('setPanel').classList.remove('hide'); $('bSet').classList.add('on'); } });
$('bCam').addEventListener('click', () => { if (st.camera) stopCamera(); else startCamera(); });

// 時間
function setOffset(m) { st.timeOffset = m; $('timeSlider').value = clamp(m, -1440, 1440); $('timeLabel').textContent = m ? fmtOffset(m) : T('いま', 'now'); }
$('timeSlider').addEventListener('input', e => setOffset(+e.target.value));
document.querySelectorAll('#timePanel [data-dt]').forEach(b => b.addEventListener('click', () => setOffset(st.timeOffset + +b.dataset.dt)));
$('timeNow').addEventListener('click', () => setOffset(0));
setOffset(0);

// 設定
// 方角の補正・カメラの画角（次に開いたときも残す。設定と「カメラで合わせる」の両方から変えられる）
const fmtDeg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(Number.isInteger(v) ? 0 : 1) + '°';
// スライダーの左側の色（つまみを大きくしたので自分で描く。--p は 0〜1）
function paintRange(...ids) { for (const id of ids) { const e = $(id); e.style.setProperty('--p', (e.value - e.min) / (e.max - e.min)); } }
function setHeadingOffset(v, save = true) {
  st.headingOffset = Math.round((((v + 180) % 360 + 360) % 360 - 180) * 2) / 2;   // −180〜+180
  $('setOffset').value = st.headingOffset; $('adjOff').value = st.headingOffset; paintRange('setOffset', 'adjOff');
  $('offVal').textContent = fmtDeg(st.headingOffset); $('adjOffVal').textContent = fmtDeg(st.headingOffset);
  if (save) try { localStorage.setItem('hoshizora.heading', st.headingOffset); } catch (e) { }
}
function setCamFov(v, save = true) {
  st.camFov = clamp(Math.round(v * 2) / 2, 35, 95);
  $('setCamFov').value = st.camFov; $('adjFov').value = st.camFov; paintRange('setCamFov', 'adjFov');
  $('camFovVal').textContent = st.camFov + '°'; $('adjFovVal').textContent = st.camFov + '°';
  if (st.camera) showZoom();
  if (save) try { localStorage.setItem('hoshizora.camfov', st.camFov); } catch (e) { }
}
try { const h = parseFloat(localStorage.getItem('hoshizora.heading')); if (isFinite(h)) setHeadingOffset(h, false); const f = parseFloat(localStorage.getItem('hoshizora.camfov')); if (isFinite(f)) setCamFov(f, false); } catch (e) { }
$('setOffset').addEventListener('input', e => { setHeadingOffset(+e.target.value); lockNorth(); });
$('adjOff').addEventListener('input', e => { setHeadingOffset(+e.target.value); lockNorth(); });
$('adjFov').addEventListener('input', e => setCamFov(+e.target.value));
document.querySelectorAll('#adjBar [data-adj]').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.adj === 'off') { setHeadingOffset(st.headingOffset + +b.dataset.d); lockNorth(); } else setCamFov(st.camFov + +b.dataset.d);
}));
// カメラで方角と画角を合わせる：設定を閉じ、カメラの映像に星の名前を重ねて、下の小さな欄だけで合わせる
let adjPrev = null;
async function startAdjust() {
  closePanels(); hideSheet(); if (st.target) stopSeek();
  adjPrev = { names: st.showNames, cons: st.showCons, cam: st.camera, heading: st.headingOffset, camFov: st.camFov };
  st.showNames = true; updateViewButtons();
  document.body.classList.add('adjusting'); $('adjBar').classList.remove('hide');
  clearInterval(adjTimer); adjTimer = setInterval(updateAdjWarn, 500); updateAdjWarn();
  if (!st.camera) await startCamera();
}
// 合わせる画面の知らせ：北がまだ決まっていない・磁気が乱れている・北を固定している
let adjTimer = null;
function updateAdjWarn() {
  const unknown = northUnknown(), tr = unknown ? null : compassTrouble(), lines = [];
  $('adjNorth').disabled = unknown;
  if (unknown) lines.push(T('⚠ 北がまだ決まっていません。いったんスマホを寝かせて（画面を上に向けて）2〜3秒待ってから、合わせてください', '⚠ North is not known yet. Lay the phone down (screen up) for 2–3 seconds, then adjust'));
  else if (tr) lines.push(T(`⚠ 磁気が乱れているようです（${tr.acc != null ? (tr.acc < 0 ? 'コンパスが調整されていません' : `コンパスの誤差 ±${tr.acc}°`) : `コンパスの揺れ ${tr.spread}°`}）。金属・磁石・家電・車から離れると、ずれにくくなります`,
    `⚠ The magnetic field seems disturbed (${tr.acc != null ? (tr.acc < 0 ? 'compass not calibrated' : `compass error ±${tr.acc}°`) : `compass wobble ${tr.spread}°`}). Move away from metal, magnets, appliances and cars`));
  if (sens.northLock) lines.push(sens.ios ? T('北を固定しています（手で合わせたので、コンパスで合わせ直しません。画面を消して戻ったときや開き直したときは、スマホを一度水平に近づけると、この北に戻ります）', 'North is locked (adjusted by hand, so the compass will not re-align it). After the screen turns off or the app reopens, hold the phone closer to flat for a moment to return to this north')
    : T('北を固定しています（手で合わせたので、コンパスで合わせ直しません。画面を消して戻ったときや開き直したときも、この北に戻します）', 'North is locked (adjusted by hand, so the compass will not re-align it). It returns to this north after the screen turns off or the app reopens'));
  const el = $('adjWarn'); el.textContent = lines.join('\n'); el.classList.toggle('hide', !lines.length); el.classList.toggle('bad', unknown || !!tr);
}
function endAdjust() {
  clearInterval(adjTimer); adjTimer = null; alignT = null; showAlignRow();
  document.body.classList.remove('adjusting'); $('adjBar').classList.add('hide');
  // 開いたときと値が同じなら「変更なし」と知らせる（何も変えていないのに保存したように見えないように）
  const same = adjPrev && adjPrev.heading === st.headingOffset && adjPrev.camFov === st.camFov;
  if (adjPrev) { st.showNames = adjPrev.names; st.showCons = adjPrev.cons; updateViewButtons(); if (!adjPrev.cam && st.camera) stopCamera(); }
  adjPrev = null;
  toast(same ? T(`変更なし（方角 ${fmtDeg(st.headingOffset)}・画角 ${st.camFov}°）`, `No change (heading ${fmtDeg(st.headingOffset)}, field of view ${st.camFov}°)`)
    : T(`方角 ${fmtDeg(st.headingOffset)}・画角 ${st.camFov}° で残しました`, `Saved: heading ${fmtDeg(st.headingOffset)}, field of view ${st.camFov}°`));
}
$('setAdjust').addEventListener('click', startAdjust);
$('adjDone').addEventListener('click', endAdjust);
$('adjReset').addEventListener('click', () => { setHeadingOffset(0); unlockNorth(); updateAdjWarn(); });
// 「いま北を向いている」：コンパスアプリなどで北を確かめ、スマホをその方向（地平線）に向けて押す → いまの向きが北（0°）になるよう補正する
$('adjNorth').addEventListener('click', () => {
  if (st.sensor === 'drag' || st.sensor === 'none') { toast(T('向きのセンサーが使えないため、合わせられません', 'Motion sensors are not available')); return; }
  if (northUnknown()) { toast(T('北がまだ決まっていません。<br>いったんスマホを寝かせて（画面を上に向けて）2〜3秒待ってから押してください', 'North is not known yet.<br>Lay the phone down (screen up) for 2–3 seconds, then tap')); return; }
  const { az, alt } = azAlt(V.F);
  if (Math.abs(alt) > 40) { toast(T('スマホを立てて、北の地平線の方へ向けてから押してください', 'Hold the phone upright, facing the northern horizon, then tap')); return; }
  const before = st.headingOffset, d = ((az + 180) % 360 + 360) % 360 - 180;   // いまの向き（北から何度ずれているか）
  setHeadingOffset(before - d); lockNorth(); updateAdjWarn();
  toast(T(`いまの向きを北にしました（補正 ${fmtDeg(before)} → ${fmtDeg(st.headingOffset)}）`, `Set this direction as north (correction ${fmtDeg(before)} → ${fmtDeg(st.headingOffset)})`) + lockedNote());
});
const lockedNote = () => sens.northLock ? T('<br>この北を保ちます（開き直したときも）', '<br>This north is kept (also after reopening)') : '';

// ---- 空の目印（明るい星・惑星・月）で方角を合わせる ----
//  コンパスに頼らずに北を決める方法。天体の説明の「この天体で方角を合わせる」を押すと、カメラで合わせる画面になる。
//  本物のその天体を画面のまん中の○に重ねて「合わせる」を押すと、計算上のその天体の方位と、いまスマホが向いている方位の差を
//  「方角の補正」に入れて、北を固定する。高さは直さない（高さのずれは傾きのセンサーによるもので、方角の補正では直せないため）
let alignT = null;
const ALIGN_MAG = 3.5;   // カメラの映像で見えやすい明るさまで
function alignOk(hit) {
  if (st.sensor === 'drag' || st.sensor === 'none') return false;
  if (hit.kind === 'star') { if (!(starById[hit.id].mag <= ALIGN_MAG)) return false; }
  else if (hit.kind === 'cstar') { if (!(core.mag[hit.id] <= ALIGN_MAG)) return false; }
  else if (hit.kind === 'planet') { if (hit.id === 'uranus' || hit.id === 'neptune') return false; }
  else if (hit.kind !== 'moon') return false;
  const v = targetVec(hit); if (!v) return false;
  const a = azAlt(v).alt; return a > 0 && a < 75;   // 真上に近いと方位が定まらない
}
function setAlignBtn(hit) {
  const b = $('sheetAlign'), ok = alignOk(hit);
  b.classList.toggle('hide', !ok); if (ok) b.textContent = T('◎ この天体で方角を合わせる', '◎ Align heading with this');
}
function showAlignRow() {
  $('adjStar').classList.toggle('hide', !alignT);
  if (alignT) $('adjStarText').textContent = T(`本物の「${alignT.name}」を、画面のまん中の○に重ねて押してください（水色の輪がアプリの中の${alignT.name}）`,
    `Put the real ${alignT.name} in the circle at the center, then tap (the cyan ring is ${alignT.name} in the app)`);
}
$('sheetAlign').addEventListener('click', () => {
  const s = st.selected; if (!s) return;
  alignT = { kind: s.kind, id: s.id, name: $('sheetTitle').textContent };
  if (document.body.classList.contains('adjusting')) hideSheet(); else startAdjust();   // カメラの起動は待たない
  showAlignRow();
});
$('adjStarX').addEventListener('click', () => { alignT = null; showAlignRow(); });
$('adjStarGo').addEventListener('click', () => {
  const t = alignT; if (!t) return;
  if (northUnknown()) { toast(T('北がまだ決まっていません。<br>いったんスマホを寝かせて（画面を上に向けて）2〜3秒待ってから押してください', 'North is not known yet.<br>Lay the phone down (screen up) for 2–3 seconds, then tap')); return; }
  const v = targetVec(t); if (!v) return;
  const o = azAlt(v), c = azAlt(V.F);
  if (o.alt <= 0) { toast(T(`「${t.name}」はいま地平線の下です`, `${t.name} is below the horizon now`)); return; }
  if (o.alt >= 75) { toast(T(`「${t.name}」は真上に近く、方角を合わせにくいです。もっと低い天体で合わせてください`, `${t.name} is too close to overhead. Use an object lower in the sky`)); return; }
  if (Math.abs(c.alt - o.alt) > 10) { toast(T(`高さがずれています（まん中 ${Math.round(c.alt)}°・${t.name} ${Math.round(o.alt)}°）。<br>本物の${t.name}を、まん中の○に重ねてから押してください`, `The height does not match (center ${Math.round(c.alt)}°, ${t.name} ${Math.round(o.alt)}°).<br>Put the real ${t.name} in the center circle, then tap`)); return; }
  const before = st.headingOffset, d = ((o.az - c.az) % 360 + 540) % 360 - 180;
  if (Math.abs(d) > 120) { toast(T(`方角が ${Math.round(Math.abs(d))}° も違います。別の天体を重ねていませんか？`, `The heading differs by ${Math.round(Math.abs(d))}°. Is it a different object?`)); return; }
  setHeadingOffset(before + d); lockNorth(); updateAdjWarn();
  alignT = null; showAlignRow();
  toast(T(`「${t.name}」に合わせました（補正 ${fmtDeg(before)} → ${fmtDeg(st.headingOffset)}）`, `Aligned with ${t.name} (correction ${fmtDeg(before)} → ${fmtDeg(st.headingOffset)})`) + lockedNote());
});
// 合わせる天体の、アプリの中の位置を水色の輪で示す
function drawAlign() {
  if (!alignT || !document.body.classList.contains('adjusting')) return;
  const v = targetVec(alignT), p = v && proj(v); if (!p) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(125,235,255,.95)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.arc(p[0], p[1], 16, 0, 7); ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle = 'rgba(125,235,255,.95)'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(alignT.name, p[0], p[1] - 22);
  ctx.restore();
}
// 言語（切り替えたらページを読み込み直す）
$('setLang').value = LANG;
$('setLang').addEventListener('change', e => { try { localStorage.setItem('hoshizora.lang', e.target.value); } catch (err) { } location.reload(); });
$('setCamFov').addEventListener('input', e => setCamFov(+e.target.value));
// 手ぶれ補正の強さ（次に開いたときも残す）
try { const s = localStorage.getItem('hoshizora.stab'); if (STAB[s]) st.stab = s; } catch (e) { }
$('setStab').value = st.stab;
$('setStab').addEventListener('change', e => { st.stab = e.target.value; try { localStorage.setItem('hoshizora.stab', st.stab); } catch (err) { } });
function declText() { const d = st.decl, a = Math.abs(d).toFixed(1); return Math.abs(d) < 0.05 ? T('なし', 'none') : d < 0 ? T(`西に${a}°`, `${a}° W`) : T(`東に${a}°`, `${a}° E`); }
const declNote = () => sens.ios ? T('（iPhone の方位は真北が基準なので、補正しない）', ' (not applied: the iPhone heading is already true north)') : T('（自動で補正）', ' (corrected automatically)');
function updateSetInfo() {
  const sensor = { fused: (qs.on ? T('回転で受け取る・', 'quaternion · ') : T('角度で受け取る・', 'angles · ')) + T('ジャイロ＋方位の補正（北のずれ ', 'gyro + compass correction (offset ') + (sens.yaw == null ? '—' : Math.round(sens.yaw * R2D) + '°') + T('）', ')') + (sens.northLock ? T('・北は固定中（手で合わせたため）', ' · north locked (adjusted by hand)') : ''), abs: T('方位センサーのみ', 'compass only'), rel: T('北が分からないモード（補正で合わせてください）', 'north unknown (use heading correction)'), drag: T('センサーなし（ドラッグで見回す）', 'no sensor (drag to look around)'), none: T('確認中', 'checking') }[st.sensor] + (sens.ios ? ' · iPhone' : '');
  $('setInfo').textContent = T(`版：${APP_VERSION}
向き：${sensor}\n磁気の北のずれ：${declText()}${declNote()}\n場所：${fmtLat(st.lat)} ${fmtLon(st.lon)}（${st.locSrc}）\n星のデータ：${core.n.toLocaleString()}個（6.5等まで）＋拡大時 ${deep ? deep.n.toLocaleString() + "個" : "約7万5千個"}（9等まで）`, `Version: ${APP_VERSION}\nOrientation: ${sensor}\nMagnetic declination: ${declText()}${declNote()}\nLocation: ${fmtLat(st.lat)} ${fmtLon(st.lon)} (${st.locSrc})\nStars: ${core.n.toLocaleString('en')} (to mag 6.5) + ${deep ? deep.n.toLocaleString('en') : 'about 75,000'} when zoomed (to mag 9)`);
}
// 写真の出典の一覧（設定の「出典・ライセンス」）
const PHOTO_NAME = LANG === 'en' ? { moon: 'Moon surface', sun: 'Sun', mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', m45: 'Pleiades', m42: 'Orion Nebula', m31: 'Andromeda Galaxy', magellan: 'Magellanic Clouds', voyager: 'Voyager', pioneer: 'Pioneer', newhorizons: 'New Horizons', parker: 'Parker Solar Probe', solarorbiter: 'Solar Orbiter' } : { moon: '月の表面', sun: '太陽', mercury: '水星', venus: '金星', mars: '火星', jupiter: '木星', saturn: '土星', uranus: '天王星', neptune: '海王星', m45: 'すばる', m42: 'オリオン大星雲', m31: 'アンドロメダ銀河', magellan: '大・小マゼラン雲', voyager: 'ボイジャー', pioneer: 'パイオニア', newhorizons: 'ニュー・ホライズンズ', parker: 'パーカー・ソーラー・プローブ', solarorbiter: 'ソーラー・オービター' };
const LICENSE_URL = { 'CC BY-SA 3.0 igo': 'https://creativecommons.org/licenses/by-sa/3.0/igo/deed.ja' };
function link(href, text) { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = text; return a; }
for (const [key, c] of Object.entries(IMG_CREDITS)) {
  const row = document.createElement('div');
  const b = document.createElement('b'); b.textContent = (PHOTO_NAME[key] || key) + T('：', ': ');
  row.append(b, (c.author || T('作者不明', 'unknown author')) + ' / ');
  row.append(LICENSE_URL[c.license] ? link(LICENSE_URL[c.license], c.license) : c.license);
  row.append(T('（', ' ('), link(c.page, T('写真のページ', 'photo page')), T('）', ')'));
  $('photoCredits').append(row);
}

// カメラ
let camStream = null;
async function startCamera() {
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error(T('このページではカメラを使えません（https で開く必要があります）', 'The camera is not available on this page (https is required)'));
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    const v = $('cam'); v.srcObject = camStream; await v.play().catch(() => { }); if (st.paused) v.pause();
    st.camera = true; document.body.classList.add('camera'); $('bCam').classList.add('on'); showZoom();
    if (!document.body.classList.contains('adjusting')) toast(T('カメラの映像に星を重ねています。<br>ずれるときは「設定」→「カメラで方角と画角を合わせる」', 'Stars are overlaid on the camera view.<br>If they are misaligned, use Settings → Align heading and field of view'));
  } catch (e) { toast(T('カメラを使えませんでした。', 'Could not use the camera.')); $('toast').append(document.createElement('br'), String(e.message || e.name || '')); }
}
function stopCamera() {
  if (camStream) camStream.getTracks().forEach(t => t.stop());
  camStream = null; $('cam').srcObject = null; st.camera = false; document.body.classList.remove('camera'); $('bCam').classList.remove('on'); showZoom();
}

// お知らせ
let toastTimer = null;
// ファイルを渡す：スマホでは共有の画面（「画像を保存」「ファイルに保存」など）、使えなければダウンロード
function saveOrShare(blob, name, title) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title }).catch(e => { if (e && e.name !== 'AbortError') downloadBlob(blob, name); });
  } else downloadBlob(blob, name);
}
function downloadBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function toast(html) { const t = $('toast'); t.innerHTML = html; t.classList.remove('hide'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hide'), 4200); }

// 現在地
function updateDecl() { try { st.decl = magDeclination(st.lat, st.lon, new Date()); } catch (e) { st.decl = 0; } }
updateDecl();
function getLocation() {
  if (!navigator.geolocation) { toast(T('現在地が取れないため、東京の空で表示しています', 'Location unavailable — showing the sky from Tokyo')); return; }
  navigator.geolocation.getCurrentPosition(p => {
    st.lat = p.coords.latitude; st.lon = p.coords.longitude; st.locSrc = 'GPS'; updateDecl();
  }, () => { st.locSrc = T('仮：東京', 'default: Tokyo'); toast(T('現在地が取れないため、東京の空で表示しています', 'Location unavailable — showing the sky from Tokyo')); },
  { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 });
}

// ---- 歩きの検知：加速度の大きさ（重力込み）から、歩くときの規則的な上下の揺れを数える ----
// スマホを回す・傾けるだけでは重力込みの大きさはほぼ変わらない（約9.8）ので数えない。
// 1歩 = 揺れの山（基準から +0.6 m/s² 以上、前の山から0.3秒以上あける）。
// 続けて4歩以上（直近の最大6歩で見る）・歩く速さの間隔（平均0.35〜1秒）で、そろっている（ばらつき25%未満）→ 暗くする（利用者の指定で4歩。歩き始めて約1.5〜2.5秒）。
// さらに揺れの波そのものが1歩の間隔でくり返しているか（数えた歩の範囲だけで、1歩の間隔ずらしたときの自己相関 0.7 以上）も見て、見回しや乗り物の不規則な振動と見分ける。最後の1歩から2秒で戻す
const walk = { on: true, base: null, y: 0, p1: 0, p2: 0, t: 0, steps: [], walking: false, last: 0, events: 0, buf: [], per: 0 };
try { walk.on = localStorage.getItem('hoshizora.walk') !== 'off'; } catch (e) { }
$('setWalk').checked = walk.on;
$('setWalk').addEventListener('change', e => { walk.on = e.target.checked; try { localStorage.setItem('hoshizora.walk', walk.on ? 'on' : 'off'); } catch (err) { } if (!walk.on) setWalking(false); });
function setWalking(on) { if (walk.walking === on) return; walk.walking = on; $('walkVeil').classList.toggle('hide', !on); }
function onMotion(e) {
  const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
  const now = performance.now() / 1000, m = Math.hypot(a.x, a.y, a.z);
  walk.events++;
  const dt = walk.t ? clamp(now - walk.t, 0.001, 0.2) : 0.016; walk.t = now;
  if (walk.base == null) walk.base = m;
  walk.base += (m - walk.base) * Math.min(1, dt / 1.0);          // ゆっくりした基準（約9.8）
  walk.y += (m - walk.base - walk.y) * Math.min(1, dt / 0.05);   // 細かい震えをならす
  // 山を見つける（1つ前が両隣より高く、しきい値を超えている）
  if (walk.p1 > 0.6 && walk.p1 >= walk.p2 && walk.p1 > walk.y && now - walk.last > 0.3) { walk.last = now; walk.steps.push(now); }
  walk.p2 = walk.p1; walk.p1 = walk.y;
  walk.buf.push(now, walk.y); while (walk.buf.length && now - walk.buf[0] > 5) walk.buf.splice(0, 2);
  while (walk.steps.length && now - walk.steps[0] > 5) walk.steps.shift();
  if (!walk.on) return;
  if (walk.walking) { if (now - walk.last > 2) setWalking(false); return; }
  const s = walk.steps.slice(-6); if (s.length < 4 || now - walk.last > 1) return;
  const iv = s.slice(1).map((t, i) => t - s[i]), mean = iv.reduce((x, y) => x + y, 0) / iv.length;
  const sd = Math.sqrt(iv.reduce((x, y) => x + (y - mean) ** 2, 0) / iv.length);
  if (s[s.length - 1] - s[0] >= 1.05 && mean > 0.35 && mean < 1.0 && sd / mean < 0.25 && Math.max(...iv) < 1.2) { walk.per = periodicity(s[0] - 0.2, mean); if (walk.per > 0.7) setWalking(true); }
}
// 数えた歩の範囲（from 以降）の揺れを 0.02秒ごとに並べ直し、1歩の間隔（period）くらいずらしたときにどれだけ重なるか（1 = 同じ波のくり返し、0 = 無関係）
function periodicity(from, period) {
  let i0 = 0; while (i0 < walk.buf.length && walk.buf[i0] < from) i0 += 2;
  const b = walk.buf.slice(i0), n = b.length / 2; if (n < 30) return 0;
  const t0 = b[0], t1 = b[b.length - 2], step = 0.02, x = [];
  for (let t = t0, j = 0; t <= t1; t += step) { while (j < n - 2 && b[(j + 1) * 2] < t) j++; const ta = b[j * 2], tb = b[j * 2 + 2], k = tb > ta ? (t - ta) / (tb - ta) : 0; x.push(b[j * 2 + 1] + (b[j * 2 + 3] - b[j * 2 + 1]) * clamp(k, 0, 1)); }
  const m = x.reduce((p, q) => p + q, 0) / x.length; for (let i = 0; i < x.length; i++) x[i] -= m;
  let best = 0;
  for (let L = Math.round(period * 0.8 / step); L <= Math.round(period * 1.2 / step) && L < x.length - 20; L++) {   // 数えた歩の間隔のまわりだけ
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i + L < x.length; i++) { sxy += x[i] * x[i + L]; sxx += x[i] * x[i]; syy += x[i + L] * x[i + L]; }
    const r = sxy / Math.sqrt(sxx * syy || 1); if (r > best) best = r;
  }
  return best;
}
function walkDiag() {
  const s = walk.steps, iv = s.slice(1).map((t, i) => t - s[i]), mean = iv.length ? iv.reduce((x, y) => x + y, 0) / iv.length : 0;
  return `${T('歩きの検知', 'Walk detection')}：${walk.on ? '' : T('切 ', 'off ')}${T('5秒の歩数', 'steps/5s')} ${s.length}${mean ? T('・間隔 ', ' · interval ') + mean.toFixed(2) + T('秒', 's') : ''}${walk.per ? T('・くり返し ', ' · periodicity ') + walk.per.toFixed(2) : ''}${walk.walking ? T('・歩いている', ' · walking') : ''}（${T('受信', 'events')} ${walk.events}）`;
}

// ---- 起動時の注意（毎回） ----
setTimeout(() => { $('go').disabled = false; $('goText').textContent = T('わかりました', 'I understand'); }, 2000);
$('go').addEventListener('click', async () => {
  // iPhone は、ボタンを押したときに向きのセンサーの許可を求める必要がある
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') { try { await DeviceMotionEvent.requestPermission(); } catch (e) { } }
      if (r !== 'granted') toast(T('向きのセンサーが許可されませんでした。<br>指でドラッグして見回せます', 'Motion sensor access was denied.<br>Drag with your finger to look around'));
    }
  } catch (e) { }
  startQuatSensors();
  addEventListener('deviceorientationabsolute', e => onOrient(e, true));
  addEventListener('deviceorientation', e => onOrient(e, false));
  addEventListener('devicemotion', onMotion);
  setTimeout(() => {
    if (st.sensor === 'none') { st.sensor = 'drag'; toast(T('向きのセンサーが見つかりません。<br>指やマウスでドラッグすると見回せます', 'No motion sensor found.<br>Drag with your finger or mouse to look around')); }
    else if (st.sensor === 'rel' && sens.ios) toast(T('北の向きを合わせるため、<br>いったんスマホを水平に近づけてください', 'To find north,<br>hold your phone closer to flat for a moment'));
    else if (st.sensor === 'rel') toast(T('北の向きが分からないため、方角がずれることがあります。<br>「設定」の方角の補正で合わせられます', 'North is unknown, so directions may be off.<br>Adjust with Heading correction in Settings'));
  }, 1800);
  getLocation();
  $('warn').classList.add('gone');
});

// ---- 検索（選んだ天体を、画面の外なら矢印、画面の中なら点滅する輪で示す。画面は動かさない） ----
const kanaToHira = s => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const normName = s => kanaToHira(String(s).normalize('NFKC').toLowerCase()).replace(/[\s・（）()「」ー\-－.,、。]/g, '');
const READING = {
  sun: 'たいよう', moon: 'つき', mercury: 'すいせい', venus: 'きんせい よいのみょうじょう あけのみょうじょう', mars: 'かせい', jupiter: 'もくせい', saturn: 'どせい', uranus: 'てんのうせい', neptune: 'かいおうせい',
  winter_tri: 'ふゆのだいさんかく', summer_tri: 'なつのだいさんかく', spring_tri: 'はるのだいさんかく', autumn_sq: 'あきのしへんけい', winter_dia: 'ふゆのだいやもんど ふゆのだいろっかっけい',
  big_dipper: 'ほくとしちせい', nanto: 'なんとろくせい', spring_curve: 'はるのだいきょくせん',
  M42: 'おりおんだいせいうん', M31: 'あんどろめだぎんが', LMC: 'だいまぜらんうん', SMC: 'しょうまぜらんうん', M45: 'ぷれあですせいだん すばる',
  M1: 'かにせいうん', M8: 'ひがたせいうん', M11: 'のがもせいだん', M13: 'へるくれすざきゅうじょうせいだん', M16: 'わしせいうん', M17: 'おめがせいうん はくちょうせいうん', M20: 'さんれつせいうん',
  M24: 'いてざすたーくらうど', M27: 'あれいじょうせいうん', M33: 'さんかくざぎんが', M43: 'どめらんのせいうん', M44: 'ぷれせぺせいだん', M51: 'こもちぎんが', M57: 'かんじょうせいうん',
  M63: 'ひまわりぎんが', M64: 'くろめぎんが', M76: 'しょうあれいじょうせいうん', M81: 'ぼーでのぎんが', M82: 'はまきぎんが', M83: 'みなみのかいてんはなびぎんが', M87: 'おとめざえー',
  M97: 'ふくろうせいうん', M101: 'かいてんはなびぎんが', M104: 'そんぶれろぎんが', NGC5139: 'おめがせいだん', NGC104: 'きょしちょうざ47', NGC3372: 'いーたかりーなせいうん',
  NGC2070: 'たらんちゅらせいうん', NGC5128: 'けんたうるすざえー', NGC253: 'ちょうこくしつざぎんが', NGC4755: 'ほうせきばこせいだん', IC2602: 'みなみのぷれあです',
  umi_a: 'ほっきょくせい', lyr_a: 'おりひめぼし', aql_a: 'ひこぼし', cru: 'みなみじゅうじせい', car_a: 'なんきょくろうじんせい',
};
const SEARCH = [];
function addSearch(kind, id, name, label, extra = '', exact = []) {
  const wk = kind + ':' + id, w = WAMEI[WAMEI_ALIAS[wk] || wk];
  if (w) extra += ' ' + w.name + ' ' + w.yomi + ' ' + w.en;
  if (WAMEI_EXTRA[wk]) extra += ' ' + WAMEI_EXTRA[wk];
  extra += ' ' + (NAME_JA[kind + ':' + id] || '') + ' ' + (kind === 'deep' && deepById[id].info.ja ? deepById[id].info.ja : '');
  SEARCH.push({ kind, id, name, label, nn: normName(name), key: normName(name + ' ' + name.replace(/座/g, 'ざ') + ' ' + (READING[id] || '') + ' ' + id + ' ' + extra), exact: new Set([id, name, ...exact].map(normName)) });
}
// 星の呼び名（バイエル名・フラムスティード番号）と HIP／HD 番号で探すための言葉。
// ギリシャ文字は打ちにくいので「イプシロン」「epsilon」「eps」でも探せるようにする（例：オリオン座イプシロン星、eps ori、HIP 26311）
const GREEK_WORDS = {
  'α': 'alpha alp アルファ', 'β': 'beta bet ベータ', 'γ': 'gamma gam ガンマ', 'δ': 'delta del デルタ', 'ε': 'epsilon eps イプシロン エプシロン',
  'ζ': 'zeta zet ゼータ', 'η': 'eta イータ エータ', 'θ': 'theta the シータ テータ', 'ι': 'iota iot イオタ', 'κ': 'kappa kap カッパ', 'λ': 'lambda lam ラムダ',
  'μ': 'mu ミュー', 'ν': 'nu ニュー', 'ξ': 'xi グザイ クシー', 'ο': 'omicron omi オミクロン', 'π': 'pi パイ', 'ρ': 'rho ロー', 'σ': 'sigma sig シグマ',
  'τ': 'tau タウ', 'υ': 'upsilon ups ウプシロン', 'φ': 'phi ファイ', 'χ': 'chi カイ', 'ψ': 'psi プサイ', 'ω': 'omega ome オメガ',
};
function starSearchWords(k) {
  const d = core.des[k], ab = CON_LIST[core.con[k]], ja = CON_JA[ab] || ab, en = CON_EN[ab] || ab;
  const keys = [], exact = [];
  if (d) {
    const num = /^\d/.test(d);
    // α¹ のような肩の数字は、つけてもつけなくても探せるようにする（「ケンタウルス座α星」で α¹ も α² も）
    const sup = num ? [''] : d.length > 1 ? [d.slice(1), ''] : [''];
    const letters = num ? [] : [d[0], ...(GREEK_WORDS[d[0]] || '').split(' ').filter(Boolean)];
    const forms = num ? [d] : letters.flatMap(g => sup.map(x => g + x));
    for (const g of forms) {
      const j = num ? `${ja}${g}番星` : `${ja}${g}星`;
      keys.push(j, j.replace(/座/g, 'ざ').replace(/番星$/, 'ばんせい').replace(/星$/, 'せい'), `${g} ${ab}`, `${g} ${en}`);
    }
    exact.push(num ? `${ja}${d}番星` : `${ja}${d}星`, `${d} ${ab}`);
  }
  const c = core.cat[k]; if (c) { const s = c > 0 ? 'HIP ' + c : 'HD ' + (-c); keys.push(s); exact.push(s); }
  return { keys, exact };
}
addSearch('sun', 'sun', T('太陽', 'Sun'), T('恒星', 'Star'), 'sun 太陽 たいよう'); addSearch('moon', 'moon', T('月', 'Moon'), T('衛星', 'Satellite'), 'moon 月 つき');
planetData.forEach(p => addSearch('planet', p.id, p.name, T('惑星', 'Planet'), (PLANET_EN[p.id] || [''])[0]));
probeData.forEach(p => addSearch('probe', p.id, p.name, T('探査機', 'Spacecraft'), (PROBE_EN[p.id] || [''])[0]));
addSearch('iss', 'iss', T('国際宇宙ステーション（ISS）', 'International Space Station (ISS)'), T('人工衛星', 'Satellite'), 'iss アイエスエス こくさいうちゅうすてーしょん きぼう kibo 宇宙ステーション space station', ['ISS', '国際宇宙ステーション', 'きぼう']);
ASTERISMS.forEach(a => addSearch('ast', a.id, a.name, T('星の並び', 'Asterism'), (AST_EN[a.id] || [''])[0]));
CONSTELLATIONS.forEach(c => addSearch('cons', c.id, c.name, T('星座', 'Constellation'), (CONS_EN[c.id] || [c.words || ''])[0]));   // cons-lines.js で足した星座は、学名・英語の意味・略号でも探せる
starData.filter(s => s.name).forEach(s => {
  const w = s.core != null ? starSearchWords(s.core) : { keys: [], exact: [] };   // ベテルギウスは「オリオン座α星」「HIP 27989」でも
  addSearch('star', s.id, s.name, consOf[s.id] ? T(consOf[s.id].name + 'の星', 'Star in ' + consOf[s.id].name) : T('恒星', 'Star'), (STAR_NAME_EN[s.id] || '') + '|' + w.keys.join('|'), w.exact);
});
deepData.forEach(o => {
  // 2つをまとめた天体（NGC869/884 など）は、2つめの番号（NGC 884）でも探せるようにする
  const pair = o.cat && o.cat.includes('/') ? o.cat.split('/').slice(1).map(n => o.cat.match(/^[A-Z]+/)[0] + n) : [];
  const nums = [...o.ids, ...pair, ...(o.cw || []).map(n => 'C' + n)];
  addSearch('deep', o.id, o.name, T(o.typeInfo.ja, o.typeInfo.en), [o.info.en || o.en || '', o.info.ja || '', o.id, o.cat || '', ...nums, ...(o.cw || []).map(n => 'Caldwell ' + n)].join(' '), nums);
});
// 流星群：選ぶと放射点へ案内する。「流星群」「流れ星」「ペルセウス」などで探せる
SHOWERS.forEach(sh => addSearch('shower', sh.id, T(sh.ja, sh.en), T('流星群（放射点）', 'Meteor shower (radiant)'), [sh.en, sh.ja, sh.yomi, 'りゅうせいぐん 流星群 ながれぼし 流れ星 meteor shower'].join(' ')));
// 名前のない星（普段表示している6.5等までの約8,900個）を、呼び名と HIP／HD 番号で。拡大したときだけの暗い星は入れない
// 言葉どうしは「|」で区切り、「42 Cam」と「M42」のように別の言葉にまたがって当たらないようにする
{
  const first = SEARCH.length;
  for (let k = 0; k < core.n; k++) {
    const sid = coreToStar.get(k);
    if (sid && starById[sid].name) continue;   // 名前のある星は上で入れた（手で選んだ名前のない星は、ここで kind 'star' として入れる）
    const name = starDes(core, k) || starCat(core, k); if (!name) continue;
    const { keys, exact } = starSearchWords(k), cn = conName(CON_LIST[core.con[k]]);
    SEARCH.push({ kind: sid ? 'star' : 'cstar', id: sid || k, name, label: T(cn + 'の星', 'Star in ' + cn), nn: normName(name), key: keys.map(normName).join('|'), exact: new Set(exact.map(normName)) });
  }
  // 同じ呼び名の星（はくちょう座61番星の A と B など）は、見分けられるよう番号を添える
  const cnt = {}; for (let i = first; i < SEARCH.length; i++) cnt[SEARCH[i].name] = (cnt[SEARCH[i].name] || 0) + 1;
  for (let i = first; i < SEARCH.length; i++) { const s = SEARCH[i], c = starCat(core, s.kind === 'star' ? starById[s.id].core : s.id); if (cnt[s.name] > 1 && c) s.label += T('・', ' · ') + c; }
}

function targetVec(t) {
  switch (t.kind) {
    case 'star': return starById[t.id].enu;
    case 'cstar': return mulMV(lastM, [core.v[t.id * 3], core.v[t.id * 3 + 1], core.v[t.id * 3 + 2]]);
    case 'cons': return mulMV(lastM, consById[t.id].v);
    case 'ast': return mulMV(lastM, astById[t.id].v);
    case 'planet': return planetById[t.id].enu;
    case 'probe': return probeById[t.id].enu;
    case 'iss': return iss.enu;
    case 'deep': return mulMV(lastM, deepById[t.id].v);
    case 'sun': return sunEnu;
    case 'moon': return moonEnu;
    case 'shower': return mulMV(lastM, showerById[t.id].v);   // 流星群の放射点（showers.js）
    case 'comet': return cometEnu(t.id, julianDay(lastNow), lastM);   // 彗星（comets.js）
  }
  return null;
}
function shortWhere(v) {
  if (!v) return '';
  const { az, alt } = azAlt(v);
  return alt < 0 ? T(`${dirName(az)}・地平線の下`, `${dirName(az)} · below horizon`) : T(`${dirName(az)}・高さ${Math.round(alt)}°`, `${dirName(az)} · alt ${Math.round(alt)}°`);
}
// 彗星は、表示している日時に明るい（予想12等まで）ものだけを検索に入れる。データや日時が変わるので、検索を開くたびに入れ直す
function refreshCometSearch() {
  for (let i = SEARCH.length - 1; i >= 0; i--) if (SEARCH[i].kind === 'comet') SEARCH.splice(i, 1);
  for (const c of brightComets(julianDay(lastNow))) addSearch('comet', c.id, T(c.ja, c.en), T('彗星', 'Comet'), [c.name, c.des, c.who, c.kana, cometYomi(c.kana), 'すいせい 彗星 ほうきぼし ほうき星 comet'].join(' '), [c.des]);
}
function renderSearch() {
  refreshCometSearch();
  const q = normName($('searchInput').value);
  const box = $('searchRes'); box.textContent = '';
  let list = q ? SEARCH.filter(s => s.key.includes(q)) : SEARCH.filter(s => ['planet', 'moon', 'ast', 'probe', 'iss', 'comet'].includes(s.kind) || (s.kind === 'cons' && ['ori', 'sco', 'cyg'].includes(s.id)) || (s.kind === 'shower' && showerWindow(showerById[s.id], lastNow).active));   // 流星群は出ている時期だけ
  // 番号（C20・NGC 7000 など）や名前がぴったり合うもの → 名前の始まりが合うもの → そのほか の順
  const rank = s => s.exact.has(q) ? 0 : s.nn.startsWith(q) ? 1 : 2;
  if (q) list.sort((a, b) => rank(a) - rank(b));
  else list.sort((a, b) => (b.kind === 'shower') - (a.kind === 'shower'));   // 出ている流星群は先頭に
  list = list.slice(0, 40);
  if (!list.length) { const d = document.createElement('div'); d.className = 'none'; d.textContent = T('見つかりませんでした', 'Nothing found'); box.append(d); return; }
  for (const s of list) {
    const b = document.createElement('button');
    const left = document.createElement('span'); left.textContent = s.name;
    const em = document.createElement('em'); em.textContent = shortWhere(targetVec(s)); left.append(em);
    const small = document.createElement('small'); small.textContent = s.label;
    b.append(left, small);
    b.addEventListener('click', () => startSeek(s));
    box.append(b);
  }
}
function startSeek(s) {
  st.target = { kind: s.kind, id: s.id, name: s.name, seen: false };
  closePanels(); hideSheet();
  $('seek').classList.remove('hide'); document.body.classList.add('seeking');
}
function stopSeek() { st.target = null; $('seek').classList.add('hide'); document.body.classList.remove('seeking'); }
$('bSearch').addEventListener('click', () => {
  const open = $('searchPanel').classList.contains('hide'); closePanels(); hideSheet();
  if (open) { updateVvh(); $('searchPanel').classList.remove('hide'); $('bSearch').classList.add('on'); $('searchInput').value = ''; renderSearch(); $('searchInput').focus(); }
});
$('searchInput').addEventListener('input', renderSearch);
$('seekClose').addEventListener('click', stopSeek);
$('seekText').addEventListener('click', () => { if (st.target) showInfo({ kind: st.target.kind, id: st.target.id }); });

let lastSeek = '';
function drawTarget() {
  const t = st.target; if (!t) return;
  const v = targetVec(t);
  let msg;
  if (!v && t.kind === 'iss') msg = issNoData();
  else if (!v && t.kind === 'comet') msg = cometNoData();
  else if (!v) msg = T(`「${t.name}」はこの日時の位置データがありません`, `No position data for ${t.name} at this date`);
  else {
    const x = dot(v, V.R), y = dot(v, V.U), f = dot(v, V.F);
    const ang = Math.acos(clamp(f, -1, 1)) * R2D;
    const p = proj(v);
    const land = W > H;
    const top = land ? 92 : 128, bottom = H - (land ? 60 : 128), left = 28, right = W - (land ? 96 : 28);   // 横向きはボタンが右にある
    const now = performance.now() / 1000;
    if (p && p[0] > left && p[0] < right && p[1] > top && p[1] < bottom) {
      // 画面の中：点滅する二重の輪
      const r1 = 20 + 4 * Math.sin(now * 5);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,211,110,.95)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p[0], p[1], r1, 0, 7); ctx.stroke();
      ctx.strokeStyle = `rgba(255,211,110,${0.35 + 0.25 * Math.sin(now * 5)})`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p[0], p[1], r1 + 10, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,211,110,.95)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ctx.beginPath(); ctx.moveTo(p[0] + Math.cos(a) * (r1 + 16), p[1] + Math.sin(a) * (r1 + 16)); ctx.lineTo(p[0] + Math.cos(a) * (r1 + 26), p[1] + Math.sin(a) * (r1 + 26)); ctx.stroke(); }
      ctx.font = `bold 14px ${FONT}`; ctx.fillStyle = '#ffd36e'; const w = ctx.measureText(t.name).width;
      ctx.fillText(t.name, p[0] - w / 2, p[1] - r1 - 32);
      ctx.restore();
      if (!t.seen) { t.seen = true; if (navigator.vibrate) navigator.vibrate(40); }
      msg = T(`「${t.name}」は画面の中にあります`, `${t.name} is on screen`) + (v[2] < 0 ? T('（地平線の下）', ' (below the horizon)') : '');
    } else {
      // 画面の外：端に矢印
      let dx = x, dy = -y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L; if (Math.hypot(x, y) < 1e-6) { dx = 0; dy = 1; }
      const cx = W / 2, cy = H / 2;
      const tx = dx > 0 ? (right - cx) / dx : dx < 0 ? (left - cx) / dx : Infinity;
      const ty = dy > 0 ? (bottom - cy) / dy : dy < 0 ? (top - cy) / dy : Infinity;
      const k = Math.min(tx, ty), ax = cx + dx * k, ay = cy + dy * k;
      const pulse = 1 + 0.12 * Math.sin(now * 5);
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(dy, dx)); ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ffd36e'; ctx.strokeStyle = 'rgba(30,20,0,.8)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -13); ctx.lineTo(-4, 0); ctx.lineTo(-10, 13); ctx.closePath(); ctx.stroke(); ctx.fill();
      ctx.restore();
      ctx.font = `bold 12px ${FONT}`; const l1 = t.name, l2 = T(`あと ${Math.round(ang)}°`, `${Math.round(ang)}° away`);
      const w = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 14;
      ctx.font = `11px ${FONT}`; const w2 = ctx.measureText(l2).width + 14;
      const bw = Math.max(w, w2), bx = clamp(ax - dx * 46 - bw / 2, 6, W - bw - 6), by = clamp(ay - dy * 40 - 18, top - 30, bottom);
      ctx.fillStyle = 'rgba(40,30,5,.82)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, 36, 8) : ctx.rect(bx, by, bw, 36); ctx.fill();
      ctx.font = `bold 12px ${FONT}`; ctx.fillStyle = '#ffd36e'; ctx.fillText(l1, bx + 7, by + 15);
      ctx.font = `11px ${FONT}`; ctx.fillStyle = '#ffe9b0'; ctx.fillText(l2, bx + 7, by + 30);
      t.seen = false;
      const side = (dy < -0.5 ? '上' : dy > 0.5 ? '下' : '') + (dx < -0.5 ? '左' : dx > 0.5 ? '右' : '');
      const sideT = (LANG === 'en' ? { 上: 'up', 下: 'down', 左: 'left', 右: 'right', 上左: 'up-left', 上右: 'up-right', 下左: 'down-left', 下右: 'down-right' } : { 上: '上', 下: '下', 左: '左', 右: '右', 上左: '左上', 上右: '右上', 下左: '左下', 下右: '右下' })[side] || '';
      msg = T(`「${t.name}」は${sideT ? sideT + 'へ' : ''}あと${Math.round(ang)}°`, `${t.name}: ${Math.round(ang)}°${sideT ? ' ' + sideT : ''}`) + (v[2] < 0 ? T('（地平線の下）', ' (below the horizon)') : '');
    }
  }
  if (msg !== lastSeek) { lastSeek = msg; $('seekText').textContent = msg; }
}

updateVvh();
requestAnimationFrame(frame);

// ---- 電波がなくても開けるようにする（sw.js）。パソコンの確認用サーバーでは、直したファイルがすぐ見えるよう使わない（?sw=1 で試せる） ----
if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw=1/.test(location.search))) {
  navigator.serviceWorker.register('sw.js').catch(() => { });
}

// ---- センサーの様子（不具合の調査用。設定で表示する） ----
const diagHist = [];
let diagTimer = null;
function azDeg(v) { return v ? ((Math.atan2(v[0], v[1]) * R2D) + 360) % 360 : null; }
function spread(list) {   // 角度の広がり（最大−最小、360°の折り返しを考える）
  const xs = list.filter(x => x != null); if (xs.length < 2) return 0;
  const base = xs[0]; const ds = xs.map(x => ((x - base + 540) % 360) - 180);
  return Math.max(...ds) - Math.min(...ds);
}
function updateDiag() {
  const view = azDeg(V.F), rel = sens.rel ? refAz(sens.rel) * R2D : null, abs = sens.ios ? sens.iosHeading : sens.abs ? refAz(sens.abs) * R2D : null;
  diagHist.push({ view, abs }); if (diagHist.length > 8) diagHist.shift();
  const f = n => n == null ? '—' : (Math.round(((n % 360) + 360) % 360 * 10) / 10).toFixed(1) + '°';
  const how = qs.on ? T('回転（クォータニオン）', 'quaternion') : T('角度（alpha/beta/gamma）', 'angles (alpha/beta/gamma)');
  $('diag').textContent = [
    `${T('版', 'Version')}：${APP_VERSION}`,
    `${T('受け取り方', 'Input')}：${how}`,
    `${T('回転の方式', 'Quaternion')}：${qs.error ? T('使えない（', 'unavailable (') + qs.error + T('）', ')') : qs.decided || (qs.conv ? '' : T('確認中', 'checking'))}`,
    `${T('受信数：回転', 'Events: quaternion')} ${qs.count} / ${T('角度', 'angles')} ${sens.eulerCount || 0}`,
    ...(sens.ios ? [`${T('iPhoneの方位', 'iPhone heading')}：${sens.iosHeading == null ? "—" : sens.iosHeading.toFixed(1) + "°"} (±${sens.iosAcc == null ? "—" : sens.iosAcc + "°"})`, `${T('北合わせ', 'North alignment')}：${sens.northLock ? T('固定（手で合わせたため）', 'locked (adjusted by hand)') : sens.iosUsable ? T('使用中（水平に近い）', 'active (near flat)') : T('止めている（スマホを立てているため）', 'paused (phone upright)')}`] : []),
    `${T('画面の向き', 'View')}：${f(view)} (${T('高さ', 'alt')} ${Math.round(Math.asin(clamp(V.F[2], -1, 1)) * R2D)}°)`,
    `${T('ジャイロ側', 'Gyro')}：${f(rel)}  ${T('方位センサー側', 'Compass')}：${f(abs)}`,
    `${T('北のずれ補正', 'North offset')}：${sens.yaw == null ? '—' : (sens.yaw * R2D).toFixed(1) + '°'}${sens.northLock ? T('（固定）', ' (locked)') : ''}${sens.resync ? T('（戻ったので合わせ直し中）', ' (re-aligning after resume)') : ''}${sens.northLock && sens.lockDelta != null ? T(`  コンパスとのずれ ${(sens.lockDelta * R2D).toFixed(1)}°`, `  vs compass ${(sens.lockDelta * R2D).toFixed(1)}°`) : ''}${(() => { const tr = compassTrouble(); return tr ? T('  磁気の乱れ', '  magnetic disturbance') + (tr.acc != null ? ` ±${tr.acc}°` : ` ${tr.spread}°`) : ''; })()}`,
    `${T('磁気の北のずれ（自動）', 'Declination (auto)')}：${st.decl.toFixed(1)}°${sens.ios ? T('（iPhone なので使わない）', ' (not used on iPhone)') : ''}  ${T('方角の補正（手で）', 'Manual heading correction')}：${fmtDeg(st.headingOffset)}`,
    walkDiag(),
    `${T('2秒間の左右の動き：画面', 'Sway in 2 s: view')} ${spread(diagHist.map(h => h.view)).toFixed(1)}° / ${T('方位センサー', 'compass')} ${spread(diagHist.map(h => h.abs)).toFixed(1)}°`,
  ].join('\n');
}
$('setDiag').addEventListener('change', e => {
  $('diag').classList.toggle('hide', !e.target.checked);
  clearInterval(diagTimer); diagHist.length = 0;
  if (e.target.checked) { updateDiag(); diagTimer = setInterval(updateDiag, 250); }
});
