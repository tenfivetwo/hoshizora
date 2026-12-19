// 彗星：小惑星センター（MPC）の軌道要素から、位置と明るさ（予想）をこのスマホの中で計算する
// データは https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt（約1,000個、毎日更新）。
// ふだんはアプリに入っているデータ（comets-data.js。公開の前に tools/build-comets.mjs で作る）を使う。
// 「更新する」を押したとき（または「電波のあるときに自動で更新する」をオンにしたとき）だけ、最新のものを取りに行く（アプリのデータより新しければそちらを使う）
// 明るさの予想は「全光度 = H + 5 log Δ + 2.5 G log r」。彗星は予想より数等明るくも暗くもなるので、あくまで目安

// ---- 軌道の計算（太陽のまわりの2体問題。楕円・放物線・双曲線をまとめて「普遍変数」で解く） ----
const COMET_K = 0.01720209895, COMET_MU = COMET_K * COMET_K, COMET_SQMU = COMET_K;   // ガウスの引力定数（au・日）
const COMET_EPS = 23.4392911 * D2R;   // J2000 の黄道傾斜角
// スタンプ関数 C(z)・S(z)
function stumpff(z) {
  if (Math.abs(z) < 0.1) return [1 / 2 - z / 24 + z * z / 720 - z * z * z / 40320 + z ** 4 / 3628800, 1 / 6 - z / 120 + z * z / 5040 - z * z * z / 362880 + z ** 4 / 39916800];
  if (z > 0) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (z * s)]; }
  const s = Math.sqrt(-z); return [(Math.cosh(s) - 1) / -z, (Math.sinh(s) - s) / (-z * s)];
}
// 近日点距離 q・離心率 e・近日点を通ってからの日数 dt → 軌道面の中の位置 [x（近日点の向き）, y]
function cometOrbitXY(q, e, dt) {
  const al = (1 - e) / q, v0 = Math.sqrt(COMET_MU * (1 + e) / q);
  if (al > 0) { const P = 2 * Math.PI / (COMET_SQMU * al ** 1.5); dt -= P * Math.round(dt / P); }   // 楕円は1周期以内に
  const tgt = COMET_SQMU * dt, k = 1 - al * q;
  // F(χ) = k χ³ S + q χ − √μ dt を、ラゲールの方法で解く（どこから始めてもまず収束する）
  let x = Math.sign(dt) * Math.min(Math.abs(tgt) / q, Math.cbrt(6 * Math.abs(tgt) / Math.max(k, 1e-9)));
  for (let i = 0; i < 60; i++) {
    const z = al * x * x, [C, S] = stumpff(z);
    const F = k * x * x * x * S + q * x - tgt, F1 = k * x * x * C + q, F2 = k * x * (1 - z * S);
    const n = 5, dd = Math.sqrt(Math.abs((n - 1) * (n - 1) * F1 * F1 - n * (n - 1) * F * F2));
    const dx = n * F / (F1 + Math.sign(F1) * dd);
    x -= dx; if (Math.abs(dx) <= 1e-12 * (1 + Math.abs(x))) break;
  }
  const [C, S] = stumpff(al * x * x);
  const f = 1 - x * x * C / q, g = dt - x * x * x * S / COMET_SQMU;
  return [f * q, g * v0];
}
// 太陽を中心にした位置（赤道座標 J2000、au）
function cometHelio(c, jd) {
  const [xp, yp] = cometOrbitXY(c.q, c.e, jd - c.tp);
  const w = c.w * D2R, O = c.node * D2R, I = c.i * D2R;
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const z = (sw * sI) * xp + (cw * sI) * yp;
  return [x, y * Math.cos(COMET_EPS) - z * Math.sin(COMET_EPS), y * Math.sin(COMET_EPS) + z * Math.cos(COMET_EPS)];
}
// 地球から見た向き・距離・太陽からの距離・明るさの予想（光が届くまでの時間の分だけ前の位置で）
function cometGeo(c, jd, earth) {
  earth = earth || helioPos('earth', jd);
  let h = cometHelio(c, jd), g = geoFromHelio(h, earth);
  h = cometHelio(c, jd - g.dist * 0.0057755); g = geoFromHelio(h, earth);
  const r = Math.hypot(h[0], h[1], h[2]);
  return { vec: g.vec, dist: g.dist, r, helio: h, mag: c.H + 5 * Math.log10(g.dist) + 2.5 * c.G * Math.log10(r) };
}

