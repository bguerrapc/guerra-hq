/* Guerra HQ — GUERRA QUEST board: level, quests, achievements, rewards, rhythm, rest & joy, settings.
 * Kept apart from the main dashboard; Home shows Quest widgets only if chosen in Settings. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts, Q = HQ.quest, T = HQ.timer;
  const V = (HQ.views.quest = { title: 'Quest board' });
  const st = { tab: 'board', ledger: '' };
  const TABS = [['board', 'Board'], ['quests', 'Quests'], ['achievements', 'Achievements'], ['store', 'Store'], ['rewards', 'Rewards'], ['history', 'XP history'], ['settings', 'Settings']];
  const ACT_LABEL = { task: 'Task', milestone: 'Milestone', project: 'Project', note: 'Note', checklist: 'Checklist', reflection: 'Reflection', weekly: 'Weekly review', focus: 'Focus', quest: 'Quest', achievement: 'Achievement', reward: 'Store' };
  const GLYPH = { start: '✦', consistency: '◷', knowledge: '❖', focus: '◎', projects: '▲', growth: '❀', rest: '☾' };
  const mins = (m) => U.fmtMin(Math.round(m)) || '0m';

  V.render = (arg) => {
    if (TABS.some((t) => t[0] === arg)) st.tab = arg;
    else if (!arg) st.tab = 'board';
    else if (arg && S.get(arg) && S.get(arg).type === 'quest') { st.tab = 'quests'; setTimeout(() => editQuest(S.get(arg)), 0); }
    else if (arg && S.get(arg) && S.get(arg).type === 'reward') { st.tab = 'store'; if (V.shown !== arg) { V.shown = arg; setTimeout(() => HQ.shop.open(arg), 0); } }
    if (!S.get(arg)) V.shown = '';
    const c = Q.cfg();
    if (!c.enabled && st.tab !== 'settings') return `<header class="ph"><div><h1>Quest board</h1><p>Gamification is turned off. Tasks, the focus timer and Progress work exactly the same.</p></div></header>
      <section class="card"><p>Your XP and achievements are still counted quietly, so nothing is lost if you turn it back on.</p><button class="btn primary" data-act="q-enable">Turn Guerra Quest on</button> <button class="btn" data-act="q-tab" data-t="settings">Settings</button></section>`;
    return `<header class="ph"><div><h1>Quest board</h1><p>Progress, made visible. Not a competition — every step counts, and nothing is ever taken away.</p></div>
      <div class="ph-actions"><button class="btn primary" data-act="q-new">${U.icon('plus')} New quest</button></div></header>
      <div class="toolbar"><div class="seg" role="tablist">${TABS.map(([k, l]) => `<button role="tab" class="${st.tab === k ? 'on' : ''}" aria-selected="${st.tab === k}" data-act="q-tab" data-t="${k}">${l}</button>`).join('')}</div></div>
      ${{ board, quests: questsTab, achievements: achTab, store: HQ.shop.tab, rewards: rewardsTab, history: historyTab, settings: settingsTab }[st.tab]()}`;
  };

  /* ---------- pieces ---------- */
  V.levelCard = (compact = false) => {
    const xp = Q.total(), lv = Q.level(xp), c = Q.cfg();
    return `<section class="card lv-card ${compact ? 'compact' : ''}"><div class="lv-top"><div class="lv-badge" aria-hidden="true">${lv.n}</div><div><p class="lv-title">${U.esc(c.title || lv.name)}</p><p class="muted small">Level ${lv.n} · ${U.esc(lv.name)} · ${xp.toLocaleString()} XP</p></div></div>
      <div class="prog lv-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${lv.pct}" aria-label="Progress to the next level"><i style="width:${lv.pct}%"></i></div>
      <p class="small muted">${lv.next ? `${lv.need.toLocaleString()} XP to level ${lv.next.n} · ${U.esc(lv.next.name)}` : 'Highest level reached. Your story keeps going.'}</p></section>`;
  };
  const qRow = (q) => {
    const p = Q.questProgress(q); const done = q.status === 'completed', lapsed = Q.lapsed(q);
    const when = q.questType === 'daily' ? (q.period === U.today() ? 'Today' : U.fmtDate(q.period)) : q.questType === 'weekly' ? 'Week of ' + U.fmtDate(q.period, { rel: false, weekday: false }) : q.dueDate ? 'by ' + U.fmtDate(q.dueDate) : 'Personal';
    const unit = (Q.METRICS.find((m) => m[0] === q.metric) || [])[2] || '';
    return `<li class="qrow ${done ? 'done' : ''} ${q.status === 'abandoned' ? 'gone' : ''}">
      <div class="q-main"><button class="linkish q-title" data-act="q-edit" data-id="${q.id}">${U.esc(q.title)}</button>
        <span class="q-meta"><span class="q-type q-${q.questType}">${U.esc(M.label(Q.QTYPES, q.questType))}</span><span class="muted small">${U.esc(when)}${q.repeat ? ' · repeats' : ''}${q.reward ? ` · ${q.reward} XP` : ''}${lapsed ? ' · from earlier, no penalty' : ''}${Q.snoozed(q) ? ' · postponed to ' + U.esc(U.fmtDate(q.postponedTo)) : ''}</span></span>
        ${(q.steps || []).length ? `<ul class="q-steps">${q.steps.map((s) => `<li><label><input type="checkbox" data-act="q-step" data-id="${q.id}" data-s="${s.id}" ${s.done ? 'checked' : ''} ${done ? 'disabled' : ''}> ${U.esc(s.text)}</label></li>`).join('')}</ul>` : ''}
        <div class="q-prog"><span class="prog"><i style="width:${p.pct}%"></i></span><span class="small muted">${q.metric === 'manual' && !(q.steps || []).length ? (done ? 'Done' : 'Mark it done when you are ready') : `${p.cur} of ${p.target} ${unit}`}</span></div></div>
      <div class="q-act">${done ? `<span class="st st-completed">Completed</span>` : q.status === 'abandoned' ? `<button class="btn sm" data-act="q-reactivate" data-id="${q.id}">Pick up again</button>`
        : `${q.metric === 'manual' ? `<button class="btn sm" data-act="q-complete" data-id="${q.id}">${U.icon('check')} Done</button>` : ''}${lapsed || Q.snoozed(q) ? `<button class="btn sm" data-act="q-today" data-id="${q.id}">Do it now</button>` : `<button class="btn sm ghost" data-act="q-postpone" data-id="${q.id}" title="Move to the next day, week, or a week later">Postpone</button>`}<button class="btn sm ghost" data-act="q-abandon" data-id="${q.id}">Let go</button>`}</div></li>`;
  };
  const groups = () => {
    const xs = S.live('quest'); const td = U.today(), ws = U.weekStart(td);
    const active = xs.filter((q) => q.status === 'active' && !Q.lapsed(q) && !Q.snoozed(q));
    return {
      daily: active.filter((q) => q.questType === 'daily' && q.period <= td), weekly: active.filter((q) => q.questType === 'weekly' && q.period <= ws), personal: active.filter((q) => q.questType === 'personal'),
      later: xs.filter((q) => q.status === 'active' && (Q.snoozed(q) || (q.questType === 'daily' && q.period > td) || (q.questType === 'weekly' && q.period > ws))),
      lapsed: xs.filter(Q.lapsed), done: xs.filter((q) => q.status === 'completed').sort(U.byKey('completedAt', -1)), gone: xs.filter((q) => q.status === 'abandoned').sort(U.byKey('abandonedAt', -1)),
      doneToday: xs.filter((q) => q.status === 'completed' && Q.dOf(q.completedAt) === td),
    };
  };
  const suggestions = (type) => {
    const g = groups(); const have = new Set([...g.daily, ...g.weekly, ...g.doneToday].map((q) => q.title));
    return Q.SUGGEST[type].filter(([t]) => !have.has(t));
  };

  /* ---------- board ---------- */
  function board() {
    const g = groups(); const un = Q.unlocked(); const c = Q.cfg();
    const recentAch = [...S.all('ach')].sort(U.byKey('unlockedAt', -1)).slice(0, 3);
    const ledger = Q.ledger().slice(0, 6);
    const td = U.today(), day = M.day(td);
    const ss = Q.focusSessions(); const ws = U.weekStart(td);
    const fsum = (xs) => xs.reduce((n, s) => n + Q.creditSec(s), 0) / 60;
    const today = ss.filter((s) => Q.dOf(s.start) === td), week = ss.filter((s) => Q.dOf(s.start) >= ws);
    const shown = [...g.daily, ...g.weekly, ...g.personal.slice(0, 4)];
    const sug = suggestions('daily').slice(0, 3);
    return `<div class="qb-grid"><div>
      ${V.levelCard()}
      <section class="card section"><div class="card-h"><h2>${U.icon('flag')} Active quests</h2><button class="btn sm" data-act="q-tab" data-t="quests">All quests</button></div>
        ${shown.length ? `<ul class="qlist">${shown.map(qRow).join('')}</ul>` : UI.empty('No active quests', 'Quests are optional. Add one below, or create your own.')}
        ${g.doneToday.length ? `<p class="small muted" style="margin-top:10px">${U.icon('check')} Completed today: ${g.doneToday.map((q) => U.esc(q.title)).join(', ')}</p>` : ''}
        ${sug.length ? `<h3 class="group-h">Ideas for today</h3><div class="chips">${sug.map(([t, m, n, r]) => `<button class="chip" data-act="q-suggest" data-type="daily" data-t="${U.esc(t)}" data-m="${m}" data-n="${n}" data-r="${r}">${U.icon('plus')} ${U.esc(t)}</button>`).join('')}</div>` : ''}
      </section>
      <section class="card section"><div class="card-h"><h2>${U.icon('sun')} Rest & joy today</h2><span class="muted small">Rest is part of progress</span></div>
        <div class="chips">${Q.JOYS.map(([k, l]) => { const on = k === 'rest' ? !!day.rest : (day.joys || []).includes(k); return `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-act="q-joy" data-k="${k}" data-d="${td}">${U.esc(l)}</button>`; }).join('')}</div>
        <p class="small muted" style="margin:10px 0 0">Planning a rest day ahead? <button class="linkish" data-act="q-rest-plan">Mark another day as rest</button>. Rest days never break a rhythm.</p></section>
    </div><div>
      <section class="card"><div class="card-h"><h2>${U.icon('focus')} Focus</h2><a class="small" href="#timer">Open the timer</a></div>
        <div class="stats"><a href="#timer"><b>${mins(fsum(today))}</b><span>today</span></a><a href="#timer"><b>${today.filter((s) => s.status === 'completed').length}</b><span>rounds today</span></a><a href="#progress"><b>${mins(fsum(week))}</b><span>this week</span></a><a href="#progress"><b>${Math.round(fsum(ss) / 60)}h</b><span>all time</span></a></div></section>
      ${c.rhythm ? rhythmCard() : ''}
      <section class="card section"><div class="card-h"><h2>${U.icon('star')} Recent achievements</h2><button class="btn sm" data-act="q-tab" data-t="achievements">${un.size} of ${Q.ACH.length}</button></div>
        ${recentAch.length ? `<ul class="mini">${recentAch.map((a) => { const d = Q.achById(a.achId); return d ? `<li><span class="ach-g sm">${GLYPH[d.cat]}</span><span class="t"><b>${U.esc(d.name)}</b> <span class="muted small">${U.esc(d.desc)}</span></span><span class="m">${U.esc(U.ago(a.unlockedAt))}</span></li>` : ''; }).join('')}</ul>` : '<p class="muted small">Your first achievement is one small step away — complete any task.</p>'}</section>
      <section class="card section"><div class="card-h"><h2>${U.icon('list')} Recent rewards</h2><button class="btn sm" data-act="q-tab" data-t="history">History</button></div>
        ${ledger.length ? `<ul class="mini">${ledger.map((x) => `<li><span class="t">${U.esc(x.label || ACT_LABEL[x.activity] || x.activity)}</span><span class="xp">+${x.xp}</span></li>`).join('')}</ul>` : '<p class="muted small">Nothing yet.</p>'}</section>
      ${milestonesCard()}
    </div></div>`;
  }
  function rhythmCard() {
    const r = Q.rhythm();
    return `<section class="card section"><div class="card-h"><h2>${U.icon('repeat')} Rhythm</h2><span class="muted small">optional</span></div>
      <div class="rhythm" role="img" aria-label="Last 12 weeks: ${r.weeks.filter((w) => w.kept).length} weeks with ${r.target} or more active or rest days">${r.weeks.map((w) => `<span class="rw ${w.kept ? 'kept' : ''} ${w.current ? 'cur' : ''}" title="Week of ${U.esc(U.fmtDate(w.w, { rel: false }))}: ${w.active} active, ${w.rest} rest"><i style="height:${Math.max(8, Math.min(100, ((w.active + w.rest) / 7) * 100))}%"></i></span>`).join('')}</div>
      <p class="small" style="margin:8px 0 0">${r.thisWeek.kept ? `This week already has ${r.target} days that count.` : `This week: ${r.thisWeek.active + r.thisWeek.rest} of ${r.target} days so far.`} ${r.run > 1 ? `${r.run} weeks in a row.` : ''}</p>
      <p class="small muted" style="margin:4px 0 0">A week counts with ${r.target} days of activity or planned rest. Any week can start a new run; nothing earned is ever lost.</p></section>`;
  }
  function milestonesCard() {
    const items = [
      ...Q.levelDates().map((l) => ({ at: l.at, t: `Reached level ${l.n} · ${l.name}` })),
      ...S.live('quest').filter((q) => q.questType === 'personal' && q.status === 'completed').map((q) => ({ at: q.completedAt, t: `Personal quest: ${q.title}` })),
      ...S.live('project').filter((p) => p.status === 'completed').map((p) => ({ at: p.completedAt || p.updatedAt, t: `Completed project: ${M.displayTitle(p)}` })),
      ...S.live('idea').filter((i) => i.kind === 'goal' && i.status === 'done').map((i) => ({ at: i.updatedAt, t: `Personal goal: ${i.title}` })),
    ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 6);
    return `<section class="card section"><div class="card-h"><h2>${U.icon('milestone')} Personal milestones</h2><a class="small" href="#progress">Timeline</a></div>
      ${items.length ? `<ul class="mini">${items.map((i) => `<li><span class="t">${U.esc(i.t)}</span><span class="m">${U.esc(U.fmtDate(Q.dOf(i.at)))}</span></li>`).join('')}</ul>` : '<p class="muted small">Levels, completed projects and personal quests will gather here.</p>'}</section>`;
  }

  /* ---------- quests tab ---------- */
  function questsTab() {
    const g = groups();
    const sec = (title, xs, empty, extra = '') => `<section class="section"><h3 class="group-h">${title} <span class="n">${xs.length}</span></h3>${xs.length ? `<ul class="qlist card">${xs.map(qRow).join('')}</ul>` : empty ? `<p class="muted small">${empty}</p>` : ''}${extra}</section>`;
    const sugg = (type) => { const xs = suggestions(type); return xs.length ? `<div class="chips" style="margin-top:8px">${xs.map(([t, m, n, r]) => `<button class="chip" data-act="q-suggest" data-type="${type}" data-t="${U.esc(t)}" data-m="${m}" data-n="${n}" data-r="${r}">${U.icon('plus')} ${U.esc(t)}</button>`).join('')}</div>` : ''; };
    return `${sec('Today', g.daily, 'No daily quests. They are optional — pick one if it helps.', sugg('daily'))}
      ${sec('This week', g.weekly, 'No weekly quests.', sugg('weekly'))}
      ${sec('Personal', g.personal, 'Personal quests are your own objectives, at your own pace.', sugg('personal'))}
      ${g.later.length ? sec('Postponed', g.later) : ''}
      ${g.lapsed.length ? sec('From earlier — no penalty', g.lapsed, '', '<p class="muted small">These simply were not done in their day or week. Bring one to now, or let it go. Nothing was lost.</p>') : ''}
      ${g.done.length ? sec('Completed', g.done.slice(0, 30)) : ''}
      ${g.gone.length ? sec('Let go', g.gone.slice(0, 30), '', '<p class="muted small">Letting a quest go never removes XP you earned.</p>') : ''}`;
  }
  async function editQuest(q) {
    const isNew = !q || !q.id; q = q || {};
    const projects = M.projects().filter((p) => p.status !== 'completed');
    const v = await UI.form(isNew ? 'New quest' : 'Edit quest', [
      { name: 'title', label: 'Quest', value: q.title || '', required: true, placeholder: 'e.g. Finish the literature review' },
      { name: 'questType', label: 'Kind', type: 'select', options: Q.QTYPES, value: q.questType || 'personal' },
      { name: 'metric', label: 'How progress is measured', type: 'select', options: Q.METRICS.map(([k, l]) => [k, l]), value: q.metric || 'manual' },
      { name: 'target', label: 'Objective (how many)', type: 'number', value: q.target || 1 },
      { name: 'projectId', label: 'Project (for project progress)', type: 'select', options: [['', 'Any project'], ...projects.map((p) => [p.id, M.displayTitle(p)])], value: q.projectId || '' },
      { name: 'steps', label: 'Steps, one per line (optional, for “I will mark it done myself”)', type: 'textarea', rows: 3, value: (q.steps || []).map((s) => s.text).join('\n') },
      { name: 'reward', label: 'Reward (XP)', type: 'number', value: q.reward ?? 20 },
      { name: 'dueDate', label: 'Target date for personal quests (optional, never a deadline)', type: 'date', value: q.dueDate || '' },
      { name: 'body', label: 'Notes (optional)', type: 'textarea', rows: 2, value: q.body || '' },
      { name: 'repeat', label: 'Repeat every day or week (daily and weekly quests)', type: 'checkbox', value: !!q.repeat },
    ], isNew ? 'Start quest' : 'Save');
    if (!v) return;
    const lines = String(v.steps || '').split('\n').map((s) => s.trim()).filter(Boolean);
    const old = q.steps || [];
    const steps = lines.map((t) => old.find((s) => s.text === t) || { id: U.uid(), text: t, done: false });
    const reward = Math.round(Number(v.reward)); const target = Math.round(Number(v.target));
    if (!(reward >= 0 && reward <= 500)) throw new HQ.ValidationError('Choose a reward between 0 and 500 XP.');
    if (!(target >= 1)) throw new HQ.ValidationError('The objective must be at least 1.');
    if (isNew) { Q.newQuest({ ...v, target, reward, steps, repeat: v.repeat && v.questType !== 'personal' }); UI.toast('Quest started'); return; }
    const n = M.clone(q); const typeChanged = n.questType !== v.questType;
    Object.assign(n, { title: v.title.trim(), questType: v.questType, metric: v.metric, target, reward, projectId: v.projectId, steps, dueDate: v.dueDate, body: v.body, repeat: !!v.repeat && v.questType !== 'personal' });
    if (n.repeat && !n.series) n.series = n.id;
    if (typeChanged) n.period = Q.period(n.questType);
    M.log(n, 'Edited'); S.put(n); UI.toast('Quest saved');
  }
  V.editQuest = editQuest;

  /* ---------- achievements ---------- */
  function achTab() {
    const un = Q.unlocked(); const s = Q.stats();
    return `<p class="muted">Achievements recognise real progress. Once unlocked they stay — inactivity or a quiet week never resets them.</p>
      ${Q.ACH_CATS.map(([k, l]) => `<section class="section"><h3 class="group-h">${U.esc(l)}</h3><div class="ach-grid">${Q.ACH.filter((a) => a.cat === k).map((a) => { const u = un.get(a.id); const [cur, tgt] = a.prog(s); return `<div class="ach ${u ? 'on' : ''}"><span class="ach-g">${GLYPH[a.cat]}</span><div><b>${U.esc(a.name)}</b><p class="small">${U.esc(a.desc)}</p>
        ${u ? `<p class="small muted">Unlocked ${U.esc(U.fmtDate(Q.dOf(u.unlockedAt), { rel: false }))} · +${a.xp} XP${a.title ? ` · title “${U.esc(a.title)}”` : ''}</p>` : `<div class="q-prog"><span class="prog"><i style="width:${Math.round((100 * cur) / tgt)}%"></i></span><span class="small muted">${tgt > 1 ? `${cur} of ${tgt}` : 'Not yet'} · ${a.xp} XP</span></div>`}</div></div>`; }).join('')}</div></section>`).join('')}`;
  }

  /* ---------- rewards ---------- */
  function rewardsTab() {
    const c = Q.cfg(), lv = Q.level(Q.total()).n;
    return `<p class="muted">These rewards are cosmetic, come with levels and cost nothing. Things and experiences you want are in the <a href="#quest-store">Store</a>. Every feature of Headquarters is always yours, at every level.</p>
      <section class="card section"><div class="card-h"><h2>Themes</h2></div><div class="themes">${Q.THEMES.map(([k, l, need]) => `<button class="theme-sw th-${k} ${c.theme === k ? 'on' : ''}" ${need > lv ? 'disabled' : ''} data-act="q-theme" data-k="${k}" aria-pressed="${c.theme === k}"><i></i><span>${U.esc(l)}</span><span class="muted small">${need > lv ? `Level ${need}` : c.theme === k ? 'In use' : 'Use'}</span></button>`).join('')}</div></section>
      <section class="card section"><div class="card-h"><h2>Titles</h2></div><div class="chips"><button class="chip ${!c.title ? 'on' : ''}" data-act="q-title" data-k="">Level name</button>${Q.titles().map(([t, from]) => `<button class="chip ${c.title === t ? 'on' : ''}" data-act="q-title" data-k="${U.esc(t)}" title="${U.esc(from)}">${U.esc(t)}</button>`).join('')}</div>
      <p class="small muted" style="margin:10px 0 0">New titles come with levels and some achievements.</p></section>`;
  }

  /* ---------- XP history ---------- */
  function historyTab() {
    const xs = Q.ledger().filter((x) => !st.ledger || x.activity === st.ledger);
    const acts = [...new Set(Q.ledger().map((x) => x.activity))];
    return `<p class="muted">Every reward is recorded once, with the event that earned it. XP is never removed — not for missed deadlines, not for quiet weeks.</p>
      <div class="filters"><label>Activity <select data-change="q-ledger"><option value="">All</option>${UI.opts(acts.map((a) => [a, ACT_LABEL[a] || a]), st.ledger)}</select></label></div>
      <p class="small muted">${U.plural(xs.length, 'reward')} · ${xs.reduce((n, x) => n + x.xp, 0).toLocaleString()} XP</p>
      ${xs.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>When</th><th>For</th><th>Type</th><th class="num">XP</th></tr></thead><tbody>${xs.slice(0, 500).map((x) => `<tr><td>${U.esc(U.fmtStamp(x.at))}</td><td>${S.get(x.refId) && !S.get(x.refId).deleted && !['xp', 'ach', 'day', 'session', 'week'].includes(S.get(x.refId).type) ? `<a href="#open-${x.refId}">${U.esc(x.label)}</a>` : U.esc(x.label || '')}</td><td>${U.esc(ACT_LABEL[x.activity] || x.activity)}</td><td class="num">+${x.xp}</td></tr>`).join('')}</tbody></table></div>` : UI.empty('No rewards yet', 'Complete a task or a focus round to see your first one here.')}`;
  }

  /* ---------- settings ---------- */
  function settingsTab() {
    const c = Q.cfg();
    const sw = (k, label, hint, on) => `<label class="switch"><input type="checkbox" data-change="q-cfg" data-k="${k}" ${on ? 'checked' : ''}><span><b>${label}</b>${hint ? `<span class="muted small">${hint}</span>` : ''}</span></label>`;
    return `<div class="grid2"><section class="card"><div class="card-h"><h2>Guerra Quest</h2></div><div class="stack-form">
      ${sw('enabled', 'Gamification on', 'Off hides XP, levels and quests everywhere. Tasks, the timer and Progress keep working.', c.enabled)}
      <fieldset class="intensity"><legend>Intensity</legend>${Q.INTENSITY.map(([k, l, d]) => `<label class="radio-card ${c.intensity === k ? 'on' : ''}"><input type="radio" name="qint" value="${k}" data-change="q-intensity" ${c.intensity === k ? 'checked' : ''}><span><b>${l}</b><span class="small muted">${d}</span></span></label>`).join('')}</fieldset>
      ${sw('personalXp', 'Household and personal tasks earn XP', 'Turn off to keep home life out of the points. Points already earned stay.', c.personalXp)}
      ${sw('rhythm', 'Show weekly rhythm', 'A gentle, optional view of consistency. Never a streak that can be lost.', c.rhythm)}
      <div class="fld"><label for="qRd">Days that make a week count</label><input id="qRd" type="number" min="1" max="7" value="${c.rhythmDays}" data-change="q-num" data-k="rhythmDays"></div>
      <fieldset><legend>Show on Home</legend><p class="small muted" style="margin:0 0 6px">Quest stays off your main dashboard unless you choose.</p>${[['level', 'Level and XP'], ['quests', 'Today’s quests'], ['store', 'Points and rewards within reach'], ['focus', 'Focus today']].map(([k, l]) => `<label class="check-line"><input type="checkbox" data-change="q-home" data-k="${k}" ${c.homeWidgets.includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
      </div></section>
      <section class="card"><div class="card-h"><h2>XP values</h2></div><p class="small muted">Changes apply to future rewards. Earned XP never changes.</p>
      <div class="xp-grid">${Q.XP_ACTIVITIES.map(([k, l]) => `<label>${U.esc(l)}<input type="number" min="0" max="500" value="${c.xp[k]}" data-change="q-xp" data-k="${k}"></label>`).join('')}</div>
      <div class="stack-form" style="margin-top:14px">
      <div class="fld"><label for="qPart">Focus rounds that end early</label><select id="qPart" data-change="q-cfg-sel" data-k="partial">${UI.opts([['proportional', 'Earn a share for the time focused (5 minutes or more)'], ['none', 'No XP for rounds that end early']], c.partial)}</select></div>
      <div class="fld"><label for="qMin">Shortest round that earns XP (minutes)</label><input id="qMin" type="number" min="1" max="120" value="${c.minFocusMin}" data-change="q-num" data-k="minFocusMin"></div>
      <div class="fld"><label for="qCap">Focus rounds per day that earn XP</label><input id="qCap" type="number" min="1" max="30" value="${c.dailyFocusCap}" data-change="q-num" data-k="dailyFocusCap"><span class="hint">More rounds are still recorded. Sustainable days matter more than long ones.</span></div>
      <p class="small muted">Abandoned rounds never earn XP. Rest days never cost anything.</p></div></section>
      <section class="card"><div class="card-h"><h2>Focus categories</h2></div><p class="small muted">Used by the Progress page. Assign them on projects and tasks.</p>
        <ul class="mini">${c.categories.map((k, i) => `<li><input value="${U.esc(k)}" data-change="q-cat-ren" data-i="${i}" aria-label="Category name"><button class="icon-btn sm" data-act="q-cat-del" data-i="${i}" aria-label="Remove ${U.esc(k)}">${U.icon('x')}</button></li>`).join('')}</ul>
        <form class="quick-add" data-submit="q-cat-add"><label class="sr" for="qCatN">New category</label><input id="qCatN" placeholder="New category" autocomplete="off"><button class="btn" type="submit">Add</button></form></section></div>`;
  }

  /* ---------- Home widgets (only those chosen) ---------- */
  V.homeCard = () => {
    const c = Q.cfg(); if (!c.enabled || !c.homeWidgets.length) return '';
    const parts = [];
    if (c.homeWidgets.includes('level')) { const lv = Q.level(Q.total()); parts.push(`<div class="hq-lv"><b>${U.esc(c.title || lv.name)}</b><span class="muted small">Level ${lv.n} · ${Q.total().toLocaleString()} XP</span><span class="prog"><i style="width:${lv.pct}%"></i></span></div>`); }
    if (c.homeWidgets.includes('quests')) { const g = groups(); const xs = [...g.daily, ...g.weekly].slice(0, 4); parts.push(xs.length ? `<ul class="mini">${xs.map((q) => { const p = Q.questProgress(q); return `<li><a class="t" href="#open-${q.id}">${U.esc(q.title)}</a><span class="prog" style="width:70px"><i style="width:${p.pct}%"></i></span></li>`; }).join('')}</ul>` : '<p class="small muted">No quests for today.</p>'); }
    if (c.homeWidgets.includes('store')) { const xs = M.rewards().filter((r) => M.rewardState(r) === 'available').slice(0, 3); parts.push(`<p class="small">${U.icon('gift')} <a href="#quest-store">${M.points().toLocaleString()} points to spend</a>${xs.length ? '. Within reach: ' + xs.map((r) => `<a href="#open-${r.id}">${U.esc(r.title)}</a>`).join(', ') : ''}</p>`); }
    if (c.homeWidgets.includes('focus')) { const td = U.today(); const xs = Q.focusSessions().filter((s) => Q.dOf(s.start) === td); parts.push(`<p class="small">${U.icon('focus')} ${mins(xs.reduce((n, s) => n + Q.creditSec(s), 0) / 60)} focused today · ${xs.filter((s) => s.status === 'completed').length} rounds · <a href="#timer">timer</a></p>`); }
    return `<section class="card section hq-quest"><div class="card-h"><h2>${U.icon('star')} Quest</h2><a class="small" href="#quest">Board</a></div>${parts.join('')}</section>`;
  };

  /* ---------- feedback: immediate, understandable, never overwhelming ---------- */
  V.celebrate = (title, text) => {
    document.querySelectorAll('.celebrate').forEach((e) => e.remove());
    const el = document.createElement('div'); el.className = 'celebrate'; el.setAttribute('role', 'status');
    el.innerHTML = `<div class="cel-card"><span class="cel-spark" aria-hidden="true">✦</span><b>${U.esc(title)}</b><span>${U.esc(text)}</span><button class="btn sm" data-x>Lovely</button></div>`;
    document.body.appendChild(el); const close = () => el.remove();
    el.querySelector('[data-x]').onclick = close; el.addEventListener('click', (e) => { if (e.target === el) close(); }); setTimeout(close, 5000);
  };
  Q.listeners.add((ev) => {
    const c = Q.cfg(); if (!c.enabled || M.quietNow()) return;
    const sum = (xs) => xs.reduce((n, t) => n + t.xp, 0);
    if (ev.first) { const n = sum(ev.gained); if (n && c.intensity !== 'minimal') UI.toast(`Guerra Quest counted your past work: ${n.toLocaleString()} XP · level ${Q.level(ev.after).n}, ${Q.level(ev.after).name}.`, { ms: 8000, action: { label: 'Quest board', fn: () => HQ.app.go('quest') } }); return; }
    if (c.intensity === 'minimal') return;
    const fresh = ev.fresh.filter((t) => t.activity !== 'achievement'); const n = sum(fresh);
    const imm = c.intensity === 'immersive';
    if (ev.levelUp) { if (imm) V.celebrate(`Level ${ev.levelUp.n} · ${ev.levelUp.name}`, 'A new level, a new theme or title to try in Rewards.'); else UI.toast(`Level up — you are now ${ev.levelUp.name} (level ${ev.levelUp.n}).`, { ms: 7000 }); }
    else if (ev.newAch.length && !ev.first) { const a = ev.newAch[0]; if (imm) V.celebrate(`Achievement: ${a.name}`, a.desc + ` +${a.xp} XP`); else UI.toast(`Achievement unlocked: ${a.name} (+${a.xp} XP)`, { ms: 6000 }); }
    if (n) {
      if (imm && !document.body.classList.contains('no-anim')) { const f = document.createElement('div'); f.className = 'xp-float'; f.textContent = `+${n} XP`; document.body.appendChild(f); setTimeout(() => f.remove(), 1600); }
      else if (!ev.levelUp && !ev.newAch.length) UI.toast(`+${n} XP${fresh.length === 1 ? ' · ' + (fresh[0].label || '') : ''}`, { ms: 2600 });
    }
    for (const q of ev.completedQuests) if (c.intensity !== 'minimal') UI.toast(`Quest complete: ${q.title}${q.reward ? ` (+${q.reward} XP)` : ''}`, { ms: 5000 });
  });
  /* timer notices: visual and sound are independent */
  T.listeners.add((e) => {
    if (!e.natural || e.late) return;
    const p = T.prefs(); const label = e.type === 'open-limit' ? 'This session has counted four hours and is paused. Finish it, or resume if you are still working.' : e.type === 'focus-end' ? 'Focus round complete — time for a break.' : e.type === 'break-end' ? 'Break is over. Start the next focus whenever you are ready.' : 'Focus started.';
    if (p.audio) T.play(p.sound);
    if (p.visual) { UI.toast(label, { ms: 9000, action: HQ.app.view === 'timer' ? null : { label: 'Timer', fn: () => HQ.app.go('timer') } }); const chip = document.getElementById('tchip'); if (chip) { chip.classList.remove('flash'); void chip.offsetWidth; chip.classList.add('flash'); } }
  });

  /* ---------- actions ---------- */
  const rr = () => HQ.app.render(true);
  A['q-tab'] = (el) => HQ.app.go('quest', el.dataset.t === 'board' ? '' : el.dataset.t);
  A['q-enable'] = () => { Q.saveCfg({ enabled: true }); applyBody(); };
  A['q-new'] = () => editQuest(null);
  A['q-edit'] = (el) => editQuest(S.get(el.dataset.id));
  A['q-suggest'] = (el) => { const d = el.dataset; Q.newQuest({ title: d.t, questType: d.type, metric: d.m, target: +d.n, reward: +d.r }); UI.toast('Quest added. It is optional — let it go any time.'); };
  A['q-complete'] = (el) => Q.completeManual(el.dataset.id);
  A['q-postpone'] = (el) => { const q = Q.postpone(el.dataset.id); UI.toast(`Postponed${q.questType === 'personal' ? ' for a week' : ''}. No penalty.`); };
  A['q-today'] = (el) => Q.bringToday(el.dataset.id);
  A['q-abandon'] = (el) => { const before = M.clone(S.get(el.dataset.id)); Q.abandon(el.dataset.id); UI.toast('Let go. Any XP you earned stays with you.', { undo: () => S.put(before) }); };
  A['q-reactivate'] = (el) => Q.reactivate(el.dataset.id);
  A['q-step'] = (el) => {
    const q = M.clone(S.get(el.dataset.id)); const s = q.steps.find((x) => x.id === el.dataset.s); s.done = el.checked; S.put(q);
    if (q.steps.every((x) => x.done)) Q.completeManual(q.id);
  };
  A['q-joy'] = (el) => Q.toggleJoy(el.dataset.d, el.dataset.k);
  A['q-rest-plan'] = async () => { const v = await UI.form('Plan a rest day', [{ name: 'd', label: 'Day', type: 'date', value: U.addDays(U.today(), 1), required: true }], 'Mark as rest day'); if (!v) return; if (!U.isDate(v.d)) throw new HQ.ValidationError('Choose a valid day.'); if (!M.day(v.d).rest) Q.toggleJoy(v.d, 'rest'); UI.toast(`${U.fmtDate(v.d)} is a planned rest day. Enjoy it.`); };
  A['q-theme'] = (el) => { Q.saveCfg({ theme: el.dataset.k }); Q.applyTheme(); };
  A['q-title'] = (el) => Q.saveCfg({ title: el.dataset.k });
  A['q-ledger'] = (el) => { st.ledger = el.value; rr(); };
  A['q-cfg'] = (el) => { Q.saveCfg({ [el.dataset.k]: el.checked }); applyBody(); Q.applyTheme(); };
  A['q-cfg-sel'] = (el) => Q.saveCfg({ [el.dataset.k]: el.value });
  A['q-intensity'] = (el) => { Q.saveCfg({ intensity: el.value }); applyBody(); };
  A['q-num'] = (el) => {
    const k = el.dataset.k, v = Math.round(Number(el.value)); const lim = { rhythmDays: [1, 7], minFocusMin: [1, 120], dailyFocusCap: [1, 30] }[k];
    if (!(v >= lim[0] && v <= lim[1])) { el.value = Q.cfg()[k]; throw new HQ.ValidationError(`Choose a number from ${lim[0]} to ${lim[1]}.`); }
    Q.saveCfg({ [k]: v });
  };
  A['q-xp'] = (el) => { const v = Math.round(Number(el.value)); if (!(v >= 0 && v <= 500)) { el.value = Q.cfg().xp[el.dataset.k]; throw new HQ.ValidationError('XP values go from 0 to 500.'); } Q.saveCfg({ xp: { ...Q.cfg().xp, [el.dataset.k]: v } }); };
  A['q-home'] = (el) => { const s = new Set(Q.cfg().homeWidgets); el.checked ? s.add(el.dataset.k) : s.delete(el.dataset.k); Q.saveCfg({ homeWidgets: [...s] }); };
  A['q-cat-add'] = () => { const i = document.getElementById('qCatN'); const v = i.value.trim(); if (!v) throw new HQ.ValidationError('Write a category name.'); const c = Q.cfg().categories; if (c.includes(v)) throw new HQ.ValidationError('That category already exists.'); Q.saveCfg({ categories: [...c, v] }); i.value = ''; };
  A['q-cat-ren'] = (el) => {
    const c = [...Q.cfg().categories]; const old = c[+el.dataset.i]; const v = el.value.trim(); if (!v || (v !== old && c.includes(v))) { el.value = old; throw new HQ.ValidationError('Choose a new, unique name.'); }
    c[+el.dataset.i] = v; const recs = [...S.live('project'), ...S.live('task')].filter((r) => r.focusCat === old).map((r) => ({ ...M.clone(r), focusCat: v }));
    S.tx([...recs, { ...M.settings(), quest: { ...(M.settings().quest || {}), categories: c } }]);
  };
  A['q-cat-del'] = (el) => { const c = [...Q.cfg().categories]; const old = c.splice(+el.dataset.i, 1)[0]; Q.saveCfg({ categories: c }); UI.toast(`Removed “${old}”. Items using it now count as Uncategorized.`, { undo: () => Q.saveCfg({ categories: [...c.slice(0, +el.dataset.i), old, ...c.slice(+el.dataset.i)] }) }); };

  /* body classes for intensity and animations */
  function applyBody() {
    const c = Q.cfg(); const p = T.prefs();
    document.body.classList.toggle('gq-off', !c.enabled);
    document.body.classList.toggle('gq-minimal', c.intensity === 'minimal');
    document.body.classList.toggle('gq-immersive', c.intensity === 'immersive');
    document.body.classList.toggle('no-anim', c.intensity === 'minimal' || !p.animations);
  }
  V.applyBody = applyBody;
})();
