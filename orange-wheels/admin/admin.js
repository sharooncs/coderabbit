// The control room: signing in with Microsoft, the four tabs, and the page that says what there is to do today.
import { api, DEMO } from '../js/api.js';
import { $, el, fill, busy, isBusy, keep, aloud } from '../js/form.js';
import { today as dayNow, addDays, sayDay, sayHours, hoursOn, sayOpen, weekday } from '../js/hours.js';
import { ruleset, aed } from '../js/ruleset.js';
import { facts } from './make/files.js';
import { ends } from './make/pages.js';
import { arabic as arabicOf } from './make/arabic.js';
import { lacking, outdated } from './make/changes.js';

export { api, DEMO, $, el, fill, busy, isBusy, aed, keep };
export const root = new URL('../', import.meta.url).href;
// ---- what everybody shares
export const icon = (d, size = 24) => { const s = el('span', { className: 'icon' }); s.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return s; };
export const I = { today: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600 5.600 18.400"/>', site: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 6.500h.01"/>', party: '<path d="M4 20h16M5 20v-7h14v7M5 16c2.300 1.600 4.700 1.600 7 0 2.300 1.600 4.700 1.600 7 0M12 13V9M12 5.500v.500"/>', pass: '<path d="M4 7h16v3.500a1.700 1.700 0 0 0 0 3V17H4v-3.500a1.700 1.700 0 0 0 0-3ZM14 7.500v9"/>', undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>', phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>', laptop: '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 19.500h20"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', up: '<path d="m6 14 6-6 6 6"/>', down: '<path d="m6 10 6 6 6-6"/>', bin: '<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>', photo: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10.500" r="1.800"/><path d="m4 18 5.500-4.500 3 2.500 3.500-3.500 4 4"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', chat: '<path d="M4 20l1.500-4A8 8 0 1 1 9 18.700Z"/>', horn: '<path d="M4 10v4h3l8 4V6l-8 4Z"/><path d="M18 9.500a4 4 0 0 1 0 5"/>', tag: '<path d="M3.500 12.500V4.500h8l9 9-8 8Z"/><path d="M8 9h.01"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', page: '<path d="M6 3h8l4 4v14H6Z"/><path d="M9 12h6M9 16h6"/>', back: '<path d="M4 12a8 8 0 1 0 3-6.200"/><path d="M4 4v5h5"/>' };
export const btn = (text, cls, act, ic) => { const b = el('button', { type: 'button', className: 'btn ' + cls }, ic && icon(I[ic], 20), text); b.addEventListener('click', act); return b; };
// A short message. One with a button stays longer, and for as long as somebody is on it.
let toasting; export const toast = (words, ...more) => { const t = $('toast'), gone = () => { if (t.matches(':hover, :focus-within')) { toasting = setTimeout(gone, 2000); return; } t.classList.remove('on'); fill(t); }; fill(t, el('p', {}, words, ...more)); t.classList.add('on'); clearTimeout(toasting); toasting = setTimeout(gone, more.some(Boolean) ? 13e3 : 6500); };
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const slice = (n, done, big) => { // An orange. A piece for every task, filled in once it is done.
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = (t, r) => `${50 + r * Math.sin(t)} ${50 - r * Math.cos(t)}`, parts = Math.max(n, 1); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('class', 'orange'); s.setAttribute('aria-hidden', 'true'); let d = '<circle cx="50" cy="50" r="49" fill="#fb6b0e"/><circle cx="50" cy="50" r="43.500" fill="#fff3df"/>';
  for (let i = 0; i < parts; i++) { const a = i / parts * 2 * Math.PI + .045, b = (i + 1) / parts * 2 * Math.PI - .045, m = (a + b) / 2; d += parts === 1 ? `<circle cx="50" cy="50" r="38" class="${done ? 'full' : 'empty'}"/>` : `<path class="${i < done ? 'full' : 'empty'}" style="--n:${i}" d="M${p(m, 7)}L${p(a, 38)}A38 38 0 0 1 ${p(b, 38)}Z"/>`; }
  s.innerHTML = d + (big ? '' : ''); return s;
};
export function cheer(from) { // A few slices fly up. Not for people who asked for calm.
  if (calm.matches) return;
  const r = (from ?? document.body).getBoundingClientRect(), x = r.left + r.width / 2, y = Math.min(innerHeight - 60, r.top + r.height / 2);
  for (let i = 0; i < 16; i++) { const o = slice(8, 8); o.setAttribute('class', 'orange fly'); o.style.cssText = `left:${x}px;top:${y}px;--x:${(Math.random() - .5) * 420}px;--y:${-120 - Math.random() * 320}px;--r:${(Math.random() - .5) * 720}deg;--s:${14 + Math.random() * 26}px;animation-delay:${i * 18}ms`; document.body.append(o); setTimeout(() => o.remove(), 1900); }
}
export const waited = at => { const m = Math.max(1, Math.round((Date.now() - at) / 6e4)); return m < 60 ? `${m} minute${m > 1 ? 's' : ''}` : m < 48 * 60 ? `${Math.round(m / 60)} hour${Math.round(m / 60) > 1 ? 's' : ''}` : `${Math.round(m / 1440)} days`; };
export const dialog = (title, ...inside) => { const d = el('dialog', { className: 'sheet' }), x = el('button', { type: 'button', className: 'x', 'aria-label': 'Close' }, icon(I.close)); d.setAttribute('aria-label', title); x.addEventListener('click', () => d.close()); fill(d, x, el('h2', {}, title), inside); d.addEventListener('close', () => setTimeout(() => d.remove())); d.addEventListener('click', e => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal(); return d; };

export let me = null, site = null; // site: { n, content }, once it is loaded
export const can = role => me?.roles.includes(role);
export const setSite = s => { site = { right: site?.right, ...s }; rules = ruleset(facts(s.content)); rulesAr = ruleset(facts(arabicOf(s.content))); };
export let rules = null, rulesAr = null; // rulesAr: the same with Arabic names, for letters to parents.
export async function getSite(fresh) {
  if (site && !fresh) return site;
  if (can('Website')) setSite(await ask('GET', '/admin/content')); else { site = { n: 0, content: (await import('./make/content.js')).CONTENT }; const now = await import('../live/data.js?' + Date.now()); site.content = { ...site.content, BRANCHES: now.BRANCHES }; rules = ruleset(now); rulesAr = ruleset({ ...now, ...now.AR }); } // Names, prices and branches as they are live.
  return site;
}
// Every call goes through here: whoever is not signed in any more is taken to the door, and nothing they typed is lost.
export async function ask(method, path, body) { try { return await api(method, path, body); } catch (err) { if (err.status === 401) { onOut(); door('Your session is over. Please sign in again: what you typed is still here.'); } throw err; } }
const onOut = () => { leaving?.(); leaving = null; };

// Open sheets go. What was typed in them is kept where it was typed.
function shut() { for (const d of document.querySelectorAll('dialog')) { d.dataset.gone = 1; d.remove(); } }

// ---- the door
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), rnd = n => b64(crypto.getRandomValues(new Uint8Array(n))), here = location.origin + location.pathname.replace(/index\.html$/, '');
function door(words) { $('room').hidden = true; $('door').hidden = false; $('failed').textContent = words ?? ''; $('failed').hidden = !words; document.title = 'Sign in | Orange Wheels control room'; shut(); fill($('stage')); fill($('toast')); $('toast').classList.remove('on'); $('enter').focus({ preventScroll: true }); if (DEMO) { $('enter').querySelector('svg').remove?.(); $('enter-text').textContent = 'Have a look around'; $('door-hint').textContent = 'This is a preview with made-up families. In the real one you sign in here with your Microsoft work account.'; } }
$('enter').addEventListener('click', async () => {
  const b = $('enter'); if (isBusy(b)) return; b.setAttribute('aria-disabled', 'true'); $('failed').hidden = true;
  try {
    const c = await api('GET', '/admin/config');
    if (c.demo) { me = await api('POST', '/admin/login', {}); await open(); return; }
    if (!c.ready) { door('Signing in with Microsoft is not set up yet. The steps are in the README of the server.'); return; }
    // Microsoft checks who it is, on its own page. Only this browser, with the secret it keeps here, can use the answer.
    const verifier = rnd(48), state = rnd(16), { nonce } = await api('POST', '/admin/start', {}), challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem('ow-door', JSON.stringify({ verifier, state, back: location.hash, c }));
    location.href = `${c.login}/${c.tenant}/oauth2/v2.0/authorize?` + new URLSearchParams({ client_id: c.client, response_type: 'code', redirect_uri: here, response_mode: 'query', scope: 'openid profile email', prompt: 'select_account', state, nonce, code_challenge: challenge, code_challenge_method: 'S256' });
    return;
  } catch (err) { door(err.error ?? 'That did not work. Please try again.'); } finally { b.removeAttribute('aria-disabled'); }
});
async function comeBack(q) { // From Microsoft's page, with an answer.
  const kept = JSON.parse(sessionStorage.getItem('ow-door') ?? 'null'); sessionStorage.removeItem('ow-door'); history.replaceState(null, '', here + (kept?.back ?? ''));
  if (q.get('error')) throw { error: /consent|AADSTS65|AADSTS90094/.test(q.get('error_description') ?? '') ? 'Your Microsoft administrator has to approve the control room first.' : /AADSTS50105/.test(q.get('error_description') ?? '') ? 'Nobody has given you access yet. Ask your Microsoft 365 administrator to add you.' : 'Microsoft did not sign you in. Please try again.' };
  if (!kept || q.get('state') !== kept.state) throw { error: 'That sign-in was started somewhere else. Please try again.' };
  const res = await fetch(`${kept.c.login}/${kept.c.tenant}/oauth2/v2.0/token`, { method: 'POST', body: new URLSearchParams({ client_id: kept.c.client, grant_type: 'authorization_code', code: q.get('code'), redirect_uri: here, code_verifier: kept.verifier, scope: 'openid profile email' }) }).catch(() => null), got = await res?.json().catch(() => null);
  if (!got?.id_token) throw { error: 'Microsoft did not answer as expected. Please try again.' };
  return api('POST', '/admin/login', { token: got.id_token });
}

// ---- the tabs
const TABS = [['today', 'Today', 'today'], ['website', 'Website', 'site', 'Website'], ['parties', 'Parties', 'party', 'Bookings'], ['passes', 'Passes', 'pass', 'Bookings']];
export const go = to => { if (location.hash === '#' + to) route(); else location.hash = to; };
let leaving = null, trip = 0; export const onLeave = f => { leaving = f; };
async function route(focus) {
  const mine = ++trip; for (const d of document.querySelectorAll('dialog[open]')) d.close();
  const [tab, ...rest] = where().split('/'), t = TABS.find(x => x[0] === tab && (!x[3] || can(x[3]))) ?? TABS[0];
  for (const a of $('tabs').children) if (a.dataset.tab === t[0]) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  leaving?.(); leaving = null; document.title = `${t[1]} | Orange Wheels control room`; document.body.dataset.tab = t[0]; const stage = el('div', { className: 'tab' }, el('p', { className: 'wait' }, 'One moment…')); fill($('stage'), stage); // Each tab has a box of its own: one that arrives late does not push out the next one.
  try { await { today, website: async (...a) => (await import('./site.js')).website(...a), parties: async (...a) => (await import('./families.js')).parties(...a), passes: async (...a) => (await import('./families.js')).passes(...a) }[t[0]](stage, rest); if (focus === true && mine === trip) (stage.querySelector('h1') ?? $('stage')).focus?.({ preventScroll: true }); } catch (err) { if (err?.status !== 401) { console.error(err); fill(stage, el('p', { className: 'failed' }, err.error ?? 'Something went wrong. ', btn('Try again', 'plain', () => route()))); } }
}
const where = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
let first = true;
async function open() {
  $('door').hidden = true; $('room').hidden = false;
  fill($('tabs'), TABS.filter(t => !t[3] || can(t[3])).map(([id, name, ic]) => { const a = el('a', { href: '#' + id }, icon(I[ic]), el('span', {}, name)); a.dataset.tab = id; a.addEventListener('click', e => { if (location.hash === '#' + id) { e.preventDefault(); route(); } }); return a; }));
  $('me').textContent = me.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(); $('me').setAttribute('aria-label', `${me.name}, menu`);
  fill($('me-menu'), el('p', {}, el('strong', {}, me.name), el('small', {}, me.mail)), btn('Sign out', 'plain', async () => { try { await api('POST', '/admin/logout', {}); } catch (err) { if (err.status !== 401) { toast('You are still signed in. ' + (err.error ?? '')); return; } } onOut(); me = null; site = null; try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('ow-note-')) sessionStorage.removeItem(k); } catch { /* nothing kept */ } $('me-menu').hidden = true; history.replaceState(null, '', here); door(); }));
  if (first) { first = false; const menu = on => { $('me-menu').hidden = !on; $('me').setAttribute('aria-expanded', on); }, box = document.querySelector('.me'); $('me').addEventListener('click', () => menu($('me-menu').hidden)); document.addEventListener('click', e => { if (!box.contains(e.target)) menu(false); }); box.addEventListener('focusout', e => { if (e.relatedTarget && !box.contains(e.relatedTarget)) menu(false); }); box.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('me-menu').hidden) { menu(false); $('me').focus(); } }); document.querySelector('#room .skip').addEventListener('click', e => { e.preventDefault(); $('stage').focus(); $('stage').scrollIntoView(); }); addEventListener('hashchange', () => { if (me) route(true); }); }
  score(); await route(true);
}

