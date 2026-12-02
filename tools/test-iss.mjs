// app/iss.js の軌道計算（SGP4）を、公表されている基準値と照らし合わせる
// 使い方: node tools/test-iss.mjs
//   基準値：Spacetrack Report No.3 の例（衛星 88888）と、Vallado ほか 2006 の検証例（衛星 00005）。どちらも TEME・WGS-72
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
const app = new URL('../app/', import.meta.url);
const ctx = vm.createContext({ console, addEventListener() { }, Date, Math });
const src = (await readFile(new URL('sky.js', app), 'utf8')) + '\n' + (await readFile(new URL('iss.js', app), 'utf8')).replace(/^'use strict';/, '');
vm.runInContext(src + '\nglobalThis.sgp4Init = sgp4Init;', ctx);

const CASES = [
  { name: '88888', tol: 0.02, el: { n: 16.05824518, e: 0.0086731, i: 72.8435, raan: 115.9689, argp: 52.6988, ma: 110.5714, bstar: 0.66816e-4 },
    xyz: { 0: [2328.97048951, -5995.22076416, 1719.97067261], 360: [2456.10705566, -6071.93853760, 1222.89727783], 720: [2567.56195068, -6112.50384522, 713.96397400], 1080: [2663.09078980, -6115.48229980, 196.39640427], 1440: [2742.55133057, -6079.67144775, -326.38095856] } },
  { name: '00005', tol: 0.02, el: { n: 10.82419157, e: 0.1859667, i: 34.2682, raan: 348.7242, argp: 331.7664, ma: 19.3264, bstar: 0.28098e-4 },
    xyz: { 0: [7022.46529266, -1400.08296755, 0.03995155], 360: [-7154.03120202, -3783.17682504, -3536.19412294], 4320: [-9060.47373569, 4658.70952502, 813.68673153] } },
];
let bad = 0;
for (const c of CASES) {
  const f = ctx.sgp4Init(c.el);
  for (const [t, want] of Object.entries(c.xyz)) {
    const got = f(+t), d = Math.hypot(...got.map((v, i) => v - want[i])), ok = d <= c.tol; if (!ok) bad++;
    console.log(ok ? 'OK ' : 'NG ', c.name, `${t}分後`, `ずれ ${(d * 1000).toFixed(2)} m`);
  }
}
console.log(bad ? `合わないもの ${bad} 件` : 'すべて合いました');
process.exitCode = bad ? 1 : 0;
