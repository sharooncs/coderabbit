// The birthday planner: the party, then a name and a number. A request at the end, never a booking.
import { menu } from './menu.js';
import { marketing, track, source } from './marketing.js';
import { api, can, DEMO } from './api.js';
import { lang, t as said, many, comma } from './say.js';
import { $, el, steppers, tell, failed, chips, keep, lasting, busy, isBusy, num, myBranch, mark, again as back, fill as put } from './form.js';
import { checkParty, partyTotal, partyWords, partyDays, partsOf, branch, hostsParties, sayDay, sayPart, sayOpen, hoursOn, addDays, real, aed, PARTY } from './rules.js';

menu(); marketing();
const form = $('party'), steps = [...form.querySelectorAll('.step')], next = $('next'), name = (list, id) => list.find(x => x.id === id)?.name;
let step = 1, started = false, sent = false, moved = -1e9; // moved: when the step last changed

const read = () => {
  const f = new FormData(form);
  return { branch: f.get('branch'), day: f.get('day'), time: f.get('time') ?? 'any', child: f.get('child'), age: num('age'), children: num('children'), adults: num('adults'), pack: f.get('pack'), theme: f.get('theme'), extras: f.getAll('extras'), note: f.get('note'), name: f.get('name'), mobile: f.get('mobile'), email: f.get('email'), language: f.get('language') ?? 'en', news: f.has('news'), website: f.get('website') };
};
function fill(p) {
  for (const [k, v] of Object.entries(p)) for (const i of form.querySelectorAll(`[name="${CSS.escape(k)}"]`)) if (i.type === 'radio') i.checked = i.value === v; else if (i.type === 'checkbox') i.checked = Array.isArray(v) ? v.includes(i.value) : v === true || v === i.value; else i.value = v ?? '';
}
function times() {
  const p = read(), b = branch(p.branch), list = b && real(p.day) ? partsOf(b, p.day, new Date(), 2) : ['morning', 'afternoon', 'evening'].map(id => ({ id, name: sayPart(id) }));
  $('times').replaceChildren(...chips('time', [{ id: 'any', name: 'Any time' }, ...list], list.some(t => t.id === p.time) ? p.time : 'any'));
}

