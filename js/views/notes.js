/* Guerra HQ — Notes & knowledge base: folders, tags, favourites, rich text, internal links, related notes. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { scope: 'all', folder: '', tag: '', type: '', q: '', sort: 'updated' };
  const V = (HQ.views.notes = { title: 'Notes' });
  let ed = null;

  const folders = () => S.live('folder').sort((a, b) => a.title.localeCompare(b.title));
  const kidsOf = (pid) => folders().filter((f) => (f.parentId || '') === (pid || ''));
  const inFolderDeep = (fid) => { const ids = new Set([fid]); let grew = true; while (grew) { grew = false; for (const f of folders()) if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) { ids.add(f.id); grew = true; } } return ids; };

  function notesList() {
    let xs = S.live('note');
    if (st.scope === 'archived') xs = xs.filter((n) => n.archived); else xs = xs.filter((n) => !n.archived);
    if (st.scope === 'fav') xs = xs.filter((n) => n.favorite);
    if (st.scope === 'folder' && st.folder) { const ids = inFolderDeep(st.folder); xs = xs.filter((n) => ids.has(n.folderId)); }
    if (st.scope === 'unfiled') xs = xs.filter((n) => !n.folderId);
    if (st.tag) xs = xs.filter((n) => (n.tags || []).includes(st.tag));
    if (st.type) xs = xs.filter((n) => n.noteType === st.type);
    if (st.q) { const q = U.norm(st.q); xs = xs.filter((n) => U.norm(M.recordText(n)).includes(q)); }
    xs.sort(st.sort === 'title' ? (a, b) => M.displayTitle(a).localeCompare(M.displayTitle(b)) : st.sort === 'created' ? U.byKey('createdAt', -1) : U.byKey('updatedAt', -1));
    if (st.scope === 'recent') xs = xs.slice(0, 20);
    return xs;
  }
  const folderTree = (pid, depth = 0) => kidsOf(pid).map((f) => `<li><div class="ftree-row ${st.scope === 'folder' && st.folder === f.id ? 'on' : ''}" style="padding-left:${8 + depth * 14}px"><button class="ftree-a" data-act="n-scope" data-s="folder" data-f="${f.id}">${U.icon('folder')}<span>${U.esc(f.title)}</span><span class="muted">${S.live('note').filter((n) => n.folderId === f.id && !n.archived).length || ''}</span></button><button class="icon-btn sm" data-act="n-folder-menu" data-id="${f.id}" aria-label="Folder options for ${U.esc(f.title)}">${U.icon('more')}</button></div>${kidsOf(f.id).length ? `<ul>${folderTree(f.id, depth + 1)}</ul>` : ''}</li>`).join('');

  V.render = (arg) => {
    ed = null;
    const n = arg && S.get(arg);
    if (n && n.type === 'note') return page(n);
    if (n && n.type === 'folder') { st.scope = 'folder'; st.folder = n.id; }
    const xs = notesList(); const tags = [...new Set(S.live('note').flatMap((x) => x.tags || []))].sort();
    const scopeName = { all: 'All notes', fav: 'Favourites', recent: 'Recent', archived: 'Archived notes', unfiled: 'Not in a folder', folder: st.folder && S.get(st.folder) ? M.folderPath(st.folder).join(' › ') : 'Folder' }[st.scope];
    return `<header class="ph"><div><h1>Notes</h1><p>Your knowledge base. Everything here is searchable, word for word.</p></div>
      <div class="ph-actions"><button class="btn" data-act="n-folder-new">${U.icon('folder')} New folder</button><button class="btn primary" data-act="n-new">${U.icon('plus')} New note</button></div></header>
    <div class="notes-layout">
      <nav class="ftree" aria-label="Note folders"><ul>
        ${[['all', 'All notes', 'notes'], ['recent', 'Recent', 'clock'], ['fav', 'Favourites', 'star'], ['unfiled', 'Not in a folder', 'inbox']].map(([k, l, ic]) => `<li><div class="ftree-row ${st.scope === k ? 'on' : ''}"><button class="ftree-a" data-act="n-scope" data-s="${k}">${U.icon(ic)}<span>${l}</span></button></div></li>`).join('')}
        </ul>
        <h3 class="group-h">Folders</h3><ul>${folderTree('') || '<li class="muted small" style="padding:4px 10px">No folders yet</li>'}</ul>
        <ul><li><div class="ftree-row ${st.scope === 'archived' ? 'on' : ''}"><button class="ftree-a" data-act="n-scope" data-s="archived">${U.icon('archive')}<span>Archived</span></button></div></li></ul>
      </nav>
      <section>
        <div class="toolbar"><h2 class="grow">${U.esc(scopeName)} <span class="muted small">${xs.length}</span></h2>
          <input type="search" style="max-width:220px" placeholder="Filter notes" value="${U.esc(st.q)}" data-input="n-q" aria-label="Filter notes" id="nq">
          <select data-change="n-type" aria-label="Note type" style="width:auto"><option value="">All types</option>${UI.opts(M.NOTE_TYPES, st.type)}</select>
          ${tags.length ? `<select data-change="n-tag" aria-label="Tag" style="width:auto"><option value="">Any tag</option>${tags.map((t) => `<option ${st.tag === t ? 'selected' : ''}>${U.esc(t)}</option>`).join('')}</select>` : ''}
          <select data-change="n-sort" aria-label="Sort" style="width:auto">${UI.opts([['updated', 'Recently edited'], ['created', 'Newest'], ['title', 'Title A–Z']], st.sort)}</select>
        </div>
        ${xs.length ? `<ul class="ncards">${xs.map(card).join('')}</ul>` : UI.empty(st.scope === 'archived' ? 'No archived notes' : 'No notes here yet', 'Write something down. You can file it later.', `<button class="btn sm primary" data-act="n-new">${U.icon('plus')} New note</button>`)}
      </section>
    </div>`;
  };
  const card = (n) => `<li class="ncard"><a href="#open-${n.id}" data-keep="1">
      <span class="ncard-h"><b>${U.esc(M.displayTitle(n))}</b>${n.favorite ? `<span class="fav" title="Favourite">${U.icon('star')}</span>` : ''}</span>
      <span class="sn">${U.esc(U.clip(U.htmlToText(n.html), 160)) || '<span class="muted">Empty</span>'}</span>
      <span class="trow-meta"><span>${U.esc(M.label(M.NOTE_TYPES, n.noteType))}</span>${n.folderId ? `<span>${U.icon('folder')}${U.esc(M.folderPath(n.folderId).join(' › '))}</span>` : ''}<span>${U.esc(U.ago(n.updatedAt))}</span>${UI.tags(n.tags)}</span></a></li>`;

  /* ---------- note page ---------- */
  function page(n) {
    const projects = M.projects(true);
    return `<div class="note-page">
      <div class="toolbar"><a class="btn sm ghost" href="#notes">${U.icon('left')} Notes</a><span class="muted small grow">${U.esc(M.where(n))}</span>
        <span class="muted small" id="nsaved">Saved</span>
        <button class="icon-btn ${n.favorite ? 'on' : ''}" data-act="n-fav" data-id="${n.id}" aria-pressed="${!!n.favorite}" aria-label="Favourite" title="Favourite">${U.icon('star')}</button></div>
      ${n.deleted ? `<div class="card" style="margin-bottom:12px">This note is in Trash. <button class="btn sm" data-act="n-restore" data-id="${n.id}">Restore</button></div>` : n.archived ? `<div class="card" style="margin-bottom:12px">This note is archived. <button class="btn sm" data-act="n-unarchive" data-id="${n.id}">Restore from archive</button></div>` : ''}
      <div class="cols">
        <div>
          <label class="sr" for="ntitle">Title</label>
          <input id="ntitle" class="note-title" value="${U.esc(n.title)}" placeholder="Untitled note" data-input="n-title" data-id="${n.id}" autocomplete="off">
          ${UI.editor(n.html, { id: n.id, placeholder: 'Write freely. Type [[ to link another note; headings, lists and checklists are in the bar above.' })}
        </div>
        <aside class="note-side" id="nside">${side(n, projects)}</aside>
      </div></div>`;
  }
  function side(n, projects = M.projects(true)) {
    const rel = M.relatedNotes(n); const back = M.backlinks(n.id);
    return `<section class="card"><div class="stack-form">
        <div class="fld"><label for="ntype">Type</label><select id="ntype" data-change="n-field" data-id="${n.id}" data-k="noteType">${UI.opts(M.NOTE_TYPES, n.noteType)}</select></div>
        <div class="fld"><label for="nfold">Folder</label><select id="nfold" data-change="n-field" data-id="${n.id}" data-k="folderId"><option value="">Not in a folder</option>${folders().map((f) => `<option value="${f.id}" ${n.folderId === f.id ? 'selected' : ''}>${U.esc(M.folderPath(f.id).join(' › '))}</option>`).join('')}</select></div>
        <div class="fld"><label for="ntags">Tags <span class="hint">comma separated</span></label><input id="ntags" value="${U.esc((n.tags || []).join(', '))}" data-change="n-field" data-id="${n.id}" data-k="tags"></div>
        <div class="fld"><label for="ncat">Category</label><input id="ncat" value="${U.esc(n.category || '')}" data-change="n-field" data-id="${n.id}" data-k="category" list="ncats"><datalist id="ncats">${M.allCategories('note').map((c) => `<option value="${U.esc(c)}">`).join('')}</datalist></div>
      </div></section>
      <section class="card section"><div class="dr-sec"><h3>Projects</h3>
        ${projects.length ? `<div class="checks">${projects.map((p) => `<label class="check-line small"><input type="checkbox" data-act="n-proj" data-id="${n.id}" data-p="${p.id}" ${(n.projectIds || []).includes(p.id) ? 'checked' : ''}> ${U.esc(p.title)}</label>`).join('')}</div>` : '<p class="muted small" style="margin:0">No projects yet.</p>'}</div></section>
      <section class="card section"><div class="dr-sec"><h3>Links</h3>${UI.links(n)}</div><div class="dr-sec" style="margin-top:12px"><h3>Attachments</h3>${UI.attachments(n)}</div></section>
      <section class="card section"><div class="dr-sec"><h3>Related notes</h3>${rel.length ? `<ul class="mini">${rel.map((x) => `<li><a class="t" href="#open-${x.note.id}">${U.esc(M.displayTitle(x.note))}</a><span class="m">${U.esc(x.why)}</span></li>`).join('')}</ul>` : '<p class="muted small" style="margin:0">Notes that link here, share a tag or a project will appear here.</p>'}</div>
        ${back.length ? `<p class="small muted" style="margin:10px 0 0">${U.plural(back.length, 'note links', 'notes link')} here.</p>` : ''}</section>
      <p class="muted small">Created ${U.esc(U.fmtStamp(n.createdAt))}<br>Edited ${U.esc(U.fmtStamp(n.updatedAt))}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${n.archived ? '' : `<button class="btn sm" data-act="n-archive" data-id="${n.id}">${U.icon('archive')} Archive</button>`}${n.deleted ? '' : `<button class="btn sm ghost" data-act="n-trash" data-id="${n.id}">${U.icon('trash')} Delete</button>`}</div>`;
  }
  V.after = (main, arg) => {
    const n = arg && S.get(arg);
    if (!n || n.type !== 'note') { const q = document.getElementById('nq'); return; }
    const root = main.querySelector('.rte');
    const saved = () => { const el = document.getElementById('nsaved'); if (el) el.textContent = 'Saved'; };
    ed = UI.bindEditor(root, UI.guard((html) => { const cur = S.get(n.id); if (!cur || cur.html === html) { saved(); return; } S.put({ ...M.clone(cur), html }); saved(); }));
    ed.el.addEventListener('input', () => { const el = document.getElementById('nsaved'); if (el) el.textContent = 'Saving…'; });
    HQ.app.flushers.add(() => ed && ed.flush());
    if (!n.title && !U.htmlToText(n.html).trim()) setTimeout(() => document.getElementById('ntitle')?.focus(), 30);
  };
  /* While a note is open, store changes refresh only the side panel: the editor keeps its cursor and undo history. */
  V.soft = (arg) => {
    const n = arg && S.get(arg); if (!n || n.type !== 'note' || !ed || !document.getElementById('nside')) return false;
    const a = document.activeElement, sideEl = document.getElementById('nside');
    if (a && sideEl.contains(a) && a.matches('input:not([type=checkbox]),textarea')) return true;
    const fid = a && sideEl.contains(a) ? a.id : '';
    sideEl.innerHTML = side(n); if (fid) document.getElementById(fid)?.focus();
    const t = document.getElementById('ntitle'); if (t && document.activeElement !== t && t.value !== n.title) t.value = n.title;
    return true;
  };

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  A['n-scope'] = (el) => { st.scope = el.dataset.s; st.folder = el.dataset.f || ''; if (location.hash !== '#notes') history.replaceState(null, '', '#notes'); HQ.app.arg = ''; rr(); };
  A['n-q'] = U.debounce((el) => { st.q = el.value; rr(); }, 200);
  A['n-type'] = (el) => { st.type = el.value; rr(); };
  A['n-tag'] = (el) => { st.tag = el.value; rr(); };
  A['n-sort'] = (el) => { st.sort = el.value; rr(); };
  A['n-new'] = (el) => {
    const f = { folderId: st.scope === 'folder' ? st.folder : '', favorite: st.scope === 'fav' };
    if (el.dataset.project) f.projectIds = [el.dataset.project];
    const n = M.newNote(f); HQ.app.go('notes', n.id);
  };
  A['n-title'] = U.debounce((el) => { const cur = S.get(el.dataset.id); if (cur && cur.title !== el.value) S.put({ ...M.clone(cur), title: el.value }); }, 500);
  A['n-field'] = (el) => { const c = M.clone(S.get(el.dataset.id)); const k = el.dataset.k; c[k] = k === 'tags' ? U.parseTags(el.value) : el.value.trim(); S.put(c); };
  A['n-proj'] = (el) => { const c = M.clone(S.get(el.dataset.id)); const set = new Set(c.projectIds || []); el.checked ? set.add(el.dataset.p) : set.delete(el.dataset.p); c.projectIds = [...set]; S.put(c); };
  A['n-fav'] = (el) => { const c = M.clone(S.get(el.dataset.id)); c.favorite = !c.favorite; S.put(c); el.classList.toggle('on', c.favorite); el.setAttribute('aria-pressed', c.favorite); };
  A['n-archive'] = (el) => { const id = el.dataset.id; ed && ed.flush(); M.setArchived(id, true); HQ.app.go('notes'); UI.toast('Note archived', { undo: () => M.setArchived(id, false) }); };
  A['n-unarchive'] = (el) => { M.setArchived(el.dataset.id, false); HQ.app.render(true); UI.toast('Note restored'); };
  A['n-trash'] = (el) => { const id = el.dataset.id; ed && ed.flush(); M.trash(id); HQ.app.go('notes'); UI.toast('Note moved to Trash', { undo: () => M.restore(id) }); };
  A['n-restore'] = (el) => { M.restore(el.dataset.id); HQ.app.render(true); };
  A['n-folder-new'] = async (el) => {
    const v = await UI.form('New folder', [{ name: 'title', label: 'Name', required: true, autofocus: true }, { name: 'parentId', label: 'Inside', type: 'select', value: el.dataset.parent || (st.scope === 'folder' ? st.folder : ''), options: [['', 'Top level'], ...folders().map((f) => [f.id, M.folderPath(f.id).join(' › ')])] }], 'Create');
    if (!v) return; const f = S.put({ id: U.uid(), type: 'folder', title: v.title.trim(), parentId: v.parentId, tags: [] });
    st.scope = 'folder'; st.folder = f.id; rr();
  };
  A['n-folder-menu'] = async (el) => {
    const f = S.get(el.dataset.id); const desc = inFolderDeep(f.id);
    const choice = await new Promise((res) => UI.modal({ title: f.title, body: `<p class="muted small">${U.esc(M.folderPath(f.id).join(' › '))}</p>`, actions: [{ label: 'Delete folder', onClick: () => res('del') }, { label: 'New subfolder', onClick: () => res('sub') }, { label: 'Rename or move', kind: 'primary', onClick: () => res('edit') }], onClose: () => res(null) }));
    if (choice === 'sub') return A['n-folder-new']({ dataset: { parent: f.id } });
    if (choice === 'edit') {
      const v = await UI.form('Rename or move folder', [{ name: 'title', label: 'Name', value: f.title, required: true }, { name: 'parentId', label: 'Inside', type: 'select', value: f.parentId || '', options: [['', 'Top level'], ...folders().filter((x) => !desc.has(x.id)).map((x) => [x.id, M.folderPath(x.id).join(' › ')])] }]);
      if (v) S.put({ ...M.clone(f), title: v.title.trim(), parentId: v.parentId });
    }
    if (choice === 'del') {
      const notes = S.live('note').filter((n) => n.folderId === f.id); const subs = kidsOf(f.id);
      if (!(await UI.confirm('Delete folder?', `“${f.title}” will be removed. Its ${U.plural(notes.length, 'note')} and ${U.plural(subs.length, 'subfolder')} move up one level — nothing inside is deleted.`, 'Delete folder', true))) return;
      S.tx([...notes.map((n) => ({ ...M.clone(n), folderId: f.parentId || '' })), ...subs.map((s) => ({ ...M.clone(s), parentId: f.parentId || '' }))]);
      S.purge(f.id); if (st.folder === f.id) { st.scope = 'all'; st.folder = ''; }
      UI.toast('Folder removed; its contents moved up');
    }
  };
})();
