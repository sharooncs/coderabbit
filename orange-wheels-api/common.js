// What every part of the server uses: refusing, answering, reading, limits, sessions and the outbox.
import { hmac, secret } from './safe.js';

export const MINUTE = 60e3, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
export class Refused extends Error { constructor(status, body) { super(body.error); this.status = status; this.body = body; } }
export const refuse = (status, error, more) => { throw new Refused(status, { error, ...more }); };
export const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });

export async function read(request, env, most = 16e3) {
  // Only our own pages may send something, and only as JSON, which a form on another website cannot.
  if (request.headers.get('origin') !== env.SITE) refuse(403, 'Please use the form on our website.');
  if (!/^application\/json/.test(request.headers.get('content-type') ?? '')) refuse(415, 'Not understood.');
  if (Number(request.headers.get('content-length')) > most) refuse(413, 'That is too long.');
  const text = await request.text();
  if (text.length > most) refuse(413, 'That is too long.');
  try { const body = JSON.parse(text); if (body && typeof body === 'object' && !Array.isArray(body)) return body; } catch { /* below */ }
  return refuse(400, 'Not understood.');
}
// A home with IPv6 has more addresses than anybody can count: the first half is one visitor.
const home = ip => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);
export const visitor = async (request, env) => (await hmac(env.SECRET, 'ip ' + home(request.headers.get('cf-connecting-ip') ?? 'none'))).slice(0, 16);
// By visitor the limits are wide: on a mobile network in the UAE, many people share one address.
export const often = async (env, key, within) => (await env.DB.prepare('SELECT count(*) AS n FROM tries WHERE key = ? AND at > ?').bind(key, Date.now() - within).first()).n;
export const note = (env, key) => env.DB.prepare('INSERT INTO tries (key, at) VALUES (?, ?)').bind(key, Date.now()).run();
export async function limit(env, key, most, within) {
  await note(env, key); // Written down first and counted then, so that a hundred at once are a hundred.
  if (await often(env, key, within) > most) refuse(429, 'That was too often. Please wait a few minutes and try again.');
}

// ---- who is asking
export const cookie = (request, name) => (request.headers.get('cookie') ?? '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
export const bake = (kind, key, lasts) => `ow_${kind}=${key}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${lasts / 1000}`;
export async function session(env, kind, who, lasts) {
  const key = secret();
  await env.DB.prepare('INSERT INTO sessions (hash, who, kind, ends) VALUES (?, ?, ?, ?)').bind(await hmac(env.SECRET, 'session ' + key), who, kind, Date.now() + lasts).run();
  return bake(kind, key, lasts);
}
export async function known(request, env, kind) {
  const key = cookie(request, 'ow_' + kind);
  return key ? env.DB.prepare('SELECT who FROM sessions WHERE hash = ? AND kind = ? AND ends > ?').bind(await hmac(env.SECRET, 'session ' + key), kind, Date.now()).first() : null;
}
export async function leave(request, env, kind) {
  await read(request, env);
  const key = cookie(request, 'ow_' + kind);
  if (key) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(await hmac(env.SECRET, 'session ' + key)).run();
  return reply({ ok: true }, 200, { 'set-cookie': bake(kind, '', 0) });
}

// ---- messages to the other systems (CRM, email, till). Kept until they are taken, so none is lost.
export async function tell(env, ctx, kind, body) {
  await env.DB.prepare('INSERT INTO outbox (id, at, kind, body, next) VALUES (?, ?, ?, ?, ?)').bind(secret(12), Date.now(), kind, JSON.stringify(body), Date.now()).run();
  ctx.waitUntil(deliver(env));
}
// The same as a step of a batch, so that the news and what it is about are written together or not at all. id: the same news
// is written once. when: a condition, with ?5 and so on for its values.
export const news = (env, id, kind, body, when, ...values) => env.DB.prepare(`INSERT OR IGNORE INTO outbox (id, at, kind, body, next) SELECT ?1, ?2, ?3, ?4, ?2 WHERE ${when}`).bind(id, Date.now(), kind, JSON.stringify(body), ...values);
export async function deliver(env) {
  if (!env.NOTIFY_URL) return;
  const { results } = await env.DB.prepare('SELECT * FROM outbox WHERE sent IS NULL AND next <= ? AND tries < 14 ORDER BY at LIMIT 20').bind(Date.now()).all();
  await Promise.all(results.map(async m => {
    // Taken first, so that two at once do not send the same message.
    const { meta } = await env.DB.prepare('UPDATE outbox SET tries = tries + 1, next = ? WHERE id = ? AND tries = ? AND sent IS NULL').bind(Date.now() + MINUTE * 2 ** m.tries, m.id, m.tries).run();
    if (!meta.changes) return;
    if (m.kind === 'code' && Date.now() - m.at > 10 * MINUTE) { await env.DB.prepare("UPDATE outbox SET sent = ?, body = '{}' WHERE id = ?").bind(Date.now(), m.id).run(); return; } // Dead by now.
    const text = JSON.stringify({ id: m.id, kind: m.kind, at: new Date(m.at).toISOString(), ...JSON.parse(m.body) });
    try {
      const res = await fetch(env.NOTIFY_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': await hmac(env.NOTIFY_SECRET || env.SECRET, text, 'hex') }, body: text, redirect: 'manual', signal: AbortSignal.timeout(15e3) });
      // The code to sign in with is not kept once it is sent.
      if (res.ok) await env.DB.prepare("UPDATE outbox SET sent = ?, body = CASE kind WHEN 'code' THEN '{}' ELSE body END WHERE id = ?").bind(Date.now(), m.id).run();
    } catch { /* It stays, and is tried again. */ }
  }));
}
