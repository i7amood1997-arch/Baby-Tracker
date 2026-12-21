/* نَمَا — Stage 3: the daily log.
   Storage: one record per baby per day in "days" ({id: babyId_YYYY-MM-DD, babyId, date,
   events: [...]}) so the number of records stays small; running timers live in "timers"
   (one per baby and kind) so they keep counting when the app is closed.
   An event is {id, type, t: start ms, end?: ms, ...fields}. It belongs to the day it starts. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, num, icon, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const st = () => BT.state;
  const MIN = 60e3, HOUR = 36e5;

  /* ---------- Types ---------- */
  const TYPES = {
    breast: { label: 'رضاعة طبيعية', icon: 'breast', group: 'feed' },
    bottle: { label: 'رضّاعة', icon: 'bottle', group: 'feed' },
    solid: { label: 'طعام', icon: 'bowl', group: 'feed' },
    sleep: { label: 'نوم', icon: 'moon', group: 'sleep' },
    diaper: { label: 'حفاض', icon: 'drop', group: 'diaper' },
    pump: { label: 'شفط الحليب', icon: 'pump', group: 'other' },
    mood: { label: 'المزاج', icon: 'smile', group: 'other' },
    cry: { label: 'نوبة بكاء', icon: 'cry', group: 'other' },
    temp: { label: 'الحرارة', icon: 'thermo', group: 'other' },
    med: { label: 'دواء', icon: 'pill', group: 'other' },
    bath: { label: 'استحمام', icon: 'bath', group: 'other' },
    tummy: { label: 'وقت البطن', icon: 'tummy', group: 'other' },
  };
  const FILTERS = [['all', 'الكل'], ['feed', 'التغذية'], ['sleep', 'النوم'], ['diaper', 'الحفاضات'], ['other', 'أخرى']];
  const SIDE = { l: 'اليسرى', r: 'اليمنى' };
  const MILK = { breast: 'حليب الأم', formula: 'حليب صناعي' };
  const DIAPER = { wet: 'مبلل', dirty: 'متسخ', both: 'مبلل ومتسخ' };
  const COLORS = { yellow: 'أصفر', green: 'أخضر', brown: 'بني', black: 'أسود', red: 'فيه احمرار', pale: 'باهت أو أبيض' };
  const TEXTURE = { liquid: 'سائل', soft: 'طري', formed: 'متماسك', hard: 'قاسٍ' };
  const MOODS = { happy: 'سعيد', calm: 'هادئ', fussy: 'متضايق', upset: 'منزعج جدًا' };
  const METHOD = { armpit: 'تحت الإبط', ear: 'الأذن', forehead: 'الجبهة', rectal: 'الشرج' };
  const PUMPSIDE = { both: 'الجهتان', l: 'اليسرى', r: 'اليمنى' };

  /* ---------- Time helpers ---------- */
  const pad = BT.pad;
  const dayKey = (ms) => BT.ymd(new Date(ms));
  const toInput = (ms) => { const d = new Date(ms); return BT.ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const fromInput = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).getTime() : null; };
  function clock(ms) {
    const d = new Date(ms), h = d.getHours();
    return num((h % 12 || 12) + ':' + pad(d.getMinutes())) + ' ' + (h < 12 ? 'ص' : 'م');
  }
  function dur(ms) {
    const m = Math.round(ms / MIN);
    if (m < 1) return 'أقل من دقيقة';
    const h = Math.floor(m / 60), r = m % 60;
    return h ? num(h) + ' س' + (r ? ' ' + num(r) + ' د' : '') : num(r) + ' د';
  }
  function stopwatch(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600);
    return num((h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60));
  }
  const ago = (ms) => (Date.now() - ms < MIN ? 'الآن' : 'منذ ' + dur(Date.now() - ms));
  const dayLabel = (key) => {
    const t = BT.ymd(BT.today()), y = BT.ymd(new Date(BT.today().getTime() - 864e5));
    return (key === t ? 'اليوم، ' : key === y ? 'أمس، ' : '') + BT.fmtDay(BT.parseYmd(key));
  };

  /* ---------- Data access ---------- */
  const docId = (babyId, key) => babyId + '_' + key;
  const dayDoc = (babyId, key) => st().days.find((d) => d.id === docId(babyId, key));
  const eventsOn = (b, key) => ((dayDoc(b.id, key) || {}).events || []).slice().sort((a, c) => c.t - a.t);
  function eventsSince(b, fromMs) {
    const out = [];
    st().days.forEach((d) => { if (d.babyId === b.id && BT.parseYmd(d.date).getTime() >= fromMs - 864e5) d.events.forEach((e) => { if ((e.end || e.t) >= fromMs) out.push(e); }); });
    return out.sort((a, c) => c.t - a.t);
  }
  const lastOf = (b, types) => {
    let best = null;
    st().days.forEach((d) => { if (d.babyId === b.id) d.events.forEach((e) => { if (types.includes(e.type) && (!best || e.t > best.t)) best = e; }); });
    return best;
  };
  const timerOf = (b, type) => st().timers.find((t) => t.babyId === b.id && t.type === type);

  async function saveDoc(doc) {
    if (doc.events.length) await BT.store.put('days', doc);
    else await BT.store.remove('days', doc.id);
  }
  // Insert or replace an event; moves it between day records if its date changed.
  async function putEvent(b, ev) {
    const key = dayKey(ev.t), touched = [];
    st().days.forEach((d) => {
      if (d.babyId !== b.id) return;
      const i = d.events.findIndex((e) => e.id === ev.id);
      if (i >= 0 && d.date !== key) { d.events.splice(i, 1); touched.push(d); }
    });
    let doc = dayDoc(b.id, key);
    if (!doc) { doc = { id: docId(b.id, key), babyId: b.id, date: key, events: [], demo: !!b.demo }; st().days.push(doc); }
    const i = doc.events.findIndex((e) => e.id === ev.id);
    if (i >= 0) doc.events[i] = ev; else doc.events.push(ev);
    touched.push(doc);
    for (const d of touched) await saveDoc(d);
    st().days = st().days.filter((d) => d.events.length);
  }
  async function deleteEvent(b, id) {
    const d = st().days.find((x) => x.babyId === b.id && x.events.some((e) => e.id === id));
    if (!d) return;
    d.events = d.events.filter((e) => e.id !== id);
    await saveDoc(d);
    st().days = st().days.filter((x) => x.events.length);
  }

  /* ---------- Timers ---------- */
  async function startTimer(b, type, side) {
    if (timerOf(b, type)) return;
    const now = Date.now();
    const t = { id: b.id + '_' + type, babyId: b.id, type, start: now };
    if (type === 'breast') Object.assign(t, { side: side || 'l', acc: { l: 0, r: 0 }, seg: now, paused: false });
    try { await BT.store.put('timers', t); } catch (e) { return; }
    st().timers.push(t);
    BT.ui.render();
  }
  const sideMs = (t, s) => t.acc[s] + (!t.paused && t.side === s ? Date.now() - t.seg : 0);
  async function updateTimer(t, fn) {
    const now = Date.now(), before = JSON.stringify(t);
    fn(t, now);
    try { await BT.store.put('timers', t); } catch (e) { Object.assign(t, JSON.parse(before)); }
    BT.ui.render();
  }
  function switchSide(t, side) {
    if (t.side === side && !t.paused) return;
    return updateTimer(t, (x, now) => { if (!x.paused) x.acc[x.side] += now - x.seg; x.side = side; x.seg = now; x.paused = false; });
  }
  function togglePause(t) {
    return updateTimer(t, (x, now) => { if (x.paused) { x.seg = now; x.paused = false; } else { x.acc[x.side] += now - x.seg; x.paused = true; } });
  }
  async function stopTimer(b, t, discard) {
    const now = Date.now();
    if (discard) {
      const ok = await BT.ui.confirmDlg({ title: 'إلغاء المؤقت؟', text: 'لن يُحفظ هذا الوقت في السجل.', ok: 'إلغاء المؤقت', danger: true });
      if (!ok) return;
    } else {
      let ev;
      if (t.type === 'breast') {
        const l = sideMs(t, 'l'), r = sideMs(t, 'r');
        if (l + r < 15e3) { BT.ui.toast('المدة قصيرة جدًا، لم تُحفظ.'); }
        else ev = { id: BT.uid(), type: 'breast', t: t.start, end: now, left: Math.round(l / 1000), right: Math.round(r / 1000), lastSide: t.side };
      } else if (now - t.start < 30e3) { BT.ui.toast('المدة قصيرة جدًا، لم تُحفظ.'); }
      else ev = { id: BT.uid(), type: t.type, t: t.start, end: now, ...(t.type === 'sleep' ? { kind: defaultSleepKind(t.start) } : {}) };
      if (ev) { try { await putEvent(b, ev); } catch (e) { return; } BT.ui.toast('حُفظ في السجل: ' + TYPES[ev.type].label + ' · ' + dur(ev.end - ev.t)); }
    }
    try { await BT.store.remove('timers', t.id); } catch (e) { return; }
    st().timers = st().timers.filter((x) => x.id !== t.id);
    BT.ui.render();
  }
  const defaultSleepKind = (ms) => { const h = new Date(ms).getHours(); return h >= 19 || h < 6 ? 'night' : 'nap'; };

  function timerCards(b) {
    return st().timers.filter((t) => t.babyId === b.id).map((t) => {
      const T = TYPES[t.type];
      const head = '<div class="tc-h">' + icon(T.icon) + '<span class="grow"><b>' + T.label + '</b><small>' + (t.paused ? '' : '<i class="live-dot" aria-hidden="true"></i>') + 'بدأ ' + clock(t.start) + '</small></span>' +
        '<button class="icon-btn" data-tdiscard="' + esc(t.id) + '" aria-label="إلغاء المؤقت">' + icon('trash') + '</button></div>';
      if (t.type === 'breast') {
        const side = (s) => '<button class="side' + (t.side === s && !t.paused ? ' on' : '') + '" data-tside="' + s + '" data-tid="' + esc(t.id) + '" aria-pressed="' + (t.side === s && !t.paused) + '">' +
          '<small>' + SIDE[s] + '</small><b data-tick="side" data-timer="' + esc(t.id) + '" data-s="' + s + '">' + stopwatch(sideMs(t, s)) + '</b></button>';
        return '<div class="timer-card">' + head +
          '<p class="tc-total">المجموع <b data-tick="total" data-timer="' + esc(t.id) + '">' + stopwatch(sideMs(t, 'l') + sideMs(t, 'r')) + '</b>' + (t.paused ? ' · متوقف مؤقتًا' : '') + '</p>' +
          '<div class="sides">' + side('r') + side('l') + '</div>' +
          '<div class="btn-row"><button class="btn soft" data-tpause="' + esc(t.id) + '">' + icon(t.paused ? 'play' : 'pause') + (t.paused ? 'استئناف' : 'إيقاف مؤقت') + '</button>' +
          '<button class="btn" data-tstop="' + esc(t.id) + '">' + icon('stop') + 'إنهاء وحفظ</button></div></div>';
      }
      return '<div class="timer-card">' + head +
        '<p class="tc-big" data-tick="since" data-since="' + t.start + '">' + stopwatch(Date.now() - t.start) + '</p>' +
        '<button class="btn block" data-tstop="' + esc(t.id) + '">' + icon('stop') + (t.type === 'sleep' ? g(b, 'استيقظ', 'استيقظت') + ' · إنهاء وحفظ' : 'إنهاء وحفظ') + '</button></div>';
    }).join('');
  }
  function bindTimers(b) {
    const find = (id) => st().timers.find((t) => t.id === id);
    $$('[data-tside]').forEach((x) => (x.onclick = () => { const t = find(x.dataset.tid); if (t) switchSide(t, x.dataset.tside); }));
    $$('[data-tpause]').forEach((x) => (x.onclick = () => { const t = find(x.dataset.tpause); if (t) togglePause(t); }));
    $$('[data-tstop]').forEach((x) => (x.onclick = () => { const t = find(x.dataset.tstop); if (t) stopTimer(b, t); }));
    $$('[data-tdiscard]').forEach((x) => (x.onclick = () => { const t = find(x.dataset.tdiscard); if (t) stopTimer(b, t, true); }));
  }
  // One ticker for every live number on screen
  setInterval(() => {
    $$('[data-tick]').forEach((el) => {
      const k = el.dataset.tick;
      if (k === 'since') el.textContent = stopwatch(Date.now() - +el.dataset.since);
      else if (k === 'ago') el.textContent = ago(+el.dataset.since);
      else {
        const t = st().timers.find((x) => x.id === el.dataset.timer);
        if (t) el.textContent = stopwatch(k === 'total' ? sideMs(t, 'l') + sideMs(t, 'r') : sideMs(t, el.dataset.s));
      }
    });
  }, 1000);

  /* ---------- Describing events ---------- */
  function describe(b, e) {
    const L = (x) => esc(x);
    switch (e.type) {
      case 'breast': {
        const parts = [];
        if (e.right) parts.push('اليمنى ' + dur(e.right * 1000));
        if (e.left) parts.push('اليسرى ' + dur(e.left * 1000));
        return parts.join(' · ') + (e.lastSide ? ' · انتهت ب' + SIDE[e.lastSide] : '');
      }
      case 'bottle': return num(e.amount) + ' مل · ' + MILK[e.milk || 'formula'];
      case 'solid': return L(e.food) + (e.amount ? ' · ' + L(e.amount) : '') + (e.reaction ? ' · ' + ({ liked: g(b, 'أعجبه', 'أعجبها'), ok: 'عادي', disliked: g(b, 'رفضه', 'رفضته') })[e.reaction] : '') +
        (e.isNew ? ' · طعام جديد' : '') + (e.symptoms ? ' · ظهرت أعراض' : '');
      case 'sleep': return (e.kind === 'night' ? 'نوم الليل' : 'قيلولة') + ' · ' + dur(e.end - e.t);
      case 'diaper': return DIAPER[e.kind] + (e.color ? ' · ' + COLORS[e.color] : '') + (e.texture ? '، ' + TEXTURE[e.texture] : '');
      case 'pump': return num(e.amount) + ' مل · ' + PUMPSIDE[e.side || 'both'];
      case 'mood': return MOODS[e.mood];
      case 'cry': return dur(e.mins * MIN);
      case 'temp': return BT.dec(e.value, 1) + '°م' + (e.method ? ' · ' + METHOD[e.method] : '');
      case 'med': return L(e.name) + (e.dose ? ' · ' + L(e.dose) : '');
      case 'tummy': return dur((e.end || e.t) - e.t);
      default: return '';
    }
  }
  // Safety notes attached to an event (shown in the timeline and after saving)
  function careNote(b, e) {
    const months = BT.ageInfo(b).months;
    if (e.type === 'temp') {
      if (e.value >= 40) return 'حرارة مرتفعة جدًا. تواصلوا مع الطبيب فورًا، وفي حال صعوبة التنفس أو الخمول الشديد اتصلوا بالرقم 999.';
      if (e.value >= 38 && months < 3) return 'الحرارة ٣٨ أو أكثر لرضيع دون ٣ أشهر تستدعي الاتصال بالطبيب فورًا أو التوجه للطوارئ.';
      if (e.value >= 38) return g(b, 'لديه حرارة. راقبوا شربه ونشاطه', 'لديها حرارة. راقبوا شربها ونشاطها') + '، وراجعوا الطبيب إن استمرت أكثر من يومين أو ظهرت أعراض مقلقة.';
      if (e.value < 36 && e.method !== 'forehead') return 'الحرارة منخفضة. دفّئوا الطفل وأعيدوا القياس، وتواصلوا مع الطبيب إن بقيت منخفضة.';
    }
    if (e.type === 'diaper') {
      if (e.color === 'pale') return 'البراز الباهت أو الأبيض يحتاج تقييم الطبيب في أقرب وقت.';
      if (e.color === 'red') return 'الاحمرار في البراز قد يكون دمًا. تواصلوا مع الطبيب.';
      if (e.color === 'black' && BT.ageInfo(b).total > 5) return 'البراز الأسود بعد الأيام الأولى يستحق استشارة الطبيب.';
    }
    if (e.type === 'solid' && e.symptoms) return 'إذا ظهر تورّم في الشفتين أو الوجه أو صعوبة في التنفس فاتصلوا بالرقم 999 فورًا. وفي الأعراض الخفيفة أوقفوا هذا الطعام واستشيروا الطبيب.';
    return '';
  }
  // Note templates come from this file; e.value/e.method are numbers/keys we produced. Still escaped where shown.
  const fixHe = (b, txt) => txt;

  /* ---------- Home: today tiles ---------- */
  function todayStats(b) {
    const t0 = BT.today().getTime(), now = Date.now();
    const ev = eventsSince(b, t0);
    const sleepMs = ev.filter((e) => e.type === 'sleep').reduce((a, e) => a + Math.min(e.end, now) - Math.max(e.t, t0), 0) +
      st().timers.filter((t) => t.babyId === b.id && t.type === 'sleep').reduce((a, t) => a + now - Math.max(t.start, t0), 0);
    const diapers = ev.filter((e) => e.type === 'diaper' && e.t >= t0);
    const feeds = ev.filter((e) => ['breast', 'bottle', 'solid'].includes(e.type) && e.t >= t0);
    return { sleepMs, naps: ev.filter((e) => e.type === 'sleep' && e.kind !== 'night' && e.t >= t0).length, diapers, feeds };
  }
  function homeToday(b) {
    const s = todayStats(b), months = BT.ageInfo(b).months;
    const last = lastOf(b, months >= 12 ? ['breast', 'bottle', 'solid'] : ['breast', 'bottle']);
    const lastBreast = lastOf(b, ['breast']);
    const wet = s.diapers.filter((d) => d.kind !== 'dirty').length, dirty = s.diapers.filter((d) => d.kind !== 'wet').length;
    const tile = (l, v, sub, extra = '') => '<div class="tile' + (v === '—' ? '' : ' on') + '"><small>' + l + '</small><b' + extra + '>' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
    const anyToday = s.feeds.length || s.diapers.length || s.sleepMs;
    return timerCards(b) +
      '<div class="tiles">' +
      tile(months >= 12 ? 'آخر وجبة' : 'آخر رضعة', last ? ago(last.end || last.t) : '—', last ? clock(last.t) + (last.type === 'breast' && last.lastSide ? ' · ' + SIDE[last.lastSide] : '') : '', last ? ' data-tick="ago" data-since="' + (last.end || last.t) + '"' : '') +
      tile('النوم اليوم', s.sleepMs ? dur(s.sleepMs) : '—', s.naps ? BT.plural(s.naps, 'nap', true) : '') +
      tile('الحفاضات', s.diapers.length ? num(s.diapers.length) : '—', s.diapers.length ? num(wet) + ' مبلل · ' + num(dirty) + ' متسخ' : '') +
      '</div>' +
      (lastBreast && months < 12 && !timerOf(b, 'breast') ? '<p class="hint side-hint">' + icon('breast') + '<span>الجهة المقترحة للرضعة القادمة: <b>' + SIDE[lastBreast.lastSide === 'l' ? 'r' : 'l'] + '</b></span></p>' : '') +
      (anyToday ? '' : '<p class="hint" style="color:var(--muted);font-size:14px;margin-top:10px">سجّلوا أول رضعة أو حفاض اليوم بلمسة من الأزرار أعلاه.</p>');
  }

  /* ---------- Quick actions (home buttons) ---------- */
  function quickFeed(b) {
    const lb = lastOf(b, ['breast']), next = lb && lb.lastSide === 'l' ? 'r' : 'l';
    const running = timerOf(b, 'breast');
    const body = (running ? '<div class="note">' + icon('clock') + '<span>مؤقت الرضاعة يعمل الآن، تجدونه في الصفحة الرئيسية.</span></div>' :
      '<p class="group-h" style="margin-top:4px">رضاعة طبيعية بمؤقت</p><div class="big2">' +
      ['r', 'l'].map((s) => '<button class="big' + (s === next && lb ? ' sug' : '') + '" data-qstart="' + s + '">' + icon('play') + '<b>ابدأ ب' + SIDE[s] + '</b>' + (s === next && lb ? '<small>مقترحة</small>' : '') + '</button>').join('') + '</div>') +
      '<p class="group-h">أو أضيفوا</p><div class="rows">' +
      [['breast', 'رضاعة طبيعية سابقة', 'بإدخال المدة يدويًا'], ['bottle', 'رضّاعة', 'حليب الأم أو حليب صناعي'], ['solid', 'طعام', 'وجبة أو طعام جديد']]
        .map(([t, a, c]) => '<button class="row" data-qform="' + t + '"><span class="ev-ic ' + TYPES[t].group + '">' + icon(TYPES[t].icon) + '</span><span class="grow"><b>' + a + '</b><small>' + c + '</small></span>' + icon('chevron') + '</button>').join('') + '</div>';
    BT.ui.openLayer(BT.ui.sheet({ id: 'qf', title: 'تغذية ' + esc(b.name), body }));
    $$('[data-qstart]').forEach((x) => (x.onclick = () => { BT.ui.closeLayer(); startTimer(b, 'breast', x.dataset.qstart); }));
    $$('[data-qform]').forEach((x) => (x.onclick = () => { BT.ui.closeLayer(); openForm(b, x.dataset.qform); }));
  }
  function quickSleep(b) {
    const t = timerOf(b, 'sleep');
    if (t) return stopTimer(b, t);
    const body = '<div class="big2"><button class="big sug" id="qs-start">' + icon('moon') + '<b>' + g(b, 'نام', 'نامت') + ' الآن</b><small>ابدأ المؤقت</small></button>' +
      '<button class="big" id="qs-add">' + icon('clock') + '<b>نوم سابق</b><small>أدخلوا البداية والنهاية</small></button></div>' +
      '<button class="row" id="qs-tummy" style="margin-top:12px;border-radius:var(--r);background:var(--card)"><span class="ev-ic other">' + icon('tummy') + '</span><span class="grow"><b>مؤقت وقت البطن</b><small>تمرين يقوّي الرقبة والكتفين</small></span>' + icon('chevron') + '</button>';
    BT.ui.openLayer(BT.ui.sheet({ id: 'qs', title: 'النوم', body }));
    $('#qs-start').onclick = () => { BT.ui.closeLayer(); startTimer(b, 'sleep'); };
    $('#qs-add').onclick = () => { BT.ui.closeLayer(); openForm(b, 'sleep'); };
    $('#qs-tummy').onclick = () => { BT.ui.closeLayer(); startTimer(b, 'tummy'); };
  }
  function quickDiaper(b) {
    const body = '<div class="big3">' + Object.keys(DIAPER).map((k) => '<button class="big" data-qd="' + k + '">' + icon('drop') + '<b>' + DIAPER[k] + '</b></button>').join('') + '</div>' +
      '<p class="hint" style="color:var(--muted);font-size:14px;margin-top:12px">يُحفظ بوقت الآن. لإضافة اللون والقوام أو وقت آخر:</p>' +
      '<button class="btn soft block" id="qd-more" style="margin-top:8px">إضافة مع التفاصيل</button>';
    BT.ui.openLayer(BT.ui.sheet({ id: 'qd', title: 'حفاض', body }));
    $$('[data-qd]').forEach((x) => (x.onclick = async () => {
      const ev = { id: BT.uid(), type: 'diaper', t: Date.now(), kind: x.dataset.qd };
      x.disabled = true;
      try { await putEvent(b, ev); } catch (e) { x.disabled = false; return; }
      BT.ui.closeLayer(); BT.ui.toast('حُفظ: حفاض ' + DIAPER[ev.kind] + ' · ' + clock(ev.t)); BT.ui.render();
    }));
    $('#qd-more').onclick = () => { BT.ui.closeLayer(); openForm(b, 'diaper'); };
  }
  function openAdd(b) {
    const timers = [['breast', 'مؤقت رضاعة'], ['sleep', 'مؤقت نوم'], ['tummy', 'مؤقت وقت البطن']].filter(([t]) => !timerOf(b, t));
    const body = (timers.length ? '<p class="group-h" style="margin-top:4px">ابدأ مؤقتًا</p><div class="chips">' +
      timers.map(([t, l]) => '<button class="chip-btn" data-astart="' + t + '">' + icon('play') + l + '</button>').join('') + '</div>' : '') +
      '<p class="group-h">أضيفوا إلى السجل</p><div class="type-grid">' +
      Object.keys(TYPES).map((t) => '<button class="type" data-aform="' + t + '"><span class="ev-ic ' + TYPES[t].group + '">' + icon(TYPES[t].icon) + '</span>' + TYPES[t].label + '</button>').join('') + '</div>';
    BT.ui.openLayer(BT.ui.sheet({ id: 'add', title: 'إضافة إلى السجل', body }));
    $$('[data-astart]').forEach((x) => (x.onclick = () => { BT.ui.closeLayer(); if (x.dataset.astart === 'breast') quickFeed(b); else startTimer(b, x.dataset.astart); }));
    $$('[data-aform]').forEach((x) => (x.onclick = () => { BT.ui.closeLayer(); openForm(b, x.dataset.aform); }));
  }

  /* ---------- Event form ---------- */
  const fui = { draft: null, type: null, editId: null };
  function seg(name, opts, val) {
    return '<div class="seg wrap-seg" role="group">' + Object.keys(opts).map((k) => '<button type="button" data-f="' + name + '" data-v="' + k + '" aria-pressed="' + (val === k) + '">' + opts[k] + '</button>').join('') + '</div>';
  }
  const fld = (id, label, inner, opt) => '<div class="field"><label for="' + id + '">' + label + (opt ? ' <small style="color:var(--muted);font-weight:400">(اختياري)</small>' : '') + '</label>' + inner + '<span class="err" id="' + id + '-err" hidden></span></div>';
  const fldS = (label, inner, opt) => '<div class="field"><span class="lbl">' + label + (opt ? ' <small style="color:var(--muted);font-weight:400">(اختياري)</small>' : '') + '</span>' + inner + '</div>';
  const inp = (id, val, attrs = '') => '<input class="input" id="' + id + '" value="' + esc(val ?? '') + '" ' + attrs + '>';
  const unit = (id, val, u, ph) => '<div class="unit">' + inp(id, val, 'inputmode="decimal" autocomplete="off" placeholder="' + ph + '"') + '<span>' + u + '</span></div>';
  const sel = (id, opts, val, blank) => '<select class="input" id="' + id + '">' + (blank ? '<option value="">' + blank + '</option>' : '') + Object.keys(opts).map((k) => '<option value="' + k + '"' + (val === k ? ' selected' : '') + '>' + opts[k] + '</option>').join('') + '</select>';

  function openForm(b, type, id, restore) {
    const ev = id && st().days.reduce((f, d) => f || d.events.find((e) => e.id === id), null);
    fui.type = ev ? ev.type : type;
    fui.editId = ev ? ev.id : null;
    const now = Date.now();
    const base = { t: toInput(now - (['sleep', 'breast', 'tummy'].includes(fui.type) ? 30 * MIN : 0)), end: toInput(now), note: '' };
    if (restore) fui.draft = restore;
    else if (ev) {
      fui.draft = { ...ev, t: toInput(ev.t), end: ev.end ? toInput(ev.end) : '', leftMin: ev.left != null ? Math.round(ev.left / 60) : '', rightMin: ev.right != null ? Math.round(ev.right / 60) : '',
        mins: ev.type === 'tummy' ? Math.round((ev.end - ev.t) / MIN) : ev.mins ?? '' };
    } else {
      const lb = lastOf(b, ['breast']);
      fui.draft = { ...base, ...{
        breast: { leftMin: '', rightMin: '', lastSide: lb && lb.lastSide === 'l' ? 'r' : 'l' },
        bottle: { amount: '', milk: (lastOf(b, ['bottle']) || {}).milk || 'formula' },
        solid: { food: '', amount: '', reaction: '', isNew: false, symptoms: false },
        sleep: { kind: defaultSleepKind(now - 30 * MIN) },
        diaper: { kind: 'wet', color: '', texture: '' },
        pump: { amount: '', side: 'both' }, mood: { mood: 'calm' }, cry: { mins: '' },
        temp: { value: '', method: 'armpit' }, med: { name: '', dose: '' }, bath: {}, tummy: { mins: '' },
      }[fui.type] };
    }
    renderForm(b);
  }

  function formBody(b) {
    const d = fui.draft, T = fui.type;
    const when = (label = 'الوقت') => fld('e-t', label, inp('e-t', d.t, 'type="datetime-local" max="' + toInput(Date.now() + 5 * MIN) + '"'));
    const note = fld('e-note', 'ملاحظة', inp('e-note', d.note, 'maxlength="140" autocomplete="off"'), true);
    const months = BT.ageInfo(b).months;
    switch (T) {
      case 'breast': return when('البداية') + '<div class="grid2">' + fld('e-rightMin', 'اليمنى', unit('e-rightMin', d.rightMin, 'دقيقة', '10')) + fld('e-leftMin', 'اليسرى', unit('e-leftMin', d.leftMin, 'دقيقة', '10')) + '</div>' +
        fldS('انتهت الرضعة بالجهة', seg('lastSide', { r: 'اليمنى', l: 'اليسرى' }, d.lastSide)) + note;
      case 'bottle': return when() + fld('e-amount', 'الكمية', unit('e-amount', d.amount, 'مل', '120')) + fldS('نوع الحليب', seg('milk', MILK, d.milk)) + note;
      case 'solid': return (months < 4 ? '<div class="note warn" style="margin-top:8px">' + icon('info') + '<span>يُنصح عادةً ببدء الطعام الصلب قرب عمر ٦ أشهر. استشيروا الطبيب قبل البدء.</span></div>' : '') +
        when() + fld('e-food', 'الطعام', inp('e-food', d.food, 'maxlength="60" autocomplete="off" placeholder="مثال: جزر مهروس"')) +
        fld('e-amount', 'الكمية', inp('e-amount', d.amount, 'maxlength="40" autocomplete="off" placeholder="مثال: ٣ ملاعق صغيرة"'), true) +
        fldS(g(b, 'هل أعجبه؟', 'هل أعجبها؟'), seg('reaction', { liked: g(b, 'أعجبه', 'أعجبها'), ok: 'عادي', disliked: g(b, 'رفضه', 'رفضته') }, d.reaction), true) +
        '<label class="check"><input type="checkbox" id="e-isNew"' + (d.isNew ? ' checked' : '') + '><span><b>طعام جديد</b><small>انتظروا ٣ إلى ٥ أيام قبل تقديم طعام جديد آخر لملاحظة أي تحسس.</small></span></label>' +
        '<label class="check"><input type="checkbox" id="e-symptoms"' + (d.symptoms ? ' checked' : '') + '><span><b>ظهرت أعراض بعد الأكل</b><small>طفح، حكة، قيء، أو تورّم</small></span></label>' + note;
      case 'sleep': return when(g(b, 'نام', 'نامت')) + fld('e-end', g(b, 'استيقظ', 'استيقظت'), inp('e-end', d.end, 'type="datetime-local"')) +
        fldS('النوع', seg('kind', { nap: 'قيلولة', night: 'نوم الليل' }, d.kind)) + note;
      case 'diaper': return when() + fldS('الحالة', seg('kind', DIAPER, d.kind)) +
        (d.kind !== 'wet' ? '<div class="grid2">' + fld('e-color', 'اللون', sel('e-color', COLORS, d.color, '—'), true) + fld('e-texture', 'القوام', sel('e-texture', TEXTURE, d.texture, '—'), true) + '</div>' : '') + note;
      case 'pump': return when() + fld('e-amount', 'الكمية', unit('e-amount', d.amount, 'مل', '90')) + fldS('الجهة', seg('side', PUMPSIDE, d.side)) + note;
      case 'mood': return when() + fldS('كيف كان المزاج؟', seg('mood', MOODS, d.mood)) + note;
      case 'cry': return when('البداية') + fld('e-mins', 'المدة', unit('e-mins', d.mins, 'دقيقة', '20')) +
        '<p class="hint" style="color:var(--muted);font-size:14px;margin-top:8px">البكاء الطويل في الأشهر الأولى شائع. إن كان البكاء مختلفًا عن المعتاد أو مع حرارة أو رفض للرضاعة فاستشيروا الطبيب.</p>' + note;
      case 'temp': return when() + '<div class="grid2">' + fld('e-value', 'الحرارة', unit('e-value', d.value, '°م', '37.2')) + fld('e-method', 'طريقة القياس', sel('e-method', METHOD, d.method)) + '</div>' + note;
      case 'med': return when() + fld('e-name', 'اسم الدواء', inp('e-name', d.name, 'maxlength="60" autocomplete="off" placeholder="مثال: باراسيتامول"')) +
        fld('e-dose', 'الجرعة', inp('e-dose', d.dose, 'maxlength="40" autocomplete="off" placeholder="مثال: ٢٫٥ مل"'), true) +
        '<p class="hint" style="color:var(--muted);font-size:14px;margin-top:8px">التزموا بالجرعة التي حددها الطبيب أو الصيدلي حسب وزن الطفل.</p>' + note;
      case 'bath': return when() + note;
      case 'tummy': return when('البداية') + fld('e-mins', 'المدة', unit('e-mins', d.mins, 'دقيقة', '5')) + note;
    }
    return '';
  }
  function renderForm(b) {
    const T = TYPES[fui.type], edit = !!fui.editId;
    const body = formBody(b) + '<div id="e-alert"></div>' + (edit ? '<button class="btn danger block" style="margin-top:24px" id="e-del" type="button">' + icon('trash') + 'حذف من السجل</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'ef', title: (edit ? 'تعديل: ' : '') + T.label, body, foot: '<button class="btn block" id="e-save" type="button">' + icon('check') + (edit ? 'حفظ التغييرات' : 'حفظ') + '</button>' }), {
      onClose: () => { fui.draft = null; fui.editId = null; BT.ui.snapshot(); },
    });
    const L = BT.ui.layer();
    $$('[data-f]', L).forEach((x) => (x.onclick = () => {
      read(); const k = x.dataset.f, v = x.dataset.v;
      fui.draft[k] = fui.draft[k] === v && k === 'reaction' ? '' : v;
      if (fui.type === 'diaper' && k === 'kind') return renderForm(b);
      $$('[data-f="' + k + '"]', L).forEach((y) => y.setAttribute('aria-pressed', fui.draft[k] === y.dataset.v));
      BT.ui.snapshot();
    }));
    $$('input,select', L).forEach((x) => x.addEventListener('input', () => { read(); BT.ui.snapshot(); }));
    $$('input.input', L).forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#e-save').click(); } }));
    $('#e-save').onclick = () => save(b);
    const del = $('#e-del'); if (del) del.onclick = async () => {
      const ok = await BT.ui.confirmDlg({ title: 'حذف من السجل؟', text: 'سيُحذف هذا الإدخال نهائيًا.', ok: 'حذف', danger: true });
      if (!ok) return;
      try { await deleteEvent(b, fui.editId); } catch (e) { return; }
      BT.ui.toast('حُذف من السجل.'); BT.ui.render();
    };
    BT.ui.snapshot();
  }
  function read() {
    const d = fui.draft;
    $$('#layer [id^="e-"]').forEach((el) => {
      const k = el.id.slice(2);
      if (el.type === 'checkbox') d[k] = el.checked;
      else if ('value' in el && el.tagName !== 'BUTTON' && el.tagName !== 'DIV' && el.tagName !== 'SPAN') d[k] = el.value;
    });
  }
  function showErr(id, msg) { const el = $('#' + id + '-err'); if (el) { el.textContent = msg; el.hidden = false; } const i = $('#' + id); if (i) { i.setAttribute('aria-invalid', 'true'); i.focus(); } }
  function clearErrs() { $$('#layer .err').forEach((e) => { e.hidden = true; }); $$('#layer [aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid')); }

  async function save(b) {
    read(); clearErrs();
    const d = fui.draft, T = fui.type, now = Date.now();
    const t = fromInput(d.t), birth = BT.parseYmd(b.birthDate).getTime();
    const n = (k) => BT.toNum(d[k]);
    const need = (k, lo, hi, msg) => { const v = n(k); if (v === null || !isFinite(v) || v < lo || v > hi) { showErr('e-' + k, msg); return null; } return v; };
    if (!t) return showErr('e-t', 'اختاروا الوقت.');
    if (t > now + 5 * MIN) return showErr('e-t', 'لا يمكن أن يكون الوقت في المستقبل.');
    if (t < birth) return showErr('e-t', 'الوقت قبل تاريخ الولادة.');
    const old = fui.editId && st().days.reduce((f, x) => f || x.events.find((e) => e.id === fui.editId), null);
    const ev = { id: old ? old.id : BT.uid(), type: T, t, note: (d.note || '').trim() };
    if (T === 'breast') {
      const l = d.leftMin === '' ? 0 : need('leftMin', 0, 120, 'من ٠ إلى ١٢٠ دقيقة.'), r = d.rightMin === '' ? 0 : need('rightMin', 0, 120, 'من ٠ إلى ١٢٠ دقيقة.');
      if (l === null || r === null) return;
      if (!l && !r) return showErr('e-rightMin', 'أدخلوا مدة جهة واحدة على الأقل.');
      Object.assign(ev, { left: Math.round(l * 60), right: Math.round(r * 60), lastSide: d.lastSide || (r && !l ? 'r' : 'l'), end: t + (l + r) * MIN });
    } else if (T === 'bottle') { const a = need('amount', 5, 400, 'أدخلوا كمية بين ٥ و٤٠٠ مل.'); if (a === null) return; Object.assign(ev, { amount: Math.round(a), milk: d.milk }); }
    else if (T === 'solid') {
      if (!(d.food || '').trim()) return showErr('e-food', 'اكتبوا اسم الطعام.');
      Object.assign(ev, { food: d.food.trim(), amount: (d.amount || '').trim(), reaction: d.reaction || '', isNew: !!d.isNew, symptoms: !!d.symptoms });
    } else if (T === 'sleep') {
      const end = fromInput(d.end);
      if (!end) return showErr('e-end', 'اختاروا وقت الاستيقاظ.');
      if (end <= t) return showErr('e-end', 'وقت الاستيقاظ يجب أن يكون بعد وقت النوم.');
      if (end - t > 16 * HOUR) return showErr('e-end', 'المدة أطول من ١٦ ساعة. تأكدوا من التاريخ.');
      if (end > now + 5 * MIN) return showErr('e-end', 'لا يمكن أن يكون الوقت في المستقبل.');
      Object.assign(ev, { end, kind: d.kind || 'nap' });
    } else if (T === 'diaper') Object.assign(ev, { kind: d.kind, color: d.kind !== 'wet' ? d.color || '' : '', texture: d.kind !== 'wet' ? d.texture || '' : '' });
    else if (T === 'pump') { const a = need('amount', 1, 500, 'أدخلوا كمية بين ١ و٥٠٠ مل.'); if (a === null) return; Object.assign(ev, { amount: Math.round(a), side: d.side }); }
    else if (T === 'mood') ev.mood = d.mood;
    else if (T === 'cry') { const m = need('mins', 1, 600, 'أدخلوا المدة بالدقائق.'); if (m === null) return; ev.mins = Math.round(m); }
    else if (T === 'temp') { const v = need('value', 34, 43, 'أدخلوا حرارة بين ٣٤ و٤٣.'); if (v === null) return; Object.assign(ev, { value: Math.round(v * 10) / 10, method: d.method }); }
    else if (T === 'med') { if (!(d.name || '').trim()) return showErr('e-name', 'اكتبوا اسم الدواء.'); Object.assign(ev, { name: d.name.trim(), dose: (d.dose || '').trim() }); }
    else if (T === 'tummy') { const m = need('mins', 1, 120, 'أدخلوا المدة بالدقائق.'); if (m === null) return; ev.end = t + Math.round(m) * MIN; }
    const btn = $('#e-save'); btn.disabled = true;
    try { await putEvent(b, ev); } catch (e) { btn.disabled = false; return; }
    BT.ui.flash('[data-ev="' + ev.id + '"]');
    const care = careNote(b, ev);
    fui.draft = null;
    BT.ui.closeLayer();
    if (care) {
      BT.ui.openLayer('<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="care-t"><h2 id="care-t">للاطمئنان</h2><p style="color:var(--ink)">' + esc(fixHe(b, care)) + '</p>' +
        '<button class="btn block" data-close>فهمت</button></div>');
    } else BT.ui.toast(old ? 'حُفظ التعديل.' : 'حُفظ في السجل: ' + TYPES[T].label);
    BT.ui.render();
  }

  /* ---------- The السجل tab ---------- */
  const vui = { day: null, filter: 'all' };
  function view(b) {
    const todayKey = BT.ymd(BT.today());
    if (!vui.day || vui.day > todayKey || vui.day < b.birthDate) vui.day = todayKey;
    const key = vui.day, all = eventsOn(b, key);
    const list = vui.filter === 'all' ? all : all.filter((e) => TYPES[e.type].group === vui.filter);
    const t0 = BT.parseYmd(key).getTime(), t1 = t0 + 864e5;
    const sleepMs = all.filter((e) => e.type === 'sleep').reduce((a, e) => a + Math.min(e.end, t1) - Math.max(e.t, t0), 0);
    const feeds = all.filter((e) => e.type === 'breast' || e.type === 'bottle');
    const ml = all.filter((e) => e.type === 'bottle').reduce((a, e) => a + e.amount, 0);
    const diapers = all.filter((e) => e.type === 'diaper');
    const prev = BT.ymd(new Date(t0 - 864e5)), next = BT.ymd(new Date(t0 + 864e5 + 3600e3));
    const stat = (l, v, s) => '<div class="stat"><small>' + l + '</small><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>';
    return '<header class="band"><div class="wrap">' + BT.ui.topBar(b) +
      '<div class="page-title"><h1>السجل اليومي</h1>' + viewSeg('log') +
      '<div class="daynav"><button class="icon-btn" id="d-prev" aria-label="اليوم السابق"' + (prev < b.birthDate ? ' disabled' : '') + '>' + icon('back') + '</button>' +
      '<b>' + esc(dayLabel(key)) + '</b>' +
      '<button class="icon-btn" id="d-next" aria-label="اليوم التالي"' + (key >= todayKey ? ' disabled' : '') + '>' + icon('chevron') + '</button></div></div></div></header>' +
      '<main class="wrap">' + (key === todayKey ? '<div class="sec">' + timerCards(b) + '</div>' : '') +
      '<section class="sec"><div class="stats">' +
      stat('الرضعات', feeds.length ? num(feeds.length) : '—', ml ? num(ml) + ' مل بالرضّاعة' : '') +
      stat('النوم', sleepMs ? dur(sleepMs) : '—', '') +
      stat('الحفاضات', diapers.length ? num(diapers.length) : '—', diapers.length ? num(diapers.filter((x) => x.kind !== 'wet').length) + ' متسخ' : '') +
      '</div></section>' +
      '<div class="chips scroll" role="group" aria-label="تصفية" style="margin-top:20px">' + FILTERS.map(([k, l]) => '<button class="chip-btn" data-filter="' + k + '" aria-pressed="' + (vui.filter === k) + '">' + l + '</button>').join('') + '</div>' +
      '<section class="sec" style="margin-top:14px" aria-label="الإدخالات">' +
      (list.length ? '<ol class="timeline" id="tl">' + list.map((e) => item(b, e)).join('') + '</ol>'
        : '<div class="empty-log">' + icon('log') + '<p>' + (all.length ? 'لا توجد إدخالات من هذا النوع في هذا اليوم.' : key === todayKey ? 'لم يُسجَّل شيء اليوم بعد. استخدموا زر الإضافة لتسجيل أول إدخال.' : 'لا توجد إدخالات في هذا اليوم.') + '</p></div>') +
      '</section>' + BT.ui.disclaimer + '</main>' +
      '<button class="fab" id="add-ev" aria-label="إضافة إلى السجل">' + icon('plus') + '<span>إضافة</span></button>';
  }
  function item(b, e) {
    const T = TYPES[e.type], care = careNote(b, e);
    const time = e.end && e.end - e.t >= MIN && e.type !== 'tummy' ? clock(e.t) + '<br><span class="ev-end">' + clock(e.end) + '</span>' : clock(e.t);
    return '<li><button class="ev" data-ev="' + esc(e.id) + '"><span class="ev-time">' + time + '</span><span class="ev-ic ' + T.group + '">' + icon(T.icon) + '</span>' +
      '<span class="grow"><b>' + T.label + '</b><small>' + describe(b, e) + '</small>' + (e.note ? '<small class="ev-note">' + esc(e.note) + '</small>' : '') +
      (care ? '<small class="ev-care">' + esc(fixHe(b, care)) + '</small>' : '') + '</span></button></li>';
  }
  function mount(b) {
    $('#d-prev').onclick = () => { vui.day = BT.ymd(new Date(BT.parseYmd(vui.day).getTime() - 864e5 + 3600e3)); BT.ui.render(); };
    $('#d-next').onclick = () => { vui.day = BT.ymd(new Date(BT.parseYmd(vui.day).getTime() + 864e5 + 3600e3)); BT.ui.render(); };
    $$('[data-filter]').forEach((x) => (x.onclick = () => { vui.filter = x.dataset.filter; BT.ui.render(); }));
    $$('[data-ev]').forEach((x) => (x.onclick = () => openForm(b, null, x.dataset.ev)));
    $('#add-ev').onclick = () => openAdd(b);
    bindTimers(b);
  }
  // Viewers can export the page as Markdown: hand over the whole day, unfiltered.
  addEventListener('claude:export', (e) => {
    const b = BT.ui && BT.ui.active();
    if (!b || !$('#tl') || !e.detail || !e.detail.setRows) return;
    e.detail.setRows('#tl', eventsOn(b, vui.day).map((x) => ({ 'الوقت': clock(x.t), 'النوع': TYPES[x.type].label, 'التفاصيل': describe(b, x).replace(/&[a-z#0-9]+;/g, ''), 'ملاحظة': x.note || '' })));
  });

  // Switch between the day view and the patterns view (both under the السجل tab)
  const viewSeg = (on) => '<nav class="seg band-seg" aria-label="عرض السجل">' + [['log', 'اليوم'], ['patterns', 'الأنماط']]
    .map(([h, t]) => '<a href="#' + h + '"' + (on === h ? ' aria-current="page"' : '') + '>' + t + '</a>').join('') + '</nav>';

  /* ---------- Lifecycle helpers used by app.js ---------- */
  async function removeBaby(id) {
    for (const d of st().days.filter((x) => x.babyId === id)) { try { await BT.store.remove('days', d.id); } catch (e) { /* continue */ } }
    for (const t of st().timers.filter((x) => x.babyId === id)) { try { await BT.store.remove('timers', t.id); } catch (e) { /* continue */ } }
    st().days = st().days.filter((x) => x.babyId !== id);
    st().timers = st().timers.filter((x) => x.babyId !== id);
  }
  const snap = () => (fui.draft ? { type: fui.type, editId: fui.editId, draft: fui.draft } : null);

  BT.log = { TYPES, viewSeg, view, mount, homeToday, bindTimers, quickFeed, quickSleep, quickDiaper, openForm, openAdd, removeBaby, snap, timerOf, lastOf, eventsOn, eventsSince, dur, clock, describe };
})(window.BT);
