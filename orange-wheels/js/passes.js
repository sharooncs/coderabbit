// The pass shop: where, which day, how long, who. Everything is chosen already where that is possible, so that often only
// "Pay" is left. Name, email and number come from the payment page.
import { menu } from './menu.js';
import { marketing, track, source } from './marketing.js';
import { api, can, DEMO } from './api.js';
import { lang, t, many, comma } from './say.js';
import { $, el, steppers, tell, failed, chips, keep, lasting, busy, isBusy, num, myBranch, mark, again } from './form.js';
import { checkPass, priceOf, passDays, openFor, branch, sellsPasses, hoursOn, clock, hourNow, today, addDays, sayDay, aed, ITEMS, BRANCHES } from './rules.js';

menu(); marketing();
const form = $('shop'), pay = $('pay'), KINDS = Object.values(ITEMS), baby = KINDS.find(i => i.pass === 'baby').id, adult = KINDS.find(i => i.pass === 'adult').id;
const some = o => Object.fromEntries(Object.entries(o).filter(([, n]) => n !== 0)); // NaN stays, and is refused.
const read = () => { const f = new FormData(form), chip = f.get('days'); return { branch: f.get('branch'), day: (chip === 'other' ? f.get('day') : chip) ?? '', items: some({ [f.get('long')]: num('kids'), [baby]: num('babies'), [adult]: num('extra') }) }; };

let drawn = '', say = '';
function days(want) { // The next days that this branch is open. Drawn again when the day changes under an open page.
  const { first, last } = passDays(new Date()), b = branch($('branch').value), good = d => !b || openFor(b, d) >= 1, list = [0, 1, 2, 3, 4, 5].map(n => addDays(first, n)).filter(good).slice(0, 4);
  const fits = want >= first && want <= last && good(want), gone = Boolean(want) && want > first && !fits, picked = fits ? want : gone ? null : list[0], other = picked && !list.includes(picked), // Never another day behind their back.
    n = d => (d === first ? 'Today' : d === addDays(first, 1) ? 'Tomorrow' : sayDay(d, { weekday: 'long', day: undefined, month: undefined, year: undefined }));
  $('days').replaceChildren(...chips('days', [...list.map(d => ({ id: d, name: n(d), hours: sayDay(d, { weekday: undefined, month: 'short', year: undefined }) })), { id: 'other', name: 'Another day', hours: 'choose' }], other ? 'other' : picked)); say = gone ? t(`${b.name} is closed on ${sayDay(want, { year: undefined })}. Choose another day.`) : ''; { const p = $('day-wrong'); p.textContent = say; p.hidden = !say; p.closest('.field').classList.toggle('bad', Boolean(say)); }
  $('day').min = first; $('day').max = last; $('day').hidden = !other; if (other) $('day').value = picked;
  drawn = first;
}
function draw() {
  const p = read(), wrong = Object.values(p.items).some(Number.isNaN), sum = wrong ? null : priceOf(p.items), b = branch(p.branch), h = b && p.day && p.day === today() ? hoursOn(b, p.day) : null, left = h ? h[1] - hourNow(new Date()) : 99;
  $('total').textContent = sum ? aed(sum.total) : '';
  const n = sum ? sum.children + sum.babies : 0, long = sum?.children ? ITEMS[new FormData(form).get('long')].name.toLowerCase() : '';
  $('what').textContent = [n && `${many(n, 'child')}${long && !sum.babies ? comma() + long : ''}`, b?.name, p.day && (p.day === today() ? t('today') : sayDay(p.day, { weekday: 'short', month: 'short', year: undefined }))].filter(Boolean).join(comma());
  if (!isBusy(pay)) pay.textContent = t('Pay');
  if (left < 3) tellDay(`${b.name} closes at ${clock(h[1])} today.`); else tellDay('');
}
const tellDay = words => { let p = $('closing'); if (!p) { p = el('p', { className: 'hint', id: 'closing', role: 'status' }); $('day').after(p); } words = t(words); if (p.textContent !== words) p.textContent = words; };
const save = () => keep('ow-wish', { ...read(), long: new FormData(form).get('long'), who: ['kids', 'babies', 'extra'].map(i => $(i).value || '0'), wish: mark() });
const check = t => { const f = t.closest('.bad'); if (f) tell(form, checkPass(read()).errors, f.closest('[data-field=items]') ?? f.parentElement, false); };

