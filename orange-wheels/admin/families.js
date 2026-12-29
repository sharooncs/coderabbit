// Birthday parents on a board, and the families with a pass. Names and numbers of people are in here: only for those who
// were given "Bookings".
import { el, fill, btn, icon, I, busy, isBusy, ask, getSite, rules, rulesAr, root, toast, cheer, dialog, waited, score, aed, dayNow, addDays, sayDay, me, keep, onLeave } from './admin.js';

const COLS = [['new', 'New', 'Answer within a day'], ['talking', 'Talking', 'Waiting for a yes or the deposit'], ['booked', 'Booked', 'Date confirmed, deposit paid'], ['done', 'Done', ''], ['lost', 'Did not happen', '']], NEXT = { new: 'talking', talking: 'booked', booked: 'done' }, MOVE = { talking: 'I have answered', booked: 'It is booked', done: 'The party is over' }, BACK = { talking: 'new', booked: 'talking', done: 'booked', lost: 'talking' };
const short = d => sayDay(d, { month: 'short', year: undefined }), first = n => n.split(' ')[0], place = p => rules.branch(p.branch)?.name ?? 'No branch yet', theme = p => rules.PARTY.themes.find(t => t.id === p.theme), pack = p => rules.PARTY.packages.find(t => t.id === p.pack), title = p => p.child || 'The party', clean = t => String(t).replace(/\p{Surrogate}/gu, ''), children = n => `${n} ${n === 1 ? 'child' : 'children'}`;
const KNOWN = { google: 'Google', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' }, from = s => { const w = s?.utm_source ?? '', k = w.toLowerCase(); return ((Object.hasOwn(KNOWN, k) && KNOWN[k]) || w || (s?.gclid ? 'Google advert' : s?.fbclid ? 'Facebook or Instagram' : s?.ttclid ? 'TikTok' : s?.referrer?.replace(/^www\./, '') || 'The website itself')) + (s?.utm_campaign ? `, “${s.utm_campaign}”` : ''); };
// A first answer, ready to send. The person who sends it adds the price.
function letter(p) {
  const who = p.child || (p.language === 'ar' ? 'طفلكم' : ''), day = p.language === 'ar' ? new Date(p.day + 'T00:00:00Z').toLocaleDateString('ar-AE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : sayDay(p.day, { year: undefined }), at = (p.language === 'ar' ? rulesAr : rules).branch(p.branch)?.name;
  return p.language === 'ar' ? `مرحباً ${p.name}، معكم أورنج ويلس. شكراً لطلبكم حفلة عيد ميلاد ${who} يوم ${day}${at ? ` في ${at}` : ''}. عدد الأطفال: ${p.children}. السعر بالدرهم: ` : `Hello ${p.name}, this is ${first(me.name)} from Orange Wheels. Thank you for asking about ${who ? who + '’s' : 'the'} birthday party on ${day}${at ? ` at ${at}` : ''}, for ${children(p.children)}${theme(p) ? `, with the ${theme(p).name} theme` : ''}. The price is AED `;
}
const wa = p => `https://wa.me/${(p.mobile ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(clean(letter(p)))}`;
// What somebody is typing about a parent is kept in this tab until it is saved: through a reload, a lost connection, or signing in again.
const draft = (ref, text) => keep('ow-note-' + ref, text);

export async function parties(stage, [ref]) {
  await getSite(); let { parties: all, more } = await ask('GET', '/admin/parties'), only = '', lifted = false; if (!stage.isConnected) return;
  const board = el('div', { className: 'board' }), coming = el('p', { role: 'status' }), swap = p => { all = all.some(x => x.ref === p.ref) ? all.map(x => (x.ref === p.ref ? p : x)) : [p, ...all]; draw(p.ref); }, now = p => all.find(x => x.ref === p.ref) ?? p;
  // One change of one card. Only what has changed is sent, together with the state it was in on this screen, so that nobody's
  // work is overwritten unseen. True: it is saved.
  async function move(p, what) {
    const was = now(p), next = { ...was, ...what }; swap(next); // At once. Put back if the server does not agree.
    try {
      swap(await ask('POST', '/admin/party', { ref: p.ref, ...what, seen: was.changed ?? 0 })); if (what.staff !== undefined) draft(p.ref, null);
      if (what.status === 'booked' && was.status !== 'booked') { cheer(board.querySelector(`[data-ref="${p.ref}"]`)); toast(`${title(p)} is booked. Hooray!`); } if (what.status) score(); return true;
    } catch (err) {
      swap(err.party ?? was); if (err.status !== 401) toast(err.error ?? 'That did not work.', what.staff !== undefined && btn('Open it again', 'plain tiny', () => detail(now(p)))); return false;
    }
  }
  const undo = (p, words, old) => toast(words + ' ', btn('Undo', 'plain tiny', () => move(p, old)));
  async function step(p, status, more = {}) { // Somewhere else on the board, and a sentence that says where.
    const was = now(p), old = { status: was.status }; for (const k of Object.keys(more)) old[k] = was[k] ?? ''; if (was.status === status && !Object.keys(more).length) return;
    if (await move(p, { status, ...more }) && !(status === 'booked')) undo(p, status === 'new' ? `${title(p)} waits for an answer again.` : `${title(p)} is under “${COLS.find(c => c[0] === status)[1]}” now.`, old);
  }
  // The answer opens WhatsApp in a tab of its own. Whether it was sent, only the person knows.
  const answer = (p, late) => { const a = el('a', { className: 'btn wa', href: wa(p), target: '_blank', rel: 'noopener' }, icon(I.chat, 20), p.status === 'new' ? 'Answer' : 'WhatsApp'); a.addEventListener('click', async e => { e.stopPropagation(); const q = late?.() ?? p; a.href = wa(q); if (p.status !== 'new') return; const more = late ? late.changed() : {}; late?.close(); if (await move(p, { status: 'talking', ...more })) toast('WhatsApp has a first answer ready. Add the price and send it. ', btn('I did not send it', 'plain tiny', () => move(p, { status: 'new' }))); }); return a; };
  function card(p) {
    const waits = p.status === 'new' ? Date.now() - p.at : p.status === 'talking' ? Date.now() - (p.changed ?? p.at) : 0, over = ['new', 'talking', 'booked'].includes(p.status) && p.day < dayNow(), late = p.status === 'new' ? waits > 864e5 || over : p.status === 'talking' ? waits > 3 * 864e5 || over : over, li = el('li', { className: 'card family' + (late ? ' late' : ''), draggable: true }), open = el('button', { type: 'button', className: 'open' }, el('img', { src: `${root}media/party/${theme(p)?.id ?? 'orange'}-s.webp`, alt: '' }), el('span', {}, el('strong', {}, p.child ? [el('bdi', {}, p.child), `, ${p.age}`] : `Turning ${p.age}`), `${short(p.day)} · ${place(p)}`, el('small', {}, `${children(p.children)} · `, el('bdi', {}, p.name)), over ? el('small', { className: 'wait' }, 'The date has passed') : p.status === 'new' ? el('small', { className: 'wait' }, `Waiting for ${waited(p.at)}`) : p.status === 'talking' ? el('small', { className: late ? 'wait' : '' }, `${p.who ? first(p.who) : 'Somebody'} answered ${waited(p.changed ?? p.at)} ago`) : p.who ? el('small', {}, `${first(p.who)} looks after it`) : null));
    li.dataset.ref = p.ref; open.addEventListener('click', () => detail(now(p))); li.addEventListener('dragstart', e => { lifted = true; e.dataTransfer.setData('text/plain', p.ref); e.dataTransfer.effectAllowed = 'move'; li.classList.add('lifted'); }); li.addEventListener('dragend', () => { lifted = false; li.classList.remove('lifted'); });
    const next = NEXT[p.status]; fill(li, open, el('div', { className: 'do' }, answer(p), next && p.status !== 'new' ? btn({ booked: 'Booked', done: 'Done' }[next], 'plain', () => step(p, next), 'check') : null)); return li;
  }
  function draw(follow) {
    const had = board.contains(document.activeElement) || document.activeElement === document.body;
    fill(coming, `${all.filter(p => p.status === 'booked' && p.day >= dayNow()).length} booked and still to come${more ? '. There are more new ones than fit here: answer the first ones' : ''}`);
    fill(board, COLS.filter(([id]) => id !== 'lost' || all.some(p => p.status === 'lost')).map(([id, name, hint]) => {
      // Who has not chosen a branch yet shows under every branch: somebody has to answer them.
      const list = all.filter(p => p.status === id && (!only || p.branch === only || (id === 'new' && p.branch === 'help'))).sort((a, b) => (id === 'new' ? a.at - b.at : id === 'done' || id === 'lost' ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)));
      const cards = list.map(p => { try { return card(p); } catch (err) { console.error(err); return el('li', { className: 'card family' }, `A card that cannot be shown: ${p.ref}`); } }); // One bad card never hides the others.
      const col = el('section', { className: 'col ' + id }, el('h2', {}, name, el('span', {}, String(list.length))), hint ? el('p', { className: 'hint' }, hint) : null, list.length ? el('ul', {}, ...cards) : el('p', { className: 'none' }, id === 'new' ? 'Nobody is waiting. Well done.' : 'Nothing here.'));
      col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('over'); }); col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); }); col.addEventListener('drop', e => { e.preventDefault(); lifted = false; col.classList.remove('over'); const p = all.find(x => x.ref === e.dataTransfer.getData('text/plain')); if (p) step(p, id); });
      return col;
    }));
    if (follow && had && !document.querySelector('dialog[open]')) board.querySelector(`[data-ref="${follow}"] .open`)?.focus({ preventScroll: true });
  }
  function detail(p) {
    const row = (k, v) => (v ? el('div', {}, el('dt', {}, k), el('dd', { dir: 'auto' }, v)) : null), extras = (p.extras ?? []).map(x => rules.PARTY.extras.find(e => e.id === x)?.name).filter(Boolean), cost = rules.partyTotal(p), kept = draft(p.ref), here = rules.branch(p.branch);
    const note = el('textarea', { rows: 3, maxLength: 1000, value: kept ?? p.staff ?? '', id: 'staff-note', dir: 'auto' }), day = el('input', { type: 'date', value: p.day, min: dayNow() < p.day ? dayNow() : p.day, max: addDays(dayNow(), 730), 'aria-label': 'Date' }), list = rules.BRANCHES.filter(b => rules.hostsParties(b) || b.id === p.branch), where = el('select', { 'aria-label': 'Branch' }, here ? null : el('option', { value: '', selected: true }, 'No branch yet'), ...list.map(b => el('option', { value: b.id, selected: b.id === p.branch }, b.name + (rules.hostsParties(b) ? '' : ' (closed)')))); where.value = here ? p.branch : '';
    note.addEventListener('input', () => draft(p.ref, note.value === (p.staff ?? '') ? null : note.value));
    const good = () => day.value && day.value !== p.day && day.value >= dayNow() && day.value <= day.max, changed = () => ({ ...(note.value !== (p.staff ?? '') && { staff: note.value }), ...(good() && { day: day.value }), ...(where.value && where.value !== p.branch && { branch: where.value }) });
    let dealt = false; const act = f => () => { const more = changed(); dealt = true; d.close(); f(more); }, late = () => ({ ...p, ...changed() }); late.changed = changed; late.close = () => { dealt = true; d.close(); };
    const d = dialog(p.child ? `${p.child} turns ${p.age}` : `A party for a child turning ${p.age}`, el('img', { className: 'wide', src: `${root}media/party/${theme(p)?.id ?? 'orange'}-s.webp`, alt: '' }),
      el('div', { className: 'pair' }, el('div', { className: 'field' }, el('p', { className: 'label' }, 'Date'), day), el('div', { className: 'field' }, el('p', { className: 'label' }, 'Branch'), where)),
      el('dl', { className: 'facts' }, row('Time', rules.sayPart(p.time)), row('Children', String(p.children)), row('Extra adults', p.adults ? String(p.adults) : ''), row('Package', pack(p)?.name ?? 'Would like advice'), row('Theme', theme(p)?.name ?? 'Not sure yet'), row('Brings', extras.join(', ')), row('They wrote', p.note), cost ? row(cost.least ? `Estimate, for ${cost.least} children` : 'Estimate', aed(cost.total)) : null, row('Parent', p.name), row('Mobile', el('a', { href: 'tel:' + p.mobile }, p.mobile)), row('Email', p.email), row('Language', p.language === 'ar' ? 'Arabic' : 'English'), row('Offers', p.news ? 'Yes, they would like them' : ''), row('Came from', from(p.source)), row('Asked', `${waited(p.at)} ago, ${p.ref}`)),
      el('div', { className: 'field' }, el('label', { htmlFor: 'staff-note' }, kept !== null && kept !== undefined ? 'Your notes (not saved yet)' : 'Your notes'), note),
      el('div', { className: 'acts' }, answer(p, late), NEXT[p.status] ? btn(MOVE[NEXT[p.status]], '', act(more => step(p, NEXT[p.status], more)), 'check') : null, ['new', 'talking'].includes(p.status) ? btn('It will not happen', 'plain', act(more => step(p, 'lost', more))) : null, BACK[p.status] ? btn('One step back', 'plain', act(more => step(p, BACK[p.status], more)), 'undo') : null));
    // Closed without a button: what was changed is kept, and it is said, with a way back.
    d.addEventListener('close', async () => {
      const more = changed(), odd = day.value !== p.day && !good(); if (dealt || d.dataset.gone) return; if (odd) toast('The date was not changed: it has to be today or later.'); if (!Object.keys(more).length) { board.querySelector(`[data-ref="${p.ref}"] .open`)?.focus({ preventScroll: true }); return; }
      const old = Object.fromEntries(Object.keys(more).map(k => [k, p[k] ?? ''])); if (await move(p, more)) undo(p, more.day ? `Moved to ${short(more.day)}.` : more.branch ? `Moved to ${rules.branch(more.branch)?.name}.` : 'Your notes are saved.', old);
    });
  }
  const pick = el('select', { 'aria-label': 'Which branch' }, el('option', { value: '' }, 'Every branch'), el('option', { value: 'help' }, 'No branch yet'), ...rules.BRANCHES.map(b => el('option', { value: b.id }, b.name))); pick.addEventListener('change', () => { only = pick.value; draw(); });
  fill(stage, el('div', { className: 'pad' }, el('header', { className: 'top-line' }, el('h1', { tabIndex: -1 }, 'Birthday parties'), coming, pick), board)); draw();
  // The board keeps itself up to date, but never under somebody's hands.
  const fresh = async () => { if (document.hidden || lifted || document.querySelector('dialog[open]')) return; try { const r = await ask('GET', '/admin/parties'); if (lifted || !stage.isConnected || document.querySelector('dialog[open]') || JSON.stringify(r.parties) === JSON.stringify(all)) return; const at = document.activeElement?.closest?.('[data-ref]')?.dataset.ref; all = r.parties; more = r.more; draw(at); } catch { /* next time */ } };
  const every = setInterval(fresh, 20e3); document.addEventListener('visibilitychange', fresh); onLeave(() => { clearInterval(every); document.removeEventListener('visibilitychange', fresh); });
  const open = all.find(p => p.ref === ref); if (open) detail(open); else if (ref) toast('That request is not on the board any more.');
}

