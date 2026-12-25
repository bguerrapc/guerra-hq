/* Guerra HQ — data access & persistence.
 * Local-first: every record lives in memory and in IndexedDB on this device. A change and its place in the outbox are
 * written in one IndexedDB transaction, so an edit can never be saved without also being queued for Google Drive.
 * The network side is in sync.js; this file never talks to a server.
 */
(() => {
  const U = HQ.util;
  const S = (HQ.store = {});
  let ver = 0; // bumps on every change to the record set, so derived views can be cached safely
  class VMap extends Map { set(k, v) { ver++; return super.set(k, v); } delete(k) { ver++; return super.delete(k); } clear() { ver++; return super.clear(); } }
  const recs = new VMap();
  const vers = new Map(); // record id -> the version in Drive this tab's copy is based on
  const subs = new Set();
  let pending = new Set(); // ids in the outbox
  S.status = { mode: 'starting', detail: '' }; // starting | local | pending | syncing | synced | offline | conflict | error

  /* ---------- IndexedDB ---------- */
  const DBNAME = 'guerra-hq', LSKEY = 'guerra-hq.records';
  let idb = null, lsOnly = false;
  const openIdb = () => new Promise((res) => {
    try {
      const r = indexedDB.open(DBNAME, 2);
      r.onupgradeneeded = () => {
        const d = r.result, has = (n) => d.objectStoreNames.contains(n);
        if (!has('records')) d.createObjectStore('records', { keyPath: 'id' });
        if (!has('meta')) d.createObjectStore('meta');
        if (!has('outbox')) d.createObjectStore('outbox', { keyPath: 'id' }); // {id, action, base, dirty, inflight, conflict, error}
        if (!has('vers')) d.createObjectStore('vers'); // id -> {v: version in Drive, own: earlier versions this device itself moved on from}
        if (!has('uploads')) d.createObjectStore('uploads', { keyPath: 'sha' });
      };
      r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); };
      r.onerror = () => res(null);
      setTimeout(() => res(null), 8000);
    } catch { res(null); }
  });
  const wait = (q) => new Promise((res, rej) => { q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  /* Runs fn inside one transaction and resolves only when it is on disk. fn may await requests of this transaction only. */
  const tx = (stores, mode, fn) => new Promise((res, rej) => {
    const t = idb.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : undefined); let out;
    t.oncomplete = () => res(out); t.onabort = t.onerror = () => rej(t.error || new Error('Storage error'));
    const st = Object.fromEntries(stores.map((n) => [n, t.objectStore(n)]));
    Promise.resolve(fn(st)).then((v) => { out = v; }, (e) => { try { t.abort(); } catch {} rej(e); });
  });
  const meta = async (k, v) => (!idb ? null : v === undefined ? tx(['meta'], 'readonly', (s) => wait(s.meta.get(k))) : tx(['meta'], 'readwrite', (s) => wait(s.meta.put(v, k))));

  let queue = new Map(), committing = null; // id -> { rec, base } changed in this tab and not yet on disk
  const commit = () => {
    if (committing) return committing;
    committing = (async () => {
      await null; // group everything changed in this turn
      while (queue.size) {
        const batch = queue; queue = new Map(); busy = batch;
        try {
          if (idb) {
            await tx(['records', 'outbox', 'vers'], 'readwrite', async (s) => {
              for (const [id, { rec, base: b0 }] of batch) {
                rec ? s.records.put(rec) : s.records.delete(id);
                const [had, v] = await Promise.all([wait(s.outbox.get(id)), wait(s.vers.get(id))]);
                /* Drive may have taken this device's previous edit a moment ago: then this one builds on that. */
                const base = v && v.own.includes(b0) ? v.v : b0;
                s.outbox.put({ id, action: rec ? 'put' : 'purge', base: had ? had.base : base, dirty: true, inflight: had ? had.inflight : null, conflict: had ? had.conflict : null });
              }
            });
            tell({ t: 'changes', items: [...batch].map(([id, { rec }]) => ({ id, rec })) });
          } else localStorage.setItem(LSKEY, JSON.stringify([...recs.values()]));
          if (S.storageError) { S.storageError = ''; notify('status'); }
          S.onCommit && S.onCommit();
        } catch (e) {
          for (const [id, v] of batch) if (!queue.has(id)) queue.set(id, v);
          if (!S.storageError) { S.storageError = 'This device could not save the last change (its storage may be full). Keep this page open, free some space, and export a backup.'; HQ.ui && HQ.ui.toast(S.storageError, { kind: 'warn' }); }
          notify('status'); console.error(e);
          await new Promise((r) => setTimeout(r, 3000));
        } finally { busy = new Map(); }
      }
    })().finally(() => { committing = null; if (queue.size) commit(); });
    return committing;
  };
  let busy = new Map();
  S.settled = async () => { while (queue.size || committing) await commit(); };
  window.addEventListener('beforeunload', (e) => { if (S.storageError && queue.size) e.preventDefault(); });

  /* ---------- other tabs on this device ---------- */
  const chan = typeof BroadcastChannel === 'function' ? new BroadcastChannel('guerra-hq') : null;
  const tell = (m) => { try { chan && chan.postMessage(m); } catch {} };
  if (chan) chan.onmessage = ({ data: m }) => {
    if (m.t === 'changes') {
      for (const { id, rec, version } of m.items) { if (queue.has(id) || busy.has(id)) continue; rec ? recs.set(id, rec) : recs.delete(id); if (version !== undefined) vers.set(id, version); else pending.add(id); }
      notify('remote');
    } else if (m.t === 'vers') { for (const [id, v] of m.items) vers.set(id, v); }
    else if (m.t === 'forget') vers.clear();
    else if (m.t === 'sync') { S.refreshPending(); S.onTell && S.onTell(m); }
  };

  /* ---------- subscriptions ---------- */
  S.on = (fn) => { subs.add(fn); return () => subs.delete(fn); };
  let notifyT = null, reasons = new Set();
  /* One notification per frame. A hidden page gets no frames, so a timer backs it up. */
  const notify = (why) => {
    reasons.add(why); if (notifyT) return;
    const go = () => { if (!notifyT) return; cancelAnimationFrame(notifyT.f); clearTimeout(notifyT.t); notifyT = null; const w = [...reasons]; reasons = new Set(); const r = w.find((x) => x !== 'status' && x !== 'caps') || w[0]; subs.forEach((f) => { try { f(r); } catch (e) { console.error(e); } }); };
    notifyT = { f: requestAnimationFrame(go), t: setTimeout(go, 250) };
  };
  S.notify = notify;

  /* ---------- reads ---------- */
  S.get = (id) => recs.get(id) || null;
  S.all = (type) => { const out = []; for (const r of recs.values()) if (!type || r.type === type) out.push(r); return out; };
  /* live = not in Trash. Archived records remain live but are filtered by views. */
  S.live = (type) => S.all(type).filter((r) => !r.deleted);
  S.count = () => recs.size;
  S.version = () => ver;

  /* ---------- writes ---------- */
  const enqueue = (id, rec) => { queue.set(id, { rec: rec ? structuredClone(rec) : null, base: vers.get(id) || 0 }); pending.add(id); commit(); };
  S.put = (rec, { silent = false } = {}) => {
    if (!rec || !rec.id || !rec.type) throw new Error('Record needs an id and a type');
    const err = HQ.model && HQ.model.validate(rec);
    if (err) throw new HQ.ValidationError(err);
    rec.updatedAt = U.nowIso();
    if (!rec.createdAt) rec.createdAt = rec.updatedAt;
    recs.set(rec.id, rec);
    enqueue(rec.id, rec);
    if (!silent) notify(rec.type);
    return rec;
  };
  /* Several puts that belong together: validated first, then applied together, one notification. */
  S.tx = (records) => {
    for (const r of records) { const e = HQ.model.validate(r); if (e) throw new HQ.ValidationError(e); }
    records.forEach((r) => S.put(r, { silent: true }));
    notify('tx');
  };
  S.update = (id, patch) => { const r = S.get(id); if (!r) throw new HQ.ValidationError('That item no longer exists.'); return S.put({ ...structuredClone(r), ...patch }); };
  /* Permanent removal: only from Trash, on explicit user action. */
  S.purge = (id) => { const r = recs.get(id); if (!r) return; recs.delete(id); enqueue(id, null); notify(r.type); };

  let files = 0; // attachments not yet in Drive
  S.pendingCount = () => pending.size + files;
  S.refreshPending = async () => { if (!idb) return; const list = await S.db.outbox(); files = (await S.db.uploads()).length; pending = new Set([...list.map((e) => e.id), ...queue.keys(), ...busy.keys()]); S.conflicts = list.filter((e) => e.conflict); S.rejected = list.filter((e) => e.error); notify('status'); };
  S.conflicts = []; S.rejected = [];
  S.setStatus = (mode, detail = '') => { if (S.status.mode === mode && S.status.detail === detail) return; S.status = { mode, detail }; notify('status'); };

  /* ---------- used by sync.js only ---------- */
  S.db = {
    ready: () => !!idb, tx: (...a) => tx(...a), wait, meta,
    outbox: () => tx(['outbox'], 'readonly', (s) => wait(s.outbox.getAll())),
    uploads: () => tx(['uploads'], 'readonly', (s) => wait(s.uploads.getAll())),
    unsaved: (id) => queue.has(id) || busy.has(id),
    /* Mirror in memory (and in other tabs) what a sync transaction has already put on disk. */
    applied: (items) => { if (!items.length) return; for (const { id, rec, version } of items) { if (queue.has(id) || busy.has(id)) continue; vers.set(id, version); rec ? recs.set(id, structuredClone(rec)) : recs.delete(id); } tell({ t: 'changes', items }); notify('remote'); },
    acked: (items) => { if (!items.length) return; for (const [id, v] of items) { vers.set(id, v); const q = queue.get(id); if (q) q.base = v; } tell({ t: 'vers', items }); },
    forgetVersions: () => { vers.clear(); tell({ t: 'forget' }); },
    tell,
  };

  /* ---------- startup ---------- */
  S.init = async () => {
    idb = await openIdb();
    if (idb) {
      const [all, vk, vv] = await tx(['records', 'vers'], 'readonly', (s) => Promise.all([wait(s.records.getAll()), wait(s.vers.getAllKeys()), wait(s.vers.getAll())]));
      all.forEach((r) => recs.set(r.id, r)); vk.forEach((k, i) => vers.set(k, vv[i].v));
      await S.refreshPending();
    } else {
      lsOnly = true;
      try { JSON.parse(localStorage.getItem(LSKEY) || '[]').forEach((r) => recs.set(r.id, r)); } catch {}
    }
    S.setStatus('local', lsOnly ? 'This browser blocks its database (a private window, perhaps). Data is kept in a small fallback store and cannot sync.' : 'Saved on this device.');
    if (HQ.sync && idb) HQ.sync.start();
  };

  /* ---------- attachments: the bytes live in Cache Storage under their own hash; the record keeps only the description ---------- */
  const FILES = 'hq-files';
  S.canUpload = () => true;
  S.filesOn = () => typeof caches !== 'undefined' && !!(navigator.serviceWorker && navigator.serviceWorker.controller) && !!idb;
  /* Kept under its own fingerprint and checked against it. Nothing but pictures and PDF is ever shown as a page, and none can run scripts. */
  const hash = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((x) => x.toString(16).padStart(2, '0')).join('');
  S.cacheFile = async (sha, buf, mime) => {
    if ((await hash(buf)) !== sha) throw new HQ.ValidationError('An attachment arrived damaged and was not kept.');
    const shown = /^(image\/(png|jpeg|gif|webp)|application\/pdf|text\/plain)$/.test(mime);
    await (await caches.open(FILES)).put('files/' + sha, new Response(buf, { headers: { 'Content-Type': shown ? mime : 'application/octet-stream', 'X-Mime': mime, 'Content-Length': String(buf.byteLength), 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': shown ? 'inline' : 'attachment', ...(mime === 'application/pdf' ? {} : { 'Content-Security-Policy': "sandbox; default-src 'none'" }) } }));
  };
  S.keepFile = async (blob, mime) => {
    const buf = await blob.arrayBuffer();
    const sha = await hash(buf);
    await S.cacheFile(sha, buf, mime);
    await tx(['uploads'], 'readwrite', (s) => { s.uploads.put({ sha, mime }); }); await S.refreshPending();
    S.onCommit && S.onCommit();
    return sha;
  };
  S.uploadFile = async (file) => {
    if (!file) throw new HQ.ValidationError('No file selected.');
    if (file.size > 20 * 1024 * 1024) throw new HQ.ValidationError('That file is larger than 20 MB.');
    const base = { id: U.uid(), name: file.name, size: file.size, mime: file.type || 'application/octet-stream', addedAt: U.nowIso() };
    if (S.filesOn()) return { ...base, file: await S.keepFile(file, base.mime) };
    if (file.size > 400 * 1024) throw new HQ.ValidationError('Files over 400 KB need the installed app (open Headquarters over HTTPS and reload once). This one is larger.');
    const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new HQ.ValidationError('Could not read that file.')); fr.readAsDataURL(file); });
    return { ...base, data };
  };
  S.fileUrl = (a) => (a.file ? 'files/' + a.file : /^data:/.test(a.data || '') ? a.data : '');
  /* Image for the note editor: always returns a src usable in an <img>. */
  S.uploadImage = async (file) => {
    if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new HQ.ValidationError('Choose a PNG, JPEG, GIF or WebP image.');
    let blob = file;
    if (!S.filesOn() && file.size > 180 * 1024) blob = await shrink(file);
    return S.fileUrl(await S.uploadFile(blob instanceof File ? blob : new File([blob], file.name, { type: blob.type })));
  };
  async function shrink(file) {
    const img = await createImageBitmap(file); const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8));
  }

  /* Hashes of every stored file a record points to, in attachments or inside its text. */
  const fileRefs = (r) => [...(r.attachments || []).map((a) => a.file).filter(Boolean), ...[...String(r.html || '').matchAll(/\bfiles\/([0-9a-f]{64})/g)].map((m) => m[1])];

  /* ---------- backup, export, import ---------- */
  S.exportData = () => ({ app: 'guerra-hq', format: 2, exportedAt: U.nowIso(), records: [...recs.values()] });
  /* The complete, portable export: records plus every attachment this device can reach. */
  S.exportFull = async () => {
    const out = S.exportData(), files = [], missing = [];
    for (const sha of new Set(out.records.flatMap(fileRefs))) {
      try {
        const r = (typeof caches !== 'undefined' && (await caches.match('files/' + sha))) || (await fetch('files/' + sha)); if (!r.ok) throw 0;
        const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
        files.push({ sha, mime: r.headers.get('X-Mime') || r.headers.get('Content-Type') || 'application/octet-stream', data: btoa(s) });
      } catch { missing.push(sha); }
    }
    return { ...out, files, missingFiles: missing };
  };
  S.save = async (filename, data, mime = 'application/json') => {
    const url = URL.createObjectURL(new Blob([data], { type: mime })); const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'saved';
  };
  /* What an import would bring, before anything changes. Files from the first version of Headquarters (format 1) are accepted too. */
  S.inspectImport = (obj) => {
    if (!obj || obj.app !== 'guerra-hq' || !Array.isArray(obj.records)) throw new HQ.ValidationError('This file is not a Guerra HQ backup.');
    if ((obj.format || 1) > 2) throw new HQ.ValidationError('This backup was made by a newer version of Headquarters.');
    const seen = new Set();
    obj.records.forEach((r, i) => {
      const why = !r || typeof r !== 'object' || !r.id || !r.type ? 'It has no id or type.' : HQ.model.validate(r) || (seen.has(r.id) ? 'Its id appears twice.' : '');
      if (why) throw new HQ.ValidationError(`Record ${i + 1} in the backup is invalid, so nothing was imported. ${why}`);
      seen.add(r.id);
    });
    const counts = {}, broken = [], inClaude = [];
    for (const r of obj.records) {
      counts[r.type] = (counts[r.type] || 0) + 1;
      for (const k of ['projectId', 'parentId', 'objectiveId', 'folderId']) if (r[k] && !seen.has(r[k]) && !recs.has(r[k])) broken.push({ id: r.id, title: HQ.model.displayTitle(r), field: k });
      const n = (r.attachments || []).filter((a) => a.asset && !a.data && !a.file).map((a) => a.name);
      const pics = (String(r.html || '').match(/\/_blob\/[a-z0-9]+/gi) || []).length;
      if (n.length || pics) inClaude.push({ id: r.id, type: r.type, title: r.type === 'journal' ? 'Journal entry' : HQ.model.displayTitle(r), names: n, pics });
    }
    return { total: obj.records.length, counts, broken, inClaude, format: obj.format || 1 };
  };
  /* Bring a format 1 record up to the current schema without inventing anything: a task gets no place on the board until its owner gives it one. */
  S.upgradeRecord = (r) => {
    const c = structuredClone(r);
    if (!c.createdAt) c.createdAt = c.updatedAt || U.nowIso();
    if (!c.updatedAt) c.updatedAt = c.createdAt;
    if (c.type === 'task') { if (c.urgency === undefined || c.importance === undefined) { c.urgency = null; c.importance = null; } if (c.objectiveId === undefined) c.objectiveId = ''; }
    if (c.type === 'project' && c.objectiveId === undefined) c.objectiveId = '';
    return c;
  };
  /* Import: validates every record before touching anything. mode 'merge' keeps the newer copy of each record; 'replace' moves everything else to Trash first. */
  S.importData = (obj, mode = 'merge') => {
    S.inspectImport(obj);
    let added = 0, updated = 0, kept = 0;
    const incoming = new Set();
    for (const r0 of obj.records) {
      const r = S.upgradeRecord(r0); incoming.add(r.id);
      const cur = recs.get(r.id);
      if (!cur) { put0(r); added++; }
      else if (mode === 'replace') { if (JSON.stringify({ ...r, updatedAt: 0 }) !== JSON.stringify({ ...cur, updatedAt: 0 })) { put0({ ...r, updatedAt: U.nowIso() }); updated++; } else kept++; } // going back is a decision made now, so it is the newest
      else if ((r.updatedAt || '') > (cur.updatedAt || '')) { put0(r); updated++; }
      else kept++;
    }
    let trashed = 0;
    if (mode === 'replace') for (const r of [...recs.values()]) if (!incoming.has(r.id) && !r.deleted && r.type !== 'settings') { put0({ ...r, deleted: true, deletedAt: U.nowIso(), updatedAt: U.nowIso() }); trashed++; }
    notify('import');
    return { added, updated, kept, trashed };
    function put0(r) { recs.set(r.id, r); enqueue(r.id, r); }
  };
  S.importFiles = async (obj) => {
    let n = 0;
    for (const f of obj.files || []) {
      if (!S.filesOn()) throw new HQ.ValidationError('Records were imported. Its attachments need the installed app: open Headquarters over HTTPS, reload once, and import the same file again.');
      const b = Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0));
      if ((await S.keepFile(new Blob([b]), f.mime)) !== f.sha) throw new HQ.ValidationError('An attachment in the backup is damaged and was skipped.');
      n++;
    }
    return n;
  };
  /* Automatic daily snapshot kept on this device (last 7). */
  S.snapshot = async () => {
    if (!idb) return;
    const list = (await meta('snapshots')) || [];
    const day = U.today();
    if (list.some((s) => s.day === day)) return;
    list.push({ day, at: U.nowIso(), data: JSON.stringify(S.exportData()) });
    while (list.length > 7) list.shift();
    await meta('snapshots', list);
  };
  S.snapshots = async () => ((await meta('snapshots')) || []).map((s) => ({ day: s.day, at: s.at, size: s.data.length }));
  S.snapshotData = async (day) => { const s = ((await meta('snapshots')) || []).find((x) => x.day === day); return s ? JSON.parse(s.data) : null; };
})();
