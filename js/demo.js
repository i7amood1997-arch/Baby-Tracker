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
  BT.demo = { make };
})(window.BT);
