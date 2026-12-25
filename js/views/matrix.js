/* Guerra HQ — the priority board: a continuous space, urgency left to right, importance bottom to top. The quadrants are only a guide.
 * A task's place is the owner's judgement. It is never set by the app on its own: suggestions wait for a yes. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, X = HQ.ext;
  const V = (HQ.views.matrix = { title: 'Priority board', dragging: null });
  const st = { as: matchMedia('(max-width:600px)').matches ? 'list' : 'board', zoom: 1, obj: '', proj: '', sx: 0, sy: 0, sugg: new Map(), busy: '' };
  const fits = (t) => (!st.obj || M.objectiveIdOf(t) === st.obj) && (!st.proj || t.projectId === st.proj);
  const open = () => M.tasks().filter((t) => M.isOpen(t) && fits(t));
  const n1 = (n) => String(Math.round(n * 10) / 10);
  const say = (t) => `${M.displayTitle(t)}. Urgency ${n1(t.urgency)}, importance ${n1(t.importance)}: ${M.QUADRANTS[M.quadrant(t.urgency, t.importance)]}`;

  /* Re-rendering in the middle of a drag would drop the pin. */
  V.soft = () => !!V.dragging;
  V.render = (arg) => {
    if (arg && S.get(arg) && M.placed(S.get(arg))) setTimeout(() => { const p = document.querySelector(`.eb-pin[data-id="${arg}"]`); if (p) { p.focus(); p.scrollIntoView({ block: 'center', inline: 'center' }); } }, 40);
    const all = open(), on = all.filter(M.placed), off = all.filter((t) => !M.placed(t)).sort(M.taskSort);
    const objs = M.objectives(), projs = M.projects();
    return `<header class="ph"><div><h1>Priority board</h1><p>Drag a task anywhere: further right is more urgent, higher is more important. The four areas are a guide, not boxes.</p></div></header>
    <div class="toolbar"><div class="seg" role="tablist" aria-label="Show as">${[['board', 'Board'], ['list', 'List']].map(([k, l]) => `<button role="tab" class="${st.as === k ? 'on' : ''}" aria-selected="${st.as === k}" data-act="mx-as" data-k="${k}">${l}</button>`).join('')}</div>
      ${objs.length ? `<select data-change="mx-f" data-k="obj" aria-label="Objective" style="width:auto"><option value="">All objectives</option>${objs.map((o) => `<option value="${o.id}" ${st.obj === o.id ? 'selected' : ''}>${U.esc(o.title)}</option>`).join('')}</select>` : ''}
      ${projs.length ? `<select data-change="mx-f" data-k="proj" aria-label="Project" style="width:auto"><option value="">All projects</option>${projs.map((p) => `<option value="${p.id}" ${st.proj === p.id ? 'selected' : ''}>${U.esc(p.title)}</option>`).join('')}</select>` : ''}
      <span class="grow"></span>${st.as === 'board' ? `<div class="eb-zoom" role="group" aria-label="Zoom"><button class="icon-btn" data-act="mx-zoom" data-d="-1" aria-label="Zoom out" ${st.zoom <= 1 ? 'disabled' : ''}>−</button><span class="small muted" aria-live="polite">${Math.round(st.zoom * 100)}%</span><button class="icon-btn" data-act="mx-zoom" data-d="1" aria-label="Zoom in" ${st.zoom >= 3 ? 'disabled' : ''}>${U.icon('plus')}</button></div>` : ''}</div>
    ${st.as === 'board' ? board(on) : list(on)}
    <p class="sr" id="ebSay" aria-live="polite"></p>
    ${off.length ? `<section class="card section"><div class="card-h"><h2>Not placed yet <span class="muted small">${off.length}</span></h2></div>
      <p class="small muted" style="margin-top:0">${st.as === 'board' ? 'Drag one by its handle onto the board, or press Place and move it from the centre.' : 'Press Place, then set its two numbers.'}</p>
      <ul class="eb-tray">${off.slice(0, 60).map((t) => `<li>${st.as === 'board' ? `<span class="eb-grip" data-pin="${t.id}" data-tray="1" title="Drag onto the board">${U.icon('grip')}</span>` : ''}<button class="linkish t" data-act="open-task" data-id="${t.id}">${U.esc(M.displayTitle(t))}</button>${UI.due(t)}<button class="btn sm" data-act="mx-place" data-id="${t.id}">Place</button>${X.mode() === 'off' ? '' : `<button class="btn sm ghost" data-act="mx-sugg" data-id="${t.id}" ${st.busy === t.id ? 'disabled' : ''}>${st.busy === t.id ? 'Thinking…' : 'Suggest'}</button>`}${suggBox(t)}</li>`).join('')}</ul>${off.length > 60 ? `<p class="small muted">And ${off.length - 60} more. Filter by project to see them.</p>` : ''}</section>` : ''}
    ${!all.length ? UI.empty('Nothing to place', 'Open tasks appear here. Add one in Tasks or from an objective.', '<a class="btn sm" href="#tasks">Go to Tasks</a>') : ''}`;
  };
  const Q = [['plan', 'l t'], ['do', 'r t'], ['later', 'l b'], ['handle', 'r b']];
  function board(on) {
    return `<div class="eb-wrap"><span class="eb-y" aria-hidden="true">Importance →</span><div class="eb-scroll" tabindex="-1"><div class="eb" style="width:${st.zoom * 100}%;height:calc(var(--eb-h) * ${st.zoom})">
      ${Q.map(([k, c]) => `<span class="eb-q ${c}" aria-hidden="true">${M.QUADRANTS[k]}</span>`).join('')}
      <div class="eb-plane" id="ebPlane" role="group" aria-label="Priority board, ${U.plural(on.length, 'task')}. Arrow keys move the focused task, Shift for bigger steps, Enter opens it.">
      ${on.slice().sort((a, b) => b.importance - a.importance || b.urgency - a.urgency).map((t) => `<button class="eb-pin q-${M.quadrant(t.urgency, t.importance)}${t.urgency > 72 ? ' flip' : ''}" data-pin="${t.id}" data-id="${t.id}" style="left:${t.urgency}%;bottom:${t.importance}%" aria-label="${U.esc(say(t))}"><i aria-hidden="true"></i><span>${U.esc(U.clip(M.displayTitle(t), 60))}</span></button>`).join('')}
      </div></div></div><span class="eb-x" aria-hidden="true">Urgency →</span></div>`;
  }
  function list(on) {
    const xs = on.slice().sort((a, b) => b.urgency + b.importance - a.urgency - a.importance);
    return xs.length ? `<ul class="eb-list">${xs.map((t) => `<li><div class="eb-l1">${UI.check(t)}<button class="linkish t" data-act="open-task" data-id="${t.id}">${U.esc(M.displayTitle(t))}</button><span class="eb-tag q-${M.quadrant(t.urgency, t.importance)}">${M.QUADRANTS[M.quadrant(t.urgency, t.importance)]}</span></div>
      ${[['urgency', 'Urgency'], ['importance', 'Importance']].map(([k, l]) => `<label class="eb-l2"><span>${l}</span><input type="range" min="0" max="100" value="${t[k]}" data-change="mx-num" data-input="mx-live" data-id="${t.id}" data-k="${k}" aria-label="${l} of ${U.esc(M.displayTitle(t))}"><output>${n1(t[k])}</output></label>`).join('')}</li>`).join('')}</ul>` : '';
  }
  function suggBox(t) {
    const g = st.sugg.get(t.id); if (!g) return '';
    return `<div class="eb-sugg" role="status"><b>Urgency ${g.urgency}, importance ${g.importance}</b> <span class="muted">(${M.QUADRANTS[M.quadrant(g.urgency, g.importance)]})</span>${g.reasons.length ? `<ul>${g.reasons.map((r) => `<li>${U.esc(r)}</li>`).join('')}</ul>` : ''}<p class="muted small">${U.esc(g.note)}</p><button class="btn sm primary" data-act="mx-apply" data-id="${t.id}">Use this place</button> <button class="btn sm ghost" data-act="mx-no" data-id="${t.id}">No, thanks</button></div>`;
  }
  /* The exact numbers, for the task's own panel. */
  V.drawer = (t) => `<div class="dr-sec"><h3>Place on the priority board ${M.placed(t) ? `<span>${M.QUADRANTS[M.quadrant(t.urgency, t.importance)]}</span>` : ''}</h3>
      <div class="grid2"><div class="fld"><label for="tU">Urgency <span class="hint">0 to 100</span></label><input id="tU" type="number" min="0" max="100" step="any" value="${M.placed(t) ? t.urgency : ''}" placeholder="Not placed" data-change="mx-num" data-id="${t.id}" data-k="urgency"></div>
      <div class="fld"><label for="tI">Importance <span class="hint">0 to 100</span></label><input id="tI" type="number" min="0" max="100" step="any" value="${M.placed(t) ? t.importance : ''}" placeholder="Not placed" data-change="mx-num" data-id="${t.id}" data-k="importance"></div></div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${M.isOpen(t) && M.placed(t) ? `<a class="btn sm ghost" href="#matrix-${t.id}" data-keep="1">${U.icon('matrix')} See on the board</a><button class="btn sm ghost" data-act="mx-off" data-id="${t.id}">Take off the board</button>` : ''}${X.mode() === 'off' ? '' : `<button class="btn sm ghost" data-act="mx-sugg" data-id="${t.id}" ${st.busy === t.id ? 'disabled' : ''}>${U.icon('idea')} ${st.busy === t.id ? 'Thinking…' : 'Suggest a place'}</button><button class="btn sm ghost" data-act="mx-obj" data-id="${t.id}">${U.icon('target')} Suggest an objective</button>`}</div>${suggBox(t)}</div>`;

  /* ---------- dragging with mouse, pen or finger ---------- */
  let refocus = '';
  V.after = (main) => {
    if (refocus) { const el = main.querySelector(`.eb-pin[data-id="${refocus}"]`); refocus = ''; el && el.focus({ preventScroll: true }); }
    const sc = main.querySelector('.eb-scroll'); if (sc) { sc.scrollLeft = st.sx; sc.scrollTop = st.sy; sc.onscroll = () => { st.sx = sc.scrollLeft; st.sy = sc.scrollTop; }; }
    main.querySelectorAll('[data-pin]').forEach((el) => { el.addEventListener('pointerdown', grab); el.addEventListener('dragstart', (e) => e.preventDefault()); });
    main.querySelectorAll('.eb-pin').forEach((el) => { el.addEventListener('keydown', nudge); el.addEventListener('blur', () => flush(el.dataset.id)); el.addEventListener('click', (e) => { if (el.dataset.moved) { delete el.dataset.moved; e.preventDefault(); return; } HQ.views.tasks.openTask(el.dataset.id); }); });
  };
  const at = (el, u, i) => { el.classList.toggle('flip', u > 72); el.style.left = u + '%'; el.style.bottom = i + '%'; const t = S.get(el.dataset.id || el.dataset.pin); el.className = el.className.replace(/q-\w+/, 'q-' + M.quadrant(u, i)); el.setAttribute('aria-label', say({ ...t, urgency: u, importance: i })); };
  const clamp = (v) => Math.max(0, Math.min(100, v));
  function grab(e) {
    if (e.button || V.dragging) return; const src = e.currentTarget, id = src.dataset.pin, tray = !!src.dataset.tray, t = S.get(id); const plane = document.getElementById('ebPlane'); if (!t || !plane) return;
    let el = src, moved = false, cur = null; const x0 = e.clientX, y0 = e.clientY; let r = plane.getBoundingClientRect();
    const off = tray ? [0, 0] : [e.clientX - (r.left + (t.urgency / 100) * r.width), e.clientY - (r.bottom - (t.importance / 100) * r.height)];
    if (tray) e.preventDefault();
    V.dragging = id; src.setPointerCapture(e.pointerId);
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
      if (!moved) { moved = true; if (tray) { el = document.createElement('div'); el.className = 'eb-pin q-do'; el.dataset.pin = id; el.innerHTML = `<i></i><span>${U.esc(U.clip(M.displayTitle(t), 60))}</span>`; plane.appendChild(el); } el.classList.add('drag'); }
      r = plane.getBoundingClientRect(); const px = ev.clientX - off[0], py = ev.clientY - off[1];
      const inside = !tray || (px > r.left - 30 && px < r.right + 30 && py > r.top - 30 && py < r.bottom + 30); if (tray) el.style.opacity = inside ? '' : '.35';
      cur = [clamp(((px - r.left) / r.width) * 100), clamp(((r.bottom - py) / r.height) * 100)]; at(el, ...cur); if (!inside) cur = null;
    };
    const done = (save) => (ev) => {
      if (ev.type === 'keydown' ? ev.key !== 'Escape' : ev.pointerId !== e.pointerId) return; if (ev.type === 'keydown') { ev.preventDefault(); ev.stopPropagation(); }
      for (const [n, f] of L) (n === 'keydown' ? window : src).removeEventListener(n, f, true); V.dragging = null; el.classList.remove('drag');
      if (moved && !tray) { src.dataset.moved = '1'; setTimeout(() => delete src.dataset.moved, 50); }
      if (tray && el !== src) el.remove();
      if (save && moved && cur) set(id, ...cur); else if (moved && !tray) at(src, t.urgency, t.importance);
      if (moved) HQ.app.render(true);
    };
    const L = [['pointermove', move], ['pointerup', done(true)], ['pointercancel', done(false)], ['keydown', done(false)]];
    for (const [n, f] of L) (n === 'keydown' ? window : src).addEventListener(n, f, true);
  }
  const set = (id, u, i) => { const before = S.get(id); const t = M.place(id, u, i); st.sugg.delete(id); if (t === before) return; const s = document.getElementById('ebSay'); if (s) s.textContent = say(t); UI.toast(`${U.clip(t.title, 40)}: urgency ${n1(t.urgency)}, importance ${n1(t.importance)}`, { ms: 3500, undo: () => M.place(id, before.urgency ?? null, before.importance ?? null) }); };

  /* ---------- keyboard: arrows move, the place is saved when the keys rest ---------- */
  const keyed = new Map();
  const flush = (id) => { const k = keyed.get(id); if (!k) return; clearTimeout(k.t); keyed.delete(id); if (document.activeElement && document.activeElement.dataset.id === id) refocus = id; if (V.dragging === id) V.dragging = null; UI.guard(() => set(id, k.u, k.i))(); };
  function nudge(e) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); const el = e.currentTarget, id = el.dataset.id, t = S.get(id); const k = keyed.get(id) || { u: t.urgency, i: t.importance }; const n = e.shiftKey ? 10 : 1;
    k.u = clamp(k.u + d[0] * n); k.i = clamp(k.i + d[1] * n); clearTimeout(k.t); V.dragging = id; k.t = setTimeout(() => flush(id), 700); keyed.set(id, k); at(el, k.u, k.i); el.classList.add('key');
  }
  window.addEventListener('pagehide', () => [...keyed.keys()].forEach(flush));

  const rr = () => HQ.app.render(true);
  const redraw = () => { rr(); };
  A['mx-as'] = (el) => { st.as = el.dataset.k; rr(); };
  A['mx-f'] = (el) => { st[el.dataset.k] = el.value; rr(); };
  A['mx-zoom'] = (el) => { const L = [1, 1.5, 2, 3]; const old = st.zoom; st.zoom = L[Math.max(0, Math.min(3, L.indexOf(st.zoom) + Number(el.dataset.d)))]; const sc = document.querySelector('.eb-scroll'); const k = st.zoom / old; st.sx = (st.sx + sc.clientWidth / 2) * k - sc.clientWidth / 2; st.sy = (st.sy + sc.clientHeight / 2) * k - sc.clientHeight / 2; rr(); document.querySelector(`[data-act=mx-zoom][data-d="${el.dataset.d}"]`)?.focus(); };
  A['mx-place'] = (el) => {
    /* the centre, or the nearest free spot beside it, so several new pins do not hide each other */
    const taken = open().filter(M.placed); let u = 50, i = 50; for (let k = 0; k < 24 && taken.some((t) => Math.abs(t.urgency - u) < 6 && Math.abs(t.importance - i) < 6); k++) { u = 50 + [0, 0, 18, -18, 18, -18][k % 6] * (k < 6 ? 1 : 1.6); i = 50 + (k % 2 ? 1 : -1) * 7 * (1 + Math.floor(k / 2)) * 0.5; i = clamp(i); }
    set(el.dataset.id, u, i); if (st.as === 'board') setTimeout(() => document.querySelector(`.eb-pin[data-id="${el.dataset.id}"]`)?.focus(), 60);
  };
  A['mx-live'] = (el) => { el.nextElementSibling.textContent = el.value; };
  A['mx-num'] = (el) => {
    const t = S.get(el.dataset.id), k = el.dataset.k; if (el.value === '') { el.value = t[k] ?? ''; return; }
    const v = Number(el.value); if (!(v >= 0 && v <= 100)) { el.value = t[k] ?? ''; throw new HQ.ValidationError('Use a number from 0 to 100.'); }
    /* giving only one of the two numbers puts the other at the centre, where it can be seen and changed */
    M.place(t.id, k === 'urgency' ? v : t.urgency ?? 50, k === 'importance' ? v : t.importance ?? 50);
  };
  A['mx-off'] = (el) => { const b = S.get(el.dataset.id); M.place(b.id, null, null); UI.toast('Taken off the board', { undo: () => M.place(b.id, b.urgency, b.importance) }); };
  A['mx-sugg'] = async (el) => { const id = el.dataset.id; st.busy = id; redraw(); try { const g = await X.suggestPriority(S.get(id)); st.sugg.set(id, { ...g, note: X.last.note }); } finally { st.busy = ''; redraw(); } };
  A['mx-apply'] = (el) => { const g = st.sugg.get(el.dataset.id); if (g) set(el.dataset.id, g.urgency, g.importance); };
  A['mx-no'] = (el) => { st.sugg.delete(el.dataset.id); redraw(); };
  A['mx-obj'] = async (el) => {
    const t = S.get(el.dataset.id); if (!M.objectives().length) throw new HQ.ValidationError('Add an objective first.');
    const g = await X.suggestObjective(t); if (!g.id) { UI.toast(g.reason + ' Nothing was changed.'); return; }
    if (await UI.confirm('Link to this objective?', `“${M.displayTitle(S.get(g.id))}”. ${g.reason} ${X.last.note}`, 'Link it')) { const c = M.clone(S.get(t.id)); c.objectiveId = g.id; M.log(c, `Linked to the objective “${M.displayTitle(S.get(g.id))}”`); S.put(c); }
  };
})();
