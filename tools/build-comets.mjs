// 彗星の軌道要素をアプリに入れるためのデータ（app/comets-data.js）を作る
// 使い方: node tools/build-comets.mjs <CometEls.txt のパス> [データの日付 YYYY-MM-DD（省略するとファイルの更新日）]
//   CometEls.txt は IAU 小惑星センター（https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt）。
//   取ってくるのは公開の前に1回（取るときは許可を得て、ハッシュと Defender で確かめる）。
//   入れるのは、どんなに条件がよくても14等より明るくならない彗星を除いたもの（アプリが出すのは12等まで）
import { readFile, writeFile, stat } from 'node:fs/promises';
import vm from 'node:vm';
const [src, day] = process.argv.slice(2);
if (!src) { console.error('使い方: node tools/build-comets.mjs <CometEls.txt> [YYYY-MM-DD]'); process.exit(1); }
const app = new URL('../app/', import.meta.url);
const ctx = vm.createContext({ console, addEventListener() { }, Date, Math, localStorage: { getItem: () => null, setItem() { } }, T: j => j });
vm.runInContext((await readFile(new URL('sky.js', app), 'utf8')) + '\n' + (await readFile(new URL('comets.js', app), 'utf8')) + '\nObject.assign(globalThis, { parseCometEls, cometBest });', ctx);
const list = ctx.parseCometEls(await readFile(src, 'utf8'));
if (!list) { console.error('読み取れませんでした（彗星が100個未満か、形がちがいます）'); process.exit(1); }
const at = day ? Date.parse(day + 'T00:00:00Z') : (await stat(src)).mtimeMs;
if (!Number.isFinite(at)) { console.error('日付の形がちがいます（YYYY-MM-DD）'); process.exit(1); }
const keep = list.filter(c => ctx.cometBest(c) <= 14).map(({ id, name, tp, q, e, w, node, i, ep, H, G }) => ({ id, name, tp: +tp.toFixed(5), q, e, w, node, i, ep, H, G }));
const d = new Date(at), ymd = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const out = `// 彗星の軌道要素（アプリに入れて配るもの）。tools/build-comets.mjs で作った。手で直さない
// 出典：IAU 小惑星センター（Minor Planet Center）CometEls.txt（${ymd} のデータ）。全${list.length}個のうち、14等より明るくなりうる${keep.length}個
// This research has made use of data provided by the International Astronomical Union's Minor Planet Center.
const COMET_BUNDLE = { at: ${Math.round(at)}, list: [
${keep.map(c => JSON.stringify(c)).join(',\n')}
] };
`;
await writeFile(new URL('comets-data.js', app), out);
console.log(`app/comets-data.js を作りました（${ymd}・${keep.length}個／全${list.length}個・${Math.round(out.length / 1024)}KB）`);
