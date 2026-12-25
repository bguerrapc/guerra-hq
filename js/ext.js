/* Guerra HQ — the two tiers of GUERRA BRAIN. Tier 1 is brain.js: rules, always here, no network. Tier 2 is a language model on
 * the owner's own computer. Whatever the source, the result is a proposal: it is checked
 * here, shown, and only saved through the normal write path after the owner agrees. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model;
  const X = (HQ.ext = {});
  X.LANGS = [['auto', 'Detect automatically'], ['Portuguese (Brazil)', 'Portuguese (Brazil)'], ['English', 'English'], ['Spanish', 'Spanish'], ['French', 'French'], ['Italian', 'Italian'], ['German', 'German']];
  X.translate = (text, o = {}) => HQ.brain.translate(text, o);
  X.KINDS = ['task', 'project', 'note', 'idea', 'reference', 'waiting', 'journal', 'archive'];

  /* off: no assistance at all · rules: only the built-in rules · model: ask the computer first, rules when it does not answer */
  X.MODES = [['rules', 'Built-in rules only'], ['model', 'Model on my computer, rules when it is off'], ['off', 'No assistance']];
  X.mode = () => (X.MODES.some((m) => m[0] === M.settings().aiMode) ? M.settings().aiMode : 'rules');
  X.last = { source: 'rules', note: '' };
  const ask = async (kind, text, context, usable, rules) => {
    if (X.mode() === 'off') throw new HQ.ValidationError('Assistance is turned off in Settings.');
    if (X.mode() === 'model') {
      try {
        const v = usable(await HQ.localai.suggest(kind, text, context, U.today())); if (!v) throw new Error('The answer could not be used.');
        X.last = { source: 'model', note: 'Suggested by the model on your computer. It can be wrong; check before you apply it.' }; return v;
      } catch (e) { X.last = { source: 'rules', note: `The model was not available (${e.message}) so the built-in rules answered.` }; return rules(); }
    }
    X.last = { source: 'rules', note: 'Suggested by the built-in rules on this device.' }; return rules();
  };
  const str = (v, n) => String(v || '').trim().slice(0, n);
  const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Math.round(Number(v)))) : null);
  /* A model's date is only kept when the rules also find that date in the words themselves. */
  const saidDate = (d, words) => (U.isDate(d) && String(words).split(/[\n.;!?]+|,\s/).concat(words).some((c) => HQ.brain.date(c) === d) ? d : '');

  X.breakdown = (thought) => ask('breakdown', thought, null, (r) => {
    const steps = (Array.isArray(r.steps) ? r.steps : []).map((s) => ({ title: str(s && s.title, 200), dueDate: saidDate(s && s.dueDate, thought), minutes: Number(s && s.minutes) > 0 ? Math.min(1440, Math.round(s.minutes)) : null })).filter((s) => s.title).slice(0, 8);
    return steps.length ? { summary: str(r.summary, 600), steps, question: '' } : null;
  }, () => HQ.brain.breakdown(thought));

  X.organize = async (items) => {
    const known = [...new Set(S.live('task').concat(S.live('note')).flatMap((r) => r.tags || []))]; const out = []; let note = null;
    for (const r of items) {
      const base = HQ.brain.sort(r, known);
      out.push(note ? base : await ask('sort', [r.title, r.body].filter(Boolean).join('\n'), null, (a) => (X.KINDS.includes(a.kind) ? { ...base, kind: a.kind, title: str(a.title, 200) || base.title, reason: str(a.reason, 200), dueDate: a.kind === 'task' ? base.dueDate : null } : null), () => base));
      if (X.mode() === 'model' && X.last.source === 'rules') note = X.last; // one failure is enough; do not wait again for each item
    }
    if (note) X.last = note; return out;
  };
  /* apply one suggestion: classify (keeps every word) then tidy the new record */
  X.applySuggestion = (sg) => {
    const out = M.classify(sg.id, sg.kind);
    if (!out || !out.id || out.type === 'inbox') return out;
    const r = M.clone(S.get(out.id)); if (!r) return out;
    if (sg.title && String(sg.title).trim()) r.title = String(sg.title).trim().slice(0, 200);
    if (Array.isArray(sg.tags)) r.tags = [...new Set([...(r.tags || []), ...sg.tags.map((t) => String(t).toLowerCase().slice(0, 40))])].slice(0, 12);
    if (r.type === 'task') { if (U.isDate(sg.dueDate)) r.dueDate = sg.dueDate; if (['low', 'medium', 'high'].includes(sg.priority)) r.priority = sg.priority; }
    M.log(r, 'Organised with GUERRA BRAIN');
    return S.put(r);
  };
  const about = (t) => { const o = S.get(M.objectiveIdOf(t)); return { objective: o ? o.title : null, dueDate: t.dueDate || null, blocks: S.live('task').filter((x) => M.isOpen(x) && (x.deps || []).includes(t.id)).length, waiting: t.status === 'waiting' }; };
  X.suggestPriority = (t) => ask('priority', [t.title, t.body].filter(Boolean).join('\n'), about(t), (r) => { const u = num(r.urgency), i = num(r.importance); return u == null || i == null || !str(r.reason, 1) ? null : { urgency: u, importance: i, reasons: [str(r.reason, 400)] }; }, () => HQ.brain.priority(t, about(t)));
  X.suggestObjective = (t) => { const list = M.objectives().map((o) => ({ id: o.id, title: o.title, why: U.clip(o.body, 200) })); return ask('objective', [t.title, t.body].filter(Boolean).join('\n'), { objectives: list }, (r) => (r.objectiveId === '' ? { id: '', reason: str(r.reason, 300) || 'No objective seems to fit.' } : list.some((o) => o.id === r.objectiveId) ? { id: r.objectiveId, reason: str(r.reason, 300) } : null), () => HQ.brain.objective(t, list)); };
  X.summarize = (text) => ask('summarize', text, null, (r) => (str(r.summary, 1) ? { summary: str(r.summary, 2000), points: (Array.isArray(r.points) ? r.points : []).map((p) => str(p, 300)).filter(Boolean).slice(0, 6), quoted: false, actions: HQ.brain.mail({ messages: [{ plaintextBody: text }] }) } : null), () => ({ ...HQ.brain.summary(text), actions: HQ.brain.mail({ messages: [{ plaintextBody: text }] }) }));
})();
