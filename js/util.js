/* Guerra HQ — utilities: escaping, ids, dates, text, icons, sanitising. No app state here. */
window.HQ = window.HQ || {};
HQ.views = HQ.views || {};
HQ.acts = HQ.acts || {};
/* Never inside another site's frame. */
if (window.top !== window.self) { document.documentElement.hidden = true; throw new Error('Not shown inside another page.'); }
(() => {
  const U = (HQ.util = {});
  const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENT[c]);
  U.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  U.nowIso = () => new Date().toISOString();
  const pad = (n) => String(n).padStart(2, '0');

  /* Dates: date-only values are local "YYYY-MM-DD" strings, never parsed as UTC. */
  U.dstr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  U.today = () => U.dstr(new Date());
  U.isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(U.parseD(s));
  U.parseD = (s) => { const [y, m, d] = String(s).split('-').map(Number); const dt = new Date(y, m - 1, d); return dt.getMonth() === m - 1 ? dt : new Date(NaN); };
  U.addDays = (s, n) => { const d = U.parseD(s); d.setDate(d.getDate() + n); return U.dstr(d); };
  U.addMonths = (s, n) => { const d = U.parseD(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return U.dstr(d); };
  U.diffDays = (a, b) => Math.round((U.parseD(b) - U.parseD(a)) / 86400000);
  U.weekStart = (s) => { const d = U.parseD(s); const wd = (d.getDay() + 6) % 7; return U.addDays(s, -wd); }; // Monday
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  U.MON = MON; U.MONL = MONL; U.WD = WD; U.WDL = WDL;
  U.fmtDate = (s, { rel = true, year = 'auto', weekday = true } = {}) => {
    if (!U.isDate(s)) return '';
    if (rel) { const dd = U.diffDays(U.today(), s); if (dd === 0) return 'Today'; if (dd === 1) return 'Tomorrow'; if (dd === -1) return 'Yesterday'; }
    const d = U.parseD(s);
    const y = year === true || (year === 'auto' && d.getFullYear() !== new Date().getFullYear());
    return `${weekday ? WD[d.getDay()] + ', ' : ''}${MON[d.getMonth()]} ${d.getDate()}${y ? ', ' + d.getFullYear() : ''}`;
  };
  U.fmtLong = (s) => { const d = U.parseD(s); return `${WDL[d.getDay()]}, ${MONL[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`; };
  U.fmtStamp = (iso) => { if (!iso) return ''; const d = new Date(iso); if (isNaN(d)) return ''; return `${U.fmtDate(U.dstr(d), { weekday: false })}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  U.ago = (iso) => {
    const d = new Date(iso); if (isNaN(d)) return '';
    const s = (Date.now() - d) / 1000;
    if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    return U.fmtDate(U.dstr(d), { weekday: false });
  };
  U.fmtMin = (m) => { m = Number(m) || 0; if (!m) return ''; const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}h${r ? ' ' + r + 'm' : ''}` : `${r}m`; };

  /* Text */
  U.norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  U.htmlToText = (html) => { if (!html) return ''; try { return new DOMParser().parseFromString(String(html), 'text/html').body.textContent || ''; } catch { return String(html).replace(/<[^>]*>/g, ' '); } };
  U.clip = (s, n = 140) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  U.parseTags = (s) => [...new Set(String(s ?? '').split(/[,\n]/).map((t) => t.trim().replace(/^#/, '')).filter(Boolean).map((t) => t.slice(0, 40)))];
  U.safeUrl = (u) => { u = String(u ?? '').trim(); if (!u) return ''; if (/^(https?:|mailto:)/i.test(u)) return u; if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(u)) return 'https://' + u; return ''; };
  U.plural = (n, w, p) => `${n} ${n === 1 ? w : p || w + 's'}`;
  U.debounce = (fn, ms) => { let t; const f = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; f.flush = (...a) => { clearTimeout(t); fn(...a); }; f.cancel = () => clearTimeout(t); return f; };
  U.byKey = (k, dir = 1) => (a, b) => { const x = a[k] ?? '', y = b[k] ?? ''; return x < y ? -dir : x > y ? dir : 0; };

  /* Rich-text sanitiser: allow-list walk over a parsed (inert) document. */
  const TAGS = new Set(['P', 'H1', 'H2', 'H3', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'A', 'IMG', 'BLOCKQUOTE', 'CODE', 'PRE', 'BR', 'HR', 'DIV', 'SPAN']);
  U.sanitize = (html) => {
    const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
    const walk = (node) => {
      for (const el of [...node.children]) {
        if (!TAGS.has(el.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'LINK', 'META'].includes(el.tagName)) { el.remove(); continue; }
          const frag = doc.createDocumentFragment(); while (el.firstChild) frag.appendChild(el.firstChild);
          walk(frag); el.replaceWith(frag); continue;
        }
        for (const a of [...el.attributes]) {
          const n = a.name.toLowerCase(); let keep = false;
          if (el.tagName === 'A' && n === 'href') keep = /^(https?:|mailto:)/i.test(a.value);
          else if (el.tagName === 'A' && n === 'data-note') keep = /^[a-z0-9]+$/i.test(a.value);
          else if (el.tagName === 'IMG' && n === 'src') keep = /^(data:image\/(png|jpe?g|gif|webp);|\/_blob\/[a-z0-9]+$|files\/[0-9a-f]{64}$)/i.test(a.value);
          else if (el.tagName === 'IMG' && n === 'alt') keep = true;
          else if (el.tagName === 'UL' && n === 'class') keep = a.value === 'cl';
          else if (el.tagName === 'LI' && n === 'data-done') keep = a.value === 'true' || a.value === 'false';
          if (!keep) el.removeAttribute(a.name);
        }
        if (el.tagName === 'A' && el.hasAttribute('href')) { el.setAttribute('rel', 'noopener noreferrer'); el.setAttribute('target', '_blank'); }
        walk(el);
      }
    };
    walk(doc.body);
    return doc.body.innerHTML;
  };

  /* Hashing for the optional journal passcode */
  U.sha256 = async (s) => { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); };

  /* Icons (24px stroke set drawn for HQ) */
  const P = {
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V13h6v9"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    tasks: '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    projects: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
    notes: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v5h5"/><path d="M16 13H8M16 17H8M10 9H8"/>',
    checklists: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8M13 12h8M13 18h8"/>',
    journal: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    focus: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    personal: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    sidebar: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m18 15-6-6-6 6"/>',
    star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>',
    tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    clip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    play: '<path d="m7 4 13 8-13 8z"/>', pause: '<path d="M7 4h3v16H7zM14 4h3v16h-3z"/>',
    board: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 7v7M12 7v4M16 7v9"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    wait: '<path d="M5 22h14M5 2h14M17 22v-4.17a2 2 0 0 0-.59-1.42L12 12l-4.41 4.41A2 2 0 0 0 7 17.83V22M7 2v4.17a2 2 0 0 0 .59 1.42L12 12l4.41-4.41A2 2 0 0 0 17 6.17V2"/>',
    habit: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4m-8 9 3 3 5-5"/>', auto: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', balance: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>', graph: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="8" r="2.5"/><circle cx="11" cy="19" r="2.5"/><path d="m7.5 6.5 9 1M6 8.3l4 8.4M17.6 10l-5 7"/>',
    idea: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    out: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
    cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
    device: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    milestone: '<path d="M12 2 2 12l10 10 10-10z"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6M12 2v3"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 17V11M12.5 17V7M17 17v-4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="m12 12 8-8M17 4v3h3"/>',
    matrix: '<path d="M4 3v18h17"/><path d="M12.5 3v18M4 12h17"/><circle cx="17" cy="7" r="1.6"/><circle cx="8" cy="8.5" r="1.6"/>',
    grip: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/>', pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M21 12h-4a2 2 0 0 0 0 4h4"/>', library: '<path d="M4 3h4v18H4zM8 7h4v14H8zM13.2 6.2l3.9-1 4.6 14.5-3.9 1z"/>',
    book: '<path d="M12 6c-2-2-5-2.5-9-2.5v15c4 0 7 .5 9 2.5 2-2 5-2.5 9-2.5v-15c-4 0-7 .5-9 2.5zM12 6v15"/>', film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/>', tv: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 2 4 5 4-5"/>',
    music: '<circle cx="7" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><path d="M10 18V5l11-2v13"/>', game: '<path d="M7 7h10a5 5 0 0 1 5 6l-1 4a2.6 2.6 0 0 1-4.6 1L15 16H9l-1.4 2A2.6 2.6 0 0 1 3 17l-1-4a5 5 0 0 1 5-6z"/><path d="M7 10v4M5 12h4M16 11h.01M18 13h.01"/>', learn: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c2 2.5 10 2.5 12 0v-5M22 9v6"/>',
    gift: '<rect x="3" y="8" width="18" height="4"/><path d="M5 12v9h14v-9M12 8v13M12 8C9 8 6.5 7 7 4.5S11 3 12 8c1-5 4.5-6 5-3.5S15 8 12 8"/>', chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 10h4v4h-4zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>', shirt: '<path d="m8 3-6 4 2 5 3-1v10h10V11l3 1 2-5-6-4a4 4 0 0 1-8 0z"/>',
    palette: '<path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2 0-1.5-1-2-1-3s1-2 2-2h3a3 3 0 0 0 3-3c0-4.5-4-8-9-8z"/><path d="M7.5 12h.01M9.5 8h.01M14 7.5h.01"/>', food: '<path d="M6 2v7a2 2 0 0 0 4 0V2M8 11v11M8 2v6M17 2c-2 1-3 4-3 7v4h3zM17 13v9"/>', heart: '<path d="M12 21C5 16 2 12.5 2 8.5A5 5 0 0 1 12 6a5 5 0 0 1 10 2.5C22 12.5 19 16 12 21z"/>', broom: '<path d="M14 3 11 12M6 12h11l2 9H4zM9 16v5M13 16v5"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  };
  U.fmtLow = (...a) => U.fmtDate(...a).replace(/^(Today|Tomorrow|Yesterday)\b/, (w) => w.toLowerCase());
  U.icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;
})();
