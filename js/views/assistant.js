/* Guerra HQ — Assistant: think a thought through, organise the Brain Dump, translate faithfully. Suggestions only; you apply them. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, X = HQ.ext;
  const V = (HQ.views.assistant = { title: 'GUERRA BRAIN' });
  const st = { tab: 'think', busy: '', think: null, thought: '', sugg: [], text: '', sum: null, why: null, tr: { from: 'auto', to: 'English', text: '', out: '', note: '' } };
  const TABS = [['think', 'Think it through'], ['organize', 'Organize Brain Dump'], ['sum', 'Summarize'], ['translate', 'Translate']];
  const KL = { task: 'Task', project: 'Project', note: 'Note', idea: 'Idea', reference: 'Reference', waiting: 'Waiting', journal: 'Journal', archive: 'Archive' };

  V.render = (arg) => {
    if (TABS.some((t) => t[0] === arg)) st.tab = arg; else if (!arg) st.tab = st.tab || 'think';
    return `<header class="ph"><div><h1>GUERRA BRAIN</h1><p>${X.mode() === 'model' ? 'Asks the language model on your own computer, and falls back to its built-in rules when the computer is off. Nothing leaves your private network.' : 'Works with built-in rules and word lists in Portuguese and English. It runs on this device and sends nothing anywhere.'} It suggests; you decide.</p></div></header>
      <div class="toolbar"><div class="seg" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${st.tab === k ? 'on' : ''}" aria-selected="${st.tab === k}" data-act="as-tab" data-t="${k}">${l}</button>`).join('')}</div></div>
      ${X.mode() === 'off' ? UI.empty('Assistance is off', 'You can turn it on in Settings.', '<a class="btn sm" href="#settings">Open Settings</a>') : st.tab === 'think' ? think() : st.tab === 'sum' ? summarize() : st.tab === 'organize' ? organize() : translate()}`;
  };
  const busy = (k) => st.busy === k;
  const spin = (k, label) => (busy(k) ? `<span class="muted small" role="status">${U.icon('clock')} ${label}…</span>` : '');

  function think() {
    const r = st.think; const projects = M.projects().filter((p) => ['active', 'planning'].includes(p.status));
    return `<div class="cols"><div><section class="card"><div class="card-h"><h2>${U.icon('idea')} A thought, a worry, a plan</h2></div>
      <textarea id="asT" rows="5" placeholder="e.g. Preciso preparar a banca de quinta e ainda revisar o artigo do congresso…" data-input="as-thought">${U.esc(st.thought)}</textarea>
      <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap"><button class="btn primary" data-act="as-think" ${st.busy ? 'disabled' : ''}>${U.icon('right')} Break it down</button><button class="btn ghost" data-act="as-capture">Just capture it</button>${spin('think', 'Thinking')}</div></section>
      ${r ? `<section class="card section"><div class="card-h"><h2>Next steps</h2></div><p>${U.esc(r.summary || '')}</p>${source()}
        ${(r.steps || []).length ? `<ul class="as-steps">${r.steps.map((s, i) => `<li><label><input type="checkbox" class="as-step" data-i="${i}" checked> <b>${U.esc(s.title)}</b>${s.dueDate && U.isDate(s.dueDate) ? ` <span class="muted small">by ${U.esc(U.fmtDate(s.dueDate))}</span>` : ''}${s.minutes ? ` <span class="muted small">~${U.esc(U.fmtMin(s.minutes))}</span>` : ''}</label></li>`).join('')}</ul>
        <div class="quick-add" style="margin-top:10px"><label class="sr" for="asP">Project</label><select id="asP"><option value="">No project</option>${projects.map((p) => `<option value="${p.id}">${U.esc(M.displayTitle(p))}</option>`).join('')}</select><button class="btn primary" data-act="as-add-steps">Add checked as tasks</button></div>` : ''}
        ${r.question ? `<p class="small muted" style="margin-top:12px">${U.icon('idea')} ${U.esc(r.question)}</p>` : ''}</section>` : ''}
      </div><div><section class="card"><div class="card-h"><h2>How it works</h2></div><p class="small">The assistant splits what you type into actions (it looks for verbs and phrases like “preciso”, “tenho que”, “need to”), picks out dates you wrote (“amanhã”, “quinta”, “10/12”) and rough durations. Nothing is added until you press a button, and dates are only used if you mentioned them.</p></section></div></div>`;
  }
  const source = () => (st.why ? `<p class="small muted" data-src="${st.why.source}">${U.esc(st.why.note)}</p>` : '');
  function summarize() {
    const r = st.sum, notes = S.live('note').filter((n) => !n.archived).sort(U.byKey('updatedAt', -1)).slice(0, 200), a = r && r.actions;
    return `<div class="cols"><div><section class="card"><div class="card-h"><h2>${U.icon('notes')} A text, a note or an e-mail</h2></div><textarea id="asS" rows="10" placeholder="Paste the text here" data-input="as-text" aria-label="Text to summarise">${U.esc(st.text)}</textarea>
      <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap"><button class="btn primary" data-act="as-sum" ${st.busy ? 'disabled' : ''}>Summarize</button>${notes.length ? `<select data-change="as-from-note" aria-label="Use a note" style="width:auto;max-width:240px"><option value="">Use a note…</option>${notes.map((n) => `<option value="${n.id}">${U.esc(M.displayTitle(n))}</option>`).join('')}</select>` : ''}${spin('sum', 'Reading')}</div></section></div>
      <div>${r ? `<section class="card"><div class="card-h"><h2>Summary</h2></div><p>${U.esc(r.summary)}</p>${r.points.length ? `<ul>${r.points.map((p) => `<li>${U.esc(p)}</li>`).join('')}</ul>` : ''}${r.quoted ? '<p class="small muted">These are the text’s own sentences, picked out and not rewritten.</p>' : ''}${source()}
        ${a.actions.length ? `<h3 class="group-h">Possible tasks</h3><ul class="mini">${a.actions.map((x, i) => `<li><span class="t">${U.esc(x.title)}${x.dueDate ? ` <span class="muted small">by ${U.esc(U.fmtDate(x.dueDate))}</span>` : ''}</span><button class="btn sm" data-act="as-sum-task" data-i="${i}">Add task</button></li>`).join('')}</ul>` : ''}${a.dates.length ? `<h3 class="group-h">Dates mentioned</h3><ul class="mini">${a.dates.map((x, i) => `<li><span class="t">${U.esc(x.what)}</span><span class="m">${U.esc(U.fmtDate(x.date))}${x.time ? ' ' + x.time : ''}</span><button class="btn sm ghost" data-act="as-sum-date" data-i="${i}">Add to calendar</button></li>`).join('')}</ul>` : ''}</section>` : `<section class="card"><p class="small muted" style="margin:0">Paste an e-mail to find what it asks of you and the dates it names. Nothing is added until you press a button.</p></section>`}</div></div>`;
  }
  function organize() {
    const open = M.inboxOpen();
    return `<section class="card"><div class="card-h"><h2>${U.icon('inbox')} Brain Dump · ${U.plural(open.length, 'open item')}</h2><div style="display:flex;gap:8px;align-items:center">${spin('org', 'Reading your items')}<button class="btn primary" data-act="as-organize" ${!open.length || st.busy ? 'disabled' : ''}>Suggest how to organise</button></div></div>
      <p class="small muted">Up to 25 items at a time. Each suggestion keeps every word of the original; you can apply, skip, or open the item.</p>
      ${st.sugg.length ? source() : ''}${st.sugg.length ? `<div style="display:flex;gap:8px;margin:8px 0"><button class="btn" data-act="as-apply-all">Apply all ${st.sugg.length}</button><button class="btn ghost" data-act="as-clear">Clear</button></div>
      <ul class="as-sugg">${st.sugg.map((s, i) => { const r = S.get(s.id); return r ? `<li><div><span class="tag">${U.esc(KL[s.kind] || s.kind)}</span> <b>${U.esc(s.title || '')}</b>${U.isDate(s.dueDate) ? ` <span class="muted small">by ${U.esc(U.fmtDate(s.dueDate))}</span>` : ''}${(s.tags || []).length ? ' ' + s.tags.map((t) => `<span class="muted small">#${U.esc(t)}</span>`).join(' ') : ''}
        <p class="small muted">${U.esc(U.clip(r.title || r.body, 160))}${s.reason ? ' · ' + U.esc(s.reason) : ''}</p></div>
        <div class="q-act"><select data-change="as-kind" data-i="${i}" aria-label="Kind">${X.KINDS.map((k) => `<option value="${k}" ${k === s.kind ? 'selected' : ''}>${KL[k]}</option>`).join('')}</select><button class="btn sm primary" data-act="as-apply" data-i="${i}">Apply</button><button class="btn sm ghost" data-act="as-skip" data-i="${i}">Skip</button></div></li>` : ''; }).join('')}</ul>` : open.length ? '' : UI.empty('Brain Dump is clear', 'Nothing waiting to be organised.')}</section>`;
  }
  const TRN = { none: 'This browser has no built-in translator, so translation is off. It works in Chrome 138 or newer on a computer, which translates on the device itself.', blocked: 'The browser has a translator, but it is not allowed inside this page. Open Headquarters in its own Chrome window, or install it as an app, to translate.', unavailable: 'The browser’s translator does not offer Portuguese ↔ English here.', downloadable: 'Uses the browser’s own on-device translator. The first time, Chrome downloads its language pack once; after that it works offline.', downloading: 'Chrome is downloading its language pack; translation works when it finishes.', available: 'Uses the browser’s own on-device translator. Your text never leaves this computer.' };
  const trNote = () => { if (st.trAvail === undefined) { st.trAvail = null; HQ.brain.canTranslate('pt', 'en').then((v) => { st.trAvail = v; if (HQ.app.view === 'assistant' && st.tab === 'translate') rr(); }); } return st.trAvail ? `<p class="small muted" style="margin-top:10px">${U.esc(TRN[st.trAvail] || '')}</p>` : ''; };
  function translate() {
    const t = st.tr; const notes = S.live('note').filter((n) => !n.archived).sort(U.byKey('updatedAt', -1)).slice(0, 200);
    const g = (M.settings().glossary || '');
    return `<div class="tr-grid"><section class="card"><div class="tr-bar"><label>From <select data-change="as-tr" data-k="from">${UI.opts(X.LANGS, t.from)}</select></label><button class="icon-btn" data-act="as-swap" aria-label="Swap languages" title="Swap">⇄</button><label>To <select data-change="as-tr" data-k="to">${UI.opts(X.LANGS.slice(1), t.to)}</select></label></div>
        <textarea id="asTr" rows="12" placeholder="Paste or type the text to translate" data-input="as-tr-text">${U.esc(t.text)}</textarea>
        <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap"><button class="btn primary" data-act="as-translate" ${st.busy ? 'disabled' : ''}>Translate</button>${spin('tr', 'Translating')}</div>${trNote()}</section>
      <section class="card"><div class="card-h"><h2>Translation</h2>${t.out ? '<button class="btn sm" data-act="as-copy">Copy</button>' : ''}</div><div class="tr-out" id="asOut" aria-live="polite">${U.esc(t.out) || '<span class="muted">The faithful translation appears here: same meaning, same tone, nothing added or left out.</span>'}</div>
        ${t.out ? `<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm" data-act="as-tr-note">Save as a note</button><button class="btn sm ghost" data-act="as-tr-capture">Send to Brain Dump</button></div>` : ''}</section></div>
      <div class="grid2" style="margin-top:22px"><section class="card"><div class="card-h"><h2>${U.icon('notes')} Translate a note</h2></div><p class="small muted">Creates a translated copy next to the original, keeping its formatting, links and tags. The original is not changed.</p>
        <div class="quick-add"><label class="sr" for="asNote">Note</label><select id="asNote"><option value="">Choose a note…</option>${notes.map((n) => `<option value="${n.id}">${U.esc(M.displayTitle(n))}</option>`).join('')}</select><button class="btn" data-act="as-tr-notecopy" ${st.busy ? 'disabled' : ''}>Translate to ${U.esc(t.to)}</button></div>${spin('trn', 'Translating the note')}</section>
      <section class="card"><div class="card-h"><h2>Glossary</h2></div><p class="small muted">Terms that must always be translated the same way, one per line, like <code>banca = thesis committee</code>.</p><textarea rows="5" data-change="as-glossary" aria-label="Glossary">${U.esc(g)}</textarea></section></div>`;
  }

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  const run = async (k, fn) => { if (st.busy) return; st.busy = k; rr(); try { await fn(); } finally { st.busy = ''; rr(); } };
  A['as-tab'] = (el) => HQ.app.go('assistant', el.dataset.t);
  A['as-thought'] = (el) => { st.thought = el.value; };
  A['as-capture'] = () => { const v = st.thought.trim(); if (!v) throw new HQ.ValidationError('Write the thought first.'); M.capture(v); st.thought = ''; st.think = null; UI.toast('Captured to Brain Dump'); rr(); };
  A['as-think'] = () => { const v = st.thought.trim(); if (!v) throw new HQ.ValidationError('Write the thought first.'); return run('think', async () => { const r = await X.breakdown(v); st.think = r && typeof r === 'object' ? { summary: String(r.summary || ''), steps: (Array.isArray(r.steps) ? r.steps : []).filter((s) => s && s.title).slice(0, 8), question: r.question ? String(r.question) : '' } : null; st.why = X.last; }); };
  A['as-text'] = (el) => { st.text = el.value; };
  A['as-from-note'] = (el) => { const n = S.get(el.value); if (n) { st.text = U.htmlToText(U.sanitize(n.html).replace(/<\/(p|li|h[1-6]|div)>|<br>/g, '$&\n\n')).trim(); st.sum = null; rr(); } };
  A['as-sum'] = () => { if (!st.text.trim()) throw new HQ.ValidationError('Paste the text first.'); return run('sum', async () => { st.sum = await X.summarize(st.text.trim()); st.why = X.last; }); };
  A['as-sum-task'] = (el) => { const x = st.sum.actions.actions[+el.dataset.i]; M.newTask({ title: x.title.slice(0, 200), dueDate: x.dueDate || '' }); el.disabled = true; el.textContent = 'Added'; };
  A['as-sum-date'] = (el) => { const x = st.sum.actions.dates[+el.dataset.i]; S.put({ id: U.uid(), type: 'event', title: x.what.slice(0, 200) || 'Date', date: x.date, allDay: !x.time, start: x.time || '', end: '', kind: 'appointment', location: '', notes: '', recur: null, remindMin: '', checklistId: '', tags: [], archived: false, deleted: false }); el.disabled = true; el.textContent = 'Added'; };
  A['as-add-steps'] = () => {
    const pid = document.getElementById('asP').value; const idx = [...document.querySelectorAll('.as-step:checked')].map((x) => +x.dataset.i);
    if (!idx.length) throw new HQ.ValidationError('Check at least one step.');
    const recs = idx.map((i) => st.think.steps[i]).map((s) => M.newTask({ title: String(s.title).slice(0, 200), projectId: pid, dueDate: U.isDate(s.dueDate) ? s.dueDate : '', estMin: Number(s.minutes) > 0 ? Math.round(s.minutes) : '' }, { save: false }));
    S.tx(recs); UI.toast(`Added ${U.plural(recs.length, 'task')}`, { undo: () => recs.forEach((r) => S.purge(r.id)) }); st.think = null; st.thought = ''; rr();
  };
  A['as-organize'] = () => run('org', async () => { st.sugg = await X.organize(M.inboxOpen().slice(0, 25)); st.why = X.last; if (!st.sugg.length) UI.toast('No suggestions came back. Try again in a moment.', { kind: 'warn' }); });
  A['as-kind'] = (el) => { st.sugg[+el.dataset.i].kind = el.value; };
  A['as-apply'] = (el) => { const s = st.sugg[+el.dataset.i]; X.applySuggestion(s); st.sugg.splice(+el.dataset.i, 1); UI.toast(`Organised as ${KL[s.kind] || s.kind}`); rr(); };
  A['as-skip'] = (el) => { st.sugg.splice(+el.dataset.i, 1); rr(); };
  A['as-clear'] = () => { st.sugg = []; rr(); };
  A['as-apply-all'] = () => { let n = 0; for (const s of st.sugg) { if (S.get(s.id) && !S.get(s.id).processed) { X.applySuggestion(s); n++; } } st.sugg = []; UI.toast(`Organised ${U.plural(n, 'item')}. Originals stay in Brain Dump › processed.`); rr(); };
  A['as-tr'] = (el) => { st.tr[el.dataset.k] = el.value; };
  A['as-tr-text'] = (el) => { st.tr.text = el.value; };
  A['as-swap'] = () => { const t = st.tr; if (t.from === 'auto') t.from = t.to === 'English' ? 'Portuguese (Brazil)' : 'English'; [t.from, t.to] = [t.to, t.from]; if (t.out) { t.text = t.out; t.out = ''; } rr(); };
  A['as-translate'] = () => {
    const t = st.tr; if (!t.text.trim()) throw new HQ.ValidationError('Write or paste the text to translate.');
    return run('tr', async () => { t.out = ''; t.out = await X.translate(t.text, { from: t.from, to: t.to, glossary: M.settings().glossary || '', onProgress: (x) => { const o = document.getElementById('asOut'); if (o) o.textContent = `Getting the browser's language pack ready… ${Math.round(x * 100)}%`; } }); });
  };
  A['as-copy'] = async () => { try { await navigator.clipboard.writeText(st.tr.out); UI.toast('Copied'); } catch { UI.toast('Copy is not allowed here. Select the text and copy it.', { kind: 'warn' }); } };
  A['as-tr-note'] = () => { const n = M.newNote({ title: U.clip(st.tr.out.split('\n')[0], 80) || 'Translation', html: M.textToHtml(st.tr.out), tags: ['translation'] }); HQ.app.go('notes', n.id); };
  A['as-tr-capture'] = () => { M.capture(st.tr.out); UI.toast('Sent to Brain Dump'); };
  A['as-glossary'] = (el) => M.saveSettings({ glossary: el.value });
  A['as-tr-notecopy'] = () => {
    const id = document.getElementById('asNote').value; const n = S.get(id); if (!n) throw new HQ.ValidationError('Choose a note.');
    return run('trn', async () => {
      const g = M.settings().glossary || ''; const to = st.tr.to;
      const [title, html] = await Promise.all([X.translate(M.displayTitle(n), { to, glossary: g }), X.translate(n.html || '', { to, glossary: g, html: true })]);
      const c = M.newNote({ title: title.trim().slice(0, 200), html: U.sanitize(html), folderId: n.folderId || '', projectIds: [...(n.projectIds || [])], tags: [...new Set([...(n.tags || []), 'translation'])], noteType: n.noteType, translatedFrom: n.id });
      UI.toast('Translated copy created', { action: { label: 'Open', fn: () => HQ.app.go('notes', c.id) } });
    });
  };
})();
