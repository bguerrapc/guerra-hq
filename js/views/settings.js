/* Guerra HQ — Settings & data: your name, where data lives, backup, export, import, restore. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, A = HQ.acts;
  const V = (HQ.views.settings = { title: 'Settings & data' });
  let snaps = null, ai = null;
  const loadAi = async () => { ai = await HQ.localai.status(); if (HQ.app.view === 'settings') HQ.app.render(); };
  V.after = () => { if (HQ.ext.mode() === 'model' && !ai) { ai = {}; loadAi(); } };

  V.render = () => {
    const s = M.settings(), stt = S.status;
    const counts = {}; S.all().forEach((r) => { if (!r.deleted && r.type !== 'settings') counts[r.type] = (counts[r.type] || 0) + 1; });
    if (!snaps) S.snapshots().then((x) => { snaps = x; if (HQ.app.view === 'settings') HQ.app.render(); }).catch(() => (snaps = []));
    return `<header class="ph"><div><h1>Settings & data</h1><p>Your information belongs to you. Back it up, take it with you, bring it back.</p></div></header>
    <div class="cols">
      <div>
        <section class="card"><div class="card-h"><h2>You</h2></div>
          <div class="fld"><label for="nm">Name used in your greeting</label><input id="nm" value="${U.esc(s.name || '')}" data-change="set-name" maxlength="60"></div>
        </section>
        <section class="card section"><div class="card-h"><h2>${U.icon('home')} What Home shows</h2></div>
          <p class="small muted" style="margin-top:0">Hide what you do not need and choose the order. Nothing is deleted. Sections with nothing to show stay away by themselves.</p>
          ${HQ.views.home.PLACES.map(([p, pl]) => { const xs = HQ.views.home.ordered(p); return `<h3 class="group-h">${pl}</h3><ul class="set-o">${xs.map(([k, l], i) => `<li><label class="check-line"><input type="checkbox" data-act="set-home" data-k="${k}" ${HQ.views.home.shows(k) ? 'checked' : ''}> ${U.esc(l)}</label><button class="icon-btn sm" data-act="set-home-mv" data-k="${k}" data-p="${p}" data-n="-1" ${i ? '' : 'disabled'} aria-label="Move ${U.esc(l)} up">${U.icon('up')}</button><button class="icon-btn sm" data-act="set-home-mv" data-k="${k}" data-p="${p}" data-n="1" ${i < xs.length - 1 ? '' : 'disabled'} aria-label="Move ${U.esc(l)} down">${U.icon('down')}</button></li>`).join('')}</ul>`; }).join('')}
          ${s.welcomeDismissed ? '<button class="btn sm ghost" data-act="set-welcome">Show the welcome card again</button>' : ''}
        </section>
        <section class="card section"><div class="card-h"><h2>${U.icon('bell')} Reminders</h2></div>
          <p class="small muted" style="margin-top:0">They appear on Home and as a short message while Headquarters is open.</p>
          <div class="checks" style="max-height:none">${M.NOTICES.map(([k, l]) => `<label class="check-line"><input type="checkbox" data-act="set-notice" data-k="${k}" ${M.noticeOn(k) ? 'checked' : ''}> ${U.esc(l)}</label>`).join('')}</div>
          <h3 class="group-h">Quiet hours</h3><p class="small muted">No messages between these times. What came up in the meantime is on Home and is announced afterwards. Leave both empty for none.</p>
          <div class="grid2"><div class="fld"><label for="qhF">From</label><input id="qhF" type="time" value="${U.esc((s.quiet || {}).from || '')}" data-change="set-quiet" data-k="from"></div><div class="fld"><label for="qhT">Until</label><input id="qhT" type="time" value="${U.esc((s.quiet || {}).to || '')}" data-change="set-quiet" data-k="to"></div></div>
        </section>
        <section class="card section"><div class="card-h"><h2>${U.icon('plus')} Capture categories</h2></div>
          <p class="small muted" style="margin-top:0">Your own categories, beside ${U.esc(M.CAPTURE.map((c) => c[0]).join(', '))}. Removing one here does not change items that already use it.</p>
          ${(s.captureCats || []).length ? `<ul class="mini">${s.captureCats.map((c) => `<li><span class="t">${U.esc(c)}</span><button class="icon-btn sm" data-act="set-cat-del" data-c="${U.esc(c)}" aria-label="Remove ${U.esc(c)}">${U.icon('x')}</button></li>`).join('')}</ul>` : ''}
          <form class="quick-add" data-submit="set-cat-add" style="margin:8px 0 0"><label class="sr" for="ccat">New category</label><input id="ccat" maxlength="30" placeholder="New category" autocomplete="off"><button class="btn sm" type="submit">Add</button></form>
        </section>
        <section class="card section"><div class="card-h"><h2>${U.icon('download')} Backup & export</h2></div>
          <p class="small muted">A backup is one file with every record: tasks, projects, notes, checklists, journal, settings. Attachments are included. The file is not encrypted, so keep it somewhere safe.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="set-export">${U.icon('download')} Download backup (.json)</button><button class="btn" data-act="set-copy">${U.icon('copy')} Copy backup as text</button><button class="btn" data-act="set-md">${U.icon('notes')} Export notes as Markdown</button></div>
        </section>
        <section class="card section"><div class="card-h"><h2>${U.icon('upload')} Import or restore</h2></div>
          <p class="small muted">Choose a Guerra HQ backup file, from this version or from the first Headquarters. You will see what is in it and be asked how to combine it before anything changes. Invalid files are rejected without touching your data.</p>
          <label class="btn file-btn">${U.icon('upload')} Choose backup file<input type="file" accept="application/json,.json" data-act="set-import" hidden></label>
          ${snaps && snaps.length ? `<h3 class="group-h">Automatic daily snapshots on this device</h3><ul class="mini">${snaps.slice().reverse().map((x) => `<li><span class="t">${U.esc(U.fmtDate(x.day, { rel: true }))}</span><span class="m">${Math.round(x.size / 1024)} KB</span><button class="btn sm" data-act="set-snap" data-day="${x.day}">Restore…</button></li>`).join('')}</ul>` : ''}
        </section>
      </div>
      <div>
        <section class="card"><div class="card-h"><h2>${U.icon('device')} Where your data lives</h2><a class="btn sm ghost" href="#sync">Google Drive & sync</a></div>
          <p class="small" style="margin-top:0">${U.esc(stt.detail || '')}</p>
          <dl class="kv"><dt>Waiting to sync</dt><dd>${S.pendingCount()}</dd>${Object.entries(counts).sort().map(([k, n]) => `<dt>${U.esc(M.typeLabel[k] || k)}</dt><dd>${n}</dd>`).join('')}</dl>
          ${HQ.sync.paired ? '' : '<p class="small muted">Records kept on one device only are lost if its browser storage is cleared. Download a backup now and then.</p>'}
        </section>
        <section class="card section"><div class="card-h"><h2>${U.icon('idea')} GUERRA BRAIN</h2></div>
          <div class="fld"><label for="aiM">Assistance</label><select id="aiM" data-change="set-ai">${UI.opts(HQ.ext.MODES, HQ.ext.mode())}</select></div>
          <p class="small muted">Suggestions are never applied without you. No outside AI service is ever used.</p>
          ${HQ.ext.mode() === 'model' ? `<form class="stack-form" data-submit="set-ai-host" data-hold><div class="fld"><label for="aiN">Model on this computer</label><input id="aiN" list="aiL" value="${U.esc(HQ.localai.model())}" placeholder="as shown by ollama list" autocomplete="off"><datalist id="aiL">${((ai && ai.names) || []).map((x) => `<option value="${U.esc(x)}">`).join('')}</datalist></div><button class="btn sm" type="submit">Save and test</button></form>
          <p class="small" role="status">${!ai || !ai.names ? 'Checking…' : ai.available ? `Ready: ${U.esc(ai.model)} answers on this computer.` : U.esc(ai.reason) + ' The built-in rules answer for now.'}</p><p class="small muted">This works only on the computer where Ollama runs, after allowing this address in Ollama: <code>OLLAMA_ORIGINS=${U.esc(location.origin)}</code></p>` : ''}
        </section>
        <section class="card section"><div class="card-h"><h2>${U.icon('image')} Pictures for the Library and the Store</h2></div>
          <label class="check-line"><input type="checkbox" data-act="set-cov" ${HQ.covers.on() ? 'checked' : ''}> Look for pictures online when I ask</label>
          <p class="small muted">Only the title you search for is sent, to the sites below. Chosen pictures are then loaded from the site they come from, or from your own upload.</p>
          <form class="stack-form" data-submit="set-tmdb" data-hold><div class="fld"><label for="tmK">TMDB key for films and series <span class="hint">optional, free from themoviedb.org</span></label><input id="tmK" type="password" autocomplete="off" value="${U.esc((s.covers || {}).tmdb || '')}"></div><button class="btn sm" type="submit">Save key</button></form>
          <details class="small"><summary>Where pictures come from</summary><ul>${Object.values(HQ.covers.SOURCES).map((x) => `<li>${U.esc(x.name)}${x.licence ? ` (${U.esc(x.licence)})` : ''}</li>`).join('')}</ul></details>${(s.covers || {}).tmdb ? `<p class="small muted"><img class="tmdb" src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" referrerpolicy="no-referrer"> ${HQ.covers.TMDB_NOTE}</p>` : ''}
        </section>
        <section class="card section"><div class="card-h"><h2>Keyboard</h2></div>
          <dl class="kv small"><dt><kbd>C</kbd></dt><dd>Capture to Brain Dump</dd><dt><kbd>/</kbd> or <kbd>Ctrl K</kbd></dt><dd>Search everything</dd><dt><kbd>G</kbd> then a letter</dt><dd>Go to: H home, I Brain Dump, F focus, T tasks, V objectives, B priority board, P projects, N notes, C checklists, L calendar, E personal, M finance, Y library, Q Quest board, O focus timer, R Progress, W weekly review, J journal, K habits, U automations, X GUERRA BRAIN, D Google Drive & sync, A archive, S settings</dd><dt>Arrows</dt><dd>Move the focused task on the priority board (Shift for bigger steps)</dd><dt><kbd>[</kbd></dt><dd>Collapse the sidebar</dd><dt><kbd>Esc</kbd></dt><dd>Close a panel or dialog</dd><dt><kbd>Enter</kbd></dt><dd>Save a capture (Shift+Enter for a new line)</dd></dl>
        </section>
      </div>
    </div>`;
  };

  A['set-cat-add'] = () => { const i = document.getElementById('ccat'); M.addCaptureCategory(i.value); i.value = ''; };
  A['set-cat-del'] = (el) => { const list = M.settings().captureCats || []; M.saveSettings({ captureCats: list.filter((c) => c !== el.dataset.c) }); UI.toast(`Removed ${el.dataset.c}`, { undo: () => M.saveSettings({ captureCats: list }) }); };
  A['set-name'] = (el) => M.saveSettings({ name: el.value.trim() });
  A['set-home'] = (el) => { const k = el.dataset.k, st = M.settings(), off = HQ.views.home.OFF.includes(k); const h = new Set((off ? st.homeShow : st.homeHide) || []); el.checked === off ? h.add(k) : h.delete(k); M.saveSettings(off ? { homeShow: [...h] } : { homeHide: [...h] }); };
  A['set-home-mv'] = (el) => { const { k, p, n } = el.dataset, H = HQ.views.home, xs = H.ordered(p).map((x) => x[0]), i = xs.indexOf(k), j = i + Number(n); if (j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j], xs[i]]; M.saveSettings({ homeOrder: H.PLACES.flatMap(([q]) => (q === p ? xs : H.ordered(q).map((x) => x[0]))) }); };
  A['set-notice'] = (el) => M.saveSettings({ notices: { ...(M.settings().notices || {}), [el.dataset.k]: el.checked } });
  A['set-quiet'] = (el) => M.saveSettings({ quiet: { ...(M.settings().quiet || {}), [el.dataset.k]: el.value } });
  A['set-cov'] = (el) => M.saveSettings({ covers: { ...(M.settings().covers || {}), on: el.checked } });
  A['set-tmdb'] = () => { M.saveSettings({ covers: { ...(M.settings().covers || {}), tmdb: document.getElementById('tmK').value.trim() } }); UI.toast('Saved'); document.activeElement?.blur(); HQ.app.render(true); };
  A['set-welcome'] = () => M.saveSettings({ welcomeDismissed: false });
  const backupText = () => JSON.stringify(S.exportData(), null, 1);
  A['set-export'] = async () => {
    const x = await S.exportFull(); const r = await S.save(`guerra-hq-backup-${U.today()}.json`, JSON.stringify(x)); if (x.missingFiles.length) return UI.toast(`Backup downloaded, without ${U.plural(x.missingFiles.length, 'attachment')} that this device could not reach.`, { kind: 'warn' });
    if (r === 'saved') UI.toast('Backup downloaded');
    else if (r === 'unavailable') showText('Backup', backupText());
  };
  A['set-copy'] = () => showText('Backup', backupText());
  A['set-md'] = async () => {
    const notes = S.live('note').filter((n) => !n.archived);
    const md = notes.map((n) => `# ${M.displayTitle(n)}\n\n_${M.where(n)} · ${(n.tags || []).map((t) => '#' + t).join(' ')}_\n\n${htmlToMd(n.html)}`).join('\n\n---\n\n');
    const r = await S.save(`guerra-hq-notes-${U.today()}.md`, md, 'text/markdown');
    if (r === 'unavailable') showText('Notes as Markdown', md);
    else if (r === 'saved') UI.toast('Notes exported');
  };
  HQ.htmlToMd = htmlToMd;
  function htmlToMd(html) {
    const d = new DOMParser().parseFromString(U.sanitize(html || ''), 'text/html').body;
    const walk = (n) => [...n.childNodes].map((c) => {
      if (c.nodeType === 3) return c.textContent;
      const inner = walk(c); const t = c.tagName;
      if (t === 'H1') return `\n# ${inner}\n`; if (t === 'H2') return `\n## ${inner}\n`; if (t === 'H3') return `\n### ${inner}\n`;
      if (t === 'P' || t === 'DIV') return `\n${inner}\n`; if (t === 'BR') return '\n';
      if (t === 'B' || t === 'STRONG') return `**${inner}**`; if (t === 'I' || t === 'EM') return `_${inner}_`;
      if (t === 'LI') { const p = c.parentElement; if (p.classList.contains('cl')) return `- [${c.dataset.done === 'true' ? 'x' : ' '}] ${inner}\n`; return p.tagName === 'OL' ? `1. ${inner}\n` : `- ${inner}\n`; }
      if (t === 'UL' || t === 'OL') return `\n${inner}`; if (t === 'A') return c.getAttribute('href') ? `[${inner}](${c.getAttribute('href')})` : `[[${inner}]]`;
      if (t === 'BLOCKQUOTE') return `\n> ${inner}\n`; if (t === 'IMG') return `![${c.alt || ''}](image)`;
      return inner;
    }).join('');
    return walk(d).replace(/\n{3,}/g, '\n\n').trim();
  }
  function showText(title, text) {
    UI.modal({ title, wide: true, body: `<p class="small muted">Downloads are not available here, so the text is shown instead. Copy it and save it as a file.</p><textarea rows="14" readonly style="font:12.5px/1.4 ui-monospace,monospace">${U.esc(text)}</textarea>`,
      actions: [{ label: 'Close' }, { label: 'Copy', kind: 'primary', onClick: async (root) => { try { await navigator.clipboard.writeText(text); UI.toast('Copied'); } catch { const ta = root.querySelector('textarea'); ta.select(); document.execCommand('copy'); UI.toast('Copied'); } } }] });
  }
  A['set-import'] = async (el) => {
    const file = el.files[0]; el.value = ''; if (!file) return;
    let obj; try { obj = JSON.parse(await file.text()); } catch { throw new HQ.ValidationError('That file is not valid JSON, so nothing was imported.'); }
    await chooseImport(obj, file.name);
  };
  A['set-snap'] = async (el) => { const obj = await S.snapshotData(el.dataset.day); if (!obj) throw new HQ.ValidationError('That snapshot is no longer available.'); await chooseImport(obj, 'the snapshot from ' + U.fmtDate(el.dataset.day)); };
  A['set-ai'] = (el) => { ai = null; M.saveSettings({ aiMode: el.value }); el.blur(); HQ.app.render(true); };
  A['set-ai-host'] = async () => { HQ.localai.setModel(document.getElementById('aiN').value); ai = await HQ.localai.status(); HQ.app.render(true); UI.toast(ai.available ? 'The model answers' : 'Saved'); };
  V.chooseImport = chooseImport;
  async function chooseImport(obj, name) {
    const x = S.inspectImport(obj);
    const mode = await new Promise((res) => UI.modal({ title: 'Import backup', body: `<p>${U.esc(name)} holds ${U.plural(x.total, 'record')}${obj.exportedAt ? ', saved ' + U.esc(U.fmtStamp(obj.exportedAt)) : ''}${x.format === 1 ? ', from the first Headquarters' : ''}. Every record was checked.</p>
      <p class="small muted">${Object.entries(x.counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${U.esc((M.typeLabel[k] || k).toLowerCase())}`).join(' · ')}</p>
      ${x.inClaude.length ? `<div class="warn-t small"><p>${U.plural(x.inClaude.length, 'record has', 'records have')} files that stayed in the first Headquarters; a backup file only carries their names. Download them there and attach them again here:</p><ul>${x.inClaude.slice(0, 30).map((r) => `<li>${U.esc(r.title)}: ${U.esc([...r.names, r.pics && U.plural(r.pics, 'picture') + ' in the text'].filter(Boolean).join(', '))}</li>`).join('')}</ul>${x.inClaude.length > 30 ? `<p>And ${x.inClaude.length - 30} more.</p>` : ''}</div>` : ''}
      ${x.broken.length ? `<p class="small">${U.plural(x.broken.length, 'link points', 'links point')} to something that is no longer there. They are kept as they are and do no harm.</p>` : ''}
      <p class="small"><b>Merge</b> adds what is missing and keeps whichever copy of each record is newer. <b>Replace</b> makes everything match the backup; records not in it go to Trash, where you can still restore them.</p>`,
      actions: [{ label: 'Cancel', onClick: () => res(null) }, { label: 'Replace', onClick: () => res('replace') }, { label: 'Merge', kind: 'primary', onClick: () => res('merge') }], onClose: () => res(null) }));
    if (!mode) return;
    const r = S.importData(obj, mode); await S.settled(); const n = await S.importFiles(obj);
    UI.toast(`Imported: ${r.added} added, ${r.updated} updated, ${r.kept} already current${r.trashed ? `, ${r.trashed} moved to Trash` : ''}${n ? `, ${U.plural(n, 'attachment')}` : ''}.`);
  }
})();
