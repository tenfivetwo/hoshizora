// 拡大すると形が見える天体（メシエ天体・南天の有名な天体・大小マゼラン雲）のデータを作る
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
// 大小マゼラン雲（OpenNGC にないので、一般に使われる値）
out.push({ id: 'LMC', cat: 'LMC', type: 'G', ra: 5.3917, dec: -69.756, con: 'Dor', maj: 645, min: 550, pa: 170, mag: 0.9, en: 'Large Magellanic Cloud' });
out.push({ id: 'SMC', cat: 'SMC', type: 'G', ra: 0.8783, dec: -72.83, con: 'Tuc', maj: 320, min: 185, pa: 45, mag: 2.7, en: 'Small Magellanic Cloud' });

// 大きさが入っていない天体（二重星など）は小さめの値にする
for (const o of out) { if (!o.maj) o.maj = 5; if (!o.min) o.min = o.maj; }
await writeFile(join(here, '../app/deep.js'),
  '// 拡大すると形が見える天体の位置と大きさ（tools/build-deep.mjs が作る。手で直さない）\n' +
  '// 出典: OpenNGC（Mattia Verga, https://github.com/mattiaverga/OpenNGC）CC BY-SA 4.0。大小マゼラン雲は一般に使われる値\n' +
  '// ra 時 / dec 度 / maj・min 長径・短径（分角）/ pa 長径の向き（度、北から東回り）/ mag 明るさ（等）\n' +
  'const DEEP = ' + JSON.stringify(out) + ';\n');
const missing = out.filter(o => !o.ra && o.ra !== 0);
console.log('天体', out.length, '個', missing.length ? '位置なし: ' + missing.map(o => o.id) : '');
console.log(out.filter(o => o.dec < -29.5).map(o => o.id).join(' '), '← 南の空（DSS2 で切り出す）');
