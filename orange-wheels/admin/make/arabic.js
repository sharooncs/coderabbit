// The Arabic website. It is made from the English pages: the names and texts of the content are swapped for their Arabic
// ones first, then every sentence of the finished page is looked up in the word lists (js/ar.js and words.js). So a page
// can never exist in one language and be forgotten in the other, and what has no Arabic yet is reported by the build.
import '../../js/ar.js';
import './words.js';
import { t, find, lacks, within } from '../../js/say.js';

// All pages of the Arabic website: [{ file: 'ar/prices/index.html', html, ... }]. make: gives the English ones for a content.
export const arabicPages = (d, make, only) => within('ar', () => { const all = make(arabic(d)), names = new Set(['index.html', ...all.map(p => p.file)]); return all.filter(p => (p.list || p.tool) && (!only || p.file === only)).map(p => ({ ...p, file: 'ar/' + p.file, html: page(p.html, names) })); });

// ---- the content, in Arabic. AR: { 'FAQ/book/q': '...' }, by the address of each text.
const PARTS = { BRANCHES: ['name', 'where', 'tips', 'note'], PLAY: ['name'], DROP: ['name'], WORKSHOP: ['name'], EVENTS: ['name', 'text', 'days', 'act'], ROOMS: ['name', 'text'], FAQ: ['q', 'a'] };
export function arabic(d) {
  const AR = d.AR ?? {}, dress = (path, x, keys) => { const y = { ...x }; for (const k of keys) if (AR[`${path}/${x.id}/${k}`]) y[k] = AR[`${path}/${x.id}/${k}`]; return y; }, all = (path, l, keys) => l.map(x => dress(path, x, keys)), P = d.PARTY;
  return {
    ...d, ...Object.fromEntries(Object.entries(PARTS).map(([k, keys]) => [k, all(k, d[k], keys)])), BRANCHES: all('BRANCHES', d.BRANCHES, PARTS.BRANCHES).map((b, i) => ({ ...b, map: b.map || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`Orange Wheels ${d.BRANCHES[i].name} ${b.city}`), find: b.find || `${d.BRANCHES[i].name}, ${b.city}` })), // Maps knows them by their English names.
    NOTICE: { ...d.NOTICE, text: (d.NOTICE.text && AR['NOTICE/text']) || d.NOTICE.text }, MEMBERSHIP: { ...d.MEMBERSHIP, gives: AR['MEMBERSHIP/gives'] ?? d.MEMBERSHIP.gives },
    PARTY: { ...P, includes: AR['PARTY/includes'] ?? P.includes, packages: all('PARTY/packages', P.packages, ['name', 'line']), themes: all('PARTY/themes', P.themes, ['name']), extras: all('PARTY/extras', P.extras, ['name']) },
    // A headline that was changed in English only keeps its first Arabic wording.
    WORDS: { ...(d.WORDS.terms && { terms: d.WORDS.terms }), ...Object.fromEntries(Object.entries(AR).filter(([k, v]) => k.startsWith('WORDS/') && v).map(([k, v]) => [k.slice(6), v])) },
    PICTURES: Object.fromEntries(Object.entries(d.PICTURES).map(([k, x]) => [k, { ...x, alt: AR[`PICTURES/${k}/alt`] || x.alt }])),
  };
}

