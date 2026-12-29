// A pass with its QR code. The ones bought on this phone are here at once, without signing in and without a connection.
// Others come after signing in with a code sent by email.
import { menu } from './menu.js';
import { marketing, track } from './marketing.js';
import { api, can, DEMO } from './api.js';
import { $, el, tell, failed, keep, lasting, busy, isBusy, fill } from './form.js';
import { branch, hoursOn, hourNow, today, addDays, sayDay, status, aed, email as asEmail, ITEMS } from './rules.js';
import qrcode from './lib/qrcode.js';

// The address of a pass is a key to it. It is taken out of the address bar before anything else runs, so that no
// marketing tag and no screenshot of the browser can carry it off.
const PASS = /^OW-[0-9A-Z]{8}\.[\w-]{16}$/;
let mark = ''; const take = () => { try { mark = decodeURIComponent(location.hash.slice(1)); } catch { mark = 'OW-'; } if (location.hash) history.replaceState(history.state, '', location.pathname); };
take(); menu(); marketing();

const PARTS = ['pass', 'passes', 'ask-code', 'give-code'], show = (...ids) => { for (const x of PARTS) $(x).hidden = !ids.includes(x); };
const head = (text, focus) => { $('my-title').textContent = text; document.title = text + ' | Orange Wheels'; if (focus) { $('my-title').focus({ preventScroll: true }); scrollTo(0, 0); } };
const saved = () => lasting('ow-passes') ?? {}, put = all => lasting('ow-passes', Object.fromEntries(Object.entries(all).filter(([, x]) => x.day >= addDays(today(), -1))));
const name = id => { const n = ITEMS[id]?.name ?? id; return n.replace(/^Each (.)/, (_, a) => a.toUpperCase()); };

