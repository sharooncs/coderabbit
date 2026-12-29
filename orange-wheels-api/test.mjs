// node --test orange-wheels-api/test.mjs
// Everything here talks to the server the way browsers, desks, payment providers and strangers do.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http';
import { serve } from './local.mjs'; import worker from './worker.js'; import { hmac } from './safe.js';
import { today, addDays } from '../orange-wheels/js/hours.js'; import { mobile } from '../orange-wheels/js/ruleset.js'; import { CONTENT } from '../orange-wheels/admin/make/content.js';
import { checkContent } from '../orange-wheels/admin/make/check.js'; import { changes, apply } from '../orange-wheels/admin/make/changes.js';

const DAY = addDays(today(), 3), ANY = ['early ' + DAY, 'early ' + addDays(DAY, 1), 'branch jbr'], key = () => crypto.randomUUID();
async function start(t, env) {
  const s = await serve({ env }); t.after(() => s.close());
  const visitor = (ip = '10.0.0.1') => {
    const jar = {}; const call = async (method, path, body, headers = {}) => {
      const r = await fetch(s.url + '/api' + path, { method, redirect: 'manual', headers: { origin: s.url, 'x-test-ip': ip, ...(body !== undefined && { 'content-type': 'application/json' }), cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
      for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) jar[k] = v; else delete jar[k]; }
      const text = await r.text(); let data = {}; try { data = JSON.parse(text); } catch { data = { text }; } return { ...data, status: r.status, to: r.headers.get('location') };
    };
    return { jar, get: p => call('GET', p), post: (p, b = {}, h) => call('POST', p, b, h), call };
  };
  const cron = async () => { const waits = []; await worker.scheduled({}, s.env, { waitUntil: p => waits.push(p) }); await Promise.all(waits); };
  const sql = (q, ...a) => s.env.DB.db.prepare(q).all(...a), told = kind => sql('SELECT body FROM outbox WHERE kind = ?', kind).map(x => JSON.parse(x.body));
  return { ...s, visitor, cron, sql, told };
}
const wish = more => ({ branch: 'jbr', day: DAY, items: { 'play-2h': 2, adult: 1 }, ...more });
async function buy(s, v, more) { const o = await v.post('/orders', wish(more)); assert.equal(o.status, 201); const page = await v.get(o.pay.replace(s.url + '/api', '') + '&paid=1&email=Mum%40Example.com'); const back = await v.get(page.to.replace(s.url + '/api', '')); assert.equal(back.to, s.url + '/passes/my/#paid'); const p = await v.post('/pass/paid'); assert.equal(p.id, o.id); return { ...o, token: p.token }; }
const desk = async (s, at = 'jbr', ip = '10.0.1.1') => { const d = s.visitor(ip); assert.equal((await d.post('/staff/login', { branch: at, pin: '246810' })).status, 200); return d; };
const admin = async (s, who = 'sara') => { const a = s.visitor('10.0.2.1'), { nonce } = await a.post('/admin/start'); const r = await a.post('/admin/login', { token: await s.ms.sign(s.ms.claims(who, nonce)) }); return { ...a, r }; };

test('buying a pass, showing it, and coming in', async t => {
  const s = await start(t), v = s.visitor(), p = await buy(s, v); assert.equal(p.total, 277);
  const seen = await v.post('/pass', { token: p.token }); assert.equal(seen.status, 200); assert.equal(seen.name, 'Test'); assert.ok(!JSON.stringify(seen).includes('example.com'));
  assert.equal(s.told('pass.paid').length, 1); assert.equal(s.told('pass.paid')[0].email, 'mum@example.com');
  const d = await desk(s), c = await d.post('/staff/check', { code: `${s.url}/passes/my/#${p.token}`, at: 'jbr' }); assert.deepEqual(c.left, { children: 2, babies: 0, adults: 1 }); assert.equal(c.notes[0].kind, 'early'); assert.equal(c.tickets[0].name, 'Two hours');
  assert.equal((await d.post('/staff/admit', { code: p.id, at: 'jbr', children: 1, key: key() })).status, 409); // Not today: the desk has to say so.
  assert.equal((await d.post('/staff/admit', { code: p.id, at: 'jbr', children: 1, adults: 1, anyway: ANY, key: key() })).bands, 1);
  assert.equal((await d.post('/staff/admit', { code: p.id, at: 'jbr', children: 2, anyway: ANY, key: key() })).status, 409); assert.equal((await v.post('/pass', { token: p.token })).used.children, 1);
});
test('one press counts once, however often it is sent, and two desks cannot share a pass', async t => {
  const s = await start(t), p = await buy(s, s.visitor(), { items: { 'play-2h': 4 } }), d = await desk(s), k = key(), press = () => d.post('/staff/admit', { code: p.id, at: 'jbr', children: 2, anyway: ANY, key: k });
  assert.equal((await press()).bands, 2); assert.equal((await press()).bands, 2); assert.equal(s.sql('SELECT in_children AS n FROM orders')[0].n, 2); assert.equal(s.told('pass.used').length, 1);
  const six = await Promise.all(Array.from({ length: 6 }, (_, i) => desk(s, 'jbr', '10.0.3.' + i))), all = await Promise.all(six.map(x => x.post('/staff/admit', { code: p.id, at: 'jbr', children: 1, anyway: ANY, key: key() })));
  assert.equal(all.filter(r => r.status === 200).length, 2); assert.equal(s.sql('SELECT in_children AS n FROM orders')[0].n, 4);
  assert.equal((await d.post('/staff/admit', { code: p.id, at: 'jbr', children: 1, anyway: ANY })).status, 422);
});
test('codes as people type them, and what is not ours', async t => {
  const s = await start(t), p = await buy(s, s.visitor()), d = await desk(s), look = code => d.post('/staff/check', { code, at: 'jbr' }), bare = p.id.slice(3);
  for (const c of [p.id.toLowerCase(), ' ' + bare + ' ', bare.slice(0, 4) + ' ' + bare.slice(4), '0W-' + bare, p.id.replace(/0/g, 'O').replace(/1/g, 'l'), p.id + '.', `${s.url}/passes/my/#${p.token}`, `${s.url}/passes/my/#${p.token}`.toUpperCase()]) assert.equal((await look(c)).status, 200, c);
  for (const c of ['OW-12', bare.slice(0, 7), '']) assert.equal((await look(c)).status, 422, c);
  for (const c of ['https://example.com/menu', 'WIFI:S:Mall;T:WPA;P:12345678;;', 'OW-00000000', p.token.slice(0, -2) + 'xx']) assert.equal((await look(c)).status, 404, c);
});
test('prices and numbers from the browser are not believed', async t => {
  const s = await start(t), v = s.visitor(), no = async more => assert.equal((await v.post('/orders', wish(more))).status, 422, JSON.stringify(more));
  for (const items of [{ 'play-2h': -1 }, { 'play-2h': 1.5 }, { 'play-2h': 11 }, { 'play-2h': '2x' }, { 'play-2h': [2] }, { adult: 2 }, {}, { 'extra-hour': 1 }, { constructor: 1, 'play-2h': 1 }, { 'play-2h': NaN }]) await no({ items });
  await no({ branch: 'global-village' }); await no({ branch: 'nowhere' }); await no({ day: addDays(today(), -1) }); await no({ day: addDays(today(), 61) }); await no({ day: '2027-02-30' });
  assert.equal((await v.post('/orders', { ...wish(), total: 1, price: 1 })).total, 277);
});
test('made-up passes do not open', async t => {
  const s = await start(t), v = s.visitor(), p = await buy(s, v);
  for (const token of [p.id, p.token.slice(0, -1), p.token + 'x', p.id + '.AAAAAAAAAAAAAAAA', '', null, 5, {}]) assert.equal((await v.post('/pass', { token })).status, 404);
  const o = await v.post('/orders', wish()); assert.equal((await v.get('/pay/back?order=' + o.id)).to, `${s.url}/passes/#waiting-${o.id}`); assert.equal((await v.get('/pay/state?order=' + o.id)).paid, false); assert.equal((await v.get('/pay/test?order=' + o.id + '&sign=x&paid=1')).status, 404);
});
test('the desk: PINs, limits, and nobody can lock it out', async t => {
  const pins = { jbr: '246810', 'reem-mall': '135790', 'circle-mall': '12', 'al-mamsha': '123456' }, s = await start(t, { STAFF_PINS: JSON.stringify(pins) }), d = await desk(s);
  assert.equal((await s.visitor('1.1.1.1').post('/staff/login', { branch: 'circle-mall', pin: '12' })).status, 401); // Too short to count.
  assert.equal((await s.visitor('1.1.1.2').post('/staff/login', { branch: 'al-mamsha', pin: '123456' })).status, 401);
  for (let i = 0; i < 12; i++) assert.equal((await d.post('/staff/login', { branch: 'jbr', pin: '246810' })).status, 200); // The right one never counts.
  { const same = s.visitor('10.0.1.1'); for (let i = 0; i < 11; i++) await same.post('/staff/login', { branch: 'jbr', pin: '000000' }); assert.equal((await d.post('/staff/login', { branch: 'jbr', pin: '٢٤٦٨١٠' })).status, 200); } // A guest on the same Wi-Fi, and Arabic digits.
  { const many = s.visitor('4.4.4.4'), all = await Promise.all(Array.from({ length: 40 }, () => many.post('/staff/login', { branch: 'jbr', pin: '111119' }))); assert.equal(all.filter(x => x.status === 401).length, 10); }
  for (let ip = 0; ip < 9; ip++) { const x = s.visitor('2.2.2.' + ip); for (let i = 0; i < 10; i++) await x.post('/staff/login', { branch: 'jbr', pin: '000000' }); if (!ip) assert.equal((await x.post('/staff/login', { branch: 'jbr', pin: '246810' })).status, 429); }
  assert.equal((await s.visitor('3.3.3.3').post('/staff/login', { branch: 'jbr', pin: '246810' })).status, 429); assert.equal((await d.post('/staff/login', { branch: 'jbr', pin: '246810' })).status, 200); // This browser has been the desk before.
  assert.equal((await d.post('/staff/check', { code: 'OW-00000000', at: 'reem-mall' })).status, 401); // Another branch in another tab.
  s.env.STAFF_PINS = JSON.stringify({ ...pins, jbr: '999999' }); assert.equal((await d.get('/staff/me')).status, 401); // A new PIN closes the desks.
  assert.equal((await s.visitor().post('/staff/check', { code: 'x' })).status, 401);
});
test('my passes: a code by email, five tries, once', async t => {
  const s = await start(t), v = s.visitor(); await buy(s, v); const w = s.visitor('10.0.0.9');
  assert.equal((await w.post('/code', { email: ' MUM@example.com ' })).status, 200); const code = s.told('code')[0].code, bad = code === '000000' ? '111111' : '000000';
  assert.equal((await w.post('/code', { email: 'stranger@example.com' })).status, 200); assert.equal(s.told('code').length, 1); // No email to people without a pass.
  for (let i = 0; i < 4; i++) assert.equal((await w.post('/login', { email: 'mum@example.com', code: bad })).status, 401);
  assert.equal((await w.post('/login', { email: 'mum@example.com', code })).status, 200); assert.equal((await w.get('/passes')).passes.length, 1);
  assert.equal((await s.visitor('10.0.0.8').post('/login', { email: 'mum@example.com', code })).status, 401); assert.equal((await w.post('/logout')).status, 200); assert.equal((await w.get('/passes')).status, 401);
  await w.post('/code', { email: 'mum@example.com' }); for (let i = 0; i < 6; i++) await w.post('/login', { email: 'mum@example.com', code: bad }); assert.equal((await w.post('/login', { email: 'mum@example.com', code: s.told('code')[1].code })).status, 401);
});
test('a birthday request: little is needed, and a second try is the same one', async t => {
  const s = await start(t), v = s.visitor(), day = addDays(today(), 20), least = { branch: 'jbr', day, age: 5, children: 14, name: 'Omar', mobile: '050 123 4567', key: key() };
  const a = await v.post('/party', { ...least, source: { utm_source: 'instagram', ScCid: 'x', evil: 'y' } }), b = await v.post('/party', least); assert.equal(a.status, 201); assert.equal(b.ref, a.ref); assert.equal(s.sql('SELECT * FROM parties').length, 1);
  const told = s.told('party.asked')[0]; assert.deepEqual(told.source, { utm_source: 'instagram', ScCid: 'x' }); assert.equal(told.pack, 'help'); assert.match(told.words, /turning 5/); assert.equal(told.whatsapp, 'https://wa.me/971501234567');
  const no = async (more, field) => { const r = await v.post('/party', { ...least, key: key(), ...more }); assert.equal(r.status, 422); assert.ok(r.errors[field], field); };
  await no({ day: addDays(today(), 1) }, 'day'); await no({ day: addDays(today(), 400) }, 'day'); await no({ children: 0 }, 'children'); await no({ children: 61 }, 'children'); await no({ age: 13 }, 'age'); await no({ mobile: '04 123 4567' }, 'mobile'); await no({ name: ' ' }, 'name'); await no({ email: 'x@' }, 'email'); await no({ name: { a: 1 } }, 'name');
  await v.post('/party', { ...least, key: undefined, note: 'Only children < 5 years\nNo nuts', child: 'عبد الله' }); await v.post('/party', { ...least, key: undefined }); assert.equal(s.sql('SELECT * FROM parties').length, 3); assert.equal(JSON.parse(s.sql('SELECT body FROM parties')[1].body).note, 'Only children < 5 years\nNo nuts');
  assert.equal((await v.post('/party', { ...least, key: key(), website: 'x' })).ref, 'OW-P-00000000'); assert.equal(s.sql('SELECT * FROM parties').length, 3);
});
test('only our own pages, only sensible sizes', async t => {
  const s = await start(t), v = s.visitor();
  assert.equal((await v.post('/party', {}, { origin: 'https://evil.example' })).status, 403); assert.equal((await v.call('POST', '/party', 'a=1', { 'content-type': 'text/plain' })).status, 415); assert.equal((await v.call('POST', '/party', '{', {})).status, 400); assert.equal((await v.post('/party', { note: 'x'.repeat(20000) })).status, 413);
  for (let i = 0; i < 40; i++) await v.post('/party', {}); assert.equal((await v.post('/party', {})).status, 429); assert.equal((await v.get('/nothing')).status, 404);
});
test('news to the other systems is signed, tried again, and not kept for ever', async t => {
  const got = []; let fail = true; const srv = http.createServer(async (q, r) => { const c = []; for await (const x of q) c.push(x); got.push([q.headers['x-signature'], Buffer.concat(c).toString()]); r.writeHead(fail ? 500 : 200); r.end(); }); await new Promise(ok => srv.listen(0, ok)); t.after(() => srv.close());
  const s = await start(t, { NOTIFY_URL: `http://localhost:${srv.address().port}`, NOTIFY_SECRET: 'shh' }); await buy(s, s.visitor()); await new Promise(r => setTimeout(r, 60)); assert.ok(got.length >= 1); fail = false; s.env.DB.db.exec('UPDATE outbox SET next = 0'); await s.cron();
  const last = got.at(-1); assert.equal(last[0], await hmac('shh', last[1], 'hex')); assert.equal(s.sql('SELECT * FROM outbox WHERE sent IS NULL').length, 0);
  s.env.DB.db.exec('UPDATE outbox SET at = 0, sent = NULL'); await s.cron(); assert.equal(s.sql('SELECT * FROM outbox').length, 0);
});
test('Stripe: the money decides, whatever arrives first', async t => {
  const real = globalThis.fetch, paid = {}; let down = false;
  const s = await start(t, { PAY: 'stripe', STRIPE_KEY: 'sk_x', STRIPE_HOOK: 'whsec_x' }); t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (url, o = {}) => { if (!String(url).startsWith('https://api.stripe.com')) return real(url, o); if (down) throw new Error('away'); const id = String(url).split('sessions/')[1]; if (!id) { const f = o.body; const x = { id: 'cs_' + f.get('client_reference_id'), url: 'https://pay.example/x', client_reference_id: f.get('client_reference_id'), currency: 'aed', amount_total: [0, 1, 2].reduce((n, i) => n + Number(f.get(`line_items[${i}][quantity]`) ?? 0) * Number(f.get(`line_items[${i}][price_data][unit_amount]`) ?? 0), 0), payment_status: 'unpaid', payment_intent: 'pi_' + f.get('client_reference_id') }; paid[x.id] = x; return Response.json(x); } return Response.json(paid[id]); };
  s.env.DB.db.exec(`INSERT INTO versions VALUES (1, 0, 'x', '${JSON.stringify({ ...CONTENT, PASSES: { ...CONTENT.PASSES, on: true } }).replace(/'/g, "''")}', '[]')`);
  const v = s.visitor(), order = async () => { const o = await v.post('/orders', wish()); assert.equal(o.status, 201); return o; }, settle = (o, more) => Object.assign(paid['cs_' + o.id], { payment_status: 'paid', customer_details: { name: 'Aisha Noor', email: 'Aisha@example.com', phone: '+971501234567' }, ...more }), status = o => s.sql('SELECT * FROM orders WHERE id = ?', o.id)[0];
  const event = async (type, object, secret = 'whsec_x', at = Math.floor(Date.now() / 1000)) => { const text = JSON.stringify({ type, data: { object } }); return v.post('/pay/event', text, { 'stripe-signature': `t=${at},v1=${await hmac(secret, `${at}.${text}`, 'hex')}` }); };
  const a = await order(); settle(a); assert.equal((await event('checkout.session.completed', paid['cs_' + a.id], 'wrong')).status, 400); assert.equal((await event('checkout.session.completed', paid['cs_' + a.id], 'whsec_x', 1000)).status, 400); assert.equal(status(a).status, 'pending');
  await event('checkout.session.completed', paid['cs_' + a.id]); await event('checkout.session.completed', paid['cs_' + a.id]); await v.get('/pay/back?order=' + a.id); assert.equal(status(a).status, 'paid'); assert.equal(status(a).email, 'aisha@example.com'); assert.equal(s.told('pass.paid').length, 1);
  // The message never comes and nobody comes back: we ask before giving up.
  const b = await order(); settle(b); s.env.DB.db.prepare('UPDATE orders SET created = ? WHERE id = ?').run(Date.now() - 3 * 36e5, b.id); down = true; await s.cron(); assert.equal(status(b).status, 'pending'); down = false; await s.cron(); assert.equal(status(b).status, 'paid');
  const c = await order(); s.env.DB.db.prepare('UPDATE orders SET created = ? WHERE id = ?').run(Date.now() - 3 * 36e5, c.id); await s.cron(); assert.equal(status(c).status, 'expired'); settle(c); await event('checkout.session.completed', paid['cs_' + c.id]); assert.equal(status(c).status, 'paid'); // Late, but paid.
  // Paid back before we heard of the payment: it never becomes good.
  const e = await order(); settle(e); await event('charge.refunded', { metadata: { order: e.id }, amount_refunded: 27700, refunded: true }); await event('checkout.session.completed', paid['cs_' + e.id]); assert.equal(status(e).status, 'refunded');
  // A part of it: still good, and the desk is told.
  await event('charge.refunded', { metadata: { order: a.id }, amount_refunded: 12500, refunded: false }); const d = await desk(s), look = await d.post('/staff/check', { code: a.id, at: 'jbr' }); assert.ok(look.notes.some(n => n.kind === 'back' && n.back === 125)); assert.equal(s.told('pass.refunded').at(-1).back, 125);
  const f = await order(); settle(f, { amount_total: 100 }); await v.get('/pay/back?order=' + f.id); assert.equal(status(f).status, 'pending'); assert.equal(s.told('pay.odd').length, 1);
  const g = await order(); down = true; assert.equal((await v.get('/pay/back?order=' + g.id)).to, `${s.url}/passes/#waiting-${g.id}`); assert.equal((await v.post('/orders', wish())).status, 500); down = false;
});
test('without a provider nothing is sold, and pretend payments never run on the real website', async t => {
  const s = await start(t, { PAY: '' }), v = s.visitor(); assert.equal((await v.get('/config')).passes, false); assert.equal((await v.post('/orders', wish())).status, 503);
  const r = await start(t, { SITE: 'https://orangewheels.com' }); assert.equal((await fetch(`http://localhost:${new URL(r.ms.url).port}/x`)).status, 404); const res = await worker.fetch(new Request('https://orangewheels.com/api/config'), r.env, { waitUntil() {} }); assert.equal(res.status, 500);
  const w = await worker.fetch(new Request('https://orangewheels.com/api/config'), { ...r.env, PAY: '', SECRET: 'short' }, { waitUntil() {} }); assert.equal(w.status, 500);
});
test('signing in with Microsoft: only the right people, with a fresh and real proof', async t => {
  const s = await start(t); assert.deepEqual((await admin(s)).r.roles, ['Website', 'Bookings']); assert.equal((await admin(s, 'guest')).r.status, 403);
  const tryIt = async (change, head) => { const a = s.visitor(), { nonce } = await a.post('/admin/start'), c = { ...s.ms.claims('sara', nonce), ...change }; return (await a.post('/admin/login', { token: await s.ms.sign(c, head) })).status; };
  assert.equal(await tryIt({}), 200); for (const c of [{ aud: 'other' }, { tid: 'other' }, { iss: 'https://evil.example/v2.0' }, { exp: 1 }, { nonce: 'other' }, { nbf: Date.now() }]) assert.equal(await tryIt(c), 401, JSON.stringify(c)); assert.equal(await tryIt({}, { kid: 'k9' }), 401); assert.equal(await tryIt({}, { alg: 'none' }), 401); assert.equal(await tryIt({}, { alg: 'HS256' }), 401);
  const a = s.visitor(), { nonce } = await a.post('/admin/start'), good = await s.ms.sign(s.ms.claims('sara', nonce)), [h, b, g] = good.split('.'); const forged = btoa(JSON.stringify({ ...s.ms.claims('guest', nonce), roles: ['Website'] })).replace(/=+$/, ''); assert.equal((await a.post('/admin/login', { token: `${h}.${forged}.${g}` })).status, 401); assert.equal((await a.post('/admin/login', { token: `${h}.${b}.` })).status, 401); assert.equal((await a.post('/admin/login', { token: 5 })).status, 401);
  assert.equal((await a.post('/admin/login', { token: good })).status, 200); assert.equal((await s.visitor().post('/admin/login', { token: good })).status, 401); // Of no use to anybody else.
});
test('who may do what in the control room', async t => {
  const s = await start(t), stranger = s.visitor(), omar = await admin(s, 'omar'), mina = await admin(s, 'mina');
  for (const p of ['me', 'today', 'content', 'history', 'parties', 'passes']) assert.equal((await stranger.get('/admin/' + p)).status, 401, p); for (const p of ['publish', 'restore', 'picture', 'party', 'pass', 'checked']) assert.equal((await stranger.post('/admin/' + p)).status, 401, p);
  for (const p of ['content', 'history']) assert.equal((await omar.get('/admin/' + p)).status, 403); for (const p of ['publish', 'restore', 'picture']) assert.equal((await omar.post('/admin/' + p)).status, 403); assert.equal((await omar.post('/admin/checked', { ref: 'prices' })).status, 403); assert.equal((await mina.post('/admin/checked', { ref: 'odd-OW-1' })).status, 403); for (const p of ['parties', 'passes']) assert.equal((await mina.get('/admin/' + p)).status, 403); for (const p of ['party', 'pass']) assert.equal((await mina.post('/admin/' + p)).status, 403);
  await s.visitor().post('/party', { branch: 'jbr', day: addDays(today(), 9), age: 5, children: 14, name: 'Omar', mobile: '0501234567' }); assert.deepEqual((await mina.get('/admin/today')).waiting, []); assert.equal((await omar.get('/admin/today')).waiting.length, 1); assert.equal((await omar.post('/admin/logout')).status, 200); assert.equal((await omar.get('/admin/me')).status, 401);
});
test('publishing changes the pages, the shop and the price together, and can be undone', async t => {
  const s = await start(t), a = await admin(s), { n, content } = await a.get('/admin/content'), page = async p => (await fetch(s.url + p)).text(); content.PLAY[0].price = 130; content.WORDS['prices-title'] = 'A <b>day</b> out'; assert.equal((await a.post('/admin/publish', { n, content })).status, 422); content.WORDS['prices-title'] = 'A day out & more'; content.BRANCHES[10].special = { [DAY]: 'closed' };
  const r = await a.post('/admin/publish', { n, content }); assert.equal(r.status, 200); assert.equal(r.changes.length, 3); assert.match(await page('/prices/'), /AED&nbsp;130/); assert.match(await page('/prices/'), /A day out &amp; more/); assert.match(await page('/live/data.js'), /"price":130/); assert.match(await page('/'), /AED&nbsp;130/); assert.match(await page('/llms.txt'), /two hours AED 130/);
  assert.equal((await s.visitor().post('/orders', wish())).errors.day, 'JBR is closed that day. Choose another day.'); assert.equal((await s.visitor().post('/orders', wish({ branch: 'reem-mall' }))).total, 287);
  assert.equal((await a.post('/admin/publish', { n, content })).status, 409); assert.equal((await a.post('/admin/publish', { n: 1, content })).status, 422); assert.equal((await a.post('/admin/restore', { n: 0 })).status, 200); assert.doesNotMatch(await page('/prices/'), /AED&nbsp;130/); assert.equal((await a.get('/admin/history')).versions.length, 2);
  const both = await Promise.all([1, 2].map(async i => { const c = structuredClone(content); c.PLAY[1].price = 200 + i; return a.post('/admin/publish', { n: 2, content: c }); })); assert.deepEqual(both.map(x => x.status).sort(), [200, 409]);
});
test('what a content may look like', () => {
  const was = CONTENT, ok = f => { const c = structuredClone(CONTENT); f(c); return checkContent(c, was).errors; }, bad = (f, path) => assert.ok(ok(f)[path], path); assert.deepEqual(ok(() => {}), {}); assert.deepEqual(JSON.parse(JSON.stringify(checkContent(CONTENT, was).clean.BRANCHES)), CONTENT.BRANCHES);
  bad(c => { c.PLAY[0].price = 0; }, 'PLAY/play-2h'); bad(c => { c.PLAY[0].price = '1e9'; }, 'PLAY/play-2h'); bad(c => { c.PLAY.pop(); }, 'PLAY'); bad(c => { c.BRANCHES[0].hours = '9-8'; }, 'BRANCHES/al-raha-mall'); bad(c => { c.BRANCHES[0].special = { '2027-02-30': 'closed' }; }, 'BRANCHES/al-raha-mall'); bad(c => { c.BRANCHES[0].map = 'javascript:alert(1)'; }, 'BRANCHES/al-raha-mall'); bad(c => { c.EVENTS[0].to = '2020-01-01'; }, 'EVENTS/winter-camp'); bad(c => { c.FAQ[0].a = '<script>'; }, 'FAQ/price'); bad(c => { c.TAGS.gtm = "x');alert(1)//"; }, 'TAGS/gtm'); bad(c => { c.NOTICE = { text: 'Hi' }; }, 'NOTICE'); bad(c => { c.FAQ[1].id = 'price'; }, 'FAQ/price'); assert.ok(Object.keys(checkContent(null, was).errors).length); assert.equal(checkContent({ ...CONTENT, SITE: { url: 'https://evil.example' } }, was).clean.SITE.url, 'https://orangewheels.com');
});
test('two people at once: both keep their changes', () => {
  const base = CONTENT, a = structuredClone(base), b = structuredClone(base); a.PLAY[0].price = 130; a.EVENTS.push({ ...a.EVENTS[0], id: 'new-one' }); b.PLAY[1].price = 220; b.BRANCHES[2].hours = b.BRANCHES[0].hours; b.FAQ.splice(3, 1); b.FAQ.reverse(); const c = apply(b, changes(base, a)); assert.equal(c.PLAY[0].price, 130); assert.equal(c.PLAY[1].price, 220); assert.equal(c.EVENTS.at(-1).id, 'new-one'); assert.equal(c.FAQ.length, base.FAQ.length - 1); assert.deepEqual(changes(b, c).length, 2);
});
test('parties and passes in the control room', async t => {
  const s = await start(t), a = await admin(s), v = s.visitor(); const { ref } = await v.post('/party', { branch: 'help', day: addDays(today(), 9), age: 5, children: 14, name: 'Omar', mobile: '0501234567', note: 'Nuts' });
  const move = more => a.post('/admin/party', { ref, ...more }); assert.equal((await move({ status: 'talking', staff: 'Called', branch: 'jbr' })).staff, 'Called'); await move({ status: 'new' }); await move({ status: 'talking' }); assert.equal((await a.get('/admin/today')).team[0].points, 20); const p = (await a.get('/admin/parties')).parties[0]; assert.equal(p.note, 'Nuts'); assert.equal(p.branch, 'jbr'); assert.equal((await a.post('/admin/party', { ref: 'x' })).status, 404);
  const o = await buy(s, v); assert.equal((await a.get('/admin/passes?find=mum@')).passes.length, 1); assert.equal((await a.get("/admin/passes?find=%25'")).passes.length, 0); assert.equal((await a.get('/admin/passes?day=' + DAY)).passes[0].email, 'mum@example.com'); assert.equal((await a.post('/admin/pass', { id: o.id, day: addDays(DAY, 1), branch: 'reem-mall' })).status, 200); assert.equal((await v.post('/pass', { token: o.token })).branch, 'reem-mall'); assert.equal((await a.post('/admin/pass', { id: o.id, day: addDays(today(), -1), branch: 'jbr' })).status, 422); assert.equal((await a.post('/admin/pass', { id: o.id, day: DAY, branch: 'global-village' })).status, 422);
  const d = await desk(s, 'reem-mall'); await d.post('/staff/admit', { code: o.id, at: 'reem-mall', children: 1, anyway: ANY, key: key() }); assert.equal((await a.post('/admin/pass', { id: o.id, day: DAY, branch: 'jbr' })).status, 409);
});
test('pages: addresses, caching, security, and up without a database', async t => {
  const s = await start(t), get = (p, o) => fetch(s.url + p, { redirect: 'manual', ...o }), r = await get('/prices/'); assert.equal(r.status, 200); assert.match(r.headers.get('content-security-policy'), /default-src 'self'/); assert.equal((await get('/prices/', { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304); assert.equal((await get('/prices?x=1')).headers.get('location'), '/prices/?x=1'); assert.equal((await get('/parties-events')).headers.get('location'), '/birthdays/'); assert.equal((await get('/faq/')).headers.get('location'), '/questions/'); assert.equal((await get('/Privacy-Policy?gclid=1')).headers.get('location'), '/privacy/?gclid=1'); assert.equal((await get('/nope/x')).status, 404); assert.match(await (await get('/nope/x')).text(), /rolled away/); assert.equal((await get('/README.md')).status, 404); assert.equal((await get('/live/nothing-here.webp')).status, 404); assert.equal((await get('/passes/my/')).headers.get('x-robots-tag'), 'noindex');
  s.env.DB.prepare = () => { throw new Error('no database'); }; const quiet = console.error; console.error = () => {}; await new Promise(ok => setTimeout(ok, 5)); const now = Date.now; Date.now = () => now() + 6e4; assert.equal((await get('/prices/')).status, 200); assert.equal((await get('/')).status, 200); Date.now = now; console.error = quiet;
});
test('pictures: only WebP, only small enough', async t => {
  const s = await start(t), a = await admin(s), webp = Buffer.concat([Buffer.from('RIFF\0\0\0\0WEBPVP8 '), Buffer.alloc(300, 7)]).toString('base64'); const { src } = await a.post('/admin/picture', { big: webp, small: webp }); assert.match(src, /^live\/\w+$/); const r = await fetch(`${s.url}/${src}.webp`); assert.equal(r.headers.get('content-type'), 'image/webp'); assert.equal((await r.arrayBuffer()).byteLength, 316);
  for (const big of ['', 'x', Buffer.from('<svg onload=alert(1)>').toString('base64'), 'A'.repeat(1.7e6), null]) assert.ok([413, 422].includes((await a.post('/admin/picture', { big, small: webp })).status)); const { n, content } = await a.get('/admin/content'); content.PICTURES.town = { src: 'live/doesnotexist', alt: 'x' }; assert.equal((await a.post('/admin/publish', { n, content })).status, 422); content.PICTURES.town.src = src; assert.equal((await a.post('/admin/publish', { n, content })).status, 200); assert.ok((await (await fetch(s.url + '/prices/')).text()).includes(src + '.webp'));
});
test('what three attackers and an office found out', async t => {
  const s = await start(t), a = await admin(s), v = s.visitor(), ask = more => v.post('/party', { branch: 'jbr', day: addDays(today(), 9), age: 5, children: 14, name: 'Omar', mobile: '0501234567', key: 'the-same-key', ...more });
  const one = await ask({ child: 'Ali\ud83d' }), two = await ask({ child: 'Ali\ud83d' }), three = await ask({ child: 'Ali', children: 20 }); assert.equal(one.ref, two.ref); assert.notEqual(one.ref, three.ref); // A changed request is another one.
  const board = await a.get('/admin/parties'); assert.equal(board.parties.length, 2); for (const p of board.parties) encodeURIComponent(p.child); assert.equal((await ask({ key: undefined, child: 'https://evil.example/pay' })).status, 201); assert.equal((await a.get('/admin/parties')).parties[0].child, ''); assert.equal((await ask({ key: undefined, name: 'www.evil.example' })).status, 422);
  const card = board.parties[0], move = more => a.post('/admin/party', { ref: card.ref, ...more }); await move({ status: 'booked', staff: 'Egg allergy', seen: card.changed ?? 0 }); const late = await move({ status: 'talking', staff: 'x', seen: card.changed ?? 0 }); assert.equal(late.status, 409); assert.equal(late.party.staff, 'Egg allergy'); assert.equal((await move({ day: '2026-01-20' })).status, 422); assert.equal((await move({ day: '0002-01-20' })).status, 422);
  // A content that cannot be made is not published, and the website stays as it is.
  const { n, content } = await a.get('/admin/content'), pub = f => { const c = structuredClone(content); f(c); return a.post('/admin/publish', { n, content: c }); }; for (const t of ['See {constructor}', 'It is {play-2}']) { const r = await pub(c => { c.FAQ[0].a = t; }); assert.equal(r.status, 422); assert.match(r.errors[`FAQ/${content.FAQ[0].id}`], /no price called/); } assert.equal((await pub(c => { c.BRANCHES[0].special = { '2027-01-05': ['9-21'] }; })).status, 422);
  // Two people add a special day to the same branch: both stay. A new question keeps its place at the top.
  { const b = structuredClone(content), c = structuredClone(content), d = structuredClone(content); b.BRANCHES[0].special = { '2027-01-05': 'closed' }; c.BRANCHES[0].special = { '2027-01-06': 'closed' }; assert.deepEqual(apply(b, changes(content, c)).BRANCHES[0].special, { '2027-01-05': 'closed', '2027-01-06': 'closed' }); d.FAQ.unshift({ id: 'new-one', about: 'visit', q: 'A?', a: 'B' }); [d.FAQ[2], d.FAQ[3]] = [d.FAQ[3], d.FAQ[2]]; assert.deepEqual(apply(content, changes(content, d)).FAQ.map(f => f.id), d.FAQ.map(f => f.id)); }
  // Moving a pass to where it is, twice: nothing happens. Searching as people do.
  const o = await buy(s, v); assert.equal((await a.post('/admin/pass', { id: o.id, day: DAY, branch: 'jbr' })).status, 422); s.env.DB.db.prepare('UPDATE orders SET name = ?, find = ? WHERE id = ?').run('Élodie Анна', 'elodie анна mum@example.com +971501234567', o.id); for (const f of ['Élodie', 'elodie', 'АННА', '00971 50 123 4567', '٠٥٠١٢٣٤٥٦٧', o.id.replace('-', ' ').toLowerCase(), `${s.url}/passes/my/#${o.token}`]) assert.equal((await a.get('/admin/passes?find=' + encodeURIComponent(f))).passes.length, 1, f);
  // A trial pass is worth nothing once real payments are on. Only the browser that bought it gets it without signing in.
  assert.equal((await s.visitor('9.9.9.9').post('/pass/paid')).status, 404); const d = await desk(s); s.env.PAY = 'stripe'; assert.equal((await d.post('/staff/check', { code: o.id, at: 'jbr' })).status, 409); s.env.PAY = 'test';
  const x = s.visitor(), { nonce } = await x.post('/admin/start'), proof = await s.ms.sign(s.ms.claims('sara', nonce)); assert.equal((await x.post('/admin/login', { token: proof })).status, 200); const y = s.visitor(); y.jar.ow_nonce = nonce; assert.equal((await y.post('/admin/login', { token: proof })).status, 401);
});
test('Arabic: the pages, the way through paying, and texts that are out of date', async t => {
  const s = await start(t), page = async p => { const r = await fetch(s.url + p); return { status: r.status, text: await r.text() }; }, en = await page('/prices/'), ar = await page('/ar/prices/'); assert.equal(ar.status, 200); assert.match(ar.text, /<html lang="ar" dir="rtl">/); assert.match(ar.text, /125&nbsp;درهم/); for (const x of [en, ar]) for (const l of ['en" href="https://orangewheels.com/prices/', 'ar" href="https://orangewheels.com/ar/prices/']) assert.ok(x.text.includes('hreflang="' + l)); assert.match((await page('/sitemap.xml')).text, /<loc>https:\/\/orangewheels\.com\/ar\/prices\/<\/loc>/); assert.equal((await page('/ar/nothing/')).status, 404); assert.equal((await page('/ar/')).status, 200); assert.equal((await fetch(s.url + '/ar/passes/my/')).headers.get('x-robots-tag'), 'noindex');
  // Bought in Arabic: back to the Arabic pass, and the message says so.
  const v = s.visitor(), o = await v.post('/orders', { branch: 'jbr', day: DAY, items: { 'play-2h': 1 }, lang: 'ar' }), pay = await v.get(o.pay.replace(s.url + '/api', '') + '&paid=1&email=mum%40example.com'), back = await v.get(pay.to.replace(s.url + '/api', '')); assert.equal(back.to, s.url + '/ar/passes/my/#paid'); const said = JSON.parse(s.env.DB.db.prepare("SELECT body FROM outbox WHERE kind = 'pass.paid'").get().body); assert.equal(said.language, 'ar'); assert.match(said.link, /\/ar\/passes\/my\/#OW-/); assert.equal(said.branchName, 'جي بي آر'); assert.equal((await v.post('/orders', { branch: 'jbr', day: DAY, items: { 'play-2h': 1 }, lang: '../x' })).status, 201);
  // Written in the control room. An English text that changes leaves a note at its Arabic one.
  const a = await admin(s), one = await a.get('/admin/content'); assert.deepEqual(one.content.STALE, {}); one.content.AR['FAQ/book/q'] = 'هل الحجز ضروري؟'; one.content.AR['FAQ/gone/q'] = 'x'; one.content.AR['SITE/phone'] = 'x'; one.content.FAQ.find(f => f.id === 'ages').a = 'Up to nine.'; const two = await a.post('/admin/publish', { n: one.n, content: one.content }); assert.equal(two.status, 200); assert.equal(two.content.AR['FAQ/gone/q'], undefined); assert.equal(two.content.AR['SITE/phone'], undefined); assert.deepEqual(Object.keys(two.content.STALE), ['FAQ/ages/a']); assert.match((await page('/ar/questions/')).text, /هل الحجز ضروري/); assert.match((await page('/questions/')).text, /Do I need to book/);
  two.content.AR['FAQ/ages/a'] = 'حتى تسع سنوات.'; const three = await a.post('/admin/publish', { n: two.n, content: two.content }); assert.deepEqual(three.content.STALE, {}); three.content.AR['FAQ/ages/a'] = '<b>x</b>'; assert.equal((await a.post('/admin/publish', { n: three.n, content: three.content })).status, 422); await a.post('/admin/checked', { ref: 'ar:FAQ/ages/a' }); assert.ok((await a.get('/admin/content')).right['FAQ/ages/a'] > 0);
});
test('mobile numbers, as people in the UAE write them', () => {
  for (const n of ['050 123 4567', '0501234567', '00971501234567', '+971 (0)50 123 4567', '971501234567', '٠٥٠١٢٣٤٥٦٧', '۰۵۰۱۲۳۴۵۶۷', '050–123–4567', '050/1234567', '\u202a+971 50 123 4567\u202c', '971 050 123 4567', '501234567']) assert.equal(mobile(n), '+971501234567', n);
  for (const n of ['04 123 4567', '050 123 456', '050 123 45678', 'abc', '', null, '+9714123456']) assert.equal(mobile(n), null, String(n)); assert.equal(mobile('+44 (0)7700 900123'), '+447700900123'); assert.equal(mobile('0044 7700 900123'), '+447700900123'); assert.equal(mobile('+44 07700 900123'), '+447700900123'); assert.equal(mobile('+966 050 123 4567'), '+966501234567'); assert.equal(mobile('+39 06 1234 5678'), '+390612345678');
});