// ---- the picture and the list beside it
const scene = $('scene'), banner = $('banner'), root = scene.src.replace(/[^/]*$/, ''), HANGS = { space: 226, jungle: 216 };
let shown = 'orange';
function write(p) { // On the banner in the picture, where there is one. It fits, however long the name is.
  banner.replaceChildren();
  if (shown === 'orange' || scene.classList.contains('going')) return;
  const child = p.child.trim(), words = said(child ? `${child}${p.age ? ` is ${p.age}!` : ''}` : 'Happy birthday!'), t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  t.setAttribute('x', 793); t.setAttribute('y', HANGS[shown] ?? 208); t.setAttribute('font-size', 52); t.textContent = words; banner.append(t);
  const wide = t.getComputedTextLength(); if (wide > 292) t.setAttribute('font-size', Math.max(17, 52 * 292 / wide)); if (wide > 292 * 52 / 17) { t.setAttribute('textLength', 300); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
}
function draw() {
  const p = read(), b = branch(p.branch), rows = [], theme = PARTY.themes.some(t => t.id === p.theme) ? p.theme : 'orange', child = p.child.trim();
  if (theme !== shown) {
    shown = theme; scene.classList.add('going'); banner.replaceChildren();
    const img = new Image(); img.src = root + theme + '.webp';
    img.decode().catch(() => {}).then(() => { if (shown === theme) { scene.src = img.src; scene.classList.remove('going'); write(read()); } });
  } else write(p);
  const row = (k, v) => v && rows.push(el('div', {}, el('dt', {}, k), el('dd', {}, v)));
  row('Branch', b?.name ?? (p.branch === 'help' && 'Help me choose'));
  row('Date', real(p.day) && sayDay(p.day) + (p.time !== 'any' ? comma() + sayPart(p.time).toLowerCase() : ''));
  row('For', child ? (p.age ? `${child}, turning ${p.age}` : child) : p.age && `A child turning ${p.age}`);
  row('Children', p.children ? String(p.children) : '');
  if (p.adults) row('Extra adults', `${p.adults} × ${aed(PARTY.extras.find(x => x.id === 'adult').price)}`);
  row('Package', name(PARTY.packages, p.pack)); row('Theme', name(PARTY.themes, p.theme));
  for (const x of p.extras) row(name(PARTY.extras, x), aed(PARTY.extras.find(e => e.id === x).price));
  const cost = partyTotal(p);
  if (p.language === 'ar') row('We answer in', 'Arabic');
  if (cost) { row('Each child', aed(cost.child)); row(cost.least ? `Estimate, for ${cost.least} children` : 'Estimate', aed(cost.total)); }
  $('sum').classList.toggle('priced', Boolean(cost));
  $('sum').replaceChildren(...rows);
  $('side-title').textContent = said(child ? `${child}’s party` : 'Your party');
  const h = b && real(p.day) ? hoursOn(b, p.day) : null;
  $('few').textContent = said(p.children && p.children < PARTY.from ? `Packages start at ${PARTY.from} children. Ask anyway, and we tell you what is possible.` : b && real(p.day) ? `${b.name} on that day: ${sayOpen(h).toLowerCase()}.` : '');
  if (p.branch && real(p.day)) for (const a of document.querySelectorAll('#wa, #failed a')) a.href = whatsapp(checkParty(p).clean);
}

// ---- two steps. Back on a phone goes one step back.
function show(n, focus = true) {
  if (n !== step && focus) moved = performance.now(); step = n; for (const s of steps) s.hidden = Number(s.dataset.step) !== n;
  $('where').textContent = said(`Step ${n} of 2`); $('back').hidden = n === 1; $('under').hidden = n === 1; next.textContent = said(n === 1 ? 'Next' : 'Send my request');
  document.title = said(n === 1 ? 'Plan a birthday party | Orange Wheels' : 'Where do we send the price? | Orange Wheels');
  failed();
  if (focus) { scrollTo(0, Math.max(0, $('where').getBoundingClientRect().top + scrollY - document.querySelector('.top').offsetHeight - 14)); steps[n - 1].querySelector('h2').focus({ preventScroll: true }); }
  draw();
}
const save = () => keep('ow-party', { ...read(), website: undefined, step, key, wish: mark() });
addEventListener('popstate', e => {
  if (isBusy(next)) { history.pushState({ step: 2 }, ''); return; }
  if (sent === 'self') { sent = false; $('sent').hidden = true; form.hidden = false; } else if (sent) { history.back(); return; } // Sent is sent: Back leaves the planner.
  if (!e.state) { history.replaceState({ step }, ''); return; } // "Skip to the content" and the like.
  if (e.state.step === 2 && Object.keys(errorsIn(1)).length) { history.back(); return; }
  show(e.state.step === 2 ? 2 : 1);
});
const errorsIn = n => { const { errors } = checkParty(read()); return Object.fromEntries(Object.entries(errors).filter(([k]) => steps[n - 1].querySelector(`[data-field="${k}"]`))); };

form.addEventListener('input', e => {
  if (!started) { started = true; track('party_start'); }
  if (e.target.name === 'branch' || e.target.name === 'day') { times(); if (branch(e.target.value)) myBranch(e.target.value); }
  again(e.target); save(); draw();
});
const again = t => { const f = t.closest('.bad'); if (f) tell(form, checkParty(read()).errors, f.parentElement, false); }; // A note goes as soon as it is put right.
$('back').addEventListener('click', () => { if (!isBusy(next)) history.back(); });
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (isBusy(next) || performance.now() - moved < 450) return; // The second half of a double tap does not send anything.
  const p = read(), { errors, clean } = checkParty(p);
  if (step === 1) {
    if (!tell(form, errors, steps[0])) return;
    track('party_step', { step: 2 }); if (branch(p.branch)) myBranch(p.branch); history.pushState({ step: 2 }, ''); show(2); save(); return;
  }
  if (Object.keys(errorsIn(1)).length) { history.back(); setTimeout(() => tell(form, errors, steps[0]), 80); return; }
  if (!tell(form, errors, steps[1])) return;
  busy(next, true, 'Sending…'); failed();
  try {
    if (!(await can()).server) { bySelf(clean); return; }
    const { ref } = await api('POST', '/party', { ...p, key, source: source() });
    if (!p.website) track('generate_lead', { form: 'birthday', branch: p.branch, children: p.children, transaction_id: ref });
    keep('ow-party', null); keep('ow-asked', { ref, ...clean, at: Date.now() }); lasting('ow-asked', { ref, day: clean.day, child: clean.child, at: Date.now() }); thanks({ ref, ...clean });
  } catch (err) {
    busy(next, false);
    if (err.errors?.branch) form.querySelector(`#branch option[value="${CSS.escape(p.branch)}"]`)?.remove(); // Closed since the page was opened.
    if (err.errors && Object.keys(errorsIn(1)).length + Object.keys(err.errors).filter(k => steps[0].querySelector(`[data-field="${k}"]`)).length) { history.back(); setTimeout(() => tell(form, err.errors), 80); return; }
    if (err.errors && !tell(form, err.errors)) return;
    failed(err.error ?? 'That did not work.'); $('failed').append(' ', el('a', { href: whatsapp(clean), target: '_blank', rel: 'noopener' }, 'Send it on WhatsApp instead'));
  } finally { busy(next, false); }
});
$('wa').addEventListener('click', () => track('generate_lead', { form: 'birthday', branch: read().branch, method: 'whatsapp' }));

