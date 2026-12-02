'use strict';
// 国際宇宙ステーション（ISS）：軌道データの取得・位置の計算・見える通過・描画
// ・軌道データは、電波のあるときに CelesTrak から取ってきて、このスマホの中に残す（場所などは送らない）
// ・位置と通過は、残したデータからこのスマホの中で計算する（計算に電波はいらない）

// ---- 軌道の計算（SGP4・地球に近い衛星用） ----
// 公開されている式（Hoots & Roehrich『Spacetrack Report No.3』1980 と、Vallado ほか『Revisiting Spacetrack Report #3』2006）をもとに書いたもの
// 定数は WGS-72。1周が225分より長い衛星（深宇宙用の式）には使えない
const SGP4_RE = 6378.135, SGP4_KE = 60 / Math.sqrt(SGP4_RE ** 3 / 398600.8), SGP4_J2 = 0.001082616, SGP4_J3 = -0.00000253881, SGP4_J4 = -0.00000165597;

// el: { epochJd, n（周/日）, e, i, raan, argp, ma（度）, bstar } → t（分）を渡すと位置 [x, y, z]（km。TEME：その日の赤道座標）を返す関数。計算できなければ null
function sgp4Init(el) {
  const TWO = 2 * Math.PI, x23 = 2 / 3, e0 = el.e, i0 = el.i * D2R, raan0 = el.raan * D2R, w0 = el.argp * D2R, M0 = el.ma * D2R, bstar = el.bstar;
  const nK = el.n * TWO / 1440;                       // ラジアン/分
  const cosi = Math.cos(i0), sini = Math.sin(i0), cosi2 = cosi * cosi, e2 = e0 * e0, b2 = 1 - e2, b = Math.sqrt(b2);
  const con41a = 3 * cosi2 - 1;
  // 公表されている平均運動（Kozai）を、計算に使うもの（Brouwer）に直す
  const ak = (SGP4_KE / nK) ** x23, d1 = 0.75 * SGP4_J2 * con41a / (b * b2);
  let del = d1 / (ak * ak);
  const adel = ak * (1 - del * del - del * (1 / 3 + 134 * del * del / 81));
  del = d1 / (adel * adel);
  const n0 = nK / (1 + del), ao = (SGP4_KE / n0) ** x23;
  if (TWO / n0 >= 225) return null;
  const po = ao * b2, po2 = po * po, pinv2 = 1 / po2, con42 = 1 - 5 * cosi2, con41 = -con42 - cosi2 - cosi2;   // = 3cos²i − 1
  const rp = ao * (1 - e0), perige = (rp - 1) * SGP4_RE;
  const simple = rp < 220 / SGP4_RE + 1;
  let s4 = 78 / SGP4_RE + 1, qz = ((120 - 78) / SGP4_RE) ** 4;
  if (perige < 156) {
    const s = perige < 98 ? 20 : perige - 78;
    qz = ((120 - s) / SGP4_RE) ** 4; s4 = s / SGP4_RE + 1;
  }
  const tsi = 1 / (ao - s4), eta = ao * e0 * tsi, eta2 = eta * eta, eeta = e0 * eta, psi2 = Math.abs(1 - eta2);
  const coef = qz * tsi ** 4, coef1 = coef / psi2 ** 3.5;
  const cc2 = coef1 * n0 * (ao * (1 + 1.5 * eta2 + eeta * (4 + eta2)) + 0.375 * SGP4_J2 * tsi / psi2 * con41 * (8 + 3 * eta2 * (8 + eta2)));
  const cc1 = bstar * cc2, j3oj2 = SGP4_J3 / SGP4_J2;
  const cc3 = e0 > 1e-4 ? -2 * coef * tsi * j3oj2 * n0 * sini / e0 : 0;
  const x1mth2 = 1 - cosi2;
  const cc4 = 2 * n0 * coef1 * ao * b2 * (eta * (2 + 0.5 * eta2) + e0 * (0.5 + 2 * eta2) - SGP4_J2 * tsi / (ao * psi2) *
    (-3 * con41 * (1 - 2 * eeta + eta2 * (1.5 - 0.5 * eeta)) + 0.75 * x1mth2 * (2 * eta2 - eeta * (1 + eta2)) * Math.cos(2 * w0)));
  const cc5 = 2 * coef1 * ao * b2 * (1 + 2.75 * (eta2 + eeta) + eeta * eta2);
  const cosi4 = cosi2 * cosi2, t1 = 1.5 * SGP4_J2 * pinv2 * n0, t2 = 0.5 * t1 * SGP4_J2 * pinv2, t3 = -0.46875 * SGP4_J4 * pinv2 * pinv2 * n0;
  const mdot = n0 + 0.5 * t1 * b * con41 + 0.0625 * t2 * b * (13 - 78 * cosi2 + 137 * cosi4);
  const wdot = -0.5 * t1 * con42 + 0.0625 * t2 * (7 - 114 * cosi2 + 395 * cosi4) + t3 * (3 - 36 * cosi2 + 49 * cosi4);
  const xh = -t1 * cosi, odot = xh + (0.5 * t2 * (4 - 19 * cosi2) + 2 * t3 * (3 - 7 * cosi2)) * cosi;
  const omgcof = bstar * cc3 * Math.cos(w0), xmcof = e0 > 1e-4 ? -x23 * coef * bstar / eeta : 0;
  const nodecf = 3.5 * b2 * xh * cc1, t2cof = 1.5 * cc1;
  const xlcof = -0.25 * j3oj2 * sini * (3 + 5 * cosi) / (Math.abs(cosi + 1) > 1.5e-12 ? 1 + cosi : 1.5e-12), aycof = -0.5 * j3oj2 * sini;
  const delmo = (1 + eta * Math.cos(M0)) ** 3, sinM0 = Math.sin(M0), x7thm1 = 7 * cosi2 - 1;
  let d2 = 0, d3 = 0, d4 = 0, t3cof = 0, t4cof = 0, t5cof = 0;
  if (!simple) {
    const c2 = cc1 * cc1;
    d2 = 4 * ao * tsi * c2;
    const k = d2 * tsi * cc1 / 3;
    d3 = (17 * ao + s4) * k;
    d4 = 0.5 * k * ao * tsi * (221 * ao + 31 * s4) * cc1;
    t3cof = d2 + 2 * c2;
    t4cof = 0.25 * (3 * d3 + cc1 * (12 * d2 + 10 * c2));
    t5cof = 0.2 * (3 * d4 + 12 * cc1 * d3 + 6 * d2 * d2 + 15 * c2 * (2 * d2 + c2));
  }

  return t => {
    const tt = t * t, Mdf = M0 + mdot * t, wdf = w0 + wdot * t, node = raan0 + odot * t + nodecf * tt;
    let mm = Mdf, w = wdf, tempa = 1 - cc1 * t, tempe = bstar * cc4 * t, templ = t2cof * tt;
    if (!simple) {
      const delw = omgcof * t, delm = xmcof * ((1 + eta * Math.cos(Mdf)) ** 3 - delmo), tmp = delw + delm;
      mm = Mdf + tmp; w = wdf - tmp;
      const c3 = tt * t, c4 = c3 * t;
      tempa -= d2 * tt + d3 * c3 + d4 * c4;
      tempe += bstar * cc5 * (Math.sin(mm) - sinM0);
      templ += t3cof * c3 + c4 * (t4cof + t * t5cof);
    }
    const am = ao * tempa * tempa;
    let em = e0 - tempe; if (em >= 1 || em < -0.001 || am < 0.95) return null; if (em < 1e-6) em = 1e-6;
    mm += n0 * templ;
    // 長い周期のゆれ
    const axn = em * Math.cos(w), tmp = 1 / (am * (1 - em * em)), ayn = em * Math.sin(w) + tmp * aycof;
    const u = ((mm + w + tmp * xlcof * axn) % TWO + TWO) % TWO;
    // ケプラーの式
    let E = u, sE = 0, cE = 0;
    for (let k = 0; k < 10; k++) {
      sE = Math.sin(E); cE = Math.cos(E);
      let d = (u - ayn * cE + axn * sE - E) / (1 - cE * axn - sE * ayn);
      if (Math.abs(d) >= 0.95) d = d > 0 ? 0.95 : -0.95;
      E += d; if (Math.abs(d) < 1e-12) break;
    }
    sE = Math.sin(E); cE = Math.cos(E);
    const ecosE = axn * cE + ayn * sE, esinE = axn * sE - ayn * cE, el2 = axn * axn + ayn * ayn, pl = am * (1 - el2);
    if (pl < 0) return null;
    const rl = am * (1 - ecosE), betal = Math.sqrt(1 - el2), q = esinE / (1 + betal);
    const sinu = am / rl * (sE - ayn - axn * q), cosu = am / rl * (cE - axn + ayn * q), su0 = Math.atan2(sinu, cosu);
    const sin2u = 2 * cosu * sinu, cos2u = 1 - 2 * sinu * sinu, h1 = 0.5 * SGP4_J2 / pl, h2 = h1 / pl;
    // 短い周期のゆれ
    const r = rl * (1 - 1.5 * h2 * betal * con41) + 0.5 * h1 * x1mth2 * cos2u; if (r < 1) return null;   // 地面に落ちている
    const su = su0 - 0.25 * h2 * x7thm1 * sin2u, xn = node + 1.5 * h2 * cosi * sin2u, xi = i0 + 1.5 * h2 * cosi * sini * cos2u;
    const sS = Math.sin(su), cS = Math.cos(su), sN = Math.sin(xn), cN = Math.cos(xn), sI = Math.sin(xi), cI = Math.cos(xi), R = r * SGP4_RE;
    return [R * (-sN * cI * sS + cN * cS), R * (cN * cI * sS + sN * cS), R * sI * sS];
  };
}