export async function passes(stage, [want]) {
  await getSite(); if (!stage.isConnected) return; const day0 = dayNow(new Date(), 3); let day = day0, find = want ?? ''; // Late at night still counts as the day before, as it does at the desk.
  const list = el('ul', { className: 'pass-rows' }), sum = el('div', { className: 'sum', role: 'status' }), search = el('input', { type: 'search', value: find, placeholder: 'Name, number or code', 'aria-label': 'Find a pass by name, number, email or code' }), item = i => rules.ITEMS[i]?.name.replace(/^Each (.)/, (_, a) => a.toUpperCase()) ?? i, off = p => (p.status === 'refunded' ? 'Refunded' : p.status !== 'paid' ? 'Not paid' : '');
  let turn = 0, wait;
  const picks = [-1, 0, 1, 2, 3, 4].map(n => { const d = addDays(day0, n), i = el('input', { type: 'radio', name: 'pday', value: d, checked: !find && d === day }); i.addEventListener('change', () => { day = d; find = search.value = ''; load(); }); return el('label', {}, i, el('span', {}, n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : short(d))); }), chips = el('div', { className: 'chips', role: 'group', 'aria-label': 'Day' }, picks);
  async function load() {
    const mine = ++turn; for (const i of chips.querySelectorAll('input')) i.checked = !find && i.value === day; list.setAttribute('aria-busy', 'true');
    let all; try { all = (await ask('GET', '/admin/passes?' + new URLSearchParams(find ? { find } : { day }))).passes; } catch (err) { if (mine !== turn || err.status === 401) return; list.removeAttribute('aria-busy'); fill(sum); fill(list, el('li', { className: 'none' }, (err.error ?? 'That did not work.') + ' ', btn('Try again', 'plain tiny', load))); return; } // Never the families of another day under this one.
    if (mine !== turn) return; list.removeAttribute('aria-busy');
    const paid = all.filter(p => p.status === 'paid'), by = {}; for (const p of paid) (by[p.branch] ??= []).push(p);
    fill(sum, find ? el('p', {}, all.length ? `${all.length} found` : 'Nothing found. Try the number, or a part of the name.') : [el('p', {}, el('strong', {}, String(paid.reduce((n, p) => n + p.kids, 0))), ' children'), el('p', {}, el('strong', {}, String(paid.reduce((n, p) => n + p.came, 0))), ' are in'), el('p', {}, el('strong', {}, aed(paid.reduce((n, p) => n + p.total - p.back, 0))), ' paid')]);
    fill(list, (find ? [['', all]] : Object.entries(by)).map(([b, l]) => [b ? el('li', { className: 'head' }, el('h2', {}, rules.branch(b)?.name ?? b), el('span', {}, `${l.reduce((n, p) => n + p.came, 0)} of ${l.reduce((n, p) => n + p.kids, 0)} in`)) : null, ...l.map(p => { const k = el('button', { type: 'button', className: off(p) ? 'off' : '' }, el('strong', { dir: 'auto' }, p.name || 'No name'), el('span', {}, find ? `${short(p.day)}, ${rules.branch(p.branch)?.name ?? p.branch}` : Object.entries(p.items).map(([i, n]) => `${n} × ${item(i).toLowerCase()}`).join(', ')), el('em', { className: off(p) ? 'back' : p.came >= p.kids ? 'in' : p.came ? 'some' : '' }, off(p) || (p.came >= p.kids ? 'In' : p.came ? `${p.came} of ${p.kids} in` : 'Not yet'))); k.addEventListener('click', () => detail(p)); return el('li', {}, k); })]));
    if (!all.length && !find) fill(list, el('li', { className: 'none' }, 'No passes for this day.'));
  }
  function detail(p) {
    const row = (k, v) => (v ? el('div', {}, el('dt', {}, k), el('dd', { dir: 'auto' }, v)) : null), sells = rules.sellsPasses(rules.branch(p.branch)), d1 = el('input', { type: 'date', value: p.day, min: dayNow(), 'aria-label': 'Day' }), where = el('select', { 'aria-label': 'Branch' }, sells ? null : el('option', { value: '', selected: true }, 'Choose a branch'), ...rules.BRANCHES.filter(rules.sellsPasses).map(b => el('option', { value: b.id, selected: b.id === p.branch }, b.name))), oops = el('p', { className: 'oops', role: 'alert', hidden: true }), no = words => { oops.textContent = words; oops.hidden = false; }; if (!sells) where.value = '';
    const set = btn('Move it', '', async () => { if (isBusy(set)) return; if (!where.value) return no('Choose a branch. The old one sells no passes at the moment.'); busy(set, true, 'One moment…'); oops.hidden = true; try { await ask('POST', '/admin/pass', { id: p.id, day: d1.value, branch: where.value }); d.close(); cheer(); score(); toast(`Moved to ${short(d1.value)}, ${rules.branch(where.value)?.name}. Their QR code stays the same.`); load(); } catch (err) { busy(set, false); no(err.error); } });
    const d = dialog(p.name || p.id, p.odd ? el('p', { className: 'failed' }, `The payment does not match: ${p.odd}. There is no pass for it yet. Look it up at your payment provider, and call the parent.`) : null, el('dl', { className: 'facts' }, row('Code', p.id), row('Day', sayDay(p.day)), row('Branch', rules.branch(p.branch)?.name ?? p.branch), ...Object.entries(p.items).map(([i, n]) => row(item(i), `× ${n}`)), row(p.status === 'paid' || p.status === 'refunded' ? 'Paid' : 'To pay', aed(p.total)), row('Paid back', p.back ? aed(p.back) : ''), row('Email', p.email), row('Mobile', p.mobile ? el('a', { href: 'tel:' + p.mobile }, p.mobile) : ''), row('In', `${p.came} of ${children(p.kids)}`)),
      p.mobile ? el('p', { className: 'acts' }, el('a', { className: 'btn wa', href: `https://wa.me/${p.mobile.replace(/\D/g, '')}`, target: '_blank', rel: 'noopener' }, icon(I.chat, 20), 'WhatsApp')) : null,
      p.status === 'paid' && !p.came ? [el('h3', {}, 'Another day or branch'), el('div', { className: 'pair' }, d1, where), oops, set] : null, el('p', { className: 'hint' }, 'To pay money back, use your payment provider’s own page. The pass then switches itself off.'));
  }
  search.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { find = search.value.trim(); load(); }, 300); });
  fill(stage, el('div', { className: 'pad narrow' }, el('header', { className: 'top-line' }, el('h1', { tabIndex: -1 }, 'Play passes'), el('div', { className: 'find' }, search)), chips, sum, list, el('p', { className: 'acts' }, el('a', { className: 'btn plain', href: root + 'staff/index.html' }, icon(I.pass, 20), 'Open a desk')))); await load();
}
