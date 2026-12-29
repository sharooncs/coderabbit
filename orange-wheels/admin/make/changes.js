// What changed between two versions, in words people understand, and in a form that can be put onto another version: when two
// people work at the same time, both keep their changes.
import { sayDay, sayOpen, sayHours } from '../../js/hours.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), keyed = v => Array.isArray(v) && v.length > 0 && v.every(x => x && typeof x === 'object' && x.id), obj = v => v && typeof v === 'object' && !Array.isArray(v);
const at = (list, id) => list.find(x => x.id === id);

// [{ path: ['PLAY', 'play-2h', 'price'], from, to }]. Lists of things with an id are compared by id.
export function changes(a, b, path = []) {
  if (eq(a, b)) return [];
  if ((keyed(a) || Array.isArray(a) && !a.length) && (keyed(b) || Array.isArray(b) && !b.length)) {
    const out = [];
    for (const x of a) { const y = at(b, x.id); out.push(...(y ? changes(x, y, [...path, x.id]) : [{ path: [...path, x.id], from: x, to: undefined }])); }
    for (const y of b) if (!at(a, y.id)) out.push({ path: [...path, y.id], from: undefined, to: y });
    if (!out.length && !eq(a.map(x => x.id), b.map(x => x.id))) out.push({ path: [...path, '*order'], from: a.map(x => x.id), to: b.map(x => x.id) });
    return out;
  }
  if (obj(a) && obj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => changes(a[k], b[k], [...path, k]));
  return [{ path, from: a, to: b }];
}
// Puts them onto another version. Gives that version, changed.
export function apply(onto, list) {
  const c = structuredClone(onto);
  for (const { path, to } of list) {
    let here = c; const last = path.at(-1);
    for (const k of path.slice(0, -1)) here = Array.isArray(here) ? at(here, k) : (here[k] ??= {});
    if (!here) continue; // Somebody else has taken it away in the meantime.
    if (last === '*order') { const list = here; list.sort((x, y) => (to.indexOf(x.id) + 1 || 99) - (to.indexOf(y.id) + 1 || 99)); continue; }
    if (Array.isArray(here)) { const i = here.findIndex(x => x.id === last); if (to === undefined) { if (i >= 0) here.splice(i, 1); } else if (i >= 0) here[i] = to; else here.push(to); } else if (to === undefined) delete here[last]; else here[last] = to;
  }
  return c;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], aed = n => (n ? `AED ${n}` : 'nothing'), short = t => { const s = String(t ?? ''); return s.length > 70 ? s.slice(0, 68) + '…' : s || 'nothing'; };
