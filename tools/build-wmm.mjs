// 磁気の北と真北のずれ（偏角）を出すための係数を、世界磁気モデル WMM2025 から app/wmm.js に書き出す
// 使い方: node tools/build-wmm.mjs
// 出典: World Magnetic Model 2025（NOAA NCEI / British Geological Survey、アメリカ政府の公開データ）
//   元データ _downloads/wmm/WMM2025COF/WMM.COF（git には入れない）
//   書き出したあと、同じフォルダの WMM2025_TestValues.txt（公式の答え）と全件見比べ、合わなければ止める
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';

const here = fileURLToPath(new URL('./', import.meta.url));
const src = join(here, '../_downloads/wmm/WMM2025COF');
const lines = (await readFile(join(src, 'WMM.COF'), 'utf8')).split(/\r?\n/);
const [epoch, model] = lines[0].trim().split(/\s+/);
if (model !== 'WMM-2025' || +epoch !== 2025) throw new Error('思っていた係数ファイルではありません: ' + lines[0]);
const N = 12, C = [];
for (const l of lines.slice(1)) {
  if (/^9{10}/.test(l.trim()) || !l.trim()) break;
  const f = l.trim().split(/\s+/);
  if (f.length !== 6 || !f.every(x => /^-?\d+(\.\d+)?$/.test(x))) throw new Error('数字でない行があります: ' + l);
  const [n, m, g, h, gd, hd] = f.map(Number);
  if (n < 1 || n > N || m < 0 || m > n) throw new Error('番号がおかしい行: ' + l);
  C.push([n, m, g, h, gd, hd]);
}
if (C.length !== N * (N + 3) / 2) throw new Error('係数の数が合いません: ' + C.length);

const code = `// 磁気の北と真北のずれ（偏角）。tools/build-wmm.mjs が作る。手で直さない
// 出典: World Magnetic Model 2025（NOAA NCEI / British Geological Survey、アメリカ政府の公開データ）。有効期間 2025.0〜2030.0
// [n, m, g, h, g の年変化, h の年変化]（nT、nT/年）
const WMM_EPOCH = ${+epoch};
const WMM_COEF = ${JSON.stringify(C)};
// 偏角（度、東が＋）と磁場の成分を返す。lat・lon は度、altKm は海抜（km）、year は 2026.5 のような年
function wmmField(lat, lon, altKm, year) {
  const D = Math.PI / 180, N = ${N};
  const A = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f), re = 6371.2;
  const sl = Math.sin(lat * D), cl = Math.cos(lat * D);
  const Rc = A / Math.sqrt(1 - e2 * sl * sl);
  const p = (Rc + altKm) * cl, z = (Rc * (1 - e2) + altKm) * sl;
  const r = Math.hypot(p, z), latc = Math.asin(z / r);          // 地心緯度
  const ct = Math.sin(latc), st = Math.cos(latc);                // θ は余緯度
  const t = year - WMM_EPOCH;
  const g = [], h = [];
  for (let n = 0; n <= N; n++) { g.push(new Array(N + 1).fill(0)); h.push(new Array(N + 1).fill(0)); }
  for (const [n, m, gg, hh, gd, hd] of WMM_COEF) { g[n][m] = gg + gd * t; h[n][m] = hh + hd * t; }
  // シュミットの準正規化ルジャンドル関数 P(n,m) と dP/dθ
  const P = [], dP = [];
  for (let n = 0; n <= N; n++) { P.push(new Array(N + 1).fill(0)); dP.push(new Array(N + 1).fill(0)); }
  P[0][0] = 1;
  for (let n = 1; n <= N; n++) {
    for (let m = 0; m <= n; m++) {
      if (n === m) {
        const k = n === 1 ? 1 : Math.sqrt((2 * n - 1) / (2 * n));
        P[n][n] = k * st * P[n - 1][n - 1]; dP[n][n] = k * (st * dP[n - 1][n - 1] + ct * P[n - 1][n - 1]);
      } else {
        const a = (2 * n - 1) / Math.sqrt(n * n - m * m), b = Math.sqrt(((n - 1) * (n - 1) - m * m) / (n * n - m * m));
        P[n][m] = a * ct * P[n - 1][m] - (n >= 2 ? b * P[n - 2][m] : 0);
        dP[n][m] = a * (ct * dP[n - 1][m] - st * P[n - 1][m]) - (n >= 2 ? b * dP[n - 2][m] : 0);
      }
    }
  }
  const lo = lon * D;
  let Bt = 0, Bp = 0, Br = 0;
  for (let n = 1; n <= N; n++) {
    const ar = Math.pow(re / r, n + 2);
    for (let m = 0; m <= n; m++) {
      const cm = Math.cos(m * lo), sm = Math.sin(m * lo);
      const gc = g[n][m] * cm + h[n][m] * sm;
      Br += ar * (n + 1) * gc * P[n][m];
      Bt -= ar * gc * dP[n][m];
      Bp += ar * m * (g[n][m] * sm - h[n][m] * cm) * P[n][m];
    }
  }
  Bp = st > 1e-10 ? Bp / st : 0;
  // 地心の向き（北・東・下）→ 測地の向き
  const Xc = -Bt, Yc = Bp, Zc = -Br, psi = latc - lat * D;
  const X = Xc * Math.cos(psi) - Zc * Math.sin(psi), Y = Yc, Zg = Xc * Math.sin(psi) + Zc * Math.cos(psi);
  return { decl: Math.atan2(Y, X) / D, X, Y, Z: Zg };
}
function magDeclination(lat, lon, date) {
  const y = date.getUTCFullYear() + (date - Date.UTC(date.getUTCFullYear(), 0, 1)) / 31557600000;
  return wmmField(lat, lon, 0, Math.min(Math.max(y, 2025), 2030)).decl;
}
`;

// 公式の答えと見比べる
const ctx = {}; vm.createContext(ctx);
vm.runInContext(code + ';globalThis.F=wmmField;', ctx);
const tests = (await readFile(join(src, 'WMM2025_TestValues.txt'), 'utf8')).split(/\r?\n/).filter(l => l.trim() && !l.startsWith('#'));
let worstD = 0, worstXYZ = 0;
for (const l of tests) {
  const v = l.trim().split(/\s+/).map(Number);
  const [yr, alt, la, lo, d, , , x, y, zz] = v;
  const r = ctx.F(la, lo, alt, yr);
  worstD = Math.max(worstD, Math.abs(r.decl - d));
  worstXYZ = Math.max(worstXYZ, Math.abs(r.X - x), Math.abs(r.Y - y), Math.abs(r.Z - zz));
}
console.log(`公式の答え ${tests.length} 件と比べて：偏角の差 最大 ${worstD.toFixed(3)}°、磁場の差 最大 ${worstXYZ.toFixed(2)} nT`);
if (worstD > 0.01 || worstXYZ > 1) throw new Error('公式の答えと合いません。書き出しを止めます');
await writeFile(join(here, '../app/wmm.js'), code);
console.log('app/wmm.js を書き出しました（係数', C.length, '組）');
