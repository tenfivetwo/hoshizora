// 拡大すると形が見える天体（メシエ天体・南天の有名な天体・コールドウェル天体・よく知られた星雲など・大小マゼラン雲）のデータを作る
// 使い方: node tools/build-deep.mjs   → app/deep.js
// 出典: OpenNGC（Mattia Verga, https://github.com/mattiaverga/OpenNGC）CC BY-SA 4.0
//   元データ _downloads/openngc/NGC.csv・addendum.csv（git には入れない）
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const here = fileURLToPath(new URL('./', import.meta.url));
const rows = [
  ...(await readFile(join(here, '../_downloads/openngc/NGC.csv'), 'utf8')).split(/\r?\n/),
  ...(await readFile(join(here, '../_downloads/openngc/addendum.csv'), 'utf8')).split(/\r?\n/).slice(1),
].filter(Boolean);
const H = rows[0].split(';'), ix = n => H.indexOf(n);
const byName = new Map(), byM = new Map();
for (const r of rows.slice(1)) {
  const f = r.split(';'); byName.set(f[0], f);
  // 「重複（Dup）」の行では上書きしない（addendum に「M102 は M101 の重複」という行があるため）
  if (f[ix('M')] && !(f[ix('Type')] === 'Dup' && byM.has(+f[ix('M')]))) byM.set(+f[ix('M')], f);
}
// M102 は歴史的にどの天体か定まっていない。一般的な説の NGC 5866 を使う
if (!byM.has(102)) byM.set(102, byName.get('NGC5866'));

