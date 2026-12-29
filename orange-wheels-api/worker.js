// The server behind the bookings: birthday requests, play passes, sign-in with a code, and the desk where passes are
// scanned. A Cloudflare Worker with a D1 database; see README.md for the settings it needs.
import { checkPass, checkParty, partyWords, branch, today, email as asEmail, ITEMS } from '../orange-wheels/js/rules.js';
import { provider } from './pay.js';
import { hmac, same, secret, code, digits } from './safe.js';

const MINUTE = 60e3, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const LATE = 3; // Hours. Until 3am it is still the day before: some branches close at 1am.

class Refused extends Error { constructor(status, body) { super(body.error); this.status = status; this.body = typeof body === 'string' ? { error: body } : body; } }
const refuse = (status, error, more) => { throw new Refused(status, { error, ...more }); };
const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });
const go = url => new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store' } });

async function read(request, env) {
  // Only our own pages may send something, and only as JSON, which a form on another website cannot.
  if (request.headers.get('origin') !== env.SITE) refuse(403, 'Please use the form on our website.');
  if (!/^application\/json/.test(request.headers.get('content-type') ?? '')) refuse(415, 'Not understood.');
  const text = await request.text();
  if (text.length > 16e3) refuse(413, 'That is too long.');
  try { const body = JSON.parse(text); if (body && typeof body === 'object' && !Array.isArray(body)) return body; } catch { /* below */ }
  return refuse(400, 'Not understood.');
}
const visitor = async (request, env) => (await hmac(env.SECRET, 'ip ' + (request.headers.get('cf-connecting-ip') ?? 'none'))).slice(0, 16);
// By visitor the limits are wide: on a mobile network in the UAE, many people share one address.
async function limit(env, key, most, within) {
  const now = Date.now();
  const { n } = await env.DB.prepare('SELECT count(*) AS n FROM tries WHERE key = ? AND at > ?').bind(key, now - within).first();
  if (n >= most) refuse(429, 'That was too often. Please wait a little and try again, or call 800 ORANGE.');
  await env.DB.prepare('INSERT INTO tries (key, at) VALUES (?, ?)').bind(key, now).run();
}

