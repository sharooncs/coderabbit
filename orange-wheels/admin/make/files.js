// From one version of the content to every file of the website that depends on it. Used by the build (orange-wheels-build),
// by the server when somebody publishes, and by the control room for its preview: the same code, so they cannot differ.
import { pages, home, plain, when, eventText, tokens, ends } from './pages.js';
import { sayHours, sayDay } from '../../js/hours.js';

// Links are written as "/prices/". Made relative, the website also works in a folder. named: folders do not open by
// themselves there, so the file is named (for a preview from disk).
export const relative = (html, file, named) => {
  const up = '../'.repeat(file.split('/').length - 1);
  return html.replace(/(href|src|srcset)="\/(?!\/)([^"]*)"/g, (_, kind, to) => `${kind}="${to.replace(/(^|, )\/?/g, (_, gap) => gap + up) || './'}"`)
    .replace(/href="((?:\.{1,2}\/)*(?:[a-z0-9-]+\/)*)(#[^"]*)?"/g, (all, where, mark = '') => (named && where ? `href="${where.replace(/^\.\//, '')}index.html${mark}"` : all));
};

// What the scripts in the pages, and the server, need to know.
export const facts = d => ({
  BRANCHES: d.BRANCHES.map(({ id, name, city, where, hours, special, closed, passes, parties, map }) => ({ id, name, city, where, hours, ...(special && { special }), ...(closed && { closed }), ...(passes === false && { passes }), ...(parties === false && { parties }), ...(map && { map }) })),
  PASS: { on: d.PASSES.on, ahead: d.PASSES.ahead, most: d.PASSES.most, items: d.PLAY.filter(p => p.pass) },
  PARTY: { from: d.PARTY.from, most: d.PARTY.most, notice: d.PARTY.notice, ahead: d.PARTY.ahead, weekend: d.PARTY.weekend, packages: d.PARTY.packages, themes: d.PARTY.themes, extras: d.PARTY.extras },
  TAGS: d.TAGS,
});
export const dataFile = (d, demo) => `// Written from the content. Do not edit here.\n${Object.entries(facts(d)).map(([k, v]) => `export const ${k} = ${JSON.stringify(v)};`).join('\n')}\nexport const DEMO = ${Boolean(demo)};\n`;

// d: the content. front: index.html as it is written by hand. Gives { "prices/index.html": "...", ... }.
export function files(d, front, { demo = false, now = new Date(), root = false } = {}) {
  const all = pages(d, { demo, now }), link = (html, file) => (root ? html : relative(html, file, demo)), out = { 'live/data.js': dataFile(d, demo) };
  for (const p of all) out[p.file] = p.anywhere && !demo ? p.html : link(p.html, p.file);
  out['index.html'] = relative(home(d, front, { demo, now }), 'index.html', demo);

  // ---- for search engines and AI assistants
  const { SITE: S, BRANCHES, PLAY, DROP, WORKSHOP, MEMBERSHIP, PARTY, FAQ, ROOMS } = d, listed = all.filter(p => p.list), url = p => S.url + '/' + p.file.replace(/index\.html$/, ''), on = d.PASSES.on || demo, t = x => plain(d, x), f = tokens(d), cost = x => `AED ${x.price}`;
  const events = d.EVENTS.filter(e => !e.hidden && ends(e) > now.getTime());
  out['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[{ file: 'index.html' }, ...listed].map(p => `  <url><loc>${url(p)}</loc><lastmod>${S.updated}</lastmod></url>`).join('\n')}\n</urlset>\n`;
  out['llms.txt'] = `# ${S.name}

> Indoor play areas for children from ${S.ages} in the United Arab Emirates, at ${f.branches}: ${f['in-abu-dhabi']} in Abu Dhabi, ${f['in-dubai']} in Dubai and ${f['in-sharjah']} in Sharjah. No booking is needed to play. Phone 800 ORANGE (${S.phoneDigits}), WhatsApp +${S.whatsapp}.

Last changed on ${S.updated}. Prices are in UAE dirhams (AED).

**Prices**

- Stay N Play, with a parent there: ${PLAY.map(p => `${p.name.toLowerCase()} ${cost(p)}`).join('; ')}.
- Drop N Shop, where our staff look after the child: ${DROP.map(p => `${p.name.toLowerCase()} ${cost(p)}`).join('; ')}. Call first about the arrangements for the child's age.
- Workshops: two hours ${cost(WORKSHOP[0])}, or ${cost(WORKSHOP[1])} with a meal.
- Orange Club membership: ${f.member} a month for one child. ${MEMBERSHIP.gives.map(t).join('. ')}.

**Opening hours**

${BRANCHES.map(b => `- ${b.name}, ${b.city} (${b.where}): ${b.closed ? 'closed for now' : sayHours(b.hours).join('; ')}.${Object.entries(b.special ?? {}).filter(([day]) => Date.parse(day) > now - 864e5).map(([day, h]) => ` ${sayDay(day)}: ${h === 'closed' ? 'closed' : h.split('-').map(x => `${x}:00`).join(' to ')}.`).join('')}${b.note ? ' ' + t(b.note) : ''}`).join('\n')}

**What is inside**

${ROOMS.map(x => `- ${x.name}: ${t(x.text)}`).join('\n')}

Every branch is laid out a little differently.

**Birthday parties**

- Every package includes: ${PARTY.includes.map(x => t(x).toLowerCase()).join('; ')}.
- Packages: ${PARTY.packages.map(p => `${p.name} (${t(p.line).replace(/\.$/, '').toLowerCase()}${p.price?.weekday ? `, AED ${p.price.weekday} per child${p.price.weekend ? ` and AED ${p.price.weekend} at weekends` : ''}` : ''})`).join('; ')}. They start at ${PARTY.from} children.
- Themes: ${PARTY.themes.map(x => x.name).join(', ')}.
- Extra: ${PARTY.extras.map(x => `${x.name.toLowerCase()} ${cost(x)}`).join('; ')}.
- A request on the website is not a booking: the date is only booked once the branch has confirmed it and received the deposit.
${events.length ? `\n**What is on**\n\n${events.map(e => `- ${e.name}: ${t(when(e))}. ${t(eventText(d, e))}`).join('\n')}\n` : ''}
**Questions**

${FAQ.filter(q => on || q.about !== 'pass').map(q => `- ${t(q.q)} ${t(q.a)}`).join('\n')}

## Pages

${listed.map(p => `- [${p.name}](${url(p)}): ${p.about}`).join('\n')}
`;
  return out;
}