// ---- 軌道データ（CelesTrak から取ってきて、このスマホの中に残す） ----
// CelesTrak の決まり：更新は2時間ごと・取るのは更新1回につき1回まで・失敗したらすぐに問い合わせをやめる（500・503 は15分以上あける）。形は CSV がすすめられている
const ISS_URL = 'https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=CSV';
const ISS_KEY = 'hoshizora.iss', ISS_AUTO_KEY = 'hoshizora.issauto', ISS_NEXT_KEY = 'hoshizora.issnext';
const ISS_WAIT = 2 * 3600e3, ISS_WAIT_DOWN = 20 * 60e3, ISS_WAIT_NET = 60e3;   // 次に取りに行くまで空ける時間：取れた・断られた／相手の不具合・時間切れ／つながらない
const ISS_WARN_DAYS = 3, ISS_OLD_DAYS = 7, ISS_MAX_DAYS = 14;   // 更新をすすめる・薄く出す・出さない
const iss = { el: null, prop: null, at: 0, busy: false, next: 0, enu: null, p: null, dist: 0, height: 0, lit: false, dark: false };
let ISS_PASS = null, issPath = null, issAuto = false;
try { issAuto = localStorage.getItem(ISS_AUTO_KEY) === 'on'; } catch (e) { }

// CSV（1行目が項目名、2行目が値）→ 軌道要素。おかしな値なら null
function parseIssCsv(text) {
  if (typeof text !== 'string' || text.length > 4000) return null;
  const [h, v] = text.trim().split(/\r?\n/).map(l => l.split(',').map(s => s.trim().replace(/^"|"$/g, '')));
  if (!h || !v || h.length !== v.length) return null;
  const o = Object.fromEntries(h.map((k, i) => [k, v[i]])), num = k => o[k] === undefined || o[k] === '' ? NaN : Number(o[k]);
  if (num('NORAD_CAT_ID') !== 25544 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(o.EPOCH || '')) return null;
  return checkIss({ epochJd: julianDay(new Date(o.EPOCH.replace(/(\.\d{3})\d*$/, '$1') + 'Z')), n: num('MEAN_MOTION'), e: num('ECCENTRICITY'), i: num('INCLINATION'), raan: num('RA_OF_ASC_NODE'), argp: num('ARG_OF_PERICENTER'), ma: num('MEAN_ANOMALY'), bstar: num('BSTAR') });
}
function checkIss(el) {
  const inR = (x, a, b) => Number.isFinite(x) && x >= a && x <= b;
  return el && inR(el.epochJd, 2458849, 2488070) && inR(el.n, 14, 17) && inR(el.e, 0, 0.1) && inR(el.i, 40, 60) && inR(el.raan, 0, 360) && inR(el.argp, 0, 360) && inR(el.ma, 0, 360) && inR(el.bstar, -1, 1) ? el : null;
}
function setIss(el, at) { const prop = sgp4Init(el); if (!prop || !prop(0)) return false; iss.el = el; iss.prop = prop; iss.at = at; ISS_PASS = null; issPath = null; return true; }
try { const d = JSON.parse(localStorage.getItem(ISS_KEY) || 'null'); if (d && checkIss(d.el)) setIss(d.el, +d.at || 0); } catch (e) { }

