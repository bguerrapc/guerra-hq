/* Guerra HQ — Notes & knowledge base: folders, tags, favourites, rich text, internal links, related notes. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { scope: 'all', folder: '', tag: '', type: '', q: '', sort: 'updated', project: '', col: '', cat: '', since: '', more: false, at: '' };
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
    if (st.project) xs = xs.filter((n) => (n.projectIds || []).includes(st.project));
    if (st.col) xs = xs.filter((n) => (n.collections || []).includes(st.col));
    if (st.cat) xs = xs.filter((n) => n.category === st.cat);
    if (st.since) xs = xs.filter((n) => HQ.quest.dOf(n.createdAt) >= st.since);
    const qs = U.norm(st.q).split(/\s+/).filter(Boolean), rank = new Map();
    if (qs.length) xs = xs.filter((n) => { const t = U.norm(M.recordText(n)); if (!qs.every((w) => t.includes(w))) return false; const ti = U.norm(n.title), tg = U.norm((n.tags || []).join(' ')); rank.set(n.id, qs.reduce((s, w) => s + (ti.includes(w) ? 20 : 0) + (tg.includes(w) ? 8 : 0) + Math.min(6, t.split(w).length - 1), 0)); return true; });
    xs.sort(st.sort === 'best' && qs.length ? (a, b) => rank.get(b.id) - rank.get(a.id) || (a.updatedAt < b.updatedAt ? 1 : -1) : st.sort === 'title' ? (a, b) => M.displayTitle(a).localeCompare(M.displayTitle(b)) : st.sort === 'created' ? U.byKey('createdAt', -1) : U.byKey('updatedAt', -1));
    if (st.scope === 'recent') xs = xs.slice(0, 20);
    return xs;
  }
  const folderTree = (pid, depth = 0) => kidsOf(pid).map((f) => `<li><div class="ftree-row ${st.scope === 'folder' && st.folder === f.id ? 'on' : ''}" style="padding-left:${8 + depth * 14}px"><button class="ftree-a" data-act="n-scope" data-s="folder" data-f="${f.id}">${U.icon('folder')}<span>${U.esc(f.title)}</span><span class="muted">${S.live('note').filter((n) => n.folderId === f.id && !n.archived).length || ''}</span></button><button class="icon-btn sm" data-act="n-folder-menu" data-id="${f.id}" aria-label="Folder options for ${U.esc(f.title)}">${U.icon('more')}</button></div>${kidsOf(f.id).length ? `<ul>${folderTree(f.id, depth + 1)}</ul>` : ''}</li>`).join('');

  V.render = (arg) => {
    ed = null;
    const n = arg && S.get(arg);
    if (n && n.type === 'note') return page(n);
    if (arg === 'map') return map();
    if (n && n.type === 'folder') { st.scope = 'folder'; st.folder = n.id; }
    const xs = notesList(); const tags = [...new Set(S.live('note').flatMap((x) => x.tags || []))].sort();
    const scopeName = { all: 'All notes', fav: 'Favourites', recent: 'Recent', archived: 'Archived notes', unfiled: 'Not in a folder', folder: st.folder && S.get(st.folder) ? M.folderPath(st.folder).join(' › ') : 'Folder' }[st.scope];
    return `<header class="ph"><div><h1>Notes</h1><p>Your knowledge vault: ideas, sources, solutions and what you learned. Everything here is searchable, word for word.</p></div>
      <div class="ph-actions"><button class="btn" data-act="n-folder-new">${U.icon('folder')} New folder</button><button class="btn" data-act="n-source">${U.icon('link')} Save a source</button><button class="btn primary" data-act="n-new">${U.icon('plus')} New note</button></div></header>${tabs('')}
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
          <select data-change="n-sort" aria-label="Sort" style="width:auto">${UI.opts([['updated', 'Recently edited'], ['created', 'Newest'], ['title', 'Title A–Z'], ['best', 'Best match']], st.sort)}</select>
        </div>
        <details class="n-more" ${st.more || st.project || st.col || st.cat || st.since ? 'open' : ''}><summary class="small">More filters</summary><div class="filters"><label>Project <select data-change="n-f" data-k="project"><option value="">Any</option>${UI.opts(M.projects(true).map((p) => [p.id, M.displayTitle(p)]), st.project)}</select></label><label>Collection <select data-change="n-f" data-k="col"><option value="">Any</option>${UI.opts(M.noteCollections().map((c) => [c, c]), st.col)}</select></label><label>Category <select data-change="n-f" data-k="cat"><option value="">Any</option>${UI.opts(M.allCategories('note').map((c) => [c, c]), st.cat)}</select></label><label>Created since <input type="date" value="${U.esc(st.since)}" data-change="n-f" data-k="since"></label><button class="btn sm ghost" data-act="n-fx">Clear filters</button></div></details>
        ${xs.length ? `<ul class="ncards">${xs.map(card).join('')}</ul>` : UI.empty(st.scope === 'archived' ? 'No archived notes' : 'No notes here yet', 'Write something down. You can file it later.', `<button class="btn sm primary" data-act="n-new">${U.icon('plus')} New note</button>`)}
      </section>
    </div>`;
  };
  const tabs = (on) => `<div class="toolbar"><nav class="seg" aria-label="Notes views"><a class="${on ? '' : 'on'}" href="#notes">Entries</a><a class="${on === 'map' ? 'on' : ''}" href="#notes-map">Map</a></nav></div>`;
  const live = (id) => { const r = id && S.get(id); return r && !r.deleted ? r : null; };
  const SRC = [['author', 'Author'], ['year', 'Year'], ['venue', 'Journal, publisher or site'], ['doi', 'DOI or ISBN'], ['pages', 'Pages']];
  const ICON = { note: 'notes', project: 'projects', task: 'tasks', media: 'library', ref: 'link' };

  /* ---------- map: only relationships that were made on purpose ---------- */
  V.edges = () => { const out = [], seen = new Set(); const add = (a, b, why) => { if (!live(a) || !live(b) || a === b || live(a).archived || live(b).archived) return; const k = [a, b].sort().join('|'); if (!seen.has(k)) { seen.add(k); out.push([a, b, why]); } }; for (const n of S.live('note')) { M.noteLinks(n).forEach((x) => add(n.id, x, 'link in the text')); (n.projectIds || []).forEach((x) => add(n.id, x, 'project')); (n.taskIds || []).forEach((x) => add(n.id, x, 'task')); (n.refIds || []).forEach((x) => add(n.id, x, 'reference')); } return out; };
  function map() {
    const es = V.edges(), nb = new Map(); for (const [a, b, w] of es) { (nb.get(a) || nb.set(a, []).get(a)).push([b, w]); (nb.get(b) || nb.set(b, []).get(b)).push([a, w]); }
    const head = `<header class="ph"><div><h1>Notes</h1><p>How entries connect to each other, to projects, tasks and the Library. Only connections you made are drawn.</p></div></header>${tabs('map')}`;
    if (!es.length) return head + UI.empty('No connections yet', 'Link an entry to a project, a task or the Library from its side panel, or type [[ in a note to link another one.');
    const ids = [...nb.keys()].sort((a, b) => nb.get(b).length - nb.get(a).length); const c = nb.has(st.at) ? st.at : ids[0], near = nb.get(c).slice(0, 12), used = new Set([c, ...near.map((x) => x[0])]), W = 720, H = 480, pos = new Map([[c, [W / 2, H / 2]]]), lines = [];
    near.forEach(([id], i) => { const a = (2 * Math.PI * i) / near.length - Math.PI / 2; pos.set(id, [W / 2 + Math.cos(a) * 190, H / 2 + Math.sin(a) * 135]); lines.push([c, id]); });
    near.forEach(([id], i) => { const a = (2 * Math.PI * i) / near.length - Math.PI / 2, far = (nb.get(id) || []).filter(([x]) => !used.has(x)).slice(0, near.length > 8 ? 1 : 2); far.forEach(([x], j) => { used.add(x); const b = a + (j - (far.length - 1) / 2) * 0.3; pos.set(x, [W / 2 + Math.cos(b) * 315, H / 2 + Math.sin(b) * 212]); }); });
    for (const [a, b] of es) if (pos.has(a) && pos.has(b) && a !== c && b !== c) lines.push([a, b]); const t = (id) => M.displayTitle(live(id));
    return `${head}<div class="toolbar"><label class="in">Around <select data-change="n-at" aria-label="Centre of the map">${UI.opts(ids.map((id) => [id, `${t(id)} (${nb.get(id).length})`]), c)}</select></label><a class="btn sm" href="#open-${c}">Open “${U.esc(U.clip(t(c), 30))}”</a></div>
      <div class="cols"><div class="card n-map"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Connections of ${U.esc(t(c))}">${lines.map(([a, b]) => `<line x1="${pos.get(a)[0].toFixed(0)}" y1="${pos.get(a)[1].toFixed(0)}" x2="${pos.get(b)[0].toFixed(0)}" y2="${pos.get(b)[1].toFixed(0)}"/>`).join('')}${[...pos].map(([id, [x, y]]) => `<g class="nd ${id === c ? 'on' : ''}" transform="translate(${x.toFixed(0)},${y.toFixed(0)})" tabindex="0" role="button" data-act="n-node" data-enter="n-node" data-id="${id}" aria-label="${U.esc(`${M.typeLabel[live(id).type]}: ${t(id)}`)}"><title>${U.esc(t(id))}</title><circle r="${id === c ? 22 : 17}"/><svg x="-9" y="-9" width="18" height="18">${U.icon(ICON[live(id).type] || 'notes')}</svg><text y="${id === c ? 38 : 32}" text-anchor="middle">${U.esc(U.clip(t(id), 20))}</text></g>`).join('')}</svg><p class="muted small">Select a circle to put it in the centre.</p></div>
      <section class="card"><div class="card-h"><h2>As a list</h2></div><ul class="mini">${nb.get(c).map(([id, w]) => `<li>${U.icon(ICON[live(id).type] || 'notes')}<a class="t" href="#open-${id}">${U.esc(t(id))}</a><span class="m">${U.esc(w)}</span></li>`).join('')}</ul></section></div>`;
  }
  A['n-at'] = (el) => { st.at = el.value; HQ.app.render(true); }; A['n-node'] = (el) => { const id = el.dataset.id; if (st.at === id) { HQ.app.go('open', id); return; } st.at = id; HQ.app.render(true); };
  A['n-f'] = (el) => { st[el.dataset.k] = el.value; st.more = true; HQ.app.render(true); };
  A['n-fx'] = () => { Object.assign(st, { project: '', col: '', cat: '', since: '', tag: '', type: '', q: '', more: false }); HQ.app.render(true); };

  /* ---------- entries about a task, a Library item or a reference ---------- */
  const keyOf = (r) => (r.type === 'task' ? 'taskIds' : 'refIds');
  V.about = (r) => { const xs = S.live('note').filter((n) => (n[keyOf(r)] || []).includes(r.id)); return `<div class="dr-sec" style="margin-top:14px"><h3>Notes about this</h3>${xs.length ? `<ul class="mini">${xs.map((n) => `<li><a class="t" href="#open-${n.id}">${U.esc(M.displayTitle(n))}</a><span class="m">${U.esc(M.label(M.NOTE_TYPES, n.noteType))}</span></li>`).join('')}</ul>` : ''}<button class="btn sm ghost" data-act="n-about" data-id="${r.id}">${U.icon('plus')} Write a note</button></div>`; };
  A['n-about'] = (el) => { const r = S.get(el.dataset.id); const n = M.newNote({ title: `About ${M.displayTitle(r)}`, noteType: r.type === 'task' ? 'general' : 'reading', [keyOf(r)]: [r.id], projectIds: r.projectId ? [r.projectId] : [] }); HQ.app.go('notes', n.id); };

  /* ---------- save a source: one address or title is kept once, here or in the Library ---------- */
  const bare = (u) => String(u || '').toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, ''), doi = (s) => ((String(s || '').toLowerCase().match(/10\.\d{4,9}\/[^\s"<>]+/) || [''])[0]).replace(/[.,;)]+$/, '');
  V.sameSource = ({ url = '', title = '', doi: d = '' }, not = '') => { const u = bare(url), id = doi(d) || doi(url), ti = U.norm(title).trim(); const hit = (r) => r.id !== not && ((u && (r.links || []).some((l) => bare(l.url) === u)) || (u && r.link && bare(r.link) === u) || (u && r.url && bare(r.url) === u) || (id && (doi((r.source || {}).doi) === id || (r.links || []).some((l) => doi(l.url) === id))) || (ti.length > 8 && U.norm(r.title).trim() === ti)); return [...S.live('note'), ...S.live('media'), ...S.live('ref')].find(hit) || null; };
  A['n-source'] = async () => {
    const v = await UI.form('Save a source', [{ name: 'title', label: 'Title', required: true, autofocus: true }, { name: 'noteType', label: 'Type', type: 'select', value: 'paper', options: M.NOTE_TYPES.filter(([k]) => ['paper', 'reference', 'excerpt', 'reading', 'tutorial', 'technical'].includes(k)) }, { name: 'url', label: 'Address', hint: 'optional', placeholder: 'https://…' }, { name: 'author', label: 'Author', hint: 'optional' }, { name: 'year', label: 'Year', hint: 'optional' }, { name: 'doi', label: 'DOI or ISBN', hint: 'optional' }, { name: 'projectId', label: 'Project', type: 'select', options: [['', 'None'], ...M.projects(true).map((p) => [p.id, M.displayTitle(p)])] }, { name: 'tags', label: 'Tags', hint: 'comma separated' }], 'Save'); if (!v) return;
    const url = v.url.trim() ? U.safeUrl(v.url.trim()) : ''; if (v.url.trim() && !url) throw new HQ.ValidationError('That does not look like a web address. Start it with https://');
    const same = V.sameSource({ url, title: v.title, doi: v.doi }); let ref = [];
    if (same) { const lib = same.type !== 'note'; const pick = await new Promise((res) => { let out = null; UI.modal({ title: 'You already have this', body: `<p>“${U.esc(M.displayTitle(same))}” is ${lib ? `in ${same.type === 'media' ? 'the Library' : 'your references'}` : 'already in Notes'}.</p>`, actions: [{ label: 'Save a separate entry', onClick: () => { out = 'new'; } }, ...(lib ? [{ label: 'Write an entry linked to it', onClick: () => { out = 'link'; } }] : []), { label: 'Open it', kind: 'primary', onClick: () => { out = 'open'; } }], onClose: () => res(out) }); }); if (!pick) return; if (pick === 'open') { location.hash = 'open-' + same.id; return; } if (pick === 'link') ref = [same.id]; }
    const source = {}; for (const k of ['author', 'year', 'doi']) if (v[k].trim()) source[k] = v[k].trim();
    const n = M.newNote({ title: v.title.trim(), noteType: v.noteType, links: url ? [{ url, title: '' }] : [], source, refIds: ref, projectIds: v.projectId ? [v.projectId] : [], tags: U.parseTags(v.tags) }); HQ.app.go('notes', n.id);
  };

  /* ---------- connections in the side panel ---------- */
  function conn(n) {
    const row = (k, id) => { const r = live(id); return r ? `<li>${U.icon(ICON[r.type] || 'link')}<a class="t" href="#open-${id}">${U.esc(M.displayTitle(r))}</a><button class="icon-btn sm" data-act="n-un" data-id="${n.id}" data-k="${k}" data-r="${id}" aria-label="Remove this connection">${U.icon('x')}</button></li>` : ''; };
    return `<section class="card section"><div class="dr-sec"><h3>Tasks and resources</h3>${(n.taskIds || []).length || (n.refIds || []).length ? `<ul class="mini">${(n.taskIds || []).map((x) => row('taskIds', x)).join('')}${(n.refIds || []).map((x) => row('refIds', x)).join('')}</ul>` : '<p class="muted small" style="margin:0">None yet.</p>'}<div class="chips" style="margin-top:8px"><button class="btn sm ghost" data-act="n-ln" data-id="${n.id}" data-k="taskIds">${U.icon('tasks')} Task</button><button class="btn sm ghost" data-act="n-ln" data-id="${n.id}" data-k="refIds">${U.icon('library')} Library or reference</button></div></div></section>
      <section class="card section"><div class="dr-sec"><h3>Collections</h3><div class="chips">${M.noteCollections().map((c) => { const on = (n.collections || []).includes(c); return `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-act="n-col" data-id="${n.id}" data-c="${U.esc(c)}">${U.esc(c)}</button>`; }).join('')}<button class="chip" data-act="n-col-new" data-id="${n.id}">${U.icon('plus')} New</button></div></div>
      <details class="dr-more" ${Object.values(n.source || {}).some(Boolean) || ['paper', 'excerpt', 'reference'].includes(n.noteType) ? 'open' : ''}><summary>Source</summary><div class="stack-form">${SRC.map(([k, l]) => `<div class="fld"><label for="ns-${k}">${l}</label><input id="ns-${k}" value="${U.esc((n.source || {})[k] || '')}" data-change="n-src" data-id="${n.id}" data-k="${k}"></div>`).join('')}<div class="fld"><label for="ns-date">Date of the entry <span class="hint">if it differs from when it was written</span></label><input type="date" id="ns-date" value="${U.esc(n.date || '')}" data-change="n-field" data-id="${n.id}" data-k="date"></div></div></details></section>`;
  }
  const up = (id, f) => { const c = M.clone(S.get(id)); f(c); S.put(c); };
  A['n-src'] = (el) => up(el.dataset.id, (c) => { c.source = { ...(c.source || {}), [el.dataset.k]: el.value.trim() }; });
  A['n-un'] = (el) => { const old = M.clone(S.get(el.dataset.id)); up(el.dataset.id, (c) => { c[el.dataset.k] = c[el.dataset.k].filter((x) => x !== el.dataset.r); }); UI.toast('Connection removed.', { undo: () => up(old.id, (c) => { c[el.dataset.k] = old[el.dataset.k]; }) }); };
  A['n-ln'] = async (el) => {
    const { id, k } = el.dataset, n = S.get(id), had = new Set(n[k] || []), xs = (k === 'taskIds' ? M.tasks().sort(M.taskSort) : [...S.live('media'), ...S.live('ref')]).filter((r) => !had.has(r.id)).map((r) => [r.id, M.displayTitle(r)]); if (!xs.length) throw new HQ.ValidationError(k === 'taskIds' ? 'There is no other task to connect.' : 'The Library and your references have nothing else to connect.');
    const pick = await new Promise((res) => { let out = null; const list = (q) => xs.filter(([, t]) => U.norm(t).includes(U.norm(q))).slice(0, 30).map(([i, t]) => `<li><button class="linkish t" data-pick="${i}">${U.esc(t)}</button></li>`).join('') || '<li class="muted small">Nothing found.</li>'; UI.modal({ title: k === 'taskIds' ? 'Connect a task' : 'Connect a resource', body: `<input type="search" id="nlq" placeholder="Search" aria-label="Search"><ul class="mini pick" id="nll">${list('')}</ul>`, actions: [{ label: 'Cancel' }], onOpen: (root, close) => { const q = root.querySelector('#nlq'), l = root.querySelector('#nll'); q.focus(); q.oninput = () => { l.innerHTML = list(q.value); }; l.onclick = (e) => { const b = e.target.closest('[data-pick]'); if (b) { out = b.dataset.pick; close(); } }; }, onClose: () => res(out) }); });
    if (pick) up(id, (c) => { c[k] = [...(c[k] || []), pick]; });
  };
  A['n-col'] = (el) => up(el.dataset.id, (c) => { const x = el.dataset.c, xs = c.collections || []; c.collections = xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]; });
  A['n-col-new'] = async (el) => { const v = await UI.form('New collection', [{ name: 'n', label: 'Name', required: true, autofocus: true }], 'Add'); if (!v) return; const c = M.addToList('noteCols', v.n, M.noteCollections()); up(el.dataset.id, (x) => { x.collections = [...new Set([...(x.collections || []), c])]; }); };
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
      ${conn(n)}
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
