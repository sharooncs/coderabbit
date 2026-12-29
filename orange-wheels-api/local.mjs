// The server on your own computer: the website, the API and a small database, all in one. For trying out and for the tests.
//   node local.mjs            then open http://localhost:8787/  (staff PIN 2468 at every branch, trial payments)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import { fileURLToPath } from 'node:url';
import worker from './worker.js'; import { BRANCHES } from '../orange-wheels/js/data.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE_FILES = path.join(HERE, '../orange-wheels');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', bin: 'application/octet-stream', txt: 'text/plain; charset=utf-8', xml: 'application/xml', webmanifest: 'application/manifest+json', ico: 'image/x-icon' };

// The part of Cloudflare D1 that is used, on top of SQLite.
export function d1(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(fs.readFileSync(path.join(HERE, 'schema.sql'), 'utf8'));
  const prepare = (sql, args = []) => {
    // ?1 may be used more than once: SQLite takes such numbers by name.
    const run = how => { const s = db.prepare(sql); return /\?1/.test(sql) ? s[how](Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a]))) : s[how](...args); };
    return { bind: (...a) => prepare(sql, a), first: async () => run('get') ?? null, all: async () => ({ results: run('all') }), run: async () => ({ meta: { changes: Number(run('run').changes) } }) };
  };
  return { prepare, batch: async list => { for (const s of list) await s.run(); }, db };
}

export async function serve({ port = 0, env = {}, root = SITE_FILES } = {}) {
  const e = { DB: d1(), SECRET: 'only for trying out, never for real', PAY: 'test', STAFF_PINS: JSON.stringify(Object.fromEntries(BRANCHES.map(b => [b.id, '2468']))), ...env };
  // The same rules the host follows, so that what works here works there.
  const text = f => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } }, rules = []; for (const l of text('_headers').split('\n')) if (/^\//.test(l)) rules.push([l.trim(), {}]); else if (/^\s+\S/.test(l)) { const i = l.indexOf(':'); rules.at(-1)[1][l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
  const headers = at => Object.assign({}, ...rules.filter(([w]) => (w.endsWith('*') ? at.startsWith(w.slice(0, -1)) : at === w)).map(([, h]) => h)), moved = Object.fromEntries(text('_redirects').split('\n').filter(l => /^\//.test(l)).map(l => l.split(' ')));
  const srv = http.createServer(async (q, r) => {
    const url = new URL(q.url, e.SITE), waits = [];
    if (url.pathname.startsWith('/api/')) {
      const chunks = []; for await (const c of q) chunks.push(c);
      const res = await worker.fetch(new Request(url, { method: q.method, headers: { ...q.headers, 'cf-connecting-ip': q.headers['x-test-ip'] ?? '127.0.0.1' }, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(chunks) }), e, { waitUntil: p => waits.push(p) });
      // Browsers keep "Secure" cookies on localhost only; elsewhere on this machine they are sent as they are.
      r.writeHead(res.status, Object.fromEntries([...res.headers].map(([k, v]) => [k, k === 'set-cookie' ? v.replace(' Secure;', '') : v]))); r.end(Buffer.from(await res.arrayBuffer())); return;
    }
    if (moved[url.pathname]) { r.writeHead(301, { location: moved[url.pathname] }); return r.end(); }
    let f = path.join(root, path.normalize(decodeURIComponent(url.pathname)));
    if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!url.pathname.endsWith('/')) { r.writeHead(301, { location: url.pathname + '/' }); return r.end(); } f = path.join(f, 'index.html'); }
    const there = fs.existsSync(f), file = there ? f : path.join(root, '404.html');
    if (!fs.existsSync(file)) { r.writeHead(404); return r.end(); }
    const all = fs.readFileSync(file), m = /^bytes=(\d+)-$/.exec(q.headers.range ?? ''), d = m ? all.subarray(+m[1]) : all;
    r.writeHead(there ? (m ? 206 : 200) : 404, { ...headers(url.pathname), 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream', 'content-length': d.length, ...(m && { 'content-range': `bytes ${m[1]}-${all.length - 1}/${all.length}` }) }); r.end(d);
  });
  await new Promise(ok => srv.listen(port, ok));
  e.SITE ??= `http://localhost:${srv.address().port}`;
  return { env: e, url: e.SITE, close: () => srv.close() };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('Open', (await serve({ port: Number(process.env.PORT ?? 8787) })).url);
