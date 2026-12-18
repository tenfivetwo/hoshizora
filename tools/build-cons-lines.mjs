// 88星座のうち、stars.js に入っていない星座の線と名前を、ステラリウムのデータから作る
// 使い方: node tools/build-cons-lines.mjs <ステラリウムの skycultures/modern を写したフォルダ>
//   フォルダには index.json が入っていること（取ってきたら、ハッシュと Defender で確かめてから使う）
// 線（どの星とどの星を結ぶか）: Stellarium's team（skycultures/modern/index.json）、CC BY-SA 4.0
// 星の位置・明るさ・色: HYG Database（stars-core.js・stars-deep.json、CC BY-SA 4.0）の HIP 番号の星
// 星座の和名: stars-core.js の CON_JA。学名: index.json の common_name.native、意味: common_name.english
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('使い方: node tools/build-cons-lines.mjs <skycultures/modern のフォルダ>'); process.exit(1); }
const root = fileURLToPath(new URL('../', import.meta.url));
const index = JSON.parse(fs.readFileSync(path.join(src, 'index.json'), 'utf8'));

const ctx = {}; vm.createContext(ctx);
for (const f of ['stars.js', 'stars-core.js']) vm.runInContext(fs.readFileSync(path.join(root, 'app', f), 'utf8'), ctx);
vm.runInContext('this.CONSTELLATIONS = CONSTELLATIONS; this.CORE = CORE; this.CON_JA = CON_JA;', ctx);
const DEEP = JSON.parse(fs.readFileSync(path.join(root, 'app/stars-deep.json'), 'utf8'));
const hip = new Map();   // HIP → [赤経(時), 赤緯(度), 等級, 色指数]
for (const S of [ctx.CORE, DEEP]) for (let i = 0; i < S.n; i++) {
  if (S.cat[i] > 0 && !hip.has(S.cat[i])) hip.set(S.cat[i], [+(S.ra[i] / 1e4).toFixed(4), +(S.dec[i] / 1e3).toFixed(3), S.mag[i] / 100, S.ci[i] === 999 ? 0.6 : S.ci[i] / 100]);
}
const have = new Set(ctx.CONSTELLATIONS.map(c => c.id));

const R = Math.PI / 180;
// 見ごろの季節：星座のまん中の赤経で決める（夜8時ごろ南の空に来る季節）。赤緯 −45° より南は「南の空」
function season(stars) {
  let x = 0, y = 0, z = 0;
  for (const [ra, de] of stars) { x += Math.cos(de * R) * Math.cos(ra * 15 * R); y += Math.cos(de * R) * Math.sin(ra * 15 * R); z += Math.sin(de * R); }
  const ra = ((Math.atan2(y, x) / R / 15) + 24) % 24, de = Math.atan2(z, Math.hypot(x, y)) / R;
  if (de < -45) return '南の空';
  // 境目は、かに座（8.6時）が春、りゅう座・いるか座が夏、こうま座・くじら座が秋になるように（日本でふつう言われる季節に合わせた）
  return ra >= 2.5 && ra < 8.3 ? '冬' : ra >= 8.3 && ra < 14.5 ? '春' : ra >= 14.5 && ra < 21 ? '夏' : '秋';
}

const out = [], used = new Map(), missing = [];
for (const c of index.constellations) {
  const ab = c.id.replace(/^CON modern /, ''), id = ab.toLowerCase();
  if (have.has(id)) continue;   // stars.js にある30星座は、いままでの線のまま
  const pairs = [];
  for (const poly of c.lines) for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i], b = poly[i + 1];
    if (!hip.has(a) || !hip.has(b)) { missing.push(`${ab} HIP ${hip.has(a) ? b : a}`); continue; }
    if (!pairs.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) pairs.push([a, b]);
  }
  if (!pairs.length) { missing.push(`${ab}（線が1本も作れない）`); continue; }
  const ids = [...new Set(pairs.flat())];
  ids.forEach(h => used.set(h, hip.get(h)));
  const ja = ctx.CON_JA[ab];
  if (!ja) throw new Error('和名が無い: ' + ab);
  out.push([id, ab, ja, c.common_name?.native || ab, c.common_name?.english || '', season(ids.map(h => hip.get(h))), pairs]);
}
out.sort((a, b) => a[0].localeCompare(b[0]));
const stars = Object.fromEntries([...used].sort((a, b) => a[0] - b[0]));

const js = `// 88星座のうち stars.js に入っていない${out.length}星座の線と名前。tools/build-cons-lines.mjs が作る。手で直さない
// 線（どの星とどの星を結ぶか）: Stellarium's team（ステラリウムの skycultures/modern/index.json）、CC BY-SA 4.0
// 星の位置・明るさ・色: HYG Database（CC BY-SA 4.0）。和名は stars-core.js の CON_JA
// 読み込むと、星を STARS に 'hip番号' の id で、星座を CONSTELLATIONS に足す（stars.js・stars-core.js・cons-desc.js のあと、i18n.js・app.js の前に読む）。説明は cons-desc.js
const CONS_EXTRA_STARS = ${JSON.stringify(stars)};   // HIP: [赤経(時), 赤緯(度), 等級, 色指数]
const CONS_EXTRA = [   // [id, 略号, 和名, 学名, 意味（英語）, 見ごろ, [[HIP, HIP], …]]
${out.map(o => JSON.stringify(o)).join(',\n')}
];
(() => {
  const have = new Set(STARS.map(s => s[0]));
  for (const [h, s] of Object.entries(CONS_EXTRA_STARS)) if (!have.has('hip' + h)) STARS.push(['hip' + h, s[0], s[1], s[2], s[3], null]);
  for (const [id, ab, ja, la, mean, season, pairs] of CONS_EXTRA) {
    const d = typeof CONS_DESC === 'undefined' ? null : CONS_DESC[id];   // 説明（cons-desc.js、このアプリ独自の文）
    CONSTELLATIONS.push({
      id, name: ja, season, en: la, words: \`\${la} \${mean} \${ab}\`, extra: true, lines: pairs.map(([a, b]) => ['hip' + a, 'hip' + b]),
      desc: d ? \`\${d[0]}（学名 \${la}）\` : \`\${ja}（学名 \${la}、略号 \${ab}\${mean && mean !== la ? \`、英語で「\${mean}」\` : ''}）。星座の線と絵は、ステラリウム（Stellarium）のデータを使っています。\`,
      descEn: d ? d[1] : \`\${la} (\${ab})\${mean && mean !== la ? \`, “the \${mean}”\` : ''}. The lines and figure come from Stellarium's data.\`,
    });
  }
})();
`;
fs.writeFileSync(path.join(root, 'app/cons-lines.js'), js);
console.log(`${out.length} 星座・線 ${out.reduce((n, o) => n + o[6].length, 0)} 本・星 ${used.size} 個を app/cons-lines.js に書きました（${(js.length / 1024).toFixed(1)} KB）`);
console.log('星座:', out.map(o => o[2] + '(' + o[5] + ')').join(' '));
if (missing.length) console.log('星のデータに無いため省いた線:', missing.join(', '));
