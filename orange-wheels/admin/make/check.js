// Looks through a changed content before it goes live: only what we know, in the right shape. Used in the control room, to
// say what is wrong while somebody is typing, and by the server, which publishes nothing that does not pass.
import { real, parse } from '../../js/hours.js';
import { tokens } from './pages.js';

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/, DAY_HOURS = /^(\d{1,2}(\.5)?)-(\d{1,2}(\.5)?)$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/, PICTURE = /^live\/[\w-]{8,40}$/;
export const TAG = { gtm: /^GTM-[A-Z0-9]{4,12}$/, ga4: /^G-[A-Z0-9]{6,14}$/, ads: /^AW-\d{6,14}(\/[\w-]{6,40})?$/, meta: /^\d{8,20}$/, tiktok: /^[A-Z0-9]{12,30}$/, snap: /^[0-9a-f-]{36}$/ };
const ARABIC = /^(BRANCHES\/[a-z0-9-]+\/(name|where|tips|note)|(PLAY|DROP|WORKSHOP)\/[a-z0-9-]+\/name|MEMBERSHIP\/gives|PARTY\/(includes|packages\/[a-z]+\/(name|line)|(themes|extras)\/[a-z]+\/name)|EVENTS\/[a-z0-9-]+\/(name|text|days|act)|ROOMS\/[a-z0-9-]+\/(name|text)|FAQ\/[a-z0-9-]+\/[qa]|NOTICE\/text|WORDS\/[a-z][a-z0-9-]{1,40}|PICTURES\/[a-z][a-z0-9-]{1,50}\/alt)$/;
const okHours = h => { const m = DAY_HOURS.exec(h); return Boolean(m) && Number(m[3]) > Number(m[1]) && Number(m[3]) <= 30 && Number(m[1]) < 24; };

