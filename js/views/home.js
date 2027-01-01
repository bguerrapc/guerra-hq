/* Guerra HQ — Home: the operational starting point. Awareness, not pressure. Journal entries never appear here. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

  HQ.views.home = {
    title: 'Home',
    /* [key, name, where it sits: top, main or side]; the owner may hide each one and change the order within its place */
    SECTIONS: [['intention', 'Today’s intention', 'top'], ['capture', 'Quick capture', 'top'], ['focusnow', 'Focus session, while one is open', 'top'], ['plan', 'Priorities and capacity', 'main'], ['today', 'Today', 'main'], ['upcoming', 'Coming up: appointments, deadlines, documents', 'main'], ['objectives', 'Objectives', 'main'], ['projects', 'Projects in motion', 'main'], ['interests', 'Interests: watching, reading, learning', 'main'], ['pulse', 'Pulse', 'side'], ['quick', 'Quick access', 'side'], ['glance', 'At a glance', 'side'], ['finance', 'Finance: this month', 'side'], ['wins', 'Achievements and rewards', 'side'], ['done', 'Recently completed', 'side'], ['reflect', 'Reflect on today', 'side'], ['habits', 'Habits today', 'side'], ['week', 'This week’s workload', 'side'], ['balance', 'Life balance: this week', 'side'], ['milestones', 'Upcoming milestones', 'side']],
    PLACES: [['top', 'Top'], ['main', 'Main column'], ['side', 'Side column']],
    OFF: ['finance', 'habits', 'week', 'balance', 'milestones'], // money stays off the first screen until the owner asks for it
    shows(k) { const st = M.settings(); return this.OFF.includes(k) ? (st.homeShow || []).includes(k) : !(st.homeHide || []).includes(k); },
    ordered(place) { const o = M.settings().homeOrder || []; const at = (k) => { const i = o.indexOf(k); return i < 0 ? 1000 + this.SECTIONS.findIndex((s) => s[0] === k) : i; }; return this.SECTIONS.filter((s) => s[2] === place).sort((a, b) => at(a[0]) - at(b[0])); },
    render() {
      const td = U.today(), st = M.settings(), day = M.day(td), w = M.workload();
      const on = (k) => this.shows(k);
      const rems = M.reminders(); const dueRems = rems.filter((r) => r.due), laterRems = rems.filter((r) => !r.due);
      const fresh = !st.welcomeDismissed && S.all().filter((r) => !M.SYSTEM_TYPES.has(r.type) && !['day', 'quest', 'week'].includes(r.type)).length < 4;
      const today = M.todayTasks();
      const pri = (day.priorities || []).map(S.get).filter((t) => t && !t.deleted);
      const events = HQ.views.calendar ? S.live('event').filter((e) => HQ.views.calendar.occursOn(e, td)).sort(U.byKey('start')) : [];
      const sugg = HQ.views.checklists ? M.suggestTemplates(td) : [];
      const openRuns = S.live('clrun').filter((r) => r.status === 'open' && !r.archived);
      const waiting = M.tasks().filter((t) => t.status === 'waiting').length;
      const recentProj = M.projects().filter((p) => !p.learning && (p.status === 'active' || p.status === 'planning')).sort(U.byKey('updatedAt', -1)).slice(0, 4);
      const recentDone = S.live('task').filter((t) => t.completedAt).sort(U.byKey('completedAt', -1)).slice(0, 5);
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
      const doneWeek = S.live('task').filter((t) => (t.completions || []).some((c) => c.at > weekAgo)).length;
      const shown = today.slice(0, 7);
      const pids = new Set(pri.map((t) => t.id));

      const W = {
        intention: () => `<div class="intent">
        <label for="intent">Today’s intention</label>
        <input id="intent" type="text" value="${U.esc(day.intention || '')}" placeholder="One line for how you want today to go (optional)" data-change="home-intent" data-enter="home-intent-enter" maxlength="200">
      </div>`,
        capture: () => `<form class="capture-hero" data-submit="home-capture" aria-label="Quick capture">
        <label for="hcap" class="sr">Capture anything</label>
        <textarea id="hcap" rows="2" placeholder="Put it down here — a thought, a task, an idea, something not to forget…" data-enter="home-capture"></textarea>
        <div class="row"><span class="muted small">Goes to your Brain Dump · Enter to save · Shift+Enter for a new line${w.inbox ? ` · <a href="#inbox">${U.plural(w.inbox, 'item')} waiting there</a>` : ''}</span><button class="btn primary sm" type="submit">${U.icon('plus')} Capture</button></div>
      </form>`,
        today: () => `<section class="card">
            <div class="card-h"><h2>${U.icon('sun')} Today</h2><a class="btn sm ghost" href="#focus">Plan & focus</a></div>
            ${events.length ? `<ul class="mini" aria-label="Appointments">${events.map((e) => `<li><span class="m">${U.esc(e.allDay || !e.start ? 'All day' : e.start)}</span><a class="t" href="#open-${e.id}">${U.esc(e.title)}</a>${e.location ? `<span class="m">${U.esc(e.location)}</span>` : ''}${e.checklistId && S.get(e.checklistId) ? `<button class="btn sm" data-act="cl-activate" data-id="${e.checklistId}" data-ev="${e.id}" data-date="${td}">${U.icon('checklists')} Checklist</button>` : ''}</li>`).join('')}</ul>` : ''}
            ${laterRems.some((r) => !r.text) ? `<p class="small muted" style="margin:6px 0 0">${U.icon('bell')} Later today: ${laterRems.filter((r) => !r.text).map((r) => `${U.esc(M.hm(r.at))} ${U.esc(M.displayTitle(r.rec))}`).join(' · ')}</p>` : ''}
            ${pri.length ? `<h3 class="group-h">Priorities you chose</h3><ul class="tlist">${pri.map((t) => UI.taskRow(t)).join('')}</ul>` : ''}
            ${shown.filter((t) => !pids.has(t.id)).length ? `<h3 class="group-h">${pri.length ? 'Also scheduled' : 'Scheduled for today'}</h3><ul class="tlist">${shown.filter((t) => !pids.has(t.id)).map((t) => UI.taskRow(t)).join('')}</ul>` : ''}
            ${today.length > shown.length ? `<p class="small"><a href="#tasks-today">See all ${today.length} for today</a></p>` : ''}
            ${!events.length && !today.length && !pri.length ? UI.empty('Nothing is scheduled for today', 'That is allowed. Pick a few things in Today & focus, or simply capture what is on your mind.') : ''}
            ${sugg.length || openRuns.length ? `<h3 class="group-h">Checklists</h3><ul class="mini">${openRuns.slice(0, 3).map((r) => `<li><a class="t" href="#open-${r.id}">${U.esc(r.title)}</a><span class="m">${M.runProgress(r).d}/${M.runProgress(r).n} in progress</span></li>`).join('')}${sugg.filter((t) => !openRuns.some((r) => r.templateId === t.id)).map((t) => `<li><span class="t">${U.esc(t.title)}</span><button class="btn sm" data-act="cl-activate" data-id="${t.id}">Start</button></li>`).join('')}</ul>` : ''}
          </section>`,
        objectives: () => (M.objectives().length ? `<section class="card"><div class="card-h"><h2>${U.icon('target')} Objectives</h2><a class="btn sm ghost" href="#matrix">Priority board</a></div>
            <ul class="mini">${M.objectives().slice(0, 4).map((o) => { const p = M.objectiveProgress(o.id); return `<li style="display:grid;gap:4px"><a href="#open-${o.id}"><b>${U.esc(o.title)}</b></a><span class="m">${U.esc(M.label(M.HORIZON, o.horizon))} · ${p.total ? `${p.done}/${p.total} tasks done` : 'no tasks yet'}${o.dueDate ? ' · ' + U.esc(U.fmtDate(o.dueDate)) : ''}</span><div class="prog"><i style="width:${p.pct}%"></i></div></li>`; }).join('')}</ul></section>` : ''),
        projects: () => (recentProj.length ? `<section class="card"><div class="card-h"><h2>${U.icon('projects')} Projects in motion</h2><a class="btn sm ghost" href="#projects">All projects</a></div>
            <ul class="mini">${recentProj.map((p) => { const pr = M.progress(p.id), na = M.nextAction(p.id); return `<li style="display:grid;gap:4px"><a href="#open-${p.id}"><b>${U.esc(p.title)}</b></a><span class="m">${na ? 'Next: ' + U.esc(na.title) : 'No next action yet'} · ${pr.done}/${pr.total} done · updated ${U.esc(U.ago(p.updatedAt))}</span><div class="prog"><i style="width:${pr.pct}%"></i></div></li>`; }).join('')}</ul></section>` : ''),
        quick: () => `<section class="card">
            <div class="card-h"><h2>Quick access</h2></div>
            <nav class="quick" aria-label="Quick access">
              ${[['inbox', 'Brain Dump', 'inbox'], ['objectives', 'Objectives', 'target'], ['matrix', 'Priority board', 'matrix'], ['tasks', 'Tasks', 'tasks'], ['projects', 'Projects', 'projects'], ['notes', 'Notes', 'notes'], ['checklists', 'Checklists', 'checklists'], ['journal', 'Journal', 'journal'], ['library', 'Library', 'library'], ['finance', 'Finance', 'wallet'], ['archive', 'Archive', 'archive']].filter(([k]) => HQ.views[k]).map(([k, l, ic]) => `<a href="#${k}">${U.icon(ic)}${l}</a>`).join('')}
            </nav>
          </section>`,
        glance: () => `<section class="card">
            <div class="card-h"><h2>At a glance</h2></div>
            <div class="stats">
              <a href="#projects"><b>${w.activeProjects}</b><span>active projects</span></a>
              <a href="#tasks"><b>${w.open}</b><span>open tasks</span></a>
              <a href="#tasks-upcoming"><b>${w.due7}</b><span>due in the next 7 days</span></a>
              <a href="#tasks-completed"><b>${doneWeek}</b><span>done this week</span></a>
            </div>
            ${w.overdue ? `<p class="small muted" style="margin:10px 2px 0">${U.plural(w.overdue, 'task has', 'tasks have')} passed ${w.overdue === 1 ? 'its' : 'their'} date. <a href="#tasks-overdue">Look when you are ready</a>.</p>` : ''}
            ${waiting ? `<p class="small muted" style="margin:6px 2px 0">${U.plural(waiting, 'thing')} waiting on others. <a href="#tasks-waiting">See waiting</a>.</p>` : ''}
          </section>`,
        done: () => (recentDone.length ? `<section class="card"><div class="card-h"><h2>${U.icon('check')} Recently completed</h2></div><ul class="mini">${recentDone.map((t) => `<li><a class="t" href="#open-${t.id}">${U.esc(t.title)}</a><span class="m">${U.esc(U.ago(t.completedAt))}</span></li>`).join('')}</ul></section>` : ''),
        reflect: () => `<details class="card" ${day.reflection ? 'open' : ''}>
            <summary><b>Reflect on today</b> <span class="muted small">optional</span></summary>
            <p class="muted small">A line or two for yourself. For longer, private writing use the Journal.</p>
            <textarea rows="3" data-change="home-reflect" aria-label="Daily reflection" placeholder="How is today going?">${U.esc(day.reflection || '')}</textarea>
          </details>`,
        pulse: () => HQ.pulse.homeCard(),
        plan, focusnow, week, milestones,
        habits: () => HQ.views.habits.homeCard(),
        balance: () => (HQ.plan.balance().off ? '' : HQ.balance.homeCard()),
        upcoming,
        interests,
        finance,
        wins,
      };
      const place = (p) => this.ordered(p).filter(([k]) => on(k)).map(([k]) => W[k]()).join('\n');
      const hidden = this.SECTIONS.some(([k]) => !on(k) && !this.OFF.includes(k));

      return `
      <section class="hello">
        <div><p class="date">${U.esc(U.fmtLong(td))}</p><h1>${greet()}${st.name ? ', ' + U.esc(st.name) : ''}.</h1></div>
        <div class="load ${w.level[0]}" title="Based on what is scheduled for today"><i></i>${U.esc(w.level[1])} · ${U.plural(w.today, 'task')}${w.events ? ' · ' + U.plural(w.events, 'appointment') : ''}</div>
      </section>
      ${fresh ? `<section class="card welcome"><h2>Welcome to your headquarters</h2>
        <p>Start by putting things down. Anything you capture lands in the Brain Dump, and you can sort it later — or never. Nothing here needs a deadline, and nothing will nag you.</p>
        <ul class="plain small"><li>Press <kbd>C</kbd> anywhere to capture, <kbd>/</kbd> to search, <kbd>G</kbd> then a letter to jump (G H home, G T tasks, G N notes…).</li><li>Everything is saved on this device first. Connect your Google Drive in <a href="#sync">Google Drive & sync</a> to use it on your other devices.</li><li>Coming from the first Headquarters? Import its backup file in <a href="#settings">Settings & data</a>.</li></ul>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="cl-starters">${U.icon('checklists')} Add starter checklists</button><a class="btn" href="#settings">Set your name</a><button class="btn ghost" data-act="home-welcome-off">Hide this</button></div></section>` : ''}
      ${dueRems.length ? `<section class="card reminders" aria-label="Reminders"><div class="card-h"><h2>${U.icon('bell')} Reminders</h2></div><ul class="mini">${dueRems.map(rem).join('')}</ul></section>` : ''}
      ${place('top')}
      ${HQ.views.quest ? HQ.views.quest.homeCard() : ''}
      <div class="home-grid"><div class="hstack">${place('main')}</div><div class="hstack">${place('side')}</div></div>
      ${hidden ? `<p class="small muted">Some sections are hidden. <a href="#settings">Choose what Home shows</a>.</p>` : ''}`;
    },
  };

  /* ---------- planning widgets, read from the same functions as their own pages ---------- */
  function plan() {
    const P = HQ.plan, C = HQ.command, x = P.day(U.today()), xs = P.top3().filter((i) => !i.chosen), n = P.urgent().length; if (!x.load && !xs.length && !n) return '';
    return `<section class="card" id="home-plan"><div class="card-h"><h2>${U.icon('chart')} Your day</h2>${C.lvl(x.level)}</div>${C.meter(x)}<p class="small muted" style="margin:8px 0 0">${U.esc(C.loadText(x))}.${x.load > x.usable && x.usable ? ' <a href="#focus">See what could move</a>.' : ''}${n ? ` <a href="#focus">${U.plural(n, 'urgent task')}</a>.` : ''}</p>${xs.length ? `<h3 class="group-h">Suggested priorities</h3><ul class="mini">${xs.map((i) => `<li style="display:grid;gap:2px;grid-template-columns:1fr auto"><a href="#open-${i.t.id}">${U.esc(i.t.title)}</a><button class="btn sm" data-act="cc-choose" data-id="${i.t.id}">Today</button><span class="m wrap">${U.esc(P.because(i))}</span></li>`).join('')}</ul>` : ''}</section>`;
  }
  function focusnow() { const T = HQ.timer, s = T.state(); if (!T.isActive(s)) return ''; const t = s.taskId && S.get(s.taskId), run = T.RUNNING.includes(s.phase); return `<section class="card fnow"><span>${U.icon('timer')} <b>${U.esc(T.PHASE_LABEL[s.phase])}${run && !s.runAt ? ', paused' : ''}</b>${t ? ` · ${U.esc(t.title)}` : ''}</span><a class="btn sm primary" href="#timer">Open the timer</a></section>`; }
  function week() { const P = HQ.plan, w = U.weekStart(U.today()), x = P.weekInfo(w), top = Math.max(1, ...x.days.map((d) => Math.max(d.load, d.cap.after))); return `<section class="card"><div class="card-h"><h2>${U.icon('calendar')} This week</h2><a class="btn sm ghost" href="#focus-capacity">Capacity</a></div><ul class="capd sm">${x.days.map((d, i) => `<li class="${d.d === U.today() ? 'now' : ''}"><span>${P.DAYS[i].slice(0, 3)}</span><span class="capb"><u style="width:${((100 * d.cap.after) / top).toFixed(1)}%"></u><i class="${P.LEVELS[d.level][1]}" style="width:${((100 * d.load) / top).toFixed(1)}%"></i></span><span class="m">${P.fmt(d.load)} / ${P.fmt(d.cap.after)}</span></li>`).join('')}</ul></section>`; }
  function milestones() { const td = U.today(), xs = M.projects().filter((p) => !['completed', 'cancelled'].includes(p.status)).flatMap((p) => (p.milestones || []).filter((m) => !m.done && m.date).map((m) => ({ p, m }))).sort((a, b) => (a.m.date < b.m.date ? -1 : 1)).slice(0, 6); return `<section class="card"><div class="card-h"><h2>${U.icon('milestone')} Upcoming milestones</h2></div>${xs.length ? `<ul class="mini">${xs.map(({ p, m }) => `<li><span class="m">${U.esc(U.fmtDate(m.date))}${m.date < td ? ' (passed)' : ''}</span><a class="t" href="#open-${p.id}">${U.esc(m.title)}</a><span class="m">${U.esc(p.title)}</span></li>`).join('')}</ul>` : '<p class="muted small">No open milestone has a date.</p>'}</section>`; }

  /* ---------- optional widgets: each one stays away when it has nothing to say ---------- */
  function upcoming() {
    const td = U.today(), end = U.addDays(td, 7), xs = []; const cal = HQ.views.calendar;
    if (cal) for (const e of S.live('event')) for (let i = 1, n = 0; i <= 7 && n < 2; i++) { const d = U.addDays(td, i); if (cal.occursOn(e, d)) { n++; xs.push({ d, t: e.start || '', icon: 'calendar', id: e.id, title: e.title, note: e.allDay || !e.start ? '' : e.start }); } }
    for (const t of M.tasks()) if (M.isOpen(t) && t.dueDate > td && t.dueDate <= end) xs.push({ d: t.dueDate, t: '~', icon: 'flag', id: t.id, title: t.title, note: 'deadline' });
    for (const p of M.projects()) if (!['completed', 'cancelled'].includes(p.status) && p.dueDate > td && p.dueDate <= end) xs.push({ d: p.dueDate, t: '~', icon: 'projects', id: p.id, title: p.title, note: p.learning ? 'learning path' : 'project deadline' });
    for (const { r, days } of M.expiring()) xs.push({ d: r.date < td ? td : r.date, t: '~~', icon: 'notes', id: r.id, title: r.title, note: days < 0 ? 'expired' : 'expires' });
    if (!xs.length) return ''; xs.sort((a, b) => (a.d + a.t < b.d + b.t ? -1 : 1));
    return `<section class="card"><div class="card-h"><h2>${U.icon('calendar')} Coming up</h2><a class="btn sm ghost" href="#calendar">Calendar</a></div><ul class="mini">${xs.slice(0, 7).map((x) => `<li><span class="m">${U.esc(U.fmtDate(x.d))}</span><a class="t" href="#open-${x.id}">${U.esc(x.title)}</a><span class="m">${U.esc(x.note)}</span></li>`).join('')}</ul>${xs.length > 7 ? `<p class="small muted" style="margin:8px 0 0">And ${xs.length - 7} more.</p>` : ''}</section>`;
  }
  function interests() {
    const ms = M.media().filter((r) => r.status === 'doing').sort((a, b) => (M.opensOf(b.id).at > M.opensOf(a.id).at ? 1 : -1)).slice(0, 4), ps = M.paths().filter((p) => ['active', 'planning'].includes(p.status)).slice(0, 3); if (!ms.length && !ps.length) return '';
    return `<section class="card"><div class="card-h"><h2>${U.icon('library')} Interests</h2><a class="btn sm ghost" href="#library">Library</a></div>${ms.length ? `<ul class="mini hi">${ms.map((r) => `<li>${HQ.covers.img(r, M.mediaKind(r.category).icon)}<a class="t" href="#open-${r.id}">${U.esc(r.title)}</a><span class="m">${U.esc(M.mediaProgress(r) || M.mediaKind(r.category).verb)}</span></li>`).join('')}</ul>` : ''}${ps.length ? `<h3 class="group-h">Learning</h3><ul class="mini">${ps.map((p) => { const x = M.pathProgress(p), nx = (p.milestones || []).find((m) => !m.done); return `<li style="display:grid;gap:4px"><a href="#open-${p.id}"><b>${U.esc(p.title)}</b></a><span class="m">${nx ? 'Next: ' + U.esc(U.clip(nx.title, 60)) + ' · ' : ''}${U.esc(x.how)}</span><div class="prog"><i style="width:${x.pct}%"></i></div></li>`; }).join('')}</ul>` : ''}</section>`;
  }
  function finance() {
    if (!M.moneyInUse()) return `<section class="card"><div class="card-h"><h2>${U.icon('wallet')} Finance</h2></div><p class="muted small">Nothing recorded yet. <a href="#finance">Open Finance</a>.</p></section>`;
    const td = U.today(), m = M.month(td.slice(0, 7)), a = M.available(), next = M.planned(U.addDays(td, 14)).slice(0, 3);
    return `<section class="card"><div class="card-h"><h2>${U.icon('wallet')} This month</h2><a class="btn sm ghost" href="#finance">Finance</a></div><dl class="kv"><dt>Income</dt><dd>${U.esc(M.fmtMoney(m.income))}</dd><dt>Expenses</dt><dd>${U.esc(M.fmtMoney(m.expense))}</dd><dt>${a.kind === 'budget' ? 'Left in the budget' : 'Balance after what is planned'}</dt><dd><b>${U.esc(M.fmtMoney(a.cents))}</b></dd></dl>${next.length ? `<h3 class="group-h">Upcoming</h3><ul class="mini">${next.map((x) => `<li><span class="m">${U.esc(U.fmtDate(x.date))}</span><span class="t">${U.esc(x.p.title)}</span><span class="m">${x.p.kind === 'income' ? '+' : '−'} ${U.esc(M.fmtMoney(x.p.cents))}</span></li>`).join('')}</ul>` : ''}</section>`;
  }
  function wins() {
    const from = U.addDays(U.today(), -30), xs = []; const D = HQ.quest.dOf;
    for (const p of M.projects(true)) { if (p.status === 'completed' && p.completedAt && D(p.completedAt) >= from) xs.push({ d: D(p.completedAt), icon: 'projects', id: p.id, t: p.title }); for (const m of p.milestones || []) if (m.done && m.doneAt && D(m.doneAt) >= from) xs.push({ d: D(m.doneAt), icon: 'flag', id: p.id, t: m.title }); }
    for (const r of M.media(true)) if (r.status === 'completed' && r.doneAt >= from) xs.push({ d: r.doneAt, icon: M.mediaKind(r.category).icon, id: r.id, t: r.title });
    for (const o of S.live('objective')) if (o.completedAt && D(o.completedAt) >= from) xs.push({ d: D(o.completedAt), icon: 'target', id: o.id, t: o.title });
    const rs = HQ.quest.on() ? M.rewards().filter((r) => ['available', 'redeemed'].includes(M.rewardState(r))) : []; if (!xs.length && !rs.length) return ''; xs.sort(U.byKey('d', -1));
    return `<section class="card"><div class="card-h"><h2>${U.icon('trophy')} Achievements</h2></div>${xs.length ? `<ul class="mini">${xs.slice(0, 5).map((x) => `<li>${U.icon(x.icon)}<a class="t" href="#open-${x.id}">${U.esc(x.t)}</a><span class="m">${U.esc(U.fmtDate(x.d))}</span></li>`).join('')}</ul>` : ''}${rs.length ? `<h3 class="group-h">Rewards</h3><ul class="mini">${rs.slice(0, 4).map((r) => `<li>${U.icon('gift')}<a class="t" href="#open-${r.id}">${U.esc(r.title)}</a><span class="m">${U.esc(M.stateLabel(r))}</span></li>`).join('')}</ul>` : ''}</section>`;
  }

  function rem(r) {
    if (r.text) return `<li><span class="m">${U.icon({ doc: 'notes', money: 'wallet', supply: 'personal', capture: 'inbox', pulse: 'pulse', review: 'chart', auto: 'auto', habit: 'habit' }[r.kind] || 'bell')}</span><a class="t" href="#${r.href}">${U.esc(r.text)}</a><button class="btn sm" data-act="rem-dismiss" data-k="${U.esc(r.key)}">OK</button></li>`;
    const title = M.displayTitle(r.rec);
    return `<li><span class="m">${U.esc(r.kind === 'event' ? M.hm(r.start) : M.hm(r.at))}</span><a class="t" href="#open-${r.rec.id}">${U.esc(title)}</a>
      ${r.kind === 'task' ? `<button class="btn sm ghost" data-act="rem-snooze" data-k="${U.esc(r.key)}">In 1 hour</button>` : ''}<button class="btn sm" data-act="rem-dismiss" data-k="${U.esc(r.key)}">Done</button></li>`;
  }
  const findRem = (k) => M.reminders().find((r) => r.key === k);
  A['rem-dismiss'] = (el) => { const r = findRem(el.dataset.k); if (r) M.dismissReminder(r); };
  A['rem-snooze'] = (el) => { const r = findRem(el.dataset.k); if (r) { M.snoozeReminder(r, 60); UI.toast('I will show it again in an hour.'); } };
  A['home-welcome-off'] = () => M.saveSettings({ welcomeDismissed: true });
  A['home-capture'] = (el) => {
    const ta = document.getElementById('hcap'); const r = M.capture(ta.value); ta.value = '';
    HQ.capture.saved(r);
    ta.focus();
  };
  A['home-intent'] = (el) => { if ((M.day(U.today()).intention || '') !== el.value.trim()) { M.saveDay(U.today(), { intention: el.value.trim() }); } };
  A['home-intent-enter'] = (el) => { el.blur(); };
  A['home-reflect'] = (el) => M.saveDay(U.today(), { reflection: el.value });
})();
