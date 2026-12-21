/* نَمَا — storage layer, reused by every stage.

   Data is kept as named collections of records ({id, ...}). The app talks only to
   BT.store; the backend underneath is chosen at start-up:

   1. "cloud"  – when the page runs as a Claude artifact, each viewer's own private
                 space in the artifact database (data/users/<id>/lists/<collection>).
                 It follows the person across devices.
   2. "device" – IndexedDB in this browser (the normal case for the stand-alone app).
   3. "local"  – localStorage, if IndexedDB is unavailable.
   4. "memory" – nothing persists (private browsing with storage blocked).

   Later stages: keep logs as one record per baby per day (not one per event), so
   the number of records stays small. */
window.BT = window.BT || {};
(function (BT) {
  'use strict';

  /* ---------- IndexedDB backend ---------- */
  function idbBackend() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('no idb'));
      const req = indexedDB.open('nama-baby', 1);
      req.onupgradeneeded = () => {
        const os = req.result.createObjectStore('rec', { keyPath: 'k' });
        os.createIndex('c', 'c');
      };
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = (mode, fn) => new Promise((res, rej) => {
          const t = db.transaction('rec', mode), os = t.objectStore('rec');
          let out; const r = fn(os);
          if (r) r.onsuccess = () => { out = r.result; };
          t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
        });
        resolve({
          kind: 'device',
          list: (c) => tx('readonly', (os) => os.index('c').getAll(c)).then((rows) => (rows || []).map((r) => r.v)),
          put: (c, v) => tx('readwrite', (os) => os.put({ k: c + '/' + v.id, c, v })),
          remove: (c, id) => tx('readwrite', (os) => os.delete(c + '/' + id)),
          clear: () => tx('readwrite', (os) => os.clear()),
        });
      };
    });
  }

  /* ---------- localStorage / memory backends ---------- */
  function lsBackend() {
    const P = 'nama:';
    let ls = null;
    try { ls = window.localStorage; ls.setItem(P + 't', '1'); ls.removeItem(P + 't'); } catch (e) { ls = null; }
    const mem = {};
    const read = (c) => { try { return JSON.parse((ls ? ls.getItem(P + c) : mem[c]) || '{}'); } catch (e) { return {}; } };
    const write = (c, o) => { const s = JSON.stringify(o); if (ls) ls.setItem(P + c, s); else mem[c] = s; };
    const cols = new Set();
    return {
      kind: ls ? 'local' : 'memory',
      list: async (c) => { cols.add(c); return Object.values(read(c)); },
      put: async (c, v) => { cols.add(c); const o = read(c); o[v.id] = v; write(c, o); },
      remove: async (c, id) => { const o = read(c); delete o[id]; write(c, o); },
      clear: async () => {
        if (ls) Object.keys(ls).filter((k) => k.startsWith(P)).forEach((k) => ls.removeItem(k));
        else Object.keys(mem).forEach((k) => delete mem[k]);
      },
    };
  }

  /* ---------- Artifact database backend (per-viewer, private) ---------- */
  async function cloudBackend() {
    if (!window.claude || typeof window.claude.use !== 'function') return null;
    const timeout = new Promise((r) => setTimeout(() => r(null), 8000));
    const got = await Promise.race([(async () => {
      const db = await window.claude.use('db');
      const user = await window.claude.use('user');
      const id = user && typeof user.id === 'function' ? await user.id() : null;
      return db && id ? { db, id } : null;
    })().catch(() => null), timeout]);
    if (!got) return null;
    const { db, id } = got;
    const base = 'data/users/' + id + '/lists/';
    const col = (c) => db.collection(base + c);
    // One write at a time per document: chain writes on the same key.
    const chains = {};
    const serial = (k, fn) => (chains[k] = (chains[k] || Promise.resolve()).catch(() => {}).then(fn));
    const retry = async (fn) => { try { return await fn(); } catch (e) {
      if (e && e.code === 'unavailable') { await new Promise((r) => setTimeout(r, 400 + Math.random() * 800)); return fn(); }
      throw e; } };
    const known = new Set(['babies', 'meta', 'growth', 'days', 'timers', 'milestones', 'health', 'journal', 'reminders']);
    const backend = {
      kind: 'cloud',
      list: async (c) => { known.add(c); const s = await retry(() => col(c).get()); return s.docs.map((d) => ({ ...d.data() })); },
      put: (c, v) => { known.add(c); return serial(c + '/' + v.id, () => retry(() => col(c).doc(v.id).set(JSON.parse(JSON.stringify(v))))); },
      remove: (c, i) => serial(c + '/' + i, () => retry(() => col(c).doc(i).delete())),
      clear: async () => {
        for (const c of known) {
          const s = await col(c).get();
          for (const d of s.docs) await backend.remove(c, d.id);
        }
      },
    };
    // Probe once so a refusal shows up now, not on the first save.
    await backend.list('meta');
    return backend;
  }

  /* ---------- Public API ---------- */
  let be = null;
  const listeners = [];
  const store = {
    get kind() { return be ? be.kind : 'memory'; },
    async init() {
      try { be = await cloudBackend(); } catch (e) { be = null; }
      if (!be) { try { be = await idbBackend(); } catch (e) { be = lsBackend(); } }
      return be.kind;
    },
    list: (c) => be.list(c),
    // Writes report failures to listeners (the UI shows a toast) and re-throw.
    put: (c, v) => be.put(c, v).catch((e) => { listeners.forEach((f) => f(e)); throw e; }),
    remove: (c, id) => be.remove(c, id).catch((e) => { listeners.forEach((f) => f(e)); throw e; }),
    clear: () => be.clear(),
    onError: (f) => listeners.push(f),
  };

  BT.store = store;
})(window.BT);
