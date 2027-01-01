// Changing the website by looking at it. The real page is in the middle. A click on something opens what it is made of, and
// the page changes while you type. Nothing goes live before "Publish", and every version can be brought back.
import { $, el, fill, btn, icon, I, busy, ask, getSite, setSite, site, go, root, toast, cheer, dialog, onLeave, slice, HOLIDAYS, DEMO, aed, dayNow, addDays, sayDay, sayHours, sayOpen, ends, score, me } from './admin.js';
import { aloud } from '../js/form.js';
import { files } from './make/files.js';
import { checkContent, TAG } from './make/check.js';
import { changes, apply, say, worthSaying, lacking, outdated, thing, GROUP } from './make/changes.js';
import { tokens as filled } from './make/pages.js';
import { arabic } from './make/arabic.js';
import { within } from '../js/say.js';
import { CONTENT } from './make/content.js';

let tongue = 'en', right = {}; // Which language is on the page in the middle. right: Arabic texts that were looked at again.
const ar = () => tongue === 'ar', tokens = d => (ar() ? within('ar', () => filled(arabic(d))) : filled(d));
const old = () => outdated(draft, right), toDo = () => lacking(draft).length + old().length; // The Arabic that has to be looked at.
const copy = x => structuredClone(x), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let draft = null, base = null, baseN = 0, back = [], forth = [], page = 'index.html', wide = matchMedia('(min-width: 1100px)').matches, picked = null, front = null, frame, panel, bar, timer;
const DRAFT = () => 'ow-draft-' + me.id, PAGES = [['index.html', 'Home', 'pages/front-s'], ['prices/index.html', 'Prices', 'pages/town-s'], ['birthdays/index.html', 'Birthdays', 'pages/party-s'], ['whats-on/index.html', 'What’s on', 'pages/hall-s'], ['locations/index.html', 'Locations', 'pages/front-s'], ['membership/index.html', 'Membership', 'pages/soft-s'], ['questions/index.html', 'Questions', 'pages/cafe-s'], ['schools/index.html', 'Schools', 'pages/windmill-s'], ['about/index.html', 'About', 'pages/toddlers-s'], ['zones/treehouse/index.html', 'Treehouse', 'pages/treehouse-s'], ['zones/playground/index.html', 'Playground', 'pages/playground-s'], ['zones/activity-corner/index.html', 'Activity Corner', 'pages/crafts-s'], ['passes/index.html', 'Pass shop', 'pages/front-s']];
const at = (list, id) => list.find(x => x.id === id), list = () => changes({ ...base, SITE: 0, STALE: 0 }, { ...draft, SITE: 0, STALE: 0 });
// A piece of the content by its address, such as PLAY/play-2h/price.
const get = path => path.split('/').reduce((o, k) => (Array.isArray(o) ? at(o, k) : o?.[k]), draft);

// ---- changing. Every change can be undone; quick ones in a row (typing) count as one.
let lastKey = '', lastAt = 0;
function change(key, f, still) { // still: the page already shows it (somebody types right in it)
  if (key !== lastKey || Date.now() - lastAt > 1500) { back.push(JSON.stringify(draft)); if (back.length > 100) back.shift(); } lastKey = key; lastAt = Date.now(); forth = [];
  f(draft); keep(); tools(); if (!still) paint();
}
const keep = () => { try { if (!list().length) localStorage.removeItem(DRAFT()); else localStorage.setItem(DRAFT(), JSON.stringify({ n: baseN, base, draft })); } catch { /* It lives as long as this page. */ } };
function step(from, to) { if (!from.length) return; to.push(JSON.stringify(draft)); draft = JSON.parse(from.pop()); lastKey = ''; keep(); tools(); paint(true); if (again) again(); }
let again = null; // Draws the open panel once more, with what it is now.
const keys = e => { const k = e.key.toLowerCase(); if (!(e.metaKey || e.ctrlKey) || !['z', 'y'].includes(k) || /INPUT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable) return; e.preventDefault(); if (e.shiftKey || k === 'y') step(forth, back); else step(back, forth); };

