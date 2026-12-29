// The server on your own computer: the website, the bookings, the control room and a small database, all in one. For trying
// out and for the tests. Payments are pretend, and so is Microsoft: you choose who you are from a short list.
//   node local.mjs     then open http://localhost:8787/ and http://localhost:8787/admin/ (desk PIN 24681010 at every branch)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite'; import { fileURLToPath } from 'node:url';
import worker from './worker.js'; import { CONTENT } from '../orange-wheels/admin/make/content.js'; import { base64 } from './safe.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE_FILES = path.join(HERE, '../orange-wheels');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', woff2: 'font/woff2', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', bin: 'application/octet-stream', txt: 'text/plain; charset=utf-8', xml: 'application/xml', webmanifest: 'application/manifest+json', ico: 'image/x-icon' };

// The part of Cloudflare D1 that is used, on top of SQLite.
export function d1(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(fs.readFileSync(path.join(HERE, 'schema.sql'), 'utf8'));
  const prepare = (sql, args = []) => {
    // ?1 may be used more than once: SQLite takes such numbers by name.
    const run = how => { const s = db.prepare(sql); return /\?1/.test(sql) ? s[how](Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a]))) : s[how](...args); };
    return { bind: (...a) => prepare(sql, a), first: async () => run('get') ?? null, all: async () => ({ results: run('all') }), run: async () => ({ meta: { changes: Number(run('run').changes) } }), now: () => ({ meta: { changes: Number(run('run').changes) } }) };
  };
  return { prepare, batch: async list => { db.exec('BEGIN'); try { const out = list.map(s => s.now()); db.exec('COMMIT'); return out; } catch (err) { db.exec('ROLLBACK'); throw err; } }, db };
}

// The files of the website, with the rules in _headers and _redirects, as Cloudflare serves them.
function assets(root) {
  const text = f => { try { return fs.readFileSync(path.join(root, f), 'utf8'); } catch { return ''; } }, rules = [];
  for (const l of text('_headers').split('\n')) if (/^\//.test(l)) rules.push([l.trim(), {}]); else if (/^\s+! /.test(l)) { /* taken away, and set anew on the next line */ } else if (/^\s+\S/.test(l)) { const i = l.indexOf(':'); rules.at(-1)[1][l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
  const headers = at => Object.assign({}, ...rules.filter(([w]) => (w.endsWith('*') ? at.startsWith(w.slice(0, -1)) : at === w)).map(([, h]) => h)), moved = Object.fromEntries(text('_redirects').split('\n').filter(l => /^\//.test(l)).map(l => l.split(' ')));
  return { fetch: async request => {
    const url = new URL(request.url); let at; try { at = decodeURIComponent(url.pathname); } catch { return new Response(null, { status: 400 }); }
    if (moved[at]) return new Response(null, { status: 301, headers: { location: moved[at] + url.search } });
    let f = path.join(root, path.normalize(at));
    if (!f.startsWith(root)) return new Response(null, { status: 403 });
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) { if (!at.endsWith('/')) return new Response(null, { status: 307, headers: { location: at + '/' + url.search } }); f = path.join(f, 'index.html'); }
    const there = fs.existsSync(f) && !/\/(_headers|_redirects|README\.md|\.assetsignore)$/.test(f), file = there ? f : path.join(root, '404.html');
    if (!fs.existsSync(file)) return new Response(null, { status: 404 });
    const all = fs.readFileSync(file), m = /^bytes=(\d+)-$/.exec(request.headers.get('range') ?? ''), d = m ? all.subarray(+m[1]) : all;
    return new Response(d, { status: there ? (m ? 206 : 200) : 404, headers: { ...headers(at), 'content-type': TYPES[file.split('.').pop()] ?? 'application/octet-stream', 'content-length': String(d.length), ...(m && { 'content-range': `bytes ${m[1]}-${all.length - 1}/${all.length}` }) } });
  } };
}

// A stand-in for Microsoft's sign-in, with made-up people. It speaks the same protocol, so the real code is what is tested.
export const PEOPLE = { sara: { name: 'Sara Haddad', roles: ['Website', 'Bookings'] }, omar: { name: 'Omar Said', roles: ['Bookings'] }, mina: { name: 'Mina Rao', roles: ['Website'] }, guest: { name: 'Somebody Else' } };
export async function microsoft({ tenant, client }) {
  const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']), jwk = await crypto.subtle.exportKey('jwk', publicKey), codes = {}; let at;
  const b = t => base64(new TextEncoder().encode(typeof t === 'string' ? t : JSON.stringify(t)));
  const sign = async (says, head = {}) => { const t = `${b({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...head })}.${b(says)}`; return `${t}.${base64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(t)))}`; };
  const claims = (who, nonce) => ({ aud: client, iss: `${at}/${tenant}/v2.0`, tid: tenant, oid: 'id-' + who, name: PEOPLE[who].name, preferred_username: who + '@example.com', roles: PEOPLE[who].roles, nonce, nbf: Math.floor(Date.now() / 1000) - 5, exp: Math.floor(Date.now() / 1000) + 3600 });
  const srv = http.createServer(async (q, r) => {
    const url = new URL(q.url, at), p = url.searchParams, send = (status, body, type = 'application/json') => { r.writeHead(status, { 'content-type': type, 'access-control-allow-origin': '*' }); r.end(typeof body === 'string' ? body : JSON.stringify(body)); };
    if (url.pathname.endsWith('/discovery/v2.0/keys')) return send(200, { keys: [{ ...jwk, kid: 'k1', use: 'sig' }] });
    if (url.pathname.endsWith('/oauth2/v2.0/authorize')) {
      if (p.get('client_id') !== client || p.get('code_challenge_method') !== 'S256') return send(400, 'Wrong request', 'text/plain');
      const who = p.get('as'); if (who) { const code = crypto.randomUUID(); codes[code] = { who, nonce: p.get('nonce'), challenge: p.get('code_challenge'), back: p.get('redirect_uri') }; r.writeHead(302, { location: `${p.get('redirect_uri')}?${new URLSearchParams({ code, state: p.get('state') })}` }); return r.end(); }
      return send(200, `<!doctype html><meta name="viewport" content="width=device-width"><title>Pretend Microsoft</title><body style="font:18px system-ui;max-width:24em;margin:12vh auto;padding:0 20px"><h1>Pretend Microsoft</h1><p>Who are you?</p>${Object.entries(PEOPLE).map(([k, v]) => `<p><a id="${k}" href="?${new URLSearchParams([...p, ['as', k]]).toString().replace(/&/g, '&amp;')}">${v.name}</a> ${v.roles?.join(' and ') ?? 'no access'}</p>`).join('')}`, 'text/html');
    }
    if (url.pathname.endsWith('/oauth2/v2.0/token')) {
      const chunks = []; for await (const c of q) chunks.push(c); const f = new URLSearchParams(Buffer.concat(chunks).toString()), c = codes[f.get('code')]; delete codes[f.get('code')];
      if (!c || c.back !== f.get('redirect_uri') || base64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(f.get('code_verifier') ?? ''))) !== c.challenge) return send(400, { error: 'invalid_grant' });
      return send(200, { id_token: await sign(claims(c.who, c.nonce)), token_type: 'Bearer' });
    }
    send(404, {});
  });
  await new Promise(ok => srv.listen(0, ok)); at = `http://localhost:${srv.address().port}`;
  return { url: at, sign, claims, close: () => srv.close() };
}

