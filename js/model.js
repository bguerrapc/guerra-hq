/* Guerra HQ — business logic & validation. Pure rules over store records; no DOM. */
(() => {
  const U = HQ.util, S = HQ.store;
  class ValidationError extends Error { constructor(m) { super(m); this.name = 'ValidationError'; } }
  HQ.ValidationError = ValidationError;
  const M = (HQ.model = {});

  M.TASK_STATUS = [['inbox', 'Inbox'], ['next', 'Next'], ['in_progress', 'In progress'], ['waiting', 'Waiting'], ['completed', 'Completed'], ['cancelled', 'Cancelled'], ['archived', 'Archived']];
  M.PROJECT_STATUS = [['planning', 'Planning'], ['active', 'Active'], ['on_hold', 'On hold'], ['completed', 'Completed'], ['cancelled', 'Cancelled'], ['archived', 'Archived']];
  M.PRIORITY = [['none', 'No priority'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['urgent', 'Urgent']];
  M.PRI_RANK = { urgent: 0, high: 1, medium: 2, low: 3, none: 4 };
  M.NOTE_TYPES = [['general', 'General'], ['academic', 'Academic'], ['professional', 'Professional'], ['meeting', 'Meeting'], ['research', 'Research'], ['technical', 'Technical'], ['personal', 'Personal'], ['idea', 'Idea'], ['reference', 'Reference material'], ['reading', 'Reading'], ['tutorial', 'Tutorial'], ['procedure', 'Procedure'], ['paper', 'Paper'], ['excerpt', 'Book excerpt'], ['solution', 'Technical solution'], ['concept', 'Concept'], ['insight', 'Project insight'], ['discovery', 'Discovery']];
  M.ITEM_KINDS = [['take', 'Take'], ['return', 'Return'], ['consumable', 'Consumable'], ['action', 'Action'], ['reminder', 'Reminder']];
  M.OBJ_STATUS = [['active', 'Active'], ['paused', 'Paused'], ['achieved', 'Achieved'], ['dropped', 'Let go']];
  M.HORIZON = [['short', 'Short-term'], ['long', 'Long-term']];
  M.MOODS = [['great', 'Great'], ['good', 'Good'], ['okay', 'Okay'], ['low', 'Low'], ['rough', 'Rough']];
  M.RECUR = [['', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['yearly', 'Yearly']];
  M.CLASSIFY = [['task', 'Task'], ['project', 'Project'], ['note', 'Note'], ['idea', 'Idea'], ['reference', 'Reference'], ['waiting', 'Waiting'], ['reflection', 'Personal reflection'], ['journal', 'Journal entry'], ['archive', 'Archived information']];
  M.PERSONAL_AREAS = [['household', 'Household'], ['cleaning', 'Cleaning'], ['maintenance', 'Maintenance'], ['appointment', 'Appointments'], ['commitment', 'Personal commitments'], ['errand', 'Errands'], ['admin', 'Administrative']];
  M.REF_KINDS = [['document', 'Important document'], ['info', 'Useful information'], ['record', 'Personal record'], ['instructions', 'Instructions'], ['date', 'Important date'], ['supply', 'Household supply']];
  M.IDEA_KINDS = [['explore', 'Thing to explore'], ['try', 'Activity to try'], ['goal', 'Personal goal'], ['aspiration', 'Long-term aspiration']];
  /* What a capture can be marked as, and where it would be filed if the owner says so: [category, kind for M.classify, name of the destination, fields]. */
  M.CAPTURE = [['Task', 'task', 'Task', {}], ['Idea', 'idea', 'Idea', {}], ['Research', 'note', 'Research note', { noteType: 'research' }], ['Purchase', 'reward', 'Store item', {}], ['Personal', 'task', 'Personal commitment', { area: 'personal', category: 'commitment' }],
    ['Entertainment', 'media', 'Library item', {}], ['Learning', 'learning', 'Learning path', {}], ['Note', 'note', 'Note', {}], ['Link', 'reference', 'Reference', {}]];
  /* Daily check-in: [key, question, meaning of 1, meaning of 5]. Every answer is optional. */
  M.PULSE = [['wellbeing', 'General wellbeing', 'Poor', 'Very good'], ['energy', 'Energy', 'Very low', 'Very high'], ['focus', 'Concentration', 'Scattered', 'Sharp'], ['stress', 'Stress', 'Calm', 'Very stressed'], ['motivation', 'Motivation', 'None', 'Strong'], ['sleep', 'Sleep quality', 'Poor', 'Very good']];
  M.label = (list, v) => (list.find((x) => x[0] === v) || [, v || ''])[1];
  const keys = (l) => l.map((x) => x[0]);

  /* ---------- validation: one record at a time ---------- */
  const TYPES = ['settings', 'inbox', 'task', 'project', 'note', 'folder', 'cltpl', 'clrun', 'journal', 'event', 'day', 'idea', 'ref', 'xp', 'ach', 'quest', 'session', 'preset', 'timer', 'week', 'objective', 'money', 'goal', 'media', 'activity', 'reward', 'timelog', 'rule', 'run', 'habit', 'habitlog'];
  M.check = {}; // further rules for a type, added by life.js
  /* Records that support the app but are not things you search for or open on their own. */
  M.SYSTEM_TYPES = new Set(['settings', 'folder', 'xp', 'ach', 'timer', 'preset', 'session', 'activity', 'timelog', 'rule', 'run', 'habit', 'habitlog']);
  const isoOk = (v) => typeof v === 'string' && !isNaN(new Date(v));
  M.validate = (r) => {
    if (!TYPES.includes(r.type)) return `Unknown record type "${r.type}".`;
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(r.id)) return 'Invalid record id.';
    if (r.tags && (!Array.isArray(r.tags) || r.tags.some((t) => typeof t !== 'string'))) return 'Tags must be a list of words.';
    if (r.remindTime && !/^\d{2}:\d{2}$/.test(r.remindTime)) return 'That reminder time is not valid.';
    for (const k of ['dueDate', 'startDate', 'date', 'endDate', 'remindDate']) if (r[k] && !U.isDate(r[k])) return `“${r[k]}” is not a valid date.`;
    if (r.startDate && r.dueDate && r.startDate > r.dueDate) return 'The start date is after the deadline.';
    const needTitle = { task: 'A task needs a title.', project: 'A project needs a name.', cltpl: 'A checklist needs a name.', event: 'An appointment needs a title.', folder: 'A folder needs a name.', idea: 'An idea needs a title.', ref: 'A reference needs a title.', objective: 'An objective needs a title.' };
    if (needTitle[r.type] && !String(r.title || '').trim()) return needTitle[r.type];
    if (r.type === 'inbox' && !String(r.title || '').trim() && !String(r.body || '').trim()) return 'Write something to capture.';
    if (r.type === 'task') {
      if (!keys(M.TASK_STATUS).includes(r.status)) return 'Unknown task status.';
      if (r.priority && !keys(M.PRIORITY).includes(r.priority)) return 'Unknown priority.';
      for (const k of ['urgency', 'importance']) if (r[k] != null && !(typeof r[k] === 'number' && r[k] >= 0 && r[k] <= 100)) return 'Urgency and importance must be between 0 and 100.';
      if ((r.urgency == null) !== (r.importance == null)) return 'Give both urgency and importance, or neither.';
      if (r.parentId === r.id) return 'A task cannot be its own subtask.';
      if ((r.deps || []).includes(r.id)) return 'A task cannot depend on itself.';
      for (const k of ['estMin', 'actualMin']) if (r[k] != null && r[k] !== '' && !(Number(r[k]) >= 0)) return 'Durations must be zero or more minutes.';
    }
    if (r.type === 'project') {
      if (!keys(M.PROJECT_STATUS).includes(r.status)) return 'Unknown project status.';
      if (r.parentId === r.id) return 'A project cannot be its own subproject.';
    }
    if (r.type === 'objective' && (!keys(M.OBJ_STATUS).includes(r.status) || !keys(M.HORIZON).includes(r.horizon))) return 'An objective needs a status and a horizon.';
    if (r.type === 'folder' && r.parentId === r.id) return 'A folder cannot contain itself.';
    if (r.type === 'cltpl' || r.type === 'clrun') {
      if (!Array.isArray(r.items)) return 'Checklist items are missing.';
      if (r.items.some((i) => !i.id || !keys(M.ITEM_KINDS).includes(i.kind))) return 'Each checklist item needs a type (Take, Return, Consumable, Action or Reminder).';
      if (r.items.some((i) => !String(i.text || '').trim())) return 'A checklist item cannot be empty.';
    }
    if (r.type === 'event' && r.start && r.end && r.end < r.start) return 'The appointment ends before it starts.';
    if (r.type === 'task' && r.size && !['simple', 'medium', 'complex'].includes(r.size)) return 'Unknown task size.';
    if (r.type === 'xp') {
      if (!r.key || typeof r.key !== 'string') return 'A reward needs an idempotency key.';
      if (!Number.isInteger(r.xp) || r.xp < 0) return 'XP must be a whole number of zero or more.';
      if (!isoOk(r.at)) return 'A reward needs a valid time.';
    }
    if (r.type === 'ach' && (!r.achId || !isoOk(r.unlockedAt))) return 'An achievement needs an id and an unlock time.';
    if (r.type === 'quest') {
      if (!String(r.title || '').trim()) return 'A quest needs a title.';
      if (!['daily', 'weekly', 'personal'].includes(r.questType)) return 'Unknown quest type.';
      if (!['active', 'completed', 'abandoned'].includes(r.status)) return 'Unknown quest status.';
      if (!(Number(r.target) >= 1)) return 'A quest objective must be at least 1.';
      if (!(Number(r.reward) >= 0)) return 'A quest reward cannot be negative.';
      if (r.questType !== 'personal' && !U.isDate(r.period)) return 'A daily or weekly quest needs its day or week.';
    }
    if (r.type === 'session') {
      if (!['focus', 'short', 'long'].includes(r.kind)) return 'Unknown session type.';
      if (!['running', 'paused', 'completed', 'interrupted', 'abandoned'].includes(r.status)) return 'Unknown session status.';
      if (!isoOk(r.start)) return 'A session needs a valid start time.';
      if (r.end && (!isoOk(r.end) || r.end < r.start)) return 'A session cannot end before it starts.';
      if (!(Number(r.plannedSec) > 0) || !(Number(r.actualSec) >= 0)) return 'Session durations are not valid.';
    }
    if (r.type === 'preset') {
      if (!String(r.title || '').trim()) return 'A preset needs a name.';
      const n = (k, lo, hi) => Number.isFinite(Number(r[k])) && Number(r[k]) >= lo && Number(r[k]) <= hi;
      if (!n('focusMin', 1, 240)) return 'Focus must be between 1 and 240 minutes.';
      if (!n('shortMin', 1, 120) || !n('longMin', 1, 180)) return 'Breaks must be between 1 and 180 minutes.';
      if (!n('longEvery', 1, 12)) return 'Sessions before a long break must be between 1 and 12.';
      if (!n('prepSec', 0, 600) || !n('transitionSec', 0, 600)) return 'Preparation and transition must be 0 to 600 seconds.';
    }
    if (r.type === 'day' && r.pulse != null) {
      if (typeof r.pulse !== 'object' || Array.isArray(r.pulse)) return 'That check-in is not valid.';
      for (const [k, l] of M.PULSE) if (r.pulse[k] != null && !(Number.isInteger(r.pulse[k]) && r.pulse[k] >= 1 && r.pulse[k] <= 5)) return `${l} must be between 1 and 5.`;
      const n = (k, hi) => r.pulse[k] == null || (typeof r.pulse[k] === 'number' && r.pulse[k] >= 0 && r.pulse[k] <= hi);
      if (!n('sleepH', 24)) return 'Hours of sleep must be between 0 and 24.';
      if (!n('moveMin', 1440)) return 'Minutes of movement must be between 0 and 1440.';
    }
    if (r.type === 'week' && !U.isDate(r.week)) return 'A weekly review needs its week.';
    if (r.type === 'week' && r.alloc && Object.values(r.alloc).some((n) => !(Number(n) >= 0 && Number(n) <= 10080))) return 'That weekly allocation is not valid.';
    if (r.type === 'day' && r.plan && !(Array.isArray(r.plan.blocks) && r.plan.blocks.every((b) => b.start && b.end && b.end > b.start))) return 'That day plan is not valid.';
    return M.check[r.type] ? M.check[r.type](r) : null;
  };

  /* ---------- generic ---------- */
  const base = (type, f = {}) => ({ id: U.uid(), type, title: '', tags: [], archived: false, deleted: false, createdAt: U.nowIso(), ...f });
  M.log = (r, text) => { r.history = [...(r.history || []), { at: U.nowIso(), text }].slice(-200); return r; };
  M.clone = (r) => structuredClone(r);
  M.trash = (id) => { const r = S.get(id); if (r) S.put({ ...M.clone(r), deleted: true, deletedAt: U.nowIso() }); };
  M.restore = (id) => { const r = S.get(id); if (r) { const c = M.clone(r); c.deleted = false; delete c.deletedAt; S.put(c); } };
  M.setArchived = (id, v) => {
    const r = M.clone(S.get(id)); r.archived = v;
    if (r.type === 'task' && v && r.status !== 'archived') { r.prevStatus = r.status; r.status = 'archived'; }
    if (r.type === 'task' && !v && r.status === 'archived') r.status = r.prevStatus || 'next';
    if (r.type === 'project' && v && r.status !== 'archived') { r.prevStatus = r.status; r.status = 'archived'; }
    if (r.type === 'project' && !v && r.status === 'archived') r.status = r.prevStatus || 'active';
    M.log(r, v ? 'Archived' : 'Restored from archive');
    S.put(r);
  };
  M.isArchived = (r) => !!r.archived || r.status === 'archived';
  M.displayTitle = (r) => {
    if (!r) return 'Missing item';
    if (r.type === 'journal') return r.title || `Journal · ${U.fmtDate(r.date, { rel: false })}`;
    if (r.type === 'day') return `Plan · ${U.fmtDate(r.date, { rel: false })}`;
    if (r.type === 'clrun') return r.title || 'Checklist';
    return String(r.title || '').trim() || (r.type === 'note' ? 'Untitled note' : U.clip(U.htmlToText(r.body), 60) || 'Untitled');
  };
  M.typeLabel = { objective: 'Objective', event: 'Appointment', quest: 'Quest', week: 'Weekly review', session: 'Focus session', inbox: 'Brain Dump', task: 'Task', project: 'Project', note: 'Note', folder: 'Folder', cltpl: 'Checklist template', clrun: 'Checklist run', journal: 'Journal', event: 'Appointment', idea: 'Idea', ref: 'Reference', day: 'Daily plan', money: 'Money', goal: 'Savings goal', media: 'Library item', activity: 'Activity', reward: 'Reward', timelog: 'Recorded time', rule: 'Automation', run: 'Automation history', habit: 'Habit', habitlog: 'Habit month' };

  /* ---------- settings ---------- */
  M.settings = () => S.get('settings') || { id: 'settings', type: 'settings', name: '', recentSearches: [], journalHash: '', sidebar: true };
  M.saveSettings = (patch) => S.put({ ...M.settings(), ...patch });

  /* ---------- inbox ---------- */
  M.capture = (text, extra = {}) => {
    const t = String(text || '').trim();
    if (!t) throw new ValidationError('Write something to capture.');
    const lines = t.split('\n'); const title = lines[0].slice(0, 200); const body = lines.slice(1).join('\n').trim() || (lines[0].length > 200 ? lines[0].slice(200) : '');
    const tags = [...new Set((t.match(/(^|\s)#([\p{L}\p{N}_-]+)/gu) || []).map((x) => x.trim().slice(1)))];
    return S.put(base('inbox', { title, body, tags, links: [], attachments: [], priority: 'none', category: '', ...extra, links: M.urls(t).map((url) => ({ url, title: '' })) }));
  };
  M.urls = (text) => [...new Set((String(text || '').match(/\bhttps?:\/\/[^\s<>"]+/gi) || []).map((u) => u.replace(/[.,;:!?'\]]+$/, '').replace(/\)+$/, (x) => (u.includes('(') ? x : ''))))].filter(U.safeUrl);
  M.captureCategories = () => { const out = M.CAPTURE.map((c) => c[0]), seen = new Set(out.map(U.norm)); for (const c of [...(M.settings().captureCats || []), ...M.allCategories('inbox')]) if (!seen.has(U.norm(c))) { seen.add(U.norm(c)); out.push(c); } return out; };
  M.addCaptureCategory = (name) => {
    const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 30); if (!n) throw new ValidationError('Give the category a name.');
    const had = M.captureCategories().find((c) => U.norm(c) === U.norm(n)); if (had) return had;
    M.saveSettings({ captureCats: [...(M.settings().captureCats || []), n] }); return n;
  };
  /* Where an item would go: by its category, or else by its words when assistance is on. Only a proposal. */
  M.destination = (r) => {
    const c = M.CAPTURE.find((x) => U.norm(x[0]) === U.norm(r.category)); if (c) return { kind: c[1], label: c[2], fields: c[3] };
    if (r.category || !HQ.ext || HQ.ext.mode() === 'off' || !String(r.title || '').trim()) return null;
    const k = HQ.brain.sort(r).kind; return k === 'archive' ? null : { kind: k, label: M.label(M.CLASSIFY, k), fields: {} };
  };
  M.file = (id) => { const d = M.destination(S.get(id) || {}); if (!d) throw new ValidationError('Choose what this item is.'); return M.classify(id, d.kind, { fields: d.fields }); };
  /* Something already stored with the same title or the same web address. The journal is never looked at. */
  M.similar = (text, exceptId = '') => {
    const clean = (s) => U.norm(s).replace(/(^|\s)#[\p{L}\p{N}_-]+/gu, ' ').replace(/[\s.!?…]+/g, ' ').trim();
    const [first, ...rest] = String(text || '').trim().split('\n'); const t = clean(first), body = clean(rest.join(' ')), urls = new Set(M.urls(text)); if (t.length < 4) return null;
    for (const type of ['inbox', 'task', 'idea', 'ref', 'note', 'project']) for (const r of S.live(type)) {
      if (r.id === exceptId || M.isArchived(r) || (type === 'inbox' && r.processed) || (type === 'task' && !M.isOpen(r))) continue;
      if (urls.size && (r.links || []).some((l) => urls.has(l.url))) return r;
      if (clean(r.title) !== t) continue;
      const b = body && clean(r.html ? U.htmlToText(r.html) : r.body); if (!b || b === body) return r;
    }
    return null;
  };
  M.inboxOpen = () => S.live('inbox').filter((r) => !r.processed && !r.archived);

  /* Classification keeps every word, tag, link and attachment of the original item. */
  M.classify = (id, kind, opts = {}) => {
    const src = S.get(id); if (!src) throw new ValidationError('That item no longer exists.');
    const shared = { title: src.title || U.clip(src.body, 80), tags: [...(src.tags || [])], links: [...(src.links || [])], attachments: [...(src.attachments || [])], category: ['task', 'idea', 'note', 'link'].includes(U.norm(src.category)) ? '' : src.category || '', fromInbox: src.id };
    let out = null; const now = U.nowIso();
    const txt = src.body || '';
    if (kind === 'task' || kind === 'waiting') out = M.newTask({ ...shared, body: txt, priority: src.priority || 'none', status: kind === 'waiting' ? 'waiting' : 'next', waitingSince: kind === 'waiting' ? U.today() : '', projectId: opts.projectId || '' }, { save: false });
    else if (kind === 'project') out = M.newProject({ ...shared, body: txt, priority: src.priority || 'none' }, { save: false });
    else if (kind === 'note') out = base('note', { ...shared, html: textToHtml(txt), noteType: 'general', folderId: '', projectIds: [], favorite: false });
    else if (kind === 'idea') out = base('idea', { ...shared, body: txt, kind: 'explore', status: 'open' });
    else if (kind === 'media') out = base('media', { ...shared, body: txt, category: 'Other', status: 'planned', genres: '', rating: null, notes: '', fields: {}, projectIds: [], collections: [], favorite: false, startedAt: '', doneAt: '' });
    else if (kind === 'reward') out = base('reward', { ...shared, body: txt, kind: 'purchase', category: 'Other', cents: null, points: null, url: (shared.links[0] || {}).url || '', links: shared.links.slice(1), priority: ['low', 'high'].includes(src.priority) ? src.priority : 'medium', notes: '', state: 'wanted', round: 1, unlock: 'points', special: null });
    else if (kind === 'learning') out = M.newProject({ ...shared, body: txt, category: '', focusCat: 'Personal', learning: { category: 'Other interests', current: null, target: null, pct: null, assessments: [] } }, { save: false });
    else if (kind === 'reference') out = base('ref', { ...shared, body: txt, kind: 'info', date: '' });
    else if (kind === 'reflection' || kind === 'journal') out = base('journal', { title: src.title || '', html: textToHtml(txt), date: U.today(), mood: '', tags: shared.tags, attachments: shared.attachments, kind: kind === 'reflection' ? 'reflection' : 'entry', fromInbox: src.id });
    else if (kind === 'archive') { const c = M.clone(src); c.archived = true; c.archivedAs = 'information'; S.put(c); return c; }
    else throw new ValidationError('Choose what this item is.');
    Object.assign(out, opts.fields || {});
    if (!out.title && out.type !== 'journal' && out.type !== 'note') out.title = 'Untitled';
    M.log(out, 'Created from Brain Dump');
    const done = M.clone(src); done.processed = true; done.processedAt = now; done.convertedTo = { type: out.type, id: out.id };
    S.tx([out, done]);
    return out;
  };
  M.unclassify = (inboxId) => { const r = S.get(inboxId); if (!r) return; const c = M.clone(r); c.processed = false; delete c.convertedTo; S.put(c); };
  const textToHtml = (t) => (t ? t.split(/\n{2,}/).map((p) => `<p>${U.esc(p).replace(/\n/g, '<br>')}</p>`).join('') : '');
  M.textToHtml = textToHtml;

  /* ---------- tasks ---------- */
  M.newTask = (f = {}, { save = true } = {}) => {
    const t = base('task', { body: '', status: 'next', priority: 'none', startDate: '', dueDate: '', estMin: '', actualMin: '', category: '', projectId: '', parentId: '', deps: [], attachments: [], links: [], notes: '', recur: null, completions: [], order: Date.now(), history: [], area: '', objectiveId: '', urgency: null, importance: null, ...f });
    t.title = String(t.title || '').trim();
    if (!t.history.length) M.log(t, 'Created');
    return save ? S.put(t) : t;
  };
  M.tasks = (filter = {}) => S.live('task').filter((t) => (filter.archived ? true : t.status !== 'archived' && !t.archived));
  M.isOpen = (t) => !['completed', 'cancelled', 'archived'].includes(t.status);
  M.isDone = (t) => t.status === 'completed';
  M.subtasks = (id) => S.live('task').filter((t) => t.parentId === id).sort((a, b) => (a.order || 0) - (b.order || 0));
  M.blockers = (t) => (t.deps || []).map(S.get).filter((d) => d && !d.deleted && M.isOpen(d));
  M.isOverdue = (t) => M.isOpen(t) && t.dueDate && t.dueDate < U.today();
  M.toggleTask = (id) => {
    const t = M.clone(S.get(id)); if (!t) return null;
    if (M.isOpen(t)) {
      if (t.recur && t.recur.freq) {
        const from = t.dueDate || t.startDate || U.today();
        const nxt = M.nextDate(from, t.recur);
        t.completions = [...(t.completions || []), { at: U.nowIso(), due: t.dueDate || '' }];
        const shift = U.diffDays(from, nxt); if (t.dueDate) t.dueDate = nxt; if (t.startDate) t.startDate = U.addDays(t.startDate, shift);
        if (!t.dueDate && !t.startDate) t.startDate = nxt;
        if (t.remindDate) { t.remindDate = U.addDays(t.remindDate, shift); t.remindDone = false; }
        M.log(t, `Completed; next on ${U.fmtDate(t.dueDate || t.startDate, { rel: false })}`);
        S.put(t); return { recurring: true, next: t.dueDate || t.startDate, task: t };
      }
      t.prevStatus = t.status; t.status = 'completed'; t.completedAt = U.nowIso();
      t.completions = [...(t.completions || []), { at: t.completedAt }];
      M.log(t, 'Completed');
    } else {
      t.status = t.prevStatus && M.isOpen({ status: t.prevStatus }) ? t.prevStatus : 'next'; delete t.completedAt;
      M.log(t, 'Reopened');
    }
    S.put(t); return { recurring: false, task: t };
  };
  M.setStatus = (id, status) => {
    const t = M.clone(S.get(id)); if (t.status === status) return t;
    if (status === 'completed' && M.isOpen(t)) { t.completedAt = U.nowIso(); t.completions = [...(t.completions || []), { at: t.completedAt }]; }
    if (status !== 'completed') delete t.completedAt;
    if (status === 'waiting' && !t.waitingSince) t.waitingSince = U.today();
    t.prevStatus = t.status; t.status = status;
    if (status === 'archived') t.archived = true; else if (t.archived) t.archived = false;
    M.log(t, `Status: ${M.label(M.TASK_STATUS, status)}`);
    return S.put(t);
  };
  M.nextDate = (from, rec) => {
    const n = Math.max(1, Number(rec.interval) || 1);
    if (rec.freq === 'daily') return U.addDays(from, n);
    if (rec.freq === 'weekly') return U.addDays(from, 7 * n);
    if (rec.freq === 'monthly') return U.addMonths(from, n);
    if (rec.freq === 'yearly') return U.addMonths(from, 12 * n);
    return from;
  };
  /* Would making `parentId` the parent of `id` create a loop? */
  M.wouldCycle = (id, parentId, field = 'parentId') => { let p = parentId, guard = 0; while (p && guard++ < 500) { if (p === id) return true; p = (S.get(p) || {})[field]; } return false; };
  M.depCycle = (id, depId) => { const seen = new Set(); const walk = (x) => { if (x === id) return true; if (seen.has(x)) return false; seen.add(x); return ((S.get(x) || {}).deps || []).some(walk); }; return walk(depId); };
  M.moveTask = (id, projectId) => {
    const t = M.clone(S.get(id)); const from = t.projectId;
    t.projectId = projectId || '';
    M.log(t, projectId ? `Moved to project “${M.displayTitle(S.get(projectId))}”` : 'Removed from project');
    const kids = []; const walk = (pid) => M.subtasks(pid).forEach((k) => { if (k.projectId === from) { const c = M.clone(k); c.projectId = t.projectId; kids.push(c); } walk(k.id); });
    walk(id);
    S.tx([t, ...kids]);
  };
  M.taskSort = (a, b) => {
    const da = a.dueDate || '9999', db_ = b.dueDate || '9999';
    if (da !== db_) return da < db_ ? -1 : 1;
    const pa = M.PRI_RANK[a.priority || 'none'], pb = M.PRI_RANK[b.priority || 'none'];
    if (pa !== pb) return pa - pb;
    return (a.order || 0) - (b.order || 0);
  };
  M.todayTasks = () => {
    const td = U.today(), plan = M.day(td);
    return M.tasks().filter((t) => M.isOpen(t) && ((t.dueDate && t.dueDate <= td) || (t.startDate && t.startDate <= td && !t.dueDate) || (plan.priorities || []).includes(t.id) || (plan.planned || []).includes(t.id))).sort(M.taskSort);
  };

  /* ---------- projects ---------- */
  M.newProject = (f = {}, { save = true } = {}) => {
    const p = base('project', { body: '', objectives: '', status: 'active', startDate: U.today(), dueDate: '', priority: 'none', parentId: '', milestones: [], links: [], attachments: [], category: '', objectiveId: '', history: [], ...f });
    p.title = String(p.title || '').trim();
    if (!p.history.length) M.log(p, 'Project created');
    return save ? S.put(p) : p;
  };
  M.projects = (all = false) => S.live('project').filter((p) => all || !M.isArchived(p));
  M.projectTasks = (pid, deep = false) => {
    const ids = new Set([pid]);
    if (deep) { let grew = true; while (grew) { grew = false; for (const p of S.live('project')) if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) { ids.add(p.id); grew = true; } } }
    return S.live('task').filter((t) => ids.has(t.projectId));
  };
  M.progress = (pid) => {
    const ts = M.projectTasks(pid, true).filter((t) => t.status !== 'cancelled' && !t.archived);
    const done = ts.filter(M.isDone).length;
    return { done, total: ts.length, pct: ts.length ? Math.round((100 * done) / ts.length) : 0 };
  };
  M.nextAction = (pid) => M.projectTasks(pid).filter((t) => M.isOpen(t) && t.status !== 'waiting' && !M.blockers(t).length && !t.archived)
    .sort((a, b) => (a.status === 'in_progress' ? -1 : 0) - (b.status === 'in_progress' ? -1 : 0) || M.taskSort(a, b))[0] || null;
  M.projectNotes = (pid) => S.live('note').filter((n) => (n.projectIds || []).includes(pid));

  /* ---------- objectives ---------- */
  M.newObjective = (f = {}, { save = true } = {}) => { const o = base('objective', { body: '', horizon: 'short', status: 'active', dueDate: '', order: Date.now(), history: [], ...f }); o.title = String(o.title || '').trim(); M.log(o, 'Objective created'); return save ? S.put(o) : o; };
  M.objectives = (all = false) => S.live('objective').filter((o) => all || (!o.archived && o.status === 'active')).sort((a, b) => (a.order || 0) - (b.order || 0));
  /* A task serves the objective it names, or else the one its project serves. */
  M.objectiveIdOf = (t) => { const ok = (id) => { const o = id && S.get(id); return o && o.type === 'objective' && !o.deleted ? id : ''; }; const p = t.projectId && S.get(t.projectId); return ok(t.objectiveId) || (p && !p.deleted ? ok(p.objectiveId) : ''); };
  M.objectiveTasks = (id) => S.live('task').filter((t) => M.objectiveIdOf(t) === id && !t.archived);
  M.objectiveProgress = (id) => { const ts = M.objectiveTasks(id).filter((t) => t.status !== 'cancelled'); const done = ts.filter(M.isDone).length; return { done, total: ts.length, pct: ts.length ? Math.round((100 * done) / ts.length) : 0 }; };

  /* ---------- priority space: two numbers from 0 to 100; the quadrant is only a reading of them and is never stored ---------- */
  M.placed = (t) => t.urgency != null && t.importance != null;
  M.QUADRANTS = { do: 'Do now', plan: 'Make time for', handle: 'Handle or delegate', later: 'Later, or never' };
  M.quadrant = (u, i) => (i >= 50 ? (u >= 50 ? 'do' : 'plan') : u >= 50 ? 'handle' : 'later');
  const unit = (n) => Math.round(Math.max(0, Math.min(100, Number(n))) * 10) / 10;
  M.place = (id, u, i) => {
    const t = M.clone(S.get(id)); const nu = u == null ? null : unit(u), ni = i == null ? null : unit(i);
    if (Number.isNaN(nu) || Number.isNaN(ni)) throw new ValidationError('Urgency and importance must be numbers from 0 to 100.');
    if (t.urgency === nu && t.importance === ni) return t;
    t.urgency = nu; t.importance = ni; M.log(t, nu == null ? 'Taken off the priority board' : `Priority board: urgency ${nu}, importance ${ni}`);
    return S.put(t);
  };

  /* ---------- notes & folders ---------- */
  M.newNote = (f = {}) => S.put(base('note', { html: '', noteType: 'general', folderId: '', projectIds: [], favorite: false, category: '', attachments: [], ...f }));
  M.folderPath = (fid) => { const out = []; let f = S.get(fid), g = 0; while (f && g++ < 50) { out.unshift(f.title); f = S.get(f.parentId); } return out; };
  M.noteLinks = (n) => [...String(n.html || '').matchAll(/data-note="([a-z0-9]+)"/gi)].map((m) => m[1]);
  M.backlinks = (id) => S.live('note').filter((n) => n.id !== id && M.noteLinks(n).includes(id));
  M.relatedNotes = (n) => {
    const tags = new Set(n.tags || []), out = new Map();
    for (const id of M.noteLinks(n)) { const x = S.get(id); if (x && !x.deleted) out.set(id, { note: x, why: 'Linked from this note' }); }
    for (const x of M.backlinks(n.id)) out.set(x.id, { note: x, why: 'Links here' });
    for (const x of S.live('note')) {
      if (x.id === n.id || out.has(x.id)) continue;
      const shared = (x.tags || []).filter((t) => tags.has(t));
      const urls = new Set((n.links || []).map((l) => l.url)); if ((x.links || []).some((l) => urls.has(l.url))) { out.set(x.id, { note: x, why: 'Same source' }); continue; }
      const sameProj = (x.projectIds || []).some((p) => (n.projectIds || []).includes(p));
      if (shared.length) out.set(x.id, { note: x, why: 'Shares #' + shared.slice(0, 2).join(' #') });
      else if (sameProj) out.set(x.id, { note: x, why: 'Same project' });
    }
    return [...out.values()].slice(0, 12);
  };

  /* ---------- checklists ---------- */
  M.newTemplate = (f = {}) => S.put(base('cltpl', { body: '', category: '', context: { location: '', activity: '', weekdays: [], projectId: '', situation: '' }, instructions: '', groups: [], items: [], ...f }));
  /* Activation deep-copies the template: nothing done in a run can reach the template. */
  M.activate = (tplId, extra = {}) => {
    const t = S.get(tplId); if (!t) throw new ValidationError('That template no longer exists.');
    const idmap = {};
    const groups = (t.groups || []).map((g) => { const n = { ...g, id: U.uid() }; idmap[g.id] = n.id; return n; });
    const items = (t.items || []).map((i) => ({ id: U.uid(), fromItem: i.id, text: i.text, kind: i.kind, groupId: idmap[i.groupId] || '', note: i.note || '', checked: false, temp: false, returned: false }));
    const r = base('clrun', { title: t.title, templateId: t.id, templateTitle: t.title, instructions: t.instructions || '', groups, items, notes: '', status: 'open', startedAt: U.nowIso(), completedAt: '', context: structuredClone(t.context || {}), tags: [...(t.tags || [])], history: [], ...extra });
    M.log(r, 'Started from template');
    return S.put(r);
  };
  M.runProgress = (r) => { const n = r.items.length, d = r.items.filter((i) => i.checked).length; return { n, d, pct: n ? Math.round((100 * d) / n) : 0 }; };
  M.suggestTemplates = (date = U.today()) => {
    const wd = U.parseD(date).getDay();
    return S.live('cltpl').filter((t) => !t.archived && (t.context?.weekdays || []).map(Number).includes(wd));
  };

  /* ---------- daily plan ---------- */
  M.day = (date) => S.get('day-' + date) || { id: 'day-' + date, type: 'day', date, intention: '', reflection: '', priorities: [], review: {}, tags: [] };
  M.saveDay = (date, patch) => S.put({ ...M.clone(M.day(date)), ...patch });

  /* ---------- Pulse: how a day felt. Kept inside that day's record; an answer that is taken back leaves nothing behind. ---------- */
  M.pulse = (date) => { const d = S.get('day-' + date); return (d && !d.deleted && d.pulse) || {}; };
  M.savePulse = (date, patch) => {
    if (!U.isDate(date) || date > U.today()) throw new ValidationError('A check-in is for today or a day that has passed.');
    const p = { ...M.pulse(date), ...patch, at: U.nowIso() };
    for (const k of Object.keys(p)) if (p[k] == null || p[k] === '') delete p[k];
    return M.saveDay(date, { pulse: Object.keys(p).length > 1 ? p : null });
  };
  M.pulseDays = () => S.live('day').filter((d) => d.pulse).sort(U.byKey('date'));
  M.pulseWeeks = () => {
    const by = new Map(); for (const d of M.pulseDays()) { const w = U.weekStart(d.date); if (!by.has(w)) by.set(w, []); by.get(w).push(d.pulse); }
    const mean = (xs, k) => { const v = xs.map((p) => p[k]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    return [...by.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([week, xs]) => ({ week, n: xs.length, avg: Object.fromEntries([...M.PULSE.map((m) => m[0]), 'sleepH'].map((k) => [k, mean(xs, k)])) }));
  };
  /* Suggestions for an energy level. They read tasks and never change one. */
  M.energyAdvice = (level) => {
    if (!level) return null;
    const open = M.tasks().filter((t) => M.isOpen(t) && t.status !== 'waiting' && !M.blockers(t).length && !(t.startDate && t.startDate > U.today())).sort(M.taskSort);
    const size = HQ.quest.size, soon = (t) => t.dueDate && t.dueDate <= U.today(), big = (t) => size(t) === 'complex' || t.importance >= 50 || M.PRI_RANK[t.priority || 'none'] <= 1;
    const [label, text, pick] = level === 1 ? ['Very low energy', 'Keep to what truly cannot wait, and leave room to recover.', (t) => soon(t) || t.priority === 'urgent']
      : level === 2 ? ['Low energy', 'Light administrative work or simple reading suits a day like this.', (t) => size(t) === 'simple' && !big(t)]
      : level === 3 ? ['Normal energy', 'A good day for regular work and research.', (t) => size(t) !== 'complex']
      : ['High energy', 'A good moment for complex projects and demanding work.', big];
    return { label, text, tasks: open.filter(pick).slice(0, 4) };
  };

  /* ---------- gentle reminders (optional, in-app only) ---------- */
  const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  M.REMIND_BEFORE = [['', 'No reminder'], ['0', 'At start time'], ['10', '10 minutes before'], ['30', '30 minutes before'], ['60', '1 hour before'], ['1440', '1 day before']];
  /* Every reminder for today: { key, kind, rec, at (Date), due (bool) } — due ones first. */
  M.reminders = (now = new Date()) => {
    const td = U.dstr(now), out = [];
    for (const t of M.tasks()) {
      if (!M.isOpen(t) || !t.remindDate || t.remindDone || !M.noticeOn('task')) continue;
      const at = new Date(U.parseD(t.remindDate)); const [h, m] = (t.remindTime || '09:00').split(':').map(Number); at.setHours(h, m, 0, 0);
      if (t.remindDate <= td) out.push({ key: 't:' + t.id + ':' + t.remindDate + t.remindTime, kind: 'task', rec: t, at, due: at <= now });
    }
    const cal = HQ.views && HQ.views.calendar;
    if (cal && M.noticeOn('event')) for (const e of S.live('event')) {
      if (e.remindMin === '' || e.remindMin == null || e.allDay || !e.start) continue;
      for (const d of [td, U.addDays(td, 1)]) {
        if (!cal.occursOn(e, d) || (e.remDismissed || []).includes(d)) continue;
        const start = new Date(U.parseD(d)); const [h, m] = e.start.split(':').map(Number); start.setHours(h, m, 0, 0);
        const at = new Date(start - Number(e.remindMin) * 60000);
        if ((U.dstr(at) === td || at <= now) && start > new Date(now - 3 * 3600e3)) out.push({ key: 'e:' + e.id + ':' + d, kind: 'event', rec: e, date: d, at, start, due: at <= now });
      }
    }
    out.push(...M.lifeReminders(now, td));
    return out.sort((a, b) => (b.due - a.due) || (a.at - b.at));
  };
  M.dismissReminder = (r) => {
    if (r.kind === 'task') { const t = M.clone(S.get(r.rec.id)); t.remindDone = true; S.put(t); }
    else if (r.kind !== 'event') M.seeReminder(r.key);
    else { const e = M.clone(S.get(r.rec.id)); e.remDismissed = [...(e.remDismissed || []), r.date].slice(-60); S.put(e); }
  };
  M.snoozeReminder = (r, min = 60) => {
    const at = new Date(Date.now() + min * 60000);
    if (r.kind === 'task') { const t = M.clone(S.get(r.rec.id)); t.remindDate = U.dstr(at); t.remindTime = hm(at); t.remindDone = false; S.put(t); }
  };
  M.hm = hm;

  /* ---------- workload (awareness, not pressure) ---------- */
  M.workload = () => {
    const td = U.today(), wk = U.addDays(td, 7);
    const open = M.tasks().filter(M.isOpen);
    const due7 = open.filter((t) => t.dueDate && t.dueDate >= td && t.dueDate <= wk).length;
    const today = M.todayTasks().length;
    const events = S.live('event').filter((e) => e.date === td).length;
    const load = today + events;
    const level = load <= 3 ? ['light', 'A light day'] : load <= 7 ? ['steady', 'A steady day'] : ['full', 'A full day — be kind to yourself'];
    return { open: open.length, overdue: open.filter(M.isOverdue).length, due7, today, events, level, activeProjects: M.projects().filter((p) => p.status === 'active').length, inbox: M.inboxOpen().length };
  };

  /* ---------- search ---------- */
  M.recordText = (r) => {
    const parts = [r.title, r.body, r.notes, r.objectives, r.instructions, r.category, r.kind, r.location, r.waitingOn, r.genres, r.fields && Object.values(r.fields).join(' '), r.special && Object.values(r.special).join(' '), r.learning && r.learning.category, (r.tags || []).join(' ')];
    if (r.html) parts.push(U.htmlToText(r.html));
    if (r.items) parts.push(r.items.map((i) => i.text + ' ' + (i.note || '')).join(' '));
    if (r.milestones) parts.push(r.milestones.map((m) => [m.title, m.body, m.notes].filter(Boolean).join(' ')).join(' '));
    if (r.attachments) parts.push(r.attachments.map((a) => a.name).join(' '));
    if (r.links) parts.push(r.links.map((l) => (l.title || '') + ' ' + (l.url || '')).join(' '));
    if (r.type === 'note') { const nm = (ids) => (ids || []).map((id) => S.get(id)).filter((x) => x && !x.deleted).map((x) => x.title).join(' '); parts.push((r.collections || []).join(' '), nm(r.projectIds), nm(r.taskIds), nm(r.refIds), r.source && Object.values(r.source).join(' ')); }
    if (r.answers) parts.push(Object.values(r.answers).join(' '));
    if (r.review) parts.push(Object.values(r.review).join(' '));
    if (r.intention) parts.push(r.intention, r.reflection);
    return parts.filter(Boolean).join('\n');
  };
  M.where = (r) => {
    const p = (id) => { const x = S.get(id); return x ? M.displayTitle(x) : ''; };
    const arch = M.isArchived(r) ? ' (archived)' : '';
    switch (r.type) {
      case 'inbox': return (r.processed ? 'Brain Dump · processed' : r.archived ? 'Archive' : 'Brain Dump');
      case 'task': return 'Tasks' + (r.projectId ? ' › ' + p(r.projectId) : '') + (r.parentId ? ' › ' + p(r.parentId) : '') + arch;
      case 'project': return (r.learning ? 'Projects › Learning' : 'Projects') + (r.parentId ? ' › ' + p(r.parentId) : '') + arch;
      case 'note': return 'Notes' + (r.folderId ? ' › ' + M.folderPath(r.folderId).join(' › ') : '') + arch;
      case 'cltpl': return 'Checklists › Templates' + arch;
      case 'clrun': return 'Checklists › Runs' + arch;
      case 'journal': return 'Journal';
      case 'event': return 'Calendar';
      case 'idea': return 'Personal › Ideas & plans' + arch;
      case 'ref': return (r.kind === 'supply' ? 'Personal › Household › Supplies' : 'Personal › References') + arch;
      case 'money': return r.plan ? 'Finance › Planned' : 'Finance'; case 'goal': return 'Finance › Goals';
      case 'media': return `Library › ${r.category}` + arch; case 'reward': return 'Quest board › Store' + arch;
      case 'day': return 'Focus › Daily plan';
      case 'quest': return 'Quest board › ' + ({ daily: 'Daily', weekly: 'Weekly', personal: 'Personal' }[r.questType] || '') + ' quest';
      case 'week': return 'Weekly review';
      default: return M.typeLabel[r.type] || r.type;
    }
  };
  M.search = (q, o = {}) => {
    const terms = U.norm(q).split(/\s+/).filter(Boolean);
    const tagF = o.tag ? U.norm(o.tag) : '';
    if (!terms.length && !tagF) return [];
    const out = [];
    for (const r of S.all()) {
      if (M.SYSTEM_TYPES.has(r.type)) continue;
      if (r.deleted && !o.trash) continue;
      if (r.type === 'journal' && !o.journal) continue;
      if (o.archived === false && M.isArchived(r)) continue;
      if (o.types && o.types.length && !o.types.includes(r.type)) continue;
      const d = (r.date || r.dueDate || r.createdAt || '').slice(0, 10);
      if (o.from && d < o.from) continue; if (o.to && d > o.to) continue;
      if (tagF && !(r.tags || []).some((t) => U.norm(t) === tagF)) continue;
      if (o.category && U.norm(r.category) !== U.norm(o.category)) continue;
      const title = U.norm(M.displayTitle(r)), text = U.norm(M.recordText(r));
      if (!terms.every((t) => text.includes(t) || title.includes(t))) continue;
      let score = 0; for (const t of terms) { if (title.includes(t)) score += 5; if (title.startsWith(t)) score += 3; }
      score += r.updatedAt ? Math.max(0, 2 - (Date.now() - new Date(r.updatedAt)) / 864e6) : 0;
      out.push({ r, score, snippet: snippet(M.recordText(r), terms) });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, o.limit || 200);
  };
  function snippet(text, terms) {
    const flat = text.replace(/\s+/g, ' '); const n = U.norm(flat);
    let i = -1; for (const t of terms) { i = n.indexOf(t); if (i >= 0) break; }
    if (i < 0) return U.clip(flat, 120);
    const s = Math.max(0, i - 50); return (s ? '…' : '') + U.clip(flat.slice(s), 140);
  }
  M.allTags = () => { const m = new Map(); for (const r of S.all()) if (!r.deleted && r.type !== 'journal' && !M.SYSTEM_TYPES.has(r.type)) for (const t of r.tags || []) m.set(t, (m.get(t) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  M.allCategories = (type) => [...new Set(S.live(type).map((r) => r.category).filter(Boolean))].sort();
})();
