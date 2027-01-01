/* Guerra HQ — Calendar: appointments and commitments, plus dated tasks and milestones. Undated tasks are never given a date. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { mode: 'month', date: U.today(), show: { events: true, tasks: true, ms: true} };
  const V = (HQ.views.calendar = { title: 'Calendar' });
  const KINDS = [['appointment', 'Appointment'], ['personal', 'Personal commitment'], ['activity', 'Scheduled activity']];

  /* Does event e happen on date d (including repeats)? */
  V.occursOn = (e, d) => {
    if (!e || e.deleted || e.archived || !e.date || d < e.date) return false;
    if (e.date === d) return true;
    const r = e.recur; if (!r || !r.freq) return false;
    if (r.until && d > r.until) return false;
    if ((e.skip || []).includes(d)) return false;
    const n = Math.max(1, +r.interval || 1), a = U.parseD(e.date), b = U.parseD(d);
    if (r.freq === 'daily') return U.diffDays(e.date, d) % n === 0;
    if (r.freq === 'weekly') return U.diffDays(e.date, d) % (7 * n) === 0;
    if (r.freq === 'monthly') { const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); return months % n === 0 && U.addMonths(e.date, months) === d; }
    if (r.freq === 'yearly') { const years = b.getFullYear() - a.getFullYear(); return years % n === 0 && U.addMonths(e.date, 12 * years) === d; }
    return false;
  };
  const itemsOn = (d) => {
    const out = [];
    if (st.show.events) S.live('event').filter((e) => V.occursOn(e, d)).sort((a, b) => (a.allDay ? '' : a.start || '').localeCompare(b.allDay ? '' : b.start || '')).forEach((e) => out.push({ id: e.id, title: (e.start && !e.allDay ? e.start + ' ' : '') + e.title, cls: 'appt ' + (e.kind || ''), act: 'ev-open', ev: e, date: d }));
    const plan = st.show.tasks && (S.get('day-' + d) || {}).plan; for (const b of (plan && plan.blocks) || []) { const t = S.get(b.taskId); if (t && !t.deleted) out.push({ id: t.id, title: `${b.start} ${b.title}`, cls: 'task plan' + (M.isDone(t) ? ' done' : ''), act: 'open-task', t, b }); }
    if (st.show.ms) for (const p of M.projects()) for (const m of p.milestones || []) if (m.date === d) out.push({ id: p.id, title: '◆ ' + m.title, cls: 'ms', act: 'open-any', p });
    if (st.show.tasks) M.tasks().filter((t) => t.dueDate === d && t.status !== 'cancelled').forEach((t) => out.push({ id: t.id, title: t.title, cls: 'task' + (M.isDone(t) ? ' done' : ''), act: 'open-task', t }));
    return out;
  };

  V.render = (arg) => {
    const e = arg && S.get(arg); if (e && e.type === 'event') { st.date = e.date; setTimeout(() => editEvent(e.id), 0); }
    let head = `<header class="ph"><div><h1>Calendar</h1><p>Appointments are filled in; tasks with a deadline are outlined. Tasks without dates stay out of here.</p></div>
      <div class="ph-actions"><button class="btn" data-act="ics-out">${U.icon('download')} Export .ics</button><label class="btn file-btn">${U.icon('upload')} Import .ics<input type="file" accept=".ics,text/calendar" data-act="ics-in" hidden></label><button class="btn primary" data-act="ev-new" data-d="${st.date}">${U.icon('plus')} New appointment</button></div></header>
      <div class="toolbar"><div class="seg" role="tablist">${[['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['agenda', 'Agenda']].map(([k, l]) => `<button role="tab" class="${st.mode === k ? 'on' : ''}" aria-selected="${st.mode === k}" data-act="cal-mode" data-m="${k}">${l}</button>`).join('')}</div>
      <span class="grow"></span>${[['events', 'Appointments'], ['tasks', 'Tasks'], ['ms', 'Milestones']].map(([k, l]) => `<label class="check-line small"><input type="checkbox" data-act="cal-show" data-k="${k}" ${st.show[k] ? 'checked' : ''}> ${l}</label>`).join('')}</div>`;
    const span = st.mode === 'day' ? [st.date] : [...Array(st.mode === 'week' ? 7 : 31)].map((_, i) => U.addDays(st.mode === 'week' ? U.weekStart(st.date) : st.mode === 'month' ? st.date.slice(0, 8) + '01' : st.date, i));
    const clash = span.flatMap((d) => HQ.brain.clashes(S.live('event').filter((e) => V.occursOn(e, d))).map(([a, b]) => ({ d, a, b })));
    const full = span.filter((d) => d >= U.today() && ['over', 'high'].includes(HQ.plan.day(d).level) && HQ.plan.day(d).load); if (full.length) head += `<p class="small muted">${U.icon('chart')} ${full.slice(0, 4).map((d) => `${U.esc(U.fmtDate(d))}: ${U.esc(HQ.plan.LEVELS[HQ.plan.day(d).level][0].toLowerCase())}`).join(' · ')}${full.length > 4 ? ` · and ${full.length - 4} more` : ''}. <a href="#focus-capacity">See capacity</a></p>`;
    if (clash.length) head += `<p class="small clash">${U.icon('clock')} ${clash.slice(0, 3).map((c) => `${U.esc(U.fmtDate(c.d))}: “${U.esc(U.clip(c.a.title, 40))}” (${U.esc(c.a.start)}) and “${U.esc(U.clip(c.b.title, 40))}” (${U.esc(c.b.start)}) overlap`).join(' · ')}${clash.length > 3 ? ` · and ${clash.length - 3} more` : ''}</p>`;
    if (st.mode === 'month') return head + HQ.views.tasks.monthGrid(st.date.slice(0, 7), itemsOn, 'cal-nav');
    const nav = (label) => `<div class="toolbar"><button class="icon-btn" data-act="cal-step" data-d="-1" aria-label="Previous">${U.icon('left')}</button><h2 style="min-width:220px;text-align:center">${label}</h2><button class="icon-btn" data-act="cal-step" data-d="1" aria-label="Next">${U.icon('right')}</button><button class="btn sm ghost" data-act="cal-today">Today</button></div>`;
    const dayBlock = (d, big) => { const xs = itemsOn(d); return `<section class="cal-day ${d === U.today() ? 'is-today' : ''}"><h3><button class="linkish" data-act="cal-goday" data-d="${d}">${U.esc(big ? U.fmtLong(d) : U.fmtDate(d, { rel: false }))}</button><button class="icon-btn sm" data-act="ev-new" data-d="${d}" aria-label="New appointment on ${U.esc(U.fmtDate(d, { rel: false }))}">${U.icon('plus')}</button></h3>
      ${xs.length ? `<ul class="agenda">${xs.map((x) => row(x)).join('')}</ul>` : '<p class="muted small">Free</p>'}</section>`; };
    if (st.mode === 'week') { const w = U.weekStart(st.date); const days = [...Array(7)].map((_, i) => U.addDays(w, i)); return head + nav(`${U.fmtDate(days[0], { rel: false, weekday: false })} – ${U.fmtDate(days[6], { rel: false, weekday: false })}`) + `<div class="week">${days.map((d) => dayBlock(d)).join('')}</div>`; }
    if (st.mode === 'day') return head + nav(U.fmtLong(st.date)) + dayBlock(st.date, true);
    const days = [...Array(30)].map((_, i) => U.addDays(st.date, i)).filter((d) => itemsOn(d).length);
    return head + nav(`From ${U.fmtDate(st.date, { rel: false })}`) + (days.length ? days.map((d) => dayBlock(d)).join('') : UI.empty('Nothing in the next 30 days', 'Add an appointment, or give a task a deadline.'));
  };
  function row(x) {
    if (x.ev) { const e = x.ev; return `<li class="ag-row"><span class="ag-time">${e.allDay || !e.start ? 'All day' : U.esc(e.start + (e.end ? '–' + e.end : ''))}</span><button class="ag-main linkish" data-act="ev-open" data-id="${e.id}" data-date="${x.date}"><b>${U.esc(e.title)}</b>${e.location ? ` <span class="muted">· ${U.esc(e.location)}</span>` : ''}</button><span class="kind kind-take">${U.esc(M.label(KINDS, e.kind || 'appointment'))}</span>${e.recur && e.recur.freq ? `<span class="muted" title="Repeats">${U.icon('repeat')}</span>` : ''}${e.remindMin !== '' && e.remindMin != null ? `<span class="muted" title="Reminder">${U.icon('bell')}</span>` : ''}${e.checklistId && S.get(e.checklistId) ? `<button class="btn sm" data-act="cl-activate" data-id="${e.checklistId}" data-ev="${e.id}" data-date="${x.date}">${U.icon('checklists')} ${U.esc(S.get(e.checklistId).title)}</button>` : ''}</li>`; }
    if (x.b) return `<li class="ag-row"><span class="ag-time">${U.esc(x.b.start)}–${U.esc(x.b.end)}</span>${UI.check(x.t)}<button class="ag-main linkish" data-act="open-task" data-id="${x.t.id}">${U.esc(x.b.title)}</button><span class="tag">Day plan</span></li>`;
    if (x.t) return `<li class="ag-row">${UI.check(x.t)}<button class="ag-main linkish" data-act="open-task" data-id="${x.t.id}">${U.esc(x.t.title)}</button><span class="tag">Task deadline</span></li>`;
    return `<li class="ag-row"><span class="ag-time">${U.icon('milestone')}</span><a class="ag-main" href="#open-${x.p.id}">${U.esc(x.title.replace('◆ ', ''))} <span class="muted">· ${U.esc(x.p.title)}</span></a><span class="tag">Milestone</span></li>`;
  }

  async function editEvent(id, date, preset = null) {
    const e0 = id ? S.get(id) : null, e = e0 || preset;
    const v = await new Promise((res) => {
      const fields = [
        { name: 'title', label: 'Title', value: e?.title || '', required: true, autofocus: true },
        { name: 'date', label: 'Date', type: 'date', value: e?.date || date || U.today(), cls: '' },
        { name: 'allDay', label: 'All day', type: 'checkbox', value: e ? !!e.allDay : false },
        { name: 'start', label: 'Starts', type: 'time', value: e?.start || '' }, { name: 'end', label: 'Ends', type: 'time', value: e?.end || '' },
        { name: 'kind', label: 'Kind', type: 'select', value: e?.kind || 'appointment', options: KINDS },
        { name: 'location', label: 'Where', value: e?.location || '' },
        { name: 'freq', label: 'Repeats', type: 'select', value: e?.recur?.freq || '', options: M.RECUR },
        { name: 'until', label: 'Repeat until', type: 'date', value: e?.recur?.until || '', hint: 'optional' },
        { name: 'notes', label: 'Notes', type: 'textarea', rows: 3, value: e?.notes || '' },
        { name: 'remindMin', label: 'Remind me', type: 'select', value: e?.remindMin ?? '', options: M.REMIND_BEFORE },
        { name: 'checklistId', label: 'Checklist to prepare', type: 'select', value: e?.checklistId || '', options: [['', 'None'], ...S.live('cltpl').filter((t) => !t.archived).map((t) => [t.id, t.title])] },
        { name: 'projectId', label: 'Project', type: 'select', value: e?.projectId || '', options: [['', 'None'], ...M.projects(true).map((p) => [p.id, M.displayTitle(p)])] },
        { name: 'lifeArea', label: 'Area of life', type: 'select', value: e?.lifeArea || '', options: [['', 'From the project, or none'], ...HQ.plan.areas().map((a) => [a, a])] },
      ];
      UI.modal({ title: e0 ? 'Appointment' : preset ? 'Reserve time' : 'New appointment', body: `<form class="stack-form" data-f>${UI.field(fields[0])}<div class="grid3">${fields.slice(1, 2).map(UI.field).join('')}${fields.slice(3, 5).map(UI.field).join('')}</div>${UI.field(fields[2])}<div class="grid2">${UI.field(fields[5])}${UI.field(fields[6])}${UI.field(fields[7])}${UI.field(fields[8])}</div><div class="grid2">${UI.field(fields[10])}${UI.field(fields[11])}${UI.field(fields[12])}${UI.field(fields[13])}</div>${UI.field(fields[9])}<button type="submit" hidden></button></form>`,
        actions: [...(e0 ? [{ label: 'Delete', onClick: () => res({ del: true }) }] : []), { label: 'Cancel', onClick: () => res(null) }, { label: 'Save', kind: 'primary', onClick: (root) => { const f = UI.readForm(root.querySelector('[data-f]')); if (!f.title.trim()) { UI.toast('An appointment needs a title.', { kind: 'warn' }); return false; } res(f); } }],
        onOpen: (root, close) => root.querySelector('[data-f]').addEventListener('submit', (ev) => { ev.preventDefault(); const f = UI.readForm(ev.target); if (f.title.trim()) { res(f); close(); } }),
        onClose: () => res(null) });
    });
    if (!v) return;
    if (v.del) { M.trash(e.id); UI.toast('Appointment moved to Trash', { undo: () => M.restore(e.id) }); return; }
    if (!U.isDate(v.date)) throw new HQ.ValidationError('Choose a valid date.');
    if (v.until && v.until < v.date) throw new HQ.ValidationError('“Repeat until” is before the first date.');
    const rec = { ...(e0 ? M.clone(e0) : { id: U.uid(), type: 'event', tags: [], archived: false, deleted: false }), title: v.title.trim(), date: v.date, allDay: !!v.allDay, start: v.allDay ? '' : v.start, end: v.allDay ? '' : v.end, kind: v.kind, location: v.location.trim(), notes: v.notes, recur: v.freq ? { freq: v.freq, interval: 1, until: v.until } : null, remindMin: v.remindMin, checklistId: v.checklistId, projectId: v.projectId, lifeArea: v.lifeArea };
    if (e0 && (e.remindMin !== v.remindMin || e.start !== rec.start || e.date !== rec.date)) rec.remDismissed = [];
    S.put(rec); st.date = v.date; UI.toast(e0 ? 'Appointment saved' : `Added to ${U.fmtDate(v.date)}`);
  }
  V.editEvent = editEvent;

  const rr = () => HQ.app.render(true);
  A['cal-mode'] = (el) => { st.mode = el.dataset.m; rr(); };
  A['cal-show'] = (el) => { st.show[el.dataset.k] = el.checked; rr(); };
  A['cal-nav'] = (el) => { const d = +el.dataset.d; st.date = d === 0 ? U.today() : U.addMonths(st.date.slice(0, 7) + '-01', d); rr(); };
  A['cal-nav-day'] = (el, ev) => { st.date = el.dataset.date; editEvent(null, el.dataset.date); };
  A['cal-step'] = (el) => { const d = +el.dataset.d; st.date = st.mode === 'week' ? U.addDays(st.date, 7 * d) : st.mode === 'day' ? U.addDays(st.date, d) : U.addDays(st.date, 30 * d); rr(); };
  A['cal-today'] = () => { st.date = U.today(); rr(); };
  A['cal-goday'] = (el) => { st.date = el.dataset.d; st.mode = 'day'; rr(); };
  A['ev-new'] = (el) => editEvent(null, el.dataset.d);
  A['ev-open'] = (el) => editEvent(el.dataset.id);
  A['ics-out'] = async () => { const n = S.live('event').filter((e) => !e.archived).length; if (!n) throw new HQ.ValidationError('There are no appointments to export yet.'); await S.save(`guerra-hq-${U.today()}.ics`, HQ.ics.export(), 'text/calendar'); UI.toast(`Exported ${U.plural(n, 'appointment')}`); };
  A['ics-in'] = async (el) => {
    const f = el.files[0]; el.value = ''; if (!f) return; if (f.size > 10e6) throw new HQ.ValidationError('That calendar file is larger than 10 MB.');
    const r = HQ.ics.parse(await f.text());
    if (!r.events.length) throw new HQ.ValidationError(r.already ? 'Everything in that file is already here.' : 'No appointments were found in that file.');
    const more = [r.already && `${r.already} already here, left alone`, r.simplified && `${r.simplified} simplified (see its notes)`, r.unreadable && `${r.unreadable} could not be read`].filter(Boolean).join(' · ');
    if (!(await UI.confirm('Add these appointments?', `${U.plural(r.events.length, 'appointment')} from ${f.name}: ${r.events.slice(0, 5).map((e) => `${e.title} (${U.fmtDate(e.date, { rel: false })})`).join(', ')}${r.events.length > 5 ? '…' : '.'}${more ? ' ' + more + '.' : ''}`, 'Add to calendar'))) return;
    S.tx(r.events); UI.toast(`Added ${U.plural(r.events.length, 'appointment')}`, { undo: () => r.events.forEach((e) => S.purge(e.id)) });
  };
})();
