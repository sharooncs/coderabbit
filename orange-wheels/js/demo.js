// A pretend server for previews. Payments, passes, sign-ins and requests are made up and stay in this browser. The rules, the
// checks and the pages are the real ones.
import { checkPass, checkParty, branch, today, addDays, sellsPasses, partsOf } from './rules.js';
import { mostlyLatin, plainly } from './ruleset.js';

const mem = {}, KEY = 'ow-demo-3';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? mem; } catch { return mem; } };
const save = s => { Object.assign(mem, s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* kept in memory */ } return s; };
const code = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[b & 31]).join('');
const no = (status, error, more) => { throw { status, error, ...more }; }, DAY = 864e5, KINDS = ['children', 'babies', 'adults'];
const view = o => ({ ...o, email: undefined, mobile: undefined, before: undefined });
const POINTS = { answered: 20, booked: 30, published: 15, checked: 10, pass: 5 }, ME = { id: 'me', name: 'Sara Haddad', mail: 'sara@example.com', roles: ['Website', 'Bookings'] };
const deed = (s, kind, ref) => (s.deeds ??= []).push({ at: Date.now(), who: 'me', name: 'Sara Haddad', kind, ref: String(ref), points: POINTS[kind] });

// A few made-up families, so that the control room is not empty.
function furnish(s) {
  if (s.parties) return s;
  const d = n => addDays(today(), n), ago = h => Date.now() - h * 36e5, p = (ref, hours, status, branch, day, child, age, children, theme, pack, name, mobile, more = {}) => ({ ref: 'OW-P-' + ref, at: ago(hours), status, note: '', staff: '', who: status === 'new' ? '' : 'Sara', changed: ago(hours / 2), branch, day: d(day), time: 'afternoon', child, age, children, adults: 2, pack, theme, extras: [], language: 'en', email: null, news: false, source: { utm_source: 'instagram' }, name, mobile, ...more });
  s.parties = [
    p('7K2M9QXA', 0.4, 'new', 'circle-mall', 18, 'Zayed', 5, 16, 'space', 'plus', 'Omar Saeed', '+971500000001', { note: 'One child is allergic to nuts.' }), p('3HV8WTC1', 3, 'new', 'reem-mall', 25, 'Lina', 7, 20, 'princess', 'ultra', 'Hessa Ali', '+971500000002', { language: 'ar', source: { utm_source: 'google', gclid: 'x' } }), p('B5N0RJ4E', 26, 'new', 'help', 32, 'Aarav', 4, 14, 'jungle', 'help', 'Priya Nair', '+971500000003', { time: 'any', source: { referrer: 'www.google.com' } }),
    p('9D6FZP2S', 40, 'talking', 'nad-al-sheba-mall', 12, 'Emma', 6, 18, 'sea', 'plus', 'Kate Moore', '+971500000004', { extras: ['cake'], note: 'Would like the blue balloons.' }), p('1XG7YKB8', 70, 'talking', 'jbr', 20, 'Yousef', 3, 15, 'superhero', 'orange', 'Mariam Khan', '+971500000005'), p('4QT5CEH3', 120, 'booked', 'circle-mall', 4, 'Noor', 8, 22, 'carnival', 'ultra', 'Ahmed Faris', '+971500000006'), p('6WM1SVA9', 200, 'booked', 'al-mamsha', 9, 'Leo', 5, 16, 'space', 'plus', 'Dana Rossi', '+971500000007'), p('8RJ3PND7', 400, 'done', 'reem-mall', -3, 'Maya', 6, 19, 'princess', 'plus', 'Rania Haddad', '+971500000008'),
  ];
  const names = ['Aisha Noor', 'Tom Baker', 'Fatima Zahra', 'Ravi Menon', 'Elena Petrova', 'Khalid Omar', 'Sofia Lopez', 'Huda Salem'], places = ['circle-mall', 'reem-mall', 'nad-al-sheba-mall', 'jbr', 'al-mamsha', 'dubai-mall-zabeel']; s.sold = []; let n = 0;
  for (let i = -6; i <= 5; i++) for (const [k, b] of places.entries()) { const many = i > 2 ? (k + i) % 2 : 1 + (k * 3 + i * 5 + 60) % 4; for (let j = 0; j < many; j++) { const kids = 1 + (n + j) % 3; s.sold.push({ id: `OW-DEM${String(n).padStart(4, '0')}X`, status: 'paid', branch: b, day: d(i), items: { 'play-2h': kids }, total: kids * 125, back: 0, name: names[n % 8], email: `family${n}@example.com`, mobile: '+9715000001' + String(n % 100).padStart(2, '0'), kids, came: i < 0 ? kids : 0, at: Date.now() + (i - 1) * DAY, payment: 'made up' }); n++; } }
  s.deeds = [{ at: Date.now() - DAY, who: 'mina', name: 'Mina Rao', kind: 'answered', ref: 'x', points: 65 }, { at: Date.now() - 2 * DAY, who: 'omar', name: 'Omar', kind: 'answered', ref: 'y', points: 40 }, { at: Date.now() - DAY, who: 'me', name: 'Sara Haddad', kind: 'checked', ref: 'z', points: 10 }];
  return save(s);
}
const shop = c => ({ ...c, PASSES: { ...c.PASSES, on: true } }); // Passes are on sale in the preview.
const row = o => ({ id: o.id, status: o.status, branch: o.branch, day: o.day, items: o.items, total: o.total, back: 0, name: o.name || 'Test Parent', email: o.email, mobile: o.mobile, kids: o.children + o.babies, came: o.used.children + o.used.babies, at: o.at, payment: 'made up' });