const issAge = jd => iss.el ? Math.abs(jd - iss.el.epochJd) : Infinity;   // データの時刻から何日はなれているか
const issNowJd = () => julianDay(new Date());
function issNext() { try { return +localStorage.getItem(ISS_NEXT_KEY) || iss.next; } catch (e) { return iss.next; } }
function setIssNext(ms) { iss.next = Date.now() + ms; try { localStorage.setItem(ISS_NEXT_KEY, String(iss.next)); } catch (e) { } }
const issWaitLeft = () => { const t = issNext() - Date.now(); return t > 0 && t <= ISS_WAIT ? t : 0; };   // 時計が直されたとき（長すぎる）は待たない
// 取りに行く。結果を返す（'ok'：取れた・'wait'：まだ空ける時間・'offline'：つながらない・'down'：相手の不具合・時間切れ・'bad'：断られた・使えないデータ・'busy'：取りに行っている途中）
async function fetchIss() {
  if (iss.busy) return 'busy';
  if (issWaitLeft() > 0) return 'wait';
  if (navigator.onLine === false) return 'offline';
  iss.busy = true;
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), 15000);
  try {
    const res = await fetch(ISS_URL, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: ac.signal });
    if (res.status >= 500) { setIssNext(ISS_WAIT_DOWN); return 'down'; }
    setIssNext(ISS_WAIT);
    const el = res.ok ? parseIssCsv(await res.text()) : null;
    if (!el || !setIss(el, Date.now())) return 'bad';
    try { localStorage.setItem(ISS_KEY, JSON.stringify({ el, at: iss.at })); } catch (e) { }
    return 'ok';
  } catch (e) { if (ac.signal.aborted) { setIssNext(ISS_WAIT_DOWN); return 'down'; } setIssNext(ISS_WAIT_NET); return 'offline'; } finally { clearTimeout(to); iss.busy = false; }
}
// 自動の更新（設定したときだけ）：アプリを開いたとき・電波が戻ったとき、データが1日より古ければ取りに行く
async function issAutoUpdate() {
  if (!issAuto || issAge(issNowJd()) < 1) return;
  if (await fetchIss() === 'ok' && typeof onIssUpdated === 'function') onIssUpdated();
}
addEventListener('online', () => setTimeout(issAutoUpdate, 3000));

