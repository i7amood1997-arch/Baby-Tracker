/* نَمَا — Stage 6: health (الصحة tab).
   Vaccinations (Bahrain MOH schedule from js/data/vaccines-bh.js), doctor visits and
   questions for the next visit, a teething chart, allergies, illnesses and medicines,
   and an emergency card. Everything for one baby lives in one record in "health":
   {id: babyId, babyId, vax: {doseId: {date, place, note} | {skip: true}}, visits: [],
    questions: [], teeth: {toothId: date}, allergies: [], illnesses: [], meds: []}. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, num, icon, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const st = () => BT.state;
  const SOON = 14, LATE = 28; // days

  /* ---------- Record ---------- */
  const blank = (b) => ({ id: b.id, babyId: b.id, vax: {}, visits: [], questions: [], teeth: {}, allergies: [], illnesses: [], meds: [], demo: !!b.demo });
  const rec = (b) => st().health.find((h) => h.babyId === b.id) || blank(b);
  async function save(b, mutate) {
    const cur = rec(b), next = JSON.parse(JSON.stringify(cur));
    mutate(next);
    next.updatedAt = Date.now();
    await BT.store.put('health', next);
    st().health = st().health.filter((h) => h.babyId !== b.id).concat(next);
    return next;
  }

  /* ---------- Vaccinations ---------- */
  const V = () => BT.VACCINES;
  const dueDate = (b, months) => BT.addMonths(BT.parseYmd(b.birthDate), months);
  const ageLabel = (m) => (m === 0 ? 'عند الولادة' : m === 2 ? 'عمر شهرين' : m < 12 ? 'عمر ' + BT.plural(m, 'month', true) : m === 12 ? 'عمر سنة' : m === 18 ? 'عمر سنة ونصف' : m === 24 ? 'عمر سنتين' : m === 36 ? 'عمر ٣ سنوات' : m === 48 ? 'من ٤ إلى ٥ سنوات' : 'عمر ' + BT.plural(m, 'month', true));
  function visitStatus(b, h, v) {
    const left = v.doses.filter((d) => !h.vax[d.id] && !d.optional) // optional doses (e.g. BCG) never make a visit late;
    if (!left.length) return 'done';
    const days = BT.dayDiff(BT.today(), dueDate(b, v.months));
    if (days > SOON) return 'later';
    if (days >= -LATE) return 'due';
    return 'late';
  }
  const STATUS = { done: ['تم', 'ok'], due: ['مستحق قريبًا', 'due'], late: ['متأخر', 'late'], later: ['لاحقًا', 'later'] };
  const statusText = (s, date) => (s === 'due' && BT.dayDiff(BT.today(), date) <= 0 ? 'حان موعده' : STATUS[s][0]);
  function nextDue(b) {
    const h = rec(b);
    for (const v of V().visits) { const s = visitStatus(b, h, v); if (s !== 'done') return { v, s, date: dueDate(b, v.months) }; }
    return null;
  }
  function whenText(date) {
    const d = BT.dayDiff(BT.today(), date);
    if (d === 0) return 'اليوم';
    if (d > 0) return 'بعد ' + BT.plural(d, 'day', true);
    return 'منذ ' + BT.plural(-d, 'day', true);
  }

  /* ---------- Teeth (primary teeth; typical eruption ages, ADA) ---------- */
  const TOOTH = { 1: 'القاطع الأوسط', 2: 'القاطع الجانبي', 3: 'الناب', 4: 'الضرس الأول', 5: 'الضرس الثاني' };
  const ERUPT = { u: { 1: [8, 12], 2: [9, 13], 3: [16, 22], 4: [13, 19], 5: [25, 33] }, l: { 1: [6, 10], 2: [10, 16], 3: [17, 23], 4: [14, 18], 5: [23, 31] } };
  const TEETH = [];
  ['u', 'l'].forEach((jaw) => ['r', 'l'].forEach((side) => [1, 2, 3, 4, 5].forEach((n) => TEETH.push({ id: jaw + side + n, jaw, side, n }))));
  const toothName = (t) => TOOTH[t.n] + ' ' + (t.jaw === 'u' ? 'العلوي' : 'السفلي') + ' ' + (t.side === 'r' ? 'الأيمن' : 'الأيسر');
  function teethSvg(h) {
    // Viewed facing the child: the child's right is on the viewer's left.
    const W = 300, H = 290, cx = 150;
    const ARC = [[16, 30, 14], [45, 36, 13], [72, 52, 13.5], [93, 78, 16], [104, 111, 17]]; // from the midline outward: x offset, y, radius
    const pos = (t) => { const [x, y, r] = ARC[t.n - 1]; return [cx + (t.side === 'r' ? -x : x), t.jaw === 'u' ? y : H - y, r]; };
    const lab = (x, y, w) => '<text x="' + x + '" y="' + y + '" text-anchor="middle" class="tk">' + w + '</text>';
    let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="teeth" role="group" aria-label="مخطط الأسنان اللبنية">' +
      lab(cx, 92, 'الفك العلوي') + lab(cx, 206, 'الفك السفلي') + lab(46, 149, 'يمين الطفل') + lab(254, 149, 'يسار الطفل');
    TEETH.forEach((t) => {
      const [x, y, r] = pos(t), on = !!h.teeth[t.id];
      s += '<g class="tooth' + (on ? ' on' : '') + '" data-tooth="' + t.id + '" tabindex="0" role="button" aria-pressed="' + on + '" aria-label="' + toothName(t) + (on ? '، ظهر' : '') + '">' +
        '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '"/>' + (on ? '<path d="M' + (x - 4).toFixed(1) + ' ' + y.toFixed(1) + 'l3 3 6-6" />' : '') + '</g>';
    });
    return s + '</svg>';
  }
  function nextTeeth(b, h) {
    const m = BT.ageInfo(b).months;
    return TEETH.filter((t) => !h.teeth[t.id] && t.side === 'r').map((t) => ({ t, r: ERUPT[t.jaw][t.n] })).sort((a, c) => a.r[0] - c.r[0]).slice(0, 2)
      .map(({ t, r }) => TOOTH[t.n] + ' ' + (t.jaw === 'u' ? 'العلوي' : 'السفلي') + ': عادةً بين ' + num(r[0]) + ' و' + num(r[1]) + ' شهرًا' + (m > r[1] + 6 ? ' (تأخر قليلًا؛ اسألوا طبيب الأسنان)' : ''));
  }

  const whenNw = (d) => '<span class="nw">' + whenText(d) + '</span>';

  /* ---------- View ---------- */
  const vui = { sec: 'vax', open: {} };
  const SECS = [['vax', 'التطعيمات'], ['visits', 'الزيارات'], ['teeth', 'الأسنان'], ['record', 'الملف']];
  function view(b) {
    const h = rec(b);
    const sos = '<button class="sos-card" id="h-sos"><span class="grow"><b>حالات طارئة</b><small>متى تتصلون بالإسعاف فورًا</small></span><span class="sos-num" dir="ltr">999</span></button>';
    const tabs = '<div class="seg h-tabs" role="group" aria-label="أقسام الصحة">' + SECS.map(([k, l]) => '<button type="button" data-hsec="' + k + '" aria-pressed="' + (vui.sec === k) + '">' + l + '</button>').join('') + '</div>';
    const body = vui.sec === 'vax' ? vaxView(b, h) : vui.sec === 'visits' ? visitsView(b, h) : vui.sec === 'teeth' ? teethView(b, h) : recordView(b, h);
    const T = { vax: ['التطعيمات', 'جدول وزارة الصحة في مملكة البحرين'], visits: ['الزيارات', 'زيارات الطبيب وأسئلتكم له'], teeth: ['الأسنان', 'متى ظهرت كل سن'], record: ['الملف الصحي', 'الحساسية والأمراض والأدوية'] }[vui.sec];
    return BT.ui.head(b, { title: T[0], sub: T[1], extra: tabs }) +
      '<main class="wrap">' + body + sos + BT.ui.disclaimer + '</main>';
  }

  function vaxView(b, h) {
    const nd = nextDue(b);
    const total = V().visits.reduce((a, v) => a + v.doses.length, 0), given = Object.values(h.vax).filter((x) => x && !x.skip).length;
    const names = (v) => v.doses.filter((d) => !h.vax[d.id] && !d.optional).map((d) => esc(d.abbr)).join('\u00a0· ');
    const head = nd ? '<section class="vax-next ' + STATUS[nd.s][1] + '"><p class="g-k">' + (nd.s === 'late' ? 'تطعيمات متأخرة' : 'التطعيم القادم') + '</p><h2>' + ageLabel(nd.v.months) + ' <span>' + whenText(nd.date) + '</span></h2>' +
      '<p>' + esc(BT.fmtDate(nd.date)) + '</p><p class="vax-names"><bdi dir="ltr">' + names(nd.v) + '</bdi></p>' +
      (nd.s === 'late' ? '<p class="warn-t">تواصلوا مع المركز الصحي لتحديد موعد. يمكن عادةً إكمال التطعيمات المتأخرة دون إعادة البدء من جديد.</p>' : '') + '</section>'
      : '<section class="vax-next ok"><h2>اكتملت التطعيمات المسجّلة حتى الآن</h2><p>أحسنتم! تابعوا مع المركز الصحي لأي جرعات إضافية.</p></section>';
    // Each visit is a moon that fills with its doses. Visits that need attention start open.
    const visits = V().visits.map((v) => {
      const s = visitStatus(b, h, v), date = dueDate(b, v.months), cls = STATUS[s][1], lbl = statusText(s, date);
      const must = v.doses.filter((d) => !d.optional), got = must.filter((d) => h.vax[d.id]).length, open = vui.open[v.key] !== undefined ? vui.open[v.key] : s === 'due' || s === 'late';
      return '<li><details class="vvisit ' + cls + '" data-visit-key="' + v.key + '"' + (open ? ' open' : '') + '><summary>' + BT.moon.mini(must.length ? got / must.length : v.doses.every((d) => h.vax[d.id]) ? 1 : 0, s === 'due' || s === 'late' ? 'due' : '') +
        '<span class="grow"><b>' + ageLabel(v.months) + '</b><small>' + (s === 'later' ? '' : '<span class="st ' + cls + '">' + lbl + '</span> · ') + esc(BT.fmtDate(date)) + (s === 'done' ? '' : ' · ' + whenNw(date)) + '</small></span>' + icon('chevron') + '</summary>' +
        '<ul>' + v.doses.map((d) => {
          const x = h.vax[d.id];
          return '<li><button class="dose' + (x ? (x.skip ? ' skip' : ' done') : '') + '" data-dose="' + d.id + '">' + BT.moon.mini(x && !x.skip ? 1 : 0, 'tick') + '<span class="grow"><b>' + esc(d.name) + '</b><small>' +
            '<bdi>' + esc(d.abbr) + '</bdi> · ' + esc(d.dose) + (d.note ? ' · ' + esc(d.note) : '') + '</small>' +
            (x ? '<small class="ok-t">' + (x.skip ? 'غير مطلوب' : 'أُعطي في ' + esc(BT.fmtDate(BT.parseYmd(x.date))) + (x.place ? ' · ' + esc(x.place) : '')) + '</small>' : '') +
            (d.verify && !x ? '<small class="verify">تأكدوا من هذه الجرعة مع المركز الصحي</small>' : '') + '</span></button></li>';
        }).join('') + '</ul>' +
        ((s === 'due' || s === 'late') && v.doses.filter((d) => !h.vax[d.id] && !d.optional).length > 1 ? '<button class="btn block" data-vall="' + v.key + '">تسجيل كل تطعيمات هذه الزيارة</button>' : '') + '</details></li>';
    }).join('');
    return head +
      '<section class="sec"><div class="sec-h"><h2>جدول التطعيمات</h2><small>' + num(given) + ' من ' + num(total) + ' جرعة</small></div><ol class="vlist">' + visits + '</ol></section>' +
      '<div class="note">' + icon('info') + '<span>الجدول حسب وزارة الصحة في مملكة البحرين، وقد يُحدَّث. تأكدوا دائمًا من المواعيد مع المركز الصحي ومن بطاقة تطعيم ' + esc(b.name) + '. ' + (BT.isPreterm(b) ? 'تُعطى التطعيمات حسب العمر الفعلي حتى للمولودين مبكرًا.' : '') + '</span></div>' +
      (BT.ageInfo(b).months >= 5 && BT.ageInfo(b).months < 60 && V().flu ? '<div class="note">' + icon('info') + '<span>' + esc(V().flu) + '</span></div>' : '') +
      '<p class="chart-cap">المصدر: ' + esc(V().source) + '.</p>';
  }

  function visitsView(b, h) {
    const qs = h.questions;
    const vs = h.visits.slice().sort((x, y) => (x.date < y.date ? 1 : -1));
    const REASON = { checkup: 'فحص دوري', sick: 'مرض', vaccine: 'تطعيم', other: 'أخرى' };
    return '<section class="sec"><div class="sec-h"><h2>أسئلة للزيارة القادمة</h2><small>' + (qs.filter((q) => !q.done).length ? num(qs.filter((q) => !q.done).length) + ' مفتوحة' : '') + '</small></div>' +
      '<form class="q-add" id="q-form"><input class="input" id="q-text" maxlength="160" autocomplete="off" placeholder="مثال: هل يحتاج فيتامين د؟" aria-label="سؤال جديد"><button class="btn" type="submit">إضافة</button></form>' +
      (qs.length ? '<ul class="mslist" style="margin-top:10px">' + qs.map((q) => '<li><div class="ms q' + (q.done ? ' done' : '') + '"><button class="q-tick" data-qtoggle="' + esc(q.id) + '" aria-label="' + (q.done ? 'إلغاء' : 'تمت الإجابة') + '">' + BT.moon.mini(q.done ? 1 : 0, 'tick') + '</button>' +
        '<span class="grow">' + esc(q.text) + (q.done ? '<small>تمت الإجابة</small>' : '') + '</span><button class="icon-btn sm" data-qdel="' + esc(q.id) + '" aria-label="حذف السؤال">' + icon('trash') + '</button></div></li>').join('') + '</ul>'
        : '<p class="hint" style="margin-top:10px">اكتبوا الأسئلة متى خطرت لكم، وراجعوها مع الطبيب في الزيارة.</p>') + '</section>' +
      '<section class="sec"><div class="sec-h"><h2>زيارات الطبيب</h2><button class="link" id="v-add">إضافة زيارة</button></div>' +
      (vs.length ? '<ol class="timeline">' + vs.map((v) => '<li><button class="ev" data-visit="' + esc(v.id) + '"><span class="grow"><b>' + esc(BT.fmtDate(BT.parseYmd(v.date))) + ' · ' + REASON[v.reason || 'checkup'] + '</b>' +
        '<small>' + esc(v.who || '') + '</small>' + (v.notes ? '<small class="ev-note">' + esc(v.notes) + '</small>' : '') + '</span></button></li>').join('') + '</ol>'
        : '<p class="hint">لم تُسجَّل زيارات بعد.</p>') + '</section>';
  }

  function teethView(b, h) {
    const count = Object.keys(h.teeth).length;
    const list = TEETH.filter((t) => h.teeth[t.id]).sort((x, y) => (h.teeth[x.id] < h.teeth[y.id] ? -1 : 1));
    const nt = nextTeeth(b, h);
    return '<section class="sec"><div class="sec-h"><h2>الأسنان اللبنية</h2><small>' + num(count) + ' من ' + num(20) + '</small></div>' +
      '<div class="teeth-card">' + teethSvg(h) + '<p class="chart-cap">المسوا السن عندما يظهر لتسجيل تاريخه.</p></div>' +
      (nt.length && count < 20 ? '<div class="note">' + icon('info') + '<span><b>المتوقع بعد ذلك</b><br>' + nt.join('<br>') + '</span></div>' : '') +
      '<p class="hint" style="margin-top:12px">تظهر أول سن غالبًا بين ٦ و١٠ أشهر، وقد تتأخر حتى عمر سنة عند بعض الأطفال. نظّفوا الأسنان مرتين يوميًا بمعجون فيه فلورايد بحجم حبة الأرز، وزوروا طبيب الأسنان عند ظهور أول سن أو بحلول عمر سنة.</p>' +
      (list.length ? '<ol class="achv" style="margin-top:14px">' + list.map((t) => '<li><button class="achv-i" data-tooth="' + t.id + '">' + BT.moon.mini(1) + '<span class="grow"><small>' + esc(BT.fmtDate(BT.parseYmd(h.teeth[t.id]))) + ' · ' + esc(BT.agePhrase(BT.parseYmd(b.birthDate), BT.parseYmd(h.teeth[t.id]))) + '</small><b>' + toothName(t) + '</b></span></button></li>').join('') + '</ol>' : '') +
      '</section>';
  }

  const LISTS = {
    allergies: { title: 'الحساسية', one: 'حساسية', empty: 'لا توجد حساسية مسجّلة.', fields: [['name', 'المسبب', 'مثال: البيض'], ['reaction', 'رد الفعل', 'مثال: طفح جلدي'], ['severity', 'الشدة', null, { mild: 'خفيفة', moderate: 'متوسطة', severe: 'شديدة' }]] },
    illnesses: { title: 'الأمراض', one: 'مرض', empty: 'لا توجد أمراض مسجّلة.', fields: [['name', 'المرض', 'مثال: نزلة برد'], ['start', 'البداية', 'date'], ['end', 'التعافي', 'date'], ['notes', 'ملاحظات', 'اختياري']] },
    meds: { title: 'الأدوية المستمرة', one: 'دواء', empty: 'لا توجد أدوية مستمرة.', fields: [['name', 'الدواء', 'مثال: فيتامين د'], ['dose', 'الجرعة', 'مثال: ١ مل يوميًا'], ['notes', 'ملاحظات', 'اختياري']] },
  };
  function recordView(b, h) {
    const sec = (k) => {
      const L = LISTS[k], items = h[k];
      return '<section class="sec"><div class="sec-h"><h2>' + L.title + '</h2><button class="link" data-ladd="' + k + '">إضافة ' + L.one + '</button></div>' +
        (items.length ? '<div class="rows">' + items.map((x) => '<button class="row" data-ledit="' + k + '" data-id="' + esc(x.id) + '"><span class="grow"><b>' + esc(x.name) + '</b><small>' + lineFor(k, x) + '</small></span>' + icon('edit') + '</button>').join('') + '</div>'
          : '<p class="hint">' + L.empty + '</p>') + '</section>';
    };
    return (h.allergies.some((a) => a.severity === 'severe') ? '<div class="note warn">' + icon('info') + '<span>لدى ' + esc(b.name) + ' حساسية شديدة مسجّلة. أخبروا كل من يرعى ' + g(b, 'الطفل', 'الطفلة') + ' بها، واتبعوا خطة الطوارئ التي وضعها الطبيب.</span></div>' : '') +
      sec('allergies') + sec('illnesses') + sec('meds');
  }
  function lineFor(k, x) {
    if (k === 'allergies') return esc([x.reaction, { mild: 'خفيفة', moderate: 'متوسطة', severe: 'شديدة' }[x.severity]].filter(Boolean).join(' · '));
    if (k === 'illnesses') return esc([x.start ? BT.fmtDate(BT.parseYmd(x.start)) : '', x.end ? 'حتى ' + BT.fmtDate(BT.parseYmd(x.end)) : x.start ? 'مستمر' : '', x.notes].filter(Boolean).join(' · '));
    return esc([x.dose, x.notes].filter(Boolean).join(' · '));
  }

  /* ---------- Emergency ---------- */
  function openSos(b) {
    const items = [
      'صعوبة في التنفس، أو ازرقاق الشفتين أو الوجه',
      'فقدان الوعي، أو نعاس شديد وصعوبة في الإيقاظ، أو عدم الاستجابة',
      'تشنجات',
      'حرارة ٣٨ درجة أو أكثر لرضيع دون ٣ أشهر',
      'علامات جفاف: لا حفاضات مبللة لـ٦ إلى ٨ ساعات، فم جاف، بكاء بلا دموع، يافوخ غائر',
      'تورّم الشفتين أو الوجه أو اللسان بعد طعام أو دواء',
      'طفح لا يختفي عند الضغط عليه بكوب زجاجي',
      'قيء متكرر، أو قيء أخضر أو فيه دم',
      'إصابة في الرأس يتبعها قيء أو نعاس أو تغيّر في السلوك',
      'بلع شيء خطير كبطارية أو مغناطيس أو دواء أو مادة تنظيف',
    ];
    const allergies = rec(b).allergies;
    const body = '<a class="call999" href="tel:999"><span><b>اتصلوا بالإسعاف</b><small>اضغطوا للاتصال، أو اطلبوا الرقم يدويًا</small></span><b class="n" dir="ltr">999</b></a>' +
      '<p class="group-h">اتصلوا فورًا إذا لاحظتم</p><ul class="sos-list">' + items.map((t) => '<li>' + t + '</li>').join('') + '</ul>' +
      '<p class="group-h">معلومات تفيد المسعفين</p><div class="rows">' +
      '<div class="row static"><span class="grow"><b>' + esc(b.name) + '</b><small>' + esc(BT.ageInfo(b).phrase) + (BT.growth.points(b, 'weight').slice(-1)[0] ? ' · آخر وزن ' + BT.dec(BT.growth.points(b, 'weight').slice(-1)[0].value, 2) + ' كغ' : '') + '</small></span></div>' +
      '<div class="row static"><span class="grow"><b>الحساسية</b><small>' + (allergies.length ? esc(allergies.map((a) => a.name).join('، ')) : 'لا توجد حساسية مسجّلة') + '</small></span></div>' +
      '<div class="row static"><span class="grow"><b>الأدوية المستمرة</b><small>' + (rec(b).meds.length ? esc(rec(b).meds.map((m) => m.name + (m.dose ? ' (' + m.dose + ')' : '')).join('، ')) : 'لا توجد') + '</small></span></div></div>' +
      '<p class="hint" style="margin-top:12px">هذه القائمة للتوعية ولا تشمل كل الحالات. إن شعرتم أن ' + esc(b.name) + ' ' + g(b, 'ليس', 'ليست') + ' على ما يرام فلا تترددوا في طلب المساعدة.</p>';
    BT.ui.openLayer(BT.ui.sheet({ id: 'sos', title: 'حالات طارئة', body }));
  }

  /* ---------- Forms ---------- */
  function places(h) { return [...new Set(Object.values(h.vax).map((x) => x && x.place).filter(Boolean))]; }
  function openDose(b, ids) {
    const h = rec(b), all = [].concat(...V().visits.map((v) => v.doses)), doses = ids.map((id) => all.find((d) => d.id === id)).filter(Boolean);
    if (!doses.length) return;
    const visit = V().visits.find((v) => v.doses.includes(doses[0]));
    const cur = doses.length === 1 ? h.vax[doses[0].id] : null;
    const due = dueDate(b, visit.months), def = cur && cur.date ? cur.date : BT.ymd(due > BT.today() ? BT.today() : due);
    const body = '<p class="ms-title">' + (doses.length === 1 ? esc(doses[0].name) : 'تطعيمات ' + ageLabel(visit.months)) + '</p>' +
      '<p class="hint">' + doses.map((d) => esc(d.abbr + ' · ' + d.dose)).join('<br>') + '</p>' +
      '<div class="field"><label for="vx-date">تاريخ الإعطاء</label><input class="input" type="date" id="vx-date" min="' + esc(b.birthDate) + '" max="' + BT.ymd(BT.today()) + '" value="' + esc(def) + '"><span class="err" id="vx-date-err" hidden></span></div>' +
      '<div class="field"><label for="vx-place">المكان <small class="opt">(اختياري)</small></label><input class="input" id="vx-place" list="vx-places" maxlength="60" autocomplete="off" placeholder="مثال: مركز ... الصحي" value="' + esc(cur && cur.place || places(h)[0] || '') + '">' +
      '<datalist id="vx-places">' + places(h).map((p) => '<option value="' + esc(p) + '">').join('') + '</datalist></div>' +
      '<div class="field"><label for="vx-note">ملاحظات <small class="opt">(اختيارية)</small></label><input class="input" id="vx-note" maxlength="140" autocomplete="off" placeholder="مثال: حرارة خفيفة في المساء" value="' + esc(cur && cur.note || '') + '"></div>' +
      (doses.length === 1 && doses[0].optional && !cur ? '<button class="btn soft block" id="vx-skip" style="margin-top:18px">غير مطلوب لطفلي</button>' : '') +
      (cur ? '<button class="btn danger block" id="vx-undo" style="margin-top:18px">' + icon('trash') + 'إلغاء التسجيل</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'vx', title: cur ? 'تعديل التطعيم' : 'تسجيل تطعيم', body, foot: '<button class="btn block" id="vx-save">' + icon('check') + (cur ? 'حفظ' : 'تم التطعيم') + '</button>' }));
    const commit = async (fn, msg) => { try { await save(b, fn); } catch (e) { return; } BT.ui.closeLayer(); BT.ui.toast(msg); BT.ui.render(); };
    $('#vx-save').onclick = () => {
      BT.ui.flash(doses.map((d) => '[data-dose="' + d.id + '"]').join(','));
      const d = $('#vx-date').value, dt = BT.parseYmd(d), err = $('#vx-date-err');
      const bad = !dt ? 'اختاروا التاريخ.' : dt > BT.today() ? 'لا يمكن أن يكون التاريخ في المستقبل.' : d < b.birthDate ? 'التاريخ قبل تاريخ الولادة.' : '';
      if (bad) { err.textContent = bad; err.hidden = false; return; }
      const x = { date: d, place: $('#vx-place').value.trim(), note: $('#vx-note').value.trim() };
      commit((r) => doses.forEach((dz) => { r.vax[dz.id] = { ...x }; }), doses.length > 1 ? 'سُجّلت ' + BT.plural(doses.length, 'dose', true) + '.' : 'سُجّل التطعيم.');
    };
    const sk = $('#vx-skip'); if (sk) sk.onclick = () => commit((r) => { r.vax[doses[0].id] = { skip: true }; }, 'حُدّد كغير مطلوب.');
    const un = $('#vx-undo'); if (un) un.onclick = () => commit((r) => { delete r.vax[doses[0].id]; }, 'أُلغي التسجيل.');
  }

  function openVisit(b, id) {
    const h = rec(b), v = id ? h.visits.find((x) => x.id === id) : null;
    const d = v || { date: BT.ymd(BT.today()), who: (h.visits.slice(-1)[0] || {}).who || '', reason: 'checkup', notes: '' };
    const REASON = { checkup: 'فحص دوري', sick: 'مرض', vaccine: 'تطعيم', other: 'أخرى' };
    const open = h.questions.filter((q) => !q.done);
    const body = '<div class="field"><label for="vi-date">التاريخ</label><input class="input" type="date" id="vi-date" min="' + esc(b.birthDate) + '" max="' + BT.ymd(BT.today()) + '" value="' + esc(d.date) + '"><span class="err" id="vi-date-err" hidden></span></div>' +
      '<div class="field"><label for="vi-who">الطبيب أو المركز الصحي</label><input class="input" id="vi-who" maxlength="60" autocomplete="off" value="' + esc(d.who) + '" placeholder="مثال: د. ... / مركز ... الصحي"></div>' +
      '<div class="field"><span class="lbl">سبب الزيارة</span><div class="seg wrap-seg" role="group">' + Object.keys(REASON).map((k) => '<button type="button" data-vr="' + k + '" aria-pressed="' + (d.reason === k) + '">' + REASON[k] + '</button>').join('') + '</div></div>' +
      '<div class="field"><label for="vi-notes">ملاحظات وتوصيات الطبيب</label><textarea class="input" id="vi-notes" rows="4" maxlength="800">' + esc(d.notes) + '</textarea></div>' +
      (!v && open.length ? '<div class="note" style="margin-top:14px">' + icon('info') + '<span>لديكم ' + BT.plural(open.length, 'question', true) + ' لهذه الزيارة: ' + esc(open.map((q) => q.text).join('؛ ')) + '</span></div>' : '') +
      (v ? '<button class="btn danger block" id="vi-del" style="margin-top:20px">' + icon('trash') + 'حذف الزيارة</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'vi', title: v ? 'تعديل الزيارة' : 'زيارة جديدة', body, foot: '<button class="btn block" id="vi-save">' + icon('check') + 'حفظ</button>' }));
    let reason = d.reason;
    $$('[data-vr]').forEach((x) => (x.onclick = () => { reason = x.dataset.vr; $$('[data-vr]').forEach((y) => y.setAttribute('aria-pressed', y === x)); }));
    $('#vi-save').onclick = async () => {
      const date = $('#vi-date').value, dt = BT.parseYmd(date), err = $('#vi-date-err');
      const bad = !dt ? 'اختاروا التاريخ.' : dt > BT.today() ? 'لا يمكن أن يكون التاريخ في المستقبل.' : date < b.birthDate ? 'التاريخ قبل تاريخ الولادة.' : '';
      if (bad) { err.textContent = bad; err.hidden = false; return; }
      const nv = { id: v ? v.id : BT.uid(), date, who: $('#vi-who').value.trim(), reason, notes: $('#vi-notes').value.trim() };
      try { await save(b, (r) => { r.visits = r.visits.filter((x) => x.id !== nv.id).concat(nv); }); } catch (e) { return; }
      BT.ui.closeLayer(); BT.ui.toast('حُفظت الزيارة.'); BT.ui.render();
    };
    const del = $('#vi-del'); if (del) del.onclick = async () => {
      const ok = await BT.ui.confirmDlg({ title: 'حذف الزيارة؟', text: 'ستُحذف هذه الزيارة وملاحظاتها نهائيًا.', ok: 'حذف', danger: true });
      if (!ok) return;
      try { await save(b, (r) => { r.visits = r.visits.filter((x) => x.id !== v.id); }); } catch (e) { return; }
      BT.ui.toast('حُذفت الزيارة.'); BT.ui.render();
    };
  }

  function openTooth(b, id) {
    const t = TEETH.find((x) => x.id === id), h = rec(b), cur = h.teeth[id];
    const r = ERUPT[t.jaw][t.n];
    const body = '<p class="ms-title">' + toothName(t) + '</p><p class="hint">يظهر عادةً بين ' + num(r[0]) + ' و' + num(r[1]) + ' شهرًا</p>' +
      '<div class="field"><label for="th-date">تاريخ الظهور</label><input class="input" type="date" id="th-date" min="' + esc(b.birthDate) + '" max="' + BT.ymd(BT.today()) + '" value="' + esc(cur || BT.ymd(BT.today())) + '"></div>' +
      (cur ? '<button class="btn danger block" id="th-del" style="margin-top:20px">' + icon('trash') + 'إلغاء التسجيل</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'th', title: 'سن ' + (cur ? 'مسجّل' : 'جديد'), body, foot: '<button class="btn block" id="th-save">' + icon('check') + (cur ? 'حفظ' : 'ظهر السن') + '</button>' }));
    $('#th-save').onclick = async () => {
      const d = $('#th-date').value;
      if (!BT.parseYmd(d) || d < b.birthDate || BT.parseYmd(d) > BT.today()) return;
      try { await save(b, (x) => { x.teeth[id] = d; }); } catch (e) { return; }
      BT.ui.closeLayer(); BT.ui.toast(cur ? 'حُفظ.' : 'مبروك السن الجديد!'); BT.ui.render();
    };
    const del = $('#th-del'); if (del) del.onclick = async () => {
      try { await save(b, (x) => { delete x.teeth[id]; }); } catch (e) { return; }
      BT.ui.closeLayer(); BT.ui.render();
    };
  }

  function openList(b, k, id) {
    const L = LISTS[k], h = rec(b), x = id ? h[k].find((i) => i.id === id) : null, d = x || {};
    const body = L.fields.map(([f, label, ph, opts]) => {
      if (opts) return '<div class="field"><span class="lbl">' + label + '</span><div class="seg wrap-seg" role="group">' + Object.keys(opts).map((o) => '<button type="button" data-lf="' + f + '" data-v="' + o + '" aria-pressed="' + ((d[f] || 'mild') === o) + '">' + opts[o] + '</button>').join('') + '</div></div>';
      if (ph === 'date') return '<div class="field"><label for="lf-' + f + '">' + label + ' <small class="opt">(اختياري)</small></label><input class="input" type="date" id="lf-' + f + '" min="' + esc(b.birthDate) + '" max="' + BT.ymd(BT.today()) + '" value="' + esc(d[f] || '') + '"></div>';
      return '<div class="field"><label for="lf-' + f + '">' + label + '</label><input class="input" id="lf-' + f + '" maxlength="80" autocomplete="off" placeholder="' + esc(ph) + '" value="' + esc(d[f] || '') + '">' + (f === 'name' ? '<span class="err" id="lf-name-err" hidden></span>' : '') + '</div>';
    }).join('') + (x ? '<button class="btn danger block" id="lf-del" style="margin-top:20px">' + icon('trash') + 'حذف</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'lf', title: (x ? 'تعديل: ' : 'إضافة: ') + L.one, body, foot: '<button class="btn block" id="lf-save">' + icon('check') + 'حفظ</button>' }));
    const pick = {};
    $$('[data-lf]').forEach((bt) => (bt.onclick = () => { pick[bt.dataset.lf] = bt.dataset.v; $$('[data-lf="' + bt.dataset.lf + '"]').forEach((y) => y.setAttribute('aria-pressed', y === bt)); }));
    $('#lf-save').onclick = async () => {
      const item = { id: x ? x.id : BT.uid() };
      L.fields.forEach(([f, , ph, opts]) => { item[f] = opts ? pick[f] || d[f] || 'mild' : ($('#lf-' + f).value || '').trim(); });
      if (!item.name) { const e = $('#lf-name-err'); e.textContent = 'هذا الحقل مطلوب.'; e.hidden = false; $('#lf-name').focus(); return; }
      if (item.start && item.end && item.end < item.start) { BT.ui.toast('تاريخ التعافي قبل البداية.'); return; }
      try { await save(b, (r) => { r[k] = r[k].filter((i) => i.id !== item.id).concat(item); }); } catch (e) { return; }
      BT.ui.closeLayer(); BT.ui.toast('حُفظ.'); BT.ui.render();
    };
    const del = $('#lf-del'); if (del) del.onclick = async () => {
      const ok = await BT.ui.confirmDlg({ title: 'حذف؟', text: 'سيُحذف هذا الإدخال نهائيًا.', ok: 'حذف', danger: true });
      if (!ok) return;
      try { await save(b, (r) => { r[k] = r[k].filter((i) => i.id !== x.id); }); } catch (e) { return; }
      BT.ui.render();
    };
  }

  function mount(b) {
    $('#h-sos').onclick = () => openSos(b);
    $$('[data-hsec]').forEach((x) => (x.onclick = () => { vui.sec = x.dataset.hsec; BT.ui.render(); }));
    $$('[data-visit-key]').forEach((x) => (x.ontoggle = () => { vui.open[x.dataset.visitKey] = x.open; }));
    $$('[data-dose]').forEach((x) => (x.onclick = () => openDose(b, [x.dataset.dose])));
    $$('[data-vall]').forEach((x) => (x.onclick = () => { const v = V().visits.find((y) => y.key === x.dataset.vall), h = rec(b); openDose(b, v.doses.filter((d) => !h.vax[d.id] && !d.optional).map((d) => d.id)); }));
    const qf = $('#q-form'); if (qf) qf.onsubmit = async (e) => {
      e.preventDefault();
      const t = $('#q-text').value.trim(); if (!t) return;
      try { await save(b, (r) => { r.questions.push({ id: BT.uid(), text: t, done: false }); }); } catch (er) { return; }
      BT.ui.render(); const n = $('#q-text'); if (n) n.focus();
    };
    $$('[data-qtoggle]').forEach((x) => (x.onclick = async () => { try { await save(b, (r) => { const q = r.questions.find((y) => y.id === x.dataset.qtoggle); if (q) q.done = !q.done; }); } catch (e) { return; } BT.ui.render(); }));
    $$('[data-qdel]').forEach((x) => (x.onclick = async () => { try { await save(b, (r) => { r.questions = r.questions.filter((y) => y.id !== x.dataset.qdel); }); } catch (e) { return; } BT.ui.render(); }));
    const va = $('#v-add'); if (va) va.onclick = () => openVisit(b);
    $$('[data-visit]').forEach((x) => (x.onclick = () => openVisit(b, x.dataset.visit)));
    $$('[data-tooth]').forEach((x) => {
      x.onclick = () => openTooth(b, x.dataset.tooth);
      x.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTooth(b, x.dataset.tooth); } };
    });
    $$('[data-ladd]').forEach((x) => (x.onclick = () => openList(b, x.dataset.ladd)));
    $$('[data-ledit]').forEach((x) => (x.onclick = () => openList(b, x.dataset.ledit, x.dataset.id)));
  }

  /* ---------- Home card ---------- */
  function homeCard(b) {
    const nd = nextDue(b);
    if (!nd) return '';
    const cls = STATUS[nd.s][1], lbl = statusText(nd.s, nd.date), h = rec(b), must = nd.v.doses.filter((d) => !d.optional), hot = nd.s === 'due' || nd.s === 'late';
    return '<section class="sec" aria-labelledby="vh-h"><div class="sec-h"><h2 id="vh-h">التطعيم القادم</h2><a class="link" href="#health">الجدول</a></div>' +
      '<a class="mrow" href="#health">' + BT.moon.mini(must.filter((d) => h.vax[d.id]).length / must.length, hot ? 'due' : '') + '<span class="grow"><b>' + ageLabel(nd.v.months) + '</b>' +
      '<small>' + (hot ? '<span class="st ' + cls + '">' + lbl + '</span> · ' : '') + esc(BT.fmtDate(nd.date)) + '، ' + whenNw(nd.date) + '</small><small><bdi dir="ltr">' + must.filter((d) => !h.vax[d.id]).map((d) => esc(d.abbr)).join('\u00a0· ') + '</bdi></small></span>' + icon('chevron') + '</a></section>';
  }

  async function removeBaby(id) {
    const h = st().health.find((x) => x.babyId === id);
    if (h) { try { await BT.store.remove('health', h.id); } catch (e) { /* continue */ } }
    st().health = st().health.filter((x) => x.babyId !== id);
  }

  BT.health = { view, mount, homeCard, removeBaby, nextDue, TEETH, ERUPT, visitStatus };
})(window.BT);
