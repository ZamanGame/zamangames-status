// Builds index.html from our own D1: the latest self-check verdicts sent by the app itself.
// No personal data: version, verdict, the five item ids, the core's description, GPU and Windows build.
// Usage: CF_TOKEN=... node build.js
const fs = require('fs');
const A = '3caa4118d632383501eb86d536ce8d33';
const DB = '25b0b692-c8f3-476b-b077-8db2a4d07b58';
const TOKEN = process.env.CF_TOKEN || '';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const AR = { core: 'الكور', settings: 'الإعدادات', launch: 'آخر تشغيلة', owners: 'مالك الإعدادات' };

async function q(sql) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${A}/d1/database/${DB}/query`, {
    method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' }, body: JSON.stringify({ sql }),
  });
  const j = await r.json();
  if (!j.success) throw new Error(JSON.stringify(j.errors));
  return j.result[0].results;
}

(async () => {
  const rows = await q("SELECT ts, version, model, gpu, data FROM reports WHERE type='selfcheck' ORDER BY id DESC LIMIT 60");
  const recs = rows.map((r) => {
    let note = {};
    try { note = JSON.parse((JSON.parse(r.data || '{}').note) || '{}'); } catch { /* older row */ }
    let plat = '';
    try { plat = (JSON.parse(r.data || '{}').platform) || ''; } catch { /* older row */ }
    return { ts: note.ts || '', version: note.v || r.version || '', state: note.state || 'unknown', items: note.items || [], core: note.core || '', gpu: note.gpu || r.gpu || '', os: note.os || '', last: note.last || '', model: r.model || '', platform: plat };
  });
  const color = (s) => (s === 'green' ? '#1a7f37' : s === 'red' ? '#c62828' : '#9a6700');
  const word = (s) => (s === 'green' ? 'تمام' : s === 'red' ? 'محتاج تصليح' : 'مش عارف');
  // The row that matters is the newest one from a real Windows machine. Anything else here is our own
  // test run, and it says so instead of looking like his.
  const firstClient = recs.findIndex((r) => r.platform === 'windows');
  const body = recs.map((r, idx) => {
    const tag = r.platform === 'windows'
      ? (idx === firstClient ? '<span class="chip ok">آخر نتيجة من جهاز العميل</span>' : '')
      : '<span class="chip blind">اختبار داخلي</span>';
    const chips = r.items.map((i) => `<span class="chip ${i.ok === true ? 'ok' : i.ok === false ? 'bad' : 'blind'}">${esc(AR[i.id] || i.id)}</span>`).join('');
    const when = String(r.ts).replace('T', ' ').slice(0, 16);
    return `<tr><td class="nowrap">${esc(when)}</td><td class="nowrap">${tag}</td><td><b style="color:${color(r.state)}">${esc(word(r.state))}</b></td><td>${esc(r.version || "—")}</td><td>${chips}</td><td class="sm">${esc(r.core)}</td><td class="sm">${esc(r.gpu || r.model)}<br>${esc(r.os)}</td><td class="sm">${esc(r.last)}</td></tr>`;
  }).join('') || '<tr><td colspan="8">لسه مفيش نتائج.</td></tr>';
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>ZamanGames — نتائج الفحص الذاتي</title>
<style>
body{font:15px/1.6 system-ui,Tahoma,sans-serif;margin:18px;background:#f7f7f8;color:#111}
h1{font-size:19px;margin:0 0 6px}p.sub{color:#666;font-size:13px;margin:0 0 16px}
table{border-collapse:collapse;width:100%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.08)}
th,td{border-bottom:1px solid #eee;padding:8px;text-align:right;vertical-align:top}
th{background:#f0f0f1;font-size:13px;font-weight:600}
.sm{font-size:12px;color:#444}.nowrap{white-space:nowrap}
.chip{display:inline-block;margin:2px 0 2px 6px;padding:1px 8px;border-radius:10px;font-size:12px}
.chip.ok{background:#e6f4ea;color:#1a7f37}.chip.bad{background:#fdecea;color:#c62828}.chip.blind{background:#fff4e5;color:#9a6700}
</style></head><body>
<h1>آخر نتائج الفحص الذاتي — ZamanGames</h1>
<p class="sub">البرنامج بيبعت نتيجته لوحده بعد كل تشغيل. الصفحة دي بتتقرا من قاعدة بياناتنا، ومفيش فيها أي بيانات شخصية: النسخة وحالة الفحص وكرت الشاشة وإصدار ويندوز بس. الصفوف اللي تحت جاية من التشغيل الحقيقي للبرنامج؛ أي صف بيتسجل من عندنا وقت الاختبار بيتشال قبل ما تنشر الصفحة. آخر تحديث للصفحة: ${esc(new Date().toISOString().replace('T', ' ').slice(0, 16))} UTC.</p>
<table><tr><th>الوقت (UTC)</th><th>المصدر</th><th>النتيجة</th><th>النسخة</th><th>البنود</th><th>الكور</th><th>الجهاز</th><th>آخر تشغيل</th></tr>${body}</table>
</body></html>`;
  fs.writeFileSync('index.html', html);
  console.log('rows:', recs.length, 'bytes:', html.length);
})();
