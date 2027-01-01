// From one version of the content to every file of the website that depends on it. Used by the build (orange-wheels-build),
// by the server when somebody publishes, and by the control room for its preview: the same code, so they cannot differ.
import { pages, home, plain, when, eventText, tokens, ends, places, CLUBS, CLUBS_AT, FREE } from './pages.js';
import { sayHours, sayDay, clock } from '../../js/hours.js';
import { within } from '../../js/say.js';
import { arabic, arabicPages, page as inArabic } from './arabic.js';

// Links are written as "/prices/". Made relative, the website also works in a folder. named: folders do not open by
// themselves there, so the file is named (for a preview from disk).
export const relative = (html, file, named) => {
  const up = '../'.repeat(file.split('/').length - 1);
  return html.replace(/(href|src|srcset|data-ar)="\/(?!\/)([^"]*)"/g, (_, kind, to) => `${kind}="${to.replace(/(^|, )\/?/g, (_, gap) => gap + up) || './'}"`)
    .replace(/(href|data-ar)="((?:\.{1,2}\/)*(?:[a-z0-9-]+\/)*)(#[^"]*)?"/g, (all, kind, where, mark = '') => (named && where ? `${kind}="${where.replace(/^\.\//, '')}index.html${mark}"` : all));
};

// What the scripts in the pages, and the server, need to know.
export const facts = d => ({
  BRANCHES: d.BRANCHES.map(({ id, name, city, where, hours, special, closed, passes, parties, map, spot, find }) => ({ id, name, city, where, hours, ...(special && { special }), ...(closed && { closed }), ...(passes === false && { passes }), ...(parties === false && { parties }), ...(map && { map }), ...(spot && { spot }), ...(find && { find }) })),
  PASS: { on: d.PASSES.on, ahead: d.PASSES.ahead, most: d.PASSES.most, items: d.PLAY.filter(p => p.pass) },
  PARTY: { from: d.PARTY.from, most: d.PARTY.most, notice: d.PARTY.notice, ahead: d.PARTY.ahead, weekend: d.PARTY.weekend, packages: d.PARTY.packages, themes: d.PARTY.themes, extras: d.PARTY.extras },
  TAGS: d.TAGS,
});
// AR: the same with Arabic names, for the scripts on Arabic pages.
export const dataFile = (d, demo) => `// Written from the content. Do not edit here.\n${Object.entries({ ...facts(d), AR: (({ BRANCHES, PASS, PARTY }) => ({ BRANCHES, PASS, PARTY }))(facts(arabic(d))) }).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n')}\nexport const DEMO = ${Boolean(demo)};\n`;

// d: the content. front: index.html as it is written by hand. Gives { "prices/index.html": "...", ... }.
// lang: only 'en' when that is all that is needed, which is quicker.
// only: one page is enough, such as 'prices/index.html'.
export function files(d, front, { demo = false, now = new Date(), root = false, lang, only } = {}) {
  const all = pages(d, { demo, now }), link = (html, file) => (root ? html : relative(html, file, demo)), out = { 'live/data.js': dataFile(d, demo) };
  if (lang !== 'en') for (const p of arabicPages(d, x => pages(x, { demo, now }), only)) out[p.file] = link(p.html, p.file);
  for (const p of all) out[p.file] = p.anywhere && !demo ? p.html : link(p.html, p.file);
  const names = new Set(['index.html', ...all.map(p => p.file)]), slash = h => h.replace(/(href|src|srcset)="(?!\/|#|[a-z]+:)([^"]*)"/g, (_, k, to) => `${k}="${to.replace(/(^|, )(?:\.\/)?/g, '$1/')}"`); // index.html is written with relative links.
  if (lang !== 'en' && (!only || only === 'index.html')) out['ar/index.html'] = link(within('ar', () => inArabic(slash(home(arabic(d), front, { demo, now })), names)), 'ar/index.html');
  out['index.html'] = relative(home(d, front, { demo, now }), 'index.html', demo);

  // ---- for search engines and AI assistants
  const { SITE: S, BRANCHES, PLAY, DROP, WORKSHOP, MEMBERSHIP, PARTY, FAQ, ROOMS } = d, listed = all.filter(p => p.list), url = p => S.url + '/' + p.file.replace(/index\.html$/, ''), on = d.PASSES.on || demo, t = x => plain(d, x), f = tokens(d), cost = x => `AED ${x.price}`;
  const events = d.EVENTS.filter(e => !e.hidden && ends(e) > now.getTime());
  out['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${[{ file: 'index.html' }, ...listed].flatMap(p => { const en = url(p), ar = url({ file: 'ar/' + p.file }), both = `<xhtml:link rel="alternate" hreflang="en" href="${en}"/><xhtml:link rel="alternate" hreflang="ar" href="${ar}"/>`; return [en, ar].map(a => `  <url><loc>${a}</loc><lastmod>${S.updated}</lastmod>${both}</url>`); }).join('\n')}\n</urlset>\n`;
  out['llms.txt'] = `# ${S.name}

> Indoor play areas for children from ${S.ages} in the United Arab Emirates, at ${f.branches}: ${f.where}. No booking is needed to play. Phone 800 ORANGE (${S.phoneDigits}), WhatsApp +${S.whatsapp}.

Last changed on ${S.updated}. Prices are in UAE dirhams (AED).

**Prices**

- Stay N Play, with a parent there: ${PLAY.map(p => `${p.name.toLowerCase()} ${cost(p)}`).join('; ')}.
- Drop N Shop, where our staff look after the child: ${DROP.map(p => `${p.name.toLowerCase()} ${cost(p)}`).join('; ')}. Call first about the arrangements for the child's age.
- Workshops: two hours ${cost(WORKSHOP[0])}, or ${cost(WORKSHOP[1])} with a meal.
- Orange Club membership: ${f.member} a month for one child. ${MEMBERSHIP.gives.map(t).join('. ')}.

**Opening hours**

${BRANCHES.map(b => `- ${b.name}, ${b.city} (${b.where}): ${b.closed ? 'closed for now' : sayHours(b.hours).join('; ')}.${Object.entries(b.special ?? {}).filter(([day]) => Date.parse(day) > now - 864e5).map(([day, h]) => ` ${sayDay(day)}: ${h === 'closed' ? 'closed' : h.split('-').map(x => clock(Number(x))).join(' to ')}.`).join('')}${b.note ? ' ' + t(b.note) : ''}`).join('\n')}

**What is inside**

${ROOMS.map(x => `- ${x.name}: ${t(x.text)}`).join('\n')}

Every branch is laid out a little differently.

**Birthday parties**

- Every package includes: ${PARTY.includes.map(x => t(x).toLowerCase()).join('; ')}.
- Packages: ${PARTY.packages.map(p => `${p.name} (${t(p.line).replace(/\.$/, '').toLowerCase()}${p.price?.weekday ? `, AED ${p.price.weekday} per child${p.price.weekend ? ` and AED ${p.price.weekend} at weekends` : ''}` : ''})`).join('; ')}. They start at ${PARTY.from} children.
- Themes: ${PARTY.themes.map(x => x.name).join(', ')}.
- Extra: ${PARTY.extras.map(x => `${x.name.toLowerCase()} ${cost(x)}`).join('; ')}.
- A request on the website is not a booking: the date is only booked once the branch has confirmed it and received the deposit.

**What is on**

${CLUBS.map(c => { const said = (k, x) => t(d.WORDS[`club-${c.id}-${k}`] ?? x); return `- ${said('name', c.name)}: ${said('when', c.when)}. ${said('text', c.text)} ${places(d, CLUBS_AT)} ${t(d.WORDS['club-free'] ?? FREE)}. Everyone else calls 800 ORANGE.`; }).join('\n')}
${events.length ? `${events.map(e => `- ${e.name}: ${t(when(e))}. ${t(eventText(d, e))}`).join('\n')}\n` : ''}
**Questions**

${FAQ.filter(q => on || q.about !== 'pass').map(q => `- ${t(q.q)} ${t(q.a)}`).join('\n')}

## Pages

Every page is there in Arabic as well, under ${S.url}/ar/.

${listed.map(p => `- [${p.name}](${url(p)}): ${p.about}`).join('\n')}
`;
  return out;
}
