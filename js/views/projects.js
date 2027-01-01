/* Guerra HQ — Projects: outcomes that need several actions. Each has its own dashboard, board, timeline and calendar. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { status: 'open', tab: 'overview', month: U.today().slice(0, 7) };
  const V = (HQ.views.projects = { title: 'Projects' });
  const TABS = [['overview', 'Overview'], ['tasks', 'Tasks'], ['board', 'Board'], ['timeline', 'Timeline'], ['calendar', 'Calendar'], ['notes', 'Notes'], ['history', 'History']];

  V.render = (arg) => {
    const p = arg && S.get(arg);
    if (p && p.type === 'project') return page(p);
    st.learn = arg === 'learning';
    const all = M.projects(true).filter((x) => !!x.learning === st.learn);
    const xs = all.filter((x) => (st.status === 'open' ? ['active', 'planning', 'on_hold'].includes(x.status) && !x.archived : st.status === 'all' ? true : x.status === st.status));
    const top = xs.filter((x) => !x.parentId || !xs.some((y) => y.id === x.parentId));
    const cnt = (k) => all.filter((x) => (k === 'open' ? ['active', 'planning', 'on_hold'].includes(x.status) && !x.archived : k === 'all' ? true : x.status === k)).length;
    return `<header class="ph"><div><h1>Projects</h1><p>${st.learn ? 'What you are learning, with a level to reach and milestones on the way.' : 'Projects keep their tasks, notes and history even when they are quiet. Nothing is archived unless you choose to.'}</p></div>
      <div class="ph-actions">${st.learn ? `<button class="btn primary" data-act="le-new">${U.icon('plus')} New learning path</button>` : `<button class="btn primary" data-act="p-new">${U.icon('plus')} New project</button>`}</div></header>
    <div class="toolbar" style="margin-bottom:8px"><nav class="seg" aria-label="Kind"><a href="#projects" class="${st.learn ? '' : 'on'}">Projects</a><a href="#projects-learning" class="${st.learn ? 'on' : ''}">Learning</a></nav></div>
    <div class="toolbar"><div class="seg" role="tablist">${[['open', 'In motion'], ...M.PROJECT_STATUS, ['all', 'All']].map(([k, l]) => `<button role="tab" class="${st.status === k ? 'on' : ''}" aria-selected="${st.status === k}" data-act="p-status-filter" data-s="${k}">${l} <span class="muted">${cnt(k)}</span></button>`).join('')}</div></div>
    ${st.learn ? HQ.learning.list(st.status) : top.length ? `<div class="pgrid">${top.sort((a, b) => (M.PRI_RANK[a.priority] - M.PRI_RANK[b.priority]) || (a.dueDate || '9').localeCompare(b.dueDate || '9')).map(pcard).join('')}</div>` : UI.empty('No projects here', 'A project is any outcome that needs more than one step.', `<button class="btn sm primary" data-act="p-new">${U.icon('plus')} New project</button>`)}`;
  };
  function pcard(p) {
    const pr = M.progress(p.id), na = M.nextAction(p.id), subs = S.live('project').filter((x) => x.parentId === p.id && !x.deleted);
    return `<a class="pcard" href="#open-${p.id}" data-keep="1">
      <span class="pcard-h"><b>${U.esc(p.title)}</b>${UI.statusPill(p.status, M.PROJECT_STATUS)}</span>
      ${p.objectives || p.body ? `<span class="sn">${U.esc(U.clip(p.objectives || p.body, 120))}</span>` : ''}
      <span class="prog" aria-label="${pr.pct}% complete"><i style="width:${pr.pct}%"></i></span>
      <span class="trow-meta"><span>${pr.done}/${pr.total} tasks</span>${p.dueDate ? `<span>${U.icon('flag')}${U.esc(U.fmtDate(p.dueDate))}</span>` : ''}${subs.length ? `<span>${U.plural(subs.length, 'subproject')}</span>` : ''}${UI.pri(p.priority)}</span>
      <span class="pcard-next">${na ? `${U.icon('right')}Next: ${U.esc(na.title)}` : '<span class="muted">No next action</span>'}</span></a>`;
  }

  /* ---------- project page ---------- */
  function page(p) {
    const pp = p.learning && M.pathProgress(p), pr = pp || M.progress(p.id); const parents = M.projects(true).filter((x) => x.id !== p.id && !M.wouldCycle(p.id, x.id));
    return `<div class="toolbar"><a class="btn sm ghost" href="#projects${p.learning ? '-learning' : ''}">${U.icon('left')} ${p.learning ? 'Learning' : 'Projects'}</a>${p.parentId && S.get(p.parentId) ? `<span class="muted small">Part of <a href="#open-${p.parentId}">${U.esc(M.displayTitle(S.get(p.parentId)))}</a></span>` : ''}</div>
    ${p.deleted ? `<div class="card" style="margin-bottom:12px">This project is in Trash; its tasks are untouched. <button class="btn sm" data-act="p-restore" data-id="${p.id}">Restore</button></div>` : ''}
    <header class="proj-h">
      <label class="sr" for="pT">Project name</label><input id="pT" class="note-title" value="${U.esc(p.title)}" data-change="p-field" data-id="${p.id}" data-k="title">
      <div class="proj-meta">
        <label>Status <select data-change="p-field" data-id="${p.id}" data-k="status">${UI.opts(M.PROJECT_STATUS, p.status)}</select></label>
        <label>Priority <select data-change="p-field" data-id="${p.id}" data-k="priority">${UI.opts(M.PRIORITY, p.priority || 'none')}</select></label>
        <label>Start <input type="date" value="${U.esc(p.startDate)}" data-change="p-field" data-id="${p.id}" data-k="startDate"></label>
        <label>Deadline <input type="date" value="${U.esc(p.dueDate)}" data-change="p-field" data-id="${p.id}" data-k="dueDate"></label>
        <span class="proj-prog"><span class="prog"><i style="width:${pr.pct}%"></i></span><span class="small muted">${pr.pct}% · ${pp ? U.esc(pp.how) : `${pr.done}/${pr.total} tasks`}</span></span>
      </div>${p.status === 'completed' ? `<div class="chips" style="margin-top:10px"><button class="btn sm" data-act="j-from" data-project="${p.id}">${U.icon('journal')} Write about it in the Journal</button>${M.rewards().filter((r) => r.special && r.special.projectId === p.id && M.rewardState(r) !== 'cancelled' && !M.redemption(r)).map((r) => `<a class="btn sm" href="#open-${r.id}">${U.icon('gift')} Reward waiting: ${U.esc(r.title)}</a>`).join('')}</div>` : ''}
    </header>
    <div class="toolbar"><div class="seg" role="tablist" aria-label="Project views">${TABS.map(([k, l]) => `<button role="tab" class="${st.tab === k ? 'on' : ''}" aria-selected="${st.tab === k}" data-act="p-tab" data-t="${k}">${l}</button>`).join('')}</div></div>
    <div>${tab(p, parents)}</div>`;
  }
  const quickAdd = (p) => `<form class="quick-add" data-submit="p-add-task" data-id="${p.id}"><label class="sr" for="pq">New task in this project</label><input id="pq" placeholder="Add a task to ${U.esc(p.title)}" autocomplete="off"><button class="btn primary" type="submit">Add</button></form>`;
  /* Project time is aggregated from session records of its tasks (and subprojects), never a stored counter. */
  function focusCard(p) {
    const Q = HQ.quest; const f = Q.projectFocus(p.id); const all = M.projectTasks(p.id, true);
    const rows = [...f.perTask.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const weeks = []; const ws = U.weekStart(U.today()); for (let i = 7; i >= 0; i--) { const w = U.addDays(ws, -7 * i); weeks.push({ w, m: f.sessions.filter((s) => U.weekStart(Q.dOf(s.start)) === w).reduce((n, s) => n + Q.creditSec(s), 0) / 60 }); }
    const max = Math.max(1, ...weeks.map((x) => x.m));
    return `<section class="card section"><div class="card-h"><h2>${U.icon('focus')} Focus time</h2><a class="small" href="#progress-${p.id}">Analytics</a></div>
      <div class="stats"><a href="#progress-${p.id}"><b>${U.esc(U.fmtMin(Math.round(f.sec / 60)) || '0m')}</b><span>focused</span></a><a href="#progress-${p.id}"><b>${f.completed}</b><span>focus rounds</span></a><a href="#projects-${p.id}" data-act="p-tab" data-t="tasks"><b>${all.filter(M.isDone).length}</b><span>tasks completed</span></a><a href="#projects-${p.id}" data-act="p-tab" data-t="tasks"><b>${all.filter(M.isOpen).length}</b><span>tasks pending</span></a></div>
      ${f.sec ? `<div class="spark" role="img" aria-label="Focused time over the last 8 weeks">${weeks.map((x) => `<span title="Week of ${U.esc(U.fmtDate(x.w, { rel: false }))}: ${U.esc(U.fmtMin(Math.round(x.m)) || '0m')}"><i style="height:${Math.max(x.m ? 6 : 0, (100 * x.m) / max).toFixed(0)}%"></i></span>`).join('')}</div><p class="muted small" style="margin:4px 0 8px">Last 8 weeks</p>
      <ul class="mini">${rows.map(([tid, sec]) => { const t = tid && S.get(tid); return `<li>${t ? `<button class="t linkish" data-act="open-task" data-id="${tid}">${U.esc(t.title)}</button>` : `<span class="t">${tid ? 'Deleted task' : 'The project in general'}</span>`}<span class="m">${U.esc(U.fmtMin(Math.round(sec / 60)) || '<1m')}</span></li>`; }).join('')}</ul>` : '<p class="muted small">No focus rounds yet. Start one from the timer with this project.</p>'}
      <a class="btn sm" href="#timer" data-act="p-focus" data-id="${p.id}">${U.icon('play')} Focus on this project</a></section>`;
  }
  A['p-focus'] = (el) => { const T = HQ.timer; const s = T.state(); if (!T.RUNNING.includes(s.phase)) T.setup({ projectId: el.dataset.id, taskId: '' }); HQ.app.go('timer'); };
  function tab(p, parents) {
    const tasks = M.projectTasks(p.id).filter((t) => !t.archived && t.status !== 'archived');
    const open = tasks.filter(M.isOpen).sort(M.taskSort), done = tasks.filter(M.isDone).sort(U.byKey('completedAt', -1));
    const ul = (xs) => `<ul class="tlist">${xs.map((t) => UI.taskRow(t, { hideProject: true })).join('')}</ul>`;
    if (st.tab === 'overview') {
      const na = M.nextAction(p.id); const next = open.filter((t) => t.status !== 'waiting' && !M.blockers(t).length).slice(0, 3);
      const notes = M.projectNotes(p.id); const subs = S.live('project').filter((x) => x.parentId === p.id);
      const ms = (p.milestones || []).slice().sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
      return `<div class="cols"><div>
        <section class="card"><div class="stack-form">
          <div class="fld"><label for="pO">What does done look like?</label><textarea id="pO" rows="3" placeholder="The result this project should leave behind" data-change="p-field" data-id="${p.id}" data-k="objectives">${U.esc(p.objectives || '')}</textarea></div>
          <div class="grid2"><div class="fld"><label for="pLA">Area of life</label><select id="pLA" data-change="p-field" data-id="${p.id}" data-k="lifeArea"><option value="">Automatic: ${U.esc(HQ.plan.areaOf({ projectId: p.lifeArea ? '' : p.id, cat: p.focusCat }))}</option>${UI.opts(HQ.plan.areas().map((a) => [a, a]), p.lifeArea || '')}</select></div><div class="fld"><label for="pAl">Hours this week <span class="hint">${U.esc(HQ.plan.fmt(HQ.plan.weekInfo(U.weekStart(U.today())).rows.find((r) => r.p.id === p.id)?.recorded || 0))} recorded</span></label><input id="pAl" type="number" min="0" max="168" step="0.5" value="${(HQ.plan.allocOf(U.weekStart(U.today()))[p.id] || 0) / 60 || ''}" placeholder="not allocated" data-change="cap-alloc" data-w="${U.weekStart(U.today())}" data-id="${p.id}"></div></div>
          <div class="fld"><label for="pOb">Serves the objective</label><select id="pOb" data-change="p-field" data-id="${p.id}" data-k="objectiveId"><option value="">None</option>${M.objectives(true).map((o) => `<option value="${o.id}" ${p.objectiveId === o.id ? 'selected' : ''}>${U.esc(o.title)}</option>`).join('')}</select></div>
          <div class="fld"><label for="pD">Description</label><textarea id="pD" rows="3" data-change="p-field" data-id="${p.id}" data-k="body">${U.esc(p.body || '')}</textarea></div></div></section>
        <section class="card section"><div class="card-h"><h2>${U.icon('right')} Next actions</h2></div>
          ${na ? `<p class="small muted" style="margin:0 0 6px">The next step is <b>${U.esc(na.title)}</b>.</p>` : ''}${next.length ? ul(next) : UI.empty('No next action', 'Add a task below and it becomes the next step.')}
          ${quickAdd(p)}</section>
        <section class="card section"><div class="card-h"><h2>Pending tasks <span class="muted small">${open.length}</span></h2><button class="btn sm ghost" data-act="p-tab" data-t="tasks">All tasks</button></div>${open.length ? ul(open.slice(0, 8)) : '<p class="muted small">Nothing pending.</p>'}</section>
        <section class="card section"><div class="card-h"><h2>Completed <span class="muted small">${done.length}</span></h2></div>${done.length ? ul(done.slice(0, 6)) : '<p class="muted small">Completed tasks will be listed here.</p>'}</section>
      </div><div>
        <section class="card"><div class="card-h"><h2>${U.icon('milestone')} Milestones</h2></div>
          ${ms.length ? `<ul class="tlist">${ms.map((m) => `<li class="trow ${m.done ? 'done' : ''}"><input type="checkbox" class="cbx" data-act="p-ms-toggle" data-id="${p.id}" data-m="${m.id}" ${m.done ? 'checked' : ''} aria-label="Milestone reached"><button class="trow-main" data-act="p-ms-edit" data-id="${p.id}" data-m="${m.id}"><span class="trow-title">${U.esc(m.title)}</span>${m.body ? `<span class="muted small">${U.esc(U.clip(m.body, 120))}</span>` : ''}<span class="trow-meta">${m.status === 'doing' && !m.done ? '<span class="st st-in_progress">In progress</span>' : ''}${m.done && m.doneAt ? `<span>Reached ${U.esc(U.fmtDate(HQ.quest.dOf(m.doneAt)))}</span>` : ''}${m.mediaId && S.get(m.mediaId) ? `<span>${U.icon('library')}${U.esc(U.clip(S.get(m.mediaId).title, 40))}</span>` : ''}${m.date ? `<span class="due ${!m.done && m.date < U.today() ? 'past' : ''}">${U.icon('milestone')}${U.esc(U.fmtDate(m.date))}</span>` : '<span>No date</span>'}</span></button><button class="icon-btn sm" data-act="p-ms-del" data-id="${p.id}" data-m="${m.id}" aria-label="Remove milestone">${U.icon('x')}</button></li>`).join('')}</ul>` : '<p class="muted small">Milestones mark meaningful points on the way.</p>'}
          <form class="quick-add" data-submit="p-ms-add" data-id="${p.id}" style="margin-top:8px;flex-wrap:wrap"><input name="t" placeholder="Milestone" aria-label="Milestone name" style="flex:2 1 140px"><input name="d" type="date" aria-label="Milestone date" style="flex:1 1 120px"><button class="btn sm" type="submit">Add</button></form></section>
        ${p.learning ? HQ.learning.card(p) : ''}${focusCard(p)}
        <section class="card section"><div class="card-h"><h2>${U.icon('notes')} Related notes</h2><button class="btn sm ghost" data-act="n-new" data-project="${p.id}">${U.icon('plus')} New</button></div>
          ${notes.length ? `<ul class="mini">${notes.map((n) => `<li><a class="t" href="#open-${n.id}">${U.esc(M.displayTitle(n))}</a><span class="m">${U.esc(U.ago(n.updatedAt))}</span></li>`).join('')}</ul>` : '<p class="muted small">Link a note to this project from the note’s side panel.</p>'}</section>
        <section class="card section"><div class="card-h"><h2>Recent activity</h2></div><ul class="hist">${activity(p).slice(0, 12).map((h) => `<li><time>${U.esc(U.fmtStamp(h.at))}</time>${U.esc(h.text)}</li>`).join('') || '<li class="muted">Nothing yet</li>'}</ul></section>
        <section class="card section"><div class="card-h"><h2>Subprojects</h2><button class="btn sm ghost" data-act="p-new" data-parent="${p.id}">${U.icon('plus')} Add</button></div>
          ${subs.length ? `<ul class="mini">${subs.map((x) => `<li><a class="t" href="#open-${x.id}">${U.esc(x.title)}</a>${UI.statusPill(x.status, M.PROJECT_STATUS)}<span class="m">${M.progress(x.id).pct}%</span></li>`).join('')}</ul>` : '<p class="muted small">Break large outcomes into smaller projects.</p>'}
          <div class="fld" style="margin-top:10px"><label for="pPa">Part of</label><select id="pPa" data-change="p-field" data-id="${p.id}" data-k="parentId"><option value="">Not a subproject</option>${parents.map((x) => `<option value="${x.id}" ${p.parentId === x.id ? 'selected' : ''}>${U.esc(x.title)}</option>`).join('')}</select></div></section>
        <section class="card section"><div class="dr-sec"><h3>References</h3>${UI.links(p)}</div><div class="dr-sec" style="margin-top:12px"><h3>Attachments</h3>${UI.attachments(p)}</div>
          <div class="fld" style="margin-top:12px"><label for="pFC">Focus category <span class="hint">for Progress</span></label><select id="pFC" data-change="p-field" data-id="${p.id}" data-k="focusCat"><option value="">None</option>${UI.opts(HQ.quest.cfg().categories.map((c) => [c, c]), p.focusCat || '')}</select></div>
          <div class="fld" style="margin-top:12px"><label for="pC">Category</label><input id="pC" value="${U.esc(p.category || '')}" data-change="p-field" data-id="${p.id}" data-k="category"></div>
          <div class="fld" style="margin-top:12px"><label for="pG">Tags <span class="hint">comma separated</span></label><input id="pG" value="${U.esc((p.tags || []).join(', '))}" data-change="p-field" data-id="${p.id}" data-k="tags"></div></section>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">${M.isArchived(p) ? `<button class="btn sm" data-act="p-unarchive" data-id="${p.id}">${U.icon('undo')} Restore from archive</button>` : `<button class="btn sm" data-act="p-archive" data-id="${p.id}">${U.icon('archive')} Archive project</button>`}${p.deleted ? '' : `<button class="btn sm ghost" data-act="p-trash" data-id="${p.id}">${U.icon('trash')} Delete</button>`}</div>
      </div></div>`;
    }
    if (st.tab === 'tasks') return `${quickAdd(p)}${open.length ? `<h3 class="group-h">Open <span class="n">${open.length}</span></h3>${ul(open)}` : UI.empty('No open tasks', 'Add the first step above.')}${done.length ? `<h3 class="group-h">Completed <span class="n">${done.length}</span></h3>${ul(done)}` : ''}`;
    if (st.tab === 'board') {
      const cols = M.TASK_STATUS.filter(([k]) => !['cancelled', 'archived'].includes(k));
      return `${quickAdd(p)}<div class="board">${cols.map(([k, l]) => { const xs = tasks.filter((t) => t.status === k).sort(M.taskSort); return `<section class="col" data-col="${k}" aria-label="${l}"><div class="col-h"><span>${l}</span><span class="muted">${xs.length}</span></div>${xs.map((t) => `<article class="kcard" draggable="true" data-drag="${t.id}">${UI.check(t)}<div style="flex:1;display:grid">${UI.taskRow(t, { hideProject: true }).replace(/^[\s\S]*?(<button class="trow-main"[\s\S]*?<\/button>)[\s\S]*$/, '$1')}<label class="sr" for="pks-${t.id}">Status</label><select id="pks-${t.id}" data-change="t-status" data-id="${t.id}">${UI.opts(M.TASK_STATUS, t.status)}</select></div></article>`).join('')}</section>`; }).join('')}</div>`;
    }
    if (st.tab === 'timeline') return timeline(p, tasks);
    if (st.tab === 'calendar') return HQ.views.tasks.monthGrid(st.month, (d) => [
      ...(p.milestones || []).filter((m) => m.date === d).map((m) => ({ id: p.id, title: '◆ ' + m.title, cls: 'ms', act: 'p-noop' })),
      ...tasks.filter((t) => t.dueDate === d).map((t) => ({ id: t.id, title: t.title, cls: 'task' + (M.isDone(t) ? ' done' : ''), act: 'open-task' })),
    ], 'p-cal');
    if (st.tab === 'notes') { const notes = M.projectNotes(p.id); return `<div class="toolbar"><button class="btn primary sm" data-act="n-new" data-project="${p.id}">${U.icon('plus')} New note in this project</button></div>${notes.length ? `<ul class="ncards">${notes.map((n) => `<li class="ncard"><a href="#open-${n.id}" data-keep="1"><span class="ncard-h"><b>${U.esc(M.displayTitle(n))}</b></span><span class="sn">${U.esc(U.clip(U.htmlToText(n.html), 160))}</span></a></li>`).join('')}</ul>` : UI.empty('No notes yet', 'Notes linked to this project appear here.')}`; }
    if (st.tab === 'history') return `<section class="card"><ul class="hist" style="max-height:none">${activity(p).map((h) => `<li><time>${U.esc(U.fmtStamp(h.at))}</time>${U.esc(h.text)}</li>`).join('')}</ul></section>`;
    return '';
  }
  function activity(p) {
    const out = (p.history || []).map((h) => ({ ...h }));
    for (const t of M.projectTasks(p.id)) for (const h of t.history || []) out.push({ at: h.at, text: `${t.title}: ${h.text}` });
    for (const n of M.projectNotes(p.id)) out.push({ at: n.updatedAt, text: `Note edited: ${M.displayTitle(n)}` });
    return out.sort((a, b) => (a.at < b.at ? 1 : -1));
  }
  function timeline(p, tasks) {
    const td = U.today();
    const items = [
      ...tasks.filter((t) => t.startDate || t.dueDate).map((t) => ({ id: t.id, title: t.title, s: t.startDate || t.dueDate, e: t.dueDate || t.startDate, kind: 'task', done: M.isDone(t) })),
      ...(p.milestones || []).filter((m) => m.date).map((m) => ({ id: m.id, title: m.title, s: m.date, e: m.date, kind: 'ms', done: m.done })),
    ];
    const dates = [p.startDate, p.dueDate, td, ...items.flatMap((i) => [i.s, i.e])].filter(U.isDate).sort();
    if (!items.length) return UI.empty('Nothing on the timeline yet', 'Give tasks a start date or deadline, or add milestones with dates. Undated tasks are fine — they just do not appear here.');
    const a = U.addDays(dates[0], -2), b = U.addDays(dates[dates.length - 1], 3), span = Math.max(1, U.diffDays(a, b));
    const x = (d) => (100 * U.diffDays(a, d)) / span;
    const weeks = []; for (let w = U.weekStart(td); w <= b && weeks.length < 26; w = U.addDays(w, 7)) weeks.push(w);
    const months = []; let m = a.slice(0, 7) + '-01'; while (m <= b) { if (m >= a) months.push(m); m = U.addMonths(m, 1); }
    return `<div class="tl" role="list">
      <div class="tl-axis">${months.map((mm) => `<span style="left:${x(mm)}%">${U.MON[+mm.slice(5, 7) - 1]}${mm.slice(5, 7) === '01' ? ' ' + mm.slice(0, 4) : ''}</span>`).join('')}<i class="tl-today" style="left:${x(td)}%" title="Today"></i></div>
      ${p.startDate || p.dueDate ? `<div class="tl-row" role="listitem"><span class="tl-l"><b>${U.esc(p.title)}</b></span><span class="tl-track"><span class="tl-bar proj" style="left:${x(p.startDate || a)}%;width:${Math.max(0.8, x(p.dueDate || b) - x(p.startDate || a))}%"></span></span></div>` : ''}
      <div class="tl-row" role="listitem"><span class="tl-l"><a href="#focus-capacity">All work, by week</a></span><span class="tl-track">${weeks.map((w) => { const i = HQ.plan.weekInfo(w), s = w < a ? a : w, e = U.addDays(w, 7) > b ? b : U.addDays(w, 7); return `<span class="tl-load ${HQ.plan.LEVELS[i.level][1]}" style="left:${x(s)}%;width:${Math.max(0.5, x(e) - x(s) - 0.3)}%" title="${U.esc(`Week of ${U.fmtDate(w, { rel: false })}: ${HQ.plan.LEVELS[i.level][0].toLowerCase()}, ${HQ.plan.fmt(i.load)} of ${HQ.plan.fmt(i.after)}`)}"></span>`; }).join('')}</span></div>
      ${items.sort((i, j) => (i.s < j.s ? -1 : 1)).map((i) => `<div class="tl-row" role="listitem"><span class="tl-l">${i.kind === 'ms' ? U.icon('milestone') : ''}${i.kind === 'task' ? `<button class="linkish" data-act="open-task" data-id="${i.id}">${U.esc(i.title)}</button>` : U.esc(i.title)}</span><span class="tl-track">${i.kind === 'ms' ? `<span class="tl-ms ${i.done ? 'done' : ''}" style="left:${x(i.s)}%" title="${U.esc(U.fmtDate(i.s))}"></span>` : `<span class="tl-bar ${i.done ? 'done' : ''}" style="left:${x(i.s)}%;width:${Math.max(0.8, x(i.e) - x(i.s) + 100 / span)}%" title="${U.esc(U.fmtDate(i.s) + (i.e !== i.s ? ' – ' + U.fmtDate(i.e) : ''))}"></span>`}</span></div>`).join('')}
    </div>`;
  }
  V.after = (main, arg) => { if (st.tab === 'board' && arg) HQ.views.tasks.bindBoard && HQ.views.tasks.bindBoard(); };

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  A['p-status-filter'] = (el) => { st.status = el.dataset.s; rr(); };
  A['p-tab'] = (el) => { st.tab = el.dataset.t; rr(); };
  A['p-noop'] = () => {};
  A['p-cal'] = (el) => { const d = +el.dataset.d; st.month = d === 0 ? U.today().slice(0, 7) : U.addMonths(st.month + '-01', d).slice(0, 7); rr(); };
  A['p-cal-day'] = () => {};
  A['p-new'] = async (el) => {
    const v = await UI.form(el.dataset.parent ? 'New subproject' : 'New project', [
      { name: 'title', label: 'Name', required: true, autofocus: true },
      { name: 'objectives', label: 'Objective', type: 'textarea', rows: 2, placeholder: 'What does done look like? (optional)' },
      { name: 'status', label: 'Status', type: 'select', value: 'active', options: M.PROJECT_STATUS.filter(([k]) => k !== 'archived') },
      { name: 'dueDate', label: 'Deadline', type: 'date', hint: 'optional' },
    ], 'Create project');
    if (!v) return;
    const p = M.newProject({ title: v.title, objectives: v.objectives, status: v.status, dueDate: v.dueDate, parentId: el.dataset.parent || '' });
    st.tab = 'overview'; HQ.app.go('projects', p.id);
  };
  A['p-field'] = (el) => {
    const p = M.clone(S.get(el.dataset.id)); const k = el.dataset.k; let v = el.value;
    if (k === 'tags') v = U.parseTags(v); else v = v.trim();
    if (k === 'title' && !v) { el.value = p.title; throw new HQ.ValidationError('A project needs a name. The previous name was kept.'); }
    if (k === 'parentId' && v && M.wouldCycle(p.id, v)) { el.value = p.parentId || ''; throw new HQ.ValidationError('A project cannot be inside its own subproject.'); }
    if (JSON.stringify(p[k]) === JSON.stringify(v)) return;
    const prev = p[k]; p[k] = v;
    const what = { status: `Status: ${M.label(M.PROJECT_STATUS, v)}`, priority: `Priority: ${M.label(M.PRIORITY, v)}`, dueDate: v ? `Deadline: ${U.fmtDate(v, { rel: false })}` : 'Deadline cleared', startDate: v ? `Start: ${U.fmtDate(v, { rel: false })}` : 'Start date cleared', title: `Renamed from “${prev}”`, objectives: 'Objective updated', body: 'Description updated', parentId: v ? `Now part of “${M.displayTitle(S.get(v))}”` : 'No longer a subproject' }[k];
    if (what) M.log(p, what);
    if (k === 'status') { p.archived = v === 'archived'; if (v === 'completed') p.completedAt = p.completedAt || U.nowIso(); else delete p.completedAt; }
    try { S.put(p); } catch (e) { el.value = prev ?? ''; throw e; }
  };
  A['p-add-task'] = (el) => {
    const i = el.querySelector('input'); const title = i.value.trim(); if (!title) throw new HQ.ValidationError('Type the task first.');
    M.newTask({ title, projectId: el.dataset.id }); i.value = '';
    setTimeout(() => document.getElementById('pq')?.focus(), 30);
  };
  A['p-ms-add'] = (el) => {
    const t = el.elements.t.value.trim(), d = el.elements.d.value; if (!t) throw new HQ.ValidationError('Give the milestone a name.');
    if (d && !U.isDate(d)) throw new HQ.ValidationError('That date is not valid.');
    const p = M.clone(S.get(el.dataset.id)); p.milestones = [...(p.milestones || []), { id: U.uid(), title: t, date: d, done: false }]; M.log(p, `Milestone added: ${t}`); S.put(p);
  };
  V.reach = (pid, mid, on) => { const p = M.clone(S.get(pid)); const m = p.milestones.find((x) => x.id === mid); if (!m || m.done === on) return; m.done = on; if (on) m.doneAt = U.nowIso(); else delete m.doneAt; M.log(p, `${on ? 'Milestone reached' : 'Milestone reopened'}: ${m.title}`); S.put(p); if (on && p.learning && M.noticeOn('learning') && !M.quietNow()) UI.toast(`Learning milestone reached: ${m.title}`, { undo: () => V.reach(pid, mid, false) }); };
  A['p-ms-toggle'] = (el) => V.reach(el.dataset.id, el.dataset.m, !S.get(el.dataset.id).milestones.find((x) => x.id === el.dataset.m).done);
  A['p-ms-edit'] = async (el) => {
    const { id, m: mid } = el.dataset; const p0 = S.get(id), m0 = p0.milestones.find((x) => x.id === mid); const media = [...new Set([...M.linkedMedia(id), S.get(m0.mediaId)].filter(Boolean))];
    const v = await UI.form('Milestone', [{ name: 'title', label: 'Milestone', required: true, value: m0.title }, { name: 'body', label: 'Description', type: 'textarea', rows: 2, value: m0.body || '' }, { name: 'status', label: 'Status', type: 'select', options: [['todo', 'Not started'], ['doing', 'In progress'], ['done', 'Reached']], value: m0.done ? 'done' : m0.status === 'doing' ? 'doing' : 'todo' }, { name: 'date', label: 'Date', type: 'date', value: m0.date || '', hint: 'optional' }, { name: 'major', label: 'This is a major milestone', type: 'checkbox', value: !!m0.major }, { name: 'doneOn', label: 'Reached on', type: 'date', value: m0.done && m0.doneAt ? HQ.quest.dOf(m0.doneAt) : '', hint: 'when it is reached' },
      ...(media.length ? [{ name: 'mediaId', label: 'Done with this Library item', type: 'select', options: [['', 'None'], ...media.map((r) => [r.id, r.title])], value: m0.mediaId || '' }] : []), { name: 'res', label: 'Resources', type: 'textarea', rows: 2, value: (m0.res || []).join('\n'), hint: 'one link or title per line' }, { name: 'notes', label: 'Notes', type: 'textarea', rows: 3, value: m0.notes || '' }], 'Save');
    if (!v) return; if (v.date && !U.isDate(v.date)) throw new HQ.ValidationError('That date is not valid.'); if (v.doneOn && (!U.isDate(v.doneOn) || v.doneOn > U.today())) throw new HQ.ValidationError('It can only have been reached today or earlier.');
    const p = M.clone(S.get(id)), m = p.milestones.find((x) => x.id === mid); if (!m) return; Object.assign(m, { title: v.title.trim(), major: !!v.major, body: v.body, date: v.date, notes: v.notes, res: v.res.split('\n').map((x) => x.trim()).filter(Boolean), status: v.status === 'doing' ? 'doing' : '', mediaId: v.mediaId ?? m.mediaId ?? '' });
    const was = m.done; m.done = v.status === 'done'; if (m.done) { if (!was || (v.doneOn && v.doneOn !== HQ.quest.dOf(m.doneAt))) m.doneAt = v.doneOn && v.doneOn !== U.today() ? new Date(U.parseD(v.doneOn).setHours(12)).toISOString() : U.nowIso(); } else delete m.doneAt; if (was !== m.done) M.log(p, `${m.done ? 'Milestone reached' : 'Milestone reopened'}: ${m.title}`); S.put(p);
  };
  A['p-ms-del'] = (el) => { const p0 = M.clone(S.get(el.dataset.id)); const p = M.clone(p0); p.milestones = p.milestones.filter((x) => x.id !== el.dataset.m); S.put(p); UI.toast('Milestone removed', { undo: () => S.put(p0) }); };
  A['p-archive'] = (el) => { const id = el.dataset.id; M.setArchived(id, true); UI.toast('Project archived. Its tasks and notes are kept with it.', { undo: () => M.setArchived(id, false) }); };
  A['p-unarchive'] = (el) => { M.setArchived(el.dataset.id, false); UI.toast('Project restored'); };
  A['p-trash'] = async (el) => {
    const id = el.dataset.id; const n = M.projectTasks(id).length;
    if (!(await UI.confirm('Move project to Trash?', `The project goes to Trash. Its ${U.plural(n, 'task')} stay${n === 1 ? 's' : ''} in Tasks and keep their link, so restoring the project brings everything back together.`, 'Move to Trash', true))) return;
    M.trash(id); HQ.app.go('projects'); UI.toast('Project moved to Trash', { undo: () => M.restore(id) });
  };
  A['p-restore'] = (el) => { M.restore(el.dataset.id); UI.toast('Project restored'); };
})();