const hms = s => { const [h, m, x] = s.split(':').map(Number); return h + m / 60 + x / 3600; };
const dms = s => { const sg = s.startsWith('-') ? -1 : 1; const [d, m, x] = s.replace(/^[+-]/, '').split(':').map(Number); return sg * (d + m / 60 + x / 3600); };
const num = v => v === '' || v == null ? null : +v;
function pick(id, f) {
  return {
    id, cat: f[0], type: f[ix('Type')], ra: +hms(f[ix('RA')]).toFixed(5), dec: +dms(f[ix('Dec')]).toFixed(4), con: f[ix('Const')],
    maj: num(f[ix('MajAx')]), min: num(f[ix('MinAx')]), pa: num(f[ix('PosAng')]),
    mag: num(f[ix('V-Mag')]) ?? num(f[ix('B-Mag')]), en: (f[ix('Common names')] || '').split(',')[0] || null,
  };
}
const out = [];
for (let m = 1; m <= 110; m++) out.push(pick('M' + m, byM.get(m)));
// 南天の有名な天体
const SOUTH = { NGC5139: 'NGC5139', NGC0104: 'NGC104', NGC3372: 'NGC3372', NGC2070: 'NGC2070', NGC5128: 'NGC5128', NGC0253: 'NGC253', NGC4755: 'NGC4755', NGC3532: 'NGC3532', IC2602: 'IC2602', NGC6752: 'NGC6752' };
for (const [cat, id] of Object.entries(SOUTH)) {
  const f = byName.get(cat); if (!f) { console.log('見つからない:', cat); continue; }
  out.push(pick(id, f));
}
// コールドウェル天体（C1〜C109）。すでに上にあるもの（南天の10個）は番号だけ付ける
//   [番号, OpenNGC の名前 または 手で書いた天体, 上書きする値]
//   となり合って写真が重なるもの（二重星団・ばら星雲・網状星雲・アンテナ銀河）は1つにまとめる
const hm = (h, m, s = 0) => +(h + m / 60 + s / 3600).toFixed(5);
const CALDWELL = [
  [1, 'NGC0188'], [2, 'NGC0040'], [3, 'NGC4236'], [4, 'NGC7023'], [5, 'IC0342'], [6, 'NGC6543'], [7, 'NGC2403'], [8, 'NGC0559'],
  [9, { id: 'C9', cat: 'Sh2-155', type: 'HII', ra: hm(22, 56, 48), dec: 62.62, con: 'Cep', maj: 50, min: 30, pa: null, mag: 7.7, en: 'Cave Nebula' }],
  [10, 'NGC0663'], [11, 'NGC7635'], [12, 'NGC6946'], [13, 'NGC0457'],
  [14, { id: 'NGC869', cat: 'NGC869/884', type: 'OCl', ra: hm(2, 20, 45), dec: 57.13, con: 'Per', maj: 60, min: 30, pa: 90, mag: 3.7, en: 'Double Cluster' }],
  [15, 'NGC6826'], [16, 'NGC7243'], [17, 'NGC0147'], [18, 'NGC0185'], [19, 'IC5146'],
  [20, 'NGC7000', { ra: hm(20, 56), dec: 44.33, maj: 160, min: 120 }],   // ペリカン星雲（IC 5070）も入る範囲
  [21, 'NGC4449'], [22, 'NGC7662'], [23, 'NGC0891'], [24, 'NGC1275'], [25, 'NGC2419'], [26, 'NGC4244'], [27, 'NGC6888'], [28, 'NGC0752'],
  [29, 'NGC5005'], [30, 'NGC7331'], [31, 'IC0405'], [32, 'NGC4631'],
  [[33, 34], { id: 'NGC6960', cat: 'NGC6960/6992', type: 'SNR', ra: hm(20, 51), dec: 30.67, con: 'Cyg', maj: 180, min: 150, pa: null, mag: 7, en: 'Veil Nebula' }],
  [35, 'NGC4889'], [36, 'NGC4559'],
  [37, 'NGC6882', { id: 'NGC6885', cat: 'NGC6885', mag: 5.7 }],   // OpenNGC では NGC 6885 が NGC 6882 の重複になっている
  [38, 'NGC4565'], [39, 'NGC2392'], [40, 'NGC3626'],
  [41, { id: 'C41', cat: 'Mel 25', type: 'OCl', ra: hm(4, 26, 54), dec: 15.87, con: 'Tau', maj: 330, min: 330, pa: null, mag: 0.5, en: 'Hyades' }],
  [42, 'NGC7006'], [43, 'NGC7814'], [44, 'NGC7479'], [45, 'NGC5248'], [46, 'NGC2261'], [47, 'NGC6934'], [48, 'NGC2775'],
  [[49, 50], { id: 'NGC2237', cat: 'NGC2237/2244', type: 'Cl+N', ra: hm(6, 31, 56), dec: 4.94, con: 'Mon', maj: 80, min: 70, pa: null, mag: 4.8, en: 'Rosette Nebula' }],
  [51, 'IC1613'], [52, 'NGC4697'], [53, 'NGC3115'], [54, 'NGC2506'], [55, 'NGC7009'], [56, 'NGC0246'], [57, 'NGC6822'], [58, 'NGC2360'], [59, 'NGC3242'],
  [[60, 61], 'NGC4038', { cat: 'NGC4038/4039', maj: 6, min: 4 }],
  [62, 'NGC0247'], [63, 'NGC7293'], [64, 'NGC2362'], [65, 'NGC253'], [66, 'NGC5694'], [67, 'NGC1097'], [68, 'NGC6729'], [69, 'NGC6302'], [70, 'NGC0300'],
  [71, 'NGC2477'], [72, 'NGC0055'], [73, 'NGC1851'], [74, 'NGC3132'], [75, 'NGC6124'], [76, 'NGC6231'], [77, 'NGC5128'], [78, 'NGC6541'], [79, 'NGC3201'],
  [80, 'NGC5139'], [81, 'NGC6352'], [82, 'NGC6193', { maj: 40, min: 30 }], [83, 'NGC4945'], [84, 'NGC5286'], [85, 'IC2391'], [86, 'NGC6397'], [87, 'NGC1261'],
  [88, 'NGC5823'], [89, 'NGC6087'], [90, 'NGC2867'], [91, 'NGC3532'], [92, 'NGC3372'], [93, 'NGC6752'], [94, 'NGC4755'], [95, 'NGC6025'], [96, 'NGC2516'],
  [97, 'NGC3766'], [98, 'NGC4609'],
  [99, { id: 'C99', cat: null, type: 'DrkN', ra: hm(12, 50), dec: -62.5, con: 'Cru', maj: 420, min: 300, pa: null, mag: null, en: 'Coalsack' }],
  [100, 'IC2944', { maj: 60, min: 40 }], [101, 'NGC6744'], [102, 'IC2602'], [103, 'NGC2070'], [104, 'NGC0362'], [105, 'NGC4833'], [106, 'NGC104'],
  [107, 'NGC6101'], [108, 'NGC4372'], [109, 'NGC3195'],
];
// コールドウェル天体にない、よく知られた星雲・星団・銀河
const EXTRA = [
  ['NGC1499'], ['IC1805', { maj: 90, min: 80 }], ['IC1848', { maj: 90, min: 50 }],
  ['IC0434', { ra: hm(5, 41, 15), dec: -2.15, maj: 70, min: 50 }],   // 馬頭星雲と燃える木星雲（NGC 2024）が入る範囲
  ['NGC2264', { dec: 9.7, maj: 45, min: 30 }], ['NGC2359'], ['NGC0281'], ['NGC3628'], ['IC2177', { maj: 80, min: 40 }],
  ['IC1396', { maj: 170, min: 140 }], ['NGC2903'], ['NGC7789'],
];
const shortId = s => s.replace(/^(NGC|IC)0*/, '$1');
const have = new Map(out.map(o => [o.id, o]));
for (const [n, src, over] of CALDWELL) {
  const cw = [].concat(n);
  if (typeof src === 'string' && have.has(src)) { have.get(src).cw = cw; continue; }
  let o;
  if (typeof src === 'string') {
    const f = byName.get(src); if (!f) { console.log('見つからない:', src); continue; }
    o = pick(shortId(src), f);
  } else o = { ...src };
  Object.assign(o, over || {}, { cw });
  out.push(o);
}
for (const [src, over] of EXTRA) {
  const f = byName.get(src); if (!f) { console.log('見つからない:', src); continue; }
  out.push(Object.assign(pick(shortId(src), f), over || {}));
}

