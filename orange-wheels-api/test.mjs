// node --test test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
import { serve } from './local.mjs'; import worker, { deliver } from './worker.js'; import { hmac } from './safe.js';
import { today, addDays, partyWords, mobile, partyTimes, branch } from '../orange-wheels/js/rules.js';

const tomorrow = addDays(today(), 1);
const client = (s, ip = '10.0.0.1') => {
  const jar = {};
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(s.url + path, { method, redirect: 'manual', headers: { origin: s.url, 'x-test-ip': ip, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) });
    for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) jar[k] = v; else delete jar[k]; }
    const text = await res.text(); let data = text; try { data = JSON.parse(text); } catch { /* a page */ }
    return { status: res.status, data, to: res.headers.get('location'), cookies: res.headers.getSetCookie() };
  };
  return { jar, get: (p, h) => call('GET', p, null, h), post: (p, b, h) => call('POST', p, b ?? {}, h) };
};
const wish = (more = {}) => ({ branch: 'reem-mall', day: tomorrow, part: 'afternoon', items: { 'play-2h': 2, 'baby-2h': 1, adult: 1 }, name: 'Aisha Khan', mobile: '050 123 4567', email: 'Aisha@Example.com', agreed: true, ...more });
const buy = async (c, s, more) => {
  const o = await c.post('/api/orders', wish(more)); assert.equal(o.status, 201, JSON.stringify(o.data));
  const page = await c.get(o.data.pay.replace(s.url, '')), pay = /id="pay" href="([^"]+)"/.exec(page.data)[1].replaceAll('&amp;', '&');
  const back = await c.get('/api/pay/test' + pay), pass = await c.get(back.to.replace(s.url, ''));
  return { id: o.data.id, token: pass.to.split('#')[1], total: o.data.total };
};
const desk = async (s, at = 'reem-mall', ip = '10.0.9.1') => { const c = client(s, ip); assert.equal((await c.post('/api/staff/login', { branch: at, pin: '2468' })).status, 200); return c; };
const box = async () => { const got = []; const srv = http.createServer(async (q, r) => { let t = ''; for await (const x of q) t += x; got.push({ text: t, sign: q.headers['x-signature'], ...JSON.parse(t) }); r.writeHead(srv.down ? 500 : 200); r.end(); }); await new Promise(k => srv.listen(0, k)); return { got, srv, url: `http://localhost:${srv.address().port}/` }; };
const soon = () => new Promise(k => setTimeout(k, 60));

test('a pass is bought, shown, scanned and used up', async t => {
  const inbox = await box(), s = await serve({ env: { NOTIFY_URL: inbox.url } }); t.after(() => { s.close(); inbox.srv.close(); });
  const c = client(s), p = await buy(c, s);
  assert.equal(p.total, 125 * 2 + 65 + 27);
  const seen = await c.post('/api/pass', { token: p.token });
  assert.equal(seen.data.status, 'paid'); assert.equal(seen.data.children, 2);
  assert.ok(!JSON.stringify(seen.data).includes('4567') && !JSON.stringify(seen.data).toLowerCase().includes('example.com'), 'a pass does not show the mobile number or the email');
  await soon();
  const told = inbox.got.find(m => m.kind === 'pass.paid'); assert.equal(told.email, 'aisha@example.com'); assert.equal(told.mobile, '+971501234567'); assert.ok(told.link.endsWith(p.token));
  assert.equal(told.sign, await hmac(s.env.SECRET, told.text, 'hex'));
  // It is for tomorrow: the desk is told so, and can let them in all the same.
  const d = await desk(s), look = await d.post('/api/staff/check', { code: `${s.url}/passes/my/#${p.token}` });
  assert.deepEqual(look.data.left, { children: 2, babies: 1, adults: 1 }); assert.equal(look.data.notes[0].kind, 'early');
  assert.equal((await d.post('/api/staff/admit', { code: p.token, children: 1 })).status, 409);
  assert.equal((await d.post('/api/staff/admit', { code: p.token, children: 1, babies: 1, anyway: true })).data.bands, 2);
  assert.deepEqual((await d.post('/api/staff/check', { code: p.id.toLowerCase() })).data.left, { children: 1, babies: 0, adults: 1 });
  assert.equal((await d.post('/api/staff/admit', { code: p.token, children: 2, anyway: true })).status, 409);
  assert.equal((await d.post('/api/staff/admit', { code: p.token, children: 1, adults: 1, anyway: true })).status, 200);
  assert.equal((await d.post('/api/staff/admit', { code: p.token, children: 1, anyway: true })).status, 409);
});

