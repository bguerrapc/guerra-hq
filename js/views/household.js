/* Guerra HQ — Household, inside Personal: cleaning, maintenance and supplies. The work itself is ordinary tasks; supplies are ordinary references. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const H = (HQ.household = {});
  const PLACE = { cleaning: 'Room', maintenance: 'Equipment or place', errand: 'Place', admin: 'Where' };
  const tasks = (k) => M.tasks().filter((t) => t.area === 'personal' && (t.category || 'commitment') === k && M.isOpen(t)).sort(M.taskSort);

  H.tab = () => {
    const shop = M.shopping(), rest = M.supplies().filter((r) => !shop.includes(r)), past = M.houseHistory().slice(0, 12);
    return `<div class="cols"><div>
      ${work('cleaning', 'Cleaning', 'broom', 'Vacuum the living room, change the sheets…')}
      ${work('maintenance', 'Maintenance', 'settings', 'Clean the air filter, back up the laptop…')}
      <section class="card section-tight"><div class="card-h"><h2>${U.icon('clock')} Done around the house</h2></div>${past.length ? `<ul class="mini">${past.map((x) => `<li><button class="t linkish" data-act="open-task" data-id="${x.t.id}">${U.esc(x.t.title)}</button><span class="m">${U.esc(U.fmtStamp(x.at))}</span></li>`).join('')}</ul>` : '<p class="muted small">Each time you check something off, it is listed here with its date.</p>'}</section></div>
      <div><section class="card"><div class="card-h"><h2>${U.icon('inbox')} Shopping list <span class="muted small">${shop.length}</span></h2></div>
        ${shop.length ? `<ul class="mini hs-l">${shop.map((r) => `<li><button class="t linkish" data-act="pe-open" data-id="${r.id}">${U.esc(r.title)}</button><span class="m">${r.stock === 'ok' ? 'time to buy again' : U.esc(M.label(M.STOCK, r.stock).toLowerCase())}</span><button class="btn sm" data-act="hs-bought" data-id="${r.id}">${U.icon('check')} Bought</button></li>`).join('')}</ul>` : '<p class="muted small">Nothing to buy.</p>'}
        <form class="quick-add" data-submit="hs-add" style="margin:10px 0 0"><label class="sr" for="hsN">Add to the shopping list</label><input id="hsN" placeholder="Add something to buy" autocomplete="off"><button class="btn sm" type="submit">Add</button></form></section>
      <section class="card section"><div class="card-h"><h2>${U.icon('home')} Supplies at home</h2><button class="btn sm ghost" data-act="hs-new">${U.icon('plus')} Add</button></div>
        ${rest.length ? `<ul class="mini hs-l">${rest.map((r) => `<li><button class="t linkish" data-act="pe-open" data-id="${r.id}">${U.esc(r.title)}</button>${r.essential ? '<span class="m">essential</span>' : ''}${r.date ? `<span class="m">look again ${U.esc(U.fmtDate(r.date).toLowerCase())}</span>` : ''}<button class="btn sm ghost" data-act="hs-stock" data-id="${r.id}" data-s="low">Running low</button><button class="btn sm ghost" data-act="hs-stock" data-id="${r.id}" data-s="out">Ran out</button></li>`).join('')}</ul>` : '<p class="muted small">What you always want to have at home. Something can also come back to the list by itself every so many days.</p>'}</section></div></div>`;
  };
  const work = (k, l, icon, ph) => { const xs = tasks(k); return `<section class="card section-tight"><div class="card-h"><h2>${U.icon(icon)} ${l} <span class="muted small">${xs.length}</span></h2><button class="btn sm ghost" data-act="hs-task" data-k="${k}">${U.icon('plus')} With dates</button></div>
    ${xs.length ? group(xs, k).map(([p, g]) => `${p ? `<h3 class="group-h">${U.esc(p)}</h3>` : ''}<ul class="tlist">${g.map((t) => UI.taskRow(p ? { ...t, location: '' } : t, { tags: false })).join('')}</ul>`).join('') : ''}
    <form class="quick-add" data-submit="pe-add" data-k="${k}" style="margin:8px 0 0"><label class="sr" for="pa-${k}">Add to ${l}</label><input id="pa-${k}" placeholder="${U.esc(ph)}" autocomplete="off"><button class="btn sm" type="submit">Add</button></form></section>`; };
  const group = (xs) => { const by = new Map(); for (const t of xs) { const p = t.location || ''; by.set(p, [...(by.get(p) || []), t]); } return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])); };

  /* One form for anything that repeats or has a date: it makes an ordinary task. */
  H.newTask = async (k) => {
    const places = [...new Set(M.tasks().filter((t) => t.area === 'personal' && t.location).map((t) => t.location))].sort();
    const v = await UI.form('New responsibility', [{ name: 'title', label: 'What needs doing', required: true, autofocus: true }, { name: 'category', label: 'Area', type: 'select', options: M.PERSONAL_AREAS.filter((x) => x[0] !== 'appointment'), value: k }, { name: 'location', label: PLACE[k] || 'Place', hint: 'optional', list: places }, { name: 'date', label: 'First date', type: 'date', value: U.today() },
      { name: 'repeat', label: 'Repeats', type: 'select', options: M.REPEATS }, { name: 'every', label: 'How many days, weeks or months', type: 'number', value: 3, min: 1, max: 99, hint: 'only for “every so many”' }, { name: 'remind', label: 'Remind me on that day', type: 'checkbox' }, { name: 'remindTime', label: 'at', type: 'time', value: '09:00' }, { name: 'body', label: 'Details', type: 'textarea', rows: 2, hint: 'optional' }], 'Add');
    if (!v) return; const t = M.newResponsibility(v); UI.toast(`Added: ${t.title}${t.recur ? `. ${M.repeatText(t.recur)}` : ''}`, { undo: () => S.purge(t.id) });
  };
  A['hs-task'] = (el) => H.newTask(el.dataset.k || 'household');
  A['hs-add'] = () => { const i = document.getElementById('hsN'); M.newSupply({ title: i.value, stock: 'out' }); i.value = ''; setTimeout(() => document.getElementById('hsN')?.focus(), 30); };
  A['hs-new'] = async () => { const v = await UI.form('Supply at home', [{ name: 'title', label: 'Item', required: true, autofocus: true }, { name: 'stock', label: 'How much is there', type: 'select', options: M.STOCK, value: 'ok' }, { name: 'essential', label: 'Essential: always keep some', type: 'checkbox' }, { name: 'restockDays', label: 'Back on the list every so many days', type: 'number', min: 1, max: 999, hint: 'optional' }], 'Add'); if (!v) return; const n = v.restockDays ? Math.round(Number(v.restockDays)) : ''; if (n !== '' && !(n >= 1 && n <= 999)) throw new HQ.ValidationError('Use a number of days from 1 to 999.'); M.newSupply({ title: v.title, stock: v.stock, essential: v.essential, restockDays: n, date: n ? U.addDays(U.today(), n) : '' }); };
  A['hs-bought'] = (el) => { const old = M.clone(S.get(el.dataset.id)); M.bought(old.id); UI.toast(`Bought: ${old.title}`, { undo: () => S.put(old) }); };
  A['hs-stock'] = (el) => S.put({ ...M.clone(S.get(el.dataset.id)), stock: el.dataset.s });
})();