export async function answer(method, path, body = {}) {
  await new Promise(r => setTimeout(r, 180));
  const s = load(), orders = s.orders ??= {}, [route, query = ''] = path.split('?'), at = `${method} ${route}`;
  const find = text => { const t = mostlyLatin(text).toUpperCase(), m = /OW-([0-9A-Z]{8})/.exec(t)?.[1] ?? t.replace(/[^0-9A-Z]/g, '').replace(/^[O0]W/, '').replace(/O/g, '0').replace(/[IL]/g, '1'); return orders['OW-' + m]; };
  if (route.startsWith('/admin/') && at !== 'GET /admin/config' && at !== 'POST /admin/login') { if (!s.admin) no(401, 'Please sign in.'); furnish(s); }
  switch (at) {
    case 'GET /config': return { passes: true, test: true, mail: false };
    case 'POST /party': { const { errors, clean } = checkParty(body); if (Object.keys(errors).length) no(422, 'Something is missing.', { errors }); furnish(s); const ref = 'OW-P-' + code(); s.parties.push({ ref, at: Date.now(), status: 'new', staff: '', who: '', changed: null, ...clean }); save(s); return { ref }; }
    case 'POST /orders': {
      const { errors, clean: c } = checkPass(body); if (Object.keys(errors).length) no(422, 'Something is missing.', { errors });
      const id = 'OW-' + code(); orders[id] = { id, token: `${id}.${(code() + code()).slice(0, 16)}`, status: 'pending', branch: c.branch, day: c.day, items: c.items, total: c.total, back: 0, children: c.children, babies: c.babies, adults: c.adults, used: { children: 0, babies: 0, adults: 0 }, name: '', at: Date.now() };
      save(s); return { id, total: c.total, pay: 'demo' };
    }
    case 'POST /pay': { const o = find(body.id) ?? no(404, 'Not found.'); Object.assign(o, { status: 'paid', email: String(body.email || 'parent@example.com').trim().toLowerCase(), mobile: '', name: 'Test' }); save(s); return { token: o.token }; }
    case 'POST /pass/paid': return no(404, 'Your pass is in the email we have just sent you.');
    case 'POST /pass': { const o = find(body.token); return o && o.token === body.token ? view(o) : no(404, 'We do not know this pass. Check that the whole link was copied.'); }
    case 'POST /news': { const o = find(body.token); if (o) o.news = body.news; save(s); return { ok: true }; }
    case 'POST /code': s.asked = String(body.email ?? '').trim().toLowerCase(); save(s); return { ok: true };
    case 'POST /login': if (String(body.code).replace(/\D/g, '') !== '123456') no(401, 'That code is not right. In this preview it is 123456.'); s.me = s.asked; save(s); return { ok: true, email: s.me };
    case 'GET /passes': return s.me ? { email: s.me, passes: Object.values(orders).filter(o => o.email === s.me && o.status === 'paid').map(view).reverse() } : no(401, 'Please sign in.');
    case 'POST /logout': delete s.me; save(s); return { ok: true };

    case 'GET /staff/me': return s.desk ? { branch: s.desk } : no(401, 'Please sign in at the desk again.');
    case 'POST /staff/login': if (!branch(body.branch) || mostlyLatin(body.pin) !== '246810') no(401, 'That PIN is not right for this branch. In this preview it is 246810.'); s.desk = body.branch; save(s); return { branch: s.desk };
    case 'POST /staff/logout': delete s.desk; save(s); return { ok: true };
    case 'POST /staff/check': case 'POST /staff/admit': {
      if (!s.desk) no(401, 'Please sign in at the desk again.');
      const o = find(body.code) ?? no(404, 'This is not one of our passes.'); if (o.status !== 'paid') no(409, 'This pass has not been paid for.');
      const { ITEMS } = await import('./rules.js'), left = Object.fromEntries(KINDS.map(k => [k, o[k] - o.used[k]])), day = today(new Date(), 3), notes = [...(o.day !== day ? [{ kind: o.day > day ? 'early' : 'late', day: o.day }] : []), ...(o.branch !== s.desk ? [{ kind: 'branch', branch: o.branch }] : [])];
      if (route.endsWith('check')) return { id: o.id, name: o.name, tickets: Object.entries(o.items).map(([id, n]) => ({ n, name: ITEMS[id].name, kind: ITEMS[id].pass })), day: o.day, branch: o.branch, left, notes: notes.map(n => ({ ...n, key: `${n.kind} ${n.day ?? n.branch}` })), before: o.before ?? [] };
      if (KINDS.some(k => (body[k] ?? 0) > left[k])) no(409, 'There are not that many left on this pass.');
      for (const k of KINDS) o.used[k] += body[k] ?? 0; (o.before ??= []).push({ at: Date.now(), branch: s.desk, children: body.children ?? 0, babies: body.babies ?? 0, adults: body.adults ?? 0 }); save(s);
      return { ok: true, bands: (body.children ?? 0) + (body.babies ?? 0), adults: body.adults ?? 0 };
    }

    // ---- the control room
    case 'GET /admin/config': return { ready: true, demo: true };
    case 'POST /admin/login': s.admin = true; save(furnish(s)); return ME;
    case 'POST /admin/logout': delete s.admin; save(s); return { ok: true };
    case 'GET /admin/me': return { ...ME, points: s.deeds.filter(d => d.who === 'me' && d.at > Date.now() - 7 * DAY).reduce((n, d) => n + d.points, 0) };
    case 'GET /admin/content': return { right: Object.fromEntries(s.deeds.filter(d => d.kind === 'checked' && d.ref.startsWith('ar:')).map(d => [d.ref.slice(3), d.at])), n: s.n ?? 0, content: s.content ?? shop((await import('../admin/make/content.js')).CONTENT) };
    case 'POST /admin/publish': case 'POST /admin/restore': {
      const { CONTENT } = await import('../admin/make/content.js'), { checkContent } = await import('../admin/make/check.js'), { changes, say, seen, worthSaying, stale } = await import('../admin/make/changes.js'), now = s.content ?? shop(CONTENT);
      const wish = route.endsWith('restore') ? (body.n ? s.versions.find(v => v.n === body.n)?.content : CONTENT) : body.content, { errors, clean } = checkContent(wish, { ...CONTENT, SITE: now.SITE });
      if (Object.keys(errors).length) no(422, 'Something needs another look.', { errors });
      const list = worthSaying(changes({ ...now, SITE: 0, STALE: 0 }, { ...clean, SITE: 0, STALE: 0 })).map(x => say(x, now, clean)); if (!list.length) no(422, 'Nothing has changed.');
      if (route.endsWith('restore')) list.unshift({ what: body.n ? `Back to version ${body.n}` : 'Back to the start', from: '', to: '' });
      clean.STALE = stale(now, clean); s.n = (s.n ?? 0) + 1; s.content = clean; (s.versions ??= []).unshift({ n: s.n, at: Date.now(), who: 'Sara Haddad', changes: list, content: clean }); s.versions.length = Math.min(s.versions.length, 20); deed(s, 'published', s.n); for (const r of seen(changes({ ...now, SITE: 0, STALE: 0 }, { ...clean, SITE: 0, STALE: 0 }))) s.deeds.push({ at: Date.now(), who: 'me', name: 'Sara Haddad', kind: 'checked', ref: r, points: 0 }); save(s);
      return { n: s.n, content: clean, changes: list };
    }
    case 'GET /admin/history': return { versions: (s.versions ?? []).map(({ content, ...v }) => v) };
    case 'POST /admin/picture': { const id = 'live/' + code().toLowerCase() + code().toLowerCase(); (globalThis.owPictures ??= {})[id] = 'data:image/webp;base64,' + body.big; return { src: id, data: globalThis.owPictures[id] }; }
    case 'POST /admin/checked': deed(s, 'checked', body.ref); if (body.later) s.deeds.at(-1).points = 0; save(s); return { ok: true, points: body.later ? 0 : 10 };
    case 'GET /admin/today': {
      const week = s.deeds.filter(d => d.at > Date.now() - 7 * DAY), team = {}; for (const d of week) { const t = team[d.who] ??= { who: d.who, name: d.name, points: 0, n: 0, today: 0 }; t.points += d.points; t.n++; if (today(new Date(d.at)) === today()) t.today += d.points; }
      const all = [...s.sold, ...Object.values(orders).filter(o => o.status === 'paid').map(row)], sold = {}; for (const o of all) { const t = sold[o.day + o.branch] ??= { day: o.day, branch: o.branch, n: 0, kids: 0, came: 0, money: 0 }; t.n++; t.kids += o.kids; t.came += o.came; t.money += o.total; }
      const paid = {}; for (const o of all) { const d = today(new Date(o.at)); if (d > addDays(today(), -7)) paid[d] = (paid[d] ?? 0) + o.total; }
      const days = new Set(s.deeds.map(d => today(new Date(d.at)))); let streak = 0; for (let d = days.has(today()) ? today() : addDays(today(), -1); days.has(d); d = addDays(d, -1)) streak++;
      return { team: Object.values(team).sort((a, b) => b.points - a.points), me: 'me', checked: Object.fromEntries(s.deeds.filter(d => d.kind === 'checked').map(d => [d.ref, d.at])), sold: Object.values(sold), paid, waiting: s.parties.filter(p => p.status === 'new').sort((a, b) => a.at - b.at), waitingAll: s.parties.filter(p => p.status === 'new').length, odd: [], streak, mail: true, pay: 'test' };
    }
    case 'GET /admin/parties': return { parties: [...s.parties].sort((a, b) => a.day.localeCompare(b.day)), more: false };
    case 'POST /admin/party': {
      const p = s.parties.find(x => x.ref === body.ref) ?? no(404, 'This request is not there any more.');
      for (const [step, kind] of [['talking', 'answered'], ['booked', 'booked']]) if (body.status === step && p.status !== step && !s.deeds.some(d => d.kind === kind && d.ref === p.ref)) deed(s, kind, p.ref);
      for (const k of ['status', 'staff', 'day', 'branch']) if (body[k] !== undefined) p[k] = body[k]; p.who = 'Sara Haddad'; p.changed = Date.now(); save(s); return p;
    }
    case 'GET /admin/passes': { const q = new URLSearchParams(query), f = plainly(q.get('find') ?? '').trim(), all = [...Object.values(orders).filter(o => o.status === 'paid').map(row), ...s.sold]; return { passes: f ? all.sort((a, b) => b.at - a.at).filter(o => plainly(`${o.id} ${o.name} ${o.email} ${o.mobile}`).includes(/^[\d+ ()-]+$/.test(f) ? f.replace(/\D/g, '').replace(/^(00971|971|0)/, '') : f)).slice(0, 60) : all.filter(o => o.day === (q.get('day') || today())) }; }
    case 'POST /admin/pass': { const o = orders[body.id] ?? s.sold.find(x => x.id === body.id) ?? no(404, 'This pass is not there.'); if (o.came || (o.used && KINDS.some(k => o.used[k]))) no(409, 'Somebody has already come in on this pass.'); if (!sellsPasses(branch(body.branch)) || body.day < today() || !partsOf(branch(body.branch), body.day).length) no(422, 'That branch is not open then.'); o.day = body.day; o.branch = body.branch; deed(s, 'pass', o.id); save(s); return { ok: true, day: o.day, branch: o.branch }; }
    default: return no(404, 'Not found.');
  }
}
