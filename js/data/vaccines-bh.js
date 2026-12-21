/* Childhood vaccination schedule, Kingdom of Bahrain (birth to 5 years).

   Source: Ministry of Health, "Recommended Immunization Schedule for the Expanded Program
   on Immunization in Kingdom of Bahrain" — CHILDREN table, as published at
   https://www.moh.gov.bh/Content/Upload/File/638771217724743135-Recommended-Immunization-Schedule-for-the-Kingdom-of-Bahrain.pdf
   (checked December 2026). Ages, vaccines and dose names are copied from that table.
   Notes kept from the document:
   - BCG only for newborns born to parents originally from endemic countries.
   - 6 months: the table names the vaccine "(DTaP-Hib-Hep B-IPV) (as Pentavalent)".
   - 18 months: "Tetravalent (DPT, Hib), or Pentavalent (DTP-Hib-Hep B) according to availability".
   - 4–5 years: MMR only "if no document of 2 valid doses of MMR vaccination previously".
   - Seasonal influenza is recommended every season for children ≥6 months and ≤5 years.
   The Ministry updates its schedule; the app tells parents to confirm with their health
   centre. Vaccines follow chronological age, including for preterm babies.
   Dose ids are stable: saved records refer to them. */
window.BT = window.BT || {};
window.BT.VACCINES = {
  version: 'MOH Bahrain EPI schedule (checked 2026-12)',
  source: 'وزارة الصحة، مملكة البحرين: جدول التطعيمات الموصى به لبرنامج التطعيم الموسّع',
  flu: 'يُوصى بلقاح الإنفلونزا الموسمية كل موسم للأطفال من عمر ٦ أشهر حتى ٥ سنوات.',
  visits: [
    { key: 'birth', months: 0, doses: [
      { id: 'hepb0', name: 'التهاب الكبد الوبائي ب', abbr: 'HepB', dose: 'جرعة الولادة' },
      { id: 'bcg', name: 'السل (BCG)', abbr: 'BCG', dose: 'جرعة واحدة', note: 'للمواليد من آباء أصلهم من دول ينتشر فيها السل فقط', optional: true },
    ] },
    { key: 'm2', months: 2, doses: [
      { id: 'hexa1', name: 'السداسي (الدفتيريا والكزاز والسعال الديكي والمستدمية النزلية ب والتهاب الكبد ب وشلل الأطفال المعطّل)', abbr: 'DTaP-Hib-HepB-IPV', dose: 'الجرعة الأولى' },
      { id: 'pcv1', name: 'المكورات الرئوية المقترن', abbr: 'PCV', dose: 'الجرعة الأولى' },
      { id: 'rota1', name: 'الفيروس العجلي (الروتا)', abbr: 'Rota', dose: 'الجرعة الأولى', note: 'بالفم' },
    ] },
    { key: 'm4', months: 4, doses: [
      { id: 'hexa2', name: 'السداسي', abbr: 'DTaP-Hib-HepB-IPV', dose: 'الجرعة الثانية' },
      { id: 'opv2', name: 'شلل الأطفال الفموي', abbr: 'OPV', dose: 'الجرعة الثانية' },
      { id: 'pcv2', name: 'المكورات الرئوية المقترن', abbr: 'PCV', dose: 'الجرعة الثانية' },
      { id: 'rota2', name: 'الفيروس العجلي (الروتا)', abbr: 'Rota', dose: 'الجرعة الثانية', note: 'بالفم' },
    ] },
    { key: 'm6', months: 6, doses: [
      { id: 'hexa3', name: 'الخماسي (الدفتيريا والكزاز والسعال الديكي والمستدمية النزلية ب والتهاب الكبد ب)', abbr: 'DTaP-Hib-HepB', dose: 'الجرعة الثالثة' },
      { id: 'opv3', name: 'شلل الأطفال الفموي', abbr: 'OPV', dose: 'الجرعة الثالثة' },
    ] },
    { key: 'm12', months: 12, doses: [
      { id: 'mmr1', name: 'الحصبة والنكاف والحصبة الألمانية', abbr: 'MMR', dose: 'الجرعة الأولى' },
      { id: 'var1', name: 'الجديري المائي', abbr: 'Varicella', dose: 'الجرعة الأولى' },
    ] },
    { key: 'm15', months: 15, doses: [
      { id: 'pcvb', name: 'المكورات الرئوية المقترن', abbr: 'PCV', dose: 'الجرعة المنشطة' },
      { id: 'hepa1', name: 'التهاب الكبد الوبائي أ', abbr: 'HepA', dose: 'الجرعة الأولى' },
    ] },
    { key: 'm18', months: 18, doses: [
      { id: 'mmr2', name: 'الحصبة والنكاف والحصبة الألمانية', abbr: 'MMR', dose: 'الجرعة الثانية' },
      { id: 'dtpb1', name: 'الرباعي (الدفتيريا والكزاز والسعال الديكي والمستدمية النزلية ب)، أو الخماسي حسب التوفر', abbr: 'DPT-Hib / DTP-Hib-HepB', dose: 'الجرعة المنشطة الأولى' },
      { id: 'opvb1', name: 'شلل الأطفال الفموي', abbr: 'OPV', dose: 'الجرعة المنشطة الأولى' },
    ] },
    { key: 'm24', months: 24, doses: [
      { id: 'mcv', name: 'الحمى الشوكية (المكورات السحائية الرباعي المقترن)', abbr: 'MenACWY', dose: 'جرعة واحدة' },
      { id: 'hepa2', name: 'التهاب الكبد الوبائي أ', abbr: 'HepA', dose: 'الجرعة الثانية' },
    ] },
    { key: 'm36', months: 36, doses: [
      { id: 'var2', name: 'الجديري المائي', abbr: 'Varicella', dose: 'الجرعة الثانية' },
    ] },
    { key: 'y4', months: 48, doses: [
      { id: 'dtpb2', name: 'الرباعي (الدفتيريا والكزاز والسعال الديكي وشلل الأطفال المعطّل)', abbr: 'DTaP-IPV', dose: 'الجرعة المنشطة الثانية', note: 'بين ٤ و٥ سنوات' },
      { id: 'opvb2', name: 'شلل الأطفال الفموي', abbr: 'OPV', dose: 'الجرعة المنشطة الثانية', note: 'بين ٤ و٥ سنوات' },
      { id: 'mmrc', name: 'الحصبة والنكاف والحصبة الألمانية', abbr: 'MMR', dose: 'جرعة استدراكية', note: 'فقط إن لم تكن هناك وثيقة بجرعتين صالحتين سابقًا', optional: true },
    ] },
  ],
};
