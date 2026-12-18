// 星座絵（ステラリウムの modern の絵）を、アプリで使う形にする
// 使い方: node tools/build-cons-art.mjs <ステラリウムの skycultures/modern を写したフォルダ>
//   フォルダには index.json と illustrations/*.png が入っていること（取ってきたら、ハッシュと Defender で確かめてから使う）
// することは2つ:
//   1. 絵（illustrations/*.png）を app/img/cons/ に写す（中身は変えない。色づけ・回転・拡大はアプリが描くときに行う）
//   2. 絵の中の目印3つ（画素の位置と、そこに来る星の HIP 番号）を、星空ビューの星のデータ（stars-core.js）の
//      赤経・赤緯に置きかえて app/cons-art.js に書く
// 絵: Stellarium's team、Free Art License 1.3 ／ 目印のデータ（index.json）: Stellarium's team、CC BY-SA 4.0
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('使い方: node tools/build-cons-art.mjs <skycultures/modern のフォルダ>'); process.exit(1); }
const root = fileURLToPath(new URL('../', import.meta.url));
const index = JSON.parse(fs.readFileSync(path.join(src, 'index.json'), 'utf8'));

// 星のデータから HIP 番号 → 赤経（時）・赤緯（度）。6.5等までの stars-core.js と、9等までの stars-deep.json の両方から
//（おうし座・ぼうえんきょう座は、目印に6.5等より暗い星が使われている）
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'app/stars-core.js'), 'utf8') + '\n;this.CORE = CORE;', ctx);
const DEEP = JSON.parse(fs.readFileSync(path.join(root, 'app/stars-deep.json'), 'utf8'));
const hip = new Map();
for (const S of [ctx.CORE, DEEP]) for (let i = 0; i < S.n; i++) if (S.cat[i] > 0 && !hip.has(S.cat[i])) hip.set(S.cat[i], [S.ra[i] / 1e4, S.dec[i] / 1e3]);

const outDir = path.join(root, 'app/img/cons');
fs.mkdirSync(outDir, { recursive: true });
const list = [], missing = [];
let bytes = 0;
for (const c of index.constellations) {
  if (!c.image) continue;
  const abbr = c.id.replace(/^CON modern /, '');
  const file = path.basename(c.image.file);
  if (!/^[a-z0-9_-]+\.png$/.test(file)) throw new Error('思っていない名前の絵: ' + c.image.file);
  const anchors = c.image.anchors.map(a => {
    const p = hip.get(a.hip);
    if (!p) { missing.push(`${abbr} HIP ${a.hip}`); return null; }
    return [a.pos[0], a.pos[1], +p[0].toFixed(4), +p[1].toFixed(3)];
  });
  if (anchors.some(a => !a) || anchors.length < 3) continue;
  const buf = fs.readFileSync(path.join(src, c.image.file));
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('PNG ではない: ' + file);
  fs.writeFileSync(path.join(outDir, file), buf);
  bytes += buf.length;
  list.push([abbr, file, c.image.size[0], c.image.size[1], anchors]);
}
list.sort((a, b) => a[0].localeCompare(b[0]));

const js = `// 星座絵の目印。tools/build-cons-art.mjs が作る。手で直さない
// 絵（img/cons/*.png）: Stellarium's team（ステラリウムの modern の星座絵）、Free Art License 1.3（https://artlibre.org/licence/lal/en/）
// 目印のデータ: Stellarium's team（skycultures/modern/index.json）、CC BY-SA 4.0。星の位置は HYG Database（CC BY-SA 4.0）の HIP 番号の星に置きかえた
// 形: [星座の略号, 絵のファイル, 幅, 高さ, [[絵の x, 絵の y, 赤経(時, J2000), 赤緯(度)] × 3]]
const CONS_ART = ${JSON.stringify(list).replace(/\],\["/g, '],\n["')};
`;
fs.writeFileSync(path.join(root, 'app/cons-art.js'), js);
console.log(`絵 ${list.length} 枚（${(bytes / 1024 / 1024).toFixed(2)} MB）を app/img/cons に写し、app/cons-art.js を書きました`);
if (missing.length) console.log('星のデータに無い目印（その星座は入れていない）:', missing.join(', '));
