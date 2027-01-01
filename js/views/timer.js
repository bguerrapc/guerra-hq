/* Guerra HQ — Focus timer (GUERRA QUEST · Pomodoro). Calm by default: no auto-transitions, no ticking, no pressure. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, T = HQ.timer, Q = HQ.quest;
  const V = (HQ.views.timer = { title: 'Focus timer' });
  const st = { tab: 'timer', mode: '', noAsk: '', hist: { from: '', to: '', task: '', project: '', status: '', kind: 'focus', stype: '' } };
  /* Focus Mode: only the activity, the clock and what is needed. It stays on through a reload until it is left. */
  const ZEN = 'guerra-hq.zen'; let zen = false; try { zen = !!localStorage.getItem(ZEN); } catch {}
  const setZen = (v) => { zen = v; try { localStorage.setItem(ZEN, v ? '1' : ''); } catch {} };
  const zenShown = () => zen && HQ.app.view === 'timer' && st.tab === 'timer' && T.RUNNING.includes(T.state().phase);
  M.inFocusMode = () => zen && T.isRunning() && T.state().phase === 'focus';
  const breakDue = (s) => { const m = T.prefs().breakAfter; return m > 0 && s.phase === 'focus' && T.elapsed(s) >= m * 60000; };
  const TABS = [['timer', 'Timer'], ['history', 'History'], ['presets', 'Presets'], ['comfort', 'Sound & comfort']];
  const STATUS = [['running', 'Running'], ['paused', 'Paused'], ['completed', 'Completed'], ['interrupted', 'Ended early'], ['abandoned', 'Abandoned']];
  V.STATUS = STATUS;
  const KIND = { focus: 'Focus', short: 'Short break', long: 'Long break' };
  const mins = (sec) => U.fmtMin(Math.round((Number(sec) || 0) / 60)) || '0m';

  V.render = (arg) => {
    if (TABS.some((t) => t[0] === arg)) st.tab = arg;
    else if (!arg) st.tab = 'timer';
    else if (arg && S.get(arg) && S.get(arg).type === 'session') { st.tab = 'history'; setTimeout(() => V.openSession(arg), 0); }
    else if (arg && arg.startsWith('day-')) { st.tab = 'history'; st.hist = { ...st.hist, from: arg.slice(4), to: arg.slice(4), kind: 'focus' }; }
    else if (arg && arg.startsWith('task-') && S.get(arg.slice(5))) { HQ.app.arg = ''; history.replaceState(null, '', '#timer'); /* once: drawing the page must not write again */ const s = T.state(); if (!T.isActive(s) || ['focus-ready', 'break-ready'].includes(s.phase)) { T.setup({ taskId: arg.slice(5), projectId: '' }); st.mode = 'task'; } st.tab = 'timer'; }
    if (zenShown()) return zenView();
    return `<header class="ph"><div><h1>Focus timer</h1><p>Work in calm, timed rounds. Focused time is recorded on the task — finishing a round never completes the task for you.</p></div></header>
      <div class="toolbar"><div class="seg" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${st.tab === k ? 'on' : ''}" aria-selected="${st.tab === k}" data-act="tm-tab" data-t="${k}">${l}</button>`).join('')}</div></div>
      ${st.tab === 'timer' ? timerTab() : st.tab === 'history' ? historyTab() : st.tab === 'presets' ? presetsTab() : comfortTab()}`;
  };

  V.after = () => document.body.classList.toggle('zen', zenShown());

  /* ---------- timer ---------- */
  function zenView() {
    const s = T.state(), d = T.dur(s), on = T.isRunning(s), task = s.taskId && S.get(s.taskId), proj = S.get(s.projectId || (task && task.projectId)), ses = s.sid && S.get(s.sid), foc = s.phase === 'focus';
    return `<section class="zen-v" aria-label="Focus Mode"><p class="zen-p">${U.esc(T.PHASE_LABEL[s.phase])}${on ? '' : ' · paused'}${proj ? ` · ${U.esc(M.displayTitle(proj))}` : ''}</p><h1>${U.esc(task ? task.title : proj ? M.displayTitle(proj) : 'Focus')}</h1>${ses && ses.objective ? `<p class="zen-o">${U.icon('target')} ${U.esc(ses.objective)}</p>` : ''}
      ${ring(s, d, on)}<p class="small muted tm-note" id="tm-rest" ${breakDue(s) ? '' : 'hidden'}>${restText()}</p>
      <div class="tm-ctl">${on ? btn('tm-pause', 'Pause', 'pause', 'primary big') : btn('tm-resume', 'Resume', 'play', 'primary big')}${foc ? btn('tm-stop', s.open ? 'Finish' : 'Stop', 'check') + btn('tm-interrupt', 'Interruption', 'flag') : btn('tm-skip', 'Skip', 'right')}</div>
      ${ses && ses.kind === 'focus' ? `<div class="fld zen-n"><label for="tmNotes">Notes</label><textarea id="tmNotes" rows="3" data-change="tm-notes" data-id="${ses.id}">${U.esc(ses.notes || '')}</textarea></div>` : ''}<button class="btn ghost sm" data-act="tm-zen">Leave Focus Mode</button></section>`;
  }
  const restText = () => `You have focused for more than ${U.fmtMin(T.prefs().breakAfter)}. A break would be fine whenever it suits you.`;
  const R = 108, CIRC = 2 * Math.PI * R;
  function ring(s, d, on) {
    const running = T.RUNNING.includes(s.phase), up = running ? s.open && s.phase === 'focus' : d.open && s.phase !== 'break-ready';
    const planned = running ? s.plannedMs : (s.phase === 'break-ready' ? (s.nextBreak === 'long' ? d.longMin : d.shortMin) : d.focusMin) * 60000;
    const remain = running ? T.remaining(s) : planned;
    const frac = planned && !up ? 1 - remain / planned : 0;
    return `<div class="tm-ring"><svg viewBox="0 0 240 240" role="img" aria-label="${up ? 'Counting up, without a set length' : 'Progress of the current round'}"><circle cx="120" cy="120" r="${R}" class="tr-bg"/><circle id="tm-ring" cx="120" cy="120" r="${R}" class="tr-fg" stroke-dasharray="${CIRC.toFixed(1)}" stroke-dashoffset="${(CIRC * (1 - frac)).toFixed(1)}" transform="rotate(-90 120 120)"/></svg>
          <div class="tm-read"><span id="tm-read" role="timer" aria-live="off">${T.fmt(up ? (running ? T.elapsed(s) : 0) : remain)}</span><span class="tm-sub" id="tm-sub">${running ? (on ? (up ? 'elapsed' : 'remaining') : 'paused') : up ? 'counts up, no set length' : 'minutes ready'}</span></div></div>`;
  }
  function timerTab() {
    const s = T.state(), d = T.dur(s), p = T.prefs();
    const running = T.RUNNING.includes(s.phase), on = T.isRunning(s);
    const task = s.taskId && S.get(s.taskId), proj = S.get(s.projectId || (task && task.projectId));
    const kindCls = ['short', 'long', 'break-ready'].includes(s.phase) ? 'brk' : s.phase === 'focus' ? 'foc' : 'idle';
    const focusing = s.phase === 'focus' || s.phase === 'prep';
    const hide = p.hideStats && running;
    const session = s.sid && S.get(s.sid);
    return `<div class="tm-grid ${hide ? 'calm' : ''}">
      <section class="card tm-card ${kindCls}" aria-label="Timer">
        <div class="tm-top"><span class="tm-phase" id="tm-phase">${U.esc(T.PHASE_LABEL[s.phase] || '')}${running && !on ? ' · paused' : ''}</span><span class="muted small">${U.esc(d.title)}${s.over && Object.keys(s.over).length ? ' · adjusted' : ''}</span></div>
        ${ring(s, d, on)}<p class="small muted tm-note" id="tm-rest" ${breakDue(s) ? '' : 'hidden'}>${restText()}</p>
        <div class="tm-seq" aria-label="Round ${((s.cycle || 0) % d.longEvery) + 1} of ${d.longEvery} before a long break">${Array.from({ length: d.longEvery }, (_, i) => `<i class="${i < (s.cycle || 0) % d.longEvery || (s.phase === 'break-ready' && s.nextBreak === 'long') ? 'done' : ''} ${i === (s.cycle || 0) % d.longEvery && s.phase === 'focus' ? 'now' : ''}"></i>`).join('')}
          <span class="muted small">${s.seqDone ? `${U.plural(s.seqDone, 'focus round')} done · ${mins(s.seqSec)} focused` : 'A long break is suggested every ' + U.plural(d.longEvery, 'round')}</span></div>
        <div class="tm-ctl">${controls(s, d)}</div>
        ${s.phase === 'break-ready' ? `<p class="small muted tm-note">${s.nextBreak === 'long' ? 'You have earned a longer rest. ' : ''}Taking a break or skipping it are both fine.</p>` : ''}
      </section>
      <div class="tm-side">
        ${resultCard(s)}
        ${running || s.phase === 'break-ready' ? taskCard(s, task, proj, session) : setupCard(s, d, task, proj)}
        ${hide ? '<p class="muted small">Statistics are hidden while the timer runs. You can change this in Sound & comfort.</p>' : statsCard()}
      </div></div>`;
  }
  const intText = (i) => U.esc([i.kind && M.label(T.INTERRUPTIONS, i.kind), i.note].filter(Boolean).join(': ') || 'Interruption');
  const btn = (act, label, ic = '', cls = '', extra = '') => `<button class="btn ${cls}" data-act="${act}" ${extra}>${ic ? U.icon(ic) : ''}${U.esc(label)}</button>`;
  function controls(s, d) {
    const on = T.isRunning(s);
    if (s.phase === 'idle' || s.phase === 'focus-ready') return `${btn('tm-start', s.phase === 'idle' ? 'Start focus' : 'Start next focus', 'play', 'primary big')}${s.phase === 'focus-ready' ? btn('tm-break', 'Take a break', 'sun', '', 'data-k="short"') + btn('tm-finish', 'Finish session', 'check', 'ghost') : ''}`;
    if (s.phase === 'break-ready') return `${btn('tm-break', `Start ${s.nextBreak === 'long' ? 'long' : 'short'} break`, 'sun', 'primary big', `data-k="${s.nextBreak}"`)}${btn('tm-break', s.nextBreak === 'long' ? 'Short break instead' : 'Long break instead', '', '', `data-k="${s.nextBreak === 'long' ? 'short' : 'long'}"`)}${btn('tm-skip', 'Skip break', 'right')}${btn('tm-start', 'Start next focus', 'play')}${btn('tm-finish', 'Finish session', 'check', 'ghost')}`;
    const pr = on ? btn('tm-pause', 'Pause', 'pause', 'primary big') : btn('tm-resume', 'Resume', 'play', 'primary big');
    if (s.phase === 'focus') return `${pr}${btn('tm-stop', s.open ? 'Finish focus' : 'Stop', s.open ? 'check' : 'x', '', 'title="End this focus now; the time is kept"')}${btn('tm-break', 'Take a break', 'sun', '', 'data-k="short" title="Pause the focus and rest; it continues afterwards"')}
      <div class="tm-more">${btn('tm-zen', 'Focus Mode', 'focus', 'sm')}${s.open ? '' : btn('tm-extend', '+5 min', 'plus', 'sm', 'data-m="5"')}${btn('tm-length', s.open ? 'Set a length' : 'Change length', 'clock', 'sm')}${btn('tm-interrupt', 'Note an interruption', 'flag', 'sm')}${btn('tm-reset', 'Reset', 'undo', 'sm')}${btn('tm-abandon', 'Abandon', 'trash', 'sm ghost')}${btn('tm-finish', 'Finish session', 'check', 'sm ghost')}</div>`;
    if (s.phase === 'short' || s.phase === 'long') return `${pr}${btn('tm-skip', s.held ? 'Back to focus' : 'Skip break', 'right')}<div class="tm-more">${btn('tm-extend', '+5 min', 'plus', 'sm', 'data-m="5"')}${btn('tm-reset', 'Reset', 'undo', 'sm')}${btn('tm-finish', 'Finish session', 'check', 'sm ghost')}</div>`;
    return `${pr}${btn('tm-now', 'Start focus now', 'play')}${btn('tm-finish', 'Finish session', 'check', 'ghost')}`;
  }
  /* Optional questions about the session that just ended. Each answer is saved by itself; ignoring them is fine. */
  const qRow = (sid, k, l, opts, v) => `<div class="fld"><span class="lab">${l}</span><div class="seg wrap" role="group" aria-label="${l}">${opts.map(([o, t]) => `<button class="${v === o ? 'on' : ''}" aria-pressed="${v === o}" data-act="tm-res" data-id="${sid}" data-k="${k}" data-v="${o}">${t}</button>`).join('')}</div></div>`;
  const resultForm = (x) => { const r = x.result || {}; return `<div class="stack-form">${qRow(x.id, 'objective', x.objective ? `Was the objective achieved? “${U.esc(x.objective)}”` : 'Did you do what you meant to?', [['yes', 'Yes'], ['partly', 'Partly'], ['no', 'Not yet']], r.objective)}${qRow(x.id, 'productivity', 'How productive did it feel?', [1, 2, 3, 4, 5].map((n) => [n, String(n)]), r.productivity)}${qRow(x.id, 'duration', 'Was the length right?', [['short', 'Too short'], ['right', 'Right'], ['long', 'Too long']], r.duration)}
    ${[['done', 'What was accomplished?'], ['next', 'What is the next step?']].map(([k, l]) => `<div class="fld"><label for="res-${k}">${l}</label><input id="res-${k}" data-change="tm-res-t" data-id="${x.id}" data-k="${k}" value="${U.esc(r[k] || '')}"></div>`).join('')}</div>`; };
  function resultCard(s) {
    const x = s.lastSid && S.get(s.lastSid); if (T.RUNNING.includes(s.phase) || !T.prefs().ask || !x || x.deleted || x.status === 'abandoned' || st.noAsk === x.id || Date.now() - new Date(x.end) > 36e5) return '';
    return `<section class="card" id="tm-result"><div class="card-h"><h2>${U.icon('check')} ${mins(x.actualSec)} recorded</h2><button class="btn sm ghost" data-act="tm-noask" data-id="${x.id}">Close</button></div><p class="small muted" style="margin-top:0">All optional. Your answers are saved as you give them.</p>${resultForm(x)}${x.result && x.result.next && !x.nextTask ? `<button class="btn sm" data-act="tm-next" data-id="${x.id}">${U.icon('plus')} Make the next step a task</button>` : ''}</section>`;
  }
  function taskCard(s, task, proj, session) {
    const tf = task ? Q.taskFocus(task.id) : null;
    return `<section class="card"><div class="card-h"><h2>${U.icon('focus')} ${task ? 'Working on' : proj ? 'Project' : 'Unassigned focus'}</h2></div>
      ${task ? `<p class="tm-task"><button class="linkish" data-act="open-task" data-id="${task.id}">${U.esc(task.title)}</button></p>
        ${proj ? `<p class="small"><a href="#open-${proj.id}">${U.icon('projects')} ${U.esc(M.displayTitle(proj))}</a></p>` : ''}
        <dl class="kv"><dt>Estimated</dt><dd>${task.estMin ? U.esc(U.fmtMin(task.estMin)) : '<span class="muted">not set</span>'}</dd><dt>Focused so far</dt><dd>${mins(tf.sec)}</dd><dt>Focus rounds</dt><dd>${tf.completed}${tf.interrupted ? ` · ${tf.interrupted} ended early` : ''}</dd>${task.dueDate ? `<dt>Deadline</dt><dd>${U.esc(U.fmtDate(task.dueDate))}</dd>` : ''}</dl>
        <div class="tm-done">${M.isDone(task) ? '<span class="st st-completed">Task completed</span>' : `<button class="btn sm" data-act="tm-task-done" data-id="${task.id}">${U.icon('check')} Mark the task complete</button>`}<span class="muted small">Separate from the timer: rounds never complete a task.</span></div>`
        : proj ? `<p class="tm-task"><a href="#open-${proj.id}">${U.esc(M.displayTitle(proj))}</a></p>` : '<p class="muted small">This round is not linked to a task. It still counts as focused time.</p>'}
      ${session && session.objective ? `<p class="small">${U.icon('target')} ${U.esc(session.objective)}</p>` : ''}
      ${session && session.kind === 'focus' ? `<div class="fld" style="margin-top:12px"><label for="tmNotes">Notes for this round <span class="hint">optional</span></label><textarea id="tmNotes" rows="2" data-change="tm-notes" data-id="${session.id}" placeholder="What are you working on?">${U.esc(session.notes || '')}</textarea></div>
        ${(session.interruptions || []).length ? `<h3 class="group-h">Interruptions</h3><ul class="mini">${session.interruptions.map((i) => `<li><span class="m">${U.esc(U.fmtStamp(i.at).split(', ').pop())}</span><span class="t">${intText(i)}</span></li>`).join('')}</ul>` : ''}` : ''}
    </section>`;
  }
  function setupCard(s, d, task, proj) {
    const mode = st.mode || (s.taskId ? 'task' : s.projectId ? 'project' : 'task');
    const open = M.tasks().filter(M.isOpen);
    const pri = new Set(M.day(U.today()).priorities || []);
    const ordered = [...open.filter((t) => pri.has(t.id)), ...open.filter((t) => !pri.has(t.id)).sort(M.taskSort)];
    const projects = M.projects().filter((p) => ['active', 'planning'].includes(p.status));
    const pTasks = s.projectId ? open.filter((t) => t.projectId === s.projectId) : [];
    return `<section class="card"><div class="card-h"><h2>${U.icon('focus')} What will you focus on?</h2></div>
      <div class="seg tm-mode" role="tablist">${[['task', 'A task'], ['project', 'A project'], ['new', 'New task'], ['none', 'Unassigned']].map(([k, l]) => `<button role="tab" class="${mode === k ? 'on' : ''}" aria-selected="${mode === k}" data-act="tm-mode" data-m="${k}">${l}</button>`).join('')}</div>
      <div class="stack-form" style="margin-top:12px">
      ${mode === 'task' ? `<div class="fld"><label for="tmTask">Task</label><select id="tmTask" data-change="tm-pick-task"><option value="">Choose an open task…</option>${ordered.map((t) => `<option value="${t.id}" ${s.taskId === t.id ? 'selected' : ''}>${pri.has(t.id) ? '★ ' : ''}${U.esc(t.title)}${t.projectId && S.get(t.projectId) ? ' · ' + U.esc(M.displayTitle(S.get(t.projectId))) : ''}</option>`).join('')}</select></div>
        ${task ? `<div class="tm-info"><b>${U.esc(task.title)}</b>${proj ? `<span class="muted small">${U.esc(M.displayTitle(proj))}</span>` : ''}<span class="small">${task.estMin ? 'Estimate ' + U.esc(U.fmtMin(task.estMin)) + ' · ' : ''}Focused ${mins(Q.taskFocus(task.id).sec)} in ${U.plural(Q.taskFocus(task.id).completed, 'round')}${task.dueDate ? ' · due ' + U.esc(U.fmtDate(task.dueDate)) : ''}</span>${task.body ? `<span class="small muted">${U.esc(U.clip(task.body, 160))}</span>` : ''}</div>` : ''}` : ''}
      ${mode === 'project' ? `<div class="fld"><label for="tmProj">Project</label><select id="tmProj" data-change="tm-pick-project"><option value="">Choose a project…</option>${projects.map((p) => `<option value="${p.id}" ${s.projectId === p.id ? 'selected' : ''}>${U.esc(M.displayTitle(p))}</option>`).join('')}</select></div>
        ${s.projectId ? `<div class="fld"><label for="tmPT">Task in this project <span class="hint">optional</span></label><select id="tmPT" data-change="tm-pick-ptask"><option value="">The project in general</option>${pTasks.map((t) => `<option value="${t.id}" ${s.taskId === t.id ? 'selected' : ''}>${U.esc(t.title)}</option>`).join('')}</select></div>` : ''}` : ''}
      ${mode === 'new' ? `<div class="fld"><label for="tmNew">New task</label><input id="tmNew" placeholder="What will you work on?" autocomplete="off" data-enter="tm-start"></div><div class="fld"><label for="tmNewP">Project <span class="hint">optional</span></label><select id="tmNewP" data-change="tm-pick-project">${'<option value="">No project</option>' + projects.map((p) => `<option value="${p.id}" ${s.projectId === p.id ? 'selected' : ''}>${U.esc(M.displayTitle(p))}</option>`).join('')}</select></div>` : ''}
      ${mode === 'none' ? '<p class="muted small">An unassigned round still counts as focused time on your Progress page.</p>' : ''}
      <div class="grid2 tm-obj"><div class="fld"><label for="tmObj">Objective <span class="hint">optional</span></label><input id="tmObj" value="${U.esc(s.objective || '')}" data-change="tm-obj" data-enter="tm-start" placeholder="What should be true at the end?" autocomplete="off" maxlength="200"></div><div class="fld"><label for="tmType">Type of session <span class="hint">optional</span></label><select id="tmType" data-change="tm-type"><option value="">Not set</option>${UI.opts(T.TYPES, s.stype || '')}</select></div></div>
      </div>
      <h3 class="group-h">Rhythm</h3>
      <div class="chips">${T.presets().map((p) => `<button class="chip ${d.id === p.id ? 'on' : ''}" data-act="tm-preset" data-id="${p.id}" aria-pressed="${d.id === p.id}">${U.esc(p.title)}</button>`).join('')}<button class="chip ${d.open ? 'on' : ''}" data-act="tm-openend" aria-pressed="${!!d.open}">No set length</button></div>
      ${(() => { const f = HQ.learn.on() && !d.open && HQ.learn.focusLength(); return f && f.min && f.conf !== 'low' && f.min !== d.focusMin ? `<p class="muted small">Based on your records, about ${f.min} minutes has worked well. ${HQ.learn.CONF[f.conf]}, ${U.plural(f.n, 'session')}. <button class="linkish" data-act="tm-uselen" data-m="${f.min}">Use it for this session</button></p>` : ''; })()}
      <div class="tm-lens">${[['focusMin', 'Focus'], ['shortMin', 'Short break'], ['longMin', 'Long break'], ['longEvery', 'Rounds before long']].map(([k, l]) => `<label>${l}<span><input type="number" min="1" max="${k === 'longEvery' ? 12 : 240}" value="${d[k]}" data-change="tm-over" data-k="${k}" aria-label="${l}${k === 'longEvery' ? '' : ' in minutes'}">${k === 'longEvery' ? '' : '<i>min</i>'}</span></label>`).join('')}</div>
      <p class="muted small">Changes apply to this session. ${s.over && Object.keys(s.over).length ? `<button class="linkish" data-act="tm-save-over">Save as a preset</button> · <button class="linkish" data-act="tm-clear-over">Back to the preset</button>` : 'Presets live in the Presets tab.'}</p>
    </section>`;
  }
  function statsCard() {
    const td = U.today(), ws = U.weekStart(td); const ss = Q.focusSessions();
    const day = ss.filter((s) => Q.dOf(s.start) === td), wk = ss.filter((s) => Q.dOf(s.start) >= ws);
    const sum = (xs) => xs.reduce((n, s) => n + Q.creditSec(s), 0);
    return `<section class="card"><div class="card-h"><h2>${U.icon('sun')} Today</h2><a class="small" href="#progress">See progress</a></div>
      <div class="stats"><a href="#timer-day-${td}" data-keep="1"><b>${mins(sum(day))}</b><span>focused today</span></a><a href="#timer-day-${td}" data-keep="1"><b>${day.filter((s) => s.status === 'completed').length}</b><span>rounds completed</span></a><a href="#progress"><b>${mins(sum(wk))}</b><span>this week</span></a><a href="#progress"><b>${wk.filter((s) => s.status === 'completed').length}</b><span>rounds this week</span></a></div></section>`;
  }

  /* live update without re-rendering */
  T.tickers.add((s) => {
    if (document.body.classList.contains('zen') !== zenShown()) document.body.classList.toggle('zen', zenShown());
    const el = document.getElementById('tm-read');
    if (el && T.RUNNING.includes(s.phase)) {
      const up = s.open && s.phase === 'focus', rem = up ? s.plannedMs : T.remaining(s); el.textContent = T.fmt(up ? T.elapsed(s) : rem);
      const rest = document.getElementById('tm-rest'); if (rest && rest.hidden === breakDue(s)) rest.hidden = !breakDue(s);
      const ring = document.getElementById('tm-ring'); if (ring && s.plannedMs) ring.setAttribute('stroke-dashoffset', (CIRC * (rem / s.plannedMs)).toFixed(1));
    }
  });

  /* ---------- history ---------- */
  V.filtered = (h = st.hist) => S.live('session').filter((s) => (h.kind === 'all' || (h.kind === 'breaks' ? s.kind !== 'focus' : s.kind === 'focus'))
    && (!h.from || Q.dOf(s.start) >= h.from) && (!h.to || Q.dOf(s.start) <= h.to) && (!h.task || s.taskId === h.task) && (!h.project || Q.projectOf(s) === h.project) && (!h.status || s.status === h.status) && (!h.stype || s.stype === h.stype))
    .sort((a, b) => (a.start < b.start ? 1 : -1));
  function historyTab() {
    const h = st.hist; const xs = V.filtered();
    const all = S.live('session');
    const tasks = [...new Set(all.map((s) => s.taskId).filter(Boolean))].map((id) => [id, (S.get(id) && S.get(id).title) || (all.find((s) => s.taskId === id) || {}).taskTitle || 'Deleted task']);
    const projs = [...new Set(all.map(Q.projectOf).filter(Boolean))].map((id) => [id, (S.get(id) && M.displayTitle(S.get(id))) || (all.find((s) => s.projectId === id) || {}).projectTitle || 'Deleted project']);
    const total = xs.reduce((n, s) => n + Q.creditSec(s), 0);
    return `<div class="filters"><label>From <input type="date" value="${U.esc(h.from)}" data-change="tm-h" data-k="from"></label><label>To <input type="date" value="${U.esc(h.to)}" data-change="tm-h" data-k="to"></label>
      <label>Task <select data-change="tm-h" data-k="task"><option value="">All tasks</option>${UI.opts(tasks, h.task)}</select></label>
      <label>Project <select data-change="tm-h" data-k="project"><option value="">All projects</option>${UI.opts(projs, h.project)}</select></label>
      <label>Status <select data-change="tm-h" data-k="status"><option value="">Any status</option>${UI.opts(STATUS, h.status)}</select></label>
      <label>Type <select data-change="tm-h" data-k="kind">${UI.opts([['focus', 'Focus'], ['breaks', 'Breaks'], ['all', 'Focus and breaks']], h.kind)}</select></label>
      <label>Session type <select data-change="tm-h" data-k="stype"><option value="">Any type</option>${UI.opts(T.TYPES, h.stype)}</select></label>
      ${h.from || h.to || h.task || h.project || h.status || h.stype ? '<button class="btn sm ghost" data-act="tm-h-clear">Clear filters</button>' : ''}</div>
      <p class="muted small">${U.plural(xs.length, 'session')} · ${mins(total)} focused. Abandoned rounds stay here but are not counted as focused time.</p>
      ${statsBlock(xs)}
      ${xs.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>Duration</th><th>Task</th><th>Project</th><th>Type</th><th>Status</th></tr></thead><tbody>
      ${xs.slice(0, 400).map((s) => { const t = s.taskId && S.get(s.taskId), pid = Q.projectOf(s), p = pid && S.get(pid); return `<tr data-act="tm-open" data-id="${s.id}" tabindex="0" role="button" aria-label="Open session from ${U.esc(U.fmtStamp(s.start))}"><td>${U.esc(U.fmtStamp(s.start))}</td><td>${mins(s.actualSec)}<span class="muted"> / ${mins(s.plannedSec)}</span></td><td>${U.esc(t ? t.title : s.taskTitle || '—')}${s.taskId && !t ? ' <span class="muted small">(deleted)</span>' : t && t.archived ? ' <span class="muted small">(archived)</span>' : ''}</td><td>${U.esc(p ? M.displayTitle(p) : s.projectTitle || '—')}</td><td>${s.stype ? U.esc(M.label(T.TYPES, s.stype)) : KIND[s.kind]}${s.unscheduled ? ' <span class="muted small">unscheduled</span>' : ''}</td><td><span class="st st-s-${s.status}">${U.esc(M.label(STATUS, s.status))}</span>${(s.interruptions || []).length ? ` <span class="muted small">${U.icon('flag')}${s.interruptions.length}</span>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>${xs.length > 400 ? '<p class="muted small">Showing the latest 400. Narrow the dates to see more.</p>' : ''}` : UI.empty('No sessions match', 'Completed, interrupted and abandoned rounds appear here as soon as they end.')}`;
  }
  /* Numbers for exactly the sessions listed below them. */
  V.stats = (xs) => {
    const fs = xs.filter((s) => s.kind === 'focus' && !['running', 'paused'].includes(s.status)), kept = fs.filter((s) => s.status !== 'abandoned'), sec = kept.reduce((n, s) => n + Q.creditSec(s), 0); const by = (f) => { const m = new Map(); for (const s of kept) m.set(f(s), (m.get(f(s)) || 0) + Q.creditSec(s) / 60); return m; };
    const wd = by((s) => (U.parseD(Q.dOf(s.start)).getDay() + 6) % 7), mo = by((s) => Q.dOf(s.start).slice(0, 7)), pr = by(Q.projectOf);
    return { n: kept.length, sec, avg: kept.length ? sec / kept.length : 0, completed: fs.filter((s) => s.status === 'completed').length, early: fs.filter((s) => s.status === 'interrupted').length, interrupted: fs.filter((s) => (s.interruptions || []).length).length, objectives: fs.filter((s) => s.result && s.result.objective === 'yes').length, weekday: HQ.plan.DAYS.map((l, i) => [l, wd.get(i) || 0]), month: [...mo].sort((a, b) => (a[0] < b[0] ? -1 : 1)), project: [...pr].sort((a, b) => b[1] - a[1]), kinds: T.INTERRUPTIONS.map(([k, l]) => [l, fs.reduce((n, s) => n + (s.interruptions || []).filter((i) => i.kind === k).length, 0)]).filter((r) => r[1]) };
  };
  function statsBlock(xs) {
    const x = V.stats(xs), ch = HQ.charts, m = (v) => mins(v * 60); if (!x.n) return ''; const chart = (t, sub, rows, name) => ch.card(t, sub, ch.hbars(rows.map(([l, v, href]) => ({ key: l, label: l, v, href: href || '' })), m, 'Nothing yet.'), ch.table([name, 'Focused'], rows.map(([l, v]) => [l, m(v)])));
    return `<div class="tiles" id="tm-stats">${[[mins(x.sec), 'focused'], [x.n, 'sessions'], [mins(x.avg), 'average session'], [x.interrupted, 'with interruptions'], [x.objectives, 'objectives achieved']].map(([v, l]) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
      <details class="tm-charts"><summary>By project, weekday and month</summary><div class="pg-grid">${chart('By project', 'Focused time in the sessions listed.', x.project.map(([id, v]) => [S.get(id) ? M.displayTitle(S.get(id)) : id ? 'Deleted project' : 'No project', v, S.get(id) && !S.get(id).deleted ? '#open-' + id : '']), 'Project')}${chart('By weekday', 'Focused time on each day of the week.', x.weekday, 'Weekday')}${chart('By month', 'Focused time in each month.', x.month.slice(-12).map(([k, v]) => [`${U.MON[+k.slice(5) - 1]} ${k.slice(0, 4)}`, v]), 'Month')}${x.kinds.length ? ch.card('Interruptions', 'Those with a type.', ch.hbars(x.kinds.map(([l, v]) => ({ key: l, label: l, v })), String, ''), ch.table(['Type', 'Times'], x.kinds)) : ''}</div></details>`;
  }
  V.openSession = (id) => {
    const draw = () => {
      const s = S.get(id); if (!s || s.deleted) return '';
      const t = s.taskId && S.get(s.taskId), pid = Q.projectOf(s), p = pid && S.get(pid);
      return `<div class="dr-h"><h2>${KIND[s.kind]} session</h2><span class="sp"></span><button class="icon-btn" data-act="drawer-close" aria-label="Close">${U.icon('x')}</button></div>
        <div class="dr-b"><dl class="kv"><dt>Started</dt><dd>${U.esc(U.fmtStamp(s.start))}</dd><dt>Ended</dt><dd>${s.end ? U.esc(U.fmtStamp(s.end)) : 'Still running'}</dd>
        <dt>Duration</dt><dd>${mins(s.actualSec)} of ${mins(s.plannedSec)} planned${s.extendedSec ? ` (extended by ${mins(s.extendedSec)})` : ''}</dd>${s.wasSec != null ? `<dt>Measured</dt><dd>${mins(s.wasSec)}, corrected by you</dd>` : ''}${s.pausedSec ? `<dt>Paused</dt><dd>${mins(s.pausedSec)}</dd>` : ''}${s.objective ? `<dt>Objective</dt><dd>${U.esc(s.objective)}</dd>` : ''}
        <dt>Status</dt><dd><span class="st st-s-${s.status}">${U.esc(M.label(STATUS, s.status))}</span></dd>
        <dt>Task</dt><dd>${t ? `<button class="linkish" data-act="open-task" data-id="${t.id}">${U.esc(t.title)}</button>` : U.esc(s.taskTitle || '—') + (s.taskId ? ' <span class="muted small">(task deleted; history kept)</span>' : '')}</dd>
        <dt>Project</dt><dd>${p ? `<a href="#open-${p.id}">${U.esc(M.displayTitle(p))}</a>` : U.esc(s.projectTitle || '—')}</dd><dt>Category</dt><dd>${U.esc(Q.catOf(s))}</dd></dl>
        ${(s.interruptions || []).length ? `<h3 class="group-h">Interruptions</h3><ul class="mini">${s.interruptions.map((i) => `<li><span class="m">${U.esc(U.fmtStamp(i.at))}</span><span class="t">${intText(i)}</span></li>`).join('')}</ul>` : ''}
        <div class="fld" style="margin-top:12px"><label for="sesN">Notes</label><textarea id="sesN" rows="3" data-change="tm-notes" data-id="${s.id}">${U.esc(s.notes || '')}</textarea></div>
        ${s.kind === 'focus' && !['running', 'paused'].includes(s.status) ? `<div class="fld" style="margin-top:12px"><label for="sesT">Type of session</label><select id="sesT" data-change="tm-ses" data-id="${s.id}" data-k="stype"><option value="">Not set</option>${UI.opts(T.TYPES, s.stype || '')}</select></div><details class="dr-more" ${s.result ? 'open' : ''}><summary>How it went</summary>${resultForm(s)}</details>
          <div class="chips" style="margin-top:12px"><button class="btn sm" data-act="tm-correct" data-id="${s.id}">Correct the duration</button></div><label class="check-line small"><input type="checkbox" data-act="tm-nolearn" data-id="${s.id}" ${s.noLearn ? 'checked' : ''}> Leave this session out of estimates and patterns</label>` : ''}
        ${['running', 'paused'].includes(s.status) ? '' : `<p style="margin-top:16px"><button class="btn sm ghost" data-act="tm-del" data-id="${s.id}">${U.icon('trash')} Delete this record</button></p><p class="muted small">XP already earned is kept either way.</p>`}</div>`;
    };
    UI.drawer.open(draw(), { label: 'Focus session', onClose: () => { HQ.app.drawerRefresh = null; } });
    HQ.app.drawerRefresh = () => { const a = document.activeElement, dr = document.getElementById('drawer'); if (a && dr.contains(a) && a.dataset.change) return; const n = draw(); if (!n) return UI.drawer.close(); dr.innerHTML = n; };
  };

  /* ---------- presets ---------- */
  function presetsTab() {
    const cur = T.dur().id;
    return `<p class="muted">Presets are starting points, never rules. Durations can still be changed at any time, even mid-round.</p>
      <div class="ph-actions" style="margin:8px 0 16px"><button class="btn primary" data-act="tm-p-new">${U.icon('plus')} New preset</button></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Name</th><th>Focus</th><th>Short</th><th>Long</th><th>Long after</th><th>Automatic</th><th></th></tr></thead><tbody>
      ${T.presets().map((p) => `<tr><td><b>${U.esc(p.title)}</b>${p.builtin ? ' <span class="muted small">built in</span>' : ''}${cur === p.id ? ' <span class="st st-completed">in use</span>' : ''}</td><td>${p.focusMin} min</td><td>${p.shortMin} min</td><td>${p.longMin} min</td><td>${p.longEvery} rounds</td><td class="small">${[p.autoBreak && 'breaks', p.autoFocus && 'next focus', p.prepSec && `${p.prepSec}s to get ready`, p.transitionSec && `${p.transitionSec}s transition`].filter(Boolean).join(', ') || '<span class="muted">nothing</span>'}</td>
        <td class="row-actions">${cur === p.id ? '' : `<button class="btn sm" data-act="tm-preset" data-id="${p.id}">Use</button>`}${p.builtin ? `<button class="btn sm ghost" data-act="tm-p-dup" data-id="${p.id}">Duplicate</button>` : `<button class="btn sm ghost" data-act="tm-p-edit" data-id="${p.id}">Edit</button><button class="btn sm ghost" data-act="tm-p-del" data-id="${p.id}">Delete</button>`}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  const presetFields = (p) => [
    { name: 'title', label: 'Name', value: p.title || '', required: true, placeholder: 'e.g. Writing mornings' },
    { name: 'focusMin', label: 'Focus (minutes)', type: 'number', value: p.focusMin ?? 25 }, { name: 'shortMin', label: 'Short break (minutes)', type: 'number', value: p.shortMin ?? 5 },
    { name: 'longMin', label: 'Long break (minutes)', type: 'number', value: p.longMin ?? 15 }, { name: 'longEvery', label: 'Focus rounds before a long break', type: 'number', value: p.longEvery ?? 4 },
    { name: 'prepSec', label: 'Time to get ready before focus (seconds, 0 = none)', type: 'number', value: p.prepSec ?? 0 }, { name: 'transitionSec', label: 'Transition before the next focus (seconds, 0 = none)', type: 'number', value: p.transitionSec ?? 0 },
    { name: 'autoBreak', label: 'Start breaks automatically', type: 'checkbox', value: !!p.autoBreak }, { name: 'autoFocus', label: 'Start the next focus automatically after a break', type: 'checkbox', value: !!p.autoFocus },
  ];
  const presetFrom = (v, base = {}) => ({ ...base, type: 'preset', title: String(v.title || '').trim(), focusMin: Number(v.focusMin), shortMin: Number(v.shortMin), longMin: Number(v.longMin), longEvery: Math.round(Number(v.longEvery)), prepSec: Math.round(Number(v.prepSec) || 0), transitionSec: Math.round(Number(v.transitionSec) || 0), autoBreak: !!v.autoBreak, autoFocus: !!v.autoFocus, tags: [] });
  const editPreset = async (p, title) => { const v = await UI.form(title, presetFields(p)); if (!v) return null; return S.put(presetFrom(v, p.builtin || !p.id ? { id: U.uid() } : M.clone(p))); };

  /* ---------- comfort ---------- */
  function comfortTab() {
    const p = T.prefs();
    const sw = (k, label, hint) => `<label class="switch"><input type="checkbox" data-change="tm-pref" data-k="${k}" ${p[k] ? 'checked' : ''}><span><b>${label}</b>${hint ? `<span class="muted small">${hint}</span>` : ''}</span></label>`;
    return `<div class="grid2"><section class="card"><div class="card-h"><h2>${U.icon('bell')} Notifications</h2></div>
      <div class="stack-form">${sw('visual', 'Visual notice', 'A quiet message when a round or break ends.')}${sw('audio', 'Sound', 'A short sound when a round or break ends.')}
      <div class="fld"><label for="tmSnd">Completion sound</label><div style="display:flex;gap:8px"><select id="tmSnd" data-change="tm-pref" data-k="sound">${UI.opts(T.SOUNDS, p.sound)}</select><button class="btn" data-act="tm-test">${U.icon('play')} Test</button></div></div>
      <div class="fld"><label for="tmVol">Volume</label><input id="tmVol" type="range" min="0.05" max="1" step="0.05" value="${p.volume}" data-change="tm-pref" data-k="volume"></div>
      ${sw('tick', 'Ticking sound during focus', 'Off by default.')}</div></section>
      <section class="card"><div class="card-h"><h2>${U.icon('sun')} Comfort</h2></div><div class="stack-form">
      ${sw('zen', 'Start in Focus Mode', 'The rest of Headquarters steps aside while a round runs, and its notices wait.')}
      ${sw('ask', 'Ask how it went after a round', 'A few optional questions. They are never needed to continue.')}
      <div class="fld"><label for="tmBr">Suggest a break after</label><select id="tmBr" data-change="tm-pref" data-k="breakAfter">${UI.opts([[0, 'Never'], [25, '25 minutes'], [50, '50 minutes'], [75, '75 minutes'], [90, '90 minutes'], [120, '2 hours']], Number(p.breakAfter))}</select></div>
      ${sw('hideStats', 'Hide statistics while the timer runs', 'Only the timer and your task stay on screen.')}
      ${sw('animations', 'Animations', 'The ring and celebrations move gently. Turn off for a still screen.')}
      <p class="small muted">Automatic transitions are set per preset and are off in all built-in presets. You can always pause, extend, change the length, take a break whenever you need one, or stop. A missed or interrupted round is never a failure, and nothing is ever taken away.</p></div></section></div>`;
  }

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  A['tm-tab'] = (el) => HQ.app.go('timer', el.dataset.t === 'timer' ? '' : el.dataset.t);
  A['tm-mode'] = (el) => { st.mode = el.dataset.m; if (st.mode === 'none' || st.mode === 'new') T.setup({ taskId: '', projectId: st.mode === 'new' ? T.state().projectId : '' }); rr(); };
  A['tm-pick-task'] = (el) => { const t = S.get(el.value); T.setup({ taskId: el.value, projectId: t ? t.projectId || '' : '' }); };
  A['tm-pick-project'] = (el) => T.setup({ projectId: el.value, taskId: '' });
  A['tm-pick-ptask'] = (el) => T.setup({ taskId: el.value });
  A['tm-preset'] = (el) => { const s = T.state(); if (T.RUNNING.includes(s.phase)) throw new HQ.ValidationError('Finish or pause this round first, or use “Change length”.'); T.setup({ presetId: el.dataset.id }); UI.toast(`Using “${T.preset(el.dataset.id).title}”`); };
  A['tm-over'] = (el) => {
    const k = el.dataset.k, v = Math.round(Number(el.value)); const max = k === 'longEvery' ? 12 : 240;
    if (!(v >= 1 && v <= max)) { el.value = T.dur()[k]; throw new HQ.ValidationError(k === 'longEvery' ? 'Choose 1 to 12 rounds.' : 'Choose between 1 and 240 minutes.'); }
    const s = T.state(); T.setup({ over: { ...(s.over || {}), [k]: v } });
    const r = document.getElementById('tm-read'); if (r && k === 'focusMin' && ['idle', 'focus-ready'].includes(s.phase)) r.textContent = T.fmt(v * 60000);
  };
  A['tm-clear-over'] = () => T.setup({ over: {} });
  A['tm-save-over'] = async () => { const d = T.dur(); const p = await editPreset({ ...d, id: '', builtin: false, title: '' }, 'Save as a preset'); if (p) { T.setup({ presetId: p.id }); UI.toast('Preset saved'); } };
  A['tm-start'] = () => {
    T.audio();
    const s = T.state(); const mode = st.mode || (s.taskId ? 'task' : s.projectId ? 'project' : 'task');
    let newTask = ''; const ob = document.getElementById('tmObj'); if (ob && ob.value !== (s.objective || '')) T.setup({ objective: ob.value });
    if (mode === 'new' && ['idle', 'focus-ready'].includes(s.phase)) { const i = document.getElementById('tmNew'); newTask = (i && i.value.trim()) || ''; if (!newTask) throw new HQ.ValidationError('Write the new task first, or choose “Unassigned”.'); }
    if (mode === 'task' && !s.taskId && s.phase === 'idle' && st.mode === 'task') throw new HQ.ValidationError('Choose a task, or pick “Unassigned”.');
    if (T.start({ newTask })) { if (newTask) st.mode = 'task'; if (T.prefs().zen) { setZen(true); rr(); } }
  };
  A['tm-now'] = () => { const s = T.state(); if (s.phase === 'prep' || s.phase === 'transition') { s.plannedMs = 0; s.accMs = 0; s.runAt = Date.now(); S.put(s); T.check(); } };
  A['tm-pause'] = () => T.pause();
  A['tm-resume'] = () => { T.audio(); T.resume(); };
  A['tm-stop'] = () => { const r = T.endFocus(T.state().open ? 'completed' : 'interrupted'); if (r && r.discarded) UI.toast('Stopped. A round under 20 seconds is not recorded.'); else if (r) UI.toast(`Saved ${mins(r.actualSec)} of focus. Take a break, or start again when ready.`); };
  A['tm-abandon'] = async () => { if (T.elapsed() > 60000 && !(await UI.confirm('Abandon this round?', 'It stays in your history as abandoned and does not count as focused time. Nothing else is taken away.', 'Abandon round'))) return; T.abandon(); };
  A['tm-break'] = (el) => { T.audio(); T.startBreak(el.dataset.k); };
  A['tm-skip'] = () => T.skipBreak();
  A['tm-extend'] = (el) => { T.extend(Number(el.dataset.m) || 5); UI.toast(`Added ${el.dataset.m || 5} minutes`); };
  A['tm-length'] = async () => { const s = T.state(); const v = await UI.form('Change the length of this round', [{ name: 'm', label: 'Total minutes for this round', type: 'number', value: Math.round(s.plannedMs / 60000), required: true }], 'Change'); if (v) T.setLength(v.m); };
  A['tm-interrupt'] = async () => { const v = await UI.form('Note an interruption', [{ name: 'k', label: 'What kind?', type: 'select', options: [['', 'Not set'], ...T.INTERRUPTIONS], value: '' }, { name: 'n', label: 'What happened? (optional)', placeholder: 'e.g. phone call' }], 'Save and pause'); if (v) { T.interrupt(v.n, v.k); UI.toast('Noted. The round is paused — resume whenever you are ready.'); } };
  A['tm-reset'] = async () => { if (T.elapsed() > 60000 && !(await UI.confirm('Reset the countdown?', 'The current round starts again from the full length. The time already spent in it is not recorded.', 'Reset'))) return; T.reset(); };
  A['tm-finish'] = () => { const r = T.finish(); UI.toast(r.done || r.sec ? `Session finished: ${U.plural(r.done, 'round')}, ${mins(r.sec)} focused.` : 'Session finished.'); };
  A['tm-zen'] = () => { setZen(!zen); rr(); };
  A['tm-obj'] = (el) => T.setup({ objective: el.value }); A['tm-type'] = (el) => T.setup({ stype: el.value });
  A['tm-openend'] = () => { const o = { ...(T.state().over || {}) }; if (o.open) delete o.open; else o.open = true; T.setup({ over: o }); };
  A['tm-uselen'] = (el) => T.setup({ over: { ...(T.state().over || {}), focusMin: +el.dataset.m } });
  A['tm-res'] = (el) => { const k = el.dataset.k, v = k === 'productivity' ? +el.dataset.v : el.dataset.v, r = (S.get(el.dataset.id) || {}).result || {}; T.setResult(el.dataset.id, { [k]: r[k] === v ? '' : v }); };
  A['tm-res-t'] = (el) => T.setResult(el.dataset.id, { [el.dataset.k]: el.value.trim() });
  A['tm-noask'] = (el) => { st.noAsk = el.dataset.id; rr(); };
  A['tm-next'] = (el) => { const s = S.get(el.dataset.id); const t = M.newTask({ title: s.result.next, projectId: Q.projectOf(s) }); S.put({ ...M.clone(s), nextTask: t.id }); UI.toast('Added to your tasks.', { action: { label: 'Open', fn: () => HQ.views.tasks.openTask(t.id) } }); };
  A['tm-ses'] = (el) => S.put({ ...M.clone(S.get(el.dataset.id)), [el.dataset.k]: el.value });
  A['tm-nolearn'] = (el) => S.put({ ...M.clone(S.get(el.dataset.id)), noLearn: el.checked });
  A['tm-correct'] = async (el) => { const s = S.get(el.dataset.id), old = M.clone(s); const v = await UI.form('Correct the duration', [{ name: 'm', label: 'Minutes really worked', type: 'number', min: 1, value: Math.round(s.actualSec / 60), required: true }]); if (v) { T.correct(s.id, v.m); UI.toast('Duration corrected', { undo: () => S.put(old) }); } };
  A['tm-notes'] = (el) => T.setNotes(el.dataset.id, el.value);
  A['tm-task-done'] = (el) => { const r = M.toggleTask(el.dataset.id); UI.toast(r && r.recurring ? 'Done — the next one is scheduled.' : 'Task completed', { undo: () => M.toggleTask(el.dataset.id) }); };
  A['tm-h'] = (el) => { st.hist = { ...st.hist, [el.dataset.k]: el.value }; rr(); };
  A['tm-h-clear'] = () => { st.hist = { from: '', to: '', task: '', project: '', status: '', kind: 'focus', stype: '' }; rr(); };
  A['tm-open'] = (el) => V.openSession(el.dataset.id);
  A['tm-del'] = async (el) => { if (!(await UI.confirm('Delete this session record?', 'It moves to the Trash and stops counting in your statistics. Earned XP is kept.', 'Delete', true))) return; M.trash(el.dataset.id); UI.drawer.close(); UI.toast('Moved to Trash', { undo: () => M.restore(el.dataset.id) }); };
  A['tm-p-new'] = async () => { const p = await editPreset({}, 'New preset'); if (p) UI.toast('Preset saved'); };
  A['tm-p-dup'] = async (el) => { const b = T.preset(el.dataset.id); const p = await editPreset({ ...b, title: b.title + ' (my version)' }, 'New preset'); if (p) UI.toast('Preset saved'); };
  A['tm-p-edit'] = async (el) => { const p = await editPreset(S.get(el.dataset.id), 'Edit preset'); if (p) UI.toast('Preset updated'); };
  A['tm-p-del'] = async (el) => {
    const p = S.get(el.dataset.id); if (!(await UI.confirm('Delete this preset?', `“${p.title}” will be removed. Past sessions keep their records.`, 'Delete', true))) return;
    const s = T.state(); if ((s.presetId || T.prefs().presetId) === p.id) { if (!T.RUNNING.includes(s.phase)) T.setup({ presetId: 'builtin-25' }); }
    S.purge(p.id); UI.toast('Preset deleted', { undo: () => S.put({ ...p, deleted: false }) });
  };
  A['tm-pref'] = (el) => { const k = el.dataset.k; T.savePrefs({ [k]: el.type === 'checkbox' ? el.checked : ['volume', 'breakAfter'].includes(k) ? Number(el.value) : el.value }); document.body.classList.toggle('no-anim', !T.prefs().animations || Q.cfg().intensity === 'minimal'); };
  A['tm-test'] = () => { if (!T.play(T.prefs().sound)) UI.toast('Sound is not available in this browser.', { kind: 'warn' }); };

  /* keyboard: space toggles pause while on the timer (not while typing) */
  document.addEventListener('keydown', (e) => {
    if (HQ.app.view !== 'timer' || st.tab !== 'timer' || e.key !== ' ' || e.target.matches('input,textarea,select,button,[contenteditable="true"]') || document.querySelector('.modal-back')) return;
    const s = T.state(); if (!T.RUNNING.includes(s.phase)) return; e.preventDefault(); UI.guard(() => (s.runAt ? T.pause() : T.resume()))();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('tr[data-act="tm-open"]')) V.openSession(e.target.dataset.id); });
})();