// ---- 名前 ----
// 「C/2025 A6 (Lemmon)」→ 符号「C/2025 A6」と発見者などの名前「Lemmon」
const COMET_KANA = { halley: 'ハレー', hale: 'ヘール', bopp: 'ボップ', lemmon: 'レモン', panstarrs: 'パンスターズ', atlas: 'アトラス', tsuchinshan: '紫金山', swan: 'スワン', borisov: 'ボリソフ', pons: 'ポン', brooks: 'ブルックス', encke: 'エンケ', tempel: 'テンペル', swift: 'スイフト', tuttle: 'タットル', giacobini: 'ジャコビニ', zinner: 'ツィナー', wirtanen: 'ウィルタネン', neowise: 'ネオワイズ', leonard: 'レオナード', ztf: 'ZTF', nishimura: '西村', machholz: 'マックホルツ', hyakutake: '百武', ikeya: '池谷', seki: '関', zhang: '張', churyumov: 'チュリュモフ', gerasimenko: 'ゲラシメンコ', wild: 'ヴィルト', hartley: 'ハートレー', holmes: 'ホームズ', schwassmann: 'シュワスマン', wachmann: 'ワハマン', biela: 'ビエラ', kohoutek: 'コホーテク', west: 'ウェスト', mcnaught: 'マックノート', lovejoy: 'ラブジョイ', catalina: 'カタリナ', linear: 'リニア', loneos: 'ロニオス', neat: 'ニート', spacewatch: 'スペースウォッチ', jacques: 'ジャック', johnson: 'ジョンソン', garradd: 'ギャラッド', ison: 'アイソン', siding: 'サイディング', spring: 'スプリング', kudo: '工藤', fujikawa: '藤川', honda: '本田', mrkos: 'ムルコス', pajdusakova: 'パイドゥシャコヴァ', tago: '多胡', sato: '佐藤', kobayashi: '小林', murakami: '村上', iwamoto: '岩本', yanaka: '谷中', okazaki: '岡崎', levy: 'レヴィ', shoemaker: 'シューメーカー', bradfield: 'ブラッドフィールド', gehrels: 'ゲーレルス', maps: 'マップス', wierzchos: 'ヴィエルホス', bernardinelli: 'ベルナルディネリ', bernstein: 'バーンスタイン', olbers: 'オルバース', crommelin: 'クロンメリン', finlay: 'フィンレー', faye: 'ファイ', brorsen: 'ブローセン', metcalf: 'メトカーフ', reinmuth: 'ラインムート', wolf: 'ヴォルフ', kopff: 'コップ', daniel: 'ダニエル', grigg: 'グリッグ', skjellerup: 'スキェレルップ', mellish: 'メリッシュ', arend: 'アーレンド', roland: 'ローラン', tabur: 'タバー', iras: 'アイラス' };
// 漢字の名前の読み（検索で「ほんだ」でも当たるように）
const COMET_YOMI = { 本田: 'ほんだ', 西村: 'にしむら', 百武: 'ひゃくたけ', 池谷: 'いけや', 関: 'せき', 工藤: 'くどう', 藤川: 'ふじかわ', 多胡: 'たご', 佐藤: 'さとう', 小林: 'こばやし', 村上: 'むらかみ', 岩本: 'いわもと', 谷中: 'やなか', 岡崎: 'おかざき', 紫金山: 'しきんざん', 張: 'ちょう' };
const cometYomi = kana => (kana || '').split('・').map(p => COMET_YOMI[p] || '').join(' ');
function cometNames(full) {
  const m = full.match(/^(.*?)\s*\((.+)\)\s*$/), des = (m ? m[1] : full).trim(), who = m ? m[2].trim() : '';
  // 番号つき周期彗星「12P/Pons-Brooks」は、名前が括弧でなく「/」のあとにある
  const pm = !m && des.match(/^(\d+[PDI](?:-[A-Z]+)?)\/(.+)$/);
  const d = pm ? pm[1] : des, w = pm ? pm[2] : who;
  const kana = w && w.split(/[-\s]/).every(p => COMET_KANA[p.toLowerCase()]) ? w.split(/[-\s]/).map(p => COMET_KANA[p.toLowerCase()]).join('・') : '';
  return { des: d, who: w, ja: w ? `${kana || w}彗星（${d}）` : `彗星 ${d}`, en: w ? `Comet ${w} (${d})` : `Comet ${d}`, kana };
}

