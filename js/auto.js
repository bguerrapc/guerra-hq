/* Guerra HQ — automations: WHEN something happens, IF it matches, THEN do it. Runs inside the app, on this device's own copy.
 *
 * Events are read from the records themselves, never from clicks, so a change that arrives from another device counts too.
 * Every event has a key made of the rule, the record and the occurrence. A run is stored under that key, and what it creates gets an id made
 * from the run, so the same event can only ever act once, even when two devices see it at the same time.
 * Loops: a record changed by a rule remembers which rules led to it. A rule never answers to itself, and a chain stops after three rules.
 * Anything that removes work from view or spends points waits for a yes. Nothing is ever deleted. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, Q = HQ.quest, P = HQ.plan, Err = HQ.ValidationError;
  const R = (HQ.auto = {});
  const live = (id) => { const r = id && S.get(id); return r && !r.deleted ? r : null; };
  const DAY = 864e5;
  R.MAX_CHAIN = 3; R.MAX_PASS = 20; R.MAX_HOUR = 60;
  /* [key, words, kind of record, asks for a number of days] */
  R.TRIGGERS = [['task.created', 'a task is created', 'task'], ['task.completed', 'a task is completed', 'task'], ['task.overdue', 'a task passes its deadline', 'task'], ['deadline', 'a task deadline approaches', 'task', 'days before'], ['project.created', 'a project is created', 'project'], ['project.completed', 'a project is completed', 'project'], ['project.inactive', 'a project has no progress', 'project', 'days without progress'], ['milestone', 'a milestone is reached', 'milestone'], ['focus', 'a focus session is completed', 'session'], ['review', 'a weekly report is generated', 'week'], ['note', 'a knowledge entry is created', 'note'], ['reward', 'a reward is unlocked', 'reward']];
  R.trig = (k) => R.TRIGGERS.find((t) => t[0] === k);
  const STATE = new Set(['task.overdue', 'deadline', 'project.inactive']); // true for as long as it lasts, instead of a moment
  /* [key, words, kinds it applies to, how it is compared, options] */
  R.CONDS = [
    ['priority', 'Task priority', ['task'], 'pick', () => M.PRIORITY], ['status', 'Task status', ['task'], 'pick', () => M.TASK_STATUS], ['dueIn', 'Days until the deadline', ['task', 'project'], 'num'],
    ['category', 'Category', ['task', 'project', 'note', 'milestone', 'session'], 'text'], ['area', 'Area of life', ['task', 'project', 'milestone', 'session'], 'pick', () => P.areas().map((a) => [a, a])],
    ['project', 'Project', ['task', 'project', 'milestone', 'session', 'note'], 'pick', () => M.projects(true).map((p) => [p.id, M.displayTitle(p)])], ['pstatus', 'Project status', ['task', 'project', 'milestone', 'session'], 'pick', () => M.PROJECT_STATUS],
    ['idle', 'Days without project updates', ['task', 'project', 'milestone', 'session'], 'num'], ['major', 'Milestone is major', ['milestone'], 'pick', () => [['yes', 'Yes'], ['no', 'No']]], ['minutes', 'Minutes focused', ['session'], 'num'],
    ['ntype', 'Entry type', ['note'], 'pick', () => M.NOTE_TYPES], ['tag', 'Tag', ['task', 'project', 'note'], 'text'], ['title', 'Title', ['task', 'project', 'milestone', 'note', 'reward'], 'text'],
  ];
  R.cond = (k) => R.CONDS.find((c) => c[0] === k);
  R.OPS = { pick: [['is', 'is'], ['not', 'is not']], num: [['lte', 'is at most'], ['gte', 'is at least'], ['is', 'is exactly']], text: [['has', 'contains'], ['is', 'is'], ['hasnt', 'does not contain']] };
  /* [key, words, kinds it can act on (empty: any), needs a yes] */
  R.ACTIONS = [['notify', 'Show a notification', []], ['task', 'Create a task', []], ['setTask', 'Update the task', ['task']], ['progress', 'Update the project', ['task', 'project', 'milestone', 'session']], ['tag', 'Add a tag', ['task', 'project', 'note']], ['collect', 'Add to a collection', ['note']], ['report', 'Generate the weekly report', []], ['reward', 'Unlock a reward', []]];
  R.act = (k) => R.ACTIONS.find((a) => a[0] === k);
  R.asks = (a) => a.kind === 'reward' || (a.kind === 'setTask' && a.field === 'status' && ['cancelled', 'archived', 'completed'].includes(a.value)) || (a.kind === 'progress' && ['completed', 'cancelled', 'archived'].includes(a.value));
  R.fits = (trigger, list) => { const kind = (R.trig(trigger) || [])[2]; return list.filter((x) => !x[2].length || x[2].includes(kind)); };

  /* ---------- records ---------- */
  M.check.rule = (r) => {
    if (!String(r.title || '').trim()) return 'Give this automation a name.'; const t = r.trigger && R.trig(r.trigger.kind); if (!t) return 'Choose when this automation runs.'; if (t[3] && !(Number.isInteger(r.trigger.days) && r.trigger.days >= 0 && r.trigger.days <= 365)) return `Say how many ${t[3]}: a whole number up to 365.`;
    for (const c of r.conds || []) { const d = R.cond(c.field); if (!d || !d[2].includes(t[2])) return 'One of the conditions does not apply to this trigger.'; if (!R.OPS[d[3]].some((o) => o[0] === c.op)) return 'Choose how to compare each condition.'; if (String(c.value ?? '').trim() === '' || (d[3] === 'num' && !Number.isFinite(Number(c.value)))) return `Fill in the condition “${d[1]}”.`; }
    if (!Array.isArray(r.actions) || !r.actions.length) return 'Choose at least one thing to do.'; if (r.actions.length > 6) return 'One automation can do up to six things.';
    for (const a of r.actions) { const d = R.act(a.kind); if (!d) return 'One of the actions is not known.'; if (d[2].length && !d[2].includes(t[2])) return `“${d[1]}” does not apply to this trigger.`; if (['notify', 'task'].includes(a.kind) && !String(a.text || '').trim()) return a.kind === 'notify' ? 'Write what the notification says.' : 'Write the title of the new task.'; if (a.kind === 'tag' && !U.parseTags(a.value || '').length) return 'Write the tag to add.'; if (a.kind === 'collect' && !String(a.value || '').trim()) return 'Choose a collection.'; if (a.kind === 'reward' && !a.value) return 'Choose the reward to unlock.'; if (a.kind === 'setTask' && (!['priority', 'status', 'due'].includes(a.field) || a.value === '' || a.value == null)) return 'Say what to change on the task.'; if (a.kind === 'setTask' && a.field === 'due' && !(Number(a.value) >= 0 && Number(a.value) <= 3650)) return 'Say in how many days the deadline should be.'; if (a.kind === 'setTask' && a.field === 'priority' && !M.PRIORITY.some((x) => x[0] === a.value)) return 'Unknown priority.'; if (a.kind === 'setTask' && a.field === 'status' && !M.TASK_STATUS.some((x) => x[0] === a.value)) return 'Unknown task status.'; if (a.kind === 'progress' && a.value !== 'note' && !M.PROJECT_STATUS.some((x) => x[0] === a.value)) return 'Say what to change on the project.'; if (a.kind === 'task' && a.days !== '' && a.days != null && !(Number(a.days) >= 0 && Number(a.days) <= 3650)) return 'The deadline of the new task is not valid.'; }
    /* The next round of a repeating task is made by the task itself. */
    if (t[0] === 'task.created' && r.actions.some((a) => a.kind === 'task') && !(r.conds || []).length) return 'Creating a task for every new task would never end. Add a condition first.';
    return null;
  };
  M.check.run = (r) => (!r.ruleId || !r.key || !['ok', 'error', 'waiting', 'declined'].includes(r.status) ? 'That automation record is not valid.' : null);
  R.rules = () => S.live('rule').sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  R.runs = (ruleId = '') => S.all('run').filter((x) => !x.deleted && (!ruleId || x.ruleId === ruleId)).sort((a, b) => (a.at < b.at ? 1 : -1));
  R.save = (f, id = '') => { const old = id && S.get(id); const r = { id: id || U.uid(), type: 'rule', body: '', conds: [], actions: [], enabled: true, tags: [], archived: false, deleted: false, history: [], createdAt: U.nowIso(), ...(old ? M.clone(old) : {}), ...f, title: String(f.title ?? (old && old.title) ?? '').trim() }; if (!old || (!old.enabled && r.enabled) || JSON.stringify([old.trigger, old.conds]) !== JSON.stringify([r.trigger, r.conds])) r.since = U.nowIso(); if (r.enabled) r.paused = ''; M.log(r, old ? 'Edited' : 'Created'); S.put(r); return r; };
  R.enable = (id, on) => { const r = M.clone(S.get(id)); r.enabled = on; if (on) { r.since = U.nowIso(); r.paused = ''; } M.log(r, on ? 'Turned on' : 'Turned off'); return S.put(r); };

  /* ---------- events ---------- */
  /* Which rules led to this: the ones that created the record, that completed it at that moment, or that changed it in the last ten minutes. */
  const chainOf = (rec, how, at) => { const a = rec.auto; return how === 'made' ? rec.autoMade || [] : a && (how === 'moment' ? a.at === at : Date.now() - new Date(a.at) < 6e5) ? a.chain : []; };
  R.events = (rule, from) => {
    const k = rule.trigger.kind, n = Number(rule.trigger.days) || 0, td = U.today(), out = [], x = Q.index(); const add = (key, at, rec, more = {}) => out.push({ key, at, rec, chain: chainOf(rec, more.how || 'state', at), ...more }); const okAt = (at) => at && at >= from;
    if (k === 'task.created') for (const t of S.live('task')) { if (okAt(t.createdAt)) add(`tc:${t.id}`, t.createdAt, t, { how: 'made' }); }
    if (k === 'task.completed') for (const e of x.done) if (okAt(e.at)) add(`td:${e.t.id}:${e.at}`, e.at, e.t, { how: 'moment' });
    if (k === 'task.overdue') for (const t of M.tasks()) if (M.isOverdue(t)) add(`to:${t.id}:${t.dueDate}`, t.dueDate, t);
    if (k === 'deadline') for (const t of M.tasks()) if (M.isOpen(t) && t.dueDate >= td && U.diffDays(td, t.dueDate) <= n) add(`dl:${t.id}:${t.dueDate}`, t.dueDate, t);
    if (k === 'project.created') for (const p of S.live('project')) if (okAt(p.createdAt)) add(`pc:${p.id}`, p.createdAt, p, { how: 'made' });
    if (k === 'project.completed') for (const e of x.projectsDone) if (okAt(e.at)) add(`pd:${e.p.id}:${Q.dOf(e.at)}`, e.at, e.p, { how: 'moment' });
    if (k === 'project.inactive') for (const p of M.projects()) if (p.status === 'active') { const l = P.lastTouch().get(p.id) || Q.dOf(p.createdAt); if (U.diffDays(l, td) >= Math.max(1, n)) add(`pi:${p.id}:${l}`, l, p); }
    if (k === 'milestone') for (const e of x.ms) if (okAt(e.at)) add(`ms:${e.p.id}:${e.m.id}:${e.at}`, e.at, e.p, { m: e.m, how: 'made' });
    if (k === 'focus') for (const s of Q.focusSessions()) if (s.status === 'completed' && okAt(s.end)) add(`fs:${s.id}`, s.end, s, { how: 'made' });
    if (k === 'review') for (const w of S.live('week')) if (w.report && okAt(w.report.at)) add(`wr:${w.week}`, w.report.at, w, { chain: w.report.chain || [] });
    if (k === 'note') for (const m of S.live('note')) if (okAt(m.createdAt)) add(`kn:${m.id}`, m.createdAt, m, { how: 'made' });
    if (k === 'reward') for (const y of S.all('xp')) if (y.activity === 'reward' && !y.void && okAt(y.at) && live(y.refId)) add(`rw:${y.id}`, y.at, live(y.refId), { chain: y.chain || [] });
    return out;
  };
  const taskOf = (e) => (e.rec.type === 'task' ? e.rec : e.rec.type === 'session' ? live(e.rec.taskId) : null);
  const projOf = (e) => (e.rec.type === 'project' ? e.rec : e.rec.type === 'session' ? live(Q.projectOf(e.rec)) : live(e.rec.projectId));
  R.label = (e) => (e.m ? `${e.m.title} (${M.displayTitle(e.rec)})` : e.rec.type === 'week' ? `week of ${U.fmtDate(e.rec.week, { rel: false })}` : e.rec.type === 'session' ? e.rec.objective || e.rec.taskTitle || e.rec.projectTitle || 'focus session' : M.displayTitle(e.rec));
  R.test = (c, e) => {
    const d = R.cond(c.field), t = taskOf(e), p = projOf(e); let v;
    switch (c.field) {
      case 'priority': v = e.rec.priority || 'none'; break; case 'status': v = e.rec.status; break; case 'dueIn': if (!e.rec.dueDate) return false; v = U.diffDays(U.today(), e.rec.dueDate); break;
      case 'category': v = [e.rec.category, t && t.category, p && p.category, p && p.focusCat, t && t.focusCat].filter(Boolean); break; case 'area': v = P.areaOf(e.rec.type === 'session' ? { area_: e.rec.lifeArea, taskId: e.rec.taskId, projectId: Q.projectOf(e.rec), cat: e.rec.cat } : { taskId: t && t.id, projectId: p && p.id }); break;
      case 'project': v = e.rec.type === 'note' ? e.rec.projectIds || [] : p ? p.id : ''; break; case 'pstatus': if (!p) return false; v = p.status; break; case 'idle': if (!p) return false; v = U.diffDays(P.lastTouch().get(p.id) || Q.dOf(p.createdAt), U.today()); break;
      case 'major': v = e.m && e.m.major ? 'yes' : 'no'; break; case 'minutes': v = Math.round(Q.creditSec(e.rec) / 60); break; case 'ntype': v = e.rec.noteType; break; case 'tag': v = e.rec.tags || []; break; case 'title': v = R.label(e); break; default: return false;
    }
    const xs = (Array.isArray(v) ? v : [v]).map((y) => U.norm(y)), w = U.norm(String(c.value)).replace(d[0] === 'tag' ? /^#/ : /^$/, '').trim();
    if (d[3] === 'num') { const n = Number(c.value); return c.op === 'lte' ? v <= n : c.op === 'gte' ? v >= n : v === n; }
    return c.op === 'is' ? xs.includes(w) : c.op === 'not' ? !xs.includes(w) : c.op === 'has' ? xs.some((y) => y.includes(w)) : !xs.some((y) => y.includes(w));
  };
  const matches = (rule, e) => (rule.conds || []).every((c) => R.test(c, e));

  /* ---------- actions: each one through the same functions the owner's own clicks use ---------- */
  const fill = (text, e) => String(text || '').replace(/\{name\}/gi, R.label(e)).replace(/\{project\}/gi, projOf(e) ? M.displayTitle(projOf(e)) : '').trim();
  R.say = (a, e = null) => {
    const f = (x) => (e ? fill(x, e) : x);
    switch (a.kind) { case 'notify': return `show “${f(a.text)}”`; case 'task': return `create the task “${f(a.text)}”${a.days !== '' && a.days != null ? `, due ${Number(a.days) ? `in ${U.plural(Number(a.days), 'day')}` : 'the same day'}` : ''}${a.freq ? `, repeating ${M.label(M.RECUR, a.freq).toLowerCase()}` : ''}`; case 'setTask': return a.field === 'priority' ? `set its priority to ${M.label(M.PRIORITY, a.value).toLowerCase()}` : a.field === 'status' ? `set its status to ${M.label(M.TASK_STATUS, a.value).toLowerCase()}` : `set its deadline ${Number(a.value) ? `${U.plural(Number(a.value), 'day')} from then` : 'to that day'}`; case 'progress': return a.value === 'note' ? 'write the current progress in the project’s history' : `set the project to ${M.label(M.PROJECT_STATUS, a.value).toLowerCase()}`; case 'tag': return `add ${U.parseTags(a.value || '').map((t) => '#' + t).join(' ') || 'a tag'}`; case 'collect': return `add it to the collection “${a.value}”`; case 'report': return 'generate the report of the week'; case 'reward': return `unlock “${live(a.value) ? live(a.value).title : 'a reward that no longer exists'}”`; default: return ''; }
  };
  const mark = (rec, rule, e, created) => { rec.auto = { at: U.nowIso(), chain: [...e.chain, rule.id] }; if (created) rec.autoMade = rec.auto.chain; return rec; };
  const doAction = (a, i, e, rule, runId) => {
    const at = U.nowIso(), t = e.rec.type === 'task' ? live(e.rec.id) : taskOf(e), p = projOf(e) && live(projOf(e).id); const need = (r, what) => { if (!r) throw new Err(`The ${what} no longer exists.`); return M.clone(r); };
    switch (a.kind) {
      case 'notify': return fill(a.text, e);
      case 'task': { const id = `at_${runId.slice(3)}_${i}`; if (S.get(id)) return 'already created'; const due = a.days !== '' && a.days != null ? U.addDays(U.today(), Number(a.days)) : a.freq ? U.today() : ''; const n = M.newTask({ id, title: fill(a.text, e), dueDate: due, priority: a.priority || 'none', projectId: a.project === 'none' ? '' : p ? p.id : '', recur: a.freq ? { freq: a.freq, interval: 1 } : null, body: `Created by the automation “${rule.title}”.` }, { save: false }); mark(n, rule, e, true); S.put(n); return `created “${n.title}”`; }
      case 'setTask': { const c = need(t, 'task'); if (a.field === 'status') { if (c.status === a.value) return 'already so'; a.value === 'completed' && c.recur && c.recur.freq ? M.toggleTask(c.id) : M.setStatus(c.id, a.value); const z = M.clone(S.get(c.id)); mark(z, rule, e); if (a.value === 'completed') z.auto.at = z.completions[z.completions.length - 1].at; S.put(z); return R.say(a); } if (a.field === 'priority') { if (c.priority === a.value) return 'already so'; c.priority = a.value; M.log(c, `Priority: ${M.label(M.PRIORITY, a.value)} (automation “${rule.title}”)`); } else { const d = U.addDays(U.today(), Number(a.value)); if (c.dueDate === d) return 'already so'; P.noteMove(c, c.dueDate, d); c.dueDate = d; if (c.startDate > d) c.startDate = d; M.log(c, `Deadline: ${U.fmtDate(d, { rel: false })} (automation “${rule.title}”)`); } mark(c, rule, e); S.put(c); return R.say(a); }
      case 'progress': { const c = need(p, 'project'); if (a.value === 'note') { const g = M.progress(c.id); M.log(c, `Progress: ${g.done} of ${U.plural(g.total, 'task')} done (${g.pct}%)`); } else { if (c.status === a.value) return 'already so'; c.status = a.value; if (a.value === 'completed') c.completedAt = at; else delete c.completedAt; if (a.value === 'archived') c.archived = true; M.log(c, `Status: ${M.label(M.PROJECT_STATUS, a.value)} (automation “${rule.title}”)`); } mark(c, rule, e); if (a.value === 'completed') c.auto.at = at; S.put(c); return R.say(a); }
      case 'tag': { const c = need(e.rec.id && live(e.rec.id), 'item'), add = U.parseTags(a.value).filter((x) => !(c.tags || []).includes(x)); if (!add.length) return 'already so'; c.tags = [...(c.tags || []), ...add]; mark(c, rule, e); S.put(c); return R.say(a); }
      case 'collect': { const c = need(live(e.rec.id), 'entry'); if ((c.collections || []).includes(a.value)) return 'already so'; c.collections = [...(c.collections || []), a.value]; mark(c, rule, e); S.put(c); return R.say(a); }
      case 'report': { const w = e.rec.type === 'week' ? e.rec.week : U.weekStart(U.today()); const rep = P.reportOf(w); rep.chain = [...e.chain, rule.id]; P.saveWeek(w, { report: rep }); return `report of the week of ${U.fmtDate(w, { rel: false })}`; }
      case 'reward': { const r = need(live(a.value), 'reward'); const x = M.redeem(r.id); S.put({ ...M.clone(x), chain: [...e.chain, rule.id] }); return `unlocked “${r.title}”`; }
      default: throw new Err('Unknown action.');
    }
  };
  R.runId = (ruleId, key) => 'ar_' + Q.keyId(`${ruleId}|${key}`).slice(3);
  const execute = (rule, e, run, yes) => {
    run.steps = run.steps || []; let failed = '', asked = false;
    rule.actions.forEach((a, i) => { const s = run.steps[i]; if (s && s.ok) return; if (R.asks(a) && !yes) { asked = true; run.steps[i] = { ok: false, ask: true, text: R.say(a, e) }; return; } try { const text = doAction(a, i, e, rule, run.id); run.steps[i] = { ok: true, text }; if (a.kind === 'notify') run.note = text; } catch (x) { failed = failed || (x && x.message) || 'Unknown error'; run.steps[i] = { ok: false, text: R.say(a, e), error: (x && x.message) || String(x) }; } });
    run.status = failed ? 'error' : asked ? 'waiting' : 'ok'; run.error = failed; run.ranAt = U.nowIso(); return S.put(run);
  };
  const findEvent = (rule, key) => R.events(rule, '').find((e) => e.key === key) || null;
  let ready = false, running = false;
  /* One pass over every rule. Point events are looked at for a day after they happen, and never from before the rule was turned on. */
  R.pass = (now = Date.now()) => {
    if (!ready || running) return []; running = true; const out = [];
    try {
      for (const r0 of R.rules()) {
        if (!r0.enabled) continue; const from = [r0.since || r0.createdAt, new Date(now - DAY).toISOString()].sort()[1]; let n = 0;
        for (const e of R.events(r0, from)) {
          const id = R.runId(r0.id, e.key); if (S.get(id) || e.chain.includes(r0.id) || e.chain.length >= R.MAX_CHAIN || !matches(r0, e)) continue;
          if (n >= R.MAX_PASS) break;
          const hour = R.runs(r0.id).filter((x) => now - new Date(x.at) < 36e5).length; if (hour >= R.MAX_HOUR) { const c = M.clone(S.get(r0.id)); c.enabled = false; c.paused = `Turned off by itself after ${hour} runs in an hour, in case it was repeating.`; M.log(c, c.paused); S.put(c); break; }
          n++; out.push(execute(r0, e, { id, type: 'run', ruleId: r0.id, ruleTitle: r0.title, key: e.key, refId: e.rec.id, what: R.label(e), at: U.nowIso(), status: 'ok', tags: [] }, false));
        }
      }
    } finally { running = false; }
    return out;
  };
  R.again = (id, yes = false) => { const run = M.clone(S.get(id)), rule = live(run.ruleId); if (!rule) throw new Err('That automation was removed, so this cannot run again.'); const e = findEvent(rule, run.key); if (!e) throw new Err('What started this has changed since, so there is nothing to act on any more.'); running = true; try { return execute(rule, e, run, yes); } finally { running = false; } };
  R.decline = (id) => S.put({ ...M.clone(S.get(id)), status: 'declined', ranAt: U.nowIso() });
  R.waiting = () => R.runs().filter((x) => x.status === 'waiting');
  /* What a rule would do, without doing it: what it matches now, or matched in the last 30 days. */
  R.preview = (r) => { const err = M.validate({ id: 'preview', type: 'rule', title: 'Preview', ...r }); if (err) throw new Err(err); const evs = R.events(r, new Date(Date.now() - 30 * DAY).toISOString()).filter((e) => matches(r, e)); return { live: STATE.has(r.trigger.kind), total: evs.length, items: evs.slice(-8).reverse().map((e) => ({ what: R.label(e), does: r.actions.map((a) => ({ text: R.say(a, e), ask: R.asks(a) })) })) }; };
  R.words = (r) => { const t = R.trig(r.trigger.kind); return { when: t[1] + (t[3] ? ` (${U.plural(Number(r.trigger.days) || 0, 'day')} ${t[3].replace('days ', '')})` : ''), ifs: (r.conds || []).map((c) => { const d = R.cond(c.field), o = R.OPS[d[3]].find((x) => x[0] === c.op), v = d[4] ? M.label(d[4](), c.value) : c.value; return `${d[1].toLowerCase()} ${o ? o[1] : ''} ${v}`; }), then: r.actions.map((a) => R.say(a)) }; };
  R.EXAMPLES = [
    { title: 'Remind me of quiet projects', trigger: { kind: 'project.inactive', days: 15 }, conds: [], actions: [{ kind: 'notify', text: '{name} has had no progress for 15 days' }] },
    { title: 'Reminder before deadlines', trigger: { kind: 'deadline', days: 2 }, conds: [{ field: 'priority', op: 'is', value: 'high' }], actions: [{ kind: 'notify', text: '{name} is due soon' }] },
    { title: 'Celebrate major milestones', trigger: { kind: 'milestone' }, conds: [{ field: 'major', op: 'is', value: 'yes' }], actions: [{ kind: 'notify', text: 'Milestone reached: {name}. See whether a reward is ready in the Store.' }] },
    { title: 'Note progress after each task', trigger: { kind: 'task.completed' }, conds: [{ field: 'pstatus', op: 'is', value: 'active' }], actions: [{ kind: 'progress', value: 'note' }] },
    { title: 'Read papers that I save', trigger: { kind: 'note' }, conds: [{ field: 'ntype', op: 'is', value: 'paper' }], actions: [{ kind: 'task', text: 'Read: {name}', days: 7 }] },
  ];
  const soon = U.debounce(() => { try { P.autoReport(); R.pass(); } catch (e) { console.error(e); } }, 700);
  R.start = () => { ready = true; S.on((why) => { if (why !== 'status' && why !== 'caps') soon(); }); setInterval(soon, 60000); soon(); };
})();
