/* Guerra HQ — Archive & Trash. Nothing becomes inaccessible without an explicit, confirmed deletion. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const st = { tab: 'archive' };
  const V = (HQ.views.archive = { title: 'Archive & trash' });
  const label = (r) => (r.type === 'journal' ? `Private journal entry · ${U.fmtDate(r.date, { rel: false })}` : M.displayTitle(r));

  V.render = (arg) => {
    if (arg === 'trash' || arg === 'archive') st.tab = arg;
    const arch = S.all().filter((r) => !r.deleted && M.isArchived(r) && r.type !== 'settings' && !(r.type === 'inbox' && r.processed));
    const trash = S.all().filter((r) => r.deleted).sort(U.byKey('deletedAt', -1));
    const xs = st.tab === 'archive' ? arch : trash;
    const by = new Map(); for (const r of xs) { const k = r.type; if (!by.has(k)) by.set(k, []); by.get(k).push(r); }
    return `<header class="ph"><div><h1>Archive & trash</h1><p>${st.tab === 'archive' ? 'Archived things are out of the way but complete, with their links intact. Restore any time.' : 'Deleted things wait here until you remove them for good.'}</p></div>
      ${st.tab === 'trash' && trash.length ? `<div class="ph-actions"><button class="btn" data-act="ar-empty">${U.icon('trash')} Empty trash</button></div>` : ''}</header>
    <div class="toolbar"><div class="seg" role="tablist"><button role="tab" class="${st.tab === 'archive' ? 'on' : ''}" aria-selected="${st.tab === 'archive'}" data-act="ar-tab" data-t="archive">Archive <span class="muted">${arch.length}</span></button><button role="tab" class="${st.tab === 'trash' ? 'on' : ''}" aria-selected="${st.tab === 'trash'}" data-act="ar-tab" data-t="trash">Trash <span class="muted">${trash.length}</span></button></div></div>
    ${xs.length ? [...by.entries()].map(([k, v]) => `<h3 class="group-h">${U.esc(M.typeLabel[k] || k)} <span class="n">${v.length}</span></h3>
      <ul class="mini">${v.map((r) => `<li>${r.type === 'journal' && st.tab === 'trash' ? `<span class="t">${U.esc(label(r))}</span>` : `<a class="t" href="#open-${r.id}">${U.esc(label(r))}</a>`}<span class="m">${U.esc(st.tab === 'trash' ? 'deleted ' + U.ago(r.deletedAt) : M.where(r))}</span>
        <button class="btn sm" data-act="ar-restore" data-id="${r.id}">${U.icon('undo')} Restore</button>
        ${st.tab === 'trash' ? `<button class="btn sm ghost" data-act="ar-purge" data-id="${r.id}" aria-label="Delete forever">Delete forever</button>` : ''}</li>`).join('')}</ul>`).join('')
      : UI.empty(st.tab === 'archive' ? 'Nothing archived' : 'Trash is empty', st.tab === 'archive' ? 'Archive tasks, notes, projects or Brain Dump items to keep them without seeing them every day.' : 'Deleted items appear here first, so mistakes are easy to undo.')}`;
  };
  A['ar-tab'] = (el) => { st.tab = el.dataset.t; history.replaceState(null, '', '#archive-' + st.tab); HQ.app.render(true); };
  A['ar-restore'] = (el) => { const r = S.get(el.dataset.id); if (r.deleted) M.restore(r.id); else M.setArchived(r.id, false); UI.toast(`Restored: ${label(r)}`); };
  A['ar-purge'] = async (el) => {
    const r = S.get(el.dataset.id);
    if (!(await UI.confirm('Delete forever?', `“${label(r)}” will be removed permanently. This cannot be undone.`, 'Delete forever', true))) return;
    S.purge(r.id); UI.toast('Deleted permanently');
  };
  A['ar-empty'] = async () => {
    const xs = S.all().filter((r) => r.deleted);
    if (!(await UI.confirm('Empty trash?', `${U.plural(xs.length, 'item')} will be removed permanently. This cannot be undone.`, 'Empty trash', true))) return;
    xs.forEach((r) => S.purge(r.id)); UI.toast('Trash emptied');
  };
})();
