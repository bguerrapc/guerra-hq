/* Guerra HQ — Learning, inside Projects: a learning path is a project that also has an area, a level and assessments. Its tasks, milestones, notes and focus time are the project's own. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, Q = HQ.quest;
  const L = (HQ.learning = {});
  const st = { cat: '' };
  const lv = (n) => (n ? `${n} ${M.label(M.LEVELS.map(([k, l]) => [k, l]), n)}` : 'not set');
  const mins = (s) => U.fmtMin(Math.round(s / 60)) || '0m';
  const levelBar = (l) => `<span class="lv5" role="img" aria-label="Level ${l.current || 'not set'}${l.target ? `, target ${l.target}` : ''}">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= (l.current || 0) ? 'on' : n <= (l.target || 0) ? 'to' : ''}"></i>`).join('')}</span>`;

  L.list = (status) => {
    const all = M.paths(true).filter((p) => !p.deleted), open = (p) => ['active', 'planning', 'on_hold'].includes(p.status) && !p.archived; const cats = [...new Set(all.map((p) => p.learning.category))].sort();
    const xs = all.filter((p) => (status === 'open' ? open(p) : status === 'all' || p.status === status) && (!st.cat || p.learning.category === st.cat)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
    return `${cats.length > 1 ? `<div class="chips" style="margin-bottom:14px" role="group" aria-label="Areas">${['', ...cats].map((c) => `<button class="chip ${st.cat === c ? 'on' : ''}" aria-pressed="${st.cat === c}" data-act="le-cat" data-c="${U.esc(c)}">${U.esc(c || 'All areas')}</button>`).join('')}</div>` : ''}
      ${xs.length ? `<div class="pgrid">${xs.map((p) => { const pr = M.pathProgress(p), next = (p.milestones || []).find((m) => !m.done); return `<a class="pcard" href="#open-${p.id}" data-keep="1"><span class="pcard-h"><b>${U.esc(p.title)}</b>${UI.statusPill(p.status, M.PROJECT_STATUS)}</span><span class="sn">${U.esc(p.learning.category)}</span><span class="prog" aria-label="${pr.pct}% complete"><i style="width:${pr.pct}%"></i></span><span class="trow-meta"><span>${pr.pct}%, ${U.esc(pr.how)}</span><span>${mins(Q.projectFocus(p.id).sec)} invested</span></span><span class="le-lv">${levelBar(p.learning)}<span class="muted small">${p.learning.current ? lv(p.learning.current) : 'Level not set'}${p.learning.target ? `, aiming for ${lv(p.learning.target)}` : ''}</span></span>${next ? `<span class="pcard-next">${U.icon('right')}Next: ${U.esc(next.title)}</span>` : ''}</a>`; }).join('')}</div>` : UI.empty('No learning paths here', 'A path is something you want to learn, with a level to reach and milestones on the way.', `<button class="btn sm primary" data-act="le-new">${U.icon('plus')} New learning path</button>`)}`;
  };

  /* the card on a path's own page */
  L.card = (p) => {
    const l = p.learning, pr = M.pathProgress(p), as = (l.assessments || []).slice().reverse(), media = M.linkedMedia(p.id), rest = M.media().filter((r) => !(r.projectIds || []).includes(p.id));
    return `<section class="card section"><div class="card-h"><h2>${U.icon('learn')} Learning</h2><button class="btn sm" data-act="le-assess" data-id="${p.id}">Assess my level</button></div>
      <div class="le-lv">${levelBar(l)}<span>${l.current ? `Level ${lv(l.current)}` : 'Level not set'}${l.target ? `<span class="muted">, aiming for ${lv(l.target)}</span>` : ''}</span></div>
      <div class="grid2" style="margin-top:12px"><div class="fld"><label for="leC">Area</label><select id="leC" data-change="le-field" data-id="${p.id}" data-k="category">${UI.opts([...M.learnCats().map((c) => [c, c]), ['+', 'New area…']], l.category)}</select></div><div class="fld"><label for="leT">Target level</label><select id="leT" data-change="le-field" data-id="${p.id}" data-k="target">${UI.opts([['', 'Not set'], ...M.LEVELS.map(([k, n]) => [k, `${k} ${n}`])], l.target || '')}</select></div></div>
      <div class="fld" style="margin-top:12px"><label for="leP">Overall progress <span class="hint">${U.esc(pr.how)}; leave empty to count milestones</span></label><input id="leP" type="number" min="0" max="100" value="${l.pct ?? ''}" placeholder="${pr.pct}" data-change="le-field" data-id="${p.id}" data-k="pct"></div>
      ${as.length ? `<h3 class="group-h">Assessments</h3><ul class="mini">${as.slice(0, 6).map((a) => `<li><span class="t">${U.esc(lv(a.level))}${a.note ? `: ${U.esc(a.note)}` : ''}</span><span class="m">${U.esc(U.fmtDate(Q.dOf(a.at), { rel: false }))}</span></li>`).join('')}</ul>` : ''}</section>
    <section class="card section"><div class="card-h"><h2>${U.icon('library')} From the Library</h2></div>${media.length ? `<ul class="mini">${media.map((r) => `<li><a class="t" href="#open-${r.id}">${U.esc(r.title)}</a><span class="m">${U.esc(M.mediaProgress(r) || M.label(M.MEDIA_STATUS, r.status))}</span><button class="icon-btn sm" data-act="le-unlink" data-id="${p.id}" data-m="${r.id}" aria-label="Unlink ${U.esc(r.title)}">${U.icon('x')}</button></li>`).join('')}</ul>` : '<p class="muted small">Books, courses, videos and podcasts you keep in the Library can be linked here. They are not copied.</p>'}
      <div class="chips" style="margin-top:8px">${rest.length ? `<select data-change="le-link" data-id="${p.id}" aria-label="Link something from the Library" style="width:auto;max-width:100%"><option value="">Link an item…</option>${rest.map((r) => `<option value="${r.id}">${U.esc(U.clip(r.title, 60))} (${U.esc(r.category)})</option>`).join('')}</select>` : ''}<button class="btn sm ghost" data-act="li-new" data-project="${p.id}">${U.icon('plus')} Add to the Library</button></div><p class="muted small" style="margin:8px 0 0">Websites go under References, files under Attachments, and your own notes and exercises under Related notes and Tasks.</p></section>`;
  };

  const levels = (l) => [['', l], ...M.LEVELS.map(([k, n]) => [k, `${k} ${n}`])];
  A['le-cat'] = (el) => { st.cat = el.dataset.c; HQ.app.render(true); };
  A['le-new'] = async () => {
    const v = await UI.form('New learning path', [{ name: 'title', label: 'What do you want to learn?', required: true, autofocus: true }, { name: 'category', label: 'Area', list: M.learnCats(), placeholder: 'Electronics', hint: 'choose or write your own' }, { name: 'objectives', label: 'Learning objectives', type: 'textarea', rows: 2, hint: 'optional' }, { name: 'body', label: 'Description', type: 'textarea', rows: 2, hint: 'optional' }, { name: 'current', label: 'Level now', type: 'select', options: levels('Not sure') }, { name: 'target', label: 'Level to reach', type: 'select', options: levels('Not set') }, { name: 'startDate', label: 'Start', type: 'date', value: U.today() }, { name: 'dueDate', label: 'Target date', type: 'date', hint: 'optional' }], 'Create path');
    if (!v) return; const p = M.newPath({ ...v, category: v.category.trim() ? M.addToList('learn', v.category, M.learnCats()) : '' }); HQ.app.go('projects', p.id);
  };
  const put = (id, f) => { const p = M.clone(S.get(id)); p.learning = { ...p.learning, ...f }; return p; };
  A['le-field'] = async (el) => {
    const { id, k } = el.dataset; let v = el.value;
    if (k === 'category' && v === '+') { const x = await UI.form('New area', [{ name: 'n', label: 'Name', required: true, autofocus: true }], 'Add'); if (!x) return HQ.app.render(true); v = M.addToList('learn', x.n, M.learnCats()); }
    if (k === 'target') v = v ? Number(v) : null; if (k === 'pct') { v = v === '' ? null : Number(v); if (el.validity.badInput || (v != null && !(v >= 0 && v <= 100))) { el.value = S.get(id).learning.pct ?? ''; throw new HQ.ValidationError('Progress goes from 0 to 100.'); } }
    const p = put(id, { [k]: v }); if (k === 'pct') M.log(p, v == null ? 'Progress counted from milestones' : `Progress set to ${v}%`); S.put(p);
  };
  A['le-assess'] = async (el) => { const p = S.get(el.dataset.id); const v = await UI.form('How would you place yourself today?', [{ name: 'level', label: 'Level', type: 'select', options: M.LEVELS.map(([k, n]) => [k, `${k} ${n}`]), value: p.learning.current || 1 }, { name: 'note', label: 'Why', hint: 'optional', type: 'textarea', rows: 2 }], 'Save'); if (!v) return; const n = Number(v.level); const c = put(p.id, { current: n, assessments: [...(p.learning.assessments || []), { at: U.nowIso(), level: n, note: v.note.trim() }] }); M.log(c, `Assessed at level ${lv(n)}`); S.put(c); UI.toast(p.learning.target && n >= p.learning.target ? 'You reached the level you were aiming for.' : 'Saved', { undo: () => S.put(M.clone(p)) }); };
  A['le-link'] = (el) => { if (!el.value) return; const r = M.clone(S.get(el.value)); r.projectIds = [...new Set([...(r.projectIds || []), el.dataset.id])]; S.put(r); el.blur(); };
  A['le-unlink'] = (el) => { const r = M.clone(S.get(el.dataset.m)); r.projectIds = (r.projectIds || []).filter((x) => x !== el.dataset.id); S.put(r); };
})();
