/* نَمَا — Stage 7: reminders, backup / restore, the doctor's report, and install support.

   Reminders are checked every 30 seconds while the app is open. They always show inside
   the app (a card on the home screen); where the browser allows it they also raise a
   system notification. Records in "reminders":
     {id: babyId_feed, kind: 'feed', every: minutes, on}
     {id: babyId_vax,  kind: 'vax',  days: days before due, on}
     {id, kind: 'custom', title, at: ms, done}
   Backups are one JSON file with every collection. Restoring replaces all data. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, num, icon, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const st = () => BT.state;
  const COLS = ['babies', 'meta', 'growth', 'days', 'timers', 'milestones', 'health', 'journal', 'reminders'];

  /* ---------- Saving a file (artifact capability, or a normal download) ---------- */
  let dl = null;
  if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then((x) => { dl = x; }).catch(() => {});
  async function saveFile(filename, text, mime) {
    if (dl) {
      try { await dl.save({ filename, data: text }); BT.ui.toast('تم حفظ الملف.'); return true; }
      catch (e) { if (e && e.code === 'declined') return false; if (e && e.code === 'host_unavailable') { BT.ui.toast('لا يمكن حفظ الملفات هنا. افتحوا التطبيق في المتصفح لحفظه.'); return false; } }
    }
    try {
      const url = URL.createObjectURL(new Blob([text], { type: mime }));
      const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    } catch (e) { BT.ui.toast('تعذّر حفظ الملف في هذا المتصفح.'); return false; }
  }
  const stamp = () => BT.ymd(BT.today());

  /* ---------- Reminders ---------- */
  const remOf = (b, kind) => st().reminders.find((r) => r.babyId === b.id && r.kind === kind);
  const customs = (b) => st().reminders.filter((r) => r.babyId === b.id && r.kind === 'custom').sort((x, y) => x.at - y.at);
  // Reminders that are due now for a baby: [{id, text, sub, action}]
  function dueNow(b) {
    const out = [], now = Date.now();
    const f = remOf(b, 'feed');
    if (f && f.on) {
      const last = BT.log.lastOf(b, ['breast', 'bottle']);
      const running = BT.log.timerOf(b, 'breast');
      if (last && !running) {
        const since = now - (last.end || last.t);
        if (since >= f.every * 60e3 && f.snoozed !== last.id) out.push({ id: 'feed:' + last.id, key: f.id, lastId: last.id, kind: 'feed', text: 'حان موعد الرضعة تقريبًا', sub: 'مرّ ' + BT.log.dur(since) + ' على آخر رضعة' });
      }
    }
    const v = remOf(b, 'vax');
    if (v && v.on) {
      const nd = BT.health.nextDue(b);
      if (nd) {
        const days = BT.dayDiff(BT.today(), nd.date);
        if (days <= v.days && v.snoozed !== nd.v.key) out.push({ id: 'vax:' + nd.v.key, key: v.id, vkey: nd.v.key, kind: 'vax', text: nd.s === 'late' ? 'تطعيمات متأخرة' : days < 0 ? 'حان موعد التطعيم منذ ' + BT.plural(-days, 'day', true) : days === 0 ? 'موعد التطعيم اليوم' : 'موعد التطعيم بعد ' + BT.plural(days, 'day', true), sub: BT.fmtDate(nd.date) + ' · ' + nd.v.doses.filter((d) => !d.optional).map((d) => d.abbr).join(' · ') });
      }
    }
    customs(b).forEach((c) => { if (!c.done && c.at <= now) out.push({ id: 'c:' + c.id, key: c.id, kind: 'custom', text: c.title, sub: BT.fmtDate(new Date(c.at)) + ' · ' + BT.log.clock(c.at) }); });
    return out;
  }
  function homeBanner(b) {
    const d = dueNow(b);
    if (!d.length) return '';
    return '<section class="sec rem-list" aria-label="تذكيرات">' + d.map((r) => '<div class="rem"><span class="ev-ic ' + (r.kind === 'feed' ? 'feed' : r.kind === 'vax' ? 'other' : 'sleep') + '">' + icon(r.kind === 'feed' ? 'bottle' : r.kind === 'vax' ? 'health' : 'clock') + '</span>' +
      '<span class="grow"><b>' + esc(r.text) + '</b><small>' + esc(r.sub) + '</small></span>' +
      (r.kind === 'vax' ? '<a class="btn soft sm-btn" href="#health">عرض</a>' : '') +
      '<button class="btn soft sm-btn" data-rdone="' + esc(r.id) + '">' + (r.kind === 'custom' ? 'تم' : 'إخفاء') + '</button></div>').join('') + '</section>';
  }
  async function dismiss(b, id) {
    const r = dueNow(b).find((x) => x.id === id);
    if (!r) return;
    const rec = st().reminders.find((x) => x.id === r.key);
    const next = { ...rec };
    if (r.kind === 'feed') next.snoozed = r.lastId; // until the next feed is logged
    else if (r.kind === 'vax') next.snoozed = r.vkey; // until the next visit
    else next.done = true;
    try { await BT.store.put('reminders', next); } catch (e) { return; }
    Object.assign(rec, next);
    BT.ui.render();
  }
  function bindHome(b) { $$('[data-rdone]').forEach((x) => (x.onclick = () => dismiss(b, x.dataset.rdone))); }

  // System notifications while the app is open, once per reminder
  const fired = new Set();
  const canNotify = () => { try { return 'Notification' in window && Notification.permission === 'granted'; } catch (e) { return false; } };
  function tick() {
    if (!st().babies.length) return;
    st().babies.forEach((b) => dueNow(b).forEach((r) => {
      if (fired.has(r.id)) return;
      fired.add(r.id);
      if (canNotify()) { try { new Notification('نَمَا · ' + b.name, { body: r.text + ' — ' + r.sub, tag: r.id, lang: 'ar', dir: 'rtl' }); } catch (e) { /* not allowed here */ } }
    }));
    if ((BT.ui && location.hash.replace('#', '') || 'home') === 'home' && !$('#layer.open') && $('.rem-list, #q-feed')) {
      const shown = $$('.rem').length, now = BT.ui.active() ? dueNow(BT.ui.active()).length : 0;
      if (shown !== now) BT.ui.render();
    }
  }
  setInterval(tick, 30e3);

  function remindersView(b) {
    const f = remOf(b, 'feed') || { on: false, every: 180 }, v = remOf(b, 'vax') || { on: true, days: 3 };
    const notif = (() => { try { return 'Notification' in window ? Notification.permission : 'unsupported'; } catch (e) { return 'unsupported'; } })();
    const every = [120, 150, 180, 210, 240];
    return '<header class="band"><div class="wrap">' + BT.ui.topBar(b) +
      '<div class="page-title"><h1>التذكيرات</h1><p>لا تفوّتوا رضعة أو تطعيمًا أو موعدًا</p></div></div></header><main class="wrap">' +
      '<section class="sec"><div class="rows">' +
      '<label class="row" for="r-feed"><span class="ev-ic feed">' + icon('bottle') + '</span><span class="grow"><b>الرضعة القادمة</b><small>تذكير بعد مدة من آخر رضعة مسجّلة</small></span><input type="checkbox" class="switch" id="r-feed"' + (f.on ? ' checked' : '') + '></label>' +
      '<div class="row static"><label class="grow" for="r-every"><b>بعد</b></label><select class="input" id="r-every" style="width:auto;min-height:44px">' + every.map((m) => '<option value="' + m + '"' + (f.every === m ? ' selected' : '') + '>' + BT.log.dur(m * 60e3) + '</option>').join('') + '</select></div>' +
      '<label class="row" for="r-vax"><span class="ev-ic other">' + icon('health') + '</span><span class="grow"><b>التطعيمات</b><small>قبل موعد التطعيم القادم</small></span><input type="checkbox" class="switch" id="r-vax"' + (v.on ? ' checked' : '') + '></label>' +
      '<div class="row static"><label class="grow" for="r-days"><b>قبل الموعد بـ</b></label><select class="input" id="r-days" style="width:auto;min-height:44px">' + [1, 3, 7].map((d) => '<option value="' + d + '"' + (v.days === d ? ' selected' : '') + '>' + BT.plural(d, 'day', true) + '</option>').join('') + '</select></div>' +
      '</div></section>' +
      '<section class="sec"><div class="sec-h"><h2>مواعيد وتذكيرات أخرى</h2><button class="btn ghost sm-btn" id="r-add">' + icon('plus') + 'تذكير</button></div>' +
      (customs(b).length ? '<div class="rows">' + customs(b).map((c) => '<button class="row" data-redit="' + esc(c.id) + '"><span class="ev-ic sleep">' + icon('clock') + '</span><span class="grow"><b' + (c.done ? ' style="text-decoration:line-through;color:var(--muted)"' : '') + '>' + esc(c.title) + '</b><small>' + esc(BT.fmtDate(new Date(c.at))) + ' · ' + BT.log.clock(c.at) + (c.done ? ' · تم' : '') + '</small></span>' + icon('edit') + '</button>').join('') + '</div>'
        : '<p class="hint" style="color:var(--muted)">مثل: فحص الشهر الرابع، أو موعد طبيب الأسنان.</p>') + '</section>' +
      '<section class="sec"><div class="note">' + icon('info') + '<span>تظهر التذكيرات داخل التطبيق في الصفحة الرئيسية، وتُفحص كل نصف دقيقة أثناء فتحه. ' +
      (notif === 'granted' ? 'إشعارات الجهاز مفعّلة وتظهر أثناء فتح التطبيق.' : notif === 'default' ? '' : notif === 'denied' ? 'إشعارات الجهاز مرفوضة في إعدادات المتصفح.' : 'لا يدعم هذا العرض إشعارات الجهاز.') + '</span></div>' +
      (notif === 'default' ? '<button class="btn soft block" id="r-perm" style="margin-top:10px">تفعيل إشعارات الجهاز</button>' : '') + '</section>' +
      BT.ui.disclaimer + '</main>';
  }
  async function setRem(b, kind, patch) {
    const cur = remOf(b, kind) || { id: b.id + '_' + kind, babyId: b.id, kind, ...(kind === 'feed' ? { on: false, every: 180 } : { on: true, days: 3 }) };
    const next = { ...cur, ...patch, snoozed: null };
    try { await BT.store.put('reminders', next); } catch (e) { return; }
    st().reminders = st().reminders.filter((r) => r.id !== next.id).concat(next);
  }
  function openCustom(b, id) {
    const c = id ? st().reminders.find((r) => r.id === id) : null;
    const at = c ? new Date(c.at) : new Date(Date.now() + 864e5);
    const val = BT.ymd(at) + 'T' + BT.pad(at.getHours()) + ':' + BT.pad(at.getMinutes());
    const body = '<div class="field"><label for="rc-title">التذكير</label><input class="input" id="rc-title" maxlength="80" autocomplete="off" value="' + esc(c ? c.title : '') + '" placeholder="مثال: فحص الشهر الرابع في المركز الصحي"><span class="err" id="rc-title-err" hidden></span></div>' +
      '<div class="field"><label for="rc-at">الموعد</label><input class="input" type="datetime-local" id="rc-at" value="' + val + '"><span class="err" id="rc-at-err" hidden></span></div>' +
      (c ? '<button class="btn danger block" id="rc-del" style="margin-top:20px">' + icon('trash') + 'حذف التذكير</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'rc', title: c ? 'تعديل التذكير' : 'تذكير جديد', body, foot: '<button class="btn block" id="rc-save">' + icon('check') + 'حفظ</button>' }));
    $('#rc-save').onclick = async () => {
      const t = $('#rc-title').value.trim(), m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec($('#rc-at').value);
      const err = (k, msg) => { const e = $('#rc-' + k + '-err'); e.textContent = msg; e.hidden = false; $('#rc-' + k).focus(); };
      if (!t) return err('title', 'اكتبوا نص التذكير.');
      if (!m) return err('at', 'اختاروا الموعد.');
      const r = { ...(c || {}), id: c ? c.id : BT.uid(), babyId: b.id, kind: 'custom', title: t, at: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime(), done: false };
      try { await BT.store.put('reminders', r); } catch (e) { return; }
      st().reminders = st().reminders.filter((x) => x.id !== r.id).concat(r);
      BT.ui.closeLayer(); BT.ui.toast('حُفظ التذكير.'); BT.ui.render();
    };
    const del = $('#rc-del'); if (del) del.onclick = async () => {
      try { await BT.store.remove('reminders', c.id); } catch (e) { return; }
      st().reminders = st().reminders.filter((x) => x.id !== c.id); BT.ui.closeLayer(); BT.ui.render();
    };
  }
  function mountReminders(b) {
    $('#r-feed').onchange = async (e) => { await setRem(b, 'feed', { on: e.target.checked, every: +$('#r-every').value }); BT.ui.render(); };
    $('#r-every').onchange = async (e) => { await setRem(b, 'feed', { every: +e.target.value }); };
    $('#r-vax').onchange = async (e) => { await setRem(b, 'vax', { on: e.target.checked, days: +$('#r-days').value }); BT.ui.render(); };
    $('#r-days').onchange = async (e) => { await setRem(b, 'vax', { days: +e.target.value }); };
    $('#r-add').onclick = () => openCustom(b);
    $$('[data-redit]').forEach((x) => (x.onclick = () => openCustom(b, x.dataset.redit)));
    const p = $('#r-perm'); if (p) p.onclick = async () => {
      try { await Notification.requestPermission(); } catch (e) { /* refused in this frame */ }
      BT.ui.render();
    };
  }

  /* ---------- Backup / restore ---------- */
  async function exportAll() {
    const data = {};
    for (const c of COLS) data[c] = st()[c === 'meta' ? '_meta' : c] || [];
    data.meta = [st().settings];
    const out = { app: 'nama-baby-tracker', version: 1, exportedAt: new Date().toISOString(), data };
    const ok = await saveFile('nama-backup-' + stamp() + '.json', JSON.stringify(out), 'application/json');
    if (ok && !dl) BT.ui.toast('تم تنزيل النسخة الاحتياطية.');
  }
  function importFile(file) {
    const fr = new FileReader();
    fr.onload = async () => {
      let obj;
      try { obj = JSON.parse(fr.result); } catch (e) { BT.ui.toast('الملف غير صالح.'); return; }
      if (!obj || obj.app !== 'nama-baby-tracker' || !obj.data || !Array.isArray(obj.data.babies)) { BT.ui.toast('هذا الملف ليس نسخة احتياطية من نَمَا.'); return; }
      const n = obj.data.babies.length;
      const ok = await BT.ui.confirmDlg({ title: 'استعادة النسخة الاحتياطية؟', text: 'ستُستبدل كل البيانات الحالية ببيانات الملف (' + BT.plural(n, 'child', true) + '، بتاريخ ' + esc(String(obj.exportedAt || '').slice(0, 10)) + '). لا يمكن التراجع.', ok: 'استعادة', danger: true });
      if (!ok) return;
      try {
        await BT.store.clear();
        for (const c of COLS) for (const r of (Array.isArray(obj.data[c]) ? obj.data[c] : [])) if (r && typeof r === 'object' && typeof r.id === 'string') await BT.store.put(c, r);
      } catch (e) { BT.ui.toast('تعذّرت الاستعادة كاملة. حاولوا مرة أخرى.'); }
      BT.ui.toast('تمت الاستعادة.');
      await BT.ui.reload();
    };
    fr.onerror = () => BT.ui.toast('تعذّر قراءة الملف.');
    fr.readAsText(file);
  }

  /* ---------- Doctor's report ---------- */
  function reportHtml(b) {
    const a = BT.ageInfo(b), h = BT.state.health.find((x) => x.babyId === b.id) || { vax: {}, allergies: [], meds: [], illnesses: [], visits: [], questions: [], teeth: {} };
    const sexW = BT.isF(b) ? 'أنثى' : 'ذكر';
    const pc = (r) => (r && !r.na ? (r.pc < 1 ? 'أقل من ١' : r.pc > 99 ? 'أعلى من ٩٩' : num(Math.round(r.pc))) : '—');
    const M = BT.growth.METRICS;
    const latest = Object.keys(M).map((k) => { const p = BT.growth.points(b, k).slice(-1)[0]; return '<tr><td>' + M[k].label + '</td><td>' + (p ? BT.dec(p.value, M[k].places) + ' ' + M[k].unit : '—') + '</td><td>' + (p ? pc(p.r) : '—') + '</td><td>' + (p ? esc(BT.fmtDate(BT.parseYmd(p.date))) : '—') + '</td></tr>'; }).join('');
    const recs = BT.growth.recordsFor(b).slice(-12).reverse();
    const flags = [].concat(...Object.keys(M).map((k) => BT.growth.flags(b, k)));
    const days = []; for (let i = 7; i >= 1; i--) { const d = new Date(BT.today()); d.setDate(d.getDate() - i); days.push(BT.ymd(d)); }
    const by = {}; BT.state.days.forEach((d) => { if (d.babyId === b.id) by[d.date] = d.events; });
    const sm = BT.insights.summarize(days.map((k) => BT.insights.dayStats(b, by, k)));
    const fevers = BT.log.eventsSince(b, Date.now() - 14 * 864e5).filter((e) => e.type === 'temp' && e.value >= 38);
    const allDoses = [].concat(...BT.VACCINES.visits.map((v) => v.doses.map((d) => ({ ...d, months: v.months }))));
    const given = allDoses.filter((d) => h.vax[d.id] && !h.vax[d.id].skip);
    const pending = allDoses.filter((d) => !h.vax[d.id] && !d.optional && BT.addMonths(BT.parseYmd(b.birthDate), d.months) <= BT.today());
    const done = {}; BT.state.milestones.forEach((m) => { if (m.babyId === b.id) done[m.mid] = m; });
    const corrM = BT.growth.ageDays(b, BT.ymd(BT.today())).day / 30.4375;
    const passed = BT.expect.CHECKS.filter((c) => c <= corrM);
    const missing = [].concat(...passed.map((c) => BT.expect.allItems(c).filter((i) => !done[i.id]).map((i) => ({ ...i, c }))));
    const sec = (t, body) => '<section><h2>' + t + '</h2>' + body + '</section>';
    const ul = (arr) => (arr.length ? '<ul>' + arr.map((x) => '<li>' + x + '</li>').join('') + '</ul>' : '<p class="muted">لا يوجد.</p>');
    return '<div class="rep">' +
      '<header><div><h1>' + esc(b.name) + '</h1><p>' + sexW + ' · ' + g(b, 'وُلد', 'وُلدت') + ' في ' + esc(BT.fmtDate(BT.parseYmd(b.birthDate))) + ' · العمر: ' + esc(a.phrase) +
      (a.useCorrected ? ' (المصحَّح: ' + esc(a.correctedPhrase) + ')' : '') + '</p><p>مدة الحمل: ' + num(b.gaWeeks || 40) + ' أسبوعًا · عند الولادة: ' + [b.weight ? BT.dec(b.weight, 2) + ' كغ' : '', b.length ? BT.dec(b.length, 1) + ' سم' : '', b.head ? 'محيط الرأس ' + BT.dec(b.head, 1) + ' سم' : ''].filter(Boolean).join('، ') + '</p></div>' +
      '<div class="brand">نَمَا<small>تقرير بتاريخ ' + esc(BT.fmtDate(BT.today())) + '</small></div></header>' +
      sec('الحساسية والأدوية', '<p><b>الحساسية:</b> ' + (h.allergies.length ? h.allergies.map((x) => esc(x.name + (x.reaction ? ' (' + x.reaction + ')' : '') + ({ severe: '، شديدة', moderate: '، متوسطة', mild: '' })[x.severity || 'mild'])).join('؛ ') : 'لا توجد حساسية مسجّلة') + '</p>' +
        '<p><b>الأدوية المستمرة:</b> ' + (h.meds.length ? h.meds.map((m) => esc(m.name + (m.dose ? ' (' + m.dose + ')' : ''))).join('؛ ') : 'لا توجد') + '</p>') +
      sec('النمو (معايير منظمة الصحة العالمية)', '<table><thead><tr><th>القياس</th><th>آخر قيمة</th><th>المئين</th><th>التاريخ</th></tr></thead><tbody>' + latest + '</tbody></table>' +
        (flags.length ? '<div class="flag">' + flags.map(esc).join('<br>') + '</div>' : '') +
        '<div class="charts">' + Object.keys(M).map((k) => '<figure>' + BT.growth.staticChart(b, k, 520, 240) + '<figcaption>' + M[k].label + ' حسب العمر بالأشهر' + (a.useCorrected ? ' (العمر المصحَّح)' : '') + '</figcaption></figure>').join('') + '</div>' +
        (recs.length ? '<table><thead><tr><th>التاريخ</th><th>الوزن</th><th>الطول</th><th>محيط الرأس</th></tr></thead><tbody>' + recs.map((r) => '<tr><td>' + esc(BT.fmtDate(BT.parseYmd(r.date))) + '</td><td>' + (r.weight ? BT.dec(r.weight, 2) : '—') + '</td><td>' + (r.length ? BT.dec(r.length, 1) : '—') + '</td><td>' + (r.head ? BT.dec(r.head, 1) : '—') + '</td></tr>').join('') + '</tbody></table>' : '')) +
      sec('العادات في آخر ٧ أيام', sm.days ? '<table><tbody>' +
        '<tr><td>متوسط النوم اليومي</td><td>' + (sm.sleep ? BT.log.dur(sm.sleep) : '—') + '</td></tr>' +
        '<tr><td>' + (corrM >= 12 ? 'الوجبات' : 'الرضعات') + ' يوميًا</td><td>' + (sm.feeds ? BT.dec(sm.feeds, 1) : '—') + (sm.gap ? ' (كل ' + BT.log.dur(sm.gap) + ' تقريبًا)' : '') + '</td></tr>' +
        '<tr><td>الحفاضات يوميًا</td><td>' + (sm.diapers ? BT.dec(sm.diapers, 1) + ' (المبللة ' + BT.dec(sm.wet, 1) + ')' : '—') + '</td></tr></tbody></table>' +
        '<p class="muted">محسوبة من ' + BT.plural(sm.days, 'day', true) + ' فيها تسجيل.</p>' + (fevers.length ? '<div class="flag">حرارة ٣٨ أو أكثر في آخر أسبوعين: ' + fevers.map((e) => BT.dec(e.value, 1) + '° في ' + esc(BT.fmtDate(new Date(e.t)))).join('، ') + '</div>' : '')
        : '<p class="muted">لا يوجد تسجيل يومي في الأسبوع الأخير.</p>') +
      sec('التطعيمات', (pending.length ? '<div class="flag"><b>مستحقة ولم تُسجَّل:</b>' + ul(pending.map((d) => esc(d.name) + ' · ' + esc(d.dose) + ' <bdi class="muted">' + esc(d.abbr) + '</bdi>')) + '</div>' : '<p>لا توجد تطعيمات مستحقة غير مسجّلة.</p>') +
        '<p><b>أُعطيت:</b></p>' + (given.length ? ul(given.map((d) => esc(d.name) + ' · ' + esc(d.dose) + ' <bdi class="muted">' + esc(d.abbr) + '</bdi> — ' + esc(BT.fmtDate(BT.parseYmd(h.vax[d.id].date))))) : '<p class="muted">لا توجد تطعيمات مسجّلة.</p>')) +
      sec('المراحل التطورية', '<p>' + (Object.keys(done).length ? 'المهارات المسجّلة: ' + num(Object.keys(done).length) : 'لم تُسجَّل أي مهارة بعد') + '.</p>' +
        (missing.length ? '<p><b>مهارات من مراحل سابقة لم تُسجَّل بعد:</b></p>' + ul(missing.map((i) => esc(BT.expect.tx(b, i.text).replace(/<[^>]*>/g, '')) + ' <span class="muted">(' + BT.expect.title('m' + i.c) + ')</span>')) : '<p>كل مهارات المراحل السابقة مسجّلة.</p>')) +
      sec('أمراض وزيارات حديثة', ul(h.illnesses.slice(-5).map((x) => esc(x.name + (x.start ? ' — ' + BT.fmtDate(BT.parseYmd(x.start)) : '') + (x.notes ? ': ' + x.notes : ''))).concat(h.visits.slice().sort((x, y) => (x.date < y.date ? 1 : -1)).slice(0, 3).map((v) => esc(BT.fmtDate(BT.parseYmd(v.date)) + (v.who ? ' · ' + v.who : '') + (v.notes ? ': ' + v.notes : '')))))) +
      sec('أسئلة الوالدين لهذه الزيارة', ul(h.questions.filter((q) => !q.done).map((q) => esc(q.text)))) +
      '<footer>أُعدّ هذا التقرير من سجلات الوالدين في تطبيق نَمَا، وهو للمساعدة في النقاش مع الطبيب ولا يُعد تشخيصًا. منحنيات النمو: منظمة الصحة العالمية (٢٠٠٦). المراحل التطورية: CDC/AAP (٢٠٢٢).</footer></div>';
  }
  const REPORT_CSS = '.rep{font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;color:#1d1410;background:#fff;line-height:1.6;max-width:820px;margin:0 auto;padding:28px;direction:rtl}' +
    '.rep header{display:flex;justify-content:space-between;gap:16px;border-bottom:3px solid #f4a576;padding-bottom:14px;margin-bottom:10px}.rep h1{font-size:30px;margin:0}.rep header p{margin:2px 0;color:#5a4a41;font-size:14px}' +
    '.rep .brand{font-weight:700;font-size:22px;color:#a1471b;text-align:left}.rep .brand small{display:block;font-weight:400;font-size:12px;color:#7a6458}' +
    '.rep section{margin-top:18px;break-inside:avoid}.rep h2{font-size:18px;margin:0 0 8px;color:#0d6a6f;border-bottom:1px solid #eee;padding-bottom:4px}' +
    '.rep table{width:100%;border-collapse:collapse;font-size:14px;margin:6px 0}.rep th,.rep td{border:1px solid #e6ddd6;padding:6px 8px;text-align:right}.rep th{background:#fbf3ee}' +
    '.rep .flag{background:#fff1dc;border-radius:8px;padding:8px 12px;margin:8px 0;font-size:14px}.rep .muted{color:#7a6458;font-size:13px}.rep ul{margin:4px 0;padding-right:20px}' +
    '.rep .charts{display:grid;grid-template-columns:1fr;gap:8px}.rep figure{margin:0;text-align:center}.rep figure svg{max-width:100%;height:auto}.rep figcaption{font-size:12px;color:#7a6458}' +
    '.rep footer{margin-top:24px;border-top:1px solid #eee;padding-top:10px;font-size:12px;color:#7a6458}';

  function reportView(b) {
    return '<header class="band no-print"><div class="wrap">' + BT.ui.topBar(b) +
      '<div class="page-title"><h1>تقرير للطبيب</h1><p>ملخص النمو والتطعيمات والعادات لمشاركته مع طبيب الأطفال</p>' +
      '<div class="btn-row" style="margin-top:14px"><button class="btn" id="rep-print">' + icon('check') + 'طباعة أو حفظ PDF</button><button class="btn soft" id="rep-dl">تنزيل الملف</button></div></div></div></header>' +
      '<main class="wrap"><p class="hint no-print" style="color:var(--muted);font-size:14px;margin-top:16px">إن لم تظهر نافذة الطباعة، نزّلوا الملف وافتحوه في المتصفح، ثم اختاروا طباعة أو مشاركة كـ PDF.</p>' +
      '<style>' + REPORT_CSS + '</style><div class="paper">' + reportHtml(b) + '</div></main>';
  }
  function mountReport(b) {
    $('#rep-print').onclick = () => { try { window.print(); } catch (e) { BT.ui.toast('الطباعة غير متاحة هنا. استخدموا تنزيل الملف.'); } };
    $('#rep-dl').onclick = () => {
      const html = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>تقرير ' + esc(b.name) + '</title>' +
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap"><style>body{margin:0;background:#fff}' + REPORT_CSS + '@media print{.rep{padding:0}}</style></head><body>' + reportHtml(b) + '</body></html>';
      // The file is opened outside the app, so apply the numerals setting to it here
      const out = BT.state.settings.digits === 'arab' ? html : html.replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/(\d)٫(?=\d)/g, '$1.');
      saveFile('nama-report-' + b.name.replace(/[^\p{L}\p{N}]+/gu, '-') + '-' + stamp() + '.html', out, 'text/html');
    };
  }

  /* ---------- Install (PWA) ---------- */
  // Service workers only where the page is the top window over https (the stand-alone app);
  // the artifact frame does not allow them.
  try {
    if ('serviceWorker' in navigator && window.top === window && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
    }
  } catch (e) { /* not available */ }
  let installEvt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
  async function install() {
    if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* ignore */ } installEvt = null; return; }
    BT.ui.openLayer(BT.ui.sheet({ id: 'ins', title: 'إضافة نَمَا إلى الشاشة الرئيسية', body:
      '<p class="group-h" style="margin-top:4px">على آيفون (Safari)</p><ol class="steps-list"><li>اضغطوا زر المشاركة أسفل الشاشة.</li><li>اختاروا «إضافة إلى الشاشة الرئيسية».</li><li>اضغطوا «إضافة».</li></ol>' +
      '<p class="group-h">على أندرويد (Chrome)</p><ol class="steps-list"><li>افتحوا قائمة المتصفح (⋮).</li><li>اختاروا «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li></ol>' +
      '<div class="note" style="margin-top:14px">' + icon('info') + '<span>يعمل التثبيت عند فتح نسخة التطبيق المستقلة في المتصفح. داخل Claude يمكن تثبيت الصفحة كتطبيق من قائمة الصفحة على الكمبيوتر.</span></div>' }));
  }

  async function removeBaby(id) {
    for (const r of st().reminders.filter((x) => x.babyId === id)) { try { await BT.store.remove('reminders', r.id); } catch (e) { /* continue */ } }
    st().reminders = st().reminders.filter((x) => x.babyId !== id);
  }

  BT.extras = { homeBanner, bindHome, remindersView, mountReminders, exportAll, importFile, reportView, mountReport, install, removeBaby, dueNow };
})(window.BT);
