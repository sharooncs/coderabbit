// The birthday planner: four short steps, a picture that follows, and a request at the end. Never a booking.
import { menu } from './menu.js';
import { marketing, track, source } from './marketing.js';
import { api, can, DEMO } from './api.js';
import { $, el, steppers, tell, failed, chips, keep, busy } from './form.js';
import { checkParty, partyTotal, partyWords, partyDays, partyTimes, openOn, branch, sayDay, sayTime, aed } from './rules.js';
import { PARTY } from './data.js';
import { clock } from './hours.js';

menu(); marketing();
const form = $('party'), steps = [...form.querySelectorAll('.step')], LAST = steps.length, PARTS = [{ id: 'morning', name: 'Morning' }, { id: 'afternoon', name: 'Afternoon' }, { id: 'evening', name: 'Evening' }];
const name = (list, id) => list.find(x => x.id === id)?.name;
let step = 1, reached = 1, started = false;

function read() {
  const f = new FormData(form), num = k => Number(f.get(k) || 0);
  return { branch: f.get('branch'), day: f.get('day'), time: f.get('time'), flexible: f.has('flexible'), child: f.get('child'), age: num('age'), children: num('children'), adults: num('adults'), pack: f.get('pack'), theme: f.get('theme'), extras: f.getAll('extras'), note: f.get('note'), name: f.get('name'), mobile: f.get('mobile'), email: f.get('email'), reply: f.get('reply'), language: f.get('language'), news: f.has('news'), website: f.get('website') };
}
function fill(p) {
  for (const [k, v] of Object.entries(p)) for (const i of form.querySelectorAll(`[name="${k}"]`)) if (i.type === 'radio') i.checked = i.value === v; else if (i.type === 'checkbox') i.checked = Array.isArray(v) ? v.includes(i.value) : v === true; else i.value = v ?? '';
}
function times() {
  const p = read(), b = branch(p.branch), box = $('times');
  const list = p.branch === 'help' ? PARTS : b && /^\d{4}-\d\d-\d\d$/.test(p.day) ? partyTimes(b, p.day) : [];
  box.replaceChildren(...(list.length ? chips('time', list, list.some(t => t.id === p.time) ? p.time : null) : [el('p', { className: 'hint' }, 'Choose a branch and a date first.')]));
}

// ---- the picture and the list beside it
const scene = $('scene'), banner = $('banner'), root = scene.src.replace(/[^/]*$/, '');
let shown = 'orange';
function draw() {
  const p = read(), b = branch(p.branch), rows = [], theme = PARTY.themes.some(t => t.id === p.theme) ? p.theme : 'orange';
  if (theme !== shown) {
    shown = theme; scene.classList.add('going');
    const next = new Image(); next.src = root + theme + '.webp';
    next.decode().catch(() => {}).then(() => { if (shown === theme) { scene.src = next.src; scene.classList.remove('going'); write(); } });
  } else write();
  const row = (k, v) => v && rows.push(el('div', {}, el('dt', {}, k), el('dd', {}, v)));
  row('Branch', b?.name ?? (p.branch === 'help' && 'Help me choose'));
  row('Date', p.day && !Number.isNaN(Date.parse(p.day)) && sayDay(p.day, { year: undefined }));
  row('Start', p.time && (/^\d/.test(p.time) ? sayTime(p.time) : name(PARTS, p.time)));
  row('For', p.child.trim() && `${p.child.trim()}, turning ${p.age}`);
  if (reached > 1) row('Children', String(p.children || ''));
  if (p.adults) row('Extra adults', `${p.adults} × AED 25 = ${aed(p.adults * 25)}`);
  row('Package', name(PARTY.packages, p.pack) ?? (p.pack === 'help' && 'Help me choose'));
  row('Theme', name(PARTY.themes, p.theme) ?? (p.theme === 'help' && 'Not sure yet'));
  for (const x of p.extras) row(name(PARTY.extras, x), aed(PARTY.extras.find(e => e.id === x).price));
  const cost = partyTotal(p);
  if (cost) { row('Each child', aed(cost.child)); row('Estimate', aed(cost.total)); }
  $('sum').replaceChildren(...rows);
  $('side-title').textContent = p.child.trim() ? `${p.child.trim()}’s party` : 'Your party';
  $('few').textContent = p.children && p.children < PARTY.from ? `Packages start at ${PARTY.from} children. Ask anyway, and we tell you what is possible.` : '';
  function write() { // On the banner in the picture, where there is one.
    const words = p.child.trim() ? `${p.child.trim()} is ${p.age || '…'}!` : 'Happy birthday!';
    banner.innerHTML = '';
    if (shown === 'orange' || scene.classList.contains('going')) return;
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t.setAttribute('x', 793); t.setAttribute('y', 208); t.setAttribute('font-size', Math.min(48, 540 / Math.max(words.length, 6))); t.textContent = words; banner.append(t);
  }
}

