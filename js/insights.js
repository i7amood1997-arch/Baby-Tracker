/* نَمَا — Stage 4: insights and patterns (the "الأنماط" view of السجل).
   Daily and weekly summaries (weeks start on Sunday), a sleep timeline, daily trend bars,
   and plain-language observations compared, gently, with typical ranges for the age.
   Averages use only days that have entries of that kind, so a day without logging does
   not drag them down. Today is shown in charts but left out of averages (it isn't over). */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, num, icon, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const MIN = 60e3, DAY = 864e5;
  const vui = { range: 7 };

  /* ---------- Helpers ---------- */
  const keyOf = (d) => BT.ymd(d);
  const addDays = (key, n) => { const d = BT.parseYmd(key); d.setDate(d.getDate() + n); return keyOf(d); };
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const minOfDay = (ms) => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
  // "١٠:١٥ مساءً", "٣ فجرًا" — rounded to 15 minutes
  function tod(min) {
    min = ((Math.round(min / 15) * 15) % 1440 + 1440) % 1440;
    const h = Math.floor(min / 60), m = min % 60;
    const part = h < 3 ? 'ليلًا' : h < 5 ? 'فجرًا' : h < 12 ? 'صباحًا' : h < 15 ? 'ظهرًا' : h < 18 ? 'عصرًا' : 'مساءً';
    return num((h % 12 || 12) + (m ? ':' + BT.pad(m) : '')) + ' ' + part;
  }
  const hours = (ms) => BT.dec(ms / 36e5, 1);
  const dur = (ms) => BT.log.dur(ms);
  const weekday = (key) => { try { return new Intl.DateTimeFormat('ar', { weekday: 'long' }).format(BT.parseYmd(key)); } catch (e) { return ''; } };
  const corrMonths = (b) => Math.max(0, BT.growth.ageDays(b, keyOf(BT.today())).day / 30.4375);
  const normFor = (list, m) => list.find((n) => m >= n.from && m < n.to) || null;

  /* ---------- Per-day statistics ---------- */
  function index(b) {
    const by = {};
    BT.state.days.forEach((d) => { if (d.babyId === b.id) by[d.date] = d.events; });
    return by;
  }
  function dayStats(b, by, key) {
    const t0 = BT.parseYmd(key).getTime(), t1 = t0 + DAY, now = Date.now();
    const ev = by[key] || [], prev = by[addDays(key, -1)] || [];
    const sleeps = prev.concat(ev).filter((e) => e.type === 'sleep' && e.end > t0 && e.t < t1);
    const timer = BT.log.timerOf(b, 'sleep');
    const clip = (s, e) => Math.max(0, Math.min(e, t1, now) - Math.max(s, t0));
    let sleepMs = sleeps.reduce((a, e) => a + clip(e.t, e.end), 0);
    if (timer && timer.start < t1) sleepMs += clip(timer.start, now);
    const naps = ev.filter((e) => e.type === 'sleep' && e.kind !== 'night');
    const nights = ev.filter((e) => e.type === 'sleep' && e.kind === 'night');
    const milkTypes = corrMonths(b) >= 12 ? ['breast', 'bottle', 'solid'] : ['breast', 'bottle'];
    const feeds = ev.filter((e) => milkTypes.includes(e.type)).sort((x, y) => x.t - y.t);
    const gaps = feeds.slice(1).map((e, i) => e.t - feeds[i].t).filter((x) => x > 20 * MIN);
    const diapers = ev.filter((e) => e.type === 'diaper');
    const longest = ev.filter((e) => e.type === 'sleep').reduce((a, e) => (!a || e.end - e.t > a.end - a.t ? e : a), null);
    return {
      key, t0, sleepMs, hasSleep: sleeps.length > 0 || !!timer, naps, nights, napMs: naps.reduce((a, e) => a + e.end - e.t, 0),
      feeds, gaps, hasFeed: feeds.length > 0, ml: ev.filter((e) => e.type === 'bottle').reduce((a, e) => a + e.amount, 0),
      diapers: diapers.length, wet: diapers.filter((d) => d.kind !== 'dirty').length, dirty: diapers.filter((d) => d.kind !== 'wet').length, hasDiaper: diapers.length > 0,
      longest, cries: ev.filter((e) => e.type === 'cry'), solids: ev.filter((e) => e.type === 'solid'), any: ev.length > 0 || sleeps.length > 0,
      sleeps, ev,
    };
  }
  // Averages over a set of days, each measure over the days that have it
  function summarize(days) {
    const S = days.filter((d) => d.hasSleep), F = days.filter((d) => d.hasFeed), D = days.filter((d) => d.hasDiaper);
    const naps = [].concat(...days.map((d) => d.naps));
    return {
      days: days.filter((d) => d.any).length,
      sleep: S.length ? mean(S.map((d) => d.sleepMs)) : null, sleepDays: S.length,
      feeds: F.length ? mean(F.map((d) => d.feeds.length)) : null, feedDays: F.length,
      gap: mean([].concat(...F.map((d) => d.gaps))),
      diapers: D.length ? mean(D.map((d) => d.diapers)) : null, wet: D.length ? mean(D.map((d) => d.wet)) : null, diaperDays: D.length,
      nap: naps.length ? mean(naps.map((e) => e.end - e.t)) : null, napCount: naps.length,
    };
  }

  /* ---------- Observations ---------- */
  function observations(b, recent, before, cur) {
    const out = [], name = esc(b.name), m = corrMonths(b);
    const he = (x, y) => g(b, x, y);
    // 1. Longest sleep stretch
    const L = recent.map((d) => d.longest).filter((e) => e && e.end - e.t >= 90 * MIN);
    if (L.length >= 3) {
      const st = median(L.map((e) => { const x = minOfDay(e.t); return x < 720 ? x + 1440 : x; }));
      const en = median(L.map((e) => minOfDay(e.end)));
      out.push({ k: 'moon', title: he('ينام ', 'تنام ') + name + ' أطول فترة عادةً بين ' + tod(st) + ' و' + tod(en), text: 'متوسط أطول نوم متواصل في اليوم: ' + dur(mean(L.map((e) => e.end - e.t))) + '.' });
    }
    // 2. Bedtime
    const N = recent.map((d) => d.nights.filter((e) => new Date(e.t).getHours() >= 17).pop()).filter(Boolean); // the evening bedtime, not a resettle after a night feed
    if (N.length >= 3) {
      const starts = N.map((e) => { const x = minOfDay(e.t); return x < 720 ? x + 1440 : x; }).sort((x, y) => x - y);
      const spread = starts[starts.length - 1] - starts[0];
      out.push({ k: 'clock', title: 'موعد نوم الليل المعتاد حوالي ' + tod(median(starts)),
        text: spread <= 45 ? 'وهو ثابت تقريبًا من يوم لآخر، والموعد الثابت يساعد على نوم أهدأ.' : 'ويتغير من يوم لآخر بما يصل إلى ' + dur(spread * MIN) + '. الموعد الثابت وروتين هادئ قبل النوم يساعدان كثيرًا من الأطفال.' });
    }
    // 3. Naps this week vs the week before
    if (cur.nap && before.nap && cur.napCount >= 3 && before.napCount >= 3) {
      const d = cur.nap - before.nap;
      if (Math.abs(d) >= 10 * MIN && Math.abs(d) / before.nap >= 0.1) {
        out.push({ k: 'growth', title: (d > 0 ? 'زادت' : 'قلّت') + ' مدة القيلولة في الأيام السبعة الأخيرة', text: 'المتوسط ' + dur(cur.nap) + ' مقابل ' + dur(before.nap) + ' في الأسبوع الذي قبله.' });
      }
    }
    // 4. Total sleep vs typical range
    const ns = normFor(BT.NORMS.sleep, m);
    if (ns && cur.sleep && cur.sleepDays >= 3) {
      const h = cur.sleep / 36e5, rng = num(ns.lo) + ' و' + num(ns.hi) + ' ساعة';
      if (h >= ns.lo - 0.5 && h <= ns.hi + 0.5) out.push({ k: 'check', tone: 'ok', title: 'مجموع النوم اليومي ضمن المعتاد لهذا العمر', text: 'حوالي ' + dur(cur.sleep) + ' في اليوم، والمعتاد بين ' + rng + ' مع القيلولات.' });
      else if (h < ns.lo) out.push({ k: 'info', title: 'مجموع النوم المسجَّل أقل من المعتاد لهذا العمر', text: 'حوالي ' + dur(cur.sleep) + ' في اليوم، والمعتاد بين ' + rng + '. قد يكون بعض النوم غير مسجَّل. إن كان التسجيل دقيقًا ولاحظتم تعبًا أو انزعاجًا مستمرًا فتحدثوا مع الطبيب.' });
      else out.push({ k: 'info', title: 'مجموع النوم أكثر من المعتاد لهذا العمر', text: 'حوالي ' + dur(cur.sleep) + ' في اليوم، والمعتاد بين ' + rng + '. كثير من الأطفال ينامون أكثر من المتوسط، لكن إن لاحظتم خمولًا أو صعوبة في الإيقاظ للرضاعة فاستشيروا الطبيب.' });
    }
    // 5. Feeds and gaps
    if (cur.feeds && cur.feedDays >= 3) {
      const nf = m < 6 ? normFor(BT.NORMS.feeds, m) : null;
      const word = m >= 12 ? 'وجبة' : 'رضعة';
      const count = Math.round(cur.feeds);
      out.push({ k: 'bottle', title: (m >= 12 ? he('يأكل ', 'تأكل ') : he('يرضع ', 'ترضع ')) + name + ' حوالي ' + num(count) + ' ' + (count >= 3 && count <= 10 ? 'مرات' : 'مرة') + ' في اليوم',
        text: (cur.gap ? 'بفاصل متوسط ' + dur(cur.gap) + ' بين ' + (m >= 12 ? 'الوجبات' : 'الرضعات') + '. ' : '') +
          (nf ? (cur.feeds >= nf.lo - 0.5 && cur.feeds <= nf.hi + 0.5 ? 'وهذا معتاد لهذا العمر (حوالي ' + num(nf.lo) + '–' + num(nf.hi) + ' ' + word + ' يوميًا).' : 'المعتاد لهذا العمر حوالي ' + num(nf.lo) + '–' + num(nf.hi) + ' ' + word + ' يوميًا، ويختلف الأطفال في ذلك. إن كان لديكم قلق بشأن الرضاعة أو الوزن فاسألوا الطبيب.') : '') });
      if (before.feeds && before.feedDays >= 3 && Math.abs(cur.feeds - before.feeds) >= 1.5) {
        out.push({ k: 'growth', title: (cur.feeds > before.feeds ? 'زادت' : 'قلّت') + ' ' + (m >= 12 ? 'الوجبات' : 'الرضعات') + ' في الأيام السبعة الأخيرة',
          text: BT.dec(cur.feeds, 1) + ' يوميًا مقابل ' + BT.dec(before.feeds, 1) + ' قبلها.' + (cur.feeds > before.feeds && m < 7 ? ' قد يحدث هذا خلال طفرات النمو، وغالبًا تعود الرضعات لطبيعتها خلال أيام.' : '') });
      }
    }
    // 6. Wet diapers (first months)
    const W = BT.NORMS.wet, ageDays = BT.ageInfo(b).total;
    if (cur.wet !== null && cur.diaperDays >= 3 && ageDays >= W.fromDay && m < W.toMonths) {
      if (cur.wet >= W.min) out.push({ k: 'drop', tone: 'ok', title: 'عدد الحفاضات المبللة مطمئن', text: 'حوالي ' + num(Math.round(cur.wet)) + ' يوميًا، وهذا يدل على أن ' + name + he(' يحصل', ' تحصل') + ' على سوائل كافية.' });
      else if (cur.wet < W.min - 1) out.push({ k: 'drop', tone: 'warn', title: 'الحفاضات المبللة أقل من المعتاد', text: 'المتوسط المسجَّل ' + BT.dec(cur.wet, 1) + ' يوميًا، والمطمئن ٦ أو أكثر في هذا العمر. إن كان تسجيلكم كاملًا فراجعوا الطبيب، خاصة مع قلة الرضاعة أو جفاف الفم أو النعاس الشديد.' });
    }
    // 7. Crying pattern
    const cries = [].concat(...recent.map((d) => d.cries));
    if (cries.length >= 3) {
      const parts = { 'الصباح': 0, 'الظهر والعصر': 0, 'المساء': 0, 'الليل': 0 };
      cries.forEach((e) => { const h = new Date(e.t).getHours(); parts[h >= 5 && h < 12 ? 'الصباح' : h < 18 && h >= 12 ? 'الظهر والعصر' : h >= 18 ? 'المساء' : 'الليل']++; });
      const top = Object.entries(parts).sort((x, y) => y[1] - x[1])[0];
      if (top[1] / cries.length >= 0.5) out.push({ k: 'cry', title: 'تتكرر نوبات البكاء غالبًا في ' + top[0], text: 'سُجّلت ' + num(cries.length) + ' نوبات في الأيام الأخيرة. البكاء المسائي شائع في الأشهر الأولى؛ وإن تغيّر نمط البكاء أو صاحبته حرارة فاستشيروا الطبيب.' });
    }
    // 8. New foods
    const newFoods = [].concat(...recent.map((d) => d.solids)).filter((e) => e.isNew);
    if (newFoods.length) {
      const sym = newFoods.filter((e) => e.symptoms);
      out.push({ k: 'bowl', title: he('جرّب ', 'جرّبت ') + name + ' ' + (newFoods.length === 1 ? 'طعامًا جديدًا واحدًا' : newFoods.length === 2 ? 'طعامين جديدين' : num(newFoods.length) + ' أطعمة جديدة') + ' في الأيام الأخيرة',
        text: newFoods.map((e) => esc(e.food)).join('، ') + '.' + (sym.length ? ' ظهرت أعراض بعد: ' + sym.map((e) => esc(e.food)).join('، ') + '. ناقشوا ذلك مع الطبيب قبل تقديمه مرة أخرى.' : '') });
    }
    return out;
  }

  /* ---------- View ---------- */
  function view(b) {
    const by = index(b), today = keyOf(BT.today());
    const R = vui.range;
    const keys = []; for (let i = R - 1; i >= 0; i--) { const k = addDays(today, -i); if (k >= b.birthDate) keys.push(k); }
    const stats = keys.map((k) => dayStats(b, by, k));
    const done = (n, off) => { const a = []; for (let i = off + n; i > off; i--) { const k = addDays(today, -i); if (k >= b.birthDate) a.push(dayStats(b, by, k)); } return a; };
    const last7 = done(7, 0), prev7 = done(7, 7);
    const cur = summarize(last7), before = summarize(prev7), period = summarize(stats.filter((s) => s.key !== today));
    const enough = cur.days >= 3;
    const obs = enough ? observations(b, last7, prev7, cur) : [];

    const seg = BT.log.viewSeg('patterns');
    const lead = obs[0];
    const head = BT.ui.head(b, { title: enough && lead ? lead.title : 'الأنماط', sub: enough && lead ? lead.text : 'ما يكشفه سجل ' + esc(b.name) + ' عن يومه', extra: seg });

    if (!enough) {
      const need = 3 - cur.days;
      return head + '<main class="wrap"><section class="sec empty-log">' + BT.moon.mini(cur.days / 3) +
        '<h2>نحتاج بضعة أيام من التسجيل</h2>' +
        '<p>تظهر الأنماط بعد تسجيل ٣ أيام على الأقل خلال الأسبوع الأخير. ' + (cur.days ? 'لديكم ' + BT.plural(cur.days, 'day', true) + ' حتى الآن، ' : '') + 'بقي ' + BT.plural(need, 'day', true) + '.</p>' +
        '<a class="btn" href="#log">إلى السجل اليومي</a></section>' + BT.ui.disclaimer + '</main>';
    }

    const kpi = (label, val, unitTxt, c, p, fmt) => {
      let ch = '';
      if (c != null && p != null && p > 0) {
        const pct = (c - p) / p;
        if (Math.abs(pct) >= 0.05) ch = '<small class="chg ' + (pct > 0 ? 'up' : 'down') + '">' + (pct > 0 ? 'أكثر' : 'أقل') + ' بـ' + fmt(Math.abs(c - p)) + ' من الأسبوع السابق</small>';
        else ch = '<small class="chg">مثل الأسبوع السابق تقريبًا</small>';
      }
      return '<div class="kpi"><small>' + label + '</small><b>' + (val == null ? '—' : val) + (val == null ? '' : '<span>' + unitTxt + '</span>') + '</b>' + ch + '</div>';
    };
    const ns = normFor(BT.NORMS.sleep, corrMonths(b));
    return head + '<main class="wrap">' +
      '<div class="seg range-seg" role="group" aria-label="المدة">' + [7, 14, 30].map((r) => '<button type="button" data-irange="' + r + '" aria-pressed="' + (R === r) + '">آخر ' + (r === 7 ? num(7) + ' أيام' : num(r) + ' يومًا') + '</button>').join('') + '</div>' +
      '<section class="sec" aria-labelledby="k-h"><div class="sec-h"><h2 id="k-h">متوسط اليوم</h2><small>آخر ٧ أيام مكتملة</small></div><div class="kpis">' +
      kpi('النوم', cur.sleep ? hours(cur.sleep) : null, 'ساعة', cur.sleep, before.sleep, (x) => dur(x)) +
      kpi(corrMonths(b) >= 12 ? 'الوجبات' : 'الرضعات', cur.feeds ? BT.dec(cur.feeds, 1) : null, 'يوميًا', cur.feeds, before.feeds, (x) => BT.dec(x, 1)) +
      kpi('بين الرضعات', cur.gap ? dur(cur.gap) : null, '', cur.gap, before.gap, (x) => dur(x)) +
      kpi('الحفاضات', cur.diapers ? BT.dec(cur.diapers, 1) : null, 'يوميًا', cur.diapers, before.diapers, (x) => BT.dec(x, 1)) +
      '</div></section>' +
      (obs.length > 1 ? '<section class="sec" aria-labelledby="o-h"><div class="sec-h"><h2 id="o-h">ملاحظات</h2></div><div class="obs">' +
        obs.slice(1).map((o) => '<div class="ob ' + (o.tone || '') + '">' + icon(o.k) + '<div><b>' + o.title + '</b><p>' + o.text + '</p></div></div>').join('') + '</div></section>' : '') +
      '<section class="sec" aria-labelledby="sl-h"><div class="sec-h"><h2 id="sl-h">خط النوم</h2><small>كل سطر يوم كامل</small></div>' + sleepChart(stats) + '</section>' +
      '<section class="sec" aria-labelledby="tr-h"><div class="sec-h"><h2 id="tr-h">الاتجاه اليومي</h2></div>' +
      bars('ساعات النوم', stats, (s) => (s.hasSleep ? s.sleepMs / 36e5 : null), (v) => BT.dec(v, 1), 'var(--ink)', ns ? [ns.lo, ns.hi] : null) +
      bars(corrMonths(b) >= 12 ? 'الوجبات' : 'الرضعات', stats, (s) => (s.hasFeed ? s.feeds.length : null), (v) => num(v), 'var(--coral)') +
      bars('الحفاضات', stats, (s) => (s.hasDiaper ? s.diapers : null), (v) => num(v), 'var(--sky-mid)') +
      (ns ? '<p class="chart-cap">المنطقة المظللة في النوم: المدى المعتاد لهذا العمر (' + num(ns.lo) + '–' + num(ns.hi) + ' ساعة).</p>' : '') + '</section>' +
      weekly(b, by) +
      '<p class="chart-cap" style="margin-top:20px">المتوسطات محسوبة من الأيام التي فيها تسجيل فقط، ولا يدخل فيها اليوم الحالي. المدى المعتاد للنوم: الأكاديمية الأمريكية لطب النوم ومؤسسة النوم الوطنية؛ للرضاعة والحفاضات: الأكاديمية الأمريكية لطب الأطفال.</p>' +
      BT.ui.disclaimer + '</main>';
  }

  // One line per day, midnight to midnight, time running right → left: sleep as pills, feeds as dots
  function dayLine(s) {
    const t1 = s.t0 + DAY, now = Date.now(), today = now < t1 && now >= s.t0;
    const blocks = s.sleeps.map((e) => [Math.max(e.t, s.t0), Math.min(e.end, t1, now), e.kind]);
    const tm = BT.log.timerOf(BT.ui.active(), 'sleep');
    if (tm && tm.start < t1 && now > s.t0) blocks.push([Math.max(tm.start, s.t0), Math.min(now, t1), 'live']);
    const pc = (t) => ((t - s.t0) / DAY * 100).toFixed(2) + '%';
    return '<span class="sl-track"><i class="sl-line" style="width:' + (today ? pc(now) : '100%') + '"></i>' +
      blocks.filter(([a, z]) => z > a).map(([a, z, k]) => '<i class="blk ' + (k === 'night' ? 'night' : k === 'live' ? 'live' : 'nap') + '" style="inset-inline-start:' + pc(a) + ';width:' + Math.max(1.4, (z - a) / DAY * 100).toFixed(2) + '%"></i>').join('') +
      s.feeds.map((e) => '<i class="feed" style="inset-inline-start:' + pc(e.t) + '"></i>').join('') + '</span>';
  }
  const ticks = () => { const T = [[0, '١٢ ص'], [25, '٦ ص'], [50, '١٢ م'], [75, '٦ م'], [100, '١٢ ص']]; return '<div class="sl-row sl-axis" aria-hidden="true"><span class="sl-day"></span><span class="sl-track">' + T.map(([p, t]) => '<b style="inset-inline-start:' + p + '%">' + t + '</b>').join('') + '</span></div>'; };
  const key = (split) => '<div class="sl-key"><span><i class="blk night"></i>' + (split ? 'نوم الليل' : 'نوم') + '</span>' + (split ? '<span><i class="blk nap"></i>قيلولة</span>' : '') + '<span><i class="feed"></i>رضعة أو وجبة</span></div>';
  const dayName = (k) => (k === keyOf(BT.today()) ? 'اليوم' : esc(weekday(k)));
  function sleepChart(stats) {
    return '<div class="sl split">' + stats.slice().reverse().map((s) => '<div class="sl-row"><span class="sl-day">' + (stats.length > 7 ? esc(weekday(s.key)) + ' <small>' + num(BT.parseYmd(s.key).getDate()) + '</small>' : dayName(s.key)) + '</span>' + dayLine(s) + '</div>').join('') + ticks() + key(true) + '</div>';
  }
  // The same lines for the السجل tab, where each one opens its day
  function week(b, keys) {
    const by = index(b), stats = keys.map((k) => dayStats(b, by, k));
    const longest = Math.max(0, ...stats.map((s) => (s.longest ? s.longest.end - s.longest.t : 0)));
    return { longest, html: (sel) => '<div class="sl wk-lines" role="group" aria-label="أيام الأسبوع">' + stats.map((s) => '<button class="sl-row" data-day="' + s.key + '" aria-pressed="' + (s.key === sel) + '" aria-label="' + esc(weekday(s.key) + ' ' + BT.fmtDay(BT.parseYmd(s.key))) + '"><span class="sl-day">' + dayName(s.key) + '</span>' + dayLine(s) + '</button>').join('') + ticks() + key(false) + '</div>' };
  }

  // Daily bars, oldest on the right (RTL), with an optional shaded typical range
  function bars(title, stats, get, fmt, color, band) {
    const vals = stats.map(get), max = Math.max(1, ...vals.filter((v) => v != null), band ? band[1] : 0) * 1.12;
    const showVals = stats.length <= 14, today = keyOf(BT.today());
    return '<div class="bars-card"><p class="bars-t">' + title + '</p><div class="bars" style="--c:' + color + '">' +
      (band ? '<div class="band-zone" style="bottom:' + (band[0] / max * 100).toFixed(1) + '%;height:' + ((band[1] - band[0]) / max * 100).toFixed(1) + '%"></div>' : '') +
      stats.map((s, i) => {
        const v = vals[i];
        return '<div class="col' + (s.key === today ? ' today' : '') + '" title="' + esc(BT.fmtDay(BT.parseYmd(s.key))) + '">' +
          (v == null ? '<i class="none"></i>' : '<i style="height:' + Math.max(2, v / max * 100).toFixed(1) + '%">' + (showVals ? '<em>' + fmt(v) + '</em>' : '') + '</i>') +
          '<span>' + (s.key === today ? 'اليوم' : showVals || i % 5 === 0 ? num(BT.parseYmd(s.key).getDate()) : '') + '</span></div>';
      }).join('') + '</div></div>';
  }

  // Weekly summaries, Sunday to Saturday, last four weeks
  function weekly(b, by) {
    const today = BT.today(), sun = new Date(today); sun.setDate(today.getDate() - today.getDay());
    const todayKey = keyOf(today), rows = [];
    for (let w = 0; w < 4; w++) {
      const start = new Date(sun); start.setDate(sun.getDate() - 7 * w);
      const ks = []; for (let i = 0; i < 7; i++) { const d = new Date(start); d.setDate(start.getDate() + i); const k = keyOf(d); if (k < todayKey && k >= b.birthDate) ks.push(k); }
      const sm = summarize(ks.map((k) => dayStats(b, by, k)));
      const end = new Date(start); end.setDate(start.getDate() + 6);
      const label = w === 0 ? 'هذا الأسبوع' : w === 1 ? 'الأسبوع الماضي' : BT.fmtDay(start) + ' – ' + BT.fmtDay(end);
      rows.push('<tr><td>' + esc(label) + (w === 0 && sm.days ? ' <small>(حتى أمس)</small>' : '') + '</td><td>' + (sm.sleep ? dur(sm.sleep) : '—') + '</td><td>' + (sm.feeds ? BT.dec(sm.feeds, 1) : '—') + '</td><td>' + (sm.diapers ? BT.dec(sm.diapers, 1) : '—') + '</td></tr>');
    }
    return '<section class="sec" aria-labelledby="w-h"><div class="sec-h"><h2 id="w-h">ملخص الأسابيع</h2><small>من الأحد إلى السبت</small></div>' +
      '<div class="scroll"><table class="wk"><thead><tr><th>الأسبوع</th><th>النوم يوميًا</th><th>' + (corrMonths(b) >= 12 ? 'الوجبات' : 'الرضعات') + '</th><th>الحفاضات</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div></section>';
  }

  function mount(b) {
    $$('[data-irange]').forEach((x) => (x.onclick = () => { vui.range = +x.dataset.irange; BT.ui.render(); }));
  }

  BT.insights = { view, mount, week, dayStats, summarize };
})(window.BT);
