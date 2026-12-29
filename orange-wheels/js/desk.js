// The desk: scan a pass with the camera or a hand scanner, or type its code. A scan only ever looks a pass up. People are
// let in by a finger on the button, and one press counts once, however often it has to be sent.
import { menu } from './menu.js';
import { api, DEMO } from './api.js';
import { $, el, tell, failed, busy, isBusy, steppers, num, mark } from './form.js';
import { branch, sayDay, today } from './rules.js';
import { mostlyLatin } from './ruleset.js';

menu();
let at = null, stream = null, scanning = 0, turn = 0, card = null, gave = -1e9; // card: the pass on screen, { code, done }. gave: when a card with a button was last taken away.
const s = (n, one, many) => `${n} ${n === 1 ? one : many}`, key = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`, touch = matchMedia('(pointer: coarse)');
const ours = t => /OW-[0-9A-Z]{8}/i.exec(t)?.[0].toUpperCase(), ready = () => { if (!touch.matches) $('code').focus({ preventScroll: true }); };
const clear = () => { card = null; $('found').replaceChildren(); $('code').value = ''; };
function desk(b) {
  at = b; turn++; clear(); $('enter').hidden = Boolean(b); $('desk').hidden = !b;
  if (b) { $('at').textContent = branch(b)?.name ?? b; ready(); if (DEMO && mark()) look(mark()); } else { stop(); $('pin').value = ''; ($('branch').value ? $('pin') : $('branch')).focus({ preventScroll: true }); }
}
const lost = err => { if (err.status !== 401) return false; desk(null); failed(err.error); return true; };
let telling; const news = words => { const p = $('news'); p.textContent = words; p.hidden = !words; clearTimeout(telling); if (words) telling = setTimeout(news, 9000, ''); };
// The answer takes the focus, so that it is read out. Not from somebody who is typing the next code.
function answer(kind, title, ...more) {
  const h = el('h2', { tabIndex: -1 }, title), typing = document.activeElement === $('code') && $('code').value; if ($('found').querySelector('#give')) gave = performance.now();
  $('found').replaceChildren(el('div', { className: 'answer ' + kind }, h, ...more)); if (typing) return;
  h.focus({ preventScroll: true }); const r = $('found').getBoundingClientRect(); if (r.top < 70 || r.top > innerHeight * .6) $('found').scrollIntoView({ block: 'start' });
}

$('enter').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('branch').value, pin = mostlyLatin($('pin').value).replace(/\s/g, ''), go = e.target.querySelector('.btn');
  if (!tell(e.target, { ...(!b && { branch: 'Choose your branch.' }), ...(!pin && { pin: 'Enter the PIN.' }) }) || isBusy(go)) return;
  busy(go, true, 'One moment…'); failed();
  try { desk((await api('POST', '/staff/login', { branch: b, pin })).branch); } catch (err) { failed(err.error); $('pin').select(); }
  busy(go, false);
});
$('leave').addEventListener('click', async () => { try { await api('POST', '/staff/logout', {}); failed(); desk(null); } catch (err) { failed('The desk is still open. ' + (err.error ?? '')); } });
$('typed').addEventListener('submit', e => { e.preventDefault(); const c = $('code').value.trim(); if (tell(e.target, c ? {} : { code: 'Scan or type a code first.' })) { $('code').value = ''; look(c); } });

// ---- a hand scanner types very fast, wherever the cursor happens to be. It is caught here. Some end with Enter, some with
// Tab, some with nothing, and some stumble on the way: what they send at the end never presses a button. Keys are read twice,
// as letters and by their place on the keyboard, because a scanner on an Arabic keyboard writes Arabic letters.
const PLACE = { Minus: '-_', Period: '.>', Slash: '/?', Semicolon: ';:', Equal: '=+', Backquote: '`~' };
const byPlace = e => (/^Key[A-Z]$/.test(e.code) ? (e.shiftKey ? e.code[3] : e.code[3].toLowerCase()) : /^Digit\d$/.test(e.code) ? (e.shiftKey ? ')!@#$%^&*('[e.code[5]] : e.code[5]) : (PLACE[e.code]?.[Number(e.shiftKey)] ?? ''));
let typed = '', keyed = '', quick = 0, last = -1e9, over = -1e9, wait = 0;
const fast = () => keyed.length >= 8 && quick >= keyed.length * .7;
function scanned(now) {
  const text = ours(typed) ? typed : ours(keyed) ? keyed : typed; typed = keyed = ''; quick = 0; over = now; clearTimeout(wait); $('code').value = '';
  if (at) look(text); else { $('pin').value = ''; failed('Open the desk first, and then scan again.'); }
}
addEventListener('keydown', e => {
  if (e.ctrlKey && !e.altKey || e.metaKey) return;
  const now = e.timeStamp, gap = now - last;
  if (e.key === 'Enter' || e.key === 'Tab') {
    const scan = gap < 400 && fast(), tail = now - over < 700 || (gap < 60 && quick > 1 && e.target.matches?.('button, a, [data-max]'));
    if (scan || tail) { e.preventDefault(); e.stopPropagation(); } if (scan) scanned(now); else typed = keyed = ''; return;
  }
  const place = byPlace(e); if (!place && e.key.length !== 1) return; // Shift and the like.
  if (gap > 400) { typed = keyed = ''; quick = 0; } else if (gap < 60) quick++;
  last = now; typed += e.key; keyed += place || e.key; clearTimeout(wait);
  if (e.key === '/' && !e.target.matches?.('input')) e.preventDefault(); // Firefox would open its search.
  if (fast() && /OW-[0-9A-Z]{8}\.[\w-]{16}$/i.test(ours(typed) ? typed : keyed)) { e.preventDefault(); scanned(now); } else wait = setTimeout(() => { if (fast()) scanned(performance.now()); }, 300);
}, true);