// ---- the steps. Each has its own address, so that Back on a phone goes one step back.
function show(n, focus = true) {
  step = Math.max(1, Math.min(n, reached));
  for (const s of steps) s.hidden = Number(s.dataset.step) !== step;
  $('where').textContent = `Step ${step} of ${LAST}`; $('bar').style.width = `${step / LAST * 100}%`;
  $('back').hidden = step === 1; $('next').textContent = step < LAST ? 'Next' : server ? 'Send my request' : 'Finish';
  failed();
  if (focus) { const h = steps[step - 1].querySelector('h2'); h.focus({ preventScroll: true }); scrollTo(0, Math.max(0, form.getBoundingClientRect().top + scrollY - 110)); }
  draw();
}
const at = () => Number(/^#step-(\d)$/.exec(location.hash)?.[1] ?? 1);
const go = n => { if (at() === n) show(n); else location.hash = 'step-' + n; };
addEventListener('hashchange', () => { if (!form.hidden) show(at()); });
const remember = () => keep('ow-party', { ...read(), website: undefined, reached });

form.addEventListener('input', e => {
  if (!started) { started = true; track('party_start'); }
  if (e.target.name === 'branch' || e.target.name === 'day') times();
  const f = e.target.closest('[data-field]'); if (f?.classList.contains('bad')) tell(f.parentElement, { [f.dataset.field]: checkParty(read()).errors[f.dataset.field] }, f);
  remember(); draw();
});
$('back').addEventListener('click', () => history.length > 1 && at() > 1 ? history.back() : go(step - 1));
form.addEventListener('submit', async e => {
  e.preventDefault();
  if ($('next').getAttribute('aria-disabled') === 'true') return;
  const p = read(), { errors, clean } = checkParty(p);
  if (!tell(form, errors, steps[step - 1])) return;
  if (step < LAST) { reached = Math.max(reached, step + 1); track('party_step', { step: step + 1 }); remember(); go(step + 1); return; }
  const early = steps.findIndex(s => [...s.querySelectorAll('[data-field]')].some(f => errors[f.dataset.field])) + 1;
  if (early) { go(early); setTimeout(() => tell(form, errors, steps[early - 1]), 50); return; }
  if (!server) { done(clean, null); return; }
  busy($('next'), true, 'Sending…'); failed();
  try { const { ref } = await api('POST', '/party', { ...p, source: source() }); done(clean, ref); } catch (err) {
    if (err.errors && !tell(form, err.errors)) return;
    failed(err.error ?? 'That did not work.');
    $('failed').append(' ', el('a', { href: whatsapp(clean) }, 'Send it on WhatsApp instead'));
  } finally { busy($('next'), false); $('next').setAttribute('aria-disabled', 'false'); }
});

const whatsapp = (p, ref) => 'https://wa.me/971800672643?text=' + encodeURIComponent(partyWords(p, ref));
function done(p, ref) {
  const box = $('sent'), b = branch(p.branch), link = el('a', { className: 'btn', href: whatsapp(p, ref), target: '_blank', rel: 'noopener' }, ref ? 'Send it on WhatsApp too' : 'Open WhatsApp and send');
  if (ref) {
    track('generate_lead', { form: 'birthday', branch: p.branch, children: p.children });
    box.replaceChildren(el('h2', { tabIndex: -1 }, 'We have your request'), el('p', { className: 'lead' }, `Thank you, ${p.name.split(' ')[0]}. This is not a booking yet.`),
      el('ol', {}, el('li', {}, `${b ? `${b.name} checks` : 'We find a branch and check'} the party room for ${sayDay(p.day, { year: undefined })}.`), el('li', {}, `We ${p.reply === 'call' ? 'call you' : 'write to you on WhatsApp'} on ${p.mobile} with the price.`), el('li', {}, 'Once we have confirmed the date and received the deposit, it is yours.')),
      el('p', {}, 'Your number: ', el('strong', {}, ref)), ...(DEMO ? [el('p', { className: 'hint' }, 'This is a preview: nothing was sent.')] : []), el('p', { className: 'acts' }, el('a', { className: 'btn plain', href: '../' }, 'Back to birthdays')));
    keep('ow-party', null);
  } else {
    link.addEventListener('click', () => track('generate_lead', { form: 'birthday', branch: p.branch, children: p.children, method: 'whatsapp' }), { once: true });
    const copy = el('button', { type: 'button', className: 'btn plain' }, 'Copy the text');
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(partyWords(p)); copy.textContent = 'Copied'; } catch { copy.textContent = 'Select the text and copy it'; } });
    const change = el('button', { type: 'button', className: 'link' }, 'Change something'); change.addEventListener('click', () => { box.hidden = true; form.hidden = false; show(step); });
    box.replaceChildren(el('h2', { tabIndex: -1 }, 'One tap left'), el('p', { className: 'lead' }, 'Nothing is sent yet. WhatsApp opens with your request already written: press send there.'), el('p', { className: 'acts' }, link, copy), el('pre', {}, partyWords(p)),
      el('p', { className: 'hint' }, 'No WhatsApp? Call ', el('a', { href: 'tel:800672643' }, '800 ORANGE'), ' and read it out. The date is yours once the branch has confirmed it and received the deposit.'), change);
  }
  form.hidden = true; box.hidden = false; box.querySelector('h2').focus({ preventScroll: true }); scrollTo(0, 0);
}

// ---- the start
const { first, last } = partyDays(new Date());
$('day').min = first; $('day').max = last;
const kept = keep('ow-party');
if (kept) { fill(kept); reached = Math.min(LAST, kept.reached ?? 1); }
const wish = decodeURIComponent(location.hash.slice(1));
if (branch(wish)?.parties !== false && branch(wish)) fill({ branch: wish }); else if (name(PARTY.themes, wish)) fill({ theme: wish }); else if (name(PARTY.packages, wish)) fill({ pack: wish });
steppers(form, () => { remember(); draw(); const f = form.querySelector('.bad'); if (f) tell(form, checkParty(read()).errors, steps[step - 1]); });
times(); if (kept?.time) fill({ time: kept.time });
$('day').addEventListener('change', () => { const p = read(), b = branch(p.branch); if (b && p.day) { const [a, z] = openOn(b, p.day); $('day-hint').dataset.open = `${clock(a)} to ${clock(z)}`; } });
const { server } = await can();
form.hidden = false;
show(at(), false);
