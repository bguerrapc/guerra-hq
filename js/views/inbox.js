/* Guerra HQ — Brain Dump: universal capture. Never forces inbox zero. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { filter: 'open', q: '', tag: '', cat: '', pri: '', sel: new Set() };
  const V = (HQ.views.inbox = { title: 'Brain Dump' });

  const list = () => {
    let xs = S.live('inbox');
    xs = st.filter === 'processed' ? xs.filter((r) => r.processed) : st.filter === 'archived' ? xs.filter((r) => r.archived && !r.processed) : xs.filter((r) => !r.processed && !r.archived);
    if (st.q) { const q = U.norm(st.q); xs = xs.filter((r) => U.norm(M.recordText(r)).includes(q)); }
    if (st.tag) xs = xs.filter((r) => (r.tags || []).includes(st.tag));
    if (st.cat) xs = xs.filter((r) => r.category === st.cat);
    if (st.pri) xs = xs.filter((r) => (r.priority || 'none') === st.pri);
    return xs.sort(U.byKey('createdAt', -1));
  };

  V.render = (arg) => {
    const xs = list(); const all = S.live('inbox');
    for (const id of [...st.sel]) if (!xs.some((r) => r.id === id)) st.sel.delete(id);
    const tags = [...new Set(all.flatMap((r) => r.tags || []))].sort();
    const cats = M.allCategories('inbox');
    const counts = { open: M.inboxOpen().length, processed: all.filter((r) => r.processed).length, archived: all.filter((r) => r.archived && !r.processed).length };
    if (arg && S.get(arg)) setTimeout(() => V.openItem(arg), 0);
    return `
    <header class="ph"><div><h1>Brain Dump</h1><p>Everything goes here. Sort it later, or leave it — that is fine too.</p></div></header>
    <form class="capture-hero" data-submit="ib-capture">
      <label for="icap" class="sr">Capture</label>
      <textarea id="icap" rows="2" placeholder="What is on your mind?" data-enter="ib-capture"></textarea>
      <div class="row"><span class="muted small">Enter to save · Shift+Enter for a new line · #tags are picked up</span><button class="btn primary sm" type="submit">${U.icon('plus')} Capture</button></div>
    </form>
    <div class="toolbar">
      <div class="seg" role="tablist" aria-label="Show">
        ${[['open', 'In Brain Dump'], ['processed', 'Processed'], ['archived', 'Archived']].map(([k, l]) => `<button role="tab" aria-selected="${st.filter === k}" class="${st.filter === k ? 'on' : ''}" data-act="ib-filter" data-f="${k}">${l} <span class="muted">${counts[k]}</span></button>`).join('')}
      </div>
      <input type="search" class="grow" style="max-width:260px" placeholder="Search Brain Dump" value="${U.esc(st.q)}" data-input="ib-q" aria-label="Search Brain Dump">
      ${tags.length ? `<select data-change="ib-tag" aria-label="Filter by tag" style="width:auto"><option value="">Any tag</option>${tags.map((t) => `<option ${st.tag === t ? 'selected' : ''}>${U.esc(t)}</option>`).join('')}</select>` : ''}
      ${cats.length ? `<select data-change="ib-cat" aria-label="Filter by category" style="width:auto"><option value="">Any category</option>${cats.map((t) => `<option ${st.cat === t ? 'selected' : ''}>${U.esc(t)}</option>`).join('')}</select>` : ''}
      <select data-change="ib-pri" aria-label="Filter by priority" style="width:auto"><option value="">Any priority</option>${UI.opts(M.PRIORITY, st.pri)}</select>
    </div>
    ${st.sel.size ? `<div class="bulk" role="region" aria-label="Bulk actions"><b>${st.sel.size} selected</b>
      ${st.filter === 'open' ? `<label class="sr" for="bulkK">Classify as</label><select id="bulkK">${UI.opts([['', 'Classify as…'], ...M.CLASSIFY], '')}</select><button class="btn sm" data-act="ib-bulk-classify">Apply</button>
      <button class="btn sm ghost-inv" data-act="ib-bulk-archive">${U.icon('archive')} Archive</button>` : ''}
      ${st.filter === 'archived' ? `<button class="btn sm ghost-inv" data-act="ib-bulk-unarchive">${U.icon('undo')} Restore</button>` : ''}
      <button class="btn sm ghost-inv" data-act="ib-bulk-delete">${U.icon('trash')} Delete</button>
      <button class="btn sm ghost-inv" data-act="ib-bulk-clear" style="margin-left:auto">Clear selection</button></div>` : ''}
    ${xs.length ? `<label class="check-line small muted"><input type="checkbox" data-act="ib-all" ${st.sel.size === xs.length ? 'checked' : ''}> Select all ${xs.length}</label>
      <ul class="ibx">${xs.map(row).join('')}</ul>` : UI.empty(st.filter === 'open' ? (st.q || st.tag || st.cat || st.pri ? 'Nothing matches these filters' : 'Your Brain Dump is clear') : 'Nothing here', st.filter === 'open' ? 'Whenever something is on your mind, put it here.' : st.filter === 'processed' ? 'Items you classify show up here, with a link to where they went.' : 'Archived items stay here until you restore or delete them.')}`;
  };
  function row(r) {
    const conv = r.convertedTo && S.get(r.convertedTo.id);
    return `<li class="irow ${st.sel.has(r.id) ? 'sel' : ''}">
      <input type="checkbox" data-act="ib-sel" data-id="${r.id}" ${st.sel.has(r.id) ? 'checked' : ''} aria-label="Select “${U.esc(M.displayTitle(r))}”">
      <button class="body" data-act="ib-open" data-id="${r.id}">
        <span class="tt">${U.esc(M.displayTitle(r))}</span>
        ${r.body ? `<span class="ds">${U.esc(U.clip(r.body, 180))}</span>` : ''}
        <span class="mm"><span>${U.esc(U.ago(r.createdAt))}</span>${UI.pri(r.priority)}${r.category ? `<span>${U.esc(r.category)}</span>` : ''}${(r.attachments || []).length ? `<span>${U.icon('clip')}${r.attachments.length}</span>` : ''}${(r.links || []).length ? `<span>${U.icon('link')}${r.links.length}</span>` : ''}${UI.tags(r.tags)}
        ${r.processed ? `<span>→ ${conv ? `${U.esc(M.typeLabel[conv.type])}: ${U.esc(M.displayTitle(conv))}` : 'moved'}</span>` : ''}</span>
      </button>
      <span class="acts">
        ${st.filter === 'open' ? `<button class="btn sm ghost" data-act="ib-quick-task" data-id="${r.id}" title="Make this a task">${U.icon('tasks')} Task</button>
        <button class="icon-btn sm" data-act="ib-archive" data-id="${r.id}" aria-label="Archive" title="Archive">${U.icon('archive')}</button>` : ''}
        ${st.filter === 'archived' ? `<button class="btn sm ghost" data-act="ib-unarchive" data-id="${r.id}">${U.icon('undo')} Restore</button>` : ''}
        ${st.filter === 'processed' && conv ? `<a class="btn sm ghost" href="#open-${conv.id}" data-keep="1">Open</a>` : ''}
        <button class="icon-btn sm" data-act="ib-delete" data-id="${r.id}" aria-label="Delete" title="Move to Trash">${U.icon('trash')}</button>
      </span>
    </li>`;
  }

  /* ---------- detail drawer ---------- */
  V.openItem = (id) => {
    const draw = () => {
      const r = S.get(id); if (!r) { UI.drawer.close(); return; }
      const conv = r.convertedTo && S.get(r.convertedTo.id);
      const dest = r.processed ? null : M.destination(r);
      return `<div class="dr-h"><span class="muted small">Brain Dump · captured ${U.esc(U.fmtStamp(r.createdAt))}</span><span class="sp"></span>
        <button class="icon-btn" data-act="ib-delete" data-id="${r.id}" aria-label="Move to Trash" title="Move to Trash">${U.icon('trash')}</button>
        <button class="icon-btn" data-act="drawer-close" aria-label="Close">${U.icon('x')}</button></div>
      <div class="dr-b">
        <div class="fld"><label for="ibT">Title</label><input id="ibT" value="${U.esc(r.title)}" data-change="ib-field" data-id="${r.id}" data-k="title"></div>
        <div class="fld"><label for="ibD">Description</label><textarea id="ibD" rows="6" data-change="ib-field" data-id="${r.id}" data-k="body">${U.esc(r.body || '')}</textarea></div>
        <div class="grid2">
          <div class="fld"><label for="ibP">Priority</label><select id="ibP" data-change="ib-field" data-id="${r.id}" data-k="priority">${UI.opts(M.PRIORITY, r.priority || 'none')}</select></div>
          <div class="fld"><label for="ibC">Category</label><input id="ibC" value="${U.esc(r.category || '')}" list="ibcats" data-change="ib-field" data-id="${r.id}" data-k="category"><datalist id="ibcats">${M.captureCategories().map((c) => `<option value="${U.esc(c)}">`).join('')}</datalist></div>
        </div>
        <div class="fld"><label for="ibG">Tags <span class="hint">comma separated</span></label><input id="ibG" value="${U.esc((r.tags || []).join(', '))}" data-change="ib-field" data-id="${r.id}" data-k="tags"></div>
        <div class="dr-sec"><h3>Links</h3>${UI.links(r)}</div>
        <div class="dr-sec"><h3>Attachments</h3>${UI.attachments(r)}</div>
        ${r.processed ? `<div class="card"><p style="margin:0 0 8px">This was classified as <b>${U.esc(M.typeLabel[r.convertedTo?.type] || 'something else')}</b>.</p>${conv ? `<a class="btn sm" href="#open-${conv.id}" data-keep="1">Open ${U.esc(M.displayTitle(conv))}</a>` : ''} <button class="btn sm ghost" data-act="ib-unprocess" data-id="${r.id}">Put back in Brain Dump</button></div>` : `
        <div class="dr-sec"><h3>What is this?</h3>${dest ? `<p style="margin:0 0 8px"><button class="btn sm primary" data-act="ib-file" data-id="${r.id}">File as ${U.esc(dest.label)}</button> <span class="muted small">suggested by its ${r.category ? 'category' : 'words'}</span></p>` : ''}<div class="chips">${M.CLASSIFY.map(([k, l]) => `<button class="chip" data-act="ib-classify" data-id="${r.id}" data-k="${k}">${l}</button>`).join('')}</div>
        <p class="muted small" style="margin:8px 0 0">Classifying keeps every word, tag, link and attachment. Or just leave it here.</p></div>
        <div>${r.archived ? `<button class="btn" data-act="ib-unarchive" data-id="${r.id}">${U.icon('undo')} Restore to Brain Dump</button>` : `<button class="btn" data-act="ib-archive" data-id="${r.id}">${U.icon('archive')} Archive</button>`}</div>`}
      </div>`;
    };
    UI.drawer.open(draw(), { label: 'Brain Dump item', onClose: () => { HQ.app.drawerRefresh = null; if (location.hash.startsWith('#inbox-') || location.hash.startsWith('#open-')) history.replaceState(null, '', '#inbox'); } });
    HQ.app.drawerRefresh = () => { const a = document.activeElement; const d = document.getElementById('drawer'); if (a && d.contains(a) && a.dataset.change && a.matches('input:not([type=checkbox]),textarea')) return; const fid = a && d.contains(a) ? a.id : ''; const h = draw(); if (h) { d.innerHTML = h; if (fid) document.getElementById(fid)?.focus(); } };
  };

  /* ---------- actions ---------- */
  const undoState = (before) => () => S.put(before);
  A['ib-capture'] = () => { const ta = document.getElementById('icap'); const r = M.capture(ta.value); ta.value = ''; HQ.capture.saved(r); setTimeout(() => document.getElementById('icap')?.focus(), 30); };
  A['ib-filter'] = (el) => { st.filter = el.dataset.f; st.sel.clear(); HQ.app.render(true); };
  A['ib-q'] = U.debounce((el) => { st.q = el.value; HQ.app.render(true); const i = document.querySelector('[data-input=ib-q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200);
  A['ib-tag'] = (el) => { st.tag = el.value; HQ.app.render(true); };
  A['ib-cat'] = (el) => { st.cat = el.value; HQ.app.render(true); };
  A['ib-pri'] = (el) => { st.pri = el.value; HQ.app.render(true); };
  A['ib-sel'] = (el) => { el.checked ? st.sel.add(el.dataset.id) : st.sel.delete(el.dataset.id); HQ.app.render(true); };
  A['ib-all'] = (el) => { if (el.checked) list().forEach((r) => st.sel.add(r.id)); else st.sel.clear(); HQ.app.render(true); };
  A['ib-bulk-clear'] = () => { st.sel.clear(); HQ.app.render(true); };
  A['ib-open'] = (el) => V.openItem(el.dataset.id);
  A['drawer-close'] = () => { UI.drawer.close(); HQ.app.render(); };
  A['ib-field'] = (el) => {
    const r = M.clone(S.get(el.dataset.id)); const k = el.dataset.k;
    r[k] = k === 'tags' ? U.parseTags(el.value) : el.value.trim();
    S.put(r);
  };
  A['ib-classify'] = (el) => {
    const out = M.classify(el.dataset.id, el.dataset.k);
    UI.drawer.close();
    if (out.type === 'inbox') { UI.toast('Archived', { undo: () => M.setArchived(out.id, false) }); return; }
    UI.toast(`Now a ${M.typeLabel[out.type].toLowerCase()}: ${M.displayTitle(out)}`, { undo: () => { S.purge(out.id); M.unclassify(el.dataset.id); } });
    HQ.app.render();
  };
  A['ib-file'] = (el) => { const id = el.dataset.id; const out = M.file(id); UI.drawer.close(); HQ.capture.filed(id, out); HQ.app.render(); };
  A['ib-quick-task'] = (el) => { const out = M.classify(el.dataset.id, 'task'); UI.toast(`Task created: ${out.title}`, { undo: () => { S.purge(out.id); M.unclassify(el.dataset.id); } }); };
  A['ib-unprocess'] = (el) => { M.unclassify(el.dataset.id); UI.toast('Back in Brain Dump. The item it became was kept.'); UI.drawer.close(); };
  A['ib-archive'] = (el) => { const id = el.dataset.id; M.setArchived(id, true); UI.drawer.close(); UI.toast('Archived', { undo: () => M.setArchived(id, false) }); };
  A['ib-unarchive'] = (el) => { const id = el.dataset.id; M.setArchived(id, false); UI.drawer.close(); UI.toast('Restored to Brain Dump'); };
  A['ib-delete'] = (el) => { const id = el.dataset.id; M.trash(id); st.sel.delete(id); UI.drawer.close(); UI.toast('Moved to Trash', { undo: () => M.restore(id) }); };
  A['ib-bulk-classify'] = () => {
    const k = document.getElementById('bulkK').value; if (!k) throw new HQ.ValidationError('Choose what the selected items are first.');
    const ids = [...st.sel]; const made = ids.map((id) => [id, M.classify(id, k)]);
    st.sel.clear();
    UI.toast(`${U.plural(ids.length, 'item')} classified as ${M.label(M.CLASSIFY, k).toLowerCase()}`, { undo: () => made.forEach(([src, out]) => { if (out.type === 'inbox') M.setArchived(src, false); else { S.purge(out.id); M.unclassify(src); } }) });
  };
  A['ib-bulk-archive'] = () => { const ids = [...st.sel]; S.tx(ids.map((id) => ({ ...M.clone(S.get(id)), archived: true }))); st.sel.clear(); UI.toast(`${U.plural(ids.length, 'item')} archived`, { undo: () => S.tx(ids.map((id) => ({ ...M.clone(S.get(id)), archived: false }))) }); };
  A['ib-bulk-unarchive'] = () => { const ids = [...st.sel]; S.tx(ids.map((id) => ({ ...M.clone(S.get(id)), archived: false }))); st.sel.clear(); UI.toast(`${U.plural(ids.length, 'item')} restored`); };
  A['ib-bulk-delete'] = () => { const ids = [...st.sel]; S.tx(ids.map((id) => ({ ...M.clone(S.get(id)), deleted: true, deletedAt: U.nowIso() }))); st.sel.clear(); UI.toast(`${U.plural(ids.length, 'item')} moved to Trash`, { undo: () => ids.forEach(M.restore) }); };
})();
