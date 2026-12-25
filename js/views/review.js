/* Guerra HQ — Weekly review: a calm look back and a light plan forward. Optional, never overdue. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, Q = HQ.quest;
  const V = (HQ.views.review = { title: 'Weekly review' });
  const QS = [['wins', 'What went well this week?'], ['moved', 'What moved forward?'], ['stuck', 'What is stuck, and what would unstick it?'], ['next', 'What matters most next week?'], ['release', 'What can I let go of?']];
  let week = '';
  const rec = (w) => S.get('week-' + w) || { id: 'week-' + w, type: 'week', week: w, answers: {}, completedAt: '', tags: [] };

  V.render = (arg) => {
    if (arg && U.isDate(arg)) week = U.weekStart(arg); if (!week) week = U.weekStart(U.today());
    const r = rec(week), end = U.addDays(week, 6), x = Q.index();
    const inW = (d) => d && d >= week && d <= end;
    const done = x.done.filter((e) => inW(e.date));
    const focus = Q.focusSessions().filter((s) => inW(Q.dOf(s.start)));
    const fmin = Math.round(focus.reduce((n, s) => n + Q.creditSec(s), 0) / 60);
    const projs = new Map(); for (const e of done) if (e.t.projectId && S.get(e.t.projectId)) projs.set(e.t.projectId, (projs.get(e.t.projectId) || 0) + 1);
    const nextW = U.addDays(week, 7), nextEnd = U.addDays(week, 13);
    const upcoming = M.tasks().filter((t) => M.isOpen(t) && t.dueDate && t.dueDate >= nextW && t.dueDate <= nextEnd).sort(M.taskSort);
    const waiting = M.tasks().filter((t) => t.status === 'waiting');
    const notes = x.notes.filter((e) => inW(e.date)).length;
    const isThis = week === U.weekStart(U.today());
    return `<header class="ph"><div><h1>Weekly review</h1><p>Week of ${U.esc(U.fmtDate(week, { rel: false }))} – ${U.esc(U.fmtDate(end, { rel: false }))}. Fifteen quiet minutes; skip any question.</p></div>
      <div class="ph-actions"><button class="icon-btn" data-act="rv-week" data-d="-7" aria-label="Previous week">${U.icon('left')}</button>${isThis ? '' : '<button class="btn sm" data-act="rv-week" data-d="0">This week</button>'}<button class="icon-btn" data-act="rv-week" data-d="7" aria-label="Next week">${U.icon('right')}</button></div></header>
    <div class="cols"><div>
      <section class="card"><div class="card-h"><h2>${U.icon('edit')} Reflection</h2>${r.completedAt ? `<span class="st st-completed">Completed ${U.esc(U.fmtDate(Q.dOf(r.completedAt)))}</span>` : ''}</div>
        <div class="stack-form">${QS.map(([k, q]) => `<div class="fld"><label for="rv-${k}">${q}</label><textarea id="rv-${k}" rows="3" data-change="rv-ans" data-k="${k}">${U.esc((r.answers || {})[k] || '')}</textarea></div>`).join('')}</div>
        <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">${r.completedAt ? '<button class="btn" data-act="rv-reopen">Reopen</button>' : '<button class="btn primary" data-act="rv-done">' + U.icon('check') + ' Complete the review</button>'}</div>
      </section></div><div>
      <section class="card"><div class="card-h"><h2>This week</h2></div>
        <div class="stats"><a href="#progress"><b>${done.length}</b><span>tasks completed</span></a><a href="#timer-history"><b>${U.fmtMin(fmin) || '0m'}</b><span>focused</span></a><a href="#projects"><b>${projs.size}</b><span>projects advanced</span></a><a href="#notes"><b>${notes}</b><span>notes created</span></a></div>
        ${projs.size ? `<h3 class="group-h">Projects that moved</h3><ul class="mini">${[...projs.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => `<li><a class="t" href="#open-${id}">${U.esc(M.displayTitle(S.get(id)))}</a><span class="m">${U.plural(n, 'task')}</span></li>`).join('')}</ul>` : ''}
      </section>
      <section class="card section"><div class="card-h"><h2>Next week</h2></div>
        ${upcoming.length ? `<ul class="tlist">${upcoming.slice(0, 8).map((t) => UI.taskRow(t)).join('')}</ul>` : '<p class="muted small">No deadlines next week.</p>'}
        ${waiting.length ? `<p class="small" style="margin-top:10px"><a href="#personal-waiting">${U.plural(waiting.length, 'thing')} you are waiting on</a> — worth a glance.</p>` : ''}
      </section></div></div>`;
  };
  const save = (patch) => { const r = M.clone(rec(week)); Object.assign(r, patch); return S.put(r); };
  A['rv-week'] = (el) => { const d = +el.dataset.d; week = d === 0 ? U.weekStart(U.today()) : U.addDays(week, d); HQ.app.render(true); };
  A['rv-ans'] = (el) => save({ answers: { ...(rec(week).answers || {}), [el.dataset.k]: el.value } });
  A['rv-done'] = () => { save({ completedAt: U.nowIso() }); UI.toast('Weekly review complete. Well done for pausing to look back.'); };
  A['rv-reopen'] = () => save({ completedAt: '' });
})();