// ---- the page in the middle
const pics = html => (DEMO ? html.replace(/(?:\.\.\/)*(live\/[\w-]+?)(-s)?\.webp/g, (all, id) => globalThis.owPictures?.[id] ?? all) : html);
function make() {
  const all = files(draft, front, { demo: DEMO, only: page, ...(!ar() && { lang: 'en' }) }), up = ar() ? 'ar/' : '';
  return pics(all[up + page] ?? all[up + 'index.html'] ?? files(draft, front, { demo: DEMO, only: 'index.html' })[up + 'index.html']).replace(/<script[^>]*type="module"[^]*?<\/script>/g, '').replace(/<script(?! type="application)[^>]*>[^]*?<\/script>/g, '').replace(/<noscript>[^]*?<\/noscript>/g, '');
}
const LOOK = `[data-e] { cursor: pointer; } html { scroll-behavior: auto !important; } .top { position: static !important; } .dock, .consent, .demo-note { display: none !important; } #shop, #party { display: block !important; } .closed { display: none; }
[data-e]:not(:has([data-e]:hover)):hover, [data-e].edit-on { outline: 3px solid #0a6f67 !important; outline-offset: 4px; border-radius: 6px; box-shadow: 0 0 0 4px #fff; } [data-e]:focus-visible { outline: 4px solid #0a6f67 !important; outline-offset: 4px; box-shadow: 0 0 0 4px #fff; } .hero[data-e]:hover { outline-offset: -4px; } [contenteditable] { cursor: text; outline: 3px solid #0a8f84 !important; background: rgb(255 255 255 / .16); } .chip { display: inline-block; padding: 0 .3em; border-radius: .35em; background: #ffd37a; color: #1f0f02; }
@media (hover: none) { [data-e]:not(header, section, div, li) { outline: 2px dashed rgb(10 143 132 / .7); outline-offset: 3px; } } body.inner-page { padding-top: 0 !important; }`;
let held = false; // A finger is down on the page: it is not changed under it, or the click would get lost.
function paint(now) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (held) { paint(); return; }
    const doc = frame.contentDocument; if (!doc?.body || doc.querySelector('[contenteditable="true"], [contenteditable="plaintext-only"]')) return; /* Somebody writes on the page: it is drawn again when they are done. */ let html; try { html = make(); } catch (err) { console.error(err); toast('The page cannot be drawn with this. Undo your last change.'); return; }
    const y = frame.contentWindow.scrollY, next = new DOMParser().parseFromString(html, 'text/html'), at = doc.activeElement?.dataset?.e, open = [...doc.querySelectorAll('details[open][data-e]')].map(d => d.dataset.e);
    doc.body.className = next.body.className; doc.body.replaceChildren(...next.body.childNodes); for (const d of doc.querySelectorAll('details[data-e]')) if (open.includes(d.dataset.e)) d.open = true;
    reach(doc); frame.contentWindow.scrollTo(0, y); mark(); if (at) find(at)?.focus({ preventScroll: true });
  }, now ? 0 : 120);
}
const find = path => frame.contentDocument.querySelector(`[data-e="${CSS.escape(path)}"]`);
// Everything that can be changed can be reached with the Tab key, and opened with Enter.
function reach(doc) { for (const e of doc.querySelectorAll('[data-e]')) if (!e.matches('details')) { e.tabIndex = 0; e.setAttribute('aria-description', 'Press Enter to change this'); } }
// The picked thing gets a frame. go: and is brought into view.
function mark(go) {
  for (const e of frame.contentDocument.querySelectorAll('.edit-on')) e.classList.remove('edit-on'); if (!picked) return;
  const all = frame.contentDocument.querySelectorAll(`[data-e="${CSS.escape(picked)}"]`); for (const e of all) e.classList.add('edit-on'); const e = all[0]; if (!e) return; if (e.matches('details')) e.open = true;
  if (go) { const b = e.getBoundingClientRect(), h = frame.contentWindow.innerHeight; if (b.top < 0 || b.top > h * .7) e.scrollIntoView({ block: 'center' }); }
}
function load(file, then) {
  page = file; for (const b of document.querySelectorAll('.pages button')) if (b.dataset.page === file || (file.startsWith('locations/') && b.dataset.page === 'locations/index.html')) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  let html; try { html = make(); } catch (err) { console.error(err); toast('The page cannot be drawn. Go back to an earlier version.'); html = front; } html = html.replace('<head>', `<head><base href="${root}${ar() ? 'ar/' : ''}${file.replace(/index\.html$/, '')}"><style>${LOOK}</style>`);
  frame.onload = () => { listen(frame.contentDocument); reach(frame.contentDocument); mark(true); if (!picked && !again && panel.classList.contains('open') === false) fill(panel, start()); then?.(); };
  frame.srcdoc = html;
}
function listen(doc) {
  doc.addEventListener('click', e => {
    const inside = e.target.closest('[contenteditable]'); if (inside) { e.preventDefault(); return; }
    e.preventDefault(); const hit = e.target.closest('[data-e]'), a = e.target.closest('a[href]'), q = e.target.closest('summary');
    if (a && (!hit || !/^(WORDS|PLAY|DROP|NOTICE)/.test(hit.dataset.e))) { const f = new URL(a.getAttribute('href'), doc.baseURI).href.replace(/#.*/, ''); if (f.startsWith(root)) { let to = f.slice(root.length).replace(/(^|\/)$/, '$1index.html'); if (a.matches('.lang')) { speak(ar() ? 'en' : 'ar'); return; } to = to.replace(/^ar\//, ''); if (/^(staff|passes\/my|birthdays\/book|privacy|terms)/.test(to)) { toast('That page is not changed here.'); return; } if (to !== page) { close(); load(to); return; } } if (!hit) return; }
    if (q && !hit) { q.parentNode.toggleAttribute('open'); return; } if (q) q.parentNode.setAttribute('open', '');
    if (!hit) { close(); return; }
    pick(hit.dataset.e, hit, e);
  }, true);
  doc.addEventListener('pointerdown', () => { held = true; }, true); for (const t of ['pointerup', 'pointercancel']) doc.addEventListener(t, () => { setTimeout(() => { held = false; }, 60); }, true);
  doc.addEventListener('keydown', e => { const hit = e.target.closest('[data-e]'); if (!hit || e.target.closest('[contenteditable]') || (e.key !== 'Enter' && e.key !== ' ') || (e.target.closest('a[href]') && e.target !== hit)) return; e.preventDefault(); pick(hit.dataset.e, hit, null, true); });
  doc.addEventListener('submit', e => e.preventDefault(), true);
  doc.addEventListener('keydown', keys);
}
let from = null; // Where the keyboard was in the page: closing the panel goes back there.
function pick(path, element, e, byKey) { from = byKey ? path : null; const w = /^WORDS\/(?!terms|pass-rules)(.+)/.exec(path); if (w && element) return write(w[1], element, e); open(path); }

// ---- a headline or a line is written right where it stands
function write(key, element, e) {
  close(); const spot = e && (element.ownerDocument.caretRangeFromPoint?.(e.clientX, e.clientY) ?? null); const f = tokens(draft), doc = element.ownerDocument, first = (ar() ? draft.AR['WORDS/' + key] : draft.WORDS[key]) ?? null, was = first ?? original(key, element);
  element.replaceChildren(...was.split(/(\{[\w-]+\})/).map(t => { const k = /^\{([\w-]+)\}$/.exec(t)?.[1]; if (!k || !f[k]) return doc.createTextNode(t); const c = doc.createElement('span'); c.className = 'chip'; c.contentEditable = 'false'; c.dataset.k = k; c.textContent = f[k]; return c; }));
  try { element.contentEditable = 'plaintext-only'; } catch { element.contentEditable = 'true'; } element.focus();
  { const now = spot && doc.caretRangeFromPoint(e.clientX, e.clientY), sel = doc.getSelection(), end = doc.createRange(); end.selectNodeContents(element); end.collapse(false); sel.removeAllRanges(); sel.addRange(now && element.contains(now.startContainer) ? now : end); } // Where they clicked, or at the end.
  const text = () => [...element.childNodes].map(n => (n.dataset?.k ? `{${n.dataset.k}}` : n.textContent)).join('').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const typed = () => { const t = text(); change((ar() ? 'AR' : '') + 'WORDS/' + key, d => { const to = ar() ? d.AR : d.WORDS, k = ar() ? 'WORDS/' + key : key; if (t && t !== original(key, element)) to[k] = t; else delete to[k]; }, true); };
  const done = () => { element.removeEventListener('input', typed); element.removeEventListener('blur', done); element.removeAttribute('contenteditable'); close(); paint(); };
  element.addEventListener('input', typed); element.addEventListener('blur', done);
  element.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); element.blur(); setTimeout(() => find('WORDS/' + key)?.focus({ preventScroll: true }), 200); } });
  sheet('Write', el('p', {}, 'Type right on the page. Press Enter when you are done.'), Object.keys(f).length && /\{/.test(was) ? el('p', { className: 'hint' }, 'The coloured part fills itself in, so it is always right.') : null, first !== null ? btn('Back to the first text', 'plain', () => { change('w' + key, d => { if (ar()) delete d.AR['WORDS/' + key]; else delete d.WORDS[key]; }); close(); }, 'back') : null);
}
const firsts = {}; // What it says where nobody has changed it.
function original(key, element) {
  return firsts[tongue + key] ??= (() => {
    const all = files({ ...draft, WORDS: {}, AR: Object.fromEntries(Object.entries(draft.AR).filter(([k]) => !k.startsWith('WORDS/'))) }, front, { demo: DEMO, only: page }), html = all[(ar() ? 'ar/' : '') + page] ?? '', m = new RegExp(`data-e="WORDS/${key}"[^>]*>([^]*?)</(?:h1|h2|h3|p|span)>`).exec(html), box = document.createElement('div'), f = tokens(draft); box.innerHTML = m?.[1] ?? element.innerHTML;
    let t = box.textContent.replace(/[\u00a0]/g, ' ').replace(/[\u2066-\u2069]/g, ''); for (const [k, names] of Object.entries({ 'membership-line': ['member'], 'about-line': ['Areas', 'areas', 'Count'], 'home-line': ['Areas', 'places'] })) if (k === key) for (const n of names) t = t.replace(f[n], `{${n}}`); return t.trim();
  })();
}

