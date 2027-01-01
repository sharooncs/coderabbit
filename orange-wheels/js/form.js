// What the forms have in common: plus and minus, saying what is wrong and where, and keeping what was typed.
import { mostlyLatin } from './ruleset.js';
import { t } from './say.js';

export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (let [k, v] of Object.entries(props)) { if (/^(aria-label|placeholder|title|textContent)$/.test(k)) v = t(v); if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false).map(t)); return e; }; // What it says is said in the language of the page.

// Said by screen readers, and seen by nobody.
let voice; export const aloud = words => { voice ??= document.body.appendChild(el('p', { className: 'sr', role: 'status' })); voice.textContent = ''; setTimeout(() => { voice.textContent = t(words); }, 60); };
// The number in a field, or NaN when it is not a whole one. It is never changed behind anyone's back.
export const num = id => { const t = mostlyLatin((typeof id === 'string' ? $(id) : id).value).trim(); return t === '' ? 0 : /^\d+$/.test(t) ? Number(t) : NaN; };
export function steppers(form, changed) {
  const least = i => Number(i.dataset.min ?? 0), most = i => Number(i.dataset.max), all = [...form.querySelectorAll('.stepper input')];
  const off = (b, on) => { if (on) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); }, fit = i => { const v = num(i); off(i.previousElementSibling, v <= least(i)); off(i.nextElementSibling, v >= most(i)); }; // Not "disabled": that would throw out whoever stands on it.
  form.addEventListener('click', e => {
    const b = e.target.closest('[data-less], [data-plus]');
    if (!b) return;
    const i = $(b.dataset.less ?? b.dataset.plus), v = num(i) || 0;
    i.value = Math.max(least(i), Math.min(most(i), v + (b.dataset.less ? -1 : 1))); fit(i); aloud(`${i.labels?.[0]?.textContent ?? ''} ${i.value}`); changed(i);
  });
  for (const i of all) { i.addEventListener('focus', () => i.select()); i.addEventListener('input', () => fit(i)); fit(i); }
  return () => all.forEach(fit);
}
// errors: { field: words }. Shown at the fields, and the first one is gone to. within: only these fields. True: all is well.
export function tell(form, errors, within, go = true) {
  let first = null;
  for (const f of form.querySelectorAll('[data-field]')) {
    if (within && !within.contains(f)) continue;
    const words = errors[f.dataset.field], p = $(f.dataset.field + '-wrong');
    f.classList.toggle('bad', Boolean(words)); if (p) { p.textContent = t(words ?? ''); p.hidden = !words; }
    for (const i of f.querySelectorAll('input:not([type=radio]), select, textarea')) if (i.closest('[data-field]') === f) { if (words) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); }
    if (words) first ??= f;
  }
  if (first && go) {
    first.closest('details')?.setAttribute('open', '');
    const t = [...first.querySelectorAll('input:not([hidden]), select, textarea')], to = t.find(i => i.type !== 'radio' || i.checked) ?? t[0];
    first.scrollIntoView({ block: 'center' }); to?.focus({ preventScroll: true });
    const words = $(first.dataset.field + '-wrong')?.getBoundingClientRect(), floor = document.querySelector('.paybar')?.getBoundingClientRect().top ?? innerHeight; if (words && words.bottom > floor - 8) scrollBy(0, words.bottom - floor + 24); // What is wrong is in view, on a small screen too.
  }
  return !first;
}
// Fills a box again. What is false or missing is left out.
export const fill = (box, ...kids) => box.replaceChildren(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false && k !== 0).map(t));
export const failed = words => { const p = $('failed'); p.replaceChildren(t(words ?? '')); p.hidden = !words; if (words) p.scrollIntoView({ block: 'nearest' }); };
export const chips = (name, list, picked) => list.map(o => el('label', {}, el('input', { type: 'radio', name, value: o.id, checked: o.id === picked }), el('span', {}, o.name, o.hours ? el('small', {}, o.hours) : null)));

// Kept for this visit (keep), or on this phone until it is cleared (lasting). A browser may allow neither.
const store = where => (key, value) => { try { const s = window[where]; if (value === undefined) return JSON.parse(s.getItem(key)); if (value === null) s.removeItem(key); else s.setItem(key, JSON.stringify(value)); } catch { /* not allowed here */ } return null; };
export const keep = store('sessionStorage'), lasting = store('localStorage');
// The branch somebody chose last is chosen for them next time.
export const myBranch = id => lasting('ow-branch', id);
export const again = () => /reload|back/.test(performance.getEntriesByType?.('navigation')[0]?.type); // The page was here before: a link in its address has been followed already.
export const mark = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } };
export const busy = (button, on, words) => { if (on) { button.dataset.words ??= button.textContent; button.textContent = t(words); } else if (button.dataset.words) { button.textContent = button.dataset.words; delete button.dataset.words; } if (on) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled'); };
export const isBusy = button => button.getAttribute('aria-disabled') === 'true';
