/* Typical ranges used to put a baby's own patterns in context. These are broad guides
   for healthy children, not targets; the app always words them gently.
   Ages are in months (corrected age for preterm babies).

   Sleep (total hours per 24 h, naps included):
   - 0–3 months: 14–17 h — National Sleep Foundation recommendations (Hirshkowitz et al.,
     Sleep Health 2015). AASM does not give a range under 4 months.
   - 4–11 months: 12–16 h; 12–35 months: 11–14 h — American Academy of Sleep Medicine
     consensus (Paruthi et al., J Clin Sleep Med 2016), endorsed by the AAP.

   Milk feeds per day (breast or bottle), about — AAP / HealthyChildren.org:
   - first month: 8–12; 1–2 months: 7–9; 2–6 months: about 6–8. After 6 months feeds vary
     widely as solids start, so no range is shown.

   Wet diapers: from day 5 to about 6 months, 6 or more wet diapers a day is a reassuring
   sign of enough fluid — AAP / HealthyChildren.org. */
window.BT = window.BT || {};
window.BT.NORMS = {
  sleep: [
    { from: 0, to: 4, lo: 14, hi: 17 },
    { from: 4, to: 12, lo: 12, hi: 16 },
    { from: 12, to: 36, lo: 11, hi: 14 },
  ],
  feeds: [
    { from: 0, to: 1, lo: 8, hi: 12 },
    { from: 1, to: 2, lo: 7, hi: 9 },
    { from: 2, to: 6, lo: 6, hi: 8 },
  ],
  wet: { fromDay: 5, toMonths: 6, min: 6 },
};
