// 版の番号を1つ上げる（公開する前に実行する）
// 使い方: node tools/bump-version.mjs
//   app/app.js の APP_VERSION と、app/index.html のファイル読み込みの ?v= をそろえて書き換える
//   （スマホに古いファイルが残っていても、新しい版を必ず読み込ませるため）
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const app = join(fileURLToPath(new URL('../app/', import.meta.url)));
const appJs = join(app, 'app.js'), indexHtml = join(app, 'index.html');
let js = await readFile(appJs, 'utf8'), html = await readFile(indexHtml, 'utf8');

const m = js.match(/const APP_VERSION = '(\d{4}-\d{2}-\d{2})\.(\d+)';/);
const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const next = m && m[1] === today ? `${today}.${+m[2] + 1}` : `${today}.1`;

if (m) js = js.replace(m[0], `const APP_VERSION = '${next}';`);
else throw new Error('app.js に APP_VERSION が見つかりません');
js = js.replace(/fetch\('stars-deep\.json(\?v=[^']*)?'/g, `fetch('stars-deep.json?v=${next}'`);
// このアプリのファイル（css・js）だけに ?v= を付ける。アイコンと manifest は別の番号（?v=1）のまま
html = html.replace(/(href|src)="((?:img\/)?[\w.-]+\.(?:css|js))(\?v=[^"]*)?"/g, `$1="$2?v=${next}"`);
await writeFile(appJs, js); await writeFile(indexHtml, html);
// 電波がなくても開ける仕組み（sw.js）の版もそろえる（版が変わると、アプリ本体を取り直す）
const swJs = join(app, 'sw.js');
let sw = await readFile(swJs, 'utf8');
if (!/const VERSION = '[^']*';/.test(sw)) throw new Error('sw.js に VERSION が見つかりません');
await writeFile(swJs, sw.replace(/const VERSION = '[^']*';/, `const VERSION = '${next}';`));
console.log('版:', m ? `${m[1]}.${m[2]}` : '(なし)', '→', next);
