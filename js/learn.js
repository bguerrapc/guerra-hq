/* Guerra HQ — what the owner's own history suggests. Counting and medians over records on this device; no model and no service.
 * Every suggestion says how many observations it rests on, can be turned off, dismissed or marked as not useful, and changes nothing by itself. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, Q = HQ.quest, P = HQ.plan;
  const L = (HQ.learn = {});
  L.cfg = () => ({ off: false, since: '', fb: {}, hide: {}, ...(M.settings().learn || {}) });
  L.save = (p) => M.saveSettings({ learn: { ...(M.settings().learn || {}), ...p } });
  L.on = () => !L.cfg().off;
  /* Forget: only what comes after this moment is considered. The records themselves stay. */
  L.reset = () => L.save({ since: U.nowIso(), fb: {}, hide: {} });
  L.CONF = { high: 'High historical confidence', mid: 'Moderate historical confidence', low: 'Insufficient historical data' };
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b), i = s.length >> 1; return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : 0; };
  const quart = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(q * s.length))] || 0; };
  L.median = med;
  const spread = (xs) => { const m = med(xs); return m ? (quart(xs, 0.75) - quart(xs, 0.25)) / m : 0; };
  L.conf = (n, sp) => (n >= 8 && sp <= 0.6 ? 'high' : n >= 3 ? 'mid' : 'low');
  L.round = (m) => (m < 30 ? Math.max(5, Math.round(m / 5) * 5) : Math.round(m / 15) * 15);
  const STOP = new Set('the and for with from into about uma para com sem dos das que por more some this that'.split(' '));
  const words = (s) => new Set(U.norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w)));
  const like = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; for (const w of a) if (b.has(w)) n++; return n / (a.size + b.size - n); };

  /* One observation = one finished piece of work with recorded time. Each repeat of a repeating task is its own. */
  L.observations = () => P.cached('learn:obs', () => {
    const since = L.cfg().since, out = [], by = new Map(); for (const s of Q.focusSessions()) if (s.taskId) { if (!by.has(s.taskId)) by.set(s.taskId, []); by.get(s.taskId).push(s); }
    const logs = new Map(); for (const l of S.live('timelog')) if (l.taskId) { if (!logs.has(l.taskId)) logs.set(l.taskId, []); logs.get(l.taskId).push(l); }
    const last = new Map();
    for (const e of [...Q.index().done].sort((a, b) => (a.at < b.at ? -1 : 1))) {
      const t = e.t, prev = last.get(t.id) || ''; last.set(t.id, e.at); if ((since && e.at <= since) || t.noLearn) continue;
      const min = (by.get(t.id) || []).filter((s) => !s.noLearn && (!e.recurring || (s.start > prev && s.start <= e.at))).reduce((n, s) => n + Q.creditSec(s) / 60, 0) + (logs.get(t.id) || []).filter((l) => !e.recurring || (l.date > Q.dOf(prev) && l.date <= e.date)).reduce((n, l) => n + Number(l.min), 0) + (e.recurring ? 0 : Number(t.actualMin) || 0);
      if (min >= 1) out.push({ t, min, est: Number(t.estMin) || 0, date: e.date, w: words(t.title) });
    }
    return out;
  });
  /* Similar means: the same repeating task, titles that share at least half their words, or else the same project and category, or the same category. */
  L.similar = (t) => {
    const obs = L.observations().filter((o) => o.t.id !== t.id || (t.recur && t.recur.freq)), w = words(t.title); const same = obs.filter((o) => o.t.id === t.id); if (same.length >= 3) return { xs: same, how: 'earlier rounds of this repeating task' };
    const title = obs.filter((o) => like(o.w, w) >= 0.5); if (title.length >= 3) return { xs: title, how: 'finished tasks with a similar name' };
    const cat = U.norm(t.category || ''); const pc = cat && t.projectId ? obs.filter((o) => o.t.projectId === t.projectId && U.norm(o.t.category || '') === cat) : []; if (pc.length >= 3) return { xs: pc, how: 'finished tasks of this category in the same project' };
    const c = cat ? obs.filter((o) => U.norm(o.t.category || '') === cat) : []; if (c.length >= 3) return { xs: c, how: `finished tasks in “${t.category}”` };
    return { xs: title, how: 'similar finished tasks' };
  };
  L.estimate = (t) => P.cached(`learn:est:${t.id || ''}:${t.title}:${t.projectId || ''}:${t.category || ''}`, () => { const { xs, how } = L.similar(t), v = xs.map((o) => o.min), n = v.length; if (!n) return { n: 0, conf: 'low', min: 0, how }; const m = med(v); return { n, how, min: L.round(m), lo: L.round(quart(v, 0.25)), hi: L.round(quart(v, 0.75)), conf: L.conf(n, spread(v)), xs }; });
  L.estKey = (t) => 'est:' + t.id;
  /* A suggestion for a task's estimate, or null when it would not help. */
  L.estimateTip = (t) => { if (!L.on() || !M.isOpen(t) || L.hidden(L.estKey(t))) return null; const e = L.estimate(t); if (e.conf === 'low') return e.n ? { ...e, thin: true } : null; const own = Number(t.estMin) || 0; if (own && Math.abs(e.min - own) / Math.max(own, e.min) < 0.25) return null; return e; };

  /* ---------- controls ---------- */
  L.hidden = (key) => { const c = L.cfg(); if (c.fb[key] === 'no') return true; const d = c.hide[key]; return !!d && U.diffDays(d, U.today()) < 30; };
  L.dismiss = (key) => { const cut = U.addDays(U.today(), -60); const hide = Object.fromEntries(Object.entries(L.cfg().hide).filter(([, d]) => d > cut)); L.save({ hide: { ...hide, [key]: U.today() } }); };
  L.feedback = (key, v) => L.save({ fb: { ...L.cfg().fb, [key]: v } });

  /* ---------- patterns ---------- */
  const sessions = () => { const since = L.cfg().since; return Q.focusSessions().filter((s) => Q.creditSec(s) >= 300 && !s.noLearn && (!since || s.start >= since)); };
  L.PERIOD = { morning: 'the morning', afternoon: 'the afternoon', evening: 'the evening', night: 'the night' };
  L.period = () => P.cached('learn:period', () => { const xs = sessions(), by = { morning: 0, afternoon: 0, evening: 0, night: 0 }; for (const s of xs) { const h = new Date(s.start).getHours(); by[h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 18 ? 'afternoon' : h >= 18 ? 'evening' : 'night'] += Q.creditSec(s) / 60; } const tot = Object.values(by).reduce((a, b) => a + b, 0), [key, v] = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; const share = tot ? v / tot : 0; return { key, share, n: xs.length, conf: xs.length < 10 || share < 0.45 ? 'low' : xs.length >= 30 && share >= 0.6 ? 'high' : 'mid' }; });
  L.bias = () => { const xs = L.observations().filter((o) => o.est > 0); const r = xs.map((o) => o.min / o.est); return { n: xs.length, ratio: med(r), conf: L.conf(xs.length, spread(r)) }; };
  L.focusLength = () => { const v = sessions().filter((s) => s.status === 'completed').map((s) => Q.creditSec(s) / 60); return { n: v.length, min: L.round(med(v)), conf: L.conf(v.length, spread(v)) }; };
  /* Everything the history has to say, each item with its evidence. The list includes what is still too thin, marked as such. */
  L.all = () => P.cached('learn:all', () => {
    const out = []; const add = (key, conf, n, unit, text, why, act = null) => out.push({ key, conf, n, unit, text, why, act }); const td = U.today(), since = Q.dOf(L.cfg().since);
    const b = L.bias(); add('bias', b.conf, b.n, 'finished tasks with an estimate', b.conf === 'low' ? 'How your estimates compare with recorded time.' : Math.abs(b.ratio - 1) < 0.15 ? 'Your estimates are close to the time you record.' : `Tasks usually take about ${b.ratio.toFixed(1).replace('.0', '')} times what you estimate.`, 'The middle value of recorded time divided by the estimate.');
    const p = L.period(); add('period', p.conf, p.n, 'focus sessions', p.conf === 'low' ? 'Your most common time of day for focused work.' : `Most focused time happens in ${L.PERIOD[p.key]} (${Math.round(100 * p.share)}%).`, 'The share of focused minutes by time of day. When you have not chosen a preferred period, day plans place demanding work there.');
    const f = L.focusLength(); add('length', f.conf, f.n, 'completed sessions', f.conf === 'low' ? 'The session length that suits you.' : `Your completed focus sessions usually last about ${P.fmt(f.min)}.`, 'The middle value of completed sessions.', f.conf === 'low' ? null : { kind: 'length', min: f.min, label: `Use ${P.fmt(f.min)} for the next session` });
    /* weekdays, over full weeks */
    const ss = sessions(), weeks = new Set(ss.map((s) => U.weekStart(Q.dOf(s.start)))), wd = Array(7).fill(0); for (const s of ss) wd[(U.parseD(Q.dOf(s.start)).getDay() + 6) % 7] += Q.creditSec(s) / 60; const best = wd.indexOf(Math.max(...wd)), mean = wd.reduce((a, x) => a + x, 0) / 7, strong = weeks.size >= 4 && mean && wd[best] >= 1.3 * mean; add('weekday', weeks.size < 4 ? 'low' : !strong ? 'mid' : weeks.size >= 8 ? 'high' : 'mid', weeks.size, 'weeks with focus sessions', weeks.size < 4 ? 'The weekday when you focus the most.' : strong ? `${P.DAYS[best]} is the day with the most focused time, about ${P.fmt(wd[best] / weeks.size)} a week.` : 'Focused time is spread fairly evenly over the week.', 'Focused minutes by weekday, averaged over the weeks that have sessions.');
    /* weekdays that keep getting too full */
    const cf = Array(7).fill(0); let wk = 0; for (let i = 1; i <= 8; i++) { const w = U.addDays(U.weekStart(td), -7 * i); if (since && w < since) break; const ds = P.range(w, U.addDays(w, 6)); if (ds.some((d) => P.eventsOn(d).length || P.workDone(d))) wk++; ds.forEach((d, k) => { const c = P.capacity(d); if (HQ.brain.clashes(P.eventsOn(d)).length || (P.cfg().set && P.workDone(d) > c.after && P.workDone(d) > 0)) cf[k]++; }); } const ck = cf.indexOf(Math.max(...cf)); add('conflict', wk < 3 ? 'low' : cf[ck] >= 5 ? 'high' : 'mid', wk, 'recent weeks with records', wk < 3 ? 'Weekdays where the schedule often collides.' : cf[ck] >= 3 ? `${P.DAYS[ck]} had overlapping appointments or more work than its hours in ${cf[ck]} of the last ${wk} weeks.` : 'No weekday collides often.', 'Days with overlapping appointments, or with more recorded work than the hours set for them.', wk >= 3 && cf[ck] >= 3 ? { kind: 'go', to: 'focus-capacity', label: 'Adjust that day' } : null);
    /* projects that pass their allocation */
    const over = new Map(); let aw = 0; for (let i = 1; i <= 8; i++) { const w = U.addDays(U.weekStart(td), -7 * i); if (since && w < since) break; const al = P.week(w).alloc; if (!al || !Object.keys(al).length) continue; aw++; const rec = new Map(P.group(P.recorded(w, U.addDays(w, 6)), 'projectId')); for (const [id, m] of Object.entries(al)) { const r = rec.get(id) || 0; if (r > m * 1.1) over.set(id, [...(over.get(id) || []), [r, m]]); } } let any = false; for (const [id, xs] of over) if (xs.length >= 2 && S.get(id)) { any = true; const want = L.round(med(xs.map((x) => x[0]))); add('alloc:' + id, xs.length >= 5 ? 'high' : xs.length >= 3 ? 'mid' : 'mid', xs.length, 'weeks above the allocation', `“${U.clip(S.get(id).title, 50)}” often goes past its allocation, reaching about ${P.fmt(want)} a week.`, 'Weeks where recorded time was more than 10% above what you allocated.', { kind: 'alloc', id, min: want, label: `Allocate ${P.fmt(want)} this week` }); } if (!any) add('alloc', aw < 3 ? 'low' : 'mid', aw, 'weeks with allocations', aw < 3 ? 'Projects that regularly need more than you allocate.' : 'No project goes past its allocation regularly.', 'Compares weekly allocations with recorded time.');
    const mv = M.tasks().filter((t) => M.isOpen(t) && (t.moves || []).filter((m) => !since || m.at >= L.cfg().since).length >= 3).sort((a, b) => b.moves.length - a.moves.length).slice(0, 3); for (const t of mv) add('moved:' + t.id, t.moves.length >= 5 ? 'high' : 'mid', t.moves.length, 'moves to a later day', `“${U.clip(t.title, 60)}” has been moved ${t.moves.length} times.`, 'Tasks whose day or deadline was pushed later three times or more. Splitting it, delegating it or letting it go are all options.', { kind: 'task', id: t.id, label: 'Open the task' });
    return out;
  });
  L.insights = () => (L.on() ? L.all().filter((x) => !L.hidden(x.key)) : []);
})();