let touched = 0; form.addEventListener('pointerdown', () => { touched = Date.now(); }); // By finger or mouse the calendar opens at once. With the keyboard they go on by themselves.
form.addEventListener('input', e => {
  const n = e.target.name;
  if (n === 'branch') { myBranch(e.target.value || null); days(read().day); }
  if (n === 'days') { say = ''; $('day').hidden = e.target.value !== 'other'; if (!$('day').hidden && Date.now() - touched < 1500) { $('day').focus(); try { $('day').showPicker?.(); } catch { /* only after a tap */ } } }
  check(e.target); draw(); save();
});
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (isBusy(pay)) return;
  if (drawn !== today()) days(read().day);
  const p = read(), { errors, clean } = checkPass(p);
  if (!tell(form, errors)) return;
  busy(pay, true, 'One moment…'); failed(); myBranch(clean.branch);
  try {
    const o = await api('POST', '/orders', { ...p, lang, source: source() });
    if (o.total !== clean.total) { busy(pay, false); failed('Our prices have just changed. Load this page again to see them.'); return; }
    keep('ow-buying', { id: o.id, total: o.total, items: clean.items }); lasting('ow-family', { who: ['kids', 'babies', 'extra'].map(i => $(i).value || '0'), long: new FormData(form).get('long') });
    track('begin_checkout', { value: o.total, currency: 'AED', branch: clean.branch, items: Object.entries(clean.items).map(([id, quantity]) => ({ item_id: id, item_name: ITEMS[id].name, price: ITEMS[id].price, quantity })) });
    if (DEMO) { busy(pay, false); pretend(o); } else location.href = o.pay; // The button stays as it is until the payment page is there.
  } catch (err) { busy(pay, false); if (!err.errors || tell(form, err.errors)) failed(err.error ?? 'That did not work.'); }
});
// In a preview: where the payment provider's page would be.
function pretend(o) {
  const mail = el('input', { type: 'email', id: 'their-mail', value: 'parent@example.com' }), yes = el('button', { type: 'button', className: 'btn' }, `Pretend to pay ${aed(o.total)}`), no = el('button', { type: 'button', className: 'btn plain' }, 'Go back');
  const box = el('section', { className: 'sent', id: 'pretend' }, el('h2', { tabIndex: -1 }, 'Here you would pay'), el('p', { className: 'lead' }, 'On the real website, this is the payment provider’s secure page: Apple Pay, Google Pay or a card. In this preview no money is taken.'), el('div', { className: 'field' }, el('label', { htmlFor: 'their-mail' }, 'Email'), mail), el('p', { className: 'acts' }, yes, no));
  yes.addEventListener('click', async () => { const { token } = await api('POST', '/pay', { id: o.id, email: mail.value }); location.href = form.closest('main').querySelector('.lead a').href + '#' + token; });
  no.addEventListener('click', () => { box.remove(); form.hidden = false; pay.focus(); });
  form.hidden = true; form.after(box); box.querySelector('h2').focus(); scrollTo(0, 0);
}
// Back from paying, but the payment has not come through to us yet: we look again, for a minute.
async function waiting(id) {
  form.hidden = true; failed('We are checking your payment. This takes a few seconds, please stay here.');
  for (let n = 0; n < 20; n++) { try { const r = await api('GET', '/pay/state?order=' + encodeURIComponent(id)); if (r.odd) { failed(`Something is not right with this payment, so there is no pass yet. Please call 800 ORANGE and give them this number: ${id}. Do not pay twice.`); return; } if (r.paid) { location.replace('/api/pay/back?order=' + encodeURIComponent(id)); return; } } catch { /* try again */ } await new Promise(r => setTimeout(r, 3000)); }
  failed('Your payment has not come through to us yet. If you did pay, your pass arrives by email in a few minutes. Please do not pay twice. Questions? Call 800 ORANGE.');
}

// ---- the start
const wish = mark(), kept = keep('ow-wish'), family = lasting('ow-family'), linked = sellsPasses(branch(wish)) && (!again() || wish !== kept?.wish) ? wish : null, at = linked ?? kept?.branch ?? myBranch();
if (sellsPasses(branch(at))) $('branch').value = at;
const who = kept?.who ?? family?.who, long = kept?.long ?? family?.long;
if (Array.isArray(who)) ['kids', 'babies', 'extra'].forEach((i, n) => { $(i).value = who[n]; });
for (const r of form.querySelectorAll('[name=long]')) if (r.value === long) r.checked = true;
days(kept?.day); const fit = steppers(form, i => { check(i); draw(); save(); }); draw();
const fresh = () => { if (!document.hidden && !form.hidden) { if (drawn !== today()) days(read().day); fit(); draw(); } };
document.addEventListener('visibilitychange', fresh); setInterval(fresh, 60e3);
addEventListener('pageshow', e => { if (e.persisted) { busy(pay, false); fresh(); } });
// Somebody with a pass for today may only be looking for it.
const have = Object.values(lasting('ow-passes') ?? {}).filter(p => p.day === today() && p.status === 'paid' && p.used.children + p.used.babies < p.children + p.babies)[0];
if (have) { $('have').append(t(`You have a pass for today at ${branch(have.branch)?.name ?? have.branch}.`), ' ', el('a', { href: form.closest('main').querySelector('.lead a').href + '#' + have.token }, 'Open it')); $('have').hidden = false; }
const paying = wish.startsWith('waiting-'); if (paying) waiting(wish.slice(8));
form.hidden = paying; // At once. Whether passes are sold is only a formality, and is known a moment later.
if (wish === 'cancelled') failed('You did not pay, and nothing was taken. Your choices are still here.');
const bar = document.querySelector('.paybar'), tall = () => bar.classList.toggle('still', bar.offsetHeight > innerHeight * .28); addEventListener('resize', tall); document.fonts?.ready.then(tall); tall(); // Very large letters: the bar would hide the form.
if (!paying) try { const { passes } = await can(); if (!passes || !BRANCHES.some(sellsPasses)) { form.hidden = true; $('closed').hidden = false; document.querySelector('h1').textContent = t('Play passes'); document.querySelector('.ask .lead').hidden = true; } } catch { /* No connection: they are told when they press Pay. */ }
