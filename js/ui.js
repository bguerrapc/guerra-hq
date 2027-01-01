/* Guerra HQ — reusable presentation components: dialogs, toasts, drawer, form fields, task rows, attachments, rich editor. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model;
  const UI = (HQ.ui = {});
  const $ = (s, r = document) => r.querySelector(s);
  UI.$ = $; UI.$$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- errors → understandable feedback, data untouched ---------- */
  UI.guard = (fn) => (...a) => {
    try { const r = fn(...a); if (r && r.catch) r.catch(UI.fail); return r; } catch (e) { UI.fail(e); }
  };
  UI.fail = (e) => {
    if (e instanceof HQ.ValidationError) UI.toast(e.message, { kind: 'warn' });
    else { console.error(e); UI.toast('Something went wrong, and nothing was changed. ' + (e && e.message ? '(' + e.message + ')' : ''), { kind: 'warn' }); }
  };

  /* ---------- toast with optional undo ---------- */
  UI.toast = (msg, { kind = '', undo = null, ms = 5200, action = null } = {}) => {
    if (action) undo = action.fn;
    const box = $('#toasts'); while (box.children.length >= 2) box.firstElementChild.remove(); const el = document.createElement('div');
    el.className = 'toast ' + kind; el.setAttribute('role', kind === 'warn' ? 'alert' : 'status');
    el.innerHTML = `<span>${U.esc(msg)}</span>${undo ? `<button class="btn sm ghost-inv" data-u>${U.esc(action ? action.label : 'Undo')}</button>` : ''}<button class="icon-btn sm ghost-inv" aria-label="Dismiss" data-x>${U.icon('x')}</button>`;
    box.appendChild(el);
    const close = () => { el.classList.add('out'); setTimeout(() => el.remove(), 200); };
    el.querySelector('[data-x]').onclick = close;
    if (undo) el.querySelector('[data-u]').onclick = UI.guard(() => { undo(); close(); });
    setTimeout(close, kind === 'warn' ? ms + 2500 : ms);
  };

  /* ---------- modal dialog ---------- */
  let modalStack = [];
  UI.modal = ({ title, body = '', actions = [], wide = false, onOpen, onClose, label }) => {
    const back = document.createElement('div'); back.className = 'modal-back';
    back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${U.esc(label || title)}">
      <header><h2>${U.esc(title)}</h2><button class="icon-btn" data-close aria-label="Close">${U.icon('x')}</button></header>
      <div class="modal-body">${body}</div>
      ${actions.length ? `<footer>${actions.map((a, i) => `<button class="btn ${a.kind || ''}" data-a="${i}" type="${a.submit ? 'submit' : 'button'}">${U.esc(a.label)}</button>`).join('')}</footer>` : ''}
    </div>`;
    const prev = document.activeElement;
    document.body.appendChild(back); modalStack.push(back);
    const close = (v) => { if (!back.isConnected) return; back.remove(); modalStack = modalStack.filter((m) => m !== back); onClose && onClose(v); prev && prev.focus && prev.focus(); };
    back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
    back.querySelector('[data-close]').onclick = () => close();
    back.querySelectorAll('[data-a]').forEach((b) => (b.onclick = UI.guard(async () => { const a = actions[+b.dataset.a]; const r = a.onClick ? await a.onClick(back) : undefined; if (r !== false) close(r); })));
    back.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key === 'Tab') { const f = UI.$$('button,input,select,textarea,[contenteditable="true"],a[href]', back).filter((x) => !x.disabled && x.offsetParent !== null); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    });
    const firstField = back.querySelector('[autofocus], input, textarea, select') || back.querySelector('footer .btn.primary') || back.querySelector('[data-close]');
    setTimeout(() => firstField && firstField.focus(), 20);
    onOpen && onOpen(back, close);
    return { el: back, close };
  };
  UI.confirm = (title, text, okLabel = 'Confirm', danger = false) => new Promise((res) => {
    UI.modal({ title, body: `<p>${U.esc(text)}</p>`, actions: [{ label: 'Cancel', onClick: () => res(false) }, { label: okLabel, kind: danger ? 'danger' : 'primary', onClick: () => res(true) }], onClose: () => res(false) });
  });
  /* A small form in a dialog. fields: [{name,label,type,value,options,placeholder,required}] → Promise<values|null> */
  UI.form = (title, fields, okLabel = 'Save') => new Promise((res) => {
    const body = `<form class="stack-form" data-f>${fields.map(UI.field).join('')}<button type="submit" hidden></button></form>`;
    let done = false;
    const submit = (root) => {
      const vals = UI.readForm(root.querySelector('[data-f]'));
      for (const f of fields) if (f.required && !String(vals[f.name] || '').trim()) { UI.toast(`${f.label} is required.`, { kind: 'warn' }); return false; }
      done = true; res(vals); return true;
    };
    UI.modal({ title, body, actions: [{ label: 'Cancel' }, { label: okLabel, kind: 'primary', onClick: (root) => submit(root) }],
      onOpen: (root, close) => root.querySelector('[data-f]').addEventListener('submit', (e) => { e.preventDefault(); if (submit(root)) close(); }),
      onClose: () => { if (!done) res(null); } });
  });

  /* ---------- form fields ---------- */
  UI.opts = (list, v) => list.map(([k, l]) => `<option value="${U.esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${U.esc(l)}</option>`).join('');
  UI.field = (f) => {
    const id = 'f-' + f.name + '-' + Math.random().toString(36).slice(2, 6);
    const lab = `<label for="${id}">${U.esc(f.label)}${f.hint ? ` <span class="hint">${U.esc(f.hint)}</span>` : ''}</label>`;
    const v = f.value ?? '';
    let ctl;
    if (f.type === 'select') ctl = `<select id="${id}" name="${f.name}">${UI.opts(f.options, v)}</select>`;
    else if (f.type === 'textarea') ctl = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 4}" placeholder="${U.esc(f.placeholder || '')}">${U.esc(v)}</textarea>`;
    else if (f.type === 'checkbox') return `<label class="check-line"><input type="checkbox" name="${f.name}" ${v ? 'checked' : ''}> ${U.esc(f.label)}</label>`;
    else ctl = `<input id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${U.esc(v)}" placeholder="${U.esc(f.placeholder || '')}" ${f.type === 'password' ? 'autocomplete="new-password"' : ''} ${f.list ? `list="${id}-l"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.required ? 'required' : ''} ${f.autofocus ? 'autofocus' : ''} ${f.min != null ? `min="${f.min}"` : ''}>${f.list ? `<datalist id="${id}-l">${f.list.map((x) => `<option value="${U.esc(x)}">`).join('')}</datalist>` : ''}`;
    return `<div class="fld ${f.cls || ''}">${lab}${ctl}</div>`;
  };
  UI.readForm = (form) => { const o = {}; for (const el of form.elements) { if (!el.name) continue; o[el.name] = el.type === 'checkbox' ? el.checked : el.value; } return o; };

  /* ---------- small renderers ---------- */
  UI.tags = (tags = []) => tags.map((t) => `<a class="tag" href="#search" data-act="tag" data-tag="${U.esc(t)}">#${U.esc(t)}</a>`).join('');
  UI.pri = (p) => (p && p !== 'none' ? `<span class="pri pri-${p}" title="${U.esc(M.label(M.PRIORITY, p))} priority">${U.esc(M.label(M.PRIORITY, p))}</span>` : '');
  UI.due = (t) => {
    if (!t.dueDate) return '';
    const od = M.isOverdue(t);
    return `<span class="due ${od ? 'past' : t.dueDate === U.today() ? 'now' : ''}" title="Deadline">${U.icon('calendar')}${U.esc(od ? 'Was due ' + U.fmtDate(t.dueDate) : U.fmtDate(t.dueDate))}</span>`;
  };
  UI.stars = (v, act, id) => `<span class="stars" role="group" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="${v >= n ? 'on' : ''}" aria-pressed="${v === n}" aria-label="${n} of 5" data-act="${act}" data-id="${id}" data-n="${n}">${U.icon('star')}</button>`).join('')}</span>`;
  UI.starsText = (v) => (v ? `<span class="stars sm" aria-label="${v} of 5">${[1, 2, 3, 4, 5].map((n) => `<i class="${v >= n ? 'on' : ''}">${U.icon('star')}</i>`).join('')}</span>` : '');
  UI.empty = (title, text, action = '') => `<div class="empty"><p class="empty-t">${U.esc(title)}</p><p>${U.esc(text)}</p>${action}</div>`;
  UI.statusPill = (s, list = M.TASK_STATUS) => `<span class="st st-${s}">${U.esc(M.label(list, s))}</span>`;

  /* A genuine, persisted completion checkbox. */
  UI.check = (t, extra = '') => `<input type="checkbox" class="cbx" data-act="toggle" data-id="${t.id}" ${M.isDone(t) ? 'checked' : ''} ${t.status === 'cancelled' ? 'disabled' : ''} aria-label="Mark “${U.esc(M.displayTitle(t))}” ${M.isDone(t) ? 'not done' : 'done'}" ${extra}>`;
  UI.taskRow = (t, o = {}) => {
    const subs = M.subtasks(t.id).filter((x) => x.status !== 'archived'); const sd = subs.filter(M.isDone).length;
    const proj = t.projectId && S.get(t.projectId);
    const bl = M.blockers(t).length;
    const meta = [
      o.hideProject || !proj ? '' : `<span class="meta-proj">${U.icon('projects')}${U.esc(M.displayTitle(proj))}</span>`,
      UI.due(t),
      t.location ? `<span class="muted" title="Place">${U.icon('pin')}${U.esc(t.location)}</span>` : '',
      t.startDate && !t.dueDate && t.startDate > U.today() ? `<span class="muted">Starts ${U.esc(U.fmtDate(t.startDate))}</span>` : '',
      subs.length ? `<span class="muted" title="Subtasks">${U.icon('checklists')}${sd}/${subs.length}</span>` : '',
      bl ? `<span class="blocked">Waiting on ${U.plural(bl, 'task')}</span>` : '',
      t.status === 'waiting' ? `<span class="st st-waiting">Waiting${t.waitingOn ? ' · ' + U.esc(t.waitingOn) : ''}</span>` : '',
      t.status === 'in_progress' ? '<span class="st st-in_progress">In progress</span>' : '',
      t.recur && t.recur.freq ? `<span class="muted" title="${U.esc(M.repeatText(t.recur))}">${U.icon('repeat')}</span>` : '',
      t.remindDate && !t.remindDone && M.isOpen(t) ? `<span class="muted" title="Reminder ${U.esc(U.fmtDate(t.remindDate, { rel: false }) + ' ' + (t.remindTime || ''))}">${U.icon('bell')}</span>` : '',
      t.estMin ? `<span class="muted" title="Estimate">${U.icon('clock')}${U.esc(U.fmtMin(t.estMin))}</span>` : '',
      HQ.quest && HQ.quest.focusByTask().get(t.id) >= 1 ? `<span class="muted" title="Focused with the timer">${U.icon('timer')}${U.esc(U.fmtMin(Math.round(HQ.quest.focusByTask().get(t.id))))}</span>` : '',
      UI.pri(t.priority), (o.tags !== false ? UI.tags(t.tags) : ''),
    ].filter(Boolean).join('');
    return `<li class="trow ${M.isDone(t) ? 'done' : ''} ${t.status === 'cancelled' ? 'cancelled' : ''} ${o.sel && o.sel.has(t.id) ? 'sel' : ''}" data-tid="${t.id}" ${o.drag ? 'draggable="true"' : ''}>
      ${o.sel ? `<input type="checkbox" class="selbox" data-act="t-sel" data-id="${t.id}" ${o.sel.has(t.id) ? 'checked' : ''} aria-label="Select “${U.esc(M.displayTitle(t))}”">` : ''}
      ${UI.check(t)}
      <button class="trow-main" data-act="open-task" data-id="${t.id}"><span class="trow-title">${U.esc(M.displayTitle(t))}</span>${meta ? `<span class="trow-meta">${meta}</span>` : ''}</button>
      ${o.extra ? o.extra(t) : ''}
    </li>`;
  };

  /* ---------- attachments & links (shared by every record type) ---------- */
  UI.attachments = (r) => `<div class="attach">
      <ul class="att-list">${(r.attachments || []).map((a) => `<li>${U.icon(a.enc ? 'lock' : /^image\//.test(a.mime) ? 'image' : 'clip')}${a.enc && S.fileUrl(a) ? `<button class="linkish" style="flex:1" data-act="att-unlock" data-rid="${r.id}" data-aid="${a.id}">${U.esc(a.name)}</button>` : S.fileUrl(a) ? `<a href="${U.esc(S.fileUrl(a))}" target="_blank" rel="noopener" ${/^image\//.test(a.mime) && a.file ? '' : `download="${U.esc(a.name)}"`}>${U.esc(a.name)}</a>` : `<span title="This file stayed in the first Headquarters. Download it there and attach it here again.">${U.esc(a.name)} <span class="muted small">(still in the old Headquarters)</span></span>`}<span class="muted">${Math.max(1, Math.round((a.size || 0) / 1024))} KB</span><button class="icon-btn sm" data-act="att-del" data-rid="${r.id}" data-aid="${a.id}" aria-label="Remove ${U.esc(a.name)}">${U.icon('x')}</button></li>`).join('')}</ul>
      <label class="btn sm ghost file-btn">${U.icon('clip')} Attach file<input type="file" data-act="att-add" data-rid="${r.id}" hidden></label>
      ${r.type === 'ref' && r.kind !== 'supply' ? `<label class="btn sm ghost file-btn">${U.icon('lock')} Attach with a passphrase<input type="file" data-act="att-lock" data-rid="${r.id}" hidden></label>` : ''}
    </div>`;
  UI.links = (r) => `<div class="links">
      <ul class="att-list">${(r.links || []).map((l, i) => `<li>${U.icon('link')}<a href="${U.esc(U.safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">${U.esc(l.title || l.url)}</a><button class="icon-btn sm" data-act="link-del" data-rid="${r.id}" data-i="${i}" aria-label="Remove link">${U.icon('x')}</button></li>`).join('')}</ul>
      <button class="btn sm ghost" data-act="link-add" data-rid="${r.id}">${U.icon('link')} Add link</button>
    </div>`;
  /* Global handlers for those controls (wired once by the app). */
  UI.common = {
    'att-del': async (el) => { const r = S.get(el.dataset.rid); const a = (r.attachments || []).find((x) => x.id === el.dataset.aid); if (!a) return; const c = M.clone(r); c.attachments = c.attachments.filter((x) => x.id !== a.id); if (c.history) M.log(c, `Removed attachment ${a.name}`); S.put(c); UI.toast(`Removed ${a.name}`, { undo: () => { const n = M.clone(S.get(r.id)); n.attachments = [...(n.attachments || []), a]; S.put(n); } }); },
    'link-add': async (el) => {
      const v = await UI.form('Add link', [{ name: 'url', label: 'Address', placeholder: 'https://…', required: true, autofocus: true }, { name: 'title', label: 'Title', hint: 'optional' }], 'Add');
      if (!v) return; const url = U.safeUrl(v.url); if (!url) throw new HQ.ValidationError('That does not look like a web address. Start it with https://');
      const c = M.clone(S.get(el.dataset.rid)); c.links = [...(c.links || []), { url, title: v.title.trim() }]; S.put(c);
    },
    'link-del': (el) => { const c = M.clone(S.get(el.dataset.rid)); const [l] = c.links.splice(+el.dataset.i, 1); S.put(c); UI.toast('Link removed', { undo: () => { const n = M.clone(S.get(c.id)); n.links = [...(n.links || []), l]; S.put(n); } }); },
  };
  /* A file sealed with a passphrase before it is stored: AES-GCM, with the key made from the passphrase by PBKDF2. Its real name is inside. */
  const keyOf = async (pass, salt, iter) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const b64 = (b) => btoa(String.fromCharCode(...b)), un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); const ITER = 600000;
  UI.common['att-lock'] = async (input) => {
    const file = input.files && input.files[0], rid = input.dataset.rid; input.value = ''; if (!file) return; if (file.size > 19 * 1024 * 1024) throw new HQ.ValidationError('That file is larger than 19 MB.');
    const v = await UI.form('Protect this file', [{ name: 'label', label: 'Name to show', value: 'Protected file', hint: 'the only part others could read' }, { name: 'a', label: 'Passphrase', type: 'password', required: true, autofocus: true, hint: '8 characters or more. It is not stored anywhere: without it the file cannot be opened again' }, { name: 'b', label: 'Repeat it', type: 'password', required: true }], 'Protect and attach');
    if (!v) return; if (v.a.length < 8) throw new HQ.ValidationError('Use at least 8 characters.'); if (v.a !== v.b) throw new HQ.ValidationError('The two passphrases do not match.');
    UI.toast('Protecting the file…'); const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)); const head = new TextEncoder().encode(JSON.stringify({ name: file.name, mime: file.type })); const plain = new Uint8Array(await new Blob([new Uint32Array([head.length]), head, file]).arrayBuffer());
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(v.a, salt, ITER), plain); const a = await S.uploadFile(new File([sealed], v.label.trim() || 'Protected file', { type: 'application/octet-stream' }));
    const c = M.clone(S.get(rid)); c.attachments = [...(c.attachments || []), { ...a, enc: { v: 1, iter: ITER, salt: b64(salt), iv: b64(iv) } }]; S.put(c); UI.toast('Protected and attached. Keep the passphrase somewhere safe.');
  };
  UI.common['att-unlock'] = async (el) => {
    const a = (S.get(el.dataset.rid).attachments || []).find((x) => x.id === el.dataset.aid); if (!a) return; const v = await UI.form('Open a protected file', [{ name: 'p', label: 'Passphrase', type: 'password', required: true, autofocus: true }], 'Open'); if (!v) return;
    let buf; if (a.data) buf = un64(a.data.slice(a.data.indexOf(',') + 1)); else { const r = await fetch(S.fileUrl(a)); if (!r.ok) throw new HQ.ValidationError('This file is not on this device yet, and Google Drive is not reachable.'); buf = await r.arrayBuffer(); }
    let out; try { out = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(a.enc.iv) }, await keyOf(v.p, un64(a.enc.salt), a.enc.iter), buf)); } catch { throw new HQ.ValidationError('That passphrase does not open this file.'); }
    const n = new DataView(out.buffer).getUint32(0, true); const head = JSON.parse(new TextDecoder().decode(out.subarray(4, 4 + n))); await S.save(head.name, out.subarray(4 + n), head.mime || 'application/octet-stream'); UI.toast(`Saved an open copy of ${head.name} to this device’s downloads.`);
  };
  UI.onFile = async (input) => {
    const file = input.files && input.files[0]; if (!file) return;
    const rid = input.dataset.rid; input.value = '';
    UI.toast(`Attaching ${file.name}…`);
    const a = await S.uploadFile(file);
    const c = M.clone(S.get(rid)); c.attachments = [...(c.attachments || []), a]; if (c.history) M.log(c, `Attached ${a.name}`); S.put(c);
    UI.toast(`Attached ${a.name}`);
  };

  /* ---------- side drawer ---------- */
  UI.drawer = {
    open(html, { label = 'Details', onClose } = {}) {
      const d = $('#drawer'); d.innerHTML = html; d.setAttribute('aria-label', label);
      d.hidden = false; document.body.classList.add('drawer-open'); this.onClose = onClose;
      requestAnimationFrame(() => { if (!d.hidden) d.classList.add('in'); });
    },
    close() {
      const d = $('#drawer'); if (d.hidden) return;
      const a = document.activeElement; if (a && d.contains(a)) a.blur();
      d.classList.remove('in'); document.body.classList.remove('drawer-open');
      d.hidden = true; d.innerHTML = ''; const f = this.onClose; this.onClose = null; f && f();
    },
    isOpen() { return !$('#drawer').hidden; },
  };

  /* ---------- rich text editor (notes, journal) ---------- */
  UI.editor = (html, { placeholder = 'Start writing…', id = 'ed', minimal = false } = {}) => `
    <div class="rte" data-rte="${id}">
      <div class="rte-bar" role="toolbar" aria-label="Formatting">
        ${minimal ? '' : `<select data-rte-block aria-label="Text style"><option value="p">Paragraph</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option><option value="blockquote">Quote</option></select>`}
        <button type="button" data-cmd="bold" aria-label="Bold" title="Bold (Ctrl+B)"><b>B</b></button>
        <button type="button" data-cmd="italic" aria-label="Italic" title="Italic (Ctrl+I)"><i>I</i></button>
        <button type="button" data-cmd="underline" aria-label="Underline"><u>U</u></button>
        <span class="sep"></span>
        <button type="button" data-cmd="insertUnorderedList" aria-label="Bulleted list" title="Bulleted list">${U.icon('list')}</button>
        <button type="button" data-cmd="insertOrderedList" aria-label="Numbered list" title="Numbered list"><span class="num-ic">1.</span></button>
        <button type="button" data-cmd="checklist" aria-label="Checklist" title="Checklist">${U.icon('tasks')}</button>
        <span class="sep"></span>
        <button type="button" data-cmd="link" aria-label="Insert web link" title="Web link">${U.icon('link')}</button>
        ${minimal ? '' : `<button type="button" data-cmd="notelink" aria-label="Link to another note" title="Link to a note">${U.icon('notes')}</button>`}
        <label class="rte-img" title="Insert image" aria-label="Insert image">${U.icon('image')}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-rte-img hidden></label>
      </div>
      <div class="rte-body prose" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${U.esc(placeholder)}" data-ph="${U.esc(placeholder)}">${U.sanitize(html)}</div>
    </div>`;
  /* Wires an editor rendered by UI.editor. onChange(html) is debounced; returns {flush}. */
  UI.bindEditor = (root, onChange) => {
    const body = root.querySelector('.rte-body');
    const save = U.debounce(() => onChange(U.sanitize(body.innerHTML)), 600);
    const mark = () => { body.classList.toggle('is-empty', !body.textContent.trim() && !body.querySelector('img,li')); };
    mark();
    body.addEventListener('input', () => { mark(); save(); });
    body.addEventListener('blur', () => save.flush());
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch {}
    body.addEventListener('click', (e) => {
      const li = e.target.closest('ul.cl > li');
      if (li && e.offsetX < 26 && e.target === li) { li.dataset.done = li.dataset.done === 'true' ? 'false' : 'true'; save(); }
      const a = e.target.closest('a[data-note]'); if (a && (e.ctrlKey || e.metaKey || !body.isContentEditable || e.detail === 1)) { e.preventDefault(); save.flush(); location.hash = 'open-' + a.dataset.note; }
    });
    body.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { const li = getSel()?.closest?.('ul.cl > li'); if (li) setTimeout(() => { const n = getSel()?.closest?.('ul.cl > li'); if (n && n !== li) n.dataset.done = 'false'; }, 0); }
    });
    body.addEventListener('paste', (e) => { const t = e.clipboardData && e.clipboardData.getData('text/html'); if (t) { e.preventDefault(); document.execCommand('insertHTML', false, U.sanitize(t)); } });
    const getSel = () => { const s = getSelection(); if (!s.rangeCount) return null; let n = s.anchorNode; return n && n.nodeType === 3 ? n.parentElement : n; };
    const blockSel = root.querySelector('[data-rte-block]');
    if (blockSel) {
      blockSel.addEventListener('change', () => { body.focus(); document.execCommand('formatBlock', false, blockSel.value); save(); });
      document.addEventListener('selectionchange', () => { const n = getSel(); if (!n || !body.contains(n)) return; const b = n.closest('h1,h2,h3,blockquote,p'); blockSel.value = b && body.contains(b) ? b.tagName.toLowerCase() : 'p'; });
    }
    root.querySelector('.rte-bar').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    root.querySelectorAll('[data-cmd]').forEach((b) => (b.onclick = UI.guard(async () => {
      const c = b.dataset.cmd; body.focus();
      if (c === 'checklist') {
        document.execCommand('insertUnorderedList');
        const ul = getSel()?.closest('ul'); if (ul) { ul.className = ul.className === 'cl' ? '' : 'cl'; ul.querySelectorAll('li').forEach((li) => (li.dataset.done = li.dataset.done || 'false')); }
      } else if (c === 'link') {
        const range = saveRange(); const v = await UI.form('Insert link', [{ name: 'url', label: 'Address', placeholder: 'https://…', required: true, autofocus: true }, { name: 'text', label: 'Text to show', hint: 'optional' }], 'Insert');
        if (!v) return; const url = U.safeUrl(v.url); if (!url) throw new HQ.ValidationError('That does not look like a web address.');
        restoreRange(range); const txt = v.text.trim() || (range && !range.collapsed ? range.toString() : url);
        document.execCommand('insertHTML', false, `<a href="${U.esc(url)}" target="_blank" rel="noopener noreferrer">${U.esc(txt)}</a>&nbsp;`);
      } else if (c === 'notelink') {
        const range = saveRange();
        const notes = S.live('note').filter((n) => n.id !== root.dataset.rte).sort(U.byKey('updatedAt', -1));
        if (!notes.length) throw new HQ.ValidationError('There are no other notes to link to yet.');
        const v = await UI.form('Link to a note', [{ name: 'id', label: 'Note', type: 'select', options: notes.map((n) => [n.id, M.displayTitle(n)]) }], 'Insert link');
        if (!v) return; restoreRange(range); const n = S.get(v.id);
        document.execCommand('insertHTML', false, `<a data-note="${U.esc(n.id)}">${U.esc(M.displayTitle(n))}</a>&nbsp;`);
      } else document.execCommand(c);
      save();
    })));
    const saveRange = () => { const s = getSelection(); return s.rangeCount && body.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null; };
    const restoreRange = (r) => { body.focus(); if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); } };
    const imgIn = root.querySelector('[data-rte-img]');
    imgIn.addEventListener('change', UI.guard(async () => {
      const f = imgIn.files[0]; imgIn.value = ''; if (!f) return;
      UI.toast('Adding image…'); const src = await S.uploadImage(f);
      body.focus(); document.execCommand('insertHTML', false, `<img src="${U.esc(src)}" alt="${U.esc(f.name)}">`); save();
    }));
    /* Type [[ to link another note: a small list follows the caret. */
    if (root.querySelector('[data-cmd=notelink]')) {
      let pop = null, sel = 0, items = [];
      const close = () => { if (pop) pop.remove(); pop = null; };
      const ctx = () => {
        const sl = getSelection(); if (!sl.rangeCount || !sl.isCollapsed) return null;
        const n = sl.anchorNode; if (!n || n.nodeType !== 3 || !body.contains(n)) return null;
        const m = n.textContent.slice(0, sl.anchorOffset).match(/\[\[([^\[\]\n]{0,60})$/);
        return m ? { node: n, start: sl.anchorOffset - m[0].length, end: sl.anchorOffset, q: m[1] } : null;
      };
      const show = () => {
        const c = ctx(); if (!c) return close();
        const q = U.norm(c.q.trim());
        items = S.live('note').filter((n) => n.id !== root.dataset.rte && U.norm(M.displayTitle(n)).includes(q)).sort(U.byKey('updatedAt', -1)).slice(0, 7).map((n) => ({ id: n.id, label: M.displayTitle(n) }));
        if (c.q.trim()) items.push({ id: '', label: `Create note “${c.q.trim()}”`, create: c.q.trim() });
        if (!items.length) return close();
        if (!pop) { pop = document.createElement('div'); pop.className = 'ac'; pop.setAttribute('role', 'listbox'); pop.setAttribute('aria-label', 'Link to note'); document.body.appendChild(pop); pop.addEventListener('mousedown', (e) => { e.preventDefault(); const b = e.target.closest('[data-i]'); if (b) pick(+b.dataset.i); }); }
        sel = Math.min(sel, items.length - 1);
        pop.innerHTML = items.map((x, i) => `<button type="button" role="option" aria-selected="${i === sel}" class="${i === sel ? 'on' : ''} ${x.create ? 'mk' : ''}" data-i="${i}">${x.create ? U.icon('plus') : U.icon('notes')}${U.esc(x.label)}</button>`).join('');
        const r = getSelection().getRangeAt(0).getBoundingClientRect();
        pop.style.left = Math.max(8, Math.min(r.left + scrollX, innerWidth - 300)) + 'px'; pop.style.top = r.bottom + scrollY + 6 + 'px';
      };
      const pick = UI.guard((i) => {
        const c = ctx(), it = items[i]; if (!c || !it) return close();
        let target = it.id ? S.get(it.id) : M.newNote({ title: it.create });
        const range = document.createRange(); range.setStart(c.node, c.start); range.setEnd(c.node, c.end);
        const sl = getSelection(); sl.removeAllRanges(); sl.addRange(range);
        document.execCommand('insertHTML', false, `<a data-note="${U.esc(target.id)}">${U.esc(M.displayTitle(target))}</a>&nbsp;`);
        close(); save();
        if (!it.id) UI.toast(`Created “${M.displayTitle(target)}” and linked it`);
      });
      body.addEventListener('input', show);
      body.addEventListener('blur', () => setTimeout(close, 120));
      body.addEventListener('keydown', (e) => {
        if (!pop) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length; show(); }
        else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); pick(sel); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      }, true);
    }
    return { flush: () => save.flush(), el: body };
  };

  /* Tag input (comma separated) */
  UI.tagField = (name, tags, label = 'Tags') => UI.field({ name, label, value: (tags || []).join(', '), placeholder: 'e.g. research, home', hint: 'comma separated' });
})();
