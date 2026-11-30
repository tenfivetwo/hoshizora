// 探査機の位置データを NASA/JPL Horizons から取得して app/probes.js を作る
// 使い方: node tools/fetch-probes.mjs
//   取得した元のデータは _downloads/horizons/ に保存する（git には入れない）
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const here = fileURLToPath(new URL('./', import.meta.url));
const rawDir = join(here, '../_downloads/horizons');
const outFile = join(here, '../app/probes.js');
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';

// 遠くの探査機：30日おきの位置と速度（太陽中心・ICRF 赤道座標・au と au/日）
const FAR = [
  { id: 'voyager1', cmd: '-31' }, { id: 'voyager2', cmd: '-32' },
  { id: 'pioneer10', cmd: '-23' }, { id: 'pioneer11', cmd: '-24' },
  { id: 'newhorizons', cmd: '-98' },
];
// 太陽の近くを回る探査機：軌道要素（太陽中心・ICRF 赤道面）
const NEAR = [
  { id: 'parker', cmd: '-96', start: '2025-01-01', stop: '2029-12-31', step: '5 d' },
  { id: 'solarorbiter', cmd: '-144', start: '2025-01-01', stop: '2030-11-19', step: '5 d' },
];

async function horizons(params, saveAs) {
  const q = new URLSearchParams({ format: 'text', OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", CENTER: "'500@10'", REF_PLANE: "'FRAME'", REF_SYSTEM: "'ICRF'", CSV_FORMAT: "'YES'", OUT_UNITS: "'AU-D'", ...params });
  const res = await fetch(`${API}?${q}`);
  if (!res.ok) throw new Error(`Horizons ${res.status}`);
  const text = await res.text();
  await writeFile(join(rawDir, saveAs), text);
  const a = text.indexOf('$$SOE'), b = text.indexOf('$$EOE');
  if (a < 0 || b < 0) throw new Error('データがありません: ' + saveAs + '\n' + text.slice(0, 600));
  return text.slice(a + 5, b).trim().split('\n').map(l => l.split(',').map(s => s.trim()));
}

await mkdir(rawDir, { recursive: true });
const out = { far: {}, near: {} };

for (const p of FAR) {
  const rows = await horizons({ COMMAND: `'${p.cmd}'`, EPHEM_TYPE: "'VECTORS'", VEC_TABLE: "'2'", VEC_LABELS: "'NO'", START_TIME: "'2020-01-01'", STOP_TIME: "'2040-01-01'", STEP_SIZE: "'30 d'" }, `${p.id}-vectors.txt`);
  // JD, 日付, X, Y, Z, VX, VY, VZ
  out.far[p.id] = { jd0: +rows[0][0], step: 30, v: rows.map(r => [2, 3, 4, 5, 6, 7].map(i => +(+r[i]).toPrecision(9))) };
  console.log(p.id, rows.length, '行');
}
for (const p of NEAR) {
  const rows = await horizons({ COMMAND: `'${p.cmd}'`, EPHEM_TYPE: "'ELEMENTS'", START_TIME: `'${p.start}'`, STOP_TIME: `'${p.stop}'`, STEP_SIZE: `'${p.step}'` }, `${p.id}-elements.txt`);
  // JD, 日付, EC, QR, IN, OM, W, Tp, N, MA, TA, A, AD, PR
  const step = +p.step.split(' ')[0];
  out.near[p.id] = {
    jd0: +rows[0][0], step,
    el: rows.map(r => [+(+r[2]).toPrecision(9), +(+r[3]).toPrecision(9), +(+r[4]).toFixed(5), +(+r[5]).toFixed(5), +(+r[6]).toFixed(5), +(+r[7]).toFixed(5)]),
  };
  console.log(p.id, rows.length, '行');
}

const header = `// 探査機の位置データ（tools/fetch-probes.mjs が作る。手で直さない）
// 出典: NASA/JPL Horizons System（https://ssd.jpl.nasa.gov/horizons/）、取得日 ${new Date().toISOString().slice(0, 10)}
// far: 30日おきの位置と速度 [x,y,z,vx,vy,vz]（太陽中心・ICRF 赤道座標・au, au/日）
// near: ${NEAR.map(n => n.step).join('/')}おきの軌道要素 [離心率, 近日点距離 au, 軌道傾斜角°, 昇交点経度°, 近日点引数°, 近日点通過 JD]（太陽中心・ICRF 赤道面）
`;
await writeFile(outFile, header + 'const PROBE_DATA = ' + JSON.stringify(out) + ';\n');
console.log('書き出し:', outFile);
