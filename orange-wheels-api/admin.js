// The control room: who may come in, publishing the website, the birthday requests and the passes. Everybody signs in with
// their Microsoft account. Who may do what is decided in Microsoft 365: "Website" changes the website, "Bookings" sees the
// requests and the passes, with the names and numbers of parents.
import { checkContent } from '../orange-wheels/admin/make/check.js';
import { changes, say, seen, worthSaying, stale } from '../orange-wheels/admin/make/changes.js';
import { CONTENT } from '../orange-wheels/admin/make/content.js';
import { today, addDays, real } from '../orange-wheels/js/hours.js';
import { line, plainly, mostlyLatin } from '../orange-wheels/js/ruleset.js';
import { same, secret, hmac } from './safe.js';
import { HOUR, DAY, MINUTE, refuse, reply, read, visitor, limit, session, known, leave, bake, cookie, tell } from './common.js';
import { live } from './live.js';
import { files } from '../orange-wheels/admin/make/files.js';

export const ROLES = ['Website', 'Bookings'];
const issuer = env => (env.MS_LOGIN || 'https://login.microsoftonline.com').replace(/\/$/, '');
const part = t => JSON.parse(new TextDecoder().decode(raw(t))), raw = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let keys = { at: 0, of: '', list: [], tried: 0 };
async function keyOf(env, kid) { // Microsoft's public keys. They change now and then, and Microsoft is away now and then: old ones stay in use then.
  const of = `${issuer(env)}/${env.MS_TENANT}`, here = () => keys.list.find(k => k.kid === kid && k.kty === 'RSA');
  if (keys.of !== of) keys = { at: 0, of, list: [], tried: 0 };
  if ((Date.now() - keys.at > DAY || !here()) && Date.now() - keys.tried > (keys.list.length ? MINUTE : 2000)) {
    keys.tried = Date.now();
    try { const res = await fetch(`${of}/discovery/v2.0/keys`, { signal: AbortSignal.timeout(10e3) }), got = res.ok ? await res.json() : null; if (Array.isArray(got?.keys) && got.keys.length) keys = { ...keys, at: Date.now(), list: got.keys }; else throw new Error('answer ' + res.status); } catch (err) { console.error('Microsoft keys:', err.message); if (!here()) refuse(503, 'Microsoft does not answer at the moment. Please try again in a minute.'); }
  }
  return here();
}
// Reads the proof that Microsoft gave somebody, and checks that it is real, meant for us, new, and from this visit.
export async function proven(env, token, nonce) {
  const no = why => { console.warn('Sign-in refused: ' + why); refuse(401, 'Microsoft could not confirm who you are. Please try again.'); };
  let head, says; const parts = String(token ?? '').split('.');
  try { head = part(parts[0]); says = part(parts[1]); } catch { no('not readable'); }
  if (parts.length !== 3 || head.alg !== 'RS256') no('wrong kind');
  const jwk = await keyOf(env, head.kid) ?? no('unknown key');
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  let sign; try { sign = raw(parts[2]); } catch { no('signature not readable'); }
  if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sign, new TextEncoder().encode(parts[0] + '.' + parts[1])))) no('signature');
  const now = Date.now() / 1000;
  if (says.aud !== env.MS_CLIENT) no('for another website');
  if (says.tid !== env.MS_TENANT || says.iss !== `${issuer(env)}/${env.MS_TENANT}/v2.0`) no('from another company');
  if (!(says.exp > now - 60) || !(says.nbf < now + 300)) no('too old');
  // The number of this visit is good once. Whoever copies the proof can do nothing with it.
  if (!nonce || !says.nonce || !same(says.nonce, nonce) || !(await env.DB.prepare("DELETE FROM sessions WHERE hash = ? AND kind = 'nonce' AND ends > ?").bind(await hmac(env.SECRET, 'nonce ' + nonce), Date.now()).run()).meta.changes) no('from another visit');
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
  // The whole website is made once before it goes live: what cannot be made is not published.
  try { const from = Date.now(); files(clean, await (await env.ASSETS.fetch(new Request(env.SITE + '/'))).text()); if (Date.now() - from > 2500) throw new Error('too slow'); } catch (err) { console.error('Not published:', err); refuse(422, 'The pages cannot be made with this. Undo your last change and try again.'); }
  for (const src of [...Object.values(clean.PICTURES).map(p => p.src), ...clean.EVENTS.map(e => e.picture).filter(Boolean)]) if (!(await env.DB.prepare('SELECT 1 FROM pictures WHERE id = ?').bind(src.slice(5)).first())) refuse(422, 'A picture is missing. Choose it again.');
  const raw = changes({ ...now.content, SITE: 0, STALE: 0 }, { ...clean, SITE: 0, STALE: 0 }), list = worthSaying(raw).map(x => say(x, now.content, clean));
  if (!list.length) refuse(422, 'Nothing has changed.');
  clean.STALE = stale(now.content, clean, raw); clean.SITE.updated = today();
  // Only the first of two at once gets the number.
  const { meta } = await env.DB.prepare('INSERT OR IGNORE INTO versions (n, at, who, content, changes) VALUES (?, ?, ?, ?, ?)').bind(now.n + 1, Date.now(), who.name, JSON.stringify(clean), JSON.stringify(why ? [{ what: why, from: '', to: '' }, ...list] : list)).run();
  if (!meta.changes) refuse(409, 'Somebody else has published in the meantime.', await live(env).then(l => ({ n: l.n, content: l.content })));
  // It is live. Points that cannot be written do not change that.
  try { await deed(env, who, 'published', now.n + 1); for (const ref of seen(raw)) await env.DB.prepare("INSERT INTO deeds (at, who, name, kind, ref, points) VALUES (?, ?, ?, 'checked', ?, 0)").bind(Date.now(), who.id, who.name, ref).run(); } catch (err) { console.error(err); }
  await live(env);
  return { n: now.n + 1, content: clean, changes: list };
}