// ---- データ（取ってきて、このスマホの中に残す） ----
const COMET_URL = 'https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt';
const COMET_KEY = 'hoshizora.comets', COMET_NEXT_KEY = 'hoshizora.cometnext', COMET_AUTO_KEY = 'hoshizora.cometauto';
const COMET_WAIT = 6 * 3600e3, COMET_WAIT_DOWN = 20 * 60e3, COMET_WAIT_NET = 60e3;   // 次に取りに行くまで空ける時間（MPC の更新は1日1回なので、6時間あける）
const COMET_WARN_DAYS = 30, COMET_MAX_DAYS = 400;   // 更新をすすめる・計算しない（軌道は惑星の引力で少しずつ変わる）
const COMET_DRAW_MAG = 11, COMET_LIST_MAG = 12;     // 星図に出す・一覧と検索に出す明るさ（予想）
const comets = { list: [], at: 0, src: '', busy: false, next: 0, vis: [], visJd: 0, visKey: '' };
let cometById = {}, cometAuto = false;
try { cometAuto = localStorage.getItem(COMET_AUTO_KEY) === 'on'; } catch (e) { }

// CometEls.txt（1行に1個、決まった桁に値が並ぶ）→ 軌道要素の配列。おかしなデータなら null
function parseCometEls(text) {
  if (typeof text !== 'string' || text.length > 3e6) return null;
  const out = [], seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (line.length < 103) continue;
    const id = line.slice(0, 12).replace(/\s+/g, ''), v = line.slice(14, 102).trim().split(/\s+/).map(Number), name = line.slice(102, 158).trim();
    if (!/^[0-9A-Z][0-9A-Za-z]{3,11}$/.test(id) || seen.has(id) || v.length !== 11 || !name || name.length > 60 || /[<>&"]/.test(name)) continue;
    const [y, mo, d, q, e, w, node, i, ep, H, G] = v;
    const c = { id, name, tp: Date.UTC(y, mo - 1, 1) / 86400000 + 2440587.5 + d - 1, q, e, w, node, i, ep, H, G };
    if (checkComet(c)) { seen.add(id); out.push(c); }
  }
  return out.length >= 100 ? out : null;
}
function checkComet(c) {
  const inR = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;
  return c && inR(c.tp, 2378497, 2524594) && inR(c.q, 0.001, 200) && inR(c.e, 0, 20) && inR(c.w, 0, 360) && inR(c.node, 0, 360) && inR(c.i, 0, 180) && inR(c.H, -5, 30) && inR(c.G, 0, 20);
}
function setComets(list, at, src) {
  comets.src = src;
  comets.list = list.map(c => ({ ...c, ...cometNames(c.name), p: null, enu: null }));
  cometById = Object.fromEntries(comets.list.map(c => [c.id, c]));
  comets.at = at; comets.visKey = '';
  if (typeof onCometsChanged === 'function') onCometsChanged();
}
// 取ってきたデータがアプリのデータより新しければそれを、なければアプリに入っているデータを使う
{
  let d = null; try { d = JSON.parse(localStorage.getItem(COMET_KEY) || 'null'); } catch (e) { }
  const B = typeof COMET_BUNDLE === 'object' && COMET_BUNDLE && Array.isArray(COMET_BUNDLE.list) ? COMET_BUNDLE : null;
  if (d && Array.isArray(d.list) && d.list.every(checkComet) && (!B || +d.at > B.at)) setComets(d.list, +d.at || 0, 'fetched');
  else if (B) setComets(B.list.filter(checkComet), B.at, 'bundle');
}

const cometAge = () => comets.at ? (Date.now() - comets.at) / 86400e3 : Infinity;   // データを作って（取ってきて）から何日たったか
function cometNext() { try { return +localStorage.getItem(COMET_NEXT_KEY) || comets.next; } catch (e) { return comets.next; } }
function setCometNext(ms) { comets.next = Date.now() + ms; try { localStorage.setItem(COMET_NEXT_KEY, String(comets.next)); } catch (e) { } }
const cometWaitLeft = () => { const t = cometNext() - Date.now(); return t > 0 && t <= COMET_WAIT ? t : 0; };
// 取りに行く。結果は ISS と同じ（'ok'・'wait'・'offline'・'down'・'bad'・'busy'）
async function fetchComets() {
  if (comets.busy) return 'busy';
  if (cometWaitLeft() > 0) return 'wait';
  if (navigator.onLine === false) return 'offline';
  comets.busy = true;
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 30000);
  try {
    const res = await fetch(COMET_URL, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac.signal });
    if (res.status >= 500) { setCometNext(COMET_WAIT_DOWN); return 'down'; }
    setCometNext(COMET_WAIT);
    const list = res.ok ? parseCometEls(await res.text()) : null;
    if (!list) return 'bad';
    const at = Date.now();
    setComets(list, at, 'fetched');
    try { localStorage.setItem(COMET_KEY, JSON.stringify({ at, list: list.map(({ id, name, tp, q, e, w, node, i, ep, H, G }) => ({ id, name, tp, q, e, w, node, i, ep, H, G })) })); } catch (e) { }
    return 'ok';
  } catch (e) { if (ac.signal.aborted) { setCometNext(COMET_WAIT_DOWN); return 'down'; } setCometNext(COMET_WAIT_NET); return 'offline'; } finally { clearTimeout(to); comets.busy = false; }
}
// 自動の更新（設定したときだけ。ISS と同じ）：アプリを開いたとき・電波が戻ったとき、データが1日より古ければ取りに行く
// （取りに行く間は fetchComets の決まりで6時間あける。取れたら setComets から画面を描き直す）
async function cometAutoUpdate() {
  if (!cometAuto || cometAge() < 1) return;
  await fetchComets();
}
addEventListener('online', () => setTimeout(cometAutoUpdate, 3000));

