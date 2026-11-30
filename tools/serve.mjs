// 確認用の小さなサーバー（app フォルダを配る）
// 使い方: node tools/serve.mjs [ポート]
//   http://localhost:8760/                 … アプリ
//   http://localhost:8760/tools/make-icons.html … アイコンの PNG を作り直す（app/icons に保存）
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../app/', import.meta.url));
const toolsDir = fileURLToPath(new URL('./', import.meta.url));
const iconsDir = join(root, 'icons');
const port = +(process.argv[2] || 8760);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let p = decodeURIComponent(url.pathname);

  // アイコンの保存（このパソコンの中だけ。名前は icon-数字.png / apple-touch-icon.png / favicon.png のみ）
  if (req.method === 'POST' && p === '/__save-icon') {
    const name = url.searchParams.get('name') || '';
    if (!/^(icon-\d+(-maskable)?|apple-touch-icon|favicon-\d+)\.png$/.test(name)) { res.writeHead(400); return res.end('bad name'); }
    const chunks = []; for await (const c of req) chunks.push(c);
    await mkdir(iconsDir, { recursive: true });
    await writeFile(join(iconsDir, name), Buffer.concat(chunks));
    res.writeHead(200); return res.end('saved ' + name);
  }

  let base = root;
  if (p.startsWith('/tools/')) { base = toolsDir; p = p.slice('/tools'.length); }
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(base, p));
  if (!file.startsWith(normalize(base))) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}/`));
