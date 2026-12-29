// Keeps the page with the pass and everything it needs, so that it opens in a car park without a signal. New files are asked
// for first. When the signal is weak or our server is ill, the kept ones are used, all of them together.
const KEEP = 'ow-pass-2', PAGE = './', isPage = html => html.includes('id="my-title"');
let weak = 0; // Until then nobody waits for the network.

// Follows the page to its scripts, their imports, the styles and the letters. Whatever is missing is fetched, on every visit.
async function gather(html) {
  const c = await caches.open(KEEP), base = self.registration.scope, seen = new Set(), next = [...html.matchAll(/(?:href|src)="([^"#?]+\.(?:css|js|woff2|svg|png))"/g)].map(m => new URL(m[1], base).href);
  while (next.length) await Promise.all(next.splice(0).map(async u => {
    if (seen.has(u) || new URL(u).origin !== location.origin || u.endsWith('/demo.js')) return; seen.add(u);
    let res = await c.match(u); if (!res) { try { res = await fetch(u, { cache: 'no-cache' }); } catch { return; } if (res.status !== 200) return; await c.put(u, res.clone()); }
    if (/\.(js|css)$/.test(u)) for (const m of (await res.text()).matchAll(/(?:from|import|import\()\s*'(\.[^']+\.js)'|url\(['"]?([^'")]+\.woff2)['"]?\)/g)) next.push(new URL(m[1] ?? m[2], u).href);
  }));
}
self.addEventListener('install', e => e.waitUntil((async () => {
  const res = await fetch(PAGE, { cache: 'reload' }), html = await res.clone().text(); if (res.status !== 200 || !isPage(html)) throw new Error('not our page');
  await (await caches.open(KEEP)).put(PAGE, res); await gather(html); await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(Promise.all([self.clients.claim(), caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('ow-pass-') && k !== KEEP).map(k => caches.delete(k))))])));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const c = await caches.open(KEEP), key = page ? PAGE : e.request, old = await c.match(key, { ignoreSearch: true });
    if (!old && !page) return fetch(e.request);
    const net = fetch(e.request).then(async res => {
      if (res.status !== 200) throw res; // Only a good answer is kept, and only if it is what it should be.
      if (page) { const html = await res.clone().text(); if (!isPage(html)) throw res; await c.put(key, res.clone()); e.waitUntil(gather(html)); } else { if (res.headers.get('content-type') !== old.headers.get('content-type')) throw res; await c.put(key, res.clone()); }
      return res;
    });
    if (!old) return net.catch(err => { if (err instanceof Response) return err; throw err; });
    net.catch(() => {}); if (!page && Date.now() < weak) return old;
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 2500))]); } catch { weak = Date.now() + 20e3; return old; }
  })());
});