// ---- 位置と見え方 ----
// その時刻の ISS：地平の向き（単位ベクトル）・距離・高さ・日が当たっているか。計算できなければ null
function issAt(jd) {
  if (!iss.prop || issAge(jd) > ISS_MAX_DAYS) return null;
  const r = iss.prop((jd - iss.el.epochJd) * 1440); if (!r) return null;
  const th = (gmstDeg(jd) + st.lon) * D2R, la = st.lat * D2R, f = 1 / 298.257223563, e2 = f * (2 - f), N = 6378.137 / Math.sqrt(1 - e2 * Math.sin(la) ** 2);
  const o = [N * Math.cos(la) * Math.cos(th), N * Math.cos(la) * Math.sin(th), N * (1 - e2) * Math.sin(la)];
  const d = [r[0] - o[0], r[1] - o[1], r[2] - o[2]], dist = Math.hypot(...d), R = Math.hypot(...r);
  // 日が当たっているか：ISS から見て、太陽の中心が地球のふちより外にあるか
  const s = sunPosition(jd).vec, c = -(r[0] * s[0] + r[1] * s[1] + r[2] * s[2]) / R;
  const lit = Math.acos(clamp(c, -1, 1)) > Math.asin(Math.min(1, 6371 / R));
  return { enu: mulMV(eqToEnuMatrix(gmstDeg(jd) + st.lon, st.lat), d.map(x => x / dist)), dist, height: R - 6371, lit };
}
const issAlt = jd => { const q = issAt(jd); return q ? Math.asin(q.enu[2]) * R2D : -90; };
// 太陽の高さ（度）
const issSunAlt = jd => Math.asin(mulMV(eqToEnuMatrix(gmstDeg(jd) + st.lon, st.lat), sunPosition(jd).vec)[2]) * R2D;
const ISS_MIN_ALT = 10, ISS_SUN_ALT = -6;

