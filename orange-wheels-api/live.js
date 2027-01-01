// The version of the website that is live. What somebody published in the control room is kept in the database, and the pages
// are made from it here, with the same code that the build and the preview use. Until something is published, and if
// anything goes wrong, visitors get the files that were deployed.
import { CONTENT, MOVED } from '../orange-wheels/admin/make/content.js';
import { files, facts } from '../orange-wheels/admin/make/files.js';
import { STAMP, HEADERS } from '../orange-wheels/admin/make/stamp.js';
import { ruleset } from '../orange-wheels/js/ruleset.js';
import { arabic } from '../orange-wheels/admin/make/arabic.js';

const held = new WeakMap(); // by database, so that tests with several servers do not mix
const wrap = (n, content) => ({ n, content, rules: ruleset(facts(content)), names: { en: ruleset(facts(content)), ar: ruleset(facts(arabic(content))) }, seen: Date.now() });
// The content and the rules that go with it. Bookings always ask for the newest; a page may be ten seconds behind.
export async function live(env, relaxed) {
  const h = held.get(env.DB); // What this server has seen last.
  if (h && relaxed && Date.now() - h.seen < 10e3) return h;
  let top; try { top = await env.DB.prepare('SELECT max(n) AS n FROM versions').first(); } catch (err) { if (h && relaxed) { console.error('The database is away. The pages stay as they were:', err.message); return h; } throw err; }
  const n = top?.n ?? 0;
  if (h?.n === n) { h.seen = Date.now(); return h; }
  const row = n ? await env.DB.prepare('SELECT content FROM versions WHERE n = ?').bind(n).first() : null, now = wrap(n, row ? JSON.parse(row.content) : CONTENT);
  held.set(env.DB, now);
  return now;
}

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', xml: 'application/xml', txt: 'text/plain; charset=utf-8' };
export async function page(request, env) {
  const url = new URL(request.url), at = url.pathname;
  if (/^\/live\/[\w-]+\.webp$/.test(at)) {
    const pic = await env.DB.prepare('SELECT data FROM pictures WHERE id = ?').bind(at.slice(6, -5)).first();
    return pic ? new Response(Uint8Array.from(atob(pic.data), c => c.charCodeAt(0)), { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } }) : env.ASSETS.fetch(request);
  }
  if (!/^(\/|\/[\w-]+(\/[\w-]+)*\/?|\/live\/data\.js|\/sitemap\.xml|\/llms\.txt|\/(.+\/)?index\.html)$/.test(at)) return env.ASSETS.fetch(request);
  const was = at.toLowerCase().replace(/\/$/, ''), old = Object.hasOwn(MOVED, was) && MOVED[was]; // An address of the old website, in any way of writing it.
  if (old) return new Response(null, { status: 301, headers: { location: old + url.search } });
  const now = await live(env, true), hour = Math.floor(Date.now() / 3600e3);
  if (now.hour !== hour) { // Made again every hour: events end, and holidays pass.
    const front = await (await env.ASSETS.fetch(new Request(new URL('/', url)))).text();
    now.files = files(now.content, front); now.hour = hour;
  }
  const file = at.endsWith('/') ? at.slice(1) + 'index.html' : at.slice(1), made = f => (Object.hasOwn(now.files, f) ? now.files[f] : undefined), text = made(file);
  if (text === undefined) {
    if (made(file + '/index.html')) return new Response(null, { status: 301, headers: { location: at + '/' + url.search } });
    const res = await env.ASSETS.fetch(request); // Something that is not made here, or an old address.
    return res.status === 404 ? new Response(now.files['404.html'], { status: 404, headers: { ...HEADERS, 'content-type': TYPES.html, 'cache-control': 'no-cache' } }) : res;
  }
  const tag = `"${now.n}-${STAMP}-${hour}"`, more = { ...(/^(ar\/)?(staff|passes\/my|admin)\//.test(file) && { 'x-robots-tag': 'noindex' }) };
  const headers = { ...HEADERS, ...more, 'content-type': TYPES[file.split('.').pop()], 'cache-control': 'public, max-age=0, must-revalidate', etag: tag };
  return request.headers.get('if-none-match')?.includes(tag) ? new Response(null, { status: 304, headers }) : new Response(request.method === 'HEAD' ? null : text, { headers });
}
