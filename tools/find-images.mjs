// 説明に使う写真の候補を Wikimedia Commons で探し、使用条件（ライセンス）を一覧にする（調べるだけ。保存はしない）
// 使い方: node tools/find-images.mjs "検索語" ["検索語" ...]
const UA = 'hoshizora-prototype/0.1 (personal non-commercial project)';
const strip = s => String(s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
for (const term of process.argv.slice(2)) {
  // "File:..." と書いたときは、そのファイルだけを調べる
  const q = term.startsWith('File:')
    ? new URLSearchParams({ action: 'query', format: 'json', titles: term, prop: 'imageinfo', iiprop: 'extmetadata|size|mime' })
    : new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '8', gsrsearch: term, prop: 'imageinfo', iiprop: 'extmetadata|size|mime' });
  // 相手のサーバーに負担をかけないよう、1件ごとに少し待つ（混んでいると言われたら長めに待って1回だけやり直す）
  await new Promise(r => setTimeout(r, 3000));
  let text = await (await fetch('https://commons.wikimedia.org/w/api.php?' + q, { headers: { 'User-Agent': UA } })).text();
  if (!text.startsWith('{')) { await new Promise(r => setTimeout(r, 30000)); text = await (await fetch('https://commons.wikimedia.org/w/api.php?' + q, { headers: { 'User-Agent': UA } })).text(); }
  if (!text.startsWith('{')) { console.log('### ' + term + '\n（混んでいて調べられませんでした）'); continue; }
  const j = JSON.parse(text);
  console.log('### ' + term);
  for (const p of Object.values(j.query?.pages || {})) {
    const ii = p.imageinfo?.[0]; if (!ii) continue;
    const m = ii.extmetadata || {};
    console.log(`- ${p.title} | ${ii.width}x${ii.height} ${ii.mime} | ${strip(m.LicenseShortName?.value)} | ${strip(m.Artist?.value).slice(0, 80)} | ${strip(m.Credit?.value).slice(0, 60)}`);
  }
}
