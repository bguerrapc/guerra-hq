/* Guerra HQ — Progress: the visual analytics dashboard of GUERRA QUEST.
 * Every number is computed from underlying records (focus sessions, tasks, projects, notes, achievements), never stored counters.
 * Charts are plain SVG/HTML: one filter row above scopes everything; every chart has a table view; marks are clickable. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, Q = HQ.quest;
  const V = (HQ.views.progress = { title: 'Progress' });
  const st = { range: '30', from: '', to: '', project: '', types: null };
  const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['month', 'This month'], ['90', 'Last 90 days'], ['year', 'This year'], ['custom', 'Custom']];
  const mm = (m) => U.fmtMin(Math.round(m)) || '0m';
  const hrs = (m) => (m >= 600 ? Math.round(m / 60) + 'h' : mm(m));

  const bounds = () => {
    const td = U.today();
    if (st.range === 'custom' && U.isDate(st.from) && U.isDate(st.to)) return st.from <= st.to ? [st.from, st.to] : [st.to, st.from];
    if (st.range === 'month') return [td.slice(0, 8) + '01', td];
    if (st.range === 'year') return [td.slice(0, 5) + '01-01', td];
    const n = Number(st.range) || 30; return [U.addDays(td, -(n - 1)), td];
  };
  const daysOf = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 800; d = U.addDays(d, 1)) out.push(d); return out; };

  V.render = (arg) => {
    if (arg === 'balance' || (arg && S.get(arg) && S.get(arg).type === 'timelog')) return HQ.balance.render();
    if (arg && S.get(arg) && S.get(arg).type === 'project') { st.project = arg; history.replaceState(null, '', '#progress'); }
    const [from, to] = bounds(); const inR = (d) => d && d >= from && d <= to;
    const projScope = st.project ? new Set([st.project, ...S.live('project').filter((p) => p.parentId === st.project).map((p) => p.id)]) : null;
    const inP = (pid) => !projScope || projScope.has(pid);
    const allFocus = Q.focusSessions().filter((s) => inP(Q.projectOf(s)));
    const focus = allFocus.filter((s) => inR(Q.dOf(s.start)));
    const x = Q.index();
    const doneAll = x.done.filter((e) => inP(e.t.projectId)); const done = doneAll.filter((e) => inR(e.date));
    const c = Q.cfg(); const xp = Q.total(); const lv = Q.level(xp);
    const credit = (xs) => xs.reduce((n, s) => n + Q.creditSec(s), 0) / 60;
    const projects = M.projects(true).filter((p) => !p.deleted && inP(p.id));

    /* daily series (weekly buckets for long ranges) */
    const days = daysOf(from, to); const weekly = days.length > 92;
    const perDay = new Map(); for (const s of focus) { const d = Q.dOf(s.start); perDay.set(d, (perDay.get(d) || 0) + Q.creditSec(s) / 60); }
    const doneDay = new Map(); for (const e of done) doneDay.set(e.date, (doneDay.get(e.date) || 0) + 1);
    const bucket = (map) => {
      if (!weekly) return days.map((d) => ({ key: d, label: U.fmtDate(d, { rel: false, weekday: false }), short: d.slice(8), v: map.get(d) || 0, act: 'pg-day', id: d }));
      const ws = new Map(); for (const d of days) { const w = U.weekStart(d); ws.set(w, (ws.get(w) || 0) + (map.get(d) || 0)); }
      return [...ws.entries()].map(([w, v]) => ({ key: w, label: 'Week of ' + U.fmtDate(w < from ? from : w, { rel: false, weekday: false }), short: U.MON[+w.slice(5, 7) - 1], v, act: 'pg-day', id: w < from ? from : w }));
    };
    const daily = bucket(perDay);
    const wdNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const wd = wdNames.map((n, i) => ({ key: n, label: U.WDL[(i + 1) % 7], short: n, v: 0 }));
    for (const [d, v] of perDay) { const i = (U.parseD(d).getDay() + 6) % 7; wd[i].v += v; }
    let cum = 0; const cumul = days.map((d) => ({ key: d, label: U.fmtDate(d, { rel: false, weekday: false }), v: (cum += perDay.get(d) || 0) }));
    const dist = [['completed', 'Completed', 'c1'], ['interrupted', 'Ended early', 'c2'], ['abandoned', 'Abandoned', 'c3']].map(([k, l, cl]) => ({ key: k, label: l, cls: cl, v: focus.filter((s) => s.status === k).length }));
    const byProj = new Map(); for (const s of focus) { const p = Q.projectOf(s) || ''; byProj.set(p, (byProj.get(p) || 0) + Q.creditSec(s) / 60); }
    const projRows = [...byProj.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([id, v]) => { const p = S.get(id); return { key: id || 'none', label: p ? M.displayTitle(p) : id ? (focus.find((s) => s.projectId === id) || {}).projectTitle || 'Deleted project' : 'No project', v, href: p && !p.deleted ? '#open-' + id : '' }; });
    const byCat = new Map(); for (const s of focus) { const k = Q.catOf(s); byCat.set(k, (byCat.get(k) || 0) + Q.creditSec(s) / 60); }
    const catRows = [...c.categories, 'Uncategorized'].map((k) => ({ key: k, label: k, v: byCat.get(k) || 0 })).filter((r) => r.v > 0 || r.key !== 'Uncategorized');
    /* tasks */
    const scopeTasks = M.tasks({ archived: true }).filter((t) => inP(t.projectId) && t.status !== 'cancelled');
    const nDone = scopeTasks.filter(M.isDone).length, nOpen = scopeTasks.filter(M.isOpen).length;
    const doneSeries = bucket(doneDay);
    const projPct = projects.filter((p) => !['cancelled', 'archived'].includes(p.status)).map((p) => ({ p, pr: M.progress(p.id) })).filter((r) => r.pr.total).sort((a, b) => b.pr.pct - a.pr.pct);
    const msRows = projects.filter((p) => (p.milestones || []).length).map((p) => ({ p, d: p.milestones.filter((m) => m.done).length, n: p.milestones.length }));
    const est = scopeTasks.map((t) => ({ t, est: Number(t.estMin) || 0, act: Q.taskFocus(t.id).sec / 60 })).filter((r) => r.est > 0 || r.act > 0)
      .filter((r) => focus.some((s) => s.taskId === r.t.id) || done.some((e) => e.t.id === r.t.id) || (r.est && M.isOpen(r.t)))
      .sort((a, b) => b.act + b.est - (a.act + a.est)).slice(0, 12);
    const types = st.types;
    const evs = Q.events({ from, to, types: types && types.length ? types : null }).filter((e) => !st.project || ['achievement', 'level'].includes(e.type) || eventInProject(e, projScope)).slice(0, 300);
    const showXp = c.enabled;

    return `<header class="ph"><div><h1>Progress</h1><p>How time, attention and effort turn into accomplishments. Estimates are for learning, never targets.</p></div></header>${HQ.balance.tabs(false)}
    <div class="pg-filters" role="group" aria-label="Filters for every chart below">
      <div class="seg">${RANGES.map(([k, l]) => `<button class="${st.range === k ? 'on' : ''}" aria-pressed="${st.range === k}" data-act="pg-range" data-r="${k}">${l}</button>`).join('')}</div>
      ${st.range === 'custom' ? `<label>From <input type="date" value="${U.esc(st.from || from)}" data-change="pg-date" data-k="from"></label><label>To <input type="date" value="${U.esc(st.to || to)}" data-change="pg-date" data-k="to"></label>` : ''}
      <label>Project <select data-change="pg-project"><option value="">All projects</option>${UI.opts(M.projects(true).filter((p) => !p.deleted).map((p) => [p.id, M.displayTitle(p)]), st.project)}</select></label>
      <span class="muted small pg-range-l">${U.esc(U.fmtDate(from, { rel: false }))} – ${U.esc(U.fmtDate(to, { rel: false }))}</span></div>

    <section class="section"><h2 class="pg-h">Overview <span class="muted small">all time${st.project ? ', this project' : ''}</span></h2>
      <div class="tiles">
        ${showXp && !st.project ? tile(xp.toLocaleString(), 'total XP', '#quest-history') + tile(`${lv.n} · ${U.esc(lv.name)}`, 'current level', '#quest') : ''}
        ${tile(doneAll.length.toLocaleString(), 'tasks completed', '#tasks-completed')}${tile(x.projectsDone.filter((e) => inP(e.p.id)).length, 'projects completed', '#projects')}
        ${tile(hrs(credit(allFocus)), 'focused', '#timer-history')}${tile(allFocus.filter((s) => s.status === 'completed').length, 'focus rounds', '#timer-history')}
        ${showXp && !st.project ? tile(`${Q.unlocked().size} / ${Q.ACH.length}`, 'achievements', '#quest-achievements') + tile(S.live('quest').filter((q) => q.status === 'active' && !Q.lapsed(q)).length, 'active quests', '#quest-quests') : ''}
      </div>
      <div class="tiles slim">${tile(mm(credit(focus)), 'focused in this range')}${tile(focus.filter((s) => s.status === 'completed').length, 'rounds in this range')}${tile(done.length, 'tasks completed in this range')}${tile(mm(credit(focus) / Math.max(1, new Set(focus.map((s) => Q.dOf(s.start))).size)), 'per focus day')}</div></section>

    <section class="section"><h2 class="pg-h">Focus</h2><div class="pg-grid">
      ${card('Focused time per ' + (weekly ? 'week' : 'day'), 'Minutes of completed and ended-early rounds. Select a bar to see its sessions.', columns(daily, { fmt: mm, empty: 'No focus in this range yet.' }), table(['Day', 'Focused'], daily.map((d) => [d.label, mm(d.v)])), 'wide')}
      ${card('Days of the week', 'Total focused time on each weekday in this range.', columns(wd, { fmt: mm, empty: 'No focus in this range yet.' }), table(['Weekday', 'Focused'], wd.map((d) => [d.label, mm(d.v)])))}
      ${card('Focus building up', 'Running total across the range.', line(cumul, mm), table(['Day', 'Running total'], cumul.filter((d, i) => i % Math.ceil(cumul.length / 31) === 0 || i === cumul.length - 1).map((d) => [d.label, mm(d.v)])))}
      ${card('How rounds ended', 'Ended early and abandoned rounds are part of the story, never failures.', stacked(dist), table(['Status', 'Rounds'], dist.map((d) => [d.label, d.v])))}
      ${card('Focus by project', 'Select a project to open it.', hbars(projRows, mm, 'No focus linked to projects in this range.'), table(['Project', 'Focused'], projRows.map((r) => [r.label, mm(r.v)])))}
      ${card('Focus by category', 'Categories are yours to edit in Quest settings and assign on projects and tasks.', hbars(catRows, mm, 'No focus in this range yet.'), table(['Category', 'Focused'], catRows.map((r) => [r.label, mm(r.v)])))}
    </div></section>

    <section class="section"><h2 class="pg-h">Tasks & projects</h2><div class="pg-grid">
      ${card('Completed and open tasks', 'Current status of every task' + (st.project ? ' in this project.' : '.'), stacked([{ key: 'done', label: 'Completed', cls: 'c1', v: nDone }, { key: 'open', label: 'Open', cls: 'c2', v: nOpen }]), table(['Status', 'Tasks'], [['Completed', nDone], ['Open', nOpen]]))}
      ${card('Tasks completed over time', 'Each completion of a repeating task counts once.', columns(doneSeries, { fmt: (v) => String(v), empty: 'No tasks completed in this range.', act: 'pg-done-day' }), table(['Day', 'Completed'], doneSeries.map((d) => [d.label, d.v])), 'wide')}
      ${card('Project completion', 'Share of each project’s tasks that are done. Select one to open it.', hbars(projPct.map(({ p, pr }) => ({ key: p.id, label: M.displayTitle(p), v: pr.pct, href: '#open-' + p.id, note: `${pr.done} of ${pr.total}` })), (v) => v + '%', 'No projects with tasks yet.', 100), table(['Project', 'Done', 'Tasks'], projPct.map(({ p, pr }) => [M.displayTitle(p), pr.pct + '%', `${pr.done} of ${pr.total}`])))}
      ${card('Milestones', 'Milestones reached in each project.', hbars(msRows.map((r) => ({ key: r.p.id, label: M.displayTitle(r.p), v: r.n ? Math.round((100 * r.d) / r.n) : 0, href: '#open-' + r.p.id, note: `${r.d} of ${r.n}` })), (v) => v + '%', 'No milestones yet. Add them on a project page.', 100), table(['Project', 'Reached'], msRows.map((r) => [M.displayTitle(r.p), `${r.d} of ${r.n}`])))}
      ${card('Estimated and focused time', 'Shown side by side to help future estimates — not as targets. Select a task to open it.', estChart(est), table(['Task', 'Estimated', 'Focused'], est.map((r) => [r.t.title, r.est ? mm(r.est) : '—', mm(r.act)])), 'wide')}
    </div></section>

    <section class="section"><h2 class="pg-h">Timeline</h2>
      <div class="chips" role="group" aria-label="Activity types">${Q.EVENT_TYPES.filter(([k]) => showXp || !['achievement', 'level', 'quest'].includes(k)).map(([k, l]) => `<button class="chip ${types && types.includes(k) ? 'on' : ''}" aria-pressed="${!!(types && types.includes(k))}" data-act="pg-type" data-k="${k}">${U.esc(l)}</button>`).join('')}${types && types.length ? '<button class="chip" data-act="pg-type" data-k="">Show all</button>' : ''}</div>
      ${evs.length ? timeline(evs) : UI.empty('Nothing in this range', 'Completed tasks, focus rounds, notes, milestones and achievements appear here.')}</section>`;
  };
  const eventInProject = (e, scope) => {
    if (e.type === 'task') { const t = S.get(e.refId); return t && scope.has(t.projectId); }
    if (e.type === 'project' || e.type === 'milestone') return scope.has(e.refId);
    if (e.type === 'focus') { const s = S.get(e.refId); return s && scope.has(Q.projectOf(s)); }
    if (e.type === 'note') { const n = S.get(e.refId); return n && (n.projectIds || []).some((p) => scope.has(p)); }
    if (e.type === 'quest') { const q = S.get(e.refId); return q && scope.has(q.projectId); }
    return false;
  };

  /* ---------- chart pieces ---------- */
  const tile = (v, l, href) => (href ? `<a class="tile" href="${href}"><b>${v}</b><span>${U.esc(l)}</span></a>` : `<div class="tile"><b>${v}</b><span>${U.esc(l)}</span></div>`);
  const card = (title, sub, body, tbl, cls = '') => `<figure class="card chart ${cls}"><figcaption><b>${U.esc(title)}</b><span class="muted small">${U.esc(sub)}</span></figcaption>${body}<details class="tview"><summary>Table view</summary>${tbl}</details></figure>`;
  const table = (head, rows) => (rows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr>${head.map((h, i) => `<th class="${i ? 'num' : ''}">${U.esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td class="${i ? 'num' : ''}">${U.esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted small">No rows.</p>');
  const nice = (m) => { if (m <= 0) return 1; const p = 10 ** Math.floor(Math.log10(m)); const n = m / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; };
  /* columns: rounded data-end, square at the baseline, ≤24px thick, hairline grid */
  function columns(data, { fmt, empty, act = 'pg-day' }) {
    const max = Math.max(0, ...data.map((d) => d.v)); if (!max) return `<div class="ch-empty">${U.esc(empty)}</div>`;
    const W = 640, H = 200, L = 40, B = 22, T = 10, top = nice(max); const n = data.length; const band = (W - L - 6) / n; const bw = Math.max(2, Math.min(24, band - 2));
    const y = (v) => T + (H - T - B) * (1 - v / top); const ticks = [0, top / 2, top];
    const lab = Math.ceil(n / 10);
    const peak = data.reduce((a, b) => (b.v > a.v ? b : a));
    return `<div class="ch"><svg viewBox="0 0 ${W} ${H}" class="ch-svg" preserveAspectRatio="none" role="group" aria-label="Column chart">
      ${ticks.map((t) => `<line x1="${L}" x2="${W}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="grid"/><text x="${L - 6}" y="${(y(t) + 4).toFixed(1)}" class="ax" text-anchor="end">${U.esc(fmt(t).replace(/^0m$/, '0'))}</text>`).join('')}
      ${data.map((d, i) => { const x0 = L + i * band + (band - bw) / 2, h = Math.max(0, y(0) - y(d.v)); const r = Math.min(4, bw / 2, h);
        return `<g class="bar-g" tabindex="0" role="button" data-act="${act}" data-id="${U.esc(d.id || d.key)}" data-tip="${U.esc(fmt(d.v))}" data-tipl="${U.esc(d.label)}" aria-label="${U.esc(d.label)}: ${U.esc(fmt(d.v))}"><rect x="${(L + i * band).toFixed(1)}" y="${T}" width="${band.toFixed(1)}" height="${H - T - B}" class="hit"/>${h > 0 ? `<path class="bar c1" d="M${x0.toFixed(1)},${y(0).toFixed(1)}V${(y(d.v) + r).toFixed(1)}q0,-${r} ${r},-${r}h${(bw - 2 * r).toFixed(1)}q${r},0 ${r},${r}V${y(0).toFixed(1)}Z"/>` : ''}${i % lab === 0 ? `<text x="${(x0 + bw / 2).toFixed(1)}" y="${H - 6}" class="ax" text-anchor="middle">${U.esc(d.short)}</text>` : ''}${d === peak && d.v ? `<text x="${(x0 + bw / 2).toFixed(1)}" y="${(y(d.v) - 5).toFixed(1)}" class="vl" text-anchor="middle">${U.esc(fmt(d.v))}</text>` : ''}</g>`; }).join('')}
      <line x1="${L}" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="base"/></svg></div>`;
  }
  function line(data, fmt) {
    const max = Math.max(0, ...data.map((d) => d.v)); if (!max) return '<div class="ch-empty">No focus in this range yet.</div>';
    const W = 640, H = 200, L = 40, B = 22, T = 14, top = nice(max); const n = data.length;
    const x = (i) => L + (n === 1 ? (W - L) / 2 : (i * (W - L - 8)) / (n - 1)); const y = (v) => T + (H - T - B) * (1 - v / top);
    const pts = data.map((d, i) => `${x(i).toFixed(1)},${y(d.v).toFixed(1)}`).join(' ');
    const last = data[n - 1];
    return `<div class="ch ch-line" data-pts="${U.esc(JSON.stringify(data.map((d, i) => [x(i) / W, d.label, fmt(d.v), y(d.v) / H])))}"><svg viewBox="0 0 ${W} ${H}" class="ch-svg" preserveAspectRatio="none" role="img" aria-label="Running total of focused time, ending at ${U.esc(fmt(last.v))}">
      ${[0, top / 2, top].map((t) => `<line x1="${L}" x2="${W}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="grid"/><text x="${L - 6}" y="${(y(t) + 4).toFixed(1)}" class="ax" text-anchor="end">${U.esc(fmt(t).replace(/^0m$/, '0'))}</text>`).join('')}
      <polygon points="${x(0).toFixed(1)},${y(0)} ${pts} ${x(n - 1).toFixed(1)},${y(0)}" class="area c1"/><polyline points="${pts}" class="ln c1" vector-effect="non-scaling-stroke"/>
      <text x="${x(0)}" y="${H - 6}" class="ax">${U.esc(data[0].label)}</text><text x="${W - 4}" y="${H - 6}" class="ax" text-anchor="end">${U.esc(last.label)}</text>
      <line class="xhair" x1="0" x2="0" y1="${T}" y2="${y(0)}" vector-effect="non-scaling-stroke" style="display:none"/></svg><span class="end-dot c1" style="left:${((x(n - 1) / W) * 100).toFixed(2)}%;top:${((y(last.v) / H) * 100).toFixed(2)}%"></span><span class="end-l" style="top:${((y(last.v) / H) * 100).toFixed(2)}%">${U.esc(fmt(last.v))}</span></div>`;
  }
  function stacked(parts) {
    const tot = parts.reduce((n, p) => n + p.v, 0); if (!tot) return '<div class="ch-empty">Nothing to show in this range yet.</div>';
    return `<div class="stk" role="img" aria-label="${U.esc(parts.map((p) => `${p.label} ${p.v}`).join(', '))}">${parts.filter((p) => p.v).map((p) => `<span class="seg ${p.cls}" style="flex:${p.v}" tabindex="0" data-tip="${p.v} (${Math.round((100 * p.v) / tot)}%)" data-tipl="${U.esc(p.label)}"></span>`).join('')}</div>
      <ul class="legend">${parts.map((p) => `<li><i class="sw ${p.cls}"></i>${U.esc(p.label)} <b>${p.v}</b> <span class="muted">${Math.round((100 * p.v) / tot)}%</span></li>`).join('')}</ul>`;
  }
  function hbars(rows, fmt, empty, fixedMax) {
    if (!rows.length) return `<div class="ch-empty">${U.esc(empty)}</div>`;
    const max = fixedMax || Math.max(...rows.map((r) => r.v), 1);
    const shown = rows.slice(0, 10), rest = rows.slice(10);
    return `<ul class="hb">${shown.map((r) => `<li>${r.href ? `<a href="${r.href}" class="hb-l" data-keep="1">${U.esc(r.label)}</a>` : `<span class="hb-l">${U.esc(r.label)}</span>`}<span class="hb-t" data-tip="${U.esc(fmt(r.v))}${r.note ? ' · ' + U.esc(r.note) : ''}" data-tipl="${U.esc(r.label)}" tabindex="0"><i class="c1" style="width:${Math.max(r.v ? 1.5 : 0, (100 * r.v) / max).toFixed(1)}%"></i></span><span class="hb-v">${U.esc(fmt(r.v))}</span></li>`).join('')}</ul>
      ${rest.length ? `<p class="muted small">…and ${rest.length} more in the table view.</p>` : ''}`;
  }
  function estChart(rows) {
    if (!rows.length) return '<div class="ch-empty">Add estimates to tasks and focus on them to compare.</div>';
    const max = Math.max(...rows.map((r) => Math.max(r.est, r.act)), 1);
    return `<ul class="legend"><li><i class="sw c2"></i>Estimated</li><li><i class="sw c1"></i>Focused</li></ul>
      <ul class="hb est">${rows.map((r) => `<li><button class="hb-l linkish" data-act="open-task" data-id="${r.t.id}">${U.esc(r.t.title)}${M.isDone(r.t) ? ' <span class="muted small">done</span>' : ''}</button>
        <span class="hb-pair"><span class="hb-t" tabindex="0" data-tip="${r.est ? mm(r.est) : 'not set'}" data-tipl="Estimated"><i class="c2" style="width:${((100 * r.est) / max).toFixed(1)}%"></i></span><span class="hb-t" tabindex="0" data-tip="${mm(r.act)}" data-tipl="Focused"><i class="c1" style="width:${Math.max(r.act ? 1.5 : 0, (100 * r.act) / max).toFixed(1)}%"></i></span></span>
        <span class="hb-v">${r.est ? mm(r.est) : '—'}<br>${mm(r.act)}</span></li>`).join('')}</ul>`;
  }
  const EV_IC = { task: 'check', project: 'projects', milestone: 'milestone', focus: 'focus', achievement: 'star', note: 'notes', quest: 'flag', level: 'up' };
  function timeline(evs) {
    const by = new Map(); for (const e of evs) { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); }
    return `<ol class="tline">${[...by.entries()].map(([d, xs]) => `<li><h3>${U.esc(U.fmtDate(d))}</h3><ul>${xs.map((e) => `<li class="ev ev-${e.type}">${U.icon(EV_IC[e.type] || 'star')}<button class="linkish" data-act="pg-ev" data-type="${e.type}" data-id="${U.esc(e.refId)}">${U.esc(e.title)}</button>${e.meta ? `<span class="muted small">${U.esc(e.meta)}</span>` : ''}<span class="muted small ev-t">${U.esc(U.fmtStamp(e.at).split(', ').pop())}</span></li>`).join('')}</ul></li>`).join('')}</ol>`;
  }

  HQ.charts = { card, table, hbars, columns, stacked }; // shared with Finance and the Library

  /* ---------- tooltip + line crosshair (one shared tooltip, textContent only) ---------- */
  let tip = null;
  const showTip = (el, cx, cy) => {
    if (!tip) { tip = document.createElement('div'); tip.className = 'vtip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
    tip.replaceChildren(); const b = document.createElement('b'); b.textContent = el.dataset.tip; const s = document.createElement('span'); s.textContent = el.dataset.tipl || ''; tip.append(b, s);
    tip.style.display = 'block'; const r = tip.getBoundingClientRect();
    tip.style.left = Math.min(window.innerWidth - r.width - 8, Math.max(8, cx - r.width / 2)) + 'px'; tip.style.top = Math.max(8, cy - r.height - 12) + 'px';
  };
  const hideTip = () => { if (tip) tip.style.display = 'none'; };
  document.addEventListener('pointerover', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) showTip(el, e.clientX, el.getBoundingClientRect().top); });
  document.addEventListener('pointerout', (e) => { if (e.target.closest && e.target.closest('[data-tip]')) hideTip(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); showTip(el, r.left + r.width / 2, r.top); } else hideTip(); });
  document.addEventListener('pointermove', (e) => {
    const box = e.target.closest && e.target.closest('.ch-line'); if (!box) return;
    const pts = JSON.parse(box.dataset.pts || '[]'); if (!pts.length) return; const r = box.getBoundingClientRect(); const fx = (e.clientX - r.left) / r.width;
    let best = pts[0]; for (const p of pts) if (Math.abs(p[0] - fx) < Math.abs(best[0] - fx)) best = p;
    const xh = box.querySelector('.xhair'); xh.style.display = ''; xh.setAttribute('x1', best[0] * 640); xh.setAttribute('x2', best[0] * 640);
    showTip({ dataset: { tip: best[2], tipl: best[1] } }, r.left + best[0] * r.width, r.top + best[3] * r.height);
  });
  document.addEventListener('pointerleave', (e) => { if (e.target.classList && e.target.classList.contains('ch-line')) { hideTip(); const xh = e.target.querySelector('.xhair'); if (xh) xh.style.display = 'none'; } }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches && e.target.matches('g.bar-g[data-act]')) e.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); });

  /* ---------- actions ---------- */
  const rr = () => { hideTip(); HQ.app.render(true); };
  A['pg-range'] = (el) => { st.range = el.dataset.r; if (st.range === 'custom' && !st.from) { const [f, t] = [U.addDays(U.today(), -29), U.today()]; st.from = f; st.to = t; } rr(); };
  A['pg-date'] = (el) => { if (!U.isDate(el.value)) throw new HQ.ValidationError('Choose a valid date.'); st[el.dataset.k] = el.value; rr(); };
  A['pg-project'] = (el) => { st.project = el.value; rr(); };
  A['pg-type'] = (el) => { const k = el.dataset.k; if (!k) st.types = null; else { const s = new Set(st.types || []); s.has(k) ? s.delete(k) : s.add(k); st.types = [...s]; } rr(); };
  A['pg-day'] = (el) => { hideTip(); HQ.app.go('timer', 'day-' + el.dataset.id); };
  A['pg-done-day'] = (el) => { hideTip(); HQ.app.go('tasks', 'completed'); };
  A['pg-ev'] = (el) => {
    const { type, id } = el.dataset; hideTip();
    if (type === 'achievement') return HQ.app.go('quest', 'achievements');
    if (type === 'level') return HQ.app.go('quest');
    if (type === 'task' && HQ.views.tasks.openTask) return HQ.views.tasks.openTask(id);
    if (S.get(id)) location.hash = 'open-' + id;
  };
  V.state = st;
})();
