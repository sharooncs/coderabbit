// Is the website ready to go live? Looks at every page and says what is wrong and what is still open.
//   node orange-wheels-build/check.mjs
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { CONTENT, MOVED } from '../orange-wheels/admin/make/content.js'; import { checkContent } from '../orange-wheels/admin/make/check.js'; import { ends } from '../orange-wheels/admin/make/pages.js'; import { DEMO } from '../orange-wheels/live/data.js';
import { files as makeFiles } from '../orange-wheels/admin/make/files.js'; import { missing } from '../orange-wheels/js/say.js';
const data = { ...CONTENT, MOVED };
const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../orange-wheels'), wrong = [], open = [], seen = {};
const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => (f.isDirectory() ? files(path.join(d, f.name)) : path.join(d, f.name)));
const pages = files(SITE).filter(f => f.endsWith('.html') && !f.includes('/admin/')), one = (html, re) => [...html.matchAll(re)].map(m => m[1]);
const html = Object.fromEntries(pages.map(f => [path.relative(SITE, f), fs.readFileSync(f, 'utf8')])), sitemap = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8');
let links = 0, blocks = 0;
for (const [name, h] of Object.entries(html)) {
  const bad = t => wrong.push(`${name}: ${t}`), [title] = one(h, /<title>([^<]*)</g), [about] = one(h, /<meta name="description" content="([^"]*)"/g), listed = !/name="robots" content="noindex/.test(h), body = h.replace(/<script[^]*?<\/script>/g, '');
  if (!title || title.length > 75) bad(`title of ${title?.length} characters`); if (listed && (!about || about.length < 60 || about.length > 230)) bad(`description of ${about?.length} characters`);
  if (listed) for (const [k, v] of [['title', title], ['description', about]]) { if (seen[k + v]) bad(`the same ${k} as ${seen[k + v]}`); seen[k + v] = name; }
  if (one(body, /<h1[^>]*>(.)/g).length !== 1) bad('needs exactly one h1'); const ar = name.startsWith('ar/'), other = ar ? name.slice(3) : 'ar/' + name; if (!(ar ? /<html lang="ar" dir="rtl">/ : /<html lang="en"/).test(h)) bad('no language');
  if (/rel="alternate" hreflang="ar"/.test(h)) { if (!html[other]) bad('is not there in the other language'); else if (listed) for (const [l, f] of [['en', ar ? other : name], ['ar', ar ? name : other]]) if (!h.includes(`hreflang="${l}" href="${data.SITE.url}/${f.replace(/index\.html$/, '')}"`)) bad(`does not name its page in "${l}"`); }
  if (listed) { const at = data.SITE.url + '/' + name.replace(/index\.html$/, ''); if (one(h, /rel="canonical" href="([^"]+)"/g)[0] !== at) bad('wrong canonical address'); if (!sitemap.includes(`<loc>${at}</loc>`)) bad('not in the sitemap'); for (const p of ['og:title', 'og:image', 'og:description']) if (!h.includes(`property="${p}"`)) bad('no ' + p); }
  for (const img of h.match(/<img [^>]*>/g) ?? []) if (!/ alt="/.test(img)) bad('a picture without alt: ' + img.slice(0, 80));
  for (const t of one(h, /<script type="application\/ld\+json">([^]*?)<\/script>/g)) { blocks++; try { const ids = JSON.stringify(JSON.parse(t)); if (/undefined|NaN/.test(ids)) bad('structured data has holes'); } catch { bad('structured data cannot be read'); } }
  const ids = one(body, / id="([^"]+)"/g); for (const i of ids) if (ids.indexOf(i) !== ids.lastIndexOf(i)) { bad(`the id "${i}" is there twice`); break; }
  for (const raw of [...one(h, /(?:href|src)="([^"]*)"/g), ...one(h, /srcset="([^"]*)"/g).flatMap(s => s.split(', ').map(x => x.split(' ')[0]))]) {
    links++; const to = raw.replace(/&amp;/g, '&');
    if (/^(https?:|tel:|data:|mailto:)/.test(to)) { if (/^http:/.test(to)) bad('not https: ' + to); if (to.startsWith(data.SITE.url + '/') && !/canonical|og:/.test(h.slice(h.indexOf(raw) - 40, h.indexOf(raw)))) { const p = to.slice(data.SITE.url.length); if (!fs.existsSync(path.join(SITE, p.split('#')[0], p.endsWith('/') ? 'index.html' : ''))) open.push(`${p} is linked, but only the old website has it. It is gone the moment this one replaces it.`); } continue; }
    const [file, mark] = to.split('#'), f = file.startsWith('/') ? path.join(SITE, file) : path.join(SITE, path.dirname(name), file || path.basename(name)), real = fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : f;
    if (!fs.existsSync(real)) bad('leads nowhere: ' + to); else if (mark && real.endsWith('.html') && !fs.readFileSync(real, 'utf8').includes(`id="${mark}"`) && !/book\/|passes\//.test(real)) bad(`no "${mark}" on ${path.relative(SITE, real)}`);
  }
}
for (const to of Object.values(data.MOVED)) if (!fs.existsSync(path.join(SITE, to, 'index.html'))) wrong.push(`the redirect to ${to} leads nowhere`);
if (data.EVENTS.every(e => ends(e) < Date.now())) open.push('Every event under "What’s on" is over.');
if (!Object.values(data.TAGS).some(Boolean)) open.push('No marketing tag is filled in (in the control room, under Measuring). Nothing is measured until then.');
if (!data.PASSES.on) open.push('Play passes are switched off (in the control room, under Play passes). Switch them on once the server takes real payments.');
// Every sentence of the website has its Arabic: with passes on sale and not, with a closed branch, with prices for parties.
{ const front = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), far = new Date(Date.parse('2026-12-20T08:00:00Z')), c = structuredClone(CONTENT); missing.clear(); for (const on of [true, false]) { c.PASSES.on = on; c.BRANCHES[1].closed = !on; c.BRANCHES[2].special = { '2026-12-25': 'closed' }; for (const p of c.PARTY.packages) if (on) p.price = { weekday: 100, weekend: 120 }; else delete p.price; c.NOTICE = { text: on ? 'x' : '', until: '2027-12-31', link: '/prices/' }; c.AR['NOTICE/text'] = 'س'; Object.assign(c.BRANCHES[3], on && { tips: '1', note: '2' }); if (!on) c.EVENTS = []; makeFiles(c, front, { now: far, demo: on }); } for (const m of missing) wrong.push(`not in Arabic: ${m.slice(0, 160)}`); }
if (DEMO) wrong.push('live/data.js is a preview: run build.mjs without --demo');
for (const [path, words] of Object.entries(checkContent(data, data).errors)) wrong.push(`content, ${path}: ${words}`);
open.push('Has a lawyer read /privacy/ and the pass rules?', 'Has someone checked the opening hours for the coming holidays?');
console.log(`${pages.length} pages, ${links} links and pictures, ${blocks} blocks of structured data looked at.\n`);
console.log(wrong.length ? `Wrong (${wrong.length}):\n- ${[...new Set(wrong)].join('\n- ')}` : 'Nothing is wrong.'); console.log(`\nStill open:\n- ${[...new Set(open)].join('\n- ')}`);
process.exitCode = wrong.length ? 1 : 0;
