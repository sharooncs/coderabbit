// Birthday parents on a board, and the families with a pass. Names and numbers of people are in here: only for those who
// were given "Bookings".
import { el, fill, btn, icon, I, busy, ask, getSite, rules, go, root, toast, cheer, dialog, waited, earn, aed, dayNow, addDays, sayDay, me } from './admin.js';

const COLS = [['new', 'New', 'Answer within a day'], ['talking', 'Talking', 'Waiting for a yes or the deposit'], ['booked', 'Booked', 'Date confirmed, deposit paid'], ['done', 'Done', '']], NEXT = { new: 'talking', talking: 'booked', booked: 'done' }, MOVE = { talking: 'I have answered', booked: 'It is booked', done: 'The party is over' };
const short = d => sayDay(d, { month: 'short', year: undefined }), first = n => n.split(' ')[0], place = p => rules.branch(p.branch)?.name ?? 'No branch yet', theme = p => rules.PARTY.themes.find(t => t.id === p.theme), pack = p => rules.PARTY.packages.find(t => t.id === p.pack);
const from = s => ({ google: 'Google', instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok' }[(s?.utm_source ?? '').toLowerCase()] ?? s?.utm_source ?? (s?.gclid ? 'Google advert' : s?.fbclid ? 'Facebook or Instagram' : s?.ttclid ? 'TikTok' : s?.referrer?.replace(/^www\./, '') ?? 'The website itself'));
// A first answer, ready to send. The person who sends it adds the price.
function letter(p) {
  const who = p.child || (p.language === 'ar' ? 'طفلكم' : 'your child'), day = p.language === 'ar' ? new Date(p.day + 'T00:00:00Z').toLocaleDateString('ar-AE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) : sayDay(p.day, { year: undefined }), at = rules.branch(p.branch)?.name;
  return p.language === 'ar' ? `مرحباً ${first(p.name)}، معكم أورنج ويلز. شكراً لطلبكم حفلة عيد ميلاد ${who} يوم ${day}${at ? ` في ${at}` : ''}، لعدد ${p.children} طفلاً. ` : `Hello ${first(p.name)}, this is ${first(me.name)} from Orange Wheels. Thank you for asking about ${p.child ? p.child + '’s' : 'the'} birthday party on ${day}${at ? ` at ${at}` : ''}, for ${p.children} children${theme(p) ? `, with the ${theme(p).name} theme` : ''}. `;
}
const wa = p => `https://wa.me/${(p.mobile ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(letter(p))}`;

export async function parties(stage, [ref]) {
  await getSite(); let { parties: all } = await ask('GET', '/admin/parties'), only = '';
  const board = el('div', { className: 'board' }), swap = p => { all = all.map(x => (x.ref === p.ref ? p : x)); draw(); };
  async function move(p, status, more = {}) {
    if (p.status === status && !Object.keys(more).length) return; const was = p;
    swap({ ...p, status, ...more }); // At once. Put back if the server does not agree.
    try { swap(await ask('POST', '/admin/party', { ref: p.ref, status, ...more })); if (status === 'booked' && was.status !== 'booked') { cheer(board.querySelector(`[data-ref="${p.ref}"]`)); toast(`${p.child || 'The party'} is booked. Hooray!`); } if (status !== was.status && status !== 'lost') earn({ talking: 20, booked: 30 }[status] ?? 0); } catch (err) { swap(was); toast(err.error ?? 'That did not work.'); }
  }
  const answer = p => { const a = el('a', { className: 'btn wa', href: wa(p), target: '_blank', rel: 'noopener' }, icon(I.chat, 20), p.status === 'new' ? 'Answer' : 'WhatsApp'); a.addEventListener('click', e => { e.stopPropagation(); if (p.status === 'new') move(p, 'talking'); }); return a; };
  function card(p) {
    const late = p.status === 'new' && Date.now() - p.at > 864e5, li = el('li', { className: 'card family' + (late ? ' late' : ''), draggable: true }), open = el('button', { type: 'button', className: 'open' }, el('img', { src: `${root}media/party/${theme(p)?.id ?? 'orange'}-s.webp`, alt: '' }), el('span', {}, el('strong', {}, p.child ? `${p.child}, ${p.age}` : `Turning ${p.age}`), `${short(p.day)} · ${place(p)}`, el('small', {}, `${p.children} children · ${p.name}`), p.status === 'new' ? el('small', { className: 'wait' }, `Waiting for ${waited(p.at)}`) : p.who ? el('small', {}, `${first(p.who)} looks after it`) : null));
    li.dataset.ref = p.ref; open.addEventListener('click', () => detail(p)); li.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', p.ref); e.dataTransfer.effectAllowed = 'move'; li.classList.add('lifted'); }); li.addEventListener('dragend', () => li.classList.remove('lifted'));
    const next = NEXT[p.status]; fill(li, open, el('div', { className: 'do' }, answer(p), next && p.status !== 'new' ? btn({ booked: 'Booked', done: 'Done' }[next], 'plain', () => move(p, next), 'check') : null)); return li;
  }
  function draw() {
    fill(board, COLS.map(([id, name, hint]) => {
      const list = all.filter(p => p.status === id && (!only || p.branch === only)).sort((a, b) => (id === 'new' ? a.at - b.at : id === 'done' ? b.day.localeCompare(a.day) : a.day.localeCompare(b.day)));
      const col = el('section', { className: 'col ' + id }, el('h2', {}, name, el('span', {}, String(list.length))), hint ? el('p', { className: 'hint' }, hint) : null, list.length ? el('ul', {}, ...list.map(card)) : el('p', { className: 'none' }, id === 'new' ? 'Nobody is waiting. Well done.' : 'Nothing here.'));
      col.addEventListener('dragover', e => { e.preventDefault(); col.classList.add('over'); }); col.addEventListener('dragleave', e => { if (!col.contains(e.relatedTarget)) col.classList.remove('over'); }); col.addEventListener('drop', e => { e.preventDefault(); col.classList.remove('over'); const p = all.find(x => x.ref === e.dataTransfer.getData('text/plain')); if (p) move(p, id); });
      return col;
    }));
  }
  function detail(p) {
    const row = (k, v) => (v ? el('div', {}, el('dt', {}, k), el('dd', {}, v)) : null), extras = (p.extras ?? []).map(x => rules.PARTY.extras.find(e => e.id === x)?.name).filter(Boolean), cost = rules.partyTotal(p), note = el('textarea', { rows: 3, maxLength: 1000, value: p.staff ?? '', id: 'staff-note' }), day = el('input', { type: 'date', value: p.day, 'aria-label': 'Date' }), where = el('select', { 'aria-label': 'Branch' }, p.branch === 'help' ? el('option', { value: '', selected: true }, 'No branch yet') : null, ...rules.BRANCHES.filter(rules.hostsParties).map(b => el('option', { value: b.id, selected: b.id === p.branch }, b.name)));
    const saved = async () => { const more = { staff: note.value, day: day.value || p.day, ...(where.value && { branch: where.value }) }; if (more.staff !== (p.staff ?? '') || more.day !== p.day || (more.branch && more.branch !== p.branch)) await move(p, p.status, more); };
    const d = dialog(p.child ? `${p.child} turns ${p.age}` : `A party for a child turning ${p.age}`, el('img', { className: 'wide', src: `${root}media/party/${theme(p)?.id ?? 'orange'}-s.webp`, alt: '' }),
      el('div', { className: 'pair' }, el('div', { className: 'field' }, el('p', { className: 'label' }, 'Date'), day), el('div', { className: 'field' }, el('p', { className: 'label' }, 'Branch'), where)),
      el('dl', { className: 'facts' }, row('Time', rules.sayPart(p.time)), row('Children', String(p.children)), row('Extra adults', p.adults ? String(p.adults) : ''), row('Package', pack(p)?.name ?? 'Would like advice'), row('Theme', theme(p)?.name ?? 'Not sure yet'), row('Brings', extras.join(', ')), row('They wrote', p.note), cost ? row('Estimate', aed(cost.total)) : null, row('Parent', p.name), row('Mobile', el('a', { href: 'tel:' + p.mobile }, p.mobile)), row('Email', p.email), row('Language', p.language === 'ar' ? 'Arabic' : 'English'), row('Came from', from(p.source)), row('Asked', `${waited(p.at)} ago, ${p.ref}`)),
      el('div', { className: 'field' }, el('label', { htmlFor: 'staff-note' }, 'Your notes'), note),
      el('div', { className: 'acts' }, answer(p), NEXT[p.status] ? btn(MOVE[NEXT[p.status]], '', () => { const q = NEXT[p.status]; d.close(); move(p, q, { staff: note.value }); }, 'check') : null, ['new', 'talking'].includes(p.status) ? btn('It will not happen', 'plain', () => { d.close(); move(p, 'lost', { staff: note.value }); }) : null, p.status !== 'new' ? btn('One step back', 'plain', () => { const o = { talking: 'new', booked: 'talking', done: 'booked', lost: 'talking' }[p.status]; d.close(); move(p, o); }, 'undo') : null));
    d.addEventListener('close', () => { saved(); });
  }
  const pick = el('select', { 'aria-label': 'Which branch' }, el('option', { value: '' }, 'Every branch'), ...rules.BRANCHES.map(b => el('option', { value: b.id }, b.name))); pick.addEventListener('change', () => { only = pick.value; draw(); });
  const coming = all.filter(p => p.status === 'booked' && p.day >= dayNow()).length, lost = all.filter(p => p.status === 'lost').length;
  fill(stage, el('div', { className: 'pad' }, el('header', { className: 'top-line' }, el('h1', {}, 'Birthday parties'), el('p', {}, `${coming} booked and still to come${lost ? `, ${lost} did not happen` : ''}`), pick), board)); draw();
  const open = all.find(p => p.ref === ref); if (open) detail(open);
}

export async function passes(stage, [want]) {
  await getSite(); let day = dayNow(), find = want ?? '';
  const list = el('ul', { className: 'pass-rows' }), sum = el('div', { className: 'sum', role: 'status' }), chips = el('div', { className: 'chips' }), search = el('input', { type: 'search', value: find, placeholder: 'Name, number, email or code', 'aria-label': 'Find a pass' }), item = i => rules.ITEMS[i]?.name.replace(/^Each (.)/, (_, a) => a.toUpperCase()) ?? i;
  let turn = 0, wait;
  async function load() {
    const mine = ++turn; fill(chips, [-1, 0, 1, 2, 3, 4].map(n => { const d = addDays(dayNow(), n), i = el('input', { type: 'radio', name: 'pday', checked: !find && d === day }); i.addEventListener('change', () => { day = d; find = search.value = ''; load(); }); return el('label', {}, i, el('span', {}, n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : short(d))); }));
    const { passes: all } = await ask('GET', '/admin/passes?' + new URLSearchParams(find ? { find } : { day })); if (mine !== turn) return;
    const paid = all.filter(p => p.status === 'paid'), by = {}; for (const p of paid) (by[p.branch] ??= []).push(p);
    fill(sum, find ? el('p', {}, all.length ? `${all.length} found` : 'Nothing found. Try the number, or a part of the name.') : [el('p', {}, el('strong', {}, String(paid.reduce((n, p) => n + p.kids, 0))), ' children'), el('p', {}, el('strong', {}, String(paid.reduce((n, p) => n + p.came, 0))), ' are in'), el('p', {}, el('strong', {}, aed(paid.reduce((n, p) => n + p.total - p.back, 0))), ' paid')]);
    fill(list, (find ? [['', all]] : Object.entries(by)).map(([b, l]) => [b ? el('li', { className: 'head' }, el('h2', {}, rules.branch(b)?.name ?? b), el('span', {}, `${l.reduce((n, p) => n + p.came, 0)} of ${l.reduce((n, p) => n + p.kids, 0)} in`)) : null, ...l.map(p => { const k = el('button', { type: 'button', className: p.status === 'refunded' ? 'off' : '' }, el('strong', {}, p.name || 'No name'), el('span', {}, find ? `${short(p.day)}, ${rules.branch(p.branch)?.name ?? p.branch}` : Object.entries(p.items).map(([i, n]) => `${n} × ${item(i).toLowerCase()}`).join(', ')), el('em', { className: p.status === 'refunded' ? 'back' : p.came >= p.kids ? 'in' : p.came ? 'some' : '' }, p.status === 'refunded' ? 'Refunded' : p.came >= p.kids ? 'In' : p.came ? `${p.came} of ${p.kids} in` : 'Not yet')); k.addEventListener('click', () => detail(p)); return el('li', {}, k); })]).flat().filter(Boolean));
    if (!all.length && !find) fill(list, el('li', { className: 'none' }, 'No passes for this day.'));
  }
  function detail(p) {
    const row = (k, v) => (v ? el('div', {}, el('dt', {}, k), el('dd', {}, v)) : null), d1 = el('input', { type: 'date', value: p.day, min: dayNow(), 'aria-label': 'Day' }), where = el('select', { 'aria-label': 'Branch' }, ...rules.BRANCHES.filter(rules.sellsPasses).map(b => el('option', { value: b.id, selected: b.id === p.branch }, b.name))), oops = el('p', { className: 'oops', role: 'alert', hidden: true });
    const set = btn('Move it', '', async () => { busy(set, true, 'One moment…'); oops.hidden = true; try { await ask('POST', '/admin/pass', { id: p.id, day: d1.value, branch: where.value }); d.close(); cheer(); toast(`Moved to ${short(d1.value)}. Their QR code stays the same.`); load(); } catch (err) { busy(set, false); oops.textContent = err.error; oops.hidden = false; } });
    const d = dialog(p.name || p.id, el('dl', { className: 'facts' }, row('Code', p.id), row('Day', sayDay(p.day)), row('Branch', rules.branch(p.branch)?.name ?? p.branch), ...Object.entries(p.items).map(([i, n]) => row(item(i), `× ${n}`)), row('Paid', aed(p.total)), row('Paid back', p.back ? aed(p.back) : ''), row('Email', p.email), row('Mobile', p.mobile ? el('a', { href: 'tel:' + p.mobile }, p.mobile) : ''), row('In', `${p.came} of ${p.kids} children`)),
      p.mobile ? el('p', { className: 'acts' }, el('a', { className: 'btn wa', href: `https://wa.me/${p.mobile.replace(/\D/g, '')}`, target: '_blank', rel: 'noopener' }, icon(I.chat, 20), 'WhatsApp')) : null,
      p.status === 'paid' && !p.came ? [el('h3', {}, 'Another day or branch'), el('div', { className: 'pair' }, d1, where), oops, set] : null, el('p', { className: 'hint' }, 'To pay money back, use your payment provider’s own page. The pass then switches itself off.'));
  }
  search.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { find = search.value.trim(); load(); }, 300); });
  fill(stage, el('div', { className: 'pad narrow' }, el('header', { className: 'top-line' }, el('h1', {}, 'Play passes'), el('div', { className: 'find' }, search)), chips, sum, list, el('p', { className: 'acts' }, el('a', { className: 'btn plain', href: root + 'staff/index.html' }, icon(I.pass, 20), 'Open a desk')))); await load();
}
void go;
