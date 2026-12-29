// What the forms have in common: the plus and minus buttons, saying what is wrong and where, and keeping what was typed.
export const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); e.append(...kids.filter(k => k !== null && k !== undefined && k !== false)); return e; };

export function steppers(form, changed) {
  const set = (input, n) => { const v = Math.max(0, Math.min(Number(input.dataset.max), n)); input.value = v; fit(input); changed(); };
  const num = input => Number(input.value.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '')) || 0;
  const fit = input => { const v = num(input); input.previousElementSibling.disabled = v <= 0; input.nextElementSibling.disabled = v >= Number(input.dataset.max); };
  form.addEventListener('click', e => { const b = e.target.closest('[data-less], [data-plus]'); if (b) { const i = $(b.dataset.less ?? b.dataset.plus); set(i, num(i) + (b.dataset.less ? -1 : 1)); } });
  for (const i of form.querySelectorAll('.stepper input')) { i.addEventListener('focus', () => i.select()); i.addEventListener('change', () => set(i, num(i))); fit(i); }
  return () => { for (const i of form.querySelectorAll('.stepper input')) fit(i); };
}
// errors: { field: words }. Shown at the fields, and the first one is gone to. within: only these fields.
export function tell(form, errors, within) {
  let first = null;
  for (const f of form.querySelectorAll('[data-field]')) {
    if (within && !within.contains(f)) continue;
    const words = errors[f.dataset.field], p = $(f.dataset.field + '-wrong'), inputs = f.querySelectorAll('input:not([type=radio]), select, textarea');
    f.classList.toggle('bad', Boolean(words)); if (p) { p.textContent = words ?? ''; p.hidden = !words; }
    for (const i of inputs) if (words) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid');
    if (words) first ??= f;
  }
  if (first) { const t = [...first.querySelectorAll('input, select, textarea')].find(i => i.checked || !/radio/.test(i.type)) ?? first.querySelector('input'); first.scrollIntoView({ block: 'center' }); t?.focus({ preventScroll: true }); }
  return !first;
}
export const failed = words => { const p = $('failed'); p.textContent = words ?? ''; p.hidden = !words; if (words) p.scrollIntoView({ block: 'center' }); };
export const chips = (name, list, picked) => list.map(o => el('label', {}, el('input', { type: 'radio', name, value: o.id, checked: o.id === picked }), el('span', {}, o.name, o.hours ? el('small', {}, o.hours) : null)));
// Kept for this visit only, in this browser.
export const keep = (key, value) => { try { if (value === undefined) return JSON.parse(sessionStorage.getItem(key)); if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* not allowed here */ } return null; };
export const busy = (button, on, words) => { if (on) { button.dataset.words = button.textContent; button.textContent = words; } else if (button.dataset.words) { button.textContent = button.dataset.words; delete button.dataset.words; } button.setAttribute('aria-disabled', on); };