// ---- その日に見える（明るい）彗星 ----
// 取ってきた日から離れすぎていなければ、その日時の明るさの予想で選ぶ。重いので半日ごとに選び直す
const cometUsable = jd => comets.list.length && Math.abs(jd - (comets.at / 86400000 + 2440587.5)) <= COMET_MAX_DAYS;
function brightComets(jd, lim = COMET_LIST_MAG) {
  if (!cometUsable(jd)) return [];
  const key = String(comets.at);
  if (comets.visKey !== key || Math.abs(jd - comets.visJd) > 0.5) {
    const earth = helioPos('earth', jd);
    comets.vis = comets.list.filter(c => cometBest(c) <= COMET_LIST_MAG).map(c => ({ c, g: cometGeo(c, jd, earth) })).filter(x => x.g.mag <= COMET_LIST_MAG).sort((a, b) => a.g.mag - b.g.mag);
    comets.visJd = jd; comets.visKey = key;
  }
  return comets.vis.filter(x => x.g.mag <= lim).map(x => x.c);
}
// どんなに条件がよくても、これより明るくはならない明るさ（太陽からの距離は q 以上、地球からの距離は「太陽からの距離 − 1.017 au」以上）
const cometBest = c => c.H + 2.5 * c.G * Math.log10(c.q) + 5 * Math.log10(Math.max(c.q - 1.017, 0.02));
// これから1年で明るくなりそうな彗星（5日ごとに明るさを予想し、いちばん明るい日を出す）。重いので1日に1回だけ計算する
let COMET_SOON = null;
function upcomingComets(jd0, lim = 10) {
  if (!cometUsable(jd0)) return [];
  const key = comets.at + ':' + Math.floor(jd0);
  if (!COMET_SOON || COMET_SOON.key !== key) {
    const out = [];
    for (const c of comets.list) {
      if (cometBest(c) > lim) continue;
      let best = null;
      for (let k = 0; k <= 365; k += 5) { const g = cometGeo(c, jd0 + k); if (!best || g.mag < best.mag) best = { jd: jd0 + k, mag: g.mag, vec: g.vec }; }
      if (best.mag <= lim) out.push({ c, ...best, elong: Math.acos(clamp(dot(best.vec, sunPosition(best.jd).vec), -1, 1)) * R2D });
    }
    COMET_SOON = { key, list: out.sort((a, b) => a.jd - b.jd) };
  }
  return COMET_SOON.list;
}
// 見え方の言い方（明るさの予想から）
const cometSeeText = m => m <= 6 ? T('空の暗い所なら肉眼で見えるかも', 'may be visible to the naked eye under dark skies') : m <= 9 ? T('双眼鏡で見える明るさ', 'binocular brightness') : T('望遠鏡で見える明るさ', 'telescope brightness');
const cometRate = m => m <= 6 ? '◎' : m <= 9 ? '○' : '△';