const FIELD = { name: 'name', where: 'place', city: 'emirate', tips: 'getting here', note: 'good to know', map: 'map link', text: 'text', line: 'text', q: 'question', a: 'answer', days: 'days', act: 'button', from: 'first day', to: 'last day', starts: 'start', ends: 'end', home: 'on the home page', about: 'section', picture: 'picture', at: 'branches' };
const TAGS = { gtm: 'Google Tag Manager', ga4: 'Google Analytics', ads: 'Google Ads', meta: 'Meta', tiktok: 'TikTok', snap: 'Snapchat' };
// { what: "Two hours", from: "AED 125", to: "AED 130", price: true }
export function say({ path, from, to }, before, after) {
  const [area, id, field] = path, find = k => at(after[area] ?? [], k) ?? at(before[area] ?? [], k), yes = v => (v ? 'on' : 'off');
  if (area === 'BRANCHES') {
    const b = find(id);
    if (!field) return { what: b?.name ?? id, from: from ? 'on the website' : '', to: to ? 'new branch' : 'taken off' };
    if (field === 'hours') { const x = String(from).split(' '), y = String(to).split(' '), d = DAYS.filter((_, i) => x[i] !== y[i]); return d.length === 1 ? { what: `${b.name}, ${d[0]}`, from: sayOpen(x[DAYS.indexOf(d[0])]?.split('-').map(Number)), to: sayOpen(y[DAYS.indexOf(d[0])].split('-').map(Number)) } : { what: `${b.name}, opening hours`, from: sayHours(from).join('; '), to: sayHours(to).join('; ') }; }
    if (field === 'special') { const one = h => (h === 'closed' ? 'closed' : h ? sayOpen(String(h).split('-').map(Number)) : 'as usual'); if (path[3]) return { what: `${b.name}, ${sayDay(path[3], { year: undefined })}`, from: one(from), to: one(to) }; const all = to ?? from ?? {}; return { what: `${b.name}, ${Object.keys(all).map(d => sayDay(d, { weekday: undefined, year: undefined })).join(', ')}`, from: from ? 'special hours' : 'as usual', to: to ? Object.values(all).map(one).join(', ') : 'as usual' }; }
    if (field === 'closed') return { what: b.name, from: from ? 'closed' : 'open', to: to ? 'closed until further notice' : 'open again' };
    if (field === 'passes' || field === 'parties') return { what: `${b.name}, ${field === 'passes' ? 'online passes' : 'birthday requests'}`, from: yes(from !== false), to: yes(to !== false) };
    return { what: `${b.name}, ${FIELD[field] ?? field}`, from: short(from), to: short(to) };
  }
  if (path.at(-1) === 'price' && typeof (to ?? from) !== 'object') { const x = area === 'PARTY' ? at(after.PARTY[id], field) : area === 'MEMBERSHIP' ? { name: 'Orange Club, a month' } : find(id); return { what: x?.name ?? area, from: aed(from), to: aed(to), price: area !== 'EVENTS' }; }
  if (area === 'PARTY' && id === 'packages') { const x = at(after.PARTY.packages, field), p = v => (v ? `AED ${v.weekday}, weekends ${v.weekend}` : 'not shown'); return path[3] === 'price' ? (path[4] ? { what: `${x.name}, each child${path[4] === 'weekend' ? ' at weekends' : ''}`, from: aed(from), to: aed(to), price: true } : { what: `${x.name}, each child`, from: p(from), to: p(to), price: true }) : { what: `${x.name}, ${FIELD[path[3]] ?? ''}`, from: short(from), to: short(to) }; }
  if (area === 'EVENTS' || area === 'FAQ' || area === 'ROOMS') {
    const x = find(id), name = x?.name ?? x?.q ?? (area === 'FAQ' ? 'Questions' : 'What’s on');
    if (id === '*order') return { what: area === 'FAQ' ? 'Questions' : 'What’s on', from: '', to: 'in a new order' };
    if (!field) return { what: name, from: from ? 'on the website' : '', to: to ? 'new' : 'taken off' };
    if (field === 'hidden') return { what: name, from: from ? 'hidden' : 'shown', to: to ? 'hidden' : 'shown' };
    if (field === 'at') return { what: `${name}, branches`, from: `${from?.length ?? 0}`, to: `${to?.length ?? 0}` };
    return { what: `${name}, ${FIELD[field] ?? field}`, from: field === 'price' ? aed(from) : short(from === true ? 'yes' : from), to: field === 'price' ? aed(to) : short(to === true ? 'yes' : to) };
  }
  if (area === 'PARTY' && id === 'from') return { what: 'Smallest party', from: `${from} children`, to: `${to} children` };
  if (area === 'PARTY' || area === 'MEMBERSHIP') return { what: area === 'PARTY' ? 'In every party' : 'What the Orange Club gives', from: `${from?.length ?? 0} lines`, to: `${to?.length ?? 0} lines` };
  if (area === 'NOTICE') return { what: 'Notice on every page' + (id === 'until' ? ', last day' : id === 'link' ? ', link' : ''), from: short(from), to: short(to) };
  if (area === 'PASSES') return { what: 'Selling play passes', from: yes(from), to: yes(to) };
  if (area === 'PICTURES') return { what: 'A picture', from: '', to: to === undefined ? 'back to the first one' : 'new' };
  if (area === 'TAGS') return { what: TAGS[id] ?? id, from: short(from), to: short(to) };
  if (area === 'WORDS') return { what: id === 'terms' ? 'Terms and conditions' : 'A text', from: short(from ?? 'as it was at first'), to: short(to ?? 'as it was at first') };
  return { what: area, from: '', to: 'changed' };
}
