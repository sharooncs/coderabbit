// Keeps the page with the pass, so that it opens in a car park without a signal. New files are always asked for first.
const KEEP = 'ow-pass-1';
self.addEventListener('install', e => { e.waitUntil(caches.open(KEEP).then(async c => {
  const page = await fetch('./', { cache: 'reload' }), html = await page.clone().text(); await c.put('./', page);
  const more = ['js/my.js', 'js/menu.js', 'js/marketing.js', 'js/api.js', 'js/form.js', 'js/rules.js', 'js/ruleset.js', 'js/hours.js', 'js/lib/qrcode.js', 'live/data.js', 'assets/fonts/fredoka.woff2', 'assets/fonts/nunito.woff2', ...[...html.matchAll(/(?:href|src)="((?:\.\.\/)+(?:css|assets)\/[^"]+)"/g)].map(m => m[1].replace(/^(\.\.\/)+/, ''))];
  await Promise.all([...new Set(more)].map(f => c.add('../../' + f).catch(() => {})));
}).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('ow-pass-') && k !== KEEP).map(k => caches.delete(k))))])));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(KEEP), key = e.request.mode === 'navigate' ? './' : e.request, old = await c.match(key, { ignoreSearch: true });
    try { const res = await Promise.race([fetch(e.request), ...(old ? [new Promise((_, no) => setTimeout(no, 4000))] : [])]); if (res.ok && res.status === 200 && old) c.put(key, res.clone()); return res; } catch (err) { if (old) return old; throw err; }
  })());
});
