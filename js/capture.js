/* Guerra HQ — Quick Capture: one small window, on every page. Saving always goes to the Brain Dump; filing happens only when the owner presses for it. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui;
  const C = (HQ.capture = {});
  const VOICE = 'guerra-hq.voice'; // this device's language for voice, and whether its browser may use its own speech service

  /* ---------- after saving ---------- */
  C.saved = (r) => {
    const twin = M.similar([r.title, r.body].filter(Boolean).join('\n'), r.id);
    UI.toast(twin ? `Captured to Brain Dump. You already have “${U.clip(M.displayTitle(twin), 60)}” in ${M.where(twin)}.` : 'Captured to Brain Dump', { undo: () => S.purge(r.id), ms: twin ? 9000 : undefined });
  };
  /* undo puts the item back in the Brain Dump, or removes it too when it was captured and filed in one step */
  C.filed = (id, out, whole = false) => UI.toast(`Filed as ${M.typeLabel[out.type].toLowerCase()}: ${M.displayTitle(out)}`, { undo: () => { S.purge(out.id); whole ? S.purge(id) : M.unclassify(id); } });

  /* ---------- the window ---------- */
  C.open = (prefill = '') => {
    if (document.getElementById('capT')) return;
    let cat = '', voice = null;
    const chips = () => `${M.captureCategories().map((c) => `<button type="button" class="chip ${cat === c ? 'on' : ''}" aria-pressed="${cat === c}" data-cat="${U.esc(c)}">${U.esc(c)}</button>`).join('')}<button type="button" class="chip" data-cat-new aria-label="New category">${U.icon('plus')} New</button>`;
    UI.modal({
      title: 'Capture', label: 'Capture to Brain Dump',
      body: `<p class="muted small">Anything at all. It goes to your Brain Dump; you can decide what it is later, or never.</p>
        <textarea id="capT" class="capture-area" rows="4" placeholder="A thought, a task, something to remember…" autofocus>${U.esc(prefill)}</textarea>
        <div class="cap-voice" hidden><button type="button" class="btn sm" data-mic aria-pressed="false">${U.icon('mic')} <span>Speak</span></button><label class="sr" for="capL">Voice language</label><select id="capL">${UI.opts([['pt-BR', 'Português'], ['en-US', 'English']], prefs().lang)}</select><span class="muted small" data-vs role="status"></span></div>
        <div class="chips cap-cats" role="group" aria-label="Category (optional)">${chips()}</div>
        <p class="small cap-hint" role="status" aria-live="polite"></p>
        <p class="muted small">Enter saves · Shift+Enter for a new line · #tags are picked up</p>`,
      actions: [{ label: 'Cancel' }, { label: 'File', onClick: () => save(true) }, { label: 'Save to Brain Dump', kind: 'primary', onClick: () => save(false) }],
      onClose: () => voice && voice.stop(),
      onOpen: (root, close) => {
        const ta = root.querySelector('#capT'), file = root.querySelector('[data-a="1"]'), hint = root.querySelector('.cap-hint');
        const update = () => {
          const text = ta.value.trim(); const d = text ? M.destination({ title: text.split('\n')[0], body: text.split('\n').slice(1).join('\n'), category: cat }) : null;
          file.hidden = !d; if (d) file.textContent = `File as ${d.label}`;
          const twin = text ? M.similar(text) : null; const say = twin ? `You already have “${U.clip(M.displayTitle(twin), 70)}” in ${M.where(twin)}.` : '';
          if (hint.textContent !== say) hint.textContent = say;
        };
        const soon = U.debounce(update, 200);
        ta.addEventListener('input', soon); update();
        ta.addEventListener('keydown', UI.guard((e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(false); close(); } }));
        const box = root.querySelector('.cap-cats');
        box.addEventListener('click', UI.guard(async (e) => {
          const b = e.target.closest('button'); if (!b) return;
          if ('catNew' in b.dataset) { const v = await UI.form('New category', [{ name: 'n', label: 'Name', required: true, autofocus: true }], 'Add'); if (!v) return; cat = M.addCaptureCategory(v.n); }
          else cat = cat === b.dataset.cat ? '' : b.dataset.cat;
          box.innerHTML = chips(); update(); ta.focus();
        }));
        voice = bindVoice(root, ta, soon);
      },
    });
    function save(now) {
      const r = M.capture(document.getElementById('capT').value, { category: cat });
      if (now) C.filed(r.id, M.file(r.id), true); else C.saved(r);
    }
  };

  /* ---------- voice: the browser's own recognition, on the device when the browser can ---------- */
  function prefs() { try { return { lang: /^pt/i.test(navigator.language) ? 'pt-BR' : 'en-US', ...JSON.parse(localStorage.getItem(VOICE) || '{}') }; } catch { return { lang: 'en-US' }; } }
  const keep = (x) => { try { localStorage.setItem(VOICE, JSON.stringify({ ...prefs(), ...x })); } catch {} };
  const WHY = { 'not-allowed': 'The microphone is not allowed for this page.', 'service-not-allowed': 'This browser does not allow voice here.', 'no-speech': 'Nothing was heard.', 'audio-capture': 'No microphone was found.', network: 'The browser’s speech service could not be reached.', 'language-not-supported': 'This language is not available for voice here.' };
  function bindVoice(root, ta, changed) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return null;
    const box = root.querySelector('.cap-voice'), mic = box.querySelector('[data-mic]'), sel = box.querySelector('select'), out = box.querySelector('[data-vs]'); let rec = null, gone = false;
    box.hidden = false;
    const show = (on, text) => { mic.setAttribute('aria-pressed', String(on)); mic.classList.toggle('primary', on); mic.querySelector('span').textContent = on ? 'Stop' : 'Speak'; out.textContent = text; };
    const stop = () => { gone = true; if (rec) rec.abort(); rec = null; };
    sel.onchange = () => { keep({ lang: sel.value }); if (rec) rec.stop(); };
    mic.onclick = UI.guard(async () => {
      if (rec) return rec.stop();
      let local = false;
      try { local = !!SR.available && 'processLocally' in SR.prototype && (await SR.available({ langs: [sel.value], processLocally: true })) === 'available'; } catch {}
      if (!local && !prefs().service) {
        if (!(await UI.confirm('Use the browser’s speech service?', 'This browser cannot turn speech into text on this device alone. It may send the sound to its maker (Google, for Chrome) while you speak. Headquarters keeps only the text. Your answer is remembered on this device.', 'Use it'))) return;
        keep({ service: true });
      }
      if (gone || rec) return;
      const start = ta.value.replace(/\s+$/, ''); const r = (rec = new SR()); let failed = '';
      r.lang = sel.value; r.interimResults = true; r.continuous = true; if (local) r.processLocally = true;
      r.onresult = (e) => { if (rec !== r) return; const said = [...e.results].map((x) => x[0].transcript.trim()).filter(Boolean).join(' '); ta.value = [start, said].filter(Boolean).join(start.includes('\n') ? '\n' : ' '); changed(); };
      r.onerror = (e) => { failed = WHY[e.error] || 'Voice stopped.'; };
      r.onend = () => { if (rec === r) rec = null; if (!gone) show(false, failed); };
      r.start(); show(true, local ? 'Listening, on this device' : 'Listening');
    });
    return { stop };
  }
})();
