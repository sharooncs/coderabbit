// The control room: who may come in, publishing the website, the birthday requests and the passes. Everybody signs in with
// their Microsoft account. Who may do what is decided in Microsoft 365: "Website" changes the website, "Bookings" sees the
// requests and the passes, with the names and numbers of parents.
import { checkContent } from '../orange-wheels/admin/make/check.js';
import { changes, say } from '../orange-wheels/admin/make/changes.js';
import { CONTENT } from '../orange-wheels/admin/make/content.js';
import { today, addDays, real } from '../orange-wheels/js/hours.js';
import { line } from '../orange-wheels/js/ruleset.js';
import { same, secret, hmac } from './safe.js';
import { HOUR, DAY, MINUTE, refuse, reply, read, visitor, limit, session, known, leave, bake, cookie, tell } from './common.js';
import { live } from './live.js';

export const ROLES = ['Website', 'Bookings'];
const issuer = env => (env.MS_LOGIN || 'https://login.microsoftonline.com').replace(/\/$/, '');
const part = t => JSON.parse(new TextDecoder().decode(raw(t))), raw = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let keys = { at: 0, of: '', list: [] };
async function keyOf(env, kid) { // Microsoft's public keys. They change now and then.
  const of = `${issuer(env)}/${env.MS_TENANT}`;
  if (keys.of !== of || Date.now() - keys.at > DAY || (!keys.list.some(k => k.kid === kid) && Date.now() - keys.at > MINUTE)) {
    const res = await fetch(`${of}/discovery/v2.0/keys`, { signal: AbortSignal.timeout(10e3) });
    if (!res.ok) throw new Error('Microsoft keys: ' + res.status);
    keys = { at: Date.now(), of, list: (await res.json()).keys };
  }
  return keys.list.find(k => k.kid === kid && k.kty === 'RSA');
}
// Reads the proof that Microsoft gave somebody, and checks that it is real, meant for us, new, and from this visit.
export async function proven(env, token, nonce) {
  const no = why => { console.warn('Sign-in refused: ' + why); refuse(401, 'Microsoft could not confirm who you are. Please try again.'); };
  let head, says; const parts = String(token ?? '').split('.');
  try { head = part(parts[0]); says = part(parts[1]); } catch { no('not readable'); }
  if (parts.length !== 3 || head.alg !== 'RS256') no('wrong kind');
  const jwk = await keyOf(env, head.kid) ?? no('unknown key');
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, raw(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1])))) no('signature');
  const now = Date.now() / 1000;
  if (says.aud !== env.MS_CLIENT) no('for another website');
  if (says.tid !== env.MS_TENANT || says.iss !== `${issuer(env)}/${env.MS_TENANT}/v2.0`) no('from another company');
  if (!(says.exp > now - 60) || !(says.nbf < now + 300)) no('too old');
  if (!nonce || !same(says.nonce, nonce)) no('from another visit');
  return says;
}

