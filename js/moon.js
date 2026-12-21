/* نَمَا — the moon: the app's one signature element.
   1. Small flat moons (SVG) used as progress marks: `mini(share)`, `half(side)`.
   2. The big moon on the home screen (canvas): a lit sphere whose dark side is the sky.
   3. The model behind it: awake, the moon thins toward the baby's own usual sleep time;
      asleep, it fills over the baby's own usual sleep length. "Usual" always comes from
      this baby's log, never from general claims.
   4. The real moon on a given night (for the birth night and memories). */
window.BT = window.BT || {};
(function (BT) {
  'use strict';
  const MIN = 60e3, HOUR = 36e5, DAY = 864e5;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Small moons ---------- */
  // Lit share k (0–1), lit from the right
  function path(k, c, r) {
    const x = r * (1 - 2 * k), s = x > 0 ? 0 : 1;
    return 'M' + c + ' ' + (c - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + c + ' ' + (c + r) + 'A' + Math.abs(x).toFixed(2) + ' ' + r + ' 0 0 ' + s + ' ' + c + ' ' + (c - r) + 'Z';
  }
  function mini(k, cls = '', flip) {
    k = clamp(k || 0, 0, 1);
    return '<svg class="mn ' + cls + '" viewBox="0 0 48 48" aria-hidden="true"' + (flip ? ' style="transform:scaleX(-1)"' : '') + '><circle class="mn-d" cx="24" cy="24" r="23"/>' +
      (k >= 0.995 ? '<circle class="mn-l" cx="24" cy="24" r="23"/>' : k > 0.004 ? '<path class="mn-l" d="' + path(k, 24, 23) + '"/>' : '') + '</svg>';
  }
  // Which side a breastfeed ended on: the half that is filled (baby's log uses l / r)
  const half = (side) => '<svg class="mn feed" viewBox="0 0 48 48" aria-hidden="true"><circle class="mn-d" cx="24" cy="24" r="23"/><path class="mn-l" d="M24 1A23 23 0 0 ' + (side === 'r' ? 1 : 0) + ' 24 47Z"/></svg>';

  /* ---------- The real moon on a night ---------- */
  const SYN = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14);
  function real(dateStr) {
    const d = BT.parseYmd(dateStr); if (!d) return null;
    const age = ((((d.getTime() + 21 * HOUR - NEW0) / DAY) % SYN) + SYN) % SYN; // at 9 pm that day
    const k = (1 - Math.cos(2 * Math.PI * age / SYN)) / 2;
    const name = age < 1.5 || age > SYN - 1.5 ? 'محاق' : age < 6 ? 'هلال' : age < 9 ? 'تربيع أول' : age < 13.3 ? 'أحدب متزايد' : age < 16.3 ? 'بدر' : age < 20.7 ? 'أحدب متناقص' : age < 23.7 ? 'تربيع ثانٍ' : 'هلال آخر الشهر';
    return { k, waning: age > SYN / 2, name };
  }
  const realMini = (dateStr, cls = '') => { const r = real(dateStr); return r ? mini(r.k, cls, r.waning) : ''; };

  /* ---------- Model: what the moon shows at any moment ---------- */
  const median = (a) => { if (a.length < 3) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const isNight = (ms) => { const h = new Date(ms).getHours(); return h >= 19 || h < 5; };
  const STALE = 12 * HOUR; // awake longer than this means sleep simply is not being logged

  function model(b, now = Date.now()) {
    const from = now - 11 * DAY, list = [];
    BT.state.days.forEach((d) => { if (d.babyId === b.id) d.events.forEach((e) => { if (e.type === 'sleep' && e.end > from && e.t <= now) list.push({ t: e.t, end: e.end, kind: e.kind }); }); });
    list.sort((x, y) => x.t - y.t);
    const S = [];
    list.forEach((e) => { const p = S[S.length - 1]; if (p && e.t <= p.end) p.end = Math.max(p.end, e.end); else S.push(e); });
    const tm = BT.log.timerOf(b, 'sleep');
    const awakeDay = [], awakeNight = [], naps = [], nights = [];
    S.forEach((e, i) => {
      (e.kind === 'night' ? nights : naps).push(e.end - e.t);
      const n = S[i + 1]; if (!n) return;
      const gap = n.t - e.end;
      if (isNight(e.end)) { if (gap >= 3 * MIN && gap <= 4 * HOUR) awakeNight.push(gap); }
      else if (gap >= 20 * MIN && gap <= 10 * HOUR) awakeDay.push(gap);
    });
    if (tm) {
      while (S.length && S[S.length - 1].end > tm.start) { const p = S[S.length - 1]; if (p.t >= tm.start) S.pop(); else { p.end = tm.start; break; } }
      S.push({ t: tm.start, end: Infinity, live: true, kind: isNight(tm.start) ? 'night' : 'nap' });
    }
    const u = { awake: median(awakeDay), awakeNight: median(awakeNight) || median(awakeDay), nap: median(naps), night: median(nights) };
    const usualAwake = (end) => (isNight(end) ? u.awakeNight : u.awake);
    const usualSleep = (e) => (e.kind === 'night' ? u.night : u.nap);
    function at(t) {
      let i = S.length - 1; while (i >= 0 && S[i].t > t) i--;
      if (i < 0) return { known: false };
      const e = S[i], n = S[i + 1];
      if (t < e.end) {
        const usual = usualSleep(e), len = e.live ? usual || 1.5 * HOUR : e.end - e.t;
        return { known: true, asleep: true, since: e.t, d: t - e.t, usual, kind: e.kind, k: clamp(0.12 + 0.88 * (t - e.t) / len, 0.12, 1) };
      }
      const d = t - e.end, usual = usualAwake(e.end), len = n ? n.t - e.end : usual;
      if (n ? len > STALE : d > STALE) return { known: false };
      return { known: true, asleep: false, since: e.end, d, usual, night: isNight(e.end), k: len ? clamp(1 - 0.88 * d / len, 0.1, 1) : 1 };
    }
    // Is there enough in the last 24 hours to replay?
    const replay = S.some((e) => e.end > now - DAY && e.t < now - 10 * MIN);
    return { at, usual: u, replay, sleeps: S };
  }

  /* ---------- The big moon ---------- */
  const N = 720;
  let node = null, cx = null, img = null, idx = null, X = null, Z = null, E = null, SH = null;
  function build() {
    node = document.createElement('div'); node.className = 'moon';
    const cv = document.createElement('canvas'); cv.width = cv.height = N; cv.setAttribute('aria-hidden', 'true'); node.appendChild(cv);
    cx = cv.getContext('2d'); img = cx.createImageData(N, N);
    const seas = [[.18, -.34, .3, .1], [.46, -.02, .24, .09], [-.26, -.3, .34, .09], [-.42, .16, .26, .07], [.1, .42, .2, .05], [.62, .34, .13, .06], [-.05, .02, .2, .04]];
    const ii = [], xx = [], zz = [], ee = [], ss = [], R = .985;
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const px = (x + .5) / N * 2 - 1, py = (y + .5) / N * 2 - 1, q = (px * px + py * py) / (R * R);
      if (q >= 1) continue;
      let v = 0; for (const [a, b, r, w] of seas) { const m = ((px - a) ** 2 + (py - b) ** 2) / (r * r); v += w * Math.exp(-(m ** 1.6)); }
      ii.push(i * 4); xx.push(px / R); zz.push(Math.sqrt(1 - q)); ss.push(1 - v * 2.3);
      ee.push(Math.min(1, (1 - Math.sqrt(q)) * N * R / 2));
    }
    idx = Uint32Array.from(ii); X = Float32Array.from(xx); Z = Float32Array.from(zz); E = Float32Array.from(ee); SH = Float32Array.from(ss);
  }
  const DAYC = [255, 255, 255, 158, 193, 224], NIGHTC = [255, 248, 236, 196, 208, 234];
  // k: lit share, m: 0 day colours … 1 night colours
  function paint(k, m) {
    const c = DAYC.map((v, i) => v + (NIGHTC[i] - v) * m), th = Math.acos(clamp(2 * k - 1, -1, 1)), lx = Math.sin(th), lz = Math.cos(th), d = img.data;
    const r0 = c[3], g0 = c[4], b0 = c[5], r1 = c[0] - r0, g1 = c[1] - g0, b1 = c[2] - b0;
    for (let j = 0; j < idx.length; j++) {
      const l = X[j] * lx + Z[j] * lz, p = idx[j];
      let a = (l + .01) * 5; a = a < 0 ? 0 : a > 1 ? 1 : a; a = a * a * (3 - 2 * a);
      let s = .5 + .62 * (l > 0 ? l : 0); s = (s > 1 ? 1 : s) * SH[j];
      d[p] = r0 + r1 * s; d[p + 1] = g0 + g1 * s; d[p + 2] = b0 + b1 * s; d[p + 3] = 255 * E[j] * (.055 + .945 * a);
    }
    cx.putImageData(img, 0, 0);
  }
  const cur = { k: 1, m: 0, tk: null, tm: null };
  let raf = 0;
  function set(k, night, ms) {
    const m = night ? 1 : 0;
    if (cur.tk !== null && Math.abs(cur.tk - k) < .0005 && cur.tm === m) return; // already there, or on the way
    cur.tk = k; cur.tm = m; cancelAnimationFrame(raf);
    if (!ms || reduced()) { cur.k = k; cur.m = m; paint(k, m); return; }
    const k0 = cur.k, m0 = cur.m, t0 = performance.now();
    (function f(n) {
      const u = clamp((n - t0) / ms, 0, 1), e = 1 - (1 - u) ** 4;
      cur.k = k0 + (k - k0) * e; cur.m = m0 + (m - m0) * e; paint(cur.k, cur.m);
      if (u < 1) raf = requestAnimationFrame(f);
    })(t0);
  }
  // The canvas survives re-renders, so the phase always moves on from where it was
  function mount(host) { if (!node) { build(); paint(cur.k, cur.m); } host.appendChild(node); return node; }
  const start = (k) => { cur.k = k; cur.tk = null; };

  BT.moon = { path, mini, half, real, realMini, model, mount, set, start };
})(window.BT);
