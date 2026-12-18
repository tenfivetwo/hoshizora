// app/comets.js の軌道計算（普遍変数）を、別の解き方と照らし合わせる
// 使い方: node tools/test-comets.mjs [CometEls.txt のパス（あれば読み取りも確かめる）]
//   楕円 → ケプラー方程式、双曲線 → 双曲線のケプラー方程式、放物線 → バーカーの方程式。どれも教科書どおりの式
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const app = new URL('../app/', import.meta.url);
const ctx = vm.createContext({ console, addEventListener() { }, Date, Math, localStorage: { getItem: () => null, setItem() { } }, T: (j) => j });
const src = (await readFile(new URL('sky.js', app), 'utf8')) + '\n' + (await readFile(new URL('comets.js', app), 'utf8'));
vm.runInContext(src + '\nObject.assign(globalThis, { cometOrbitXY, cometGeo, parseCometEls, cometNames, helioPos, COMET_MU });', ctx);
const mu = ctx.COMET_MU;
let bad = 0;
const check = (name, got, want, tol) => { const d = Math.hypot(got[0] - want[0], got[1] - want[1]); if (!(d <= tol)) { bad++; console.log('NG ', name, `ずれ ${d.toExponential(2)} au`); } return d; };

// 楕円
function kepEll(q, e, dt) {
  const a = q / (1 - e), n = Math.sqrt(mu / a ** 3), M = n * dt;
  let E = e > 0.8 ? Math.PI * Math.sign(M || 1) : M; for (let i = 0; i < 200; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)];
}
// 双曲線
function kepHyp(q, e, dt) {
  const a = q / (e - 1), n = Math.sqrt(mu / a ** 3), M = n * dt;
  let H = Math.asinh(M / e); for (let i = 0; i < 200; i++) H -= (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1);
  return [a * (e - Math.cosh(H)), a * Math.sqrt(e * e - 1) * Math.sinh(H)];
}
// 放物線（バーカー）
function barker(q, dt) {
  const W = 3 * Math.sqrt(mu / (2 * q ** 3)) * dt, Y = Math.cbrt(W / 2 + Math.sqrt(W * W / 4 + 1)), s = Y - 1 / Y;
  return [q * (1 - s * s), 2 * q * s];
}
let worst = 0, n = 0;
for (const q of [0.05, 0.3, 1, 2.5, 6]) for (const dt of [-3000, -400, -60, -5, 0, 0.3, 7, 90, 365, 2000, 20000]) {
  for (const e of [0, 0.2, 0.7, 0.97, 0.995]) { worst = Math.max(worst, check(`楕円 q=${q} e=${e} dt=${dt}`, ctx.cometOrbitXY(q, e, dt), kepEll(q, e, dt), 1e-7 * (1 + q / (1 - e)))); n++; }
  for (const e of [1.002, 1.05, 1.5, 4, 6.1]) { worst = Math.max(worst, check(`双曲線 q=${q} e=${e} dt=${dt}`, ctx.cometOrbitXY(q, e, dt), kepHyp(q, e, dt), 1e-7 * (1 + Math.hypot(...kepHyp(q, e, dt))))); n++; }
  worst = Math.max(worst, check(`放物線 q=${q} dt=${dt}`, ctx.cometOrbitXY(q, 1, dt), barker(q, dt), 1e-7 * (1 + Math.hypot(...barker(q, dt))))); n++;
}
console.log(`軌道面の中の位置 ${n} 件：いちばん大きいずれ ${worst.toExponential(2)} au`);

// 地球の軌道要素を彗星と同じ形にして、sky.js の地球の位置と比べる（2000年1月1日）
{
  const a = 1.00000261, e = 0.01671123, L = 100.46457166, wb = 102.93768193, M = (L - wb) * Math.PI / 180;
  const c = { q: a * (1 - e), e, w: wb, node: 0, i: 0, tp: 2451545 - M / Math.sqrt(mu / a ** 3), H: 0, G: 0 };
  vm.runInContext(`globalThis.__h = cometHelio(${JSON.stringify(c)}, 2451545)`, ctx);
  const h = ctx.__h, s = ctx.helioPos('earth', 2451545), d = Math.hypot(h[0] - s[0], h[1] - s[1], h[2] - s[2]);
  if (!(d < 1e-6)) bad++;
  console.log(d < 1e-6 ? 'OK ' : 'NG ', `地球の位置（sky.js と比べて）ずれ ${d.toExponential(2)} au`);
}

// 名前の作り方
for (const [full, want] of [['C/1995 O1 (Hale-Bopp)', 'ヘール・ボップ彗星（C/1995 O1）'], ['12P/Pons-Brooks', 'ポン・ブルックス彗星（12P）'], ['C/2025 A6 (Lemmon)', 'レモン彗星（C/2025 A6）'], ['C/2025 D1 (Groeller)', 'Groeller彗星（C/2025 D1）'], ['P/2019 LD2 (ATLAS)', 'アトラス彗星（P/2019 LD2）']]) {
  const got = ctx.cometNames(full).ja; if (got !== want) bad++;
  console.log(got === want ? 'OK ' : 'NG ', full, '→', got);
}

// 取ってきたファイルの読み取り（あれば）
if (process.argv[2]) {
  const list = ctx.parseCometEls(await readFile(process.argv[2], 'utf8'));
  console.log(`読み取れた彗星 ${list ? list.length : 0} 個`);
  if (!list) bad++;
  else {
    const show = (id, date) => {
      const c = list.find(x => x.id === id); if (!c) { console.log('見つからない', id); return; }
      const jd = Date.parse(date) / 86400000 + 2440587.5, g = ctx.cometGeo(c, jd);
      const [x, y, z] = g.vec, ra = ((Math.atan2(y, x) * 12 / Math.PI) + 24) % 24, dec = Math.asin(z) * 180 / Math.PI;
      console.log(`${c.name} ${date}: 赤経 ${Math.floor(ra)}h${String(Math.round(ra % 1 * 60)).padStart(2, '0')}m 赤緯 ${dec.toFixed(1)}° 地球から ${g.dist.toFixed(3)} au 太陽から ${g.r.toFixed(3)} au 予想 ${g.mag.toFixed(1)}等`);
    };
    show('CK25A060', '2025-10-21T12:00:00Z');   // レモン彗星：地球に最も近づいたころ
    show('CK25K030', '2026-12-18T12:00:00Z');
    const jd = Date.now() / 86400000 + 2440587.5, e = ctx.helioPos('earth', jd);
    const br = list.map(c => ({ c, g: ctx.cometGeo(c, jd, e) })).filter(x => x.g.mag <= 12).sort((a, b) => a.g.mag - b.g.mag);
    console.log(`いま予想12等より明るい彗星 ${br.length} 個：` + br.slice(0, 12).map(x => `${x.c.name} ${x.g.mag.toFixed(1)}等`).join(' / '));
  }
}
console.log(bad ? `合わないもの ${bad} 件` : 'すべて合いました');
process.exitCode = bad ? 1 : 0;
