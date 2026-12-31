/* Guerra HQ — finding a picture for a Library item or a Store reward. One service for both, with interchangeable sources.
 * Nothing is asked until the owner presses the button. Only the words typed there are sent, never anything else from Headquarters.
 * Public catalogues, no generative AI. The chosen picture is shown from its source's address, not copied. */
(() => {
  const U = HQ.util, S = HQ.store, M = HQ.model, UI = HQ.ui, Err = HQ.ValidationError;
  const C = (HQ.covers = {});
  const KEY = 'guerra-hq.covers', DAYS = 7, KEEP = 40; // answers remembered on this device
  const cfg = () => M.settings().covers || {};
  C.on = () => cfg().on !== false;

  /* ---------- asking, one at a time and never faster than a source allows ---------- */
  const last = {}, queue = {};
  const get = (gap, url) => {
    const host = new URL(url).hostname;
    const run = async () => {
      const wait = (last[host] || 0) + gap - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait)); last[host] = Date.now();
      let r; try { r = await fetch(url, { signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch { throw new Error(navigator.onLine ? 'did not answer' : 'cannot be reached without a connection'); }
      if (r.status === 429 || r.status === 503) throw new Error('asks to wait a moment before searching again'); if (r.status === 401) throw new Error('did not accept the key in Settings'); if (!r.ok) throw new Error('did not answer');
      return r.json();
    };
    return (queue[host] = (queue[host] || Promise.resolve()).catch(() => {}).then(run));
  };
  const q = encodeURIComponent, https = (u) => String(u || '').replace(/^http:/, 'https:'), txt = (h) => U.clip(U.htmlToText(h || ''), 600), yr = (d) => (/^\d{4}/.test(d || '') ? d.slice(0, 4) : '');

  /* ---------- sources: each turns words into [{ url, thumb, title, note, credit, page, info }] ---------- */
  C.SOURCES = {
    jikan: { name: 'MyAnimeList, through Jikan', host: 'api.jikan.moe', async find(t, cat) {
      const r = await get(1100, `https://api.jikan.moe/v4/${cat === 'Manga' ? 'manga' : 'anime'}?limit=8&sfw=true&q=${q(t)}`);
      return (r.data || []).map((x) => ({ url: x.images?.jpg?.large_image_url || x.images?.jpg?.image_url, thumb: x.images?.jpg?.image_url, title: x.title, note: [x.type, x.year || yr(x.aired?.from || x.published?.from)].filter(Boolean).join(', '), page: x.url, info: { body: txt(x.synopsis), genres: (x.genres || []).map((g) => g.name).join(', '), total: x.episodes || x.chapters, author: (x.authors || []).map((a) => a.name).join('; '), volumes: x.volumes } }));
    } },
    tvmaze: { name: 'TVmaze', licence: 'CC BY-SA 4.0', host: 'api.tvmaze.com', async find(t) {
      return (await get(600, `https://api.tvmaze.com/search/shows?q=${q(t)}`)).map(({ show: x }) => ({ url: x.image?.original, thumb: x.image?.medium, title: x.name, note: [yr(x.premiered), x.network?.name || x.webChannel?.name].filter(Boolean).join(', '), page: x.url, info: { body: txt(x.summary), genres: (x.genres || []).join(', '), platform: x.webChannel?.name || x.network?.name } }));
    } },
    tmdb: { name: 'TMDB', host: 'api.themoviedb.org', key: true, async find(t, cat) {
      const tv = ['TV Series', 'Anime'].includes(cat); const r = await get(300, `https://api.themoviedb.org/3/search/${tv ? 'tv' : 'movie'}?api_key=${q(cfg().tmdb)}&query=${q(t)}`);
      return (r.results || []).filter((x) => x.poster_path).slice(0, 8).map((x) => ({ url: `https://image.tmdb.org/t/p/w500${x.poster_path}`, thumb: `https://image.tmdb.org/t/p/w185${x.poster_path}`, title: x.title || x.name, note: yr(x.release_date || x.first_air_date), page: `https://www.themoviedb.org/${tv ? 'tv' : 'movie'}/${x.id}`, info: { body: txt(x.overview), year: yr(x.release_date) } }));
    } },
    openlibrary: { name: 'Open Library', host: 'openlibrary.org', async find(t) {
      const r = await get(1100, `https://openlibrary.org/search.json?limit=10&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median,publisher,isbn&q=${q(t)}`);
      return (r.docs || []).filter((x) => x.cover_i).map((x) => ({ url: `https://covers.openlibrary.org/b/id/${x.cover_i}-L.jpg`, thumb: `https://covers.openlibrary.org/b/id/${x.cover_i}-M.jpg`, title: x.title, note: [(x.author_name || [])[0], x.first_publish_year].filter(Boolean).join(', '), page: `https://openlibrary.org${x.key}`, info: { author: (x.author_name || []).slice(0, 3).join(', '), total: x.number_of_pages_median } }));
    } },
    googlebooks: { name: 'Google Books', host: 'www.googleapis.com', async find(t) {
      const r = await get(1100, `https://www.googleapis.com/books/v1/volumes?maxResults=8&printType=books&q=${q(t)}`);
      return (r.items || []).filter((x) => x.volumeInfo?.imageLinks).map(({ volumeInfo: x }) => ({ url: https(x.imageLinks.thumbnail || x.imageLinks.smallThumbnail).replace('&edge=curl', ''), title: x.title, note: [(x.authors || [])[0], yr(x.publishedDate)].filter(Boolean).join(', '), page: https(x.infoLink), info: { body: txt(x.description), author: (x.authors || []).join(', '), publisher: x.publisher, total: x.pageCount, genres: (x.categories || []).join(', '), isbn: ((x.industryIdentifiers || []).find((i) => /ISBN/.test(i.type)) || {}).identifier } }));
    } },
    musicbrainz: { name: 'MusicBrainz and the Cover Art Archive', host: 'musicbrainz.org', async find(t) {
      const r = await get(1500, `https://musicbrainz.org/ws/2/release-group?fmt=json&limit=8&query=${q(t)}`);
      return (r['release-groups'] || []).map((x) => ({ url: `https://coverartarchive.org/release-group/${x.id}/front-500`, thumb: `https://coverartarchive.org/release-group/${x.id}/front-250`, title: x.title, note: [(x['artist-credit'] || []).map((a) => a.name).join(', '), yr(x['first-release-date'])].filter(Boolean).join(', '), page: `https://musicbrainz.org/release-group/${x.id}`, info: { artist: (x['artist-credit'] || []).map((a) => a.name).join(', '), album: x.title } }));
    } },
    commons: { name: 'Wikimedia Commons', host: 'commons.wikimedia.org', async find(t) {
      const r = await get(1000, `https://commons.wikimedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=${q(`${t} filetype:bitmap`)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=500&iiextmetadatafilter=Artist|LicenseShortName`);
      return Object.values(r.query?.pages || {}).sort((a, b) => a.index - b.index).map((x) => { const i = (x.imageinfo || [])[0] || {}, m = i.extmetadata || {}; return { url: i.thumburl, title: x.title.replace(/^File:|\.\w+$/g, ''), note: m.LicenseShortName?.value || '', credit: [U.clip(U.htmlToText(m.Artist?.value || ''), 80), m.LicenseShortName?.value].filter(Boolean).join(', '), page: i.descriptionurl }; });
    } },
    openverse: { name: 'Openverse', host: 'api.openverse.org', async find(t) {
      const r = await get(1500, `https://api.openverse.org/v1/images/?page_size=10&q=${q(t)}`);
      return (r.results || []).map((x) => { const l = `CC ${String(x.license).toUpperCase()} ${x.license_version || ''}`.trim(); return { url: x.thumbnail || x.url, title: x.title || 'Untitled', note: l, credit: [x.creator, l].filter(Boolean).join(', '), page: x.foreign_landing_url }; });
    } },
  };
  const ROUTE = { Anime: ['jikan', 'tmdb'], Manga: ['jikan'], 'TV Series': ['tmdb', 'tvmaze'], Movies: ['tmdb'], Documentaries: ['tmdb', 'tvmaze'], Books: ['openlibrary', 'googlebooks'], Music: ['musicbrainz'] };
  C.route = (cat) => [...(ROUTE[cat] || []), 'commons', 'openverse'].filter((k) => !C.SOURCES[k].key || cfg().tmdb);

  /* ---------- answers already received ---------- */
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  C.find = async (source, text, cat = '') => {
    const t = String(text || '').trim(); if (t.length < 2) throw new Err('Write the title to search for.'); const id = `${source}|${['jikan', 'tmdb'].includes(source) ? cat : ''}|${U.norm(t)}`, all = load(), had = all[id];
    if (had && Date.now() - had.at < DAYS * 864e5) return had.xs;
    const xs = (await C.SOURCES[source].find(t, cat)).filter((x) => /^https:\/\//.test(x.url || '')).map((x) => ({ ...x, thumb: x.thumb || x.url, source, credit: x.credit || C.SOURCES[source].name + (C.SOURCES[source].licence ? `, ${C.SOURCES[source].licence}` : '') }));
    const keep = Object.entries({ ...load(), [id]: { at: Date.now(), xs } }).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP); try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep))); } catch {}
    return xs;
  };

  /* ---------- showing one ---------- */
  C.src = (r) => { const c = r.cover; if (!c) return ''; if (c.att) { const a = (r.attachments || []).find((x) => x.id === c.att); return a ? S.fileUrl(a) : ''; } return /^https:\/\//.test(c.url || '') ? c.url : ''; };
  C.img = (r, icon) => { const s = C.src(r); return `<span class="cover">${U.icon(icon)}${s ? `<img src="${U.esc(s)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</span>`; };
  C.credit = (r) => { const c = r.cover; if (!c || c.att || !c.url) return ''; const p = U.safeUrl(c.page || ''); return `<p class="muted small">Picture: ${p ? `<a href="${U.esc(p)}" target="_blank" rel="noopener noreferrer">${U.esc(c.credit || 'source')}</a>` : U.esc(c.credit || new URL(c.url).hostname)}</p>`; };
  C.TMDB_NOTE = 'This product uses the TMDB API but is not endorsed or certified by TMDB.';
  /* a picture that does not load leaves the illustration of its category */
  document.addEventListener('error', (e) => { const i = e.target; if (i.tagName === 'IMG' && i.closest('.cover')) { const b = i.closest('[data-pick]'); i.remove(); if (b) b.classList.add('nopic'); } }, true);

  /* ---------- the window: suggestions, then yes or no ---------- */
  C.pick = (r, { cat, icon, thing, save }) => {
    if (document.querySelector('.cv-find')) return;
    const srcs = C.route(cat); let at = 0, xs = [], seen = 0; const off = !C.on();
    const m = UI.modal({ title: 'Choose a picture', wide: true, body: `<div class="cv-find">
        ${off ? '<p class="muted small">Searching for pictures is turned off in Settings. You can still use your own.</p>' : `<form class="quick-add" data-cvf><label class="sr" for="cvT">Search for</label><input id="cvT" value="${U.esc(r.title)}" autocomplete="off"><button class="btn primary" type="submit">${U.icon('search')} Search</button></form><p class="muted small">Only these words are sent, to ${U.esc(srcs.map((k) => C.SOURCES[k].name).join('; '))}, one at a time.</p>`}
        <div data-cvr role="status" aria-live="polite"></div>
        <h3 class="group-h">Or use your own</h3>
        <div class="cv-own"><label class="btn sm file-btn">${U.icon('upload')} Upload an image<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-cvu hidden></label><form class="quick-add" data-cvl style="margin:0"><label class="sr" for="cvU">Address of an image</label><input id="cvU" placeholder="https:// address of an image" inputmode="url" autocomplete="off"><button class="btn sm" type="submit">Use it</button></form><button class="btn sm ghost" data-cvn>Use the ${U.esc(cat || 'category')} illustration</button></div></div>` });
    const root = m.el, out = root.querySelector('[data-cvr]'); const done = (cover, info, att) => { save(cover, info, att); m.close(); };
    const grid = () => { const next = srcs[at + 1]; out.innerHTML = `${xs.length ? `<p class="small muted">From ${U.esc(C.SOURCES[srcs[at]].name)}. Which one is it?</p><div class="cv-grid">${xs.map((x, i) => `<button type="button" class="cv-pick" data-pick="${i}"><span class="cover">${U.icon(icon)}<img src="${U.esc(x.thumb)}" alt="" referrerpolicy="no-referrer"></span><b>${U.esc(U.clip(x.title, 60))}</b><span class="muted small">${U.esc(x.note || '')}</span></button>`).join('')}</div>` : `<p>Nothing with that title in ${U.esc(C.SOURCES[srcs[at]].name)}.</p>`}${next ? `<button type="button" class="btn sm" data-next>Look in ${U.esc(C.SOURCES[next].name)}</button>` : ''}${srcs[at] === 'tmdb' ? `<p class="muted small">${C.TMDB_NOTE}</p>` : ''}`; };
    const look = async (i) => {
      at = i; const mine = ++seen; const k = srcs[at]; out.innerHTML = `<p class="muted">Searching ${U.esc(C.SOURCES[k].name)}…</p>`; let why = '';
      try { xs = await C.find(k, root.querySelector('#cvT').value, cat); } catch (e) { if (e instanceof Err) { out.innerHTML = ''; throw e; } xs = []; why = e.message; }
      if (mine !== seen || !root.isConnected) return; if (!xs.length && srcs[at + 1] && !why) return look(at + 1);
      grid(); if (why) out.querySelector('p').textContent = `${C.SOURCES[k].name} ${why}.`;
    };
    const ask = (x) => { out.innerHTML = `<div class="cv-ask"><span class="cover">${U.icon(icon)}<img src="${U.esc(x.url)}" alt="${U.esc(x.title)}" referrerpolicy="no-referrer"></span><div><p><b>${U.esc(x.title)}</b><br><span class="muted small">${U.esc(x.note || '')}</span></p><p>Is this the correct ${U.esc(thing)}?</p><div class="cv-yn"><button type="button" class="btn primary" data-yes>Yes, use it</button><button type="button" class="btn" data-no>No, show others</button></div><p class="muted small">Picture: ${U.esc(x.credit)}</p></div></div>`; out.querySelector('[data-yes]').onclick = UI.guard(() => done({ url: x.url, source: x.source, credit: x.credit, page: x.page || '' }, x.info || {})); out.querySelector('[data-no]').onclick = () => { xs = xs.filter((y) => y !== x); if (xs.length) grid(); else if (srcs[at + 1]) UI.guard(look)(at + 1); else grid(); }; out.querySelector('[data-yes]').focus(); };
    out.addEventListener('click', (e) => { const b = e.target.closest('[data-pick]'); if (b) ask(xs[+b.dataset.pick]); else if (e.target.closest('[data-next]')) UI.guard(look)(at + 1); });
    const f = root.querySelector('[data-cvf]'); if (f) f.addEventListener('submit', (e) => { e.preventDefault(); UI.guard(look)(0); });
    root.querySelector('[data-cvl]').addEventListener('submit', UI.guard((e) => { e.preventDefault(); const u = U.safeUrl(root.querySelector('#cvU').value); if (!/^https:\/\//i.test(u)) throw new Err('Use an address that starts with https://'); done({ url: u, source: 'own', credit: new URL(u).hostname, page: u }, {}); }));
    root.querySelector('[data-cvu]').addEventListener('change', UI.guard(async (e) => { const file = e.target.files[0]; if (!file) return; if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Err('Choose a PNG, JPEG, GIF or WebP image.'); const a = await S.uploadFile(file); done({ att: a.id }, {}, a); }));
    root.querySelector('[data-cvn]').onclick = UI.guard(() => done(null, {}));
    if (f && r.title) UI.guard(look)(0);
  };
})();