// 大小マゼラン雲（OpenNGC にないので、一般に使われる値）
out.push({ id: 'LMC', cat: 'LMC', type: 'G', ra: 5.3917, dec: -69.756, con: 'Dor', maj: 645, min: 550, pa: 170, mag: 0.9, en: 'Large Magellanic Cloud' });
out.push({ id: 'SMC', cat: 'SMC', type: 'G', ra: 0.8783, dec: -72.83, con: 'Tuc', maj: 320, min: 185, pa: 45, mag: 2.7, en: 'Small Magellanic Cloud' });

// 大きさが入っていない天体（二重星など）は小さめの値にする
for (const o of out) { if (!o.maj) o.maj = 5; if (!o.min) o.min = o.maj; }
await writeFile(join(here, '../app/deep.js'),
  '// 拡大すると形が見える天体の位置と大きさ（tools/build-deep.mjs が作る。手で直さない）\n' +
  '// 出典: OpenNGC（Mattia Verga, https://github.com/mattiaverga/OpenNGC）CC BY-SA 4.0。大小マゼラン雲・ヒアデス星団・コールサック・洞窟星雲と、2つをまとめた天体の中心と大きさは一般に使われる値\n' +
  '// cw コールドウェル天体の番号 / ra 時 / dec 度 / maj・min 長径・短径（分角）/ pa 長径の向き（度、北から東回り）/ mag 明るさ（等）\n' +
  'const DEEP = ' + JSON.stringify(out) + ';\n');
const missing = out.filter(o => !o.ra && o.ra !== 0);
console.log('天体', out.length, '個', missing.length ? '位置なし: ' + missing.map(o => o.id) : '');
console.log(out.filter(o => o.dec < -29.5).map(o => o.id).join(' '), '← 南の空（DSS2 で切り出す）');
