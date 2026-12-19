// 電波がなくても開けるようにする仕組み（Service Worker）
// ・アプリ本体と星のデータ：はじめて開いたときにまとめて取っておく。版が変わったら新しい版で取り直す
// ・写真（説明の写真・拡大したときの星雲・星座絵など）：一度見たものだけ取っておく（版が変わっても残す）
// ・ページ（index.html）：まずネットから取りに行き、3秒たっても返事がなければ取っておいたものを使う
// VERSION は tools/bump-version.mjs が app.js の版と同じに書き換える
const VERSION = '2026-12-19.2';
const CORE = `core-${VERSION}`, MEDIA = 'media-1';
const V = `?v=${VERSION}`;
const CORE_FILES = [
  './', 'index.html',
  `style.css${V}`, `sky.js${V}`, `wmm.js${V}`, `stars.js${V}`, `stars-core.js${V}`, `cons-desc.js${V}`, `cons-lines.js${V}`, `cons-myth.js${V}`, `probes.js${V}`, `deep.js${V}`, `deep-info.js${V}`,
  `deep-images.js${V}`, `img/credits.js${V}`, `wamei.js${V}`, `events.js${V}`, `i18n.js${V}`, `iss.js${V}`, `showers.js${V}`, `comets-data.js${V}`, `comets.js${V}`, `cons-art.js${V}`, `app.js${V}`, `stars-deep.json${V}`,
  'manifest.webmanifest?v=2026113001', 'icon.svg?v=2026113001', 'icons/favicon-32.png?v=2026113001', 'icons/apple-touch-icon.png?v=2026113001',
  'icons/icon-192.png?v=2026113001', 'icons/icon-512.png?v=2026113001',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CORE).then(c => c.addAll(CORE_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // 古い版のアプリ本体は消す（写真は残す）
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('core-') && k !== CORE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isMedia = url => /\/(deep|img)\/[^/]+\.(jpe?g|png)$/i.test(url.pathname);
function withTimeout(p, ms) { return new Promise((ok, ng) => { const t = setTimeout(() => ng(new Error('timeout')), ms); p.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); ng(e); }); }); }

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // ページ：ネット優先（新しい版に気づけるように）。だめなら取っておいたもの
    e.respondWith(withTimeout(fetch(req), 3000).then(res => { if (res.ok) caches.open(CORE).then(c => c.put('index.html', res.clone())); return res; })
      .catch(() => caches.match('index.html', { cacheName: CORE }).then(r => r || caches.match('index.html'))));
    return;
  }
  if (isMedia(url)) {
    // 写真：取っておいたものがあればすぐ使う。なければネットから取って取っておく（?v= は見ない）
    const key = url.origin + url.pathname;
    e.respondWith(caches.open(MEDIA).then(async c => {
      const hit = await c.match(key); if (hit) return hit;
      const res = await fetch(req); if (res.ok) c.put(key, res.clone()); return res;
    }));
    return;
  }
  // アプリ本体・データ：取っておいたものを優先（?v= つきなので、版が変われば別のものとして取りに行く）
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok && url.search.includes('v=')) caches.open(CORE).then(c => c.put(req, res.clone()));
    return res;
  })));
});
