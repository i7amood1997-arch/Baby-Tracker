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
  BT.demo = { make, growth };
})(window.BT);
