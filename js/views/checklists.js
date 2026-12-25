/* Guerra HQ — Checklists & procedures: reusable templates, independent runs, Take/Return/Consumable/Action/Reminder items. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { tab: 'start', ctx: '', kind: '' };
  const V = (HQ.views.checklists = { title: 'Checklists' });
  const KIND_HELP = { take: 'Bring it with you', return: 'Must come back', consumable: 'May get used up', action: 'Something to do', reminder: 'Do not forget' };
  const kindBadge = (k) => `<span class="kind kind-${k}" title="${U.esc(KIND_HELP[k] || '')}">${U.esc(M.label(M.ITEM_KINDS, k))}</span>`;
  const contexts = () => { const s = new Set(); for (const t of S.live('cltpl')) { const c = t.context || {}; if (c.location) s.add('📍' + c.location); if (c.activity) s.add(c.activity); } return [...s]; };
  const ctxLabel = (c = {}) => [c.location && `at ${c.location}`, c.activity, c.situation, (c.weekdays || []).length ? (c.weekdays || []).map((d) => U.WD[d]).join(', ') : '', c.projectId && S.get(c.projectId) ? `project ${M.displayTitle(S.get(c.projectId))}` : ''].filter(Boolean).join(' · ');

  V.render = (arg) => {
    const r = arg && S.get(arg);
    if (r && r.type === 'cltpl') return tplPage(r);
    if (r && r.type === 'clrun') return runPage(r);
    if (['start', 'templates', 'runs', 'history'].includes(arg)) st.tab = arg;
    const tpls = S.live('cltpl').filter((t) => !t.archived).sort((a, b) => a.title.localeCompare(b.title));
    const runs = S.live('clrun').filter((x) => !x.archived);
    const openRuns = runs.filter((x) => x.status === 'open').sort(U.byKey('startedAt', -1));
    const doneRuns = runs.filter((x) => x.status === 'completed').sort(U.byKey('completedAt', -1));
    return `<header class="ph"><div><h1>Checklists</h1><p>What to take, prepare, do and bring back — so your head does not have to hold it.</p></div>
      <div class="ph-actions"><button class="btn primary" data-act="cl-new">${U.icon('plus')} New checklist template</button></div></header>
    <div class="toolbar"><div class="seg" role="tablist">${[['start', 'Where are you going?'], ['runs', `In progress (${openRuns.length})`], ['templates', `Templates (${tpls.length})`], ['history', 'Past runs']].map(([k, l]) => `<button role="tab" class="${st.tab === k ? 'on' : ''}" aria-selected="${st.tab === k}" data-act="cl-tab" data-t="${k}">${l}</button>`).join('')}</div></div>
    ${st.tab === 'start' ? startTab(tpls, openRuns) : st.tab === 'runs' ? runList(openRuns, 'Nothing in progress', 'Start a checklist from a template when you prepare to go somewhere.') : st.tab === 'history' ? runList(doneRuns, 'No completed runs yet', 'Completed checklists are kept here for review.') : tplList(tpls)}`;
  };
  function startTab(tpls, openRuns) {
    const sugg = M.suggestTemplates();
    const ctxs = contexts();
    const match = st.ctx ? tpls.filter((t) => { const c = t.context || {}; return '📍' + c.location === st.ctx || c.activity === st.ctx; }) : [];
    return `${openRuns.length ? `<section class="card" style="margin-bottom:18px"><div class="card-h"><h2>Continue</h2></div>${runList(openRuns.slice(0, 4))}</section>` : ''}
    ${ctxs.length ? `<h3 class="group-h">Choose a place or activity</h3><div class="chips" style="margin-bottom:14px">${ctxs.map((c) => `<button class="chip ${st.ctx === c ? 'on' : ''}" aria-pressed="${st.ctx === c}" data-act="cl-ctx" data-c="${U.esc(c)}">${U.esc(c.replace('📍', ''))}${c.startsWith('📍') ? ' ' + U.icon('pin') : ''}</button>`).join('')}</div>` : ''}
    ${st.ctx ? (match.length ? `<div class="tgrid">${match.map(tcard).join('')}</div>` : UI.empty('No template for this yet', '')) : ''}
    ${sugg.length && !st.ctx ? `<h3 class="group-h">Usually on ${U.WDL[new Date().getDay()]}</h3><div class="tgrid">${sugg.map(tcard).join('')}</div>` : ''}
    ${!st.ctx ? `<h3 class="group-h">All templates</h3>${tpls.length ? `<div class="tgrid">${tpls.map(tcard).join('')}</div>` : UI.empty('No checklist templates yet', 'Create one for a place you go often, like campus or the lab. Each time you go, start a fresh copy.', `<button class="btn sm primary" data-act="cl-new">${U.icon('plus')} New template</button> <button class="btn sm" data-act="cl-starters">Add starter checklists</button>`)}` : ''}`;
  }
  const tcard = (t) => { const counts = {}; (t.items || []).forEach((i) => (counts[i.kind] = (counts[i.kind] || 0) + 1));
    return `<article class="tcard"><a href="#open-${t.id}" class="tcard-a"><b>${U.esc(t.title)}</b><span class="muted small">${U.esc(ctxLabel(t.context) || t.category || '')}</span>
      <span class="kinds">${M.ITEM_KINDS.filter(([k]) => counts[k]).map(([k, l]) => `<span class="kind kind-${k}">${counts[k]} ${l}</span>`).join('')}</span></a>
      <button class="btn sm primary" data-act="cl-activate" data-id="${t.id}">${U.icon('play')} Start</button></article>`; };
  const tplList = (tpls) => (tpls.length ? `<div class="tgrid">${tpls.map(tcard).join('')}</div>` : UI.empty('No templates yet', 'A template is the master list. Starting it creates an independent copy, so the template never changes.'));
  const runList = (xs, et, ed) => (xs.length ? `<ul class="mini">${xs.map((r) => { const p = M.runProgress(r); return `<li style="align-items:center"><a class="t" href="#open-${r.id}">${U.esc(r.title)}</a><span class="m">${U.esc(r.status === 'completed' ? 'done ' + U.ago(r.completedAt) : 'started ' + U.ago(r.startedAt))}</span><span class="prog" style="width:90px"><i style="width:${p.pct}%"></i></span><span class="m">${p.d}/${p.n}</span></li>`; }).join('')}</ul>` : et ? UI.empty(et, ed) : '');

  /* ---------- template editor ---------- */
  function tplPage(t) {
    const c = t.context || {}; const groups = t.groups || [];
    const runs = S.live('clrun').filter((r) => r.templateId === t.id).sort(U.byKey('startedAt', -1));
    const itemRow = (i, idx) => `<li class="cl-edit">
      <span class="ord"><button class="icon-btn sm" data-act="cl-t-move" data-id="${t.id}" data-i="${i.id}" data-d="-1" aria-label="Move up" ${idx === 0 ? 'disabled' : ''}>${U.icon('up')}</button><button class="icon-btn sm" data-act="cl-t-move" data-id="${t.id}" data-i="${i.id}" data-d="1" aria-label="Move down">${U.icon('down')}</button></span>
      <input value="${U.esc(i.text)}" aria-label="Item" data-change="cl-t-item" data-id="${t.id}" data-i="${i.id}" data-k="text">
      <select aria-label="Item type" data-change="cl-t-item" data-id="${t.id}" data-i="${i.id}" data-k="kind">${UI.opts(M.ITEM_KINDS, i.kind)}</select>
      ${groups.length ? `<select aria-label="Group" data-change="cl-t-item" data-id="${t.id}" data-i="${i.id}" data-k="groupId"><option value="">No group</option>${groups.map((g) => `<option value="${g.id}" ${i.groupId === g.id ? 'selected' : ''}>${U.esc(g.name)}</option>`).join('')}</select>` : ''}
      <input value="${U.esc(i.note || '')}" placeholder="Note" aria-label="Item note" data-change="cl-t-item" data-id="${t.id}" data-i="${i.id}" data-k="note" class="cl-note">
      <button class="icon-btn sm" data-act="cl-t-del" data-id="${t.id}" data-i="${i.id}" aria-label="Remove item">${U.icon('x')}</button></li>`;
    return `<div class="toolbar"><a class="btn sm ghost" href="#checklists-templates">${U.icon('left')} Templates</a><span class="grow"></span><button class="btn primary" data-act="cl-activate" data-id="${t.id}">${U.icon('play')} Start this checklist</button></div>
    <p class="muted small">This is the template. Starting it makes a separate copy each time; ticking items in a copy never changes this list.</p>
    <label class="sr" for="clT">Name</label><input id="clT" class="note-title" value="${U.esc(t.title)}" data-change="cl-t-field" data-id="${t.id}" data-k="title">
    <div class="cols"><div>
      <section class="card"><div class="card-h"><h2>Items <span class="muted small">${t.items.length}</span></h2></div>
        <ul class="cl-list">${t.items.map(itemRow).join('')}</ul>
        <form class="cl-add" data-submit="cl-t-add" data-id="${t.id}"><input name="text" placeholder="Add an item, e.g. Laptop charger" aria-label="New item" id="clAdd" autocomplete="off"><select name="kind" aria-label="Type" id="clAddK">${UI.opts(M.ITEM_KINDS, st.kind || 'take')}</select>${groups.length ? `<select name="groupId" aria-label="Group">${UI.opts([['', 'No group'], ...groups.map((g) => [g.id, g.name])], '')}</select>` : ''}<button class="btn" type="submit">Add</button></form>
        <p class="muted small">${M.ITEM_KINDS.map(([k]) => `${kindBadge(k)} ${U.esc(KIND_HELP[k])}`).join(' &nbsp; ')}</p></section>
      <section class="card section"><div class="card-h"><h2>Groups</h2></div>
        ${groups.length ? `<ul class="mini">${groups.map((g) => `<li><input value="${U.esc(g.name)}" aria-label="Group name" data-change="cl-t-group" data-id="${t.id}" data-g="${g.id}"><button class="icon-btn sm" data-act="cl-t-group-del" data-id="${t.id}" data-g="${g.id}" aria-label="Remove group">${U.icon('x')}</button></li>`).join('')}</ul>` : '<p class="muted small">Optional: group items, e.g. “Bag”, “Desk”, “Before leaving”.</p>'}
        <form class="quick-add" data-submit="cl-t-group-add" data-id="${t.id}" style="margin-top:8px"><input name="g" placeholder="New group" aria-label="New group"><button class="btn sm" type="submit">Add group</button></form></section>
    </div><div>
      <section class="card"><div class="stack-form">
        <div class="fld"><label for="clD">Description</label><textarea id="clD" rows="2" data-change="cl-t-field" data-id="${t.id}" data-k="body">${U.esc(t.body || '')}</textarea></div>
        <div class="fld"><label for="clI">Instructions</label><textarea id="clI" rows="3" placeholder="Steps or reminders shown at the top of every run" data-change="cl-t-field" data-id="${t.id}" data-k="instructions">${U.esc(t.instructions || '')}</textarea></div>
        <div class="fld"><label for="clC">Category</label><input id="clC" value="${U.esc(t.category || '')}" data-change="cl-t-field" data-id="${t.id}" data-k="category" list="clcats"><datalist id="clcats">${M.allCategories('cltpl').map((x) => `<option value="${U.esc(x)}">`).join('')}</datalist></div>
      </div></section>
      <section class="card section"><div class="card-h"><h2>${U.icon('pin')} When to use it</h2></div><div class="stack-form">
        <div class="fld"><label for="clL">Location</label><input id="clL" value="${U.esc(c.location || '')}" placeholder="e.g. Campus, Lab 3" data-change="cl-t-ctx" data-id="${t.id}" data-k="location"></div>
        <div class="fld"><label for="clA">Activity</label><input id="clA" value="${U.esc(c.activity || '')}" placeholder="e.g. Teaching, Lab work" data-change="cl-t-ctx" data-id="${t.id}" data-k="activity"></div>
        <div class="fld"><label for="clS">Situation or appointment</label><input id="clS" value="${U.esc(c.situation || '')}" placeholder="e.g. Doctor visit, Returning home" data-change="cl-t-ctx" data-id="${t.id}" data-k="situation"></div>
        <fieldset class="fld" style="border:0;padding:0;margin:0"><legend class="small" style="font-weight:600;color:var(--ink2)">Days of the week</legend><div class="chips">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="chip ${(c.weekdays || []).map(Number).includes(d) ? 'on' : ''}"><input type="checkbox" class="sr" data-act="cl-t-wd" data-id="${t.id}" data-d="${d}" ${(c.weekdays || []).map(Number).includes(d) ? 'checked' : ''}>${U.WD[d]}</label>`).join('')}</div></fieldset>
        <div class="fld"><label for="clP">Project</label><select id="clP" data-change="cl-t-ctx" data-id="${t.id}" data-k="projectId"><option value="">None</option>${M.projects().map((p) => `<option value="${p.id}" ${c.projectId === p.id ? 'selected' : ''}>${U.esc(p.title)}</option>`).join('')}</select></div>
      </div></section>
      <section class="card section"><div class="card-h"><h2>Previous runs</h2></div>${runList(runs.slice(0, 10), 'Not used yet', 'Each time you start this checklist, the run is recorded here.')}</section>
      <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn sm" data-act="cl-dup" data-id="${t.id}">${U.icon('copy')} Duplicate</button><button class="btn sm" data-act="cl-arch" data-id="${t.id}">${U.icon('archive')} Archive</button><button class="btn sm ghost" data-act="cl-trash" data-id="${t.id}">${U.icon('trash')} Delete</button></div>
    </div></div>`;
  }

  /* ---------- run (an independent instance) ---------- */
  function runPage(r) {
    const p = M.runProgress(r); const done = r.status === 'completed';
    const kinds = new Set(r.items.map((i) => i.kind));
    const visible = r.items.filter((i) => !st.kind || i.kind === st.kind);
    const groups = [{ id: '', name: '' }, ...(r.groups || [])];
    const tpl = r.templateId && S.get(r.templateId);
    const row = (i) => { const idx = r.items.indexOf(i); return `<li class="cl-item ${i.checked ? 'done' : ''}">
      <input type="checkbox" class="cbx" id="ci-${i.id}" data-act="cl-r-check" data-id="${r.id}" data-i="${i.id}" ${i.checked ? 'checked' : ''} ${done ? 'disabled' : ''}>
      <label for="ci-${i.id}" class="cl-text">${U.esc(i.text)}${i.note ? `<span class="muted small"> — ${U.esc(i.note)}</span>` : ''}</label>
      ${kindBadge(i.kind)}${i.temp ? '<span class="tag">just this time</span>' : ''}
      ${done ? '' : `<span class="ord"><button class="icon-btn sm" data-act="cl-r-move" data-id="${r.id}" data-i="${i.id}" data-d="-1" aria-label="Move up" ${idx === 0 ? 'disabled' : ''}>${U.icon('up')}</button><button class="icon-btn sm" data-act="cl-r-move" data-id="${r.id}" data-i="${i.id}" data-d="1" aria-label="Move down">${U.icon('down')}</button>${i.temp ? `<button class="icon-btn sm" data-act="cl-r-del" data-id="${r.id}" data-i="${i.id}" aria-label="Remove temporary item">${U.icon('x')}</button>` : ''}</span>`}</li>`; };
    const ret = r.items.filter((i) => i.kind === 'return' || i.kind === 'take');
    return `<div class="toolbar"><a class="btn sm ghost" href="#checklists">${U.icon('left')} Checklists</a><span class="muted small grow">${tpl ? `From template <a href="#open-${tpl.id}">${U.esc(tpl.title)}</a>` : 'Template no longer exists — this run is complete on its own'}</span></div>
    <header class="ph"><div><h1>${U.esc(r.title)}</h1><p>${done ? `Completed ${U.esc(U.fmtStamp(r.completedAt))}` : `Started ${U.esc(U.fmtStamp(r.startedAt))}`}${ctxLabel(r.context) ? ' · ' + U.esc(ctxLabel(r.context)) : ''}</p></div>
      <div class="ph-actions">${done ? `<button class="btn" data-act="cl-r-reopen" data-id="${r.id}">${U.icon('undo')} Reopen</button>` : `<button class="btn primary" data-act="cl-r-complete" data-id="${r.id}">${U.icon('check')} Complete checklist</button>`}</div></header>
    <div class="run-prog"><span class="prog"><i style="width:${p.pct}%"></i></span><b>${p.d} of ${p.n}</b></div>
    ${r.instructions ? `<div class="card" style="margin:14px 0;white-space:pre-wrap">${U.esc(r.instructions)}</div>` : ''}
    <div class="cols"><div>
      ${kinds.size > 1 ? `<div class="chips" style="margin:12px 0"><button class="chip ${!st.kind ? 'on' : ''}" data-act="cl-kind" data-k="">All</button>${M.ITEM_KINDS.filter(([k]) => kinds.has(k)).map(([k, l]) => `<button class="chip ${st.kind === k ? 'on' : ''}" data-act="cl-kind" data-k="${k}">${l}</button>`).join('')}</div>` : ''}
      ${groups.map((g) => { const xs = visible.filter((i) => (i.groupId || '') === g.id); return xs.length ? `${g.name ? `<h3 class="group-h">${U.esc(g.name)}</h3>` : ''}<ul class="cl-run">${xs.map(row).join('')}</ul>` : ''; }).join('') || UI.empty('No items', 'Add one below.')}
      ${done ? '' : `<form class="cl-add" data-submit="cl-r-add" data-id="${r.id}"><input name="text" placeholder="Add an item just for this time" aria-label="Temporary item" id="crAdd" autocomplete="off"><select name="kind" aria-label="Type">${UI.opts(M.ITEM_KINDS, 'take')}</select><button class="btn" type="submit">Add</button></form>`}
    </div><div>
      ${ret.some((i) => i.kind === 'return') ? `<section class="card"><div class="card-h"><h2>${U.icon('undo')} Bring back</h2></div><ul class="mini">${r.items.filter((i) => i.kind === 'return').map((i) => `<li><span class="t">${U.esc(i.text)}</span><label class="check-line small"><input type="checkbox" data-act="cl-r-returned" data-id="${r.id}" data-i="${i.id}" ${i.returned ? 'checked' : ''}> back</label></li>`).join('')}</ul></section>` : ''}
      <section class="card section"><div class="fld"><label for="crN">Notes for this run</label><textarea id="crN" rows="4" data-change="cl-r-notes" data-id="${r.id}" placeholder="Anything to remember about this trip">${U.esc(r.notes || '')}</textarea></div></section>
      <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn sm" data-act="cl-arch" data-id="${r.id}">${U.icon('archive')} Archive run</button><button class="btn sm ghost" data-act="cl-trash" data-id="${r.id}">${U.icon('trash')} Delete run</button></div>
    </div></div>`;
  }

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  const tplEdit = (id, fn, logText) => { const t = M.clone(S.get(id)); fn(t); S.put(t); };
  A['cl-tab'] = (el) => { st.tab = el.dataset.t; history.replaceState(null, '', '#checklists-' + st.tab); rr(); };
  A['cl-ctx'] = (el) => { st.ctx = st.ctx === el.dataset.c ? '' : el.dataset.c; rr(); };
  A['cl-kind'] = (el) => { st.kind = el.dataset.k; rr(); };
  A['cl-new'] = async () => {
    const v = await UI.form('New checklist template', [{ name: 'title', label: 'Name', required: true, autofocus: true, placeholder: 'e.g. Going to campus' }, { name: 'location', label: 'Location', hint: 'optional' }, { name: 'activity', label: 'Activity', hint: 'optional' }], 'Create');
    if (!v) return; const t = M.newTemplate({ title: v.title.trim(), context: { location: v.location.trim(), activity: v.activity.trim(), weekdays: [], projectId: '', situation: '' } });
    HQ.app.go('checklists', t.id); setTimeout(() => document.getElementById('clAdd')?.focus(), 60);
  };
  A['cl-activate'] = (el) => {
    if (el.dataset.ev) { const ex = S.live('clrun').find((x) => x.eventId === el.dataset.ev && x.eventDate === el.dataset.date); if (ex) { HQ.app.go('checklists', ex.id); return; } }
    const ev = el.dataset.ev && S.get(el.dataset.ev);
    const r = M.activate(el.dataset.id, ev ? { eventId: ev.id, eventDate: el.dataset.date, title: `${S.get(el.dataset.id).title} · ${ev.title}` } : {}); st.kind = ''; HQ.app.go('checklists', r.id); UI.toast(`Started a fresh copy of “${r.title}”`); };
  A['cl-t-field'] = (el) => { const v = el.value.trim(); if (el.dataset.k === 'title' && !v) { el.value = S.get(el.dataset.id).title; throw new HQ.ValidationError('A checklist needs a name.'); } tplEdit(el.dataset.id, (t) => (t[el.dataset.k] = v)); };
  A['cl-t-ctx'] = (el) => tplEdit(el.dataset.id, (t) => (t.context = { ...(t.context || {}), [el.dataset.k]: el.value.trim() }));
  A['cl-t-wd'] = (el) => tplEdit(el.dataset.id, (t) => { const s = new Set((t.context?.weekdays || []).map(Number)); el.checked ? s.add(+el.dataset.d) : s.delete(+el.dataset.d); t.context = { ...(t.context || {}), weekdays: [...s] }; });
  A['cl-t-add'] = (el) => {
    const text = el.elements.text.value.trim(); if (!text) throw new HQ.ValidationError('Type the item first.');
    st.kind = el.elements.kind.value;
    tplEdit(el.dataset.id, (t) => t.items.push({ id: U.uid(), text, kind: el.elements.kind.value, groupId: el.elements.groupId ? el.elements.groupId.value : '', note: '' }));
    setTimeout(() => document.getElementById('clAdd')?.focus(), 30);
  };
  A['cl-t-item'] = (el) => { const v = el.value.trim(); if (el.dataset.k === 'text' && !v) { el.value = S.get(el.dataset.id).items.find((i) => i.id === el.dataset.i).text; throw new HQ.ValidationError('An item cannot be empty. Use × to remove it.'); } tplEdit(el.dataset.id, (t) => (t.items.find((i) => i.id === el.dataset.i)[el.dataset.k] = v)); };
  A['cl-t-del'] = (el) => { const before = M.clone(S.get(el.dataset.id)); tplEdit(el.dataset.id, (t) => (t.items = t.items.filter((i) => i.id !== el.dataset.i))); UI.toast('Item removed', { undo: () => S.put(before) }); };
  const move = (arr, id, d) => { const i = arr.findIndex((x) => x.id === id), j = i + d; if (i < 0 || j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };
  A['cl-t-move'] = (el) => tplEdit(el.dataset.id, (t) => move(t.items, el.dataset.i, +el.dataset.d));
  A['cl-t-group-add'] = (el) => { const g = el.elements.g.value.trim(); if (!g) throw new HQ.ValidationError('Name the group first.'); tplEdit(el.dataset.id, (t) => (t.groups = [...(t.groups || []), { id: U.uid(), name: g }])); };
  A['cl-t-group'] = (el) => { const v = el.value.trim(); if (!v) throw new HQ.ValidationError('A group needs a name.'); tplEdit(el.dataset.id, (t) => (t.groups.find((g) => g.id === el.dataset.g).name = v)); };
  A['cl-t-group-del'] = (el) => tplEdit(el.dataset.id, (t) => { t.groups = t.groups.filter((g) => g.id !== el.dataset.g); t.items.forEach((i) => { if (i.groupId === el.dataset.g) i.groupId = ''; }); });
  A['cl-dup'] = (el) => { const t = M.clone(S.get(el.dataset.id)); const n = M.newTemplate({ ...t, id: U.uid(), title: t.title + ' (copy)', items: t.items.map((i) => ({ ...i, id: U.uid() })), createdAt: '' }); HQ.app.go('checklists', n.id); };
  A['cl-arch'] = (el) => { const id = el.dataset.id; M.setArchived(id, true); HQ.app.go('checklists'); UI.toast('Archived', { undo: () => M.setArchived(id, false) }); };
  A['cl-trash'] = (el) => { const id = el.dataset.id; M.trash(id); HQ.app.go('checklists'); UI.toast('Moved to Trash', { undo: () => M.restore(id) }); };
  /* Starter templates: ordinary, editable templates — delete or change anything. */
  const STARTERS = [
    ['Going to campus', { location: 'Campus', activity: 'Teaching' }, [1, 2, 3, 4, 5], 'Check the room and the bus time before leaving.', [['Laptop', 'take'], ['Laptop charger', 'take'], ['HDMI / USB-C adapter', 'take'], ['Notebook and pens', 'take'], ['University ID', 'take'], ['Water bottle', 'take'], ['Office and lab keys', 'return'], ['Borrowed books', 'return'], ['Whiteboard markers', 'consumable'], ['Upload class material', 'action'], ['Confirm room booking', 'reminder']]],
    ['Going to teach', { location: 'University', activity: 'Teaching' }, [], '', [['Laptop', 'take'], ['Charger', 'take'], ['Adapter for the projector', 'take'], ['Attendance list', 'take'], ['Badge', 'take'], ['Keys to the lab cabinet', 'return'], ['Markers', 'consumable'], ['Post grades or notes after class', 'action'], ['Check messages from students', 'reminder']]],
    ['Preparing a class', { activity: 'Teaching' }, [], 'Do this the day before.', [['Review the plan for the session', 'action'], ['Update the slides', 'action'], ['Prepare exercises or handouts', 'action'], ['Test demos and links', 'action'], ['Printed copies', 'take'], ['Pen drive with backup of slides', 'take'], ['Print paper / toner', 'consumable'], ['Announce material to students', 'reminder']]],
    ['Going to the laboratory', { location: 'Lab', activity: 'Lab work' }, [], 'Write down which equipment you take out.', [['Lab notebook', 'take'], ['Laptop and charger', 'take'], ['Safety glasses', 'take'], ['Measuring equipment', 'return'], ['Borrowed components', 'return'], ['Lab keys', 'return'], ['Batteries', 'consumable'], ['Components and wires', 'consumable'], ['Check the equipment before using', 'action'], ['Turn everything off and lock up', 'action'], ['Book the next lab slot', 'reminder']]],
    ['Working outside home', { activity: 'Remote work' }, [], '', [['Laptop', 'take'], ['Charger and power bank', 'take'], ['Headphones', 'take'], ['Phone charger', 'take'], ['Snack and water', 'consumable'], ['Download files needed offline', 'action'], ['Note the Wi-Fi details', 'reminder']]],
    ['Returning home', { situation: 'Returning home' }, [], 'Before you leave, look around once.', [['Laptop and charger', 'return'], ['Keys and wallet', 'return'], ['Phone', 'return'], ['Return borrowed keys or equipment', 'action'], ['Turn off equipment and lights', 'action'], ['Note what to bring next time', 'reminder']]],
    ['Preparing for an appointment', { situation: 'Appointment' }, [], '', [['ID document', 'take'], ['Health card or insurance', 'take'], ['Previous exams or papers', 'take'], ['Questions to ask', 'take'], ['Confirm time and address', 'reminder'], ['Plan how to get there', 'action'], ['Bring documents back', 'return']]],
  ];
  A['cl-starters'] = () => {
    const have = new Set(S.live('cltpl').map((t) => t.title));
    const recs = STARTERS.filter(([n]) => !have.has(n)).map(([title, ctx, wd, instr, items]) => ({ id: U.uid(), type: 'cltpl', title, body: 'Starter template — change anything.', category: 'Starter', context: { location: '', activity: '', situation: '', projectId: '', ...ctx, weekdays: wd }, instructions: instr, groups: [], items: items.map(([text, kind]) => ({ id: U.uid(), text, kind, groupId: '', note: '' })), tags: [], archived: false, deleted: false }));
    if (!recs.length) { UI.toast('The starter checklists are already here.'); return; }
    S.tx(recs); M.saveSettings({ welcomeDismissed: true });
    UI.toast(`Added ${U.plural(recs.length, 'starter checklist')}. Edit them to match your routine.`, { undo: () => recs.forEach((r) => S.purge(r.id)) });
    HQ.app.go('checklists', 'templates');
  };
  /* run edits only ever touch the run record */
  const runEdit = (id, fn, log) => { const r = M.clone(S.get(id)); fn(r); if (log) M.log(r, log); S.put(r); };
  A['cl-r-check'] = (el) => runEdit(el.dataset.id, (r) => { const i = r.items.find((x) => x.id === el.dataset.i); i.checked = el.checked; i.checkedAt = el.checked ? U.nowIso() : ''; });
  A['cl-r-returned'] = (el) => runEdit(el.dataset.id, (r) => { r.items.find((x) => x.id === el.dataset.i).returned = el.checked; });
  A['cl-r-add'] = (el) => { const text = el.elements.text.value.trim(); if (!text) throw new HQ.ValidationError('Type the item first.'); runEdit(el.dataset.id, (r) => r.items.push({ id: U.uid(), text, kind: el.elements.kind.value, groupId: '', note: '', checked: false, temp: true }), `Added “${text}” for this run`); setTimeout(() => document.getElementById('crAdd')?.focus(), 30); };
  A['cl-r-del'] = (el) => { const before = M.clone(S.get(el.dataset.id)); runEdit(el.dataset.id, (r) => (r.items = r.items.filter((x) => x.id !== el.dataset.i))); UI.toast('Removed', { undo: () => S.put(before) }); };
  A['cl-r-move'] = (el) => runEdit(el.dataset.id, (r) => move(r.items, el.dataset.i, +el.dataset.d));
  A['cl-r-notes'] = (el) => runEdit(el.dataset.id, (r) => (r.notes = el.value));
  A['cl-r-complete'] = async (el) => {
    const r = S.get(el.dataset.id); const left = r.items.filter((i) => !i.checked).length;
    if (left && !(await UI.confirm('Complete with items unchecked?', `${U.plural(left, 'item is', 'items are')} not checked. That is fine — the run is saved as it is, and you can reopen it.`, 'Complete'))) return;
    runEdit(r.id, (x) => { x.status = 'completed'; x.completedAt = U.nowIso(); }, 'Completed'); UI.toast('Checklist completed', { undo: () => runEdit(r.id, (x) => { x.status = 'open'; x.completedAt = ''; }) });
  };
  A['cl-r-reopen'] = (el) => runEdit(el.dataset.id, (x) => { x.status = 'open'; x.completedAt = ''; }, 'Reopened');
})();
