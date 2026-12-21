/* نَمَا — Stage 5: "ماذا أتوقع" (what to expect) and milestones.
   Periods: week by week for the first 12 weeks, then month by month to 36 months, using
   corrected age for preterm babies until 24 months. Each period shows its summary, the
   milestones expected by the next CDC checkpoint (a checklist parents can tick, with date,
   note and photo), sleep and feeding, what's coming next, play ideas, and when to call
   the doctor. Achieved milestones are kept as one record per milestone in "milestones". */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, num, icon, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const E = () => BT.EXPECT;
  const st = () => BT.state;
  const CHECKS = [2, 4, 6, 9, 12, 15, 18, 24, 30, 36];
  const DPM = 30.4375;
  const ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];

  // Fill {masculine|feminine} and {name}. Content is ours; the name is escaped.
  const tx = (b, s) => String(s).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (BT.isF(b) ? f : m)).replace(/\{name\}/g, esc(b.name));

  /* ---------- Age → period ---------- */
  // Age in days used for the guide (corrected until 24 months chronological)
  const guideDay = (b) => Math.max(0, BT.growth.ageDays(b, BT.ymd(BT.today())).day);
  // Period ids: w1..w12, then m3..m36
  function periodFor(day) {
    if (day < 84) return 'w' + (Math.floor(day / 7) + 1);
    return 'm' + Math.min(36, Math.max(3, Math.floor(day / DPM)));
  }
  const PERIODS = [];
  for (let w = 1; w <= 12; w++) PERIODS.push('w' + w);
  for (let m = 3; m <= 36; m++) PERIODS.push('m' + m);
  const monthsOf = (id) => (id[0] === 'w' ? (+id.slice(1) - 1) * 7 / DPM : +id.slice(1));
  function title(id) {
    if (id[0] === 'w') return 'الأسبوع ' + ORD[+id.slice(1) - 1];
    const m = +id.slice(1);
    const named = { 12: 'عمر سنة', 18: 'عمر سنة ونصف', 24: 'عمر سنتين', 30: 'عمر سنتين ونصف', 36: 'عمر ٣ سنوات' };
    return named[m] || (m === 2 ? 'عمر شهرين' : 'عمر ' + BT.plural(m, 'month', true));
  }
  const band = (months) => E().bands.find((x) => months < x.to) || E().bands[E().bands.length - 1];
  const summary = (b, id) => tx(b, id[0] === 'w' ? E().weeks[+id.slice(1) - 1] : E().months[+id.slice(1)]);
  // Next checkpoint at or after this age (a 2-month-old works toward the 4-month list)
  const nextCheck = (months) => CHECKS.find((c) => c > months + 0.01) || 36;

  /* ---------- Milestone data ---------- */
  function allItems(c) {
    const set = E().milestones[c], out = [];
    Object.keys(set).forEach((dom) => set[dom].forEach(([id, text]) => out.push({ id, text, dom, check: c })));
    return out;
  }
  const doneFor = (b) => { const m = {}; st().milestones.forEach((r) => { if (r.babyId === b.id) m[r.mid] = r; }); return m; };
  function progress(b, c) {
    const items = allItems(c), done = doneFor(b);
    return { total: items.length, done: items.filter((i) => done[i.id]).length };
  }

  /* ---------- View ---------- */
  const vui = { period: null, dom: 'all' };
  function view(b) {
    const cur = periodFor(guideDay(b));
    if (!vui.period || !PERIODS.includes(vui.period)) vui.period = cur;
    const id = vui.period, months = monthsOf(id), bd = band(months);
    const i = PERIODS.indexOf(id), isCur = id === cur;
    const c = id === 'm36' ? 36 : nextCheck(months);
    const items = allItems(c), done = doneFor(b);
    const prevChecks = CHECKS.filter((x) => x < c);
    const missed = [].concat(...prevChecks.map(allItems)).filter((x) => !done[x.id]);
    const ai = BT.ageInfo(b);
    const doms = Object.keys(E().domains);

    const nav = '<div class="pnav"><button class="icon-btn" id="p-prev" aria-label="المرحلة السابقة"' + (i === 0 ? ' disabled' : '') + '>' + icon('back') + '</button>' +
      '<div><b>' + title(id) + '</b>' + (isCur ? '<small>المرحلة الحالية</small>' : '<button class="link-btn" id="p-now">العودة إلى المرحلة الحالية</button>') + '</div>' +
      '<button class="icon-btn" id="p-next" aria-label="المرحلة التالية"' + (i === PERIODS.length - 1 ? ' disabled' : '') + '>' + icon('chevron') + '</button></div>';

    const msList = (list) => list.map((x) => {
      const d = done[x.id];
      return '<li><button class="ms' + (d ? ' done' : '') + '" data-ms="' + x.id + '"><span class="tick">' + (d ? icon('check') : '') + '</span>' +
        '<span class="grow">' + tx(b, x.text) + (d ? '<small>' + esc(BT.fmtDate(BT.parseYmd(d.date))) + (d.note ? ' · ' + esc(d.note) : '') + '</small>' : '') + '</span>' +
        (d && d.photo ? '<span class="ms-ph">' + photoTag(d.photo) + '</span>' : '') + '</button></li>';
    }).join('');
    const pr = progress(b, c);
    const shown = vui.dom === 'all' ? items : items.filter((x) => x.dom === vui.dom);

    const achieved = st().milestones.filter((r) => r.babyId === b.id).sort((x, y) => (x.date < y.date ? 1 : -1));
    return '<header class="band"><div class="wrap">' + BT.ui.topBar(b) +
      '<div class="page-title"><h1>ماذا أتوقع</h1><p>' + (ai.useCorrected ? 'حسب العمر المصحَّح: ' + esc(ai.correctedPhrase) : 'عمر ' + esc(b.name) + ': ' + esc(ai.phrase)) + '</p>' + nav + '</div></div></header>' +
      '<main class="wrap">' +
      '<section class="sec stage"><p class="stage-k">' + icon('sparkle') + (isCur ? esc(b.name) + ' الآن' : 'نظرة على هذه المرحلة') + '</p><h2>' + title(id) + '</h2><p>' + summary(b, id) + '</p></section>' +

      '<section class="sec" aria-labelledby="ms-h"><div class="sec-h"><h2 id="ms-h">المهارات المتوقعة بحلول ' + title('m' + c).replace('عمر ', 'عمر ') + '</h2>' +
      '<small>' + num(pr.done) + ' من ' + num(pr.total) + '</small></div>' +
      '<div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="' + pr.total + '" aria-valuenow="' + pr.done + '"><i style="width:' + (pr.done / pr.total * 100).toFixed(0) + '%"></i></div>' +
      '<p class="hint" style="color:var(--muted);font-size:14px;margin:10px 0 12px">' + tx(b, 'معظم الأطفال (حوالي ٧٥٪) يصلون إلى هذه المهارات بهذا العمر. المسوا أي مهارة عندما {يتقنها|تتقنها} {name} لتسجيل التاريخ.') + '</p>' +
      '<div class="chips scroll" role="group" aria-label="المجال">' + [['all', 'الكل']].concat(doms.map((d) => [d, E().domains[d]])).map(([k, l]) => '<button class="chip-btn" data-dom="' + k + '" aria-pressed="' + (vui.dom === k) + '">' + l + '</button>').join('') + '</div>' +
      (vui.dom === 'all'
        ? doms.map((d) => { const l = items.filter((x) => x.dom === d); return l.length ? '<p class="group-h">' + E().domains[d] + '</p><ul class="mslist">' + msList(l) + '</ul>' : ''; }).join('')
        : '<ul class="mslist" style="margin-top:12px">' + msList(shown) + '</ul>') +
      (missed.length && isCur ? '<details class="missed"><summary>' + icon('info') + 'من المراحل السابقة: ' + BT.plural(missed.length, 'skill', true) + ' لم تُسجَّل بعد</summary>' +
        '<p class="hint" style="color:var(--muted);font-size:14px;margin:8px 0">إن كانت ' + g(b, 'لديه', 'لديها') + ' هذه المهارات فسجّلوها. وإن لم تلاحظوا بعضها، فناقشوها مع الطبيب في الزيارة القادمة؛ الاكتشاف المبكر يساعد كثيرًا.</p>' +
        '<ul class="mslist">' + msList(missed) + '</ul></details>' : '') +
      '</section>' +

      '<section class="sec grid-2"><div class="info-card"><h3>' + icon('moon') + 'النوم</h3><p>' + tx(b, bd.sleep) + '</p></div>' +
      '<div class="info-card"><h3>' + icon('bottle') + 'التغذية</h3><p>' + tx(b, bd.feeding) + '</p></div></section>' +
      (bd.safety ? '<div class="note" style="margin-top:12px">' + icon('info') + '<span><b>السلامة:</b> ' + tx(b, bd.safety) + '</span></div>' : '') +

      '<section class="sec grid-2"><div><div class="sec-h"><h2>ما القادم</h2></div><ul class="list tight">' + bd.next.map((t) => '<li>' + icon('sparkle') + '<span>' + tx(b, t) + '</span></li>').join('') + '</ul></div>' +
      '<div><div class="sec-h"><h2>أفكار للعب والتواصل</h2></div><ul class="list tight">' + bd.play.map((t) => '<li>' + icon('smile') + '<span>' + tx(b, t) + '</span></li>').join('') + '</ul></div></section>' +

      '<section class="sec doctor" aria-labelledby="dr-h"><h2 id="dr-h">' + icon('health') + 'متى أتصل بالطبيب</h2><ul>' + bd.doctor.map((t) => '<li>' + tx(b, t) + '</li>').join('') +
      '<li>إذا كان لديكم أي قلق بشأن نمو ' + esc(b.name) + '، حتى لو لم يكن في القائمة. ثقوا بإحساسكم.</li></ul>' +
      '<p class="sos">في الحالات الطارئة: <b dir="ltr">999</b></p></section>' +

      '<section class="sec" aria-labelledby="ac-h"><div class="sec-h"><h2 id="ac-h">إنجازات ' + esc(b.name) + '</h2><small>' + (achieved.length ? BT.plural(achieved.length, 'skill', true) : '') + '</small></div>' +
      (achieved.length ? '<ol class="achv">' + achieved.slice(0, 6).map((r) => achvItem(b, r)).join('') + '</ol>' + (achieved.length > 6 ? '<button class="btn soft block" id="ac-all" style="margin-top:10px">عرض كل الإنجازات</button>' : '')
        : '<p class="hint" style="color:var(--muted)">عندما تسجلون مهارة، تظهر هنا مع تاريخها وصورتها.</p>') + '</section>' +
      '<p class="chart-cap" style="margin-top:20px">المصادر: قوائم المراحل التطورية من مراكز السيطرة على الأمراض واتقائها والأكاديمية الأمريكية لطب الأطفال (٢٠٢٢)، وإرشادات الأكاديمية الأمريكية لطب الأطفال ومنظمة الصحة العالمية للنوم والتغذية.</p>' +
      BT.ui.disclaimer + '</main>';
  }
  const photoTag = (p) => (/^data:image\/(jpeg|png|webp);base64,/.test(p || '') ? '<img src="' + esc(p) + '" alt="">' : '');
  function findItem(mid) {
    for (const c of CHECKS) { const it = allItems(c).find((x) => x.id === mid); if (it) return it; }
    return null;
  }
  function achvItem(b, r) {
    const it = findItem(r.mid);
    if (!it) return '';
    return '<li><button class="achv-i" data-ms="' + esc(r.mid) + '">' + (r.photo ? '<span class="achv-ph">' + photoTag(r.photo) + '</span>' : '<span class="achv-dot">' + icon('check') + '</span>') +
      '<span class="grow"><small>' + esc(BT.fmtDate(BT.parseYmd(r.date))) + ' · ' + esc(BT.agePhrase(BT.parseYmd(b.birthDate), BT.parseYmd(r.date))) + '</small><b>' + tx(b, it.text) + '</b>' +
      (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</span></button></li>';
  }

  function mount(b) {
    const go = (d) => { const i = PERIODS.indexOf(vui.period) + d; if (i >= 0 && i < PERIODS.length) { vui.period = PERIODS[i]; BT.ui.render(); } };
    $('#p-prev').onclick = () => go(-1);
    $('#p-next').onclick = () => go(1);
    const now = $('#p-now'); if (now) now.onclick = () => { vui.period = periodFor(guideDay(b)); BT.ui.render(); };
    $$('[data-dom]').forEach((x) => (x.onclick = () => { vui.dom = x.dataset.dom; BT.ui.render(); }));
    $$('[data-ms]').forEach((x) => (x.onclick = () => openForm(b, x.dataset.ms)));
    const all = $('#ac-all'); if (all) all.onclick = () => {
      const achieved = st().milestones.filter((r) => r.babyId === b.id).sort((x, y) => (x.date < y.date ? 1 : -1));
      BT.ui.openLayer(BT.ui.sheet({ id: 'aa', title: 'إنجازات ' + esc(b.name), body: '<ol class="achv">' + achieved.map((r) => achvItem(b, r)).join('') + '</ol>' }));
      $$('#layer [data-ms]').forEach((x) => (x.onclick = () => { BT.ui.closeLayer(); openForm(b, x.dataset.ms); }));
    };
  }

  /* ---------- Mark a milestone ---------- */
  const fui = { draft: null, mid: null };
  function openForm(b, mid, restore) {
    const it = findItem(mid);
    if (!it) return;
    const rec = st().milestones.find((r) => r.babyId === b.id && r.mid === mid);
    fui.mid = mid;
    fui.draft = restore || (rec ? { date: rec.date, note: rec.note || '', photo: rec.photo || '' } : { date: BT.ymd(BT.today()), note: '', photo: '' });
    const d = fui.draft;
    const body = '<p class="ms-title">' + tx(b, it.text) + '</p><p class="hint" style="color:var(--muted);font-size:14px">' + E().domains[it.dom] + ' · من مهارات ' + title('m' + it.check) + '</p>' +
      '<div class="field"><label for="ms-date">متى ' + g(b, 'أتقنها', 'أتقنتها') + '؟</label><input class="input" type="date" id="ms-date" min="' + esc(b.birthDate) + '" max="' + BT.ymd(BT.today()) + '" value="' + esc(d.date) + '"><span class="err" id="ms-date-err" hidden></span></div>' +
      '<div class="field"><label for="ms-note">ملاحظة <small style="color:var(--muted);font-weight:400">(اختيارية)</small></label><input class="input" id="ms-note" maxlength="140" autocomplete="off" value="' + esc(d.note) + '" placeholder="مثال: ابتسمت لجدّتها أول مرة"></div>' +
      '<div class="field"><span class="lbl">صورة <small style="color:var(--muted);font-weight:400">(اختيارية)</small></span>' +
      '<div class="photo"><div class="av sq">' + (d.photo ? photoTag(d.photo) : icon('camera')) + '</div><div class="btn-row" style="flex:1">' +
      '<label class="btn soft" for="ms-photo" tabindex="0">' + icon('camera') + (d.photo ? 'تغيير الصورة' : 'إضافة صورة') + '</label>' +
      (d.photo ? '<button class="btn soft" id="ms-photo-rm" type="button">إزالة</button>' : '') + '</div><input type="file" id="ms-photo" accept="image/*" class="sr"></div></div>' +
      (rec ? '<button class="btn danger block" style="margin-top:24px" id="ms-del" type="button">' + icon('trash') + 'إلغاء التسجيل</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'msf', title: rec ? 'مهارة مسجّلة' : 'تسجيل مهارة', body, foot: '<button class="btn block" id="ms-save" type="button">' + icon('check') + (rec ? 'حفظ التغييرات' : g(b, 'نعم، أتقنها', 'نعم، أتقنتها')) + '</button>' }), {
      onClose: () => { fui.draft = null; BT.ui.snapshot(); },
    });
    const read = () => { d.date = $('#ms-date').value; d.note = $('#ms-note').value.trim(); };
    $$('#layer input.input').forEach((x) => x.addEventListener('input', () => { read(); BT.ui.snapshot(); }));
    const ph = $('#ms-photo');
    ph.onchange = async () => {
      const f = ph.files && ph.files[0]; if (!f) return;
      read();
      try { d.photo = await BT.ui.shrinkPhoto(f, 400); openForm(b, mid, d); } catch (e) { BT.ui.toast('تعذّر فتح الصورة. جرّبوا صورة أخرى.'); }
    };
    const pl = $('label[for=ms-photo]'); pl.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ph.click(); } };
    const rm = $('#ms-photo-rm'); if (rm) rm.onclick = () => { read(); d.photo = ''; openForm(b, mid, d); };
    $('#ms-save').onclick = async () => {
      read();
      const dt = BT.parseYmd(d.date), err = $('#ms-date-err');
      const bad = !dt ? 'اختاروا التاريخ.' : dt > BT.today() ? 'لا يمكن أن يكون التاريخ في المستقبل.' : d.date < b.birthDate ? 'التاريخ قبل تاريخ الولادة.' : '';
      if (bad) { err.textContent = bad; err.hidden = false; $('#ms-date').setAttribute('aria-invalid', 'true'); $('#ms-date').focus(); return; }
      const r = { ...(rec || {}), id: b.id + '_' + mid, babyId: b.id, mid, date: d.date, note: d.note, photo: d.photo || '', demo: rec ? !!rec.demo : false, updatedAt: Date.now() };
      const btn = $('#ms-save'); btn.disabled = true;
      try { await BT.store.put('milestones', r); } catch (e) { btn.disabled = false; return; }
      if (rec) Object.assign(rec, r); else st().milestones.push(r);
      fui.draft = null; BT.ui.closeLayer();
      BT.ui.toast(rec ? 'حُفظ التعديل.' : 'رائع! سُجّلت المهارة.');
      BT.ui.render();
    };
    const del = $('#ms-del'); if (del) del.onclick = async () => {
      try { await BT.store.remove('milestones', rec.id); } catch (e) { return; }
      st().milestones = st().milestones.filter((x) => x !== rec);
      fui.draft = null; BT.ui.closeLayer(); BT.ui.toast('أُلغي التسجيل.'); BT.ui.render();
    };
    BT.ui.snapshot();
  }

  /* ---------- Home card ---------- */
  function homeCard(b) {
    const id = periodFor(guideDay(b)), months = monthsOf(id), c = id === 'm36' ? 36 : nextCheck(months), pr = progress(b, c);
    return '<section class="sec" aria-labelledby="x-h"><a class="teaser" href="#expect" style="text-decoration:none;color:inherit">' +
      '<div><p class="g-k">' + title(id) + '</p><h2 id="x-h">ماذا تتوقعون الآن؟</h2><p>' + summary(b, id) + '</p>' +
      '<p class="teaser-p"><b>' + num(pr.done) + ' من ' + num(pr.total) + '</b> مهارات متوقعة بحلول ' + title('m' + c) + '</p></div>' +
      '<svg class="leaf" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="38" fill="var(--bg)"/><path d="M40 62V34" stroke="var(--sage)" stroke-width="3.5" stroke-linecap="round"/>' +
      '<path d="M40 40c-2-10-10-14-18-12 0 8 7 14 18 12z" fill="var(--sage)"/><path d="M40 34c2-9 9-13 17-11 0 8-7 13-17 11z" fill="var(--sage)" opacity=".7"/></svg></a></section>';
  }

  async function removeBaby(id) {
    for (const r of st().milestones.filter((x) => x.babyId === id)) { try { await BT.store.remove('milestones', r.id); } catch (e) { /* continue */ } }
    st().milestones = st().milestones.filter((x) => x.babyId !== id);
  }
  const snap = () => (fui.draft ? { mid: fui.mid, draft: fui.draft } : null);

  BT.expect = { view, mount, homeCard, openForm, removeBaby, snap, periodFor, title, allItems, CHECKS, tx };
})(window.BT);
