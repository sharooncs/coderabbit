// The server behind the website: birthday requests, play passes, sign-in with a code, the desk where passes are scanned,
// and the control room. A Cloudflare Worker with a D1 database; see README.md for the settings it needs.
import { today, sayDay } from '../orange-wheels/js/hours.js';
import { email as asEmail } from '../orange-wheels/js/ruleset.js';
import { provider } from './pay.js';
import { hmac, same, code, digits } from './safe.js';
import { MINUTE, HOUR, DAY, Refused, refuse, reply, read, visitor, limit, often, note, session, known, leave, bake, cookie, tell, deliver } from './common.js';
import { live, page } from './live.js';
import { admin } from './admin.js';
import { CONTENT } from '../orange-wheels/admin/make/content.js';

const LATE = 3; // Hours. Until 3am it is still the day before: some branches close at 1am.
const go = url => new Response(null, { status: 303, headers: { location: url, 'cache-control': 'no-store' } });
const KINDS = ['children', 'babies', 'adults'];
const isKey = k => typeof k === 'string' && /^[\w-]{8,60}$/.test(k); // The browser's name for one attempt, so that a second try is recognised.

// ---- passes
const seal = async (env, id) => `${id}.${(await hmac(env.SECRET, 'pass ' + id)).slice(0, 16)}`;
const order = (env, id) => env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(String(id ?? '')).first();
// What a pass shows. Never the mobile number or the email: whoever has the link can see it.
const view = async (env, o) => ({
  id: o.id, token: await seal(env, o.id), status: o.status, branch: o.branch, day: o.day, items: JSON.parse(o.items), total: o.total / 100, back: o.back / 100, name: o.name.split(' ')[0],
  children: o.children, babies: o.babies, adults: o.adults, used: { children: o.in_children, babies: o.in_babies, adults: o.in_adults }, news: Boolean(o.news),
});
async function opened(env, token) {
  const id = String(token ?? '').split('.')[0];
  if (!/^OW-[0-9A-HJKMNP-TV-Z]{8}$/.test(id) || !same(token, await seal(env, id))) refuse(404, 'We do not know this pass. Check that the whole link was copied.');
  return (await order(env, id)) ?? refuse(404, 'We do not know this pass.');
}
async function settle(env, ctx, o, got) {
  if (got.odd) { await tell(env, ctx, 'pay.odd', { id: o.id, what: got.odd, branch: o.branch, day: o.day }); return false; }
  // Only the first one to get here counts: the visitor coming back and the provider's message often arrive together.
  const { meta } = await env.DB.prepare("UPDATE orders SET status = 'paid', paid = ?, payment = ?, name = ?, email = ?, mobile = ? WHERE id = ? AND status IN ('pending', 'expired')").bind(Date.now(), got.payment, got.name, got.email, got.mobile, o.id).run();
  if (meta.changes) {
    const { rules } = await live(env), pass = await view(env, { ...o, ...got, status: 'paid' });
    await tell(env, ctx, 'pass.paid', { ...pass, name: got.name, branchName: rules.branch(o.branch)?.name ?? o.branch, dayName: sayDay(o.day), email: got.email, mobile: got.mobile, currency: 'AED', source: JSON.parse(o.source), payment: got.payment, link: `${env.SITE}/passes/my/#${pass.token}` });
  }
  return true;
}
// Asks the provider about one order. Used when somebody comes back from paying, and before an order is given up.
async function settled(env, ctx, o) {
  if (o.status === 'paid') return true;
  if (!['pending', 'expired'].includes(o.status) || !o.session) return false;
  const got = await provider(env)?.paid(o);
  return got ? settle(env, ctx, o, got) : false;
}