// ---- messages to the other systems (CRM, email, till). Kept until they are taken, so none is lost.
async function tell(env, ctx, kind, body) {
  const id = secret(12);
  await env.DB.prepare('INSERT INTO outbox (id, at, kind, body, next) VALUES (?, ?, ?, ?, ?)').bind(id, Date.now(), kind, JSON.stringify(body), Date.now()).run();
  ctx.waitUntil(deliver(env));
}
export async function deliver(env) {
  if (!env.NOTIFY_URL) return;
  const { results } = await env.DB.prepare('SELECT * FROM outbox WHERE sent IS NULL AND next <= ? AND tries < 12 ORDER BY at LIMIT 20').bind(Date.now()).all();
  for (const m of results) {
    // Taken first, so that two at once do not send the same message.
    const { meta } = await env.DB.prepare('UPDATE outbox SET tries = tries + 1, next = ? WHERE id = ? AND tries = ? AND sent IS NULL').bind(Date.now() + MINUTE * 2 ** m.tries, m.id, m.tries).run();
    if (!meta.changes) continue;
    const text = JSON.stringify({ id: m.id, kind: m.kind, at: new Date(m.at).toISOString(), ...JSON.parse(m.body) });
    try {
      const res = await fetch(env.NOTIFY_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': await hmac(env.NOTIFY_SECRET ?? env.SECRET, text, 'hex') }, body: text });
      // The code to sign in with is not kept once it is sent.
      if (res.ok) await env.DB.prepare("UPDATE outbox SET sent = ?, body = CASE kind WHEN 'code' THEN '{}' ELSE body END WHERE id = ?").bind(Date.now(), m.id).run();
    } catch { /* It stays, and is tried again. */ }
  }
}

// ---- passes
const seal = async (env, id) => `${id}.${(await hmac(env.SECRET, 'pass ' + id)).slice(0, 16)}`;
const order = (env, id) => env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
// What a pass shows. Never the mobile number or the email: whoever has the link can see it.
const view = async (env, o) => ({
  id: o.id, token: await seal(env, o.id), status: o.status, branch: o.branch, day: o.day, part: o.part, items: JSON.parse(o.items), total: o.total / 100, name: o.name,
  children: o.children, babies: o.babies, adults: o.adults, used: { children: o.in_children, babies: o.in_babies, adults: o.in_adults },
});
async function opened(env, token) {
  const id = String(token ?? '').split('.')[0];
  if (!/^OW-[0-9A-HJKMNP-TV-Z]{8}$/.test(id) || !same(token, await seal(env, id))) refuse(404, 'We do not know this pass. Check that the whole link was copied.');
  return (await order(env, id)) ?? refuse(404, 'We do not know this pass.');
}

async function settle(env, ctx, o, payment) {
  // Only the first one to get here counts: the visitor coming back and the provider's message often arrive together.
  const { meta } = await env.DB.prepare("UPDATE orders SET status = 'paid', paid = ?, payment = ? WHERE id = ? AND status IN ('pending', 'expired')").bind(Date.now(), payment, o.id).run();
  if (!meta.changes) return;
  const pass = await view(env, { ...o, status: 'paid' });
  await tell(env, ctx, 'pass.paid', { ...pass, branchName: branch(o.branch).name, email: o.email, mobile: o.mobile, news: Boolean(o.news), source: JSON.parse(o.source), payment, link: `${env.SITE}/passes/my/#${pass.token}` });
}

// ---- who is asking
const cookie = (request, name) => (request.headers.get('cookie') ?? '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
async function session(env, kind, who, lasts) {
  const key = secret();
  await env.DB.prepare('INSERT INTO sessions (hash, who, kind, ends) VALUES (?, ?, ?, ?)').bind(await hmac(env.SECRET, 'session ' + key), who, kind, Date.now() + lasts).run();
  return `ow_${kind}=${key}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=${lasts / 1000}`;
}
async function known(request, env, kind) {
  const key = cookie(request, 'ow_' + kind);
  return key ? env.DB.prepare('SELECT who FROM sessions WHERE hash = ? AND kind = ? AND ends > ?').bind(await hmac(env.SECRET, 'session ' + key), kind, Date.now()).first() : null;
}
async function leave(request, env, kind) {
  const key = cookie(request, 'ow_' + kind);
  if (key) await env.DB.prepare('DELETE FROM sessions WHERE hash = ?').bind(await hmac(env.SECRET, 'session ' + key)).run();
  return reply({ ok: true }, 200, { 'set-cookie': `ow_${kind}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
}
const staff = async (request, env) => (await known(request, env, 'staff')) ?? refuse(401, 'Please sign in at the desk again.');

// At the desk. Codes may also be typed in, without the seal: the desk is signed in.
async function scanned(env, text, desk) {
  const [, id, sign] = /(OW-[0-9A-HJKMNP-TV-Z]{8})(\.[\w-]{16})?(?![\w.-])/i.exec(String(text ?? '').trim()) ?? [];
  if (!id) refuse(404, 'This is not one of our passes.');
  const name = id.toUpperCase();
  if (sign && !same(name + sign, await seal(env, name))) refuse(404, 'This is not one of our passes.');
  const o = (await order(env, name)) ?? refuse(404, 'This is not one of our passes.');
  if (o.status !== 'paid') refuse(409, { pending: 'This pass has not been paid for.', refunded: 'This pass was refunded.', expired: 'This pass was never paid for.' }[o.status]);
  const left = { children: o.children - o.in_children, babies: o.babies - o.in_babies, adults: o.adults - o.in_adults }, day = today(new Date(), LATE);
  const notes = [];
  if (o.day !== day) notes.push({ kind: o.day > day ? 'early' : 'late', day: o.day });
  if (o.branch !== desk) notes.push({ kind: 'branch', branch: o.branch });
  return { o, left, notes };
}

const routes = {
  'GET /api/config': async (request, env) => reply({ passes: Boolean(provider(env)), test: env.PAY === 'test' }),

  'POST /api/party': async (request, env, ctx) => {
    const p = await read(request, env);
    if (p.website) return reply({ ref: 'OW-P-00000000' }); // A field people do not see. Only robots fill it in.
    await limit(env, 'party ' + await visitor(request, env), 40, HOUR);
    const { errors, clean } = checkParty(p);
    if (Object.keys(errors).length) refuse(422, 'Something is missing.', { errors });
    const ref = 'OW-P-' + code();
    await env.DB.prepare('INSERT INTO parties (id, created, branch, day, body) VALUES (?, ?, ?, ?, ?)').bind(ref, Date.now(), clean.branch, clean.day, JSON.stringify(clean)).run();
    await tell(env, ctx, 'party.asked', { ref, ...clean, words: partyWords(clean, ref) });
    return reply({ ref }, 201);
  },

  'POST /api/orders': async (request, env) => {
    const pay = provider(env) ?? refuse(503, 'Passes are not on sale online yet.');
    const body = await read(request, env);
    await limit(env, 'order ' + await visitor(request, env), 120, HOUR);
    const { errors, clean: c } = checkPass(body);
    if (Object.keys(errors).length) refuse(422, 'Something is missing.', { errors });
    const o = { id: 'OW-' + code(), created: Date.now(), status: 'pending', branch: c.branch, day: c.day, part: c.part, items: JSON.stringify(c.items), children: c.children, babies: c.babies, adults: c.adults, total: c.total * 100, name: c.name, email: c.email, mobile: c.mobile, news: Number(c.news), source: JSON.stringify(c.source), provider: env.PAY };
    await env.DB.prepare(`INSERT INTO orders (${Object.keys(o).join(', ')}) VALUES (${Object.keys(o).map(() => '?').join(', ')})`).bind(...Object.values(o)).run();
    const { url, session: s } = await pay.start(o);
    await env.DB.prepare('UPDATE orders SET session = ? WHERE id = ?').bind(s, o.id).run();
    return reply({ id: o.id, total: c.total, pay: url }, 201);
  },
  // The visitor comes back from paying. We ask the provider: the address alone proves nothing.
  'GET /api/pay/back': async (request, env, ctx) => {
    const o = await order(env, new URL(request.url).searchParams.get('order'));
    if (!o) return go(`${env.SITE}/passes/`);
    if (o.status !== 'paid') { const ok = await provider(env)?.paid(o); if (ok) await settle(env, ctx, o, ok.payment); else return go(`${env.SITE}/passes/#waiting`); }
    // The pass itself only opens for whoever just paid. Later on, it is in the email and in "My passes".
    return Date.now() - o.created < 2 * HOUR ? go(`${env.SITE}/passes/my/#${await seal(env, o.id)}`) : go(`${env.SITE}/passes/my/`);
  },
  'POST /api/pay/event': async (request, env, ctx) => {
    const e = await provider(env)?.event(request);
    if (!e) refuse(400, 'Not understood.');
    if (e.kind === 'paid') { const o = await order(env, e.id), ok = o && e.ok(o); if (ok) await settle(env, ctx, o, ok.payment); }
    if (e.kind === 'refunded' && e.all) {
      const o = await env.DB.prepare('SELECT * FROM orders WHERE payment = ?').bind(e.payment).first();
      if (o && (await env.DB.prepare("UPDATE orders SET status = 'refunded' WHERE id = ? AND status = 'paid'").bind(o.id).run()).meta.changes) await tell(env, ctx, 'pass.refunded', { id: o.id, total: o.total / 100, branch: o.branch, day: o.day, email: o.email });
    }
    return reply({ ok: true });
  },
  'GET /api/pay/test': async (request, env) => {
    const q = new URL(request.url).searchParams, id = q.get('order');
    if (env.PAY !== 'test' || !same(q.get('sign'), await hmac(env.SECRET, 'test ' + id))) refuse(404, 'Not found.');
    const o = await order(env, id);
    if (q.get('paid')) { await env.DB.prepare("UPDATE orders SET session = 'test paid' WHERE id = ?").bind(id).run(); return go(`${env.SITE}/api/pay/back?order=${id}`); }
    return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Test payment</title><body style="font:18px/1.5 system-ui;max-width:26em;margin:12vh auto;padding:0 20px"><h1>Test payment</h1><p>This is a trial. No money is taken.</p><p><strong>AED ${o.total / 100}</strong> for pass ${o.id}</p><p><a id="pay" href="?${new URLSearchParams({ order: id, sign: q.get('sign'), paid: 1 }).toString().replace(/&/g, '&amp;')}">Pay (trial)</a> &nbsp; <a id="cancel" href="${env.SITE}/passes/#cancelled">Cancel</a></p>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  },

  'POST /api/pass': async (request, env) => reply(await view(env, await opened(env, (await read(request, env)).token))),

  // ---- my passes: an email address and a code sent to it. No password to make up or forget.
  'POST /api/code': async (request, env, ctx) => {
    const to = asEmail((await read(request, env)).email) ?? refuse(422, 'That email address does not look right.', { errors: { email: 'That email address does not look right.' } });
    await limit(env, 'code from ' + await visitor(request, env), 60, HOUR);
    await limit(env, 'code to ' + to, 5, HOUR);
    const number = digits();
    await env.DB.prepare('INSERT INTO codes (email, hash, ends, tries) VALUES (?1, ?2, ?3, 0) ON CONFLICT (email) DO UPDATE SET hash = ?2, ends = ?3, tries = 0').bind(to, await hmac(env.SECRET, `code ${to} ${number}`), Date.now() + 10 * MINUTE).run();
    await tell(env, ctx, 'code', { email: to, code: number });
    return reply({ ok: true }); // The same answer whether or not there are passes for it.
  },
  'POST /api/login': async (request, env) => {
    const body = await read(request, env), to = asEmail(body.email), wrong = () => refuse(401, 'That code is not right, or it is older than ten minutes.');
    await limit(env, 'login ' + await visitor(request, env), 120, HOUR);
    // Counted before it is looked at, so that guessing many at once does not help.
    const { meta } = await env.DB.prepare('UPDATE codes SET tries = tries + 1 WHERE email = ? AND ends > ? AND tries < 5').bind(to, Date.now()).run();
    if (!meta.changes) wrong();
    const { hash } = await env.DB.prepare('SELECT hash FROM codes WHERE email = ?').bind(to).first();
    if (!same(hash, await hmac(env.SECRET, `code ${to} ${String(body.code ?? '').replace(/\D/g, '')}`))) wrong();
    if (!(await env.DB.prepare('DELETE FROM codes WHERE email = ? AND hash = ?').bind(to, hash).run()).meta.changes) wrong();
    return reply({ ok: true, email: to }, 200, { 'set-cookie': await session(env, 'guest', to, 30 * DAY) });
  },
  'GET /api/passes': async (request, env) => {
    const { who } = (await known(request, env, 'guest')) ?? refuse(401, 'Please sign in.');
    const { results } = await env.DB.prepare("SELECT * FROM orders WHERE email = ? AND status IN ('paid', 'refunded') ORDER BY day DESC, created DESC LIMIT 60").bind(who).all();
    return reply({ email: who, passes: await Promise.all(results.map(o => view(env, o))) });
  },
  'POST /api/logout': (request, env) => leave(request, env, 'guest'),

  // ---- the desk
  'POST /api/staff/login': async (request, env) => {
    const { branch: at, pin } = await read(request, env);
    await limit(env, 'staff ' + await visitor(request, env), 10, 15 * MINUTE);
    await limit(env, 'staff at ' + String(at).slice(0, 40), 30, 15 * MINUTE);
    const due = JSON.parse(env.STAFF_PINS ?? '{}')[at];
    if (!branch(at) || !due || !same(pin, due)) refuse(401, 'That PIN is not right for this branch.');
    return reply({ branch: at }, 200, { 'set-cookie': await session(env, 'staff', at, 14 * HOUR) });
  },
  'GET /api/staff/me': async (request, env) => reply({ branch: (await staff(request, env)).who }),
  'POST /api/staff/logout': (request, env) => leave(request, env, 'staff'),
  'POST /api/staff/check': async (request, env) => {
    const { who } = await staff(request, env), { o, left, notes } = await scanned(env, (await read(request, env)).code, who);
    const { results: before } = await env.DB.prepare('SELECT at, branch, children, babies, adults FROM admits WHERE order_id = ? ORDER BY at').bind(o.id).all();
    return reply({ id: o.id, name: o.name, items: JSON.parse(o.items), day: o.day, part: o.part, branch: o.branch, left, notes, before });
  },
  'POST /api/staff/admit': async (request, env, ctx) => {
    const { who } = await staff(request, env), body = await read(request, env), { o, notes } = await scanned(env, body.code, who);
    const [children, babies, adults] = ['children', 'babies', 'adults'].map(k => Number(body[k] ?? 0));
    if (![children, babies, adults].every(n => Number.isInteger(n) && n >= 0) || children + babies + adults < 1) refuse(422, 'Choose who is coming in.');
    if (notes.length && body.anyway !== true) refuse(409, 'Please check the day and the branch first.', { notes });
    // One step in the database: two desks scanning the same pass cannot both let people in on it.
    const { meta } = await env.DB.prepare("UPDATE orders SET in_children = in_children + ?1, in_babies = in_babies + ?2, in_adults = in_adults + ?3 WHERE id = ?4 AND status = 'paid' AND in_children + ?1 <= children AND in_babies + ?2 <= babies AND in_adults + ?3 <= adults").bind(children, babies, adults, o.id).run();
    if (!meta.changes) refuse(409, 'There are not that many left on this pass.');
    const at = Date.now();
    await env.DB.prepare('INSERT INTO admits (order_id, at, branch, children, babies, adults, forced) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(o.id, at, who, children, babies, adults, notes.map(n => n.kind).join(' ') || null).run();
    await tell(env, ctx, 'pass.used', { id: o.id, branch: who, children, babies, adults, items: JSON.parse(o.items), notes: notes.map(n => n.kind) });
    return reply({ ok: true, bands: children + babies, adults });
  },
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : reply({ error: 'Not found.' }, 404);
    try {
      if (!env.SECRET || env.SECRET.length < 24) throw new Error('SECRET is missing or too short');
      const route = routes[`${request.method} ${url.pathname}`];
      return route ? await route(request, env, ctx) : reply({ error: 'Not found.' }, 404);
    } catch (err) {
      if (err instanceof Refused) return reply(err.body, err.status);
      console.error(err);
      return reply({ error: 'Something went wrong on our side. Please try again, or call 800 ORANGE.' }, 500);
    }
  },
  // Every few minutes: send what could not be sent, close what was never paid, and forget what is no longer needed.
  async scheduled(event, env, ctx) {
    const now = Date.now();
    ctx.waitUntil(deliver(env));
    await env.DB.batch([
      env.DB.prepare("UPDATE orders SET status = 'expired' WHERE status = 'pending' AND created < ?").bind(now - 2 * HOUR),
      env.DB.prepare("DELETE FROM orders WHERE status = 'expired' AND created < ?").bind(now - 30 * DAY),
      env.DB.prepare('DELETE FROM tries WHERE at < ?').bind(now - DAY),
      env.DB.prepare('DELETE FROM codes WHERE ends < ?').bind(now),
      env.DB.prepare('DELETE FROM sessions WHERE ends < ?').bind(now),
      env.DB.prepare('DELETE FROM outbox WHERE sent < ?').bind(now - 30 * DAY),
      env.DB.prepare('DELETE FROM parties WHERE created < ?').bind(now - 400 * DAY),
    ]);
  },
};
