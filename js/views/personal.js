/* Guerra HQ — Personal organisation: everyday responsibilities, references, ideas & plans, and Waiting. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { tab: 'life' };
  const V = (HQ.views.personal = { title: 'Personal' });
  const TABS = [['life', 'Responsibilities'], ['home', 'Household'], ['refs', 'References'], ['ideas', 'Ideas & plans'], ['waiting', 'Waiting'], ['pulse', 'Pulse']];
  const IDEA_STATUS = [['open', 'Someday'], ['exploring', 'Exploring'], ['doing', 'Doing'], ['done', 'Done']];

  V.render = (arg) => {
    const r = arg && S.get(arg);
    if (r && (r.type === 'idea' || r.type === 'ref')) { st.tab = r.type === 'idea' ? 'ideas' : r.kind === 'supply' ? 'home' : 'refs'; setTimeout(() => open(r.id), 0); }
    if (TABS.some((t) => t[0] === arg)) st.tab = arg;
    return `<header class="ph"><div><h1>Personal</h1><p>Everyday life beyond work: the house, errands, papers, plans, what you are waiting on, and how you are doing.</p></div></header>
    <div class="toolbar"><div class="seg pe-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${st.tab === k ? 'on' : ''}" aria-selected="${st.tab === k}" data-act="pe-tab" data-t="${k}">${l}</button>`).join('')}</div></div>
    ${{ life, home: HQ.household.tab, refs, ideas, waiting, pulse: HQ.pulse.tab }[st.tab]()}`;
  };
  function life() {
    const open = M.tasks().filter((t) => t.area === 'personal' && M.isOpen(t));
    const appts = S.live('event').filter((e) => ['appointment', 'personal'].includes(e.kind || 'appointment')).flatMap((e) => [...Array(60)].map((_, i) => U.addDays(U.today(), i)).filter((d) => HQ.views.calendar.occursOn(e, d)).slice(0, 1).map((d) => ({ e, d }))).sort((a, b) => (a.d + (a.e.start || '')).localeCompare(b.d + (b.e.start || ''))).slice(0, 8);
    return `<div class="cols"><div>${M.PERSONAL_AREAS.filter(([k]) => k !== 'appointment' && !M.HOUSE_AREAS.includes(k)).map(([k, l]) => { const xs = open.filter((t) => (t.category || 'commitment') === k).sort(M.taskSort); return `<section class="card section-tight"><div class="card-h"><h2>${U.esc(l)} <span class="muted small">${xs.length}</span></h2><button class="btn sm ghost" data-act="hs-task" data-k="${k}">${U.icon('plus')} With dates</button></div>
      ${xs.length ? `<ul class="tlist">${xs.map((t) => UI.taskRow(t)).join('')}</ul>` : ''}
      <form class="quick-add" data-submit="pe-add" data-k="${k}" style="margin:8px 0 0"><label class="sr" for="pa-${k}">Add to ${U.esc(l)}</label><input id="pa-${k}" placeholder="Add to ${U.esc(l.toLowerCase())}" autocomplete="off"><button class="btn sm" type="submit">Add</button></form></section>`; }).join('')}</div>
      <div><section class="card"><div class="card-h"><h2>${U.icon('calendar')} Upcoming appointments</h2><button class="btn sm ghost" data-act="ev-new" data-d="${U.today()}">${U.icon('plus')} Add</button></div>
        ${appts.length ? `<ul class="mini">${appts.map(({ e, d }) => `<li><span class="m">${U.esc(U.fmtDate(d))}${e.start && !e.allDay ? ' ' + U.esc(e.start) : ''}</span><button class="t linkish" data-act="ev-open" data-id="${e.id}">${U.esc(e.title)}</button></li>`).join('')}</ul>` : '<p class="muted small">No appointments in the next two months.</p>'}</section>
        <section class="card section"><div class="card-h"><h2>${U.icon('flag')} Important dates</h2></div>${importantDates()}</section>${papers()}${bills()}</div></div>`;
  }
  /* Papers that expire, and what is planned to be paid: read from References and Finance, never kept twice. */
  function papers() {
    const xs = M.expiring(3650); return xs.length ? `<section class="card section"><div class="card-h"><h2>${U.icon('notes')} Documents with a date</h2></div><ul class="mini">${xs.slice(0, 8).map(({ r, days }) => `<li><button class="t linkish" data-act="pe-open" data-id="${r.id}">${U.esc(r.title)}</button><span class="m ${days <= (r.remindDays || M.DOC_AHEAD) ? 'clash' : ''}">${days < 0 ? 'expired' : 'expires'} ${U.esc(U.fmtDate(r.date, { weekday: false }))}</span></li>`).join('')}</ul></section>` : '';
  }
  function bills() {
    const xs = M.plans().filter((p) => p.kind === 'expense').slice(0, 8); return xs.length ? `<section class="card section"><div class="card-h"><h2>${U.icon('repeat')} Subscriptions and bills</h2><a class="btn sm ghost" href="#finance-planned">Finance</a></div><ul class="mini">${xs.map((p) => `<li><a class="t" href="#open-${p.id}">${U.esc(p.title)}</a><span class="m">${U.esc(M.repeatText(p.recur) || 'Once')}</span><span class="m">${U.esc(U.fmtDate(p.date))}</span></li>`).join('')}</ul></section>` : '';
  }
  function importantDates() {
    const td = U.today();
    const xs = S.live('ref').filter((r) => r.kind === 'date' && r.date && !r.archived).map((r) => { let next = r.date; if (r.yearly) { while (next < td) next = U.addMonths(next, 12); } return { r, next }; }).filter((x) => x.next >= td).sort((a, b) => a.next.localeCompare(b.next)).slice(0, 8);
    return xs.length ? `<ul class="mini">${xs.map(({ r, next }) => `<li><span class="m">${U.esc(U.fmtDate(next))}</span><button class="t linkish" data-act="pe-open" data-id="${r.id}">${U.esc(r.title)}</button>${r.yearly ? `<span class="m">${U.icon('repeat')}</span>` : ''}</li>`).join('')}</ul>` : `<p class="muted small">Birthdays, renewals, anniversaries… Add them under References as “Important date”.</p>`;
  }
  function refs() {
    const xs = S.live('ref').filter((r) => !r.archived && r.kind !== 'supply');
    return `<div class="toolbar"><button class="btn primary" data-act="pe-new" data-t="ref">${U.icon('plus')} New reference</button></div>
      ${xs.length ? M.REF_KINDS.filter((x) => x[0] !== 'supply').map(([k, l]) => { const g = xs.filter((r) => r.kind === k).sort((a, b) => a.title.localeCompare(b.title)); return g.length ? `<h3 class="group-h">${U.esc(l)} <span class="n">${g.length}</span></h3><ul class="mini">${g.map((r) => `<li><button class="t linkish" data-act="pe-open" data-id="${r.id}">${U.esc(r.title)}</button>${r.date ? `<span class="m">${U.esc(U.fmtDate(r.date, { rel: false }))}</span>` : ''}${(r.attachments || []).length ? `<span class="m">${U.icon('clip')}${r.attachments.length}</span>` : ''}${UI.tags(r.tags)}</li>`).join('')}</ul>` : ''; }).join('')
      : UI.empty('No references yet', 'Document numbers, how-tos, account details you need often (never passwords), and important dates.')}`;
  }
  function ideas() {
    const xs = S.live('idea').filter((r) => !r.archived);
    return `<div class="toolbar"><button class="btn primary" data-act="pe-new" data-t="idea">${U.icon('plus')} New idea or plan</button></div>
      ${xs.length ? `<div class="pgrid">${M.IDEA_KINDS.map(([k, l]) => { const g = xs.filter((r) => (r.kind || 'explore') === k); return `<section class="card"><div class="card-h"><h2>${U.esc(l)}s <span class="muted small">${g.length}</span></h2></div>${g.length ? `<ul class="mini">${g.map((r) => `<li><button class="t linkish" data-act="pe-open" data-id="${r.id}">${U.esc(r.title)}</button><span class="m">${U.esc(M.label(IDEA_STATUS, r.status || 'open'))}</span></li>`).join('')}</ul>` : '<p class="muted small">Nothing yet.</p>'}</section>`; }).join('')}</div>`
      : UI.empty('No ideas or plans yet', 'Things to explore, activities to try, goals and long-term hopes. No pressure to act on any of them.')}`;
  }
  function waiting() {
    const xs = M.tasks().filter((t) => t.status === 'waiting').sort(U.byKey('waitingSince'));
    return `<form class="cl-add" data-submit="pe-wait" style="margin-top:0"><input name="t" placeholder="What are you waiting for?" aria-label="What are you waiting for" autocomplete="off" id="pw1"><input name="w" placeholder="From whom?" aria-label="From whom" style="flex:0 1 200px"><button class="btn primary" type="submit">Add</button></form>
      <p class="muted small">Everything waiting on someone else, from work and life alike.</p>
      ${xs.length ? `<ul class="tlist">${xs.map((t) => UI.taskRow(t, { extra: (x) => `<span class="muted small" style="white-space:nowrap">${x.waitingSince ? 'since ' + U.esc(U.fmtDate(x.waitingSince)) : ''}</span>` })).join('')}</ul>` : UI.empty('Nothing waiting', 'Responses, approvals, documents, decisions — note them here and stop holding them in your head.')}`;
  }

  /* ---------- drawer editor for references & ideas ---------- */
  function open(id) {
    const draw = () => {
      const r = S.get(id); if (!r) return null;
      const isRef = r.type === 'ref';
      return `<div class="dr-h"><span class="muted small">${U.esc(M.where(r))}</span><span class="sp"></span><button class="icon-btn" data-act="pe-trash" data-id="${r.id}" aria-label="Move to Trash">${U.icon('trash')}</button><button class="icon-btn" data-act="drawer-close" aria-label="Close">${U.icon('x')}</button></div>
      <div class="dr-b">
        <div class="fld"><label for="peT">Title</label><input id="peT" value="${U.esc(r.title)}" data-change="pe-field" data-id="${r.id}" data-k="title"></div>
        <div class="grid2">
          <div class="fld"><label for="peK">Kind</label><select id="peK" data-change="pe-field" data-id="${r.id}" data-k="kind">${UI.opts(isRef ? M.REF_KINDS : M.IDEA_KINDS, r.kind)}</select></div>
          ${isRef ? `<div class="fld"><label for="peD">${['document', 'record'].includes(r.kind) ? 'Expires on' : r.kind === 'supply' ? 'Look again on' : 'Date'} <span class="hint">optional</span></label><input id="peD" type="date" value="${U.esc(r.date || '')}" data-change="pe-field" data-id="${r.id}" data-k="date"></div>` : `<div class="fld"><label for="peS">Status</label><select id="peS" data-change="pe-field" data-id="${r.id}" data-k="status">${UI.opts(IDEA_STATUS, r.status || 'open')}</select></div>`}
        </div>
        ${isRef && ['document', 'record'].includes(r.kind) && r.date ? `<div class="fld"><label for="peR">Remind me this many days before</label><input id="peR" type="number" min="0" max="730" value="${U.esc(r.remindDays ?? M.DOC_AHEAD)}" data-change="pe-num" data-id="${r.id}" data-k="remindDays" data-lo="0" data-hi="730"></div>` : ''}
        ${isRef && r.kind === 'supply' ? `<div class="grid2"><div class="fld"><label for="peSt">How much is there</label><select id="peSt" data-change="pe-field" data-id="${r.id}" data-k="stock">${UI.opts(M.STOCK, r.stock)}</select></div><div class="fld"><label for="peRe">Back on the list every <span class="hint">days</span></label><input id="peRe" type="number" min="1" max="999" value="${U.esc(r.restockDays || '')}" data-change="pe-num" data-id="${r.id}" data-k="restockDays" data-lo="1" data-hi="999"></div></div><label class="check-line small"><input type="checkbox" data-act="pe-ess" data-id="${r.id}" ${r.essential ? 'checked' : ''}> Essential: always keep some</label>${r.boughtAt ? `<p class="muted small">Last bought ${U.esc(U.fmtStamp(r.boughtAt))}</p>` : ''}` : ''}
        ${isRef && r.kind === 'date' ? `<label class="check-line small"><input type="checkbox" data-act="pe-yearly" data-id="${r.id}" ${r.yearly ? 'checked' : ''}> Repeats every year</label>` : ''}
        <div class="fld"><label for="peB">${isRef ? 'Details' : 'Description'}</label><textarea id="peB" rows="8" data-change="pe-field" data-id="${r.id}" data-k="body">${U.esc(r.body || '')}</textarea></div>
        <div class="fld"><label for="peG">Tags <span class="hint">comma separated</span></label><input id="peG" value="${U.esc((r.tags || []).join(', '))}" data-change="pe-field" data-id="${r.id}" data-k="tags"></div>
        <div class="dr-sec"><h3>Links</h3>${UI.links(r)}</div><div class="dr-sec"><h3>Attachments</h3>${UI.attachments(r)}${isRef && r.kind === 'document' ? '<p class="muted small">Files are kept in your own Google Drive as they are. For something sensitive, attach it with a passphrase: only the passphrase opens it, and it cannot be recovered.</p>' : ''}</div>
        ${isRef ? HQ.views.notes.about(r) : ''}
        ${!isRef ? `<button class="btn" data-act="pe-to-project" data-id="${r.id}">${U.icon('projects')} Turn into a project</button>` : ''}
        <div><button class="btn sm" data-act="pe-archive" data-id="${r.id}">${U.icon('archive')} Archive</button></div>
        <p class="muted small">Created ${U.esc(U.fmtStamp(r.createdAt))}</p></div>`;
    };
    const h = draw(); if (!h) return;
    UI.drawer.open(h, { label: 'Details', onClose: () => { HQ.app.drawerRefresh = null; } });
    HQ.app.drawerRefresh = () => { const a = document.activeElement, d = document.getElementById('drawer'); if (a && d.contains(a) && a.dataset.change && a.matches('input:not([type=checkbox]),textarea')) return; const n = draw(); if (!n) return UI.drawer.close(); d.innerHTML = n; };
  }

  A['pe-tab'] = (el) => { st.tab = el.dataset.t; history.replaceState(null, '', '#personal-' + st.tab); HQ.app.arg = st.tab; HQ.app.render(true); };
  A['pe-add'] = (el) => { const i = el.querySelector('input'); const t = M.newTask({ title: i.value, area: 'personal', category: el.dataset.k }); i.value = ''; UI.toast(`Added: ${t.title}`, { undo: () => S.purge(t.id) }); };
  A['pe-wait'] = (el) => { const t = el.elements.t.value.trim(); if (!t) throw new HQ.ValidationError('Write what you are waiting for.'); M.newTask({ title: t, status: 'waiting', waitingOn: el.elements.w.value.trim(), waitingSince: U.today() }); el.reset(); setTimeout(() => document.getElementById('pw1')?.focus(), 30); };
  A['pe-new'] = async (el) => {
    const isRef = el.dataset.t === 'ref';
    const v = await UI.form(isRef ? 'New reference' : 'New idea or plan', [{ name: 'title', label: 'Title', required: true, autofocus: true }, { name: 'kind', label: 'Kind', type: 'select', options: isRef ? M.REF_KINDS.filter((x) => x[0] !== 'supply') : M.IDEA_KINDS }, ...(isRef ? [{ name: 'date', label: 'Date', type: 'date', hint: 'optional; for a document, when it expires' }] : [])], 'Create');
    if (!v) return;
    const r = S.put({ id: U.uid(), type: isRef ? 'ref' : 'idea', title: v.title.trim(), kind: v.kind, date: v.date || '', body: '', tags: [], links: [], attachments: [], status: 'open', yearly: v.kind === 'date', archived: false, deleted: false });
    open(r.id);
  };
  A['pe-open'] = (el) => open(el.dataset.id);
  A['pe-field'] = (el) => { const c = M.clone(S.get(el.dataset.id)); const k = el.dataset.k; const v = k === 'tags' ? U.parseTags(el.value) : el.value; if (k === 'title' && !v.trim()) { el.value = c.title; throw new HQ.ValidationError('A title is needed.'); } if (k === 'kind' && v === 'supply' && !c.stock) c.stock = 'ok'; c[k] = typeof v === 'string' && k !== 'body' ? v.trim() : v; S.put(c); };
  A['pe-num'] = (el) => { const c = M.clone(S.get(el.dataset.id)), k = el.dataset.k; const v = el.value === '' ? '' : Number(el.value); if (el.validity.badInput || (v !== '' && !(Number.isInteger(v) && v >= +el.dataset.lo && v <= +el.dataset.hi))) { el.value = c[k] ?? ''; throw new HQ.ValidationError(`Use a number of days from ${el.dataset.lo} to ${el.dataset.hi}.`); } c[k] = v; if (k === 'restockDays') c.date = v ? U.addDays(c.boughtAt ? HQ.quest.dOf(c.boughtAt) : U.today(), v) : ''; S.put(c); };
  A['pe-ess'] = (el) => { S.put({ ...M.clone(S.get(el.dataset.id)), essential: el.checked }); };
  A['pe-yearly'] = (el) => { const c = M.clone(S.get(el.dataset.id)); c.yearly = el.checked; S.put(c); };
  A['pe-archive'] = (el) => { const id = el.dataset.id; M.setArchived(id, true); UI.drawer.close(); UI.toast('Archived', { undo: () => M.setArchived(id, false) }); };
  A['pe-trash'] = (el) => { const id = el.dataset.id; M.trash(id); UI.drawer.close(); UI.toast('Moved to Trash', { undo: () => M.restore(id) }); };
  A['pe-to-project'] = (el) => {
    const r = S.get(el.dataset.id); const p = M.newProject({ title: r.title, body: r.body, tags: [...(r.tags || [])], links: [...(r.links || [])], attachments: [...(r.attachments || [])], status: 'planning' }, { save: false });
    M.log(p, 'Created from an idea'); S.tx([p, { ...M.clone(r), status: 'doing', projectId: p.id }]); UI.drawer.close(); HQ.app.go('projects', p.id);
  };
})();