// ---- 星図に描く ----
function drawComets(jd, M, earth) {
  for (const c of comets.list) { c.p = null; c.enu = null; }
  const list = brightComets(jd, COMET_DRAW_MAG), sel = st.selected && st.selected.kind === 'comet' ? cometById[st.selected.id] : null, tg = st.target && st.target.kind === 'comet' ? cometById[st.target.id] : null;
  for (const c of new Set([...list, sel, tg].filter(Boolean))) {
    if (!cometUsable(jd)) break;
    const g = cometGeo(c, jd, earth);
    c.enu = mulMV(M, g.vec); c.dist = g.dist; c.r = g.r; c.mag = g.mag; c.p = proj(c.enu);
    if (!onScreen(c.p, 40)) continue;
    const [x, y] = c.p;
    // 尾：太陽と反対の向き（太陽から少し遠い点を同じように画面に写して、向きを決める）
    const h2 = g.helio.map(v => v * 1.03), t = proj(mulMV(M, geoFromHelio(h2, earth).vec));
    const bright = c.mag <= 6, len = bright ? 26 : c.mag <= 9 ? 18 : 12;
    ctx.save();
    if (t) {
      let dx = t[0] - x, dy = t[1] - y; const l = Math.hypot(dx, dy);
      if (l > 0.01) {
        dx /= l; dy /= l;
        const gr = ctx.createLinearGradient(x, y, x + dx * len, y + dy * len);
        gr.addColorStop(0, 'rgba(170,240,215,.8)'); gr.addColorStop(1, 'rgba(170,240,215,0)');
        ctx.strokeStyle = gr; ctx.lineCap = 'round'; ctx.lineWidth = bright ? 4 : 3;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * len, y + dy * len); ctx.stroke();
      }
    }
    const gl = ctx.createRadialGradient(x, y, 0, x, y, 8); gl.addColorStop(0, 'rgba(200,255,235,.9)'); gl.addColorStop(1, 'rgba(200,255,235,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#e6fff5'; ctx.beginPath(); ctx.arc(x, y, bright ? 2.6 : 2, 0, 7); ctx.fill();
    ctx.font = `bold 11px ${FONT}`; ctx.fillStyle = '#aaf0d7';
    ctx.fillText(T(`${c.kana || c.who || c.des}彗星`, `${c.who || c.des}`) + T(`（約${Math.round(c.mag)}等）`, ` (~${Math.round(c.mag)} mag)`), x + 10, y - 8);
    ctx.restore();
    picks.push({ kind: 'comet', id: c.id, x, y, r: 14, pri: 2.35 });
  }
}
// いまの表示の日時の向き（地平の向き）。検索と案内で使う
function cometEnu(id, jd, M) {
  const c = cometById[id]; if (!c || !cometUsable(jd)) return null;
  return mulMV(M, cometGeo(c, jd).vec);
}

// ---- 説明の文 ----
const cometDay = jd => new Date((jd - 2440587.5) * 86400000);
function cometAgeText() {
  const d = cometAge(), t = new Date(comets.at);
  const n = d < 1 ? T('1日以内', 'less than a day old') : T(`約${Math.floor(d)}日前`, `about ${Math.floor(d)} day${d >= 2 ? 's' : ''} old`);
  return comets.src === 'bundle' ? T(`アプリに入っている ${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} のデータ（${n}）`, `built into the app, from ${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} (${n})`)
    : T(`${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} に取ってきたデータ（${n}）`, `fetched ${t.getFullYear()}/${t.getMonth() + 1}/${t.getDate()} (${n})`);
}
const cometNoData = () => comets.list.length ? T('データを取ってきた日から1年以上離れているため、この日時の位置は計算できません', 'This date is more than a year from when the data was fetched, so the position cannot be computed')
  : T('彗星のデータがまだありません。「見どころ」→「彗星」から取ってきてください', 'No comet data yet. Get it from Highlights → Comets');