// ---- the panel: what a thing is made of
// The panel: what a thing is made of. Drawn again (the same title), it keeps its place and the field somebody is in. A new one
// starts at the top, and says its name to a screen reader.
const called = e => (e.labels?.[0] ?? panel.querySelector(`label[for="${e.id}"]`))?.textContent || e.getAttribute('aria-label') || e.textContent, controls = () => [...panel.querySelectorAll('button, input, textarea, select, summary, a')];
function sheet(title, ...inside) {
  const same = panel.dataset.key === (picked ?? '') + title && panel.classList.contains('open'), at = document.activeElement, was = same && panel.contains(at) ? controls().indexOf(at) : -1, name = was >= 0 ? called(at) : '', y = panel.scrollTop, open = [...panel.querySelectorAll('details')].map(d => d.open);
  panel.dataset.key = (picked ?? '') + title; panel.classList.add('open'); panel.classList.remove('folded');
  const x = el('button', { type: 'button', className: 'x', 'aria-label': 'Close' }, icon(I.close)), h = el('h2', { tabIndex: -1 }, title); x.addEventListener('click', () => close(true)); fill(panel, x, h, inside);
  if (same) { panel.scrollTop = y; [...panel.querySelectorAll('details')].forEach((d, i) => { if (open[i]) d.open = true; }); if (was >= 0) { const all = controls(), good = all.map((e, i) => [Math.abs(i - was), e]).filter(([, e]) => called(e) === name && !e.disabled).sort((a, b) => a[0] - b[0])[0]?.[1]; (good ?? all[Math.min(was, all.length - 1)] ?? h).focus({ preventScroll: true }); } } else { panel.scrollTop = 0; if (title !== 'Write') h.focus({ preventScroll: innerHeight > 520 }); }
  return panel;
}
function close(focus) { picked = null; again = null; if (!panel) return; delete panel.dataset.key; panel.classList.remove('open'); fill(panel, start()); if (frame.contentDocument) mark(); if (focus) { const e = from && find(from); from = null; if (e) e.focus({ preventScroll: true }); else panel.querySelector('.tile')?.focus(); } }
// A text in the language of the page in the middle. In Arabic, the English one stands above it. address: where the Arabic is kept.
const own = (label, address, value, act, how = {}) => {
  if (!ar()) return line(label, value, act, how); const f = line(label, draft.AR[address] ?? '', v => change('AR' + address, d => { if (v.trim()) d.AR[address] = v; else delete d.AR[address]; }), { ...how, hint: value ? `In English: ${value}` : how.hint, rtl: true, place: '' });
  if (old().includes(address)) f.append(el('p', { className: 'heed' }, 'The English has changed since this was written. Is it still right? ', btn('Still right', 'plain tiny', async e => { const p = e.currentTarget.closest('.heed'); try { await ask('POST', '/admin/checked', { ref: 'ar:' + address }); right[address] = Date.now(); p.remove(); score(); } catch (err) { toast(err.error); } }, 'check'))); return f;
};
const line = (label, value, act, { rtl, hint, area, most = 140, type = 'text', id = 'f' + Math.random().toString(36).slice(2, 8), place } = {}) => { const i = el(area ? 'textarea' : 'input', { id, value: value ?? '', ...(area ? { rows: area } : { type }), ...(type === 'text' && { maxLength: most }), ...(place && { placeholder: place }), ...(rtl && { dir: 'rtl', lang: 'ar' }) }); i.addEventListener('input', () => act(i.value)); return el('div', { className: 'field' }, el('label', { htmlFor: id }, label), hint ? el('p', { className: 'hint' }, hint) : null, i); };
const flip = (label, on, act, hint) => { const i = el('input', { type: 'checkbox', checked: on, role: 'switch' }); i.addEventListener('change', () => act(i.checked)); return el('label', { className: 'switch' }, i, el('span', {}, label, hint ? el('small', {}, hint) : null)); };
function money(label, value, act, slim, none) { // A price: big, with plus and minus. What is no whole number is said, and never made into another one.
  const wrong = el('p', { className: 'wrong', role: 'alert', hidden: true }), i = el('input', { type: 'text', inputMode: 'numeric', value: value ?? '', 'aria-label': label }), was = Number(value) || 0;
  const read = () => { const t = i.value.trim().replace(/^(\d{1,3}),(\d{3})$/, '$1$2'), ok = /^\d{1,5}$/.test(t) || (t === '' && slim); wrong.hidden = ok; wrong.textContent = ok ? '' : 'Whole dirhams only, such as 129.'; box.classList.toggle('bad', !ok); act(t === '' ? '' : ok ? Number(t) : t); };
  const by = n => { const b = el('button', { type: 'button', 'aria-label': `Five ${n > 0 ? 'more' : 'less'}: ${label}` }, n > 0 ? '+' : '−'); b.addEventListener('click', () => { i.value = Math.max(0, (Number(i.value) || 0) + n); read(); aloud(`AED ${i.value}`); }); return b; };
  i.addEventListener('input', read); i.addEventListener('focus', () => i.select());
  const box = el('div', { className: 'money' + (slim ? ' slim' : '') }, slim ? el('p', {}, label) : null, el('div', {}, by(-5), el('span', {}, 'AED'), i, by(5)), wrong, was && !slim ? el('p', { className: 'hint' }, `It is ${aed(was)} now.`) : null); return box;
}
const HOURS = Array.from({ length: 49 }, (_, i) => i / 2), pickHour = (label, v, act, from = 0, to = 26) => { const s = el('select', { 'aria-label': label }, ...HOURS.concat([24.5, 25, 25.5, 26]).filter((h, i, a) => a.indexOf(h) === i && h >= from && h <= to).map(h => el('option', { value: h, selected: h === v }, h === 24 ? 'midnight' : h === 12 ? 'noon' : `${Math.floor(h % 24) % 12 || 12}${h % 1 ? ':30' : ''}${h % 24 < 12 ? 'am' : 'pm'}${h > 24 ? ' (night)' : ''}`))); s.addEventListener('change', () => act(Number(s.value))); return s; };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const strip = (a, z) => el('i', { className: 'open-bar', style: `--a:${Math.max(0, (a - 6) / 20 * 100)}%;--z:${Math.min(100, (z - 6) / 20 * 100)}%` });
function swap(list, i, by) { const [x] = list.splice(i, 1); list.splice(i + by, 0, x); }
const slug = (name, list) => { const s = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 34) || 'new'; let id = /^[a-z0-9]/.test(s) ? s : 'x-' + s, n = 2; while (id.length < 2 || at(list, id)) id = `${s}-${n++}`; return id; };

function open(path, still) {
  picked = path; again = () => open(path, true); mark(!still); const [area, id, field] = path.split('/'), full = `${area}/${id}`;
  if (['PLAY', 'DROP', 'WORKSHOP'].includes(area) || full === 'PARTY/extras') { const x = get(path); if (!x) return close(); return sheet((GROUP[area] ?? '') + x.name, money('Price', x.price, v => change(path, () => { get(path).price = v; })), area === 'PLAY' && x.pass ? el('p', { className: 'hint' }, 'The pass shop charges the same. It changes together with the page.') : null, el('details', { open: ar() }, el('summary', {}, ar() ? 'The name in Arabic' : 'Another name'), own('Name', path + '/name', x.name, v => change(path + 'n', () => { get(path).name = v; }), { most: 60 }))); }
  if (path === 'MEMBERSHIP/price') return sheet('The Orange Club, a month', money('Price', draft.MEMBERSHIP.price, v => change(path, d => { d.MEMBERSHIP.price = v; })), el('p', { className: 'hint' }, 'Every sentence with this price changes with it.'));
  if (path === 'PARTY/includes' || path === 'MEMBERSHIP/gives' || path === 'WORDS/pass-rules') return lines(path);
  if (full === 'PARTY/packages') { const x = get(path); return sheet(x.name, own('Name', path + '/name', x.name, v => change(path, () => { get(path).name = v; }), { most: 40 }), own('What it adds', path + '/line', x.line, v => change(path, () => { get(path).line = v; }), { area: 3, most: 200 }), flip('Show a price', Boolean(x.price), v => { change(path + 'p', () => { const p = get(path); if (v) p.price = { weekday: '', weekend: '' }; else delete p.price; }); open(path, true); }, 'For each child. The planner then shows what a party would cost.'), x.price ? [money('Monday to Friday', x.price.weekday, v => change(path, () => { get(path).price.weekday = v; }), true), money('Saturday and Sunday', x.price.weekend, v => change(path, () => { get(path).price.weekend = v; }), true)] : null); }
  if (area === 'ROOMS') { const x = get(path); return sheet(x.name, own('Name', path + '/name', x.name, v => change(path, () => { get(path).name = v; }), { most: 40 }), own('What it is', path + '/text', x.text, v => change(path, () => { get(path).text = v; }), { area: 4, most: 300 })); }
  if (area === 'FAQ') return id && at(draft.FAQ, id) ? question(id) : questions();
  if (area === 'EVENTS') return id && at(draft.EVENTS, id) ? event(id) : events();
  if (area === 'BRANCHES') return branch(id);
  if (area === 'PICTURES') return picture(id);
  if (area === 'NOTICE') return notice();
  if (field) return close();
}
function lines(path) {
  const plain = path === 'WORDS/pass-rules', read = () => (ar() ? [draft.AR[path] ?? [...find(path).querySelectorAll('li')].map(l => l.textContent)].flatMap(x => (Array.isArray(x) ? x : x.split('\n'))) : plain ? (draft.WORDS['pass-rules'] ?? [...frame.contentDocument.querySelectorAll('[data-e="WORDS/pass-rules"] li')].map(l => l.textContent).join('\n')).split('\n') : path === 'PARTY/includes' ? draft.PARTY.includes : draft.MEMBERSHIP.gives), put = l => change((ar() ? 'AR' : '') + path, d => { if (ar()) d.AR[path] = plain ? l.join('\n') : l; else if (plain) d.WORDS['pass-rules'] = l.join('\n'); else if (path === 'PARTY/includes') d.PARTY.includes = l; else d.MEMBERSHIP.gives = l; }), now = [...read()];
  const redraw = f => { f(now); put([...now]); lines(path); };
  sheet({ 'PARTY/includes': 'In every party', 'MEMBERSHIP/gives': 'What the club gives', 'WORDS/pass-rules': 'Pass rules' }[path], el('ul', { className: 'lines' }, ...now.map((t, i) => { const inp = el('textarea', { value: t, rows: 2, maxLength: 140, ...(ar() && { dir: 'rtl', lang: 'ar' }), 'aria-label': `Line ${i + 1}` }); inp.addEventListener('input', () => { now[i] = inp.value.replace(/\n/g, ' '); put([...now]); }); return el('li', {}, inp, small('up', 'Up', () => redraw(l => swap(l, i, -1)), !i), small('bin', 'Take it off', () => redraw(l => l.splice(i, 1)), now.length < 2)); })), btn('Add a line', 'plain', () => { redraw(l => l.push(ar() ? 'سطر جديد' : 'Something new')); [...panel.querySelectorAll('textarea')].at(-1)?.select(); }, 'plus'));
}
const small = (ic, label, act, off) => { const b = el('button', { type: 'button', className: 'small', disabled: Boolean(off), 'aria-label': label, title: label }, icon(I[ic], 19)); b.addEventListener('click', act); return b; };