export async function serve({ port = 0, env = {}, root = SITE_FILES } = {}) {
  const ids = { tenant: '11111111-2222-3333-4444-555555555555', client: '66666666-7777-8888-9999-000000000000' }, ms = await microsoft(ids);
  const e = { DB: d1(), ASSETS: assets(root), SECRET: 'only for trying out, never for real', PAY: 'test', STAFF_PINS: JSON.stringify(Object.fromEntries(CONTENT.BRANCHES.map(b => [b.id, '246810']))), MS_TENANT: ids.tenant, MS_CLIENT: ids.client, MS_LOGIN: ms.url, ...env };
  const srv = http.createServer(async (q, r) => {
    try {
      const url = new URL(q.url, e.SITE), waits = [], chunks = []; for await (const c of q) chunks.push(c);
      const request = new Request(url, { method: q.method, headers: { ...q.headers, 'cf-connecting-ip': q.headers['x-test-ip'] ?? '127.0.0.1' }, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(chunks) });
      const res = /^\/(media|assets|css|js|admin)\//.test(url.pathname) ? await e.ASSETS.fetch(request) : await worker.fetch(request, e, { waitUntil: p => waits.push(p) }); // As "run_worker_first" in wrangler.toml.
      const headers = {}; for (const [k, v] of res.headers) if (k !== 'set-cookie') headers[k] = k === 'content-security-policy' ? v.replace('https://login.microsoftonline.com', ms.url) : v;
      const cookies = res.headers.getSetCookie(); if (cookies.length) headers['set-cookie'] = cookies.map(c => c.replace(' Secure;', '')); // Not every browser keeps "Secure" cookies without https.
      r.writeHead(res.status, headers); r.end(q.method === 'HEAD' ? undefined : Buffer.from(await res.arrayBuffer()));
    } catch (err) { console.error(err); r.writeHead(500); r.end(); }
  });
  await new Promise(ok => srv.listen(port, ok));
  e.SITE ??= `http://localhost:${srv.address().port}`;
  return { env: e, url: e.SITE, ms, close: () => { srv.close(); ms.close(); } };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('Open', (await serve({ port: Number(process.env.PORT ?? 8787) })).url);