// ---- today: a few small things, and an orange that fills up
export const HOLIDAYS = [['2027-01-01', 'New Year’s Day'], ['2027-03-09', 'Eid Al Fitr', 4], ['2027-05-15', 'Arafah Day and Eid Al Adha', 4], ['2027-06-06', 'Islamic New Year', 1], ['2027-08-14', 'The Prophet’s birthday', 1], ['2027-12-02', 'National Day (Eid Al Etihad)'], ['2027-12-03', 'National Day (Eid Al Etihad)'], ['2028-01-01', 'New Year’s Day']]; // A number: the moon decides, and it may last so many days.
// The points come from the server, so that the number at the top is always the right one.
export const score = async () => { try { points((await api('GET', '/admin/me')).points ?? 0); } catch { /* only a number */ } };
const points = n => { fill($('points'), slice(8, 8), el('strong', {}, String(n)), el('span', { className: 'sr' }, ' points this week')); };
function missions(t, c, seen) {
  const right = (ref, words = 'Still right') => [words, async b => { busy(b, true, 'Noted'); return (await ask('POST', '/admin/checked', { ref, later: words === 'Not now' })).points ?? 10; }], out = [], day = dayNow(), old = (ref, days) => !(t.checked[ref] > Date.now() - days * 864e5), pic = n => `${root}media/${n}.webp`, add = m => out.push(m);
  for (const p of t.waiting.length > 3 ? [t.waiting[0], t.waiting[1], t.waiting.at(-1)] : t.waiting) add({ kind: 'party', pic: pic(`party/${p.theme === 'help' ? 'orange' : p.theme}-s`), title: p.child ? `${p.child} turns ${p.age}` : `${[8, 11].includes(p.age) ? 'An' : 'A'} ${p.age}${[, 'st', 'nd', 'rd'][p.age] ?? 'th'} birthday`, text: `${sayDay(p.day, { year: undefined })}. ${p.name} has been waiting for ${waited(p.at)}.`, late: Date.now() - p.at > 864e5, worth: 20, act: ['Answer', () => go('parties/' + p.ref)] });
  const extra = (t.waitingAll ?? t.waiting.length) - 3; if (extra > 0) add({ kind: 'more', pic: pic('party/carnival-s'), title: extra === 1 ? 'One more parent is waiting' : `${extra} more parents are waiting`, text: 'They are all on the board.', act: ['Open the board', () => go('parties')] });
  for (const o of t.odd) add({ kind: 'odd', pic: pic('pages/front-s'), title: 'A payment does not match', text: `Pass ${o.id}: ${o.what}. Look it up at your payment provider.`, late: true, act: ['Find the pass', () => go('passes/' + o.id)], other: right('odd-' + o.id, 'Sorted out') });
  if (!can('Website')) return out;
  const next = HOLIDAYS.find(([d]) => d >= day && d <= addDays(day, 24) && old('day-' + d, 60) && !c.BRANCHES.some(b => b.special?.[d]));
  if (next) add({ kind: 'day', pic: pic('pages/front-s'), title: `${next[1]}: what are the hours?`, text: `${sayDay(next[0], { year: undefined })}${next[2] ? ', expected. The moon decides' : ''}. The website now shows the usual hours at every branch.`, worth: 10, act: ['Change them', () => go('website/special/' + next[0])], other: right('day-' + next[0], 'As usual') });
  const coming = c.EVENTS.filter(e => !e.hidden && ends(e) > Date.now()), last = Math.max(0, ...coming.map(ends));
  if (last < Date.now() + 5 * 864e5 && old('events', 5)) add({ kind: 'events', pic: pic('pages/hall-s'), title: coming.length ? `From ${sayDay(addDays(dayNow(new Date(last)), 1), { weekday: undefined, year: undefined })} only the two clubs are on` : 'Only the two clubs are on', text: 'Parents and search engines like to see what comes next.', worth: 15, act: ['Add something', () => go('website/event/new')], other: right('events', 'Not now') });
  // One thing a day to look at with fresh eyes. It takes a second, and the website stays true.
  const ask1 = (ref, days, m) => old(ref, days) && add({ worth: 10, ...m, other: right(ref) }), price = id => c.PLAY.find(p => p.id === id).price, turn = Math.floor(Date.parse(day) / 864e5), b = c.BRANCHES[turn % c.BRANCHES.length], q = c.FAQ[turn % c.FAQ.length];
  ask1('prices', 30, { kind: 'prices', pic: pic('pages/town-s'), title: 'Are the prices right?', text: `Two hours ${aed(price('play-2h'))}, half day ${aed(price('play-half'))}, full day ${aed(price('play-full'))}, the club ${aed(c.MEMBERSHIP.price)}.`, act: ['Change one', () => go('website/page/prices')] });
  ask1('hours-' + b.id, 20, { kind: 'hours', pic: c.PICTURES['at-' + b.id] ? `${root}${c.PICTURES['at-' + b.id].src}-s.webp` : pic('pages/front-s'), title: `${b.name}: are the hours right?`, text: sayHours(b.hours).join('. ') + '.', act: ['Change them', () => go('website/branch/' + b.id)] });
  const arabic = lacking(c).length + outdated(c, seen).length; if (arabic) add({ kind: 'arabic', pic: pic('pages/hall-s'), title: arabic === 1 ? 'One text needs its Arabic' : `${arabic} texts need their Arabic`, text: 'New in English, or changed since. The Arabic website shows them in English, or still says the old thing.', worth: 15, act: ['Look at them', () => go('website/arabic')] });
  if (out.length < 5 && !c.WORDS.terms) add({ kind: 'terms', pic: pic('pages/cafe-s'), title: 'The terms are still on the old website', text: 'Copy the text over once, and it has a page of its own here.', worth: 15, act: ['Paste them', () => go('website/terms')] });
  if (out.length < 5) { const bare = c.BRANCHES.filter(x => !c.PICTURES['at-' + x.id]), x = bare[turn % (bare.length || 1)]; if (x && old('photo-' + x.id, 20)) add({ kind: 'photo', pic: pic('pages/windmill-s'), title: `${x.name} has no photo of its own`, text: 'A real one of the entrance helps parents find it, and Google too.', worth: 15, act: ['Add a photo', () => go('website/branch/' + x.id)], other: right('photo-' + x.id, 'Not now') }); }
  if (out.length < 5) ask1('faq-' + q.id, 40, { kind: 'faq', pic: pic('pages/cafe-s'), title: 'Is this answer still true?', text: `“${q.q}”`, act: ['Read it', () => go('website/question/' + q.id)] });
  return out.slice(0, 7);
}
async function today(stage) {
  const [t, s] = await Promise.all([ask('GET', '/admin/today'), getSite()]); if (!stage.isConnected) return; const c = s.content, list = missions(t, c, s.right), day = dayNow(), done = new Set(); let n = t.team.reduce((k, x) => k + x.today, 0) ? Math.min(5, Math.ceil(t.team.reduce((k, x) => k + x.today, 0) / 15)) : 0;
  const total = () => n + list.length - done.size, wheel = el('div', { className: 'wheel' }), hour = (new Date().getUTCHours() + 4) % 24, hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const say = () => { const left = list.length - done.size; fill(wheel, slice(Math.max(total(), 1), n), el('p', {}, el('strong', {}, left ? String(left) : 'All done'), left ? el('span', {}, left === 1 ? 'thing to do' : 'things to do') : null)); };
  const card = m => {
    const li = el('li', { className: 'mission' + (m.late ? ' late' : '') }), finish = got => { done.add(m); n++; li.classList.add('gone'); if (got) cheer(li); score(); const next = li.nextElementSibling ?? li.previousElementSibling; setTimeout(() => { li.remove(); say(); if (!ul.children.length) fill(ul, allDone()); (next?.querySelector('.btn') ?? ul.querySelector('h2'))?.focus({ preventScroll: true }); const left = list.length - done.size; aloud(left ? `Done. ${left} left.` : 'Done. The orange is full.'); }, calm.matches ? 0 : 420); };
    const main = btn(m.act[0], '', m.act[1]), other = m.other && btn(m.other[0], 'plain', async e => { const b = e.currentTarget; if (isBusy(b)) return; try { finish(await m.other[1](b)); } catch (err) { if (err.status !== 401) toast(err.error); busy(b, false); } }, 'check');
    fill(li, el('img', { src: m.pic, alt: '' }), el('div', {}, el('h2', {}, m.title), el('p', {}, m.text)), el('div', { className: 'do' }, main, other || null), m.worth && el('span', { className: 'worth' }, `+${m.worth}`));
    return li;
  };
  const allDone = () => el('li', { className: 'mission calm' }, el('img', { src: root + 'media/pages/hall-s.webp', alt: '' }), el('div', {}, el('h2', { tabIndex: -1 }, 'The orange is full'), el('p', {}, 'The website is up to date, and nobody is waiting. See you tomorrow.')));
  const ul = el('ul', { className: 'missions' }, ...(list.length ? list.map(card) : [allDone()]));
  // Who is coming today, branch by branch
  const now = t.sold.filter(x => x.day === day), most = Math.max(1, ...now.map(x => x.kids)), kids = now.reduce((k, x) => k + x.kids, 0), week = [-6, -5, -4, -3, -2, -1, 0].map(i => { const d = addDays(day, i); return { d, money: t.paid?.[d] ?? 0 }; }), top = Math.max(1, ...week.map(w => w.money));
  const coming = can('Bookings') && el('section', { className: 'card' }, el('h2', {}, kids ? `${kids} ${kids === 1 ? 'child has' : 'children have'} a pass for today` : 'No passes for today yet'), el('ul', { className: 'bars' }, ...now.sort((a, b) => b.kids - a.kids).map(x => el('li', {}, el('span', {}, c.BRANCHES.find(b => b.id === x.branch)?.name ?? x.branch), el('i', { style: `--w:${x.kids / most * 100}%;--in:${x.came / x.kids * 100}%` }), el('strong', {}, el('span', { 'aria-hidden': 'true' }, `${x.came}/${x.kids}`), el('span', { className: 'sr' }, `${x.came} of ${x.kids} are in`))))), now.length ? el('p', { className: 'hint' }, 'Dark, and the first number: already in.') : null,
    el('h3', {}, 'Paid online, last seven days'), el('div', { className: 'cols', role: 'img', 'aria-label': week.map(w => `${sayDay(w.d, { year: undefined })}: ${aed(w.money)}`).join('. ') }, ...week.map(w => el('span', {}, el('b', {}, w.money ? String(w.money) : ''), el('i', { style: `--h:${w.money / top * 100}%` }), el('small', {}, sayDay(w.d, { weekday: 'short', day: undefined, month: undefined, year: undefined }))))));
  const best = Math.max(1, ...t.team.map(x => x.points)), team = el('section', { className: 'card team' }, el('h2', {}, 'This week'), t.team.length ? el('ol', {}, ...t.team.map(x => el('li', {}, el('span', {}, x.who === t.me ? `${x.name.split(' ')[0]} (you)` : x.name.split(' ')[0]), el('i', { style: `--w:${x.points / best * 100}%` }), el('strong', {}, String(x.points))))) : el('p', {}, 'Nobody has points yet. The first one is easy.'), t.streak > 1 ? el('p', { className: 'streak' }, slice(8, 8), `${t.streak} days in a row that somebody looked after the website`) : null);
  const warn = [!t.mail && can('Bookings') && 'Emails are not connected yet: parents get no email with their pass or their sign-in code. Whoever set up the server can connect them.', !t.pay && c.PASSES.on && 'Passes are switched on, but the payment account is not connected. Nobody can buy one yet.'].filter(Boolean);
  fill(stage, el('div', { className: 'today' }, el('section', { className: 'hello' }, wheel, el('div', {}, el('h1', { tabIndex: -1 }, `${hello}, ${me.name.split(' ')[0]}`), el('p', {}, list.length ? 'A few small things keep the website fresh and the parents happy.' : 'Everything is looked after.'))), warn.map(w => el('p', { className: 'failed' }, w)), ul, el('div', { className: 'two' }, coming, team)));
  say();
}
export { hoursOn, sayOpen, weekday, sayDay, dayNow, addDays, sayHours, ends };

// ---- the start
async function start() { // Not awaited: the tabs load their own files, and those need this one to be finished.
  const q = new URLSearchParams(location.search);
  try { me = q.has('code') || q.has('error') ? await comeBack(q) : await api('GET', '/admin/me'); await open(); } catch (err) { door(err?.status === 401 && !q.has('code') ? '' : err?.error ?? 'Something went wrong. Please load the page again.'); }
}
start();