const POINTS = { answered: 20, booked: 30, published: 15, checked: 10, pass: 5 };
const deed = (env, me, kind, ref) => env.DB.prepare('INSERT INTO deeds (at, who, name, kind, ref, points) VALUES (?, ?, ?, ?, ?, ?)').bind(Date.now(), me.id, me.name, kind, String(ref).slice(0, 80), POINTS[kind] ?? 5).run();
async function me(request, env, role) {
  const s = (await known(request, env, 'admin')) ?? refuse(401, 'Please sign in.'), who = JSON.parse(s.who);
  if (role && !who.roles.includes(role)) refuse(403, `Your account may not do this. Ask for the role "${role}".`);
  return who;
}
const STATUS = ['new', 'talking', 'booked', 'done', 'lost'];
const party = p => ({ ref: p.id, at: p.created, status: p.status, staff: p.note, who: p.who, changed: p.changed, ...JSON.parse(p.body), branch: p.branch, day: p.day });
async function publish(env, who, base, content, why) {
  const now = await live(env);
  if (base !== now.n) refuse(409, 'Somebody else has published in the meantime.', { n: now.n, content: now.content });
  const { errors, clean } = checkContent(content, { ...CONTENT, SITE: now.content.SITE });
  if (Object.keys(errors).length) refuse(422, 'Something needs another look.', { errors });
  for (const src of [...Object.values(clean.PICTURES).map(p => p.src), ...clean.EVENTS.map(e => e.picture).filter(Boolean)]) if (!(await env.DB.prepare('SELECT 1 FROM pictures WHERE id = ?').bind(src.slice(5)).first())) refuse(422, 'A picture is missing. Choose it again.');
  const list = changes({ ...now.content, SITE: 0 }, { ...clean, SITE: 0 }).map(x => say(x, now.content, clean));
  if (!list.length) refuse(422, 'Nothing has changed.');
  clean.SITE.updated = today();
  // Only the first of two at once gets the number.
  const { meta } = await env.DB.prepare('INSERT OR IGNORE INTO versions (n, at, who, content, changes) VALUES (?, ?, ?, ?, ?)').bind(now.n + 1, Date.now(), who.name, JSON.stringify(clean), JSON.stringify(why ? [{ what: why, from: '', to: '' }, ...list] : list)).run();
  if (!meta.changes) refuse(409, 'Somebody else has published in the meantime.', await live(env).then(l => ({ n: l.n, content: l.content })));
  await deed(env, who, 'published', now.n + 1); await live(env);
  return { n: now.n + 1, content: clean, changes: list };
}

