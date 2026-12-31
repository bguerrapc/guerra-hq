/* Guerra HQ — Journal: a private space for thinking. Never shown on the dashboard, in task lists, or in search unless you choose. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const QUESTIONS = ['What happened today?', 'What is occupying my mind?', 'What went well?', 'What was difficult?', 'What do I need to remember?', 'What would make tomorrow easier?'];
  const st = { view: 'today', month: U.today().slice(0, 7), q: '', unlocked: false, reveal: new Set() };
  const V = (HQ.views.journal = { title: 'Journal' });
  V.unlocked = () => !M.settings().journalHash || st.unlocked;
  let ed = null;
  const entries = () => S.live('journal').filter((e) => !e.archived);
  const daily = (d) => entries().find((e) => e.kind === 'daily' && e.date === d);
  const moodDot = (m) => (m ? `<span class="mood mood-${m}" title="${U.esc(M.label(M.MOODS, m))}">${U.esc(M.label(M.MOODS, m))}</span>` : '');

  V.render = (arg) => {
    ed = null;
    if (!V.unlocked()) return lockScreen();
    const r = arg && S.get(arg);
    if (r && r.type === 'journal') return entryPage(r);
    if (['today', 'list', 'timeline', 'year', 'calendar', 'privacy'].includes(arg)) st.view = arg;
    if (st.view === 'today') { const td = U.today(); const e = daily(td); if (e) return entryPage(e, true); }
    const xs = entries().sort((a, b) => (a.date + a.createdAt < b.date + b.createdAt ? 1 : -1));
    const shown = xs.filter((e) => (!st.q || (!e.private && U.norm(M.recordText(e)).includes(U.norm(st.q)))) && (!st.cat || e.category === st.cat)); const cats = [...new Set(xs.map((e) => e.category).filter(Boolean))].sort();
    return `${head()}
    ${st.view === 'today' ? `<section class="card journal-start"><p class="j-date">${U.esc(U.fmtLong(U.today()))}</p><h2>Nothing written today yet.</h2><p class="muted">Write freely, or use the six reflection questions if that helps. Both are optional.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="j-daily" data-d="${U.today()}">${U.icon('edit')} Start today’s page</button><button class="btn" data-act="j-daily" data-d="${U.today()}" data-q="1">Use reflection questions</button><button class="btn ghost" data-act="j-free">Free-form entry</button></div></section>
      ${xs.length ? `<h3 class="group-h">Recent</h3>${list(xs.slice(0, 6))}` : ''}` : ''}
    ${st.view === 'list' ? `<div class="toolbar"><input type="search" style="max-width:280px" placeholder="Search your journal" value="${U.esc(st.q)}" data-input="j-q" aria-label="Search journal" id="jq">${cats.length ? `<select data-change="j-cat" aria-label="Category" style="width:auto">${UI.opts([['', 'All categories'], ...cats.map((c) => [c, c])], st.cat || '')}</select>` : ''}<span class="muted small">Private entries are never searched.</span></div>${shown.length ? list(shown) : UI.empty('No entries', st.q || st.cat ? 'Nothing matches.' : 'Your journal is empty. That is fine.')}` : ''}
    ${st.view === 'calendar' ? HQ.views.tasks.monthGrid(st.month, (d) => entries().filter((e) => e.date === d).map((e) => ({ id: e.id, title: e.private ? 'Private' : M.displayTitle(e), label: e.mood ? M.label(M.MOODS, e.mood) : 'Entry', cls: 'jentry mood-' + (e.mood || 'none') })), 'j-cal') : ''}
    ${st.view === 'timeline' ? HQ.memories.timeline() : ''}${st.view === 'year' ? HQ.memories.year() : ''}
    ${st.view === 'privacy' ? privacy() : ''}`;
  };
  const head = () => `<header class="ph"><div><h1>${U.icon('lock')} Journal</h1><p>A private place to think. It is kept out of the dashboard, task lists and search.</p></div>
    <div class="ph-actions">${M.settings().journalHash ? `<button class="btn" data-act="j-lock">${U.icon('lock')} Lock</button>` : ''}<button class="btn" data-act="j-free">${U.icon('plus')} New entry</button></div></header>
    <div class="toolbar"><div class="seg" role="tablist">${[['today', 'Today'], ['list', 'All entries'], ['timeline', 'Timeline'], ['year', 'Year in review'], ['calendar', 'Calendar'], ['privacy', 'Privacy']].map(([k, l]) => `<button role="tab" class="${st.view === k ? 'on' : ''}" aria-selected="${st.view === k}" data-act="j-view" data-v="${k}">${l}</button>`).join('')}</div></div>`;
  const list = (xs) => `<ul class="jlist">${xs.map((e) => `<li><a href="#open-${e.id}" data-keep="1"><span class="jl-d">${U.esc(U.fmtDate(e.date, { rel: true }))}</span><span class="jl-b"><b>${U.esc(M.displayTitle(e))}</b>${e.category || e.rating ? `<span class="muted small">${U.esc([e.category, e.rating ? `${e.rating} of 5` : ''].filter(Boolean).join(' · '))}</span>` : ''}${e.private ? `<span class="muted small">${U.icon('lock')} Private entry — open to read</span>` : `<span class="sn">${U.esc(U.clip(U.htmlToText(e.html) || Object.values(e.answers || {}).join(' · '), 180))}</span>`}</span>${moodDot(e.mood)}</a></li>`).join('')}</ul>`;
  function lockScreen() {
    return `<section class="lock card"><div>${U.icon('lock', 'big')}</div><h1>Your journal is locked</h1><p class="muted">Enter your journal passcode to open it. It stays open until you lock it or reload.</p>
      <form data-submit="j-unlock" class="quick-add" style="max-width:360px;margin:0 auto"><label class="sr" for="jpw">Passcode</label><input id="jpw" type="password" autocomplete="current-password" autofocus><button class="btn primary" type="submit">Unlock</button></form></section>`;
  }
  function privacy() {
    const s = M.settings();
    return `<section class="card" style="max-width:680px"><div class="card-h"><h2>Privacy controls</h2></div>
      <ul class="plain">
        <li>Journal entries are stored in your own private space, which only your account can read.</li>
        <li>They never appear on Home, in task lists, in projects or in the Brain Dump.</li>
        <li>Global search skips the journal unless you tick “Include my journal” on the search page (and the journal is unlocked).</li>
        <li>Entries marked <b>private</b> are hidden in lists and are never searched, even from inside the journal.</li>
      </ul>
      <h3 class="group-h">Passcode lock</h3>
      <p class="small muted">${s.journalHash ? 'A passcode is set. The journal opens locked each time you load Headquarters.' : 'Optional. With a passcode, the journal opens locked each time you load Headquarters. It is a screen lock for people looking over your shoulder, not encryption.'}</p>
      <form data-submit="j-setpw" class="stack-form" style="max-width:360px">
        <div class="fld"><label for="jp1">${s.journalHash ? 'New passcode' : 'Passcode'}</label><input id="jp1" name="a" type="password" autocomplete="new-password"></div>
        <div class="fld"><label for="jp2">Repeat it</label><input id="jp2" name="b" type="password" autocomplete="new-password"></div>
        <div style="display:flex;gap:8px"><button class="btn primary" type="submit">${s.journalHash ? 'Change passcode' : 'Set passcode'}</button>${s.journalHash ? '<button class="btn" type="button" data-act="j-clearpw">Remove passcode</button>' : ''}</div>
      </form></section>`;
  }

  /* ---------- entry page ---------- */
  function entryPage(e, isToday = false) {
    const showQ = e.useQuestions || Object.values(e.answers || {}).some(Boolean);
    const prev = entries().filter((x) => x.date < e.date).sort(U.byKey('date', -1))[0], next = entries().filter((x) => x.date > e.date).sort(U.byKey('date'))[0];
    return `${isToday ? head() : `<div class="toolbar"><a class="btn sm ghost" href="#journal-list">${U.icon('left')} Journal</a></div>`}
    <article class="jentry-page">
      <div class="toolbar">
        ${prev ? `<a class="btn sm ghost" href="#open-${prev.id}" aria-label="Previous entry">${U.icon('left')} ${U.esc(U.fmtDate(prev.date))}</a>` : ''}
        <span class="grow"></span><span class="muted small" id="jsaved">Saved</span>
        ${next ? `<a class="btn sm ghost" href="#open-${next.id}" aria-label="Next entry">${U.esc(U.fmtDate(next.date))} ${U.icon('right')}</a>` : ''}
      </div>
      <p class="j-date">${U.esc(U.fmtLong(e.date))}${e.kind === 'daily' ? ' · daily page' : ''}</p>
      <label class="sr" for="jt">Title</label><input id="jt" class="note-title j-title" value="${U.esc(e.title || '')}" placeholder="Title (optional)" data-input="j-title" data-id="${e.id}">
      <div class="j-meta">
        <div class="moods" role="radiogroup" aria-label="Mood">${M.MOODS.map(([k, l]) => `<button role="radio" aria-checked="${e.mood === k}" class="mood-b mood-${k} ${e.mood === k ? 'on' : ''}" data-act="j-mood" data-id="${e.id}" data-m="${k}">${l}</button>`).join('')}</div>
        <label class="check-line small"><input type="checkbox" data-act="j-private" data-id="${e.id}" ${e.private ? 'checked' : ''}> ${U.icon('lock')} Private entry</label>
        <label class="check-line small"><input type="checkbox" data-act="j-useq" data-id="${e.id}" ${showQ ? 'checked' : ''}> Reflection questions</label>
      </div>
      ${showQ ? `<section class="jq">${QUESTIONS.map((q, i) => `<div class="fld"><label for="jq${i}">${U.esc(q)}</label><textarea id="jq${i}" rows="2" data-change="j-answer" data-id="${e.id}" data-i="${i}">${U.esc((e.answers || {})[i] || '')}</textarea></div>`).join('')}</section>` : ''}
      ${UI.editor(e.html, { id: e.id, placeholder: showQ ? 'Anything else, in your own words…' : 'Write freely. No structure needed.', minimal: true })}
      <div class="grid2" style="margin-top:14px">
        <div class="fld"><label for="jd">Date</label><input id="jd" type="date" value="${U.esc(e.date)}" data-change="j-field" data-id="${e.id}" data-k="date"></div>
        <div class="fld"><label for="jg">Tags <span class="hint">comma separated</span></label><input id="jg" value="${U.esc((e.tags || []).join(', '))}" data-change="j-field" data-id="${e.id}" data-k="tags"></div>
        <div class="fld"><label for="jc">Category</label><select id="jc" data-change="j-field" data-id="${e.id}" data-k="category">${UI.opts([['', 'None'], ...M.journalCats().map((c) => [c, c]), ['+', 'New category…']], e.category || '')}</select></div>
        <div class="fld"><span class="fl">How was it? <span class="hint">optional</span></span>${UI.stars(e.rating, 'j-rate', e.id)}</div>
        <div class="fld"><label for="jp">Related projects</label>${chips(e, 'projectIds')}<select id="jp" data-change="j-rel" data-id="${e.id}" data-k="projectIds"><option value="">Link a project…</option>${M.projects(true).filter((p) => !(e.projectIds || []).includes(p.id)).map((p) => `<option value="${p.id}">${U.esc(p.title)}</option>`).join('')}</select></div>
        <div class="fld"><label for="jm">Related activities</label>${chips(e, 'mediaIds')}<select id="jm" data-change="j-rel" data-id="${e.id}" data-k="mediaIds"><option value="">Link something you did…</option><optgroup label="Library">${M.media(true).filter((r) => !(e.mediaIds || []).includes(r.id)).map((r) => `<option value="${r.id}">${U.esc(U.clip(r.title, 60))}</option>`).join('')}</optgroup><optgroup label="Tasks completed recently">${S.live('task').filter((t) => t.completedAt && !(e.mediaIds || []).includes(t.id)).sort(U.byKey('completedAt', -1)).slice(0, 20).map((t) => `<option value="${t.id}">${U.esc(U.clip(t.title, 60))}</option>`).join('')}</optgroup></select></div>
      </div>
      <div class="dr-sec" style="margin-top:14px"><h3>Attachments</h3>${UI.attachments(e)}</div>
      <p class="muted small">Written ${U.esc(U.fmtStamp(e.createdAt))} · edited ${U.esc(U.fmtStamp(e.updatedAt))}</p>
      <button class="btn sm ghost" data-act="j-trash" data-id="${e.id}">${U.icon('trash')} Delete entry</button>
    </article>`;
  }
  const chips = (e, k) => ((e[k] || []).length ? `<div class="chips">${e[k].map((id) => { const r = S.get(id); return `<span class="chip">${r && !r.deleted ? `<a href="#open-${id}">${U.esc(U.clip(M.displayTitle(r), 40))}</a>` : 'Deleted item'} <button class="icon-btn sm" data-act="j-unrel" data-id="${e.id}" data-k="${k}" data-r="${id}" aria-label="Unlink">${U.icon('x')}</button></span>`; }).join('')}</div>` : '');
  V.after = (main, arg) => {
    const root = main.querySelector('.jentry-page .rte'); if (!root) { if (!V.unlocked()) setTimeout(() => document.getElementById('jpw')?.focus(), 30); return; }
    const id = root.dataset.rte;
    ed = UI.bindEditor(root, UI.guard((html) => { const cur = S.get(id); if (cur && cur.html !== html) S.put({ ...M.clone(cur), html }); const s = document.getElementById('jsaved'); if (s) s.textContent = 'Saved'; }));
    ed.el.addEventListener('input', () => { const s = document.getElementById('jsaved'); if (s) s.textContent = 'Saving…'; });
    HQ.app.flushers.add(() => ed && ed.flush());
  };
  V.soft = () => (ed && document.querySelector('.jentry-page') ? true : false);

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  const newEntry = (f) => S.put({ id: U.uid(), type: 'journal', title: '', html: '', date: U.today(), mood: '', tags: [], attachments: [], answers: {}, private: false, kind: 'entry', ...f });
  A['j-view'] = (el) => { st.view = el.dataset.v; history.replaceState(null, '', '#journal-' + st.view); HQ.app.arg = st.view; rr(); };
  A['j-daily'] = (el) => { const d = el.dataset.d; const e = daily(d) || newEntry({ date: d, kind: 'daily', useQuestions: !!el.dataset.q }); HQ.app.go('journal', e.id); };
  A['j-free'] = () => { const e = newEntry({}); HQ.app.go('journal', e.id); setTimeout(() => document.getElementById('jt')?.focus(), 50); };
  A['j-title'] = U.debounce((el) => { const c = S.get(el.dataset.id); if (c && c.title !== el.value) S.put({ ...M.clone(c), title: el.value }); }, 500);
  const keep = (id, f) => { ed && ed.flush(); S.put({ ...M.clone(S.get(id)), ...f }); rr(); };
  A['j-cat'] = (el) => { st.cat = el.value; rr(); };
  A['j-rate'] = (el) => { const e = S.get(el.dataset.id), n = +el.dataset.n; keep(e.id, { rating: e.rating === n ? null : n }); };
  A['j-rel'] = (el) => { if (!el.value) return; const e = S.get(el.dataset.id), k = el.dataset.k; keep(e.id, { [k]: [...new Set([...(e[k] || []), el.value])] }); };
  A['j-unrel'] = (el) => { const e = S.get(el.dataset.id), k = el.dataset.k; keep(e.id, { [k]: (e[k] || []).filter((x) => x !== el.dataset.r) }); };
  /* Begin an entry from a completed project, a Library item or a reward. */
  A['j-from'] = (el) => { const { project, media, reward } = el.dataset, r = S.get(project || media || reward); const e = newEntry({ title: r.title, category: project ? 'Achievements' : 'Memorable moments', projectIds: project ? [project] : [], mediaIds: media ? [media] : [] }); UI.drawer.close(); HQ.app.go('journal', e.id); };
  A['j-field'] = async (el) => { if (el.dataset.k === 'category' && el.value === '+') { const v = await UI.form('New category', [{ name: 'n', label: 'Name', required: true, autofocus: true }], 'Add'); if (!v) return rr(); return keep(el.dataset.id, { category: M.addToList('journal', v.n, M.journalCats()) }); } const c = M.clone(S.get(el.dataset.id)); const k = el.dataset.k; if (k === 'date' && !U.isDate(el.value)) { el.value = c.date; throw new HQ.ValidationError('Choose a valid date.'); } c[k] = k === 'tags' ? U.parseTags(el.value) : el.value; S.put(c); };
  A['j-answer'] = (el) => { const c = M.clone(S.get(el.dataset.id)); c.answers = { ...(c.answers || {}), [el.dataset.i]: el.value }; S.put(c); };
  A['j-mood'] = (el) => { const c = M.clone(S.get(el.dataset.id)); c.mood = c.mood === el.dataset.m ? '' : el.dataset.m; S.put(c); ed && ed.flush(); rr(); };
  A['j-private'] = (el) => { const c = M.clone(S.get(el.dataset.id)); c.private = el.checked; S.put(c); UI.toast(el.checked ? 'Marked private: hidden in lists and never searched' : 'No longer marked private'); };
  A['j-useq'] = (el) => { ed && ed.flush(); const c = M.clone(S.get(el.dataset.id)); c.useQuestions = el.checked; S.put(c); rr(); };
  A['j-trash'] = (el) => { const id = el.dataset.id; ed && ed.flush(); M.trash(id); st.view = 'list'; HQ.app.go('journal', 'list'); UI.toast('Entry moved to Trash', { undo: () => M.restore(id) }); };
  A['j-q'] = U.debounce((el) => { st.q = el.value; rr(); }, 200);
  A['j-lock'] = () => { st.unlocked = false; rr(); };
  A['j-unlock'] = async () => {
    const v = document.getElementById('jpw').value; const h = await U.sha256('guerra-hq:' + v);
    if (h !== M.settings().journalHash) { document.getElementById('jpw').value = ''; throw new HQ.ValidationError('That passcode does not match.'); }
    st.unlocked = true; rr();
  };
  A['j-setpw'] = async (el) => {
    const a = el.elements.a.value, b = el.elements.b.value;
    if (a.length < 4) throw new HQ.ValidationError('Use at least 4 characters.');
    if (a !== b) throw new HQ.ValidationError('The two passcodes do not match.');
    M.saveSettings({ journalHash: await U.sha256('guerra-hq:' + a) }); st.unlocked = true;
    UI.toast('Passcode set. The journal will open locked next time.'); rr();
  };
  A['j-clearpw'] = async () => { if (await UI.confirm('Remove passcode?', 'The journal will open without asking for a passcode.', 'Remove')) { M.saveSettings({ journalHash: '' }); UI.toast('Passcode removed'); } };
  /* the calendar grid inside the journal uses these */
  A['j-cal'] = (el) => { const d = +el.dataset.d; st.month = d === 0 ? U.today().slice(0, 7) : U.addMonths(st.month + '-01', d).slice(0, 7); rr(); };
  A['j-cal-day'] = (el, ev) => { const e = daily(el.dataset.date); if (e) HQ.app.go('journal', e.id); else A['j-daily']({ dataset: { d: el.dataset.date } }); };
})();