function whatsapp(p, ref) { return 'https://wa.me/971800672643?text=' + encodeURIComponent(partyWords(p, ref)); }
const over = (how, ...inside) => { sent = how; const box = $('sent'); put(box, inside); form.hidden = true; box.hidden = false; document.title = `${box.querySelector('h2').textContent} | ${said('Orange Wheels')}`; box.querySelector('h2').focus({ preventScroll: true }); scrollTo(0, 0); };
function thanks(p) {
  const b = branch(p.branch);
  over(true, el('h2', { tabIndex: -1 }, 'We have your request'), el('p', { className: 'lead' }, `Thank you, ${p.name}. This is not a booking yet.`),
    el('ol', {}, el('li', {}, `${b ? `${b.name} checks` : 'We find a branch and check'} the party room for ${sayDay(p.day, { year: undefined })}.`), el('li', {}, `We send the price to ${p.mobile} on WhatsApp.`), el('li', {}, 'Once we have confirmed the date and received the deposit, it is yours.')),
    el('p', {}, 'Your reference: ', el('strong', {}, p.ref)), DEMO && el('p', { className: 'hint' }, 'This is a preview. You find this request in the control room, under Parties.'),
    el('p', { className: 'acts' }, el('a', { className: 'btn plain', href: whatsapp(p, p.ref), target: '_blank', rel: 'noopener' }, 'Add something on WhatsApp'), el('a', { className: 'more', href: '../' }, 'Back to birthdays')));
}
function bySelf(p) { // There is no server: it goes from their own WhatsApp.
  const link = el('a', { className: 'btn', href: whatsapp(p), target: '_blank', rel: 'noopener' }, 'Open WhatsApp and send'), copy = el('button', { type: 'button', className: 'btn plain' }, 'Copy the text'), change = el('button', { type: 'button', className: 'link' }, 'Change something');
  link.addEventListener('click', () => track('generate_lead', { form: 'birthday', branch: p.branch, method: 'whatsapp' }), { once: true });
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(partyWords(p)); copy.textContent = said('Copied'); } catch { copy.textContent = said('Select the text and copy it'); } });
  change.addEventListener('click', () => { sent = false; $('sent').hidden = true; form.hidden = false; show(2); });
  over('self', el('h2', { tabIndex: -1 }, 'One tap left'), el('p', { className: 'lead' }, 'Nothing is sent yet. WhatsApp opens with your request already written: press send there.'), el('p', { className: 'acts' }, link, copy), el('pre', {}, partyWords(p)), el('p', { className: 'hint' }, 'No WhatsApp? Call ', el('a', { href: 'tel:800672643' }, '800 ORANGE'), ' and read it out. The date is yours once the branch has confirmed it and received the deposit.'), change);
}

// ---- the start. What was typed comes back after a reload. A link such as #jbr or #space chooses for them, once.
const kept = keep('ow-party'), wish = mark(), { first, last } = partyDays(new Date()), key = kept?.key ?? crypto.randomUUID?.() ?? String(Math.random()).slice(2);
$('day').min = first; $('day').max = last;
if (hostsParties(branch(myBranch()))) fill({ branch: myBranch() });
if (kept) fill(kept);
if (wish && (!back() || wish !== kept?.wish)) { if (hostsParties(branch(wish))) fill({ branch: wish }); else if (name(PARTY.themes, wish)) fill({ theme: wish }); else if (name(PARTY.packages, wish)) { fill({ pack: wish }); $('extra').open = true; } }
steppers(form, i => { again(i); save(); draw(); });
times(); if (kept?.time) fill({ time: kept.time });
if (!kept?.language && (lang === 'ar' || /^ar\b/.test(navigator.language))) fill({ language: 'ar' });
const reload = back(), asked = reload ? keep('ow-asked') : keep('ow-asked', null);
const earlier = lasting('ow-asked'); // Asked already, some days ago: they are told that it has arrived.
if (earlier?.day >= addDays(first, -PARTY.notice) && !asked) { $('asked').textContent = said(`We have your request for ${earlier.child ? earlier.child + '’s party' : 'the party'} on ${sayDay(earlier.day, { year: undefined })} (${earlier.ref}). This is for another one.`); $('asked').hidden = false; }
form.hidden = false; { const r = document.querySelector('.reel'), l = r.querySelector(':checked')?.closest('label'); if (l) { const a = l.getBoundingClientRect(), b = r.getBoundingClientRect(); r.scrollLeft += a.left + a.width / 2 - b.left - b.width / 2; } }
const two = kept?.step === 2 && history.state?.step === 2 && !Object.keys(errorsIn(1)).length;
if (!two) history.replaceState({ step: 1 }, '');
if (reload && asked && !kept) thanks(asked); else show(two ? 2 : 1, false);
can().catch(() => {}); // Asked ahead of time, so that sending is quick.
document.fonts?.ready.then(() => write(read()));
