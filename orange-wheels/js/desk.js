// The desk: scan a pass with the camera or a hand scanner, or type its code. Then let them in, once.
import { menu } from './menu.js';
import { api, DEMO } from './api.js';
import { $, el, tell, failed, busy, steppers } from './form.js';
import { branch, sayDay, today, ITEMS } from './rules.js';
import { clock, gulf } from './hours.js';

menu();
let at = null, stream = null, scanning = 0, last = '';
const s = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function desk(b) { at = b; $('enter').hidden = Boolean(b); $('desk').hidden = !b; if (b) { $('at').textContent = branch(b).name; ready(); if (DEMO && location.hash) look(location.hash.slice(1)); } else { stop(); $('pin').value = ''; } }
const ready = () => { $('code').value = ''; $('code').focus({ preventScroll: true }); }; // A hand scanner types into it.
const lost = err => { if (err.status === 401) { desk(null); failed(err.error); return true; } return false; };
const answer = (kind, title, ...more) => { const box = el('div', { className: 'answer ' + kind }, el('h2', {}, title), ...more); $('found').replaceChildren(box); $('found').scrollIntoView({ block: 'nearest' }); return box; };

$('enter').addEventListener('submit', async e => {
  e.preventDefault(); const b = $('branch').value, pin = $('pin').value, go = e.target.querySelector('.btn');
  if (!tell(e.target, { ...(!b && { branch: 'Choose your branch.' }), ...(!pin && { pin: 'Enter the PIN.' }) }) || go.getAttribute('aria-disabled') === 'true') return;
  busy(go, true, 'One moment…'); failed();
  try { desk((await api('POST', '/staff/login', { branch: b, pin })).branch); } catch (err) { failed(err.error); $('pin').select(); }
  busy(go, false);
});
$('leave').addEventListener('click', async () => { try { await api('POST', '/staff/logout', {}); } catch { /* closed here all the same */ } $('found').replaceChildren(); failed(); desk(null); });
$('typed').addEventListener('submit', e => { e.preventDefault(); const c = $('code').value.trim(); if (tell(e.target, c ? {} : { code: 'Scan or type a code first.' })) look(c); });

async function look(code) {
  failed(); answer('look', 'Looking…');
  try { found(code, await api('POST', '/staff/check', { code })); navigator.vibrate?.(40); } catch (err) { if (!lost(err)) { answer('stop', err.status ? 'Do not let in' : 'No connection', el('p', {}, err.error)); navigator.vibrate?.([80, 60, 80]); ready(); } }
}
function found(code, p) {
  const kinds = [['children', 'Children'], ['babies', '17 months and under'], ['adults', 'Extra adults']].filter(([k]) => p.left[k] > 0), time = t => { const { hour } = gulf(new Date(t)); return clock(Math.floor(hour) + Math.floor(hour % 1 * 60) / 60); };
  const before = p.before.map(b => el('p', {}, `Already in at ${time(b.at)}, ${branch(b.branch).name}: ${[b.children + b.babies && s(b.children + b.babies, 'child', 'children'), b.adults && s(b.adults, 'extra adult', 'extra adults')].filter(Boolean).join(', ')}`));
  if (!kinds.length) { answer('stop', 'Already used', ...before); ready(); return; }
  const warn = p.notes.map(n => n.kind === 'branch' ? `This pass is for ${branch(n.branch).name}.` : n.kind === 'early' ? `This pass is for ${sayDay(n.day)}, not for today.` : `This pass was for ${sayDay(n.day)}.`);
  const form = el('form', { noValidate: true }, ...kinds.map(([k, n]) => { const f = el('div', { className: 'field' }); f.innerHTML = `<label for="in-${k}">${n}</label><span class="stepper"><button type="button" data-less="in-${k}" aria-label="One less: ${n}">−</button><input id="in-${k}" inputmode="numeric" value="${p.left[k]}" data-max="${p.left[k]}"><button type="button" data-plus="in-${k}" aria-label="One more: ${n}">+</button></span>`; return f; }),
    el('p', { className: 'acts' }, el('button', { className: 'btn dark', type: 'submit' }, warn.length ? 'Let them in anyway' : 'Let them in'), el('button', { className: 'btn plain', type: 'button', id: 'skip' }, 'Not now')));
  answer(warn.length ? 'look' : '', warn.length ? 'Please check' : 'Good to go', ...warn.map(w => el('p', {}, w)), el('p', {}, `${p.name} · ${Object.entries(p.items).map(([i, n]) => `${n} × ${ITEMS[i].name.toLowerCase()}`).join(', ')}`), ...before, form);
  steppers(form, () => {}); form.querySelector('[type=submit]').focus({ preventScroll: true });
  $('skip').addEventListener('click', () => { $('found').replaceChildren(); ready(); });
  form.addEventListener('submit', async e => {
    e.preventDefault(); const go = form.querySelector('[type=submit]'); if (go.getAttribute('aria-disabled') === 'true') return;
    const who = Object.fromEntries(kinds.map(([k]) => [k, Number($('in-' + k).value.replace(/\D/g, '')) || 0]));
    if (!Object.values(who).some(Boolean)) { failed('Choose who is coming in.'); return; }
    busy(go, true, 'One moment…'); failed();
    try { const r = await api('POST', '/staff/admit', { code, ...who, ...(warn.length && { anyway: true }) }); answer('', 'Welcome in', el('p', { className: 'bands' }, `Give ${s(r.bands, 'wristband', 'wristbands')}`), ...(r.adults ? [el('p', {}, `and let ${s(r.adults, 'extra adult', 'extra adults')} in`)] : [])); last = ''; ready(); }
    catch (err) { if (!lost(err)) { failed(err.error); busy(go, false); go.setAttribute('aria-disabled', 'false'); if (err.status === 409) look(code); } }
  });
}

// ---- the camera
function stop() { scanning++; stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').hidden = true; $('camera').hidden = false; }
$('camera').addEventListener('click', async () => {
  failed(); const v = $('video'), mine = ++scanning;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); } catch { failed('The camera is not available here. Allow it in the browser, or type the code.'); return; }
  if (mine !== scanning) { stream.getTracks().forEach(t => t.stop()); return; }
  v.srcObject = stream; v.hidden = false; $('camera').hidden = true; await v.play().catch(() => {});
  let read;
  try { if (!(await BarcodeDetector.getSupportedFormats()).includes('qr_code')) throw 0; const d = new BarcodeDetector({ formats: ['qr_code'] }); read = async () => (await d.detect(v))[0]?.rawValue; } catch {
    await import('./lib/jsqr.js'); const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    read = async () => { const k = Math.min(1, 800 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; if (!c.width) return null; x.drawImage(v, 0, 0, c.width, c.height); return self.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' })?.data; };
  }
  let empty = 0;
  while (mine === scanning) { // The same pass is read once, until it has been out of sight for a moment.
    let text = null; try { text = await read(); } catch { /* a frame that was not ready */ }
    if (text) { empty = 0; if (text !== last) { last = text; look(text); } } else if (++empty > 8) last = '';
    await new Promise(r => setTimeout(r, 160));
  }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
if (DEMO) $('enter').append(el('p', { className: 'hint' }, 'In this preview the PIN is 2468.'));
try { desk((await api('GET', '/staff/me')).branch); } catch (err) { desk(null); if (err.status !== 401) failed(err.status ? err.error : 'The desk needs the booking server, which is not running here.'); }
