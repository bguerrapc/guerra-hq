/* Guerra HQ — GUERRA QUEST model: XP ledger, levels, achievements, quests, rhythm and derived activity.
 *
 * Every reward is a record of its own (type "xp") whose id is derived from an idempotency key such as
 * "task:<taskId>". The same completion always maps to the same id, so refreshing, double clicks, a second
 * device or a sync replay can only ever rewrite the same record — never add a second one.
 * XP is never subtracted: totals and levels are sums over this ledger, which only grows.
 * Analytics are computed from the underlying records (tasks, focus sessions, notes…), never from counters.
 */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model;
  const Q = (HQ.quest = {});

  /* ---------- configuration (kept inside the settings record) ---------- */
  Q.XP_ACTIVITIES = [['simple', 'Complete a simple task'], ['medium', 'Complete a medium task'], ['complex', 'Complete a complex task'], ['milestone', 'Reach a project milestone'], ['learning', 'Reach a learning milestone'], ['project', 'Complete a project'], ['note', 'Create a meaningful note (40+ words)'], ['checklist', 'Complete a checklist'], ['reflection', 'Write a daily reflection'], ['weekly', 'Complete a weekly review'], ['pomodoro', 'Complete a focus session']];
  Q.DEFAULTS = {
    enabled: true, intensity: 'balanced', started: '',
    xp: { simple: 10, medium: 20, complex: 35, milestone: 50, learning: 50, project: 100, note: 10, checklist: 15, reflection: 10, weekly: 30, pomodoro: 10 },
    partial: 'proportional', // interrupted focus sessions: 'proportional' share of the session XP, or 'none'
    minFocusMin: 10, // sessions planned shorter than this are recorded but earn no XP (no inflating by tiny sessions)
    dailyFocusCap: 8, // focus sessions per day that earn XP; more are recorded, never rewarded (no rewarding overwork)
    personalXp: true, // household and other personal tasks earn XP like any other
    rhythm: true, rhythmDays: 3, // optional, flexible weekly rhythm: N active or rest days in a week
    theme: 'cobalt', title: '', homeWidgets: [],
    categories: ['Academic', 'Professional', 'Entrepreneurial', 'Personal'],
  };
  Q.INTENSITY = [['minimal', 'Minimal', 'Quiet progress indicators and subtle achievements. No pop-ups or animations.'], ['balanced', 'Balanced', 'Visible XP, levels and quests, with an occasional short celebration.'], ['immersive', 'Immersive', 'Richer progression, achievement animations and celebration cards.']];
  Q.cfg = () => { const s = M.settings().quest || {}; return { ...Q.DEFAULTS, ...s, xp: { ...Q.DEFAULTS.xp, ...(s.xp || {}) } }; };
  Q.saveCfg = (patch) => M.saveSettings({ quest: { ...(M.settings().quest || {}), ...patch } });
  Q.on = () => Q.cfg().enabled !== false;

  /* ---------- deterministic ids ---------- */
  const h32 = (s, seed) => { let h = seed >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); };
  Q.keyId = (key) => 'xp_' + h32(key, 2166136261) + h32(key, 0x9747b28c);

  /* ---------- levels ---------- */
  Q.LEVELS = [['Explorer', 0], ['Apprentice', 100], ['Organizer', 250], ['Builder', 500], ['Strategist', 900], ['Innovator', 1500], ['Architect', 2400], ['Mastermind', 3700], ['Grandmaster', 5500], ['Legend', 8000]];
  Q.level = (xp) => {
    let i = 0; while (i + 1 < Q.LEVELS.length && xp >= Q.LEVELS[i + 1][1]) i++;
    const [name, min] = Q.LEVELS[i]; const next = Q.LEVELS[i + 1] || null;
    const span = next ? next[1] - min : 1, into = xp - min;
    return { n: i + 1, name, min, xp, next: next ? { n: i + 2, name: next[0], at: next[1] } : null, need: next ? next[1] - xp : 0, pct: next ? Math.min(100, Math.round((100 * into) / span)) : 100 };
  };

  /* ---------- ledger ---------- */
  Q.ledger = () => S.all('xp').sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  Q.total = () => S.all('xp').reduce((n, x) => n + (Number(x.xp) || 0), 0);
  /* When each level was reached: walk the ledger in time order. */
  Q.levelDates = () => {
    const xs = S.all('xp').sort((a, b) => (a.at < b.at ? -1 : 1)); let sum = 0, li = 0; const out = [];
    for (const x of xs) { sum += Number(x.xp) || 0; while (li + 1 < Q.LEVELS.length && sum >= Q.LEVELS[li + 1][1]) { li++; out.push({ n: li + 1, name: Q.LEVELS[li][0], at: x.at }); } }
    return out;
  };

  /* ---------- small helpers ---------- */
  const dOf = (iso) => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : U.dstr(d); };
  Q.dOf = dOf;
  const words = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').split(/\s+/).filter((w) => /\w/.test(w)).length;
  const txt = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  Q.size = (t) => t.size || (Number(t.estMin) >= 120 ? 'complex' : Number(t.estMin) >= 45 ? 'medium' : 'simple');
  Q.SIZES = [['', 'Automatic (from the estimate)'], ['simple', 'Simple'], ['medium', 'Medium'], ['complex', 'Complex']];
  Q.JOYS = [['rest', 'Rest day'], ['hobby', 'Hobby time'], ['outside', 'Time outside'], ['people', 'Time with people'], ['move', 'Moved my body']];

  /* Focus time that counts: completed sessions (capped at the planned length) and the real time of interrupted ones.
   * Abandoned sessions stay in history but are not counted as focused time. */
  Q.creditSec = (s) => (s.kind !== 'focus' ? 0 : s.status === 'completed' ? Math.min(Number(s.actualSec) || 0, Number(s.plannedSec) || Infinity) : s.status === 'interrupted' ? Number(s.actualSec) || 0 : 0);
  Q.projectOf = (s) => { const t = s.taskId && S.get(s.taskId); return (t && t.projectId) || s.projectId || ''; };
  Q.catOf = (s) => {
    const t = s.taskId && S.get(s.taskId), p = S.get(Q.projectOf(s));
    const cats = Q.cfg().categories;
    const pick = [t && t.focusCat, p && p.focusCat, s.cat].find((c) => c && cats.includes(c));
    if (pick) return pick;
    if (t && t.area && cats.includes('Personal')) return 'Personal';
    return 'Uncategorized';
  };

  /* ---------- derived index (cached on the store version) ---------- */
  let memo = { v: -1, x: null };
  Q.index = () => {
    if (memo.v === S.version() && memo.x) return memo.x;
    const x = { done: [], sessions: [], notes: [], meaningful: [], journal: [], runs: [], reflections: new Map(), weeks: [], ms: [], projectsDone: [], processed: [], days: [], quests: [] };
    for (const t of S.all('task')) {
      if (t.deleted) continue;
      if (t.recur && t.recur.freq) for (const c of t.completions || []) x.done.push({ t, at: c.at, date: dOf(c.at), recurring: true });
      else if (t.status === 'completed') { const at = t.completedAt || ((t.completions || []).slice(-1)[0] || {}).at || t.updatedAt; x.done.push({ t, at, date: dOf(at) }); }
    }
    for (const s of S.all('session')) if (!s.deleted) x.sessions.push(s);
    x.sessions.sort((a, b) => (a.start < b.start ? -1 : 1));
    for (const n of S.all('note')) { if (n.deleted) continue; x.notes.push({ n, date: dOf(n.createdAt) }); if (words(n.html) >= 40) x.meaningful.push(n); }
    for (const j of S.all('journal')) if (!j.deleted) x.journal.push({ j, date: j.date || dOf(j.createdAt) });
    for (const r of S.all('clrun')) if (!r.deleted && r.status === 'completed' && r.completedAt) x.runs.push({ r, at: r.completedAt, date: dOf(r.completedAt) });
    for (const d of S.all('day')) {
      const t = [d.reflection, ...Object.values(d.review || {})].filter(Boolean).join(' ');
      if (t.trim().length >= 20) x.reflections.set(d.date, d.updatedAt || d.createdAt);
      if (d.rest || (d.joys || []).length) x.days.push(d);
    }
    for (const { j, date } of x.journal) if (j.kind === 'daily' && (txt(j.html) + Object.values(j.answers || {}).join(' ')).trim().length >= 20 && !x.reflections.has(date)) x.reflections.set(date, j.updatedAt || j.createdAt);
    for (const w of S.all('week')) if (!w.deleted && w.completedAt) x.weeks.push(w);
    for (const p of S.all('project')) {
      if (p.deleted) continue;
      for (const m of p.milestones || []) if (m.done) { const at = m.doneAt || p.updatedAt; x.ms.push({ p, m, at, date: dOf(at) }); }
      if (p.status === 'completed') { const at = p.completedAt || p.updatedAt; x.projectsDone.push({ p, at, date: dOf(at) }); }
    }
    for (const r of S.all('inbox')) if (!r.deleted && r.processed) x.processed.push({ r, date: dOf(r.processedAt || r.updatedAt) });
    for (const q of S.all('quest')) if (!q.deleted) x.quests.push(q);
    memo = { v: S.version(), x };
    return x;
  };

  /* ---------- statistics used by achievements and the board ---------- */
  Q.stats = () => {
    const x = Q.index(); const focus = x.sessions.filter((s) => s.kind === 'focus');
    const done = focus.filter((s) => s.status === 'completed');
    const perDay = new Map(); for (const s of focus) { const d = dOf(s.start); perDay.set(d, (perDay.get(d) || 0) + Q.creditSec(s) / 60); }
    const byTask = new Map(); for (const s of focus) if (s.taskId) { if (!byTask.has(s.taskId)) byTask.set(s.taskId, []); byTask.get(s.taskId).push(s); }
    const deepTask = [...byTask.entries()].some(([id, ss]) => { const t = S.get(id); return t && M.isDone(t) && ss.filter((s) => s.status === 'completed').length >= 3; });
    const comeback = [...byTask.values()].some((ss) => { const i = ss.findIndex((s) => s.status === 'interrupted' || s.status === 'abandoned' || (s.interruptions || []).length); return i >= 0 && ss.slice(i + 1).some((s) => s.status === 'completed' || s.status === 'interrupted'); }) || focus.some((s) => (s.interruptions || []).length && s.status === 'completed');
    const recurCounts = new Map(); for (const e of x.done) if (e.recurring) recurCounts.set(e.t.id, (recurCounts.get(e.t.id) || 0) + 1);
    const tplCounts = new Map(); for (const e of x.runs) if (e.r.templateId) tplCounts.set(e.r.templateId, (tplCounts.get(e.r.templateId) || 0) + 1);
    const folderCounts = new Map(); for (const { n } of x.notes) if (n.folderId) folderCounts.set(n.folderId, (folderCounts.get(n.folderId) || 0) + 1);
    const links = x.notes.reduce((k, { n }) => k + M.noteLinks(n).length, 0);
    const projs = S.live('project');
    const bigDone = x.projectsDone.some(({ p }) => M.projectTasks(p.id, true).length >= 10 || (p.milestones || []).length >= 3);
    const organized = projs.some((p) => (p.milestones || []).length >= 3 && M.projectTasks(p.id, true).length >= 8 && M.projectNotes(p.id).length >= 1);
    const goalDone = S.live('idea').some((i) => i.kind === 'goal' && i.status === 'done') || x.quests.some((q) => q.questType === 'personal' && q.status === 'completed');
    const personalDone = x.done.some((e) => e.t.area || /personal|pessoal|home|casa|family|fam[ií]lia/i.test((e.t.category || '') + ' ' + (e.t.focusCat || '')));
    const restDays = x.days.filter((d) => d.rest);
    const hobby = x.days.some((d) => (d.joys || []).includes('hobby')) || x.done.some((e) => (e.t.tags || []).some((g) => /hobby|hobbies|leisure|lazer|passatempo/i.test(g)));
    /* weeks: focus minutes per day, rest days, and whether work and a personal moment met */
    const restSet = new Set(restDays.map((d) => d.date));
    const weeks = new Map(); const wk = (d) => { const w = U.weekStart(d); if (!weeks.has(w)) weeks.set(w, { focus: 0, maxDay: 0, rest: 0, work: 0, joy: 0 }); return weeks.get(w); };
    for (const [d, m] of perDay) { const w = wk(d); w.focus += m; w.maxDay = Math.max(w.maxDay, m); }
    for (const d of restDays) wk(d.date).rest++;
    for (const e of x.done) wk(e.date).work++;
    for (const d of x.days) if ((d.joys || []).length || d.rest) wk(d.date).joy++;
    const thisWeek = U.weekStart(U.today());
    const sustainable = [...weeks.entries()].some(([w, v]) => w < thisWeek && v.focus >= 120 && v.focus <= 1800 && v.maxDay <= 360);
    const balance = [...weeks.values()].some((v) => v.focus > 0 && v.rest >= 1 && v.maxDay <= 360) || [...weeks.values()].some((v) => v.work > 0 && v.joy > 0);
    return {
      tasksDone: x.done.length, notes: x.notes.length, meaningful: x.meaningful.length, projects: projs.length, checklists: x.runs.length,
      focusDone: done.length, focusMin: Math.round(focus.reduce((n, s) => n + Q.creditSec(s), 0) / 60), activeDays: Q.activeDays().size,
      weeklyReviews: x.weeks.length, routine: Math.max(0, ...recurCounts.values(), ...tplCounts.values()), bestFolder: Math.max(0, ...folderCounts.values()), links,
      deepTask, comeback, milestones: x.ms.length, bigDone, organized, journal: x.journal.length, goalDone, personalDone, restDays: restDays.length, hobby, sustainable, balance,
      projectsDone: x.projectsDone.length, sessions: focus.length,
    };
  };

  /* Days with any meaningful activity (a set of YYYY-MM-DD). Rest days are counted separately and never as gaps. */
  Q.activeDays = () => {
    const x = Q.index(); const s = new Set();
    x.done.forEach((e) => s.add(e.date)); x.sessions.forEach((e) => { if (e.kind === 'focus' && Q.creditSec(e) > 0) s.add(dOf(e.start)); });
    x.notes.forEach((e) => s.add(e.date)); x.journal.forEach((e) => s.add(e.date)); x.runs.forEach((e) => s.add(e.date));
    x.reflections.forEach((_, d) => s.add(d)); x.ms.forEach((e) => s.add(e.date)); x.processed.forEach((e) => s.add(e.date));
    x.weeks.forEach((w) => s.add(dOf(w.completedAt)));
    s.delete(''); return s;
  };

  /* Flexible rhythm: a week "counts" when it has N days with activity or planned rest. Nothing is lost when a week does not. */
  Q.rhythm = () => {
    const c = Q.cfg(); const act = Q.activeDays(); const rest = new Set(Q.index().days.filter((d) => d.rest).map((d) => d.date));
    const thisWeek = U.weekStart(U.today()); const weeks = [];
    for (let i = 0; i < 12; i++) {
      const w = U.addDays(thisWeek, -7 * i); let a = 0, r = 0;
      for (let k = 0; k < 7; k++) { const d = U.addDays(w, k); if (act.has(d)) a++; else if (rest.has(d)) r++; }
      weeks.push({ w, active: a, rest: r, kept: a + r >= c.rhythmDays, current: i === 0 });
    }
    let run = 0; for (const w of weeks.slice(1)) { if (w.kept) run++; else break; }
    if (weeks[0].kept) run++;
    return { weeks: weeks.reverse(), run, target: c.rhythmDays, thisWeek: weeks[weeks.length - 1] };
  };

  /* ---------- achievements ---------- */
  const A_ = (id, cat, name, desc, xp, test, prog, title) => ({ id, cat, name, desc, xp, test, prog, title });
  const cnt = (k, n) => [(s) => s[k] >= n, (s) => [Math.min(s[k], n), n]];
  const flag = (k) => [(s) => !!s[k], (s) => [s[k] ? 1 : 0, 1]];
  Q.ACH_CATS = [['start', 'Getting started'], ['consistency', 'Consistency'], ['knowledge', 'Knowledge'], ['focus', 'Focus'], ['projects', 'Projects'], ['growth', 'Personal growth'], ['rest', 'Rest & balance']];
  Q.ACH = [
    A_('first-task', 'start', 'First step', 'Complete your first task.', 15, ...cnt('tasksDone', 1)),
    A_('first-note', 'start', 'First page', 'Create your first note.', 15, ...cnt('notes', 1)),
    A_('first-project', 'start', 'Groundbreaking', 'Create your first project.', 15, ...cnt('projects', 1)),
    A_('first-checklist', 'start', 'Ready to go', 'Complete your first checklist.', 15, ...cnt('checklists', 1)),
    A_('first-focus', 'start', 'First focus', 'Complete your first focus session.', 15, ...cnt('focusDone', 1)),
    A_('days-5', 'consistency', 'Showing up', 'Do something meaningful on 5 different days — any five, in any order.', 25, ...cnt('activeDays', 5)),
    A_('days-30', 'consistency', 'Familiar path', 'Do something meaningful on 30 different days. Gaps never reset this.', 50, ...cnt('activeDays', 30), 'Wayfarer'),
    A_('weekly-review', 'consistency', 'Looking back', 'Complete a weekly review.', 25, ...cnt('weeklyReviews', 1)),
    A_('routine', 'consistency', 'Rhythm', 'Complete the same repeating task or checklist 5 times.', 30, ...cnt('routine', 5)),
    A_('notes-10', 'knowledge', 'Librarian', 'Write 10 meaningful notes (40 words or more).', 40, ...cnt('meaningful', 10), 'Librarian'),
    A_('collection', 'knowledge', 'Curator', 'Gather 5 notes in one folder.', 25, ...cnt('bestFolder', 5)),
    A_('connected', 'knowledge', 'Weaver', 'Link notes to each other 5 times with [[links]].', 30, ...cnt('links', 5)),
    A_('focus-5', 'focus', 'Warming up', 'Complete 5 focus sessions.', 25, ...cnt('focusDone', 5)),
    A_('focus-10h', 'focus', 'Deep diver', 'Accumulate 10 hours of focused time.', 60, ...cnt('focusMin', 600), 'Deep Diver'),
    A_('deep-task', 'focus', 'Steady hands', 'Complete a task you worked on across 3 or more focus sessions.', 40, ...flag('deepTask')),
    A_('comeback', 'focus', 'Back to it', 'Return to a task after an interruption.', 25, ...flag('comeback')),
    A_('first-ms', 'projects', 'Waypoint', 'Reach your first project milestone.', 25, ...cnt('milestones', 1), 'Pathfinder'),
    A_('big-project', 'projects', 'Summit', 'Complete a project with 10+ tasks or 3+ milestones.', 80, ...flag('bigDone'), 'Summiteer'),
    A_('organized', 'projects', 'Blueprint', 'Organize a project with 3+ milestones, 8+ tasks and a linked note.', 40, ...flag('organized')),
    A_('journal-10', 'growth', 'Inner voice', 'Write 10 journal entries.', 40, ...cnt('journal', 10)),
    A_('goal', 'growth', 'Wish granted', 'Complete a personal goal (an idea of kind “Personal goal” marked Done) or a personal quest.', 40, ...flag('goalDone')),
    A_('balance', 'growth', 'Both sides', 'In one week, get work done and also log a rest or joy moment.', 30, ...flag('balance')),
    A_('rest-day', 'rest', 'Recharged', 'Take a planned rest day (mark it on the Quest board).', 25, ...cnt('restDays', 1), 'Rest Keeper'),
    A_('sustainable', 'rest', 'Sustainable pace', 'Finish a week with 2–30 hours of focus and no day above 6 hours.', 40, ...flag('sustainable')),
    A_('personal', 'rest', 'Life outside work', 'Complete a personal task (Personal area or a personal category).', 20, ...flag('personalDone')),
    A_('hobby', 'rest', 'Just for joy', 'Make time for a hobby (log it on the Quest board).', 20, ...flag('hobby')),
  ];
  Q.achById = (id) => Q.ACH.find((a) => a.id === id);
  Q.unlocked = () => new Map(S.all('ach').map((a) => [a.achId, a]));

  /* ---------- titles and themes (cosmetic only — they never gate any feature) ---------- */
  Q.THEMES = [['cobalt', 'Cobalt', 1], ['forest', 'Forest', 2], ['ember', 'Ember', 3], ['plum', 'Plum', 4], ['ocean', 'Ocean', 5], ['graphite', 'Graphite', 6], ['rose', 'Rose', 7], ['gold', 'Gold', 8]];
  Q.titles = () => {
    const lv = Q.level(Q.total()).n; const un = Q.unlocked();
    return [...Q.LEVELS.slice(0, lv).map(([n]) => [n, 'Level title']), ...Q.ACH.filter((a) => a.title && un.has(a.id)).map((a) => [a.title, 'From “' + a.name + '”'])];
  };
  Q.applyTheme = () => { const c = Q.cfg(); const lv = Q.level(Q.total()).n; const th = Q.THEMES.find((t) => t[0] === c.theme && t[2] <= lv); document.documentElement.dataset.accent = th && c.enabled !== false ? th[0] : 'cobalt'; };

  /* ---------- quests ---------- */
  Q.METRICS = [
    ['manual', 'I will mark it done myself', ''], ['tasks', 'Complete tasks', 'tasks'], ['important', 'Complete important tasks (high or urgent)', 'tasks'], ['inbox', 'Organize Brain Dump items', 'items'],
    ['project', 'Complete tasks or milestones in a project', 'steps'], ['sessions', 'Complete focus sessions', 'sessions'], ['minutes', 'Accumulate focused minutes', 'minutes'],
    ['reflection', 'Write daily reflections', 'reflections'], ['notes', 'Create notes', 'notes'], ['milestones', 'Reach project milestones', 'milestones'],
    ['checklists', 'Complete checklists', 'checklists'], ['journal', 'Write journal entries', 'entries'], ['review', 'Complete the weekly review', 'reviews'], ['joy', 'Log rest or joy moments', 'moments'],
  ];
  Q.QTYPES = [['daily', 'Daily'], ['weekly', 'Weekly'], ['personal', 'Personal']];
  Q.SUGGEST = {
    daily: [['Complete one important task', 'important', 1, 15], ['Organize three Brain Dump items', 'inbox', 3, 10], ['Make progress on an active project', 'project', 1, 10], ['Complete two focus sessions', 'sessions', 2, 15], ['Write a short reflection', 'reflection', 1, 10]],
    weekly: [['Advance a project with five steps', 'project', 5, 40], ['Review pending responsibilities', 'review', 1, 30], ['Organize personal notes (create 3)', 'notes', 3, 30], ['Complete an important milestone', 'milestones', 1, 40], ['Focus for 5 hours this week', 'minutes', 300, 50]],
    personal: [['Finish a research chapter', 'manual', 1, 80], ['Organize the home office', 'manual', 1, 40], ['Develop a new teaching activity', 'manual', 1, 60], ['Learn something new', 'manual', 1, 40]],
  };
  Q.period = (type, d = U.today()) => (type === 'daily' ? d : type === 'weekly' ? U.weekStart(d) : '');
  Q.window = (q) => {
    if (q.questType === 'daily') return [q.period, U.addDays(q.period, 1)];
    if (q.questType === 'weekly') return [q.period, U.addDays(q.period, 7)];
    return [dOf(q.startedAt || q.createdAt), ''];
  };
  Q.questProgress = (q) => {
    const target = Math.max(1, Number(q.target) || 1);
    if (q.metric === 'manual') {
      const steps = q.steps || [];
      if (steps.length) { const d = steps.filter((s) => s.done).length; return { cur: d, target: steps.length, pct: Math.round((100 * d) / steps.length) }; }
      const d = q.status === 'completed' ? 1 : 0; return { cur: d, target: 1, pct: d * 100 };
    }
    const [from, to] = Q.window(q); const inW = (d) => d && d >= from && (!to || d < to); const x = Q.index();
    let cur = 0;
    switch (q.metric) {
      case 'tasks': cur = x.done.filter((e) => inW(e.date)).length; break;
      case 'important': cur = x.done.filter((e) => inW(e.date) && ['high', 'urgent'].includes(e.t.priority)).length; break;
      case 'inbox': cur = x.processed.filter((e) => inW(e.date)).length; break;
      case 'project': {
        const ids = q.projectId ? new Set([q.projectId, ...S.live('project').filter((p) => p.parentId === q.projectId).map((p) => p.id)]) : null;
        cur = x.done.filter((e) => inW(e.date) && e.t.projectId && (!ids || ids.has(e.t.projectId))).length + x.ms.filter((e) => inW(e.date) && (!ids || ids.has(e.p.id))).length; break;
      }
      case 'sessions': cur = x.sessions.filter((s) => s.kind === 'focus' && s.status === 'completed' && inW(dOf(s.start))).length; break;
      case 'minutes': cur = Math.floor(x.sessions.filter((s) => inW(dOf(s.start))).reduce((n, s) => n + Q.creditSec(s), 0) / 60); break;
      case 'reflection': cur = [...x.reflections.keys()].filter(inW).length; break;
      case 'notes': cur = x.notes.filter((e) => inW(e.date)).length; break;
      case 'milestones': cur = x.ms.filter((e) => inW(e.date)).length; break;
      case 'checklists': cur = x.runs.filter((e) => inW(e.date)).length; break;
      case 'journal': cur = x.journal.filter((e) => inW(dOf(e.j.createdAt))).length; break;
      case 'review': cur = x.weeks.filter((w) => inW(dOf(w.completedAt))).length; break;
      case 'joy': cur = x.days.filter((d) => inW(d.date)).reduce((n, d) => n + (d.joys || []).length + (d.rest && !(d.joys || []).includes('rest') ? 1 : 0), 0); break;
      default: cur = 0;
    }
    return { cur: Math.min(cur, target), target, pct: Math.min(100, Math.round((100 * cur) / target)) };
  };
  /* A quest whose period has passed without completion is simply "earlier" — never failed, never penalised. */
  Q.lapsed = (q) => q.status === 'active' && q.questType !== 'personal' && Q.window(q)[1] <= U.today();
  Q.snoozed = (q) => q.status === 'active' && q.postponedTo && q.postponedTo > U.today();
  Q.newQuest = (f) => {
    const type = f.questType || 'daily';
    const q = { id: U.uid(), type: 'quest', title: String(f.title || '').trim(), body: f.body || '', questType: type, metric: f.metric || 'manual', target: Math.max(1, Math.round(Number(f.target) || 1)), reward: Math.max(0, Math.round(Number(f.reward) || 0)), projectId: f.projectId || '', status: 'active', period: Q.period(type, f.date), repeat: !!f.repeat, series: '', steps: f.steps || [], postponedTo: '', dueDate: f.dueDate || '', startedAt: U.nowIso(), tags: [], history: [] };
    if (q.repeat) q.series = q.id;
    M.log(q, 'Quest started');
    return S.put(q);
  };
  Q.postpone = (id) => {
    const q = M.clone(S.get(id)); const td = U.today();
    if (q.questType === 'daily') q.period = U.addDays(q.period > td ? q.period : td, 1);
    else if (q.questType === 'weekly') q.period = U.addDays(q.period > U.weekStart(td) ? q.period : U.weekStart(td), 7);
    else q.postponedTo = U.addDays(td, 7);
    M.log(q, 'Postponed — no penalty'); return S.put(q);
  };
  Q.bringToday = (id) => { const q = M.clone(S.get(id)); q.period = Q.period(q.questType); q.postponedTo = ''; M.log(q, 'Moved to now'); return S.put(q); };
  Q.abandon = (id) => { const q = M.clone(S.get(id)); q.status = 'abandoned'; q.abandonedAt = U.nowIso(); q.repeat = false; M.log(q, 'Let go — earned XP is kept'); return S.put(q); };
  Q.reactivate = (id) => { const q = M.clone(S.get(id)); q.status = 'active'; delete q.abandonedAt; if (q.questType !== 'personal' && Q.window(q)[1] <= U.today()) q.period = Q.period(q.questType); M.log(q, 'Picked up again'); return S.put(q); };
  Q.completeManual = (id) => { const q = M.clone(S.get(id)); if (q.status === 'completed') return q; q.status = 'completed'; q.completedAt = U.nowIso(); M.log(q, 'Completed'); S.put(q); Q.evaluateNow(); return q; };

  /* ---------- rest & joy (stored on the day record) ---------- */
  Q.toggleJoy = (date, kind) => {
    const d = M.day(date); const joys = new Set(d.joys || []);
    if (kind === 'rest') return M.saveDay(date, { rest: !d.rest, restMarkedAt: d.rest ? '' : U.nowIso() });
    joys.has(kind) ? joys.delete(kind) : joys.add(kind);
    return M.saveDay(date, { joys: [...joys] });
  };

  /* ---------- the evaluator: computes what is owed, writes only what is missing ---------- */
  Q.awards = () => {
    const c = Q.cfg(), X = c.xp, x = Q.index(), out = [];
    const add = (key, activity, refId, xp, at, label) => { if (xp > 0 && at) out.push({ key, activity, refId, xp: Math.round(xp), at, label }); };
    for (const e of x.done) if (c.personalXp || e.t.area !== 'personal') add(e.recurring ? `task:${e.t.id}:${e.at}` : `task:${e.t.id}`, 'task', e.t.id, X[Q.size(e.t)] ?? X.simple, e.at, `Completed “${e.t.title}”`);
    for (const e of x.ms) add(`ms:${e.p.id}:${e.m.id}`, 'milestone', e.p.id, e.p.learning ? X.learning : X.milestone, e.at, `Milestone “${e.m.title}”`);
    for (const e of x.projectsDone) add(`project:${e.p.id}`, 'project', e.p.id, X.project, e.at, `Completed project “${e.p.title}”`);
    for (const n of x.meaningful) add(`note:${n.id}`, 'note', n.id, X.note, n.createdAt, `Wrote “${M.displayTitle(n)}”`);
    for (const e of x.runs) add(`clrun:${e.r.id}`, 'checklist', e.r.id, X.checklist, e.at, `Completed checklist “${e.r.title}”`);
    for (const [d, at] of x.reflections) add(`reflect:${d}`, 'reflection', 'day-' + d, X.reflection, at, `Reflection for ${U.fmtDate(d, { rel: false })}`);
    for (const w of x.weeks) add(`week:${w.week}`, 'weekly', w.id, X.weekly, w.completedAt, `Weekly review (week of ${U.fmtDate(w.week, { rel: false })})`);
    /* focus sessions: deterministic order per day, capped per day, partial for interrupted, nothing for abandoned */
    const perDay = new Map();
    for (const s of x.sessions) {
      if (s.kind !== 'focus' || !['completed', 'interrupted'].includes(s.status)) continue;
      const d = dOf(s.start); const plannedMin = (Number(s.plannedSec) || 0) / 60;
      const key = `focus:${s.id}`;
      if (S.get(Q.keyId(key))) { perDay.set(d, (perDay.get(d) || 0) + 1); continue; }
      if ((perDay.get(d) || 0) >= c.dailyFocusCap) continue;
      if (plannedMin < c.minFocusMin) continue;
      let xp = X.pomodoro;
      if (s.status === 'interrupted') { const share = Math.min(1, (Number(s.actualSec) || 0) / (Number(s.plannedSec) || 1)); xp = c.partial === 'proportional' && (Number(s.actualSec) || 0) >= 300 ? Math.max(1, Math.round(X.pomodoro * share)) : 0; }
      if (xp > 0) { perDay.set(d, (perDay.get(d) || 0) + 1); add(key, 'focus', s.id, xp, s.end || s.start, `${s.status === 'completed' ? 'Focus session' : 'Partial focus session'}${s.taskTitle ? ' · ' + s.taskTitle : ''}`); }
    }
    for (const q of x.quests) if (q.status === 'completed' && q.reward > 0) add(`quest:${q.id}`, 'quest', q.id, q.reward, q.completedAt || q.updatedAt, `Quest “${q.title}”`);
    return out;
  };

  let ready = false, running = false; Q.listeners = new Set();
  Q.evaluateNow = () => {
    if (!ready || running) return null;
    running = true;
    try {
      const c = Q.cfg(); const first = !c.started; const now = U.nowIso(); const writes = [];
      const before = Q.total();
      if (['local', 'synced'].includes(S.status.mode)) { const back = M.settlePoints(); if (back.length) Q.listeners.forEach((f) => f({ gained: [], fresh: [], newAch: [], completedQuests: [], before, after: before, returned: back })); }
      /* quests: auto-complete when the objective is met; repeating quests get their next period */
      for (const q of S.all('quest')) {
        if (q.deleted || q.status !== 'active' || q.metric === 'manual' || Q.snoozed(q)) continue;
        const p = Q.questProgress(q);
        if (p.cur >= p.target && !(q.questType !== 'personal' && q.period > U.today())) { const n = M.clone(q); n.status = 'completed'; n.completedAt = now; M.log(n, 'Completed'); writes.push(n); }
      }
      const latest = new Map();
      for (const q of S.all('quest')) if (q.series && q.questType !== 'personal') { const l = latest.get(q.series); if (!l || q.period > l.period) latest.set(q.series, q); }
      for (const [series, q] of latest) {
        const per = Q.period(q.questType); if (!q.repeat || q.deleted || q.period >= per) continue;
        const id = `q_${series}_${per}`.replace(/[^A-Za-z0-9_-]/g, '');
        if (S.get(id)) continue;
        writes.push({ ...M.clone(q), id, period: per, status: 'active', startedAt: now, createdAt: now, completedAt: '', abandonedAt: '', postponedTo: '', steps: (q.steps || []).map((s) => ({ ...s, done: false })), history: [{ at: now, text: 'Repeats from an earlier quest' }] });
      }
      /* quests completed in this pass need their reward too: apply writes first so awards() sees them */
      if (writes.length) S.tx(writes);
      const tx = [];
      for (const a of Q.awards()) { const id = Q.keyId(a.key); if (!S.get(id) && !tx.some((t) => t.id === id)) tx.push({ id, type: 'xp', key: a.key, activity: a.activity, refId: a.refId, xp: a.xp, at: a.at, label: a.label, tags: [] }); }
      const st = Q.stats(); const un = Q.unlocked(); const newAch = [];
      for (const a of Q.ACH) if (!un.has(a.id) && a.test(st)) {
        newAch.push(a);
        tx.push({ id: 'ach_' + a.id, type: 'ach', achId: a.id, unlockedAt: now, tags: [] });
        const key = `ach:${a.id}`; tx.push({ id: Q.keyId(key), type: 'xp', key, activity: 'achievement', refId: 'ach_' + a.id, xp: a.xp, at: now, label: `Achievement “${a.name}”`, tags: [] });
      }
      if (first) tx.push({ ...M.settings(), quest: { ...(M.settings().quest || {}), started: now } });
      if (tx.length) S.tx(tx);
      const gained = tx.filter((t) => t.type === 'xp');
      const after = before + gained.reduce((n, t) => n + t.xp, 0);
      const fresh = gained.filter((t) => Date.now() - new Date(t.at) < 15 * 60000);
      const ev = { first, gained, fresh, newAch, before, after, levelUp: Q.level(after).n > Q.level(before).n ? Q.level(after) : null, completedQuests: writes.filter((w) => w.type === 'quest' && w.status === 'completed') };
      if (gained.length || newAch.length || ev.completedQuests.length) Q.listeners.forEach((f) => { try { f(ev); } catch (e) { console.error(e); } });
      Q.applyTheme();
      return ev;
    } finally { running = false; }
  };
  const soon = U.debounce(() => Q.evaluateNow(), 350);
  Q.start = () => { ready = true; S.on((why) => { if ((why !== 'status' || M.spent() > Q.total()) && why !== 'caps') soon(); }); Q.evaluateNow(); };

  /* ---------- activity timeline (derived ActivityEvents: id, type, refId, at, title, meta) ---------- */
  Q.EVENT_TYPES = [['task', 'Tasks completed'], ['project', 'Projects'], ['milestone', 'Milestones'], ['focus', 'Focus sessions'], ['achievement', 'Achievements'], ['note', 'Notes created'], ['quest', 'Quests & goals'], ['level', 'Levels']];
  Q.events = ({ from = '', to = '', types = null } = {}) => {
    const x = Q.index(); const out = []; const inR = (d) => d && (!from || d >= from) && (!to || d <= to);
    const push = (type, refId, at, title, meta = '') => { const date = dOf(at); if (inR(date) && (!types || types.includes(type))) out.push({ id: `${type}:${refId}:${at}`, type, refId, at, date, title, meta }); };
    for (const e of x.done) push('task', e.t.id, e.at, e.t.title, e.t.projectId && S.get(e.t.projectId) ? M.displayTitle(S.get(e.t.projectId)) : '');
    for (const e of x.projectsDone) push('project', e.p.id, e.at, `Completed project “${e.p.title}”`);
    for (const e of x.ms) push('milestone', e.p.id, e.at, e.m.title, M.displayTitle(e.p));
    for (const s of x.sessions) if (s.kind === 'focus' && s.end) push('focus', s.id, s.end, s.taskTitle || (s.projectTitle ? 'Project: ' + s.projectTitle : 'Unassigned focus'), `${Math.round((Number(s.actualSec) || 0) / 60)} min · ${s.status}`);
    for (const a of S.all('ach')) { const d = Q.achById(a.achId); if (d) push('achievement', a.id, a.unlockedAt, d.name, d.desc); }
    for (const e of x.notes) push('note', e.n.id, e.n.createdAt, M.displayTitle(e.n));
    for (const q of x.quests) if (q.status === 'completed') push('quest', q.id, q.completedAt, q.title, M.label(Q.QTYPES, q.questType) + ' quest');
    for (const i of S.live('idea')) if (i.kind === 'goal' && i.status === 'done') push('quest', i.id, i.updatedAt, i.title, 'Personal goal');
    for (const l of Q.levelDates()) push('level', 'level-' + l.n, l.at, `Reached level ${l.n} · ${l.name}`);
    return out.sort((a, b) => (a.at < b.at ? 1 : -1));
  };

  /* ---------- focus aggregates (always from session records) ---------- */
  Q.focusSessions = () => Q.index().sessions.filter((s) => s.kind === 'focus');
  let fbt = { v: -1, m: null };
  /* focused minutes per task, cached on the store version (cheap enough for every task row) */
  Q.focusByTask = () => { if (fbt.v === S.version() && fbt.m) return fbt.m; const m = new Map(); for (const s of Q.focusSessions()) if (s.taskId) m.set(s.taskId, (m.get(s.taskId) || 0) + Q.creditSec(s) / 60); fbt = { v: S.version(), m }; return m; };
  Q.taskFocus = (taskId) => {
    const ss = Q.focusSessions().filter((s) => s.taskId === taskId);
    return { sec: ss.reduce((n, s) => n + Q.creditSec(s), 0), completed: ss.filter((s) => s.status === 'completed').length, interrupted: ss.filter((s) => s.status === 'interrupted').length, abandoned: ss.filter((s) => s.status === 'abandoned').length, sessions: ss };
  };
  Q.projectFocus = (pid) => {
    const ids = new Set([pid]); let grew = true; while (grew) { grew = false; for (const p of S.live('project')) if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) { ids.add(p.id); grew = true; } }
    const ss = Q.focusSessions().filter((s) => ids.has(Q.projectOf(s)));
    const perTask = new Map(); for (const s of ss) { const k = s.taskId || ''; perTask.set(k, (perTask.get(k) || 0) + Q.creditSec(s)); }
    return { sec: ss.reduce((n, s) => n + Q.creditSec(s), 0), completed: ss.filter((s) => s.status === 'completed').length, count: ss.length, sessions: ss, perTask };
  };
})();
