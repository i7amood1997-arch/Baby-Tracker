/* نَمَا — Stage 1: app shell, onboarding, baby profiles, home, settings. */
(function (BT) {
  'use strict';
  const { esc, num, dec, icon, avatar, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---------- State ---------- */
  const DEFAULTS = { id: 'settings', digits: 'latn', hijri: true, theme: 'auto', activeBabyId: null };
  const state = BT.state = { babies: [], growth: [], days: [], timers: [], milestones: [], health: [], journal: [], reminders: [], settings: { ...DEFAULTS } };
  const ui = { tab: 'home', draft: null, step: 0, editingId: null, welcome: false };
  const TABS = ['home', 'log', 'patterns', 'growth', 'expect', 'health', 'journal', 'reminders', 'report'];
  const NAV_OF = { patterns: 'log', journal: 'home', reminders: 'home', report: 'health' };

  const active = () => state.babies.find((b) => b.id === state.settings.activeBabyId) || state.babies[0] || null;
  const sortBabies = () => state.babies.sort((a, b) => (a.birthDate < b.birthDate ? 1 : -1)); // youngest first

  async function saveSettings(patch) {
    Object.assign(state.settings, patch);
    applyTheme();
    try { await BT.store.put('meta', state.settings); } catch (e) { /* toast already shown */ }
  }

  /* ---------- Theme: "auto" leaves the viewer's own theme in charge ---------- */
  const root = document.documentElement;
  const viewerTheme = root.getAttribute('data-theme');
  function applyTheme() {
    const t = state.settings.theme;
    if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t);
    else if (viewerTheme) root.setAttribute('data-theme', viewerTheme);
    else root.removeAttribute('data-theme');
  }

  /* ---------- Toast ---------- */
  let toastT;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    BT.fixDigits(el);
    el.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => el.classList.remove('show'), 2800);
  }
  BT.store.onError((e) => {
    toast(e && e.code === 'quota_exceeded' ? 'المساحة المتاحة ممتلئة، لم يُحفظ التغيير.' : 'تعذّر الحفظ. حاولوا مرة أخرى.');
  });

  /* ---------- Layer: bottom sheets and dialogs ---------- */
  const layer = () => $('#layer');
  let lastFocus = null, onClose = null;
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Which sheet is showing: re-rendering the same sheet (a form step, a validation
  // message) swaps its content in place instead of replaying the entrance.
  const layerKey = (root) => { const s = root.querySelector('.sheet, .dialog'); return s ? (s.getAttribute('aria-labelledby') || s.className) : ''; };
  function openLayer(html, opts = {}) {
    const L = layer(), wasOpen = L.classList.contains('open'), oldKey = wasOpen ? layerKey(L) : '';
    if (!wasOpen) lastFocus = document.activeElement;
    onClose = opts.onClose || null;
    L.innerHTML = '<div class="scrim" data-close></div>' + html;
    L.classList.add('open');
    L.classList.toggle('swap', wasOpen && oldKey === layerKey(L));
    L.classList.toggle('stacked', wasOpen && oldKey !== layerKey(L));
    BT.fixDigits(L);
    syncSegs(L);
    dragToDismiss(L);
    document.body.style.overflow = 'hidden';
    const box = L.querySelector('.sheet, .dialog');
    if (box) box.setAttribute('tabindex', '-1');
    const f = L.querySelector('[autofocus]') || box;
    if (f && !opts.noFocus) setTimeout(() => f.focus({ preventScroll: true }), 30);
  }
  function closeLayer() {
    const L = layer();
    if (!L.classList.contains('open')) return;
    // A detached copy plays the exit so callers can open the next sheet right away
    if (!reduced() && L.firstChild) {
      const ghost = L.cloneNode(true);
      ghost.id = 'layer-ghost'; ghost.className = ''; ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
      ghost.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
      const old = document.getElementById('layer-ghost'); if (old) old.remove();
      document.body.appendChild(ghost);
      const sh = ghost.querySelector('.sheet');
      requestAnimationFrame(() => {
        ghost.classList.add('go');
        if (sh && sh.style.transform) { sh.style.transition = 'transform 220ms cubic-bezier(.4, 0, 1, 1)'; sh.style.transform = 'translateY(102%)'; }
      });
      setTimeout(() => ghost.remove(), 320);
    }
    L.classList.remove('open', 'swap', 'stacked');
    L.innerHTML = '';
    document.body.style.overflow = '';
    const cb = onClose; onClose = null;
    if (cb) cb();
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  function sheet({ id, title, body, foot = '', top = '' }) {
    return '<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="' + id + '-t">' +
      '<div class="sheet-top"><div class="grab"></div><div class="sheet-h"><h2 id="' + id + '-t">' + title + '</h2>' +
      '<button class="icon-btn" data-close aria-label="إغلاق">' + icon('close') + '</button></div></div>' +
      top + '<div class="sheet-b">' + body + '</div>' + (foot ? '<div class="sheet-f">' + foot + '</div>' : '') + '</div>';
  }
  // Built-in confirm (the browser's confirm() is blocked when embedded)
  function confirmDlg({ title, text, ok, danger }) {
    return new Promise((resolve) => {
      let answered = false;
      openLayer('<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t">' +
        '<h2 id="dlg-t">' + title + '</h2><p>' + text + '</p>' +
        '<div class="btn-row"><button class="btn ' + (danger ? 'danger' : '') + '" id="dlg-ok">' + ok + '</button>' +
        '<button class="btn soft" data-close id="dlg-no" autofocus>إلغاء</button></div></div>',
        { onClose: () => { if (!answered) resolve(false); } });
      $('#dlg-ok').onclick = () => { answered = true; closeLayer(); resolve(true); };
    });
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeLayer(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && layer().classList.contains('open')) { e.preventDefault(); closeLayer(); }
    if (e.key === 'Tab' && layer().classList.contains('open')) { // keep focus inside the open layer
      const f = $$('button,input,select,a[href],label[tabindex]', layer()).filter((x) => !x.disabled && x.offsetParent);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- Shared pieces ---------- */
  const brandMark = '<img class="brand-ic" src="icons/icon-192.png" alt="" width="28" height="28">';

  function topBar(b) {
    return '<div class="bar">' +
      '<div class="brand">' + brandMark + '<span>نَمَا</span></div>' +
      (b ? '<button class="chip" id="switch" aria-label="تبديل الطفل، الحالي: ' + esc(b.name) + '"><span class="av">' + avatar(b) + '</span><span>' + esc(b.name) + '</span>' + icon('swap') + '</button>' : '') +
      '<button class="icon-btn" id="open-settings" aria-label="الإعدادات">' + icon('settings') + '</button></div>';
  }

  const disclaimer = '<p class="disclaimer">' + icon('info') +
    '<span>نَمَا دليل يساعد الوالدين على المتابعة، ولا يغني عن استشارة طبيب الأطفال. في الحالات الطارئة اتصلوا بالرقم <b dir="ltr">' + '999' + '</b>.</span></p>';

  /* ---------- Home ---------- */
  function ring(p) {
    const r = 46, c = 2 * Math.PI * r;
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-track" cx="50" cy="50" r="' + r + '" fill="none" stroke-width="5"/>' +
      '<circle class="ring-fill" cx="50" cy="50" r="' + r + '" fill="none" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + c.toFixed(1) +
      '" stroke-dashoffset="' + (c * (1 - p)).toFixed(1) + '" transform="rotate(-90 50 50)"/></svg>';
  }

  function nextLine(b, a) {
    const verb = g(b, 'يُكمل', 'تُكمل');
    const what = a.nextMonth === 1 ? g(b, 'شهره الأول', 'شهرها الأول')
      : a.nextMonth === 12 ? g(b, 'عامه الأول', 'عامها الأول')
      : a.nextMonth < 24 ? BT.plural(a.nextMonth, 'month', true)
      : (a.nextMonth % 12 === 0 ? '' : BT.plural(Math.floor(a.nextMonth / 12), 'year') + ' و') + (a.nextMonth % 12 === 0
          ? BT.plural(a.nextMonth / 12, 'year', true) : BT.plural(a.nextMonth % 12, 'month'));
    if (a.daysToNext <= 0) return verb + ' اليوم ' + what;
    return verb + ' ' + what + ' بعد ' + BT.plural(a.daysToNext, 'day', true);
  }

  function homeView(b) {
    const a = BT.ageInfo(b);
    const nw = (t) => '<span class="nw">' + esc(t) + '</span>'; // keep each date or time on one line
    const born = nw(BT.fmtDate(a.birth)) + (state.settings.hijri ? ' · ' + nw(BT.fmtHijri(a.birth)) : '');
    const time = b.birthTime ? ' · ' + nw(BT.fmtTime(b.birthTime)) : '';
    const corrected = a.useCorrected
      ? '<div class="wrap"><div class="corrected">' + icon('sparkle') + '<div><small>العمر المصحَّح (' + g(b, 'وُلد', 'وُلدت') + ' في الأسبوع ' + num(b.gaWeeks) + ')</small>' +
        '<b>' + esc(a.correctedPhrase) + '</b><small>نعتمده لمتابعة النمو والتطور حتى عمر سنتين.</small></div></div></div>'
      : '';
    const asleep = BT.log.timerOf(b, 'sleep');
    const quick = [['bottle', BT.ageInfo(b).months >= 12 ? 'وجبة' : 'رضاعة', 'q-feed'], ['moon', asleep ? g(b, 'استيقظ', 'استيقظت') : 'نوم', 'q-sleep'], ['drop', 'حفاض', 'q-diaper'], ['ruler', 'قياس', 'q-measure']];
    const facts = [
      ['الوزن', b.weight, 'كغ', 2], ['الطول', b.length, 'سم', 1], ['محيط الرأس', b.head, 'سم', 1],
    ];
    return '' +
      '<header class="band"><div class="wrap">' + topBar(b) +
      '<div class="hero"><div class="ring">' + ring(a.monthProgress) + '<div class="av">' + avatar(b) + '</div></div>' +
      '<div><p class="age-label">عمر ' + esc(b.name) + ' اليوم</p>' +
      '<h1 class="age">' + esc(a.phrase) + '</h1>' +
      '<p class="born">' + g(b, 'وُلد', 'وُلدت') + ' في ' + born + time + '</p>' +
      '<p class="next">' + icon('sparkle') + esc(nextLine(b, a)) + '</p>' +
      (b.demo ? '<br><span class="demo-tag">بيانات تجريبية</span>' : '') + '</div></div>' +
      '</div></header>' + corrected +
      '<main class="wrap">' + BT.extras.homeBanner(b) +
      '<section class="sec" aria-labelledby="q-h"><div class="sec-h"><h2 id="q-h">سجّل بسرعة</h2><small>بلمسة واحدة</small></div>' +
      '<div class="quick">' + quick.map(([i, t, id]) => '<button class="q' + (id === 'q-sleep' && asleep ? ' live' : '') + '" id="' + id + '"><span class="qi ' + ({ 'q-feed': 'feed', 'q-sleep': 'sleep', 'q-diaper': 'diaper', 'q-measure': 'other' })[id] + '">' + icon(i) + '</span>' + t + '</button>').join('') + '</div></section>' +
      '<div class="home-grid">' +
      '<section class="sec" aria-labelledby="t-h"><div class="sec-h"><h2 id="t-h">اليوم</h2><small>' + esc(BT.fmtDate(a.now)) + '</small></div>' +
      BT.log.homeToday(b) + '</section>' +
      BT.expect.homeCard(b) +
      BT.journal.homeCard(b) +
      '</div>' +
      BT.health.homeCard(b) +
      BT.growth.homeCard(b) +
      '<section class="sec" aria-labelledby="b-h"><div class="sec-h"><h2 id="b-h">عند الولادة</h2>' +
      '<button class="btn ghost" style="min-height:40px;padding:0 14px;font-size:15px" id="edit-active">' + icon('edit') + 'تعديل</button></div>' +
      '<div class="facts">' +
      facts.map(([l, v, u, p]) => '<div class="fact"><small>' + l + '</small><b>' + (v ? dec(v, p) + '<span>' + u + '</span>' : '<span style="margin:0">لم يُسجَّل</span>') + '</b></div>').join('') +
      '<div class="fact"><small>مدة الحمل</small><b>' + num(b.gaWeeks || 40) + '<span>' + (BT.isPreterm(b) ? 'أسبوعًا · مبكّر' : 'أسبوعًا') + '</span></b></div>' +
      '</div></section>' +
      disclaimer + '</main>';
  }



  /* ---------- Welcome (first run) ---------- */
  function welcomeView() {
    return '<section class="welcome"><div class="art">' + welcomeArt() + '</div>' +
      '<div class="txt"><div><h1>أهلًا بكم في نَمَا</h1>' +
      '<p>رفيقكم في متابعة نمو طفلكم يومًا بيوم: قياساته، وعاداته، وما يمكن توقّعه في كل مرحلة، بلغة واضحة ومطمئنة.</p>' +
      '<button class="btn" id="start">' + icon('plus') + 'أضيفوا طفلكم</button>' +
      '<button class="btn ghost" id="try-demo">جرّبوا ببيانات تجريبية</button></div></div></section>';
  }
  // Illustration made with Magnific (transparent, so it sits on the band in both themes)
  const welcomeArt = () => '<img src="img/welcome.webp" alt="رضيع نائم على هلال بين النجوم" width="900" height="900" decoding="async">';


  /* ---------- Baby form (add / edit), three steps ---------- */
  const STEPS = ['عن الطفل', 'الولادة', 'القياسات عند الولادة'];
  const emptyDraft = () => ({ name: '', sex: '', birthDate: '', birthTime: '', gaWeeks: 40, weight: '', length: '', head: '', photo: '' });

  function openBabyForm(id, restore) {
    ui.editingId = id || null;
    const b = id && state.babies.find((x) => x.id === id);
    ui.draft = restore ? restore.draft : b ? {
      name: b.name, sex: b.sex, birthDate: b.birthDate, birthTime: b.birthTime || '', gaWeeks: b.gaWeeks || 40,
      weight: b.weight ?? '', length: b.length ?? '', head: b.head ?? '', photo: b.photo || '',
    } : emptyDraft();
    ui.step = restore ? restore.step : 0;
    renderForm();
  }

  function renderForm(errors = {}) {
    const d = ui.draft, s = ui.step, edit = !!ui.editingId;
    const err = (k) => (errors[k] ? '<span class="err" id="' + k + '-err">' + errors[k] + '</span>' : '');
    const inv = (k) => (errors[k] ? ' aria-invalid="true" aria-describedby="' + k + '-err"' : '');
    const he = d.sex === 'f' ? 'ها' : 'ه';
    let body = '';
    if (s === 0) {
      body = '<div class="field"><span class="lbl">الصورة <small style="color:var(--muted);font-weight:400">(اختيارية)</small></span>' +
        '<div class="photo"><div class="av">' + avatar({ sex: d.sex, photo: d.photo }) + '</div>' +
        '<div class="btn-row" style="flex:1"><label class="btn soft" for="f-photo" tabindex="0">' + icon('camera') + (d.photo ? 'تغيير الصورة' : 'إضافة صورة') + '</label>' +
        (d.photo ? '<button class="btn soft" id="f-photo-rm" type="button">إزالة</button>' : '') + '</div>' +
        '<input type="file" id="f-photo" accept="image/*" class="sr"></div></div>' +
        '<div class="field"><label for="f-name">الاسم</label><input class="input" id="f-name" autocomplete="off" maxlength="40" value="' + esc(d.name) + '" placeholder="مثال: نورة"' + inv('name') + '>' + err('name') + '</div>' +
        '<div class="field"><span class="lbl" id="sex-l">الجنس</span><div class="seg" role="group" aria-labelledby="sex-l"' + inv('sex') + '>' +
        '<button type="button" data-sex="m" aria-pressed="' + (d.sex === 'm') + '">ولد</button><button type="button" data-sex="f" aria-pressed="' + (d.sex === 'f') + '">بنت</button></div>' +
        '<span class="hint">نستخدمه لمنحنيات النمو الخاصة بالأولاد أو البنات، ولصياغة العبارات.</span>' + err('sex') + '</div>';
    } else if (s === 1) {
      const opts = []; for (let w = 24; w <= 42; w++) opts.push('<option value="' + w + '"' + (+d.gaWeeks === w ? ' selected' : '') + '>' + num(w) + ' أسبوعًا' + (w === 40 ? ' (في الموعد)' : w < 37 ? ' · مبكّر' : '') + '</option>');
      body = '<div class="grid2"><div class="field"><label for="f-date">تاريخ الولادة</label><input class="input" type="date" id="f-date" max="' + BT.ymd(BT.today()) + '" value="' + esc(d.birthDate) + '"' + inv('birthDate') + '>' + err('birthDate') + '</div>' +
        '<div class="field"><label for="f-time">الوقت <small style="color:var(--muted);font-weight:400">(اختياري)</small></label><input class="input" type="time" id="f-time" value="' + esc(d.birthTime) + '"></div></div>' +
        '<div class="field"><label for="f-ga">مدة الحمل عند الولادة</label><select class="input" id="f-ga">' + opts.join('') + '</select>' +
        '<span class="hint">إن لم تكونوا متأكدين، اتركوها ٤٠ أسبوعًا.</span></div>' +
        (+d.gaWeeks < BT.PRETERM ? '<div class="note sage" style="margin-top:16px">' + icon('sparkle') + '<span>' + g({ sex: d.sex }, 'وُلد', 'وُلدت') + ' قبل الموعد بـ' + num(40 - d.gaWeeks) + ' ' + (40 - d.gaWeeks <= 10 ? 'أسابيع' : 'أسبوعًا') +
          '. سنستخدم العمر المصحَّح لمتابعة نمو' + he + ' وتطوّر' + he + ' حتى عمر سنتين، وهذا ما يوصي به أطباء الأطفال.</span></div>' : '');
    } else {
      body = '<p class="hint" style="color:var(--muted);margin-top:8px">تجدونها في بطاقة الخروج من المستشفى أو في كتيّب صحة الطفل. كلها اختيارية ويمكن إضافتها لاحقًا.</p>' +
        '<div class="field"><label for="f-w">الوزن</label><div class="unit"><input class="input" id="f-w" inputmode="decimal" placeholder="3.2" value="' + esc(d.weight) + '"' + inv('weight') + '><span>كغ</span></div>' + err('weight') + '</div>' +
        '<div class="grid2"><div class="field"><label for="f-l">الطول</label><div class="unit"><input class="input" id="f-l" inputmode="decimal" placeholder="50" value="' + esc(d.length) + '"' + inv('length') + '><span>سم</span></div>' + err('length') + '</div>' +
        '<div class="field"><label for="f-h">محيط الرأس</label><div class="unit"><input class="input" id="f-h" inputmode="decimal" placeholder="34.5" value="' + esc(d.head) + '"' + inv('head') + '><span>سم</span></div>' + err('head') + '</div></div>' +
        (edit ? '<button class="btn danger block" style="margin-top:28px" id="f-del" type="button">' + icon('trash') + 'حذف ملف ' + esc(d.name || 'الطفل') + '</button>' : '');
    }
    const foot = '<div class="btn-row">' +
      (s > 0 ? '<button class="btn soft" id="f-prev" type="button">' + icon('back') + 'السابق</button>' : '') +
      '<button class="btn" id="f-next" type="button">' + (s < 2 ? 'التالي' + icon('chevron') : icon('check') + (edit ? 'حفظ التغييرات' : 'حفظ')) + '</button></div>';
    const top = '<div class="steps" aria-label="الخطوة ' + num(s + 1) + ' من ' + num(3) + '">' + STEPS.map((_, i) => '<i class="' + (i <= s ? 'on' : '') + '"></i>').join('') + '</div>' +
      '<p style="padding:0 20px;color:var(--muted);font-size:14px">' + num(s + 1) + ' من ' + num(3) + ' · ' + STEPS[s] + '</p>';
    openLayer(sheet({ id: 'bf', title: edit ? 'تعديل الملف' : 'طفل جديد', top, body, foot }), {
      noFocus: Object.keys(errors).length > 0,
      onClose: () => { ui.draft = null; ui.editingId = null; snapshot(); },
    });
    bindForm();
    const firstErr = layer().querySelector('[aria-invalid=true]');
    if (firstErr) firstErr.focus();
    snapshot();
  }

  function readForm() {
    const d = ui.draft, v = (id) => { const el = $('#' + id); return el ? el.value : undefined; };
    if (ui.step === 0) d.name = (v('f-name') ?? d.name).trim();
    if (ui.step === 1) { d.birthDate = v('f-date') ?? d.birthDate; d.birthTime = v('f-time') ?? d.birthTime; d.gaWeeks = +(v('f-ga') ?? d.gaWeeks); }
    if (ui.step === 2) { d.weight = (v('f-w') ?? d.weight).trim(); d.length = (v('f-l') ?? d.length).trim(); d.head = (v('f-h') ?? d.head).trim(); }
  }
  // Accept Arabic-Indic digits and the Arabic decimal comma in number fields
  const toNum = (s) => {
    const t = String(s).replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[٫,]/g, '.').trim();
    return t === '' ? null : Number(t);
  };
  function validate() {
    const d = ui.draft, e = {};
    if (ui.step === 0) {
      if (!d.name) e.name = 'اكتبوا اسم الطفل.';
      if (!d.sex) e.sex = 'اختاروا ولد أو بنت.';
    } else if (ui.step === 1) {
      const bd = BT.parseYmd(d.birthDate);
      if (!bd) e.birthDate = 'اختاروا تاريخ الولادة.';
      else if (bd > BT.today()) e.birthDate = 'لا يمكن أن يكون التاريخ في المستقبل.';
      else if (BT.diff(bd, BT.today()).months >= 72) e.birthDate = 'التطبيق مصمَّم للأطفال حتى عمر ٣ سنوات تقريبًا.';
    } else {
      const chk = (k, lo, hi, label) => {
        const n = toNum(d[k]);
        if (n === null) return;
        if (!isFinite(n)) e[k] = 'اكتبوا رقمًا فقط.';
        else if (n < lo || n > hi) e[k] = label + ' بين ' + num(lo) + ' و' + num(hi) + '.';
      };
      chk('weight', 0.3, 7, 'الوزن المعتاد عند الولادة');
      chk('length', 25, 65, 'الطول المعتاد عند الولادة');
      chk('head', 18, 45, 'محيط الرأس المعتاد عند الولادة');
    }
    return e;
  }

  function bindForm() {
    const L = layer();
    $$('[data-sex]', L).forEach((bt) => (bt.onclick = () => { readForm(); ui.draft.sex = bt.dataset.sex; renderForm(); $('[data-sex="' + ui.draft.sex + '"]').focus(); }));
    const ga = $('#f-ga'); if (ga) ga.onchange = () => { readForm(); renderForm(); $('#f-ga').focus(); };
    $$('input,select', L).forEach((el) => el.addEventListener('input', () => { readForm(); snapshot(); }));
    const pl = $('label[for=f-photo]');
    if (pl) pl.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#f-photo').click(); } };
    const ph = $('#f-photo');
    if (ph) ph.onchange = async () => {
      const f = ph.files && ph.files[0];
      if (!f) return;
      readForm();
      try { ui.draft.photo = await shrinkPhoto(f, 320); renderForm(); }
      catch (e) { toast('تعذّر فتح الصورة. جرّبوا صورة أخرى.'); }
    };
    const rm = $('#f-photo-rm'); if (rm) rm.onclick = () => { readForm(); ui.draft.photo = ''; renderForm(); };
    const prev = $('#f-prev'); if (prev) prev.onclick = () => { readForm(); ui.step--; renderForm(); };
    $('#f-next').onclick = async () => {
      readForm();
      const e = validate();
      if (Object.keys(e).length) return renderForm(e);
      if (ui.step < 2) { ui.step++; return renderForm(); }
      await saveBaby();
    };
    const del = $('#f-del'); if (del) del.onclick = () => deleteBaby(ui.editingId);
    L.querySelectorAll('input.input').forEach((el) => el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); $('#f-next').click(); } }));
  }

  // Crop to a centred square and shrink to 320px JPEG (~20–40 KB) so profiles stay light.
  // Shrink a photo to a JPEG data URL: a centred square of `out` px, or (keep=true) the whole
  // picture with its longer side at most `out` px.
  function shrinkPhoto(file, out = 320, keep = false) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const w = img.naturalWidth, h = img.naturalHeight, c = document.createElement('canvas');
        if (keep) {
          const k = Math.min(1, out / Math.max(w, h));
          c.width = Math.round(w * k); c.height = Math.round(h * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        } else {
          const s = Math.min(w, h); c.width = c.height = out;
          c.getContext('2d').drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, out, out);
        }
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('img')); };
      img.src = url;
    });
  }

  async function saveBaby() {
    const d = ui.draft, old = ui.editingId && state.babies.find((x) => x.id === ui.editingId);
    const rec = {
      ...(old || {}),
      id: old ? old.id : BT.uid(), name: d.name, sex: d.sex, birthDate: d.birthDate, birthTime: d.birthTime || '',
      gaWeeks: +d.gaWeeks || 40, weight: toNum(d.weight), length: toNum(d.length), head: toNum(d.head),
      photo: d.photo || '', demo: old ? !!old.demo : false, createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    };
    const btn = $('#f-next'); btn.disabled = true;
    try { await BT.store.put('babies', rec); }
    catch (e) { btn.disabled = false; return; }
    if (old) Object.assign(old, rec); else state.babies.push(rec);
    sortBabies();
    ui.draft = null;
    closeLayer();
    await saveSettings({ activeBabyId: rec.id });
    ui.welcome = false;
    toast(old ? 'حُفظت التغييرات.' : 'أهلًا ' + rec.name + '! أُضيف الملف.');
    go('home');
  }

  async function deleteBaby(id) {
    const b = state.babies.find((x) => x.id === id);
    if (!b) return;
    const ok = await confirmDlg({ title: 'حذف ملف ' + esc(b.name) + '؟', text: 'سيُحذف الملف وكل ما سُجّل له نهائيًا من هذا الحساب، ولا يمكن التراجع.', ok: 'حذف نهائيًا', danger: true });
    if (!ok) return;
    try { await BT.store.remove('babies', id); } catch (e) { return; }
    state.babies = state.babies.filter((x) => x.id !== id);
    for (const r of state.growth.filter((g) => g.babyId === id)) { try { await BT.store.remove('growth', r.id); } catch (e) { /* keep going */ } }
    state.growth = state.growth.filter((g) => g.babyId !== id);
    await BT.log.removeBaby(id);
    await BT.expect.removeBaby(id);
    await BT.health.removeBaby(id);
    await BT.journal.removeBaby(id);
    await BT.extras.removeBaby(id);
    if (state.settings.activeBabyId === id) await saveSettings({ activeBabyId: state.babies[0] ? state.babies[0].id : null });
    toast('حُذف ملف ' + b.name + '.');
    render();
  }

  /* ---------- Switcher ---------- */
  function openSwitcher() {
    const cur = active();
    const rows = state.babies.map((b) => '<button class="row" data-pick="' + esc(b.id) + '"' + (b === cur ? ' aria-current="true"' : '') + '><span class="av">' + avatar(b) + '</span>' +
      '<span class="grow"><b>' + esc(b.name) + '</b><small>' + esc(BT.ageInfo(b).phrase) + (b.demo ? ' · تجريبي' : '') + '</small></span>' +
      (b === cur ? '<span style="color:var(--accent)">' + icon('check') + '</span>' : '') + '</button>').join('');
    openLayer(sheet({ id: 'sw', title: 'أطفالي', body: '<div class="rows">' + rows + '</div>',
      foot: '<button class="btn block" id="sw-add">' + icon('plus') + 'إضافة طفل</button>' }));
    $$('[data-pick]', layer()).forEach((r) => (r.onclick = async () => { closeLayer(); await saveSettings({ activeBabyId: r.dataset.pick }); render(); }));
    $('#sw-add').onclick = () => { closeLayer(); openBabyForm(); };
  }

  /* ---------- Settings ---------- */
  const WHERE = {
    cloud: 'تُحفظ بياناتكم في حسابكم بشكل خاص، ولا يراها غيركم، وتظهر لكم على أي جهاز.',
    device: 'تُحفظ بياناتكم على هذا الجهاز وفي هذا المتصفح فقط.',
    local: 'تُحفظ بياناتكم على هذا الجهاز وفي هذا المتصفح فقط.',
    memory: 'لا يسمح هذا المتصفح بالحفظ حاليًا، لذلك ستُفقد البيانات عند إغلاق الصفحة.',
  };
  function openSettings() {
    const s = state.settings, hasDemo = state.babies.some((b) => b.demo);
    const segBtn = (key, val, label) => '<button type="button" data-set="' + key + '" data-val="' + val + '" aria-pressed="' + (s[key] === val) + '">' + label + '</button>';
    const body =
      '<p class="group-h">الأطفال</p><div class="rows">' +
      state.babies.map((b) => '<button class="row" data-edit="' + esc(b.id) + '"><span class="av">' + avatar(b) + '</span><span class="grow"><b>' + esc(b.name) + '</b><small>' +
        esc(BT.fmtDate(BT.parseYmd(b.birthDate))) + (b.demo ? ' · تجريبي' : '') + '</small></span>' + icon('edit') + '</button>').join('') +
      '<button class="row" id="st-add"><span class="av" style="display:grid;place-items:center;color:var(--accent)">' + icon('plus') + '</span><span class="grow"><b>إضافة طفل</b></span></button></div>' +

      '<p class="group-h">العرض</p><div class="rows">' +
      '<div class="row static"><span class="grow"><b>شكل الأرقام</b></span><div class="seg" style="width:150px">' + segBtn('digits', 'latn', '<span data-keep-digits>123</span>') + segBtn('digits', 'arab', '<span data-keep-digits>١٢٣</span>') + '</div></div>' +
      '<label class="row" for="st-hijri"><span class="grow"><b>التاريخ الهجري</b><small>يظهر بجانب التاريخ الميلادي</small></span><input type="checkbox" class="switch" id="st-hijri"' + (s.hijri ? ' checked' : '') + '></label>' +
      '<div class="row static" style="flex-wrap:wrap"><span class="grow"><b>المظهر</b></span><div class="seg" style="flex:1 1 220px">' + segBtn('theme', 'auto', 'تلقائي') + segBtn('theme', 'light', 'فاتح') + segBtn('theme', 'dark', 'داكن') + '</div></div></div>' +

      '<p class="group-h">المزيد</p><div class="rows">' +
      '<a class="row" href="#reminders" data-close>' + icon('clock') + '<span class="grow"><b>التذكيرات</b><small>الرضعة القادمة، التطعيمات، والمواعيد</small></span>' + icon('chevron') + '</a>' +
      '<a class="row" href="#journal" data-close>' + icon('sparkle') + '<span class="grow"><b>الذكريات</b><small>اللحظات الأولى بالصور</small></span>' + icon('chevron') + '</a>' +
      '<a class="row" href="#report" data-close>' + icon('log') + '<span class="grow"><b>تقرير للطبيب</b><small>ملخص قابل للطباعة والمشاركة</small></span>' + icon('chevron') + '</a>' +
      '<button class="row" id="st-install">' + icon('plus') + '<span class="grow"><b>إضافة إلى الشاشة الرئيسية</b><small>استخدموا نَمَا كتطبيق على الهاتف</small></span>' + icon('chevron') + '</button></div>' +

      '<p class="group-h">البيانات</p><div class="rows">' +
      '<div class="row static"><span class="grow"><small style="font-size:15px;color:var(--ink)">' + WHERE[BT.store.kind] + '</small></span></div>' +
      '<button class="row" id="st-export">' + icon('check') + '<span class="grow"><b>حفظ نسخة احتياطية</b><small>ملف يحتوي على كل بياناتكم</small></span></button>' +
      '<label class="row" for="st-import" tabindex="0">' + icon('swap') + '<span class="grow"><b>استعادة من نسخة احتياطية</b><small>تستبدل كل البيانات الحالية</small></span></label><input type="file" id="st-import" accept=".json,application/json" class="sr">' +
      (hasDemo
        ? '<button class="row" id="st-demo-clear">' + icon('trash') + '<span class="grow"><b>حذف البيانات التجريبية</b><small>تبقى ملفاتكم الحقيقية كما هي</small></span></button>'
        : '<button class="row" id="st-demo">' + icon('sparkle') + '<span class="grow"><b>إضافة بيانات تجريبية</b><small>طفلان بأعمار مختلفة لتجربة التطبيق</small></span></button>') +
      '<button class="row danger" id="st-reset">' + icon('trash') + '<span class="grow"><b>مسح كل البيانات</b><small>يحذف كل الملفات والإعدادات</small></span></button></div>' +

      '<p class="group-h">عن نَمَا</p><div class="note">' + icon('info') + '<span>نَمَا دليل يساعد الوالدين على المتابعة ولا يغني عن طبيب الأطفال. تعتمد المعلومات على إرشادات منظمة الصحة العالمية والأكاديمية الأمريكية لطب الأطفال، وجدول التطعيمات على وزارة الصحة في مملكة البحرين. في الطوارئ اتصلوا بالرقم <b dir="ltr">999</b>.</span></div>';
    openLayer(sheet({ id: 'st', title: 'الإعدادات', body }), { noFocus: true });
    const L = layer();
    setTimeout(() => $('.sheet-h .icon-btn', L)?.focus({ preventScroll: true }), 30);
    $$('[data-set]', L).forEach((bt) => (bt.onclick = async () => {
      await saveSettings({ [bt.dataset.set]: bt.dataset.val });
      $$('[data-set="' + bt.dataset.set + '"]', L).forEach((x) => x.setAttribute('aria-pressed', x === bt));
      render(true);
    }));
    $('#st-hijri').onchange = async (e) => { await saveSettings({ hijri: e.target.checked }); render(true); };
    $$('[data-edit]', L).forEach((r) => (r.onclick = () => { closeLayer(); openBabyForm(r.dataset.edit); }));
    $('#st-add').onclick = () => { closeLayer(); openBabyForm(); };
    const dm = $('#st-demo'); if (dm) dm.onclick = async () => { closeLayer(); await loadDemo(); };
    const dc = $('#st-demo-clear'); if (dc) dc.onclick = async () => { closeLayer(); await clearDemo(); };
    $('#st-export').onclick = () => BT.extras.exportAll();
    $('#st-install').onclick = () => { closeLayer(); BT.extras.install(); };
    const imp = $('#st-import');
    imp.onchange = () => { const f = imp.files && imp.files[0]; if (f) { closeLayer(); BT.extras.importFile(f); } };
    $('label[for=st-import]').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); imp.click(); } };
    $('#st-reset').onclick = async () => {
      const ok = await confirmDlg({ title: 'مسح كل البيانات؟', text: 'ستُحذف ملفات كل الأطفال وكل ما سُجّل لهم وإعداداتكم نهائيًا، ولا يمكن التراجع.', ok: 'مسح كل شيء', danger: true });
      if (!ok) return;
      try { await BT.store.clear(); } catch (e) { toast('تعذّر المسح. حاولوا مرة أخرى.'); return; }
      state.babies = []; state.growth = []; state.days = []; state.timers = []; state.milestones = []; state.health = []; state.journal = []; state.reminders = []; state.settings = { ...DEFAULTS }; applyTheme();
      ui.welcome = true; toast('مُسحت كل البيانات.'); render();
    };
  }

  async function loadDemo() {
    const add = BT.demo.make().filter((d) => !state.babies.some((b) => b.id === d.id));
    const recs = BT.demo.growth(add), days = BT.demo.days(add), ms = BT.demo.milestones(add), hs = BT.demo.health(add), js = BT.demo.journal(add), rs = BT.demo.reminders(add);
    try {
      for (const b of add) await BT.store.put('babies', b);
      for (const r of recs) await BT.store.put('growth', r);
      for (const d of days) await BT.store.put('days', d);
      for (const m of ms) await BT.store.put('milestones', m);
      for (const x of hs) await BT.store.put('health', x);
      for (const x of js) await BT.store.put('journal', x);
      for (const x of rs) await BT.store.put('reminders', x);
    } catch (e) { return; }
    state.babies.push(...add); state.growth.push(...recs); state.days.push(...days); state.milestones.push(...ms); state.health.push(...hs); state.journal.push(...js); state.reminders.push(...rs); sortBabies();
    await saveSettings({ activeBabyId: add[0] ? add[0].id : state.settings.activeBabyId });
    ui.welcome = false;
    toast('أُضيفت بيانات تجريبية.');
    go('home');
  }
  async function clearDemo() {
    const demo = state.babies.filter((b) => b.demo);
    const demoG = state.growth.filter((r) => r.demo);
    try {
      for (const r of demoG) await BT.store.remove('growth', r.id);
      for (const b of demo) { await BT.log.removeBaby(b.id); await BT.expect.removeBaby(b.id); await BT.health.removeBaby(b.id); await BT.journal.removeBaby(b.id); await BT.extras.removeBaby(b.id); await BT.store.remove('babies', b.id); }
    } catch (e) { return; }
    state.growth = state.growth.filter((r) => !r.demo);
    state.babies = state.babies.filter((b) => !b.demo);
    if (!state.babies.some((b) => b.id === state.settings.activeBabyId)) await saveSettings({ activeBabyId: state.babies[0] ? state.babies[0].id : null });
    toast('حُذفت البيانات التجريبية.');
    render();
  }

  /* ---------- Router & render ---------- */
  function go(tab) {
    if (location.hash !== '#' + tab) location.hash = tab; else render();
    window.scrollTo(0, 0);
  }
  function readHash() {
    const h = location.hash.slice(1);
    ui.tab = TABS.includes(h) ? h : 'home';
  }
  // Route changes crossfade with a nudge toward the chosen tab (View Transitions where supported)
  const NAV_ORDER = ['home', 'log', 'growth', 'expect', 'health'];
  function transition(update) {
    if (!document.startViewTransition || reduced() || layer().classList.contains('open')) { update(); return; }
    document.startViewTransition(update);
  }
  window.addEventListener('hashchange', () => {
    const from = NAV_ORDER.indexOf(NAV_OF[ui.tab] || ui.tab);
    readHash();
    const to = NAV_ORDER.indexOf(NAV_OF[ui.tab] || ui.tab);
    // RTL: later tabs sit to the left, so their content arrives from the left
    document.documentElement.style.setProperty('--vt-dir', to > from ? -1 : to < from ? 1 : 0);
    transition(() => { render(); window.scrollTo(0, 0); });
  });

  function render(keepLayer) {
    const app = $('#app'), nav = $('#nav');
    const b = active();
    if (!b) {
      nav.hidden = true;
      app.classList.add('bare');
      app.innerHTML = welcomeView();
      BT.fixDigits(app);
      $('#start').onclick = () => openBabyForm();
      $('#try-demo').onclick = loadDemo;
      return;
    }
    nav.hidden = false;
    app.classList.remove('bare');
    app.innerHTML = ui.tab === 'home' ? homeView(b) : ui.tab === 'growth' ? BT.growth.view(b) : ui.tab === 'log' ? BT.log.view(b) : ui.tab === 'patterns' ? BT.insights.view(b) : ui.tab === 'expect' ? BT.expect.view(b) : ui.tab === 'journal' ? BT.journal.view(b) : ui.tab === 'reminders' ? BT.extras.remindersView(b) : ui.tab === 'report' ? BT.extras.reportView(b) : BT.health.view(b);
    if (ui.tab === 'journal') BT.journal.mount(b);
    if (ui.tab === 'reminders') BT.extras.mountReminders(b);
    if (ui.tab === 'report') BT.extras.mountReport(b);
    if (ui.tab === 'health') BT.health.mount(b);
    if (ui.tab === 'expect') BT.expect.mount(b);
    if (ui.tab === 'patterns') BT.insights.mount(b);
    if (ui.tab === 'growth') BT.growth.mount(b);
    if (ui.tab === 'log') BT.log.mount(b);
    if (ui.tab === 'home') {
      BT.extras.bindHome(b);
      BT.log.bindTimers(b);
      $('#q-feed').onclick = () => BT.log.quickFeed(b);
      $('#q-sleep').onclick = () => BT.log.quickSleep(b);
      $('#q-diaper').onclick = () => BT.log.quickDiaper(b);
    }
    const qm = $('#q-measure'); if (qm) qm.onclick = () => BT.growth.openForm(b);
    $$('#nav a').forEach((a) => (a.getAttribute('href') === '#' + (NAV_OF[ui.tab] || ui.tab) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    const sw = $('#switch'); if (sw) sw.onclick = openSwitcher;
    $('#open-settings').onclick = openSettings;
    const ea = $('#edit-active'); if (ea) ea.onclick = () => openBabyForm(b.id);
    BT.fixDigits(app);
    syncSegs(app);
    syncNav();
    flashJust();
    if (ui.tab === 'home') playHome(b);
    if (!keepLayer && !layer().classList.contains('open')) document.title = 'نَمَا · ' + b.name;
  }

  /* ---------- Motion helpers ---------- */
  // Segmented controls: one thumb slides to the chosen option. Positions are remembered
  // per control so the thumb also slides when the view re-renders around it.
  const segMem = new Map();
  function segKey(seg) {
    const scope = seg.closest('#layer') ? 'L:' + layerKey(layer()) : 'A:' + ui.tab;
    const list = Array.from((seg.closest('#layer') || $('#app')).querySelectorAll('.seg'));
    return scope + ':' + (seg.getAttribute('aria-label') || seg.className) + ':' + list.indexOf(seg);
  }
  function placeThumb(seg, animate) {
    const on = seg.querySelector('[aria-pressed="true"], [aria-current="page"]');
    let th = seg.querySelector(':scope > .seg-thumb');
    if (!on) { if (th) th.style.opacity = '0'; return; }
    if (!th) { th = document.createElement('i'); th.className = 'seg-thumb'; th.setAttribute('aria-hidden', 'true'); seg.prepend(th); }
    seg.classList.add('has-thumb');
    const sr = seg.getBoundingClientRect(), r = on.getBoundingClientRect();
    if (!sr.width) return;
    const pos = { x: r.left - sr.left, y: r.top - sr.top, w: r.width, h: r.height };
    const key = segKey(seg), prev = segMem.get(key);
    const apply = (p) => { th.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'; th.style.width = p.w + 'px'; th.style.height = p.h + 'px'; th.style.opacity = '1'; };
    if (animate !== false && prev && !reduced() && (prev.x !== pos.x || prev.y !== pos.y || prev.w !== pos.w)) {
      th.classList.remove('moving'); apply(prev);
      requestAnimationFrame(() => requestAnimationFrame(() => { th.classList.add('moving'); apply(pos); }));
    } else { th.classList.remove('moving'); apply(pos); }
    segMem.set(key, pos);
  }
  function syncSegs(root) { (root || document).querySelectorAll('.seg').forEach((s) => placeThumb(s)); }
  // Options that change in place (no re-render) move the thumb too
  new MutationObserver((list) => {
    const segs = new Set();
    list.forEach((m) => { const s = m.target.closest && m.target.closest('.seg'); if (s) segs.add(s); });
    segs.forEach((s) => placeThumb(s));
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  addEventListener('resize', () => { document.querySelectorAll('.seg').forEach((s) => placeThumb(s, false)); syncNav(false); });

  // Bottom navigation: a single indicator slides to the current tab
  let navReady = false;
  function syncNav(animate) {
    const nav = $('#nav'), ind = $('.nav-ind'), on = $('#nav a[aria-current=page] .pill');
    if (!nav || !ind || nav.hidden) return;
    nav.classList.add('has-ind');
    if (!on) { ind.classList.remove('on'); return; }
    const box = nav.querySelector('.in').getBoundingClientRect(), r = on.getBoundingClientRect();
    if (!box.width) return;
    ind.classList.toggle('moving', navReady && animate !== false && !reduced());
    ind.style.transform = 'translate(' + (r.left - box.left) + 'px,' + (r.top - box.top) + 'px)';
    ind.classList.add('on');
    navReady = true;
  }

  // Something was just saved: modules call BT.ui.flash(selector) before re-rendering
  let justSel = null;
  const flash = (sel) => { justSel = sel; };
  function flashJust() {
    if (!justSel) return;
    const sel = justSel; justSel = null;
    requestAnimationFrame(() => document.querySelectorAll(sel).forEach((el) => {
      el.classList.remove('just'); void el.offsetWidth; el.classList.add('just');
      el.addEventListener('animationend', () => el.classList.remove('just'), { once: true });
    }));
  }

  // Home's authored moment: the month ring draws in and the portrait settles.
  // Plays when home opens or the baby changes, not on every small update.
  let homeShownFor = null;
  function playHome(b) {
    const key = b.id + '|' + ui.tab;
    if (homeShownFor === key || reduced()) { homeShownFor = key; return; }
    homeShownFor = key;
    const fill = $('.ring-fill'), av = $('.ring .av');
    if (fill && fill.animate) {
      const c = parseFloat(fill.getAttribute('stroke-dasharray')), end = parseFloat(fill.getAttribute('stroke-dashoffset'));
      fill.animate([{ strokeDashoffset: c }, { strokeDashoffset: end }], { duration: 1100, delay: 120, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
    }
    if (av && av.animate) av.animate([{ opacity: 0, transform: 'scale(.88)' }, { opacity: 1, transform: 'none' }], { duration: 700, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards' });
  }
  // Leaving home lets the moment play again next time
  addEventListener('hashchange', () => { if (ui.tab !== 'home') homeShownFor = null; });

  // Sheets can be dragged down to dismiss (by the handle or the title row)
  function dragToDismiss(L) {
    const sh = L.querySelector('.sheet'), top = sh && sh.querySelector('.sheet-top');
    if (!top || matchMedia('(min-width: 760px)').matches) return;
    let y0 = null, dy = 0, t0 = 0, id = null;
    top.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a, input')) return;
      y0 = e.clientY; dy = 0; t0 = performance.now(); id = e.pointerId;
      top.setPointerCapture(id); sh.classList.add('dragging'); sh.classList.remove('settle');
    });
    top.addEventListener('pointermove', (e) => {
      if (y0 === null || e.pointerId !== id) return;
      dy = Math.max(0, e.clientY - y0);
      sh.style.transform = 'translateY(' + dy + 'px)';
    });
    const end = (e) => {
      if (y0 === null || e.pointerId !== id) return;
      const v = dy / Math.max(1, performance.now() - t0);
      y0 = null; sh.classList.remove('dragging');
      if (dy > Math.min(140, sh.offsetHeight * 0.3) || (v > 0.6 && dy > 24)) closeLayer();
      else { sh.classList.add('settle'); sh.style.transform = ''; }
    };
    top.addEventListener('pointerup', end);
    top.addEventListener('pointercancel', end);
  }

  /* ---------- Keep an unfinished form across page updates ---------- */
  function snapshot() {
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => (ui.draft ? { draft: ui.draft, step: ui.step, editingId: ui.editingId } : BT.growth.snap() ? { growth: BT.growth.snap() } : BT.log.snap() ? { log: BT.log.snap() } : BT.expect.snap() ? { ms: BT.expect.snap() } : BT.journal.snap() ? { jr: BT.journal.snap() } : {}));
  }

  /* ---------- Helpers shared with feature modules (growth.js, later stages) ---------- */
  BT.ui = { openLayer, closeLayer, sheet, toast, confirmDlg, render: () => render(), go, layer, topBar, disclaimer, openBabyForm, snapshot, active, shrinkPhoto, flash, reload: () => load().then(() => { readHash(); render(); }) };

  // Read every collection into memory (at start-up and after restoring a backup)
  async function load() {
    try {
      const [babies, meta, growth, days, timers, ms, hs, js, rs] = await Promise.all(['babies', 'meta', 'growth', 'days', 'timers', 'milestones', 'health', 'journal', 'reminders'].map((c) => BT.store.list(c)));
      state.journal = js.filter((j) => j && j.id && j.babyId && BT.parseYmd(j.date));
      state.reminders = rs.filter((r) => r && r.id && r.babyId && r.kind);
      state.health = hs.filter((h) => h && h.id && h.babyId && h.vax);
      state.milestones = ms.filter((m) => m && m.id && m.babyId && m.mid && BT.parseYmd(m.date));
      state.days = days.filter((d) => d && d.id && d.babyId && Array.isArray(d.events));
      state.timers = timers.filter((t) => t && t.id && t.babyId && t.start);
      state.babies = babies.filter((b) => b && b.id && BT.parseYmd(b.birthDate));
      state.growth = growth.filter((r) => r && r.id && r.babyId && BT.parseYmd(r.date));
      const s = meta.find((m) => m.id === 'settings');
      state.settings = s ? { ...DEFAULTS, ...s } : { ...DEFAULTS };
    } catch (e) {
      toast('تعذّر تحميل البيانات. أعيدوا فتح الصفحة.');
    }
    sortBabies();
    applyTheme();
  }

  /* ---------- Boot ---------- */
  async function boot(saved) {
    await BT.store.init();
    await load();
    readHash();
    render();
    if (saved && saved.draft) openBabyForm(saved.editingId, saved);
    else if (saved && saved.growth && active()) BT.growth.openForm(active(), saved.growth.editId, saved.growth.draft);
    else if (saved && saved.log && active()) BT.log.openForm(active(), saved.log.type, saved.log.editId, saved.log.draft);
    else if (saved && saved.ms && active()) BT.expect.openForm(active(), saved.ms.mid, saved.ms.draft);
    else if (saved && saved.jr && active()) BT.journal.openForm(active(), saved.jr.id, null, saved.jr.draft);
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready((d) => boot(d || {}));
  else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});
})(window.BT);
