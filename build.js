// Builds index.html from our own D1: the latest self-check verdicts sent by the app itself.
// No personal data: version, verdict, the five item ids, the core's description, GPU and Windows build.
// Usage: CF_TOKEN=... node build.js
const fs = require('fs');
const A = '3caa4118d632383501eb86d536ce8d33';
const DB = '25b0b692-c8f3-476b-b077-8db2a4d07b58';
const TOKEN = process.env.CF_TOKEN || '';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// A date nobody can read backwards (the owner read 2026-12-10 as 2026-10-12: in RTL the numeric form
// flips). Day, Arabic month name, year, then the time in UTC.
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const fmtUTC = (v) => {
  if (!v) return '—';
  const d = new Date(typeof v === 'number' ? v : String(v));
  if (isNaN(d.getTime())) return String(v).slice(0, 16);
  const p2 = (n) => String(n).padStart(2, '0');
  return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + '، ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ' UTC';
};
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
  // Performance measures the app sends by itself (type=perf): the system, the numbers and whether MTVU
  // was on. Client rows only, same rule as the self-check table.
  const perfRows = await q("SELECT ts, version, model, gpu, data FROM reports WHERE type='perf' ORDER BY id DESC LIMIT 40");
  // The one line the owner asked for (2026-12-10): when a report from HIS machine last arrived, whatever
  // its type. It answers "am I looking at fresh data or not" without opening anything.
  let lastMine = null;
  try {
    const mine = await q("SELECT ts, type, version FROM reports WHERE model LIKE '%14400%' ORDER BY id DESC LIMIT 1");
    lastMine = mine[0] || null;
  } catch { lastMine = null; }
  const perfs = perfRows.map((r) => {
    let d = {}, note = {};
    try { d = JSON.parse(r.data || '{}'); } catch { /* older row */ }
    try { note = JSON.parse(d.note || '{}'); } catch { /* older row */ }
    return { ts: d.ts || '', version: r.version || d.version || '', platform: d.platform || '', system: note.system || '', mtvu: note.mtvu || '', fps: Number(d.fps_avg || 0), p1: Number(note.p1 || 0), worst: Number(note.worst_ms || 0), secs: Number(note.secs || 0), frames: Number(note.frames || 0) };
  });
  const perfClient = perfs.filter((r) => r.platform === 'windows');
  const SYS = { ps1: 'بلايستيشن 1', ps2: 'بلايستيشن 2', ps3: 'بلايستيشن 3', psp: 'PSP', switch: 'سويتش', genesis: 'ميجا درايف', snes: 'سوبر نينتندو', nes: 'نينتندو', atari: 'أتاري', saturn: 'سيجا ساتورن', dreamcast: 'دريم كاست', gba: 'GBA', n64: 'N64' };
  const perfBody = perfClient.map((r, idx) => {
    const tag = idx === 0 ? '<span class="chip ok">آخر قياس من جهاز العميل</span>' : '';
    const when = fmtUTC(r.ts);
    const fps = r.fps ? (Math.round(r.fps * 10) / 10) : '—';
    const p1 = r.p1 ? (Math.round(r.p1 * 10) / 10) : '—';
    const worst = r.worst ? (Math.round(r.worst * 10) / 10) : '—';
    return `<tr><td class="nowrap">${esc(when)}</td><td class="nowrap">${tag}</td><td>${esc(SYS[r.system] || r.system || '—')}</td><td dir="ltr">${esc(fps)}</td><td dir="ltr">${esc(p1)}</td><td dir="ltr">${esc(worst)}</td><td>${r.mtvu === 'on' ? 'شغال' : r.mtvu === 'off' ? 'متشال' : '—'}</td><td class="sm">${esc(r.version || '—')}</td></tr>`;
  }).join('') || '<tr><td colspan="8">لسه مفيش قياس أداء من جهازك. افتح أي لعبة وشغّل «قياس الأداء» من كارت اللعبة، والأرقام هتظهر هنا لوحدها.</td></tr>';
  const color = (s) => (s === 'green' ? '#1a7f37' : s === 'red' ? '#c62828' : '#9a6700');
  const word = (s) => (s === 'green' ? 'تمام' : s === 'red' ? 'محتاج تصليح' : 'مش عارف');
  // The table is the client's machine only. Our own test runs on a Linux box are counted, not listed:
  // a red row from our box sitting in his table reads like his machine is broken.
  const client = recs.filter((r) => r.platform === 'windows');
  const hidden = recs.length - client.length;
  const body = client.map((r, idx) => {
    const tag = idx === 0 ? '<span class="chip ok">آخر نتيجة من جهاز العميل</span>' : '';
    const chips = r.items.map((i) => `<span class="chip ${i.ok === true ? 'ok' : i.ok === false ? 'bad' : 'blind'}">${esc(AR[i.id] || i.id)}</span>`).join('');
    const when = fmtUTC(r.ts);
    return `<tr><td class="nowrap">${esc(when)}</td><td class="nowrap">${tag}</td><td><b style="color:${color(r.state)}">${esc(word(r.state))}</b></td><td>${esc(r.version || "—")}</td><td>${chips}</td><td class="sm">${esc(r.core)}</td><td class="sm">${esc(r.gpu || r.model)}<br>${esc(r.os)}</td><td class="sm">${esc(r.last)}</td></tr>`;
  }).join('') || '<tr><td colspan="8">لسه مفيش نتائج من جهازك.</td></tr>';
  // One row is «صف ... مش معروض»; more than one is «صفوف ... مش معروضين». A count that flips the word is
  // never written as one fixed sentence.
  const hiddenNote = hidden === 0 ? ''
    : hidden === 1 ? '<p class="sub">وفيه صف اختبار داخلي واحد من عندنا مش معروض هنا.</p>'
      : `<p class="sub">وفيه ${hidden} صفوف اختبار داخلي من عندنا مش معروضين هنا.</p>`;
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
<p class="sub">البرنامج بيبعت نتيجته لوحده بعد كل تشغيل. الصفحة دي بتتقرا من قاعدة بياناتنا، ومفيش فيها أي بيانات شخصية: النسخة وحالة الفحص وكرت الشاشة وإصدار ويندوز بس. الصفوف اللي تحت جاية من التشغيل الحقيقي للبرنامج؛ أي صف بيتسجل من عندنا وقت الاختبار بيتشال قبل ما تنشر الصفحة. آخر تحديث للصفحة: ${esc(fmtUTC(new Date().toISOString()))}.</p>
<table><tr><th>الوقت (UTC)</th><th>المصدر</th><th>النتيجة</th><th>النسخة</th><th>البنود</th><th>الكور</th><th>الجهاز</th><th>آخر تشغيل</th></tr>${body}</table><p class="sm" style="margin-top:10px">${lastMine ? 'آخر تقرير وصل من جهازك: ' + esc(fmtUTC(lastMine.ts)) + ' (النسخة ' + esc(lastMine.version || '?') + ')' : 'لسه مفيش تقرير وصل من جهازك.'}</p>${hiddenNote}
<h1 style="margin-top:26px">قياس الأداء</h1>
<p class="sub">كل مرة تقيس أداء لعبة من كارت الأداء، الأرقام بتوصل هنا لوحدها: متوسط الفريمات، وأسوأ 1%، وأسوأ فريم بالملي ثانية، وهل MTVU كان شغال. من غير اسم اللعبة ولا أي مسار ملف.</p>
<table><tr><th>الوقت (UTC)</th><th>المصدر</th><th>الجهاز</th><th>متوسط الفريمات</th><th>أسوأ 1%</th><th>أسوأ فريم (ms)</th><th>MTVU</th><th>النسخة</th></tr>${perfBody}</table>
</body></html>`;
  fs.writeFileSync('index.html', html);
  console.log('rows:', recs.length, 'perf:', perfClient.length, 'bytes:', html.length);
})();
