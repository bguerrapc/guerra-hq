/* Guerra HQ — reports made only from what is recorded, suggestions for the next week, and habits. No DOM.
 * A report is kept inside the same week record as the reflection and the allocations. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, Q = HQ.quest, P = HQ.plan, Err = HQ.ValidationError;
  const live = (id) => { const r = id && S.get(id); return r && !r.deleted ? r : null; };
  const sum = (xs, f = (x) => x) => xs.reduce((n, x) => n + f(x), 0);
  const name = (id) => (live(id) ? M.displayTitle(live(id)) : id ? 'Deleted project' : 'No project');

  /* Any period: a week, a month or a year. */
  P.summary = (from, to) => P.cached(`sum:${from}:${to}`, () => {
    const inR = (d) => !!d && d >= from && d <= to, x = Q.index(), td = U.today(), edge = to < td ? to : td;
    const done = x.done.filter((e) => inR(e.date)), rec = P.recorded(from, to), focus = Q.focusSessions().filter((s) => inR(Q.dOf(s.start)) && !['running', 'paused'].includes(s.status));
    const ms = x.ms.filter((e) => inR(e.date)), projectsDone = x.projectsDone.filter((e) => inR(e.date));
    const moved = new Map(); const bump = (id, k, n = 1) => { if (!live(id)) return; const v = moved.get(id) || { id, tasks: 0, ms: 0, min: 0 }; v[k] += n; moved.set(id, v); };
    for (const e of done) bump(e.t.projectId, 'tasks'); for (const e of ms) bump(e.p.id, 'ms'); for (const r of rec) bump(r.projectId, 'min', r.min);
    const goals = [...S.live('objective').filter((o) => o.status === 'achieved' && inR(Q.dOf(o.completedAt || o.updatedAt))).map((o) => ({ id: o.id, title: o.title })), ...x.quests.filter((q) => q.questType === 'personal' && q.status === 'completed' && inR(Q.dOf(q.completedAt))).map((q) => ({ id: q.id, title: q.title })), ...S.live('idea').filter((i) => i.kind === 'goal' && i.status === 'done' && inR(Q.dOf(i.updatedAt))).map((i) => ({ id: i.id, title: i.title }))];
    const open = M.tasks().filter(M.isOpen), notDone = open.filter((t) => inR(t.dueDate) && t.dueDate <= edge), overdue = open.filter((t) => t.dueDate && t.dueDate < (to < td ? U.addDays(to, 1) : td));
    const postponed = S.live('task').filter((t) => (t.moves || []).some((m) => inR(Q.dOf(m.at)))), blocked = open.filter((t) => t.status === 'waiting' || M.blockers(t).length);
    const still = M.projects().filter((p) => p.status === 'active' && Q.dOf(p.createdAt) <= edge && !moved.has(p.id));
    const big = done.filter((e) => ['high', 'urgent'].includes(e.t.priority) || Q.size(e.t) === 'complex' || e.t.importance >= 50);
    return { from, to, done, moved: [...moved.values()].sort((a, b) => b.tasks + 3 * b.ms - a.tasks - 3 * a.ms || b.min - a.min), ms, projectsDone, goals, focus, focusDone: focus.filter((s) => s.status === 'completed').length, focusMin: Math.round(sum(focus, Q.creditSec) / 60), objectives: focus.filter((s) => s.result && s.result.objective === 'yes').length,
      notDone, overdue, postponed, blocked, still, big, rec, recorded: Math.round(sum(rec, (r) => r.min)), scheduled: Math.round(sum(P.scheduled(from, to), (r) => r.min)), estimated: Math.round(sum(P.estimated(from, to), (r) => r.min)), byProject: P.group(rec, 'projectId'), byArea: P.group(rec, 'area'), notes: x.notes.filter((e) => inR(e.date)).length, any: !!(done.length || rec.length || ms.length || focus.length || projectsDone.length || goals.length) };
  });
  /* The week as it is now, small enough to keep: counts, minutes and titles. */
  P.reportOf = (w) => {
    const s = P.summary(w, U.addDays(w, 6)), i = P.weekInfo(w), t = (xs, f, n = 40) => xs.slice(0, n).map(f);
    return { v: 1, at: U.nowIso(), done: s.done.length, projects: s.moved.length, ms: s.ms.length, goals: s.goals.length, focus: s.focusDone, focusMin: s.focusMin, notes: s.notes, notDone: s.notDone.length, postponed: s.postponed.length, overdue: s.overdue.length, blocked: s.blocked.length, still: s.still.length, recorded: s.recorded, scheduled: s.scheduled, estimated: s.estimated, allocated: Math.round(i.alloc), available: Math.round(i.after), work: Math.round(i.work),
      doneList: t(s.done, (e) => e.t.title), movedList: t(s.moved, (m) => name(m.id)), msList: t(s.ms, (e) => `${e.m.title} (${M.displayTitle(e.p)})`), goalList: t(s.goals, (g) => g.title), openList: t([...new Set([...s.notDone, ...s.overdue])], (x) => x.title), stillList: t(s.still, (p) => M.displayTitle(p)), bigList: t(s.big, (e) => e.t.title, 15), byProject: s.byProject.map(([id, m]) => [name(id), Math.round(m)]), byArea: s.byArea.map(([a, m]) => [a, Math.round(m)]) };
  };
  P.saveReport = (w) => P.saveWeek(w, { report: P.reportOf(w) });
  P.pastReports = () => S.live('week').filter((r) => r.report).sort(U.byKey('week', -1));

  /* ---------- schedule of the review ---------- */
  P.reviewCfg = () => ({ day: 7, time: '18:00', auto: true, ...(M.settings().review || {}) }); // day: 1 is Monday, 7 is Sunday
  P.saveReviewCfg = (p) => { const c = { ...P.reviewCfg(), ...p }; if (!(c.day >= 1 && c.day <= 7) || !/^\d{2}:\d{2}$/.test(c.time)) throw new Err('Choose a day and a time.'); return M.saveSettings({ review: { ...(M.settings().review || {}), ...p } }); };
  /* The latest review moment that has come, and the week it is about: the week that ends on or after the chosen day. */
  P.reviewDue = (now = new Date()) => { const c = P.reviewCfg(), td = U.dstr(now), w = U.weekStart(td); let d = U.addDays(w, c.day - 1); if (d > td || (d === td && M.hm(now) < c.time)) d = U.addDays(d, -7); const week = c.day <= 3 ? U.addDays(U.weekStart(d), -7) : U.weekStart(d); return { date: d, week, rec: P.week(week) }; };
  /* Keeps a report for the last review moment, once, and only when that week has something recorded. */
  P.autoReport = (now = new Date()) => { if (!P.reviewCfg().auto) return null; const x = P.reviewDue(now); if (x.rec.report || x.rec.completedAt || U.diffDays(x.date, U.dstr(now)) > 6) return null; if (!P.summary(x.week, U.addDays(x.week, 6)).any) return null; return P.saveReport(x.week); };

  /* ---------- next week: a proposal, item by item ---------- */
  P.nextWeek = (w) => {
    const nw = U.addDays(w, 7), end = U.addDays(nw, 6), info = P.weekInfo(nw), s = P.summary(w, U.addDays(w, 6)); const extra = new Map(), td = U.today(), first = nw > td ? nw : td;
    const carry = [...new Set([...s.overdue, ...s.notDone])].filter((t) => P.workable(t) && !(t.recur && t.recur.freq)).sort((a, b) => P.score(b).score - P.score(a).score); const known = new Set(carry.map((t) => t.id));
    const due = M.tasks().filter((t) => P.workable(t) && !known.has(t.id) && t.dueDate >= nw && t.dueDate <= end).sort(M.taskSort); due.forEach((t) => known.add(t.id));
    const more = P.ranked().filter((x) => !known.has(x.t.id) && !x.t.dueDate && ['high', 'urgent', 'medium'].includes(x.t.priority)).map((x) => x.t).slice(0, 8); let room = Math.max(0, info.usable - sum(due, P.left)); const items = [];
    const put = (t, why, until = '') => { const l = P.left(t); let to = until ? until : P.nextFree(l, first, extra, end) || first; extra.set(to, (extra.get(to) || 0) + l); items.push({ t, why, to, min: l, on: until ? true : room >= l }); room -= until ? 0 : l; };
    for (const t of carry) put(t, t.dueDate < td ? 'Past its date' : 'Not finished this week'); for (const t of more) put(t, `Marked ${M.label(M.PRIORITY, t.priority).toLowerCase()}`);
    const base = P.allocOf(nw), want = new Map(); for (const i of [...items.filter((x) => x.on), ...due.map((t) => ({ t, min: P.left(t) }))]) if (live(i.t.projectId)) want.set(i.t.projectId, (want.get(i.t.projectId) || 0) + i.min);
    const alloc = [...new Set([...Object.keys(base), ...want.keys()])].filter((id) => live(id) && ['active', 'planning'].includes(live(id).status)).map((id) => ({ p: live(id), min: Math.max(Number(base[id]) || 0, want.has(id) ? HQ.learn.round(want.get(id)) : 0), had: Number(base[id]) || 0 })).sort((a, b) => b.min - a.min);
    const tot = sum(alloc, (a) => a.min); if (tot > info.usable && tot) for (const a of alloc) a.min = Math.floor((a.min * info.usable) / tot / 5) * 5;
    const ms = M.projects().flatMap((p) => (p.milestones || []).filter((m) => !m.done && m.date >= nw && m.date <= end).map((m) => ({ p, m }))); const events = P.range(nw, end).flatMap((d) => P.eventsOn(d).map((e) => ({ d, e })));
    return { nw, end, info, items, due, alloc, ms, reserved: events.filter((x) => P.EASE.has(P.eventArea(x.e)) || x.e.kind === 'personal'), events, scaled: tot > info.usable };
  };
  P.applyWeek = (w, { items = [], alloc = null, goals = null }) => { const nw = U.addDays(w, 7); const before = S.get('week-' + nw) ? M.clone(S.get('week-' + nw)) : null; let undo = () => {}; const patch = { ...(alloc ? { alloc } : {}), ...(goals != null ? { goals } : {}), plannedAt: U.nowIso() }; const next = { ...M.clone(P.week(nw)), ...patch }; const err = M.validate(next); if (err) throw new Err(err); if (items.length) undo = P.moveTasks(items); S.put(next); return () => { undo(); S.put(before || { ...P.week(nw), alloc: null, goals: '', plannedAt: '' }); }; };

  /* ---------- habits: one line per habit, one box per day ----------
   * The ticks of a habit live in one small record per month. Each tick carries its time, so two devices that were apart are joined tick by tick. */
  const H = (HQ.habits = {});
  M.check.habit = (r) => (!String(r.title || '').trim() ? 'A habit needs a name.' : !Array.isArray(r.days) || r.days.some((d) => !(d >= 0 && d <= 6)) ? 'Choose the days of this habit.' : !r.days.length ? 'Choose at least one day.' : null);
  M.check.habitlog = (r) => (!/^\d{4}-\d{2}$/.test(r.month) || !r.habitId || typeof r.ticks !== 'object' ? 'That habit month is not valid.' : null);
  const logId = (id, ym) => `hl_${id}_${ym}`;
  H.list = (all = false) => S.live('habit').filter((h) => all || !h.archived).sort((a, b) => (a.order || 0) - (b.order || 0));
  H.add = (f) => { const title = String(f.title || '').trim(); if (title && H.list().some((h) => U.norm(h.title) === U.norm(title))) throw new Err('You already have a habit with that name.'); return S.put({ id: U.uid(), type: 'habit', days: [0, 1, 2, 3, 4, 5, 6], area: '', body: '', start: U.today(), order: Date.now(), tags: [], archived: false, deleted: false, ...f, title }); };
  H.due = (h, d) => (h.days || []).includes((U.parseD(d).getDay() + 6) % 7);
  H.on = (id, d) => { const l = S.get(logId(id, d.slice(0, 7))), t = l && !l.deleted && l.ticks[d.slice(8)]; return !!(t && t[0]); };
  H.set = (id, d, on) => { if (!live(id)) throw new Err('That habit no longer exists.'); if (!U.isDate(d) || d > U.today()) throw new Err('Days that have not come yet cannot be ticked.'); const ym = d.slice(0, 7), l = S.get(logId(id, ym)); return S.put({ ...(l ? M.clone(l) : { id: logId(id, ym), type: 'habitlog', habitId: id, month: ym, tags: [] }), deleted: false, ticks: { ...((l && l.ticks) || {}), [d.slice(8)]: [on ? 1 : 0, U.nowIso()] } }); };
  H.toggle = (id, d) => H.set(id, d, !H.on(id, d));
  H.merge = (a, b) => { const ticks = { ...(b.ticks || {}) }; for (const [k, v] of Object.entries(a.ticks || {})) if (!ticks[k] || v[1] > ticks[k][1]) ticks[k] = v; return { ...b, ...a, ticks }; };
  /* Counted over the days the habit was meant for, up to today. Extra days show as ticks and are never needed. */
  /* A habit counts from the day it was created, or from its first tick when earlier days were filled in. */
  H.since = (h) => { let d = h.start || '9999-12-31'; for (const l of S.live('habitlog')) if (l.habitId === h.id && l.month <= d.slice(0, 7)) for (const [k, v] of Object.entries(l.ticks || {})) if (v[0] && `${l.month}-${k}` < d) d = `${l.month}-${k}`; return d; };
  H.stats = (h, from, to) => { const since = H.since(h); const end = to > U.today() ? U.today() : to; let due = 0, done = 0, extra = 0; for (const d of P.range(from, end)) { const on = H.on(h.id, d); if (H.due(h, d) && (d >= since || on)) { due++; if (on) done++; } else if (on) extra++; } return { due, done, extra, pct: due ? Math.round((100 * done) / due) : null }; };
  H.streak = (h) => { let n = 0, d = U.today(); if (!H.on(h.id, d)) d = U.addDays(d, -1); for (let i = 0; i < 3650; i++, d = U.addDays(d, -1)) { if (H.on(h.id, d)) n++; else if (H.due(h, d)) break; } return n; };
})();
