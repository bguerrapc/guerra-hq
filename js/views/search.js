/* Guerra HQ — global search & retrieval across every section. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const TYPES = [['task', 'Tasks'], ['objective', 'Objectives'], ['project', 'Projects'], ['note', 'Notes'], ['cltpl', 'Checklists'], ['clrun', 'Checklist runs'], ['inbox', 'Brain Dump'], ['event', 'Appointments'], ['ref', 'References'], ['idea', 'Ideas'], ['day', 'Daily plans'], ['media', 'Library'], ['money', 'Finance'], ['goal', 'Financial goals'], ['reward', 'Store'], ['journal', 'Journal']];
  const f = { types: new Set(), from: '', to: '', tag: '', category: '', archived: true, journal: false };
  const V = (HQ.views.search = { title: 'Search', query: '' });

  V.remember = (q) => { q = q.trim(); if (!q) return; const s = M.settings(); const list = [q, ...(s.recentSearches || []).filter((x) => x !== q)].slice(0, 8); if (JSON.stringify(list) !== JSON.stringify(s.recentSearches)) M.saveSettings({ recentSearches: list }); };
  const journalOk = () => !!HQ.views.journal && (!M.settings().journalHash || (HQ.views.journal.unlocked && HQ.views.journal.unlocked()));
  const hl = (s, q) => { let out = U.esc(s); for (const t of U.norm(q).split(/\s+/).filter((x) => x.length > 1)) { const re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'); out = out.replace(re, '<mark>$1</mark>'); } return out; };

  function results() {
    const q = V.query.trim();
    if (!q && !f.tag) return '';
    const rs = M.search(q, { types: [...f.types], from: f.from, to: f.to, tag: f.tag, category: f.category, archived: f.archived, journal: f.journal && journalOk() });
    if (!rs.length) return UI.empty('No matches', f.types.size || f.from || f.to || f.tag || f.category ? 'Try removing a filter.' : 'Try fewer or different words. Search looks inside titles, text, tags, checklists and attachment names.');
    const by = {}; rs.forEach((x) => (by[x.r.type] = (by[x.r.type] || 0) + 1));
    return `<p class="muted small">${U.plural(rs.length, 'result')} · ${Object.entries(by).map(([k, n]) => `${n} ${M.typeLabel[k] ? M.typeLabel[k].toLowerCase() : k}`).join(', ')}</p>
      <ul class="results">${rs.map(({ r, snippet }) => `<li class="res"><a href="#open-${r.id}" data-keep="1">
        <span class="where"><span class="kind">${U.esc(M.typeLabel[r.type] || r.type)}</span>${U.esc(M.where(r))}${r.deleted ? ' · in Trash' : ''}</span>
        <span class="t">${hl(M.displayTitle(r), q)}</span>${snippet ? `<span class="sn">${hl(snippet, q)}</span>` : ''}</a></li>`).join('')}</ul>`;
  }
  V.update = () => { const b = document.getElementById('sres'); if (b) b.innerHTML = results(); };

  V.render = () => {
    const tags = M.allTags(); const s = M.settings();
    return `<header class="ph"><div><h1>Search</h1><p>Everything you have stored, in one place. Results show where each item lives.</p></div></header>
    <form class="quick-add" data-submit="s-go"><label for="sq" class="sr">Search</label><input id="sq" type="search" value="${U.esc(V.query)}" placeholder="Words from anywhere: titles, text, tags, checklist items, file names" data-input="s-input" autofocus><button class="btn primary" type="submit">Search</button></form>
    <div class="chips" style="margin-bottom:12px" aria-label="Content types">${TYPES.filter(([k]) => k !== 'journal' || HQ.views.journal).map(([k, l]) => `<button class="chip ${f.types.has(k) ? 'on' : ''}" aria-pressed="${f.types.has(k)}" data-act="s-type" data-k="${k}">${l}</button>`).join('')}</div>
    <div class="filters">
      <div class="fld"><label for="sf">From</label><input id="sf" type="date" value="${f.from}" data-change="s-f" data-k="from"></div>
      <div class="fld"><label for="st">To</label><input id="st" type="date" value="${f.to}" data-change="s-f" data-k="to"></div>
      <div class="fld"><label for="stg">Tag</label><select id="stg" data-change="s-f" data-k="tag"><option value="">Any tag</option>${tags.map(([t, n]) => `<option value="${U.esc(t)}" ${f.tag === t ? 'selected' : ''}>#${U.esc(t)} (${n})</option>`).join('')}</select></div>
      <div class="fld"><label for="sc">Category</label><input id="sc" value="${U.esc(f.category)}" data-change="s-f" data-k="category" placeholder="Any"></div>
    </div>
    <div class="toolbar"><label class="check-line small"><input type="checkbox" data-act="s-arch" ${f.archived ? 'checked' : ''}> Include archived</label>
      ${HQ.views.journal ? `<label class="check-line small"><input type="checkbox" data-act="s-journal" ${f.journal ? 'checked' : ''} ${journalOk() ? '' : 'disabled'}> Include my journal${journalOk() ? '' : ' (unlock the Journal first)'}</label>` : ''}
      ${f.types.size || f.from || f.to || f.tag || f.category ? '<button class="btn sm ghost" data-act="s-clear">Clear filters</button>' : ''}</div>
    ${(s.recentSearches || []).length && !V.query ? `<div class="section"><h3 class="group-h">Recent searches</h3><div class="chips">${s.recentSearches.map((q) => `<button class="chip" data-act="s-recent" data-q="${U.esc(q)}">${U.esc(q)}</button>`).join('')}<button class="btn sm ghost" data-act="s-forget">Clear</button></div></div>` : ''}
    <div id="sres" class="section">${results()}</div>`;
  };
  V.after = () => { const g = document.getElementById('gq'); if (g && document.activeElement !== g) g.value = V.query; };

  A['s-go'] = () => { V.query = document.getElementById('sq').value; V.remember(V.query); HQ.app.render(true); };
  A['s-input'] = U.debounce((el) => { V.query = el.value; V.update(); }, 180);
  A['s-type'] = (el) => { const k = el.dataset.k; f.types.has(k) ? f.types.delete(k) : f.types.add(k); if (k === 'journal' && f.types.has(k)) f.journal = true; HQ.app.render(true); };
  A['s-f'] = (el) => { f[el.dataset.k] = el.value.trim(); HQ.app.render(true); };
  A['s-arch'] = (el) => { f.archived = el.checked; HQ.app.render(true); };
  A['s-journal'] = (el) => { f.journal = el.checked; HQ.app.render(true); };
  A['s-clear'] = () => { f.types.clear(); f.from = f.to = f.tag = f.category = ''; HQ.app.render(true); };
  A['s-recent'] = (el) => { V.query = el.dataset.q; HQ.app.render(true); };
  A['s-forget'] = () => M.saveSettings({ recentSearches: [] });
  A['tag'] = (el) => { f.tag = el.dataset.tag; V.query = ''; UI.drawer.close(); HQ.app.go('search'); };
})();
