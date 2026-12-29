// The rules of booking, used by the pages and by the server alike: what can be chosen, what it costs, what is missing.
import { BRANCHES, PASS, PARTY } from './data.js';
import { parse, clock } from './hours.js';

export const branch = id => BRANCHES.find(b => b.id === id);
export const aed = n => `AED ${n.toLocaleString('en-AE')}`;

// ---- days. A day is "2026-12-31", always in Gulf time. Late at night still counts as the day before.
export const today = (now = new Date(), late = 0) => new Date(now.getTime() + (4 - late) * 3600e3).toISOString().slice(0, 10);
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const weekday = day => (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;
export const sayDay = (day, how = {}) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC', ...how });
const real = day => /^\d{4}-\d\d-\d\d$/.test(day ?? '') && !Number.isNaN(Date.parse(day + 'T00:00:00Z')) && new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) === day;
export const openOn = (b, day) => parse(b.hours)[weekday(day)];

// ---- a pass is good all day. The part of the day is only a guide for the branch.
const PARTS = [['morning', 'Morning', 0, 12], ['afternoon', 'Afternoon', 12, 17], ['evening', 'Evening', 17, 30]];
export function partsOf(b, day, now = new Date()) {
  const [opens, closes] = openOn(b, day), hour = day === today(now) ? (now.getTime() / 3600e3 + 4) % 24 : 0;
  return PARTS.filter(([, , from, to]) => Math.min(to, closes) - Math.max(from, opens, hour) >= 1).map(([id, name, from, to]) => ({ id, name, hours: `${clock(Math.max(from, opens))} to ${clock(Math.min(to, closes))}` }));
}
export const passDays = now => ({ first: today(now), last: addDays(today(now), PASS.ahead) });

// ---- a party needs the branch open for two hours: one to play and one in the party room.
export const partyDays = now => ({ first: addDays(today(now), PARTY.notice), last: addDays(today(now), PARTY.ahead) });
export function partyTimes(b, day) {
  const [opens, closes] = openOn(b, day), list = [];
  for (let h = Math.ceil(opens); h + 2 <= Math.min(closes, 24); h++) list.push({ id: `${String(h).padStart(2, '0')}:00`, name: clock(h) });
  return list;
}
export const sayTime = id => clock(Number(id.slice(0, 2)) + Number(id.slice(3)) / 60);

// ---- people
// UAE numbers in any of the usual ways of writing them, and full numbers from abroad. null: that cannot be a mobile number.
export function mobile(text) {
  let n = String(text ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s().-]/g, '').replace(/^00/, '+');
  if (/^05\d{8}$/.test(n)) n = '+971' + n.slice(1);
  else if (/^5\d{8}$/.test(n)) n = '+971' + n;
  else if (/^9715\d{8}$/.test(n)) n = '+' + n;
  else if (/^\+97105\d{8}$/.test(n)) n = '+971' + n.slice(5);
  return /^\+971/.test(n) ? (/^\+9715\d{8}$/.test(n) ? n : null) : /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}
export const email = text => { const t = String(text ?? '').trim().toLowerCase(); return t.length <= 120 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z\u00a1-\uffff]{2,}$/.test(t) ? t : null; };
const line = (text, most) => String(text ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, most);
const count = (n, most) => { const x = Number(n ?? 0); return Number.isInteger(x) && x >= 0 && x <= most ? x : NaN; };
// Where the visitor came from, as noted by marketing.js. Only what we know, and short.
const source = s => Object.fromEntries(Object.entries(s && typeof s === 'object' ? s : {}).filter(([k, v]) => /^(utm_(source|medium|campaign|term|content)|gclid|fbclid|ttclid|landing|referrer)$/.test(k) && typeof v === 'string').map(([k, v]) => [k, line(v, 200)]));

// ---- the price of a pass, from our own list. What the browser says it costs is never looked at.
export const ITEMS = Object.fromEntries(PASS.items.map(i => [i.id, i]));
export function priceOf(items) {
  let total = 0, children = 0, babies = 0, adults = 0;
  for (const [id, n] of Object.entries(items)) {
    const item = ITEMS[id];
    total += item.price * n;
    if (item.pass === 'child') children += n; else if (item.pass === 'baby') babies += n; else adults += n;
  }
  return { total, children, babies, adults };
}

// Both checks give { errors: { field: what to do }, clean: the request, tidied }.
export function checkPass(o, now = new Date()) {
  const errors = {}, b = branch(o?.branch), { first, last } = passDays(now);
  if (!b || b.passes === false) errors.branch = 'Choose a branch.';
  if (!real(o?.day) || o.day < first || o.day > last) errors.day = 'Choose a day.';
  const parts = !errors.branch && !errors.day ? partsOf(b, o.day, now) : [];
  if (!errors.branch && !errors.day) {
    if (!parts.length) errors.day = `${b.name} is closing for today. Choose another day.`;
    else if (!parts.some(p => p.id === o.part)) errors.part = 'Choose a rough time.';
  }
  const items = {};
  for (const id of Object.keys(ITEMS)) { const n = count(o?.items?.[id], PASS.most); if (Number.isNaN(n)) errors.items = `Choose up to ${PASS.most} of each.`; else if (n) items[id] = n; }
  if (Object.keys(o?.items ?? {}).some(id => !Object.hasOwn(ITEMS, id))) errors.items = 'That is not on sale.';
  const sum = priceOf(items);
  if (!errors.items && !sum.children && !sum.babies) errors.items = 'Add at least one child.';
  const who = person(o, errors);
  if (!who.email) errors.email = 'Enter an email address. Your pass is sent there.';
  if (o?.agreed !== true) errors.agreed = 'Please confirm that you have read this.';
  return { errors, clean: { branch: b?.id, day: o?.day, part: o?.part, items, ...sum, ...who, source: source(o?.source) } };
}

