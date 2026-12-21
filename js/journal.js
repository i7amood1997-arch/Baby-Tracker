/* نَمَا — Stage 7: memories journal ("ذكريات"). Firsts and special moments with date,
   photo and note, shown as a timeline grouped by month. One record per memory in
   "journal" ({id, babyId, date, title, note, photo}). Photos are shrunk to 640px. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const { esc, icon, g } = BT;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const st = () => BT.state;
  // Suggested firsts; {m|f} follows the baby's sex
  const PRESETS = ['أول ابتسامة', 'أول ضحكة', 'أول مرة {تقلّب|تقلّبت}', 'أول سن', 'أول طعام', 'أول مرة {جلس|جلست} {وحده|وحدها}', 'أول كلمة', 'أول خطوة', 'أول قصة شعر', 'أول عيد', 'أول رحلة', 'أول يوم في الحضانة'];
  const tx = (b, s) => BT.expect.tx(b, s);
  const photoTag = (p, cls = '') => (/^data:image\/(jpeg|png|webp);base64,/.test(p || '') ? '<img class="' + cls + '" src="' + esc(p) + '" alt="">' : '');
  const list = (b) => st().journal.filter((j) => j.babyId === b.id).sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : (y.createdAt || 0) - (x.createdAt || 0)));

  function view(b) {
    const items = list(b);
    const groups = [];
    items.forEach((j) => {
      const d = BT.parseYmd(j.date), key = d.getFullYear() + '-' + d.getMonth();
      let gp = groups.find((x) => x.key === key);
      if (!gp) { let label = ''; try { label = new Intl.DateTimeFormat('ar-BH-u-nu-latn', { month: 'long', year: 'numeric' }).format(d); } catch (e) { label = j.date.slice(0, 7); } groups.push(gp = { key, label, items: [] }); }
      gp.items.push(j);
    });
    const used = new Set(items.map((j) => j.title));
    const suggest = PRESETS.map((p) => tx(b, p)).filter((p) => !used.has(p)).slice(0, 6);
    return '<header class="band"><div class="wrap">' + BT.ui.topBar(b) +
      '<div class="page-title"><h1>ذكريات ' + esc(b.name) + '</h1><p>اللحظات الأولى التي لا تريدون نسيانها</p></div></div></header>' +
      '<main class="wrap">' +
      (suggest.length ? '<section class="sec"><p class="group-h" style="margin-top:0">أضيفوا لحظة</p><div class="chips">' +
        suggest.map((p) => '<button class="chip-btn" data-jpreset="' + esc(p) + '">' + icon('plus') + esc(p) + '</button>').join('') +
        '<button class="chip-btn" data-jpreset="">' + icon('plus') + 'لحظة أخرى</button></div></section>' : '') +
      (items.length ? groups.map((gp) => '<section class="sec"><h2 class="j-month">' + esc(gp.label) + '</h2><div class="j-grid">' +
        gp.items.map((j) => '<button class="j-card' + (j.photo ? ' has-ph' : '') + '" data-jedit="' + esc(j.id) + '">' + (j.photo ? photoTag(j.photo) : '<span class="j-ph"><img src="img/keepsake.webp" alt="" loading="lazy"></span>') +
          '<span class="j-txt"><small>' + esc(BT.fmtDate(BT.parseYmd(j.date))) + ' · ' + esc(BT.agePhrase(BT.parseYmd(b.birthDate), BT.parseYmd(j.date))) + '</small><b>' + esc(j.title) + '</b>' + (j.note ? '<span>' + esc(j.note) + '</span>' : '') + '</span></button>').join('') +
        '</div></section>').join('')
        : '<section class="sec empty-log"><img class="empty-art" src="img/keepsake.webp" alt=""><h2 style="color:var(--ink);margin-top:8px">لا توجد ذكريات بعد</h2><p>اختاروا لحظة من الأعلى، وأضيفوا صورة وكلمات تتذكرونها بها.</p></section>') +
      '<p class="chart-cap" style="margin-top:20px">تُصغَّر الصور لتوفير المساحة.</p>' + BT.ui.disclaimer + '</main>' +
      '<button class="fab" id="j-add" aria-label="إضافة ذكرى">' + icon('plus') + '<span>ذكرى</span></button>';
  }

  const fui = { draft: null, id: null };
  function openForm(b, id, preset, restore) {
    const j = id ? st().journal.find((x) => x.id === id) : null;
    fui.id = j ? j.id : null;
    fui.draft = restore || (j ? { title: j.title, date: j.date, note: j.note || '', photo: j.photo || '' } : { title: preset || '', date: BT.ymd(BT.today()), note: '', photo: '' });
    const d = fui.draft;
    const body = '<div class="j-prev">' + (d.photo ? photoTag(d.photo) : '<span>' + icon('camera') + '</span>') + '</div>' +
      '<div class="btn-row" style="margin-top:10px"><label class="btn soft" for="j-photo" tabindex="0">' + icon('camera') + (d.photo ? 'تغيير الصورة' : 'إضافة صورة') + '</label>' +
      (d.photo ? '<button class="btn soft" id="j-photo-rm" type="button">إزالة</button>' : '') + '</div><input type="file" id="j-photo" accept="image/*" class="sr">' +
      '<div class="field"><label for="j-title">اللحظة</label><input class="input" id="j-title" maxlength="60" autocomplete="off" value="' + esc(d.title) + '" placeholder="مثال: أول ابتسامة"><span class="err" id="j-title-err" hidden></span></div>' +
      '<div class="field"><label for="j-date">التاريخ</label><input class="input" type="date" id="j-date" min="' + esc(b.birthDate) + '" max="' + BT.ymd(BT.today()) + '" value="' + esc(d.date) + '"><span class="err" id="j-date-err" hidden></span></div>' +
      '<div class="field"><label for="j-note">ماذا حدث؟ <small style="color:var(--muted);font-weight:400">(اختياري)</small></label><textarea class="input" id="j-note" rows="3" maxlength="500" placeholder="' + esc(tx(b, 'مثال: {ابتسم|ابتسمت} عندما غنّت له جدته'.replace('له جدته', '{له جدته|لها جدتها}'))) + '">' + esc(d.note) + '</textarea></div>' +
      (j ? '<button class="btn danger block" id="j-del" style="margin-top:20px">' + icon('trash') + 'حذف الذكرى</button>' : '');
    BT.ui.openLayer(BT.ui.sheet({ id: 'jf', title: j ? 'ذكرى' : 'ذكرى جديدة', body, foot: '<button class="btn block" id="j-save">' + icon('check') + 'حفظ</button>' }), {
      onClose: () => { fui.draft = null; BT.ui.snapshot(); },
    });
    const read = () => { d.title = $('#j-title').value.trim(); d.date = $('#j-date').value; d.note = $('#j-note').value.trim(); };
    $$('#layer .input').forEach((x) => x.addEventListener('input', () => { read(); BT.ui.snapshot(); }));
    const ph = $('#j-photo');
    ph.onchange = async () => { const f = ph.files && ph.files[0]; if (!f) return; read(); try { d.photo = await BT.ui.shrinkPhoto(f, 640, true); openForm(b, id, null, d); } catch (e) { BT.ui.toast('تعذّر فتح الصورة. جرّبوا صورة أخرى.'); } };
    const pl = $('label[for=j-photo]'); pl.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ph.click(); } };
    const rm = $('#j-photo-rm'); if (rm) rm.onclick = () => { read(); d.photo = ''; openForm(b, id, null, d); };
    $('#j-save').onclick = async () => {
      read();
      const err = (k, m) => { const e = $('#j-' + k + '-err'); e.textContent = m; e.hidden = false; $('#j-' + k).focus(); };
      if (!d.title) return err('title', 'اكتبوا اسم اللحظة.');
      const dt = BT.parseYmd(d.date);
      if (!dt || dt > BT.today() || d.date < b.birthDate) return err('date', 'اختاروا تاريخًا بين الولادة واليوم.');
      const r = { ...(j || {}), id: j ? j.id : BT.uid(), babyId: b.id, title: d.title, date: d.date, note: d.note, photo: d.photo || '', demo: j ? !!j.demo : false, createdAt: j ? j.createdAt : Date.now(), updatedAt: Date.now() };
      const btn = $('#j-save'); btn.disabled = true;
      try { await BT.store.put('journal', r); } catch (e) { btn.disabled = false; return; }
      st().journal = st().journal.filter((x) => x.id !== r.id).concat(r);
      BT.ui.flash('[data-jedit="' + r.id + '"]');
      fui.draft = null; BT.ui.closeLayer(); BT.ui.toast(j ? 'حُفظت الذكرى.' : 'أُضيفت الذكرى.'); BT.ui.render();
    };
    const del = $('#j-del'); if (del) del.onclick = async () => {
      const ok = await BT.ui.confirmDlg({ title: 'حذف الذكرى؟', text: 'ستُحذف هذه الذكرى وصورتها نهائيًا.', ok: 'حذف', danger: true });
      if (!ok) return;
      try { await BT.store.remove('journal', j.id); } catch (e) { return; }
      st().journal = st().journal.filter((x) => x.id !== j.id); BT.ui.toast('حُذفت الذكرى.'); BT.ui.render();
    };
    BT.ui.snapshot();
  }

  function mount(b) {
    $$('[data-jpreset]').forEach((x) => (x.onclick = () => openForm(b, null, x.dataset.jpreset)));
    $$('[data-jedit]').forEach((x) => (x.onclick = () => openForm(b, x.dataset.jedit)));
    $('#j-add').onclick = () => openForm(b);
  }

  function homeCard(b) {
    const items = list(b), last = items[0], photos = items.filter((j) => j.photo).slice(0, 3);
    return '<section class="sec"><a class="j-home" href="#journal">' +
      (photos.length ? '<span class="j-stack">' + photos.map((j) => photoTag(j.photo)).join('') + '</span>' : '<span class="j-stack"><img src="img/keepsake.webp" alt="" loading="lazy"></span>') +
      '<span class="grow"><small>ذكريات ' + esc(b.name) + '</small><b>' + (last ? esc(last.title) : 'سجّلوا أول ذكرى') + '</b><small>' + (last ? esc(BT.fmtDate(BT.parseYmd(last.date))) + (items.length > 1 ? ' · ' + BT.plural(items.length, 'memory', true) : '') : 'أول ابتسامة، أول سن، أول خطوة…') + '</small></span>' + icon('chevron') + '</a></section>';
  }

  async function removeBaby(id) {
    for (const j of st().journal.filter((x) => x.babyId === id)) { try { await BT.store.remove('journal', j.id); } catch (e) { /* continue */ } }
    st().journal = st().journal.filter((x) => x.babyId !== id);
  }
  const snap = () => (fui.draft ? { id: fui.id, draft: fui.draft } : null);

  BT.journal = { view, mount, homeCard, openForm, removeBaby, snap, list };
})(window.BT);