function question(id) {
  const x = at(draft.FAQ, id); if (!x) return questions(); again = () => question(id); const path = 'FAQ/' + id, f = tokens(draft), a = own('Answer', path + '/a', x.a, v => change(path, () => { at(draft.FAQ, id).a = v; }), { area: 6, most: 900, hint: 'Something like {play-2h} is a price. It fills itself in.' });
  sheet('A question', own('Question', path + '/q', x.q, v => change(path, () => { at(draft.FAQ, id).q = v; }), { most: 140, place: 'What parents ask' }), a,
    el('details', {}, el('summary', {}, 'Put in a price'), el('div', { className: 'chips' }, ...Object.entries(f).filter(([k, v]) => /^AED/.test(v)).map(([k, v]) => btn(`${v} ${[...draft.PLAY, ...draft.DROP, ...draft.WORKSHOP].find(p => p.id === k)?.name.toLowerCase() ?? k.replace(/-/g, ' ')}`, 'plain tiny', () => { const t = a.querySelector('textarea'); t.setRangeText(`{${k}}`, t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input')); t.focus(); })))),
    flip('Also on the home page', x.home === true, v => change(path + 'h', () => { const q = at(draft.FAQ, id); if (v) q.home = true; else delete q.home; })), choose('Belongs to', [['visit', 'A visit'], ['party', 'Birthdays'], ['pass', 'Play passes']], x.about, v => change(path + 'a', () => { at(draft.FAQ, id).about = v; })),
    el('div', { className: 'acts' }, btn('All questions', 'plain', () => questions(), 'list'), btn('Take it off', 'plain', () => { change(path + 'x', d => { d.FAQ = d.FAQ.filter(q => q.id !== id); }); questions(); }, 'bin')));
}
const choose = (label, options, v, act) => { const n = 'r' + Math.random().toString(36).slice(2, 7); return el('fieldset', { className: 'field' }, el('legend', {}, label), el('div', { className: 'chips' }, ...options.map(([id, t]) => { const i = el('input', { type: 'radio', name: n, value: id, checked: id === v }); i.addEventListener('change', () => act(id)); return el('label', {}, i, el('span', {}, t)); }))); };
function questions() {
  picked = 'FAQ'; again = questions; mark();
  sheet('Questions', btn('Add a question', '', () => { const id = slug('q ' + Date.now().toString(36), draft.FAQ); change('q+' + id, d => d.FAQ.unshift({ id, about: 'visit', q: '', a: '' })); picked = 'FAQ/' + id; question(id); panel.querySelector('input')?.select(); }, 'plus'), el('ul', { className: 'rows' }, ...draft.FAQ.map((q, i) => { const b = el('button', { type: 'button' }, q.q || 'A new question'); b.addEventListener('click', () => { picked = 'FAQ/' + q.id; mark(true); question(q.id); }); return el('li', {}, b, small('up', `Up: ${q.q}`, () => { change('order', d => swap(d.FAQ, i, -1)); questions(); aloud(`Number ${i} now`); }, !i)); })));
}

// ---- what's on
function events() {
  picked = 'EVENTS'; again = events; mark(true); const state = e => (e.hidden ? 'Hidden' : ends(e) < Date.now() ? 'Over' : e.from > dayNow() ? `From ${sayDay(e.from, { weekday: undefined, year: undefined })}` : `Until ${sayDay(e.to, { weekday: undefined, year: undefined })}`);
  sheet('What’s on', btn('Add something', '', () => addEvent(), 'plus'), el('ul', { className: 'rows' }, ...[...draft.EVENTS].sort((a, b) => b.to.localeCompare(a.to)).map(e => { const b = el('button', { type: 'button', className: ends(e) < Date.now() || e.hidden ? 'over' : '' }, e.name || 'Something new', el('small', {}, state(e))); b.addEventListener('click', () => { picked = 'EVENTS/' + e.id; mark(true); event(e.id); }); return el('li', {}, b); })), el('p', { className: 'hint' }, 'What is over goes from the website by itself.'));
}
function addEvent(like) { let day = like ? addDays(like.from, 7) : addDays(dayNow(), 7); while (day < dayNow()) day = addDays(day, 7); const id = slug(like ? like.name : 'event ' + Date.now().toString(36), draft.EVENTS); change('e+' + id, d => d.EVENTS.push(like ? { ...copy(like), id, from: day, to: like.from === like.to ? day : addDays(day, Math.round((Date.parse(like.to) - Date.parse(like.from)) / 864e5)) } : { id, name: '', from: day, to: day, starts: '16:00', ends: '18:00', at: [], text: '', act: 'Call 800 ORANGE to book' })); picked = 'EVENTS/' + id; if (page !== 'whats-on/index.html') load('whats-on/index.html'); else setTimeout(() => mark(true), 200); event(id); panel.querySelector('input')?.select(); if (like) toast(`Copied to ${sayDay(day, { year: undefined })}.`); }
function event(id) {
  const x = at(draft.EVENTS, id); if (!x) return events(); again = () => event(id); const path = 'EVENTS/' + id, put = (k, f) => v => change(path + k, () => { const e = at(draft.EVENTS, id); if (f) f(e, v); else if (v === '' || v === undefined) delete e[k]; else e[k] = v; }), one = x.from === x.to;
  const when = el('div', { className: 'pair' }, line(one ? 'Day' : 'First day', x.from, v => { if (!v) return; put('from', (e, d) => { const long = Math.max(0, Date.parse(e.to) - Date.parse(e.from)) / 864e5; e.from = d; e.to = addDays(d, Math.min(long, 200)); })(v); const l = [...when.querySelectorAll('input')][1]; if (l) l.value = at(draft.EVENTS, id).to; }, { type: 'date' }), one ? null : line('Last day', x.to, v => v && put('to')(v), { type: 'date' })), time = el('div', { className: 'pair' }, line('From', x.starts, v => v && put('starts')(v), { type: 'time' }), line('To', x.ends, v => v && put('ends')(v), { type: 'time' }));
  const chips = el('div', { className: 'chips' }, ...draft.BRANCHES.map(b => { const i = el('input', { type: 'checkbox', checked: x.at.includes(b.id) }); i.addEventListener('change', () => put('at', e => { e.at = i.checked ? [...e.at, b.id] : e.at.filter(k => k !== b.id); })()); return el('label', {}, i, el('span', {}, b.name)); }));
  sheet('An event', own('Name', path + '/name', x.name, v => change(path + 'name', () => { at(draft.EVENTS, id).name = v; }), { most: 80, place: 'Pizza workshop' }), own('What happens', path + '/text', x.text, v => change(path + 'text', () => { at(draft.EVENTS, id).text = v; }), { area: 4, most: 600, place: 'What the children will do, and for which ages' }), when, flip('More than one day', !one, v => { put('to', e => { e.to = v ? addDays(e.from, 4) : e.from; if (!v) delete e.days; })(); event(id); }), one ? null : own('Which days', path + '/days', x.days, put('days'), { place: 'Monday to Friday', most: 60 }), time, el('fieldset', { className: 'field' }, el('legend', {}, 'Where'), chips), money('Price for each child, if there is one', x.price, put('price', (e, v) => { if (v) e.price = v; else delete e.price; }), true),
    el('div', { className: 'field' }, el('p', { className: 'label' }, 'Picture'), x.picture ? el('img', { className: 'thumb', src: shown(x.picture), alt: '' }) : null, choosePicture(x.picture ? 'Another picture' : 'Add a picture', src => { put('picture')(src); event(id); }), x.picture ? btn('Without', 'plain', () => { put('picture')(''); event(id); }) : null),
    flip('Show it on the website', !x.hidden, v => put('hidden', e => { if (v) delete e.hidden; else e.hidden = true; })()), el('div', { className: 'acts' }, btn('All events', 'plain', () => events(), 'list'), btn('Once more, a week later', 'plain', () => addEvent(at(draft.EVENTS, id)), 'plus'), btn('Take it off', 'plain', () => { change(path + 'x', d => { d.EVENTS = d.EVENTS.filter(e => e.id !== id); }); events(); }, 'bin')));
}

// ---- branches: the week, special days, and the rest
function branch(id) {
  if (!at(draft.BRANCHES, id)) return branches(); again = () => branch(id); const path = 'BRANCHES/' + id, x = at(draft.BRANCHES, id), put = (k, f) => v => change(path + k, () => { const b = at(draft.BRANCHES, id); if (f) f(b, v); else if (v === '') delete b[k]; else b[k] = v; });
  const week = x.hours.split(' ').map(h => h.split('-').map(Number)), set = (i, h) => { put('hours', b => { const w = b.hours.split(' '); for (const k of [i].flat()) w[k] = h.join('-'); b.hours = w.join(' '); })(); branch(id); };
  const rows = week.map(([a, z], i) => el('div', { className: 'day' }, el('span', {}, DAYS[i].slice(0, 3)), pickHour(`${DAYS[i]}, opens`, a, v => set(i, [v, z > v ? z : v + 1]), 5, 20), pickHour(`${DAYS[i]}, closes`, z, v => set(i, [a, v]), a + .5), strip(a, z), i < 6 ? small('down', `${DAYS[i + 1]}: the same as ${DAYS[i]}`, () => set(i + 1, [a, z])) : el('b')));
  const days = Object.entries(x.special ?? {}).filter(([d]) => d >= dayNow());
  sheet(x.name, el('h3', {}, 'Opening hours'), el('div', { className: 'week' }, ...rows), btn('All days like Monday', 'plain tiny', () => set([0, 1, 2, 3, 4, 5, 6], week[0])),
    el('h3', {}, 'Special days'), days.length ? el('ul', { className: 'rows' }, ...days.map(([d, h]) => el('li', {}, el('span', {}, sayDay(d, { year: undefined }), el('small', {}, h === 'closed' ? 'Closed' : sayOpen(h.split('-').map(Number)))), small('bin', 'Back to the usual hours', () => { put('special', b => { delete b.special[d]; if (!Object.keys(b.special).length) delete b.special; })(); branch(id); })))) : el('p', { className: 'hint' }, 'Holidays, or a day that is different.'), btn('Add a special day', 'plain', () => special(null, [id]), 'plus'),
    el('h3', {}, 'About this branch'), own('Name', path + '/name', x.name, v => change(path + 'name', () => { at(draft.BRANCHES, id).name = v; }), { most: 60 }), own('Where in the building', path + '/where', x.where, v => change(path + 'where', () => { at(draft.BRANCHES, id).where = v; }), { most: 120 }), own('Getting here', path + '/tips', x.tips, put('tips'), { area: 3, most: 600, place: 'Which mall entrance, where to park, what is next door' }), own('Good to know', path + '/note', x.note, put('note'), { area: 2, most: 600 }), line('Google Maps link', x.map, put('map'), { most: 400, place: 'https://maps.app.goo.gl/…' }),
    line('Place on our map', [x.spot].flat().filter(n => n !== undefined).join(', '), put('spot', (b, v) => { const n = v.split(/[,\s]+/).filter(Boolean).map(Number); if (!v.trim()) delete b.spot; else b.spot = n.length === 2 && n.every(Number.isFinite) ? n : v; }), { most: 60, place: 'In Google Maps, right-click the branch and copy the numbers: 25.076, 55.132' }),
    el('div', { className: 'field' }, el('p', { className: 'label' }, 'Photo of this branch'), draft.PICTURES['at-' + id] ? el('img', { className: 'thumb', src: shown(draft.PICTURES['at-' + id].src), alt: '' }) : null, choosePicture('Choose a photo', src => { change('pic' + id, d => { d.PICTURES['at-' + id] = { src, alt: `The entrance of Orange Wheels ${x.name}.` }; }); branch(id); })),
    flip('Sells online passes', x.passes !== false, v => put('passes', b => { if (v) delete b.passes; else b.passes = false; })(), 'Its desk needs a PIN of its own first. Whoever looks after the server sets it.'), flip('Takes birthday requests', x.parties !== false, v => put('parties', b => { if (v) delete b.parties; else b.parties = false; })()), flip('Closed until further notice', x.closed === true, v => put('closed', b => { if (v) b.closed = true; else delete b.closed; })()),
    el('div', { className: 'acts' }, btn('All branches', 'plain', () => branches(), 'list'), btn('Take it off', 'plain', () => { const d = dialog(`Take ${x.name} off the website?`, el('p', {}, 'Its page, its hours and its place in every list go. You can undo this. Families who have a pass for it keep it: move them to another branch first, under Passes.'), el('div', { className: 'acts' }, btn('Take it off', '', () => { d.close(); change(path + 'x', c => { c.BRANCHES = c.BRANCHES.filter(b => b.id !== id); for (const e of c.EVENTS) e.at = e.at.filter(k => k !== id); }); if (page.includes(id)) load('locations/index.html'); branches(); }), btn('Keep it', 'plain', () => d.close()))); }, 'bin')));
}
function branches() {
  picked = null; again = branches; mark();
  sheet('Branches', btn('A special day for all', '', () => special(), 'clock'), el('ul', { className: 'rows' }, ...draft.BRANCHES.map(b => { const k = el('button', { type: 'button' }, b.name, el('small', {}, b.closed ? 'Closed for now' : sayHours(b.hours)[0])); k.addEventListener('click', () => { picked = 'BRANCHES/' + b.id; if (page !== `locations/${b.id}/index.html`) load(`locations/${b.id}/index.html`); branch(b.id); }); return el('li', {}, k); })), btn('A new branch', 'plain', () => {
    const d = dialog('A new branch', el('form', { method: 'dialog' }, line('Name', '', () => {}, { id: 'new-name', most: 60, place: 'The mall or the street' }), line('Where in the building', '', () => {}, { id: 'new-where', most: 120, place: 'First floor, next to the cinema' }), choose('Emirate', [['Abu Dhabi', 'Abu Dhabi'], ['Dubai', 'Dubai'], ['Sharjah', 'Sharjah'], ['Ajman', 'Ajman'], ['Ras Al Khaimah', 'Ras Al Khaimah'], ['Fujairah', 'Fujairah'], ['Umm Al Quwain', 'Umm Al Quwain']], 'Dubai', v => { d.dataset.city = v; }), el('div', { className: 'acts' }, btn('Add it', '', () => { const name = $('new-name').value.trim(), where = $('new-where').value.trim(); if (!name || !where) { $(name ? 'new-where' : 'new-name').focus(); return; } const id = slug(name, draft.BRANCHES); change('b+' + id, c => { const city = d.dataset.city ?? 'Dubai', i = c.BRANCHES.findLastIndex(b => b.city === city), b = { id, name, city, where, hours: '10-22 10-22 10-22 10-22 10-22 10-22 10-22', passes: false }; if (i < 0) c.BRANCHES.push(b); else c.BRANCHES.splice(i + 1, 0, b); }); d.close(); picked = 'BRANCHES/' + id; load(`locations/${id}/index.html`); branch(id); toast(`${name} is in. Now its opening hours.`); })))); $('new-name').focus(); }, 'plus'));
}
function special(day, which) { // One day, for one branch or for many at once.
  const near = HOLIDAYS.filter(([d]) => d >= dayNow()).slice(0, 5); let d = day ?? near[0]?.[0] ?? addDays(dayNow(), 1), last = d, shut = false, a = 10, z = 22, on = new Set(which ?? draft.BRANCHES.filter(b => !b.closed).map(b => b.id));
  const body = el('div'), redraw = () => fill(body, el('div', { className: 'chips' }, ...near.map(([k, n, m]) => { const b = btn(`${n} · ${sayDay(k, { weekday: undefined, month: 'short', year: undefined })}${m ? ' (expected)' : ''}`, 'plain tiny' + (k === d ? ' on' : ''), () => { d = k; last = m > 1 ? addDays(k, m - 1) : k; redraw(); }); return b; })), el('div', { className: 'pair' }, line('First day', d, v => { if (!v) return; const long = Math.max(0, Date.parse(last) - Date.parse(d)) / 864e5; d = v; last = addDays(v, Math.min(long, 40)); const i = [...body.querySelectorAll('input[type=date]')][1]; if (i) i.value = last; }, { type: 'date' }), line('Last day', last, v => { if (v) last = v; }, { type: 'date' })), flip('Closed', shut, v => { shut = v; redraw(); }), shut ? null : el('div', { className: 'pair' }, el('div', { className: 'field' }, el('p', { className: 'label' }, 'Opens'), pickHour('Opens', a, v => { a = v; if (z <= a) z = a + 1; redraw(); }, 5, 22)), el('div', { className: 'field' }, el('p', { className: 'label' }, 'Closes'), pickHour('Closes', z, v => { z = v; }, a + .5))), el('fieldset', { className: 'field' }, el('legend', {}, 'Where'), el('div', { className: 'chips' }, btn(on.size === draft.BRANCHES.length ? 'None' : 'All', 'plain tiny', () => { on = on.size === draft.BRANCHES.length ? new Set() : new Set(draft.BRANCHES.map(b => b.id)); redraw(); }), ...draft.BRANCHES.map(b => { const i = el('input', { type: 'checkbox', checked: on.has(b.id) }); i.addEventListener('change', () => { if (i.checked) on.add(b.id); else on.delete(b.id); }); return el('label', {}, i, el('span', {}, b.name)); }))), el('div', { className: 'acts' }, btn('Set these hours', 'go', () => {
    if (!on.size) { toast('Choose at least one branch.'); return; } if (last < d || (Date.parse(last) - Date.parse(d)) / 864e5 > 40) { toast('Check the two days.'); return; }
    change('special' + d, c => { for (const b of c.BRANCHES) if (on.has(b.id)) for (let k = d; k <= last; k = addDays(k, 1)) (b.special ??= {})[k] = shut ? 'closed' : `${a}-${z}`; }); const one = on.size === 1 ? [...on][0] : null; if (one) { picked = 'BRANCHES/' + one; if (page !== `locations/${one}/index.html`) load(`locations/${one}/index.html`); branch(one); } else branches(); toast(`${sayDay(d, { year: undefined })}: ${shut ? 'closed' : sayOpen([a, z])} at ${on.size === draft.BRANCHES.length ? 'every branch' : on.size + (on.size === 1 ? ' branch' : ' branches')}. Publish when you are ready.`);
  })));
  picked = null; again = null; redraw(); sheet('A special day', body);
}

// ---- pictures: cut to size here, so that a photo from a phone is fine
const shown = src => (DEMO && globalThis.owPictures?.[src]) || `${root}${src}-s.webp`;
async function shrink(file, w, h, q) { const img = await createImageBitmap(file, { imageOrientation: 'from-image' }), c = document.createElement('canvas'), k = Math.max(w / img.width, h / img.height); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) * .42, img.width * k, img.height * k); let blob; do { blob = await new Promise(r => c.toBlob(r, 'image/webp', q)); q -= .12; } while (blob && blob.size > 9e5 && q > .3); if (!blob || blob.type !== 'image/webp') throw { error: 'This browser cannot prepare pictures. Please use Chrome, Edge or a newer Safari.' }; return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); }); }
function choosePicture(text, then, [w, h] = [1600, 900]) {
  const input = el('input', { type: 'file', accept: 'image/*', hidden: true }), b = btn(text, 'plain', () => input.click(), 'photo');
  input.addEventListener('change', async () => { const f = input.files[0]; input.value = ''; if (!f) return; busy(b, true, 'One moment…'); try { const [big, tiny] = await Promise.all([shrink(f, w, h, .8), shrink(f, w / 2, h / 2, .78)]), { src } = await ask('POST', '/admin/picture', { big, small: tiny }); then(src); toast('The new picture is in.'); } catch (err) { toast(err.error ?? 'This picture could not be opened. Try another one, as JPG or PNG.'); } busy(b, false); });
  return el('span', {}, b, input);
}
function picture(slot) {
  again = () => picture(slot); const its = /^at-(.+)/.exec(slot)?.[1], who = its && at(draft.BRANCHES, its), x = draft.PICTURES[slot], node = frame.contentDocument.querySelector(`[data-e="PICTURES/${CSS.escape(slot)}"]`), img = node?.matches('img') ? node : node?.querySelector('img'), square = ['cake', 'balls'].includes(slot);
  sheet(who ? `Photo of ${who.name}` : 'A picture', x || img ? el('img', { className: 'thumb', src: x ? shown(x.src) : img.currentSrc || img.src, alt: '' }) : null, who && !x ? el('p', {}, 'This is the picture that every branch has until it gets its own.') : null, choosePicture(who ? 'Choose a photo of this branch' : 'Choose another one', src => { change('pic' + slot, d => { d.PICTURES[slot] = { src, alt: who ? `The entrance of Orange Wheels ${who.name}.` : '' }; }); picture(slot); setTimeout(() => panel.querySelector('textarea')?.focus(), 50); }, square ? [1600, 1200] : undefined),
    x ? [own('What is on it?', `PICTURES/${slot}/alt`, x.alt, v => change('alt' + slot, () => { draft.PICTURES[slot].alt = v; }), { area: 3, most: 300, hint: 'One sentence, for people who cannot see it, and for Google.' }), btn('Back to the first picture', 'plain', () => { change('pic' + slot, d => { delete d.PICTURES[slot]; }); picture(slot); }, 'back')] : null, el('p', { className: 'hint' }, 'Only pictures that belong to us. Ask parents before you show their children.'));
}

function notice() {
  const N = draft.NOTICE, put = k => v => change('NOTICE' + k, () => { draft.NOTICE[k] = v; if (k === 'text' && v && !draft.NOTICE.until) draft.NOTICE.until = addDays(dayNow(), 1); });
  picked = 'NOTICE'; again = notice; mark(true); sheet('A line on every page', el('p', {}, 'For news that every visitor should see: a branch that closes early, a delivery problem, a new opening.'), own('What it says', 'NOTICE/text', N.text, put('text'), { area: 2, most: 160, place: 'JBR closes at 6pm today.' }), line('Until the end of', N.until || addDays(dayNow(), 1), put('until'), { type: 'date' }), line('Link, if there is one', N.link, put('link'), { most: 300, place: '/whats-on/' }), N.text ? btn('Take it off', 'plain', () => { change('NOTICE', () => { draft.NOTICE = { text: '', until: '', link: '' }; }); notice(); }, 'bin') : null);
}
function terms() { picked = null; again = terms; const see = () => { if (draft.WORDS.terms && page !== 'terms/index.html') load('terms/index.html'); }; see(); sheet('Terms and conditions', el('p', {}, 'Paste the text here. It gets its own page, and every “Terms” link leads there.'), own('Text', 'WORDS/terms', ar() ? '' : draft.WORDS.terms, v => change('terms', d => { if (v.trim()) d.WORDS.terms = v; else delete d.WORDS.terms; see(); }), { area: 16, most: 80000, hint: 'An empty line starts a new paragraph. A line that begins with # is a heading.' })); }
function tags() {
  const T = [['gtm', 'Google Tag Manager', 'GTM-ABC1234'], ['ga4', 'Google Analytics', 'G-ABCD123456'], ['ads', 'Google Ads', 'AW-123456789/AbC-D_efG'], ['meta', 'Meta (Facebook, Instagram)', '1234567890123456'], ['tiktok', 'TikTok', 'C1ABCDEFGH2IJKLMN'], ['snap', 'Snapchat', '01234567-89ab-cdef-0123-456789abcdef']]; picked = null; again = tags;
  sheet('Measuring and adverts', el('p', {}, 'Paste the ids from the advert platforms. Visitors are asked first, and nothing loads if they say no.'), ...T.map(([k, n, p]) => { const f = line(n, draft.TAGS[k], v => { change('TAGS' + k, d => { d.TAGS[k] = v.trim(); }); check(v); }, { most: 80, place: p }), w = el('p', { className: 'wrong', role: 'status' }), check = v => { const bad = Boolean(v.trim()) && !TAG[k].test(v.trim()); f.classList.toggle('bad', bad); f.querySelector('input').setAttribute('aria-invalid', bad); w.textContent = bad ? `This does not look right. It should be like ${p}.` : ''; }; f.append(w); check(draft.TAGS[k] ?? ''); return f; }));
}
function selling() { picked = null; again = selling; sheet('Play passes', flip('Sell passes on the website', draft.PASSES.on, v => change('PASSES', d => { d.PASSES.on = v; }), 'Switches on the shop, the links to it and the answers about it.'), el('p', { className: 'hint' }, 'The payment account has to be connected first. Prices and branches are where they always are.')); }
async function history() {
  picked = null; again = null; sheet('Earlier versions', el('p', {}, 'One moment…'));
  try { const { versions } = await ask('GET', '/admin/history'); sheet('Earlier versions', versions.length ? el('ol', { className: 'history' }, ...versions.map((v, i) => el('li', {}, el('p', {}, el('strong', {}, i ? sayDay(dayNow(new Date(v.at)), { year: undefined }) : 'Live now'), ` ${new Date(v.at).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', minute: '2-digit' })}, ${v.who}`), el('ul', {}, ...v.changes.slice(0, 5).map(c => el('li', {}, words(c))), v.changes.length > 5 ? el('li', {}, `and ${v.changes.length - 5} more`) : null), i ? btn('Go back to this', 'plain tiny', () => restore(v.n, `the version of ${sayDay(dayNow(new Date(v.at)), { year: undefined })}`), 'back') : null)), el('li', {}, el('p', {}, el('strong', {}, 'The start')), btn('Go back to this', 'plain tiny', () => restore(0, 'the start'), 'back'))) : el('p', {}, 'Nothing has been published here yet. The first version is waiting for you.')); } catch (err) { sheet('Earlier versions', el('p', { className: 'failed' }, err.error)); }
}
function restore(n, name) {
  if (list().length) { toast('You have changes that are not published yet. ', btn('Throw them away', 'plain tiny', forget)); return; }
  const b = btn('Go back to it', 'go', async () => { busy(b, true, 'One moment…'); const before = copy(base); try { const r = await ask('POST', '/admin/restore', { n }); d.close(); live(r); history(); toast('Done. The website shows that version again. ', undone(before, r.content)); } catch (err) { d.close(); toast(err.error); } });
  const d = dialog(`Back to ${name}?`, el('p', {}, 'The website changes at once. Nothing is lost: the version of now stays in this list.'), el('div', { className: 'acts' }, b, btn('Not now', 'plain', () => d.close())));
}
function forget() { draft = copy(base); back = []; forth = []; keep(); close(); tools(); paint(true); toast('Your changes are gone. The page is as it is on the website.'); }

// ---- what the panel shows when nothing is picked
function start() {
  const tile = (ic, t, s, act) => { const b = el('button', { type: 'button', className: 'tile' }, icon(I[ic], 26), el('span', {}, t, el('small', {}, s))); b.addEventListener('click', act); return b; };
  const n = draft ? worthSaying(list()).length : 0, doc = frame?.contentDocument, seen = new Set(), here = [...(doc?.querySelectorAll('[data-e]') ?? [])].filter(e => !e.closest('footer') && !seen.has(e.dataset.e) && seen.add(e.dataset.e));
  const fold = el('button', { type: 'button', className: 'x fold', 'aria-label': 'Fold this away, or open it', 'aria-expanded': String(!panel.classList.contains('folded')) }, icon(I.down)); fold.addEventListener('click', () => { const on = panel.classList.toggle('folded'); fold.setAttribute('aria-expanded', String(!on)); });
  return [fold, el('h2', { tabIndex: -1 }, 'What would you like to change?'), n && el('p', { className: 'heed' }, `${n} ${n === 1 ? 'change is' : 'changes are'} not published yet. `, btn('Look at them', 'plain tiny', () => publish()), ' ', btn('Throw them away', 'plain tiny', forget)), el('p', {}, 'Tap anything on the page. Or start here:'), el('div', { className: 'tiles' }, tile('clock', 'Opening hours', 'and special days', branches), tile('horn', 'A line on every page', 'for news of the day', () => { notice(); }), tile('today', 'What’s on', 'camps and events', () => { if (page !== 'whats-on/index.html') load('whats-on/index.html'); events(); }), tile('chat', 'Questions', 'and their answers', () => { if (page !== 'questions/index.html') load('questions/index.html'); questions(); }), tile('pass', 'Play passes', draft?.PASSES.on ? 'on sale' : 'not on sale', selling), tile('tag', 'Measuring', 'Google, Meta, TikTok', tags), tile('page', 'Terms', draft?.WORDS.terms ? 'on their own page' : 'still to be added', terms), tile('back', 'Earlier versions', 'go back to one', history), tile('chat', 'Arabic', draft && toDo() ? `${toDo()} to look at` : 'all written', inArabic)),
    here.length > 0 && el('details', {}, el('summary', {}, 'Everything on this page, as a list'), el('ul', { className: 'rows' }, ...here.map(e => { const p = e.dataset.e, t = (e.matches('header, img') ? 'The picture' : e.matches('section') ? e.querySelector('h2')?.textContent : e.closest('dl div, .also')?.textContent || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70), b = el('button', { type: 'button' }, t || 'Something'); b.addEventListener('click', () => { const now = find(p); if (now) { now.scrollIntoView({ block: 'center' }); pick(p, now); } }); return el('li', {}, b); })))];
}

// ---- Arabic: the same page, the other language
function speak(l) { if (tongue === l) return; tongue = l; for (const b of bar.querySelectorAll('.tongue button')) b.setAttribute('aria-pressed', b.lang === l); const had = again, at = picked; load(page, () => { if (at && had && !/^WORDS/.test(at)) { picked = at; had(); } else close(); }); if (!at) close(); }
function inArabic() {
  picked = null; again = inArabic; const name = k => { const area = k.split('/')[0], x = thing(draft, k); return x?.name || x?.q || { WORDS: 'A text on a page', MEMBERSHIP: 'What the club gives', PARTY: 'In every party', NOTICE: 'The line on every page' }[area] || k; };
  const all = [...lacking(draft).map(x => ({ ...x, why: 'Not in Arabic yet: the Arabic page shows it in English' })), ...old().map(k => ({ path: /^(WORDS|MEMBERSHIP|PARTY\/includes)/.test(k) ? k : k.replace(/\/[a-z]+$/, ''), name: name(k), why: 'The English has changed since' }))].filter((x, i, l) => l.findIndex(y => y.path === x.path) === i), where = { FAQ: 'questions/index.html', EVENTS: 'whats-on/index.html', PLAY: 'prices/index.html', DROP: 'prices/index.html', WORKSHOP: 'prices/index.html', PARTY: 'birthdays/index.html', MEMBERSHIP: 'membership/index.html', ROOMS: 'about/index.html' };
  sheet('The Arabic website', el('p', {}, 'Every page is there in Arabic too. Switch with “العربية” above the page, then click on a text and write, as in English. Prices, hours and pictures are the same in both.'), all.length ? el('ul', { className: 'rows' }, ...all.map(x => { const b = el('button', { type: 'button' }, x.name, el('small', {}, x.why)); b.addEventListener('click', () => { const [area, id] = x.path.split('/'), file = area === 'BRANCHES' ? `locations/${id}/index.html` : where[area] ?? page; tongue = 'ar'; for (const q of bar.querySelectorAll('.tongue button')) q.setAttribute('aria-pressed', q.lang === 'ar'); load(file, () => { const e = find(x.path); if (e && /^WORDS/.test(x.path)) { e.scrollIntoView({ block: 'center' }); write(x.path.slice(6), e); } else open(x.path); }); }); return el('li', {}, b); })) : el('p', { className: 'heed' }, 'All of it is written, and nothing has changed since.'));
}

// ---- undo, how many changes, publish
const told = c => { const t = say(c, base, draft); return c.path[0] === 'WORDS' && c.from === undefined && firsts['en' + c.path[1]] ? { ...t, from: firsts['en' + c.path[1]] } : t; };
const words = c => el('span', {}, el('strong', {}, c.what), c.from || c.to ? ': ' : '', c.from ? el('del', {}, c.from) : null, c.from ? ' ' : null, c.to ? el('ins', {}, c.to) : null);
function tools() {
  const focus = bar.querySelector('.right').contains(document.activeElement) ? called(document.activeElement) : '', n = worthSaying(list()).length, undo = small('undo', 'Undo', () => step(back, forth), !back.length), redo = small('redo', 'Do it again', () => step(forth, back), !forth.length);
  const p = btn(n ? 'Publish' : 'Published', n ? 'go' : 'go idle', () => publish()); p.disabled = !n;
  fill(bar.querySelector('.right'), undo, redo, n ? el('span', { className: 'count', role: 'status' }, `${n} ${n === 1 ? 'change' : 'changes'}`) : null, p);
  if (focus) { const all = [...bar.querySelectorAll('.right button:not(:disabled)')]; (all.find(b => called(b) === focus) ?? all[0] ?? panel.querySelector('h2'))?.focus(); }
}
// Puts what is not published yet onto the newest version. Older undo steps would take back what others did: they go.
function rebase(r) { const mine = list(); setSite({ n: r.n, content: r.content }); right = r.right ?? right; baseN = r.n; base = copy(r.content); draft = apply(base, mine); back = []; forth = []; keep(); tools(); paint(true); if (again) again(); }
// Takes back one publication, and only that: what somebody else has done since, or what is not published yet, stays.
const undone = (before, after) => btn('Undo', 'plain tiny', async e => { const b = e.currentTarget; busy(b, true, 'One moment…'); try { const now = await ask('GET', '/admin/content'); rebase(await ask('POST', '/admin/publish', { n: now.n, content: apply(now.content, changes({ ...after, SITE: 0, STALE: 0 }, { ...before, SITE: 0, STALE: 0 })) })); toast('Undone. The website is as it was before.'); } catch (err) { toast(err.error ?? 'That did not work.'); } });
function live(r) { setSite({ n: r.n, content: r.content }); right = r.right ?? right; baseN = r.n; base = copy(r.content); draft = copy(r.content); back = []; forth = []; keep(); tools(); paint(true); }
async function publish(merged) {
  const { errors } = checkContent(draft, { ...CONTENT, SITE: base.SITE }), first = Object.entries(errors)[0];
  if (first) { // Straight to it, with the words beside it.
    const [path, t] = first, x = get(path), area = path.split('/')[0], what = x?.name || x?.q || { EVENTS: 'What’s on', FAQ: 'A question', BRANCHES: 'A branch', NOTICE: 'The line on every page', TAGS: 'Measuring', WORDS: 'A text on the page', MEMBERSHIP: 'The Orange Club', PICTURES: 'A picture' }[area] || 'Something', where = { FAQ: 'questions/index.html', EVENTS: 'whats-on/index.html', PLAY: 'prices/index.html', DROP: 'prices/index.html', WORKSHOP: 'prices/index.html', PARTY: 'birthdays/index.html', MEMBERSHIP: 'membership/index.html' }[area];
    const show = () => { if (area === 'TAGS') tags(); else if (path === 'WORDS/terms') terms(); else if (area === 'WORDS') { const e = find(path); if (e) { e.scrollIntoView({ block: 'center' }); write(path.slice(6), e); } } else open(path); if (panel.classList.contains('open')) { const p = el('p', { className: 'failed', role: 'alert', tabIndex: -1 }, `${what}: ${t}`); panel.querySelector('h2').after(p); panel.scrollTop = 0; p.focus(); } };
    if (area === 'WORDS' && !find(path)) toast(`${what}: ${t}`); if (where && page !== where && !find(path)) { load(where, show); } else show(); return;
  }
  const raw = list(), all = worthSaying(raw).map(c => ({ ...told(c), raw: c })), big = all.filter(c => c.price && typeof c.raw.from === 'number' && Math.abs(c.raw.to - c.raw.from) / c.raw.from > .25);
  const b = btn('Put it live', 'go', async () => {
    busy(b, true, 'One moment…');
    const before = copy(base);
    try { const r = await ask('POST', '/admin/publish', { n: baseN, content: draft }); d.close(); done(r, before); }
    catch (err) {
      busy(b, false);
      if (err.status === 409 && err.content) { // Somebody was faster. Both keep what they did.
        if (!changes({ ...err.content, SITE: 0, STALE: 0 }, { ...checkContent(draft, { ...CONTENT, SITE: base.SITE }).clean, SITE: 0, STALE: 0 }).length) { d.close(); done(err, before); return; } // It had worked. Only the answer got lost.
        const theirs = changes({ ...base, SITE: 0, STALE: 0 }, { ...err.content, SITE: 0, STALE: 0 }), paths = new Set(theirs.map(c => c.path.join('/'))), both = raw.filter(c => paths.has(c.path.join('/')));
        rebase(err); d.close(); if (!list().length) { toast('Somebody else has just published the same.'); return; } publish(both.length ? `Somebody else has just changed ${both.map(c => say(c, base, draft).what).join(', ')} as well. Yours is used if you go on.` : 'Somebody else has just published. Their changes are in now, and yours are still here.'); return;
      }
      fill(d.querySelector('.oops'), err.error ?? 'That did not work. Your changes are still here.'); d.querySelector('.oops').hidden = false;
    }
  });
  const d = dialog(all.length === 1 ? 'One change goes live' : `${all.length} changes go live`, merged ? el('p', { className: 'heed' }, merged) : null, el('ul', { className: 'diff' }, ...all.map(c => el('li', {}, words(c)))), big.length ? el('p', { className: 'heed' }, big.length === 1 ? `${big[0].what} changes by more than a quarter. Is that right?` : 'Some prices change by more than a quarter. Are they right?') : null, raw.some(c => c.path[0] === 'PLAY' && c.path[2] === 'price') && draft.PASSES.on ? el('p', { className: 'hint' }, 'The pass shop charges the new prices at once.') : null, el('p', { className: 'oops', hidden: true, role: 'alert' }), el('div', { className: 'acts' }, b, btn('Not yet', 'plain', () => d.close()), btn('Throw them away', 'plain', () => { d.close(); forget(); }, 'bin')));
  b.focus();
}
function done(r, before) { live(r); close(); cheer(bar.querySelector('.right')); score(); toast(DEMO ? 'Published. In this preview the website itself does not change; the real one does. ' : 'It is live. ', undone(before, r.content)); panel.querySelector('h2')?.focus({ preventScroll: true }); }

export async function website(stage, [what, id]) {
  const s = await getSite(true); front ??= document.getElementById('front')?.textContent ?? await (await fetch(root + 'index.html')).text(); // In a preview from disk, the home page comes along.
  let kept = null; right = s.right ?? right; tongue = 'en'; if (!stage.isConnected) return; try { kept = JSON.parse(localStorage.getItem(DRAFT())); } catch { /* none */ }
  base = copy(s.content); baseN = s.n; draft = copy(s.content); if (kept?.base) { const mine = changes({ ...kept.base, SITE: 0, STALE: 0 }, { ...kept.draft, SITE: 0, STALE: 0 }); if (mine.length) draft = apply(base, mine); }
  frame = el('iframe', { title: 'The website' }); panel = el('aside', { className: 'panel' + (innerHeight < 620 && innerWidth <= 1100 ? ' folded' : ''), 'aria-label': 'What to change' });
  const size = (w, ic, t) => { const b = small(ic, t, () => { wide = w; box.classList.toggle('wide', w); for (const x of bar.querySelectorAll('.size button')) x.setAttribute('aria-pressed', x === b); }); b.setAttribute('aria-pressed', wide === w); return b; };
  bar = el('div', { className: 'site-bar' }, el('div', { className: 'pages', role: 'group', 'aria-label': 'Pages' }, ...PAGES.filter(p => DEMO || p[0] !== 'passes/index.html' || draft.PASSES.on).map(([f, n, p]) => { const b = el('button', { type: 'button' }, el('img', { src: `${root}media/${p}.webp`, alt: '' }), n); b.dataset.page = f; b.addEventListener('click', () => { close(); load(f); }); return b; })), el('div', { className: 'right' }));
  const box = el('div', { className: 'device' + (wide ? ' wide' : '') }, frame), sizes = el('div', { className: 'size', role: 'group', 'aria-label': 'Look at it as' }, size(false, 'phone', 'On a phone'), size(true, 'laptop', 'On a computer'));
  const tongues = el('div', { className: 'tongue', role: 'group', 'aria-label': 'Language of the page' }, ...[['en', 'English'], ['ar', 'العربية']].map(([l, n]) => { const b = el('button', { type: 'button', lang: l }, n); b.setAttribute('aria-pressed', tongue === l); b.addEventListener('click', () => speak(l)); return b; }));
  bar.append(tongues, sizes); fill(stage, el('div', { className: 'site' }, el('h1', { className: 'sr' }, 'Website'), bar, el('div', { className: 'work' }, box, panel)));
  addEventListener('keydown', keys); onLeave(() => { removeEventListener('keydown', keys); clearTimeout(timer); });
  tools(); close();
  // From a task on the first page: straight to the right place.
  const to = { page: `${id}/index.html`, branch: `locations/${id}/index.html`, question: 'questions/index.html', event: 'whats-on/index.html', special: 'locations/index.html' }[what] ?? (page && !what ? page : 'index.html');
  load(to, () => { if (what === 'branch') open('BRANCHES/' + id); if (what === 'question') { open('FAQ/' + id); } if (what === 'event') { if (id === 'new') addEvent(); else events(); } if (what === 'special') special(id); if (what === 'terms') terms(); if (what === 'arabic') inArabic(); if (what === 'page') toast('Tap a price to change it.'); if (what) window.history.replaceState(null, '', '#website'); frame.onload = null; });
  if (list().length) toast('Your changes that are not published yet are still here.');
}
void slice; void go;