function code(text) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 4; let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + q} ${y + q}h1v1h-1z`;
  const box = el('div'); box.innerHTML = `<svg viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" role="img" aria-label="QR code of this pass" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 2 * q}v${n + 2 * q}H0z"/><path fill="#000" d="${d}"/></svg>`;
  return box.firstChild;
}
// What a pass is worth right now: { on: it still opens the door, says }.
function state(p) {
  const b = branch(p.branch), day = today(), h = b ? hoursOn(b, p.day) : null, night = p.day === addDays(day, -1) && h?.[1] > 24 && hourNow(new Date()) < h[1] - 24;
  if (p.status === 'refunded') return { on: false, says: 'Refunded' };
  if (p.status !== 'paid') return { on: false, says: 'Not paid yet' };
  if (['children', 'babies', 'adults'].every(k => p.used[k] >= p[k])) return { on: false, says: 'Used. We hope it was fun!' };
  if ((p.day < day && !night) || (p.day === day && h && hourNow(new Date()) >= h[1])) return { on: false, says: 'This day is over' };
  if (p.day > day) return { on: true, later: true, says: `For ${sayDay(p.day, { year: undefined })}` };
  return { on: true, says: `Good today. ${b ? status(b, new Date()).text : ''}` };
}
const link = p => new URL('#' + p.token, location.href).href;
function draw(p, offline, focus) {
  const b = branch(p.branch) ?? { name: p.branch, city: '' }, s = state(p), kids = p.children + p.babies - p.used.children - p.used.babies, adults = p.adults - p.used.adults, came = p.used.children + p.used.babies + p.used.adults > 0, row = (k, v) => el('div', {}, el('dt', {}, k), el('dd', {}, v));
  const share = el('button', { type: 'button', className: 'btn plain' }, 'Send it to someone');
  share.addEventListener('click', async () => {
    const text = `Play pass for Orange Wheels ${b.name}, ${sayDay(p.day)}. Show the code at the desk:`;
    try { if (navigator.share) await navigator.share({ title: 'Orange Wheels play pass', text, url: link(p) }); else { await navigator.clipboard.writeText(`${text} ${link(p)}`); share.textContent = 'Link copied'; } } catch { /* They changed their mind. */ }
  });
  const news = el('input', { type: 'checkbox', checked: Boolean(p.news) });
  news.addEventListener('change', () => api('POST', '/news', { token: p.token, news: news.checked }).then(() => put({ ...saved(), [p.token]: { ...p, news: news.checked } }), () => { news.checked = !news.checked; }));
  head('Your play pass', focus);
  fill($('pass'), el('article', { className: 'ticket' + (s.on ? '' : ' off') }, el('header', {}, el('h2', {}, `Orange Wheels ${b.name}`), el('p', { role: 'status' }, s.says)),
    el('div', { className: 'code' }, code(link(p)), el('p', { className: 'number' }, p.id)),
    el('dl', {}, row('Day', sayDay(p.day)), ...Object.entries(p.items).map(([i, n]) => row(name(i), `× ${n}`)), ...(p.name ? [row('Name', p.name)] : []), row('Paid', aed(p.total)), ...(p.back ? [row('Refunded', aed(p.back))] : []), ...(came && s.on ? [row('Still to come in', [kids && `${kids} ${kids === 1 ? 'child' : 'children'}`, adults && `${adults} extra ${adults === 1 ? 'adult' : 'adults'}`].filter(Boolean).join(', '))] : []))),
  s.on && el('p', { className: 'lead' }, 'Show this at the desk, with the screen turned up bright, and get your wristbands. Your play time starts then.'),
  el('p', { className: 'acts' }, s.on && share, s.on && el('a', { className: 'btn plain', href: b.map || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`Orange Wheels ${b.name} ${b.city}`) }, 'Directions'), !s.on && el('a', { className: 'btn', href: '../' + location.href.slice(location.href.lastIndexOf('/') + 1).replace(/#.*/, '') }, 'Buy the same again')),
  el('p', {}, el('a', { className: 'more', href: 'https://wa.me/971800672643?text=' + encodeURIComponent(`Hello Orange Wheels, I have a question about my play pass ${p.id}.`) }, s.later ? 'Need another day? Ask us' : 'Something wrong? Ask us')),
  !offline && s.on && el('label', { className: 'check' }, news, el('span', {}, 'Send me offers and events now and then')),
  offline && el('p', { className: 'hint' }, 'Shown from this phone, without a connection.'),
  DEMO && el('p', { className: 'hint' }, 'In this preview you can be the desk too: ', el('a', { href: '../../staff/index.html#' + p.id }, 'let this family in'), '. The PIN is 246810.'));
  show('pass'); $('more-passes').hidden = !s.on;
}
async function open(token, focus) {
  failed(); const old = saved()[token]; if (old) draw(old, false, focus); // At once, and then as the server knows it.
  try {
    const p = await api('POST', '/pass', { token }); put({ ...saved(), [p.token]: p }); draw(p, false, focus);
    const buying = keep('ow-buying');
    if (buying?.id === p.id && p.status === 'paid') track('purchase', { transaction_id: p.id, value: p.total, currency: 'AED', items: Object.entries(p.items).map(([id, quantity]) => ({ item_id: id, item_name: name(id), price: ITEMS[id]?.price, quantity })) }, () => { keep('ow-buying', null); keep('ow-wish', null); });
  } catch (err) {
    if (err.status === 404 && !err.away) { const all = saved(); delete all[token]; put(all); show(); failed(err.error); await mine(focus); } else if (old) draw(old, true, focus);
    else { show(); head('Your play pass', focus); failed(`${err.error ?? 'That did not work.'} Your pass is ${token.split('.')[0]}: the desk can also type that in. `); const again = el('button', { type: 'button', className: 'link' }, 'Try again'); again.addEventListener('click', () => open(token, true)); $('failed').append(again); addEventListener('online', () => { if ($('pass').hidden) open(token, true); }, { once: true }); }
  }
}
// All of them: from this phone, and from the server when somebody is signed in.
async function mine(focus) {
  head('My passes', focus); let who = null, list = Object.values(saved());
  try { const r = await api('GET', '/passes'); who = r.email; const ids = new Set(r.passes.map(p => p.id)); list = [...r.passes, ...list.filter(p => !ids.has(p.id))]; } catch (err) { if (err.status !== 401) { if (!list.length) { const none = await can().then(c => !c.passes, () => false); failed(none ? 'Passes are not on sale online yet. Walk in as usual and pay at the desk.' : err.error); if (none) { show(); return; } } } }
  list.sort((a, b) => state(b).on - state(a).on || (state(a).on ? a.day.localeCompare(b.day) : b.day.localeCompare(a.day)));
  const out = el('button', { type: 'button', className: 'link' }, 'Sign out');
  out.addEventListener('click', async () => { try { await api('POST', '/logout', {}); lasting('ow-passes', null); failed(); mine(true); } catch (err) { failed('You are still signed in. ' + (err.error ?? '')); } }); // Also off this phone: it may not be theirs.
  fill($('passes'), who && el('p', {}, `Signed in as ${who}. `, out), list.length ? el('ul', { className: 'pass-list' }, ...list.map(p => { const b = el('button', { type: 'button' }, el('span', {}, el('strong', {}, branch(p.branch)?.name ?? p.branch), sayDay(p.day)), el('span', {}, state(p).on ? 'Open' : state(p).says.split('.')[0])); b.addEventListener('click', () => { history.pushState({ pass: p.token }, ''); open(p.token, true); }); return el('li', {}, b); })) : who && el('p', { className: 'lead' }, 'There are no passes for this address yet.'));
  $('ask-title').textContent = list.length ? 'Bought on another phone?' : 'Where are my passes?';
  show(...(who || list.length ? ['passes'] : []), ...(who ? [] : ['ask-code'])); $('more-passes').hidden = false;
  return { who, list };
}
let asked = '';
async function send(to, b) {
  if (isBusy(b)) return;
  busy(b, true, 'Sending…'); failed();
  try { await api('POST', '/code', { email: to }); asked = to; $('to').textContent = to; show('give-code'); $('code').value = ''; $('code').focus(); if (DEMO) failed('In this preview no email is sent. The code is 123456.'); } catch (err) { failed(err.error); }
  busy(b, false);
}
$('ask-code').addEventListener('submit', e => { e.preventDefault(); const to = asEmail($('email').value); if (tell(e.target, to ? {} : { email: $('email').value.trim() ? 'That email address does not look right.' : 'Enter the email address you paid with.' })) send(to, e.target.querySelector('.btn')); });
$('resend').addEventListener('click', e => send(asked, e.currentTarget));
$('give-code').addEventListener('submit', async e => {
  e.preventDefault(); const b = e.target.querySelector('.btn'), code = $('code').value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
  if (!tell(e.target, code.length === 6 ? {} : { code: 'The code has six digits.' }) || isBusy(b)) return;
  busy(b, true, 'One moment…'); failed();
  try { await api('POST', '/login', { email: asked, code }); const r = await mine(true); if (r && !r.who) failed('Your browser did not keep you signed in. Allow cookies for this website, or open the link in the email we sent you after paying.'); } catch (err) { failed(err.error); $('code').select(); }
  busy(b, false);
});
$('again').addEventListener('click', () => { failed(); show('ask-code'); $('email').focus(); });

async function start(focus) {
  const token = PASS.test(mark) ? mark : history.state?.pass;
  if (token) { history.replaceState({ pass: token }, ''); return open(token, focus); }
  if (mark.startsWith('OW-')) failed('This link is not complete. Open it again from the email we sent you.');
  // One pass that is good today, and nothing else to choose from: that is the one they came for.
  const now = Object.values(saved()).filter(p => state(p).on); if (now.length === 1 && !state(now[0]).later && !mark) return open(now[0].token, focus);
  return mine(focus);
}
addEventListener('hashchange', () => { take(); if (mark) start(true); });
addEventListener('popstate', e => { mark = ''; failed(); if (e.state?.pass) open(e.state.pass, true); else mine(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('pass').hidden && history.state?.pass) open(history.state.pass); }); // After the desk has scanned it.
start();
if (!DEMO && 'serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register(new URL('sw.js', location.href)).catch(() => {}); // Keeps this page for when there is no signal.
