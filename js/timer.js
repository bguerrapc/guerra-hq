/* Guerra HQ — Pomodoro engine.
 *
 * Time is never counted by decrementing a number. The active state stores when the current run started (wall clock),
 * how much time had accumulated before it, and the planned length; remaining time is always recomputed from these.
 * Inside one page the run is also measured with the monotonic clock, so a system clock change cannot corrupt it.
 * The state lives in one record ("timer"), so a refresh, a crash or another device restores it exactly.
 * Each focus or break is one "session" record created when it starts; finishing only updates that record, and every
 * transition checks the phase and the session id first — repeated clicks or two open tabs cannot create duplicates.
 */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model;
  const T = (HQ.timer = {});

  T.BUILTIN = [[15, 3, 10], [25, 5, 15], [30, 5, 15], [40, 8, 20], [45, 10, 20], [50, 10, 20], [60, 15, 30], [90, 15, 30]].map(([f, s, l]) => ({
    id: `builtin-${f}`, builtin: true, title: `${f} / ${s} / ${l}${f === 25 ? ' · classic' : ''}`, focusMin: f, shortMin: s, longMin: l, longEvery: 4, autoBreak: false, autoFocus: false, prepSec: 0, transitionSec: 0,
  }));
  T.presets = () => [...T.BUILTIN, ...S.live('preset').sort((a, b) => a.title.localeCompare(b.title))];
  T.preset = (id) => T.presets().find((p) => p.id === id) || T.BUILTIN[1];
  T.PREFS = { presetId: 'builtin-25', sound: 'chime', volume: 0.6, tick: false, visual: true, audio: true, hideStats: false, animations: true, ask: true, zen: false, breakAfter: 50 };
  T.TYPES = [['deep', 'Deep work'], ['light', 'Light work'], ['study', 'Study'], ['reading', 'Reading'], ['writing', 'Writing'], ['making', 'Building or programming'], ['creative', 'Creative'], ['admin', 'Administrative']];
  T.INTERRUPTIONS = [['external', 'External interruption'], ['personal', 'Personal interruption'], ['technical', 'Technical problem'], ['task', 'Unexpected task'], ['attention', 'Loss of concentration']];
  /* A session without a set length counts up. After four hours without a word it pauses, so a forgotten timer does not invent work. */
  T.OPEN_MIN = 240;
  T.prefs = () => ({ ...T.PREFS, ...(M.settings().timer || {}) });
  T.savePrefs = (patch) => M.saveSettings({ timer: { ...(M.settings().timer || {}), ...patch } });

  const IDLE = { id: 'timer', type: 'timer', phase: 'idle', sid: '', plannedMs: 0, accMs: 0, runAt: 0, pausedAt: 0, taskId: '', projectId: '', presetId: '', over: {}, cycle: 0, seqDone: 0, seqSec: 0, seqStart: '', held: null, nextBreak: 'short', objective: '', stype: '', open: false, tags: [] };
  T.state = () => ({ ...IDLE, ...(S.get('timer') || {}) });
  T.RUNNING = ['prep', 'focus', 'short', 'long', 'transition'];
  T.dur = (st = T.state()) => { const p = T.preset(st.presetId || T.prefs().presetId); return { ...p, ...(st.over || {}) }; };

  /* ---------- clock ---------- */
  const mono = { runAt: 0, perf: 0 };
  const markRun = (runAt) => { mono.runAt = runAt; mono.perf = performance.now() - (Date.now() - runAt); };
  T.elapsed = (st = T.state(), now = Date.now()) => {
    if (!st.runAt) return st.accMs || 0;
    let run = now - st.runAt;
    if (mono.runAt === st.runAt) { const m = performance.now() - mono.perf; if (Math.abs(run - m) > 90000) run = m; } // the wall clock jumped
    return (st.accMs || 0) + Math.max(0, run);
  };
  T.remaining = (st = T.state(), now = Date.now()) => Math.max(0, (st.plannedMs || 0) - T.elapsed(st, now));
  T.isRunning = (st = T.state()) => T.RUNNING.includes(st.phase) && !!st.runAt;
  T.isActive = (st = T.state()) => st.phase !== 'idle';
  const iso = (ms) => new Date(ms).toISOString();

  /* ---------- events for the interface (sound, visual notice) ---------- */
  T.listeners = new Set();
  const emit = (e) => T.listeners.forEach((f) => { try { f(e); } catch (x) { console.error(x); } });

  /* ---------- transitions ---------- */
  const sess = (id) => { const s = S.get(id); return s && !s.deleted ? M.clone(s) : null; };
  const snap = (st) => {
    const t = st.taskId && S.get(st.taskId); const pid = st.projectId || (t && t.projectId) || ''; const p = pid && S.get(pid);
    return { taskId: t ? t.id : '', projectId: p ? p.id : '', taskTitle: t ? t.title : '', projectTitle: p ? M.displayTitle(p) : '', cat: (t && t.focusCat) || (p && p.focusCat) || '' };
  };
  function beginFocus(st, now) {
    const d0 = T.dur(st); st.open = !!d0.open; const d = d0.open ? { ...d0, focusMin: T.OPEN_MIN } : d0; const sid = U.uid();
    const s = { id: sid, type: 'session', kind: 'focus', status: 'running', ...snap(st), start: iso(now), end: '', plannedSec: d.focusMin * 60, actualSec: 0, pausedSec: 0, extendedSec: 0, interruptions: [], notes: '', presetId: d.id, objective: String(st.objective || '').trim(), stype: st.stype || '', open: st.open, tags: [] };
    Object.assign(st, { phase: 'focus', sid, plannedMs: d.focusMin * 60000, accMs: 0, runAt: now, pausedAt: 0, seqStart: st.seqStart || iso(now) });
    markRun(now);
    return s;
  }
  function beginBreak(st, kind, now, unscheduled = false) {
    const d = T.dur(st); const min = kind === 'long' ? d.longMin : d.shortMin; const sid = U.uid();
    const s = { id: sid, type: 'session', kind, status: 'running', ...snap(st), start: iso(now), end: '', plannedSec: min * 60, actualSec: 0, pausedSec: 0, extendedSec: 0, interruptions: [], notes: '', presetId: d.id, unscheduled, tags: [] };
    Object.assign(st, { phase: kind, sid, plannedMs: min * 60000, accMs: 0, runAt: now, pausedAt: 0 });
    markRun(now);
    return s;
  }
  function countdown(st, phase, sec, now) { Object.assign(st, { phase, sid: '', plannedMs: sec * 1000, accMs: 0, runAt: now, pausedAt: 0 }); markRun(now); }

  T.setup = (patch) => {
    const st = T.state(); if (!['idle', 'focus-ready', 'break-ready'].includes(st.phase) && ('presetId' in patch || 'over' in patch)) throw new HQ.ValidationError('Durations can be changed from the running timer with “Change length”.');
    if ('presetId' in patch) { st.over = {}; T.savePrefs({ presetId: patch.presetId }); }
    Object.assign(st, patch); return S.put(st);
  };
  T.start = ({ newTask = '' } = {}) => {
    const st = T.state(); if (!['idle', 'focus-ready', 'break-ready'].includes(st.phase)) return null; // already running: ignore repeated clicks
    const now = Date.now(); const out = [];
    if (newTask.trim()) { const t = M.newTask({ title: newTask, projectId: st.projectId || '' }, { save: false }); out.push(t); st.taskId = t.id; S.put(t, { silent: true }); }
    if (!st.presetId) st.presetId = T.prefs().presetId;
    const d = T.dur(st);
    if (d.prepSec > 0) countdown(st, 'prep', d.prepSec, now); else out.push(beginFocus(st, now));
    S.tx([...out.filter((r) => r.type === 'session'), st]);
    return st;
  };
  T.pause = () => {
    const st = T.state(); if (!T.isRunning(st)) return null; const now = Date.now();
    st.accMs = T.elapsed(st, now); st.runAt = 0; st.pausedAt = now;
    const s = st.sid && sess(st.sid); const w = [st]; if (s) { s.status = 'paused'; w.push(s); }
    S.tx(w); return st;
  };
  T.resume = () => {
    const st = T.state(); if (!T.RUNNING.includes(st.phase) || st.runAt) return null; const now = Date.now(); if (st.open && st.phase === 'focus' && st.accMs >= st.plannedMs) st.plannedMs += T.OPEN_MIN * 60000;
    const s = st.sid && sess(st.sid); const w = [st];
    if (s) { s.status = 'running'; s.pausedSec = (s.pausedSec || 0) + Math.max(0, Math.round((now - (st.pausedAt || now)) / 1000)); w.push(s); }
    st.runAt = now; st.pausedAt = 0; markRun(now); S.tx(w); return st;
  };
  T.extend = (min) => {
    const st = T.state(); if (!T.RUNNING.includes(st.phase)) return null;
    st.plannedMs += min * 60000; const s = st.sid && sess(st.sid); const w = [st];
    if (s) { s.plannedSec = Math.round(st.plannedMs / 1000); s.extendedSec = (s.extendedSec || 0) + min * 60; w.push(s); }
    S.tx(w); return st;
  };
  /* Change the length of the current focus or break, or of the next focus when nothing is running. */
  T.setLength = (min) => {
    min = Math.round(Number(min)); if (!(min >= 1 && min <= 240)) throw new HQ.ValidationError('Choose between 1 and 240 minutes.');
    const st = T.state();
    if (!T.RUNNING.includes(st.phase) || st.phase === 'prep' || st.phase === 'transition') { st.over = { ...(st.over || {}), focusMin: min }; return S.put(st); }
    const el = T.elapsed(st); if (min * 60000 <= el + 5000) throw new HQ.ValidationError(`${Math.floor(el / 60000)} minutes have already passed. Choose a longer length, or finish now.`);
    const s = sess(st.sid); st.plannedMs = min * 60000; if (st.phase === 'focus') st.open = false; const w = [st]; if (s) { s.open = false; s.plannedSec = min * 60; w.push(s); }
    S.tx(w); return st;
  };
  T.interrupt = (note = '', kind = '') => {
    const st = T.state(); if (st.phase !== 'focus') return null; const s = sess(st.sid); if (!s) return null;
    s.interruptions = [...(s.interruptions || []), { at: U.nowIso(), note: String(note || '').trim(), ...(T.INTERRUPTIONS.some((x) => x[0] === kind) ? { kind } : {}) }];
    if (st.runAt) { const now = Date.now(); st.accMs = T.elapsed(st, now); st.runAt = 0; st.pausedAt = now; s.status = 'paused'; }
    S.tx([s, st]); return st;
  };
  /* What the owner says about a session afterwards. Every answer is optional. */
  T.setResult = (sid, patch) => { const s = sess(sid); if (!s) return null; const r = { ...(s.result || {}), ...patch }; for (const k of Object.keys(r)) if (r[k] === '' || r[k] == null) delete r[k]; if (r.productivity != null && !(Number.isInteger(r.productivity) && r.productivity >= 1 && r.productivity <= 5)) throw new HQ.ValidationError('Productivity goes from 1 to 5.'); s.result = r; return S.put(s); };
  /* A correction by the owner: the measured time is kept beside the corrected one. */
  T.correct = (sid, min) => { const s = sess(sid); if (!s || ['running', 'paused'].includes(s.status)) return null; min = Number(min); if (!(min > 0 && min <= 1440)) throw new HQ.ValidationError('Write the minutes, up to 24 hours.'); if (new Date(s.start).getTime() + min * 60000 > Date.now() + 60000) throw new HQ.ValidationError('That would end in the future.'); if (s.wasSec == null) s.wasSec = s.actualSec; s.actualSec = Math.round(min * 60); if (s.actualSec > (s.plannedSec || 0)) s.plannedSec = s.actualSec; s.end = iso(new Date(s.start).getTime() + (s.actualSec + (s.pausedSec || 0)) * 1000); return S.put(s); };
  T.setNotes = (sid, notes) => { const s = sess(sid); if (!s) return null; s.notes = notes; return S.put(s); };

  /* End the current focus. status: completed | interrupted | abandoned. `at` lets a recovered session end at its real end. */
  T.endFocus = (status, { now = Date.now(), natural = false } = {}) => {
    const st = T.state(); if (st.phase !== 'focus') return null;
    const s = sess(st.sid); if (!s || !['running', 'paused'].includes(s.status)) return null;
    const el = T.elapsed(st, now); const d = T.dur(st);
    if ((status !== 'completed' || st.open) && el < 20000 && !natural) { // an accidental start: leave no record behind
      S.purge(s.id); Object.assign(st, { phase: st.seqDone ? 'break-ready' : 'focus-ready', sid: '', runAt: 0, accMs: 0, pausedAt: 0 }); S.put(st); return { discarded: true };
    }
    const over = status === 'completed' ? Math.max(0, el - st.plannedMs) : 0;
    const end = now - over; const actual = status === 'completed' ? Math.min(el, st.plannedMs) : el;
    if (st.open) s.plannedSec = Math.max(1, Math.round(actual / 1000)); // its length is only known now
    s.status = status; s.end = iso(Math.max(end, new Date(s.start).getTime())); s.actualSec = Math.round(actual / 1000);
    if (st.pausedAt) s.pausedSec = (s.pausedSec || 0) + Math.max(0, Math.round((now - st.pausedAt) / 1000));
    if (status === 'completed') { st.cycle = (st.cycle || 0) + 1; st.seqDone = (st.seqDone || 0) + 1; st.nextBreak = st.cycle % d.longEvery === 0 ? 'long' : 'short'; }
    if (status !== 'abandoned') st.seqSec = (st.seqSec || 0) + s.actualSec;
    Object.assign(st, { phase: status === 'abandoned' ? 'focus-ready' : 'break-ready', sid: '', runAt: 0, accMs: 0, pausedAt: 0, lastSid: s.id, open: false, objective: '' });
    const w = [s];
    if (status === 'completed' && d.autoBreak && natural && over < 60000) w.push(beginBreak(st, st.nextBreak, end));
    w.push(st); S.tx(w);
    emit({ type: 'focus-end', status, session: s, natural, late: over >= 60000, state: st });
    return s;
  };
  /* Start a break: after a focus, from the ready state, or in the middle of a focus (the focus is held, not ended). */
  T.startBreak = (kind) => {
    const st = T.state(); const now = Date.now(); kind = kind || st.nextBreak || 'short';
    if (st.phase === 'focus') {
      const s = sess(st.sid); if (!s) return null;
      const el = T.elapsed(st, now); st.held = { sid: st.sid, open: !!st.open, accMs: el, plannedMs: st.plannedMs, pausedAt: st.pausedAt || now };
      s.status = 'paused'; const b = beginBreak(st, kind, now, true); S.tx([s, b, st]); return st;
    }
    if (!['break-ready', 'focus-ready', 'idle'].includes(st.phase)) return null;
    const b = beginBreak(st, kind, now); S.tx([b, st]); return st;
  };
  T.endBreak = (status = 'completed', { now = Date.now(), natural = false } = {}) => {
    const st = T.state(); if (!['short', 'long'].includes(st.phase)) return null;
    const b = sess(st.sid); const el = T.elapsed(st, now); const over = status === 'completed' ? Math.max(0, el - st.plannedMs) : 0; const end = now - over;
    const w = [];
    if (b && ['running', 'paused'].includes(b.status)) { b.status = status; b.end = iso(Math.max(end, new Date(b.start).getTime())); b.actualSec = Math.round((status === 'completed' ? Math.min(el, st.plannedMs) : el) / 1000); w.push(b); }
    if (st.phase === 'long') st.cycle = 0;
    const d = T.dur(st); const auto = d.autoFocus && natural && over < 60000;
    if (st.held) { // return to the focus that was held during an unscheduled break
      const h = st.held; const s = sess(h.sid); st.held = null;
      Object.assign(st, { phase: 'focus', open: !!h.open, sid: h.sid, plannedMs: h.plannedMs, accMs: h.accMs, runAt: auto ? end : 0, pausedAt: auto ? 0 : h.pausedAt });
      if (s) { if (auto) { s.status = 'running'; s.pausedSec = (s.pausedSec || 0) + Math.round((end - h.pausedAt) / 1000); markRun(end); } w.push(s); }
    } else if (auto && d.transitionSec > 0) countdown(st, 'transition', d.transitionSec, end);
    else if (auto) w.push(beginFocus(st, end));
    else Object.assign(st, { phase: 'focus-ready', sid: '', runAt: 0, accMs: 0, pausedAt: 0 });
    w.push(st); S.tx(w);
    emit({ type: 'break-end', status, session: b, natural, late: over >= 60000, state: st });
    return st;
  };
  T.skipBreak = () => {
    const st = T.state();
    if (st.phase === 'break-ready') { st.phase = 'focus-ready'; if (st.nextBreak === 'long') st.cycle = 0; return S.put(st); }
    if (['short', 'long'].includes(st.phase)) return T.endBreak('interrupted');
    return null;
  };
  T.reset = () => {
    const st = T.state(); if (!T.RUNNING.includes(st.phase)) return null; const now = Date.now();
    const running = !!st.runAt; st.accMs = 0; st.runAt = running ? now : 0; st.pausedAt = running ? 0 : now; if (running) markRun(now);
    const s = st.sid && sess(st.sid); const w = [st]; if (s) { s.start = iso(now); s.pausedSec = 0; w.push(s); }
    S.tx(w); return st;
  };
  T.abandon = () => T.endFocus('abandoned');
  /* Finish: close the whole sequence and return to the start. A running focus is kept as completed or interrupted. */
  T.finish = () => {
    let st = T.state(); const summary = { done: st.seqDone || 0, sec: st.seqSec || 0 };
    if (st.phase === 'focus') { const r = T.endFocus(st.open || T.remaining(st) <= 0 ? 'completed' : 'interrupted'); if (r && r.actualSec) summary.sec += r.actualSec; if (r && r.status === 'completed') summary.done++; }
    st = T.state();
    if (['short', 'long'].includes(st.phase)) {
      const h = st.held; T.endBreak('interrupted'); st = T.state();
      if (h && st.phase === 'focus') { const r = T.endFocus('interrupted'); if (r && r.actualSec) summary.sec += r.actualSec; }
      st = T.state();
    }
    Object.assign(st, { stype: '', phase: 'idle', sid: '', runAt: 0, accMs: 0, pausedAt: 0, cycle: 0, seqDone: 0, seqSec: 0, seqStart: '', held: null, nextBreak: 'short', over: {} });
    S.put(st); return summary;
  };

  /* Called on every tick, on load and when the page becomes visible again: completes whatever has run out, at its real end time. */
  T.check = () => {
    const st = T.state(); if (!T.isRunning(st)) return null;
    const now = Date.now(); if (T.elapsed(st, now) < st.plannedMs) return null;
    if (st.phase === 'prep' || st.phase === 'transition') {
      const end = now - Math.max(0, T.elapsed(st, now) - st.plannedMs);
      const s = beginFocus(st, end); S.tx([s, st]); emit({ type: 'focus-start', natural: true, state: st }); return st;
    }
    if (st.phase === 'focus' && st.open) { const s = sess(st.sid); st.accMs = st.plannedMs; st.runAt = 0; st.pausedAt = now; const w = [st]; if (s) { s.status = 'paused'; w.push(s); } S.tx(w); emit({ type: 'open-limit', natural: true, state: st }); return st; }
    if (st.phase === 'focus') return T.endFocus('completed', { now, natural: true });
    return T.endBreak('completed', { now, natural: true });
  };
  /* Two open pages: whichever finishes first wins; the other sees the new state and does nothing. */

  /* ---------- sound (generated, no files) ---------- */
  let ctx = null;
  T.audio = () => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch { ctx = null; } return ctx; };
  T.SOUNDS = [['chime', 'Soft chime'], ['bell', 'Bell'], ['wood', 'Wood block'], ['rise', 'Rising tones']];
  const tone = (c, f, t0, dur, vol, type = 'sine') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); o.connect(g).connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.05); };
  T.play = (name, vol) => {
    const p = T.prefs(); const c = T.audio(); if (!c) return false; const v = Math.max(0.0002, (vol ?? p.volume) * 0.5); const t = c.currentTime + 0.02;
    if (name === 'bell') { tone(c, 880, t, 1.6, v); tone(c, 1320, t, 1.1, v * 0.35); }
    else if (name === 'wood') { tone(c, 520, t, 0.12, v, 'triangle'); tone(c, 520, t + 0.22, 0.12, v, 'triangle'); }
    else if (name === 'rise') { tone(c, 523, t, 0.35, v); tone(c, 659, t + 0.18, 0.35, v); tone(c, 784, t + 0.36, 0.6, v); }
    else if (name === 'tick') tone(c, 1800, t, 0.03, v * 0.25, 'square');
    else { tone(c, 659, t, 0.9, v); tone(c, 988, t + 0.25, 1.1, v * 0.7); }
    return true;
  };

  /* ---------- the one clock loop (runs on every page of the app) ---------- */
  T.fmt = (ms) => { const s = Math.ceil(ms / 1000); const m = Math.floor(s / 60); return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  T.PHASE_LABEL = { idle: 'Ready', prep: 'Get ready', focus: 'Focus', short: 'Short break', long: 'Long break', transition: 'Next focus soon', 'break-ready': 'Time for a break', 'focus-ready': 'Ready for the next focus' };
  T.tickers = new Set();
  let lastSec = -1;
  T.loop = () => {
    T.check();
    const st = T.state(); const p = T.prefs();
    const sec = Math.ceil(T.remaining(st) / 1000);
    if (T.isRunning(st) && st.phase === 'focus' && p.tick && p.audio && sec !== lastSec && document.visibilityState === 'visible') T.play('tick');
    lastSec = sec;
    T.tickers.forEach((f) => { try { f(st); } catch (e) { console.error(e); } });
  };
  T.start0 = () => {
    if (T.state().runAt) markRun(T.state().runAt);
    T.loop(); setInterval(T.loop, 250);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') T.loop(); });
  };
})();