// Gives { errors: { path: what to do }, clean }. was: the content before, for what cannot be changed here.
export function checkContent(c, was) {
  const known = tokens(was), errors = {}, bad = (path, words) => { errors[path] ??= words; };
  const text = (path, v, most, need) => { const t = String(v ?? '').replace(/\p{Surrogate}/gu, '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/ {2,}/g, ' ').trim(); if (need && !t) bad(path, need === true ? 'Write something here.' : need); const odd = [...t.matchAll(/\{([^{}\s]{0,40})\}/g)].find(m => !Object.hasOwn(known, m[1])); if (odd) bad(path, `There is no price called ${odd[0]}. Take it out, and put the price in again.`); if (t.length > most) bad(path, `Keep it under ${most} letters.`); if (/<\/?[a-z]/i.test(t)) bad(path, 'Plain words only, without < and >.'); return t; };
  const price = (path, v, none) => { if (none && (v === undefined || v === '' || v === null)) return undefined; const n = Number(v); if (!Number.isInteger(n) || n < (none ? 0 : 1) || n > 99999) bad(path, n > 99999 ? 'That is too much.' : 'A price is a whole number of dirhams, such as 125.'); return n; };
  const link = (path, v) => { const t = String(v ?? '').trim(); if (t && !/^(\/[\w\-/#?=&.]*|https:\/\/[^\s"<>]+)$/.test(t)) bad(path, 'A link starts with https:// or with /'); return t; };
  const list = (path, v, most) => { if (!Array.isArray(v)) { bad(path, 'Something is missing here.'); return []; } if (v.length > most) bad(path, `Not more than ${most}.`); return v; };
  const ids = (path, l) => { const seen = new Set(); for (const x of l) { if (!ID.test(x?.id ?? '') || seen.has(x.id)) bad(`${path}/${x?.id}`, 'Two things have the same name.'); seen.add(x?.id); } };
  const same = (path, l, old) => l.length === old.length && l.every((x, i) => x?.id === old[i].id) || bad(path, 'Something is missing here.'); // Fixed lists: only names and prices change.
  const opt = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && v !== false && !(typeof v === 'object' && v !== null && !Array.isArray(v) && !Object.keys(v).length)));
  c = c && typeof c === 'object' ? c : {};
  const w = k => (c[k] && typeof c[k] === 'object' && !Array.isArray(c[k]) ? c[k] : {});

  const BRANCHES = list('BRANCHES', c.BRANCHES, 60).map(b => {
    const p = `BRANCHES/${b?.id}`;
    let hours = String(b?.hours ?? ''); try { parse(hours); if (!hours.split(' ').every(okHours)) throw 0; } catch { bad(p, 'Check the opening hours: closing comes after opening.'); }
    const special = Object.fromEntries(Object.entries(b?.special ?? {}).filter(([d, h]) => (real(d) && typeof h === 'string' && (h === 'closed' || okHours(h))) || bad(p, 'Check the special days: closing comes after opening.')).sort().slice(-60));
    if (!['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain'].includes(b?.city)) bad(p, 'Choose the emirate.');
    const spot = b?.spot === undefined || b.spot === '' ? undefined : (Array.isArray(b.spot) ? b.spot : String(b.spot).split(/[,\s]+/)).map(Number); if (spot && !(spot.length === 2 && spot[0] > 22 && spot[0] < 26.6 && spot[1] > 51 && spot[1] < 57)) bad(p, 'Check the place on the map: two numbers as Google Maps gives them, such as 25.076, 55.132.');
    return { id: b?.id, name: text(p, b?.name, 60, 'The branch needs a name.'), city: b?.city, where: text(p, b?.where, 120, 'Say where in the building it is.'), hours, ...opt({ special, closed: b?.closed === true, map: link(p, b?.map), spot, find: text(p, b?.find, 160), tips: text(p, b?.tips, 600), note: text(p, b?.note, 600) }), ...(b?.passes === false && { passes: false }), ...(b?.parties === false && { parties: false }) };
  });
  ids('BRANCHES', BRANCHES); if (!BRANCHES.length) bad('BRANCHES', 'At least one branch.');
  const priced = (k, v, old, path = k) => { const l = list(path, v, 40); same(path, l, old); return old.map((o, i) => ({ ...o, name: text(`${path}/${o.id}`, l[i]?.name, 60, true), price: price(`${path}/${o.id}`, l[i]?.price) })); };
  const P = w('PARTY'), lines = (path, v) => list(path, v, 16).map(t => text(path, t, 140, true));
  const EVENTS = list('EVENTS', c.EVENTS, 60).map(e => {
    const p = `EVENTS/${e?.id}`;
    if (!real(e?.from) || !real(e?.to) || e.to < e.from) bad(p, 'Check the dates: the last day comes after the first.');
    if (!TIME.test(e?.starts ?? '') || !TIME.test(e?.ends ?? '') || e.ends <= e.starts) bad(p, 'Check the times: the end comes after the start.');
    return { id: e?.id, name: text(p, e?.name, 80, 'It needs a name.'), from: e?.from, to: e?.to, ...opt({ days: text(p, e?.days, 60), price: price(p, e?.price, true) || undefined, picture: PICTURE.test(e?.picture ?? '') ? e.picture : '', hidden: e?.hidden === true, act: text(p, e?.act, 60) }), starts: e?.starts, ends: e?.ends, at: list(p, e?.at, 60).filter(id => BRANCHES.some(b => b.id === id)), text: text(p, e?.text, 600, 'Say what happens.') };
  });
  ids('EVENTS', EVENTS);
  const FAQ = list('FAQ', c.FAQ, 60).map(f => { const p = `FAQ/${f?.id}`; if (!['visit', 'pass', 'party'].includes(f?.about)) bad(p, 'Choose where it belongs.'); return { id: f?.id, about: f?.about, ...(f?.home === true && { home: true }), q: text(p, f?.q, 140, 'Write the question.'), a: text(p, f?.a, 900, 'Write the answer.') }; });
  ids('FAQ', FAQ);
  const lives = k => { const [area, id] = k.split('/'), l = { BRANCHES, EVENTS, FAQ }[area]; return !l || l.some(x => x.id === id); }; // The Arabic of something that is gone goes too.
  const N = w('NOTICE'), until = N.until && real(N.until) ? N.until : ''; if (N.text && !until) bad('NOTICE', 'Say until which day it is shown.');
  const clean = {
    SITE: { ...was.SITE }, // The name, the phone number and the address of the website are not for changing on a Tuesday afternoon.
    NOTICE: { text: text('NOTICE', N.text, 160), until, link: link('NOTICE', N.link) },
    BRANCHES, PLAY: priced('PLAY', c.PLAY, was.PLAY), DROP: priced('DROP', c.DROP, was.DROP), WORKSHOP: priced('WORKSHOP', c.WORKSHOP, was.WORKSHOP),
    MEMBERSHIP: { price: price('MEMBERSHIP/price', w('MEMBERSHIP').price), gives: lines('MEMBERSHIP/gives', w('MEMBERSHIP').gives) },
    PARTY: {
      ...was.PARTY, from: price('PARTY/from', P.from), includes: lines('PARTY/includes', P.includes), extras: priced('extras', P.extras, was.PARTY.extras, 'PARTY/extras'), themes: was.PARTY.themes,
      packages: (same('PARTY/packages', list('PARTY/packages', P.packages, 12), was.PARTY.packages), was.PARTY.packages.map((o, i) => { const x = P.packages?.[i] ?? {}, p = `PARTY/packages/${o.id}`, weekday = price(p, x.price?.weekday, true), weekend = price(p, x.price?.weekend, true); if (x.price && !weekday) bad(p, weekend ? 'Give the price for Monday to Friday, too.' : 'Type the price, or switch it off.'); return { id: o.id, name: text(p, x.name, 40, true), line: text(p, x.line, 200, true), ...(weekday ? { price: { weekday, weekend: weekend || weekday } } : {}) }; })),
    },
    EVENTS,
    ROOMS: (same('ROOMS', list('ROOMS', c.ROOMS, 20), was.ROOMS), was.ROOMS.map((o, i) => ({ id: o.id, name: text(`ROOMS/${o.id}`, c.ROOMS?.[i]?.name, 40, true), text: text(`ROOMS/${o.id}`, c.ROOMS?.[i]?.text, 300, true) }))),
    FAQ, PASSES: { on: w('PASSES').on === true, ahead: was.PASSES.ahead, most: was.PASSES.most },
    WORDS: Object.fromEntries(Object.entries(w('WORDS')).filter(([k]) => /^[a-z][a-z0-9-]{1,40}$/.test(k)).slice(0, 200).map(([k, v]) => [k, text(`WORDS/${k}`, v, k === 'terms' ? 80000 : 600)]).filter(([, v]) => v)),
    AR: Object.fromEntries(Object.entries(w('AR')).filter(([k]) => ARABIC.test(k) && lives(k)).slice(0, 900).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 16).map(x => text(`AR/${k}`, x, 160, true)) : text(`AR/${k}`, v, /terms$/.test(k) ? 80000 : 900)]).filter(([, v]) => v.length)),
    STALE: Object.fromEntries(Object.entries(w('STALE')).filter(([k, v]) => ARABIC.test(k) && Object.hasOwn(w('AR'), k) && Number.isFinite(v)).slice(0, 900)), // Arabic texts whose English has changed since.
    PICTURES: Object.fromEntries(Object.entries(w('PICTURES')).filter(([k, v]) => /^[a-z][a-z0-9-]{1,50}$/.test(k) && PICTURE.test(v?.src ?? '')).slice(0, 100).map(([k, v]) => [k, { src: v.src, alt: text(`PICTURES/${k}`, v.alt, 300) }])),
    TAGS: Object.fromEntries(Object.keys(TAG).map(k => { const t = String(w('TAGS')[k] ?? '').trim(); if (t && !TAG[k].test(t)) bad(`TAGS/${k}`, 'That does not look right. Copy it again.'); return [k, t]; })),
  };
  return { errors, clean };
}
