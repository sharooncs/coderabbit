// A pretend server for previews. Payments, passes and codes are made up and stay in this browser. The rules are the real ones.
import { checkPass, checkParty, branch, today } from './rules.js';

const mem = {}, KEY = 'ow-demo';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return mem; } };
const save = s => { Object.assign(mem, s); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* kept in memory */ } };
const code = () => [...crypto.getRandomValues(new Uint8Array(8))].map(b => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[b & 31]).join('');
const no = (status, error, more) => { throw { status, error, ...more }; };
const view = o => ({ ...o, email: undefined, mobile: undefined });

export async function answer(method, path, body = {}) {
  await new Promise(r => setTimeout(r, 250));
  const s = load(), orders = s.orders ??= {}, find = text => orders[/OW-[0-9A-Z]{8}/i.exec(text ?? '')?.[0].toUpperCase()];
  switch (`${method} ${path}`) {
    case 'GET /config': return { passes: true, test: true };
    case 'POST /party': { const { errors } = checkParty(body); if (Object.keys(errors).length) no(422, 'Something is missing.', { errors }); return { ref: 'OW-P-' + code() }; }
    case 'POST /orders': {
      const { errors, clean: c } = checkPass(body); if (Object.keys(errors).length) no(422, 'Something is missing.', { errors });
      const id = 'OW-' + code(); orders[id] = { id, token: `${id}.${(code() + code()).slice(0, 16)}`, status: 'pending', branch: c.branch, day: c.day, part: c.part, items: c.items, total: c.total, name: c.name, email: c.email, children: c.children, babies: c.babies, adults: c.adults, used: { children: 0, babies: 0, adults: 0 } };
      save(s); return { id, total: c.total, pay: 'demo' };
    }
    case 'POST /pay': { const o = find(body.id) ?? no(404, 'Not found.'); o.status = 'paid'; save(s); return { token: o.token }; }
    case 'POST /pass': { const o = find(body.token); return o && o.token === body.token ? view(o) : no(404, 'We do not know this pass. Check that the whole link was copied.'); }
    case 'POST /code': s.asked = String(body.email ?? '').trim().toLowerCase(); save(s); return { ok: true };
    case 'POST /login': if (String(body.code).replace(/\D/g, '') !== '123456') no(401, 'That code is not right. In this preview it is 123456.'); s.me = s.asked; save(s); return { ok: true, email: s.me };
    case 'GET /passes': return s.me ? { email: s.me, passes: Object.values(orders).filter(o => o.email === s.me && o.status === 'paid').map(view).reverse() } : no(401, 'Please sign in.');
    case 'POST /logout': delete s.me; save(s); return { ok: true };
    case 'GET /staff/me': return s.desk ? { branch: s.desk } : no(401, 'Please sign in at the desk again.');
    case 'POST /staff/login': if (!branch(body.branch) || body.pin !== '2468') no(401, 'That PIN is not right for this branch. In this preview it is 2468.'); s.desk = body.branch; save(s); return { branch: s.desk };
    case 'POST /staff/logout': delete s.desk; save(s); return { ok: true };
    case 'POST /staff/check': case 'POST /staff/admit': {
      if (!s.desk) no(401, 'Please sign in at the desk again.');
      const o = find(body.code) ?? no(404, 'This is not one of our passes.'); if (o.status !== 'paid') no(409, 'This pass has not been paid for.');
      const left = Object.fromEntries(['children', 'babies', 'adults'].map(k => [k, o[k] - o.used[k]])), day = today(new Date(), 3), notes = [...(o.day !== day ? [{ kind: o.day > day ? 'early' : 'late', day: o.day }] : []), ...(o.branch !== s.desk ? [{ kind: 'branch', branch: o.branch }] : [])];
      if (path.endsWith('check')) return { id: o.id, name: o.name, items: o.items, day: o.day, part: o.part, branch: o.branch, left, notes, before: o.before ?? [] };
      if (notes.length && !body.anyway) no(409, 'Please check the day and the branch first.', { notes });
      if (Object.keys(left).some(k => (body[k] ?? 0) > left[k])) no(409, 'There are not that many left on this pass.');
      for (const k of Object.keys(left)) o.used[k] += body[k] ?? 0; (o.before ??= []).push({ at: Date.now(), branch: s.desk, children: body.children ?? 0, babies: body.babies ?? 0, adults: body.adults ?? 0 }); save(s);
      return { ok: true, bands: (body.children ?? 0) + (body.babies ?? 0), adults: body.adults ?? 0 };
    }
    default: return no(404, 'Not found.');
  }
}
