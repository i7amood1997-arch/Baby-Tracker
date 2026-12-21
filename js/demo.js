/* نَمَا — sample babies for trying the app. Dates are relative to today so the
   demo always looks current. Every record carries demo:true so it can be removed
   without touching real data. Later stages add sample logs and measurements here. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  function make() {
    const t = BT.today();
    const back = (months, days) => { const d = BT.addMonths(t, -months); d.setDate(d.getDate() - days); return BT.ymd(d); };
    return [
      {
        id: 'demo-layan', demo: true, name: 'ليان', sex: 'f',
        birthDate: back(4, 3), birthTime: '04:35', gaWeeks: 36,
        weight: 2.65, length: 46.5, head: 32.5, photo: '', createdAt: Date.now(),
      },
      {
        id: 'demo-yousif', demo: true, name: 'يوسف', sex: 'm',
        birthDate: back(31, 12), birthTime: '22:10', gaWeeks: 40,
        weight: 3.4, length: 51, head: 35, photo: '', createdAt: Date.now() - 1,
      },
    ];
  }
  /* Sample measurements at typical check-up ages, following a steady path on the WHO
     curves (z-scores below) with a little natural wobble. */
  const PATHS = {
    'demo-layan': { weight: [-0.55, -0.35], length: [-0.3, -0.2], head: [0.05, 0.15] },
    'demo-yousif': { weight: [0.35, 0.45], length: [0.6, 0.5], head: [0.2, 0.25] },
  };
  const VISITS = [14, 30, 61, 91, 122, 183, 274, 365, 456, 548, 730, 913];
  function growth(babies) {
    const out = [], t = BT.today();
    babies.forEach((b) => {
      const path = PATHS[b.id];
      if (!path) return;
      const birth = BT.parseYmd(b.birthDate), age = BT.dayDiff(birth, t);
      VISITS.filter((v) => v <= age).forEach((v, i) => {
        const d = new Date(birth.getFullYear(), birth.getMonth(), birth.getDate() + v), date = BT.ymd(d);
        const a = BT.growth.ageDays(b, date);
        if (a.day < 0) return;
        const rec = { id: 'demo-g-' + b.id.slice(5) + '-' + v, babyId: b.id, date, note: i === 0 ? 'زيارة المركز الصحي' : '', demo: true, createdAt: Date.now() + i };
        Object.keys(BT.growth.METRICS).forEach((k, j) => {
          const [z0, z1] = path[k], f = Math.min(1, a.day / 900);
          const z = z0 + (z1 - z0) * f + Math.sin(v * 0.37 + j * 2.1) * 0.08;
          const val = BT.growth.valueAt(BT.growth.lms(BT.growth.METRICS[k].table, b.sex, a.day), z);
          rec[k] = k === 'weight' ? Math.round(val * 100) / 100 : Math.round(val * 10) / 10;
        });
        if (v > 400) rec.head = v % 2 ? rec.head : null; // head is measured less often after the first year
        out.push(rec);
      });
    });
    return out;
  }
  /* Sample daily logs for the last two weeks (only what has already happened).
     Times are "HH:MM" on that day; a sleep can run past midnight. */
  const DAY_PLAN = {
    'demo-layan': [
      ['breast', '02:15', 0, { right: 12, left: 8, lastSide: 'l' }],
      ['diaper', '02:40', 0, { kind: 'wet' }], ['sleep', '02:45', '06:30', { kind: 'night' }],
      ['breast', '06:40', 0, { right: 10, left: 14, lastSide: 'l' }], ['diaper', '07:00', 0, { kind: 'both', color: 'yellow', texture: 'soft' }],
      ['sleep', '08:20', '09:50', { kind: 'nap' }], ['breast', '09:50', 0, { right: 15, left: 9, lastSide: 'r' }],
      ['tummy', '10:30', '10:36', {}], ['diaper', '11:00', 0, { kind: 'wet' }], ['bottle', '12:30', 0, { amount: 90, milk: 'breast' }],
      ['sleep', '12:50', '14:50', { kind: 'nap' }], ['mood', '15:00', 0, { mood: 'happy' }], ['diaper', '15:05', 0, { kind: 'wet' }],
      ['breast', '15:30', 0, { right: 11, left: 11, lastSide: 'l' }], ['sleep', '16:20', '17:15', { kind: 'nap' }], ['tummy', '17:20', '17:27', {}],
      ['cry', '18:10', 0, { mins: 25 }], ['diaper', '18:00', 0, { kind: 'dirty', color: 'yellow', texture: 'liquid' }], ['breast', '18:45', 0, { right: 13, left: 10, lastSide: 'l' }],
      ['bath', '19:30', 0, {}], ['diaper', '20:00', 0, { kind: 'wet' }], ['breast', '20:30', 0, { right: 14, left: 12, lastSide: 'r' }],
      ['sleep', '20:55', '+02:10', { kind: 'night' }],
    ],
    'demo-yousif': [
      ['diaper', '07:00', 0, { kind: 'wet' }],
      ['solid', '07:30', 0, { food: 'لبنة وخبز', amount: 'نصف رغيف', reaction: 'liked' }], ['mood', '10:00', 0, { mood: 'happy' }],
      ['diaper', '11:00', 0, { kind: 'dirty', color: 'brown', texture: 'formed' }], ['solid', '12:30', 0, { food: 'رز ودجاج', amount: 'صحن صغير', reaction: 'ok' }],
      ['sleep', '13:30', '15:00', { kind: 'nap' }], ['solid', '16:00', 0, { food: 'موز', reaction: 'liked' }], ['diaper', '16:30', 0, { kind: 'wet' }],
      ['solid', '19:00', 0, { food: 'شوربة عدس', amount: '٤ ملاعق', reaction: 'disliked' }], ['bath', '19:45', 0, {}],
      ['diaper', '20:15', 0, { kind: 'wet' }], ['sleep', '20:30', '+06:45', { kind: 'night' }],
    ],
  };
  // A sleep going on right now becomes a running timer (collected in `live`)
  function days(babies, live = []) {
    const out = [], now = Date.now();
    babies.forEach((b) => {
      const plan = DAY_PLAN[b.id];
      if (!plan) return;
      for (let back = 13; back >= 0; back--) {
        const base = BT.today(); base.setDate(base.getDate() - back);
        const key = BT.ymd(base), at = (hm, j) => { const next = hm[0] === '+', [h, m] = hm.replace('+', '').split(':').map(Number); return new Date(base.getFullYear(), base.getMonth(), base.getDate() + (next ? 1 : 0), h, m + j).getTime(); };
        const events = [];
        plan.forEach(([type, start, end, extra], i) => {
          const j = ((i * 7 + back * 13) % 11) - 5; // small day-to-day variation, in minutes
          const t = at(start, j);
          // naps grow a little longer over the fortnight, so the patterns view has a trend to show
          const e = end ? at(end, j + (extra.kind === 'nap' ? Math.round((13 - back) * 1.6) : 0)) : null;
          if (type === 'sleep' && t < now && e > now) live.push({ id: b.id + '_sleep', babyId: b.id, type, start: t, demo: true });
          if ((e || t) > now || t < BT.parseYmd(b.birthDate).getTime()) return;
          const ev = { id: 'demo-e-' + b.id.slice(5) + '-' + key + '-' + i, type, t, note: '', ...extra };
          if (e) ev.end = e;
          if (type === 'breast') { ev.left *= 60; ev.right *= 60; ev.end = t + ev.left * 1000 + ev.right * 1000; }
          events.push(ev);
        });
        if (events.length) out.push({ id: b.id + '_' + key, babyId: b.id, date: key, events, demo: true });
      }
    });
    return out;
  }
  /* Milestones already reached: every checkpoint before the current one, plus some of
     the one being worked toward, dated a little before each checkpoint age. */
  function milestones(babies) {
    const out = [];
    babies.forEach((b) => {
      const birth = BT.parseYmd(b.birthDate), corr = BT.growth.ageDays(b, BT.ymd(BT.today())).day / 30.4375;
      const early = BT.isPreterm(b) ? (40 - b.gaWeeks) * 7 : 0;
      BT.expect.CHECKS.forEach((c) => {
        const items = BT.expect.allItems(c);
        const take = c <= corr ? items : c - corr < 2.5 ? items.filter((_, i) => i % 3 === 0) : [];
        take.forEach((it, i) => {
          const ageDays = Math.min(Math.round((c - 0.6 + (i % 4) * 0.15) * 30.4375 + early), BT.dayDiff(birth, BT.today()) - 2 - (i % 6) * 3);
          const d = new Date(birth.getFullYear(), birth.getMonth(), birth.getDate() + ageDays);
          out.push({ id: b.id + '_' + it.id, babyId: b.id, mid: it.id, date: BT.ymd(d), note: '', photo: '', demo: true });
        });
      });
    });
    return out;
  }
  /* Health records: vaccines given on time (the visit just due is left open), a couple
     of doctor visits, a question, teeth that have come in, and one past cold. */
  function health(babies) {
    return babies.map((b) => {
      const birth = BT.parseYmd(b.birthDate), today = BT.today(), r = { id: b.id, babyId: b.id, vax: {}, visits: [], questions: [], teeth: {}, allergies: [], illnesses: [], meds: [], demo: true };
      const on = (days) => BT.ymd(new Date(birth.getFullYear(), birth.getMonth(), birth.getDate() + days));
      BT.VACCINES.visits.forEach((v) => {
        const due = BT.addMonths(birth, v.months);
        if (BT.dayDiff(due, today) > 10) v.doses.forEach((d) => { if (!d.optional) r.vax[d.id] = { date: BT.ymd(new Date(due.getFullYear(), due.getMonth(), due.getDate() + 2)), place: 'المركز الصحي', note: '' }; });
      });
      r.visits.push({ id: 'dv1', date: on(14), who: 'المركز الصحي', reason: 'checkup', notes: 'فحص الأسبوعين: الوزن جيد، والسرة نظيفة.' });
      if (BT.dayDiff(birth, today) > 70) r.visits.push({ id: 'dv2', date: on(62), who: 'المركز الصحي', reason: 'vaccine', notes: 'تطعيمات الشهر الثاني. حرارة خفيفة في المساء زالت في اليوم التالي.' });
      if (b.id === 'demo-layan') r.questions.push({ id: 'q1', text: 'متى نبدأ الطعام الصلب؟', done: false }, { id: 'q2', text: 'هل تحتاج فيتامين د؟', done: true });
      if (b.id === 'demo-yousif') {
        BT.health.TEETH.forEach((t) => { const [lo, hi] = BT.health.ERUPT[t.jaw][t.n]; const m = (lo + hi) / 2; if (m < 26) r.teeth[t.id] = on(Math.round(m * 30.4) + (t.side === 'l' ? 5 : 0)); });
        const s = new Date(today); s.setDate(s.getDate() - 40); const e = new Date(today); e.setDate(e.getDate() - 34);
        r.illnesses.push({ id: 'il1', name: 'نزلة برد', start: BT.ymd(s), end: BT.ymd(e), notes: 'سعال خفيف وسيلان أنف' });
      }
      return r;
    });
  }
  /* A few memories (without photos) and reminders switched on */
  function journal(babies) {
    const out = [];
    babies.forEach((b) => {
      const birth = BT.parseYmd(b.birthDate), age = BT.dayDiff(birth, BT.today());
      const on = (d) => BT.ymd(new Date(birth.getFullYear(), birth.getMonth(), birth.getDate() + d));
      const list = b.id === 'demo-layan'
        ? [[0, 'يوم الولادة', 'وصلت ليان في الرابعة والنصف فجرًا، وكان أول من حملها بابا.'], [70, 'أول ابتسامة', 'ابتسمت لجدتها وهي تغني لها.'], [118, 'أول ضحكة', 'ضحكت بصوت عالٍ عندما لعبنا الاختباء والظهور.']]
        : [[0, 'يوم الولادة', ''], [215, 'أول سن', 'القاطع السفلي ظهر بعد ليلة متعبة.'], [380, 'أول خطوة', 'ثلاث خطوات من الكنبة إلى ماما!'], [560, 'أول يوم عيد', 'لبس ثوبه الجديد ووزّع الحلوى.']];
      list.filter(([d]) => d <= age).forEach(([d, t, n], i) => out.push({ id: 'demo-j-' + b.id.slice(5) + '-' + i, babyId: b.id, date: on(d), title: t, note: n, photo: '', demo: true, createdAt: i }));
    });
    return out;
  }
  function reminders(babies) {
    return [].concat(...babies.map((b) => [
      { id: b.id + '_vax', babyId: b.id, kind: 'vax', on: true, days: 3, demo: true },
      ...(b.id === 'demo-layan' ? [{ id: b.id + '_feed', babyId: b.id, kind: 'feed', on: true, every: 180, demo: true }] : []),
    ]));
  }
  BT.demo = { make, growth, days, milestones, health, journal, reminders };
})(window.BT);
