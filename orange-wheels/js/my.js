// A pass with its QR code, or all of them after signing in with a code sent by email.
import { menu } from './menu.js';
import { marketing, track } from './marketing.js';
import { api, can, DEMO } from './api.js';
import { $, el, tell, failed, keep, busy } from './form.js';
import { branch, partsOf, sayDay, today, aed, email as asEmail, ITEMS } from './rules.js';
import { status, parse } from './hours.js';
import qrcode from './lib/qrcode.js';

menu(); marketing();
const PASS = /^OW-[0-9A-Z]{8}\.[\w-]{16}$/, SAVED = 'ow-passes', only = id => { for (const x of ['pass', 'ask-code', 'give-code', 'passes']) $(x).hidden = x !== id; };
// Kept on this phone, so that a pass also opens where there is no signal.
const saved = p => { try { const all = JSON.parse(localStorage.getItem(SAVED)) ?? {}; if (typeof p === 'string') return all[p]; all[p.token] = p; localStorage.setItem(SAVED, JSON.stringify(Object.fromEntries(Object.entries(all).filter(([, x]) => x.day >= today(new Date(Date.now() - 864e5)))))); } catch { /* not allowed here */ } return null; };

function code(text) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  const n = qr.getModuleCount(), q = 4; let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + q} ${y + q}h1v1h-1z`;
  const box = el('div'); box.innerHTML = `<svg viewBox="0 0 ${n + 2 * q} ${n + 2 * q}" role="img" aria-label="QR code of this pass" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${n + 2 * q}v${n + 2 * q}H0z"/><path fill="#000" d="${d}"/></svg>`;
  return box.firstChild;
}
function draw(p, offline) {
  const b = branch(p.branch), day = today(new Date(), 3), left = ['children', 'babies', 'adults'].map(k => p[k] - p.used[k]), kids = left[0] + left[1], over = p.day < day, off = p.status !== 'paid' || over || left.every(n => n <= 0);
  const says = p.status === 'refunded' ? 'This pass was refunded' : p.status !== 'paid' ? 'Not paid yet' : left.every(n => n <= 0) ? 'Used. We hope it was fun!' : over ? 'This day is over' : p.day === day ? 'Good today' : `For ${sayDay(p.day, { year: undefined })}`;
  const part = partsOf(b, p.day, new Date(0)).find(x => x.id === p.part), row = (k, v) => el('div', {}, el('dt', {}, k), el('dd', {}, v));
  $('my-title').textContent = 'Your play pass';
  $('pass').replaceChildren(el('article', { className: 'ticket' + (off ? ' off' : '') }, el('header', {}, el('h2', {}, `Orange Wheels ${b.name}`), el('p', {}, says)),
    el('div', { className: 'code' }, code(new URL('#' + p.token, location.href).href), el('p', { className: 'number' }, p.id)),
    el('dl', {}, row('Day', sayDay(p.day)), ...(part ? [row('Roughly', `${part.name}, any time is fine`)] : []), ...Object.entries(p.items).map(([i, n]) => row(ITEMS[i].name, `× ${n}`)), row('Name', p.name), row('Paid', aed(p.total)), ...(kids + left[2] < p.children + p.babies + p.adults && !off ? [row('Still to come in', `${kids} ${kids === 1 ? 'child' : 'children'}${left[2] ? `, ${left[2]} extra ${left[2] === 1 ? 'adult' : 'adults'}` : ''}`)] : []))),
  ...(offline ? [el('p', { className: 'hint' }, 'Shown from this phone, without a connection.')] : []), ...(off ? [] : [el('p', { className: 'lead' }, 'Show this at the desk. Turn your screen up bright, and we give you the wristbands.')]),
  el('p', { className: 'acts' }, el('a', { className: 'btn plain', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`Orange Wheels ${b.name} ${b.city}`) }, 'Directions'), el('a', { className: 'more', href: 'https://wa.me/971800672643?text=' + encodeURIComponent(`Hello Orange Wheels, I have a question about my play pass ${p.id}.`) }, 'Something wrong? Ask us')));
  if (DEMO) $('pass').append(el('p', { className: 'hint' }, 'In this preview you can be the desk too: ', el('a', { href: '../../staff/index.html#' + p.id }, 'let this family in'), '. The PIN is 2468.'));
  if (p.day === day && p.status === 'paid' && !off) { const s = status(parse(b.hours), new Date()); $('pass').querySelector('header p').textContent = `Good today. ${s.text}`; }
  only('pass');
}
async function open(token) {
  failed();
  try {
    const p = await api('POST', '/pass', { token }); draw(p); saved(p);
    const buying = keep('ow-buying');
    if (buying?.id === p.id && p.status === 'paid') { keep('ow-buying', null); keep('ow-pass-wish', null); track('purchase', { transaction_id: p.id, value: p.total, currency: 'AED', items: Object.entries(p.items).map(([id, quantity]) => ({ item_id: id, item_name: ITEMS[id].name, price: ITEMS[id].price, quantity })) }); }
  } catch (err) { const p = err.status === 404 ? null : saved(token); if (p) draw(p, true); else { failed(err.error ?? 'That did not work.'); await mine(); } }
}
async function mine() {
  $('my-title').textContent = 'My passes';
  if (!(await can()).server && !DEMO) { only('none'); failed('Passes are not on sale online yet. Walk in as usual and pay at the desk.'); return; }
  try {
    const { email, passes } = await api('GET', '/passes'), out = el('button', { type: 'button', className: 'link' }, 'Sign out');
    out.addEventListener('click', async () => { await api('POST', '/logout', {}); mine(); });
    const list = el('div', { className: 'pass-list' }, ...passes.map(p => { const b = el('button', { type: 'button' }, el('span', {}, el('strong', {}, branch(p.branch).name), sayDay(p.day)), el('span', {}, p.status === 'refunded' ? 'Refunded' : p.used.children + p.used.babies >= p.children + p.babies ? 'Used' : p.day < today(new Date(), 3) ? 'Over' : 'Open it')); b.addEventListener('click', () => { location.hash = p.token; }); return b; }));
    $('passes').replaceChildren(el('p', { className: 'lead' }, `Signed in as ${email}. `, out), passes.length ? list : el('p', { className: 'lead' }, 'There are no passes for this address yet.')); only('passes');
  } catch (err) { if (err.status === 401) only('ask-code'); else { only('ask-code'); failed(err.error); } }
}
let asked = '';
$('ask-code').addEventListener('submit', async e => {
  e.preventDefault(); const b = e.submitter ?? e.target.querySelector('.btn'), to = asEmail($('email').value);
  if (!tell(e.target, to ? {} : { email: 'Enter the email address you bought with.' }) || b.getAttribute('aria-disabled') === 'true') return;
  busy(b, true, 'Sending…'); failed();
  try { await api('POST', '/code', { email: to }); asked = to; $('to').textContent = to; only('give-code'); $('code').value = ''; $('code').focus(); if (DEMO) failed('In this preview no email is sent. The code is 123456.'); } catch (err) { failed(err.error); }
  busy(b, false);
});
$('give-code').addEventListener('submit', async e => {
  e.preventDefault(); const b = e.target.querySelector('.btn'), code = $('code').value.replace(/\D/g, '');
  if (!tell(e.target, code.length === 6 ? {} : { code: 'The code has six digits.' }) || b.getAttribute('aria-disabled') === 'true') return;
  busy(b, true, 'One moment…'); failed();
  try { await api('POST', '/login', { email: asked, code }); await mine(); } catch (err) { failed(err.error); $('code').select(); }
  busy(b, false);
});
$('again').addEventListener('click', () => { failed(); only('ask-code'); $('email').focus(); });
const start = () => { const t = decodeURIComponent(location.hash.slice(1)); if (PASS.test(t)) open(t); else if (t.startsWith('OW-')) { failed('This link is not complete. Open it again from the email we sent you.'); mine(); } else mine(); };
addEventListener('hashchange', start);
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('pass').hidden) start(); }); // After the desk has scanned it.
start();
