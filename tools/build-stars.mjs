// HYG データベース（_downloads/hyg/hygdata_v41.csv）から、アプリ用の星のデータを作る
// 使い方: node tools/build-stars.mjs
//   app/stars-core.js  … 6.5等まで（最初から読む）
//   app/stars-deep.json … 6.5〜9等（拡大したときだけ読む）
// 出典: HYG Database v4.1（https://github.com/astronexus/HYG-Database）CC BY-SA 4.0
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import vm from 'node:vm';

const here = fileURLToPath(new URL('./', import.meta.url));
const src = join(here, '../_downloads/hyg/hygdata_v41.csv');
const appDir = join(here, '../app');
const CORE_MAG = 6.5, DEEP_MAG = 9.0;

// 88星座（IAU の略号 → 日本語の名前）
const CON_JA = {
  And: 'アンドロメダ座', Ant: 'ポンプ座', Aps: 'ふうちょう座', Aqr: 'みずがめ座', Aql: 'わし座', Ara: 'さいだん座', Ari: 'おひつじ座', Aur: 'ぎょしゃ座',
  Boo: 'うしかい座', Cae: 'ちょうこくぐ座', Cam: 'きりん座', Cnc: 'かに座', CVn: 'りょうけん座', CMa: 'おおいぬ座', CMi: 'こいぬ座', Cap: 'やぎ座',
  Car: 'りゅうこつ座', Cas: 'カシオペヤ座', Cen: 'ケンタウルス座', Cep: 'ケフェウス座', Cet: 'くじら座', Cha: 'カメレオン座', Cir: 'コンパス座', Col: 'はと座',
  Com: 'かみのけ座', CrA: 'みなみのかんむり座', CrB: 'かんむり座', Crv: 'からす座', Crt: 'コップ座', Cru: 'みなみじゅうじ座', Cyg: 'はくちょう座', Del: 'いるか座',
  Dor: 'かじき座', Dra: 'りゅう座', Equ: 'こうま座', Eri: 'エリダヌス座', For: 'ろ座', Gem: 'ふたご座', Gru: 'つる座', Her: 'ヘルクレス座',
  Hor: 'とけい座', Hya: 'うみへび座', Hyi: 'みずへび座', Ind: 'インディアン座', Lac: 'とかげ座', Leo: 'しし座', LMi: 'こじし座', Lep: 'うさぎ座',
  Lib: 'てんびん座', Lup: 'おおかみ座', Lyn: 'やまねこ座', Lyr: 'こと座', Men: 'テーブルさん座', Mic: 'けんびきょう座', Mon: 'いっかくじゅう座', Mus: 'はえ座',
  Nor: 'じょうぎ座', Oct: 'はちぶんぎ座', Oph: 'へびつかい座', Ori: 'オリオン座', Pav: 'くじゃく座', Peg: 'ペガスス座', Per: 'ペルセウス座', Phe: 'ほうおう座',
  Pic: 'がか座', Psc: 'うお座', PsA: 'みなみのうお座', Pup: 'とも座', Pyx: 'らしんばん座', Ret: 'レチクル座', Sge: 'や座', Sgr: 'いて座',
  Sco: 'さそり座', Scl: 'ちょうこくしつ座', Sct: 'たて座', Ser: 'へび座', Sex: 'ろくぶんぎ座', Tau: 'おうし座', Tel: 'ぼうえんきょう座', Tri: 'さんかく座',
  TrA: 'みなみのさんかく座', Tuc: 'きょしちょう座', UMa: 'おおぐま座', UMi: 'こぐま座', Vel: 'ほ座', Vir: 'おとめ座', Vol: 'とびうお座', Vul: 'こぎつね座',
};
const CON_LIST = Object.keys(CON_JA);
if (CON_LIST.length !== 88) throw new Error('星座の数が88ではありません: ' + CON_LIST.length);

function parseCsvLine(line) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur); return out;
}

