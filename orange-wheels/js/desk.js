// The desk: scan a pass with the camera or a hand scanner, or type its code. A scan only ever looks a pass up. People are
// let in by a finger on the button, and one press counts once, however often it has to be sent.
import { menu } from './menu.js';
import { api, DEMO } from './api.js';
import { $, el, tell, failed, busy, isBusy, steppers, num, mark } from './form.js';
import { branch, sayDay, today } from './rules.js';

menu();
let at = null, stream = null, scanning = 0, turn = 0, card = null; // card: the pass on screen, { code, done }
const s = (n, one, many) => `${n} ${n === 1 ? one : many}`, key = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`, touch = matchMedia('(pointer: coarse)');
const clear = () => { card = null; $('found').replaceChildren(); $('code').value = ''; };
function desk(b) {
  at = b; turn++; clear(); $('enter').hidden = Boolean(b); $('desk').hidden = !b;
  if (b) { $('at').textContent = branch(b)?.name ?? b; if (!touch.matches) $('code').focus({ preventScroll: true }); if (DEMO && mark()) look(mark()); } else { stop(); $('pin').value = ''; ($('branch').value ? $('pin') : $('branch')).focus({ preventScroll: true }); }
}
const lost = err => { if (err.status !== 401) return false; desk(null); failed(err.error); return true; };
function answer(kind, title, ...more) { const h = el('h2', { tabIndex: -1 }, title); $('found').replaceChildren(el('div', { className: 'answer ' + kind }, h, ...more)); h.focus({ preventScroll: true }); const r = $('found').getBoundingClientRect(); if (r.top < 70 || r.top > innerHeight * .6) $('found').scrollIntoView({ block: 'start' }); }

$('enter').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('branch').value, pin = $('pin').value, go = e.target.querySelector('.btn');
  if (!tell(e.target, { ...(!b && { branch: 'Choose your branch.' }), ...(!pin && { pin: 'Enter the PIN.' }) }) || isBusy(go)) return;
  busy(go, true, 'One moment…'); failed();
  try { desk((await api('POST', '/staff/login', { branch: b, pin })).branch); } catch (err) { failed(err.error); $('pin').select(); }
  busy(go, false);
});
$('leave').addEventListener('click', async () => { try { await api('POST', '/staff/logout', {}); failed(); desk(null); } catch (err) { failed('The desk is still open. ' + (err.error ?? '')); } });
$('typed').addEventListener('submit', e => { e.preventDefault(); const c = $('code').value.trim(); if (tell(e.target, c ? {} : { code: 'Scan or type a code first.' })) look(c, true); });

// ---- a hand scanner types very fast and presses Enter, wherever the cursor happens to be. It is caught here, so that its
// Enter never presses a button.
let burst = '', last = 0;
addEventListener('keydown', e => {
  if (!at || e.ctrlKey || e.metaKey || e.altKey) return;
  const now = performance.now(), quick = now - last < 60; last = now;
  if (e.key === 'Enter') {
    const text = burst; burst = '';
    if (quick && text.length >= 8) { e.preventDefault(); e.stopPropagation(); $('code').value = ''; look(text, true); }
    return;
  }
  if (e.key.length === 1) burst = quick ? burst + e.key : e.key; else if (e.key !== 'Shift' && e.key !== 'CapsLock') burst = '';
}, true);

async function look(code, asked) {
  if (!asked && card && card.code === code) return; // The camera still sees the pass that is on screen.
  const mine = ++turn; card = { code }; failed(); answer('look', 'Looking…');
  try {
    const p = await api('POST', '/staff/check', { code, at });
    if (mine !== turn) return; // Another one has been scanned since.
    found(code, p, mine); navigator.vibrate?.(40);
  } catch (err) {
    if (mine !== turn || lost(err)) return;
    navigator.vibrate?.([80, 60, 80]);
    if (err.status === 422) { answer('look', 'Check the code', el('p', {}, err.error)); $('code').value = code; } else if (err.status) answer('stop', 'Do not let in', el('p', {}, err.error)); else { const again = el('button', { type: 'button', className: 'btn dark' }, 'Try again'); again.addEventListener('click', () => look(code, true)); answer('look', 'No connection', el('p', {}, err.error ?? 'Something went wrong. Scan it again.'), el('p', { className: 'acts' }, again)); }
  }
}
const clockAt = t => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai', hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '');
function found(code, p, mine) {
  const kinds = [['children', 'Children'], ['babies', '17 months and under'], ['adults', 'Extra adults']].filter(([k]) => p.left[k] > 0), name = id => branch(id)?.name ?? id;
  const before = p.before.map(b => { const day = today(new Date(b.at), 3); return el('p', {}, `Already in ${day === today(new Date(), 3) ? '' : `on ${sayDay(day, { year: undefined })} `}at ${clockAt(b.at)}, ${name(b.branch)}: ${[b.children + b.babies && s(b.children + b.babies, 'child', 'children'), b.adults && s(b.adults, 'extra adult', 'extra adults')].filter(Boolean).join(', ')}`); });
  const long = p.tickets.find(t => t.kind === 'child')?.name, next = el('button', { className: 'btn plain', type: 'button' }, 'Not now'); next.addEventListener('click', () => { turn++; clear(); });
  if (!kinds.length) { answer('stop', 'Already used', ...before); return; }
  const warn = p.notes.map(n => ({ branch: () => `This pass is for ${name(n.branch)}.`, early: () => `This pass is for ${sayDay(n.day)}, not for today.`, late: () => `This pass was for ${sayDay(n.day)}.`, back: () => `AED ${n.back} of this pass was paid back. Ask who is still coming.` })[n.kind]?.() ?? 'Please check this pass.');
  const press = key(), wrong = el('p', { className: 'oops', role: 'alert', hidden: true }), go = el('button', { className: 'btn dark', type: 'button' }), say = () => { const n = kinds.filter(([k]) => k !== 'adults').reduce((t, [k]) => t + (num('in-' + k) || 0), 0), a = p.left.adults > 0 ? num('in-adults') || 0 : 0; if (!isBusy(go)) go.textContent = n ? `Give ${s(n, 'wristband', 'wristbands')}` : a ? `Let ${s(a, 'extra adult', 'extra adults')} in` : 'Choose who is coming in'; };
  const box = el('div', { className: 'who' }, ...kinds.map(([k, n]) => { const f = el('div', { className: 'field row' }); f.innerHTML = `<label for="in-${k}">${n}</label><span class="stepper"><button type="button" data-less="in-${k}" aria-label="One less: ${n}">−</button><input id="in-${k}" inputmode="numeric" autocomplete="off" value="${p.left[k]}" data-max="${p.left[k]}"><button type="button" data-plus="in-${k}" aria-label="One more: ${n}">+</button></span>`; return f; }));
  answer(warn.length ? 'look' : '', warn.length ? 'Please check' : `Good to go${p.name ? `, ${p.name}` : ''}`, ...warn.map(w => el('p', {}, w)), el('p', {}, p.tickets.map(t => `${t.n} × ${t.name.replace(/^Each /, '').toLowerCase()}`).join(', ')), ...before, box, wrong, el('p', { className: 'acts' }, go, next));
  steppers(box, say); box.addEventListener('input', say); say();
  const oops = words => { wrong.textContent = words; wrong.hidden = false; };
  go.addEventListener('click', async () => {
    if (isBusy(go)) return;
    const who = Object.fromEntries(kinds.map(([k]) => [k, num('in-' + k)]));
    if (Object.values(who).some(Number.isNaN)) return oops('Enter whole numbers.');
    if (kinds.some(([k]) => who[k] > p.left[k])) return oops('There are not that many left on this pass.');
    if (!Object.values(who).some(Boolean)) return oops('Choose who is coming in.');
    busy(go, true, 'One moment…'); wrong.hidden = true;
    try {
      const r = await api('POST', '/staff/admit', { code, at, ...who, key: press, ...(warn.length && { anyway: true }) });
      if (mine !== turn) { failed(`${p.name || p.id} is in: ${s(r.bands, 'wristband', 'wristbands')}.`); return; } // Somebody else is on screen by now.
      card = { code, done: true };
      const more = el('button', { className: 'btn plain', type: 'button' }, 'Next family'); more.addEventListener('click', () => { turn++; clear(); });
      answer('', r.bands ? `Give ${s(r.bands, 'wristband', 'wristbands')}` : `Let ${s(r.adults, 'extra adult', 'extra adults')} in`, r.bands && long && el('p', { className: 'bands' }, long), r.bands && r.adults ? el('p', {}, `and let ${s(r.adults, 'extra adult', 'extra adults')} in`) : null, el('p', { className: 'acts' }, more));
      navigator.vibrate?.(40);
    } catch (err) {
      if (mine !== turn || lost(err)) return;
      busy(go, false); say();
      if (err.status === 409) look(code, true); else oops(err.status ? err.error : 'No connection. Press again: it only counts once.');
    }
  });
}

// ---- the camera
function stop() { scanning++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').hidden = true; $('camera').hidden = false; }
$('camera').addEventListener('click', async () => {
  failed(); const v = $('video'), mine = ++scanning; if (card?.done) clear();
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { failed('The camera is not available here. Allow it in the browser, or type the code.'); return; }
  if (mine !== scanning) { stream.getTracks().forEach(t => t.stop()); return; }
  stream.getVideoTracks()[0]?.addEventListener('ended', () => { if (mine === scanning) { stop(); failed('The camera has stopped. Start it again.'); } });
  v.srcObject = stream; v.hidden = false; $('camera').hidden = true; await v.play().catch(() => {});
  const ours = t => /OW-[0-9A-Z]{8}/i.test(t); let read = null, bad = 0;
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
    if (text && mine === scanning) look(text);
    await new Promise(r => setTimeout(r, 160));
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
if (DEMO) $('enter').append(el('p', { className: 'hint' }, 'In this preview the PIN is 246810.'));
try { desk((await api('GET', '/staff/me')).branch); } catch (err) { desk(null); if (err.status !== 401) failed(err.status && !err.away ? err.error : 'The desk needs the booking server, which is not running here.'); }
