// The pass shop. No time slots: a branch, a day, a rough time and who is coming.
import { menu } from './menu.js';
import { marketing, track, source } from './marketing.js';
import { api, can, DEMO } from './api.js';
import { $, el, steppers, tell, failed, chips, keep, busy } from './form.js';
import { checkPass, priceOf, passDays, partsOf, branch, addDays, sayDay, aed, ITEMS } from './rules.js';

menu(); marketing();
const form = $('shop'), items = Object.keys(ITEMS), pay = $('pay');
const count = id => Number($(id).value.replace(/\D/g, '')) || 0;
function read() {
  const f = new FormData(form), chip = f.get('days');
  return { branch: f.get('branch'), day: chip === 'other' ? f.get('day') : chip, part: f.get('part'), items: Object.fromEntries(items.map(i => [i, count(i)]).filter(([, n]) => n)), name: f.get('name'), mobile: f.get('mobile'), email: f.get('email'), agreed: f.has('agreed'), news: f.has('news') };
}
function days(picked) {
  const { first, last } = passDays(new Date()), list = [0, 1, 2, 3, 4].map(n => addDays(first, n)).map((d, n) => ({ id: d, name: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : sayDay(d, { weekday: 'long', day: undefined, month: undefined, year: undefined }), hours: sayDay(d, { weekday: undefined, month: 'short', year: undefined }) }));
  const other = picked && !list.some(d => d.id === picked);
  $('days').replaceChildren(...chips('days', [...list, { id: 'other', name: 'Another day', hours: 'choose' }], other ? 'other' : picked));
  $('day').min = first; $('day').max = last; $('day').hidden = !other; if (other) $('day').value = picked;
}
function parts() {
  const p = read(), b = branch(p.branch), list = b && /^\d{4}-\d\d-\d\d$/.test(p.day ?? '') ? partsOf(b, p.day) : null, picked = list?.some(x => x.id === p.part) ? p.part : list?.length === 1 ? list[0].id : null;
  $('parts').replaceChildren(...(list?.length ? chips('part', list, picked) : [el('p', { className: 'hint' }, list ? `${b.name} is closing for today. Choose another day.` : 'Choose a branch and a day first.')]));
}
function sum() {
  const { total } = priceOf(read().items);
  $('total').textContent = aed(total); if (!pay.dataset.words) pay.textContent = total ? `Pay ${aed(total)}` : 'Pay';
}
const remember = () => keep('ow-pass-wish', { ...read(), agreed: false });
form.addEventListener('input', e => {
  if (e.target.name === 'days') { $('day').hidden = e.target.value !== 'other'; if (!$('day').hidden) { $('day').focus(); try { $('day').showPicker?.(); } catch { /* only after a tap */ } } }
  if (['branch', 'days', 'day'].includes(e.target.name)) parts();
  const f = e.target.closest('[data-field]'); if (f?.classList.contains('bad')) tell(f.parentElement, { [f.dataset.field]: checkPass(read()).errors[f.dataset.field] }, f);
  sum(); remember();
});
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (pay.getAttribute('aria-disabled') === 'true') return;
  const p = read(), { errors, clean } = checkPass(p);
  if (!tell(form, errors)) return;
  busy(pay, true, 'One moment…'); failed();
  try {
    const o = await api('POST', '/orders', { ...p, source: source() });
    if (o.total !== clean.total) throw { error: 'The price has changed since this page was opened. Please load it again.' };
    keep('ow-buying', { id: o.id, total: o.total, items: clean.items });
    track('begin_checkout', { value: o.total, currency: 'AED', branch: clean.branch });
    if (DEMO) pretend(o); else location.href = o.pay;
  } catch (err) { if (!err.errors || tell(form, err.errors)) failed(err.error ?? 'That did not work.'); }
  busy(pay, false); pay.setAttribute('aria-disabled', 'false'); sum();
});
// In a preview: where the payment provider's page would be.
function pretend(o) {
  const yes = el('button', { type: 'button', className: 'btn' }, `Pretend to pay ${aed(o.total)}`), no = el('button', { type: 'button', className: 'btn plain' }, 'Go back');
  const box = el('section', { className: 'sent', id: 'pretend' }, el('h2', { tabIndex: -1 }, 'Here you would pay'), el('p', { className: 'lead' }, 'On the real website, this is the payment provider’s secure page: card, Apple Pay or Google Pay. In this preview no money is taken.'), el('p', { className: 'acts' }, yes, no));
  yes.addEventListener('click', async () => { const { token } = await api('POST', '/pay', { id: o.id }); location.href = form.closest('main').querySelector('.lead a').href + '#' + token; });
  no.addEventListener('click', () => { box.remove(); form.hidden = false; pay.focus(); });
  form.hidden = true; form.after(box); box.querySelector('h2').focus(); scrollTo(0, 0);
}

const mark = location.hash.slice(1), kept = keep('ow-pass-wish') ?? {};
if (branch(mark) && branch(mark).passes !== false) kept.branch = mark;
for (const k of ['branch', 'name', 'mobile', 'email']) if (kept[k]) $(k).value = kept[k];
for (const [i, n] of Object.entries(kept.items ?? {})) if (ITEMS[i]) $(i).value = n;
const { first, last } = passDays(new Date());
days(kept.day >= first && kept.day <= last ? kept.day : undefined); parts();
if (kept.part) for (const r of form.querySelectorAll('[name=part]')) if (r.value === kept.part) r.checked = true;
steppers(form, () => { sum(); remember(); if (form.querySelector('[data-field=items].bad')) tell(form, { items: checkPass(read()).errors.items }, form.querySelector('[data-field=items]').parentElement); }); sum();
const { passes } = await can();
form.hidden = !passes; $('closed').hidden = Boolean(passes);
if (passes && mark === 'cancelled') failed('You did not pay, and nothing was taken. Your choices are still here.');
if (mark === 'waiting') failed('Your payment has not come through to us yet. If you did pay, your pass arrives by email in a few minutes. Please do not pay twice.');
