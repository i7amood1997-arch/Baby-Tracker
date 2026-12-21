/* Childhood vaccination schedule, Kingdom of Bahrain (0–6 years).

   Source: Ministry of Health, "Recommended Immunization Schedule for the Kingdom of
   Bahrain" (moh.gov.bh / health.gov.bh). Parents are told in the app to confirm every dose
   with their health centre, because the Ministry updates the schedule.

   STATUS OF THIS FILE: provisional. Items marked verify: true could not yet be checked
   against the Ministry's current PDF and must be confirmed before relying on them.

   Vaccines follow chronological age (not corrected age), including for preterm babies.
   Each dose id is stable: saved records refer to it. */
window.BT = window.BT || {};
window.BT.VACCINES = {
  version: 'provisional',
  source: 'وزارة الصحة، مملكة البحرين: جدول التطعيمات الموصى به',
  visits: [
    { key: 'birth', months: 0, doses: [
      { id: 'hepb0', name: 'التهاب الكبد الوبائي ب', abbr: 'HepB', dose: 'جرعة الولادة' },
      { id: 'bcg', name: 'السل (BCG)', abbr: 'BCG', dose: 'جرعة واحدة', note: 'للمواليد من دول ينتشر فيها السل فقط', optional: true },
    ] },
    { key: 'm2', months: 2, doses: [
      { id: 'hexa1', name: 'السداسي (الدفتيريا والكزاز والسعال الديكي والمستدمية النزلية والتهاب الكبد ب وشلل الأطفال)', abbr: 'DTaP-Hib-HepB-IPV', dose: 'الجرعة الأولى' },
      { id: 'pcv1', name: 'المكورات الرئوية', abbr: 'PCV', dose: 'الجرعة الأولى' },
      { id: 'rota1', name: 'الفيروس العجلي (الروتا)', abbr: 'Rota', dose: 'الجرعة الأولى', note: 'بالفم' },
    ] },
    { key: 'm4', months: 4, doses: [
      { id: 'hexa2', name: 'السداسي', abbr: 'DTaP-Hib-HepB-IPV', dose: 'الجرعة الثانية' },
      { id: 'pcv2', name: 'المكورات الرئوية', abbr: 'PCV', dose: 'الجرعة الثانية' },
      { id: 'rota2', name: 'الفيروس العجلي (الروتا)', abbr: 'Rota', dose: 'الجرعة الثانية', note: 'بالفم' },
      { id: 'opv1', name: 'شلل الأطفال الفموي', abbr: 'OPV', dose: 'الجرعة الأولى', verify: true },
    ] },
    { key: 'm6', months: 6, doses: [
      { id: 'hexa3', name: 'السداسي', abbr: 'DTaP-Hib-HepB-IPV', dose: 'الجرعة الثالثة', verify: true },
      { id: 'opv2', name: 'شلل الأطفال الفموي', abbr: 'OPV', dose: 'الجرعة الثانية', verify: true },
      { id: 'pcv3', name: 'المكورات الرئوية', abbr: 'PCV', dose: 'الجرعة الثالثة', verify: true },
    ] },
    { key: 'm12', months: 12, doses: [
      { id: 'mmr1', name: 'الحصبة والنكاف والحصبة الألمانية', abbr: 'MMR', dose: 'الجرعة الأولى' },
      { id: 'var1', name: 'الجديري المائي', abbr: 'Varicella', dose: 'الجرعة الأولى', verify: true },
      { id: 'pcvb', name: 'المكورات الرئوية', abbr: 'PCV', dose: 'الجرعة المنشطة', verify: true },
      { id: 'hepa1', name: 'التهاب الكبد الوبائي أ', abbr: 'HepA', dose: 'الجرعة الأولى', verify: true },
    ] },
    { key: 'm18', months: 18, doses: [
      { id: 'dtp4', name: 'الدفتيريا والكزاز والسعال الديكي والمستدمية النزلية وشلل الأطفال', abbr: 'DTaP-Hib-IPV', dose: 'الجرعة المنشطة الأولى', verify: true },
      { id: 'hepa2', name: 'التهاب الكبد الوبائي أ', abbr: 'HepA', dose: 'الجرعة الثانية', verify: true },
      { id: 'mmr2', name: 'الحصبة والنكاف والحصبة الألمانية', abbr: 'MMR', dose: 'الجرعة الثانية', verify: true },
    ] },
    { key: 'm24', months: 24, doses: [
      { id: 'mcv', name: 'الحمى الشوكية (المكورات السحائية)', abbr: 'MCV4', dose: 'جرعة واحدة', verify: true },
    ] },
    { key: 'm36', months: 36, doses: [
      { id: 'var2', name: 'الجديري المائي', abbr: 'Varicella', dose: 'الجرعة الثانية' },
    ] },
    { key: 'y4', months: 48, doses: [
      { id: 'polio5', name: 'شلل الأطفال', abbr: 'IPV/OPV', dose: 'الجرعة المنشطة', note: 'بين ٤ و٥ سنوات' },
      { id: 'dtp5', name: 'الدفتيريا والكزاز والسعال الديكي', abbr: 'DTaP', dose: 'الجرعة المنشطة الثانية', verify: true },
    ] },
  ],
};