// これから7日の、肉眼で見える通過（高さ10°以上・空が暗い・日が当たっている）
function issPasses(days = 7) {
  if (!iss.prop) return [];
  const key = `${st.lat.toFixed(2)},${st.lon.toFixed(2)}`, now = Date.now();
  if (ISS_PASS && ISS_PASS.key === key && now - ISS_PASS.at < 600e3) return ISS_PASS.list.filter(p => p.t2 > issNowJd());
  const S = 1 / 86400, j0 = issNowJd() - 600 * S, j1 = Math.min(j0 + days, iss.el.epochJd + ISS_MAX_DAYS), out = [];
  let prev = issAlt(j0);
  for (let t = j0 + 30 * S; t < j1; t += 30 * S) {
    const a = issAlt(t);
    if (!(a >= ISS_MIN_ALT && prev < ISS_MIN_ALT)) { prev = a; continue; }
    // この通過を5秒ごとに見て、見えている間をさがす
    let v1 = null, v2 = null, top = null, topAlt = 0, shadow = false, u = t - 30 * S;
    for (; u < t + 900 * S; u += 5 * S) {
      const q = issAt(u); if (!q) break;
      const h = Math.asin(q.enu[2]) * R2D;
      if (h < ISS_MIN_ALT) { if (u > t) break; continue; }
      if (q.lit && issSunAlt(u) < ISS_SUN_ALT) { if (v1 == null) v1 = u; v2 = u; if (h > topAlt) { topAlt = h; top = u; } }
      else if (v2 != null) { shadow = !q.lit; break; }
    }
    if (v1 != null && (v2 - v1) / S >= 20) {
      const dir = x => dirName(azAlt(issAt(x).enu).az), before = issAt(v1 - 5 * S);
      out.push({ t1: v1, t2: v2, top, topAlt, d1: dir(v1), dTop: dir(top), d2: dir(v2), fromShadow: issAlt(v1) > ISS_MIN_ALT + 1 && !!before && !before.lit, intoShadow: shadow, age: issAge(top) });
    }
    t = Math.max(t, u); prev = issAlt(t);
  }
  ISS_PASS = { key, at: now, list: out };
  return out.filter(p => p.t2 > issNowJd());
}
const issRate = p => p.topAlt >= 45 ? '◎' : p.topAlt >= 20 ? '○' : '△';
const issDate = jd => new Date((jd - 2440587.5) * 86400000);
const issHM = jd => { const d = issDate(jd); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function issPassText(p) {
  const top = Math.round(p.topAlt);
  return T(`${issHM(p.t1)} ${p.d1}${p.fromShadow ? 'で現れる' : 'から'} → ${issHM(p.top)} いちばん高く${top}°（${p.dTop}） → ${issHM(p.t2)} ${p.d2}${p.intoShadow ? 'で地球の影に入って消える' : 'へ'}`,
    `${issHM(p.t1)} ${p.fromShadow ? 'appears in' : 'from'} ${p.d1} → ${issHM(p.top)} highest ${top}° (${p.dTop}) → ${issHM(p.t2)} ${p.intoShadow ? 'fades into Earth’s shadow in' : 'to'} ${p.d2}`);
}
function issAgeText() {
  const d = issAge(issNowJd()), t = issDate(iss.el.epochJd);
  const n = d < 1 ? T('1日以内', 'less than a day old') : T(`約${Math.floor(d)}日前`, `about ${Math.floor(d)} day${d >= 2 ? 's' : ''} old`);
  return T(`${t.getMonth() + 1}/${t.getDate()} ${issHM(iss.el.epochJd)} のデータ（${n}）`, `from ${t.getMonth() + 1}/${t.getDate()} ${issHM(iss.el.epochJd)} (${n})`);
}

// ---- 星図に描く ----
const issSky = v => { const p = proj(v); return p && p[0] > -W && p[0] < 2 * W && p[1] > -H && p[1] < 2 * H ? p : null; };
function drawISS(jd) {
  iss.p = null; iss.enu = null;
  const q = issAt(jd); if (!q) return;
  iss.enu = q.enu; iss.dist = q.dist; iss.height = q.height; iss.lit = q.lit; iss.dark = issSunAlt(jd) < ISS_SUN_ALT;
  iss.p = proj(q.enu);
  const old = issAge(jd) > ISS_OLD_DAYS ? 0.45 : 1, sel = (st.selected && st.selected.kind === 'iss') || (st.target && st.target.kind === 'iss');
  // 道筋：いまの8分前から12分後まで、地平線の上にある間（30秒ごとに計算し直す）
  if (!issPath || Math.abs(issPath.jd - jd) > 30 / 86400 || issPath.lat !== st.lat || issPath.lon !== st.lon) {
    const pts = [];
    for (let k = -32; k <= 48; k++) { const t = jd + k * 15 / 86400, a = issAt(t); pts.push(a && a.enu[2] > 0 ? { t, enu: a.enu, vis: a.lit && issSunAlt(t) < ISS_SUN_ALT } : null); }
    issPath = { jd, lat: st.lat, lon: st.lon, pts };
  }
  ctx.save(); ctx.globalAlpha = old * (sel ? 1 : 0.75); ctx.lineWidth = sel ? 2 : 1.4; ctx.font = `10px ${FONT}`;
  for (let k = 1; k < issPath.pts.length; k++) {
    const a = issPath.pts[k - 1], b = issPath.pts[k]; if (!a || !b) continue;
    const pa = issSky(a.enu), pb = issSky(b.enu);
    if (pa && pb) {
      ctx.strokeStyle = b.vis ? 'rgba(255,240,170,.85)' : 'rgba(170,185,220,.4)'; ctx.setLineDash(b.vis ? [] : [3, 5]);
      ctx.beginPath(); ctx.moveTo(pa[0], pa[1]); ctx.lineTo(pb[0], pb[1]); ctx.stroke(); ctx.setLineDash([]);
    }
    // 1分ごとの時刻の目印
    const m = Math.ceil(a.t * 1440) / 1440; if (m >= b.t) continue;
    const c = issAt(m), p = c && proj(c.enu); if (!onScreen(p, 10)) continue;
    ctx.fillStyle = b.vis ? 'rgba(255,240,170,.95)' : 'rgba(190,200,230,.6)';
    ctx.beginPath(); ctx.arc(p[0], p[1], 2, 0, 7); ctx.fill(); ctx.fillText(issHM(m + 1e-6), p[0] + 5, p[1] + 12);
  }
  ctx.restore();
  if (!onScreen(iss.p, 30)) return;
  const [x, y] = iss.p, bright = q.lit && iss.dark && q.enu[2] > 0;
  ctx.save(); ctx.globalAlpha = old;
  if (bright) { const g = ctx.createRadialGradient(x, y, 0, x, y, 16); g.addColorStop(0, 'rgba(255,250,220,.9)'); g.addColorStop(1, 'rgba(255,250,220,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill(); }
  // 太陽電池パネルを広げた形の印
  ctx.strokeStyle = ctx.fillStyle = bright ? '#fff6cf' : '#b9c6e8'; ctx.lineWidth = 1.5;
  ctx.fillRect(x - 2, y - 2, 4, 4); ctx.strokeRect(x - 9.5, y - 3.5, 5, 7); ctx.strokeRect(x + 4.5, y - 3.5, 5, 7);
  ctx.beginPath(); ctx.moveTo(x - 4.5, y); ctx.lineTo(x + 4.5, y); ctx.stroke();
  ctx.font = `bold 12px ${FONT}`; ctx.fillText('ISS', x + 13, y - 6);
  ctx.restore();
  picks.push({ kind: 'iss', id: 'iss', x, y, r: 14, pri: 3 });
}

// 位置が出せないときの言い方
const issNoData = () => iss.prop ? T('軌道データの日から14日より離れているため、この日時の ISS の位置は計算できません', 'The orbit data is more than 14 days away from this time, so the position of the ISS cannot be computed')
  : T('ISS の軌道データがまだありません。「見どころ」→「ISS」から取ってきてください', 'No ISS orbit data yet. Get it from Highlights → ISS');
// 説明の文
function issInfo() {
  const kind = T('人工衛星（人が暮らす宇宙の実験室）', 'Satellite (crewed space laboratory)'), title = T('国際宇宙ステーション（ISS）', 'International Space Station (ISS)');
  const text = T('地上から約400kmの高さを、約90分で地球を1周しています。大きさはサッカー場ほど。日の当たった機体が光って見え、点滅せずに数分で空を横切ります。日本の実験棟「きぼう」もつながっています。空が暗く、ISS に日が当たっている夕方と明け方に見えます。（軌道データ: CelesTrak）',
    'It circles Earth about every 90 minutes at an altitude of about 400 km and is about the size of a football field. Sunlight reflecting off it makes it shine as it crosses the sky in a few minutes without blinking. You can see it around dusk and dawn, when the sky is dark but the ISS is still in sunlight. (Orbit data: CelesTrak)');
  if (!iss.enu) return { kind, title, text, meta: issNoData() };
  const state = iss.enu[2] < 0 ? '' : !iss.lit ? T('地球の影の中（見えません）', 'in Earth’s shadow (not visible)') : !iss.dark ? T('空が明るいので見えません', 'sky too bright to see it') : T('肉眼で見えます', 'visible to the naked eye');
  const nx = issPasses()[0], d = nx && issDate(nx.t1), km = Math.round(iss.dist / 10) * 10;
  const meta = T(`ここから約${km.toLocaleString()}km・地上からの高さ約${Math.round(iss.height)}km`, `About ${km.toLocaleString('en')} km away · altitude about ${Math.round(iss.height)} km`) + `<br>${where(iss.enu)}` + (state ? `<br>${state}` : '')
    + (nx ? `<br>${T('次に見える通過：', 'Next visible pass: ')}${d.getMonth() + 1}/${d.getDate()} ${issPassText(nx)}` : '') + `<br>${T('軌道データ：', 'Orbit data: ')}${issAgeText()}`;
  return { kind, title, text, meta };
}
