/* Guerra HQ — offline shell. The list and version are written by tools/stamp.py; run it after changing any file of the app. */
const VERSION = 'ad0ee94d6c73';
const SHELL = ['./', 'LICENSE', 'config.js', 'css/app.css', 'css/fonts.css', 'css/hq2.css', 'css/hq3.css', 'fonts/inter-latin-ext-wght-normal.woff2', 'fonts/inter-latin-wght-normal.woff2', 'fonts/newsreader-latin-ext-wght-italic.woff2', 'fonts/newsreader-latin-ext-wght-normal.woff2', 'fonts/newsreader-latin-wght-italic.woff2', 'fonts/newsreader-latin-wght-normal.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon.svg', 'js/app.js', 'js/auto.js', 'js/brain.js', 'js/capture.js', 'js/covers.js', 'js/drive.js', 'js/ext.js', 'js/ics.js', 'js/learn.js', 'js/life.js', 'js/localai.js', 'js/model.js', 'js/plan.js', 'js/quest.js', 'js/report.js', 'js/store.js', 'js/sync.js', 'js/timer.js', 'js/ui.js', 'js/util.js', 'js/views/archive.js', 'js/views/assistant.js', 'js/views/automations.js', 'js/views/balance.js', 'js/views/calendar.js', 'js/views/checklists.js', 'js/views/command.js', 'js/views/finance.js', 'js/views/focus.js', 'js/views/habits.js', 'js/views/home.js', 'js/views/household.js', 'js/views/inbox.js', 'js/views/journal.js', 'js/views/learning.js', 'js/views/library.js', 'js/views/matrix.js', 'js/views/memories.js', 'js/views/notes.js', 'js/views/objectives.js', 'js/views/personal.js', 'js/views/progress.js', 'js/views/projects.js', 'js/views/pulse.js', 'js/views/quest.js', 'js/views/review.js', 'js/views/search.js', 'js/views/settings.js', 'js/views/shop.js', 'js/views/sync.js', 'js/views/tasks.js', 'js/views/timer.js', 'manifest.webmanifest'];
const HOME = self.registration.scope;
const NAME = 'hq-shell-' + VERSION, FILES = 'hq-files';
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(NAME);
  await c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
  if (!self.registration.active) await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('hq-shell-') && k !== NAME) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(HOME)) return;
  const path = u.href.slice(HOME.length).replace(/[?#].*$/, '');
  if (/^files\/[0-9a-f]{64}$/.test(path)) {
    e.respondWith((async () => {
      const c = await caches.open(FILES), hit = await c.match(HOME + path); if (hit) return hit;
      const page = (e.clientId && (await self.clients.get(e.clientId))) || (await self.clients.matchAll({ type: 'window' })).find((w) => !w.url.includes('/files/'));
      const got = page && (await new Promise((res) => { const ch = new MessageChannel(); ch.port1.onmessage = (m) => res(m.data); setTimeout(() => res(false), 300000); page.postMessage({ t: 'file', sha: path.slice(6) }, [ch.port2]); }));
      return (got && (await c.match(HOME + path))) || new Response('This attachment is not on this device yet, and Google Drive is not reachable.', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(NAME);
    return (await c.match(HOME + (e.request.mode === 'navigate' ? '' : path))) || fetch(e.request);
  })());
});
