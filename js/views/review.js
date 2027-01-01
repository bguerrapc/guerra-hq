/* Guerra HQ — Weekly review: a calm look back and a light plan forward. Optional, never overdue. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, Q = HQ.quest;
  const V = (HQ.views.review = { title: 'Weekly review' });
  const QS = [['wins', 'What went well this week?'], ['moved', 'What moved forward?'], ['stuck', 'What is stuck, and what would unstick it?'], ['next', 'What matters most next week?'], ['release', 'What can I let go of?']];
  let week = '', vs = '';
  const P = HQ.plan, fmt = (m) => P.fmt(m), esc = U.esc;
  const rec = (w) => S.get('week-' + w) || { id: 'week-' + w, type: 'week', week: w, answers: {}, completedAt: '', tags: [] };

  V.render = (arg) => {
    if (arg === 'past') return past(); if (/^(month-\d{4}-\d{2}|year-\d{4})$/.test(arg || '')) return period(arg);
    if (arg && U.isDate(arg)) week = U.weekStart(arg); if (!week) week = U.weekStart(U.today());
    const r = rec(week), end = U.addDays(week, 6), x = Q.index();
    const inW = (d) => d && d >= week && d <= end;
    const done = x.done.filter((e) => inW(e.date));
    const focus = Q.focusSessions().filter((s) => inW(Q.dOf(s.start)));
    const fmin = Math.round(focus.reduce((n, s) => n + Q.creditSec(s), 0) / 60);
    const projs = new Map(); for (const e of done) if (e.t.projectId && S.get(e.t.projectId)) projs.set(e.t.projectId, (projs.get(e.t.projectId) || 0) + 1);
    const waiting = M.tasks().filter((t) => t.status === 'waiting');
    const notes = x.notes.filter((e) => inW(e.date)).length;
    const isThis = week === U.weekStart(U.today());
    return `<header class="ph"><div><h1>Weekly review</h1><p>Week of ${U.esc(U.fmtDate(week, { rel: false }))} – ${U.esc(U.fmtDate(end, { rel: false }))}. Fifteen quiet minutes; skip any question.</p></div>
      <div class="ph-actions"><button class="icon-btn" data-act="rv-week" data-d="-7" aria-label="Previous week">${U.icon('left')}</button>${isThis ? '' : '<button class="btn sm" data-act="rv-week" data-d="0">This week</button>'}<button class="icon-btn" data-act="rv-week" data-d="7" aria-label="Next week">${U.icon('right')}</button></div></header>${HQ.command.tabs('review')}
    <div class="cols"><div>
      ${report(r)}
      <section class="card section"><div class="card-h"><h2>${U.icon('edit')} Reflection</h2>${r.completedAt ? `<span class="st st-completed">Completed ${U.esc(U.fmtDate(Q.dOf(r.completedAt)))}</span>` : ''}</div>
        <div class="stack-form">${QS.map(([k, q]) => `<div class="fld"><label for="rv-${k}">${q}</label><textarea id="rv-${k}" rows="3" data-change="rv-ans" data-k="${k}">${U.esc((r.answers || {})[k] || '')}</textarea></div>`).join('')}</div>
        <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">${r.completedAt ? '<button class="btn" data-act="rv-reopen">Reopen</button>' : '<button class="btn primary" data-act="rv-done">' + U.icon('check') + ' Complete the review</button>'}</div>
      </section></div><div>
      <section class="card"><div class="card-h"><h2>This week</h2></div>
        <div class="stats"><a href="#progress"><b>${done.length}</b><span>tasks completed</span></a><a href="#timer-history"><b>${U.fmtMin(fmin) || '0m'}</b><span>focused</span></a><a href="#projects"><b>${projs.size}</b><span>projects advanced</span></a><a href="#notes"><b>${notes}</b><span>notes created</span></a></div>
        ${projs.size ? `<h3 class="group-h">Projects that moved</h3><ul class="mini">${[...projs.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => `<li><a class="t" href="#open-${id}">${U.esc(M.displayTitle(S.get(id)))}</a><span class="m">${U.plural(n, 'task')}</span></li>`).join('')}</ul>` : ''}
      </section>
      ${nextCard(waiting)}${compareCard(r)}${scheduleCard()}</div></div>`;
  };

  /* ---------- the report: only what is recorded ---------- */
  const pname = (id) => (S.get(id) && !S.get(id).deleted ? M.displayTitle(S.get(id)) : id ? 'Deleted project' : 'No project');
  const tl = (xs, f = (t) => t, n = 8) => (xs.length ? `<ul class="tlist cc">${xs.slice(0, n).map((x) => UI.taskRow(f(x), { tags: false, extra: (t) => (M.isOpen(t) ? HQ.command.decide(t) : '') })).join('')}</ul>${xs.length > n ? `<p class="small muted">And ${xs.length - n} more.</p>` : ''}` : '');
  const part = (title, n, body, open) => `<details class="rp" ${open ? 'open' : ''}><summary><b>${title}</b> <span class="muted small">${n}</span></summary>${body || '<p class="muted small">Nothing recorded.</p>'}</details>`;
  const mini = (rows) => (rows.length ? `<ul class="mini">${rows.join('')}</ul>` : '');
  const area = (x) => { const ch = HQ.charts, m = (v) => fmt(v); return `<div class="pg-grid">${ch.card('Recorded time by project', 'Focus sessions and time you added.', ch.hbars(x.byProject.map(([id, v]) => ({ key: id || 'none', label: pname(id), v, href: S.get(id) && !S.get(id).deleted ? '#open-' + id : '' })), m, 'No time recorded.'), ch.table(['Project', 'Recorded'], x.byProject.map(([id, v]) => [pname(id), m(v)])))}${ch.card('Recorded time by area', 'The same minutes, by area of life.', ch.hbars(x.byArea.map(([k, v]) => ({ key: k, label: k, v })), m, 'No time recorded.'), ch.table(['Area', 'Recorded'], x.byArea.map(([k, v]) => [k, m(v)])))}</div>`; };
  function report(r) {
    const end = U.addDays(week, 6), x = P.summary(week, end), i = P.weekInfo(week), rep = r.report; const now = P.reportOf(week), stale = rep && ['done', 'recorded', 'focusMin', 'ms', 'notDone'].some((k) => now[k] !== rep[k]);
    const time = `<dl class="kv"><dt>Recorded</dt><dd><b>${fmt(x.recorded)}</b> really spent, ${fmt(x.focusMin)} of it in ${U.plural(x.focusDone, 'finished focus session')}</dd><dt>Scheduled</dt><dd>${fmt(x.scheduled)} in appointments and approved plans</dd><dt>Estimated</dt><dd>${fmt(x.estimated)} for the tasks completed</dd><dt>Allocated</dt><dd>${fmt(i.alloc)} to projects</dd><dt>Available</dt><dd>${fmt(i.after)}, ${fmt(Math.max(0, i.after - i.work))} of it not used for recorded work</dd></dl>${area(x)}`;
    return `<section class="card" id="rv-report"><div class="card-h"><h2>${U.icon('chart')} Report</h2><span class="muted small">${rep ? `Saved ${esc(U.fmtStamp(rep.at))}` : 'Made from your records'}</span></div>
      ${!x.any && !x.overdue.length && !x.blocked.length ? '<p class="muted small">Nothing was recorded in this week. The report fills in as you complete tasks and record time.</p>' : `
      ${part('Completed', U.plural(x.done.length, 'task'), (x.done.length ? `<p class="small muted">Anything marked by mistake can be reopened here.</p>` : '') + tl(x.done, (e) => e.t) + mini(x.moved.map((m) => `<li><a class="t" href="#open-${m.id}">${esc(pname(m.id))}</a><span class="m">${[m.tasks && U.plural(m.tasks, 'task'), m.ms && U.plural(m.ms, 'milestone'), m.min && fmt(m.min)].filter(Boolean).join(' · ')}</span></li>`)), true)}
      ${part('Still pending', U.plural(new Set([...x.notDone, ...x.overdue, ...x.blocked, ...x.postponed]).size, 'task'), [['Not completed in time', [...new Set([...x.notDone, ...x.overdue])]], ['Blocked or waiting', x.blocked], ['Postponed this week', x.postponed]].filter(([, xs]) => xs.length).map(([l, xs]) => `<h3 class="group-h">${l} <span class="n">${xs.length}</span></h3>${tl(xs)}`).join('') + (x.still.length ? `<h3 class="group-h">Projects without progress</h3>${mini(x.still.map((p) => `<li><a class="t" href="#open-${p.id}">${esc(M.displayTitle(p))}</a></li>`))}` : ''), true)}
      ${part('Time', fmt(x.recorded) + ' recorded', time + '<p class="small muted">To correct a record, open <a href="#timer-history">focus history</a> or <a href="#progress-balance">recorded time</a>.</p>')}
      ${part('Achievements', String(x.ms.length + x.goals.length + x.projectsDone.length + x.big.length), mini([...x.projectsDone.map((e) => `<li>${U.icon('projects')}<a class="t" href="#open-${e.p.id}">${esc(M.displayTitle(e.p))}</a><span class="m">project completed</span></li>`), ...x.ms.map((e) => `<li>${U.icon('flag')}<a class="t" href="#open-${e.p.id}">${esc(e.m.title)}</a><span class="m">milestone</span></li>`), ...x.goals.map((g) => `<li>${U.icon('target')}<a class="t" href="#open-${g.id}">${esc(g.title)}</a><span class="m">goal</span></li>`), ...x.big.map((e) => `<li>${U.icon('check')}<a class="t" href="#open-${e.t.id}">${esc(e.t.title)}</a><span class="m">significant task</span></li>`)]))}`}
      <div class="chips" style="margin-top:12px"><button class="btn sm" data-act="rv-save">${rep ? 'Update the saved report' : 'Save this report'}</button>${stale ? '<span class="muted small">Your records have changed since it was saved.</span>' : ''}<a class="btn sm ghost" href="#review-past">Past reports</a><a class="btn sm ghost" href="#review-month-${week.slice(0, 7)}">Month</a><a class="btn sm ghost" href="#review-year-${week.slice(0, 4)}">Year</a></div></section>`;
  }
  const ROWS = [['done', 'Tasks completed'], ['ms', 'Milestones'], ['notDone', 'Not completed in time'], ['postponed', 'Postponed'], ['focus', 'Focus sessions'], ['focusMin', 'Focus time', 1], ['recorded', 'Recorded time', 1], ['allocated', 'Allocated', 1], ['available', 'Available', 1]];
  function compareCard(r) {
    const prev = U.addDays(week, -7), saved = P.pastReports().filter((w) => w.week !== week), sel = vs && vs !== week ? vs : prev, a = P.reportOf(week), o = (S.get('week-' + sel) || {}).report || P.reportOf(sel), f = (v, m) => (m ? fmt(v) : String(v));
    const opts = [...new Set([prev, ...saved.map((w) => w.week)])].map((w) => [w, `Week of ${U.fmtDate(w, { rel: false, weekday: false })}`]);
    return `<section class="card section"><div class="card-h"><h2>Compared with</h2><select data-change="rv-vs" aria-label="Compare with" style="width:auto">${UI.opts(opts, sel)}</select></div><div class="table-wrap"><table class="tbl"><thead><tr><th></th><th class="num">This week</th><th class="num">Other week</th></tr></thead><tbody>${ROWS.map(([k, l, m]) => `<tr><td>${l}</td><td class="num">${f(a[k], m)}</td><td class="num">${f(o[k] || 0, m)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  function scheduleCard() { const c = P.reviewCfg(); return `<details class="card section"><summary><b>When to review</b> <span class="muted small">${P.DAYS[c.day - 1]}, ${c.time}</span></summary><div class="stack-form" style="margin-top:10px"><div class="grid2"><div class="fld"><label for="rvD">Day</label><select id="rvD" data-change="rv-cfg" data-k="day">${UI.opts(P.DAYS.map((d, i) => [i + 1, d]), c.day)}</select></div><div class="fld"><label for="rvT">Time</label><input id="rvT" type="time" value="${c.time}" data-change="rv-cfg" data-k="time"></div></div><label class="switch"><input type="checkbox" data-change="rv-cfg" data-k="auto" ${c.auto ? 'checked' : ''}><span><b>Save the report by itself</b><span class="muted small">At that time, or when Headquarters is next opened.</span></span></label><label class="switch"><input type="checkbox" data-change="rv-note" ${M.noticeOn('review') ? 'checked' : ''}><span><b>Remind me</b><span class="muted small">A quiet notice in the app.</span></span></label></div></details>`; }

  /* ---------- next week ---------- */
  function nextCard(waiting) {
    const x = P.nextWeek(week), set = S.get('week-' + x.nw) || {}; const on = x.items.filter((i) => i.on).length;
    return `<section class="card section" id="rv-next"><div class="card-h"><h2>Next week</h2>${HQ.command.lvl(x.info.level)}</div>
        <p class="small muted" style="margin-top:0">${fmt(x.info.usable)} usable after ${U.plural(x.events.length, 'appointment')} and the buffer · ${fmt(x.info.load)} already planned.</p>
        ${set.goals ? `<div class="tip small"><b>Objectives</b><br>${esc(set.goals).replace(/\n/g, '<br>')}</div>` : ''}
        ${x.due.length ? `<h3 class="group-h">Deadlines</h3><ul class="tlist">${x.due.slice(0, 8).map((t) => UI.taskRow(t)).join('')}</ul>` : '<p class="muted small">No deadlines next week.</p>'}
        ${x.ms.length ? `<h3 class="group-h">Milestones</h3>${mini(x.ms.map((m) => `<li><span class="m">${esc(U.fmtDate(m.m.date))}</span><a class="t" href="#open-${m.p.id}">${esc(m.m.title)}</a></li>`))}` : ''}
        ${x.items.length || x.alloc.length ? `<p class="small">Suggested: ${[x.items.length && `${on} of ${U.plural(x.items.length, 'open task')} on a day`, x.alloc.length && `hours for ${U.plural(x.alloc.length, 'project')}`].filter(Boolean).join(', and ')}.</p>` : ''}
        ${x.reserved.length ? '' : '<p class="small muted">No personal time is reserved. <button class="linkish" data-act="cap-reserve">Reserve some</button></p>'}
        <button class="btn primary" data-act="rv-plan">${U.icon('calendar')} Plan next week</button>
        ${waiting.length ? `<p class="small" style="margin-top:10px"><a href="#personal-waiting">${U.plural(waiting.length, 'thing')} you are waiting on</a> — worth a glance.</p>` : ''}
      </section>`;
  }
  A['rv-plan'] = async () => {
    const w = week, x = P.nextWeek(w), set = S.get('week-' + x.nw) || {};
    const v = await new Promise((res) => { let sent = false; UI.modal({ title: 'Plan next week', wide: true, body: `<p class="small">A proposal from what is open, within ${fmt(x.info.usable)}. Nothing is saved until you approve.</p><form data-f class="stack-form">
      ${x.items.length ? `<div class="mv-l">${x.items.map((i) => `<div class="mv"><label class="check-line"><input type="checkbox" name="on_${i.t.id}" ${i.on ? 'checked' : ''}> <span>${esc(i.t.title)} <span class="muted small">${esc(i.why)} · ${fmt(i.min)}${i.on ? '' : ' · does not fit'}</span></span></label><span class="mv-c"><input type="date" name="to_${i.t.id}" value="${i.to}" min="${x.nw > U.today() ? x.nw : U.today()}" aria-label="Day for ${esc(i.t.title)}"><select name="pr_${i.t.id}" aria-label="Priority of ${esc(i.t.title)}">${UI.opts(M.PRIORITY, i.t.priority || 'none')}</select></span></div>`).join('')}</div>` : '<p class="muted small">No open task needs a new day.</p>'}
      ${x.alloc.length ? `<h3 class="group-h">Hours for projects</h3>${x.scaled ? '<p class="small muted">Reduced to fit the week.</p>' : ''}<div class="hrs">${x.alloc.map((a) => `<label>${esc(M.displayTitle(a.p))}<input type="number" min="0" max="168" step="0.25" name="al_${a.p.id}" value="${Math.round(a.min / 15) / 4}"></label>`).join('')}</div>` : ''}
      <div class="fld"><label for="rvG">Objectives for the week <span class="hint">optional</span></label><textarea id="rvG" name="goals" rows="3">${esc(set.goals || '')}</textarea></div></form>`, actions: [{ label: 'Not now' }, { label: 'Approve', kind: 'primary', onClick: (root) => { sent = true; res(UI.readForm(root.querySelector('[data-f]'))); } }], onClose: () => { if (!sent) res(null); } }); });
    if (!v) return; const items = x.items.filter((i) => v['on_' + i.t.id]).map((i) => ({ id: i.t.id, to: v['to_' + i.t.id] })); if (items.some((i) => !U.isDate(i.to))) throw new HQ.ValidationError('Choose a day for every ticked task.'); const alloc = { ...P.allocOf(x.nw) }; for (const a of x.alloc) { const h = Number(v['al_' + a.p.id]) || 0; if (!(h >= 0 && h <= 168)) throw new HQ.ValidationError('Hours go from 0 to 168.'); alloc[a.p.id] = Math.round(h * 60); }
    const pr = x.items.filter((i) => v['pr_' + i.t.id] !== (i.t.priority || 'none')).map((i) => [i.t.id, i.t.priority || 'none', v['pr_' + i.t.id]]); const undo = P.applyWeek(w, { items, alloc: x.alloc.length ? alloc : null, goals: v.goals.trim() }); const setP = (k) => pr.forEach((p) => { const c = M.clone(S.get(p[0])); c.priority = p[k]; M.log(c, `Priority: ${M.label(M.PRIORITY, p[k])}`); S.put(c); }); setP(2);
    UI.toast(`Next week is planned${items.length ? `: ${U.plural(items.length, 'task')} on a day` : ''}.`, { undo: () => { undo(); setP(1); }, ms: 9000 });
  };

  /* ---------- past reports, months and years ---------- */
  const back = `<a class="btn sm ghost" href="#review">${U.icon('left')} Weekly review</a>`;
  function past() {
    const xs = P.pastReports(), y = [...new Set(xs.map((w) => w.week.slice(0, 4)))];
    return `<header class="ph"><div><h1>Past reports</h1><p>Each one keeps the numbers and titles as they were when it was saved.</p></div></header>${HQ.command.tabs('review')}<div class="toolbar">${back}${y.map((k) => `<a class="btn sm" href="#review-year-${k}">${k}</a>`).join('')}</div>
      ${xs.length ? xs.map((w) => { const r = w.report; return `<details class="card" style="margin-bottom:12px"><summary><b>Week of ${esc(U.fmtDate(w.week, { rel: false }))}</b> <span class="muted small">${U.plural(r.done, 'task')} · ${fmt(r.recorded)} recorded${w.completedAt ? ' · reviewed' : ''}</span></summary><dl class="kv">${ROWS.map(([k, l, m]) => `<dt>${l}</dt><dd>${m ? fmt(r[k]) : r[k]}</dd>`).join('')}</dl>${[['Completed', r.doneList], ['Projects that moved', r.movedList], ['Milestones', r.msList], ['Goals', r.goalList], ['Left open', r.openList]].filter(([, l]) => l && l.length).map(([l, xs2]) => `<h3 class="group-h">${l}</h3><p class="small">${xs2.map(esc).join(' · ')}</p>`).join('')}${w.goals ? `<h3 class="group-h">Objectives</h3><p class="small" style="white-space:pre-wrap">${esc(w.goals)}</p>` : ''}<p><a class="btn sm" href="#review-${w.week}">Open this week</a></p></details>`; }).join('') : UI.empty('No saved reports yet', 'Save one from the weekly review, or let Headquarters save it at the time you choose there.')}`;
  }
  function period(arg) {
    const yr = arg.startsWith('year-'), k = arg.slice(yr ? 5 : 6), from = yr ? `${k}-01-01` : `${k}-01`, to = yr ? `${k}-12-31` : U.addDays(shift(k, 1) + '-01', -1), x = P.summary(from, to), ch = HQ.charts, td = U.today(); const near = (n) => (yr ? `year-${+k + n}` : `month-${shift(k, n)}`);
    const title = yr ? k : `${new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString('en', { month: 'long' })} ${k.slice(0, 4)}`;
    const cols = yr ? U.MON.map((m, i) => { const ym = `${k}-${String(i + 1).padStart(2, '0')}`; return { key: ym, label: `${m} ${k}`, short: m, v: P.group(P.recorded(ym + '-01', U.addDays(shift(ym, 1) + '-01', -1)), () => 'x').reduce((n, r) => n + r[1], 0), id: ym }; }) : []; const weeks = []; if (!yr) for (let w = U.weekStart(from); w <= to; w = U.addDays(w, 7)) weeks.push(w);
    const wk = weeks.map((w) => { const a = w < from ? from : w, e = U.addDays(w, 6), b = e > to ? to : e; return { key: w, label: `Week of ${U.fmtDate(w, { rel: false, weekday: false })}`, short: `${+a.slice(8)}–${+b.slice(8)}`, v: P.summary(a, b).recorded, id: w }; }); const data = yr ? cols : wk;
    return `<header class="ph"><div><h1>${esc(title)}</h1><p>${yr ? 'The year' : 'The month'} from your records${to >= td ? ', so far' : ''}.</p></div><div class="ph-actions"><a class="icon-btn" href="#review-${near(-1)}" aria-label="Previous ${yr ? 'year' : 'month'}">${U.icon('left')}</a><a class="icon-btn" href="#review-${near(1)}" aria-label="Next ${yr ? 'year' : 'month'}">${U.icon('right')}</a></div></header>${HQ.command.tabs('review')}<div class="toolbar">${back}${yr ? '' : `<a class="btn sm ghost" href="#review-year-${k.slice(0, 4)}">${k.slice(0, 4)}</a>`}</div>
      <div class="tiles">${[[x.done.length, 'tasks completed'], [x.projectsDone.length, 'projects completed'], [x.ms.length, 'milestones'], [fmt(x.recorded), 'recorded'], [fmt(x.focusMin), 'focused'], [x.notes, 'notes created']].map(([v, l]) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
      ${ch.card(`Recorded time by ${yr ? 'month' : 'week'}`, 'Focus sessions and time you added.', ch.columns(data, { fmt, empty: 'No time recorded in this period.', act: yr ? 'rv-month' : 'rv-open' }), ch.table([yr ? 'Month' : 'Week', 'Recorded'], data.map((d) => [d.label, fmt(d.v)])), 'wide')}
      <div class="section">${area(x)}</div>
      <div class="grid2 section"><section class="card"><div class="card-h"><h2>Projects that moved</h2></div>${mini(x.moved.slice(0, 12).map((m) => `<li><a class="t" href="#open-${m.id}">${esc(pname(m.id))}</a><span class="m">${[m.tasks && U.plural(m.tasks, 'task'), m.ms && U.plural(m.ms, 'milestone'), m.min && fmt(m.min)].filter(Boolean).join(' · ')}</span></li>`)) || '<p class="muted small">Nothing recorded.</p>'}</section>
      <section class="card"><div class="card-h"><h2>Achievements</h2></div>${mini([...x.projectsDone.map((e) => [e.p.id, M.displayTitle(e.p), 'project']), ...x.ms.map((e) => [e.p.id, e.m.title, 'milestone']), ...x.goals.map((g) => [g.id, g.title, 'goal'])].slice(0, 20).map(([id, t, l]) => `<li><a class="t" href="#open-${id}">${esc(t)}</a><span class="m">${l}</span></li>`)) || '<p class="muted small">Nothing recorded.</p>'}</section></div>`;
  }
  const shift = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  A['rv-month'] = (el) => HQ.app.go('review', 'month-' + el.dataset.id); A['rv-open'] = (el) => HQ.app.go('review', el.dataset.id);
  A['rv-vs'] = (el) => { vs = el.value; HQ.app.render(true); };
  A['rv-save'] = () => { P.saveReport(week); UI.toast('Report saved.'); };
  A['rv-cfg'] = (el) => P.saveReviewCfg({ [el.dataset.k]: el.type === 'checkbox' ? el.checked : el.dataset.k === 'day' ? +el.value : el.value });
  A['rv-note'] = (el) => M.saveNotice ? M.saveNotice('review', el.checked) : M.saveSettings({ notices: { ...(M.settings().notices || {}), review: el.checked } });

  const save = (patch) => { const r = M.clone(rec(week)); Object.assign(r, patch); return S.put(r); };
  A['rv-week'] = (el) => { const d = +el.dataset.d; if (HQ.app.arg) { HQ.app.arg = ''; history.replaceState(null, '', '#review'); } week = d === 0 ? U.weekStart(U.today()) : U.addDays(week, d); HQ.app.render(true); };
  A['rv-ans'] = (el) => save({ answers: { ...(rec(week).answers || {}), [el.dataset.k]: el.value } });
  A['rv-done'] = () => { save({ completedAt: U.nowIso(), report: P.reportOf(week) }); UI.toast('Weekly review complete. Well done for pausing to look back.'); };
  A['rv-reopen'] = () => save({ completedAt: '' });
})();
