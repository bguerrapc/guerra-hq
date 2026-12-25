/* Guerra HQ — the owner's Google Drive as the meeting point of their devices. No server of ours is involved.
 *
 * Every save is a new, complete copy of the data in the folder "GUERRA HQ". Each copy names the id its successor must have, and
 * Drive refuses to create two files with one id. So of two devices saving at the same moment exactly one succeeds; the other is
 * told, reads the new copy, and applies its edits to that. Older copies stay for a while and serve as backups.
 *
 * Permission: drive.file, which only reaches files this app itself created.
 */
(() => {
  const U = HQ.util, S = HQ.store;
  const D = (HQ.drive = { needsClick: '' });
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3/files', SCOPE = 'https://www.googleapis.com/auth/drive.file';
  class NetError extends Error { constructor(m, status = 0) { super(m); this.status = status; } }
  HQ.NetError = NetError;
  const LS = { get: (k) => { try { return JSON.parse(localStorage.getItem('hq.' + k)); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem('hq.' + k) : localStorage.setItem('hq.' + k, JSON.stringify(v)); } catch {} } };
  const rand = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join('');

  /* ---------- sign-in: one redirect to Google and back; the answer comes in the address after #, which never reaches a server ---------- */
  D.clientId = () => (window.HQ_CONFIG && window.HQ_CONFIG.googleClientId) || LS.get('clientId') || '';
  D.setClientId = (v) => { v = String(v || '').trim(); if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) throw new HQ.ValidationError('A Client ID ends in .apps.googleusercontent.com'); LS.set('clientId', v); };
  D.address = () => location.origin + location.pathname.replace(/index\.html$/, '');
  D.token = () => { const t = LS.get('token'); return t && t.until > Date.now() + 60000 ? t.value : null; };
  D.leaving = false;
  D.signIn = ({ silent = false, hint = '' } = {}) => {
    const nonce = rand(); sessionStorage.setItem('hq.signin', JSON.stringify({ nonce, silent, hash: location.hash, at: Date.now() }));
    const q = new URLSearchParams({ client_id: D.clientId(), redirect_uri: D.address(), response_type: 'token', scope: SCOPE, state: nonce, include_granted_scopes: 'false' });
    if (hint) q.set('login_hint', hint); if (silent) q.set('prompt', 'none'); else if (!hint) q.set('prompt', 'select_account');
    D.leaving = true; location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q);
  };
  /* Runs at load, before the app reads the address. */
  const back = () => {
    const h = new URLSearchParams(location.hash.slice(1)); if (!h.has('state') || !(h.has('access_token') || h.has('error'))) return null;
    let ask = null; try { ask = JSON.parse(sessionStorage.getItem('hq.signin')); sessionStorage.removeItem('hq.signin'); } catch {}
    history.replaceState(null, '', D.address() + ((ask && ask.hash) || ''));
    if (!ask || ask.nonce !== h.get('state')) return { error: 'The answer from Google did not belong to this sign-in, so it was ignored. Try again.' };
    if (h.has('error')) return { silent: ask.silent, error: ask.silent ? 'Google wants you to sign in again.' : h.get('error') === 'access_denied' ? 'Google was not allowed to connect. Nothing changed here.' : `Google refused the sign-in (${h.get('error').replace(/[^\w ]/g, '')}).` };
    if (!(h.get('scope') || '').split(' ').includes(SCOPE)) return { error: 'Google did not give access to Drive. Connect again and leave the Drive box ticked.' };
    LS.set('token', { value: h.get('access_token'), until: Date.now() + (Number(h.get('expires_in')) || 3000) * 1000 });
    return { ok: true, silent: ask.silent };
  };
  D.returned = back(); if (D.returned && D.returned.error) D.needsClick = D.returned.error;
  D.reachable = async () => { try { await fetch(API + '/about?fields=kind', { cache: 'no-store', signal: AbortSignal.timeout(5000) }); return true; } catch { return false; } };
  D.forget = () => LS.set('token', null); // taking the permission back would also disconnect the other devices; that is done in the Google account

  /* ---------- requests ---------- */
  const call = async (url, { method = 'GET', body, type, timeout = 30000, quiet = [] } = {}) => {
    const token = D.token(); if (!token) throw new NetError('Google wants you to sign in again.', 401);
    let r; try { r = await fetch(url, { method, body, cache: 'no-store', signal: AbortSignal.timeout(timeout), headers: { Authorization: 'Bearer ' + token, ...(type ? { 'Content-Type': type } : {}) } }); } catch { throw new NetError('Google Drive is not reachable right now.'); }
    if (r.ok || quiet.includes(r.status)) return r;
    let why = '', msg = ''; try { const e = (await r.json()).error; msg = e.message || ''; why = (e.errors && e.errors[0] && e.errors[0].reason) || e.status || ''; } catch {}
    if (r.status === 401) { LS.set('token', null); throw new NetError('Google wants you to sign in again.', 401); }
    if (/storageQuota/i.test(why)) throw new NetError('Your Google Drive is full. Everything is kept on this device; free some space there.', 507);
    if (/accessNotConfigured|SERVICE_DISABLED/i.test(why) || /has not been used|is disabled/i.test(msg)) throw new NetError('The Google Drive API is not switched on for your project yet. Switch it on in Google Cloud and wait a few minutes.', 502);
    if (r.status === 429 || r.status >= 500 || /rateLimit|dailyLimit/i.test(why)) throw new NetError('Google Drive asks to wait a little. Changes stay here meanwhile.');
    if (r.status === 404) throw new NetError('Not found in Google Drive.', 404);
    throw new NetError('Google Drive refused the request' + (msg ? ': ' + msg.slice(0, 160) : '.'), 502);
  };
  const json = async (...a) => (await call(...a)).json();
  const F = 'id,name,mimeType,size,createdTime,trashed,appProperties';
  const get = async (id) => { const r = await call(`${API}/files/${id}?fields=${F}`, { quiet: [404] }); return r.status === 404 ? null : r.json(); };
  const list = async (q) => (await json(`${API}/files?${new URLSearchParams({ q, fields: `files(${F})`, orderBy: 'createdTime desc', pageSize: '200', spaces: 'drive' })}`)).files || [];
  const newId = async () => (await json(`${API}/files/generateIds?count=1&space=drive&type=files`)).ids[0];
  D.email = async () => ((await json(`${API}/about?fields=user(emailAddress)`)).user || {}).emailAddress || '';
  /* false when a file with this id is already there. Up to 5 MB in one request, larger ones in Drive's resumable way. */
  const create = async (metadata, blob) => {
    let r; const L = JSON.stringify(metadata);
    if (!blob) r = await call(`${API}/files?fields=id`, { method: 'POST', body: L, type: 'application/json', quiet: [409] });
    else if (blob.size < 4.9e6) {
      const b = 'hq' + rand(); r = await call(`${UP}?uploadType=multipart&fields=id`, { method: 'POST', timeout: 120000, quiet: [409], type: `multipart/related; boundary=${b}`, body: new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${L}\r\n--${b}\r\nContent-Type: ${metadata.mimeType}\r\n\r\n`, blob, `\r\n--${b}--`]) });
    } else {
      r = await call(`${UP}?uploadType=resumable&fields=id`, { method: 'POST', body: L, type: 'application/json; charset=UTF-8', quiet: [409] });
      if (r.status !== 409) { const to = r.headers.get('Location'); if (!to || !to.startsWith('https://www.googleapis.com/')) throw new NetError('Google Drive did not accept a large file.', 502); r = await call(to, { method: 'PUT', body: blob, type: metadata.mimeType, timeout: 600000, quiet: [409] }); }
    }
    return r.status === 409 ? false : (await r.json()).id;
  };

  /* ---------- the newest copy ---------- */
  let cur = null; // { id, epoch, seq, next, doc }
  const info = (f) => { const p = (f && f.appProperties) || {}; return p.kind === 'data' && !f.trashed ? { id: f.id, mime: f.mimeType, at: f.createdTime, size: +f.size || 0, epoch: p.epoch, seq: +p.seq || 0, next: p.next, commit: p.commit } : null; };
  const better = (a, b) => !b || a.seq > b.seq || (a.seq === b.seq && (a.at < b.at || (a.at === b.at && a.id < b.id)));
  let copies = [], folder = null;
  const head = async () => {
    const files = await list("trashed=false and appProperties has { key='hq' and value='1' }");
    folder = files.filter((f) => (f.appProperties || {}).kind === 'folder').map((f) => f.id).sort()[0] || null;
    copies = files.map(info).filter(Boolean); let h = null; for (const c of copies) if (better(c, h)) h = c;
    /* The list can lag behind; a copy this device already knows, and the promised successors, cannot. */
    if (cur && !copies.some((c) => c.id === cur.id)) { const k = info(await get(cur.id)); if (k && better(k, h)) h = k; }
    for (let i = 0; h && i < 300; i++) { const f = await get(h.next); if (!f) break; const n = info(f); if (!n) { h = { ...h, broken: true }; break; } h = n; }
    return h;
  };
  const read = async (h) => {
    const r = await call(`${API}/files/${h.id}?alt=media`, { timeout: 120000 }); let doc;
    try { doc = /gzip/.test(h.mime) ? await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json() : await r.json(); } catch { doc = null; }
    if (!doc || doc.app !== 'guerra-hq' || !Array.isArray(doc.records) || !doc.sync) throw new NetError('The newest copy in Google Drive cannot be read, so nothing was overwritten. Move that file to Drive’s trash to go back to the copy before it.', 502);
    if (doc.sync.format > 1) throw new NetError('Your data was saved by a newer version of Headquarters. Reload this page to get it.', 502);
    doc.map = new Map(doc.records.map((x) => [x.id, x])); return doc;
  };
  const load = async (h) => { if (!(cur && cur.id === h.id && cur.doc)) cur = { ...h, doc: await read(h) }; return cur.doc; };
  const blank = () => ({ records: [], map: new Map(), sync: { format: 1, epoch: rand(), seq: 0, meta: {}, ops: [] } });
  const gz = async (b) => new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).blob();

  /* Write the successor of copy h. Returns false when another device was faster. */
  const save = async (h, doc) => {
    const next = await newId(), commit = rand(); const { map, ...rest } = doc; const now = new Date(), two = (n) => String(n).padStart(2, '0');
    let blob = new Blob([JSON.stringify({ app: 'guerra-hq', format: 2, exportedAt: now.toISOString(), ...rest, records: [...map.values()] })], { type: 'application/json' });
    let mimeType = 'application/json', ext = 'json'; if (blob.size > 4.5e6) { blob = await gz(blob); mimeType = 'application/gzip'; ext = 'json.gz'; }
    if (!folder) folder = await create({ name: 'GUERRA HQ', mimeType: 'application/vnd.google-apps.folder', appProperties: { hq: '1', kind: 'folder' } });
    const id = h && !h.broken ? h.next : await newId();
    const made = await create({ id, name: `GUERRA HQ ${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())} ${two(now.getHours())}.${two(now.getMinutes())}.${two(now.getSeconds())}.${ext}`, mimeType, parents: [folder], appProperties: { hq: '1', kind: 'data', epoch: doc.sync.epoch, seq: String(doc.sync.seq), next, commit } }, blob);
    if (!made) return false;
    const mine = info(await get(id)); if (!mine || mine.commit !== commit) return false;
    doc.records = [...map.values()]; cur = { ...mine, doc }; tidy(); return true;
  };
  /* Keep the newest few, and the last copy of each of the latest 14 days. */
  const tidy = () => {
    const xs = copies.slice().sort((a, b) => b.seq - a.seq || (a.at < b.at ? 1 : -1)), days = new Set(), old = Date.now() - 600000;
    const drop = xs.filter((c, i) => { const d = c.at.slice(0, 10), first = !days.has(d); days.add(d); return i > 5 && !(first && days.size <= 14) && new Date(c.at) < old; }).slice(-12);
    (async () => { for (const c of drop) await call(`${API}/files/${c.id}`, { method: 'DELETE', quiet: [404] }); })().catch(() => {});
  };
  const copyDoc = (d) => ({ ...d, map: new Map(d.map), sync: { ...d.sync, meta: { ...d.sync.meta }, ops: d.sync.ops.slice() } });

  /* change(doc) edits a copy of the newest document and returns { result, wrote }. Repeats on the newer copy until it is saved. */
  const commit = async (change) => {
    let stuck = 0;
    for (let i = 0; i < 8; i++) {
      let h = await head(); if (h && stuck > 1) h = { ...h, broken: true };
      const doc = h ? copyDoc(await load(h)) : blank(); if (h && h.broken) doc.sync.epoch = rand();
      const { result, wrote } = change(doc); if (!wrote && h && !h.broken) return result;
      doc.sync.seq++; if (await save(h, doc)) return result;
      stuck = h && !(await get(h.next)) ? stuck + 1 : 0; await new Promise((r) => setTimeout(r, 150 + Math.random() * 500 * (i + 1)));
    }
    throw new NetError('Another device is saving a lot right now. Trying again soon.');
  };

  /* Equal apart from the save time, so the same import on two devices is not a conflict. */
  const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
  const same = (a, b) => JSON.stringify(sorted({ ...a, updatedAt: 0 })) === JSON.stringify(sorted({ ...b, updatedAt: 0 }));

  /* ---------- the two questions sync.js asks ---------- */
  D.changes = async (cursor, epoch, start) => {
    let h = start ? await head() : cur;
    if (!h || h.broken) { await commit(() => ({ wrote: true })); h = cur; }
    /* The owner put an older copy back (by removing newer ones): start a new count, so every device compares. */
    if (h.epoch === epoch && h.seq < cursor) { await commit((d) => { d.sync.epoch = rand(); return { wrote: true }; }); h = cur; }
    if (h.epoch === epoch && h.seq === cursor) { cur = cur && cur.id === h.id ? cur : h; return { epoch: h.epoch, cursor, more: false, changes: [] }; }
    const d = await load(h), m = d.sync.meta;
    return { epoch: d.sync.epoch, cursor: d.sync.seq, more: false, changes: Object.keys(m).filter((id) => m[id][1] > cursor).sort((a, b) => m[a][1] - m[b][1]).map((id) => ({ id, version: m[id][0], purged: !d.map.has(id), record: d.map.get(id) || null })) };
  };
  D.operations = (epoch, ops, device) => commit((d) => {
    if (d.sync.epoch !== epoch) throw new NetError('The data in Drive was restored. Comparing again.', 409);
    const seq = d.sync.seq + 1, m = d.sync.meta, done = new Map(d.sync.ops.map((o) => [o[0], o])); let wrote = false;
    const result = ops.map((op) => {
      const { opId, id, baseVersion: base } = op, rec = op.action === 'put' ? op.record : null; const ok = (version) => ({ opId, id, status: 'ok', version });
      const was = done.get(opId); if (was) return ok(was[1]);
      if (rec && JSON.stringify(rec).length > 2 * 1024 * 1024) return { opId, id, status: 'rejected', reason: 'It is larger than 2 MB. Move pictures into attachments.' };
      const row = m[id], have = row ? row[0] : 0, stored = d.map.get(id) || null; let version;
      if (!row && !rec) return ok(0);
      if (row && have !== base) {
        if (!(!stored && !rec) && !(stored && rec && same(stored, rec))) return { opId, id, status: 'conflict', version: have, record: stored, purged: !stored };
        return ok(have);
      }
      version = Math.max(have, base) + 1; m[id] = [version, seq]; rec ? d.map.set(id, rec) : d.map.delete(id);
      d.sync.ops.push([opId, version]); wrote = true; return ok(version);
    });
    d.sync.ops = d.sync.ops.slice(-800); d.sync.by = device; return { result, wrote };
  });

  /* ---------- copies the owner can go back to ---------- */
  D.copies = async () => { await head(); return copies.slice().sort((a, b) => b.seq - a.seq || (a.at < b.at ? 1 : -1)); };
  D.copy = async (id) => { const h = info(await get(id)); if (!h) throw new NetError('That copy is no longer in Google Drive.', 404); const { map, sync, ...x } = await read(h); return x; };

  /* ---------- attachments: one Drive file each, named after its content ---------- */
  const fileOf = async (sha) => (await list(`trashed=false and appProperties has { key='sha' and value='${sha}' }`))[0];
  D.putFile = async (sha, blob, mime) => { if (await fileOf(sha)) return; if (!folder) await head(); await create({ name: `attachment ${sha.slice(0, 12)}`, mimeType: mime, ...(folder ? { parents: [folder] } : {}), appProperties: { hq: 'file', sha } }, blob); };
  D.getFile = async (sha) => { const f = await fileOf(sha); if (!f) return null; const b = await (await call(`${API}/files/${f.id}?alt=media`, { timeout: 300000 })).blob(); return new Blob([b], { type: f.mimeType }); };
  D.reset = () => { cur = null; folder = null; copies = []; };
})();
