/* Guerra HQ — synchronisation through the owner's Google Drive. Pull, then push, one round at a time, in one tab at a time.
 *
 * Rules that keep edits safe:
 *  - the outbox entry remembers the version the edit was made on; an edit made on an older one is not written over a newer one;
 *  - an operation is stored with its id before it is sent, and sent again unchanged until it is confirmed, so it applies once;
 *  - a pulled change never overwrites a record that is in the outbox or being typed in;
 *  - records are only removed here when Drive says "purged" for that record, never because something is missing;
 *  - a conflict keeps this device's edit in place and the other version beside it until the owner decides.
 */
(() => {
  const U = HQ.util, S = HQ.store, D = HQ.drive, NetError = HQ.NetError;
  const Y = (HQ.sync = { paired: null });

  /* ---------- conflict policy ---------- */
  /* Bookkeeping the app writes by itself is settled without asking. What the owner writes is never settled silently. */
  const AUTO = new Set(['settings', 'timer', 'xp', 'ach', 'session', 'preset', 'quest', 'activity', 'run']);
  /* Records that can be joined without choosing a side: habit ticks carry their own time. */
  const JOIN = {
    habitlog: (mine, theirs) => HQ.habits.merge(mine, theirs),
    /* Two devices may both have written the weekly report by themselves. When only that differs, the newer one stays. */
    week: (mine, theirs) => (Y.diff(mine, theirs).every((k) => k === 'report') ? { ...theirs, report: mine.report && (!theirs.report || mine.report.at > theirs.report.at) ? mine.report : theirs.report } : null),
  };
  const QUIET = new Set(['updatedAt', 'createdAt', 'order', 'history', 'auto', 'autoMade', 'moves']);
  Y.diff = (a, b) => { if (!a || !b) return ['*']; return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !QUIET.has(k) && JSON.stringify(a[k] ?? '') !== JSON.stringify(b[k] ?? '')); };

  /* ---------- one round ---------- */
  const { tx, wait, meta } = S.db;
  const seen = (s, id, v, own = []) => s.vers.put({ v, own }, id);
  Y.isHeld = () => false; // set by the app: is this record being typed in right now?

  async function pull() {
    let first = true, cursor = (await meta('cursor')) || 0, fresh = false; const held = new Set(); const known = await meta('epoch');
    for (;;) {
      const r = await D.changes(cursor, fresh || known, first); first = false;
      if (r.epoch !== (fresh || known)) {
        /* First contact, or an older copy was put back: forget versions, read everything, compare. */
        if (fresh) throw new NetError('Google Drive changed during the comparison.');
        fresh = r.epoch; cursor = 0; S.db.forgetVersions();
        await tx(['vers', 'outbox', 'meta'], 'readwrite', async (s) => { s.vers.clear(); s.meta.delete('epoch'); s.meta.put(0, 'cursor'); for (const e of await wait(s.outbox.getAll())) s.outbox.put({ ...e, base: 0, inflight: null, dirty: true, conflict: null }); });
        continue;
      }
      const done = [];
      await tx(['records', 'vers', 'outbox', 'meta'], 'readwrite', async (s) => {
        for (const c of r.changes) {
          const e = await wait(s.outbox.get(c.id));
          if (e || S.db.unsaved(c.id)) { if (e && e.conflict) s.outbox.put({ ...e, conflict: { theirs: c.record, version: c.version } }); continue; }
          if (Y.isHeld(c.id)) { held.add(c.id); continue; }
          if (fresh) {
            const mine = await wait(s.records.get(c.id));
            if (mine && (c.purged || (Y.diff(mine, c.record).length && mine.updatedAt > c.record.updatedAt))) { s.outbox.put({ id: c.id, action: 'put', base: c.purged ? 0 : c.version, dirty: true, inflight: null, conflict: null }); seen(s, c.id, c.version); done.push({ id: c.id, rec: mine, version: c.version }); continue; }
          }
          c.purged ? s.records.delete(c.id) : s.records.put(c.record);
          seen(s, c.id, c.version); done.push({ id: c.id, rec: c.record, version: c.version });
        }
        if (!held.size && !fresh) s.meta.put(r.cursor, 'cursor'); // changes held back are asked for again next time
      });
      S.db.applied(done);
      cursor = r.cursor;
      if (r.more) continue;
      if (fresh) await tx(['records', 'vers', 'outbox', 'meta'], 'readwrite', async (s) => {
        /* Anything Drive does not have is sent to it. Nothing is deleted here. */
        const has = new Set(await wait(s.vers.getAllKeys())), out = new Set(await wait(s.outbox.getAllKeys()));
        for (const id of await wait(s.records.getAllKeys())) if (!has.has(id) && !out.has(id) && !held.has(id)) s.outbox.put({ id, action: 'put', base: 0, dirty: true, inflight: null, conflict: null });
        s.meta.put(fresh, 'epoch'); s.meta.put(held.size ? 0 : cursor, 'cursor');
      });
      return fresh || known;
    }
  }

  async function push(epoch) {
    for (let guard = 0; guard < 500; guard++) {
      const ops = await tx(['records', 'outbox'], 'readwrite', async (s) => {
        const out = []; let size = 0;
        for (const e of await wait(s.outbox.getAll())) {
          if (e.conflict || (e.error && !e.dirty) || (!e.inflight && !e.dirty)) continue;
          if (!e.inflight) {
            const rec = e.action === 'put' ? await wait(s.records.get(e.id)) : null;
            e.inflight = { opId: crypto.randomUUID ? crypto.randomUUID() : U.uid() + U.uid(), id: e.id, action: rec ? 'put' : 'purge', baseVersion: e.base, record: rec }; e.dirty = false; e.error = null;
            s.outbox.put(e);
          }
          size += JSON.stringify(e.inflight).length * 1.5; if (out.length && size > 5e6) break;
          out.push(e.inflight); if (out.length >= 100) break;
        }
        return out;
      });
      if (!ops.length) return;
      const results = await D.operations(epoch, ops, Y.paired.name);
      const acked = [], applied = [];
      await tx(['records', 'vers', 'outbox'], 'readwrite', async (s) => {
        for (const r of results) {
          const e = await wait(s.outbox.get(r.id)); if (!e || !e.inflight || e.inflight.opId !== r.opId) continue;
          const drop = () => s.outbox.delete(r.id);
          const take = (rec) => { rec ? s.records.put(rec) : s.records.delete(r.id); seen(s, r.id, r.version); drop(); applied.push({ id: r.id, rec, version: r.version }); };
          if (r.status === 'ok') { const v = await wait(s.vers.get(r.id)); seen(s, r.id, r.version, v && v.v === e.inflight.baseVersion ? [...v.own, v.v].slice(-6) : [e.inflight.baseVersion]); acked.push([r.id, r.version]); if (e.dirty) s.outbox.put({ ...e, inflight: null, base: r.version }); else drop(); }
          else if (r.status === 'rejected') s.outbox.put({ ...e, inflight: null, error: r.reason || 'Refused' });
          else {
            const mine = await wait(s.records.get(r.id)); const type = (mine || r.record || {}).type;
            const again = (rec) => { if (rec) { s.records.put(rec); applied.push({ id: r.id, rec, version: r.version }); } else acked.push([r.id, r.version]); seen(s, r.id, r.version); s.outbox.put({ ...e, inflight: null, dirty: true, base: r.version }); };
            if (mine && r.record && !Y.diff(mine, r.record).length) take(r.record);
            else if (JOIN[type] && mine && r.record && JOIN[type](mine, r.record)) again(JOIN[type](mine, r.record));
            else if (AUTO.has(type) && mine && r.record) {
              if (type === 'xp' || type === 'ach') take(r.record);
              else if (e.base === 0) type === 'settings' ? again({ ...mine, ...r.record }) : take(r.record); // a new device learns, it does not teach
              else again(null); // same device kept working: its later state wins
            } else if (AUTO.has(type) && !r.record) take(null);
            else s.outbox.put({ ...e, inflight: null, dirty: true, conflict: { theirs: r.record, version: r.version } });
          }
        }
      });
      S.db.acked(acked); S.db.applied(applied);
      await S.refreshPending();
    }
  }

  async function uploads() {
    if (typeof caches === 'undefined') return;
    for (const f of await S.db.uploads()) {
      const hit = await (await caches.open('hq-files')).match('files/' + f.sha);
      if (hit) await D.putFile(f.sha, new Blob([await hit.arrayBuffer()], { type: f.mime }), f.mime);
      await tx(['uploads'], 'readwrite', (s) => { s.uploads.delete(f.sha); });
    }
  }

  /* ---------- state shown to the owner ---------- */
  const settle = (net) => {
    const n = S.pendingCount(), c = S.conflicts.length, bad = S.rejected.length;
    if (S.storageError) return S.setStatus('error', S.storageError);
    if (net && net.status >= 500) return S.setStatus('error', net.message);
    if (bad) return S.setStatus('error', `${U.plural(bad, 'item')} could not be saved to Google Drive: ${S.rejected[0].error}`);
    if (c) return S.setStatus('conflict', `${U.plural(c, 'item was', 'items were')} changed on two devices. Your version is kept here until you choose.`);
    if (!Y.paired) return S.setStatus('local', D.needsClick || (D.clientId() ? 'Saved on this device. Connect Google Drive to use it on your other devices.' : 'Saved on this device only.'));
    if (D.needsClick) return S.setStatus('error', `${D.needsClick} Everything is kept on this device meanwhile.`);
    if (net) return S.setStatus(n ? 'pending' : 'offline', n ? `${net.status === 401 ? 'Not connected to Google at the moment.' : net.message} Changes are saved here and will be sent later.` : `${net.message} Everything is saved on this device.`);
    return n ? S.setStatus('pending', 'Saved here, waiting to be sent.') : S.setStatus('synced', 'Your Google Drive has every change made here.');
  };
  Y.settle = settle;

  /* Google's permission lasts about an hour. It is renewed by a short trip to Google and back, only when that disturbs nobody:
     at the start, while the page is out of sight, or after a minute without touching it. */
  let touched = 0; for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(e, () => { touched = Date.now(); }, { capture: true, passive: true });
  const busy = () => { const a = document.activeElement; return !!(a && a.matches && (a.isContentEditable || (a.matches('input,textarea,select') && a.value))) || !!document.querySelector('.modal,dialog[open],[aria-modal=true]') || (HQ.views.matrix && HQ.views.matrix.dragging); };
  Y.renew = async () => {
    if (D.leaving || D.token() || D.needsClick || !Y.paired || !navigator.onLine || self !== top) return;
    const quiet = () => !busy() && (document.hidden || !touched || Date.now() - touched > 60000);
    if (!quiet() || !(await D.reachable()) || !quiet()) return;
    HQ.app.beforeLeave(); await S.settled(); if (!S.storageError) D.signIn({ silent: true, hint: Y.paired.email });
  };

  let timer = null, fails = 0, running = null, again = false;
  const next = (ms) => { clearTimeout(timer); timer = setTimeout(() => Y.now(), ms); };
  Y.now = () => {
    if (running) { again = true; return running; }
    clearTimeout(timer);
    let ran = false;
    running = (async () => {
      const round = async () => {
        ran = true; let err = null;
        try {
          Y.paired = await meta('device');
          if (!Y.paired) return;
          if (!D.token()) throw new NetError('Not connected to Google at the moment.', 401);
          await S.settled();
          if (S.pendingCount()) S.setStatus('syncing', 'Saving to your Google Drive…');
          const epoch = await pull();
          await uploads(); await push(epoch); await uploads(); // a file added while the round was under way
          await meta('lastSync', U.nowIso()); fails = 0;
        } catch (e) { if (!(e instanceof NetError)) { console.error(e); e = new NetError('Synchronising stopped because of a problem on this device. ' + (e.message || ''), 500); } err = e; fails++; if (e.status === 409) { fails = 1; again = true; } }
        finally { await S.refreshPending().catch(() => {}); settle(err); S.db.tell({ t: 'sync', status: S.status }); if (err && err.status === 401) Y.renew(); }
      };
      if (navigator.locks) await navigator.locks.request('guerra-hq-sync', { ifAvailable: true }, (l) => (l ? round() : null)); else await round();
    })().finally(() => {
      running = null; const quick = again; again = false;
      if (!ran) next(1500); else if (quick) next(fails ? 3000 : 50); else next(document.hidden ? 120000 : fails ? Math.min(60000, 4000 * 2 ** Math.min(fails, 5)) : 25000);
    });
    return running;
  };
  const soon = U.debounce(() => Y.now(), 2500); // edits made close together travel as one copy
  Y.start = () => {
    S.onCommit = () => { if (Y.paired && S.status.mode === 'synced') settle(null); soon(); };
    S.onTell = (m) => { if (m.status) S.setStatus(m.status.mode, m.status.detail); };
    window.addEventListener('online', () => { fails = 0; Y.now(); });
    window.addEventListener('focus', () => soon());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (S.pendingCount()) Y.now(); } else { fails = 0; Y.now(); } });
    if (D.returned && D.returned.ok && !D.returned.silent) return Y.connected();
    return Y.now();
  };

  /* ---------- connecting ---------- */
  Y.connect = async () => { HQ.app.beforeLeave(); await S.settled(); const d = await meta('device'); D.signIn({ hint: (d && d.email) || '' }); };
  Y.connected = async () => {
    const d = await meta('device');
    try {
      const email = await D.email();
      if (d && d.email && email && d.email !== email) { D.forget(); D.needsClick = `That was a different Google account. This device uses ${d.email}.`; }
      else if (!d) { const a = navigator.userAgent; await meta('device', { name: /iPad/.test(a) ? 'iPad' : /iPhone/.test(a) ? 'iPhone' : /Android/.test(a) ? 'Android' : 'Computer', email, at: U.nowIso() }); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); }
    } catch (e) { D.needsClick = e.message; }
    if (running) await running; await Y.now(); S.notify('sync');
  };
  Y.disconnect = async () => { if (running) await running; await meta('device', null); D.forget(); D.reset(); D.needsClick = ''; await Y.now(); };

  /* Attachments not yet on this device: the offline shell asks this page to fetch them. */
  Y.fetchFile = async (sha) => { if (!Y.paired) return false; const b = await D.getFile(sha); if (!b) return false; await S.cacheFile(sha, await b.arrayBuffer(), b.type); return true; };
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.t === 'file' && e.ports[0]) Y.fetchFile(e.data.sha).catch(() => false).then((ok) => e.ports[0].postMessage(!!ok)); });

  /* ---------- the owner settles a conflict ---------- */
  Y.resolve = async (id, choice) => {
    await S.settled(); const items = []; let copy = null;
    await tx(['records', 'vers', 'outbox'], 'readwrite', async (s) => {
      const e = await wait(s.outbox.get(id)); if (!e || !e.conflict) return; const { theirs, version } = e.conflict;
      if (choice === 'mine') { seen(s, id, version); s.outbox.put({ ...e, base: version, dirty: true, conflict: null }); items.push({ id, rec: await wait(s.records.get(id)), version }); return; }
      if (choice === 'both') copy = await wait(s.records.get(id));
      theirs ? s.records.put(theirs) : s.records.delete(id); seen(s, id, version); s.outbox.delete(id); items.push({ id, rec: theirs, version });
    });
    S.db.applied(items);
    if (copy) S.put({ ...copy, id: U.uid(), title: `${HQ.model.displayTitle(copy)} (my copy)`, createdAt: U.nowIso() });
    await S.settled(); await S.refreshPending(); settle(null); Y.now();
  };
})();