export function checkParty(p, now = new Date()) {
  const errors = {}, undecided = p?.branch === 'help', b = branch(p?.branch), { first, last } = partyDays(now);
  if (!undecided && (!b || b.parties === false)) errors.branch = 'Choose a branch, or “Help me choose”.';
  if (!real(p?.day) || p.day < first || p.day > last) errors.day = p?.day && real(p.day) && p.day >= today(now) && p.day < first ? `For a party within ${PARTY.notice} days, please call 800 ORANGE.` : 'Choose a date.';
  if (!errors.branch && !errors.day && !(undecided ? ['morning', 'afternoon', 'evening'].includes(p?.time) : partyTimes(b, p.day).some(t => t.id === p?.time))) errors.time = 'Choose a start time.';
  const child = line(p?.child, 40), age = count(p?.age, 12), children = count(p?.children, PARTY.most), adults = count(p?.adults, 100);
  if (!child) errors.child = 'Enter the birthday child’s first name.';
  if (!(age >= 1)) errors.age = 'Enter the age they are turning.';
  if (!(children >= 1)) errors.children = `Enter how many children, up to ${PARTY.most}.`;
  if (Number.isNaN(adults)) errors.adults = 'Enter a number, up to 100.';
  const pack = PARTY.packages.some(x => x.id === p?.pack) ? p.pack : p?.pack === 'help' ? 'help' : null, theme = PARTY.themes.some(x => x.id === p?.theme) ? p.theme : p?.theme === 'help' ? 'help' : null;
  if (!pack) errors.pack = 'Choose a package, or “Help me choose”.';
  if (!theme) errors.theme = 'Choose a theme, or “Not sure yet”.';
  const extras = PARTY.extras.filter(x => x.id !== 'adult' && p?.extras?.includes?.(x.id)).map(x => x.id);
  return { errors, clean: { branch: undecided ? 'help' : b?.id, day: p?.day, time: p?.time, flexible: p?.flexible === true, child, age, children, adults, pack, theme, extras, note: line(p?.note, 600), ...person(p, errors), reply: p?.reply === 'call' ? 'call' : 'whatsapp', language: p?.language === 'ar' ? 'ar' : 'en', source: source(p?.source) } };
}
function person(o, errors) {
  const name = line(o?.name, 80), phone = mobile(o?.mobile), mail = o?.email ? email(o.email) : null;
  if (name.length < 2) errors.name = 'Enter your name.';
  if (!phone) errors.mobile = 'Enter a mobile number, such as 050 123 4567.';
  if (o?.email && !mail) errors.email = 'That email address does not look right.';
  return { name, mobile: phone, email: mail, news: o?.news === true };
}

// ---- what a birthday request says, in words: for WhatsApp, and for the branch
// What a party would cost, or null: prices are not shown at the moment, or something is still open.
export function partyTotal(p) {
  const price = PARTY.packages.find(x => x.id === p.pack)?.price, cost = id => PARTY.extras.find(x => x.id === id)?.price ?? 0;
  if (!price || !(p.children > 0) || !/^\d{4}-\d\d-\d\d$/.test(p.day ?? '')) return null;
  const child = price[PARTY.weekend.includes(weekday(p.day)) ? 'weekend' : 'weekday'];
  return { child, total: Math.max(p.children, PARTY.from) * child + (p.adults || 0) * cost('adult') + (p.extras ?? []).reduce((n, x) => n + cost(x), 0) };
}
export function partyWords(p, ref) {
  const b = branch(p.branch), name = (list, id, none) => list.find(x => x.id === id)?.name ?? none;
  return [
    `Hello Orange Wheels, I would like to ask about a birthday party.`, '',
    `Branch: ${b ? `${b.name}, ${b.city}` : 'please help me choose'}`,
    `Date: ${sayDay(p.day)}${p.flexible ? ' (I can move a day or two)' : ''}`,
    `Start: ${/^\d/.test(p.time) ? sayTime(p.time) : p.time}`,
    `Birthday child: ${p.child}, turning ${p.age}`,
    `Children: ${p.children}${p.adults ? `, extra adults: ${p.adults}` : ''}`,
    `Package: ${name(PARTY.packages, p.pack, 'please help me choose')}`,
    `Theme: ${name(PARTY.themes, p.theme, 'not sure yet')}`,
    ...(p.extras.length ? [`Also: ${p.extras.map(x => name(PARTY.extras, x).toLowerCase()).join(', ')}`] : []),
    ...(p.note ? [`Note: ${p.note}`] : []), ...(partyTotal(p) ? [`Estimate on the website: ${aed(partyTotal(p).total)}`] : []), '',
    `My name: ${p.name}`, `Mobile: ${p.mobile}`, ...(p.email ? [`Email: ${p.email}`] : []),
    `Please ${p.reply === 'call' ? 'call me' : 'reply here'}${p.language === 'ar' ? ', in Arabic if possible' : ''}.`,
    ...(ref ? ['', `Ref ${ref}`] : []),
  ].join('\n');
}
