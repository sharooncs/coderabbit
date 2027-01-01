// The rules of booking, used by the pages and by the server alike: what can be chosen, what it costs, what is missing.
// They are made for one version of the content, so that a price or an opening time changes everywhere at once.
import { hoursOn, sayOpen, today, addDays, weekday, sayDay, real, hourNow } from './hours.js';

import { aed, t, comma } from './say.js';
export { aed };
export const mostlyLatin = n => String(n ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
// Countries where the first 0 goes when a number is dialled from abroad.
const HOME = /^\+(20|27|33|44|49|61|62|63|90|91|92|94|961|962|963|964|965|966|967|968|973|974|977|880)0(?=\d{6})/;
// For searching: small letters, without accents. É becomes e.
export const plainly = t => mostlyLatin(t).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
// UAE numbers in any of the usual ways of writing them, and full numbers from abroad. null: that cannot be a mobile number.
export function mobile(text) {
  let n = mostlyLatin(text).replace(/\(0\)/g, '').replace(/[^\d+]/g, '').replace(/(?!^)\+/g, '').replace(/^00/, '+');
  if (/^05\d{8}$/.test(n)) n = '+971' + n.slice(1);
  else if (/^5\d{8}$/.test(n)) n = '+971' + n;
  else if (/^9715\d{8}$/.test(n)) n = '+' + n;
  else if (/^\+?97105\d{8}$/.test(n)) n = '+971' + n.replace('+', '').slice(4);
  n = n.replace(HOME, '+$1'); // +44 07700...: the 0 is only for calls inside that country.
  return /^\+971/.test(n) ? (/^\+9715\d{8}$/.test(n) ? n : null) : /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}
export const email = text => { const t = String(text ?? '').trim().toLowerCase(); return t.length <= 120 && /^[^\s@<>",;]+@[^\s@<>"',;]+\.[a-z\u00a1-\uffff][a-z0-9\u00a1-\uffff-]+$/.test(t) ? t : null; };
// Text as people type it, without what cannot be seen. It is text and not HTML: whoever shows it has to show it as text.
export const line = (text, most, breaks) => [...String(typeof text === 'string' || typeof text === 'number' ? text : '').replace(/\p{Surrogate}/gu, '').replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(breaks ? /[^\S\n]+/g : /\s+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()].slice(0, most).join('').trim();
const named = (t, most) => (/:\/\/|www\.|\.(com|net|org|ae|io|ru)\b/i.test(line(t, 200)) ? '' : line(t, most)); // An address of a website is no name: it would end up in a message from us.
const count = (n, most) => { const x = Number(n ?? 0); return typeof n !== 'object' && Number.isInteger(x) && x >= 0 && x <= most ? x : NaN; };
// Where the visitor came from, as noted by marketing.js. Only what we know, and short.
const source = s => Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([k, v]) => /^(utm_(source|medium|campaign|term|content)|gclid|gbraid|wbraid|fbclid|ttclid|ScCid|landing|referrer)$/.test(k) && typeof v === 'string').map(([k, v]) => [k, line(v, 200)]));

const PARTS = [['morning', 'Morning', 0, 12], ['afternoon', 'Afternoon', 12, 17], ['evening', 'Evening', 17, 30]];

export function ruleset({ BRANCHES, PASS, PARTY }) {
  const branch = id => BRANCHES.find(b => b.id === id);
  const ITEMS = Object.fromEntries(PASS.items.map(i => [i.id, i]));

  // The parts of a day that a branch is open for at least so many hours.
  const partsOf = (b, day, now = new Date(), least = 1) => {
    const h = hoursOn(b, day), hour = day === today(now) ? hourNow(now) : 0;
    return !h ? [] : PARTS.filter(([, , from, to]) => Math.min(to, h[1]) - Math.max(from, h[0], hour) >= least).map(([id, name, from, to]) => ({ id, name: t(name), hours: sayOpen([Math.max(from, h[0]), Math.min(to, h[1])]) }));
  };
  // How many hours a branch is still open on a day.
  const openFor = (b, day, now = new Date()) => { const h = hoursOn(b, day); return h ? h[1] - Math.max(h[0], day === today(now) ? hourNow(now) : 0) : 0; };
  const sayPart = id => t(PARTS.find(p => p[0] === id)?.[1] ?? 'Any time');
  const passDays = now => ({ first: today(now), last: addDays(today(now), PASS.ahead) });
  const partyDays = now => ({ first: addDays(today(now), PARTY.notice), last: addDays(today(now), PARTY.ahead) });
  const sellsPasses = b => Boolean(b) && b.passes !== false && !b.closed, hostsParties = b => Boolean(b) && b.parties !== false && !b.closed;

  // The price of a pass, from our own list. What the browser says it costs is never looked at.
  const priceOf = items => {
    let total = 0, children = 0, babies = 0, adults = 0;
    for (const [id, n] of Object.entries(items)) {
      const item = ITEMS[id];
      total += item.price * n;
      if (item.pass === 'child') children += n; else if (item.pass === 'baby') babies += n; else adults += n;
    }
    return { total, children, babies, adults };
  };

  // Both checks give { errors: { field: what to do }, clean: the request, tidied }.
  const checkPass = (o, now = new Date()) => {
    const errors = {}, b = branch(o?.branch), { first, last } = passDays(now);
    if (!sellsPasses(b)) errors.branch = b ? `${b.name} sells no passes online at the moment. Choose another one.` : 'Choose a branch.';
    if (!real(o?.day)) errors.day = 'Choose a day.'; else if (o.day < first) errors.day = 'That day has passed. Choose another one.'; else if (o.day > last) errors.day = `Choose a day in the next ${PASS.ahead} days.`;
    const parts = !errors.branch && !errors.day ? partsOf(b, o.day, now) : [];
    if (!errors.branch && !errors.day && openFor(b, o.day, now) < 1) errors.day = hoursOn(b, o.day) ? `${b.name} is closing for today. Choose another day.` : `${b.name} is closed that day. Choose another day.`;
    const items = {};
    for (const id of Object.keys(ITEMS)) { const n = count(o?.items?.[id], PASS.most); if (Number.isNaN(n)) errors.items = `Choose up to ${PASS.most} of each.`; else if (n) items[id] = n; }
    if (Object.keys(o?.items ?? {}).some(id => !Object.hasOwn(ITEMS, id))) errors.items = 'That is not on sale.';
    if (Object.keys(items).filter(i => ITEMS[i].pass === 'child').length > 1) errors.items = 'One pass is for one length of play. Buy a second pass for the others.'; // So that the desk never has to ask which child has which.
    const sum = priceOf(items);
    if (!errors.items && !sum.children && !sum.babies) errors.items = 'Add at least one child.';
    return { errors, clean: { branch: b?.id, day: o?.day, part: parts.some(p => p.id === o?.part) ? o.part : 'any', items, ...sum, source: source(o?.source) } }; // The time is only a guide: a part that is over by now is no reason to refuse.
  };

  // A party needs a branch, a date, how many children and how to reach the parent. The rest can wait.
  const checkParty = (p, now = new Date()) => {
    const errors = {}, undecided = p?.branch === 'help', b = branch(p?.branch), { first, last } = partyDays(now);
    if (!undecided && !hostsParties(b)) errors.branch = b ? `${b.name} takes no birthday requests at the moment. Choose another one.` : 'Choose a branch, or “Help me choose”.';
    if (!real(p?.day) || p.day < first || p.day > last) errors.day = real(p?.day) && p.day >= today(now) && p.day < first ? `For a party within ${PARTY.notice} days, please call 800 ORANGE.` : real(p?.day) ? (p.day > last ? 'Choose a date within a year from now.' : 'That date has passed. Choose another one.') : 'Choose a date.';
    else if (!undecided && !errors.branch && !hoursOn(b, p.day)) errors.day = `${b.name} is closed that day. Choose another date.`;
    const age = count(p?.age, 12), children = count(p?.children, PARTY.most), adults = count(p?.adults, 100), name = named(p?.name, 80), phone = mobile(p?.mobile), mail = p?.email ? email(p.email) : null;
    if (!(age >= 1)) errors.age = 'Enter the age they are turning, from 1 to 12.';
    if (!(children >= 1)) errors.children = `Enter how many children, up to ${PARTY.most}.`;
    if (Number.isNaN(adults)) errors.adults = 'Enter a number, up to 100.';
    if (name.length < 2) errors.name = 'Enter your name.';
    if (!phone) errors.mobile = String(p?.mobile ?? '').replace(/\D/g, '').length > 9 ? 'Check the number. From outside the UAE, start with + and the country code.' : 'Enter a mobile number, such as 050 123 4567.';
    if (p?.email && !mail) errors.email = 'That email address does not look right.';
    const pick = (list, id) => (list.some(x => x.id === id) ? id : 'help'), times = undecided ? PARTS.map(x => x[0]) : !errors.branch && !errors.day ? partsOf(b, p.day, now, 2).map(x => x.id) : [];
    return { errors, clean: { branch: undecided ? 'help' : b?.id, day: p?.day, time: times.includes(p?.time) ? p.time : 'any', child: named(p?.child, 40), age, children, adults, pack: pick(PARTY.packages, p?.pack), theme: pick(PARTY.themes, p?.theme), extras: PARTY.extras.filter(x => x.id !== 'adult' && Array.isArray(p?.extras) && p.extras.includes(x.id)).map(x => x.id), note: line(p?.note, 600, true), name, mobile: phone, email: mail, language: p?.language === 'ar' ? 'ar' : 'en', news: p?.news === true, source: source(p?.source) } };
  };

  // What a party would cost, or null: prices are not shown at the moment, or something is still open.
  const partyTotal = p => {
    const price = PARTY.packages.find(x => x.id === p.pack)?.price, cost = id => PARTY.extras.find(x => x.id === id)?.price ?? 0;
    if (!price?.weekday || !(p.children > 0) || !real(p.day)) return null;
    const child = PARTY.weekend.includes(weekday(p.day)) ? price.weekend || price.weekday : price.weekday;
    return { child, least: p.children < PARTY.from ? PARTY.from : 0, total: Math.max(p.children, PARTY.from) * child + (p.adults || 0) * cost('adult') + (p.extras ?? []).reduce((n, x) => n + cost(x), 0) };
  };
  // A birthday request in words: for WhatsApp, and for the branch. Without a number, it is being sent from their own WhatsApp.
  const partyWords = (p, ref) => {
    const b = branch(p.branch), name = (list, id, none) => list.find(x => x.id === id)?.name ?? t(none), cost = partyTotal(p);
    return [
      'Hello Orange Wheels, I would like to ask about a birthday party.', '',
      `Branch: ${b ? `${b.name}${comma()}${t(b.city)}` : t('please help me choose')}`,
      `Date: ${sayDay(p.day)}${p.time !== 'any' ? comma() + sayPart(p.time).toLowerCase() : ''}`,
      `Birthday child: ${p.child ? `${p.child}, ` : ''}turning ${p.age}`,
      `Children: ${p.children}${p.adults ? `, extra adults: ${p.adults}` : ''}`,
      `Package: ${name(PARTY.packages, p.pack, 'please help me choose')}`,
      `Theme: ${name(PARTY.themes, p.theme, 'not sure yet')}`,
      ...(p.extras.length ? [`Also: ${p.extras.map(x => name(PARTY.extras, x).toLowerCase()).join(comma())}`] : []),
      ...(p.note ? [`Note: ${p.note.replace(/\n+/g, ' / ')}`] : []), ...(cost ? [`Estimate on the website: ${aed(cost.total)}${cost.least ? `, for at least ${cost.least} children` : ''}`] : []), '',
      ...(p.name ? [`My name: ${p.name}`] : []), ...(p.mobile ? [`Mobile: ${p.mobile}`] : []), ...(p.email ? [`Email: ${p.email}`] : []),
      ...(p.language === 'ar' ? ['Please answer in Arabic if possible.'] : []), ...(ref ? [`Ref ${ref}`] : []),
    ].map(t).join('\n').trim();
  };
  return { BRANCHES, PASS, PARTY, ITEMS, branch, partsOf, openFor, sayPart, passDays, partyDays, sellsPasses, hostsParties, priceOf, checkPass, checkParty, partyTotal, partyWords };
}
