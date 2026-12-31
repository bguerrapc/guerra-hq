/* Guerra HQ — the Journal's timeline and year in review. Both read what is already recorded; nothing is invented, and private entries stay out of the review. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, Q = HQ.quest;
  const T = (HQ.memories = {});
  const st = { year: '', month: '', cat: '', tag: '', kinds: new Set(), n: 60, review: String(new Date().getFullYear()) };
  const KINDS = [['entry', 'Journal entries', 'journal'], ['milestone', 'Milestones', 'milestone'], ['achievement', 'Achievements', 'star'], ['project', 'Completed projects', 'projects'], ['library', 'Library', 'library']];
  const names = (ids) => (ids || []).map(S.get).filter((x) => x && !x.deleted).map((x) => M.displayTitle(x)).join(', ');

  const all = () => [
    ...S.live('journal').filter((e) => !e.archived).map((e) => ({ kind: 'entry', id: e.id, date: e.date, at: e.createdAt, title: e.private ? 'Private entry' : M.displayTitle(e), cat: e.category || '', tags: e.private ? [] : e.tags || [], note: e.private ? '' : [e.category, e.rating ? `${e.rating} of 5` : '', names(e.projectIds), names(e.mediaIds)].filter(Boolean).join(' · '), text: e.private ? '' : U.clip(U.htmlToText(e.html), 160) })),
    ...Q.events({ types: ['milestone', 'project', 'achievement', 'level'] }).map((e) => ({ kind: e.type === 'level' ? 'achievement' : e.type, id: e.type === 'achievement' || e.type === 'level' ? '' : e.refId, date: e.date, at: e.at, title: e.title, cat: '', tags: (S.get(e.refId) || {}).tags || [], note: e.meta })),
    ...S.live('activity').filter((a) => ['finished', 'manual'].includes(a.what)).map((a) => ({ kind: 'library', id: S.get(a.mediaId) ? a.mediaId : '', date: a.date, at: a.at, title: a.title, cat: '', tags: a.tags || [], note: a.category })),
  ].filter((x) => x.date).sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1));

  T.timeline = () => {
    const xs = all(), years = [...new Set(xs.map((x) => x.date.slice(0, 4)))], cats = [...new Set(xs.map((x) => x.cat).filter(Boolean))].sort(), tags = [...new Set(xs.flatMap((x) => x.tags))].sort();
    const on = xs.filter((x) => (!st.year || x.date.slice(0, 4) === st.year) && (!st.month || x.date.slice(5, 7) === st.month) && (!st.cat || x.cat === st.cat) && (!st.tag || x.tags.includes(st.tag)) && (!st.kinds.size || st.kinds.has(x.kind)));
    const by = new Map(); for (const x of on.slice(0, st.n)) { const k = x.date.slice(0, 7); by.set(k, [...(by.get(k) || []), x]); }
    const sel = (k, l, opts) => `<div class="fld"><label for="tm-${k}">${l}</label><select id="tm-${k}" data-change="tm-f" data-k="${k}">${UI.opts([['', 'All'], ...opts], st[k])}</select></div>`;
    return `<div class="filters">${sel('year', 'Year', years.map((y) => [y, y]))}${sel('month', 'Month', U.MONL.map((m, i) => [String(i + 1).padStart(2, '0'), m]))}${sel('cat', 'Category', cats.map((c) => [c, c]))}${sel('tag', 'Tag', tags.map((t) => [t, '#' + t]))}</div>
      <div class="chips" style="margin-bottom:14px" role="group" aria-label="What to show">${KINDS.map(([k, l]) => `<button class="chip ${st.kinds.has(k) ? 'on' : ''}" aria-pressed="${st.kinds.has(k)}" data-act="tm-kind" data-k="${k}">${l}</button>`).join('')}</div>
      ${on.length ? `<ol class="tline">${[...by.entries()].map(([ym, g]) => `<li><h3>${U.MONL[+ym.slice(5) - 1]} ${ym.slice(0, 4)}</h3><ul>${g.map((x) => `<li class="ev">${U.icon(KINDS.find((k) => k[0] === x.kind)[2])}<span class="tm-d muted small">${+x.date.slice(8)}</span>${x.id ? `<a class="linkish" href="#open-${x.id}" data-keep="1">${U.esc(x.title)}</a>` : `<span>${U.esc(x.title)}</span>`}${x.note ? `<span class="muted small">${U.esc(x.note)}</span>` : ''}${x.text ? `<span class="tm-x muted small">${U.esc(x.text)}</span>` : ''}</li>`).join('')}</ul></li>`).join('')}</ol>${on.length > st.n ? `<button class="btn" data-act="tm-more">Show more</button>` : ''}`
      : UI.empty('Nothing here yet', xs.length ? 'Try removing a filter.' : 'Entries, milestones, completed projects and finished Library items gather here by month.')}`;
  };

  /* ---------- year in review ---------- */
  const saved = (y) => { const r = S.get('jyear-' + y); return r && !r.deleted ? r : null; };
  T.year = () => {
    const now = new Date().getFullYear(); const years = [...new Set([String(now), ...all().map((x) => x.date.slice(0, 4))])].sort().reverse(); const y = st.review, r = saved(y), facts = M.yearFacts(y);
    return `<div class="toolbar"><label class="check-line">Year <select data-change="yr-year">${UI.opts(years.map((x) => [x, x]), y)}</select></label></div>
      ${r ? `<section class="card"><p>You saved a review of ${y} on ${U.esc(U.fmtStamp(r.createdAt))}. It is an ordinary entry you can keep editing.</p><div class="chips"><a class="btn primary" href="#open-${r.id}" data-keep="1">${U.icon('edit')} Open it</a><button class="btn" data-act="yr-export">${U.icon('download')} Export as Markdown</button><button class="btn ghost" data-act="yr-draft">Start again from the records</button></div></section>`
      : `<section class="card"><p>A first draft made only from what is recorded for ${y}. You can change every word before saving it. Private journal entries are never used.</p>${facts.length ? `<div class="chips"><button class="btn primary" data-act="yr-draft">${U.icon('edit')} Edit and save</button><button class="btn" data-act="yr-export">${U.icon('download')} Export as Markdown</button></div>` : ''}</section>`}
      ${facts.length ? `<div class="yr section">${facts.map((f) => `<section class="card"><h2>${U.esc(f.title)}</h2><ul class="plain">${f.items.map((i) => `<li>${U.esc(i)}</li>`).join('')}</ul></section>`).join('')}</div>` : UI.empty(`Nothing recorded for ${y}`, 'Completed projects, milestones, finished books and films, experiences and goals appear here as you record them.')}`;
  };
  A['tm-f'] = (el) => { st[el.dataset.k] = el.value; st.n = 60; HQ.app.render(true); };
  A['tm-kind'] = (el) => { const k = el.dataset.k; st.kinds.has(k) ? st.kinds.delete(k) : st.kinds.add(k); HQ.app.render(true); };
  A['tm-more'] = () => { st.n += 100; HQ.app.render(true); };
  A['yr-year'] = (el) => { st.review = el.value; el.blur(); HQ.app.render(true); };
  A['yr-export'] = async () => { const y = st.review, r = saved(y); const md = `# ${r ? r.title : `${y} in review`}\n\n${HQ.htmlToMd(r ? r.html : M.yearHtml(y))}\n`; await S.save(`year-in-review-${y}.md`, md, 'text/markdown'); UI.toast('Exported'); };
  /* The draft opens in an editor first; it becomes an entry only when it is saved. */
  A['yr-draft'] = () => {
    const y = st.review, r = saved(y); let ed = null;
    UI.modal({ title: `${y} in review`, wide: true, body: `<div class="fld"><label for="yrT">Title</label><input id="yrT" value="${U.esc(r ? r.title : `${y} in review`)}"></div><div class="yr-ed" style="margin-top:12px">${UI.editor(M.yearHtml(y), { id: 'yr' })}</div>${r ? '<p class="small muted">Saving replaces the review you saved before.</p>' : ''}`, onOpen: (root) => { ed = UI.bindEditor(root.querySelector('.rte'), () => {}); },
      actions: [{ label: 'Cancel' }, { label: 'Save to the Journal', kind: 'primary', onClick: (root) => { const old = r && M.clone(r); const base = r ? M.clone(r) : { id: 'jyear-' + y, type: 'journal', tags: [], attachments: [], answers: {}, mood: '', private: false, date: +y === new Date().getFullYear() ? U.today() : `${y}-12-31`, category: '', projectIds: [], mediaIds: [], rating: null, createdAt: U.nowIso() }; S.put({ ...base, kind: 'year', deleted: false, archived: false, title: root.querySelector('#yrT').value.trim() || `${y} in review`, html: U.sanitize(ed.el.innerHTML) }); UI.toast('Saved to your Journal', { undo: () => (old ? S.put(old) : S.purge('jyear-' + y)) }); } }] });
  };
})();
