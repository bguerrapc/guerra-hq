/* Guerra HQ — Today & focus: choose a few priorities, work on one thing, close the day gently. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const V = (HQ.views.focus = { title: 'Today & focus', current: '' });
  const REVIEW = [['done', 'What did I accomplish?'], ['left', 'What remains unfinished?'], ['move', 'What should be moved to another day?'], ['remember', 'What should I remember?'], ['release', 'What can I stop worrying about today?']];
  let date = U.today();

  V.render = (arg) => {
    if (arg === 'capacity') return HQ.command.capacity(); if (arg === 'patterns') return HQ.command.patterns();
    const C = HQ.command; if (arg && U.isDate(arg)) date = arg;
    const td = U.today(), plan = M.day(date), isToday = date === td;
    const pri = (plan.priorities || []).map(S.get).filter((t) => t && !t.deleted);
    const cur = S.get(V.current || plan.current) && !S.get(V.current || plan.current).deleted ? S.get(V.current || plan.current) : pri.find(M.isOpen) || null;
    const candidates = M.tasks().filter((t) => M.isOpen(t) && !(plan.priorities || []).includes(t.id)).sort(M.taskSort);
    const proj = cur && cur.projectId && S.get(cur.projectId);
    const subs = cur ? M.subtasks(cur.id) : [];
    const notes = proj ? M.projectNotes(proj.id).slice(0, 5) : [];
    return `<header class="ph"><div><h1>${isToday ? 'Today & focus' : U.esc(U.fmtLong(date))}</h1><p>${isToday ? 'Pick a few things that matter today. Not everything — just what you choose.' : 'A past or future day plan.'}</p></div>
      <div class="ph-actions"><button class="icon-btn" data-act="f-day" data-d="-1" aria-label="Previous day">${U.icon('left')}</button>${isToday ? '' : '<button class="btn sm" data-act="f-day" data-d="0">Today</button>'}<button class="icon-btn" data-act="f-day" data-d="1" aria-label="Next day">${U.icon('right')}</button></div></header>${C.tabs(isToday ? '' : '-')}
    <div class="cols"><div>
      ${isToday ? '' : C.otherDay(date)}
      <section class="card"><div class="card-h"><h2>${U.icon('sun')} ${isToday ? 'Today’s priorities' : 'Priorities'}</h2><span class="muted small">${pri.filter(M.isDone).length} of ${pri.length} done</span></div>
        ${pri.length ? `<ul class="tlist">${pri.map((t) => UI.taskRow(t, { extra: (x) => `<span class="ord">${isToday ? C.decide(x) : ''}<button class="icon-btn sm ${cur && cur.id === x.id ? 'on' : ''}" data-act="f-current" data-id="${x.id}" aria-label="Focus on this" title="Focus on this">${U.icon('focus')}</button><button class="icon-btn sm" data-act="f-up" data-id="${x.id}" aria-label="Move up">${U.icon('up')}</button><button class="icon-btn sm" data-act="f-remove" data-id="${x.id}" aria-label="Remove from priorities" title="Remove from today’s priorities">${U.icon('x')}</button></span>` })).join('')}</ul>` : UI.empty('No priorities chosen', 'Choose a few below. Choosing does not add any dates.')}
        ${isToday ? C.suggested(date) : ''}
        <form class="quick-add" data-submit="f-add" style="margin-top:12px"><label class="sr" for="fadd">Add a priority</label>
          <select id="fadd"><option value="">Choose an open task…</option>${candidates.map((t) => `<option value="${t.id}">${U.esc(t.title)}${t.projectId && S.get(t.projectId) ? ' · ' + U.esc(M.displayTitle(S.get(t.projectId))) : ''}</option>`).join('')}</select><button class="btn" type="submit">Add</button></form>
        <form class="quick-add" data-submit="f-new"><label class="sr" for="fnew">New task as priority</label><input id="fnew" placeholder="…or type a new one" autocomplete="off"><button class="btn" type="submit">Add</button></form>
      </section>
      ${cur ? `<section class="card section focus-card"><div class="card-h"><h2>${U.icon('focus')} Now</h2>${proj ? `<a class="small" href="#open-${proj.id}">${U.esc(proj.title)}</a>` : ''}</div>
        <div class="focus-now">${UI.check(cur)}<button class="linkish focus-title" data-act="open-task" data-id="${cur.id}">${U.esc(cur.title)}</button></div>
        ${cur.body ? `<p class="small" style="white-space:pre-wrap">${U.esc(U.clip(cur.body, 400))}</p>` : ''}
        <div class="timer">${(() => { const f = HQ.quest.taskFocus(cur.id); const T = HQ.timer; const ts = T.state(); const on = T.isActive(ts) && ts.taskId === cur.id && T.RUNNING.includes(ts.phase); return `<a class="btn ${on ? '' : 'primary'}" href="#timer-task-${cur.id}" data-keep="1">${U.icon(on ? 'clock' : 'play')} ${on ? 'Timer running — open it' : 'Focus with the timer'}</a><span class="muted small">Focused ${U.esc(U.fmtMin(Math.round(f.sec / 60)) || '0m')} in ${U.plural(f.completed, 'round')}${cur.estMin ? ' · estimate ' + U.esc(U.fmtMin(cur.estMin)) : ''}${cur.actualMin ? ' · other time ' + U.esc(U.fmtMin(cur.actualMin)) : ''}</span>`; })()}</div>
        ${subs.length ? `<h3 class="group-h">Subtasks</h3><ul class="tlist">${subs.map((s) => UI.taskRow(s, { hideProject: true })).join('')}</ul>` : ''}
        ${notes.length ? `<h3 class="group-h">Notes from ${U.esc(proj.title)}</h3><ul class="mini">${notes.map((n) => `<li><a class="t" href="#open-${n.id}">${U.esc(M.displayTitle(n))}</a></li>`).join('')}</ul>` : ''}
        ${proj ? `<p class="small muted">Project: ${M.progress(proj.id).pct}% done${proj.dueDate ? ' · deadline ' + U.esc(U.fmtDate(proj.dueDate)) : ''}${proj.objectives ? ' · ' + U.esc(U.clip(proj.objectives, 120)) : ''}</p>` : ''}
      </section>` : ''}
      ${isToday ? C.today() : ''}
    </div><div>
      ${isToday ? C.overview() + C.projects() : ''}
      <section class="card ${isToday ? 'section' : ''}"><div class="card-h"><h2>Intention</h2></div><input value="${U.esc(plan.intention || '')}" placeholder="How do you want this day to go? (optional)" data-change="f-plan" data-k="intention" aria-label="Intention"></section>
      <details class="card section" ${Object.values(plan.review || {}).some(Boolean) ? 'open' : ''}>
        <summary><b>End-of-day review</b> <span class="muted small">optional · <a href="#review">weekly review</a></span></summary>
        ${pri.some(M.isOpen) ? `<div class="unfinished"><p class="small" style="margin:8px 0 4px"><b>Still open:</b> they keep their status and dates — nothing is changed unless you choose.</p><ul class="mini">${pri.filter(M.isOpen).map((t) => `<li><span class="t">${U.esc(t.title)}</span><button class="btn sm" data-act="f-tomorrow" data-id="${t.id}">Tomorrow’s list</button><button class="btn sm ghost" data-act="f-remove" data-id="${t.id}">Let it go today</button></li>`).join('')}</ul></div>` : ''}
        <div class="stack-form" style="margin-top:10px">${REVIEW.map(([k, q]) => `<div class="fld"><label for="rv-${k}">${q}</label><textarea id="rv-${k}" rows="2" data-change="f-review" data-k="${k}">${U.esc((plan.review || {})[k] || '')}</textarea></div>`).join('')}</div>
      </details>
    </div></div>`;
  };

  const plan = () => M.day(date);
  const setPri = (ids) => M.saveDay(date, { priorities: [...new Set(ids)] });
  A['f-day'] = (el) => { const d = +el.dataset.d; if (HQ.app.arg) { HQ.app.arg = ''; history.replaceState(null, '', '#focus'); } date = d === 0 ? U.today() : U.addDays(date, d); HQ.app.render(true); };
  A['f-add'] = () => { const id = document.getElementById('fadd').value; if (!id) throw new HQ.ValidationError('Choose a task to add.'); setPri([...(plan().priorities || []), id]); };
  A['f-new'] = () => { const i = document.getElementById('fnew'); const t = M.newTask({ title: i.value }); setPri([...(plan().priorities || []), t.id]); i.value = ''; };
  A['f-remove'] = (el) => { const before = [...(plan().priorities || [])]; setPri(before.filter((x) => x !== el.dataset.id)); UI.toast('Removed from this day’s list. The task itself is unchanged.', { undo: () => setPri(before) }); };
  A['f-up'] = (el) => { const xs = [...(plan().priorities || [])]; const i = xs.indexOf(el.dataset.id); if (i > 0) { [xs[i - 1], xs[i]] = [xs[i], xs[i - 1]]; setPri(xs); } };
  A['f-current'] = (el) => { V.current = el.dataset.id; M.saveDay(date, { current: el.dataset.id }); };
  A['f-tomorrow'] = (el) => {
    const tm = U.addDays(date, 1); const t = M.day(tm);
    M.saveDay(tm, { priorities: [...new Set([...(t.priorities || []), el.dataset.id])] });
    setPri((plan().priorities || []).filter((x) => x !== el.dataset.id));
    UI.toast('On tomorrow’s list. No date was added to the task.');
  };
  A['f-plan'] = (el) => M.saveDay(date, { [el.dataset.k]: el.value.trim() });
  A['f-review'] = (el) => M.saveDay(date, { review: { ...(plan().review || {}), [el.dataset.k]: el.value } });
})();
