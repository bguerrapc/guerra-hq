/* Guerra HQ — application shell: navigation, routing, event delegation, keyboard, capture, sync status. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui;
  const V = HQ.views;
  const A = HQ.acts; // every view registers its actions here
  Object.assign(A, UI.common);
  const App = (HQ.app = { view: 'home', arg: '' });
  const $ = UI.$;

  const NAV = [
    ['home', 'Home', 'home'], ['inbox', 'Brain Dump', 'inbox'], ['focus', 'Today & focus', 'focus'], ['objectives', 'Objectives', 'target'], ['tasks', 'Tasks', 'tasks'], ['habits', 'Habits', 'habit'], ['matrix', 'Priority board', 'matrix'], ['projects', 'Projects', 'projects'],
    ['notes', 'Notes', 'notes'], ['checklists', 'Checklists', 'checklists'], ['calendar', 'Calendar', 'calendar'], ['personal', 'Personal', 'personal'], ['finance', 'Finance', 'wallet'], ['library', 'Library', 'library'],
    ['journal', 'Journal', 'journal', 'private'], ['assistant', 'GUERRA BRAIN', 'idea', '', 'ai'],
    ['-', 'Guerra Quest'], ['quest', 'Quest board', 'trophy', '', 'quest'], ['timer', 'Focus timer', 'timer'], ['progress', 'Progress', 'chart'], ['automations', 'Automations', 'auto'],
    ['-', ''], ['archive', 'Archive & trash', 'archive'], ['sync', 'Google Drive & sync', 'cloud'], ['settings', 'Settings & data', 'settings'],
  ];
  const TYPE_VIEW = { objective: 'objectives', task: 'tasks', inbox: 'inbox', note: 'notes', project: 'projects', cltpl: 'checklists', clrun: 'checklists', journal: 'journal', event: 'calendar', idea: 'personal', ref: 'personal', day: 'focus', folder: 'notes', quest: 'quest', session: 'timer', week: 'review', xp: 'quest', ach: 'quest', preset: 'timer', money: 'finance', goal: 'finance', media: 'library', activity: 'library', reward: 'quest', timelog: 'progress', rule: 'automations', run: 'automations', habit: 'habits', habitlog: 'habits' };
  App.hrefFor = (r) => '#open-' + r.id;

  function renderNav() {
    const n = M.inboxOpen().length;
    const Q = HQ.quest, qOn = Q.on();
    const lv = qOn && Q.cfg().intensity !== 'minimal' ? Q.level(Q.total()).n : 0;
    $('#nav').innerHTML = `<ul>${NAV.filter(([k, , , , q]) => (k === '-' || V[k]) && !(q === 'quest' && !qOn) && !(q === 'ai' && HQ.ext.mode() === 'off')).map(([k, l, ic, priv]) => k === '-' ? `<li class="nav-sep" role="presentation">${l ? `<span class="nav-l">${U.esc(l)}</span>` : ''}</li>` : `<li><a href="#${k}" class="nav-a ${App.view === k ? 'on' : ''}" ${App.view === k ? 'aria-current="page"' : ''} title="${l}">${U.icon(ic)}<span class="nav-l">${l}</span>${k === 'inbox' && n ? `<span class="badge" aria-label="${n} items">${n}</span>` : ''}${k === 'quest' && lv ? `<span class="badge lvb" aria-label="Level ${lv}">Lv ${lv}</span>` : ''}${priv ? `<span class="nav-priv" title="Private">${U.icon('lock')}</span>` : ''}</a></li>`).join('')}</ul>`;
  }
  function renderSync() {
    const st = S.status, p = S.pendingCount();
    const ic = st.mode === 'synced' || st.mode === 'syncing' ? 'cloud' : 'device';
    const label = { starting: 'Starting…', local: 'On this device only', pending: `${U.plural(p, 'change')} waiting`, syncing: p ? `Saving ${p}…` : 'Saving…', synced: 'Saved to Google Drive', offline: 'Offline · saved here', conflict: `${U.plural(S.conflicts.length, 'conflict')} to settle`, error: 'Needs attention' }[st.mode] || '';
    const html = `<a href="#sync" class="sync sync-${st.mode}" title="${U.esc(st.detail || '')}">${U.icon(ic)}<span class="nav-l">${U.esc(label)}</span></a>`;
    if ($('#syncbox').innerHTML !== html) $('#syncbox').innerHTML = html;
    document.body.dataset.sync = st.mode;
  }

  /* ---------- routing ---------- */
  function parseHash() {
    const h = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (h.startsWith('open-')) {
      const r = S.get(h.slice(5));
      if (!r) return { view: 'home', arg: '', missing: true };
      return { view: TYPE_VIEW[r.type] || 'search', arg: r.id };
    }
    const i = h.indexOf('-'); const view = i < 0 ? h : h.slice(0, i); const arg = i < 0 ? '' : h.slice(i + 1);
    return V[view] ? { view, arg } : { view: 'home', arg: '' };
  }
  App.go = (view, arg = '') => { const h = '#' + view + (arg ? '-' + arg : ''); if (location.hash === h) App.route(); else location.hash = h; };
  App.route = () => {
    App.beforeLeave();
    const { view, arg, missing } = parseHash();
    const changedView = view !== App.view;
    App.view = view; App.arg = arg;
    if (changedView) UI.drawer.close();
    document.body.classList.remove('nav-open');
    App.render(true);
    if (missing) UI.toast('That item could not be found. It may have been deleted permanently.', { kind: 'warn' });
    if (changedView) { $('#main').scrollTop = 0; window.scrollTo(0, 0); $('#main').focus({ preventScroll: true }); }
  };
  /* Views may register a flush (e.g. an editor's unsaved text) that must run before navigation. */
  App.flushers = new Set();
  App.beforeLeave = () => { App.flushers.forEach((f) => { try { f(); } catch (e) { console.error(e); } }); App.flushers.clear(); };

  let deferred = false;
  /* Defer a re-render only while the person is mid-edit in a field that saves on change (its typed text is not stored yet). */
  const editing = () => { const a = document.activeElement; return a && (a.closest('#main') || a.closest('#drawer')) && (a.isContentEditable || (a.dataset && a.dataset.change && a.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea'))); };
  /* A page drawn again between pressing and releasing would swallow the click, so it waits for the release. */
  let pressed = 0; document.addEventListener('pointerdown', () => { pressed = Date.now(); setTimeout(() => { if (deferred && !editing()) App.render(); }, 1600); }, true);
  for (const n of ['pointerup', 'pointercancel']) document.addEventListener(n, () => setTimeout(() => { pressed = 0; if (deferred && !editing()) App.render(); }, 0), true);
  App.render = (force = false) => {
    if (!force && (editing() || Date.now() - pressed < 1500)) { deferred = true; return; }
    deferred = false;
    const v = V[App.view]; const main = $('#main');
    if (!force && v.soft && v.soft(App.arg) !== false) { if (UI.drawer.isOpen() && App.drawerRefresh) App.drawerRefresh(); renderNav(); renderSync(); return; }
    const y = main.scrollTop;
    document.title = (v.title ? v.title + ' · ' : '') + 'Guerra Headquarters';
    const a = document.activeElement; const keep = a && a.id && main.contains(a) ? { id: a.id, s: a.selectionStart, e: a.selectionEnd, v: a.value } : null;
    /* A form marked data-hold keeps what was typed when the page is drawn again underneath it. */
    const typed = [...main.querySelectorAll('form[data-hold] input[id]')].filter((n) => n.value !== n.defaultValue).map((n) => [n.id, n.value]);
    try { const html = v.render(App.arg); if (typeof html === 'string') main.innerHTML = html; v.after && v.after(main, App.arg); }
    catch (e) { console.error(e); main.innerHTML = UI.empty('This section could not be shown', 'Your data is safe. Try another section or reload. (' + (e.message || e) + ')'); }
    if (!force) main.scrollTop = y;
    for (const [id, val] of typed) { const n = document.getElementById(id); if (n && n.closest('form[data-hold]')) n.value = val; }
    if (keep) { const n = document.getElementById(keep.id); if (n && n !== document.activeElement) { n.focus({ preventScroll: true }); try { if (n.value === keep.v || (n.matches('[data-input]'))) { if (n.value !== keep.v) n.value = keep.v; n.setSelectionRange(keep.s, keep.e); } } catch {} } }
    if (UI.drawer.isOpen() && App.drawerRefresh) App.drawerRefresh();
    renderNav(); renderSync();
  };
  document.addEventListener('focusout', () => setTimeout(() => { if (deferred && !editing()) App.render(); }, 30));

  /* ---------- event delegation ---------- */
  const run = (name, el, ev) => { const f = A[name]; if (!f) { console.warn('No action', name); return; } UI.guard(f)(el, ev); };
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    if (el.matches('input[type=file]')) return;
    if (el.tagName === 'A' && el.getAttribute('href') && !el.dataset.keep) ev.preventDefault();
    run(el.dataset.act, el, ev);
  });
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.matches('input[type=file][data-act]')) { if (el.dataset.act === 'att-add') UI.guard(UI.onFile)(el); else run(el.dataset.act, el, ev); return; }
    if (el.dataset.change) run(el.dataset.change, el, ev);
  });
  document.addEventListener('input', (ev) => { const el = ev.target; if (el.dataset.input) run(el.dataset.input, el, ev); });
  document.addEventListener('submit', (ev) => { const el = ev.target; if (el.dataset.submit) { ev.preventDefault(); run(el.dataset.submit, el, ev); } });
  document.addEventListener('keydown', (ev) => {
    const el = ev.target;
    if (el.dataset && el.dataset.enter && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); run(el.dataset.enter, el, ev); }
  });

  /* ---------- quick capture (available everywhere) ---------- */
  App.capture = (prefill = '') => HQ.capture.open(prefill);
  A['capture'] = () => App.capture();

  /* ---------- keyboard shortcuts ---------- */
  let gPending = false;
  document.addEventListener('keydown', (e) => {
    const t = e.target; const typing = t.matches && t.matches('input,textarea,select,[contenteditable="true"]');
    if (e.key === 'Escape') { if (document.querySelector('.modal-back')) return; if (UI.drawer.isOpen()) { UI.drawer.close(); App.render(); } else if (document.body.classList.contains('nav-open')) document.body.classList.remove('nav-open'); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#gq').focus(); $('#gq').select(); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal-back')) return;
    if (gPending) { gPending = false; const to = { h: 'home', i: 'inbox', f: 'focus', t: 'tasks', p: 'projects', n: 'notes', c: 'checklists', l: 'calendar', e: 'personal', j: 'journal', a: 'archive', s: 'settings', q: 'quest', o: 'timer', b: 'matrix', v: 'objectives', d: 'sync', x: 'assistant', r: 'progress', w: 'review', m: 'finance', y: 'library', k: 'habits', u: 'automations' }[e.key.toLowerCase()]; if (to && V[to]) { e.preventDefault(); App.go(to); } return; }
    if (e.key === 'g' || e.key === 'G') { gPending = true; setTimeout(() => (gPending = false), 1200); return; }
    if (e.key === '/') { e.preventDefault(); $('#gq').focus(); }
    else if (e.key === 'c' || e.key === 'C') { e.preventDefault(); App.capture(); }
    else if (e.key === '[') toggleCollapse();
  });

  /* ---------- sidebar ---------- */
  const COL = 'guerra-hq.collapsed';
  function setCollapse(v) { document.body.classList.toggle('collapsed', v); $('#collapse').innerHTML = U.icon(v ? 'right' : 'left'); $('#collapse').setAttribute('aria-label', v ? 'Expand sidebar' : 'Collapse sidebar'); try { localStorage.setItem(COL, v ? '1' : ''); } catch {} }
  function toggleCollapse() { setCollapse(!document.body.classList.contains('collapsed')); }

  /* ---------- global search box ---------- */
  $('#gsearch').addEventListener('submit', (e) => { e.preventDefault(); const q = $('#gq').value.trim(); if (!q) return; HQ.views.search.query = q; HQ.views.search.remember(q); App.go('search'); $('#gq').blur(); });
  $('#gq').addEventListener('input', U.debounce(() => { const q = $('#gq').value.trim(); if (q.length >= 2) { HQ.views.search.query = q; if (App.view !== 'search') { App.view = 'search'; history.replaceState(null, '', '#search'); App.render(true); $('#gq').focus(); } else HQ.views.search.update(); } }, 220));

  /* ---------- boot ---------- */
  async function boot() {
    $('.gs-ic').innerHTML = U.icon('search'); $('.cb-ic').innerHTML = U.icon('plus'); $('#menuBtn').innerHTML = U.icon('menu');
    $('#captureBtn').onclick = () => App.capture();
    $('#menuBtn').onclick = () => document.body.classList.add('nav-open');
    $('#scrim').onclick = () => document.body.classList.remove('nav-open');
    $('#collapse').onclick = toggleCollapse;
    let col = false; try { col = !!localStorage.getItem(COL); } catch {} setCollapse(col);
    if ('serviceWorker' in navigator && window.isSecureContext) serviceWorker();
    /* A record being typed in is not replaced by a change from another device; it is asked for again a little later. */
    HQ.sync.isHeld = (id) => { if (HQ.views.matrix.dragging === id) return true; const a = document.activeElement; if (!a || !a.matches || !(a.isContentEditable || a.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=file])')) || !(a.closest('#main') || a.closest('#drawer'))) return false; if (a.dataset.id) return a.dataset.id === id; const r = S.get(id); return id === App.arg || ['day', 'journal', 'week'].includes(r && r.type); };
    await S.init();
    HQ.views.quest.applyBody(); HQ.quest.applyTheme();
    HQ.timer.start0();
    HQ.quest.start();
    HQ.auto.start();
    /* the small timer chip in the top bar keeps the running round visible on every page */
    const chip = $('#tchip'); let baseTitle = '';
    HQ.timer.tickers.add((s) => {
      const T = HQ.timer; const on = T.isActive(s);
      chip.hidden = !on || App.view === 'timer';
      const t = (V[App.view] && V[App.view].title ? V[App.view].title + ' · ' : '') + 'Guerra Headquarters';
      if (!on) { if (baseTitle !== t) { baseTitle = t; document.title = t; } return; }
      const run = T.RUNNING.includes(s.phase); const read = run ? T.fmt(s.open && s.phase === 'focus' ? T.elapsed(s) : T.remaining(s)) : '';
      const label = `${T.PHASE_LABEL[s.phase]}${run && !s.runAt ? ' · paused' : ''}`;
      const txt = `${label}${read ? ' ' + read : ''}`;
      if (chip.dataset.t !== txt) { chip.dataset.t = txt; chip.innerHTML = `${U.icon('timer')}<span>${U.esc(label)}</span>${read ? `<b>${read}</b>` : ''}`; chip.className = 'tchip ' + (s.phase === 'focus' ? 'foc' : ['short', 'long'].includes(s.phase) ? 'brk' : ''); }
      const nt = run && s.runAt ? `${read} ${label} · Guerra HQ` : t; if (document.title !== nt) document.title = nt; baseTitle = '';
    });
    S.on((why) => { if (why === 'status' || why === 'caps') { renderSync(); if (['sync', 'settings'].includes(App.view)) App.render(); return; } App.render(); });
    window.addEventListener('hashchange', App.route);
    App.route();
    setTimeout(() => S.snapshot().catch(() => {}), 4000);
    /* Gentle in-app reminders: one quiet toast per reminder per visit. No sounds, no repeats. */
    const shown = new Set();
    const check = () => { if (M.quietNow()) return; for (const r of M.reminders()) if (r.due && !shown.has(r.key)) { shown.add(r.key); UI.toast(r.text || `Reminder: ${M.displayTitle(r.rec)}`, { ms: 12000, action: { label: 'Open', fn: () => { location.hash = r.href || 'open-' + r.rec.id; } } }); if (App.view === 'home') App.render(); } };
    setTimeout(check, 2500); setInterval(check, 30000);
  }
  /* Offline shell. A new version waits until the owner agrees, so nothing changes in the middle of work. */
  async function serviceWorker() {
    try {
      let asked = false; const had = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); else if (!had) S.notify('caps'); });
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const offer = (w) => { if (w && navigator.serviceWorker.controller) UI.toast('A new version of Headquarters is ready.', { ms: 60000, action: { label: 'Reload', fn: () => { App.beforeLeave(); S.settled().then(() => { asked = true; w.postMessage('activate'); }); } } }); };
      if (reg.waiting) offer(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
    } catch (e) { console.warn('Offline start is not available here', e.message); }
  }

  boot().catch((e) => { console.error(e); $('#main').innerHTML = UI.empty('Headquarters could not start', String(e.message || e)); });
})();
