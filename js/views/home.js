/* Guerra HQ — Home: the operational starting point. Awareness, not pressure. Journal entries never appear here. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

  HQ.views.home = {
    title: 'Home',
    SECTIONS: [['intention', 'Today’s intention'], ['capture', 'Quick capture'], ['today', 'Today'], ['pulse', 'Pulse'], ['objectives', 'Objectives'], ['projects', 'Projects in motion'], ['quick', 'Quick access'], ['glance', 'At a glance'], ['done', 'Recently completed'], ['reflect', 'Reflect on today']],
    render() {
      const td = U.today(), st = M.settings(), day = M.day(td), w = M.workload();
      const hide = new Set(st.homeHide || []); const on = (k) => !hide.has(k);
      const rems = M.reminders(); const dueRems = rems.filter((r) => r.due), laterRems = rems.filter((r) => !r.due);
      const fresh = !st.welcomeDismissed && S.all().filter((r) => !M.SYSTEM_TYPES.has(r.type) && !['day', 'quest', 'week'].includes(r.type)).length < 4;
      const today = M.todayTasks();
      const pri = (day.priorities || []).map(S.get).filter((t) => t && !t.deleted);
      const events = HQ.views.calendar ? S.live('event').filter((e) => HQ.views.calendar.occursOn(e, td)).sort(U.byKey('start')) : [];
      const sugg = HQ.views.checklists ? M.suggestTemplates(td) : [];
      const openRuns = S.live('clrun').filter((r) => r.status === 'open' && !r.archived);
      const waiting = M.tasks().filter((t) => t.status === 'waiting').length;
      const recentProj = M.projects().filter((p) => p.status === 'active' || p.status === 'planning').sort(U.byKey('updatedAt', -1)).slice(0, 4);
      const recentDone = S.live('task').filter((t) => t.completedAt).sort(U.byKey('completedAt', -1)).slice(0, 5);
      const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
      const doneWeek = S.live('task').filter((t) => (t.completions || []).some((c) => c.at > weekAgo)).length;
      const shown = today.slice(0, 7);
      const pids = new Set(pri.map((t) => t.id));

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
      ${on('intention') ? `<div class="intent">
        <label for="intent">Today’s intention</label>
        <input id="intent" type="text" value="${U.esc(day.intention || '')}" placeholder="One line for how you want today to go (optional)" data-change="home-intent" data-enter="home-intent-enter" maxlength="200">
      </div>` : ''}
      ${on('capture') ? `<form class="capture-hero" data-submit="home-capture" aria-label="Quick capture">
        <label for="hcap" class="sr">Capture anything</label>
        <textarea id="hcap" rows="2" placeholder="Put it down here — a thought, a task, an idea, something not to forget…" data-enter="home-capture"></textarea>
        <div class="row"><span class="muted small">Goes to your Brain Dump · Enter to save · Shift+Enter for a new line${w.inbox ? ` · <a href="#inbox">${U.plural(w.inbox, 'item')} waiting there</a>` : ''}</span><button class="btn primary sm" type="submit">${U.icon('plus')} Capture</button></div>
      </form>` : ''}
      ${HQ.views.quest ? HQ.views.quest.homeCard() : ''}
      <div class="home-grid">
        <div>
          ${on('today') ? `<section class="card">
            <div class="card-h"><h2>${U.icon('sun')} Today</h2><a class="btn sm ghost" href="#focus">Plan & focus</a></div>
            ${events.length ? `<ul class="mini" aria-label="Appointments">${events.map((e) => `<li><span class="m">${U.esc(e.allDay || !e.start ? 'All day' : e.start)}</span><a class="t" href="#open-${e.id}">${U.esc(e.title)}</a>${e.location ? `<span class="m">${U.esc(e.location)}</span>` : ''}${e.checklistId && S.get(e.checklistId) ? `<button class="btn sm" data-act="cl-activate" data-id="${e.checklistId}" data-ev="${e.id}" data-date="${td}">${U.icon('checklists')} Checklist</button>` : ''}</li>`).join('')}</ul>` : ''}
            ${laterRems.length ? `<p class="small muted" style="margin:6px 0 0">${U.icon('bell')} Later today: ${laterRems.map((r) => `${U.esc(M.hm(r.at))} ${U.esc(M.displayTitle(r.rec))}`).join(' · ')}</p>` : ''}
            ${pri.length ? `<h3 class="group-h">Priorities you chose</h3><ul class="tlist">${pri.map((t) => UI.taskRow(t)).join('')}</ul>` : ''}
            ${shown.filter((t) => !pids.has(t.id)).length ? `<h3 class="group-h">${pri.length ? 'Also scheduled' : 'Scheduled for today'}</h3><ul class="tlist">${shown.filter((t) => !pids.has(t.id)).map((t) => UI.taskRow(t)).join('')}</ul>` : ''}
            ${today.length > shown.length ? `<p class="small"><a href="#tasks-today">See all ${today.length} for today</a></p>` : ''}
            ${!events.length && !today.length && !pri.length ? UI.empty('Nothing is scheduled for today', 'That is allowed. Pick a few things in Today & focus, or simply capture what is on your mind.') : ''}
            ${sugg.length || openRuns.length ? `<h3 class="group-h">Checklists</h3><ul class="mini">${openRuns.slice(0, 3).map((r) => `<li><a class="t" href="#open-${r.id}">${U.esc(r.title)}</a><span class="m">${M.runProgress(r).d}/${M.runProgress(r).n} in progress</span></li>`).join('')}${sugg.filter((t) => !openRuns.some((r) => r.templateId === t.id)).map((t) => `<li><span class="t">${U.esc(t.title)}</span><button class="btn sm" data-act="cl-activate" data-id="${t.id}">Start</button></li>`).join('')}</ul>` : ''}
          </section>` : ''}
          ${on('objectives') && M.objectives().length ? `<section class="card section"><div class="card-h"><h2>${U.icon('target')} Objectives</h2><a class="btn sm ghost" href="#matrix">Priority board</a></div>
            <ul class="mini">${M.objectives().slice(0, 4).map((o) => { const p = M.objectiveProgress(o.id); return `<li style="display:grid;gap:4px"><a href="#open-${o.id}"><b>${U.esc(o.title)}</b></a><span class="m">${U.esc(M.label(M.HORIZON, o.horizon))} · ${p.total ? `${p.done}/${p.total} tasks done` : 'no tasks yet'}${o.dueDate ? ' · ' + U.esc(U.fmtDate(o.dueDate)) : ''}</span><div class="prog"><i style="width:${p.pct}%"></i></div></li>`; }).join('')}</ul></section>` : ''}
          ${on('projects') && recentProj.length ? `<section class="card section"><div class="card-h"><h2>${U.icon('projects')} Projects in motion</h2><a class="btn sm ghost" href="#projects">All projects</a></div>
            <ul class="mini">${recentProj.map((p) => { const pr = M.progress(p.id), na = M.nextAction(p.id); return `<li style="display:grid;gap:4px"><a href="#open-${p.id}"><b>${U.esc(p.title)}</b></a><span class="m">${na ? 'Next: ' + U.esc(na.title) : 'No next action yet'} · ${pr.done}/${pr.total} done · updated ${U.esc(U.ago(p.updatedAt))}</span><div class="prog"><i style="width:${pr.pct}%"></i></div></li>`; }).join('')}</ul></section>` : ''}
        </div>
        <div>
          ${on('pulse') ? HQ.pulse.homeCard() : ''}
          ${on('quick') ? `<section class="card ${on('pulse') ? 'section' : ''}">
            <div class="card-h"><h2>Quick access</h2></div>
            <nav class="quick" aria-label="Quick access">
              ${[['inbox', 'Brain Dump', 'inbox'], ['objectives', 'Objectives', 'target'], ['matrix', 'Priority board', 'matrix'], ['tasks', 'Tasks', 'tasks'], ['projects', 'Projects', 'projects'], ['notes', 'Notes', 'notes'], ['checklists', 'Checklists', 'checklists'], ['journal', 'Journal', 'journal'], ['archive', 'Archive', 'archive']].filter(([k]) => HQ.views[k]).map(([k, l, ic]) => `<a href="#${k}">${U.icon(ic)}${l}</a>`).join('')}
            </nav>
          </section>` : ''}
          ${on('glance') ? `<section class="card section">
            <div class="card-h"><h2>At a glance</h2></div>
            <div class="stats">
              <a href="#projects"><b>${w.activeProjects}</b><span>active projects</span></a>
              <a href="#tasks"><b>${w.open}</b><span>open tasks</span></a>
              <a href="#tasks-upcoming"><b>${w.due7}</b><span>due in the next 7 days</span></a>
              <a href="#tasks-completed"><b>${doneWeek}</b><span>done this week</span></a>
            </div>
            ${w.overdue ? `<p class="small muted" style="margin:10px 2px 0">${U.plural(w.overdue, 'task has', 'tasks have')} passed ${w.overdue === 1 ? 'its' : 'their'} date. <a href="#tasks-overdue">Look when you are ready</a>.</p>` : ''}
            ${waiting ? `<p class="small muted" style="margin:6px 2px 0">${U.plural(waiting, 'thing')} waiting on others. <a href="#tasks-waiting">See waiting</a>.</p>` : ''}
          </section>` : ''}
          ${on('done') && recentDone.length ? `<section class="card section"><div class="card-h"><h2>${U.icon('check')} Recently completed</h2></div><ul class="mini">${recentDone.map((t) => `<li><a class="t" href="#open-${t.id}">${U.esc(t.title)}</a><span class="m">${U.esc(U.ago(t.completedAt))}</span></li>`).join('')}</ul></section>` : ''}
          ${on('reflect') ? `<details class="card section" ${day.reflection ? 'open' : ''}>
            <summary><b>Reflect on today</b> <span class="muted small">optional</span></summary>
            <p class="muted small">A line or two for yourself. For longer, private writing use the Journal.</p>
            <textarea rows="3" data-change="home-reflect" aria-label="Daily reflection" placeholder="How is today going?">${U.esc(day.reflection || '')}</textarea>
          </details>` : ''}
        </div>
      </div>
      ${hide.size ? `<p class="small muted">Some sections are hidden. <a href="#settings">Choose what Home shows</a>.</p>` : ''}`;
    },
  };

  function rem(r) {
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
