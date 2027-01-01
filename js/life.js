/* Guerra HQ — rules for everyday life: supplies and papers, money, the Library, learning paths, the Store and patterns in Pulse.
 * Pure rules over the same records as everything else; no DOM. Repeating work stays in Tasks, points stay in the Quest ledger. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, Q = HQ.quest, Err = HQ.ValidationError;
  const rec = (type, f = {}) => ({ id: U.uid(), type, title: '', body: '', tags: [], archived: false, deleted: false, createdAt: U.nowIso(), ...f });
  const uniq = (xs) => { const seen = new Set(); return xs.filter((x) => { const k = U.norm(x).trim(); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
  const inUse = (type) => M.allCategories(type);

  /* The owner's own names for categories, kept in the settings under `lists`. */
  M.ownList = (key) => ((M.settings().lists || {})[key] || []);
  M.saveOwnList = (key, xs) => M.saveSettings({ lists: { ...(M.settings().lists || {}), [key]: uniq(xs) } });
  M.addToList = (key, name, all = []) => { const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!n) throw new Err('Give it a name.'); const had = all.find((x) => U.norm(x) === U.norm(n)); if (had) return had; M.saveOwnList(key, [...M.ownList(key), n]); return n; };

  /* ---------- validation of the records below ---------- */
  const cents = (v) => Number.isSafeInteger(v) && v >= 0;
  const link = (v) => !v || !!U.safeUrl(v);
  Object.assign(M.check, {
    money: (r) => (!['income', 'expense'].includes(r.kind) ? 'Say whether this is income or an expense.' : !cents(r.cents) || !r.cents ? 'The amount must be more than zero.' : !U.isDate(r.date) ? 'Choose a valid date.' : !String(r.title || '').trim() ? 'Write what this is for.' : r.recur && !['daily', 'weekly', 'monthly', 'yearly'].includes(r.recur.freq) ? 'Unknown repetition.' : null),
    goal: (r) => (!String(r.title || '').trim() ? 'A goal needs a name.' : !cents(r.target) || !r.target ? 'The target must be more than zero.' : !(r.adds || []).every((a) => Number.isSafeInteger(a.cents)) ? 'An amount in this goal is not valid.' : null),
    media: (r) => (!String(r.title || '').trim() ? 'An item needs a title.' : !M.MEDIA_STATUS.some((x) => x[0] === r.status) ? 'Unknown status.' : r.rating != null && !(Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5) ? 'A rating goes from 1 to 5.' : r.cover && !link(r.cover.url) ? 'That image address is not valid.' : null),
    reward: (r) => (!String(r.title || '').trim() ? 'A reward needs a name.' : r.points != null && !(Number.isSafeInteger(r.points) && r.points >= 0) ? 'The required points must be a whole number of zero or more.' : r.cents != null && !cents(r.cents) ? 'The price is not valid.' : !['experience', 'purchase'].includes(r.kind) ? 'Choose what kind of reward this is.' : !link(r.url) ? 'That purchase link is not valid. Start it with https://' : r.cover && !link(r.cover.url) ? 'That image address is not valid.' : null),
    activity: (r) => (!String(r.title || '').trim() ? 'Write what you did.' : !U.isDate(r.date) ? 'Choose a valid date.' : null),
    ref: (r) => (r.kind === 'supply' && !M.STOCK.some((x) => x[0] === r.stock) ? 'Unknown stock level.' : null),
    project: (r) => { if (!r.learning) return null; const ok = (n) => n == null || (Number.isInteger(n) && n >= 1 && n <= 5); return ok(r.learning.current) && ok(r.learning.target) && (r.learning.pct == null || (r.learning.pct >= 0 && r.learning.pct <= 100)) ? null : 'A level goes from 1 to 5, and progress from 0 to 100.'; },
    day: (r) => (r.recovery && !(Array.isArray(r.recovery) && r.recovery.every((x) => typeof x === 'string')) ? 'That list of recovery activities is not valid.' : null),
    xp: (r) => (r.spent != null && !(Number.isSafeInteger(r.spent) && r.spent >= 0) ? 'Points spent must be a whole number of zero or more.' : null),
  });

  /* ---------- household: tasks with a place, and supplies ---------- */
  M.HOUSE_AREAS = ['cleaning', 'maintenance'];
  M.STOCK = [['ok', 'Enough'], ['low', 'Running low'], ['out', 'To buy']];
  M.REPEATS = [['', 'Does not repeat'], ['daily:1', 'Every day'], ['weekly:1', 'Every week'], ['weekly:2', 'Every two weeks'], ['monthly:1', 'Every month'], ['yearly:1', 'Every year'], ['daily', 'Every so many days'], ['weekly', 'Every so many weeks'], ['monthly', 'Every so many months']];
  M.repeatOf = (key, n) => { if (!key) return null; const [freq, i] = String(key).split(':'); const k = i ? Number(i) : Math.round(Number(n)); if (!(k >= 1 && k <= 99)) throw new Err('Say how often: a number from 1 to 99.'); return { freq, interval: k }; };
  M.repeatText = (r) => { if (!r || !r.freq) return ''; const n = Number(r.interval) || 1; const w = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[r.freq]; return n === 1 ? `Every ${w}` : `Every ${n} ${w}s`; };
  M.newResponsibility = (v) => {
    if (v.date && !U.isDate(v.date)) throw new Err('Choose a valid date.');
    const recur = M.repeatOf(v.repeat, v.every); const date = v.date || (recur ? U.today() : '');
    if (!String(v.title || '').trim()) throw new Err('Write what needs to be done.');
    return M.newTask({ title: v.title, area: 'personal', category: v.category || 'household', dueDate: date, recur, location: String(v.location || '').trim(), estMin: v.estMin || '', body: v.body || '', ...(v.remind && date ? { remindDate: date, remindTime: v.remindTime || '09:00', remindDone: false } : {}) });
  };
  /* Everything done around the house, newest first. The dates come from the tasks themselves. */
  M.houseHistory = () => M.tasks({ archived: true }).filter((t) => t.area === 'personal' && [...M.HOUSE_AREAS, 'household'].includes(t.category)).flatMap((t) => (t.completions || []).map((c) => ({ t, at: c.at }))).sort((a, b) => (a.at < b.at ? 1 : -1));
  M.supplies = () => S.live('ref').filter((r) => r.kind === 'supply' && !r.archived).sort((a, b) => a.title.localeCompare(b.title));
  M.newSupply = (f) => { const title = String(f.title || '').trim(); if (!title) throw new Err('Name the item.'); const had = M.supplies().find((r) => U.norm(r.title) === U.norm(title)); if (had) return S.put({ ...M.clone(had), stock: f.stock || 'out' }); return S.put(rec('ref', { kind: 'supply', stock: 'out', essential: false, date: '', links: [], attachments: [], ...f, title })); };
  /* Bought: back in stock, and the date to look again moves on when the item has a rhythm. */
  M.bought = (id) => { const r = M.clone(S.get(id)); r.stock = 'ok'; r.boughtAt = U.nowIso(); if (r.restockDays) r.date = U.addDays(U.today(), Number(r.restockDays)); return S.put(r); };
  M.shopping = () => M.supplies().filter((r) => r.stock !== 'ok' || (r.date && r.date <= U.today()));

  /* ---------- papers with a date ---------- */
  /* A date already past when the paper was written down is its date of issue, not an expiry. */
  M.DOC_AHEAD = 30;
  M.expiring = (within = null) => { const td = U.today(); return S.live('ref').filter((r) => !r.archived && ['document', 'record'].includes(r.kind) && U.isDate(r.date) && !(r.createdAt && r.date < Q.dOf(r.createdAt))).map((r) => ({ r, days: U.diffDays(td, r.date) })).filter((x) => x.days <= (within ?? (x.r.remindDays === '' || x.r.remindDays == null ? M.DOC_AHEAD : Number(x.r.remindDays)))).sort((a, b) => a.days - b.days); };

  /* ---------- finance: whole cents, and nothing is entered unless the owner enters it ---------- */
  M.INCOME = ['Employment', 'Independent teaching', 'Business', 'Other professional activities', 'Other income'];
  M.EXPENSE = ['Housing', 'Food', 'Transportation', 'Education', 'Technology', 'Entertainment', 'Health and wellbeing', 'Household', 'Personal purchases', 'Subscriptions', 'Other'];
  M.METHODS = ['Pix', 'Credit card', 'Debit card', 'Cash', 'Bank transfer', 'Boleto'];
  M.GOALS = ['Emergency reserve', 'Equipment', 'Travel', 'Personal projects', 'Educational investments', 'Other'];
  M.CURRENCIES = [['BRL', 'Real (R$)'], ['USD', 'US dollar (US$)'], ['EUR', 'Euro (€)'], ['GBP', 'Pound (£)']];
  M.moneyCfg = () => ({ currency: 'BRL', opening: 0, budget: 0, ...(M.settings().money || {}) });
  M.saveMoneyCfg = (p) => M.saveSettings({ money: { ...(M.settings().money || {}), ...p } });
  M.moneyCats = (kind) => uniq([...(kind === 'income' ? M.INCOME : M.EXPENSE), ...M.ownList(kind), ...S.live('money').filter((r) => r.kind === kind).map((r) => r.category || '')]);
  const fmts = new Map();
  M.fmtMoney = (c) => { const cur = M.moneyCfg().currency; if (!fmts.has(cur)) fmts.set(cur, new Intl.NumberFormat({ BRL: 'pt-BR', EUR: 'de-DE', GBP: 'en-GB' }[cur] || 'en-US', { style: 'currency', currency: cur })); return fmts.get(cur).format((c || 0) / 100).replace(/[\u00a0\u202f]/g, ' '); };
  /* "1.234,56", "1,234.56", "650" and "650,5" are all understood. */
  M.parseMoney = (text, { zero = false, sign = false } = {}) => {
    let t = String(text ?? '').replace(/[^\d.,-]/g, ''); const neg = sign && t.startsWith('-'); t = t.replace(/-/g, '');
    const at = Math.max(t.lastIndexOf(','), t.lastIndexOf('.')); let whole = t, frac = '';
    if (at >= 0 && t.length - at - 1 !== 3) { whole = t.slice(0, at); frac = t.slice(at + 1); } else if (at >= 0 && /^0?[.,]/.test(t)) { whole = t.slice(0, at); frac = t.slice(at + 1); }
    whole = whole.replace(/[.,]/g, ''); if (!/\d/.test(whole + frac) || frac.length > 2) throw new Err('Write the amount as a number, such as 1.234,56.');
    const c = Number(whole || 0) * 100 + Number((frac + '00').slice(0, 2)); if (!Number.isSafeInteger(c)) throw new Err('That amount is too large.');
    if (!c && !zero) throw new Err('The amount must be more than zero.'); return neg ? -c : c;
  };
  M.centsText = (c) => (c == null || c === '' ? '' : `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`);
  const money = () => S.live('money').filter((r) => !r.archived);
  M.entries = () => money().filter((r) => !r.plan);
  M.plans = () => money().filter((r) => r.plan).sort(U.byKey('date'));
  M.newMoney = (f) => S.put(rec('money', { method: '', category: '', recur: null, plan: false, ...f, title: String(f.title || '').trim() }));
  M.balance = (to = U.today()) => M.entries().filter((r) => r.date <= to).reduce((n, r) => n + (r.kind === 'income' ? r.cents : -r.cents), M.moneyCfg().opening);
  M.month = (ym) => { const xs = M.entries().filter((r) => r.date.slice(0, 7) === ym); const sum = (k) => xs.filter((r) => r.kind === k).reduce((n, r) => n + r.cents, 0); const by = (k) => { const m = new Map(); for (const r of xs) if (r.kind === k) m.set(r.category || 'Other', (m.get(r.category || 'Other') || 0) + r.cents); return [...m.entries()].sort((a, b) => b[1] - a[1]); }; return { ym, xs, income: sum('income'), expense: sum('expense'), byExpense: by('expense'), byIncome: by('income') }; };
  M.planned = (to, from = '') => { const out = []; for (const p of M.plans()) { let d = p.date, g = 0; while (d <= to && g++ < 400) { if (d >= from) out.push({ p, date: d }); if (!p.recur) break; d = M.nextFrom(p, d); } } return out.sort((a, b) => (a.date < b.date ? -1 : 1)); };
  /* The 31st stays the 31st: monthly dates are counted from the day the owner chose, not from the last short month. */
  M.nextFrom = (p, d) => { const n = M.nextDate(d, p.recur); if (!['monthly', 'yearly'].includes(p.recur.freq) || !p.dom) return n; const [y, m] = n.split('-').map(Number); return `${n.slice(0, 8)}${String(Math.min(p.dom, new Date(y, m, 0).getDate())).padStart(2, '0')}`; };
  /* One planned date can only ever become one entry: its id is made from the plan and the date. */
  M.recordPlan = (id, { cents: c, date } = {}) => {
    const p = S.get(id); if (!p || p.deleted || !p.plan) throw new Err('That planned item no longer exists.');
    const eid = `money_${p.id}_${p.date}`; const next = M.clone(p); if (p.recur) next.date = M.nextFrom(p, p.date); else next.archived = true;
    const e = rec('money', { id: eid, kind: p.kind, title: p.title, body: p.body || '', category: p.category, method: p.method, cents: c || p.cents, date: date || (p.date > U.today() ? U.today() : p.date), recur: null, plan: false, planId: p.id, tags: [...(p.tags || [])] });
    S.tx([e, next]); return { e, before: M.clone(p) };
  };
  M.skipPlan = (id) => { const p = M.clone(S.get(id)); const before = M.clone(p); if (p.recur) p.date = M.nextFrom(p, p.date); else p.archived = true; S.put(p); return before; };
  M.goalSaved = (g) => (g.adds || []).reduce((n, a) => n + a.cents, 0);
  M.goals = () => S.live('goal').filter((g) => !g.archived).sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9'));
  M.addToGoal = (id, c) => { const g = M.clone(S.get(id)); if (M.goalSaved(g) + c < 0) throw new Err('A goal cannot go below zero.'); g.adds = [...(g.adds || []), { id: U.uid(), at: U.nowIso(), cents: c }]; return S.put(g); };
  /* What is left this month: the monthly budget if there is one, or else what is in the account after what is still planned. */
  M.available = () => { const td = U.today(), ym = td.slice(0, 7), end = U.addDays(U.addMonths(ym + '-01', 1), -1), cfg = M.moneyCfg(); const due = M.planned(end).filter((x) => x.p.kind === 'expense').reduce((n, x) => n + x.p.cents, 0); return cfg.budget ? { kind: 'budget', cents: cfg.budget - M.month(ym).expense - due, due } : { kind: 'balance', cents: M.balance() - due, due }; };
  M.moneyInUse = () => S.live('money').length > 0 || !!M.moneyCfg().opening || !!M.moneyCfg().budget;

  /* ---------- library ---------- */
  M.MEDIA_STATUS = [['planned', 'Planned'], ['doing', 'In progress'], ['completed', 'Completed'], ['paused', 'Paused'], ['dropped', 'Abandoned']];
  const series = [['season', 'Current season', 'n'], ['cur', 'Current episode', 'n'], ['total', 'Total episodes', 'n'], ['seasons', 'Seasons', 'n'], ['last', 'Last watched', 'd'], ['platform', 'Platform'], ['obs', 'Observations', 'a']];
  const book = [['author', 'Author'], ['publisher', 'Publisher'], ['total', 'Number of pages', 'n'], ['cur', 'Current page', 'n'], ['isbn', 'ISBN']];
  const film = [['year', 'Release year', 'n'], ['mins', 'Duration in minutes', 'n'], ['director', 'Director'], ['cast', 'Main cast'], ['last', 'Date watched', 'd'], ['platform', 'Platform']];
  /* [name, icon, unit of progress, verb while in progress, its own fields] */
  M.MEDIA = [['Anime', 'tv', 'Episode', 'Watching', series], ['Movies', 'film', '', 'Watching', film], ['TV Series', 'tv', 'Episode', 'Watching', series], ['Books', 'book', 'Page', 'Reading', book],
    ['Manga', 'book', 'Chapter', 'Reading', [['author', 'Author'], ['total', 'Total chapters', 'n'], ['cur', 'Current chapter', 'n'], ['volumes', 'Volumes', 'n']]],
    ['Music', 'music', '', 'Listening', [['artist', 'Artist'], ['album', 'Album'], ['tracks', 'Number of tracks', 'n'], ['fav', 'Favourite tracks', 'a']]],
    ['Games', 'game', '', 'Playing', [['platform', 'Platform'], ['developer', 'Developer'], ['pct', 'Completion percentage', 'p'], ['achievements', 'Achievements', 'a']]],
    ['Documentaries', 'film', 'Episode', 'Watching', [['year', 'Release year', 'n'], ['director', 'Director'], ['cur', 'Current episode', 'n'], ['total', 'Total episodes', 'n'], ['platform', 'Platform'], ['last', 'Last watched', 'd']]],
    ['Courses', 'learn', 'Lesson', 'Studying', [['author', 'Teacher or school'], ['platform', 'Platform'], ['cur', 'Current lesson', 'n'], ['total', 'Total lessons', 'n']]],
    ['Podcasts', 'mic', 'Episode', 'Listening', [['author', 'Host'], ['platform', 'Platform'], ['cur', 'Current episode', 'n'], ['total', 'Total episodes', 'n']]],
    ['Other', 'library', '', 'In progress', [['pct', 'Completion percentage', 'p']]]];
  M.mediaCats = () => uniq([...M.MEDIA.map((c) => c[0]), ...M.ownList('media'), ...inUse('media')]);
  M.mediaKind = (cat) => { const c = M.MEDIA.find((x) => x[0] === cat) || M.MEDIA[M.MEDIA.length - 1]; return { icon: c[1], unit: c[2], verb: c[3], fields: c[4] }; };
  M.media = (all = false) => S.live('media').filter((r) => all || !r.archived);
  M.collections = () => uniq([...M.ownList('collections'), ...S.live('media').flatMap((r) => r.collections || [])]);
  M.noteCollections = () => uniq([...M.ownList('noteCols'), ...S.live('note').flatMap((r) => r.collections || [])]).sort((a, b) => a.localeCompare(b));
  const f = (r, k) => (r.fields || {})[k];
  M.mediaPct = (r) => { if (r.status === 'completed') return 100; const c = Number(f(r, 'cur')), t = Number(f(r, 'total')); if (t > 0 && f(r, 'cur') !== '' && f(r, 'cur') != null) return Math.min(100, Math.round((100 * c) / t)); const p = f(r, 'pct'); return p == null || p === '' ? null : Math.min(100, Math.max(0, Number(p))); };
  M.mediaProgress = (r) => { const k = M.mediaKind(r.category), c = f(r, 'cur'), t = f(r, 'total'); if (k.unit && c != null && c !== '') return `${f(r, 'season') ? `Season ${f(r, 'season')}, episode` : k.unit} ${c}${t ? ` of ${t}` : ''}`; const p = M.mediaPct(r); return p == null ? '' : `${p}% completed`; };
  M.newMedia = (v) => {
    const title = String(v.title || '').trim(); if (!title) throw new Err('Write the title.'); const status = v.status || 'planned'; const td = U.today();
    const r = rec('media', { category: 'Other', status, genres: '', rating: null, links: [], notes: '', attachments: [], fields: {}, projectIds: [], collections: [], favorite: false, startedAt: status === 'doing' ? td : '', doneAt: status === 'completed' ? td : '', ...v, title });
    const acts = [act(r, 'added', `Added “${title}” to the Library`)]; if (status === 'doing') acts.push(act(r, 'started', startText(r))); if (status === 'completed') acts.push(act(r, 'finished', doneText(r)));
    S.tx([r, ...acts]); return r;
  };
  /* ---------- what the owner did: a snapshot in words, so a later edit of the item does not rewrite the past ---------- */
  const act = (r, what, text, extra = {}) => rec('activity', { id: `act_${r.id}_${what}_${U.uid()}`, title: text, what, mediaId: r.id, category: r.category, date: U.today(), at: U.nowIso(), ...extra });
  const one = { Anime: 'the anime', Movies: 'the movie', 'TV Series': 'the series', Books: 'the book', Manga: 'the manga', Music: 'the album', Games: 'the game', Documentaries: 'the documentary', Courses: 'the course', Podcasts: 'the podcast' };
  const named = (r) => `${one[r.category] ? one[r.category] + ' ' : ''}“${r.title}”`;
  const startText = (r) => `Started ${named(r)}`, doneText = (r) => `Finished ${named(r)}`;
  /* Every change to a Library item goes through here, so its history is written together with it. */
  M.saveMedia = (id, patch) => {
    const old = S.get(id); if (!old) throw new Err('That item no longer exists.');
    const r = { ...M.clone(old), ...patch, fields: { ...(old.fields || {}), ...(patch.fields || {}) } }; const td = U.today(), extra = [];
    for (const [k, l, t] of M.mediaKind(r.category).fields) { const v = r.fields[k]; if (v == null || v === '') continue; if (t === 'n' && !(Number.isInteger(Number(v)) && Number(v) >= 0)) throw new Err(`${l} must be a whole number.`); if (t === 'p' && !(Number(v) >= 0 && Number(v) <= 100)) throw new Err('Completion goes from 0 to 100.'); if (t === 'd' && !U.isDate(v)) throw new Err('Choose a valid date.'); }
    const c = Number(r.fields.cur), t = Number(r.fields.total); if (t > 0 && c > t) throw new Err(`That is more than the total of ${t}.`);
    const moved = ['cur', 'season', 'pct'].some((k) => String(r.fields[k] ?? '') !== String(f(old, k) ?? '')) && M.mediaProgress({ ...r, status: 'doing' });
    if (moved && old.status === 'planned' && patch.status === undefined) r.status = 'doing';
    if (r.status !== old.status) {
      if (r.status === 'doing') { if (!r.startedAt) r.startedAt = td; if (old.status === 'planned') extra.push(act(r, 'started', startText(r))); }
      if (r.status === 'completed') { r.doneAt = patch.doneAt || td; if (r.fields.total && M.mediaKind(r.category).unit) r.fields.cur = r.fields.total; extra.push(act(r, 'finished', doneText(r))); } else r.doneAt = '';
    }
    if (moved && r.status !== 'completed') {
      if (M.mediaKind(r.category).fields.some((x) => x[0] === 'last') && patch.fields.last === undefined) r.fields.last = td;
      const x = act(r, 'progress', `${M.mediaKind(r.category).verb === 'In progress' ? 'Went on with' : M.mediaKind(r.category).verb} “${r.title}”: ${M.mediaProgress(r).toLowerCase()}`); x.id = `act_${r.id}_${td}`; const had = S.get(x.id); if (had) x.createdAt = had.createdAt; extra.push(x); // one line a day
    }
    S.tx([r, ...extra]); return r;
  };
  /* How often an item is opened is kept beside it, so opening something is never an edit that two devices could disagree about. */
  M.opensOf = (id) => S.get('opens_' + id) || { n: 0, at: '' };
  M.opened = (id) => S.put({ id: 'opens_' + id, type: 'activity', what: 'opens', title: 'Opened', mediaId: id, tags: [], date: U.today(), at: U.nowIso(), n: M.opensOf(id).n + 1 }, { silent: true });
  M.logActivity = (v) => S.put(rec('activity', { what: 'manual', mediaId: '', category: '', date: U.today(), at: U.nowIso(), ...v, title: String(v.title || '').trim() }));
  M.activities = () => S.live('activity').filter((a) => a.what !== 'opens').sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1));
  M.mediaStats = () => { const xs = M.media(), rated = xs.filter((r) => r.rating); const by = (k) => { const m = new Map(); for (const r of xs) { const v = k(r); if (v[1]) m.set(v[0], (m.get(v[0]) || 0) + v[1]); } return [...m.entries()].sort((a, b) => b[1] - a[1]); }; const n = (fn) => xs.filter(fn).length; const verb = (v) => n((r) => r.status === 'doing' && M.mediaKind(r.category).verb === v);
    return { total: xs.length, watching: verb('Watching'), reading: verb('Reading'), playing: verb('Playing'), completed: n((r) => r.status === 'completed'), planned: n((r) => r.status === 'planned'), doing: n((r) => r.status === 'doing'), paused: n((r) => r.status === 'paused'), dropped: n((r) => r.status === 'dropped'), rated: rated.length, avg: rated.length ? rated.reduce((k, r) => k + r.rating, 0) / rated.length : null, top: rated.sort((a, b) => b.rating - a.rating || a.title.localeCompare(b.title)).slice(0, 10), opens: by((r) => [r.category, M.opensOf(r.id).n]), cats: by((r) => [r.category, 1]) }; };

  /* ---------- learning paths: projects with a level ---------- */
  M.LEVELS = [[1, 'Beginner'], [2, 'Basic'], [3, 'Intermediate'], [4, 'Advanced'], [5, 'Proficient']];
  M.LEARN = ['Programming', 'Electronics', 'Artificial Intelligence', 'Mathematics', 'Languages', 'Music', 'Painting', 'Science', 'Technology', 'Other interests'];
  M.learnCats = () => uniq([...M.LEARN, ...M.ownList('learn'), ...S.live('project').filter((p) => p.learning).map((p) => p.learning.category || '')]);
  M.paths = (all = false) => M.projects(all).filter((p) => p.learning);
  M.newPath = (v) => M.newProject({ title: v.title, body: v.body || '', objectives: v.objectives || '', status: 'active', startDate: v.startDate || U.today(), dueDate: v.dueDate || '', focusCat: 'Personal', learning: { category: v.category || 'Other interests', current: Number(v.current) || null, target: Number(v.target) || null, pct: null, assessments: Number(v.current) ? [{ at: U.nowIso(), level: Number(v.current), note: 'Where I started' }] : [] } });
  /* Progress is what the owner says it is, or else the share of milestones reached, or else the share of tasks done. */
  M.pathProgress = (p) => { const ms = p.milestones || [], done = ms.filter((m) => m.done).length; if (p.learning.pct != null) return { pct: p.learning.pct, how: 'set by you', done, total: ms.length }; if (ms.length) return { pct: Math.round((100 * done) / ms.length), how: `${done} of ${ms.length} milestones`, done, total: ms.length }; const t = M.progress(p.id); return { pct: t.pct, how: t.total ? `${t.done} of ${t.total} tasks` : 'no milestones yet', done, total: 0 }; };
  M.linkedMedia = (pid) => M.media(true).filter((r) => (r.projectIds || []).includes(pid));

  /* ---------- the Store: spends the points of the Quest board, never a second currency ----------
   * A redemption is one more line in the same ledger (type "xp", xp 0, spent N). Levels count what was earned, so they never go down.
   * Its id comes from the reward and its round, so pressing twice, or on two devices, is still one redemption. */
  M.REWARDS = ['Electronics', 'Technology', 'Books', 'Entertainment', 'Games', 'Clothing', 'Hobbies', 'Experiences', 'Food', 'Personal rewards', 'Other'];
  M.REWARD_ICON = { Electronics: 'chip', Technology: 'device', Books: 'book', Entertainment: 'film', Games: 'game', Clothing: 'shirt', Hobbies: 'palette', Experiences: 'pin', Food: 'food', 'Personal rewards': 'sun', Other: 'gift' };
  M.REWARD_STATE = [['locked', 'Locked'], ['available', 'Available'], ['redeemed', 'Unlocked'], ['done', 'Done'], ['cancelled', 'Cancelled']];
  M.rewardCats = () => uniq([...M.REWARDS, ...M.ownList('rewards'), ...inUse('reward')]);
  M.rewards = (all = false) => S.live('reward').filter((r) => all || !r.archived);
  M.spent = () => S.all('xp').reduce((n, x) => n + (x.void ? 0 : Number(x.spent) || 0), 0);
  M.points = () => Math.max(0, Q.total() - M.spent());
  const spendId = (r) => Q.keyId(`redeem:${r.id}:${r.round || 1}`);
  M.redemption = (r) => { const x = S.get(spendId(r)); return x && !x.void ? x : null; };
  M.rewardState = (r) => (r.state === 'cancelled' ? 'cancelled' : M.redemption(r) ? (r.doneAt ? 'done' : 'redeemed') : r.unlock === 'manual' ? 'locked' : r.points != null && M.points() >= r.points ? 'available' : 'locked');
  M.stateLabel = (r) => { const s = M.rewardState(r); return s === 'done' ? (r.kind === 'purchase' ? 'Purchased' : 'Enjoyed') : M.label(M.REWARD_STATE, s); };
  M.newReward = (v) => S.put(rec('reward', { kind: 'purchase', category: 'Other', cents: null, points: null, url: '', links: [], attachments: [], priority: 'medium', notes: '', state: 'wanted', round: 1, unlock: 'points', special: null, history: [], ...v, title: String(v.title || '').trim() }));
  /* May this special reward be unlocked by hand? Its project, when it has one, must be finished. */
  M.mayUnlock = (r) => { if (r.unlock !== 'manual') return ''; const p = r.special && r.special.projectId && S.get(r.special.projectId); return p && !p.deleted && p.status !== 'completed' ? `“${M.displayTitle(p)}” is not completed yet.` : ''; };
  M.redeem = (id) => {
    const r = S.get(id); if (!r || r.deleted) throw new Err('That reward no longer exists.');
    if (r.state === 'cancelled') throw new Err('This reward was cancelled. Bring it back first.');
    if (M.redemption(r)) throw new Err('This reward is already unlocked. No points were taken again.');
    const manual = r.unlock === 'manual', cost = manual ? 0 : r.points;
    if (manual && M.mayUnlock(r)) throw new Err(M.mayUnlock(r));
    if (cost == null) throw new Err('Set how many points this needs first. Zero is fine.');
    if (cost > M.points()) throw new Err(`This needs ${cost.toLocaleString()} points and you have ${M.points().toLocaleString()}. Nothing was changed.`);
    const n = M.clone(r); M.log(n, manual ? 'Unlocked by you' : `Unlocked for ${cost.toLocaleString()} points`); delete n.doneAt;
    const line = { id: spendId(r), type: 'xp', key: `redeem:${r.id}:${r.round || 1}`, activity: 'reward', refId: r.id, xp: 0, spent: cost, manual, at: U.nowIso(), label: `Unlocked “${r.title}”`, tags: [] };
    S.tx([line, n]); return line;
  };
  /* Taking it back returns the points: the line stays in the ledger, marked as returned, and the reward starts a new round. */
  M.giveBack = (id, why = 'Points returned') => { const r = S.get(id), x = M.redemption(r); if (!x) return; if (r.doneAt) throw new Err('This reward is already marked as done.'); const n = M.clone(r); n.round = (r.round || 1) + 1; M.log(n, why); S.tx([{ ...M.clone(x), void: true, voidedAt: U.nowIso(), label: `${x.label} (returned)` }, n]); };
  M.finishReward = (id, v = {}) => { const r = M.clone(S.get(id)); if (!M.redemption(r)) throw new Err('Unlock this reward first.'); r.doneAt = v.date || U.today(); if (!U.isDate(r.doneAt)) throw new Err('Choose a valid date.'); if (v.cents != null) r.paid = v.cents; M.log(r, r.kind === 'purchase' ? 'Marked as purchased' : 'Marked as enjoyed'); return S.put(r); };
  M.again = (id) => { const r = M.clone(S.get(id)); r.round = (r.round || 1) + 1; delete r.doneAt; delete r.paid; M.log(r, 'Back in the Store'); return S.put(r); };
  /* Two devices that were apart can together spend more than there was. The latest redemptions are then returned, the same ones on every device. */
  M.settlePoints = () => {
    let over = M.spent() - Q.total(); if (over <= 0) return [];
    const back = []; for (const x of S.all('xp').filter((e) => e.spent && !e.void).sort((a, b) => (a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1))) { if (over <= 0) break; over -= x.spent; back.push(x); }
    const out = []; for (const x of back) { out.push({ ...M.clone(x), void: true, voidedAt: U.nowIso(), label: `${x.label} (returned, not enough points)` }); const r = S.get(x.refId); if (r && r.type === 'reward' && spendId(r) === x.id) { const n = M.clone(r); n.round = (r.round || 1) + 1; delete n.doneAt; M.log(n, 'Points returned: two devices together had spent more than you had'); out.push(n); } }
    S.tx(out); return back;
  };

  /* ---------- Pulse: recovery and patterns ---------- */
  M.RECOVERY = [['Playing video games', 'hobby'], ['Painting', 'hobby'], ['Playing piano', 'hobby'], ['Walking', 'move'], ['Watching anime', 'hobby'], ['Resting', ''], ['Listening to music', 'hobby'], ['Spending time outdoors', 'outside']];
  M.recoveryNames = () => uniq([...M.RECOVERY.map((x) => x[0]), ...M.ownList('recovery')]);
  M.toggleRecovery = (date, name) => {
    if (!U.isDate(date) || date > U.today()) throw new Err('Choose today or a day that has passed.');
    const d = M.day(date), cur = d.recovery || [], on = !cur.includes(name), next = on ? [...cur, name] : cur.filter((x) => x !== name);
    const joyOf = (n) => (M.RECOVERY.find((x) => x[0] === n) || [, 'hobby'])[1]; const joys = new Set(d.joys || []), j = joyOf(name);
    if (j) { if (on) joys.add(j); else if (!next.some((n) => joyOf(n) === j)) joys.delete(j); }
    return M.saveDay(date, { recovery: next, joys: [...joys] });
  };
  M.recoveryCount = (d) => Math.max((d.recovery || []).length, (d.joys || []).length) + (d.rest ? 1 : 0);
  /* Pairs of days for each question, and how closely the two sides move together. Fewer than MIN pairs says nothing. */
  M.PATTERN_MIN = 14;
  M.patterns = () => {
    const days = M.pulseDays(), x = Q.index(); const done = new Map(), mins = new Map(); for (const e of x.done) done.set(e.date, (done.get(e.date) || 0) + 1); for (const s of x.sessions) { const d = Q.dOf(s.start); mins.set(d, (mins.get(d) || 0) + Q.creditSec(s) / 60); }
    const cal = HQ.views.calendar, evs = S.live('event'); const appts = (d) => (cal ? evs.filter((e) => cal.occursOn(e, d)).length : 0);
    const load = (d) => (done.get(d) || 0) + appts(d) + Math.round((mins.get(d) || 0) / 30); const by = new Map(days.map((d) => [d.date, d.pulse])); const td = U.today();
    const hours = days.filter((d) => d.pulse.sleepH != null && d.pulse.energy != null).length >= M.PATTERN_MIN;
    const mk = (id, a, b, xl, yl, pairs) => { const ps = pairs.filter((p) => p.x != null && p.y != null); return { id, a, b, xl, yl, pts: ps, ...M.correlate(ps) }; };
    return [
      mk('sleep', 'Sleep', 'energy', hours ? 'Hours of sleep' : 'Sleep quality', 'Energy', days.map((d) => ({ d: d.date, x: hours ? d.pulse.sleepH : d.pulse.sleep, y: d.pulse.energy }))),
      mk('load', 'Workload', 'stress', 'Workload', 'Stress', days.map((d) => ({ d: d.date, x: load(d.date), y: d.pulse.stress }))),
      mk('move', 'Physical activity', 'wellbeing', 'Minutes of activity', 'Wellbeing', days.map((d) => ({ d: d.date, x: d.pulse.moveMin, y: d.pulse.wellbeing }))),
      mk('leisure', 'Leisure', 'energy the next day', 'Recovery activities', 'Energy, next day', S.live('day').filter((d) => d.date < td && (d.pulse || M.recoveryCount(d))).map((d) => ({ d: d.date, x: M.recoveryCount(d), y: (by.get(U.addDays(d.date, 1)) || {}).energy }))),
      mk('focus', 'Concentration', 'tasks completed', 'Concentration', 'Tasks completed', days.filter((d) => d.date < td).map((d) => ({ d: d.date, x: d.pulse.focus, y: done.get(d.date) || 0 }))),
    ];
  };
  M.correlate = (ps) => {
    const n = ps.length; if (n < M.PATTERN_MIN) return { n, r: null }; const mean = (k) => ps.reduce((s, p) => s + p[k], 0) / n, mx = mean('x'), my = mean('y');
    let xy = 0, xx = 0, yy = 0; for (const p of ps) { xy += (p.x - mx) * (p.y - my); xx += (p.x - mx) ** 2; yy += (p.y - my) ** 2; } if (!xx || !yy) return { n, r: null, flat: true };
    const r = xy / Math.sqrt(xx * yy), lo = ps.filter((p) => p.x <= mx), hi = ps.filter((p) => p.x > mx), avg = (q) => q.reduce((s, p) => s + p.y, 0) / q.length;
    return { n, r, word: Math.abs(r) < 0.2 ? 'none' : Math.abs(r) < 0.4 ? 'weak' : Math.abs(r) < 0.6 ? 'moderate' : 'strong', split: mx, lo: lo.length ? avg(lo) : null, hi: hi.length ? avg(hi) : null };
  };
  M.comparePulse = (days = 30) => { const td = U.today(), a = U.addDays(td, -(days - 1)), b = U.addDays(a, -days); const xs = M.pulseDays(); const mean = (k, f0, t0) => { const v = xs.filter((d) => d.date >= f0 && d.date <= t0 && d.pulse[k] != null).map((d) => d.pulse[k]); return v.length >= 5 ? v.reduce((p, q) => p + q, 0) / v.length : null; }; return M.PULSE.map(([k, l]) => ({ k, l, now: mean(k, a, td), before: mean(k, b, U.addDays(a, -1)) })); };

  /* ---------- journal ---------- */
  M.JOURNAL = ['Daily experiences', 'Achievements', 'Personal reflections', 'Ideas', 'Gratitude', 'Memorable moments', 'Important conversations', 'Lessons learned', 'Travel and experiences'];
  M.journalCats = () => uniq([...M.JOURNAL, ...M.ownList('journal'), ...inUse('journal')]);

  /* ---------- reminders: kinds, quiet hours, and what was already put away ---------- */
  M.NOTICES = [['task', 'Responsibilities and tasks', true], ['event', 'Appointments', true], ['doc', 'Documents about to expire', true], ['money', 'Upcoming payments and income', true], ['supply', 'Supplies to buy again', true], ['reward', 'New reward unlocked', true], ['learning', 'Learning milestone completed', true], ['capture', 'Brain Dump items waiting more than a week', false], ['pulse', 'Suggested wellbeing check-in, after 18:00', false], ['review', 'Weekly review, on the day and time you choose', false], ['auto', 'Notifications from your automations', true], ['habit', 'Habits still open today, after 20:00', false]];
  M.noticeOn = (k) => { const n = M.settings().notices || {}; return n[k] ?? (M.NOTICES.find((x) => x[0] === k) || [, , true])[2]; };
  M.quietNow = (now = new Date()) => { if (M.inFocusMode && M.inFocusMode()) return true; const q = M.settings().quiet; if (!q || !q.from || !q.to || q.from === q.to) return false; const t = M.hm(now); return q.from < q.to ? t >= q.from && t < q.to : t >= q.from || t < q.to; };
  M.lifeReminders = (now, td) => {
    const out = [], seen = M.settings().remSeen || {}; const at = (d, h) => { const x = new Date(U.parseD(d)); x.setHours(h, 0, 0, 0); return x; };
    const add = (kind, key, r, text, href, when) => { if (M.noticeOn(kind) && !seen[key]) out.push({ key, kind, rec: r, text, href, at: when, due: when <= now }); };
    for (const { r, days } of M.expiring()) add('doc', `doc:${r.id}:${r.date}`, r, days < 0 ? `${r.title} expired on ${U.fmtDate(r.date, { rel: false })}` : days === 0 ? `${r.title} expires today` : `${r.title} expires ${days === 1 ? 'tomorrow' : `in ${days} days`}`, 'open-' + r.id, at(td, 9));
    for (const { p, date } of M.planned(U.addDays(td, 2))) if (date === p.date) add('money', `money:${p.id}:${date}`, p, `${p.kind === 'income' ? 'Expected' : 'To pay'}: ${p.title}, ${date < td ? 'planned for ' + U.fmtDate(date, { rel: false }) : U.fmtDate(date).toLowerCase()}`, 'finance', at(td, 9));
    for (const r of M.supplies()) if (r.stock === 'ok' && r.date && r.date <= td) add('supply', `supply:${r.id}:${r.date}`, r, `Time to buy again: ${r.title}`, 'personal-home', at(td, 9));
    const old = M.inboxOpen().filter((r) => r.createdAt < new Date(now - 7 * 864e5).toISOString()); if (old.length) add('capture', `capture:${U.weekStart(td)}`, { id: 'inbox' }, `${U.plural(old.length, 'item has', 'items have')} waited in the Brain Dump for more than a week`, 'inbox', at(td, 9));
    if (now.getHours() >= 18 && !Object.keys(M.pulse(td)).length) add('pulse', `pulse:${td}`, { id: 'pulse' }, 'How was today? A check-in takes a few seconds', 'personal-pulse', at(td, 18));
    const rv = HQ.plan.reviewDue(now); if (!rv.rec.completedAt && U.diffDays(rv.date, td) <= 2) { const w = new Date(U.parseD(rv.date)), [h, m] = HQ.plan.reviewCfg().time.split(':').map(Number); w.setHours(h, m, 0, 0); add('review', `review:${rv.week}`, { id: 'week-' + rv.week }, `Your review of the week of ${U.fmtDate(rv.week, { rel: false, weekday: false })} is ready`, 'review-' + rv.week, w); }
    for (const x of HQ.auto.runs()) { if (x.note && x.at > new Date(now - 7 * 864e5).toISOString()) add('auto', `auto:${x.id}`, { id: x.refId }, x.note, S.get(x.refId) ? 'open-' + x.refId : 'automations', new Date(x.at)); if (x.status === 'waiting') add('auto', `ask:${x.id}`, { id: x.refId }, `“${x.ruleTitle}” waits for your yes`, 'automations', new Date(x.at)); }
    if (now.getHours() >= 20) { const hs = HQ.habits.list().filter((x) => HQ.habits.due(x, td) && !HQ.habits.on(x.id, td)); if (hs.length) add('habit', `habit:${td}`, { id: 'habit' }, `${U.plural(hs.length, 'habit is', 'habits are')} still open today`, 'habits', at(td, 20)); }
    return out;
  };
  M.seeReminder = (key) => { const cut = U.addDays(U.today(), -400); const seen = Object.fromEntries(Object.entries(M.settings().remSeen || {}).filter(([, d]) => d > cut)); M.saveSettings({ remSeen: { ...seen, [key]: U.today() } }); };

  /* ---------- year in review: only what is written down in Headquarters ---------- */
  M.yearFacts = (y) => {
    const inY = (d) => !!d && d.slice(0, 4) === String(y), x = Q.index(), out = []; const add = (title, xs) => { if (xs.length) out.push({ title, items: xs }); }; const day = (d) => U.fmtDate(d, { rel: false, weekday: false, year: false });
    const pj = x.projectsDone.filter((e) => inY(e.date)); const cat = (e) => e.p.focusCat || '';
    const md = S.live('media').filter((r) => r.status === 'completed' && inY(r.doneAt)); const stars = (r) => (r.rating ? ` (${r.rating} of 5)` : ''); const fin = (...c) => md.filter((r) => c.includes(r.category)).map((r) => `${r.title}${stars(r)}`);
    add('Completed projects', pj.filter((e) => !e.p.learning && !['Academic', 'Professional', 'Entrepreneurial'].includes(cat(e))).map((e) => `${M.displayTitle(e.p)}, ${day(e.date)}`));
    const ms = x.ms.filter((e) => inY(e.date)); const line = (e) => (e.m ? `${e.m.title} (${M.displayTitle(e.p)}), ${day(e.date)}` : `Completed ${M.displayTitle(e.p)}, ${day(e.date)}`);
    const sect = (c) => [...pj, ...ms].filter((e) => c.includes(cat(e))).sort((a, b) => (a.date < b.date ? -1 : 1)).map(line);
    add('Academic milestones', sect(['Academic'])); add('Professional achievements', sect(['Professional', 'Entrepreneurial']));
    add('Books read', fin('Books', 'Manga')); add('Movies and documentaries', fin('Movies', 'Documentaries')); add('Anime and series', fin('Anime', 'TV Series')); add('Games finished', fin('Games')); add('Music, podcasts and more', md.filter((r) => !['Books', 'Manga', 'Movies', 'Documentaries', 'Anime', 'TV Series', 'Games', 'Courses'].includes(r.category)).map((r) => `${r.title}${stars(r)}`));
    add('Courses and learning', [...fin('Courses'), ...pj.filter((e) => e.p.learning).map((e) => `${M.displayTitle(e.p)}, completed ${day(e.date)}`), ...ms.filter((e) => e.p.learning && !['Academic', 'Professional', 'Entrepreneurial'].includes(cat(e))).map(line)]);
    add('Memorable experiences', [...S.live('journal').filter((e) => !e.private && !e.archived && e.kind !== 'year' && inY(e.date) && ['Memorable moments', 'Travel and experiences', 'Achievements'].includes(e.category)).sort(U.byKey('date')).map((e) => `${M.displayTitle(e)}, ${day(e.date)}`), ...S.live('reward').filter((r) => r.kind === 'experience' && inY(r.doneAt)).map((r) => `${r.title}, ${day(r.doneAt)}`)]);
    add('Important purchases', S.live('reward').filter((r) => r.kind === 'purchase' && inY(r.doneAt)).map((r) => `${r.title}, ${day(r.doneAt)}`));
    add('Personal goals', [...S.live('idea').filter((i) => i.kind === 'goal' && i.status === 'done' && inY(Q.dOf(i.updatedAt))).map((i) => i.title), ...S.live('objective').filter((o) => o.status === 'achieved' && inY(Q.dOf(o.updatedAt))).map((o) => o.title), ...x.quests.filter((q) => q.questType === 'personal' && q.status === 'completed' && inY(Q.dOf(q.completedAt))).map((q) => q.title), ...M.goals().filter((g) => { const l = (g.adds || []).slice(-1)[0]; return M.goalSaved(g) >= g.target && l && inY(Q.dOf(l.at)); }).map((g) => `Savings goal reached: ${g.title}`)]);
    return out;
  };
  M.yearHtml = (y) => M.yearFacts(y).map((s) => `<h2>${U.esc(s.title)}</h2><ul>${s.items.map((i) => `<li>${U.esc(i)}</li>`).join('')}</ul>`).join('');
})();