export const admin = {
  'GET /api/admin/config': async (request, env) => reply({ tenant: env.MS_TENANT ?? '', client: env.MS_CLIENT ?? '', login: issuer(env), ready: Boolean(env.MS_TENANT && env.MS_CLIENT) }),
  // Every visit gets a number of its own, which has to come back inside Microsoft's answer.
  'POST /api/admin/start': async (request, env) => { await read(request, env); await limit(env, 'admin ' + await visitor(request, env), 600, HOUR); const nonce = secret(18); await env.DB.prepare("INSERT INTO sessions (hash, who, kind, ends) VALUES (?, '', 'nonce', ?)").bind(await hmac(env.SECRET, 'nonce ' + nonce), Date.now() + 15 * MINUTE).run(); return reply({ nonce }, 200, { 'set-cookie': bake('nonce', nonce, 15 * MINUTE) }); },
  'POST /api/admin/login': async (request, env) => {
    if (!env.MS_TENANT || !env.MS_CLIENT) refuse(503, 'Signing in with Microsoft is not set up yet.');
    await limit(env, 'enter ' + await visitor(request, env), 200, HOUR);
    const { token } = await read(request, env), says = await proven(env, token, cookie(request, 'ow_nonce')), roles = ROLES.filter(r => Array.isArray(says.roles) && says.roles.includes(r));
    if (!roles.length) refuse(403, `You are signed in as ${line(says.preferred_username, 90)}, but nobody has given you access yet. Ask your Microsoft 365 administrator to add you to "Orange Wheels control room".`);
    const who = { id: says.oid, name: line(says.name, 80) || line(says.preferred_username, 80), mail: line(says.preferred_username, 120), roles };
    const res = reply(who, 200, { 'set-cookie': await session(env, 'admin', JSON.stringify(who), 10 * HOUR) }); // A working day. Then Microsoft is asked again, so whoever has left is out.
    res.headers.append('set-cookie', bake('nonce', '', 0));
    return res;
  },
  'POST /api/admin/logout': (request, env) => leave(request, env, 'admin'),
  'GET /api/admin/me': async (request, env) => { const who = await me(request, env); return reply({ ...who, points: (await env.DB.prepare('SELECT coalesce(sum(points), 0) AS n FROM deeds WHERE who = ? AND at > ?').bind(who.id, Date.now() - 7 * DAY).first()).n }); },

  // ---- today
  'GET /api/admin/today': async (request, env) => {
    const who = await me(request, env), now = Date.now(), day = today(), week = now - 7 * DAY, all = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results, bookings = who.roles.includes('Bookings');
    const [done, checked, sold, wait, odd, paid, many] = await Promise.all([
      all('SELECT who, name, sum(points) AS points, count(*) AS n, sum(CASE WHEN at > ? THEN points ELSE 0 END) AS today FROM deeds WHERE at > ? GROUP BY who ORDER BY points DESC LIMIT 100', Date.parse(day + 'T00:00:00+04:00'), week),
      all("SELECT ref, max(at) AS at FROM deeds WHERE kind = 'checked' AND at > ? GROUP BY ref", now - 120 * DAY),
      bookings ? all("SELECT day, branch, count(*) AS n, sum(children + babies) AS kids, sum(in_children + in_babies) AS came, sum(total - back) AS money FROM orders WHERE status = 'paid' AND day BETWEEN ? AND ? GROUP BY day, branch", addDays(day, -6), addDays(day, 7)) : [],
      bookings ? all("SELECT id, created, branch, day, body, status FROM parties WHERE status = 'new' ORDER BY created LIMIT 50") : [],
      bookings ? all('SELECT id, odd FROM orders WHERE odd IS NOT NULL AND created > ? ORDER BY created DESC LIMIT 10', now - 30 * DAY) : [],
      bookings ? all("SELECT date(paid / 1000 + 14400, 'unixepoch') AS d, sum(total - back) AS money FROM orders WHERE status = 'paid' AND paid > ? GROUP BY d", Date.parse(addDays(day, -6) + 'T00:00:00+04:00')) : [],
      bookings ? all("SELECT count(*) AS n FROM parties WHERE status = 'new'") : [{ n: 0 }],
    ]);
    const days = (await all('SELECT DISTINCT date(at / 1000 + 14400, \'unixepoch\') AS d FROM deeds WHERE at > ? ORDER BY d DESC', now - 60 * DAY)).map(x => x.d);
    let streak = 0; for (let d = days[0] === day ? day : addDays(day, -1); days.includes(d); d = addDays(d, -1)) streak++;
    return reply({ team: done, me: who.id, checked: Object.fromEntries(checked.map(c => [c.ref, c.at])), sold: sold.map(s => ({ ...s, money: s.money / 100 })), paid: Object.fromEntries(paid.map(p => [p.d, p.money / 100])), waiting: wait.map(party), waitingAll: many[0].n, odd: odd.filter(o => !checked.some(c => c.ref === 'odd-' + o.id)).map(o => ({ id: o.id, what: o.odd })), streak, mail: Boolean(env.NOTIFY_URL), pay: env.PAY || '' });
  },
  // Looked at, and right: that is worth points. Put off for some days (later): that is not.
  'POST /api/admin/checked': async (request, env) => {
    const who = await me(request, env), { ref, later } = await read(request, env); if (typeof ref !== 'string' || !/^[\w:./-]{2,80}$/.test(ref)) refuse(422, 'Not understood.'); if (!who.roles.includes(ref.startsWith('odd-') ? 'Bookings' : 'Website')) refuse(403, 'Your account may not do this.');
    const old = await env.DB.prepare("SELECT 1 FROM deeds WHERE kind = 'checked' AND ref = ? AND at > ?").bind(ref, Date.now() - 12 * HOUR).first();
    if (!old) await env.DB.prepare("INSERT INTO deeds (at, who, name, kind, ref, points) VALUES (?, ?, ?, 'checked', ?, ?)").bind(Date.now(), who.id, who.name, ref, later === true ? 0 : POINTS.checked).run();
    return reply({ ok: true, points: old || later === true ? 0 : POINTS.checked });
  },

  // ---- the website
  'GET /api/admin/content': async (request, env) => { await me(request, env, 'Website'); const { n, content } = await live(env), { results } = await env.DB.prepare("SELECT substr(ref, 4) AS k, max(at) AS at FROM deeds WHERE kind = 'checked' AND ref LIKE 'ar:%' GROUP BY ref").all(); return reply({ n, content, right: Object.fromEntries(results.map(r => [r.k, r.at])) }); }, // right: Arabic texts that somebody has looked at since their English changed.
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
    await limit(env, 'picture ' + who.id, 80, DAY);
    const id = (await hmac(env.SECRET, 'picture ' + big)).replace(/[^\w]/g, '0').slice(0, 16), add = env.DB.prepare('INSERT OR IGNORE INTO pictures (id, at, who, data) VALUES (?, ?, ?, ?)');
    await env.DB.batch([add.bind(id, Date.now(), who.name, big), add.bind(id + '-s', Date.now(), who.name, small)]);
    return reply({ src: 'live/' + id });
  },

  // ---- birthday requests
  'GET /api/admin/parties': async (request, env) => { await me(request, env, 'Bookings');
    // The newest first, of each kind: a flood of one kind cannot hide the others.
    const some = async (what, ...a) => (await env.DB.prepare(`SELECT * FROM parties WHERE ${what} ORDER BY created DESC LIMIT 400`).bind(...a).all()).results, [fresh, busy, rest] = await Promise.all([some("status = 'new'"), some("status IN ('talking', 'booked') AND (day >= ? OR changed > ?)", addDays(today(), -60), Date.now() - 60 * DAY), some("status IN ('done', 'lost') AND changed > ?", Date.now() - 45 * DAY)]);
    return reply({ parties: [...fresh, ...busy, ...rest].map(party), more: fresh.length === 400 }); },
  'POST /api/admin/party': async (request, env, ctx) => {
    const who = await me(request, env, 'Bookings'), b = await read(request, env), p = (await env.DB.prepare('SELECT * FROM parties WHERE id = ?').bind(String(b.ref ?? '')).first()) ?? refuse(404, 'This request is not there any more.');
    // Somebody else has had this card in the meantime: nobody's work is overwritten unseen.
    if (b.seen !== undefined && (p.changed ?? 0) !== (b.seen ?? 0)) refuse(409, `${p.who.split(' ')[0] || 'Somebody'} has just changed this card. Look at it again.`, { party: party(p) });
    if (b.day !== undefined && b.day !== p.day && (!real(b.day) || b.day < today() || b.day > addDays(today(), 730))) refuse(422, 'Check the date of the party.');
    const status = STATUS.includes(b.status) ? b.status : p.status, note = b.staff === undefined ? p.note : line(b.staff, 1000, true), day = real(b.day) ? b.day : p.day, rules = (await live(env)).rules, branch = rules.branch(b.branch) ? b.branch : p.branch;
    const at = Math.max(Date.now(), (p.changed ?? 0) + 1); // Only if nobody was faster by a hair.
    if (!(await env.DB.prepare('UPDATE parties SET status = ?, note = ?, day = ?, branch = ?, who = ?, changed = ? WHERE id = ? AND changed IS ?').bind(status, note, day, branch, who.name, at, p.id, p.changed ?? null).run()).meta.changes) refuse(409, 'Somebody has just changed this card. Try again.');
    if (status === p.status && (day !== p.day || branch !== p.branch)) await tell(env, ctx, 'party.moved', { ref: p.id, status, branch, day, by: who.name });
    if (status !== p.status) {
      // Points once for each step forward, however often a card is moved to and fro.
      for (const [step, kind] of [['talking', 'answered'], ['booked', 'booked']]) if (status === step && !(await env.DB.prepare('SELECT 1 FROM deeds WHERE kind = ? AND ref = ?').bind(kind, p.id).first())) await deed(env, who, kind, p.id);
      await tell(env, ctx, 'party.moved', { ref: p.id, status, branch, day, by: who.name });
    }
    return reply(party({ ...p, status, note, day, branch, who: who.name, changed: at }));
  },

  // ---- passes
  'GET /api/admin/passes': async (request, env) => {
    await me(request, env, 'Bookings');
    const q = new URL(request.url).searchParams, typed = plainly(line(q.get('find'), 200)).trim(), find = typed.slice(0, 80), day = real(q.get('day')) ? q.get('day') : today(), row = o => ({ id: o.id, status: o.status, branch: o.branch, day: o.day, items: JSON.parse(o.items), total: o.total / 100, back: o.back / 100, name: o.name, email: o.email, mobile: o.mobile, kids: o.children + o.babies, came: o.in_children + o.in_babies, at: o.paid, payment: o.payment, odd: o.odd });
    // A code as people type it, or a pasted link. A number in any way of writing it.
    const code = /ow-([0-9a-z]{8})/.exec(typed)?.[1] ?? find.replace(/[^0-9a-z]/g, '').replace(/^[o0]w/, ''), id = 'OW-' + code.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1'), digits = find.replace(/\D/g, '').replace(/^(00971|971|0)/, '');
    const { results } = find ? await env.DB.prepare("SELECT * FROM orders WHERE (status IN ('paid', 'refunded') AND (instr(find, ?1) OR (length(?2) > 4 AND instr(find, ?2)))) OR (id = ?3 AND (status IN ('paid', 'refunded') OR odd IS NOT NULL)) ORDER BY paid DESC LIMIT 60").bind(find, digits, id).all() : await env.DB.prepare("SELECT * FROM orders WHERE status IN ('paid', 'refunded') AND day = ? ORDER BY branch, paid LIMIT 500").bind(day).all();
    return reply({ passes: results.map(row) });
  },
  // Another day or another branch, for a family that asks. The QR code they have stays good.
  'POST /api/admin/pass': async (request, env, ctx) => {
    const who = await me(request, env, 'Bookings'), b = await read(request, env), { rules } = await live(env), o = (await env.DB.prepare("SELECT * FROM orders WHERE id = ? AND status = 'paid'").bind(String(b.id ?? '')).first()) ?? refuse(404, 'This pass is not there.');
    if (o.in_children + o.in_babies + o.in_adults) refuse(409, 'Somebody has already come in on this pass.');
    const day = real(b.day) ? b.day : o.day, branch = b.branch ?? o.branch, ends = rules.passDays(new Date()).last;
    if (day === o.day && branch === o.branch) refuse(422, 'That is where it is already.');
    if (day < today() || day > ends) refuse(422, day > ends ? 'That is too far ahead.' : 'Choose a day from today on.');
    if (!rules.sellsPasses(rules.branch(branch)) || !rules.partsOf(rules.branch(branch), day).length) refuse(422, 'That branch is not open then.');
    if (!(await env.DB.prepare('UPDATE orders SET day = ?, branch = ? WHERE id = ? AND in_children + in_babies + in_adults = 0').bind(day, branch, o.id).run()).meta.changes) refuse(409, 'Somebody has just come in on this pass.');
    await deed(env, who, 'pass', o.id); await tell(env, ctx, 'pass.moved', { id: o.id, day, branch, branchName: rules.branch(branch).name, email: o.email, mobile: o.mobile, name: o.name, by: who.name });
    return reply({ ok: true, day, branch });
  },
};
