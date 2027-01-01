// The language of what is said. The code is written in English. On an Arabic page every sentence is looked up in js/ar.js,
// which is loaded before the other scripts. What is not in there stays English, and is noted for the tests.
export let lang = typeof document !== 'undefined' && document.documentElement.lang === 'ar' ? 'ar' : 'en';
// Everything in f is said in another language. For the server and the build, which speak both.
export const within = (l, f) => { const was = lang; lang = l; try { return f(); } finally { lang = was; } };
export const missing = new Set();

let words = null, shapes = null;
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function open() { // "{}" in a sentence stands for anything, "{#}" for a number.
  const all = globalThis.owWords ?? {}; words = new Map(); shapes = [];
  for (const [k, v] of Object.entries(all)) if (/\{#?\}/.test(k)) shapes.push([new RegExp('^' + k.split(/(\{#?\})/).map(p => (p === '{}' ? '(.+?)' : p === '{#}' ? '([\\d,.]+)' : escape(p))).join('') + '$', 's'), v, k.replace(/\{#?\}/g, '').length]); else words.set(k, v);
  shapes.sort((a, b) => b[2] - a[2]); // The one that says most comes first.
}
const put = (to, parts) => { let n = 0; return typeof to === 'function' ? to(...parts) : to.replace(/\{(\d?)\}/g, (_, i) => parts[i ? i - 1 : n++]); };
export function find(text) {
  if (words === null) open();
  if (words.has(text)) return words.get(text);
  for (const [shape, to] of shapes) { const m = shape.exec(text); if (m) return put(to, m.slice(1).map(p => find(p) ?? p)); }
  return null;
}
// Names that stay as they are in an Arabic sentence. Any other English in there is one that nobody has translated.
const STAYS = /⁦[^⁩]*⁩|<\/?\d+\/?>|https?:\S+|OW-[\w.-]+|[\w.+-]+@[\w.-]+|\b(Stay N Play|Drop N Shop|800 ORANGE|Apple Pay|Google Pay|JavaScript|Google|Meta|TikTok|Snapchat|QR|SW1|AED|OK)\b/g;
export const lacks = s => { const x = String(s).replace(/\s+/g, ' ').trim(); if (/[A-Za-z]{2}/.test(x.replace(STAYS, ''))) missing.add(x); };
// A sentence in the language of the moment. Spaces around it stay.
export function t(text) {
  if (lang === 'en' || typeof text !== 'string' || !/[A-Za-z]{2}/.test(text)) return text;
  const [, before, inner, after] = /^(\s*)([^]*?)(\s*)$/.exec(text), to = find(inner.replace(/\s+/g, ' '));
  if (to === null) { lacks(inner); return text; }
  return before + to + after;
}
// How many: "one child", "3 children". Arabic has a form for one, for two, for a few and for many.
const FORMS = {
  child: ['child', 'children', 'طفل واحد', 'طفلان', '{} أطفال', '{} طفلًا'], adult: ['adult', 'adults', 'شخص بالغ', 'شخصان بالغان', '{} بالغين', '{} بالغًا'], branch: ['location', 'locations', 'فرع واحد', 'فرعان', '{} فروع', '{} فرعًا'], area: ['play area', 'play areas', 'منطقة لعب واحدة', 'منطقتا لعب', '{} مناطق لعب', '{} منطقة لعب'], visit: ['visit', 'visits', 'زيارة واحدة', 'زيارتان', '{} زيارات', '{} زيارة'], year: ['year', 'years', 'سنة واحدة', 'سنتان', '{} سنوات', '{} سنة'], day: ['day', 'days', 'يوم واحد', 'يومان', '{} أيام', '{} يومًا'],
};
export function many(n, thing) {
  const f = FORMS[thing]; if (lang === 'en') return `${n} ${n === 1 ? f[0] : f[1]}`;
  const h = n % 100; return (n === 1 ? f[2] : n === 2 ? f[3] : h >= 3 && h <= 10 ? f[4] : f[5]).replace('{}', n);
}
export const comma = () => (lang === 'en' ? ', ' : '، ');
export const list = names => (names.length < 2 ? names.join('') : lang === 'en' ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join(' و'));
export const aed = n => { const s = Number(n).toLocaleString('en-AE'); return lang === 'en' ? `AED ${s}` : `${s} درهم`; };
export const day = (d, how = {}) => new Date(d + 'T00:00:00Z').toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-AE-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC', ...how });