// ---- the desk
const pinPrint = async (env, at, pin) => `${at}|${(await hmac(env.SECRET, `pin ${at} ${pin}`)).slice(0, 12)}`;
const pinOf = (env, at) => { try { return JSON.parse(env.STAFF_PINS || '{}')[at]; } catch { return null; } };
// Which branch this desk is. A changed PIN closes it, and so does another branch opened in the same browser.
async function desk(request, env, said) {
  const s = await known(request, env, 'staff'), at = s?.who.split('|')[0], pin = at && pinOf(env, at);
  if (!pin || !same(s.who, await pinPrint(env, at, pin))) refuse(401, 'Please sign in at the desk again.');
  if (said && said !== at) refuse(401, 'Another branch was opened in this browser. Please sign in again.');
  return at;
}
// A scanned link, or a code as people type it: O for 0, I or L for 1, spaces, small letters, without OW-.
async function scanned(env, text) {
  const t = String(text ?? '').trim(), [, id, sign] = /(OW-[0-9A-HJKMNP-TV-Z]{8})\.([\w-]{16})(?![\w-])/i.exec(t) ?? [];
  let name = id?.toUpperCase();
  if (!name) {
    if (/https?:|wifi:/i.test(t) || t.length > 30) refuse(404, 'This is not one of our passes.');
    const typed = t.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^[O0]W/, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (!/^[0-9A-HJKMNP-TV-Z]{8}$/.test(typed)) refuse(422, 'Check the code. It is OW- and then eight letters and numbers.');
    name = 'OW-' + typed;
  } else if ((await seal(env, name)).slice(12).toLowerCase() !== sign.toLowerCase()) refuse(404, 'This is not one of our passes.');
  const o = (await order(env, name)) ?? refuse(404, 'This is not one of our passes.');
  if (o.status !== 'paid') refuse(409, { pending: 'This pass has not been paid for.', refunded: 'This pass was refunded.', expired: 'This pass was never paid for.' }[o.status]);
  return o;
}
function remarks(o, at) {
  const day = today(new Date(), LATE);
  return [...(o.day !== day ? [{ kind: o.day > day ? 'early' : 'late', day: o.day }] : []), ...(o.branch !== at ? [{ kind: 'branch', branch: o.branch }] : []), ...(o.back ? [{ kind: 'back', back: o.back / 100 }] : [])];
}