async function look(code) {
  const mine = ++turn; card = { code }; failed(); answer('look', 'Looking…');
  try {
    const p = await api('POST', '/staff/check', { code, at });
    if (mine !== turn) return; // Another one has been scanned since.
    found(code, p, mine); navigator.vibrate?.(40);
  } catch (err) {
    if (mine !== turn || lost(err)) return;
    navigator.vibrate?.([80, 60, 80]);
    if (err.status === 422) { answer('look', 'Check the code', el('p', {}, err.error)); if (!$('code').value && code.length < 40) $('code').value = code; } else if (err.status && err.status < 500 && err.status !== 429) answer('stop', 'Do not let in', el('p', {}, err.error)); else { const again = el('button', { type: 'button', className: 'btn dark' }, 'Try again'); again.addEventListener('click', () => look(code)); answer('look', err.status ? 'Try again' : 'No connection', el('p', {}, err.error ?? 'Something went wrong. Scan it again.'), el('p', { className: 'acts' }, again)); }
  }
}
const clockAt = t => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', ''), upper = t => t.charAt(0).toUpperCase() + t.slice(1);
function found(code, p, mine) {
  const kinds = [['children', 'Children'], ['babies', '17 months and under'], ['adults', 'Extra adults']].filter(([k]) => p.left[k] > 0), name = id => branch(id)?.name ?? id, whose = p.name || p.id;
  const before = p.before.map(b => el('p', {}, `Already in ${Date.now() - b.at < 16 * 36e5 ? '' : `on ${sayDay(today(new Date(b.at)), { year: undefined })} `}at ${clockAt(b.at)}, ${name(b.branch)}: ${[b.children + b.babies && s(b.children + b.babies, 'child', 'children'), b.adults && s(b.adults, 'extra adult', 'extra adults')].filter(Boolean).join(', ')}`));
  const next = el('button', { className: 'btn plain', type: 'button' }, 'Not now'); next.addEventListener('click', () => { turn++; clear(); ready(); });
  if (!kinds.length) { answer('stop', 'Already used', p.name && el('p', {}, p.name), ...before); return; }
  const warn = p.notes.map(n => ({ branch: () => `This pass is for ${name(n.branch)}.`, early: () => `This pass is for ${sayDay(n.day)}, not for today.`, late: () => `This pass was for ${sayDay(n.day)}.`, back: () => `AED ${n.back} of this pass was paid back. Ask who is still coming.` })[n.kind]?.() ?? 'Please check this pass.');
  const press = key(), wrong = el('p', { className: 'oops', role: 'alert', hidden: true }), go = el('button', { className: 'btn dark', type: 'button', id: 'give' }), say = () => { const n = kinds.filter(([k]) => k !== 'adults').reduce((t, [k]) => t + (num('in-' + k) || 0), 0), a = p.left.adults > 0 ? num('in-adults') || 0 : 0; if (!isBusy(go)) go.textContent = n ? `Give ${s(n, 'wristband', 'wristbands')}` : a ? `Let ${s(a, 'extra adult', 'extra adults')} in` : 'Choose who is coming in'; };
  const box = el('div', { className: 'who' }, ...kinds.map(([k, n]) => { const f = el('div', { className: 'field row' }); f.innerHTML = `<label for="in-${k}">${n}</label><span class="stepper"><button type="button" data-less="in-${k}" aria-label="One less: ${n}">−</button><input id="in-${k}" inputmode="numeric" autocomplete="off" value="${p.left[k]}" data-max="${p.left[k]}"><button type="button" data-plus="in-${k}" aria-label="One more: ${n}">+</button></span>`; return f; }));
  answer(warn.length ? 'look' : '', warn.length ? 'Please check' : `Good to go${p.name ? `, ${p.name}` : ''}`, warn.length && p.name ? el('p', {}, p.name) : null, ...warn.map(w => el('p', {}, w)), el('p', {}, p.tickets.map(t => `${t.n} × ${t.name.replace(/^Each /, '').toLowerCase()}`).join(', ')), ...before, box, wrong, el('p', { className: 'acts' }, go, next));
  steppers(box, say); box.addEventListener('input', say); say();
  const oops = words => { wrong.textContent = words; wrong.hidden = false; }, since = performance.now(), hold = since - gave < 1000 ? 600 : 0; // Another card was here a moment ago: a finger already on its way does not count.
  go.addEventListener('click', async () => {
    if (isBusy(go) || performance.now() - since < hold) return;
    const who = Object.fromEntries(kinds.map(([k]) => [k, num('in-' + k)]));
    if (Object.values(who).some(Number.isNaN)) return oops('Enter whole numbers.');
    if (kinds.some(([k]) => who[k] > p.left[k])) return oops('There are not that many left on this pass.');
    if (!Object.values(who).some(Boolean)) return oops('Choose who is coming in.');
    busy(go, true, 'One moment…'); wrong.hidden = true;
    try {
      const r = await api('POST', '/staff/admit', { code, at, ...who, key: press, anyway: p.notes.map(n => n.key) });
      if (mine !== turn) { news(`${whose} is in: ${s(r.bands || r.adults, r.bands ? 'wristband' : 'extra adult', r.bands ? 'wristbands' : 'extra adults')}.`); return; } // Somebody else is on screen by now.
      card = { code, done: true }; news('');
      const more = el('button', { className: 'btn plain', type: 'button' }, 'Next family'); more.addEventListener('click', () => { turn++; clear(); ready(); });
      // How long they may stay, in big letters. Babies have their own time.
      const child = p.tickets.find(t => t.kind === 'child')?.name, small = upper(p.tickets.find(t => t.kind === 'baby')?.name.split(', ')[1] ?? ''), long = who.children && who.babies && child?.toLowerCase() !== small.toLowerCase() ? [`${s(who.children, 'child', 'children')}: ${child.toLowerCase()}`, `${s(who.babies, 'baby', 'babies')}: ${small.toLowerCase()}`] : [who.children ? child : who.babies ? small : ''].filter(Boolean);
      answer('', r.bands ? `Give ${s(r.bands, 'wristband', 'wristbands')}` : `Let ${s(r.adults, 'extra adult', 'extra adults')} in`, long.map(l => el('p', { className: 'bands' + (long.length > 1 ? ' two' : '') }, l)), r.bands && r.adults ? el('p', {}, `and let ${s(r.adults, 'extra adult', 'extra adults')} in`) : null, p.name ? el('p', {}, p.name) : null, el('p', { className: 'acts' }, more));
      navigator.vibrate?.(40);
    } catch (err) {
      if (mine !== turn) { failed(`${whose} was not counted${err.status ? `: ${err.error}` : ', because there was no connection.'} Scan that pass again.`); return; }
      if (lost(err)) return;
      busy(go, false); say();
      if (err.status === 409) look(code); else oops(err.status ? err.error : 'No connection. Press again: it only counts once.');
    }
  });
}

