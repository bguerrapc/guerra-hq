/* Guerra HQ — planning rules: where time went, how much there is, what is planned, and what to do first.
 * Pure rules over the records the app already has (tasks, projects, appointments, focus sessions, day and week records). No DOM.
 * Three kinds of time are never mixed: estimated (a guess on a task), scheduled (calendar and approved plan) and recorded (it happened).
 * Nothing here changes a record unless a function says so in its name and the owner asked for it. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, Q = HQ.quest, Err = HQ.ValidationError;
  const P = (HQ.plan = {});
  const live = (id) => { const r = id && S.get(id); return r && !r.deleted ? r : null; };
  const sum = (xs, f = (x) => x) => xs.reduce((n, x) => n + f(x), 0);
  /* One cache for everything derived; it empties itself when a record or the day changes. */
  let memo = { v: -1, d: '', m: new Map() };
  const cached = (key, fn) => { const d = U.today(); if (memo.v !== S.version() || memo.d !== d) memo = { v: S.version(), d, m: new Map() }; const m = memo.m; if (!m.has(key)) m.set(key, fn()); return m.get(key); };
  P.cached = cached;
  P.toMin = (hm) => { const [h, m] = String(hm || '').split(':').map(Number); return h * 60 + (m || 0); };
  P.toHm = (n) => { const x = Math.max(0, Math.min(1439, Math.round(n))); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
  P.fmt = (m) => U.fmtMin(Math.round(m)) || '0m';
  const wd = (d) => (U.parseD(d).getDay() + 6) % 7; // Monday is 0
  const range = (a, b) => { const out = []; for (let d = a; d <= b && out.length < 800; d = U.addDays(d, 1)) out.push(d); return out; };
  P.range = range;
  const hmOk = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');

  /* ---------- areas of life ---------- */
  P.AREAS = ['Professional work', 'Academic research', 'Entrepreneurship', 'Studies', 'Health and self-care', 'Relationships', 'Leisure', 'Hobbies', 'Rest', 'Personal administration'];
  P.WORK = new Set(['Professional work', 'Academic research', 'Entrepreneurship', 'Studies']);
  P.EASE = new Set(['Health and self-care', 'Relationships', 'Leisure', 'Hobbies', 'Rest']);
  P.NONE = 'Not categorized';
  P.balance = () => ({ off: false, map: {}, goals: [], ...(M.settings().balance || {}) });
  P.saveBalance = (p) => M.saveSettings({ balance: { ...(M.settings().balance || {}), ...p } });
  P.areas = () => { const out = [...P.AREAS]; for (const a of [...M.ownList('areas')]) if (!out.some((x) => U.norm(x) === U.norm(a))) out.push(a); return out; };
  const FROM_FOCUS = { Academic: 'Academic research', Professional: 'Professional work', Entrepreneurial: 'Entrepreneurship', Personal: 'Personal administration' };
  P.focusMap = () => ({ ...FROM_FOCUS, ...P.balance().map });
  const byFocus = (c) => (c ? P.focusMap()[c] || P.areas().find((a) => U.norm(a) === U.norm(c)) || '' : '');
  /* The nearest thing the owner said wins: the record itself, its task, its project, then the focus category. */
  P.areaOf = (r) => {
    const t = live(r.taskId), p = live(r.projectId) || (t && live(t.projectId));
    const said = [r.area_, t && t.lifeArea, p && p.lifeArea].find(Boolean); if (said) return said;
    const fc = byFocus((t && t.focusCat) || (p && p.focusCat) || r.cat); if (t && t.area && !(t.focusCat || (p && p.focusCat))) return 'Personal administration';
    if (p && p.learning && (!fc || fc === 'Personal administration')) return 'Studies';
    return fc || P.NONE;
  };

  /* ---------- recorded time: every minute has one source ----------
   * focus: what the timer counted · log: time registered by hand · task: "other time" typed on a finished task.
   * A log cannot overlap a focus session or another log, so nothing is counted twice. */
  P.records = () => cached('records', () => {
    const out = [];
    for (const s of Q.focusSessions()) { const min = Q.creditSec(s) / 60; if (min > 0) out.push({ id: s.id, src: 'focus', date: Q.dOf(s.start), start: s.start, min, taskId: s.taskId || '', projectId: Q.projectOf(s), title: (live(s.taskId) || {}).title || s.taskTitle || s.objective || s.projectTitle || 'Focus', area: P.areaOf({ area_: s.lifeArea, taskId: s.taskId, projectId: Q.projectOf(s), cat: s.cat }) }); }
    for (const l of S.live('timelog')) { const t = live(l.taskId); out.push({ id: l.id, src: 'log', date: l.date, start: '', min: Number(l.min), taskId: l.taskId || '', projectId: l.projectId || (t && t.projectId) || '', eventId: l.eventId || '', title: l.title, area: P.areaOf({ area_: l.area, taskId: l.taskId, projectId: l.projectId }) }); }
    for (const e of Q.index().done) if (!e.recurring && Number(e.t.actualMin) > 0) out.push({ id: 'other:' + e.t.id, src: 'task', date: e.date, start: '', min: Number(e.t.actualMin), taskId: e.t.id, projectId: e.t.projectId || '', title: e.t.title, area: P.areaOf({ taskId: e.t.id, projectId: e.t.projectId }) });
    return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  });
  P.recorded = (from, to) => P.records().filter((r) => r.date >= from && r.date <= to);
  P.byTask = () => cached('byTask', () => { const m = new Map(); for (const r of P.records()) if (r.taskId) m.set(r.taskId, (m.get(r.taskId) || 0) + r.min); return m; });
  P.group = (xs, k, v = (x) => x.min) => { const m = new Map(); for (const x of xs) { const g = typeof k === 'function' ? k(x) : x[k]; m.set(g, (m.get(g) || 0) + v(x)); } return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  M.check.timelog = (r) => (!String(r.title || '').trim() ? 'Write what this time was for.' : !U.isDate(r.date) ? 'Choose a valid date.' : !(Number(r.min) >= 1 && Number(r.min) <= 1440) ? 'Choose between 1 minute and 24 hours.' : r.start && !hmOk(r.start) ? 'That start time is not valid.' : null);
  P.saveLog = (f, id = '') => {
    const old = id && S.get(id); const r = { id: id || f.id || U.uid(), type: 'timelog', tags: [], archived: false, deleted: false, createdAt: U.nowIso(), body: '', taskId: '', projectId: '', area: '', start: '', eventId: '', ...(old ? M.clone(old) : {}), ...f, title: String(f.title ?? (old && old.title) ?? '').trim(), min: Math.round(Number(f.min ?? (old && old.min))) };
    const err = M.validate(r); if (err) throw new Err(err);
    if (r.date > U.today()) throw new Err('Recorded time is for today or a day that has passed. For the future, use the Calendar or a plan.');
    if (r.start) {
      const a = P.toMin(r.start), b = a + r.min; if (r.date === U.today() && a > P.toMin(M.hm(new Date()))) throw new Err('That start time has not come yet.');
      const hit = Q.focusSessions().find((s) => { if (Q.creditSec(s) <= 0 || Q.dOf(s.start) !== r.date) return false; const x = P.toMin(M.hm(new Date(s.start))), y = s.end ? x + Math.max(1, (new Date(s.end) - new Date(s.start)) / 60000) : 1440; return a < y && x < b; });
      if (hit) throw new Err('The focus timer already recorded time then. Counting it again would double it.');
      if (S.live('timelog').some((l) => l.id !== r.id && l.date === r.date && l.start && a < P.toMin(l.start) + l.min && P.toMin(l.start) < b)) throw new Err('Another time entry already covers part of that.');
    }
    if (sum(P.recorded(r.date, r.date).filter((x) => x.id !== r.id)) + r.min > 1440) throw new Err('That would be more than 24 hours in one day.');
    return S.put(r);
  };

  /* ---------- capacity ---------- */
  P.DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  P.CAP = { set: false, days: [300, 420, 240, 360, 300, 120, 0], from: '09:00', to: '18:00', pauseFrom: '12:30', pauseTo: '13:30', breakMin: 10, gap: 10, prefer: '', maxWeek: 0, bufDay: 10, bufWeek: 15, events: true, alloc: {} };
  P.PREFER = [['', 'No preference'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']];
  P.PERIOD = { morning: [300, 720], afternoon: [720, 1080], evening: [1080, 1440] };
  P.cfg = () => ({ ...P.CAP, ...(M.settings().capacity || {}) });
  P.saveCfg = (p) => {
    const c = { ...P.cfg(), ...p, set: true };
    if (!Array.isArray(c.days) || c.days.length !== 7 || c.days.some((n) => !(Number(n) >= 0 && Number(n) <= 1440))) throw new Err('Each day takes between 0 and 24 hours.');
    if (!hmOk(c.from) || !hmOk(c.to) || c.from >= c.to) throw new Err('The working period needs to end after it starts.');
    if ((c.pauseFrom || c.pauseTo) && (!hmOk(c.pauseFrom) || !hmOk(c.pauseTo) || c.pauseFrom >= c.pauseTo)) throw new Err('The daily pause needs a start and a later end, or leave both empty.');
    for (const k of ['bufDay', 'bufWeek']) if (!(c[k] >= 0 && c[k] <= 60)) throw new Err('A buffer goes from 0% to 60%.');
    if (!(c.breakMin >= 0 && c.breakMin <= 120) || !(c.gap >= 0 && c.gap <= 240)) throw new Err('Breaks go up to 120 minutes and gaps up to 240.');
    if (!(c.maxWeek >= 0 && c.maxWeek <= 10080)) throw new Err('The weekly maximum is not valid.');
    return M.saveSettings({ capacity: { ...(M.settings().capacity || {}), ...p, set: true } });
  };
  const evOn = (d) => cached('ev:' + d, () => { const cal = HQ.views && HQ.views.calendar; return cal ? S.live('event').filter((e) => cal.occursOn(e, d)) : []; });
  P.eventsOn = evOn;
  const span = (e) => { const a = P.toMin(e.start); return [a, e.end ? Math.max(a, P.toMin(e.end)) : Math.min(1440, a + 60)]; };
  const merge = (xs) => { const out = []; for (const [a, b] of xs.filter((x) => x[1] > x[0]).sort((x, y) => x[0] - y[0])) { const l = out[out.length - 1]; l && a <= l[1] ? (l[1] = Math.max(l[1], b)) : out.push([a, b]); } return out; };
  const clipTo = (xs, a, b) => xs.map(([x, y]) => [Math.max(x, a), Math.min(y, b)]).filter((x) => x[1] > x[0]);
  /* Hours set for that day, less the appointments inside the working period (overlapping ones count once), less the buffer. */
  P.capacity = (d) => cached('cap:' + d, () => {
    const c = P.cfg(), total = Number(c.days[wd(d)]) || 0; const timed = evOn(d).filter((e) => !e.allDay && e.start);
    const busy = c.events ? sum(merge(clipTo(timed.map(span), P.toMin(c.from), P.toMin(c.to))), ([a, b]) => b - a) : 0;
    const after = Math.max(0, total - busy); return { d, total, events: busy, after, buffer: Math.round((after * c.bufDay) / 100), usable: Math.round(after * (1 - c.bufDay / 100)), set: c.set };
  });
  P.LEVELS = { none: ['No hours set aside', ''], free: ['Available capacity', 'ok'], moderate: ['Moderate workload', 'mid'], high: ['High workload', 'hi'], over: ['Overloaded schedule', 'ov'] };
  P.level = (load, usable) => (!usable ? (load > 0 ? 'over' : 'none') : load / usable > 1 ? 'over' : load / usable > 0.85 ? 'high' : load / usable >= 0.6 ? 'moderate' : 'free');

  /* ---------- planned work ---------- */
  P.SIZE_MIN = { simple: 30, medium: 60, complex: 120 };
  /* Minutes a task probably needs, and where the number comes from. */
  P.need = (t) => { if (Number(t.estMin) > 0) return { min: Number(t.estMin), src: 'yours' }; const l = HQ.learn && HQ.learn.on() ? HQ.learn.estimate(t) : null; if (l && l.conf !== 'low') return { min: l.min, src: 'history', n: l.n }; return { min: P.SIZE_MIN[t.size] || 30, src: 'assumed' }; };
  /* What is left: the estimate less the time already recorded on it. Work that passed its estimate still needs a little. */
  P.left = (t) => { const n = P.need(t).min; return t.recur && t.recur.freq ? n : Math.max(Math.min(n, 15), n - (P.byTask().get(t.id) || 0)); };
  P.workable = (t) => M.isOpen(t) && !t.archived && !['waiting', 'inbox'].includes(t.status);
  /* Day -> the open tasks planned for it. A task is planned once: where an approved plan, the day's list or its deadline puts it, in that order. */
  P.schedule = () => cached('sched', () => {
    const td = U.today(), end = U.addDays(td, 62), by = new Map(), at = new Map(); const add = (d, t, min, how) => { if (!by.has(d)) by.set(d, []); by.get(d).push({ t, min, how }); if (!at.has(t.id)) at.set(t.id, d); };
    const days = S.live('day').filter((x) => x.date >= td).sort(U.byKey('date')); const placed = new Set();
    for (const x of days) { const mins = new Map(); for (const b of (x.plan && x.plan.blocks) || []) if (b.taskId) mins.set(b.taskId, (mins.get(b.taskId) || 0) + P.toMin(b.end) - P.toMin(b.start)); for (const [id, m] of mins) { const t = live(id); if (t && P.workable(t)) { add(x.date, t, Math.min(m, Math.max(P.left(t), 5)), 'plan'); placed.add(id); } } }
    for (const x of days) for (const id of [...(x.priorities || []), ...(x.planned || [])]) { const t = live(id); if (t && P.workable(t) && !placed.has(id)) { add(x.date, t, -1, (x.priorities || []).includes(id) ? 'priority' : 'list'); placed.add(id); } }
    for (const t of M.tasks()) {
      if (!P.workable(t)) continue;
      if (!placed.has(t.id)) { const d = t.dueDate ? (t.dueDate < td ? td : t.dueDate) : t.startDate ? (t.startDate < td ? td : t.startDate) : ''; if (d && d <= end) add(d, t, -1, t.dueDate ? (t.dueDate < td ? 'overdue' : 'due') : 'start'); }
      if (t.recur && t.recur.freq) { let d = t.dueDate || t.startDate, g = 0; while (d && g++ < 400) { const n = M.nextDate(d, t.recur); if (n <= d || n > end) break; d = n; if (d > td && d !== at.get(t.id)) add(d, t, -1, 'repeat'); } }
    }
    /* A parent whose subtasks are open only adds what its own estimate has beyond them. */
    const kids = new Map(); for (const t of M.tasks()) if (t.parentId && P.workable(t)) kids.set(t.parentId, [...(kids.get(t.parentId) || []), t]);
    for (const xs of by.values()) for (const x of xs) if (x.min < 0) { const k = kids.get(x.t.id); x.min = k ? (Number(x.t.estMin) > 0 ? Math.max(0, P.left(x.t) - sum(k, P.left)) : 0) : P.left(x.t); }
    return { by, at };
  });
  P.planned = (d) => P.schedule().by.get(d) || [];
  /* Work already recorded on a day; rest, hobbies and time spent in an appointment do not use up working hours. */
  P.workDone = (d) => sum(P.recorded(d, d).filter((r) => !P.EASE.has(r.area) && !r.eventId), (r) => r.min);
  P.day = (d) => cached('day:' + d, () => {
    const cap = P.capacity(d), items = P.planned(d), left = sum(items, (x) => x.min), done = d <= U.today() ? P.workDone(d) : 0, load = left + done;
    return { d, cap, items, left, done, load, usable: cap.usable, free: Math.max(0, cap.usable - load), over: Math.max(0, load - cap.after), pct: cap.usable ? Math.round((100 * load) / cap.usable) : 0, level: P.level(load, cap.usable), assumed: items.filter((x) => x.how !== 'plan' && P.need(x.t).src === 'assumed').length };
  });

  /* ---------- the week: allocations live in the same week record as the review ---------- */
  P.week = (w) => S.get('week-' + w) || { id: 'week-' + w, type: 'week', week: w, answers: {}, completedAt: '', tags: [] };
  P.saveWeek = (w, patch) => S.put({ ...M.clone(P.week(w)), ...patch });
  P.allocOf = (w) => P.week(w).alloc || P.cfg().alloc || {};
  P.setAlloc = (w, pid, min) => { min = Math.round(Number(min) || 0); if (!(min >= 0 && min <= 10080)) throw new Err('That allocation is not valid.'); const a = { ...P.allocOf(w) }; if (min) a[pid] = min; else delete a[pid]; return P.saveWeek(w, { alloc: a }); };
  P.weekInfo = (w) => cached('week:' + w, () => {
    const c = P.cfg(), days = range(w, U.addDays(w, 6)).map(P.day), raw = sum(days, (x) => x.cap.after), after = c.maxWeek ? Math.min(raw, c.maxWeek) : raw, usable = Math.round(after * (1 - c.bufWeek / 100));
    const alloc = P.allocOf(w), rec = P.recorded(w, U.addDays(w, 6)), recBy = new Map(P.group(rec, 'projectId')), planBy = new Map(); for (const x of days) for (const i of x.items) planBy.set(i.t.projectId || '', (planBy.get(i.t.projectId || '') || 0) + i.min);
    const ids = new Set([...Object.keys(alloc).filter((id) => live(id)), ...M.projects().filter((p) => p.status === 'active').map((p) => p.id), ...[...recBy.keys(), ...planBy.keys()].filter((id) => live(id))]);
    const rows = [...ids].map((id) => { const p = live(id), al = Number(alloc[id]) || 0, r = recBy.get(id) || 0, pl = planBy.get(id) || 0; return { p, alloc: al, recorded: r, planned: pl, used: al ? Math.round((100 * r) / al) : null, over: al && r + pl > al ? r + pl - al : 0 }; }).sort((a, b) => b.alloc - a.alloc || b.planned + b.recorded - (a.planned + a.recorded) || a.p.title.localeCompare(b.p.title));
    const total = sum(rows, (x) => x.alloc), load = sum(days, (x) => x.load);
    return { w, days, after, usable, rows, alloc: total, unalloc: Math.max(0, usable - total), overAlloc: Math.max(0, total - usable), loose: planBy.get('') || 0, recorded: sum(rec, (r) => r.min), work: sum(days, (x) => x.done), load, free: Math.max(0, usable - load), pct: usable ? Math.round((100 * load) / usable) : 0, level: P.level(load, usable) };
  });

  /* ---------- conflicts, each with something to do about it ---------- */
  P.conflicts = (from, to) => cached(`conf:${from}:${to}`, () => {
    const out = [], c = P.cfg(), td = U.today(); const q = (r) => `“${U.clip(r.title, 40)}”`; const add = (kind, d, text, fix, act = null, pids = []) => out.push({ kind, d, text, fix, act, pids });
    const maxDay = Math.max(...c.days.map(Number)) * (1 - c.bufDay / 100);
    for (const d of range(from, to)) {
      const evs = evOn(d).filter((e) => !e.allDay && e.start).sort((a, b) => (a.start < b.start ? -1 : 1));
      for (const [a, b] of HQ.brain.clashes(evs)) add('overlap', d, `${q(a)} (${a.start}) and ${q(b)} (${b.start}) overlap.`, 'Move one of them to another time.', { ev: b.id, label: 'Edit the second one' });
      for (let i = 1; i < evs.length; i++) { const g = P.toMin(evs[i].start) - span(evs[i - 1])[1]; if (g >= 0 && g < c.gap) add('tight', d, `Only ${g ? U.plural(g, 'minute') : 'no time'} between ${q(evs[i - 1])} and ${q(evs[i])}.`, `Leave at least ${c.gap} minutes to change over.`, { ev: evs[i].id, label: 'Edit the second one' }); }
      const rec = S.get('day-' + d), blocks = d >= td && rec && rec.plan ? rec.plan.blocks || [] : [];
      for (const b of blocks) { if (b.taskId && !(live(b.taskId) && M.isOpen(live(b.taskId)))) continue; const e = evs.find((x) => P.toMin(b.start) < span(x)[1] && span(x)[0] < P.toMin(b.end)); if (e) add('overlap', d, `The plan has ${q(b)} at ${b.start}, during ${q(e)}.`, 'Plan the day again around the appointment.', { day: d, label: 'Open the plan' }); }
      if (d < td) continue;
      const x = P.day(d); if (x.load > x.cap.after && x.load > 0) {
        add('dense', d, `${P.fmt(x.load)} planned, with ${P.fmt(x.cap.after)} available.`, 'Move or shorten something, or accept a longer day.', { over: d, label: 'See what could move' });
        const by = P.group(x.items.filter((i) => i.t.projectId), (i) => i.t.projectId, (i) => i.min); if (by.length > 1) add('compete', d, `${by.slice(0, 3).map(([id]) => q(live(id) || { title: 'A project' })).join(' and ')} need the same hours.`, 'Give each project its own day, or set a weekly allocation.', { alloc: U.weekStart(d), label: 'Allocate the week' }, by.map((y) => y[0]));
      }
    }
    if (to >= td) for (const t of M.tasks()) {
      if (!P.workable(t)) continue; const l = P.left(t); if (M.subtasks(t.id).some(M.isOpen)) continue; const due = t.dueDate && t.dueDate >= td && t.dueDate <= to ? t.dueDate : '';
      if (due) { const room = sum(range(td, due), (d) => P.capacity(d).usable); if (l > room) { add('duration', due, `${q(t)} still needs about ${P.fmt(l)}, and there are ${P.fmt(room)} before its deadline.`, 'Extend the deadline, reduce the scope or check the estimate.', { task: t.id, label: 'Open the task' }); continue; } }
      if (l > maxDay && maxDay > 0 && P.schedule().at.get(t.id) >= from && P.schedule().at.get(t.id) <= to && !(P.schedule().by.get(P.schedule().at.get(t.id)) || []).some((i) => i.t.id === t.id && i.how === 'plan')) add('duration', P.schedule().at.get(t.id), `${q(t)} needs about ${P.fmt(l)}, more than any single day holds.`, 'Split it into subtasks or spread it over several days.', { task: t.id, label: 'Open the task' });
    }
    for (let w = U.weekStart(from); w <= to; w = U.addDays(w, 7)) { if (U.addDays(w, 6) < td) continue; const x = P.weekInfo(w); if (x.load > x.after && x.load) add('week', w, `The week of ${U.fmtDate(w, { rel: false, weekday: false })} has ${P.fmt(x.load)} of work for ${P.fmt(x.after)} available.`, 'Move work to a lighter week or extend a deadline.', { alloc: w, label: 'Allocate the week' }); if (x.overAlloc) add('alloc', w, `Projects are allocated ${P.fmt(x.alloc)}, and the week keeps ${P.fmt(x.usable)} after the buffer.`, 'Lower one or more allocations.', { alloc: w, label: 'Allocate the week' }); }
    return out;
  });
  P.CONFLICT = { overlap: 'Same time', tight: 'Little time between', dense: 'Full day', compete: 'Projects competing', duration: 'Unrealistic duration', week: 'Dense week', alloc: 'Over-allocated' };

  /* ---------- what to do first: a score made of visible parts ---------- */
  P.dependents = () => cached('deps', () => { const m = new Map(); for (const t of M.tasks()) if (M.isOpen(t)) for (const d of t.deps || []) m.set(d, (m.get(d) || 0) + 1); return m; });
  P.score = (t, room = null) => {
    const td = U.today(), parts = []; const add = (k, pts, why) => { if (pts) parts.push({ k, pts, why }); };
    if (t.dueDate) { const n = U.diffDays(td, t.dueDate); if (n < 0) add('Deadline', 40, `its deadline passed ${n === -1 ? 'yesterday' : `${-n} days ago`}`); else if (n === 0) add('Deadline', 36, 'it is due today'); else if (n === 1) add('Deadline', 30, 'it is due tomorrow'); else if (n <= 3) add('Deadline', 24, `it is due in ${n} days`); else if (n <= 7) add('Deadline', 14, `it is due in ${n} days`); else if (n <= 14) add('Deadline', 6, `it is due in ${n} days`); }
    const pr = { urgent: 25, high: 18, medium: 9, low: 2 }[t.priority]; if (pr) add('Your priority', pr, `you marked it ${M.label(M.PRIORITY, t.priority).toLowerCase()}${t.priority === 'urgent' ? '' : ' priority'}`);
    if (t.importance != null) add('Importance', Math.round(t.importance * 0.15), t.importance >= 50 ? 'you placed it as important on the priority board' : '');
    const p = live(t.projectId); if (p) { const pp = { urgent: 10, high: 8, medium: 4 }[p.priority] || 0; add('Project', pp, pp >= 8 ? `${U.clip(p.title, 40)} is a ${M.label(M.PRIORITY, p.priority).toLowerCase()} priority project` : ''); if (p.dueDate && p.dueDate >= td && U.diffDays(td, p.dueDate) <= 14 && p.status !== 'completed') add('Project deadline', 5, `${U.clip(p.title, 40)} is due ${U.fmtLow(p.dueDate, { weekday: false })}`); }
    if (M.objectiveIdOf(t)) add('Objective', 4, 'it serves one of your objectives');
    const dep = P.dependents().get(t.id); if (dep) add('Dependencies', Math.min(10, 5 * dep), `${U.plural(dep, 'other task waits', 'other tasks wait')} for it`);
    if (t.status === 'in_progress') add('Status', 8, 'you already started it');
    if ((t.moves || []).length >= 3) add('Moved before', 3, `it was moved ${t.moves.length} times`);
    if (room != null) { const l = P.left(t); if (l <= room) add('Fits today', 5, `it fits in the ${P.fmt(room)} still free today`); else add('Does not fit today', -8, ''); }
    return { score: sum(parts, (x) => x.pts), parts };
  };
  P.because = (s) => { const w = s.parts.filter((x) => x.pts > 0 && x.why).sort((a, b) => b.pts - a.pts).slice(0, 3).map((x) => x.why); return w.length ? `Recommended because ${w.length > 1 ? w.slice(0, -1).join(', ') + ' and ' + w[w.length - 1] : w[0]}.` : 'Nothing marks it as pressing; it is simply next in line.'; };
  P.ready = (t) => P.workable(t) && !M.blockers(t).length && !(t.startDate && t.startDate > U.today()) && !M.subtasks(t.id).some((k) => P.workable(k));
  P.ranked = () => cached('ranked', () => { const x = P.day(U.today()), room = Math.max(0, x.usable - x.done); return M.tasks().filter(P.ready).map((t) => ({ t, ...P.score(t, room) })).sort((a, b) => b.score - a.score || M.taskSort(a.t, b.t)); });
  /* The owner's own choices first; suggestions only fill what is empty, up to three. */
  P.top3 = () => { const day = M.day(U.today()), skip = new Set(day.skipped || []); const mine = (day.priorities || []).map(live).filter(Boolean).map((t) => ({ t, chosen: true, ...P.score(t) })); const ids = new Set(mine.map((x) => x.t.id)); const later = new Set([...P.schedule().at.entries()].filter(([, d]) => d > U.today()).map((x) => x[0])); const more = P.ranked().filter((x) => !ids.has(x.t.id) && !skip.has(x.t.id) && !(later.has(x.t.id) && !(x.t.dueDate && U.diffDays(U.today(), x.t.dueDate) <= 3))).slice(0, Math.max(0, 3 - mine.length)); return [...mine, ...more]; };
  P.attention = () => cached('att', () => {
    const td = U.today(), out = []; const last = P.lastTouch();
    for (const p of M.projects()) { if (p.status !== 'active') continue; const why = [], ts = M.projectTasks(p.id).filter((t) => M.isOpen(t) && !t.archived), od = ts.filter(M.isOverdue).length; if (p.dueDate && ts.length) { const n = U.diffDays(td, p.dueDate); if (n < 0) why.push('its deadline has passed'); else if (n <= 7) why.push(`due ${U.fmtLow(p.dueDate, { weekday: false })} with ${U.plural(ts.length, 'open task')}`); } if (od) why.push(`${U.plural(od, 'task')} past date`); const idle = U.diffDays(last.get(p.id) || Q.dOf(p.createdAt), td); if (idle >= 14) why.push(`no recorded progress for ${idle} days`); if (ts.length && !M.nextAction(p.id)) why.push('nothing can move: everything waits on something'); if (why.length) out.push({ p, why, idle }); }
    return out.sort((a, b) => b.why.length - a.why.length);
  });
  /* The last day something really happened in each project: a task or milestone done, time recorded, or a note about it. */
  P.lastTouch = () => cached('touch', () => { const m = new Map(), x = Q.index(); const up = (id, d) => { if (id && d && (m.get(id) || '') < d) m.set(id, d); }; for (const e of x.done) up(e.t.projectId, e.date); for (const e of x.ms) up(e.p.id, e.date); for (const r of P.records()) up(r.projectId, r.date); for (const e of x.notes) for (const id of e.n.projectIds || []) up(id, e.date); for (const t of S.live('task')) up(t.projectId, Q.dOf(t.createdAt)); return m; });
  P.urgent = () => {
    const td = U.today(), out = []; for (const t of M.tasks()) { if (!M.isOpen(t)) continue; const why = []; const n = t.dueDate ? U.diffDays(td, t.dueDate) : null; if (n != null && n < 0) why.push('Overdue'); else if (n === 0) why.push('Due today'); else if (n != null && n <= 2) why.push('Deadline close'); const hi = ['high', 'urgent'].includes(t.priority); if (hi && n != null && n > 2 && n <= 7) why.push('Important delivery'); if (t.priority === 'urgent' && n == null) why.push('Marked urgent'); const b = M.blockers(t); if (b.length && (why.length || hi)) why.push(`Blocked by “${U.clip(b[0].title, 40)}”`); if (why.length) out.push({ t, why, n: n ?? 99 }); }
    return out.sort((a, b) => a.n - b.n || M.taskSort(a.t, b.t));
  };
  P.important = () => { const u = new Set(P.urgent().map((x) => x.t.id)); return P.ranked().filter((x) => !u.has(x.t.id) && (['high', 'medium'].includes(x.t.priority) || x.t.importance >= 50 || M.objectiveIdOf(x.t) || ['high', 'urgent'].includes((live(x.t.projectId) || {}).priority))); };
  P.quick = (max) => P.ranked().filter((x) => { const n = P.need(x.t); return n.src !== 'assumed' && P.left(x.t) <= max; }).sort((a, b) => P.left(a.t) - P.left(b.t) || b.score - a.score);
  P.canWait = () => { const td = U.today(), day = M.day(td), keep = new Set([...(day.priorities || []), ...(day.planned || [])]); return M.tasks().filter((t) => P.workable(t) && !keep.has(t.id) && !['urgent', 'high'].includes(t.priority) && !(t.importance >= 50) && !(t.dueDate && U.diffDays(td, t.dueDate) <= 7) && !P.dependents().get(t.id) && t.status !== 'in_progress').sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)); };
  /* Plain answers to "is today realistic?" and "what should I keep out of today?" */
  P.advice = () => {
    const d = U.today(), x = P.day(d), out = []; if (x.level === 'none') { out.push('No working hours are set for today, so nothing needs to be scheduled.'); return out; }
    if (x.over) out.push('Avoid adding anything new today.'); else if (x.free < 30) out.push('The day is nearly full. New work fits better on another day.'); else out.push(`Avoid anything that needs more than ${P.fmt(x.free)}: that is what is still free after the buffer.`);
    const late = P.eventsOn(d).filter((e) => !e.allDay && e.start).sort((a, b) => (a.start < b.start ? -1 : 1)); if (late.length >= 3) out.push(`With ${late.length} appointments the day is in pieces, so long concentrated work is hard to place.`);
    const e = M.pulse(d).energy; if (e && e <= 2) out.push('You noted low energy. Demanding work may fit better on another day.');
    return out;
  };

  /* ---------- moving work: only when the owner says so ---------- */
  const offDay = (d, id) => { const x = S.get('day-' + d); if (!x) return null; const c = M.clone(x); let ch = false; for (const k of ['priorities', 'planned']) if ((c[k] || []).includes(id)) { c[k] = c[k].filter((y) => y !== id); ch = true; } if (c.plan && c.plan.blocks.some((b) => b.taskId === id)) { c.plan = { ...c.plan, blocks: c.plan.blocks.filter((b) => b.taskId !== id) }; ch = true; } return ch ? c : null; };
  P.noteMove = (t, from, to) => { if (from && to && to > from) t.moves = [...(t.moves || []), { at: U.nowIso(), from, to }].slice(-40); return t; };
  /* Put tasks on other days. A deadline only changes when it would already have passed on the new day. Returns an undo. */
  P.moveTasks = (list) => {
    const before = new Map(), after = new Map(); const get = (id, mk) => { if (!after.has(id)) { const cur = S.get(id); before.set(id, cur ? M.clone(cur) : null); after.set(id, cur ? M.clone(cur) : mk()); } return after.get(id); };
    for (const { id, to } of list) {
      if (!U.isDate(to)) throw new Err('Choose a valid date.'); if (to < U.today()) throw new Err('Choose today or a later day.'); const t0 = live(id); if (!t0) continue; const from = P.schedule().at.get(id) || t0.dueDate || ''; const t = get(id); P.noteMove(t, from && from < U.today() ? U.today() : from, to);
      if (t.dueDate && t.dueDate < to) { t.dueDate = to; M.log(t, `Deadline: ${U.fmtDate(to, { rel: false })}`); } else M.log(t, `Planned for ${U.fmtDate(to, { rel: false })}`);
      for (const x of S.live('day')) if (x.date >= U.today() && x.date !== to) { const cur = after.get(x.id) || x, c = offDay(x.date, id); if (c) { const w = get(x.id); for (const k of ['priorities', 'planned']) w[k] = (cur[k] || []).filter((y) => y !== id); if (w.plan) w.plan = { ...w.plan, blocks: w.plan.blocks.filter((b) => b.taskId !== id) }; } }
      const day = get('day-' + to, () => M.clone(M.day(to))); if (![...(day.priorities || []), ...(day.planned || [])].includes(id)) day.planned = [...(day.planned || []), id];
    }
    S.tx([...after.values()]); return () => { const back = [...before.entries()]; S.tx(back.map(([id, r]) => r || { ...M.clone(S.get(id)), priorities: [], planned: [] })); };
  };
  P.nextFree = (min, from = U.addDays(U.today(), 1), extra = new Map(), until = '') => { let best = ''; for (let i = 0; i < 28; i++) { const d = U.addDays(from, i); if (until && d > until) break; const x = P.day(d); if (!x.usable) continue; if (!best) best = d; if (x.usable - x.load - (extra.get(d) || 0) >= Math.min(min, x.usable)) return d; } return until ? '' : best || from; };
  /* What could leave an overloaded day, least pressing first. Only a proposal. */
  P.relief = (d) => {
    const x = P.day(d); let over = x.load - x.usable; if (over <= 0) return []; const day = M.day(d), mine = new Set(day.priorities || []), extra = new Map(), out = [];
    const xs = x.items.map((i) => ({ ...i, s: P.score(i.t).score + (mine.has(i.t.id) ? 60 : 0) })).filter((i) => i.min > 0 && i.how !== 'repeat').sort((a, b) => a.s - b.s);
    for (const i of xs) { if (over <= 0) break; const soft = !i.t.dueDate || i.t.dueDate > d; const to = P.nextFree(i.min, U.addDays(d, 1), extra, soft && i.t.dueDate ? i.t.dueDate : '') || P.nextFree(i.min, U.addDays(d, 1), extra); extra.set(to, (extra.get(to) || 0) + i.min); out.push({ t: i.t, min: i.min, to, deadline: !!i.t.dueDate && i.t.dueDate < to, optional: ['none', 'low', undefined, ''].includes(i.t.priority) && !mine.has(i.t.id) }); over -= i.min; }
    return out;
  };

  /* ---------- a plan for the day: a draft until it is approved ---------- */
  P.freeSlots = (d, now = new Date()) => { const c = P.cfg(); let xs = [[P.toMin(c.from), P.toMin(c.to)]]; const cut = [...evOn(d).filter((e) => !e.allDay && e.start).map(span)]; if (c.pauseFrom && c.pauseTo) cut.push([P.toMin(c.pauseFrom), P.toMin(c.pauseTo)]); if (d === U.dstr(now)) cut.push([0, Math.ceil(P.toMin(M.hm(now)) / 5) * 5]); for (const [a, b] of merge(cut)) xs = xs.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]].filter((z) => z[1] - z[0] > 0))); return xs.filter((x) => x[1] - x[0] >= 15); };
  P.preferred = () => { const c = P.cfg(); if (c.prefer) return c.prefer; const l = HQ.learn && HQ.learn.on() ? HQ.learn.period() : null; return l && l.conf !== 'low' ? l.key : ''; };
  P.draft = (d = U.today(), now = new Date()) => {
    const c = P.cfg(), x = P.day(d), day = M.day(d); let room = Math.max(0, x.usable - x.done), slots = P.freeSlots(d, now).map((s) => [...s]); const blocks = [], out = [], seen = new Set(), pref = P.PERIOD[P.preferred()];
    const mine = [...(day.priorities || []), ...(day.planned || [])].map(live).filter((t) => t && P.workable(t)); const due = x.items.map((i) => i.t); const wide = d === U.today() ? P.ranked().filter((r) => r.score >= 14).map((r) => r.t) : [];
    const order = [...mine, ...[...due].sort((a, b) => P.score(b).score - P.score(a).score), ...wide];
    for (const t of order) {
      if (seen.has(t.id)) continue; seen.add(t.id); const own = mine.includes(t) || due.includes(t);
      if (M.blockers(t).length) { if (own) out.push({ t, why: 'it waits for another task' }); continue; } if (M.subtasks(t.id).some((k) => P.workable(k))) continue;
      let need = Math.min(P.left(t), 480); if (need > room) { if (room >= 25 && need >= 60) { out.push({ t, why: `only ${P.fmt(room)} of ${P.fmt(need)} fit; the rest needs another day`, part: true }); need = room; } else { if (own) out.push({ t, why: `it needs ${P.fmt(need)} and ${P.fmt(room)} of capacity are left` }); continue; } }
      const deep = need >= 45, fit = (s) => (pref && deep ? (s[0] < pref[1] && s[1] > pref[0] ? 0 : 1) : pref && !deep ? (s[0] < pref[1] && s[1] > pref[0] ? 1 : 0) : 0); let want = need;
      while (want > 0) {
        const cand = slots.filter((s) => s[1] - s[0] >= Math.min(want, 15)).sort((a, b) => fit(a) - fit(b) || a[0] - b[0])[0]; if (!cand) break; let a = cand[0]; if (pref && deep && fit(cand) === 0 && a < pref[0]) a = pref[0]; const len = Math.min(want, 90, cand[1] - a); if (len < Math.min(want, 10)) break;
        blocks.push({ id: U.uid(), taskId: t.id, title: t.title, start: P.toHm(a), end: P.toHm(a + len) }); want -= len; room -= len; const i = slots.indexOf(cand); slots.splice(i, 1, ...[[cand[0], a], [a + len + c.breakMin, cand[1]]].filter((s) => s[1] - s[0] >= 15));
      }
      if (want > 0 && own && !out.some((o) => o.t.id === t.id)) out.push({ t, why: want === need ? 'there is no free time left in the working period' : `${P.fmt(want)} of it did not fit`, part: want < need });
    }
    return { d, blocks: blocks.sort((a, b) => (a.start < b.start ? -1 : 1)), out, free: Math.max(0, room), prefer: P.preferred() };
  };
  P.checkBlocks = (d, blocks) => { const xs = [...blocks].sort((a, b) => (a.start < b.start ? -1 : 1)); for (let i = 0; i < xs.length; i++) { const b = xs[i]; if (!hmOk(b.start) || !hmOk(b.end) || b.end <= b.start) throw new Err(`“${U.clip(b.title, 40)}” needs to end after it starts.`); if (i && xs[i - 1].end > b.start) throw new Err(`“${U.clip(xs[i - 1].title, 30)}” and “${U.clip(b.title, 30)}” overlap.`); } return xs; };
  P.approve = (d, blocks) => M.saveDay(d, { plan: { blocks: P.checkBlocks(d, blocks), approvedAt: U.nowIso() } });

  /* ---------- scheduled and estimated time, kept apart from what was recorded ---------- */
  P.eventArea = (e) => e.lifeArea || P.areaOf({ projectId: e.projectId }) || P.NONE;
  P.scheduled = (from, to) => cached(`sch:${from}:${to}`, () => { const out = []; for (const d of range(from, to)) { for (const e of evOn(d)) if (!e.allDay && e.start) { const [a, b] = span(e); out.push({ date: d, min: b - a, title: e.title, area: P.eventArea(e), projectId: e.projectId || '', src: 'calendar' }); } const r = S.get('day-' + d); for (const b of (r && r.plan && r.plan.blocks) || []) { const t = live(b.taskId); out.push({ date: d, min: P.toMin(b.end) - P.toMin(b.start), title: b.title, area: P.areaOf({ taskId: b.taskId }), projectId: (t && t.projectId) || '', src: 'plan' }); } } return out; });
  P.estimated = (from, to) => { const out = []; const inR = (d) => d && d >= from && d <= to; const done = new Map(Q.index().done.filter((e) => inR(e.date)).map((e) => [e.t.id, e])); for (const t of M.tasks({ archived: true })) if (Number(t.estMin) > 0 && t.status !== 'cancelled' && (done.has(t.id) || (M.isOpen(t) && inR(t.dueDate)))) out.push({ min: Number(t.estMin), area: P.areaOf({ taskId: t.id, projectId: t.projectId }), projectId: t.projectId || '' }); return out; };

  /* ---------- balance ---------- */
  P.GOALS = [['minutes', 'Hours a week for an area'], ['times', 'Times a week for an area'], ['protected', 'One day a week without professional commitments']];
  P.goalWeek = (g, w) => {
    const end = U.addDays(w, 6), rec = P.recorded(w, end).filter((r) => r.area === g.area);
    if (g.kind === 'minutes') { const v = sum(rec, (r) => r.min); return { v, target: g.target, met: v >= g.target, text: `${P.fmt(v)} of ${P.fmt(g.target)}` }; }
    if (g.kind === 'times') { const days = new Set(rec.filter((r) => !g.evening || (r.src === 'focus' ? new Date(r.start).getHours() >= 18 : P.toMin((S.get(r.id) || {}).start || '00:00') >= 1080 || !(S.get(r.id) || {}).start)).map((r) => r.date)); return { v: days.size, target: g.target, met: days.size >= g.target, text: `${days.size} of ${g.target}` }; }
    const work = (d) => P.scheduled(d, d).some((x) => P.WORK.has(x.area)) || P.recorded(d, d).some((x) => P.WORK.has(x.area)); const past = range(w, end); const free = past.filter((d) => !work(d) && (d >= U.today() || true)); return { v: free.length ? 1 : 0, target: 1, met: free.length > 0, text: free.length ? `${free.map((d) => P.DAYS[wd(d)].slice(0, 3)).join(', ')} without professional commitments` : 'every day has a professional commitment' };
  };
  P.distribution = (from, to) => { const rec = P.recorded(from, to), tot = sum(rec, (r) => r.min); const part = (set) => sum(rec.filter((r) => set.has(r.area)), (r) => r.min); return { tot, area: P.group(rec, 'area'), project: P.group(rec, 'projectId'), work: part(P.WORK), leisure: part(new Set(['Leisure', 'Hobbies'])), rest: part(new Set(['Rest'])), restDays: S.live('day').filter((d) => d.rest && d.date >= from && d.date <= to).length, none: part(new Set([P.NONE])), rec }; };
  /* Neutral sentences about what the records show. No advice about health and no idea that every area deserves the same. */
  P.observations = () => {
    const td = U.today(), out = [], from = U.addDays(td, -20), x = P.distribution(from, td); if (P.balance().off) return out;
    if (x.tot < 300) return [{ text: 'There is not enough recorded time in the last three weeks to describe a distribution yet.', n: x.rec.length, thin: true }];
    const [a, m] = x.area[0], pct = Math.round((100 * m) / x.tot); out.push({ text: `During the last three weeks, ${pct >= 50 ? 'most recorded activity time' : 'the largest share of recorded activity time'} (${pct}%) went to ${a === P.NONE ? 'activities without an area' : a.toLowerCase()}.`, n: x.rec.length });
    if (x.work && !x.leisure && !x.rest) out.push({ text: 'No leisure, hobby or rest time was recorded in that period. It may simply not have been written down. You may choose to schedule some if desired.', n: x.rec.length }); else if (x.leisure + x.rest) out.push({ text: `Leisure, hobbies and rest add up to ${P.fmt(x.leisure + x.rest)} recorded in the same period.`, n: x.rec.length });
    const prev = P.distribution(U.addDays(from, -21), U.addDays(from, -1)); if (prev.tot >= 300) { const d = Math.round((100 * (x.work - prev.work)) / Math.max(1, prev.work)); if (prev.work && Math.abs(d) >= 25) out.push({ text: `Recorded work and study time was ${Math.abs(d)}% ${d > 0 ? 'higher' : 'lower'} than in the three weeks before.`, n: prev.rec.length + x.rec.length }); }
    const ease = new Set(['Leisure', 'Hobbies', 'Rest']), put = M.tasks().filter((t) => M.isOpen(t) && ease.has(P.areaOf({ taskId: t.id, projectId: t.projectId })) && (t.moves || []).length >= 2); if (put.length) out.push({ text: `${put.length === 1 ? `“${U.clip(M.displayTitle(put[0]), 60)}” was` : `${put.length} leisure, hobby or rest activities were`} moved to another day at least twice. You may keep, move or drop ${put.length === 1 ? 'it' : 'them'} as you like.`, n: put.length });
    if (x.work && !P.scheduled(td, U.addDays(td, 6)).some((r) => ease.has(r.area)) && !range(td, U.addDays(td, 6)).some((d) => M.day(d).rest || evOn(d).some((e) => ease.has(P.eventArea(e))))) out.push({ text: 'Nothing for leisure, hobbies or rest is scheduled in the next seven days. You may want to reserve some time, or leave it open on purpose.', n: 7 });
    if (x.none / x.tot > 0.3) out.push({ text: `${Math.round((100 * x.none) / x.tot)}% of that time has no area. Choosing one on a project fills it in for all of its tasks.`, n: x.rec.length }); return out;
  };
  /* Side by side with Pulse. Fewer than 14 shared days says nothing, and a pattern is never a cause. */
  P.pulsePairs = () => { const days = M.pulseDays(), min = (d, set) => sum(P.recorded(d, d).filter((r) => set.has(r.area)), (r) => r.min), by = new Map(days.map((d) => [d.date, d.pulse])); const have = new Set(P.records().map((r) => r.date)); const mk = (label, k, set, shift) => { const ps = [...have].map((d) => ({ x: min(d, set), y: (by.get(U.addDays(d, shift)) || {})[k] })).filter((p) => p.y != null); return { label, ...M.correlate(ps), pts: ps }; }; const ease = new Set(['Leisure', 'Hobbies', 'Rest']); return [mk('Work and study time, and stress the same day', 'stress', P.WORK, 0), mk('Work and study time, and energy the same day', 'energy', P.WORK, 0), mk('Leisure, hobbies and rest, and energy the next day', 'energy', ease, 1)]; };
})();