export const admin = {
  'GET /api/admin/config': async (request, env) => reply({ tenant: env.MS_TENANT ?? '', client: env.MS_CLIENT ?? '', login: issuer(env), ready: Boolean(env.MS_TENANT && env.MS_CLIENT) }),
  // Every visit gets a number of its own, which has to come back inside Microsoft's answer.
  'POST /api/admin/start': async (request, env) => { await read(request, env); await limit(env, 'admin ' + await visitor(request, env), 60, HOUR); const nonce = secret(18); return reply({ nonce }, 200, { 'set-cookie': bake('nonce', nonce, 15 * MINUTE) }); },
  'POST /api/admin/login': async (request, env) => {
    if (!env.MS_TENANT || !env.MS_CLIENT) refuse(503, 'Signing in with Microsoft is not set up yet.');
    const { token } = await read(request, env), says = await proven(env, token, cookie(request, 'ow_nonce')), roles = ROLES.filter(r => Array.isArray(says.roles) && says.roles.includes(r));
    if (!roles.length) refuse(403, `You are signed in as ${line(says.preferred_username, 90)}, but nobody has given you access yet. Ask your Microsoft 365 administrator to add you to "Orange Wheels control room".`);
    const who = { id: says.oid, name: line(says.name, 80) || line(says.preferred_username, 80), mail: line(says.preferred_username, 120), roles };
    const res = reply(who, 200, { 'set-cookie': await session(env, 'admin', JSON.stringify(who), 10 * HOUR) }); // A working day. Then Microsoft is asked again, so whoever has left is out.
    res.headers.append('set-cookie', bake('nonce', '', 0));
    return res;
  },
  'POST /api/admin/logout': (request, env) => leave(request, env, 'admin'),
  'GET /api/admin/me': async (request, env) => reply(await me(request, env)),

  // ---- today
  'GET /api/admin/today': async (request, env) => {
    const who = await me(request, env), now = Date.now(), day = today(), week = now - 7 * DAY, all = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results, bookings = who.roles.includes('Bookings');
    const [done, checked, sold, wait, odd] = await Promise.all([
      all('SELECT who, name, sum(points) AS points, count(*) AS n, sum(CASE WHEN at > ? THEN points ELSE 0 END) AS today FROM deeds WHERE at > ? GROUP BY who ORDER BY points DESC LIMIT 12', Date.parse(day + 'T00:00:00+04:00'), week),
      all("SELECT ref, max(at) AS at FROM deeds WHERE kind = 'checked' AND at > ? GROUP BY ref", now - 120 * DAY),
      bookings ? all("SELECT day, branch, count(*) AS n, sum(children + babies) AS kids, sum(in_children + in_babies) AS came, sum(total - back) AS money FROM orders WHERE status = 'paid' AND day BETWEEN ? AND ? GROUP BY day, branch", addDays(day, -6), addDays(day, 7)) : [],
      bookings ? all("SELECT id, created, branch, day, body, status FROM parties WHERE status = 'new' ORDER BY created LIMIT 50") : [],
      bookings ? all("SELECT body FROM outbox WHERE kind = 'pay.odd' AND at > ? LIMIT 5", week) : [],
    ]);
    const days = (await all('SELECT DISTINCT date(at / 1000 + 14400, \'unixepoch\') AS d FROM deeds WHERE at > ? ORDER BY d DESC', now - 60 * DAY)).map(x => x.d);
    let streak = 0; for (let d = days[0] === day ? day : addDays(day, -1); days.includes(d); d = addDays(d, -1)) streak++;
    return reply({ team: done, me: who.id, checked: Object.fromEntries(checked.map(c => [c.ref, c.at])), sold: sold.map(s => ({ ...s, money: s.money / 100 })), waiting: wait.map(party), odd: odd.map(o => JSON.parse(o.body)), streak, mail: Boolean(env.NOTIFY_URL), pay: env.PAY || '' });
  },
  'POST /api/admin/checked': async (request, env) => { const who = await me(request, env, 'Website'), { ref } = await read(request, env); if (!/^[\w:./-]{2,80}$/.test(ref ?? '')) refuse(422, 'Not understood.'); if (!(await env.DB.prepare("SELECT 1 FROM deeds WHERE kind = 'checked' AND ref = ? AND at > ?").bind(ref, Date.now() - 12 * HOUR).first())) await deed(env, who, 'checked', ref); return reply({ ok: true }); },

  // ---- the website
  'GET /api/admin/content': async (request, env) => { await me(request, env, 'Website'); const { n, content } = await live(env); return reply({ n, content }); },
  'POST /api/admin/publish': async (request, env) => { const who = await me(request, env, 'Website'), body = await read(request, env, 600e3); return reply(await publish(env, who, body.n, body.content)); },
  'GET /api/admin/history': async (request, env) => { await me(request, env, 'Website'); const { results } = await env.DB.prepare('SELECT n, at, who, changes FROM versions ORDER BY n DESC LIMIT 60').all(); return reply({ versions: results.map(v => ({ ...v, changes: JSON.parse(v.changes) })) }); },
  // Going back is publishing an older version again. Nothing is lost by it. 0 is the website as it was at first.
  'POST /api/admin/restore': async (request, env) => {
    const who = await me(request, env, 'Website'), { n } = await read(request, env), row = n === 0 ? { content: JSON.stringify(CONTENT) } : (await env.DB.prepare('SELECT content FROM versions WHERE n = ?').bind(n).first()) ?? refuse(404, 'That version is not there any more.');
    return reply(await publish(env, who, (await live(env)).n, JSON.parse(row.content), n ? `Back to version ${n}` : 'Back to the start'));
  },
  'POST /api/admin/picture': async (request, env) => {
    const who = await me(request, env, 'Website'), { big, small } = await read(request, env, 2.6e6), webp = t => typeof t === 'string' && t.length > 60 && t.length < 1.6e6 && t.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(t) && atob(t.slice(0, 16)).startsWith('RIFF') && atob(t.slice(0, 16)).slice(8) === 'WEBP';
    if (!webp(big) || !webp(small)) refuse(422, 'This picture could not be used. Try another one, as JPG or PNG.');
    await limit(env, 'picture ' + who.id, 80, HOUR);
    const id = (await hmac(env.SECRET, 'picture ' + big)).replace(/[^\w]/g, '0').slice(0, 16), add = env.DB.prepare('INSERT OR IGNORE INTO pictures (id, at, who, data) VALUES (?, ?, ?, ?)');
    await env.DB.batch([add.bind(id, Date.now(), who.name, big), add.bind(id + '-s', Date.now(), who.name, small)]);
    return reply({ src: 'live/' + id });
  },

  // ---- birthday requests
  'GET /api/admin/parties': async (request, env) => { await me(request, env, 'Bookings'); const { results } = await env.DB.prepare("SELECT * FROM parties WHERE day >= ? OR status IN ('new', 'talking') ORDER BY day LIMIT 500").bind(addDays(today(), -30)).all(); return reply({ parties: results.map(party) }); },
  'POST /api/admin/party': async (request, env, ctx) => {
    const who = await me(request, env, 'Bookings'), b = await read(request, env), p = (await env.DB.prepare('SELECT * FROM parties WHERE id = ?').bind(String(b.ref ?? '')).first()) ?? refuse(404, 'This request is not there any more.');
    const status = STATUS.includes(b.status) ? b.status : p.status, note = b.staff === undefined ? p.note : line(b.staff, 1000, true), day = real(b.day) ? b.day : p.day, rules = (await live(env)).rules, branch = rules.branch(b.branch) ? b.branch : p.branch;
    await env.DB.prepare('UPDATE parties SET status = ?, note = ?, day = ?, branch = ?, who = ?, changed = ? WHERE id = ?').bind(status, note, day, branch, who.name, Date.now(), p.id).run();
    if (status !== p.status) {
      // Points once for each step forward, however often a card is moved to and fro.
      for (const [step, kind] of [['talking', 'answered'], ['booked', 'booked']]) if (status === step && !(await env.DB.prepare('SELECT 1 FROM deeds WHERE kind = ? AND ref = ?').bind(kind, p.id).first())) await deed(env, who, kind, p.id);
      await tell(env, ctx, 'party.moved', { ref: p.id, status, branch, day, by: who.name });
    }
    return reply(party({ ...p, status, note, day, branch, who: who.name, changed: Date.now() }));
  },

  // ---- passes
  'GET /api/admin/passes': async (request, env) => {
    await me(request, env, 'Bookings');
    const q = new URL(request.url).searchParams, find = line(q.get('find'), 80).toLowerCase(), day = real(q.get('day')) ? q.get('day') : today(), row = o => ({ id: o.id, status: o.status, branch: o.branch, day: o.day, items: JSON.parse(o.items), total: o.total / 100, back: o.back / 100, name: o.name, email: o.email, mobile: o.mobile, kids: o.children + o.babies, came: o.in_children + o.in_babies, at: o.paid, payment: o.payment });
    const { results } = find ? await env.DB.prepare("SELECT * FROM orders WHERE status IN ('paid', 'refunded') AND (lower(id) = ?1 OR lower(id) = 'ow-' || ?1 OR instr(lower(name), ?1) OR instr(email, ?1) OR (length(?2) > 5 AND instr(mobile, ?2))) ORDER BY paid DESC LIMIT 60").bind(find, find.replace(/\D/g, '').replace(/^0/, '')).all() : await env.DB.prepare("SELECT * FROM orders WHERE status IN ('paid', 'refunded') AND day = ? ORDER BY branch, paid LIMIT 500").bind(day).all();
    return reply({ passes: results.map(row) });
  },
  // Another day or another branch, for a family that asks. The QR code they have stays good.
  'POST /api/admin/pass': async (request, env, ctx) => {
    const who = await me(request, env, 'Bookings'), b = await read(request, env), { rules } = await live(env), o = (await env.DB.prepare("SELECT * FROM orders WHERE id = ? AND status = 'paid'").bind(String(b.id ?? '')).first()) ?? refuse(404, 'This pass is not there.');
    if (o.in_children + o.in_babies + o.in_adults) refuse(409, 'Somebody has already come in on this pass.');
    const day = real(b.day) ? b.day : o.day, branch = b.branch ?? o.branch, ends = rules.passDays(new Date()).last;
    if (day < today() || day > ends) refuse(422, 'Choose a day from today on.');
    if (!rules.sellsPasses(rules.branch(branch)) || !rules.partsOf(rules.branch(branch), day).length) refuse(422, 'That branch is not open then.');
    await env.DB.prepare('UPDATE orders SET day = ?, branch = ? WHERE id = ?').bind(day, branch, o.id).run();
    await deed(env, who, 'pass', o.id); await tell(env, ctx, 'pass.moved', { id: o.id, day, branch, branchName: rules.branch(branch).name, email: o.email, mobile: o.mobile, name: o.name, by: who.name });
    return reply({ ok: true, day, branch });
  },
};