// ---- the camera. A code is looked up when it comes into the picture. It has to leave the picture before it counts again.
let seen = {};
function eyes(text) {
  const now = performance.now(), id = ours(text) ?? text, still = now - (seen[id] ?? -1e9) < 3000; seen[id] = now;
  if (still) return;
  if (ours(text)) look(text); else if (!card) answer('look', 'That is another code', el('p', {}, 'It is not one of our passes. Ask for the code on “My passes”.'));
}
function stop() { scanning++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').hidden = true; $('camera').hidden = false; }
$('camera').addEventListener('click', async () => {
  failed(); const v = $('video'), mine = ++scanning; if (card?.done) clear(); seen = {};
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { failed('The camera is not available here. Allow it in the browser, or type the code.'); return; }
  if (mine !== scanning) { stream.getTracks().forEach(t => t.stop()); return; }
  stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (mine === scanning) { stop(); failed('The camera has stopped. Start it again.'); } });
  v.srcObject = stream; v.hidden = false; $('camera').hidden = true; await v.play().catch(() => {});
  let read = null, bad = 0;
  try { if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) { const d = new BarcodeDetector({ formats: ['qr_code'] }); read = async () => { const all = (await d.detect(v)).map(x => x.rawValue); return all.find(ours) ?? all[0]; }; } } catch { /* This browser cannot. */ }
  const own = async () => {
    const lib = await import('./lib/jsqr.js'), jsQR = self.jsQR ?? lib.default, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    return async () => {
      const k = Math.min(1, 800 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; if (!c.width) return null;
      x.drawImage(v, 0, 0, c.width, c.height); let first = null;
      for (let n = 0; n < 3; n++) { // There may be a sign with another code in the picture. That one is painted over, and we look again.
        const r = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        if (!r) return first; if (ours(r.data)) return r.data; first ??= r.data;
        const L = r.location, xs = [L.topLeftCorner, L.topRightCorner, L.bottomLeftCorner, L.bottomRightCorner]; x.fillStyle = '#888'; x.fillRect(Math.min(...xs.map(p => p.x)) - 6, Math.min(...xs.map(p => p.y)) - 6, Math.max(...xs.map(p => p.x)) - Math.min(...xs.map(p => p.x)) + 12, Math.max(...xs.map(p => p.y)) - Math.min(...xs.map(p => p.y)) + 12);
      }
      return first;
    };
  };
  read ??= await own();
  while (mine === scanning) {
    let text = null; try { text = await read(); bad = 0; } catch { if (++bad > 8) { bad = -1e9; read = await own(); } } // Some browsers say they can, and then do not.
    if (text && mine === scanning) eyes(text);
    await new Promise(r => setTimeout(r, 160));
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
if (DEMO) $('enter').append(el('p', { className: 'hint' }, 'In this preview the PIN is 246810.'));
async function start() {
  try { desk((await api('GET', '/staff/me')).branch); failed(); } catch (err) {
    if (!err.status && err.away) { failed('There is no connection. The desk opens by itself as soon as there is one.'); setTimeout(start, 4000); return; }
    desk(null); failed(err.status === 401 ? '' : err.away ? 'The desk needs the booking server, which is not running here.' : err.error);
  }
}
start();