const routes = {
  'GET /api/config': async (request, env) => { const { content } = await live(env); return reply({ passes: Boolean(provider(env)) && (content.PASSES.on || env.PAY === 'test'), test: env.PAY === 'test' }); },

  'POST /api/party': async (request, env, ctx) => {
    const p = await read(request, env), { rules } = await live(env), key = isKey(p.key) ? p.key : null;
    if (p.website) return reply({ ref: 'OW-P-00000000' }); // A field people do not see. Only robots fill it in.
    const before = key && await env.DB.prepare('SELECT id FROM parties WHERE key = ?').bind(key).first();
    if (before) return reply({ ref: before.id }); // Sent again because the first answer got lost.
    await limit(env, 'party ' + await visitor(request, env), 40, HOUR);
    const { errors, clean } = rules.checkParty(p);
    if (Object.keys(errors).length) refuse(422, 'Something is missing.', { errors });
    const ref = 'OW-P-' + code();
    const { meta } = await env.DB.prepare('INSERT OR IGNORE INTO parties (id, key, created, branch, day, body) VALUES (?, ?, ?, ?, ?, ?)').bind(ref, key, Date.now(), clean.branch, clean.day, JSON.stringify(clean)).run();
    if (!meta.changes) return reply({ ref: (await env.DB.prepare('SELECT id FROM parties WHERE key = ?').bind(key).first()).id });
    await tell(env, ctx, 'party.asked', { ref, ...clean, branchName: rules.branch(clean.branch)?.name ?? 'not chosen yet', dayName: sayDay(clean.day), words: rules.partyWords(clean, ref), whatsapp: `https://wa.me/${clean.mobile.slice(1)}` });
    return reply({ ref }, 201);
  },

  'POST /api/orders': async (request, env) => {
    const { rules, content } = await live(env), pay = (content.PASSES.on || env.PAY === 'test') && provider(env) || refuse(503, 'Passes are not on sale online yet.');
    const body = await read(request, env);
    await limit(env, 'order ' + await visitor(request, env), 120, HOUR);
    const { errors, clean: c } = rules.checkPass(body);
    if (Object.keys(errors).length) refuse(422, 'Something is missing.', { errors });
    const o = { id: 'OW-' + code(), created: Date.now(), status: 'pending', branch: c.branch, day: c.day, part: c.part, items: JSON.stringify(c.items), children: c.children, babies: c.babies, adults: c.adults, total: c.total * 100, source: JSON.stringify(c.source), provider: env.PAY };
    await env.DB.prepare(`INSERT INTO orders (${Object.keys(o).join(', ')}) VALUES (${Object.keys(o).map(() => '?').join(', ')})`).bind(...Object.values(o)).run();
    const { url, session: s } = await pay.start(o, rules);
    await env.DB.prepare('UPDATE orders SET session = ? WHERE id = ?').bind(s, o.id).run();
    return reply({ id: o.id, total: c.total, pay: url }, 201);
  },
  // The visitor comes back from paying. We ask the provider: the address alone proves nothing.
  'GET /api/pay/back': async (request, env, ctx) => {
    const o = await order(env, new URL(request.url).searchParams.get('order'));
    if (!o) return go(`${env.SITE}/passes/`);
    if (!(await settled(env, ctx, o).catch(err => { console.error(err); return false; }))) return go(`${env.SITE}/passes/#waiting-${o.id}`);
    // The pass itself only opens for whoever just paid. Later on, it is in the email and in "My passes".
    return Date.now() - o.created < 2 * HOUR ? go(`${env.SITE}/passes/my/#${await seal(env, o.id)}`) : go(`${env.SITE}/passes/my/`);
  },
  'GET /api/pay/state': async (request, env, ctx) => { const o = await order(env, new URL(request.url).searchParams.get('order')); return reply({ paid: o ? await settled(env, ctx, o).catch(() => false) : false }); },
  'POST /api/pay/event': async (request, env, ctx) => {
    const e = await provider(env)?.event(request);
    if (!e) refuse(400, 'Not understood.');
    if (e.kind === 'paid') { const o = await order(env, e.id), got = o && e.ok(o); if (got) await settle(env, ctx, o, got); }
    if (e.kind === 'refunded' && e.id) {
      // It may arrive before the news of the payment. The pass is then never switched on.
      const o = await order(env, e.id);
      if (o && e.all && (await env.DB.prepare("UPDATE orders SET status = 'refunded', back = total WHERE id = ? AND status <> 'refunded'").bind(o.id).run()).meta.changes) await tell(env, ctx, 'pass.refunded', { id: o.id, total: o.total / 100, back: o.total / 100, currency: 'AED', branch: o.branch, day: o.day, email: o.email, source: JSON.parse(o.source) });
      if (o && !e.all && (await env.DB.prepare('UPDATE orders SET back = ?1 WHERE id = ?2 AND back < ?1').bind(e.back, o.id).run()).meta.changes) await tell(env, ctx, 'pass.refunded', { id: o.id, total: o.total / 100, back: e.back / 100, currency: 'AED', branch: o.branch, day: o.day, email: o.email, source: JSON.parse(o.source) });
    }
    return reply({ ok: true });
  },
  'GET /api/pay/test': async (request, env) => {
    const q = new URL(request.url).searchParams, id = q.get('order');
    if (env.PAY !== 'test' || !same(q.get('sign'), await hmac(env.SECRET, 'test ' + id))) refuse(404, 'Not found.');
    const o = await order(env, id);
    if (q.get('paid')) { await env.DB.prepare('UPDATE orders SET session = ? WHERE id = ?').bind('test paid ' + (asEmail(q.get('email')) ?? ''), id).run(); return go(`${env.SITE}/api/pay/back?order=${id}`); }
    return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Test payment</title><body style="font:18px/1.5 system-ui;max-width:26em;margin:12vh auto;padding:0 20px"><h1>Test payment</h1><p>This is a trial. No money is taken.</p><p><strong>AED ${o.total / 100}</strong> for pass ${o.id}</p><form><input type="hidden" name="order" value="${o.id}"><input type="hidden" name="sign" value="${q.get('sign').replace(/[^\w-]/g, '')}"><input type="hidden" name="paid" value="1"><p><label>Email<br><input name="email" type="email" value="parent@example.com" style="font:inherit;padding:8px;width:100%;box-sizing:border-box"></label></p><button id="pay" style="font:inherit;padding:10px 22px">Pay (trial)</button> &nbsp; <a id="cancel" href="${env.SITE}/passes/#cancelled">Cancel</a></form>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" } });
  },

  'POST /api/pass': async (request, env) => reply(await view(env, await opened(env, (await read(request, env)).token))),
  'POST /api/news': async (request, env, ctx) => { // Offers and events: asked once the pass is bought, and never before.
    const body = await read(request, env), o = await opened(env, body.token), on = body.news === true;
    if ((await env.DB.prepare('UPDATE orders SET news = ? WHERE id = ? AND news <> ?').bind(Number(on), o.id, Number(on)).run()).meta.changes) await tell(env, ctx, 'news', { email: o.email, mobile: o.mobile, name: o.name, on });
    return reply({ ok: true });
  },

  // ---- my passes: an email address and a code sent to it. No password to make up or forget.
  'POST /api/code': async (request, env, ctx) => {
    const to = asEmail((await read(request, env)).email) ?? refuse(422, 'That email address does not look right.', { errors: { email: 'That email address does not look right.' } });
    await limit(env, 'code from ' + await visitor(request, env), 60, HOUR);
    await limit(env, 'code to ' + to, 5, HOUR);
    // Only somebody with a pass gets an email. The answer is the same either way, so it gives nothing away.
    if (await env.DB.prepare("SELECT 1 FROM orders WHERE email = ? AND status IN ('paid', 'refunded') LIMIT 1").bind(to).first()) {
      const number = digits();
      await env.DB.prepare('INSERT INTO codes (email, hash, ends, tries) VALUES (?1, ?2, ?3, 0) ON CONFLICT (email) DO UPDATE SET hash = ?2, ends = ?3, tries = 0').bind(to, await hmac(env.SECRET, `code ${to} ${number}`), Date.now() + 10 * MINUTE).run();
      await tell(env, ctx, 'code', { email: to, code: number });
    }
    return reply({ ok: true });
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
    const { branch: at, pin } = await read(request, env), { rules } = await live(env), who = 'pin ' + await visitor(request, env), there = 'pin at ' + String(at).slice(0, 40), due = pinOf(env, at);
    // Only wrong PINs count. A browser that has been this branch's desk before is let through while a stranger keeps
    // guessing from elsewhere, so nobody can lock a desk out.
    const mark = due && (await hmac(env.SECRET, 'desk ' + at)).slice(0, 24), familiar = mark && same(cookie(request, 'ow_desk') ?? '', mark);
    if (await often(env, who, 15 * MINUTE) >= 10 || (!familiar && await often(env, there, HOUR) >= 100)) refuse(429, 'Too many wrong PINs. Please wait 15 minutes, or ask your manager.');
    if (!rules.branch(at) || !due || String(due).length < 6 || !same(pin, due)) { await note(env, who); await note(env, there); refuse(401, 'That PIN is not right for this branch.'); }
    const res = reply({ branch: at }, 200, { 'set-cookie': await session(env, 'staff', await pinPrint(env, at, due), 14 * HOUR) });
    res.headers.append('set-cookie', bake('desk', mark, 400 * DAY));
    return res;
  },
  'GET /api/staff/me': async (request, env) => reply({ branch: await desk(request, env) }),
  'POST /api/staff/logout': (request, env) => leave(request, env, 'staff'),
  'POST /api/staff/check': async (request, env) => {
    const body = await read(request, env), at = await desk(request, env, body.at), o = await scanned(env, body.code), { rules } = await live(env);
    const { results: before } = await env.DB.prepare('SELECT at, branch, children, babies, adults FROM admits WHERE order_id = ? ORDER BY at').bind(o.id).all();
    return reply({ id: o.id, name: o.name, tickets: Object.entries(JSON.parse(o.items)).map(([id, n]) => ({ n, name: rules.ITEMS[id]?.name ?? id, kind: rules.ITEMS[id]?.pass })), day: o.day, branch: o.branch, left: Object.fromEntries(KINDS.map(k => [k, o[k] - o['in_' + k]])), notes: remarks(o, at), before });
  },
  'POST /api/staff/admit': async (request, env, ctx) => {
    const body = await read(request, env), at = await desk(request, env, body.at), o = await scanned(env, body.code), notes = remarks(o, at), key = isKey(body.key) ? `${o.id} ${body.key}` : refuse(422, 'Please scan the pass again.');
    const [children, babies, adults] = KINDS.map(k => Number(body[k] ?? 0));
    if (![children, babies, adults].every(n => Number.isInteger(n) && n >= 0) || children + babies + adults < 1) refuse(422, 'Choose who is coming in.');
    if (notes.length && body.anyway !== true) refuse(409, 'Please check this pass again.', { notes });
    // One step in the database: two desks scanning the same pass cannot both let people in on it, and one press of the
    // button counts once, however often it arrives.
    const [{ meta }] = await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO admits (key, order_id, at, branch, children, babies, adults, forced) SELECT ?1, id, ?2, ?3, ?4, ?5, ?6, ?7 FROM orders WHERE id = ?8 AND status = 'paid' AND in_children + ?4 <= children AND in_babies + ?5 <= babies AND in_adults + ?6 <= adults").bind(key, Date.now(), at, children, babies, adults, notes.map(n => n.kind).join(' ') || null, o.id),
      env.DB.prepare('UPDATE orders SET in_children = (SELECT coalesce(sum(children), 0) FROM admits WHERE order_id = orders.id), in_babies = (SELECT coalesce(sum(babies), 0) FROM admits WHERE order_id = orders.id), in_adults = (SELECT coalesce(sum(adults), 0) FROM admits WHERE order_id = orders.id) WHERE id = ?').bind(o.id),
    ]);
    if (!meta.changes) {
      const done = await env.DB.prepare('SELECT children, babies, adults FROM admits WHERE key = ?').bind(key).first();
      if (!done) refuse(409, 'There are not that many left on this pass.', { again: true });
      return reply({ ok: true, bands: done.children + done.babies, adults: done.adults });
    }
    await tell(env, ctx, 'pass.used', { id: o.id, branch: at, children, babies, adults, items: JSON.parse(o.items), notes: notes.map(n => n.kind) });
    return reply({ ok: true, bands: children + babies, adults });
  },
  ...admin,
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      if (!env.ASSETS) return reply({ error: 'Not found.' }, 404);
      if (url.hostname.startsWith('www.') && !new URL(env.SITE).hostname.startsWith('www.')) return new Response(null, { status: 301, headers: { location: env.SITE + url.pathname + url.search } });
      try { return ['GET', 'HEAD'].includes(request.method) ? await page(request, env) : reply({ error: 'Not found.' }, 405); } catch (err) { console.error(err); return env.ASSETS.fetch(request); } // The website stays up, whatever happens to the database.
    }
    try {
      if (!env.SECRET || env.SECRET.length < 24) throw new Error('SECRET is missing or too short');
      if (env.PAY === 'test' && new URL(env.SITE).hostname.endsWith(new URL(CONTENT.SITE.url).hostname)) throw new Error('PAY is "test" on the real website: passes would be free');
      const route = routes[`${request.method} ${url.pathname}`];
      return route ? await route(request, env, ctx) : reply({ error: 'Not found.' }, 404);
    } catch (err) {
      if (err instanceof Refused) return reply(err.body, err.status);
      console.error(err);
      return reply({ error: 'Something went wrong on our side. Please try again, or call 800 ORANGE.' }, 500);
    }
  },
  // Every few minutes: send what could not be sent, look once more after payments that never came through, and forget what
  // is no longer needed.
  async scheduled(event, env, ctx) {
    const now = Date.now();
    ctx.waitUntil(deliver(env));
    const { results } = await env.DB.prepare("SELECT * FROM orders WHERE status = 'pending' AND created < ? ORDER BY created LIMIT 25").bind(now - 40 * MINUTE).all(); // The payment page is closed after half an hour.
    for (const o of results) try { if (!(await settled(env, ctx, o))) await env.DB.prepare("UPDATE orders SET status = 'expired' WHERE id = ? AND status = 'pending'").bind(o.id).run(); } catch (err) { console.error(err); } // The provider is not there: next time.
    await env.DB.batch([
      env.DB.prepare("DELETE FROM orders WHERE status = 'expired' AND created < ?").bind(now - 30 * DAY),
      env.DB.prepare('DELETE FROM tries WHERE at < ?').bind(now - DAY),
      env.DB.prepare('DELETE FROM codes WHERE ends < ?').bind(now),
      env.DB.prepare('DELETE FROM sessions WHERE ends < ?').bind(now),
      env.DB.prepare('DELETE FROM outbox WHERE at < ?').bind(now - 30 * DAY), // Sent or not: there are personal details in it.
      env.DB.prepare('DELETE FROM parties WHERE created < ?').bind(now - 400 * DAY),
      env.DB.prepare('DELETE FROM versions WHERE n < (SELECT max(n) FROM versions) - 200'),
    ]);
  },
};
export { deliver };