// ---- a page, in Arabic
const INLINE = new Set(['a', 'span', 'strong', 'em', 'b', 'i', 'small', 'bdi', 'br', 'button', 'code', 'time', 'u', 'picture', 'img', 'source', 'input']), EMPTY = new Set(['br', 'img', 'input', 'source']);
const TOKEN = /<!--[^]*?-->|<![^>]*>|<(script|style|svg|pre)\b[^]*?<\/\1>|<\/?([a-z][a-z0-9]*)\b[^>]*>|[^<]+/gi, plain = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, '’'), safe = s => s.replace(/&(?!nbsp;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), quoted = s => safe(s).replace(/"/g, '&quot;');
const latin = s => /[A-Za-z]{2}/.test(s);
// One run of text with its inline tags. The tags become <1>, </1>, so that the Arabic can put them where it needs them.
function run(tokens) {
  const text = tokens.filter(x => x.text !== undefined).map(x => x.text).join('');
  if (!latin(plain(text))) return tokens.map(x => x.raw).join('');
  // Only links or buttons side by side: each is a sentence of its own.
  let depth = 0; const loose = tokens.some(x => { if (x.text !== undefined) return depth === 0 && /[\p{L}\d]/u.test(x.text); if (!x.empty) depth += x.close ? -1 : 1; return false; });
  if (!loose) {
    let out = '', at = 0;
    while (at < tokens.length) {
      const x = tokens[at]; if (x.text !== undefined || x.empty || x.close) { out += x.raw; at++; continue; }
      let n = at + 1, d = 1; while (n < tokens.length && d) { const y = tokens[n]; if (y.text === undefined && !y.empty) d += y.close ? -1 : 1; n++; }
      out += x.raw + run(tokens.slice(at + 1, n - 1)) + tokens[n - 1].raw; at = n;
    }
    return out;
  }
  const tags = [], open = []; let key = '';
  for (const x of tokens) if (x.text !== undefined) key += plain(x.text); else if (x.empty) { tags.push(x.raw); key += `<${tags.length}/>`; } else if (x.close) { const n = open.pop(); tags[n - 1] = [tags[n - 1], x.raw]; key += `</${n}>`; } else { tags.push(x.raw); open.push(tags.length); key += `<${tags.length}>`; }
  const [, before, inner, after] = /^(\s*)([^]*?)(\s*)$/.exec(key), short = inner.replace(/\s+/g, ' ');
  let to = find(short);
  if (to === null) { // The parts of it may be known on their own.
    if (tags.length) { const parts = short.split(/(<\/?\d+\/?>)/), had = parts.filter(p => latin(p) && !/^<\/?\d+\/?>$/.test(p)); if (had.length && had.every(p => find(p.trim()) !== null)) to = parts.map(p => (latin(p) && !/^<\/?\d+\/?>$/.test(p) ? p.replace(/\S[^]*\S|\S/, m => find(m)) : p)).join(''); }
    if (to === null) { lacks(short); return tokens.map(x => x.raw).join(''); }
  }
  return before + to.split(/(<\/?\d+\/?>)/).map(p => { const m = /^<(\/?)(\d+)(\/?)>$/.exec(p); if (!m) return safe(p); const tag = tags[m[2] - 1]; return Array.isArray(tag) ? tag[m[1] ? 1 : 0] : m[1] ? '' : tag; }).join('') + after;
}
const say = s => { const to = find(plain(s).replace(/\s+/g, ' ').trim()); if (to === null) { lacks(plain(s)); return s; } return quoted(to); };
const WALK = new Set(['name', 'description', 'text', 'headline', 'addressLocality', 'streetAddress']);
const json = x => (Array.isArray(x) ? x.map(json) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, WALK.has(k) && typeof v === 'string' && latin(v) ? t(v) : k === 'inLanguage' ? 'ar' : json(v)])) : x);

// pages: the files that exist in Arabic, so that links between them stay in Arabic.
export function page(html, pages) {
  const has = to => pages.has(to.replace(/^\//, '').replace(/[#?].*/, '').replace(/(^|\/)$/, '$1index.html'));
  let run1 = [], out = ''; const flush = () => { if (run1.length) { out += run(run1); run1 = []; } };
  for (const m of html.matchAll(TOKEN)) {
    let [raw, block, name] = m; name = name?.toLowerCase();
    if (raw.startsWith('<!') && raw[2] !== '-') { out += raw; continue; }
    if (raw.startsWith('<!--')) { if (/^<!-- \/?made/.test(raw)) { flush(); } out += run1.length ? '' : raw; continue; }
    if (block) { if (block === 'script' && /ld\+json/.test(raw)) raw = raw.replace(/>([^]*)</, (_, j) => `>${JSON.stringify(json(JSON.parse(j))).replace(/</g, '\\u003c')}<`); if (block === 'svg') run1.push({ raw, empty: true }); else { flush(); out += raw; } continue; }
    if (!name) { run1.push({ raw, text: raw }); continue; }
    if (raw[1] !== '/') raw = attributes(raw, name, has);
    if (INLINE.has(name)) run1.push({ raw, empty: EMPTY.has(name), close: raw[1] === '/' }); else { flush(); out += raw; }
  }
  flush();
  return out.replace(/<html lang="en"[^>]*>/, '<html lang="ar" dir="rtl">').replace(/<a class="lang" href="\/ar(\/[^"]*)"[^>]*>[^<]*<\/a>/g, '<a class="lang" href="$1" lang="en" hreflang="en" data-lang="en">English</a>')
    .replace(/<link rel="preload" [^>]*fredoka[^>]*>/, m => m + '\n' + m.replace('fredoka', 'baloo-arabic')).replace(/<script type="module"/, '<script type="module" src="/js/ar.js"></script>\n$&').replace(/<script data-turn>[^]*?<\/script>\n?/, '')
    // Numbers next to English letters are read from left to right, wherever they stand.
    .replace(/>([^<]+)(?=<)/g, all => all.replace(/⁦[^⁩]*⁩|800 ORANGE|800 672 643/g, m => (m[0] === '⁦' ? m : `⁦${m}⁩`))).replace('content="en_AE"', 'content="ar_AE"');
}
function attributes(tag, name, has) {
  return tag.replace(/ (alt|aria-label|placeholder|title|data-name|data-spot)="([^"]*)"/g, (all, k, v) => (latin(v) ? ` ${k}="${say(v)}"` : all))
    .replace(/^(<meta (?:name|property)="(?:description|og:title|og:description|og:site_name)" content=)"([^"]*)"/, (_, a, v) => `${a}"${say(v)}"`)
    .replace(/ href="(\/[^"]*)"/, (all, to) => (has(to) && !/ (hreflang|data-lang)=/.test(tag) ? ` href="/ar${to}"` : all)).replace(/^<input (?=[^>]*(type="(email|tel)"|id="(mobile|code)"))/, '<input dir="ltr" ')
    .replace(/(wa\.me\/\d+\?text=)([^"]*)/, (_, a, v) => a + encodeURIComponent(t(decodeURIComponent(v))));
}
