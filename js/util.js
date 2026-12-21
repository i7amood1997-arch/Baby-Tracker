/* نَمَا — shared helpers: escaping, numerals, Arabic plurals, dates, ages, icons.
   Plain script (no modules) so the app also opens straight from a file. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';

  /* ---------- Escaping: every user value goes through esc() before joining HTML ---------- */
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Numerals ---------- */
  // digits: 'latn' → 123, 'arab' → ١٢٣. Reads the live setting.
  const AR = '٠١٢٣٤٥٦٧٨٩';
  function num(v) {
    const s = String(v ?? '');
    if ((BT.state && BT.state.settings.digits) !== 'arab') return s;
    return s.replace(/\d/g, (d) => AR[d]).replace(/(\d|[٠-٩])\.(?=[٠-٩])/g, '$1٫');
  }
  // A measurement such as 3.25 → "3.25" / "٣٫٢٥", trimming trailing zeros.
  function dec(v, places = 2) {
    if (v === null || v === undefined || v === '' || isNaN(v)) return '';
    return num(String(+(+v).toFixed(places)));
  }

  /* ---------- Arabic plurals ----------
     forms: [one, two, few (3–10), many (11+)] — e.g. شهر، شهران، أشهر، شهرًا */
  const U = {
    day: ['يوم', 'يومان', 'أيام', 'يومًا'],
    week: ['أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعًا'],
    month: ['شهر', 'شهران', 'أشهر', 'شهرًا'],
    year: ['سنة', 'سنتان', 'سنوات', 'سنة'],
    measure: ['قياس', 'قياسان', 'قياسات', 'قياسًا'],
    nap: ['قيلولة', 'قيلولتان', 'قيلولات', 'قيلولة'],
    skill: ['مهارة', 'مهارتان', 'مهارات', 'مهارة'],
    dose: ['جرعة', 'جرعتان', 'جرعات', 'جرعة'],
    question: ['سؤال', 'سؤالان', 'أسئلة', 'سؤالًا'],
    memory: ['ذكرى', 'ذكريان', 'ذكريات', 'ذكرى'],
    child: ['طفل', 'طفلان', 'أطفال', 'طفلًا'],
  };
  function plural(n, unit, solo) {
    const f = U[unit];
    if (n === 1) return solo ? f[0] + (['year', 'nap', 'skill', 'dose', 'memory'].includes(unit) ? ' واحدة' : ' واحد') : f[0];
    if (n === 2) return f[1];
    const r = n % 100;
    if (r >= 3 && r <= 10) return num(n) + ' ' + f[2];
    return num(n) + ' ' + f[3];
  }

  /* ---------- Dates (always local; never toISOString for "today") ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  // "2026-08-14" → local midnight Date (a bare new Date(str) would parse as UTC)
  function parseYmd(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
  // Add whole months, clamping the day (31 Jan + 1 month → 28/29 Feb)
  function addMonths(d, n) {
    const y = d.getFullYear(), m = d.getMonth() + n;
    const ty = y + Math.floor(m / 12), tm = ((m % 12) + 12) % 12;
    return new Date(ty, tm, Math.min(d.getDate(), daysIn(ty, tm)));
  }
  const dayDiff = (a, b) => Math.round((b - a) / 864e5);

  // Calendar difference from → to: whole months then leftover days
  function diff(from, to) {
    let months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
    if (addMonths(from, months) > to) months--;
    if (months < 0) return { months: 0, days: 0, total: Math.max(0, dayDiff(from, to)) };
    const anchor = addMonths(from, months);
    return { months, days: dayDiff(anchor, to), total: dayDiff(from, to) };
  }

  /* Age phrase for display, e.g. "٤ أشهر و٣ أيام".
     <14 days: days · <1 month: weeks+days · <24 months: months+days · else years+months */
  function agePhrase(birth, on) {
    const d = diff(birth, on);
    if (d.total < 14 && d.months === 0) return d.total === 0 ? 'يوم الولادة' : plural(d.total, 'day', true);
    if (d.months === 0) {
      const w = Math.floor(d.total / 7), r = d.total % 7;
      return plural(w, 'week', true) + (r ? ' و' + plural(r, 'day') : '');
    }
    if (d.months < 24) return plural(d.months, 'month', true) + (d.days ? ' و' + plural(d.days, 'day') : '');
    const y = Math.floor(d.months / 12), m = d.months % 12;
    return plural(y, 'year', true) + (m ? ' و' + plural(m, 'month') : '');
  }

  /* ---------- Baby-specific age logic ---------- */
  const isF = (b) => b && b.sex === 'f';
  const g = (b, m, f) => (isF(b) ? f : m); // gendered grammar

  const PRETERM = 37; // weeks
  const isPreterm = (b) => b && b.gaWeeks && b.gaWeeks < PRETERM;
  // Corrected age = chronological age − weeks born early (from 40). Used until 24 months.
  function correctedBirth(b) {
    const birth = parseYmd(b.birthDate);
    const early = Math.round((40 - b.gaWeeks) * 7 - (b.gaDays || 0));
    return new Date(birth.getFullYear(), birth.getMonth(), birth.getDate() + early);
  }
  function ageInfo(b) {
    const birth = parseYmd(b.birthDate), now = today();
    const d = diff(birth, now);
    const info = {
      birth, now, ...d,
      phrase: d.total === 0 ? g(b, 'يومه الأول', 'يومها الأول') : agePhrase(birth, now),
      useCorrected: false,
    };
    // Progress through the current month (for the ring) and the next month-birthday
    const last = addMonths(birth, d.months), next = addMonths(birth, d.months + 1);
    info.monthProgress = Math.min(1, Math.max(0, dayDiff(last, now) / Math.max(1, dayDiff(last, next))));
    info.nextMonth = d.months + 1;
    info.daysToNext = dayDiff(now, next);
    if (isPreterm(b) && d.months < 24) {
      const cb = correctedBirth(b);
      info.useCorrected = true;
      info.correctedPhrase = cb > now ? g(b, 'لم يبلغ موعد ولادته المتوقع بعد', 'لم تبلغ موعد ولادتها المتوقع بعد') : agePhrase(cb, now);
      info.weeksEarly = 40 - b.gaWeeks; // whole weeks before the due date
    }
    return info;
  }

  /* ---------- Formatting dates (Gregorian + optional Hijri) ---------- */
  function fmtDate(d) {
    try { return num(new Intl.DateTimeFormat('ar-BH-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)); }
    catch (e) { return num(ymd(d)); }
  }
  // Day and month only when it is this year, e.g. "١٧ ديسمبر"
  function fmtDay(d) {
    if (d.getFullYear() !== today().getFullYear()) return fmtDate(d);
    try { return num(new Intl.DateTimeFormat('ar-BH-u-nu-latn', { day: 'numeric', month: 'long' }).format(d)); }
    catch (e) { return num(ymd(d)); }
  }
  function fmtHijri(d) {
    try { return num(new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d)); }
    catch (e) { return ''; }
  }
  function fmtTime(hhmm) {
    const m = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
    if (!m) return '';
    let h = +m[1];
    const p = h < 12 ? 'صباحًا' : 'مساءً';
    h = h % 12 || 12;
    return num(h + ':' + m[2]) + ' ' + p;
  }

  // Parse a typed number; accepts Arabic-Indic digits and the Arabic decimal mark. '' → null
  function toNum(v) {
    const t = String(v ?? '').replace(/[٠-٩]/g, (c) => AR.indexOf(c)).replace(/[٫,]/g, '.').trim();
    return t === '' ? null : Number(t);
  }

  // Make every digit in visible text follow the numerals setting (fixed sentences
  // are written with Arabic-Indic digits; values may arrive with either kind).
  function fixDigits(root) {
    if (!root || !document.createTreeWalker) return;
    const arab = (BT.state && BT.state.settings.digits) === 'arab';
    const re = arab ? /[0-9]/ : /[٠-٩]/;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const nodes = [];
    while (w.nextNode()) if (re.test(w.currentNode.nodeValue)) nodes.push(w.currentNode);
    nodes.forEach((n) => {
      n.nodeValue = arab
        ? n.nodeValue.replace(/\d/g, (d) => AR[d]).replace(/([٠-٩])\.(?=[٠-٩])/g, '$1٫')
        : n.nodeValue.replace(/[٠-٩]/g, (c) => AR.indexOf(c)).replace(/(\d)٫(?=\d)/g, '$1.');
    });
  }

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  /* ---------- Icons: inline SVG line icons (stroke follows currentColor) ---------- */
  const P = {
    home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6.5H9V21H4.5a1 1 0 0 1-1-1z"/>',
    log: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V2.8h6V4M8.5 10h7M8.5 14h7M8.5 18h4"/>',
    growth: '<path d="M3 20.5h18"/><path d="M5 16.5l4.5-5 3.5 3 6-7.5"/><path d="M15.5 7H19v3.5"/>',
    expect: '<path d="M3 5.5h6a3 3 0 0 1 3 3V20a2.4 2.4 0 0 0-2.4-2.2H3z"/><path d="M21 5.5h-6a3 3 0 0 0-3 3V20a2.4 2.4 0 0 1 2.4-2.2H21z"/>',
    health: '<path d="M12 20.5s-7.5-4.6-9.2-9.4A4.8 4.8 0 0 1 12 7.3a4.8 4.8 0 0 1 9.2 3.8C19.5 15.9 12 20.5 12 20.5z"/><path d="M7.5 12.5h2.5l1.2-2 1.8 4 1.2-2h2.3"/>',
    settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    chevron: '<path d="M14.5 6 8.5 12l6 6"/>',
    back: '<path d="M9.5 6l6 6-6 6"/>',
    camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.5"/>',
    bottle: '<path d="M10 2.5h4M10.5 2.5V5M13.5 2.5V5"/><path d="M8.5 8.5a3 3 0 0 1 2-3.5h3a3 3 0 0 1 2 3.5V19a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z"/><path d="M8.5 12h3M8.5 15.5h3"/>',
    moon: '<path d="M19.5 14.5A7.8 7.8 0 1 1 9.5 4.5a6.2 6.2 0 0 0 10 10z"/>',
    drop: '<path d="M12 3.5s6 6.3 6 10.8a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z"/>',
    ruler: '<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4.5M13.5 8v3M17 8v4.5"/>',
    edit: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M13.5 8.5l3 3"/>',
    trash: '<path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    sparkle: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
    swap: '<path d="M7 7.5h12l-3.5-3.5M17 16.5H5l3.5 3.5"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/>',
    breast: '<path d="M4 9.5c0 5 3.6 9 8 9s8-4 8-9"/><circle cx="12" cy="13.5" r="1.6"/><path d="M8 5.5c1.2-1 2.6-1.5 4-1.5s2.8.5 4 1.5"/>',
    bowl: '<path d="M3.5 11.5h17a8.5 8 0 0 1-17 0z"/><path d="M9 8c0-1.6 1.5-1.6 1.5-3.2M13.5 8c0-1.6 1.5-1.6 1.5-3.2"/>',
    pump: '<path d="M7 3.5h10l-3 4.5h-4z"/><path d="M9.5 8h5v11a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2z"/><path d="M9.5 13h2.5"/>',
    smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14a4.5 4.5 0 0 0 7 0"/><path d="M9 9.8v.2M15 9.8v.2"/>',
    cry: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 16a4.5 4.5 0 0 1 7 0"/><path d="M8.5 9.5l1.5 1M15.5 9.5l-1.5 1"/><path d="M8.6 12.6c0 .9-.5 1.6-1.1 1.6"/>',
    thermo: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
    pill: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.2 8.3l5.6 7.4"/>',
    bath: '<path d="M3 12h18v1.5a5.5 5.5 0 0 1-5.5 5.5h-7A5.5 5.5 0 0 1 3 13.5z"/><path d="M6 12V6.5a2 2 0 0 1 3.8-.9M7 19l-1 2M17 19l1 2"/>',
    tummy: '<path d="M3 18h18"/><circle cx="6.5" cy="12" r="2.5"/><path d="M9 14h7.5a3 3 0 0 1 3 3v1"/><path d="M12 14l-1.5-3"/>',
    play: '<path d="M8 5.5v13l10-6.5z"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  };
  const icon = (n, cls = '') => '<svg class="ic ' + cls + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (P[n] || '') + '</svg>';

  /* Illustrated placeholder for a baby without a photo: a sleeping face */
  function babyArt(b) {
    const tone = isF(b) ? 'var(--rose)' : 'var(--sea)';
    return '<svg viewBox="0 0 120 120" aria-hidden="true">' +
      '<rect width="120" height="120" fill="' + tone + '"/>' +
      '<ellipse cx="60" cy="128" rx="46" ry="34" fill="var(--wrap)"/>' +
      '<circle cx="60" cy="62" r="34" fill="var(--skin)"/>' +
      '<circle cx="27" cy="62" r="7" fill="var(--skin)"/><circle cx="93" cy="62" r="7" fill="var(--skin)"/>' +
      '<path d="M56 30c-2-7 6-11 9-6" fill="none" stroke="var(--hair)" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="M44 62q5 4 10 0M66 62q5 4 10 0" fill="none" stroke="var(--face)" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="41" cy="72" r="5.5" fill="var(--cheek)"/><circle cx="79" cy="72" r="5.5" fill="var(--cheek)"/>' +
      '<path d="M55 78q5 3.5 10 0" fill="none" stroke="var(--face)" stroke-width="2.4" stroke-linecap="round"/>' +
      '</svg>';
  }
  // Photo or illustration. Photos are data: URLs we produced ourselves (canvas → JPEG).
  const avatar = (b) => (b && /^data:image\/(jpeg|png|webp);base64,/.test(b.photo || '')
    ? '<img src="' + esc(b.photo) + '" alt="">' : babyArt(b));

  Object.assign(BT, {
    esc, num, dec, plural, pad, today, ymd, parseYmd, addMonths, diff, dayDiff, agePhrase,
    isF, g, isPreterm, toNum, fixDigits, correctedBirth, ageInfo, fmtDate, fmtDay, fmtHijri, fmtTime, uid, icon, avatar, PRETERM,
  });
})(window.BT);