const lines = (await readFile(src, 'utf8')).split(/\r?\n/);
const head = parseCsvLine(lines[0]); const col = n => head.indexOf(n);
const I = { id: col('id'), ra: col('ra'), dec: col('dec'), mag: col('mag'), ci: col('ci'), dist: col('dist'), con: col('con'), proper: col('proper'), bayer: col('bayer'), flam: col('flam'), hip: col('hip'), hd: col('hd') };
// 星の呼び名：バイエル名（ギリシャ文字。「Alp-1」→「α¹」）、なければフラムスティード番号（「61」）
const GREEK = { Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω' };
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function desOf(bayer, flam) {
  if (bayer) { const [g, n] = bayer.split('-'); if (!GREEK[g]) throw new Error('知らないバイエル名: ' + bayer); return GREEK[g] + (n ? [...n].map(d => SUP[+d]).join('') : ''); }
  return flam ? String(+flam) : '';
}
const core = [], deep = [];
for (let i = 1; i < lines.length; i++) {
  if (!lines[i]) continue;
  const f = parseCsvLine(lines[i]);
  if (f[I.id] === '0') continue; // 太陽
  const mag = +f[I.mag]; if (!(mag <= DEEP_MAG)) continue;
  const ci = f[I.ci] === '' ? null : +f[I.ci];
  const distPc = +f[I.dist];
  const s = {
    ra: Math.round(+f[I.ra] * 1e4),            // 時 × 1万
    dec: Math.round(+f[I.dec] * 1e3),          // 度 × 千
    mag: Math.round(mag * 100),                // 等 × 100
    ci: ci == null || isNaN(ci) ? 999 : Math.round(ci * 100),
    dist: distPc > 0 && distPc < 100000 ? Math.round(distPc * 3.26156) : 0, // 光年（不明は 0）
    con: Math.max(0, CON_LIST.indexOf(f[I.con])),
    proper: f[I.proper],
    des: desOf(f[I.bayer], f[I.flam]),
    cat: f[I.hip] ? +f[I.hip] : f[I.hd] ? -f[I.hd] : 0,   // HIP 番号（なければ HD 番号を負の数で）
  };
  (mag <= CORE_MAG ? core : deep).push(s);
}
core.sort((a, b) => a.mag - b.mag);
deep.sort((a, b) => a.mag - b.mag);
// des 呼び名（バイエル名・フラムスティード番号）は、ある星だけを { 番号: 呼び名 } で持つ。cat は HIP（負なら HD）の番号
const desMap = arr => Object.fromEntries(arr.map((s, k) => [k, s.des]).filter(([, d]) => d));
const pack = arr => ({ n: arr.length, ra: arr.map(s => s.ra), dec: arr.map(s => s.dec), mag: arr.map(s => s.mag), ci: arr.map(s => s.ci), dist: arr.map(s => s.dist), con: arr.map(s => s.con), des: desMap(arr), cat: arr.map(s => s.cat) });

// 手で入れた明るい星（stars.js）と HYG を照らし合わせる
const ctx = {}; vm.createContext(ctx);
vm.runInContext((await readFile(join(appDir, 'stars.js'), 'utf8')) + '\n;globalThis.STARS_=STARS;', ctx);
const r = Math.PI / 180;
const sep = (ra1, de1, ra2, de2) => Math.acos(Math.min(1, Math.sin(de1 * r) * Math.sin(de2 * r) + Math.cos(de1 * r) * Math.cos(de2 * r) * Math.cos((ra1 - ra2) * 15 * r))) / r;
const link = {}; const report = [];
for (const [id, ra, dec, mag, , name] of ctx.STARS_) {
  let best = -1, bd = 9;
  core.forEach((s, k) => { if (Math.abs(s.dec / 1e3 - dec) > 1) return; const d = sep(ra, dec, s.ra / 1e4, s.dec / 1e3) + Math.abs(s.mag / 100 - mag) * 0.05; if (d < bd) { bd = d; best = k; } });
  const s = core[best];
  const d = sep(ra, dec, s.ra / 1e4, s.dec / 1e3);
  link[id] = best;
  if (d > 0.05 || Math.abs(s.mag / 100 - mag) > 0.4) report.push(`${id} ${name || ''} ずれ ${d.toFixed(3)}° 明るさ 手入力${mag} / HYG ${(s.mag / 100).toFixed(2)} ${s.proper}`);
}

await writeFile(join(appDir, 'stars-core.js'),
  `// 星のデータ（6.5等まで）。tools/build-stars.mjs が作る。手で直さない\n` +
  `// 出典: HYG Database v4.1（David Nash, https://github.com/astronexus/HYG-Database）CC BY-SA 4.0\n` +
  `// 単位: ra 時×1万 / dec 度×千 / mag 等×100 / ci 色指数×100（999 は不明）/ dist 光年（0 は不明）/ con 星座の番号 / des 呼び名（バイエル名・フラムスティード番号）/ cat HIP 番号（負は HD 番号）\n` +
  `const CON_LIST = ${JSON.stringify(CON_LIST)};\nconst CON_JA = ${JSON.stringify(CON_JA)};\n` +
  `const STAR_LINK = ${JSON.stringify(link)};\nconst CORE = ${JSON.stringify(pack(core))};\n`);
await writeFile(join(appDir, 'stars-deep.json'), JSON.stringify(pack(deep)));
console.log('6.5等まで', core.length, '個 / 6.5〜9等', deep.length, '個');
console.log('手入力の星との食い違い（0.05°以上・0.4等以上）:', report.length ? '\n' + report.join('\n') : 'なし');
