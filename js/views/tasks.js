/* Guerra HQ — Tasks: list, board, calendar, groupings, smart lists, and the task detail drawer. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const MODES = [['today', 'Today'], ['next', 'Next actions'], ['upcoming', 'Upcoming'], ['all', 'List'], ['board', 'Board'], ['calendar', 'Calendar'], ['project', 'By project'], ['category', 'By category'], ['priority', 'By priority'], ['waiting', 'Waiting'], ['overdue', 'Past date'], ['completed', 'Completed']];
  const st = { mode: 'today', q: '', proj: '', tag: '', showDone: false, month: U.today().slice(0, 7), selecting: false, sel: new Set() };
  const V = (HQ.views.tasks = { title: 'Tasks' });

  const matches = (t) => {
    if (st.proj && t.projectId !== st.proj) return false;
    if (st.tag && !(t.tags || []).includes(st.tag)) return false;
    if (st.q) { const q = U.norm(st.q); if (!U.norm(M.recordText(t)).includes(q)) return false; }
    return true;
  };
  const open = () => M.tasks().filter((t) => M.isOpen(t) && matches(t));

  V.render = (arg) => {
    if (arg && MODES.some((m) => m[0] === arg)) st.mode = arg;
    else if (arg && S.get(arg)) setTimeout(() => V.openTask(arg), 0);
    const projects = M.projects();
    const tags = [...new Set(S.live('task').flatMap((t) => t.tags || []))].sort();
    return `
    <header class="ph"><div><h1>Tasks</h1><p>${U.esc(sub())}</p></div>
      <div class="ph-actions"><button class="btn" data-act="t-new-full">${U.icon('plus')} New task with details</button></div></header>
    <form class="quick-add" data-submit="t-quick"><label for="tq" class="sr">New task</label><input id="tq" placeholder="${st.mode === 'today' ? 'Add a task and make it one of today’s priorities' : 'Add a task — no date needed'}" autocomplete="off"><button class="btn primary" type="submit">Add</button></form>
    <div class="toolbar">
      <div class="seg" role="tablist" aria-label="Task views">${MODES.map(([k, l]) => `<button role="tab" aria-selected="${st.mode === k}" class="${st.mode === k ? 'on' : ''}" data-act="t-mode" data-m="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="toolbar">
      <input type="search" style="max-width:240px" placeholder="Filter tasks" value="${U.esc(st.q)}" data-input="t-q" aria-label="Filter tasks">
      <select data-change="t-proj" aria-label="Project" style="width:auto"><option value="">All projects</option>${projects.map((p) => `<option value="${p.id}" ${st.proj === p.id ? 'selected' : ''}>${U.esc(p.title)}</option>`).join('')}</select>
      ${tags.length ? `<select data-change="t-tag" aria-label="Tag" style="width:auto"><option value="">Any tag</option>${tags.map((t) => `<option ${st.tag === t ? 'selected' : ''}>${U.esc(t)}</option>`).join('')}</select>` : ''}
      ${['all', 'project', 'category', 'priority'].includes(st.mode) ? `<label class="check-line small"><input type="checkbox" data-act="t-showdone" ${st.showDone ? 'checked' : ''}> Show completed</label>` : ''}
      ${!['board', 'calendar'].includes(st.mode) ? `<button class="btn sm ${st.selecting ? 'primary' : 'ghost'}" data-act="t-selecting" aria-pressed="${st.selecting}">${U.icon('checklists')} ${st.selecting ? 'Done selecting' : 'Select several'}</button>` : ''}
    </div>
    ${st.selecting && st.sel.size ? `<div class="bulk" role="region" aria-label="Bulk actions"><b>${st.sel.size} selected</b>
      <select data-change="t-bulk" data-k="status" aria-label="Set status"><option value="">Status…</option>${UI.opts(M.TASK_STATUS.filter(([k]) => k !== 'archived'), '')}</select>
      <select data-change="t-bulk" data-k="projectId" aria-label="Move to project"><option value="">Move to project…</option><option value="__none">No project</option>${projects.map((p) => `<option value="${p.id}">${U.esc(p.title)}</option>`).join('')}</select>
      <select data-change="t-bulk" data-k="priority" aria-label="Set priority"><option value="">Priority…</option>${UI.opts(M.PRIORITY, '')}</select>
      <button class="btn sm ghost-inv" data-act="t-bulk-today">${U.icon('sun')} Today’s list</button>
      <button class="btn sm ghost-inv" data-act="t-bulk-archive">${U.icon('archive')} Archive</button>
      <button class="btn sm ghost-inv" data-act="t-bulk-trash">${U.icon('trash')} Delete</button>
      <button class="btn sm ghost-inv" data-act="t-bulk-clear" style="margin-left:auto">Clear</button></div>` : ''}
    <div id="tbody">${body()}</div>`;
  };
  function sub() {
    return { today: 'Due today, scheduled to start, or chosen as a priority. Nothing else.', next: 'The next step for each project, plus loose tasks marked Next.', upcoming: 'Dated tasks ahead of you.', all: 'Every open task. Dates are optional.', board: 'Drag cards between columns, or use the status menu on each card.', calendar: 'Tasks with a deadline. Undated tasks are never given one.', waiting: 'Things that depend on someone or something else.', overdue: 'Dates that have passed. Reschedule, finish, or let them go — no judgement.', completed: 'What you have finished.', project: '', category: '', priority: '' }[st.mode] || 'Everything you intend to do.';
  }
  const ul = (xs, o = {}, bulk = true) => `<ul class="tlist">${xs.map((t) => UI.taskRow(t, { ...o, sel: bulk && st.selecting ? st.sel : null })).join('')}</ul>`;
  const grp = (title, xs, o) => (xs.length ? `<h3 class="group-h">${title} <span class="n">${xs.length}</span></h3>${ul(xs, o)}` : '');
  const tree = (xs) => {
    const ids = new Set(xs.map((t) => t.id));
    const top = xs.filter((t) => !t.parentId || !ids.has(t.parentId));
    const kids = (id) => xs.filter((t) => t.parentId === id).sort(M.taskSort);
    const rec = (t, d) => UI.taskRow(t, { sel: st.selecting ? st.sel : null }).replace('<li class="trow', `<li style="margin-left:${d * 30}px" class="trow`) + kids(t.id).map((k) => rec(k, d + 1)).join('');
    return `<ul class="tlist">${top.sort(M.taskSort).map((t) => rec(t, 0)).join('')}</ul>`;
  };
  function body() {
    const td = U.today();
    const base = st.showDone ? M.tasks().filter((t) => t.status !== 'archived' && matches(t)) : open();
    switch (st.mode) {
      case 'today': {
        const plan = M.day(td); const pri = (plan.priorities || []).map(S.get).filter((t) => t && !t.deleted && matches(t));
        const xs = M.todayTasks().filter(matches).filter((t) => !(plan.priorities || []).includes(t.id));
        const due = xs.filter((t) => t.dueDate === td), started = xs.filter((t) => t.dueDate !== td && !(t.dueDate && t.dueDate < td)), earlier = xs.filter((t) => t.dueDate && t.dueDate < td);
        const out = grp('Your priorities', pri) + grp('Due today', due) + grp('Scheduled to start', started) + grp('From earlier days', earlier);
        return out || UI.empty('A clear day', 'Nothing is due or scheduled. Add a task above to make it today’s priority, or choose from your Next actions.', '<a class="btn sm" href="#tasks-next">See next actions</a>');
      }
      case 'next': {
        const xs = open(); const rows = [];
        for (const p of M.projects().filter((p) => ['active', 'planning'].includes(p.status))) { const n = M.nextAction(p.id); if (n && matches(n)) rows.push(n); }
        const loose = xs.filter((t) => !t.projectId && ['next', 'in_progress'].includes(t.status) && !M.blockers(t).length);
        return grp('Next step in each project', rows) + grp('Ready to do', loose.sort(M.taskSort)) || UI.empty('No next actions yet', 'Mark a task as Next, or add tasks to an active project.');
      }
      case 'upcoming': {
        const xs = open().filter((t) => (t.dueDate && t.dueDate > td) || (t.startDate && t.startDate > td)).sort((a, b) => ((a.dueDate || a.startDate) < (b.dueDate || b.startDate) ? -1 : 1));
        if (!xs.length) return UI.empty('Nothing dated ahead', 'Tasks with a future start or deadline will gather here.');
        const by = new Map(); for (const t of xs) { const d = t.dueDate && t.dueDate > td ? t.dueDate : t.startDate; const k = U.diffDays(td, d) <= 14 ? d : d.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
        return [...by.entries()].map(([k, v]) => grp(k.length === 10 ? U.esc(U.fmtDate(k)) : U.MONL[+k.slice(5) - 1] + ' ' + k.slice(0, 4), v)).join('');
      }
      case 'all': return base.length ? tree(base) : UI.empty('No tasks yet', 'Add one above. A title is all a task needs.');
      case 'waiting': { const xs = open().filter((t) => t.status === 'waiting'); return xs.length ? ul(xs.sort(U.byKey('waitingSince'))) : UI.empty('Nothing waiting', 'Set a task’s status to Waiting when it depends on someone else.'); }
      case 'overdue': { const xs = open().filter(M.isOverdue).sort(M.taskSort); return xs.length ? `<p class="muted small">Tip: open a task to pick a new date, or clear the date if it never really had one.</p>${ul(xs)}` : UI.empty('Nothing has passed its date', 'All clear.'); }
      case 'completed': {
        const xs = S.live('task').filter((t) => t.status === 'completed' && matches(t)).sort(U.byKey('completedAt', -1));
        if (!xs.length) return UI.empty('Nothing completed yet', 'Finished tasks will be kept here.');
        const by = new Map(); for (const t of xs) { const k = (t.completedAt || '').slice(0, 10) ? U.dstr(new Date(t.completedAt)) : 'Earlier'; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
        return [...by.entries()].map(([k, v]) => grp(k === 'Earlier' ? k : U.esc(U.fmtDate(k)), v)).join('');
      }
      case 'project': {
        const by = new Map([['', []]]); for (const t of base) { if (!by.has(t.projectId)) by.set(t.projectId, []); by.get(t.projectId).push(t); }
        const out = [...by.entries()].filter(([, v]) => v.length).sort(([a], [b]) => (!a ? 1 : !b ? -1 : M.displayTitle(S.get(a)).localeCompare(M.displayTitle(S.get(b))))).map(([k, v]) => grp(k ? `<a href="#open-${k}">${U.esc(M.displayTitle(S.get(k)))}</a>` : 'No project', v.sort(M.taskSort), { hideProject: true })).join('');
        return out || UI.empty('No tasks', 'Nothing to group yet.');
      }
      case 'category': {
        const by = new Map(); for (const t of base) { const k = t.category || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
        const out = [...by.entries()].sort(([a], [b]) => (!a ? 1 : !b ? -1 : a.localeCompare(b))).map(([k, v]) => grp(k ? U.esc(k) : 'No category', v.sort(M.taskSort))).join('');
        return out || UI.empty('No tasks', 'Nothing to group yet.');
      }
      case 'priority': return M.PRIORITY.slice().reverse().map(([k, l]) => grp(l, base.filter((t) => (t.priority || 'none') === k).sort(M.taskSort))).join('') || UI.empty('No tasks', 'Nothing to group yet.');
      case 'board': {
        const cols = M.TASK_STATUS.filter(([k]) => !['cancelled', 'archived'].includes(k));
        const all = M.tasks().filter(matches);
        const weekAgo = new Date(Date.now() - 14 * 864e5).toISOString();
        return `<div class="board">${cols.map(([k, l]) => { let xs = all.filter((t) => t.status === k); if (k === 'completed') xs = xs.filter((t) => (t.completedAt || '') > weekAgo); xs.sort(M.taskSort);
          return `<section class="col" data-col="${k}" aria-label="${l}"><div class="col-h"><span>${l}</span><span class="muted">${xs.length}</span></div>
          ${xs.map((t) => `<article class="kcard" draggable="true" data-drag="${t.id}">${UI.check(t)}<div style="flex:1;display:grid">${UI.taskRow(t).replace(/^[\s\S]*?(<button class="trow-main"[\s\S]*?<\/button>)[\s\S]*$/, '$1')}<label class="sr" for="ks-${t.id}">Status</label><select id="ks-${t.id}" data-change="t-status" data-id="${t.id}">${UI.opts(M.TASK_STATUS, t.status)}</select></div></article>`).join('')}
          ${k === 'completed' ? '<p class="muted small" style="margin:4px">Last 14 days</p>' : ''}</section>`; }).join('')}</div>`;
      }
      case 'calendar': return V.monthGrid(st.month, (d) => M.tasks().filter((t) => t.dueDate === d && matches(t)).map((t) => ({ id: t.id, title: t.title, cls: 'task' + (M.isDone(t) ? ' done' : '') })), 't-cal');
    }
    return '';
  }

  /* Shared month grid (also used by the Calendar section). items(d) → [{id,title,cls}] */
  V.monthGrid = (ym, items, nav) => {
    const [y, m] = ym.split('-').map(Number); const first = `${ym}-01`; const start = U.weekStart(first); const td = U.today();
    const cells = []; for (let i = 0; i < 42; i++) { const d = U.addDays(start, i); if (i >= 35 && d.slice(0, 7) !== ym) break; cells.push(d); }
    return `<div class="toolbar"><button class="icon-btn" data-act="${nav}" data-d="-1" aria-label="Previous month">${U.icon('left')}</button><h2 style="min-width:170px;text-align:center">${U.MONL[m - 1]} ${y}</h2><button class="icon-btn" data-act="${nav}" data-d="1" aria-label="Next month">${U.icon('right')}</button><button class="btn sm ghost" data-act="${nav}" data-d="0">Today</button></div>
    <div class="cal" role="grid">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="wd" role="columnheader">${d}</div>`).join('')}
    ${cells.map((d) => { const xs = items(d); return `<div class="day ${d.slice(0, 7) !== ym ? 'out' : ''} ${d === td ? 'today' : ''}" role="gridcell" data-act="${nav}-day" data-date="${d}" aria-label="${U.esc(U.fmtLong(d))}${xs.length ? ', ' + U.plural(xs.length, 'item') : ''}"><span class="n">${+d.slice(8)}</span>${xs.slice(0, 4).map((x) => `<button class="ev ${x.cls}" data-act="${x.act || 'open-any'}" data-id="${x.id}" title="${U.esc(x.title)}">${U.esc(x.label || x.title)}</button>`).join('')}${xs.length > 4 ? `<span class="ev more">+${xs.length - 4} more</span>` : ''}</div>`; }).join('')}</div>`;
  };

  /* ---------- task drawer ---------- */
  /* Focused time comes from session records; estimates stay separate and are never targets. */
  const focusSec = (t) => {
    const f = HQ.quest.taskFocus(t.id); const m = Math.round(f.sec / 60); const last = f.sessions.slice(-4).reverse();
    return `<div class="dr-sec"><h3>Focus <span>${U.plural(f.completed, 'round')}${f.interrupted ? ` · ${f.interrupted} ended early` : ''}</span></h3>
      <div class="est-act"><div><span class="muted small">Estimated</span><b>${t.estMin ? U.esc(U.fmtMin(t.estMin)) : '—'}</b></div><div><span class="muted small">Focused (timer)</span><b>${U.esc(U.fmtMin(m) || '0m')}</b></div>${t.actualMin ? `<div><span class="muted small">Other time logged</span><b>${U.esc(U.fmtMin(t.actualMin))}</b></div>` : ''}${t.completedAt && M.isDone(t) ? `<div><span class="muted small">Completed</span><b>${U.esc(U.fmtDate(HQ.quest.dOf(t.completedAt)))}</b></div>` : ''}</div>
      ${last.length ? `<ul class="mini">${last.map((s) => `<li><a class="t" href="#open-${s.id}">${U.esc(U.fmtStamp(s.start))}</a><span class="m">${U.esc(U.fmtMin(Math.round(s.actualSec / 60)) || '<1m')} · ${U.esc(M.label(HQ.views.timer.STATUS, s.status))}</span></li>`).join('')}</ul>` : ''}
      ${M.isOpen(t) ? `<a class="btn sm" href="#timer-task-${t.id}" data-keep="1">${U.icon('play')} Focus on this</a>` : ''}</div>`;
  };
  V.openTask = (id) => {
    const draw = () => {
      const t = S.get(id); if (!t) return null;
      const subs = M.subtasks(t.id); const plan = M.day(U.today()); const inPlan = (plan.priorities || []).includes(t.id);
      const others = M.tasks().filter((x) => x.id !== t.id && M.isOpen(x));
      const desc = new Set(); const walk = (p) => M.subtasks(p).forEach((k) => { desc.add(k.id); walk(k.id); }); walk(t.id);
      const deps = (t.deps || []).map(S.get).filter(Boolean);
      const recur = t.recur || {};
      const proj = t.projectId && S.get(t.projectId);
      return `<div class="dr-h">${t.deleted ? '<span class="st">In Trash</span>' : ''}<span class="muted small">${U.esc(M.where(t))}</span><span class="sp"></span>
        <button class="icon-btn ${inPlan ? 'on' : ''}" data-act="t-plan" data-id="${t.id}" aria-pressed="${inPlan}" title="${inPlan ? 'Remove from' : 'Add to'} today’s priorities" aria-label="Today’s priority">${U.icon('sun')}</button>
        <button class="icon-btn" data-act="t-focus" data-id="${t.id}" title="Focus on this task" aria-label="Focus on this task">${U.icon('focus')}</button>
        <button class="icon-btn" data-act="t-trash" data-id="${t.id}" title="Move to Trash" aria-label="Move to Trash">${U.icon('trash')}</button>
        <button class="icon-btn" data-act="drawer-close" aria-label="Close">${U.icon('x')}</button></div>
      <div class="dr-b">
        <div class="dr-title">${UI.check(t, 'style="margin-top:8px"')}<label class="sr" for="tT">Title</label><textarea id="tT" rows="1" data-change="t-field" data-id="${t.id}" data-k="title">${U.esc(t.title)}</textarea></div>
        ${t.parentId && S.get(t.parentId) ? `<p class="small" style="margin:-8px 0 0 34px">Subtask of <a href="#open-${t.parentId}">${U.esc(M.displayTitle(S.get(t.parentId)))}</a></p>` : ''}
        <div class="grid2">
          <div class="fld"><label for="tS">Status</label><select id="tS" data-change="t-status" data-id="${t.id}">${UI.opts(M.TASK_STATUS, t.status)}</select></div>
          <div class="fld"><label for="tP">Priority</label><select id="tP" data-change="t-field" data-id="${t.id}" data-k="priority">${UI.opts(M.PRIORITY, t.priority || 'none')}</select></div>
          <div class="fld"><label for="tSD">Start <span class="hint">optional</span></label><input id="tSD" type="date" value="${U.esc(t.startDate)}" data-change="t-field" data-id="${t.id}" data-k="startDate"></div>
          <div class="fld"><label for="tDD">Deadline <span class="hint">optional</span></label><input id="tDD" type="date" value="${U.esc(t.dueDate)}" data-change="t-field" data-id="${t.id}" data-k="dueDate"></div>
          <div class="fld"><label for="tRD">Remind me <span class="hint">optional, shown in the app</span></label><input id="tRD" type="date" value="${U.esc(t.remindDate || '')}" data-change="t-field" data-id="${t.id}" data-k="remindDate"></div>
          <div class="fld"><label for="tRT">at</label><input id="tRT" type="time" value="${U.esc(t.remindDate ? t.remindTime || '09:00' : '')}" data-change="t-field" data-id="${t.id}" data-k="remindTime" ${t.remindDate ? '' : 'disabled'}></div>
          <div class="fld"><label for="tE">Estimate <span class="hint">minutes</span></label><input id="tE" type="number" min="0" step="5" value="${U.esc(t.estMin)}" data-change="t-field" data-id="${t.id}" data-k="estMin"></div>
          <div class="fld"><label for="tA">Other time logged <span class="hint">minutes, outside the timer</span></label><input id="tA" type="number" min="0" step="5" value="${U.esc(t.actualMin)}" data-change="t-field" data-id="${t.id}" data-k="actualMin"></div>
          <div class="fld"><label for="tSz">Size <span class="hint">for XP</span></label><select id="tSz" data-change="t-field" data-id="${t.id}" data-k="size">${UI.opts(HQ.quest.SIZES, t.size || '')}</select></div>
          <div class="fld"><label for="tFC">Focus category</label><select id="tFC" data-change="t-field" data-id="${t.id}" data-k="focusCat"><option value="">From the project</option>${UI.opts(HQ.quest.cfg().categories.map((c) => [c, c]), t.focusCat || '')}</select></div>
          <div class="fld"><label for="tLA">Area of life</label><select id="tLA" data-change="t-field" data-id="${t.id}" data-k="lifeArea"><option value="">Automatic: ${U.esc(HQ.plan.areaOf({ projectId: t.projectId, taskId: t.lifeArea ? '' : t.id }))}</option>${UI.opts(HQ.plan.areas().map((a) => [a, a]), t.lifeArea || '')}</select></div>
          <div class="fld"><label for="tPr">Project</label><select id="tPr" data-change="t-move" data-id="${t.id}"><option value="">No project</option>${M.projects(true).map((p) => `<option value="${p.id}" ${t.projectId === p.id ? 'selected' : ''}>${U.esc(p.title)}${M.isArchived(p) ? ' (archived)' : ''}</option>`).join('')}</select></div>
          <div class="fld"><label for="tOb">Objective</label><select id="tOb" data-change="t-field" data-id="${t.id}" data-k="objectiveId"><option value="">${proj && S.get(proj.objectiveId) && !t.objectiveId ? 'From the project: ' + U.esc(S.get(proj.objectiveId).title) : 'No objective'}</option>${M.objectives(true).map((o) => `<option value="${o.id}" ${t.objectiveId === o.id ? 'selected' : ''}>${U.esc(o.title)}</option>`).join('')}</select></div>
          <div class="fld"><label for="tC">Category</label><input id="tC" list="tcats" value="${U.esc(t.category)}" data-change="t-field" data-id="${t.id}" data-k="category"><datalist id="tcats">${M.allCategories('task').map((c) => `<option value="${U.esc(c)}">`).join('')}</datalist></div>
          ${t.area === 'personal' || t.location ? `<div class="fld"><label for="tLo">Room, equipment or place</label><input id="tLo" value="${U.esc(t.location || '')}" data-change="t-field" data-id="${t.id}" data-k="location"></div>` : ''}
        </div>
        ${HQ.command.estTip(t)}
        ${HQ.views.matrix.drawer(t)}
        ${t.status === 'waiting' ? `<div class="grid2"><div class="fld"><label for="tW">Waiting on</label><input id="tW" value="${U.esc(t.waitingOn || '')}" placeholder="Who or what?" data-change="t-field" data-id="${t.id}" data-k="waitingOn"></div><div class="fld"><label for="tWS">Since</label><input id="tWS" type="date" value="${U.esc(t.waitingSince || '')}" data-change="t-field" data-id="${t.id}" data-k="waitingSince"></div></div>` : ''}
        <div class="fld"><label for="tG">Tags <span class="hint">comma separated</span></label><input id="tG" value="${U.esc((t.tags || []).join(', '))}" data-change="t-field" data-id="${t.id}" data-k="tags"></div>
        <div class="fld"><label for="tD">Description</label><textarea id="tD" rows="4" data-change="t-field" data-id="${t.id}" data-k="body">${U.esc(t.body || '')}</textarea></div>
        ${focusSec(t)}
        <div class="dr-sec"><h3>Subtasks <span>${subs.filter(M.isDone).length}/${subs.length}</span></h3>
          ${ul(subs, { hideProject: true }, false)}
          <form data-submit="t-add-sub" data-id="${t.id}" class="quick-add" style="margin-top:8px"><label class="sr" for="tSub">New subtask</label><input id="tSub" placeholder="Add a subtask"><button class="btn sm" type="submit">Add</button></form></div>
        <div class="dr-sec"><h3>Depends on</h3>
          ${deps.length ? `<ul class="att-list">${deps.map((d) => `<li>${M.isOpen(d) ? U.icon('wait') : U.icon('check')}<a href="#open-${d.id}">${U.esc(M.displayTitle(d))}</a><span class="muted small">${U.esc(M.label(M.TASK_STATUS, d.status))}</span><button class="icon-btn sm" data-act="t-dep-del" data-id="${t.id}" data-dep="${d.id}" aria-label="Remove dependency">${U.icon('x')}</button></li>`).join('')}</ul>` : '<p class="muted small" style="margin:0 0 6px">This task does not wait on any other.</p>'}
          <select data-change="t-dep-add" data-id="${t.id}" aria-label="Add a dependency"><option value="">Add a task this one waits for…</option>${others.filter((x) => !(t.deps || []).includes(x.id) && !desc.has(x.id)).map((x) => `<option value="${x.id}">${U.esc(M.displayTitle(x))}</option>`).join('')}</select></div>
        <div class="dr-sec"><h3>Repeat</h3><div class="grid2">
          <select data-change="t-recur" data-id="${t.id}" data-k="freq" aria-label="Repeat">${UI.opts(M.RECUR, recur.freq || '')}</select>
          ${recur.freq ? `<label class="check-line small">every <input type="number" min="1" max="99" value="${U.esc(recur.interval || 1)}" style="width:80px" data-change="t-recur" data-id="${t.id}" data-k="interval" aria-label="Interval"> ${U.esc({ daily: 'day(s)', weekly: 'week(s)', monthly: 'month(s)', yearly: 'year(s)' }[recur.freq])}</label>` : ''}</div>
          ${recur.freq ? '<p class="muted small" style="margin:6px 0 0">Checking it off records the completion and moves the dates forward.</p>' : ''}</div>
        <div class="fld"><label for="tN">Notes</label><textarea id="tN" rows="3" data-change="t-field" data-id="${t.id}" data-k="notes" placeholder="Working notes, context, what you tried…">${U.esc(t.notes || '')}</textarea></div>
        <div class="fld"><label for="tPa">Subtask of</label><select id="tPa" data-change="t-parent" data-id="${t.id}"><option value="">Not a subtask</option>${others.concat(M.tasks().filter((x) => !M.isOpen(x) && x.id === t.parentId)).filter((x) => !desc.has(x.id)).map((x) => `<option value="${x.id}" ${t.parentId === x.id ? 'selected' : ''}>${U.esc(M.displayTitle(x))}</option>`).join('')}</select></div>
        <div class="dr-sec"><h3>Links</h3>${UI.links(t)}</div>
        <div class="dr-sec"><h3>Attachments</h3>${UI.attachments(t)}</div>
        ${HQ.views.notes.about(t)}
        ${(t.completions || []).length ? `<div class="dr-sec"><h3>Completion history</h3><ul class="hist">${t.completions.slice().reverse().map((c) => `<li><time>${U.esc(U.fmtStamp(c.at))}</time>Completed${c.due ? ' (was due ' + U.esc(U.fmtDate(c.due, { rel: false })) + ')' : ''}</li>`).join('')}</ul></div>` : ''}
        <div class="dr-sec"><h3>History</h3><ul class="hist">${(t.history || []).slice().reverse().map((h) => `<li><time>${U.esc(U.fmtStamp(h.at))}</time>${U.esc(h.text)}</li>`).join('')}</ul></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${t.deleted ? `<button class="btn" data-act="t-restore" data-id="${t.id}">${U.icon('undo')} Restore from Trash</button>` : M.isArchived(t) ? `<button class="btn" data-act="t-unarchive" data-id="${t.id}">${U.icon('undo')} Restore from archive</button>` : `<button class="btn" data-act="t-archive" data-id="${t.id}">${U.icon('archive')} Archive</button>`}
        ${proj ? `<a class="btn ghost" href="#open-${proj.id}" data-keep="1">${U.icon('projects')} Open project</a>` : ''}</div>
        <p class="muted small">Created ${U.esc(U.fmtStamp(t.createdAt))} · updated ${U.esc(U.fmtStamp(t.updatedAt))}</p>
      </div>`;
    };
    const h = draw(); if (!h) return;
    UI.drawer.open(h, { label: 'Task details', onClose: () => { HQ.app.drawerRefresh = null; const hs = location.hash; if (/^#(tasks-[a-z0-9]{8,}|open-)/.test(hs) && HQ.app.view === 'tasks') history.replaceState(null, '', '#tasks'); } });
    autosize();
    HQ.app.drawerRefresh = () => { const a = document.activeElement; const d = document.getElementById('drawer'); if (a && d.contains(a) && a.dataset.change && a.matches('input:not([type=checkbox]),textarea')) return; const fid = a && d.contains(a) ? a.id : ''; const y = d.scrollTop; const n = draw(); if (!n) { UI.drawer.close(); return; } d.innerHTML = n; d.scrollTop = y; autosize(); if (fid) document.getElementById(fid)?.focus({ preventScroll: true }); };
  };
  const autosize = () => { const t = document.getElementById('tT'); if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; t.oninput = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }; } };

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  A['t-mode'] = (el) => { st.mode = el.dataset.m; history.replaceState(null, '', '#tasks-' + st.mode); rr(); };
  A['t-q'] = U.debounce((el) => { st.q = el.value; const b = document.getElementById('tbody'); if (b) b.innerHTML = body(); bindBoard(); }, 180);
  A['t-proj'] = (el) => { st.proj = el.value; rr(); };
  A['t-tag'] = (el) => { st.tag = el.value; rr(); };
  A['t-showdone'] = (el) => { st.showDone = el.checked; rr(); };
  A['t-cal'] = (el) => { const d = +el.dataset.d; st.month = d === 0 ? U.today().slice(0, 7) : U.addMonths(st.month + '-01', d).slice(0, 7); rr(); };
  A['t-cal-day'] = (el, ev) => { if (ev.target.closest('.ev')) return; quickDated(el.dataset.date); };
  async function quickDated(date) {
    const v = await UI.form(`New task due ${U.fmtDate(date, { rel: false })}`, [{ name: 'title', label: 'Title', required: true, autofocus: true }], 'Add task');
    if (v) M.newTask({ title: v.title, dueDate: date, projectId: st.proj });
  }
  A['open-task'] = (el) => V.openTask(el.dataset.id);
  A['open-any'] = (el) => { location.hash = 'open-' + el.dataset.id; };
  A['toggle'] = (el) => {
    const t0 = M.clone(S.get(el.dataset.id));
    const r = M.toggleTask(el.dataset.id);
    if (!r) return;
    if (r.recurring) UI.toast(`Done. Next one: ${U.fmtDate(r.next)}`, { undo: () => S.put(t0) });
    else if (M.isDone(r.task)) UI.toast(`Completed: ${U.clip(r.task.title, 50)}`, { undo: () => S.put(t0) });
  };
  A['t-quick'] = () => {
    const i = document.getElementById('tq'); const title = i.value.trim(); if (!title) throw new HQ.ValidationError('Type a title for the task first.');
    const tags = (title.match(/(^|\s)#([\p{L}\p{N}_-]+)/gu) || []).map((x) => x.trim().slice(1));
    const t = M.newTask({ title: title.replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, '').trim() || title, tags, projectId: st.proj, status: st.mode === 'waiting' ? 'waiting' : 'next' });
    if (st.mode === 'today') { const p = M.day(U.today()); M.saveDay(U.today(), { priorities: [...(p.priorities || []), t.id] }); }
    i.value = ''; UI.toast(`Added: ${U.clip(t.title, 50)}`, { undo: () => S.purge(t.id) });
    setTimeout(() => document.getElementById('tq')?.focus(), 30);
  };
  A['t-new-full'] = () => { const t = M.newTask({ title: 'New task', projectId: st.proj }); V.openTask(t.id); setTimeout(() => { const e = document.getElementById('tT'); if (e) { e.focus(); e.select(); } }, 60); };
  A['t-field'] = (el) => {
    const t = M.clone(S.get(el.dataset.id)); const k = el.dataset.k; let v = el.value;
    if (k === 'tags') v = U.parseTags(v); else if (k === 'estMin' || k === 'actualMin') v = v === '' ? '' : Math.max(0, Math.round(Number(v)));
    else if (k === 'title') { v = v.replace(/\n/g, ' ').trim(); if (!v) { el.value = t.title; throw new HQ.ValidationError('A task needs a title. The previous title was kept.'); } }
    else v = typeof v === 'string' ? v.trim() : v;
    if (JSON.stringify(t[k]) === JSON.stringify(v)) return;
    const labels = { title: 'Renamed', dueDate: 'Deadline', startDate: 'Start date', priority: 'Priority', estMin: 'Estimate', actualMin: 'Other time logged', size: 'Size', focusCat: 'Focus category', category: 'Category', tags: 'Tags', body: 'Description edited', notes: 'Notes edited', waitingOn: 'Waiting on' };
    const prev = t[k]; t[k] = v; if (k === 'dueDate') HQ.plan.noteMove(t, prev, v);
    if (k === 'objectiveId') M.log(t, v ? `Linked to the objective “${M.displayTitle(S.get(v))}”` : 'No longer linked to an objective');
    if (k === 'remindDate' || k === 'remindTime') { t.remindDone = false; if (k === 'remindDate') t.remindTime = v ? t.remindTime || '09:00' : ''; if (v) M.log(t, `Reminder: ${U.fmtDate(t.remindDate, { rel: false })} ${t.remindTime}`); }
    if (['dueDate', 'startDate', 'priority', 'waitingOn'].includes(k)) M.log(t, `${labels[k]}: ${v ? (k.endsWith('Date') ? U.fmtDate(v, { rel: false }) : M.label(M.PRIORITY, v)) : 'cleared'}`);
    else if (k === 'title') M.log(t, `Renamed from “${prev}”`);
    try { S.put(t); } catch (e) { el.value = prev ?? ''; throw e; }
  };
  A['t-status'] = (el) => M.setStatus(el.dataset.id, el.value);
  A['t-move'] = (el) => { M.moveTask(el.dataset.id, el.value); UI.toast(el.value ? `Moved to ${M.displayTitle(S.get(el.value))}` : 'Removed from project'); };
  A['t-parent'] = (el) => {
    const t = M.clone(S.get(el.dataset.id)); const p = el.value;
    if (p && M.wouldCycle(t.id, p)) { el.value = t.parentId || ''; throw new HQ.ValidationError('That would put the task inside itself.'); }
    t.parentId = p; if (p && !t.projectId) t.projectId = S.get(p).projectId || '';
    M.log(t, p ? `Made a subtask of “${M.displayTitle(S.get(p))}”` : 'No longer a subtask'); S.put(t);
  };
  A['t-add-sub'] = (el) => {
    const i = el.querySelector('input'); const title = i.value.trim(); if (!title) throw new HQ.ValidationError('Type the subtask first.');
    const p = S.get(el.dataset.id); M.newTask({ title, parentId: p.id, projectId: p.projectId, order: Date.now() });
    setTimeout(() => document.getElementById('tSub')?.focus(), 40);
  };
  A['t-dep-add'] = (el) => {
    const id = el.dataset.id, dep = el.value; if (!dep) return;
    if (M.depCycle(id, dep)) { el.value = ''; throw new HQ.ValidationError('That task already depends on this one, so it would wait forever.'); }
    const t = M.clone(S.get(id)); t.deps = [...new Set([...(t.deps || []), dep])]; M.log(t, `Now waits for “${M.displayTitle(S.get(dep))}”`); S.put(t);
  };
  A['t-dep-del'] = (el) => { const t = M.clone(S.get(el.dataset.id)); t.deps = (t.deps || []).filter((d) => d !== el.dataset.dep); S.put(t); };
  A['t-recur'] = (el) => {
    const t = M.clone(S.get(el.dataset.id)); const r = { ...(t.recur || {}) };
    if (el.dataset.k === 'freq') { if (!el.value) { t.recur = null; M.log(t, 'No longer repeats'); S.put(t); return; } r.freq = el.value; r.interval = r.interval || 1; }
    else r.interval = Math.max(1, Math.min(99, Number(el.value) || 1));
    t.recur = r; M.log(t, `Repeats ${M.label(M.RECUR, r.freq).toLowerCase()}${r.interval > 1 ? ' every ' + r.interval : ''}`); S.put(t);
  };
  A['t-plan'] = (el) => {
    const td = U.today(); const p = M.day(td); const set = new Set(p.priorities || []);
    set.has(el.dataset.id) ? set.delete(el.dataset.id) : set.add(el.dataset.id);
    M.saveDay(td, { priorities: [...set] });
    UI.toast(set.has(el.dataset.id) ? 'Added to today’s priorities' : 'Removed from today’s priorities');
  };
  A['t-focus'] = (el) => { if (HQ.views.focus) { HQ.views.focus.current = el.dataset.id; UI.drawer.close(); HQ.app.go('focus'); } else UI.toast('Focus mode arrives with the daily planning section.'); };
  A['t-trash'] = (el) => {
    const id = el.dataset.id; const subs = M.subtasks(id);
    M.trash(id); UI.drawer.close(); HQ.app.render();
    UI.toast(`Moved to Trash${subs.length ? ' (its subtasks stay where they are)' : ''}`, { undo: () => M.restore(id) });
  };
  A['t-restore'] = (el) => { M.restore(el.dataset.id); UI.toast('Restored'); };
  A['t-archive'] = (el) => { const id = el.dataset.id; M.setArchived(id, true); UI.drawer.close(); UI.toast('Archived', { undo: () => M.setArchived(id, false) }); };
  A['t-unarchive'] = (el) => { M.setArchived(el.dataset.id, false); UI.toast('Restored from archive'); };

  /* ---------- bulk actions (each change keeps an undo) ---------- */
  const selected = () => [...st.sel].map(S.get).filter((t) => t && !t.deleted);
  const bulk = (label, fn) => { const xs = selected(); if (!xs.length) return; const before = xs.map(M.clone); const after = xs.map((t) => { const c = M.clone(t); fn(c); return c; }); S.tx(after); UI.toast(`${U.plural(xs.length, 'task')}: ${label}`, { undo: () => S.tx(before) }); };
  A['t-selecting'] = () => { st.selecting = !st.selecting; st.sel.clear(); rr(); };
  A['t-sel'] = (el) => { el.checked ? st.sel.add(el.dataset.id) : st.sel.delete(el.dataset.id); rr(); };
  A['t-bulk-clear'] = () => { st.sel.clear(); rr(); };
  A['t-bulk'] = (el) => {
    const k = el.dataset.k, v = el.value; if (!v) return;
    if (k === 'status') bulk(M.label(M.TASK_STATUS, v), (t) => { if (t.status === v) return; if (v === 'completed') { t.completedAt = U.nowIso(); t.completions = [...(t.completions || []), { at: t.completedAt }]; } else delete t.completedAt; if (v === 'waiting' && !t.waitingSince) t.waitingSince = U.today(); t.prevStatus = t.status; t.status = v; M.log(t, `Status: ${M.label(M.TASK_STATUS, v)}`); });
    if (k === 'priority') bulk(M.label(M.PRIORITY, v), (t) => { t.priority = v; M.log(t, `Priority: ${M.label(M.PRIORITY, v)}`); });
    if (k === 'projectId') { const pid = v === '__none' ? '' : v; bulk(pid ? `moved to ${M.displayTitle(S.get(pid))}` : 'removed from project', (t) => { t.projectId = pid; M.log(t, pid ? `Moved to project “${M.displayTitle(S.get(pid))}”` : 'Removed from project'); }); }
  };
  A['t-bulk-today'] = () => { const td = U.today(); const p = M.day(td); M.saveDay(td, { priorities: [...new Set([...(p.priorities || []), ...st.sel])] }); UI.toast(`${U.plural(st.sel.size, 'task')} added to today’s list (no dates added)`); };
  A['t-bulk-archive'] = () => { bulk('archived', (t) => { t.prevStatus = t.status; t.status = 'archived'; t.archived = true; M.log(t, 'Archived'); }); st.sel.clear(); };
  A['t-bulk-trash'] = () => { bulk('moved to Trash', (t) => { t.deleted = true; t.deletedAt = U.nowIso(); }); st.sel.clear(); };

  /* Board drag & drop */
  function bindBoard() {
    const main = document.getElementById('main');
    main.querySelectorAll('[data-drag]').forEach((c) => {
      c.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', c.dataset.drag); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
      c.addEventListener('dragend', () => c.classList.remove('dragging'));
    });
    main.querySelectorAll('[data-col]').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drop'); });
      col.addEventListener('dragleave', () => col.classList.remove('drop'));
      col.addEventListener('drop', UI.guard((e) => { e.preventDefault(); col.classList.remove('drop'); const id = e.dataTransfer.getData('text/plain'); if (id && S.get(id) && S.get(id).status !== col.dataset.col) { const before = M.clone(S.get(id)); const t = M.setStatus(id, col.dataset.col); UI.toast(`Moved to ${M.label(M.TASK_STATUS, t.status)}`, { undo: () => S.put(before) }); } }));
    });
  }
  V.bindBoard = bindBoard;
  V.after = () => { if (st.mode === 'board') bindBoard(); };
})();
