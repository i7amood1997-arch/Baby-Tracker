/* نَمَا — Stage 2: growth tracking against the WHO Child Growth Standards.
   Calculations (LMS → z-score → percentile), the النمو tab, its chart, the measurement
   form, and the growth card on the home screen. Uses helpers that app.js exposes as BT.ui. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, num, dec, icon, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---------- Reference ---------- */
  const METRICS = {
    weight: { table: 'wfa', label: 'الوزن', unit: 'كغ', places: 2, min: 0.3, max: 30, ph: '6.4' },
    length: { table: 'lhfa', label: 'الطول', unit: 'سم', places: 1, min: 25, max: 125, ph: '62.5' },
    head: { table: 'hcfa', label: 'محيط الرأس', unit: 'سم', places: 1, min: 18, max: 60, ph: '41' },
  };
  const KEYS = Object.keys(METRICS);
  const LINES = [3, 15, 50, 85, 97]; // the major percentile lines on WHO charts
  const ZL = { 3: -1.8808, 15: -1.0364, 50: 0, 85: 1.0364, 97: 1.8808 };
  const MAX_DAY = 1106; // data covers 0–36 months
  const DPM = 30.4375; // days per month

  /* ---------- Maths ---------- */
  // LMS parameters for an age in days, linearly interpolated between table rows.
  function lms(table, sex, day) {
    const rows = BT.WHO[table][sex === 'f' ? 'f' : 'm'];
    if (day < 0 || day > rows[rows.length - 1][0]) return null;
    let lo = 0, hi = rows.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (rows[mid][0] <= day) lo = mid; else hi = mid; }
    const a = rows[lo], b = rows[hi];
    if (a[0] === day || a === b) return a.slice(1);
    if (b[0] === day) return b.slice(1);
    const t = (day - a[0]) / (b[0] - a[0]);
    return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2]), a[3] + t * (b[3] - a[3])];
  }
  const valueAt = ([L, M, S], z) => (Math.abs(L) < 1e-6 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L));
  // WHO z-score; weight uses WHO's restricted method beyond ±3 SD (skewed tails).
  function zscore(y, p, restricted) {
    const [L, M, S] = p;
    let z = Math.abs(L) < 1e-6 ? Math.log(y / M) / S : (Math.pow(y / M, L) - 1) / (L * S);
    if (restricted && z > 3) { const s3 = valueAt(p, 3), s2 = valueAt(p, 2); z = 3 + (y - s3) / (s3 - s2); }
    if (restricted && z < -3) { const s3 = valueAt(p, -3), s2 = valueAt(p, -2); z = -3 + (y - s3) / (s2 - s3); }
    return z;
  }
  // Standard normal CDF (Abramowitz–Stegun 7.1.26, error < 1.5e-7)
  function cdf(z) {
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
    return z >= 0 ? (1 + e) / 2 : (1 - e) / 2;
  }

  /* Age in days used for comparison on a given date. Preterm babies use corrected age
     until 24 months of chronological age (AAP/WHO practice). */
  function ageDays(b, dateStr) {
    const birth = BT.parseYmd(b.birthDate), d = BT.parseYmd(dateStr);
    const chron = BT.dayDiff(birth, d);
    const corr = BT.isPreterm(b) && chron < 731;
    return { chron, day: corr ? chron - Math.round((40 - b.gaWeeks) * 7) : chron, corrected: corr };
  }

  // Full assessment of one value. Returns null when no comparison is possible.
  function assess(b, key, value, dateStr) {
    if (value === null || value === undefined || value === '' || !isFinite(value)) return null;
    const a = ageDays(b, dateStr);
    if (a.day < 0) return { na: 'early', ...a };
    if (a.day > MAX_DAY) return { na: 'old', ...a };
    const p = lms(METRICS[key].table, b.sex, a.day);
    const z = zscore(+value, p, key === 'weight');
    const pc = cdf(z) * 100;
    return { ...a, z, pc, band: LINES.filter((l) => z >= ZL[l]).length };
  }
  const pctText = (pc) => (pc < 1 ? 'أقل من ' + num(1) : pc > 99 ? 'أعلى من ' + num(99) : num(Math.round(pc)));
  // "المئين ٤٠", or "أقل من المئين ١" / "أعلى من المئين ٩٩" at the extremes
  const pctLabel = (pc) => (pc < 1 ? 'أقل من المئين ' + num(1) : pc > 99 ? 'أعلى من المئين ' + num(99) : 'المئين ' + num(Math.round(pc)));

  // Plain-language reading of a percentile, for parents. Never a diagnosis.
  function status(b, key, r) {
    const age = g(b, 'لعمره', 'لعمرها');
    if (r.pc < 3) return { tone: 'warn', text: 'أقل من المعدل المعتاد ' + age + '. يُستحسن مراجعة طبيب الأطفال للاطمئنان.' };
    if (r.pc > 97) return { tone: 'warn', text: 'أعلى من المعدل المعتاد ' + age + '. يُستحسن ذكر ذلك لطبيب الأطفال في الزيارة القادمة.' };
    if (r.pc < 15) return { tone: 'ok', text: 'ضمن المعدل الطبيعي ' + age + '، في الجزء الأدنى منه.' };
    if (r.pc > 85) return { tone: 'ok', text: 'ضمن المعدل الطبيعي ' + age + '، في الجزء الأعلى منه.' };
    return { tone: 'ok', text: 'ضمن المعدل الطبيعي ' + age + '.' };
  }

  /* ---------- Data ---------- */
  const st = () => BT.state;
  const recordsFor = (b) => st().growth.filter((r) => r.babyId === b.id).sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.createdAt || 0) - (y.createdAt || 0)));
  // Points for one measurement: the birth values from the profile, then saved records.
  function points(b, key) {
    const out = [];
    if (b[key]) out.push({ id: 'birth', date: b.birthDate, value: +b[key], birth: true });
    recordsFor(b).forEach((r) => { if (r[key] !== null && r[key] !== undefined && r[key] !== '') out.push({ id: r.id, date: r.date, value: +r[key] }); });
    return out.map((p) => ({ ...p, r: assess(b, key, p.value, p.date) }));
  }

  // Things worth a gentle flag for the latest value of a measurement.
  function flags(b, key) {
    const pts = points(b, key).filter((p) => p.r && !p.r.na);
    if (!pts.length) return [];
    const last = pts[pts.length - 1], m = METRICS[key], out = [];
    const s = status(b, key, last.r);
    if (s.tone === 'warn') out.push(m.label + ' ' + s.text);
    // Drop across two or more major percentile lines within the last six months.
    // Weight in the first two weeks is skipped: losing a little then is normal.
    const earlier = pts.slice(0, -1).filter((p) => BT.dayDiff(BT.parseYmd(p.date), BT.parseYmd(last.date)) <= 183 && !(key === 'weight' && p.r.chron < 14));
    const top = earlier.reduce((a, p) => (!a || p.r.band > a.r.band ? p : a), null);
    if (top && top.r.band - last.r.band >= 2) {
      out.push('انخفض ' + m.label + ' بشكل ملحوظ منذ ' + BT.fmtDate(BT.parseYmd(top.date)) + '، من حول المئين ' + pctText(top.r.pc) + ' إلى ' + pctLabel(last.r.pc) +
        '. تغيّر بهذا الحجم يستحق مراجعة طبيب الأطفال للاطمئنان.');
    }
    return out;
  }

  /* ---------- UI state ---------- */
  const ui = { metric: 'weight', range: 'auto', sel: null, draft: null, editId: null, warned: false };

  const fmtVal = (key, v) => dec(v, METRICS[key].places);
  const ageAt = (b, dateStr) => {
    const d = BT.parseYmd(dateStr), birth = BT.parseYmd(b.birthDate);
    return BT.dayDiff(birth, d) === 0 ? 'عند الولادة' : 'بعمر ' + BT.agePhrase(birth, d);
  };
  function changeText(key, a, b2) {
    const diff = b2.value - a.value, days = BT.dayDiff(BT.parseYmd(a.date), BT.parseYmd(b2.date));
    if (!days) return '';
    const word = diff > 0 ? 'زيادة ' : 'نقص ';
    const amt = key === 'weight' && Math.abs(diff) < 1 ? num(Math.round(Math.abs(diff) * 1000)) + ' غ' : dec(Math.abs(diff), METRICS[key].places) + ' ' + METRICS[key].unit;
    const span = days < 14 ? BT.plural(days, 'day', true) : days < 61 ? BT.plural(Math.round(days / 7), 'week', true) : BT.plural(Math.round(days / DPM), 'month', true);
    return (diff ? word + amt : 'بلا تغيير') + ' خلال ' + span;
  }

  /* ---------- The النمو tab ---------- */
  function view(b) {
    const key = ui.metric, m = METRICS[key];
    const pts = points(b, key), valid = pts.filter((p) => p.r && !p.r.na);
    const last = pts[pts.length - 1], prev = pts[pts.length - 2];
    const fl = flags(b, key);
    const recs = recordsFor(b).slice().reverse();

    let summary;
    if (!last) {
      summary = '<div class="g-sum empty"><h2>لم يُسجَّل ' + m.label + ' بعد</h2><p>أضيفوا أول قياس من بطاقة الطبيب أو الميزان المنزلي، وسنضعه على منحنى منظمة الصحة العالمية.</p></div>';
    } else {
      const r = last.r;
      const pill = r && !r.na ? ' · <span class="pc-pill">' + pctLabel(r.pc) + '</span>' : '';
      const note = !r ? '' : r.na === 'early' ? '<p class="g-status">' + g(b, 'لم يبلغ', 'لم تبلغ') + ' موعد الولادة المتوقع في تاريخ هذا القياس، لذلك لا تتوفر مقارنة.</p>'
        : r.na === 'old' ? '<p class="g-status">المقارنة متاحة حتى عمر ٣ سنوات.</p>'
        : '<p class="g-status ' + status(b, key, r).tone + '">' + esc(status(b, key, r).text) + '</p>';
      summary = '<div class="g-sum">' +
        '<p class="g-v"><span>آخر ' + m.label + '</span> <b>' + fmtVal(key, last.value) + '</b> ' + m.unit + pill + '</p>' +
        '<p class="g-when">' + esc(BT.fmtDate(BT.parseYmd(last.date))) + ' · ' + esc(ageAt(b, last.date)) + (prev ? ' · ' + changeText(key, prev, last) : '') + '</p>' + note + '</div>';
    }

    const rangeOpts = [['auto', 'تلقائي'], [6, num(6) + ' أشهر'], [12, 'سنة'], [24, 'سنتان'], [36, num(3) + ' سنوات']];
    return BT.ui.head(b, { ...finding(b, key, pts), extra: '<div class="seg g-tabs" role="group" aria-label="نوع القياس">' + KEYS.map((k) => '<button type="button" data-metric="' + k + '" aria-pressed="' + (k === key) + '">' + METRICS[k].label + '</button>').join('') + '</div>' }) +
      '<main class="wrap">' + moons(b, key, pts) +
      '<section class="g-top">' + summary + '<button class="btn" id="g-add">إضافة قياس</button></section>' +
      fl.map((t) => '<div class="note warn" role="status">' + icon('info') + '<span>' + esc(t) + '</span></div>').join('') +
      '<section class="sec" aria-labelledby="ch-h"><div class="sec-h"><h2 id="ch-h">على منحنى منظمة الصحة</h2></div>' +
      '<div class="chart-card">' +
      '<div class="seg range" role="group" aria-label="المدة الظاهرة">' + rangeOpts.map(([v, t]) => '<button type="button" data-range="' + v + '" aria-pressed="' + (String(ui.range) === String(v)) + '">' + t + '</button>').join('') + '</div>' +
      '<p class="readout" id="g-read" aria-live="polite"></p>' +
      '<div class="chart" id="g-chart" role="img" aria-label="منحنى ' + m.label + ' مع خطوط المئين ٣ و١٥ و٥٠ و٨٥ و٩٧"></div>' +
      '<p class="chart-cap">العمر بالأشهر' + (valid.length ? ' · المسوا أي نقطة لعرض تفاصيلها' : '') + (BT.isPreterm(b) ? ' · محسوب بالعمر المصحَّح حتى عمر سنتين' : '') + '</p>' +
      (key === 'length' && BT.ageInfo(b).months >= 18 ? '<p class="chart-cap">حتى عمر سنتين يُقاس الطول والطفل مستلقٍ، وبعدها تُقاس القامة وهو واقف، لذلك يظهر انتقال بسيط في المنحنى عند ٢٤ شهرًا.</p>' : '') +
      (valid.length ? '' : '<p class="chart-cap">' + (pts.length ? 'لا تتوفر نقاط يمكن وضعها على المنحنى بعد.' : 'ستظهر قياسات ' + esc(b.name) + ' هنا كنقاط على المنحنى.') + '</p>') +
      '</div></section>' +
      '<section class="sec" aria-labelledby="hist-h"><div class="sec-h"><h2 id="hist-h">كل القياسات</h2><small>' + (recs.length ? BT.plural(recs.length, 'measure', true) : '') + '</small></div>' +
      (recs.length || b.weight || b.length || b.head ? '<div class="rows">' + recs.map((r) => histRow(b, r)).join('') + birthRow(b) + '</div>'
        : '<p class="hint">لا توجد قياسات بعد.</p>') + '</section>' +
      '<section class="sec"><div class="note">' + icon('info') + '<span><b>ما معنى المئين؟</b> إذا كان ' + m.label + ' ' + esc(b.name) + ' عند المئين ٤٠، فهذا يعني أن ٤٠ من كل ١٠٠ ' + g(b, 'طفل', 'طفلة') + ' بالعمر نفسه أقل منه، و٦٠ أكثر. ' +
      'المهم أن يسير النمو على مسار ثابت تقريبًا، وليس أن يكون الرقم مرتفعًا.</span></div>' +
      '<p class="chart-cap" style="margin-top:12px">المصدر: معايير نمو الطفل، منظمة الصحة العالمية (٢٠٠٦).</p></section>' +
      BT.ui.disclaimer + '</main>';
  }
  /* The title says what has happened since birth, in words */
  function finding(b, key, pts) {
    const m = METRICS[key], std = 'مقارنة بمعايير منظمة الصحة العالمية ' + g(b, 'للأولاد', 'للبنات');
    const a = pts[0], z = pts[pts.length - 1], v = (p) => fmtVal(key, p.value) + ' ' + m.unit;
    if (!z || a === z || z.value <= a.value) return { title: 'النمو', sub: std };
    const from = a.birth ? 'عند الولادة' : 'في ' + BT.fmtDay(BT.parseYmd(a.date)), d = z.value - a.value, x = z.value / a.value;
    const his = (w) => w + g(b, 'ه', 'ها');
    const title = key === 'weight' ? (x >= 4 ? his('وزن') + ' ' + num(Math.floor(x)) + ' أضعاف وزن الولادة' : x >= 3 ? 'صار ' + his('وزن') + ' ثلاثة أضعاف' : x >= 2 ? 'تضاعف ' + his('وزن') : 'زاد ' + his('وزن') + ' ' + (d < 1 ? num(Math.round(d * 1000)) + ' غ' : dec(d, 1) + ' كغ'))
      : key === 'length' ? g(b, 'طال ', 'طالت ') + dec(d, 1) + ' سم' : 'كبر ' + his('محيط رأس') + ' ' + dec(d, 1) + ' سم';
    return { title: x >= 4 && key === 'weight' && !a.birth ? 'النمو' : title, sub: 'من ' + v(a) + ' ' + esc(from) + ' إلى ' + v(z) + '<br>' + std };
  }
  /* Birth inside now: weight is drawn by area, length and head by width */
  function moons(b, key, pts) {
    if (!pts.length) return '';
    const z = pts[pts.length - 1], a = pts[0], size = (v) => (key === 'weight' ? Math.sqrt(v / z.value) : v / z.value);
    let set = [z];
    if (a !== z && a.value < z.value * 0.985) {
      set = [a, z];
      const mid = pts.slice(1, -1).filter((p) => p.value > a.value && p.value < z.value).sort((p, q) => Math.abs(size(p.value) - (size(a.value) + 1) / 2) - Math.abs(size(q.value) - (size(a.value) + 1) / 2))[0];
      if (mid) set = [a, mid, z];
    }
    const R = 138, base = 292, W = 390, r = set.map((p) => size(p.value) * R);
    const when = (p) => (p === z && p.date === BT.ymd(BT.today()) ? 'الآن' : p.birth ? 'الولادة' : p === z ? 'آخر قياس' : BT.agePhrase(BT.parseYmd(b.birthDate), BT.parseYmd(p.date)).split(' و')[0]);
    const cls = set.length === 1 ? ['one'] : set.length === 2 ? ['one', 'three'] : ['one', 'two', 'three'];
    let c = '', t = '';
    for (let i = set.length - 1; i >= 0; i--) c += '<circle class="gm-' + cls[i] + '" cx="195" cy="' + (base - r[i]).toFixed(1) + '" r="' + r[i].toFixed(1) + '"/>';
    set.forEach((p, i) => {
      const top = base - 2 * r[i], room = i ? 2 * (r[i] - r[i - 1]) : 2 * r[0], big = i === 0 || i === set.length - 1;
      if (room < 38) return; // no space for a label between two circles: the sentence above carries it
      const y = i ? top + Math.min(room / 2, 34) + 4 : base - r[0], fs = i === 0 ? (r[0] > 50 ? 26 : 18) : room > 60 && big ? 24 : 16;
      t += '<text x="195" y="' + (y - (i ? 2 : 0)).toFixed(1) + '" class="gm-t ' + cls[i] + '"><tspan style="font-size:' + fs + 'px;font-weight:500">' + fmtVal(key, p.value) + '</tspan><tspan x="195" dy="' + (fs > 16 ? 20 : 16) + '">' + esc(when(p)) + '</tspan></text>';
    });
    return '<div class="gm" aria-hidden="true"><svg viewBox="0 0 ' + W + ' 300">' + c + t + '</svg></div>';
  }
  function chips(b, r) {
    return KEYS.filter((k) => r[k] !== null && r[k] !== undefined && r[k] !== '').map((k) => {
      const a = assess(b, k, +r[k], r.date);
      return '<span class="vchip"><span>' + METRICS[k].label + '</span> <b>' + fmtVal(k, r[k]) + '</b> ' + METRICS[k].unit +
        (a && !a.na ? ' <i>مئين ' + pctText(a.pc) + '</i>' : '') + '</span>';
    }).join('');
  }
  const histRow = (b, r) => '<button class="row hist" data-grec="' + esc(r.id) + '"><span class="grow"><b>' + esc(BT.fmtDate(BT.parseYmd(r.date))) + '</b> <small style="display:inline">' + esc(ageAt(b, r.date)) + '</small>' +
    '<span class="vchips">' + chips(b, r) + '</span>' + (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</span>' + icon('edit') + '</button>';
  const birthRow = (b) => (b.weight || b.length || b.head)
    ? '<button class="row hist" id="g-birth"><span class="grow"><b>عند الولادة</b> <small style="display:inline">' + esc(BT.fmtDate(BT.parseYmd(b.birthDate))) + '</small>' +
      '<span class="vchips">' + chips(b, { date: b.birthDate, weight: b.weight, length: b.length, head: b.head }) + '</span><small>من ملف الطفل</small></span>' + icon('edit') + '</button>' : '';

  function mount(b) {
    $$('[data-metric]').forEach((x) => (x.onclick = () => { ui.metric = x.dataset.metric; ui.sel = null; BT.ui.render(); }));
    $$('[data-range]').forEach((x) => (x.onclick = () => { ui.range = x.dataset.range === 'auto' ? 'auto' : +x.dataset.range; BT.ui.render(); }));
    $('#g-add').onclick = () => openForm(b);
    $$('[data-grec]').forEach((x) => (x.onclick = () => openForm(b, x.dataset.grec)));
    const gb = $('#g-birth'); if (gb) gb.onclick = () => BT.ui.openBabyForm(b.id);
    chart(b);
  }

  /* ---------- Chart (SVG, drawn at its real width; age runs right → left) ---------- */
  /* Chart drawing shared by the النمو tab and the doctor's report.
     Returns the SVG inner markup and the x scale. Age runs right → left. */
  function chartSvg(b, key, R, W, H, selId) {
    const m = METRICS[key];
    const D = Math.min(MAX_DAY, Math.round(R * DPM));
    const inRange = points(b, key).filter((p) => p.r && !p.r.na && p.r.day <= D);
    const pr = 40, pl = 26, pt = 10, pb = 28;
    const days = []; for (let d = 0; d <= D; d += Math.max(1, Math.round(D / 90))) days.push(d);
    if (days[days.length - 1] !== D) days.push(D);
    if (key === 'length' && D > 730) { const i = days.findIndex((d) => d > 730); days.splice(i, 0, 730, 731); }
    const curve = (l) => days.map((d) => [d, valueAt(lms(m.table, b.sex, d), ZL[l])]);
    const C = {}; LINES.forEach((l) => (C[l] = curve(l)));
    let lo = Math.min(...C[3].map((p) => p[1]), ...inRange.map((p) => p.value));
    let hi = Math.max(...C[97].map((p) => p[1]), ...inRange.map((p) => p.value));
    const padv = (hi - lo) * 0.04; lo -= padv; hi += padv;
    const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20].find((s) => (hi - lo) / s <= 6) || 20;
    lo = Math.floor(lo / step) * step; hi = Math.ceil(hi / step) * step;
    const X = (d) => W - pr - (d / D) * (W - pr - pl);
    const Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const path = (arr) => arr.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    const area = (a, z) => path(a) + z.slice().reverse().map((p) => 'L' + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('') + 'Z';
    let s = '';
    for (let v = lo; v <= hi + 1e-9; v += step) {
      const y = Y(v).toFixed(1);
      s += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '" class="gl"/>' +
        '<text x="' + (W - pr + 6) + '" y="' + y + '" class="tk" dy="4" text-anchor="start">' + num(+v.toFixed(2)) + '</text>';
    }
    const mstep = R <= 6 ? 1 : R <= 12 ? 2 : R <= 24 ? 3 : 6;
    for (let mo = 0; mo <= R; mo += mstep) {
      const x = X(Math.min(D, mo * DPM)).toFixed(1);
      s += '<line x1="' + x + '" x2="' + x + '" y1="' + pt + '" y2="' + (H - pb) + '" class="gl v"/>' +
        '<text x="' + x + '" y="' + (H - 8) + '" class="tk" text-anchor="middle">' + num(mo) + '</text>';
    }
    s += '<path d="' + area(C[97], C[3]) + '" class="b-out"/><path d="' + area(C[85], C[15]) + '" class="b-in"/>';
    LINES.forEach((l) => { s += '<path d="' + path(C[l]) + '" class="pl' + (l === 50 ? ' med' : '') + '"/>'; });
    // Percentile labels at the far (left) end, skipping any that would collide
    let lastY = -99;
    [97, 85, 50, 15, 3].forEach((l) => {
      const y = Y(C[l][C[l].length - 1][1]);
      if (y - lastY >= 12) { s += '<text x="' + (pl - 4) + '" y="' + y.toFixed(1) + '" dy="4" class="tk pc" text-anchor="end">' + num(l) + '</text>'; lastY = y; }
    });
    if (inRange.length) {
      if (inRange.length > 1) s += '<path d="' + path(inRange.map((p) => [p.r.day, p.value])) + '" class="kid"/>';
      inRange.forEach((p) => {
        const on = p.id === (ui.sel || inRange[inRange.length - 1].id);
        s += '<circle cx="' + X(p.r.day).toFixed(1) + '" cy="' + Y(p.value).toFixed(1) + '" r="' + (on ? 7 : 5) + '" class="dot' + (on ? ' on' : '') + '"/>';
      });
    }
    return { s, X, inRange };
  }
  // A complete, self-styled SVG (for the printable report)
  function staticChart(b, key, W = 640, H = 300) {
    const pts = points(b, key).filter((p) => p.r && !p.r.na);
    const nowDay = ageDays(b, BT.ymd(BT.today())).day, maxPt = pts.reduce((a, p) => Math.max(a, p.r.day), 0);
    const R = [6, 12, 24, 36].find((r) => Math.max(nowDay, maxPt) <= (r - 1) * DPM) || 36;
    const { s } = chartSvg(b, key, R, W, H, 'none');
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" style="direction:ltr;font-family:inherit">' +
      '<style>.gl{stroke:#e3e9f1;stroke-width:1}.gl.v{stroke-dasharray:2 4}.tk{fill:#53607d;font-size:11px}.tk.pc{fill:#3d6c96;font-weight:600}.b-out{fill:#dfecf7}.b-in{fill:#c9dff1}' +
      '.pl{fill:none;stroke:#8fbbe0;stroke-width:1;opacity:.6}.pl.med{stroke-width:1.8;opacity:1}.kid{fill:none;stroke:#14244a;stroke-width:2.5}.dot{fill:#14244a;stroke:#fff;stroke-width:2}.dot.on{fill:#e8553a}</style>' + s + '</svg>';
  }

  let chartObs = null;
  function chart(b) {
    const el = $('#g-chart');
    if (!el) return;
    if (chartObs) chartObs.disconnect();
    const key = ui.metric, m = METRICS[key];
    const pts = points(b, key).filter((p) => p.r && !p.r.na);
    const nowDay = ageDays(b, BT.ymd(BT.today())).day;
    const maxPt = pts.reduce((a, p) => Math.max(a, p.r.day), 0);
    const R = ui.range === 'auto' ? [6, 12, 24, 36].find((r) => Math.max(nowDay, maxPt) <= (r - 1) * DPM) || 36 : ui.range;
    const D = Math.min(MAX_DAY, Math.round(R * DPM));
    const inRange = pts.filter((p) => p.r.day <= D);
    if (ui.sel && !inRange.some((p) => p.id === ui.sel)) ui.sel = null;

    let lastW = 0;
    function draw(animate) {
      if (!el.isConnected) { if (chartObs) chartObs.disconnect(); return; }
      const W = Math.max(200, el.clientWidth); lastW = el.clientWidth;
      const H = Math.round(Math.min(360, Math.max(260, W * 0.62)));
      const { s, X, inRange: _r } = chartSvg(b, key, R, W, H, ui.sel);
      el.innerHTML = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' + s + '</svg>';
      const svg = el.firstChild;
      // The baby's line draws along the curves when the chart first appears
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (animate === true && !reduced) {
        const kid = svg.querySelector('.kid');
        if (kid && kid.getTotalLength) {
          const len = kid.getTotalLength();
          kid.style.strokeDasharray = len; kid.style.strokeDashoffset = len;
          kid.getBoundingClientRect();
          kid.classList.add('draw'); kid.style.strokeDashoffset = 0;
          kid.addEventListener('transitionend', () => { kid.style.strokeDasharray = ''; kid.style.strokeDashoffset = ''; kid.classList.remove('draw'); }, { once: true });
        }
        const dots = svg.querySelectorAll('.dot');
        dots.forEach((d, i) => { d.classList.add('reveal'); d.style.animationDelay = Math.round(120 + (i / Math.max(1, dots.length - 1)) * 700) + 'ms'; });
      }
      svg.onclick = (e) => {
        if (!inRange.length) return;
        const box = svg.getBoundingClientRect(), x = e.clientX - box.left;
        const best = inRange.reduce((a, p) => (Math.abs(X(p.r.day) - x) < Math.abs(X(a.r.day) - x) ? p : a));
        if (Math.abs(X(best.r.day) - x) < 36) { ui.sel = best.id; draw(); }
      };
      const sel = inRange.find((p) => p.id === ui.sel) || inRange[inRange.length - 1];
      const rd = $('#g-read'); if (rd) rd.textContent = sel
        ? BT.fmtDate(BT.parseYmd(sel.date)) + ' · ' + fmtVal(key, sel.value) + ' ' + m.unit + ' · ' + pctLabel(sel.r.pc)
        : '';
    }
    chartObs = new ResizeObserver(() => { if (el.clientWidth !== lastW) draw(); });
    chartObs.observe(el);
    draw(true);
  }

  /* ---------- Add / edit a measurement ---------- */
  function openForm(b, id, restore) {
    const rec = id && st().growth.find((r) => r.id === id);
    ui.editId = rec ? rec.id : null;
    ui.warned = false;
    ui.draft = restore || (rec
      ? { date: rec.date, weight: rec.weight ?? '', length: rec.length ?? '', head: rec.head ?? '', note: rec.note || '' }
      : { date: BT.ymd(BT.today()), weight: '', length: '', head: '', note: '' });
    renderForm(b);
  }
  function renderForm(b, errors = {}, warn = '') {
    const d = ui.draft, edit = !!ui.editId;
    const err = (k) => (errors[k] ? '<span class="err" id="g' + k + '-err">' + errors[k] + '</span>' : '');
    const inv = (k) => (errors[k] ? ' aria-invalid="true" aria-describedby="g' + k + '-err"' : '');
    const field = (k) => '<div class="field"><label for="g-' + k + '">' + METRICS[k].label + '</label><div class="unit"><input class="input" id="g-' + k + '" inputmode="decimal" autocomplete="off" placeholder="' + METRICS[k].ph + '" value="' + esc(d[k]) + '"' + inv(k) + '><span>' + METRICS[k].unit + '</span></div>' +
      '<span class="hint" id="g-' + k + '-hint"></span>' + err(k) + '</div>';
    const body =
      '<div class="field"><label for="g-date">تاريخ القياس</label><input class="input" type="date" id="g-date" min="' + esc(b.birthDate) + '" max="' + BT.ymd(BT.today()) + '" value="' + esc(d.date) + '"' + inv('date') + '>' +
      '<span class="hint" id="g-age"></span>' + err('date') + '</div>' +
      field('weight') + field('length') + field('head') +
      '<p class="hint" id="g-len-hint"></p>' +
      (errors.any ? '<p class="err" style="margin-top:8px">' + errors.any + '</p>' : '') +
      '<div class="field"><label for="g-note">ملاحظة <small class="opt">(اختيارية)</small></label><input class="input" id="g-note" maxlength="120" placeholder="مثال: زيارة المركز الصحي" value="' + esc(d.note) + '"></div>' +
      (warn ? '<div class="note warn" style="margin-top:16px" role="alert">' + icon('info') + '<span>' + warn + '</span></div>' : '') +
      (edit ? '<button class="btn danger block" style="margin-top:24px" id="g-del" type="button">' + icon('trash') + 'حذف هذا القياس</button>' : '');
    const foot = '<button class="btn block" id="g-save" type="button">' + icon('check') + (warn ? 'نعم، القيمة صحيحة، احفظ' : edit ? 'حفظ التغييرات' : 'حفظ القياس') + '</button>';
    BT.ui.openLayer(BT.ui.sheet({ id: 'gf', title: edit ? 'تعديل القياس' : 'قياس جديد لـ' + esc(b.name), body, foot }), {
      noFocus: !!(Object.keys(errors).length || warn),
      onClose: () => { ui.draft = null; ui.editId = null; BT.ui.snapshot(); },
    });
    const L = BT.ui.layer();
    $$('input', L).forEach((el) => el.addEventListener('input', () => { read(); live(b); BT.ui.snapshot(); }));
    $$('input.input', L).forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#g-save').click(); } }));
    $('#g-save').onclick = () => save(b, !!warn);
    const del = $('#g-del'); if (del) del.onclick = () => remove(b, ui.editId);
    live(b);
    const bad = L.querySelector('[aria-invalid=true]'); if (bad) bad.focus();
    BT.ui.snapshot();
  }
  function read() {
    const v = (id) => $('#' + id).value;
    Object.assign(ui.draft, { date: v('g-date'), weight: v('g-weight').trim(), length: v('g-length').trim(), head: v('g-head').trim(), note: v('g-note').trim() });
  }
  // Live hints: age on that date, and the percentile of each value as it is typed.
  function live(b) {
    const d = ui.draft, date = BT.parseYmd(d.date);
    const ok = date && d.date >= b.birthDate && date <= BT.today();
    $('#g-age').textContent = ok ? ageAt(b, d.date) : '';
    KEYS.forEach((k) => {
      const n = BT.toNum(d[k]), h = $('#g-' + k + '-hint');
      const a = ok && n !== null && isFinite(n) && n >= METRICS[k].min && n <= METRICS[k].max ? assess(b, k, n, d.date) : null;
      h.textContent = a && !a.na ? pctLabel(a.pc) + (a.corrected ? ' حسب العمر المصحَّح' : '') : '';
    });
    const lh = $('#g-len-hint');
    if (lh) lh.textContent = ok ? (BT.dayDiff(BT.parseYmd(b.birthDate), date) < 731 ? 'قيسوا الطول والطفل مستلقٍ على ظهره.' : 'بعد عمر سنتين تُقاس القامة والطفل واقف.') : '';
  }
  function validate(b) {
    const d = ui.draft, e = {};
    const date = BT.parseYmd(d.date);
    if (!date) e.date = 'اختاروا تاريخ القياس.';
    else if (date > BT.today()) e.date = 'لا يمكن أن يكون التاريخ في المستقبل.';
    else if (d.date < b.birthDate) e.date = 'التاريخ قبل تاريخ الولادة.';
    let any = false;
    KEYS.forEach((k) => {
      const n = BT.toNum(d[k]);
      if (n === null) return;
      any = true;
      if (!isFinite(n)) e[k] = 'اكتبوا رقمًا فقط.';
      else if (n < METRICS[k].min || n > METRICS[k].max) e[k] = 'اكتبوا قيمة بين ' + num(METRICS[k].min) + ' و' + num(METRICS[k].max) + ' ' + METRICS[k].unit + '.';
    });
    if (!any) e.any = 'أضيفوا قياسًا واحدًا على الأقل.';
    return e;
  }
  async function save(b, confirmed) {
    read();
    const e = validate(b);
    if (Object.keys(e).length) return renderForm(b, e);
    const d = ui.draft;
    // A value far outside what is seen at this age is usually a typing slip: ask once.
    if (!confirmed) {
      const odd = KEYS.filter((k) => { const n = BT.toNum(d[k]); if (n === null) return false; const a = assess(b, k, n, d.date); return a && !a.na && Math.abs(a.z) > 4; });
      if (odd.length) return renderForm(b, {}, 'قيمة ' + odd.map((k) => METRICS[k].label).join(' و') + ' غير معتادة جدًا لهذا العمر. تأكدوا من الرقم والوحدة (كغ / سم).');
    }
    const old = ui.editId && st().growth.find((r) => r.id === ui.editId);
    const rec = {
      ...(old || {}), id: old ? old.id : BT.uid(), babyId: b.id, date: d.date,
      weight: BT.toNum(d.weight), length: BT.toNum(d.length), head: BT.toNum(d.head), note: d.note || '',
      demo: old ? !!old.demo : false, createdAt: old ? old.createdAt : Date.now(), updatedAt: Date.now(),
    };
    const btn = $('#g-save'); btn.disabled = true;
    try { await BT.store.put('growth', rec); } catch (err) { btn.disabled = false; return; }
    if (old) Object.assign(old, rec); else st().growth.push(rec);
    ui.draft = null; ui.sel = rec.id;
    BT.ui.flash('[data-grec="' + rec.id + '"]');
    if (!old) { const first = KEYS.find((k) => rec[k] !== null); if (first && rec[ui.metric] === null) ui.metric = first; }
    BT.ui.closeLayer();
    BT.ui.toast(old ? 'حُفظ التعديل.' : 'أُضيف القياس.');
    BT.ui.render();
  }
  async function remove(b, id) {
    const ok = await BT.ui.confirmDlg({ title: 'حذف هذا القياس؟', text: 'سيُحذف القياس من السجل والمنحنى نهائيًا.', ok: 'حذف', danger: true });
    if (!ok) return;
    try { await BT.store.remove('growth', id); } catch (e) { return; }
    st().growth = st().growth.filter((r) => r.id !== id);
    BT.ui.toast('حُذف القياس.');
    BT.ui.render();
  }

  /* ---------- Home ---------- */
  function homeCard(b) {
    const cells = KEYS.map((k) => {
      const pts = points(b, k), last = pts[pts.length - 1];
      if (!last) return '<div class="fact"><small>' + METRICS[k].label + '</small><b class="none">—</b></div>';
      const r = last.r;
      return '<div class="fact"><small>' + METRICS[k].label + '</small><b>' + fmtVal(k, last.value) + ' <span>' + METRICS[k].unit + '</span></b>' +
        '<small>' + (r && !r.na ? pctLabel(r.pc) + '<br>' : '') + esc(BT.fmtDay(BT.parseYmd(last.date))) + '</small></div>';
    }).join('');
    const anyFlag = KEYS.some((k) => flags(b, k).length);
    const has = KEYS.some((k) => points(b, k).length);
    return '<section class="sec" aria-labelledby="gh-h"><div class="sec-h"><h2 id="gh-h">آخر القياسات</h2><a class="link" href="#growth">المنحنيات</a></div>' +
      '<div class="facts">' + cells + '</div>' +
      (anyFlag ? '<a class="note warn" href="#growth">' + icon('info') + '<span>هناك ما يستحق المتابعة في قسم النمو.</span></a>' : '') +
      (!has ? '<p class="hint">أضيفوا أول قياس ليظهر هنا مع المئين.</p>' : '') +
      '<button class="btn soft sm-btn" id="q-measure">إضافة قياس</button></section>';
  }

  const snap = () => (ui.draft ? { draft: ui.draft, editId: ui.editId } : null);

  BT.growth = { staticChart, METRICS, lms, valueAt, zscore, cdf, ageDays, assess, points, flags, view, mount, openForm, homeCard, snap, recordsFor };
})(window.BT);
