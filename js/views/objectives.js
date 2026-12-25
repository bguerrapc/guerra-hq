/* Guerra HQ — Objectives: what the work is for. Tasks and projects can serve one; none has to. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const V = (HQ.views.objectives = { title: 'Objectives' });
  const st = { all: false };
  const prog = (o) => { const p = M.objectiveProgress(o.id); return `<div class="run-prog small"><div class="prog"><i style="width:${p.pct}%"></i></div><span class="muted">${p.total ? `${p.done} of ${p.total} done` : 'No tasks yet'}</span></div>`; };
  const nextOf = (o) => M.objectiveTasks(o.id).filter((t) => M.isOpen(t) && t.status !== 'waiting' && !M.blockers(t).length).sort((a, b) => (b.urgency ?? 0) + (b.importance ?? 0) - (a.urgency ?? 0) - (a.importance ?? 0) || M.taskSort(a, b))[0];
  V.render = (arg) => {
    const o0 = arg && S.get(arg); if (o0 && o0.type === 'objective') setTimeout(() => V.open(arg), 0);
    const xs = M.objectives(true).filter((o) => st.all || ['active', 'paused'].includes(o.status)).filter((o) => !o.archived); const rest = M.objectives(true).length - xs.length;
    return `<header class="ph"><div><h1>Objectives</h1><p>What you want to be true, near or far. Tasks and projects can point to one.</p></div><div class="ph-actions"><a class="btn" href="#matrix">${U.icon('matrix')} Priority board</a></div></header>
    <form class="quick-add" data-submit="ob-add"><label class="sr" for="obT">New objective</label><input id="obT" placeholder="Something you want to achieve" autocomplete="off"><label class="sr" for="obH">Horizon</label><select id="obH" style="width:auto">${UI.opts(M.HORIZON, 'short')}</select><button class="btn primary" type="submit">Add</button></form>
    ${M.HORIZON.map(([h, l]) => { const g = xs.filter((o) => o.horizon === h); return g.length ? `<h2 class="group-h">${l} <span class="n">${g.length}</span></h2><div class="ob-grid">${g.map((o) => { const n = nextOf(o); return `<article class="card ob"><div class="ob-h"><a href="#open-${o.id}"><b>${U.esc(o.title)}</b></a>${o.status !== 'active' ? `<span class="st">${U.esc(M.label(M.OBJ_STATUS, o.status))}</span>` : ''}</div>${o.body ? `<p class="small muted">${U.esc(U.clip(o.body, 160))}</p>` : ''}${prog(o)}<p class="small">${n ? `Next: <button class="linkish" data-act="open-task" data-id="${n.id}">${U.esc(n.title)}</button>` : '<span class="muted">No next step yet</span>'}${o.dueDate ? ` <span class="muted">· by ${U.esc(U.fmtDate(o.dueDate))}</span>` : ''}</p></article>`; }).join('')}</div>` : ''; }).join('') || UI.empty('No objectives yet', 'Start with one. “Finish the literature review” is enough; the steps can come later.')}
    ${rest || st.all ? `<p class="small"><label class="check-line"><input type="checkbox" data-act="ob-all" ${st.all ? 'checked' : ''}> Show achieved and let go</label></p>` : ''}`;
  };
  V.open = (id) => {
    const draw = () => {
      const o = S.get(id); if (!o) return null; const ts = M.objectiveTasks(id).sort((a, b) => M.isDone(a) - M.isDone(b) || M.taskSort(a, b)), ps = S.live('project').filter((p) => p.objectiveId === id);
      const f = `data-change="ob-field" data-id="${id}"`;
      return `<div class="dr-h">${o.deleted ? '<span class="st">In Trash</span>' : ''}<span class="muted small">Objective</span><span class="sp"></span><button class="icon-btn" data-act="ob-trash" data-id="${id}" aria-label="Move to Trash" title="Move to Trash">${U.icon('trash')}</button><button class="icon-btn" data-act="drawer-close" aria-label="Close">${U.icon('x')}</button></div>
      <div class="dr-b"><div class="fld"><label for="obN">Objective</label><input id="obN" ${f} data-k="title" value="${U.esc(o.title)}" maxlength="200"></div>
        <div class="fld"><label for="obB">Why it matters, and how you will know</label><textarea id="obB" rows="4" ${f} data-k="body">${U.esc(o.body || '')}</textarea></div>
        <div class="grid3"><div class="fld"><label for="obHz">Horizon</label><select id="obHz" ${f} data-k="horizon">${UI.opts(M.HORIZON, o.horizon)}</select></div><div class="fld"><label for="obS">Status</label><select id="obS" ${f} data-k="status">${UI.opts(M.OBJ_STATUS, o.status)}</select></div><div class="fld"><label for="obD">By <span class="hint">optional</span></label><input id="obD" type="date" ${f} data-k="dueDate" value="${U.esc(o.dueDate || '')}"></div></div>
        ${prog(o)}
        <div class="dr-sec"><h3>Tasks <span>${ts.filter(M.isDone).length}/${ts.length}</span></h3>${ts.length ? `<ul class="tlist">${ts.map((t) => UI.taskRow(t)).join('')}</ul>` : ''}
          <form class="quick-add" data-submit="ob-task" data-id="${id}" style="margin-top:8px"><label class="sr" for="obNew">New task</label><input id="obNew" placeholder="Add a task that serves this" autocomplete="off"><button class="btn sm" type="submit">Add</button></form></div>
        ${ps.length ? `<div class="dr-sec"><h3>Projects</h3><ul class="mini">${ps.map((p) => `<li><a class="t" href="#open-${p.id}">${U.esc(p.title)}</a><span class="m">${M.progress(p.id).pct}%</span></li>`).join('')}</ul></div>` : ''}
        ${o.deleted ? `<button class="btn" data-act="t-restore" data-id="${id}">${U.icon('undo')} Restore from Trash</button>` : ''}
        <div class="dr-sec"><h3>History</h3><ul class="hist">${(o.history || []).slice().reverse().map((h) => `<li><time>${U.esc(U.fmtStamp(h.at))}</time>${U.esc(h.text)}</li>`).join('')}</ul></div></div>`;
    };
    const h = draw(); if (!h) return;
    UI.drawer.open(h, { label: 'Objective details', onClose: () => { HQ.app.drawerRefresh = null; if (/^#(open-|objectives-)/.test(location.hash) && HQ.app.view === 'objectives') history.replaceState(null, '', '#objectives'); } });
    HQ.app.drawerRefresh = () => { const a = document.activeElement, d = document.getElementById('drawer'); if (a && d.contains(a) && a.matches('input:not([type=checkbox]),textarea') && a.dataset.change) return; const fid = a && d.contains(a) ? a.id : '', y = d.scrollTop; const n = draw(); if (!n) { UI.drawer.close(); return; } d.innerHTML = n; d.scrollTop = y; if (fid) document.getElementById(fid)?.focus({ preventScroll: true }); };
  };
  A['ob-add'] = () => { const i = document.getElementById('obT'), h = document.getElementById('obH').value; if (!i.value.trim()) throw new HQ.ValidationError('Write the objective first.'); const o = M.newObjective({ title: i.value, horizon: h }); i.value = ''; UI.toast('Objective added', { undo: () => S.purge(o.id) }); };
  A['ob-all'] = (el) => { st.all = el.checked; HQ.app.render(true); };
  A['ob-field'] = (el) => { const o = M.clone(S.get(el.dataset.id)), k = el.dataset.k, v = el.value.trim(); if ((o[k] || '') === v) return; if (k === 'title' && !v) { el.value = o.title; throw new HQ.ValidationError('An objective needs a title.'); } o[k] = v; if (k === 'status') { M.log(o, `Status: ${M.label(M.OBJ_STATUS, v)}`); if (v === 'achieved') o.achievedAt = U.nowIso(); else delete o.achievedAt; } else if (k !== 'body') M.log(o, k === 'title' ? 'Renamed' : k === 'dueDate' ? (v ? `By ${U.fmtDate(v, { rel: false })}` : 'Date cleared') : `Now ${M.label(M.HORIZON, v).toLowerCase()}`); S.put(o); };
  A['ob-task'] = (el) => { const i = el.querySelector('input'); if (!i.value.trim()) throw new HQ.ValidationError('Type the task first.'); M.newTask({ title: i.value, objectiveId: el.dataset.id }); i.value = ''; setTimeout(() => document.getElementById('obNew')?.focus(), 40); };
  A['ob-trash'] = (el) => { const id = el.dataset.id; M.trash(id); UI.drawer.close(); HQ.app.render(); UI.toast('Moved to Trash. Its tasks stay where they are.', { undo: () => M.restore(id) }); };
})();