test('two desks scanning the same pass at once let nobody in twice', async t => {
  const s = await serve(); t.after(s.close);
  const p = await buy(client(s), s, { items: { 'play-2h': 1 } }), desks = await Promise.all([1, 2, 3, 4, 5, 6].map(i => desk(s, 'reem-mall', '10.1.0.' + i)));
  const all = await Promise.all(desks.map(d => d.post('/api/staff/admit', { code: p.token, children: 1, anyway: true })));
  assert.equal(all.filter(r => r.status === 200).length, 1);
});

test('nobody gets a pass without paying, or at another price', async t => {
  const s = await serve(); t.after(s.close); const c = client(s);
  const o = await c.post('/api/orders', { ...wish(), total: 1, price: 1, items: { 'play-2h': 1 } }); assert.equal(o.data.total, 125);
  assert.match((await c.get(`/api/pay/back?order=${o.data.id}`)).to, /#waiting$/);
  assert.equal((await c.get(`/api/pay/test?order=${o.data.id}&sign=x&paid=1`)).status, 404);
  const d = await desk(s); assert.match((await d.post('/api/staff/check', { code: o.data.id })).data.error, /not been paid/);
  for (const items of [{ 'play-2h': -1 }, { 'play-2h': 1.5 }, { 'play-2h': 99 }, { adult: 2 }, {}, { 'extra-hour': 1 }, { constructor: 1 }, null, { 'play-2h': '1; DROP' }]) assert.equal((await c.post('/api/orders', wish({ items }))).status, 422, JSON.stringify(items));
  for (const more of [{ day: addDays(today(), -1) }, { day: addDays(today(), 400) }, { day: '2027-02-30' }, { branch: 'global-village' }, { branch: 'nowhere' }, { part: 'night' }, { email: 'x' }, { mobile: '123' }, { agreed: false }, { name: '' }]) assert.equal((await c.post('/api/orders', wish(more))).status, 422, JSON.stringify(more));
});

test('forged and mangled passes are refused', async t => {
  const s = await serve(); t.after(s.close); const c = client(s), p = await buy(c, s), d = await desk(s);
  const forged = p.token.slice(0, -1) + (p.token.endsWith('A') ? 'B' : 'A');
  for (const token of [forged, p.id, p.id + '.', '', null, 'OW-00000000.' + 'A'.repeat(16), p.token + 'A']) assert.equal((await c.post('/api/pass', { token })).status, 404, String(token));
  for (const code of [forged, 'https://example.com/', 'hello', p.token + 'A']) assert.equal((await d.post('/api/staff/check', { code })).status, 404, code);
});

test('the desk is only for staff, and says when it is the wrong branch', async t => {
  const s = await serve(); t.after(s.close); const c = client(s), p = await buy(c, s);
  for (const path of ['check', 'admit']) assert.equal((await c.post('/api/staff/' + path, { code: p.token, children: 1, anyway: true })).status, 401);
  assert.equal((await c.post('/api/staff/login', { branch: 'reem-mall', pin: '0000' })).status, 401);
  assert.equal((await c.post('/api/staff/login', { branch: '__proto__', pin: '' })).status, 401);
  const other = await desk(s, 'jbr'); assert.ok((await other.post('/api/staff/check', { code: p.token })).data.notes.some(n => n.kind === 'branch'));
  const guess = client(s, '10.0.0.66'); let last; for (let i = 0; i < 12; i++) last = await guess.post('/api/staff/login', { branch: 'reem-mall', pin: String(i) }); assert.equal(last.status, 429);
  await other.post('/api/staff/logout'); assert.equal((await other.get('/api/staff/me')).status, 401);
});

test('signing in with a code', async t => {
  const inbox = await box(), s = await serve({ env: { NOTIFY_URL: inbox.url } }); t.after(() => { s.close(); inbox.srv.close(); });
  const c = client(s), p = await buy(c, s); assert.equal((await c.get('/api/passes')).status, 401);
  await c.post('/api/code', { email: ' AISHA@example.com ' }); await soon();
  const { code } = inbox.got.find(m => m.kind === 'code'); assert.match(code, /^\d{6}$/);
  assert.ok(!JSON.stringify(s.env.DB.db.prepare('SELECT * FROM outbox').all()).includes(code), 'the code is not kept once it is sent');
  for (let i = 0; i < 3; i++) assert.equal((await c.post('/api/login', { email: 'aisha@example.com', code: '000000' })).status, 401);
  const ok = await c.post('/api/login', { email: 'aisha@example.com', code: code.slice(0, 3) + ' ' + code.slice(3) }); assert.equal(ok.status, 200);
  assert.match(ok.cookies[0], /HttpOnly/); assert.match(ok.cookies[0], /SameSite=Lax/);
  const mine = await c.get('/api/passes'); assert.equal(mine.data.passes.length, 1); assert.equal(mine.data.passes[0].id, p.id);
  assert.equal((await client(s, '10.0.0.2').post('/api/login', { email: 'aisha@example.com', code })).status, 401, 'a code works once');
  await c.post('/api/logout'); assert.equal((await c.get('/api/passes')).status, 401);
  // Five guesses, then the code is dead, even the right one.
  await c.post('/api/code', { email: 'b@example.com' }); await soon(); const b = inbox.got.findLast(m => m.kind === 'code').code;
  await Promise.all([...Array(8)].map((_, i) => c.post('/api/login', { email: 'b@example.com', code: String(100000 + i) })));
  assert.equal((await c.post('/api/login', { email: 'b@example.com', code: b })).status, 401);
  let last; for (let i = 0; i < 7; i++) last = await c.post('/api/code', { email: 'victim@example.com' }); assert.equal(last.status, 429, 'nobody can flood an inbox');
});

test('a birthday request arrives, tidied, and is never called a booking', async t => {
  const inbox = await box(), s = await serve({ env: { NOTIFY_URL: inbox.url } }); t.after(() => { s.close(); inbox.srv.close(); });
  const c = client(s), day = addDays(today(), 20), time = partyTimes(branch('circle-mall'), day)[2].id;
  const p = { branch: 'circle-mall', day, time, child: 'Zayed <b>', age: 5, children: 16, adults: 2, pack: 'ultra', theme: 'space', extras: ['cake', 'hack'], note: 'One nut allergy\nThanks', name: 'Omar', mobile: '+971501234567', reply: 'call', language: 'ar', source: { utm_source: 'instagram', evil: 'x', landing: '<script>' } };
  const r = await c.post('/api/party', p); assert.equal(r.status, 201); assert.match(r.data.ref, /^OW-P-/); await soon();
  const m = inbox.got[0]; assert.equal(m.kind, 'party.asked'); assert.equal(m.child, 'Zayed b'); assert.deepEqual(m.extras, ['cake']); assert.deepEqual(Object.keys(m.source), ['utm_source', 'landing']); assert.ok(!/[<>]/.test(m.text));
  assert.match(m.words, /Space Odyssey/); assert.doesNotMatch(m.words, /booked|confirmed/i);
  assert.equal((await c.post('/api/party', { ...p, branch: 'help', time: 'afternoon' })).status, 201);
  for (const more of [{ day: addDays(today(), 1) }, { time: '03:00' }, { child: '' }, { age: 0 }, { children: 0 }, { children: 500 }, { pack: 'gold' }, { theme: '' }, { mobile: '' }]) assert.equal((await c.post('/api/party', { ...p, ...more })).status, 422, JSON.stringify(more));
  const before = inbox.got.length; await client(s, '10.0.0.9').post('/api/party', { ...p, website: 'spam.example' }); await soon(); assert.equal(inbox.got.length, before);
});

test('other websites, odd bodies and floods are turned away', async t => {
  const s = await serve(); t.after(s.close); const c = client(s);
  assert.equal((await c.post('/api/orders', wish(), { origin: 'https://evil.example' })).status, 403);
  assert.equal((await c.post('/api/orders', wish(), { 'content-type': 'text/plain' })).status, 415);
  for (const body of ['{', '[]', 'null', '"x"']) assert.equal((await c.post('/api/orders', body)).status, 400, body);
  assert.equal((await c.post('/api/orders', JSON.stringify({ x: 'y'.repeat(2e4) }))).status, 413);
  assert.equal((await c.get('/api/nothing')).status, 404); assert.equal((await c.get('/api/orders')).status, 404);
  let last; const flood = client(s, '10.0.0.77'); for (let i = 0; i < 122; i++) last = await flood.post('/api/orders', wish()); assert.equal(last.status, 429);
});

test('messages are kept until they are taken', async t => {
  const inbox = await box(), s = await serve({ env: { NOTIFY_URL: inbox.url } }); t.after(() => { s.close(); inbox.srv.close(); }); inbox.srv.down = true;
  await buy(client(s), s); await soon(); assert.equal(s.env.DB.db.prepare('SELECT count(*) n FROM outbox WHERE sent IS NULL').get().n, 1);
  inbox.srv.down = false; s.env.DB.db.exec('UPDATE outbox SET next = 0'); await Promise.all([deliver(s.env), deliver(s.env)]);
  assert.equal(s.env.DB.db.prepare('SELECT count(*) n FROM outbox WHERE sent IS NULL').get().n, 0); assert.equal(inbox.got.length, 2);
});

test('what was never paid is closed, and old things are forgotten', async t => {
  const s = await serve(); t.after(s.close); const c = client(s), o = await c.post('/api/orders', wish()), db = s.env.DB.db;
  db.exec(`UPDATE orders SET created = created - ${3 * 3600e3}`); await worker.scheduled({}, s.env, { waitUntil() {} }); assert.equal(db.prepare('SELECT status FROM orders WHERE id = ?').get(o.data.id).status, 'expired');
  db.exec(`UPDATE orders SET created = created - ${31 * 864e5}`); await worker.scheduled({}, s.env, { waitUntil() {} }); assert.equal(db.prepare('SELECT count(*) n FROM orders').get().n, 0);
});

test('Stripe: the right amount and the right signature, once', async t => {
  const real = globalThis.fetch, calls = []; let state = {};
  globalThis.fetch = async (url, o) => { if (!String(url).startsWith('https://api.stripe.com')) return real(url, o); calls.push([String(url), o]); return new Response(JSON.stringify(/sessions$/.test(url) ? { id: 'cs_1', url: 'https://checkout.stripe.com/c/1' } : { id: 'cs_1', ...state })); };
  const s = await serve({ env: { PAY: 'stripe', STRIPE_KEY: 'sk_x', STRIPE_HOOK: 'whsec_x' } }); t.after(() => { s.close(); globalThis.fetch = real; });
  const c = client(s), o = await c.post('/api/orders', wish({ items: { 'play-2h': 2 } })); assert.equal(o.data.pay, 'https://checkout.stripe.com/c/1');
  const sent = calls[0][1].body; assert.equal(sent.get('line_items[0][price_data][unit_amount]'), '12500'); assert.equal(sent.get('line_items[0][quantity]'), '2'); assert.equal(calls[0][1].headers['idempotency-key'], o.data.id);
  const good = { payment_status: 'paid', client_reference_id: o.data.id, currency: 'aed', amount_total: 25000, payment_intent: 'pi_1' }, status = () => s.env.DB.db.prepare('SELECT status FROM orders').get().status;
  const event = async (type, object, { at = Math.floor(Date.now() / 1000), key = 'whsec_x' } = {}) => { const text = JSON.stringify({ type, data: { object } }); return c.post('/api/pay/event', text, { origin: '', 'stripe-signature': `t=${at},v1=${await hmac(key, `${at}.${text}`, 'hex')}` }); };
  for (const bad of [{ payment_status: 'unpaid' }, { amount_total: 100 }, { currency: 'inr' }, { client_reference_id: 'OW-OTHER000' }]) { state = { ...good, ...bad }; assert.match((await c.get(`/api/pay/back?order=${o.data.id}`)).to, /waiting/); }
  assert.equal((await event('checkout.session.completed', good, { key: 'guess' })).status, 400); assert.equal((await event('checkout.session.completed', good, { at: 1 })).status, 400);
  assert.equal((await event('checkout.session.completed', { ...good, amount_total: 1 })).status, 200); assert.equal(status(), 'pending');
  await event('checkout.session.completed', good); assert.equal(status(), 'paid'); await event('checkout.session.completed', good);
  assert.equal(s.env.DB.db.prepare("SELECT count(*) n FROM outbox WHERE kind = 'pass.paid'").get().n, 1);
  await event('charge.refunded', { payment_intent: 'pi_1', refunded: false }); assert.equal(status(), 'paid'); await event('charge.refunded', { payment_intent: 'pi_1', refunded: true }); assert.equal(status(), 'refunded');
  const d = await desk(s); assert.match((await d.post('/api/staff/check', { code: o.data.id })).data.error, /refunded/);
});

test('without a payment provider nothing is sold, and birthdays still work', async t => {
  const s = await serve({ env: { PAY: '' } }); t.after(s.close); const c = client(s);
  assert.deepEqual((await c.get('/api/config')).data, { passes: false, test: false }); assert.equal((await c.post('/api/orders', wish())).status, 503);
  const none = await serve({ env: { SECRET: 'short' } }); t.after(none.close); assert.equal((await client(none).get('/api/config')).status, 500);
});

test('mobile numbers in every usual way of writing them', () => {
  for (const [a, b] of [['050 123 4567', '+971501234567'], ['00971-50-1234567', '+971501234567'], ['971501234567', '+971501234567'], ['٠٥٠١٢٣٤٥٦٧', '+971501234567'], ['+447700900123', '+447700900123'], ['04 123 4567', null], ['12345', null], ['+971 4 123 4567', null]]) assert.equal(mobile(a), b, a);
});
