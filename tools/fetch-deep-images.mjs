// 拡大したときに見せる天体の写真を、CDS の hips2fits で切り出して app/deep/ に保存する
// 使い方: node tools/fetch-deep-images.mjs [すでにある写真も取り直すなら --all]
//   北と真ん中の空は Pan-STARRS DR1（カラー）、それが届かない南の空（赤緯 −29.5°より南）は DSS2（カラー）
//   写真は北が上・東が左。切り出す範囲（fov）は app/deep-images.js に書き出し、アプリはそれで大きさと向きを合わせる
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';

const here = fileURLToPath(new URL('./', import.meta.url));
const app = join(here, '../app'), dir = join(app, 'deep');
const ctx = {}; vm.createContext(ctx);
vm.runInContext((await readFile(join(app, 'deep.js'), 'utf8')) + '\n;globalThis.D=DEEP;', ctx);
const all = process.argv.includes('--all');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'hoshizora-prototype/0.1 (personal non-commercial project)';
const SURVEY = {
  ps1: { hips: 'CDS/P/PanSTARRS/DR1/color-z-zg-g', credit: 'Pan-STARRS1（PS1 Science Consortium / MAST, STScI）, CDS hips2fits' },
  dss: { hips: 'CDS/P/DSS2/color', credit: 'Digitized Sky Survey（STScI/NASA, CC BY-NC-SA）, CDS hips2fits' },
};
await mkdir(dir, { recursive: true });
const list = [];
let n = 0;
for (const o of ctx.D) {
  const fovDeg = +(Math.max(o.maj * 1.5, 10) / 60).toFixed(4);   // 天体の長径の1.5倍（最小10分角）
  const size = fovDeg >= 2 ? 512 : fovDeg >= 1 ? 384 : 320;   // 2°をこえる大きな天体は写真も大きめに
  // Pan-STARRS は明るく広がった星雲を消してしまう（白飛びや背景の引き過ぎ）ので、星雲と大きな天体（25分角以上）は DSS2 にする
  const s = o.dec < -29.5 || o.maj >= 25 || ['HII', 'Neb', 'Cl+N', 'RfN'].includes(o.type) ? 'dss' : 'ps1';
  const file = `${o.id}.jpg`;
  list.push({ id: o.id, file: `deep/${file}`, fov: fovDeg, survey: s });
  if (!all) { try { await access(join(dir, file)); continue; } catch { } }
  const q = new URLSearchParams({ hips: SURVEY[s].hips, width: size, height: size, fov: fovDeg, projection: 'TAN', coordsys: 'icrs', ra: (o.ra * 15).toFixed(5), dec: o.dec.toFixed(5), format: 'jpg' });
  let res;
  for (let tries = 0; tries < 3; tries++) {
    await sleep(2000);
    res = await fetch('https://alasky.cds.unistra.fr/hips-image-services/hips2fits?' + q, { headers: { 'User-Agent': UA } });
    if (res.ok && (res.headers.get('content-type') || '').includes('jpeg')) break;
    await sleep(10000);
  }
  if (!res.ok) { console.log('取得できず:', o.id, res.status); list.pop(); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(join(dir, file), buf);
  n++; console.log(o.id, s, fovDeg + '°', Math.round(buf.length / 1024) + 'KB');
}
await writeFile(join(app, 'deep-images.js'),
  '// 拡大したときに見せる天体の写真（tools/fetch-deep-images.mjs が作る。手で直さない）\n' +
  '// 写真は北が上・東が左。fov は写真の1辺が空で何度にあたるか\n' +
  `const DEEP_IMG_CREDIT = ${JSON.stringify(Object.fromEntries(Object.entries(SURVEY).map(([k, v]) => [k, v.credit])))};\n` +
  'const DEEP_IMAGES = ' + JSON.stringify(Object.fromEntries(list.map(l => [l.id, { file: l.file, fov: l.fov, survey: l.survey }]))) + ';\n');
console.log('新しく取得', n, '枚 / 全部', list.length, '枚');
