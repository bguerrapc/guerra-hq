/* Guerra HQ — Pulse: a quick daily check-in and what it shows over time. It lives inside Personal and as a small card on Home.
 * Answers are kept in the day's own record; rest and joy marks are the same ones the Quest board uses. Never a diagnosis, never an instruction. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, Q = HQ.quest;
  const P = (HQ.pulse = {});
  const st = { date: U.today(), range: 30 };
  const TREND = ['energy', 'sleep', 'stress', 'focus', 'wellbeing', 'motivation'];
  const one = (v) => (v == null ? '–' : (Math.round(v * 10) / 10).toFixed(1));

  const scale = (date, [k, l, lo, hi], v) => `<fieldset class="pu-q"><legend>${U.esc(l)}</legend><div class="pu-s">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="pu-b ${v === n ? 'on' : ''}" aria-pressed="${v === n}" aria-label="${U.esc(l)}: ${n} of 5${n === 1 ? ', ' + U.esc(lo) : n === 5 ? ', ' + U.esc(hi) : ''}" data-act="pu-set" data-d="${date}" data-k="${k}" data-n="${n}">${n}</button>`).join('')}</div><div class="pu-e" aria-hidden="true"><span>${U.esc(lo)}</span><span>${U.esc(hi)}</span></div></fieldset>`;
  const advice = (level) => {
    const a = M.energyAdvice(level); if (!a) return '';
    return `<div class="pu-adv"><p><b>${U.esc(a.label)}.</b> ${U.esc(a.text)}</p>${a.tasks.length ? `<ul class="tlist">${a.tasks.map((t) => UI.taskRow(t, { tags: false })).join('')}</ul>` : ''}<p class="muted small">Only a suggestion. Your tasks and appointments stay as they are.</p></div>`;
  };

  P.homeCard = () => {
    const td = U.today(), p = M.pulse(td);
    return `<section class="card" aria-label="Pulse"><div class="card-h"><h2>${U.icon('pulse')} Pulse</h2><button class="btn sm ghost" data-act="pu-open">Full check-in</button></div>${scale(td, M.PULSE.find((m) => m[0] === 'energy'), p.energy)}${advice(p.energy)}</section>`;
  };

  P.tab = () => {
    if (st.date > U.today()) st.date = U.today();
    const td = U.today(), d = st.date, p = M.pulse(d), day = M.day(d);
    return `<div class="cols"><div><section class="card">
        <div class="card-h"><h2>${U.icon('pulse')} ${d === td ? 'How are you today?' : U.esc(U.fmtDate(d))}</h2><span class="pu-nav"><button class="icon-btn sm" data-act="pu-day" data-n="-1" aria-label="Previous day">${U.icon('left')}</button>${d === td ? '' : `<button class="btn sm" data-act="pu-day" data-n="0">Today</button><button class="icon-btn sm" data-act="pu-day" data-n="1" aria-label="Next day">${U.icon('right')}</button>`}</span></div>
        <p class="muted small">Answer only what you like. Press an answer again to clear it. Days without a check-in are simply left out.</p>
        <div class="pu-grid">${M.PULSE.map((m) => scale(d, m, p[m[0]])).join('')}</div>
        <div class="grid2">
          <div class="fld"><label for="puH">Hours of sleep <span class="hint">optional</span></label><input id="puH" type="number" inputmode="decimal" min="0" max="24" step="0.25" value="${p.sleepH ?? ''}" data-change="pu-field" data-d="${d}" data-k="sleepH"></div>
          <div class="fld"><label for="puM">Physical activity <span class="hint">minutes, optional</span></label><input id="puM" type="number" inputmode="numeric" min="0" max="1440" step="1" value="${p.moveMin ?? ''}" data-change="pu-field" data-d="${d}" data-k="moveMin"></div>
        </div>
        <h3 class="group-h">Recovery</h3>
        <div class="chips">${Q.JOYS.map(([k, l]) => { const on = k === 'rest' ? !!day.rest : (day.joys || []).includes(k); return `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-act="q-joy" data-k="${k}" data-d="${d}">${U.esc(l)}</button>`; }).join('')}</div>
        <div class="stack-form" style="margin-top:14px">
          <div class="fld"><label for="puE">Important events <span class="hint">optional</span></label><textarea id="puE" rows="2" data-change="pu-field" data-d="${d}" data-k="events">${U.esc(p.events || '')}</textarea></div>
          <div class="fld"><label for="puN">Observations <span class="hint">optional, not included in search</span></label><textarea id="puN" rows="2" data-change="pu-field" data-d="${d}" data-k="note">${U.esc(p.note || '')}</textarea></div>
        </div></section></div>
      <div>${d === td ? `<section class="card"><div class="card-h"><h2>${U.icon('sun')} What suits today</h2></div>${advice(p.energy) || '<p class="muted small">Choose your energy level to see a few suggestions.</p>'}</section>` : ''}${recent()}</div></div>
    ${trends()}
    <p class="muted small">Pulse helps you notice patterns. It is not medical advice or a diagnosis.</p>`;
  };

  function recent() {
    const xs = M.pulseDays().slice(-7).reverse();
    return `<section class="card section"><div class="card-h"><h2>Recent check-ins</h2></div>${xs.length ? `<ul class="mini">${xs.map((x) => `<li><button class="t linkish" data-act="pu-go" data-d="${x.date}">${U.esc(U.fmtDate(x.date))}</button><span class="m">${U.esc([['energy', 'energy'], ['stress', 'stress'], ['sleep', 'sleep']].filter(([k]) => x.pulse[k]).map(([k, l]) => `${l} ${x.pulse[k]}`).join(' · ') || 'notes only')}</span></li>`).join('')}</ul>` : '<p class="muted small">Your last check-ins will be listed here.</p>'}</section>`;
  }

  /* ---------- over time: one small chart for each question, all with the same scale ---------- */
  function trends() {
    const days = M.pulseDays(); if (!days.length) return '';
    const td = U.today(), from = U.addDays(td, -(st.range - 1)), xs = days.filter((d) => d.date >= from);
    const weeks = M.pulseWeeks().slice(0, 12), x = Q.index();
    const focus = (w) => x.sessions.reduce((n, s) => { const d = Q.dOf(s.start); return n + (d >= w && d < U.addDays(w, 7) ? Q.creditSec(s) / 60 : 0); }, 0);
    const done = (w) => x.done.filter((e) => e.date >= w && e.date < U.addDays(w, 7)).length;
    const cols = [...TREND.map((k) => M.PULSE.find((m) => m[0] === k))];
    return `<section class="section"><div class="toolbar"><h2 class="pg-h" style="margin:0">Trends</h2><div class="seg" role="group" aria-label="Period">${[14, 30, 90].map((n) => `<button class="${st.range === n ? 'on' : ''}" aria-pressed="${st.range === n}" data-act="pu-range" data-n="${n}">${n} days</button>`).join('')}</div></div>
      <div class="pu-charts">${cols.map((m) => chart(m, xs, from)).join('')}${chart(['sleepH', 'Hours of sleep', '', ''], xs, from, 12)}</div></section>
    <section class="section"><h2 class="pg-h">Weekly averages</h2><p class="muted small">Weeks start on Monday. Focused time and completed tasks are shown beside them as a sign of workload.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Week of</th><th class="num">Check-ins</th>${cols.map((m) => `<th class="num">${U.esc(m[1])}</th>`).join('')}<th class="num">Sleep hours</th><th class="num">Focused</th><th class="num">Tasks done</th></tr></thead>
      <tbody>${weeks.map((w) => `<tr><td style="white-space:nowrap">${U.esc(U.fmtDate(w.week, { rel: false, weekday: false }))}</td><td class="num">${w.n}</td>${cols.map((m) => `<td class="num">${one(w.avg[m[0]])}</td>`).join('')}<td class="num">${one(w.avg.sleepH)}</td><td class="num">${U.esc(U.fmtMin(Math.round(focus(w.week))) || '0m')}</td><td class="num">${done(w.week)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  function chart([k, l, lo, hi], xs, from, top = 5) {
    const pts = xs.filter((d) => d.pulse[k] != null).map((d) => ({ d: d.date, v: d.pulse[k], i: U.diffDays(from, d.date) }));
    if (!pts.length) return k === 'sleepH' ? '' : `<figure class="card chart"><figcaption><b>${U.esc(l)}</b></figcaption><div class="ch-empty">No answers in this period.</div></figure>`;
    const min = top === 5 ? 1 : 0; top = Math.max(top, ...pts.map((p) => p.v));
    const x = (i) => 2 + (96 * i) / (st.range - 1), y = (v) => 94 - (88 * (v - min)) / (top - min);
    /* days that follow one another are joined; a missing day leaves a gap instead of an invented value */
    const runs = []; for (const p of pts) { const r = runs[runs.length - 1]; r && r[r.length - 1].i === p.i - 1 ? r.push(p) : runs.push([p]); }
    const avg = pts.reduce((n, p) => n + p.v, 0) / pts.length;
    return `<figure class="card chart"><figcaption><b>${U.esc(l)}</b><span class="muted small">average ${one(avg)}${min ? `, from 1 (${U.esc(lo.toLowerCase())}) to 5 (${U.esc(hi.toLowerCase())})` : ' hours'}</span></figcaption>
      <div class="pu-ch"><span class="pu-ax" style="top:${y(top)}%">${top}</span><span class="pu-ax" style="top:${y(min)}%">${min}</span><div class="pu-pl"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${[min, (min + top) / 2, top].map((v) => `<line x1="0" x2="100" y1="${y(v)}" y2="${y(v)}" class="grid"/>`).join('')}${runs.filter((r) => r.length > 1).map((r) => `<polyline class="ln c1" vector-effect="non-scaling-stroke" points="${r.map((p) => `${x(p.i).toFixed(2)},${y(p.v).toFixed(2)}`).join(' ')}"/>`).join('')}</svg>
        ${pts.map((p) => `<button class="pu-dot" style="left:${x(p.i).toFixed(2)}%;top:${y(p.v).toFixed(2)}%" data-act="pu-go" data-d="${p.d}" data-tip="${p.v}${min ? ' of 5' : ' h'}" data-tipl="${U.esc(U.fmtDate(p.d, { rel: false }))}" aria-label="${U.esc(U.fmtDate(p.d, { rel: false }))}: ${p.v}"></button>`).join('')}</div></div>
      <div class="pu-e"><span>${U.esc(U.fmtDate(from, { rel: false, weekday: false }))}</span><span>Today</span></div></figure>`;
  }

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  A['pu-set'] = (el) => { const { d, k } = el.dataset, n = +el.dataset.n; M.savePulse(d, { [k]: M.pulse(d)[k] === n ? null : n }); };
  A['pu-field'] = (el) => {
    const { d, k } = el.dataset, num = el.type === 'number'; const old = M.pulse(d)[k] ?? '';
    if (num && el.validity.badInput) { el.value = old; throw new HQ.ValidationError('Write a number.'); }
    const v = num ? (el.value === '' ? null : Number(el.value)) : el.value.trim();
    try { M.savePulse(d, { [k]: v }); } catch (e) { el.value = old; throw e; }
  };
  A['pu-day'] = (el) => { const n = +el.dataset.n; st.date = n ? U.addDays(st.date, n) : U.today(); rr(); };
  A['pu-go'] = (el) => { st.date = el.dataset.d; rr(); document.getElementById('main').scrollTop = 0; window.scrollTo(0, 0); };
  A['pu-range'] = (el) => { st.range = +el.dataset.n; rr(); };
  A['pu-open'] = () => { st.date = U.today(); HQ.app.go('personal', 'pulse'); };
})();
