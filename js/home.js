/* نَمَا — the home screen: one sky and one moon.
   The sky is light while the baby is awake and dark while asleep. The moon (see moon.js)
   shows how far through the awake stretch or the sleep they are. Dragging it sideways
   replays the last 24 hours. Below: feeding, sleep and diapers as three rows, then the
   current stage, vaccines, growth, memories and birth details. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, num, dec, icon, avatar, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const MIN = 60e3, DAY = 864e5;

  /* ---------- Words ---------- */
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
  // Big duration: "٢ س ١٣ د", "٤٥ دقيقة", "الآن"
  function bigDur(ms) {
    const m = Math.max(0, Math.floor(ms / MIN)), h = Math.floor(m / 60), r = m % 60;
    if (!m) return '<span class="word">الآن</span>';
    return h ? num(h) + '<small>س</small>' + (r ? num(r) + '<small>د</small>' : '') : num(r) + '<small>' + (r === 1 ? 'دقيقة' : r === 2 ? 'دقيقتان' : r <= 10 ? 'دقائق' : 'دقيقة') + '</small>';
  }
  const about = (ms) => BT.log.dur(Math.max(5, Math.round(ms / MIN / 5) * 5) * MIN);

  /* ---------- Hero ---------- */
  let M = null, cur = null; // model and baby on screen
  function hero(b, t, live) {
    const s = M.at(t), a = BT.ageInfo(b);
    if (!live) {
      const c = BT.log.clock(t).split(' ');
      return { night: s.known && s.asleep, k: s.known ? s.k : 1,
        st: !s.known ? 'لا يوجد نوم مسجّل هنا' : s.asleep ? g(b, 'كان نائمًا', 'كانت نائمة') : g(b, 'كان مستيقظًا', 'كانت مستيقظة'),
        big: c[0] + '<small>' + c[1] + '</small>',
        hint: s.known ? (s.asleep ? g(b, 'نام ', 'نامت ') : g(b, 'استيقظ ', 'استيقظت ')) + BT.log.clock(s.since) : ' ' };
    }
    if (!s.known) { // sleep is not being logged: the moon follows the baby's current month instead
      return { night: false, k: Math.max(.1, a.monthProgress), age: true, st: 'عمر ' + esc(b.name) + ' اليوم', big: '<span class="word">' + esc(a.phrase) + '</span>', hint: esc(nextLine(b, a)) };
    }
    if (s.asleep) {
      return { night: true, k: s.k, st: s.d < MIN ? g(b, 'نام', 'نامت') : g(b, 'نائم منذ', 'نائمة منذ'), big: bigDur(s.d),
        hint: s.d > 14 * 3600e3 ? g(b, 'مرّ وقت طويل، هل ما زال نائمًا؟', 'مرّ وقت طويل، هل ما زالت نائمة؟') : s.usual ? (s.kind === 'night' ? g(b, 'نومته الليلية عادةً نحو ', 'نومتها الليلية عادةً نحو ') : g(b, 'غفوته عادةً نحو ', 'غفوتها عادةً نحو ')) + about(s.usual) : 'يمتلئ القمر مع طول النوم' };
    }
    const left = s.usual ? s.usual - s.d : null;
    return { night: false, k: s.k, st: s.d < MIN ? g(b, 'استيقظ', 'استيقظت') : g(b, 'مستيقظ منذ', 'مستيقظة منذ'), big: bigDur(s.d),
      hint: left === null ? 'بعد بضعة أيام من التسجيل يعرف القمر موعد النوم'
        : left > 4 * MIN ? (s.night ? g(b, 'يعود إلى النوم عادةً بعد نحو ', 'تعود إلى النوم عادةً بعد نحو ') : g(b, 'ينام عادةً بعد نحو ', 'تنام عادةً بعد نحو ')) + about(left)
        : g(b, 'حان وقت نومه المعتاد', 'حان وقت نومها المعتاد') };
  }
  function show(t, ms) {
    if (!cur || !$('#h-big')) return;
    const live = t === null, h = hero(cur, live ? Date.now() : t, live);
    const put = (id, html) => { const el = $(id); if (el.dataset.v !== html) { el.dataset.v = html; el.innerHTML = html; BT.fixDigits(el); } };
    put('#h-st', h.st); put('#h-big', h.big); put('#h-hint', h.hint);
    $('#h-big').classList.toggle('is-age', !!h.age);
    BT.ui.sky(h.night ? 'night' : 'day', ms !== 0);
    BT.moon.set(h.k, h.night, ms);
  }
  // Minutes pass: keep the number and the moon current without redrawing the page
  let dragging = false;
  setInterval(() => { if (cur && !dragging && $('#h-big')) { M = BT.moon.model(cur); show(null, 900); } }, 15e3);

  /* ---------- The three rows ---------- */
  function act(id, label, l1, l2, ic, attr, live) {
    return '<button class="act' + (live ? ' live' : '') + '" id="' + id + '"><b>' + label + '</b><span class="act-t"><span' + (attr || '') + '>' + l1 + '</span>' + (l2 ? '<span>' + l2 + '</span>' : '') + '</span><i aria-hidden="true">' + icon(ic) + '</i></button>';
  }
  function acts(b) {
    const L = BT.log, a = BT.ageInfo(b), older = a.months >= 12, s = L.todayStats(b);
    const last = L.lastOf(b, older ? ['breast', 'bottle', 'solid'] : ['breast', 'bottle']), lb = L.lastOf(b, ['breast']);
    const bt = L.timerOf(b, 'breast'), sl = L.timerOf(b, 'sleep'), dp = L.lastOf(b, ['diaper']);
    const side = { l: 'اليسرى', r: 'اليمنى' }, since = (ms) => ' data-tick="ago" data-since="' + ms + '"';
    const next = lb && !older ? 'التالية من ' + side[lb.lastSide === 'l' ? 'r' : 'l'] : '';
    const feed2 = !last ? '' : last.type === 'solid' ? esc(last.food) : last.type === 'bottle' ? 'رضّاعة، ' + num(last.amount) + ' مل' : next || BT.log.clock(last.t);
    return act('q-feed', older ? 'وجبة' : 'رضاعة', bt ? 'جارية الآن' : last ? L.ago(last.end || last.t) : 'لم تُسجَّل بعد', bt ? 'بدأت ' + L.clock(bt.start) : feed2, 'plus', !bt && last ? since(last.end || last.t) : '') +
      (sl ? act('q-sleep', 'نوم', 'بدأ ' + L.clock(sl.start), g(b, 'المسوا عندما يستيقظ', 'المسوا عندما تستيقظ'), 'stop', '', true)
        : act('q-sleep', 'نوم', s.sleepMs ? L.dur(s.sleepMs) + ' اليوم' : 'لم يُسجَّل اليوم', s.naps ? BT.plural(s.naps, 'nap', true) : '', 'moon')) +
      act('q-diaper', 'حفاض', dp ? L.ago(dp.t) : 'لم يُسجَّل بعد', dp ? num(s.diapers.length) + ' اليوم' : '', 'plus', dp ? since(dp.t) : '');
  }

  /* ---------- Birth details ---------- */
  function aboutBaby(b, a) {
    const nw = (t) => '<span class="nw">' + esc(t) + '</span>';
    const row = (k, v) => '<div><dt>' + k + '</dt><dd>' + v + '</dd></div>';
    const m = BT.moon.real(b.birthDate), none = '<span class="none">لم يُسجَّل</span>';
    const val = (v, p, u) => (v ? '<b>' + dec(v, p) + '</b> ' + u : none);
    return '<section class="sec" aria-labelledby="b-h"><div class="sec-h"><h2 id="b-h">عن ' + esc(b.name) + '</h2><button class="link" id="edit-active">تعديل</button></div>' +
      '<div class="born-moon">' + BT.moon.realMini(b.birthDate) + '<p><b>' + (m.name === 'محاق' ? 'ليلة بلا قمر' : m.name) + '</b><span>هكذا كان القمر ليلة ' + g(b, 'ولادته', 'ولادتها') + '</span></p></div>' +
      '<dl class="dl">' + row('العمر', esc(a.phrase) + '<small>' + esc(nextLine(b, a)) + '</small>') +
      (a.useCorrected ? row('العمر المصحَّح', esc(a.correctedPhrase) + '<small>' + g(b, 'وُلد', 'وُلدت') + ' في الأسبوع ' + num(b.gaWeeks) + '. نعتمده لمتابعة النمو والتطور حتى عمر سنتين.</small>') : '') +
      row(g(b, 'وُلد', 'وُلدت') + ' في', nw(BT.fmtDate(a.birth)) + (b.birthTime ? ' ' + nw(BT.fmtTime(b.birthTime)) : '') + (BT.state.settings.hijri ? '<small>' + nw(BT.fmtHijri(a.birth)) + '</small>' : '')) +
      row('مدة الحمل', '<b>' + num(b.gaWeeks || 40) + '</b> أسبوعًا' + (BT.isPreterm(b) ? '، ولادة مبكرة' : '')) +
      row('الوزن عند الولادة', val(b.weight, 2, 'كغ')) + row('الطول عند الولادة', val(b.length, 1, 'سم')) + row('محيط الرأس عند الولادة', val(b.head, 1, 'سم')) + '</dl></section>';
  }

  /* ---------- View ---------- */
  // While a feed is being timed the reminders wait, so the timer fits beside the moon
  function view(b) {
    const a = BT.ageInfo(b);
    return '<section class="sky"><div class="wrap sky-in">' +
      '<header class="sky-top"><h1><button id="switch" class="who" aria-label="' + esc(b.name) + '، تبديل الطفل"><b>' + esc(b.name) + '</b><span>' + esc(a.phrase) + '</span>' +
      (a.useCorrected ? '<span>المصحَّح: ' + esc(a.correctedPhrase) + '</span>' : '') + (b.demo ? '<span class="demo-tag">بيانات تجريبية</span>' : '') + '</button></h1>' +
      '<button class="icon-btn" id="open-settings" aria-label="الإعدادات">' + icon('settings') + '</button></header>' +
      '<div class="moon-box" id="moon-box"></div>' +
      '<div class="now"><p class="now-st" id="h-st"></p><p class="now-big" id="h-big"></p><p class="now-hint" id="h-hint"></p></div>' +
      '<div class="sky-rows">' + (BT.log.timerCards(b, true) || BT.extras.homeBanner(b)) + '<div class="acts">' + acts(b) + '</div></div>' +
      '</div></section>' +
      '<main class="wrap home-more">' + BT.expect.homeCard(b) + BT.growth.homeCard(b) + BT.health.homeCard(b) + BT.journal.homeCard(b) + aboutBaby(b, a) + BT.ui.disclaimer + '</main>';
  }

  let shownFor = null, wasNight = null;
  function mount(b) {
    const same = shownFor === b.id; shownFor = b.id;
    cur = b; M = BT.moon.model(b); dragging = false;
    const box = $('#moon-box'), node = BT.moon.mount(box);
    if (!same) BT.moon.start(1); // on arrival the moon settles from full to where it is now
    show(null, same ? 1300 : 1500);
    // Falling asleep or waking up is the moment to look at the moon
    const night = document.body.dataset.sky === 'night';
    if (same && wasNight !== null && night !== wasNight && window.scrollY > 0) window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    wasNight = night;
    bindDrag(node);
  }
  const leave = () => { shownFor = null; cur = null; wasNight = null; };

  /* ---------- Replay the last 24 hours ---------- */
  function bindDrag(m) {
    const on = M.replay;
    m.onpointerdown = m.onpointermove = m.onpointerup = m.onpointercancel = m.onkeydown = m.onblur = null;
    m.classList.toggle('can-drag', on);
    ['role', 'tabindex', 'aria-label', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].forEach((x) => m.removeAttribute(x));
    if (!on) { m.setAttribute('aria-hidden', 'true'); return; }
    m.removeAttribute('aria-hidden');
    m.tabIndex = 0; m.setAttribute('role', 'slider'); m.setAttribute('aria-label', 'اسحبوا القمر لاستعراض آخر ٢٤ ساعة');
    m.setAttribute('aria-valuemin', '-24'); m.setAttribute('aria-valuemax', '0'); m.setAttribute('aria-valuenow', '0'); m.setAttribute('aria-valuetext', 'الآن');
    let x0 = null, off = 0, q = 0, t0 = 0;
    const go = (v) => {
      off = Math.max(-1440, Math.min(0, v));
      m.setAttribute('aria-valuenow', Math.round(off / 60)); m.setAttribute('aria-valuetext', off ? BT.log.clock(t0 + off * MIN) : 'الآن');
      dragging = off < 0; document.body.classList.toggle('scrub', dragging);
      show(off ? t0 + off * MIN : null, 0);
    };
    const end = () => { x0 = null; cancelAnimationFrame(q); if (!off) return; off = 0; dragging = false; document.body.classList.remove('scrub'); m.setAttribute('aria-valuenow', '0'); m.setAttribute('aria-valuetext', 'الآن'); show(null, 700); };
    m.onpointerdown = (e) => { x0 = e.clientX; t0 = Date.now(); try { m.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } };
    m.onpointermove = (e) => { if (x0 === null) return; const v = -Math.max(0, Math.abs(e.clientX - x0) - 4) * 4.6; cancelAnimationFrame(q); q = requestAnimationFrame(() => { if (x0 !== null) go(v); }); };
    m.onpointerup = m.onpointercancel = end;
    m.onkeydown = (e) => { const s = { ArrowRight: -30, ArrowDown: -30, ArrowLeft: 30, ArrowUp: 30 }[e.key]; if (!s) return; e.preventDefault(); if (!off) t0 = Date.now(); if (off + s >= 0) end(); else go(off + s); };
    m.onblur = end;
  }

  BT.home = { view, mount, leave, nextLine };
})(window.BT);
