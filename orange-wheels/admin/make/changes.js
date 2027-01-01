// What changed between two versions, in words people understand, and in a form that can be put onto another version: when two
// people work at the same time, both keep their changes.
import { sayDay, sayOpen, sayHours } from '../../js/hours.js';

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b), keyed = v => Array.isArray(v) && v.length > 0 && v.every(x => x && typeof x === 'object' && x.id), obj = v => v && typeof v === 'object' && !Array.isArray(v);
const at = (list, id) => list.find(x => x.id === id);

// [{ path: ['PLAY', 'play-2h', 'price'], from, to }]. Lists of things with an id are compared by id.
export function changes(a, b, path = []) {
  if (path.at(-1) === 'special') { a ??= {}; b ??= {}; } // Day by day, so that two people can each add one.
  if (eq(a, b)) return [];
  if ((keyed(a) || Array.isArray(a) && !a.length) && (keyed(b) || Array.isArray(b) && !b.length)) {
    const out = [];
    for (const x of a) { const y = at(b, x.id); out.push(...(y ? changes(x, y, [...path, x.id]) : [{ path: [...path, x.id], from: x, to: undefined }])); }
    for (const y of b) if (!at(a, y.id)) out.push({ path: [...path, y.id], from: undefined, to: y });
    // The order as well, unless it follows by itself: what is new comes last.
    const order = b.map(x => x.id), plain = [...a.filter(x => at(b, x.id)), ...b.filter(y => !at(a, y.id))].map(x => x.id); if (!eq(plain, order)) out.push({ path: [...path, '*order'], from: a.map(x => x.id), to: order });
    return out;
  }
  if (obj(a) && obj(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => changes(a[k], b[k], [...path, k]));
  return [{ path, from: a, to: b }];
}
// Without the ones that only repeat another: something new has a place, and that is not news.
export const worthSaying = list => list.filter(c => c.path[0] !== 'STALE' && ( c.path.at(-1) !== '*order' || !list.some(o => o.path[0] === c.path[0] && o.path.length === c.path.length && o.from === undefined && o.to !== undefined)));
// The Arabic texts that still say the old thing: their English has changed, and they have not. Gives { address: since when }.
export function stale(before, after, list = changes({ ...before, SITE: 0, STALE: 0 }, { ...after, SITE: 0, STALE: 0 })) {
  const out = { ...before.STALE };
  for (const { path, from, to } of list) { const k = path.join('/'); if (path[0] !== 'AR' && from !== undefined && to !== undefined && after.AR?.[k]) out[k] = Date.now(); }
  for (const { path } of list) if (path[0] === 'AR') delete out[path[1]];
  return Object.fromEntries(Object.entries(out).filter(([k]) => after.AR?.[k]));
}
// What is shown in English on the Arabic website, because nobody has written it in Arabic yet.
export const lacking = d => [...d.EVENTS.filter(e => !e.hidden && !d.AR?.[`EVENTS/${e.id}/name`]).map(e => ({ path: `EVENTS/${e.id}`, name: e.name })), ...d.FAQ.filter(f => !d.AR?.[`FAQ/${f.id}/q`]).map(f => ({ path: `FAQ/${f.id}`, name: f.q })), ...d.BRANCHES.filter(b => !d.AR?.[`BRANCHES/${b.id}/name`]).map(b => ({ path: `BRANCHES/${b.id}`, name: b.name })), ...(d.NOTICE.text && !d.AR?.['NOTICE/text'] ? [{ path: 'NOTICE', name: d.NOTICE.text }] : [])];
// The Arabic texts whose English has changed since, unless somebody has looked at them. right: { address: when }.
export const outdated = (d, right = {}) => Object.entries(d.STALE ?? {}).filter(([k, at]) => !(right[k] > at)).map(([k]) => k);
// What an address such as FAQ/ages/a or PARTY/themes/sea/name belongs to.
export const thing = (d, address) => { const [area, id, field] = address.split('/'), l = area === 'PARTY' ? d.PARTY[id] : d[area]; return Array.isArray(l) ? at(l, area === 'PARTY' ? field : id) : undefined; };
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
const FIELD = { spot: 'place on the map', find: 'what maps apps look for', name: 'name', where: 'place', city: 'emirate', tips: 'getting here', note: 'good to know', map: 'map link', text: 'text', line: 'text', q: 'question', a: 'answer', days: 'days', act: 'button', from: 'first day', to: 'last day', starts: 'start', ends: 'end', home: 'on the home page', about: 'section', picture: 'picture', at: 'branches' };
export const GROUP = { PLAY: 'Stay N Play: ', DROP: 'Drop N Shop: ' }; // Both have "Two hours".
const TAGS = { gtm: 'Google Tag Manager', ga4: 'Google Analytics', ads: 'Google Ads', meta: 'Meta', tiktok: 'TikTok', snap: 'Snapchat' };
// { what: "Two hours", from: "AED 125", to: "AED 130", price: true }
export function say({ path, from, to }, before, after) {
  if (path[0] === 'AR') { const area = path[1].split('/')[0], x = thing(after, path[1]), one = v => short(Array.isArray(v) ? v.join('، ') : v); return { what: `In Arabic: ${x?.name || x?.q || { WORDS: 'a text', MEMBERSHIP: 'what the club gives', PARTY: 'in every party', NOTICE: 'the line on every page', PICTURES: 'a picture' }[area] || 'a text'}`, from: from === undefined ? '' : one(from), to: to === undefined ? 'as it was at first' : one(to) }; }
  if (path[0] === 'STALE') return { what: 'Arabic', from: '', to: 'looked at' };
  const [area, id, field] = path, find = k => at(after[area] ?? [], k) ?? at(before[area] ?? [], k), yes = v => (v ? 'on' : 'off');
  if (area === 'BRANCHES') {
    if (id === '*order') return { what: 'Branches', from: '', to: 'in a new order' };
    const b = find(id);
    if (!field) return { what: b?.name ?? id, from: from ? 'on the website' : '', to: to ? 'new branch' : 'taken off' };
    if (field === 'hours') { const x = String(from).split(' '), y = String(to).split(' '), d = DAYS.filter((_, i) => x[i] !== y[i]); return d.length === 1 ? { what: `${b.name}, ${d[0]}`, from: sayOpen(x[DAYS.indexOf(d[0])]?.split('-').map(Number)), to: sayOpen(y[DAYS.indexOf(d[0])].split('-').map(Number)) } : { what: `${b.name}, opening hours`, from: sayHours(from).join('; '), to: sayHours(to).join('; ') }; }
    if (field === 'special' && path[3]) { const one = h => (h === 'closed' ? 'closed' : h ? sayOpen(String(h).split('-').map(Number)) : 'as usual'); return { what: `${b.name}, ${sayDay(path[3], { year: undefined })}`, from: one(from), to: one(to) }; }
    if (field === 'closed') return { what: b.name, from: from ? 'closed' : 'open', to: to ? 'closed until further notice' : 'open again' };
    if (field === 'passes' || field === 'parties') return { what: `${b.name}, ${field === 'passes' ? 'online passes' : 'birthday requests'}`, from: yes(from !== false), to: yes(to !== false) };
    return { what: `${b.name}, ${FIELD[field] ?? field}`, from: short(from), to: short(to) };
  }
  if (path.at(-1) === 'price' && typeof (to ?? from) !== 'object') { const x = area === 'PARTY' ? at(after.PARTY[id], field) : area === 'MEMBERSHIP' ? { name: 'Orange Club, a month' } : find(id); return { what: (GROUP[area] ?? '') + (x?.name || area), from: aed(from), to: aed(to), price: area !== 'EVENTS' }; }
  if (area === 'PARTY' && id === 'packages') { const x = at(after.PARTY.packages, field), p = v => (v ? `AED ${v.weekday}, weekends ${v.weekend}` : 'not shown'); return path[3] === 'price' ? (path[4] ? { what: `${x.name}, each child${path[4] === 'weekend' ? ' at weekends' : ''}`, from: aed(from), to: aed(to), price: true } : { what: `${x.name}, each child`, from: p(from), to: p(to), price: true }) : { what: `${x.name}, ${FIELD[path[3]] ?? ''}`, from: short(from), to: short(to) }; }
  if (area === 'EVENTS' || area === 'FAQ' || area === 'ROOMS') {
    const x = find(id), name = x?.name || x?.q || (area === 'FAQ' ? 'Questions' : 'What’s on');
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
  if (area === 'PICTURES') return { what: /^at-/.test(id) ? `Photo of ${at(after.BRANCHES, id.slice(3))?.name ?? 'a branch'}` : 'A picture', from: '', to: to === undefined ? 'back to the first one' : 'new' };
  if (area === 'TAGS') return { what: TAGS[id] ?? id, from: short(from), to: short(to) };
  if (area === 'WORDS') return { what: id === 'terms' ? 'Terms and conditions' : 'A text', from: short(from ?? 'as it was at first'), to: short(to ?? 'as it was at first') };
  return { what: area, from: '', to: 'changed' };
}

// Whoever changes a price has also looked at the prices: the tasks of the day that a change takes care of.
export const seen = list => [...new Set(list.map(({ path: [area, id, field] }) => (['PLAY', 'DROP', 'WORKSHOP', 'MEMBERSHIP'].includes(area) ? 'prices' : area === 'EVENTS' ? 'events' : area === 'FAQ' ? `faq-${id}` : area === 'BRANCHES' && field === 'hours' ? `hours-${id}` : null)).filter(Boolean))];
