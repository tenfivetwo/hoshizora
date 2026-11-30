// 位置の計算が JPL Horizons と合っているか確かめる（地球から見た向きのずれを角度で出す）
// 使い方: node tools/check-probes.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';

const here = fileURLToPath(new URL('./', import.meta.url));
const rawDir = join(here, '../_downloads/horizons');
const ctx = {};
vm.createContext(ctx);
for (const f of ['sky.js', 'probes.js']) vm.runInContext(await readFile(join(here, '../app', f), 'utf8') + '\n;globalThis.__x=1', ctx);
const run = code => vm.runInContext(code, ctx);

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
async function observer(cmd, start, stop, step, name) {
  const q = new URLSearchParams({ format: 'text', COMMAND: `'${cmd}'`, OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'OBSERVER'", CENTER: "'500@399'", QUANTITIES: "'1,20'", ANG_FORMAT: "'DEG'", CSV_FORMAT: "'YES'", START_TIME: `'${start}'`, STOP_TIME: `'${stop}'`, STEP_SIZE: `'${step}'` });
  const text = await (await fetch(`${API}?${q}`)).text();
  await writeFile(join(rawDir, `check-${name}.txt`), text);
  const a = text.indexOf('$$SOE'), b = text.indexOf('$$EOE');
  if (a < 0) throw new Error(text.slice(0, 500));
  // 日付, , , RA(度), Dec(度), delta(au), deldot
  return text.slice(a + 5, b).trim().split('\n').map(l => l.split(',').map(s => s.trim()));
}
const months = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function toJd(s) { const m = s.match(/(\d+)-(\w+)-(\d+) (\d+):(\d+)/); return Date.UTC(+m[1], months[m[2]], +m[3], +m[4], +m[5]) / 86400000 + 2440587.5; }
function sep(ra1, de1, ra2, de2) {
  const r = Math.PI / 180;
  const c = Math.sin(de1 * r) * Math.sin(de2 * r) + Math.cos(de1 * r) * Math.cos(de2 * r) * Math.cos((ra1 - ra2) * r);
  return Math.acos(Math.min(1, c)) / r;
}
await mkdir(rawDir, { recursive: true });
const tests = [
  ['voyager1', '-31', '2026-11-30', '2027-11-30', '73 d', 'probe'],
  ['voyager2', '-32', '2026-11-30', '2027-11-30', '73 d', 'probe'],
  ['newhorizons', '-98', '2026-11-30', '2027-11-30', '73 d', 'probe'],
  ['pioneer10', '-23', '2026-11-30', '2027-11-30', '73 d', 'probe'],
  ['parker', '-96', '2026-11-25', '2027-01-05', '7 h', 'probe'],
  ['solarorbiter', '-144', '2026-11-01', '2027-03-01', '3 d', 'probe'],
  ['jupiter', '599', '2026-11-30', '2027-11-30', '61 d', 'planet'],
  ['venus', '299', '2026-11-30', '2027-11-30', '61 d', 'planet'],
  ['mars', '499', '2026-11-30', '2027-11-30', '61 d', 'planet'],
  ['saturn', '699', '2026-11-30', '2027-11-30', '61 d', 'planet'],
];
for (const [id, cmd, start, stop, step, kind] of tests) {
  const rows = await observer(cmd, start, stop, step, id);
  let worst = 0, worstDist = 0;
  for (const r of rows) {
    // Horizons の時刻は UT。計算側は TDB と UT の差（約69秒）を気にしない
    const jd = toJd(r[0]);
    const earth = run(`helioPos('earth', ${jd})`);
    const p = kind === 'probe' ? run(`probeHelio('${id}', ${jd})`) : run(`helioPos('${id}', ${jd})`);
    if (!p) { console.log(id, r[0], 'データ範囲外'); continue; }
    const g = run(`geoFromHelio(${JSON.stringify(p)}, ${JSON.stringify(earth)})`);
    let ra = Math.atan2(g.vec[1], g.vec[0]) * 180 / Math.PI; if (ra < 0) ra += 360;
    const de = Math.asin(g.vec[2]) * 180 / Math.PI;
    worst = Math.max(worst, sep(ra, de, +r[3], +r[4]));
    worstDist = Math.max(worstDist, Math.abs(g.dist - +r[5]) / +r[5]);
  }
  console.log(`${id.padEnd(13)} ${rows.length}点  向きのずれ 最大 ${worst.toFixed(3)}°  距離のずれ 最大 ${(worstDist * 100).toFixed(2)}%`);
}
