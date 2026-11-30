// 説明に使う写真を Wikimedia Commons から小さくして取得し、app/img/ と出典の一覧（app/img/credits.js）を作る
// 使い方: node tools/fetch-images.mjs
// 写真は、使用条件を確かめたもの（パブリックドメイン、または出典を書けば使えるもの）だけ
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const UA = 'hoshizora-prototype/0.1 (personal non-commercial project)';
const imgDir = join(fileURLToPath(new URL('./', import.meta.url)), '../app/img');
const FILES = {
  sun: 'File:Full disk view of the sun June 21, 2010 (4721839258).jpg',
  mercury: 'File:Mercury in color - Prockter07 centered.jpg',
  venus: 'File:Venus Mariner 10 true color.png',
  mars: 'File:Mars globe.jpg',
  jupiter: 'File:Jupiter by Cassini-Huygens.jpg',
  saturn: 'File:Saturn during Equinox.jpg',
  uranus: 'File:Uranus2.jpg',
  neptune: 'File:Neptune Full.jpg',
  m45: 'File:Pleiades large.jpg',
  m42: 'File:Orion Nebula - Hubble 2006 mosaic.jpg',
  m31: 'File:Andromeda galaxy.jpg',
  magellan: 'File:The Large Magellanic Cloud and the Small Magellanic Cloud (iss071e418742).jpg',
  voyager: 'File:Voyager spacecraft model.png',
  pioneer: "File:An artist's impression of a Pioneer spacecraft on its way to interstellar space.jpg",
  newhorizons: 'File:New Horizons spacecraft model 2.png',
  parker: 'File:Solar Probe Plus spacecraft on approach to the sun.jpg',
  solarorbiter: 'File:Solar Orbiter- journey around the Sun ESA21809047.jpg',
  moon: 'File:Moon nearside LRO.jpg',   // 拡大したときの月の表面（北が上・正面から見た月）
};
const all = process.argv.includes('--all');   // すでにある写真も取り直すとき
const OK = /^(Public domain|CC0|No restrictions|CC BY(-SA)? \d\.\d( igo)?)$/i;
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));

await mkdir(imgDir, { recursive: true });
const credits = {};
for (const [id, title] of Object.entries(FILES)) {
  await sleep(3000);
  const q = new URLSearchParams({ action: 'query', format: 'json', titles: title, prop: 'imageinfo', iiprop: 'url|extmetadata|mime', iiurlwidth: id === 'moon' ? '512' : '480' });
  const j = await (await fetch('https://commons.wikimedia.org/w/api.php?' + q, { headers: { 'User-Agent': UA } })).json();
  const ii = Object.values(j.query.pages)[0].imageinfo[0], m = ii.extmetadata;
  const license = strip(m.LicenseShortName?.value);
  if (!OK.test(license)) { console.log('使わない（使用条件）:', id, license); continue; }
  // すでにある写真は取り直さず、出典だけ書き直す
  const have = ['jpg', 'png'].find(e => existsSync(join(imgDir, `${id}.${e}`)));
  if (have && !all) { credits[id] = { src: `img/${id}.${have}`, title: title.replace(/^File:/, ''), author: strip(m.Artist?.value).slice(0, 160), license, page: ii.descriptionurl }; continue; }
  await sleep(3000);
  const res = await fetch(ii.thumburl, { headers: { 'User-Agent': UA } });
  if (!res.ok) { console.log('取得できず:', id, res.status); continue; }
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = buf[0] === 0x89 && buf[1] === 0x50 ? 'png' : 'jpg';   // 拡張子は中身で決める
  await writeFile(join(imgDir, `${id}.${ext}`), buf);
  credits[id] = { src: `img/${id}.${ext}`, title: title.replace(/^File:/, ''), author: strip(m.Artist?.value).slice(0, 160), license, page: ii.descriptionurl };
  console.log(id, ext, Math.round(buf.length / 1024) + 'KB', license);
}
await writeFile(join(imgDir, 'credits.js'),
  '// 説明の写真の出典（tools/fetch-images.mjs が作る。手で直さない）\n' +
  '// 写真は Wikimedia Commons から縮小して使用。CC BY / CC BY-SA のものは出典を表示し、同じ条件で公開する\n' +
  'const IMG_CREDITS = ' + JSON.stringify(credits, null, 1) + ';\n');
console.log('おわり', Object.keys(credits).length, '枚');