function cometInfo(id, jd) {
  const c = cometById[id];
  const kind = T('彗星（ほうき星）', 'Comet');
  const text = T('氷とちりでできた小さな天体です。太陽に近づくと氷がとけてガスとちりを出し、太陽と反対の向きに尾がのびます。明るさの予想はよく外れ、急に明るくなったり、思ったより暗かったりします。予想が9等より暗いときは、双眼鏡でもぼんやりした光のしみのように見えます。（軌道データ：IAU 小惑星センター）',
    'A small body of ice and dust. Near the Sun its ice turns to gas and dust, forming a tail that points away from the Sun. Brightness predictions are often wrong: comets can brighten suddenly or stay fainter than expected. Fainter than about 9th magnitude, it looks like a faint fuzzy patch even in binoculars. (Orbit data: IAU Minor Planet Center)');
  if (!c) return { kind, title: T('彗星', 'Comet'), text, meta: cometNoData() };
  const title = T(c.ja, c.en);
  if (!cometUsable(jd)) return { kind, title, text, meta: cometNoData() };
  const g = cometGeo(c, jd), enu = mulMV(lastM, g.vec), tp = cometDay(c.tp), soon = c.tp - jd;
  const tpTxt = T(`${tp.getFullYear()}年${tp.getMonth() + 1}月${tp.getDate()}日`, `${tp.getFullYear()}-${tp.getMonth() + 1}-${tp.getDate()}`);
  const peri = Math.abs(soon) < 1 ? T(`いま太陽にいちばん近いところ（${c.q.toFixed(2)} au）を通っています`, `Passing closest to the Sun now (${c.q.toFixed(2)} au)`)
    : soon > 0 ? T(`太陽にいちばん近づくのは ${tpTxt}（あと${Math.round(soon)}日・${c.q.toFixed(2)} au）`, `Closest to the Sun on ${tpTxt} (in ${Math.round(soon)} days, ${c.q.toFixed(2)} au)`)
      : T(`太陽にいちばん近づいたのは ${tpTxt}（${Math.round(-soon)}日前・${c.q.toFixed(2)} au）`, `Closest to the Sun on ${tpTxt} (${Math.round(-soon)} days ago, ${c.q.toFixed(2)} au)`);
  const orbit = c.e < 1 ? T(`太陽のまわりを約${(2 * Math.PI / (COMET_K * ((1 - c.e) / c.q) ** 1.5) / 365.25).toFixed(c.e < 0.98 ? 1 : 0)}年で回ります`, `Orbits the Sun every ${(2 * Math.PI / (COMET_K * ((1 - c.e) / c.q) ** 1.5) / 365.25).toFixed(c.e < 0.98 ? 1 : 0)} years`)
    : T('太陽系の外から来て、二度と戻らない軌道です', 'On an open orbit — it will not return');
  const meta = `${T('明るさ（予想）', 'Magnitude (predicted)')} ${T('約', 'about ')}${g.mag.toFixed(1)}${T('等', '')}${T('・', ' · ')}${cometSeeText(g.mag)}<br>${distText(g.dist)}<br>${T('太陽から', 'From the Sun:')} ${g.r.toFixed(2)} au${T('・', ' · ')}${peri}<br>${orbit}<br>${where(enu)}<br>${T('軌道データ：', 'Orbit data: ')}${cometAgeText()}`;
  return { kind, title, text, meta };
}
// 記録にだけ残っている彗星（データがないとき）の呼び名：MPC の詰めた符号「CK25A060」→「C/2025 A6」、「0012P」→「12P」
function cometIdName(id) {
  let m = String(id).match(/^0*(\d+)([PDI])$/); if (m) return m[1] + m[2];
  m = String(id).match(/^([CPDXIA])([IJK])(\d\d)([A-Z])([0-9A-Za-z])(\d)([0a-z])$/);
  if (!m) return String(id);
  const n = (/\d/.test(m[5]) ? +m[5] : m[5].charCodeAt(0) - (m[5] >= 'a' ? 61 : 55)) * 10 + +m[6];
  return `${m[1]}/${{ I: 18, J: 19, K: 20 }[m[2]]}${m[3]} ${m[4]}${n || ''}${m[7] !== '0' ? '-' + m[7].toUpperCase() : ''}`;
}
